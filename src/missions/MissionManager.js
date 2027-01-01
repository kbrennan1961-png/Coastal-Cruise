/* Coastal Cruise - modular Mission Manager.
 *
 * Twelve jobs across six categories:
 *   0. NWO Airbase — First Shipment (intro cutscene, then Me-163 air drop; unlocks job 1)
 *   1. Food & Fuel Deliveries (Harbor Grill Hot Dash, Refinery Tanker Run)
 *   2. Smuggling & Police Evasion (Trailer Park Contraband Run, Drawbridge Getaway)
 *   3. Water & Air Runs (Marina Buoy Channel Run, Airport Bush Pilot Drop)
 *   4. FPV Kamikaze Drone Strikes (Channel Interdiction, Comms & Relay Blackout)
 *
 * The mission list is a plain, extensible config array (CC.MissionManager.missions)
 * consumed by CC.MissionMenu. Each entry names a handler `type` in the Handlers
 * table below; adding a new job means adding one config row + one handler.
 *
 * Fixed-landmark jobs teleport/place the player at the landmark and spawn their
 * own temporary mission vehicle (which is detached from the scene on cleanup and
 * the stock vehicle restored). FPV jobs never teleport the player: each drone
 * launches from the player's current position.
 */
(function () {
  'use strict';

  const CC = window.CC = window.CC || {};
  const SEA = (CC.C && Number(CC.C.SEA_LEVEL)) || 0;

  /* ------------------------------------------------------------------ */
  /* Small math / geometry helpers                                       */
  /* ------------------------------------------------------------------ */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function dist2D(a, b) { return Math.hypot((a.x || 0) - (b.x || 0), (a.z || 0) - (b.z || 0)); }
  function distPts(ax, az, bx, bz) { return Math.hypot(ax - bx, az - bz); }
  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }
  function smooth01(t) { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); }
  function fmtTime(sec) {
    const s = Math.max(0, Math.ceil(Number(sec) || 0));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  function surfaceY(x, z, mode) {
    if (CC.getSurfaceHeight) {
      try { return CC.getSurfaceHeight(x, z, { mode: mode || 'pedestrian' }); } catch (e) {}
    }
    return CC.heightAt ? CC.heightAt(x, z) : 0;
  }
  function waterY(x, z) {
    const t = (CC.Game && CC.Game.time) || 0;
    if (CC.RetroWater && CC.RetroWater.waterYFor) {
      try { return CC.RetroWater.waterYFor(x, z, t, 0.12); } catch (e) {}
    }
    return SEA + 0.18;
  }
  function groundOrWaterY(x, z) {
    const th = CC.heightAt ? CC.heightAt(x, z) : 0;
    return (CC.coast && CC.coast.isWater && CC.coast.isWater(x, z)) ? Math.max(th, SEA) : th;
  }
  function rawPads() {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return [];
    try {
      return Array.prototype.slice.call(navigator.getGamepads()).filter(function (pad) {
        if (!pad || pad.connected === false) return false;
        return !!((pad.buttons && pad.buttons.length) || (pad.axes && pad.axes.length));
      });
    } catch (err) { return []; }
  }
  function padBtn(pad, i) { return !!(pad && pad.buttons && pad.buttons[i] && pad.buttons[i].pressed); }
  function padVal(pad, i) {
    if (!pad || !pad.buttons || !pad.buttons[i]) return 0;
    const b = pad.buttons[i];
    return typeof b.value === 'number' ? b.value : (b.pressed ? 1 : 0);
  }

  // Swept segment vs world-space numeric collider box (with radius padding).
  function segmentAabb(p0, p1, box, pad) {
    const r = pad || 0;
    let tmin = 0, tmax = 1;
    const P = [p0.x, p0.y, p0.z], Q = [p1.x, p1.y, p1.z];
    const mn = [box.minX - r, box.minY - r, box.minZ - r];
    const mx = [box.maxX + r, box.maxY + r, box.maxZ + r];
    for (let a = 0; a < 3; a++) {
      const d = Q[a] - P[a];
      if (Math.abs(d) < 1e-9) {
        if (P[a] < mn[a] || P[a] > mx[a]) return null;
      } else {
        let t1 = (mn[a] - P[a]) / d;
        let t2 = (mx[a] - P[a]) / d;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        if (t1 > tmin) tmin = t1;
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) return null;
      }
    }
    return tmin;
  }
  function boxCollider(x, y, z, hx, hy, hz) {
    return { minX: x - hx, maxX: x + hx, minY: y - hy, maxY: y + hy, minZ: z - hz, maxZ: z + hz };
  }
  function worldCollidersFromLocal(x, z, baseY, list) {
    return list.map((c) => boxCollider(x + (c.ox || 0), baseY + c.oy, z + (c.oz || 0), c.hx, c.hy, c.hz));
  }
  function disposeNode(root, removeParent) {
    if (!root) return;
    if (removeParent !== false && root.parent) root.parent.remove(root);
    const geos = new Set(), mats = new Set();
    root.traverse((o) => {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => mats.add(m));
        else mats.add(o.material);
      }
    });
    geos.forEach((g) => { try { g.dispose(); } catch (e) {} });
    mats.forEach((m) => {
      try {
        if (m.map && m.map.dispose) m.map.dispose();
        m.dispose();
      } catch (e) {}
    });
  }

  // Clear dry-land spot near (x,z) that is not inside a world obstacle.
  function findClearSpot(x, z, radius, allowWater) {
    const W = CC.World || {};
    const rad = radius || 1.2;
    const check = (cx, cz) => {
      if (!allowWater && CC.coast && CC.coast.isWater && CC.coast.isWater(cx, cz) &&
          !(CC.coast.distanceToWater && CC.coast.distanceToWater(cx, cz) > 0)) return false;
      const obs = W.obstacles || [];
      for (let i = 0; i < obs.length; i++) {
        const o = obs[i];
        if (!o || o.type === 'tree' || o.type === 'palm' || o.type === 'lamp' || o.type === 'hydrant' || o.type === 'trash') continue;
        if (distPts(cx, cz, o.x, o.z) < (o.r || 0.5) + rad) return false;
      }
      return true;
    };
    if (check(x, z)) return { x: x, z: z };
    for (let ring = 1; ring <= 8; ring++) {
      const r = ring * 1.2;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r;
        if (check(cx, cz)) return { x: cx, z: cz };
      }
    }
    return { x: x, z: z };
  }

  /* ------------------------------------------------------------------ */
  /* Mission mesh builders (all bespoke, unique materials -> disposable) */
  /* ------------------------------------------------------------------ */
  function lam(color, opts) {
    opts = opts || {};
    return new THREE.MeshLambertMaterial({
      color: color, transparent: !!opts.transparent, opacity: opts.opacity == null ? 1 : opts.opacity,
      side: opts.side || THREE.FrontSide, emissive: opts.emissive == null ? 0x000000 : opts.emissive,
      emissiveIntensity: opts.emissiveIntensity == null ? 1 : opts.emissiveIntensity,
      flatShading: opts.flatShading !== false
    });
  }
  function basic(color, opts) {
    opts = opts || {};
    return new THREE.MeshBasicMaterial({
      color: color, transparent: !!opts.transparent, opacity: opts.opacity == null ? 1 : opts.opacity,
      side: opts.side || THREE.FrontSide, depthWrite: opts.depthWrite !== false,
      blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });
  }
  function addBox(parent, w, h, d, mat, x, y, z, rx, ry, rz) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    parent.add(m);
    return m;
  }
  function addCyl(parent, rt, rb, h, seg, mat, x, y, z, rx, ry, rz) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 8), mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    parent.add(m);
    return m;
  }
  const _beamUp = new THREE.Vector3(0, 1, 0);
  function addBeam(parent, a, b, radius, mat, seg) {
    const p0 = new THREE.Vector3(a[0], a[1], a[2]);
    const p1 = new THREE.Vector3(b[0], b[1], b[2]);
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length() || 0.01;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, seg || 5), mat);
    mesh.position.copy(p0).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(_beamUp, dir.normalize());
    parent.add(mesh);
    return mesh;
  }

  function createSmallBoatMesh(bodyColor) {
    const g = new THREE.Group();
    const hullMat = lam(bodyColor == null ? 0xe9e4d4 : bodyColor);
    const whiteMat = lam(0xf3efe2);
    const trimMat = lam(0x3f7fa6);
    const darkMat = lam(0x252b30);
    const glassMat = lam(0x9bd3e2, { transparent: true, opacity: 0.55, side: THREE.DoubleSide, flatShading: false });
    const redMat = basic(0xff4c3d), greenMat = basic(0x4cff8a), chrome = lam(0xc6ccd0);
    addBox(g, 2.3, 0.8, 5.2, hullMat, 0, 0.4, 0);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.4, 4), hullMat);
    bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 0.4, 3.8);
    g.add(bow);
    addBox(g, 2.0, 0.12, 5.5, whiteMat, 0, 0.84, 0.25);
    addBox(g, 1.45, 0.55, 0.7, darkMat, 0, 1.16, 0.35);
    addBox(g, 1.55, 0.72, 0.07, glassMat, 0, 1.62, 0.72, -0.2);
    addBox(g, 1.55, 0.2, 0.68, trimMat, 0, 1.02, -0.65);
    addBox(g, 1.55, 0.2, 0.68, trimMat, 0, 1.02, -1.55);
    addBox(g, 1.5, 0.68, 0.24, darkMat, 0, 1.0, -2.62);
    addBox(g, 0.58, 0.82, 0.58, darkMat, 0, 0.62, -2.96);
    addCyl(g, 0.32, 0.32, 0.07, 8, chrome, 0, 0.45, -3.3, Math.PI / 2, 0, 0);
    [-1, 1].forEach((s) => {
      addBox(g, 0.07, 0.07, 4.6, chrome, s * 1.14, 1.16, 0.3);
      [-1.85, 0.1, 2.0].forEach((z) => addBox(g, 0.07, 0.58, 0.07, chrome, s * 1.14, 0.9, z));
    });
    addBox(g, 0.14, 0.14, 0.14, redMat, -0.94, 1.06, 2.3);
    addBox(g, 0.14, 0.14, 0.14, greenMat, 0.94, 1.06, 2.3);
    // Model origin at the waterline with the keel ~0.35 m submerged.
    g.children.forEach(function (o) { o.position.y -= 0.35; });
    return g;
  }

  function createFreighterMesh() {
    const g = new THREE.Group();
    const hull = lam(0x6f2f2c);
    const deck = lam(0x6f7774);
    const white = lam(0xe6e2d6);
    const dark = lam(0x2f373c);
    const glass = lam(0x1c3540);
    const orange = lam(0xd37a2e);
    addBox(g, 7.2, 3.6, 22, hull, 0, 1.5, 0);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(3.6, 5, 4), hull);
    bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 1.5, 12);
    g.add(bow);
    addBox(g, 6.8, 0.26, 21, deck, 0, 3.43, 0);
    // Trim / gunwale.
    addBox(g, 7.5, 0.3, 21.5, dark, 0, 3.2, 0);
    // Containers.
    const cols = [0xb75043, 0x3f7f9c, 0xd0a94e, 0x6e8e63, 0x8b6ab3, 0xc76b3f];
    let ci = 0;
    for (let row = 0; row < 5; row++) {
      const z = -4.8 + row * 2.9;
      for (let col = 0; col < 2; col++) {
        const stack = 1 + ((row + col) % 3);
        for (let level = 0; level < stack; level++) {
          addBox(g, 2.9, 2.15, 2.5, lam(cols[ci % cols.length]), col ? 1.65 : -1.65, 4.65 + level * 2.2, z);
          ci++;
        }
      }
    }
    // Bridge tower aft.
    addBox(g, 5.8, 4.6, 4.2, white, 0, 5.7, -8.5);
    addBox(g, 4.8, 2.2, 3.2, white, 0, 9.0, -8.5);
    addBox(g, 4.9, 0.7, 0.14, glass, 0, 9.2, -6.85);
    addBox(g, 0.14, 0.7, 3.2, glass, -2.45, 9.2, -8.5);
    addBox(g, 0.14, 0.7, 3.2, glass, 2.45, 9.2, -8.5);
    addBox(g, 2.6, 0.25, 3.4, deck, 0, 10.2, -8.5);
    addCyl(g, 0.65, 0.8, 2.8, 8, orange, 0, 11.4, -9.7);
    addCyl(g, 0.67, 0.67, 0.4, 8, dark, 0, 12.5, -9.7);
    addCyl(g, 0.08, 0.08, 4.2, 5, dark, 0, 12.2, -6.4);
    addBox(g, 0.45, 0.45, 0.45, basic(0xff4433), 0, 14.4, -6.4);
    addBox(g, 0.16, 0.16, 0.16, basic(0xff4433), -3.7, 5.2, -8.5);
    addBox(g, 0.16, 0.16, 0.16, basic(0x4cff8a), 3.7, 5.2, -8.5);
    // Fore mast.
    addCyl(g, 0.1, 0.12, 6, 5, dark, 0, 6.4, 8.8);
    addBox(g, 0.35, 0.35, 0.35, basic(0xfff0b0), 0, 9.5, 8.8);
    addBox(g, 5.6, 0.2, 0.2, dark, 0, 9.1, 8.8);
    return g;
  }

  function createTugMesh() {
    const g = new THREE.Group();
    const hull = lam(0x8b3b2e);
    const lower = lam(0x2b3238);
    const deck = lam(0x7b6a55);
    const white = lam(0xeee9dc);
    const dark = lam(0x252b30);
    const glass = lam(0x1c3540);
    const orange = lam(0xe0772c);
    const tyre = lam(0x1e2225);
    addBox(g, 4.8, 2.8, 10.2, hull, 0, 1.2, 0);
    addBox(g, 4.95, 0.55, 10.4, lower, 0, 0.05, 0);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(2.4, 3.6, 4), hull);
    bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 1.2, 5.9);
    g.add(bow);
    addBox(g, 4.3, 0.2, 9.6, deck, 0, 2.75, 0);
    // Wheelhouse + pilothouse.
    addBox(g, 3.6, 2.6, 3.2, white, 0, 4.3, 0.35);
    addBox(g, 3.9, 0.28, 3.6, dark, 0, 5.75, 0.35);
    addBox(g, 2.5, 0.85, 0.14, glass, 0, 4.75, 1.98);
    addBox(g, 0.14, 0.8, 2.2, glass, -1.83, 4.7, 0.35);
    addBox(g, 0.14, 0.8, 2.2, glass, 1.83, 4.7, 0.35);
    addBox(g, 2.3, 1.4, 2.0, white, 0, 6.8, 0.4);
    addBox(g, 2.4, 0.2, 2.2, dark, 0, 7.58, 0.4);
    addBox(g, 1.9, 0.5, 0.12, glass, 0, 7.05, 1.43);
    addCyl(g, 0.48, 0.55, 2.5, 8, orange, 0, 7.3, -1.55);
    addCyl(g, 0.5, 0.5, 0.4, 8, dark, 0, 8.25, -1.55);
    addCyl(g, 0.07, 0.07, 3.4, 5, dark, 0, 8.9, 0.4);
    addBox(g, 0.35, 0.35, 0.35, basic(0xfff0b0), 0, 10.7, 0.4);
    // Tires/fenders + rails.
    [-1, 1].forEach((s) => {
      [2.4, 0.6, -1.3, -3.2].forEach((z) => {
        const t = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.16, 5, 9), tyre);
        t.position.set(s * 2.45, 1.55, z);
        t.rotation.y = Math.PI / 2;
        g.add(t);
      });
      addBox(g, 0.07, 0.07, 6.8, lam(0xb9c0c4), s * 1.95, 3.55, 0);
    });
    // Stern tow winch + hook.
    addCyl(g, 0.7, 0.7, 0.9, 8, dark, 0, 3.35, -3.7, 0, 0, Math.PI / 2);
    addBox(g, 0.7, 0.5, 0.5, orange, 0, 3.1, -4.7);
    addCyl(g, 0.08, 0.08, 1.6, 5, dark, 0, 3.9, -4.7, 0.4, 0, 0);
    addBox(g, 0.16, 0.16, 0.16, basic(0xff4433), -2.05, 4.5, 0.4);
    addBox(g, 0.16, 0.16, 0.16, basic(0x4cff8a), 2.05, 4.5, 0.4);
    return g;
  }

  function createRadioTowerMesh() {
    const g = new THREE.Group();
    const steel = lam(0xa1a9ad);
    const dark = lam(0x556066);
    const concrete = lam(0x999b94);
    const white = lam(0xe6e4dc);
    const red = basic(0xff3b2e);
    const panel = lam(0xdfe2dc);
    // Base pad + shed.
    addBox(g, 9, 1.0, 9, concrete, 0, 0.5, 0);
    addBox(g, 4.8, 3.2, 4.0, lam(0x8d999a), 7.2, 1.6, 4.6);
    addBox(g, 5.2, 0.3, 4.4, dark, 7.2, 3.35, 4.6);
    // Tapered lattice mast.
    const H = 35;
    const halfAt = (y) => 3.4 - (3.4 - 0.85) * (y / H);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    corners.forEach((c) => addBeam(g, [c[0] * halfAt(0), 0.9, c[1] * halfAt(0)], [c[0] * halfAt(H), 0.9 + H, c[1] * halfAt(H)], 0.19, steel));
    for (let y = 0; y <= H; y += 5) {
      const hw = halfAt(Math.min(y, H));
      for (let f = 0; f < 4; f++) {
        const a = corners[f], b = corners[(f + 1) % 4];
        const y0 = 0.9 + y;
        addBeam(g, [a[0] * hw, y0, a[1] * hw], [b[0] * hw, y0, b[1] * hw], 0.1, dark);
        if (y < H) {
          const hw2 = halfAt(Math.min(y + 5, H));
          addBeam(g, [a[0] * hw, y0, a[1] * hw], [b[0] * hw2, y0 + 5, b[1] * hw2], 0.075, dark);
          addBeam(g, [b[0] * hw, y0, b[1] * hw], [a[0] * hw2, y0 + 5, a[1] * hw2], 0.075, dark);
        }
      }
    }
    [14, 23, 31].forEach((y) => {
      const w = halfAt(y) + 0.8;
      for (let s = 0; s < 3; s++) {
        const a = s * Math.PI * 2 / 3 + 0.3;
        const panelMesh = addBox(g, 2.4, 2.0, 0.34, panel, Math.cos(a) * w, 0.9 + y, Math.sin(a) * w);
        panelMesh.rotation.y = -a + Math.PI / 2;
      }
    });
    addBox(g, 3.0, 0.18, 3.0, dark, 0, 22, 0);
    // Top mast + beacons.
    addCyl(g, 0.15, 0.2, 7.5, 6, white, 0, 0.9 + H + 3.7, 0);
    [[0.9 + H + 2.4, 0xc23b30], [0.9 + H + 5.2, 0xe8e4da]].forEach((b) => addCyl(g, 0.17, 0.17, 2.4, 6, lam(b[1]), 0, b[0], 0));
    addBox(g, 0.55, 0.55, 0.55, red, 0, 0.9 + H + 7.8, 0);
    addBox(g, 0.42, 0.42, 0.42, red, 0, 0.9 + 20, 0);
    addBox(g, 0.42, 0.42, 0.42, red, 0, 0.9 + 30, 0);
    const colliders = [
      { ox: 0, oy: 0.5, oz: 0, hx: 4.6, hy: 0.6, hz: 4.6 },
      { ox: 0, oy: 11, oz: 0, hx: 3.7, hy: 11, hz: 3.7 },
      { ox: 0, oy: 27, oz: 0, hx: 2.7, hy: 7, hz: 2.7 },
      { ox: 0, oy: 38, oz: 0, hx: 1.8, hy: 5, hz: 1.8 },
      { ox: 7.2, oy: 1.8, oz: 4.6, hx: 2.8, hy: 2.0, hz: 2.4 }
    ];
    return { group: g, colliders: colliders, height: 44.6, markerHeight: 26 };
  }

  function createRelayTowerMesh() {
    const g = new THREE.Group();
    const steel = lam(0x7e8894);
    const dark = lam(0x4b555e);
    const concrete = lam(0x999b94);
    const white = lam(0xe4e0d6);
    const red = basic(0xff3b2e);
    const drumMat = lam(0xdfe2de);
    const panel = lam(0xb9c1c6);
    addBox(g, 12, 0.8, 12, concrete, 0, 0.4, 0);
    addBox(g, 6.5, 3.8, 5.2, lam(0x9a958c), 7.4, 2.7, 5.0);
    addBox(g, 7.1, 0.35, 5.8, dark, 7.4, 4.75, 5.0);
    const H = 37;
    const halfAt = (y) => 3.1 - (3.1 - 0.9) * (y / H);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    corners.forEach((c) => addBeam(g, [c[0] * halfAt(0), 0.7, c[1] * halfAt(0)], [c[0] * halfAt(H), 0.7 + H, c[1] * halfAt(H)], 0.2, steel));
    for (let y = 0; y <= H; y += 5) {
      const hw = halfAt(Math.min(y, H));
      for (let f = 0; f < 4; f++) {
        const a = corners[f], b = corners[(f + 1) % 4];
        const y0 = 0.7 + y;
        addBeam(g, [a[0] * hw, y0, a[1] * hw], [b[0] * hw, y0, b[1] * hw], 0.11, dark);
        if (y < H) {
          const hw2 = halfAt(Math.min(y + 5, H));
          addBeam(g, [a[0] * hw, y0, a[1] * hw], [b[0] * hw2, y0 + 5, b[1] * hw2], 0.08, dark);
          addBeam(g, [b[0] * hw, y0, b[1] * hw], [a[0] * hw2, y0 + 5, a[1] * hw2], 0.08, dark);
        }
      }
    }
    // Platforms + microwave drums + panel antennas.
    [17, 27].forEach((y) => addBox(g, 4.8, 0.25, 4.8, dark, 0, 0.7 + y, 0));
    [[18, 1], [26, 0]].forEach((cfg) => {
      addCyl(g, 1.05, 1.05, 1.8, 10, drumMat, cfg[1] ? 2.0 : 0, 0.7 + cfg[0], cfg[1] ? 0 : 2.0, Math.PI / 2, cfg[1] ? Math.PI / 2 : 0, 0);
    });
    for (let f = 0; f < 3; f++) {
      const a = f * Math.PI * 2 / 3;
      const w = halfAt(30) + 0.7;
      const p = addBox(g, 0.25, 3.4, 1.4, panel, Math.cos(a) * w, 0.7 + 30, Math.sin(a) * w);
      p.rotation.y = -a;
    }
    // Tall red/white broadcast mast.
    const mastMats = [lam(0xc23b30), lam(0xe8e4da)];
    for (let i = 0; i < 4; i++) addCyl(g, 0.16 - i * 0.02, 0.19 - i * 0.02, 3.2, 6, mastMats[i % 2], 0, 0.7 + H + 1.7 + i * 3.2, 0);
    addBox(g, 0.55, 0.55, 0.55, red, 0, 0.7 + H + 13.2, 0);
    [12, 24, 35].forEach((y) => addBox(g, 0.32, 0.32, 0.32, red, halfAt(y) + 0.5, 0.7 + y + 0.6, 0));
    const colliders = [
      { ox: 0, oy: 0.4, oz: 0, hx: 6.0, hy: 0.6, hz: 6.0 },
      { ox: 0, oy: 10, oz: 0, hx: 3.5, hy: 10, hz: 3.5 },
      { ox: 0, oy: 28, oz: 0, hx: 2.7, hy: 8, hz: 2.7 },
      { ox: 0, oy: 40, oz: 0, hx: 2.0, hy: 4.5, hz: 2.0 },
      { ox: 0, oy: 50, oz: 0, hx: 0.8, hy: 5, hz: 0.8 },
      { ox: 7.4, oy: 2.8, oz: 5.0, hx: 3.5, hy: 2.4, hz: 3.0 }
    ];
    return { group: g, colliders: colliders, height: 54, markerHeight: 28 };
  }

  function createRadarDishMesh() {
    const g = new THREE.Group();
    const steel = lam(0x8d9699);
    const concrete = lam(0xa4aaa5);
    const white = lam(0xe7e9e3);
    const rimMat = lam(0xb0b8ba);
    const feed = lam(0x596166);
    const red = basic(0xff3b2e);
    addCyl(g, 3.6, 4.1, 1.2, 12, concrete, 0, 0.6, 0);
    addBox(g, 5.2, 3.0, 4.4, lam(0x8d999a), 5.2, 1.5, 3.8);
    addBox(g, 5.6, 0.3, 4.8, lam(0x5a6265), 5.2, 3.15, 3.8);
    const H = 20;
    const halfAt = (y) => 2.8 - (2.8 - 0.9) * (y / H);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    corners.forEach((c) => addBeam(g, [c[0] * halfAt(0), 1.0, c[1] * halfAt(0)], [c[0] * halfAt(H), 1.0 + H, c[1] * halfAt(H)], 0.18, steel));
    for (let y = 0; y <= H; y += 4) {
      const hw = halfAt(Math.min(y, H));
      for (let f = 0; f < 4; f++) {
        const a = corners[f], b = corners[(f + 1) % 4];
        const y0 = 1.0 + y;
        addBeam(g, [a[0] * hw, y0, a[1] * hw], [b[0] * hw, y0, b[1] * hw], 0.1, steel);
        if (y < H) {
          const hw2 = halfAt(Math.min(y + 4, H));
          addBeam(g, [a[0] * hw, y0, a[1] * hw], [b[0] * hw2, y0 + 4, b[1] * hw2], 0.07, lam(0x5d666a));
        }
      }
    }
    addBox(g, 6.2, 0.45, 6.2, steel, 0, 21.2, 0);
    addCyl(g, 1.25, 1.5, 2.6, 10, concrete, 0, 22.7, 0);
    const swivel = new THREE.Group();
    swivel.position.set(0, 25.0, 0);
    swivel.rotation.y = 0.7;
    g.add(swivel);
    const face = new THREE.Group();
    face.rotation.x = Math.PI / 2 - 0.18;
    swivel.add(face);
    const radius = 7.2;
    const cap = Math.PI * 0.62;
    const bowl = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 20, 10, 0, Math.PI * 2, cap, Math.PI - cap),
      new THREE.MeshLambertMaterial({ color: 0xe7e9e3, side: THREE.DoubleSide, flatShading: true })
    );
    bowl.position.y = -Math.cos(cap) * radius;
    face.add(bowl);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(Math.sin(cap) * radius, 0.2, 6, 26), rimMat);
    rim.rotation.x = -Math.PI / 2;
    face.add(rim);
    addCyl(face, 0.85, 0.85, 1.4, 10, steel, 0, -radius * 0.72, 0);
    addCyl(face, 0.35, 0.48, 1.2, 8, feed, 0, radius * 0.58, 0);
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3 + 0.4;
      addBeam(face, [Math.cos(a) * Math.sin(cap) * radius * 0.8, -0.1, Math.sin(a) * Math.sin(cap) * radius * 0.8], [0, radius * 0.5, 0], 0.08, steel);
    }
    addCyl(g, 0.1, 0.12, 4.6, 5, steel, 0, 29.8, 0);
    addBox(g, 0.5, 0.5, 0.5, red, 0, 32.3, 0);
    const colliders = [
      { ox: 0, oy: 0.6, oz: 0, hx: 4.2, hy: 0.8, hz: 4.2 },
      { ox: 0, oy: 11, oz: 0, hx: 3.3, hy: 11, hz: 3.3 },
      { ox: 0, oy: 27, oz: 0, hx: 7.6, hy: 6.2, hz: 7.6 },
      { ox: 5.2, oy: 1.6, oz: 3.8, hx: 3.0, hy: 1.9, hz: 2.5 }
    ];
    return { group: g, colliders: colliders, height: 32.5, markerHeight: 25.5, swivel: swivel };
  }

  function createBuoyMesh(color, scale, lit) {
    const g = new THREE.Group();
    const s = scale || 1;
    const bodyMat = lam(color);
    const whiteMat = lam(0xf1eee6);
    const darkMat = lam(0x3a4045);
    const lampMat = basic(color === 'red' ? 0xff3b30 : 0x45ff8a);
    addCyl(g, 0.42, 0.95, 0.45, 10, darkMat, 0, 0.12, 0);
    addCyl(g, 0.75, 0.9, 1.5, 10, bodyMat, 0, 1.0, 0);
    addCyl(g, 0.52, 0.72, 0.48, 10, whiteMat, 0, 1.85, 0);
    addCyl(g, 0.1, 0.12, 1.45, 6, darkMat, 0, 2.65, 0);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), lampMat);
    lamp.position.y = 3.45;
    g.add(lamp);
    addBox(g, 0.62, 0.1, 0.62, darkMat, 0, 2.4, 0);
    g.scale.setScalar(s);
    return g;
  }

  function createCrateMesh() {
    const g = new THREE.Group();
    const wood = lam(0x8a6a3d);
    const trim = lam(0x4f5558);
    const band = basic(0xffd166);
    addBox(g, 1.4, 1.1, 1.4, wood, 0, 0.55, 0);
    addBox(g, 1.46, 0.16, 0.18, trim, 0, 0.55, 0.71);
    addBox(g, 1.46, 0.16, 0.18, trim, 0, 0.55, -0.71);
    addBox(g, 0.18, 0.16, 1.46, trim, 0.71, 0.55, 0);
    addBox(g, 0.18, 0.16, 1.46, trim, -0.71, 0.55, 0);
    addBox(g, 1.44, 0.08, 1.44, band, 0, 1.12, 0);
    return g;
  }

  function createParachuteMesh() {
    const g = new THREE.Group();
    const canopyMat = new THREE.MeshLambertMaterial({ color: 0xf08a3c, side: THREE.DoubleSide, flatShading: true });
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(2.5, 1.5, 10, 1, true), canopyMat);
    canopy.position.y = 2.7;
    g.add(canopy);
    const stripe = new THREE.Mesh(new THREE.ConeGeometry(2.52, 0.35, 10, 1, true), lam(0xf5efe2, { side: THREE.DoubleSide }));
    stripe.position.y = 3.1;
    g.add(stripe);
    const lineMat = lam(0xd9d4c6);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.4;
      addBeam(g, [Math.cos(a) * 2.1, 2.2, Math.sin(a) * 2.1], [0, 0.9, 0], 0.025, lineMat, 4);
    }
    return g;
  }

  /* ------------------------------------------------------------------ */
  /* MAQ-25 rotating Harbor Realty lab houses                            */
  /* ------------------------------------------------------------------ */
  const MAQ_LAB_HISTORY_KEY = 'coastalCruise.maq25LabHistory';
  let _maqLabHouses = null;
  function loadMaqLabHistory() {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = JSON.parse(localStorage.getItem(MAQ_LAB_HISTORY_KEY) || '[]');
        if (Array.isArray(raw)) return raw.filter(function (x) { return typeof x === 'string'; });
      }
    } catch (e) {}
    return [];
  }
  function saveMaqLabHistory(list) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(MAQ_LAB_HISTORY_KEY, JSON.stringify(list.slice(-500)));
      }
    } catch (e) {}
  }
  function maqLabHouseClusters() {
    if (_maqLabHouses) return _maqLabHouses;
    const obs = (CC.World && CC.World.obstacles) || [];
    const clusters = [];
    for (let i = 0; i < obs.length; i++) {
      const o = obs[i];
      if (!o || o.type !== 'home' || !isFinite(o.x) || !isFinite(o.z)) continue;
      let found = null, best = 8;
      for (let j = 0; j < clusters.length; j++) {
        const c = clusters[j];
        const d = Math.hypot(c.x - o.x, c.z - o.z);
        if (d < best) { best = d; found = c; }
      }
      if (!found) {
        found = {
          key: Math.round(o.x) + ',' + Math.round(o.z),
          x: o.x, z: o.z, n: 0, sx: 0, sz: 0,
          minX: o.x, maxX: o.x, minZ: o.z, maxZ: o.z,
          members: []
        };
        clusters.push(found);
      }
      found.n++;
      found.sx += o.x; found.sz += o.z;
      found.minX = Math.min(found.minX, o.x); found.maxX = Math.max(found.maxX, o.x);
      found.minZ = Math.min(found.minZ, o.z); found.maxZ = Math.max(found.maxZ, o.z);
      found.members.push(o);
    }
    const out = [];
    for (let i = 0; i < clusters.length; i++) {
      const c = clusters[i];
      const x = c.sx / Math.max(1, c.n), z = c.sz / Math.max(1, c.n);
      // Mainland + northeast expansion only; the Neon City Island airbase
      // homes sit across the map and cannot be reached by the courier truck.
      if (z < -950 || z > 450 || x < -460 || x > 880) continue;
      if (CC.coast && CC.coast.isWater && CC.coast.isWater(x, z)) continue;
      if (CC.coast && CC.coast.distanceToWater && CC.coast.distanceToWater(x, z) < 2) continue;
      out.push({ key: c.key, x: x, z: z, spot: null, members: c.members });
    }
    _maqLabHouses = out;
    return out;
  }
  function maqLabApproachSpot(house) {
    if (!house) return { x: 0, z: 0 };
    if (house.spot) return house.spot;
    const obstacles = (CC.World && CC.World.obstacles) || [];
    let best = null;
    for (let r = 6; r <= 20; r += 1.5) {
      for (let a = 0; a < 20; a++) {
        const ang = (a / 20) * Math.PI * 2;
        const x = house.x + Math.cos(ang) * r;
        const z = house.z + Math.sin(ang) * r;
        if (CC.coast && CC.coast.isWater && CC.coast.isWater(x, z)) continue;
        if (CC.coast && CC.coast.distanceToWater && CC.coast.distanceToWater(x, z) < 2.2) continue;
        let clear = true;
        for (let i = 0; i < obstacles.length; i++) {
          const o = obstacles[i];
          if (!o || o.disabled) continue;
          const rr = o.box && o.hx > 0 && o.hz > 0 ? Math.hypot(o.hx, o.hz) : (o.r || 0.5);
          if (Math.hypot(x - o.x, z - o.z) < rr + 1.35) { clear = false; break; }
        }
        if (!clear) continue;
        let roadDist = 12;
        let nr = null;
        if (CC.nearestRoad) {
          try { nr = CC.nearestRoad(x, z); if (nr && isFinite(nr.dist)) roadDist = nr.dist; } catch (e) {}
        }
        // The approach spot must be reachable from the nearest road without
        // crossing a fence, pool, house or other solid obstacle.
        if (nr && isFinite(nr.x) && isFinite(nr.z)) {
          let blocked = false;
          for (let step = 1; step <= 10 && !blocked; step++) {
            const t = step / 10;
            const sx = x + (nr.x - x) * t, sz = z + (nr.z - z) * t;
            for (let k = 0; k < obstacles.length; k++) {
              const o = obstacles[k];
              if (!o || o.disabled) continue;
              const rr = o.box && o.hx > 0 && o.hz > 0 ? Math.hypot(o.hx, o.hz) : (o.r || 0.5);
              if (Math.hypot(sx - o.x, sz - o.z) < rr + 0.75) { blocked = true; break; }
            }
          }
          if (blocked) continue;
        }
        const score = roadDist + r * 0.12;
        if (!best || score < best.score) best = { x: x, z: z, score: score };
      }
      if (best && best.score < 18) break;
    }
    const spot = best ? { x: best.x, z: best.z } : findClearSpot(house.x + 7, house.z, 1.2, false);
    house.spot = spot;
    return spot;
  }
  function pickMaqLabHouse(excludeKeys) {
    const houses = maqLabHouseClusters();
    const excluded = excludeKeys || [];
    if (!houses.length) return { key: 'fallback', x: 0, z: 0, spot: { x: 8, z: 0 } };
    let history = loadMaqLabHistory();
    let pool = houses.filter(function (h) {
      return excluded.indexOf(h.key) < 0 && history.indexOf(h.key) < 0;
    });
    if (!pool.length) {
      history = [];
      pool = houses.filter(function (h) { return excluded.indexOf(h.key) < 0; });
    }
    if (!pool.length) pool = houses.slice();
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    history.push(chosen.key);
    saveMaqLabHistory(history);
    return { key: chosen.key, x: chosen.x, z: chosen.z, spot: maqLabApproachSpot(chosen) };
  }

  /* ------------------------------------------------------------------ */
  /* Mission config array (plain data, easily extended)                  */
  /* ------------------------------------------------------------------ */
  const MISSIONS = [
    {
      id: 'nwo-airbase-intro',
      title: 'NWO Airbase: First Shipment',
      category: 'NWO Airbase',
      tag: 'AIR DROP',
      startLocation: 'NWO Airbase',
      objective: 'Watch the NWO Airbase briefing (SPACE / ENTER / ESC to skip), then board the Me-163 Komet on the far apron and fly the first shipment to Deakon Seafood. Press SPACE / X inside the yellow drop cone to release the crate. Pays $3,500 and unlocks Harbor Grill Hot Dash.',
      payout: 3500,
      timeLimit: 0,
      type: 'nwo-intro',
      // Matches the final hero shot of scenes/nwo-airbase-intro.js exactly.
      startPed: { x: 42.9, z: -293.7, h: 0 },
      dropZone: { x: -281, z: 184, radius: 28, label: 'DEAKON SEAFOOD DROP ZONE' },
      menuNote: 'Begins with the NWO Airbase intro briefing (skippable). Complete this first shipment to unlock Harbor Grill Hot Dash.'
    },
    {
      id: 'harbor-grill-hot-dash',
      title: 'Harbor Grill Hot Dash',
      category: 'Food & Fuel Deliveries',
      tag: 'FOOD RUN',
      startLocation: 'Harbor Grill',
      requires: 'nwo-airbase-intro',
      objective: 'Pick up the hot seafood order at Harbor Grill, then deliver it to 3 sequential yellow cones in the mobile-home trailer park within 90 seconds.',
      payout: 250,
      timeLimit: 90,
      type: 'hot-dash',
      vehicleKey: 'coupe',
      vehicleColor: 0xf0b33d,
      vehiclePose: { x: -100, z: -264, h: -Math.PI / 2 },
      pickup: { x: -115, z: -268, radius: 8.5, label: 'HARBOR GRILL ORDER WINDOW' },
      drops: [
        { x: -114, z: -101.5 },
        { x: -148.3, z: -104 },
        { x: -112, z: -147 }
      ],
      dropRadius: 9.0,
      maxDropSpeed: 20
    },
    {
      id: 'refinery-tanker-run',
      title: 'Refinery Tanker Run',
      category: 'Food & Fuel Deliveries',
      tag: 'FUEL RUN',
      startLocation: 'Industrial Refinery / Oil Terminal',
      objective: 'Spawn beside the fuel tanker and haul volatile fuel from the refinery to the Harbor Marina fuel dock within 120 seconds. Every collision costs 15% tank integrity — hitting 0% explodes. Payout scales with remaining integrity up to +$600.',
      payout: 600,
      timeLimit: 120,
      type: 'tanker',
      vehicleKey: 'truck',
      vehicleColor: 0xd25527,
      vehiclePose: { x: 262, z: -388, h: 0.76 },
      pedPose: { x: 263.5, z: -384.5, h: 0.76 },
      boardRange: 11,
      dock: { x: -245.6, z: 116.2, radius: 9.0, label: 'HARBOR MARINA FUEL DOCK' }
    },
    {
      id: 'trailer-park-contraband',
      title: 'Trailer Park Contraband Run',
      category: 'Smuggling & Police Evasion',
      tag: 'SMUGGLING',
      startLocation: 'Harbor Marina (moored boat)',
      objective: 'Pick up the contraband package from the moored boat at Harbor Marina — instant 2-star wanted level. Evade police cruisers, deliver it to the hidden stash behind a trailer in the trailer park and lose the heat (or stay out of sight for 10 seconds at the drop).',
      payout: 750,
      timeLimit: 0,
      type: 'contraband',
      startPed: { x: -288, z: 95, h: -Math.PI / 2 },
      pickup: { x: -296, z: 95, radius: 5.4, label: 'MOORED BOAT PACKAGE' },
      mooredBoat: { x: -300.5, z: 102, h: Math.PI / 2 },
      vehicleKey: 'c10',
      vehicleColor: 0x355c7d,
      vehiclePose: { x: -282, z: 99, h: 1.1 },
      boardRange: 13,
      stash: { x: -242, z: 157, radius: 6.5, hiddenSeconds: 10 }
    },
    {
      id: 'drawbridge-getaway',
      title: 'The Drawbridge Getaway',
      category: 'Smuggling & Police Evasion',
      tag: 'GETAWAY',
      startLocation: 'Downtown Commercial Strip',
      objective: 'Jump into the muscle car with an instant 3-star wanted level. Race west across the bascule drawbridge toward the coastal highway; a ship passes after you cross, lowering the gates and raising the span to trap pursuing police behind you. Reach the safe house cone.',
      payout: 1000,
      timeLimit: 0,
      type: 'drawbridge',
      vehicleKey: 'muscleCar',
      vehicleColor: 0x243c63,
      vehiclePose: { x: 200, z: 184.1, h: -Math.PI / 2 },
      triggerX: 42,
      safeHouse: { x: -171.4, z: 132.2, radius: 8.5, label: 'SAFE HOUSE CONE' },
      shipRoute: [[90, 223], [100, 200], [108, 183], [116, 160], [130, 122], [145, 68]],
      shipSpeed: 6.8
    },
    {
      id: 'marina-buoy-channel',
      title: 'Marina Buoy Channel Run',
      category: 'Water & Air Runs',
      tag: 'BOAT RUN',
      startLocation: 'Harbor Marina dock',
      objective: 'Board the speedboat at the marina dock, navigate the red-and-green buoy-marked river channel out to the offshore drop buoy, collect the floating crate and return to the marina slip within 110 seconds.',
      payout: 1250,
      timeLimit: 110,
      type: 'buoy-run',
      startPed: { x: -296, z: 95, h: -Math.PI / 2 },
      vehicleKey: 'boat',
      vehicleColor: 0x2f7fb5,
      vehiclePose: { x: -307, z: 102.5, h: -0.5 },
      boardRange: 15,
      slip: { x: -307, z: 102.5, radius: 8.5, label: 'MARINA SLIP' },
      route: [[-307, 102.5], [-330, 145], [-355, 205], [-385, 260], [-410, 290], [-430, 305]],
      drop: { x: -430, z: 305, radius: 8.5, label: 'OFFSHORE DROP BUOY' }
    },
    {
      id: 'airport-bush-pilot',
      title: 'Airport Bush Pilot Drop',
      category: 'Water & Air Runs',
      tag: 'BUSH PILOT',
      startLocation: 'Airport Runway / Tarmac',
      objective: 'Board the light aircraft, take off from the airport runway and fly low through 4 coastal checkpoints past the lighthouse and beach. Press Space / X over the beach drop zone to release the supply crate, then land intact on the airport runway.',
      payout: 1500,
      timeLimit: 0,
      type: 'airport-drop',
      startPed: { x: 78, z: -328, h: -Math.PI / 2 },
      vehicleKey: 'plane',
      vehiclePose: { x: 70, z: -328, h: -Math.PI / 2, altitude: 3.2 },
      boardRange: 13,
      runway: { minX: -74, maxX: 104, minZ: -339, maxZ: -317, centerX: 20, centerZ: -328 },
      checkpoints: [
        { x: -145, z: -285, label: 'HARBOR BLUFF', short: 'CP1' },
        { x: -235, z: -140, label: 'PINE COAST', short: 'CP2' },
        { x: -295, z: 35, label: 'MARINA POINT', short: 'CP3' },
        { x: -268, z: 334, label: 'LIGHTHOUSE POINT', short: 'CP4' }
      ],
      altitudeLimit: 32,
      dropZone: { x: -245, z: 300, radius: 65, label: 'BEACH DROP ZONE' }
    },
    {
      id: 'channel-freighter-tug',
      title: 'Channel Freighter & Tug Interdiction',
      category: 'FPV Kamikaze Drone Strikes',
      tag: 'FPV STRIKE',
      fpv: true,
      startLocation: 'Launch from current position',
      objective: 'Fly the FPV drone out over the river channel and coastal waters to strike and disable 2 moving commercial marine vessels — a cargo freighter and a harbor tugboat — before they clear the outer channel buoy. 130-second timer; up to 3 sequential drones launch from your current location.',
      payout: 900,
      timeLimit: 130,
      type: 'fpv-channel',
      drones: 3,
      maxRange: 660,
      rthAltitude: 30,
      outerIndex: 14,
      targets: [
        { id: 'freighter', kind: 'freighter', label: 'CARGO FREIGHTER', short: 'FREIGHTER', startIndex: 8, speed: 2.15 },
        { id: 'tug', kind: 'tug', label: 'HARBOR TUGBOAT', short: 'TUGBOAT', startIndex: 5, speed: 3.35 }
      ]
    },
    {
      id: 'coastal-comms-blackout',
      title: 'Coastal Comms & Relay Blackout',
      category: 'FPV Kamikaze Drone Strikes',
      tag: 'FPV STRIKE',
      fpv: true,
      startLocation: 'Launch from current position',
      objective: 'Pilot the FPV drone around coastal hills — managing line-of-sight static and auto-RTH — to destroy 3 communications infrastructure targets: the Harbor Radio Tower, the Hilltop Microwave Relay Station and the Port Radar Dish within 150 seconds. Up to 4 sequential drones launch from your current position.',
      payout: 1350,
      timeLimit: 150,
      type: 'fpv-comms',
      drones: 4,
      maxRange: 660,
      rthAltitude: 31,
      structures: [
        { id: 'radio', kind: 'radio', label: 'HARBOR RADIO TOWER', short: 'RADIO TOWER', x: -110, z: -315 },
        { id: 'relay', kind: 'relay', label: 'HILLTOP MICROWAVE RELAY STATION', short: 'HILLTOP RELAY', x: 100, z: -690 },
        { id: 'radar', kind: 'radar', label: 'PORT RADAR DISH', short: 'PORT RADAR', x: 100, z: -190 }
      ]
    },
    {
      id: 'deakon-dispensary-supply',
      title: 'Deakon Seafood Supply Run',
      category: 'Contraband & Street Sales',
      tag: 'SUPPLY RUN',
      startLocation: 'Deakon Seafood parking lot',
      objective: 'Haul the concealed seafood shipment from Deakon Seafood to the Pine Market Dispensary loading curb within 105 seconds. Keep the pickup steady inside the yellow drop cone to unload.',
      payout: 1800,
      timeLimit: 105,
      type: 'drug-supply',
      vehicleKey: 'truck',
      vehicleColor: 0x334b3c,
      vehiclePose: { x: -283, z: 179.8, h: 0 },
      drop: { x: 215.5, z: -72, radius: 8.5, maxSpeed: 9.0, label: 'PINE MARKET DISPENSARY' },
      menuNote: 'Starts behind the wheel at Deakon Seafood; deliver the product to Pine Market Dispensary.'
    },
    {
      id: 'pine-market-street-sales',
      title: 'Pine Market Street Sales',
      category: 'Contraband & Street Sales',
      tag: 'STREET SALES',
      startLocation: 'Pine Market Dispensary',
      objective: 'Leave Pine Market Dispensary with a loaded courier car and hit 3 sequential buyer cones around the east-side neighborhoods within 115 seconds. Slow down inside each cone to close the sale.',
      payout: 2200,
      timeLimit: 115,
      type: 'drug-street-sales',
      vehicleKey: 'coupe',
      vehicleColor: 0x2f6f55,
      vehiclePose: { x: 218, z: -72, h: -Math.PI / 2 },
      stopRadius: 10.0,
      maxSaleSpeed: 8.5,
      sales: [
        { x: 240.6, z: -7.3, label: 'EAST BLOCK BUYER' },
        { x: 237.2, z: 25.3, label: 'PALM COURT BUYER' },
        { x: 277.6, z: 64, label: 'MARINA HILLS BUYER' }
      ],
      menuNote: 'A three-stop street distribution run from the Pine Market Dispensary.'
    },
    {
      id: 'deakon-food-front',
      title: 'Deakon Food Front Delivery',
      category: 'Contraband & Street Sales',
      tag: 'FOOD FRONT',
      startLocation: 'Deakon Seafood',
      objective: 'Pick up the catering seafood order at Deakon Seafood, then run 3 doorstep deliveries around the west side within 130 seconds. Each box hides a Pine Market product packet paid out with the order.',
      payout: 2400,
      timeLimit: 130,
      type: 'drug-food-front',
      vehicleKey: 'compact',
      vehicleColor: 0xe2d8bd,
      vehiclePose: { x: -279, z: 188.2, h: Math.PI },
      pickup: { x: -283, z: 179.8, radius: 7.5, label: 'DEAKON SEAFOOD ORDER PICKUP' },
      dropRadius: 10.5,
      maxDropSpeed: 9.5,
      drops: [
        { x: -252.8, z: 162.4, label: '#895 QUINN HOUSEHOLD' },
        { x: -170.6, z: 131.5, label: '#419 JENSEN HOUSEHOLD' },
        { x: -181.5, z: 96.1, label: '#722 KOWALSKI HOUSEHOLD' }
      ],
      menuNote: 'Food delivery as a front for distributing Pine Market product.'
    },
    {
      id: 'maq25-coral-club-rollout',
      title: 'MAQ-25: Coral Club Rollout',
      category: 'Cartel Del Sol · MAQ-25',
      tag: 'CLUB ROLLOUT',
      startLocation: 'The Coral Club',
      requires: 'trailer-park-contraband',
      skipSequential: true,
      objective: 'Cartel del Sol is pushing MAQ-25 across the club scene — only micrograms are needed for a quantum-grade mind. Take the sample case from the Coral Club and run it to 3 nightlife VIP cones around the west side before the crowd comes down.',
      payout: 4500,
      timeLimit: 140,
      type: 'maq-delivery',
      vehicleKey: 'coupe',
      vehicleColor: 0x7b3fb5,
      vehiclePose: { x: -234.5, z: 69.5, h: -Math.PI / 2 },
      stops: [
        { x: -16.4, z: 153.5, label: 'NO TELL MOTEL · VIP SUITE' },
        { x: -55, z: 134, label: 'SERENITY MASSAGE · BACK ROOM' },
        { x: -190, z: -153, label: 'SEASIDE DINER · BOOTH 9' }
      ],
      stopRadius: 10.0,
      maxSpeed: 9.0,
      vehicleName: 'MAQ-25 COURIER COUPE',
      productName: 'MAQ-25 SAMPLE CASE',
      completeDetail: '3/3 NIGHTLIFE HANDOFFS',
      menuNote: 'Cartel del Sol’s first MAQ-25 run: leave the Coral Club with the sample case and hit 3 nightlife buyers.'
    },
    {
      id: 'maq25-port-precursor',
      title: 'MAQ-25: Port City Precursor Run',
      category: 'Cartel Del Sol · MAQ-25',
      tag: 'PORT IMPORT',
      startLocation: 'Port City container berth — River Port Road',
      requires: 'maq25-coral-club-rollout',
      skipSequential: true,
      objective: 'Collect the suitcase of Chinese MAQ-25 precursor for Cartel del Sol from the Port City berth at the end of River Port Road — one suitcase carries enough doses for the entire East Coast — then drive back down River Port Road to the current Harbor Realty for-sale lab house. The lab never stays in the same house twice.',
      payout: 7500,
      timeLimit: 165,
      type: 'maq-lab-run',
      vehicleKey: 'truck',
      vehicleColor: 0x2f3d4c,
      vehiclePose: { x: 86.8, z: -156.0, h: Math.PI },
      pickup: { x: 120, z: -196, radius: 10, label: 'PORT CITY PRECURSOR SUITCASE' },
      drop: { type: 'lab', label: 'NEW LAB HOUSE · FOR SALE' },
      carryCase: true,
      dropRadius: 9.5,
      maxSpeed: 11,
      vehicleName: 'PORT COURIER PICKUP',
      productName: 'CHINESE MAQ-25 PRECURSOR SUITCASE',
      completeDetail: 'PRECURSOR DELIVERED TO THE LAB',
      menuNote: 'Cartel del Sol’s Port City MAQ-25 import run uses River Port Road to the secured river port. The destination is a random empty Harbor Realty for-sale house; the lab house never repeats.'
    },
    {
      id: 'maq25-lab-shuffle',
      title: 'MAQ-25: Harbor Realty Lab Shuffle',
      category: 'Cartel Del Sol · MAQ-25',
      tag: 'LAB MOVE',
      startLocation: 'Harbor Realty office',
      requires: 'maq25-port-precursor',
      skipSequential: true,
      objective: 'Cartel del Sol keeps its MAQ-25 lab in Harbor Realty’s empty for-sale houses all over town. Pick up the mobile MAQ-25 lab from the current for-sale house and move it to a different empty house before the government task force connects the addresses. The lab never uses the same house twice.',
      payout: 9500,
      timeLimit: 170,
      type: 'maq-lab-run',
      vehicleKey: 'truck',
      vehicleColor: 0xb8b29e,
      vehiclePose: { x: -96.9, z: -42.6, h: 1.55 },
      pickup: { type: 'lab', label: 'CURRENT LAB HOUSE · FOR SALE' },
      drop: { type: 'lab', label: 'NEW LAB HOUSE · FOR SALE' },
      dropRadius: 9.5,
      maxSpeed: 11,
      vehicleName: 'HARBOR REALTY MOVING TRUCK',
      productName: 'MOBILE MAQ-25 LAB CRATE',
      completeDetail: 'LAB MOVED TO A NEW FOR-SALE HOUSE',
      menuNote: 'Cartel del Sol’s MAQ-25 lab moves to fresh Harbor Realty for-sale houses each run. Never the same address twice.'
    },
    {
      id: 'maq25-coral-club-vip',
      title: 'MAQ-25: Coral Club VIP Blowout',
      category: 'Cartel Del Sol · MAQ-25',
      tag: 'VIP TOUR',
      startLocation: 'The Coral Club',
      requires: 'maq25-lab-shuffle',
      skipSequential: true,
      objective: 'Take Cartel del Sol’s master MAQ-25 suitcase from the Coral Club on a VIP nightlife tour: 4 handoffs at No Tell Motel, Harbor Marina, Serenity Massage and Bay Liquor. MAQ-25 users can no longer be steered by the narratives the system pushes — keep the courier car moving and bank the night.',
      payout: 13500,
      timeLimit: 180,
      type: 'maq-delivery',
      vehicleKey: 'muscleCar',
      vehicleColor: 0x1f2b3f,
      vehiclePose: { x: -234.5, z: 69.5, h: -Math.PI / 2 },
      stops: [
        { x: -16.4, z: 153.5, label: 'NO TELL MOTEL · AFTERPARTY' },
        { x: -264.6, z: 100.9, label: 'HARBOR MARINA · YACHT DECK' },
        { x: -55, z: 134, label: 'SERENITY MASSAGE · PRIVATE LOUNGE' },
        { x: 291.5, z: -150.3, label: 'BAY LIQUOR · CLUB QUEUE' }
      ],
      stopRadius: 10.5,
      maxSpeed: 9.5,
      vehicleName: 'VIP COURIER MUSCLE CAR',
      productName: 'MAQ-25 MASTER SUITCASE',
      completeDetail: '4/4 VIP HANDOFFS',
      menuNote: 'Four high-roller MAQ-25 handoffs for Cartel del Sol around the club circuit. The master suitcase pays for the whole East Coast.'
    },
    {
      id: 'maq25-enemy-of-state',
      title: 'MAQ-25: Enemy of the State',
      category: 'Cartel Del Sol · MAQ-25',
      tag: 'FINAL RUN',
      startLocation: 'The Coral Club',
      requires: 'maq25-coral-club-vip',
      skipSequential: true,
      objective: 'You took the second dose of Cartel del Sol’s MAQ-25. It has installed a quantum-grade mind: you are invincible, the government has declared you an enemy of the state, and a 4-star police response is closing in. Drive the master suitcase from the Coral Club through the crackdown and down River Port Road to the Port City berth. You cannot be stopped.',
      payout: 25000,
      timeLimit: 180,
      type: 'maq-final',
      vehicleKey: 'muscleCar',
      vehicleColor: 0x0b0f14,
      vehiclePose: { x: -234.5, z: 69.5, h: -Math.PI / 2 },
      target: { x: 116, z: -196, radius: 11, label: 'PORT CITY BERTH' },
      menuNote: 'Final Cartel del Sol MAQ-25 job. Continued use makes you invincible — and an enemy of the state. 4★ wanted; escape down River Port Road to the river port; the courier car cannot be destroyed.'
    },
    {
      id: 'racket-weekly-round',
      title: 'Protection Racket: Weekly PayPool Round',
      category: 'Protection Racket',
      tag: 'WEEKLY FEES',
      startLocation: 'The Coral Club',
      requires: 'nwo-airbase-intro',
      skipSequential: true,
      objective: 'Every business on the coast owes the cartel a $100 voluntary protection fee each week, sent by PayPool to Major Nechaev. Make the weekly round to 5 businesses and confirm their payments — five fees, $500 total.',
      payout: 500,
      timeLimit: 165,
      type: 'racket-round',
      vehicleKey: 'muscleCar',
      vehicleColor: 0x242a31,
      vehiclePose: { x: -234.5, z: 69.5, h: -Math.PI / 2 },
      stops: [
        { x: 87.9, z: 54, label: 'GOLDEN DRAGON · $100 PAYPOOL FEE' },
        { x: -55, z: 134, label: 'SERENITY MASSAGE · $100 PAYPOOL FEE' },
        { x: -162, z: -120, label: 'HARBOR PAWN · $100 PAYPOOL FEE' },
        { x: -18.4, z: 79.6, label: 'COASTAL POST OFFICE · $100 PAYPOOL FEE' },
        { x: 291.5, z: -150.3, label: 'BAY LIQUOR · $100 PAYPOOL FEE' }
      ],
      stopRadius: 10.5,
      maxSpeed: 9.5,
      vehicleName: 'CARTEL COLLECTIONS COUPE',
      productName: 'PAYPOOL $100 PROTECTION FEE',
      stopVerb: 'CONFIRM THE $100 PAYPOOL PROTECTION FEE',
      completeDetail: '5/5 BUSINESSES PAID · $500',
      menuNote: 'The weekly $100 voluntary protection fee is paid by PayPool to Major Nechaev. Confirm 5 businesses on the round.'
    },
    {
      id: 'racket-deadbeats',
      title: 'Protection Racket: Deadbeat Visits',
      category: 'Protection Racket',
      tag: 'MISSED PAYMENT',
      startLocation: 'Harbor Pawn',
      requires: 'racket-weekly-round',
      skipSequential: true,
      objective: 'Three businesses missed their $100 weekly protection payment. Major Nechaev visits deadbeats in person to persuade them to pay up in cash — collect the $100 fee plus a $50 late fee at each business, $450 total.',
      payout: 450,
      timeLimit: 150,
      type: 'racket-round',
      vehicleKey: 'muscleCar',
      vehicleColor: 0x16191d,
      vehiclePose: { x: -162, z: -120, h: 0 },
      stops: [
        { x: 291.5, z: -150.3, label: 'BAY LIQUOR · MISSED PAYMENT' },
        { x: -190, z: -153, label: 'SEASIDE DINER · MISSED PAYMENT' },
        { x: -71.8, z: -146.6, label: 'SHORE GUNS & AMMO · MISSED PAYMENT' }
      ],
      stopRadius: 10.0,
      maxSpeed: 9.0,
      vehicleName: 'MAJOR NECHAEV BULLETPROOF SEDAN',
      productName: 'CASH $100 FEE + $50 LATE FEE',
      stopVerb: 'PERSUADE THE DEADBEAT IN PERSON',
      completeDetail: '3/3 DEADBEATS PAID IN CASH · $450',
      menuNote: 'Missed one payment: Major Nechaev makes a personal visit and collects the fee plus late cash.'
    },
    {
      id: 'racket-shahed-strikes',
      title: 'Protection Racket: Shahed Collection Call',
      category: 'Protection Racket',
      tag: 'SHAHED-136 STRIKE',
      startLocation: 'The Coral Club',
      requires: 'racket-deadbeats',
      skipSequential: true,
      objective: 'Three businesses missed two protection payments. Major Nechaev orders a Shahed-136 drone attack on each deadbeat business to change their mind. Drive to each target, stop in the strike cone to designate it, and watch the Shahed-136 hit.',
      payout: 3000,
      timeLimit: 180,
      type: 'racket-strike',
      vehicleKey: 'muscleCar',
      vehicleColor: 0x0c0e11,
      vehiclePose: { x: -234.5, z: 69.5, h: -Math.PI / 2 },
      targets: [
        { x: 87.9, z: 54, strikeX: 70, strikeZ: 70, label: 'GOLDEN DRAGON · TWO PAYMENTS MISSED' },
        { x: -16.4, z: 153.5, strikeX: -20, strikeZ: 140, label: 'NO TELL MOTEL · TWO PAYMENTS MISSED' },
        { x: -274.9, z: 221.3, strikeX: -300, strikeZ: 216, label: 'DEAKON SEAFOOD · TWO PAYMENTS MISSED' }
      ],
      stopRadius: 11.0,
      maxSpeed: 10.0,
      strikeDelay: 1.2,
      vehicleName: 'MAJOR NECHAEV COMMAND SEDAN',
      completeDetail: '3/3 SHAHED-136 STRIKES CONFIRMED',
      menuNote: 'Two missed payments: Major Nechaev orders Shahed-136 drone strikes on the deadbeat businesses.'
    },

    /* ------------------------------------------------------------------ */
    /* Harbor Amusement Park + Cartel Del Sol White House missions         */
    /* ------------------------------------------------------------------ */
    {
      id: 'ap01-lap-of-shame',
      title: 'Lap of Shame',
      category: 'Harbor Amusement Park',
      tag: 'KART RACE',
      startLocation: 'Harbor Amusement Park — Go-Kart Pit Bay',
      skipSequential: true,
      objective: 'Press E at the parked go-kart in the pit bay, survive four cartel-linked AI karts hunting you, and finish 3 laps in 1st place with the kart above 25% health.',
      payout: 500,
      timeLimit: 480,
      type: 'ap-kart-race',
      startPed: { x: -286.5, z: -235.2, h: -1.89 },
      menuNote: 'Unsanctioned three-lap demolition race. The four AI karts actively hunt you instead of racing clean.'
    },
    {
      id: 'ap02-midway-mayhem',
      title: 'Midway Mayhem',
      category: 'Harbor Amusement Park',
      tag: 'RIDE RIOT',
      startLocation: 'Harbor Amusement Park — Gate Arch',
      requires: 'ap01-lap-of-shame',
      skipSequential: true,
      objective: 'Clear the Tilt-A-Whirl and Ferris Wheel perches, sabotage the taunting steam calliope, and escape the park before the wanted level reaches 5 stars.',
      payout: 750,
      timeLimit: 360,
      type: 'ap-midway-mayhem',
      startPed: { x: -209, z: -250, h: -Math.PI / 2 },
      menuNote: 'Rival gang snipers have occupied the rides. Neutralize both perch groups, jam the calliope, and get out before the heat peaks.'
    },
    {
      id: 'ap03-fireworks-fiasco',
      title: 'Fireworks Fiasco',
      category: 'Harbor Amusement Park',
      tag: 'MORTAR RUN',
      startLocation: 'Harbor Amusement Park — Fireworks Rack',
      requires: 'ap01-lap-of-shame',
      skipSequential: true,
      objective: 'Board the slow, fragile fireworks mortar cart at the rack and drive it out through the park to the boardwalk drop-off while accidental detonations draw the police.',
      payout: 1000,
      timeLimit: 240,
      type: 'ap-fireworks-fiasco',
      vehicleKey: 'truck',
      vehicleColor: 0x8f2e2a,
      vehiclePose: { x: -298, z: -253, h: Math.PI / 2 },
      startPed: { x: -298, z: -256.5, h: 0 },
      boardRange: 8,
      drop: { x: -180, z: -250, radius: 9.5, label: 'BOARDWALK DROP-OFF' },
      menuNote: 'Escort the mortar rack through the park. Accidental fireworks reveal you and blind pursuers — keep the cart intact.'
    },
    {
      id: 'ap04-calliope-caper',
      title: 'Calliope Caper',
      category: 'Harbor Amusement Park',
      tag: 'AUDIO HEIST',
      startLocation: 'Harbor Amusement Park — Midway',
      requires: 'ap02-midway-mayhem',
      skipSequential: true,
      objective: 'Reach the steam calliope wagon, jam the coded melody with E (or match the 4-note sequence with 1-4 for a fake signal), then escape the park before the signal completes.',
      payout: 600,
      timeLimit: 240,
      type: 'ap-calliope-caper',
      startPed: { x: -230, z: -263, h: 1.8 },
      menuNote: 'Disrupt the coded calliope signal and slip past two patrol guards. A clean note sequence sends a fake signal for a bonus.'
    },
    {
      id: 'cm01-sandbag-sweep',
      title: 'Sandbag Sweep',
      category: 'Cartel Del Sol Mansion',
      tag: 'ROOFTOP CLEAR',
      startLocation: 'Cartel Del Sol White House — Garden Approach',
      requires: 'ap04-calliope-caper',
      skipSequential: true,
      objective: 'Enter through the garden fence break, neutralize all 4 rooftop machine-gun nests without alerting the courtyard patrol, and exfiltrate through the garden before 3 minutes.',
      payout: 800,
      timeLimit: 180,
      type: 'cm-sandbag-sweep',
      startPed: { x: 577.52, z: -23.07, h: 2.92 },
      menuNote: 'Silent infiltration from the garden side. Avoid the courtyard sentries and take down the four rooftop emplacements.'
    },
    {
      id: 'cm02-protection-racket',
      title: 'Protection Racket: Coastwide Collection',
      category: 'Cartel Del Sol Mansion',
      tag: 'FEE ROUND',
      startLocation: 'The Coral Club',
      requires: 'cm01-sandbag-sweep',
      skipSequential: true,
      objective: 'Collect the $100 weekly protection fee from 5 coastal businesses, then deliver the $500 envelope to the Cartel Del Sol mansion drop-off. The guards take a 20% processing fee.',
      payout: 500,
      timeLimit: 240,
      type: 'cm-protection-racket',
      vehicleKey: 'muscleCar',
      vehicleColor: 0x1d2127,
      vehiclePose: { x: -234.5, z: 69.5, h: -Math.PI / 2 },
      stops: [
        { x: 87.9, z: 54, label: 'GOLDEN DRAGON', reaction: 'pays' },
        { x: -55, z: 134, label: 'SERENITY MASSAGE', reaction: 'short' },
        { x: -162, z: -120, label: 'HARBOR PAWN', reaction: 'cops' },
        { x: -18.4, z: 79.6, label: 'COASTAL POST OFFICE', reaction: 'pays' },
        { x: 291.5, z: -150.3, label: 'BAY LIQUOR', reaction: 'refuse' }
      ],
      stopRadius: 10.5,
      maxSpeed: 9.5,
      dropoff: { x: 617.5, z: -74, radius: 12.5, label: 'CARTEL MANSION DROP-OFF' },
      menuNote: 'Weekly protection round with varied owner reactions, then a guarded drop-off at the mansion gate.'
    },
    {
      id: 'cm03-ballroom-blitz',
      title: 'Ballroom Blitz',
      category: 'Cartel Del Sol Mansion',
      tag: 'PARTY CRASH',
      startLocation: 'Cartel Del Sol White House — Ballroom Forecourt',
      requires: 'cm02-protection-racket',
      skipSequential: true,
      objective: 'Take an invitation from a guest outside, plant the listening device on the ballroom table, and exit before the guards finish their sweep — without alerting more than 2 guards.',
      payout: 1200,
      timeLimit: 240,
      type: 'cm-ballroom-blitz',
      startPed: { x: 564.47, z: -111.06, h: 3.803 },
      guest: { x: 563.93, z: -113.23, label: 'BALLROOM GUEST' },
      device: { x: 560.15, z: -119.2, label: 'BALLROOM MAIN TABLE' },
      extract: { x: 587.93, z: -124.24, radius: 8.5, label: 'BALLROOM TERRACE EXIT' },
      menuNote: 'High-society infiltration at the Big Beautiful Ballroom annex. Grab an invitation, plant the bug, and get out quietly.'
    },
    {
      id: 'cm04-driveway-dash',
      title: 'Driveway Dash',
      category: 'Cartel Del Sol Mansion',
      tag: 'GATE CRASH',
      startLocation: 'Cartel Del Sol White House — Front Driveway',
      requires: 'cm02-protection-racket',
      skipSequential: true,
      objective: 'Hot-wire the cartel cruiser in the driveway, blast out through the front gate while the roof guns open fire, and lose the two pursuing cartel cruisers within 2 minutes.',
      payout: 1500,
      timeLimit: 240,
      type: 'cm-driveway-dash',
      vehicleKey: 'muscleCar',
      vehicleColor: 0x15181d,
      vehiclePose: { x: 601.93, z: -77.03, h: 1.35 },
      startPed: { x: 602.54, z: -79.76, h: -0.22 },
      hotwireSeconds: 3.0,
      gate: { x: 616.56, z: -73.74, radius: 7.5 },
      menuNote: 'Steal the cartel cruiser from inside the compound and ram your way out while the rooftop sandbag guns fire.'
    },
    {
      id: 'cx01-paint-it-red',
      title: 'Paint It Red',
      category: 'Park × Mansion',
      tag: 'PARK TAKEOVER',
      startLocation: 'Harbor Amusement Park — Gate',
      requires: 'ap02-midway-mayhem',
      skipSequential: true,
      objective: 'Clear the four rival karts from the go-kart circuit, secure the coaster sniper nest, then push down the connector road to the mansion gate, break the gate defense, and secure the entrance.',
      payout: 2000,
      timeLimit: 480,
      type: 'cx-paint-it-red',
      vehicleKey: 'coupe',
      vehicleColor: 0x26313c,
      vehiclePose: { x: -201, z: -250, h: Math.PI / 2 },
      startPed: { x: -209, z: -250, h: -Math.PI / 2 },
      menuNote: 'Combined park-to-mansion assault. Every ride becomes a combat position before the push to the White House gate.'
    },
    {
      id: 'cx02-signal-and-smoke',
      title: 'Signal & Smoke',
      category: 'Park × Mansion',
      tag: 'DIVERSION',
      startLocation: 'Harbor Amusement Park — Fireworks Rack',
      requires: 'ap03-fireworks-fiasco',
      skipSequential: true,
      objective: 'Launch the one-shot fireworks show at the park back, then race to the mansion during the 90-second guard drawdown, plant the device in the office, and exfiltrate before the guards return.',
      payout: 1100,
      timeLimit: 210,
      type: 'cx-signal-and-smoke',
      vehicleKey: 'coupe',
      vehicleColor: 0x10161d,
      vehiclePose: { x: -294, z: -254, h: Math.PI / 2 },
      startPed: { x: -294, z: -258, h: 0 },
      boardRange: 8,
      rack: { x: -302.8, z: -248.5, radius: 14 },
      office: { x: 553.14, z: -87.98, radius: 6.4, label: 'MANSION OFFICE WINDOW' },
      extract: { x: 619.5, z: -73.1, radius: 13, label: 'MANSION GATE EXIT' },
      windowSeconds: 90,
      menuNote: 'One fireworks launch creates a 90-second guard window. Fast car, planted device, clean exit — no second chances.'
    },
    {
      id: 'cx03-ride-or-die',
      title: 'Ride or Die',
      category: 'Park × Mansion',
      tag: 'EXTRACTION',
      startLocation: 'Cartel Del Sol White House — West Office',
      requires: 'cm04-driveway-dash',
      skipSequential: true,
      objective: 'Crack the mansion safe, escape with the encrypted documents, drive to the park, use the parachute jump to bypass the police roadblock on the north road, and deliver the documents to the woods safe house.',
      payout: 1800,
      timeLimit: 360,
      type: 'cx-ride-or-die',
      vehicleKey: 'coupe',
      vehicleColor: 0x2a2f36,
      vehiclePose: { x: 588.27, z: -80.1, h: 1.35 },
      startPed: { x: 537.05, z: -71.09, h: 2.92 },
      safe: { x: 537.49, z: -73.05, radius: 4.2, label: 'MANSION OFFICE SAFE' },
      parachute: { x: -219.6, z: -279.2, radius: 5.5, label: 'PARACHUTE JUMP PLATFORM' },
      dropZone: { x: -197, z: -126, radius: 5, label: 'PARACHUTE LANDING ZONE' },
      safeHouse: { x: -195, z: -115, radius: 7.5, label: 'WOODS SAFE HOUSE' },
      roadblock: { x: -161, z: -140 },
      menuNote: 'Two-stage extraction: mansion safe to park parachute jump, then over the police roadblock to the woods safe house.'
    },

    /* ------------------------------------------------------------------ */
    /* Coral Club escort service / tainted weed delivery / shadow submarine */
    /* ------------------------------------------------------------------ */
    {
      id: 'escort-coral-maq-nights',
      title: 'Coral Club: MAQ-25 Escort Night',
      category: 'Coral Club Escort Service',
      tag: 'ESCORT RUN',
      startLocation: 'The Coral Club',
      requires: 'maq25-coral-club-rollout',
      skipSequential: true,
      objective: 'Pick up two Coral Club escorts, drive them to three VIP clients around the west side, and dose each client with the MAQ-25 vial before leaving. Do not leave the girls stranded or wreck the car.',
      payout: 2400,
      timeLimit: 165,
      type: 'escort-maq',
      vehicleKey: 'muscleCar',
      vehicleColor: 0x7c2f6e,
      vehiclePose: { x: -234.5, z: 69.5, h: -Math.PI / 2 },
      pickup: { x: -240, z: 54, radius: 11, label: 'CORAL CLUB ESCORT PICKUP' },
      stops: [
        { x: -16.4, z: 153.5, label: 'NO TELL MOTEL · VIP CLIENT', client: 'MOTEL CLIENT' },
        { x: -55, z: 134, label: 'SERENITY MASSAGE · PRIVATE CLIENT', client: 'MASSAGE CLIENT' },
        { x: -264.6, z: 100.9, label: 'HARBOR MARINA · YACHT CLIENT', client: 'MARINA CLIENT' }
      ],
      stopRadius: 10.5,
      maxSpeed: 9.5,
      productName: 'CORAL CLUB ESCORTS + MAQ-25 VIALS',
      menuNote: 'The Coral Club escort service runs on MAQ-25: drive the girls to clients, then dose each client before the night gets away.'
    },
    {
      id: 'escort-coral-maq-vip-circuit',
      title: 'Coral Club: MAQ-25 VIP Escort Circuit',
      category: 'Coral Club Escort Service',
      tag: 'VIP CIRCUIT',
      startLocation: 'The Coral Club',
      requires: 'escort-coral-maq-nights',
      skipSequential: true,
      objective: 'Take the Coral Club VIP escorts on a four-client circuit — Seaside Diner, Bay Liquor, No Tell Motel and Serenity Massage — stopping in each cone to hand over the escort and dose the client with MAQ-25.',
      payout: 3800,
      timeLimit: 235,
      type: 'escort-maq',
      vehicleKey: 'limo',
      vehicleColor: 0x2b1b32,
      vehiclePose: { x: -234.5, z: 69.5, h: -Math.PI / 2 },
      pickup: { x: -240, z: 54, radius: 11, label: 'CORAL CLUB ESCORT PICKUP' },
      stops: [
        { x: -190, z: -153, label: 'SEASIDE DINER · BOOTH CLIENT', client: 'DINER CLIENT' },
        { x: 291.5, z: -150.3, label: 'BAY LIQUOR · VIP CLIENT', client: 'LIQUOR STORE CLIENT' },
        { x: -16.4, z: 153.5, label: 'NO TELL MOTEL · PENTHOUSE CLIENT', client: 'MOTEL CLIENT' },
        { x: -55, z: 134, label: 'SERENITY MASSAGE · LOUNGE CLIENT', client: 'MASSAGE CLIENT' }
      ],
      stopRadius: 11,
      maxSpeed: 9.5,
      productName: 'VIP ESCORTS + MAQ-25 VIALS',
      menuNote: 'Four high-roller clients, one long night. The VIP escort circuit keeps the MAQ-25 flowing from the Coral Club.'
    },
    {
      id: 'weed-dispensary-tainted-run',
      title: 'Pine Market: Tainted Weed Run',
      category: 'MAQ-25 Tainted Weed',
      tag: 'WEED DELIVERY',
      startLocation: 'Pine Market Dispensary',
      requires: 'deakon-dispensary-supply',
      skipSequential: true,
      objective: 'Load the MAQ-25-tainted weed bundle at Pine Market Dispensary, then deliver three laced orders to the east-side buyers. Slow down inside each buyer cone to hand over the tainted package.',
      payout: 2600,
      timeLimit: 145,
      type: 'weed-maq-delivery',
      vehicleKey: 'compact',
      vehicleColor: 0x4c7d47,
      vehiclePose: { x: 218, z: -72, h: -Math.PI / 2 },
      pickup: { x: 215.5, z: -72, radius: 8.5, maxSpeed: 9, label: 'PINE MARKET DISPENSARY LOADING CURB' },
      stops: [
        { x: 240.6, z: -7.3, label: 'EAST BLOCK BUYER', client: 'EAST BLOCK BUYER' },
        { x: 237.2, z: 25.3, label: 'PALM COURT BUYER', client: 'PALM COURT BUYER' },
        { x: 277.6, z: 64, label: 'MARINA HILLS BUYER', client: 'MARINA HILLS BUYER' }
      ],
      stopRadius: 10.5,
      maxSpeed: 8.5,
      productName: 'MAQ-25-TAINTED WEED BUNDLE',
      menuNote: 'Pine Market Dispensary is moving weed laced with MAQ-25. Pick up the bundle and run three east-side deliveries.'
    },
    {
      id: 'weed-dispensary-wholesale',
      title: 'Pine Market: Tainted Weed Wholesale',
      category: 'MAQ-25 Tainted Weed',
      tag: 'BULK WEED RUN',
      startLocation: 'Pine Market Dispensary',
      requires: 'weed-dispensary-tainted-run',
      skipSequential: true,
      objective: 'Collect the bulk MAQ-25-tainted weed load from Pine Market Dispensary and deliver four wholesale sacks to No Tell Motel, Serenity Massage, the Seaside Diner and Harbor Marina before the dispensary is noticed.',
      payout: 4200,
      timeLimit: 235,
      type: 'weed-maq-delivery',
      vehicleKey: 'truck',
      vehicleColor: 0x2f6b4a,
      vehiclePose: { x: 218, z: -72, h: -Math.PI / 2 },
      pickup: { x: 215.5, z: -72, radius: 8.5, maxSpeed: 9, label: 'PINE MARKET DISPENSARY LOADING CURB' },
      stops: [
        { x: -190, z: -153, label: 'SEASIDE DINER · BULK BUYER', client: 'SEASIDE DINER' },
        { x: -55, z: 134, label: 'SERENITY MASSAGE · BULK BUYER', client: 'SERENITY MASSAGE' },
        { x: -16.4, z: 153.5, label: 'NO TELL MOTEL · BULK BUYER', client: 'NO TELL MOTEL' },
        { x: -264.6, z: 100.9, label: 'HARBOR MARINA · BULK BUYER', client: 'HARBOR MARINA' }
      ],
      stopRadius: 11,
      maxSpeed: 8.5,
      productName: 'BULK MAQ-25-TAINTED WEED SACKS',
      menuNote: 'The tainted weed wholesale run: four bulk drops across the coast while the dispensary keeps its counter open.'
    },
    {
      id: 'sub-deakon-pickup',
      title: 'Smuggling Sub: Deakon Trawler Pickup',
      category: 'Smuggling Submarine',
      tag: 'TRAWLER PICKUP',
      startLocation: 'Offshore — Deakon Seafood grounds',
      requires: 'deakon-dispensary-supply',
      skipSequential: true,
      objective: 'Take the shadow submarine out from the Deakon Seafood grounds, rendezvous with two Deakon Seafood fishing trawlers at the marked offshore points, and hold position beside each to load the MAQ-25-tainted weed contraband.',
      payout: 3200,
      timeLimit: 200,
      type: 'submarine-smuggle',
      stage: 'pickup',
      vehicleKey: 'submarine',
      vehiclePose: { x: -350, z: 330, h: -2.356 },
      meetRadius: 21,
      maxMeetSpeed: 6.5,
      productName: 'MAQ-25-TAINTED WEED',
      boats: [
        { x: -382, z: 296, heading: 0.6, color: 0x7a4038, label: 'DEAKON SEAFOOD TRAWLER A' },
        { x: -398, z: 380, heading: -1.8, color: 0x2f5d66, label: 'DEAKON SEAFOOD TRAWLER B' }
      ],
      menuNote: 'Meet Deakon Seafood trawlers offshore and load the tainted weed product into the smuggling submarine.'
    },
    {
      id: 'sub-deakon-offload',
      title: 'Smuggling Sub: Deakon Trawler Offload',
      category: 'Smuggling Submarine',
      tag: 'TRAWLER OFFLOAD',
      startLocation: 'Offshore — Deakon Seafood grounds',
      requires: 'sub-deakon-pickup',
      skipSequential: true,
      objective: 'The shadow submarine is loaded with contraband. Meet the two Deakon Seafood fishing trawlers offshore and hold position beside each to offload the MAQ-25 shipment for the fish market distribution chain.',
      payout: 3900,
      timeLimit: 210,
      type: 'submarine-smuggle',
      stage: 'offload',
      vehicleKey: 'submarine',
      vehiclePose: { x: -395, z: 300, h: 0.785 },
      meetRadius: 21,
      maxMeetSpeed: 6.5,
      productName: 'MAQ-25 CONTRABAND',
      boats: [
        { x: -365, z: 330, heading: 2.4, color: 0x9e2a2b, label: 'DEAKON SEAFOOD TRAWLER C' },
        { x: -360, z: 410, heading: -0.7, color: 0x3f5a75, label: 'DEAKON SEAFOOD TRAWLER D' }
      ],
      menuNote: 'Offload contraband from the smuggling submarine to Deakon Seafood fishing trawlers waiting offshore.'
    },

    /* ------------------------------------------------------------------ */
    /* Cartel Del Sol arms pipeline (Second Amendment / River Port / Neon)  */
    /* ------------------------------------------------------------------ */
    {
      id: 'arms-neon-ghost',
      title: 'Neon City: Ghost Cargo',
      category: 'Cartel Del Sol Arms',
      tag: 'NEON IMPORT',
      startLocation: 'Neon City Island — Main Street',
      skipSequential: true,
      objective: 'A Chinese arms shipment has cleared Neon City Island. Collect the sealed weapons crate at the Main Street freight curb, then run the Neon ring road to the north freight gate while two Neon City security cruisers hunt you. The Cartel del Sol bankrolls the run with proceeds from its MAQ-25 designer drug trade.',
      payout: 4200,
      timeLimit: 125,
      type: 'arms-neon-haul',
      vehicleKey: 'truck',
      vehicleColor: 0x1b252c,
      vehiclePose: { x: 137, z: -1856, h: Math.PI / 2 },
      pickup: { x: 152, z: -1856, radius: 8.0, label: 'NEON CITY FREIGHT CURB' },
      drop: { x: 173.3, z: -1914.4, radius: 9.5, label: 'NEON CITY NORTH FREIGHT GATE' },
      maxLoadSpeed: 10,
      maxDropSpeed: 12,
      menuNote: 'Drive on Neon City Island. Load the Chinese crate and outrun Neon City security along the ring road. Cartel del Sol uses its MAQ-25 profits to bankroll the arms pipeline.'
    },
    {
      id: 'arms-port-front',
      title: 'Second Amendment: Paper Front',
      category: 'Cartel Del Sol Arms',
      tag: 'PORT IMPORT',
      startLocation: 'Port City — River Port Road',
      requires: 'arms-neon-ghost',
      skipSequential: true,
      objective: 'Pick up the Chinese arms consignment at Port City Berth 4 where River Port Road ends at the river port gate, then haul it down River Port Road and through town to the Second Amendment parking lot. The storefront launders the Cartel del Sol weapons pipeline — keep the cargo intact; every crash damages the shipment.',
      payout: 5600,
      timeLimit: 190,
      type: 'arms-port-delivery',
      vehicleKey: 'truck',
      vehicleColor: 0x2b3630,
      vehiclePose: { x: 87.4, z: -148.0, h: Math.PI },
      pickup: { x: 86.5, z: -168.0, radius: 8.5, label: 'PORT CITY BERTH 4 — CHINESE ARMS CONTAINER' },
      drop: { x: -22, z: -120.8, radius: 9.0, label: 'SECOND AMENDMENT LOADING LOT' },
      maxLoadSpeed: 10,
      maxDropSpeed: 10,
      menuNote: 'Pick up the Chinese consignment at the end of River Port Road and follow the roads to the Second Amendment loading lot. Crashes damage the cargo.'
    },
    {
      id: 'arms-enforcer-run',
      title: 'Cartel Del Sol: Enforcer Roll Call',
      category: 'Cartel Del Sol Arms',
      tag: 'ARMING THE CREWS',
      startLocation: 'Second Amendment — Park Loop B',
      requires: 'arms-port-front',
      skipSequential: true,
      objective: 'Load the modified rifles at Second Amendment, then drive to three Cartel del Sol enforcer crews — the Coral Club, the No Tell Motel strip and the Cartel del Sol Mansion gate. Each stop takes one crate of arms. The cartel’s MAQ-25 profits keep the crews loyal.',
      payout: 6800,
      timeLimit: 360,
      type: 'arms-enforcer-stops',
      vehicleKey: 'truck',
      vehicleColor: 0x141a20,
      vehiclePose: { x: -77.2, z: -133.4, h: Math.PI / 2 },
      load: { x: -22.5, z: -121.2, radius: 8.5, label: 'SECOND AMENDMENT LOADING LOT' },
      stops: [
        { x: -227.1, z: 92.7, label: 'CORAL CLUB · ENFORCER CREW' },
        { x: -65.1, z: 176.6, label: 'NO TELL MOTEL · ENFORCER CREW' },
        { x: 624, z: -72, label: 'CARTEL DEL SOL MANSION · GATE CREW' }
      ],
      stopRadius: 10.5,
      maxSpeed: 10.5,
      menuNote: 'Arm three Cartel del Sol enforcer crews across the coast. All deliveries are on-road; the Cartel del Sol is behind both the guns and the MAQ-25 trade.'
    },
    {
      id: 'arms-burn-ledger',
      title: 'Burn the Ledger',
      category: 'Cartel Del Sol Arms',
      tag: 'FINAL RAID',
      startLocation: 'Second Amendment — Parking Lot',
      requires: 'arms-enforcer-run',
      skipSequential: true,
      objective: 'Federal agents are seizing the Cartel del Sol arms ledger at Second Amendment. Take out the three agents guarding the evidence case, grab the ledger with E, reach the cartel muscle car, and escape along the roads and down River Port Road to Port City while police cruisers hunt you.',
      payout: 12500,
      timeLimit: 330,
      type: 'arms-ledger-raid',
      vehicleKey: 'muscleCar',
      vehicleColor: 0x11151b,
      vehiclePose: { x: -23.5, z: -118.5, h: -2.25 },
      startPed: { x: -24.5, z: -116.8, h: 2.72 },
      allowExit: true,
      ledger: { x: -21.2, z: -123.4, radius: 2.8, label: 'CARTEL DEL SOL ARMS LEDGER' },
      agents: [
        { x: -20.6, z: -122.1, h: 2.5 },
        { x: -22.6, z: -125.0, h: 1.8 },
        { x: -19.4, z: -119.6, h: 3.0 }
      ],
      portDrop: { x: 86.5, z: -168.0, radius: 9.5, label: 'PORT CITY INCINERATOR BERTH' },
      menuNote: 'On-foot raid at the Second Amendment storefront, then a road escape down River Port Road to Port City. The ledger links the Cartel del Sol arms pipeline, the storefront front and the MAQ-25 cash.'
    }
  ];

  const HARBOR_MARKER = { x: -115, z: -268, radius: 5.6, label: 'HARBOR GRILL' };

  /* ------------------------------------------------------------------ */
  /* Manager state                                                       */
  /* ------------------------------------------------------------------ */
  const M = CC.MissionManager = {
    missions: MISSIONS,
    initialized: false,
    scene: null,
    active: null,
    activeMission: null,
    harborMarker: null,
    harborArmed: true,
    harborCooldown: 0,
    markers: [],
    fx: [],
    completed: {},
    stats: { passed: 0, failed: 0, aborted: 0 },
    hud: null,
    _origBusted: null,
    _origWasted: null,
    _harborBlip: null,
    _spacePressed: false,

    init(scene) {
      const G = CC.Game;
      if (!G) return this;
      this.scene = scene || G.scene || this.scene || null;
      if (CC.MissionMenu) CC.MissionMenu.init(this);
      this.buildHud();
      if (!this.harborMarker && this.scene) {
        this.harborMarker = this.createMarker({
          x: HARBOR_MARKER.x, z: HARBOR_MARKER.z, yMode: 'ground',
          coneRadius: 1.55, coneHeight: 4.2, beamHeight: 20, name: 'HarborGrillMissionMarker'
        }, null);
      }
      if (!this._spaceListener) {
        this._spaceListener = function (e) {
          if (e.key !== ' ' && e.code !== 'Space') return;
          if (CC.MissionMenu && CC.MissionMenu.isOpen && CC.MissionMenu.isOpen()) return;
          if (CC.Game && CC.Game.paused) return;
          if (M.active && M.active.phase === 'active') M._spacePressed = true;
        };
        window.addEventListener('keydown', this._spaceListener);
      }
      if (!this._wrapped) {
        this._wrapped = true;
        this._origBusted = G.busted;
        this._origWasted = G.wasted;
        G.busted = function () {
          const had = !!(M.active && M.active.phase === 'active');
          if (M._origBusted) M._origBusted.apply(G, arguments);
          if (had && M.active) M.fail('BUSTED', 'You were busted before finishing the job.');
        };
        G.wasted = function (reason) {
          const had = !!(M.active && M.active.phase === 'active');
          if (M._origWasted) M._origWasted.apply(G, arguments);
          if (had && M.active && /explosion/i.test(String(arguments[0] || ''))) {
            M.fail('WASTED', 'You were wasted before finishing the job.');
          }
        };
      }
      this.initialized = true;
      return this;
    },

    buildHud() {
      if (this.hud) return;
      const root = document.createElement('div');
      root.id = 'missionHud';
      root.className = 'missionHud hidden';
      root.innerHTML =
        '<div id="missionTimer" class="missionTimer">1:30</div>' +
        '<div id="missionHudTitle" class="missionHudTitle">MISSION</div>' +
        '<div id="missionHudObjective" class="missionHudObjective"></div>' +
        '<div id="missionMeter" class="missionMeter hidden"><span id="missionMeterLabel">TANK INTEGRITY: 100%</span><i class="missionMeterBar"><b id="missionMeterFill"></b></i></div>' +
        '<div class="missionArrowWrap" id="missionArrowWrap">' +
          '<span class="missionArrow" id="missionArrow">&#9650;</span>' +
          '<span class="missionArrowText" id="missionArrowText">0m</span>' +
        '</div>' +
        '<div id="missionSub" class="missionSub"></div>';
      document.body.appendChild(root);
      this.hud = {
        root: root,
        timer: root.querySelector('#missionTimer'),
        title: root.querySelector('#missionHudTitle'),
        objective: root.querySelector('#missionHudObjective'),
        meter: root.querySelector('#missionMeter'),
        meterLabel: root.querySelector('#missionMeterLabel'),
        meterFill: root.querySelector('#missionMeterFill'),
        arrowWrap: root.querySelector('#missionArrowWrap'),
        arrow: root.querySelector('#missionArrow'),
        arrowText: root.querySelector('#missionArrowText'),
        sub: root.querySelector('#missionSub')
      };
      this._hudCache = {};
    },

    /* ---------------------------------------------------------------- */
    /* Markers / cones + light beams                                     */
    /* ---------------------------------------------------------------- */
    createMarker(opts, rt) {
      const o = opts || {};
      const scene = this.scene || (CC.Game && CC.Game.scene);
      const group = new THREE.Group();
      group.name = o.name || 'MissionMarker';
      const color = o.color == null ? 0xffd500 : o.color;
      const coneRadius = o.coneRadius == null ? 1.15 : o.coneRadius;
      const coneHeight = o.coneHeight == null ? 3.2 : o.coneHeight;
      const beamHeight = o.beamHeight == null ? 16 : o.beamHeight;
      const elevation = o.elevation == null ? (coneHeight * 0.5 + 1.0) : o.elevation;
      const coneGeo = new THREE.ConeGeometry(coneRadius, coneHeight, 12, 1, false);
      coneGeo.rotateX(Math.PI);
      const coneMat = new THREE.MeshBasicMaterial({
        color: color, transparent: true, opacity: o.opacity == null ? 0.55 : o.opacity,
        depthWrite: false, side: THREE.DoubleSide
      });
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.y = elevation;
      cone.renderOrder = 4;
      group.add(cone);

      const beamMat = new THREE.MeshBasicMaterial({
        color: color, transparent: true, opacity: 0.32, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide
      });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, beamHeight, 6, 1, true), beamMat);
      beam.position.y = beamHeight * 0.5;
      beam.renderOrder = 3;
      group.add(beam);

      let ring = null;
      if (o.ring !== false) {
        const ri = o.ringInner == null ? 1.5 : o.ringInner;
        const ro = o.ringOuter == null ? 2.1 : o.ringOuter;
        const ringMat = new THREE.MeshBasicMaterial({
          color: color, transparent: true, opacity: 0.48, side: THREE.DoubleSide, depthWrite: false
        });
        ring = new THREE.Mesh(new THREE.RingGeometry(ri, ro, 28), ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.1;
        ring.renderOrder = 3;
        group.add(ring);
      }
      const marker = {
        group: group, cone: cone, beam: beam, ring: ring,
        baseConeY: elevation, baseColor: color,
        coneRadius: coneRadius, coneHeight: coneHeight, beamHeight: beamHeight,
        phase: Math.random() * Math.PI * 2,
        active: true
      };
      marker.setPosition = (x, z, y) => {
        group.position.set(x, y == null ? surfaceY(x, z, 'pedestrian') : y, z);
      };
      marker.update = (dt, time) => {
        const t = time == null ? ((CC.Game && CC.Game.time) || 0) : time;
        cone.rotation.y += dt * 1.7;
        cone.position.y = marker.baseConeY + Math.sin(t * 3.1 + marker.phase) * 0.24;
        if (ring) {
          const s = 1 + Math.sin(t * 4.4 + marker.phase) * 0.11;
          ring.scale.set(s, s, 1);
        }
        beam.material.opacity = 0.25 + 0.09 * Math.sin(t * 5 + marker.phase);
      };
      marker.setVisible = (v) => { group.visible = !!v; };
      marker.setPosition(o.x || 0, o.z || 0, o.y);
      if (scene) scene.add(group);
      this.markers.push(marker);
      if (rt) rt.markers.push(marker);
      return marker;
    },

    removeMarker(marker) {
      if (!marker) return;
      marker.active = false;
      const i = this.markers.indexOf(marker);
      if (i >= 0) this.markers.splice(i, 1);
      if (marker.group && marker.group.parent) marker.group.parent.remove(marker.group);
      disposeNode(marker.group, false);
    },

    removeRtMarker(rt, marker) {
      if (!marker) return;
      this.removeMarker(marker);
      if (rt && rt.markers) {
        const i = rt.markers.indexOf(marker);
        if (i >= 0) rt.markers.splice(i, 1);
      }
    },

    /* ---------------------------------------------------------------- */
    /* Transient explosion FX (debris + smoke puffs)                    */
    /* ---------------------------------------------------------------- */
    spawnBoom(x, y, z, scale, kind) {
      const world = CC.World || {};
      const s = clamp(Number(scale) || 8, 3, 16);
      if (world.createExplosion) {
        try { world.createExplosion(x, z, { scale: s, y: y, duration: 32 }); } catch (e) {}
      } else if (world.particles) {
        world.particles.spawn(x, y, z, 60, 0xffb347, 6);
        world.particles.spawn(x, y + 3, z, 30, 0x3f4140, 4);
      }
      const scene = this.scene || (CC.Game && CC.Game.scene);
      if (!scene) return;
      const boom = new THREE.Group();
      boom.name = 'MissionExplosionFx';
      scene.add(boom);
      const debrisGeo = new THREE.BoxGeometry(0.32, 0.22, 0.42);
      const m1 = new THREE.MeshLambertMaterial({ color: 0x2d3236, flatShading: true });
      const m2 = new THREE.MeshLambertMaterial({ color: 0xb34b2e, flatShading: true });
      const m3 = new THREE.MeshLambertMaterial({ color: 0x9aa2a6, flatShading: true });
      const count = clamp(Math.round(s * 1.3), 8, 20);
      const debris = [];
      for (let i = 0; i < count; i++) {
        const mesh = new THREE.Mesh(debrisGeo, i % 3 === 0 ? m2 : (i % 3 === 1 ? m3 : m1));
        const sc = 0.55 + Math.random() * 1.5;
        mesh.scale.setScalar(sc);
        mesh.position.set(x + (Math.random() - 0.5) * 1.2, y + (Math.random() - 0.5) * 1.0, z + (Math.random() - 0.5) * 1.2);
        const a = Math.random() * Math.PI * 2;
        const sp = (4 + Math.random() * 9) * (s / 9);
        mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        boom.add(mesh);
        debris.push({
          mesh: mesh,
          vx: Math.cos(a) * sp, vy: 4 + Math.random() * 8 + s * 0.3, vz: Math.sin(a) * sp,
          rx: (Math.random() - 0.5) * 10, ry: (Math.random() - 0.5) * 10, rz: (Math.random() - 0.5) * 10,
          sc: sc
        });
      }
      const smokeGeo = new THREE.SphereGeometry(0.8, 7, 5);
      const smokeMat = new THREE.MeshBasicMaterial({ color: 0x333738, transparent: true, opacity: 0.5, depthWrite: false });
      const puffs = [];
      const pcount = clamp(Math.round(s * 0.9), 5, 12);
      for (let i = 0; i < pcount; i++) {
        const m = new THREE.Mesh(smokeGeo, smokeMat);
        const a = Math.random() * Math.PI * 2;
        const sp = 1.2 + Math.random() * 2.8;
        m.position.set(x + (Math.random() - 0.5) * 1.4, y + Math.random() * 1.2, z + (Math.random() - 0.5) * 1.4);
        m.userData = { vx: Math.cos(a) * sp, vy: 1.6 + Math.random() * 2.6, vz: Math.sin(a) * sp, base: 0.9 + Math.random() * 1.6 };
        m.scale.setScalar(0.7);
        boom.add(m);
        puffs.push(m);
      }
      this.fx.push({
        group: boom, age: 0, life: 2.6, debris: debris, puffs: puffs,
        smokeMat: smokeMat, ground: kind === 'structure' ? null : null,
        geos: [debrisGeo, smokeGeo], mats: [m1, m2, m3, smokeMat]
      });
    },

    updateFx(dt) {
      for (let i = this.fx.length - 1; i >= 0; i--) {
        const fx = this.fx[i];
        fx.age += dt;
        const k = fx.age / fx.life;
        for (let j = 0; j < fx.debris.length; j++) {
          const d = fx.debris[j];
          d.vy -= 13 * dt;
          d.mesh.position.x += d.vx * dt;
          d.mesh.position.y += d.vy * dt;
          d.mesh.position.z += d.vz * dt;
          const floor = CC.heightAt ? CC.heightAt(d.mesh.position.x, d.mesh.position.z) + 0.18 : 0;
          if (d.mesh.position.y < floor) {
            d.mesh.position.y = floor;
            d.vy = Math.abs(d.vy) * 0.28;
            d.vx *= 0.55; d.vz *= 0.55;
          }
          d.mesh.rotation.x += d.rx * dt;
          d.mesh.rotation.y += d.ry * dt;
          d.mesh.rotation.z += d.rz * dt;
          const fade = clamp(1 - (k - 0.72) / 0.28, 0, 1);
          d.mesh.scale.setScalar(d.sc * (0.4 + 0.6 * fade));
        }
        for (let j = 0; j < fx.puffs.length; j++) {
          const p = fx.puffs[j];
          const u = p.userData;
          p.position.x += u.vx * dt;
          p.position.y += u.vy * dt;
          p.position.z += u.vz * dt;
          u.vy *= (1 - 0.3 * dt);
          p.scale.setScalar(u.base * (0.9 + k * 2.8));
        }
        fx.smokeMat.opacity = 0.55 * clamp(1 - k, 0, 1);
        if (fx.age >= fx.life) {
          disposeNode(fx.group);
          fx.geos.forEach((g) => { try { g.dispose(); } catch (e) {} });
          fx.mats.forEach((m) => { try { m.dispose(); } catch (e) {} });
          this.fx.splice(i, 1);
        }
      }
    },

    clearFx() {
      this.fx.forEach((fx) => {
        disposeNode(fx.group);
        fx.geos.forEach((g) => { try { g.dispose(); } catch (e) {} });
        fx.mats.forEach((m) => { try { m.dispose(); } catch (e) {} });
      });
      this.fx.length = 0;
    },

    /* ---------------------------------------------------------------- */
    /* Start / finish / cleanup                                          */
    /* ---------------------------------------------------------------- */
    start(index, opts) {
      const G = CC.Game;
      if (!G || !G.started) return false;
      if (!this.initialized) this.init(G.scene);
      const list = this.missions;
      const i = clamp(Math.floor(Number(index) || 0), 0, list.length - 1);
      const cfg = list[i];
      if (!cfg) return false;
      const lock = this.lockRequirement(cfg);
      if (lock) {
        const lockTitle = lock.titles && lock.titles.length
          ? lock.titles[lock.titles.length - 1] : 'the previous mission';
        if (G.showMessage) G.showMessage('LOCKED — complete ' + lockTitle + ' first', 3.0);
        return false;
      }
      if (CC.MissionMenu && CC.MissionMenu.isOpen()) CC.MissionMenu.close(true);
      if (G.mapOpen) G.toggleFullMap(false);
      if (this.active) this.finish(this.active, 'aborted', { silent: true });
      if (G.clearWaypoint) G.clearWaypoint(true);
      if (CC.InteriorSystem && CC.InteriorSystem.current) CC.InteriorSystem.leave();
      G.keys = {};
      this._spacePressed = false;
      const rt = {
        cfg: cfg, index: i, phase: 'cutscene', time: 0, elapsed: 0,
        remaining: cfg.timeLimit || 0,
        nav: null, blips: [], markers: [], objects: [], targets: [], vessels: [],
        hint: '', sub: '', objectiveText: cfg.objective, meter: null,
        vehicle: null, appliedWanted: false,
        completionPending: false, pendingFail: null,
        fpv: null, tanker: null, drawbridge: null, airport: null, buoy: null, nwo: null,
        missionPeds: [], aiVehicles: [], cleanups: []
      };
      this.active = rt;
      this.activeMission = cfg;
      if (this.harborMarker) this.harborMarker.setVisible(false);
      this.harborCooldown = 2.0;
      if (document.body) {
        document.body.classList.remove('missionFpvActive');
        document.body.classList.add('missionActive');
      }
      // Clear any stale toast/radio banner from the previous job or menu.
      if (G.toastTimer) G.toastTimer = 0;
      const staleToast = document.getElementById('toast');
      if (staleToast) staleToast.classList.remove('show');
      const staleStation = document.getElementById('stationBanner');
      if (staleStation) staleStation.classList.remove('show');

      // FPV briefings launch from the exact pose the player had when the job
      // was selected. Leave free-roam goggles first, then preserve that pilot
      // pose across the cinematic so the first gameplay drone starts there.
      if (G.activeKey === 'fpv' && G.exitFpv) G.exitFpv();
      const launchKey = G.activeKey;
      const launchVehicle = G.vehicles[launchKey];
      const launchPose = cfg.fpv && launchVehicle && launchVehicle.pos ? {
        key: launchKey, vehicle: launchVehicle,
        x: launchVehicle.pos.x, y: launchVehicle.pos.y, z: launchVehicle.pos.z,
        h: launchVehicle.heading || 0,
        altitude: launchVehicle.isAircraft && CC.getSurfaceHeight
          ? launchVehicle.pos.y - CC.getSurfaceHeight(launchVehicle.pos.x, launchVehicle.pos.z, { mode: 'vehicle' })
          : null
      } : null;
      rt.launchPose = launchPose;

      let setupStarted = false;
      const beginSetup = () => {
        if (setupStarted || this.active !== rt || rt.phase !== 'cutscene') return;
        setupStarted = true;
        rt.phase = 'active';
        try {
          if (launchPose && launchPose.vehicle === G.vehicles[launchPose.key] && launchPose.vehicle.setPose) {
            if (G.activeKey !== launchPose.key) G.selectVehicle(launchPose.key);
            launchPose.vehicle.setPose(launchPose.x, launchPose.z, launchPose.h, 0,
              launchPose.altitude == null ? undefined : launchPose.altitude);
          }
          const H = Handlers[cfg.type];
          if (!H || !H.setup) throw new Error('Unknown mission handler: ' + cfg.type);
          H.setup(rt, cfg);
        } catch (err) {
          console.error('[MissionManager] setup failed for ' + cfg.id, err);
          this.finish(rt, 'failed', { reason: 'MISSION ERROR', detail: 'The job could not be started.' });
          return;
        }
        // Landmark teleports should not sweep the camera across the whole map.
        if (!cfg.fpv && G.updateCamera) {
          const pv = G.vehicles[G.activeKey];
          if (pv) {
            if (G.resetCameraLook) G.resetCameraLook();
            try { G.updateCamera(0.016, pv, {}, true); } catch (e) {}
          }
        }
        this.updateHud(rt, G.vehicles[G.activeKey]);
      };

      // Every registered mission briefing plays before handler setup. While it
      // runs, phase='cutscene' freezes the mission timer/HUD; skipping follows
      // the exact same setup path as watching the final frame.
      const cutsceneId = cfg.cutscene === false ? null : (cfg.cutscene || cfg.id);
      let played = false;
      if (!(opts && opts.skipCutscene) && cutsceneId && CC.CutsceneManager &&
          CC.CutsceneManager.definitions && CC.CutsceneManager.definitions[cutsceneId]) {
        played = CC.CutsceneManager.play(cutsceneId, { onComplete: beginSetup });
      }
      if (!played) beginSetup();
      return this.active === rt && (rt.phase === 'active' || rt.phase === 'cutscene');
    },

    abort(label) {
      if (!this.active) {
        if (CC.Game && CC.Game.showMessage) CC.Game.showMessage('No active mission to abort', 1.8);
        return false;
      }
      if (CC.Game && CC.Game.showMessage) CC.Game.showMessage(label === 'ABORTED' ? 'Mission aborted' : (label || 'Mission aborted'), 2.2);
      this.finish(this.active, 'aborted', {});
      return true;
    },

    fail(reason, detail) {
      if (!this.active || this.active.phase !== 'active') return false;
      this.finish(this.active, 'failed', { reason: reason || 'MISSION FAILED', detail: detail || reason || 'Mission failed.' });
      return true;
    },

    complete(payout, detail) {
      if (!this.active || this.active.phase !== 'active') return false;
      const amount = Math.max(0, Math.round(Number(payout) || this.active.cfg.payout || 0));
      this.finish(this.active, 'passed', { payout: amount, detail: detail || '' });
      return true;
    },

    finish(rt, outcome, info) {
      if (!rt || (rt.phase !== 'active' && rt.phase !== 'cutscene')) return;
      info = info || {};
      this._spacePressed = false;
      rt.phase = outcome;
      const G = CC.Game;
      const wasFpv = !!(rt.fpv && rt.fpv.controller);
      const cfgHandler = rt.cfg && Handlers[rt.cfg.type];
      if (CC.CutsceneManager && CC.CutsceneManager.isPlaying && CC.CutsceneManager.isPlaying()) {
        try { CC.CutsceneManager.stop(); } catch (e) {}
      }
      if (cfgHandler && cfgHandler.cleanup) {
        try { cfgHandler.cleanup(rt); } catch (err) {
          if (window.console && console.error) console.error('[MissionManager] cleanup failed for ' + rt.cfg.id, err);
        }
      }
      this.cleanupMissionExtras(rt);

      // 1. Dispose FPV controller/overlay first so banners are visible.
      if (rt.fpv && rt.fpv.controller) {
        try { rt.fpv.controller.dispose(); } catch (e) {}
        rt.fpv.controller = null;
      }
      if (document.body) {
        document.body.classList.remove('missionFpvActive');
        document.body.classList.remove('missionActive');
      }
      if (rt.fpv) { rt.fpv.nextLaunch = false; rt.fpv.pendingFail = null; rt.fpv.completionPending = false; }

      // 2. Remove mission vessels added to the NPC watercraft loop.
      const N = CC.NPCSystem;
      (rt.vessels || []).forEach((v) => {
        if (!v) return;
        if (N && N.watercraft) {
          const vi = N.watercraft.indexOf(v);
          if (vi >= 0) N.watercraft.splice(vi, 1);
        }
        if (v.group) disposeNode(v.group);
      });
      rt.vessels.length = 0;

      // 3. Dispose mission markers (cones/beams) owned by this mission.
      (rt.markers || []).slice().forEach((m) => this.removeMarker(m));
      rt.markers.length = 0;

      // 4. Dispose spawned structures/props/buoys/crates/ship meshes.
      (rt.objects || []).forEach((o) => disposeNode(o));
      rt.objects.length = 0;

      // 5. Restore drawbridge police & other scripted transient state.
      (rt.trappedPolice || []).forEach((p) => {
        if (p) { try { p.chaseDelay = 0; } catch (e) {} }
      });
      if (rt.drawbridge && rt.drawbridge.cops) {
        rt.drawbridge.cops.forEach((p) => { if (p) { try { p.chaseDelay = 0.5; } catch (e) {} } });
      }
      rt.trappedPolice = null;

      // 6. Remove spawned mission vehicle and restore stock vehicle.
      this._finishing = true;
      this.cleanupMissionVehicle(rt);
      this._finishing = false;

      // 7. Clear mission HUD, nav and blips.
      rt.nav = null; rt.blips = []; rt.targets = []; rt.hint = ''; rt.sub = '';
      if (this.hud) this.hud.root.classList.add('hidden');

      // 8. Outcome banner + reward/cleanup rules.
      if (outcome === 'passed') {
        // Capture which jobs were already playable before this completion so
        // the next sequential mission can be announced below.
        const unlockedBefore = new Set(this.missions.filter((m) => m && !this.lockRequirement(m)).map((m) => m.id));
        this.stats.passed++;
        if (rt.cfg && rt.cfg.id) this.completed[rt.cfg.id] = true;
        if (N && N.clearWanted) N.clearWanted();
        if (G && G.clearWaypoint) G.clearWaypoint(true);
        try {
          if (CC.GTA3UI && CC.GTA3UI.playChime) CC.GTA3UI.playChime();
        } catch (e) {}
        const payout = Math.max(0, Math.round(Number(info.payout) || 0));
        if (CC.CrimeSystem && CC.CrimeSystem.addMoney && payout > 0) CC.CrimeSystem.addMoney(payout);
        if (rt.cfg && rt.cfg.cinematic && payout <= 0) {
          const sub = info.detail || 'NEW WORLD ORDER OPERATION — FREE ROAM';
          if (CC.showGTA3Banner) CC.showGTA3Banner('NWO AIRBASE ONLINE', sub, { kind: 'passed', duration: 4.2 });
          else if (G && G.bigMessage) G.bigMessage('NWO AIRBASE ONLINE', 'safe', 4.2);
        } else {
          const title = (rt.cfg && rt.cfg.passTitle) || 'MISSION PASSED!';
          const sub = '+$' + payout + (info.detail ? ' — ' + info.detail : '');
          if (CC.showGTA3Banner) CC.showGTA3Banner(title, sub, { kind: 'passed', duration: 4.4 });
          else if (G && G.bigMessage) G.bigMessage(title + ' +$' + payout, 'safe', 4.2);
        }
        // Announce any jobs that just became playable.
        const unlocked = this.missions.filter((m) => {
          if (!m || !m.id) return false;
          return !unlockedBefore.has(m.id) && !this.lockRequirement(m);
        });
        if (unlocked.length && G && G.showMessage) {
          G.showMessage('NEW JOB UNLOCKED: ' + unlocked.map((m) => m.title.toUpperCase()).join(', '), 4.0);
        }
      } else if (outcome === 'failed') {
        this.stats.failed++;
        // Mission-granted heat is cleared so a failed job does not strand the
        // player on foot with no mission vehicle; WASTED/BUSTED already clears it.
        if (rt.appliedWanted && N && N.clearWanted) N.clearWanted();
        const detail = info.detail || info.reason || 'Mission failed.';
        if (CC.showGTA3Banner) CC.showGTA3Banner('MISSION FAILED', detail, { kind: 'missionFailed', duration: 4.0 });
        else if (G && G.bigMessage) G.bigMessage('MISSION FAILED', 'wasted', 4.0);
      } else {
        this.stats.aborted++;
        if (rt.appliedWanted && N && N.clearWanted) N.clearWanted();
      }

      // 9. Reset references and restore free-roam marker; snap camera back.
      if (this.active === rt) {
        this.active = null;
        this.activeMission = null;
      }
      if (this.harborMarker) {
        this.harborMarker.setVisible(true);
        this.harborArmed = false;
        this.harborCooldown = 2.0;
      }
      if (wasFpv && G && G.updateCamera) {
        const pv = G.vehicles[G.activeKey];
        if (pv) { try { G.updateCamera(0.016, pv, {}, true); } catch (e) {} }
      }
      if (G) G.updateWantedHud && G.updateWantedHud();
    },

    cleanupMissionVehicle(rt) {
      const rec = rt.vehicle;
      if (!rec) return;
      const G = CC.Game;
      const obj = rec.obj;
      if (rec.unbindCrash) { try { rec.unbindCrash(); } catch (e) {} rec.unbindCrash = null; }
      if (rec.unbindUpdate) { try { rec.unbindUpdate(); } catch (e) {} rec.unbindUpdate = null; }
      if (G && obj) {
        if (G.activeKey === rec.key && G.vehicles[rec.key] === obj) {
          // Drop the player onto foot at the mission end location.
          const vx = obj.pos.x, vz = obj.pos.z, vh = obj.heading || 0;
          let px = vx, pz = vz;
          const overWater = CC.coast && CC.coast.isWater && CC.coast.isWater(vx, vz) &&
            !(CC.coast.onBridge && CC.coast.onBridge(vx, vz, 1));
          if (!overWater && obj.spec && !obj.spec.water) {
            const spot = findClearSpot(vx, vz, 1.1, false);
            px = spot.x; pz = spot.z;
          }
          try { G.selectVehicle('pedestrian', { x: px, z: pz, h: vh, s: 0 }); } catch (e) {}
          if (G.activeKey === rec.key) G.activeKey = 'pedestrian';
        }
        if (G.vehicles[rec.key] === obj) G.vehicles[rec.key] = rec.original;
      }
      if (obj) {
        if (obj.setVisible) obj.setVisible(false);
        if (CC.PSXDetailPass && CC.PSXDetailPass.replaceVehicleVisual) {
          try { CC.PSXDetailPass.replaceVehicleVisual(obj.visual, null, rec.key); } catch (e) {}
        }
        if (CC.EnvironmentManager && CC.EnvironmentManager.detachVehicleFx) {
          try { CC.EnvironmentManager.detachVehicleFx(obj.group); } catch (e) {}
        }
        if (obj.damageFx) {
          const smokes = obj.damageFx.smoke || [], flames = obj.damageFx.flames || [];
          const sm = new Set(), sg = new Set();
          smokes.concat(flames).forEach((m) => {
            if (m.material) sm.add(m.material);
            if (m.geometry) sg.add(m.geometry);
          });
          sg.forEach((g) => { try { g.dispose(); } catch (e) {} });
          sm.forEach((m) => { try { m.dispose(); } catch (e) {} });
        }
        if (obj.group && obj.group.parent) obj.group.parent.remove(obj.group);
      }
      rt.vehicle = null;
    },

    /** Play a mission's briefing cutscene without starting the job (used for
     *  locked-job previews from the Mission Menu). Returns true if it played. */
    playBriefing(index, opts) {
      const G = CC.Game;
      if (!G || !G.started) return false;
      const i = clamp(Math.floor(Number(index) || 0), 0, this.missions.length - 1);
      const cfg = this.missions[i];
      if (!cfg) return false;
      const id = cfg.cutscene === false ? null : (cfg.cutscene || cfg.id);
      if (!id || !CC.CutsceneManager || !CC.CutsceneManager.definitions ||
          !CC.CutsceneManager.definitions[id]) return false;
      if (!this.initialized) this.init(G.scene);
      if (CC.CutsceneManager.isPlaying && CC.CutsceneManager.isPlaying()) {
        try { CC.CutsceneManager.stop(); } catch (e) {}
      }
      if (CC.MissionMenu && CC.MissionMenu.isOpen && CC.MissionMenu.isOpen()) CC.MissionMenu.close(true);
      if (G.mapOpen) G.toggleFullMap(false);
      if (CC.InteriorSystem && CC.InteriorSystem.current) CC.InteriorSystem.leave();
      G.keys = {};
      const self = this;
      this._briefingPreview = cfg.id;
      let played = false;
      played = CC.CutsceneManager.play(id, { onComplete: function (info) {
        self._briefingPreview = null;
        if (opts && typeof opts.onComplete === 'function') {
          try { opts.onComplete(info); } catch (err) {
            if (window.console && console.error) console.error('[MissionManager] briefing callback failed', err);
          }
        }
      } });
      if (!played) this._briefingPreview = null;
      return !!played;
    },

    resetForTitle() {
      this._briefingPreview = null;
      if (CC.MissionMenu && CC.MissionMenu.forceClose) CC.MissionMenu.forceClose();
      if (CC.CutsceneManager && CC.CutsceneManager.isPlaying && CC.CutsceneManager.isPlaying()) {
        try { CC.CutsceneManager.stop(); } catch (e) {}
      }
      if (this.active) {
        const rt = this.active;
        try { this.finish(rt, 'aborted', { silent: true }); } catch (e) {}
      }
      this.active = null;
      this.activeMission = null;
      this.clearFx();
      if (this.harborMarker) this.harborMarker.setVisible(true);
      if (this.hud) this.hud.root.classList.add('hidden');
      if (document.body) {
        document.body.classList.remove('missionFpvActive');
        document.body.classList.remove('missionActive');
      }
    },

    /* ---------------------------------------------------------------- */
    /* Per-frame update + input hooks used by game.js                   */
    /* ---------------------------------------------------------------- */
    update(dt, v) {
      const G = CC.Game;
      const delta = clamp(Number(dt) || 0, 0, 0.05);
      this.updateFx(delta);
      if (!this.initialized && G && G.started) this.init(G.scene);
      this.harborCooldown = Math.max(0, this.harborCooldown - delta);

      // A locked-job briefing preview is playing: freeze any active mission
      // clock/HUD until the cutscene finishes and restores the world.
      if (this._briefingPreview) {
        if (!CC.CutsceneManager || !CC.CutsceneManager.isPlaying || !CC.CutsceneManager.isPlaying()) {
          this._briefingPreview = null;
        } else {
          if (this.harborMarker) this.harborMarker.setVisible(false);
          if (this.hud) this.hud.root.classList.add('hidden');
          return;
        }
      }

      const rt = this.active;
      if (rt && rt.phase === 'cutscene') {
        // Briefings are modal: no mission clock, objective HUD or free-roam
        // cone interaction until the real handler setup runs.
        if (this.harborMarker) this.harborMarker.setVisible(false);
        if (this.hud) this.hud.root.classList.add('hidden');
        return;
      }

      // Harbor Grill free-roam marker.
      if (this.harborMarker) {
        this.harborMarker.update(delta, G ? G.time : 0);
      }
      if (!rt || rt.phase !== 'active') {
        // Free-roam: entering the Harbor Grill cone opens the Mission Menu.
        if (this.harborMarker) this.harborMarker.setVisible(!!G && G.started);
        if (G && G.started && v && v.pos && CC.MissionMenu && this.harborCooldown <= 0 &&
            !G.mapOpen && !G.paused && !(CC.GTA3UI && CC.GTA3UI.pause && CC.GTA3UI.pause.open) &&
            !(CC.InteriorSystem && CC.InteriorSystem.current)) {
          const d = dist2D(v.pos, HARBOR_MARKER);
          if (d < HARBOR_MARKER.radius) {
            if (this.harborArmed) {
              this.harborArmed = false;
              if (CC.MissionMenu.open()) {
                if (G.showMessage) G.showMessage('Mission board — Harbor Grill', 1.6);
              }
            }
          } else if (d > HARBOR_MARKER.radius + 3) {
            this.harborArmed = true;
          }
        }
        return;
      }

      // Generic timer (pauses once the final target is destroyed or a return is pending).
      rt.time += delta;
      rt.elapsed += delta;
      const fpvBusy = !!(rt.fpv && (rt.fpv.completionPending || rt.fpv.pendingFail));
      if (rt.cfg.timeLimit && !rt.completionPending && !rt.pendingFail && !fpvBusy) {
        rt.remaining = Math.max(0, rt.remaining - delta);
        if (rt.remaining <= 0) {
          this.fail('TIME EXPIRED', 'The clock ran out.');
          return;
        }
      }

      // Vehicle destruction guard for vehicle missions.
      if (rt.vehicle && rt.vehicle.obj && rt.vehicle.obj.exploded && rt.phase === 'active') {
        this.fail('VEHICLE DESTROYED', 'Your mission vehicle was destroyed.');
        return;
      }

      try {
        const H = Handlers[rt.cfg.type];
        if (H && H.update) H.update(rt, delta, v);
      } catch (err) {
        console.error('[MissionManager] update failed for ' + rt.cfg.id, err);
        this.fail('MISSION ERROR', 'The mission hit an unexpected error.');
        return;
      }
      if (this.active !== rt || rt.phase !== 'active') return;

      // Animate all live markers.
      const now = G ? G.time : 0;
      for (let i = 0; i < this.markers.length; i++) {
        const m = this.markers[i];
        if (m && m.active && m.update) m.update(delta, now);
      }
      this.updateHud(rt, v);
    },

    applyInput(input, v, dt) {
      if (!this.active || this.active.phase !== 'active') return;
      if (this.active.cfg.fpv || (this.active.fpv && this.active.fpv.controller)) {
        input.throttle = 0; input.steer = 0; input.yaw = 0; input.lift = 0;
        input.pitch = 0; input.roll = 0; input.handbrake = true;
        input.dive = false; input.boost = false; input.climb = false; input.descend = false;
        input.fpvPitch = 0; input.fpvRoll = 0; input.fpvYaw = 0;
      }
      const H = this.active.cfg && Handlers[this.active.cfg.type];
      if (H && H.applyInput) {
        try { H.applyInput(this.active, input, v, dt); } catch (e) {}
      }
    },

    cleanupMissionExtras(rt) {
      if (!rt) return;
      const cleanups = rt.cleanups || [];
      for (let i = cleanups.length - 1; i >= 0; i--) {
        try { if (typeof cleanups[i] === 'function') cleanups[i](rt); } catch (e) {}
      }
      cleanups.length = 0;
      const N = CC.NPCSystem;
      const peds = rt.missionPeds || [];
      for (let i = peds.length - 1; i >= 0; i--) {
        const p = peds[i];
        if (!p) continue;
        p.disposed = true;
        if (N && Array.isArray(N.pedestrians)) {
          const pi = N.pedestrians.indexOf(p);
          if (pi >= 0) N.pedestrians.splice(pi, 1);
        }
        if (N && Array.isArray(N.soldiers)) {
          const si = N.soldiers.indexOf(p);
          if (si >= 0) N.soldiers.splice(si, 1);
        }
        if (typeof p.dispose === 'function') {
          try { p.dispose(); } catch (e) {}
        } else if (p.group) {
          disposeNode(p.group);
        }
      }
      peds.length = 0;
      const ais = rt.aiVehicles || [];
      for (let i = ais.length - 1; i >= 0; i--) {
        const a = ais[i];
        if (!a) continue;
        a.dead = true;
        const v = a.visual;
        if (v && v.modelAdapter && typeof v.modelAdapter.detach === 'function') {
          try { v.modelAdapter.detach(false); } catch (e) {}
          v.modelAdapter = null;
        }
        // VehicleFactory uses cached shared paint/headlight materials; detach
        // the temporary AI car without disposing those shared assets.
        if (a.group && a.group.parent) a.group.parent.remove(a.group);
      }
      ais.length = 0;
    },

    hasActive() { return !!(this.active && this.active.phase === 'active'); },

    missionTitle(id) {
      const m = this.missions.find(function (x) { return x && x.id === id; });
      return m ? m.title : id;
    },

    // Missions form a strict sequence: every job is locked until all jobs
    // before it in the mission list have been completed (passed). Explicit
    // `requires` entries are merged in as additional prerequisites.
    lockRequirement(cfg) {
      if (!cfg) return null;
      const reqs = [];
      const idx = this.missions.indexOf(cfg);
      if (idx > 0 && cfg.skipSequential !== true) {
        for (let i = 0; i < idx; i++) {
          const prev = this.missions[i];
          if (prev && prev.id) reqs.push(prev.id);
        }
      }
      if (cfg.requires) {
        const extra = Array.isArray(cfg.requires) ? cfg.requires : [cfg.requires];
        extra.forEach((id) => { if (reqs.indexOf(id) < 0) reqs.push(id); });
      }
      if (!reqs.length) return null;
      const missing = reqs.filter((id) => !this.completed[id]);
      if (!missing.length) return null;
      return {
        ids: missing,
        titles: missing.map((id) => this.missionTitle(id))
      };
    },

    isLocked(cfg) { return !!this.lockRequirement(cfg); },

    isFpvControlActive() {
      return !!(this.active && this.active.phase === 'active' && this.active.cfg.fpv);
    },

    ownsGamepadCameraAction() {
      if (!this.active || this.active.phase !== 'active') return false;
      return this.active.cfg.type === 'airport-drop' || !!this.active.cfg.fpv;
    },

    // Scenery culling follows the FPV drone while it is airborne so distant
    // target areas stay dressed in scenery and static batches.
    getViewPosition(v) {
      const rt = this.active;
      if (rt && rt.fpv && rt.fpv.controller) {
        const c = rt.fpv.controller;
        if (c.state !== 'returning' && c.state !== 'done') return c.pos;
      }
      return v && v.pos ? v.pos : null;
    },

    consumeSpaceEdge() {
      if (this._spacePressed) { this._spacePressed = false; return true; }
      return false;
    },

    handleKey(e) {
      if (!this.active || this.active.phase !== 'active') return false;
      const k = String(e.key || '').toLowerCase();
      const cfg = this.active.cfg;
      const H = Handlers[cfg.type];
      if (H && H.handleKey) {
        try {
          if (H.handleKey(this.active, k, e)) return true;
        } catch (err) {
          if (window.console && console.error) console.error('[MissionManager] handleKey failed for ' + cfg.id, err);
        }
      }
      if (k === '0' || k === 'j' || k === 'u') return true;
      if (k.length === 1 && k >= '1' && k <= '9') return true;
      if (cfg.fpv) {
        if (k === 'e' || k === 'c') return true;
        return false;
      }
      if (k === 'e' && this.shouldBlockExit()) return true;
      return false;
    },

    shouldBlockExit() {
      const rt = this.active;
      const G = CC.Game;
      if (!rt || rt.phase !== 'active' || !G) return false;
      if (rt.cfg.type === 'contraband') return false;
      if (rt.cfg.allowExit) return false;
      if (rt.cfg.fpv) return true;
      if (G.activeKey === 'pedestrian') return false;
      return true;
    },

    tryBoardVehicle() {
      const rt = this.active;
      const G = CC.Game;
      if (!rt || rt.phase !== 'active' || !G) return false;
      if (G.activeKey !== 'pedestrian') return false;
      const rec = rt.vehicle;
      if (!rec || !rec.obj || !rec.pose) return false;
      if (rt.cfg.type === 'contraband' && rt.buoy) { /* no-op */ }
      const ped = G.vehicles.pedestrian;
      if (!ped) return false;
      const range = rt.cfg.boardRange || 11;
      if (dist2D(ped.pos, rec.obj.pos) > range) return false;
      const pose = rec.obj.pos ? {
        x: rec.obj.pos.x, z: rec.obj.pos.z,
        h: rec.obj.heading != null ? rec.obj.heading : (rec.pose ? rec.pose.h : 0),
        s: 0
      } : rec.pose;
      const ok = G.selectVehicle(rec.key, pose, null, rec.appearance || undefined);
      if (ok && G.showMessage) {
        const labels = {
          truck: 'Mortar cart', boat: 'Speedboat', plane: 'Light aircraft',
          coupe: 'Courier car', c10: 'C10 pickup', muscleCar: 'Cartel cruiser'
        };
        G.showMessage((labels[rec.key] || 'Mission vehicle') + ' ready', 1.6);
      }
      return ok;
    },

    currentHint(v) {
      if (this.active && this.active.phase === 'active') return this.active.hint || '';
      const G = CC.Game;
      if (G && G.started && v && v.pos && this.harborMarker) {
        const d = dist2D(v.pos, HARBOR_MARKER);
        if (d < 32) return 'M / START / Y &nbsp;•&nbsp; OPEN MISSION MENU AT HARBOR GRILL';
      }
      return '';
    },

    /* ---------------------------------------------------------------- */
    /* HUD + minimap blips                                               */
    /* ---------------------------------------------------------------- */
    updateHud(rt, v) {
      if (!this.hud) return;
      const h = this.hud;
      const cfg = rt.cfg;
      if (!rt || rt.phase !== 'active') {
        h.root.classList.add('hidden');
        return;
      }
      h.root.classList.remove('hidden');
      const cache = this._hudCache || (this._hudCache = {});
      const set = (key, el, text) => {
        if (!el) return;
        if (cache[key] !== text) { cache[key] = text; el.textContent = text; }
      };
      set('title', h.title, cfg.title.toUpperCase());
      set('objective', h.objective, rt.objectiveText || cfg.objective);
      if (cfg.timeLimit) {
        h.timer.classList.remove('hidden');
        const txt = fmtTime(rt.remaining);
        set('timer', h.timer, txt);
        h.timer.classList.toggle('low', rt.remaining <= 10);
      } else {
        h.timer.classList.add('hidden');
      }
      if (rt.meter && rt.meter.label) {
        h.meter.classList.remove('hidden');
        set('meterLabel', h.meterLabel, rt.meter.label);
        h.meterFill.style.width = Math.round(clamp(rt.meter.value, 0, 1) * 100) + '%';
        h.meterFill.style.background = rt.meter.color || '#52c462';
      } else {
        h.meter.classList.add('hidden');
      }
      set('sub', h.sub, rt.sub || '');
      h.sub.classList.toggle('hidden', !rt.sub);

      // Directional HUD arrow to active objective.
      const nav = rt.nav;
      if (nav && v && v.pos) {
        h.arrowWrap.classList.remove('hidden');
        const dx = nav.x - v.pos.x, dz = nav.z - v.pos.z;
        const dist = Math.hypot(dx, dz);
        const rel = wrapAngle(Math.atan2(dx, dz) - (v.heading || 0));
        h.arrow.style.transform = 'rotate(' + (-rel) + 'rad)';
        const label = (nav.label ? nav.label + ' · ' : '') + Math.round(dist) + 'm';
        set('arrow', h.arrowText, label);
      } else {
        h.arrowWrap.classList.add('hidden');
      }
    },

    getBlips() {
      const rt = this.active;
      if (rt && rt.phase === 'active') return rt.blips || [];
      if (this.harborMarker && this.harborMarker.group && this.harborMarker.group.visible) {
        return [{ x: HARBOR_MARKER.x, z: HARBOR_MARKER.z, color: '#ffd500', size: 8.5 }];
      }
      return [];
    },

    // Hooked into game.js drawMapCanvas compact radar. squareBlip(x,z,size,color,pulse)
    drawMinimapBlips(g, proj, w, h, squareBlip, pulse) {
      const blips = this.getBlips();
      if (!blips || !blips.length || typeof squareBlip !== 'function') return;
      // Secondary blips first, primary objective on top.
      for (let i = blips.length - 1; i >= 0; i--) {
        const b = blips[i];
        if (!b || !isFinite(b.x) || !isFinite(b.z)) continue;
        squareBlip(b.x, b.z, b.size || 8.5, b.color || '#ffd500', b.primary === false ? 1 : pulse);
      }
      void g; void proj; void w; void h;
    }
  };

  /* ------------------------------------------------------------------ */
  /* Shared vehicle helpers                                             */
  /* ------------------------------------------------------------------ */
  function spawnMissionVehicle(rt, key, pose, opts) {
    opts = opts || {};
    const G = CC.Game;
    const scene = G.scene;
    const spec = CC.vehicleSpecs[key] || {};
    // If the player is currently in this stock key, step them out first so the
    // swap cannot leave activeKey pointing at the wrong object.
    if (!opts.keepActive && G.activeKey === key && G.vehicles.pedestrian) {
      const old = G.vehicles[key];
      if (old && old.pos) {
        G.selectVehicle('pedestrian', { x: old.pos.x, z: old.pos.z, h: old.heading || 0, s: 0 });
      }
    }
    const original = G.vehicles[key];
    if (original && original.setVisible) original.setVisible(false);
    let obj;
    if (key === 'plane' || spec.flying) obj = new CC.FlyingVehicle(key, scene);
    else obj = new CC.Vehicle(key, scene);
    const appearance = opts.color != null && obj.applyStolenAppearance ? { key: key, color: opts.color } : null;
    if (appearance) {
      try { obj.applyStolenAppearance(appearance); } catch (e) {}
    }
    obj.setVisible(false);
    G.vehicles[key] = obj;
    const rec = { key: key, obj: obj, original: original, pose: pose, appearance: appearance };
    rt.vehicle = rec;
    // Park the new vehicle at its mission start pose.
    if (pose) {
      if (obj.isAircraft && pose.altitude != null) obj.setPose(pose.x, pose.z, pose.h, 0, pose.altitude);
      else obj.setPose(pose.x, pose.z, pose.h, 0);
      obj.setVisible(true);
    }
    return rec;
  }

  function enterMissionVehicle(rt, pose) {
    const G = CC.Game;
    const rec = rt.vehicle;
    if (!rec) return false;
    const p = pose || rec.pose || { x: rec.obj.pos.x, z: rec.obj.pos.z, h: rec.obj.heading || 0, s: 0 };
    const ok = G.selectVehicle(rec.key, p, null, rec.appearance || undefined);
    if (ok) {
      rec.obj.setVisible(true);
      if (rec.obj.exploded) rec.obj.exploded = false;
    }
    return ok;
  }

  /* ------------------------------------------------------------------ */
  /* Park + Mansion mission shared helpers                               */
  /* ------------------------------------------------------------------ */
  const MANSION_SITE = { x: 562.90, z: -85.79, yaw: 1.35 };

  function mansionTransform() {
    const C = CC.CartelWhiteHouse;
    if (C && C.state && C.state.pos) {
      return { x: C.state.pos.x, z: C.state.pos.z, yaw: C.state.yaw || MANSION_SITE.yaw };
    }
    return MANSION_SITE;
  }
  function mansionPoint(lx, lz) {
    const m = mansionTransform();
    const cs = Math.cos(m.yaw), sn = Math.sin(m.yaw);
    return { x: m.x + lx * cs + lz * sn, z: m.z - lx * sn + lz * cs };
  }
  function mansionHeading(lx, lz, tx, tz) {
    const m = mansionTransform();
    return wrapAngle(m.yaw + Math.atan2((tx == null ? lx + 1 : tx) - lx, (tz == null ? lz : tz) - lz));
  }
  function mansionLocalOf(x, z) {
    const m = mansionTransform();
    const cs = Math.cos(m.yaw), sn = Math.sin(m.yaw);
    const dx = x - m.x, dz = z - m.z;
    return { x: dx * cs - dz * sn, z: dx * sn + dz * cs };
  }
  function gameSurface(x, z, mode) {
    if (CC.getSurfaceHeight) {
      try { return CC.getSurfaceHeight(x, z, { mode: mode || 'vehicle' }); } catch (e) {}
    }
    return CC.heightAt ? CC.heightAt(x, z) : 0;
  }
  function angleLerp(a, b, t) {
    let d = wrapAngle(b - a);
    return a + d * clamp(t, 0, 1);
  }
  function isNear(x, z, p, r) {
    return !!p && Math.hypot(x - p.x, z - p.z) < (r || 1);
  }
  function playerVehicle() {
    const G = CC.Game;
    return G && G.vehicles ? G.vehicles[G.activeKey] : null;
  }
  function missionMsg(text, sec) {
    if (CC.Game && CC.Game.showMessage) CC.Game.showMessage(text, sec || 2.6);
  }
  function missionSfx(name) {
    if (CC.Audio && typeof CC.Audio[name] === 'function') {
      try { CC.Audio[name](); } catch (e) {}
    }
  }

  // Damage helper for scripted mission gunfire. Mirrors policeFire's vehicle
  // crash path and the on-foot health pool without bypassing safe-house rules.
  function missionDamagePlayer(amount, opts) {
    const G = CC.Game;
    if (!G) return;
    const pv = G.vehicles[G.activeKey];
    if (!pv || pv.exploded) return;
    const dmg = Math.max(1, Number(amount) || 4);
    if (CC.GTA3UI && CC.GTA3UI.damage) CC.GTA3UI.damage(dmg);
    if (!pv.isPedestrian && pv.registerCrash) {
      try { pv.registerCrash(Math.min(22, 7 + dmg * (opts && opts.crashScale ? opts.crashScale : 1.4))); } catch (e) {}
    }
    if (!(opts && opts.noHitFlash) && G.bulletHit) { try { G.bulletHit(); } catch (e) {} }
  }

  function fireMissionTracer(ai, ped, ppos, opts) {
    if (!ppos) return;
    const o = opts || {};
    const N = CC.NPCSystem;
    const h = ai.heading || 0;
    const mx = ped.position.x + Math.sin(h) * 0.45;
    const my = ped.position.y + 1.35;
    const mz = ped.position.z + Math.cos(h) * 0.45;
    const tx = ppos.x + (Math.random() - 0.5) * (o.spread || 1.3);
    const ty = (ppos.y || 0) + 0.95 + (Math.random() - 0.5) * 0.5;
    const tz = ppos.z + (Math.random() - 0.5) * (o.spread || 1.3);
    if (N && N._makeTracer && N.effects) {
      try { N._makeTracer(mx, my, mz, tx, ty, tz, o.color || 0xffd08a, 0.09); } catch (e) {}
    }
    missionSfx('gunshot');
    if (CC.World && CC.World.particles) {
      try { CC.World.particles.spawn(mx, my, mz, 2, 0xffc27a, 0.35, { spread: 0.08, rise: 0.2, life: 0.2 }); } catch (e) {}
    }
    if (Math.random() < (ai.hitChance == null ? 0.12 : ai.hitChance)) {
      missionDamagePlayer(ai.damage == null ? 4 : ai.damage, o.damageOpts || null);
    }
  }

  function updateMissionEnemy(ai, ped, dt, player, world) {
    if (!ped || ped.disposed) return;
    dt = clamp(Number(dt) || 0, 0, 0.1);
    if (ped._crimeDown || ai.down) {
      if (!ai.down) {
        ai.down = true;
        ai.alive = false;
        if (typeof ai.opts.onDown === 'function') {
          try { ai.opts.onDown(ped, ai); } catch (e) {}
        }
      }
      ai.downTime = (ai.downTime || 0) + dt;
      if (ai.opts.keepBody !== true) {
        const baseY = ai.opts.fixedY != null ? ai.opts.fixedY : ai.y;
        if (ai.downTime > 0.04) {
          ped.group.rotation.z = Math.min(1.42, ai.downTime * 5.5);
          ped.group.position.set(ped.position.x, baseY - Math.min(0.45, ai.downTime * 1.8), ped.position.z);
        }
      }
      return;
    }
    const opts = ai.opts;
    const ppos = player && player.pos ? player.pos : null;
    if (typeof opts.custom === 'function') {
      try { opts.custom(ai, ped, dt, player, world); } catch (e) {}
      return;
    }
    const distToPlayer = ppos ? Math.hypot(ppos.x - ped.position.x, ppos.z - ped.position.z) : 999;
    let moved = false;
    if (typeof opts.follow === 'function') {
      try { opts.follow(ai, ped, dt, player, world); } catch (e) {}
    } else {
      const mode = opts.mode || 'static';
      if (mode === 'patrol' && opts.points && opts.points.length) {
        if (ai.wait > 0) {
          ai.wait -= dt;
        } else {
          const wp = opts.points[ai.wp % opts.points.length];
          const wx = Array.isArray(wp) ? wp[0] : wp.x;
          const wz = Array.isArray(wp) ? wp[1] : wp.z;
          const dx = wx - ai.x, dz = wz - ai.z;
          const d = Math.hypot(dx, dz) || 1;
          if (d < 0.55) {
            ai.wp = (ai.wp + 1) % opts.points.length;
            ai.wait = opts.pause == null ? 0.8 : opts.pause;
          } else {
            const step = Math.min(d, ai.speed * dt);
            ai.x += dx / d * step;
            ai.z += dz / d * step;
            ai.heading = angleLerp(ai.heading, Math.atan2(dx, dz), 1 - Math.exp(-7 * dt));
            moved = true;
          }
        }
      } else if (mode === 'chase' && ppos) {
        const dx = ppos.x - ai.x, dz = ppos.z - ai.z;
        const d = Math.hypot(dx, dz) || 1;
        const keep = opts.keepDistance == null ? 10 : opts.keepDistance;
        if (d > keep) {
          const step = Math.min(d - keep, ai.speed * dt);
          ai.x += dx / d * step;
          ai.z += dz / d * step;
          moved = true;
        }
        ai.heading = angleLerp(ai.heading, Math.atan2(dx, dz), 1 - Math.exp(-8 * dt));
      } else {
        if (ppos && distToPlayer < (opts.faceRange == null ? 64 : opts.faceRange)) {
          ai.heading = angleLerp(ai.heading, Math.atan2(ppos.x - ai.x, ppos.z - ai.z), 1 - Math.exp(-5 * dt));
        }
      }
      const prevX = ped.position.x, prevZ = ped.position.z;
      const targetY = opts.fixedY != null ? opts.fixedY :
        surfaceY(ai.x, ai.z, 'pedestrian') + (ped.footOffset || 0) + (opts.yOffset || 0);
      ped.position.set(ai.x, targetY, ai.z);
      if (moved && CC.resolveObstacleSlide) {
        try {
          CC.resolveObstacleSlide(ped.position, prevX, prevZ, 0.46, { allowWoods: false, padding: 0.12 });
          ai.x = ped.position.x; ai.z = ped.position.z;
          ped.position.y = opts.fixedY != null ? opts.fixedY :
            surfaceY(ai.x, ai.z, 'pedestrian') + (ped.footOffset || 0) + (opts.yOffset || 0);
        } catch (e) {}
      }
      ai.x = ped.position.x; ai.z = ped.position.z; ai.y = ped.position.y;
    }
    let canShoot = opts.shoot !== false && distToPlayer < ai.fireRange;
    if (canShoot && typeof opts.canShoot === 'function') {
      try { canShoot = !!opts.canShoot(ai, player); } catch (e) { canShoot = false; }
    }
    ai.fireCooldown = Math.max(0, ai.fireCooldown - dt);
    if (canShoot && ai.fireCooldown <= 0) {
      ai.fireCooldown = (opts.fireInterval == null ? 1.5 : opts.fireInterval) + Math.random() * 0.7;
      fireMissionTracer(ai, ped, ppos, opts);
    }
    ped.heading = ai.heading;
    if (opts.fixedY == null || typeof opts.follow === 'function') {
      // keep custom follow/fixed Y intact
    }
    // Ensure `ai.y` reflects custom follow changes.
    ai.y = ped.position.y;
    ped.group.position.copy(ped.position);
    ped.group.rotation.set(0, ai.heading, 0);
    if (moved) {
      ai.walkPhase = (ai.walkPhase || 0) + dt * 7.4;
      const sw = Math.sin(ai.walkPhase) * 0.36;
      if (ped.legL && ped.legL.rotation) ped.legL.rotation.x = sw;
      if (ped.legR && ped.legR.rotation) ped.legR.rotation.x = -sw;
      if (ped.armL && ped.armL.rotation) ped.armL.rotation.x = -sw * 0.6;
      if (ped.armR && ped.armR.rotation) ped.armR.rotation.x = sw * 0.6;
    }
  }

  function spawnMissionEnemy(rt, opts) {
    opts = opts || {};
    const scene = M.scene || (CC.Game && CC.Game.scene);
    if (!scene || !CC.Pedestrian) return null;
    const x = Number(opts.x) || 0, z = Number(opts.z) || 0;
    let ped;
    try {
      ped = new CC.Pedestrian(scene, x, z, opts.role || 'gang', {
        x: x, z: z, spread: 1, yaw: opts.heading || 0,
        modelRole: opts.modelRole || null
      });
    } catch (e) { return null; }
    if (!ped || !ped.group) return null;
    const N = CC.NPCSystem;
    if (N && Array.isArray(N.pedestrians) && N.pedestrians.indexOf(ped) < 0) N.pedestrians.push(ped);
    if (rt && Array.isArray(rt.missionPeds)) rt.missionPeds.push(ped);
    ped._missionEnemy = true;
    if (!opts.reportCrime) ped._crimeReported = true;
    ped._crimeHealth = opts.hp == null ? 2 : opts.hp;
    const baseY = opts.fixedY != null ? opts.fixedY :
      surfaceY(x, z, 'pedestrian') + (ped.footOffset || 0) + (opts.yOffset || 0);
    ped.position.set(x, baseY, z);
    ped.heading = opts.heading || 0;
    ped.group.position.copy(ped.position);
    ped.group.rotation.set(0, ped.heading, 0);
    const ai = {
      rt: rt, opts: opts, ped: ped,
      x: x, y: baseY, z: z, heading: opts.heading || 0,
      wp: 0, wait: opts.startWait || 0,
      fireCooldown: opts.fireCooldown == null ? 0.7 + Math.random() * 0.9 : opts.fireCooldown,
      fireRange: opts.fireRange == null ? 42 : opts.fireRange,
      hitChance: opts.hitChance == null ? 0.12 : opts.hitChance,
      damage: opts.damage == null ? 4 : opts.damage,
      speed: opts.speed == null ? 2.6 : opts.speed,
      alive: true, down: false, downTime: 0, walkPhase: 0
    };
    ped._missionAI = ai;
    ped.update = function (dt, player, world) {
      updateMissionEnemy(ai, ped, dt, player, world);
    };
    if (typeof opts.onSpawn === 'function') {
      try { opts.onSpawn(ped, ai); } catch (e) {}
    }
    return ped;
  }

  function spawnMissionProp(rt, group) {
    if (!group) return null;
    const scene = M.scene || (CC.Game && CC.Game.scene);
    if (scene) scene.add(group);
    if (group.traverse) {
      group.traverse(function (o) {
        o.userData = o.userData || {};
        o.userData.dynamic = true;
      });
    }
    if (rt && Array.isArray(rt.objects)) rt.objects.push(group);
    return group;
  }

  // Mission operatives can stand on rooftops or ride gantries whose solid
  // mansion/scenery hitboxes would otherwise swallow the bullet first. While
  // such a job is active, resolve hits against its mission peds first, then
  // fall through to the shared environment/weapon trace for everything else.
  function installMissionPedTrace(rt) {
    const W = CC.WeaponSystem;
    if (!W || typeof W._trace !== 'function' || !rt) return;
    const prev = W._trace;
    const wrapped = function (origin, dir, range, damage) {
      if (origin && dir) {
        let bestT = range, victim = null;
        const peds = rt.missionPeds || [];
        for (let i = 0; i < peds.length; i++) {
          const p = peds[i];
          if (!p || !p._missionEnemy || p._crimeDown || p._missionHidden || p.disposed || !p.position) continue;
          if (p.group && p.group.visible === false) continue;
          const cx = p.position.x - origin.x;
          const cy = p.position.y + 0.92 - origin.y;
          const cz = p.position.z - origin.z;
          const t = cx * dir.x + cy * dir.y + cz * dir.z;
          if (t <= 0.35 || t >= bestT) continue;
          const px = origin.x + dir.x * t, py = origin.y + dir.y * t, pz = origin.z + dir.z * t;
          const dx = p.position.x - px;
          const dy = p.position.y + 0.92 - py;
          const dz = p.position.z - pz;
          if (dx * dx + dy * dy + dz * dz < 0.74 * 0.74) {
            bestT = t; victim = p;
          }
        }
        if (victim) {
          const point = new THREE.Vector3(
            origin.x + dir.x * bestT,
            origin.y + dir.y * bestT,
            origin.z + dir.z * bestT
          );
          if (CC.CrimeSystem && CC.CrimeSystem.damagePedestrian) {
            CC.CrimeSystem.damagePedestrian(victim, damage, {
              silent: true, reason: 'Shoot cartel operative', delay: 12
            });
          }
          return point;
        }
      }
      return prev.apply(this, arguments);
    };
    W._trace = wrapped;
    if (Array.isArray(rt.cleanups)) {
      rt.cleanups.push(function () { if (W._trace === wrapped) W._trace = prev; });
    }
  }

  function missionNearestRoute(route, x, z) {
    if (!route || route.length < 2) return { d: 0, dist: Infinity };
    let bestD = 0, bestDist = Infinity, acc = 0;
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1], b = route[i];
      const sx = b.x - a.x, sz = b.z - a.z;
      const l2 = sx * sx + sz * sz || 1;
      const t = clamp(((x - a.x) * sx + (z - a.z) * sz) / l2, 0, 1);
      const px = a.x + sx * t, pz = a.z + sz * t;
      const dist = Math.hypot(x - px, z - pz);
      if (dist < bestDist) {
        bestDist = dist;
        bestD = acc + Math.sqrt(l2) * t;
      }
      acc += Math.sqrt(l2);
    }
    return { d: bestD, dist: bestDist };
  }
  function routeMetricsLocal(route) {
    let total = 0;
    for (let i = 1; i < route.length; i++) {
      total += Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z);
    }
    return total;
  }
  function vehicleCollisionHalf(car) {
    const c = car && ((car.visual && car.visual.collision) || (car.group && car.group.userData && car.group.userData.vehicleCollision));
    if (c) {
      return {
        hw: c.halfWidth != null ? c.halfWidth : (c.hw != null ? c.hw : 1.05),
        hl: c.halfLength != null ? c.halfLength : (c.hl != null ? c.hl : 2.35)
      };
    }
    const key = car && (car.key || car.kind) || '';
    if (key === 'bus') return { hw: 1.3, hl: 5.6 };
    if (key === 'truck' || key === 'limo') return { hw: 1.2, hl: 3.2 };
    return { hw: 1.05, hl: 2.4 };
  }
  function pointVsCar(px, pz, car, carX, carZ, carH, radius) {
    const h = carH || 0;
    const c = Math.cos(h), s = Math.sin(h);
    const dx = px - carX, dz = pz - carZ;
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const dim = vehicleCollisionHalf(car);
    const ex = Math.max(Math.abs(lx) - dim.hw, 0);
    const ez = Math.max(Math.abs(lz) - dim.hl, 0);
    return Math.hypot(ex, ez) < radius + 0.18;
  }
  function missionVehicleBlocked(rt, pose, radius, self) {
    if (!pose) return false;
    const r = radius == null ? 1.25 : radius;
    let hit = false;
    if (typeof CC.forEachNearbyObstacle === 'function') {
      // Height-aware colliders: underground tunnel walls (o.y near the
      // missile-floor elevation) must not fence off surface roads such as
      // Neon Island's Airbase Main Street.
      let surfaceY = null;
      CC.forEachNearbyObstacle(pose.x, pose.z, r + 4, function (o) {
        if (hit || !o || o.disabled) return;
        if (o.y != null) {
          if (surfaceY == null) surfaceY = gameSurface(pose.x, pose.z, 'vehicle');
          if (Math.abs(surfaceY - o.y) > 3) return;
        }
        if (o.box && o.hx > 0 && o.hz > 0) {
          const cx = clamp(pose.x, o.x - o.hx, o.x + o.hx);
          const cz = clamp(pose.z, o.z - o.hz, o.z + o.hz);
          if (Math.hypot(pose.x - cx, pose.z - cz) < r) hit = true;
        } else if (Math.hypot(pose.x - o.x, pose.z - o.z) < (o.r || 0.5) + r) {
          hit = true;
        }
      });
    }
    if (hit) return true;
    const G = CC.Game, N = CC.NPCSystem;
    const checkCar = function (car, x, z, h, keyHint) {
      if (hit || !car) return;
      if (car === self || car.disabled || car.stolen || car.dead) return;
      if (car.group && car.group.visible === false) return;
      if (!isFinite(x) || !isFinite(z)) return;
      const proxy = keyHint ? { key: keyHint } : car;
      if (pointVsCar(pose.x, pose.z, proxy, x, z, h, r)) hit = true;
    };
    // Parked/static stock cars.
    if (Array.isArray(CC.staticParkedCars)) {
      for (let i = 0; i < CC.staticParkedCars.length && !hit; i++) {
        const g = CC.staticParkedCars[i];
        if (!g || !g.parent) continue;
        checkCar({ group: g, visual: null, key: (g.userData && g.userData.vehicleCollision && g.userData.vehicleCollision.key) || 'car' },
          g.position.x, g.position.z, g.rotation.y);
      }
    }
    if (N) {
      if (Array.isArray(N.parkedCars)) {
        for (let i = 0; i < N.parkedCars.length && !hit; i++) {
          const a = N.parkedCars[i];
          if (!a || a.stolen || a.disabled) continue;
          checkCar(a, a.group && a.group.position.x, a.group && a.group.position.z, a.group && a.group.rotation.y, a.kind);
        }
      }
      const lists = [N.traffic, N.policeCars, N.gangCars, N.buses];
      for (let li = 0; li < lists.length && !hit; li++) {
        const list = lists[li];
        if (!Array.isArray(list)) continue;
        for (let i = 0; i < list.length && !hit; i++) {
          const a = list[i];
          if (!a || a.disabled) continue;
          const p = a.pos || (a.group && a.group.position) || a;
          const h = a.heading != null ? a.heading : (a.group ? a.group.rotation.y : 0);
          checkCar(a, p.x, p.z, h, a.key);
        }
      }
    }
    if (rt && Array.isArray(rt.aiVehicles)) {
      for (let i = 0; i < rt.aiVehicles.length && !hit; i++) {
        const a = rt.aiVehicles[i];
        if (!a || a === self || a.dead) continue;
        checkCar(a.visual || a, a.x, a.z, a.h);
      }
    }
    // Player's current ground vehicle.
    if (G && !hit) {
      const pv = G.vehicles[G.activeKey];
      if (pv && pv !== self && !pv.isPedestrian && !pv.isAircraft && !pv.isFpv &&
          !(pv.spec && (pv.spec.water || pv.submarine)) && !pv.exploded && pv.pos) {
        checkCar(pv, pv.pos.x, pv.pos.z, pv.heading || 0, pv.key);
      }
    }
    // Pedestrians / mission enemies / dogs / critters / animals.
    if (N && !hit) {
      const peds = N.pedestrians || [];
      for (let i = 0; i < peds.length; i++) {
        const p = peds[i];
        if (!p || p === self || p.disposed || p.inVehicle || p._crimeDown || !p.position) continue;
        if (p.group && p.group.visible === false) continue;
        if (Math.hypot(pose.x - p.position.x, pose.z - p.position.z) < r + 0.46) { hit = true; break; }
      }
      if (!hit) {
        const soldiers = N.soldiers || [];
        for (let i = 0; i < soldiers.length; i++) {
          const s = soldiers[i];
          if (!s || s === self || s.staged) continue;
          const sx = s.x != null ? s.x : (s.position && s.position.x);
          const sz = s.z != null ? s.z : (s.position && s.position.z);
          if (sx == null || sz == null) continue;
          if (s.group && s.group.visible === false) continue;
          if (Math.hypot(pose.x - sx, pose.z - sz) < r + 0.5) { hit = true; break; }
        }
      }
      if (!hit) {
        const smalls = [N.dogs, N.critters];
        for (let si = 0; si < smalls.length && !hit; si++) {
          const arr = smalls[si] || [];
          for (let i = 0; i < arr.length; i++) {
            const a = arr[i];
            if (!a || !a.position || (a.group && a.group.visible === false)) continue;
            if (Math.hypot(pose.x - a.position.x, pose.z - a.position.z) < r + 0.36) { hit = true; break; }
          }
        }
      }
    }
    if (!hit && CC.AnimalSystem && Array.isArray(CC.AnimalSystem.animals)) {
      for (let i = 0; i < CC.AnimalSystem.animals.length; i++) {
        const a = CC.AnimalSystem.animals[i];
        if (!a || !a.alive || !a.pos) continue;
        if (Math.hypot(pose.x - a.pos.x, pose.z - a.pos.z) < r + (a.colliderRadius || 0.42)) { hit = true; break; }
      }
    }
    return hit;
  }

  // Road-following AI vehicle pilot. Uses MissionSceneKit's road graph and
  // right-hand lane sampler, brakes/steers around static obstacles, parked
  // and moving cars, mission AI vehicles and NPCs instead of clipping them.
  function makeRoadPilot(rt, visual, anchors, opts) {
    opts = opts || {};
    const M = CC.MissionSceneKit;
    function buildRoute(a) {
      const pts = (a || []).map(function (p) { return Array.isArray(p) ? { x: p[0], z: p[1] } : { x: p.x, z: p.z }; });
      if (opts.rawPath || !M || !M.roadRoute) return pts;
      const r = M.roadRoute(pts);
      return (r && r.length >= 2) ? r : pts;
    }
    let route = buildRoute(anchors);
    const radius = opts.radius == null ? 1.3 : opts.radius;
    const pilot = {
      rt: rt, visual: visual, group: visual && visual.group || visual,
      route: route, d: 0, speed: opts.startSpeed || 0,
      blocked: false, blockedTime: 0, arrived: false,
      x: 0, z: 0, h: 0, lane: 'auto',
      replanTimer: 0, lastTx: null, lastTz: null
    };
    const driveOpts = function (lane) { return { lane: lane == null ? 'auto' : lane }; };
    function currentPose() {
      if (!route || route.length < 2) return null;
      return M.roadDrive(route, pilot.d, driveOpts(pilot.lane === 'auto' ? 'auto' : pilot.lane));
    }
    function placeVisual(pose) {
      if (!pose || !visual || !visual.group) return;
      const gy = gameSurface(pose.x, pose.z, 'vehicle');
      visual.group.position.set(pose.x, gy + (visual.groundOffset || 0), pose.z);
      visual.group.rotation.order = 'YXZ';
      visual.group.rotation.set(0, pose.h || 0, 0);
      pilot.x = pose.x; pilot.z = pose.z; pilot.h = pose.h || 0;
      if (M && M.animateVehicle) {
        try { M.animateVehicle(visual, (CC.Game && CC.Game.time) || 0, pilot.speed); } catch (e) {}
      }
    }
    const startPose = currentPose();
    if (startPose) placeVisual(startPose);
    pilot.resetRoute = function (nextAnchors, startAt) {
      route = buildRoute(nextAnchors);
      pilot.route = route;
      const total = routeMetricsLocal(route);
      if (startAt === 'nearest') {
        const near = missionNearestRoute(route, pilot.x, pilot.z);
        pilot.d = near.d;
      } else {
        pilot.d = clamp(Number(startAt) || 0, 0, total);
      }
      pilot.lane = 'auto';
      const pose = currentPose();
      if (pose) placeVisual(pose);
      return pose;
    };
    pilot.retarget = function (target, force) {
      if (!target) return;
      const moved = pilot.lastTx == null || Math.hypot(target.x - pilot.lastTx, target.z - pilot.lastTz) > (opts.replanMove || 26);
      if (!force && !moved && pilot.replanTimer > 0) return;
      const next = buildRoute([{ x: pilot.x, z: pilot.z }, { x: target.x, z: target.z }]);
      if (next && next.length >= 2) {
        route = next;
        pilot.route = route;
        const near = missionNearestRoute(route, pilot.x, pilot.z);
        pilot.d = near.d;
        pilot.lastTx = target.x; pilot.lastTz = target.z;
        pilot.replanTimer = opts.replanInterval == null ? 1.8 : opts.replanInterval;
        pilot.lane = 'auto';
      }
    };
    pilot.update = function (dt, target) {
      const step = clamp(Number(dt) || 0, 0, 0.08);
      if (!route || route.length < 2) return { x: pilot.x, z: pilot.z, h: pilot.h };
      const total = routeMetricsLocal(route);
      pilot.replanTimer = Math.max(0, pilot.replanTimer - step);
      if (opts.mode === 'pursue' && target) {
        const td = Math.hypot(target.x - pilot.x, target.z - pilot.z);
        if ((pilot.d >= total - 0.4 || pilot.replanTimer <= 0) && td > (opts.stopDistance || 4)) {
          pilot.retarget(target, false);
        }
      }
      const cur = currentPose();
      if (!cur) return { x: pilot.x, z: pilot.z, h: pilot.h };
      let targetSpeed = opts.speed == null ? 13 : opts.speed;
      if (opts.mode === 'pursue' && target) {
        const td = Math.hypot(target.x - pilot.x, target.z - pilot.z);
        if (td < (opts.stopDistance || 4.2)) targetSpeed = 0;
      }
      if (pilot.d >= total - 0.25 && !opts.closed) {
        if (opts.mode === 'pursue') targetSpeed = 0;
      }
      // Figure out lane options (relative offsets from the base travel lane).
      let baseLane = opts.lane == null ? 'auto' : opts.lane;
      let laneNum = null;
      if (!opts.rawPath && opts.lane == null) {
        const nr = CC.nearestRoad ? CC.nearestRoad(cur.cx != null ? cur.cx : cur.x, cur.cz != null ? cur.cz : cur.z) : null;
        const width = (nr && nr.width) || 10;
        laneNum = clamp(width * 0.22, 1.1, 2.5);
        baseLane = Math.round(laneNum * 100) / 100;
      } else if (typeof opts.lane === 'number') {
        laneNum = opts.lane;
      }
      const lookAhead = Math.max(1.35, pilot.speed * step + 1.1);
      let testD = pilot.d + lookAhead;
      if (opts.closed && total > 0) testD = testD % total;
      else testD = Math.min(total, testD);
      const offsets = opts.rawPath ? [0] : (opts.laneOffsets || [0, -1.9, 1.9, -3.1, 3.1]);
      let chosenPose = null, chosenLane = baseLane, currentClear = false;
      // First test the current lane.
      for (let i = 0; i < offsets.length; i++) {
        let laneTry;
        if (opts.rawPath) laneTry = false;
        else if (laneNum == null) laneTry = baseLane;
        else {
          const nr = CC.nearestRoad ? CC.nearestRoad(cur.cx != null ? cur.cx : cur.x, cur.cz != null ? cur.cz : cur.z) : null;
          const width = (nr && nr.width) || 10;
          const maxL = Math.max(laneNum + 0.5, width * 0.5 - 1.55);
          laneTry = clamp(laneNum + offsets[i], 0.35, maxL);
        }
        const candidate = M.roadDrive(route, testD, driveOpts(laneTry));
        if (!missionVehicleBlocked(rt, candidate, radius, visual)) {
          chosenPose = candidate;
          chosenLane = laneTry;
          if (i === 0) currentClear = true;
          break;
        }
      }
      if (!chosenPose) {
        pilot.blocked = true;
        pilot.blockedTime += step;
        pilot.speed = Math.max(0, pilot.speed - 24 * step);
        if (pilot.speed < 0.25) pilot.speed = 0;
      } else {
        pilot.blocked = false;
        pilot.blockedTime = 0;
        const accel = opts.accel == null ? 10 : opts.accel;
        if (pilot.speed < targetSpeed) pilot.speed = Math.min(targetSpeed, pilot.speed + accel * step);
        else pilot.speed = Math.max(targetSpeed, pilot.speed - 16 * step);
        const adv = pilot.speed * step;
        if (adv > 0) {
          pilot.d += adv;
          if (opts.closed && total > 0) pilot.d = pilot.d % total;
          else if (pilot.d > total) pilot.d = total;
        }
      }
      pilot.lane = chosenLane;
      const pose = M.roadDrive(route, pilot.d, driveOpts(pilot.lane));
      placeVisual(pose);
      if (opts.closed && total > 0 && pilot.d >= total - 0.01) pilot.d = 0;
      return pose;
    };
    pilot.currentPose = currentPose;
    pilot.place = placeVisual;
    return pilot;
  }

  function spawnMissionRoadVehicle(rt, opts) {
    opts = opts || {};
    const scene = M.scene || (CC.Game && CC.Game.scene);
    if (!scene) return null;
    const MS = CC.MissionSceneKit;
    let visual = null;
    if (MS && MS.vehicle) {
      visual = MS.vehicle(scene, opts.key || 'muscleCar', opts.color == null ? 0x1b2027 : opts.color, opts.name || 'MissionAIVehicle', opts.variant || null);
    }
    if (!visual && CC.VehicleFactory) {
      visual = CC.VehicleFactory.build(opts.key || 'muscleCar', opts.color == null ? 0x1b2027 : opts.color, opts.variant || null);
      if (visual) scene.add(visual.group);
    }
    if (!visual || !visual.group) return null;
    const wrapper = {
      visual: visual, group: visual.group, key: opts.key || 'muscleCar',
      x: 0, z: 0, h: 0, dead: false, alive: true,
      keyHint: opts.key || 'muscleCar'
    };
    const pilot = makeRoadPilot(rt, visual, opts.anchors || opts.route || [], opts);
    wrapper.pilot = pilot;
    if (opts.startPose) {
      pilot.x = opts.startPose.x; pilot.z = opts.startPose.z; pilot.h = opts.startPose.h || 0;
      visual.group.position.set(opts.startPose.x, gameSurface(opts.startPose.x, opts.startPose.z, 'vehicle') + (visual.groundOffset || 0), opts.startPose.z);
      visual.group.rotation.set(0, opts.startPose.h || 0, 0);
    } else if (pilot.currentPose()) {
      const pp = pilot.currentPose();
      pilot.x = pp.x; pilot.z = pp.z; pilot.h = pp.h;
    }
    wrapper.x = pilot.x; wrapper.z = pilot.z; wrapper.h = pilot.h;
    if (rt && Array.isArray(rt.aiVehicles)) rt.aiVehicles.push(wrapper);
    wrapper.update = function (dt, target) {
      if (wrapper.dead) return { x: wrapper.x, z: wrapper.z, h: wrapper.h };
      const pose = pilot.update(dt, target);
      wrapper.x = pilot.x; wrapper.z = pilot.z; wrapper.h = pilot.h;
      return pose;
    };
    return wrapper;
  }

  function spawnRoadPursuer(rt, opts) {
    opts = opts || {};
    const w = spawnMissionRoadVehicle(rt, Object.assign({}, opts, {
      key: opts.key || 'coupe', color: opts.color == null ? 0x1a1d22 : opts.color,
      name: opts.name || 'MissionPursuer', variant: opts.variant || null
    }));
    if (!w) return null;
    if (opts.spawn) {
      w.pilot.x = opts.spawn.x; w.pilot.z = opts.spawn.z; w.pilot.h = opts.spawn.h || 0;
      w.pilot.place({ x: opts.spawn.x, z: opts.spawn.z, h: opts.spawn.h || 0 });
      w.x = opts.spawn.x; w.z = opts.spawn.z; w.h = opts.spawn.h || 0;
    }
    return w;
  }

  function captureMansionGate(rt) {
    const C = CC.CartelWhiteHouse;
    const g = C && C.state && C.state.gate;
    if (!g) return null;
    const rec = {
      gate: g, destroyed: !!g.destroyed,
      visible: g.group ? g.group.visible !== false : true,
      open: g.open, target: g.target, authorized: !!g.authorized,
      groupX: g.group ? g.group.position.x : 0,
      boomZ: g.boomPivot ? g.boomPivot.rotation.z : 0,
      colliders: (g.colliders || []).map(function (o) { return !!o.disabled; })
    };
    if (rt && Array.isArray(rt.cleanups)) {
      rt.cleanups.push(function () {
        if (rec.destroyed) return;
        g.destroyed = false;
        if (g.group) {
          g.group.visible = rec.visible;
          g.group.position.x = rec.groupX;
        }
        g.open = rec.open; g.target = rec.target;
        g.authorized = rec.authorized;
        if (g.boomPivot) g.boomPivot.rotation.z = rec.boomZ;
        (g.colliders || []).forEach(function (o, i) { o.disabled = !!rec.colliders[i]; });
        if (C && C.state) { C.state.alert = 'PEACEFUL'; C.state.alertTimer = 0; C.state.gunfireHeat = 0; }
      });
    }
    return rec;
  }

  function disableMansionFenceGap(rt, lx, lz, radius) {
    const w = mansionPoint(lx, lz);
    const touched = [];
    const obs = (CC.World && CC.World.obstacles) || [];
    for (let i = 0; i < obs.length; i++) {
      const o = obs[i];
      if (!o || o.disabled) continue;
      if (String(o.type || '').indexOf('cartel_fence') < 0) continue;
      if (Math.hypot(o.x - w.x, o.z - w.z) <= (radius || 4.2)) {
        touched.push({ o: o, was: !!o.disabled });
        o.disabled = true;
      }
    }
    if (rt && Array.isArray(rt.cleanups)) {
      rt.cleanups.push(function () {
        for (let i = 0; i < touched.length; i++) touched[i].o.disabled = touched[i].was;
      });
    }
    return w;
  }

  /* ------------------------------------------------------------------ */
  /* Mission handlers                                                   */
  /* ------------------------------------------------------------------ */
  const Handlers = {};

  // 0. NWO Airbase: First Shipment -----------------------------------
  // Plays the intro briefing, then hands the player the first shipment:
  // board the Me-163 Komet on the far apron, fly to Deakon Seafood and press
  // SPACE / X inside the yellow cone to drop the crate. Pays $3,500 and
  // unlocks Harbor Grill Hot Dash.
  Handlers['nwo-intro'] = {
    setup(rt, cfg) {
      const G = CC.Game;
      const pose = cfg.startPed || { x: 42.9, z: -293.7, h: 0 };
      G.selectVehicle('pedestrian', { x: pose.x, z: pose.z, h: pose.h, s: 0 });
      rt.nwo = {
        phase: 'board', crate: null, dropMarker: null, dropRing: null,
        prevSpace: false, prevPadX: false, landDwell: 0,
        spawn: { x: 20, z: -344 }
      };
      const me163 = (CC.aircraftSpawns || []).find(function (s) {
        return s && s.key === 'plane' && s.assetModel === 'me163_komet';
      });
      if (me163) { rt.nwo.spawn.x = me163.x; rt.nwo.spawn.z = me163.z; }
      rt.objectiveText = 'Board the Me-163 Komet on the far apron and fly the first shipment to Deakon Seafood.';
      rt.hint = 'E / R3 • BOARD THE ME-163 KOMET';
      rt.sub = '';
      rt.nav = { x: rt.nwo.spawn.x, z: rt.nwo.spawn.z, label: 'ME-163 KOMET' };
      rt.blips = [{ x: rt.nwo.spawn.x, z: rt.nwo.spawn.z, color: '#58b4e8', size: 8 }];
      this.addDropMarker(rt, cfg);
    },

    addDropMarker(rt, cfg) {
      const dz = cfg.dropZone;
      if (!dz || !M.scene) return;
      const ground = groundOrWaterY(dz.x, dz.z);
      rt.nwo.dropMarker = M.createMarker({
        x: dz.x, z: dz.z, y: ground,
        coneRadius: 3.6, coneHeight: 7.2, ringInner: 5.6, ringOuter: 7.4,
        beamHeight: 72, opacity: 0.62, name: 'DeakonSeafoodDropCone'
      }, rt);
      // Ground ring shows the full release radius around the drop cone. Lift
      // it above the highest terrain sample so it never sinks into a slope.
      let ringY = ground;
      for (let i = 0; i < 20; i++) {
        const a = i / 20 * Math.PI * 2;
        ringY = Math.max(ringY, groundOrWaterY(dz.x + Math.cos(a) * dz.radius,
          dz.z + Math.sin(a) * dz.radius));
      }
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(Math.max(1, dz.radius - 2.4), dz.radius, 64),
        new THREE.MeshBasicMaterial({
          color: 0xffd500, transparent: true, opacity: 0.34,
          side: THREE.DoubleSide, depthWrite: false
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(dz.x, ringY + 0.3, dz.z);
      ring.renderOrder = 2;
      M.scene.add(ring);
      rt.objects.push(ring);
      rt.nwo.dropRing = ring;
    },

    clearDropMarker(rt) {
      const nwo = rt.nwo;
      if (!nwo) return;
      if (nwo.dropMarker) { M.removeRtMarker(rt, nwo.dropMarker); nwo.dropMarker = null; }
      if (nwo.dropRing) {
        disposeNode(nwo.dropRing);
        const i = rt.objects.indexOf(nwo.dropRing);
        if (i >= 0) rt.objects.splice(i, 1);
        nwo.dropRing = null;
      }
    },

    releaseShipment(rt, plane, dz) {
      const nwo = rt.nwo;
      this.clearDropMarker(rt);
      // Aim for the open parking stall nearest the release point so the crate
      // lands in the Deakon Seafood lot instead of on a roof or parked car.
      const spots = CC.Details && CC.Details.beaconLotParkSpots;
      let tx = clamp(plane.pos.x, dz.x - dz.radius * 0.42, dz.x + dz.radius * 0.42);
      let tz = clamp(plane.pos.z, dz.z - dz.radius * 0.42, dz.z + dz.radius * 0.42);
      if (spots && spots.length) {
        let best = spots[0], bestD = Infinity;
        for (let i = 0; i < spots.length; i++) {
          const s = spots[i];
          const d = distPts(plane.pos.x, plane.pos.z, s.x, s.z);
          if (d < bestD) { bestD = d; best = s; }
        }
        tx = best.x;
        tz = best.z;
      }
      const group = new THREE.Group();
      const crate = createCrateMesh();
      crate.scale.setScalar(1.35);
      group.add(crate);
      const chute = createParachuteMesh();
      group.add(chute);
      group.position.set(plane.pos.x, Math.max(plane.pos.y - 1.6,
        groundOrWaterY(plane.pos.x, plane.pos.z) + 2.2), plane.pos.z);
      M.scene.add(group);
      rt.objects.push(group);
      nwo.crate = {
        group: group, chute: chute,
        x: group.position.x, y: group.position.y, z: group.position.z,
        tx: tx, tz: tz, vy: 2.8, landed: false
      };
      nwo.phase = 'delivering';
      nwo.landDwell = 0;
      rt.objectiveText = 'First shipment released — stand by for touchdown at Deakon Seafood.';
      rt.sub = 'SHIPMENT INBOUND TO DEAKON SEAFOOD';
      rt.hint = 'PARACHUTE DEPLOYED';
      if (CC.Game && CC.Game.showMessage) {
        CC.Game.showMessage('First shipment released — watch it land at Deakon Seafood!', 2.8);
      }
    },

    updateShipment(rt, dt) {
      const nwo = rt.nwo;
      const cr = nwo && nwo.crate;
      if (!cr) return;
      const G = CC.Game;
      if (!cr.landed) {
        const dx = cr.tx - cr.x, dz = cr.tz - cr.z;
        const dist = Math.hypot(dx, dz) || 1;
        const drift = Math.min(dist, 9 * dt);
        cr.x += dx / dist * drift;
        cr.z += dz / dist * drift;
        cr.y -= cr.vy * dt;
        cr.vy = Math.min(16, cr.vy + 1.8 * dt);
        const ground = groundOrWaterY(cr.x, cr.z) + 0.08;
        if (cr.y <= ground) {
          cr.y = ground;
          cr.landed = true;
          cr.chute.visible = false;
          if (CC.World && CC.World.particles) {
            CC.World.particles.spawn(cr.x, ground, cr.z, 18, 0xe8d4a2, 1.1);
          }
          if (G && G.showMessage) G.showMessage('First shipment delivered to Deakon Seafood!', 2.6);
        }
        cr.group.position.set(cr.x, cr.y, cr.z);
        cr.group.rotation.y += dt * 0.4;
        cr.group.rotation.z = Math.sin(((G && G.time) || 0) * 2.2) * 0.06;
        return;
      }
      nwo.landDwell += dt;
      if (nwo.landDwell >= 0.45) {
        M.complete(rt.cfg.payout, 'DEAKON SEAFOOD SHIPMENT DELIVERED');
      }
    },

    update(rt, dt, v) {
      const cfg = rt.cfg;
      const nwo = rt.nwo;
      const G = CC.Game;
      if (!nwo || nwo.phase === 'briefing') return;
      const dz = cfg.dropZone;
      if (!dz) return;

      if (nwo.phase === 'delivering') {
        const cr = nwo.crate;
        rt.nav = { x: cr ? cr.tx : dz.x, z: cr ? cr.tz : dz.z, label: 'DEAKON SEAFOOD' };
        rt.blips = [{ x: dz.x, z: dz.z, color: '#ffd500', size: 9.5 }];
        rt.objectiveText = 'First shipment released — stand by for touchdown at Deakon Seafood.';
        rt.sub = 'SHIPMENT INBOUND TO DEAKON SEAFOOD';
        rt.hint = cr && !cr.landed
          ? 'PARACHUTE DEPLOYED · ' + Math.round(Math.max(0, cr.y - groundOrWaterY(cr.x, cr.z))) + 'm TO TOUCHDOWN'
          : 'SHIPMENT LANDING';
        this.updateShipment(rt, dt);
        return;
      }

      const plane = G.vehicles.plane;
      const inPlane = G.activeKey === 'plane' && !!plane;
      if (!inPlane) {
        nwo.phase = 'board';
        nwo.prevSpace = !!(G.keys && (G.keys[' '] || G.keys['space']));
        nwo.prevPadX = false;
        M.consumeSpaceEdge();
        const sp = nwo.spawn;
        const d = distPts(v && v.pos ? v.pos.x : sp.x, v && v.pos ? v.pos.z : sp.z, sp.x, sp.z);
        rt.objectiveText = 'Board the Me-163 Komet on the far apron and fly the first shipment to Deakon Seafood.';
        rt.nav = { x: sp.x, z: sp.z, label: 'ME-163 KOMET' };
        rt.blips = [{ x: sp.x, z: sp.z, color: '#58b4e8', size: 8 }];
        rt.sub = '';
        rt.hint = d < 14 ? 'E / R3 • BOARD THE ME-163 KOMET'
          : 'GET TO THE ME-163 KOMET ON THE FAR APRON · ' + Math.round(d) + 'm';
        return;
      }
      if (nwo.phase === 'board') {
        nwo.phase = 'enroute';
        nwo.prevSpace = !!(G.keys && (G.keys[' '] || G.keys['space']));
        nwo.prevPadX = false;
        if (G.showMessage) {
          G.showMessage('First shipment loaded — fly the Me-163 to Deakon Seafood and drop it in the yellow cone!', 3.4);
        }
      }

      const dd = dist2D(plane.pos, dz);
      const pad = rawPads()[0] || null;
      const spaceNow = !!(G.keys && (G.keys[' '] || G.keys['space']));
      const padX = padBtn(pad, 2);
      const spaceEdge = M.consumeSpaceEdge();
      const pressed = (spaceNow && !nwo.prevSpace) || spaceEdge || (padX && !nwo.prevPadX);
      nwo.prevSpace = spaceNow;
      nwo.prevPadX = padX;

      rt.nav = { x: dz.x, z: dz.z, label: 'DEAKON SEAFOOD DROP ZONE' };
      rt.blips = [{ x: dz.x, z: dz.z, color: '#ffd500', size: 9.5 }];
      rt.objectiveText = 'Fly the Me-163 to Deakon Seafood and press SPACE / X inside the yellow drop cone to release the first shipment.';
      if (dd <= dz.radius) {
        rt.sub = 'OVER DEAKON SEAFOOD — PRESS SPACE / X TO RELEASE THE SHIPMENT';
        rt.hint = 'PRESS SPACE / X TO DROP THE FIRST SHIPMENT';
        if (pressed) {
          this.releaseShipment(rt, plane, dz);
        }
      } else {
        rt.sub = 'DEAKON SEAFOOD DROP ZONE · ' + Math.round(dd) + 'm';
        rt.hint = 'FLY TO THE YELLOW BEACON AT DEAKON SEAFOOD · ' + Math.round(dd) + 'm';
        if (pressed && G.showMessage) G.showMessage('Not over the Deakon Seafood drop zone yet', 1.5);
      }
    },

    cleanup(rt) {
      if (CC.CutsceneManager && CC.CutsceneManager.isPlaying && CC.CutsceneManager.isPlaying()) {
        CC.CutsceneManager.stop();
      }
      if (rt && rt.nwo) {
        rt.nwo.crate = null;
        rt.nwo.dropMarker = null;
        rt.nwo.dropRing = null;
      }
    }
  };

  // 1. Harbor Grill Hot Dash -----------------------------------------
  Handlers['hot-dash'] = {
    setup(rt, cfg) {
      const rec = spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      enterMissionVehicle(rt, cfg.vehiclePose);
      rt.pickupDone = false;
      rt.dropIndex = 0;
      rt.pickupMarker = M.createMarker({
        x: cfg.pickup.x, z: cfg.pickup.z, yMode: 'ground',
        ringOuter: 2.2, beamHeight: 18, name: 'HotDashPickupCone'
      }, rt);
      rt.dropMarkers = [];
      rt.objectiveText = 'Pick up the hot seafood order at Harbor Grill.';
      rt.hint = 'DRIVE INTO THE YELLOW ORDER CONE AT HARBOR GRILL';
      rt.nav = { x: cfg.pickup.x, z: cfg.pickup.z, label: 'HARBOR GRILL' };
      rt.blips = [{ x: cfg.pickup.x, z: cfg.pickup.z, color: '#ffd500', size: 9 }];
      void rec;
    },
    spawnDropMarker(rt) {
      const cfg = rt.cfg;
      const drop = cfg.drops[rt.dropIndex];
      if (!drop) return;
      rt.currentDropMarker = M.createMarker({
        x: drop.x, z: drop.z, yMode: 'ground', ringOuter: 2.4, beamHeight: 19, name: 'HotDashDropCone'
      }, rt);
    },
    update(rt, dt, v) {
      const cfg = rt.cfg;
      const rec = rt.vehicle;
      const car = rec && rec.obj;
      if (!car) return;
      const inCar = CC.Game.activeKey === rec.key && v === car;
      if (!rt.pickupDone) {
        const d = dist2D(car.pos, cfg.pickup);
        rt.objectiveText = 'Pick up the hot seafood order at Harbor Grill.';
        rt.nav = { x: cfg.pickup.x, z: cfg.pickup.z, label: 'HARBOR GRILL' };
        rt.blips = [{ x: cfg.pickup.x, z: cfg.pickup.z, color: '#ffd500', size: 9 }];
        rt.hint = inCar ? 'PULL INTO THE ORDER CONE AT HARBOR GRILL · ' + Math.round(d) + 'm' : 'E / R3 • GET IN THE DELIVERY CAR';
        if (inCar && d < cfg.pickup.radius) {
          rt.pickupDone = true;
          M.removeRtMarker(rt, rt.pickupMarker);
          rt.pickupMarker = null;
          rt.dropIndex = 0;
          this.spawnDropMarker(rt);
          if (CC.Game.showMessage) CC.Game.showMessage('Hot order picked up — hit 3 trailer-park drop cones!', 2.8);
        }
        return;
      }
      const drop = cfg.drops[rt.dropIndex];
      if (!drop) return;
      const dd = dist2D(car.pos, drop);
      const spd = Math.abs(car.speed || 0);
      rt.nav = { x: drop.x, z: drop.z, label: 'DROP ' + (rt.dropIndex + 1) + '/3' };
      rt.blips = [{ x: drop.x, z: drop.z, color: '#ffd500', size: 9.5 }];
      rt.objectiveText = 'Deliver the hot order to trailer-park cone ' + (rt.dropIndex + 1) + ' of 3.';
      if (!inCar) {
        rt.sub = '';
        rt.hint = 'E / R3 • GET BACK IN THE DELIVERY CAR';
        return;
      }
      if (dd < cfg.dropRadius) {
        if (spd > cfg.maxDropSpeed) {
          rt.sub = 'TOO FAST — SLOW DOWN TO HIT THE CONE';
          rt.hint = 'SLOW DOWN IN THE YELLOW CONE';
        } else {
          rt.sub = '';
          rt.dropIndex++;
          if (rt.currentDropMarker) { M.removeRtMarker(rt, rt.currentDropMarker); rt.currentDropMarker = null; }
          if (rt.dropIndex >= cfg.drops.length) {
            M.complete(cfg.payout, '3/3 TRAILER PARK DROPS');
            return;
          }
          this.spawnDropMarker(rt);
          if (CC.Game.showMessage) CC.Game.showMessage('Drop ' + rt.dropIndex + '/3 — next trailer-park cone marked', 2.4);
        }
      } else {
        rt.sub = '';
        rt.hint = 'FOLLOW THE YELLOW CONE · DROP ' + (rt.dropIndex + 1) + '/3 · ' + Math.round(dd) + 'm';
      }
    }
  };

  // 2. Refinery Tanker Run -------------------------------------------
  Handlers['tanker'] = {
    setup(rt, cfg) {
      const G = CC.Game;
      const rec = spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor });
      // Place the player on foot beside the tanker.
      let ped = cfg.pedPose ? findClearSpot(cfg.pedPose.x, cfg.pedPose.z, 1.2, false) : findClearSpot(cfg.vehiclePose.x + 2.5, cfg.vehiclePose.z - 3.5, 1.2, false);
      G.selectVehicle('pedestrian', { x: ped.x, z: ped.z, h: cfg.pedPose ? cfg.pedPose.h : cfg.vehiclePose.h, s: 0 });
      const car = rec.obj;
      rt.tanker = { integrity: 100, crashCooldown: 0, dockDwell: 0 };
      // Wrap registerCrash to notice every collision on the mission tanker.
      const origCrash = car.registerCrash;
      car.registerCrash = function (impact) {
        origCrash.call(car, impact);
        tankerCrash(rt, impact);
      };
      rec.unbindCrash = function () {
        if (car.registerCrash) car.registerCrash = origCrash;
      };
      rt.dockMarker = M.createMarker({
        x: cfg.dock.x, z: cfg.dock.z, yMode: 'ground', ringOuter: 2.4, beamHeight: 20, name: 'MarinaFuelDockCone'
      }, rt);
      rt.meter = { label: 'TANK INTEGRITY: 100%', value: 1, color: '#52c462' };
      rt.objectiveText = 'Board the fuel tanker, then haul the volatile fuel to the Harbor Marina fuel dock.';
      rt.hint = 'E / R3 • BOARD THE FUEL TANKER';
      rt.nav = { x: car.pos.x, z: car.pos.z, label: 'FUEL TANKER' };
      rt.blips = [
        { x: cfg.dock.x, z: cfg.dock.z, color: '#ffd500', size: 9 },
        { x: car.pos.x, z: car.pos.z, color: '#58b4e8', size: 7, primary: false }
      ];
      rt.waitingBoard = true;
    },
    update(rt, dt, v) {
      const cfg = rt.cfg;
      const rec = rt.vehicle;
      const car = rec && rec.obj;
      const tk = rt.tanker;
      if (!car || !tk) return;
      tk.crashCooldown = Math.max(0, tk.crashCooldown - dt);
      const pct = Math.max(0, Math.round(tk.integrity));
      rt.meter = {
        label: 'TANK INTEGRITY: ' + pct + '%', value: pct / 100,
        color: pct > 55 ? '#52c462' : (pct > 25 ? '#ffb347' : '#ff4b3e')
      };
      if (car.exploded) {
        M.fail('TANK DESTROYED', 'The tanker exploded.');
        return;
      }
      const inTruck = CC.Game.activeKey === rec.key && v === car;
      if (!inTruck) {
        rt.objectiveText = 'Board the fuel tanker beside you, then haul the fuel to the Harbor Marina fuel dock.';
        rt.hint = 'E / R3 • BOARD THE FUEL TANKER';
        rt.nav = { x: car.pos.x, z: car.pos.z, label: 'FUEL TANKER' };
        rt.blips = [
          { x: cfg.dock.x, z: cfg.dock.z, color: '#ffd500', size: 9 },
          { x: car.pos.x, z: car.pos.z, color: '#58b4e8', size: 7, primary: false }
        ];
        rt.sub = '';
        return;
      }
      const d = dist2D(car.pos, cfg.dock);
      const spd = Math.abs(car.speed || 0);
      rt.objectiveText = 'Haul the volatile fuel to the Harbor Marina fuel dock.';
      rt.nav = { x: cfg.dock.x, z: cfg.dock.z, label: 'MARINA FUEL DOCK' };
      rt.blips = [{ x: cfg.dock.x, z: cfg.dock.z, color: '#ffd500', size: 9.5 }];
      rt.sub = 'TANK INTEGRITY ' + pct + '% · EACH COLLISION -15%';
      if (d < cfg.dock.radius) {
        if (spd < 11) {
          tk.dockDwell += dt;
          rt.hint = 'STOP IN THE MARINA FUEL DOCK CONE';
          if (tk.dockDwell >= 0.55) {
            const payout = Math.round(cfg.payout * tk.integrity / 100);
            M.complete(payout, 'TANK INTEGRITY ' + pct + '%');
            return;
          }
        } else {
          tk.dockDwell = 0;
          rt.hint = 'SLOW DOWN IN THE FUEL DOCK CONE';
        }
      } else {
        tk.dockDwell = 0;
        rt.hint = 'FOLLOW THE YELLOW CONE TO HARBOR MARINA FUEL DOCK · ' + Math.round(d) + 'm';
      }
    }
  };

  function tankerCrash(rt, impact) {
    if (!M.active || M.active !== rt || rt.phase !== 'active') return;
    const tk = rt.tanker;
    if (!tk || tk.crashCooldown > 0 || tk.integrity <= 0) return;
    tk.crashCooldown = 0.5;
    tk.integrity = Math.max(0, tk.integrity - 15);
    if (CC.Game && CC.Game.showMessage) CC.Game.showMessage('TANK INTEGRITY -15% — ' + tk.integrity + '% remaining', 2.2);
    if (tk.integrity <= 0) {
      const car = rt.vehicle && rt.vehicle.obj;
      if (car) {
        const p = car.pos;
        M.spawnBoom(p.x, p.y + 1.2, p.z, 14, 'truck');
        M.spawnBoom(p.x + 3, p.y + 1.8, p.z - 2, 9, 'truck');
        M.spawnBoom(p.x - 3, p.y + 1.4, p.z + 2.5, 9, 'truck');
        if (CC.Audio && CC.Audio.explosion) { try { CC.Audio.explosion(); } catch (e) {} }
        car.setVisible(false);
        car.exploded = true;
      }
      M.fail('TANK DESTROYED', 'Tank integrity hit 0% — the tanker exploded.');
    }
    void impact;
  }

  // 3. Trailer Park Contraband Run -----------------------------------
  Handlers['contraband'] = {
    setup(rt, cfg) {
      const G = CC.Game;
      // Moored boat prop beside the marina pier.
      const moored = createSmallBoatMesh(0xe9e4d4);
      moored.position.set(cfg.mooredBoat.x, waterY(cfg.mooredBoat.x, cfg.mooredBoat.z), cfg.mooredBoat.z);
      moored.rotation.y = cfg.mooredBoat.h;
      M.scene.add(moored);
      rt.objects.push(moored);
      // Getaway car parked at the dock.
      const rec = spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor });
      const pedSpot = findClearSpot(cfg.startPed.x, cfg.startPed.z, 0.9, false);
      // Marina ramp is a surface patch over water; do not reject it in findClearSpot.
      G.selectVehicle('pedestrian', { x: cfg.startPed.x, z: cfg.startPed.z, h: cfg.startPed.h, s: 0 });
      void pedSpot; void rec;
      rt.hasPackage = false;
      rt.hiddenTimer = 0;
      rt.pickupMarker = M.createMarker({
        x: cfg.pickup.x, z: cfg.pickup.z, yMode: 'ground', ringOuter: 2.0, beamHeight: 17, name: 'ContrabandPickupCone'
      }, rt);
      rt.objectiveText = 'Pick up the contraband package from the moored boat at Harbor Marina.';
      rt.hint = 'WALK TO THE YELLOW CONE AT THE MOORED BOAT';
      rt.nav = { x: cfg.pickup.x, z: cfg.pickup.z, label: 'MOORED BOAT' };
      rt.blips = [
        { x: cfg.pickup.x, z: cfg.pickup.z, color: '#ffd500', size: 9 },
        { x: cfg.vehiclePose.x, z: cfg.vehiclePose.z, color: '#58b4e8', size: 7, primary: false }
      ];
    },
    update(rt, dt, v) {
      const cfg = rt.cfg;
      const G = CC.Game;
      const N = CC.NPCSystem;
      const car = rt.vehicle && rt.vehicle.obj;
      if (!v || !v.pos) return;
      const wanted = N ? (N.wantedStars || 0) : 0;
      if (!rt.hasPackage) {
        const dp = dist2D(v.pos, cfg.pickup);
        rt.objectiveText = 'Pick up the contraband package from the moored boat at Harbor Marina.';
        rt.nav = { x: cfg.pickup.x, z: cfg.pickup.z, label: 'MOORED BOAT' };
        rt.blips = [
          { x: cfg.pickup.x, z: cfg.pickup.z, color: '#ffd500', size: 9 },
          car ? { x: car.pos.x, z: car.pos.z, color: '#58b4e8', size: 7, primary: false } : null
        ].filter(Boolean);
        rt.hint = v.isPedestrian ? 'WALK TO THE YELLOW CONE AT THE MOORED BOAT · ' + Math.round(dp) + 'm' : 'GRAB THE PACKAGE FROM THE MOORED BOAT';
        if (dp < cfg.pickup.radius) {
          rt.hasPackage = true;
          M.removeRtMarker(rt, rt.pickupMarker);
          rt.pickupMarker = null;
          rt.appliedWanted = true;
          if (N && N.setWantedStars) N.setWantedStars(2);
          if (N && N.clearWanted) { /* no-op: ensure stars remain */ }
          if (CC.Game.showMessage) CC.Game.showMessage('Package secured — 2★ WANTED! Lose the cops or hide the stash.', 4.0);
          rt.stashMarker = M.createMarker({
            x: cfg.stash.x, z: cfg.stash.z, yMode: 'ground', ringOuter: 2.3, beamHeight: 16, name: 'ContrabandStashCone'
          }, rt);
          rt.objectiveText = 'Lose the police and stash the package behind the trailer in the trailer park.';
        }
        return;
      }
      const stash = cfg.stash;
      const ds = dist2D(v.pos, stash);
      const inCar = car && G.activeKey === rt.vehicle.key && v === car;
      const atStash = ds < stash.radius;
      const seen = atStash ? contrabandSeenByPolice(v.pos) : false;
      if (wanted > 0 && atStash) {
        if (!seen) rt.hiddenTimer += dt;
        else rt.hiddenTimer = Math.max(0, rt.hiddenTimer - dt * 1.5);
        if (rt.hiddenTimer >= stash.hiddenSeconds) {
          M.complete(cfg.payout, 'STAYED OUT OF SIGHT AT THE STASH');
          return;
        }
      } else {
        rt.hiddenTimer = Math.max(0, rt.hiddenTimer - dt * 1.25);
      }
      if (atStash && wanted <= 0) {
        M.complete(cfg.payout, 'LOST THE COPS AND STASHED THE PACKAGE');
        return;
      }
      rt.nav = { x: stash.x, z: stash.z, label: 'HIDDEN STASH' };
      const blips = [{ x: stash.x, z: stash.z, color: '#ffd500', size: 9.5 }];
      if (!inCar && car && dist2D(v.pos, car.pos) > 3) {
        blips.push({ x: car.pos.x, z: car.pos.z, color: '#58b4e8', size: 7, primary: false });
      }
      rt.blips = blips;
      if (atStash) {
        const tick = Math.min(stash.hiddenSeconds, rt.hiddenTimer).toFixed(1);
        rt.objectiveText = 'Stay out of sight at the hidden stash for 10 seconds, or lose your wanted level.';
        rt.sub = seen
          ? 'SPOTTED! BREAK LINE OF SIGHT AT THE STASH'
          : 'HIDING BEHIND THE TRAILER — ' + tick + 's / 10s' + (wanted ? ' · ' + '★'.repeat(Math.min(6, wanted)) + ' WANTED' : '');
        rt.hint = seen ? 'GET OUT OF SIGHT OF THE POLICE' : 'STAY HIDDEN BEHIND THE TRAILER';
      } else {
        rt.sub = wanted > 0 ? 'WANTED ' + '★'.repeat(Math.min(6, wanted)) + ' — LOSE THE COPS OR STAY HIDDEN 10s AT THE STASH' : 'WANTED CLEARED — REACH THE HIDDEN STASH';
        if (inCar) {
          rt.hint = 'DRIVE TO THE HIDDEN STASH BEHIND THE TRAILER · ' + Math.round(ds) + 'm';
        } else if (car && dist2D(v.pos, car.pos) < (cfg.boardRange || 12)) {
          rt.hint = 'E / R3 • ENTER GETAWAY CAR';
        } else if (car) {
          rt.hint = 'REACH THE YELLOW STASH CONE OR GET TO THE GETAWAY CAR · ' + Math.round(ds) + 'm';
        } else {
          rt.hint = 'REACH THE YELLOW STASH CONE · ' + Math.round(ds) + 'm';
        }
      }
      rt.objectiveText = atStash
        ? 'Stay out of sight at the hidden stash for 10 seconds (or lose your wanted level).'
        : 'Lose the police and stash the package behind the trailer in the trailer park.';
      if (rt.hasPackage && v.spec && v.spec.submarine) {
        const deep = (v.subDepth || 0) >= 1.0;
        rt.sub = deep ? 'SUBMERGED SMUGGLING — POLICE CANNOT TRACK THE PACKAGE'
          : 'SHADOW FLEET — DIVE TO EVADE POLICE';
        if (!atStash) {
          rt.hint = deep ? 'SMUGGLE THE PACKAGE OFFSHORE · SURFACE AT THE STASH'
            : 'DIVE TO EVADE POLICE · THEN DELIVER THE PACKAGE TO THE STASH';
        }
      }
    }
  };

  function pointSegDist2D(px, pz, ax, az, bx, bz) {
    const vx = bx - ax, vz = bz - az;
    const l2 = vx * vx + vz * vz;
    if (l2 < 1e-6) return Math.hypot(px - ax, pz - az);
    const t = clamp(((px - ax) * vx + (pz - az) * vz) / l2, 0, 1);
    return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
  }

  // True when a trailer/building blocks the straight line between two points.
  function lineBlockedByStructures(ax, az, bx, bz) {
    const W = CC.World || {};
    const obstacles = W.obstacles || [];
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (!o || (o.r || 0) < 1.8) continue;
      const t = o.type || '';
      if (!(t === 'home' || t === 'building' || t === 'landmark' || /warehouse|hangar|terminal|refinery|tower/i.test(t))) continue;
      if (pointSegDist2D(o.x, o.z, ax, az, bx, bz) < o.r * 0.92) return true;
    }
    const blds = W.imageBuildings || [];
    for (let i = 0; i < blds.length; i++) {
      const b = blds[i];
      if (!b) continue;
      const w = b.w || 8, l = b.l || 8;
      const rot = b.rot || 0;
      const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
      const hx = (c * w + s * l) * 0.5, hz = (s * w + c * l) * 0.5;
      const minX = b.x - hx, maxX = b.x + hx, minZ = b.z - hz, maxZ = b.z + hz;
      if (Math.max(ax, bx) < minX || Math.min(ax, bx) > maxX ||
          Math.max(az, bz) < minZ || Math.min(az, bz) > maxZ) continue;
      // Sample the 2D line against the conservative building footprint.
      for (let k = 1; k < 8; k++) {
        const t = k / 8;
        const x = lerp(ax, bx, t), z = lerp(az, bz, t);
        if (x > minX && x < maxX && z > minZ && z < maxZ) return true;
      }
    }
    return false;
  }

  function contrabandSeenByPolice(pos) {
    const N = CC.NPCSystem;
    if (!N) return false;
    if (N.arrest && N.arrest.active) return true;
    const ped = N.pedestrians || [];
    for (let i = 0; i < ped.length; i++) {
      const p = ped[i];
      if (!p || p.role !== 'cop' || p.inVehicle || !p.position) continue;
      const d = distPts(pos.x, pos.z, p.position.x, p.position.z);
      if (d > 42) continue;
      if (d < 4.5 || !lineBlockedByStructures(p.position.x, p.position.z, pos.x, pos.z)) return true;
    }
    // The stash sits behind a trailer, out of view of cruisers on the road.
    // A cruiser only spots the player if it actually pulls up to the stash.
    const cars = N.policeCars || [];
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (!c || c.disabled || !c.pos) continue;
      const d = distPts(pos.x, pos.z, c.pos.x, c.pos.z);
      if (d < 6.5) return true;
    }
    return false;
  }

  // 4. The Drawbridge Getaway ----------------------------------------
  Handlers['drawbridge'] = {
    setup(rt, cfg) {
      const G = CC.Game;
      const N = CC.NPCSystem;
      const rec = spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      enterMissionVehicle(rt, cfg.vehiclePose);
      rt.appliedWanted = true;
      if (N && N.setWantedStars) N.setWantedStars(3);
      // Locate the bascule span nearest the South Cross bridge.
      let span = null;
      if (CC.Drawbridges && CC.Drawbridges.spans) {
        let best = 999;
        (CC.Drawbridges.bascule || CC.Drawbridges.spans).forEach((s) => {
          if (!s || !s.bascule) return;
          const cx = s.centerX != null ? s.centerX : (s.ax + s.bx) * 0.5;
          const cz = s.centerZ != null ? s.centerZ : (s.az + s.bz) * 0.5;
          const d = Math.hypot(cx - 100, cz - 179);
          if (d < best) { best = d; span = s; }
        });
      }
      if (span) {
        span.basculeState = 'CLOSED'; span.basculeAmount = 0; span.basculeGate = 0;
        span.basculeTimer = 0; span.basculeWarn = 0; span.basculeMarineGreen = false; span.basculeClearDelay = 0;
      }
      rt.drawbridge = {
        span: span, crossed: false, shipSpawned: false, ship: null,
        trappedPolice: [], safeDwell: 0, passNoted: false
      };
      rt.trappedPolice = rt.drawbridge.trappedPolice;
      // Put two patrol cruisers behind the player so there is a visible chase.
      if (N && N.policeCars) {
        const cops = N.policeCars.filter((p) => p && !p.disabled).slice(0, 2);
        rt.drawbridge.cops = cops;
        cops.forEach((p, i) => {
          // Start well behind the player on the commercial strip (east of the
          // bridge) with chaseDelay=0 so they stay in chase mode instead of
          // snapping back to their old patrol road.
          const x = 325 + i * 15, z = 191 + i * 0.6;
          p.pos.set(x, CC.heightAt(x, z) + (p.groundOffset || 0.1), z);
          p.heading = -Math.PI / 2;
          if (p.group) { p.group.position.copy(p.pos); p.group.rotation.order = 'YXZ'; p.group.rotation.y = p.heading; }
          p.mode = 'chase'; p.chase = true; p.chaseDelay = 0; p.speed = 20;
        });
      }
      rt.safeMarker = M.createMarker({
        x: cfg.safeHouse.x, z: cfg.safeHouse.z, yMode: 'ground', ringOuter: 2.4, beamHeight: 22, name: 'DrawbridgeSafeHouseCone'
      }, rt);
      rt.objectiveText = 'Race west across the bascule drawbridge toward the coastal highway.';
      rt.hint = 'FLOOR IT — CROSS THE BASCULE DRAWBRIDGE WESTBOUND';
      rt.nav = { x: cfg.safeHouse.x, z: cfg.safeHouse.z, label: 'SAFE HOUSE' };
      rt.blips = [
        { x: cfg.safeHouse.x, z: cfg.safeHouse.z, color: '#ffd500', size: 9.5 },
        { x: 100, z: 179, color: '#ff9a3d', size: 7, primary: false }
      ];
      void rec;
    },
    spawnShip(rt) {
      const cfg = rt.cfg;
      const db = rt.drawbridge;
      if (!db || db.shipSpawned) return;
      const route = cfg.shipRoute.map((p) => ({ x: p[0], z: p[1] }));
      const group = createFreighterMesh();
      const vessel = createRouteVessel(M.scene, 'ship', group, route, cfg.shipSpeed, { hideAtEnd: true });
      db.ship = vessel;
      db.shipSpawned = true;
      if (CC.NPCSystem && CC.NPCSystem.watercraft) CC.NPCSystem.watercraft.push(vessel);
      rt.vessels.push(vessel);
    },
    update(rt, dt, v) {
      const cfg = rt.cfg;
      const G = CC.Game;
      const N = CC.NPCSystem;
      const db = rt.drawbridge;
      const rec = rt.vehicle;
      const car = rec && rec.obj;
      if (!db || !car) return;
      const span = db.span;
      // Keep the bascule closed until the player has crossed; ambient ships
      // must not steal the scripted bridge beat.
      if (!db.crossed && span) {
        span.basculeState = 'CLOSED';
        span.basculeAmount = 0; span.basculeGate = 0; span.basculeTimer = 0;
        span.basculeWarn = 0; span.basculeMarineGreen = false; span.basculeClearDelay = 0;
      }
      const inCar = G.activeKey === rec.key && v === car;
      const carX = car.pos.x;
      if (!db.crossed && inCar && carX < cfg.triggerX) {
        db.crossed = true;
        this.spawnShip(rt);
        if (G.showMessage) G.showMessage('Ship passing! Gates lowering — bridge span raising behind you!', 3.6);
      }
      // Clamp pursuing police to the east side once the gates drop / span lifts.
      if (db.crossed && span && (span.basculeState !== 'CLOSED' || (span.basculeGate || 0) > 0.25)) {
        (N && N.policeCars || []).forEach((p) => {
          if (!p || p.disabled || !p.pos) return;
          if (p.pos.x > 148 && p.pos.x < 390 && Math.abs(p.pos.z - 184) < 90) {
            if (p.pos.x < 160) p.pos.x = 160;
            p.speed = 0;
            if (p.group) p.group.position.x = p.pos.x;
            p.chase = true;
            p.chaseDelay = 0;
            if (db.trappedPolice.indexOf(p) < 0) {
              db.trappedPolice.push(p);
            }
          }
        });
      }
      const d = dist2D(car.pos, cfg.safeHouse);
      const safeSpeed = Math.abs(car.speed || 0);
      rt.nav = { x: cfg.safeHouse.x, z: cfg.safeHouse.z, label: 'SAFE HOUSE' };
      rt.blips = [
        { x: cfg.safeHouse.x, z: cfg.safeHouse.z, color: '#ffd500', size: 9.5 },
        { x: 100, z: 179, color: '#ff9a3d', size: 7, primary: false }
      ];
      rt.objectiveText = db.crossed
        ? 'The bridge is rising behind you — reach the safe house cone.'
        : 'Race west across the bascule drawbridge toward the coastal highway.';
      if (!db.crossed) {
        rt.sub = '3★ WANTED · CROSS THE DRAWBRIDGE WESTBOUND';
        rt.hint = inCar ? 'CROSS THE BASCULE DRAWBRIDGE! · ' + Math.round(dist2D(car.pos, { x: 100, z: 179 })) + 'm' : 'E / R3 • GET BACK IN THE MUSCLE CAR';
      } else {
        const raising = span && span.basculeState !== 'CLOSED';
        if (raising) rt.sub = 'SPAN RAISING — PURSUING POLICE TRAPPED BEHIND YOU';
        else if (d > 30) rt.sub = 'DRAWBRIDGE CROSSED — HEAD FOR THE SAFE HOUSE';
        if (d < cfg.safeHouse.radius) {
          if (safeSpeed > 15) {
            rt.hint = 'SLOW DOWN IN THE SAFE HOUSE CONE';
            db.safeDwell = 0;
          } else {
            db.safeDwell += dt;
            rt.hint = 'PARK IN THE SAFE HOUSE CONE';
            if (db.safeDwell >= 0.3) {
              M.complete(cfg.payout, 'CLEAN GETAWAY');
              return;
            }
          }
        } else {
          db.safeDwell = 0;
          rt.hint = 'RACE TO THE SAFE HOUSE CONE · ' + Math.round(d) + 'm';
        }
      }
    }
  };

  // Route-following NPC watercraft helper (ship for the drawbridge beat).
  function createRouteVessel(scene, kind, group, route, speed, opts) {
    opts = opts || {};
    const cum = [0];
    for (let i = 1; i < route.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z));
    }
    scene.add(group);
    const vessel = {
      kind: kind, group: group, pos: { x: route[0].x, z: route[0].z }, heading: 0,
      speed: speed || 6, disabled: false, stolen: false, _s: 0, _t: Math.random() * 4,
      halfLen: 13, halfBeam: 3.8, _route: route, _cum: cum, _speed: speed || 6,
      _hideAtEnd: opts.hideAtEnd !== false,
      update(dt) {
        if (this.disabled) return;
        const step = clamp(Number(dt) || 0, 0, 0.05);
        this._s += this._speed * step;
        this._t += step;
        const total = this._cum[this._cum.length - 1];
        if (this._s >= total) {
          this._s = total;
          if (this._hideAtEnd) { this.disabled = true; this.group.visible = false; return; }
        }
        const s = clamp(this._s, 0, total);
        let i = 0;
        while (i < this._cum.length - 2 && this._cum[i + 1] < s) i++;
        const seg = Math.max(0.001, this._cum[i + 1] - this._cum[i]);
        const t = clamp((s - this._cum[i]) / seg, 0, 1);
        const a = this._route[i], b = this._route[i + 1];
        const x = lerp(a.x, b.x, t), z = lerp(a.z, b.z, t);
        this.heading = Math.atan2(b.x - a.x, b.z - a.z);
        this.pos.x = x; this.pos.z = z;
        this.group.position.set(x, waterY(x, z) + 0.02 + Math.sin(this._t * 1.6) * 0.08, z);
        this.group.rotation.z = Math.sin(this._t * 1.1) * 0.025;
        this.group.rotation.x = Math.sin(this._t * 1.4 + 1) * 0.018;
        this.group.rotation.y = this.heading;
      }
    };
    vessel.update(0);
    return vessel;
  }

  // 5. Marina Buoy Channel Run ---------------------------------------
  Handlers['buoy-run'] = {
    setup(rt, cfg) {
      const G = CC.Game;
      const rec = spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor });
      G.selectVehicle('pedestrian', { x: cfg.startPed.x, z: cfg.startPed.z, h: cfg.startPed.h, s: 0 });
      rt.hasCrate = false;
      rt.buoys = [];
      rt.returnDwell = 0;
      // Pair of red/green channel buoys along the route.
      const route = cfg.route.map((p) => ({ x: p[0], z: p[1] }));
      const cum = [0];
      for (let i = 1; i < route.length; i++) cum.push(cum[i - 1] + Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z));
      const total = cum[cum.length - 1];
      const spacing = 38;
      let pair = 0;
      for (let s = 24; s < total - 14; s += spacing) {
        let i = 0;
        while (i < cum.length - 2 && cum[i + 1] < s) i++;
        const seg = Math.max(0.001, cum[i + 1] - cum[i]);
        const t = clamp((s - cum[i]) / seg, 0, 1);
        const a = route[i], b = route[i + 1];
        const x = lerp(a.x, b.x, t), z = lerp(a.z, b.z, t);
        const dx = (b.x - a.x) / seg, dz = (b.z - a.z) / seg;
        const nx = -dz, nz = dx;
        [-1, 1].forEach((side) => {
          const bx = x + nx * side * 9.5, bz = z + nz * side * 9.5;
          const color = (side < 0) === (pair % 2 === 0) ? 'red' : 'green';
          const mesh = createBuoyMesh(color, 1.0, true);
          mesh.position.set(bx, waterY(bx, bz), bz);
          M.scene.add(mesh);
          rt.objects.push(mesh);
          rt.buoys.push({ mesh: mesh, x: bx, z: bz, phase: Math.random() * 6 });
        });
        pair++;
      }
      // Offshore drop buoy + floating crate.
      const dropGroup = new THREE.Group();
      const buoy = createBuoyMesh('red', 2.1, true);
      dropGroup.add(buoy);
      const crate = createCrateMesh();
      crate.scale.setScalar(1.5);
      crate.position.set(4.8, 0.05, 2.2);
      dropGroup.add(crate);
      dropGroup.position.set(cfg.drop.x, waterY(cfg.drop.x, cfg.drop.z), cfg.drop.z);
      M.scene.add(dropGroup);
      rt.objects.push(dropGroup);
      rt.dropGroup = dropGroup;
      rt.crateMesh = crate;
      rt.dropMarker = M.createMarker({
        x: cfg.drop.x, z: cfg.drop.z, y: waterY(cfg.drop.x, cfg.drop.z),
        ringInner: 2.6, ringOuter: 3.7, coneRadius: 2.2, coneHeight: 5.2, beamHeight: 24, name: 'BuoyDropCone'
      }, rt);
      rt.slipMarker = null;
      rt.objectiveText = 'Board the speedboat at the marina dock, then follow the red & green buoys to the offshore drop buoy.';
      rt.hint = 'E / R3 • BOARD THE SPEEDBOAT';
      rt.nav = { x: cfg.drop.x, z: cfg.drop.z, label: 'OFFSHORE DROP BUOY' };
      rt.blips = [
        { x: cfg.drop.x, z: cfg.drop.z, color: '#ffd500', size: 9.5 },
        { x: rec.obj.pos.x, z: rec.obj.pos.z, color: '#58b4e8', size: 7, primary: false }
      ];
      void rec;
    },
    update(rt, dt, v) {
      const cfg = rt.cfg;
      const G = CC.Game;
      const rec = rt.vehicle;
      const boat = rec && rec.obj;
      if (!boat) return;
      const t = (G && G.time) || 0;
      // Bob all mission buoys and the drop buoy / floating crate.
      (rt.buoys || []).forEach((b) => {
        b.mesh.position.y = waterY(b.x, b.z) + Math.sin(t * 2.1 + b.phase) * 0.13;
        b.mesh.rotation.z = Math.sin(t * 1.7 + b.phase) * 0.05;
      });
      if (rt.dropGroup) {
        rt.dropGroup.position.y = waterY(cfg.drop.x, cfg.drop.z) + Math.sin(t * 1.8) * 0.14;
        rt.dropGroup.rotation.z = Math.sin(t * 1.3) * 0.04;
      }
      const inBoat = G.activeKey === rec.key && v === boat;
      if (!rt.hasCrate) {
        if (!inBoat) {
          const db = dist2D(v.pos, boat.pos);
          rt.nav = { x: boat.pos.x, z: boat.pos.z, label: 'SPEEDBOAT' };
          rt.blips = [
            { x: boat.pos.x, z: boat.pos.z, color: '#ffd500', size: 8.5 },
            { x: cfg.drop.x, z: cfg.drop.z, color: '#ff9a3d', size: 7, primary: false }
          ];
          rt.objectiveText = 'Board the speedboat at the marina dock, then follow the red & green buoys to the offshore drop buoy.';
          rt.hint = db < (cfg.boardRange || 13) + 2 ? 'E / R3 • BOARD THE SPEEDBOAT' : 'GET TO THE SPEEDBOAT AT THE MARINA DOCK';
          rt.sub = '';
          return;
        }
        rt.nav = { x: cfg.drop.x, z: cfg.drop.z, label: 'OFFSHORE DROP BUOY' };
        rt.blips = [{ x: cfg.drop.x, z: cfg.drop.z, color: '#ffd500', size: 9.5 }];
        rt.objectiveText = 'Follow the red-and-green buoy channel out to the offshore drop buoy and collect the floating crate.';
        const d = dist2D(boat.pos, cfg.drop);
        rt.sub = 'FOLLOW THE RED & GREEN CHANNEL BUOYS';
        rt.hint = 'FOLLOW THE BUOYS TO THE OFFSHORE DROP BUOY · ' + Math.round(d) + 'm';
        if (d < cfg.drop.radius) {
          rt.hasCrate = true;
          if (rt.crateMesh) rt.crateMesh.visible = false;
          M.removeRtMarker(rt, rt.dropMarker);
          rt.dropMarker = null;
          rt.slipMarker = M.createMarker({
            x: cfg.slip.x, z: cfg.slip.z, y: waterY(cfg.slip.x, cfg.slip.z),
            ringInner: 2.6, ringOuter: 3.7, coneRadius: 2.1, coneHeight: 5.0, beamHeight: 24, name: 'MarinaSlipCone'
          }, rt);
          if (G.showMessage) G.showMessage('Floating crate collected — race back to the Marina slip!', 3.2);
          rt.objectiveText = 'Return the floating crate to the Marina slip.';
        }
        return;
      }
      const ds = dist2D(boat.pos, cfg.slip);
      const spd = Math.abs(boat.speed || 0);
      rt.nav = { x: cfg.slip.x, z: cfg.slip.z, label: 'MARINA SLIP' };
      rt.blips = [{ x: cfg.slip.x, z: cfg.slip.z, color: '#ffd500', size: 9.5 }];
      rt.objectiveText = 'Return the floating crate to the Marina slip.';
      if (!inBoat) {
        rt.hint = dist2D(v.pos, boat.pos) < (cfg.boardRange || 13) ? 'E / R3 • BOARD THE SPEEDBOAT' : 'GET BACK TO THE SPEEDBOAT';
        rt.sub = 'CRATE ON BOARD — RETURN TO THE MARINA SLIP';
        return;
      }
      rt.sub = 'CRATE ON BOARD — RETURN TO THE MARINA SLIP';
      if (ds < cfg.slip.radius) {
        if (spd < 11) {
          rt.returnDwell += dt;
          rt.hint = 'STOP IN THE MARINA SLIP CONE';
          if (rt.returnDwell >= 0.4) {
            M.complete(cfg.payout, 'CRATE DELIVERED TO MARINA');
            return;
          }
        } else {
          rt.returnDwell = 0;
          rt.hint = 'SLOW DOWN IN THE MARINA SLIP CONE';
        }
      } else {
        rt.returnDwell = 0;
        rt.hint = 'RETURN TO THE MARINA SLIP · ' + Math.round(ds) + 'm';
      }
    }
  };

  // 6. Airport Bush Pilot Drop ---------------------------------------
  Handlers['airport-drop'] = {
    setup(rt, cfg) {
      const G = CC.Game;
      const rec = spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, {});
      G.selectVehicle('pedestrian', { x: cfg.startPed.x, z: cfg.startPed.z, h: cfg.startPed.h, s: 0 });
      rt.airport = {
        cpIndex: 0, phase: 'board', dropped: false, landDwell: 0,
        prevSpace: !!(G.keys && G.keys[' ']), prevPadX: false, planeCrashed: null,
        cpMarkers: [], crate: null
      };
      const ap = rt.airport;
      const plane = rec.obj;
      // Wrap the plane update to detect crash/ditch/building impacts.
      const origUpdate = plane.update.bind(plane);
      plane.update = function (dt, input, world, time) {
        const beforeY = plane.pos.y, beforeVy = plane.vy, beforeSpeed = plane.speed || 0;
        const res = origUpdate(dt, input, world, time);
        if (rt.phase === 'active' && !ap.planeCrashed) {
          const th = CC.heightAt ? CC.heightAt(plane.pos.x, plane.pos.z) : 0;
          const surf = CC.getSurfaceHeight ? CC.getSurfaceHeight(plane.pos.x, plane.pos.z, { mode: 'vehicle' }) : th;
          const floor = surf + (plane.spec.minAltitude || 2.4);
          const sea = (CC.C && Number(CC.C.SEA_LEVEL)) || 0;
          const overWater = CC.coast && CC.coast.isWater && CC.coast.isWater(plane.pos.x, plane.pos.z) &&
            !(CC.coast.onBridge && CC.coast.onBridge(plane.pos.x, plane.pos.z, 1));
          const rw = cfg.runway;
          const onRunway = plane.pos.x > rw.minX - 2 && plane.pos.x < rw.maxX + 2 && plane.pos.z > rw.minZ - 2 && plane.pos.z < rw.maxZ + 2;
          if (overWater && plane.pos.y <= sea + (plane.spec.minAltitude || 2.4) + 0.35) {
            ap.planeCrashed = 'DITCHED IN THE WATER';
          } else if (plane.pos.y <= floor + 0.03 && beforeVy < -10.5) {
            ap.planeCrashed = 'CRASHED ON LANDING';
          } else if (plane.pos.y <= floor + 0.03 && beforeSpeed > 22 && !onRunway) {
            ap.planeCrashed = 'COLLIDED WITH TERRAIN';
          }
          if (!ap.planeCrashed) {
            // Large structure impact check against aircraft position.
            const buildings = (CC.World && CC.World.imageBuildings) || [];
            for (let i = 0; i < buildings.length; i++) {
              const b = buildings[i];
              if (!b) continue;
              const w = b.w || 8, l = b.l || 8, rot = b.rot || 0;
              const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
              const hx = (c * w + s * l) * 0.5, hz = (s * w + c * l) * 0.5;
              if (Math.abs(plane.pos.x - b.x) > hx + 3 || Math.abs(plane.pos.z - b.z) > hz + 3) continue;
              const gy = CC.heightAt ? CC.heightAt(b.x, b.z) : 0;
              if (plane.pos.y < gy + (b.h || 8) + 2 && plane.pos.y > gy - 2) {
                ap.planeCrashed = 'COLLIDED WITH A BUILDING';
                break;
              }
            }
          }
        }
        return res;
      };
      rec.unbindUpdate = function () { plane.update = origUpdate; };
      rt.airport.cpMarkers = [];
      this.addCheckpointMarker(rt, 0);
      rt.objectiveText = 'Board the light aircraft at the airport tarmac.';
      rt.hint = 'E / R3 • BOARD THE LIGHT AIRCRAFT';
      rt.nav = { x: plane.pos.x, z: plane.pos.z, label: 'LIGHT AIRCRAFT' };
      rt.blips = [
        { x: plane.pos.x, z: plane.pos.z, color: '#58b4e8', size: 8 },
        { x: cfg.checkpoints[0].x, z: cfg.checkpoints[0].z, color: '#ffd500', size: 7, primary: false }
      ];
    },
    addCheckpointMarker(rt, index) {
      const cp = rt.cfg.checkpoints[index];
      if (!cp) return;
      const marker = M.createMarker({
        x: cp.x, z: cp.z, yMode: 'ground', y: groundOrWaterY(cp.x, cp.z),
        coneRadius: 3.2, coneHeight: 6.0, ringInner: 4.6, ringOuter: 6.2, beamHeight: 34, name: 'BushPilotCheckpoint'
      }, rt);
      rt.airport.cpMarkers[index] = marker;
    },
    removeCheckpointMarker(rt, index) {
      const m = rt.airport.cpMarkers[index];
      if (m) { M.removeRtMarker(rt, m); rt.airport.cpMarkers[index] = null; }
    },
    addDropMarker(rt) {
      const dz = rt.cfg.dropZone;
      const marker = M.createMarker({
        x: dz.x, z: dz.z, yMode: 'ground', y: groundOrWaterY(dz.x, dz.z),
        coneRadius: 4.0, coneHeight: 8.0, ringInner: 6.2, ringOuter: 8.2, beamHeight: 42, name: 'BushPilotDropZone'
      }, rt);
      rt.airport.dropMarker = marker;
      // Ground ring marking the drop radius.
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(dz.radius - 1.0, dz.radius, 48),
        new THREE.MeshBasicMaterial({ color: 0xffd500, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(dz.x, groundOrWaterY(dz.x, dz.z) + 0.22, dz.z);
      ring.renderOrder = 2;
      M.scene.add(ring);
      rt.objects.push(ring);
      rt.airport.dropRing = ring;
    },
    addLandingMarker(rt) {
      const rw = rt.cfg.runway;
      const marker = M.createMarker({
        x: rw.centerX, z: rw.centerZ, yMode: 'ground',
        coneRadius: 4.5, coneHeight: 8.0, ringInner: 7.0, ringOuter: 9.0, beamHeight: 36, name: 'BushPilotLandingCone'
      }, rt);
      rt.airport.landingMarker = marker;
    },
    dropCrate(rt, plane) {
      const ap = rt.airport;
      ap.dropped = true;
      const dz = rt.cfg.dropZone;
      const tx = clamp(plane.pos.x, dz.x - dz.radius * 0.55, dz.x + dz.radius * 0.55);
      const tz = clamp(plane.pos.z, dz.z - dz.radius * 0.55, dz.z + dz.radius * 0.55);
      const group = new THREE.Group();
      const crate = createCrateMesh();
      crate.scale.setScalar(1.3);
      group.add(crate);
      const chute = createParachuteMesh();
      group.add(chute);
      group.position.set(plane.pos.x, plane.pos.y - 1.6, plane.pos.z);
      M.scene.add(group);
      rt.objects.push(group);
      ap.crate = {
        group: group, chute: chute, x: plane.pos.x, y: plane.pos.y - 1.6, z: plane.pos.z,
        tx: tx, tz: tz, vy: 3.2, landed: false,
        landY: groundOrWaterY(tx, tz) + 0.65
      };
    },
    updateCrate(rt, dt) {
      const ap = rt.airport;
      const cr = ap && ap.crate;
      if (!cr || cr.landed) return;
      const dx = cr.tx - cr.x, dz = cr.tz - cr.z;
      const dist = Math.hypot(dx, dz) || 1;
      const drift = Math.min(dist, 8 * dt);
      cr.x += dx / dist * drift;
      cr.z += dz / dist * drift;
      cr.y -= cr.vy * dt;
      cr.vy = Math.min(16, cr.vy + 1.8 * dt);
      const ground = groundOrWaterY(cr.x, cr.z) + 0.65;
      if (cr.y <= ground) {
        cr.y = ground;
        cr.landed = true;
        cr.chute.visible = false;
        if (CC.World && CC.World.particles) {
          CC.World.particles.spawn(cr.x, ground, cr.z, 18, 0xe8d4a2, 1.1);
        }
        if (CC.Game && CC.Game.showMessage) CC.Game.showMessage('Supply crate landed on the beach!', 2.4);
      }
      cr.group.position.set(cr.x, cr.y, cr.z);
      cr.group.rotation.y += dt * 0.4;
      cr.group.rotation.z = Math.sin((CC.Game ? CC.Game.time : 0) * 2.2) * 0.06;
    },
    update(rt, dt, v) {
      const cfg = rt.cfg;
      const G = CC.Game;
      const rec = rt.vehicle;
      const plane = rec && rec.obj;
      const ap = rt.airport;
      if (!plane || !ap) return;
      const sea = (CC.C && Number(CC.C.SEA_LEVEL)) || 0;
      this.updateCrate(rt, dt);
      if (ap.planeCrashed) {
        const p = plane.pos;
        M.spawnBoom(p.x, p.y, p.z, 13, 'plane');
        M.spawnBoom(p.x + 3, p.y + 1, p.z - 2, 8, 'plane');
        if (CC.Audio && CC.Audio.explosion) { try { CC.Audio.explosion(); } catch (e) {} }
        plane.setVisible(false);
        plane.exploded = true;
        M.fail('PLANE DESTROYED', ap.planeCrashed);
        return;
      }
      const inPlane = G.activeKey === rec.key && v === plane;
      if (ap.phase !== 'drop') M.consumeSpaceEdge();
      const agl = plane.pos.y - Math.max(CC.heightAt ? CC.heightAt(plane.pos.x, plane.pos.z) : 0, sea);
      const speed = Math.abs(plane.speed || 0);

      if (!inPlane) {
        rt.objectiveText = 'Board the light aircraft beside the runway.';
        rt.hint = dist2D(v.pos, plane.pos) < (cfg.boardRange || 13) ? 'E / R3 • BOARD THE LIGHT AIRCRAFT' : 'GET TO THE LIGHT AIRCRAFT ON THE RUNWAY';
        rt.nav = { x: plane.pos.x, z: plane.pos.z, label: 'LIGHT AIRCRAFT' };
        rt.blips = [{ x: plane.pos.x, z: plane.pos.z, color: '#58b4e8', size: 8 }];
        rt.sub = '';
        return;
      }

      if (ap.phase === 'board') {
        ap.phase = 'checkpoints';
        rt.objectiveText = 'Take off and fly low through 4 coastal checkpoints.';
        if (G.showMessage) G.showMessage('Airborne — fly low through the 4 coastal checkpoints!', 3.0);
      }

      const cpIndex = ap.cpIndex;
      if (ap.phase === 'checkpoints' && cpIndex < cfg.checkpoints.length) {
        const cp = cfg.checkpoints[cpIndex];
        const d = dist2D(plane.pos, cp);
        rt.nav = { x: cp.x, z: cp.z, label: cp.label || ('CHECKPOINT ' + (cpIndex + 1)) };
        rt.blips = [{ x: cp.x, z: cp.z, color: '#ffd500', size: 9.5 }];
        rt.objectiveText = 'Fly through coastal checkpoint ' + (cpIndex + 1) + ' of 4 at low altitude (below ' + cfg.altitudeLimit + 'm).';
        if (d < 38) {
          if (agl <= cfg.altitudeLimit) {
            this.removeCheckpointMarker(rt, cpIndex);
            ap.cpIndex++;
            if (G.showMessage) G.showMessage('Checkpoint ' + ap.cpIndex + '/4 cleared!', 2.0);
            if (ap.cpIndex >= cfg.checkpoints.length) {
              ap.phase = 'drop';
              this.addDropMarker(rt);
              rt.objectiveText = 'Press Space / X over the beach drop zone to release the supply crate.';
              if (G.showMessage) G.showMessage('All checkpoints cleared — drop the supply crate over the beach!', 3.0);
            } else {
              this.addCheckpointMarker(rt, ap.cpIndex);
            }
          } else {
            rt.sub = 'TOO HIGH — DESCEND BELOW ' + cfg.altitudeLimit + 'm TO CLEAR THE CHECKPOINT';
            rt.hint = 'DESCEND! CHECKPOINT ' + (cpIndex + 1) + ' REQUIRES LOW ALTITUDE';
          }
        } else {
          rt.sub = 'CHECKPOINT ' + (cpIndex + 1) + '/4 · LOW ALTITUDE BELOW ' + cfg.altitudeLimit + 'm';
          rt.hint = (d < 180 ? 'FLY LOW THROUGH CHECKPOINT ' : 'FLY TO CHECKPOINT ') + (cpIndex + 1) + '/4 · ' + Math.round(d) + 'm';
        }
        return;
      }

      if (ap.phase === 'drop') {
        const dz = cfg.dropZone;
        const dd = dist2D(plane.pos, dz);
        const pad = rawPads()[0] || null;
        const spaceNow = !!(G.keys && (G.keys[' '] || G.keys['space']));
        const padX = padBtn(pad, 2);
        const spaceEdge = M.consumeSpaceEdge();
        const pressed = (spaceNow && !ap.prevSpace) || spaceEdge || (padX && !ap.prevPadX);
        ap.prevSpace = spaceNow;
        ap.prevPadX = padX;
        rt.nav = { x: dz.x, z: dz.z, label: dz.label || 'BEACH DROP ZONE' };
        rt.blips = [{ x: dz.x, z: dz.z, color: '#ffd500', size: 9.5 }];
        rt.objectiveText = 'Press Space / X over the beach drop zone to release the supply crate.';
        if (dd <= dz.radius) {
          rt.sub = 'OVER THE BEACH DROP ZONE — PRESS SPACE / X TO RELEASE';
          rt.hint = 'PRESS SPACE / X TO RELEASE THE SUPPLY CRATE';
          if (pressed) {
            this.dropCrate(rt, plane);
            ap.phase = 'return';
            if (ap.dropMarker) { M.removeRtMarker(rt, ap.dropMarker); ap.dropMarker = null; }
            if (ap.dropRing) { disposeNode(ap.dropRing); const ri = rt.objects.indexOf(ap.dropRing); if (ri >= 0) rt.objects.splice(ri, 1); ap.dropRing = null; }
            this.addLandingMarker(rt);
            rt.sub = '';
            if (G.showMessage) G.showMessage('Supply crate released! Land intact on the airport runway.', 3.2);
          }
        } else {
          rt.sub = 'FLY TO THE BEACH DROP ZONE';
          rt.hint = 'BEACH DROP ZONE · ' + Math.round(dd) + 'm';
          if (pressed && G.showMessage) G.showMessage('Not over the drop zone yet', 1.4);
        }
        return;
      }

      if (ap.phase === 'return') {
        M.consumeSpaceEdge();
        ap.prevSpace = !!(G.keys && (G.keys[' '] || G.keys['space']));
        const pad = rawPads()[0] || null;
        ap.prevPadX = padBtn(pad, 2);
        const rw = cfg.runway;
        const dRun = dist2D(plane.pos, { x: rw.centerX, z: rw.centerZ });
        rt.nav = { x: rw.centerX, z: rw.centerZ, label: 'AIRPORT RUNWAY' };
        rt.blips = [{ x: rw.centerX, z: rw.centerZ, color: '#ffd500', size: 9.5 }];
        rt.objectiveText = 'Land intact on the airport runway.';
        const inRunway = plane.pos.x > rw.minX && plane.pos.x < rw.maxX && plane.pos.z > rw.minZ && plane.pos.z < rw.maxZ;
        const surf = CC.getSurfaceHeight ? CC.getSurfaceHeight(plane.pos.x, plane.pos.z, { mode: 'vehicle' }) : CC.heightAt(plane.pos.x, plane.pos.z);
        const onFloor = plane.pos.y <= surf + (plane.spec.minAltitude || 2.4) + 0.25;
        if (inRunway && onFloor && speed < 9.5) {
          ap.landDwell += dt;
          rt.sub = 'TOUCHDOWN — HOLD ON THE RUNWAY';
          rt.hint = 'LANDING ON AIRPORT RUNWAY';
          if (ap.landDwell >= 0.6) {
            M.complete(cfg.payout, 'SUPPLY CRATE DELIVERED');
            return;
          }
        } else {
          ap.landDwell = 0;
          rt.sub = 'RETURN TO THE AIRPORT RUNWAY — LAND INTACT';
          rt.hint = (inRunway ? 'BRAKE TO A STOP ON THE RUNWAY' : 'FLY BACK TO THE AIRPORT RUNWAY · ' + Math.round(dRun) + 'm') + ' · AGL ' + Math.round(Math.max(0, agl)) + 'm';
        }
      }
    }
  };

  /* ------------------------------------------------------------------ */
  /* FPV mission shared runtime                                         */
  /* ------------------------------------------------------------------ */
  function createFpvState(rt, cfg) {
    rt.fpv = {
      controller: null,
      dronesMax: cfg.drones,
      dronesLeft: cfg.drones,
      dronesUsed: 0,
      nextLaunch: false,
      completionPending: false,
      finishTimer: 0,
      completionDetail: '',
      pendingFail: null
    };
  }

  function launchFpvDrone(rt) {
    const fps = rt.fpv;
    const G = CC.Game;
    if (!fps || rt.phase !== 'active' || fps.dronesLeft <= 0) return null;
    if (G.mapOpen) G.toggleFullMap(false);
    if (G.activeKey === 'fpv' && G.exitFpv) G.exitFpv();
    const v = G.vehicles[G.activeKey] || G.vehicles.pedestrian;
    if (!v || !v.pos) return null;
    const gy = groundOrWaterY(v.pos.x, v.pos.z);
    const launchY = Math.max(gy + 2.2, (v.pos.y || gy) + (v.isAircraft ? 0.8 : 0.0));
    const launch = { x: v.pos.x, y: launchY, z: v.pos.z };
    fps.dronesLeft--;
    fps.dronesUsed++;
    const ctl = new CC.FPVDroneController(G.scene, {
      launch: launch,
      heading: v.heading || 0,
      maxRange: rt.cfg.maxRange || 660,
      rthAltitude: rt.cfg.rthAltitude || 30,
      targets: rt.targets,
      onHitTarget: function (target, point) { return handleFpvTargetHit(rt, target, point); },
      onExplosion: function (x, y, z, scale) { M.spawnBoom(x, y, z, scale, 'drone'); },
      onDetonate: function (info) { handleFpvDetonate(rt, info); },
      onReturned: function (c) { handleFpvReturned(rt, c); },
      consumeDetonate: function () { return M.consumeSpaceEdge(); },
      onMessage: function (msg) {
        if (rt.phase !== 'active') return;
        rt.sub = msg;
        if (G.showMessage) G.showMessage(msg, 2.2);
      }
    });
    fps.controller = ctl;
    fps.nextLaunch = false;
    fps.pendingFail = null;
    rt.sub = 'DRONE ' + fps.dronesUsed + ' / ' + fps.dronesMax + ' LAUNCHED FROM YOUR POSITION';
    return ctl;
  }

  function handleFpvTargetHit(rt, target, point) {
    if (!rt || rt.phase !== 'active' || !target || !target.alive) return false;
    const fps = rt.fpv;
    target.alive = false;
    target.destroyed = true;
    if (target.group) target.group.visible = false;
    if (target.marker) {
      M.removeRtMarker(rt, target.marker);
      target.marker = null;
    }
    const c = target.center;
    const k = target.kind || 'target';
    const scale = target.isStructure ? 13 : 11;
    M.spawnBoom(point.x, point.y, point.z, 8, 'target');
    M.spawnBoom(c.x, c.y, c.z, scale, 'target');
    if (target.isStructure) {
      M.spawnBoom(c.x, (target.topY || c.y + 10), c.z, 12, 'target');
      M.spawnBoom(target.x, target.baseY + 2, target.z, 10, 'target');
    } else {
      M.spawnBoom(c.x, c.y + 3.5, c.z, 9, 'target');
    }
    if (CC.Audio && CC.Audio.explosion) { try { CC.Audio.explosion(); } catch (e) {} }
    const alive = rt.targets.filter((t) => t.alive).length;
    rt.sub = (target.shortLabel || target.label || 'TARGET') + ' DESTROYED — ' + alive + ' REMAINING';
    if (CC.Game && CC.Game.showMessage) CC.Game.showMessage('TARGET DESTROYED — ' + target.label, 2.8);
    if (alive === 0) {
      fps.completionPending = true;
      rt.completionPending = true;
      fps.finishTimer = 1.2;
      fps.completionDetail = rt.targets.length + ' TARGETS DESTROYED';
      fps.nextLaunch = false;
      fps.pendingFail = null;
      rt.sub = 'ALL TARGETS DESTROYED';
    }
    void k;
    return true;
  }

  function handleFpvDetonate(rt, info) {
    const fps = rt.fpv;
    if (!fps || rt.phase !== 'active') return;
    if (fps.completionPending || fps.pendingFail) return;
    if (fps.dronesLeft > 0) {
      fps.nextLaunch = true;
      fps.pendingFail = null;
      rt.sub = info && info.target ? 'TARGET HIT — NEXT DRONE PREPARING' : 'DRONE LOST — NEXT DRONE PREPARING';
    } else {
      fps.nextLaunch = false;
      const detail = info && info.target
        ? 'The last drone hit ' + (info.target.label || 'a target') + ', but targets remain.'
        : 'All available drones were lost before the targets were destroyed.';
      fps.pendingFail = { timer: 1.15, reason: 'DRONES EXPENDED', detail: detail };
      rt.sub = 'NO DRONES REMAINING';
    }
  }

  function handleFpvReturned(rt, controller) {
    const fps = rt.fpv;
    if (!fps) { controller.dispose(); return; }
    if (fps.controller === controller) fps.controller = null;
    controller.dispose();
    if (rt.phase !== 'active') return;
    if (fps.completionPending || fps.pendingFail) return;
    if (fps.nextLaunch && fps.dronesLeft > 0) {
      fps.nextLaunch = false;
      launchFpvDrone(rt);
    }
  }

  function fpvTick(rt, dt) {
    const fps = rt.fpv;
    const G = CC.Game;
    if (!fps) return;
    const alive = rt.targets.filter((t) => t.alive).length;
    if (fps.controller) {
      const active = fps.controller.state === 'piloting' || fps.controller.state === 'rth' ? 1 : 0;
      fps.controller.setHudInfo({
        title: rt.cfg.title,
        timeRemaining: rt.cfg.timeLimit ? rt.remaining : null,
        dronesRemaining: fps.dronesLeft + active,
        targetsText: alive + '/' + rt.targets.length,
        sub: rt.sub || '',
        targets: rt.targets
      });
      fps.controller.update(dt);
      if (rt.phase !== 'active') return;
    }
    if (fps.pendingFail) {
      fps.pendingFail.timer -= dt;
      if (fps.pendingFail.timer <= 0) {
        const pf = fps.pendingFail;
        fps.pendingFail = null;
        M.fail(pf.reason, pf.detail);
      }
      return;
    }
    if (fps.completionPending) {
      fps.finishTimer -= dt;
      if (fps.finishTimer <= 0) {
        M.complete(rt.cfg.payout, fps.completionDetail || 'ALL TARGETS DESTROYED');
      }
    }
    void G;
  }

  function fpvCleanupObjects(rt) {
    if (rt.fpv && rt.fpv.controller) {
      try { rt.fpv.controller.dispose(); } catch (e) {}
      rt.fpv.controller = null;
    }
    if (document.body) document.body.classList.remove('missionFpvActive');
  }

  // 7. Channel Freighter & Tug Interdiction --------------------------
  Handlers['fpv-channel'] = {
    setup(rt, cfg) {
      const G = CC.Game;
      if (G.activeKey === 'fpv' && G.exitFpv) G.exitFpv();
      createFpvState(rt, cfg);
      const N = CC.NPCSystem;
      const channel = (CC.northChannel || []).map((p) => ({ x: p.x, z: p.z }));
      const outerIndex = Math.min(cfg.outerIndex, channel.length - 1);
      const route = channel.slice(0, outerIndex + 1);
      const cum = [0];
      for (let i = 1; i < route.length; i++) {
        cum.push(cum[i - 1] + Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z));
      }
      const maxS = cum[cum.length - 1];
      rt.channel = { route: route, cum: cum, maxS: maxS, outer: route[outerIndex] };
      // Outer channel buoy boundary visual.
      const outer = route[outerIndex];
      const outerGroup = createBuoyMesh('red', 2.3, true);
      outerGroup.position.set(outer.x, waterY(outer.x, outer.z), outer.z);
      M.scene.add(outerGroup);
      rt.objects.push(outerGroup);
      rt.outerBuoy = outerGroup;
      // Build the two moving commercial vessels.
      cfg.targets.forEach((def) => {
        let built;
        if (def.kind === 'freighter') {
          const g = createFreighterMesh();
          built = { group: g, halfW: 4.5, halfL: 14.8, height: 11.8, waterline: 0, isStructure: false };
        } else {
          const g = createTugMesh();
          built = { group: g, halfW: 3.0, halfL: 7.4, height: 9.6, waterline: 0, isStructure: false };
        }
        const group = built.group;
        group.name = 'MissionTarget_' + def.id;
        M.scene.add(group);
        rt.objects.push(group);
        const startS = cum[Math.min(def.startIndex, route.length - 1)] || 0;
        const target = {
          id: def.id, kind: def.kind, label: def.label, shortLabel: def.short,
          alive: true, destroyed: false, escaped: false, solid: true, isStructure: false,
          group: group, center: new THREE.Vector3(), colliders: [
            boxCollider(0, 0, 0, 1, 1, 1), boxCollider(0, 0, 0, 1, 1, 1)
          ],
          halfW: built.halfW, halfL: built.halfL, height: built.height,
          s: startS, speed: def.speed, x: 0, z: 0, heading: 0, baseY: waterY(route[0].x, route[0].z),
          marker: null,
          update: function (dt) {
            if (!this.alive) return;
            this.s += this.speed * dt;
            if (this.s >= maxS) {
              this.s = maxS;
              this.escaped = true;
            }
            const s = clamp(this.s, 0, maxS);
            let i = 0;
            while (i < cum.length - 2 && cum[i + 1] < s) i++;
            const seg = Math.max(0.001, cum[i + 1] - cum[i]);
            const t = clamp((s - cum[i]) / seg, 0, 1);
            const a = route[i], b = route[i + 1];
            const x = lerp(a.x, b.x, t), z = lerp(a.z, b.z, t);
            this.heading = Math.atan2(b.x - a.x, b.z - a.z);
            const wy = waterY(x, z);
            this.x = x; this.z = z; this.baseY = wy;
            const bob = Math.sin(((CC.Game && CC.Game.time) || 0) * 1.6 + (this.id === 'tug' ? 1.4 : 0)) * 0.08;
            this.group.position.set(x, wy + 0.02 + bob, z);
            this.group.rotation.y = this.heading;
            this.group.rotation.z = Math.sin(((CC.Game && CC.Game.time) || 0) * 1.2 + (this.id === 'tug' ? 2 : 0)) * 0.028;
            const c = Math.abs(Math.cos(this.heading)), sn = Math.abs(Math.sin(this.heading));
            const hx = c * this.halfW + sn * this.halfL;
            const hz = sn * this.halfW + c * this.halfL;
            const midY = wy + this.height * 0.5;
            Object.assign(this.colliders[0], boxCollider(x, midY, z, hx, this.height * 0.5 + 0.4, hz));
            Object.assign(this.colliders[1], boxCollider(x, wy + this.height * 0.72, z, Math.max(1.2, hx * 0.48), this.height * 0.3, Math.max(1.0, hz * 0.48)));
            this.center.set(x, wy + this.height * 0.52, z);
          }
        };
        target.update(0);
        target.marker = M.createMarker({
          x: target.x, z: target.z, y: target.baseY,
          coneRadius: def.kind === 'freighter' ? 3.0 : 2.2,
          coneHeight: def.kind === 'freighter' ? 5.6 : 4.4,
          elevation: target.height + 4.2,
          beamHeight: target.height + 15,
          ring: false, name: 'FPVTargetCone_' + def.id
        }, rt);
        rt.targets.push(target);
      });
      // Small marker at the outer channel buoy boundary.
      rt.outerMarker = M.createMarker({
        x: outer.x, z: outer.z, y: waterY(outer.x, outer.z),
        coneRadius: 2.4, coneHeight: 4.8, ringInner: 3.0, ringOuter: 4.0, beamHeight: 22,
        color: 0xff8a3d, name: 'OuterChannelBuoyMarker'
      }, rt);
      rt.objectiveText = cfg.objective;
      rt.hint = 'FPV DRONE AIRBORNE — STRIKE BOTH VESSELS';
      rt.blips = rt.targets.map((t) => ({ x: t.x, z: t.z, color: '#ffd500', size: 8.5 }));
      launchFpvDrone(rt);
      void N;
    },
    update(rt, dt, v) {
      const cfg = rt.cfg;
      const fps = rt.fpv;
      if (!fps) return;
      let escapedTarget = null;
      let alive = 0;
      rt.targets.forEach((t) => {
        if (!t.alive) return;
        t.update(dt);
        if (t.marker) {
          t.marker.setPosition(t.x, t.z, t.baseY);
          t.marker.update(dt, (CC.Game && CC.Game.time) || 0);
        }
        if (t.escaped) escapedTarget = t;
        else alive++;
      });
      rt.blips = rt.targets.filter((t) => t.alive && !t.escaped).map((t) => ({ x: t.x, z: t.z, color: '#ffd500', size: 8.5 }));
      rt.nav = null;
      if (escapedTarget && !fps.completionPending) {
        M.fail('VESSEL ESCAPED', escapedTarget.label + ' cleared the outer channel buoy.');
        return;
      }
      rt.objectiveText = 'Destroy both moving commercial vessels before they clear the outer channel buoy.';
      if (!fps.completionPending && !fps.pendingFail && !fps.controller) {
        rt.hint = 'DRONE STANDBY — NEXT LAUNCH PREPARING';
      } else {
        rt.hint = 'FPV STRIKE — TARGETS ' + (rt.targets.length - alive) + '/' + rt.targets.length;
      }
      fpvTick(rt, dt);
      void cfg; void v;
    }
  };

  // 8. Coastal Comms & Relay Blackout --------------------------------
  Handlers['fpv-comms'] = {
    setup(rt, cfg) {
      const G = CC.Game;
      if (G.activeKey === 'fpv' && G.exitFpv) G.exitFpv();
      createFpvState(rt, cfg);
      cfg.structures.forEach((def) => {
        const baseY = CC.heightAt ? CC.heightAt(def.x, def.z) : 0;
        let built;
        if (def.kind === 'radio') built = createRadioTowerMesh();
        else if (def.kind === 'relay') built = createRelayTowerMesh();
        else built = createRadarDishMesh();
        const group = built.group;
        group.name = 'MissionTarget_' + def.id;
        group.position.set(def.x, baseY, def.z);
        M.scene.add(group);
        rt.objects.push(group);
        const colliders = worldCollidersFromLocal(def.x, def.z, baseY, built.colliders);
        const topY = baseY + built.height;
        const target = {
          id: def.id, kind: def.kind, label: def.label, shortLabel: def.short,
          alive: true, destroyed: false, solid: true, isStructure: true,
          group: group, colliders: colliders, x: def.x, z: def.z, baseY: baseY,
          height: built.height, topY: topY, swivel: built.swivel || null,
          center: new THREE.Vector3(def.x, baseY + built.markerHeight, def.z),
          marker: null
        };
        target.marker = M.createMarker({
          x: def.x, z: def.z, y: baseY,
          coneRadius: 2.7, coneHeight: 5.2,
          elevation: built.markerHeight + 3.0,
          beamHeight: built.height + 8,
          ring: false, color: 0xffd500, name: 'FPVTargetCone_' + def.id
        }, rt);
        rt.targets.push(target);
      });
      rt.objectiveText = cfg.objective;
      rt.hint = 'FPV DRONE AIRBORNE — DESTROY ALL 3 COMMS TARGETS';
      rt.blips = rt.targets.map((t) => ({ x: t.x, z: t.z, color: '#ffd500', size: 8.5 }));
      launchFpvDrone(rt);
    },
    update(rt, dt, v) {
      const fps = rt.fpv;
      if (!fps) return;
      const tNow = (CC.Game && CC.Game.time) || 0;
      let alive = 0;
      rt.targets.forEach((t) => {
        if (!t.alive) return;
        alive++;
        if (t.swivel) t.swivel.rotation.y += dt * 0.42;
        if (t.marker) t.marker.update(dt, tNow);
      });
      rt.blips = rt.targets.filter((t) => t.alive).map((t) => ({ x: t.x, z: t.z, color: '#ffd500', size: 8.5 }));
      rt.nav = null;
      rt.objectiveText = 'Destroy the Harbor Radio Tower, Hilltop Microwave Relay Station and Port Radar Dish.';
      rt.hint = 'FPV STRIKE — COMMS TARGETS ' + (rt.targets.length - alive) + '/' + rt.targets.length;
      fpvTick(rt, dt);
      void v;
    }
  };

  // 9. Deakon Seafood Supply Run --------------------------------------
  Handlers['drug-supply'] = {
    setup(rt, cfg) {
      const rec = spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      enterMissionVehicle(rt, cfg.vehiclePose);
      rt.drugDropDwell = 0;
      rt.dropMarker = M.createMarker({
        x: cfg.drop.x, z: cfg.drop.z, yMode: 'ground', ringOuter: 2.4, beamHeight: 20, name: 'DrugSupplyDropCone'
      }, rt);
      rt.objectiveText = 'Drive the concealed shipment from Deakon Seafood to the Pine Market Dispensary loading curb.';
      rt.nav = { x: cfg.drop.x, z: cfg.drop.z, label: 'PINE MARKET DISPENSARY' };
      rt.blips = [{ x: cfg.drop.x, z: cfg.drop.z, color: '#ffd500', size: 9.5 }];
      rt.hint = 'E / R3 • DRIVE THE LOADED PICKUP TO PINE MARKET';
      void rec;
    },
    update(rt, dt, v) {
      const cfg = rt.cfg, rec = rt.vehicle, car = rec && rec.obj;
      if (!car) return;
      const inCar = CC.Game.activeKey === rec.key && v === car;
      const d = dist2D(car.pos, cfg.drop);
      rt.nav = { x: cfg.drop.x, z: cfg.drop.z, label: 'PINE MARKET DISPENSARY' };
      rt.blips = [{ x: cfg.drop.x, z: cfg.drop.z, color: '#ffd500', size: 9.5 }];
      rt.objectiveText = 'Deliver the Deakon Seafood contraband shipment to Pine Market Dispensary.';
      if (!inCar) {
        rt.hint = 'GET BACK IN THE PICKUP TRUCK';
        rt.sub = '';
        return;
      }
      const spd = Math.abs(car.speed || 0);
      if (d < cfg.drop.radius) {
        if (spd <= cfg.drop.maxSpeed) {
          rt.drugDropDwell = (rt.drugDropDwell || 0) + dt;
          rt.hint = 'STOP IN THE PINE MARKET LOADING CONE';
          rt.sub = 'UNLOADING CONTRABAND — ' + rt.drugDropDwell.toFixed(1) + 's';
          if (rt.drugDropDwell >= 0.6) {
            M.complete(cfg.payout, 'SUPPLY DELIVERED TO PINE MARKET');
          }
        } else {
          rt.drugDropDwell = 0;
          rt.hint = 'SLOW DOWN IN THE PINE MARKET CONE';
          rt.sub = '';
        }
      } else {
        rt.drugDropDwell = 0;
        rt.hint = 'FOLLOW THE YELLOW CONE TO PINE MARKET DISPENSARY · ' + Math.round(d) + 'm';
        rt.sub = 'CARGO ON BOARD · KEEP THE PICKUP STEADY';
      }
    }
  };

  // 10. Pine Market Street Sales ---------------------------------------
  Handlers['drug-street-sales'] = {
    setup(rt, cfg) {
      spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      enterMissionVehicle(rt, cfg.vehiclePose);
      rt.saleIndex = 0;
      rt.saleDwell = 0;
      rt.currentSaleMarker = null;
      this.spawnSaleMarker(rt);
      rt.objectiveText = 'Drive to the first buyer cone and slow down to make the sale.';
      rt.hint = 'FOLLOW THE YELLOW BUYER CONE';
    },
    spawnSaleMarker(rt) {
      const cfg = rt.cfg, stop = cfg.sales[rt.saleIndex];
      if (rt.currentSaleMarker) M.removeRtMarker(rt, rt.currentSaleMarker);
      if (!stop) { rt.currentSaleMarker = null; return; }
      rt.currentSaleMarker = M.createMarker({
        x: stop.x, z: stop.z, yMode: 'ground', ringOuter: 2.5, beamHeight: 20, name: 'DrugSaleBuyerCone'
      }, rt);
    },
    update(rt, dt, v) {
      const cfg = rt.cfg, rec = rt.vehicle, car = rec && rec.obj;
      if (!car) return;
      const stop = cfg.sales[rt.saleIndex];
      if (!stop) return;
      const inCar = CC.Game.activeKey === rec.key && v === car;
      const d = dist2D(car.pos, stop);
      rt.nav = { x: stop.x, z: stop.z, label: stop.label };
      rt.blips = [{ x: stop.x, z: stop.z, color: '#ffd500', size: 9.5 }];
      rt.objectiveText = 'Sell to street buyer ' + (rt.saleIndex + 1) + ' of ' + cfg.sales.length + ' — ' + stop.label + '.';
      if (!inCar) {
        rt.hint = 'GET BACK IN THE COURIER CAR';
        rt.sub = '';
        return;
      }
      const spd = Math.abs(car.speed || 0);
      if (d < cfg.stopRadius) {
        if (spd <= cfg.maxSaleSpeed) {
          rt.saleDwell += dt;
          rt.hint = 'STOP IN THE BUYER CONE — HANDING OVER PRODUCT';
          rt.sub = 'CLOSING SALE ' + (rt.saleIndex + 1) + '/' + cfg.sales.length + ' — ' + rt.saleDwell.toFixed(1) + 's';
          if (rt.saleDwell >= 0.45) {
            const done = rt.saleIndex + 1;
            const share = Math.round(cfg.payout * done / cfg.sales.length);
            rt.saleIndex++;
            rt.saleDwell = 0;
            if (rt.saleIndex >= cfg.sales.length) {
              if (CC.Game.showMessage) CC.Game.showMessage('Final street sale closed — +$' + cfg.payout, 3.0);
              M.complete(cfg.payout, cfg.sales.length + '/' + cfg.sales.length + ' STREET SALES');
              return;
            }
            this.spawnSaleMarker(rt);
            if (CC.Game.showMessage) CC.Game.showMessage('Sale ' + done + '/' + cfg.sales.length + ' closed — $' + share + ' banked, next buyer marked', 2.6);
          }
        } else {
          rt.saleDwell = 0;
          rt.hint = 'SLOW DOWN IN THE BUYER CONE';
          rt.sub = '';
        }
      } else {
        rt.saleDwell = 0;
        rt.hint = 'FOLLOW THE YELLOW CONE TO ' + stop.label + ' · ' + Math.round(d) + 'm';
        rt.sub = 'STREET SALES ' + (rt.saleIndex + 1) + '/' + cfg.sales.length + ' · PRODUCT ON BOARD';
      }
    }
  };

  // 11. Deakon Food Front Delivery -------------------------------------
  Handlers['drug-food-front'] = {
    setup(rt, cfg) {
      spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      enterMissionVehicle(rt, cfg.vehiclePose);
      rt.frontPickupDone = false;
      rt.frontDropIndex = 0;
      rt.frontDwell = 0;
      rt.currentFrontMarker = M.createMarker({
        x: cfg.pickup.x, z: cfg.pickup.z, yMode: 'ground', ringOuter: 2.2, beamHeight: 18, name: 'FoodFrontPickupCone'
      }, rt);
      rt.objectiveText = 'Pick up the catering seafood order at Deakon Seafood.';
      rt.nav = { x: cfg.pickup.x, z: cfg.pickup.z, label: cfg.pickup.label };
      rt.blips = [{ x: cfg.pickup.x, z: cfg.pickup.z, color: '#ffd500', size: 9 }];
      rt.hint = 'DRIVE TO THE DEAKON SEAFOOD PICKUP CONE';
    },
    spawnDropMarker(rt) {
      const cfg = rt.cfg, drop = cfg.drops[rt.frontDropIndex];
      if (rt.currentFrontMarker) M.removeRtMarker(rt, rt.currentFrontMarker);
      if (!drop) { rt.currentFrontMarker = null; return; }
      rt.currentFrontMarker = M.createMarker({
        x: drop.x, z: drop.z, yMode: 'ground', ringOuter: 2.4, beamHeight: 19, name: 'FoodFrontDropCone'
      }, rt);
    },
    update(rt, dt, v) {
      const cfg = rt.cfg, rec = rt.vehicle, car = rec && rec.obj;
      if (!car) return;
      const inCar = CC.Game.activeKey === rec.key && v === car;
      const spd = Math.abs(car.speed || 0);
      if (!rt.frontPickupDone) {
        const d = dist2D(car.pos, cfg.pickup);
        rt.nav = { x: cfg.pickup.x, z: cfg.pickup.z, label: cfg.pickup.label };
        rt.blips = [{ x: cfg.pickup.x, z: cfg.pickup.z, color: '#ffd500', size: 9 }];
        rt.objectiveText = 'Pick up the catering seafood order at Deakon Seafood.';
        if (!inCar) { rt.hint = 'GET BACK IN THE DELIVERY CAR'; rt.sub = ''; return; }
        if (d < cfg.pickup.radius) {
          if (spd <= cfg.maxDropSpeed) {
            rt.frontDwell += dt;
            rt.hint = 'STOP IN THE DEAKON PICKUP CONE';
            rt.sub = 'LOADING ORDERS — ' + rt.frontDwell.toFixed(1) + 's';
            if (rt.frontDwell >= 0.5) {
              rt.frontPickupDone = true;
              rt.frontDwell = 0;
              rt.frontDropIndex = 0;
              this.spawnDropMarker(rt);
              if (CC.Game.showMessage) CC.Game.showMessage('Seafood orders loaded — product packets tucked inside', 2.8);
            }
          } else {
            rt.frontDwell = 0;
            rt.hint = 'SLOW DOWN IN THE DEAKON PICKUP CONE';
            rt.sub = '';
          }
        } else {
          rt.frontDwell = 0;
          rt.hint = 'FOLLOW THE YELLOW CONE TO DEAKON SEAFOOD · ' + Math.round(d) + 'm';
          rt.sub = '';
        }
        return;
      }
      const drop = cfg.drops[rt.frontDropIndex];
      if (!drop) return;
      const d = dist2D(car.pos, drop);
      rt.nav = { x: drop.x, z: drop.z, label: drop.label };
      rt.blips = [{ x: drop.x, z: drop.z, color: '#ffd500', size: 9.5 }];
      rt.objectiveText = 'Deliver the seafood order and product packet to ' + drop.label + ' (' + (rt.frontDropIndex + 1) + '/' + cfg.drops.length + ').';
      if (!inCar) { rt.hint = 'GET BACK IN THE DELIVERY CAR'; rt.sub = ''; return; }
      if (d < cfg.dropRadius) {
        if (spd <= cfg.maxDropSpeed) {
          rt.frontDwell += dt;
          rt.hint = 'STOP AT THE DOORSTEP CONE';
          rt.sub = 'DELIVERING ORDER + PRODUCT PACKET — ' + rt.frontDwell.toFixed(1) + 's';
          if (rt.frontDwell >= 0.45) {
            const done = rt.frontDropIndex + 1;
            rt.frontDropIndex++;
            rt.frontDwell = 0;
            if (rt.frontDropIndex >= cfg.drops.length) {
              M.complete(cfg.payout, cfg.drops.length + '/' + cfg.drops.length + ' FRONT DELIVERIES');
              return;
            }
            this.spawnDropMarker(rt);
            if (CC.Game.showMessage) CC.Game.showMessage('Delivery ' + done + '/' + cfg.drops.length + ' done — side packet moved, next house marked', 2.6);
          }
        } else {
          rt.frontDwell = 0;
          rt.hint = 'SLOW DOWN IN THE DOORSTEP CONE';
          rt.sub = '';
        }
      } else {
        rt.frontDwell = 0;
        rt.hint = 'FOLLOW THE YELLOW CONE TO ' + drop.label + ' · ' + Math.round(d) + 'm';
        rt.sub = 'FOOD FRONT ' + (rt.frontDropIndex + 1) + '/' + cfg.drops.length + ' · 2 ITEMS PER ORDER';
      }
    }
  };

  // MAQ-25 1 & 4. Couriers: nightlife / VIP handoff runs ---------------
  Handlers['maq-delivery'] = {
    setup(rt, cfg) {
      spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      enterMissionVehicle(rt, cfg.vehiclePose);
      rt.maqDelivery = { stopIndex: 0, dwell: 0, marker: null };
      this.spawnMarker(rt);
      rt.objectiveText = 'Deliver the ' + (cfg.productName || 'MAQ-25 case') + ' to ' + cfg.stops[0].label + '.';
      rt.hint = 'FOLLOW THE YELLOW VIP CONE';
      rt.sub = 'MAQ-25 COURIER · 1/' + cfg.stops.length + ' HANDOFFS';
    },
    spawnMarker(rt) {
      const cfg = rt.cfg, st = rt.maqDelivery, stop = cfg.stops[st.stopIndex];
      if (st.marker) { M.removeRtMarker(rt, st.marker); st.marker = null; }
      if (!stop) return;
      st.marker = M.createMarker({
        x: stop.x, z: stop.z, yMode: 'ground', ringOuter: 2.5, beamHeight: 21, name: 'MAQDeliveryCone'
      }, rt);
    },
    update(rt, dt, v) {
      const cfg = rt.cfg, st = rt.maqDelivery;
      if (!st) return;
      const stop = cfg.stops[st.stopIndex];
      const rec = rt.vehicle, car = rec && rec.obj;
      if (!stop || !car) return;
      const G = CC.Game;
      const inCar = G.activeKey === rec.key && v === car;
      const d = dist2D(car.pos, stop);
      rt.nav = { x: stop.x, z: stop.z, label: stop.label };
      rt.blips = [{ x: stop.x, z: stop.z, color: '#00e5ff', size: 9.5 }];
      rt.objectiveText = 'Deliver the ' + (cfg.productName || 'MAQ-25 case') + ' to ' + stop.label +
        ' (' + (st.stopIndex + 1) + '/' + cfg.stops.length + ').';
      if (!inCar) {
        rt.hint = 'GET BACK IN THE ' + (cfg.vehicleName || 'COURIER CAR');
        rt.sub = '';
        return;
      }
      const spd = Math.abs(car.speed || 0);
      if (d < cfg.stopRadius) {
        if (spd <= cfg.maxSpeed) {
          st.dwell += dt;
          rt.hint = 'STOP IN THE VIP CONE — HANDING OFF ' + (cfg.productName || 'MAQ-25');
          rt.sub = 'HANDOFF ' + (st.stopIndex + 1) + '/' + cfg.stops.length + ' — ' + st.dwell.toFixed(1) + 's';
          if (st.dwell >= 0.45) {
            const done = st.stopIndex + 1;
            st.stopIndex++;
            st.dwell = 0;
            if (st.stopIndex >= cfg.stops.length) {
              M.complete(cfg.payout, cfg.completeDetail || 'MAQ-25 DELIVERED');
              return;
            }
            this.spawnMarker(rt);
            if (G.showMessage) G.showMessage('MAQ-25 handoff ' + done + '/' + cfg.stops.length + ' complete — next stop marked', 2.6);
          }
        } else {
          st.dwell = 0;
          rt.hint = 'SLOW DOWN IN THE VIP CONE';
          rt.sub = '';
        }
      } else {
        st.dwell = 0;
        rt.hint = 'FOLLOW THE YELLOW CONE TO ' + stop.label + ' · ' + Math.round(d) + 'm';
        rt.sub = 'MAQ-25 VIP TOUR ' + (st.stopIndex + 1) + '/' + cfg.stops.length + ' · ' + (cfg.productName || 'CASE') + ' ON BOARD';
      }
    }
  };

  function createMAQPrecursorSuitcase() {
    const g = new THREE.Group();
    g.name = 'MAQ25PrecursorSuitcase';
    addBox(g, 0.78, 0.5, 0.36, lam(0x39434d), 0, 0.25, 0);
    addBox(g, 0.84, 0.07, 0.4, lam(0x11161c), 0, 0.52, 0);
    addBox(g, 0.012, 0.08, 0.06, lam(0x52f4ff, { emissive: 0x2dd9ff, emissiveIntensity: 0.9 }), 0, 0.4, 0.185);
    addBox(g, 0.012, 0.08, 0.06, lam(0x52f4ff, { emissive: 0x2dd9ff, emissiveIntensity: 0.9 }), 0, 0.2, 0.185);
    addBox(g, 0.24, 0.07, 0.12, lam(0x2e3740), 0, 0.59, 0);
    addBox(g, 0.08, 0.08, 0.08, lam(0x2e3740), -0.28, 0.56, 0);
    addBox(g, 0.08, 0.08, 0.08, lam(0x2e3740), 0.28, 0.56, 0);
    g.scale.setScalar(1.1);
    return g;
  }

  // MAQ-25 2 & 3. Port precursor import + rotating Harbor Realty lab house.
  Handlers['maq-lab-run'] = {
    setup(rt, cfg) {
      spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      enterMissionVehicle(rt, cfg.vehiclePose);
      const st = rt.maqLab = {
        stage: 'pickup', dwell: 0, marker: null,
        source: null, dest: null, target: null, caseMesh: null
      };
      if (cfg.carryCase && rt.vehicle && rt.vehicle.obj && rt.vehicle.obj.group) {
        st.caseMesh = createMAQPrecursorSuitcase();
        st.caseMesh.position.set(0, 1.32, -1.55);
        st.caseMesh.visible = false;
        rt.vehicle.obj.group.add(st.caseMesh);
      }
      if (cfg.pickup && cfg.pickup.type === 'lab') {
        st.source = pickMaqLabHouse([]);
        st.target = {
          x: st.source.spot.x, z: st.source.spot.z,
          radius: cfg.dropRadius || 9.5,
          label: cfg.pickup.label || 'CURRENT LAB HOUSE · FOR SALE'
        };
      } else {
        st.target = {
          x: cfg.pickup.x, z: cfg.pickup.z,
          radius: cfg.pickup.radius || 9.5,
          label: cfg.pickup.label || 'PICKUP'
        };
      }
      st.marker = M.createMarker({
        x: st.target.x, z: st.target.z, yMode: 'ground', ringOuter: 2.6, beamHeight: 21, name: 'MAQLabPickupCone'
      }, rt);
      rt.objectiveText = 'Pick up the ' + (cfg.productName || 'MAQ-25 shipment') + ' at ' + st.target.label + '.';
      rt.hint = 'DRIVE TO THE PICKUP CONE';
      rt.sub = cfg.id === 'maq25-lab-shuffle'
        ? 'HARBOR REALTY FOR-SALE HOUSE · NEVER THE SAME HOUSE TWICE'
        : 'PORT CITY IMPORT · RIVER PORT ROAD · ONE SUITCASE = EAST COAST SUPPLY';
    },
    spawnDropMarker(rt) {
      const cfg = rt.cfg, st = rt.maqLab;
      if (st.marker) { M.removeRtMarker(rt, st.marker); st.marker = null; }
      if (cfg.drop && cfg.drop.type === 'lab') {
        st.dest = pickMaqLabHouse(st.source ? [st.source.key] : []);
        st.target = {
          x: st.dest.spot.x, z: st.dest.spot.z,
          radius: cfg.dropRadius || 9.5,
          label: cfg.drop.label || 'NEW LAB HOUSE · FOR SALE'
        };
      } else {
        st.target = {
          x: cfg.drop.x, z: cfg.drop.z,
          radius: cfg.dropRadius || 9.5,
          label: cfg.drop.label || 'DROP'
        };
      }
      st.marker = M.createMarker({
        x: st.target.x, z: st.target.z, yMode: 'ground', ringOuter: 2.6, beamHeight: 22, name: 'MAQLabDropCone'
      }, rt);
    },
    update(rt, dt, v) {
      const cfg = rt.cfg, st = rt.maqLab;
      if (!st || !st.target) return;
      const rec = rt.vehicle, car = rec && rec.obj;
      if (!car) return;
      const G = CC.Game;
      const inCar = G.activeKey === rec.key && v === car;
      const target = st.target;
      const d = dist2D(car.pos, target);
      const pickup = st.stage === 'pickup';
      rt.nav = { x: target.x, z: target.z, label: target.label };
      rt.blips = [{ x: target.x, z: target.z, color: '#00e5ff', size: 9.5 }];
      rt.objectiveText = (pickup ? 'Pick up the ' : 'Deliver the ') +
        (cfg.productName || 'MAQ-25 shipment') + (pickup ? ' at ' : ' to ') + target.label + '.';
      if (!inCar) {
        rt.hint = 'GET BACK IN THE ' + (cfg.vehicleName || 'COURIER TRUCK');
        rt.sub = '';
        return;
      }
      const spd = Math.abs(car.speed || 0);
      const maxSpeed = cfg.maxSpeed || 10;
      const radius = target.radius || 9.5;
      if (d < radius) {
        if (spd <= maxSpeed) {
          st.dwell += dt;
          rt.hint = pickup ? 'STOP IN THE CONE TO LOAD THE CASE' : 'STOP IN THE LAB CONE TO UNLOAD';
          rt.sub = (pickup ? 'LOADING ' : 'UNLOADING ') + (cfg.productName || 'MAQ-25 CARGO') + ' — ' + st.dwell.toFixed(1) + 's';
          if (st.dwell >= (pickup ? 0.7 : 0.9)) {
            if (pickup) {
              st.stage = 'drop';
              st.dwell = 0;
              if (st.caseMesh) st.caseMesh.visible = true;
              this.spawnDropMarker(rt);
              if (G.showMessage) {
                G.showMessage(cfg.id === 'maq25-lab-shuffle'
                  ? 'Lab crate loaded — Harbor Realty marked a fresh for-sale house'
                  : 'Precursor suitcase loaded — Harbor Realty has a for-sale lab house for you', 3.0);
              }
            } else {
              M.complete(cfg.payout, cfg.completeDetail || 'MAQ-25 DELIVERED TO THE LAB');
              return;
            }
          }
        } else {
          st.dwell = 0;
          rt.hint = 'SLOW DOWN IN THE CONE';
          rt.sub = '';
        }
      } else {
        st.dwell = 0;
        rt.hint = 'FOLLOW THE YELLOW CONE TO ' + target.label + ' · ' + Math.round(d) + 'm';
        rt.sub = pickup
          ? (cfg.id === 'maq25-lab-shuffle'
            ? 'HARBOR REALTY FOR-SALE HOUSE · NEVER THE SAME HOUSE TWICE'
            : 'PORT CITY IMPORT · RIVER PORT ROAD · ONE SUITCASE = EAST COAST SUPPLY')
          : 'HARBOR REALTY LAB HOUSE · NEVER THE SAME HOUSE TWICE';
      }
    }
  };

  // MAQ-25 5. Enemy of the State ---------------------------------------
  Handlers['maq-final'] = {
    setup(rt, cfg) {
      const G = CC.Game, N = CC.NPCSystem;
      const rec = spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      enterMissionVehicle(rt, cfg.vehiclePose);
      // Continued MAQ-25 use: the courier car cannot be destroyed and the
      // player's vitals stay pinned at full while the state hunts them.
      if (rec && rec.obj) rec.obj.registerCrash = function () {};
      rt.appliedWanted = true;
      if (N && N.setWantedStars) N.setWantedStars(4);
      if (CC.GTA3UI && CC.GTA3UI.refillVitals) CC.GTA3UI.refillVitals();
      rt.maqFinal = { dwell: 0, marker: null };
      rt.maqFinal.marker = M.createMarker({
        x: cfg.target.x, z: cfg.target.z, yMode: 'ground', ringOuter: 2.8, beamHeight: 24, name: 'MAQPortExtractionCone'
      }, rt);
      rt.objectiveText = 'MAQ-25 OVERDRIVE — take River Port Road to the Port City berth with the master suitcase.';
      rt.hint = 'YOU ARE INVINCIBLE — 4★ ENEMY OF THE STATE';
      rt.sub = 'MAQ-25 OVERDRIVE · THE STATE CANNOT STOP YOU';
      rt.nav = { x: cfg.target.x, z: cfg.target.z, label: cfg.target.label };
      rt.blips = [{ x: cfg.target.x, z: cfg.target.z, color: '#00e5ff', size: 10 }];
      if (G.showMessage) G.showMessage('MAQ-25 OVERDRIVE — invincible. Enemy of the state: 4★ wanted!', 4.5);
    },
    update(rt, dt, v) {
      const cfg = rt.cfg;
      const G = CC.Game, N = CC.NPCSystem;
      if (N && N.wantedStars !== 4 && N.setWantedStars) N.setWantedStars(4);
      if (CC.GTA3UI && CC.GTA3UI.setVitals) CC.GTA3UI.setVitals(100, 100);
      const rec = rt.vehicle, car = rec && rec.obj;
      if (!car) return;
      const inCar = G.activeKey === rec.key && v === car;
      const d = dist2D(car.pos, cfg.target);
      rt.nav = { x: cfg.target.x, z: cfg.target.z, label: cfg.target.label };
      rt.blips = [{ x: cfg.target.x, z: cfg.target.z, color: '#00e5ff', size: 10 }];
      rt.objectiveText = 'MAQ-25 OVERDRIVE — reach the Port City berth via River Port Road · ' + Math.round(d) + 'm';
      rt.sub = 'INVINCIBLE · ENEMY OF THE STATE · 4★ WANTED';
      if (!inCar) {
        rt.hint = 'GET BACK IN THE MAQ-25 COURIER CAR';
        return;
      }
      const spd = Math.abs(car.speed || 0);
      if (d < cfg.target.radius) {
        if (spd > 12) {
          rt.maqFinal.dwell = 0;
          rt.hint = 'SLOW DOWN IN THE PORT CITY BERTH CONE';
        } else {
          rt.maqFinal.dwell += dt;
          rt.hint = 'STOP AT THE PORT CITY BERTH — HAND OFF THE MASTER SUITCASE';
          if (rt.maqFinal.dwell >= 0.8) {
            M.complete(cfg.payout, cfg.completeDetail || 'MASTER SUITCASE DELIVERED — ENEMY OF THE STATE');
          }
        }
      } else {
        rt.maqFinal.dwell = 0;
        rt.hint = 'FOLLOW THE CYAN CONE DOWN RIVER PORT ROAD TO PORT CITY · ' + Math.round(d) + 'm';
      }
    }
  };

  // Protection Racket 1 & 2. Weekly PayPool rounds and deadbeat cash visits.
  Handlers['racket-round'] = {
    setup(rt, cfg) {
      spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      enterMissionVehicle(rt, cfg.vehiclePose);
      rt.racket = { stopIndex: 0, dwell: 0, marker: null };
      this.spawnMarker(rt);
      rt.objectiveText = 'Collect the ' + (cfg.productName || 'protection fee') + ' from ' + cfg.stops[0].label + '.';
      rt.hint = 'FOLLOW THE YELLOW CONE TO ' + cfg.stops[0].label;
      rt.sub = 'PROTECTION RACKET · 1/' + cfg.stops.length + ' BUSINESSES';
    },
    spawnMarker(rt) {
      const cfg = rt.cfg, st = rt.racket, stop = cfg.stops[st.stopIndex];
      if (st.marker) { M.removeRtMarker(rt, st.marker); st.marker = null; }
      if (!stop) return;
      st.marker = M.createMarker({
        x: stop.x, z: stop.z, yMode: 'ground', ringOuter: 2.5, beamHeight: 20, name: 'ProtectionFeeCone'
      }, rt);
    },
    update(rt, dt, v) {
      const cfg = rt.cfg, st = rt.racket;
      if (!st) return;
      const stop = cfg.stops[st.stopIndex];
      const rec = rt.vehicle, car = rec && rec.obj;
      if (!stop || !car) return;
      const G = CC.Game;
      const inCar = G.activeKey === rec.key && v === car;
      const d = dist2D(car.pos, stop);
      rt.nav = { x: stop.x, z: stop.z, label: stop.label };
      rt.blips = [{ x: stop.x, z: stop.z, color: '#ffd500', size: 9.5 }];
      rt.objectiveText = (cfg.stopVerb || 'COLLECT THE PROTECTION FEE') + ' — ' + stop.label +
        ' (' + (st.stopIndex + 1) + '/' + cfg.stops.length + ').';
      if (!inCar) {
        rt.hint = 'GET BACK IN THE ' + (cfg.vehicleName || 'COLLECTIONS CAR');
        rt.sub = '';
        return;
      }
      const spd = Math.abs(car.speed || 0);
      if (d < cfg.stopRadius) {
        if (spd <= cfg.maxSpeed) {
          st.dwell += dt;
          rt.hint = (cfg.stopVerb || 'COLLECT THE PROTECTION FEE');
          rt.sub = 'COLLECTING ' + (cfg.productName || 'FEE') + ' — ' + st.dwell.toFixed(1) + 's';
          if (st.dwell >= 0.45) {
            const done = st.stopIndex + 1;
            st.stopIndex++;
            st.dwell = 0;
            if (st.stopIndex >= cfg.stops.length) {
              M.complete(cfg.payout, cfg.completeDetail || 'PROTECTION FEES COLLECTED');
              return;
            }
            this.spawnMarker(rt);
            if (G.showMessage) G.showMessage('Payment confirmed ' + done + '/' + cfg.stops.length + ' — next business marked', 2.6);
          }
        } else {
          st.dwell = 0;
          rt.hint = 'SLOW DOWN IN THE BUSINESS CONE';
          rt.sub = '';
        }
      } else {
        st.dwell = 0;
        rt.hint = 'FOLLOW THE YELLOW CONE TO ' + stop.label + ' · ' + Math.round(d) + 'm';
        rt.sub = 'PROTECTION RACKET ' + (st.stopIndex + 1) + '/' + cfg.stops.length + ' · $100 A WEEK';
      }
    }
  };

  // Protection Racket 3. Shahed-136 strikes on two-time deadbeats.
  function makeShahedStrikeMesh() {
    const g = new THREE.Group();
    g.name = 'MissionShahed136';
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([
      -3.4, 0, -2.5, 3.4, 0, -2.5, 0, 0, 3.6
    ], 3));
    wingGeo.setIndex([0, 1, 2]);
    wingGeo.computeVertexNormals();
    const wing = new THREE.Mesh(wingGeo, new THREE.MeshLambertMaterial({
      color: 0x70797a, side: THREE.DoubleSide, flatShading: true
    }));
    g.add(wing);
    addBox(g, 0.62, 0.38, 4.8, lam(0x3f484a), 0, 0.08, 0.15);
    addBox(g, 0.28, 0.16, 2.2, lam(0x9a8f72), 0, 0.3, 0.55);
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 1.2, 8), lam(0x242b2d));
    engine.rotation.x = Math.PI / 2;
    engine.position.set(0, 0.02, -2.35);
    g.add(engine);
    [-1, 1].forEach(function (side) {
      const fin = addBox(g, 0.1, 0.85, 1.1, lam(0x3f484a), side * 1.15, 0.42, -1.95);
      fin.rotation.z = side * 0.16;
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 5, 4),
        new THREE.MeshBasicMaterial({ color: side < 0 ? 0xe64b43 : 0x66dd88 }));
      lamp.position.set(side * 3.0, 0.08, -1.9);
      g.add(lamp);
      addBox(g, 1.05, 0.02, 0.38, lam(0xf2efe4), side * 1.55, 0.04, 0.7, 0, Math.PI / 2, 0);
      addBox(g, 1.05, 0.02, 0.12, lam(0x2149a8), side * 1.55, 0.045, 0.61, 0, Math.PI / 2, 0);
      addBox(g, 1.05, 0.02, 0.12, lam(0xc23a2f), side * 1.55, 0.045, 0.79, 0, Math.PI / 2, 0);
    });
    g.scale.setScalar(1.25);
    return g;
  }

  Handlers['racket-strike'] = {
    setup(rt, cfg) {
      spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      enterMissionVehicle(rt, cfg.vehiclePose);
      rt.racketStrike = {
        targetIndex: 0, dwell: 0, marker: null, drones: [],
        phase: 'drive', completeTimer: 0, strikeTarget: null
      };
      this.spawnTargetMarker(rt);
      rt.objectiveText = 'Drive to the deadbeat business and hold in the strike cone to order a Shahed-136 attack.';
      rt.hint = 'FOLLOW THE RED CONE TO THE DEADBEAT';
      rt.sub = 'TWO PAYMENTS MISSED · SHAHED-136 ON STANDBY';
    },
    spawnTargetMarker(rt) {
      const cfg = rt.cfg, st = rt.racketStrike, t = cfg.targets[st.targetIndex];
      if (st.marker) { M.removeRtMarker(rt, st.marker); st.marker = null; }
      if (!t) return;
      st.marker = M.createMarker({
        x: t.x, z: t.z, yMode: 'ground', ringOuter: 2.8, beamHeight: 24,
        color: 0xff3b2f, name: 'ShahedTargetCone'
      }, rt);
    },
    launchDrone(rt, target) {
      const st = rt.racketStrike;
      const drone = makeShahedStrikeMesh();
      const gy = groundOrWaterY(target.strikeX, target.strikeZ);
      const from = {
        x: target.strikeX - 120 + (Math.random() - 0.5) * 30,
        y: gy + 74 + Math.random() * 18,
        z: target.strikeZ - 95 + (Math.random() - 0.5) * 30
      };
      const to = { x: target.strikeX, y: gy + 3.2, z: target.strikeZ };
      drone.position.set(from.x, from.y, from.z);
      drone.lookAt(to.x, to.y, to.z);
      M.scene.add(drone);
      rt.objects.push(drone);
      st.drones.push({
        mesh: drone, from: from, to: to, age: 0, dur: 2.1, target: target,
        struck: false
      });
      st.phase = 'strike';
      if (CC.Game.showMessage) CC.Game.showMessage('SHAHED-136 INBOUND — clear the area!', 2.8);
    },
    update(rt, dt, v) {
      const cfg = rt.cfg, st = rt.racketStrike;
      if (!st) return;
      const G = CC.Game;
      const rec = rt.vehicle, car = rec && rec.obj;
      // Animate strikes even while the player repositions.
      for (let i = st.drones.length - 1; i >= 0; i--) {
        const d = st.drones[i];
        d.age += dt;
        const k = clamp(d.age / d.dur, 0, 1);
        const e = k * k * (3 - 2 * k);
        d.mesh.position.set(
          lerp(d.from.x, d.to.x, e),
          lerp(d.from.y, d.to.y, e) + Math.sin(k * Math.PI) * 6,
          lerp(d.from.z, d.to.z, e)
        );
        d.mesh.lookAt(d.to.x, d.to.y, d.to.z);
        if (!d.struck && k >= 1) {
          d.struck = true;
          d.mesh.visible = false;
          M.spawnBoom(d.to.x, d.to.y, d.to.z, 16, 'structure');
          if (CC.Audio && CC.Audio.explosion) CC.Audio.explosion();
          st.struckCount = (st.struckCount || 0) + 1;
          if (G && G.showMessage) G.showMessage('SHAHED-136 IMPACT — ' + d.target.label.split('·')[0].trim() + ' hit!', 3.2);
          st.targetDone = true;
        }
        if (d.age > d.dur + 0.15) {
          if (d.mesh.parent) d.mesh.parent.remove(d.mesh);
          const oi = rt.objects.indexOf(d.mesh);
          if (oi >= 0) rt.objects.splice(oi, 1);
          st.drones.splice(i, 1);
        }
      }
      if (st.phase === 'strike') {
        rt.nav = st.strikeTarget ? { x: st.strikeTarget.strikeX, z: st.strikeTarget.strikeZ, label: 'SHAHED-136 IMPACT' } : null;
        rt.hint = 'SHAHED-136 INBOUND — CLEAR THE AREA';
        rt.sub = 'STRIKE IN PROGRESS';
        if (st.targetDone) {
          st.targetDone = false;
          st.phase = 'aftermath';
          st.completeTimer = 0.9;
          st.targetIndex++;
          if (st.marker) { M.removeRtMarker(rt, st.marker); st.marker = null; }
        }
        return;
      }
      if (st.phase === 'aftermath') {
        st.completeTimer -= dt;
        if (st.completeTimer <= 0) {
          if (st.targetIndex >= cfg.targets.length) {
            M.complete(cfg.payout, cfg.completeDetail || 'ALL SHAHED-136 STRIKES CONFIRMED');
            return;
          }
          st.phase = 'drive';
          st.dwell = 0;
          this.spawnTargetMarker(rt);
          if (G.showMessage) G.showMessage('Strike confirmed — next deadbeat business marked', 2.8);
        }
        return;
      }
      const target = cfg.targets[st.targetIndex];
      if (!target || !car) return;
      const inCar = G.activeKey === rec.key && v === car;
      const d = dist2D(car.pos, target);
      rt.nav = { x: target.x, z: target.z, label: target.label };
      rt.blips = [{ x: target.x, z: target.z, color: '#ff3b2f', size: 10 }];
      rt.objectiveText = 'Order a Shahed-136 strike on ' + target.label + ' (' + (st.targetIndex + 1) + '/' + cfg.targets.length + ').';
      if (!inCar) {
        rt.hint = 'GET BACK IN THE ' + (cfg.vehicleName || 'COMMAND SEDAN');
        rt.sub = '';
        return;
      }
      const spd = Math.abs(car.speed || 0);
      if (d < cfg.stopRadius) {
        if (spd <= cfg.maxSpeed) {
          st.dwell += dt;
          rt.hint = 'HOLD IN THE RED CONE TO DESIGNATE THE SHAHED-136 STRIKE';
          rt.sub = 'TARGETING ' + target.label.split('·')[0].trim() + ' — ' + st.dwell.toFixed(1) + 's';
          if (st.dwell >= (cfg.strikeDelay || 1.1)) {
            st.dwell = 0;
            st.strikeTarget = target;
            st.targetDone = false;
            this.launchDrone(rt, target);
          }
        } else {
          st.dwell = 0;
          rt.hint = 'SLOW DOWN IN THE RED STRIKE CONE';
          rt.sub = '';
        }
      } else {
        st.dwell = 0;
        rt.hint = 'FOLLOW THE RED CONE TO ' + target.label.split('·')[0].trim() + ' · ' + Math.round(d) + 'm';
        rt.sub = 'SHAHED-136 STANDBY · ' + (st.targetIndex + 1) + '/' + cfg.targets.length + ' DEADBEATS';
      }
    }
  };

  /* ------------------------------------------------------------------ */
  /* AP-01: Lap of Shame — go-kart demolition race                       */
  /* ------------------------------------------------------------------ */
  Handlers['ap-kart-race'] = {
    setup(rt, cfg) {
      const G = CC.Game, P = CC.AmusementParkPSX;
      const start = cfg.startPed || { x: -286.5, z: -235.2, h: -1.89 };
      G.selectVehicle('pedestrian', { x: start.x, z: start.z, h: start.h, s: 0 });
      const pk = P && P.state && P.state.playerKart;
      const st = rt.apKart = {
        phase: 'board', health: 1, hitCooldown: 0, playerLap: 0,
        aiKarts: [], aiLaps: [], prevAIU: [], finished: false
      };
      rt.meter = { label: 'KART HEALTH: 100%', value: 1, color: '#52c462' };
      rt.nav = pk ? { x: pk.pitX, z: pk.pitZ, label: 'GO-KART PIT BAY' } : null;
      rt.blips = pk ? [{ x: pk.pitX, z: pk.pitZ, color: '#ffd500', size: 9.5 }] : [];
      rt.objectiveText = 'Press E at the parked go-kart in the pit bay to start the 3-lap race.';
      rt.hint = 'GO TO THE GO-KART PIT BAY';
      rt.sub = 'LAP OF SHAME · 4 HOSTILE AI KARTS';
      void st;
    },
    startRace(rt) {
      const P = CC.AmusementParkPSX, G = CC.Game, st = rt.apKart;
      if (!P || !P.beginMissionKartRace || !P.state.track) {
        M.fail('KARTS UNAVAILABLE', 'The go-kart circuit could not be started.');
        return;
      }
      P.beginMissionKartRace({ aggro: true });
      const pk = P.state.playerKart;
      st.phase = 'race';
      st.health = 1; st.hitCooldown = 0; st.playerLap = 0; st.finished = false;
      st.aiKarts = P.state.karts.filter(function (k) { return !k.isPlayer; });
      st.aiLaps = st.aiKarts.map(function () { return 0; });
      st.prevAIU = st.aiKarts.map(function (k) { return k.u; });
      const ped = G.vehicles.pedestrian;
      if (ped && pk) {
        ped.pos.copy(pk.pos);
        ped.heading = pk.heading;
        ped.setVisible(false);
      }
      missionMsg('GO-KART RACE — 3 LAPS · TAKE THE LEAD!', 2.6);
    },
    handleKey(rt, k) {
      const st = rt.apKart;
      if (!st) return false;
      if (st.phase === 'race') return k === 'e';
      if (st.phase !== 'board' || k !== 'e') return false;
      const G = CC.Game, P = CC.AmusementParkPSX;
      const pk = P && P.state && P.state.playerKart;
      const ped = G.vehicles.pedestrian;
      if (!pk || !ped) return false;
      if (distPts(ped.pos.x, ped.pos.z, pk.pitX, pk.pitZ) > 7.5) return false;
      this.startRace(rt);
      return true;
    },
    applyInput(rt, input) {
      const st = rt.apKart;
      if (!st || st.phase !== 'race') return;
      input.throttle = 0; input.steer = 0; input.handbrake = true;
      input.boost = false; input.jump = false; input.dive = false;
    },
    update(rt, dt, v) {
      const st = rt.apKart, G = CC.Game, P = CC.AmusementParkPSX, cfg = rt.cfg;
      if (!st) return;
      const pk = P && P.state && P.state.playerKart;
      if (!pk) return;
      if (st.phase === 'board') {
        const ped = G.vehicles.pedestrian;
        const d = ped ? distPts(ped.pos.x, ped.pos.z, pk.pitX, pk.pitZ) : 999;
        rt.nav = { x: pk.pitX, z: pk.pitZ, label: 'GO-KART PIT BAY' };
        rt.blips = [{ x: pk.pitX, z: pk.pitZ, color: '#ffd500', size: 9.5 }];
        rt.hint = d < 7.5 ? 'E / R3 • START THE 3-LAP GO-KART RACE' : 'GO TO THE GO-KART PIT BAY · ' + Math.round(d) + 'm';
        rt.sub = 'LAP OF SHAME · 4 HOSTILE AI KARTS';
        if (G.activeKey === 'pedestrian' && d < 7.5 && M.consumeSpaceEdge()) this.startRace(rt);
        return;
      }
      if (st.phase !== 'race') return;
      const keys = G.keys || {};
      let thr = 0, steer = 0;
      if (keys.w || keys.arrowup) thr += 1;
      if (keys.s || keys.arrowdown) thr -= 1;
      if (keys.d || keys.arrowright) steer += 1;
      if (keys.a || keys.arrowleft) steer -= 1;
      const pads = rawPads();
      if (pads[0]) {
        const pad = pads[0];
        if (padBtn(pad, 7)) thr += padVal(pad, 7) || 1;
        if (padBtn(pad, 6)) thr -= padVal(pad, 6) || 1;
        if (pad.axes && pad.axes[0]) steer += Math.abs(pad.axes[0]) > 0.16 ? pad.axes[0] : 0;
      }
      P.state.missionKartControl = {
        throttle: clamp(thr, -1, 1),
        steer: clamp(steer, -1, 1),
        brake: !!keys[' ']
      };
      const ped = G.vehicles.pedestrian;
      if (ped) {
        ped.pos.copy(pk.pos);
        ped.heading = pk.heading;
        if (ped.group && ped.group.visible) ped.setVisible(false);
      }
      // Track rival laps from their wrapped track parameter.
      for (let i = 0; i < st.aiKarts.length; i++) {
        const k = st.aiKarts[i];
        const prev = st.prevAIU[i];
        if (prev > 0.75 && k.u < 0.25) st.aiLaps[i] = (st.aiLaps[i] || 0) + 1;
        st.prevAIU[i] = k.u;
      }
      if ((pk.lap || 0) > st.playerLap) {
        st.playerLap = pk.lap;
        if (st.playerLap < 3) missionMsg('LAP ' + st.playerLap + '/3', 1.5);
      }
      // Bump damage when aggressive karts reach the player.
      st.hitCooldown = Math.max(0, st.hitCooldown - dt);
      if (st.hitCooldown <= 0) {
        for (let i = 0; i < st.aiKarts.length; i++) {
          const k = st.aiKarts[i];
          const d = pk.pos.distanceTo(k.pos);
          if (d < 1.85) {
            st.hitCooldown = 0.5;
            st.health = Math.max(0, st.health - (0.045 + Math.random() * 0.025));
            pk.speed *= 0.83;
            if (CC.World && CC.World.particles) {
              CC.World.particles.spawn(pk.pos.x, pk.pos.y + 0.5, pk.pos.z, 5, 0xffb04a, 0.55, { spread: 0.35, rise: 0.5, life: 0.35 });
            }
            missionMsg('KART HIT — HEALTH ' + Math.round(st.health * 100) + '%', 0.9);
            break;
          }
        }
      }
      rt.meter = {
        label: 'KART HEALTH: ' + Math.round(st.health * 100) + '%',
        value: st.health,
        color: st.health > 0.5 ? '#52c462' : (st.health > 0.25 ? '#ffb347' : '#ff4b3e')
      };
      rt.nav = null; rt.blips = [];
      rt.objectiveText = 'Win the 3-lap go-kart race against 4 hostile karts while keeping the kart above 25% health.';
      let rank = 1;
      const playerProg = (pk.lap || 0) + pk.u;
      let rivalWon = false;
      for (let i = 0; i < st.aiKarts.length; i++) {
        const prog = (st.aiLaps[i] || 0) + st.aiKarts[i].u;
        if (prog > playerProg) rank++;
        if ((st.aiLaps[i] || 0) >= 3) rivalWon = true;
      }
      rt.hint = (thr > 0 ? 'W / UP THROTTLE' : 'W / UP TO ACCELERATE') +
        ' · A/D STEER · LAP ' + Math.min(3, st.playerLap + 1) + '/3';
      rt.sub = 'POSITION ' + rank + '/5 · 3 LAPS · KEEP HEALTH ABOVE 25%';
      if (st.health <= 0.25 + 1e-6) {
        M.fail('KART DESTROYED', 'Your go-kart dropped below 25% health.');
        return;
      }
      if (rivalWon && (pk.lap || 0) < 3) {
        M.fail('RACE LOST', 'A rival kart crossed the finish line first.');
        return;
      }
      if ((pk.lap || 0) >= 3 && !st.finished) {
        st.finished = true;
        if (rank === 1) {
          if (G) G.unlockedGoKart = true;
          M.complete(cfg.payout, '3 LAPS WON · GO-KART ADDED TO GARAGE');
        } else {
          M.fail('RACE LOST', 'You finished ' + rank + 'rd — only 1st place counts.');
        }
      }
    },
    cleanup(rt) {
      const P = CC.AmusementParkPSX, G = CC.Game;
      if (P && P.stopMissionKartRace) {
        try { P.stopMissionKartRace(); } catch (e) {}
      }
      const ped = G && G.vehicles && G.vehicles.pedestrian;
      if (ped) {
        const s = (rt.cfg && rt.cfg.startPed) || { x: -286.5, z: -235.2, h: -1.89 };
        try { ped.setPose(s.x, s.z, s.h, 0); } catch (e) {}
        ped.setVisible(!G.activeKey || G.activeKey === 'pedestrian');
      }
    }
  };

  /* ------------------------------------------------------------------ */
  /* AP-02: Midway Mayhem — clear ride perches and jam the calliope      */
  /* ------------------------------------------------------------------ */
  Handlers['ap-midway-mayhem'] = {
    spawnPerch(rt, x, z, groupTag, yOff) {
      const st = rt.apMidway;
      return spawnMissionEnemy(rt, {
        x: x, z: z, yOffset: yOff == null ? 0.55 : yOff,
        role: 'gang', mode: 'static', shoot: true,
        faceRange: 70, fireRange: 44, fireInterval: 1.6,
        hitChance: 0.085, damage: 4, hp: 2,
        canShoot: function (ai, player) {
          if (!player || !player.pos) return false;
          if (st.phase !== 'tilt' && st.phase !== 'ferris') return false;
          const d = Math.hypot(player.pos.x - ai.x, player.pos.z - ai.z);
          return st.phase === groupTag || d < 17;
        },
        onDown: function (ped, ai) {
          st.kills++;
          ai.groupTag = groupTag;
          const N = CC.NPCSystem;
          if (N && N.setWantedStars) {
            N.setWantedStars(Math.min(4, Math.max(1, st.kills)));
            rt.appliedWanted = true;
          }
          missionMsg('Ride sniper down (' + st.kills + '/4)', 1.6);
        }
      });
    },
    setup(rt, cfg) {
      const G = CC.Game;
      installMissionPedTrace(rt);
      const start = cfg.startPed || { x: -209, z: -250, h: -Math.PI / 2 };
      G.selectVehicle('pedestrian', { x: start.x, z: start.z, h: start.h, s: 0 });
      const st = rt.apMidway = {
        phase: 'tilt', kills: 0, enemies: [], tiltGroup: [], ferrisGroup: [],
        calliopeJammed: false
      };
      rt.appliedWanted = true;
      st.marker = M.createMarker({
        x: -222, z: -250, yMode: 'ground', ringOuter: 2.7, beamHeight: 22,
        color: 0xff5b3d, name: 'MidwaySniperTarget'
      }, rt);
      // Tilt-A-Whirl platform perches.
      const tiltSpots = [[-221.5, -246.5], [-230.2, -253.6]];
      for (let i = 0; i < tiltSpots.length; i++) {
        const p = this.spawnPerch(rt, tiltSpots[i][0], tiltSpots[i][1], 'tilt', 0.75);
        if (p) { p._missionAI.groupTag = 'tilt'; st.tiltGroup.push(p); st.enemies.push(p); }
      }
      // Ferris Wheel gondola/station perches.
      const ferrisSpots = [[-254.5, -266.0], [-262.5, -272.5]];
      for (let i = 0; i < ferrisSpots.length; i++) {
        const p = this.spawnPerch(rt, ferrisSpots[i][0], ferrisSpots[i][1], 'ferris', 0.75);
        if (p) { p._missionAI.groupTag = 'ferris'; st.ferrisGroup.push(p); st.enemies.push(p); }
      }
      rt.cleanups.push(function () {
        const P = CC.AmusementParkPSX;
        if (P && P.setCalliopeJammed) P.setCalliopeJammed(false);
      });
      rt.objectiveText = 'Neutralize the gang snipers on the Tilt-A-Whirl platform.';
      rt.hint = 'CLEAR THE TILT-A-WHIRL SNIPERS';
      rt.sub = 'MIDWAY MAYHEM · 0/4 GANG NEUTRALIZED';
    },
    handleKey(rt, k) {
      const st = rt.apMidway;
      if (!st || k !== 'e' || st.phase !== 'calliope') return false;
      const ped = playerVehicle();
      if (!ped || !ped.pos) return false;
      if (distPts(ped.pos.x, ped.pos.z, -222, -266) > 6.5) return false;
      st.calliopeJammed = true;
      if (CC.AmusementParkPSX && CC.AmusementParkPSX.setCalliopeJammed) {
        CC.AmusementParkPSX.setCalliopeJammed(true);
      }
      const N = CC.NPCSystem;
      if (N && N.setWantedStars) N.setWantedStars(Math.max(N.wantedStars || 0, 4));
      st.phase = 'escape';
      if (st.marker) st.marker.setPosition(-207, -250);
      missionMsg('Calliope silenced — escape the park gate before 5 stars!', 3.0);
      return true;
    },
    update(rt, dt, v) {
      const st = rt.apMidway, cfg = rt.cfg, N = CC.NPCSystem;
      if (!st) return;
      const pv = v || playerVehicle();
      const ppos = pv && pv.pos ? pv.pos : { x: 0, z: 0 };
      const alive = function (arr) {
        let n = 0;
        for (let i = 0; i < arr.length; i++) {
          if (arr[i] && !arr[i]._crimeDown && (!arr[i]._missionAI || arr[i]._missionAI.alive)) n++;
        }
        return n;
      };
      const tiltAlive = alive(st.tiltGroup), ferrisAlive = alive(st.ferrisGroup);
      if (N && N.wantedStars >= 5) {
        M.fail('5-STAR LOCKDOWN', 'The wanted level reached 5 stars before you escaped the park.');
        return;
      }
      if (st.phase === 'tilt') {
        rt.nav = { x: -225, z: -250, label: 'TILT-A-WHIRL SNIPERS' };
        rt.blips = [{ x: -225, z: -250, color: '#ff5b3d', size: 9.5 }];
        rt.objectiveText = 'Neutralize the gang snipers on the Tilt-A-Whirl platform (' + (st.tiltGroup.length - tiltAlive) + '/2).';
        rt.hint = 'CLEAR THE TILT-A-WHIRL · REMAINING ' + tiltAlive;
        if (tiltAlive === 0) {
          st.phase = 'ferris';
          if (st.marker) st.marker.setPosition(-259, -269);
          missionMsg('Tilt-A-Whirl cleared — Ferris Wheel gondola snipers next!', 2.8);
        }
      } else if (st.phase === 'ferris') {
        rt.nav = { x: -259, z: -269, label: 'FERRIS WHEEL SNIPERS' };
        rt.blips = [{ x: -259, z: -269, color: '#ff5b3d', size: 9.5 }];
        rt.objectiveText = 'Neutralize the gang snipers on the Ferris Wheel (' + (st.ferrisGroup.length - ferrisAlive) + '/2).';
        rt.hint = 'CLEAR THE FERRIS WHEEL · REMAINING ' + ferrisAlive;
        if (ferrisAlive === 0) {
          st.phase = 'calliope';
          if (st.marker) st.marker.setPosition(-222, -266);
          missionMsg('Ferris Wheel cleared — reach the calliope wagon and jam it with E!', 3.0);
        }
      } else if (st.phase === 'calliope') {
        const d = distPts(ppos.x, ppos.z, -222, -266);
        rt.nav = { x: -222, z: -266, label: 'STEAM CALLIOPE' };
        rt.blips = [{ x: -222, z: -266, color: '#ff5b3d', size: 9.5 }];
        rt.objectiveText = 'Reach the steam calliope wagon at the midway and jam it with E.';
        rt.hint = d < 6.5 ? 'E / R3 • JAM THE CALLIOPE PIPES' : 'REACH THE STEAM CALLIOPE · ' + Math.round(d) + 'm';
      } else if (st.phase === 'escape') {
        const d = distPts(ppos.x, ppos.z, -207, -250);
        rt.nav = { x: -207, z: -250, label: 'PARK GATE ESCAPE' };
        rt.blips = [{ x: -207, z: -250, color: '#ffd500', size: 9.5 }];
        rt.objectiveText = 'Escape the park through the gate before the wanted level hits 5 stars.';
        rt.hint = 'ESCAPE THE PARK GATE · ' + Math.round(d) + 'm';
        if (d < 11) {
          M.complete(cfg.payout, 'RIDE PERCHES CLEARED · CALLIOPE SILENCED');
          return;
        }
      }
      rt.sub = 'MIDWAY MAYHEM · ' + st.kills + '/4 GANG NEUTRALIZED · ' + (N ? (N.wantedStars || 0) : 0) + '★ WANTED';
    },
    cleanup(rt) {
      const P = CC.AmusementParkPSX;
      if (P && P.setCalliopeJammed) {
        try { P.setCalliopeJammed(false); } catch (e) {}
      }
    }
  };

  /* ------------------------------------------------------------------ */
  /* AP-03: Fireworks Fiasco — mortar cart run under police fire         */
  /* ------------------------------------------------------------------ */
  Handlers['ap-fireworks-fiasco'] = {
    setup(rt, cfg) {
      const G = CC.Game;
      const start = cfg.startPed || { x: -298, z: -256.5, h: 0 };
      const rec = spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      G.selectVehicle('pedestrian', { x: start.x, z: start.z, h: start.h, s: 0 });
      const st = rt.apFireworks = {
        phase: 'board', health: 1, fireTimer: 2.0, bursts: 0, copsSpawned: false,
        dwell: 0, abandon: 0, pursuers: [], marker: null
      };
      rt.appliedWanted = true;
      rt.meter = { label: 'MORTAR CART INTEGRITY: 100%', value: 1, color: '#52c462' };
      st.marker = M.createMarker({
        x: cfg.drop.x, z: cfg.drop.z, yMode: 'ground', ringOuter: 2.8, beamHeight: 24,
        name: 'FireworksDropOff'
      }, rt);
      const car = rec && rec.obj;
      if (car) {
        const origCrash = car.registerCrash;
        const wrapped = function (impact) {
          if (origCrash) origCrash.call(car, impact);
          if (rt.phase === 'active' && st.phase !== 'passed') {
            st.health = Math.max(0, st.health - clamp((Number(impact) || 4) / 80, 0.04, 0.32));
            if (st.health <= 0 && !st.destroyed) {
              st.destroyed = true;
              M.fail('MORTAR CART DESTROYED', 'The fireworks cart was destroyed.');
            }
          }
        };
        car.registerCrash = wrapped;
        rt.cleanups.push(function () { if (car && car.registerCrash === wrapped) car.registerCrash = origCrash; });
      }
      rt.nav = { x: cfg.vehiclePose.x, z: cfg.vehiclePose.z, label: 'MORTAR CART' };
      rt.blips = [{ x: cfg.drop.x, z: cfg.drop.z, color: '#ffd500', size: 9.5 }];
      rt.objectiveText = 'Board the fireworks mortar cart at the rack and drive it out of the park.';
      rt.hint = 'E / R3 • BOARD THE MORTAR CART';
      rt.sub = 'FIREWORKS FIASCO · SLOW FRAGILE CART';
    },
    update(rt, dt, v) {
      const st = rt.apFireworks, cfg = rt.cfg, G = CC.Game, N = CC.NPCSystem, P = CC.AmusementParkPSX;
      if (!st) return;
      const rec = rt.vehicle, car = rec && rec.obj;
      if (!car) return;
      const inCar = G.activeKey === rec.key && v === car;
      if (st.phase === 'board') {
        const ped = G.vehicles.pedestrian;
        const d = ped ? distPts(ped.pos.x, ped.pos.z, car.pos.x, car.pos.z) : 999;
        rt.nav = { x: car.pos.x, z: car.pos.z, label: 'MORTAR CART' };
        rt.blips = [{ x: car.pos.x, z: car.pos.z, color: '#ffd500', size: 9.5 }];
        rt.hint = d < (cfg.boardRange || 8) ? 'E / R3 • BOARD THE MORTAR CART' : 'GET TO THE MORTAR CART · ' + Math.round(d) + 'm';
        if (inCar) {
          st.phase = 'drive';
          st.fireTimer = 2.2;
          missionMsg('Fireworks cart rolling — the rack is unstable, keep it moving!', 3.0);
        }
        return;
      }
      if (st.phase !== 'drive') return;
      if (!inCar) {
        st.abandon += dt;
        if (st.abandon > 30) {
          M.fail('CART ABANDONED', 'You left the mortar cart unattended for more than 30 seconds.');
          return;
        }
        rt.hint = 'GET BACK IN THE MORTAR CART — ' + Math.ceil(30 - st.abandon) + 's';
        rt.sub = 'FIREWORKS FIASCO · CART UNATTENDED';
      } else {
        st.abandon = 0;
      }
      // Slow, fragile custom handling: cap top speed while preserving physics.
      if (Math.abs(car.speed || 0) > 22) car.speed = Math.sign(car.speed) * 22;
      rt.meter = {
        label: 'MORTAR CART INTEGRITY: ' + Math.round(st.health * 100) + '%',
        value: st.health,
        color: st.health > 0.5 ? '#52c462' : (st.health > 0.25 ? '#ffb347' : '#ff4b3e')
      };
      const drop = cfg.drop;
      const d = distPts(car.pos.x, car.pos.z, drop.x, drop.z);
      rt.nav = { x: drop.x, z: drop.z, label: drop.label || 'BOARDWALK DROP-OFF' };
      rt.blips = [{ x: drop.x, z: drop.z, color: '#ffd500', size: 9.5 }];
      rt.objectiveText = 'Drive the mortar cart out through the park to the boardwalk drop-off without destroying it.';
      const spd = Math.abs(car.speed || 0);
      if (inCar) {
        if (d < drop.radius) {
          if (spd > 13) {
            st.dwell = 0;
            rt.hint = 'SLOW DOWN AT THE DROP-OFF';
          } else {
            st.dwell += dt;
            rt.hint = 'UNLOADING THE MORTAR RACK — ' + st.dwell.toFixed(1) + 's';
            if (st.dwell >= 0.7) {
              if (G) G.unlockedMortarCart = true;
              M.complete(cfg.payout, 'MORTAR RACK DELIVERED INTACT');
              return;
            }
          }
        } else {
          st.dwell = 0;
          rt.hint = 'DRIVE TO THE BOARDWALK DROP-OFF · ' + Math.round(d) + 'm';
        }
        // Accidental fireworks detonations.
        st.fireTimer -= dt;
        if (st.fireTimer <= 0 && P && P.triggerFireworkBurst) {
          st.fireTimer = 3.2 + Math.random() * 1.2;
          const fx = car.pos.x + (Math.random() - 0.5) * 34;
          const fz = car.pos.z + (Math.random() - 0.5) * 34;
          P.triggerFireworkBurst(fx, fz, { height: 11 + Math.random() * 9 });
          st.bursts++;
          const N2 = CC.NPCSystem;
          if (N2 && N2.setWantedStars) N2.setWantedStars(Math.min(3, Math.max(N2.wantedStars || 0, 2)));
          if (!st.copsSpawned) {
            st.copsSpawned = true;
            missionMsg('Fireworks detonating — police pursuit inbound!', 2.8);
            const spawnSeeds = [
              { x: -152, z: -250, h: -Math.PI / 2 },
              { x: -132, z: -252, h: -Math.PI / 2 }
            ];
            for (let i = 0; i < spawnSeeds.length; i++) {
              const s = spawnSeeds[i];
              const w = spawnRoadPursuer(rt, {
                key: 'car', color: 0xf1f3f0, variant: 'police',
                name: 'FireworksPolice' + i,
                anchors: [[s.x, s.z], [-215, -250]],
                mode: 'pursue', speed: 19, stopDistance: 5.5,
                spawn: s
              });
              if (w) st.pursuers.push(w);
            }
          }
        }
      }
      for (let i = 0; i < st.pursuers.length; i++) {
        const p = st.pursuers[i];
        if (p && p.update) p.update(dt, { x: car.pos.x, z: car.pos.z });
      }
      rt.sub = 'FIREWORKS FIASCO · ' + st.bursts + ' DETONATIONS · ' + (N ? (N.wantedStars || 0) : 0) + '★ WANTED';
      void st.marker;
    }
  };

  /* ------------------------------------------------------------------ */
  /* AP-04: Calliope Caper — disrupt or fake the coded melody            */
  /* ------------------------------------------------------------------ */
  Handlers['ap-calliope-caper'] = {
    setup(rt, cfg) {
      const G = CC.Game;
      installMissionPedTrace(rt);
      const start = cfg.startPed || { x: -230, z: -263, h: 1.8 };
      G.selectVehicle('pedestrian', { x: start.x, z: start.z, h: start.h, s: 0 });
      const st = rt.apCalliope = {
        phase: 'reach', jammed: false, signalTimer: 150, seqIndex: 0,
        seq: ['1', '2', '3', '4'], seqSuccess: false, bonus: 0,
        guardsDown: 0, captured: 0, marker: null, guards: []
      };
      st.marker = M.createMarker({
        x: -222, z: -266, yMode: 'ground', ringOuter: 2.6, beamHeight: 22,
        name: 'CalliopeWagonTarget'
      }, rt);
      // Two cartel guards patrol between the calliope and go-kart pit.
      const r1 = [[-234, -261], [-243, -255], [-252, -249], [-261, -245]];
      const r2 = [[-262, -247], [-252, -252], [-242, -258], [-234, -263]];
      [r1, r2].forEach(function (pts, i) {
        const startPt = pts[i];
        const ped = spawnMissionEnemy(rt, {
          x: startPt[0], z: startPt[1], role: 'gang', mode: 'patrol',
          points: pts.map(function (p) { return { x: p[0], z: p[1] }; }),
          speed: 2.1 + i * 0.12, pause: 0.5, shoot: true,
          faceRange: 55, fireRange: 30, fireInterval: 1.65,
          hitChance: 0.085, damage: 4, hp: 2, startWait: i * 0.5,
          onDown: function (pedDown) {
            st.guardsDown++;
            pedDown._missionHidden = true;
            pedDown.group.visible = false;
            missionMsg('Midway guard neutralized (' + st.guardsDown + '/2)', 1.6);
          }
        });
        if (ped) st.guards.push(ped);
      });
      rt.cleanups.push(function () {
        const P = CC.AmusementParkPSX;
        if (P && P.setCalliopeJammed) P.setCalliopeJammed(false);
      });
      rt.objectiveText = 'Reach the steam calliope wagon and jam the coded melody before it finishes broadcasting.';
      rt.hint = 'REACH THE STEAM CALLIOPE';
      rt.sub = 'CALLIOPE CAPER · CODED MELODY ' + Math.ceil(st.signalTimer) + 's';
    },
    jamPipes(rt, fake) {
      const st = rt.apCalliope;
      if (!st || st.jammed) return;
      st.jammed = true;
      st.seqSuccess = !!fake;
      if (fake) st.bonus = 200;
      if (CC.AmusementParkPSX && CC.AmusementParkPSX.setCalliopeJammed) {
        CC.AmusementParkPSX.setCalliopeJammed(true);
      }
      st.phase = 'escape';
      if (st.marker) st.marker.setPosition(-207, -250);
      missionMsg(fake ? 'Fake signal sent — calliope silenced! +$200 bonus' :
        'Calliope pipes jammed — escape the park gate!', 3.0);
    },
    handleKey(rt, k) {
      const st = rt.apCalliope;
      if (!st || st.phase !== 'reach') return false;
      const pv = playerVehicle();
      if (!pv || !pv.pos) return false;
      const d = distPts(pv.pos.x, pv.pos.z, -222, -266);
      if (k === 'e') {
        if (d > 6.5) return false;
        this.jamPipes(rt, false);
        return true;
      }
      if (k === '1' || k === '2' || k === '3' || k === '4') {
        if (d > 7.5) return false;
        if (k === st.seq[st.seqIndex]) {
          st.seqIndex++;
          if (st.seqIndex >= st.seq.length) {
            this.jamPipes(rt, true);
          } else {
            missionMsg('Calliope note ' + k + ' matched (' + st.seqIndex + '/' + st.seq.length + ')', 1.2);
          }
        } else {
          st.seqIndex = (k === st.seq[0]) ? 1 : 0;
          missionMsg('Wrong note — sequence reset', 1.3);
        }
        return true;
      }
      return false;
    },
    update(rt, dt, v) {
      const st = rt.apCalliope, cfg = rt.cfg;
      if (!st) return;
      const pv = v || playerVehicle();
      const ppos = pv && pv.pos ? pv.pos : { x: 0, z: 0 };
      if (st.phase === 'reach') {
        st.signalTimer = Math.max(0, st.signalTimer - dt);
        if (st.signalTimer <= 0) {
          M.fail('SIGNAL SENT', 'The coded calliope melody finished broadcasting to the sleeper cells.');
          return;
        }
        const d = distPts(ppos.x, ppos.z, -222, -266);
        rt.nav = { x: -222, z: -266, label: 'STEAM CALLIOPE' };
        rt.blips = [{ x: -222, z: -266, color: '#ffd500', size: 9.5 }];
        rt.objectiveText = 'Reach the steam calliope wagon and jam the coded melody before the broadcast completes.';
        rt.hint = d < 6.5 ? 'E / R3 • JAM THE PIPES · OR MATCH 1-2-3-4 FOR A FAKE SIGNAL' : 'REACH THE STEAM CALLIOPE · ' + Math.round(d) + 'm';
        rt.sub = 'CALLIOPE CAPER · CODED MELODY ' + Math.ceil(st.signalTimer) + 's';
      } else if (st.phase === 'escape') {
        const d = distPts(ppos.x, ppos.z, -207, -250);
        rt.nav = { x: -207, z: -250, label: 'PARK GATE ESCAPE' };
        rt.blips = [{ x: -207, z: -250, color: '#ffd500', size: 9.5 }];
        rt.objectiveText = 'Escape through the park gate before the lock-down completes.';
        rt.hint = 'ESCAPE THE PARK GATE · ' + Math.round(d) + 'm';
        rt.sub = (st.seqSuccess ? 'FAKE SIGNAL SENT · +$200 BONUS' : 'CALLIOPE JAMMED') +
          ' · GUARDS ' + st.guardsDown + '/2';
        if (d < 11) {
          M.complete(cfg.payout + (st.bonus || 0),
            st.seqSuccess ? 'FAKE SIGNAL SENT · +$200 BONUS' : 'CALLIOPE SILENCED · ESCAPED');
          return;
        }
      }
      // Capture check while a live patrol guard is right on top of the player.
      let nearGuard = false;
      for (let i = 0; i < st.guards.length; i++) {
        const g = st.guards[i];
        if (!g || g._crimeDown || g.disposed) continue;
        if (distPts(ppos.x, ppos.z, g.position.x, g.position.z) < 2.25) { nearGuard = true; break; }
      }
      if (nearGuard) {
        st.captured += dt;
        if (st.captured > 2.0) {
          M.fail('CAPTURED', 'The midway cartel patrol grabbed you before you could escape.');
        }
      } else {
        st.captured = 0;
      }
    },
    cleanup(rt) {
      const P = CC.AmusementParkPSX;
      if (P && P.setCalliopeJammed) {
        try { P.setCalliopeJammed(false); } catch (e) {}
      }
    }
  };

  /* ------------------------------------------------------------------ */
  /* CM-01: Sandbag Sweep — silent rooftop emplacement clear             */
  /* ------------------------------------------------------------------ */
  Handlers['cm-sandbag-sweep'] = {
    setup(rt, cfg) {
      const G = CC.Game, C = CC.CartelWhiteHouse;
      installMissionPedTrace(rt);
      const start = cfg.startPed || { x: 577.52, z: -23.07, h: 2.92 };
      G.selectVehicle('pedestrian', { x: start.x, z: start.z, h: start.h, s: 0 });
      disableMansionFenceGap(rt, -55, 28, 4.6);
      const baseY = (C && C.state && C.state.baseY) || 3.2;
      const roofY = baseY + 12.9;
      const st = rt.cmSandbag = {
        phase: 'infil', emps: [], guards: [], empsDown: 0, shotsFired: false,
        entered: false, marker: null, exfilPoint: mansionPoint(-55, 28)
      };
      const roofSpots = [[-11, -34], [11, -34], [-11, -22], [11, -22]];
      for (let i = 0; i < roofSpots.length; i++) {
        const w = mansionPoint(roofSpots[i][0], roofSpots[i][1]);
        const ped = spawnMissionEnemy(rt, {
          x: w.x, z: w.z, fixedY: roofY, role: 'gang', mode: 'static',
          shoot: true, faceRange: 130, fireRange: 58, fireInterval: 1.65,
          hitChance: 0.075, damage: 4, hp: 2.3,
          canShoot: function (ai, player) {
            if (!player || !player.pos) return false;
            if (st.phase !== 'infil') return false;
            const l = mansionLocalOf(player.pos.x, player.pos.z);
            return st.shotsFired || (Math.abs(l.x) < 64 && Math.abs(l.z) < 64);
          },
          onDown: function () {
            st.empsDown++;
            missionMsg('Rooftop emplacement destroyed (' + st.empsDown + '/4)', 1.8);
          }
        });
        if (ped) { ped._missionAI.empIndex = i; st.emps.push(ped); }
      }
      // Courtyard / interior patrol guards. They are not targets; alerting or
      // shooting them fails the stealth objective.
      const guardRoutes = [
        [[-43, 22], [-33, 18], [-24, 10], [-30, 2], [-40, 8]],
        [[-15, 13], [-7, 6], [-9, 17], [-18, 20]]
      ];
      const self = this;
      guardRoutes.forEach(function (route, gi) {
        const pts = route.map(function (p) { return mansionPoint(p[0], p[1]); });
        const ped = spawnMissionEnemy(rt, {
          x: pts[0].x, z: pts[0].z, role: 'gang', mode: 'patrol',
          points: pts, speed: 1.85 + gi * 0.1, pause: 0.7, shoot: false,
          canShoot: function () { return false; }, hp: 2,
          onDown: function () {
            if (rt.phase === 'active' && st.phase === 'infil') {
              M.fail('ALARM RAISED', 'You opened fire on the interior patrol — the mansion locked down.');
            }
          }
        });
        if (ped) { ped._missionAI.interior = true; st.guards.push(ped); }
      });
      st.marker = M.createMarker({
        x: st.emps[0] ? st.emps[0].position.x : 540, z: st.emps[0] ? st.emps[0].position.z : -80,
        yMode: 'ground', ringOuter: 2.4, beamHeight: 18, color: 0xff5b3d, name: 'RooftopEmplacementTarget'
      }, rt);
      // Listening for player gunfire (gunners react once the first shot rings out).
      const W = CC.WeaponSystem;
      if (W && W.fire) {
        const origFire = W.fire;
        const wrapped = function () {
          const ok = origFire.apply(this, arguments);
          if (ok && rt.phase === 'active' && st.phase === 'infil') st.shotsFired = true;
          return ok;
        };
        W.fire = wrapped;
        rt.cleanups.push(function () { if (W.fire === wrapped) W.fire = origFire; });
      }
      rt.objectiveText = 'Neutralize all 4 rooftop machine-gun nests without alerting the interior patrol.';
      rt.hint = 'STAY OUT OF SENTRY SIGHT · 4 ROOFTOP NESTS';
      rt.sub = 'ROOFTOP NESTS 0/4 · INTERIOR PATROL UNAWARE';
      self._lastAlertReset = function () {};
    },
    update(rt, dt, v) {
      const st = rt.cmSandbag, cfg = rt.cfg, C = CC.CartelWhiteHouse;
      if (!st) return;
      if (C && C.state) {
        if (C.state.alert !== 'PEACEFUL') C.state.alert = 'PEACEFUL';
        C.state.alertTimer = 0; C.state.gunfireHeat = 0;
        C.state.cctvExposure = 0; C.state.cctvAlarmTimer = 0;
      }
      const pv = v || playerVehicle();
      const ppos = pv && pv.pos ? pv.pos : { x: 0, z: 0 };
      const playerLocal = mansionLocalOf(ppos.x, ppos.z);
      if (Math.abs(playerLocal.x) < 54 && Math.abs(playerLocal.z) < 54) st.entered = true;
      const liveEmps = st.emps.filter(function (p) { return p && !p._crimeDown && !p.disposed; });
      // Interior guard sight cones.
      for (let i = 0; i < st.guards.length; i++) {
        const g = st.guards[i];
        if (!g || g._crimeDown || g.disposed) continue;
        const dx = ppos.x - g.position.x, dz = ppos.z - g.position.z;
        const d = Math.hypot(dx, dz);
        let seen = false;
        if (d > 0.2 && d < 12.8) {
          const dot = (dx * Math.sin(g.heading || 0) + dz * Math.cos(g.heading || 0)) / d;
          if (dot > 0.42) seen = true;
        }
        if (seen) {
          g._seeTime = (g._seeTime || 0) + dt;
          if (g._seeTime > 0.75 && st.phase === 'infil') {
            M.fail('ALARM RAISED', 'A courtyard sentry spotted you — the mansion locked down.');
            return;
          }
        } else {
          g._seeTime = Math.max(0, (g._seeTime || 0) - dt * 1.5);
        }
      }
      if (st.phase === 'infil') {
        if (liveEmps.length === 0) {
          st.phase = 'exfil';
          if (st.marker) st.marker.setPosition(st.exfilPoint.x, st.exfilPoint.z);
          missionMsg('All 4 rooftop nests down — exfiltrate through the garden break!', 3.0);
        } else {
          let near = liveEmps[0], nd = Infinity;
          for (let i = 0; i < liveEmps.length; i++) {
            const d = Math.hypot(liveEmps[i].position.x - ppos.x, liveEmps[i].position.z - ppos.z);
            if (d < nd) { nd = d; near = liveEmps[i]; }
          }
          if (st.marker) st.marker.setPosition(near.position.x, near.position.z);
          rt.nav = { x: near.position.x, z: near.position.z, label: 'ROOFTOP EMPLACEMENT' };
          rt.blips = liveEmps.map(function (p) { return { x: p.position.x, z: p.position.z, color: '#ff5b3d', size: 8.5 }; });
          rt.objectiveText = 'Neutralize all 4 rooftop machine-gun nests without alerting the interior patrol.';
          rt.hint = (st.shotsFired ? 'ROOFTOP GUNS ALERT — ' : 'TAKE DOWN THE ROOFTOP NESTS — ') +
            (st.empsDown) + '/4 · NEAREST ' + Math.round(nd) + 'm';
          rt.sub = 'ROOFTOP NESTS ' + st.empsDown + '/4 · INTERIOR PATROL UNAWARE';
        }
      } else if (st.phase === 'exfil') {
        const d = distPts(ppos.x, ppos.z, st.exfilPoint.x, st.exfilPoint.z);
        rt.nav = { x: st.exfilPoint.x, z: st.exfilPoint.z, label: 'GARDEN FENCE BREAK' };
        rt.blips = [{ x: st.exfilPoint.x, z: st.exfilPoint.z, color: '#ffd500', size: 9.5 }];
        rt.objectiveText = 'Exfiltrate through the garden fence break before backup arrives.';
        if (!st.entered) {
          rt.hint = 'ENTER THE COMPOUND THROUGH THE GARDEN BREAK FIRST';
          rt.sub = '4/4 ROOFTOP NESTS DESTROYED · ENTER AND EXFIL';
        } else {
          rt.hint = 'EXIT THROUGH THE GARDEN BREAK · ' + Math.round(d) + 'm';
          rt.sub = '4/4 ROOFTOP NESTS DESTROYED · EXFIL NOW';
        }
        if (st.entered && d < 6.5) {
          if (CC.Game) CC.Game.unlockedSilencedPistol = true;
          M.complete(cfg.payout, '4/4 ROOFTOP NESTS CLEARED · SILENT EXFIL');
        }
      }
    }
  };

  /* ------------------------------------------------------------------ */
  /* CM-02: Protection Racket — coastwide collection + mansion drop-off  */
  /* ------------------------------------------------------------------ */
  Handlers['cm-protection-racket'] = {
    setup(rt, cfg) {
      spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      enterMissionVehicle(rt, cfg.vehiclePose);
      const st = rt.cmRacket = {
        phase: 'stops', index: 0, collected: 0, dwell: 0, dwellNeed: 0.7,
        reactionShown: [], marker: null, fee: 0
      };
      st.marker = M.createMarker({
        x: cfg.stops[0].x, z: cfg.stops[0].z, yMode: 'ground',
        ringOuter: 2.6, beamHeight: 21, name: 'ProtectionRoundStop'
      }, rt);
      rt.objectiveText = 'Collect the $100 weekly protection fee from ' + cfg.stops[0].label + '.';
      rt.hint = 'FOLLOW THE YELLOW CONE TO ' + cfg.stops[0].label;
      rt.sub = 'COASTWIDE COLLECTION · 0/5 BUSINESSES · $0';
    },
    update(rt, dt, v) {
      const st = rt.cmRacket, cfg = rt.cfg, G = CC.Game, N = CC.NPCSystem;
      if (!st) return;
      const rec = rt.vehicle, car = rec && rec.obj;
      if (!car) return;
      const inCar = G.activeKey === rec.key && v === car;
      if (st.phase === 'stops') {
        const stop = cfg.stops[st.index];
        if (!stop) return;
        const d = distPts(car.pos.x, car.pos.z, stop.x, stop.z);
        rt.nav = { x: stop.x, z: stop.z, label: stop.label };
        rt.blips = [{ x: stop.x, z: stop.z, color: '#ffd500', size: 9.5 }];
        rt.objectiveText = 'Collect the $100 weekly protection fee from ' + stop.label +
          ' (' + (st.index + 1) + '/' + cfg.stops.length + ').';
        if (!inCar) {
          rt.hint = 'GET BACK IN THE COLLECTIONS SEDAN';
          rt.sub = '';
          return;
        }
        const spd = Math.abs(car.speed || 0);
        if (d < cfg.stopRadius) {
          if (!st.reactionShown[st.index]) {
            st.reactionShown[st.index] = true;
            if (stop.reaction === 'pays') {
              st.dwellNeed = 0.7;
              missionMsg(stop.label + ' pays the $100 weekly fee.', 2.4);
            } else if (stop.reaction === 'short') {
              st.dwellNeed = 1.6;
              missionMsg(stop.label + ' tries to short-change you — hold in the cone to insist on $100.', 2.8);
            } else if (stop.reaction === 'cops') {
              st.dwellNeed = 1.0;
              if (N && N.setWantedStars) N.setWantedStars(Math.max(N.wantedStars || 0, 1));
              rt.appliedWanted = true;
              missionMsg(stop.label + ' called the cops! Take the $100 and move.', 2.8);
            } else {
              st.dwellNeed = 1.8;
              missionMsg(stop.label + ' refuses to pay — stay in the cone to persuade them.', 2.8);
            }
          }
          if (spd <= cfg.maxSpeed) {
            st.dwell += dt;
            rt.hint = st.dwell < st.dwellNeed
              ? 'HOLD IN THE CONE — COLLECTING FROM ' + stop.label
              : 'COLLECTING $100';
            rt.sub = 'COLLECTING $100 FROM ' + stop.label + ' — ' + st.dwell.toFixed(1) + 's';
            if (st.dwell >= st.dwellNeed) {
              st.collected += 100;
              st.index++;
              st.dwell = 0;
              if (st.index >= cfg.stops.length) {
                st.phase = 'dropoff';
                if (st.marker) { M.removeRtMarker(rt, st.marker); st.marker = null; }
                const dop = cfg.dropoff;
                st.marker = M.createMarker({
                  x: dop.x, z: dop.z, yMode: 'ground', ringOuter: 3.2,
                  beamHeight: 26, color: 0xffb347, name: 'ProtectionDropoff'
                }, rt);
                missionMsg('$500 collected — deliver the envelope to the Cartel mansion drop-off!', 3.2);
              } else {
                const next = cfg.stops[st.index];
                if (st.marker) st.marker.setPosition(next.x, next.z);
                st.reactionShown[st.index] = false;
                missionMsg(stop.label + ' paid $100 — next: ' + next.label, 2.6);
              }
            }
          } else {
            st.dwell = 0;
            rt.hint = 'SLOW DOWN IN THE BUSINESS CONE';
            rt.sub = '';
          }
        } else {
          st.dwell = 0;
          rt.hint = 'FOLLOW THE YELLOW CONE TO ' + stop.label + ' · ' + Math.round(d) + 'm';
          rt.sub = 'COASTWIDE COLLECTION · ' + st.index + '/' + cfg.stops.length +
            ' BUSINESSES · $' + st.collected;
        }
      } else if (st.phase === 'dropoff') {
        const dop = cfg.dropoff;
        const d = distPts(car.pos.x, car.pos.z, dop.x, dop.z);
        rt.nav = { x: dop.x, z: dop.z, label: dop.label };
        rt.blips = [{ x: dop.x, z: dop.z, color: '#ffb347', size: 9.5 }];
        rt.objectiveText = 'Deliver the $500 protection envelope to the Cartel mansion drop-off.';
        if (!inCar) {
          rt.hint = 'GET BACK IN THE COLLECTIONS SEDAN';
          return;
        }
        const spd = Math.abs(car.speed || 0);
        if (d < dop.radius) {
          if (spd > 10) {
            rt.hint = 'SLOW DOWN AT THE MANSION DROP-OFF';
          } else {
            st.dwell += dt;
            rt.hint = 'GUARDS FRISKING THE ENVELOPE — ' + st.dwell.toFixed(1) + 's';
            rt.sub = 'MANSION DROP-OFF · $' + st.collected + ' COLLECTED';
            if (st.dwell >= 0.85) {
              const fee = st.collected > 400 ? Math.round(st.collected * 0.2) : 0;
              const net = st.collected - fee;
              if (net < 200) {
                M.fail('DELIVERY SHORT', 'You delivered less than $200 to the mansion.');
                return;
              }
              M.complete(net, '5/5 FEES · $' + fee + ' GUARD PROCESSING FEE · $' + net + ' NET');
            }
          }
        } else {
          st.dwell = 0;
          rt.hint = 'DELIVER TO THE MANSION DROP-OFF · ' + Math.round(d) + 'm';
          rt.sub = 'ENVELOPE $' + st.collected + ' · 20% PROCESSING FEE IF OVER $400';
        }
      }
    }
  };

  /* ------------------------------------------------------------------ */
  /* CM-03: Ballroom Blitz — invitation, bug plant, quiet exit           */
  /* ------------------------------------------------------------------ */
  Handlers['cm-ballroom-blitz'] = {
    setup(rt, cfg) {
      const G = CC.Game, C = CC.CartelWhiteHouse;
      const start = cfg.startPed || { x: 564.47, z: -111.06, h: 3.803 };
      G.selectVehicle('pedestrian', { x: start.x, z: start.z, h: start.h, s: 0 });
      const st = rt.cmBallroom = {
        phase: 'invite', invited: false, planting: 0, plantingActive: false,
        planted: false, alertCount: 0, guards: [], guest: null,
        marker: null, deviceProp: null
      };
      st.guest = spawnMissionEnemy(rt, {
        x: cfg.guest.x, z: cfg.guest.z, role: 'patron', mode: 'static',
        shoot: false, canShoot: function () { return false; },
        hp: 999, fixedY: surfaceY(cfg.guest.x, cfg.guest.z, 'pedestrian') + 0.02
      });
      st.marker = M.createMarker({
        x: cfg.guest.x, z: cfg.guest.z, yMode: 'ground',
        ringOuter: 2.2, beamHeight: 17, color: 0xff7ad8, name: 'BallroomObjective'
      }, rt);
      const routes = [
        [[24, -7], [39, -7], [39, -3], [24, -3]],
        [[42, -11], [47, -2], [43, 6], [39, -6]],
        [[20, -9], [19, 2], [30, 4], [22, -4]]
      ];
      for (let i = 0; i < routes.length; i++) {
        const pts = routes[i].map(function (p) { return mansionPoint(p[0], p[1]); });
        const ped = spawnMissionEnemy(rt, {
          x: pts[0].x, z: pts[0].z, role: 'gang', mode: 'patrol',
          points: pts, speed: 1.75 + i * 0.1, pause: 0.7,
          shoot: false, canShoot: function () { return false; }, hp: 2,
          fixedY: surfaceY(pts[0].x, pts[0].z, 'pedestrian') + 0.02
        });
        if (ped) st.guards.push(ped);
      }
      rt.objectiveText = 'Take an invitation from the guest outside the ballroom.';
      rt.hint = 'FIND THE BALLROOM GUEST · E TO TAKE THE INVITATION';
      rt.sub = 'BALLROOM BLITZ · ALERTS 0/2';
      void C;
    },
    takeInvite(rt) {
      const st = rt.cmBallroom;
      if (!st || st.phase !== 'invite') return;
      st.invited = true;
      st.phase = 'plant';
      if (st.guest) { st.guest._missionHidden = true; st.guest.group.visible = false; }
      if (st.marker) st.marker.setPosition(rt.cfg.device.x, rt.cfg.device.z);
      missionMsg('Invitation taken — plant the listening device on the ballroom main table.', 3.0);
    },
    takedown(rt, guard) {
      if (!guard || guard._crimeDown) return false;
      guard._crimeDown = true;
      guard._crimeReported = true;
      guard._missionHidden = true;
      if (guard._missionAI) guard._missionAI.alive = false;
      guard.group.visible = false;
      missionMsg('Guard silently taken down.', 1.8);
      return true;
    },
    handleKey(rt, k) {
      const st = rt.cmBallroom, cfg = rt.cfg, G = CC.Game;
      if (!st || k !== 'e') return false;
      const ped = G.vehicles.pedestrian;
      if (!ped || !ped.pos) return false;
      // Silent takedown of a nearby guard first.
      for (let i = 0; i < st.guards.length; i++) {
        const g = st.guards[i];
        if (!g || g._crimeDown) continue;
        if (distPts(ped.pos.x, ped.pos.z, g.position.x, g.position.z) < 2.35) {
          this.takedown(rt, g);
          return true;
        }
      }
      if (st.phase === 'invite') {
        if (distPts(ped.pos.x, ped.pos.z, cfg.guest.x, cfg.guest.z) < 4.6) {
          this.takeInvite(rt);
          return true;
        }
      } else if (st.phase === 'plant') {
        if (distPts(ped.pos.x, ped.pos.z, cfg.device.x, cfg.device.z) < 4.8) {
          st.plantingActive = true;
          return true;
        }
      }
      return false;
    },
    update(rt, dt, v) {
      const st = rt.cmBallroom, cfg = rt.cfg, C = CC.CartelWhiteHouse;
      if (!st) return;
      if (C && C.state) {
        if (C.state.alert !== 'PEACEFUL') C.state.alert = 'PEACEFUL';
        C.state.alertTimer = 0; C.state.gunfireHeat = 0;
        C.state.cctvExposure = 0;
      }
      const pv = v || playerVehicle();
      const ppos = pv && pv.pos ? pv.pos : { x: 0, z: 0 };
      // Guard sight detection.
      for (let i = 0; i < st.guards.length; i++) {
        const g = st.guards[i];
        if (!g || g._crimeDown || g.disposed || g.group.visible === false) continue;
        const dx = ppos.x - g.position.x, dz = ppos.z - g.position.z;
        const d = Math.hypot(dx, dz);
        let seen = false;
        if (d > 0.2 && d < 12.5) {
          const dot = (dx * Math.sin(g.heading || 0) + dz * Math.cos(g.heading || 0)) / d;
          if (dot > 0.42) seen = true;
        }
        if (seen) {
          g._seeTime = (g._seeTime || 0) + dt;
          if (g._seeTime > 0.8 && !g._alerted) {
            g._alerted = true;
            st.alertCount++;
            missionMsg('Ballroom guard alerted (' + st.alertCount + '/3)', 2.2);
            if (st.alertCount > 2) {
              M.fail('PARTY ALERTED', 'More than two guards noticed you — the party locked down.');
              return;
            }
          }
        } else {
          g._seeTime = Math.max(0, (g._seeTime || 0) - dt * 1.4);
        }
      }
      if (st.phase === 'invite') {
        const d = distPts(ppos.x, ppos.z, cfg.guest.x, cfg.guest.z);
        rt.nav = { x: cfg.guest.x, z: cfg.guest.z, label: cfg.guest.label || 'BALLROOM GUEST' };
        rt.blips = [{ x: cfg.guest.x, z: cfg.guest.z, color: '#ff7ad8', size: 9 }];
        rt.objectiveText = 'Take an invitation from the guest outside the ballroom.';
        rt.hint = d < 4.6 ? 'E / R3 • TAKE THE INVITATION' : 'FIND THE BALLROOM GUEST · ' + Math.round(d) + 'm';
        rt.sub = 'BALLROOM BLITZ · ALERTS ' + st.alertCount + '/2';
      } else if (st.phase === 'plant') {
        const d = distPts(ppos.x, ppos.z, cfg.device.x, cfg.device.z);
        rt.nav = { x: cfg.device.x, z: cfg.device.z, label: cfg.device.label || 'BALLROOM MAIN TABLE' };
        rt.blips = [{ x: cfg.device.x, z: cfg.device.z, color: '#ff7ad8', size: 9 }];
        rt.objectiveText = 'Plant the listening device on the ballroom main table.';
        if (st.plantingActive) {
          if (d < 4.8) {
            st.planting += dt;
            rt.hint = 'PLANTING LISTENING DEVICE — ' + st.planting.toFixed(1) + 's';
            if (st.planting >= 1.2) {
              st.planted = true;
              st.plantingActive = false;
              st.phase = 'escape';
              if (st.marker) st.marker.setPosition(cfg.extract.x, cfg.extract.z);
              if (CC.MissionSceneKit) {
                const g = new THREE.Group();
                const body = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.28, 0.32),
                  new THREE.MeshLambertMaterial({ color: 0x1b2329, flatShading: true }));
                body.position.y = 0.14; g.add(body);
                const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 5),
                  new THREE.MeshLambertMaterial({ color: 0x9fe7ff }));
                ant.position.set(0.1, 0.52, 0); g.add(ant);
                g.position.set(cfg.device.x, surfaceY(cfg.device.x, cfg.device.z, 'pedestrian') + 0.68, cfg.device.z);
                spawnMissionProp(rt, g);
                st.deviceProp = g;
              }
              missionMsg('Listening device planted — exit the ballroom terrace before the sweep ends!', 3.0);
            }
          } else {
            st.planting = 0; st.plantingActive = false;
          }
        } else {
          rt.hint = d < 4.8 ? 'E / R3 • PLANT THE LISTENING DEVICE' : 'REACH THE BALLROOM MAIN TABLE · ' + Math.round(d) + 'm';
        }
        rt.sub = 'BALLROOM BLITZ · ALERTS ' + st.alertCount + '/2';
      } else if (st.phase === 'escape') {
        const ex = cfg.extract;
        const d = distPts(ppos.x, ppos.z, ex.x, ex.z);
        rt.nav = { x: ex.x, z: ex.z, label: ex.label || 'BALLROOM TERRACE EXIT' };
        rt.blips = [{ x: ex.x, z: ex.z, color: '#ffd500', size: 9.5 }];
        rt.objectiveText = 'Exit the ballroom terrace before the guards finish their sweep.';
        rt.hint = 'EXIT THE BALLROOM TERRACE · ' + Math.round(d) + 'm';
        rt.sub = 'DEVICE PLANTED · ALERTS ' + st.alertCount + '/2 · GET OUT';
        if (d < (ex.radius || 8.5)) {
          if (CC.CartelWhiteHouse && CC.CartelWhiteHouse.state) CC.CartelWhiteHouse.state.officeAccess = true;
          M.complete(cfg.payout, 'LISTENING DEVICE PLANTED · CLEAN EXIT');
        }
      }
    }
  };

  /* ------------------------------------------------------------------ */
  /* CM-04: Driveway Dash — hot-wire, breach gate, lose 2 pursuers       */
  /* ------------------------------------------------------------------ */
  Handlers['cm-driveway-dash'] = {
    setup(rt, cfg) {
      const G = CC.Game, C = CC.CartelWhiteHouse;
      installMissionPedTrace(rt);
      const rec = spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      const start = cfg.startPed || { x: 602.54, z: -79.76, h: -0.22 };
      G.selectVehicle('pedestrian', { x: start.x, z: start.z, h: start.h, s: 0 });
      captureMansionGate(rt);
      const st = rt.cmDriveway = {
        phase: 'approach', hotwiring: false, hotwire: 0, alarm: false,
        gateBreached: false, pursuers: [], roofGuns: [], roofDown: 0,
        loseTimer: 0, escapeClock: 0, outside: false, marker: null
      };
      st.marker = M.createMarker({
        x: cfg.vehiclePose.x, z: cfg.vehiclePose.z, yMode: 'ground',
        ringOuter: 2.6, beamHeight: 20, color: 0xffd500, name: 'CartelCruiserTarget'
      }, rt);
      const baseY = (C && C.state && C.state.baseY) || 3.2;
      const roofY = baseY + 12.9;
      const roofSpots = [[-11, -34], [11, -34], [-11, -22], [11, -22]];
      for (let i = 0; i < roofSpots.length; i++) {
        const w = mansionPoint(roofSpots[i][0], roofSpots[i][1]);
        const ped = spawnMissionEnemy(rt, {
          x: w.x, z: w.z, fixedY: roofY, role: 'gang', mode: 'static',
          shoot: true, faceRange: 140, fireRange: 82, fireInterval: 1.45,
          hitChance: 0.105, damage: 5, hp: 2.2,
          canShoot: function () { return st.alarm && st.phase === 'escape'; },
          onDown: function () {
            st.roofDown++;
            missionMsg('Roof gun emplacement disabled (' + st.roofDown + '/4)', 1.8);
          }
        });
        if (ped) { ped._missionAI.roofIndex = i; st.roofGuns.push(ped); }
      }
      rt.objectiveText = 'Reach the cartel cruiser in the driveway and hot-wire it with E.';
      rt.hint = 'REACH THE CARTEL CRUISER IN THE DRIVEWAY';
      rt.sub = 'DRIVEWAY DASH · ROOF SAND BAG GUNS ON STANDBY';
      void rec;
    },
    handleKey(rt, k) {
      const st = rt.cmDriveway, cfg = rt.cfg, G = CC.Game;
      if (!st || k !== 'e' || st.phase !== 'approach') return false;
      if (G.activeKey !== 'pedestrian') return false;
      const rec = rt.vehicle, ped = G.vehicles.pedestrian;
      if (!rec || !rec.obj || !ped) return false;
      if (distPts(ped.pos.x, ped.pos.z, rec.obj.pos.x, rec.obj.pos.z) > 7.5) return false;
      st.hotwiring = true;
      missionMsg('Hot-wiring the cartel cruiser — hold your position!', 2.0);
      return true;
    },
    spawnPursuers(rt) {
      const st = rt.cmDriveway, cfg = rt.cfg;
      if (!st || st.pursuers.length) return;
      const seeds = [
        { x: 642, z: -68, h: -1.8 },
        { x: 668, z: -61, h: -1.8 }
      ];
      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i];
        const w = spawnRoadPursuer(rt, {
          key: 'muscleCar', color: 0x15181d, name: 'CartelPursuer' + i,
          anchors: [[s.x, s.z], [617.5, -74]],
          mode: 'pursue', speed: 17.5, stopDistance: 4.5,
          spawn: s
        });
        if (w) st.pursuers.push(w);
      }
    },
    update(rt, dt, v) {
      const st = rt.cmDriveway, cfg = rt.cfg, G = CC.Game, C = CC.CartelWhiteHouse;
      if (!st) return;
      if (C && C.state) {
        if (C.state.alert !== 'PEACEFUL') C.state.alert = 'PEACEFUL';
        C.state.alertTimer = 0; C.state.gunfireHeat = 0; C.state.cctvExposure = 0;
      }
      const rec = rt.vehicle, car = rec && rec.obj;
      if (!car) return;
      if (st.phase === 'approach') {
        const ped = G.vehicles.pedestrian;
        const d = ped ? distPts(ped.pos.x, ped.pos.z, car.pos.x, car.pos.z) : 999;
        rt.nav = { x: car.pos.x, z: car.pos.z, label: 'CARTEL CRUISER' };
        rt.blips = [{ x: car.pos.x, z: car.pos.z, color: '#ffd500', size: 9.5 }];
        rt.objectiveText = 'Reach the cartel cruiser in the driveway and hot-wire it with E.';
        if (st.hotwiring) {
          if (d > 7.5) {
            st.hotwiring = false; st.hotwire = 0;
            rt.hint = 'HOTWIRE INTERRUPTED — STAY BESIDE THE CRUISER';
          } else {
            st.hotwire += dt;
            rt.hint = 'HOT-WIRING THE CARTEL CRUISER — ' + st.hotwire.toFixed(1) + '/' +
              (cfg.hotwireSeconds || 3).toFixed(1) + 's';
            if (st.hotwire >= (cfg.hotwireSeconds || 3)) {
              st.phase = 'escape';
              st.alarm = true;
              st.hotwiring = false;
              const pose = { x: car.pos.x, z: car.pos.z, h: car.heading != null ? car.heading : (car.pos.h || 0), s: 0 };
              enterMissionVehicle(rt, pose);
              this.spawnPursuers(rt);
              if (st.marker) { M.removeRtMarker(rt, st.marker); st.marker = null; }
              missionMsg('Cruiser hot-wired — roof guns active! Ram the front gate!', 3.0);
            }
          }
        } else {
          rt.hint = d < 7.5 ? 'E / R3 • HOT-WIRE THE CARTEL CRUISER' : 'REACH THE CARTEL CRUISER · ' + Math.round(d) + 'm';
        }
        rt.sub = 'DRIVEWAY DASH · ROOF GUN NESTS ' + (4 - st.roofDown) + '/4';
        return;
      }
      if (st.phase !== 'escape') return;
      const inCar = G.activeKey === rec.key && v === car;
      const ppos = car.pos;
      if (!st.gateBreached) {
        const g = cfg.gate;
        const gd = distPts(ppos.x, ppos.z, g.x, g.z);
        if (C && C.state && C.state.gate && C.state.gate.destroyed) {
          st.gateBreached = true;
        } else if (gd < (g.radius || 7.5)) {
          if (Math.abs(car.speed || 0) > 6.5) {
            st.gateBreached = true;
            if (C && C.destroyGate) C.destroyGate('Driveway breach');
            missionSfx('explosion');
            if (car.registerCrash) { try { car.registerCrash(12); } catch (e) {} }
            if (C && C.state) { C.state.alert = 'PEACEFUL'; C.state.alertTimer = 0; C.state.gunfireHeat = 0; }
            missionMsg('GATE BREACHED — lose the two cartel cruisers!', 3.0);
          } else {
            rt.hint = 'RAM THE FRONT GATE AT SPEED!';
            rt.sub = 'DRIVEWAY DASH · GATE INTACT';
          }
        }
      }
      for (let i = 0; i < st.pursuers.length; i++) {
        const p = st.pursuers[i];
        if (p && p.update) p.update(dt, { x: ppos.x, z: ppos.z });
      }
      const loc = mansionLocalOf(ppos.x, ppos.z);
      const outside = Math.abs(loc.x) > 56 || Math.abs(loc.z) > 57;
      if (outside) st.outside = true;
      if (!inCar) {
        rt.hint = 'GET BACK IN THE CARTEL CRUISER';
        rt.sub = '';
        return;
      }
      if (!st.gateBreached) {
        const gd = distPts(ppos.x, ppos.z, cfg.gate.x, cfg.gate.z);
        rt.nav = { x: cfg.gate.x, z: cfg.gate.z, label: 'FRONT GATE' };
        rt.blips = [{ x: cfg.gate.x, z: cfg.gate.z, color: '#ffd500', size: 10 }];
        rt.objectiveText = 'Blast out through the front gate while the roof guns fire.';
        rt.hint = 'DRIVE OUT THROUGH THE FRONT GATE · ' + Math.round(gd) + 'm';
        rt.sub = 'ROOF GUN NESTS ' + (4 - st.roofDown) + '/4 · ALARM ACTIVE';
        return;
      }
      rt.objectiveText = 'Lose the two pursuing cartel cruisers.';
      rt.nav = { x: 735, z: -47, label: 'NC 12 ESCAPE ROUTE' };
      rt.blips = st.pursuers.map(function (p) {
        return { x: p.x, z: p.z, color: '#ff3b2f', size: 9, primary: false };
      });
      rt.blips.push({ x: 735, z: -47, color: '#ffd500', size: 9.5 });
      if (!st.outside) {
        rt.hint = 'BLAST OUT OF THE COMPOUND THROUGH THE GATE';
        rt.sub = 'ROOF GUN NESTS ' + (4 - st.roofDown) + '/4';
        return;
      }
      st.escapeClock += dt;
      let minDist = 999;
      for (let i = 0; i < st.pursuers.length; i++) {
        const p = st.pursuers[i];
        if (!p || p.dead) continue;
        const d = distPts(p.x, p.z, ppos.x, ppos.z);
        if (d < minDist) minDist = d;
      }
      if (minDist > 45) st.loseTimer += dt;
      else st.loseTimer = Math.max(0, st.loseTimer - dt * 0.6);
      rt.hint = 'LOSE THE CARTEL PURSUERS · NEAREST ' + (minDist > 900 ? '??' : Math.round(minDist) + 'm');
      rt.sub = 'PURSUER TAIL ' + Math.round(minDist) + 'm · LOST ' + st.loseTimer.toFixed(1) + '/4.5s';
      if (st.loseTimer >= 4.5) {
        if (G) G.unlockedCartelCruiser = true;
        M.complete(cfg.payout, 'CARTEL CRUISER STOLEN · PURSUERS LOST');
        return;
      }
      if (st.escapeClock > 120 && minDist < 25) {
        M.fail('STILL PURSUED', 'The cartel cruisers were still on you after two minutes.');
      }
    }
  };

  /* ------------------------------------------------------------------ */
  /* CX-01: Paint It Red — park clear, road push, mansion gate breach    */
  /* ------------------------------------------------------------------ */
  function makeRivalKartMesh(color) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshLambertMaterial({ color: color, flatShading: true });
    const trimMat = new THREE.MeshLambertMaterial({ color: 0xf2ede0, flatShading: true });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x17191b, flatShading: true });
    const add = function (w, h, d, mat, x, y, z) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
    };
    add(1.35, 0.3, 2.5, bodyMat, 0, 0.48, 0);
    add(1.05, 0.2, 1.25, trimMat, 0, 0.66, 0.5);
    add(0.95, 0.35, 0.55, bodyMat, 0, 0.78, 0.95);
    add(0.62, 0.18, 0.12, darkMat, 0, 1.08, -0.55);
    [[-0.82, 1.0], [0.82, 1.0], [-0.86, -1.0], [0.86, -1.0]].forEach(function (w) {
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.26, 8), darkMat);
      wh.rotation.z = Math.PI / 2;
      wh.position.set(w[0], 0.34, w[1]);
      g.add(wh);
    });
    g.traverse(function (o) { o.userData = o.userData || {}; o.userData.dynamic = true; });
    return g;
  }

  Handlers['cx-paint-it-red'] = {
    setup(rt, cfg) {
      const G = CC.Game, P = CC.AmusementParkPSX, C = CC.CartelWhiteHouse;
      installMissionPedTrace(rt);
      cfg.allowExit = true;
      const rec = spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      const start = cfg.startPed || { x: -209, z: -250, h: -Math.PI / 2 };
      G.selectVehicle('pedestrian', { x: start.x, z: start.z, h: start.h, s: 0 });
      captureMansionGate(rt);
      const st = rt.cxPaint = {
        stage: 'karts', karts: [], coasterSnipers: [], gateDefenders: [],
        gateSpawned: false, gateBroken: false, marker: null
      };
      const track = P && P.state && P.state.track;
      if (track && track.curve) {
        const colors = [0x2f8fb3, 0xd7a72e, 0x5a9d5e, 0xc95a48];
        for (let i = 0; i < 4; i++) {
          const group = makeRivalKartMesh(colors[i]);
          spawnMissionProp(rt, group);
          const k = {
            index: i, group: group, alive: true, u: 0.07 + i * 0.235,
            speed: 8.6 + i * 0.35, phase: i * 1.7,
            x: 0, y: 0, z: 0, heading: 0, driver: null, ai: null
          };
          const p0 = track.curve.getPointAt(k.u);
          const t0 = track.curve.getTangentAt(k.u);
          k.x = p0.x; k.z = p0.z; k.heading = Math.atan2(t0.x, t0.z);
          k.y = surfaceY(k.x, k.z, 'vehicle') + 0.15;
          group.position.set(k.x, k.y, k.z);
          group.rotation.y = k.heading;
          const driver = spawnMissionEnemy(rt, {
            x: k.x, z: k.z, role: 'gang', mode: 'static', shoot: false,
            canShoot: function () { return false; }, hp: 1.8,
            custom: function (ai, ped) {
              const kk = ai.kart;
              if (!kk) return;
              ai.x = kk.x; ai.y = kk.y + 0.55; ai.z = kk.z; ai.heading = kk.heading;
              ped.position.set(kk.x, kk.y + 0.55, kk.z);
              ped.heading = kk.heading;
              ped.group.position.copy(ped.position);
              ped.group.rotation.set(0, kk.heading, 0);
            },
            onDown: function (ped, ai) {
              const kk = ai.kart;
              if (!kk || !kk.alive) return;
              kk.alive = false;
              kk.group.visible = false;
              if (kk.driver) { kk.driver._missionHidden = true; kk.driver.group.visible = false; }
              missionSfx('explosion');
              M.spawnBoom(kk.x, kk.y + 0.6, kk.z, 4, 'structure');
              missionMsg('Rival kart disabled (' + st.karts.filter(function (x) { return !x.alive; }).length + '/4)', 1.7);
            }
          });
          if (driver) {
            driver._rivalKart = k;
            k.driver = driver;
            k.ai = driver._missionAI;
            k.ai.kart = k;
          }
          st.karts.push(k);
        }
      }
      st.marker = M.createMarker({
        x: st.karts[0] ? st.karts[0].x : -263, z: st.karts[0] ? st.karts[0].z : -222,
        yMode: 'ground', ringOuter: 2.5, beamHeight: 20, color: 0xff5b3d, name: 'PaintItRedTarget'
      }, rt);
      rt.objectiveText = 'Clear the 4 rival karts from the go-kart circuit.';
      rt.hint = 'SHOOT THE RIVAL KART DRIVERS ON THE CIRCUIT · 0/4';
      rt.sub = 'PAINT IT RED · GO-KART CIRCUIT · 0/4 KARTS';
      void rec; void C;
    },
    handleStageClear(rt, newStage) {
      const st = rt.cxPaint;
      st.stage = newStage;
      if (newStage === 'coaster') {
        if (!st.marker) {
          st.marker = M.createMarker({ x: -290, z: -263, yMode: 'ground', ringOuter: 2.5, beamHeight: 20, color: 0xff5b3d, name: 'PaintItRedTarget' }, rt);
        }
        st.marker.setPosition(-290.2, -263.6);
        const spots = [];
        const a = findClearSpot(-287.2, -264.2, 0.9, false);
        const b = findClearSpot(-292.8, -260.4, 0.9, false);
        spots.push(a, b);
        for (let i = 0; i < spots.length; i++) {
          const ped = spawnMissionEnemy(rt, {
            x: spots[i].x, z: spots[i].z, yOffset: 0.85, role: 'gang',
            mode: 'static', shoot: true, faceRange: 75, fireRange: 42,
            fireInterval: 1.55, hitChance: 0.09, damage: 4, hp: 2,
            onDown: function () {
              missionMsg('Coaster sniper nest cleared (' +
                st.coasterSnipers.filter(function (p) { return p && p._crimeDown; }).length + '/2)', 1.7);
            }
          });
          if (ped) st.coasterSnipers.push(ped);
        }
        missionMsg('Go-kart circuit clear — secure the coaster sniper nest!', 2.8);
      } else if (newStage === 'push') {
        st.marker.setPosition(616.56, -73.74);
        missionMsg('Park cleared — push down the connector road to the Cartel mansion gate!', 3.2);
      } else if (newStage === 'gate') {
        missionMsg('Mansion gate defenders ahead — break the gate defense!', 2.8);
      } else if (newStage === 'secure') {
        const C = CC.CartelWhiteHouse;
        if (C && C.destroyGate && C.state && C.state.gate && !C.state.gate.destroyed) {
          C.destroyGate('Gate defense broken');
        }
        if (C && C.state) {
          C.state.alert = 'PEACEFUL'; C.state.alertTimer = 0; C.state.gunfireHeat = 0;
        }
        st.gateBroken = true;
        const steps = mansionPoint(0, -10);
        st.marker.setPosition(steps.x, steps.z);
        missionMsg('Gate defense broken — secure the mansion entrance!', 3.0);
      }
    },
    spawnGateDefenders(rt) {
      const st = rt.cxPaint;
      if (st.gateSpawned) return;
      st.gateSpawned = true;
      const locals = [[-8, 62], [7, 62], [-4, 67], [5, 67]];
      for (let i = 0; i < locals.length; i++) {
        const w = mansionPoint(locals[i][0], locals[i][1]);
        const spot = findClearSpot(w.x, w.z, 0.85, false);
        const ped = spawnMissionEnemy(rt, {
          x: spot.x, z: spot.z, role: 'gang', mode: 'static',
          shoot: true, faceRange: 72, fireRange: 46,
          fireInterval: 1.5, hitChance: 0.095, damage: 4, hp: 2,
          onDown: function () {
            missionMsg('Gate defender down (' +
              st.gateDefenders.filter(function (p) { return p && p._crimeDown; }).length + '/4)', 1.6);
          }
        });
        if (ped) st.gateDefenders.push(ped);
      }
    },
    update(rt, dt, v) {
      const st = rt.cxPaint, cfg = rt.cfg, G = CC.Game, P = CC.AmusementParkPSX;
      const C = CC.CartelWhiteHouse;
      if (!st) return;
      if (C && C.state) {
        if (C.state.alert !== 'PEACEFUL') C.state.alert = 'PEACEFUL';
        C.state.alertTimer = 0; C.state.gunfireHeat = 0; C.state.cctvExposure = 0;
      }
      const pv = v || playerVehicle();
      const ppos = pv && pv.pos ? pv.pos : { x: 0, z: 0 };
      if (st.stage === 'karts') {
        const track = P && P.state && P.state.track;
        const now = (G && G.time) || 0;
        if (track && track.curve) {
          for (let i = 0; i < st.karts.length; i++) {
            const k = st.karts[i];
            if (!k.alive) continue;
            k.u = (k.u + k.speed * dt / track.length) % 1;
            const p = track.curve.getPointAt(k.u);
            const t = track.curve.getTangentAt(k.u);
            const rl = Math.hypot(t.x, t.z) || 1;
            const lane = Math.sin(now * 0.8 + k.phase) * 1.05;
            const x = p.x + (t.z / rl) * lane;
            const z = p.z + (-t.x / rl) * lane;
            const y = surfaceY(x, z, 'vehicle') + 0.15;
            k.x = x; k.z = z; k.y = y;
            k.heading = Math.atan2(t.x, t.z);
            k.group.position.set(x, y, z);
            k.group.rotation.y = k.heading;
            if (k.driver) {
              k.driver.position.set(x, y + 0.55, z);
              k.driver.heading = k.heading;
              k.driver.group.position.copy(k.driver.position);
              k.driver.group.rotation.set(0, k.heading, 0);
              if (k.ai) { k.ai.x = x; k.ai.y = y + 0.55; k.ai.z = z; k.ai.heading = k.heading; }
            }
          }
        }
        const live = st.karts.filter(function (k) { return k.alive; });
        const down = st.karts.length - live.length;
        if (live.length) {
          let near = live[0], nd = Infinity;
          for (let i = 0; i < live.length; i++) {
            const d = Math.hypot(live[i].x - ppos.x, live[i].z - ppos.z);
            if (d < nd) { nd = d; near = live[i]; }
          }
          if (st.marker) st.marker.setPosition(near.x, near.z);
          rt.nav = { x: near.x, z: near.z, label: 'RIVAL KART' };
          rt.blips = live.map(function (k) { return { x: k.x, z: k.z, color: '#ff3b2f', size: 8.5 }; });
          rt.objectiveText = 'Clear the 4 rival karts from the go-kart circuit (' + down + '/4).';
          rt.hint = 'SHOOT THE RIVAL KART DRIVERS · ' + down + '/4 DOWN';
          rt.sub = 'PAINT IT RED · GO-KART CIRCUIT · ' + down + '/4 KARTS';
        } else {
          this.handleStageClear(rt, 'coaster');
        }
        return;
      }
      if (st.stage === 'coaster') {
        const live = st.coasterSnipers.filter(function (p) { return p && !p._crimeDown && !p.disposed; });
        const down = st.coasterSnipers.length - live.length;
        if (live.length) {
          rt.nav = { x: -290.2, z: -263.6, label: 'COASTER SNIPER NEST' };
          rt.blips = live.map(function (p) { return { x: p.position.x, z: p.position.z, color: '#ff3b2f', size: 9 }; });
          rt.objectiveText = 'Secure the coaster platform sniper nest (' + down + '/2).';
          rt.hint = 'CLEAR THE COASTER SNIPERS · ' + down + '/2';
          rt.sub = 'PAINT IT RED · COASTER PLATFORM SNIPERS · ' + down + '/2';
        } else {
          this.handleStageClear(rt, 'push');
        }
        return;
      }
      if (st.stage === 'push') {
        const gate = { x: 616.56, z: -73.74 };
        const d = distPts(ppos.x, ppos.z, gate.x, gate.z);
        rt.nav = { x: gate.x, z: gate.z, label: 'CARTEL MANSION GATE' };
        rt.blips = [{ x: gate.x, z: gate.z, color: '#ffd500', size: 10 }];
        rt.objectiveText = 'Push down the connector road to the Cartel mansion gate.';
        rt.hint = 'DRIVE TO THE CARTEL MANSION GATE · ' + Math.round(d) + 'm';
        rt.sub = 'PAINT IT RED · PARK CLEARED · PUSH TO THE MANSION';
        if (d < 27) {
          this.spawnGateDefenders(rt);
          this.handleStageClear(rt, 'gate');
        }
        return;
      }
      if (st.stage === 'gate') {
        const live = st.gateDefenders.filter(function (p) { return p && !p._crimeDown && !p.disposed; });
        const down = st.gateDefenders.length - live.length;
        if (live.length || !st.gateSpawned) {
          if (!st.gateSpawned) this.spawnGateDefenders(rt);
          const gate = { x: 616.56, z: -73.74 };
          let near = live[0] || gate, nd = Infinity;
          for (let i = 0; i < live.length; i++) {
            const dd = Math.hypot(live[i].position.x - ppos.x, live[i].position.z - ppos.z);
            if (dd < nd) { nd = dd; near = live[i].position; }
          }
          if (st.marker) st.marker.setPosition(near.x, near.z);
          rt.nav = { x: near.x, z: near.z, label: 'MANSION GATE DEFENDER' };
          rt.blips = live.map(function (p) { return { x: p.position.x, z: p.position.z, color: '#ff3b2f', size: 9 }; });
          rt.objectiveText = 'Break the Cartel mansion gate defense (' + down + '/' + (st.gateDefenders.length || 4) + ').';
          rt.hint = 'NEUTRALIZE THE GATE DEFENDERS · ' + down + '/4';
          rt.sub = 'PAINT IT RED · MANSION GATE DEFENSE · ' + down + '/4';
        } else {
          this.handleStageClear(rt, 'secure');
        }
        return;
      }
      if (st.stage === 'secure') {
        const steps = mansionPoint(0, -10);
        const d = distPts(ppos.x, ppos.z, steps.x, steps.z);
        rt.nav = { x: steps.x, z: steps.z, label: 'MANSION ENTRANCE' };
        rt.blips = [{ x: steps.x, z: steps.z, color: '#ffd500', size: 10 }];
        rt.objectiveText = 'Secure the Cartel mansion entrance.';
        rt.hint = 'SECURE THE MANSION ENTRANCE · ' + Math.round(d) + 'm';
        rt.sub = 'PAINT IT RED · GATE BROKEN · ENTER THE COMPOUND';
        if (d < 10.5) {
          if (G) {
            G.parkAccessRestored = true;
            G.mansionSafehouseUnlocked = true;
          }
          M.complete(cfg.payout, 'PARK CLEARED · MANSION GATE BROKEN · ENTRANCE SECURED');
        }
      }
    }
  };

  /* ------------------------------------------------------------------ */
  /* CX-02: Signal & Smoke — one-shot show and 90-second guard window    */
  /* ------------------------------------------------------------------ */
  Handlers['cx-signal-and-smoke'] = {
    setup(rt, cfg) {
      const G = CC.Game, C = CC.CartelWhiteHouse;
      const rec = spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      enterMissionVehicle(rt, cfg.vehiclePose);
      captureMansionGate(rt);
      const st = rt.cxSignal = {
        phase: 'drive', launched: false, plantingActive: false, planting: 0,
        planted: false, warned: false, deviceProp: null, marker: null
      };
      st.marker = M.createMarker({
        x: cfg.rack.x, z: cfg.rack.z, yMode: 'ground', ringOuter: 2.8,
        beamHeight: 22, color: 0xffd500, name: 'SignalRackTarget'
      }, rt);
      rt.objectiveText = 'Drive to the fireworks mortar rack at the park back and press E to launch the one-shot show.';
      rt.hint = 'REACH THE FIREWORKS RACK · E TO LAUNCH THE SHOW';
      rt.sub = 'SIGNAL & SMOKE · ONE FIREWORKS LAUNCH · 90-SECOND WINDOW';
      void rec;
    },
    handleKey(rt, k) {
      const st = rt.cxSignal, cfg = rt.cfg, G = CC.Game;
      if (!st || k !== 'e' || st.phase !== 'drive') return false;
      const pv = G.vehicles[G.activeKey] || G.vehicles.pedestrian;
      if (!pv || !pv.pos) return false;
      if (!st.launched) {
        const d = distPts(pv.pos.x, pv.pos.z, cfg.rack.x, cfg.rack.z);
        if (d > cfg.rack.radius) return false;
        st.launched = true;
        st.window = cfg.windowSeconds;
        const P = CC.AmusementParkPSX;
        if (P && P.launchFireworksShow) P.launchFireworksShow(12, { x: cfg.rack.x, z: cfg.rack.z, spread: 60 });
        if (P && P.triggerFireworkBurst) P.triggerFireworkBurst(cfg.rack.x + 4, cfg.rack.z + 2, { height: 16 });
        if (st.marker) st.marker.setPosition(cfg.office.x, cfg.office.z);
        missionMsg('Fireworks show launched — 90 seconds until the guards return!', 3.2);
        return true;
      }
      const dOffice = distPts(pv.pos.x, pv.pos.z, cfg.office.x, cfg.office.z);
      if (!st.planted && dOffice <= (cfg.office.radius || 6)) {
        st.plantingActive = true;
        return true;
      }
      return false;
    },
    update(rt, dt, v) {
      const st = rt.cxSignal, cfg = rt.cfg, G = CC.Game, C = CC.CartelWhiteHouse, N = CC.NPCSystem;
      if (!st) return;
      if (C && C.state) {
        if (C.state.alert !== 'PEACEFUL') C.state.alert = 'PEACEFUL';
        C.state.alertTimer = 0; C.state.gunfireHeat = 0; C.state.cctvExposure = 0;
        const gate = C.state.gate;
        if (gate && !gate.destroyed) {
          gate.authorized = true;
          gate.open = 1; gate.target = 1;
          gate.group.position.x = -11.4 * gate.open;
          if (gate.colliders) gate.colliders.forEach(function (o) { o.disabled = true; });
        }
      }
      if (N && N.wanted && N.clearWanted) N.clearWanted();
      const pv = v || playerVehicle();
      const ppos = pv && pv.pos ? pv.pos : { x: 0, z: 0 };
      if (!st.launched) {
        const d = distPts(ppos.x, ppos.z, cfg.rack.x, cfg.rack.z);
        rt.nav = { x: cfg.rack.x, z: cfg.rack.z, label: 'FIREWORKS MORTAR RACK' };
        rt.blips = [{ x: cfg.rack.x, z: cfg.rack.z, color: '#ffd500', size: 10 }];
        rt.objectiveText = 'Drive to the fireworks mortar rack at the park back and press E to launch the show.';
        rt.hint = d < cfg.rack.radius ? 'E / R3 • LAUNCH THE ONE-SHOT FIREWORKS SHOW' :
          'REACH THE FIREWORKS RACK · ' + Math.round(d) + 'm';
        rt.sub = 'SIGNAL & SMOKE · ONE FIREWORKS LAUNCH · 90-SECOND WINDOW';
        return;
      }
      st.window = Math.max(0, (st.window == null ? cfg.windowSeconds : st.window) - dt);
      if (!st.warned && st.window <= 20) {
        st.warned = true;
        missionMsg('20 seconds until the guards return — finish up!', 2.8);
      }
      if (st.window <= 0) {
        M.fail('GUARDS RETURNED', 'The 90-second guard drawdown ended before you cleared the mansion.');
        return;
      }
      const r = Math.floor(st.window);
      const timeTxt = '0:' + String(r).padStart(2, '0');
      if (st.phase === 'drive') {
        const d = distPts(ppos.x, ppos.z, cfg.office.x, cfg.office.z);
        rt.nav = { x: cfg.office.x, z: cfg.office.z, label: cfg.office.label || 'MANSION OFFICE' };
        rt.blips = [{ x: cfg.office.x, z: cfg.office.z, color: '#ffd500', size: 10 }];
        rt.objectiveText = 'Race to the mansion office during the guard drawdown and plant the listening device.';
        if (d <= (cfg.office.radius || 6)) {
          if (st.plantingActive) {
            st.planting += dt;
            rt.hint = 'PLANTING LISTENING DEVICE — ' + st.planting.toFixed(1) + 's';
            if (st.planting >= 1.2) {
              st.planted = true;
              st.plantingActive = false;
              st.phase = 'escape';
              if (st.marker) st.marker.setPosition(cfg.extract.x, cfg.extract.z);
              if (CC.MissionSceneKit) {
                const g = new THREE.Group();
                const body = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.28, 0.32),
                  new THREE.MeshLambertMaterial({ color: 0x1b2329, flatShading: true }));
                body.position.y = 0.14; g.add(body);
                const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 5),
                  new THREE.MeshLambertMaterial({ color: 0x9fe7ff }));
                ant.position.set(0.1, 0.52, 0); g.add(ant);
                g.position.set(cfg.office.x, surfaceY(cfg.office.x, cfg.office.z, 'pedestrian') + 0.7, cfg.office.z);
                spawnMissionProp(rt, g);
                st.deviceProp = g;
              }
              missionMsg('Device planted — exit the mansion gate before the guards return!', 3.0);
            }
          } else {
            rt.hint = 'E / R3 • PLANT THE LISTENING DEVICE';
          }
        } else {
          st.planting = 0; st.plantingActive = false;
          rt.hint = 'DRIVE TO THE MANSION OFFICE · ' + Math.round(d) + 'm';
        }
        rt.sub = 'GUARD DRAWDOWN ' + timeTxt + ' · OFFICE BUG NOT PLANTED';
      } else if (st.phase === 'escape') {
        const d = distPts(ppos.x, ppos.z, cfg.extract.x, cfg.extract.z);
        rt.nav = { x: cfg.extract.x, z: cfg.extract.z, label: cfg.extract.label || 'MANSION GATE EXIT' };
        rt.blips = [{ x: cfg.extract.x, z: cfg.extract.z, color: '#ffd500', size: 10 }];
        rt.objectiveText = 'Exfiltrate through the mansion gate before the guards return.';
        rt.hint = 'ESCAPE THE MANSION GATE · ' + Math.round(d) + 'm';
        rt.sub = 'GUARD DRAWDOWN ' + timeTxt + ' · BUG PLANTED · EXFIL NOW';
        if (d <= (cfg.extract.radius || 13)) {
          if (C && C.state) C.state.officeAccess = true;
          M.complete(cfg.payout, 'OFFICE BUG PLANTED · EXFILTRATED IN TIME');
        }
      }
    }
  };

  /* ------------------------------------------------------------------ */
  /* CX-03: Ride or Die — safe crack, park jump, deliver to safe house   */
  /* ------------------------------------------------------------------ */
  Handlers['cx-ride-or-die'] = {
    setup(rt, cfg) {
      const G = CC.Game, C = CC.CartelWhiteHouse;
      cfg.allowExit = true;
      const rec = spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      const start = cfg.startPed || { x: 537.05, z: -71.09, h: 2.92 };
      G.selectVehicle('pedestrian', { x: start.x, z: start.z, h: start.h, s: 0 });
      captureMansionGate(rt);
      const st = rt.cxRide = {
        phase: 'safe', crack: 0, cracking: false, docs: false,
        pursuersSpawned: false, pursuers: [], jumpT: 0, jumped: false,
        canopy: null, marker: null, roadblockObs: []
      };
      st.marker = M.createMarker({
        x: cfg.safe.x, z: cfg.safe.z, yMode: 'ground', ringOuter: 2.2,
        beamHeight: 19, color: 0xffd500, name: 'RideOrDieTarget'
      }, rt);
      // Police roadblock across the north road (bypassed by the parachute).
      if (CC.VehicleFactory) {
        const rb = cfg.roadblock || { x: -161, z: -140 };
        const cars = [
          { x: rb.x - 2.1, z: rb.z - 0.4, h: Math.PI / 2 + 0.12 },
          { x: rb.x + 2.1, z: rb.z + 0.5, h: -Math.PI / 2 - 0.1 }
        ];
        for (let i = 0; i < cars.length; i++) {
          const v = CC.VehicleFactory.build('car', 0xf1f3f0, 'police');
          if (v && v.group) {
            v.group.position.set(cars[i].x, surfaceY(cars[i].x, cars[i].z, 'vehicle') + (v.groundOffset || 0), cars[i].z);
            v.group.rotation.set(0, cars[i].h, 0);
            v.group.traverse(function (o) {
              o.userData = o.userData || {};
              o.userData.dynamic = true;
            });
            if (CC.Game && CC.Game.scene) CC.Game.scene.add(v.group);
            (function (grp) {
              rt.cleanups.push(function () { if (grp && grp.parent) grp.parent.remove(grp); });
            })(v.group);
          }
        }
        if (!Array.isArray(CC.World.obstacles)) CC.World.obstacles = [];
        const obsPositions = [[rb.x - 2.1, rb.z], [rb.x, rb.z + 0.2], [rb.x + 2.1, rb.z]];
        for (let i = 0; i < obsPositions.length; i++) {
          const o = { x: obsPositions[i][0], z: obsPositions[i][1], r: 1.55, type: 'mission_roadblock' };
          CC.World.obstacles.push(o);
          st.roadblockObs.push(o);
        }
        rt.cleanups.push(function () {
          const arr = CC.World && CC.World.obstacles;
          if (!arr) return;
          for (let i = 0; i < st.roadblockObs.length; i++) {
            const idx = arr.indexOf(st.roadblockObs[i]);
            if (idx >= 0) arr.splice(idx, 1);
          }
          st.roadblockObs.length = 0;
        });
      }
      // Parachute canopy prop used during the jump.
      const canopy = new THREE.Group();
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(2.7, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.5),
        new THREE.MeshLambertMaterial({ color: 0xe8dcc0, flatShading: true, side: THREE.DoubleSide })
      );
      canopy.add(dome);
      const stripe = new THREE.Mesh(
        new THREE.TorusGeometry(1.9, 0.16, 4, 12),
        new THREE.MeshLambertMaterial({ color: 0xc73d36, flatShading: true })
      );
      stripe.rotation.x = Math.PI / 2;
      stripe.position.y = 0.15;
      canopy.add(stripe);
      canopy.visible = false;
      spawnMissionProp(rt, canopy);
      st.canopy = canopy;
      rt.objectiveText = 'Crack the mansion office safe and steal the encrypted documents.';
      rt.hint = 'REACH THE MANSION OFFICE SAFE · E TO CRACK IT';
      rt.sub = 'RIDE OR DIE · SAFE UNCRACKED · 0/3 DOCUMENTS';
      void rec;
    },
    startJump(rt) {
      const st = rt.cxRide, cfg = rt.cfg;
      st.phase = 'jump';
      st.jumpT = 0;
      if (st.canopy) st.canopy.visible = true;
      missionMsg('Parachute deployed — jumping over the north road roadblock!', 3.0);
      void cfg;
    },
    handleKey(rt, k) {
      const st = rt.cxRide, cfg = rt.cfg, G = CC.Game;
      if (!st || k !== 'e') return false;
      const pv = G.vehicles.pedestrian;
      if (!pv || !pv.pos) return false;
      if (st.phase === 'safe') {
        const d = distPts(pv.pos.x, pv.pos.z, cfg.safe.x, cfg.safe.z);
        if (d > (cfg.safe.radius || 4.2) || G.activeKey !== 'pedestrian') return false;
        st.cracking = true;
        missionMsg('Cracking the office safe — hold your position!', 2.0);
        return true;
      }
      if ((st.phase === 'park' || st.phase === 'drive' || st.phase === 'toCar') &&
          G.activeKey === 'pedestrian') {
        const d = distPts(pv.pos.x, pv.pos.z, cfg.parachute.x, cfg.parachute.z);
        if (d <= (cfg.parachute.radius || 5.5)) {
          this.startJump(rt);
          return true;
        }
      }
      return false;
    },
    spawnPursuers(rt) {
      const st = rt.cxRide;
      if (st.pursuersSpawned) return;
      st.pursuersSpawned = true;
      const seeds = [
        { x: 640, z: -68, h: -1.8 },
        { x: 662, z: -62, h: -1.8 },
        { x: -120, z: -250, h: Math.PI / 2 }
      ];
      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i];
        const w = spawnRoadPursuer(rt, {
          key: 'car', color: 0xf1f3f0, variant: 'police',
          name: 'RideOrDiePolice' + i,
          anchors: i < 2 ? [[s.x, s.z], [617.5, -74]] : [[s.x, s.z], [-215, -250]],
          mode: 'pursue', speed: 19, stopDistance: 5.5,
          spawn: s
        });
        if (w) st.pursuers.push(w);
      }
    },
    applyInput(rt, input) {
      if (rt.cxRide && rt.cxRide.phase === 'jump') {
        input.throttle = 0; input.steer = 0; input.handbrake = true;
        input.boost = false; input.jump = false; input.dive = false;
      }
    },
    update(rt, dt, v) {
      const st = rt.cxRide, cfg = rt.cfg, G = CC.Game, C = CC.CartelWhiteHouse, N = CC.NPCSystem;
      if (!st) return;
      if (C && C.state) {
        if (C.state.alert !== 'PEACEFUL') C.state.alert = 'PEACEFUL';
        C.state.alertTimer = 0; C.state.gunfireHeat = 0; C.state.cctvExposure = 0;
        const gate = C.state.gate;
        if (gate && !gate.destroyed) {
          gate.authorized = true;
          const pv0 = G.vehicles[G.activeKey];
          if (pv0 && pv0.pos) {
            const dg = distPts(pv0.pos.x, pv0.pos.z, 616.56, -73.74);
            if (dg < 46) {
              gate.open = 1; gate.target = 1;
              gate.group.position.x = -11.4;
              if (gate.colliders) gate.colliders.forEach(function (o) { o.disabled = true; });
            }
          }
        }
      }
      const pv = v || playerVehicle();
      const ppos = pv && pv.pos ? pv.pos : { x: 0, z: 0 };
      const inCar = rt.vehicle && G.activeKey === rt.vehicle.key && v === rt.vehicle.obj;
      if (st.phase === 'safe') {
        const d = distPts(ppos.x, ppos.z, cfg.safe.x, cfg.safe.z);
        rt.nav = { x: cfg.safe.x, z: cfg.safe.z, label: cfg.safe.label || 'MANSION OFFICE SAFE' };
        rt.blips = [{ x: cfg.safe.x, z: cfg.safe.z, color: '#ffd500', size: 9.5 }];
        rt.objectiveText = 'Crack the mansion office safe and steal the encrypted documents.';
        if (st.cracking) {
          if (d <= (cfg.safe.radius || 4.2) && G.activeKey === 'pedestrian') {
            st.crack += dt;
            rt.hint = 'CRACKING SAFE — ' + st.crack.toFixed(1) + '/2.0s';
            if (st.crack >= 2.0) {
              st.docs = true;
              st.cracking = false;
              st.phase = 'toCar';
              if (st.marker) st.marker.setPosition(cfg.vehiclePose.x, cfg.vehiclePose.z);
              missionMsg('Encrypted documents secured — get to the courier car!', 3.0);
            }
          } else {
            st.crack = 0; st.cracking = false;
            rt.hint = 'CRACK INTERRUPTED — STAY AT THE SAFE';
          }
        } else {
          rt.hint = d <= (cfg.safe.radius || 4.2)
            ? 'E / R3 • CRACK THE OFFICE SAFE'
            : 'REACH THE OFFICE SAFE · ' + Math.round(d) + 'm';
        }
        rt.sub = 'RIDE OR DIE · SAFE UNCRACKED · 0/3 DOCUMENTS';
      } else if (st.phase === 'toCar') {
        const rec = rt.vehicle, car = rec && rec.obj;
        const d = car ? distPts(ppos.x, ppos.z, car.pos.x, car.pos.z) : 999;
        rt.nav = car ? { x: car.pos.x, z: car.pos.z, label: 'COURIER CAR' } : null;
        rt.blips = car ? [{ x: car.pos.x, z: car.pos.z, color: '#ffd500', size: 9.5 }] : [];
        rt.objectiveText = 'Get to the courier car and escape the mansion with the documents.';
        rt.hint = inCar ? 'DRIVE TO THE PARK PARACHUTE JUMP' :
          (d < 12 ? 'E / R3 • GET IN THE COURIER CAR' : 'REACH THE COURIER CAR · ' + Math.round(d) + 'm');
        if (inCar) {
          st.phase = 'drive';
          if (st.marker) st.marker.setPosition(cfg.parachute.x, cfg.parachute.z);
          this.spawnPursuers(rt);
          if (N && N.setWantedStars) N.setWantedStars(2);
          rt.appliedWanted = true;
          missionMsg('Getaway car rolling — drive to the park and take the parachute jump!', 3.0);
        }
        rt.sub = 'RIDE OR DIE · 3/3 DOCUMENTS · REACH THE COURIER CAR';
      } else if (st.phase === 'drive' || st.phase === 'park') {
        const gateP = { x: -214, z: -250 };
        const parkD = distPts(ppos.x, ppos.z, gateP.x, gateP.z);
        if (st.phase === 'drive' && parkD < 19) {
          st.phase = 'park';
          if (st.marker) st.marker.setPosition(cfg.parachute.x, cfg.parachute.z);
          missionMsg('Leave the car and reach the parachute jump platform!', 2.8);
        }
        if (C && C.isSafeZone && C.isSafeZone(ppos.x, ppos.z)) {
          if (N && N.clearWanted) N.clearWanted();
        } else if (N && N.setWantedStars && (N.wantedStars || 0) < 2) {
          N.setWantedStars(2);
        }
        if (st.pursuers.length) {
          for (let i = 0; i < st.pursuers.length; i++) {
            const p = st.pursuers[i];
            if (p && p.update) p.update(dt, { x: ppos.x, z: ppos.z });
          }
        }
        const pCh = cfg.parachute;
        const dCh = distPts(ppos.x, ppos.z, pCh.x, pCh.z);
        rt.nav = { x: pCh.x, z: pCh.z, label: pCh.label || 'PARACHUTE JUMP PLATFORM' };
        rt.blips = [{ x: pCh.x, z: pCh.z, color: '#ffd500', size: 10 }];
        rt.objectiveText = 'Drive to the park and use the parachute jump to bypass the police roadblock.';
        if (st.phase === 'park' && G.activeKey === 'pedestrian' && dCh <= (pCh.radius || 5.5)) {
          rt.hint = 'E / R3 • JUMP WITH THE PARACHUTE';
        } else if (st.phase === 'drive') {
          rt.hint = 'DRIVE TO THE AMUSEMENT PARK · ' + Math.round(parkD) + 'm';
        } else {
          rt.hint = (G.activeKey !== 'pedestrian' ? 'GET OUT OF THE CAR — ' : '') +
            'REACH THE PARACHUTE PLATFORM · ' + Math.round(dCh) + 'm';
        }
        rt.sub = 'RIDE OR DIE · 3/3 DOCUMENTS · POLICE ROADBLOCK ON THE NORTH ROAD';
      } else if (st.phase === 'jump') {
        st.jumpT += dt;
        const dur = 3.4;
        const t = clamp(st.jumpT / dur, 0, 1);
        const s = smooth01(t);
        const a = cfg.parachute, b = cfg.dropZone;
        const x = lerp(a.x, b.x, s);
        const z = lerp(a.z, b.z, s);
        const ground = surfaceY(x, z, 'pedestrian');
        const y = ground + Math.sin(Math.PI * s) * 30 + (1 - s) * 6;
        const ped = G.vehicles.pedestrian;
        if (ped) {
          ped.pos.set(x, y, z);
          ped.heading = Math.atan2(b.x - a.x, b.z - a.z);
          ped.group.position.copy(ped.pos);
          ped.group.rotation.y = ped.heading;
          if (ped.isSwimming) ped.isSwimming = false;
        }
        if (st.canopy) {
          st.canopy.position.set(x, y + 3.1, z);
          st.canopy.rotation.y += dt * 0.4;
        }
        // Pursuers still follow the roads while the player is airborne.
        for (let i = 0; i < st.pursuers.length; i++) {
          const p = st.pursuers[i];
          if (p && p.update) p.update(dt, { x: x, z: z });
        }
        rt.nav = null;
        rt.blips = [];
        rt.objectiveText = 'Parachute over the police roadblock and land north of the park.';
        rt.hint = 'PARACHUTING TO THE WOODS LANDING ZONE';
        rt.sub = 'RIDE OR DIE · BYPASSING THE NORTH ROAD ROADBLOCK';
        if (t >= 1) {
          st.phase = 'deliver';
          if (st.canopy) st.canopy.visible = false;
          if (st.marker) st.marker.setPosition(cfg.safeHouse.x, cfg.safeHouse.z);
          if (ped) {
            ped.pos.set(b.x, surfaceY(b.x, b.z, 'pedestrian') + (ped.footOffset || 0), b.z);
            ped.group.position.copy(ped.pos);
          }
          missionMsg('Touchdown north of the roadblock — deliver the documents to the woods safe house!', 3.2);
        }
      } else if (st.phase === 'deliver') {
        const sh = cfg.safeHouse;
        const d = distPts(ppos.x, ppos.z, sh.x, sh.z);
        rt.nav = { x: sh.x, z: sh.z, label: sh.label || 'WOODS SAFE HOUSE' };
        rt.blips = [{ x: sh.x, z: sh.z, color: '#ffd500', size: 10 }];
        rt.objectiveText = 'Deliver the encrypted documents to the woods safe house.';
        rt.hint = 'REACH THE WOODS SAFE HOUSE · ' + Math.round(d) + 'm';
        rt.sub = 'RIDE OR DIE · 3/3 DOCUMENTS · ROADBLOCK BYPASSED';
        if (d <= (sh.radius || 7.5)) {
          if (G) G.cartelSafehouseUnlocked = true;
          M.complete(cfg.payout, 'ENCRYPTED DOCUMENTS DELIVERED · ROADBLOCK BYPASSED');
        }
      }
    },
    cleanup(rt) {
      const st = rt && rt.cxRide;
      if (st && st.canopy) st.canopy.visible = false;
    }
  };

  // Coral Club escort service: pick up the girls, drive to clients, dose each
  // client with MAQ-25.
  Handlers['escort-maq'] = {
    setup(rt, cfg) {
      spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      enterMissionVehicle(rt, cfg.vehiclePose);
      rt.escort = { phase: cfg.pickup ? 'pickup' : 'stops', stopIndex: 0, dwell: 0, marker: null };
      if (cfg.pickup) this.placePickupMarker(rt);
      else this.placeStopMarker(rt);
      rt.objectiveText = 'Pick up the Coral Club escorts and the MAQ-25 vial case.';
      rt.hint = 'DRIVE TO THE PINK PICKUP CONE AT THE CORAL CLUB';
      rt.sub = 'CORAL CLUB ESCORT SERVICE';
    },
    placePickupMarker(rt) {
      const cfg = rt.cfg, p = cfg.pickup, st = rt.escort;
      if (st.marker) { M.removeRtMarker(rt, st.marker); st.marker = null; }
      if (!p) return;
      st.marker = M.createMarker({
        x: p.x, z: p.z, yMode: 'ground', ringOuter: 2.8, beamHeight: 20,
        color: 0xff4fc8, name: 'EscortPickupCone'
      }, rt);
    },
    placeStopMarker(rt) {
      const cfg = rt.cfg, st = rt.escort, stop = cfg.stops[st.stopIndex];
      if (st.marker) { M.removeRtMarker(rt, st.marker); st.marker = null; }
      if (!stop) return;
      st.marker = M.createMarker({
        x: stop.x, z: stop.z, yMode: 'ground', ringOuter: 2.6, beamHeight: 21,
        color: 0xff4fc8, name: 'EscortClientCone'
      }, rt);
    },
    update(rt, dt, v) {
      const cfg = rt.cfg, st = rt.escort, rec = rt.vehicle, car = rec && rec.obj;
      if (!st || !car) return;
      const G = CC.Game;
      const inCar = G.activeKey === rec.key && v === car;
      const spd = Math.abs(car.speed || 0);
      if (!inCar) {
        rt.hint = 'GET BACK IN THE ' + (cfg.vehicleKey === 'limo' ? 'ESCORT LIMO' : 'ESCORT CAR');
        rt.sub = '';
        return;
      }
      const maxSpd = cfg.maxSpeed || 9.5;
      if (st.phase === 'pickup') {
        const p = cfg.pickup, d = dist2D(car.pos, p);
        rt.nav = { x: p.x, z: p.z, label: p.label || 'CORAL CLUB ESCORT PICKUP' };
        rt.blips = [{ x: p.x, z: p.z, color: '#ff4fc8', size: 9.5 }];
        rt.objectiveText = 'Pick up the Coral Club escorts and the MAQ-25 vial case.';
        if (d < p.radius) {
          if (spd <= maxSpd) {
            st.dwell += dt;
            rt.hint = 'STOP IN THE CORAL CLUB PICKUP CONE';
            rt.sub = 'ESCORTS BOARDING WITH MAQ-25 VIALS — ' + st.dwell.toFixed(1) + 's';
            if (st.dwell >= 0.6) {
              st.phase = 'stops'; st.stopIndex = 0; st.dwell = 0;
              M.removeRtMarker(rt, st.marker); st.marker = null;
              this.placeStopMarker(rt);
              missionMsg('Coral Club escorts aboard with the MAQ-25 vial case', 2.8);
            }
          } else {
            st.dwell = 0; rt.hint = 'SLOW DOWN IN THE CORAL CLUB PICKUP CONE'; rt.sub = '';
          }
        } else {
          st.dwell = 0;
          rt.hint = 'DRIVE TO THE PINK CORAL CLUB PICKUP CONE · ' + Math.round(d) + 'm';
          rt.sub = 'ESCORT SERVICE · PICKUP';
        }
        return;
      }
      const stop = cfg.stops[st.stopIndex];
      if (!stop) return;
      const d = dist2D(car.pos, stop);
      rt.nav = { x: stop.x, z: stop.z, label: stop.label };
      rt.blips = [{ x: stop.x, z: stop.z, color: '#ff4fc8', size: 9.5 }];
      rt.objectiveText = 'Drive the escorts to ' + stop.label + ' and dose the client with MAQ-25 (' +
        (st.stopIndex + 1) + '/' + cfg.stops.length + ').';
      if (d < cfg.stopRadius) {
        if (spd <= maxSpd) {
          st.dwell += dt;
          rt.hint = 'STOP AT THE CLIENT CURB — ADMINISTERING MAQ-25';
          rt.sub = 'ESCORT HANDOFF ' + (st.stopIndex + 1) + '/' + cfg.stops.length + ' — ' + st.dwell.toFixed(1) + 's';
          if (st.dwell >= 0.45) {
            const done = st.stopIndex + 1;
            const client = stop.client || 'CLIENT';
            st.stopIndex++; st.dwell = 0;
            if (st.stopIndex >= cfg.stops.length) {
              M.complete(cfg.payout, cfg.stops.length + '/' + cfg.stops.length + ' CLIENTS DOSED WITH MAQ-25');
              return;
            }
            this.placeStopMarker(rt);
            missionMsg(client + ' DOSED WITH MAQ-25 — ESCORT HANDOFF ' + done + '/' + cfg.stops.length, 2.8);
          }
        } else {
          st.dwell = 0; rt.hint = 'SLOW DOWN AT THE CLIENT CONE'; rt.sub = '';
        }
      } else {
        st.dwell = 0;
        rt.hint = 'FOLLOW THE PINK CONE TO ' + stop.label + ' · ' + Math.round(d) + 'm';
        rt.sub = 'ESCORT RUN ' + (st.stopIndex + 1) + '/' + cfg.stops.length + ' · ' +
          (cfg.productName || 'ESCORTS + MAQ-25') + ' ON BOARD';
      }
    }
  };

  // Pine Market Dispensary tainted weed delivery: load laced weed at the
  // dispensary, deliver to buyers, and dose them with MAQ-25.
  Handlers['weed-maq-delivery'] = {
    setup(rt, cfg) {
      spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      enterMissionVehicle(rt, cfg.vehiclePose);
      rt.weedDel = { phase: 'pickup', stopIndex: 0, dwell: 0, marker: null };
      this.placePickupMarker(rt);
      rt.objectiveText = 'Pick up the ' + (cfg.productName || 'MAQ-25-tainted weed') + ' at Pine Market Dispensary.';
      rt.hint = 'STOP IN THE GREEN PICKUP CONE AT PINE MARKET DISPENSARY';
      rt.sub = 'PINE MARKET DISPENSARY · TAINTED WEED SERVICE';
    },
    placePickupMarker(rt) {
      const cfg = rt.cfg, p = cfg.pickup, st = rt.weedDel;
      if (st.marker) { M.removeRtMarker(rt, st.marker); st.marker = null; }
      if (!p) return;
      st.marker = M.createMarker({
        x: p.x, z: p.z, yMode: 'ground', ringOuter: 2.7, beamHeight: 20,
        color: 0x55f5ff, name: 'WeedPickupCone'
      }, rt);
    },
    placeStopMarker(rt) {
      const cfg = rt.cfg, st = rt.weedDel, stop = cfg.stops[st.stopIndex];
      if (st.marker) { M.removeRtMarker(rt, st.marker); st.marker = null; }
      if (!stop) return;
      st.marker = M.createMarker({
        x: stop.x, z: stop.z, yMode: 'ground', ringOuter: 2.6, beamHeight: 21,
        color: 0xffd500, name: 'WeedBuyerCone'
      }, rt);
    },
    update(rt, dt, v) {
      const cfg = rt.cfg, st = rt.weedDel, rec = rt.vehicle, car = rec && rec.obj;
      if (!st || !car) return;
      const G = CC.Game;
      const inCar = G.activeKey === rec.key && v === car;
      const spd = Math.abs(car.speed || 0);
      if (!inCar) {
        rt.hint = 'GET BACK IN THE ' + (cfg.vehicleKey === 'truck' ? 'DELIVERY TRUCK' : 'DISPENSARY CAR');
        rt.sub = '';
        return;
      }
      const maxSpd = cfg.maxSpeed || 8.5;
      if (st.phase === 'pickup') {
        const p = cfg.pickup, d = dist2D(car.pos, p);
        rt.nav = { x: p.x, z: p.z, label: p.label || 'PINE MARKET DISPENSARY' };
        rt.blips = [{ x: p.x, z: p.z, color: '#55f5ff', size: 9.5 }];
        rt.objectiveText = 'Pick up the ' + (cfg.productName || 'MAQ-25-tainted weed') + ' at Pine Market Dispensary.';
        if (d < p.radius) {
          if (spd <= (p.maxSpeed || maxSpd)) {
            st.dwell += dt;
            rt.hint = 'STOP IN THE PINE MARKET LOADING CONE';
            rt.sub = 'LOADING ' + (cfg.productName || 'TAINTED WEED') + ' — ' + st.dwell.toFixed(1) + 's';
            if (st.dwell >= 0.65) {
              st.phase = 'stops'; st.stopIndex = 0; st.dwell = 0;
              M.removeRtMarker(rt, st.marker); st.marker = null;
              this.placeStopMarker(rt);
              missionMsg('MAQ-25-tainted weed loaded — first buyer marked', 2.8);
            }
          } else {
            st.dwell = 0; rt.hint = 'SLOW DOWN IN THE DISPENSARY CONE'; rt.sub = '';
          }
        } else {
          st.dwell = 0;
          rt.hint = 'DRIVE TO THE CYAN CONE AT PINE MARKET DISPENSARY · ' + Math.round(d) + 'm';
          rt.sub = 'DISPENSARY LOADING CURB';
        }
        return;
      }
      const stop = cfg.stops[st.stopIndex];
      if (!stop) return;
      const d = dist2D(car.pos, stop);
      rt.nav = { x: stop.x, z: stop.z, label: stop.label };
      rt.blips = [{ x: stop.x, z: stop.z, color: '#ffd500', size: 9.5 }];
      rt.objectiveText = 'Deliver the MAQ-25-tainted weed to ' + stop.label + ' and dose the buyer (' +
        (st.stopIndex + 1) + '/' + cfg.stops.length + ').';
      if (d < cfg.stopRadius) {
        if (spd <= maxSpd) {
          st.dwell += dt;
          rt.hint = 'STOP IN THE BUYER CONE — HANDING OVER TAINTED WEED';
          rt.sub = 'TAINTED WEED DELIVERY ' + (st.stopIndex + 1) + '/' + cfg.stops.length + ' — ' + st.dwell.toFixed(1) + 's';
          if (st.dwell >= 0.45) {
            const done = st.stopIndex + 1;
            const buyer = stop.client || stop.label;
            st.stopIndex++; st.dwell = 0;
            if (st.stopIndex >= cfg.stops.length) {
              M.complete(cfg.payout, cfg.stops.length + '/' + cfg.stops.length + ' TAINTED WEED DELIVERIES · MAQ-25 DOSED');
              return;
            }
            this.placeStopMarker(rt);
            missionMsg(buyer + ' DOSED WITH MAQ-25 — TAINTED WEED DELIVERED', 2.8);
          }
        } else {
          st.dwell = 0; rt.hint = 'SLOW DOWN IN THE BUYER CONE'; rt.sub = '';
        }
      } else {
        st.dwell = 0;
        rt.hint = 'FOLLOW THE YELLOW CONE TO ' + stop.label + ' · ' + Math.round(d) + 'm';
        rt.sub = 'TAINTED WEED RUN ' + (st.stopIndex + 1) + '/' + cfg.stops.length + ' · ' +
          (cfg.productName || 'MAQ-25 WEED') + ' ON BOARD';
      }
    }
  };

  /* ------------------------------------------------------------------ */
  /* Cartel Del Sol arms pipeline handlers                               */
  /* ------------------------------------------------------------------ */
  function makeArmsCrateMesh(count, opts) {
    opts = opts || {};
    const g = new THREE.Group();
    const bodyMat = lam(opts.color == null ? 0x3c463c : opts.color);
    const frameMat = lam(0x161d1b);
    const labelMat = lam(0xd4c9a4);
    const latchMat = lam(0xc29f45, { emissive: 0x2a1d05, emissiveIntensity: 0.4 });
    const n = Math.max(1, count || 1);
    for (let i = 0; i < n; i++) {
      const c = new THREE.Group();
      addBox(c, 0.95, 0.5, 0.6, bodyMat, 0, 0.25, 0);
      addBox(c, 0.99, 0.08, 0.64, frameMat, 0, 0.5, 0);
      [-0.28, 0.28].forEach(function (x) {
        addBox(c, 0.08, 0.54, 0.64, frameMat, x, 0.25, 0);
      });
      addBox(c, 0.44, 0.025, 0.45, labelMat, 0, 0.548, 0);
      addBox(c, 0.14, 0.05, 0.05, latchMat, 0.33, 0.36, 0.31);
      addBox(c, 0.14, 0.05, 0.05, latchMat, 0.33, 0.18, 0.31);
      if (n > 1) {
        c.position.set(i === 1 ? 0.52 : (i === 2 ? -0.52 : 0), i >= 2 ? 0.52 : 0, 0);
      }
      g.add(c);
    }
    g.name = opts.name || 'ArmsCrateStack';
    return g;
  }

  function armsRoadsideSpot(stop, side, dist) {
    let dx = 1, dz = 0;
    if (CC.nearestRoad) {
      try {
        const nr = CC.nearestRoad(stop.x, stop.z);
        if (nr && isFinite(nr.dx) && isFinite(nr.dz) && (Math.abs(nr.dx) + Math.abs(nr.dz)) > 0.1) {
          dx = nr.dx; dz = nr.dz;
        }
      } catch (e) {}
    }
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    const rx = dz, rz = -dx;
    const off = dist == null ? 6.4 : dist;
    const p = findClearSpot(stop.x + rx * side * off, stop.z + rz * side * off, 0.65, false);
    return { x: p.x, z: p.z };
  }

  function spawnArmsNeonPursuers(rt) {
    const st = rt.armsNeon, cfg = rt.cfg;
    if (!st || st.pursuers.length) return;
    // Both cruisers spawn on the clear eastern Main Street stretch; the
    // airbase hangars west of x=135 carry solid baked colliders.
    const seeds = [
      { x: cfg.vehiclePose.x + 1, z: cfg.vehiclePose.z, h: cfg.vehiclePose.h },
      { x: cfg.vehiclePose.x + 8, z: cfg.vehiclePose.z, h: cfg.vehiclePose.h }
    ];
    for (let i = 0; i < seeds.length; i++) {
      const seed = seeds[i];
      const p = spawnRoadPursuer(rt, {
        key: 'car', color: 0x172238, variant: 'police',
        name: 'NeonSecurityCruiser' + i,
        anchors: [[seed.x, seed.z], [cfg.pickup.x, cfg.pickup.z], [199, -1856], [cfg.drop.x, cfg.drop.z]],
        mode: 'pursue', speed: 15.0, stopDistance: 6.0,
        spawn: seed, lane: 'auto'
      });
      if (p) st.pursuers.push(p);
    }
  }

  Handlers['arms-neon-haul'] = {
    setup(rt, cfg) {
      spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      enterMissionVehicle(rt, cfg.vehiclePose);
      const st = rt.armsNeon = { phase: 'pickup', dwell: 0, marker: null, pursuers: [], crateProp: null };
      const cs = findClearSpot(cfg.pickup.x + 3.2, cfg.pickup.z, 0.9, false);
      st.crateProp = makeArmsCrateMesh(2, { name: 'NeonCityChineseArmsCrates' });
      st.crateProp.position.set(cs.x, surfaceY(cs.x, cs.z, 'pedestrian') + 0.02, cs.z);
      st.crateProp.rotation.y = 0.35;
      spawnMissionProp(rt, st.crateProp);
      st.marker = M.createMarker({
        x: cfg.pickup.x, z: cfg.pickup.z, yMode: 'ground', ringOuter: 2.7,
        beamHeight: 22, color: 0x5ff5ff, name: 'NeonArmsPickupCone'
      }, rt);
      rt.objectiveText = 'Drive to the Main Street freight curb in Neon City and load the Chinese arms crate.';
      rt.hint = 'FOLLOW THE CYAN CONE TO THE NEON CITY FREIGHT CURB';
      rt.sub = 'CARTEL DEL SOL ARMS · CHINESE IMPORT VIA NEON ISLAND CITY';
    },
    update(rt, dt, v) {
      const cfg = rt.cfg, st = rt.armsNeon, rec = rt.vehicle, car = rec && rec.obj;
      const G = CC.Game;
      if (!st || !car) return;
      for (let i = 0; i < st.pursuers.length; i++) {
        const p = st.pursuers[i];
        if (p && p.update) p.update(dt, { x: car.pos.x, z: car.pos.z });
      }
      const inCar = G.activeKey === rec.key && v === car;
      const spd = Math.abs(car.speed || 0);
      if (st.phase === 'pickup') {
        const p = cfg.pickup, d = dist2D(car.pos, p);
        rt.nav = { x: p.x, z: p.z, label: p.label };
        rt.blips = [{ x: p.x, z: p.z, color: '#5ff5ff', size: 9.5 }];
        rt.objectiveText = 'Collect the Chinese arms crate at the Neon City Main Street freight curb.';
        if (!inCar) { rt.hint = 'GET BACK IN THE ARMORED PICKUP'; rt.sub = ''; return; }
        if (d < p.radius) {
          if (spd <= cfg.maxLoadSpeed) {
            st.dwell += dt;
            rt.hint = 'STOP AT THE FREIGHT CURB — LOADING THE CHINESE ARMS CRATE';
            rt.sub = 'LOADING CHINESE ARMS CRATE — ' + st.dwell.toFixed(1) + 's';
            if (st.dwell >= 0.9) {
              st.phase = 'escape'; st.dwell = 0;
              if (st.crateProp) st.crateProp.visible = false;
              if (st.marker) { M.removeRtMarker(rt, st.marker); st.marker = null; }
              st.marker = M.createMarker({
                x: cfg.drop.x, z: cfg.drop.z, yMode: 'ground', ringOuter: 3.2,
                beamHeight: 25, color: 0xffb347, name: 'NeonArmsDropCone'
              }, rt);
              spawnArmsNeonPursuers(rt);
              missionMsg('Chinese arms crate loaded — Neon City security is moving!', 3.0);
            }
          } else { st.dwell = 0; rt.hint = 'SLOW DOWN AT THE NEON CITY FREIGHT CURB'; rt.sub = ''; }
        } else {
          st.dwell = 0;
          rt.hint = 'FOLLOW THE CYAN CONE TO THE NEON CITY FREIGHT CURB · ' + Math.round(d) + 'm';
          rt.sub = 'GHOST CARGO · CHINESE IMPORT VIA NEON ISLAND CITY';
        }
        return;
      }
      const drop = cfg.drop, d = dist2D(car.pos, drop);
      rt.nav = { x: drop.x, z: drop.z, label: drop.label };
      rt.blips = [{ x: drop.x, z: drop.z, color: '#ffb347', size: 9.5 }];
      st.pursuers.forEach(function (p) {
        if (p && !p.dead) rt.blips.push({ x: p.x, z: p.z, color: '#ff3b2f', size: 8, primary: false });
      });
      rt.objectiveText = 'Run the Neon City ring road to the north freight gate with the Chinese arms crate.';
      if (!inCar) { rt.hint = 'GET BACK IN THE ARMORED PICKUP'; rt.sub = ''; return; }
      if (d < drop.radius) {
        if (spd <= cfg.maxDropSpeed) {
          st.dwell += dt;
          rt.hint = 'STOP AT THE NORTH FREIGHT GATE — HANDING OFF THE ARMS CRATE';
          rt.sub = 'NEON CITY FREIGHT GATE — ' + st.dwell.toFixed(1) + '/0.8s';
          if (st.dwell >= 0.8) {
            M.complete(cfg.payout, 'CHINESE ARMS CRATE HANDED OFF ON NEON ISLAND CITY');
          }
        } else { st.dwell = 0; rt.hint = 'SLOW DOWN AT THE NORTH FREIGHT GATE'; rt.sub = ''; }
      } else {
        st.dwell = 0;
        rt.hint = 'FOLLOW THE ORANGE CONE TO THE NEON CITY NORTH FREIGHT GATE · ' + Math.round(d) + 'm';
        rt.sub = 'GHOST CARGO · OUTRUN NEON CITY SECURITY';
      }
    }
  };

  function armsCargoCrash(rt, impact) {
    if (!M.active || M.active !== rt || rt.phase !== 'active') return;
    const st = rt.armsPort;
    if (!st || st.crashCooldown > 0 || st.integrity <= 0) return;
    st.crashCooldown = 0.55;
    st.integrity = Math.max(0, st.integrity - 12);
    if (CC.Game && CC.Game.showMessage) {
      CC.Game.showMessage('ARMS CARGO DAMAGED — ' + st.integrity + '% integrity remaining', 2.4);
    }
    if (st.integrity <= 0) {
      const car = rt.vehicle && rt.vehicle.obj;
      if (car && car.pos) M.spawnBoom(car.pos.x, car.pos.y + 1.2, car.pos.z, 9, 'truck');
      M.fail('CARGO DESTROYED', 'The Chinese arms consignment was destroyed in transit.');
    }
    void impact;
  }

  Handlers['arms-port-delivery'] = {
    setup(rt, cfg) {
      const rec = spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      enterMissionVehicle(rt, cfg.vehiclePose);
      const st = rt.armsPort = {
        phase: 'pickup', dwell: 0, marker: null, integrity: 100, crashCooldown: 0, cargoMesh: null
      };
      const car = rec && rec.obj;
      if (car && car.registerCrash) {
        const origCrash = car.registerCrash;
        car.registerCrash = function (impact) {
          origCrash.call(car, impact);
          armsCargoCrash(rt, impact);
        };
        rec.unbindCrash = function () { if (car.registerCrash) car.registerCrash = origCrash; };
      }
      const cs = findClearSpot(cfg.pickup.x + 3.3, cfg.pickup.z, 0.9, false);
      st.crateProp = makeArmsCrateMesh(2, { name: 'PortCityChineseArmsContainerCrates' });
      st.crateProp.position.set(cs.x, surfaceY(cs.x, cs.z, 'pedestrian') + 0.02, cs.z);
      st.crateProp.rotation.y = -0.25;
      spawnMissionProp(rt, st.crateProp);
      st.marker = M.createMarker({
        x: cfg.pickup.x, z: cfg.pickup.z, yMode: 'ground', ringOuter: 2.7,
        beamHeight: 22, color: 0xffb347, name: 'PortArmsPickupCone'
      }, rt);
      rt.meter = { label: 'ARMS CARGO INTEGRITY: 100%', value: 1, color: '#52c462' };
      rt.objectiveText = 'Drive down River Port Road to Port City Berth 4 and load the Chinese arms consignment.';
      rt.hint = 'FOLLOW RIVER PORT ROAD TO PORT CITY BERTH 4';
      rt.sub = 'SECOND AMENDMENT PAPER FRONT · CARTEL DEL SOL IMPORT';
    },
    update(rt, dt, v) {
      const cfg = rt.cfg, st = rt.armsPort, rec = rt.vehicle, car = rec && rec.obj;
      const G = CC.Game;
      if (!st || !car) return;
      st.crashCooldown = Math.max(0, st.crashCooldown - dt);
      const pct = Math.max(0, Math.round(st.integrity));
      rt.meter = {
        label: 'ARMS CARGO INTEGRITY: ' + pct + '%', value: pct / 100,
        color: pct > 55 ? '#52c462' : (pct > 25 ? '#ffb347' : '#ff4b3e')
      };
      if (st.integrity <= 0) return;
      const inCar = G.activeKey === rec.key && v === car;
      const spd = Math.abs(car.speed || 0);
      if (st.phase === 'pickup') {
        const p = cfg.pickup, d = dist2D(car.pos, p);
        rt.nav = { x: p.x, z: p.z, label: p.label };
        rt.blips = [{ x: p.x, z: p.z, color: '#ffb347', size: 9.5 }];
        rt.objectiveText = 'Load the Chinese arms consignment at Port City Berth 4.';
        if (!inCar) { rt.hint = 'GET BACK IN THE PORT COURIER TRUCK'; rt.sub = ''; return; }
        if (d < p.radius) {
          if (spd <= cfg.maxLoadSpeed) {
            st.dwell += dt;
            rt.hint = 'STOP AT PORT CITY BERTH 4 — LOADING THE CHINESE ARMS CONSIGNMENT';
            rt.sub = 'LOADING CHINESE ARMS CONSIGNMENT — ' + st.dwell.toFixed(1) + 's';
            if (st.dwell >= 0.9) {
              st.phase = 'deliver'; st.dwell = 0;
              if (st.crateProp) st.crateProp.visible = false;
              if (st.marker) { M.removeRtMarker(rt, st.marker); st.marker = null; }
              st.marker = M.createMarker({
                x: cfg.drop.x, z: cfg.drop.z, yMode: 'ground', ringOuter: 3.0,
                beamHeight: 23, color: 0xffd500, name: 'SecondAmendmentDropCone'
              }, rt);
              st.cargoMesh = makeArmsCrateMesh(3, { name: 'TruckArmsLoad' });
              st.cargoMesh.scale.setScalar(0.56);
              st.cargoMesh.position.set(0, 1.28, -1.35);
              car.group.add(st.cargoMesh);
              missionMsg('Chinese arms consignment loaded — keep the cargo intact to Second Amendment', 3.2);
            }
          } else { st.dwell = 0; rt.hint = 'SLOW DOWN AT PORT CITY BERTH 4'; rt.sub = ''; }
        } else {
          st.dwell = 0;
          rt.hint = 'FOLLOW THE ORANGE CONE TO PORT CITY BERTH 4 · ' + Math.round(d) + 'm';
          rt.sub = 'CARTEL DEL SOL ARMS IMPORT · CHINESE FREIGHT';
        }
        return;
      }
      const drop = cfg.drop, d = dist2D(car.pos, drop);
      rt.nav = { x: drop.x, z: drop.z, label: drop.label };
      rt.blips = [{ x: drop.x, z: drop.z, color: '#ffd500', size: 9.5 }];
      rt.objectiveText = 'Deliver the Chinese arms consignment to the Second Amendment loading lot.';
      if (!inCar) { rt.hint = 'GET BACK IN THE PORT COURIER TRUCK'; rt.sub = ''; return; }
      if (d < drop.radius) {
        if (spd <= cfg.maxDropSpeed) {
          st.dwell += dt;
          rt.hint = 'STOP IN THE SECOND AMENDMENT LOADING LOT — UNLOADING THE ARMS';
          rt.sub = 'UNLOADING AT SECOND AMENDMENT — ' + st.dwell.toFixed(1) + '/0.9s · CARGO ' + pct + '%';
          if (st.dwell >= 0.9) {
            if (st.cargoMesh) st.cargoMesh.visible = false;
            M.complete(cfg.payout, 'CHINESE ARMS CONSIGNMENT DELIVERED TO THE SECOND AMENDMENT FRONT');
          }
        } else { st.dwell = 0; rt.hint = 'SLOW DOWN IN THE SECOND AMENDMENT LOT'; rt.sub = ''; }
      } else {
        st.dwell = 0;
        rt.hint = 'FOLLOW THE YELLOW CONE TO SECOND AMENDMENT · ' + Math.round(d) + 'm';
        rt.sub = 'PAPER FRONT DELIVERY · CARGO INTEGRITY ' + pct + '% · EACH CRASH -12%';
      }
    }
  };

  Handlers['arms-enforcer-stops'] = {
    setup(rt, cfg) {
      const rec = spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      enterMissionVehicle(rt, cfg.vehiclePose);
      const st = rt.armsEnforcers = {
        phase: 'load', stopIndex: 0, dwell: 0, marker: null, crew: [], cargoMesh: null
      };
      const cs = findClearSpot(cfg.load.x + 3.2, cfg.load.z - 2.4, 0.9, false);
      st.crateProp = makeArmsCrateMesh(3, { name: 'SecondAmendmentArmsLoadingCrates' });
      st.crateProp.position.set(cs.x, surfaceY(cs.x, cs.z, 'pedestrian') + 0.02, cs.z);
      st.crateProp.rotation.y = 0.25;
      spawnMissionProp(rt, st.crateProp);
      st.marker = M.createMarker({
        x: cfg.load.x, z: cfg.load.z, yMode: 'ground', ringOuter: 2.7,
        beamHeight: 20, color: 0xffb347, name: 'SecondAmendmentLoadCone'
      }, rt);
      // Cartel enforcer crews wait at each delivery stop (all stationary and
      // non-hostile, staged on the roadside shoulder).
      for (let si = 0; si < cfg.stops.length; si++) {
        const stop = cfg.stops[si];
        for (let side = -1; side <= 1; side += 2) {
          const spot = armsRoadsideSpot(stop, side, 6.4);
          const ped = spawnMissionEnemy(rt, {
            x: spot.x, z: spot.z, role: 'gang', mode: 'static',
            heading: Math.atan2(stop.x - spot.x, stop.z - spot.z),
            shoot: false, faceRange: 16, fireRange: 0, hp: 100
          });
          if (ped) {
            if (!ped._missionAI.opts) ped._missionAI.opts = {};
            ped._missionAI.opts.fixedY = surfaceY(spot.x, spot.z, 'pedestrian') + (ped.footOffset || 0);
            st.crew.push({ ped: ped, stopIndex: si });
          }
        }
      }
      rt.objectiveText = 'Pick up the modified rifles at the Second Amendment loading lot.';
      rt.hint = 'FOLLOW THE ORANGE CONE TO THE SECOND AMENDMENT LOADING LOT';
      rt.sub = 'CARTEL DEL SOL ENFORCER ROLL CALL · 0/3 CREWS';
    },
    update(rt, dt, v) {
      const cfg = rt.cfg, st = rt.armsEnforcers, rec = rt.vehicle, car = rec && rec.obj;
      const G = CC.Game;
      if (!st || !car) return;
      const inCar = G.activeKey === rec.key && v === car;
      const spd = Math.abs(car.speed || 0);
      if (st.phase === 'load') {
        const p = cfg.load, d = dist2D(car.pos, p);
        rt.nav = { x: p.x, z: p.z, label: p.label };
        rt.blips = [{ x: p.x, z: p.z, color: '#ffb347', size: 9.5 }];
        rt.objectiveText = 'Pick up the crate of modified rifles at the Second Amendment loading lot.';
        if (!inCar) { rt.hint = 'GET BACK IN THE ARMORY TRUCK'; rt.sub = ''; return; }
        if (d < p.radius) {
          if (spd <= 9.5) {
            st.dwell += dt;
            rt.hint = 'STOP IN THE SECOND AMENDMENT LOT — LOADING THE ARMS CRATES';
            rt.sub = 'LOADING MODIFIED RIFLES — ' + st.dwell.toFixed(1) + 's';
            if (st.dwell >= 0.9) {
              st.phase = 'deliver'; st.stopIndex = 0; st.dwell = 0;
              if (st.crateProp) st.crateProp.visible = false;
              if (st.marker) M.removeRtMarker(rt, st.marker);
              st.cargoMesh = makeArmsCrateMesh(3, { name: 'ArmoryTruckCrates' });
              st.cargoMesh.scale.setScalar(0.56);
              st.cargoMesh.position.set(0, 1.28, -1.35);
              car.group.add(st.cargoMesh);
              this.placeStopMarker(rt);
              missionMsg('Armory truck loaded — deliver the rifles to the Cartel del Sol enforcer crews', 3.2);
            }
          } else { st.dwell = 0; rt.hint = 'SLOW DOWN IN THE SECOND AMENDMENT LOT'; rt.sub = ''; }
        } else {
          st.dwell = 0;
          rt.hint = 'FOLLOW THE ORANGE CONE TO SECOND AMENDMENT · ' + Math.round(d) + 'm';
          rt.sub = 'CARTEL DEL SOL ARMS · ARMORY LOAD';
        }
        return;
      }
      const stop = cfg.stops[st.stopIndex];
      if (!stop) return;
      const d = dist2D(car.pos, stop);
      rt.nav = { x: stop.x, z: stop.z, label: stop.label };
      rt.blips = [{ x: stop.x, z: stop.z, color: '#ffb347', size: 9.5 }];
      rt.objectiveText = 'Deliver the crate of rifles to the ' + stop.label + ' (' +
        (st.stopIndex + 1) + '/' + cfg.stops.length + ').';
      if (!inCar) { rt.hint = 'GET BACK IN THE ARMORY TRUCK'; rt.sub = ''; return; }
      if (d < cfg.stopRadius) {
        if (spd <= cfg.maxSpeed) {
          st.dwell += dt;
          rt.hint = 'STOP AT THE ENFORCER CREW — HANDING OVER THE ARMS CRATE';
          rt.sub = 'HANDOFF ' + (st.stopIndex + 1) + '/' + cfg.stops.length + ' — ' + st.dwell.toFixed(1) + 's';
          if (st.dwell >= 0.55) {
            const done = st.stopIndex + 1;
            st.stopIndex++; st.dwell = 0;
            if (st.cargoMesh) {
              const crates = st.cargoMesh;
              const hideIdx = crates.children.length - done;
              if (hideIdx >= 0 && crates.children[hideIdx]) crates.children[hideIdx].visible = false;
            }
            if (st.stopIndex >= cfg.stops.length) {
              M.complete(cfg.payout, '3/3 ENFORCER CREWS ARMED · CARTEL DEL SOL');
              return;
            }
            this.placeStopMarker(rt);
            missionMsg('Arms delivered to ' + stop.label + ' (' + done + '/' + cfg.stops.length + ')', 2.8);
          }
        } else { st.dwell = 0; rt.hint = 'SLOW DOWN AT THE ENFORCER CREW CONE'; rt.sub = ''; }
      } else {
        st.dwell = 0;
        rt.hint = 'FOLLOW THE ORANGE CONE TO ' + stop.label + ' · ' + Math.round(d) + 'm';
        rt.sub = 'ENFORCER ROLL CALL ' + (st.stopIndex + 1) + '/' + cfg.stops.length + ' · ' +
          (cfg.stops.length - st.stopIndex) + ' ARMS CRATES ON BOARD';
      }
    },
    placeStopMarker(rt) {
      const cfg = rt.cfg, st = rt.armsEnforcers, stop = cfg.stops[st.stopIndex];
      if (st.marker) { M.removeRtMarker(rt, st.marker); st.marker = null; }
      if (!stop) return;
      st.marker = M.createMarker({
        x: stop.x, z: stop.z, yMode: 'ground', ringOuter: 2.8,
        beamHeight: 22, color: 0xffb347, name: 'ArmsEnforcerCrewCone'
      }, rt);
    }
  };

  function makeArmsLedgerCase() {
    const g = new THREE.Group();
    addBox(g, 0.78, 0.14, 0.56, lam(0x20272d), 0, 0.07, 0);
    addBox(g, 0.72, 0.11, 0.5, lam(0x2e3a42), 0, 0.19, 0);
    addBox(g, 0.58, 0.03, 0.38, lam(0xe8e2cc), 0, 0.255, 0);
    addBox(g, 0.22, 0.04, 0.08, lam(0xc29f45), 0, 0.15, 0.29);
    addBox(g, 0.78, 0.035, 0.06, basic(0x5ff5ff, { transparent: true, opacity: 0.75 }), 0, 0.3, 0);
    return g;
  }

  Handlers['arms-ledger-raid'] = {
    setup(rt, cfg) {
      const G = CC.Game;
      installMissionPedTrace(rt);
      const rec = spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { color: cfg.vehicleColor, keepActive: true });
      if (rec && rec.obj) rec.obj.setVisible(true);
      const start = cfg.startPed || { x: -24.5, z: -116.8, h: 2.72 };
      G.selectVehicle('pedestrian', { x: start.x, z: start.z, h: start.h, s: 0 });
      const st = rt.armsLedger = {
        phase: 'agents', agentsDown: 0, hasLedger: false, escapeStarted: false,
        pursuers: [], agents: [], marker: null, evidence: null, dwell: 0
      };
      st.evidence = makeArmsLedgerCase();
      st.evidence.position.set(cfg.ledger.x, surfaceY(cfg.ledger.x, cfg.ledger.z, 'pedestrian') + 0.1, cfg.ledger.z);
      st.evidence.rotation.y = 0.4;
      spawnMissionProp(rt, st.evidence);
      st.marker = M.createMarker({
        x: cfg.ledger.x, z: cfg.ledger.z, yMode: 'ground', ringOuter: 2.2,
        beamHeight: 15, color: 0xff5b3d, name: 'ArmsLedgerEvidenceCone'
      }, rt);
      for (let i = 0; i < cfg.agents.length; i++) {
        const a = cfg.agents[i];
        const ped = spawnMissionEnemy(rt, {
          x: a.x, z: a.z, role: 'gang', heading: a.h || 0, mode: 'static',
          shoot: true, faceRange: 40, fireRange: 27, fireInterval: 1.75,
          hitChance: 0.075, damage: 4, hp: 1.9,
          canShoot: function (ai, player) {
            if (!rt || !rt.armsLedger || rt.armsLedger.hasLedger) return false;
            if (!player || !player.pos) return false;
            return Math.hypot(player.pos.x - ai.x, player.pos.z - ai.z) < 27;
          },
          onDown: function () {
            st.agentsDown++;
            missionMsg('ATF agent down (' + st.agentsDown + '/' + cfg.agents.length + ')', 1.8);
            if (st.agentsDown >= cfg.agents.length && st.phase === 'agents') {
              st.phase = 'ledger';
              if (st.marker) st.marker.setPosition(cfg.ledger.x, cfg.ledger.z);
              missionMsg('Agents down — grab the Cartel del Sol arms ledger with E!', 3.2);
            }
          }
        });
        if (ped) st.agents.push(ped);
      }
      rt.objectiveText = 'Eliminate the three ATF agents guarding the Cartel del Sol arms ledger.';
      rt.hint = 'USE YOUR WEAPON — TAKE DOWN THE ATF AGENTS';
      rt.sub = 'SECOND AMENDMENT FRONT · SEIZED ARMS LEDGER';
    },
    handleKey(rt, k) {
      const st = rt.armsLedger, cfg = rt.cfg, G = CC.Game;
      if (!st || k !== 'e') return false;
      if (st.phase !== 'ledger') return false;
      if (G.activeKey !== 'pedestrian') return false;
      const ped = G.vehicles.pedestrian;
      if (!ped || !ped.pos) return false;
      if (distPts(ped.pos.x, ped.pos.z, cfg.ledger.x, cfg.ledger.z) > (cfg.ledger.radius || 2.8)) return false;
      st.hasLedger = true;
      st.phase = 'toCar';
      if (st.evidence) st.evidence.visible = false;
      if (st.marker) st.marker.setPosition(cfg.vehiclePose.x, cfg.vehiclePose.z);
      missionMsg('Arms ledger secured — reach the cartel muscle car and drive to Port City!', 3.2);
      return true;
    },
    spawnPursuers(rt) {
      const st = rt.armsLedger, cfg = rt.cfg;
      if (!st || st.pursuers.length) return;
      const seeds = [
        { x: -95, z: -85, h: Math.PI / 2 },
        { x: -75.6, z: -49.4, h: Math.PI }
      ];
      for (let i = 0; i < seeds.length; i++) {
        const seed = seeds[i];
        const w = spawnRoadPursuer(rt, {
          key: 'car', color: 0xf1f3f0, variant: 'police',
          name: 'ArmsATFPursuit' + i,
          anchors: [[seed.x, seed.z], [cfg.vehiclePose.x, cfg.vehiclePose.z], [cfg.portDrop.x, cfg.portDrop.z]],
          mode: 'pursue', speed: 18.0, stopDistance: 6.0,
          spawn: seed, lane: 'auto'
        });
        if (w) st.pursuers.push(w);
      }
    },
    update(rt, dt, v) {
      const st = rt.armsLedger, cfg = rt.cfg, rec = rt.vehicle, car = rec && rec.obj;
      const G = CC.Game;
      if (!st || !car) return;
      const pv = v || playerVehicle();
      const ppos = pv && pv.pos ? pv.pos : { x: 0, z: 0 };
      for (let i = 0; i < st.pursuers.length; i++) {
        const p = st.pursuers[i];
        if (p && p.update) p.update(dt, { x: car.pos.x, z: car.pos.z });
      }
      const inCar = G.activeKey === rec.key && v === car;
      if (st.phase === 'agents') {
        const live = st.agents.filter(function (p) { return p && !p._crimeDown && !p.disposed; });
        let near = null, nd = Infinity;
        for (let i = 0; i < live.length; i++) {
          const p = live[i];
          const d = distPts(ppos.x, ppos.z, p.position.x, p.position.z);
          if (d < nd) { nd = d; near = p; }
        }
        rt.nav = near ? { x: near.position.x, z: near.position.z, label: 'ATF AGENT' } : null;
        rt.blips = live.map(function (p) { return { x: p.position.x, z: p.position.z, color: '#ff5b3d', size: 8.5 }; });
        rt.objectiveText = 'Eliminate the three ATF agents guarding the Cartel del Sol arms ledger (' + st.agentsDown + '/' + cfg.agents.length + ').';
        rt.hint = 'USE YOUR WEAPON — ATF AGENTS ' + st.agentsDown + '/' + cfg.agents.length +
          (near ? ' · NEAREST ' + Math.round(nd) + 'm' : '');
        rt.sub = 'SECOND AMENDMENT FRONT · SEIZED ARMS LEDGER EVIDENCE';
        return;
      }
      if (st.phase === 'ledger') {
        rt.nav = { x: cfg.ledger.x, z: cfg.ledger.z, label: cfg.ledger.label };
        rt.blips = [{ x: cfg.ledger.x, z: cfg.ledger.z, color: '#ffd500', size: 9.5 }];
        rt.objectiveText = 'Grab the Cartel del Sol arms ledger evidence case with E.';
        const dLedger = distPts(ppos.x, ppos.z, cfg.ledger.x, cfg.ledger.z);
        if (G.activeKey === 'pedestrian') {
          rt.hint = dLedger <= (cfg.ledger.radius || 2.8)
            ? 'E / R3 • GRAB THE ARMS LEDGER'
            : 'REACH THE EVIDENCE CASE · ' + Math.round(dLedger) + 'm';
        } else {
          rt.hint = 'EXIT THE CAR AND GRAB THE ARMS LEDGER';
        }
        rt.sub = 'ATF AGENTS DOWN · 3/3 · GRAB THE LEDGER';
        return;
      }
      if (!st.hasLedger) return;
      if (!inCar) {
        rt.nav = { x: car.pos.x, z: car.pos.z, label: 'CARTEL MUSCLE CAR' };
        rt.blips = [{ x: car.pos.x, z: car.pos.z, color: '#55f5ff', size: 9.5 }];
        rt.objectiveText = 'Reach the cartel muscle car in the Second Amendment parking lot.';
        const dCar = distPts(ppos.x, ppos.z, car.pos.x, car.pos.z);
        rt.hint = dCar <= (cfg.boardRange || 11) ? 'E / R3 • GET IN THE CARTEL MUSCLE CAR' : 'REACH THE CARTEL MUSCLE CAR · ' + Math.round(dCar) + 'm';
        rt.sub = 'LEDGER SECURED · ESCAPE DOWN RIVER PORT ROAD TO PORT CITY';
        return;
      }
      if (!st.escapeStarted) {
        st.escapeStarted = true;
        this.spawnPursuers(rt);
        missionMsg('ATF pursuit! Drive the ledger down River Port Road to Port City and burn it!', 3.2);
      }
      const spd = Math.abs(car.speed || 0);
      const d = distPts(car.pos.x, car.pos.z, cfg.portDrop.x, cfg.portDrop.z);
      rt.nav = { x: cfg.portDrop.x, z: cfg.portDrop.z, label: cfg.portDrop.label };
      rt.blips = [{ x: cfg.portDrop.x, z: cfg.portDrop.z, color: '#ff7a3c', size: 10 }];
      st.pursuers.forEach(function (p) {
        if (p && !p.dead) rt.blips.push({ x: p.x, z: p.z, color: '#ff3b2f', size: 8, primary: false });
      });
      rt.objectiveText = 'Escape down River Port Road to Port City and burn the Cartel del Sol arms ledger.';
      if (d < cfg.portDrop.radius) {
        if (spd <= 11) {
          st.dwell += dt;
          rt.hint = 'STOP AT THE PORT CITY INCINERATOR BERTH';
          rt.sub = 'BURNING THE ARMS LEDGER — ' + st.dwell.toFixed(1) + '/0.9s';
          if (st.dwell >= 0.9) {
            M.complete(cfg.payout, 'CARTEL DEL SOL ARMS LEDGER BURNED · MAQ-25 MONEY TRAIL EXPOSED');
          }
        } else { st.dwell = 0; rt.hint = 'SLOW DOWN AT PORT CITY BERTH 4'; rt.sub = ''; }
      } else {
        st.dwell = 0;
        rt.hint = 'DRIVE TO PORT CITY · ' + Math.round(d) + 'm';
        rt.sub = 'POLICE PURSUIT · BURN THE ARMS LEDGER';
      }
    }
  };

  function createDeakonMissionTrawler(spec, hasCargo) {
    const root = createSmallBoatMesh(spec && spec.color != null ? spec.color : 0x7a4038);
    root.name = 'MissionDeakonTrawler';
    const crate = createCrateMesh();
    crate.name = 'DeakonTrawlerContraband';
    crate.scale.setScalar(0.48);
    crate.position.set(0, 0.78, -0.7);
    crate.visible = !!hasCargo;
    root.add(crate);
    return { root: root, crate: crate };
  }

  // Smuggling submarine rendezvous with Deakon Seafood fishing trawlers.
  Handlers['submarine-smuggle'] = {
    setup(rt, cfg) {
      spawnMissionVehicle(rt, cfg.vehicleKey, cfg.vehiclePose, { keepActive: true });
      enterMissionVehicle(rt, cfg.vehiclePose);
      const st = rt.subSmuggle = {
        phase: cfg.stage === 'offload' ? 'offload' : 'pickup',
        index: 0, dwell: 0, marker: null, boats: [], cargo: 0
      };
      (cfg.boats || []).forEach((b, i) => {
        const built = createDeakonMissionTrawler(b, st.phase === 'pickup');
        const root = built.root;
        root.position.set(b.x, waterY(b.x, b.z) + 0.02, b.z);
        root.rotation.y = b.heading || 0;
        root.traverse((o) => { o.userData = o.userData || {}; o.userData.dynamic = true; });
        M.scene.add(root);
        rt.objects.push(root);
        st.boats.push({
          cfg: b, root: root, crate: built.crate,
          x: b.x, z: b.z, heading: b.heading || 0, phase: i * 1.9
        });
      });
      this.spawnMarker(rt);
      rt.objectiveText = st.phase === 'pickup'
        ? 'Meet the Deakon Seafood trawler offshore and hold position to pick up the tainted product.'
        : 'Meet the Deakon Seafood trawler offshore and hold position to offload the contraband.';
      rt.hint = st.phase === 'pickup'
        ? 'FOLLOW THE YELLOW CONE TO THE DEAKON TRAWLER'
        : 'OFFLOAD CONTRABAND TO THE DEAKON TRAWLER';
      rt.sub = st.phase === 'pickup'
        ? 'SMUGGLING SUBMARINE · DEAKON SEAFOOD PICKUP'
        : 'SMUGGLING SUBMARINE · DEAKON SEAFOOD OFFLOAD';
    },
    spawnMarker(rt) {
      const st = rt.subSmuggle;
      if (!st) return;
      if (st.marker) { M.removeRtMarker(rt, st.marker); st.marker = null; }
      const boat = st.boats[st.index];
      if (!boat) return;
      st.marker = M.createMarker({
        x: boat.x, z: boat.z, y: waterY(boat.x, boat.z),
        coneRadius: 2.8, coneHeight: 5.6, elevation: 4.6,
        ringInner: 2.8, ringOuter: 4.1, beamHeight: 34,
        color: 0xffd500, name: 'SubmarineMeetCone'
      }, rt);
    },
    update(rt, dt, v) {
      const cfg = rt.cfg, st = rt.subSmuggle, rec = rt.vehicle, sub = rec && rec.obj;
      if (!st || !sub || !st.boats.length) return;
      const G = CC.Game;
      const t = (G && G.time) || 0;
      st.boats.forEach((b) => {
        const wy = waterY(b.x, b.z) + 0.02 + Math.sin(t * 1.3 + b.phase) * 0.08;
        b.root.position.set(b.x, wy, b.z);
        b.root.rotation.y = b.heading;
        b.root.rotation.z = Math.sin(t * 1.05 + b.phase) * 0.028;
      });
      if (st.marker) st.marker.update(dt, t);
      const boat = st.boats[st.index];
      if (!boat) return;
      const inSub = G.activeKey === rec.key && v === sub;
      const d = dist2D(sub.pos, boat);
      const p = st.phase === 'pickup';
      rt.nav = { x: boat.x, z: boat.z, label: boat.cfg.label };
      rt.blips = [{ x: boat.x, z: boat.z, color: '#55f5ff', size: 10 }];
      rt.objectiveText = (p
        ? 'Meet the ' + boat.cfg.label + ' offshore and hold position to load the MAQ-25-tainted contraband ('
        : 'Meet the ' + boat.cfg.label + ' offshore and hold position to offload the contraband (') +
        (st.index + 1) + '/' + st.boats.length + ').';
      if (!inSub) {
        st.dwell = 0;
        rt.hint = 'GET ABOARD THE SMUGGLING SUBMARINE';
        rt.sub = '';
        return;
      }
      const depth = Math.abs(sub.subDepth || 0);
      const spd = Math.abs(sub.speed || 0);
      const maxSpd = cfg.maxMeetSpeed || 6.5;
      if (depth > 2.2) {
        st.dwell = 0;
        rt.hint = 'SURFACE TO MEET THE DEAKON SEAFOOD TRAWLER';
        rt.sub = 'SUBMARINE SUBMERGED · SURFACE WITH SHIFT / B';
        return;
      }
      if (d > cfg.meetRadius) {
        st.dwell = 0;
        rt.hint = (p ? 'RENDEZVOUS WITH ' : 'OFFLOAD TO ') + boat.cfg.label + ' · ' + Math.round(d) + 'm';
        rt.sub = p ? 'EMPTY HOLD · AWAITING DEAKON TRAWLER' : 'CONTRABAND ON BOARD · DEAKON TRAWLER AHEAD';
        return;
      }
      if (spd > maxSpd) {
        st.dwell = 0;
        rt.hint = 'SLOW DOWN BESIDE THE DEAKON SEAFOOD TRAWLER';
        rt.sub = 'HOLD POSITION BESIDE THE TRAWLER TO ' + (p ? 'LOAD' : 'OFFLOAD');
        return;
      }
      st.dwell += dt;
      rt.hint = p ? 'HOLD POSITION — LOADING CONTRABAND FROM THE TRAWLER' : 'HOLD POSITION — OFFLOADING CONTRABAND TO THE TRAWLER';
      rt.sub = (p ? 'LOADING FROM ' : 'OFFLOADING TO ') + boat.cfg.label + ' — ' + st.dwell.toFixed(1) + 's';
      if (st.dwell >= 1.3) {
        st.dwell = 0;
        const done = st.index + 1;
        st.cargo += p ? 1 : -1;
        if (boat.crate) boat.crate.visible = p ? false : true;
        missionMsg(p
          ? 'TAINTED PRODUCT LOADED FROM ' + boat.cfg.label
          : 'CONTRABAND OFFLOADED TO ' + boat.cfg.label, 2.8);
        st.index++;
        if (st.index >= st.boats.length) {
          M.complete(cfg.payout, p
            ? st.boats.length + '/' + st.boats.length + ' DEAKON TRAWLER PICKUPS COMPLETE'
            : st.boats.length + '/' + st.boats.length + ' DEAKON TRAWLER OFFLOADS COMPLETE');
          return;
        }
        this.spawnMarker(rt);
        if (G && G.showMessage) G.showMessage('Next Deakon Seafood trawler marked — ' + done + '/' + st.boats.length + ' complete', 2.6);
      }
    }
  };

  M.handlers = Handlers;
  M._debug = {
    contrabandSeenByPolice: contrabandSeenByPolice,
    createFreighterMesh: createFreighterMesh,
    createTugMesh: createTugMesh,
    createSmallBoatMesh: createSmallBoatMesh,
    createCrateMesh: createCrateMesh,
    createParachuteMesh: createParachuteMesh,
    createBuoyMesh: createBuoyMesh,
    createRadioTowerMesh: createRadioTowerMesh,
    createRelayTowerMesh: createRelayTowerMesh,
    createRadarDishMesh: createRadarDishMesh
  };
})();
