/* Coastal Cruise - Northeast Land Expansion dressing.
 *
 * Self-contained builder for the north/east expansion sector (outside the
 * original ASSET_WORLD, excluding the portal island): flattened summit
 * plateau for the "Playback FM" broadcast compound, dirt trails between
 * forest pockets, instanced PSX vegetation/rocks, and 132 wandering
 * animals/stray dogs. All placements honour road/trail clearance and sit
 * on the rendered terrain mesh.
 *
 * Two-phase hook into World.init (see world.js):
 *   prepare() - runs before buildTerrain: picks the summit and wraps the
 *               height functions with the plateau flattening.
 *   build()   - runs before the vegetation flush: trails, forests,
 *               meadows, rocks, compound, wildlife.
 * update() is called from the main tick for wildlife + compound animation.
 */
(function () {
  'use strict';

  const CC = window.CC;
  const C = CC.C;
  const U = CC.util;
  const rng = CC.rng ? CC.rng(90210) : Math.random;

  const NE = (CC.NortheastExpansion = {
    ready: false,
    site: null,
    trails: [],
    entities: [],
    workers: [],
    _prepared: false
  });

  // ---------- helpers ----------

  function groundY(x, z) {
    const a = CC.heightAt(x, z);
    return CC.meshAwareGround ? CC.meshAwareGround(x, z, a) : a;
  }

  function islandVicinity(x, z) {
    const I = CC.PortalIsland && CC.PortalIsland.ISLAND;
    if (!I) return false;
    const xr = I.rx + 170, zr = I.rz + 170;
    const dx = x - I.x, dz = z - I.z;
    // Fast bounding-box reject first; only island-adjacent queries do math.
    if (dx < -xr * 1.08 || dx > xr * 1.08 || dz < -zr * 1.08 || dz > zr * 1.08) return false;
    const nx = dx / xr, nz = dz / zr;
    return nx * nx + nz * nz < 1.15;
  }

  function inExpansion(x, z) {
    return (x > 430 || z < -360) && !islandVicinity(x, z);
  }

  function slopeAt(x, z) {
    const h = CC.heightAt(x, z);
    let m = 0;
    m = Math.max(m, Math.abs(CC.heightAt(x + 3, z) - h));
    m = Math.max(m, Math.abs(CC.heightAt(x - 3, z) - h));
    m = Math.max(m, Math.abs(CC.heightAt(x, z + 3) - h));
    m = Math.max(m, Math.abs(CC.heightAt(x, z - 3) - h));
    return m / 3;
  }

  // Spatial index of dirt-trail segments. All callers compare against small
  // thresholds (<= 6.5 m), so segments are indexed into 24 m cells expanded
  // by 10 m; queries only inspect their own cell instead of every trail.
  let _trailIndex = null, _trailIndexRef = null, _trailIndexLen = -1;
  const TRAIL_CELL = 24, TRAIL_REACH = 10;
  function buildTrailIndex() {
    const trails = NE.trails || [];
    if (_trailIndex && _trailIndexRef === trails && _trailIndexLen === trails.length) return _trailIndex;
    const grid = new Map();
    for (let ti = 0; ti < trails.length; ti++) {
      const pts = trails[ti] && trails[ti].points;
      if (!pts || pts.length < 2) continue;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const dx = b.x - a.x, dz = b.z - a.z;
        const seg = { ax: a.x, az: a.z, dx: dx, dz: dz, l2: dx * dx + dz * dz || 1e-6 };
        const x0 = Math.floor((Math.min(a.x, b.x) - TRAIL_REACH) / TRAIL_CELL);
        const x1 = Math.floor((Math.max(a.x, b.x) + TRAIL_REACH) / TRAIL_CELL);
        const z0 = Math.floor((Math.min(a.z, b.z) - TRAIL_REACH) / TRAIL_CELL);
        const z1 = Math.floor((Math.max(a.z, b.z) + TRAIL_REACH) / TRAIL_CELL);
        for (let cx = x0; cx <= x1; cx++) {
          for (let cz = z0; cz <= z1; cz++) {
            const k = cx + ',' + cz;
            let arr = grid.get(k);
            if (!arr) { arr = []; grid.set(k, arr); }
            arr.push(seg);
          }
        }
      }
    }
    _trailIndexRef = trails; _trailIndexLen = trails.length;
    _trailIndex = grid;
    return grid;
  }
  function trailDist(x, z) {
    const grid = buildTrailIndex();
    if (!grid.size) return Infinity;
    const arr = grid.get(Math.floor(x / TRAIL_CELL) + ',' + Math.floor(z / TRAIL_CELL));
    if (!arr) return Infinity;
    let best = Infinity;
    for (let i = 0; i < arr.length; i++) {
      const seg = arr[i];
      let t = ((x - seg.ax) * seg.dx + (z - seg.az) * seg.dz) / seg.l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = x - (seg.ax + seg.dx * t), qz = z - (seg.az + seg.dz * t);
      const d = Math.sqrt(qx * qx + qz * qz);
      if (d < best) best = d;
    }
    return best;
  }

  // CRITICAL placement rule: nothing spawns on roads (+ shoulder buffer)
  // or on/near generated dirt trails.
  function isClearOfPaths(x, z, radius) {
    const r = radius || 0;
    if (CC.roadClearance && CC.roadClearance(x, z, r) <= 2) return false;
    if (CC.pointInPaved && CC.pointInPaved(x, z, r + 0.5)) return false;
    if (CC.isOilRefineryClearZone && CC.isOilRefineryClearZone(x, z, r + 0.5)) return false;
    if (trailDist(x, z) <= 4.5 + r) return false;
    return true;
  }
  NE.isClearOfPaths = isClearOfPaths;

  // Beach sand (baked-map SAND class or editor beach paint): no trees,
  // rocks, brush or wildflowers are planted here.
  function onSand(x, z) {
    try {
      if (CC.ImageMap && CC.ImageMap.classify && CC.ImageMap.CLS &&
          CC.ImageMap.classify(x, z) === CC.ImageMap.CLS.SAND) return true;
    } catch (err) { /* classify unavailable */ }
    if (CC.editorTerrainTypeAt && CC.editorTerrainTypeAt(x, z) === 2) return true;
    return false;
  }

  // The carved garage road is registered in roadDefs only later (during
  // buildCompound), so placements made earlier must check its sampled
  // centreline directly. Samples are ~6 m apart; +3 covers the gaps.
  function nearGarageRoad(x, z, margin) {
    const rs = NE.garageRoad;
    if (!rs || !rs.length) return false;
    const lim = margin + 3;
    for (let i = 0; i < rs.length; i++) {
      if (Math.abs(x - rs[i].x) > lim || Math.abs(z - rs[i].z) > lim) continue;
      if (Math.hypot(x - rs[i].x, z - rs[i].z) < lim) return true;
    }
    return false;
  }

  function landOK(x, z, minH) {
    if (!inExpansion(x, z)) return false;
    if (CC.coast.isWater(x, z)) return false;
    return CC.heightAt(x, z) > (minH == null ? 2.2 : minH);
  }

  const matCache = {};
  function lam(color) {
    let m = matCache[color];
    if (!m) {
      m = new THREE.MeshLambertMaterial({ color: color, flatShading: true });
      matCache[color] = m;
    }
    return m;
  }

  function beamBetween(parent, a, b, thickness, material) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length() || 1;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(thickness, len, thickness), material);
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function addObstacle(x, z, r, type, y) {
    if (CC.World && CC.World.obstacles) {
      const o = { x: x, z: z, r: r, type: type };
      if (y != null) o.y = y;
      CC.World.obstacles.push(o);
    }
  }

  // ---------- procedural pixel textures ----------

  function pixelTexture(draw, size, repeat) {
    const c = document.createElement('canvas');
    c.width = c.height = size || 64;
    const g = c.getContext('2d');
    draw(g, c.width);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    if (repeat) tex.repeat.set(repeat[0], repeat[1]);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function dirtTexture() {
    return pixelTexture(function (g, n) {
      const r = CC.rng(4711);
      g.fillStyle = '#8a6f4d';
      g.fillRect(0, 0, n, n);
      for (let i = 0; i < 900; i++) {
        const v = 90 + Math.floor(r() * 90);
        g.fillStyle = 'rgb(' + v + ',' + Math.floor(v * 0.78) + ',' + Math.floor(v * 0.5) + ')';
        g.fillRect(Math.floor(r() * n), Math.floor(r() * n), r() < 0.2 ? 3 : 1, r() < 0.2 ? 3 : 1);
      }
      for (let i = 0; i < 40; i++) {
        g.fillStyle = 'rgba(60,44,28,0.5)';
        g.fillRect(Math.floor(r() * n), Math.floor(r() * n), 2, 6 + Math.floor(r() * 8));
      }
    }, 64, [1, 1]);
  }

  function chainLinkTexture() {
    return pixelTexture(function (g, n) {
      g.clearRect(0, 0, n, n);
      g.strokeStyle = 'rgba(190,198,204,0.95)';
      g.lineWidth = 2;
      const step = 16;
      for (let i = -n; i < n * 2; i += step) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i + n, n); g.stroke();
        g.beginPath(); g.moveTo(i + n, 0); g.lineTo(i, n); g.stroke();
      }
    }, 64, [10, 1]);
  }

  function neonSignTexture() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#101216';
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = '#274b5c';
    g.lineWidth = 4;
    g.strokeRect(6, 6, 500, 116);
    g.font = 'bold 62px monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = '#ff2e88';
    g.shadowBlur = 18;
    g.fillStyle = '#ff77b3';
    g.fillText('PLAYBACK FM', 256, 66);
    g.shadowBlur = 6;
    g.fillStyle = '#ffd7ea';
    g.fillText('PLAYBACK FM', 256, 66);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function harborSignTexture() {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 160;
    const g = c.getContext('2d');
    g.fillStyle = '#0d1116';
    g.fillRect(0, 0, 1024, 160);
    g.strokeStyle = '#2ec5e8';
    g.lineWidth = 5;
    g.shadowColor = '#2ec5e8';
    g.shadowBlur = 14;
    g.strokeRect(10, 10, 1004, 140);
    g.font = 'bold 72px monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = '#ff2e88';
    g.shadowBlur = 22;
    g.fillStyle = '#ff77b3';
    g.fillText('HARBOR MEDIA GROUP', 512, 84);
    g.shadowBlur = 7;
    g.fillStyle = '#ffe3f0';
    g.fillText('HARBOR MEDIA GROUP', 512, 84);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function parkingLotTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d');
    const r = CC.rng(9025);
    g.fillStyle = '#3f4448';
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) {
      const v = 52 + Math.floor(r() * 34);
      g.fillStyle = 'rgb(' + v + ',' + (v + 3) + ',' + (v + 6) + ')';
      g.fillRect(Math.floor(r() * 512), Math.floor(r() * 512), 2, 2);
    }
    // Stall rows along the two long edges (top/bottom of texture).
    g.strokeStyle = 'rgba(235,235,225,0.85)';
    g.lineWidth = 3;
    for (let x = 16; x < 512; x += 42) {
      g.beginPath(); g.moveTo(x, 6); g.lineTo(x, 92); g.stroke();
      g.beginPath(); g.moveTo(x, 506); g.lineTo(x, 420); g.stroke();
    }
    g.beginPath(); g.moveTo(8, 96); g.lineTo(504, 96); g.stroke();
    g.beginPath(); g.moveTo(8, 416); g.lineTo(504, 416); g.stroke();
    // Centre driving lane dashes.
    g.strokeStyle = 'rgba(240,200,80,0.8)';
    g.lineWidth = 4;
    g.setLineDash([26, 20]);
    g.beginPath(); g.moveTo(10, 256); g.lineTo(502, 256); g.stroke();
    g.setLineDash([]);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // ---------- phase 1: summit + plateau (before terrain build) ----------

  function findSummit() {
    let best = null;
    for (let x = -420; x <= 1420; x += 25) {
      for (let z = -2350; z <= 370; z += 25) {
        if (!inExpansion(x, z)) continue;
        const h = CC.heightAt(x, z);
        if (h < 4) continue;
        if (best && h <= best.y) continue;
        if (CC.coast.isWater(x, z)) continue;
        if (CC.roadClearance && CC.roadClearance(x, z, 0) < 22) continue;
        const g0 = CC.groundHeightAt(x, z);
        if (CC.bridgeLiftAt) {
          if (CC.bridgeLiftAt(x, z, g0) > 0.5) continue;
          let liftBad = false;
          const ring = [[20, 0], [-20, 0], [0, 20], [0, -20]];
          for (let ri = 0; ri < ring.length && !liftBad; ri++) {
            const gx = x + ring[ri][0], gz = z + ring[ri][1];
            if (CC.bridgeLiftAt(gx, gz, CC.groundHeightAt(gx, gz)) > 0.5) liftBad = true;
          }
          if (liftBad) continue;
        }
        best = { x: x, z: z, y: g0 };
      }
    }
    return best;
  }

  NE.prepare = function () {
    if (NE._prepared) return;
    NE._prepared = true;
    try {
      const site = findSummit();
      if (!site) return;
      NE.site = site;
      const FLAT_R = 21, BLEND_R = 32;
      const baseGround = CC.groundHeightAt;
      const baseHeight = CC.heightAt;
      let platY = baseGround(site.x, site.z);
      // Lower the hilltop by 8 meters to make room for access roads
      platY = platY - 8;
      site.y = platY;
      const flatten = function (x, z, h) {
        const d = Math.hypot(x - site.x, z - site.z);
        if (d >= BLEND_R) return h;
        let w = 1;
        if (d > FLAT_R) {
          const t = 1 - (d - FLAT_R) / (BLEND_R - FLAT_R);
          w = t * t * (3 - 2 * t);
        }
        return h + (platY - h) * w;
      };
      // Parking terrace carved into the hill on the south (gate) side: a
      // level pad at the surrounding ground-plane height for the three
      // level garage. The gate side is forced south in buildTrailsAndForests
      // so this rectangle always meets the trail end at the compound gate.
      const terrY = U.clamp(baseGround(site.x, site.z + 66), 2, platY - 30);
      const terr = { x: site.x, z: site.z + 49, y: terrY, hw: 32, hd: 17 };
      NE.parkingTerrace = terr;
      const lotFlatten = function (x, z, h) {
        const qx = Math.abs(x - terr.x) - terr.hw;
        const qz = Math.abs(z - terr.z) - terr.hd;
        const dEdge = Math.max(qx, qz);
        if (dEdge >= 8) return h;
        if (dEdge <= 0) return terrY;
        const t = 1 - dEdge / 8;
        const w = t * t * (3 - 2 * t);
        return h + (terrY - h) * w;
      };
      // Paved road carved from the old harbor crossing point (188,-648):
      // it bears left (south) off the shore, loops around the hill's south
      // shoulder clear of the garage and office building, then continues
      // west and north along the beach/inlet shore, around a gentle curve
      // at (-198,-353), and south to join the existing town road at
      // (-173,-256). Sample the hill along a smooth curve, then
      // grade-limit the profile so the incline stays gentle and follows
      // the hill's contour instead of cutting a straight ramp. A short
      // spur (built with the road ribbon) connects the garage south face.
      const roadCtrl = [
        { x: 188, z: -648 }, { x: 172, z: -640 }, { x: 158, z: -628 },
        { x: 148, z: -612 }, { x: 135, z: -598 }, { x: 120, z: -590 },
        { x: 60, z: -596 }, { x: 0, z: -604 }, { x: -80, z: -614 },
        { x: -160, z: -622 }, { x: -215, z: -605 }
      ];
      try {
        for (let wz = -560; wz >= -370; wz -= 45) {
          const wx = (CC.coast && CC.coast.westLine) ? CC.coast.westLine(wz) + 38 : -240;
          roadCtrl.push({ x: Math.round(wx), z: wz });
        }
      } catch (err2) { /* shore offset is best-effort */ }
      roadCtrl.push(
        { x: -198, z: -353 }, { x: -190, z: -310 }, { x: -182, z: -278 }, { x: -173, z: -256 }
      );
      NE.garageRoadCtrl = roadCtrl;
      let roadSamples = [];
      try {
        const curvePts = roadCtrl.map(function (p) { return new THREE.Vector3(p.x, 0, p.z); });
        const roadCurve = new THREE.CatmullRomCurve3(curvePts);
        const rLen = roadCurve.getLength();
        const rN = Math.max(6, Math.round(rLen / 6));
        const spaced = roadCurve.getSpacedPoints(rN);
        roadSamples = spaced.map(function (p) { return { x: p.x, z: p.z, y: baseGround(p.x, p.z) }; });
        if (roadSamples.length > 1) {
          const roadEndY = baseGround(roadCtrl[roadCtrl.length - 1].x, roadCtrl[roadCtrl.length - 1].z);
          roadSamples[0].y = roadSamples[0].y + 0.6;   // shore end held just above the waterline
          roadSamples[roadSamples.length - 1].y = roadEndY; // existing-road level at (-173,-256)
          // Smooth, then clamp the grade (max ~12%) until converged over
          // the whole route (long hill swings need many propagation passes).
          for (let pass = 0; pass < 3; pass++) {
            for (let i = 1; i < roadSamples.length - 1; i++) {
              roadSamples[i].y = (roadSamples[i - 1].y + roadSamples[i].y * 2 + roadSamples[i + 1].y) / 4;
            }
          }
          // Endpoints stay fixed throughout (passes never write them), so
          // convergence here means every segment truly satisfies the grade.
          for (let iter = 0; iter < 500; iter++) {
            let viol = 0;
            for (let i = 1; i < roadSamples.length - 1; i++) {
              const dSeg = Math.hypot(roadSamples[i].x - roadSamples[i - 1].x, roadSamples[i].z - roadSamples[i - 1].z);
              const maxStep = Math.max(0.5, dSeg * 0.12);
              const dy = roadSamples[i].y - roadSamples[i - 1].y;
              if (dy > maxStep) { roadSamples[i].y = roadSamples[i - 1].y + maxStep; viol = Math.max(viol, dy - maxStep); }
              else if (dy < -maxStep) { roadSamples[i].y = roadSamples[i - 1].y - maxStep; viol = Math.max(viol, -maxStep - dy); }
            }
            for (let i = roadSamples.length - 2; i >= 1; i--) {
              const dSeg2 = Math.hypot(roadSamples[i + 1].x - roadSamples[i].x, roadSamples[i + 1].z - roadSamples[i].z);
              const maxStep2 = Math.max(0.5, dSeg2 * 0.12);
              const dy2 = roadSamples[i + 1].y - roadSamples[i].y;
              if (dy2 > maxStep2) { roadSamples[i].y = roadSamples[i + 1].y - maxStep2; viol = Math.max(viol, dy2 - maxStep2); }
              else if (dy2 < -maxStep2) { roadSamples[i].y = roadSamples[i + 1].y + maxStep2; viol = Math.max(viol, -maxStep2 - dy2); }
            }
            // Last segment (into the fixed end) checked explicitly.
            const dLast = Math.hypot(roadSamples[roadSamples.length - 1].x - roadSamples[roadSamples.length - 2].x,
              roadSamples[roadSamples.length - 1].z - roadSamples[roadSamples.length - 2].z);
            const dyLast = Math.abs(roadSamples[roadSamples.length - 1].y - roadSamples[roadSamples.length - 2].y);
            viol = Math.max(viol, dyLast - Math.max(0.5, dLast * 0.12));
            if (viol < 1e-9) break;
          }
        }
      } catch (err) { roadSamples = []; }
      NE.garageRoad = roadSamples;
      const roadGridCell = 12, roadGrid = new Map();
      for (let i = 0; i < roadSamples.length; i++) {
        const sm = roadSamples[i];
        const k = Math.floor(sm.x / roadGridCell) + ',' + Math.floor(sm.z / roadGridCell);
        let arr = roadGrid.get(k);
        if (!arr) { arr = []; roadGrid.set(k, arr); }
        arr.push(sm);
      }
      const roadFlatten = function (x, z, h) {
        if (!roadSamples.length) return h;
        if (x < -265 || x > 202 || z < -672 || z > -238) return h;
        const cx = Math.floor(x / roadGridCell), cz = Math.floor(z / roadGridCell);
        let best = null, bestD2 = Infinity;
        for (let gx = cx - 1; gx <= cx + 1; gx++) {
          for (let gz = cz - 1; gz <= cz + 1; gz++) {
            const arr = roadGrid.get(gx + ',' + gz);
            if (!arr) continue;
            for (let k = 0; k < arr.length; k++) {
              const sm = arr[k];
              const dx = x - sm.x, dz = z - sm.z, d2 = dx * dx + dz * dz;
              if (d2 < bestD2) { bestD2 = d2; best = sm; }
            }
          }
        }
        if (!best) return h;
        const bestD = Math.sqrt(bestD2);
        if (bestD >= 12) return h;
        if (bestD <= 6) return best.y;
        const t = 1 - (bestD - 6) / 6;
        const w = t * t * (3 - 2 * t);
        return h + (best.y - h) * w;
      };
      let applyAll = function (x, z, h) { return roadFlatten(x, z, lotFlatten(x, z, flatten(x, z, h))); };
      // User-drawn coastal causeways (map-editor roads): detect long
      // over-water / Coastal-named roads in the patch roadDefs and grade
      // their raised profiles into the height wrappers before terrain
      // build, so the mesh, physics heights and deck all agree.
      if (CC.detectCausewayRoads && CC.causewayProfileSamples) {
        try {
          const isWater2 = function (x, z) {
            return CC.coast.isWater(x, z) ||
              (CC.RetroWater && CC.RetroWater.gridSeaAt && CC.RetroWater.gridSeaAt(x, z));
          };
          const cands = CC.detectCausewayRoads(CC.roadDefs || [], isWater2);
          NE.userCauseways = cands.map(function (def) {
            return { def: def, samples: CC.causewayProfileSamples(def.points, baseGround), built: null };
          }).filter(function (c2) { return c2.samples && c2.samples.length > 1; });
          if (NE.userCauseways.length) {
            const allSm = [];
            let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9;
            NE.userCauseways.forEach(function (c3) {
              c3.samples.forEach(function (sp) {
                allSm.push(sp);
                mnx = Math.min(mnx, sp.x); mxx = Math.max(mxx, sp.x);
                mnz = Math.min(mnz, sp.z); mxz = Math.max(mxz, sp.z);
              });
            });
            const prevApplyAll2 = applyAll;
            const cwGridCell = 12, cwGrid = new Map();
            for (let i = 0; i < allSm.length; i++) {
              const sp = allSm[i];
              const k = Math.floor(sp.x / cwGridCell) + ',' + Math.floor(sp.z / cwGridCell);
              let arr = cwGrid.get(k);
              if (!arr) { arr = []; cwGrid.set(k, arr); }
              arr.push(sp);
            }
            const causewayFlatten = function (x, z, h) {
              if (x < mnx - 16 || x > mxx + 16 || z < mnz - 16 || z > mxz + 16) return h;
              const cx = Math.floor(x / cwGridCell), cz = Math.floor(z / cwGridCell);
              let best = null, bestD2 = Infinity;
              for (let gx = cx - 1; gx <= cx + 1; gx++) {
                for (let gz = cz - 1; gz <= cz + 1; gz++) {
                  const arr = cwGrid.get(gx + ',' + gz);
                  if (!arr) continue;
                  for (let k = 0; k < arr.length; k++) {
                    const sm = arr[k];
                    const dx = x - sm.x, dz = z - sm.z, d2 = dx * dx + dz * dz;
                    if (d2 < bestD2) { bestD2 = d2; best = sm; }
                  }
                }
              }
              if (!best) return h;
              const bestD = Math.sqrt(bestD2);
              if (bestD >= 12) return h;
              if (bestD <= 6) return best.y;
              const t = 1 - (bestD - 6) / 6;
              const w = t * t * (3 - 2 * t);
              return h + (best.y - h) * w;
            };
            applyAll = function (x, z, h) { return causewayFlatten(x, z, prevApplyAll2(x, z, h)); };
          }
        } catch (err2) { /* user causeways are best-effort */ }
      }
      CC.groundHeightAt = function (x, z) { return applyAll(x, z, baseGround(x, z)); };
      CC.heightAt = function (x, z) {
        // Plateau-flatten the ground part and re-add bridge lift computed
        // against the unflattened ground (delta-preservation through the
        // wrapper chain proved unreliable with the layers below). Island
        // heights (airstrip deck etc.) keep their original wrapper.
        if (CC.PortalIsland && CC.PortalIsland.onIsland && CC.PortalIsland.onIsland(x, z)) {
          return baseHeight(x, z);
        }
        const g0 = baseGround(x, z);
        const lift = CC.bridgeLiftAt ? CC.bridgeLiftAt(x, z, g0) : 0;
        return applyAll(x, z, g0) + lift;
      };
      // Open harbor/sea wherever the editor did not draw land: runs after
      // the wrappers above so the carve has the final word on heights.
      installDeepWaterCarve();
    } catch (err) { /* plateau is best-effort */ }
  };

  /* ---------- deep water for undrawn expansion areas ----------
     Everywhere in the north/east extension that the map editor did not
     draw land (no land/grass/beach terrain polygon, no painted hill) is
     open harbor, not a drivable grid pan: the ground is carved down to a
     real seabed so the water sheet, marine traffic and vehicle swimming
     all read it as deep water. Roads without their own bridge lift keep a
     strip of graded bed around them so their ribbons stay above the
     waterline; span-lifted bridge roads carve right through. */
  let carveWaterAt = null;

  function installDeepWaterCarve() {
    if (carveWaterAt) return;
    const A = C.ASSET_WORLD;
    const areas = CC.terrainAreas || [];
    if (!A || !areas.length) return;

    // Raster mask over the drawn-land bounding box: nonzero = keep dry.
    let mnx = Infinity, mxx = -Infinity, mnz = Infinity, mxz = -Infinity;
    areas.forEach(function (a) {
      (a.points || []).forEach(function (p) {
        if (!p) return;
        if (p[0] < mnx) mnx = p[0];
        if (p[0] > mxx) mxx = p[0];
        if (p[1] < mnz) mnz = p[1];
        if (p[1] > mxz) mxz = p[1];
      });
    });
    if (!isFinite(mnx)) return;
    mnx -= 6; mxx += 6; mnz -= 6; mxz += 6;
    const cell = 2;
    const nx = Math.max(1, Math.ceil((mxx - mnx) / cell));
    const nz = Math.max(1, Math.ceil((mxz - mnz) / cell));
    const dry = new Uint8Array(nx * nz);

    // Scanline-fill every land/grass/beach polygon into the mask.
    areas.forEach(function (a) {
      const t = a.type || 'land';
      if (t !== 'land' && t !== 'grass' && t !== 'beach' && t !== 'sand') return;
      const pts = a.points || [];
      if (pts.length < 3) return;
      let pz0 = Infinity, pz1 = -Infinity;
      pts.forEach(function (p) { if (p[1] < pz0) pz0 = p[1]; if (p[1] > pz1) pz1 = p[1]; });
      const iz0 = Math.max(0, Math.floor((pz0 - mnz) / cell));
      const iz1 = Math.min(nz - 1, Math.ceil((pz1 - mnz) / cell));
      for (let iz = iz0; iz <= iz1; iz++) {
        const zc = mnz + (iz + 0.5) * cell;
        const xs = [];
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const zi = pts[i][1], zj = pts[j][1];
          if ((zi > zc) !== (zj > zc)) {
            const t2 = (zc - zi) / (zj - zi);
            xs.push(pts[i][0] + t2 * (pts[j][0] - pts[i][0]));
          }
        }
        if (xs.length < 2) continue;
        xs.sort(function (p, q) { return p - q; });
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const ix0 = Math.max(0, Math.floor((xs[k] - mnx) / cell));
          const ix1 = Math.min(nx - 1, Math.ceil((xs[k + 1] - mnx) / cell));
          for (let ix = ix0; ix <= ix1; ix++) dry[iz * nx + ix] = 1;
        }
      }
    });

    // Painted elevation hills rasterize as land in the editor terrain grid.
    if (CC.editorTerrainTypeAt) {
      for (let iz = 0; iz < nz; iz++) {
        const zc = mnz + (iz + 0.5) * cell;
        for (let ix = 0; ix < nx; ix++) {
          if (dry[iz * nx + ix]) continue;
          if (CC.editorTerrainTypeAt(mnx + (ix + 0.5) * cell, zc) === 1) dry[iz * nx + ix] = 1;
        }
      }
    }

    // Roads that rely on their graded terrain bed (everything except the
    // span-lifted harbor bridge) keep a dry strip so their ribbons and
    // embankments stay above the waterline.
    const lifted = {};
    (CC.bridgeSegments || []).forEach(function (s) { lifted[s.roadIndex] = 1; });
    (CC.roadSegments || []).forEach(function (seg) {
      if (lifted[seg.roadIndex]) return;
      const r = seg.width * 0.5 + 12;
      const len = Math.hypot(seg.bx - seg.ax, seg.bz - seg.az) || 1;
      const steps = Math.max(1, Math.ceil(len / 2));
      for (let k = 0; k <= steps; k++) {
        const px = seg.ax + (seg.bx - seg.ax) * k / steps;
        const pz = seg.az + (seg.bz - seg.az) * k / steps;
        const ix0 = Math.max(0, Math.floor((px - r - mnx) / cell));
        const ix1 = Math.min(nx - 1, Math.ceil((px + r - mnx) / cell));
        const iz0 = Math.max(0, Math.floor((pz - r - mnz) / cell));
        const iz1 = Math.min(nz - 1, Math.ceil((pz + r - mnz) / cell));
        for (let iz = iz0; iz <= iz1; iz++) {
          const zc = mnz + (iz + 0.5) * cell;
          const dz2 = (zc - pz) * (zc - pz);
          for (let ix = ix0; ix <= ix1; ix++) {
            if (dry[iz * nx + ix]) continue;
            const xc = mnx + (ix + 0.5) * cell;
            if ((xc - px) * (xc - px) + dz2 <= r * r) dry[iz * nx + ix] = 2;
          }
        }
      }
    });

    // Seabed: 3.7 - 5.4 m down, well below any hull (container ships draw
    // ~2 m), with gentle undulation so the harbor floor is not a flat pan.
    const seabed = function (x, z) {
      return -4.6 + 0.55 * Math.sin(x * 0.021) * Math.cos(z * 0.017) +
        0.3 * Math.sin((x + z) * 0.011);
    };

    let roadCutAt = null;
    // ---- level road grades for expanded-section roads ----
    // Every expansion road (except the span-lifted harbor bridge and the
    // raised causeways, which carry their own decks) gets a smooth,
    // grade-limited centreline profile; the terrain is carved to it well
    // across the carriageway, so roads stay level across and cut cleanly
    // through hills instead of tilting on the hillside.
    const liftedIdx = {};
    (CC.bridgeSegments || []).forEach(function (s) { liftedIdx[s.roadIndex] = 1; });
    const causewayDefs = (NE.userCauseways || []).map(function (c) { return c.def; });
    const gradeRoads = [];
    (CC.roadDefs || []).forEach(function (road, ri) {
      if (liftedIdx[ri] || causewayDefs.indexOf(road) >= 0) return;
      if (!road.points || road.points.length < 2 || !road._length) return;
      const smp = {};
      const step = 2;
      const nSt = Math.max(2, Math.floor(road._length / step) + 1);
      const gs = new Float32Array(nSt);
      const st = [];
      let inExp = false;
      for (let i = 0; i < nSt; i++) {
        const s = Math.min(road._length, i * step);
        const p = CC.sampleRoad(road, s, smp);
        if (p.z < -360 || p.x > 430) inExp = true;
        gs[i] = CC.groundHeightAt(p.x, p.z);
        st.push({ x: p.x, z: p.z, g: 0, s: s });
      }
      if (!inExp) return;
      // The portal airbase island handles its own flat heightfield.
      if (islandVicinity(st[0].x, st[0].z)) return;
      // Smooth, then grade-limit (~9%): hills are carved down to a smooth
      // ramp instead of the road climbing over them.
      for (let pass = 0; pass < 3; pass++) {
        const src = gs.slice();
        for (let i = 1; i < nSt - 1; i++) {
          let sum = 0, cnt = 0;
          for (let k = -3; k <= 3; k++) {
            const j = Math.max(0, Math.min(nSt - 1, i + k));
            sum += src[j]; cnt++;
          }
          gs[i] = sum / cnt;
        }
      }
      const maxStep = step * 0.09;
      const jn = new Uint8Array(nSt);
      // Pin both endpoints: the grade limiter must shape the approaches to
      // meet the fixed junction/dead-end levels, not drag the ends uphill.
      jn[0] = 1;
      jn[nSt - 1] = 1;
      const limit = function () {
        for (let pass = 0; pass < 8; pass++) {
          for (let i = 1; i < nSt; i++) {
            if (jn[i]) continue;
            const d = gs[i] - gs[i - 1];
            if (d > maxStep) gs[i] = gs[i - 1] + maxStep;
            else if (d < -maxStep) gs[i] = gs[i - 1] - maxStep;
          }
          for (let i = nSt - 2; i >= 0; i--) {
            if (jn[i]) continue;
            const d = gs[i + 1] - gs[i];
            if (d > maxStep) gs[i] = gs[i + 1] - maxStep;
            else if (d < -maxStep) gs[i] = gs[i + 1] + maxStep;
          }
        }
      };
      limit();
      gradeRoads.push({ road: road, gs: gs, st: st, nSt: nSt, limit: limit, jn: jn,
        halfW: (road.width || 10) * 0.5 + 8 });
    });
    // Junction grade sharing: where roads meet, harmonize their profiles so
    // the surfaces line up at the crossroads, then re-limit the approaches.
    // Junction stations are grouped into connected clusters (union-find) and
    // each cluster receives one shared mean grade; iterating averages per
    // station oscillates and leaves multi-road junctions 1-2 m out of step.
    if (gradeRoads.length) {
      const BCELL = 16;
      const JUNCTION_R = 12;
      const buckets = new Map();
      const keyOf = function (x, z) { return Math.floor(x / BCELL) + ',' + Math.floor(z / BCELL); };
      let stationOffset = 0;
      gradeRoads.forEach(function (gr, gi) {
        gr.gi = gi;
        gr.off = stationOffset;
        stationOffset += gr.nSt;
        gr.st.forEach(function (s2m, i) {
          const k = keyOf(s2m.x, s2m.z);
          let arr = buckets.get(k);
          if (!arr) { arr = []; buckets.set(k, arr); }
          arr.push({ gr: gr, i: i, sm: s2m });
        });
      });
      const parent = new Int32Array(stationOffset);
      for (let i = 0; i < stationOffset; i++) parent[i] = i;
      const findRoot = function (a) {
        while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; }
        return a;
      };
      const unite = function (a, b) {
        const ra = findRoot(a), rb = findRoot(b);
        if (ra !== rb) parent[rb] = ra;
      };
      // Mark stations at junctions (another road's station within 12 m) and
      // union every qualifying pair into the same junction cluster.
      gradeRoads.forEach(function (gr) {
        gr.st.forEach(function (sm, i) {
          const cx = Math.floor(sm.x / BCELL), cz = Math.floor(sm.z / BCELL);
          for (let gx = cx - 1; gx <= cx + 1; gx++) {
            for (let gz = cz - 1; gz <= cz + 1; gz++) {
              const arr = buckets.get(gx + ',' + gz);
              if (!arr) continue;
              for (const o of arr) {
                if (o.sm === sm) continue;
                if (o.gr === gr && Math.abs(o.sm.s - sm.s) < 40) continue;
                if (Math.hypot(sm.x - o.sm.x, sm.z - o.sm.z) >= JUNCTION_R) continue;
                gr.jn[i] = 1;
                o.gr.jn[o.i] = 1;
                unite(gr.off + i, o.gr.off + o.i);
              }
            }
          }
        });
      });
      // Assign every junction cluster one shared grade, then re-limit the
      // approaches around the pinned clusters (two passes converge cleanly).
      for (let round = 0; round < 2; round++) {
        const sums = new Map();
        gradeRoads.forEach(function (gr) {
          for (let i = 0; i < gr.nSt; i++) {
            if (!gr.jn[i]) continue;
            const root = findRoot(gr.off + i);
            const e = sums.get(root);
            if (e) { e.sum += gr.gs[i]; e.n++; }
            else sums.set(root, { sum: gr.gs[i], n: 1 });
          }
        });
        gradeRoads.forEach(function (gr) {
          for (let i = 0; i < gr.nSt; i++) {
            if (!gr.jn[i]) continue;
            const e = sums.get(findRoot(gr.off + i));
            if (e) gr.gs[i] = e.sum / e.n;
          }
        });
        gradeRoads.forEach(function (gr) { gr.limit(); });
      }
      // Smooth pinned junction runs so adjacent pinned stations agree.
      gradeRoads.forEach(function (gr) {
        for (let pass = 0; pass < 2; pass++) {
          const src = gr.gs.slice();
          for (let i = 1; i < gr.nSt - 1; i++) {
            if (gr.jn[i] && gr.jn[i - 1] && gr.jn[i + 1]) gr.gs[i] = (src[i - 1] + src[i] * 2 + src[i + 1]) / 4;
          }
        }
      });
    }
    // Station buckets for the query: terrain within each road corridor takes
    // the grade of the nearest expansion road station (level across, blends
    // out over 6 m beyond the flat zone).
    {
      const SB = 16;
      const sb = new Map();
      let sbMinX = Infinity, sbMaxX = -Infinity, sbMinZ = Infinity, sbMaxZ = -Infinity;
      let sbMaxReach = 0;
      gradeRoads.forEach(function (gr) {
        gr.st.forEach(function (s2m, i) {
          const st = { x: s2m.x, z: s2m.z, g: gr.gs[i], rf: gr.halfW };
          if (st.x < sbMinX) sbMinX = st.x; if (st.x > sbMaxX) sbMaxX = st.x;
          if (st.z < sbMinZ) sbMinZ = st.z; if (st.z > sbMaxZ) sbMaxZ = st.z;
          if (st.rf > sbMaxReach) sbMaxReach = st.rf;
          const k = (Math.floor(st.x / SB) + 4096) * 8192 + (Math.floor(st.z / SB) + 4096);
          let arr = sb.get(k);
          if (!arr) { arr = []; sb.set(k, arr); }
          arr.push(st);
        });
      });
      const sbReach = sbMaxReach + 6 + SB;
      // Regular town roads inside the expansion bounds already have their
      // own smooth grades from MapEditsRuntime. Keep the expansion-road cut
      // from spilling its (often elevated) ramp grade sideways onto those
      // streets, especially where PLAYBACK FM GARAGE ROAD joins North Cross
      // beside the amusement park.
      const townRoadGrid = new Map();
      const townCell = 16;
      const gradedSet = new Set(gradeRoads.map(function (gr) { return gr.road; }));
      (CC.roadDefs || []).forEach(function (road) {
        if (!road || gradedSet.has(road)) return;
        const pts = road.points;
        if (!pts || pts.length < 2) return;
        const half = (road.width || 10) * 0.5 + 8.6;
        const count = road.closed ? pts.length : pts.length - 1;
        for (let i = 0; i < count; i++) {
          const a = pts[i], b = pts[(i + 1) % pts.length];
          const seg = { ax: a[0], az: a[1], bx: b[0], bz: b[1], half: half };
          const x0 = Math.floor((Math.min(a[0], b[0]) - half) / townCell);
          const x1 = Math.floor((Math.max(a[0], b[0]) + half) / townCell);
          const z0 = Math.floor((Math.min(a[1], b[1]) - half) / townCell);
          const z1 = Math.floor((Math.max(a[1], b[1]) + half) / townCell);
          for (let gx = x0; gx <= x1; gx++) {
            for (let gz = z0; gz <= z1; gz++) {
              const tk = (gx + 4096) * 8192 + (gz + 4096);
              let arr = townRoadGrid.get(tk);
              if (!arr) { arr = []; townRoadGrid.set(tk, arr); }
              arr.push(seg);
            }
          }
        }
      });
      const overTownRoad = function (x, z) {
        const arr = townRoadGrid.get((Math.floor(x / townCell) + 4096) * 8192 + (Math.floor(z / townCell) + 4096));
        if (!arr) return false;
        for (let i = 0; i < arr.length; i++) {
          const seg = arr[i];
          const vx = seg.bx - seg.ax, vz = seg.bz - seg.az;
          const l2 = vx * vx + vz * vz || 1e-6;
          let t = ((x - seg.ax) * vx + (z - seg.az) * vz) / l2;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const dx = x - (seg.ax + vx * t), dz = z - (seg.az + vz * t);
          if (dx * dx + dz * dz <= seg.half * seg.half) return true;
        }
        return false;
      };
      roadCutAt = function (x, z) {
        // The station grid only affects a narrow corridor around the
        // expansion roads; reject far queries (most of the main map) before
        // touching the grids.
        if (!isFinite(sbMinX) || x < sbMinX - sbReach || x > sbMaxX + sbReach ||
            z < sbMinZ - sbReach || z > sbMaxZ + sbReach) return null;
        if (overTownRoad(x, z)) return null;
        const cx = Math.floor(x / SB), cz = Math.floor(z / SB);
        let best = null, bestD2 = Infinity;
        for (let gx = cx - 1; gx <= cx + 1; gx++) {
          for (let gz = cz - 1; gz <= cz + 1; gz++) {
            const arr = sb.get((gx + 4096) * 8192 + (gz + 4096));
            if (!arr) continue;
            for (let k = 0; k < arr.length; k++) {
              const st = arr[k];
              const dx = x - st.x, dz = z - st.z, d2 = dx * dx + dz * dz;
              if (d2 < bestD2) { bestD2 = d2; best = st; }
            }
          }
        }
        if (!best) return null;
        const bestD = Math.sqrt(bestD2);
        const Rblend = best.rf + 6;
        if (bestD >= Rblend) return null;
        let w = 1;
        if (bestD > best.rf) w = 1 - (bestD - best.rf) / 6;
        w = w * w * (3 - 2 * w);
        return { grade: best.g, w: w };
      };
      NE._roadGradeAt = roadCutAt;
      NE._roadGradeStations = gradeRoads.map(function (gr) {
        return { name: gr.road.name, pts: gr.st.map(function (s2m, i) {
          return [+s2m.x.toFixed(1), +s2m.z.toFixed(1), +gr.gs[i].toFixed(2), Math.round(s2m.s)];
        }) };
      });
    }
    carveWaterAt = function (x, z) {
      if (!inExpansion(x, z)) return null;
      if (x < mnx || x > mxx || z < mnz || z > mxz) return seabed(x, z);
      const ix = Math.floor((x - mnx) / cell);
      const iz = Math.floor((z - mnz) / cell);
      if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) return seabed(x, z);
      if (dry[iz * nx + ix]) return null;
      return seabed(x, z);
    };

    const prevGround = CC.groundHeightAt;
    const prevHeight = CC.heightAt;
    CC.groundHeightAt = function (x, z) {
      const w = carveWaterAt(x, z);
      if (w != null) return w;
      let g = prevGround(x, z);
      const rg = roadCutAt ? roadCutAt(x, z) : null;
      if (rg) g = g + (rg.grade - g) * rg.w;
      // DUNE_FIELD.at() returns 0 where there is no dune; only override the
      // terrain when a real dune mound is stamped (> 2 cm), otherwise it
      // would lift the -2.5 m seabed / river bed back up to 0 and make the
      // old baked water canvas poke through the PSX water surface.
      const dy = DUNE_FIELD.at(x, z);
      return (dy > 0.02 && dy > g) ? dy : g;
    };
    CC.heightAt = function (x, z) {
      const w = carveWaterAt(x, z);
      if (w != null) {
        // Deep water: the bridge lift still applies on top so the harbor
        // bridge deck and its ramps ride above the channel.
        return w + (CC.bridgeLiftAt ? CC.bridgeLiftAt(x, z, w) : 0);
      }
      let h = prevHeight(x, z);
      const rg = roadCutAt ? roadCutAt(x, z) : null;
      if (rg) h = h + (rg.grade - h) * rg.w;
      const dy = DUNE_FIELD.at(x, z);
      return (dy > 0.02 && dy > h) ? dy : h;
    };
    // Grounding on dunes: the mound is the walkable surface, not the flat
    // terrain mesh underneath it.
    if (CC.meshAwareGround && !CC.meshAwareGround._duneAware) {
      const prevMAG = CC.meshAwareGround;
      CC.meshAwareGround = function (x, z, analyticY) {
        const dy = DUNE_FIELD.at(x, z);
        if (dy > 0.02) return dy;
        return prevMAG(x, z, analyticY);
      };
      CC.meshAwareGround._duneAware = true;
    }
    // Gameplay predicates follow the carve: cars swim, pedestrians and
    // wildlife stay ashore, boats read the harbor as navigable deep water.
    if (CC.coast && typeof CC.coast.isWater === 'function' && !CC.coast._neCarvePatched) {
      const baseWater = CC.coast.isWater.bind(CC.coast);
      CC.coast.isWater = function (x, z) {
        if (carveWaterAt(x, z) != null) return true;
        return baseWater(x, z);
      };
      if (typeof CC.coast.distanceToWater === 'function') {
        const baseDist = CC.coast.distanceToWater.bind(CC.coast);
        CC.coast.distanceToWater = function (x, z) {
          // Report deep open water for the carved northern/eastern harbour.
          // -6 was shallower than the player boat's -8 m hull threshold, which
          // produced an invisible barrier at the old asset-world boundary.
          if (carveWaterAt(x, z) != null) return -14;
          const d = baseDist(x, z);
          // The baked river's north endpoint (180,-352) ends in a circular
          // cap, so its depth distance rises to -5 before the carved northern
          // harbour starts at z=-360. That shallow 7 m seam was an invisible
          // barrier to boats. Keep the whole river mouth deep and navigable
          // so traffic can flow between the original map and the extension.
          if (z <= -340 && z >= -361 && baseWater(x, z)) return Math.min(d, -14);
          return d;
        };
      }
      CC.coast._neCarvePatched = true;
    }
  }

  // ---------- walkable sand dunes ----------
  // Dune mounds are visual meshes with no terrain footprint: without a
  // ground overlay, pedestrians and wildlife ground on the flat terrain
  // and walk straight through them. Builders stamp each mound's profile
  // into this raster; the ground wrappers max() it into every height
  // query so everyone stands on the sand.
  const DUNE_FIELD = (function () {
    const minX = -440, maxX = 840, minZ = -840, maxZ = 384, cell = 2;
    const nx = Math.ceil((maxX - minX) / cell), nz = Math.ceil((maxZ - minZ) / cell);
    const grid = new Float32Array(nx * nz);
    function stamp(cx, cz, r, baseY, peakY) {
      r = Math.max(1, r);
      const ix0 = Math.max(0, Math.floor((cx - r - minX) / cell));
      const ix1 = Math.min(nx - 1, Math.ceil((cx + r - minX) / cell));
      const iz0 = Math.max(0, Math.floor((cz - r - minZ) / cell));
      const iz1 = Math.min(nz - 1, Math.ceil((cz + r - minZ) / cell));
      for (let iz = iz0; iz <= iz1; iz++) {
        for (let ix = ix0; ix <= ix1; ix++) {
          const x = minX + (ix + 0.5) * cell, z = minZ + (iz + 0.5) * cell;
          const d = Math.hypot(x - cx, z - cz);
          if (d >= r) continue;
          const y = baseY + (peakY - baseY) * (1 - d / r);
          const i = iz * nx + ix;
          if (y > grid[i]) grid[i] = y;
        }
      }
    }
    function at(x, z) {
      if (x < minX || x >= maxX - cell || z < minZ || z >= maxZ - cell) return 0;
      const gx = (x - minX) / cell - 0.5, gz = (z - minZ) / cell - 0.5;
      const ix = Math.floor(gx), iz = Math.floor(gz);
      if (ix < 0 || iz < 0 || ix >= nx - 1 || iz >= nz - 1) return 0;
      const fx = gx - ix, fz = gz - iz;
      const a = grid[iz * nx + ix], b = grid[iz * nx + ix + 1];
      const c = grid[(iz + 1) * nx + ix], d = grid[(iz + 1) * nx + ix + 1];
      return a * (1 - fx) * (1 - fz) + b * fx * (1 - fz) + c * (1 - fx) * fz + d * fx * fz;
    }
    return { stamp: stamp, at: at };
  })();
  // Public: dune builders call this once per mound (base = terrain height
  // under the centre, peak = top of the mound, r = ground radius).
  CC.duneGroundAdd = function (x, z, r, baseY, peakY) {
    // River port cleanup: never stamp sand-pile terrain displacement inside
    // the port footprint.
    if (CC.inRiverPortZone && CC.inRiverPortZone(x, z, 1)) return;
    DUNE_FIELD.stamp(x, z, r, baseY, peakY);
  };

  // ---------- trails ----------

  function nearestRoadPoint(x, z) {
    let best = null;
    (CC.roadDefs || []).forEach(function (road) {
      if (road.type === 'boardwalk') return;
      const pts = road.points;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const l2 = dx * dx + dz * dz || 1e-6;
        let t = ((x - a[0]) * dx + (z - a[1]) * dz) / l2;
        t = Math.max(0, Math.min(1, t));
        const px = a[0] + dx * t, pz = a[1] + dz * t;
        const d = Math.hypot(x - px, z - pz);
        if (!best || d < best.d) best = { x: px, z: pz, d: d };
      }
    });
    return best;
  }

  // PSX gravel road surface matching the causeway deck: tan-grey stone
  // grain, worn solid YELLOW shoulder lines inset from both edges, no
  // centreline. Canvas X = across, Y = along (one tile = 8 m at ribbon UV).
  function asphaltTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const r = CC.rng(4717);
    g.fillStyle = '#857a68';
    g.fillRect(0, 0, 256, 256);
    // Stone speckle: mixed tan/grey/cream gravel chips.
    for (let i = 0; i < 2200; i++) {
      const v = 96 + Math.floor(r() * 72);
      const warm = Math.floor(r() * 18);
      g.fillStyle = 'rgb(' + (v + warm) + ',' + (v + Math.floor(warm * 0.7)) + ',' + (v - 6) + ')';
      const sz = r() < 0.25 ? 4 : 2;
      g.fillRect(Math.floor(r() * 256), Math.floor(r() * 256), sz, sz);
    }
    // Darker packed tyre tracks.
    g.fillStyle = 'rgba(66,60,50,0.35)';
    g.fillRect(56, 0, 36, 256);
    g.fillRect(164, 0, 36, 256);
    // Solid yellow shoulder lines inset from both edges.
    g.fillStyle = 'rgba(216,168,56,0.95)';
    g.fillRect(20, 0, 9, 256);
    g.fillRect(227, 0, 9, 256);
    // Wear: gravel speckle back over the paint.
    for (let i = 0; i < 500; i++) {
      const v2 = 90 + Math.floor(r() * 70);
      g.fillStyle = 'rgba(' + v2 + ',' + v2 + ',' + (v2 - 6) + ',0.35)';
      g.fillRect(Math.floor(r() * 256), Math.floor(r() * 256), 3, 3);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  // Shared with the world road builder: north-expansion roads flagged
  // "causewayTex" in the map patch draw their surface with this exact
  // texture so the whole expansion matches the coastal causeway road.
  CC.causewayRoadTexture = asphaltTexture;

  // Fixed high harbor bridge (188,-648) -> (398,-551), back on the alignment
  // of the original crossing at the Playback FM compound. The span is
  // declared here and appended by CC.buildBridgeSegments() on every road
  // graph rebuild whenever the patch road "HARBOR BRIDGE ROAD" is active:
  //   - arch profile: ramps rise from bank level to a fixed deck at deckY
  //     over the navigation channel [waterStart, waterEnd]; the profile is
  //     absolute, so the side spans stay above the harbor surface instead
  //     of sinking with the seabed
  //   - 16 m deck clears commercial marine traffic (container ships are
  //     ~8.8 m air draft, tankers ~5.9 m) with a wide margin
  //   - width matches the road it joins (NC 12, 12 m)
  //   - pylons stand at explicit along-fractions that keep the channel clear
  CC.extraBridgeSpans = [{
    roadName: 'HARBOR BRIDGE ROAD',
    arch: true,
    deckY: 16,
    bankY: 1.1,
    approachReach: 116,
    waterStart: 118,
    waterEnd: 125,
    fixed: true,
    pylons: true,
    pylonTs: [0.17, 0.3, 0.41, 0.65, 0.8, 0.91]
  }, {
    // High fixed bridge carrying Main Street across the river between
    // (99.81,-40.14) and (169.64,-37.88), with long approach ramps running
    // back along Main Street to x=50 and along the extension to x=200 for a
    // gentle 9-12 degree grade. 13 m deck width matches the road; the 13 m
    // deck clears commercial marine traffic (container ships are ~8.8 m air
    // draft, tankers ~5.9 m).
    roadName: 'MAIN STREET BRIDGE',
    arch: true,
    linearRamp: true,
    deckY: 13,
    bankY: 1.2,
    approachReach: 200,
    waterStart: 78.336,
    waterEnd: 95.636,
    fixed: true,
    pylons: true,
    // Pylon pair at 0.26 removed to keep the River Port Road underpass clear.
    pylonTs: [0.12, 0.40, 0.74, 0.86]
  }];

  // Smooth level paved road over the graded profile samples ({x,z,y}):
  // dense CatmullRom centreline in XZ, grade profile interpolated from the
  // carved samples, perfectly horizontal cross-section (both edges at
  // centre height), embankment skirts down to natural ground, and
  // instanced W-beam guardrails with collision on both shoulders.
  function buildPavedRoad(scene, samples, width, material) {
    if (!samples || samples.length < 2) return;
    const curve = new THREE.CatmullRomCurve3(samples.map(function (p) {
      return new THREE.Vector3(p.x, p.y, p.z);
    }));
    const totalLen = curve.getLength();
    const nPts = Math.max(2, Math.round(totalLen / 1.8));
    const spaced = curve.getSpacedPoints(nPts);
    const hw = width / 2;
    // Longitudinal Y from the graded samples (linear by parameter), so the
    // ribbon exactly follows the carved roadbed height.
    const profY = function (t) {
      const f = Math.max(0, Math.min(samples.length - 1, t * (samples.length - 1)));
      const i = Math.floor(f), frac = f - i;
      const a = samples[i], b = samples[Math.min(samples.length - 1, i + 1)];
      return a.y + (b.y - a.y) * frac;
    };
    const tangentAt = function (i) {
      const a = spaced[Math.max(0, i - 1)], b = spaced[Math.min(spaced.length - 1, i + 1)];
      let dx = b.x - a.x, dz = b.z - a.z;
      const l = Math.hypot(dx, dz) || 1;
      return { x: dx / l, z: dz / l };
    };
    // --- ribbon (level cross-section) ---
    const verts = [], uvs = [], indices = [];
    let arc = 0;
    for (let i = 0; i < spaced.length; i++) {
      const p = spaced[i];
      const y = profY(i / (spaced.length - 1)) + 0.07;
      const tg = tangentAt(i);
      const px = -tg.z, pz = tg.x;
      if (i > 0) arc += spaced[i].distanceTo(spaced[i - 1]);
      verts.push(p.x + px * hw, y, p.z + pz * hw);
      verts.push(p.x - px * hw, y, p.z - pz * hw);
      uvs.push(0, arc / 8, 1, arc / 8);
      if (i < spaced.length - 1) {
        const a = i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    mesh.renderOrder = 2;
    scene.add(mesh);
    // --- embankment skirts: road edge down/out to natural terrain ---
    const skirtMat = new THREE.MeshLambertMaterial({ color: 0x8a7a5f, flatShading: true, side: THREE.DoubleSide });
    [-1, 1].forEach(function (side) {
      const sv = [], si = [];
      for (let i = 0; i < spaced.length; i++) {
        const p = spaced[i];
        const y = profY(i / (spaced.length - 1)) + 0.05;
        const tg = tangentAt(i);
        const px = -tg.z * side, pz = tg.x * side;
        const ex = p.x + px * hw, ez = p.z + pz * hw;
        const bx = p.x + px * (hw + 5.5), bz = p.z + pz * (hw + 5.5);
        sv.push(ex, y, ez);
        sv.push(bx, groundY(bx, bz) - 0.15, bz);
        if (i < spaced.length - 1) {
          const a = i * 2;
          if (side > 0) si.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
          else si.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
      }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.Float32BufferAttribute(sv, 3));
      sg.setIndex(si);
      sg.computeVertexNormals();
      const sm = new THREE.Mesh(sg, skirtMat);
      sm.receiveShadow = true;
      scene.add(sm);
    });
    // --- guardrails: instanced posts + continuous rail ribbons ---
    // Mounted right on the pavement edge so no wheel can drop into a gap.
    const railOff = hw + 0.10;
    const dummy = new THREE.Object3D();
    const postMats = [], reflMats = [], railMats = [];
    const colliders = [];
    for (let i = 0; i < spaced.length; i++) {
      const p = spaced[i];
      const y = profY(i / (spaced.length - 1));
      const tg = tangentAt(i);
      const px = -tg.z, pz = tg.x;
      const yaw = Math.atan2(tg.x, tg.z);
      [-1, 1].forEach(function (side) {
        const gx2 = p.x + px * side * railOff, gz2 = p.z + pz * side * railOff;
        if (i % 3 === 0) {
          dummy.position.set(gx2, y + 0.32, gz2);
          dummy.rotation.set(0, yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          postMats.push(dummy.matrix.clone());
          // Retro-reflector on the road-facing side of the post.
          dummy.position.set(gx2 - px * side * 0.16, y + 0.62, gz2 - pz * side * 0.16);
          dummy.updateMatrix();
          reflMats.push(dummy.matrix.clone());
        }
        // One collider per sample (<=1.8 m) so the shoulder barrier is a
        // continuous wall rather than isolated posts cars can drive between.
        colliders.push({ x: gx2, z: gz2, r: 0.5, y: y });
        if (i < spaced.length - 1) {
          const pn = spaced[i + 1];
          const yn = profY((i + 1) / (spaced.length - 1));
          const tgn = tangentAt(i + 1);
          const pxn = -tgn.z, pzn = tgn.x;
          const segLen = Math.hypot(pn.x - p.x, pn.z - p.z) + 0.2;
          [[0.62, 0], [0.42, 0.1]].forEach(function (lvl) {
            dummy.position.set(gx2, y + lvl[0], gz2);
            dummy.lookAt(pn.x + pxn * side * railOff, yn + lvl[0], pn.z + pzn * side * railOff);
            dummy.scale.set(1, 1, segLen);
            dummy.updateMatrix();
            railMats.push(dummy.matrix.clone());
          });
        }
      });
    }
    const steelTexMat = lam(0x9aa2a8);
    const postMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.85, 0.3), steelTexMat, postMats.length);
    postMats.forEach(function (m, i) { postMesh.setMatrixAt(i, m); });
    postMesh.castShadow = true;
    scene.add(postMesh);
    const reflMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.24, 0.16, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xffb03a }), reflMats.length);
    reflMats.forEach(function (m, i) { reflMesh.setMatrixAt(i, m); });
    scene.add(reflMesh);
    const railMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.09, 1), steelTexMat, railMats.length);
    railMats.forEach(function (m, i) { railMesh.setMatrixAt(i, m); });
    railMesh.castShadow = true;
    scene.add(railMesh);
    NE.guardrailColliders = colliders;
    if (CC.World && CC.World.obstacles) {
      colliders.forEach(function (c2) {
        CC.World.obstacles.push({ x: c2.x, z: c2.z, r: c2.r, y: c2.y, type: 'guardrail' });
      });
    }
  }

  function buildTrailRibbon(scene, points, width, material) {
    // Subdivide long segments (<=2.5 m steps) so the ribbon hugs uneven
    // ground instead of bridging/clipping across slopes, and clamp each
    // edge height near the centre height so cross-slope tilt stays sane
    // rather than flipping into near-vertical quads on steep hillsides.
    const pts = [];
    for (let i = 0; i < points.length; i++) {
      if (i > 0) {
        const a2 = points[i - 1], b2 = points[i];
        const segL = Math.hypot(b2.x - a2.x, b2.z - a2.z);
        const steps = Math.max(1, Math.ceil(segL / 2.5));
        for (let sIdx = 1; sIdx < steps; sIdx++) {
          const tt = sIdx / steps;
          pts.push({ x: a2.x + (b2.x - a2.x) * tt, z: a2.z + (b2.z - a2.z) * tt });
        }
      }
      pts.push(points[i]);
    }
    const verts = [], uvs = [], indices = [];
    let running = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
      let dx = next.x - prev.x, dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len; dz /= len;
      if (i > 0) running += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
      const nx = dz, nz = -dx;
      const hw = width / 2;
      const lx = p.x + nx * hw, lz = p.z + nz * hw;
      const rx = p.x - nx * hw, rz = p.z - nz * hw;
      const cy = groundY(p.x, p.z);
      const ly = Math.max(cy - 1.2, Math.min(cy + 1.2, groundY(lx, lz))) + 0.08;
      const ry = Math.max(cy - 1.2, Math.min(cy + 1.2, groundY(rx, rz))) + 0.08;
      verts.push(lx, ly, lz);
      verts.push(rx, ry, rz);
      uvs.push(0, running / 4, 1, running / 4);
      if (i < pts.length - 1) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    scene.add(mesh);
    return mesh;
  }

  function trailPath(a, b, jitter) {
    // Catmull-Rom through jittered intermediates, resampled every ~4 m.
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    const dx = b.x - a.x, dz = b.z - a.z;
    const dl = Math.hypot(dx, dz) || 1;
    const nx = -dz / dl, nz = dx / dl;
    const off = (rng() - 0.5) * 2 * jitter;
    const pts = [
      new THREE.Vector3(a.x, 0, a.z),
      new THREE.Vector3((a.x + mx) / 2 + nx * off * 0.5, 0, (a.z + mz) / 2 + nz * off * 0.5),
      new THREE.Vector3(mx + nx * off, 0, mz + nz * off),
      new THREE.Vector3((b.x + mx) / 2 + nx * off * 0.5, 0, (b.z + mz) / 2 + nz * off * 0.5),
      new THREE.Vector3(b.x, 0, b.z)
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const spaced = curve.getSpacedPoints(Math.max(4, Math.round(curve.getLength() / 4)));
    return spaced.map(function (p) { return { x: p.x, z: p.z }; });
  }

  // ---------- compound ----------

  const anim = { beacons: [], searchMats: [], neonMat: null, extraNeon: [], winMesh: null, winTimer: 0, lampMats: [], elev: null };

  function buildCompound(scene) {
    const site = NE.site;
    if (!site) return;
    const g = new THREE.Group();
    g.name = 'PLAYBACK_FM_COMPOUND';
    scene.add(g);
    const cx = site.x, cz = site.z, baseY = site.y;
    // Use hill blend radius (32m) so compound matches hilltop size
    const HW = 32, HD = 32; // fence half extents matching hill blend radius

    // Concrete pad over the plateau.
    const pad = new THREE.Mesh(new THREE.BoxGeometry(HW * 2 + 4, 0.35, HD * 2 + 4),
      new THREE.MeshLambertMaterial({
        map: CC.TextureGenerator ? CC.TextureGenerator.concrete() : null, flatShading: true
      }));
    pad.position.set(cx, baseY + 0.05, cz);
    pad.receiveShadow = true;
    g.add(pad);
    const padY = baseY + 0.23;

    // Fence: posts + chain-link planes + razor-wire coils; gate faces the
    // nearest forest cluster / trail approach (south side by default).
    const gateSide = NE._gateSide || 'south';
    const linkMat = new THREE.MeshLambertMaterial({
      map: chainLinkTexture(), transparent: true, alphaTest: 0.35,
      side: THREE.DoubleSide, flatShading: true
    });
    const postMat = lam(0x8b959c);
    const postGeo = new THREE.CylinderGeometry(0.07, 0.09, 2.7, 6);
    postGeo.translate(0, 1.35, 0);
    const fencePosts = [];
    const fenceRuns = []; // {ax,az,bx,bz}
    const sides = [
      { name: 'north', ax: cx - HW, az: cz - HD, bx: cx + HW, bz: cz - HD },
      { name: 'south', ax: cx - HW, az: cz + HD, bx: cx + HW, bz: cz + HD },
      { name: 'west', ax: cx - HW, az: cz - HD, bx: cx - HW, bz: cz + HD },
      { name: 'east', ax: cx + HW, az: cz - HD, bx: cx + HW, bz: cz + HD }
    ];
    sides.forEach(function (sd) {
      const len = Math.hypot(sd.bx - sd.ax, sd.bz - sd.az);
      const yaw = Math.atan2(-(sd.bz - sd.az), sd.bx - sd.ax);
      const gateHalf = sd.name === gateSide ? 3 : 0;
      const addRun = function (t0, t1) {
        if (t1 - t0 < 0.5) return;
        const ax = sd.ax + (sd.bx - sd.ax) * t0, az = sd.az + (sd.bz - sd.az) * t0;
        const bx = sd.ax + (sd.bx - sd.ax) * t1, bz = sd.az + (sd.bz - sd.az) * t1;
        const segLen = Math.hypot(bx - ax, bz - az);
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(segLen, 2.5), linkMat);
        plane.position.set((ax + bx) / 2, padY + 1.3, (az + bz) / 2);
        plane.rotation.y = yaw;
        g.add(plane);
        fenceRuns.push({ ax: ax, az: az, bx: bx, bz: bz });
      };
      if (gateHalf > 0) {
        addRun(0, 0.5 - gateHalf / len);
        addRun(0.5 + gateHalf / len, 1);
      } else addRun(0, 1);
      const n = Math.floor(len / 3);
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const px = sd.ax + (sd.bx - sd.ax) * t, pz = sd.az + (sd.bz - sd.az) * t;
        if (gateHalf > 0 && Math.abs(t - 0.5) * len < gateHalf + 0.5) continue;
        fencePosts.push({ x: px, z: pz });
        addObstacle(px, pz, 0.5, 'fence', padY);
      }
    });
    const postMesh = new THREE.InstancedMesh(postGeo, postMat, fencePosts.length);
    const dummy = new THREE.Object3D();
    fencePosts.forEach(function (p, i) {
      dummy.position.set(p.x, padY, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postMesh.setMatrixAt(i, dummy.matrix);
    });
    postMesh.instanceMatrix.needsUpdate = true;
    postMesh.castShadow = true;
    g.add(postMesh);

    // Worker parking area: spaces along the compound perimeter.
    const parkMat = new THREE.MeshLambertMaterial({ color: 0x5a5a5a, flatShading: true });
    const parkSpotSize = 4;
    const parkSpots = [];
    // Parking on north side
    for (let i = -2; i <= 2; i++) {
      parkSpots.push({ x: cx - HW + i * (parkSpotSize + 1), z: cz + HD + parkSpotSize + 1, rot: 0 });
    }
    // Parking on south side
    for (let i = -2; i <= 2; i++) {
      parkSpots.push({ x: cx - HW + i * (parkSpotSize + 1), z: cz - HD - parkSpotSize - 1, rot: Math.PI });
    }
    // Parking on east side
    for (let i = -2; i <= 2; i++) {
      parkSpots.push({ x: cx + HW + parkSpotSize + 1, z: cz - HD + i * (parkSpotSize + 1), rot: Math.PI / 2 });
    }
    // Parking on west side
    for (let i = -2; i <= 2; i++) {
      parkSpots.push({ x: cx - HW - parkSpotSize - 1, z: cz - HD + i * (parkSpotSize + 1), rot: -Math.PI / 2 });
    }
    parkSpots.forEach(function (spot) {
      const sx = Math.cos(spot.rot) * parkSpotSize, sz = Math.sin(spot.rot) * parkSpotSize;
      const spotMesh = new THREE.Mesh(new THREE.BoxGeometry(parkSpotSize, 0.1, parkSpotSize), parkMat);
      spotMesh.position.set(spot.x + sx, groundY(spot.x + sx, spot.z + sz) + 0.03, spot.z + sz);
      spotMesh.castShadow = true;
      g.add(spotMesh);
    });

    // Razor wire coils along the top of every run.
    const razorGeo = new THREE.TorusGeometry(0.34, 0.045, 5, 12);
    const razorMats = lam(0xb9c1c6);
    const coils = [];
    fenceRuns.forEach(function (run) {
      const len = Math.hypot(run.bx - run.ax, run.bz - run.az);
      const n = Math.floor(len / 1.15);
      const yaw = Math.atan2(-(run.bz - run.az), run.bx - run.ax);
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        coils.push({
          x: run.ax + (run.bx - run.ax) * t, z: run.az + (run.bz - run.az) * t,
          yaw: yaw, tilt: (i % 2 ? 0.5 : -0.5)
        });
      }
    });
    const razorMesh = new THREE.InstancedMesh(razorGeo, razorMats, coils.length);
    coils.forEach(function (c, i) {
      dummy.position.set(c.x, padY + 2.75, c.z);
      dummy.rotation.set(c.tilt, c.yaw, 0.3);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      razorMesh.setMatrixAt(i, dummy.matrix);
    });
    razorMesh.instanceMatrix.needsUpdate = true;
    g.add(razorMesh);

    // Gate frame.
    const gateDir = gateSide === 'north' ? { x: 0, z: -1 } : gateSide === 'south' ? { x: 0, z: 1 } :
      gateSide === 'west' ? { x: -1, z: 0 } : { x: 1, z: 0 };
    const gateC = gateSide === 'north' || gateSide === 'south'
      ? { x: cx, z: cz + gateDir.z * HD } : { x: cx + gateDir.x * HW, z: cz };
    NE.gatePoint = { x: gateC.x + gateDir.x * 4, z: gateC.z + gateDir.z * 4 };
    [-3, 3].forEach(function (off) {
      const px = gateC.x + (gateDir.z !== 0 ? off : 0);
      const pz = gateC.z + (gateDir.x !== 0 ? off : 0);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.4, 0.35), postMat);
      post.position.set(px, padY + 1.7, pz);
      post.castShadow = true;
      g.add(post);
    });

    // Office building under the compound: four walls at the complex edges
    // running from the pad down past ground level, so the hilltop station
    // sits on a tall tower block. Windows are one instanced mesh whose
    // per-instance colours are randomized after dark (see NE.update).
    (function buildUnderBuilding() {
      const wx0 = HW - 2, wz0 = HD - 2;
      const DEPTH = 42, topY = padY + 0.1, cy = topY - DEPTH / 2;
      const wallMat = lam(0x979da2);
      const mkWall = function (w, d, x, z) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, DEPTH, d), wallMat);
        m.position.set(x, cy, z);
        m.castShadow = true; m.receiveShadow = true;
        g.add(m);
        return m;
      };
      mkWall(wx0 * 2 + 1.2, 1.2, cx, cz + wz0);       // south wall
      mkWall(wx0 * 2 + 1.2, 1.2, cx, cz - wz0);       // north wall
      mkWall(1.2, wz0 * 2 + 1.2, cx + wx0, cz);       // east wall
      mkWall(1.2, wz0 * 2 + 1.2, cx - wx0, cz);       // west wall
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) {
        addObstacle(cx + c[0] * wx0, cz + c[1] * wz0, 1.2, 'landmark', padY);
      });
      // Window grid on all four faces (sign band skipped on the gate face).
      const faces = [
        { rot: 0, axis: 'x', fixed: wz0 + 0.62, gate: gateDir.z > 0 },
        { rot: Math.PI, axis: 'x', fixed: -(wz0 + 0.62), gate: gateDir.z < 0 },
        { rot: Math.PI / 2, axis: 'z', fixed: wx0 + 0.62, gate: gateDir.x > 0 },
        { rot: -Math.PI / 2, axis: 'z', fixed: -(wx0 + 0.62), gate: gateDir.x < 0 }
      ];
      const transforms = [];
      faces.forEach(function (f) {
        for (let y = topY - 4; y > topY - DEPTH + 3; y -= 3.2) {
          for (let off = -27.2; off <= 27.2; off += 3.4) {
            if (f.gate && y > topY - 10.5 && Math.abs(off) < 22) continue; // neon sign band
            let px, pz;
            if (f.axis === 'x') { px = cx + off; pz = cz + f.fixed; }
            else { px = cx + f.fixed; pz = cz + off; }
            transforms.push({ x: px, y: y, z: pz, rot: f.rot });
          }
        }
      });
      const winMesh = new THREE.InstancedMesh(
        new THREE.PlaneGeometry(2.2, 1.6),
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
        transforms.length);
      const dummy2 = new THREE.Object3D();
      const dayCol = new THREE.Color(0x22303c);
      transforms.forEach(function (tr, i) {
        dummy2.position.set(tr.x, tr.y, tr.z);
        dummy2.rotation.set(0, tr.rot, 0);
        dummy2.updateMatrix();
        winMesh.setMatrixAt(i, dummy2.matrix);
        winMesh.setColorAt(i, dayCol.clone().offsetHSL(0, 0, (rng() - 0.5) * 0.05));
      });
      winMesh.instanceMatrix.needsUpdate = true;
      if (winMesh.instanceColor) winMesh.instanceColor.needsUpdate = true;
      g.add(winMesh);
      anim.winMesh = winMesh;
      anim.winTimer = 0;
      // Large neon sign on the gate-facing wall.
      const signMat = new THREE.MeshBasicMaterial({ map: harborSignTexture() });
      anim.extraNeon.push(signMat);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(44, 7), signMat);
      if (gateDir.z > 0) { sign.position.set(cx, topY - 6.5, cz + wz0 + 0.85); }
      else if (gateDir.z < 0) { sign.position.set(cx, topY - 6.5, cz - wz0 - 0.85); sign.rotation.y = Math.PI; }
      else if (gateDir.x > 0) { sign.position.set(cx + wx0 + 0.85, topY - 6.5, cz); sign.rotation.y = Math.PI / 2; }
      else { sign.position.set(cx - wx0 - 0.85, topY - 6.5, cz); sign.rotation.y = -Math.PI / 2; }
      g.add(sign);
    })();

    // Three-level parking garage on the carved terrace south of the gate.
    // The dirt trail ends at the gate point on the terrace's north edge, so
    // trail traffic rolls onto the garage ground floor; an elevator shaft
    // at the garage's north-west corner lifts people to the station pad.
    (function buildParkingGarage() {
      const terr = NE.parkingTerrace || { x: cx, z: cz + 49, y: padY - 40, hw: 32, hd: 17 };
      const TY = terr.y;
      const GW = 56, GD = 26, FH = 3.4;
      const gx = terr.x, gz = terr.z;
      NE.parkingLot = { x: gx, z: gz, w: GW, d: GD, levels: 3, terraceY: TY };
      const slabMat = lam(0x8f959a);
      const fasciaMat = lam(0x5f666d);
      const floorMat = new THREE.MeshLambertMaterial({ map: parkingLotTexture(), flatShading: true });
      floorMat.polygonOffset = true; floorMat.polygonOffsetFactor = -1;
      const colMat = lam(0x7c838a);
      // Floor slabs: ground (asphalt), L2, L3 and the roof.
      for (let lvl = 0; lvl <= 3; lvl++) {
        const y = TY + lvl * FH;
        const slab = new THREE.Mesh(new THREE.BoxGeometry(GW + 2, 0.35, GD + 2),
          lvl === 0 ? floorMat : slabMat);
        slab.position.set(gx, y - 0.05, gz);
        slab.receiveShadow = true; slab.castShadow = lvl > 0;
        g.add(slab);
        if (lvl > 0) {
          const fascia = new THREE.Mesh(new THREE.BoxGeometry(GW + 2.3, 0.85, GD + 2.3), fasciaMat);
          fascia.position.set(gx, y - 0.32, gz);
          fascia.castShadow = true;
          g.add(fascia);
          // Painted stall texture on the driving surfaces too.
          if (lvl < 3) {
            const surf = new THREE.Mesh(new THREE.BoxGeometry(GW - 3, 0.06, GD - 3), floorMat);
            surf.position.set(gx, y + 0.16, gz);
            surf.receiveShadow = true;
            g.add(surf);
          }
        }
      }
      const roofY = TY + 3 * FH;
      // Columns (skip the mid row where ramps run).
      const colGeo = new THREE.BoxGeometry(0.55, FH * 3, 0.55);
      for (let px = -GW / 2 + 3; px <= GW / 2 - 2; px += 8) {
        [-GD / 2 + 1.2, GD / 2 - 1.2].forEach(function (pz) {
          const col = new THREE.Mesh(colGeo, colMat);
          col.position.set(gx + px, TY + FH * 1.5, gz + pz);
          col.castShadow = true;
          g.add(col);
          addObstacle(gx + px, gz + pz, 0.7, 'landmark', TY);
        });
      }
      // Roof guard walls.
      const railMat = lam(0x9aa0a5);
      const mkRail = function (w, d, x, z) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, 0.3), railMat);
        m.position.set(x, roofY + 0.65, z);
        m.castShadow = true;
        g.add(m);
      };
      mkRail(GW, 0.3, gx, gz + GD / 2 - 0.2);
      mkRail(GW, 0.3, gx, gz - GD / 2 + 0.2);
      mkRail(0.3, GD, gx - GW / 2 + 0.2, gz);
      mkRail(0.3, GD, gx + GW / 2 - 0.2, gz);
      // Internal ramps between levels (west end up, east end up again).
      const rampMat = lam(0x6e747a);
      const mkRamp = function (xOff, y0) {
        const ramp = new THREE.Mesh(new THREE.BoxGeometry(6, 0.3, 17), rampMat);
        ramp.position.set(gx + xOff, y0 + FH / 2, gz);
        ramp.rotation.x = (xOff < 0 ? 1 : -1) * Math.atan2(FH, 17);
        ramp.castShadow = true; ramp.receiveShadow = true;
        g.add(ramp);
      };
      mkRamp(-GW / 2 + 7, TY);
      mkRamp(GW / 2 - 7, TY + FH);
      // Parked cars use only embedded downloaded GLBs. The old body was X-forward;
      // normalized models are Z-forward, hence the additional quarter turn.
      const garageCarModels = [
        'itch_gg_sedan', 'itch_elbo_car_03', 'itch_gg_hatchback',
        'itch_elbo_car_04', 'itch_gg_wagon', 'itch_gg_vintage',
        'itch_elbo_car_01', 'psx_sedan', 'psx_soviet_car',
        'itch_gg_taxi', 'itch_elbo_car_05', 'itch_gg_minivan'
      ];
      const mkCar = function (x, y, z, rotY, ci) {
        const car = new THREE.Group();
        const modelId = garageCarModels[ci % garageCarModels.length];
        car.name = 'PLAYBACK_FM_PARKED_' + modelId;
        if (CC.ModelAdapter && CC.ModelAdapter.attachNormalizedModel) {
          CC.ModelAdapter.attachNormalizedModel(car, 'car', {
            modelId: modelId,
            target: { width: 1.95, height: 1.85, length: 4.4 },
            fit: 'stretch'
          });
        }
        car.position.set(x, y, z);
        car.rotation.y = rotY + Math.PI / 2;
        g.add(car);
      };
      for (let lvl = 0; lvl < 3; lvl++) {
        const fy = TY + lvl * FH + 0.2;
        for (let i = 0; i < 7; i++) {
          const px = -GW / 2 + 6 + i * 7.5;
          if (lvl === 0 && px < -GW / 2 + 14) continue;   // west ramp zone
          if (lvl === 1 && px > GW / 2 - 16) continue;    // east ramp zone
          mkCar(gx + px, fy, gz - GD / 2 + 3.4, 0, lvl * 3 + i);
          if (i % 2 === 0) mkCar(gx + px + 2.5, fy, gz + GD / 2 - 3.4, Math.PI, lvl * 5 + i);
        }
      }
      // Corner obstacles so vehicles treat the garage as solid structure.
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (cnr) {
        addObstacle(gx + cnr[0] * GW / 2, gz + cnr[1] * GD / 2, 1.4, 'landmark', TY);
      });
      // Dirt connector from the terrace south edge toward the approaching
      // trail side: a short ribbon continuing the trail line downhill.
      const dirtMat = new THREE.MeshLambertMaterial({ map: dirtTexture(), flatShading: true });
      dirtMat.polygonOffset = true; dirtMat.polygonOffsetFactor = -2; dirtMat.polygonOffsetUnits = -2;
      const connPts = [];
      for (let i = 0; i <= 10; i++) connPts.push({ x: gx, z: gz + GD / 2 + i * 4 });
      buildTrailRibbon(g, connPts, 5, dirtMat);

      // Elevator shaft at the garage north-west corner, rising from the
      // terrace (ground level) to the station pad, with a bridge landing
      // through the south gate. The cab (with passengers) ping-pongs.
      const shaftX = gx - GW / 2 + 3, shaftZ = gz - GD / 2 - 2.5;
      const botY = TY + 0.3, topY = padY - 0.2;
      const shaftH = topY - botY;
      const steelMat2 = lam(0x707880);
      const glassMat2 = new THREE.MeshLambertMaterial({
        color: 0x9fd4e8, transparent: true, opacity: 0.32, flatShading: true
      });
      const core = new THREE.Mesh(new THREE.BoxGeometry(3.4, shaftH, 3.4), glassMat2);
      core.position.set(shaftX, botY + shaftH / 2, shaftZ);
      g.add(core);
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (cnr) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, shaftH + 2, 0.45), steelMat2);
        col.position.set(shaftX + cnr[0] * 1.8, botY + shaftH / 2, shaftZ + cnr[1] * 1.8);
        col.castShadow = true;
        g.add(col);
        addObstacle(shaftX + cnr[0] * 1.8, shaftZ + cnr[1] * 1.8, 0.7, 'landmark', botY);
      });
      for (let y = botY + 3; y < topY; y += 6) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.4, 4.1), steelMat2);
        band.position.set(shaftX, y, shaftZ);
        g.add(band);
      }
      const machineRoom = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 4.4), lam(0x565e66));
      machineRoom.position.set(shaftX, topY + 1.4, shaftZ);
      machineRoom.castShadow = true;
      g.add(machineRoom);
      // Cab with two passengers (children of the cab, so they ride along).
      const cab = new THREE.Group();
      const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(3, 0.25, 3), lam(0x3c4248));
      cabFloor.position.y = 0.12;
      cab.add(cabFloor);
      const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.3, 3.2), lam(0x8b959c));
      cabRoof.position.y = 3.1;
      cab.add(cabRoof);
      const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(2.9, 2.5, 2.9),
        new THREE.MeshLambertMaterial({ color: 0xbfe6f2, transparent: true, opacity: 0.45, flatShading: true }));
      cabGlass.position.y = 1.6;
      cab.add(cabGlass);
      const mkPassenger = function (lx, lz, shirtCol) {
        let p = null;
        if (CC.NpcCasting && typeof CC.NpcCasting.makeFigure === 'function') {
          p = CC.NpcCasting.makeFigure({
            parent: cab, x: lx, y: 0.25, z: lz,
            worldX: shaftX + lx, worldZ: shaftZ + lz,
            role: 'patron', adultOnly: true, name: 'ElevatorPassenger'
          });
        } else {
          p = new THREE.Group();
          const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.95, 0.35), lam(shirtCol));
          torso.position.y = 1.15;
          p.add(torso);
          const hd = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), lam(0xc9a184));
          hd.position.y = 1.85;
          p.add(hd);
          const legs = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.32), lam(0x3c4048));
          legs.position.y = 0.45;
          p.add(legs);
          p.position.set(lx, 0.25, lz);
        }
        cab.add(p);
      };
      mkPassenger(-0.7, 0, 0xb75043);
      mkPassenger(0.7, 0.3, 0x3f7f9c);
      cab.position.set(shaftX, botY, shaftZ);
      g.add(cab);
      anim.elev = { cab: cab, botY: botY, topY: topY - 3.2 };
      // Landing bridge from the shaft top into the compound south gate.
      const bridgeLen = Math.abs((shaftZ) - (cz + HD - 4));
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, bridgeLen + 6), lam(0x7c838a));
      bridge.position.set(shaftX, padY + 0.1, (shaftZ + cz + HD - 4) / 2 + 1.5);
      bridge.castShadow = true; bridge.receiveShadow = true;
      g.add(bridge);
      [-1.9, 1.9].forEach(function (off) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.9, bridgeLen + 6), lam(0x565e66));
        rail.position.set(shaftX + off, padY + 0.7, (shaftZ + cz + HD - 4) / 2 + 1.5);
        g.add(rail);
      });
      NE.elevator = { x: shaftX, z: shaftZ, botY: botY, topY: topY, cab: cab };
    })();

    // The harbor crossing (188,-648) -> (398,-551) is the fixed high
    // HARBOR BRIDGE ROAD: declared in CC.extraBridgeSpans above and built
    // by the game's bridge system (deck, ramps, rails and pylons) with a
    // 16 m navigation channel for commercial ships. Only the paved garage
    // road is built here: it runs west along the beach from the bridge's
    // west end to the town road network.
    (function buildGarageRoad() {
      // Paved road on the carved profile: garage -> west along the beach/inlet
      // -> curve at (-198,-353) -> south to the existing town road at (-173,-256).
      var roadPts = (NE.garageRoad && NE.garageRoad.length)
        ? NE.garageRoad.map(function (sp) { return { x: sp.x, z: sp.z }; })
        : (NE.garageRoadCtrl || []).map(function (sp) { return { x: sp.x, z: sp.z }; });
      if (roadPts.length > 1) {
        var asphaltMat = new THREE.MeshLambertMaterial({ map: asphaltTexture(), flatShading: true, side: THREE.DoubleSide });
        asphaltMat.polygonOffset = true;
        asphaltMat.polygonOffsetFactor = -2;
        asphaltMat.polygonOffsetUnits = -2;
        // If the map editor has saved this road into the patch, the editor
        // version (built by the game's road builder) takes over and the
        // runtime duplicate is skipped.
        var patchHasGarageRoad = ((CC.mapEdits && CC.mapEdits.roads) || []).some(function (r) {
          return r.name === 'PLAYBACK FM GARAGE ROAD';
        });
        // Level-cross-section spline ribbon + embankment skirts + guardrails
        // over the graded profile (samples carry the carved Y values).
        if (!patchHasGarageRoad) buildPavedRoad(g, NE.garageRoad, 7.5, asphaltMat);
        // Register the full road in the road graph (segments rebuild picks
        // up the junction with the existing town road at its west end).
        var rLen2 = 0, rCum = [0];
        for (var ri = 1; ri < roadPts.length; ri++) {
          rLen2 += Math.hypot(roadPts[ri].x - roadPts[ri - 1].x, roadPts[ri].z - roadPts[ri - 1].z);
          rCum.push(rLen2);
        }
        if (CC.roadDefs) {
          if (!patchHasGarageRoad) {
            CC.roadDefs.push({
              name: 'PLAYBACK FM GARAGE ROAD', type: 'paved', width: 7.5,
              points: roadPts.map(function (rp) { return [rp.x, rp.z]; }),
              _length: rLen2, _cum: rCum
            });
          }
          // Spur from the main road north into the garage south face; start
          // snapped onto the Playback FM Garage Road centerline.
          var spurPts = [{ x: 104.8605, z: -589.7469 }, { x: 105, z: -613 }];
          buildTrailRibbon(g, spurPts, 6.5, asphaltMat);
          CC.roadDefs.push({
            name: 'GARAGE SPUR', type: 'paved', width: 6.5,
            points: spurPts.map(function (rp) { return [rp.x, rp.z]; }),
            _length: 21, _cum: [0, 21]
          });
          if (CC.buildRoadSegments) CC.buildRoadSegments();
        }
      }
    })();

    // Lattice tower.
    const tower = new THREE.Group();
    const tx0 = cx - 8, tz0 = cz - 2;
    tower.position.set(tx0, padY, tz0);
    g.add(tower);
    const steel = lam(0x7e8894);
    const darkSteel = lam(0x4d565e);
    const H = 30;
    const halfAt = function (y) { return 3.2 - (3.2 - 1.1) * (y / H); };
    const corner = function (sx, sz, y) { const w = halfAt(y); return new THREE.Vector3(sx * w, y, sz * w); };
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    corners.forEach(function (c) {
      beamBetween(tower, corner(c[0], c[1], 0), corner(c[0], c[1], H), 0.22, steel);
      addObstacle(tx0 + c[0] * 3.2, tz0 + c[1] * 3.2, 1.3, 'landmark', padY);
    });
    for (let y = 0; y <= H; y += 5) {
      for (let f = 0; f < 4; f++) {
        const a = corners[f], b = corners[(f + 1) % 4];
        beamBetween(tower, corner(a[0], a[1], y), corner(b[0], b[1], y), 0.13, darkSteel);
        if (y < H) {
          beamBetween(tower, corner(a[0], a[1], y), corner(b[0], b[1], Math.min(H, y + 5)), 0.09, darkSteel);
          beamBetween(tower, corner(b[0], b[1], y), corner(a[0], a[1], Math.min(H, y + 5)), 0.09, darkSteel);
        }
      }
    }
    [12, 24].forEach(function (y) {
      const plat = new THREE.Mesh(new THREE.BoxGeometry(halfAt(y) * 2 + 1.2, 0.25, halfAt(y) * 2 + 1.2), darkSteel);
      plat.position.y = y;
      plat.castShadow = true;
      tower.add(plat);
    });
    // Microwave drums + panel antennas.
    [[18, 0], [26, 1]].forEach(function (cfg) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.5, 10), lam(0xd8dde0));
      drum.rotation.z = Math.PI / 2;
      drum.rotation.y = cfg[1] * Math.PI / 2;
      drum.position.set(cfg[1] ? halfAt(cfg[0]) + 0.7 : 0, cfg[0], cfg[1] ? 0 : halfAt(cfg[0]) + 0.7);
      drum.castShadow = true;
      tower.add(drum);
    });
    for (let f = 0; f < 3; f++) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.4, 1.3), lam(0xb9c1c6));
      const th = f * (Math.PI * 2 / 3);
      panel.position.set(Math.cos(th) * (halfAt(27) + 0.5), 27, Math.sin(th) * (halfAt(27) + 0.5));
      panel.rotation.y = -th;
      panel.castShadow = true;
      tower.add(panel);
    }
    // Red/white broadcast mast + beacons.
    const mastMats = [lam(0xc23b30), lam(0xe8e4da)];
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.14 - i * 0.02, 0.17 - i * 0.02, 3, 6), mastMats[i % 2]);
      seg.position.y = H + 1.5 + i * 3;
      seg.castShadow = true;
      tower.add(seg);
    }
    const beaconTipMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
    const beaconTip = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), beaconTipMat);
    beaconTip.position.y = H + 12.3;
    tower.add(beaconTip);
    const beaconMidMat = new THREE.MeshBasicMaterial({ color: 0xff3333 });
    [12, 24].forEach(function (y) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), beaconMidMat);
      b.position.set(halfAt(y) + 0.4, y + 0.6, 0);
      tower.add(b);
    });
    anim.beacons.push({ tip: beaconTipMat, mid: beaconMidMat });

    // Searchlights at the tower base aimed up the structure.
    const searchMatProto = new THREE.MeshBasicMaterial({
      color: 0xfff2c0, transparent: true, opacity: 0.13,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
    });
    [[-5, -5], [5, -5], [-5, 5], [5, 5]].forEach(function (off, i) {
      const fx = tx0 + off[0], fz = tz0 + off[1];
      const fixture = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.7), darkSteel);
      fixture.position.set(fx, padY + 0.4, fz);
      g.add(fixture);
      const mat = searchMatProto.clone();
      const coneLen = 27;
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 0.35, coneLen, 12, 1, true), mat);
      const from = new THREE.Vector3(fx, padY + 0.6, fz);
      const to = new THREE.Vector3(tx0, padY + H - 4, tz0);
      const dir = new THREE.Vector3().subVectors(to, from);
      cone.position.copy(from).addScaledVector(dir, 0.5);
      cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      cone.renderOrder = 6;
      g.add(cone);
      anim.searchMats.push({ mat: mat, phase: i * 1.7 });
      addObstacle(fx, fz, 0.8, 'landmark', padY);
    });

    // Control building with AC units, conduit and the neon sign.
    const bx = cx + 11, bz = cz + 7;
    const bGroup = new THREE.Group();
    bGroup.position.set(bx, padY, bz);
    g.add(bGroup);
    const walls = new THREE.Mesh(new THREE.BoxGeometry(14, 4.6, 9), lam(0x9a958c));
    walls.position.y = 2.3;
    walls.castShadow = true; walls.receiveShadow = true;
    bGroup.add(walls);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.35, 9.6), lam(0x6e6a63));
    roof.position.y = 4.75;
    roof.castShadow = true;
    bGroup.add(roof);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.6, 0.12), lam(0x3c4650));
    door.position.set(-3, 1.3, 4.56);
    bGroup.add(door);
    for (let i = 0; i < 3; i++) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 0.1),
        new THREE.MeshStandardMaterial({ color: 0x2c3e46, emissive: 0xffc98a, emissiveIntensity: 0.7 }));
      win.position.set(-5 + i * 4.2, 2.9, 4.56);
      bGroup.add(win);
    }
    [[-4, -2], [3.5, -2.5]].forEach(function (ac) {
      const unit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 1.6), lam(0x8b959c));
      unit.position.set(ac[0], 5.5, ac[1]);
      unit.castShadow = true;
      bGroup.add(unit);
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.15, 10), lam(0x4d565e));
      fan.position.set(ac[0], 6.1, ac[1]);
      bGroup.add(fan);
    });
    const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 12, 6), lam(0x707880));
    conduit.rotation.z = Math.PI / 2;
    conduit.position.set(0, 4.1, 4.62);
    bGroup.add(conduit);
    // Neon sign on the roof edge facing the gate side.
    anim.neonMat = new THREE.MeshBasicMaterial({ map: neonSignTexture() });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(11, 2.4, 0.35),
      [lam(0x22262c), lam(0x22262c), lam(0x22262c), lam(0x22262c), anim.neonMat, lam(0x22262c)]);
    sign.position.set(0, 6.4, 4.4);
    sign.castShadow = true;
    bGroup.add(sign);
    [-4.4, 4.4].forEach(function (px) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.6, 0.25), lam(0x4d565e));
      leg.position.set(px, 5.4, 4.4);
      bGroup.add(leg);
    });
    addObstacle(bx, bz, 7.2, 'landmark', padY);

    // Satellite dishes on concrete pedestals.
    [[cx + 16, cz - 8, 0.7], [cx + 5, cz - 12, 2.2], [cx - 16, cz + 10, 4.0], [cx - 3, cz + 12, 5.3]].forEach(function (cfg) {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.1, 1.7, 8), lam(0x9a958c));
      ped.position.set(cfg[0], padY + 0.85, cfg[1]);
      ped.castShadow = true;
      g.add(ped);
      const dish = new THREE.Mesh(new THREE.SphereGeometry(2.3, 14, 8, 0, Math.PI * 2, 0, 0.85),
        new THREE.MeshLambertMaterial({ color: 0xe8e6e0, flatShading: true, side: THREE.DoubleSide }));
      dish.position.set(cfg[0], padY + 2.1, cfg[1]);
      dish.rotation.set(Math.PI * 0.78, cfg[2], 0);
      dish.castShadow = true;
      g.add(dish);
      addObstacle(cfg[0], cfg[1], 2.1, 'landmark', padY);
    });
    NE.compound = { x: cx, z: cz, halfW: HW, halfD: HD, padY: padY };
  }

  function inCompound(x, z, pad) {
    const c = NE.compound;
    if (!c) return false;
    return Math.abs(x - c.x) < c.halfW + pad && Math.abs(z - c.z) < c.halfD + pad;
  }

  // ---------- compound workers (animated staff patrolling the fence line) ----------

  const WORKER_SHIRTS = [0x3a6ea5, 0x8a4a3a, 0x4a7a52, 0x6e5a8a, 0xb08850, 0x44484e, 0x2e7a7a, 0x9a6a9a];
  let workerParts = null;

  function workerLoopPoints(c) {
    // Perimeter patrol just inside the fence: corners + edge midpoints.
    const ix = c.halfW - 4, iz = c.halfD - 4;
    return [
      { x: c.x - ix, z: c.z - iz }, { x: c.x, z: c.z - iz }, { x: c.x + ix, z: c.z - iz },
      { x: c.x + ix, z: c.z }, { x: c.x + ix, z: c.z + iz }, { x: c.x, z: c.z + iz },
      { x: c.x - ix, z: c.z + iz }, { x: c.x - ix, z: c.z }
    ];
  }

  function buildWorkers(scene) {
    NE.workers = [];
    const c = NE.compound;
    if (!c || !scene) return;
    if (!workerParts) {
      workerParts = {
        torsoGeo: new THREE.BoxGeometry(0.6, 0.85, 0.4),
        headGeo: new THREE.SphereGeometry(0.23, 8, 6),
        limbGeo: new THREE.BoxGeometry(0.16, 0.8, 0.18),
        hatGeo: new THREE.CylinderGeometry(0.26, 0.28, 0.16, 8),
        skin: lam(0xc9a184),
        pants: lam(0x3c4048),
        hat: lam(0xd8c84a)
      };
    }
    const loop = workerLoopPoints(c);
    NE._workerLoop = loop;
    for (let i = 0; i < 8; i++) {
      const shirt = lam(WORKER_SHIRTS[i % WORKER_SHIRTS.length]);
      const wp = i % loop.length;
      const dir = rng() < 0.5 ? 1 : -1;
      const start = loop[wp];
      const speed = 1.1 + rng() * 0.7;
      const phase = rng() * Math.PI * 2;
      const timer = rng() * 3;
      let group = null, armL = null, armR = null, legL = null, legR = null;
      if (CC.NpcCasting && typeof CC.NpcCasting.makeFigure === 'function') {
        const gy = groundY(start.x, start.z);
        group = CC.NpcCasting.makeFigure({
          worldX: start.x, worldZ: start.z,
          x: start.x, y: gy, z: start.z, rotationY: 0,
          role: 'worker', adultOnly: true, name: 'CompoundWorker'
        });
        const stub = function () { return new THREE.Group(); };
        armL = stub(); armR = stub(); legL = stub(); legR = stub();
      } else {
        group = new THREE.Group();
        const torso = new THREE.Mesh(workerParts.torsoGeo, shirt);
        torso.position.y = 1.22; torso.castShadow = true;
        group.add(torso);
        const head = new THREE.Mesh(workerParts.headGeo, workerParts.skin);
        head.position.y = 1.82; head.castShadow = true;
        group.add(head);
        const hat = new THREE.Mesh(workerParts.hatGeo, workerParts.hat);
        hat.position.y = 2.0;
        group.add(hat);
        const mkLimb = function (x, y, mat) {
          const pivot = new THREE.Group();
          pivot.position.set(x, y, 0);
          const m = new THREE.Mesh(workerParts.limbGeo, mat);
          m.position.y = -0.4; m.castShadow = true;
          pivot.add(m); group.add(pivot);
          return pivot;
        };
        armL = mkLimb(-0.38, 1.55, shirt);
        armR = mkLimb(0.38, 1.55, shirt);
        legL = mkLimb(-0.16, 0.82, workerParts.pants);
        legR = mkLimb(0.16, 0.82, workerParts.pants);
      }
      const ent = {
        group: group, armL: armL, armR: armR, legL: legL, legR: legR,
        x: start.x, z: start.z, heading: 0, speed: speed,
        phase: phase, timer: timer, idle: 0,
        wp: wp, dir: dir
      };
      group.traverse(function (o) { o.userData = o.userData || {}; o.userData.dynamic = true; });
      group.position.set(ent.x, groundY(ent.x, ent.z), ent.z);
      scene.add(group);
      NE.workers.push(ent);
    }
  }

  function updateWorkers(dt, px, pz) {
    const loop = NE._workerLoop;
    if (!loop || !NE.workers.length) return;
    for (let wi = 0; wi < NE.workers.length; wi++) {
      const w = NE.workers[wi];
      const dxP = w.x - px, dzP = w.z - pz;
      const vis = (dxP * dxP + dzP * dzP) < 260 * 260;
      if (w.group.visible !== vis) w.group.visible = vis;
      if (!vis) continue;
      let moving = false;
      if (w.idle > 0) {
        w.idle -= dt;
        if (w.idle <= 0) {
          // Head for the next patrol point once the pause ends.
          if (rng() < 0.15) w.dir = -w.dir;
          w.wp = ((w.wp + w.dir) % loop.length + loop.length) % loop.length;
        }
      } else {
        const target = loop[w.wp];
        const dx = target.x - w.x, dz = target.z - w.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.8) {
          w.idle = 0.5 + rng() * 2.5; // brief pause at each patrol point
        } else {
          moving = true;
          const want = Math.atan2(dx, dz);
          let dh = want - w.heading;
          while (dh > Math.PI) dh -= Math.PI * 2;
          while (dh < -Math.PI) dh += Math.PI * 2;
          w.heading += dh * Math.min(1, dt * 4);
          const step = Math.min(dist, w.speed * dt);
          w.x += Math.sin(w.heading) * step;
          w.z += Math.cos(w.heading) * step;
        }
      }
      w.timer += dt;
      w.phase += dt * (moving ? w.speed * 4.2 : 0.8);
      const swing = moving ? Math.sin(w.phase) * 0.55 : Math.sin(w.phase) * 0.06;
      w.armL.rotation.x = swing;
      w.armR.rotation.x = -swing;
      w.legL.rotation.x = -swing;
      w.legR.rotation.x = swing;
      const bob = moving ? Math.abs(Math.sin(w.phase)) * 0.05 : 0;
      w.group.position.set(w.x, groundY(w.x, w.z) + bob, w.z);
      const wAdapter = w.group.userData.modelAdapter;
      if (wAdapter) wAdapter.setSpeed(moving ? w.speed : 0);
      const wRig = w.group.userData.downloadedRig;
      if (wRig) wRig.setMoving(moving);
      // Face the player when they come close.
      const dPlayer = Math.hypot(dxP, dzP);
      let ry = w.heading;
      if (dPlayer < 25 && dPlayer > 0.01) ry = Math.atan2(px - w.x, pz - w.z);
      let dh2 = ry - w.group.rotation.y;
      while (dh2 > Math.PI) dh2 -= Math.PI * 2;
      while (dh2 < -Math.PI) dh2 += Math.PI * 2;
      w.group.rotation.y += dh2 * Math.min(1, dt * 5);
    }
  }

  // ---------- wildlife ----------

  const geoCache = {};
  function unitGeo(key, make) {
    if (!geoCache[key]) geoCache[key] = make();
    return geoCache[key];
  }
  function part(geoKey, make, matColor, x, y, z, sx, sy, sz, parent) {
    const mesh = new THREE.Mesh(unitGeo(geoKey, make), lam(matColor));
    mesh.position.set(x, y, z);
    mesh.scale.set(sx || 1, sy || 1, sz || 1);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }
  const BOX = function () { return new THREE.BoxGeometry(1, 1, 1); };
  const SPH = function () { return new THREE.SphereGeometry(0.5, 7, 5); };
  const CYL = function () { return new THREE.CylinderGeometry(0.5, 0.5, 1, 6); };
  const CONE = function () { return new THREE.ConeGeometry(0.5, 1, 6); };

  function buildAnimal(kind, color) {
    const g = new THREE.Group();
    const head = new THREE.Group();
    const legs = [];
    // Hip-pivot legs with a knee joint, like the town critters: the hip
    // swings from the shoulder/hip, the knee folds during the swing phase.
    const leg = function (x, z, hipY, len) {
      const hip = new THREE.Group();
      hip.position.set(x, hipY, z);
      part('cyl', CYL, color, 0, -len * 0.27, 0, 0.1, len * 0.55, 0.1, hip);
      const knee = new THREE.Group();
      knee.position.set(0, -len * 0.55, 0);
      part('cyl', CYL, color, 0, -len * 0.22, 0, 0.08, len * 0.45, 0.08, knee);
      hip.add(knee);
      g.add(hip);
      legs.push({ hip: hip, knee: knee });
      return hip;
    };
    let tail = null;
    if (kind === 'deer') {
      part('sph', SPH, color, 0, 0.95, 0, 0.62, 0.62, 1.5, g);
      part('cyl', CYL, color, 0, 1.35, 0.72, 0.16, 0.55, 0.16, g);
      head.position.set(0, 1.62, 0.95);
      part('box', BOX, color, 0, 0, 0.1, 0.3, 0.32, 0.55, head);
      [-1, 1].forEach(function (s) {
        const ant = part('cyl', CYL, 0xd8cfc0, s * 0.14, 0.28, -0.05, 0.05, 0.55, 0.05, head);
        ant.rotation.z = s * -0.4;
        const tine = part('cyl', CYL, 0xd8cfc0, s * 0.26, 0.42, 0.05, 0.04, 0.35, 0.04, head);
        tine.rotation.z = s * -0.9;
      });
      g.add(head);
      leg(-0.18, 0.45, 0.85, 0.85); leg(0.18, 0.45, 0.85, 0.85); leg(-0.18, -0.45, 0.85, 0.85); leg(0.18, -0.45, 0.85, 0.85);
      tail = part('cone', CONE, color, 0, 1.05, -0.78, 0.14, 0.35, 0.14, g);
      tail.rotation.x = Math.PI * 0.8;
    } else if (kind === 'boar') {
      part('sph', SPH, color, 0, 0.62, 0, 0.72, 0.68, 1.25, g);
      head.position.set(0, 0.72, 0.68);
      part('box', BOX, color, 0, -0.05, 0.18, 0.4, 0.38, 0.5, head);
      part('cone', CONE, 0xd9a08c, 0, -0.08, 0.48, 0.22, 0.3, 0.22, head).rotation.x = Math.PI / 2;
      [-1, 1].forEach(function (s) {
        const ear = part('cone', CONE, color, s * 0.16, 0.28, -0.05, 0.12, 0.25, 0.05, head);
        ear.rotation.z = s * -0.3;
      });
      g.add(head);
      leg(-0.22, 0.38, 0.45, 0.45); leg(0.22, 0.38, 0.45, 0.45); leg(-0.22, -0.38, 0.45, 0.45); leg(0.22, -0.38, 0.45, 0.45);
      tail = part('cyl', CYL, color, 0, 0.78, -0.62, 0.05, 0.3, 0.05, g);
    } else if (kind === 'fox') {
      part('sph', SPH, color, 0, 0.52, 0, 0.45, 0.45, 1.0, g);
      head.position.set(0, 0.72, 0.58);
      part('cone', CONE, color, 0, -0.02, 0.22, 0.28, 0.5, 0.28, head).rotation.x = Math.PI / 2;
      [-1, 1].forEach(function (s) {
        const ear = part('cone', CONE, color, s * 0.12, 0.22, -0.02, 0.13, 0.3, 0.06, head);
        ear.rotation.z = s * -0.25;
      });
      g.add(head);
      leg(-0.13, 0.3, 0.42, 0.42); leg(0.13, 0.3, 0.42, 0.42); leg(-0.13, -0.3, 0.42, 0.42); leg(0.13, -0.3, 0.42, 0.42);
      tail = part('cone', CONE, 0xe8e0d0, 0, 0.55, -0.58, 0.3, 0.8, 0.3, g);
      tail.rotation.x = Math.PI * 0.75;
    } else if (kind === 'rabbit') {
      part('sph', SPH, color, 0, 0.3, 0, 0.4, 0.38, 0.62, g);
      head.position.set(0, 0.45, 0.3);
      part('sph', SPH, color, 0, 0, 0.05, 0.3, 0.28, 0.32, head);
      [-1, 1].forEach(function (s) {
        const ear = part('box', BOX, color, s * 0.08, 0.28, -0.02, 0.07, 0.42, 0.03, head);
        ear.rotation.z = s * 0.15;
      });
      g.add(head);
      leg(-0.12, 0.22, 0.3, 0.3); leg(0.12, 0.22, 0.3, 0.3);
      leg(-0.16, -0.24, 0.34, 0.34); leg(0.16, -0.24, 0.34, 0.34);
      part('sph', SPH, 0xf2ede2, 0, 0.32, -0.32, 0.16, 0.16, 0.16, g);
    } else if (kind === 'squirrel') {
      part('sph', SPH, color, 0, 0.22, 0, 0.26, 0.26, 0.45, g);
      head.position.set(0, 0.36, 0.24);
      part('sph', SPH, color, 0, 0, 0.03, 0.2, 0.2, 0.22, head);
      [-1, 1].forEach(function (s) {
        part('cone', CONE, color, s * 0.07, 0.16, -0.02, 0.07, 0.18, 0.04, head);
      });
      g.add(head);
      leg(-0.1, 0.14, 0.18, 0.18); leg(0.1, 0.14, 0.18, 0.18);
      leg(-0.1, -0.14, 0.18, 0.18); leg(0.1, -0.14, 0.18, 0.18);
      tail = part('sph', SPH, color, 0, 0.42, -0.28, 0.16, 0.5, 0.16, g);
      tail.rotation.x = 0.5;
    } else if (kind === 'raccoon') {
      part('sph', SPH, color, 0, 0.5, 0, 0.52, 0.5, 0.95, g);
      head.position.set(0, 0.62, 0.5);
      part('sph', SPH, 0xb8b2a4, 0, 0, 0.05, 0.34, 0.32, 0.4, head);
      part('box', BOX, 0x2e2a26, 0, 0.04, 0.22, 0.34, 0.1, 0.1, head); // face mask band
      part('cone', CONE, 0x6e5a4a, 0, -0.04, 0.32, 0.16, 0.3, 0.16, head).rotation.x = Math.PI / 2;
      [-1, 1].forEach(function (s) {
        part('cone', CONE, color, s * 0.13, 0.2, -0.05, 0.11, 0.22, 0.05, head);
      });
      g.add(head);
      leg(-0.16, 0.3, 0.4, 0.4); leg(0.16, 0.3, 0.4, 0.4); leg(-0.16, -0.3, 0.4, 0.4); leg(0.16, -0.3, 0.4, 0.4);
      tail = new THREE.Group();
      tail.position.set(0, 0.55, -0.5);
      for (let i = 0; i < 4; i++) {
        part('cyl', CYL, i % 2 ? 0x4a443c : color, 0, 0, -0.12 - i * 0.16, 0.13 - i * 0.015, 0.18, 0.13 - i * 0.015, tail)
          .rotation.x = Math.PI / 2 - i * 0.18;
      }
      g.add(tail);
    } else if (kind === 'possum') {
      part('sph', SPH, color, 0, 0.42, 0, 0.44, 0.42, 0.85, g);
      head.position.set(0, 0.52, 0.45);
      part('sph', SPH, 0xe8e2d4, 0, 0, 0.05, 0.28, 0.26, 0.34, head);
      part('cone', CONE, 0xc9a0a0, 0, -0.03, 0.3, 0.16, 0.34, 0.16, head).rotation.x = Math.PI / 2;
      [-1, 1].forEach(function (s) {
        const ear = part('sph', SPH, 0xd9b8b0, s * 0.14, 0.16, -0.03, 0.12, 0.14, 0.04, head);
        ear.rotation.z = s * 0.3;
      });
      g.add(head);
      leg(-0.14, 0.26, 0.35, 0.35); leg(0.14, 0.26, 0.35, 0.35); leg(-0.14, -0.26, 0.35, 0.35); leg(0.14, -0.26, 0.35, 0.35);
      tail = new THREE.Group();
      tail.position.set(0, 0.5, -0.45);
      const t1 = part('cyl', CYL, 0xc9a8a0, 0, 0.08, -0.18, 0.045, 0.4, 0.045, tail);
      t1.rotation.x = Math.PI / 2 - 0.5;
      const t2 = part('cyl', CYL, 0xc9a8a0, 0, 0.26, -0.34, 0.04, 0.34, 0.04, tail);
      t2.rotation.x = Math.PI / 2 - 1.1;
      g.add(tail);
    } else { // dog
      part('sph', SPH, color, 0, 0.55, 0, 0.48, 0.48, 1.05, g);
      head.position.set(0, 0.78, 0.55);
      part('box', BOX, color, 0, 0, 0.08, 0.34, 0.34, 0.5, head);
      part('box', BOX, color, 0, -0.06, 0.42, 0.2, 0.2, 0.3, head);
      [-1, 1].forEach(function (s) {
        const ear = part('box', BOX, color, s * 0.2, 0.1, -0.05, 0.08, 0.3, 0.14, head);
        ear.rotation.z = s * 0.35;
      });
      g.add(head);
      leg(-0.15, 0.32, 0.5, 0.5); leg(0.15, 0.32, 0.5, 0.5); leg(-0.15, -0.32, 0.5, 0.5); leg(0.15, -0.32, 0.5, 0.5);
      tail = part('cyl', CYL, color, 0, 0.7, -0.55, 0.07, 0.5, 0.07, g);
      tail.rotation.x = -0.7;
    }
    g.userData.head = head;
    g.userData.legs = legs;
    g.userData.tail = tail;
    // Animated: never let the StaticBatcher merge/freeze these meshes.
    g.traverse(function (o) { o.userData.dynamic = true; });
    return g;
  }

  // 120 procedural animals (deer/fox/rabbit/raccoon/possum/squirrel/dog),
  // all rigged with hip-pivot legs; the only GLB animals in the expansion
  // are the 3 demo deer at the Walmart lot (see buildWildlife).
  const SPECIES = {
    deer: { count: 70, speed: 3.2, hop: 0 },
    fox: { count: 70, speed: 3.8, hop: 0 },
    rabbit: { count: 60, speed: 2.8, hop: 0.16 },
    raccoon: { count: 50, speed: 2.0, hop: 0 },
    possum: { count: 40, speed: 1.6, hop: 0 },
    squirrel: { count: 40, speed: 2.2, hop: 0.05 },
    dog: { count: 40, speed: 2.8, hop: 0 },
    wolf: { count: 16, speed: 3.0, hop: 0 },
    bear: { count: 12, speed: 2.5, hop: 0 },
    moose: { count: 10, speed: 2.0, hop: 0 },
    coyote: { count: 12, speed: 3.2, hop: 0 }
  };
  const DOG_COATS = [0x8a6a45, 0x3a3430, 0xd9c9a8, 0x6e5136, 0xb09a80, 0x4a3b30];

  function nearestTrailPoint(x, z) {
    let best = null;
    NE.trails.forEach(function (trail) {
      trail.points.forEach(function (p) {
        const d = Math.hypot(p.x - x, p.z - z);
        if (!best || d < best.d) best = { x: p.x, z: p.z, d: d, trail: trail };
      });
    });
    return best;
  }

  // GLB species shared with the original landmass animals (AnimalSystem):
  // only the Walmart demo deer use GLB models now (see buildWildlife);
  // every expansion animal is procedural with hip-pivot rigs.
  const NE_TEMPLATES = {};
  let neTplPromise = null;
  function loadNETemplates() {
    if (neTplPromise) return neTplPromise;
    const wanted = ['Stag', 'Wolf'];
    neTplPromise = Promise.all(wanted.map(function (key) {
      return new Promise(function (resolve) {
        const b64 = CC.AnimalAssets && CC.AnimalAssets[key];
        if (!b64 || !THREE.GLTFLoader) { resolve(null); return; }
        try {
          const bin = atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          new THREE.GLTFLoader().parse(bytes.buffer, '', function (gltf) {
            const sc = gltf.scene || new THREE.Group();
            sc.traverse(function (o) {
              if (o.isMesh) {
                o.castShadow = true;
                o.receiveShadow = true;
                if (o.material) {
                  const mats = Array.isArray(o.material) ? o.material : [o.material];
                  mats.forEach(function (m) { m.side = THREE.FrontSide; m.needsUpdate = true; });
                }
              }
            });
            const box = new THREE.Box3().setFromObject(sc);
            const size = new THREE.Vector3(); box.getSize(size);
            const center = new THREE.Vector3(); box.getCenter(center);
            sc.position.sub(center);
            sc.position.y += size.y * 0.5;
            resolve({ key: key, scene: sc, size: size });
          }, function () { resolve(null); });
        } catch (err) { resolve(null); }
      });
    })).then(function (items) {
      items.forEach(function (it) { if (it) NE_TEMPLATES[it.key] = it; });
      return NE_TEMPLATES;
    });
    return neTplPromise;
  }
  function cloneGLB(tpl) {
    // Skinned meshes (the GLB stag) need SkeletonUtils.clone so their body
    // skeletons rebind to the cloned bones instead of collapsing and leaving
    // only the non-skinned antlers visible.
    const root = (THREE.SkeletonUtils && typeof THREE.SkeletonUtils.clone === 'function')
      ? THREE.SkeletonUtils.clone(tpl.scene)
      : tpl.scene.clone(true);
    root.traverse(function (o) {
      if (o.isMesh && o.material) {
        o.material = Array.isArray(o.material) ? o.material.map(function (m) { return m.clone(); }) : o.material.clone();
      }
    });
    return root;
  }
  function attachGLB(ent) {
    const tpl = NE_TEMPLATES[ent.pendingGLB.key];
    if (!tpl) {
      const fb = buildAnimal(ent.kind, ent.color);
      ent.group.add(fb);
      ent.glb = false;
      ent.group.userData.head = fb.userData.head;
      ent.group.userData.legs = fb.userData.legs;
      ent.group.userData.tail = fb.userData.tail;
      return;
    }
    const model = cloneGLB(tpl);
    model.scale.setScalar(ent.pendingGLB.height / Math.max(0.001, tpl.size.y || 1));
    ent.group.add(model);
    ent.glb = true;
  }

  function spawnAnimal(scene, kind, color, nearTrail, variant, opts) {
    let x = 0, z = 0, ok = false;
    if (opts && opts.pos) { x = opts.pos.x; z = opts.pos.z; ok = true; }
    for (let tries = 0; tries < 300 && !ok; tries++) {
      if (nearTrail && NE.trails.length) {
        const tp = nearestTrailPoint(
          CC.C.WORLD.minX + rng() * (CC.C.WORLD.maxX - CC.C.WORLD.minX),
          CC.C.WORLD.minZ + rng() * (CC.C.WORLD.maxZ - CC.C.WORLD.minZ));
        if (!tp) break;
        const a = rng() * Math.PI * 2, r = 5 + rng() * 14;
        x = tp.x + Math.cos(a) * r; z = tp.z + Math.sin(a) * r;
      } else {
        x = -420 + rng() * 1840;
        z = -2350 + rng() * 2740;
      }
      if (!inExpansion(x, z) || !landOK(x, z, 1.6)) continue;
      if (CC.roadClearance && CC.roadClearance(x, z, 1) < 2.5) continue;
      if (trailDist(x, z) < 3.5) continue;
      if (inCompound(x, z, 3)) continue;
      ok = true;
    }
    if (!ok) return null;
    const glbSpec = (opts && opts.glb) ? { key: 'Stag', height: 2.2 }
      : (kind === 'deer' ? { key: 'Stag', height: 2.2 }
        : (kind === 'wolf' ? { key: 'Wolf', height: 1.15 }
          : (kind === 'coyote' ? { key: 'Wolf', height: 0.85 } : null)));
    let modelDesc = null;
    if (!glbSpec && CC.NpcCasting && CC.ModelAdapter && CC.ModelAdapter.templates) {
      if (kind === 'fox') modelDesc = CC.NpcCasting.pickAnimal('fox', x, z);
      else if (kind === 'rabbit') modelDesc = CC.NpcCasting.pickAnimal('rabbit', x, z);
      else if (kind === 'dog') modelDesc = CC.NpcCasting.pickDog(x, z);
    }
    const useModel = !!(glbSpec || modelDesc);
    const group = useModel ? new THREE.Group() : buildAnimal(kind, color);
    const y = groundY(x, z);
    group.position.set(x, y, z);
    scene.add(group);
    const ent = {
      kind: kind, group: group, x: x, z: z, color: color,
      pendingGLB: glbSpec, glb: false, modelAdapter: null,
      publicModelId: modelDesc ? modelDesc.id : null,
      heading: rng() * Math.PI * 2,
      speed: (SPECIES[kind] ? SPECIES[kind].speed : 2.5) * (0.8 + rng() * 0.4),
      mode: 'idle', timer: rng() * 1.5, tx: x, tz: z,
      phase: rng() * Math.PI * 2, animTime: rng() * 10, _acc: 0, _barkCd: 0, _pack: -1,
      homeR: 30 + rng() * 55, hx: x, hz: z
    };
    if (modelDesc) {
      let handle = null;
      try {
        handle = CC.NpcCasting.attachModelAdapterHuman(group, modelDesc, {
          role: kind, modelRole: modelDesc.modelRole || (kind === 'dog' ? 'dog' : kind),
          bottomY: 0, speed: 0
        });
      } catch (err) {
        if (CC.ModelAdapter && CC.ModelAdapter.recordError) CC.ModelAdapter.recordError(err);
      }
      if (handle) {
        ent.modelAdapter = handle;
        ent.glb = true;
        group.userData.publicModelId = modelDesc.id;
      } else {
        const fb = buildAnimal(kind, color);
        group.add(fb);
        group.userData.head = fb.userData.head;
        group.userData.legs = fb.userData.legs;
        group.userData.tail = fb.userData.tail;
      }
    }
    group.rotation.y = ent.heading;
    NE.entities.push(ent);
    return ent;
  }

  function pickWanderTarget(ent) {
    for (let tries = 0; tries < 12; tries++) {
      let tx, tz;
      if (ent.kind === 'dog' && NE.trails.length && rng() < 0.7) {
        const tp = nearestTrailPoint(ent.x + (rng() - 0.5) * 160, ent.z + (rng() - 0.5) * 160);
        if (!tp) continue;
        tx = tp.x; tz = tp.z;
      } else {
        const a = rng() * Math.PI * 2, r = ent.homeR * Math.sqrt(rng());
        tx = ent.hx + Math.cos(a) * r;
        tz = ent.hz + Math.sin(a) * r;
      }
      if (!inExpansion(tx, tz) || !landOK(tx, tz, 1.4)) continue;
      if (CC.roadClearance && CC.roadClearance(tx, tz, 1) < 1.5) continue;
      if (inCompound(tx, tz, 4)) continue;
      ent.tx = tx; ent.tz = tz;
      return;
    }
    ent.tx = ent.hx; ent.tz = ent.hz;
  }

  function updateEntity(ent, dt, playerPos, t) {
    ent._barkCd = Math.max(0, ent._barkCd - dt);
    const dx = ent.tx - ent.x, dz = ent.tz - ent.z;
    const dist = Math.hypot(dx, dz);
    if (ent.mode === 'idle') {
      ent.timer -= dt;
      if (ent.timer <= 0) { pickWanderTarget(ent); ent.mode = 'walk'; }
    } else if (dist < 1.2) {
      ent.mode = 'idle';
      ent.timer = 1 + rng() * 2.5;
      ent.hx = ent.x; ent.hz = ent.z;
    } else {
      const want = Math.atan2(dx, dz);
      let dh = want - ent.heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      ent.heading += dh * Math.min(1, 3 * dt);
      // Don't step onto paved roads (crossing briefly is unavoidable when
      // the target lies beyond one; steer back instead of walking along).
      const stepX = Math.sin(ent.heading) * ent.speed * dt;
      const stepZ = Math.cos(ent.heading) * ent.speed * dt;
      const nx = ent.x + stepX, nz = ent.z + stepZ;
      const onRoadNow = CC.roadClearance && CC.roadClearance(ent.x, ent.z, 0) < 2;
      if (!onRoadNow && CC.roadClearance && CC.roadClearance(nx, nz, 0) < 1.2) {
        ent.mode = 'idle';
        ent.timer = 0.5 + rng() * 1.5;
        ent.hx = ent.x; ent.hz = ent.z;
        pickWanderTarget(ent);
      } else if (inCompound(nx, nz, 1.5) && !inCompound(ent.x, ent.z, 0)) {
        ent.mode = 'idle';
        ent.timer = 0.5 + rng() * 1.5;
        ent.hx = ent.x; ent.hz = ent.z;
        pickWanderTarget(ent);
      } else {
        const rise = Math.abs(groundY(nx, nz) - groundY(ent.x, ent.z));
        if (rise > Math.max(1.4, ent.speed * dt * 2.2)) {
          ent.mode = 'idle';
          ent.timer = 0.5 + rng() * 1.5;
          ent.hx = ent.x; ent.hz = ent.z;
          pickWanderTarget(ent);
        } else {
          ent.x = nx; ent.z = nz;
        }
      }
    }
    // Dogs react to a close player: face them, alert head, occasional bark.
    let alert = false;
    if (ent.kind === 'dog' && playerPos) {
      const pd = Math.hypot(playerPos.x - ent.x, playerPos.z - ent.z);
      if (pd < 16) {
        alert = true;
        const want = Math.atan2(playerPos.x - ent.x, playerPos.z - ent.z);
        let dh = want - ent.heading;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        ent.heading += dh * Math.min(1, 4 * dt);
        if (ent._barkCd <= 0 && CC.Audio && CC.Audio.bark) {
          CC.Audio.bark(Math.max(0.15, 1 - pd / 16));
          ent._barkCd = 3.5;
        }
      }
    }
    // Terrain following + slope alignment.
    let hop = ent.mode === 'walk' ? Math.abs(Math.sin(ent.phase)) * (SPECIES[ent.kind] ? SPECIES[ent.kind].hop : 0) : 0;
    if ((ent.glb || ent.modelAdapter) && ent.mode === 'walk') {
      // Originals' gait: stride bob while moving (excited bounce on alert).
      hop += Math.sin(ent.animTime * 8 + ent.phase) * (alert ? 0.05 : 0.03);
    } else if (!ent.glb && !ent.modelAdapter && ent.mode === 'walk') {
      hop += Math.sin(ent.phase * 2) * 0.025;
    }
    const hC = groundY(ent.x, ent.z);
    const fx = Math.sin(ent.heading), fz = Math.cos(ent.heading);
    const rx2 = Math.cos(ent.heading), rz2 = -Math.sin(ent.heading);
    const hF = groundY(ent.x + fx, ent.z + fz), hB = groundY(ent.x - fx, ent.z - fz);
    const hR = groundY(ent.x + rx2 * 0.5, ent.z + rz2 * 0.5), hL = groundY(ent.x - rx2 * 0.5, ent.z - rz2 * 0.5);
    const pitchT = ent.mode === 'walk' ? U.clamp(-Math.atan2(hF - hB, 2), -0.5, 0.5) : 0;
    const rollT = ent.mode === 'walk' ? U.clamp(Math.atan2(hR - hL, 1), -0.5, 0.5) : 0;
    ent._pitch = U.damp(ent._pitch || 0, pitchT, 6, dt);
    ent._roll = U.damp(ent._roll || 0, rollT, 6, dt);
    ent.animTime += dt;
    ent.phase += dt * (ent.mode === 'walk' ? ent.speed * 2.4 : 1.2);
    ent.group.position.set(ent.x, hC + hop, ent.z);
    ent.group.rotation.order = 'YXZ';
    ent.group.rotation.y = ent.heading;
    ent.group.rotation.x = ent._pitch;
    ent.group.rotation.z = ent._roll;
    const head = ent.group.userData.head;
    if (head) {
      const graze = ent.mode === 'idle' && ent.kind !== 'dog' && ent.kind !== 'rabbit';
      head.rotation.x = U.damp(head.rotation.x, (graze ? 0.55 : alert ? -0.25 : 0), 5, dt);
    }
    const legs = ent.group.userData.legs;
    if (legs && legs.length) {
      // Diagonal-pair gait: FL+HR together, FR+HL opposite; knees fold
      // through the swing-forward half of each stride.
      const gaitOff = [0, Math.PI, Math.PI, 0];
      const walking = ent.mode === 'walk';
      for (let i = 0; i < legs.length; i++) {
        const L = legs[i];
        if (!L || !L.hip) continue;
        const ph = ent.phase + (gaitOff[i % 4] || 0);
        const sw = walking ? Math.sin(ph) * 0.5 : 0;
        L.hip.rotation.x = sw;
        if (L.knee) L.knee.rotation.x = walking ? -Math.max(0, Math.sin(ph)) * 0.55 : 0;
      }
    }
    const tail = ent.group.userData.tail;
    if (tail) tail.rotation.y = Math.sin(t * (ent.kind === 'dog' ? 9 : 2) + ent.phase) * (ent.kind === 'dog' ? (alert ? 0.7 : 0.35) : 0.18);
    if (ent.modelAdapter) ent.modelAdapter.setSpeed(ent.mode === 'walk' ? ent.speed : 0);
  }

  // ---------- build phase ----------

  NE.buildStages = function (scene) {
    const stage = function (name, fn) { return { name: 'ne:' + name, run: fn }; };
    return [
      stage('trailsAndForests', function () { buildTrailsAndForests(scene); }),
      stage('compound', function () { buildCompound(scene); }),
      stage('workers', function () { buildWorkers(scene); }),
      stage('meadowsAndRocks', function () { buildMeadowsAndRocks(scene); }),
      stage('wildlife', function () { buildWildlife(scene); }),
      stage('harborSign', function () {
        if (!CC.buildTheHarborSign) return;
        try {
          NE._harborSign = CC.buildTheHarborSign(scene, function (x, z) { return groundY(x, z); });
        } catch (err) {
          if (window.console) console.warn('[HarborSign] build failed:', err);
        }
      }),
      stage('northAirportWoods', function () {
        try {
          buildNorthAirportWoods(scene);
        } catch (err) {
          if (window.console) console.warn('[NorthAirportWoods] build failed:', err);
        }
      }),
      // Marsh reeds are planted by the PSXGrass coastal foliage system
      // (CC.PSXGrass, built after all scenery in World.init).
      // Raised causeways (with underground-power transformers) first.
      stage('causeways', function () {
        if (!(NE.userCauseways && CC.buildCausewayFromSamples)) return;
        NE.userCauseways.forEach(function (c4) {
          try {
            c4.built = CC.buildCausewayFromSamples(scene, c4.samples, function (x, z) { return groundY(x, z); }, c4.def && c4.def.width);
          } catch (err) {
            if (window.console) console.warn('[Causeway] build failed:', err);
          }
        });
      }),
      // Beach scene along the causeways (isolated: never blocks the above).
      stage('beachScene', function () {
        try {
          buildBeachScene(scene);
        } catch (err) {
          if (window.console) console.warn('[Beach] build failed:', err);
        }
      }),
      // Final sweep after every vegetation source has queued its instances and
      // all roads/lots are in the scene; runs before World.init flushes the
      // vegetation and rock batches.
      stage('clearRoadside', function () { clearRoadsideTreesAndRocks(scene); })
    ];
  };

  NE.build = function (scene) {
    if (NE.ready || !scene) return;
    NE.ready = true;
    try {
      const stages = NE.buildStages(scene);
      if (CC.runStagesSync) CC.runStagesSync(stages);
      else for (let i = 0; i < stages.length; i++) stages[i].run();
    } catch (err) {
      if (window.console) console.warn('[NortheastExpansion] build failed:', err);
    }
  };

  // Final sweep before the vegetation/rock flush: drop any queued tree,
  // bush or rock instance (and its collision obstacle) that sits on a
  // roadway, on the new garage road, or on a dirt trail.
  function clearRoadsideTreesAndRocks(scene) {
    // Collect up-to-date parking/paved footprints after all structures exist.
    if (CC.refreshPavedFootprints) CC.refreshPavedFootprints(scene || null);
    const roadBad = function (x, z) {
      if (inExpansion(x, z) && onSand(x, z)) return true;
      if (CC.roadClearance && CC.roadClearance(x, z, 0) < 4.0) return true;
      if (CC.pointInPaved && CC.pointInPaved(x, z, 0.5)) return true;
      if (CC.isOilRefineryClearZone && CC.isOilRefineryClearZone(x, z, 0.35)) return true;
      if (nearGarageRoad(x, z, 6)) return true;
      if (NE.trails && NE.trails.length && trailDist(x, z) < 4.5) return true;
      return false;
    };
    let removed = 0;
    [CC.AssetVegetation, CC.AssetRocks].forEach(function (sys) {
      if (!sys || !sys.queues) return;
      Object.keys(sys.queues).forEach(function (name) {
        const q = sys.queues[name];
        const kept = q.filter(function (it) { return !roadBad(it.x, it.z); });
        removed += q.length - kept.length;
        sys.queues[name] = kept;
      });
    });
    if (CC.World && CC.World.obstacles) {
      const before = CC.World.obstacles.length;
      CC.World.obstacles = CC.World.obstacles.filter(function (o) {
        if (!/tree|rock|boulder|pine|oak|birch|palm|map edit tree/i.test(o.type || '')) return true;
        return !roadBad(o.x, o.z);
      });
      removed += before - CC.World.obstacles.length;
    }
    // Also remove procedural tree groups placed directly into the scene
    // (e.g. beach palms) if a later-built road or paved lot landed under one.
    if (scene && scene.traverse) {
      const doomed = [];
      scene.traverse(function (o) {
        if (!o || !o.userData || !o.userData.sceneryTree) return;
        if (roadBad(o.userData.treeX, o.userData.treeZ)) doomed.push(o);
      });
      doomed.forEach(function (o) {
        if (o.parent) o.parent.remove(o);
        removed++;
      });
    }
    NE._roadsideCleared = (NE._roadsideCleared || 0) + removed;
    return removed;
  }

  // ============ BEACH SCENE ALONG COASTAL CAUSEWAY ============
  // Resamples each detected causeway (NE.userCauseways from prepare(), the
  // same roads built as raised causeways) at 3 m arc-length steps, then:
  //  - sand shelf 10-30 m wide with an irregular shoreline on the water
  //    side (dry crest raised ~1 m above the wave crests so the sea never
  //    shows through it, outer edge diving below the waterline)
  //  - dunes + driftwood, umbrella/chair/towel clusters, beachballs,
  //    trash cans, coolers, bags every ~12 m on dry ground only
  //  - NO parking areas (removed): wide open beach for ATV riding etc.
  //  - regular trees (oak/pine/birch) on BOTH sides every ~12 m, off the deck
  //  - beach-strolling patrons + dogs (via NPCSystem.spawnBeachPedestrian)
  //  - 24 animated seagulls (updated inside NE.update below)
  // Nothing is placed on the road deck itself.

  function buildBeachScene(scene) {
    const isWet = function (x, z) {
      return CC.coast.isWater(x, z) ||
        (CC.RetroWater && CC.RetroWater.gridSeaAt && CC.RetroWater.gridSeaAt(x, z));
    };
    const normPts = function (rd) {
      return (rd.points || []).map(function (p) {
        return Array.isArray(p) ? { x: p[0], z: p[1] } : { x: p.x, z: p.z };
      }).filter(function (p) { return isFinite(p.x) && isFinite(p.z); });
    };
    // Same source of truth as the raised causeway build.
    let defs = [];
    if (NE.userCauseways && NE.userCauseways.length) {
      defs = NE.userCauseways.map(function (c) { return c.def; });
    }
    if (CC.detectCausewayRoads) {
      CC.detectCausewayRoads(CC.roadDefs || [], isWet).forEach(function (d) {
        if (defs.indexOf(d) < 0) defs.push(d);
      });
    }
    (CC.roadDefs || []).forEach(function (rd) {
      if (rd && rd.points && /coast|causeway/i.test(rd.name || '') && defs.indexOf(rd) < 0) defs.push(rd);
    });
    // Fallback: any long paved NE road hugging the shore (60%+ of samples
    // within 30 m of water) gets the beach even if causeway detection misses it.
    (CC.roadDefs || []).forEach(function (rd) {
      if (!rd || !rd.points || rd.type !== 'paved' || defs.indexOf(rd) >= 0) return;
      const pts = normPts(rd);
      if (pts.length < 2) return;
      let len = 0;
      for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      if (len < 300 || !pts.some(function (p) { return inExpansion(p.x, p.z); })) return;
      let tot = 0, near = 0;
      for (let i = 1; i < pts.length; i++) {
        const sl = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
        const steps = Math.max(1, Math.round(sl / 10));
        for (let s2 = 0; s2 < steps; s2++) {
          const t = s2 / steps;
          const sx = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t;
          const sz = pts[i - 1].z + (pts[i].z - pts[i - 1].z) * t;
          tot++;
          if (isWet(sx, sz) || isWet(sx + 30, sz) || isWet(sx - 30, sz) || isWet(sx, sz + 30) || isWet(sx, sz - 30)) near++;
        }
      }
      if (tot && near / tot >= 0.6) defs.push(rd);
    });
    defs = defs.filter(function (rd) {
      return normPts(rd).some(function (p) { return inExpansion(p.x, p.z); });
    });
    if (!defs.length) {
      if (window.console) console.warn('[Beach] no causeway roads detected, beach skipped');
      return;
    }

    const seaY = (C && typeof C.SEA_LEVEL === 'number') ? C.SEA_LEVEL : 0;
    // Visible beach height: natural ground where dry, else a shelf just
    // above the waterline so the extension reads over the ocean.
    const shelfY = function (x, z) { return Math.max(groundY(x, z), seaY + 0.5); };
    const rngB = CC.rng ? CC.rng(777) : Math.random;
    NE._beachRng = rngB;
    // Cross-section profile (fraction of width -> height relative to sea
    // level). The dry crest sits ~1 m up (well above the PSX wave crests),
    // then slopes beneath the waterline at the outer edge so the visible
    // shoreline forms a natural irregular curve. Shared by the ribbon mesh,
    // dune placement and CC.beachSurfaceAt().
    const XS_FRAC = [0, 0.22, 0.5, 0.72, 0.88, 1.0];
    const XS_H = [1.0, 0.96, 0.84, 0.62, 0.28, -1.5];
    const profileAt = function (f) {
      f = Math.max(0, Math.min(1, f));
      for (let i = 1; i < XS_FRAC.length; i++) {
        if (f <= XS_FRAC[i]) {
          const t = (f - XS_FRAC[i - 1]) / (XS_FRAC[i] - XS_FRAC[i - 1]);
          return XS_H[i - 1] + (XS_H[i] - XS_H[i - 1]) * t;
        }
      }
      return XS_H[XS_H.length - 1];
    };
    // Default no-op surface query until the ribbon stations are hashed below.
    CC.beachSurfaceAt = function () { return -Infinity; };

    function resample(pts, step) {
      const out = [];
      let total = 0;
      for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      if (!total) return out;
      let seg = 1, segAcc = 0;
      const segLen = function (i) { return Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); };
      for (let s = 0; s <= total; s += step) {
        while (seg < pts.length - 1 && segAcc + segLen(seg) < s) segAcc += segLen(seg++);
        const sl = segLen(seg) || 1;
        const t = Math.max(0, Math.min(1, (s - segAcc) / sl));
        const x = pts[seg - 1].x + (pts[seg].x - pts[seg - 1].x) * t;
        const z = pts[seg - 1].z + (pts[seg].z - pts[seg - 1].z) * t;
        const dx = (pts[seg].x - pts[seg - 1].x) / sl;
        const dz = (pts[seg].z - pts[seg - 1].z) / sl;
        out.push({ x: x, z: z, dx: dx, dz: dz, nx: -dz, nz: dx, s: s });
      }
      return out;
    }

    const sandTex = CC.TextureGenerator && CC.TextureGenerator.sand
      ? CC.TextureGenerator.sand() : null;
    const sandMat = new THREE.MeshLambertMaterial({
      color: 0xffffff, map: sandTex, flatShading: true, side: THREE.DoubleSide
    });
    const duneMat = new THREE.MeshLambertMaterial({
      color: 0xf2e6cc, map: sandTex, flatShading: true
    });
    const palmTrunkMat = lam(0x8b7355);
    const palmFrondMat = lam(0x2d5a27);
    const towelMat = lam(0x66aaff);
    const trashcanMat = lam(0x556677);
    const logMat = lam(0x5d4a37);
    const coolerMat = lam(0xffffff);
    const bagMat = lam(0xff69b4);

    // Dune warning sign face: "KEEP OFF THE DUNES / $500 FINE".
    const duneSignTex = (function () {
      const c = document.createElement('canvas');
      c.width = 320; c.height = 200;
      const g = c.getContext('2d');
      g.fillStyle = '#efe6cf'; g.fillRect(0, 0, 320, 200);
      g.strokeStyle = '#4a3521'; g.lineWidth = 10; g.strokeRect(8, 8, 304, 184);
      g.fillStyle = '#3a2a18';
      g.textAlign = 'center';
      g.font = 'bold 38px Arial';
      g.fillText('KEEP OFF', 160, 70);
      g.fillText('THE DUNES', 160, 112);
      g.fillStyle = '#8c2f1f';
      g.font = 'bold 36px Arial';
      g.fillText('$500 FINE', 160, 164);
      const tex = new THREE.CanvasTexture(c);
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearFilter;
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    })();
    const duneSignMat = CC.blankBackSignMaterial
      ? CC.blankBackSignMaterial(new THREE.MeshLambertMaterial({ map: duneSignTex }))
      : new THREE.MeshLambertMaterial({ map: duneSignTex, side: THREE.DoubleSide });
    const duneSignWood = lam(0x7a5a3a);
    // Shell scatter: three low-poly shapes, per-instance colours.
    const shellPalette = [0xf2e8d8, 0xe8c9b0, 0xf0d9b0, 0xd8b28f, 0xe6d5c4, 0xe8a98f, 0xc9b7a2, 0xf4ede2];
    const shellInst = [[], [], []];
    const beachStations = [];
    let shells = 0, duneSigns = 0;

    const canQueueTrees = CC.AssetVegetation && CC.AssetVegetation.available !== false && CC.AssetVegetation.queue;
    const allSpaced = [];
    let sandPatches = 0, dunes = 0, clusters = 0, lots = 0, palms = 0;

    defs.forEach(function (rd) {
      const spaced = resample(normPts(rd), 3);
      if (spaced.length < 4) return;
      spaced.forEach(function (p) { allSpaced.push(p); });
      const roadHW = Math.max(4.5, (rd.width || 9) / 2);
      const beachStart = roadHW + 1.5;
      const far = roadHW + 8;
      // Raw ocean side per station, then majority-filter and gap-fill so the
      // beach runs continuously along the whole coastline instead of
      // vanishing in pockets where both sides read as wet.
      let oceanSides = spaced.map(function (p) {
        const leftWet = isWet(p.x + p.nx * far, p.z + p.nz * far);
        const rightWet = isWet(p.x - p.nx * far, p.z - p.nz * far);
        let side = leftWet && !rightWet ? 1 : (rightWet && !leftWet ? -1 : 0);
        if (!side && CC.coast.distanceToWater) {
          const dL = CC.coast.distanceToWater(p.x + p.nx * far, p.z + p.nz * far);
          const dR = CC.coast.distanceToWater(p.x - p.nx * far, p.z - p.nz * far);
          if (Math.min(dL, dR) < 45) side = dL <= dR ? 1 : -1;
        }
        return side;
      });
      oceanSides = oceanSides.map(function (side, i) {
        let l = 0, r = 0;
        for (let k = Math.max(0, i - 3); k <= Math.min(oceanSides.length - 1, i + 3); k++) {
          if (oceanSides[k] === 1) l++; else if (oceanSides[k] === -1) r++;
        }
        return l > r ? 1 : (r > l ? -1 : side);
      });
      {
        let last = 0;
        for (let i = 0; i < oceanSides.length; i++) {
          if (oceanSides[i]) last = oceanSides[i];
          else if (last) oceanSides[i] = last;
        }
        last = 0;
        for (let i = oceanSides.length - 1; i >= 0; i--) {
          if (oceanSides[i]) last = oceanSides[i];
          else if (last) oceanSides[i] = last;
        }
      }

      // Irregular 10-30 m beach width: smooth multi-frequency variation along
      // the road plus a short-wavelength wiggle for the shoreline.
      const beachPhase = rngB() * Math.PI * 2;
      const widthAt = function (st) {
        const n = 0.5 + 0.5 * (
          0.42 * Math.sin(st * 0.038 + beachPhase) +
          0.30 * Math.sin(st * 0.093 + beachPhase * 2.1) +
          0.20 * Math.sin(st * 0.21 + beachPhase * 3.7) +
          0.08 * Math.sin(st * 0.63 + beachPhase * 5.3));
        const wiggle = 1.1 * Math.sin(st * 0.47 + beachPhase * 4.0) + 0.6 * Math.sin(st * 1.13 + beachPhase);
        return Math.max(9, Math.min(31, 10 + 20 * n + wiggle));
      };
      // Beach surface height at an offset from the road for one station.
      const sandTopAt = function (p, side, off) {
        const ext = widthAt(p.s);
        const f = (off - beachStart) / Math.max(1, ext);
        const x = p.x + p.nx * side * off, z = p.z + p.nz * side * off;
        return Math.max(groundY(x, z), seaY + profileAt(f));
      };
      // Record the ribbon stations so CC.beachSurfaceAt() can answer
      // arbitrary (x, z) height queries after the beach is built.
      spaced.forEach(function (p2, idx2) {
        const side2 = oceanSides[idx2];
        if (!side2) return;
        beachStations.push({
          x: p2.x, z: p2.z, nx: p2.nx, nz: p2.nz, dx: p2.dx, dz: p2.dz,
          side: side2, ext: widthAt(p2.s), beachStart: beachStart
        });
      });

      // Draped beach ribbon: 6-column sand sheet from the road edge out to
      // the irregular 10-30 m shoreline, dry crest raised above the waves
      // and outer edge dipping under the waterline.
      {
        const NC = XS_FRAC.length;
        const verts = [], uvs = [], indices = [];
        let rowStart = -1, rowSide = 0;
        const pushRow = function (p, side) {
          const ext = widthAt(p.s);
          XS_FRAC.forEach(function (f, ci) {
            const off = beachStart + ext * f;
            const x = p.x + p.nx * side * off, z = p.z + p.nz * side * off;
            const y = Math.max(groundY(x, z), seaY + XS_H[ci]) + 0.03;
            verts.push(x, y, z);
            uvs.push(f * ext / 8, p.s / 8);
          });
        };
        spaced.forEach(function (p, idx) {
          const side = oceanSides[idx];
          if (!side || side !== rowSide) {
            rowSide = side;
            if (!side) { rowStart = -1; return; }
            pushRow(p, side);
            rowStart = verts.length / 3 - NC;
            return;
          }
          pushRow(p, side);
          const a = rowStart, b = a + NC;
          for (let k = 0; k < NC - 1; k++) indices.push(a + k, b + k, a + k + 1, b + k, b + k + 1, a + k + 1);
          rowStart = b;
          sandPatches++;
        });
        if (indices.length) {
          const bg = new THREE.BufferGeometry();
          bg.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
          bg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
          bg.setIndex(indices);
          bg.computeVertexNormals();
          const ribbon = new THREE.Mesh(bg, sandMat);
          ribbon.receiveShadow = true;
          scene.add(ribbon);
        }
      }

      spaced.forEach(function (p, idx) {
        const oceanSide = oceanSides[idx];
        const ext = widthAt(p.s);

        // --- dunes along the road edge, with warning signs ---
        if (oceanSide && idx % 2 === 0 && rngB() < 0.62) {
          const off = beachStart + 0.8 + rngB() * Math.min(5.5, Math.max(1.5, ext * 0.3));
          const gx = p.x + p.nx * oceanSide * off + (rngB() - 0.5) * 3;
          const gz = p.z + p.nz * oceanSide * off + (rngB() - 0.5) * 3;
          if (!(CC.inRiverPortZone && CC.inRiverPortZone(gx, gz, 3))) {
            const gy = sandTopAt(p, oceanSide, off) - 0.03;
            const ds = 2 + rngB() * 3, dh = 1 + rngB() * 1.8;
            const dune = new THREE.Mesh(new THREE.ConeGeometry(ds, dh, 7), duneMat);
            dune.position.set(gx, gy + dh / 2 - 0.1, gz);
            dune.castShadow = true;
            scene.add(dune);
            addObstacle(gx, gz, ds * 0.6, 'dune', gy);
            // Walkable: stamp the mound into the ground overlay so
            // pedestrians and wildlife stand on the sand, not inside it.
            if (CC.duneGroundAdd) CC.duneGroundAdd(gx, gz, ds, gy, gy + dh - 0.1);
            // "KEEP OFF THE DUNES / $500 FINE" sign beside every ~4th dune,
            // planted on the road side and facing the road.
            if (idx % 12 === 0) {
              const sOff = Math.max(beachStart + 0.35, off - ds * 0.7 - 1.2);
              const sx = p.x + p.nx * oceanSide * sOff, sz = p.z + p.nz * oceanSide * sOff;
              const sy = sandTopAt(p, oceanSide, sOff) - 0.03;
              const sign = new THREE.Group();
              const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 0.12), duneSignWood);
              post.position.y = 0.75; post.castShadow = true; sign.add(post);
              const board = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.94), duneSignMat);
              board.position.y = 1.38; board.castShadow = true; sign.add(board);
              sign.position.set(sx, sy, sz);
              sign.rotation.y = Math.atan2(-p.nx * oceanSide, -p.nz * oceanSide);
              scene.add(sign);
              addObstacle(sx, sz, 0.35, 'sign', sy);
              duneSigns++;
            }
            dunes++;
          }
        }

        // --- shells scattered from the water's edge back 10 m up the sand ---
        if (oceanSide && rngB() < 0.9) {
          const waterFrac = 0.9;
          const bandLo = Math.max(0.18, waterFrac - 10 / Math.max(1, ext));
          const nShells = 2 + Math.floor(rngB() * 3);
          for (let si = 0; si < nShells; si++) {
            const frac = bandLo + rngB() * (0.95 - bandLo);
            const off = beachStart + ext * frac;
            const along = (rngB() - 0.5) * 3.2;
            const sx = p.x + p.nx * oceanSide * off + p.dx * along;
            const sz = p.z + p.nz * oceanSide * off + p.dz * along;
            const sy = sandTopAt(p, oceanSide, off) - 0.03;
            const kind = Math.floor(rngB() * 3);
            const size = 0.9 + rngB() * 0.9;
            shellInst[kind].push({
              x: sx, y: sy + 0.01, z: sz,
              sx: 0.13 * size, sy: (0.06 + rngB() * 0.03) * size, sz: 0.16 * size,
              yaw: rngB() * Math.PI * 2, pitch: (rngB() - 0.5) * 0.25,
              color: shellPalette[Math.floor(rngB() * shellPalette.length)]
            });
          }
        }

        // --- driftwood near the outer edge ---
        if (oceanSide && idx % 6 === 0 && rngB() < 0.4) {
          const off = beachStart + Math.max(3, ext - 2 - rngB() * 4);
          const gx = p.x + p.nx * oceanSide * off + (rngB() - 0.5) * 5;
          const gz = p.z + p.nz * oceanSide * off + (rngB() - 0.5) * 5;
          const gy = sandTopAt(p, oceanSide, off) - 0.03;
          const log = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 2 + rngB() * 2, 6), logMat);
          log.position.set(gx, gy + 0.25, gz);
          log.rotation.set((rngB() - 0.5) * 0.3, rngB() * Math.PI, Math.PI / 2 + (rngB() - 0.5) * 0.4);
          log.castShadow = true;
          scene.add(log);
        }

        // --- small beach items on DRY sand only (towels, coolers, bags,
        //     trash cans near the road). No umbrellas, chairs, beachballs
        //     or volleyball nets: they all ended up standing in the water.
        if (oceanSide && idx % 4 === 2 && rngB() < 0.9) {
          const frac = 0.12 + rngB() * 0.45;
          const off = beachStart + ext * frac;
          const px0 = p.x + p.nx * oceanSide * off;
          const pz0 = p.z + p.nz * oceanSide * off;
          const sandY = sandTopAt(p, oceanSide, off) - 0.03;
          if (sandY > seaY + 0.5) {
            const towelCount = 1 + Math.floor(rngB() * 2);
            for (let t = 0; t < towelCount; t++) {
              const tx2 = px0 + (rngB() - 0.5) * 2.5, tz2 = pz0 + (rngB() - 0.5) * 2.5;
              const towel = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.9), towelMat);
              towel.position.set(tx2, sandY + 0.08, tz2);
              towel.rotation.y = rngB() * Math.PI * 2;
              towel.castShadow = true;
              scene.add(towel);
            }
            if (rngB() < 0.35) {
              const cx2 = px0 + (rngB() - 0.5) * 2, cz2 = pz0 + (rngB() - 0.5) * 2;
              const cooler = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.5), coolerMat);
              cooler.position.set(cx2, sandY + 0.25, cz2);
              cooler.rotation.y = rngB() * Math.PI * 2;
              cooler.castShadow = true;
              scene.add(cooler);
            }
            if (rngB() < 0.45) {
              const bx2 = px0 + (rngB() - 0.5) * 1.5, bz2 = pz0 + (rngB() - 0.5) * 1.5;
              const bag = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.6), bagMat);
              bag.position.set(bx2, sandY + 0.2, bz2);
              bag.rotation.y = rngB() * Math.PI * 2;
              bag.castShadow = true;
              scene.add(bag);
            }
            if (rngB() < 0.7) {
              const canX = px0 + (rngB() - 0.5) * 3, canZ = pz0 + (rngB() - 0.5) * 3;
              if (!(CC.roadClearance && CC.roadClearance(canX, canZ, 0) < 0.8)) {
                const can = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 1.1, 8), trashcanMat);
                can.position.set(canX, sandY + 0.55, canZ);
                can.castShadow = true;
                scene.add(can);
                addObstacle(canX, canZ, 0.45, 'trashcan', sandY);
              }
            }
            clusters++;
          }
        }

        // --- regular trees both sides every ~12 m (never on the deck) ---
        if (idx % 4 === 0) {
          [-1, 1].forEach(function (side) {
            const off = roadHW + 3.5 + rngB() * 4;
            const gx = p.x + p.nx * side * off + (rngB() - 0.5) * 2;
            const gz = p.z + p.nz * side * off + (rngB() - 0.5) * 2;
            // Never place a tree on any roadway (another road, or the bare
            // shoulder/bridge approach this station sits beside), a paved lot,
            // or the refinery service corridor.
            if (CC.roadClearance && CC.roadClearance(gx, gz, 0) < 1.5) return;
            if (CC.pointInPaved && CC.pointInPaved(gx, gz, 1.3)) return;
            if (CC.isOilRefineryClearZone && CC.isOilRefineryClearZone(gx, gz, 1.0)) return;
            const onOcean = oceanSide === side;
            const gy = onOcean
              ? sandTopAt(p, side, off)
              : Math.max(groundY(gx, gz), seaY + 0.2);
            const rollT = rngB();
            const modelT = rollT < 0.55 ? 'oak' : (rollT < 0.8 ? 'pine' : 'birch');
            const sT = 0.9 + rngB() * 0.6;
            if (canQueueTrees) {
              if (!CC.AssetVegetation.queue(modelT, gx, gy, gz, sT, rngB() * Math.PI * 2)) return;
            } else {
              const tree = new THREE.Group();
              const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 2.4, 6), palmTrunkMat);
              trunk.position.y = 1.2;
              trunk.castShadow = true;
              tree.add(trunk);
              if (modelT === 'pine') {
                for (let ci = 0; ci < 3; ci++) {
                  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.7 - ci * 0.4, 2.2, 6), palmFrondMat);
                  cone.position.y = 2.8 + ci * 1.1;
                  cone.castShadow = true;
                  tree.add(cone);
                }
              } else {
                const c1 = new THREE.Mesh(new THREE.SphereGeometry(1.7, 7, 5), palmFrondMat);
                c1.position.y = 3.4; c1.castShadow = true;
                tree.add(c1);
                const c2 = new THREE.Mesh(new THREE.SphereGeometry(1.2, 6, 5), palmFrondMat);
                c2.position.set(0.9, 4.2, 0.4); c2.castShadow = true;
                tree.add(c2);
              }
              tree.position.set(gx, gy, gz);
              tree.scale.setScalar(sT);
              scene.add(tree);
            }
            addObstacle(gx, gz, 0.7, 'tree', gy);
            palms++;
          });
        }

        // --- beach people + dogs on the dry sand (sparse: ~120 m apart) ---
        // The expansion beach used to spawn 1-3 walkers plus dogs every ~51 m
        // (about 100 extra rigged pedestrians). Keep a light, readable beach
        // presence without loading down the frame rate.
        if (oceanSide && idx % 41 === 13 && CC.NPCSystem && CC.NPCSystem.spawnBeachPedestrian) {
          const frac = 0.15 + rngB() * 0.5;
          const off = beachStart + ext * frac;
          const bx = p.x + p.nx * oceanSide * off + (rngB() - 0.5) * 4;
          const bz = p.z + p.nz * oceanSide * off + (rngB() - 0.5) * 4;
          const by = sandTopAt(p, oceanSide, off) - 0.03;
          const ped = CC.NPCSystem.spawnBeachPedestrian(scene, bx, bz, by, 22, null, null);
          if (ped && rngB() < 0.22) {
            CC.NPCSystem.spawnBeachPedestrian(scene,
              ped.position.x + 1.2, ped.position.z + 0.8, ped.deckY, 0, 'dog', ped);
          }
        }

      });
    });

    // --- instanced shells (three shapes, per-instance colours) ---
    {
      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      const geos = [
        new THREE.SphereGeometry(1, 7, 4, 0, Math.PI),   // scallop fan
        new THREE.ConeGeometry(0.75, 1.8, 5),            // spiral shell
        new THREE.DodecahedronGeometry(0.85, 0)          // clam
      ];
      const shellMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
      geos.forEach(function (geo, gi) {
        const list = shellInst[gi];
        if (!list.length) return;
        const mesh = new THREE.InstancedMesh(geo, shellMat, list.length);
        list.forEach(function (c, i) {
          dummy.position.set(c.x, c.y + c.sy * 0.5, c.z);
          dummy.rotation.set(c.pitch, c.yaw, 0);
          dummy.scale.set(c.sx, c.sy, c.sz);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          col.setHex(c.color);
          mesh.setColorAt(i, col);
        });
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        scene.add(mesh);
        shells += list.length;
      });
    }
    // --- beach surface queries (PSXGrass + ground-aware placement) ---
    // Spatial hash of the ribbon stations, 24 m cells. Within a station's
    // beach band the surface is the higher of the terrain and the sand shelf
    // profile (matching the draped ribbon + 0.03 offset).
    {
      const CELL = 24;
      const hash = new Map();
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      beachStations.forEach(function (st) {
        if (st.x < minX) minX = st.x;
        if (st.x > maxX) maxX = st.x;
        if (st.z < minZ) minZ = st.z;
        if (st.z > maxZ) maxZ = st.z;
        const cx = Math.floor(st.x / CELL), cz = Math.floor(st.z / CELL);
        const key = (cx + 100) * 1000 + (cz + 100);
        let arr = hash.get(key);
        if (!arr) { arr = []; hash.set(key, arr); }
        arr.push(st);
      });
      CC.beachSurfaceAt = function (x, z, baseY) {
        if (!beachStations.length) return -Infinity;
        if (x < minX - 40 || x > maxX + 40 || z < minZ - 40 || z > maxZ + 40) return -Infinity;
        const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
        let best = null, bestAlong = 2.2;
        for (let gx = cx - 2; gx <= cx + 2; gx++) {
          for (let gz = cz - 2; gz <= cz + 2; gz++) {
            const arr = hash.get((gx + 100) * 1000 + (gz + 100));
            if (!arr) continue;
            for (let i = 0; i < arr.length; i++) {
              const st = arr[i];
              const wx = x - st.x, wz = z - st.z;
              const off = (wx * st.nx + wz * st.nz) * st.side;
              if (off < st.beachStart - 0.5 || off > st.beachStart + st.ext + 1.0) continue;
              const along = Math.abs(wx * st.dx + wz * st.dz);
              if (along < bestAlong) { bestAlong = along; best = st; }
            }
          }
        }
        if (!best) return -Infinity;
        const wx = x - best.x, wz = z - best.z;
        const off = (wx * best.nx + wz * best.nz) * best.side;
        const f = (off - best.beachStart) / Math.max(1, best.ext);
        const shelf = seaY + profileAt(f);
        const base = baseY != null ? baseY : groundY(x, z);
        return Math.max(base, shelf) + 0.03;
      };
      NE._beachStations = beachStations.length;
      // Beach pedestrians were constructed before CC.beachSurfaceAt was
      // populated; snap their initial height onto the finished sand shelf so
      // distant walkers aren't left sunk until their first AI update.
      if (CC.NPCSystem && CC.NPCSystem.pedestrians) {
        const peds = CC.NPCSystem.pedestrians;
        for (let pi = 0; pi < peds.length; pi++) {
          const p = peds[pi];
          if (!p || !p.beachShelf || !p.position) continue;
          const bx = p.position.x, bz = p.position.z;
          const base = CC.getSurfaceHeight
            ? CC.getSurfaceHeight(bx, bz, { mode: 'pedestrian' })
            : CC.heightAt(bx, bz);
          const shelf = CC.beachSurfaceAt(bx, bz, base);
          p.position.y = (isFinite(shelf) && shelf > -1e6 ? Math.max(base, shelf) : base) +
            (p.deckOffset || 0) + (p.footOffset || 0);
          if (p.group) p.group.position.copy(p.position);
        }
      }
    }

    // --- seagulls over the beach ---
    NE.seagulls = [];
    if (allSpaced.length) {
      const gullBody = lam(0xffffff);
      const gullWingM = lam(0xe8e8e8);
      for (let g = 0; g < 24; g++) {
        const home = allSpaced[Math.floor(rngB() * allSpaced.length)];
        const gull = {
          pos: new THREE.Vector3(home.x + (rngB() - 0.5) * 40, 26 + rngB() * 22, home.z + (rngB() - 0.5) * 40),
          vel: new THREE.Vector3((rngB() - 0.5) * 8, (rngB() - 0.5) * 1.5, (rngB() - 0.5) * 8),
          group: new THREE.Group(),
          wingAngle: rngB() * Math.PI * 2,
          homePts: allSpaced,
          modelAdapter: null
        };
        if (CC.NpcCasting) {
          try {
            const gDesc = CC.NpcCasting.pickAnimal('gull', home.x, home.z);
            if (gDesc) {
              const gHandle = CC.NpcCasting.attachModelAdapterHuman(gull.group, gDesc, {
                role: 'gull', modelRole: 'gull',
                entity: { position: gull.group.position }, bottomY: 0, speed: 1.5
              });
              if (gHandle) {
                gull.modelAdapter = gHandle;
                gull.group.userData.publicModelId = gDesc.id;
                gHandle.setSpeed(1.5);
              }
            }
          } catch (err) {
            if (CC.ModelAdapter && CC.ModelAdapter.recordError) CC.ModelAdapter.recordError(err);
          }
        }
        if (!gull.modelAdapter) {
          const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 6, 4), gullBody);
          body.scale.set(1.5, 0.6, 0.6);
          gull.group.add(body);
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 5, 4), gullBody);
          head.position.set(0.5, 0.1, 0);
          gull.group.add(head);
          const beak = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3, 4), lam(0xffcc00));
          beak.rotation.x = -Math.PI / 2;
          beak.position.set(0.68, 0.1, 0);
          gull.group.add(beak);
          gull.wingL = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.5), gullWingM);
          gull.wingL.position.set(-0.1, 0.05, 0.4);
          gull.group.add(gull.wingL);
          gull.wingR = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.5), gullWingM);
          gull.wingR.position.set(-0.1, 0.05, -0.4);
          gull.wingR.rotation.y = Math.PI;
          gull.group.add(gull.wingR);
        }
        gull.group.position.copy(gull.pos);
        scene.add(gull.group);
        NE.seagulls.push(gull);
      }
    }

    NE._beachStats = {
      roads: defs.length, sandPatches: sandPatches, dunes: dunes, duneSigns: duneSigns,
      shells: shells, stations: NE._beachStations,
      clusters: clusters, lots: lots, palms: palms, gulls: NE.seagulls.length
    };
    if (window.console) console.info('[Beach] built:', JSON.stringify(NE._beachStats));
  }




  // Clip a generated trail path into drawable runs: segments never cross
  // paved roads (a run ends at the road edge), a run terminates at the
  // fuel depot's north edge instead of crossing its grounds, and sandy
  // beach connectors at run ends are trimmed off.
  const FUEL_DEPOT = { x0: 333, x1: 427, z0: 58, z1: 142 }; // zone (380,100) 90x80, +2 m
  // User-marked erase boundary at (445, 184): the east-west beach trail
  // terminates there; everything southwest of the point is removed.
  const ERASE_SW = { x: 445, z: 184 };
  // Trail segments removed by the bridge/garage-road works (world coords),
  // plus the dirt road crossing the airport (runway/hangar/south border)
  // and the long west dirt road (-170,-257) -> (-244,-521).
  const BRIDGE_ERASE = [
    { ax: 188, az: -648, bx: 382, bz: -566, w: 10 },
    { ax: 136, az: -665, bx: 188, bz: -648, w: 7 },
    { ax: 17, az: -503, bx: 9, bz: -460, w: 7 },
    { ax: 9, az: -460, bx: 35, bz: -340, w: 7 },
    { ax: 35, az: -340, bx: 68, bz: -302, w: 7 },
    { ax: 68, az: -302, bx: 68, bz: -268, w: 7 },
    { ax: -170, az: -257, bx: -244, bz: -521, w: 8 }
  ];

  function clipAndBuildTrail(scene, pts, material) {
    const runs = [];
    let cur = [];
    let stoppedAtDepot = false;
    for (const p of pts) {
      if (stoppedAtDepot) break;
      if (p.x < ERASE_SW.x && p.z > ERASE_SW.z) {
        if (cur.length) runs.push(cur);
        cur = [];
        NE._trailClip.southWestErased = (NE._trailClip.southWestErased || 0) + 1;
        break;
      }
      if (p.x > FUEL_DEPOT.x0 && p.x < FUEL_DEPOT.x1 && p.z > FUEL_DEPOT.z0 && p.z < FUEL_DEPOT.z1) {
        if (cur.length) runs.push(cur);
        cur = [];
        stoppedAtDepot = true;
        NE._trailClip.depotTruncated++;
        break;
      }
      // Erase the dirt trail across the harbor (188,-648 -> 382,-566) —
      // the high bridge carries that crossing now, so no trail may run
      // over the water — and the spur west of that point (136,-665 -> 188,-648).
      let inErasedSeg = false;
      for (let ei = 0; ei < BRIDGE_ERASE.length; ei++) {
        const es = BRIDGE_ERASE[ei];
        const edx = es.bx - es.ax, edz = es.bz - es.az;
        const el2 = edx * edx + edz * edz || 1e-6;
        let et = ((p.x - es.ax) * edx + (p.z - es.az) * edz) / el2;
        et = Math.max(0, Math.min(1, et));
        const ed = Math.hypot(p.x - (es.ax + edx * et), p.z - (es.az + edz * et));
        if (ed < es.w) { inErasedSeg = true; break; }
      }
      if (inErasedSeg) {
        if (cur.length) runs.push(cur);
        cur = [];
        NE._trailClip.bridgeErased = (NE._trailClip.bridgeErased || 0) + 1;
        continue;
      }
      // Remove gravel/dirt trail runs from inside the Cartel White House
      // perimeter and its connecting-road corridor.
      if (CC.isCartelWhiteHouseClearZone && CC.isCartelWhiteHouseClearZone(p.x, p.z, 1.5)) {
        if (cur.length) runs.push(cur);
        cur = [];
        NE._trailClip.cartelErased = (NE._trailClip.cartelErased || 0) + 1;
        continue;
      }
      // The carved deep water is harbor: trails end at its shoreline.
      if (carveWaterAt && carveWaterAt(p.x, p.z) != null) {
        if (cur.length) runs.push(cur);
        cur = [];
        NE._trailClip.waterErased = (NE._trailClip.waterErased || 0) + 1;
        continue;
      }
      const onRoad = CC.roadClearance && CC.roadClearance(p.x, p.z, 1.7) < 0.5;
      if (onRoad) {
        if (cur.length) runs.push(cur);
        cur = [];
        NE._trailClip.roadPoints++;
        continue;
      }
      // Drop near-vertical trail segments: a dirt trail that climbs at
      // more than ~31 degrees renders as a wall and is unusable.
      if (cur.length) {
        const prevP = cur[cur.length - 1];
        const segD = Math.hypot(p.x - prevP.x, p.z - prevP.z);
        if (segD > 1 && Math.abs(groundY(p.x, p.z) - groundY(prevP.x, prevP.z)) / segD > 0.6) {
          runs.push(cur);
          cur = [];
          NE._trailClip.steepErased = (NE._trailClip.steepErased || 0) + 1;
        }
      }
      cur.push(p);
    }
    if (cur.length && !stoppedAtDepot) runs.push(cur);
    const SAND = CC.ImageMap && CC.ImageMap.CLS ? CC.ImageMap.CLS.SAND : 3;
    runs.forEach(function (run) {
      let a = 0, b = run.length - 1;
      while (a <= b && CC.ImageMap.classify(run[a].x, run[a].z) === SAND) { a++; NE._trailClip.sandTrimmed++; }
      while (b >= a && CC.ImageMap.classify(run[b].x, run[b].z) === SAND) { b--; NE._trailClip.sandTrimmed++; }
      if (b - a < 1) return;
      const trimmed = run.slice(a, b + 1);
      // Where the dirt trail runs alongside the new paved garage road,
      // shift it 5 m to its left so it stays parallel and clear of traffic.
      // The offset tapers in/out with distance to the road so the trail
      // does not kink where the shift starts/stops.
      const rSamples = NE.garageRoad || [];
      if (rSamples.length) {
        trimmed.forEach(function (p, pi) {
          let bd = 1e9;
          for (let si = 0; si < rSamples.length; si++) {
            const dd = Math.hypot(p.x - rSamples[si].x, p.z - rSamples[si].z);
            if (dd < bd) bd = dd;
          }
          if (bd < 30) {
            const offAmt = 5 * Math.max(0, Math.min(1, (30 - bd) / 15));
            const pa = trimmed[Math.max(0, pi - 1)], pb = trimmed[Math.min(trimmed.length - 1, pi + 1)];
            let tdx = pb.x - pa.x, tdz = pb.z - pa.z;
            const tl = Math.hypot(tdx, tdz) || 1;
            tdx /= tl; tdz /= tl;
            p.x += tdz * offAmt;   // left of the trail's direction of travel
            p.z += -tdx * offAmt;
          }
        });
      }
      // Re-split by grade after offsetting (the shift can push points
      // onto steeper ground), then store/build each sub-run.
      const subRuns = [];
      let sub = [trimmed[0]];
      for (let gi = 1; gi < trimmed.length; gi++) {
        const gp = trimmed[gi], gq = sub[sub.length - 1];
        const gd = Math.hypot(gp.x - gq.x, gp.z - gq.z);
        if (gd > 1 && Math.abs(groundY(gp.x, gp.z) - groundY(gq.x, gq.z)) / gd > 0.6) {
          subRuns.push(sub);
          sub = [gp];
          NE._trailClip.steepErased = (NE._trailClip.steepErased || 0) + 1;
        } else sub.push(gp);
      }
      subRuns.push(sub);
      subRuns.forEach(function (sr) {
        if (sr.length > 1) {
          NE.trails.push({ points: sr });
          buildTrailRibbon(scene, sr, 3.4, material);
        }
      });
    });
  }

  function buildTrailsAndForests(scene) {
    // Forest cluster centres.
    const centres = [];
    let guard = 0;
    while (centres.length < 9 && guard++ < 20000) {
      const x = -380 + rng() * 1780;
      const z = -2320 + rng() * 2680;
      if (!landOK(x, z, 3)) continue;
      if (CC.roadClearance && CC.roadClearance(x, z, 0) < 20) continue;
      if (slopeAt(x, z) > 0.55) continue;
      if (centres.some(function (c) { return Math.hypot(c.x - x, c.z - z) < 210; })) continue;
      centres.push({ x: x, z: z });
    }
    NE.clusterCentres = centres;

    // Trail network: MST over clusters + compound gate, plus a tie-in
    // from each cluster to its nearest paved road.
    // Gate is forced south: the parking terrace is pre-carved into the hill
    // on that side in prepare(), and the garage sits below the gate.
    NE._gateSide = NE.site ? 'south' : 'south';
    if (NE.site) {
      const gs = NE._gateSide, sx = NE.site.x, sz = NE.site.z;
      NE.gatePoint = gs === 'north' ? { x: sx, z: sz - 32 - 4 }
        : gs === 'south' ? { x: sx, z: sz + 32 + 4 }
        : gs === 'west' ? { x: sx - 32 - 4, z: sz }
        : { x: sx + 32 + 4, z: sz };
    }
    const nodes = centres.slice();
    if (NE.site) nodes.push({ x: NE.site.x, z: NE.site.z, compound: true });
    const edges = [];
    if (nodes.length > 1) {
      const inTree = [nodes[0]];
      const rest = nodes.slice(1);
      while (rest.length) {
        let best = null;
        inTree.forEach(function (a) {
          rest.forEach(function (b) {
            const d = Math.hypot(a.x - b.x, a.z - b.z);
            if (!best || d < best.d) best = { d: d, a: a, b: b };
          });
        });
        edges.push([best.a, best.b]);
        inTree.push(best.b);
        rest.splice(rest.indexOf(best.b), 1);
      }
    }
    centres.forEach(function (c) {
      const rp = nearestRoadPoint(c.x, c.z);
      if (rp && rp.d < 700) edges.push([{ x: c.x, z: c.z }, rp]);
    });
    const dirtMat = new THREE.MeshLambertMaterial({ map: dirtTexture(), flatShading: true });
    dirtMat.polygonOffset = true;
    dirtMat.polygonOffsetFactor = -2;
    dirtMat.polygonOffsetUnits = -2;
    NE.trails = [];
    NE._trailClip = { roadPoints: 0, depotTruncated: 0, sandTrimmed: 0, cartelErased: 0 };
    edges.forEach(function (e) {
      const pts = trailPath(e[0], e[1], 26);
      // Keep the compound end aimed at the gate, not the tower centre.
      if (e[1].compound && NE.gatePoint) pts[pts.length - 1] = { x: NE.gatePoint.x, z: NE.gatePoint.z };
      if (e[0].compound && NE.gatePoint) pts[0] = { x: NE.gatePoint.x, z: NE.gatePoint.z };
      clipAndBuildTrail(scene, pts, dirtMat);
    });

    // Dense woodland pockets (queued instanced vegetation where available).
    const themes = ['pine', 'oak', 'pine', 'birch', 'oak', 'pine', 'birch', 'oak', 'pine'];
    const canQueue = CC.AssetVegetation && CC.AssetVegetation.available !== false && CC.AssetVegetation.queue;
    const fallbackTrees = [];
    centres.forEach(function (c, ci) {
      const theme = themes[ci % themes.length];
      const count = 552 + Math.floor(rng() * 264);
      let placed = 0, tries = 0;
      while (placed < count && tries++ < count * 14) {
        const a = rng() * Math.PI * 2;
        const r = 62 * Math.sqrt(rng()) + 6;
        const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
        if (!landOK(x, z, 1.6)) continue;
        if (!isClearOfPaths(x, z, 1.4)) continue;
        if (nearGarageRoad(x, z, 6)) continue;
        if (onSand(x, z)) continue;
        if (slopeAt(x, z) > 0.6) continue;
        if (NE.site && Math.hypot(x - NE.site.x, z - NE.site.z) < 55) continue;
        const roll = rng();
        const kind = roll < 0.68 ? theme : (roll < 0.85 ? 'oak' : (roll < 0.95 ? 'pine' : 'birch'));
        const model = kind === 'pine' ? 'pine' : kind === 'birch' ? 'birch' : (rng() < 0.7 ? 'oak' : 'birch');
        const s = U.randRange(rng, 0.9, 1.6);
        const y = groundY(x, z);
        if (canQueue) CC.AssetVegetation.queue(model, x, y, z, s, rng() * Math.PI * 2);
        else fallbackTrees.push({ kind: model, x: x, y: y, z: z, s: s, rot: rng() * Math.PI * 2 });
        addObstacle(x, z, 0.55 * s, 'tree', y);
        placed++;
      }
      // Dense brush understory inside the pocket (ferns and bush models
      // where available), held off roads/trails like the trees. Grass is
      // handled by the PSXGrass system.
      if (canQueue) {
        let bPlaced = 0, bTries = 0;
        while (bPlaced < 114 && bTries++ < 114 * 10) {
          const ba = rng() * Math.PI * 2;
          const br2 = 70 * Math.sqrt(rng()) + 4;
          const bx = c.x + Math.cos(ba) * br2, bz = c.z + Math.sin(ba) * br2;
          if (!landOK(bx, bz, 1.5)) continue;
          if (onSand(bx, bz)) continue;
          if (!isClearOfPaths(bx, bz, 1)) continue;
          if (nearGarageRoad(bx, bz, 5.5)) continue;
          if (slopeAt(bx, bz) > 0.65) continue;
          if (NE.site && Math.hypot(bx - NE.site.x, bz - NE.site.z) < 50) continue;
          const roll2 = rng();
          const bModel = roll2 < 0.55 ? 'fern' : 'bush';
          const bs = bModel === 'fern' ? U.randRange(rng, 1.6, 2.6) : U.randRange(rng, 1.1, 2.0);
          CC.AssetVegetation.queue(bModel, bx, groundY(bx, bz), bz, bs, rng() * Math.PI * 2);
          bPlaced++;
        }
      }
    });
    if (fallbackTrees.length) buildFallbackTrees(scene, fallbackTrees);
    NE.clusterCentres = centres;
  }

  function gateSideFor(site, centres) {
    if (!centres.length) return 'south';
    let best = null, bd = Infinity;
    centres.forEach(function (c) {
      const d = Math.hypot(c.x - site.x, c.z - site.z);
      if (d < bd) { bd = d; best = c; }
    });
    const dx = best.x - site.x, dz = best.z - site.z;
    if (Math.abs(dx) > Math.abs(dz)) return dx > 0 ? 'east' : 'west';
    return dz > 0 ? 'south' : 'north';
  }

  function buildFallbackTrees(scene, trees) {
    // Only used when the baked vegetation pack is unavailable: instanced
    // trunk+canopy cones in the queue placements' stead.
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 2.6, 6);
    trunkGeo.translate(0, 1.3, 0);
    const coneGeo = new THREE.ConeGeometry(1.9, 5.2, 7);
    coneGeo.translate(0, 5.2, 0);
    const blobGeo = new THREE.IcosahedronGeometry(2.1, 0);
    blobGeo.translate(0, 4.2, 0);
    const byKind = { pine: [], oak: [], birch: [] };
    trees.forEach(function (t) { (byKind[t.kind] || byKind.pine).push(t); });
    const dummy = new THREE.Object3D();
    Object.keys(byKind).forEach(function (kind) {
      const list = byKind[kind];
      if (!list.length) return;
      const canopyGeo = kind === 'pine' ? coneGeo : blobGeo;
      const canopyMat = lam(kind === 'birch' ? 0x7d9b4a : 0x3f6b34);
      const trunks = new THREE.InstancedMesh(trunkGeo, lam(0x6e5136), list.length);
      const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, list.length);
      list.forEach(function (t, i) {
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set((rng() - 0.5) * 0.06, t.rot, (rng() - 0.5) * 0.06);
        dummy.scale.set(t.s, t.s, t.s);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        canopies.setMatrixAt(i, dummy.matrix);
      });
      trunks.instanceMatrix.needsUpdate = true;
      canopies.instanceMatrix.needsUpdate = true;
      trunks.castShadow = true; canopies.castShadow = true;
      scene.add(trunks); scene.add(canopies);
    });
  }

  // ---------- north-of-airport woodland and wildflower belt ----------
  // The open shelf between the airport's north edge and the garage road is
  // dressed with several large mixed woods (pines, oaks, birches and dense
  // fern/bush understory) plus broad wildflower meadows in the remaining
  // open fields. Everything is kept off every road and dirt trail, the
  // harbor sign compound, the airport apron and the river/marsh, and stops
  // 30 m short of the northern coastal road.
  function buildNorthAirportWoods(scene) {
    const canQueue = CC.AssetVegetation && CC.AssetVegetation.available !== false && CC.AssetVegetation.queue;
    if (!canQueue) return;
    const nrng = CC.rng ? CC.rng(0x4e415750) : Math.random;
    const CLS = CC.ImageMap && CC.ImageMap.CLS ? CC.ImageMap.CLS : null;
    const zones = (CC.ImageMap && CC.ImageMap.zones) || {};
    const airport = zones.airport || { x: 20, z: -320, w: 200, h: 70 };

    const patches = [
      {
        name: 'West-North Woods', cx: -145, cz: -515, rx: 40, rz: 48, rot: 0.10,
        trees: 330, brush: 380, mix: { pine: 0.42, oak: 0.30, birch: 0.28 }
      },
      {
        name: 'North Woods', cx: -58, cz: -540, rx: 42, rz: 23, rot: -0.10,
        trees: 165, brush: 190, mix: { pine: 0.25, oak: 0.33, birch: 0.42 }
      },
      {
        name: 'South-Central Woods', cx: -22, cz: -412, rx: 45, rz: 31, rot: 0.10,
        trees: 185, brush: 210, mix: { pine: 0.46, oak: 0.34, birch: 0.20 }
      },
      {
        name: 'East Woods', cx: 74, cz: -414, rx: 44, rz: 32, rot: -0.20,
        trees: 220, brush: 250, mix: { pine: 0.24, oak: 0.40, birch: 0.36 }
      }
    ];

    // Large wildflower meadows filling the open fields between the woods,
    // the airport fence, the west road and the riverbank.
    // Wildflower density reduced 60% (retains 40% of original field density).
    const fields = [
      { name: 'South-West Meadow', cx: -100, cz: -369, rx: 85, rz: 14, rot: 0, count: 440 },
      { name: 'South-East Meadow', cx: 62, cz: -369, rx: 88, rz: 14, rot: 0, count: 460 },
      { name: 'West-South Meadow', cx: -130, cz: -404, rx: 50, rz: 20, rot: 0, count: 400 },
      { name: 'West-Mid Meadow', cx: -132, cz: -452, rx: 45, rz: 9, rot: 0, count: 112 },
      { name: 'East Shore Meadow', cx: 128, cz: -418, rx: 16, rz: 32, rot: 0, count: 88 },
      { name: 'South-East Tip', cx: 128, cz: -372, rx: 30, rz: 14, rot: 0, count: 120 }
    ];

    function inEllipse(x, z, p, pad) {
      const dx = x - p.cx, dz = z - p.cz;
      const c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0);
      const lx = (dx * c + dz * s) / (p.rx + (pad || 0));
      const lz = (-dx * s + dz * c) / (p.rz + (pad || 0));
      return lx * lx + lz * lz <= 1;
    }
    function pointInEllipse(p, pad) {
      const a = nrng() * Math.PI * 2, rr = Math.sqrt(nrng());
      const lx = Math.cos(a) * rr * (p.rx + (pad || 0));
      const lz = Math.sin(a) * rr * (p.rz + (pad || 0));
      const c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0);
      return { x: p.cx + lx * c - lz * s, z: p.cz + lx * s + lz * c };
    }
    function inAirportBuffer(x, z, margin) {
      return x > airport.x - airport.w * 0.5 - margin &&
        x < airport.x + airport.w * 0.5 + margin &&
        z > airport.z - airport.h * 0.5 - margin &&
        z < airport.z + airport.h * 0.5 + margin;
    }
    function nearNorthCoastalRoad(x, z, dist) {
      const road = NE.garageRoad;
      if (!road || !road.length) return false;
      const d2 = dist * dist;
      for (let i = 0; i < road.length; i++) {
        const s = road[i];
        if (s.z > -570) continue; // northern arc only; west leg is handled by roadClearance
        const dx = x - s.x, dz = z - s.z;
        if (dx * dx + dz * dz < d2) return true;
      }
      return false;
    }
    function isNorthSand(x, z) {
      try {
        if (CLS && CC.ImageMap && CC.ImageMap.classify && CC.ImageMap.classify(x, z) === CLS.SAND) return true;
      } catch (err) { /* classify unavailable */ }
      if (CC.editorTerrainTypeAt) {
        const et = CC.editorTerrainTypeAt(x, z);
        if (et === 2 || et === 'beach' || et === 'sand') return true;
      }
      if (CC.surfaceAt && CC.surfaceAt(x, z) === 'sand') return true;
      if (CC.beachSurfaceAt) {
        try { if (CC.beachSurfaceAt(x, z, 0) > 0.25) return true; } catch (err) {}
      }
      return false;
    }
    function inHarborSignClear(x, z) {
      // Keep the monument, its footings, spotlights and sightline clear.
      return x > -14 && x < 116 && z > -566 && z < -510;
    }
    function inAnyWood(x, z, pad) {
      for (let i = 0; i < patches.length; i++) {
        if (inEllipse(x, z, patches[i], pad)) return true;
      }
      return false;
    }
    function placementClear(x, z, kind) {
      if (inAirportBuffer(x, z, kind === 'tree' ? 5 : 3.5)) return false;
      if (!isFinite(CC.heightAt(x, z))) return false;
      if (CC.coast.isWater && CC.coast.isWater(x, z)) return false;
      if (CC.coast.inMarsh && CC.coast.inMarsh(x, z)) return false;
      if (CC.coast.distanceToWater && CC.coast.distanceToWater(x, z) <= (kind === 'flower' ? 2.5 : 3.5)) return false;
      if (isNorthSand(x, z)) return false;
      if (CC.roadClearance && CC.roadClearance(x, z, 0) < 4.4) return false;
      if (CC.pointInPaved && CC.pointInPaved(x, z, kind === 'tree' ? 1.6 : 1.0)) return false;
      if (CC.isOilRefineryClearZone && CC.isOilRefineryClearZone(x, z, kind === 'tree' ? 1.0 : 0.5)) return false;
      if (nearGarageRoad(x, z, 6.2)) return false;
      if (nearNorthCoastalRoad(x, z, 30)) return false;
      if (trailDist(x, z) < (kind === 'tree' ? 6.5 : 5.0)) return false;
      if (CC.nearNatureTrail && CC.nearNatureTrail(x, z, kind === 'tree' ? 6.5 : 5.0)) return false;
      if (inHarborSignClear(x, z)) return false;
      if (slopeAt(x, z) > (kind === 'tree' ? 0.62 : kind === 'brush' ? 0.75 : 0.8)) return false;
      return true;
    }

    function makeOccGrid(cell) {
      const map = new Map();
      function key(cx, cz) { return cx + ',' + cz; }
      return {
        add: function (x, z, r) {
          const x0 = Math.floor((x - r) / cell), x1 = Math.floor((x + r) / cell);
          const z0 = Math.floor((z - r) / cell), z1 = Math.floor((z + r) / cell);
          for (let cx = x0; cx <= x1; cx++) {
            for (let cz = z0; cz <= z1; cz++) {
              const k = key(cx, cz);
              let bucket = map.get(k);
              if (!bucket) { bucket = []; map.set(k, bucket); }
              bucket.push({ x: x, z: z, r: r });
            }
          }
        },
        hit: function (x, z, r) {
          const x0 = Math.floor((x - r) / cell), x1 = Math.floor((x + r) / cell);
          const z0 = Math.floor((z - r) / cell), z1 = Math.floor((z + r) / cell);
          for (let cx = x0; cx <= x1; cx++) {
            for (let cz = z0; cz <= z1; cz++) {
              const bucket = map.get(key(cx, cz));
              if (!bucket) continue;
              for (let i = 0; i < bucket.length; i++) {
                const o = bucket[i];
                const rr = r + o.r;
                if ((x - o.x) * (x - o.x) + (z - o.z) * (z - o.z) < rr * rr) return o;
              }
            }
          }
          return null;
        }
      };
    }

    const treeGrid = makeOccGrid(8);
    const structureGrid = makeOccGrid(8);
    const brushGrid = makeOccGrid(4);
    const flowerGrid = makeOccGrid(3);
    const regionObs = [];
    const obstacles = (CC.World && CC.World.obstacles) || [];
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (!o || !isFinite(o.x) || !isFinite(o.z)) continue;
      if (o.x < -235 || o.x > 210 || o.z < -620 || o.z > -320) continue;
      regionObs.push(o);
      const r = Math.max(0.45, Number(o.r) || 0.5);
      treeGrid.add(o.x, o.z, r);
      if (o.type !== 'tree' && o.type !== 'palm' && o.type !== 'rock' && o.type !== 'dune') {
        structureGrid.add(o.x, o.z, r);
      }
    }

    const stats = {
      trees: { pine: 0, oak: 0, birch: 0 },
      underbrush: { fern: 0, bush: 0 },
      flowers: 0,
      patches: [],
      fields: []
    };

    patches.forEach(function (p) {
      let placed = 0, tries = 0;
      const maxTries = p.trees * 32;
      while (placed < p.trees && tries++ < maxTries) {
        const pt = pointInEllipse(p, 0);
        const x = pt.x, z = pt.z;
        if (!placementClear(x, z, 'tree')) continue;
        if (treeGrid.hit(x, z, 1.15)) continue;
        const roll = nrng();
        const model = roll < p.mix.pine ? 'pine'
          : roll < p.mix.pine + p.mix.oak ? 'oak' : 'birch';
        const scale = U.randRange(nrng, 0.9, 1.65);
        const y = groundY(x, z);
        if (!CC.AssetVegetation.queue(model, x, y, z, scale, nrng() * Math.PI * 2)) continue;
        const trunkR = Math.max(0.5, 0.55 * scale);
        treeGrid.add(x, z, trunkR);
        addObstacle(x, z, trunkR, 'tree', y);
        stats.trees[model]++;
        placed++;
      }

      let brushPlaced = 0, brushTries = 0;
      const maxBrushTries = p.brush * 28;
      while (brushPlaced < p.brush && brushTries++ < maxBrushTries) {
        const pt = pointInEllipse(p, 2);
        const x = pt.x, z = pt.z;
        if (!placementClear(x, z, 'brush')) continue;
        if (structureGrid.hit(x, z, 1.1)) continue;
        if (brushGrid.hit(x, z, 0.75)) continue;
        const isFern = nrng() < 0.58;
        const model = isFern ? 'fern' : 'bush';
        const scale = isFern ? U.randRange(nrng, 1.5, 2.8) : U.randRange(nrng, 1.0, 2.1);
        if (!CC.AssetVegetation.queue(model, x, groundY(x, z), z, scale, nrng() * Math.PI * 2)) continue;
        brushGrid.add(x, z, 0.45);
        stats.underbrush[model]++;
        brushPlaced++;
      }
      stats.patches.push({ name: p.name, trees: placed, underbrush: brushPlaced });
    });

    fields.forEach(function (f) {
      let placed = 0, tries = 0;
      const maxTries = f.count * 24;
      while (placed < f.count && tries++ < maxTries) {
        const pt = pointInEllipse(f, 0);
        const x = pt.x, z = pt.z;
        if (!placementClear(x, z, 'flower')) continue;
        if (inAnyWood(x, z, 2.0)) continue;
        if (structureGrid.hit(x, z, 0.9)) continue;
        if (flowerGrid.hit(x, z, 0.55)) continue;
        const scale = U.randRange(nrng, 1.6, 2.9);
        if (!CC.AssetVegetation.queue('flowers', x, groundY(x, z), z, scale, nrng() * Math.PI * 2)) continue;
        flowerGrid.add(x, z, 0.35);
        stats.flowers++;
        placed++;
      }
      stats.fields.push({ name: f.name, flowers: placed });
    });

    NE.northAirportWoods = {
      patches: stats.patches,
      fields: stats.fields,
      trees: stats.trees.pine + stats.trees.oak + stats.trees.birch,
      treesByType: stats.trees,
      underbrush: stats.underbrush.fern + stats.underbrush.bush,
      underbrushByType: stats.underbrush,
      flowers: stats.flowers
    };
    if (CC.Details) CC.Details.flowers = (CC.Details.flowers || 0) + stats.flowers;
    if (CC.worldCleanupReport) CC.worldCleanupReport.wildflowerAssets = stats.flowers;
    if (window.console) {
      console.info('[NorthAirportWoods] built:', JSON.stringify({
        trees: NE.northAirportWoods.trees,
        underbrush: NE.northAirportWoods.underbrush,
        flowers: NE.northAirportWoods.flowers
      }));
    }
  }

  function buildMeadowsAndRocks(scene) {
    // Open meadow grass and wildflowers are now rendered by the instanced
    // PSXGrass system (meadow / dune / marsh species), so this pass only
    // scatters the boulders and rocks that dress the expansion fields.
    // Scattered rocks/boulders off-road.
    const canRocks = CC.AssetRocks && CC.AssetRocks.queue;
    let rocks = 0, tries = 0;
    while (rocks < 192 && tries++ < 9000) {
      const x = -400 + rng() * 1820, z = -2340 + rng() * 2700;
      if (!landOK(x, z, 1.4) || !isClearOfPaths(x, z, 1.6)) continue;
      if (nearGarageRoad(x, z, 6.5)) continue;
      if (onSand(x, z)) continue;
      if (CC.pointInPaved && CC.pointInPaved(x, z, 1.2)) continue;
      if (CC.isOilRefineryClearZone && CC.isOilRefineryClearZone(x, z, 0.8)) continue;
      if (NE.site && Math.hypot(x - NE.site.x, z - NE.site.z) < 40) continue;
      const name = 'downloadedRock' + Math.floor(rng() * 5);
      const s = U.randRange(rng, 0.8, 2.4);
      const y = groundY(x, z);
      if (canRocks) {
        if (!CC.AssetRocks.queue(name, x, y - 0.25 * s, z, s, rng() * Math.PI * 2)) continue;
      }
      addObstacle(x, z, 0.9 * s, 'rock', y);
      rocks++;
    }
  }

  function buildWildlife(scene) {
    NE.entities = [];
    const colors = { deer: 0xa08458, fox: 0xc97a3e, rabbit: 0xb9aFA0, raccoon: 0x8a8578, possum: 0xa8a29a, squirrel: 0x9a6a45, dog: 0x8a6a45 };
    Object.keys(SPECIES).forEach(function (kind) {
      if (kind === 'dog') return; // dogs spawn in packs below
      const spec = SPECIES[kind];
      const base = colors[kind] || 0x8a7a63;
      for (let i = 0; i < spec.count; i++) {
        const shade = new THREE.Color(base).offsetHSL(0, 0, (rng() - 0.5) * 0.1).getHex();
        spawnAnimal(scene, kind, shade, false);
      }
    });
    // 40 stray dogs in loose packs of 3 near trails (last pack has 1).
    let dogIdx = 0;
    for (let pack = 0; pack < 14 && dogIdx < 40; pack++) {
      const leader = spawnAnimal(scene, 'dog', DOG_COATS[pack % DOG_COATS.length], true);
      if (!leader) continue;
      leader._pack = pack;
      dogIdx++;
      for (let i = 0; i < 2 && dogIdx < 40; i++) {
        const d = spawnAnimal(scene, 'dog', DOG_COATS[i % DOG_COATS.length], true);
        dogIdx++;
        if (d) { d._pack = pack; d._packLeader = leader; }
      }
    }
    // Demo: three animated GLB deer in the Walmart parking lot (385,-70),
    // same Stag model + bob animation as the original landmass animals.
    [[-8, -6], [0, 4], [9, -3]].forEach(function (off) {
      spawnAnimal(scene, 'deer', 0xa08458, false, 0, {
        pos: { x: 385 + off[0], z: -70 + off[1] },
        glb: true
      });
    });
    // Attach GLB models asynchronously; procedural fallbacks fill gaps.
    loadNETemplates().then(function () {
      NE.entities.forEach(function (ent) {
        if (ent.pendingGLB) attachGLB(ent);
      });
    });
  }

  // ---------- runtime update ----------

  NE.update = function (dt, t, player) {
    if (!NE.ready) return;
    const px = player && player.pos ? player.pos.x : 0;
    const pz = player && player.pos ? player.pos.z : 0;
    // Compound animation.
    if (anim.neonMat) {
      const drop = Math.floor(t * 11);
      const hsh = Math.abs(Math.sin(drop * 12.9898) * 43758.5453) % 1;
      const pulse = 0.88 + 0.12 * Math.sin(t * 6.3);
      const v = hsh > 0.93 ? 0.35 : pulse;
      anim.neonMat.color.setRGB(v, v, v);
      for (let i = 0; i < anim.extraNeon.length; i++) anim.extraNeon[i].color.setRGB(v, v, v);
    }
    // Office windows + parking lamps: random lit windows after dark.
    {
      const nightF = CC.Weather ? U.clamp(CC.Weather.night || 0, 0, 1) : 0;
      anim.winTimer -= dt;
      if (anim.winMesh && anim.winTimer <= 0) {
        anim.winTimer = 0.7;
        const mesh = anim.winMesh;
        const col = new THREE.Color();
        const n = mesh.count;
        for (let i = 0; i < n; i++) {
          if (nightF > 0.15 && rng() < nightF * 0.45) {
            col.setRGB(1.0, 0.8 + rng() * 0.12, 0.45 + rng() * 0.2);
          } else {
            const sh = 0.1 + ((i * 37) % 10) * 0.008;
            col.setRGB(sh * 0.75, sh, sh * 1.25);
          }
          mesh.setColorAt(i, col);
        }
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      if (anim.lampMats.length) {
        const lv = 0.22 + nightF * 1.1;
        for (let i = 0; i < anim.lampMats.length; i++) {
          anim.lampMats[i].color.setRGB(lv, lv * 0.94, lv * 0.78);
        }
      }
    }
    anim.beacons.forEach(function (b) {
      const tipOn = Math.sin(t * 2.6) > 0.2;
      const midOn = Math.sin(t * 2.6 + Math.PI) > 0.2;
      b.tip.color.setRGB(tipOn ? 1.6 : 0.12, tipOn ? 0.12 : 0.02, tipOn ? 0.12 : 0.02);
      b.mid.color.setRGB(midOn ? 1.4 : 0.1, midOn ? 0.1 : 0.02, midOn ? 0.1 : 0.02);
    });
    anim.searchMats.forEach(function (s) {
      s.mat.opacity = 0.11 + 0.045 * (0.5 + 0.5 * Math.sin(t * 1.7 + s.phase));
    });
    // Elevator: cab (with passengers) ping-pongs between the garage
    // terrace and the station pad, dwelling at each end.
    if (anim.elev) {
      const e = anim.elev;
      const cyc = t % 18;
      let u = 0;
      const smooth = function (v) { return v * v * (3 - 2 * v); };
      if (cyc < 2.5) u = 0;
      else if (cyc < 8) u = smooth((cyc - 2.5) / 5.5);
      else if (cyc < 10.5) u = 1;
      else if (cyc < 16) u = 1 - smooth((cyc - 10.5) / 5.5);
      else u = 0;
      e.cab.position.y = e.botY + (e.topY - e.botY) * u;
    }
    // Wildlife: full-rate near the player, quarter-rate mid-range, frozen
    // far away (and hidden beyond 260 m).
    for (const ent of NE.entities) {
      const dx = ent.x - px, dz = ent.z - pz;
      const d2 = dx * dx + dz * dz;
      const vis = d2 < 260 * 260;
      if (ent.group.visible !== vis) ent.group.visible = vis;
      if (!vis) continue;
      ent._acc += dt;
      const near = d2 < 120 * 120;
      if (!near) {
        ent._tick = (ent._tick || 0) + 1;
        if (ent._tick % 4 !== 0) continue;
      }
      const stepDt = ent._acc;
      ent._acc = 0;
      if (ent._packLeader && ent._packLeader.mode === 'walk') {
        ent.tx = ent._packLeader.tx + (ent._packOff || 0);
        ent.tz = ent._packLeader.tz + (ent._packOffZ || 0);
        ent.mode = 'walk';
      }
      updateEntity(ent, stepDt, player ? player.pos : null, t);
    }
    // Workers: animated staff walking around the compound.
    updateWorkers(dt, px, pz);
    // Harbor sign spotlight sweep.
    if (NE._harborSign) NE._harborSign.update(dt, t);
    // Beach seagulls: wing flap + wander along the causeway beach.
    if (NE.seagulls && NE.seagulls.length) {
      const grng = NE._beachRng || Math.random;
      NE.seagulls.forEach(function (gull) {
        gull.wingAngle += dt * 15;
        const flap = Math.sin(gull.wingAngle) * 0.6;
        if (gull.wingL) gull.wingL.rotation.x = -0.2 + flap;
        if (gull.wingR) gull.wingR.rotation.x = -0.2 - flap;
        if (gull.homePts && gull.homePts.length) {
          const target = gull.homePts[Math.floor(t * 0.05) % gull.homePts.length];
          const dx = target.x - gull.pos.x, dz = target.z - gull.pos.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 5) {
            gull.vel.x += (dx / dist) * dt * 3;
            gull.vel.z += (dz / dist) * dt * 3;
          }
        }
        gull.vel.x += (grng() - 0.5) * dt * 2;
        gull.vel.z += (grng() - 0.5) * dt * 2;
        gull.vel.y += (35 - gull.pos.y) * dt * 0.5;
        gull.vel.multiplyScalar(0.98);
        gull.pos.addScaledVector(gull.vel, dt);
        gull.group.position.copy(gull.pos);
        gull.group.rotation.y = Math.atan2(gull.vel.x, gull.vel.z);
      });
    }
    if (NE.userCauseways) {
      NE.userCauseways.forEach(function (c5) { if (c5.built) c5.built.update(dt, t); });
    }
  };

  // Dog pack offsets assigned after spawn (stable per member).
  const _spawnAnimal = spawnAnimal;
  spawnAnimal = function (scene, kind, color, nearTrail, variant, opts) {
    const ent = _spawnAnimal(scene, kind, color, nearTrail, variant, opts);
    if (ent && kind === 'dog') {
      ent._packOff = (rng() - 0.5) * 6;
      ent._packOffZ = (rng() - 0.5) * 6;
    }
    return ent;
  };
})();
