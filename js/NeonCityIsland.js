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
        return originalIsWater(x, z);
      },
      distanceToWater: function (x, z) {
        var own = islandDistanceToWater(x, z);
        if (onIsland(x, z)) return own;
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
        wall.receiveShadow = true;
        group.add(wall);
      }
    }
    // Solid end walls.
    [-1, 1].forEach(function (end) {
      var ue = end * L / 2;
      var xze = worldXZ(ue);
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
      // Reversed: the chase now runs from the high side back toward the portal.
      var d = (bl.i - head + n) % n;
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

    // Russian jets on the runway.
    addJet(scene, 'RUSSIAN_JET_A', cx - 45, cz - 12, 0.04);
    addJet(scene, 'RUSSIAN_JET_B', cx + 12, cz + 12, -0.05);
    addJet(scene, 'RUSSIAN_JET_C', cx + 58, cz - 8, 0.03);

    // Military-only vehicles on the paved road network: pickup trucks + tanks.
    buildMilitaryVehicles(scene);

    // Fuel depot + barracks.
    var fuelY = baseIslandHeight(cx + 75, cz - 55);
    addBox(scene, 'FUEL_DEPOT', cx + 75, fuelY + 3, cz - 55, 26, 6, 18, mat(0x9a6a2e, { metalness: 0.35 }));
    for (var t = 0; t < 4; t++) {
      var tank = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 10, 16), mat(0x8d8f8b, { metalness: 0.45 }));
      tank.name = 'FUEL_TANK_' + (t + 1);
      tank.position.set(cx + 62 + t * 8, fuelY + 5, cz - 72);
      scene.add(tank);
      if (CC.World && CC.World.obstacles) CC.World.obstacles.push({ x: tank.position.x, z: tank.position.z, r: 4, type: 'fuel tank' });
    }
    addLandmark('Fuel Depot', cx + 75, cz - 55, 'FUEL DEPOT', 'fuelDepot');

    var barracksY = baseIslandHeight(cx - 75, cz + 45);
    addBox(scene, 'BARRACKS', cx - 75, barracksY + 3, cz + 45, 32, 6, 18, mat(0x6f765b, { roughness: 0.9 }));
    for (var b = 0; b < 4; b++) addBox(scene, 'BARRACKS_HUT_' + b, cx - 90 + b * 9, barracksY + 2.2, cz + 66, 7, 4.4, 6, mat(0x5f674e));
    addLandmark('Barracks', cx - 75, cz + 45, 'BARRACKS', 'barracks');

    // Massive data centers. Each is pulled 50 ft (15.24 m) toward the runway
    // so they no longer block the road.
    var dcSpots = [[-36.33, 52.47], [36.33, 52.47], [-61.48, -50.62], [61.48, -50.62]];
    dcSpots.forEach(function (spot, idx) {
      var x = cx + spot[0], z = cz + spot[1];
      var y = baseIslandHeight(x, z);
      var w = idx === 0 ? 42 : 34, dp = idx === 0 ? 30 : 26, h = idx === 0 ? 34 : 28;
      addBox(scene, 'MASSIVE_DATA_CENTER_' + (idx + 1), x, y + h / 2, z, w, h, dp, mat(0x101820, { metalness: 0.75, emissive: 0x2ce8ff, emissiveIntensity: 0.08 }));
      addBox(scene, 'DATA_CENTER_ROOF_RACK_' + (idx + 1), x, y + h + 1, z, w * 0.75, 1.5, dp * 0.55, mat(0x03080d, { metalness: 0.65 }), false);
      var ring = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.18, 8, 32), new THREE.MeshBasicMaterial({ color: 0x2ce8ff, transparent: true, opacity: 0.45 }));
      ring.name = 'DATA_CENTER_GLOW_' + (idx + 1); ring.position.set(x, y + h * 0.5, z + dp / 2 + 0.2); ring.rotation.x = Math.PI / 2; scene.add(ring);
      DATA_CENTERS.push({ id: 'DATA_CENTER_' + (idx + 1), name: 'MASSIVE DATA CENTER', x: x, z: z, w: w, d: dp, h: h });
      addLandmark('Massive Data Center ' + (idx + 1), x, z, 'DATA CENTER', 'dataCenter');
    });

    // Nature preserve on north side.
    for (var n = 0; n < 42; n++) {
      var a = n * 1.618;
      var rad = 0.15 + (n % 7) * 0.055;
      var nx = cx + Math.cos(a) * ISLAND.rx * rad;
      var nz = cz - ISLAND.rz * (0.48 + (n % 5) * 0.055);
      if (islandN(nx, nz) < 0.88) addTree(scene, nx, nz, 0.8 + (n % 3) * 0.18);
    }

    // Arabic signs + Iranian flags.
    addSprite(scene, 'ARABIC_SIGN_AIRBASE', 'قاعدة جوية', cx, groundY + 12, cz - ISLAND.rz * 0.92, '#05080c', '#2ce8ff', 22);
    addSprite(scene, 'ARABIC_SIGN_SHAHED', 'شاهد 136', SHAHED_ORIGIN.x, baseIslandHeight(SHAHED_ORIGIN.x, SHAHED_ORIGIN.z) + 9, SHAHED_ORIGIN.z, '#05080c', '#ffab3d', 18);
    addSprite(scene, 'ARABIC_SIGN_FUEL', 'محطة وقود', cx + 75, fuelY + 9, cz - 55, '#05080c', '#2fffb0', 16);
    addSprite(scene, 'ARABIC_SIGN_BARRACKS', 'ثكنات', cx - 75, barracksY + 9, cz + 45, '#05080c', '#2ce8ff', 16);
    addSprite(scene, 'ARABIC_SIGN_DATA_CENTER', 'مركز بيانات', cx + 36.33, baseIslandHeight(cx + 36.33, cz + 52.47) + 20, cz + 52.47, '#05080c', '#2ce8ff', 16);
    addFlag(scene, 'IRANIAN_FLAG_1', cx + 32, groundY + 8, cz - ISLAND.rz * 0.92);
    addFlag(scene, 'IRANIAN_FLAG_2', SHAHED_ORIGIN.x + 20, baseIslandHeight(SHAHED_ORIGIN.x + 20, SHAHED_ORIGIN.z) + 7, SHAHED_ORIGIN.z);
    addFlag(scene, 'IRANIAN_FLAG_3', UFO_ORIGIN.x - 20, baseIslandHeight(UFO_ORIGIN.x - 20, UFO_ORIGIN.z) + 7, UFO_ORIGIN.z);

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
    
    // Fuel depot
    islandBuildings.push({
      x: cx + 75, z: cz - 55, w: 26, l: 18, h: 6, color: 0x9a6a2e
    });
    islandLandmarks.push({ name: 'FUEL DEPOT', label: 'FUEL DEPOT', x: cx + 75, z: cz - 55, kind: 'fuelDepot' });
    
    // Barracks
    islandBuildings.push({
      x: cx - 75, z: cz + 45, w: 32, l: 18, h: 6, color: 0x6f765b
    });
    islandLandmarks.push({ name: 'BARRACKS', label: 'BARRACKS', x: cx - 75, z: cz + 45, kind: 'barracks' });
    
    // Data centers (moved south of ring road to avoid blocking circular road)
    // Original positions (cx-50,cz+65), (cx-25,cz+87), (cx,cz+109) were inside the ring road.
    // Ring road z-range: [cz-rz*RING_R, cz+rz*RING_R] = [-1952.6, -1759.4].
    // Moved to z = cz - 110, cz - 105, cz - 100 (south of ring road, on island z >= -1971).
    for (var idx = 0; idx < 3; idx++) {
      var dx = cx - 50 + idx * 25;
      var dz = cz - 110 + idx * 5;  // moved south to avoid ring road obstruction
      var w = 30, d = 40, h = 15;
      islandBuildings.push({
        x: dx, z: dz, w: w, l: d, h: h, color: 0x101820
      });
      islandLandmarks.push({ name: 'MASSIVE DATA CENTER ' + (idx + 1), label: 'DATA CENTER', x: dx, z: dz, kind: 'dataCenter' });
    }
    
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
    build: build,
    applyPatch: applyPatch
  };
})();
