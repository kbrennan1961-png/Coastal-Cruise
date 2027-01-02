/* Coastal Cruise - environment dressing.
 *
 * Adds fake contact shadows, PS2-style additive light cones, layered road
 * decals and low-draw-call instanced street furniture. It only touches visual
 * meshes/materials: no collision, vehicle physics or game-loop state changes.
 */
(function () {
  'use strict';

  const CC = window.CC;
  const U = CC.util;

  const dummy = new THREE.Object3D();
  const tmp = new THREE.Vector3();
  const tmpColor = new THREE.Color();

  // Cheap fake-volume light cones: additive shells that fade along the beam
  // axis and soften at the silhouette, so they read as haze instead of a
  // solid translucent cone. Shared by the instanced street lamps and every
  // headlight mesh.
  const CONE_VERT = [
    'varying vec3 vLocal;',
    'varying vec3 vNormalW;',
    'varying vec3 vViewW;',
    'void main() {',
    '  vLocal = position;',
    '  vec3 n = normal;',
    '  vec4 p = vec4(position, 1.0);',
    '#ifdef USE_INSTANCING',
    '  n = mat3(instanceMatrix) * n;',
    '  p = instanceMatrix * p;',
    '#endif',
    '  vec4 world = modelMatrix * p;',
    '  vNormalW = normalize(mat3(modelMatrix) * n);',
    '  vViewW = normalize(cameraPosition - world.xyz);',
    '  gl_Position = projectionMatrix * viewMatrix * world;',
    '}'
  ].join('\n');

  const CONE_FRAG = [
    'uniform vec3 uColor;',
    'uniform vec3 uAxis;',
    'uniform float uLength;',
    'uniform float uOpacity;',
    'uniform float uTime;',
    'varying vec3 vLocal;',
    'varying vec3 vNormalW;',
    'varying vec3 vViewW;',
    'void main() {',
    '  float t = clamp(dot(vLocal, uAxis) / uLength, 0.0, 1.0);',
    '  float axial = pow(1.0 - t, 1.55);',
    '  float facing = abs(dot(normalize(vNormalW), normalize(vViewW)));',
    '  float body = mix(0.22, 1.0, facing);',
    '  float flicker = 0.93 + 0.07 * sin(uTime * 2.3 + t * 11.0);',
    '  float a = uOpacity * axial * body * flicker;',
    '  a *= smoothstep(1.0, 0.86, t);',
    '  gl_FragColor = vec4(uColor, a);',
    '}'
  ].join('\n');

  function coneMaterial(hex, length, axis, opacity) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(hex) },
        uAxis: { value: axis.clone() },
        uLength: { value: length },
        uOpacity: { value: opacity },
        uTime: { value: 0 }
      },
      vertexShader: CONE_VERT,
      fragmentShader: CONE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false
    });
  }

  let scene = null;
  let built = false;
  let nightAmount = -1;
  const blobs = [];
  let blobMaterial = null;
  let blobGeometry = null;
  let blobInstances = null;
  const BLOB_CAPACITY = 2048;
  const headlightBeams = [];
  let beamInstances = null;
  const BEAM_CAPACITY = 1024;
  let beamMaterial = null;        // headlight cones
  let streetBeamMaterial = null;  // street lamp cones
  let beamGeometry = null;
  let streetBeamMesh = null;
  const litterClusters = [];
  // World-space footprints of generated roadside clutter, shared with the
  // additive PSX detail pass so new props never stack on existing ones.
  const occupied = [];
  const counts = {
    lamps: 0, palms: 0, hydrants: 0, trashCans: 0,
    manholes: 0, skids: 0, crosswalkScuffs: 0, lightCones: 0,
    oilStains: 0, litter: 0, crates: 0
  };

  function xzDist(ax, az, bx, bz) { return Math.hypot(ax - bx, az - bz); }

  // True when the object and every ancestor is visible. Instanced proxies are
  // no longer part of the render graph, so they check this themselves.
  function visibleInScene(o) {
    for (let depth = 0; o && depth < 8; depth++, o = o.parent) {
      if (o.visible === false) return false;
    }
    return true;
  }

  let reservedZoneCache = null;
  function reservedZones() {
    if (!reservedZoneCache) {
      reservedZoneCache = (CC.serviceZoneNames ? CC.serviceZoneNames() : [])
        .concat(['park', 'farm', 'boardwalk', 'amusement', 'pier', 'gas', 'fastfood', 'trailhead']);
    }
    return reservedZoneCache;
  }

  function inReservedZone(x, z, pad) {
    const IM = CC.ImageMap;
    if (IM && IM.zones) {
      const names = reservedZones();
      for (let i = 0; i < names.length; i++) {
        const zone = IM.zones[names[i]];
        if (!zone) continue;
        if (Math.abs(x - zone.x) < zone.w * 0.5 + pad &&
            Math.abs(z - zone.z) < zone.h * 0.5 + pad) return true;
      }
    }
    const trail = CC.trailheadZone && CC.trailheadZone();
    if (trail && Math.abs(x - trail.x) < trail.w * 0.5 + pad &&
        Math.abs(z - trail.z) < trail.h * 0.5 + pad) return true;
    return false;
  }

  function crowded(x, z, radius) {
    const W = CC.World || {};
    const obstacles = W.obstacles || [];
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (xzDist(x, z, o.x, o.z) < radius + (o.r || 1)) return true;
    }
    const buildings = W.imageBuildings || [];
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      if (Math.abs(x - b.x) < b.w * 0.5 + radius &&
          Math.abs(z - b.z) < b.l * 0.5 + radius) return true;
    }
    return false;
  }

  function dryGround(x, z) {
    if (CC.PortalIsland && CC.PortalIsland.onIsland && CC.PortalIsland.onIsland(x, z)) return false;
    return CC.coast && !CC.coast.isWater(x, z) &&
      CC.coast.distanceToWater(x, z) > 2.5;
  }

  // Road furniture follows the same surface as the road ribbon. At the Burger
  // Bay underpass the lower road keeps its ground height while the Main Street
  // bridge deck stays overhead, so a plain heightAt() call would float decals.
  function roadY(x, z, road) {
    return CC.roadSurfaceHeightAt
      ? CC.roadSurfaceHeightAt(x, z, road)
      : CC.heightAt(x, z);
  }

  function sidewalkSpot(x, z, radius) {
    if (!dryGround(x, z)) return false;
    if (inReservedZone(x, z, radius + 1)) return false;
    if (CC.pointInPaved && CC.pointInPaved(x, z, radius + 0.4)) return false;
    if (CC.isOilRefineryClearZone && CC.isOilRefineryClearZone(x, z, radius + 0.4)) return false;
    if (CC.isLighthouseClearZone && CC.isLighthouseClearZone(x, z, radius + 0.4)) return false;
    if (CC.nearNatureTrail && CC.nearNatureTrail(x, z, radius + 3)) return false;
    if (CC.nearChapelDriveway && CC.nearChapelDriveway(x, z)) return false;
    const gap = CC.roadClearance ? CC.roadClearance(x, z, radius) : 99;
    return gap > 0.25 && gap < 6;
  }

  function yardSpot(x, z, radius) {
    if (!dryGround(x, z)) return false;
    if (inReservedZone(x, z, radius + 2)) return false;
    // Parking lots and painted aprons are not yards: keep street palms out.
    if (CC.pointInPaved && CC.pointInPaved(x, z, radius + 0.6)) return false;
    if (CC.isOilRefineryClearZone && CC.isOilRefineryClearZone(x, z, radius + 0.6)) return false;
    if (CC.isLighthouseClearZone && CC.isLighthouseClearZone(x, z, radius + 0.6)) return false;
    if (CC.nearNatureTrail && CC.nearNatureTrail(x, z, radius + 3)) return false;
    if (CC.nearChapelDriveway && CC.nearChapelDriveway(x, z)) return false;
    const gap = CC.roadClearance ? CC.roadClearance(x, z, radius) : 99;
    return gap > 1.5 && !crowded(x, z, radius);
  }

  function instanced(geometry, material, spots, place) {
    if (!spots || !spots.length) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
    spots.forEach(function (s, i) {
      dummy.position.set(0, 0, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      place(dummy, s, i);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  }

  function decalMaterial(map, opacity) {
    return new THREE.MeshBasicMaterial({
      map: map, color: 0xffffff, transparent: true, opacity: opacity,
      depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      fog: true
    });
  }

  function addRoadDecals() {
    const TG = CC.TextureGenerator;
    if (!TG || !CC.roadDefs) return;

    const manholeSpots = [];
    const skidSpots = [];
    const burnoutSpots = [];
    const crosswalkSpots = [];
    const paving = CC.roadDefs.filter(function (r) { return r.type === 'paved'; });
    const rand = U.seededRandom ? U.seededRandom(7717) : Math.random;

    paving.forEach(function (road, ri) {
      for (let s = 26; s < road._length - 12; s += 94) {
        const p = CC.sampleRoad(road, s);
        const side = ((Math.floor(s / 94) + ri) % 2 ? 1 : -1) * road.width * 0.19;
        const x = p.x + p.dz * side, z = p.z - p.dx * side;
        manholeSpots.push({ x: x, y: roadY(x, z, road) + 0.16, z: z,
          r: Math.atan2(p.dx, p.dz) });
      }
      // Wider heading changes are where a handbrake mark belongs.
      for (let s = 12; s < road._length - 8; s += 7) {
        const a = CC.sampleRoad(road, s), b = CC.sampleRoad(road, s + 7);
        const turn = Math.abs(Math.atan2(b.dx, b.dz) - Math.atan2(a.dx, a.dz));
        const bend = Math.min(turn, Math.PI * 2 - turn);
        if (bend < 0.13 || rand() > 0.55) continue;
        const nx = a.dz, nz = -a.dx;
        for (const lane of [-0.55, 0.55]) {
          const x = a.x + nx * lane, z = a.z + nz * lane;
          skidSpots.push({ x: x, y: roadY(x, z, road) + 0.155, z: z,
            r: Math.atan2(a.dx, a.dz), len: 0.7 + bend * 2.2, w: 1, op: 0.62 });
        }
      }
      // Straight braking skids and occasional burnouts scattered across the map.
      for (let s = 18; s < road._length - 16; s += 23) {
        const r1 = rand();
        if (r1 > 0.34) continue;
        const p = CC.sampleRoad(road, s);
        const nx = p.dz, nz = -p.dx;
        const yaw = Math.atan2(p.dx, p.dz);
        const lane = (rand() < 0.5 ? -1 : 1) * (0.35 + rand() * 0.55);
        const x = p.x + nx * lane, z = p.z + nz * lane;
        const y = roadY(x, z, road) + 0.153;
        if (r1 < 0.08) {
          // Dual burnout patch, like a hard launch or burnout.
          const pair = 0.78;
          const len = 1.2 + rand() * 2.8;
          for (const side of [-1, 1]) {
            burnoutSpots.push({ x: x + nx * side * pair, z: z + nz * side * pair, y: y,
              r: yaw + (rand() - 0.5) * 0.04, len: len * (0.85 + rand() * 0.3), w: 0.85 + rand() * 0.2, op: 0.5 + rand() * 0.2 });
          }
        } else {
          // Brake/ABS skid pair.
          const pair = 0.72 + rand() * 0.12;
          const len = 0.8 + rand() * 2.4;
          const op = 0.34 + rand() * 0.28;
          for (const side of [-1, 1]) {
            skidSpots.push({ x: x + nx * side * pair, z: z + nz * side * pair, y: y,
              r: yaw + (rand() - 0.5) * 0.03, len: len * (0.9 + rand() * 0.25), w: 0.8 + rand() * 0.25, op: op });
          }
        }
      }
    });

    (CC.Details && CC.Details.junctions || []).forEach(function (j) {
      // Paved junction aprons get clean crossings placed by Details; the
      // faded interior scuffs/stop skids would just smear across the pad.
      if (j._apron) return;
      j.arms.forEach(function (arm) {
        const startS = arm.road._cum ? arm.road._cum[arm.seg.segIndex] : 0;
        const t = (arm.s - startS) / (arm.seg.len || 1);
        const sign = t < 0.5 ? -1 : 1;
        const dx = arm.dx * sign, dz = arm.dz * sign;
        const x = j.x + dx * 4.2, z = j.z + dz * 4.2;
        crosswalkSpots.push({ x: x, y: roadY(x, z, arm.road) + 0.26, z: z,
          r: Math.atan2(dx, dz), w: Math.min(7.5, Math.max(4.5, arm.width)) });
        // Stop-line/braking marks approaching intersections.
        const stopDist = 7.5 + rand() * 4.5;
        const sx = j.x - dx * sign * stopDist;
        const sz = j.z - dz * sign * stopDist;
        const sy = roadY(sx, sz, arm.road) + 0.154;
        const nx = -dz, nz = dx;
        for (const side of [-0.72, 0.72]) {
          skidSpots.push({ x: sx + nx * side, z: sz + nz * side, y: sy,
            r: Math.atan2(dx * sign, dz * sign), len: 0.9 + rand() * 1.8, w: 0.85 + rand() * 0.2, op: 0.3 + rand() * 0.25 });
        }
      });
    });

    const manholeGeo = new THREE.PlaneGeometry(2.2, 2.2);
    manholeGeo.rotateX(-Math.PI / 2);
    instanced(manholeGeo, decalMaterial(TG.manhole(), 0.86), manholeSpots, function (d, s) {
      d.position.set(s.x, s.y, s.z); d.rotation.y = s.r;
    });

    const skidGeo = new THREE.PlaneGeometry(0.6, 5);
    skidGeo.rotateX(-Math.PI / 2);
    instanced(skidGeo, decalMaterial(TG.skid(), 0.62), skidSpots, function (d, s) {
      d.position.set(s.x, s.y, s.z); d.rotation.y = s.r; d.scale.set(s.w || 1, 1, s.len);
      d.userData.opacity = s.op;
    });
    // Skids were instanced with shared material; apply average opacity by rebuilding material opacity? 
    // Keep simple: use default 0.62 and vary length/width. Individual opacity not supported on shared material.
    const burnGeo = new THREE.PlaneGeometry(0.72, 4.8);
    burnGeo.rotateX(-Math.PI / 2);
    instanced(burnGeo, decalMaterial(TG.burnout ? TG.burnout() : TG.skid(), 0.56), burnoutSpots, function (d, s) {
      d.position.set(s.x, s.y, s.z); d.rotation.y = s.r; d.scale.set(s.w || 1, 1, s.len);
    });

    const crossGeo = new THREE.PlaneGeometry(6, 3);
    crossGeo.rotateX(-Math.PI / 2);
    instanced(crossGeo, decalMaterial(TG.crosswalkGrit(), 0.5), crosswalkSpots, function (d, s) {
      d.position.set(s.x, s.y, s.z); d.rotation.y = s.r; d.scale.set(s.w / 6, 1, 1);
    });

    counts.manholes = manholeSpots.length;
    counts.skids = skidSpots.length;
    counts.burnouts = burnoutSpots.length;
    counts.crosswalkScuffs = crosswalkSpots.length;
  }

  function addInstancedClutter() {
    const TG = CC.TextureGenerator;
    if (!TG || !CC.roadDefs) return;

    const lamps = [];
    const palms = [];
    const hydrants = [];
    const trash = [];
    const paving = CC.roadDefs.filter(function (r) { return r.type === 'paved'; });

    paving.forEach(function (road, ri) {
      const step = 54;
      for (let s = 22; s < road._length - 10; s += step) {
        const p = CC.sampleRoad(road, s);
        const side = ((Math.floor(s / step) + ri) % 2) ? 1 : -1;
        // 3.5 m past the asphalt edge keeps the 0.8 m pole footprint clear of
        // the 1.8 m shoulder; at 2.7 m every spot failed roadClearance() and no
        // lamps (or their hydrant/trash neighbours) were ever placed.
        const off = road.width * 0.5 + 3.5;
        const x = p.x + p.dz * side * off, z = p.z - p.dx * side * off;
        if (!sidewalkSpot(x, z, 0.8)) continue;
        // Arm points from the sidewalk back over the asphalt, not along it.
        const yaw = Math.atan2(-p.dz * side, p.dx * side);
        lamps.push({ x: x, y: CC.heightAt(x, z), z: z, r: yaw });
        const hx = x + p.dx * 2.4, hz = z + p.dz * 2.4;
        if (!crowded(hx, hz, 0.7) &&
            (!CC.roadsideHasHome || CC.roadsideHasHome(road, hx, hz, 80)) &&
            (!CC.claimStreetProp || CC.claimStreetProp('hydrant', hx, hz, 18))) {
          hydrants.push({ x: hx, y: CC.heightAt(hx, hz), z: hz, r: yaw });
        }
        const tx = x - p.dx * 2.8, tz = z - p.dz * 2.8;
        if (!crowded(tx, tz, 0.8) &&
            (!CC.claimStreetProp || CC.claimStreetProp('trash', tx, tz, 3.8))) {
          trash.push({ x: tx, y: CC.heightAt(tx, tz), z: tz, r: yaw });
        }
      }
    });

    CC.roadDefs.forEach(function (road, ri) {
      if (road.type === 'boardwalk') return;
      for (let s = 34; s < road._length - 14; s += 56) {
        const p = CC.sampleRoad(road, s);
        const side = (ri % 2) ? 1 : -1;
        const off = road.width * 0.5 + 6.5;
        const x = p.x + p.dz * side * off, z = p.z - p.dx * side * off;
        if (CC.inGoldenDragonLoopInterior && CC.inGoldenDragonLoopInterior(x, z, 1.4)) continue;
        const nearCoast = CC.coast && CC.coast.distanceToWater(x, z) < 165;
        if (!nearCoast || !yardSpot(x, z, 2.2)) continue;
        palms.push({ x: x, y: CC.meshAwareGround ? CC.meshAwareGround(x, z, CC.heightAt(x, z)) : CC.heightAt(x, z), z: z, r: Math.random() * Math.PI * 2 });
      }
    });

    const MA = CC.ModelAdapter;
    const skReady = MA && typeof MA.canInstance === 'function' ? MA : null;
    if (skReady && skReady.canInstance('psx_street_lamp')) {
      // Batch every simple roadside lamp through ModelAdapter's InstancedMesh
      // path; the shared template material is driven by Details/ModelAdapter
      // setNight(), so all heads glow at dusk without per-lamp PointLights.
      lamps.forEach(function (s) {
        skReady.queueInstance('psx_street_lamp', {
          x: s.x, y: s.y, z: s.z, rotation: s.r
        });
      });
      counts.sketchfabLamps = lamps.length;
    } else {
      const poleMat = new THREE.MeshStandardMaterial({
        color: 0x5a6265, roughness: 0.72, metalness: 0.24, flatShading: true
      });
      const headMat = new THREE.MeshStandardMaterial({
        color: 0xfff1c9, emissive: 0xffd98a, emissiveIntensity: 0.1, flatShading: true
      });
      const poleGeo = new THREE.CylinderGeometry(0.1, 0.16, 6.1, 7);
      poleGeo.translate(0, 3.05, 0);
      instanced(poleGeo, poleMat, lamps, function (d, s) {
        d.position.set(s.x, s.y, s.z); d.rotation.y = s.r;
      });
      const armGeo = new THREE.BoxGeometry(0.13, 0.13, 2.5);
      instanced(armGeo, poleMat, lamps, function (d, s) {
        d.rotation.y = s.r;
        d.position.set(s.x + Math.sin(s.r) * 1.2, s.y + 6.0, s.z + Math.cos(s.r) * 1.2);
        d.rotateX(-0.1);
      });
      const headGeo = new THREE.BoxGeometry(0.72, 0.2, 1.05);
      instanced(headGeo, headMat, lamps, function (d, s) {
        d.rotation.y = s.r;
        d.position.set(s.x + Math.sin(s.r) * 2.35, s.y + 5.82, s.z + Math.cos(s.r) * 2.35);
      });
    }

    // One instanced additive cone for every street lamp; visibility/night
    // strength is driven by EnvironmentManager.setNight().
    const streetCones = lamps.map(function (s) {
      return { x: s.x + Math.sin(s.r) * 2.35, y: s.y + 5.68,
        z: s.z + Math.cos(s.r) * 2.35, r: s.r };
    });
    streetBeamMesh = instanced(EnvironmentManager.streetBeamGeometry(),
      EnvironmentManager.streetBeamMaterial(), streetCones,
      function (d, s) { d.position.set(s.x, s.y, s.z); d.rotation.set(0, s.r, 0); });
    // setNight() may have already run (and bailed on an unchanged level) before
    // the clutter existed, so apply the current night state once here.
    if (streetBeamMesh) streetBeamMesh.visible = nightAmount > 0.1;
    if (streetBeamMaterial) {
      streetBeamMaterial.uniforms.uOpacity.value = 0.025 + Math.max(0, nightAmount) * 0.34;
    }

    if (skReady && skReady.canInstance('sk_hydrant')) {
      hydrants.forEach(function (s) {
        skReady.queueInstance('sk_hydrant', { x: s.x, y: s.y, z: s.z, rotation: s.r });
      });
    } else {
      const hydrantGeo = new THREE.CylinderGeometry(0.19, 0.24, 0.78, 8);
      hydrantGeo.translate(0, 0.39, 0);
      instanced(hydrantGeo, new THREE.MeshStandardMaterial({
        color: 0xb33126, roughness: 0.65, metalness: 0.15, flatShading: true
      }), hydrants, function (d, s) { d.position.set(s.x, s.y, s.z); d.rotation.y = s.r; });
      const capGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.12, 8);
      capGeo.translate(0, 0.82, 0);
      instanced(capGeo, new THREE.MeshStandardMaterial({
        color: 0xd5a23c, roughness: 0.58, metalness: 0.3, flatShading: true
      }), hydrants, function (d, s) { d.position.set(s.x, s.y, s.z); d.rotation.y = s.r; });
    }

    if (skReady && skReady.canInstance('psx_trash_can')) {
      trash.forEach(function (s) {
        skReady.queueInstance('psx_trash_can', {
          x: s.x, y: s.y, z: s.z, rotation: s.r
        });
      });
      counts.sketchfabTrashCans = trash.length;
    } else {
      const canGeo = new THREE.CylinderGeometry(0.34, 0.3, 1.0, 9);
      canGeo.translate(0, 0.5, 0);
      instanced(canGeo, new THREE.MeshStandardMaterial({
        color: 0x3f5f63, roughness: 0.8, metalness: 0.12, flatShading: true
      }), trash, function (d, s) { d.position.set(s.x, s.y, s.z); d.rotation.y = s.r; });
      const lidGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.09, 9);
      lidGeo.translate(0, 1.03, 0);
      instanced(lidGeo, new THREE.MeshStandardMaterial({
        color: 0x2a4145, roughness: 0.8, metalness: 0.12, flatShading: true
      }), trash, function (d, s) { d.position.set(s.x, s.y, s.z); d.rotation.y = s.r; });
    }

    if (skReady && skReady.canInstance('sk_palm_tree')) {
      palms.forEach(function (s, i) {
        const sc = 0.86 + Math.abs(Math.sin((i + 1) * 12.9898)) * 0.26;
        skReady.queueInstance('sk_palm_tree', {
          x: s.x, y: s.y, z: s.z, rotation: s.r, scale: sc
        });
      });
    } else {
      const trunkGeo = new THREE.CylinderGeometry(0.14, 0.26, 7.2, 6);
      trunkGeo.translate(0, 3.6, 0);
      instanced(trunkGeo, new THREE.MeshStandardMaterial({
        color: 0x7b603f, roughness: 0.94, flatShading: true
      }), palms, function (d, s) {
        d.position.set(s.x, s.y, s.z); d.rotation.y = s.r;
      });

      const leafGeo = new THREE.PlaneGeometry(5.2, 2.6);
      const leafMat = new THREE.MeshLambertMaterial({
        map: TG.leafCard(), transparent: true, alphaTest: 0.4,
        side: THREE.DoubleSide, color: 0xffffff, flatShading: true
      });
      const leafSpots = [];
      palms.forEach(function (p) {
        for (let k = 0; k < 3; k++) {
          leafSpots.push({ x: p.x, y: p.y + 7.0 + k * 0.08, z: p.z,
            r: p.r + k * Math.PI / 3, tint: 0.82 + (k % 3) * 0.09 });
        }
      });
      const leaves = instanced(leafGeo, leafMat, leafSpots, function (d, s) {
        d.position.set(s.x, s.y, s.z);
        d.rotation.set(-0.34, s.r, 0);
      });
      if (leaves) {
        for (let i = 0; i < leafSpots.length; i++) {
          tmpColor.setScalar(leafSpots[i].tint);
          leaves.setColorAt(i, tmpColor);
        }
        if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
      }
    }

    // Trash visibly stuffed in / overflowing the cans: a tied dark bag
    // mound proud of the rim plus a couple of loose paper scraps at the
    // base, for every bin regardless of which can model was used above.
    if (trash.length) {
      const bagGeo = new THREE.IcosahedronGeometry(0.34, 1);
      const bagSpots = trash.map(function (s, i) {
        return { x: s.x, y: s.y, z: s.z, r: s.r, k: i };
      });
      const bagMesh = instanced(bagGeo, new THREE.MeshStandardMaterial({
        color: 0x2f3631, roughness: 0.95, metalness: 0.02, flatShading: true
      }), bagSpots, function (d, s) {
        const h = Math.sin((s.k + 1) * 12.9898) * 0.5 + 0.5;
        d.position.set(s.x, s.y + 1.02, s.z);
        d.rotation.set(0.3 * h, s.r + h, 0.2 * h);
        d.scale.set(0.95 + h * 0.3, 0.72 + h * 0.25, 0.95 + h * 0.3);
      });
      if (bagMesh) {
        bagMesh.name = 'TrashBagsInCans';
        counts.trashBags = bagSpots.length;
      }
      const paperGeo = new THREE.BoxGeometry(0.24, 0.045, 0.18);
      const paperSpots = [];
      trash.forEach(function (s, i) {
        const h1 = Math.sin((i + 1) * 78.233) * 0.5 + 0.5;
        const h2 = Math.sin((i + 1) * 39.425) * 0.5 + 0.5;
        paperSpots.push({ x: s.x + 0.42 + h1 * 0.25, y: s.y + 0.04, z: s.z + 0.18 * (h2 - 0.5), r: h1 * 3.1 });
        paperSpots.push({ x: s.x - 0.36 - h2 * 0.2, y: s.y + 0.04, z: s.z - 0.22 * (h1 - 0.5), r: h2 * 3.7 });
      });
      const paperMesh = instanced(paperGeo, new THREE.MeshStandardMaterial({
        color: 0xd8d2bd, roughness: 0.95, metalness: 0, flatShading: true
      }), paperSpots, function (d, s) {
        d.position.set(s.x, s.y, s.z); d.rotation.y = s.r;
      });
      if (paperMesh) paperMesh.name = 'TrashCanPaperScraps';
    }

    counts.lamps = lamps.length;
    counts.palms = palms.length;
    counts.hydrants = hydrants.length;
    counts.trashCans = trash.length;
    counts.lightCones = streetCones.length;
    lamps.forEach(function (s) { occupied.push({ x: s.x, z: s.z, r: 0.6 }); });
    hydrants.forEach(function (s) { occupied.push({ x: s.x, z: s.z, r: 0.5 }); });
    trash.forEach(function (s) { occupied.push({ x: s.x, z: s.z, r: 0.55 }); });
    palms.forEach(function (s) { occupied.push({ x: s.x, z: s.z, r: 0.8 }); });
    trash.forEach(function (t) { litterClusters.push({ x: t.x, z: t.z }); });
    // Street furniture is solid: register colliders so vehicles/pedestrians
    // slide around poles, palms and street hardware instead of through them.
    if (CC.World && CC.World.obstacles) {
      const obs = CC.World.obstacles;
      lamps.forEach(function (s) { obs.push({ x: s.x, z: s.z, r: 0.4, type: 'lamp' }); });
      palms.forEach(function (s) { obs.push({ x: s.x, z: s.z, r: 0.55, type: 'palm' }); });
      hydrants.forEach(function (s) { obs.push({ x: s.x, z: s.z, r: 0.45, type: 'hydrant' }); });
      trash.forEach(function (s) { obs.push({ x: s.x, z: s.z, r: 0.45, type: 'trash' }); });
    }
  }

  // Small storytelling dressing that only adds decals and loose props: oil
  // stains in the parking lane, litter around the bins and crates stacked on
  // the port apron. Nothing here touches the road or building meshes.
  function addStoryProps() {
    const TG = CC.TextureGenerator;
    if (!TG || !CC.roadDefs) return;
    const rand = U.seededRandom ? U.seededRandom(9021) : Math.random;
    const paving = CC.roadDefs.filter(function (r) { return r.type === 'paved'; });

    const stains = [];
    paving.forEach(function (road) {
      for (let s = 16; s < road._length - 12; s += 29) {
        if (rand() > 0.42) continue;
        const p = CC.sampleRoad(road, s);
        const lane = (rand() < 0.5 ? -1 : 1) * (0.12 + rand() * 0.34) * road.width;
        const x = p.x + p.dz * lane, z = p.z - p.dx * lane;
        if (!dryGround(x, z)) continue;
        stains.push({ x: x, y: roadY(x, z, road) + 0.149, z: z,
          r: rand() * Math.PI * 2, s: 0.5 + rand() * 0.6 });
      }
    });
    const stainGeo = new THREE.PlaneGeometry(2.8, 2.8);
    stainGeo.rotateX(-Math.PI / 2);
    instanced(stainGeo, decalMaterial(TG.oilStain(), 0.62), stains, function (d, s) {
      d.position.set(s.x, s.y, s.z); d.rotation.y = s.r; d.scale.set(s.s, 1, s.s);
    });

    const litter = [];
    // Loose litter in the streets themselves: gutter/parking-lane scraps
    // along paved roads, the same decal texture as the bin clusters.
    paving.forEach(function (road) {
      for (let s = 10; s < road._length - 8; s += 17) {
        if (rand() > 0.34) continue;
        const p = CC.sampleRoad(road, s + rand() * 6);
        const side = rand() < 0.5 ? -1 : 1;
        const lane = side * (0.3 + rand() * 0.16) * road.width;
        const x = p.x + p.dz * lane, z = p.z - p.dx * lane;
        if (!dryGround(x, z)) continue;
        litter.push({ x: x, y: roadY(x, z, road) + 0.149, z: z,
          r: rand() * Math.PI * 2, s: 0.45 + rand() * 0.55 });
      }
    });
    litterClusters.forEach(function (c) {
      const pieces = 3 + Math.floor(rand() * 3);
      for (let i = 0; i < pieces; i++) {
        const a = rand() * Math.PI * 2, r = 1.2 + rand() * 3.2;
        const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
        if (!dryGround(x, z)) continue;
        litter.push({ x: x, y: CC.heightAt(x, z) + 0.06, z: z,
          r: rand() * Math.PI * 2, s: 0.5 + rand() * 0.7 });
      }
    });
    const litterGeo = new THREE.PlaneGeometry(1, 1);
    litterGeo.rotateX(-Math.PI / 2);
    instanced(litterGeo, decalMaterial(TG.litter(), 0.8), litter, function (d, s) {
      d.position.set(s.x, s.y, s.z); d.rotation.y = s.r; d.scale.set(s.s, 1, s.s);
    });

    const port = CC.port;
    const crates = [];
    if (port) {
      for (let tries = 0; tries < 160 && crates.length < 30; tries++) {
        const x = port.x + (rand() - 0.5) * port.w * 0.8;
        const z = port.z + (rand() - 0.5) * port.h * 0.8;
        if (!dryGround(x, z) || crowded(x, z, 2.4)) continue;
        const y = CC.heightAt(x, z);
        const stack = 1 + Math.floor(rand() * 3);
        const yaw = rand() * Math.PI * 2;
        for (let k = 0; k < stack; k++) {
          crates.push({ x: x + (rand() - 0.5) * 0.15, y: y + 0.41 + k * 0.84,
            z: z + (rand() - 0.5) * 0.15, r: yaw + (rand() - 0.5) * 0.12 });
        }
      }
    }
    const crateMat = new THREE.MeshStandardMaterial({
      color: 0x8a6a43, roughness: 0.88, metalness: 0.04, flatShading: true
    });
    instanced(new THREE.BoxGeometry(0.82, 0.82, 0.82), crateMat, crates, function (d, s) {
      d.position.set(s.x, s.y, s.z); d.rotation.y = s.r;
    });
    crates.forEach(function (s) { occupied.push({ x: s.x, z: s.z, r: 0.55 }); });

    counts.oilStains = stains.length;
    counts.litter = litter.length;
    counts.crates = crates.length;
  }

  const EnvironmentManager = (CC.EnvironmentManager = {
    counts: counts,
    occupied: occupied,

    shadowCount() { return blobs.length; },

    init(targetScene, renderer) {
      scene = targetScene;
      built = false;
      if (CC.TextureGenerator) CC.TextureGenerator.init(renderer);
      blobGeometry = new THREE.PlaneGeometry(1, 1);
      blobGeometry.rotateX(-Math.PI / 2);
      blobMaterial = new THREE.MeshBasicMaterial({
        map: CC.TextureGenerator.shadow(), transparent: true, opacity: 0.46,
        depthWrite: false, color: 0xffffff, side: THREE.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
      });
      // Every contact shadow shares one geometry and material, so they are
      // drawn as a single dynamic InstancedMesh instead of hundreds of planes.
      blobInstances = new THREE.InstancedMesh(blobGeometry, blobMaterial, BLOB_CAPACITY);
      blobInstances.count = 0;
      blobInstances.frustumCulled = false;
      blobInstances.renderOrder = 1;
      blobInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(blobInstances);
      beamMaterial = this.beamMaterial();
      beamGeometry = this.headlightBeamGeometry();
      beamInstances = new THREE.InstancedMesh(beamGeometry, beamMaterial, BEAM_CAPACITY);
      beamInstances.count = 0;
      beamInstances.frustumCulled = false;
      beamInstances.renderOrder = 3;
      beamInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(beamInstances);
      return this;
    },

    build() {
      if (built || !scene) return this;
      built = true;
      addRoadDecals();
      addInstancedClutter();
      addStoryProps();
      this.setNight(nightAmount);
      return this;
    },

    beamMaterial() {
      if (!beamMaterial) {
        beamMaterial = coneMaterial(0xfff3d3, 13, new THREE.Vector3(0, 0, 1), 0.02);
      }
      return beamMaterial;
    },

    streetBeamMaterial() {
      if (!streetBeamMaterial) {
        streetBeamMaterial = coneMaterial(0xffd98f, 6.2, new THREE.Vector3(0, -1, 0), 0.03);
      }
      return streetBeamMaterial;
    },

    // Cone apex at the bulb, base 13 m ahead along local +Z.
    headlightBeamGeometry() {
      if (beamGeometry) return beamGeometry;
      beamGeometry = new THREE.ConeGeometry(2.0, 13, 14, 1, true);
      beamGeometry.rotateX(-Math.PI / 2);
      beamGeometry.translate(0, 0, 6.5);
      return beamGeometry;
    },

    // Apex at the lamp, 6 m tall so the base lands just under the sidewalk.
    streetBeamGeometry() {
      if (!this._streetBeamGeometry) {
        const g = new THREE.ConeGeometry(4.2, 6.2, 14, 1, true);
        g.translate(0, -3.1, 0);
        this._streetBeamGeometry = g;
      }
      return this._streetBeamGeometry;
    },

    createHeadlightBeam(x, y, z) {
      // Proxy node keeps position/visible semantics (callers add it to the
      // vehicle tilt group) while all cones draw from one InstancedMesh.
      const proxy = new THREE.Object3D();
      proxy.position.set(x || 0, y || 1, (z || 2) + 0.1);
      proxy.renderOrder = 3;
      proxy.visible = nightAmount > 0.12;
      headlightBeams.push(proxy);
      return proxy;
    },

    attachBlobShadow(parent, width, localY, length) {
      if (!parent || !blobGeometry || !blobInstances) return null;
      // A lightweight proxy keeps the userData API (forceHidden) without a
      // renderable plane per shadow; update() writes the instance matrices.
      const proxy = new THREE.Object3D();
      proxy.position.y = localY || 0.03;
      proxy.scale.set(width || 2, 1, length || width || 2);
      blobs.push({ mesh: proxy, parent: parent, localY: proxy.position.y,
        width: proxy.scale.x, length: proxy.scale.z,
        staticParent: !!(parent.userData && parent.userData.staticBlobShadow) });
      return proxy;
    },

    // Release shadow/headlight proxies owned by a vehicle group that is being
    // swapped out (e.g. when a stolen car's visual is rebuilt to match).
    detachVehicleFx(parent) {
      if (!parent) return;
      for (let i = blobs.length - 1; i >= 0; i--) {
        if (blobs[i].parent === parent) blobs.splice(i, 1);
      }
      for (let i = headlightBeams.length - 1; i >= 0; i--) {
        let node = headlightBeams[i];
        let owned = false;
        while (node) {
          if (node === parent) { owned = true; break; }
          node = node.parent;
        }
        if (owned) headlightBeams.splice(i, 1);
      }
    },

    updateVehicleLights(visual, braking, night) {
      if (!visual) return;
      const n = U.clamp(night == null ? nightAmount : night, 0, 1);
      if (visual.headMat) visual.headMat.emissiveIntensity = 0.34 + n * 1.9;
      if (visual.brakeMat) {
        visual.brakeMat.emissive.setHex(braking ? 0xff2a14 : 0x62120d);
        visual.brakeMat.emissiveIntensity = braking ? 1.7 + n * 1.1 : 0.04 + n * 0.3;
      }
      (visual.beams || []).forEach(function (beam) { beam.visible = n > 0.12; });
    },

    setNight(value) {
      const next = U.clamp(value || 0, 0, 1);
      // Called every frame; only touch shared materials when the level moves.
      if (Math.abs(next - nightAmount) < 0.005) return nightAmount;
      nightAmount = next;
      if (beamMaterial) beamMaterial.uniforms.uOpacity.value = 0.028 + nightAmount * 0.24;
      if (streetBeamMaterial) {
        streetBeamMaterial.uniforms.uOpacity.value = 0.025 + nightAmount * 0.34;
      }
      if (streetBeamMesh) streetBeamMesh.visible = nightAmount > 0.1;
      return nightAmount;
    },

    update(dt, time, player) {
      if (beamMaterial) beamMaterial.uniforms.uTime.value = time || 0;
      if (streetBeamMaterial) streetBeamMaterial.uniforms.uTime.value = time || 0;
      if (beamInstances) {
        let bn = 0;
        for (let i = 0; i < headlightBeams.length && bn < BEAM_CAPACITY; i++) {
          const proxy = headlightBeams[i];
          if (!proxy.parent || !visibleInScene(proxy)) continue;
          proxy.updateWorldMatrix(true, false);
          beamInstances.setMatrixAt(bn++, proxy.matrixWorld);
        }
        beamInstances.count = bn;
        beamInstances.instanceMatrix.needsUpdate = true;
      }
      if (!blobs.length || !blobInstances) return;
      let n = 0;
      const max = Math.min(blobs.length, BLOB_CAPACITY);
      const pp = player && player.pos ? player.pos : null;
      const pcx = pp ? pp.x : 0, pcz = pp ? pp.z : 0;
      const stepDt = Math.min(0.1, Number(dt) || 0);
      for (let i = 0; i < max; i++) {
        const b = blobs[i];
        if (!b.parent) continue;
        if (b.staticParent) {
          // Static building groups never move: bake their shadow matrix and
          // ground clearance once, then only do a cheap distance/visibility
          // test each frame.
          if (!b._staticInit) {
            b.parent.getWorldPosition(tmp);
            b.staticX = tmp.x; b.staticY = tmp.y; b.staticZ = tmp.z;
            b.ground = CC.heightAt ? CC.heightAt(tmp.x, tmp.z) : 0;
            b._staticHeight = tmp.y + b.localY - b.ground;
            dummy.position.set(tmp.x, tmp.y + b.localY, tmp.z);
            dummy.quaternion.identity();
            dummy.scale.set(b.width, 1, b.length);
            dummy.updateMatrix();
            b._staticMatrix = dummy.matrix.clone();
            b._staticInit = true;
          }
          if (b._staticHeight >= 9 || b.mesh.userData.forceHidden) continue;
          if (pp) {
            const sdx = b.staticX - pcx, sdz = b.staticZ - pcz;
            if (sdx * sdx + sdz * sdz > 300 * 300) continue;
          }
          if (!visibleInScene(b.parent)) continue;
          blobInstances.setMatrixAt(n++, b._staticMatrix);
          continue;
        }
        const par = b.parent;
        if (!par.parent || par.parent.isScene) tmp.copy(par.position);
        else par.getWorldPosition(tmp);
        // Ground only affects the airborne cutoff, so re-sampling every frame
        // for hundreds of moving pedestrians is wasted work. Refresh after
        // ~0.4 m of travel or a short interval instead.
        const age = (b.groundAge || 0) + stepDt;
        const mdx = tmp.x - (b.lastX || 0), mdz = tmp.z - (b.lastZ || 0);
        if (b.ground == null || mdx * mdx + mdz * mdz > 0.16 || age >= 0.35) {
          b.ground = CC.heightAt ? CC.heightAt(tmp.x, tmp.z) : 0;
          b.lastX = tmp.x; b.lastZ = tmp.z;
          b.groundAge = 0;
        } else {
          b.groundAge = age;
        }
        const height = tmp.y + b.localY - b.ground;
        if (height >= 9 || !visibleInScene(par) || b.mesh.userData.forceHidden) continue;
        // Keep the gradient flat even when a pedestrian leans or a car tilts.
        dummy.position.set(tmp.x, tmp.y + b.localY, tmp.z);
        dummy.quaternion.identity();
        dummy.scale.set(b.width, 1, b.length);
        dummy.updateMatrix();
        blobInstances.setMatrixAt(n++, dummy.matrix);
      }
      blobInstances.count = n;
      blobInstances.instanceMatrix.needsUpdate = true;
    }
  });
})();
