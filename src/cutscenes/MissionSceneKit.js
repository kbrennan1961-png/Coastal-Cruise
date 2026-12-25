/* Coastal Cruise - shared staging helpers for mission briefing cutscenes.
 * Classic script: load after CutsceneManager.js and before scenes/*.js.
 */
(function () {
  'use strict';

  const CC = window.CC = window.CC || {};
  const K = CC.CutsceneKit;
  if (!K || CC.MissionSceneKit) return;

  const clamp = K.clamp;
  const lerp = K.lerp;
  const smooth = K.smooth;

  function mission(id) {
    const list = (CC.MissionManager && CC.MissionManager.missions) || [];
    for (let i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return list[i];
    return null;
  }

  function rootOf(obj) { return obj && (obj.group || obj); }

  function stage(api, name) {
    const root = new THREE.Group();
    root.name = name || 'MissionCutsceneStage';
    root.userData.missionSceneStage = true;
    root._missionAdopted = [];
    api.scene.add(root);
    api.onRestore(function () {
      // Factory builds can register live ModelAdapter mixers and global blob /
      // headlight proxies. Release those before orphaning the staged hierarchy.
      for (let i = root._missionAdopted.length - 1; i >= 0; i--) {
        const obj = root._missionAdopted[i];
        if (!obj) continue;
        if (obj.modelAdapter && typeof obj.modelAdapter.detach === 'function') {
          try { obj.modelAdapter.detach(false); } catch (e) {}
          obj.modelAdapter = null;
        }
        if (obj.group && CC.EnvironmentManager && CC.EnvironmentManager.detachVehicleFx) {
          try { CC.EnvironmentManager.detachVehicleFx(obj.group); } catch (e) {}
        }
      }
      root._missionAdopted.length = 0;
      if (root.parent) root.parent.remove(root);
    });
    return root;
  }

  function adopt(parent, obj, name) {
    if (!obj) return null;
    const root = rootOf(obj);
    if (!root) return null;
    if (name) root.name = name;
    parent.add(root);
    let owner = parent;
    while (owner && !(owner.userData && owner.userData.missionSceneStage)) owner = owner.parent;
    if (owner && owner._missionAdopted) owner._missionAdopted.push(obj);
    root.traverse(function (o) { o.userData.dynamic = true; });
    return obj;
  }

  function vehicle(parent, key, color, name, variant) {
    if (!CC.VehicleFactory || !CC.VehicleFactory.build) return null;
    const v = CC.VehicleFactory.build(key, color, variant);
    return adopt(parent, v, name || ('CutsceneVehicle_' + key));
  }

  function plane(parent, name) {
    const loader = CC.AssetLoader;
    if (loader && loader.buildModel && loader.models && loader.models.me163_komet) {
      // FlyingVehicle.setupPlaneVisual uses this same model and -1.3 m offset.
      const model = loader.buildModel('me163_komet', { scale: 1 });
      if (model) {
        model.position.y -= 1.3;
        const root = new THREE.Group();
        root.add(model);
        const v = {
          group: root, tilt: root, wheels: [], spin: {}, groundOffset: 0,
          spec: CC.vehicleSpecs.plane, key: 'plane', assetPlane: true
        };
        return adopt(parent, v, name || 'CutsceneMissionPlane');
      }
    }
    return vehicle(parent, 'plane', null, name || 'CutsceneMissionPlane');
  }

  function model(parent, builder, args, name) {
    const debug = CC.MissionManager && CC.MissionManager._debug;
    const built = (debug && typeof debug[builder] === 'function')
      ? debug[builder].apply(null, args || []) : new THREE.Group();
    return adopt(parent, built, name || ('Cutscene_' + builder));
  }

  function surfaceAt(x, z) {
    if (CC.getSurfaceHeight) {
      try {
        const y = CC.getSurfaceHeight(x, z, {
          surface: CC.surfaceAt ? CC.surfaceAt(x, z) : 'paved', mode: 'vehicle'
        });
        if (isFinite(y)) return y;
      } catch (e) {}
    }
    return K.groundAt(x, z);
  }

  function waterAt(x, z, time, offset) {
    const off = offset == null ? 0.12 : offset;
    if (CC.RetroWater && CC.RetroWater.waterYFor) {
      try { return CC.RetroWater.waterYFor(x, z, time || 0, off); } catch (e) {}
    }
    const sea = (CC.C && Number(CC.C.SEA_LEVEL)) || 0;
    return sea + off;
  }

  function groundOrWaterAt(x, z) {
    const th = CC.heightAt ? CC.heightAt(x, z) : 0;
    const sea = (CC.C && Number(CC.C.SEA_LEVEL)) || 0;
    return (CC.coast && CC.coast.isWater && CC.coast.isWater(x, z)) ? Math.max(th, sea) : th;
  }

  function remember(obj, x, y, z, h) {
    obj._scenePose = { x: x, y: y, z: z, h: h || 0 };
    return obj;
  }

  function free(obj, pose, pitch, roll) {
    if (!obj || !pose) return obj;
    const root = rootOf(obj);
    root.position.set(pose.x, pose.y, pose.z);
    root.rotation.order = 'YXZ';
    root.rotation.set(pitch || 0, pose.h || 0, roll || 0);
    root.visible = true;
    if (obj.tilt && obj.tilt !== root) obj.tilt.rotation.set(0, 0, 0);
    return remember(obj, pose.x, pose.y, pose.z, pose.h || 0);
  }

  function place(obj, pose, time, opts) {
    if (!obj || !pose) return obj;
    opts = opts || {};
    const spec = obj.spec || {};
    let y;
    if (opts.y != null) y = opts.y;
    else if (spec.water) y = waterAt(pose.x, pose.z, time || 0, 0.25) + (opts.bob || 0);
    else if (spec.flying) {
      const alt = pose.altitude == null ? (spec.defaultAltitude || 3) : pose.altitude;
      y = surfaceAt(pose.x, pose.z) + alt + (opts.bob || 0);
    } else y = surfaceAt(pose.x, pose.z) + (obj.groundOffset || 0) + (opts.bob || 0);
    free(obj, { x: pose.x, y: y, z: pose.z, h: pose.h || 0 }, opts.pitch, opts.roll);
    if (obj.tilt && obj.tilt !== rootOf(obj)) {
      obj.tilt.rotation.set(opts.tiltPitch || 0, 0, opts.tiltRoll || 0);
    }
    return obj;
  }

  function placeWater(obj, pose, time, offset, bob, pitch, roll) {
    if (!obj || !pose) return obj;
    return free(obj, {
      x: pose.x, y: waterAt(pose.x, pose.z, time || 0, offset) + (bob || 0),
      z: pose.z, h: pose.h || 0
    }, pitch, roll);
  }

  function placeGround(obj, x, z, h, lift) {
    if (!obj) return obj;
    return free(obj, { x: x, y: surfaceAt(x, z) + (lift || 0), z: z, h: h || 0 });
  }

  function animateVehicle(obj, time, speed) {
    if (!obj) return;
    const spin = obj.spin || (obj.visual && obj.visual.spin) || {};
    const s = speed || 0;
    if (spin.prop) spin.prop.rotation.z = time * (18 + s * 0.8);
    if (spin.rotor) spin.rotor.rotation.y = time * (24 + s * 0.35);
    if (spin.tailRotor) spin.tailRotor.rotation.x = time * (30 + s * 0.4);
    (spin.rotors || []).forEach(function (r, i) {
      r.rotation.y = time * (44 + s) * (i % 2 ? -1 : 1);
    });
    const radius = (obj.spec && obj.spec.wheelRadius) || 0.42;
    (obj.wheels || []).forEach(function (w) { w.rotation.y = time * s / radius; });
  }

  function pathPoints(points) {
    return (points || []).map(function (p) {
      return Array.isArray(p) ? { x: p[0], z: p[1] } : { x: p.x, z: p.z };
    });
  }

  function sample(points, fraction) {
    const pts = pathPoints(points);
    if (!pts.length) return { x: 0, z: 0, h: 0 };
    if (pts.length === 1) return { x: pts[0].x, z: pts[0].z, h: 0 };
    const lengths = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const len = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      lengths.push(len); total += len;
    }
    let d = clamp(fraction, 0, 1) * total;
    for (let i = 0; i < lengths.length; i++) {
      if (d <= lengths[i] || i === lengths.length - 1) {
        const p = lengths[i] > 0.0001 ? clamp(d / lengths[i], 0, 1) : 0;
        const a = pts[i], b = pts[i + 1];
        return {
          x: lerp(a.x, b.x, p), z: lerp(a.z, b.z, p),
          h: Math.atan2(b.x - a.x, b.z - a.z)
        };
      }
      d -= lengths[i];
    }
    return { x: pts[pts.length - 1].x, z: pts[pts.length - 1].z, h: 0 };
  }

  function cam(x, y, z, lx, ly, lz, fov, roll) {
    return { x: x, y: y, z: z, lx: lx, ly: ly, lz: lz, fov: fov || 55, roll: roll || 0 };
  }

  function orbit(target, radius, angle, height, lookHeight, fov) {
    const p = target._scenePose || target;
    const y = p.y || 0;
    return cam(
      p.x + Math.sin(angle) * radius, y + height, p.z + Math.cos(angle) * radius,
      p.x, y + (lookHeight || 0), p.z, fov || 50
    );
  }

  function tracking(obj, back, up, side, ahead, fov) {
    const p = obj._scenePose || obj;
    const fx = Math.sin(p.h || 0), fz = Math.cos(p.h || 0);
    const rx = Math.cos(p.h || 0), rz = -Math.sin(p.h || 0);
    return cam(
      p.x - fx * back + rx * (side || 0), p.y + up, p.z - fz * back + rz * (side || 0),
      p.x + fx * (ahead || 0), p.y + 1.1, p.z + fz * (ahead || 0), fov || 55
    );
  }

  function blendCam(a, b, p) {
    const e = smooth(p);
    return cam(
      lerp(a.x, b.x, e), lerp(a.y, b.y, e), lerp(a.z, b.z, e),
      lerp(a.lx, b.lx, e), lerp(a.ly, b.ly, e), lerp(a.lz, b.lz, e),
      lerp(a.fov, b.fov, e)
    );
  }

  function normalChase(p, kind) {
    const fx = Math.sin(p.h || 0), fz = Math.cos(p.h || 0);
    if (kind === 'pedestrian') {
      return cam(p.x - fx * 4.8, p.y + 2.5, p.z - fz * 4.8,
        p.x + fx * 3.2, p.y + 1.45, p.z + fz * 3.2, 62);
    }
    if (kind === 'aircraft') {
      return cam(p.x - fx * 18, p.y + 7.5, p.z - fz * 18,
        p.x + fx * 18, p.y + 2, p.z + fz * 18, 66);
    }
    return cam(p.x - fx * 9.5, p.y + 4.8, p.z - fz * 9.5,
      p.x + fx * 5.5, p.y + 1.55, p.z + fz * 5.5, 64);
  }

  function settleCamera(p, kind, t, duration) {
    const fx = Math.sin(p.h || 0), fz = Math.cos(p.h || 0);
    const rx = Math.cos(p.h || 0), rz = -Math.sin(p.h || 0);
    const wide = cam(p.x + fx * 6 + rx * 7, p.y + (kind === 'aircraft' ? 6 : 3.1),
      p.z + fz * 6 + rz * 7, p.x, p.y + 1.25, p.z, kind === 'pedestrian' ? 48 : 50);
    return blendCam(wide, normalChase(p, kind), clamp(t / Math.max(0.001, duration), 0, 1));
  }

  function vehicleCamera(obj, t, duration) {
    return settleCamera(obj._scenePose, 'vehicle', t, duration);
  }

  function pedCamera(ped, t, duration) {
    return settleCamera({ x: ped.pos.x, y: ped.pos.y, z: ped.pos.z, h: ped.heading || 0 },
      'pedestrian', t, duration);
  }

  function captureCurrent(api) {
    const G = api.G;
    const actor = G.vehicles[G.activeKey] || api.ped;
    const p = actor.pos || api.ped.pos;
    const group = rootOf(actor);
    const isPed = actor === api.ped || !!actor.isPedestrian;
    const launchY = Math.max(groundOrWaterAt(p.x, p.z) + 2.2,
      (p.y || 0) + (actor.isAircraft ? 0.8 : 0));
    return {
      actor: actor, isPed: isPed,
      pose: { x: p.x, y: p.y, z: p.z, h: actor.heading || 0 },
      swimming: !!actor.isSwimming, swimDepth: actor.swimDepth || 0,
      rx: group.rotation.x || 0, rz: group.rotation.z || 0,
      launch: { x: p.x, y: launchY + 0.35, z: p.z, h: actor.heading || 0 }
    };
  }

  function holdCurrent(current) {
    if (!current || !current.actor) return;
    const a = current.actor, p = current.pose, root = rootOf(a);
    if (a.pos && a.pos.set) a.pos.set(p.x, p.y, p.z);
    a.heading = p.h;
    a.speed = 0;
    if (current.isPed) {
      a.isSwimming = current.swimming;
      a.swimDepth = current.swimDepth;
    }
    if (a.setVisible) a.setVisible(true);
    root.position.set(p.x, p.y, p.z);
    root.rotation.order = 'YXZ';
    root.rotation.set(current.rx, p.h, current.rz);
  }

  function currentCamera(current, t, duration) {
    const kind = current.isPed ? 'pedestrian' : (current.actor.isAircraft ? 'aircraft' : 'vehicle');
    return settleCamera(current.pose, kind, t, duration);
  }

  function box(parent, w, h, d, color, x, y, z) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
      new THREE.MeshLambertMaterial({ color: color, flatShading: true }));
    mesh.position.set(x || 0, y || 0, z || 0);
    mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function cylinder(parent, rt, rb, h, color, x, y, z, segments) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segments || 10),
      new THREE.MeshLambertMaterial({ color: color, flatShading: true }));
    mesh.position.set(x || 0, y || 0, z || 0);
    mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function beacon(parent, x, z, color, radius, water) {
    const root = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: color, transparent: true, opacity: 0.58,
      side: THREE.DoubleSide, depthWrite: false
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry((radius || 2) * 0.72, radius || 2, 28), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    root.add(ring);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.5, 7, 8, 1, true), mat.clone());
    beam.material.opacity = 0.22;
    beam.position.y = 3.5;
    root.add(beam);
    adopt(parent, root, 'CutsceneBeacon');
    if (water) placeWater(root, { x: x, z: z, h: 0 }, 0, 0.12);
    else placeGround(root, x, z, 0, 0.04);
    return root;
  }

  function finish(root) {
    if (root) root.traverse(function (o) { o.userData.dynamic = true; });
    if (CC.PS2Pipeline && CC.PS2Pipeline.applyTextures) CC.PS2Pipeline.applyTextures();
  }

  CC.MissionSceneKit = {
    mission: mission, stage: stage, adopt: adopt, vehicle: vehicle, plane: plane, model: model,
    surfaceAt: surfaceAt, waterAt: waterAt, groundOrWaterAt: groundOrWaterAt,
    free: free, place: place, placeWater: placeWater, placeGround: placeGround,
    animateVehicle: animateVehicle, sample: sample, cam: cam, orbit: orbit, tracking: tracking,
    blendCam: blendCam, normalChase: normalChase, vehicleCamera: vehicleCamera, pedCamera: pedCamera,
    captureCurrent: captureCurrent, holdCurrent: holdCurrent, currentCamera: currentCamera,
    box: box, cylinder: cylinder, beacon: beacon, finish: finish,
    clamp: clamp, lerp: lerp, smooth: smooth
  };
})();
