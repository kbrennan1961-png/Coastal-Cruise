/* Coastal Cruise - civilian traffic and reactive pedestrians. */
(function () {
  'use strict';

  const CC = window.CC;
  const C = CC.C, U = CC.util;
  const rng = CC.rng(77713);
  // Separate stream keeps the new reckless-driver rolls from changing the
  // original deterministic traffic/pedestrian layout.
  const recklessRng = CC.rng(20261120);
  const RECKLESS_BEHAVIORS = ['cutoff', 'tailgate', 'passRight', 'ramCar', 'chasePed', 'runLight'];
  // The giant roach GLB ships two flight clips. Both are used: the kidnapping
  // pose for the takeoff/landing beat and the straight pose for level cruising.
  const ROACH_FLY_LAUNCH = 'giant_cockroach_armature|flying_kidnapping';
  const ROACH_FLY_CRUISE = 'giant_cockroach_armature|flying_straight';

  function pace(kind) { return (CC.pace && CC.pace[kind]) || 1; }

  // Plain-color materials are shared by hex: animal/soldier builds used to
  // allocate a fresh Lambert per part (~100s of duplicates). No caller
  // mutates a plain mat() result (dynamic mats are always created directly).
  const plainMatCache = {};
  function mat(hex) {
    let m = plainMatCache[hex];
    if (!m) {
      m = new THREE.MeshLambertMaterial({
        color: hex, flatShading: true,
        map: CC.TextureGenerator && CC.TextureGenerator.surfaceGrain
          ? CC.TextureGenerator.surfaceGrain() : null
      });
      plainMatCache[hex] = m;
    }
    return m;
  }
  function box(w, h, d, m, x, y, z) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x || 0, y || 0, z || 0);
    mesh.castShadow = true;
    return mesh;
  }
  // Four-wheel pose: ground height at the average of the wheel patches plus
  // pitch/roll from front-rear / left-right samples, so traffic wheels sit
  // on the road over hill crests instead of the body staying level.
  function vehicleWheelPose(x, z, heading, spec, groundOffset) {
    const wb = Math.max(1.6, ((spec && spec.length) || 4.6) * 0.64);
    const track = Math.max(0.9, ((spec && spec.width) || 1.8) * 0.8);
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const rx = Math.cos(heading), rz = -Math.sin(heading);
    const sg = function (px, pz) {
      if (CC.getSurfaceHeight) {
        return CC.getSurfaceHeight(px, pz, { heading: heading, surface: 'paved' });
      }
      const a = CC.underpassVehicleHeightAt
        ? CC.underpassVehicleHeightAt(px, pz, heading, 0)
        : CC.heightAt(px, pz);
      return CC.roadMeshGround ? CC.roadMeshGround(px, pz, a, 'paved') : a;
    };
    const hFL = sg(x + fx * wb * 0.5 - rx * track * 0.5, z + fz * wb * 0.5 - rz * track * 0.5);
    const hFR = sg(x + fx * wb * 0.5 + rx * track * 0.5, z + fz * wb * 0.5 + rz * track * 0.5);
    const hRL = sg(x - fx * wb * 0.5 - rx * track * 0.5, z - fz * wb * 0.5 - rz * track * 0.5);
    const hRR = sg(x - fx * wb * 0.5 + rx * track * 0.5, z - fz * wb * 0.5 + rz * track * 0.5);
    return {
      groundY: (hFL + hFR + hRL + hRR) * 0.25 + (groundOffset || 0),
      pitch: U.clamp(-Math.atan2((hFL + hFR) * 0.5 - (hRL + hRR) * 0.5, wb), -0.45, 0.45),
      roll: U.clamp(Math.atan2((hFR + hRR) * 0.5 - (hFL + hRL) * 0.5, track), -0.45, 0.45)
    };
  }
  function cylinder(rt, rb, h, segs, m, x, y, z) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), m);
    mesh.position.set(x || 0, y || 0, z || 0);
    mesh.castShadow = true;
    return mesh;
  }

  // Shared soldier geometry/materials. One template character is cloned for
  // every platoon member, so the marching platoons do not multiply hundreds of
  // tiny MeshLambertMaterials and BoxGeometries.
  let soldierAssetsCache = null;
  let iranianFlagMatCache = null;
  function iranianFlagMat() {
    if (iranianFlagMatCache) return iranianFlagMatCache;
    const c = document.createElement('canvas');
    c.width = 160; c.height = 84;
    const g = c.getContext('2d');
    g.fillStyle = '#239f4a'; g.fillRect(0, 0, 160, 28);
    g.fillStyle = '#ffffff'; g.fillRect(0, 28, 160, 28);
    g.fillStyle = '#da0000'; g.fillRect(0, 56, 160, 28);
    // Simplified central emblem.
    g.fillStyle = '#da0000';
    g.beginPath(); g.arc(80, 42, 7, 0, Math.PI * 2); g.fill();
    g.fillRect(76, 34, 8, 20);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    iranianFlagMatCache = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide });
    return iranianFlagMatCache;
  }
  function flagCanvasTexture() {
    const c = document.createElement('canvas');
    c.width = 160; c.height = 84;
    const g = c.getContext('2d');
    const stripe = c.height / 13;
    for (let i = 0; i < 13; i++) {
      g.fillStyle = i % 2 === 0 ? '#b3192d' : '#f4f1e8';
      g.fillRect(0, i * stripe, c.width, stripe + 0.5);
    }
    g.fillStyle = '#243b73';
    g.fillRect(0, 0, 68, stripe * 7);
    g.fillStyle = '#ffffff';
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 5; col++) {
        const x = 7 + col * 13 + (row % 2) * 6, y = 6 + row * 10;
        g.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 1.5 : 3.2;
          if (k === 0) g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
          else g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        g.closePath(); g.fill();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  function soldierAssets() {
    if (soldierAssetsCache) return soldierAssetsCache;
    const olive = mat(0x4c5a3b), oliveDark = mat(0x35402d), oliveVest = mat(0x606d49);
    const webbing = mat(0x8a7953), rifleDark = mat(0x242a28), rifleMetal = mat(0x5c6467);
    const skin = mat(0xc98d68);
    const template = CC.CharacterFactory.build({
      skin: 0xc98d68, shirt: 0x4c5a3b, pants: 0x343d2c,
      shoes: 0x242722, hair: 0x2d2721
    });
    template.group.name = 'soldierTemplate';
    template.legL.name = 'soldierLegL';
    template.legR.name = 'soldierLegR';
    template.armL.name = 'soldierArmL';
    template.armR.name = 'soldierArmR';
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.29, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), oliveDark);
    helmet.position.y = 2.03;
    helmet.castShadow = true;
    template.group.add(helmet);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 10), oliveDark);
    brim.position.set(0, 1.99, 0.1);
    template.group.add(brim);
    template.group.add(box(0.62, 0.66, 0.1, oliveVest, 0, 1.16, 0.31));
    [-0.2, 0.2].forEach(function (x) {
      template.group.add(box(0.16, 0.18, 0.1, webbing, x, 1.02, 0.38));
    });
    template.group.add(box(0.12, 0.5, 0.12, webbing, -0.29, 1.22, -0.02));

    soldierAssetsCache = {
      template: template,
      footOffset: template.footOffset || 0,
      mats: { olive: olive, oliveDark: oliveDark, rifleDark: rifleDark, rifleMetal: rifleMetal, skin: skin },
      geo: {
        stock: new THREE.BoxGeometry(0.12, 0.92, 0.12),
        barrel: new THREE.CylinderGeometry(0.035, 0.035, 1.35, 6),
        magazine: new THREE.BoxGeometry(0.1, 0.3, 0.09),
        pole: new THREE.CylinderGeometry(0.045, 0.055, 1.7, 7),
        finial: new THREE.SphereGeometry(0.09, 6, 5),
        flag: new THREE.PlaneGeometry(1.7, 0.9)
      },
      flagMat: new THREE.MeshLambertMaterial({ map: flagCanvasTexture(), side: THREE.DoubleSide })
    };
    return soldierAssetsCache;
  }

  // Shared animated soldier rigs baked offline into js/*Assets.js:
  //   wehrmacht        - WW2 German Wehrmacht Soldier (airport guards)
  //   umbrella_soldier - RE7 Umbrella Soldier (marching platoons)
  //   robo_soldier     - Robo-soldier (Neon City Island patrols)
  //   rus_soldier      - Rus soldier (refinery guards)
  //   police_officer   - PoliceMan (beat cops)
  // The box template above stays as an automatic fallback if a rig cannot load.
  const SOLDIER_RIG_KEYS = {
    wehrmacht: 'wehrmacht',
    umbrella: 'umbrella_soldier',
    robo: 'robo_soldier',
    rus: 'rus_soldier',
    police: 'police_officer'
  };
  const rigRifleCache = {};
  function soldierRigAvailable(key) {
    const DL = CC.DownloadedCharacterLoader;
    return !!(key && DL && DL.build && CC.DownloadedAssets &&
      CC.DownloadedAssets.creatures && CC.DownloadedAssets.creatures[key]);
  }
  function rigRifleMesh(style) {
    const key = style || 'kar98k';
    if (!rigRifleCache[key]) {
      const wood = 0x7a5232, woodDark = 0x4e321c, steel = 0x3c4146;
      const polymer = 0x2f3438, darkSteel = 0x24282b;
      let parts;
      if (key === 'ak') {
        parts = [
          [new THREE.BoxGeometry(0.046, 0.40, 0.085), 0, -0.16, 0.01, wood],
          [new THREE.BoxGeometry(0.052, 0.12, 0.10), 0, -0.33, 0.018, woodDark],
          [new THREE.BoxGeometry(0.044, 0.15, 0.07), 0, -0.02, 0.015, woodDark],
          [new THREE.BoxGeometry(0.052, 0.30, 0.095), 0, 0.12, 0, steel],
          [new THREE.BoxGeometry(0.044, 0.24, 0.075), 0, 0.36, 0.005, wood],
          [new THREE.CylinderGeometry(0.013, 0.013, 0.42, 6), 0, 0.66, 0, darkSteel],
          [new THREE.BoxGeometry(0.018, 0.04, 0.03), 0, 0.83, 0.02, darkSteel],
          [new THREE.BoxGeometry(0.04, 0.22, 0.07), 0.015, 0.08, 0.085, darkSteel],
          [new THREE.BoxGeometry(0.038, 0.12, 0.065), 0.03, -0.02, 0.10, darkSteel]
        ];
      } else if (key === 'tactical') {
        parts = [
          [new THREE.BoxGeometry(0.05, 0.36, 0.085), 0, -0.14, 0.01, polymer],
          [new THREE.BoxGeometry(0.056, 0.12, 0.10), 0, -0.30, 0.015, polymer],
          [new THREE.BoxGeometry(0.048, 0.14, 0.075), 0, -0.02, 0.02, polymer],
          [new THREE.BoxGeometry(0.055, 0.34, 0.10), 0, 0.16, 0, darkSteel],
          [new THREE.BoxGeometry(0.046, 0.22, 0.075), 0, 0.42, 0, polymer],
          [new THREE.CylinderGeometry(0.013, 0.013, 0.36, 6), 0, 0.67, 0, darkSteel],
          [new THREE.BoxGeometry(0.02, 0.05, 0.035), 0, 0.82, 0.024, darkSteel],
          [new THREE.BoxGeometry(0.042, 0.20, 0.07), 0.006, 0.13, 0.085, darkSteel],
          [new THREE.CylinderGeometry(0.018, 0.018, 0.22, 6), 0, 0.20, -0.085, darkSteel]
        ];
      } else {
        parts = [
          [new THREE.BoxGeometry(0.052, 0.44, 0.10), 0, -0.12, 0.015, wood],
          [new THREE.BoxGeometry(0.058, 0.14, 0.125), 0, -0.31, 0.02, woodDark],
          [new THREE.BoxGeometry(0.05, 0.16, 0.075), 0, -0.01, 0.01, woodDark],
          [new THREE.BoxGeometry(0.046, 0.36, 0.075), 0, 0.25, 0, wood],
          // Cylinder default axis is +Y, matching the rifle's barrel direction.
          [new THREE.CylinderGeometry(0.014, 0.014, 0.46, 6), 0, 0.56, 0, steel],
          [new THREE.BoxGeometry(0.02, 0.03, 0.035), 0, 0.75, 0.026, steel],
          [new THREE.BoxGeometry(0.10, 0.026, 0.026), 0.055, 0.025, 0.05, steel],
          [new THREE.SphereGeometry(0.022, 6, 5), 0.105, 0.025, 0.05, steel]
        ];
      }
      // Merge the whole weapon into one vertex-colored mesh so each soldier
      // only pays one draw call for its gun.
      const pos = [], norm = [], col = [];
      const v = new THREE.Vector3();
      const c = new THREE.Color();
      parts.forEach(function (p) {
        const g = p[0].index ? p[0].toNonIndexed() : p[0];
        const gp = g.attributes.position, gn = g.attributes.normal;
        c.setHex(p[4]);
        for (let i = 0; i < gp.count; i++) {
          v.fromBufferAttribute(gp, i);
          pos.push(v.x + p[1], v.y + p[2], v.z + p[3]);
          norm.push(gn.getX(i), gn.getY(i), gn.getZ(i));
          col.push(c.r, c.g, c.b);
        }
        g.dispose();
        p[0].dispose();
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.computeBoundingSphere();
      rigRifleCache[key] = {
        geo: geo,
        mat: new THREE.MeshLambertMaterial({ vertexColors: true })
      };
    }
    const mesh = new THREE.Mesh(rigRifleCache[key].geo, rigRifleCache[key].mat);
    mesh.name = key === 'ak' ? 'AKRifle' : (key === 'tactical' ? 'TacticalRifle' : 'Kar98k');
    mesh.castShadow = true;
    return mesh;
  }
  function addSlungRifle(unit, style, height) {
    const fit = (height || 1.75) / 1.75;
    const rifle = rigRifleMesh(style || 'kar98k');
    rifle.scale.setScalar(fit);
    // Slung diagonally across the back (front is +Z in Three.js).
    rifle.position.set(0.06 * fit, 1.16 * fit, -0.215 * fit);
    rifle.rotation.set(0.12, 0, 2.52);
    unit.group.add(rifle);
    unit.slungRifle = rifle;
    unit.rifle = rifle;
    return rifle;
  }
  function addAimRifle(unit, style) {
    const rifle = rigRifleMesh(style || 'kar98k');
    rifle.visible = false;
    const rig = unit.rig;
    const grip = rig && (rig.group.getObjectByName('grip_R') || rig.group.getObjectByName('hand_R'));
    if (grip) {
      rifle.position.set(0, grip.name === 'grip_R' ? 0 : 0.12, 0);
      grip.add(rifle);
    } else {
      rifle.position.set(0.2, 1.35, 0.3);
      unit.group.add(rifle);
    }
    unit.aimRifle = rifle;
    return rifle;
  }
  function setRigClip(unit, name) {
    if (!unit.rig || unit.rigClip === name) return;
    unit.rigClip = name;
    unit.rig.setClip(name, true);
  }
  function addRigBlobShadow(unit, height) {
    if (unit.blobShadow || !CC.EnvironmentManager || !CC.EnvironmentManager.attachBlobShadow) return;
    try {
      const fit = (height || 1.75) / 1.75;
      unit.blobShadow = CC.EnvironmentManager.attachBlobShadow(
        unit.group, 1.15 * fit, 0.028, 1.05 * fit);
    } catch (e) {}
  }
  function loadSoldierRig(unit, key, opts) {
    opts = opts || {};
    const DL = CC.DownloadedCharacterLoader;
    if (!unit || !DL || !DL.build) return Promise.resolve(null);
    unit.rigPending = true;
    unit.rigKey = key;
    unit.rigHeight = opts.height || 1.75;
    let task;
    try {
      task = DL.build(key, { clip: opts.clip || 'Idle', scale: opts.scale || 1 });
    } catch (e) {
      task = Promise.resolve(null);
    }
    return Promise.resolve(task).then(function (rig) {
      unit.rigPending = false;
      if (!rig || !unit.group || !unit.group.parent) return null;
      unit.rig = rig;
      unit.rigClip = 'Idle';
      rig.group.name = 'SoldierRig:' + key;
      rig.group.traverse(function (o) {
        o.userData = o.userData || {};
        o.userData.dynamic = true;
        if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
      });
      unit.group.add(rig.group);
      if (unit.fallbackGroup) unit.fallbackGroup.visible = false;
      if (unit.onSoldierRigReady) unit.onSoldierRigReady(rig);
      else if (unit.onWehrmachtRigReady) unit.onWehrmachtRigReady(rig);
      addRigBlobShadow(unit, unit.rigHeight);
      return rig;
    }).catch(function () {
      unit.rigPending = false;
      if (unit.onSoldierRigFailed) unit.onSoldierRigFailed();
      else if (unit.onWehrmachtRigFailed) unit.onWehrmachtRigFailed();
      return null;
    });
  }
  function wehrmachtAvailable() { return soldierRigAvailable(SOLDIER_RIG_KEYS.wehrmacht); }
  function setWehrmachtClip(unit, name) { setRigClip(unit, name); }
  function addSlungWehrmachtRifle(unit) {
    return addSlungRifle(unit, 'kar98k', unit.rigHeight || 1.75);
  }
  function addAimWehrmachtRifle(unit) { return addAimRifle(unit, 'kar98k'); }
  function loadWehrmachtRig(unit) {
    return loadSoldierRig(unit, SOLDIER_RIG_KEYS.wehrmacht, { height: 1.75 });
  }

  // Public hooks used by NeonCityIsland.js (loaded before this file, but its
  // build() runs after all scripts are loaded).
  CC.SoldierRigs = {
    keys: SOLDIER_RIG_KEYS,
    available: soldierRigAvailable,
    load: loadSoldierRig,
    setClip: setRigClip,
    update: function (unit, dt, clip) {
      if (!unit || !unit.rig) return false;
      if (clip) setRigClip(unit, clip);
      unit.rig.update(dt);
      return true;
    },
    makeRifle: rigRifleMesh,
    addSlungRifle: addSlungRifle,
    addAimRifle: addAimRifle,
    addBlobShadow: addRigBlobShadow
  };

  /* ---------- traffic ---------- */
  const trafficKinds = ['car', 'car', 'truck', 'car', 'cart'];
  const trafficColors = [0xd9d6c9, 0x7d9ab5, 0xc67d6a, 0x9fb08b, 0xd6b45f, 0x6f7f8c, 0xe0e3e6];

  // A road end deep in the woods with no connecting street is not a useful
  // place for traffic to appear or vanish. Mark those ends once so spawning
  // can avoid them and cars already on the road can turn around instead.
  function terminalHidden(road, atEnd) {
    const pt = atEnd ? road.points[road.points.length - 1] : road.points[0];
    const x = pt[0], z = pt[1];
    const forests = (CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.forest) || [];
    for (let i = 0; i < forests.length; i++) {
      const f = forests[i];
      if (Math.hypot(x - f.x, z - f.z) < f.r * 0.95) return true;
    }
    let nearest = Infinity;
    const segs = CC.roadSegments || [];
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (s.roadIndex === road._index) continue;
      nearest = Math.min(nearest, U.distanceToSegment(x, z, s.ax, s.az, s.bx, s.bz).dist);
    }
    return nearest > 22;
  }
  function cacheTrafficEndpoints() {
    CC.roadDefs.forEach(function (road) {
      road._hiddenStart = terminalHidden(road, false);
      road._hiddenEnd = terminalHidden(road, true);
    });
  }

  // Where an open road meets another street, traffic turns onto that street
  // instead of wrapping to the far end of its own road. This is what makes the
  // north Dune/Harbor hairpin a sharp on-road turn rather than a spawn point.
  function roadConnection(road, atEnd) {
    // Business-only / reserved roads never accept through traffic. In
    // particular Park Loop B's T-junction at River Port Road must make NPC
    // cars turn back instead of queueing up at the security gate.
    if (road.noNpcCars || road.noTraffic || road.militaryOnly) return null;
    const pt = atEnd ? road.points[road.points.length - 1] : road.points[0];
    const x = pt[0], z = pt[1];
    const tangent = CC.sampleRoad(road, atEnd ? Math.max(0, road._length - 0.5) : 0.5);
    const inX = atEnd ? tangent.dx : -tangent.dx;
    const inZ = atEnd ? tangent.dz : -tangent.dz;
    let best = null;
    const segs = CC.roadSegments || [];
    CC.roadDefs.forEach(function (other) {
      if (other === road || (other.type !== 'paved' && !other.allowNpcTraffic) || !other._cum) return;
      if (other.noNpcCars || other.noTraffic || other.militaryOnly) return;
      for (let i = 0; i < segs.length; i++) {
        const seg = segs[i];
        if (seg.roadIndex !== other._index) continue;
        const r = U.distanceToSegment(x, z, seg.ax, seg.az, seg.bx, seg.bz);
        if (r.dist > 18 || (best && r.dist >= best.dist)) continue;
        const s = (other._cum[seg.segIndex] || 0) + r.t * seg.len;
        let dir;
        if (other.oneWay) dir = other.oneWay;
        else if (s < 4) dir = 1;
        else if (other._length - s < 4) dir = -1;
        else {
          const p = CC.sampleRoad(other, s);
          dir = p.dx * inX + p.dz * inZ >= 0 ? 1 : -1;
        }
        // Don't connect into the wrong end of a one-way road.
        if (other.oneWay === 1 && s > other._length - 4) continue;
        if (other.oneWay === -1 && s < 4) continue;
        best = { road: other, s: s, dir: dir, dist: r.dist };
      }
    });
    return best;
  }
  function cacheRoadConnections() {
    CC.roadDefs.forEach(function (road) {
      road._startConnection = roadConnection(road, false);
      road._endConnection = roadConnection(road, true);
    });
  }

  /* Buses follow a closed loop of paved streets. The path is sampled at a
     fixed spacing and already includes the near-curb lane offset, so the bus
     never needs to steer across oncoming traffic. */
  function buildBusPath(legs, stops) {
    const points = [];
    legs.forEach(function (leg, legIndex) {
      const road = CC.roadDefs[leg.road];
      if (!road || !road._length) return;
      // sampleRoad wraps an out-of-range s back to the other end of the road.
      // Clamp BOTH ends: a leg that starts at road._length used to jump to the
      // road's first point, so the bus drove across town facing backwards.
      const maxS = road._length - 0.02;
      const from = U.clamp(leg.from, 0, maxS);
      const endS = U.clamp(leg.to, 0, maxS);
      const span = Math.abs(endS - from);
      const steps = Math.max(2, Math.ceil(span / 4));
      for (let i = 0; i <= steps; i++) {
        const s = from + (endS - from) * (i / steps);
        const p = CC.sampleRoad(road, s);
        const tx = p.dx * leg.dir, tz = p.dz * leg.dir;
        const nx = -tz, nz = tx;
        const lane = road.width * 0.5 - 1.2;
        points.push({
          x: p.x + nx * lane, z: p.z + nz * lane,
          dx: tx, dz: tz, s: s, roadIndex: leg.road, stopIndex: -1,
          turnaround: legIndex > 0 && i === 0
        });
      }
    });
    if (points.length < 3) return null;
    // Face the direction the bus actually travels between sampled points.
    // At junction hops this differs from the old road tangent and used to
    // leave the bus pointing the opposite way while it moved.
    points.forEach(function (p, i) {
      // Turnarounds add two points at the same spot; look ahead for the next
      // moving point so the bus faces the way it is about to leave.
      for (let j = 1; j <= 4; j++) {
        const next = points[(i + j) % points.length];
        const sx = next.x - p.x, sz = next.z - p.z;
        const l = Math.hypot(sx, sz);
        if (l > 0.2) { p.dx = sx / l; p.dz = sz / l; break; }
      }
    });
    let length = 0;
    points.forEach(function (p, i) {
      p.pathS = length;
      const next = points[(i + 1) % points.length];
      length += Math.hypot(next.x - p.x, next.z - p.z);
    });
    const turnarounds = points.filter(function (p) { return p.turnaround; })
      .map(function (p) { return p.pathS; });
    (stops || []).forEach(function (stop, stopIndex) {
      let best = Infinity, bestPoint = null;
      points.forEach(function (p) {
        if (p.roadIndex !== stop.roadIndex) return;
        const d = Math.abs(p.s - stop.s);
        if (d < best) { best = d; bestPoint = p; }
      });
      if (bestPoint && best < 8) {
        bestPoint.stopIndex = stopIndex;
        stop.pathS = bestPoint.pathS;
      } else {
        stop.pathS = 0;
      }
    });
    return { points: points, length: length, turnarounds: turnarounds };
  }
  function forwardDistance(from, to, length) {
    if (!(length > 0) || !isFinite(length)) return 0;
    let d = (to - from) % length;
    if (d < 0) d += length;
    return isFinite(d) ? d : 0;
  }

  class TransitBus {
    constructor(scene, route, startOffset, busIndex) {
      this.route = route;
      this.pathPos = startOffset % route.length;
      this.visual = CC.VehicleFactory.build('bus', 0x2f7f7a);
      this.group = this.visual.group;
      this.groundOffset = this.visual.groundOffset || 0;
      scene.add(this.group);
      this.baseSpeed = U.randRange(rng, 12, 15) * pace('traffic');
      this.speed = this.baseSpeed;
      this.target = this.baseSpeed;
      this.radius = this.visual.spec.radius;
      this.dwell = 0;
      this.activeStop = -1;
      this.riders = [];
      this.hornCooldown = 0;
      this.busIndex = busIndex;
      this.exhaustTimer = Math.random() * 0.25;
      this.heavySmoker = false;
      this.turnaroundCooldown = 0;
      this.update(0, { pos: { x: 0, z: 0 }, forward: function () { return { x: 0, z: 0 }; } }, null, null);
    }

    sampleRoute() {
      const pts = this.route.points, n = pts.length;
      const pos = ((this.pathPos % this.route.length) + this.route.length) % this.route.length;
      let i = 0;
      while (i < n - 1 && pts[i + 1].pathS <= pos) i++;
      const a = pts[i], b = pts[(i + 1) % n];
      const s1 = i === n - 1 ? this.route.length : b.pathS;
      const t = U.clamp((pos - a.pathS) / Math.max(0.001, s1 - a.pathS), 0, 1);
      const dx = a.dx + (b.dx - a.dx) * t;
      const dz = a.dz + (b.dz - a.dz) * t;
      const l = Math.hypot(dx, dz) || 1;
      return {
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
        dx: dx / l, dz: dz / l
      };
    }

    boardOrAlight(stopIndex) {
      const stops = CC.Details && CC.Details.busStops || [];
      const stop = stops[stopIndex];
      if (!stop) return;
      this.activeStop = stopIndex;
      this.dwell = U.randRange(rng, 3.2, 4.6);
      this.speed = 0;
      if (!NPCSystem) return;
      NPCSystem.busStopsServed++;
      let dropped = 0;
      for (let i = this.riders.length - 1; i >= 0 && dropped < 2; i--) {
        const rider = this.riders.splice(i, 1)[0];
        NPCSystem.releaseBusPassenger(rider, stop);
        NPCSystem.busAlightings++;
        dropped++;
      }
      let boarded = 0;
      while (stop.waiting.length && this.riders.length < 8 && boarded < 4) {
        const rider = stop.waiting.shift();
        rider.inVehicle = true;
        rider.group.visible = false;
        rider.pickupCooldown = 10;
        this.riders.push(rider);
        NPCSystem.busBoardings++;
        boarded++;
      }
      NPCSystem.topUpBusStop(stop, 1);
      const player = NPCSystem.currentPlayer;
      if (player && U.distance2D(player.pos.x, player.pos.z, stop.x, stop.z) < 48 &&
          CC.Game && CC.Game.showMessage) {
        CC.Game.showMessage('Bus ' + (this.busIndex + 1) + ' — ' + stop.name, 1.8);
      }
    }

    update(dt, player, all, world, audio) {
      if (this.disabled) return;
      const stops = (CC.Details && CC.Details.busStops) || [];
      let nextStop = -1, nextDist = Infinity;
      for (let i = 0; i < stops.length; i++) {
        const stop = stops[i];
        if (stop.pathS == null) continue;
        const d = forwardDistance(this.pathPos, stop.pathS, this.route.length);
        if (d < nextDist) { nextDist = d; nextStop = i; }
      }
      this.dwell = Math.max(0, this.dwell - dt);
      this.turnaroundCooldown = Math.max(0, this.turnaroundCooldown - dt);
      let target = this.baseSpeed;
      if (nextDist < 45 && nextStop >= 0) {
        target = Math.min(target, U.clamp((nextDist - 5) / 40, 0, 1) * this.baseSpeed);
      }
      // Ease to a stop at each end of an out-and-back leg so the U-turn does
      // not happen while the bus is still travelling at full speed facing the
      // old direction.
      let turnDist = Infinity;
      const turnarounds = this.route.turnarounds || [];
      for (let i = 0; i < turnarounds.length; i++) {
        const d = forwardDistance(this.pathPos, turnarounds[i], this.route.length);
        if (d < turnDist) turnDist = d;
      }
      if (turnDist < 20) {
        target = Math.min(target, U.clamp((turnDist - 3) / 17, 0, 1) * this.baseSpeed);
      }
      if (turnDist < 3.5 && this.turnaroundCooldown <= 0) {
        this.turnaroundCooldown = 4;
        this.dwell = Math.max(this.dwell, 1.1);
      }
      if (this.dwell > 0) target = 0;
      this.target = target;
      this.speed = U.damp(this.speed, target, target < this.speed ? 3.6 : 1.4, dt);
      this.pathPos = (this.pathPos + this.speed * dt) % this.route.length;

      const arrivalRadius = Math.max(2.2, this.speed * dt + 1.8);
      for (let i = 0; i < stops.length; i++) {
        const stop = stops[i];
        if (stop.pathS == null || this.activeStop === i) continue;
        if (forwardDistance(this.pathPos, stop.pathS, this.route.length) < arrivalRadius) {
          this.boardOrAlight(i);
          break;
        }
      }
      // activeStop stays set until a different stop is served, so the same
      // platform cannot board/alight twice while the bus is dwelling there.

      const p = this.sampleRoute();
      const busY = CC.getSurfaceHeight
        ? CC.getSurfaceHeight(p.x, p.z, { surface: 'paved', mode: 'vehicle' })
        : CC.heightAt(p.x, p.z);
      this.group.position.set(p.x, busY + this.groundOffset, p.z);
      const desiredHeading = Math.atan2(p.dx, p.dz);
      let headingDelta = ((desiredHeading - this.group.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (headingDelta < -Math.PI) headingDelta += Math.PI * 2;
      // At a U-turn the route direction reverses in one point. Snap instead of
      // easing through 180 degrees while the bus is already moving again.
      if (Math.abs(headingDelta) > Math.PI * 0.55) this.group.rotation.y = desiredHeading;
      else this.group.rotation.y = U.angleLerp(this.group.rotation.y, desiredHeading, 1 - Math.exp(-7 * dt));
      const spin = (this.speed / this.visual.spec.wheelRadius) * dt;
      for (let i = 0; i < this.visual.wheels.length; i++) this.visual.wheels[i].rotation.y += spin;
      const braking = this.target < this.speed - 1.2;
      if (CC.EnvironmentManager) {
        const night = CC.Weather ? U.clamp(CC.Weather.night || 0, 0, 1) : 0;
        CC.EnvironmentManager.updateVehicleLights(this.visual, braking, night);
      }
      this.emitExhaust(dt);

      this.hornCooldown = Math.max(0, this.hornCooldown - dt);
      if (!player || !player.pos) return;
      // On foot the OBB walker pass resolves the full bus body (not just a
      // small centre circle), so the bus is solid along its entire length.
      if (player.isPedestrian) return;
      const ddx = player.pos.x - p.x, ddz = player.pos.z - p.z;
      const dist = Math.hypot(ddx, ddz);
      const minD = this.radius + ((player.spec && player.spec.radius) || 0.8);
      if (dist < minD && dist > 0.01) {
        const nx = ddx / dist, nz = ddz / dist;
        player.pos.x = p.x + nx * minD;
        player.pos.z = p.z + nz * minD;
        const impact = Math.abs(player.speed || 0);
        player.speed *= 0.55;
        if (player.latVel != null) player.latVel += (Math.random() - 0.5) * 3;
        if (player.registerCrash && impact > 8) player.registerCrash(impact);
        if (this.hornCooldown <= 0) {
          this.hornCooldown = 2.5;
          if (audio) audio.honk(0.8);
        }
      }
    }

    emitExhaust(dt) {
      const world = CC.World;
      if (CC.PSXDetailPass && CC.PSXDetailPass.pureStaticMode) return;
      if (!world || !world.particles || this.disabled) return;
      this.exhaustTimer -= dt;
      const heavy = !!this.heavySmoker;
      const interval = heavy ? 0.42 : 0.85;
      if (this.exhaustTimer > 0) return;
      this.exhaustTimer = interval;
      const x = this.group.position.x, z = this.group.position.z;
      const h = this.group.rotation.y;
      const fx = Math.sin(h), fz = Math.cos(h);
      const rx = Math.cos(h), rz = -Math.sin(h);
      const spec = this.visual.spec || {};
      const len = spec.length || 9.5;
      const width = spec.width || 2.6;
      const ex = x - fx * len * 0.53 + rx * width * 0.22;
      const ey = this.group.position.y + 0.45;
      const ez = z - fz * len * 0.53 + rz * width * 0.22;
      const moving = Math.abs(this.speed || 0) > 0.4;
      const color = heavy ? 0x9ea3a7 : 0xb6babe;
      const strength = heavy ? 0.05 : 0.02;
      const opts = this._exhaustOpts || (this._exhaustOpts = {});
      opts.spread = 0.06; opts.rise = 0.1; opts.vy = 0.22; opts.vxz = 0.1;
      opts.life = heavy ? 0.42 : 0.26; opts.vx = -fx * 0.45; opts.vz = -fz * 0.45; opts.baseVy = 0.02;
      world.particles.spawn(ex, ey, ez, 1, color, strength, opts);
      if (heavy && moving && Math.random() < 0.1) world.particles.spawn(ex - fx * 0.05, ey + 0.02, ez - fz * 0.05, 1, 0x9a9fa3, strength * 0.55, opts);
    }
  }

  class TrafficCar {
    constructor(scene, road, s, dir, kind) {
      this.road = road;
      this.s = s;
      this.dir = dir;
      this.kind = kind;
      this.visual = CC.VehicleFactory.build(kind, U.pick(rng, trafficColors));
      this.color = this.visual.color;
      this.group = this.visual.group;
      this.groundOffset = this.visual.groundOffset || 0;
      scene.add(this.group);
      this.baseSpeed = pace('traffic') * (kind === 'cart' ? U.randRange(rng, 8, 11) :
        kind === 'truck' ? U.randRange(rng, 12, 16) : U.randRange(rng, 13, 19));
      this.cruiseSpeed = this.baseSpeed;
      this.speed = this.baseSpeed;
      this.target = this.baseSpeed;
      this.radius = this.visual.spec.radius;
      const laneMax = Math.max(0.8, road.width * 0.5 - this.radius - 0.35);
      this.baseLane = Math.min(2.7, laneMax);
      this.lane = this.baseLane;
      this.laneOffset = this.baseLane;
      this.laneTarget = this.baseLane;
      this.reckless = recklessRng() < 0.18;
      this.behavior = 'normal';
      this.behaviorTimer = U.randRange(recklessRng, 5, 16);
      this.avoidTimer = 0;
      this.avoidingSoldiers = false;
      this.recklessCrashCooldown = 0;
      this.hornCooldown = 0;
      this.yieldingPed = false;
      this.exhaustTimer = Math.random() * 0.25;
      this.heavySmoker = false;
      this.smokePuffCooldown = 0;
      this.group.rotation.y = 0;
      this._laneInit = false;
      this._laneRx = 0;
      this._laneRz = 1;
    }

    // Place the car at its current road/s/dir/lane for spawn checks before
    // its first simulation update. Keeps the visual pose in sync with the
    // road graph coordinates that update() will use next frame.
    syncSpawnPose() {
      const road = this.road;
      if (!road || !(road._length > 0)) return;
      const p = CC.sampleRoad(road, this.s, this._spawnSmp || (this._spawnSmp = {}));
      const tx = p.dx * this.dir, tz = p.dz * this.dir;
      const rx = -tz, rz = tx;
      const laneMax = Math.max(0.8, road.width * 0.5 - this.radius - 0.35);
      this.baseLane = Math.min(2.7, laneMax);
      this.lane = this.laneOffset = this.laneTarget = this.baseLane;
      const x = p.x + rx * this.baseLane;
      const z = p.z + rz * this.baseLane;
      const heading = Math.atan2(tx, tz);
      const pose = vehicleWheelPose(x, z, heading, this.visual.spec, this.groundOffset);
      this.group.position.set(x, pose.groundY, z);
      this.group.rotation.order = 'YXZ';
      this.group.rotation.y = heading;
      this.group.rotation.x = pose.pitch;
      this.group.rotation.z = pose.roll;
      this._laneInit = false;
      this._wheelPose = null;
      this._poseT = 0;
      this._poseY = null;
      this._sigCd = 0;
      this._sigNear = null;
      this._flowScanCd = 0;
      this._flowCap = null;
    }

    leaveRoad(atEnd) {
      const road = this.road;
      const conn = atEnd ? road._endConnection : road._startConnection;
      if (conn && conn.road) {
        this.road = conn.road;
        this.dir = conn.dir;
        this.s = U.clamp(conn.s + this.dir * 6, 6, conn.road._length - 6);
        this.speed *= 0.78;
      } else {
        // No connecting street: make a tight U-turn short of the woods.
        this.dir = atEnd ? -1 : 1;
        this.s = atEnd ? road._length - 8 : 8;
        this.speed *= 0.6;
      }
      // Snap the nose to the new tangent immediately. Lerping around a
      // direction reversal made cars visibly drive tail-first across the turn.
      this._snapHeading = true;
      this._passTimer = 0;
      this._laneInit = false;
      this._wheelPose = null;
      this._poseT = 0;
      this._poseY = null;
      this._sigCd = 0;
      this._sigNear = null;
      this._flowScanCd = 0;
      this._flowCap = null;
    }

    update(dt, player, all, world, audio, ctx) {
      if (this.disabled) return;
      const sys = CC.NPCSystem || {};
      ctx = ctx || {};
      const drivers = ctx.drivers || all || [];
      const soldiers = ctx.soldiers || sys.soldiers || [];
      const peds = ctx.pedestrians || sys.pedestrians || [];
      let road = this.road;
      const roadCars = (ctx.trafficByRoad && ctx.trafficByRoad.get(road)) || all;
      const startLaneMax = Math.max(0.8, road.width * 0.5 - this.radius - 0.35);
      this.baseLane = Math.min(2.7, startLaneMax);

      // Reckless impulses rotate on their own RNG stream. Normal drivers stay
      // normal; roughly one car in five cycles through the bad behaviors.
      this.behaviorTimer -= dt;
      if (this.behaviorTimer <= 0) {
        this.behaviorTimer = U.randRange(recklessRng, 6, 14);
        const next = this.reckless ? U.pick(recklessRng, RECKLESS_BEHAVIORS) : 'normal';
        if (next !== 'normal' && next !== this.behavior && sys.recklessEvents != null) sys.recklessEvents++;
        this.behavior = next;
      }
      this.avoidTimer = Math.max(0, this.avoidTimer - dt);
      this.recklessCrashCooldown = Math.max(0, this.recklessCrashCooldown - dt);
      this.smokePuffCooldown = Math.max(0, (this.smokePuffCooldown || 0) - dt);
      this._flowScanCd = Math.max(0, (this._flowScanCd || 0) - dt);

      const oldCarX = this.group.position.x, oldCarZ = this.group.position.z;
      const rp0 = CC.sampleRoad(road, this.s, this._smp0 || (this._smp0 = {}));
      const fx0 = rp0.dx * this.dir, fz0 = rp0.dz * this.dir;
      const rx0 = -fz0, rz0 = fx0;

      let gap = Infinity, lead = null;
      // Only cars sharing this road can be the next car ahead. The per-frame
      // bucket keeps this linear in cars-per-road instead of all town traffic.
      for (let i = 0; i < roadCars.length; i++) {
        const o = roadCars[i];
        if (o === this || o.disabled || o.road !== road || o.dir !== this.dir) continue;
        if (Math.abs((o.laneOffset || 0) - this.laneOffset) > 2.35) continue;
        let ds = (o.s - this.s) * this.dir;
        if (ds < 0) ds += road._length;
        if (ds < gap) { gap = ds; lead = o; }
      }
      this.target = this.baseSpeed;
      const tailgating = this.behavior === 'tailgate';
      const ramming = this.behavior === 'ramCar';
      // Smooth speed-vs-gap response: keep ~6 m minimum centre spacing and
      // ramp to full speed over the next 10 m instead of crawling for 20 m
      // behind every lead car (which caused long accordion queues).
      const gapMin = tailgating ? 2.2 : ramming ? 1.2 : 6.0;
      const gapRamp = tailgating ? 6 : 10;
      if (!ramming && gap < gapMin + gapRamp) {
        const room = U.clamp((gap - gapMin) / gapRamp, 0, 1);
        this.target = Math.min(this.target, room * this.baseSpeed);
      }

      // Red/amber signals stop ordinary drivers; red-light runners blow through.
      // Keep the concrete signal info so this car also refuses to overtake
      // across the centre line while approaching a controlled junction.
      let signalStop = false;
      let signalNear = null;
      if (CC.Details && CC.Details.signalAhead) {
        // Signal lookups are slow and the light state changes slowly; keep a
        // cached signal reference and re-scan only a few times per second.
        this._sigCd = (this._sigCd || 0) - dt;
        if (this._sigCd <= 0) {
          this._sigNear = CC.Details.signalAhead(this.group.position.x, this.group.position.z, fx0, fz0, 34);
          this._sigCd = 0.12 + ((Math.abs(this.s) * 0.011) % 0.08);
        }
        signalNear = this._sigNear || null;
      }
      if (signalNear && this.behavior !== 'runLight') {
        if (signalNear.state === 'red' || signalNear.state === 'yellow') {
          this.target = Math.min(this.target, 0);
          signalStop = true;
        }
      }

      // React to a player cutting in front.
      const pdx = player.pos.x - this.group.position.x;
      const pdz = player.pos.z - this.group.position.z;
      const pDist = Math.hypot(pdx, pdz);
      const pfx = Math.sin(player.heading), pfz = Math.cos(player.heading);
      const aheadDot = pDist > 0 ? (pdx * pfx + pdz * pfz) / pDist : 0;
      if (pDist < 15 && aheadDot < -0.35 && player.speed > 9) {
        this.target = Math.min(this.target, tailgating || ramming ? 6 : 2.5);
        if (this.hornCooldown <= 0) {
          this.hornCooldown = 2.4;
          if (audio) audio.honk(U.clamp(1 - pDist / 20, 0, 1));
        }
      }
      this.hornCooldown -= dt;

      // Default lane target, then let the active reckless impulse override it.
      this.laneTarget = this.baseLane;
      if (this.reckless && lead && lead.laneOffset != null) {
        let lds = (lead.s - this.s) * this.dir;
        if (lds < 0) lds += road._length;
        if (lds > 0 && lds < 20) {
          if (this.behavior === 'passRight') {
            this.laneTarget = Math.min(startLaneMax, this.baseLane + 3.0);
          } else if (this.behavior === 'cutoff' || this.behavior === 'ramCar') {
            this.laneTarget = lead.laneOffset;
          }
        }
      }
      const alongPlayer = pdx * fx0 + pdz * fz0;
      if (pDist < 20 && alongPlayer > 0) {
        const playerLane = (player.pos.x - rp0.x) * rx0 + (player.pos.z - rp0.z) * rz0;
        if (this.behavior === 'cutoff' || this.behavior === 'ramCar') {
          this.laneTarget = U.clamp(playerLane, -startLaneMax, startLaneMax);
          if (ramming) this.target = Math.max(this.target, this.baseSpeed);
        }
      }
      if (this.behavior === 'chasePed') {
        let chased = null, chasedLat = 0, chasedAlong = Infinity;
        for (let i = 0; i < peds.length; i++) {
          const ped = peds[i];
          if (!ped || !ped.position || ped.inVehicle) continue;
          const ax = ped.position.x - rp0.x, az = ped.position.z - rp0.z;
          // along <= 18 and lane offset <= 5, so anything farther than 25 m
          // from the road sample cannot be a chase target.
          if (ax * ax + az * az > 25 * 25) continue;
          const along = ax * fx0 + az * fz0;
          if (along < 2 || along > 18 || along >= chasedAlong) continue;
          const lat = ax * rx0 + az * rz0;
          if (Math.abs(lat - this.laneTarget) > 5) continue;
          chased = ped; chasedLat = lat; chasedAlong = along;
        }
        if (chased) this.laneTarget = U.clamp(chasedLat, -startLaneMax, startLaneMax);
      }

      // Marching soldiers are moving obstacles. They publish x/z every frame;
      // when a column is ahead in our lane, swap to the clear side of the road.
      const carX = this.group.position.x, carZ = this.group.position.z;
      let avoidLane = null;
      for (let i = 0; i < soldiers.length; i++) {
        const so = soldiers[i];
        if (!so || so.x == null || so.z == null) continue;
        const sx = so.x - carX, sz = so.z - carZ;
        // Along is capped at 26 m and lane comparisons stay near the road.
        if (sx * sx + sz * sz > 34 * 34) continue;
        const along = sx * fx0 + sz * fz0;
        if (along < -2 || along > 26) continue;
        // Lane offsets are measured from the road centre, so compare there too.
        const roadLat = (so.x - rp0.x) * rx0 + (so.z - rp0.z) * rz0;
        if (Math.abs(roadLat - this.laneTarget) > 3.2) continue;
        avoidLane = roadLat >= 0 ? -this.baseLane : this.baseLane;
        if (Math.abs(roadLat) < 1.5) {
          avoidLane = Math.abs(this.laneTarget) > 0.5 ? -this.laneTarget : -this.baseLane;
        }
        break;
      }
      if (avoidLane !== null) {
        this.laneTarget = U.clamp(avoidLane, -startLaneMax, startLaneMax);
        this.avoidTimer = 2.2;
        this.target = Math.min(this.target, this.baseSpeed * 0.72);
        if (!this.avoidingSoldiers) {
          this.avoidingSoldiers = true;
          if (sys.soldierAvoidances != null) sys.soldierAvoidances++;
        }
      } else if (this.avoidTimer <= 0) {
        this.avoidingSoldiers = false;
      }

      // Simple deterministic junction priority: lower road priority number
      // goes first, so crossing traffic does not deadlock or pile into each
      // other inside intersections.
      if (CC._trafficRoadPriority == null) CC._trafficRoadPriority = 0;
      if (road._trafficPriority == null) road._trafficPriority = ++CC._trafficRoadPriority;
      if (!ramming && !signalStop && !this.avoidingSoldiers) {
        const myPrio = road._trafficPriority;
        const myHwCross = (this.visual.collision && this.visual.collision.halfWidth) || 1.0;
        let crossYield = 0;
        for (let i = 0; i < drivers.length; i++) {
          const o = drivers[i];
          if (o === this || o.disabled || o.stolen || !o.group || !o.road || o.road === road) continue;
          const op = o.road._trafficPriority;
          if (op == null || op > myPrio) continue; // other road has right of way
          const dx = o.group.position.x - carX, dz = o.group.position.z - carZ;
          if (dx * dx + dz * dz > 14 * 14) continue;
          const along = dx * fx0 + dz * fz0;
          if (along <= 0.5 || along > 9.5) continue;
          const olat = dx * rx0 + dz * rz0;
          const ohw = (o.visual && o.visual.collision && o.visual.collision.halfWidth) || 1.0;
          if (Math.abs(olat) > myHwCross + ohw + 0.7) continue;
          crossYield = Math.max(crossYield, along);
        }
        if (crossYield > 0) this.target = Math.min(this.target,
          crossYield > 5.5 ? this.baseSpeed * 0.35 : 0);
      }

      // Traffic flow: look for slow/stopped vehicles and scenery ahead in our
      // lane, then indicate and move to the clear side instead of queueing
      // forever behind a jam. Only overtake when the other lane is clear.
      const flowCarX = this.group.position.x, flowCarZ = this.group.position.z;
      const myHw = (this.visual.collision && this.visual.collision.halfWidth) || 1.0;
      const flowEnabled = this.behavior !== 'ramCar' && this.behavior !== 'chasePed' &&
        !signalNear && !signalStop;
      if (!flowEnabled && this._passPoint) {
        this._passPoint = null; this._passLane = null;
      }
      const laneBlocked = (candidate) => {
        for (let i = 0; i < drivers.length; i++) {
          const o = drivers[i];
          if (o === this || o.disabled || o.stolen || !o.group) continue;
          const dx = o.group.position.x - flowCarX, dz = o.group.position.z - flowCarZ;
          if (dx * dx + dz * dz > 50 * 50) continue;
          const along = dx * fx0 + dz * fz0;
          if (along < -8 || along > 48) continue;
          const lat = (o.group.position.x - rp0.x) * rx0 + (o.group.position.z - rp0.z) * rz0;
          const ow = (o.visual && o.visual.collision && o.visual.collision.halfWidth) || 1.0;
          if (Math.abs(lat - candidate) < myHw + ow + 0.85) return true;
        }
        if (player && player.pos && !player.isPedestrian && !player.isAircraft &&
            !(player.spec && (player.spec.water || player.spec.submarine))) {
          const dx = player.pos.x - flowCarX, dz = player.pos.z - flowCarZ;
          if (dx * dx + dz * dz <= 50 * 50) {
            const along = dx * fx0 + dz * fz0;
            if (along > -8 && along <= 48) {
              const lat = (player.pos.x - rp0.x) * rx0 + (player.pos.z - rp0.z) * rz0;
              const pw = (player.spec.radius || 1) * 0.62;
              if (Math.abs(lat - candidate) < myHw + pw + 0.85) return true;
            }
          }
        }
        if (sys.parkedCars) {
          for (let i = 0; i < sys.parkedCars.length; i++) {
            const pc = sys.parkedCars[i];
            if (!pc || pc.disabled || pc.stolen || !pc.group) continue;
            const dx = pc.group.position.x - flowCarX, dz = pc.group.position.z - flowCarZ;
            if (dx * dx + dz * dz > 50 * 50) continue;
            const along = dx * fx0 + dz * fz0;
            if (along < -8 || along > 48) continue;
            const lat = (pc.group.position.x - rp0.x) * rx0 + (pc.group.position.z - rp0.z) * rz0;
            const ow = (pc.visual && pc.visual.collision && pc.visual.collision.halfWidth) || 1.0;
            if (Math.abs(lat - candidate) < myHw + ow + 0.85) return true;
          }
        }
        if (CC.forEachNearbyObstacle) {
          const px2 = flowCarX + fx0 * 20, pz2 = flowCarZ + fz0 * 20;
          let blockedByObstacle = false;
          CC.forEachNearbyObstacle(px2, pz2, 30, function (o) {
            if (blockedByObstacle || !o || o.disabled) return;
            if (!isTrafficSolidObstacle(o) && !o.fencePanel) return;
            const dx = o.x - flowCarX, dz = o.z - flowCarZ;
            const along = dx * fx0 + dz * fz0;
            if (along < -8 || along > 48) return;
            const lat = (o.x - rp0.x) * rx0 + (o.z - rp0.z) * rz0;
            const orad = Math.min(1.8, o.r || 1.2);
            if (Math.abs(lat - candidate) < myHw + orad + 0.45) blockedByObstacle = true;
          });
          if (blockedByObstacle) return true;
        }
        return false;
      };
      let flowLane = null;
      if (flowEnabled && this._passPoint) {
        const pp = this._passPoint;
        const pdx2 = pp.x - flowCarX, pdz2 = pp.z - flowCarZ;
        const pAlong = pdx2 * fx0 + pdz2 * fz0;
        const pDist = Math.hypot(pdx2, pdz2);
        if (pAlong < -6.5 || pDist > 42) {
          this._passPoint = null; this._passLane = null;
        } else {
          const cand = U.clamp(this._passLane, -startLaneMax, startLaneMax);
          if (!laneBlocked(cand)) {
            flowLane = cand;
            this.avoidTimer = Math.max(this.avoidTimer, 0.6);
            this.target = Math.min(this.target, Math.max(4.5, this.baseSpeed * 0.78));
          } else {
            // Oncoming traffic appeared: abort the pass and tuck back in.
            this._passPoint = null; this._passLane = null;
          }
        }
      }
      const flowScanReady = flowEnabled && flowLane == null && !this._passPoint;
      let flowHoldCap = null;
      if (flowScanReady && this._flowScanCd <= 0) {
        this._flowScanCd = 0.12 + ((Math.abs(this.s) * 0.017) % 0.06);
        let blockerAlong = Infinity, blockerLat = 0, blockerSpeed = 0, blockerX = 0, blockerZ = 0;
        const selfCar = this;
        function considerFlowBlocker(bx, bz, obj) {
          const dx = bx - flowCarX, dz = bz - flowCarZ;
          if (dx * dx + dz * dz > 26 * 26) return;
          const along = dx * fx0 + dz * fz0;
          if (along <= 0.7 || along > 22) return;
          const lat = (bx - rp0.x) * rx0 + (bz - rp0.z) * rz0;
          const otherHw = obj && obj.visual && obj.visual.collision
            ? obj.visual.collision.halfWidth : ((obj && obj.spec && obj.spec.radius) || 1.0) * 0.66;
          if (Math.abs(lat - selfCar.laneOffset) > myHw + otherHw + 0.55) return;
          const sp = obj && obj.speed != null ? Math.abs(obj.speed) : 0;
          if (along < blockerAlong) {
            blockerAlong = along; blockerLat = lat; blockerSpeed = sp;
            blockerX = bx; blockerZ = bz;
          }
        }
        for (let i = 0; i < drivers.length; i++) {
          const o = drivers[i];
          if (o === this || o.disabled || o.stolen || !o.group) continue;
          considerFlowBlocker(o.group.position.x, o.group.position.z, o);
        }
        if (player && player.pos && !player.isPedestrian && !player.isAircraft &&
            !(player.spec && (player.spec.water || player.spec.submarine))) {
          considerFlowBlocker(player.pos.x, player.pos.z, player);
        }
        if (sys.parkedCars) {
          for (let i = 0; i < sys.parkedCars.length; i++) {
            const pc = sys.parkedCars[i];
            if (!pc || pc.disabled || pc.stolen || !pc.group) continue;
            considerFlowBlocker(pc.group.position.x, pc.group.position.z, pc);
          }
        }
        if (CC.forEachNearbyObstacle) {
          const probeX = flowCarX + fx0 * 7, probeZ = flowCarZ + fz0 * 7;
          CC.forEachNearbyObstacle(probeX, probeZ, 11, function (o) {
            if (!o || o.disabled) return;
            if (!isTrafficSolidObstacle(o) && !o.fencePanel) return;
            const dx = o.x - flowCarX, dz = o.z - flowCarZ;
            const along = dx * fx0 + dz * fz0;
            if (along <= 0.8 || along > 18) return;
            const lat = (o.x - rp0.x) * rx0 + (o.z - rp0.z) * rz0;
            const orad = Math.min(1.8, o.r || 1.2);
            if (Math.abs(lat - selfCar.laneOffset) > myHw + orad + 0.25) return;
            if (along < blockerAlong) {
              blockerAlong = along; blockerLat = lat; blockerSpeed = 0;
              blockerX = o.x; blockerZ = o.z;
            }
          });
        }
        if (blockerAlong < Infinity &&
            (blockerSpeed < this.baseSpeed * 0.55 || (blockerAlong < 7 && blockerSpeed < 4))) {
          // Only attempt an oncoming-lane pass on roads with enough room for
          // two lanes; narrow streets should simply queue smoothly.
          if (startLaneMax < 2.05) {
            if (blockerAlong < 16) {
              const roomN = Math.max(0, blockerAlong - (myHw + 2.4));
              flowHoldCap = roomN > 0.5 ? Math.min(this.baseSpeed * 0.35, roomN * 0.85) : 0;
              this.target = Math.min(this.target, flowHoldCap);
            }
            this._flowCap = flowHoldCap;
            blockerAlong = Infinity; // no pass lane on narrow streets
          }
          if (blockerAlong < Infinity) {
          const sideSign = blockerLat >= 0 ? -1 : 1;
          let passLane = sideSign * Math.min(startLaneMax, Math.max(1.8, this.baseLane));
          if (Math.abs(passLane - this.laneOffset) < 0.8) {
            passLane = -Math.sign(this.laneOffset || sideSign) * Math.min(startLaneMax, Math.max(1.8, this.baseLane));
          }
          passLane = U.clamp(passLane, -startLaneMax, startLaneMax);
          if (!laneBlocked(passLane)) {
            flowLane = passLane;
            this._passLane = passLane;
            this._passPoint = { x: blockerX, z: blockerZ };
            this.avoidTimer = Math.max(this.avoidTimer, 0.8);
            this.target = Math.min(this.target, Math.max(4.5, this.baseSpeed * (blockerAlong < 8 ? 0.64 : 0.80)));
          } else if (blockerAlong < 12) {
            const room = Math.max(0, blockerAlong - (myHw + 2.8));
            flowHoldCap = room > 0.5 ? Math.min(this.baseSpeed * 0.35, room * 0.85) : 0;
            this.target = Math.min(this.target, flowHoldCap);
          }
          }
        }
        this._flowCap = flowHoldCap;
      } else if (flowScanReady && this._flowCap != null) {
        this.target = Math.min(this.target, this._flowCap);
      }
      if (!flowEnabled || flowLane != null || this._passPoint) this._flowCap = null;
      if (flowLane != null) {
        this.laneTarget = flowLane;
        this.avoidingSoldiers = false;
      }
      this.laneTarget = U.clamp(this.laneTarget, -startLaneMax, startLaneMax);

      // Ordinary traffic treats a person in the lane ahead as a stop sign.
      // Reckless "chasePed" drivers are the one deliberate exception: they keep
      // the old shoulder-clipping behaviour instead of braking.
      this.yieldingPed = false;
      if (this.behavior !== 'chasePed') {
        const carX = this.group.position.x, carZ = this.group.position.z;
        const yieldLane = U.clamp(this.laneTarget, -startLaneMax, startLaneMax);
        let stopDist = Infinity, pedLat = 0;
        // Inlined walker-yield math (was a closure allocated per car per
        // update): reject walkers beyond 26 m before lane projection.
        if (player && player.isPedestrian && player.pos) {
          const ax = player.pos.x - carX, az = player.pos.z - carZ;
          if (ax * ax + az * az <= 26 * 26) {
            const along = ax * fx0 + az * fz0;
            if (along > 0.5 && along <= 18) {
              const roadLat = (player.pos.x - rp0.x) * rx0 + (player.pos.z - rp0.z) * rz0;
              if (Math.abs(roadLat - yieldLane) <= 2.4) { stopDist = along; pedLat = roadLat; }
            }
          }
        }
        for (let i = 0; i < peds.length; i++) {
          const ped = peds[i];
          if (!ped || !ped.position || ped.inVehicle) continue;
          const ax = ped.position.x - carX, az = ped.position.z - carZ;
          if (ax * ax + az * az > 26 * 26) continue;
          const along = ax * fx0 + az * fz0;
          if (along <= 0.5 || along > 18 || along >= stopDist) continue;
          const roadLat = (ped.position.x - rp0.x) * rx0 + (ped.position.z - rp0.z) * rz0;
          if (Math.abs(roadLat - yieldLane) > 2.4) continue;
          stopDist = along; pedLat = roadLat;
        }
        if (stopDist < Infinity) {
          this.yieldingPed = true;
          // Shift to the side away from the walker when there is room; only
          // come to a full stop when they are already close.
          const away = pedLat >= this.laneOffset ? -1 : 1;
          let swerve = U.clamp(pedLat + away * (myHw + 2.1), -startLaneMax, startLaneMax);
          if (Math.abs(swerve - pedLat) < 1.2) {
            swerve = U.clamp(away * Math.max(1.7, this.baseLane), -startLaneMax, startLaneMax);
          }
          const swerveRoom = Math.abs(swerve - pedLat) > myHw + 0.25;
          if (swerveRoom) this.laneTarget = swerve;
          if (stopDist > 4.5) {
            this.target = Math.min(this.target, this.baseSpeed * (stopDist > 10 ? 0.55 : 0.32));
          } else {
            // Keep the car creeping sideways around the walker instead of
            // freezing forever in front of someone standing near the lane.
            this.target = Math.min(this.target, this.baseSpeed * 0.24);
            if (!swerveRoom || (stopDist < 2.2 && Math.abs(pedLat - this.laneOffset) < myHw + 0.35)) {
              this.target = 0;
              this.speed = Math.min(this.speed, Math.max(0, (stopDist - 0.9) * 1.4));
            }
          }
        }
      }

      const brakeLambda = this.yieldingPed ? 5.5 : 4.0;
      this.speed = U.damp(this.speed, this.target, this.target < this.speed ? brakeLambda : 2.4, dt);
      if (this.yieldingPed && this.speed < 0.05) this.speed = 0;
      const stepStartS = this.s;
      this.s += this.speed * this.dir * dt;
      // Open roads hand traffic to a connecting street (a sharp on-road turn)
      // or turn it around before a dead end. Closed loops still wrap normally.
      if (road.oneWay) {
        if (this.dir !== road.oneWay) this._snapHeading = true;
        this.dir = road.oneWay;
      }
      if (!road.closed) {
        if (this.dir > 0 && this.s > road._length - 4) this.leaveRoad(true);
        else if (this.dir < 0 && this.s < 4) this.leaveRoad(false);
        road = this.road;
      } else if (road.oneWay) {
        this.dir = road.oneWay;
      }
      if (this.s > road._length) this.s -= road._length;
      if (this.s < 0) this.s += road._length;

      const prevLane = this.laneOffset;
      const laneMax = Math.max(0.8, road.width * 0.5 - this.radius - 0.35);
      this.laneOffset = U.damp(this.laneOffset, U.clamp(this.laneTarget, -laneMax, laneMax), 3.2, dt);
      this.laneOffset = U.clamp(this.laneOffset, -laneMax, laneMax);
      this.lane = this.laneOffset;
      const p = CC.sampleRoad(road, this.s, this._smp1 || (this._smp1 = {}));
      const tx = p.dx * this.dir, tz = p.dz * this.dir;
      const rx = -tz, rz = tx;
      if (!this._laneInit) {
        this._laneRx = rx; this._laneRz = rz; this._laneInit = true;
      } else {
        const rk = 1 - Math.exp(-7 * dt);
        this._laneRx += (rx - this._laneRx) * rk;
        this._laneRz += (rz - this._laneRz) * rk;
        const rl = Math.hypot(this._laneRx, this._laneRz) || 1;
        this._laneRx /= rl; this._laneRz /= rl;
      }
      let x = p.x + this._laneRx * this.laneOffset, z = p.z + this._laneRz * this.laneOffset;
      const bodyR = Math.max(0.62, Math.min(1.0,
        (this.visual.collision && this.visual.collision.halfWidth) || this.radius * 0.62));
      // Breakable fence panels fall and let the car through; solid scenery
      // (trees, rocks, exact buildings) deflects it instead of being clipped.
      if (CC.FenceSystem && CC.FenceSystem.smashBetween) {
        if (CC.FenceSystem.smashBetween(oldCarX, oldCarZ, x, z, bodyR, this)) {
          this.speed *= 0.86;
        }
      }
      {
        const pos = this._obsPos || (this._obsPos = { x: 0, y: 0, z: 0 });
        pos.x = x; pos.y = (CC.heightAt ? CC.heightAt(x, z) : this.group.position.y); pos.z = z;
        const hit = resolveTrafficObstacleSlide(pos, oldCarX, oldCarZ, bodyR);
        if (hit) {
          const ndx = pos.x - p.x, ndz = pos.z - p.z;
          const along = ndx * tx + ndz * tz;
          const lat = ndx * rx + ndz * rz;
          let hitS = this.s + along * this.dir;
          // Sliding around a tree/building must never bounce the car backwards.
          if (this.dir > 0) hitS = Math.max(stepStartS, hitS);
          else hitS = Math.min(stepStartS, hitS);
          if (road.closed) hitS = ((hitS % road._length) + road._length) % road._length;
          else hitS = U.clamp(hitS, 0, road._length);
          this.s = hitS;
          this.laneOffset = U.clamp(lat, -laneMax, laneMax);
          this.laneTarget = this.laneOffset;
          this.lane = this.laneOffset;
          const p2 = CC.sampleRoad(road, this.s, this._smp2 || (this._smp2 = {}));
          x = p2.x + this._laneRx * this.laneOffset;
          z = p2.z + this._laneRz * this.laneOffset;
          this.speed *= 0.62;
        }
      }
      const roadHeading = Math.atan2(tx, tz);
      this._poseT = (this._poseT || 0) - dt;
      let pose = this._wheelPose;
      if (!pose || this._poseT <= 0) {
        this._wheelPose = pose = vehicleWheelPose(x, z, roadHeading, this.visual.spec, this.groundOffset);
        this._poseT = 0.06 + ((Math.abs(this.s) * 0.013) % 0.04);
      }
      if (this._poseY == null) this._poseY = pose.groundY;
      this._poseY = U.damp(this._poseY, pose.groundY, 18, dt);
      const y = this._poseY;
      this.group.position.set(x, y, z);
      const latRate = (this.laneOffset - prevLane) / Math.max(dt, 1e-4);
      const vLat = U.clamp(latRate / Math.max(this.speed, 2), -0.55, 0.55);
      const desiredHeading = Math.atan2(tx + this._laneRx * vLat, tz + this._laneRz * vLat);
      this.group.rotation.order = 'YXZ';
      const curHeading = this.group.rotation.y;
      const headingDot = Math.sin(curHeading) * tx + Math.cos(curHeading) * tz;
      if (this._snapHeading || (Math.abs(this.speed) > 0.5 && headingDot < -0.15)) {
        this.group.rotation.y = desiredHeading;
        this._snapHeading = false;
      } else {
        this.group.rotation.y = U.angleLerp(curHeading, desiredHeading, 1 - Math.exp(-9 * dt));
      }
      this._pitch = U.damp(this._pitch || 0, pose.pitch, 6, dt);
      this._roll = U.damp(this._roll || 0, pose.roll, 6, dt);
      this.group.rotation.x = this._pitch;
      this.group.rotation.z = this._roll;
      const spin = (this.speed / this.visual.spec.wheelRadius) * dt;
      for (let i = 0; i < this.visual.wheels.length; i++) this.visual.wheels[i].rotation.y += spin;
      const braking = this.target < this.speed - 1.2;
      if (CC.EnvironmentManager) {
        const night = CC.Weather ? U.clamp(CC.Weather.night || 0, 0, 1) : 0;
        CC.EnvironmentManager.updateVehicleLights(this.visual, braking, night);
      } else {
        this.visual.brakeMat.emissive.setHex(braking ? 0xff2a14 : 0x000000);
        this.visual.brakeMat.emissiveIntensity = braking ? 1.6 : 0;
      }

      // Contact with the player.
      const ddx = player.pos.x - x, ddz = player.pos.z - z;
      const dist = Math.hypot(ddx, ddz);
      const minD = this.radius + ((player.spec && player.spec.radius) || 0.8);
      if (dist < minD && dist > 0.01) {
        const nx = ddx / dist, nz = ddz / dist;
        player.pos.x = x + nx * minD;
        player.pos.z = z + nz * minD;
        const impactSpeed = Math.abs(player.speed);
        player.speed *= 0.62;
        player.latVel += (Math.random() - 0.5) * 3;
        if (player.registerCrash && impactSpeed > 8) {
          player.registerCrash(impactSpeed);
        }
        if (this.hornCooldown <= 0) {
          this.hornCooldown = 2;
          if (audio) audio.honk(1);
        }
      }

      // NPC car-to-car contact. Ordinary drivers separate quietly; reckless
      // ones keep their foot down long enough to actually clip the other car.
      let hit = null, hitDist = Infinity;
      for (let i = 0; i < drivers.length; i++) {
        const o = drivers[i];
        if (o === this || o === player || o.disabled || !o.group) continue;
        const q = o.group.position;
        // Cheap AABB reject: contact radii are only a few metres.
        if (Math.abs(q.x - x) > 8 || Math.abs(q.z - z) > 8) continue;
        const d = U.distance2D(x, z, q.x, q.z);
        const contactD = this.radius + (o.radius || 1.0);
        if (d < contactD && d < hitDist) { hit = o; hitDist = d; }
      }
      if (hit) {
        const q = hit.group.position;
        // No s-coordinate recoil here: snapping a car backwards along its road
        // looked like reversing. OBB separation runs later and keeps contact
        // physics, while this block only adds feedback.
        if (world && world.particles && world.particles.spawn &&
            this.smokePuffCooldown <= 0) {
          this.smokePuffCooldown = 0.55;
          const mx = (x + q.x) * 0.5, mz = (z + q.z) * 0.5;
          // Neutral grey, very light contact puff (no orange exhaust cloud).
          world.particles.spawn(mx, CC.heightAt(mx, mz) + 0.65, mz, 2, 0x9aa0a4, 0.3);
        }
        if (this.recklessCrashCooldown <= 0) {
          if (sys.recklessCrashes != null) sys.recklessCrashes++;
          this.recklessCrashCooldown = 1.8;
        }
        if (audio && this.hornCooldown <= 0) {
          this.hornCooldown = 1.5;
          audio.honk(1);
        }
      }

      // Reckless drivers clip pedestrians near the shoulder and shove them
      // off the road using the same flee fields the gang robberies use.
      if (this.speed > 5 && peds.length && !this.yieldingPed) {
        let victim = null, victimDist = Infinity;
        const hitR = this.radius + 1.2, hitR2 = hitR * hitR;
        for (let i = 0; i < peds.length; i++) {
          const ped = peds[i];
          if (!ped || !ped.position || ped.inVehicle || ped.hitCooldown > 0) continue;
          const vx = ped.position.x - x, vz = ped.position.z - z;
          const pd2 = vx * vx + vz * vz;
          if (pd2 < hitR2 && pd2 < victimDist) { victim = ped; victimDist = pd2; }
        }
        if (victim && typeof sys.knockPedestrian === 'function') {
          const lx = victim.position.x - x, lz = victim.position.z - z;
          const side = (lx * rx + lz * rz) >= 0 ? 1 : -1;
          sys.knockPedestrian(victim, rx * side, rz * side, this.speed);
        }
      }

      this.emitExhaust(dt);
    }

    emitExhaust(dt) {
      const world = CC.World;
      if (CC.PSXDetailPass && CC.PSXDetailPass.pureStaticMode) return;
      if (!world || !world.particles || this.disabled || this.kind === 'boat') return;
      this.exhaustTimer -= dt;
      const heavy = !!this.heavySmoker;
      const interval = heavy ? 0.42 : 0.85;
      if (this.exhaustTimer > 0) return;
      this.exhaustTimer = interval;
      const x = this.group.position.x, z = this.group.position.z;
      const h = this.group.rotation.y;
      const fx = Math.sin(h), fz = Math.cos(h);
      const rx = Math.cos(h), rz = -Math.sin(h);
      const spec = this.visual.spec || {};
      const len = spec.length || 4.2;
      const width = spec.width || 1.8;
      const ex = x - fx * len * 0.52 + rx * width * 0.18;
      const ey = this.group.position.y + Math.max(0.16, (spec.wheelRadius || 0.34) * 0.55);
      const ez = z - fz * len * 0.52 + rz * width * 0.18;
      const moving = Math.abs(this.speed || 0) > 0.4;
      const color = heavy ? 0x9ea3a7 : 0xb6babe;
      const strength = heavy ? 0.05 : 0.02;
      const opts = this._exhaustOpts || (this._exhaustOpts = {});
      opts.spread = 0.06; opts.rise = 0.1; opts.vy = 0.22; opts.vxz = 0.1;
      opts.life = heavy ? 0.42 : 0.26; opts.vx = -fx * 0.45; opts.vz = -fz * 0.45; opts.baseVy = 0.02;
      world.particles.spawn(ex, ey, ez, 1, color, strength, opts);
      if (heavy && moving && Math.random() < 0.1) world.particles.spawn(ex - fx * 0.05, ey + 0.02, ez - fz * 0.05, 1, 0x9a9fa3, strength * 0.55, opts);
    }
  }

  /* ---------- stealable parked cars ---------- */
  class ParkedCar {
    constructor(scene, x, z, heading, kind, color) {
      this.kind = kind;
      this.groupHome = { x: x, z: z, h: heading };
      this.visual = CC.VehicleFactory.build(kind, color);
      this.group = this.visual.group;
      this.radius = this.visual.spec.radius;
      this.stolen = false;
      scene.add(this.group);
      this.placeAt(x, z, heading);
    }

    placeAt(x, z, heading) {
      this.home = { x: x, z: z, h: heading };
      this.group.position.set(x, 0, z);
      this.group.rotation.y = heading || 0;
      const surface = CC.getSurfaceHeight
        ? CC.getSurfaceHeight(x, z, {
          surface: CC.surfaceAt ? CC.surfaceAt(x, z) : undefined,
          mode: 'parked'
        })
        : CC.heightAt(x, z);
      if (CC.snapObjectBottomToSurface) {
        CC.snapObjectBottomToSurface(this.group, surface);
      } else {
        this.group.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(this.group);
        if (isFinite(box.min.y)) this.group.position.y += surface - box.min.y;
        this.group.updateMatrixWorld(true);
      }
      this.group.position.x = x;
      this.group.position.z = z;
    }

    setStolen(stolen) {
      this.stolen = !!stolen;
      this.group.visible = !this.stolen;
    }

    get pos() { return this.group.position; }
  }

  /* ---------- police ---------- */
  class PoliceCar {
    constructor(scene, road, s, dir) {
      this.road = road;
      this.s = s;
      this.dir = dir;
      this.lane = 2.7;
      this.visual = CC.VehicleFactory.build('car', 0xf3f4f0, 'police');
      this.group = this.visual.group;
      this.groundOffset = this.visual.groundOffset || 0;
      scene.add(this.group);
      this.radius = this.visual.spec.radius;
      this.pos = new THREE.Vector3();
      this.heading = 0;
      this.speed = 13 * pace('traffic');
      this.patrolSpeed = U.randRange(rng, 16, 20) * pace('traffic');
      this.chaseSpeed = U.randRange(rng, 30, 35) * pace('traffic');
      this.mode = 'patrol';
      this.chase = false;
      this.chaseDelay = 0;
      this.phase = rng() * Math.PI * 2;
      this.sirenTimer = 0;
      this.crashCooldown = 0;
      this.fireCooldown = U.randRange(rng, 0.4, 1.5);
      this.exhaustTimer = Math.random() * 0.25;
      this.heavySmoker = false;

      // The GLB police cruiser already carries its own blue livery and roof
      // light bar. Only the procedural fallback needs the added panels/lights;
      // attaching them over a swapped model leaves a floating black bar.
      const extraLivery = !(this.visual && this.visual.modelAdapter && this.visual.modelAdapter.attached);
      this.redMat = new THREE.MeshStandardMaterial({
        color: 0xd84035, emissive: 0xff2a14, emissiveIntensity: 0.05, flatShading: true
      });
      this.blueMat = new THREE.MeshStandardMaterial({
        color: 0x3d8fe0, emissive: 0x2a7ee8, emissiveIntensity: 0.05, flatShading: true
      });
      if (extraLivery) {
        const blue = mat(0x204c86);
        [-1.05, 1.05].forEach(function (x) {
          this.group.add(box(0.1, 0.46, 3.2, blue, x, 1.0, 0));
        }, this);
        this.group.add(box(1.85, 0.16, 0.5, mat(0x252c31), 0, 2.05, -0.2));
        this.group.add(box(0.8, 0.25, 0.48, this.redMat, -0.46, 2.24, -0.2));
        this.group.add(box(0.8, 0.25, 0.48, this.blueMat, 0.46, 2.24, -0.2));
      }
      this.setRoadPose();
    }

    setRoadPose() {
      const p = CC.sampleRoad(this.road, this.s, this._smp1 || (this._smp1 = {}));
      const tx = p.dx * this.dir, tz = p.dz * this.dir;
      const rx = -tz, rz = tx;
      const x = p.x + rx * this.lane, z = p.z + rz * this.lane;
      const roadHeading = Math.atan2(tx, tz);
      const pose = vehicleWheelPose(x, z, roadHeading, this.visual.spec, this.groundOffset);
      const y = pose.groundY;
      this.pos.set(x, y, z);
      this.heading = U.angleLerp(this.heading, roadHeading, 1);
      this.group.position.copy(this.pos);
      this.group.rotation.order = 'YXZ';
      this.group.rotation.y = this.heading;
      this.group.rotation.x = pose.pitch;
      this.group.rotation.z = pose.roll;
    }

    leaveRoad(atEnd) {
      const road = this.road;
      const conn = atEnd ? road._endConnection : road._startConnection;
      if (conn && conn.road) {
        this.road = conn.road;
        this.dir = conn.dir;
        this.s = U.clamp(conn.s + this.dir * 6, 6, conn.road._length - 6);
      } else {
        this.dir = atEnd ? -1 : 1;
        this.s = atEnd ? road._length - 8 : 8;
      }
    }

    isSafe(x, z) {
      const W = C.OUTER_BOUNDS || C.WORLD;
      if (x < W.minX + 6 || x > W.maxX - 6 || z < W.minZ + 6 || z > W.maxZ - 6) return false;
      if (CC.coast.isWater(x, z) || CC.coast.distanceToWater(x, z) < 3) return false;
      let safe = true;
      const reach = this.radius * 0.4 + 6;
      CC.forEachNearbyObstacle(x, z, reach, function (o) {
        const minD = o.r + reach;
        if ((x - o.x) * (x - o.x) + (z - o.z) * (z - o.z) < minD * minD) safe = false;
      });
      return safe;
    }

    update(dt, player, world, audio) {
      if (this.disabled) return;
      this.sirenTimer = Math.max(0, this.sirenTimer - dt);
      this.crashCooldown = Math.max(0, this.crashCooldown - dt);
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
      // A cruiser can be assigned to a teen motorcycle crew instead of the
      // player. The chase target is then the suspect, not the player.
      const target = (this.teenSuspect && !this.teenSuspect.caught && this.teenSuspect.pos)
        ? this.teenSuspect : player;
      const isTeen = target !== player;
      const dx = target.pos.x - this.pos.x, dz = target.pos.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      this.chaseDelay = Math.max(0, this.chaseDelay - dt);
      const canChase = !!this.chase && this.chaseDelay <= 0 &&
        !target.isAircraft && !(target.spec && target.spec.water);
      this.mode = canChase && dist < 320 ? 'chase' : 'patrol';

      if (this.mode === 'patrol') {
        this.speed = U.damp(this.speed, this.patrolSpeed, 1.2, dt);
        this.s += this.speed * this.dir * dt;
        const road = this.road;
        if (!road.closed) {
          if (this.dir > 0 && this.s > road._length - 4) this.leaveRoad(true);
          else if (this.dir < 0 && this.s < 4) this.leaveRoad(false);
        }
        if (this.s > this.road._length) this.s -= this.road._length;
        if (this.s < 0) this.s += this.road._length;
        this.setRoadPose();
      } else {
        this.heading = U.angleLerp(this.heading, Math.atan2(dx, dz), 1 - Math.exp(-3.4 * dt));
        const targetSpeed = dist < 9 ? Math.max(9, dist * 1.8) : this.chaseSpeed;
        this.speed = U.damp(this.speed, targetSpeed, 1.8, dt);
        const f = { x: Math.sin(this.heading), z: Math.cos(this.heading) };
        const right = { x: Math.cos(this.heading), z: -Math.sin(this.heading) };
        const step = this.speed * dt;
        let nx = this.pos.x + f.x * step, nz = this.pos.z + f.z * step;
        if (!this.isSafe(nx, nz)) {
          const a = { x: nx + right.x * step * 0.9, z: nz + right.z * step * 0.9 };
          const b = { x: nx - right.x * step * 0.9, z: nz - right.z * step * 0.9 };
          if (this.isSafe(a.x, a.z)) { nx = a.x; nz = a.z; }
          else if (this.isSafe(b.x, b.z)) { nx = b.x; nz = b.z; }
          else { nx = this.pos.x; nz = this.pos.z; this.heading += Math.PI * 0.5 * dt * 4; }
        }
        const pose = vehicleWheelPose(nx, nz, this.heading, this.visual.spec, this.groundOffset);
        const y = pose.groundY;
        this.pos.set(nx, y, nz);
        this.group.position.copy(this.pos);
        this.group.rotation.order = 'YXZ';
        this.group.rotation.y = this.heading;
        this._pitch = U.damp(this._pitch || 0, pose.pitch, 6, dt);
        this._roll = U.damp(this._roll || 0, pose.roll, 6, dt);
        this.group.rotation.x = this._pitch;
        this.group.rotation.z = this._roll;
      }
      const spin = (this.speed / this.visual.spec.wheelRadius) * dt;
      for (let i = 0; i < this.visual.wheels.length; i++) this.visual.wheels[i].rotation.y += spin;

      const pulse = Math.sin(performance.now() * 0.014 + this.phase) > 0;
      this.redMat.emissiveIntensity = pulse ? 2.8 : 0.05;
      this.blueMat.emissiveIntensity = pulse ? 0.05 : 2.8;
      const siren = this.visual.sirenMats;
      if (siren && siren.red && siren.blue) {
        siren.red.emissiveIntensity = pulse ? 2.8 : 0.05;
        siren.blue.emissiveIntensity = pulse ? 0.05 : 2.8;
      }
      this.emitExhaust(dt);
      if (this.mode === 'chase' && this.sirenTimer <= 0 && audio && audio.siren) {
        this.sirenTimer = 2.3;
        audio.siren();
      }
      if (!isTeen && this.mode === 'chase' && dist < 130 && CC.NPCSystem.policeSeen) {
        CC.NPCSystem.policeSeen();
        if (dist < 70 && this.fireCooldown <= 0 && CC.NPCSystem.policeFire) {
          this.fireCooldown = U.randRange(rng, 0.9, 1.8);
          const f = { x: Math.sin(this.heading), z: Math.cos(this.heading) };
          CC.NPCSystem.policeFire(
            this.pos.x + f.x * 1.6, this.pos.y + 1.3, this.pos.z + f.z * 1.6,
            player.pos.x, player.pos.y + 0.9, player.pos.z,
            U.clamp(0.5 - dist / 260, 0.16, 0.5)
          );
        }
      }

      // Contact: a cruiser that reaches a teen suspect arrests them; contact
      // with the player follows the existing wanted/arrest rules.
      const pdx = target.pos.x - this.pos.x, pdz = target.pos.z - this.pos.z;
      const pDist = Math.hypot(pdx, pdz);
      const minD = this.radius + ((target.spec && target.spec.radius) || 0.8);
      if (pDist < minD + 0.4 && pDist > 0.001) {
        const nx = pdx / pDist, nz = pdz / pDist;
        const impactSpeed = Math.abs(target.speed || 0);
        if (isTeen) {
          if (this.mode === 'chase' && CC.TeenGangSystem && CC.TeenGangSystem.arrest) {
            CC.TeenGangSystem.arrest(target, this);
          }
        } else {
          // A cruiser can ram and damage a wanted car, but it cannot book the
          // player. Arrests only happen after bailing out onto the sidewalk.
          target.pos.x = this.pos.x + nx * (minD + 0.4);
          target.pos.z = this.pos.z + nz * (minD + 0.4);
          target.speed *= 0.7;
          // Walking into a parked cruiser is not a crime. Only a driven car
          // that rams one earns the extra wanted star.
          if (!target.isPedestrian && impactSpeed > 7 && this.crashCooldown <= 0) {
            this.crashCooldown = 1.6;
            if (target.registerCrash) target.registerCrash(impactSpeed);
            if (CC.NPCSystem && CC.NPCSystem.reportCrime) {
              CC.NPCSystem.reportCrime('Hit a police car', { instant: true });
            }
          }
        }
      }
    }

    emitExhaust(dt) {
      const world = CC.World;
      if (CC.PSXDetailPass && CC.PSXDetailPass.pureStaticMode) return;
      if (!world || !world.particles || this.disabled) return;
      this.exhaustTimer -= dt;
      const heavy = !!this.heavySmoker;
      const interval = heavy ? 0.42 : 0.85;
      if (this.exhaustTimer > 0) return;
      this.exhaustTimer = interval;
      const x = this.pos.x, z = this.pos.z;
      const h = this.heading;
      const fx = Math.sin(h), fz = Math.cos(h);
      const rx = Math.cos(h), rz = -Math.sin(h);
      const spec = this.visual.spec || {};
      const len = spec.length || 4.8;
      const width = spec.width || 2.0;
      const ex = x - fx * len * 0.52 + rx * width * 0.18;
      const ey = this.pos.y + Math.max(0.16, (spec.wheelRadius || 0.36) * 0.55);
      const ez = z - fz * len * 0.52 + rz * width * 0.18;
      const moving = Math.abs(this.speed || 0) > 0.4;
      const color = heavy ? 0x9ea3a7 : 0xb6babe;
      const strength = heavy ? 0.05 : 0.02;
      const opts = this._exhaustOpts || (this._exhaustOpts = {});
      opts.spread = 0.06; opts.rise = 0.1; opts.vy = 0.22; opts.vxz = 0.1;
      opts.life = heavy ? 0.42 : 0.26; opts.vx = -fx * 0.45; opts.vz = -fz * 0.45; opts.baseVy = 0.02;
      world.particles.spawn(ex, ey, ez, 1, color, strength, opts);
      if (heavy && moving && Math.random() < 0.1) world.particles.spawn(ex - fx * 0.05, ey + 0.02, ez - fz * 0.05, 1, 0x9a9fa3, strength * 0.55, opts);
    }
  }

  // Five/six-star air support: the reusable Polizei helicopter module handles
  // rotors, double-flash blue strobes, searchlight cone, siren audio and
  // guided missiles. Two choppers respond at 5 stars, three at 6 stars.
  class PoliceHelicopter {
    constructor(scene, index) {
      this.index = index;
      this.unit = (typeof CC.createPolizeiHelicopter === 'function')
        ? CC.createPolizeiHelicopter({ name: 'PoliceHelicopter' + index })
        : null;
      this.group = this.unit || new THREE.Group();
      scene.add(this.group);
      this.pos = new THREE.Vector3(index * 30 - 15, 80, 0);
      this.heading = 0;
      this.t = index * 2.4;
      this.fireCooldown = 0.8 + index * 1.6;
      this.active = false;
      this.setVisible(false);
    }

    setVisible(v) {
      const visible = !!v;
      this.group.visible = visible;
      if (this.unit && this.unit.userData && this.unit.userData.setLightsEnabled) {
        this.unit.userData.setLightsEnabled(visible && this.active);
      }
      if (!visible && this.unit && this.unit.userData && this.unit.userData.setSirenEnabled) {
        this.unit.userData.setSirenEnabled(false);
      }
    }

    update(dt, player, world, audio) {
      const N = CC.NPCSystem;
      const stars = N ? (N.wantedStars || 0) : 0;
      const required = stars >= 6 ? 3 : stars >= 5 ? 2 : 0;
      const active = !!(N && this.index < required && !player.exploded);
      this.active = active;
      this.setVisible(active);
      if (!this.unit || !this.unit.userData || !this.unit.userData.update) return;
      if (!active) {
        this.unit.userData.setRotorRPM(0);
        this.unit.userData.setSirenEnabled(false);
        return;
      }
      this.t += dt;
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
      this.unit.userData.setLightsEnabled(true);

      const px = player.pos.x, pz = player.pos.z;
      const orbit = this.t * (0.36 + stars * 0.025) + this.index * Math.PI * 0.72;
      const side = this.index % 2 ? -1 : 1;
      const radius = 32 + this.index * 7 - (stars >= 6 ? 4 : 0);
      const tx = px + Math.cos(orbit) * radius + side * 9;
      const tz = pz + Math.sin(orbit) * radius - 8;
      const ground = CC.heightAt(px, pz);
      const altitude = (stars >= 6 ? 42 : 48) + this.index * 7;
      const ty = Math.max(ground + altitude, (player.pos.y || ground) + 28);
      const k = 1 - Math.exp(-0.9 * dt);
      this.pos.x += (tx - this.pos.x) * k;
      this.pos.y += (ty - this.pos.y) * k;
      this.pos.z += (tz - this.pos.z) * k;
      this.heading = U.angleLerp(this.heading, Math.atan2(px - this.pos.x, pz - this.pos.z), 1 - Math.exp(-2.8 * dt));
      this.group.position.copy(this.pos);
      this.group.rotation.y = this.heading;
      this.group.rotation.z = Math.sin(this.t * 1.3) * 0.075;
      this.group.rotation.x = 0.04;

      // Rotor spool & pursuit aggression.
      const dist = U.distance2D(this.pos.x, this.pos.z, px, pz);
      const aggressive = stars >= 6 ? 1 : 0;
      this.unit.userData.setRotorRPM(0.78 + aggressive * 0.18 + Math.sin(this.t * 1.6) * 0.035);
      const targetPos = {
        x: px, y: (player.pos.y || ground) + 0.65, z: pz
      };
      const listener = (CC.Game && CC.Game.camera && CC.Game.camera.position) || player.pos;
      this.unit.userData.setSirenEnabled(true);
      this.unit.userData.update(dt, this.t, targetPos, listener);

      if (dist < 150 && N.policeSeen) N.policeSeen();

      // 5 stars: occasional guided missile; 6 stars: faster salvos plus
      // close gunship tracers. The blast radius is dodgeable at speed.
      if (stars >= 5 && dist < 175 && this.fireCooldown <= 0) {
        const agg = stars >= 6;
        this.fireCooldown = agg
          ? U.randRange(rng, 1.55, 2.55)
          : U.randRange(rng, 2.9, 4.2) + this.index * 0.45;
        const spread = agg ? 1.4 : 3.0;
        const aim = {
          x: px + (Math.random() - 0.5) * spread * 2,
          y: (player.pos.y || ground) + 0.5,
          z: pz + (Math.random() - 0.5) * spread * 2
        };
        if (this.unit.userData.fireMissile) this.unit.userData.fireMissile(aim);
        if (agg && N.policeFire && dist < 95) {
          const f = { x: Math.sin(this.heading), z: Math.cos(this.heading) };
          N.policeFire(
            this.pos.x + f.x * 1.8, this.pos.y - 1.0, this.pos.z + f.z * 1.8,
            px, (player.pos.y || ground) + 0.9, pz,
            U.clamp(0.42 - dist / 450, 0.18, 0.42)
          );
        }
      }
    }
  }

  /* ---------- pedestrians ---------- */
  const shirtColors = [0xe4796a, 0x6fa7c4, 0xe3c165, 0x8fb782, 0xc48fb5, 0xe4e0d2, 0x5b7890];
  const skinColors = [0xe8bd96, 0xc98d63, 0x8d5c3f, 0xf0c9a8, 0x6f4a33];
  const CIVILIAN_MODEL_ROLES = {
    walk: true, idle: true, patron: true, fish: true,
    boardwalk: true, pierwalk: true, pierfish: true
  };

  // Stable per-spawn hash (does not consume the shared world rng, so existing
  // spawn coordinates and traffic patterns stay identical).
  function variantHash(x, z, salt) {
    const v = Math.sin((Number(x) || 0) * 12.9898 + (Number(z) || 0) * 78.233 + (salt || 0) * 37.719) * 43758.5453;
    return v - Math.floor(v);
  }

  function pickHumanModelRole(role, x, z) {
    if (!CIVILIAN_MODEL_ROLES[role]) return null;
    const r = variantHash(x, z, 17);
    if (r < 0.10) return 'child';
    if (r < 0.42) return 'woman';
    return null;
  }

  // Minimal placeholder used while a downloaded human rig loads (and for the
  // police wrapper). It keeps the animation handles the pedestrian update
  // expects without building any procedural body geometry.
  function makeStubCharacter() {
    const group = new THREE.Group();
    const mk = function () { return new THREE.Group(); };
    return {
      group: group, head: null,
      legL: mk(), legR: mk(), armL: mk(), armR: mk(),
      legLKnee: null, legRKnee: null, armLElbow: null, armRElbow: null,
      footOffset: 0, blob: null
    };
  }

  // Show/hide a dynamic entity group while keeping hidden subtrees detached
  // from the scene graph so their bones/meshes are not matrix-updated.
  function setGroupRendered(group, show, scene) {
    if (!group) return;
    if (group.visible !== show) group.visible = show;
    if (!show) {
      if (group.parent) group.parent.remove(group);
    } else if (!group.parent && scene) {
      scene.add(group);
    }
  }

  class Pedestrian {
    constructor(scene, x, z, role, owner) {
      this.role = role || 'walk';
      this.modelRole = (owner && owner.modelRole) || pickHumanModelRole(this.role, x, z);
      this.owner = owner || null;
      this.group = new THREE.Group();
      this.isWorker = this.role === 'worker' || this.role === 'vendor';
      this.isEscort = this.role === 'escort';
      this.isMotel = this.isEscort && !!(owner && owner.motel);
      this.motelSlot = owner && typeof owner.slot === 'number' ? owner.slot : 0;
      this.motelHailing = false;
      this.isGang = this.role === 'gang';
      this.isPatron = this.role === 'patron';
      this.isRoach = this.role === 'roach';
      this.isBoardwalker = this.role === 'boardwalk' || this.role === 'pierwalk' || this.role === 'pierfish';
      this.path = owner && owner.path ? owner.path : null;
      this.deckOffset = owner && typeof owner.deckOffset === 'number' ? owner.deckOffset : 0;
      this.deckY = owner && typeof owner.deckY === 'number' ? owner.deckY : null;
      this.beachShelf = !!(owner && owner.beachShelf);
      let startBase;
      if (this.beachShelf && CC.beachSurfaceAt) {
        const base = CC.getSurfaceHeight
          ? CC.getSurfaceHeight(x, z, { mode: 'pedestrian' })
          : CC.heightAt(x, z);
        const shelf = CC.beachSurfaceAt(x, z, base);
        if (isFinite(shelf) && shelf > -1e6) startBase = Math.max(base, shelf);
        else startBase = this.deckY != null ? this.deckY : base;
      } else {
        startBase = this.deckY != null ? this.deckY :
          (CC.getSurfaceHeight
            ? CC.getSurfaceHeight(x, z, { mode: 'pedestrian' })
            : CC.heightAt(x, z));
      }
      const startSurface = startBase + this.deckOffset;
      this.position = new THREE.Vector3(x, startSurface, z);
      this.gang = owner && owner.gang || null;
      this.inVehicle = false;
      this.pickupCooldown = 0;
      this.crimeTimer = U.randRange(rng, 2, 8);
      this.crimeCooldown = U.randRange(rng, 1, 4);
      this.crimeTarget = null;
      this.homeRadius = (this.isEscort || this.isPatron) ?
        (owner && owner.spread ? owner.spread : 26) : 2;
      this.workHome = owner && typeof owner.x === 'number' && typeof owner.z === 'number' ?
        new THREE.Vector2(owner.x, owner.z) : new THREE.Vector2(x, z);
      this.workTarget = this.workHome.clone();
      this.workFacing = owner && typeof owner.yaw === 'number' ? owner.yaw : -Math.PI / 2;
      this.workTimer = U.randRange(rng, 0.5, 3);
      this.heading = rng() * Math.PI * 2;
      this.speed = this.isRoach ? U.randRange(rng, 2.2, 3.4) :
        pace('walker') * (this.role === 'cop' ? U.randRange(rng, 1.7, 2.4) :
          this.isGang ? U.randRange(rng, 2.0, 2.9) : U.randRange(rng, 0.9, 1.6));
      this.target = new THREE.Vector2(x, z);
      this.idleTimer = U.randRange(rng, 1, 5);
      this.fleeTimer = 0;
      this.hitCooldown = 0;
      this.fireCooldown = U.randRange(rng, 0.5, 2.5);
      this.vy = 0;
      this.fleeX = 0; this.fleeZ = 0;
      this.walkPhase = rng() * Math.PI * 2;
      if (this.isRoach) {
        // A flight is a relocation, not a lap: it ends at a new piece of town
        // with a fresh ground perimeter centred on the landing spot.
        this.homeRadius = U.randRange(rng, 5, 9);
        this.flyTimer = 0;
        this.flyDuration = 0;
        this.flyAltitude = 0;
        this.inFlight = false;
        this.flyCooldown = U.randRange(rng, 5, 12);
        this.flyTarget = new THREE.Vector2(x, z);
        this.roachClipName = '';
      }

      const cop = this.role === 'cop';
      const worker = this.isWorker;
      const escort = this.isEscort;
      const gang = this.isGang;
      const shopColor = owner && owner.color ? owner.color : 0x2f95ad;
      const escortColor = U.pick(rng, [0xc04478, 0x7c4bb0, 0xd07c3a, 0x2f8f99, 0x9b3b4c]);
      // Keep the original rng draw order for every role so spawn positions
      // stay identical when the police procedural body is skipped.
      const characterOpts = {
        skin: U.pick(rng, skinColors),
        shirt: cop ? 0x254f86 : gang ? U.pick(rng, [0x23262d, 0x33262e, 0x28342f]) :
          escort ? escortColor : worker ? shopColor : U.pick(rng, shirtColors),
        pants: cop ? 0x1d2733 : gang ? 0x16191e :
          escort ? U.pick(rng, [0x272b30, 0x46343d, 0x4a3f34]) :
            worker ? U.pick(rng, [0x3f4a5a, 0x4a4b48, 0x5b5147]) :
              U.pick(rng, [0x4a5b68, 0x6b5f4d, 0x3f4a5a]),
        hair: U.pick(rng, [0x3b2c24, 0x1f1b18, 0x7a4b2a, 0x111111]),
        hat: cop ? 0x172e4c : gang ? 0x111318 : escort ? 0 :
          worker ? U.pick(rng, [0xf0e8d5, 0x2f7d88, shopColor]) :
            (rng() < 0.28 ? U.pick(rng, [0x2f7d88, 0x9a4c3f, 0xd7c9a3]) : 0),
        bag: cop ? 0x2b3138 : gang ? 0 : escort ? 0x2b2429 : worker ? 0xf2ead8 : (rng() < 0.2 ? 0x8f5b45 : 0)
      };
      const useCopRig = cop && soldierRigAvailable(SOLDIER_RIG_KEYS.police);
      const isDogPed = this.role === 'dog';
      // Public humans/dogs use downloaded models (DownloadedCharacterLoader +
      // ModelAdapter NPC pack) instead of the procedural body. The picker
      // mixes all available models and keeps identical models apart locally.
      let publicDesc = null;
      if (!useCopRig && !this.isRoach && CC.NpcCasting) {
        publicDesc = isDogPed
          ? CC.NpcCasting.pickDog(x, z)
          : CC.NpcCasting.pickHuman(this.role, x, z,
            this.modelRole ? { modelRole: this.modelRole } : undefined);
      }
      const usePublicRig = !!publicDesc;
      this.useCopRig = useCopRig;
      this.usePublicRig = usePublicRig;
      this.publicModel = publicDesc || null;
      this.publicModelId = publicDesc ? publicDesc.id : null;
      this._proceduralOpts = characterOpts;
      const useStub = useCopRig || usePublicRig || this.isRoach;
      const character = useStub ? makeStubCharacter() : CC.CharacterFactory.build(characterOpts);
      this.group = character.group;
      if (useCopRig) {
        this.rigKey = SOLDIER_RIG_KEYS.police;
        this.rigHeight = 1.75;
        this.onSoldierRigFailed = function () {
          this._buildProceduralFallback();
        }.bind(this);
      }
      this.footOffset = character.footOffset || 0;
      this.position.y = startSurface + this.footOffset;
      this.head = character.head;
      this.legL = character.legL; this.legR = character.legR;
      this.armL = character.armL; this.armR = character.armR;
      this.legLKnee = character.legLKnee; this.legRKnee = character.legRKnee;
      this.armLElbow = character.armLElbow; this.armRElbow = character.armRElbow;

      // Downloaded-character attachment happens after the group enters the
      // scene (see below). modelAdapter is used by ModelAdapter-backed models.
      this.modelAdapter = null;
      this.disposed = false;

      // Procedural role accessories only exist to dress the fallback body.
      // Once a GLB (or Sketchfab) model owns the character visual these boxes
      // are not attached to its bones, so they read as a floating rectangle
      // trailing the NPC; keep them hidden (and out of static batching) then.
      const addAccessory = function (object) {
        if (!object) return object;
        if (this.modelAdapter || this.usePublicRig || this.useCopRig || this.isRoach) {
          object.visible = false;
          object.traverse(function (o) {
            o.userData = o.userData || {};
            o.userData.dynamic = true;
          });
        }
        this.group.add(object);
        return object;
      }.bind(this);
      if (cop && !useCopRig) {
        const badge = new THREE.Mesh(new THREE.CircleGeometry(0.11, 6), mat(0xe7c76a));
        badge.position.set(-0.22, 1.42, 0.28);
        addAccessory(badge);
        addAccessory(box(0.72, 0.11, 0.42, mat(0x161b20), 0, 1.12, 0.02));
      }
      if (gang) {
        const gun = box(0.12, 0.12, 0.62, mat(0x24282c), 0.38, 1.06, 0.34);
        addAccessory(gun);
        this.gunMesh = gun;
      }
      if (worker) {
        // Apron and name tag make boardwalk clerks and cart vendors readable
        // from the walkway without needing a separate character model.
        addAccessory(box(0.72, 0.95, 0.08, mat(shopColor), 0, 1.02, 0.3));
        addAccessory(box(0.46, 0.09, 0.06, mat(0xf6f1e3), 0.18, 1.2, 0.36));
      }
      if (this.role === 'fish' || this.role === 'pierfish') {
        const rod = box(0.04, 2.2, 0.04, mat(0x8a704b), 0.42, 1.8, 0.5);
        rod.rotation.x = -0.6;
        addAccessory(rod);
      }
      if (this.isPatron) {
        // Park guests carry a little camera. Keep the rng call order stable so
        // existing spawn patterns don't shift now that balloons are gone.
        if (rng() < 0.55) U.pick(rng, [0xe45745, 0x4e9bd0, 0xf2c94c, 0x62a878]);
        addAccessory(box(0.28, 0.2, 0.16, mat(0x30353a), 0.36, 1.28, 0.3));
      }
      if (this.role === 'dog') {
        // Keep the original rng draw so free-roaming spawns after the dog
        // walkers stay laid out identically.
        const dogFur = U.pick(rng, [0x9a744d, 0x5d5147, 0xd2c0a0]);
        if (!usePublicRig) {
          this.dog = new THREE.Group();
          const dogMat = mat(dogFur);
          this.dog.add(box(0.42, 0.35, 0.8, dogMat, 0, 0.38, 0));
          const dh = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 5), dogMat);
          dh.position.set(0, 0.48, 0.48);
          this.dog.add(dh);
          for (const x of [-0.16, 0.16]) for (const z of [-0.28, 0.28]) {
            this.dog.add(box(0.09, 0.32, 0.09, dogMat, x, 0.16, z));
          }
          this.dog.position.set(0.9, 0, -0.3);
          this.group.add(this.dog);
        }
      }
      this.group.position.copy(this.position);
      scene.add(this.group);
      if (useCopRig) {
        loadSoldierRig(this, SOLDIER_RIG_KEYS.police, { height: 1.75, clip: 'Idle' });
      }
      if (usePublicRig) {
        this.group.userData.publicModelId = publicDesc.id;
        if (publicDesc.source === 'dl') {
          this.attachDownloaded(publicDesc.key, {
            moving: false, clip: 'Idle',
            scale: publicDesc.scale || 1,
            modelId: publicDesc.id
          });
        } else if (publicDesc.source === 'ma') {
          try {
            const modelHandle = CC.NpcCasting.attachModelAdapterHuman(this.group, publicDesc, {
              role: this.role,
              modelRole: publicDesc.modelRole || (isDogPed ? 'dog' : undefined),
              entity: this, bottomY: 0, speed: 0
            });
            if (modelHandle) this.modelAdapter = modelHandle;
            else if (!isDogPed) this._buildProceduralFallback();
          } catch (err) {
            if (CC.ModelAdapter && CC.ModelAdapter.recordError) CC.ModelAdapter.recordError(err);
            if (!isDogPed) this._buildProceduralFallback();
          }
        }
      }
    }

    // Rebuild the old procedural body only if a downloaded model fails to load.
    _buildProceduralFallback() {
      if (this.fallbackGroup || this.downloaded || !this._proceduralOpts) return;
      if (!CC.CharacterFactory) return;
      const ch = CC.CharacterFactory.build(this._proceduralOpts);
      this.fallbackGroup = ch.group;
      this.group.add(ch.group);
      this.footOffset = ch.footOffset || 0;
      this.position.y += this.footOffset;
      this.head = ch.head;
      this.legL = ch.legL; this.legR = ch.legR;
      this.armL = ch.armL; this.armR = ch.armR;
      this.legLKnee = ch.legLKnee; this.legRKnee = ch.legRKnee;
      this.armLElbow = ch.armLElbow; this.armRElbow = ch.armRElbow;
    }

    // Swap the procedural body for one of the downloaded animated characters.
    // The original rig is kept (just hidden) so all existing AI/animation code
    // can keep running unchanged.
    attachDownloaded(key, opts) {
      const ped = this;
      if (!CC.DownloadedCharacterLoader || !CC.DownloadedCharacterLoader.build) return;
      CC.DownloadedCharacterLoader.build(key, opts || {}).then(function (rig) {
        if (!rig || ped.downloaded || ped.disposed) {
          if (rig && ped.disposed) {
            try {
              if (rig.mixer) {
                rig.mixer.stopAllAction();
                rig.mixer.uncacheRoot(rig.group);
              }
            } catch (e) {}
          }
          return;
        }
        if (ped.modelAdapter) {
          ped.modelAdapter.detach(false);
          ped.modelAdapter = null;
        }
        ped.group.children.forEach(function (child) { child.visible = false; });
        ped.group.add(rig.group);
        ped.downloaded = rig;
        ped.downloadedKey = key;
        if (opts && opts.modelId) ped.publicModelId = opts.modelId;
        if (opts && opts.radius != null) ped.radius = opts.radius;
        else if (rig.radius) ped.radius = rig.radius;
      }).catch(function (e) {
        // Restore the procedural fallback only if the embedded rig fails.
        if (CC.DownloadedCharacterLoader) {
          CC.DownloadedCharacterLoader.lastError = String((e && (e.stack || e)) || e);
        }
        if (!ped.isRoach && ped._buildProceduralFallback) ped._buildProceduralFallback();
      });
    }

    // Switch the downloaded roach rig without restarting an identical clip,
    // and force the ground clips back after a flight (setMoving alone can miss
    // a transition when the walk state did not change during the sortie).
    roachPlayClip(name) {
      const rig = this.downloaded;
      if (!rig || this.roachClipName === name) return;
      if (!rig.setClip(name, true)) rig.setClip('Fly', true);
      this.roachClipName = name;
    }

    roachGroundClip(moving) {
      if (!this.downloaded) return;
      const name = moving ? 'Walk' : 'Idle';
      this.downloaded.setMoving(moving);
      if (this.roachClipName !== name) {
        this.downloaded.setClip(name, true);
        this.roachClipName = name;
      }
    }

    roachLandingSpot() {
      const obstacles = (CC.World && CC.World.obstacles) || [];
      const clear = function (x, z) {
        for (let i = 0; i < obstacles.length; i++) {
          const o = obstacles[i];
          if (U.distance2D(x, z, o.x, o.z) < (o.r || 1) + 3) return false;
        }
        return true;
      };
      // Prefer a fresh patch 18-52 units away; widen the search if the town is
      // crowded. Always end on land, never in the surf.
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < 24; i++) {
          const a = rng() * Math.PI * 2;
          const r = pass === 0 ? U.randRange(rng, 18, 52) : U.randRange(rng, 55, 90);
          const nx = this.position.x + Math.cos(a) * r;
          const nz = this.position.z + Math.sin(a) * r;
          if (CC.coast.isWater(nx, nz) || CC.coast.distanceToWater(nx, nz) < 2) continue;
          if (!clear(nx, nz)) continue;
          return new THREE.Vector2(nx, nz);
        }
      }
      return new THREE.Vector2(
        this.position.x + U.randRange(rng, -8, 8),
        this.position.z + U.randRange(rng, -8, 8)
      );
    }

    startRoachFlight() {
      this.flyTarget.copy(this.roachLandingSpot());
      this.flyDuration = U.randRange(rng, 5, 8);
      this.flyTimer = this.flyDuration;
      this.flyAltitude = U.randRange(rng, 6, 13);
      this.inFlight = true;
      this.flyCooldown = 0;
      this.idleTimer = 0;
      this.roachPlayClip(ROACH_FLY_LAUNCH);
    }

    endRoachFlight(relocate) {
      if (!this.inFlight) return;
      this.inFlight = false;
      this.flyTimer = 0;
      if (relocate) {
        this.workHome.copy(this.flyTarget);
        this.homeRadius = U.randRange(rng, 5, 9);
        this.position.x = this.flyTarget.x;
        this.position.z = this.flyTarget.y;
        this.position.y = (CC.getSurfaceHeight
          ? CC.getSurfaceHeight(this.position.x, this.position.z, { mode: 'pedestrian' })
          : CC.heightAt(this.position.x, this.position.z)) + this.footOffset;
        this.target.set(
          this.workHome.x + U.randRange(rng, -this.homeRadius, this.homeRadius),
          this.workHome.y + U.randRange(rng, -this.homeRadius, this.homeRadius)
        );
        this.flyCooldown = U.randRange(rng, 10, 18);
      } else {
        this.flyCooldown = U.randRange(rng, 6, 12);
      }
      this.idleTimer = U.randRange(rng, 0.6, 2.2);
      this.roachGroundClip(false);
    }

    chooseTarget() {
      for (let i = 0; i < 8; i++) {
        const a = rng() * Math.PI * 2;
        const d = U.randRange(rng, 6, 24);
        const x = this.position.x + Math.cos(a) * d;
        const z = this.position.z + Math.sin(a) * d;
        if (onKartTrack(x, z, 1.5)) continue;
        if (!CC.coast.isWater(x, z) && CC.coast.distanceToWater(x, z) > 3) {
          const nr = CC.nearestRoad(x, z);
          if (!nr || nr.dist > 2) { this.target.set(x, z); return; }
        }
      }
      this.target.set(this.position.x + U.randRange(rng, -5, 5), this.position.z + U.randRange(rng, -5, 5));
    }

    choosePathTarget() {
      const p = this.path;
      if (!p) { this.chooseTarget(); return; }
      const alongZ = typeof p.minZ === 'number' && typeof p.maxZ === 'number';
      if (alongZ) {
        const z = U.randRange(rng, p.minZ, p.maxZ);
        const x = p.xAt ? p.xAt(z, p.offset || 0) : (p.x || this.position.x);
        this.target.set(x, z);
      } else {
        const x = U.randRange(rng, p.minX, p.maxX);
        const z = (p.z || 0) + U.randRange(rng, -(p.halfZ || 0), (p.halfZ || 0));
        this.target.set(x, z);
      }
    }

    chooseEscortTarget() {
      const home = this.workHome;
      for (let i = 0; i < 16; i++) {
        const a = rng() * Math.PI * 2;
        const d = U.randRange(rng, 3, this.homeRadius);
        const x = home.x + Math.cos(a) * d;
        const z = home.y + Math.sin(a) * d;
        if (onKartTrack(x, z, 1.8)) continue;
        if (CC.coast.isWater(x, z) || CC.coast.distanceToWater(x, z) < 2) continue;
        // Storefront patrons/escorts should not choose standing spots in the
        // roadway (Silver Dragon lot loop traffic would otherwise stall).
        if (CC.roadClearance && CC.roadClearance(x, z, 0) < 0.9) continue;
        if (this.isPatron && kartPathBlocked(this.position.x, this.position.z, x, z, 1.4)) continue;
        this.target.set(x, z);
        return;
      }
      this.target.set(home.x, home.y);
    }

    // Motel companions work the parking lot and drift toward any car that
    // actually stops nearby. Everything stays non-explicit: they wave, then
    // the existing horn/pickup interaction handles the rest.
    findStoppedCar() {
      // Several motel regulars call this every frame. Refreshing a few times a
      // second is plenty for a pedestrian wandering a parking lot.
      const now = CC.Game ? CC.Game.time : performance.now() * 0.001;
      if (this._stoppedScanAt != null && now - this._stoppedScanAt < 0.25) {
        return this._stoppedCar;
      }
      this._stoppedScanAt = now;
      const home = this.workHome;
      const stopped = [];
      const player = CC.Game && CC.Game.vehicles && CC.Game.vehicles[CC.Game.activeKey];
      if (player && !player.isPedestrian && !player.isAircraft &&
          !(player.spec && player.spec.water) && Math.abs(player.speed) < 2.2 &&
          U.distance2D(player.pos.x, player.pos.z, home.x, home.y) < 30) {
        stopped.push({ pos: player.pos, priority: 0 });
      }
      (NPCSystem.traffic || []).forEach(function (car) {
        if (Math.abs(car.speed) >= 1.6 || !car.group) return;
        if (U.distance2D(car.group.position.x, car.group.position.z, home.x, home.y) < 26) {
          stopped.push({ pos: car.group.position, priority: 1 });
        }
      }, this);
      if (!stopped.length) { this._stoppedCar = null; return null; }
      stopped.sort((a, b) => {
        if (a.priority !== b.priority) return a.priority - b.priority;
        return U.distance2D(a.pos.x, a.pos.z, this.position.x, this.position.z) -
          U.distance2D(b.pos.x, b.pos.z, this.position.x, this.position.z);
      });
      // Keep the lot from swarming: only the first two regulars work the player.
      const chosen = stopped[0];
      this._stoppedCar = (!chosen || (chosen.priority === 0 && this.motelSlot > 1))
        ? null : chosen;
      return this._stoppedCar;
    }

    chooseGangTarget() {
      const people = NPCSystem.pedestrians.filter(function (p) {
        return p !== this && !p.isGang && !p.isRoach && p.role !== 'cop' && !p.inVehicle &&
          U.distance2D(p.position.x, p.position.z, this.position.x, this.position.z) < 55;
      }, this);
      const cars = NPCSystem.parkedCars.filter(function (c) {
        return !c.stolen && !c.disabled &&
          U.distance2D(c.pos.x, c.pos.z, this.position.x, this.position.z) < 45;
      }, this);
      if (cars.length && (!people.length || rng() < 0.42)) {
        this.crimeTarget = { type: 'car', ref: cars[Math.floor(rng() * cars.length)] };
      } else if (people.length) {
        this.crimeTarget = { type: 'person', ref: people[Math.floor(rng() * people.length)] };
      } else {
        this.crimeTarget = null;
        this.chooseTarget();
      }
    }

    update(dt, player, world) {
      // Scripted hooker approach / passenger-door boarding / exit animation.
      if (this.hookerScript) {
        const sc = this.hookerScript;
        if (sc.visible === false) {
          this.group.visible = false;
          if (this.modelAdapter) this.modelAdapter.setSpeed(0);
          this.speed = 0;
          return;
        }
        this.group.visible = true;
        let moving = false;
        const tx = Number(sc.x), tz = Number(sc.z);
        if (isFinite(tx) && isFinite(tz)) {
          const dx = tx - this.position.x, dz = tz - this.position.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.05) {
            const step = Math.min(d, Math.max(0.01, sc.speed == null ? 1.7 : sc.speed) * dt);
            this.position.x += dx / d * step;
            this.position.z += dz / d * step;
            this.heading = U.angleLerp(this.heading, Math.atan2(dx, dz), 1 - Math.exp(-9 * dt));
            moving = step > 0.002;
          }
        }
        if (isFinite(sc.faceX) && isFinite(sc.faceZ)) {
          const fx = sc.faceX - this.position.x, fz = sc.faceZ - this.position.z;
          if (Math.hypot(fx, fz) > 0.15) {
            this.heading = U.angleLerp(this.heading, Math.atan2(fx, fz), 1 - Math.exp(-8 * dt));
          }
        }
        if (isFinite(sc.heading)) this.heading = sc.heading;
        const ground = this.deckY != null ? this.deckY :
          (CC.getSurfaceHeight
            ? CC.getSurfaceHeight(this.position.x, this.position.z, { mode: 'pedestrian' })
            : (CC.meshAwareGround ? CC.meshAwareGround(this.position.x, this.position.z, CC.heightAt(this.position.x, this.position.z)) : CC.heightAt(this.position.x, this.position.z)));
        this.position.y = ground + this.footOffset + (sc.yOffset || 0);
        this.group.position.copy(this.position);
        this.group.rotation.set(0, this.heading, 0);
        if (moving) this.walkPhase += dt * 7.6;
        const swing = moving ? Math.sin(this.walkPhase) * 0.45 : Math.sin(performance.now() * 0.002) * 0.03;
        if (this.legL) this.legL.rotation.x = swing;
        if (this.legR) this.legR.rotation.x = -swing;
        if (this.armL) this.armL.rotation.x = -swing * 0.8;
        if (this.armR) this.armR.rotation.x = swing * 0.8;
        const gait = moving ? 1 : 0;
        if (this.legLKnee) this.legLKnee.rotation.x = Math.max(0, -Math.sin(this.walkPhase)) * 0.6 * gait;
        if (this.legRKnee) this.legRKnee.rotation.x = Math.max(0, Math.sin(this.walkPhase)) * 0.6 * gait;
        if (this.armLElbow) this.armLElbow.rotation.x = -0.22 - Math.max(0, Math.sin(this.walkPhase)) * 0.3 * gait;
        if (this.armRElbow) this.armRElbow.rotation.x = -0.22 - Math.max(0, -Math.sin(this.walkPhase)) * 0.3 * gait;
        this.group.scale.y = moving ? 1 : 1 + Math.sin(performance.now() * 0.0012) * 0.01;
        if (this.downloaded) {
          this.downloaded.setMoving(moving);
          this.downloaded.update(dt);
        }
        if (this.rig) {
          const rigClip = moving ? 'Walk' : 'Idle';
          if (this.rigClip !== rigClip && typeof setRigClip === 'function') setRigClip(this, rigClip);
          this.rig.update(dt);
        }
        if (this.modelAdapter) {
          this.modelAdapter.setSpeed(moving ? (sc.walkSpeed || 1.8) : 0);
        }
        return;
      }
      if (this.inVehicle || this.abducted) return;
      if (this._crimeDown) {
        // A fatal melee/firearm hit is a real AI state, not merely a clip that
        // expires back into walking. Keep the body available for E-to-rob and
        // stop police fire, arrest attempts, fleeing and ordinary locomotion.
        this.fleeTimer = 0;
        this.speed = 0;
        this.group.position.copy(this.position);
        if (this.downloaded) this.downloaded.update(dt);
        if (this.rig) this.rig.update(dt);
        if (this.modelAdapter && this.modelAdapter.setSpeed) this.modelAdapter.setSpeed(0);
        if (!this.downloaded && !this.rig) this.group.rotation.z = Math.PI * 0.48;
        return;
      }
      const startX = this.position.x, startZ = this.position.z;
      this.pickupCooldown = Math.max(0, this.pickupCooldown - dt);
      const dx = this.position.x - player.pos.x;
      const dz = this.position.z - player.pos.z;
      const dist = Math.hypot(dx, dz);
      const pfx = Math.sin(player.heading), pfz = Math.cos(player.heading);
      const approach = dist > 0.01 ? (dx * pfx + dz * pfz) / dist : 0;
      this.hitCooldown = Math.max(0, this.hitCooldown - dt);

      if (this.role === 'cop' && CC.NPCSystem.wanted) {
        this.fireCooldown = Math.max(0, this.fireCooldown - dt);
        if (dist < 60) {
          CC.NPCSystem.policeSeen();
          if (dist < 42 && this.fireCooldown <= 0 && CC.NPCSystem.policeFire) {
            this.fireCooldown = U.randRange(rng, 1.0, 2.1);
            CC.NPCSystem.policeFire(
              this.position.x, this.position.y + 1.25, this.position.z,
              player.pos.x, player.pos.y + 0.9, player.pos.z,
              U.clamp(0.42 - dist / 180, 0.12, 0.42)
            );
          }
        }
      }
      if (this.role === 'cop' && CC.NPCSystem.wanted &&
          CC.NPCSystem.arrestCooldown <= 0 && player.isPedestrian && dist < 2.4) {
        CC.NPCSystem.beginArrest(player, this);
      }
      // A vehicle clipping a pedestrian is a crime, and the victim is flung.
      const groundVehicle = !player.isPedestrian && !player.isAircraft &&
        !(player.spec && player.spec.water) && !player.exploded;
      if (groundVehicle && this.hitCooldown <= 0 && dist < 1.7 + (player.spec.radius || 1) * 0.3 &&
          Math.abs(player.speed) > 5.5) {
        this.hitCooldown = 4;
        this.fleeTimer = U.randRange(rng, 2.4, 3.6);
        const len = dist || 1;
        const side = rng() < 0.5 ? -1 : 1;
        this.fleeX = dx / len * 0.5 + (-dz / len) * side * 1.4;
        this.fleeZ = dz / len * 0.5 + (dx / len) * side * 1.4;
        const fl = Math.hypot(this.fleeX, this.fleeZ) || 1;
        this.fleeX = this.fleeX / fl * 8;
        this.fleeZ = this.fleeZ / fl * 8;
        if (this.role !== 'dog') this.vy = 5;
        // A police cruiser running into a pedestrian is not a player crime.
        const policeVehicle = !!(player && (
          player.key === 'police' ||
          (player.visual && (player.visual.variant === 'police' ||
            player.visual.factoryKey === 'police'))
        ));
        if (!policeVehicle && CC.NPCSystem && CC.NPCSystem.reportCrime) {
          CC.NPCSystem.reportCrime(this.role === 'cop' ? 'Hit a police officer' : 'Hit a pedestrian',
            this.role === 'cop' ? { instant: true } : { delay: 20 });
        }
      }

      if (this.fleeTimer <= 0 && dist < 19 && player.speed > 8 && approach > 0.5) {
        this.fleeTimer = U.randRange(rng, 1.8, 3.0);
        const side = rng() < 0.5 ? -1 : 1;
        const len = dist || 1;
        this.fleeX = (dx / len) * 0.45 + (-dz / len) * side * 1.5;
        this.fleeZ = (dz / len) * 0.45 + (dx / len) * side * 1.5;
        const fl = Math.hypot(this.fleeX, this.fleeZ) || 1;
        this.fleeX = this.fleeX / fl * 7.5;
        this.fleeZ = this.fleeZ / fl * 7.5;
        if (this.role !== 'dog') this.vy = 4.2;
      }

      let moving = false;
      let roachFlying = false;
      if (this.fleeTimer > 0) {
        this.fleeTimer -= dt;
        this.position.x += this.fleeX * dt;
        this.position.z += this.fleeZ * dt;
        // Dogs stay on four legs while fleeing; people keep the old hop.
        if (this.role !== 'dog') {
          this.vy -= C.GRAVITY * dt;
          this.position.y += this.vy * dt;
          const ground = (CC.getSurfaceHeight
            ? CC.getSurfaceHeight(this.position.x, this.position.z, { mode: 'pedestrian' })
            : (CC.meshAwareGround ? CC.meshAwareGround(this.position.x, this.position.z, CC.heightAt(this.position.x, this.position.z)) : CC.heightAt(this.position.x, this.position.z))) + this.footOffset;
          if (this.position.y <= ground) { this.position.y = ground; this.vy = 0; }
        }
        this.heading = Math.atan2(this.fleeX, this.fleeZ);
        moving = true;
        this.walkPhase += dt * 18;
      } else if (this.isPatron) {
        // Amusement guests stroll between rides, concessions and the midway,
        // but always drift back toward their part of the park.
        this.workTimer -= dt;
        if (this.workTimer <= 0 || this.idleTimer <= 0) {
          this.chooseEscortTarget();
          this.workTimer = U.randRange(rng, 3, 7);
          this.idleTimer = U.randRange(rng, 4, 9);
        }
        const tx = this.target.x - this.position.x;
        const tz = this.target.y - this.position.z;
        const d = Math.hypot(tx, tz);
        if (d < 0.8) {
          this.heading = U.angleLerp(this.heading, this.workFacing, 1 - Math.exp(-2 * dt));
        } else {
          const step = Math.min(d, this.speed * 0.85 * dt);
          this.position.x += tx / d * step;
          this.position.z += tz / d * step;
          this.heading = U.angleLerp(this.heading, Math.atan2(tx, tz), 1 - Math.exp(-4 * dt));
          moving = true;
          this.walkPhase += dt * 7;
        }
      } else if (this.isWorker) {
        // Store staff keep to a small patch in front of their own shop, then
        // turn back to face the boardwalk between errands.
        this.workTimer -= dt;
        if (this.workTimer <= 0) {
          const spread = this.role === 'vendor' ? 1.1 : 1.8;
          const wx = this.workHome.x + U.randRange(rng, -spread, spread);
          const wz = this.workHome.y + U.randRange(rng, -spread, spread);
          if (!CC.coast.isWater(wx, wz)) this.workTarget.set(wx, wz);
          this.workTimer = U.randRange(rng, 2.2, 5.5);
        }
        const tx = this.workTarget.x - this.position.x;
        const tz = this.workTarget.y - this.position.z;
        const d = Math.hypot(tx, tz);
        if (d > 0.22) {
          const step = Math.min(d, this.speed * 0.7 * dt);
          this.position.x += tx / d * step;
          this.position.z += tz / d * step;
          this.heading = U.angleLerp(this.heading, Math.atan2(tx, tz), 1 - Math.exp(-4 * dt));
          moving = true;
          this.walkPhase += dt * 6;
        } else {
          this.heading = U.angleLerp(this.heading, this.workFacing, 1 - Math.exp(-2 * dt));
        }
      } else if (this.isBoardwalker) {
        // Boardwalk strollers and pier anglers stay on the wooden deck instead
        // of wandering off into the surf or across the shops.
        this.workTimer -= dt;
        this.idleTimer -= dt;
        let tx = this.target.x - this.position.x;
        let tz = this.target.y - this.position.z;
        let d = Math.hypot(tx, tz);
        if (this.workTimer <= 0 || this.idleTimer <= 0 || d < 0.7) {
          this.choosePathTarget();
          this.workTimer = U.randRange(rng, 4, 9);
          this.idleTimer = U.randRange(rng, 4, 9);
          tx = this.target.x - this.position.x;
          tz = this.target.y - this.position.z;
          d = Math.hypot(tx, tz);
        }
        if (this.role === 'pierfish') {
          // Fishers shuffle to a new rail spot, then settle facing the water.
          const step = Math.min(d, this.speed * 0.45 * dt);
          if (step > 0.01) {
            this.position.x += tx / d * step;
            this.position.z += tz / d * step;
            moving = true;
          }
          this.heading = U.angleLerp(this.heading, -Math.PI / 2,
            1 - Math.exp(-2 * dt));
        } else if (d > 0.35) {
          const step = Math.min(d, this.speed * 0.85 * dt);
          this.position.x += tx / d * step;
          this.position.z += tz / d * step;
          this.heading = U.angleLerp(this.heading, Math.atan2(tx, tz),
            1 - Math.exp(-4 * dt));
          moving = true;
          this.walkPhase += dt * 7;
        } else {
          this.heading = U.angleLerp(this.heading, this.workFacing,
            1 - Math.exp(-1.5 * dt));
        }
      } else if (this.isRoach) {
        // Roaches scurry around a small perimeter, then occasionally fly to a
        // fresh patch of town and adopt a new perimeter around the landing.
        if (this.fleeTimer > 0) {
          // A car or a wanted player interrupted the sortie; the ballistic flee
          // code above owns the rest of this frame.
          if (this.inFlight) this.endRoachFlight(false);
        } else {
          this.idleTimer -= dt;
          this.flyCooldown -= dt;
          if (!this.inFlight && this.flyCooldown <= 0) this.startRoachFlight();

          if (this.inFlight) {
            roachFlying = true;
            this.flyTimer -= dt;
            const progress = U.clamp(1 - Math.max(0, this.flyTimer) / this.flyDuration, 0, 1);
            const tx = this.flyTarget.x - this.position.x;
            const tz = this.flyTarget.y - this.position.z;
            const d = Math.hypot(tx, tz);
            if (d > 0.01) {
              const step = Math.min(d, Math.max(8, d / this.flyDuration) * dt);
              this.position.x += tx / d * step;
              this.position.z += tz / d * step;
              this.heading = U.angleLerp(this.heading, Math.atan2(tx, tz), 1 - Math.exp(-6 * dt));
            }
            // Climb at takeoff, level out, then settle onto the new ground.
            const climb = U.clamp(progress / 0.25, 0, 1);
            const descent = U.clamp((progress - 0.78) / 0.22, 0, 1);
            const flightGround = CC.getSurfaceHeight
              ? CC.getSurfaceHeight(this.position.x, this.position.z, { mode: 'pedestrian' })
              : CC.heightAt(this.position.x, this.position.z);
            const wantedY = flightGround + this.footOffset +
              this.flyAltitude * climb * (1 - descent);
            this.position.y += (wantedY - this.position.y) * (1 - Math.exp(-5 * dt));
            moving = true;
            this.walkPhase += dt * 14;
            this.roachPlayClip(progress < 0.25 || progress > 0.84
              ? ROACH_FLY_LAUNCH : ROACH_FLY_CRUISE);
            if (this.flyTimer <= 0) {
              this.endRoachFlight(true);
              roachFlying = false;
            }
          } else {
            const tx = this.target.x - this.position.x;
            const tz = this.target.y - this.position.z;
            const d = Math.hypot(tx, tz);
            if (d < 0.45 || this.idleTimer <= 0) {
              const a = rng() * Math.PI * 2;
              const radius = this.homeRadius || 8;
              const r = U.randRange(rng, Math.min(1.5, radius), radius);
              let nx = this.workHome.x + Math.cos(a) * r;
              let nz = this.workHome.y + Math.sin(a) * r;
              if (CC.coast.isWater(nx, nz)) { nx = this.workHome.x; nz = this.workHome.y; }
              this.target.set(nx, nz);
              this.idleTimer = U.randRange(rng, 0.6, 2.2);
            } else {
              const step = Math.min(d, this.speed * dt);
              this.position.x += tx / d * step;
              this.position.z += tz / d * step;
              this.heading = U.angleLerp(this.heading, Math.atan2(tx, tz), 1 - Math.exp(-9 * dt));
              moving = true;
              this.walkPhase += dt * 22;
            }
            // Ending a flight can leave the rig on Idle even though the roach
            // immediately scurries in its new perimeter, so keep this in sync.
            this.roachGroundClip(moving);
          }
        }
      } else if (this.role === 'cop' && CC.NPCSystem && CC.NPCSystem.arrest.active &&
                 CC.NPCSystem.arrest.officer === this) {
        // Hold the suspect while the struggle plays out.
        this.speed = 0;
        this.heading = U.angleLerp(this.heading, Math.atan2(dx, dz), 1 - Math.exp(-6 * dt));
        moving = false;
      } else if (this.role === 'walk' || this.role === 'cop') {
        let tx = this.target.x - this.position.x;
        let tz = this.target.y - this.position.z;
        if (this.role === 'cop' && CC.NPCSystem.wanted && dist < 85 &&
            CC.coast.distanceToWater(player.pos.x, player.pos.z) > 2) {
          tx = player.pos.x - this.position.x;
          tz = player.pos.z - this.position.z;
        }
        const d = Math.hypot(tx, tz);
        if (d < 1.2 || this.idleTimer <= 0) {
          this.chooseTarget();
          this.idleTimer = U.randRange(rng, 3, 8);
          tx = this.target.x - this.position.x;
          tz = this.target.y - this.position.z;
        }
        const l = Math.hypot(tx, tz) || 1;
        this.position.x += tx / l * this.speed * dt;
        this.position.z += tz / l * this.speed * dt;
        this.heading = U.angleLerp(this.heading, Math.atan2(tx, tz), 1 - Math.exp(-5 * dt));
        this.idleTimer -= dt;
        moving = true;
        this.walkPhase += dt * 8;
      } else if (this.isGang) {
        this.crimeTimer -= dt;
        this.crimeCooldown = Math.max(0, this.crimeCooldown - dt);
        if (!this.crimeTarget || !this.crimeTarget.ref || this.crimeTarget.ref.inVehicle ||
            (this.crimeTarget.ref.stolen) || this.crimeTimer <= 0) {
          this.chooseGangTarget();
          this.crimeTimer = U.randRange(rng, 8, 16);
        }
        let gx = this.target.x, gz = this.target.y;
        if (this.crimeTarget && this.crimeTarget.ref) {
          const ref = this.crimeTarget.ref;
          const rp = this.crimeTarget.type === 'car' ? ref.pos : ref.position;
          gx = rp.x; gz = rp.z;
          const gd = Math.hypot(gx - this.position.x, gz - this.position.z);
          if (this.crimeTarget.type === 'person' && gd < 18 && this.crimeCooldown <= 0) {
            this.crimeCooldown = U.randRange(rng, 2.2, 4.5);
            if (NPCSystem.gangFire) {
              NPCSystem.gangFire(this.position.x, this.position.y + 1.1, this.position.z,
                rp.x, rp.y + 1.1, rp.z);
            }
            ref.fleeTimer = U.randRange(rng, 2.5, 4);
            ref.fleeX = (rp.x - this.position.x) / (gd || 1) * 7;
            ref.fleeZ = (rp.z - this.position.z) / (gd || 1) * 7;
          }
          if (gd < (this.crimeTarget.type === 'car' ? 3.4 : 2.4)) {
            if (this.crimeTarget.type === 'car' && NPCSystem.gangCarjack) {
              NPCSystem.gangCarjack(this, ref);
            } else if (this.crimeTarget.type === 'person' && NPCSystem.gangRobbery) {
              NPCSystem.gangRobbery(this, ref);
            }
            this.crimeTarget = null;
            this.crimeTimer = U.randRange(rng, 5, 11);
          }
        }
        let ex = gx - this.position.x, ez = gz - this.position.z;
        const ed = Math.hypot(ex, ez);
        if (ed > 0.7) {
          const step = Math.min(ed, this.speed * 1.15 * dt);
          this.position.x += ex / ed * step;
          this.position.z += ez / ed * step;
          this.heading = U.angleLerp(this.heading, Math.atan2(ex, ez), 1 - Math.exp(-5 * dt));
          moving = true;
          this.walkPhase += dt * 9;
        }
      } else if (this.isEscort) {
        let car = null;
        if (this.isMotel) {
          // Motel regulars wander the apron until a car stops, then approach
          // the driver's side and wait for the horn interaction.
          car = this.findStoppedCar();
          this.motelHailing = false;
          if (car) {
            const ox = this.position.x - car.pos.x;
            const oz = this.position.z - car.pos.z;
            const len = Math.hypot(ox, oz) || 1;
            this.target.set(car.pos.x + ox / len * 2.3, car.pos.z + oz / len * 2.3);
            this.workTimer = 1.5;
          }
        }
        // Nightlife companions work a small patch around the bar or neighborhood
        // corner instead of drifting across the whole town.
        this.workTimer -= dt;
        if (!car && (this.workTimer <= 0 || this.idleTimer <= 0)) {
          this.chooseEscortTarget();
          this.workTimer = U.randRange(rng, 2.5, 6);
          this.idleTimer = U.randRange(rng, 4, 9);
        }
        let ex = this.target.x - this.position.x;
        let ez = this.target.y - this.position.z;
        const ed = Math.hypot(ex, ez);
        if (ed < 0.7) {
          if (car) this.motelHailing = true;
          this.heading = U.angleLerp(this.heading,
            car ? Math.atan2(car.pos.x - this.position.x, car.pos.z - this.position.z) : this.workFacing,
            1 - Math.exp(-2 * dt));
        } else {
          const step = Math.min(ed, this.speed * (car ? 1.1 : 0.85) * dt);
          this.position.x += ex / ed * step;
          this.position.z += ez / ed * step;
          this.heading = U.angleLerp(this.heading, Math.atan2(ex, ez), 1 - Math.exp(-4 * dt));
          moving = true;
          this.walkPhase += dt * 7;
        }
        this.idleTimer -= dt;
      } else if (this.role === 'dog' && this.owner) {
        const ox = this.owner.position.x - this.position.x;
        const oz = this.owner.position.z - this.position.z;
        const d = Math.hypot(ox, oz);
        if (d > 2.2) {
          this.position.x += ox / d * (this.speed + 0.7) * dt;
          this.position.z += oz / d * (this.speed + 0.7) * dt;
          this.heading = Math.atan2(ox, oz);
          moving = true;
          this.walkPhase += dt * 12;
        }
      } else {
        this.idleTimer -= dt;
        if (this.role === 'fish') this.heading = U.angleLerp(this.heading, Math.atan2(-1, 0), 0.01);
      }

      // Never let an NPC wander onto the go-kart circuit; bounce back to the
      // last valid spot and pick a fresh target off the ribbon.
      if (!roachFlying && this.deckY == null && onKartTrack(this.position.x, this.position.z, 0.9)) {
        if (onKartTrack(startX, startZ, 0.9) && CC.nearestOffGoKartPoint) {
          const safe = CC.nearestOffGoKartPoint(this.position.x, this.position.z, 1.1);
          this.position.x = safe.x; this.position.z = safe.z;
        } else {
          this.position.x = startX;
          this.position.z = startZ;
        }
        this.fleeTimer = 0;
        moving = false;
        if (this.isPatron || this.isEscort) this.chooseEscortTarget();
        else this.chooseTarget();
      }

      // Sidewalks and grass are full of solid props. Slide around them; only
      // trees inside the forest zones may be walked through.
      if (!roachFlying && this.deckY == null && CC.resolveObstacleSlide) {
        const slide = CC.resolveObstacleSlide(
          this.position, startX, startZ, 0.52, { allowWoods: true, padding: 0.12 }
        );
        if (slide && moving) {
          const mx = this.position.x - startX, mz = this.position.z - startZ;
          if (Math.hypot(mx, mz) > 0.02) {
            this.heading = U.angleLerp(this.heading, Math.atan2(mx, mz), 0.3);
          }
        }
      }

      let groundBase;
      if (this.beachShelf && CC.beachSurfaceAt) {
        // NE causeway beach walkers follow the local sand-shelf profile
        // instead of a pinned spawn height, so wandering over the uneven
        // beach never leaves them floating.
        const base = CC.getSurfaceHeight
          ? CC.getSurfaceHeight(this.position.x, this.position.z, { mode: 'pedestrian', y: this.position.y })
          : (CC.meshAwareGround ? CC.meshAwareGround(this.position.x, this.position.z, CC.heightAt(this.position.x, this.position.z)) : CC.heightAt(this.position.x, this.position.z));
        groundBase = Math.max(base, CC.beachSurfaceAt(this.position.x, this.position.z, base));
      } else if (this.deckY != null) {
        groundBase = this.deckY;
      } else {
        // Terrain height changes slowly along a walking step; sampling it a
        // few times per second instead of on every simulation tick cuts the
        // heaviest per-pedestrian cost without any visible foot float.
        this._groundCd = (this._groundCd || 0) - dt;
        const movedFar = this._groundBase == null ||
          Math.abs(this.position.x - this._groundX) > 0.8 ||
          Math.abs(this.position.z - this._groundZ) > 0.8 ||
          Math.abs((this.position.y || 0) - (this._groundRefY || 0)) > 1.5;
        if (this._groundCd <= 0 || movedFar) {
          this._groundBase = CC.getSurfaceHeight
            ? CC.getSurfaceHeight(this.position.x, this.position.z, { mode: 'pedestrian', y: this.position.y })
            : (CC.meshAwareGround ? CC.meshAwareGround(this.position.x, this.position.z, CC.heightAt(this.position.x, this.position.z)) : CC.heightAt(this.position.x, this.position.z));
          this._groundX = this.position.x;
          this._groundZ = this.position.z;
          this._groundRefY = this.position.y;
          this._groundCd = 0.14;
        }
        groundBase = this._groundBase;
      }
      const groundY = groundBase + this.deckOffset + this.footOffset;
      if (roachFlying) {
        // The flight arc above owns altitude until the roach lands.
      } else if (this.role === 'dog') {
        // Leashed/owned dogs are pedestrians too: they sprint, never leap.
        this.position.y = groundY;
      } else if (this.fleeTimer <= 0) this.position.y = groundY;
      else this.position.y = Math.max(this.position.y, groundY);
      this.group.position.copy(this.position);
      this.group.rotation.y = this.heading;

      const swing = moving ? Math.sin(this.walkPhase) * (this.fleeTimer > 0 ? 0.9 : 0.45) : Math.sin(performance.now() * 0.002) * 0.03;
      this.legL.rotation.x = swing;
      this.legR.rotation.x = -swing;
      this.armL.rotation.x = -swing * 0.8;
      this.armR.rotation.x = swing * 0.8;
      // Knee / elbow articulation plus idle breathing.
      const gait = moving ? 1 : 0;
      if (this.legLKnee) this.legLKnee.rotation.x = Math.max(0, -Math.sin(this.walkPhase)) * 0.6 * gait;
      if (this.legRKnee) this.legRKnee.rotation.x = Math.max(0, Math.sin(this.walkPhase)) * 0.6 * gait;
      if (this.armLElbow) this.armLElbow.rotation.x = -0.22 - Math.max(0, Math.sin(this.walkPhase)) * 0.3 * gait;
      if (this.armRElbow) this.armRElbow.rotation.x = -0.22 - Math.max(0, -Math.sin(this.walkPhase)) * 0.3 * gait;
      this.group.scale.y = moving ? 1 : 1 + Math.sin(performance.now() * 0.0012) * 0.01;
      this.group.rotation.z = this.fleeTimer > 0 ? Math.sin(this.walkPhase) * 0.18 : 0;
      if (this.downloaded) {
        this.downloaded.setMoving(moving);
        this.downloaded.update(dt);
      }
      if (this.rig) {
        const rigClip = moving ? (this.fleeTimer > 0 ? 'Run' : 'Walk') : 'Idle';
        if (this.rigClip !== rigClip) setRigClip(this, rigClip);
        this.rig.update(dt);
      }
      if (this.modelAdapter) {
        const moveSpeed = moving
          ? (this.fleeTimer > 0 ? Math.hypot(this.fleeX, this.fleeZ) : this.speed)
          : 0;
        this.modelAdapter.setSpeed(moveSpeed);
      }
    }

    // Release a dynamically removed pedestrian: detach any Sketchfab adapter
    // (mixer + cloned skeleton), stop the downloaded-character rig and drop the
    // group from the scene. Used by the beacon customer and delivery residents.
    dispose() {
      if (this.disposed) return;
      this.disposed = true;
      if (this.modelAdapter) {
        try { this.modelAdapter.detach(false); } catch (e) {}
        this.modelAdapter = null;
      }
      if (this.downloaded) {
        try {
          if (this.downloaded.mixer) {
            this.downloaded.mixer.stopAllAction();
            this.downloaded.mixer.uncacheRoot(this.downloaded.group);
          }
        } catch (e) {}
        this.downloaded = null;
      }
      if (this.rig) {
        try {
          if (this.rig.mixer) {
            this.rig.mixer.stopAllAction();
            this.rig.mixer.uncacheRoot(this.rig.group);
          }
        } catch (e) {}
        this.rig = null;
      }
      if (this.group && this.group.parent) this.group.parent.remove(this.group);
    }
  }

  // Exposed so gig systems can place a short-lived resident at an address.
  CC.Pedestrian = Pedestrian;

  // Tear down a temporary vehicle visual (beacon customer car, etc.) without
  // touching any shared template assets.
  function disposeVehicleVisual(visual) {
    if (!visual) return;
    if (visual.modelAdapter) {
      try { visual.modelAdapter.detach(false); } catch (e) {}
      visual.modelAdapter = null;
    }
    if (visual.group && visual.group.parent) visual.group.parent.remove(visual.group);
  }

  function disposePedestrian(ped) {
    if (!ped) return;
    const list = (CC.NPCSystem && CC.NPCSystem.pedestrians) || null;
    if (list) {
      const idx = list.indexOf(ped);
      if (idx >= 0) list.splice(idx, 1);
    }
    if (typeof ped.dispose === 'function') ped.dispose();
    else if (ped.group && ped.group.parent) ped.group.parent.remove(ped.group);
  }

  /* ---------- wildlife ---------- */
  const dogFurs = [0x9a744d, 0x5d5147, 0xd2c0a0, 0x8b6a52, 0x3b3733, 0xc99b63];
  const foxFurs = [0xb35a2b, 0x9a4a24, 0xc06a35];
  const rabbitFurs = [0xb9a48b, 0xd9cfc0, 0x8c7b68, 0x6f6256];
  const squirrelFurs = [0xa4643f, 0x8b5a3c, 0xc08a58];
  const gullColors = [0xf2f5f2, 0xdfe6e8, 0xb9c6cc];
  const songColors = [0x4f8fc4, 0xe3b95c, 0xd76f62, 0x7fb46a, 0x9d7fc0];
  const pondAnimalMats = {
    duckBody: mat(0x667b46), duckDrake: mat(0x2e4a35),
    duckPale: mat(0xe8e5d7), duckHead: mat(0x22412e),
    beak: mat(0xe0a23c), eye: mat(0x141414),
    gator: mat(0x52613d), gatorBelly: mat(0x8c9562),
    gatorEye: mat(0xd9d45a), gatorTooth: mat(0xf1ead4)
  };

  function onKartTrack(x, z, margin) {
    if (CC.isOnGoKartReservedArea) return !!CC.isOnGoKartReservedArea(x, z, margin);
    return !!(CC.isOnGoKartTrack && CC.isOnGoKartTrack(x, z, margin));
  }

  // Avoid picking a straight-line wander target that cuts across the go-kart
  // ribbon or its enclosed infield.
  function kartPathBlocked(ax, az, bx, bz, margin) {
    if (!CC.isOnGoKartReservedArea) return false;
    const pad = margin == null ? 1.4 : margin;
    if (Math.max(ax, bx) < -310 - pad || Math.min(ax, bx) > -224 + pad ||
        Math.max(az, bz) < -256 - pad || Math.min(az, bz) > -190 + pad) return false;
    const dx = bx - ax, dz = bz - az;
    const dist = Math.hypot(dx, dz);
    const steps = Math.max(2, Math.ceil(dist / 1.5));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (CC.isOnGoKartReservedArea(ax + dx * t, az + dz * t, pad)) return true;
    }
    return false;
  }

  function findLandSpot(margin) {
    margin = margin || 3;
    for (let i = 0; i < 50; i++) {
      const x = U.randRange(rng, C.ASSET_WORLD.minX + 16, C.ASSET_WORLD.maxX - 16);
      const z = U.randRange(rng, C.ASSET_WORLD.minZ + 16, C.ASSET_WORLD.maxZ - 16);
      if (onKartTrack(x, z, 3)) continue;
      if (CC.coast.isWater(x, z) || CC.coast.distanceToWater(x, z) < margin) continue;
      const nr = CC.nearestRoad(x, z);
      if (nr && nr.dist < nr.width * 0.5 + 1.5) continue;
      return { x: x, z: z };
    }
    return { x: 0, z: 0 };
  }

  // Lower level of Neon City Island: the open outer shelf around the raised
  // city plateau. Used for island wildlife that should stay off the upper
  // plateau, water, roads, aerodrome structures and the oil-terminal yard.
  function inIslandAerodromeCore(x, z) {
    return x >= -100 && x <= 150 && z >= -1735 && z <= -1595;
  }
  function findIslandLowerSpot(margin, minR, maxR) {
    const P = CC.PortalIsland;
    if (!P || typeof P.isLowerLevel !== 'function') return null;
    const S = P.OUTER_SHELF || { x: 74, z: -1854, radius: 300 };
    margin = margin == null ? 3 : margin;
    minR = minR == null ? 165 : minR;
    maxR = maxR == null ? 272 : maxR;
    for (let i = 0; i < 260; i++) {
      const a = rng() * Math.PI * 2;
      const r = minR + Math.sqrt(rng()) * (maxR - minR);
      const x = S.x + Math.cos(a) * r;
      const z = S.z + Math.sin(a) * r;
      if (!P.isLowerLevel(x, z)) continue;
      if (inIslandAerodromeCore(x, z)) continue;
      if (P.inTunnelPortalClearZone && P.inTunnelPortalClearZone(x, z, 4)) continue;
      if (CC.coast.isWater(x, z) || CC.coast.distanceToWater(x, z) < margin) continue;
      const nr = CC.nearestRoad(x, z);
      if (nr && nr.dist < (nr.width || 8) * 0.5 + margin + 1.5) continue;
      const obstacles = CC.World && CC.World.obstacles || [];
      let blocked = false;
      for (let j = 0; j < obstacles.length; j++) {
        const o = obstacles[j];
        if (!o || o.y != null && o.y > 20) continue;
        if (Math.hypot(x - o.x, z - o.z) < (o.r || 0.5) + 2.2) { blocked = true; break; }
      }
      if (blocked) continue;
      return { x: x, z: z };
    }
    return null;
  }

  // Pick a roadside shoulder wide enough for a car, clear of scenery and any
  // other stealable car. These are deliberately separate from the decorative
  // parked cars in business lots so the interactable ones are easy to spot.
  function findParkSpot(parked) {
    const roads = CC.roadDefs.filter(function (r) { return r.type === 'paved' && r._length > 80 && !r.noNpcCars && !r.noParkedCars && !r.militaryOnly; });
    for (let i = 0; i < 400 && roads.length; i++) {
      const road = U.pick(rng, roads);
      const s = U.randRange(rng, 24, road._length - 24);
      const p = CC.sampleRoad(road, s);
      const side = rng() < 0.5 ? 1 : -1;
      const off = road.width * 0.5 + 3.4;
      const x = p.x + p.dz * side * off;
      const z = p.z - p.dx * side * off;
      if (CC.inAirbaseZone && CC.inAirbaseZone(x, z, 4)) continue;
      if (CC.coast.isWater(x, z) || CC.coast.distanceToWater(x, z) < 6) continue;
      if (CC.isOilRefineryClearZone && CC.isOilRefineryClearZone(x, z, 1.2)) continue;
      let blocked = false;
      const obstacles = CC.World.obstacles;
      for (let j = 0; j < obstacles.length; j++) {
        const o = obstacles[j];
        if (Math.hypot(x - o.x, z - o.z) < o.r + 3.5) { blocked = true; break; }
      }
      if (blocked) continue;
      for (let j = 0; j < parked.length; j++) {
        if (U.distance2D(x, z, parked[j].pos.x, parked[j].pos.z) < 9) { blocked = true; break; }
      }
      if (blocked) continue;
      const heading = Math.atan2(p.dx, p.dz) + (side < 0 ? Math.PI : 0);
      // Reject shoulder spots overlapping traffic, static lot cars, the player
      // or another parked vehicle using the full vehicle footprint.
      if (!spawnPoseClear(x, z, heading, 1.18, 2.9, 0.35, null)) continue;
      return { x: x, z: z, h: heading };
    }
    return null;
  }

  function fleeDir(pos, player, radius, minSpeed) {
    const dx = pos.x - player.pos.x, dz = pos.z - player.pos.z;
    const d = Math.hypot(dx, dz) || 0.001;
    if (d > radius || Math.abs(player.speed) < minSpeed) return null;
    const side = rng() < 0.5 ? -1 : 1;
    const fx = dx / d + (-dz / d) * side * 1.1;
    const fz = dz / d + (dx / d) * side * 1.1;
    const len = Math.hypot(fx, fz) || 1;
    return { x: fx / len, z: fz / len };
  }

  // Free-roaming dogs: they trot between sniffing spots, then sprint off if a
  // vehicle or a running player comes too close.
  class Dog {
    constructor(scene, x, z, home) {
      this.position = new THREE.Vector3(x, CC.heightAt(x, z), z);
      this.home = home ? new THREE.Vector2(home.x, home.z) : null;
      this.spread = home && home.spread ? home.spread : 26;
      this.islandLower = !!(home && home.islandLower);
      this.lastSafe = this.position.clone();
      this.heading = rng() * Math.PI * 2;
      this.speed = U.randRange(rng, 2.4, 4.4);
      this.target = new THREE.Vector2(x, z);
      this.idleTimer = U.randRange(rng, 0.5, 3);
      this.fleeTimer = 0;
      this.fleeX = 0; this.fleeZ = 0;
      this.phase = rng() * Math.PI * 2;
      this.vy = 0;

      this.group = new THREE.Group();
      // Preserve the original rng draw; the downloaded dog model owns visuals.
      U.pick(rng, dogFurs);
      this.legs = [];
      this.tail = null;
      this.modelAdapter = null;
      this.publicModelId = null;
      if (CC.NpcCasting && CC.ModelAdapter &&
          typeof CC.ModelAdapter.attachNormalizedModel === 'function') {
        try {
          const desc = CC.NpcCasting.pickDog(x, z);
          if (desc) {
            const handle = CC.NpcCasting.attachModelAdapterHuman(this.group, desc, {
              role: 'dog', modelRole: desc.modelRole || 'dog',
              entity: this, bottomY: 0, speed: 0
            });
            if (handle) {
              this.modelAdapter = handle;
              this.publicModelId = desc.id;
              this.group.userData.publicModelId = desc.id;
            }
          }
        } catch (err) {
          if (CC.ModelAdapter && CC.ModelAdapter.recordError) CC.ModelAdapter.recordError(err);
        }
      }
      this.group.position.copy(this.position);
      scene.add(this.group);
      this.chooseTarget();
    }

    chooseTarget() {
      const origin = this.home || this.position;
      for (let i = 0; i < 10; i++) {
        const a = rng() * Math.PI * 2;
        const d = U.randRange(rng, this.home ? 4 : 8, this.spread);
        const x = (this.home ? origin.x : this.position.x) + Math.cos(a) * d;
        const z = (this.home ? origin.y : this.position.z) + Math.sin(a) * d;
        if (this.islandLower) {
          if (!CC.PortalIsland || !CC.PortalIsland.isLowerLevel(x, z)) continue;
          if (inIslandAerodromeCore(x, z)) continue;
        }
        if (onKartTrack(x, z, 1.5)) continue;
        if (!CC.coast.isWater(x, z) && CC.coast.distanceToWater(x, z) > 2) {
          this.target.set(x, z);
          return;
        }
      }
      this.target.set(this.position.x + U.randRange(rng, -8, 8), this.position.z + U.randRange(rng, -8, 8));
    }

    update(dt, player) {
      const oldX = this.position.x, oldZ = this.position.z;
      const flee = fleeDir(this.position, player, 17, 6);
      if (flee) {
        this.fleeTimer = U.randRange(rng, 1.2, 2.4);
        this.fleeX = flee.x; this.fleeZ = flee.z;
      }

      let moving = false, sprint = false;
      if (this.fleeTimer > 0) {
        this.fleeTimer -= dt;
        const sp = this.speed * 2.3;
        this.position.x += this.fleeX * sp * dt;
        this.position.z += this.fleeZ * sp * dt;
        this.heading = U.angleLerp(this.heading, Math.atan2(this.fleeX, this.fleeZ), 1 - Math.exp(-12 * dt));
        moving = true; sprint = true;
        this.phase += dt * 20;
      } else {
        let tx = this.target.x - this.position.x;
        let tz = this.target.y - this.position.z;
        const d = Math.hypot(tx, tz);
        if (d < 1.2 || this.idleTimer <= 0) {
          this.chooseTarget();
          this.idleTimer = U.randRange(rng, 2, 6);
          tx = this.target.x - this.position.x;
          tz = this.target.y - this.position.z;
        }
        const dash = Math.sin(this.phase * 0.7) > 0.82;
        const sp = this.speed * (dash ? 2 : 0.55);
        if (Math.hypot(tx, tz) > 1) {
          this.position.x += tx / (Math.hypot(tx, tz)) * sp * dt;
          this.position.z += tz / (Math.hypot(tx, tz)) * sp * dt;
          this.heading = U.angleLerp(this.heading, Math.atan2(tx, tz), 1 - Math.exp(-6 * dt));
          moving = true;
        }
        this.idleTimer -= dt;
        sprint = dash;
        this.phase += dt * (dash ? 16 : 9);
      }

      if (onKartTrack(this.position.x, this.position.z, 0.9)) {
        if (onKartTrack(oldX, oldZ, 0.9) && CC.nearestOffGoKartPoint) {
          const safe = CC.nearestOffGoKartPoint(this.position.x, this.position.z, 1.1);
          this.position.x = safe.x; this.position.z = safe.z;
        } else {
          this.position.x = oldX;
          this.position.z = oldZ;
        }
        this.fleeTimer = 0;
        this.chooseTarget();
      }
      const wd = CC.coast.distanceToWater(this.position.x, this.position.z);
      const offLower = this.islandLower && CC.PortalIsland &&
        !CC.PortalIsland.isLowerLevel(this.position.x, this.position.z);
      if (offLower || CC.coast.isWater(this.position.x, this.position.z) || wd < 1) {
        this.position.copy(this.lastSafe);
        this.fleeTimer = 0;
        this.chooseTarget();
      } else if (wd > 2) {
        this.lastSafe.copy(this.position);
      }
      // Dogs stay planted on the ground, including while sprinting away.
      this.position.y = CC.getSurfaceHeight
        ? CC.getSurfaceHeight(this.position.x, this.position.z, { mode: 'pedestrian' })
        : CC.heightAt(this.position.x, this.position.z);
      this.group.position.copy(this.position);
      this.group.rotation.y = this.heading;
      for (let i = 0; i < this.legs.length; i++) {
        this.legs[i].rotation.x = Math.sin(this.phase + (i % 2 ? Math.PI : 0)) * (sprint ? 0.9 : 0.42) * (moving ? 1 : 0.1);
      }
      if (this.tail) this.tail.rotation.y = Math.sin(this.phase * 1.7) * 0.55;
      if (this.modelAdapter) {
        this.modelAdapter.setSpeed(moving ? (sprint ? 5.6 : 2.1) : 0);
      }
    }
  }

  // Rabbits and squirrels: short hopping bursts with frequent freezes.
  // Small procedural squirrel fallback; rabbits and foxes use downloaded models.
  function buildProceduralCritter(group, fur, kind) {
    const rabbit = kind === 'rabbit';
    const fox = kind === 'fox';
    const body = new THREE.Mesh(new THREE.SphereGeometry(fox ? 0.25 : rabbit ? 0.23 : 0.19, 7, 5), fur);
    body.scale.set(1, 0.85, fox ? 1.7 : rabbit ? 1.35 : 1.2);
    body.position.y = fox ? 0.32 : rabbit ? 0.24 : 0.26;
    body.castShadow = true;
    group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(fox ? 0.15 : 0.14, 6, 5), fur);
    head.position.set(0, fox ? 0.46 : rabbit ? 0.38 : 0.42, fox ? 0.42 : rabbit ? 0.28 : 0.24);
    group.add(head);
    if (fox) {
      const snout = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 5), fur);
      snout.rotation.x = Math.PI / 2;
      snout.position.set(0, 0.44, 0.58);
      group.add(snout);
    }
    for (const side of [-1, 1]) {
      if (rabbit) {
        const ear = box(0.08, 0.3, 0.07, fur, side * 0.08, 0.62, 0.26);
        ear.rotation.z = side * 0.18;
        group.add(ear);
      } else {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(fox ? 0.08 : 0.07, fox ? 0.2 : 0.14, 4), fur);
        ear.position.set(side * 0.09, fox ? 0.6 : 0.53, fox ? 0.4 : 0.24);
        group.add(ear);
      }
    }
    if (rabbit) {
      const tail = new THREE.Mesh(new THREE.SphereGeometry(0.1, 5, 4), mat(0xf0ece2));
      tail.position.set(0, 0.27, -0.3);
      group.add(tail);
    } else if (fox) {
      for (let i = 0; i < 3; i++) {
        const seg = new THREE.Mesh(new THREE.SphereGeometry(0.12 - i * 0.02, 6, 5),
          i === 2 ? mat(0xf0ece2) : fur);
        seg.position.set(0, 0.36 + i * 0.05, -0.38 - i * 0.12);
        group.add(seg);
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const t = new THREE.Mesh(new THREE.SphereGeometry(0.14 - i * 0.025, 6, 5), fur);
        t.position.set(0, 0.42 + i * 0.13, -0.28 - i * 0.1);
        group.add(t);
      }
    }
    const legs = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const leg = box(0.07, 0.16, 0.07, fur, sx * 0.12, 0.08, sz * 0.14);
      group.add(leg);
      legs.push(leg);
    }
    return legs;
  }

  class Critter {
    constructor(scene, x, z, kind) {
      this.kind = kind;
      this.position = new THREE.Vector3(x, CC.heightAt(x, z), z);
      this.lastSafe = this.position.clone();
      this.heading = rng() * Math.PI * 2;
      this.speed = kind === 'rabbit' ? 3.4 : kind === 'fox' ? 5.2 : 4.4;
      this.target = new THREE.Vector2(x, z);
      this.idleTimer = U.randRange(rng, 0.3, 2);
      this.fleeTimer = 0;
      this.fleeX = 0; this.fleeZ = 0;
      this.hopPhase = rng() * Math.PI * 2;

      this.group = new THREE.Group();
      const rabbit = kind === 'rabbit';
      const fox = kind === 'fox';
      // Preserve the original rng draw regardless of whether a downloaded
      // model replaces the procedural body.
      const furColor = U.pick(rng, fox ? foxFurs : rabbit ? rabbitFurs : squirrelFurs);
      this.legs = [];
      this.modelAdapter = null;
      this.publicModelId = null;
      if ((rabbit || fox) && CC.NpcCasting) {
        try {
          const desc = CC.NpcCasting.pickAnimal(kind, x, z);
          if (desc) {
            const handle = CC.NpcCasting.attachModelAdapterHuman(this.group, desc, {
              role: kind, modelRole: kind, entity: this, bottomY: 0
            });
            if (handle) {
              this.modelAdapter = handle;
              this.publicModelId = desc.id;
              this.group.userData.publicModelId = desc.id;
            }
          }
        } catch (err) {
          if (CC.ModelAdapter && CC.ModelAdapter.recordError) CC.ModelAdapter.recordError(err);
        }
      }
      if (!this.modelAdapter) {
        this.legs = buildProceduralCritter(this.group, mat(furColor), kind);
        // Normalize procedural fallback critters to real-world sizes too.
        this.group.scale.setScalar(kind === 'squirrel' ? 0.56 : kind === 'rabbit' ? 0.62 : 0.46);
      }
      this.group.position.copy(this.position);
      scene.add(this.group);
      this.chooseTarget();
    }

    chooseTarget() {
      const fox = this.kind === 'fox';
      const minD = fox ? 7 : 3;
      const maxD = fox ? 26 : 12;
      for (let i = 0; i < 12; i++) {
        const a = rng() * Math.PI * 2;
        const d = U.randRange(rng, minD, maxD);
        const x = this.position.x + Math.cos(a) * d;
        const z = this.position.z + Math.sin(a) * d;
        if (onKartTrack(x, z, 1.5)) continue;
        if (!CC.coast.isWater(x, z) && CC.coast.distanceToWater(x, z) > 1.5) {
          this.target.set(x, z);
          return;
        }
      }
      this.target.set(this.position.x + U.randRange(rng, -4, 4), this.position.z + U.randRange(rng, -4, 4));
    }

    update(dt, player) {
      const oldX = this.position.x, oldZ = this.position.z;
      const flee = fleeDir(this.position, player, 12, 4);
      if (flee) {
        this.fleeTimer = U.randRange(rng, 0.8, 1.7);
        this.fleeX = flee.x; this.fleeZ = flee.z;
        this.idleTimer = 0;
      }
      let moving = false;
      if (this.fleeTimer > 0) {
        this.fleeTimer -= dt;
        const sp = this.speed * 2.1;
        this.position.x += this.fleeX * sp * dt;
        this.position.z += this.fleeZ * sp * dt;
        this.heading = U.angleLerp(this.heading, Math.atan2(this.fleeX, this.fleeZ), 1 - Math.exp(-14 * dt));
        moving = true;
      } else {
        let tx = this.target.x - this.position.x;
        let tz = this.target.y - this.position.z;
        const d = Math.hypot(tx, tz);
        if (d < 0.8 || this.idleTimer <= 0) {
          this.chooseTarget();
          this.idleTimer = U.randRange(rng, 1, 3.5);
          tx = this.target.x - this.position.x;
          tz = this.target.y - this.position.z;
        }
        if (Math.hypot(tx, tz) > 0.8) {
          const l = Math.hypot(tx, tz);
          this.position.x += tx / l * this.speed * 0.5 * dt;
          this.position.z += tz / l * this.speed * 0.5 * dt;
          this.heading = U.angleLerp(this.heading, Math.atan2(tx, tz), 1 - Math.exp(-10 * dt));
          moving = true;
        }
        this.idleTimer -= dt;
      }

      if (onKartTrack(this.position.x, this.position.z, 0.9)) {
        if (onKartTrack(oldX, oldZ, 0.9) && CC.nearestOffGoKartPoint) {
          const safe = CC.nearestOffGoKartPoint(this.position.x, this.position.z, 1.1);
          this.position.x = safe.x; this.position.z = safe.z;
        } else {
          this.position.x = oldX;
          this.position.z = oldZ;
        }
        this.fleeTimer = 0;
        this.chooseTarget();
      }
      const wd = CC.coast.distanceToWater(this.position.x, this.position.z);
      if (CC.coast.isWater(this.position.x, this.position.z) || wd < 1) {
        this.position.copy(this.lastSafe);
        this.fleeTimer = 0;
        this.chooseTarget();
      } else if (wd > 1.5) {
        this.lastSafe.copy(this.position);
      }
      this.hopPhase += dt * (moving ? 13 : 2);
      const hop = Math.abs(Math.sin(this.hopPhase)) * (moving ? 0.22 : 0.015);
      const critterGround = CC.getSurfaceHeight
        ? CC.getSurfaceHeight(this.position.x, this.position.z, { mode: 'pedestrian' })
        : CC.heightAt(this.position.x, this.position.z);
      this.position.y = critterGround + hop;
      this.group.position.copy(this.position);
      this.group.rotation.y = this.heading;
      for (let i = 0; i < this.legs.length; i++) {
        this.legs[i].rotation.x = moving ? Math.sin(this.hopPhase + i) * 0.5 : 0;
      }
      if (this.modelAdapter) {
        this.modelAdapter.setSpeed(moving ? (this.fleeTimer > 0 ? 5.2 : 1.8) : 0);
      }
    }
  }

  // Circling birds: gulls over the bay and small songbirds over the town.
  class Bird {
    constructor(scene, kind, cx, cz) {
      this.kind = kind;
      this.cx = cx; this.cz = cz;
      this.radius = U.randRange(rng, kind === 'gull' ? 24 : 16, kind === 'gull' ? 95 : 70);
      this.angle = rng() * Math.PI * 2;
      this.rate = (kind === 'gull' ? 0.19 : 0.31) * U.randRange(rng, 0.7, 1.5) * (rng() < 0.5 ? -1 : 1);
      this.altitude = U.randRange(rng, kind === 'gull' ? 14 : 9, kind === 'gull' ? 30 : 22);
      this.flapPhase = rng() * Math.PI * 2;
      this.flapRate = kind === 'gull' ? 4.5 : 9;

      this.group = new THREE.Group();
      const gull = kind === 'gull';
      // Preserve the original rng draw for every bird kind.
      const colorHex = U.pick(rng, gull ? gullColors : songColors);
      this.wings = [];
      this.modelAdapter = null;
      this.publicModelId = null;
      if (gull && CC.NpcCasting) {
        try {
          const desc = CC.NpcCasting.pickAnimal('gull', cx, cz);
          if (desc) {
            const handle = CC.NpcCasting.attachModelAdapterHuman(this.group, desc, {
              role: 'gull', modelRole: 'gull', entity: this, bottomY: 0, speed: 1.5
            });
            if (handle) {
              this.modelAdapter = handle;
              this.publicModelId = desc.id;
              this.group.userData.publicModelId = desc.id;
              handle.setSpeed(1.5);
            }
          }
        } catch (err) {
          if (CC.ModelAdapter && CC.ModelAdapter.recordError) CC.ModelAdapter.recordError(err);
        }
      }
      if (!this.modelAdapter) {
        const color = mat(colorHex);
        const body = new THREE.Mesh(new THREE.SphereGeometry(gull ? 0.38 : 0.24, 7, 5), color);
        body.scale.set(1, 0.75, gull ? 1.7 : 1.4);
        this.group.add(body);
        const head = new THREE.Mesh(new THREE.SphereGeometry(gull ? 0.2 : 0.14, 6, 5), color);
        head.position.set(0, 0.1, gull ? 0.5 : 0.32);
        this.group.add(head);
        const beak = new THREE.Mesh(new THREE.ConeGeometry(0.07, gull ? 0.32 : 0.22, 4), mat(0xf0a83c));
        beak.rotation.x = Math.PI / 2;
        beak.position.set(0, 0.08, gull ? 0.72 : 0.46);
        this.group.add(beak);
        const span = gull ? 1.55 : 0.95;
        for (const side of [-1, 1]) {
          const wing = new THREE.Mesh(new THREE.BoxGeometry(span, 0.05, gull ? 0.6 : 0.42), color);
          wing.position.set(side * span * 0.5, 0.06, 0);
          this.wings.push(wing);
          this.group.add(wing);
        }
      }
      scene.add(this.group);
      this.update(0);
    }

    update(dt) {
      this.angle += this.rate * dt;
      const x = this.cx + Math.cos(this.angle) * this.radius;
      const z = this.cz + Math.sin(this.angle) * this.radius;
      const y = CC.heightAt(x, z) + this.altitude + Math.sin(this.angle * 3 + this.flapPhase) * 0.7;
      this.group.position.set(x, y, z);
      const dir = Math.sign(this.rate) || 1;
      this.group.rotation.y = Math.atan2(-Math.sin(this.angle) * dir, Math.cos(this.angle) * dir);
      this.flapPhase += dt * this.flapRate;
      if (this.wings.length >= 2) {
        const flap = Math.sin(this.flapPhase) * 0.55;
        this.wings[0].rotation.z = flap;
        this.wings[1].rotation.z = -flap;
      }
      this.group.rotation.z = Math.sin(this.angle * 2) * 0.12;
    }
  }

  // Pond waterfowl. Ducks paddle a small orbit and speed up if a vehicle comes
  // too close; they are decorative, so they never enter the collision list.
  class Duck {
    constructor(scene, pond, index) {
      this.pond = pond;
      this.radius = pond.r * U.randRange(rng, 0.28, 0.72);
      this.angle = (index / 5) * Math.PI * 2 + rng() * 0.7;
      this.rate = U.randRange(rng, 0.12, 0.24) * (rng() < 0.5 ? -1 : 1);
      this.phase = rng() * Math.PI * 2;
      const pale = rng() < 0.28;
      this.group = new THREE.Group();
      this.wings = [];
      this.modelAdapter = null;
      this.publicModelId = null;
      if (CC.NpcCasting) {
        try {
          const desc = CC.NpcCasting.pickAnimal('duck', pond.x, pond.z);
          if (desc) {
            const handle = CC.NpcCasting.attachModelAdapterHuman(this.group, desc, {
              role: 'duck', modelRole: 'duck', entity: this, bottomY: -0.24, speed: 0.9
            });
            if (handle) {
              this.modelAdapter = handle;
              this.publicModelId = desc.id;
              this.group.userData.publicModelId = desc.id;
              handle.setSpeed(0.9);
            }
          }
        } catch (err) {
          if (CC.ModelAdapter && CC.ModelAdapter.recordError) CC.ModelAdapter.recordError(err);
        }
      }
      if (!this.modelAdapter) {
        const bodyMat = pale ? pondAnimalMats.duckPale : pondAnimalMats.duckBody;
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), bodyMat);
        body.scale.set(1, 0.72, 1.55);
        this.group.add(body);
        const headMat = pale ? pondAnimalMats.duckPale : pondAnimalMats.duckHead;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 7, 6), headMat);
        head.position.set(0, 0.34, 0.52);
        this.group.add(head);
        const beak = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.28, 5), pondAnimalMats.beak);
        beak.rotation.x = Math.PI / 2;
        beak.position.set(0, 0.3, 0.78);
        this.group.add(beak);
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.38, 5), bodyMat);
        tail.rotation.x = -Math.PI / 2;
        tail.position.set(0, 0.08, -0.7);
        this.group.add(tail);
        for (const side of [-1, 1]) {
          const wing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.55), bodyMat);
          wing.position.set(side * 0.34, 0.1, -0.05);
          this.wings.push(wing);
          this.group.add(wing);
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 5, 4), pondAnimalMats.eye);
          eye.position.set(side * 0.16, 0.39, 0.66);
          this.group.add(eye);
        }
      }
      scene.add(this.group);
      this.update(0);
    }

    update(dt, player) {
      let rate = this.rate;
      if (player && player.pos && Math.abs(player.speed || 0) > 2.5) {
        const d = U.distance2D(player.pos.x, player.pos.z, this.group.position.x, this.group.position.z);
        if (d < 12) rate *= 2.6;
      }
      this.angle += rate * dt;
      const x = this.pond.x + Math.cos(this.angle) * this.radius;
      const z = this.pond.z + Math.sin(this.angle) * this.radius;
      this.phase += dt * 2.4;
      this.group.position.set(x, CC.heightAt(x, z) + 0.19 + Math.sin(this.phase) * 0.035, z);
      this.group.rotation.y = Math.atan2(-Math.sin(this.angle) * Math.sign(rate), Math.cos(this.angle) * Math.sign(rate));
      if (this.wings.length >= 2) {
        const flap = Math.sin(this.phase * 0.6) * 0.12;
        this.wings[0].rotation.z = flap;
        this.wings[1].rotation.z = -flap;
      }
    }
  }

  // A low, mostly lazy alligator with a swaying tail. One lives in each of the
  // larger ponds, including the one beside the community park.
  class Alligator {
    constructor(scene, pond) {
      this.pond = pond;
      // Ponds pass {x,z,r} for circular swim patrols. Island wildlife passes
      // {x,z,spread} (no r) to roam over the lower shelf / beach.
      this.roam = !(pond && pond.r > 0);
      this.home = this.roam ? { x: pond.x, z: pond.z, spread: pond.spread || 36 } : null;
      this.speed = this.roam ? U.randRange(rng, 0.75, 1.35) : 0;
      this.target = { x: pond.x, z: pond.z };
      this.phase = rng() * Math.PI * 2;
      this.stuck = 0;
      if (this.roam) {
        this.angle = 0;
        this.radius = 0;
        this.x = pond.x;
        this.z = pond.z;
        this.heading = rng() * Math.PI * 2;
        this.timer = U.randRange(rng, 1, 4);
        this.chooseRoamTarget();
      } else {
        this.angle = rng() * Math.PI * 2;
        this.radius = pond.r * U.randRange(rng, 0.5, 0.72);
        this.x = pond.x + Math.cos(this.angle) * this.radius;
        this.z = pond.z + Math.sin(this.angle) * this.radius;
      }
      this.group = new THREE.Group();
      this.tail = null;
      this.modelAdapter = null;
      this.publicModelId = null;
      if (CC.NpcCasting) {
        try {
          const desc = CC.NpcCasting.pickAnimal('alligator', pond.x, pond.z);
          if (desc) {
            const handle = CC.NpcCasting.attachModelAdapterHuman(this.group, desc, {
              role: 'alligator', modelRole: 'alligator', entity: this, bottomY: 0
            });
            if (handle) {
              this.modelAdapter = handle;
              this.publicModelId = desc.id;
              this.group.userData.publicModelId = desc.id;
            }
          }
        } catch (err) {
          if (CC.ModelAdapter && CC.ModelAdapter.recordError) CC.ModelAdapter.recordError(err);
        }
      }
      if (!this.modelAdapter) {
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 3.2), pondAnimalMats.gator);
        body.position.y = 0.24;
        this.group.add(body);
        const belly = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.16, 2.7), pondAnimalMats.gatorBelly);
        belly.position.set(0, 0.08, 0.1);
        this.group.add(belly);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.32, 1.0), pondAnimalMats.gator);
        head.position.set(0, 0.3, 1.75);
        this.group.add(head);
        const snout = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.22, 1.1), pondAnimalMats.gator);
        snout.position.set(0, 0.24, 2.62);
        this.group.add(snout);
        for (const side of [-1, 1]) {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), pondAnimalMats.gatorEye);
          eye.position.set(side * 0.32, 0.5, 1.8);
          this.group.add(eye);
          for (let i = 0; i < 4; i++) {
            const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 4), pondAnimalMats.gatorTooth);
            tooth.position.set(side * 0.3, 0.12, 2.25 + i * 0.22);
            this.group.add(tooth);
          }
        }
        for (let i = 0; i < 5; i++) {
          const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.2), pondAnimalMats.gatorBelly);
          ridge.position.set(0, 0.47, -1.2 + i * 0.6);
          this.group.add(ridge);
        }
        this.tail = new THREE.Group();
        this.tail.position.z = -1.6;
        for (let i = 0; i < 4; i++) {
          const seg = new THREE.Mesh(new THREE.BoxGeometry(0.84 - i * 0.17, 0.26 - i * 0.04, 0.85), pondAnimalMats.gator);
          seg.position.z = -0.45 - i * 0.75;
          this.tail.add(seg);
        }
        this.group.add(this.tail);
      }
      this.group.rotation.y = this.roam ? this.heading : (this.angle + Math.PI);
      scene.add(this.group);
      this.update(0);
    }

    chooseRoamTarget() {
      const home = this.home;
      for (let i = 0; i < 36; i++) {
        const a = rng() * Math.PI * 2;
        const d = U.randRange(rng, 4, home.spread);
        const x = home.x + Math.cos(a) * d;
        const z = home.z + Math.sin(a) * d;
        if (CC.PortalIsland) {
          if (!CC.PortalIsland.isLowerLevel(x, z)) continue;
          if (inIslandAerodromeCore(x, z)) continue;
        }
        if (CC.coast.isWater(x, z) || CC.coast.distanceToWater(x, z) < 2) continue;
        const nr = CC.nearestRoad(x, z);
        if (nr && nr.dist < (nr.width || 8) * 0.5 + 1.5) continue;
        this.target.x = x;
        this.target.z = z;
        return;
      }
      this.target.x = home.x;
      this.target.z = home.z;
    }

    update(dt, player) {
      this.phase += dt * 0.9;
      if (this.tail) this.tail.rotation.y = Math.sin(this.phase) * 0.26;
      if (this.roam) {
        let yaw = this.heading;
        let moving = false;
        if (dt > 0) {
          this.timer -= dt;
          const dx = this.target.x - this.x, dz = this.target.z - this.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 1.4 || this.timer <= 0) {
            this.chooseRoamTarget();
            this.timer = 4 + rng() * 6;
          }
          const tx = this.target.x - this.x, tz = this.target.z - this.z;
          const td = Math.hypot(tx, tz);
          if (td > 0.1) {
            const step = Math.min(td, this.speed * dt);
            const oldX = this.x, oldZ = this.z;
            let nx = this.x + tx / td * step;
            let nz = this.z + tz / td * step;
            const ok = !CC.coast.isWater(nx, nz) &&
              (!CC.PortalIsland || CC.PortalIsland.isLowerLevel(nx, nz)) &&
              !inIslandAerodromeCore(nx, nz);
            if (ok) {
              this.x = nx; this.z = nz;
              if (CC.resolveObstacleSlide) {
                const pos = { x: this.x, y: CC.heightAt(oldX, oldZ), z: this.z };
                const hit = CC.resolveObstacleSlide(pos, oldX, oldZ, 0.85,
                  { allowWoods: false, padding: 0.1 });
                this.x = pos.x; this.z = pos.z;
                if (hit) {
                  const moved = Math.hypot(this.x - oldX, this.z - oldZ);
                  if (moved < step * 0.12) {
                    this.stuck += dt;
                    if (this.stuck > 0.65) {
                      this.stuck = 0;
                      this.chooseRoamTarget();
                      this.timer = 1.2;
                    }
                  } else {
                    this.stuck = 0;
                  }
                } else {
                  this.stuck = 0;
                }
              }
              const mx = this.x - oldX, mz = this.z - oldZ;
              moving = Math.hypot(mx, mz) > 0.002;
              this.heading = moving ? Math.atan2(mx, mz) : Math.atan2(tx, tz);
            } else {
              this.chooseRoamTarget();
              this.timer = 1;
            }
          }
          yaw = this.heading;
          if (player && player.pos) {
            const pd = U.distance2D(player.pos.x, player.pos.z, this.x, this.z);
            if (pd < 24) yaw = Math.atan2(player.pos.x - this.x, player.pos.z - this.z);
          }
        }
        this.group.rotation.y += (yaw - this.group.rotation.y) * Math.min(1, dt * 1.4);
        this.group.position.set(this.x,
          CC.heightAt(this.x, this.z) + 0.08 + Math.sin(this.phase * 0.5) * 0.018, this.z);
        if (this.modelAdapter) this.modelAdapter.setSpeed(moving ? this.speed : 0);
        return;
      }
      let yaw = this.angle + Math.PI;
      if (player && player.pos) {
        const d = U.distance2D(player.pos.x, player.pos.z, this.x, this.z);
        if (d < 24) yaw = Math.atan2(player.pos.x - this.x, player.pos.z - this.z);
      }
      this.group.rotation.y += (yaw - this.group.rotation.y) * Math.min(1, dt * 1.4);
      this.group.position.set(this.x,
        CC.heightAt(this.x, this.z) + 0.08 + Math.sin(this.phase * 0.5) * 0.018, this.z);
      if (this.modelAdapter) this.modelAdapter.setSpeed(0.45);
    }
  }

  /* ---------- military platoons ---------- */
  class Soldier {
    constructor(scene, slot, lead, opts) {
      const o = opts || {};
      this.slot = slot;
      this.lead = lead;
      this.group = new THREE.Group();
      this.group.name = lead ? 'PlatoonLeader' : 'Soldier';
      this.footOffset = 0;
      this.legL = this.legR = this.armL = this.armR = null;
      this.fallbackGroup = null;
      this.rig = null;
      this.rigClip = '';
      this.rigPending = false;
      this.rigFailed = false;
      this.allowFallback = !o.noFallback;
      this.rigKey = o.procedural ? null : (o.rigKey || SOLDIER_RIG_KEYS.wehrmacht);
      this.rigHeight = o.height || 1.75;
      this.useWehrmacht = !!this.rigKey && soldierRigAvailable(this.rigKey);
      this.heading = 0;
      this.walkPhase = slot * 1.7;
      this.x = 0; this.z = 0;
      this.onWehrmachtRigReady = function () {
        if (this.lead) return;
        const style = (this.rigKey === SOLDIER_RIG_KEYS.umbrella ||
          this.rigKey === SOLDIER_RIG_KEYS.robo) ? 'tactical' : 'kar98k';
        addSlungRifle(this, style, this.rigHeight);
      }.bind(this);
      this.onWehrmachtRigFailed = function () {
        this.rigFailed = true;
        this.buildFallback(o);
      }.bind(this);
      if (this.useWehrmacht) {
        loadSoldierRig(this, this.rigKey, {
          height: this.rigHeight,
          scale: 1
        });
      } else {
        this.buildFallback(o);
      }
      if (lead) this.addFlag(o);
      scene.add(this.group);
    }

    buildFallback(o) {
      if (this.fallbackGroup || this.allowFallback === false) return;
      const a = soldierAssets();
      const fg = a.template.group.clone(true);
      this.footOffset = a.footOffset || 0;
      this.legL = fg.getObjectByName('soldierLegL');
      this.legR = fg.getObjectByName('soldierLegR');
      this.armL = fg.getObjectByName('soldierArmL');
      this.armR = fg.getObjectByName('soldierArmR');
      if (!this.lead) this.buildLegacyRifle(fg, a, !!(o && o.shoulderRifle));
      this.fallbackGroup = fg;
      this.group.add(fg);
    }

    buildLegacyRifle(parent, a, shoulderRifle) {
      const rifle = new THREE.Group();
      const stock = new THREE.Mesh(a.geo.stock, a.mats.rifleDark);
      stock.position.y = -0.36;
      rifle.add(stock);
      const barrel = new THREE.Mesh(a.geo.barrel, a.mats.rifleMetal);
      barrel.position.y = 0.48;
      rifle.add(barrel);
      const magazine = new THREE.Mesh(a.geo.magazine, a.mats.rifleDark);
      magazine.position.set(0.11, -0.42, 0);
      rifle.add(magazine);
      rifle.position.set(0.22, 1.46, -0.28);
      rifle.rotation.set(-0.14, 0, -0.74);
      if (shoulderRifle) {
        rifle.position.set(0.34, 1.52, 0.02);
        rifle.rotation.set(-0.5, 0.12, -0.28);
      }
      rifle.castShadow = true;
      parent.add(rifle);
    }

    addFlag(o) {
      const a = soldierAssets();
      const pole = new THREE.Mesh(a.geo.pole, a.mats.rifleMetal);
      pole.position.set(-0.5, 1.7, 0.18);
      pole.castShadow = true;
      this.group.add(pole);
      const finial = new THREE.Mesh(a.geo.finial, a.mats.rifleMetal);
      finial.position.set(-0.5, 2.55, 0.18);
      this.group.add(finial);
      // Hoist the cloth at the pole top and trail it backward (-Z), in line
      // with the marching direction rather than across it.
      const flagPivot = new THREE.Group();
      flagPivot.name = 'SoldierFlagPivot';
      flagPivot.position.set(-0.5, 2.08, 0.18);
      flagPivot.rotation.y = Math.PI / 2;
      this.group.add(flagPivot);
      this.flagPivot = flagPivot;
      this.flag = new THREE.Mesh(a.geo.flag, (o && o.flagMat) || a.flagMat);
      this.flag.position.set(0.85, 0, 0);
      this.flag.castShadow = true;
      flagPivot.add(this.flag);
    }

    update(dt, x, z, yaw, moving, time) {
      const movedPos = Math.abs(x - this.x) + Math.abs(z - this.z) > 1e-4;
      if (CC.resolveObstacleSlide && isFinite(this.x) && isFinite(this.z) &&
          (movedPos || !this._resolvedOnce)) {
        this._resolvedOnce = true;
        const p = { x: x, y: this._lastGroundY != null ? this._lastGroundY : (CC.heightAt ? CC.heightAt(x, z) : 0), z: z };
        CC.resolveObstacleSlide(p, this.x, this.z, 0.56,
          { allowWoods: false, padding: 0.1 });
        x = p.x; z = p.z;
      }
      this.x = x; this.z = z;
      const bob = moving && !this.rig ? Math.abs(Math.sin(this.walkPhase)) * 0.035 : 0;
      let soldierGround;
      if (!movedPos && this._groundCacheX === x && this._groundCacheZ === z && this._lastGroundY != null) {
        soldierGround = this._lastGroundY;
      } else {
        soldierGround = CC.getSurfaceHeight
          ? CC.getSurfaceHeight(x, z, { mode: 'pedestrian' })
          : (CC.meshAwareGround ? CC.meshAwareGround(x, z, CC.heightAt(x, z)) : CC.heightAt(x, z));
        this._groundCacheX = x; this._groundCacheZ = z; this._lastGroundY = soldierGround;
      }
      this.group.position.set(x, soldierGround + this.footOffset + bob, z);
      this.heading = U.angleLerp(this.heading, yaw, dt > 0 ? 1 - Math.exp(-7 * dt) : 1);
      this.group.rotation.y = this.heading;
      if (this.rig) {
        setWehrmachtClip(this, moving ? 'Walk' : 'Idle');
        this.rig.update(dt);
      } else {
        const swing = moving ? Math.sin(this.walkPhase) * 0.44 : 0;
        if (this.legL) this.legL.rotation.x = swing;
        if (this.legR) this.legR.rotation.x = -swing;
        if (this.lead) {
          if (this.armL) this.armL.rotation.x = -2.24;
          if (this.armR) this.armR.rotation.x = 0.12 + swing * 0.16;
        } else {
          if (this.armL) this.armL.rotation.x = -swing * 0.32;
          if (this.armR) this.armR.rotation.x = swing * 0.32;
        }
      }
      if (this.lead && this.flag) {
        if (this.flagPivot) {
          this.flagPivot.rotation.y = Math.PI / 2 + Math.sin(time * 3.1 + this.slot) * 0.16;
          this.flagPivot.rotation.z = Math.sin(time * 2.3 + this.slot) * 0.045;
        } else {
          this.flag.rotation.y = Math.sin(time * 3.1 + this.slot) * 0.18;
          this.flag.rotation.z = Math.sin(time * 2.3 + this.slot) * 0.035;
        }
      }
      if (moving) this.walkPhase += dt * 8.5;
    }
  }

  function makeMarchPath(points) {
    const cum = [0];
    for (let i = 1; i < points.length; i++) {
      cum[i] = cum[i - 1] + U.distance2D(points[i - 1].x, points[i - 1].z, points[i].x, points[i].z);
    }
    return { points: points, cum: cum, total: cum[cum.length - 1] || 0 };
  }
  // `out` lets placeMembers reuse one scratch across all ~120 soldiers
  // instead of allocating a fresh sample object per soldier per frame.
  const _marchScratch = { x: 0, z: 0, dx: 0, dz: 1 };
  function sampleMarchPath(path, s, out) {
    const pts = path.points;
    const r = out || {};
    if (pts.length < 2) { r.x = 0; r.z = 0; r.dx = 0; r.dz = 1; return r; }
    s = U.clamp(s, 0, path.total);
    let i = 0;
    while (i < pts.length - 2 && path.cum[i + 1] < s) i++;
    const a = pts[i], b = pts[i + 1];
    const span = path.cum[i + 1] - path.cum[i] || 1;
    const t = U.clamp((s - path.cum[i]) / span, 0, 1);
    let dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    r.x = U.lerp(a.x, b.x, t); r.z = U.lerp(a.z, b.z, t); r.dx = dx; r.dz = dz;
    return r;
  }
  // GPS routes run along the road centre. Nudge interior junctions onto the
  // right-hand shoulder so marching columns do not block traffic lanes.
  function shoulderRoute(points, side) {
    if (!points || points.length < 2) return points || [];
    return points.map(function (p, i) {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
      let dx = b.x - a.x, dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len; dz /= len;
      const off = (i > 0 && i < points.length - 1) ? side * 5.2 : 0;
      return { x: p.x - dz * off, z: p.z + dx * off };
    });
  }

  class Platoon {
    constructor(scene, id, home, destinations) {
      this.id = id;
      this.home = { x: home.x, z: home.z };
      this.destinations = destinations && destinations.length ? destinations : [this.home];
      this.destIndex = id % this.destinations.length;
      this.phase = 'atBase';
      this.rest = 1.2 + id * 0.9;
      this.speed = (2.25 + id * 0.08) * pace('walker');
      this.s = 0;
      this.time = 0;
      this.side = id % 2 === 0 ? 1 : -1;
      this.path = makeMarchPath([{ x: home.x, z: home.z }, { x: home.x + 1, z: home.z }]);
      const formation = [
        { trail: 0, lane: 0, lead: true },
        { trail: 2.8, lane: 1.35, lead: false },
        { trail: 2.8, lane: -1.35, lead: false },
        { trail: 5.6, lane: 1.35, lead: false },
        { trail: 5.6, lane: -1.35, lead: false }
      ];
      this.members = formation.map(function (slot, i) {
        const soldier = new Soldier(scene, i, slot.lead, {
          rigKey: SOLDIER_RIG_KEYS.umbrella, height: 1.9
        });
        soldier.trail = slot.trail;
        soldier.lane = slot.lane;
        return soldier;
      });
      this.placeMembers(0, false);
      this.beginMarch(this.destinations[this.destIndex], true);
    }

    beginMarch(destination, outbound) {
      const lead = this.members[0];
      const from = lead ? { x: lead.x, z: lead.z } : this.home;
      const to = outbound ? destination : this.home;
      if (!to) return;
      let points = null;
      if (CC.computeRoute) {
        const route = CC.computeRoute(from, to);
        if (route && route.points && route.points.length >= 2) points = route.points;
      }
      if (!points || points.length < 2) {
        points = [{ x: from.x, z: from.z }, { x: to.x, z: to.z }];
      }
      this.path = makeMarchPath(shoulderRoute(points, this.side));
      this.s = Math.min(7, this.path.total * 0.45);
      this.phase = outbound ? 'marchingOut' : 'marchingBack';
      this.destination = to;
      this.placeMembers(0, true);
      if (outbound) NPCSystem.platoonDepartures++;
      else NPCSystem.platoonReturns++;
    }

    placeMembers(dt, moving) {
      for (let i = 0; i < this.members.length; i++) {
        const m = this.members[i];
        const p = sampleMarchPath(this.path, this.s - m.trail, _marchScratch);
        const nx = -p.dz, nz = p.dx;
        let x = p.x + nx * m.lane, z = p.z + nz * m.lane;
        if (CC.coast.isWater(x, z)) { x = p.x; z = p.z; }
        m.update(dt, x, z, Math.atan2(p.dx, p.dz), moving, this.time);
      }
    }

    update(dt, player, world) {
      this.time += dt;
      if (this.phase === 'atBase' || this.phase === 'holding') {
        this.rest -= dt;
        this.placeMembers(dt, false);
        if (this.rest > 0) return;
        if (this.phase === 'atBase') {
          this.destIndex = (this.destIndex + 1) % this.destinations.length;
          this.beginMarch(this.destinations[this.destIndex], true);
        } else {
          this.beginMarch(null, false);
        }
        return;
      }
      this.s += this.speed * dt;
      if (this.s >= this.path.total) {
        this.s = this.path.total;
        this.placeMembers(dt, false);
        if (this.phase === 'marchingOut') {
          this.phase = 'holding';
          this.rest = U.randRange(rng, 5, 9);
        } else {
          this.phase = 'atBase';
          this.side = -this.side;
          this.rest = U.randRange(rng, 6, 11);
        }
        return;
      }
      this.placeMembers(dt, true);
    }
  }

  // Iranian platoon that wanders the neon city island at random, staying off
  // the runway and the raised airstrip. Two lead soldiers carry flags, the
  // rest carry rifles over their shoulders.
  class IslandPlatoon {
    constructor(scene, opts) {
      const o = opts || {};
      this.lowerLevel = !!o.lowerLevel;
      this.route = o.route || null;
      this.loopRoute = false;
      this.time = 0;
      this.s = 0;
      this.speed = (o.speed || 2.2) * pace('walker');
      this.lastPoint = null;
      const fullFormation = [
        { trail: 0, lane: -1.15, lead: true },
        { trail: 0, lane: 1.15, lead: true },
        { trail: 3.4, lane: 1.3, lead: false },
        { trail: 3.4, lane: -1.3, lead: false },
        { trail: 6.8, lane: 1.3, lead: false },
        { trail: 6.8, lane: -1.3, lead: false },
        { trail: 10.2, lane: 1.3, lead: false },
        { trail: 10.2, lane: -1.3, lead: false }
      ];
      const formation = o.members ? fullFormation.slice(0, o.members) : fullFormation;
      const flagMat = iranianFlagMat();
      this.members = formation.map(function (slot, i) {
        const soldier = new Soldier(scene, i, slot.lead, {
          rigKey: SOLDIER_RIG_KEYS.robo,
          height: 1.75,
          scale: 1,
          flagMat: slot.lead ? flagMat : null,
          shoulderRifle: !slot.lead,
          noFallback: true
        });
        soldier.trail = slot.trail;
        soldier.lane = slot.lane;
        return soldier;
      });
      if (this.route && this.route.length >= 2) {
        const pts = this.route.map(function (p) { return { x: p.x, z: p.z }; });
        const first = pts[0], last = pts[pts.length - 1];
        if (Math.hypot(first.x - last.x, first.z - last.z) > 0.05) pts.push({ x: first.x, z: first.z });
        this.path = makeMarchPath(pts);
        this.loopRoute = true;
        this.s = (o.offset || 0) * this.path.total;
      } else {
        this.newPath();
      }
      this.placeMembers(0, false);
    }

    // Random point on the island, avoiding the runway and the airstrip deck.
    islandPoint() {
      if (this.lowerLevel && CC.PortalIsland && CC.PortalIsland.isLowerLevel) {
        const S = CC.PortalIsland.OUTER_SHELF || { x: 74, z: -1854, radius: 300 };
        for (let i = 0; i < 240; i++) {
          const a = rng() * Math.PI * 2;
          const r = 165 + Math.sqrt(rng()) * 115;
          const x = S.x + Math.cos(a) * r;
          const z = S.z + Math.sin(a) * r;
          if (!CC.PortalIsland.isLowerLevel(x, z)) continue;
          if (CC.coast && CC.coast.isWater(x, z)) continue;
          if (CC.PortalIsland.inTunnelPortalClearZone &&
              CC.PortalIsland.inTunnelPortalClearZone(x, z, 3)) continue;
          if (CC.nearestRoad) {
            const nr = CC.nearestRoad(x, z);
            if (nr && nr.dist < (nr.width || 8) * 0.5 + 2.5) continue;
          }
          return { x: x, z: z };
        }
        return { x: S.x - 175, z: S.z - 40 };
      }
      const I = (CC.PortalIsland && CC.PortalIsland.ISLAND) || { x: 73, z: -1856, rx: 150, rz: 115 };
      const R = (CC.PortalIsland && CC.PortalIsland.RUNWAY) || { x: I.x, z: I.z, length: 150, width: 28 };
      const base = CC.PortalIsland && CC.PortalIsland.islandHeight;
      for (let i = 0; i < 80; i++) {
        const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 0.86;
        const x = I.x + Math.cos(a) * I.rx * r;
        const z = I.z + Math.sin(a) * I.rz * r;
        if (Math.abs(x - R.x) < R.length / 2 + 8 &&
            Math.abs(z - R.z) < R.width / 2 + 8) continue;
        if (base && CC.heightAt(x, z) - base(x, z) > 0.2) continue;
        return { x: x, z: z };
      }
      return { x: I.x + I.rx * 0.75, z: I.z + I.rz * 0.6 };
    }

    newPath() {
      if (this.lowerLevel && CC.PortalIsland && CC.PortalIsland.isLowerLevel) {
        for (let attempt = 0; attempt < 40; attempt++) {
          const start = this.islandPoint();
          const pts = [{ x: start.x, z: start.z }];
          let ok = true;
          for (let k = 0; k < 5 && ok; k++) {
            const p = this.islandPoint();
            const a = pts[pts.length - 1];
            const len = Math.hypot(p.x - a.x, p.z - a.z);
            const steps = Math.max(2, Math.ceil(len / 8));
            for (let s = 1; s < steps; s++) {
              const t = s / steps;
              const mx = a.x + (p.x - a.x) * t;
              const mz = a.z + (p.z - a.z) * t;
              if (!CC.PortalIsland.isLowerLevel(mx, mz)) { ok = false; break; }
            }
            if (ok) pts.push(p);
          }
          if (ok) {
            this.path = makeMarchPath(pts);
            this.s = 0;
            return;
          }
        }
      }
      const start = this.lastPoint || this.islandPoint();
      const pts = [{ x: start.x, z: start.z }];
      for (let i = 0; i < 6; i++) pts.push(this.islandPoint());
      this.path = makeMarchPath(pts);
      this.s = 0;
    }

    placeMembers(dt, moving) {
      for (let i = 0; i < this.members.length; i++) {
        const m = this.members[i];
        let ms = this.s - m.trail;
        if (this.loopRoute) ms = ((ms % this.path.total) + this.path.total) % this.path.total;
        const p = sampleMarchPath(this.path, ms, _marchScratch);
        const nx = -p.dz, nz = p.dx;
        m.update(dt, p.x + nx * m.lane, p.z + nz * m.lane,
          Math.atan2(p.dx, p.dz), moving, this.time);
      }
    }

    update(dt) {
      this.time += dt;
      this.s += this.speed * dt;
      if (this.loopRoute) {
        if (this.s >= this.path.total) this.s %= this.path.total;
      } else if (this.s >= this.path.total) {
        this.lastPoint = sampleMarchPath(this.path, this.path.total);
        this.newPath();
      }
      this.placeMembers(dt, true);
    }
  }

  /* ---------- armed airport patrol guards ---------- */
  function makeGuardLoop(points, reverse) {
    const pts = points.map(function (p) { return { x: p.x, z: p.z }; });
    if (reverse) pts.reverse();
    if (pts.length) pts.push({ x: pts[0].x, z: pts[0].z });
    return makeMarchPath(pts);
  }

  function buildAirportGuardRoutes() {
    const zones = CC.ImageMap && CC.ImageMap.zones;
    const a = (zones && zones.airport) ||
      (CC.serviceZones && CC.serviceZones().airport) ||
      { x: 20, z: -320, w: 200, h: 70 };
    function L(pts) {
      return pts.map(function (p) { return { x: a.x + p[0], z: a.z + p[1] }; });
    }
    // Local airport offsets: +z is the main south gate. Routes keep clear of
    // the terminal, hangar, tower, parked jets, Apache pads and runway.
    const gateLoop = L([[-4.5, 29.3], [4.5, 29.3], [4.5, 36.5], [-4.5, 36.5]]);
    return [
      { name: 'main gate', points: gateLoop, speed: 1.3, offset: 0.0 },
      { name: 'main gate', points: gateLoop, speed: 1.15, offset: 0.5 },
      { name: 'terminal apron', points: L([[-70, 27.4], [-42, 27.4], [-42, 29.6], [-70, 29.6]]), speed: 1.35, offset: 0.25 },
      { name: 'apron patrol', points: L([[-36, 5.5], [26, 5.5], [26, 8.8], [-36, 8.8]]), speed: 1.5, offset: 0.45 },
      { name: 'east apron', points: L([[-12, 29], [30, 29], [30, 5.5], [66, 5.5], [90, 9], [90, 28.5], [66, 30.2]]), speed: 1.4, offset: 0.15 },
      { name: 'runway patrol', points: L([[-66, -2.5], [66, -2.5], [66, -13], [-66, -13]]), speed: 1.45, offset: 0.6 }
    ];
  }

  // Refinery security: gate/dock sentries and foot patrols in the yard. All
  // coordinates are in the refinery's local (s along shore, d inland depth)
  // frame and converted to world space through CC.OilRefinerySite.
  function buildRefineryGuardRoutes() {
    const site = CC.OilRefinerySite;
    const ref = CC.OilRefinery;
    if (!site || !site.localToWorld || !ref || typeof ref.padY !== 'number') return [];
    const padY = ref.padY;
    function W(s, d) {
      const p = site.localToWorld(s, d);
      return { x: p.x, z: p.z };
    }
    function faceTo(from, to) {
      const a = W(from[0], from[1]), b = W(to[0], to[1]);
      return Math.atan2(b.x - a.x, b.z - a.z);
    }
    const gateLoop = [[-11.5, 29.5], [-2.8, 29.5], [-2.8, 45.4], [-11.5, 45.4]].map(function (p) {
      return W(p[0], p[1]);
    });
    // Loop along the open service lanes between the pipe rack, processing
    // equipment, pump houses and the truck bay.
    const processLoop = [[3.1, 3.0], [3.1, 24.4], [12.6, 24.4], [12.6, 28.2],
      [4.3, 28.2], [4.3, 8.0], [3.1, 8.0]].map(function (p) {
      return W(p[0], p[1]);
    });
    const gatePost = W(-8.0, 47.4);
    const dockPost = W(-3.2, 2.4);
    return [
      { name: 'gate sentry', groupName: 'RefineryGuard', fixed: true,
        points: [gatePost], heading: faceTo([-8.0, 47.4], [-8.0, 55.0]),
        groundY: padY, speed: 0 },
      { name: 'dock sentry', groupName: 'RefineryGuard', fixed: true,
        points: [dockPost], heading: faceTo([-3.2, 2.4], [0.0, 0.2]),
        groundY: padY, speed: 0 },
      { name: 'gate patrol', groupName: 'RefineryGuard', points: gateLoop,
        groundY: padY, speed: 1.25, offset: 0.0 },
      { name: 'gate patrol', groupName: 'RefineryGuard', points: gateLoop,
        groundY: padY, speed: 1.1, offset: 0.5 },
      { name: 'processing patrol', groupName: 'RefineryGuard', points: processLoop,
        groundY: padY, speed: 1.3, offset: 0.15 },
      { name: 'processing patrol', groupName: 'RefineryGuard', points: processLoop,
        groundY: padY, speed: 1.15, offset: 0.62 }
    ];
  }

  // Wehrmacht platoon guarding the downloaded aerodrome south of Neon City
  // Island: two fixed sentries plus perimeter and flightline patrols. All
  // posts stand on the raised apron pavement; routes stay clear of the parked
  // aircraft and the baked jets.
  function buildAerodromeGuardRoutes() {
    const a = CC.World && CC.World.aerodrome;
    if (!a) return [];
    const apronY = (typeof a.apronY === 'number') ? a.apronY
      : ((typeof a.y === 'number') ? a.y + 0.36 : 2.96);
    const rigKey = SOLDIER_RIG_KEYS.wehrmacht;
    function faceTo(from, to) {
      return Math.atan2(to.x - from.x, to.z - from.z);
    }
    const westSentry = { x: -35.5, z: -1682.6 };
    const eastSentry = { x: 89.2, z: -1682.6 };
    const perimeter = [
      { x: -38.2, z: -1703.6 },
      { x: 91.0, z: -1703.6 },
      { x: 91.0, z: -1681.2 },
      { x: -38.2, z: -1681.2 }
    ];
    const flightline = [
      { x: -32.0, z: -1684.8 },
      { x: 55.0, z: -1684.8 },
      { x: 55.0, z: -1683.4 },
      { x: -32.0, z: -1683.4 }
    ];
    const base = {
      groupName: 'AerodromeGuard', rigKey: rigKey, weapon: 'kar98k',
      height: 1.9, groundY: apronY
    };
    return [
      Object.assign({ name: 'west approach sentry', fixed: true,
        points: [westSentry], heading: faceTo(westSentry, { x: 4, z: -1694.2 }),
        speed: 0 }, base),
      Object.assign({ name: 'east flightline sentry', fixed: true,
        points: [eastSentry], heading: faceTo(eastSentry, { x: 66, z: -1694.2 }),
        speed: 0 }, base),
      Object.assign({ name: 'apron perimeter patrol', points: perimeter,
        speed: 1.15, offset: 0.0 }, base),
      Object.assign({ name: 'apron perimeter patrol', points: perimeter,
        speed: 1.05, offset: 0.5 }, base),
      Object.assign({ name: 'flightline patrol', points: flightline,
        speed: 1.25, offset: 0.1 }, base),
      Object.assign({ name: 'flightline patrol', points: flightline,
        speed: 1.1, offset: 0.58 }, base)
    ];
  }

  // Wehrmacht security for the eastern air-defense compound. The two gate
  // sentries watch the vehicle entrance while four patrol loops stay clear of
  // the control building, radar, V2 TEL and south-west BM-27 parking bay.
  function buildAirDefenseGuardRoutes() {
    const zones = CC.ImageMap && CC.ImageMap.zones;
    const q = zones && zones.airDefense;
    if (!q) return [];
    function L(pts) {
      return pts.map(function (p) { return { x: q.x + p[0], z: q.z + p[1] }; });
    }
    const base = {
      groupName: 'AirDefenseGuard', rigKey: SOLDIER_RIG_KEYS.wehrmacht,
      weapon: 'kar98k', height: 1.9
    };
    return [
      Object.assign({ name: 'west gate sentry', fixed: true,
        points: L([[-6, 19]]), heading: 0, speed: 0 }, base),
      Object.assign({ name: 'east gate sentry', fixed: true,
        points: L([[6, 19]]), heading: 0, speed: 0 }, base),
      Object.assign({ name: 'vehicle gate patrol',
        points: L([[-5, 19], [5, 19], [5, 11], [-5, 11]]),
        speed: 1.2, offset: 0.3 }, base),
      Object.assign({ name: 'control building patrol',
        points: L([[-23, -18], [-7, -18], [-7, -3], [-23, -3]]),
        speed: 1.1, offset: 0.1 }, base),
      Object.assign({ name: 'radar perimeter patrol',
        points: L([[5, -18], [21, -18], [21, -2], [5, -2]]),
        speed: 1.15, offset: 0.55 }, base),
      Object.assign({ name: 'central service lane patrol',
        points: L([[-4, -18], [-4, 4], [4, 4], [4, -18]]),
        speed: 1.25, offset: 0.35 }, base)
    ];
  }

  class AirportGuard {
    constructor(scene, route, index) {
      const o = route || {};
      this.index = index || 0;
      this.role = 'guard';
      this.routeName = o.name || 'guard';
      this.group = new THREE.Group();
      this.group.name = (o.groupName || 'AirportGuard') + this.index;
      this.footOffset = 0;
      this.legL = this.legR = this.armL = this.armR = null;
      this.fallbackGroup = null;
      this.rig = null;
      this.rigClip = '';
      this.rigPending = false;
      this.staged = false;
      this.aimRifle = null;
      this.slungRifle = null;
      this.rigKey = o.rigKey || SOLDIER_RIG_KEYS.wehrmacht;
      this.rigHeight = o.height || 1.75;
      this.rigScale = 1;
      this.weapon = o.weapon || (this.rigKey === SOLDIER_RIG_KEYS.rus ? 'ak' : 'kar98k');
      this.groundY = (typeof o.groundY === 'number') ? o.groundY : null;
      this.fixed = !!o.fixed || !o.points || o.points.length < 2;
      this.useRig = soldierRigAvailable(this.rigKey);
      this.useWehrmacht = this.useRig;
      this.onSoldierRigReady = function () {
        addSlungRifle(this, this.weapon, this.rigHeight);
        addAimRifle(this, this.weapon);
        this.syncGuardRifles(false);
      }.bind(this);
      this.onSoldierRigFailed = function () {
        this.buildFallback();
      }.bind(this);
      if (this.useRig) {
        loadSoldierRig(this, this.rigKey, { height: this.rigHeight, scale: this.rigScale });
      } else {
        this.buildFallback();
      }
      this.s = 0;
      this.speed = o.speed || 1.4;
      this.walkPhase = this.index * 1.3;
      this.aimTimer = 0;
      this.fireCooldown = 0.6 + this.index * 0.25;
      this._smp = { x: 0, z: 0, dx: 0, dz: 1 };
      if (this.fixed) {
        const p = (o.points && o.points[0]) || { x: o.x || 0, z: o.z || 0 };
        this.path = null;
        this.total = 0;
        this.x = p.x; this.z = p.z;
        this.heading = (typeof o.heading === 'number') ? o.heading : 0;
        this.baseHeading = this.heading;
      } else {
        this.path = makeGuardLoop(o.points || [], o.reverse);
        this.total = this.path.total || 0;
        this.s = (o.offset || 0) * this.total;
        const p0 = sampleMarchPath(this.path, this.s, this._smp);
        this.x = p0.x; this.z = p0.z;
        this.heading = Math.atan2(p0.dx, p0.dz);
        this.baseHeading = this.heading;
      }
      this.y = 0;
      const g0 = this.groundAt(this.x, this.z);
      this.y = g0;
      scene.add(this.group);
      this.update(0, null);
    }

    groundAt(x, z) {
      if (this.groundY != null) return this.groundY;
      return CC.getSurfaceHeight
        ? CC.getSurfaceHeight(x, z, { mode: 'pedestrian' })
        : (CC.meshAwareGround ? CC.meshAwareGround(x, z, CC.heightAt(x, z)) : (CC.heightAt ? CC.heightAt(x, z) : 0));
    }

    // Box-template fallback used only if the baked Wehrmacht rig is unavailable.
    buildFallback() {
      if (this.fallbackGroup) return;
      const a = soldierAssets();
      const fg = a.template.group.clone(true);
      this.footOffset = a.footOffset || 0;
      this.legL = fg.getObjectByName('soldierLegL');
      this.legR = fg.getObjectByName('soldierLegR');
      this.armL = fg.getObjectByName('soldierArmL');
      this.armR = fg.getObjectByName('soldierArmR');
      // Rifle held across the chest at port arms.
      this.rifle = rigRifleMesh(this.weapon);
      this.rifle.position.set(0.12, 1.38, 0.36);
      this.rifle.rotation.set(-0.18, 0.32, 0.95);
      fg.add(this.rifle);
      // Pale MP armband so guards read as armed security from a distance.
      const armband = box(0.1, 0.2, 0.34, mat(0xe7e1c8), -0.35, 1.43, 0.0);
      fg.add(armband);
      fg.traverse(function (m) {
        m.userData = m.userData || {};
        m.userData.dynamic = true;
      });
      this.fallbackGroup = fg;
      this.group.add(fg);
    }

    syncGuardRifles(aiming) {
      if (this.slungRifle) this.slungRifle.visible = !aiming;
      if (this.aimRifle) this.aimRifle.visible = !!aiming;
    }

    // Cutscene staging freezes the patrol and holds a standing Idle pose.
    setStaged(on) {
      this.staged = !!on;
      if (!this.staged) return;
      if (this.rig) {
        setRigClip(this, 'Idle');
        this.syncGuardRifles(false);
      }
    }

    update(dt, player) {
      const sys = CC.NPCSystem;
      this.aimTimer = Math.max(0, this.aimTimer - dt);
      if (this.staged) {
        if (this.rig) {
          setRigClip(this, 'Idle');
          this.rig.update(dt);
        }
        return;
      }
      let aiming = false;
      let aimHeading = this.heading;
      if (player && player.pos && sys && sys.wanted) {
        const pdx = player.pos.x - this.x;
        const pdz = player.pos.z - this.z;
        const pdist = Math.hypot(pdx, pdz);
        if (pdist < 68) {
          if (sys.policeSeen) sys.policeSeen();
          if (pdist < 58 && sys.policeFire) {
            aiming = true;
            this.aimTimer = 0.35;
            aimHeading = Math.atan2(pdx, pdz);
            this.heading = aimHeading;
            this.fireCooldown -= dt;
            if (this.fireCooldown <= 0) {
              this.fireCooldown = 1.1 + Math.random() * 1.0;
              sys.policeFire(this.x, this.y + 1.45, this.z,
                player.pos.x, player.pos.y + 0.9, player.pos.z,
                U.clamp(0.32 - pdist / 220, 0.08, 0.32));
            }
          }
        }
      }
      if (!aiming) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
      let moving = false;
      let x = this.x, z = this.z, heading = this.heading;
      if (this.fixed) {
        heading = aiming ? aimHeading
          : U.angleLerp(this.heading, this.baseHeading, dt > 0 ? 1 - Math.exp(-6 * dt) : 1);
      } else if (!aiming && this.total > 0.01) {
        this.s += this.speed * dt;
        while (this.s >= this.total) this.s -= this.total;
        const p = sampleMarchPath(this.path, this.s, this._smp);
        x = p.x; z = p.z;
        const want = Math.atan2(p.dx, p.dz);
        heading = U.angleLerp(this.heading, want, dt > 0 ? 1 - Math.exp(-8 * dt) : 1);
        if (dt > 0) moving = true;
      }
      const movedPos = Math.abs(x - this.x) + Math.abs(z - this.z) > 1e-4;
      if (CC.resolveObstacleSlide && isFinite(this.x) && isFinite(this.z) &&
          (movedPos || !this._resolvedOnce)) {
        this._resolvedOnce = true;
        const p = { x: x, y: this.y || (CC.heightAt ? CC.heightAt(x, z) : 0), z: z };
        CC.resolveObstacleSlide(p, this.x, this.z, 0.56,
          { allowWoods: false, padding: 0.1 });
        x = p.x; z = p.z;
      }
      this.x = x; this.z = z; this.heading = heading;
      let ground;
      if (!movedPos && this._groundCacheX === x && this._groundCacheZ === z && this._groundCached) {
        ground = this.y;
      } else {
        ground = this.groundAt(x, z);
        this._groundCacheX = x; this._groundCacheZ = z; this._groundCached = true;
      }
      this.y = ground;
      const bob = moving && !this.rig ? Math.abs(Math.sin(this.walkPhase)) * 0.035 : 0;
      this.group.position.set(x, ground + this.footOffset + bob, z);
      this.group.rotation.y = heading;
      if (this.rig) {
        this.syncGuardRifles(aiming);
        setRigClip(this, aiming ? 'Aim' : (moving ? 'Walk' : 'Idle'));
        this.rig.update(dt);
      } else {
        const swing = moving ? Math.sin(this.walkPhase) * 0.42 : 0;
        if (this.legL) this.legL.rotation.x = swing;
        if (this.legR) this.legR.rotation.x = -swing;
        if (this.armL) this.armL.rotation.x = -0.72 + swing * 0.06;
        if (this.armR) this.armR.rotation.x = -0.95 - swing * 0.06;
        if (this.rifle) {
          this.rifle.rotation.x = aiming ? -0.32 : -0.18;
          this.rifle.position.x = aiming ? -0.06 : 0.12;
        }
      }
      if (moving) this.walkPhase += dt * 7.2;
    }
  }

  // Low, random Shahed-style delta drones. Most of the time they simply cross
  // the map; when the timer runs out one picks a building, landmark or car and
  // dives into it. The resulting blast uses the shared world explosion/fire.
  function droneFlightPoint() {
    const W = C.ASSET_WORLD;
    for (let i = 0; i < 80; i++) {
      const x = U.randRange(rng, W.minX + 45, W.maxX - 45);
      const z = U.randRange(rng, W.minZ + 45, W.maxZ - 45);
      if (!CC.coast.isWater(x, z) && CC.coast.distanceToWater(x, z) > 8) return { x: x, z: z };
    }
    return { x: 0, z: 0 };
  }

  // Shaheds are launched from the harbor water, then fly inland toward the
  // town. Keeping a dedicated launch function makes the threat readable from
  // the airport: the FPV pilot knows where to look for them.
  function harborLaunchPoint() {
    const marina = CC.marinaSpawn;
    const candidates = [
      { x: -374, z: -252 },
      { x: -384, z: -268 },
      { x: -366, z: -232 },
      marina ? { x: marina.x - 26, z: marina.z - 18 } : null
    ];
    for (const p of candidates) {
      if (p && CC.coast.isWater(p.x, p.z)) return p;
    }
    const z = U.randRange(rng, -290, -210);
    const x = CC.coast.westLine ? CC.coast.westLine(z) - 18 : -380;
    return { x: x, z: z };
  }

  function pickDroneTarget() {
    const cars = [], structures = [];
    const player = NPCSystem.currentPlayer;
    function tryCar(v, label) {
      if (!v || v.disabled || !v.group || !v.group.visible) return;
      const p = v.group.position || v.pos;
      if (!p || !isFinite(p.x) || !isFinite(p.z)) return;
      if (player && U.distance2D(p.x, p.z, player.pos.x, player.pos.z) < 45) return;
      cars.push({ x: p.x, y: p.y + 1.3, z: p.z, kind: 'car', label: label, vehicle: v });
    }
    NPCSystem.traffic.forEach(function (v) { tryCar(v, 'car'); });
    NPCSystem.parkedCars.forEach(function (v) { tryCar(v, 'parked car'); });
    NPCSystem.policeCars.forEach(function (v) { tryCar(v, 'police car'); });

    (CC.World.obstacles || []).forEach(function (o) {
      if (o.type !== 'home' && o.type !== 'landmark') return;
      if (CC.coast.isWater(o.x, o.z)) return;
      structures.push({
        x: o.x, z: o.z, y: CC.heightAt(o.x, o.z) + (o.type === 'home' ? 4.5 : 8),
        kind: o.type, label: o.type
      });
    });
    (CC.World.imageLandmarks || []).forEach(function (l) {
      if (!isFinite(l.x) || !isFinite(l.z) || CC.coast.isWater(l.x, l.z)) return;
      structures.push({
        x: l.x, z: l.z, y: CC.heightAt(l.x, l.z) + 8,
        kind: 'landmark', label: l.name || 'landmark'
      });
    });
    const list = cars.length && (rng() < 0.38 || !structures.length) ? cars : structures;
    return list.length ? U.pick(rng, list) : null;
  }

  function disableNpcVehicle(v) {
    if (!v || v.disabled) return false;
    v.disabled = true;
    if (v.group) v.group.visible = false;
    return true;
  }

  // SHAHED-136 LAUNCH SYSTEM — Neon City Island
  // Drones launch conventionally from the runway, circle the island until
  // three are airborne, then fly in formation to the main map for missions.
  // Commercial marine traffic (ships, tankers) are legitimate targets.

  // Formation manager coordinates the 3-drone squadron
  const shahedFormation = {
    drones: [],           // drones in this formation cycle
    state: 'idle',        // 'idle' | 'launching' | 'circling' | 'forming' | 'transit' | 'mission'
    circleCenter: null,   // island center for circling
    circleRadius: 180,    // circling radius around island
    circleAlt: 160,       // circling altitude (well above data centers ~110m tall)
    formationPos: [],     // relative positions in formation
    leader: null,         // lead drone
    launchTimer: 0,
    launchInterval: 5,    // seconds between launches
    nextLaunchIndex: 0,
    transitTarget: null,  // destination on main map
    
    reset() {
      this.drones = [];
      this.state = 'idle';
      this.circleCenter = (CC.PortalIsland && CC.PortalIsland.ISLAND) || { x: 73, z: -1856 };
      this.formationPos = [
        { x: 0, z: 0 },      // leader
        { x: -18, z: -12 },  // left wing
        { x: 18, z: -12 }    // right wing
      ];
      this.leader = null;
      this.launchTimer = 0;
      this.nextLaunchIndex = 0;
      this.transitTarget = null;
    },
    
    register(drone) {
      if (this.drones.indexOf(drone) >= 0) return;
      this.drones.push(drone);
      if (this.drones.length === 1) {
        this.state = 'launching';
        // First aircraft rolls from the runway threshold on the next tick;
        // the rest follow at launchInterval spacing.
        this.launchTimer = this.launchInterval;
        this.nextLaunchIndex = 0;
      }
    },
    
    unregister(drone) {
      const idx = this.drones.indexOf(drone);
      if (idx >= 0) this.drones.splice(idx, 1);
      if (this.leader === drone) {
        this.leader = this.drones[0] || null;
        if (this.leader) this.leader.inFormation = false;
      }
      if (!this.drones.length && this.state !== 'idle') this.state = 'idle';
    },
    
    allAirborne() {
      return this.drones.length > 0 && this.drones.every(d => d.state === 'circling');
    },
    
    beginFormation() {
      this.state = 'forming';
      // Sort by launch order to assign formation positions
      this.drones.sort((a, b) => a.launchOrder - b.launchOrder);
      this.leader = this.drones[0];
      this.drones.forEach((d, i) => {
        d.formationIndex = i;
        d.formationOffset = this.formationPos[i];
        d.inFormation = false;
        d.state = 'forming';
      });
    },
    
    beginTransit() {
      this.state = 'transit';
      // Pick a target on the main map (coastal area)
      this.transitTarget = this.pickTransitTarget();
      this.drones.forEach(d => {
        d.state = 'transit';
        d.transitTarget = this.transitTarget;
      });
    },
    
    pickTransitTarget() {
      // Target the coastal town area - prefer commercial shipping lanes
      const W = C.ASSET_WORLD || C.WORLD;
      const island = this.circleCenter || { x: 73, z: -1856 };
      const candidates = [];
      const farFromIsland = (x, z) => U.distance2D(x, z, island.x, island.z) > 700;

      // Add commercial watercraft as priority targets
      if (CC.NPCSystem && CC.NPCSystem.watercraft) {
        CC.NPCSystem.watercraft.forEach(w => {
          if (!w.disabled && w.group && w.group.visible &&
              (w.kind === 'ship' || w.kind === 'tanker') &&
              farFromIsland(w.pos.x, w.pos.z)) {
            candidates.push({ x: w.pos.x, z: w.pos.z, type: 'commercial', vehicle: w });
          }
        });
      }

      // Add land targets as fallback
      if (candidates.length === 0) {
        for (let i = 0; i < 60; i++) {
          const x = U.randRange(rng, W.minX + 100, W.maxX - 100);
          const z = U.randRange(rng, W.minZ + 100, W.maxZ - 100);
          if (!CC.coast.isWater(x, z) && farFromIsland(x, z)) {
            candidates.push({ x, z, type: 'land' });
          }
        }
      }

      return candidates.length ? U.pick(rng, candidates) : { x: 0, z: 0, type: 'land' };
    },
    
    update(dt) {
      if (this.state === 'idle') return;
      
      if (this.state === 'launching') {
        if (!this.drones.length) { this.state = 'idle'; return; }
        this.launchTimer += dt;
        if (this.launchTimer >= this.launchInterval) {
          // Launch the next queued aircraft rather than indexing the roster,
          // so a drone lost on the ground cannot desynchronise the sequence.
          const next = this.drones.find(d => d && d.state === 'queue');
          if (next) {
            next.beginRunwayTakeoff();
            this.launchTimer = 0;
          }
        }
        if (this.allAirborne()) {
          this.beginFormation();
        }
      }
      
      if (this.state === 'forming') {
        // Check if formation is tight enough
        const formed = this.drones.every(d => d.inFormation);
        if (formed) {
          this.beginTransit();
        }
      }
      
      if (this.state === 'transit') {
        // Check if reached main map area (far enough from island) or is over
        // its transit target; without the target check a target near the
        // island could leave the squadron orbiting it forever.
        const island = this.circleCenter;
        const allArrived = this.drones.every(d => {
          if (U.distance2D(d.pos.x, d.pos.z, island.x, island.z) > 600) return true;
          const t = d.transitTarget;
          return !!(t && U.distance2D(d.pos.x, d.pos.z, t.x, t.z) < 80);
        });
        if (allArrived) {
          this.state = 'mission';
          this.drones.forEach(d => {
            d.state = 'mission';
            d.beginMission();
          });
        }
      }
    }
  };

  // Runway definition for conventional takeoff
  function shahedRunway() {
    const A = (CC.PortalIsland && CC.PortalIsland.AIRSTRIP) ||
      { x0: 75, z0: -1861, x1: -64, z1: -1856, width: 16, rise: 5, lowY: 76.15 };
    // Runway runs from x1,z1 (high end, ring road) to x0,z0 (low end, portal)
    // Drones start at high end, accelerate down runway, lift off at low end
    return {
      startX: A.x1, startZ: A.z1,   // high end (ring road)
      endX: A.x0, endZ: A.z0,       // low end (near portal)
      width: A.width,
      length: Math.hypot(A.x0 - A.x1, A.z0 - A.z1),
      heading: Math.atan2(A.x0 - A.x1, A.z0 - A.z1),
      lowY: A.lowY
    };
  }

  function shahedLaunchPad() {
    // Holding area near SHAHED_ORIGIN on the island
    const origin = (CC.PortalIsland && CC.PortalIsland.SHAHED_ORIGIN) || { x: 153, z: -1901 };
    return { x: origin.x, z: origin.z };
  }

  // Drones roll along the raised airstrip deck, which sits above the ring road
  // underpass; CC.heightAt is the ground-level island surface, so query the
  // deck explicitly for takeoff.
  function shahedDeckY(x, z) {
    const P = CC.PortalIsland;
    if (P && typeof P.airstripTopAt === 'function') {
      const y = P.airstripTopAt(x, z);
      if (y != null) return y;
    }
    return CC.heightAt ? CC.heightAt(x, z) : 76.15;
  }

  class ShahedDrone {
    constructor(scene, index) {
      this.index = index;
      this.group = new THREE.Group();
      const body = mat(0x3f484a), trim = mat(0x242b2d);
      const wingGeo = new THREE.BufferGeometry();
      wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([
        -3.4, 0, -2.5, 3.4, 0, -2.5, 0, 0, 3.6
      ], 3));
      wingGeo.setIndex([0, 1, 2]);
      wingGeo.computeVertexNormals();
      const wing = new THREE.Mesh(wingGeo, new THREE.MeshLambertMaterial({
        color: 0x70797a, side: THREE.DoubleSide, flatShading: true
      }));
      wing.castShadow = true;
      this.group.add(wing);
      this.group.add(box(0.62, 0.38, 4.8, body, 0, 0.08, 0.15));
      this.group.add(box(0.28, 0.16, 2.2, mat(0x9a8f72), 0, 0.3, 0.55));
      const engine = cylinder(0.36, 0.42, 1.2, 8, trim, 0, 0.02, -2.35);
      engine.rotation.x = Math.PI / 2;
      this.group.add(engine);
      if (!ShahedDrone.flagTex) {
        const fc = document.createElement('canvas');
        fc.width = 96; fc.height = 64;
        const fx = fc.getContext('2d');
        fx.fillStyle = '#ffffff'; fx.fillRect(0, 0, 96, 22);
        fx.fillStyle = '#0039a6'; fx.fillRect(0, 21, 96, 22);
        fx.fillStyle = '#d52b1e'; fx.fillRect(0, 43, 96, 21);
        ShahedDrone.flagTex = new THREE.CanvasTexture(fc);
        ShahedDrone.flagTex.colorSpace = THREE.SRGBColorSpace;
      }
      const flagMat = new THREE.MeshBasicMaterial({ map: ShahedDrone.flagTex, side: THREE.DoubleSide });
      const wingFlagGeo = new THREE.PlaneGeometry(1.25, 0.82);
      wingFlagGeo.rotateX(-Math.PI / 2);
      wingFlagGeo.translate(0.625, 0, 0);
      [-1, 1].forEach(function (s) {
        const fin = box(0.1, 0.85, 1.1, body, s * 1.15, 0.42, -1.95);
        fin.rotation.z = s * 0.16;
        this.group.add(fin);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5),
          new THREE.MeshBasicMaterial({ color: s < 0 ? 0xe64b43 : 0x66dd88 }));
        lamp.position.set(s * 3.0, 0.08, -1.9);
        this.group.add(lamp);
        const flag = new THREE.Mesh(wingFlagGeo, flagMat);
        // Wing-flag markings stream backward along the drone's +Z flight axis.
        flag.position.set(s * 1.6, 0.03, 0.75);
        flag.rotation.y = Math.PI / 2;
        this.group.add(flag);
      }, this);
      this.prop = new THREE.Group();
      this.prop.add(box(0.1, 2.1, 0.08, trim, 0, 0, 0));
      this.prop.add(box(2.1, 0.1, 0.08, trim, 0, 0, 0));
      this.prop.position.z = -3.0;
      this.group.add(this.prop);
      this.group.scale.setScalar(1.2);
      scene.add(this.group);
      this.reset(true);
    }

    reset(initial) {
      this.target = null;
      this.crashTimer = 0;
      this.respawnTimer = 0;
      this.cruiseAlt = U.randRange(rng, 60, 90);   // higher cruise altitude
      this.speed = U.randRange(rng, 28, 38);       // faster cruise speed
      this.takeoffSpeed = 0;
      this.maxTakeoffSpeed = U.randRange(rng, 32, 40);
      this.liftOffSpeed = 22;
      this.group.visible = true;
      
      // Start at launch pad near SHAHED_ORIGIN
      const pad = shahedLaunchPad();
      const baseY = CC.heightAt ? CC.heightAt(pad.x, pad.z) : 76;
      this.pos = new THREE.Vector3(pad.x, baseY + 1.5, pad.z);
      this.heading = Math.atan2(73 - pad.x, -1856 - pad.z); // face toward island center/runway
      this.waypoint = null;
      this.state = 'queue';
      if (initial) this.launchOrder = -1;
      this.formationIndex = -1;
      this.formationOffset = { x: 0, z: 0 };
      this.inFormation = false;
      this.circleAngle = 0;
      this.climboutPhase = undefined;
      this.climboutAlt = 0;
      this.targetCruiseAlt = 0;
      this.takeoffHeading = 0;
      this.takeoffDistance = 0;
      this.transitTarget = null;
      this.missionTarget = null;
      this.group.visible = true;
      this.sync(0, 0);
      
      // Only a freshly constructed squadron drone joins the launch cycle.
      // reset(false) is used by direct-flight callers (e.g. portal swarm).
      if (initial && shahedFormation) shahedFormation.register(this);
    }

    beginDive() {
      const target = this.pickMissionTarget();
      if (!target) { this.crashTimer = U.randRange(rng, 12, 24); return; }
      this.target = target;
      this.state = 'dive';
    }

    pickMissionTarget() {
      // Priority: commercial marine traffic (ships, tankers), then land targets
      const candidates = [];
      
      // Commercial watercraft are legitimate targets
      if (CC.NPCSystem && CC.NPCSystem.watercraft) {
        CC.NPCSystem.watercraft.forEach(w => {
          if (!w.disabled && w.group && w.group.visible && (w.kind === 'ship' || w.kind === 'tanker')) {
            candidates.push({
              x: w.pos.x, z: w.pos.z, y: w.pos.y + 3,
              kind: w.kind, label: w.kind === 'ship' ? 'container ship' : 'fuel tanker',
              vehicle: w, priority: 10
            });
          }
        });
      }
      
      // Warships are military targets (also valid but lower priority)
      if (CC.NPCSystem && CC.NPCSystem.watercraft) {
        CC.NPCSystem.watercraft.forEach(w => {
          if (!w.disabled && w.group && w.group.visible && w.kind === 'warship') {
            candidates.push({
              x: w.pos.x, z: w.pos.z, y: w.pos.y + 3,
              kind: 'warship', label: 'warship',
              vehicle: w, priority: 5
            });
          }
        });
      }
      
      // Land targets (buildings, vehicles)
      const landTargets = this.pickLandTargets();
      candidates.push(...landTargets);
      
      if (!candidates.length) return null;
      
      // Sort by priority, add some randomness
      candidates.sort((a, b) => (b.priority || 0) - (a.priority || 0) || (rng() - 0.5));
      return candidates[0];
    }
    
    pickLandTargets() {
      const targets = [];
      const player = NPCSystem.currentPlayer;
      
      // Vehicles
      [...NPCSystem.traffic, ...NPCSystem.parkedCars, ...NPCSystem.policeCars].forEach(v => {
        if (!v || v.disabled || !v.group || !v.group.visible) return;
        const p = v.group.position || v.pos;
        if (!p || !isFinite(p.x) || !isFinite(p.z)) return;
        if (player && U.distance2D(p.x, p.z, player.pos.x, player.pos.z) < 45) return;
        targets.push({
          x: p.x, y: p.y + 1.3, z: p.z,
          kind: 'car', label: 'vehicle', vehicle: v, priority: 3
        });
      });
      
      // Structures
      (CC.World.obstacles || []).forEach(o => {
        if (o.type !== 'home' && o.type !== 'landmark') return;
        if (CC.coast.isWater(o.x, o.z)) return;
        targets.push({
          x: o.x, z: o.z, y: CC.heightAt(o.x, o.z) + (o.type === 'home' ? 4.5 : 8),
          kind: o.type, label: o.type, priority: 2
        });
      });
      
      (CC.World.imageLandmarks || []).forEach(l => {
        if (!isFinite(l.x) || !isFinite(l.z) || CC.coast.isWater(l.x, l.z)) return;
        targets.push({
          x: l.x, z: l.z, y: CC.heightAt(l.x, l.z) + 8,
          kind: 'landmark', label: l.name || 'landmark', priority: 2
        });
      });
      
      return targets;
    }

    crash() {
      const t = this.target || { x: this.pos.x, z: this.pos.z, y: this.pos.y };
      if (t.vehicle) disableNpcVehicle(t.vehicle);
      CC.World.createExplosion(t.x, t.z, {
        scale: 2.6, y: Math.max(t.y || 0, CC.heightAt(t.x, t.z) + 1.5), duration: 30
      });
      NPCSystem.droneCrashes++;
      if (CC.Game && CC.Game.showMessage) {
        const label = t.label || (t.kind === 'ship' ? 'container ship' : t.kind === 'tanker' ? 'fuel tanker' : 'target');
        CC.Game.showMessage('SHARED IMPACT — ' + label.toUpperCase() + ' DESTROYED', 3.0);
      }
      this.state = 'crashed';
      this.respawnTimer = U.randRange(rng, 10, 22);
      this.group.visible = false;
      if (shahedFormation) shahedFormation.unregister(this);
    }

    shootDown(opts) {
      if (this.state === 'crashed') return false;
      const o = opts || {};
      if (!o.silentExplosion) {
        CC.World.createExplosion(this.pos.x, this.pos.z, {
          scale: o.scale || 1.35, y: this.pos.y, duration: o.duration || 8
        });
      }
      NPCSystem.dronesShotDown++;
      this.state = 'crashed';
      this.target = null;
      this.respawnTimer = U.randRange(rng, 14, 28);
      this.group.visible = false;
      if (o.message && CC.Game && CC.Game.fpvMessage) {
        CC.Game.fpvMessage(o.message, 3);
      } else if (!o.silentMessage && CC.Game && CC.Game.showMessage) {
        CC.Game.showMessage('Air defense intercepted a Shahed-136', 2.4);
      }
      if (shahedFormation) shahedFormation.unregister(this);
      return true;
    }

    // Wait at launch pad until formation manager signals takeoff
    updateQueue(dt) {
      const pad = shahedLaunchPad();
      const k = Math.min(1, dt * 1.5);
      this.pos.x += (pad.x - this.pos.x) * k;
      this.pos.z += (pad.z - this.pos.z) * k;
      const groundY = (CC.heightAt ? CC.heightAt(this.pos.x, this.pos.z) : 0) + 1.5;
      this.pos.y += (groundY - this.pos.y) * Math.min(1, dt * 3);
      // Face the runway
      const runway = shahedRunway();
      this.heading = Math.atan2(runway.endX - this.pos.x, runway.endZ - this.pos.z);
      this.sync(dt, 0);
    }

    // Conventional takeoff: accelerate down runway, rotate, lift off
    beginRunwayTakeoff() {
      this.state = 'takeoff_runway';
      this.group.visible = true;
      this.takeoffSpeed = 0;
      this.takeoffDistance = 0;
      this.climboutPhase = undefined;
      this.inFormation = false;
      const runway = shahedRunway();
      this.takeoffHeading = runway.heading;
      this.takeoffStartX = runway.startX;
      this.takeoffStartZ = runway.startZ;
      // Position at runway threshold on top of the raised deck.
      this.pos.set(runway.startX, shahedDeckY(runway.startX, runway.startZ) + 1.5, runway.startZ);
      this.heading = runway.heading;
      this.sync(0, 0);
    }

    updateTakeoffRunway(dt) {
      const runway = shahedRunway();
      const accel = 8; // m/s^2
      this.takeoffSpeed = Math.min(this.maxTakeoffSpeed, this.takeoffSpeed + accel * dt);
      this.takeoffDistance += this.takeoffSpeed * dt;
      
      const progress = this.takeoffDistance / runway.length;
      
      if (progress >= 1) {
        // Lift off at runway end
        const runwayEnd = shahedRunway();
        this.pos.x = runwayEnd.endX;
        this.pos.z = runwayEnd.endZ;
        this.pos.y = shahedDeckY(runwayEnd.endX, runwayEnd.endZ) + 1.5;
        this.state = 'climbout';
        this.climboutPhase = 'flyout';
        this.climboutAlt = this.pos.y;
        this.targetCruiseAlt = shahedFormation.circleAlt;
        this.sync(dt, 0);
        return;
      }
      
      // Roll down runway on the raised deck
      this.pos.x = runway.startX + Math.sin(runway.heading) * this.takeoffDistance;
      this.pos.z = runway.startZ + Math.cos(runway.heading) * this.takeoffDistance;
      this.pos.y = shahedDeckY(this.pos.x, this.pos.z) + 1.5;
      this.heading = runway.heading;
      this.sync(dt, 0);
    }

    updateClimbout(dt) {
      const climbRate = 6; // m/s
      this.climboutAlt += climbRate * dt;
      this.pos.y = this.climboutAlt;
      
      const island = shahedFormation.circleCenter;
      const islandEdgeX = island.x + 160; // Island radius ~150 + 10m margin
      
      // Phase 1: Fly STRAIGHT on runway heading until well past island's eastern edge
      // Phase 2: Turn toward circle entry point
      // Phase 3: Enter circling when past edge AND at altitude
      if (!this.climboutPhase) this.climboutPhase = 'flyout';
      
      if (this.climboutPhase === 'flyout') {
        // Hold runway heading, fly straight out past island
        this.heading = this.takeoffHeading;
        
        const speed = this.takeoffSpeed * 0.9;
        this.pos.x += Math.sin(this.heading) * speed * dt;
        this.pos.z += Math.cos(this.heading) * speed * dt;
        
        // Switch to turn phase once past island eastern edge
        if (this.pos.x > islandEdgeX) {
          this.climboutPhase = 'turn';
        }
      } else if (this.climboutPhase === 'turn') {
        // Phase 2: Turn toward circle entry point (island center)
        const toCenter = Math.atan2(island.x - this.pos.x, island.z - this.pos.z);
        let diff = toCenter - this.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.heading += U.clamp(diff, -dt * 0.4, dt * 0.4);
        
        const speed = this.takeoffSpeed * 0.9;
        this.pos.x += Math.sin(this.heading) * speed * dt;
        this.pos.z += Math.cos(this.heading) * speed * dt;
        
        // Switch to circling when aligned toward center AND at altitude
        const aligned = Math.abs(diff) < 0.3; // ~17 degrees
        if (aligned && this.pos.y >= this.targetCruiseAlt - 5) {
          this.climboutPhase = 'circling';
        }
      } else if (this.climboutPhase === 'circling') {
        // Phase 3: Enter circling pattern
        this.state = 'circling';
        this.circleAngle = Math.atan2(this.pos.x - island.x, this.pos.z - island.z);
        this.cruiseAlt = shahedFormation.circleAlt;
        this.speed = U.randRange(rng, 22, 28);
        delete this.climboutPhase;
      }
      
      this.sync(dt, 0);
    }

    updateCircling(dt) {
      const island = shahedFormation.circleCenter;
      const radius = shahedFormation.circleRadius;
      const angularSpeed = this.speed / radius; // rad/s
      
      this.circleAngle += angularSpeed * dt;
      const tx = island.x + Math.sin(this.circleAngle) * radius;
      const tz = island.z + Math.cos(this.circleAngle) * radius;
      
      const desired = Math.atan2(tx - this.pos.x, tz - this.pos.z);
      let diff = desired - this.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.heading += U.clamp(diff, -dt * 0.8, dt * 0.8);
      
      this.pos.x += Math.sin(this.heading) * this.speed * dt;
      this.pos.z += Math.cos(this.heading) * this.speed * dt;
      
      // Maintain altitude
      const ground = CC.heightAt(this.pos.x, this.pos.z);
      this.pos.y += (this.cruiseAlt - this.pos.y) * (1 - Math.exp(-dt * 1.5));
      
      this.sync(dt, diff);
    }

    updateForming(dt) {
      if (!shahedFormation.leader) return;
      const leader = shahedFormation.leader;
      if (this === leader) {
        // Lead holds a steady heading, speed and altitude so the wingmen have
        // a stable slot to rejoin.
        this.pos.x += Math.sin(this.heading) * this.speed * dt;
        this.pos.z += Math.cos(this.heading) * this.speed * dt;
        this.pos.y += (shahedFormation.circleAlt - this.pos.y) * (1 - Math.exp(-dt * 2));
        this.inFormation = true;
        this.sync(dt, 0);
        return;
      }

      // Rotate the formation offset into the leader's local frame so the V
      // stays oriented with the lead aircraft, then command a velocity that
      // equals the leader's velocity plus a correction toward the slot. This
      // guarantees the wingmen close the gap and settle on station instead of
      // matching the leader's speed just short of it forever.
      const off = this.formationOffset || { x: 0, z: 0 };
      const lh = leader.heading;
      const sinH = Math.sin(lh), cosH = Math.cos(lh);
      const targetX = leader.pos.x + cosH * off.x + sinH * off.z;
      const targetZ = leader.pos.z - sinH * off.x + cosH * off.z;
      const targetY = leader.pos.y;

      const dx = targetX - this.pos.x;
      const dz = targetZ - this.pos.z;
      const dy = targetY - this.pos.y;
      const dist = Math.hypot(dx, dz);

      if (dist < 5 && Math.abs(dy) < 3) {
        this.inFormation = true;
      }

      const leaderSpeed = Math.max(18, leader.speed);
      const lvx = Math.sin(lh) * leaderSpeed;
      const lvz = Math.cos(lh) * leaderSpeed;
      const gain = 0.55;
      const vx = lvx + dx * gain;
      const vz = lvz + dz * gain;
      const desiredSpeed = Math.hypot(vx, vz);
      const desired = desiredSpeed > 0.01 ? Math.atan2(vx, vz) : lh;
      let diff = desired - this.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.heading += U.clamp(diff, -dt * 1.6, dt * 1.6);

      const formSpeed = U.clamp(desiredSpeed, leaderSpeed * 0.35, leaderSpeed * 1.75);
      this.pos.x += Math.sin(this.heading) * formSpeed * dt;
      this.pos.z += Math.cos(this.heading) * formSpeed * dt;
      this.pos.y += (targetY - this.pos.y) * (1 - Math.exp(-dt * 2));

      this.sync(dt, diff);
    }

    updateTransit(dt) {
      if (!this.transitTarget) return;
      const target = this.transitTarget;
      const dx = target.x - this.pos.x;
      const dz = target.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      
      const desired = Math.atan2(dx, dz);
      let diff = desired - this.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.heading += U.clamp(diff, -dt * 0.5, dt * 0.5);
      
      const transitSpeed = 45; // faster transit speed
      this.pos.x += Math.sin(this.heading) * transitSpeed * dt;
      this.pos.z += Math.cos(this.heading) * transitSpeed * dt;
      
      // Climb to higher transit altitude (above island structures)
      const transitAlt = 180;
      this.pos.y += (transitAlt - this.pos.y) * (1 - Math.exp(-dt * 0.8));
      
      this.sync(dt, diff);
    }

    beginMission() {
      this.missionTarget = this.pickMissionTarget();
      if (this.missionTarget) {
        this.waypoint = { x: this.missionTarget.x, z: this.missionTarget.z };
        this.cruiseAlt = U.randRange(rng, 40, 60);
        this.speed = U.randRange(rng, 30, 38);
      } else {
        // No target, loiter
        this.waypoint = droneFlightPoint();
      }
    }

    updateMission(dt) {
      if (this.state === 'dive') {
        this.updateDive(dt);
        return;
      }
      
      // Cruise to waypoint, then pick new target
      if (this.waypoint) {
        const dx = this.waypoint.x - this.pos.x;
        const dz = this.waypoint.z - this.pos.z;
        const dist = Math.hypot(dx, dz);
        
        const desired = Math.atan2(dx, dz);
        let diff = desired - this.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.heading += U.clamp(diff, -dt * 0.6, dt * 0.6);
        
        this.pos.x += Math.sin(this.heading) * this.speed * dt;
        this.pos.z += Math.cos(this.heading) * this.speed * dt;
        
        const ground = CC.heightAt(this.pos.x, this.pos.z);
        this.pos.y += (this.cruiseAlt + ground - this.pos.y) * (1 - Math.exp(-dt * 0.8));
        
        if (dist < 40) {
          // Close enough, begin dive on mission target
          if (this.missionTarget) {
            this.beginDive();
          } else {
            this.waypoint = droneFlightPoint();
          }
        }
      }
      
      this.sync(dt, 0);
    }

    updateDive(dt) {
      if (!this.target) { this.state = 'mission'; return; }
      
      const t = this.target;
      let tx = t.x, tz = t.z, ty = t.y || (CC.heightAt(t.x, t.z) + 3);
      
      // Update moving target position
      if (t.vehicle && t.vehicle.group) {
        tx = t.vehicle.group.position.x;
        ty = t.vehicle.group.position.y + 3;
        tz = t.vehicle.group.position.z;
      }
      
      const dx = tx - this.pos.x;
      const dz = tz - this.pos.z;
      const dist = Math.hypot(dx, dz);
      
      const desired = Math.atan2(dx, dz);
      let diff = desired - this.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.heading += U.clamp(diff, -dt * 2.5, dt * 2.5);
      
      const diveSpeed = this.speed * 1.8;
      this.pos.x += Math.sin(this.heading) * diveSpeed * dt;
      this.pos.z += Math.cos(this.heading) * diveSpeed * dt;
      
      // Steep dive
      this.pos.y += (ty - this.pos.y) * (1 - Math.exp(-dt * 2.5));
      
      // Impact check
      if (dist < 6 || this.pos.y <= ty + 1.5) {
        this.crash();
        return;
      }
      
      this.sync(dt, diff);
    }

    sync(dt, diff) {
      this.group.position.copy(this.pos);
      this.group.rotation.y = this.heading;
      this.group.rotation.z = U.damp(this.group.rotation.z,
        U.clamp(-diff * 0.65, -0.42, 0.42), 4, dt);
      this.group.rotation.x = U.damp(this.group.rotation.x,
        this.state === 'dive' ? 0.25 : 0, 3, dt);
      if (this.prop) this.prop.rotation.z += dt * 45;
    }

    update(dt) {
      if (this.state === 'crashed') {
        // Destroyed squadron aircraft stay down; the scheduled island launch
        // replaces the whole squadron instead of respawning one drone into a
        // stale formation cycle.
        return;
      }
      
      // Backward compatibility: 'cruise' -> 'mission'
      if (this.state === 'cruise') this.state = 'mission';
      
      switch (this.state) {
        case 'queue': this.updateQueue(dt); break;
        case 'takeoff_runway': this.updateTakeoffRunway(dt); break;
        case 'climbout': this.updateClimbout(dt); break;
        case 'circling': this.updateCircling(dt); break;
        case 'forming': this.updateForming(dt); break;
        case 'transit': this.updateTransit(dt); break;
        case 'mission': this.updateMission(dt); break;
        case 'dive': this.updateDive(dt); break;
      }
    }
  }

  // Fenced battery on the eastern edge. It tracks the low drones and fires
  // homing interceptor missiles whenever one enters its range.
  class AirDefenseBattery {
    constructor(scene, effects) {
      this.effects = effects;
      const zone = CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.airDefense;
      this.origin = new THREE.Vector3(
        zone ? zone.x : 300,
        zone ? CC.heightAt(zone.x, zone.z) : 0,
        zone ? zone.z : 260
      );
      this.visuals = CC.Details && CC.Details.aaVisuals;
      if (this.visuals && this.visuals.origin) this.origin.copy(this.visuals.origin);
      this.radarYaw = 0;
      this.launchYaw = 0;
      this.launchPitch = 0;
      this.cooldown = U.randRange(rng, 1, 3);
      this.target = null;
      this.missiles = [];
      this.flash = 0;
      this.beaconPhase = 0;
    }

    pickTarget() {
      let best = null, bestD = 340;
      const targets = NPCSystem.drones.slice();
      if (CC.UFOSystem && CC.UFOSystem.ufos) {
        for (let i = 0; i < CC.UFOSystem.ufos.length; i++) {
          const u = CC.UFOSystem.ufos[i];
          if (u && u.state === 'cruise') targets.push(u);
        }
      }
      for (let i = 0; i < targets.length; i++) {
        const d = targets[i];
        if (!d || d.state === 'crashed' || !d.group || !d.group.visible || !d.pos) continue;
        const d2D = U.distance2D(this.origin.x, this.origin.z, d.pos.x, d.pos.z);
        if (d2D < bestD) { bestD = d2D; best = d; }
      }
      return best;
    }

    aim(dt, target) {
      if (!target) return;
      const dx = target.pos.x - this.origin.x;
      const dz = target.pos.z - this.origin.z;
      const desiredYaw = Math.atan2(dx, dz);
      let yawDiff = desiredYaw - this.launchYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      this.launchYaw += U.clamp(yawDiff, -dt * 1.5, dt * 1.5);
      this.radarYaw += U.clamp(desiredYaw - this.radarYaw, -dt * 1.9, dt * 1.9);
      const flat = Math.hypot(dx, dz) || 1;
      const desiredPitch = U.clamp(Math.atan2(target.pos.y - this.origin.y - 4, flat), 0.1, 1.1);
      this.launchPitch += (desiredPitch - this.launchPitch) * (1 - Math.exp(-3 * dt));
      const v = this.visuals;
      if (!v) return;
      if (v.radar) v.radar.rotation.y = this.radarYaw;
      if (v.launcher) {
        v.launcher.rotation.y = this.launchYaw;
        v.launcher.rotation.x = -this.launchPitch;
      }
    }

    fire(target) {
      const v = this.visuals;
      let start;
      if (v && v.muzzleMesh) {
        start = v.muzzleMesh.getWorldPosition(new THREE.Vector3());
      } else {
        const muzzleOffset = new THREE.Vector3(0, 0.4 * Math.cos(this.launchPitch), 4.2 * Math.cos(this.launchPitch));
        muzzleOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.launchYaw);
        start = this.origin.clone().add(new THREE.Vector3(0, 3.4 + 4.2 * Math.sin(this.launchPitch), 0)).add(muzzleOffset);
      }
      // Missile body geometry/materials are identical for every launch, so
      // share them instead of allocating/uploading fresh buffers per shot.
      if (!this._missileGeo) {
        this._missileGeo = new THREE.ConeGeometry(0.16, 0.95, 6);
        this._missileMat = new THREE.MeshBasicMaterial({ color: 0xffe2a0 });
        this._trailMat = new THREE.LineBasicMaterial({
          color: 0xffd39b, transparent: true, opacity: 0.8, depthWrite: false
        });
      }
      const mesh = new THREE.Mesh(this._missileGeo, this._missileMat);
      mesh.position.copy(start);
      this.effects.add(mesh);
      const trailGeo = new THREE.BufferGeometry().setFromPoints([start.clone(), start.clone()]);
      const trail = new THREE.Line(trailGeo, this._trailMat);
      this.effects.add(trail);
      this.missiles.push({ mesh: mesh, trail: trail, target: target, pos: start, life: 5, smokeTimer: 0 });
      this.flash = 0.18;
      if (v && v.muzzle) v.muzzle.opacity = 0.9;
      if (CC.Audio && CC.Audio.gunshot) CC.Audio.gunshot();
    }

    updateMissiles(dt) {
      const up = this._missileUp || (this._missileUp = new THREE.Vector3(0, 1, 0));
      const goal = this._missileGoal || (this._missileGoal = new THREE.Vector3());
      for (let i = this.missiles.length - 1; i >= 0; i--) {
        const m = this.missiles[i];
        m.life -= dt;
        const target = m.target;
        if (m.life <= 0 || !target || target.state === 'crashed' ||
            target.state === 'ascending' || target.state === 'gone') {
          this.disposeMissile(m, i);
          continue;
        }
        goal.set(target.pos.x, target.pos.y, target.pos.z);
        const dir = goal.sub(m.pos);
        const dist = dir.length();
        const hitRadius = target.radius ? Math.max(3.2, target.radius * 0.55) : 3.2;
        if (dist < hitRadius) {
          target.shootDown();
          this.disposeMissile(m, i);
          continue;
        }
        dir.normalize();
        m.pos.addScaledVector(dir, U.clamp(90 * dt, 0, dist));
        m.mesh.position.copy(m.pos);
        m.mesh.quaternion.setFromUnitVectors(up, dir);
        const arr = m.trail.geometry.attributes.position.array;
        arr[0] = m.pos.x; arr[1] = m.pos.y; arr[2] = m.pos.z;
        arr[3] = m.pos.x - dir.x * 2.6;
        arr[4] = m.pos.y - dir.y * 2.6;
        arr[5] = m.pos.z - dir.z * 2.6;
        m.trail.geometry.attributes.position.needsUpdate = true;
        m.smokeTimer -= dt;
        if (m.smokeTimer <= 0 && CC.World.particles) {
          m.smokeTimer = 0.07;
          CC.World.particles.spawn(m.pos.x, m.pos.y, m.pos.z, 1, 0xb9b6ad, 0.25);
        }
      }
    }

    disposeMissile(m, index) {
      this.effects.remove(m.mesh);
      this.effects.remove(m.trail);
      // Only the trail buffer is per-missile; body geometry/materials shared.
      m.trail.geometry.dispose();
      this.missiles.splice(index, 1);
    }

    update(dt) {
      this.cooldown -= dt;
      this.target = this.pickTarget();
      if (this.target) {
        this.aim(dt, this.target);
        if (this.cooldown <= 0) {
          this.fire(this.target);
          this.cooldown = U.randRange(rng, 3.2, 5.5);
        }
      } else {
        this.radarYaw += dt * 0.25;
        if (this.visuals && this.visuals.radar) this.visuals.radar.rotation.y = this.radarYaw;
      }
      this.flash = Math.max(0, this.flash - dt);
      if (this.visuals && this.visuals.muzzle) this.visuals.muzzle.opacity = this.flash > 0 ? 0.9 : 0;
      this.beaconPhase += dt;
      if (this.visuals && this.visuals.beacon) {
        this.visuals.beacon.color.setHex(Math.sin(this.beaconPhase * 5) > 0 ? 0xff4b3c : 0x401512);
      }
      this.updateMissiles(dt);
    }
  }

  // Planes and helicopters on slow circuits high above the map.
  class Aircraft {
    constructor(scene, kind) {
      this.kind = kind;
      this.cx = U.randRange(rng, -45, 45);
      this.cz = U.randRange(rng, -35, 35);
      this.radius = U.randRange(rng, 220, 370);
      this.angle = rng() * Math.PI * 2;
      this.rate = (kind === 'plane' ? 0.055 : 0.085) * U.randRange(rng, 0.75, 1.35) * (rng() < 0.5 ? -1 : 1);
      this.altitude = kind === 'plane' ? U.randRange(rng, 68, 118) : U.randRange(rng, 44, 82);
      this.group = new THREE.Group();

      if (kind === 'plane') {
        const white = mat(0xe8edf0), accent = mat(0xc75040);
        const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 5.6, 8), white);
        fuse.rotation.x = Math.PI / 2; fuse.castShadow = true;
        this.group.add(fuse);
        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.1, 8), accent);
        nose.rotation.x = Math.PI / 2; nose.position.z = 3.25;
        this.group.add(nose);
        this.group.add(box(9.8, 0.18, 1.55, white, 0, 0, 0.1));
        this.group.add(box(3.9, 0.14, 0.95, white, 0, 0.1, -2.45));
        this.group.add(box(0.14, 1.5, 1.15, accent, 0, 0.75, -2.45));
        for (const s of [-1, 1]) this.group.add(box(0.12, 0.7, 0.6, accent, s * 4.4, 0.05, 0.1));
        this.prop = new THREE.Group();
        this.prop.add(box(0.16, 2.5, 0.08, mat(0x4a5155), 0, 0, 0));
        this.prop.add(box(2.5, 0.16, 0.08, mat(0x4a5155), 0, 0, 0));
        this.prop.position.z = 3.85;
        this.group.add(this.prop);
      } else {
        const bodyColor = mat(U.pick(rng, [0xd94f42, 0x2f6e8e, 0xe0b845]));
        const body = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 7), bodyColor);
        body.scale.set(1.1, 0.85, 2.0); body.castShadow = true;
        this.group.add(body);
        const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.72, 8, 6), mat(0x2e566b));
        bubble.position.set(0, 0.3, 1.15);
        this.group.add(bubble);
        this.group.add(box(0.38, 0.38, 3.6, bodyColor, 0, 0.05, -2.6));
        this.group.add(box(0.1, 1.1, 0.7, bodyColor, 0, 0.5, -4.2));
        const metal = mat(0x8d979c);
        for (const s of [-1, 1]) {
          this.group.add(box(0.12, 0.12, 3.2, metal, s * 0.95, -1.25, 0));
          for (const z of [-0.9, 0.9]) this.group.add(box(0.1, 0.75, 0.1, metal, s * 0.95, -0.9, z));
        }
        this.rotor = new THREE.Group();
        this.rotor.add(box(7.4, 0.1, 0.3, mat(0x3c4448), 0, 0, 0));
        this.rotor.add(box(0.3, 0.1, 7.4, mat(0x3c4448), 0, 0, 0));
        this.rotor.position.y = 1.05;
        this.group.add(this.rotor);
        this.tailRotor = new THREE.Group();
        this.tailRotor.add(box(0.1, 1.5, 0.12, mat(0x3c4448), 0, 0, 0));
        this.tailRotor.add(box(0.1, 0.12, 1.5, mat(0x3c4448), 0, 0, 0));
        this.tailRotor.position.set(0.3, 0.55, -4.2);
        this.group.add(this.tailRotor);
      }
      scene.add(this.group);
      this.update(0);
    }

    update(dt) {
      this.angle += this.rate * dt;
      const x = this.cx + Math.cos(this.angle) * this.radius;
      const z = this.cz + Math.sin(this.angle) * this.radius;
      const y = this.altitude + Math.sin(this.angle * 2.2) * 3.5;
      this.group.position.set(x, y, z);
      const dir = Math.sign(this.rate) || 1;
      this.group.rotation.y = Math.atan2(-Math.sin(this.angle) * dir, Math.cos(this.angle) * dir);
      this.group.rotation.z = -dir * 0.17;
      if (this.rotor) this.rotor.rotation.y += dt * 22;
      if (this.tailRotor) this.tailRotor.rotation.x += dt * 28;
      if (this.prop) this.prop.rotation.z += dt * 26;
    }
  }

  function findWaterSpot() {
    const zones = (CC.World && CC.World.noBoatZones) || [];
    const pier = CC.Details && CC.Details.pierRect;
    function clearOfMoorings(x, z, pad) {
      for (let i = 0; i < zones.length; i++) {
        const zn = zones[i];
        if (Math.abs(x - zn.x) < (zn.hw || 20) + pad &&
            Math.abs(z - zn.z) < (zn.hz || 20) + pad) return false;
      }
      if (pier && x > pier.endX - pad && x < pier.startX + pad &&
          Math.abs(z - pier.z) < pier.halfZ + pad) return false;
      return true;
    }
    for (let i = 0; i < 500; i++) {
      const x = U.randRange(rng, C.WORLD.minX + 12, -300);
      const z = U.randRange(rng, -60, 300);
      if (!clearOfMoorings(x, z, 12)) continue;
      if (CC.coast.isWater(x, z) && CC.coast.distanceToWater(x, z) < -28) return { x, z };
    }
    // Deterministic open-water fallbacks outside every dock/pier clearance.
    for (let z = 90; z <= 260; z += 20) {
      for (let x = C.WORLD.minX + 24; x <= -360; x += 18) {
        if (clearOfMoorings(x, z, 12) && CC.coast.isWater(x, z) &&
            CC.coast.distanceToWater(x, z) < -28) return { x, z };
      }
    }
    return { x: C.WORLD.minX + 28, z: 100 };
  }

  // Signed shore distance for marine traffic: negative in open water
  // (more negative = farther from shore), positive on land. The gridded
  // extension counts as deep water where the grid-sea overlay covers it.
  function marineDepth(x, z) {
    // The outer flight/boat rectangle is the hard play boundary: treat it as
    // a shoreline so free boats turn back into open water instead of parking
    // against an invisible edge.
    if (!C.inOuterBounds(x, z, 4)) return 999;
    if (CC.coast.isWater(x, z)) return CC.coast.distanceToWater(x, z);
    if (CC.RetroWater && CC.RetroWater.gridSeaAt && CC.RetroWater.gridSeaAt(x, z)) return -999;
    return 999;
  }

  // Dedicated scheduled ocean loop for commercial shipping (container ships
  // and fuel tankers). It runs well offshore of the mainland refinery, visits
  // both island oil-terminal berths, and wraps around Neon City Island so the
  // fleet is spread across the whole ocean. Positions are driven by a fixed
  // timetable, independent of NPC pedestrian/watercraft behavior.
  const COMMERCIAL_LOOP_POINTS = [
    [-80, -960], [30, -900], [105, -870], [165, -850], [190, -785],
    [205, -735], [235, -720], [270, -740], [320, -785], [370, -860],
    [414, -950], [474, -1100], [514, -1250], [534, -1400], [524, -1550],
    [509, -1650], [470, -1665], [438, -1695], [438, -1730], [438, -1765],
    [446, -1782], [468, -1800], [500, -1818], [550, -1830], [600, -1848],
    [625, -1875], [610, -1892], [560, -1894], [490, -1894],
    [480, -1896], [471, -1901], [464, -1909], [460, -1919], [460, -1929],
    [464, -1939], [471, -1947], [480, -1952], [490, -1954], [560, -1954],
    [630, -1954], [690, -1980], [735, -2040], [760, -2140],
    [740, -2250], [650, -2340], [520, -2400], [340, -2430], [130, -2440],
    [-80, -2390], [-240, -2260], [-320, -2080], [-350, -1870],
    [-350, -1650], [-330, -1420], [-270, -1200], [-180, -1050]
  ];
  const COMMERCIAL_SPEED = 5.6;
  const COMMERCIAL_DWELL = 14;
  let _commercialLoop = null;
  function commercialLoop() {
    if (_commercialLoop) return _commercialLoop;
    const pts = COMMERCIAL_LOOP_POINTS;
    const n = pts.length;
    const segLen = [];
    const cum = [0];
    let total = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
      segLen.push(len);
      total += len;
      cum.push(total);
    }
    const count = Math.max(256, Math.round(total));
    const xs = new Float32Array(count);
    const zs = new Float32Array(count);
    const hx = new Float32Array(count);
    const hz = new Float32Array(count);
    let seg = 0;
    for (let i = 0; i < count; i++) {
      const s = (i / count) * total;
      while (seg < n - 1 && s >= cum[seg + 1]) seg++;
      const a = pts[seg], b = pts[(seg + 1) % n];
      const t = Math.max(0, Math.min(1, (s - cum[seg]) / segLen[seg]));
      xs[i] = a[0] + (b[0] - a[0]) * t;
      zs[i] = a[1] + (b[1] - a[1]) * t;
    }
    const look = Math.max(1, Math.round((4 / total) * count));
    for (let i = 0; i < count; i++) {
      const ia = (i - look + count * 2) % count;
      const ib = (i + look) % count;
      const dx = xs[ib] - xs[ia], dz = zs[ib] - zs[ia];
      const dl = Math.hypot(dx, dz) || 1;
      hx[i] = dx / dl;
      hz[i] = dz / dl;
    }
    function nearestS(tx, tz) {
      let best = Infinity, bestI = 0;
      for (let i = 0; i < count; i++) {
        const dx = xs[i] - tx, dz = zs[i] - tz;
        const d = dx * dx + dz * dz;
        if (d < best) { best = d; bestI = i; }
      }
      return (bestI / count) * total;
    }
    const pierBerth = (CC.World && CC.World.tankerPier && CC.World.tankerPier.berth) || { x: 490, z: -1890 };
    _commercialLoop = {
      length: total, count: count, xs: xs, zs: zs, hx: hx, hz: hz,
      speed: COMMERCIAL_SPEED, dwell: COMMERCIAL_DWELL,
      sTanker: nearestS(490, -1894),
      sContainer: nearestS(438, -1765)
    };
    return _commercialLoop;
  }
  function sampleCommercialLoop(route, s, out) {
    const L = route.length;
    s = ((s % L) + L) % L;
    const f = (s / L) * route.count;
    const i0 = Math.floor(f) % route.count;
    const i1 = (i0 + 1) % route.count;
    const t = f - Math.floor(f);
    const xs = route.xs, zs = route.zs, hx = route.hx, hz = route.hz;
    out.x = xs[i0] + (xs[i1] - xs[i0]) * t;
    out.z = zs[i0] + (zs[i1] - zs[i0]) * t;
    out.hx = hx[i0] + (hx[i1] - hx[i0]) * t;
    out.hz = hz[i0] + (hz[i1] - hz[i0]) * t;
    return out;
  }

  // Cargo ships and small motor boats drifting around the bay.
  class Watercraft {
    constructor(scene, kind) {
      this.kind = kind;
      const route = CC.shipRoute || [];
      const berthIndex = CC.shipBerthIndex == null ? route.length - 1 : CC.shipBerthIndex;
      if (kind === 'ship' && berthIndex > 2) {
        // Stagger the fleet along the lane so they arrive at the terminal at
        // different times instead of stacking on one waypoint.
        this.routeIndex = 1 + Math.floor(rng() * Math.max(1, berthIndex - 3));
        this.routeDir = 1;
        this.shipState = 'inbound';
        this.dockTimer = 0;
        const start = route[this.routeIndex];
        const next = route[Math.min(this.routeIndex + 1, route.length - 1)];
        this.pos = { x: start.x, z: start.z };
        this.heading = Math.atan2(next.x - start.x, next.z - start.z);
      } else {
        const p = findWaterSpot();
        this.pos = { x: p.x, z: p.z };
        this.heading = rng() * Math.PI * 2;
      }
      this.stolen = false;
      // Shore clearance the CENTRE must keep (m), and the hull footprint
      // half-extents sampled every move so bows/sterns never cross land.
      this.clearance = kind === 'ship' ? 24 : kind === 'warship' ? 26 : kind === 'tanker' ? 24 : 12;
      this.halfLen = kind === 'ship' ? 11 : kind === 'warship' ? 13 : kind === 'tanker' ? 11.5 : 3.6;
      this.halfBeam = kind === 'ship' ? 3.4 : kind === 'warship' ? 3.8 : kind === 'tanker' ? 3.6 : 1.5;
      this._stuckT = 0;
      this._skipT = 0;
      this.speed = kind === 'ship' ? U.randRange(rng, 5, 7)
        : kind === 'warship' ? U.randRange(rng, 7, 10) : U.randRange(rng, 4, 9);
      this.roamTimer = 0;
      this.phase = rng() * Math.PI * 2;
      this.t = rng() * 10;
      this.pierAvoid = null;
      this.group = new THREE.Group();

      if (kind === 'ship') {
        const hull = mat(U.pick(rng, [0x33424c, 0x4a3c3a, 0x2f4a52]));
        this.group.add(box(5.0, 2.4, 15, hull, 0, 0.5, 0));
        const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 2.5, 4.2, 4), hull);
        bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4;
        bow.position.set(0, 0.5, 9.3);
        this.group.add(bow);
        this.group.add(box(4.6, 0.2, 14, mat(0x7b7466), 0, 1.8, 0));
        const containerColors = [0xb75043, 0x3f7f9c, 0xd0a94e, 0x6e8e63];
        for (let i = 0; i < 7; i++) {
          const c = mat(containerColors[i % containerColors.length]);
          const z = -5.2 + Math.floor(i / 2) * 3.2;
          this.group.add(box(3.6, 1.5, 2.8, c, (i % 2 ? 1 : -1) * 0.95, 2.65, z));
          if (i < 4) this.group.add(box(3.6, 1.5, 2.8, mat(containerColors[(i + 2) % 4]), (i % 2 ? 1 : -1) * 0.95, 4.15, z));
        }
        this.group.add(box(3.8, 2.5, 2.6, mat(0xe6e2d6), 0, 3.2, 6.0));
        this.group.add(cylinder(0.4, 0.5, 2.4, 8, mat(0x3b4145), 0, 5.1, 6.0));
        this.group.add(cylinder(0.07, 0.07, 4, 5, mat(0xcfd4d2), 0, 6.8, 6.0));
      } else if (kind === 'warship') {
        const hullMat = mat(0x6d7477);
        const deckMat = mat(0x565d60);
        const towerMat = mat(0x8b9295);
        this.group.add(box(6.0, 2.2, 20, hullMat, 0, 0.6, 0));
        const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 3.0, 5.0, 4), hullMat);
        bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4;
        bow.position.set(0, 0.6, 12.4);
        this.group.add(bow);
        this.group.add(box(5.6, 0.24, 19, deckMat, 0, 1.8, 0));
        this.group.add(box(4.2, 2.2, 7, towerMat, 0, 3.0, -1.5));
        this.group.add(box(3.0, 1.6, 3.0, mat(0x9aa1a4), 0, 4.6, -0.5));
        this.group.add(box(3.2, 0.5, 0.15, mat(0x22323a), 0, 4.9, 1.05));
        this.group.add(cylinder(0.12, 0.16, 6, 6, mat(0x7c8487), 0, 7.6, -1.2));
        this.group.add(box(2.0, 0.12, 0.3, mat(0x9aa1a4), 0, 10.2, -1.2));
        this.group.add(cylinder(1.0, 1.2, 1.0, 8, towerMat, 0, 2.4, 6.5));
        const gun = cylinder(0.16, 0.2, 3.4, 6, mat(0x6b7376), 0, 2.7, 8.4);
        gun.rotation.x = Math.PI / 2;
        this.group.add(gun);
        this.group.add(cylinder(0.8, 0.9, 1.6, 8, mat(0x4a5154), 0, 5.0, -3.5));
        this.group.add(box(2.6, 0.05, 4.0, mat(0x3d4447), 0, 1.95, -7.5));
      } else if (kind === 'tanker') {
        const hull = mat(0x7a4a3a);
        this.group.add(box(6.0, 2.4, 17, hull, 0, 0.5, 0));
        const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 3.0, 4.5, 4), hull);
        bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4;
        bow.position.set(0, 0.5, 10.5);
        this.group.add(bow);
        this.group.add(box(5.6, 0.2, 16, mat(0x6b6f6a), 0, 1.75, 0));
        this.group.add(box(0.3, 0.3, 14, mat(0x9aa0a3), -1.2, 2.0, 0));
        this.group.add(box(0.3, 0.3, 14, mat(0x9aa0a3), 1.2, 2.0, 0));
        for (let i = 0; i < 5; i++) {
          this.group.add(cylinder(1.1, 1.1, 0.5, 8, mat(0xb0a070), 0, 2.1, -5 + i * 2.6));
        }
        this.group.add(box(4.4, 2.6, 3, mat(0xe6e2d6), 0, 3.1, -6.6));
        this.group.add(box(3.0, 0.4, 0.15, mat(0x22323a), 0, 3.9, -5.05));
        this.group.add(cylinder(0.6, 0.7, 1.8, 8, mat(0x3b4145), 0, 5.0, -7.6));
      } else {
        const color = mat(U.pick(rng, [0xe8e3d4, 0x9fc3c9, 0xd7b27f, 0xd18f78]));
        this.group.add(box(2.0, 0.75, 4.8, color, 0, 0.3, 0));
        const bow = new THREE.Mesh(new THREE.ConeGeometry(1.0, 2.1, 4), color);
        bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4;
        bow.position.set(0, 0.3, 3.35);
        this.group.add(bow);
        this.group.add(box(1.7, 0.1, 4.4, mat(0xd9c8a4), 0, 0.72, 0));
        this.group.add(box(1.35, 0.85, 1.6, mat(0xf1eee2), 0, 1.15, -0.6));
        this.group.add(box(1.4, 0.5, 0.06, mat(0x2e566b), 0, 1.3, 0.25));
        this.group.add(cylinder(0.05, 0.05, 2.3, 5, mat(0xb9c1c6), 0, 2.0, -1.6));
      }
      // Small ambient runabouts swap to lightweight Sketchfab boat models.
      // The visual model is a child of the same bobbing/pathfinding group and
      // its hull is aligned to the waterline (y=0) pivot so buoyancy, colliders
      // and marine traffic logic continue unchanged.
      this.modelAdapter = null;
      if (kind === 'boat' && CC.ModelAdapter &&
          typeof CC.ModelAdapter.attachNormalizedProp === 'function') {
        try {
          Watercraft._boatSerial = (Watercraft._boatSerial || 0) + 1;
          const modelHandle = CC.ModelAdapter.attachNormalizedProp(
            this.group,
            { width: 2.25, height: 1.75, length: 6.2 },
            'boat',
            {
              kind: 'ambient_boat',
              seed: 'watercraft|' + Watercraft._boatSerial,
              waterline: 0.32,
              fit: 'stretch'
            });
          if (modelHandle && modelHandle.attached) this.modelAdapter = modelHandle;
        } catch (err) {
          if (CC.ModelAdapter.recordError) CC.ModelAdapter.recordError(err);
        }
      }
      scene.add(this.group);
      this.update(0);
    }

    // Four-point buoyancy shared by every AI vessel. Big hulls use wider
    // pontoons and heavy damping; runabouts stay lively and slap over chop.
    applyWaterMotion(dt) {
      const big = this.kind === 'ship' || this.kind === 'warship' || this.kind === 'tanker';
      if (!CC.RetroWater || !CC.RetroWater.applyBuoyancy) {
        this.group.position.y = C.SEA_LEVEL + 0.22 +
          Math.sin(this.t * 1.5 + this.phase) * (big ? 0.12 : 0.2);
        return null;
      }
      const storm = CC.StormSystem && CC.StormSystem.ready ? CC.StormSystem : null;
      const sf = storm ? U.clamp(storm.intensity, 0, 1) : 0;
      if (dt <= 0) {
        this.group.position.y = CC.RetroWater.waterYFor(
          this.pos.x, this.pos.z, this.t, big ? 0.16 : 0.20);
        this.group.rotation.y = this.heading;
        return null;
      }
      const st = this._buoyState || (this._buoyState = {
        velocity: { x: 0, y: 0, z: 0 },
        angularVelocity: { x: 0, y: 0, z: 0 }
      });
      st.velocity.x = 0;
      st.velocity.z = 0;
      st.yaw = this.heading;
      st.halfLength = this.halfLen * (big ? 0.72 : 0.76);
      st.halfWidth = this.halfBeam * (big ? 0.74 : 0.82);
      st.centerOffsetY = big ? -0.32 : -0.28;
      st.buoyancyFactor = big ? 2.0 : 2.6;
      st.stiffness = big ? 26 : 40;
      st.gravity = C.GRAVITY || 9.8;
      st.maxDepth = big ? 2.2 : 1.0;
      st.verticalDamping = big ? 5.0 : 5.8;
      st.forwardDrag = 1.0;
      st.lateralDrag = 1.0;
      st.pitchStiffness = big ? 1.3 + sf * 0.8 : 7 + sf * 3;
      st.rollStiffness = big ? 1.5 + sf * 1.0 : 8 + sf * 4;
      st.angularDamping = big ? 2.8 : Math.max(3.2, 4.2 - sf * 1.2);
      this.group.position.x = this.pos.x;
      this.group.position.z = this.pos.z;
      this.group.rotation.y = this.heading;
      const res = CC.RetroWater.applyBuoyancy(this.group, st, this.t, dt);

      // Bow spray when a runabout slams down after a crest.
      if (storm && res && res.slam > 1.8 && CC.World && CC.World.particles) {
        const cam = CC.Game && CC.Game.camera;
        const dx = cam ? this.pos.x - cam.position.x : 0;
        const dz = cam ? this.pos.z - cam.position.z : 0;
        if (dx * dx + dz * dz < 190 * 190) {
          const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
          const opts = this._sprayOpts || (this._sprayOpts = {});
          opts.spread = 0.8 + sf;
          opts.rise = 1.4 + sf * 1.4;
          opts.vy = 1.4 + sf * 1.6;
          opts.vxz = 1.0 + sf * 1.5;
          opts.life = 0.7 + sf * 0.4;
          opts.vx = fx * 1.4;
          opts.vz = fz * 1.4;
          CC.World.particles.spawn(this.pos.x + fx * this.halfLen, this.group.position.y + 0.3,
            this.pos.z + fz * this.halfLen, big ? 3 : 2, 0xdff2ff, 0.6 + sf * 0.8, opts);
        }
      }
      return res;
    }

    insidePier(x, z, pad) {
      const p = CC.Details && CC.Details.pierRect;
      if (p && x > p.endX - pad && x < p.startX + pad &&
        Math.abs(z - p.z) < p.halfZ + pad) return true;
      const zones = (CC.World && CC.World.noBoatZones) || [];
      for (let i = 0; i < zones.length; i++) {
        const z0 = zones[i];
        if (Math.abs(x - z0.x) < (z0.hw || 20) + pad && Math.abs(z - z0.z) < (z0.hz || 20) + pad) return true;
      }
      return false;
    }

    // True when every hull sample point (centre, bow, stern, both beams and
    // bow/stern quarters) is in water at least minDepth metres from shore:
    // marineDepth < -minDepth. minDepth 0 = merely floating in water.
    footprintOk(x, z, heading, minDepth) {
      const fx = Math.sin(heading), fz = Math.cos(heading);
      const rx = Math.cos(heading), rz = -Math.sin(heading);
      const hl = this.halfLen, hb = this.halfBeam;
      const pts = [
        [0, 0], [hl, 0], [-hl, 0], [0, hb], [0, -hb],
        [hl * 0.7, hb * 0.7], [hl * 0.7, -hb * 0.7],
        [-hl * 0.7, hb * 0.7], [-hl * 0.7, -hb * 0.7]
      ];
      // Inside the port basin the berth sits right at the bank, so hull
      // samples may touch the quay edge (<=6 m past the shoreline metric);
      // everywhere else the footprint must stay strictly in water.
      const port = CC.port;
      for (let i = 0; i < pts.length; i++) {
        const sx = x + fx * pts[i][0] + rx * pts[i][1];
        const sz = z + fz * pts[i][0] + rz * pts[i][1];
        let lim = -minDepth;
        if (port && Math.abs(sx - port.berthX) < 55 && Math.abs(sz - port.berthZ) < 65) lim = 6;
        if (marineDepth(sx, sz) > lim) return false;
      }
      return true;
    }

    // Turn toward whichever heading leads to the deepest water ahead.
    steerToOpenWater(dt) {
      let bestH = this.heading, bestD = -Infinity;
      const reach = this.halfLen + 22;
      for (let k = 0; k < 12; k++) {
        const h = (k / 12) * Math.PI * 2;
        const px = this.pos.x + Math.sin(h) * reach;
        const pz = this.pos.z + Math.cos(h) * reach;
        let d = marineDepth(px, pz);
        // Mooring zones and the fishing pier are obstacles too: if a hull
        // starts inside one, steer toward the nearest clear heading.
        if (this.insidePier(px, pz, 0)) d = 999;
        // Prefer headings that keep clear of the outer play boundary so a
        // boat grazing the map edge peels back into open water.
        const B = C.OUTER_BOUNDS;
        const edgeDist = Math.min(px - B.minX, B.maxX - px, pz - B.minZ, B.maxZ - pz);
        if (d < 0) d += Math.max(0, 90 - edgeDist) * 0.03;
        if (bestD === -Infinity || d < bestD) { bestD = d; bestH = h; }
      }
      this.heading = U.angleLerp(this.heading, bestH, 1 - Math.exp(-2.4 * Math.max(dt, 0.016)));
    }

    // Cargo ships run a precomputed lane from the ocean to the container
    // berth, dwell while cranes work, then sail back out and loop. They do not
    // travel north of the berth (no top-of-map / North Cross passage).
    updateShip(dt) {
      const route = CC.shipRoute || [];
      if (route.length < 2) return false;
      const berthIndex = CC.shipBerthIndex == null ? route.length - 1 : CC.shipBerthIndex;
      if (this.shipState === 'docked') {
        this.dockTimer -= dt;
        this.speed = 0;
        if (this.dockTimer <= 0) {
          // Leave the port on the north side, following the northern channel
          // marker buoys up the river and out through the bay to open ocean.
          this.shipState = 'outboundNorth';
          this.northIndex = 1;
          this.speed = 6;
        }
        return true;
      }
      if (this.shipState === 'outboundNorth' || this.shipState === 'inboundNorth') {
        const north = CC.northChannel || [];
        if (north.length < 2) return false;
        const dir = this.shipState === 'outboundNorth' ? 1 : -1;
        if (this.northIndex == null) this.northIndex = dir > 0 ? 1 : north.length - 2;
        this.northIndex = U.clamp(this.northIndex, 0, north.length - 1);
        const nTarget = north[this.northIndex];
        const ndx = nTarget.x - this.pos.x, ndz = nTarget.z - this.pos.z;
        const nDist = Math.hypot(ndx, ndz);
        if (nDist > 0.01) {
          const desired = Math.atan2(ndx, ndz);
          this.heading = U.angleLerp(this.heading, desired,
            1 - Math.exp(-2.2 * Math.max(dt, 0.016)));
          const step = Math.min(this.speed * dt, nDist);
          const nx = this.pos.x + Math.sin(this.heading) * step;
          const nz = this.pos.z + Math.cos(this.heading) * step;
          if (this.footprintOk(nx, nz, this.heading, 0)) {
            this.pos.x = nx; this.pos.z = nz;
            this._stuckT = 0;
          } else {
            this._stuckT = (this._stuckT || 0) + dt;
            if (this._stuckT > 8) {
              this._stuckT = 0;
              this.northIndex += dir;
            }
          }
        }
        if (nDist < 7) {
          this.northIndex += dir;
          if (dir > 0 && this.northIndex >= north.length) {
            // Open ocean reached: idle for a while, then return along the
            // buoyed channel to the port berth.
            this.shipState = 'roam';
            this.northReturn = true;
            this.roamTimer = U.randRange(rng, 20, 55);
            this.speed = 0;
          } else if (dir < 0 && this.northIndex < 0) {
            // Only dock after actually reaching index 0 (the berth itself).
            this.shipState = 'docked';
            this.dockTimer = (CC.port && CC.port.dwellSeconds) || 14;
            this.speed = 0;
          }
        }
        return true;
      }
      const targetIndex = U.clamp(this.routeIndex, 0, route.length - 1);
      const target = route[targetIndex];
      const dx = target.x - this.pos.x, dz = target.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.01) {
        const desired = Math.atan2(dx, dz);
        this.heading = U.angleLerp(this.heading, desired,
          1 - Math.exp(-2.2 * Math.max(dt, 0.016)));
        // Hold outside bascule drawbridges until channel is clear.
        let hold = false;
        const lookX = this.pos.x + Math.sin(this.heading) * 24;
        const lookZ = this.pos.z + Math.cos(this.heading) * 24;
        const spans = (CC.Drawbridges && CC.Drawbridges.spans) || [];
        for (let i = 0; i < spans.length; i++) {
          const s = spans[i];
          if (!s.bascule) continue;
          const r = U.distanceToSegment(lookX, lookZ, s.ax, s.az, s.bx, s.bz);
          if (r.dist < 20 && Math.min(r.t, 1 - r.t) * Math.hypot(s.bx-s.ax,s.bz-s.az) < 18) {
            if (!CC.Drawbridges.isChannelClear(s)) { hold = true; break; }
          }
        }
        if (!hold) {
          const step = Math.min(this.speed * dt, dist);
          const nx = this.pos.x + Math.sin(this.heading) * step;
          const nz = this.pos.z + Math.cos(this.heading) * step;
          // Never cross beach/land: the whole hull footprint must stay in
          // water. If the next step would beach the bow, hold station and
          // steer onto the lane; skip ahead only after a long stall.
          if (this.footprintOk(nx, nz, this.heading, 0)) {
            this.pos.x = nx; this.pos.z = nz;
            this._stuckT = 0;
          } else {
            this._stuckT += dt;
            this.heading = U.angleLerp(this.heading, desired,
              1 - Math.exp(-3 * Math.max(dt, 0.016)));
            if (this._stuckT > 8) {
              this._stuckT = 0;
              this.routeIndex = U.clamp(this.routeIndex + this.routeDir, 1, route.length - 1);
            }
          }
        }
      }
      if (dist < 7) {
        if (this.routeDir > 0 && targetIndex >= berthIndex) {
          this.shipState = 'docked';
          this.dockTimer = (CC.port && CC.port.dwellSeconds) || 14;
          this.speed = 0;
        } else {
          this.routeIndex += this.routeDir;
          if (this.routeIndex < 0) {
            // Left the berth: cruise the open water for a while before the
            // next inbound run instead of hugging the lane.
            this.routeIndex = 1;
            this.routeDir = 1;
            this.shipState = 'roam';
            this.roamTimer = U.randRange(rng, 45, 110);
            this.speed = U.randRange(rng, 5, 7);
          } else if (this.routeIndex > berthIndex) {
            this.routeIndex = berthIndex;
            this.routeDir = -1;
            this.shipState = 'docked';
            this.dockTimer = (CC.port && CC.port.dwellSeconds) || 14;
            this.speed = 0;
          } else if (this.routeIndex >= route.length) {
            this.routeIndex = Math.max(0, route.length - 2);
            this.routeDir = -1;
          }
        }
      }
      return true;
    }

    // Attach this vessel to the shared commercial timetable. Every ship runs
    // the same loop in the same direction, phase-spaced evenly around the full
    // cycle, so hulls can never bunch up or meet head-on. This route is
    // intentionally self-contained: it bypasses NPC steering, visibility
    // gating and dynamic collision pushes.
    setupCommercialSchedule(route, slot, total, stopS) {
      this.scheduledCommercial = true;
      this.scheduleRoute = route;
      this.scheduleSpeed = route.speed;
      this.scheduleDwell = route.dwell;
      this.scheduleStopS = stopS;
      this.schedulePeriod = route.length / route.speed + route.dwell;
      this.schedulePhase = (slot / Math.max(1, total)) * this.schedulePeriod;
      this.scheduleClock = 0;
      this._scheduleSample = { x: 0, z: 0, hx: 0, hz: 1 };
      this._scheduleHeadingInit = false;
      this.shipState = 'scheduled';
      this.transit = null;
      this.speed = this.scheduleSpeed;
      this._applyCommercialSchedule(0);
    }

    updateScheduled(dt) {
      this.scheduleClock += dt;
      this._applyCommercialSchedule(dt);
    }

    _applyCommercialSchedule(dt) {
      const route = this.scheduleRoute;
      if (!route) return;
      const T = this.schedulePeriod;
      let tau = (this.scheduleClock + this.schedulePhase) % T;
      if (tau < 0) tau += T;
      const stopS = this.scheduleStopS;
      const travelToStop = stopS / this.scheduleSpeed;
      let s, moving = true;
      if (tau < travelToStop) {
        s = tau * this.scheduleSpeed;
      } else if (tau < travelToStop + this.scheduleDwell) {
        s = stopS;
        moving = false;
      } else {
        s = stopS + (tau - travelToStop - this.scheduleDwell) * this.scheduleSpeed;
        if (s > route.length) s = route.length;
      }
      const sample = sampleCommercialLoop(route, s, this._scheduleSample);
      const desired = Math.atan2(sample.hx, sample.hz);
      if (!this._scheduleHeadingInit) {
        this.heading = desired;
        this._scheduleHeadingInit = true;
      } else if (dt > 0) {
        this.heading = U.angleLerp(this.heading, desired,
          1 - Math.exp(-4.5 * Math.max(dt, 0.016)));
      }
      this.pos.x = sample.x;
      this.pos.z = sample.z;
      this.speed = moving ? this.scheduleSpeed : 0;
      this.group.position.x = sample.x;
      this.group.position.z = sample.z;
      this.group.rotation.y = this.heading;
      if (dt > 0 && this.group.visible) this.applyWaterMotion(dt);
    }

    // Port-to-port transit: sail a fixed sea route between the mainland port
    // and the island deep-water pier, dwelling at each end.
    beginTransit(route, offset) {
      this.transit = { route: route, index: Math.abs(offset | 0) % route.length, dir: 1, dwell: 0 };
      const p = route[this.transit.index];
      this.pos = { x: p.x, z: p.z };
      this.heading = 0;
      this.speed = this.kind === 'warship' ? U.randRange(rng, 8, 11) : U.randRange(rng, 5, 7);
      this.group.position.set(p.x, C.SEA_LEVEL + 0.22, p.z);
    }

    updateTransit(dt) {
      const t = this.transit, route = t.route;
      const target = route[t.index];
      const dx = target.x - this.pos.x, dz = target.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      if (t.dwell > 0) {
        t.dwell -= dt;
      } else if (dist > 5) {
        const desired = Math.atan2(dx, dz);
        this.heading = U.angleLerp(this.heading, desired, 1 - Math.exp(-1.6 * Math.max(dt, 0.016)));
        const step = Math.min(this.speed * dt, dist);
        const nx = this.pos.x + Math.sin(this.heading) * step;
        const nz = this.pos.z + Math.cos(this.heading) * step;
        // Same hard rule as the lane ships: hull footprint stays in water.
        if (this.footprintOk(nx, nz, this.heading, 0)) {
          this.pos.x = nx; this.pos.z = nz;
          this._stuckT = 0;
          this._skipT = 0;
        } else {
          this._stuckT += dt;
          this._skipT += dt;
          if (this._stuckT > 18) {
            // Long stall (e.g. grazing a headland the lane clips): creep
            // toward the deepest sampled water with a small shore slack,
            // then resume the route once clear.
            this.steerToOpenWater(dt);
            const ex = this.pos.x + Math.sin(this.heading) * this.speed * dt * 0.5;
            const ez = this.pos.z + Math.cos(this.heading) * this.speed * dt * 0.5;
            if (this.footprintOk(ex, ez, this.heading, -6)) {
              this.pos.x = ex; this.pos.z = ez;
            }
          } else {
            this.heading = U.angleLerp(this.heading, desired,
              1 - Math.exp(-3 * Math.max(dt, 0.016)));
          }
          if (this._skipT > 10) {
            this._skipT = 0;
            t.index = U.clamp(t.index + t.dir, 0, route.length - 1);
          }
        }
      } else if (t.index >= route.length - 1) {
        t.dwell = 18; t.dir = -1; t.index = route.length - 2;
      } else if (t.index <= 0) {
        t.dwell = 18; t.dir = 1; t.index = 1;
      } else {
        t.index += t.dir;
      }
      this.group.rotation.y = this.heading;
      this.applyWaterMotion(dt);
    }

    update(dt) {
      if (this.stolen) return;
      this.t += dt;
      if (this.scheduledCommercial) { this.updateScheduled(dt); return; }
      if (this.transit) { this.updateTransit(dt); return; }
      if (this.kind === 'ship') {
        if (this.shipState === 'roam') {
          this.roamTimer -= dt;
          if (this.roamTimer <= 0) {
            if (this.northReturn) {
              this.shipState = 'inboundNorth';
              this.northIndex = Math.max(1, (CC.northChannel || []).length - 2);
              this.northReturn = false;
            } else {
              this.shipState = 'inbound';
              this.routeIndex = 1;
              this.routeDir = 1;
            }
            this.speed = U.randRange(rng, 5, 7);
          }
        } else if (this.updateShip(dt)) {
          this.group.position.x = this.pos.x;
          this.group.position.z = this.pos.z;
          this.group.rotation.y = this.heading;
          this.applyWaterMotion(dt);
          return;
        }
      }
      // Look ahead and peel off toward open water before reaching the pier.
      // The detour is kept until the craft is past the obstacle, so it follows
      // a lane around the spur rather than bouncing off the pilings.
      const f0 = { x: Math.sin(this.heading), z: Math.cos(this.heading) };
      const pier = CC.Details && CC.Details.pierRect;
      if (pier && !this.pierAvoid) {
        const lx = this.pos.x + f0.x * 15, lz = this.pos.z + f0.z * 15;
        if (this.insidePier(lx, lz, 12) || this.insidePier(this.pos.x, this.pos.z, 9)) {
          this.pierAvoid = { side: this.pos.z <= pier.z ? -1 : 1, resume: this.heading };
          NPCSystem.pierAvoidances++;
        }
      }
      let heading = this.heading;
      if (this.pierAvoid && pier) {
        const resumeFx = Math.sin(this.pierAvoid.resume);
        const xDir = Math.abs(resumeFx) > 0.15 ? Math.sign(resumeFx)
          : (this.pos.x < pier.startX ? -1 : 1);
        const target = Math.atan2(xDir, this.pierAvoid.side);
        heading = U.angleLerp(heading, target,
          1 - Math.exp(-3.2 * Math.max(dt, 0.016)));
      }
      const f = { x: Math.sin(heading), z: Math.cos(heading) };
      const nx = this.pos.x + f.x * this.speed * dt;
      const nz = this.pos.z + f.z * this.speed * dt;
      const W = C.OUTER_BOUNDS || C.WORLD;
      // Far-from-shore rule for free traffic: centre keeps the full
      // clearance, and every hull sample stays in water well off the
      // beach line, so bows can never nose onto sand or land.
      const sampleMin = Math.max(2, this.clearance - this.halfLen);
      const ok = nx > W.minX + 6 && nx < W.maxX - 6 && nz > W.minZ + 6 && nz < W.maxZ - 6 &&
        marineDepth(nx, nz) < -this.clearance &&
        this.footprintOk(nx, nz, heading, sampleMin) &&
        !this.insidePier(nx, nz, 4);
      if (ok) {
        this.pos.x = nx; this.pos.z = nz;
        if (this.pierAvoid && pier) {
          const resumeFx = Math.sin(this.pierAvoid.resume);
          const clearZ = Math.abs(this.pos.z - pier.z) > pier.halfZ + 16;
          const movingAway = (resumeFx > 0.15 && this.pos.x > pier.startX + 14) ||
            (resumeFx < -0.15 && this.pos.x < pier.endX - 14) ||
            (Math.abs(resumeFx) <= 0.15 && (this.pos.x < pier.endX - 14 ||
              this.pos.x > pier.startX + 14));
          if (clearZ || movingAway) {
            this.heading = this.pierAvoid.resume;
            this.pierAvoid = null;
          } else {
            this.heading = heading;
          }
        } else {
          this.heading = heading;
        }
      } else if (marineDepth(this.pos.x, this.pos.z) > 0) {
        // Recovery (e.g. a stolen ship beached by the player): turn toward
        // the deepest sampled water and creep back off the beach.
        this.steerToOpenWater(dt);
        this.pos.x += Math.sin(this.heading) * this.speed * dt * 0.5;
        this.pos.z += Math.cos(this.heading) * this.speed * dt * 0.5;
      } else {
        if (this.pierAvoid && this.insidePier(nx, nz, 10)) {
          this.heading = Math.atan2(Math.sin(heading), this.pierAvoid.side);
        } else {
          // Blocked by the shore-clearance rule: steer for deeper water
          // instead of spinning randomly along the beach.
          this.steerToOpenWater(dt);
        }
      }
      this.group.position.x = this.pos.x;
      this.group.position.z = this.pos.z;
      this.group.rotation.y = this.heading;
      this.applyWaterMotion(dt);
    }

    setStolen(stolen) {
      this.stolen = !!stolen;
      this.group.visible = !this.stolen;
    }

    placeAt(x, z, heading) {
      this.pos.x = x; this.pos.z = z;
      this.heading = heading == null ? this.heading : heading;
      this.group.position.set(x, CC.RetroWater ? CC.RetroWater.waterYFor(x, z, this.t, 0.22) : C.SEA_LEVEL + 0.22, z);
      this.group.rotation.y = this.heading;
    }
  }

  // Police harbor launch built from the reusable PolizeiPatrolBoat module.
  // It patrols the bay/river mouth and pursues wanted suspects in or near the
  // water, firing tracers at high wanted levels and moving in to arrest
  // swimmers on foot.
  class PolicePatrolBoat {
    constructor(scene, index) {
      this.index = index;
      this.kind = 'police_boat';
      this.disabled = false;
      this.stolen = false;
      this.group = (typeof CC.createPolizeiPatrolBoat === 'function')
        ? CC.createPolizeiPatrolBoat({ name: 'PolicePatrolBoat' + index })
        : new THREE.Group();
      scene.add(this.group);
      this.route = [
        [-368, 92], [-392, 132], [-406, 178], [-412, 230],
        [-392, 268], [-350, 282], [-300, 274], [-240, 258],
        [-188, 246], [-236, 266], [-300, 276], [-356, 282],
        [-398, 238], [-406, 188], [-394, 138]
      ];
      this.routeIndex = index === 0 ? 0 : 7;
      this.routeDir = 1;
      this.pos = new THREE.Vector3();
      this.heading = 0;
      this.speed = 5;
      this.t = index * 4.3;
      this.phase = index * 1.7;
      this.fireCooldown = 1.0 + index * 0.8;
      this.active = false;
      this.pursuing = false;
      this._stuckT = 0;
      const p = this.route[this.routeIndex];
      this.pos.set(p[0], 0, p[1]);
      this.heading = 0;
      this.group.position.set(this.pos.x, 0, this.pos.z);
    }

    canNavigate(x, z) {
      const W = C.OUTER_BOUNDS || C.WORLD;
      if (x < W.minX + 6 || x > W.maxX - 6 || z < W.minZ + 6 || z > W.maxZ - 6) return false;
      if (CC.coast && CC.coast.isWater && !CC.coast.isWater(x, z)) return false;
      if (CC.coast && CC.coast.distanceToWater) {
        const shore = CC.coast.distanceToWater(x, z);
        // Negative means water. Stay a few metres off the shoreline inside
        // the baked map; the open gridded ocean is always navigable.
        const outside = x < C.ASSET_WORLD.minX - 8 || z > C.ASSET_WORLD.maxZ + 8 ||
          x > C.ASSET_WORLD.maxX + 8 || z < C.ASSET_WORLD.minZ - 8;
        if (!outside && shore > -3.2) return false;
      }
      const pier = CC.Details && CC.Details.pierRect;
      if (pier && x > pier.endX - 2 && x < pier.startX + 2 &&
          Math.abs(z - pier.z) < pier.halfZ + 2) return false;
      const zones = (CC.World && CC.World.noBoatZones) || [];
      for (let i = 0; i < zones.length; i++) {
        const zn = zones[i];
        if (Math.abs(x - zn.x) < (zn.hw || 20) + 2 &&
            Math.abs(z - zn.z) < (zn.hz || 20) + 2) return false;
      }
      return true;
    }

    update(dt, player, world, audio) {
      if (this.disabled) return;
      this.t += dt;
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
      const N = CC.NPCSystem;
      const wanted = N ? (N.wantedStars || 0) : 0;
      const px = player && player.pos ? player.pos.x : 0;
      const pz = player && player.pos ? player.pos.z : 0;
      const distPlayer = Math.hypot(px - this.pos.x, pz - this.pos.z);
      const playerOnWater = !!(player && player.pos && (
        (player.spec && (player.spec.water || player.spec.submarine)) ||
        player.isSwimming ||
        (CC.coast && CC.coast.isWater && CC.coast.isWater(px, pz))
      ));
      const harborDist = Math.hypot(px + 330, pz - 150);
      const pursue = !!(wanted >= 3 && player && !player.exploded && !player.isAircraft &&
        (playerOnWater || distPlayer < 85 || harborDist < 250) && distPlayer < 430);
      this.active = pursue;
      this.pursuing = pursue;
      const arrest = !!(N && N.arrest && N.arrest.active && N.arrest.officer === this);
      let targetPos = null;
      let targetSpeed = 6.2;
      let targetHeading = this.heading;
      if (arrest) {
        targetSpeed = 0;
        targetPos = { x: px, y: (player.pos.y || 0), z: pz };
        targetHeading = Math.atan2(px - this.pos.x, pz - this.pos.z);
      } else if (pursue) {
        targetPos = { x: px, y: (player.pos.y || 0.4), z: pz };
        targetHeading = Math.atan2(px - this.pos.x, pz - this.pos.z);
        targetSpeed = distPlayer < 22 ? Math.max(2.5, distPlayer * 0.45)
          : (wanted >= 5 ? 15.5 : 11.5);
      } else {
        let wp = this.route[this.routeIndex];
        if (!wp) { this.routeIndex = 0; wp = this.route[0]; }
        const dx = wp[0] - this.pos.x, dz = wp[1] - this.pos.z;
        if (Math.hypot(dx, dz) < 9) {
          this.routeIndex += this.routeDir;
          if (this.routeIndex >= this.route.length - 1) { this.routeIndex = this.route.length - 2; this.routeDir = -1; }
          else if (this.routeIndex < 1) { this.routeIndex = 1; this.routeDir = 1; }
          wp = this.route[this.routeIndex];
        }
        targetHeading = Math.atan2(wp[0] - this.pos.x, wp[1] - this.pos.z);
        targetSpeed = 6.0;
      }
      const turnK = 1 - Math.exp(-(pursue ? 2.2 : 1.25) * dt);
      this.heading = U.angleLerp(this.heading, targetHeading, turnK);
      this.speed = U.damp(this.speed, targetSpeed, 1.25, dt);

      const step = this.speed * dt;
      if (step > 0.0001) {
        let nx = this.pos.x + Math.sin(this.heading) * step;
        let nz = this.pos.z + Math.cos(this.heading) * step;
        if (this.canNavigate(nx, nz)) {
          this.pos.x = nx; this.pos.z = nz;
          this._stuckT = 0;
        } else {
          this._stuckT += dt;
          if (pursue) {
            // Slide along shoreline; if blocked, sample outward headings for
            // the deepest navigable water and turn there.
            let bestH = this.heading, bestD = -1;
            for (let k = 0; k < 12; k++) {
              const h = (k / 12) * Math.PI * 2;
              const sx = this.pos.x + Math.sin(h) * 16;
              const sz = this.pos.z + Math.cos(h) * 16;
              if (!this.canNavigate(sx, sz)) continue;
              const d = CC.coast && CC.coast.distanceToWater
                ? -CC.coast.distanceToWater(sx, sz) : 1;
              if (d > bestD) { bestD = d; bestH = h; }
            }
            this.heading = U.angleLerp(this.heading, bestH, 1 - Math.exp(-3 * dt));
          } else {
            this.routeIndex = U.clamp(this.routeIndex + this.routeDir, 0, this.route.length - 1);
            if (this.routeIndex <= 0 || this.routeIndex >= this.route.length - 1) this.routeDir *= -1;
            this.heading += Math.PI * 0.5 * dt;
          }
          if (this._stuckT > 4) {
            this._stuckT = 0;
            this.pos.x += Math.sin(this.heading) * step * 0.5;
            this.pos.z += Math.cos(this.heading) * step * 0.5;
          }
        }
      }

      this.group.position.set(this.pos.x, 0, this.pos.z);
      this.group.rotation.y = this.heading;
      if (this.group.userData && this.group.userData.update) {
        this.group.userData.setLightsEnabled(true);
        this.group.userData.setSirenEnabled(pursue);
        this.group.userData.update(dt, this.t, this.speed, targetPos);
      }

      if (pursue && player) {
        if (distPlayer < 115 && N.policeSeen) N.policeSeen();
        if (wanted >= 4 && distPlayer < 105 && this.fireCooldown <= 0 && N.policeFire) {
          this.fireCooldown = U.randRange(rng, 1.0, 1.85) / (wanted >= 6 ? 1.45 : 1);
          const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
          N.policeFire(
            this.pos.x + fx * 2.6, this.group.position.y + 1.35, this.pos.z + fz * 2.6,
            px, (player.pos.y || 0.6) + 0.8, pz,
            U.clamp(0.42 - distPlayer / 380, 0.16, 0.4)
          );
        }
        if (player.isPedestrian && wanted > 0 && distPlayer < 6.8 && !arrest &&
            N.beginArrest && !N.arrest.active && N.arrestCooldown <= 0 && !player.isSwimming) {
          this.heading = Math.atan2(px - this.pos.x, pz - this.pos.z);
          N.beginArrest(player, this);
        }
        if (!player.isPedestrian && distPlayer < 4.4 && this.speed > 3.5 && player.registerCrash) {
          player.registerCrash(17);
          this.speed *= 0.55;
        }
      }
    }
  }

  /* ---------- system ---------- */
  /* ---------- ground vehicle OBB collisions and spawn clearance ----------
     Axis-aligned parking-lot checks are not enough for cars on curved roads,
     so every ground vehicle publishes an oriented footprint from its visible
     normalized body size. A post-update pass resolves overlaps between
     traffic, police, buses, gang cars, parked vehicles, static lot cars and
     the player, while spawn placement rejects poses that already overlap. */
  let _staticVehicleColliders = null;
  let _staticVehicleListRef = null;
  let _staticVehicleCount = -1;
  const _spawnQuat = new THREE.Quaternion();
  const _spawnVec = new THREE.Vector3();

  function resetStaticVehicleColliderCache() {
    _staticVehicleColliders = null;
    _staticVehicleListRef = null;
    _staticVehicleCount = -1;
  }

  function getStaticVehicleColliders() {
    const list = CC.staticParkedCars || [];
    if (_staticVehicleColliders && _staticVehicleListRef === list &&
        _staticVehicleCount === list.length) return _staticVehicleColliders;
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const g = list[i];
      if (!g || !g.parent) continue;
      const col = g.userData && g.userData.vehicleCollision;
      if (!col) continue;
      g.updateWorldMatrix(true, false);
      g.getWorldPosition(_spawnVec);
      g.getWorldQuaternion(_spawnQuat);
      const f = new THREE.Vector3(0, 0, 1).applyQuaternion(_spawnQuat);
      const heading = Math.atan2(f.x, f.z);
      out.push({
        kind: 'static', group: g, x: _spawnVec.x, z: _spawnVec.z,
        heading: heading, hw: col.halfWidth, hl: col.halfLength,
        rad: Math.hypot(col.halfWidth, col.halfLength)
      });
    }
    _staticVehicleColliders = out;
    _staticVehicleListRef = list;
    _staticVehicleCount = list.length;
    return out;
  }

  // SAT test between two 2D oriented rectangles. Returns penetration depth
  // and a unit normal pointing from A toward B, or null when separated.
  function vehicleObbHit(a, b, margin) {
    const m = margin || 0;
    const ah = a.heading || 0, bh = b.heading || 0;
    const afx = Math.sin(ah), afz = Math.cos(ah);
    const arx = Math.cos(ah), arz = -Math.sin(ah);
    const bfx = Math.sin(bh), bfz = Math.cos(bh);
    const brx = Math.cos(bh), brz = -Math.sin(bh);
    const dx = b.x - a.x, dz = b.z - a.z;
    const ahw = a.hw + m, ahl = a.hl + m;
    const bhw = b.hw + m, bhl = b.hl + m;
    let minO = Infinity, nx = 0, nz = 0;
    // Axes: A right, A forward, B right, B forward.
    for (let k = 0; k < 4; k++) {
      let ax, az;
      if (k === 0) { ax = arx; az = arz; }
      else if (k === 1) { ax = afx; az = afz; }
      else if (k === 2) { ax = brx; az = brz; }
      else { ax = bfx; az = bfz; }
      const ra = ahw * Math.abs(arx * ax + arz * az) + ahl * Math.abs(afx * ax + afz * az);
      const rb = bhw * Math.abs(brx * ax + brz * az) + bhl * Math.abs(bfx * ax + bfz * az);
      const proj = Math.abs(dx * ax + dz * az);
      const overlap = ra + rb - proj;
      if (overlap <= 0) return null;
      if (overlap < minO) {
        minO = overlap;
        const sign = (dx * ax + dz * az) >= 0 ? 1 : -1;
        nx = ax * sign; nz = az * sign;
      }
    }
    return { overlap: minO, nx: nx, nz: nz };
  }

  function actorCollisionDims(obj, group) {
    const c = (obj && obj.visual && obj.visual.collision) ||
      (group && group.userData && group.userData.vehicleCollision);
    if (c && c.halfWidth > 0 && c.halfLength > 0) return c;
    const r = (obj && obj.visual && obj.visual.spec && obj.visual.spec.radius) || 1.5;
    return { halfWidth: r * 0.7, halfLength: r * 1.3, width: r * 1.4, length: r * 2.6 };
  }

  function spawnPoseClear(x, z, heading, hw, hl, margin, ignoreGroup) {
    // Military airbase grounds are off-limits to civilian vehicle spawning.
    if (CC.inAirbaseZone && CC.inAirbaseZone(x, z, 1)) return false;
    const m = margin == null ? 0.08 : margin;
    const cand = { x: x, z: z, heading: heading || 0, hw: hw, hl: hl };
    const statics = getStaticVehicleColliders();
    for (let i = 0; i < statics.length; i++) {
      const o = statics[i];
      if (ignoreGroup && o.group === ignoreGroup) continue;
      if (vehicleObbHit(cand, o, m)) return false;
    }
    const N = CC.NPCSystem;
    if (N) {
      const lists = [N.traffic, N.buses, N.policeCars, N.gangCars, N.parkedCars];
      for (let li = 0; li < lists.length; li++) {
        const list = lists[li];
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const a = list[i];
          if (!a || a.disabled || a.stolen || !a.group) continue;
          if (ignoreGroup && a.group === ignoreGroup) continue;
          const g = a.group;
          const ac = actorCollisionDims(a, g);
          if (vehicleObbHit(cand, {
            x: g.position.x, z: g.position.z, heading: g.rotation.y,
            hw: ac.halfWidth, hl: ac.halfLength
          }, m)) return false;
        }
      }
    }
    const G = CC.Game;
    if (G && G.vehicles) {
      const active = G.vehicles[G.activeKey];
      if (active && active.group && active.group !== ignoreGroup &&
          !active.isPedestrian && !active.isAircraft &&
          !(active.spec && (active.spec.water || active.spec.submarine)) &&
          active.pos && active.group.visible) {
        const ac = actorCollisionDims(active, active.group);
        if (vehicleObbHit(cand, {
          x: active.pos.x, z: active.pos.z, heading: active.heading || active.group.rotation.y,
          hw: ac.halfWidth, hl: ac.halfLength
        }, m)) return false;
      }
    }
    return true;
  }

  // Traffic only needs to respect scenery that genuinely blocks a carriageway.
  // Huge circle approximations for buildings/bus stops (and tunnel walls that
  // are intentionally oversized) used to shove cars off their spline and jam
  // the whole street; trees, rocks, barriers and exact boxed buildings remain
  // solid. Breakable FenceSystem panels are handled by smashBetween().
  function isTrafficSolidObstacle(o) {
    if (!o || o.disabled) return false;
    if (o.fencePanel) return false;
    const t = o.type || '';
    if (/fence/i.test(t)) return true;
    if (t === 'tree' || t === 'map edit tree' || t === 'palm') return true;
    if (t === 'rock' || t === 'dune') return true;
    if (t === 'coastalBarrier' || t === 'psxJerseyBarrier' || t === 'guardrail' ||
        t === 'gate' || t === 'refinery gate' || t === 'refinery barrier') return true;
    if (o.box && o.hx > 0 && o.hz > 0) return true;
    return false;
  }

  function resolveTrafficObstacleSlide(pos, oldX, oldZ, radius) {
    if (typeof CC.forEachNearbyObstacle !== 'function') return null;
    let hit = null;
    for (let pass = 0; pass < 2; pass++) {
      let moved = false;
      // Obstacles are indexed by their full bounding circle, so only the
      // local collision reach (plus swept-step margin) needs to be scanned.
      const stepDist = Math.hypot(pos.x - oldX, pos.z - oldZ);
      CC.forEachNearbyObstacle(pos.x, pos.z, radius + Math.max(3.5, stepDist + 1.5), function (o) {
        if (!isTrafficSolidObstacle(o)) return;
        if (o.y != null && Math.abs((pos.y || 0) - o.y) > 3.2) return;
        const minD = (o.box && o.hx > 0 && o.hz > 0 ? 0 : (o.r || 0.6)) + radius + 0.04;
        let nx, nz, pushX, pushZ;
        const vx = pos.x - oldX, vz = pos.z - oldZ;
        if (o.box && o.hx > 0 && o.hz > 0) {
          const minX = o.x - o.hx, maxX = o.x + o.hx;
          const minZ = o.z - o.hz, maxZ = o.z + o.hz;
          const cx = Math.max(minX, Math.min(pos.x, maxX));
          const cz = Math.max(minZ, Math.min(pos.z, maxZ));
          let dx = pos.x - cx, dz = pos.z - cz;
          let d = Math.hypot(dx, dz);
          if (d >= minD) return;
          if (d > 0.0001) {
            nx = dx / d; nz = dz / d;
            pushX = cx + nx * minD; pushZ = cz + nz * minD;
          } else {
            const dl = pos.x - minX, dr = maxX - pos.x;
            const db = pos.z - minZ, dt = maxZ - pos.z;
            const m = Math.min(dl, dr, db, dt);
            if (m === dl) { nx = -1; nz = 0; pushX = minX - minD; pushZ = pos.z; }
            else if (m === dr) { nx = 1; nz = 0; pushX = maxX + minD; pushZ = pos.z; }
            else if (m === db) { nx = 0; nz = -1; pushX = pos.x; pushZ = minZ - minD; }
            else { nx = 0; nz = 1; pushX = pos.x; pushZ = maxZ + minD; }
          }
        } else {
          let dx = pos.x - o.x, dz = pos.z - o.z;
          let d = Math.hypot(dx, dz);
          if (d >= minD) return;
          if (d < 0.0001) { dx = pos.x - oldX; dz = pos.z - oldZ; d = Math.hypot(dx, dz) || 1; }
          nx = dx / d; nz = dz / d;
          pushX = o.x + nx * minD; pushZ = o.z + nz * minD;
        }
        const inward = vx * nx + vz * nz;
        let slideX = 0, slideZ = 0;
        if (inward < 0) {
          slideX = vx - inward * nx;
          slideZ = vz - inward * nz;
          const slideLen = Math.hypot(slideX, slideZ);
          const maxSlide = Math.hypot(vx, vz);
          if (slideLen > maxSlide && slideLen > 0.0001) {
            slideX *= maxSlide / slideLen;
            slideZ *= maxSlide / slideLen;
          }
        }
        pos.x = pushX + slideX;
        pos.z = pushZ + slideZ;
        moved = true;
        if (!hit) hit = { obstacle: o, nx: nx, nz: nz };
      });
      if (!moved) break;
    }
    return hit;
  }

  // Nudge road-following actors by a world-space push while keeping their
  // road graph state consistent for the next update.
  function nudgeTrafficActor(t, dx, dz) {
    const road = t.road;
    if (!road || !(road._length > 0)) {
      t.group.position.x += dx; t.group.position.z += dz;
      return;
    }
    const p = CC.sampleRoad(road, t.s, t._colSmp || (t._colSmp = {}));
    const dir = t.dir || 1;
    const tx = p.dx * dir, tz = p.dz * dir;
    const rx = -tz, rz = tx;
    let alongF = dx * tx + dz * tz;
    // Never shove a road car backwards along its own lane; stagger it
    // sideways or nudge it forward instead so it never looks like reverse.
    if (alongF < 0) alongF = 0;
    const lat = dx * rx + dz * rz;
    const len = road._length;
    const nextS = t.s + alongF * dir;
    t.s = ((nextS % len) + len) % len;
    const laneMax = Math.max(0.8, road.width * 0.5 - t.radius - 0.35);
    t.laneOffset = U.clamp((t.laneOffset || 0) + lat, -laneMax, laneMax);
    t.laneTarget = t.laneOffset;
    t.lane = t.laneOffset;
    t._laneInit = false;
    t.group.position.x += tx * alongF + rx * lat;
    t.group.position.z += tz * alongF + rz * lat;
  }

  function nudgePoliceActor(pol, dx, dz) {
    if (pol.mode === 'chase' && pol.pos) {
      pol.pos.x += dx; pol.pos.z += dz;
      pol.group.position.copy(pol.pos);
      return;
    }
    const road = pol.road;
    if (!road || !(road._length > 0)) {
      pol.pos.x += dx; pol.pos.z += dz; pol.group.position.copy(pol.pos);
      return;
    }
    const p = CC.sampleRoad(road, pol.s, pol._colSmp || (pol._colSmp = {}));
    const dir = pol.dir || 1;
    const tx = p.dx * dir, tz = p.dz * dir;
    const rx = -tz, rz = tx;
    const along = (dx * tx + dz * tz) * dir;
    const lat = dx * rx + dz * rz;
    const len = road._length;
    pol.s = ((pol.s + along) % len + len) % len;
    const laneMax = Math.max(0.8, road.width * 0.5 - pol.radius - 0.25);
    pol.lane = U.clamp((pol.lane || 2.7) + lat, -laneMax, laneMax);
    if (typeof pol.setRoadPose === 'function') pol.setRoadPose();
  }

  function nudgeBusActor(bus, dx, dz) {
    const route = bus.route;
    if (!route || !route.length || !(route.length > 0)) {
      bus.group.position.x += dx; bus.group.position.z += dz;
      return;
    }
    const p = bus.sampleRoute();
    const ds = dx * p.dx + dz * p.dz;
    const len = route.length;
    bus.pathPos = ((bus.pathPos + ds) % len + len) % len;
    bus.group.position.x += dx;
    bus.group.position.z += dz;
  }

  function applyVehiclePush(actor, dx, dz) {
    actor.x += dx; actor.z += dz;
    if (actor.kind === 'player') {
      actor.ref.pos.x += dx; actor.ref.pos.z += dz;
    } else if (actor.kind === 'traffic') {
      nudgeTrafficActor(actor.ref, dx, dz);
    } else if (actor.kind === 'police') {
      nudgePoliceActor(actor.ref, dx, dz);
    } else if (actor.kind === 'bus') {
      nudgeBusActor(actor.ref, dx, dz);
    } else if (actor.group) {
      actor.group.position.x += dx;
      actor.group.position.z += dz;
    }
  }

  function dampCollidedActor(actor) {
    if (!actor.dynamic) return;
    const r = actor.ref;
    if (actor.kind === 'player') {
      r.speed *= 0.58;
      if (r.latVel != null) r.latVel *= 0.45;
    } else if (actor.kind === 'traffic') {
      r.speed *= 0.62;
    } else if (actor.kind === 'police') {
      r.speed *= 0.7;
    } else if (actor.kind === 'bus') {
      r.speed *= 0.82;
    }
  }

  /* ---------- walking NPC collisions against cars, people and animals ----
     Static scenery is already handled by CC.resolveObstacleSlide inside each
     walker's update. This pass adds the dynamic solids that move every frame:
     ground vehicles, the player on foot, other pedestrians, soldiers/guards
     and roaming animals. It runs after all actors have moved and before the
     frame is rendered, so walkers bump/slide around them instead of clipping
     through. */
  const _dynamicWalkers = [];
  const _walkerVehicles = [];
  // Reusable spatial grids for the per-frame dynamic collision pass. Grids
  // are anchored to the player (walkers are already culled to a 220 m radius).
  const WALK_GRID_CELL = 6;
  const WALK_GRID_HALF = 222;
  const WALK_GRID_N = Math.ceil((WALK_GRID_HALF * 2) / WALK_GRID_CELL);
  const WALK_GRID_HEAD = new Int32Array(WALK_GRID_N * WALK_GRID_N);
  let _walkerGridNext = new Int32Array(512);
  const CAR_GRID_CELL = 8;
  const CAR_GRID_HALF = 234;
  const CAR_GRID_N = Math.ceil((CAR_GRID_HALF * 2) / CAR_GRID_CELL);
  const CAR_GRID_HEAD = new Int32Array(CAR_GRID_N * CAR_GRID_N);
  let _carGridNext = new Int32Array(512);

  function collectWalkerVehicles(sys, player, out) {
    out.length = 0;
    const px = player && player.pos ? player.pos.x : 0;
    const pz = player && player.pos ? player.pos.z : 0;
    const maxCarD2 = 232 * 232;
    function addCar(x, z, heading, hw, hl, y, isBus) {
      if (!isFinite(x) || !isFinite(z) || !(hw > 0) || !(hl > 0)) return;
      const cdx = x - px, cdz = z - pz;
      if (cdx * cdx + cdz * cdz > maxCarD2) return;
      const h = heading || 0;
      const c = Math.cos(h), s = Math.sin(h);
      out.push({
        x: x, z: z, y: isFinite(y) ? y : 0, c: c, s: s,
        hw: hw, hl: hl, rad: Math.hypot(hw, hl), isBus: !!isBus
      });
    }
    // Player's current ground vehicle (if driving).
    if (player && !player.isPedestrian && !player.isAircraft && !player.isFpv &&
        !(player.spec && (player.spec.water || player.spec.submarine)) &&
        !player.exploded && player.group && player.group.visible && player.pos) {
      const pc = actorCollisionDims(player, player.group);
      addCar(player.pos.x, player.pos.z,
        player.heading != null ? player.heading : player.group.rotation.y,
        pc.halfWidth, pc.halfLength, player.pos.y);
    }
    function addList(list, useActorPos, isBus) {
      if (!list) return;
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        if (!a || a.disabled || a.stolen || !a.group) continue;
        const g = a.group;
        if (g.parent == null) continue;
        const c = actorCollisionDims(a, g);
        const x = useActorPos && a.pos ? a.pos.x : g.position.x;
        const z = useActorPos && a.pos ? a.pos.z : g.position.z;
        const h = useActorPos && a.heading != null ? a.heading : g.rotation.y;
        addCar(x, z, h, c.halfWidth, c.halfLength, g.position.y, isBus);
      }
    }
    addList(sys.traffic, false);
    addList(sys.gangCars, false);
    addList(sys.policeCars, true);
    addList(sys.buses, false, true);
    addList(sys.parkedCars, false);
    const islandVehicles = (CC.World && CC.World.islandVehicles) || [];
    for (let i = 0; i < islandVehicles.length; i++) {
      const iv = islandVehicles[i];
      if (!iv || !iv.group || iv.group.parent == null || iv.disabled) continue;
      const ix = isFinite(iv.x) ? iv.x : iv.group.position.x;
      const iz = isFinite(iv.z) ? iv.z : iv.group.position.z;
      const iy = isFinite(iv.y) ? iv.y : iv.group.position.y;
      const ih = isFinite(iv.heading) ? iv.heading : iv.group.rotation.y;
      addCar(ix, iz, ih, iv.hw, iv.hl, iy);
    }
    const statics = getStaticVehicleColliders();
    for (let i = 0; i < statics.length; i++) {
      const st = statics[i];
      if (st.group && st.group.parent == null) continue;
      addCar(st.x, st.z, st.heading, st.hw, st.hl,
        st.group ? st.group.position.y : 0);
    }
    return out;
  }

  function collectDynamicWalkers(sys, player, out) {
    out.length = 0;
    const px = player && player.pos ? player.pos.x : 0;
    const pz = player && player.pos ? player.pos.z : 0;
    const maxD2 = 220 * 220;
    function near(x, z) {
      const dx = x - px, dz = z - pz;
      return dx * dx + dz * dz <= maxD2;
    }
    function addWalker(x, z, y, r, vec, obj, group, flags) {
      if (!isFinite(x) || !isFinite(z) || !(r > 0)) return;
      if (!near(x, z)) return;
      out.push({
        x: x, z: z, y: isFinite(y) ? y : 0, r: r,
        vec: vec || null, obj: obj || null, group: group || null,
        pairWeight: flags && flags.pairWeight != null ? flags.pairWeight : 1,
        vehicleSolid: !(flags && flags.vehicleSolid === false)
      });
    }
    // Player pedestrian: solid for NPCs so they walk around the player rather
    // than through them, but don't change the player's own movement/collision.
    if (player && player.isPedestrian && player.group && player.group.visible &&
        player.pos && !player.isSwimming && near(player.pos.x, player.pos.z)) {
      out.push({
        x: player.pos.x, z: player.pos.z, y: player.pos.y, r: 0.46,
        vec: player.pos, obj: null, group: player.group || null,
        pairWeight: 0, vehicleSolid: false, player: true
      });
    }
    // Townsfolk, workers, cops, escorts, dogs, critters, etc.
    const peds = sys.pedestrians || [];
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      if (!p || p.disposed || p.inVehicle || p.abducted || p._crimeDown) continue;
      if (!p.position || !p.group || p.group.visible === false) continue;
      // Scripted hooker boarding/exit paths intentionally cross the car body.
      if (p.hookerScript) continue;
      if (p.isRoach && p.inFlight) continue;
      const r = p.role === 'dog' ? 0.32 : (p.isRoach ? 0.42 : 0.42);
      addWalker(p.position.x, p.position.z, p.position.y, r,
        p.position, null, p.group, { pairWeight: 1 });
    }
    const dogs = sys.dogs || [];
    for (let i = 0; i < dogs.length; i++) {
      const d = dogs[i];
      if (!d || !d.position || !d.group || d.group.visible === false) continue;
      addWalker(d.position.x, d.position.z, d.position.y, 0.32,
        d.position, null, d.group, { pairWeight: 1 });
    }
    const critters = sys.critters || [];
    for (let i = 0; i < critters.length; i++) {
      const c = critters[i];
      if (!c || !c.position || !c.group || c.group.visible === false) continue;
      addWalker(c.position.x, c.position.z, c.position.y, 0.24,
        c.position, null, c.group, { pairWeight: 1 });
    }
    const gators = sys.alligators || [];
    for (let i = 0; i < gators.length; i++) {
      const g = gators[i];
      if (!g || !g.group || g.group.visible === false) continue;
      if (!isFinite(g.x) || !isFinite(g.z)) continue;
      addWalker(g.x, g.z, g.group.position.y, 0.72,
        null, g, g.group, { pairWeight: 1 });
    }
    // Marching soldiers and base/refinery guards.
    const soldiers = sys.soldiers || [];
    for (let i = 0; i < soldiers.length; i++) {
      const s = soldiers[i];
      if (!s || !s.group || s.group.visible === false || s.staged) continue;
      if (!isFinite(s.x) || !isFinite(s.z)) continue;
      addWalker(s.x, s.z, s.group.position.y, 0.45,
        null, s, s.group, { pairWeight: 1 });
    }
    // Scripted island soldiers (parade marchers, perimeter patrols) that are
    // updated by NeonCityIsland rather than NPCSystem.
    const islandWalkers = (CC.World && CC.World.islandWalkers) || [];
    for (let i = 0; i < islandWalkers.length; i++) {
      const iw = islandWalkers[i];
      if (!iw || !iw.group || iw.group.parent == null || iw.group.visible === false) continue;
      if (!isFinite(iw.x) || !isFinite(iw.z)) continue;
      const iwy = isFinite(iw.y) ? iw.y : iw.group.position.y;
      // The island updater owns group placement (including nested/rotated
      // facility transforms); collision pushes are synced through `iw`.
      addWalker(iw.x, iw.z, iwy, iw.radius || 0.45,
        iw, null, null, { pairWeight: 1 });
    }
    // Farm animals wander their pen (world positions on their groups).
    const farm = (CC.Details && CC.Details.farmAnimals) || [];
    for (let i = 0; i < farm.length; i++) {
      const a = farm[i];
      if (!a || !a.group || a.group.parent == null) continue;
      const p = a.group.position;
      addWalker(p.x, p.z, p.y, 0.62,
        p, null, null, { pairWeight: 1 });
    }
    // Wild animals (foxes, rabbits, deer, etc.) from the animal system.
    const wild = (CC.AnimalSystem && CC.AnimalSystem.animals) || [];
    for (let i = 0; i < wild.length; i++) {
      const a = wild[i];
      if (!a || !a.alive || !a.pos || !a.group || a.group.visible === false) continue;
      addWalker(a.pos.x, a.pos.z, a.group.position.y,
        a.colliderRadius || 0.42, a.pos, null, a.group, { pairWeight: 1 });
    }
  }

  // Push a walker's circle out of an oriented vehicle footprint.
  function resolveWalkerVehicle(w, car) {
    const dx = w.x - car.x, dz = w.z - car.z;
    const lx = dx * car.c - dz * car.s;
    const lz = dx * car.s + dz * car.c;
    const hw = car.hw, hl = car.hl;
    const cx = lx < -hw ? -hw : (lx > hw ? hw : lx);
    const cz = lz < -hl ? -hl : (lz > hl ? hl : lz);
    let ox = lx - cx, oz = lz - cz;
    const r = w.r + 0.04;
    const d2 = ox * ox + oz * oz;
    if (d2 >= r * r) return false;
    let plx, plz;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      const nx = ox / d, nz = oz / d;
      plx = cx + nx * r;
      plz = cz + nz * r;
    } else {
      const dl = lx + hw, dr = hw - lx, db = lz + hl, df = hl - lz;
      const m = Math.min(dl, dr, db, df);
      if (m === dl) { plx = -hw - r; plz = lz; }
      else if (m === dr) { plx = hw + r; plz = lz; }
      else if (m === db) { plx = lx; plz = -hl - r; }
      else { plx = lx; plz = hl + r; }
    }
    w.x = car.x + plx * car.c + plz * car.s;
    w.z = car.z - plx * car.s + plz * car.c;
    return true;
  }

  function resolveDynamicWalkerCollisions(sys, player) {
    const cars = collectWalkerVehicles(sys, player, _walkerVehicles);
    const walkers = _dynamicWalkers;
    collectDynamicWalkers(sys, player, walkers);
    if (!walkers.length) return;
    const px = player && player.pos ? player.pos.x : 0;
    const pz = player && player.pos ? player.pos.z : 0;
    for (let iter = 0; iter < 2; iter++) {
      let moved = false;

      // Walkers vs vehicles using an oriented footprint grid.
      if (cars.length) {
        CAR_GRID_HEAD.fill(-1);
        if (_carGridNext.length < cars.length) {
          _carGridNext = new Int32Array(Math.max(cars.length, _carGridNext.length * 2));
        }
        for (let j = 0; j < cars.length; j++) {
          const c = cars[j];
          let ix = Math.floor((c.x - px + CAR_GRID_HALF) / CAR_GRID_CELL);
          let iz = Math.floor((c.z - pz + CAR_GRID_HALF) / CAR_GRID_CELL);
          if (ix < 0) ix = 0; else if (ix >= CAR_GRID_N) ix = CAR_GRID_N - 1;
          if (iz < 0) iz = 0; else if (iz >= CAR_GRID_N) iz = CAR_GRID_N - 1;
          const cell = iz * CAR_GRID_N + ix;
          _carGridNext[j] = CAR_GRID_HEAD[cell];
          CAR_GRID_HEAD[cell] = j;
        }
        for (let i = 0; i < walkers.length; i++) {
          const w = walkers[i];
          const skipPlayerVehiclePush = !!(w.player && CC.Game && CC.Game.entryAnim);
          let ix = Math.floor((w.x - px + CAR_GRID_HALF) / CAR_GRID_CELL);
          let iz = Math.floor((w.z - pz + CAR_GRID_HALF) / CAR_GRID_CELL);
          if (ix < 0 || ix >= CAR_GRID_N || iz < 0 || iz >= CAR_GRID_N) continue;
          const x0 = ix > 0 ? ix - 1 : 0, x1 = ix < CAR_GRID_N - 1 ? ix + 1 : ix;
          const z0 = iz > 0 ? iz - 1 : 0, z1 = iz < CAR_GRID_N - 1 ? iz + 1 : iz;
          for (let cz = z0; cz <= z1; cz++) {
            const row = cz * CAR_GRID_N;
            for (let cx = x0; cx <= x1; cx++) {
              let j = CAR_GRID_HEAD[row + cx];
              while (j !== -1) {
                const c = cars[j];
                j = _carGridNext[j];
                // City buses are solid to the player on foot too; other vehicles
                // keep their existing player-pedestrian handling.
                if (!w.vehicleSolid && !(w.player && c.isBus && !skipPlayerVehiclePush)) continue;
                if (Math.abs(w.y - c.y) > 2.6) continue;
                const dx = w.x - c.x, dz = w.z - c.z;
                const rr = c.rad + w.r + 0.04;
                if (dx * dx + dz * dz > rr * rr) continue;
                if (resolveWalkerVehicle(w, c)) moved = true;
              }
            }
          }
        }
      }

      // Walkers vs other walkers (circle separation). The player has weight 0
      // so NPCs move out of the player's space instead of shifting the player.
      WALK_GRID_HEAD.fill(-1);
      if (_walkerGridNext.length < walkers.length) {
        _walkerGridNext = new Int32Array(Math.max(walkers.length, _walkerGridNext.length * 2));
      }
      for (let i = 0; i < walkers.length; i++) {
        const w = walkers[i];
        let ix = Math.floor((w.x - px + WALK_GRID_HALF) / WALK_GRID_CELL);
        let iz = Math.floor((w.z - pz + WALK_GRID_HALF) / WALK_GRID_CELL);
        if (ix < 0) ix = 0; else if (ix >= WALK_GRID_N) ix = WALK_GRID_N - 1;
        if (iz < 0) iz = 0; else if (iz >= WALK_GRID_N) iz = WALK_GRID_N - 1;
        const cell = iz * WALK_GRID_N + ix;
        _walkerGridNext[i] = WALK_GRID_HEAD[cell];
        WALK_GRID_HEAD[cell] = i;
      }
      for (let i = 0; i < walkers.length; i++) {
        const a = walkers[i];
        let ix = Math.floor((a.x - px + WALK_GRID_HALF) / WALK_GRID_CELL);
        let iz = Math.floor((a.z - pz + WALK_GRID_HALF) / WALK_GRID_CELL);
        if (ix < 0 || ix >= WALK_GRID_N || iz < 0 || iz >= WALK_GRID_N) continue;
        const x0 = ix > 0 ? ix - 1 : 0, x1 = ix < WALK_GRID_N - 1 ? ix + 1 : ix;
        const z0 = iz > 0 ? iz - 1 : 0, z1 = iz < WALK_GRID_N - 1 ? iz + 1 : iz;
        for (let cz = z0; cz <= z1; cz++) {
          const row = cz * WALK_GRID_N;
          for (let cx = x0; cx <= x1; cx++) {
            let j = WALK_GRID_HEAD[row + cx];
            while (j !== -1) {
              const next = _walkerGridNext[j];
              if (j > i) {
                const b = walkers[j];
                const wsum = a.pairWeight + b.pairWeight;
                if (wsum > 0 && Math.abs(a.y - b.y) <= 2.2) {
                  let dx = b.x - a.x, dz = b.z - a.z;
                  const minD = a.r + b.r;
                  const d2 = dx * dx + dz * dz;
                  if (d2 < minD * minD) {
                    let d = Math.sqrt(d2);
                    if (d < 1e-4) {
                      const ang = ((i * 37 + j * 91) % 360) * Math.PI / 180;
                      dx = Math.cos(ang); dz = Math.sin(ang); d = 1;
                    }
                    const nx = dx / d, nz = dz / d;
                    const overlap = minD - d;
                    const wa = a.pairWeight / wsum, wb = b.pairWeight / wsum;
                    a.x -= nx * overlap * wa;
                    a.z -= nz * overlap * wa;
                    b.x += nx * overlap * wb;
                    b.z += nz * overlap * wb;
                    moved = true;
                  }
                }
              }
              j = next;
            }
          }
        }
      }
      if (!moved) break;
    }
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      if (w.vec) {
        w.vec.x = w.x; w.vec.z = w.z;
        if (typeof w.vec.onCollisionSync === 'function') w.vec.onCollisionSync(w.x, w.z);
      }
      if (w.obj) { w.obj.x = w.x; w.obj.z = w.z; }
      if (w.group) { w.group.position.x = w.x; w.group.position.z = w.z; }
    }
  }

  const NPCSystem = (CC.NPCSystem = {
    traffic: [],
    buses: [],
    busRoute: null,
    busStopsServed: 0,
    busBoardings: 0,
    busAlightings: 0,
    amusementPatrons: 0,
    businessPatrons: 0,
    beaconCustomer: null,
    amusementWorkers: 0,
    amusementDogs: 0,
    boardwalkWalkers: 0,
    pierWalkers: 0,
    pierFishers: 0,
    policeCars: [],
    policeHelicopters: [],
    policeBoats: [],
    parkedCars: [],
    pedestrians: [],
    dogs: [],
    critters: [],
    birds: [],
    ducks: [],
    alligators: [],
    platoons: [],
    soldiers: [],
    airportGuards: [],
    airDefenseGuards: [],
    aerodromeGuards: [],
    refineryGuards: [],
    cartelGuards: [],
    platoonDepartures: 0,
    platoonReturns: 0,
    recklessEvents: 0,
    soldierAvoidances: 0,
    recklessCrashes: 0,
    pedestriansRunOff: 0,
    recklessMessageCooldown: 0,
    aircraft: [],
    watercraft: [],
    pierAvoidances: 0,
    drones: [],
    droneCrashes: 0,
    dronesShotDown: 0,
    airDefense: null,

    // Cross-world / player bridge: launch real Coastal Cruise Shahed-136
    // drones from Neon City Island. New system: 3 drones launch sequentially
    // from runway, circle island, form up, then fly to main map in formation.
    launchShahed(options) {
      const o = options || {};
      const scene = this.scene || (CC.Game && CC.Game.scene);
      if (!scene) return [];
      
      // New formation system always launches 3 drones as a squadron
      const count = 3;
      
      // Clear any previous squadron so stale drones cannot remain parked on
      // the island or inflate the formation roster.
      for (let oldIdx = 0; oldIdx < this.drones.length; oldIdx++) {
        const old = this.drones[oldIdx];
        if (old && old.group && old.group.parent) old.group.parent.remove(old.group);
      }
      this.drones.length = 0;

      // Reset formation manager for new squadron
      if (shahedFormation) shahedFormation.reset();
      
      const created = [];
      for (let i = 0; i < count; i++) {
        const index = this.drones.length;
        const d = new ShahedDrone(scene, index);
        d.launchOrder = i;  // determines launch sequence and formation position
        this.drones.push(d);
        created.push(d);
      }
      
      if (CC.Game && CC.Game.showMessage) {
        CC.Game.showMessage('SHARED-136 SQUADRON — 3 LAUNCHING FROM NEON CITY ISLAND', 3.5);
      }
      return created;
    },

    // Spawn a stealable, solid parked vehicle at an exact world pose.
    spawnParkedCar(scene, x, z, heading, kind, color) {
      if (!CC.VehicleFactory || !isFinite(x) || !isFinite(z)) return null;
      if (CC.inAirbaseZone && CC.inAirbaseZone(x, z, 1)) return null;
      const sc = scene || this.scene || (CC.Game && CC.Game.scene);
      if (!sc) return null;
      const car = new ParkedCar(sc, x, z, heading || 0, kind || 'car', color);
      this.parkedCars.push(car);
      return car;
    },

    // Spawn a Wehrmacht/other scripted guard on a world-space route.
    spawnCartelGuard(scene, route, groupName) {
      const sc = scene || this.scene || (CC.Game && CC.Game.scene);
      if (!sc || !route) return null;
      const opts = Object.assign({}, route, {
        groupName: groupName || route.groupName || 'CartelGuard'
      });
      const guard = new AirportGuard(sc, opts, this.cartelGuards.length);
      this.cartelGuards.push(guard);
      this.soldiers.push(guard);
      return guard;
    },

    // Beach stroller/dog spawner for the NE causeway beach: patrons wander
    // a home radius around (x,z) pinned to deckY (the sand shelf above sea
    // level); pass role 'dog' + owner ped to trail a dog behind a walker.
    spawnBeachPedestrian(scene, x, z, deckY, spread, role, ownerPed) {
      const sc = scene || this.scene || (CC.Game && CC.Game.scene);
      if (!sc || !isFinite(x) || !isFinite(z)) return null;
      const owner = ownerPed || { x: x, z: z, spread: spread || 16, deckY: deckY, beachShelf: true };
      if (!owner.beachShelf) owner.beachShelf = true;
      const ped = new Pedestrian(sc, x, z, role || 'patron', owner);
      ped.beachShelf = true;
      this.pedestrians.push(ped);
      return ped;
    },
    escortPickups: 0,
    privateMoments: 0,
    hookerDates: 0,
    companion: null,
    hookerState: {
      phase: 'idle', ped: null, vehicle: null, t: 0, timer: 0,
      dwell: 0, door: 0, locationType: null, lineShown: false,
      checkTimer: 0, cachedLocation: null, duration: 15, exitingPaid: false
    },
    lastHookerLine: '',
    gangCars: [],
    _trafficCtx: { drivers: [], soldiers: [], pedestrians: [] },
    _chaseTimer: 0,
    gangCrimes: 0,
    gangCarJackings: 0,
    gangMessageCooldown: 0,
    shots: [],
    // Reusable tracer lines: gunfire used to allocate a BufferGeometry and a
    // material per shot (and dispose them 0.1 s later), which churns GC and
    // GPU buffers during firefights. Pooled lines keep their buffers hot.
    _shotPool: [],
    _shotLine() {
      let line = this._shotPool.pop();
      if (line) return line;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      line = new THREE.Line(geo, new THREE.LineBasicMaterial({
        color: 0xffe9a8, transparent: true, opacity: 0.95, depthWrite: false, fog: false
      }));
      line.renderOrder = 12;
      line.frustumCulled = false;
      return line;
    },
    _makeTracer(x, y, z, tx, ty, tz, colorHex, life) {
      const line = this._shotLine();
      line.material.color.setHex(colorHex);
      const arr = line.geometry.attributes.position.array;
      arr[0] = x; arr[1] = y; arr[2] = z;
      arr[3] = tx; arr[4] = ty; arr[5] = tz;
      line.geometry.attributes.position.needsUpdate = true;
      line.geometry.computeBoundingSphere();
      this.effects.add(line);
      this.shots.push({ line: line, life: life, max: life });
    },
    stolenCar: null,
    currentPlayer: null,
    wanted: false,
    wantedStars: 0,
    wantedGainCooldown: 0,
    STAR_COOLDOWN: 12,
    arrestCooldown: 0,
    // Walking cops start a short struggle instead of booking someone instantly.
    arrest: {
      active: false, time: 0, duration: 0, escape: 0, progress: 0,
      required: 1, cooldown: 0, officer: null, player: null,
      lastDir: 0, lastPush: 0
    },
    arrestAttempts: 0,
    arrestEscapes: 0,
    crimeTimer: 0,
    evadeTimer: 0,
    policeSighting: false,
    MAX_WANTED_STARS: 6,
    EVADE_SECONDS: 60,
    _pendingReports: [],

    setWantedStars(stars) {
      const next = U.clamp(Math.round(stars), 0, this.MAX_WANTED_STARS);
      const changed = next !== this.wantedStars;
      this.wantedStars = next;
      this.wanted = next > 0;
      if (next > 0) {
        this.evadeTimer = 0;
        this.crimeTimer = this.EVADE_SECONDS;
      } else {
        this.crimeTimer = 0;
        this.evadeTimer = 0;
        this.wantedGainCooldown = 0;
      }
      if (changed && CC.Game && CC.Game.updateWantedHud) CC.Game.updateWantedHud();
      return changed;
    },

    reportCrime(reason, opts) {
      if (!reason || this.arrestCooldown > 0) return;
      opts = opts || {};
      if (opts.delay) { this.reportCrimeDelayed(reason, opts.delay); return; }
      // Cop crimes (instant) escalate immediately and ignore the gain
      // cooldown; everything else opens at one star and trickles up.
      let stars;
      if (opts.instant) {
        stars = Math.min(this.MAX_WANTED_STARS, this.wantedStars === 0 ? 2 : this.wantedStars + 1);
      } else {
        stars = this.wantedStars > 0 ? this.wantedStars : 1;
        if (this.wantedStars > 0 && this.wantedGainCooldown <= 0) stars += 1;
      }
      if (stars > this.wantedStars) {
        this.setWantedStars(stars);
        this.wantedGainCooldown = this.STAR_COOLDOWN + (stars - 1) * 3;
      }
      this.evadeTimer = 0;
      if (CC.Game && CC.Game.showMessage) {
        CC.Game.showMessage(reason + ' — ' + this.wantedStars + '★ wanted', 3);
      }
    },

    // Delayed reports (car theft, civilian crimes): the star only lands
    // after the delay, so a quiet getaway usually keeps the slate clean
    // for a while. Pending reports are dropped by clearWanted().
    reportCrimeDelayed(reason, delay) {
      if (!reason || this.arrestCooldown > 0) return;
      if (!this._pendingReports) this._pendingReports = [];
      for (const p of this._pendingReports) {
        if (p.reason === reason) { p.t = Math.min(p.t, delay); return; }
      }
      this._pendingReports.push({ reason: reason, t: delay });
    },

    policeSeen() {
      if (!this.wanted) return;
      this.policeSighting = true;
      this.evadeTimer = 0;
    },

    policeFire(x, y, z, tx, ty, tz, chance) {
      if (!this.effects || !this.wanted) return;
      const spread = 2.2;
      const ex = tx + (Math.random() - 0.5) * spread;
      const ey = ty + (Math.random() - 0.5) * spread * 0.8;
      const ez = tz + (Math.random() - 0.5) * spread;
      this._makeTracer(x, y, z, ex, ey, ez, 0xffe9a8, 0.12);
      if (CC.Audio && CC.Audio.gunshot) CC.Audio.gunshot();

      const player = this.currentPlayer;
      if (player && Math.random() < (chance == null ? 0.3 : chance)) {
        if (player.registerCrash && player.spec && !player.spec.water && !player.isAircraft) {
          player.registerCrash(12);
        }
        if (CC.Game && CC.Game.bulletHit) CC.Game.bulletHit();
      }
    },

    policeMissileImpact(pos, opts) {
      if (!pos || !isFinite(pos.x)) return;
      const radius = opts && opts.radius ? Number(opts.radius) : 8;
      const player = this.currentPlayer || (CC.Game && CC.Game.vehicles && CC.Game.vehicles[CC.Game.activeKey]);
      if (!player || !player.pos) return;
      const dx = player.pos.x - pos.x;
      const dy = (player.pos.y || 0) - (pos.y || 0);
      const dz = player.pos.z - pos.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist > radius) return;
      const k = 1 - dist / radius;
      const nx = dist > 0.001 ? dx / dist : 1;
      const nz = dist > 0.001 ? dz / dist : 0;
      if (player.registerCrash) player.registerCrash(20 + 24 * k);
      if (player.isPedestrian) {
        if (CC.Game && CC.Game.bulletHit) CC.Game.bulletHit();
      } else {
        try {
          player.pos.x += nx * k * 1.6;
          player.pos.z += nz * k * 1.6;
          player.speed *= 0.55;
          if (player.latVel != null) player.latVel += (Math.random() - 0.5) * 7 * k;
        } catch (e) {}
      }
      if (CC.Game && CC.Game.showMessage) CC.Game.showMessage('Helicopter missile impact!', 1.7);
      if (CC.Audio && CC.Audio.explosion) CC.Audio.explosion();
    },

    nearestParkedCar(pos, radius) {
      let best = null, bestD = radius == null ? 4.8 : radius;
      for (let i = 0; i < this.parkedCars.length; i++) {
        const car = this.parkedCars[i];
        if (car.stolen) continue;
        const d = U.distance2D(pos.x, pos.z, car.pos.x, car.pos.z);
        if (d < bestD) { bestD = d; best = car; }
      }
      return best;
    },

    // Any drivable vehicle can be stolen on foot: parked and moving road
    // traffic, buses, cruisers, gang cars, NPC boats and parked aircraft.
    nearestStealableCar(pos, radius) {
      let best = null, bestD = Infinity;
      const self = this;
      function consider(source, type, key, label, crime, range, extraPose) {
        if (!source || source.disabled || source.stolen || source.abducted) return;
        // An aircraft spawn's model may live in a site-local group (planes,
        // FPV pad) or in world space (smuggler Apaches), so always measure
        // boarding distance against the spawn's world coordinates.
        if (type === 'aircraft' && CC.Game && CC.Game.activeAircraftSpawn === source) return;
        const group = source.group || source.model;
        if (!group || !group.visible) return;
        const isAircraftSpawn = type === 'aircraft' && isFinite(source.x) && isFinite(source.z);
        const p = isAircraftSpawn ? source : (source.pos || group.position || source);
        if (!p || !isFinite(p.x) || !isFinite(p.z)) return;
        const limit = radius == null ? (range || 6.4) : radius;
        const d = U.distance2D(pos.x, pos.z, p.x, p.z);
        if (d >= limit || d >= bestD) return;
        bestD = d;
        const heading = source.heading == null ? group.rotation.y : source.heading;
        const pose = { x: p.x, z: p.z, h: heading, s: 0 };
        if (extraPose) {
          for (const k in extraPose) if (Object.prototype.hasOwnProperty.call(extraPose, k)) pose[k] = extraPose[k];
        }
        best = {
          source: source, type: type, key: key, kind: key,
          label: label || (CC.vehicleSpecs[key] && CC.vehicleSpecs[key].label) || 'Car',
          crime: crime || 'Car theft', heading: heading, pose: pose
        };
      }
      this.parkedCars.forEach(function (car) {
        consider(car, 'parked', car.kind, null, 'Car theft');
      });
      this.traffic.forEach(function (car) { self._considerTraffic(car, consider); });
      this.gangCars.forEach(function (car) { self._considerTraffic(car, consider); });
      this.buses.forEach(function (bus) {
        consider(bus, 'bus', 'bus', 'City Bus', 'Steal bus');
      });
      this.policeCars.forEach(function (car) {
        consider(car, 'police', 'car', 'Police Cruiser', 'Steal police car');
      });
      this.watercraft.forEach(function (craft) {
        if (craft.kind === 'warship' || craft.kind === 'submarine') return;
        const ship = craft.kind === 'ship';
        consider(craft, 'watercraft', 'boat',
          ship ? 'Cargo Ship' : 'Motor Boat',
          ship ? 'Steal cargo ship' : 'Steal motor boat', 9);
      });
      (CC.aircraftSpawns || []).forEach(function (spawn) {
        const spec = CC.vehicleSpecs[spawn.key];
        const crime = spawn.key === 'fpv' ? 'Steal FPV quad'
          : spawn.key === 'submarine' ? 'Steal submarine'
          : spawn.key === 'helicopter' ? 'Steal helicopter' : 'Steal plane';
        consider(spawn, 'aircraft', spawn.key,
          spawn.label || (spec && spec.label), crime,
          spawn.key === 'submarine' ? 16 : 11,
          { altitude: spawn.altitude });
      });
      return best;
    },

    nearestStealableVehicle(pos, radius) {
      return this.nearestStealableCar(pos, radius);
    },

    _considerTraffic(car, consider) {
      if (car.isGang) return consider(car, 'gang', car.kind, 'Gang Car', 'Steal car');
      const key = car.kind || 'car';
      const label = CC.vehicleSpecs[key] && CC.vehicleSpecs[key].label;
      consider(car, 'traffic', key, label, key === 'cart' ? 'Steal golf cart' : 'Car theft');
    },

    stealCar(target) { return this.stealVehicle(target); },

    stealVehicle(target) {
      if (!target) return null;
      const source = target.source || target;
      const key = target.key || source.kind || (source.visual && source.visual.key) || 'car';
      if (!CC.vehicleSpecs[key] || source.disabled || source.stolen) return null;
      const type = target.type || 'parked';
      const pose = target.pose || (function () {
        const group = source.group || source.model;
        const isAircraftSpawn = type === 'aircraft' && isFinite(source.x) && isFinite(source.z);
        const p = isAircraftSpawn ? source : (source.pos || (group && group.position) || source);
        return {
          x: p.x, z: p.z,
          h: source.heading == null ? (group && group.rotation.y) : source.heading,
          s: 0,
          altitude: isAircraftSpawn ? source.altitude : undefined
        };
      })();
      if (typeof source.setStolen === 'function') source.setStolen(true);
      else {
        source.disabled = true;
        const group = source.group || source.model;
        if (group) group.visible = false;
      }
      source.stolen = true;
      source._stealType = type;
      this.stolenCar = source;
      this.reportCrimeDelayed(target.crime || 'Car theft', 60);
      const sourceVisual = source.visual;
      const appearance = (sourceVisual && sourceVisual.factoryKey)
        ? { key: sourceVisual.factoryKey, color: sourceVisual.color, variant: sourceVisual.variant || null }
        : null;
      return {
        source: source, type: type, key: key, kind: key,
        label: target.label || CC.vehicleSpecs[key].label, pose: pose,
        appearance: appearance
      };
    },

    stealNearest(pos) {
      const car = this.nearestParkedCar(pos);
      if (!car) return null;
      return this.stealVehicle({
        source: car, type: 'parked', key: car.kind, kind: car.kind,
        crime: 'Car theft'
      });
    },

    releaseStolenCar(pose) { return this.releaseStolenVehicle(pose); },

    releaseStolenVehicle(pose) {
      const car = this.stolenCar;
      if (!car) return;
      const heading = pose ? (pose.h == null ? pose.heading : pose.h) : null;
      if (car._stealType === 'aircraft') {
        // Parked aircraft keep their airport pose; only the stolen copy moves.
        car.stolen = false;
        car.disabled = false;
        if (car.model) car.model.visible = true;
      } else if (typeof car.setStolen === 'function') {
        // Parked cars and NPC watercraft return to a drivable pose.
        if (pose && typeof car.placeAt === 'function') car.placeAt(pose.x, pose.z, heading);
        car.setStolen(false);
      } else {
        // A hijacked moving vehicle stays as a harmless abandoned wreck where
        // the player left it; its AI road position is no longer meaningful.
        if (pose && car.group) {
          const surface = CC.getSurfaceHeight
            ? CC.getSurfaceHeight(pose.x, pose.z, { surface: CC.surfaceAt ? CC.surfaceAt(pose.x, pose.z) : undefined })
            : CC.heightAt(pose.x, pose.z);
          const y = surface + ((car.visual && car.visual.groundOffset) || 0);
          car.group.position.set(pose.x, y, pose.z);
          car.group.rotation.y = heading;
        }
        car.group.visible = true;
        car.disabled = true;
      }
      car.stolen = false;
      car._stealType = null;
      this.stolenCar = null;
    },

    hookerDoorPoints(v, out) {
      const pd = v && v.visual && v.visual.passengerDoor;
      if (!pd) return false;
      const h = v.heading || 0;
      const ch = Math.cos(h), sh = Math.sin(h);
      const vx = v.pos.x, vz = v.pos.z;
      const side = pd.side || 1;
      function localToWorld(lx, lz) {
        return { x: vx + lx * ch + lz * sh, z: vz - lx * sh + lz * ch };
      }
      const stand = localToWorld(pd.sideX + 1.02 * side, pd.hingeZ - pd.length * 0.62);
      const seat = localToWorld(pd.seatX != null ? pd.seatX : pd.sideX - 0.55 * side,
        pd.seatZ != null ? pd.seatZ : pd.hingeZ - pd.length * 0.45);
      const stepOut = localToWorld(pd.sideX + 1.9 * side, pd.hingeZ - pd.length * 0.58);
      out.standX = stand.x; out.standZ = stand.z;
      out.seatX = seat.x; out.seatZ = seat.z;
      out.stepX = stepOut.x; out.stepZ = stepOut.z;
      return true;
    },

    showHookerLine(line) {
      this.lastHookerLine = String(line || '');
      if (CC.Game && CC.Game.showMessage) CC.Game.showMessage('"' + this.lastHookerLine + '"', 4.8);
    },

    resetHookerState() {
      const st = this.hookerState;
      if (!st) return;
      st.phase = 'idle';
      st.ped = null;
      st.vehicle = null;
      st.t = 0;
      st.timer = 0;
      st.dwell = 0;
      st.door = 0;
      st.locationType = null;
      st.lineShown = false;
      st.checkTimer = 0;
      st.cachedLocation = null;
    },

    clearHookerBounce(v) {
      if (!v || !v.group) return;
      v.group.position.y = v.pos.y;
      v.group.rotation.x = 0;
      v.group.rotation.z = 0;
    },

    cancelHooker(message) {
      const st = this.hookerState;
      if (!st) return;
      const ped = st.ped, v = st.vehicle;
      if (v) {
        if (v.setPassengerDoor) v.setPassengerDoor(0);
        this.clearHookerBounce(v);
      }
      if (ped) {
        ped.hookerScript = null;
        if (ped.inVehicle) {
          ped.inVehicle = false;
          ped.group.visible = true;
        }
        ped.pickupCooldown = 8;
      }
      this.companion = null;
      this.resetHookerState();
      if (message && CC.Game && CC.Game.showMessage) CC.Game.showMessage(message, 2.4);
    },

    // Horn call: nearest working escort walks to the passenger side and asks
    // her line. She only boards after the player presses D-pad Right / Enter.
    callHooker(player) {
      if (!player || !player.pos || player.isPedestrian || player.isAircraft ||
          player.exploded || (player.spec && (player.spec.water || player.spec.submarine))) return false;
      if (!player.visual || !player.visual.passengerDoor) return false;
      const st = this.hookerState;
      if (!st) return false;
      if (st.phase !== 'idle') {
        if (st.vehicle === player) {
          if (st.phase === 'waiting') this.showHookerLine('do you want to go on a date?');
          return true;
        }
        return false;
      }
      if (Math.abs(player.speed || 0) > 12) return false;
      let best = null, bestD = 30;
      for (let i = 0; i < this.pedestrians.length; i++) {
        const p = this.pedestrians[i];
        if (!p || !p.isEscort || p.inVehicle || p.abducted || p.pickupCooldown > 0) continue;
        if (p.role === 'dog' || p.role === 'cop') continue;
        const d = U.distance2D(p.position.x, p.position.z, player.pos.x, player.pos.z);
        if (d < bestD) { bestD = d; best = p; }
      }
      if (!best) return false;
      // A curated woman waiting at a bus stop leaves the queue when she is
      // called over for a date, so the bus cannot board her mid-approach.
      if (best.isBusRider) {
        const stop = best.busStop;
        if (stop && stop.waiting) {
          const wi = stop.waiting.indexOf(best);
          if (wi >= 0) stop.waiting.splice(wi, 1);
        }
        best.isBusRider = false;
        best.busStop = null;
      }
      st.phase = 'approach';
      st.ped = best;
      st.vehicle = player;
      st.t = 0;
      st.timer = 0;
      st.dwell = 0;
      st.door = 0;
      st.locationType = null;
      st.lineShown = false;
      st.checkTimer = 0;
      st.cachedLocation = null;
      best.pickupCooldown = 15;
      best.motelHailing = false;
      best.hookerScript = null;
      if (CC.Game && CC.Game.showMessage) {
        CC.Game.showMessage('She is walking over to your car…', 2.4);
      }
      return true;
    },

    tryPickupEscort(player) {
      if (!this.callHooker(player)) return null;
      return this.hookerState.ped;
    },

    acceptHookerStart(player) {
      const st = this.hookerState;
      if (!st || st.phase !== 'waiting' || !st.ped || !st.vehicle || st.vehicle !== player) return false;
      if (!player || player.isPedestrian || player.isAircraft || player.exploded ||
          (player.spec && (player.spec.water || player.spec.submarine))) return false;
      if (player.isPedestrian) return false;
      const pts = { standX: 0, standZ: 0, seatX: 0, seatZ: 0, stepX: 0, stepZ: 0 };
      if (!this.hookerDoorPoints(player, pts)) return false;
      const d = U.distance2D(st.ped.position.x, st.ped.position.z, pts.standX, pts.standZ);
      if (d > 6.0) return false;
      st.phase = 'boarding';
      st.t = 0;
      st.timer = 0;
      st.door = 0;
      player.speed = 0;
      player.latVel = 0;
      if (player.setPassengerDoor) player.setPassengerDoor(0);
      return true;
    },

    hookerLocksInput() {
      const st = this.hookerState;
      if (!st) return false;
      return st.phase === 'boarding' || st.phase === 'bouncing' || st.phase === 'exiting';
    },

    hookerDateLocation(pos) {
      if (!pos) return null;
      const motel = CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.motel;
      if (motel && Math.abs(pos.x - motel.x) <= motel.w * 0.5 + 5 &&
          Math.abs(pos.z - motel.z) <= motel.h * 0.5 + 5) return 'motel';
      const spots = (CC.Details && CC.Details.motelSpots) || [];
      for (let i = 0; i < spots.length; i++) {
        const sp = spots[i];
        if (sp && U.distance2D(pos.x, pos.z, sp.x, sp.z) < 30) return 'motel';
      }
      if (this.isSecluded && this.isSecluded(pos)) return 'secluded';
      return null;
    },

    hookerHint(v) {
      const st = this.hookerState;
      if (!st || !v) return '';
      if (st.vehicle === v) {
        if (st.phase === 'approach') return 'She is walking to your car…';
        if (st.phase === 'waiting') return 'D-PAD → / ENTER &nbsp;•&nbsp; LET HER IN';
        if (st.phase === 'boarding') return 'She is getting comfortable…';
        if (st.phase === 'riding') {
          if (st.cachedLocation) return 'Stay parked in the car';
          return 'Drive to a secluded spot or the No Tell Motel';
        }
        if (st.phase === 'bouncing') return 'Do not leave the car';
        if (st.phase === 'exiting') return '';
      }
      if (st.phase !== 'idle') return '';
      if (v.isPedestrian || v.isAircraft || (v.spec && (v.spec.water || v.spec.submarine))) return '';
      if (!v.visual || !v.visual.passengerDoor) return '';
      for (let i = 0; i < this.pedestrians.length; i++) {
        const p = this.pedestrians[i];
        if (!p || !p.isEscort || p.inVehicle || p.abducted || p.pickupCooldown > 0) continue;
        if (U.distance2D(p.position.x, p.position.z, v.pos.x, v.pos.z) < 30) {
          return 'X / D-pad ↓ &nbsp;•&nbsp; BEEP HORN';
        }
      }
      return '';
    },

    beginHookerExit(st, ped, v, pts, paid) {
      if (!st || !ped || !v) return;
      if (st.phase !== 'exiting') {
        st.phase = 'exiting';
        st.t = 0;
        st.timer = 0;
        st.door = 0;
        st.exitingPaid = !!paid;
      }
      if (v.setPassengerDoor) v.setPassengerDoor(0.2);
      v.speed = 0;
      v.latVel = 0;
      ped.inVehicle = false;
      ped.group.visible = true;
      if (!ped.hookerScript) {
        const gy = CC.getSurfaceHeight
          ? CC.getSurfaceHeight(pts.seatX, pts.seatZ, { mode: 'pedestrian' })
          : CC.heightAt(pts.seatX, pts.seatZ);
        ped.position.set(pts.seatX, gy + (ped.footOffset || 0), pts.seatZ);
        ped.hookerScript = {
          x: pts.standX, z: pts.standZ, speed: 2.2, walkSpeed: 1.9,
          visible: true, faceX: v.pos.x, faceZ: v.pos.z
        };
      }
    },

    updateHooker(dt, player, world) {
      const st = this.hookerState;
      if (!st || st.phase === 'idle') return;
      const ped = st.ped, v = st.vehicle;
      if (!ped || !v || ped.disposed) { this.cancelHooker(); return; }
      const inSameCar = !!(player && player === v && !player.isPedestrian && !player.isAircraft &&
        !(player.spec && (player.spec.water || player.spec.submarine)) && !player.exploded);
      const pts = { standX: 0, standZ: 0, seatX: 0, seatZ: 0, stepX: 0, stepZ: 0 };
      if (!this.hookerDoorPoints(v, pts)) { this.cancelHooker(); return; }
      st.t += dt;
      if (st.phase === 'approach') {
        if (!inSameCar) { this.cancelHooker('She waves you off'); return; }
        const dist = U.distance2D(ped.position.x, ped.position.z, pts.standX, pts.standZ);
        const carDist = U.distance2D(ped.position.x, ped.position.z, v.pos.x, v.pos.z);
        if (carDist > 50 || st.t > 30) { this.cancelHooker('She lost interest and walked away'); return; }
        if (dist > 0.62) {
          ped.hookerScript = {
            x: pts.standX, z: pts.standZ, speed: 1.9, walkSpeed: 1.9,
            visible: true, faceX: v.pos.x, faceZ: v.pos.z
          };
        } else {
          ped.hookerScript = {
            x: pts.standX, z: pts.standZ, speed: 0.01, walkSpeed: 1.5,
            visible: true, faceX: v.pos.x, faceZ: v.pos.z
          };
          st.phase = 'waiting';
          st.t = 0;
          st.lineShown = true;
          this.showHookerLine('do you want to go on a date?');
        }
        return;
      }
      if (st.phase === 'waiting') {
        if (!inSameCar) { this.cancelHooker('She waves you off'); return; }
        const dist = U.distance2D(ped.position.x, ped.position.z, pts.standX, pts.standZ);
        ped.hookerScript = {
          x: pts.standX, z: pts.standZ,
          speed: dist > 0.65 ? 1.9 : 0.01, walkSpeed: 1.7,
          visible: true, faceX: v.pos.x, faceZ: v.pos.z
        };
        const carDist = U.distance2D(ped.position.x, ped.position.z, v.pos.x, v.pos.z);
        if (carDist > 16) { this.cancelHooker('She waves you off'); return; }
        return;
      }
      if (st.phase === 'boarding') {
        if (!inSameCar) { this.cancelHooker('She waves you off'); return; }
        v.speed = 0; v.latVel = 0;
        const dur = 1.35;
        let door = 0;
        if (st.t < 0.28) door = U.smoothstep(0, 1, st.t / 0.28);
        else if (st.t < 0.92) door = 1;
        else if (st.t < 1.20) door = 1 - U.smoothstep(0, 1, (st.t - 0.92) / 0.28);
        if (v.setPassengerDoor) v.setPassengerDoor(door);
        if (st.t < 0.44) {
          ped.hookerScript = {
            x: pts.standX, z: pts.standZ, speed: 1.8, walkSpeed: 1.8,
            visible: true, faceX: v.pos.x, faceZ: v.pos.z
          };
        } else if (st.t < 0.92) {
          ped.hookerScript = {
            x: pts.seatX, z: pts.seatZ, speed: 2.8, walkSpeed: 2.1,
            visible: true
          };
        } else {
          ped.hookerScript = {
            x: pts.seatX, z: pts.seatZ, speed: 0.01, walkSpeed: 1.2,
            visible: false
          };
          ped.group.visible = false;
        }
        if (st.t >= dur) {
          if (v.setPassengerDoor) v.setPassengerDoor(0);
          ped.hookerScript = null;
          ped.inVehicle = true;
          ped.group.visible = false;
          ped.pickupCooldown = 0;
          this.companion = ped;
          st.phase = 'riding';
          st.t = 0;
          st.dwell = 0;
          st.locationType = null;
          st.cachedLocation = null;
          st.checkTimer = 0;
          if (CC.Game && CC.Game.showMessage) {
            CC.Game.showMessage('She is in — drive to a secluded spot or the No Tell Motel', 3.2);
          }
        }
        return;
      }
      if (st.phase === 'riding') {
        if (!inSameCar) {
          this.beginHookerExit(st, ped, v, pts, false);
          return;
        }
        ped.inVehicle = true;
        ped.group.visible = false;
        ped.hookerScript = null;
        if (v.setPassengerDoor) v.setPassengerDoor(0);
        st.checkTimer = (st.checkTimer || 0) - dt;
        if (st.checkTimer <= 0) {
          st.checkTimer = 0.25;
          st.cachedLocation = this.hookerDateLocation(v.pos);
        }
        const loc = st.cachedLocation;
        const stopped = Math.abs(v.speed || 0) < 1.5 && !v.airborne;
        if (loc && stopped) {
          st.dwell += dt;
          st.locationType = loc;
        } else {
          st.dwell = 0;
          if (!loc) st.locationType = null;
        }
        if (st.dwell >= 0.85) {
          st.phase = 'bouncing';
          st.t = 0;
          st.timer = 15;
          st.duration = 15;
          st.dwell = 0;
          v.speed = 0;
          v.latVel = 0;
          v.vy = 0;
          this.showHookerLine('this looks like an okay place');
        }
        return;
      }
      if (st.phase === 'bouncing') {
        if (!inSameCar) {
          this.clearHookerBounce(v);
          this.beginHookerExit(st, ped, v, pts, true);
          return;
        }
        st.timer -= dt;
        v.speed = 0;
        v.latVel = 0;
        v.vy = 0;
        const elapsed = st.duration - Math.max(0, st.timer);
        const env = Math.min(1, elapsed / 0.5) * Math.min(1, Math.max(0, st.timer) / 0.5);
        const bounce = Math.abs(Math.sin(elapsed * 11.5)) * 0.09 * env;
        if (v.group) {
          v.group.position.y = v.pos.y + (v.airborne ? 0 : bounce);
          v.group.rotation.x = Math.sin(elapsed * 13.0) * 0.02 * env;
          v.group.rotation.z = Math.sin(elapsed * 9.5 + 0.5) * 0.03 * env;
        }
        if (st.timer <= 0) {
          this.clearHookerBounce(v);
          if (CC.CrimeSystem && CC.CrimeSystem.addMoney) CC.CrimeSystem.addMoney(-100);
          this.hookerDates = (this.hookerDates || 0) + 1;
          this.privateMoments++;
          if (CC.Game && CC.Game.showMessage) {
            CC.Game.showMessage('$100 deducted — thanks for a good time', 3.2);
          }
          this.beginHookerExit(st, ped, v, pts, true);
        }
        return;
      }
      if (st.phase === 'exiting') {
        v.speed = 0; v.latVel = 0;
        let door = 0;
        if (st.t < 0.22) door = U.smoothstep(0, 1, st.t / 0.22);
        else if (st.t < 0.88) door = 1;
        else if (st.t < 1.15) door = 1 - U.smoothstep(0, 1, (st.t - 0.88) / 0.27);
        if (v.setPassengerDoor) v.setPassengerDoor(door);
        if (ped.hookerScript) {
          if (st.t > 0.88) {
            ped.hookerScript.x = pts.stepX;
            ped.hookerScript.z = pts.stepZ;
          }
          ped.hookerScript.visible = true;
          ped.hookerScript.speed = 2.1;
          ped.hookerScript.walkSpeed = 1.9;
        }
        if (st.t >= 1.35) {
          if (v.setPassengerDoor) v.setPassengerDoor(0);
          this.clearHookerBounce(v);
          if (ped.hookerScript) ped.hookerScript = null;
          ped.inVehicle = false;
          ped.group.visible = true;
          ped.pickupCooldown = 25;
          ped.workHome.set(ped.position.x, ped.position.z);
          ped.workTarget.copy(ped.workHome);
          if (ped.chooseEscortTarget) ped.chooseEscortTarget();
          this.companion = null;
          this.resetHookerState();
        }
        return;
      }
    },

    isSecluded(pos) {
      if (!pos || CC.coast.isWater(pos.x, pos.z) || CC.coast.distanceToWater(pos.x, pos.z) < 4) return false;
      const nr = CC.nearestRoad && CC.nearestRoad(pos.x, pos.z);
      if (nr && nr.dist < 26) return false;
      if (CC.roadClearance && CC.roadClearance(pos.x, pos.z, 1.8) < 22) return false;
      const zones = CC.ImageMap && CC.ImageMap.zones || {};
      for (const name in zones) {
        const q = zones[name];
        if (Math.abs(pos.x - q.x) < q.w * 0.5 + 10 && Math.abs(pos.z - q.z) < q.h * 0.5 + 10) return false;
      }
      const structures = CC.World.obstacles || [];
      for (let i = 0; i < structures.length; i++) {
        const o = structures[i];
        if (U.distance2D(pos.x, pos.z, o.x, o.z) < (o.r || 6) + 10) return false;
      }
      for (let i = 0; i < this.pedestrians.length; i++) {
        const p = this.pedestrians[i];
        if (p === this.companion || p.inVehicle) continue;
        if (U.distance2D(pos.x, pos.z, p.position.x, p.position.z) < 20) return false;
      }
      const cars = this.policeCars.concat(this.traffic, this.parkedCars);
      for (let i = 0; i < cars.length; i++) {
        const c = cars[i];
        if (!c || c.disabled || !c.pos) continue;
        if (U.distance2D(pos.x, pos.z, c.pos.x, c.pos.z) < 22) return false;
      }
      return true;
    },

    companionReady(pos) { return !!this.companion && this.isSecluded(pos); },

    completePrivateMoment(pos, heading) {
      const p = this.companion;
      if (!p || !pos) return null;
      let spot = null;
      for (let i = 0; i < 18 && !spot; i++) {
        const a = (heading || 0) + (i % 2 ? 1 : -1) * Math.ceil((i + 1) / 2) * 0.55;
        const d = 4.5 + Math.floor(i / 6) * 1.3;
        const x = pos.x + Math.cos(a) * d;
        const z = pos.z + Math.sin(a) * d;
        if (CC.coast.isWater(x, z) || CC.coast.distanceToWater(x, z) < 2) continue;
        if (CC.roadClearance && CC.roadClearance(x, z, 1.2) < 1.5) continue;
        spot = { x: x, z: z };
      }
      if (!spot) spot = { x: pos.x + 4, z: pos.z + 4 };
      p.position.set(spot.x, (CC.getSurfaceHeight ? CC.getSurfaceHeight(spot.x, spot.z, { mode: 'pedestrian' }) : CC.heightAt(spot.x, spot.z)) + (p.footOffset || 0), spot.z);
      p.group.position.copy(p.position);
      p.group.visible = true;
      p.inVehicle = false;
      p.pickupCooldown = 25;
      p.workHome.set(spot.x, spot.z);
      p.workTarget.set(spot.x, spot.z);
      p.heading = (heading || 0) + Math.PI * 0.5;
      p.chooseEscortTarget();
      this.companion = null;
      this.privateMoments++;
      if (CC.Game && CC.Game.showMessage) {
        CC.Game.showMessage('Your companion slips away and heads back toward town', 3);
      }
      return p;
    },

    gangFire(x, y, z, tx, ty, tz) {
      if (!this.effects) return;
      const spread = 1.6;
      this._makeTracer(x, y, z,
        tx + (Math.random() - 0.5) * spread,
        ty + (Math.random() - 0.5) * spread,
        tz + (Math.random() - 0.5) * spread, 0xffd9a0, 0.09);
      if (CC.Audio && CC.Audio.gunshot) CC.Audio.gunshot();
    },

    knockPedestrian(ped, awayX, awayZ, speed) {
      if (!ped || !ped.position || ped.inVehicle || ped.hitCooldown > 0) return;
      const len = Math.hypot(awayX, awayZ) || 1;
      const push = U.clamp(speed / 8, 0.7, 1.5);
      ped.hitCooldown = 3.2;
      ped.fleeTimer = U.randRange(recklessRng, 2.2, 3.4);
      ped.fleeX = awayX / len * 8 * push;
      ped.fleeZ = awayZ / len * 8 * push;
      if (ped.role !== 'dog') ped.vy = 3.4;
      this.pedestriansRunOff++;
      if (this.recklessMessageCooldown <= 0 && CC.Game && CC.Game.showMessage) {
        this.recklessMessageCooldown = 14;
        CC.Game.showMessage('Reckless driver ran someone off the road', 2.4);
      }
    },

    gangRobbery(gang, victim) {
      this.gangCrimes++;
      if (victim && !victim.fleeTimer) {
        const dx = victim.position.x - gang.position.x;
        const dz = victim.position.z - gang.position.z;
        const d = Math.hypot(dx, dz) || 1;
        victim.fleeTimer = U.randRange(rng, 3, 5);
        victim.fleeX = dx / d * 7.5;
        victim.fleeZ = dz / d * 7.5;
        if (victim.role !== 'dog') victim.vy = 2.5;
      }
      if (this.gangMessageCooldown <= 0 && CC.Game && CC.Game.showMessage) {
        this.gangMessageCooldown = 7;
        CC.Game.showMessage('Armed robbery reported nearby', 2.6);
      }
    },

    gangCarjack(gang, car) {
      if (!car || car.stolen || car.disabled) return;
      car.setStolen(true);
      gang.inVehicle = true;
      gang.pickupCooldown = U.randRange(rng, 24, 40);
      gang.group.visible = false;
      gang.crimeTarget = null;
      this.gangCarJackings++;
      const driven = this.spawnGangCar(car);
      if (driven && this.gangMessageCooldown <= 0 && CC.Game && CC.Game.showMessage) {
        this.gangMessageCooldown = 7;
        CC.Game.showMessage('Carjacking reported — gang fleeing the scene', 2.8);
      }
    },

    spawnGangCar(car) {
      if (!this.scene) return null;
      const nr = CC.nearestRoad(car.pos.x, car.pos.z, 'paved');
      if (!nr) return null;
      const road = CC.roadDefs[nr.roadIndex];
      if (!road || !road._length) return null;
      const baseS = U.clamp((road._cum && road._cum[nr.segIndex] || 0) + 12, 8, road._length - 8);
      const p = CC.sampleRoad(road, baseS);
      const dir = road.oneWay ? road.oneWay : (p.dx * nr.dx + p.dz * nr.dz >= 0 ? 1 : -1);
      const driven = new TrafficCar(this.scene, road, baseS, dir, car.kind);
      const col = driven.visual.collision;
      let placed = false;
      for (let attempt = 0; attempt < 30 && !placed; attempt++) {
        const step = Math.ceil(attempt / 2) * 8 * (attempt % 2 ? 1 : -1);
        let ss = baseS + step;
        ss = road.closed ? ((ss % road._length) + road._length) % road._length
          : U.clamp(ss, 8, road._length - 8);
        driven.s = ss;
        driven.syncSpawnPose();
        if (spawnPoseClear(driven.group.position.x, driven.group.position.z,
            driven.group.rotation.y, col.halfWidth, col.halfLength, 0.12, driven.group)) {
          placed = true;
        }
      }
      if (!placed) { disposeVehicleVisual(driven.visual); return null; }
      driven.syncSpawnPose();
      driven.baseSpeed = U.randRange(rng, 18, 26) * pace('traffic');
      driven.speed = driven.target = driven.baseSpeed;
      driven.isGang = true;
      driven.reckless = true;
      driven.behavior = 'cutoff';
      driven.behaviorTimer = U.randRange(recklessRng, 5, 10);
      this.gangCars.push(driven);
      if (this.currentPlayer) {
        driven.update(0, this.currentPlayer, this.gangCars, CC.World, null);
      }
      return driven;
    },

    clearWanted() {
      this._pendingReports = [];
      this.setWantedStars(0);
      this.policeSighting = false;
      this.arrestCooldown = 2.5;
      this.wantedGainCooldown = 0;
      (this.policeCars || []).forEach(function (p) {
        p.mode = 'patrol'; p.chase = false; p.chaseDelay = 0;
      });
      (this.policeHelicopters || []).forEach(function (h) { h.active = false; h.setVisible(false); });
    },
    // Immediate booking is only valid for a suspect who is already on foot.
    // Keeping this as a separate method preserves the old public hook while
    // making the vehicle case a no-op.
    onArrest(player) {
      if (!player || !player.isPedestrian || this.arrest.active) return false;
      if (this.arrestCooldown > 0) return false;
      return this.completeArrest();
    },

    completeArrest() {
      this.arrestCooldown = 5;
      this.clearWanted();
      this.arrestCooldown = 5;
      if (CC.Audio && CC.Audio.siren) CC.Audio.siren();
      if (CC.Game && CC.Game.busted) CC.Game.busted();
      return true;
    },

    // Read raw keys and stick axes without consuming Gamepad.edge() state,
    // which the main loop still needs for vehicle switching and menus.
    arrestStruggleInput() {
      const keys = (CC.Game && CC.Game.keys) || {};
      let dir = ((keys.d || keys.arrowright) ? 1 : 0) -
        ((keys.a || keys.arrowleft) ? 1 : 0);
      let push = ((keys.w || keys.arrowup) ? 1 : 0) -
        ((keys.s || keys.arrowdown) ? 1 : 0);
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (let i = 0; i < pads.length; i++) {
        const pad = pads[i];
        if (!pad || pad.connected === false) continue;
        const axis = CC.Gamepad ? CC.Gamepad.axis(pad.axes[0], 0.13) : 0;
        if (Math.abs(axis) > Math.abs(dir)) dir = axis;
        const stickY = CC.Gamepad ? CC.Gamepad.axis(pad.axes[1], 0.14) : 0;
        const trigger = (pad.buttons[7] ? (pad.buttons[7].value || 0) : 0) -
          (pad.buttons[6] ? (pad.buttons[6].value || 0) : 0);
        const vertical = Math.abs(trigger) > 0.2 ? trigger : -stickY;
        if (Math.abs(vertical) > Math.abs(push)) push = vertical;
        break;
      }
      return { dir: dir, push: push };
    },

    beginArrest(player, officer) {
      if (!player || !player.isPedestrian || !this.wanted) return false;
      if (this.arrest.active || this.arrestCooldown > 0 || this.arrest.cooldown > 0) return false;
      const a = this.arrest;
      a.active = true;
      a.time = 0;
      a.duration = 3.4 + Math.min(1.6, this.wantedStars * 0.3);
      a.escape = 0;
      a.progress = 0;
      a.cooldown = 0;
      a.officer = officer || null;
      a.player = player;
      a.lastDir = 0;
      a.lastPush = 0;
      this.arrestAttempts++;
      if (officer) officer.speed = 0;
      if (CC.Game && CC.Game.showMessage) {
        CC.Game.showMessage('Resisting arrest — mash A/D or W/S to break free!', 2.6);
      }
      if (CC.Game && CC.Game.updateArrestUI) CC.Game.updateArrestUI(true, 0, 0, a.duration);
      return true;
    },

    endArrest(escaped) {
      const a = this.arrest;
      if (!a.active) return;
      const officer = a.officer;
      a.active = false;
      a.time = 0;
      a.escape = 0;
      a.progress = 0;
      a.cooldown = escaped ? 3.4 : 4.5;
      a.officer = null;
      a.player = null;
      a.lastDir = 0;
      a.lastPush = 0;
      if (officer) {
        officer.speed = 0;
        officer.fireCooldown = Math.max(officer.fireCooldown || 0, 1.2);
      }
      if (CC.Game && CC.Game.updateArrestUI) CC.Game.updateArrestUI(false, 0, 0, 0);
    },

    escapeArrest() {
      const a = this.arrest;
      if (!a.active) return;
      const player = a.player;
      this.endArrest(true);
      this.arrestEscapes++;
      if (player) player.speed = Math.max(player.speed || 0, 3.2);
      if (CC.Game && CC.Game.showMessage) {
        CC.Game.showMessage('You broke free — lose the cops before they grab you again!', 3);
      }
    },

    updateBeaconCustomer(dt) {
      const D = CC.Details;
      const spot = D && D.beaconCustomerSpot;
      const parkSpots = (D && D.beaconLotParkSpots) || [];
      if (!spot || !parkSpots.length || !this.scene) return;
      const bc = this.beaconCustomer || (this.beaconCustomer = { state: 'idle', timer: 8 + rng() * 12 });
      bc.timer -= dt;
      // Idle is the common case; don't build the four state-machine helpers.
      if (bc.state === 'idle' && bc.timer > 0) return;
      const makeCar = () => {
        const kind = U.pick(rng, ['car', 'coupe', 'compact', 'truck']);
        const color = U.pick(rng, [0xb9b6aa, 0x6d889f, 0xb56d5e, 0x8ca178, 0xc7a755, 0x707b84]);
        const visual = CC.VehicleFactory.build(kind, color);
        this.scene.add(visual.group);
        return { kind, color, visual, group: visual.group, spec: visual.spec,
          groundOffset: visual.groundOffset || 0 };
      };
      const setCarPose = (car, x, z, h) => {
        const surface = CC.getSurfaceHeight
          ? CC.getSurfaceHeight(x, z, { surface: CC.surfaceAt ? CC.surfaceAt(x, z) : undefined })
          : CC.heightAt(x, z);
        car.group.position.set(x, surface + (car.groundOffset || 0), z);
        car.group.rotation.y = h;
      };
      const removeCar = () => {
        if (bc.car) disposeVehicleVisual(bc.car.visual || bc.car);
        bc.car = null;
      };
      const spawnPed = (x, z) => {
        const ped = new Pedestrian(this.scene, x, z, 'patron', { x: x, z: z, spread: 8 });
        ped.chooseEscortTarget = function() {
          const bx = -300, bz = 216;
          for (let i=0;i<10;i++) {
            const a = rng()*Math.PI*2, d = 2 + rng()*8;
            const tx = bx + Math.cos(a)*d, tz = bz + Math.sin(a)*d;
            if (!CC.coast.isWater(tx,tz)) { this.target.set(tx,tz); return; }
          }
          this.target.set(bx, bz + 14);
        };
        ped.chooseEscortTarget();
        this.pedestrians.push(ped);
        return ped;
      };

      if (bc.state === 'idle') {
        if (bc.timer > 0) return;
        bc.park = parkSpots[Math.floor(rng() * parkSpots.length)];
        bc.car = makeCar();
        bc.from = { x: -200, z: 202 };
        bc.to = { x: bc.park.x, z: bc.park.z + 8 };
        bc.t = 0;
        bc.state = 'arriving';
        bc.timer = 0;
      } else if (bc.state === 'arriving') {
        bc.t += dt * 0.18;
        const t = Math.min(1, bc.t);
        const x = U.lerp(bc.from.x, bc.to.x, t);
        const z = U.lerp(bc.from.z, bc.to.z, t);
        const h = Math.atan2(bc.to.x - bc.from.x, bc.to.z - bc.from.z);
        setCarPose(bc.car, x, z, h);
        if (t >= 1) { bc.state = 'parking'; bc.t = 0; }
      } else if (bc.state === 'parking') {
        bc.t += dt * 0.35;
        const t = Math.min(1, bc.t);
        const x = U.lerp(bc.to.x, bc.park.x, t);
        const z = U.lerp(bc.to.z, bc.park.z, t);
        const h = Math.atan2(bc.park.x - bc.to.x, bc.park.z - bc.to.z);
        setCarPose(bc.car, x, z, h);
        if (t >= 1) {
          setCarPose(bc.car, bc.park.x, bc.park.z, bc.park.h || 0);
          bc.state = 'parked';
          bc.timer = 1.2 + rng() * 1.5;
        }
      } else if (bc.state === 'parked') {
        if (bc.timer > 0) return;
        bc.ped = spawnPed(bc.park.x + 1.2, bc.park.z + 2.5);
        if (bc.ped) this.businessPatrons++;
        bc.state = 'visiting';
        bc.timer = 18 + rng() * 18;
      } else if (bc.state === 'visiting') {
        if (bc.ped && bc.ped.position) {
          // keep patron near beacon
          const d = U.distance2D(bc.ped.position.x, bc.ped.position.z, -300, 216);
          if (d > 28) bc.ped.chooseEscortTarget();
        }
        if (bc.timer > 0) return;
        if (bc.ped) { bc.ped.target.set(bc.park.x + 1.2, bc.park.z + 2.5); bc.ped.speed = Math.max(bc.ped.speed, 1.4); }
        bc.state = 'returning';
        bc.timer = 12;
      } else if (bc.state === 'returning') {
        if (bc.ped) {
          const d = U.distance2D(bc.ped.position.x, bc.ped.position.z, bc.park.x + 1.2, bc.park.z + 2.5);
          if (d < 1.8 || bc.timer <= 0) {
            disposePedestrian(bc.ped);
            bc.ped = null;
            bc.state = 'leaving';
            bc.t = 0;
            bc.from = { x: bc.park.x, z: bc.park.z };
            bc.to = { x: -200, z: 202 };
          }
        } else {
          bc.state = 'leaving'; bc.t = 0; bc.from = { x: bc.park.x, z: bc.park.z }; bc.to = { x: -200, z: 202 };
        }
      } else if (bc.state === 'leaving') {
        bc.t += dt * 0.2;
        const t = Math.min(1, bc.t);
        const x = U.lerp(bc.from.x, bc.to.x, t);
        const z = U.lerp(bc.from.z, bc.to.z, t);
        const h = Math.atan2(bc.to.x - bc.from.x, bc.to.z - bc.from.z);
        setCarPose(bc.car, x, z, h);
        if (t >= 1) {
          removeCar();
          bc.state = 'idle';
          bc.timer = 20 + rng() * 35;
        }
      }
    },

    updateArrest(dt, player) {
      const a = this.arrest;
      a.cooldown = Math.max(0, a.cooldown - dt);
      if (!a.active) return;
      if (!player || !player.isPedestrian || !this.wanted || (a.player && a.player !== player)) {
        this.endArrest(true);
        return;
      }

      const officer = a.officer;
      if (officer && officer.position) {
        const d = U.distance2D(officer.position.x, officer.position.z, player.pos.x, player.pos.z);
        if (d > 4.5) {
          this.endArrest(true);
          if (CC.Game && CC.Game.showMessage) CC.Game.showMessage('You slipped away from the officer', 2);
          return;
        }
        officer.speed = 0;
        if (d > 1.35) {
          const nx = (player.pos.x - officer.position.x) / d;
          const nz = (player.pos.z - officer.position.z) / d;
          const pull = d - 1.35;
          officer.position.x += nx * pull;
          officer.position.z += nz * pull;
        }
      }

      const input = this.arrestStruggleInput();
      const sign = function (v) { return v > 0.25 ? 1 : v < -0.25 ? -1 : 0; };
      const ds = sign(input.dir), ps = sign(input.push);
      let gain = (Math.abs(input.dir) + Math.abs(input.push) * 0.65) * dt * 0.18;
      if (ds && a.lastDir && ds !== a.lastDir) gain += 0.16;
      if (ps && a.lastPush && ps !== a.lastPush) gain += 0.12;
      if (ds) a.lastDir = ds;
      if (ps) a.lastPush = ps;
      a.escape = U.clamp(a.escape + gain - dt * 0.05, 0, 1);
      a.progress = a.escape;
      if (CC.Game && CC.Game.updateArrestUI) {
        CC.Game.updateArrestUI(true, a.escape, a.time, a.duration);
      }
      if (a.escape >= a.required) { this.escapeArrest(); return; }

      a.time += dt;
      if (a.time >= a.duration) {
        const suspect = a.player;
        this.endArrest(false);
        // Final foot check: entering a car mid-struggle cancels the booking.
        if (suspect && suspect.isPedestrian) this.completeArrest();
      }
    },

    // Keep a small crowd waiting at each platform so every bus has someone to
    // pick up. Riders stay in the pedestrian list (hidden while aboard), which
    // lets the normal pedestrian update keep their animation state consistent.
    topUpBusStop(stop, wanted) {
      if (!stop || !this.scene) return;
      stop.waiting = stop.waiting || [];
      const target = wanted == null ? 3 : wanted;
      while (stop.waiting.length < target) {
        const offset = (stop.waiting.length - 1) * 0.85;
        const vipWoman = (this.busVipCursor++ % 2) === 0;
        const owner = {
          x: stop.waitX + offset * Math.cos(stop.yaw + Math.PI / 2),
          z: stop.waitZ + offset * Math.sin(stop.yaw + Math.PI / 2),
          yaw: stop.yaw + Math.PI,
          spread: 2.4,
          modelRole: vipWoman ? 'vip_woman' : undefined
        };
        const riderRole = vipWoman ? 'escort' : 'worker';
        const rider = new Pedestrian(this.scene, owner.x, owner.z, riderRole, owner);
        rider.isBusRider = true;
        rider.busStop = stop;
        if (vipWoman) this.vipBusWomen++;
        this.pedestrians.push(rider);
        stop.waiting.push(rider);
      }
    },

    releaseBusPassenger(rider, stop) {
      if (!rider || !stop) return;
      const side = (rider.motelSlot % 3 - 1) * 0.7;
      const x = stop.waitX + Math.cos(stop.yaw) * side;
      const z = stop.waitZ + Math.sin(stop.yaw) * side;
      rider.position.set(x, (CC.getSurfaceHeight ? CC.getSurfaceHeight(x, z, { mode: 'pedestrian' }) : CC.heightAt(x, z)) + (rider.footOffset || 0), z);
      rider.group.position.copy(rider.position);
      rider.group.visible = true;
      rider.inVehicle = false;
      rider.pickupCooldown = 8;
      rider.workHome.set(stop.waitX, stop.waitZ);
      rider.workTarget.set(stop.waitX, stop.waitZ);
      rider.workFacing = stop.yaw + Math.PI;
      rider.heading = rider.workFacing;
      stop.waiting.push(rider);
    },

    init(scene) {
      cacheTrafficEndpoints();
      cacheRoadConnections();
      this.scene = scene;
      if (scene && scene.updateMatrixWorld) scene.updateMatrixWorld(true);
      resetStaticVehicleColliderCache();
      this.buses.length = 0;
      this.ducks.length = 0;
      this.alligators.length = 0;
      this.platoons.length = 0;
      this.soldiers.length = 0;
      this.airportGuards.length = 0;
      this.airDefenseGuards.length = 0;
      this.aerodromeGuards.length = 0;
      this.refineryGuards.length = 0;
      this.cartelGuards.length = 0;
      this.platoonDepartures = 0;
      this.platoonReturns = 0;
      this.recklessEvents = 0;
      this.soldierAvoidances = 0;
      this.recklessCrashes = 0;
      this.pedestriansRunOff = 0;
      this.recklessMessageCooldown = 0;
      this.busStopsServed = 0;
      this.busBoardings = 0;
      this.busAlightings = 0;
      this.busVipCursor = 0;
      this.vipBusWomen = 0;
      this.amusementPatrons = 0;
      this.businessPatrons = 0;
      this.amusementWorkers = 0;
      this.amusementDogs = 0;
      this.boardwalkWalkers = 0;
      this.pierWalkers = 0;
      this.pierFishers = 0;
      this.pierAvoidances = 0;
      this.gangCars.length = 0;
      this.gangCrimes = 0;
      this.gangCarJackings = 0;
      this.gangMessageCooldown = 0;
      this.escortPickups = 0;
      this.privateMoments = 0;
      this.hookerDates = 0;
      this.companion = null;
      this.lastHookerLine = '';
      this.resetHookerState();
      if (this.beaconCustomer) {
        if (this.beaconCustomer.car) disposeVehicleVisual(this.beaconCustomer.car.visual || this.beaconCustomer.car);
        if (this.beaconCustomer.ped) disposePedestrian(this.beaconCustomer.ped);
      }
      this.beaconCustomer = null;
      this.effects = new THREE.Group();
      scene.add(this.effects);
      // Keep traffic on the paved streets; gravel launch/parking roads stay quiet.
      const npcTrafficRoads = CC.roadDefs.filter(function (r) {
        return (r.type === 'paved' || r.allowNpcTraffic) && r.name !== 'Harbor Avenue' &&
          !r.noTraffic && !r.noNpcCars && !r.militaryOnly; // military-only roads (e.g. airbase island) carry no civilian traffic
      });
      // Denser civilian traffic: every active paved road gets a minimum of
      // five cars (two on the tiny service spurs), scaled up to nine on the
      // long boulevards. Directions alternate so both lanes stay busy.
      const roads = npcTrafficRoads
        .slice().sort((a, b) => b._length - a._length);
      this._trafficRoads = npcTrafficRoads.slice();
      this._trafficRespawnTimer = 0;
      roads.forEach(function (road) {
        // Keep traffic lively without packing every street nose-to-tail:
        // about 40% fewer cars than the old 5-9 per road budget.
        const minCars = road._length < 60 ? 2 : 3;
        const count = Math.max(minCars, Math.min(6, Math.round(road._length / 108)));
        for (let i = 0; i < count; i++) {
          let dir = road.oneWay ? road.oneWay :
            (((i + (road._index || 0)) % 2 === 0) ? 1 : -1);
          const baseS = (i + 0.25 + rng() * 0.5) / count * road._length;
          // Never start a car heading out of a wooded dead end.
          if (!road.oneWay) {
            if (dir > 0 && road._hiddenEnd && baseS > road._length - 24) dir = -1;
            if (dir < 0 && road._hiddenStart && baseS < 24) dir = 1;
          }
          const kind = U.pick(rng, trafficKinds);
          const car = new TrafficCar(scene, road, baseS, dir, kind);
          const col = car.visual.collision;
          let placed = false;
          for (let attempt = 0; attempt < 32 && !placed; attempt++) {
            const step = Math.ceil(attempt / 2) * 9 * (attempt % 2 ? 1 : -1);
            let ss = baseS + step;
            if (road.closed) ss = ((ss % road._length) + road._length) % road._length;
            else ss = U.clamp(ss, 10, road._length - 10);
            car.s = ss;
            car.syncSpawnPose();
            if (spawnPoseClear(car.group.position.x, car.group.position.z,
                car.group.rotation.y, col.halfWidth, col.halfLength, 0.12, car.group)) {
              placed = true;
            }
          }
          if (!placed) { disposeVehicleVisual(car.visual); continue; }
          car.syncSpawnPose();
          NPCSystem.traffic.push(car);
          // Exactly one ordinary traffic car is the heavy smoker.
          if (NPCSystem.traffic.length === 1) car.heavySmoker = true;
        }
      });

      // Transit runs a fixed loop through every painted bus stop. Waiting
      // riders are ordinary pedestrians parked on the platform until boarding.
      const busStops = (CC.Details && CC.Details.busStops) || [];
      const busLegs = CC.busRouteLegs ? CC.busRouteLegs() : [];
      this.busRoute = buildBusPath(busLegs, busStops);
      if (this.busRoute && busStops.length) {
        busStops.forEach(function (stop) { NPCSystem.topUpBusStop(stop, 2); });
        const placeBusOnRoute = function (bus) {
          const rp = bus.sampleRoute();
          const busY = CC.getSurfaceHeight
            ? CC.getSurfaceHeight(rp.x, rp.z, { surface: 'paved', mode: 'vehicle' })
            : CC.heightAt(rp.x, rp.z);
          bus.group.position.set(rp.x, busY + bus.groundOffset, rp.z);
          bus.group.rotation.order = 'YXZ';
          bus.group.rotation.y = Math.atan2(rp.dx, rp.dz);
        };
        for (let i = 0; i < 3; i++) {
          const bus = new TransitBus(scene, this.busRoute,
            i * this.busRoute.length / 3, i);
          placeBusOnRoute(bus);
          const col = bus.visual.collision;
          let placed = false;
          for (let attempt = 0; attempt < 28 && !placed; attempt++) {
            if (attempt > 0) {
              bus.pathPos = (bus.pathPos + 22) % this.busRoute.length;
              placeBusOnRoute(bus);
            }
            if (spawnPoseClear(bus.group.position.x, bus.group.position.z,
                bus.group.rotation.y, col.halfWidth, col.halfLength, 0.15, bus.group)) {
              placed = true;
            }
          }
          if (!placed) { disposeVehicleVisual(bus.visual); continue; }
          NPCSystem.buses.push(bus);
          bus.update(0, NPCSystem.currentPlayer || null, NPCSystem.buses, null, null);
        }
      }

      // Patrol cruisers share the same street network, but only patrol the
      // longer open roads so none of them get stuck at a wooded dead end.
      const patrolRoads = roads.filter(function (r) {
        return r._length > 180 && !r._hiddenStart && !r._hiddenEnd && !r.noPolice && !r.militaryOnly;
      });
      if (!patrolRoads.length) patrolRoads.push.apply(patrolRoads, roads);
      for (let i = 0; i < 8 && patrolRoads.length; i++) {
        let car = null, placed = false;
        for (let attempt = 0; attempt < 48 && !placed; attempt++) {
          const road = attempt === 0 ? patrolRoads[i % patrolRoads.length]
            : U.pick(rng, patrolRoads);
          let dir = road.oneWay ? road.oneWay : (attempt === 0 ? (i % 2 ? -1 : 1) : (rng() < 0.5 ? 1 : -1));
          let s = U.randRange(rng, 18, road._length - 18);
          if (!road.oneWay) {
            if (dir > 0 && road._hiddenEnd && s > road._length - 24) dir = -1;
            if (dir < 0 && road._hiddenStart && s < 24) dir = 1;
          }
          if (!car) car = new PoliceCar(scene, road, s, dir);
          else { car.road = road; car.s = s; car.dir = dir; car.setRoadPose(); }
          const col = car.visual.collision;
          if (spawnPoseClear(car.pos.x, car.pos.z, car.heading,
              col.halfWidth, col.halfLength, 0.12, car.group)) placed = true;
        }
        if (placed) { car.setRoadPose(); NPCSystem.policeCars.push(car); }
        else if (car) disposeVehicleVisual(car.visual);
      }
      for (let i = 0; i < 3; i++) {
        NPCSystem.policeHelicopters.push(new PoliceHelicopter(scene, i));
      }
      for (let i = 0; i < 2; i++) {
        NPCSystem.policeBoats.push(new PolicePatrolBoat(scene, i));
      }

      const makePedAt = function (x, z, role, owner) {
        if (CC.coast.isWater(x, z)) return null;
        if (onKartTrack(x, z, 1.4)) return null;
        const p = new Pedestrian(scene, x, z, role, owner);
        NPCSystem.pedestrians.push(p);
        return p;
      };
      const homes = CC.World.obstacles.filter(o => o.type === 'home');
      // Roadside cars that can be stolen by walking up and pressing E.
      // `paved` drives pedestrian strollers + beat cops; it must NOT exclude
      // military-only roads. Civilian *car* spawning is filtered separately
      // (findParkSpot + traffic + patrol checks honour noNpcCars/noParkedCars).
      const paved = CC.roadDefs.filter(r => r.type === 'paved' && r._length > 4);
      const carColors = [0xb9b6aa, 0x6d889f, 0xb56d5e, 0x8ca178, 0xc7a755, 0x707b84, 0xd9dde0];
      const parkedKinds = ['car', 'car', 'truck', 'coupe', 'muscleCar', 'taxi', 'limo', 'offroad', 'compact'];
      for (let i = 0; i < 12; i++) {
        const spot = findParkSpot(NPCSystem.parkedCars);
        if (!spot) break;
        const kind = U.pick(rng, parkedKinds);
        const color = U.pick(rng, carColors);
        const pc = new ParkedCar(scene, spot.x, spot.z, spot.h, kind, color);
        const col = actorCollisionDims(pc, pc.group);
        if (!spawnPoseClear(spot.x, spot.z, spot.h, col.halfWidth, col.halfLength, 0.12, pc.group)) {
          disposeVehicleVisual(pc.visual);
          continue;
        }
        NPCSystem.parkedCars.push(pc);
      }
      // Driveway cars are collected by Details.buildParkedVehicles so they can
      // share the same stealable ParkedCar path as the roadside cars.
      (CC.drivewayCarSpots || []).forEach(function (spot) {
        const pc = new ParkedCar(scene, spot.x, spot.z, spot.h, spot.kind, spot.color);
        const col = actorCollisionDims(pc, pc.group);
        if (!spawnPoseClear(spot.x, spot.z, spot.h, col.halfWidth, col.halfLength, 0.1, pc.group)) {
          disposeVehicleVisual(pc.visual);
          return;
        }
        NPCSystem.parkedCars.push(pc);
      });

      // Clerks and vendors outside the boardwalk storefronts.
      const workerAnchors = (CC.Details && CC.Details.boardwalkWorkerAnchors) || [];
      workerAnchors.forEach(function (a, i) {
        const ped = makePedAt(a.x + ((i % 3) - 1) * 0.35, a.z + (i % 2 ? 0.3 : -0.3),
          a.role || 'worker', a);
        if (!ped) return;
        ped.heading = a.yaw == null ? -Math.PI / 2 : a.yaw;
        ped.workHome.set(a.x, a.z);
        ped.workTarget.set(a.x, a.z);
        ped.workFacing = ped.heading;
        const az = CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.amusement;
        if (az && CC.ImageMap.inZone(a.x, a.z, 'amusement')) this.amusementWorkers++;
      }, this);

      // A dense midway crowd: guests circle the rides, queue at the food carts
      // and drift between the game stalls without leaving the amusement zone.
      const az = CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.amusement;
      if (az) {
        const guestColors = [0x2f95ad, 0xd45f3f, 0x7b4fbf, 0x4f9a6b, 0xd9a23c];
        const guestRng = CC.rng(0x5A17C0DE);
        const guestSpots = [];
        // Doubled midway crowd: spread across the open park apron outside the
        // go-kart loop; reject the racing ribbon, infield and park fence edge.
        for (let i = 0; i < 56; i++) {
          let x = 0, z = 0, ok = false;
          for (let tries = 0; tries < 140; tries++) {
            x = az.x + U.randRange(guestRng, -az.w * 0.42, az.w * 0.42);
            z = az.z + U.randRange(guestRng, -az.h * 0.42, az.h * 0.42);
            if (x < -304 || x > -216 || z < -298 || z > -200) continue;
            if (CC.coast.isWater(x, z)) continue;
            if (onKartTrack(x, z, 2.4)) continue;
            let tooClose = false;
            for (let j = 0; j < guestSpots.length; j++) {
              const gs = guestSpots[j];
              if (Math.hypot(gs.x - x, gs.z - z) < 2.4) { tooClose = true; break; }
            }
            if (tooClose) continue;
            ok = true;
            break;
          }
          if (!ok) continue;
          guestSpots.push({ x: x, z: z });
          const anchor = {
            x: x, z: z,
            spread: U.randRange(guestRng, 14, 26),
            yaw: U.randRange(guestRng, 0, Math.PI * 2),
            color: guestColors[i % guestColors.length]
          };
          const guest = makePedAt(x, z, 'patron', anchor);
          if (!guest) continue;
          guest.chooseEscortTarget();
          this.amusementPatrons++;
        }
      }

      // Companions outside the night spots and wandering the neighborhoods.
      const nightlife = (CC.Details && CC.Details.nightlifeSpots) || [];
      nightlife.forEach(function (spot) {
        // The bar and the club have the liveliest pavements; keep their crowd
        // dense without filling every storefront with the same number.
        const count = /CORAL CLUB/i.test(spot.name) ? 8 : 5;
        for (let i = 0; i < count; i++) {
          const anchor = {
            x: spot.x + U.randRange(rng, -spot.spread * 0.7, spot.spread * 0.7),
            z: spot.z + U.randRange(rng, -spot.spread * 0.5, spot.spread * 0.5),
            spread: spot.spread, yaw: Math.PI
          };
          makePedAt(anchor.x, anchor.z, 'escort', anchor);
        }
      });
      // Coral Club parking lot: the curated women wander between parked cars.
      ((CC.Details && CC.Details.clubParkingSpots) || []).forEach(function (p) {
        const anchor = {
          x: p.x, z: p.z, spread: p.spread || 5.5,
          yaw: Math.PI, modelRole: 'vip_woman'
        };
        makePedAt(p.x, p.z, 'escort', anchor);
      });
      // Bay Liquor parking lot: the curated women work the aisle as escorts.
      ((CC.Details && CC.Details.liquorParkingSpots) || []).forEach(function (p) {
        const anchor = {
          x: p.x, z: p.z, spread: p.spread || 4.6,
          yaw: Math.PI, modelRole: 'vip_woman'
        };
        const ped = makePedAt(p.x, p.z, 'escort', anchor);
        if (ped) ped.chooseEscortTarget();
      });
      // Driftwood Motel parking lot: curated women work the lot aisle as escorts.
      ((CC.Details && CC.Details.hotelParkingSpots) || []).forEach(function (p) {
        const anchor = {
          x: p.x, z: p.z, spread: p.spread || 4.8,
          yaw: Math.PI, modelRole: 'vip_woman'
        };
        const ped = makePedAt(p.x, p.z, 'escort', anchor);
        if (ped) ped.chooseEscortTarget();
      });
      // Massage parlor parking lot: curated women work the lot as escorts.
      ((CC.Details && CC.Details.massageParkingSpots) || []).forEach(function (p) {
        const anchor = {
          x: p.x, z: p.z, spread: p.spread || 5.5,
          yaw: Math.PI, modelRole: 'vip_woman'
        };
        makePedAt(p.x, p.z, 'escort', anchor);
      });
      ((CC.Details && CC.Details.clubEntranceSpots) || []).forEach(function (p) {
        const anchor = { x: p.x, z: p.z, spread: 2.5, yaw: Math.PI, modelRole: 'woman' };
        makePedAt(p.x, p.z, 'escort', anchor);
      });
      // Deakon Seafood dock workers/loiterers.
      ((CC.Details && CC.Details.beaconDockSpots) || []).forEach(function (p, i) {
        const anchor = { x: p.x, z: p.z, spread: 2.8, yaw: Math.PI };
        const ped = makePedAt(p.x, p.z, 'worker', anchor);
        if (ped) NPCSystem.businessPatrons++;
      });
      // Ordinary shoppers and loiterers outside every business frontage.
      ((CC.Details && CC.Details.businessCrowdSpots) || []).forEach(function (spot) {
        const busy = /CORAL CLUB|TAVERN|BAR|LOUNGE|DINER|MOTEL|LIQUOR/i.test(spot.name);
        const count = busy ? 3 : 2;
        for (let i = 0; i < count; i++) {
          const anchor = {
            x: spot.x + U.randRange(rng, -spot.spread * 0.8, spot.spread * 0.8),
            z: spot.z + U.randRange(rng, -spot.spread * 0.5, spot.spread * 0.5),
            spread: spot.spread, yaw: Math.PI
          };
          const ped = makePedAt(anchor.x, anchor.z, 'patron', anchor);
          if (!ped) continue;
          ped.chooseEscortTarget();
          NPCSystem.businessPatrons++;
        }
      });
      // No Tell Motel regulars work the parking apron and approach stopped cars.
      ((CC.Details && CC.Details.motelSpots) || []).forEach(function (spot) {
        for (let i = 0; i < 5; i++) {
          const anchor = {
            x: spot.x + U.randRange(rng, -15, 15),
            z: spot.z + U.randRange(rng, -5, 6),
            spread: spot.spread, yaw: Math.PI, motel: true, slot: i,
            modelRole: 'vip_woman'
          };
          makePedAt(anchor.x, anchor.z, 'escort', anchor);
        }
      });

      const homeCount = Math.min(8, Math.floor(homes.length * 0.12));
      for (let i = 0; i < homeCount; i++) {
        const h = homes[Math.floor(rng() * homes.length)];
        const a = rng() * Math.PI * 2;
        const anchor = {
          x: h.x + Math.cos(a) * 14,
          z: h.z + Math.sin(a) * 14,
          spread: 16,
          yaw: a
        };
        makePedAt(anchor.x, anchor.z, 'escort', anchor);
      }

      // Sidewalk strollers.
      for (let i = 0; i < 12 && paved.length; i++) {
        const road = U.pick(rng, paved);
        const p = CC.sampleRoad(road, rng() * road._length);
        const side = rng() < 0.5 ? 1 : -1;
        const x = p.x + p.dz * side * (road.width * 0.5 + U.randRange(rng, 3, 7));
        const z = p.z - p.dx * side * (road.width * 0.5 + U.randRange(rng, 3, 7));
        makePedAt(x, z, rng() < 0.4 ? 'walk' : 'idle');
      }
      // Beat cops walking the streets and guarding the station entrance.
      for (let i = 0; i < 8 && paved.length; i++) {
        const road = U.pick(rng, paved);
        const p = CC.sampleRoad(road, rng() * road._length);
        const side = rng() < 0.5 ? 1 : -1;
        const off = road.width * 0.5 + U.randRange(rng, 2.5, 5.5);
        const cop = makePedAt(p.x + p.dz * side * off, p.z - p.dx * side * off, 'cop');
        if (cop) cop.chooseTarget();
      }
      const station = CC.policeSpawn || { x: 200, z: 2 };
      [[-6, -2], [6, -2]].forEach(function (o) {
        const cop = makePedAt(station.x + o[0], station.z + o[1], 'cop');
        if (cop) cop.chooseTarget();
      });
      // Roving crews work the streets: they wave guns at pedestrians and grab
      // parked cars, then cruise off in the stolen ride.
      for (let g = 0; g < 3 && paved.length; g++) {
        const gang = { id: g };
        const road = U.pick(rng, paved);
        const p = CC.sampleRoad(road, U.randRange(rng, 30, Math.max(40, road._length - 30)));
        const side = rng() < 0.5 ? 1 : -1;
        const off = road.width * 0.5 + U.randRange(rng, 5, 9);
        for (let m = 0; m < 3; m++) {
          const ped = makePedAt(
            p.x + p.dz * side * off + U.randRange(rng, -2, 2),
            p.z - p.dx * side * off + U.randRange(rng, -2, 2),
            'gang', { gang: gang, spread: 45 }
          );
          if (ped) ped.chooseGangTarget();
        }
      }

      // Beach walkers and fishers.
      for (let i = 0; i < 7; i++) {
        const south = rng() < 0.55;
        let x, z;
        if (south) {
          x = U.randRange(rng, -270, 320);
          z = CC.coast.southLine(x) - U.randRange(rng, 5, 18);
        } else {
          z = U.randRange(rng, -320, 250);
          x = CC.coast.westLine(z) + U.randRange(rng, 5, 18);
        }
        const ped = makePedAt(x, z, rng() < 0.4 ? 'fish' : 'walk');
        if (ped && ped.role === 'walk') ped.chooseTarget();
      }
      // Boardwalk strollers keep to the wooden planks of the wide promenade.
      // Details.boardwalkPath(z, off) takes off in metres from the shoreline,
      // so the deck centre is 18 m out; lateral path offsets are added to that.
      const bwx = CC.Details && CC.Details.boardwalkPath;
      if (bwx) {
        const bwZone = (CC.Details && CC.Details.boardwalkZone) || {};
        const bwWaterHalf = bwZone.waterHalf != null ? bwZone.waterHalf : 4.8;
        const bwLandHalf = bwZone.landHalf != null ? bwZone.landHalf : 4.8;
        const bwBase = 18;
        const bwLatMin = -bwWaterHalf + 1.0;
        // Keep NPC walkers in the clear water-side lane when the boardwalk
        // storefronts occupy the landward half of the promenade.
        const hasStores = !!(CC.Details && CC.Details.boardwalkStores > 0);
        const bwLatMax = hasStores ? 1.6 : (bwLandHalf - 1.4);
        const bwPathAt = function (z, lat) { return bwx(z, bwBase + (lat || 0)); };
        const bwPath = { minZ: -338, maxZ: -204, xAt: bwPathAt, offset: 0 };
        // The old boxy boardwalk characters were retired; use rigged people from
        // the Characters_Extras_01 pack only along the promenade.
        for (let i = 0; i < 14; i++) {
          const z = U.randRange(rng, bwPath.minZ, bwPath.maxZ);
          const lat = U.randRange(rng, bwLatMin, bwLatMax);
          const owner = {
            path: { minZ: bwPath.minZ, maxZ: bwPath.maxZ, xAt: bwPathAt, offset: lat },
            // Surface resolver returns the boardwalk plank top (+1.07 m).
            deckOffset: 0,
            yaw: Math.PI * 0.5,
            modelRole: 'boardwalk_extra'
          };
          const walker = new Pedestrian(scene, bwPathAt(z, lat), z,
            'boardwalk', owner);
          NPCSystem.pedestrians.push(walker);
          walker.choosePathTarget();
          this.boardwalkWalkers++;
        }
      }
      // Pier walkers and anglers sit on the deck itself, so they are created
      // directly instead of going through the land-only makePedAt helper.
      const pierPath = CC.Details && CC.Details.pierPath;
      if (pierPath && typeof CC.Details.pierDeckY === 'number') {
        for (let i = 0; i < 6; i++) {
          const x = U.randRange(rng, pierPath.minX, pierPath.maxX);
          const z = pierPath.z + U.randRange(rng, -2, 2);
          const walker = new Pedestrian(scene, x, z, 'pierwalk', {
            path: pierPath, deckY: CC.Details.pierDeckY, yaw: -Math.PI / 2
          });
          NPCSystem.pedestrians.push(walker);
          walker.choosePathTarget();
          this.pierWalkers++;
        }
        for (let i = 0; i < 5; i++) {
          const x = U.randRange(rng, pierPath.minX, pierPath.maxX);
          const z = pierPath.z + U.randRange(rng, -3, 3);
          const fisher = new Pedestrian(scene, x, z, 'pierfish', {
            path: pierPath, deckY: CC.Details.pierDeckY, yaw: -Math.PI / 2
          });
          NPCSystem.pedestrians.push(fisher);
          fisher.choosePathTarget();
          this.pierFishers++;
        }
      }
      // Dog walkers near homes.
      for (let i = 0; i < 5 && i < homes.length; i++) {
        const h = homes[Math.floor(rng() * homes.length)];
        const a = rng() * Math.PI * 2;
        const owner = makePedAt(h.x + Math.cos(a) * 9, h.z + Math.sin(a) * 9, 'walk');
        if (owner) makePedAt(owner.position.x + 1, owner.position.z - 1, 'dog', owner);
      }
      // Plenty of free-roaming dogs, with a few more near the homes.
      for (let i = 0; i < 26; i++) {
        if (i < 8 && homes.length) {
          const h = homes[Math.floor(rng() * homes.length)];
          const a = rng() * Math.PI * 2;
          let s = { x: h.x + Math.cos(a) * U.randRange(rng, 5, 16), z: h.z + Math.sin(a) * U.randRange(rng, 5, 16) };
          if (CC.coast.isWater(s.x, s.z) || onKartTrack(s.x, s.z, 1.5)) s = findLandSpot(2);
          if (!onKartTrack(s.x, s.z, 1.5)) NPCSystem.dogs.push(new Dog(scene, s.x, s.z));
        } else {
          const s = findLandSpot(2);
          NPCSystem.dogs.push(new Dog(scene, s.x, s.z));
        }
      }
      // Loose stray dogs work the amusement park midway. They stay inside the
      // fenced-in guest area instead of wandering off into traffic.
      const dogZone = CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.amusement;
      if (dogZone) {
        const home = { x: dogZone.x, z: dogZone.z, spread: Math.min(dogZone.w, dogZone.h) * 0.42 };
        for (let i = 0; i < 12; i++) {
          let x = dogZone.x, z = dogZone.z, ok = false;
          for (let tries = 0; tries < 16; tries++) {
            const a = rng() * Math.PI * 2;
            const d = U.randRange(rng, 6, home.spread);
            x = dogZone.x + Math.cos(a) * d;
            z = dogZone.z + Math.sin(a) * d;
            if (CC.coast.isWater(x, z)) continue;
            if (onKartTrack(x, z, 2.0)) continue;
            ok = true;
            break;
          }
          if (!ok) continue;
          NPCSystem.dogs.push(new Dog(scene, x, z, home));
          this.amusementDogs++;
        }
      }
      // Rabbits and squirrels dart through the grass and the edge of the woods.
      for (let i = 0; i < 44; i++) {
        const s = findLandSpot(2);
        NPCSystem.critters.push(new Critter(scene, s.x, s.z, i % 2 ? 'rabbit' : 'squirrel'));
      }
      // Desert foxes trot along the roadsides.
      for (let i = 0; i < 5; i++) {
        const s = findLandSpot(2);
        NPCSystem.critters.push(new Critter(scene, s.x, s.z, 'fox'));
      }
      // Gulls over the water, songbirds over the town and the trees.
      for (let i = 0; i < 30; i++) {
        const z = U.randRange(rng, C.ASSET_WORLD.minZ + 20, C.ASSET_WORLD.maxZ - 20);
        const x = CC.coast.westLine(z) + U.randRange(rng, 12, 150);
        NPCSystem.birds.push(new Bird(scene, 'gull', x, z));
      }
      for (let i = 0; i < 34; i++) {
        const s = findLandSpot(8);
        NPCSystem.birds.push(new Bird(scene, 'song', s.x, s.z));
      }
      // Gull flock wheeling over the deep-water port.
      for (let i = 0; i < 10; i++) {
        NPCSystem.birds.push(new Bird(scene, 'gull',
          344 + U.randRange(rng, -70, 70), -1852 + U.randRange(rng, -70, 70)));
      }
      // Ponds: ducks paddle every pool, with an alligator patrolling each of
      // the larger ones (including Willow Pond beside the community park).
      const ponds = (CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.ponds) || [];
      ponds.forEach(function (pond) {
        if (!(pond && pond.r > 0)) return;
        const duckCount = pond.park ? 6 : 4;
        for (let i = 0; i < duckCount; i++) {
          NPCSystem.ducks.push(new Duck(scene, pond, i));
        }
        if (pond.r >= 20) NPCSystem.alligators.push(new Alligator(scene, pond));
      });
      // Lower Neon City Island wildlife: free-roaming dogs and alligators
      // spread around the outer shelf/beach (animal-system wildlife is added
      // separately by AnimalSystem).
      if (CC.PortalIsland && typeof CC.PortalIsland.isLowerLevel === 'function') {
        for (let i = 0; i < 16; i++) {
          const s = findIslandLowerSpot(3, 165, 272);
          if (!s) break;
          const home = { x: s.x, z: s.z, spread: 38 + (i % 3) * 10, islandLower: true };
          NPCSystem.dogs.push(new Dog(scene, s.x, s.z, home));
        }
        for (let i = 0; i < 10; i++) {
          const s = findIslandLowerSpot(2, 210, 282);
          if (!s) break;
          NPCSystem.alligators.push(new Alligator(scene, {
            x: s.x, z: s.z, spread: 34 + (i % 2) * 12
          }));
        }
      }
      // Army platoons muster at the airport compound, march a road route to a
      // community site, then turn around and come home before the next detail.
      const outpost = (CC.Details && CC.Details.outpostPos) ||
        (CC.militaryOutpost ? CC.militaryOutpost() : null);
      if (outpost) {
        const destinations = CC.platoonDestinations ? CC.platoonDestinations() : [];
        for (let i = 0; i < 3; i++) {
          const platoon = new Platoon(scene, i, outpost, destinations);
          NPCSystem.platoons.push(platoon);
          NPCSystem.soldiers.push.apply(NPCSystem.soldiers, platoon.members);
        }
      }
      // Iranian platoon marching randomly around the neon city island.
      if (CC.PortalIsland) {
        const islandPlatoon = new IslandPlatoon(scene);
        NPCSystem.platoons.push(islandPlatoon);
        NPCSystem.soldiers.push.apply(NPCSystem.soldiers, islandPlatoon.members);
        // Robo-soldier patrols roaming the entire lower level (outer shelf):
        // north woods, west/southwest fields, east/southeast and south rim.
        const lowerRoutes = [
          [[-120,-2030],[-60,-2080],[20,-2100],[100,-2080],[170,-2040],[210,-1990],[160,-2020],[80,-2015],[0,-2025],[-70,-2005]],
          [[-150,-1940],[-190,-1880],[-195,-1810],[-170,-1740],[-120,-1695],[-108,-1770],[-120,-1850],[-100,-1900]],
          [[182,-1710],[188,-1655],[215,-1618],[248,-1665],[244,-1730],[205,-1760],[184,-1745]],
          [[10,-1568],[60,-1566],[110,-1566],[160,-1574],[198,-1598],[214,-1650],[200,-1700],[170,-1685],[150,-1640],[120,-1598],[90,-1580],[50,-1577]]
        ];
        lowerRoutes.forEach(function (coords, li) {
          const platoon = new IslandPlatoon(scene, {
            lowerLevel: true,
            route: coords.map(function (p) { return { x: p[0], z: p[1] }; }),
            members: 5,
            speed: 1.95 + li * 0.07,
            offset: (li * 0.27) % 1
          });
          NPCSystem.platoons.push(platoon);
          NPCSystem.soldiers.push.apply(NPCSystem.soldiers, platoon.members);
        });
      }
      // Armed security guards patrol the airport apron and main entrance gate.
      if (CC.Details && CC.Details.airport) {
        const guardRoutes = buildAirportGuardRoutes();
        for (let gi = 0; gi < guardRoutes.length; gi++) {
          const guard = new AirportGuard(scene, guardRoutes[gi], gi);
          NPCSystem.airportGuards.push(guard);
          NPCSystem.soldiers.push(guard);
        }
      }
      // Wehrmacht sentries and foot patrols secure the air-defense compound.
      if (CC.Details && CC.Details.airDefense) {
        const airDefenseRoutes = buildAirDefenseGuardRoutes();
        for (let gi = 0; gi < airDefenseRoutes.length; gi++) {
          const guard = new AirportGuard(scene, airDefenseRoutes[gi], gi);
          NPCSystem.airDefenseGuards.push(guard);
          NPCSystem.soldiers.push(guard);
        }
        CC.Details.airDefenseGuards = NPCSystem.airDefenseGuards;
      }
      // Wehrmacht platoon guards the downloaded aerodrome south of Neon City
      // Island: two sentries, an apron perimeter patrol and a flightline patrol.
      if (CC.World && CC.World.aerodrome) {
        const aerodromeRoutes = buildAerodromeGuardRoutes();
        for (let gi = 0; gi < aerodromeRoutes.length; gi++) {
          const guard = new AirportGuard(scene, aerodromeRoutes[gi], gi);
          NPCSystem.aerodromeGuards.push(guard);
          NPCSystem.soldiers.push(guard);
        }
        CC.World.aerodrome.guards = NPCSystem.aerodromeGuards;
        CC.World.aerodrome.guardPlatoon = {
          rigKey: SOLDIER_RIG_KEYS.wehrmacht,
          count: NPCSystem.aerodromeGuards.length
        };
      }
      // Rus soldiers guard the oil refinery gate/dock and patrol the yard.
      if (CC.OilRefinery && CC.OilRefinerySite) {
        const refineryRoutes = buildRefineryGuardRoutes();
        for (let gi = 0; gi < refineryRoutes.length; gi++) {
          const route = refineryRoutes[gi];
          route.rigKey = SOLDIER_RIG_KEYS.rus;
          route.weapon = 'ak';
          route.height = 1.9;
          const guard = new AirportGuard(scene, route, gi);
          NPCSystem.refineryGuards.push(guard);
          NPCSystem.soldiers.push(guard);
        }
      }
      // Aircraft circling overhead and boats plying the bay.
      for (let i = 0; i < 4; i++) NPCSystem.aircraft.push(new Aircraft(scene, 'plane'));
      for (let i = 0; i < 3; i++) NPCSystem.aircraft.push(new Aircraft(scene, 'helicopter'));
      // Shahed-136 squadron: 3 drones launch conventionally from Neon City Island
      // runway, circle until all 3 airborne, then fly in formation to main map.
      NPCSystem.droneCrashes = 0;
      NPCSystem.dronesShotDown = 0;
      NPCSystem.launchShahed({});
      
      // Periodic squadron launches: new 3-drone squadron every 4-6 minutes
      NPCSystem._shahedSquadronTimer = U.randRange(rng, 240, 360);
      NPCSystem._shahedSquadronInterval = function(dt) {
        this._shahedSquadronTimer -= dt;
        if (this._shahedSquadronTimer <= 0) {
          // Do not cut off a squadron still on the island / transit route.
          // Once it is on mission or destroyed, replace it with a fresh
          // launch from the island.
          const f = shahedFormation;
          const inProgress = f &&
            (f.state === 'launching' || f.state === 'forming' || f.state === 'transit') &&
            this.drones.some(d => d && !d.disabled && d.state !== 'crashed');
          if (inProgress) {
            this._shahedSquadronTimer = 20;
            return;
          }
          this.launchShahed({});
          this._shahedSquadronTimer = U.randRange(rng, 240, 360);
        }
      };
      NPCSystem.airDefense = new AirDefenseBattery(scene, this.effects);
      const legacyCommercialShips = [];
      for (let i = 0; i < 3; i++) {
        const v = new Watercraft(scene, 'ship');
        legacyCommercialShips.push(v);
        NPCSystem.watercraft.push(v);
      }
      for (let i = 0; i < 9; i++) NPCSystem.watercraft.push(new Watercraft(scene, 'boat'));
      // Navy warships patrolling the shipping lanes.
      for (let i = 0; i < 4; i++) NPCSystem.watercraft.push(new Watercraft(scene, 'warship'));
      // Commercial traffic: container ships and fuel tankers all follow a
      // fixed, evenly spaced ocean schedule serving the Neon City Island oil
      // terminal. They are independent of NPC steering/collision behavior.
      if (CC.port && CC.PortalIsland && CC.PortalIsland.ISLAND) {
        const route = commercialLoop();
        const commercialFleet = [];
        for (let i = 0; i < 6; i++) {
          const kind = i < 3 ? 'ship' : 'tanker';
          const v = new Watercraft(scene, kind);
          // Keep the construction-time RNG stream aligned with the old fleet.
          U.randRange(rng, 5, 7);
          commercialFleet.push(v);
          NPCSystem.watercraft.push(v);
        }
        const shipPool = legacyCommercialShips.concat(commercialFleet.filter(function (v) {
          return v.kind === 'ship';
        }));
        const tankerPool = commercialFleet.filter(function (v) {
          return v.kind === 'tanker';
        });
        const total = shipPool.length + tankerPool.length;
        let shipI = 0, tankerI = 0;
        for (let slot = 0; slot < total; slot++) {
          const useTanker = slot % 3 === 2;
          const v = useTanker ? tankerPool[tankerI++] : shipPool[shipI++];
          v.setupCommercialSchedule(route, slot, total,
            useTanker ? route.sTanker : route.sContainer);
        }
      }

      // Every public human/dog pedestrian already received a downloaded model
      // inside its constructor via CC.NpcCasting (mixed + locally deduplicated).
      // Keep the legacy list populated for diagnostics and older harnesses.
      const DL = CC.DownloadedCharacterLoader;
      NPCSystem.downloadedPedestrians = this.pedestrians.filter(function (ped) {
        return !!(ped.downloaded || ped.modelAdapter || ped.rig);
      });

      // Roaming cockroaches: oversized pests that scurry around buildings and
      // roadside lots. They opt in to the baked animated "giant cockroach" GLB
      // so the town feels alive without touching ordinary townsfolk.
      NPCSystem.roaches = [];
      // Twice the old population. Flight and landing behavior stay unchanged:
      // a roach flies straight to a new spot, then patrols around that spot.
      const roachCount = DL && DL.creatureKeys && DL.creatureKeys.indexOf('roach') >= 0 ? 8 : 0;
      // Giant, easy-to-spot pests. The old 0.9 scale at 80+ units away made
      // them effectively invisible to a player just starting on the road.
      const ROACH_SCALE = 2;
      const ROACH_RADIUS = 1.4;
      const roachObstacles = CC.World.obstacles || [];
      const roachSpotClear = function (x, z) {
        for (let i = 0; i < roachObstacles.length; i++) {
          const o = roachObstacles[i];
          if (U.distance2D(x, z, o.x, o.z) < (o.r || 1) + 2) return false;
        }
        return true;
      };
      const placedRoaches = [];
      for (let i = 0; i < roachCount; i++) {
        let spot = null;
        let bestNear = null;
        let bestDistance = Infinity;
        const nearStart = i < roachCount / 2;
        const attempts = nearStart ? 160 : 60;
        for (let attempt = 0; attempt < attempts && !spot; attempt++) {
          const candidate = findLandSpot(4);
          if (!roachSpotClear(candidate.x, candidate.z)) continue;
          if (placedRoaches.some(function (p) {
            return U.distance2D(candidate.x, candidate.z, p.x, p.z) < 16;
          })) continue;
          const nr = CC.nearestRoad(candidate.x, candidate.z);
          const roadDistance = nr ? nr.dist : 0;
          // Half the roaches stay close to the starting road so players meet
          // them early; the rest scatter across the wider town.
          const fromStart = U.distance2D(candidate.x, candidate.z, -106, -35);
          if (nearStart) {
            if (roadDistance > 35) continue;
            if (fromStart >= 18 && fromStart <= 70) { spot = candidate; break; }
            // Keep the closest clear roadside spot even if the tight ring missed.
            if (fromStart >= 18 && fromStart < bestDistance) {
              bestNear = candidate;
              bestDistance = fromStart;
            }
          } else {
            if (roadDistance > 22) continue;
            spot = candidate;
          }
        }
        if (!spot && nearStart && bestNear) spot = bestNear;
        if (!spot) spot = findLandSpot(4);
        placedRoaches.push(spot);
        const roach = new Pedestrian(scene, spot.x, spot.z, 'roach');
        roach.homeRadius = 8;
        roach.radius = ROACH_RADIUS;
        roach.target.set(spot.x + U.randRange(rng, -4, 4), spot.z + U.randRange(rng, -4, 4));
        roach.attachDownloaded('roach', {
          scale: ROACH_SCALE, radius: ROACH_RADIUS, moving: true, clip: 'Run'
        });
        NPCSystem.pedestrians.push(roach);
        NPCSystem.roaches.push(roach);
      }
    },
    resolveVehicleCollisions(player, dt) {
      const actors = [];
      const addActor = function (kind, ref, group, x, z, heading, hw, hl, dynamic, mass) {
        actors.push({
          kind: kind, ref: ref, group: group || null,
          x: x, z: z, heading: heading || 0,
          hw: hw, hl: hl,
          dynamic: !!dynamic,
          mass: Math.max(1, mass || (hw * hl * 4)),
          rad: Math.hypot(hw, hl),
          _hit: false
        });
      };
      // Player ground vehicle.
      if (player && !player.isPedestrian && !player.isAircraft &&
          !(player.spec && (player.spec.water || player.spec.submarine)) &&
          !player.exploded && player.group && player.group.visible && player.pos) {
        const c = actorCollisionDims(player, player.group);
        addActor('player', player, player.group, player.pos.x, player.pos.z,
          player.heading || player.group.rotation.y, c.halfWidth, c.halfLength, true, (player.spec && player.spec.radius) || 1.5);
      }
      const addList = (list, kind, dynamic) => {
        if (!list) return;
        for (let i = 0; i < list.length; i++) {
          const a = list[i];
          if (!a || a.disabled || a.stolen || !a.group) continue;
          const g = a.group;
          const c = actorCollisionDims(a, g);
          const x = a.pos && kind === 'police' ? a.pos.x : g.position.x;
          const z = a.pos && kind === 'police' ? a.pos.z : g.position.z;
          const h = kind === 'police' && a.heading != null ? a.heading : g.rotation.y;
          addActor(kind, a, g, x, z, h, c.halfWidth, c.halfLength, dynamic,
            ((a.visual && a.visual.spec && a.visual.spec.radius) || 1.5) * 1.15);
        }
      };
      addList(this.traffic, 'traffic', true);
      addList(this.gangCars, 'traffic', true);
      addList(this.policeCars, 'police', true);
      addList(this.buses, 'bus', true);
      addList(this.parkedCars, 'parked', false);
      const statics = getStaticVehicleColliders();
      for (let i = 0; i < statics.length; i++) {
        const st = statics[i];
        // Skip static cars whose owning site was hidden/removed.
        if (st.group && st.group.parent == null) continue;
        addActor('static', st, st.group, st.x, st.z, st.heading, st.hw, st.hl, false, 0);
      }
      if (actors.length < 2) return;
      const now = CC.Game && CC.Game.time != null ? CC.Game.time : 0;
      for (let pass = 0; pass < 6; pass++) {
        let moved = false;
        for (let i = 0; i < actors.length; i++) {
          const A = actors[i];
          for (let j = i + 1; j < actors.length; j++) {
            const B = actors[j];
            if (!A.dynamic && !B.dynamic) continue;
            const dx = B.x - A.x, dz = B.z - A.z;
            const rr = A.rad + B.rad + 0.06;
            if (dx * dx + dz * dz > rr * rr) continue;
            const hit = vehicleObbHit(A, B, 0.01);
            if (!hit) continue;
            moved = true;
            const invA = A.dynamic ? (1 / A.mass) : 0;
            const invB = B.dynamic ? (1 / B.mass) : 0;
            const invSum = invA + invB || 1;
            const shareA = invA / invSum;
            const shareB = invB / invSum;
            // Separate along the SAT normal (A -> B).
            if (shareA > 0) applyVehiclePush(A, -hit.nx * hit.overlap * shareA, -hit.nz * hit.overlap * shareA);
            if (shareB > 0) applyVehiclePush(B, hit.nx * hit.overlap * shareB, hit.nz * hit.overlap * shareB);
            if (!A._hit) { A._hit = true; dampCollidedActor(A); }
            if (!B._hit) { B._hit = true; dampCollidedActor(B); }
            // Crash feedback for the player when a real driveable contact occurs.
            const playerActor = A.kind === 'player' ? A : (B.kind === 'player' ? B : null);
            if (playerActor && playerActor.ref.registerCrash) {
              const other = playerActor === A ? B : A;
              const otherSpeed = other.ref && other.ref.speed != null ? Math.abs(other.ref.speed) : 0;
              const impact = Math.max(Math.abs(playerActor.ref.speed || 0), otherSpeed);
              if (impact > 7 && now - (playerActor.ref._vehicleCrashAt == null ? -99 : playerActor.ref._vehicleCrashAt) > 0.7) {
                playerActor.ref._vehicleCrashAt = now;
                playerActor.ref.registerCrash(impact);
              }
            }
          }
        }
        if (!moved) break;
      }
    },
    // Keep a steady stream of traffic around the player even on short or
    // one-way-leaning road networks. Distant NPC cars are recycled onto nearby
    // paved-road points approaching the player, so no extra meshes or AI cost
    // are added while the roads never go completely quiet.
    topUpLocalTraffic(player, dt) {
      if (!player || !player.pos || !this.traffic || !this.traffic.length) return;
      if (CC.CutsceneManager && CC.CutsceneManager.isPlaying &&
          CC.CutsceneManager.isPlaying()) return;
      this._trafficRespawnTimer = (this._trafficRespawnTimer || 0) - dt;
      if (this._trafficRespawnTimer > 0) return;
      this._trafficRespawnTimer = 1.35;
      const px = player.pos.x, pz = player.pos.z;
      const nr = CC.nearestRoad ? CC.nearestRoad(px, pz, 'paved') : null;
      const playerRoad = nr ? CC.roadDefs[nr.roadIndex] : null;
      let local = 0, sameRoad = 0;
      for (let i = 0; i < this.traffic.length; i++) {
        const car = this.traffic[i];
        if (!car || car.disabled || car.stolen) continue;
        const d = Math.hypot(car.group.position.x - px, car.group.position.z - pz);
        if (d < 155) {
          local++;
          if (playerRoad && car.road === playerRoad) sameRoad++;
        }
      }
      const wantLocal = 6, wantSame = 2;
      if (local >= wantLocal && sameRoad >= wantSame) return;
      const roads = this._trafficRoads || [];
      if (!roads.length) return;
      const sampleStep = 18;
      const cand = this._trafficCand || (this._trafficCand = []);
      cand.length = 0;
      const sameOnly = sameRoad < wantSame && !!playerRoad;
      for (let r = 0; r < roads.length; r++) {
        const road = roads[r];
        if (!road || !(road._length > 1)) continue;
        if (sameOnly && road !== playerRoad) continue;
        if (!road._npcTrafficSamples) {
          const samples = [];
          const n = Math.max(2, Math.floor(road._length / sampleStep) + 1);
          for (let k = 0; k < n; k++) {
            const s = (k + 0.5) * road._length / n;
            const p = CC.sampleRoad(road, s);
            samples.push({ x: p.x, z: p.z, dx: p.dx, dz: p.dz, s: s });
          }
          road._npcTrafficSamples = samples;
        }
        const samples = road._npcTrafficSamples;
        for (let k = 0; k < samples.length; k++) {
          const sm = samples[k];
          const d = Math.hypot(sm.x - px, sm.z - pz);
          if (d < 48 || d > 168) continue;
          // Prefer points far enough from the player to avoid visible pop-in.
          cand.push({ road: road, sample: sm, dist: d });
        }
      }
      if (!cand.length) return;
      // Farther approach points are less likely to be in view; middle distance
      // (~85-120 m) gives quick, readable traffic flow.
      cand.sort(function (a, b) {
        return Math.abs(a.dist - 95) - Math.abs(b.dist - 95);
      });
      const farCars = this._trafficFarCars || (this._trafficFarCars = []);
      farCars.length = 0;
      for (let i = 0; i < this.traffic.length; i++) {
        const car = this.traffic[i];
        if (!car || car.disabled || car.stolen) continue;
        const d = Math.hypot(car.group.position.x - px, car.group.position.z - pz);
        if (d > 210) farCars.push({ car: car, dist: d });
      }
      if (!farCars.length) return;
      farCars.sort(function (a, b) { return b.dist - a.dist; });
      let moved = 0;
      const maxMoves = 2;
      for (let fi = 0; fi < farCars.length && moved < maxMoves; fi++) {
        const car = farCars[fi].car;
        const old = {
          road: car.road, s: car.s, dir: car.dir, speed: car.speed,
          target: car.target, behavior: car.behavior, lane: car.laneOffset,
          laneTarget: car.laneTarget, baseSpeed: car.baseSpeed,
          behaviorTimer: car.behaviorTimer
        };
        let placed = false;
        for (let ci = 0; ci < cand.length && ci < 50 && !placed; ci++) {
          const c = cand[ci];
          const sm = c.sample;
          const toward = (px - sm.x) * sm.dx + (pz - sm.z) * sm.dz;
          let dir = c.road.oneWay ? c.road.oneWay : (toward >= 0 ? 1 : -1);
          car.road = c.road;
          car.s = sm.s;
          car.dir = dir;
          car.laneOffset = car.lane = car.laneTarget = car.baseLane;
          car.syncSpawnPose();
          const col = car.visual.collision;
          if (!spawnPoseClear(car.group.position.x, car.group.position.z,
              car.group.rotation.y, col.halfWidth, col.halfLength, 1.0, car.group)) {
            continue;
          }
          // Also avoid topping up directly on top of another moving car.
          let tooCloseToCar = false;
          for (let ti = 0; ti < this.traffic.length; ti++) {
            const other = this.traffic[ti];
            if (!other || other === car || other.disabled || !other.group) continue;
            const dxo = other.group.position.x - car.group.position.x;
            const dzo = other.group.position.z - car.group.position.z;
            if (dxo * dxo + dzo * dzo < 11 * 11) { tooCloseToCar = true; break; }
          }
          if (tooCloseToCar) continue;
          const dxp = car.group.position.x - px, dzp = car.group.position.z - pz;
          if (dxp * dxp + dzp * dzp < 44 * 44) continue;
          // Reset transient AI state so recycled cars merge cleanly.
          car.speed = Math.max(5, car.baseSpeed * 0.86);
          car.target = car.baseSpeed;
          car.behavior = 'normal';
          car.behaviorTimer = U.randRange(recklessRng, 5, 12);
          car.avoidTimer = 0;
          car.yieldingPed = false;
          car.avoidingSoldiers = false;
          car._accDt = 0;
          car._pitch = 0;
          car._roll = 0;
          car.group.visible = true;
          placed = true;
          moved++;
          local++;
          if (playerRoad && c.road === playerRoad) sameRoad++;
          break;
        }
        if (!placed) {
          car.road = old.road; car.s = old.s; car.dir = old.dir;
          car.speed = old.speed; car.target = old.target;
          car.behavior = old.behavior; car.behaviorTimer = old.behaviorTimer;
          car.laneOffset = old.lane; car.laneTarget = old.laneTarget;
          car.baseSpeed = old.baseSpeed;
          car.syncSpawnPose();
        }
      }
    },
    // Resolve walking NPCs/animals against moving vehicles and each other.
    // Called by the game loop after ground vehicles, pedestrians, animals and
    // the animal systems have all updated for this frame.
    resolveDynamicWalkers(player) {
      resolveDynamicWalkerCollisions(this, player);
    },

    update(dt, player, world, audio) {
      this.currentPlayer = player;
      this.policeSighting = false;
      this.arrestCooldown = Math.max(0, this.arrestCooldown - dt);
      this.wantedGainCooldown = Math.max(0, this.wantedGainCooldown - dt);
      if (this._pendingReports && this._pendingReports.length) {
        for (let i = this._pendingReports.length - 1; i >= 0; i--) {
          const pending = this._pendingReports[i];
          pending.t -= dt;
          if (pending.t <= 0) {
            this._pendingReports.splice(i, 1);
            this.reportCrime(pending.reason);
          }
        }
      }
      this._animBudget = (this._animBudget || 0) + dt;
      const doAnim = this._animBudget >= 0.05;
      if (doAnim) this._animBudget = 0;
      this._doAnim = doAnim;
      if (this.companion && (!this.hookerState || this.hookerState.phase === 'idle') && player &&
          (player.isPedestrian || player.isAircraft || (player.spec && player.spec.water))) {
        this.completePrivateMoment(player.pos, player.heading);
      }

      // More stars put more cruisers on the chase, starting with the closest.
      // Ranking a dozen cars every frame during a chase is wasted work; a
      // quarter-second refresh is visually identical and much smoother.
      // Time trials suspend police pursuit so the course stays completable.
      const inTimeTrial = !!(CC.Game && CC.Game.activeChallenge && !CC.Game.freeRoam);
      const chaseable = !inTimeTrial && this.wanted && !player.isAircraft && !(player.spec && player.spec.water);
      this._chaseTimer -= dt;
      if (chaseable && this._chaseTimer <= 0) {
        const ranked = this.policeCars.filter(function (p) { return !p.disabled; }).sort(function (a, b) {
          return U.distance2D(a.pos.x, a.pos.z, player.pos.x, player.pos.z) -
            U.distance2D(b.pos.x, b.pos.z, player.pos.x, player.pos.z);
        });
        // Roll the pursuit in gradually instead of turning every nearby cruiser
        // loose in the same quarter-second. Four stars brings extra units out;
        // five and six stars commit the remaining patrol fleet.
        const wanted = this.wantedStars;
        const pursueCount = wanted >= 6 ? 8 : wanted >= 5 ? 7 : wanted >= 4 ? 6 : 1 + wanted;
        const activeCars = Math.min(this.policeCars.length, pursueCount);
        ranked.forEach(function (p, i) {
          const shouldChase = i < activeCars;
          if (shouldChase && !p.chase) p.chaseDelay = 1.5 + i * 2;
          if (!shouldChase) p.chaseDelay = 0;
          p.chase = shouldChase;
        });
        this._chaseTimer = 0.25;
      } else if (!chaseable) {
        this.policeCars.forEach(function (p) { p.chase = false; p.chaseDelay = 0; });
        this._chaseTimer = 0;
      }
      if (CC.TeenGangSystem && CC.TeenGangSystem.assignPolice) {
        CC.TeenGangSystem.assignPolice(dt, this);
      }

      // Marching columns move first so traffic avoids their current positions.
      // Distant traffic/platoons simulate at a reduced rate: their full AI
      // (road sampling, height queries, scans) ran every frame for cars the
      // player cannot see (render culling starts at 200 m). Throttled units
      // accumulate dt and update every 4th/8th frame, staggered by index so
      // the saved work spreads evenly instead of spiking on one frame.
      const simFrame = (this._simFrame = (this._simFrame || 0) + 1);
      const simDtFor = function (obj, idx, x, z) {
        obj._accDt = (obj._accDt || 0) + dt;
        const dx = x - player.pos.x, dz = z - player.pos.z;
        const d2 = dx * dx + dz * dz;
        let every = 1;
        if (d2 > 600 * 600) every = 8;
        else if (d2 > 240 * 240) every = 4;
        if (every > 1 && ((simFrame + idx) % every) !== 0) return 0;
        const r = obj._accDt;
        obj._accDt = 0;
        return r;
      };
      for (let i = 0; i < this.platoons.length; i++) {
        const pl = this.platoons[i];
        const lead = pl.members[0];
        const sdt = simDtFor(pl, i, lead ? lead.x : pl.home.x, lead ? lead.z : pl.home.z);
        if (sdt > 0) pl.update(sdt, player, world);
      }
      for (let i = 0; i < this.airportGuards.length; i++) {
        const guard = this.airportGuards[i];
        const sdt = simDtFor(guard, i, guard.x, guard.z);
        if (sdt > 0) guard.update(sdt, player);
      }
      for (let i = 0; i < this.airDefenseGuards.length; i++) {
        const guard = this.airDefenseGuards[i];
        const sdt = simDtFor(guard, i + 17, guard.x, guard.z);
        if (sdt > 0) guard.update(sdt, player);
      }
      for (let i = 0; i < this.aerodromeGuards.length; i++) {
        const guard = this.aerodromeGuards[i];
        const sdt = simDtFor(guard, i, guard.x, guard.z);
        if (sdt > 0) guard.update(sdt, player);
      }
      for (let i = 0; i < this.refineryGuards.length; i++) {
        const guard = this.refineryGuards[i];
        const sdt = simDtFor(guard, i, guard.x, guard.z);
        if (sdt > 0) guard.update(sdt, player);
      }
      for (let i = 0; i < this.cartelGuards.length; i++) {
        const guard = this.cartelGuards[i];
        const sdt = simDtFor(guard, i + 31, guard.x, guard.z);
        if (sdt > 0) guard.update(sdt, player);
      }
      const trafficCtx = this._trafficCtx;
      trafficCtx.drivers.length = 0;
      trafficCtx.drivers.push.apply(trafficCtx.drivers, this.traffic);
      trafficCtx.drivers.push.apply(trafficCtx.drivers, this.buses);
      trafficCtx.drivers.push.apply(trafficCtx.drivers, this.policeCars);
      trafficCtx.drivers.push.apply(trafficCtx.drivers, this.gangCars);
      trafficCtx.soldiers = this.soldiers;
      trafficCtx.pedestrians = this.pedestrians;
      // Vehicles are far more expensive to draw than to simulate. Keep every
      // car's AI running, but skip rendering groups beyond the fog band.
      const vpx = player.pos.x, vpz = player.pos.z;
      const q = CC.perfQuality || 1;
      const cullVehicles = function (list, radius) {
        const r2 = radius * radius;
        for (let i = 0; i < list.length; i++) {
          const car = list[i];
          const group = car && car.group;
          if (!group || car.disabled) continue;
          const p = car.pos || group.position;
          const dx = p.x - vpx, dz = p.z - vpz;
          const show = dx * dx + dz * dz < r2;
          if (group.visible !== show) group.visible = show;
        }
      };
      cullVehicles(this.traffic, 200 * q);
      cullVehicles(this.buses, 200 * q);
      cullVehicles(this.policeCars, 200 * q);
      cullVehicles(this.gangCars, 200 * q);
      for (let i = 0; i < this.parkedCars.length; i++) {
        const car = this.parkedCars[i];
        if (car.stolen) { if (car.group.visible) car.group.visible = false; continue; }
        const p = car.group.position;
        const dx = p.x - vpx, dz = p.z - vpz;
        const parkedR = 160 * q;
        const show = dx * dx + dz * dz < parkedR * parkedR;
        if (car.group.visible !== show) car.group.visible = show;
      }
      // Recycle distant cars onto nearby roads if the local traffic stream
      // thins out (short roads or one-way-leaning connection chains).
      this.topUpLocalTraffic(player, dt);
      // Lead-car checks only need cars on the same road. Rebuild this small
      // index once per frame instead of scanning every car from every car.
      const byRoad = trafficCtx.trafficByRoad ||
        (trafficCtx.trafficByRoad = new Map());
      // Clear each existing bucket in place instead of Map.clear()+new arrays
      // so the per-frame traffic index allocates no garbage.
      byRoad.forEach(function (bucket) { bucket.length = 0; });
      for (let i = 0; i < this.traffic.length; i++) {
        const car = this.traffic[i];
        if (car.disabled || !car.road) continue;
        let bucket = byRoad.get(car.road);
        if (!bucket) byRoad.set(car.road, bucket = []);
        bucket.push(car);
      }
      for (let i = 0; i < this.traffic.length; i++) {
        const car = this.traffic[i];
        if (car.disabled) continue;
        const sdt = simDtFor(car, i, car.group.position.x, car.group.position.z);
        if (sdt > 0) car.update(sdt, player, this.traffic, world, audio, trafficCtx);
      }
      for (let i = 0; i < this.buses.length; i++) {
        const bus = this.buses[i];
        if (bus.disabled) continue;
        const sdt = simDtFor(bus, i, bus.group.position.x, bus.group.position.z);
        if (sdt > 0) bus.update(sdt, player, this.buses, world, audio);
      }
      for (let i = 0; i < this.policeCars.length; i++) {
        const cop = this.policeCars[i];
        if (cop.disabled) continue;
        const sdt = simDtFor(cop, i, cop.group.position.x, cop.group.position.z);
        if (sdt > 0) cop.update(sdt, player, world, audio);
      }
      const solidPrev = { x: 0, y: 0, z: 0 };
      for (let i = 0; i < this.policeHelicopters.length; i++) {
        const h = this.policeHelicopters[i];
        if (h.disabled) continue;
        h._solidDampCd = Math.max(0, (h._solidDampCd || 0) - dt);
        solidPrev.x = h.group.position.x;
        solidPrev.y = h.group.position.y;
        solidPrev.z = h.group.position.z;
        h.update(dt, player, world, audio);
        if (CC.Solid && h.active && h.group.visible) {
          const d = CC.Solid.dimsForGroup(h.group, 4.4, 9.8);
          const hit = CC.Solid.resolveBox(h.group.position, h.heading,
            d.hw, d.hl, -0.5, 3.4, 'air', solidPrev, dt);
          if (hit) { h.pos.x = h.group.position.x; h.pos.z = h.group.position.z; }
        }
      }
      for (let i = 0; i < this.policeBoats.length; i++) {
        const b = this.policeBoats[i];
        if (b.disabled) continue;
        b._solidDampCd = Math.max(0, (b._solidDampCd || 0) - dt);
        solidPrev.x = b.group.position.x;
        solidPrev.y = b.group.position.y;
        solidPrev.z = b.group.position.z;
        b.update(dt, player, world, audio);
        if (CC.Solid) {
          const d = CC.Solid.dimsForGroup(b.group, 2.6, 7.6);
          const hit = CC.Solid.resolveBox(b.group.position, b.heading,
            d.hw, d.hl, -0.4, 3.0, 'water', solidPrev, dt);
          if (hit) {
            b.pos.x = b.group.position.x;
            b.pos.z = b.group.position.z;
            b.heading = U.angleLerp(b.heading, Math.atan2(hit.nx, hit.nz), 0.22);
            if (!(b._solidDampCd > 0)) {
              b._solidDampCd = 0.35;
              b.speed *= 0.55;
            }
          }
        }
      }
      this.gangMessageCooldown = Math.max(0, this.gangMessageCooldown - dt);
      this.recklessMessageCooldown = Math.max(0, this.recklessMessageCooldown - dt);
      this.updateBeaconCustomer(dt);
      // Cached once instead of filtering every road on every gang pickup tick.
      if (!NPCSystem._pickupRoads) {
        NPCSystem._pickupRoads = CC.roadDefs.filter(function (r) {
          return r.type === 'paved' && r._length > 60 && !r.noNpcCars && !r.militaryOnly;
        });
      }
      const roads = NPCSystem._pickupRoads;
      for (let i = 0; i < this.pedestrians.length; i++) {
        const ped = this.pedestrians[i];
        if (!ped.isGang || !ped.inVehicle) continue;
        ped.pickupCooldown -= dt;
        if (ped.pickupCooldown > 0) continue;
        if (roads.length) {
          const road = U.pick(rng, roads);
          const p = CC.sampleRoad(road, U.randRange(rng, 20, road._length - 20));
          const side = rng() < 0.5 ? 1 : -1;
          const off = road.width * 0.5 + U.randRange(rng, 4, 8);
          const px = p.x + p.dz * side * off, pz = p.z - p.dx * side * off;
          ped.position.set(px, (CC.getSurfaceHeight ? CC.getSurfaceHeight(px, pz, { mode: 'pedestrian' }) : CC.heightAt(px, pz)) + (ped.footOffset || 0), pz);
        }
        ped.inVehicle = false;
        ped.group.visible = true;
        ped.crimeTimer = 1;
        ped.crimeTarget = null;
      }
      // Resolve an active struggle before the walking cops take their turn so
      // the grabbing officer can be held still and the UI reflects this frame.
      this.updateArrest(dt, player);
      const px = player.pos.x, pz = player.pos.z;
      for (let i = 0; i < this.pedestrians.length; i++) {
        const ped = this.pedestrians[i];
        const dx = ped.position.x - px, dz = ped.position.z - pz;
        const d2 = dx*dx + dz*dz;
        const pedR = 170 * q;
        const missionPed = !!ped._missionEnemy;
        if (missionPed && ped._missionHidden) {
          setGroupRendered(ped.group, false, this.scene || scene);
          continue;
        }
        const vis = missionPed ? true : d2 < pedR * pedR;
        setGroupRendered(ped.group, vis, this.scene || scene);
        if (!vis) continue;
        if (missionPed || d2 < 65*65 || this._doAnim || ped.isGang || ped.alerted || ped.fleeing) ped.update(dt, player, world);
      }
      for (let i = 0; i < this.gangCars.length; i++) {
        const gc = this.gangCars[i];
        if (gc.disabled) continue;
        const sdt = simDtFor(gc, i, gc.group.position.x, gc.group.position.z);
        if (sdt > 0) gc.update(sdt, player, this.gangCars, world, audio);
      }
      for (let i = 0; i < this.dogs.length; i++) {
        const a = this.dogs[i];
        const dx = a.position.x - px, dz = a.position.z - pz;
        const dogR = 180 * q;
        const far = dx*dx + dz*dz > dogR * dogR;
        setGroupRendered(a.group, !far, this.scene || scene);
        if (far) continue;
        const ox = a.position.x, oz = a.position.z;
        a.update(dt, player);
        if (CC.resolveObstacleSlide) {
          const hit = CC.resolveObstacleSlide(a.position, ox, oz, 0.42,
            { allowWoods: false, padding: 0.1 });
          if (hit) {
            a.position.y = CC.getSurfaceHeight
              ? CC.getSurfaceHeight(a.position.x, a.position.z, { mode: 'pedestrian' })
              : CC.heightAt(a.position.x, a.position.z);
            a.group.position.copy(a.position);
          }
        }
      }
      for (let i = 0; i < this.critters.length; i++) {
        const a = this.critters[i];
        const dx = a.position.x - px, dz = a.position.z - pz;
        const critterR = 190 * q;
        const far = dx*dx + dz*dz > critterR * critterR;
        setGroupRendered(a.group, !far, this.scene || scene);
        if (far) continue;
        const ox = a.position.x, oz = a.position.z;
        a.update(dt, player);
        if (CC.resolveObstacleSlide) {
          const beforeX = a.position.x, beforeZ = a.position.z;
          const hit = CC.resolveObstacleSlide(a.position, ox, oz, 0.34,
            { allowWoods: true, padding: 0.05 });
          if (hit) {
            a.position.y = CC.getSurfaceHeight
              ? CC.getSurfaceHeight(a.position.x, a.position.z, { mode: 'pedestrian' })
              : CC.heightAt(a.position.x, a.position.z);
            a.group.position.copy(a.position);
            const moved = Math.hypot(a.position.x - beforeX, a.position.z - beforeZ);
            if (moved < 0.02) {
              a._stuckTime = (a._stuckTime || 0) + dt;
              if (a._stuckTime > 0.45) {
                a._stuckTime = 0;
                a.chooseTarget();
                a.idleTimer = 0.2;
              }
            } else {
              a._stuckTime = 0;
            }
          } else {
            a._stuckTime = 0;
          }
        }
      }
      solidPrev.x = 0; solidPrev.y = 0; solidPrev.z = 0;
      for (let i = 0; i < this.birds.length; i++) {
        const b = this.birds[i];
        if (b.disabled) continue;
        const dx = b.group.position.x - px, dz = b.group.position.z - pz;
        const birdR = 260 * q;
        const vis = dx*dx + dz*dz < birdR * birdR;
        setGroupRendered(b.group, vis, this.scene || scene);
        if (vis) {
          solidPrev.x = b.group.position.x;
          solidPrev.y = b.group.position.y;
          solidPrev.z = b.group.position.z;
          b.update(dt);
          if (CC.Solid) {
            const hit = CC.Solid.resolveBox(b.group.position, b.group.rotation.y,
              0.42, 0.5, -0.25, 0.3, 'air', solidPrev, dt);
            if (hit) {
              b.cx += b.group.position.x - solidPrev.x;
              b.cz += b.group.position.z - solidPrev.z;
            }
          }
        }
      }
      for (let i = 0; i < this.ducks.length; i++) {
        const d = this.ducks[i];
        const dx = d.group.position.x - px, dz = d.group.position.z - pz;
        const duckR = 220 * q;
        const vis = dx*dx + dz*dz < duckR * duckR;
        setGroupRendered(d.group, vis, this.scene || scene); if (vis) d.update(dt, player);
      }
      for (let i = 0; i < this.alligators.length; i++) {
        const g = this.alligators[i];
        const dx = g.group.position.x - px, dz = g.group.position.z - pz;
        const gatorR = 220 * q;
        const vis = dx*dx + dz*dz < gatorR * gatorR;
        setGroupRendered(g.group, vis, this.scene || scene); if (vis) g.update(dt, player);
      }
      for (let i = 0; i < this.aircraft.length; i++) {
        const a = this.aircraft[i];
        if (a.disabled) continue;
        a._solidDampCd = Math.max(0, (a._solidDampCd || 0) - dt);
        solidPrev.x = a.group.position.x;
        solidPrev.y = a.group.position.y;
        solidPrev.z = a.group.position.z;
        a.update(dt);
        if (CC.Solid && a.group.visible) {
          const hw = a.kind === 'plane' ? 4.9 : 3.8;
          const hl = a.kind === 'plane' ? 3.9 : 4.5;
          const hit = CC.Solid.resolveBox(a.group.position, a.group.rotation.y,
            hw, hl, -1.0, a.kind === 'plane' ? 1.8 : 2.4, 'air', solidPrev, dt);
          if (hit) {
            a.cx += a.group.position.x - solidPrev.x;
            a.cz += a.group.position.z - solidPrev.z;
          }
        }
      }
      // Update Shahed formation manager (coordinates 3-drone squadron)
      if (shahedFormation && shahedFormation.state !== 'idle') {
        shahedFormation.update(dt);
      }
      // Periodic new squadron launches
      if (this._shahedSquadronInterval) this._shahedSquadronInterval(dt);
      for (let i = 0; i < this.drones.length; i++) {
        if (!this.drones[i].disabled) this.drones[i].update(dt);
      }
      if (this.airDefense) this.airDefense.update(dt);
      for (let i = 0; i < this.watercraft.length; i++) {
        const w = this.watercraft[i];
        if (w.disabled) continue;
        const dx = w.group.position.x - px, dz = w.group.position.z - pz;
        const vis = dx*dx + dz*dz < 450*450;
        w.group.visible = vis;
        if (w.scheduledCommercial) {
          // Scheduled commercial ships keep moving at any distance and are
          // deliberately isolated from NPC collision/pushing behavior.
          w.update(dt);
          continue;
        }
        if (vis) {
          w._solidDampCd = Math.max(0, (w._solidDampCd || 0) - dt);
          solidPrev.x = w.group.position.x;
          solidPrev.y = w.group.position.y;
          solidPrev.z = w.group.position.z;
          w.update(dt);
          if (CC.Solid && !w.stolen) {
            const hit = CC.Solid.resolveBox(w.group.position, w.heading,
              w.halfBeam, w.halfLen, -0.8, w.kind === 'warship' ? 10.6 :
                (w.kind === 'ship' || w.kind === 'tanker') ? 6.2 : 3.2,
              'water', solidPrev, dt);
            if (hit) {
              w.pos.x = w.group.position.x;
              w.pos.z = w.group.position.z;
              if (w.kind === 'boat' || w.kind === 'warship') {
                w.heading = U.angleLerp(w.heading, Math.atan2(hit.nx, hit.nz), 0.28);
              }
            }
          }
        }
      }

      for (let i = this.shots.length - 1; i >= 0; i--) {
        const shot = this.shots[i];
        shot.life -= dt;
        shot.line.material.opacity = Math.max(0, shot.life / shot.max) * 0.95;
        if (shot.life <= 0) {
          this.effects.remove(shot.line);
          this._shotPool.push(shot.line);
          this.shots.splice(i, 1);
        }
      }

      // Hooker date state (passenger door, car bounce, payment, exit).
      this.updateHooker(dt, player, world);
      if (CC.FenceSystem && CC.FenceSystem.update) CC.FenceSystem.update(dt, player);
      // Resolve aircraft and watercraft against each other after all actors
      // have moved, then ground vehicles.
      if (CC.Solid) CC.Solid.resolveDynamic(dt);
      // Resolve all ground-vehicle body overlaps after actors have moved so
      // cars cannot pass through each other, parked vehicles, or the player.
      this.resolveVehicleCollisions(player, dt);

      // Staying unseen sheds one star at a time (EVADE_SECONDS each);
      // losing the last star clears the wanted level entirely. During a
      // time trial, pause the evade timer so the suspension doesn't
      // accidentally clear wanted stars the player still needs to deal with.
      const trialActive = !!(CC.Game && CC.Game.activeChallenge && !CC.Game.freeRoam);
      if (this.wanted) {
        if (!this.policeSighting && !trialActive) this.evadeTimer += dt;
        this.crimeTimer = Math.max(0, this.EVADE_SECONDS - this.evadeTimer);
        if (!trialActive && this.evadeTimer >= this.EVADE_SECONDS) {
          const left = this.wantedStars - 1;
          this.setWantedStars(left);
          this.evadeTimer = 0;
          if (left <= 0) {
            this.clearWanted();
            if (CC.Game && CC.Game.showMessage) CC.Game.showMessage('You lost the police — wanted level cleared', 3);
          } else if (CC.Game && CC.Game.showMessage) {
            CC.Game.showMessage('You lost them — wanted level dropping', 3);
          }
        }
      }
    }
  });
})();
