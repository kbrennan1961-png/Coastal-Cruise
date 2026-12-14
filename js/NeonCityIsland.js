/* Coastal Cruise portal airbase island.
 *
 * Layout reference, not image import. Because the source picture cannot be
 * viewed by this model, this module builds the described low-poly island in
 * code. It preserves the original Coastal Cruise map and adds one island.
 */
(function () {
  'use strict';

  var CC = window.CC = window.CC || {};

  // Placement at portal location: 1.5 km north of the mainland and 0.5 km from the
  // western edge of the map. Coastal Cruise uses metre-scale world units.
  // Portal moved from x:1114 z:-1501 to x:73 z:-1856.
  var WORLD = (CC.C && CC.C.WORLD) || { minX: -430, maxX: 1430, minZ: -2360, maxZ: 380 };
  var ASSET_WORLD = (CC.C && CC.C.ASSET_WORLD) || WORLD;
  var MAINLAND_NORTH_Z = ASSET_WORLD.minZ;
  var ISLAND = {
    name: 'PORTAL AIRBASE ISLAND',
    x: 73,
    z: -1856,
    rx: 150,
    rz: 115,
    shoreline: 1.0,
    naturePreserveNorth: true,
    northOfMainland: 1500,
    westOfWorldEdge: 500
  };

  // Single flat paved/grass surface level inside the island. The visual ground
  // mesh, the drivable height (CC.heightAt/CC.groundHeightAt), paved roads,
  // runway and every spawned object all share this exact height so nothing
  // (pedestrians in particular) ends up buried in sand or floating above it.
  var GROUND_Y = 76.15;
  // Sand skirt at the waterline, slightly below the walkable surface.
  var SHORE_SAND_Y = GROUND_Y - 0.35;

  // Sloped drone landing strip. Low end at the start point, high end at the
  // end point, width matched to the airbase main street (16 m).
  var AIRSTRIP = {
    x0: 75, z0: -1861,    // low end (at the portal)
    x1: -53, z1: -1856,   // high end (ring road)
    width: 16,
    rise: 5,
    lowY: GROUND_Y + 1.8288   // deck raised 6 ft above the road surface
  };

  // Data center layout, shared by the 3D builder and the map-editor export.
  // Offsets are relative to the island centre; every footprint stays inside
  // the ring road (0.84 of the island radii).
  var DATA_CENTER_SPOTS = [
    { dx: -30.7, dz: 44.34, w: 42, d: 30, h: 34 },    // southwest
    { dx: 32.7, dz: 47.22, w: 34, d: 26, h: 28 },     // southeast
    { dx: -47.03, dz: -38.72, w: 34, d: 26, h: 28 },  // northwest
    { dx: 30, dz: -50, w: 34, d: 26, h: 28 }          // northeast
  ];
  var DATA_CENTER_NAMES = ['Google', 'Oracle', 'Microsoft', 'Truth Social'];
  var DC_WINDOW_MATS = [];
  var DC_FLAGS = [];
  var DC_SEARCHLIGHTS = [];
  // Only military vehicles belong on the island road network.
  var MILITARY_ONLY = true;

  var PORTAL = { x: ISLAND.x, z: ISLAND.z, radius: 24 };
  var ABDUCTION_ZONE = { x: ISLAND.x + 80, z: ISLAND.z, radius: 20 };
  var SHAHED_ORIGIN = { x: ISLAND.x + 80, z: ISLAND.z - 45 };
  var UFO_ORIGIN = { x: ISLAND.x + 35, z: ISLAND.z - 25 };
  var RUNWAY = { x: ISLAND.x, z: ISLAND.z, length: 150, width: 28, heading: 0 };
  var MILITARY_VEHICLES = [];
  var DATA_CENTERS = [];
  var SIGNS = [];

  var originalCoast = null;
  var originalHeightAt = null;
  var originalGroundHeightAt = null;
  var originalSurfaceAt = null;
  var originalWorldInit = null;
  var applied = false;
  var built = false;

  function hypot2(dx, dz) { return Math.hypot(dx, dz); }

  function islandN(x, z) {
    var dx = (x - ISLAND.x) / ISLAND.rx;
    var dz = (z - ISLAND.z) / ISLAND.rz;
    return hypot2(dx, dz);
  }

  function onIsland(x, z) { return islandN(x, z) <= 1.0; }

  function roads() { return ISLAND_ROADS; }

  function segDist(px, pz, ax, az, bx, bz) {
    var dx = bx - ax, dz = bz - az;
    var len2 = dx * dx + dz * dz;
    var t = len2 ? ((px - ax) * dx + (pz - az) * dz) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    var qx = ax + t * dx, qz = az + t * dz;
    return Math.hypot(px - qx, pz - qz);
  }

  function onIslandRoad(x, z, pad) {
    var list = ISLAND_ROADS;
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      var pts = r.points;
      var w = (r.width || 14) / 2 + (pad == null ? 0.35 : pad);
      for (var j = 0; j < pts.length - 1; j++) {
        if (segDist(x, z, pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1]) <= w) return true;
      }
      if (r.closed && pts.length > 2) {
        if (segDist(x, z, pts[pts.length - 1][0], pts[pts.length - 1][1], pts[0][0], pts[0][1]) <= w) return true;
      }
    }
    return false;
  }

  function onRunway(x, z) {
    return Math.abs(x - RUNWAY.x) <= RUNWAY.length / 2 + 1 &&
      Math.abs(z - RUNWAY.z) <= RUNWAY.width / 2 + 1;
  }

  function onLaunchPad(x, z) {
    return Math.hypot(x - SHAHED_ORIGIN.x, z - SHAHED_ORIGIN.z) <= 18 ||
      Math.hypot(x - UFO_ORIGIN.x, z - UFO_ORIGIN.z) <= 18 ||
      Math.hypot(x - PORTAL.x, z - PORTAL.z) <= PORTAL.radius;
  }

  function baseIslandHeight(x, z) {
    // The island is a flat airbase apron: one paved/grass level inside the
    // shoreline, sea level (0) outside. This keeps `CC.heightAt`, the rendered
    // ground, paved roads and every pedestrian/vehicle on exactly the same
    // surface — no hills to sink into sand, no floating on raised terrain.
    if (islandN(x, z) >= 1) return 0;
    return GROUND_Y;
  }

  // Walkable top of the drone airstrip at (x, z), or null when outside its
  // footprint. Pedestrians use CC.heightAt, so returning the deck height here
  // puts them on top of the strip instead of walking underneath it.
  function airstripTopAt(x, z) {
    var dx = AIRSTRIP.x1 - AIRSTRIP.x0, dz = AIRSTRIP.z1 - AIRSTRIP.z0;
    var L = Math.hypot(dx, dz);
    if (!L) return null;
    var yaw = Math.atan2(-dz, dx);
    var cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    var rx = x - (AIRSTRIP.x0 + AIRSTRIP.x1) / 2;
    var rz = z - (AIRSTRIP.z0 + AIRSTRIP.z1) / 2;
    var u = cosY * rx - sinY * rz;
    var v = sinY * rx + cosY * rz;
    if (Math.abs(u) > L / 2 || Math.abs(v) > AIRSTRIP.width / 2) return null;
    return AIRSTRIP.lowY + (u + L / 2) / L * AIRSTRIP.rise + 0.42;
  }

  function originalIsWater(x, z) {
    if (!originalCoast || !originalCoast.isWater) return false;
    return originalCoast.isWater(x, z);
  }

  function originalDistanceToWater(x, z) {
    if (!originalCoast || !originalCoast.distanceToWater) return 1000;
    return originalCoast.distanceToWater(x, z);
  }

  function islandDistanceToWater(x, z) {
    var n = islandN(x, z);
    if (n < 1) {
      return Math.max(0.5, (1 - n) * Math.min(ISLAND.rx, ISLAND.rz));
    }
    return -Math.max(0.5, (n - 1) * Math.min(ISLAND.rx, ISLAND.rz));
  }

  var ISLAND_ROADS = [];

  // Every island road is a defined paved street reserved for military vehicles.
  // `noNpcCars`/`noTraffic`/`noPolice` keep civilian + police traffic off, and
  // `noParkedCars` keeps civilian parked cars off the carriageway.
  function islandRoadDef(name, width, closed, points) {
    return {
      name: name,
      type: 'paved',
      width: width,
      closed: !!closed,
      points: points,
      noNpcCars: true,
      noTraffic: true,
      noPolice: true,
      noParkedCars: true,
      militaryOnly: MILITARY_ONLY
    };
  }

  function buildRoads() {
    ISLAND_ROADS.length = 0;
    var cx = ISLAND.x, cz = ISLAND.z;
    var rx = ISLAND.rx, rz = ISLAND.rz;
    // Perimeter ring road tying every arm of the network together.
    var ring = [];
    var N = 48;
    var RING_R = 0.84;
    for (var i = 0; i < N; i++) {
      var a = i / N * Math.PI * 2;
      ring.push([cx + Math.cos(a) * rx * RING_R, cz + Math.sin(a) * rz * RING_R]);
    }
    ISLAND_ROADS.push(islandRoadDef('NEON AIRBASE OUTER RING ROAD', 14, true, ring));
    // East-west main street, connected to both sides of the ring road.
    ISLAND_ROADS.push(islandRoadDef('AIRBASE MAIN STREET', 16, false,
      [[cx - rx * RING_R, cz], [cx + rx * RING_R, cz]]));
    // North-south access, connected to both ends of the ring road.
    ISLAND_ROADS.push(islandRoadDef('NORTH-SOUTH ACCESS', 14, false,
      [[cx, cz - rz * RING_R], [cx, cz + rz * RING_R]]));
    // Paved runway parallel pavement (the runway itself) full length.
    ISLAND_ROADS.push(islandRoadDef('SHAHED-136 RUNWAY ACCESS', 22, false,
      [[cx - RUNWAY.length / 2, cz], [cx + RUNWAY.length / 2, cz]]));
    }

  function applyPatch() {
    if (applied) return;
    applied = true;
    buildRoads();

    originalCoast = CC.coast || null;
    originalHeightAt = CC.heightAt || null;
    originalGroundHeightAt = CC.groundHeightAt || null;
    originalSurfaceAt = CC.surfaceAt || null;

    var baseCoast = originalCoast || {};
    CC.coast = {
      westLine: baseCoast.westLine,
      southLine: baseCoast.southLine,
      riverDepth: baseCoast.riverDepth,
      inMarsh: baseCoast.inMarsh,
      onBridge: baseCoast.onBridge,
      isWater: function (x, z) {
        if (onIsland(x, z)) return false;
        // Extra north + east gridded extension is open sea, not empty land.
        var A = (CC.C && CC.C.ASSET_WORLD) || null;
        if (A && (x < A.minX || x > A.maxX || z < A.minZ || z > A.maxZ)) return true;
        // The open sea north of the mainland, between it and the island.
        if (z < -360) return true;
        return originalIsWater(x, z);
      },
      distanceToWater: function (x, z) {
        var own = islandDistanceToWater(x, z);
        if (onIsland(x, z)) return own;
        // In the northern sea, distance is measured from the island shore.
        if (z < -360) return own;
        var other = originalDistanceToWater(x, z);
        return own > 0 ? Math.max(own, other) : other;
      }
    };

    CC.groundHeightAt = function (x, z) {
      var a = airstripTopAt(x, z);
      if (a != null) return a;
      if (onIsland(x, z)) return baseIslandHeight(x, z);
      return originalGroundHeightAt ? originalGroundHeightAt(x, z) : (originalHeightAt ? originalHeightAt(x, z) : 0);
    };
    CC.heightAt = function (x, z) {
      var a = airstripTopAt(x, z);
      if (a != null) return a;
      if (onIsland(x, z)) return baseIslandHeight(x, z);
      return originalHeightAt ? originalHeightAt(x, z) : (originalGroundHeightAt ? originalGroundHeightAt(x, z) : 0);
    };
    CC.surfaceAt = function (x, z) {
      if (airstripTopAt(x, z) != null) return 'road';
      if (onIsland(x, z)) {
        if (onRunway(x, z) || onIslandRoad(x, z, 0) || onLaunchPad(x, z)) return 'road';
        if (islandN(x, z) > 0.88) return 'sand';
        return 'grass';
      }
      return originalSurfaceAt ? originalSurfaceAt(x, z) : 'grass';
    };

    CC.roadDefs = (CC.roadDefs || []).concat(ISLAND_ROADS);
    if (CC.buildRoadSegments) CC.buildRoadSegments();
    if (CC.buildBridgeSegments) CC.buildBridgeSegments();
  }

  function mat(color, opts) {
    opts = opts || {};
    return new THREE.MeshStandardMaterial({
      color: color,
      roughness: opts.roughness == null ? 0.75 : opts.roughness,
      metalness: opts.metalness == null ? 0.25 : opts.metalness,
      emissive: opts.emissive || 0x000000,
      emissiveIntensity: opts.emissiveIntensity == null ? 0 : opts.emissiveIntensity
    });
  }

  function addBox(scene, name, x, y, z, sx, sy, sz, material, obstacle) {
    var mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    scene.add(mesh);
    if (obstacle !== false && CC.World && CC.World.obstacles) {
      CC.World.obstacles.push({ x: x, z: z, r: Math.max(sx, sz) * 0.5, type: name.toLowerCase() });
    }
    return mesh;
  }

  function addLandmark(name, x, z, label, kind) {
    if (!CC.World) return;
    CC.World.imageLandmarks = CC.World.imageLandmarks || [];
    CC.World.imageLandmarks.push({ name: name, label: label || name, x: x, z: z, kind: kind || 'airbase' });
  }

  function textureText(text, bg, fg) {
    var c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    var ctx = c.getContext('2d');
    ctx.fillStyle = bg || '#05080c'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = fg || '#2ce8ff'; ctx.lineWidth = 8; ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
    ctx.fillStyle = fg || '#2ce8ff'; ctx.font = '700 58px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, c.width / 2, c.height / 2 + 2);
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function addSprite(scene, name, text, x, y, z, bg, fg, scale) {
    var sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: textureText(text, bg, fg), transparent: true, depthTest: false }));
    sprite.name = name;
    sprite.position.set(x, y, z);
    sprite.scale.set(scale || 18, (scale || 18) * 0.25, 1);
    scene.add(sprite);
    SIGNS.push(sprite);
    return sprite;
  }

  function iranianFlagTexture() {
    var c = document.createElement('canvas');
    c.width = 128; c.height = 72;
    var g = c.getContext('2d');
    g.fillStyle = '#239f4a'; g.fillRect(0, 0, 128, 24);
    g.fillStyle = '#ffffff'; g.fillRect(0, 24, 128, 24);
    g.fillStyle = '#da0000'; g.fillRect(0, 48, 128, 24);
    g.strokeStyle = '#da0000'; g.lineWidth = 3; g.strokeRect(0.5, 0.5, 127, 71);
    // Simplified emblem.
    g.fillStyle = '#da0000'; g.beginPath(); g.arc(64, 36, 8, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(64, 36, 4, 0, Math.PI * 2); g.fill();
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  function addFlag(scene, name, x, y, z) {
    var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: iranianFlagTexture(), transparent: true }));
    s.name = name; s.position.set(x, y, z); s.scale.set(7, 4, 1); scene.add(s); return s;
  }

  function addJet(scene, name, x, z, heading) {
    var g = new THREE.Group(); g.name = name; g.position.set(x, 3.2, z); g.rotation.y = heading || 0;
    var body = new THREE.Mesh(new THREE.ConeGeometry(1.1, 8.5, 8), mat(0x4b5b64, { metalness: 0.55 }));
    body.rotation.x = Math.PI / 2; g.add(body);
    var wing = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.18, 2.1), mat(0x37454d, { metalness: 0.5 })); g.add(wing);
    var tail = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.15, 1.4), mat(0x37454d)); tail.position.z = -3.6; g.add(tail);
    scene.add(g);
    if (CC.World && CC.World.obstacles) CC.World.obstacles.push({ x: x, z: z, r: 5.5, type: 'russian jet' });
    return g;
  }

  // Low-poly military pickup truck: olive-drab cab + open rear bed, no civilian
  // paint, no windows trim. Returns the group; registers an obstacle.
  function addMilitaryPickup(scene, name, x, z, heading) {
    var g = new THREE.Group(); g.name = name;
    var ground = baseIslandHeight(x, z);
    g.position.set(x, ground + 0.55, z); g.rotation.y = heading || 0;
    var olive = mat(0x4b5320, { metalness: 0.25, roughness: 0.8 });
    var dark = mat(0x2c3226, { metalness: 0.3, roughness: 0.85 });
    var tyre = mat(0x161616, { metalness: 0.1, roughness: 0.95 });
    // chassis + cab + bed
    g.add(boxMesh(4.4, 0.5, 2.0, dark, 0, 0.15, 0));                 // frame
    g.add(boxMesh(1.9, 0.95, 1.85, olive, 1.15, 0.85, 0));           // cab
    g.add(boxMesh(1.55, 0.55, 1.7, mat(0x1f2730, { metalness: 0.4 }), 1.2, 1.45, 0)); // windshield/roof
    g.add(boxMesh(2.0, 0.18, 1.85, olive, -0.9, 0.62, 0));           // bed floor
    g.add(boxMesh(2.0, 0.45, 0.12, olive, -0.9, 0.85, 0.93));        // bed side L
    g.add(boxMesh(2.0, 0.45, 0.12, olive, -0.9, 0.85, -0.93));       // bed side R
    g.add(boxMesh(0.12, 0.45, 1.85, olive, -1.9, 0.85, 0));          // bed tail
    // spare / rack
    g.add(boxMesh(0.12, 0.55, 1.5, dark, 2.15, 0.95, 0));
    // wheels
    var wheelGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.32, 10);
    [[1.35, 0.5, 1.0], [1.35, 0.5, -1.0], [-1.25, 0.5, 1.0], [-1.25, 0.5, -1.0]].forEach(function (w) {
      var wheel = new THREE.Mesh(wheelGeo, tyre);
      wheel.rotation.x = Math.PI / 2; wheel.position.set(w[0], w[1], w[2]); g.add(wheel);
    });
    scene.add(g);
    if (CC.World && CC.World.obstacles) CC.World.obstacles.push({ x: x, z: z, r: 2.3, type: 'military pickup truck' });
    MILITARY_VEHICLES.push({ kind: 'pickup', name: name, x: x, z: z, heading: heading || 0, mesh: g });
    return g;
  }

  // Low-poly main battle tank: tracked hull + rotating turret + long barrel.
  function addTank(scene, name, x, z, heading) {
    var g = new THREE.Group(); g.name = name;
    var ground = baseIslandHeight(x, z);
    g.position.set(x, ground + 0.55, z); g.rotation.y = heading || 0;
    var hull = mat(0x3c4a30, { metalness: 0.35, roughness: 0.75 });
    var track = mat(0x1c2018, { metalness: 0.2, roughness: 0.95 });
    var gun = mat(0x2f3a26, { metalness: 0.4, roughness: 0.7 });
    // hull
    g.add(boxMesh(5.6, 1.0, 3.0, hull, 0, 0.55, 0));                  // main hull
    g.add(boxMesh(4.8, 0.45, 2.6, hull, 0.2, 1.25, 0));               // upper hull
    // tracks
    g.add(boxMesh(5.8, 0.7, 0.55, track, 0, 0.35, 1.55));            // left track
    g.add(boxMesh(5.8, 0.7, 0.55, track, 0, 0.35, -1.55));           // right track
    g.add(boxMesh(5.8, 0.18, 0.7, track, 0, 0.05, 1.55));
    g.add(boxMesh(5.8, 0.18, 0.7, track, 0, 0.05, -1.55));
    // road wheels
    var rw = new THREE.CylinderGeometry(0.34, 0.34, 0.2, 8);
    for (var i = 0; i < 4; i++) {
      [-1.55, 1.55].forEach(function (zz) {
        var w = new THREE.Mesh(rw, track); w.rotation.x = Math.PI / 2;
        w.position.set(-1.9 + i * 1.25, 0.34, zz); g.add(w);
      });
    }
    // turret + barrel
    var turret = new THREE.Group(); turret.position.set(-0.2, 1.55, 0);
    turret.add(boxMesh(2.4, 0.7, 2.0, hull, 0, 0.35, 0));
    var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 3.4, 8), gun);
    barrel.rotation.z = Math.PI / 2; barrel.position.set(2.0, 0.4, 0); turret.add(barrel);
    turret.add(boxMesh(0.5, 0.35, 0.5, track, -1.0, 0.5, 0));         // bustle
    g.add(turret);
    scene.add(g);
    if (CC.World && CC.World.obstacles) CC.World.obstacles.push({ x: x, z: z, r: 3.2, type: 'tank' });
    MILITARY_VEHICLES.push({ kind: 'tank', name: name, x: x, z: z, heading: heading || 0, mesh: g });
    return g;
  }

  function boxMesh(w, h, d, m, x, y, z) {
    var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x || 0, y || 0, z || 0); mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  }

  // Sample a point + tangent along a road at arc-length s (own impl so this
  // module does not depend on CC.sampleRoad being ready).
  function sampleRoadPt(road, s) {
    var pts = road.points, total = 0, segs = [];
    var n = pts.length - (road.closed ? 0 : 1);
    for (var i = 0; i < n; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      var len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      segs.push({ a: a, b: b, len: len, start: total }); total += len;
    }
    if (road.closed && s < 0) s = (s % total + total) % total;
    s = Math.max(0, Math.min(total, s));
    for (var k = 0; k < segs.length; k++) {
      var seg = segs[k];
      if (s <= seg.start + seg.len || k === segs.length - 1) {
        var t = seg.len ? (s - seg.start) / seg.len : 0; t = Math.max(0, Math.min(1, t));
        var dx = seg.b[0] - seg.a[0], dz = seg.b[1] - seg.a[1];
        var L = seg.len || 1;
        return { x: seg.a[0] + dx * t, z: seg.a[1] + dz * t, dx: dx / L, dz: dz / L, length: total };
      }
    }
    return { x: pts[0][0], z: pts[0][1], dx: 1, dz: 0, length: total };
  }

  // Place military vehicles on the defined paved road network (roadside lane),
  // never any civilian vehicle. Russian jets are parked separately on the runway.
  function buildMilitaryVehicles(scene) {
    var ring = null, main = null, ns = null;
    for (var i = 0; i < ISLAND_ROADS.length; i++) {
      if (ISLAND_ROADS[i].name === 'NEON AIRBASE OUTER RING ROAD') ring = ISLAND_ROADS[i];
      if (ISLAND_ROADS[i].name === 'AIRBASE MAIN STREET') main = ISLAND_ROADS[i];
      if (ISLAND_ROADS[i].name === 'NORTH-SOUTH ACCESS') ns = ISLAND_ROADS[i];
    }
    var LANE = 9; // park on the roadside, off the carriageway

    function parkOnRoad(road, s, side, kind, name, idx) {
      if (!road) return;
      var p = sampleRoadPt(road, s);
      var nx = -p.dz, nz = p.dx;               // left normal
      var x = p.x + nx * LANE * side, z = p.z + nz * LANE * side;
      var heading = Math.atan2(p.dx, p.dz);
      if (kind === 'tank') addTank(scene, name, x, z, heading + (side < 0 ? Math.PI : 0));
      else addMilitaryPickup(scene, name, x, z, heading + (side < 0 ? Math.PI : 0));
    }

    if (ring) {
      var rl = sampleRoadPt(ring, 0).length;
      // military pickup trucks around the ring road
      for (var r = 0; r < 6; r++) {
        parkOnRoad(ring, rl * (r + 0.5) / 6, r % 2 ? 1 : -1, 'pickup', 'MILITARY_PICKUP_RING_' + r, r);
      }
      // tanks parked on the ring roadside at two opposite points
      parkOnRoad(ring, rl * 0.12, 1, 'tank', 'ARMORED_TANK_RING_A', 0);
      parkOnRoad(ring, rl * 0.62, -1, 'tank', 'ARMORED_TANK_RING_B', 1);
    }
    if (main) {
      var ml = sampleRoadPt(main, 0).length;
      parkOnRoad(main, ml * 0.28, 1, 'pickup', 'MILITARY_PICKUP_MAIN_A', 0);
      parkOnRoad(main, ml * 0.72, -1, 'pickup', 'MILITARY_PICKUP_MAIN_B', 1);
    }
    if (ns) {
      var nl = sampleRoadPt(ns, 0).length;
      parkOnRoad(ns, nl * 0.30, 1, 'pickup', 'MILITARY_PICKUP_NS_A', 0);
      parkOnRoad(ns, nl * 0.72, -1, 'tank', 'ARMORED_TANK_NS', 1);
    }
  }

  function addTree(scene, x, z, scale) {
    var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 2.2, 6), mat(0x5b432c));
    trunk.position.set(x, baseIslandHeight(x, z) + 1.1, z); scene.add(trunk);
    var crown = new THREE.Mesh(new THREE.ConeGeometry(1.5 * (scale || 1), 4.2 * (scale || 1), 7), mat(0x2e6b37));
    crown.position.set(x, baseIslandHeight(x, z) + 3.5 * (scale || 1), z); scene.add(crown);
  }

  // Terrain below the airstrip, ignoring the strip itself (used to build its
  // solid side walls). CC.heightAt now includes the walkable deck, so it must
  // not be used here or the walls collapse to the deck.
  function groundBelowAirstrip(x, z) {
    if (onIsland(x, z)) return GROUND_Y;
    if (originalGroundHeightAt) return originalGroundHeightAt(x, z);
    if (originalHeightAt) return originalHeightAt(x, z);
    return 0;
  }

  // Sloped drone landing strip with solid sides, sequenced blue edge lights,
  // white edge/centre stripes and flashing yellow threshold lights.
  function buildAirstrip(scene) {
    var S = AIRSTRIP;
    var dx = S.x1 - S.x0, dz = S.z1 - S.z0;
    var L = Math.hypot(dx, dz);
    if (!L) return;
    var yaw = Math.atan2(-dz, dx);
    var slope = Math.atan2(S.rise, L);
    var midX = (S.x0 + S.x1) / 2, midZ = (S.z0 + S.z1) / 2;
    var midY = S.lowY + S.rise / 2;
    var W = S.width;
    var cosY = Math.cos(yaw), sinY = Math.sin(yaw);

    // Height of the deck top at local distance u along the strip (-L/2..L/2).
    function deckY(u) { return S.lowY + (u + L / 2) / L * S.rise; }
    function worldXZ(u) { return [midX + cosY * u, midZ - sinY * u]; }
    // True inside the ring-road corridor (so its passage stays open).
    function nearRingRoad(x, z) {
      var ra = ISLAND.rx * 0.84, rb = ISLAND.rz * 0.84;
      var nn = Math.hypot((x - ISLAND.x) / ra, (z - ISLAND.z) / rb);
      return Math.abs(nn - 1) * ((ra + rb) / 2) < 9;
    }

    var group = new THREE.Group();
    group.name = 'DRONE_AIRSTRIP';
    group.position.set(midX, 0, midZ);
    group.rotation.y = yaw;
    scene.add(group);

    var deckMat = mat(0x3b4046, { roughness: 0.85, metalness: 0.2 });
    var wallMat = mat(0x2c3034, { roughness: 0.95, metalness: 0.1 });
    var stripeMat = new THREE.MeshBasicMaterial({ color: 0xf2f2ea });

    // Sloped deck.
    var deck = new THREE.Mesh(new THREE.BoxGeometry(L, 0.8, W), deckMat);
    deck.position.set(0, midY, 0);
    deck.rotation.z = slope;
    deck.receiveShadow = true;
    group.add(deck);

    // Solid side walls, segment by segment, from the deck down to the ground.
    var SEG = 16;
    var segL = L / SEG;
    for (var s = 0; s < SEG; s++) {
      var u = -L / 2 + (s + 0.5) * segL;
      var xz = worldXZ(u);
      var ground = Math.max(0.4, groundBelowAirstrip(xz[0], xz[1]));
      var h = Math.max(0.8, deckY(u) - 0.8 - ground);
      for (var side = -1; side <= 1; side += 2) {
        var wall = new THREE.Mesh(new THREE.BoxGeometry(segL + 0.15, h, 0.9), wallMat);
        wall.position.set(u, ground + h / 2, side * (W / 2 - 0.45));
        // Leave the ring road open so vehicles can drive underneath.
        if (nearRingRoad(midX + cosY * u + sinY * (side * (W / 2 - 0.45)),
                         midZ - sinY * u + cosY * (side * (W / 2 - 0.45)))) continue;
        wall.receiveShadow = true;
        group.add(wall);
      }
    }
    // Solid end walls, open where the ring road passes under.
    [-1, 1].forEach(function (end) {
      var ue = end * L / 2;
      var xze = worldXZ(ue);
      if (nearRingRoad(xze[0], xze[1])) return;
      var groundE = Math.max(0.4, groundBelowAirstrip(xze[0], xze[1]));
      var hE = Math.max(0.8, deckY(ue) - 0.8 - groundE);
      var cap = new THREE.Mesh(new THREE.BoxGeometry(0.95, hE, W), wallMat);
      cap.position.set(ue, groundE + hE / 2, 0);
      group.add(cap);
    });

    // White edge stripes and centre dashes, full length to the portal.
    [-1, 1].forEach(function (side) {
      var stripe = new THREE.Mesh(new THREE.BoxGeometry(L - 0.6, 0.06, 0.7), stripeMat);
      stripe.position.set(0, midY + 0.45, side * (W / 2 - 1.3));
      stripe.rotation.z = slope;
      group.add(stripe);
    });
    for (var uu = -L / 2 + 2.5; uu <= L / 2 - 2.5; uu += 10) {
      var dash = new THREE.Mesh(new THREE.BoxGeometry(5, 0.06, 0.5), stripeMat);
      dash.position.set(uu, deckY(uu) + 0.45, 0);
      dash.rotation.z = slope;
      group.add(dash);
    }

    // Blue landing lights on both edges, sequenced toward the high side.
    // They span end to end so the chain reaches the portal.
    var blueLights = [];
    var N = 13;
    var dimBlue = new THREE.Color(0x0b2c4d), litBlue = new THREE.Color(0x5fc4ff);
    for (var i = 0; i < N; i++) {
      var ul = -L / 2 + i * L / (N - 1);
      var yl = deckY(ul) + 0.65;
      for (var side2 = -1; side2 <= 1; side2 += 2) {
        var lm = new THREE.MeshBasicMaterial({ color: dimBlue.clone() });
        var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), lm);
        bulb.position.set(ul, yl, side2 * (W / 2 - 0.5));
        group.add(bulb);
        blueLights.push({ mat: lm, i: i });
      }
    }

    // Flashing yellow threshold lights across the high end.
    var yellowLights = [];
    var dimYellow = new THREE.Color(0x4d3400), litYellow = new THREE.Color(0xffc61a);
    var uEnd = L / 2 - 1.2;
    var yEnd = deckY(uEnd) + 0.7;
    for (var k = -2; k <= 2; k++) {
      var ym = new THREE.MeshBasicMaterial({ color: dimYellow.clone() });
      var yb = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 6), ym);
      yb.position.set(uEnd, yEnd, k * (W / 5));
      group.add(yb);
      yellowLights.push(ym);
    }

    // Two multicoloured portal light rings: outer turns clockwise, inner
    // counter-clockwise, with random colour changes driven in updateAirstrip.
    var palette = [0xff3b3b, 0x3bff6e, 0x3b9bff, 0xffd23b, 0xff3bd6, 0x3bfff2, 0xff8c3b];
    var ringMats = [];
    function makeRing(radius, count) {
      var rg = new THREE.Group();
      // Above the runway deck at the portal end: 2 ft + 3 ft.
      rg.position.set(PORTAL.x, S.lowY + 0.25 + 1.524, PORTAL.z);
      for (var q = 0; q < count; q++) {
        var ang = q / count * Math.PI * 2;
        var rm = new THREE.MeshBasicMaterial({ color: palette[q % palette.length] });
        var bulb2 = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), rm);
        bulb2.position.set(Math.cos(ang) * radius, 0, Math.sin(ang) * radius);
        rg.add(bulb2);
        ringMats.push(rm);
      }
      scene.add(rg);
      return rg;
    }
    var outerRing = makeRing(15.5, 28);
    var innerRing = makeRing(14.2, 18);

    CC.World.airstripAnim = {
      count: N, cycle: 2.4,
      blue: blueLights, yellow: yellowLights,
      dimBlue: dimBlue, litBlue: litBlue, dimYellow: dimYellow, litYellow: litYellow,
      rings: { outer: outerRing, inner: innerRing, mats: ringMats, palette: palette }
    };

    if (CC.World.update && !CC.World._airstripWrapped) {
      CC.World._airstripWrapped = true;
      var origUpdate = CC.World.update;
      CC.World.update = function (dt, time) {
        origUpdate.call(CC.World, dt, time);
        updateAirstrip(time);
      };
    }
  }

  function updateAirstrip(time) {
    var a = CC.World && CC.World.airstripAnim;
    if (!a) return;
    var n = a.count;
    var head = ((time % a.cycle) / a.cycle) * n;
    for (var i = 0; i < a.blue.length; i++) {
      var bl = a.blue[i];
      // Chase runs from the portal toward the high side.
      var d = (head - bl.i + n) % n;
      var b = d < 0.7 ? 1 : Math.max(0, 1 - (d - 0.7) / 2.2);
      bl.mat.color.copy(a.dimBlue).lerp(a.litBlue, b);
    }
    var on = (time % 0.8) < 0.4;
    for (var j = 0; j < a.yellow.length; j++) {
      a.yellow[j].color.copy(on ? a.litYellow : a.dimYellow);
    }
    if (a.rings) {
      // Clockwise from above is a negative Y rotation; inner ring spins the
      // other way. Fast spin.
      a.rings.outer.rotation.y = -time * 7;
      a.rings.inner.rotation.y = time * 10;
      var slot = Math.floor(time * 6);
      for (var ri = 0; ri < a.rings.mats.length; ri++) {
        var seed = (ri * 2654435761 + slot * 97) >>> 0;
        a.rings.mats[ri].color.setHex(a.rings.palette[seed % a.rings.palette.length]);
      }
    }
    if (CC.World.dataCenterTech) updateDataCenterTech(CC.World.dataCenterTech, time);
    updateRingTruck(time);
    updateParade(time);
    updateSearchlights(time);
    updateMissileCity(time);
    // Waving flags: a travelling wave across each flag's vertices.
    for (var fi = 0; fi < DC_FLAGS.length; fi++) {
      var fg = DC_FLAGS[fi];
      var fp = fg.geometry.attributes.position;
      for (var vi = 0; vi < fp.count; vi++) {
        var vx = fp.getX(vi);
        var tt = (vx + 3) / 6;
        fp.setZ(vi, Math.sin(tt * 5 - time * 5 + fi) * 0.45 * tt);
      }
      fp.needsUpdate = true;
    }
  }

  /* ---------- data center rooftop technology ---------- */
  function hash01(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  // Black facade with a grid of windows; a random subset is lit and stays on
  // at night.
  function makeDataCenterWindowTexture(seed) {
    var c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    var g = c.getContext('2d');
    g.fillStyle = '#050608'; g.fillRect(0, 0, 128, 128);
    var s = seed * 9301 + 49297;
    function rnd() { s = (s * 9301 + 49297) % 233280; return s / 233280; }
    for (var iy = 0; iy < 8; iy++) {
      for (var ix = 0; ix < 8; ix++) {
        var lit = rnd() < 0.45;
        g.fillStyle = lit ? (rnd() < 0.5 ? '#cfeaff' : '#9fd4ff') : '#0a0d11';
        g.fillRect(ix * 16 + 3, iy * 16 + 3, 10, 10);
      }
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Canvas-drawn corporate-style logos for the data center signs.
  function companySignTexture(name) {
    var c = document.createElement('canvas');
    c.width = 1024; c.height = 256;
    var g = c.getContext('2d');
    g.fillStyle = '#04060a'; g.fillRect(0, 0, 1024, 256);
    g.strokeStyle = '#2ce8ff'; g.lineWidth = 10; g.strokeRect(10, 10, 1004, 236);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    var key = (name || '').toLowerCase();
    if (key === 'google') {
      var letters = [['G', '#4285F4'], ['o', '#EA4335'], ['o', '#FBBC05'],
        ['g', '#4285F4'], ['l', '#34A853'], ['e', '#EA4335']];
      g.font = '700 120px Arial, sans-serif';
      g.textAlign = 'left';
      var widths = letters.map(function (l) { return g.measureText(l[0]).width; });
      var total = widths.reduce(function (a, b) { return a + b; }, 0);
      var lx = 512 - total / 2;
      letters.forEach(function (l, i) {
        g.fillStyle = l[1];
        g.fillText(l[0], lx, 116);
        lx += widths[i];
      });
    } else if (key === 'microsoft') {
      var sx = 250, sy = 64, sq = 50, gap = 8;
      [['#F25022', 0, 0], ['#7FBA00', 1, 0], ['#00A4EF', 0, 1], ['#FFB900', 1, 1]].forEach(function (q) {
        g.fillStyle = q[0];
        g.fillRect(sx + q[1] * (sq + gap), sy + q[2] * (sq + gap), sq, sq);
      });
      g.fillStyle = '#d7dde3';
      g.font = '600 80px "Segoe UI", Arial, sans-serif';
      g.textAlign = 'left';
      g.fillText('Microsoft', sx + 2 * sq + gap + 24, sy + 56);
    } else if (key === 'oracle') {
      g.fillStyle = '#C74634';
      g.font = '700 132px Arial, sans-serif';
      g.fillText('ORACLE', 512, 112);
    } else {
      // Truth Social: bold T mark plus wordmark.
      g.fillStyle = '#ffffff';
      g.font = '700 140px Georgia, serif';
      g.fillText('T', 210, 112);
      g.font = '700 72px Georgia, serif';
      g.textAlign = 'left';
      g.fillText('TRUTH SOCIAL', 300, 96);
      g.textAlign = 'center';
    }
    g.fillStyle = '#9aa4b2';
    g.font = '600 38px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('DATA CENTER', 512, 208);
    var tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Stylized Ayatollah banner with Arabic writing.
  function makeAyatollahBannerTexture() {
    var c = document.createElement('canvas');
    c.width = 512; c.height = 768;
    var g = c.getContext('2d');
    g.fillStyle = '#0a2416'; g.fillRect(0, 0, 512, 768);
    g.strokeStyle = '#c9b26a'; g.lineWidth = 10; g.strokeRect(6, 6, 500, 756);
    // Cloak.
    g.fillStyle = '#1c1f1d';
    g.beginPath(); g.ellipse(256, 720, 220, 190, 0, Math.PI, 0); g.fill();
    // Face and beard.
    g.fillStyle = '#d9a17a';
    g.beginPath(); g.ellipse(256, 360, 88, 108, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#d8d4c8';
    g.beginPath(); g.ellipse(256, 432, 86, 82, 0, 0, Math.PI); g.fill();
    // Turban.
    g.fillStyle = '#efece2';
    g.beginPath(); g.ellipse(256, 252, 120, 80, 0, Math.PI, Math.PI * 2); g.fill();
    g.fillRect(136, 252, 240, 30);
    // Glasses and eyes.
    g.strokeStyle = '#2a2a2a'; g.lineWidth = 6;
    g.beginPath(); g.arc(222, 350, 22, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(290, 350, 22, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(244, 350); g.lineTo(268, 350); g.stroke();
    g.fillStyle = '#222';
    g.beginPath(); g.arc(222, 350, 6, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(290, 350, 6, 0, Math.PI * 2); g.fill();
    // Arabic writing.
    g.fillStyle = '#ff2a2a';
    g.font = '700 64px serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('الموت لأمريكا', 256, 620);
    var tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Neon "UNIT 8200" sign with a Star of David.
  function makeUnit8200Texture() {
    var c = document.createElement('canvas');
    c.width = 1024; c.height = 256;
    var g = c.getContext('2d');
    g.fillStyle = '#04060a'; g.fillRect(0, 0, 1024, 256);
    g.strokeStyle = '#ff3bd6'; g.lineWidth = 10; g.strokeRect(10, 10, 1004, 236);
    g.strokeStyle = '#4a9eff'; g.lineWidth = 8;
    function tri(cx, cy, r, rot) {
      g.beginPath();
      for (var k = 0; k < 3; k++) {
        var a = rot + k * Math.PI * 2 / 3;
        var px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
        if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath(); g.stroke();
    }
    tri(150, 128, 82, -Math.PI / 2);
    tri(150, 128, 82, Math.PI / 2);
    g.fillStyle = '#7fe9ff';
    g.font = '700 110px system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('UNIT 8200', 580, 118);
    g.fillStyle = '#9aa4b2';
    g.font = '600 34px system-ui, sans-serif';
    g.fillText('SIGNALS INTELLIGENCE', 580, 208);
    var tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeTruckFlagTexture() {
    var c = document.createElement('canvas');
    c.width = 256; c.height = 160;
    var g = c.getContext('2d');
    g.fillStyle = '#239f4a'; g.fillRect(0, 0, 256, 53);
    g.fillStyle = '#ffffff'; g.fillRect(0, 53, 256, 54);
    g.fillStyle = '#da0000'; g.fillRect(0, 107, 256, 53);
    g.fillStyle = '#da0000';
    g.beginPath(); g.arc(54, 80, 10, 0, Math.PI * 2); g.fill();
    g.fillRect(50, 64, 8, 32);
    g.font = '700 34px serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('الله أكبر', 150, 81);
    var tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeSatelliteDish(radius) {
    var g = new THREE.Group();
    var dishMat = new THREE.MeshStandardMaterial({
      color: 0xd8dcda, roughness: 0.45, metalness: 0.5, side: THREE.DoubleSide
    });
    var dish = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.3), dishMat);
    dish.rotation.x = Math.PI * 0.35;
    g.add(dish);
    var mast = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.3, radius * 0.42, 1.8, 10), mat(0x6b7377));
    mast.position.y = -radius * 0.2;
    g.add(mast);
    var feed = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, radius * 0.8, 6), mat(0x8b9195));
    feed.position.set(0, radius * 0.45, radius * 0.5);
    feed.rotation.x = -0.9;
    g.add(feed);
    var horn = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.7, 8), mat(0x9aa0a3));
    horn.position.set(0, radius * 0.62, radius * 0.75);
    horn.rotation.x = Math.PI;
    g.add(horn);
    return g;
  }

  function makeCellTower(height) {
    var g = new THREE.Group();
    var steel = mat(0xaeb4b6, { metalness: 0.6, roughness: 0.5 });
    var mast = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.85, height, 8), steel);
    mast.position.y = height / 2;
    g.add(mast);
    for (var i = 0; i < 3; i++) {
      var a = i / 3 * Math.PI * 2;
      var panel = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.4, 1.3), mat(0xe8e8e4));
      panel.position.set(Math.cos(a) * 0.95, height - 2.6, Math.sin(a) * 0.95);
      panel.rotation.y = -a;
      g.add(panel);
    }
    for (var k = 1; k <= 4; k++) {
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.75 - k * 0.1, 0.05, 6, 16), steel);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = height * k / 5;
      g.add(ring);
    }
    var beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
    beacon.position.y = height + 0.35;
    g.add(beacon);
    return g;
  }

  function makeNexradDome(radius) {
    var g = new THREE.Group();
    var base = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.8, radius * 0.9, 2.4, 16), mat(0xcfd4d2));
    base.position.y = 1.2;
    g.add(base);
    var dome = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xf2f4f1, roughness: 0.7, metalness: 0.1 }));
    dome.position.y = 2.2;
    g.add(dome);
    return g;
  }

  function makeTeslaCoil(height) {
    var g = new THREE.Group();
    var base = new THREE.Mesh(new THREE.CylinderGeometry(height * 0.16, height * 0.22, height * 0.18, 12), mat(0x3a3f45));
    base.position.y = height * 0.09;
    g.add(base);
    var copper = new THREE.MeshStandardMaterial({ color: 0xb87333, metalness: 0.9, roughness: 0.3 });
    var primary = new THREE.Mesh(new THREE.CylinderGeometry(height * 0.12, height * 0.15, height * 0.1, 12), copper);
    primary.position.y = height * 0.23;
    g.add(primary);
    var sec = new THREE.Mesh(new THREE.CylinderGeometry(height * 0.055, height * 0.07, height * 0.55, 12), mat(0x1e2a33));
    sec.position.y = height * 0.55;
    g.add(sec);
    for (var i = 0; i < 12; i++) {
      var r = new THREE.Mesh(new THREE.TorusGeometry(height * 0.064, 0.06, 5, 12), copper);
      r.rotation.x = Math.PI / 2;
      r.position.y = height * (0.31 + i * 0.038);
      g.add(r);
    }
    var topMat = new THREE.MeshStandardMaterial({
      color: 0xc9ced2, metalness: 0.85, roughness: 0.25,
      emissive: 0xbfe8ff, emissiveIntensity: 0.4
    });
    var top = new THREE.Mesh(new THREE.SphereGeometry(height * 0.09, 12, 8), topMat);
    top.position.y = height * 0.94;
    g.add(top);
    g.userData.top = new THREE.Vector3(0, height * 0.94, 0);
    g.userData.flashMat = topMat;
    return g;
  }

  // NE: dishes + cell towers. SE: NEXRAD dome. SW/NW: Tesla coils with arcs
  // between them and frequent lightning strikes.
  function buildDataCenterTech(scene) {
    var cx = ISLAND.x, cz = ISLAND.z;
    var tech = { arc: null, bolts: [], coilTops: [], flashMats: [], windowMats: DC_WINDOW_MATS };
    DATA_CENTERS.forEach(function (dc) {
      var roofY = baseIslandHeight(dc.x, dc.z) + dc.h;
      var dx = dc.x - cx, dz = dc.z - cz;
      if (dx > 0 && dz < 0) {
        // northeast
        var d1 = makeSatelliteDish(5.2); d1.position.set(dc.x - 8, roofY, dc.z - 4); d1.rotation.y = 0.7; scene.add(d1);
        var d2 = makeSatelliteDish(3.6); d2.position.set(dc.x + 9, roofY, dc.z + 5); d2.rotation.y = -1.2; scene.add(d2);
        var t1 = makeCellTower(52); t1.position.set(dc.x - 2, roofY, dc.z + 6); scene.add(t1);
        var t2 = makeCellTower(40); t2.position.set(dc.x + 10, roofY, dc.z - 6); scene.add(t2);
      } else if (dx > 0 && dz > 0) {
        // southeast
        var dome = makeNexradDome(8); dome.position.set(dc.x, roofY, dc.z); scene.add(dome);
      } else {
        // southwest + northwest
        var coil = makeTeslaCoil(24); coil.position.set(dc.x, roofY, dc.z); scene.add(coil);
        tech.coilTops.push({ x: dc.x, y: roofY + coil.userData.top.y, z: dc.z });
        tech.flashMats.push(coil.userData.flashMat);
      }
      // Roof searchlight sweeping the ground in a random pattern.
      var slX = dc.x + dc.w / 2 - 3, slZ = dc.z + dc.d / 2 - 3;
      var slBase = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 1.2, 8), mat(0x2b2f33));
      slBase.position.set(slX, roofY + 0.6, slZ);
      scene.add(slBase);
      var slHead = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 6), mat(0x3a4045, { metalness: 0.6 }));
      slHead.position.set(slX, roofY + 1.4, slZ);
      scene.add(slHead);
      var beamMat = new THREE.MeshBasicMaterial({
        color: 0xfff2c0, transparent: true, opacity: 0.15,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      var beam = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 12, 1, true), beamMat);
      scene.add(beam);
      var spot = new THREE.Mesh(new THREE.CircleGeometry(3, 16), new THREE.MeshBasicMaterial({
        color: 0xfff2c0, transparent: true, opacity: 0.28,
        blending: THREE.AdditiveBlending, depthWrite: false
      }));
      spot.rotation.x = -Math.PI / 2;
      scene.add(spot);
      DC_SEARCHLIGHTS.push({ x: slX, y: roofY + 1.4, z: slZ, beam: beam, spot: spot, index: DC_SEARCHLIGHTS.length });
    });
    if (tech.coilTops.length === 2) {
      var arcGeo = new THREE.BufferGeometry();
      arcGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 13), 3));
      var arc = new THREE.Line(arcGeo, new THREE.LineBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.95 }));
      arc.visible = false;
      scene.add(arc);
      tech.arc = arc;
      tech.coilTops.forEach(function (top, i) {
        var geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 13), 3));
        var line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffffff }));
        line.visible = false;
        scene.add(line);
        tech.bolts.push({ line: line, top: top, phase: i * 0.9 });
      });
    }
    CC.World.dataCenterTech = tech;
  }

  function setJaggedLine(line, ax, ay, az, bx, by, bz, seed, segs) {
    var pos = line.geometry.attributes.position;
    for (var i = 0; i <= segs; i++) {
      var t = i / segs;
      var fade = Math.sin(Math.PI * t);
      var jx = (hash01(seed + i * 3.1) - 0.5) * 18 * fade;
      var jz = (hash01(seed + i * 7.7) - 0.5) * 18 * fade;
      pos.setXYZ(i, ax + (bx - ax) * t + jx, ay + (by - ay) * t, az + (bz - az) * t + jz);
    }
    pos.needsUpdate = true;
    line.geometry.computeBoundingSphere();
  }

  function updateDataCenterTech(tech, time) {
    if (tech.arc && tech.coilTops.length === 2) {
      var slot = Math.floor(time * 12);
      var on = hash01(slot * 0.73) < 0.7;
      tech.arc.visible = on;
      if (on) {
        var a = tech.coilTops[0], b = tech.coilTops[1];
        setJaggedLine(tech.arc, a.x, a.y, a.z, b.x, b.y, b.z, slot * 131.7, 12);
      }
    }
    for (var i = 0; i < tech.bolts.length; i++) {
      var bolt = tech.bolts[i];
      var period = 2.3 + i * 0.7;
      var tt = (time + bolt.phase) % period;
      var strike = tt < 0.16;
      bolt.line.visible = strike;
      if (strike) {
        var s = Math.floor((time + bolt.phase) / period * 1000);
        setJaggedLine(bolt.line,
          bolt.top.x + 10, bolt.top.y + 130, bolt.top.z + 6,
          bolt.top.x, bolt.top.y, bolt.top.z, s * 7.3, 12);
      }
      if (tech.flashMats[i]) tech.flashMats[i].emissiveIntensity = strike ? 3.5 : 0.4;
    }
    // Window lights: a random set stays on at night.
    var tod = (CC.Weather && typeof CC.Weather.timeOfDay === 'number') ? CC.Weather.timeOfDay : 0.5;
    var night = tod < 0.25 || tod > 0.78;
    for (var wi = 0; wi < tech.windowMats.length; wi++) {
      tech.windowMats[wi].emissiveIntensity = night
        ? 0.9 + 0.15 * Math.sin(time * 1.7 + wi * 2.1)
        : 0.12;
    }
  }

  function searchlightTarget(seed, i, crossings) {
    var h = hash01(seed * 7.13 + i * 3.7);
    // Half the time aim at a road crossing on the ring's outside.
    if (h < 0.5) return crossings[Math.floor(hash01(seed * 1.7 + i) * crossings.length) % crossings.length];
    var ang = hash01(seed * 2.3 + i * 5.1) * Math.PI * 2;
    var rr = Math.sqrt(hash01(seed * 3.1 + i * 1.9)) * 0.95;
    return { x: ISLAND.x + Math.cos(ang) * ISLAND.rx * rr, z: ISLAND.z + Math.sin(ang) * ISLAND.rz * rr };
  }

  function updateSearchlights(time) {
    if (!DC_SEARCHLIGHTS.length) return;
    var a = ISLAND.rx * 0.84, b = ISLAND.rz * 0.84;
    var crossings = [
      { x: ISLAND.x - a - 12, z: ISLAND.z },
      { x: ISLAND.x + a + 12, z: ISLAND.z },
      { x: ISLAND.x, z: ISLAND.z - b - 12 },
      { x: ISLAND.x, z: ISLAND.z + b + 12 }
    ];
    var upAxis = new THREE.Vector3(0, 1, 0);
    var dir = new THREE.Vector3();
    for (var i = 0; i < DC_SEARCHLIGHTS.length; i++) {
      var sl = DC_SEARCHLIGHTS[i];
      var ph = time * 0.22 + i * 1.37;
      var seg = Math.floor(ph);
      var f = ph - seg;
      f = f * f * (3 - 2 * f);
      var t0 = searchlightTarget(seg, i, crossings);
      var t1 = searchlightTarget(seg + 1, i, crossings);
      var tx = t0.x + (t1.x - t0.x) * f;
      var tz = t0.z + (t1.z - t0.z) * f;
      var ty = onIsland(tx, tz) ? baseIslandHeight(tx, tz) : (CC.heightAt ? CC.heightAt(tx, tz) : 0);
      var dx = tx - sl.x, dy = ty - sl.y, dz = tz - sl.z;
      var dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      dir.set(-dx / dist, -dy / dist, -dz / dist);
      sl.beam.quaternion.setFromUnitVectors(upAxis, dir);
      sl.beam.position.set(sl.x + dx / 2, sl.y + dy / 2, sl.z + dz / 2);
      sl.beam.scale.set(dist * 0.09, dist, dist * 0.09);
      sl.spot.position.set(tx, ty + 0.2, tz);
    }
  }

  // Tan Toyota-style pickup with a bed-mounted machine gun and an Iranian
  // flag with Arabic writing, driving around the ring road forever.
  function buildRingTruck(scene) {
    var g = new THREE.Group();
    g.name = 'RING_ROAD_TECHNICAL';
    var tan = mat(0xc9a273, { roughness: 0.7, metalness: 0.2 });
    var tanDark = mat(0xa8865c, { roughness: 0.8, metalness: 0.15 });
    var dark = mat(0x242422);
    var glass = mat(0x8fb4c4, { roughness: 0.15, metalness: 0.7 });
    var gunMetal = mat(0x2f3436, { metalness: 0.7, roughness: 0.4 });
    // Chassis, bed and cab.
    g.add(boxMesh(1.9, 0.5, 4.6, tanDark, 0, 0.75, -0.1));
    g.add(boxMesh(1.8, 0.55, 2.2, tan, 0, 1.15, -1.2));
    g.add(boxMesh(0.12, 0.5, 2.2, tan, -0.9, 1.4, -1.2));
    g.add(boxMesh(0.12, 0.5, 2.2, tan, 0.9, 1.4, -1.2));
    g.add(boxMesh(1.8, 0.12, 0.12, tan, 0, 1.4, -2.3));
    g.add(boxMesh(1.8, 0.95, 1.5, tan, 0, 1.45, 1.05));
    g.add(boxMesh(1.6, 0.5, 0.08, glass, 0, 1.7, 1.78));
    g.add(boxMesh(1.7, 0.55, 0.9, tan, 0, 1.15, 2.0));
    g.add(boxMesh(1.9, 0.25, 0.3, dark, 0, 0.7, 2.45));
    // Wheels.
    var wheelGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.35, 10);
    [[-0.95, 1.5], [0.95, 1.5], [-0.95, -1.5], [0.95, -1.5]].forEach(function (p) {
      var w = new THREE.Mesh(wheelGeo, dark);
      w.rotation.z = Math.PI / 2;
      w.position.set(p[0], 0.5, p[1]);
      g.add(w);
    });
    // Machine gun on the bed.
    var mount = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.9, 6), gunMetal);
    mount.position.set(0, 1.75, -0.9); g.add(mount);
    g.add(boxMesh(0.35, 0.28, 0.8, gunMetal, 0, 2.2, -0.7));
    var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 2.24, 0.4); g.add(barrel);
    g.add(boxMesh(0.25, 0.3, 0.35, mat(0x4a4f2e), 0.25, 2.05, -1.0));
    // Iranian flag with Arabic writing.
    var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.4, 6), mat(0x8a8f92));
    pole.position.set(-0.86, 2.4, -2.25); g.add(pole);
    var flag = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.2),
      new THREE.MeshLambertMaterial({ map: makeTruckFlagTexture(), side: THREE.DoubleSide }));
    flag.rotation.y = Math.PI / 2;
    flag.position.set(-0.86, 3.3, -1.35);
    g.add(flag);
    CC.World.ringTruck = g;
    CC.World.ringTruckFlag = flag;
    scene.add(g);
  }

  function updateRingTruck(time) {
    var tr = CC.World && CC.World.ringTruck;
    if (!tr) return;
    var a = ISLAND.rx * 0.84, b = ISLAND.rz * 0.84;
    var th = time * 0.14;
    var tx = ISLAND.x + Math.cos(th) * a, tz = ISLAND.z + Math.sin(th) * b;
    // Always on the flat island road, even where the airstrip crosses above.
    var ty = onIsland(tx, tz) ? baseIslandHeight(tx, tz) : (CC.heightAt ? CC.heightAt(tx, tz) : 0);
    tr.position.set(tx, ty, tz);
    tr.rotation.y = Math.atan2(-Math.sin(th) * a, Math.cos(th) * b);
    if (CC.World.ringTruckFlag) {
      CC.World.ringTruckFlag.rotation.z = Math.sin(time * 5.3) * 0.08;
    }
  }

  /* ---------- military parade around the ring road (clockwise) ---------- */
  var PARADE = { speed: 2.0, table: null, units: [], length: 0 };
  var paradeAssetsCache = null;

  function paradeAssets() {
    if (paradeAssetsCache) return paradeAssetsCache;
    paradeAssetsCache = {
      olive: mat(0x4c5a3b), oliveDark: mat(0x35402d), skin: mat(0xc98d68),
      boot: mat(0x1e211c), gun: mat(0x2a2e2c), tyre: mat(0x1a1a1a),
      glass: mat(0x7fa8b8, { roughness: 0.2, metalness: 0.6 }),
      missile: mat(0xd8d4c4, { roughness: 0.5, metalness: 0.3 }),
      wing: new THREE.MeshLambertMaterial({ color: 0x70797a, side: THREE.DoubleSide, flatShading: true })
    };
    return paradeAssetsCache;
  }

  // One shared soldier template; each marcher is a clone with its own limb refs.
  function paradeSoldierTemplate() {
    var A = paradeAssets();
    if (A.soldier) return A.soldier;
    var g = new THREE.Group();
    g.add(boxMesh(0.52, 0.62, 0.3, A.olive, 0, 1.18, 0));
    g.add(boxMesh(0.24, 0.24, 0.24, A.skin, 0, 1.62, 0));
    var helmet = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.6), A.oliveDark);
    helmet.position.y = 1.72;
    g.add(helmet);
    g.add(boxMesh(0.06, 0.06, 0.9, A.gun, 0.16, 1.25, 0.22));
    function limb(w, h, d, m, x, y, name) {
      var pivot = new THREE.Group();
      pivot.name = name;
      pivot.position.set(x, y, 0);
      pivot.add(boxMesh(w, h, d, m, 0, -h / 2, 0));
      g.add(pivot);
      return pivot;
    }
    limb(0.17, 0.72, 0.2, A.oliveDark, -0.14, 0.88, 'pLegL');
    limb(0.17, 0.72, 0.2, A.oliveDark, 0.14, 0.88, 'pLegR');
    limb(0.13, 0.62, 0.15, A.olive, -0.33, 1.42, 'pArmL');
    limb(0.13, 0.62, 0.15, A.olive, 0.33, 1.42, 'pArmR');
    A.soldier = g;
    return g;
  }

  function makeParadeSoldier(flag) {
    var A = paradeAssets();
    var g = paradeSoldierTemplate().clone(true);
    if (flag) {
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 3.2, 6), A.gun);
      pole.position.set(0.34, 1.8, 0.1);
      g.add(pole);
      var flagMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.88),
        new THREE.MeshLambertMaterial({ map: makeTruckFlagTexture(), side: THREE.DoubleSide }));
      flagMesh.position.set(0.34, 3.0, 0.8);
      g.add(flagMesh);
    }
    return {
      group: g,
      legL: g.getObjectByName('pLegL'), legR: g.getObjectByName('pLegR'),
      armL: g.getObjectByName('pArmL'), armR: g.getObjectByName('pArmR')
    };
  }

  function makeParadeShahed() {
    var A = paradeAssets();
    var g = new THREE.Group();
    var wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.Float32BufferAttribute(
      [-1.6, 0, -1.0, 1.6, 0, -1.0, 0, 0, 1.7], 3));
    wingGeo.setIndex([0, 1, 2]);
    wingGeo.computeVertexNormals();
    g.add(new THREE.Mesh(wingGeo, A.wing));
    g.add(boxMesh(0.24, 0.2, 1.8, A.oliveDark, 0, 0.12, 0.1));
    g.add(boxMesh(0.05, 0.9, 0.05, A.gun, 0, 0.2, -1.1));
    return g;
  }

  function makeParadeTruck(kind) {
    var A = paradeAssets();
    var g = new THREE.Group();
    g.add(boxMesh(2.6, 0.5, 9.0, A.oliveDark, 0, 0.95, 0));
    g.add(boxMesh(2.5, 1.5, 2.4, A.olive, 0, 1.85, 3.2));
    g.add(boxMesh(2.2, 0.6, 0.1, A.glass, 0, 2.15, 4.42));
    g.add(boxMesh(2.6, 0.4, 0.5, A.oliveDark, 0, 0.8, 4.5));
    var wheels = [];
    var wheelGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.4, 10);
    [[-1.25, 3.0], [1.25, 3.0], [-1.25, 0.6], [1.25, 0.6],
     [-1.25, -1.6], [1.25, -1.6], [-1.25, -3.2], [1.25, -3.2]].forEach(function (p) {
      var pivot = new THREE.Group();
      pivot.position.set(p[0], 0.55, p[1]);
      var w = new THREE.Mesh(wheelGeo, A.tyre);
      w.rotation.z = Math.PI / 2;
      pivot.add(w);
      g.add(pivot);
      wheels.push(pivot);
    });
    g.add(boxMesh(2.8, 0.35, 7.5, A.oliveDark, 0, 1.0, -4.0));
    if (kind === 'tel') {
      // Transporter-erector-launcher canister with an exposed hypersonic missile.
      var can = boxMesh(2.0, 1.4, 8.5, A.missile, 0, 2.2, -3.5);
      can.rotation.x = -0.12;
      g.add(can);
      var nose = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2.2, 8), A.missile);
      nose.rotation.x = -Math.PI / 2 - 0.12;
      nose.position.set(0, 2.75, 0.9);
      g.add(nose);
      [-1, 1].forEach(function (s) {
        var fin = boxMesh(0.12, 0.9, 1.4, A.oliveDark, s * 0.9, 2.0, -6.9);
        fin.rotation.z = s * 0.5;
        g.add(fin);
      });
    } else {
      // Multi-rack Shahed-136 launcher.
      g.add(boxMesh(0.15, 1.6, 6.5, A.oliveDark, -1.2, 1.9, -4.0));
      g.add(boxMesh(0.15, 1.6, 6.5, A.oliveDark, 1.2, 1.9, -4.0));
      for (var k = 0; k < 3; k++) {
        var dg = makeParadeShahed();
        dg.position.set(0, 2.0 + k * 0.55, -1.8 - k * 1.8);
        g.add(dg);
      }
    }
    return { group: g, wheels: wheels };
  }

  // Even arc-length sampling of the ring ellipse, clockwise.
  function paradeArcTable() {
    if (PARADE.table) return PARADE.table;
    var a = ISLAND.rx * 0.84, b = ISLAND.rz * 0.84;
    var N = 720, pts = [], cum = [0], total = 0;
    for (var i = 0; i <= N; i++) {
      var th = -(i / N) * Math.PI * 2;
      var x = Math.cos(th) * a, z = Math.sin(th) * b;
      if (i > 0) {
        total += Math.hypot(x - pts[i - 1].x, z - pts[i - 1].z);
        cum.push(total);
      }
      pts.push({ x: x, z: z });
    }
    PARADE.table = { pts: pts, cum: cum, total: total };
    return PARADE.table;
  }

  function paradePoint(s) {
    var t = PARADE.table;
    s = ((s % t.total) + t.total) % t.total;
    var lo = 0, hi = t.cum.length - 1;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (t.cum[mid] < s) lo = mid + 1; else hi = mid; }
    var i = Math.max(1, lo);
    var f = (s - t.cum[i - 1]) / ((t.cum[i] - t.cum[i - 1]) || 1);
    var p0 = t.pts[i - 1], p1 = t.pts[i];
    var dx = p1.x - p0.x, dz = p1.z - p0.z;
    var len = Math.hypot(dx, dz) || 1;
    return {
      x: ISLAND.x + p0.x + dx * f, z: ISLAND.z + p0.z + dz * f,
      dx: dx / len, dz: dz / len
    };
  }

  function buildParade(scene) {
    paradeArcTable();
    var units = [], off = 0;
    var f;
    // Flag-bearer row at the very front.
    for (f = 0; f < 4; f++) {
      var fs = makeParadeSoldier(true);
      units.push({ kind: 'soldier', lane: (f - 1.5) * 1.6, offset: off, soldier: fs });
      scene.add(fs.group);
    }
    off += 2.4;
    // Marching formation: 4 columns x 5 rows.
    for (var row = 0; row < 5; row++) {
      for (var col = 0; col < 4; col++) {
        var m = makeParadeSoldier(false);
        units.push({ kind: 'soldier', lane: (col - 1.5) * 1.5, offset: off, soldier: m });
        scene.add(m.group);
      }
      off += 2.0;
    }
    off += 4;
    // Missile TEL trucks.
    for (var t1 = 0; t1 < 3; t1++) {
      var tel = makeParadeTruck('tel');
      units.push({ kind: 'truck', lane: 0, offset: off, truck: tel });
      scene.add(tel.group);
      off += 13;
    }
    off += 2;
    // Shahed launcher trucks.
    for (var t2 = 0; t2 < 3; t2++) {
      var sh = makeParadeTruck('shahed');
      units.push({ kind: 'truck', lane: 0, offset: off, truck: sh });
      scene.add(sh.group);
      off += 12;
    }
    PARADE.units = units;
    PARADE.length = off;
  }

  function updateParade(time) {
    if (!PARADE.table || !PARADE.units.length) return;
    var s = (time * PARADE.speed) % PARADE.table.total;
    var march = time * 5.2;
    for (var i = 0; i < PARADE.units.length; i++) {
      var un = PARADE.units[i];
      var p = paradePoint(s - un.offset);
      var px = p.x + p.dz * un.lane, pz = p.z - p.dx * un.lane;
      var gy = onIsland(px, pz) ? baseIslandHeight(px, pz) : (CC.heightAt ? CC.heightAt(px, pz) : 0);
      var target = un.kind === 'soldier' ? un.soldier.group : un.truck.group;
      target.position.set(px, gy, pz);
      target.rotation.y = Math.atan2(p.dx, p.dz);
      if (un.kind === 'soldier') {
        var sw = Math.sin(march), cw = Math.cos(march);
        var sd = un.soldier;
        if (sd.legL) sd.legL.rotation.x = sw * 0.55;
        if (sd.legR) sd.legR.rotation.x = -sw * 0.55;
        if (sd.armL) sd.armL.rotation.x = -sw * 0.4;
        if (sd.armR) sd.armR.rotation.x = sw * 0.4;
      } else {
        var roll = s / 0.55;
        for (var w = 0; w < un.truck.wheels.length; w++) {
          un.truck.wheels[w].rotation.x = -roll;
        }
      }
    }
  }

  /* ---------- underground missile city ---------- */
  var MISSILE_FLOOR = 2.0;
  var missileAssetsCache = null;
  var MISSILE_SOLDIERS = [];
  var MISSILE_ELEVATOR = null;

  function missileAssets() {
    if (missileAssetsCache) return missileAssetsCache;
    function px(w, h, paint) {
      var c = document.createElement('canvas');
      c.width = w; c.height = h;
      paint(c.getContext('2d'), w, h);
      var t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    }
    missileAssetsCache = {
      concrete: px(128, 128, function (g) {
        g.fillStyle = '#6f7275'; g.fillRect(0, 0, 128, 128);
        g.strokeStyle = '#5a5d60'; g.lineWidth = 4;
        g.strokeRect(0, 0, 128, 128);
        g.beginPath(); g.moveTo(0, 64); g.lineTo(128, 64); g.stroke();
        g.fillStyle = '#7a7d80';
        for (var i = 0; i < 60; i++) g.fillRect((i * 37) % 124, (i * 53) % 124, 3, 3);
      }),
      asphalt: px(128, 128, function (g) {
        g.fillStyle = '#2b2e30'; g.fillRect(0, 0, 128, 128);
        g.fillStyle = '#d8c34a';
        g.fillRect(60, 0, 8, 48);
        g.fillRect(60, 64, 8, 48);
        g.fillStyle = '#8a8d8f';
        for (var i = 0; i < 80; i++) g.fillRect((i * 41) % 126, (i * 29) % 126, 2, 2);
      }),
      duct: px(64, 64, function (g) {
        g.fillStyle = '#8a9396'; g.fillRect(0, 0, 64, 64);
        g.fillStyle = '#6d7578';
        for (var i = 0; i < 64; i += 12) g.fillRect(0, i, 64, 3);
      })
    };
    return missileAssetsCache;
  }

  function makeDroneSled() {
    var g = new THREE.Group();
    var sled = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.35, 3.4), mat(0x5a5f63, { metalness: 0.5 }));
    sled.position.y = 0.55;
    g.add(sled);
    var wheelGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.2, 8);
    [[-1, -1.2], [1, -1.2], [-1, 1.2], [1, 1.2]].forEach(function (p) {
      var w = new THREE.Mesh(wheelGeo, mat(0x1a1a1a));
      w.rotation.z = Math.PI / 2;
      w.position.set(p[0] * 1.1, 0.3, p[1]);
      g.add(w);
    });
    var dr = makeParadeShahed();
    dr.position.set(0, 0.95, 0);
    g.add(dr);
    return g;
  }

  function makeBunkerMissile() {
    var g = new THREE.Group();
    var bodyMat = mat(0xd8d4c4, { metalness: 0.35, roughness: 0.5 });
    var body = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 8, 10), bodyMat);
    body.rotation.x = Math.PI / 2;
    body.position.y = 1.6;
    g.add(body);
    var nose = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2.4, 10), bodyMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 1.6, 5.2);
    g.add(nose);
    [-1, 1].forEach(function (s) {
      var fin = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.4, 2.2), mat(0x9a968a));
      fin.position.set(s * 0.85, 1.6, -3.2);
      g.add(fin);
    });
    var cradle = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.8, 6), mat(0x4a4f45));
    cradle.position.y = 0.7;
    g.add(cradle);
    return g;
  }

  function buildMissileCity(scene) {
    var A = missileAssets();
    var group = new THREE.Group();
    group.name = 'UNDERGROUND_MISSILE_CITY';
    var cx = ISLAND.x, cz = ISLAND.z;
    var ringA = ISLAND.rx * 0.84, ringB = ISLAND.rz * 0.84;
    var FY = MISSILE_FLOOR;
    var conc = new THREE.MeshLambertMaterial({ map: A.concrete });
    var asph = new THREE.MeshLambertMaterial({ map: A.asphalt });
    var ductM = new THREE.MeshLambertMaterial({ map: A.duct });
    var rMean = (ringA + ringB) / 2;

    // Circular tunnel floor and ceiling (elliptical annulus, 16 m wide).
    var floorMesh = new THREE.Mesh(new THREE.RingGeometry(rMean - 8, rMean + 8, 96, 1), asph);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(cx, FY + 0.05, cz);
    floorMesh.scale.set(ringA / rMean, ringB / rMean, 1);
    group.add(floorMesh);
    var ceilMesh = new THREE.Mesh(new THREE.RingGeometry(rMean - 8, rMean + 8, 96, 1), conc);
    ceilMesh.rotation.x = Math.PI / 2;
    ceilMesh.position.set(cx, FY + 7.5, cz);
    ceilMesh.scale.set(ringA / rMean, ringB / rMean, 1);
    group.add(ceilMesh);

    // Walls, ribs, ceiling lights and ducts.
    var segs = 72;
    var lightMat = new THREE.MeshBasicMaterial({ color: 0xfff0c0 });
    for (var i = 0; i < segs; i++) {
      var th = (i + 0.5) / segs * Math.PI * 2;
      var px = cx + Math.cos(th) * ringA, pz = cz + Math.sin(th) * ringB;
      var nx = cx + Math.cos(th + 0.02) * ringA, nz = cz + Math.sin(th + 0.02) * ringB;
      var tanX = nx - px, tanZ = nz - pz;
      var tlen = Math.hypot(tanX, tanZ) || 1;
      tanX /= tlen; tanZ /= tlen;
      var yaw = Math.atan2(-tanZ, tanX);
      var segLen = 2 * Math.PI * rMean / segs + 0.4;
      var cut = Math.abs(px - cx) < 10 || Math.abs(pz - cz) < 10;
      if (!cut) {
        [-1, 1].forEach(function (side) {
          var wall = new THREE.Mesh(new THREE.BoxGeometry(segLen, 4.4, 0.6), conc);
          wall.position.set(px + Math.cos(th) * side * 8, FY + 2.2, pz + Math.sin(th) * side * 8);
          wall.rotation.y = yaw;
          group.add(wall);
        });
      }
      if (i % 6 === 0) {
        var rib = new THREE.Mesh(new THREE.BoxGeometry(16, 0.35, 0.6), conc);
        rib.position.set(px, FY + 7.2, pz);
        rib.rotation.y = yaw;
        group.add(rib);
      }
      if (i % 3 === 0) {
        var lamp = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.15, 0.5), lightMat);
        lamp.position.set(px, FY + 7.1, pz);
        lamp.rotation.y = yaw;
        group.add(lamp);
      }
      if (i % 2 === 0) {
        var duct = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.7, 1.0), ductM);
        duct.position.set(px + Math.cos(th) * 4, FY + 6.5, pz + Math.sin(th) * 4);
        duct.rotation.y = yaw;
        group.add(duct);
      }
    }

    // Straight cross tunnels along both axes.
    ['x', 'z'].forEach(function (axis) {
      var ext = axis === 'x' ? ISLAND.rx + 8 : ISLAND.rz + 8;
      var len = ext * 2, w = 14, hgt = 7.2;
      var fl = new THREE.Mesh(new THREE.BoxGeometry(axis === 'x' ? len : w, 0.15, axis === 'x' ? w : len), asph);
      fl.position.set(cx, FY + 0.05, cz);
      group.add(fl);
      var cl = new THREE.Mesh(new THREE.BoxGeometry(axis === 'x' ? len : w, 0.3, axis === 'x' ? w : len), conc);
      cl.position.set(cx, FY + hgt, cz);
      group.add(cl);
      [-1, 1].forEach(function (side) {
        var wl = new THREE.Mesh(new THREE.BoxGeometry(axis === 'x' ? len : 0.6, 4.4, axis === 'x' ? 0.6 : len), conc);
        wl.position.set(cx + (axis === 'x' ? 0 : side * w / 2), FY + 2.2, cz + (axis === 'x' ? side * w / 2 : 0));
        group.add(wl);
      });
    });

    // Four coastal exits with portal frame, booth, sandbags, gate arm, guard.
    [
      { x: ISLAND.x - ISLAND.rx - 6, z: ISLAND.z, dx: -1, dz: 0 },
      { x: ISLAND.x + ISLAND.rx + 6, z: ISLAND.z, dx: 1, dz: 0 },
      { x: ISLAND.x, z: ISLAND.z - ISLAND.rz - 6, dx: 0, dz: -1 },
      { x: ISLAND.x, z: ISLAND.z + ISLAND.rz + 6, dx: 0, dz: 1 }
    ].forEach(function (p) {
      var g = new THREE.Group();
      var gy = onIsland(p.x, p.z) ? baseIslandHeight(p.x, p.z) : (CC.heightAt ? CC.heightAt(p.x, p.z) : 0);
      g.position.set(p.x, gy, p.z);
      g.rotation.y = Math.atan2(p.dx, p.dz);
      [-1, 1].forEach(function (side) {
        var py = new THREE.Mesh(new THREE.BoxGeometry(1.4, 6.5, 1.4), conc);
        py.position.set(side * 6.5, 3.25, 0);
        g.add(py);
      });
      var lin = new THREE.Mesh(new THREE.BoxGeometry(15, 1.2, 1.6), conc);
      lin.position.set(0, 6.9, 0);
      g.add(lin);
      var booth = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 3), mat(0xe8e4d8));
      booth.position.set(-9, 1.5, 3);
      g.add(booth);
      var roof = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.3, 3.6), mat(0xb03028));
      roof.position.set(-9, 3.1, 3);
      g.add(roof);
      for (var s = 0; s < 6; s++) {
        var sb = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.6, 0.8), mat(0xb9a878));
        sb.position.set(5 + (s % 3) * 1.3, 0.3 + Math.floor(s / 3) * 0.6, 2.5);
        g.add(sb);
      }
      var arm = new THREE.Mesh(new THREE.BoxGeometry(10, 0.35, 0.35), new THREE.MeshBasicMaterial({ color: 0xd23b30 }));
      arm.position.set(0, 1.4, 3.2);
      g.add(arm);
      var guard = makeParadeSoldier(false);
      guard.group.position.set(-6.5, 0, 2.8);
      guard.group.rotation.y = Math.PI;
      g.add(guard.group);
      MISSILE_SOLDIERS.push({ soldier: guard, fixed: true, phase: 0 });
      group.add(g);
    });

    // Storage bays: drones on sleds around the ring's outer wall.
    for (var d = 0; d < 10; d++) {
      var da = d / 10 * Math.PI * 2 + 0.3;
      var dx = cx + Math.cos(da) * (ringA + 4.5), dz2 = cz + Math.sin(da) * (ringB + 4.5);
      var sled = makeDroneSled();
      sled.position.set(dx, FY + 0.1, dz2);
      var tx = -Math.sin(da) * ringA, tz = Math.cos(da) * ringB;
      sled.rotation.y = Math.atan2(tx, tz);
      group.add(sled);
    }

    // Missiles on cradles in the straight tunnels.
    for (var mi = 0; mi < 8; mi++) {
      var mAxis = mi % 2 === 0;
      var side = mi % 4 < 2 ? -1 : 1;
      var dist = 55 + (mi % 2) * 25;
      var mm = makeBunkerMissile();
      mm.position.set(
        cx + (mAxis ? side * dist : side * 3.5),
        FY + 0.1,
        cz + (mAxis ? side * 3.5 : side * dist));
      mm.rotation.y = mAxis ? Math.PI / 2 : 0;
      group.add(mm);
    }

    // Wall banners (Iranian colours, Arabic, Ayatollah portrait).
    var bannerMat = new THREE.MeshBasicMaterial({ map: makeAyatollahBannerTexture(), side: THREE.DoubleSide });
    for (var bi = 0; bi < 12; bi++) {
      var ba = bi / 12 * Math.PI * 2;
      var bx = cx + Math.cos(ba) * (ringA + 7.5), bz = cz + Math.sin(ba) * (ringB + 7.5);
      var banner = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 4.6), bannerMat);
      banner.position.set(bx, FY + 3.0, bz);
      banner.rotation.y = Math.atan2(-Math.sin(ba) * ringA, Math.cos(ba) * ringB) + Math.PI / 2;
      group.add(banner);
    }

    // Patrolling soldiers along the inner wall.
    for (var si = 0; si < 6; si++) {
      var sol = makeParadeSoldier(false);
      group.add(sol.group);
      MISSILE_SOLDIERS.push({ soldier: sol, fixed: false, phase: si * Math.PI / 3 });
    }

    // West elevator shaft, surface launch pad and rail.
    var ex = cx - ringA - 12, ez = cz;
    var PAD_Y = GROUND_Y;
    var shaftH = PAD_Y - FY;
    [[-5.5, 0, 1, 12], [5.5, 0, 1, 12], [0, -5.5, 12, 1], [0, 5.5, 12, 1]].forEach(function (q) {
      var wall = new THREE.Mesh(new THREE.BoxGeometry(q[2], shaftH, q[3]), conc);
      wall.position.set(ex + q[0], FY + shaftH / 2, ez + q[1]);
      group.add(wall);
    });
    var platform = new THREE.Mesh(new THREE.BoxGeometry(9, 0.6, 9), mat(0x6b7075, { metalness: 0.5 }));
    platform.position.set(ex, FY + 0.6, ez);
    group.add(platform);
    var liftDrone = makeParadeShahed();
    liftDrone.position.set(ex, FY + 1.6, ez);
    group.add(liftDrone);
    var flame = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3, 8),
      new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.9 }));
    flame.position.set(ex, FY + 0.6, ez);
    flame.visible = false;
    group.add(flame);

    // Surface launch pad above the shaft.
    var pad = new THREE.Mesh(new THREE.BoxGeometry(20, 0.5, 20), conc);
    pad.position.set(ex, PAD_Y, ez);
    group.add(pad);
    [[0, -10, 20, 1], [-10, 0, 1, 20], [10, 0, 1, 20]].forEach(function (q) {
      var bw = new THREE.Mesh(new THREE.BoxGeometry(q[2], 3, q[3]), conc);
      bw.position.set(ex + q[0], PAD_Y + 1.75, ez + q[1]);
      group.add(bw);
    });
    var radar = makeSatelliteDish(3.2);
    radar.position.set(ex + 7, PAD_Y + 2.5, ez - 7);
    group.add(radar);
    var rail = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 16), mat(0x5a6065, { metalness: 0.6 }));
    rail.position.set(ex, PAD_Y + 3.6, ez + 4);
    rail.rotation.x = 0.6;
    group.add(rail);

    MISSILE_ELEVATOR = {
      platform: platform, drone: liftDrone, flame: flame,
      bottom: FY + 0.6, top: PAD_Y + 0.8, ex: ex, ez: ez, padY: PAD_Y
    };

    scene.add(group);
    CC.World.missileCity = {
      group: group,
      colliders: [],
      interactables: [{ type: 'elevator', x: ex, z: ez, radius: 8 }],
      elevatorPlatform: platform,
      update: updateMissileCity
    };
  }

  function updateMissileCity(time) {
    // Patrol soldiers.
    var ringA = ISLAND.rx * 0.84, ringB = ISLAND.rz * 0.84;
    var march = time * 5.2;
    for (var i = 0; i < MISSILE_SOLDIERS.length; i++) {
      var rec = MISSILE_SOLDIERS[i];
      var sd = rec.soldier;
      if (!rec.fixed) {
        var ang = time * 0.035 + rec.phase;
        var px = ISLAND.x + Math.cos(ang) * (ringA - 4), pz = ISLAND.z + Math.sin(ang) * (ringB - 4);
        sd.group.position.set(px, MISSILE_FLOOR, pz);
        sd.group.rotation.y = Math.atan2(-Math.sin(ang) * ringA, Math.cos(ang) * ringB);
        var sw = Math.sin(march);
        if (sd.legL) sd.legL.rotation.x = sw * 0.5;
        if (sd.legR) sd.legR.rotation.x = -sw * 0.5;
        if (sd.armL) sd.armL.rotation.x = -sw * 0.35;
        if (sd.armR) sd.armR.rotation.x = sw * 0.35;
      }
    }
    // Elevator launch cycle (24 s).
    var e = MISSILE_ELEVATOR;
    if (!e) return;
    var t = time % 24;
    var y;
    if (t < 4) y = e.bottom;
    else if (t < 10) y = e.bottom + (e.top - e.bottom) * ((t - 4) / 6);
    else if (t < 13) y = e.top;
    else if (t < 20) y = e.top - (e.top - e.bottom) * ((t - 13) / 7);
    else y = e.bottom;
    e.platform.position.y = y;
    var droneY, droneZ, showDrone = true, showFlame = false;
    if (t < 4) { droneY = y + 1.0; droneZ = e.ez; }
    else if (t < 10) { droneY = y + 1.0; droneZ = e.ez; }
    else if (t < 13) { var f = (t - 10) / 3; droneY = e.top + 1.0; droneZ = e.ez + f * 4; }
    else if (t < 17) {
      var lf = (t - 13) / 4;
      droneY = e.top + 1.0 + lf * 60;
      droneZ = e.ez + 4 + lf * 40;
      showFlame = true;
      e.flame.position.set(e.ex, droneY - 1.5, droneZ);
    } else { showDrone = false; }
    e.drone.visible = showDrone;
    e.flame.visible = showFlame;
    if (showDrone) e.drone.position.set(e.ex, droneY, droneZ);
  }

  function build(scene) {
    if (!scene || built) return;
    built = true;
    applyPatch();

    var cx = ISLAND.x, cz = ISLAND.z;
    var groundY = baseIslandHeight(cx, cz);

    // Procedural low-poly shoreline and sand. The sand skirt sits at the
    // waterline and NEVER covers the walkable interior; grass and paved roads
    // sit on top of it at exactly GROUND_Y (== CC.heightAt on the island).
    var sandTop = GROUND_Y - 0.02;
    var terrain = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.05, 0.5, 64), mat(0xd7b978, { roughness: 0.95, metalness: 0.05 }));
    terrain.name = 'PROCEDURAL_ISLAND_TERRAIN';
    terrain.position.set(cx, sandTop - 0.25, cz);
    terrain.scale.set(ISLAND.rx, 1, ISLAND.rz);
    scene.add(terrain);

    var inner = new THREE.Mesh(new THREE.CylinderGeometry(0.985, 0.985, 0.14, 64), mat(0x6f9f4e, { roughness: 1, metalness: 0 }));
    inner.name = 'PROCEDURAL_ISLAND_GRASS';
    inner.position.set(cx, GROUND_Y - 0.07, cz);
    inner.scale.set(ISLAND.rx, 1, ISLAND.rz);
    scene.add(inner);

    var shore = new THREE.Mesh(new THREE.RingGeometry(0.94, 1.08, 96), new THREE.MeshBasicMaterial({ color: 0xe8d4a2, side: THREE.DoubleSide }));
    shore.name = 'PROCEDURAL_ISLAND_SHORELINE';
    shore.rotation.x = -Math.PI / 2;
    shore.position.set(cx, sandTop, cz);
    shore.scale.set(ISLAND.rx, ISLAND.rz, 1);
    scene.add(shore);

    // Runway and launch pads.
    addBox(scene, 'SHAHED_136_RUNWAY', cx, groundY + 0.08, cz, RUNWAY.length, 0.14, RUNWAY.width, mat(0x252a2d, { roughness: 0.9 }), false);
    addBox(scene, 'SHAHED_136_LAUNCH_AREA', SHAHED_ORIGIN.x, baseIslandHeight(SHAHED_ORIGIN.x, SHAHED_ORIGIN.z) + 0.1, SHAHED_ORIGIN.z, 30, 0.14, 24, mat(0x34393c), false);
    addBox(scene, 'TRIANGLE_UFO_LAUNCH_AREA', UFO_ORIGIN.x, baseIslandHeight(UFO_ORIGIN.x, UFO_ORIGIN.z) + 0.1, UFO_ORIGIN.z, 32, 0.14, 24, mat(0x171b24, { emissive: 0x4f8bff, emissiveIntensity: 0.22 }), false);
    addBox(scene, 'NEON_CITY_PORTAL_AIRBASE_PAD', PORTAL.x, baseIslandHeight(PORTAL.x, PORTAL.z) + 0.05, PORTAL.z, PORTAL.radius * 2, 0.12, PORTAL.radius * 2, mat(0x090014, { emissive: 0x9a5cff, emissiveIntensity: 0.18 }), false);
    addBox(scene, 'UFO_ABDUCTION_ZONE', ABDUCTION_ZONE.x, baseIslandHeight(ABDUCTION_ZONE.x, ABDUCTION_ZONE.z) + 0.06, ABDUCTION_ZONE.z, ABDUCTION_ZONE.radius * 2, 0.12, ABDUCTION_ZONE.radius * 2, mat(0x120d22, { emissive: 0xb46cff, emissiveIntensity: 0.22 }), false);

    // Sloped drone landing strip over the east-west street.
    buildAirstrip(scene);
    // Machine-gun pickup circling the ring road.
    buildRingTruck(scene);
    // Clockwise military parade on the ring road.
    buildParade(scene);
    // Underground missile city beneath the ring road.
    buildMissileCity(scene);

    // Russian jets on the runway.
    addJet(scene, 'RUSSIAN_JET_A', cx - 45, cz - 12, 0.04);
    addJet(scene, 'RUSSIAN_JET_B', cx + 12, cz + 12, -0.05);
    addJet(scene, 'RUSSIAN_JET_C', cx + 58, cz - 8, 0.03);

    // Military-only vehicles on the paved road network: pickup trucks + tanks.
    buildMilitaryVehicles(scene);

    // Fuel depot removed (blocked the ring road).
    var barracksY = baseIslandHeight(cx - 75, cz + 45);
    addBox(scene, 'BARRACKS', cx - 75, barracksY + 3, cz + 45, 32, 6, 18, mat(0x6f765b, { roughness: 0.9 }));
    addLandmark('Barracks', cx - 75, cz + 45, 'BARRACKS', 'barracks');

    // Massive data centers: black facades full of windows, big lit company
    // signs. Window lights stay on at night.
    DATA_CENTER_SPOTS.forEach(function (spot, idx) {
      var x = cx + spot.dx, z = cz + spot.dz;
      var y = baseIslandHeight(x, z);
      var w = spot.w, dp = spot.d, h = spot.h;
      var winTex = makeDataCenterWindowTexture(idx + 1);
      winTex.repeat.set(2, 2);
      var dcMat = new THREE.MeshStandardMaterial({
        color: 0x0a0b0d, roughness: 0.45, metalness: 0.6,
        map: winTex, emissiveMap: winTex, emissive: 0xcfe8ff, emissiveIntensity: 0.12
      });
      DC_WINDOW_MATS.push(dcMat);
      addBox(scene, 'MASSIVE_DATA_CENTER_' + (idx + 1), x, y + h / 2, z, w, h, dp, dcMat);
      addBox(scene, 'DATA_CENTER_ROOF_RACK_' + (idx + 1), x, y + h + 1, z, w * 0.75, 1.5, dp * 0.55, mat(0x03080d, { metalness: 0.65 }), false);
      var ring = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.18, 8, 32), new THREE.MeshBasicMaterial({ color: 0x2ce8ff, transparent: true, opacity: 0.45 }));
      ring.name = 'DATA_CENTER_GLOW_' + (idx + 1); ring.position.set(x, y + h * 0.5, z + dp / 2 + 0.2); ring.rotation.x = Math.PI / 2; scene.add(ring);
      var signBack = new THREE.Mesh(new THREE.BoxGeometry(25.5, 7, 0.5), mat(0x0c0f12));
      signBack.position.set(x, y + h - 5, z + dp / 2 + 0.05);
      scene.add(signBack);
      var sign = new THREE.Mesh(new THREE.PlaneGeometry(24, 6),
        new THREE.MeshBasicMaterial({ map: companySignTexture(DATA_CENTER_NAMES[idx] || 'DATA CENTER') }));
      sign.position.set(x, y + h - 5, z + dp / 2 + 0.32);
      scene.add(sign);
      if (DATA_CENTER_NAMES[idx] === 'Truth Social') {
        // Ayatollah banner with Arabic writing, right below the company sign.
        var banner = new THREE.Mesh(new THREE.PlaneGeometry(10, 15),
          new THREE.MeshBasicMaterial({ map: makeAyatollahBannerTexture() }));
        banner.position.set(x, y + h - 5 - 3 - 7.5, z + dp / 2 + 0.32);
        scene.add(banner);
      }
      if (DATA_CENTER_NAMES[idx] === 'Oracle') {
        // Neon UNIT 8200 signs with a Star of David on the other three sides.
        var u8200Mat = new THREE.MeshBasicMaterial({ map: makeUnit8200Texture() });
        [
          { px: x, pz: z - dp / 2 - 0.32, ry: Math.PI },
          { px: x + w / 2 + 0.32, pz: z, ry: Math.PI / 2 },
          { px: x - w / 2 - 0.32, pz: z, ry: -Math.PI / 2 }
        ].forEach(function (q) {
          var s2 = new THREE.Mesh(new THREE.PlaneGeometry(13, 3.25), u8200Mat);
          s2.position.set(q.px, y + h - 4, q.pz);
          s2.rotation.y = q.ry;
          scene.add(s2);
        });
      }
      // Flagpole with a large waving Iranian flag on the roof.
      var poleX = x - w / 2 + 2.5, poleZ = z - dp / 2 + 2.5, poleH = 13;
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, poleH, 6),
        mat(0x9aa2a5, { metalness: 0.5 }));
      pole.position.set(poleX, y + h + poleH / 2, poleZ);
      scene.add(pole);
      var flagMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(6, 3.4, 8, 1),
        new THREE.MeshLambertMaterial({ map: makeTruckFlagTexture(), side: THREE.DoubleSide }));
      flagMesh.position.set(poleX + 3.05, y + h + poleH - 1.9, poleZ);
      scene.add(flagMesh);
      DC_FLAGS.push(flagMesh);
      DATA_CENTERS.push({ id: 'DATA_CENTER_' + (idx + 1), name: 'MASSIVE DATA CENTER', x: x, z: z, w: w, d: dp, h: h });
      addLandmark('Massive Data Center ' + (idx + 1), x, z, 'DATA CENTER', 'dataCenter');
    });
    buildDataCenterTech(scene);

    // Deep-water port pier on the south shore, at sea level. Cargo ships and
    // tankers from the mainland port dock here.
    var portPierX = cx + 22, portPierZ0 = cz + ISLAND.rz - 2, portPierLen = 34;
    addBox(scene, 'ISLAND_PORT_PIER', portPierX, MISSILE_FLOOR + 0.3, portPierZ0 + portPierLen / 2, 14, 0.6, portPierLen, mat(0x8d8f8b), false);
    for (var ppz = 4; ppz < portPierLen; ppz += 6) {
      [-1, 1].forEach(function (ps) {
        var pile = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 6, 8), mat(0x5d5a52));
        pile.position.set(portPierX + ps * 6, MISSILE_FLOOR - 2.5, portPierZ0 + ppz);
        scene.add(pile);
      });
    }
    addBox(scene, 'ISLAND_PORT_SHED', portPierX - 4, MISSILE_FLOOR + 2.4, portPierZ0 + 8, 5, 4, 8, mat(0x6f765b, { roughness: 0.9 }), false);
    addBox(scene, 'ISLAND_PORT_SHED_ROOF', portPierX - 4, MISSILE_FLOOR + 4.6, portPierZ0 + 8, 5.6, 0.4, 8.6, mat(0x4a4f45), false);
    var portCrane = new THREE.Group();
    portCrane.add(boxMesh(1.2, 12, 1.2, mat(0xd8b23a), 0, 6, 0));
    portCrane.add(boxMesh(1.0, 1.0, 14, mat(0xd8b23a), 0, 11.5, 5));
    portCrane.add(boxMesh(0.4, 2.5, 0.4, mat(0x30343a), 0, 9.8, 10.5));
    portCrane.position.set(portPierX, MISSILE_FLOOR + 0.6, portPierZ0 + 20);
    scene.add(portCrane);

    // Nature preserve on north side.
    for (var n = 0; n < 42; n++) {
      var a = n * 1.618;
      var rad = 0.15 + (n % 7) * 0.055;
      var nx = cx + Math.cos(a) * ISLAND.rx * rad;
      var nz = cz - ISLAND.rz * (0.48 + (n % 5) * 0.055);
      if (islandN(nx, nz) < 0.88 && Math.abs(nx - cx) > 14) addTree(scene, nx, nz, 0.8 + (n % 3) * 0.18);
    }

    addLandmark(ISLAND.name, cx, cz, 'PORTAL AIRBASE ISLAND', 'island');
    addLandmark('Shahed-136 Launch Area', SHAHED_ORIGIN.x, SHAHED_ORIGIN.z, 'SHAHED-136', 'shahedOrigin');
    addLandmark('Triangle UFO Launch Area', UFO_ORIGIN.x, UFO_ORIGIN.z, 'TRIANGLE UFO', 'ufoOrigin');
  }

  function exportToImageMap() {
    // Export buildings and landmarks for the map editor.
    // Only works when running in the map editor (CC.bakedMap exists).
    if (!CC.bakedMap) return;
    
    var cx = ISLAND.x, cz = ISLAND.z;
    var rx = ISLAND.rx, rz = ISLAND.rz;
    
    // Buildings array for ImageMap
    var islandBuildings = [];
    var islandLandmarks = [];
    var islandRoads = [];
    
    // Add island roads
    islandRoads = ISLAND_ROADS.map(function(r) {
      return {
        name: r.name,
        type: r.type,
        width: r.width,
        closed: r.closed,
        points: r.points.map(function(p) { return [p[0], p[1]]; })
      };
    });
    
    // Barracks
    islandBuildings.push({
      x: cx - 75, z: cz + 45, w: 32, l: 18, h: 6, color: 0x6f765b
    });
    islandLandmarks.push({ name: 'BARRACKS', label: 'BARRACKS', x: cx - 75, z: cz + 45, kind: 'barracks' });
    
    // Data centers - same layout as the 3D scene, all inside the ring road.
    DATA_CENTER_SPOTS.forEach(function (spot, idx) {
      var dx = cx + spot.dx;
      var dz = cz + spot.dz;
      islandBuildings.push({
        x: dx, z: dz, w: spot.w, l: spot.d, h: spot.h, color: 0x101820
      });
      islandLandmarks.push({ name: 'MASSIVE DATA CENTER ' + (idx + 1), label: 'DATA CENTER', x: dx, z: dz, kind: 'dataCenter' });
    });
    
    // Shahed-136 runway (as building for visibility)
    islandBuildings.push({
      x: cx, z: cz, w: 150, l: 28, h: 0.14, color: 0x252a2d
    });
    
    // Add to bakedMap (map editor reads from here)
    if (!CC.bakedMap.buildings) CC.bakedMap.buildings = [];
    if (!CC.bakedMap.landmarks) CC.bakedMap.landmarks = [];
    if (!CC.bakedMap.roads) CC.bakedMap.roads = [];
    
    for (var i = 0; i < islandBuildings.length; i++) {
      CC.bakedMap.buildings.push(islandBuildings[i]);
    }
    for (var i = 0; i < islandLandmarks.length; i++) {
      CC.bakedMap.landmarks.push(islandLandmarks[i]);
    }
    for (var i = 0; i < islandRoads.length; i++) {
      CC.bakedMap.roads.push(islandRoads[i]);
    }
    
    // Also add to ImageMap if it exists
    if (CC.ImageMap) {
      if (!CC.ImageMap.buildings) CC.ImageMap.buildings = [];
      if (!CC.ImageMap.landmarks) CC.ImageMap.landmarks = [];
      
      for (var i = 0; i < islandBuildings.length; i++) {
        CC.ImageMap.buildings.push(islandBuildings[i]);
      }
      for (var i = 0; i < islandLandmarks.length; i++) {
        CC.ImageMap.landmarks.push(islandLandmarks[i]);
      }
      // Add roads to ImageMap for editor display
      if (!CC.ImageMap.roads) CC.ImageMap.roads = [];
      for (var i = 0; i < islandRoads.length; i++) {
        CC.ImageMap.roads.push(islandRoads[i]);
      }
    }
  }

  function wrapWorldInit() {
    if (!CC.World || originalWorldInit) return;
    originalWorldInit = CC.World.init;
    CC.World.init = function (scene) {
      exportToImageMap();
      applyPatch();
      var result = originalWorldInit.apply(CC.World, arguments);
      build(scene);
      return result;
    };
  }

  // For map editor: export assets to bakedMap immediately if World isn't initialized yet
  if (CC.bakedMap && !CC.World) {
    exportToImageMap();
  }

  wrapWorldInit();

  CC.PortalIsland = {
    ISLAND: ISLAND,
    PORTAL: PORTAL,
    AIRSTRIP: AIRSTRIP,
    ABDUCTION_ZONE: ABDUCTION_ZONE,
    SHAHED_ORIGIN: SHAHED_ORIGIN,
    UFO_ORIGIN: UFO_ORIGIN,
    RUNWAY: RUNWAY,
    roads: ISLAND_ROADS,
    militaryVehicles: MILITARY_VEHICLES,
    dataCenters: DATA_CENTERS,
    signs: SIGNS,
    onIsland: onIsland,
    islandHeight: baseIslandHeight,
    // Composite height used inside the island: airstrip deck where covered,
    // otherwise the flat island surface.
    heightAt: function (x, z) {
      var a = airstripTopAt(x, z);
      return a != null ? a : baseIslandHeight(x, z);
    },
    // Flat island surface only (terrain mesh under the airstrip).
    groundHeightAt: baseIslandHeight,
    build: build,
    applyPatch: applyPatch
  };
})();
