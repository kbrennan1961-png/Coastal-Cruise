/* Coastal Cruise - runtime support for edits exported by map-editor.html.
   Loaded after js/MapEdits.js and before the world/game builders. */
(function () {
  'use strict';

  const CC = (window.CC = window.CC || {});
  const EMPTY = {
    version: 1,
    generated: null,
    active: false,
    newMap: false,
    mapName: null,
    world: null,
    mapWidth: null,
    mapHeight: null,
    elevation: null,
    roads: null,
    buildings: null,
    landmarks: null,
    challenges: null,
    assets: [],
    trailerShots: [],
    missions: []
  };
  CC.mapEdits = Object.assign({}, EMPTY, CC.mapEdits || {});

  // Mission patches are additive (version 1). The editor exports them through
  // patchData(); the runtime keeps a stable array for console-driven filming.
  CC.missions = Array.isArray(CC.mapEdits.missions) ? CC.mapEdits.missions : [];
  CC.terrainAreas = Array.isArray(CC.mapEdits.terrainAreas) ? CC.mapEdits.terrainAreas : [];

  function clonePoint(p) { return [p[0], p[1]]; }

  function cloneRoad(r) {
    return Object.assign({}, r, {
      points: (r.points || []).map(clonePoint)
    });
  }

  // A map-editor road can be saved as two road objects meeting end-to-end at
  // a point inside what is really one continuous curve. When the joint is
  // collinear the split creates a tiny terminal segment; the render fillet
  // then gets squeezed below the road half-width and the shoulder stripe folds
  // back on itself. Join such pieces (dropping the redundant joint vertex) so
  // the ribbon and painted lines follow one smooth contour.
  function mergeContinuingRoads(roads) {
    if (!Array.isArray(roads)) return roads;
    function sameRoadFlags(a, b) {
      // Keep the named Main Street bridge and its extension distinct. Joining
      // them erases the bridge name and drops its fixed high span + approaches.
      if (a.name !== b.name && /MAIN STREET (BRIDGE|EXTENSION)/i.test(a.name + '|' + b.name)) return false;
      const keys = new Set(Object.keys(a).concat(Object.keys(b)));
      for (const k of keys) {
        if (k === 'name' || k === 'points') continue;
        if (k === 'width') {
          if (Math.abs((Number(a[k]) || 0) - (Number(b[k]) || 0)) > 0.5) return false;
          continue;
        }
        if (a[k] !== b[k]) return false;
      }
      return true;
    }
    let changed = true;
    while (changed) {
      changed = false;
      outer: for (let i = 0; i < roads.length; i++) {
        const a = roads[i];
        if (!a || a.closed || !Array.isArray(a.points) || a.points.length < 2) continue;
        for (let j = 0; j < roads.length; j++) {
          if (i === j) continue;
          const b = roads[j];
          if (!b || b.closed || !Array.isArray(b.points) || b.points.length < 2) continue;
          if (!sameRoadFlags(a, b)) continue;
          const ae = a.points[a.points.length - 1];
          const bs = b.points[0];
          if (Math.hypot(ae[0] - bs[0], ae[1] - bs[1]) > 2.5) continue;
          const ap = a.points[a.points.length - 2];
          const bn = b.points[1];
          let d1x = ae[0] - ap[0], d1z = ae[1] - ap[1];
          let d2x = bn[0] - bs[0], d2z = bn[1] - bs[1];
          const l1 = Math.hypot(d1x, d1z), l2 = Math.hypot(d2x, d2z);
          if (l1 < 1e-4 || l2 < 1e-4) continue;
          d1x /= l1; d1z /= l1; d2x /= l2; d2z /= l2;
          if (d1x * d2x + d1z * d2z < 0.99) continue;
          // The shared vertex must lie almost on the straight chord between
          // its neighbours; that makes dropping it a negligible change.
          const chx = bn[0] - ap[0], chz = bn[1] - ap[1];
          const chLen = Math.hypot(chx, chz) || 1;
          const off = Math.abs((ae[0] - ap[0]) * chz - (ae[1] - ap[1]) * chx) / chLen;
          if (off > 1.0) continue;
          a.points = a.points.slice(0, -1).concat(b.points.slice(1));
          roads.splice(j, 1);
          changed = true;
          break outer;
        }
      }
    }
    return roads;
  }

  function cloneAsset(a) {
    return Object.assign({}, a);
  }

  // A patch created with "New map" replaces the baked town completely, using
  // a fresh blank canvas and the exported world dimensions. This runs at
  // script load, before ImageMap.loadBaked() captures CC.bakedMap.
  function applyNewMapBase() {
    const e = CC.mapEdits;
    if (!e || !e.newMap || !e.world) return;
    const world = {
      minX: Number(e.world.minX), maxX: Number(e.world.maxX),
      minZ: Number(e.world.minZ), maxZ: Number(e.world.maxZ)
    };
    if (![world.minX, world.maxX, world.minZ, world.maxZ].every(isFinite)) return;
    if (world.maxX <= world.minX || world.maxZ <= world.minZ) return;
    CC.C.WORLD = world;

    const spanX = world.maxX - world.minX;
    const spanZ = world.maxZ - world.minZ;
    const pxW = Math.max(256, Math.min(1200, Math.round(spanX)));
    const pxH = Math.max(256, Math.min(1200, Math.round(pxW * spanZ / spanX)));
    CC.bakedMap = {
      width: pxW,
      height: pxH,
      zones: {
        shore: { base: world.minX - 100000, amp1: 0, amp2: 0, freq1: 0, freq2: 0, phase2: 0 },
        beachWidth: 0,
        ponds: [],
        ramps: [],
        forest: [],
        riverFill: []
      },
      landmarks: [],
      roads: [],
      buildings: [],
      challenges: []
    };
    if (CC.river) CC.river.points = [];
    if (CC.coast) {
      CC.coast.riverDepth = function () { return 1000; };
      CC.coast.inMarsh = function () { return false; };
      CC.coast.isWater = function () { return false; };
      CC.coast.distanceToWater = function () { return 1000; };
    }
    if (CC.pondDefs) CC.pondDefs = function () { return []; };
  }
  applyNewMapBase();

  // Guarantee a proper paved connector from the Harbor Amusement Park gate
  // to the North Cross / Harbor Avenue junction. This runs before roads are
  // flattened, painted and built so the road corridor, trees, lane markings,
  // guardrails and junction signals all see it as a normal through-road.
  function ensureAmusementConnectorRoad(edits) {
    if (!edits || !Array.isArray(edits.roads)) return;
    // Straighten North Cross through the junction so the connector and the
    // road toward the airbase line up as one continuous east-west street.
    const north = edits.roads.find(function (r) { return r && r.name === 'North Cross'; });
    if (north) north.points = [[-170, -250], [-118, -250], [-40, -255]];
    let road = edits.roads.find(function (r) { return r && r.name === 'Amusement Park Road'; });
    if (!road) {
      road = { name: 'Amusement Park Road', type: 'paved', width: 10, closed: false, points: [] };
      edits.roads.push(road);
    }
    road.type = 'paved';
    road.width = 10;
    road.closed = false;
    road.points = [[-215, -250], [-170, -250]];
    road.noNpcCars = true;
    road.noParkedCars = true;
  }

  // Paved river-port network added at runtime: a two-lane business-only River
  // Port Road from the Park Loop B T-junction north under Main Street Bridge to
  // the secured river-port gate; a southern connector that lets ordinary
  // traffic turn right off Park Loop B and circle the Golden Dragon lot before
  // returning left onto Park Loop B; a single-lane turnaround loop south of
  // the junction parallel to the Golden Dragon parking lot; and a perpendicular
  // lot connector.
  function ensureRiverPortRoads(edits) {
    if (!edits || !Array.isArray(edits.roads)) return;
    const park = edits.roads.find(function (r) { return r && r.name === 'Park Loop B'; });
    if (park && Array.isArray(park.points) && park.points.length) {
      park.points[0] = [93.52, 21.25];
    }
    function upsert(name, props) {
      let road = edits.roads.find(function (r) { return r && r.name === name; });
      if (!road) {
        road = { name: name, type: 'paved', width: 10, closed: false, points: [] };
        edits.roads.push(road);
      }
      Object.keys(props).forEach(function (k) { road[k] = props[k]; });
      return road;
    }
    // North of the Park Loop B T-junction: port business only, no NPC cars.
    upsert('River Port Road', {
      type: 'paved', width: 10, closed: false,
      noNpcCars: true, noParkedCars: true, noTraffic: false,
      points: [
        [86.50, -169.0],
        [86.70, -160.0],
        [87.30, -149.0],
        [88.30, -130.0],
        [89.20, -110.0],
        [88.80, -88.0],
        [88.00, -66.0],
        [87.65, -52.0],
        [87.65, -40.5],
        [87.80, -32.01],
        [88.40, -24.0],
        [89.30, -14.0],
        [90.60, -3.0],
        [92.20, 9.0],
        [93.52, 21.25]
      ]
    });
    // South of the T-junction: ordinary traffic may turn right here, circle
    // the loop by Golden Dragon and come back to turn left onto Park Loop B.
    upsert('River Port Road South', {
      type: 'gravel', gravelTex: true, allowNpcTraffic: true, width: 10, closed: false,
      noNpcCars: false, noParkedCars: true, noTraffic: false,
      points: [
        [93.52, 21.25],
        [94.80, 33.0],
        [95.80, 48.0],
        [96.10, 64.0],
        [96.20, 77.0],
        [95.80, 84.0],
        [93.40, 90.4],
        [87.28, 92.74]
      ]
    });
    upsert('River Port Loop', {
      type: 'gravel', gravelTex: true, allowNpcTraffic: true, width: 6, closed: false, oneWay: 1,
      noNpcCars: false, noParkedCars: true, noTraffic: false,
      points: [
        [87.28, 92.74],
        [83.2, 93.6],
        [77.0, 94.0],
        [70.0, 94.0],
        [60.0, 94.0],
        [50.0, 93.8],
        [43.0, 93.2],
        [39.5, 94.2],
        [36.8, 97.0],
        [35.5, 101.5],
        [35.5, 106.5],
        [36.5, 110.2],
        [39.5, 113.0],
        [45.0, 114.0],
        [55.0, 114.0],
        [65.0, 114.0],
        [75.0, 114.0],
        [81.5, 113.4],
        [85.4, 111.3],
        [87.0, 107.5],
        [87.28, 102.0],
        [87.28, 97.0],
        [87.28, 92.74]
      ]
    });
    upsert('Golden Dragon Access', {
      type: 'gravel', gravelTex: true, allowNpcTraffic: true, width: 7, closed: false,
      noNpcCars: false, noParkedCars: true, noTraffic: false,
      points: [[70.0, 94.0], [70.0, 86.3]]
    });
  }

  // Called from ImageMap.loadBaked() after simplifyBurgerBayRoads(), so the
  // exported view wins over the older baked/runtime road overrides.
  CC.applyMapEdits = function (IM) {
    const edits = CC.mapEdits;
    if (!edits || !edits.active) return false;
    ensureAmusementConnectorRoad(edits);
    ensureRiverPortRoads(edits);
    if (Array.isArray(edits.roads)) IM.roads = mergeContinuingRoads(edits.roads.map(cloneRoad));
    // Configure the ground-level Main Street Bridge underpass for the new
    // River Port Road once final road indices exist.
    const riverPortIndex = (IM.roads || []).findIndex(function (r) { return r && r.name === 'River Port Road'; });
    if (riverPortIndex >= 0 && CC.UNDERPASS) {
      CC.UNDERPASS.roadIndex = riverPortIndex;
      CC.UNDERPASS.x = 87.70;
      CC.UNDERPASS.z = -40.5;
      CC.UNDERPASS.halfWidth = 9.0;
      CC.UNDERPASS.halfLength = 10.6;
    }
    if (Array.isArray(edits.buildings)) IM.buildings = edits.buildings.map(cloneAsset);
    if (Array.isArray(edits.landmarks)) IM.landmarks = edits.landmarks.map(cloneAsset);
    if (Array.isArray(edits.challenges)) {
      IM.challenges = edits.challenges.map(function (ch) {
        return Object.assign({}, ch, {
          gates: (ch.gates || []).map(clonePoint)
        });
      });
      CC.challengeDefs = IM.challenges;
    }
    CC.roadDefs = IM.roads;
    // Trailer shots are consumed by tools/trailer.js, not the gameplay loop,
    // but expose them here so the patch is queryable from the game console.
    CC.trailerShots = Array.isArray(edits.trailerShots) ? edits.trailerShots : [];
    CC.missions = Array.isArray(edits.missions) ? edits.missions : [];
    return true;
  };

  /* ---------- Golden Dragon turnaround-loop helpers ---------- */
  let _gdLoopCache = null;
  let _gdRoadsRef = null;
  function gdLoopData() {
    const roads = CC.roadDefs || [];
    if (_gdLoopCache && _gdRoadsRef === roads) return _gdLoopCache;
    const loop = roads.find(function (r) { return r && r.name === 'River Port Loop'; });
    _gdRoadsRef = roads;
    if (!loop || !Array.isArray(loop.points) || loop.points.length < 4) { _gdLoopCache = null; return null; }
    let pts = loop.points.map(function (p) { return [Number(p[0]), Number(p[1])]; });
    if (pts.length > 2) {
      const a = pts[0], b = pts[pts.length - 1];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05) pts = pts.slice(0, -1);
    }
    const halfW = Math.max(2, (Number(loop.width) || 6) * 0.5);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, sumZ = 0;
    for (let i = 0; i < pts.length; i++) {
      minX = Math.min(minX, pts[i][0]); maxX = Math.max(maxX, pts[i][0]);
      minZ = Math.min(minZ, pts[i][1]); maxZ = Math.max(maxZ, pts[i][1]);
      sumZ += pts[i][1];
    }
    const midZ = (minZ + maxZ) * 0.5;
    // Straight top/bottom road edges: use the road centreline extents on the
    // straight sides so the fitted oval never protrudes onto asphalt.
    let topStraight = -Infinity, bottomStraight = -Infinity;
    const insetX = (maxX - minX) * 0.16;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (p[0] <= minX + insetX || p[0] >= maxX - insetX) continue;
      if (p[1] < midZ) topStraight = Math.max(topStraight, p[1]);
      else bottomStraight = Math.max(bottomStraight, p[1]);
    }
    if (!isFinite(topStraight)) topStraight = minZ + 1.26;
    if (!isFinite(bottomStraight)) bottomStraight = maxZ - 1.26;
    const inner = {
      minX: minX + halfW,
      maxX: maxX - halfW,
      minZ: topStraight + halfW,
      maxZ: bottomStraight - halfW
    };
    _gdLoopCache = {
      road: loop, ptsRef: loop.points, pts: pts, halfW: halfW, inner: inner,
      minX: minX - 0.5, maxX: maxX + 0.5, minZ: minZ - 0.5, maxZ: maxZ + 0.5
    };
    return _gdLoopCache;
  }
  function pointInLoopPoly(x, z, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], zi = pts[i][1], xj = pts[j][0], zj = pts[j][1];
      if (((zi > z) !== (zj > z)) &&
          (x < (xj - xi) * (z - zi) / ((zj - zi) || 1e-9) + xi)) inside = !inside;
    }
    return inside;
  }
  function distToPoly(x, z, pts) {
    let best = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const l2 = dx * dx + dz * dz || 1e-9;
      let t = ((x - a[0]) * dx + (z - a[1]) * dz) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = a[0] + dx * t, pz = a[1] + dz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < best) best = d;
    }
    return best;
  }
  CC.goldenDragonLoopInnerBounds = function () {
    const d = gdLoopData();
    if (!d) return null;
    return {
      minX: d.inner.minX, maxX: d.inner.maxX,
      minZ: d.inner.minZ, maxZ: d.inner.maxZ
    };
  };
  CC.inGoldenDragonLoopInterior = function (x, z, margin) {
    const d = gdLoopData();
    if (!d || !isFinite(x) || !isFinite(z)) return false;
    if (x < d.minX || x > d.maxX || z < d.minZ || z > d.maxZ) return false;
    const m = margin == null ? 0 : Number(margin) || 0;
    if (!pointInLoopPoly(x, z, d.pts)) return false;
    return distToPoly(x, z, d.pts) > d.halfW + m;
  };
  CC.goldenDragonLoopInfo = function () {
    const d = gdLoopData();
    if (!d) return null;
    return {
      pts: d.pts.map(function (p) { return p.slice(); }),
      halfWidth: d.halfW,
      innerBounds: CC.goldenDragonLoopInnerBounds()
    };
  };

  // Remove any scenery/prop obstacle left inside the new river-port road
  // corridor. Runs late in the world build, after every prop/vehicle stage
  // has populated CC.World.obstacles, while preserving our own road guard
  // rails and the port's security fence/gate/guardhouse/lamp colliders.
  CC.clearRiverPortRoadObstacles = function () {
    // ImageMap.apply() installs its own legacy coast/surface overrides after
    // MapEditsRuntime load, so re-assert the paved river-port pad here once
    // the final wrapper chain exists.
    if (!CC._riverPortPadSurfacePatched && CC.inRiverPortPad) {
      CC._riverPortPadSurfacePatched = true;
      const prevSurfaceAt = CC.surfaceAt;
      CC.surfaceAt = function (x, z) {
        if (CC.inRiverPortPad(x, z)) return 'paved';
        return prevSurfaceAt ? prevSurfaceAt.call(CC, x, z) : 'grass';
      };
      if (CC.coast && typeof CC.coast.isWater === 'function') {
        const prevIsWater = CC.coast.isWater;
        CC.coast.isWater = function (x, z) {
          if (CC.inRiverPortPad(x, z)) return false;
          return prevIsWater.call(CC, x, z);
        };
      }
      if (CC.coast && typeof CC.coast.distanceToWater === 'function') {
        const prevDist = CC.coast.distanceToWater;
        CC.coast.distanceToWater = function (x, z) {
          const d = prevDist.call(CC, x, z);
          return CC.inRiverPortPad(x, z) ? Math.max(d, 2) : d;
        };
      }
    }
    if (!CC.World || !Array.isArray(CC.World.obstacles)) return 0;
    const names = {
      'River Port Road': 1, 'River Port Road South': 1,
      'River Port Loop': 1, 'Golden Dragon Access': 1
    };
    const segs = (CC.roadSegments || []).filter(function (sg) {
      const r = CC.roadDefs && CC.roadDefs[sg.roadIndex];
      return !!(r && names[r.name]);
    });
    if (!segs.length) return 0;
    const keep = {
      guardrail: 1, port_fence: 1, port_gate_post: 1, port_guardhouse: 1,
      parking_lot_lamp: 1, port_gate: 1
    };
    let removed = 0;
    const list = CC.World.obstacles;
    for (let i = list.length - 1; i >= 0; i--) {
      const o = list[i];
      if (!o || keep[o.type]) continue;
      const ox = o.x, oz = o.z;
      if (!isFinite(ox) || !isFinite(oz)) continue;
      let inWay = false;
      for (let si = 0; si < segs.length && !inWay; si++) {
        const sg = segs[si];
        const dx = sg.bx - sg.ax, dz = sg.bz - sg.az;
        const l2 = dx * dx + dz * dz || 1e-6;
        let t = ((ox - sg.ax) * dx + (oz - sg.az) * dz) / l2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const px = sg.ax + dx * t, pz = sg.az + dz * t;
        const dist = Math.hypot(ox - px, oz - pz);
        const or = o.box && o.hx > 0 && o.hz > 0 ? Math.max(o.hx, o.hz) : (o.r || 0.5);
        if (dist <= sg.width * 0.5 + 1.8 + or) inWay = true;
      }
      if (!inWay && CC.inRiverPortPad && CC.inRiverPortPad(ox, oz) &&
          /^(tree|rock|palm|bush|shrub|wildflower|flower|grass|dune)$/.test(o.type || '')) {
        inWay = true;
      }
      if (inWay) { list.splice(i, 1); removed++; }
    }
    // The Golden Dragon turnaround loop interior is reserved for the
    // ornate Chinese garden median: strip every old obstacle/prop/sign there.
    if (CC.inGoldenDragonLoopInterior) {
      for (let j = list.length - 1; j >= 0; j--) {
        const o = list[j];
        if (!o || !isFinite(o.x) || !isFinite(o.z)) continue;
        if (CC.inGoldenDragonLoopInterior(o.x, o.z, 0.05)) {
          list.splice(j, 1);
          removed++;
        }
      }
    }
    if (removed && CC.Details) CC.Details.riverPortRoadObstaclesRemoved = removed;
    return removed;
  };

  // Remove any remaining visual props/signs inside the Golden Dragon loop
  // interior before StaticBatcher bakes static scenery and before the garden
  // median is installed.
  CC.clearGoldenDragonLoopInterior = function (scene) {
    if (!scene || !CC.inGoldenDragonLoopInterior) return 0;
    let removed = 0;
    const list = (CC.World && CC.World.obstacles) || [];
    for (let i = list.length - 1; i >= 0; i--) {
      const o = list[i];
      if (o && isFinite(o.x) && isFinite(o.z) && CC.inGoldenDragonLoopInterior(o.x, o.z, 0.05)) {
        list.splice(i, 1); removed++;
      }
    }
    const keepName = /terrain|road-surface|road-shoulder|water|sky|ocean|river|lake|grass|garden|island|ground/i;
    const children = scene.children.slice();
    const tmp = new THREE.Vector3();
    for (let i = children.length - 1; i >= 0; i--) {
      const ch = children[i];
      if (!ch || ch.isScene || ch.isLight || ch === scene) continue;
      if (ch.name && keepName.test(ch.name)) continue;
      if (ch.isInstancedMesh) continue; // map-wide instanced layers, handled at placement time
      ch.getWorldPosition(tmp);
      if (!isFinite(tmp.x) || !isFinite(tmp.z)) continue;
      if (!CC.inGoldenDragonLoopInterior(tmp.x, tmp.z, 0.05)) continue;
      // Don't remove the ground/road/terrain shells: only discrete scene props.
      if (ch.isMesh) {
        if (!ch.geometry) continue;
        if (!ch.geometry.boundingSphere) ch.geometry.computeBoundingSphere();
        const bs = ch.geometry.boundingSphere;
        if (!bs || bs.radius > 14) continue;
      }
      if (ch.parent === scene) {
        scene.remove(ch);
        removed++;
      }
    }
    if (CC.Details) CC.Details.goldenDragonLoopInteriorCleared = removed;
    return removed;
  };

  // Install and drive the standalone OrnateChineseGardenPSX median in the
  // middle of the Golden Dragon turnaround loop (statue facing the river).
  CC.installGoldenDragonGarden = function (scene, Game) {
    if (!scene || CC.GoldenDragonGarden) return CC.GoldenDragonGarden || null;
    const ctor = CC.createOrnateChineseGardenPSX || window.createOrnateChineseGardenPSX;
    if (typeof ctor !== 'function') {
      if (window.console) console.warn('[GoldenDragonGarden] OrnateChineseGardenPSX module not loaded');
      return null;
    }
    const bounds = CC.goldenDragonLoopInnerBounds();
    if (!bounds) return null;
    const cx = (bounds.minX + bounds.maxX) * 0.5;
    const cz = (bounds.minZ + bounds.maxZ) * 0.5; const gy = CC.heightAt ? CC.heightAt(cx, cz) : 0;
    // Statue faces the river: nearest point on the river centreline.
    let riverDirX = 1, riverDirZ = 0;
    const riverPts = (CC.river && CC.river.points) || [];
    if (riverPts.length) {
      let bestD = Infinity, bx = cx + 100, bz = cz;
      for (let i = 0; i < riverPts.length - 1; i++) {
        const a = riverPts[i], b = riverPts[i + 1];
        const dx = b.x - a.x, dz = b.z - a.z;
        const l2 = dx * dx + dz * dz || 1;
        let t = ((cx - a.x) * dx + (cz - a.z) * dz) / l2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const px = a.x + dx * t, pz = a.z + dz * t;
        const d = Math.hypot(px - cx, pz - cz);
        if (d < bestD) { bestD = d; bx = px; bz = pz; }
      }
      const len = Math.hypot(bx - cx, bz - cz) || 1;
      riverDirX = (bx - cx) / len; riverDirZ = (bz - cz) / len;
    }
    // Root yaw π: local +Z (entry gap side) points north toward the Golden
    // Dragon Restaurant; local -X points east toward the river.
    const rootYaw = Math.PI;
    // Desired local facing vector = inverse(rootYaw) * world river direction.
    const localDirX = -riverDirX, localDirZ = -riverDirZ;
    const statueYaw = Math.atan2(localDirX, localDirZ);
    const garden = ctor({
      parent: scene,
      x: cx, y: gy, z: cz,
      rotationY: rootYaw,
      loopInnerBounds: bounds,
      curbInset: 0.15,
      length: bounds.maxX - bounds.minX - 0.3,
      width: bounds.maxZ - bounds.minZ - 0.3,
      enableAudio: true,
      statueYaw: statueYaw,
      isNight: !!(CC.Weather && CC.Weather.night > 0.45)
    });
    garden.group.name = 'GoldenDragonOrnateChineseGarden'; garden.updateColliders();
    // Register world obstacles for player/vehicle collision.
    const obstacles = CC.World && CC.World.obstacles;
    if (obstacles) {
      for (let i = 0; i < garden.colliders.length; i++) {
        const b = garden.colliders[i];
        const hx = Math.max(0.05, (b.max.x - b.min.x) * 0.5);
        const hz = Math.max(0.05, (b.max.z - b.min.z) * 0.5);
        obstacles.push({
          x: (b.min.x + b.max.x) * 0.5,
          z: (b.min.z + b.max.z) * 0.5,
          y: gy,
          box: true, hx: hx, hz: hz,
          r: Math.hypot(hx, hz),
          type: 'garden_median'
        });
      }
    }
    // Walkable garden ballast / flagstone surface inside the oval.
    if (CC._surfaceProviders) {
      const halfL = garden.length * 0.5;
      const halfW = garden.width * 0.5;
      CC._surfaceProviders.push(function (x, z) {
        if (!isFinite(x) || !isFinite(z)) return null;
        const lx = x - cx, lz = z - cz;
        if (Math.abs(lx) >= halfL || Math.abs(lz) >= halfW) return null;
        const v = Math.pow(Math.abs(lx) / halfL, 2.5) + Math.pow(Math.abs(lz) / halfW, 2.5);
        if (v > 1) return null;
        return gy + 0.25;
      });
    }
    let lastNight = !!(CC.Weather && CC.Weather.night > 0.45);
    let windSmooth = 0.2;
    CC.GoldenDragonGarden = {
      garden: garden,
      group: garden.group,
      bounds: bounds,
      center: { x: cx, y: gy, z: cz },
      riverDir: { x: riverDirX, z: riverDirZ },
      statueYaw: statueYaw,
      update: function (dt, playerPos) {
        if (!CC.GoldenDragonGarden) return;
        const storm = CC.StormSystem && CC.StormSystem.ready ? CC.StormSystem : null;
        const rawWind = storm ? storm.windNorm : (CC.Weather ? (CC.Weather.wind || 0) : 0);
        windSmooth += (rawWind - windSmooth) * Math.min(1, dt * 1.5);
        garden.update(dt, playerPos, windSmooth);
        const night = !!(CC.Weather && CC.Weather.night > 0.45);
        if (night !== lastNight) {
          lastNight = night;
          garden.setNightMode(night);
        }
      },
      setNightMode: function (n) { lastNight = !!n; garden.setNightMode(!!n); },
      unlockAudio: function () { garden.unlockAudio(); }
    };
    return CC.GoldenDragonGarden;
  };

  function pointInPoly(x, z, pts) {
    // Ray casting on x/z polygon points [[x,z], ...]
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], zi = pts[i][1];
      const xj = pts[j][0], zj = pts[j][1];
      const intersect = ((zi > z) !== (zj > z)) &&
        (x < (xj - xi) * (z - zi) / ((zj - zi) || 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  // Cached polygon bounding boxes for the fallback path; the normal runtime
  // path uses the per-pixel editorTerrainType raster (O(1) per query).
  let _terrainAreaBoxes = null, _terrainAreaRef = null, _terrainAreaCount = -1;
  function terrainAreaBoxes() {
    const areas = CC.terrainAreas || [];
    if (_terrainAreaRef === areas && _terrainAreaCount === areas.length) return _terrainAreaBoxes;
    _terrainAreaRef = areas;
    _terrainAreaCount = areas.length;
    _terrainAreaBoxes = areas.map(function (a) {
      const pts = a && a.points;
      if (!Array.isArray(pts) || pts.length < 3) return null;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (!p) continue;
        if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
        if (p[1] < minZ) minZ = p[1]; if (p[1] > maxZ) maxZ = p[1];
      }
      if (!isFinite(minX)) return null;
      // Build edge list and Z-band buckets so exact point-in-polygon tests
      // only touch edges that can cross the query's horizontal ray.
      const edges = [];
      const binH = Math.max(4, (maxZ - minZ) / 128 || 8);
      const binCount = Math.max(1, Math.min(256, Math.ceil((maxZ - minZ) / binH + 1)));
      const bins = new Array(binCount);
      for (let i = 0; i < binCount; i++) bins[i] = [];
      let j = pts.length - 1;
      for (let i = 0; i < pts.length; j = i++) {
        const pi = pts[i], pj = pts[j];
        if (!pi || !pj) continue;
        const zi = pi[1], zj = pj[1];
        if (zi === zj) continue; // horizontal edges never cross a ray
        const idx = edges.length;
        edges.push({ xi: pi[0], zi: zi, xj: pj[0], zj: zj });
        const zlo = zi < zj ? zi : zj, zhi = zi > zj ? zi : zj;
        let b0 = Math.floor((zlo - minZ) / binH);
        let b1 = Math.floor((zhi - minZ) / binH);
        if (b0 < 0) b0 = 0; if (b1 >= binCount) b1 = binCount - 1;
        for (let b = b0; b <= b1; b++) bins[b].push(idx);
      }
      return { a: a, pts: pts, minX: minX, maxX: maxX, minZ: minZ, maxZ: maxZ,
        edges: edges, bins: bins, binH: binH };
    });
    return _terrainAreaBoxes;
  }
  function terrainAreaAt(x, z) {
    // Fast raster lookup once applyTerrainAreas() has baked the same polygon
    // stack into IM.editorTerrainType (identical draw order / last-wins).
    if (CC.editorTerrainTypeAt) {
      const code = CC.editorTerrainTypeAt(x, z);
      if (code === 1) return 'land';
      if (code === 2) return 'beach';
      if (code === 3) return 'water';
      return null;
    }
    // Exact polygon test accelerated with cached boxes and z-binned edges.
    const boxes = terrainAreaBoxes();
    for (let i = boxes.length - 1; i >= 0; i--) {
      const b = boxes[i];
      if (!b) continue;
      if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
      const bin = Math.floor((z - b.minZ) / b.binH);
      if (bin < 0 || bin >= b.bins.length) continue;
      const list = b.bins[bin], edges = b.edges;
      let inside = false;
      for (let k = 0; k < list.length; k++) {
        const e = edges[list[k]];
        const zi = e.zi, zj = e.zj;
        if (((zi > z) !== (zj > z)) &&
            (x < (e.xj - e.xi) * (z - zi) / ((zj - zi) || 1e-9) + e.xi)) {
          inside = !inside;
        }
      }
      if (inside) return b.a.type || 'land';
    }
    return null;
  }

  // Paint editor-drawn terrain areas onto the baked terrain canvas/masks.
  // Called after ImageMap.paintTerrain() / apply() so visual and class data match.
  CC.applyTerrainAreas = function (IM) {
    const areas = CC.terrainAreas || [];
    if (!IM) return false;
    const W = IM.W, H = IM.H;
    // Fast lookup for height/water logic (0 none, 1 land/grass, 2 beach, 3 water).
    if (W && H) {
      IM.editorTerrainType = new Uint8Array(W * H);
      CC.editorTerrainTypeAt = function (x, z) {
        const Cw = CC.C && CC.C.WORLD;
        if (!Cw || !IM.editorTerrainType) return 0;
        const ix = Math.floor((x - Cw.minX) / (Cw.maxX - Cw.minX) * W);
        const iy = Math.floor((z - Cw.minZ) / (Cw.maxZ - Cw.minZ) * H);
        if (ix < 0 || iy < 0 || ix >= W || iy >= H) return 0;
        return IM.editorTerrainType[iy * W + ix] || 0;
      };
    }
    if (!areas.length) return false;
    if (!W || !H || !IM.ground || !IM.classes) return false;
    const C = CC.C;
    if (!C || !C.WORLD) return false;
    const sx = W / (C.WORLD.maxX - C.WORLD.minX);
    const sy = H / (C.WORLD.maxZ - C.WORLD.minZ);
    const rgba = IM.ground;
    const classes = IM.classes;
    const editorType = IM.editorTerrainType;
    // CLS values mirror imagemap.js exactly (WATER=1, GRASS=2, ROAD=3,
    // BUILDING=4, SAND=5, FOREST=6, MARSH=7). A mismatched table here stamped
    // beach areas as ROAD and broke water/sand classification.
    const CLS = { NONE:0, WATER:1, GRASS:2, ROAD:3, BUILDING:4, SAND:5, FOREST:6, MARSH:7 };

    // Precompute bboxes for speed.
    const boxed = areas.map(function (a) {
      const pts = (a && a.points) || [];
      let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
      for (let i=0;i<pts.length;i++){ const p=pts[i]; if(!p) continue;
        if(p[0]<minX) minX=p[0]; if(p[0]>maxX) maxX=p[0];
        if(p[1]<minZ) minZ=p[1]; if(p[1]>maxZ) maxZ=p[1]; }
      return { a:a, minX:minX, maxX:maxX, minZ:minZ, maxZ:maxZ };
    }).filter(function(b){ return isFinite(b.minX) && b.a && Array.isArray(b.a.points) && b.a.points.length>=3; });
    if (!boxed.length) return false;

    function noise2(x, y) {
      const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
      return n - Math.floor(n);
    }

    for (let y = 0; y < H; y++) {
      const wz = C.WORLD.minZ + (y + 0.5) / sy;
      for (let bi = 0; bi < boxed.length; bi++) {
        const b = boxed[bi];
        if (wz < b.minZ || wz > b.maxZ) continue;
        // scan x range
        const x0 = Math.max(0, Math.floor((b.minX - C.WORLD.minX) * sx));
        const x1 = Math.min(W - 1, Math.ceil((b.maxX - C.WORLD.minX) * sx));
        for (let x = x0; x <= x1; x++) {
          const wx = C.WORLD.minX + (x + 0.5) / sx;
          if (wx < b.minX || wx > b.maxX) continue;
          if (!pointInPoly(wx, wz, b.a.points)) continue;
          const i = y * W + x;
          const p = i * 4;
          const jitter = ((i * 7 + y * 13) % 11) - 5;
          const type = b.a.type || 'land';
          if (type === 'water') {
            classes[i] = CLS.WATER;
            if (editorType) editorType[i] = 3;
            // water-like blue; keep some variation
            const shallow = 0.35;
            rgba[p] = 30 + shallow * 44 + jitter * 0.4;
            rgba[p + 1] = 88 + shallow * 60 + jitter * 0.4;
            rgba[p + 2] = 126 + shallow * 48 + jitter * 0.4;
            rgba[p + 3] = 255;
          } else if (type === 'beach' || type === 'sand') {
            classes[i] = CLS.SAND;
            if (editorType) editorType[i] = 2;
            rgba[p] = 214 + jitter; rgba[p + 1] = 194 + jitter; rgba[p + 2] = 146 + jitter; rgba[p + 3] = 255;
          } else if (type === 'grass') {
            classes[i] = CLS.GRASS;
            if (editorType) editorType[i] = 1;
            const fine = noise2(x, y), mid = noise2(x >> 2, y >> 2), broad = noise2(x >> 4, y >> 4);
            const blade = fine > 0.93 ? 24 : (fine < 0.08 ? -20 : 0);
            const shade = (mid - 0.5) * 30 + (broad - 0.5) * 24 + jitter * 0.7 + blade;
            rgba[p] = 96 + shade; rgba[p + 1] = 149 + shade * 0.9; rgba[p + 2] = 61 + shade * 0.55; rgba[p + 3] = 255;
          } else { // land / dirt / default
            classes[i] = CLS.GRASS;
            if (editorType) editorType[i] = 1;
            const fine = noise2(x, y), mid = noise2(x >> 2, y >> 2), broad = noise2(x >> 4, y >> 4);
            const shade = (mid - 0.5) * 18 + (broad - 0.5) * 14 + jitter * 0.5;
            rgba[p] = 118 + shade; rgba[p + 1] = 128 + shade * 0.9; rgba[p + 2] = 88 + shade * 0.6; rgba[p + 3] = 255;
          }
        }
      }
    }

    // Rebuild water/land masks and distance fields so shoreline-dependent
    // rendering/sampling stays consistent with the edited terrain.
    if (typeof IM.distWater !== 'undefined' || typeof IM.distLand !== 'undefined') {
      const n = W * H;
      const waterMask = new Uint8Array(n);
      const landMask = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        const w = classes[i] === CLS.WATER ? 1 : 0;
        waterMask[i] = w;
        landMask[i] = w ? 0 : 1;
      }
      // chamfer exists as a local function inside imagemap.js; if not exposed, skip distances.
      if (typeof IM._chamfer === 'function') {
        IM.distWater = IM._chamfer(waterMask, W, H);
        IM.distLand = IM._chamfer(landMask, W, H);
      } else if (typeof CC._chamfer === 'function') {
        IM.distWater = CC._chamfer(waterMask, W, H);
        IM.distLand = CC._chamfer(landMask, W, H);
      }
      // Store masks for debugging/tools.
      IM._waterMask = waterMask;
      IM._landMask = landMask;
    }

    // Refresh the THREE texture if it exists.
    if (IM.texture) {
      // If the texture was built from a canvas, redraw it from the RGBA buffer.
      if (IM.groundCanvas && IM.groundCanvas.getContext) {
        const ctx = IM.groundCanvas.getContext('2d');
        const img = ctx.createImageData(W, H);
        img.data.set(rgba);
        ctx.putImageData(img, 0, 0);
      }
      IM.texture.needsUpdate = true;
    }

    // If water was already created, refresh its masks so editor land/water
    // areas show correctly in 3D.
    if (CC.RetroWater && typeof CC.RetroWater.refreshMasks === 'function') {
      CC.RetroWater.refreshMasks();
    }

    // Patch inWater so gameplay water matches editor terrain areas.
    // Land/grass/beach areas override water; water areas add water.
    if (!IM._terrainAreaPatched) {
      const baseInWater = IM.inWater ? IM.inWater.bind(IM) : null;
      IM.inWater = function (x, z) {
        const t = terrainAreaAt(x, z);
        if (t === 'water') return true;
        if (t === 'land' || t === 'grass' || t === 'beach' || t === 'sand') return false;
        return baseInWater ? baseInWater(x, z) : false;
      };
      // Also patch coast.isWater if it delegates differently.
      if (CC.coast && !CC.coast._terrainAreaPatched && typeof CC.coast.isWater === 'function') {
        const baseCoastIsWater = CC.coast.isWater.bind(CC.coast);
        CC.coast.isWater = function (x, z) {
          const t = terrainAreaAt(x, z);
          if (t === 'water') return true;
          if (t === 'land' || t === 'grass' || t === 'beach' || t === 'sand') return false;
          return baseCoastIsWater(x, z);
        };
        CC.coast._terrainAreaPatched = true;
      }
      if (CC.coast && !CC.coast._terrainAreaDistPatched && typeof CC.coast.distanceToWater === 'function') {
        const baseCoastDist = CC.coast.distanceToWater.bind(CC.coast);
        CC.coast.distanceToWater = function (x, z) {
          const t = terrainAreaAt(x, z);
          const d = baseCoastDist(x, z);
          if (t === 'water') return Math.min(d, -1.5);
          if (t === 'land' || t === 'grass' || t === 'beach' || t === 'sand') return Math.max(d, 1.5);
          return d;
        };
        CC.coast._terrainAreaDistPatched = true;
      }
      IM._terrainAreaPatched = true;
    }

    return true;
  };

  // Elevation imported by the editor is added on top of the painted terrain.
  // Called at the end of ImageMap.apply(), once CC.heightAt is final.
  CC.applyMapElevation = function () {
    if (CC._mapElevationApplied) return;
    const e = CC.mapEdits && CC.mapEdits.elevation;
    if (!e) return;
    const hills = Array.isArray(e.hills) ? e.hills : [];
    const points = Array.isArray(e.points) ? e.points : [];
    const grid = e.grid || null;
    if (!hills.length && !points.length && !grid) return;

    function bump(x, z, hx, hz, height, radius) {
      const r = Math.max(1, Number(radius) || 25);
      const d = Math.hypot(x - hx, z - hz);
      if (d >= r) return 0;
      const t = 1 - d / r;
      return (Number(height) || 0) * t * t;
    }

    const island = CC.PortalIsland;
    function inIsland(x, z) {
      return !!(island && island.onIsland && island.onIsland(x, z));
    }

    function extra(x, z) {
      // The portal island has its own flat surface; the hill must not rise
      // through it (it still shapes the terrain outside the island).
      if (inIsland(x, z)) return 0;
      let add = 0;
      hills.forEach(function (h) {
        const r = Math.max(1, Number(h.r) || 25);
        if (Math.abs(x - h.x) < r && Math.abs(z - h.z) < r) add += bump(x, z, h.x, h.z, h.h, r);
      });
      points.forEach(function (h) {
        const r = Math.max(1, Number(h.r) || 25);
        if (Math.abs(x - h.x) < r && Math.abs(z - h.z) < r) add += bump(x, z, h.x, h.z, h.h, r);
      });
      if (grid && Array.isArray(grid.values) && grid.width > 0 && grid.height > 0 &&
          x >= grid.minX && z >= grid.minZ &&
          x <= grid.minX + (grid.width - 1) * (Number(grid.cell) || 1) &&
          z <= grid.minZ + (grid.height - 1) * (Number(grid.cell) || 1)) {
        const cell = Number(grid.cell) || 1;
        const gx = Math.min(grid.width - 1, Math.max(0, (x - grid.minX) / cell));
        const gz = Math.min(grid.height - 1, Math.max(0, (z - grid.minZ) / cell));
        const x0 = Math.floor(gx), z0 = Math.floor(gz);
        const x1 = Math.min(grid.width - 1, x0 + 1), z1 = Math.min(grid.height - 1, z0 + 1);
        const tx = gx - x0, tz = gz - z0;
        const v = function (ix, iz) { return Number(grid.values[iz * grid.width + ix]) || 0; };
        add += (1 - tx) * (1 - tz) * v(x0, z0) + tx * (1 - tz) * v(x1, z0) +
          (1 - tx) * tz * v(x0, z1) + tx * tz * v(x1, z1);
      }
      return add;
    }

    const baseHeight = CC.heightAt;
    CC.heightAt = function (x, z) {
      if (inIsland(x, z) && island.heightAt) return island.heightAt(x, z);
      return baseHeight(x, z) + extra(x, z);
    };
    if (CC.groundHeightAt) {
      const baseGround = CC.groundHeightAt;
      CC.groundHeightAt = function (x, z) {
        if (inIsland(x, z) && island.groundHeightAt) return island.groundHeightAt(x, z);
        return baseGround(x, z) + extra(x, z);
      };
    }

    // Raised elevation is land: hills painted over open sea in the expanded
    // sections must not stay sea-classified (that left them as disconnected
    // bumps in the ocean with water washing between them). Rasterize hill
    // footprints into the editor terrain-type grid (drives water masks and
    // land height clamps) and teach the water tests about the new land.
    const IM = CC.ImageMap;
    if (IM && IM.editorTerrainType && IM.W && IM.H && CC.C && CC.C.WORLD) {
      const W = CC.C.WORLD, et = IM.editorTerrainType;
      const markHill = function (hx, hz, r, height) {
        const rad = Math.max(1, Number(r) || 25);
        // Direct disc test for a single bump: bump>0.5 iff d < r*(1-sqrt(0.5/h)).
        // (Sums of neighbours can only widen this, so the raster is a hair
        // conservative at overlaps — the isWater patch below uses extra().)
        let rEff = rad;
        if (height != null) {
          const hgt = Number(height) || 0;
          if (hgt <= 0.5) return;
          rEff = rad * (1 - Math.sqrt(0.5 / hgt));
          if (rEff <= 0) return;
        }
        const x0 = Math.max(0, Math.floor((hx - rEff - W.minX) / (W.maxX - W.minX) * IM.W));
        const x1 = Math.min(IM.W - 1, Math.ceil((hx + rEff - W.minX) / (W.maxX - W.minX) * IM.W));
        const z0 = Math.max(0, Math.floor((hz - rEff - W.minZ) / (W.maxZ - W.minZ) * IM.H));
        const z1 = Math.min(IM.H - 1, Math.ceil((hz + rEff - W.minZ) / (W.maxZ - W.minZ) * IM.H));
        const rEff2 = rEff * rEff;
        for (let py = z0; py <= z1; py++) {
          const wz = W.minZ + (py + 0.5) / IM.H * (W.maxZ - W.minZ);
          for (let px = x0; px <= x1; px++) {
            const wx = W.minX + (px + 0.5) / IM.W * (W.maxX - W.minX);
            const dx = wx - hx, dz = wz - hz;
            if (height != null ? (dx * dx + dz * dz < rEff2) : (extra(wx, wz) > 0.5)) {
              et[py * IM.W + px] = 1;
            }
          }
        }
      };
      hills.forEach(function (h) { markHill(h.x, h.z, h.r, h.h); });
      points.forEach(function (h) { markHill(h.x, h.z, h.r || 25, h.h); });
      if (grid && Array.isArray(grid.values) && grid.width > 0 && grid.height > 0) {
        const cell = Number(grid.cell) || 1;
        for (let gz = 0; gz < grid.height; gz++) {
          for (let gx = 0; gx < grid.width; gx++) {
            if (!(Number(grid.values[gz * grid.width + gx]) > 0.5)) continue;
            markHill(grid.minX + gx * cell, grid.minZ + gz * cell, cell * 0.75);
          }
        }
      }
    }
    if (CC.coast && typeof CC.coast.isWater === 'function' && !CC.coast._elevationLandPatched) {
      const baseCoastIsWater = CC.coast.isWater;
      CC.coast.isWater = function (x, z) {
        if (extra(x, z) > 0.5) return false;
        return baseCoastIsWater(x, z);
      };
      CC.coast._elevationLandPatched = true;
    }
    if (CC.coast && typeof CC.coast.distanceToWater === 'function' && !CC.coast._elevationDistPatched) {
      const baseCoastDist = CC.coast.distanceToWater;
      CC.coast.distanceToWater = function (x, z) {
        const d = baseCoastDist(x, z);
        return extra(x, z) > 0.5 ? Math.max(d, 2) : d;
      };
      CC.coast._elevationDistPatched = true;
    }
    if (IM && typeof IM.inWater === 'function' && !IM._elevationLandPatched) {
      const baseInWater = IM.inWater;
      IM.inWater = function (x, z) {
        if (extra(x, z) > 0.5) return false;
        return baseInWater(x, z);
      };
      IM._elevationLandPatched = true;
    }

    // Road corridor carving: flatten the ground across each road to a
    // smoothed centreline grade so roads cut cleanly through hills (level
    // across the carriageway, smooth along it) instead of the ribbon
    // slicing/jagging over raw terrain bumps. Applied to both height
    // functions; bridge decks keep their lift via the height delta.
    try {
      const preFlatGround = CC.groundHeightAt;
      const preFlatHeight = CC.heightAt;
      const roadsForFlat = (IM.roads && IM.roads.length ? IM.roads : CC.roadDefs) || [];
      const buckets = new Map();
      const CELL = 16;
      // Numeric cell keys avoid allocating a string per bucket lookup on the
      // very hot terrain height path.
      const cellKey = function (x, z) { return (Math.floor(x / CELL) + 4096) * 8192 + (Math.floor(z / CELL) + 4096); };
      const profiles = [];
      roadsForFlat.forEach(function (road) {
        const pts = road.points;
        if (!pts || pts.length < 2) return;
        const samples = [];
        const segs = [];
        for (let i = 0; i < pts.length - 1; i++) segs.push([pts[i], pts[i + 1]]);
        if (road.closed) segs.push([pts[pts.length - 1], pts[0]]);
        let dist = 0;
        segs.forEach(function (seg) {
          const a = seg[0], b = seg[1];
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          const n = Math.max(1, Math.round(len / 4));
          for (let k = 0; k < n; k++) {
            const t = k / n;
            const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
            samples.push({
              x: x, z: z, s: dist + len * t, g: preFlatGround(x, z),
              bridge: !!(CC.coast && CC.coast.onBridge && CC.coast.onBridge(x, z, 1))
            });
          }
          dist += len;
        });
        const lastPt = pts[pts.length - 1];
        samples.push({ x: lastPt[0], z: lastPt[1], s: dist, g: preFlatGround(lastPt[0], lastPt[1]), bridge: false });
        // The park connector crosses a small natural rise just west of the
        // junction; give it a clean linear grade between the gate and the
        // main-road junction so the pavement stays smooth and cars never dip.
        if (road.name === 'Amusement Park Road' && samples.length > 1) {
          const g0 = samples[0].g;
          const g1 = samples[samples.length - 1].g;
          const sTotal = samples[samples.length - 1].s || 1;
          samples.forEach(function (sm) {
            const t = Math.max(0, Math.min(1, sm.s / sTotal));
            sm.g = g0 + (g1 - g0) * t;
          });
        }
        for (let pass = 0; pass < 2; pass++) {
          const src = samples.map(function (sm) { return sm.g; });
          samples.forEach(function (sm, i) {
            let sum = 0, cnt = 0;
            for (let k = i - 2; k <= i + 2; k++) {
              const j = Math.max(0, Math.min(samples.length - 1, k));
              if (!samples[j].bridge) { sum += src[j]; cnt++; }
            }
            if (cnt) sm.g = sum / cnt;
          });
        }
        const prof = { road: road, width: road.width || 10, samples: samples, segs: segs };
        profiles.push(prof);
      });
      // Junction grade sharing: where roads cross (or a hairpin meets
      // itself), give both profiles the same elevation at the meeting
      // samples, then re-smooth the approaches. Without this the two
      // independently-smoothed grades disagree by ~1 m at the junction
      // and the higher grade pokes through the lower road's pavement.
      {
        const tmpBuckets = new Map();
        profiles.forEach(function (prof) {
          prof.samples.forEach(function (sm) {
            const key = cellKey(sm.x, sm.z);
            let arr = tmpBuckets.get(key);
            if (!arr) { arr = []; tmpBuckets.set(key, arr); }
            arr.push({ prof: prof, sm: sm });
          });
        });
        const adjust = new Map();
        const addAdj = function (sm, v) {
          const e = adjust.get(sm) || { sum: 0, n: 0 };
          e.sum += v; e.n++;
          adjust.set(sm, e);
        };
        profiles.forEach(function (prof) {
          prof.samples.forEach(function (sm) {
            const cx = Math.floor(sm.x / CELL), cz = Math.floor(sm.z / CELL);
            for (let gx = cx - 1; gx <= cx + 1; gx++) {
              for (let gz = cz - 1; gz <= cz + 1; gz++) {
                const arr = tmpBuckets.get(gx + ',' + gz);
                if (!arr) continue;
                for (const other of arr) {
                  if (other.sm === sm) continue;
                  if (other.prof === prof && Math.abs(other.sm.s - sm.s) < 40) continue;
                  if (Math.hypot(sm.x - other.sm.x, sm.z - other.sm.z) >= 14) continue;
                  const avg = (sm.g + other.sm.g) * 0.5;
                  addAdj(sm, avg);
                  addAdj(other.sm, avg);
                  sm.junction = true;
                  other.sm.junction = true;
                }
              }
            }
          });
        });
        adjust.forEach(function (e, sm) { sm.g = e.sum / e.n; });
        // Final smoothing pass (junction samples keep their shared grade).
        profiles.forEach(function (prof) {
          const src = prof.samples.map(function (sm) { return sm.g; });
          prof.samples.forEach(function (sm, i) {
            if (sm.junction) return;
            let sum = 0, cnt = 0;
            for (let k = i - 2; k <= i + 2; k++) {
              const j = Math.max(0, Math.min(prof.samples.length - 1, k));
              if (!prof.samples[j].bridge) { sum += src[j]; cnt++; }
            }
            if (cnt) sm.g = sum / cnt;
          });
        });
        // Fill the query buckets only now that grades are final. Store the
        // station x/z alongside s so hot queries do not binary-search back.
        profiles.forEach(function (prof) {
          prof.samples.forEach(function (sm) {
            const key = cellKey(sm.x, sm.z);
            let arr = buckets.get(key);
            if (!arr) { arr = []; buckets.set(key, arr); }
            arr.push({ prof: prof, s: sm.s, x: sm.x, z: sm.z });
          });
        });
      }
      // Precompute segment geometry and arc-length offsets once per profile.
      profiles.forEach(function (prof) {
        let acc = 0;
        prof.segInfo = prof.segs.map(function (seg) {
          const a = seg[0], b = seg[1];
          const dx = b[0] - a[0], dz = b[1] - a[1];
          const l2 = dx * dx + dz * dz || 1e-6;
          const segLen = Math.sqrt(l2);
          const info = { ax: a[0], az: a[1], dx: dx, dz: dz, l2: l2, segLen: segLen, start: acc };
          acc += segLen;
          return info;
        });
      });
      // Samples are ~4 m apart but not exactly; interpolate by true arc
      // length (binary search on stored s) or the grade reads from the
      // wrong station and the corridor stops being level.
      const sampleAtS = function (prof, s) {
        const sm = prof.samples;
        if (!sm.length) return null;
        if (s <= sm[0].s) return sm[0];
        let lo = 0, hi = sm.length - 1;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (sm[mid].s < s) lo = mid + 1; else hi = mid;
        }
        const b = sm[lo], a = sm[Math.max(0, lo - 1)];
        const span = (b.s - a.s) || 1;
        const t = Math.max(0, Math.min(1, (s - a.s) / span));
        return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, g: a.g + (b.g - a.g) * t };
      };
      const gradeAtS = function (prof, s) {
        const sm = prof.samples;
        if (!sm.length) return null;
        if (s <= sm[0].s) return sm[0].g;
        let lo = 0, hi = sm.length - 1;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (sm[mid].s < s) lo = mid + 1; else hi = mid;
        }
        const b = sm[lo], a = sm[Math.max(0, lo - 1)];
        const span = (b.s - a.s) || 1;
        const t = Math.max(0, Math.min(1, (s - a.s) / span));
        return a.g + (b.g - a.g) * t;
      };
      const _flatCandProfs = [], _flatCandS = [], _flatCandD = [];
      const flattenGround = function (x, z, h) {
        if (inIsland(x, z)) return h;
        if (CC.coast && CC.coast.onBridge && CC.coast.onBridge(x, z, 1)) return h;
        const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
        // Collect candidate profiles nearby (remembering each one's nearest
        // sample station), then project exactly within a +-24 m window of
        // that station so a hairpin's far arm cannot steal the grade.
        // Reused scratch arrays avoid allocating a Map + result objects for
        // every terrain vertex during generation.
        // Reused scratch arrays: flattenGround runs hundreds of times per
        // frame from pedestrian/traffic height queries.
        const candProfs = _flatCandProfs, candS = _flatCandS, candD = _flatCandD;
        candProfs.length = 0; candS.length = 0; candD.length = 0;
        let nearSample = false;
        for (let gx = cx - 1; gx <= cx + 1; gx++) {
          for (let gz = cz - 1; gz <= cz + 1; gz++) {
            const arr = buckets.get((gx + 4096) * 8192 + (gz + 4096));
            if (!arr) continue;
            for (let ai = 0; ai < arr.length; ai++) {
              const cand = arr[ai];
              const dx = x - cand.x, dz = z - cand.z;
              const d = Math.sqrt(dx * dx + dz * dz);
              if (d < 24) nearSample = true;
              let pi = -1;
              for (let k = 0; k < candProfs.length; k++) {
                if (candProfs[k] === cand.prof) { pi = k; break; }
              }
              if (pi < 0) {
                candProfs.push(cand.prof); candS.push(cand.s); candD.push(d);
              } else if (d < candD[pi]) {
                candS[pi] = cand.s; candD[pi] = d;
              }
            }
          }
        }
        if (!nearSample || !candProfs.length) return h;
        // Blend candidate grades distance-weighted: at junctions where two
        // roads cross, the nearer centreline dominates but the other grade
        // still feathers in, avoiding a cross-slope step on either road.
        let sumW = 0, sumH = 0;
        for (let ci = 0; ci < candProfs.length; ci++) {
          const prof = candProfs[ci];
          const s0 = candS[ci];
          let bd = Infinity, bs = s0;
          const infos = prof.segInfo;
          for (let si = 0; si < infos.length; si++) {
            const seg = infos[si];
            if (!prof.road.closed && (seg.start + seg.segLen < s0 - 24 || seg.start > s0 + 24)) continue;
            let t = ((x - seg.ax) * seg.dx + (z - seg.az) * seg.dz) / seg.l2;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            const px = seg.ax + seg.dx * t, pz = seg.az + seg.dz * t;
            const ddx = x - px, ddz = z - pz;
            const d = Math.sqrt(ddx * ddx + ddz * ddz);
            if (d < bd) { bd = d; bs = seg.start + seg.segLen * t; }
          }
          // Flat well beyond the pavement/shoulder/guardrail line (+8 m):
          // terrain triangles near the edge must have all vertices inside
          // the flat zone or they slice up through the pavement (green
          // patches at crests). Blend out over the next 6 m.
          const halfW = (prof.width || 10) * 0.5 + 8;
          if (bd >= halfW + 6) continue;
          const grade = gradeAtS(prof, bs);
          if (grade == null) continue;
          const t = bd <= halfW ? 1 : 1 - (bd - halfW) / 6;
          const w = t * t * (3 - 2 * t);
          const candH = h + (grade - h) * w;
          const weight = w / (1 + bd);
          sumW += weight;
          sumH += candH * weight;
        }
        return sumW > 0 ? sumH / sumW : h;
      };
      if (profiles.length) {
        CC.groundHeightAt = function (x, z) { return flattenGround(x, z, preFlatGround(x, z)); };
        CC.heightAt = function (x, z) {
          const base = preFlatHeight(x, z);
          if (inIsland(x, z)) return base;
          return base + (CC.groundHeightAt(x, z) - preFlatGround(x, z));
        };
        CC._roadFlatteningApplied = true;
      }
    } catch (err) { /* road flattening is best-effort */ }
    CC._mapElevationApplied = true;
  };

  /* ---------- INAV-style mission planner ----------
     Missions are data only until CC.MissionPlanner.start(index) is called. The
     planner never patches Game.readInput(); game.js calls applyInput() right
     after that function returns and we mutate the analog axes in place. This
     keeps trailer/scripted camera overrides on the original hook. */
  const MISSION_ACTIONS = ['WAYPOINT', 'POSHOLD_TIME', 'JUMP', 'SET_POI', 'LAND'];
  const CM_PER_UNIT = 100;

  function missionNum(value, fallback) {
    const n = Number(value);
    return isFinite(n) ? n : fallback;
  }

  function missionClamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function missionGroundY(x, z) {
    return CC.heightAt ? CC.heightAt(x, z) : 0;
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function finalizeMissionInput(input) {
    input.throttle = 0;
    input.steer = 0;
    input.handbrake = false;
    input.boost = false;
    input.dive = false;
    input.climb = false;
    input.descend = false;
    input.pitch = missionClamp(missionNum(input.pitch, 0), -1, 1);
    input.roll = missionClamp(missionNum(input.roll, 0), -1, 1);
    input.yaw = missionClamp(missionNum(input.yaw, 0), -1, 1);
    input.lift = missionClamp(missionNum(input.lift, 0), -1, 1);
    // Legacy aliases are read by older drones; keep them in sync.
    input.fpvPitch = input.pitch;
    input.fpvRoll = input.roll;
    input.fpvYaw = input.yaw;
  }

  // Fly toward a ground-plane target. Higher speedCmS gives more forward
  // authority (via a larger commanded airspeed), capped by the drone's spec.
  function commandNavigate(input, v, spec, x, z, targetY, speedCmS, radius, enforceAltitude) {
    const dx = x - v.pos.x, dz = z - v.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= radius) return true;
    const headingError = wrapAngle(Math.atan2(dx, dz) - missionNum(v.heading, 0));
    input.yaw = missionClamp(headingError / 0.55, -1, 1);
    const maxSpeed = Math.max(2, missionNum(spec.maxSpeed, 28));
    let desiredSpeed = Math.max(0, missionNum(speedCmS, 1500) / CM_PER_UNIT);
    desiredSpeed = Math.min(desiredSpeed, maxSpeed * 0.9);
    desiredSpeed *= Math.min(1, dist / (radius * 3 + 1));
    const speedError = (desiredSpeed - missionNum(v.speed, 0)) / Math.max(2, maxSpeed * 0.45);
    input.pitch = missionClamp(speedError, -0.2, 1) * Math.max(0.12, Math.cos(headingError));
    input.roll = 0;
    const dy = targetY - v.pos.y;
    // INAV's enforce-altitude keeps the vehicle from sinking toward a lower
    // waypoint while still en route; LAND/RTH call commandHover instead.
    input.lift = (enforceAltitude && dy < 0) ? 0 : missionClamp(dy / 2.5, -0.85, 0.85);
    return false;
  }

  // Damp out drift and hold altitude. Also used by LAND with a downward bias.
  function commandHover(input, v, spec, targetY, landing) {
    const h = missionNum(v.heading, 0);
    const fx = Math.sin(h), fz = Math.cos(h);
    const rx = Math.cos(h), rz = -Math.sin(h);
    const vx = v.velocity ? missionNum(v.velocity.x, 0) : 0;
    const vz = v.velocity ? missionNum(v.velocity.z, 0) : 0;
    const scale = Math.max(2, missionNum(spec.maxSpeed, 28) * 0.4);
    input.pitch = missionClamp(-(vx * fx + vz * fz) / scale, -1, 1);
    input.roll = missionClamp(-(vx * rx + vz * rz) / scale, -1, 1);
    input.yaw = 0;
    const dy = targetY - v.pos.y;
    input.lift = missionClamp(dy / 2.5, -0.85, 0.85);
    if (landing && dy < 0) input.lift = Math.min(input.lift, -0.28);
  }

  const MissionPlanner = (CC.MissionPlanner = {
    active: false,
    missionIndex: -1,
    mission: null,
    waypoint: 0,
    phase: 'idle',
    holdRemaining: 0,
    jumps: 0,
    home: null,
    homeGround: 0,
    poi: null,
    warning: null,
    statusText: 'idle',
    lastInput: null,

    start(index) {
      const list = CC.missions || [];
      if (!list.length) {
        this.statusText = 'no missions in CC.mapEdits.missions';
        return false;
      }
      const i = missionClamp(Math.floor(missionNum(index, 0)), 0, list.length - 1);
      const m = list[i] || {};
      const radiusCm = missionNum(m.nav_wp_radius != null ? m.nav_wp_radius : m.safeRadius, 200);
      const safeCm = missionNum(m.nav_wp_safe_distance != null ? m.nav_wp_safe_distance : m.safeDistance, 500);
      this.active = true;
      this.missionIndex = i;
      this.mission = m;
      this.waypoint = 0;
      this.phase = 'nav';
      this.holdRemaining = 0;
      this.jumps = 0;
      this.home = null;
      this.homeGround = 0;
      this.poi = null;
      this.warning = null;
      this.statusText = 'running';
      this.radius = Math.max(0.5, radiusCm / CM_PER_UNIT);
      this.safeDistance = Math.max(0, safeCm / CM_PER_UNIT);
      this.enforceAltitude = m.nav_wp_enforce_altitude != null
        ? !!m.nav_wp_enforce_altitude : !!m.enforceAltitude;
      this.finalAction = m.finalAction === 'LAND' ? 'LAND' : 'RTH';
      const G = CC.Game;
      if (G && G.started && G.activeKey !== 'fpv' && G.selectVehicle) G.selectVehicle('fpv');
      return true;
    },

    stop() {
      this.active = false;
      this.statusText = 'stopped';
      this.phase = 'idle';
      this.holdRemaining = 0;
      this.lastInput = null;
    },

    // Called from game.js tick() directly after Game.readInput(). Returning
    // without touching input when inactive keeps normal play byte-for-byte.
    applyInput(input, v, dt) {
      if (!this.active || !input || !v || !v.isAircraft || !v.pos) return;
      const step = missionClamp(missionNum(dt, 0), 0, 0.05);
      const spec = v.spec || {};
      if (!this.home) {
        const h = this.mission && this.mission.home;
        const source = h && isFinite(Number(h.x)) && isFinite(Number(h.z))
          ? h : (v.home || v.pos);
        const hx = missionNum(source.x, 0), hz = missionNum(source.z, 0);
        const ground = missionGroundY(hx, hz);
        // RTH approaches at a safe home-relative altitude. Preserve an
        // explicitly exported altCm, otherwise keep at least 2 m AGL.
        const currentCm = Math.round((missionNum(v.pos.y, ground) - ground) * CM_PER_UNIT);
        this.home = {
          x: hx, z: hz,
          altCm: Math.max(200, h && h.altCm != null
            ? missionNum(h.altCm, 200) : currentCm)
        };
        this.homeGround = h && isFinite(Number(h.y))
          ? Number(h.y) : ground;
      }
      const actions = (this.mission && (this.mission.actions || this.mission.waypoints)) || [];
      let guard = 0;
      while (this.active && guard++ < 64) {
        const phase = this.phase;
        if (phase === 'rth') {
          const alt = missionNum(this.home.altCm, 200);
          const targetY = this.homeGround + alt / CM_PER_UNIT;
          const done = commandNavigate(input, v, spec, this.home.x, this.home.z,
            targetY, 1200, this.radius, false);
          this.statusText = 'returning to home';
          if (done) this.phase = 'land';
          break;
        }
        if (phase === 'land' || phase === 'done') {
          const landY = missionGroundY(v.pos.x, v.pos.z) +
            Math.max(0.4, missionNum(spec.minAltitude, 0.8)) - 0.2;
          commandHover(input, v, spec, landY, true);
          const agl = v.pos.y - missionGroundY(v.pos.x, v.pos.z);
          if (agl <= Math.max(1, missionNum(spec.minAltitude, 0.8)) + 0.3) {
            this.stop();
            this.statusText = 'landed';
            break;
          }
          this.statusText = 'landing';
          break;
        }
        if (phase === 'hold') {
          const wp = actions[this.waypoint] || {};
          const targetY = this.homeGround + missionNum(wp.altCm, 0) / CM_PER_UNIT;
          commandHover(input, v, spec, targetY, false);
          this.holdRemaining = Math.max(0, this.holdRemaining - step);
          this.statusText = 'position hold ' + this.holdRemaining.toFixed(1) + 's';
          if (this.holdRemaining > 0) break;
          this.advance(actions);
          continue;
        }
        if (this.waypoint >= actions.length) {
          this.phase = this.finalAction === 'LAND' ? 'land' : 'rth';
          continue;
        }
        const wp = actions[this.waypoint] || {};
        const action = MISSION_ACTIONS.indexOf(wp.action) >= 0 ? wp.action : 'WAYPOINT';
        if (action === 'JUMP') {
          // jumpTarget is 1-based in the editor and in exported missions.
          const target = Math.floor(missionNum(wp.jumpTarget, 1)) - 1;
          if (target < 0 || target >= actions.length || ++this.jumps > 128) {
            this.warning = 'Invalid JUMP target at waypoint ' + (this.waypoint + 1);
            this.advance(actions);
          } else {
            this.waypoint = target;
          }
          continue;
        }
        if (action === 'SET_POI') {
          const p = wp.poi || {};
          this.poi = {
            x: missionNum(p.x, missionNum(wp.x, v.pos.x)),
            z: missionNum(p.z, missionNum(wp.z, v.pos.z)),
            y: missionNum(p.y, missionGroundY(v.pos.x, v.pos.z) + 5)
          };
          this.advance(actions);
          continue;
        }
        const x = missionNum(wp.x, this.home.x), z = missionNum(wp.z, this.home.z);
        const targetY = this.homeGround + missionNum(wp.altCm, 0) / CM_PER_UNIT;
        const dist = Math.hypot(x - v.pos.x, z - v.pos.z);
        if (action !== 'LAND' && this.safeDistance > 0 && dist < this.safeDistance &&
            this.warning !== 'Waypoint ' + (this.waypoint + 1) + ' is inside nav_wp_safe_distance') {
          this.warning = 'Waypoint ' + (this.waypoint + 1) + ' is inside nav_wp_safe_distance';
        }
        const speedCmS = action === 'LAND'
          ? Math.min(missionNum(wp.speedCmS, 800), 800) : wp.speedCmS;
        const arrived = commandNavigate(input, v, spec, x, z, targetY,
          speedCmS, this.radius, this.enforceAltitude && action !== 'LAND');
        this.statusText = (action === 'LAND' ? 'landing at waypoint ' : 'navigating to waypoint ') +
          (this.waypoint + 1);
        if (!arrived) break;
        if (action === 'POSHOLD_TIME') {
          this.phase = 'hold';
          this.holdRemaining = Math.max(0, missionNum(wp.holdSec, 0));
        } else if (action === 'LAND') {
          this.phase = 'land';
        } else {
          this.advance(actions);
        }
        continue;
      }
      if (this.active) {
        finalizeMissionInput(input);
        this.lastInput = {
          throttle: input.throttle, steer: input.steer, yaw: input.yaw,
          lift: input.lift, pitch: input.pitch, roll: input.roll
        };
      }
    },

    advance(actions) {
      this.waypoint++;
      this.phase = 'nav';
      this.holdRemaining = 0;
      if (this.waypoint >= (actions || []).length) {
        this.waypoint = (actions || []).length;
        this.phase = this.finalAction === 'LAND' ? 'land' : 'rth';
      }
    },

    status() {
      const actions = (this.mission && (this.mission.actions || this.mission.waypoints)) || [];
      const wp = actions[this.waypoint] || null;
      return {
        active: this.active,
        mission: this.missionIndex,
        waypoint: this.waypoint,
        action: wp ? wp.action : this.phase,
        phase: this.phase,
        holdRemaining: this.holdRemaining,
        home: this.home,
        poi: this.poi,
        warning: this.warning,
        status: this.statusText
      };
    }
  });

  function groundY(x, z) {
    const a = CC.heightAt ? CC.heightAt(x, z) : 0;
    return CC.meshAwareGround ? CC.meshAwareGround(x, z, a) : a;
  }

  function material(color, opts) {
    return new THREE.MeshLambertMaterial(Object.assign({ color: color, flatShading: true }, opts || {}));
  }

  function addBox(group, w, h, d, color, x, y, z, rot) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material(color));
    mesh.position.set(x, y, z);
    mesh.rotation.y = rot || 0;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  function buildBuilding(group, a) {
    const w = Math.max(2, Number(a.w) || 10);
    const l = Math.max(2, Number(a.l) || 8);
    const h = Math.max(1, Number(a.h) || 4);
    const y = groundY(a.x, a.z) + h * 0.5;
    addBox(group, w, h, l, a.color || 0xd9c7a8, a.x, y, a.z, a.rot || 0);
    addBox(group, w + 0.8, 0.45, l + 0.8, a.roofColor || 0x8d5b48,
      a.x, y + h * 0.5 + 0.18, a.z, a.rot || 0);
    if (CC.World && CC.World.obstacles) {
      CC.World.obstacles.push({ x: a.x, z: a.z, r: Math.max(w, l) * 0.45, type: 'map edit building' });
    }
  }

  function buildBridge(group, a) {
    const w = Math.max(4, Number(a.w) || 24);
    const l = Math.max(4, Number(a.l) || 10);
    const rot = a.rot || 0;
    const y = Number(a.y) || Math.max(3.5, CC.BRIDGE ? CC.BRIDGE.deckHeight : 8);
    addBox(group, w, 0.75, l, a.color || 0x5b5f66, a.x, y, a.z, rot);
    // Rails on both long edges, aligned to the bridge's local X axis.
    for (const side of [-1, 1]) {
      const ox = Math.sin(rot) * side * l * 0.5;
      const oz = Math.cos(rot) * side * l * 0.5;
      addBox(group, w, 0.32, 0.32, a.railColor || 0xb9c1c6,
        a.x + ox, y + 1.25, a.z + oz, rot);
    }
  }

  function buildTree(group, a) {
    const s = Math.max(0.5, Number(a.scale) || 1);
    const base = groundY(a.x, a.z);
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24 * s, 0.34 * s, 2.4 * s, 6),
      material(a.trunkColor || 0x8a6342));
    trunk.position.set(a.x, base + 1.2 * s, a.z);
    group.add(trunk);
    const leaves = new THREE.Mesh(
      new THREE.ConeGeometry(2.1 * s, 6 * s, 7),
      material(a.color || 0x4d8a4a));
    leaves.position.set(a.x, base + 4.6 * s, a.z);
    leaves.castShadow = true;
    group.add(leaves);
    if (CC.World && CC.World.obstacles) {
      CC.World.obstacles.push({ x: a.x, z: a.z, r: 0.8 * s, type: 'map edit tree' });
    }
  }

  const mapEditRigs = [];

  // Animated character models are baked GLBs, not static baked geometry. Build
  // them through the same loader as the on-foot characters and tick their
  // mixers from the main loop so map-placed people/creatures stay alive.
  CC.updateMapEditAnimations = function (dt) {
    for (let i = 0; i < mapEditRigs.length; i++) mapEditRigs[i].update(dt);
  };

  function buildAnimatedModel(group, a, record) {
    const DL = CC.DownloadedCharacterLoader;
    if (!DL || !DL.build) return;
    const key = record.characterKey || a.characterKey || a.model || a.key;
    const scale = Math.max(0.05, Number(a.scale) || 1);
    DL.build(key, { clip: a.clip || 'Idle', scale: scale }).then(function (rig) {
      if (!rig) return;
      const x = Number(a.x) || 0, z = Number(a.z) || 0;
      rig.group.position.set(x, groundY(x, z) + (Number(a.y) || 0), z);
      rig.group.rotation.y = Number(a.rot) || 0;
      group.add(rig.group);
      mapEditRigs.push(rig);
    }).catch(function (e) {
      if (DL) DL.lastError = String((e && (e.stack || e)) || e);
    });
  }

  function buildModel(group, a) {
    const loader = CC.AssetLoader;
    const key = a.model || a.modelKey || a.key;
    if (!loader || !loader.available || !loader.models || !loader.models[key]) return;
    const record = loader.models[key];
    if (record && record.kind === 'character') {
      buildAnimatedModel(group, a, record);
      return;
    }
    const scale = Math.max(0.05, Number(a.scale) || 1);
    let color = a.color;
    if (typeof color === 'string' && color.charAt(0) === '#') color = parseInt(color.slice(1), 16);
    const obj = loader.buildModel(key, {
      scale: scale,
      color: color == null ? undefined : color,
      texture: a.texture || null
    });
    if (!obj) return;
    obj.position.set(Number(a.x) || 0,
      groundY(Number(a.x) || 0, Number(a.z) || 0) + (Number(a.y) || 0),
      Number(a.z) || 0);
    obj.rotation.y = Number(a.rot) || 0;
    // Baked aircraft carry vertex colours / multiple textured materials; keep
    // their meshes out of the static batcher (which drops vertex colours and
    // merges same-material parts across unrelated models).
    if (record && record.kind === 'aircraft') {
      obj.traverse(function (o) {
        o.userData = o.userData || {};
        o.userData.dynamic = true;
      });
    }
    group.add(obj);

    const fp = loader.footprint(key);
    const baseScale = Number(loader.models[key].scale) || 1;
    if (fp && CC.World && CC.World.obstacles) {
      const size = Math.max(fp.w, fp.l) * baseScale * scale;
      if (size >= 1.4) {
        CC.World.obstacles.push({
          x: Number(a.x) || 0, z: Number(a.z) || 0,
          r: size * 0.45, type: 'map edit model'
        });
      }
    }
  }

  // Called from World.init() once the scene and world arrays exist.
  CC.buildMapEdits = function (scene) {
    const assets = CC.mapEdits && CC.mapEdits.assets;
    mapEditRigs.length = 0;
    if (!scene || !Array.isArray(assets) || assets.length === 0) return null;
    if (CC.refreshPavedFootprints) CC.refreshPavedFootprints(scene);
    const group = new THREE.Group();
    group.name = 'Map editor assets';
    assets.forEach(function (a) {
      if (!a || a.hidden) return;
      if (a.type === 'tree' &&
          CC.isSceneryBlocked && CC.isSceneryBlocked(a.x, a.z, 1.2)) return;
      if (a.type === 'tree' && CC.isOilRefineryClearZone && CC.isOilRefineryClearZone(a.x, a.z)) return;
      if (a.type === 'building') buildBuilding(group, a);
      else if (a.type === 'bridge') buildBridge(group, a);
      else if (a.type === 'tree') buildTree(group, a);
      else if (a.type === 'model' || a.type === 'glb' || a.type === 'gltf') {
        const key = a.model || a.modelKey || a.key || '';
        const rec = CC.AssetLoader && CC.AssetLoader.models && CC.AssetLoader.models[key];
        const kind = (rec && rec.kind) || a.kind || '';
        // Only vegetation/rock models get the scenery clearance test; props
        // such as aircraft are allowed on paved aprons.
        if (/tree|rock|boulder|pine|oak|birch|palm|bush|fern/i.test(String(kind) + ' ' + key)) {
          if (CC.isSceneryBlocked && CC.isSceneryBlocked(a.x, a.z, 1.2)) return;
        }
        buildModel(group, a);
      }
    });
    scene.add(group);
    CC.World.mapEditGroup = group;
    return group;
  };
})();
