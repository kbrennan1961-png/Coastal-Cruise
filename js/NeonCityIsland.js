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
    x1: -64, z1: -1856,   // high end spans the ring road (underpass)
    width: 16,
    rise: 5,
    lowY: GROUND_Y + 1.8288   // deck raised 6 ft above the road surface
  };
  var airstripSurfaceWrapped = false;
  var baseGetSurfaceHeight = null;

  // Data center layout, shared by the 3D builder and the map-editor export.
  // Offsets are relative to the island centre; every footprint stays inside
  // the ring road (0.84 of the island radii).
  var DATA_CENTER_SPOTS = [
    { dx: -30.7, dz: 44.34, w: 42, d: 30, h: 34 },    // southwest
    { dx: 32.7, dz: 47.22, w: 34, d: 26, h: 28 },     // southeast
    { dx: -47.03, dz: -38.72, w: 34, d: 26, h: 28 },  // northwest
    { dx: 30, dz: -50, w: 34, d: 26, h: 28 }          // northeast
  ];
  var DATA_CENTER_NAMES = ['Google', 'Orakle', 'Microsalt', 'Lies Social'];
  var DC_WINDOW_MATS = [];
  var DC_FLAGS = [];
  var DC_SEARCHLIGHTS = [];

  // Outer landmass (flat shelf + raised city plateau) and shoreline treatment.
  // The editor land patch is a ~300 m radius disc centred at (74, -1854).
  var OUTER_SHELF = { x: 74, z: -1854, radius: 300 };
  var BULKHEAD_ARC = {
    halfAngle: 0.90,       // ~200 m of coast beyond each side of the oil terminal
    topY: 3.25,
    bottomY: -2.6,
    northEdgeZ: -1922,
    southEdgeZ: -1782,
    x0: 274,
    x1: 414
  };
  // Small 1-2 m grassy hills on the northwest shelf, opposite the oil terminal
  // (east) and aerodrome (southwest).
  var SMALL_HILLS = [
    { x: -62, z: -1988, r: 28, h: 1.45 },
    { x: -8, z: -2048, r: 34, h: 1.75 },
    { x: 48, z: -2058, r: 26, h: 1.25 },
    { x: -112, z: -1946, r: 30, h: 1.15 },
    { x: -24, z: -1978, r: 22, h: 1.0 },
    { x: 88, z: -2025, r: 24, h: 1.1 }
  ];
  // Security gravel road around the outer island shelf, 10 m inside the
  // shoreline. It runs from the oil-terminal/refinery side around the south,
  // west and north coast (never across the aerodrome runway) and has a
  // circular turnaround loop at each end.
  var PERIMETER_ROAD = {
    radius: OUTER_SHELF.radius - 10,
    angleStart: 0.42,
    angleEnd: Math.PI * 2 - 0.42,
    width: 8,
    loopRadius: 9.5
  };
  var PERIMETER_ROADS = {};
  // Supplied Splash5737 low-poly offshore rigs, baked into js/OilRigAssets.js.
  var OIL_RIG_SPOTS = [
    { x: 1011, z: -1394, heading: 0.22 },
    { x: 803, z: -1188, heading: -0.38 },
    { x: 903, z: -998, heading: 0.61 }
  ];
  // Coastal missile-city tunnel portals (ground level on the lower shelf).
  var TUNNEL_PORTALS = {
    west: { x: ISLAND.x - ISLAND.rx - 6, z: ISLAND.z },
    north: { x: ISLAND.x, z: ISLAND.z - ISLAND.rz - 6 },
    east: { x: ISLAND.x + ISLAND.rx + 6, z: ISLAND.z },
    south: { x: ISLAND.x, z: ISLAND.z + ISLAND.rz + 6 }
  };
  // Keep woodland and field planting clear of the aerodrome / runway / hangars
  // / barracks apron.
  var AERODROME_CLEAR = { minX: -120, maxX: 170, minZ: -1755, maxZ: -1550 };

  // Only military vehicles belong on the island road network.
  var MILITARY_ONLY = true;

  var PORTAL = { x: ISLAND.x, z: ISLAND.z, radius: 24 };
  // Downloaded AERODROME model on the flat land shelf south of the island.
  // Baked into js/AirportAssets.js at 0.5x (runway ~230 m); rotation PI puts
  // the apron on the north/Neon City side and the runway on the south/ocean side.
  var AERODROME = {
    modelKey: 'neon_aerodrome',
    x: 25, z: -1669,
    rotationY: Math.PI,
    scale: 1,
    yOffset: -0.08,
    apronHeight: 0.44,
    // Runway edge-light pairs extend slightly past both runway ends as
    // lead-in lights, mirroring the mainland airport. Offsets are relative to
    // AERODROME.z; the 0.5x baked runway is local z -39.5..-23.4, so the two
    // rows sit 2 m outside its north and south edges.
    runwayLights: { halfLength: 124, step: 8, zNorth: 21.4, zSouth: 41.5 },
    // Four Barracks south of the runway, long axes north-south (perpendicular
    // to the east-west runway).
    barracks: {
      modelKey: 'barracks',
      centersX: [10, 30, 50, 70],
      z: -1609,
      rotationY: Math.PI / 2,
      scale: 1
    },
    // Two matching AirCraft Hanger models on the north/apron edge, open fronts
    // facing south onto the apron.
    hangars: {
      scale: 1.2,
      frontZ: -1706.0,
      rotationY: Math.PI,
      centersX: [5, 37]
    },
    // Paved service road from the north edge of the apron to the south missile
    // city portal at (73, -1735), tucked under the raised Neon City rim.
    serviceRoad: {
      name: 'AERODROME MISSILE CITY SERVICE ROAD',
      width: 8,
      points: [[73, -1704.0], [73, -1735.0]]
    },
    // Parked on the apron. Every aircraft is registered as a stealable,
    // flyable CC.aircraftSpawns entry. Heading 0 faces south toward the runway.
    planes: [
      { key: 'me163_komet', x: 0.75, z: -1694.2, heading: 0 },
      { key: 'me163_komet', x: 25.75, z: -1694.2, heading: 0 },
      { key: 'me163_komet', x: 50.8, z: -1694.2, heading: 0 },
      { key: 'f15i_raam', x: 63.5, z: -1694.2, heading: 0 },
      { key: 'f15i_raam', x: 74.5, z: -1694.2, heading: 0 },
      { key: 'f15i_raam', x: 85.5, z: -1694.2, heading: 0 }
    ]
  };
  var AERODROME_AIRCRAFT_LABELS = {
    f15i_raam: "F-15I Ra'am",
    me163_komet: 'Me 163B Komet'
  };
  var ABDUCTION_ZONE = { x: ISLAND.x + 80, z: ISLAND.z, radius: 20 };
  var SHAHED_ORIGIN = { x: ISLAND.x + 80, z: ISLAND.z - 45 };
  var UFO_ORIGIN = { x: ISLAND.x + 35, z: ISLAND.z - 25 };
  var RUNWAY = { x: ISLAND.x, z: ISLAND.z, length: 150, width: 28, heading: 0 };
  var MILITARY_VEHICLES = [];
  var DATA_CENTERS = [];
  var SIGNS = [];
  var PERIMETER_ANIM = null;
  var ISLAND_WOODS = null;
  var ISLAND_FOLIAGE = null;
  var UPPER_PLANTING = null;
  var UPPER_PINES = [];
  var ISLAND_WALKERS = [];
  var ISLAND_VEHICLES = [];

  var originalCoast = null;
  var originalHeightAt = null;
  var originalGroundHeightAt = null;
  var originalSurfaceAt = null;
  var originalWorldInit = null;
  var applied = false;
  var built = false;

  function hypot2(dx, dz) { return Math.sqrt(dx * dx + dz * dz); }

  function islandN(x, z) {
    var dx = x - ISLAND.x, dz = z - ISLAND.z;
    var nx = dx / ISLAND.rx, nz = dz / ISLAND.rz;
    return Math.sqrt(nx * nx + nz * nz);
  }

  // Hot-path predicate: reject outside the island's bounding box with cheap
  // comparisons before any division/sqrt. Called by every height/water query.
  function onIsland(x, z) {
    var dx = x - ISLAND.x, dz = z - ISLAND.z;
    if (dx < -ISLAND.rx || dx > ISLAND.rx || dz < -ISLAND.rz || dz > ISLAND.rz) return false;
    dx /= ISLAND.rx; dz /= ISLAND.rz;
    return dx * dx + dz * dz <= 1.0;
  }

  function roads() { return ISLAND_ROADS; }

  function segDist(px, pz, ax, az, bx, bz) {
    var dx = bx - ax, dz = bz - az;
    var len2 = dx * dx + dz * dz;
    var t = len2 ? ((px - ax) * dx + (pz - az) * dz) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    var qx = ax + t * dx, qz = az + t * dz;
    return Math.hypot(px - qx, pz - qz);
  }

  var _islandRoadBounds = null;
  function islandRoadAt(x, z, pad) {
    var list = ISLAND_ROADS;
    if (!list.length) return null;
    if (!_islandRoadBounds) {
      var b = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, half: 0 };
      for (var bi = 0; bi < list.length; bi++) {
        var bp = list[bi].points || [];
        var bh = (list[bi].width || 14) * 0.5 + 8;
        if (bh > b.half) b.half = bh;
        for (var bj = 0; bj < bp.length; bj++) {
          if (bp[bj][0] < b.minX) b.minX = bp[bj][0];
          if (bp[bj][0] > b.maxX) b.maxX = bp[bj][0];
          if (bp[bj][1] < b.minZ) b.minZ = bp[bj][1];
          if (bp[bj][1] > b.maxZ) b.maxZ = bp[bj][1];
        }
      }
      _islandRoadBounds = b;
    }
    // Main-map ground queries call surfaceAt() constantly; reject points far
    // from the northern island before walking every road polyline.
    var bb = _islandRoadBounds;
    var padMax = pad == null ? 0 : pad;
    var reach = bb.half + Math.max(padMax, 4);
    if (x < bb.minX - reach || x > bb.maxX + reach ||
        z < bb.minZ - reach || z > bb.maxZ + reach) return null;
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      var pts = r.points;
      var w = (r.width || 14) / 2 + (pad == null ? 0.35 : pad);
      for (var j = 0; j < pts.length - 1; j++) {
        if (segDist(x, z, pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1]) <= w) return r;
      }
      if (r.closed && pts.length > 2) {
        if (segDist(x, z, pts[pts.length - 1][0], pts[pts.length - 1][1], pts[0][0], pts[0][1]) <= w) return r;
      }
    }
    return null;
  }

  function onIslandRoad(x, z, pad) {
    return !!islandRoadAt(x, z, pad);
  }

  // Open lower level of Neon City Island: the outer shelf outside the raised
  // city plateau, excluding the fenced oil-terminal yard and open water.
  function isLowerLevel(x, z) {
    if (onIsland(x, z)) return false;
    if (inOilTerminalYard(x, z)) return false;
    var dx = x - OUTER_SHELF.x, dz = z - OUTER_SHELF.z;
    return dx * dx + dz * dz <= (OUTER_SHELF.radius - 2) * (OUTER_SHELF.radius - 2);
  }

  function inAerodromeClearZone(x, z, pad) {
    var p = pad || 0;
    return x >= AERODROME_CLEAR.minX - p && x <= AERODROME_CLEAR.maxX + p &&
      z >= AERODROME_CLEAR.minZ - p && z <= AERODROME_CLEAR.maxZ + p;
  }

  function inTunnelPortalClearZone(x, z, pad) {
    var p = pad || 0;
    var keys = ['west', 'north', 'east', 'south'];
    for (var i = 0; i < keys.length; i++) {
      var t = TUNNEL_PORTALS[keys[i]];
      if (Math.hypot(x - t.x, z - t.z) < 20 + p) return true;
    }
    return false;
  }

  function onRunway(x, z) {
    return Math.abs(x - RUNWAY.x) <= RUNWAY.length / 2 + 1 &&
      Math.abs(z - RUNWAY.z) <= RUNWAY.width / 2 + 1;
  }

  function onLaunchPad(x, z) {
    return Math.hypot(x - SHAHED_ORIGIN.x, z - SHAHED_ORIGIN.z) <= 18 ||
      Math.hypot(x - UFO_ORIGIN.x, z - UFO_ORIGIN.z) <= 18;
  }

  function baseIslandHeight(x, z) {
    // The island is a flat airbase apron: one paved/grass level inside the
    // shoreline, sea level (0) outside. This keeps `CC.heightAt`, the rendered
    // ground, paved roads and every pedestrian/vehicle on exactly the same
    // surface — no hills to sink into sand, no floating on raised terrain.
    if (islandN(x, z) >= 1) return 0;
    return GROUND_Y;
  }

  // Underground tunnel floor exception (the missile-city ring at y=2 sits
  // far below the 76 m island surface). Returns the tunnel floor only when
  // the entity's current height proves it is already underground, so
  // surface traffic on the island above is never pulled down. Mirrors the
  // Burger Bay underpass exception (CC.underpassGroundAt) one level down.
  function tunnelGroundAt(x, z, currentY) {
    if (currentY == null || !(currentY < GROUND_Y - 20)) return null;
    if (islandN(x, z) >= 0.98) return null;
    return MISSILE_FLOOR;
  }

  // Geometry-only top of the raised drone airstrip at (x, z), or null when
  // outside its footprint. Ground traffic (including the ring road and main
  // street under the strip) uses baseIslandHeight/CC.heightAt and passes below;
  // only the drones' runway takeoff queries this deck height explicitly.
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

  function angleDelta(a, b) {
    var d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }
  function inBulkheadArc(theta) {
    return Math.abs(angleDelta(theta, 0)) <= BULKHEAD_ARC.halfAngle;
  }
  // Beach width varies smoothly between 20 m and 50 m; the sector facing the
  // aerodrome narrows to 20 m so the runway light apron stays clear.
  function beachWidthAt(theta) {
    var base = 35 + 15 * Math.sin(theta * 2 + 0.8);
    var da = Math.abs(angleDelta(theta, 1.83));
    var taper = Math.max(0, Math.min(1, (da - 0.28) / 0.38));
    return 20 + (base - 20) * taper;
  }
  function beachInfoAt(x, z) {
    var dx = x - OUTER_SHELF.x, dz = z - OUTER_SHELF.z;
    var r = Math.hypot(dx, dz);
    var theta = Math.atan2(dz, dx);
    if (inBulkheadArc(theta)) return null;
    var width = beachWidthAt(theta);
    var inner = OUTER_SHELF.radius - width;
    if (r < inner) return null;
    return { r: r, theta: theta, width: width, inner: inner,
      t: (r - inner) / width };
  }
  function beachSurfaceY(info, base) {
    var R = OUTER_SHELF.radius;
    if (info.r > R) {
      var over = info.r - R;
      if (over > 3.5) return null;
      return 0.18 - over * 0.32;
    }
    var t = Math.max(0, Math.min(1, info.t));
    var b = base == null ? 2.6 : base;
    var s = t * t * (3 - 2 * t);
    var profile = 2.6 + (0.18 - 2.6) * s;
    var blend = Math.min(1, t / 0.16);
    blend = blend * blend * (3 - 2 * blend);
    var y = b + (profile - b) * blend;
    var duneW = Math.sin(Math.PI * Math.max(0, Math.min(1, (t - 0.05) / 0.62)));
    duneW *= duneW;
    if (duneW > 0) {
      var amp = 0.55 + 0.60 * (0.5 + 0.5 * Math.sin(info.theta * 4 + 0.7));
      var ridge = 0.5 + 0.5 * Math.sin(info.theta * 11 +
        Math.sin(info.theta * 3) * 1.4 + t * 5.0);
      var ridge2 = 0.5 + 0.5 * Math.sin(info.theta * 23 - t * 2.0);
      var dune = (ridge * ridge * 0.9 + ridge2 * 0.25) * amp * duneW;
      y += dune;
      if (y > 3.55) y = 3.55;
    }
    return y;
  }
  function smallHillHeightAt(x, z) {
    var total = 0;
    for (var i = 0; i < SMALL_HILLS.length; i++) {
      var h = SMALL_HILLS[i];
      var d = Math.hypot(x - h.x, z - h.z);
      if (d < h.r) {
        var k = 1 - d / h.r;
        total += h.h * k * k * (3 - 2 * k);
      }
    }
    return Math.min(2.0, total);
  }
  function inOilTerminalYard(x, z) {
    return x >= BULKHEAD_ARC.x0 && x <= BULKHEAD_ARC.x1 &&
      z >= BULKHEAD_ARC.northEdgeZ && z <= BULKHEAD_ARC.southEdgeZ;
  }
  function outerShelfWaterAt(x, z) {
    // Only override the coarse editor-land raster in the island's immediate
    // area. Other northern mainland expansion land must keep its own verdict.
    if (x < -400 || x > 550 || z < -2260 || z > -1450) return false;
    if (inOilTerminalYard(x, z)) return false;
    var dx = x - OUTER_SHELF.x, dz = z - OUTER_SHELF.z;
    return dx * dx + dz * dz > (OUTER_SHELF.radius + 0.25) * (OUTER_SHELF.radius + 0.25);
  }
  function outerTerrainHeightAt(x, z, base) {
    if (inOilTerminalYard(x, z)) return 2.70;
    if (outerShelfWaterAt(x, z)) return -12;
    var info = beachInfoAt(x, z);
    if (info) {
      var by = beachSurfaceY(info, base);
      return by != null ? by + 0.09 : base;
    }
    return base + smallHillHeightAt(x, z);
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

  // Every island road is reserved for military vehicles. `noNpcCars` /
  // `noTraffic` / `noPolice` keep civilian + police traffic off, and
  // `noParkedCars` keeps civilian parked cars off the carriageway. Optional
  // flags allow gravel security roads and main-road-style lamp placement.
  function islandRoadDef(name, width, closed, points, opts) {
    var d = {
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
    if (opts) {
      if (opts.type) d.type = opts.type;
      if (opts.lighted) d.lighted = true;
      if (opts.perimeter) d.perimeter = true;
      if (opts.perimeterLoop) d.perimeterLoop = true;
    }
    if (d.type === 'gravel') d.gravelTex = true;
    return d;
  }

  function circleRoadPoints(cx, cz, radius, count) {
    var pts = [];
    for (var i = 0; i < count; i++) {
      var a = i / count * Math.PI * 2;
      pts.push([cx + Math.cos(a) * radius, cz + Math.sin(a) * radius]);
    }
    return pts;
  }

  function perimeterArcPoints() {
    var pts = [];
    var steps = 96;
    var a0 = PERIMETER_ROAD.angleStart, a1 = PERIMETER_ROAD.angleEnd;
    for (var i = 0; i <= steps; i++) {
      var a = a0 + (a1 - a0) * i / steps;
      pts.push([
        OUTER_SHELF.x + Math.cos(a) * PERIMETER_ROAD.radius,
        OUTER_SHELF.z + Math.sin(a) * PERIMETER_ROAD.radius
      ]);
    }
    return pts;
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
    // The old ground-level runway access duplicated AIRBASE MAIN STREET
    // through the middle of the island; the elevated east-west runway now
    // spans that same corridor, so leave only the main street underneath it.
    // Service road from the aerodrome apron to the south missile-city portal
    // under the elevated island rim.
    var serviceRoad = AERODROME.serviceRoad;
    if (serviceRoad && serviceRoad.points && serviceRoad.points.length > 1) {
      ISLAND_ROADS.push(islandRoadDef(serviceRoad.name || 'AERODROME SERVICE ROAD',
        serviceRoad.width || 8, false,
        serviceRoad.points.map(function (p) { return [p[0], p[1]]; })));
    }
    // Lighted service road from the oil-terminal gate at (274,-1868) to the
    // eastern tunnel portal / island access at (227,-1856).
    ISLAND_ROADS.push(islandRoadDef('OIL TERMINAL SERVICE ROAD', 8, false,
      [[274, -1868], [227, -1856]]));

    // Security gravel road around the lower island perimeter, 10 m inside the
    // shoreline. It starts at the refinery (south turnaround) and ends at the
    // refinery (north turnaround), running around the south, west and north
    // coast so it never crosses the aerodrome runway.
    var arc = perimeterArcPoints();
    var perimeterDef = islandRoadDef('ISLAND SECURITY PERIMETER ROAD',
      PERIMETER_ROAD.width, false, arc, { type: 'gravel', lighted: true, perimeter: true });
    ISLAND_ROADS.push(perimeterDef);
    PERIMETER_ROADS.arc = perimeterDef;
    var southEnd = arc[0], northEnd = arc[arc.length - 1];
    // Keep each whole loop (including the carriageway edge) inside the 300 m
    // bulkhead. The old tangent/outward centres put the far side through the
    // wall. A 283.5 m centre radius leaves 3 m to the wall at the outer edge;
    // the 290 m arc endpoint still lands on the loop's paved shoulder.
    var Rl = PERIMETER_ROAD.loopRadius;
    var loopCenterRadius = OUTER_SHELF.radius - Rl - PERIMETER_ROAD.width * 0.5 - 3;
    var southAngle = PERIMETER_ROAD.angleStart;
    var northAngle = PERIMETER_ROAD.angleEnd;
    var southLoopCenter = [
      OUTER_SHELF.x + Math.cos(southAngle) * loopCenterRadius,
      OUTER_SHELF.z + Math.sin(southAngle) * loopCenterRadius
    ];
    var northLoopCenter = [
      OUTER_SHELF.x + Math.cos(northAngle) * loopCenterRadius,
      OUTER_SHELF.z + Math.sin(northAngle) * loopCenterRadius
    ];
    void southEnd; void northEnd;
    var southLoop = islandRoadDef('ISLAND PERIMETER TURNAROUND SOUTH',
      PERIMETER_ROAD.width, true,
      circleRoadPoints(southLoopCenter[0], southLoopCenter[1], Rl, 20),
      { type: 'gravel', lighted: true, perimeterLoop: true });
    var northLoop = islandRoadDef('ISLAND PERIMETER TURNAROUND NORTH',
      PERIMETER_ROAD.width, true,
      circleRoadPoints(northLoopCenter[0], northLoopCenter[1], Rl, 20),
      { type: 'gravel', lighted: true, perimeterLoop: true });
    ISLAND_ROADS.push(southLoop, northLoop);
    PERIMETER_ROADS.southLoop = southLoop;
    PERIMETER_ROADS.northLoop = northLoop;
    PERIMETER_ROADS.southLoopCenter = southLoopCenter;
    PERIMETER_ROADS.northLoopCenter = northLoopCenter;

    // Lit gravel service spurs perpendicular to the perimeter road leading to
    // the ground-level west and north missile-city tunnel entrances.
    var westStart = [OUTER_SHELF.x - PERIMETER_ROAD.radius, OUTER_SHELF.z];
    var northStart = [OUTER_SHELF.x, OUTER_SHELF.z - PERIMETER_ROAD.radius];
    var westService = islandRoadDef('WEST TUNNEL SERVICE ROAD', 8, false,
      [[westStart[0], westStart[1]], [TUNNEL_PORTALS.west.x, TUNNEL_PORTALS.west.z]],
      { type: 'gravel', lighted: true });
    var northService = islandRoadDef('NORTH TUNNEL SERVICE ROAD', 8, false,
      [[northStart[0], northStart[1]], [TUNNEL_PORTALS.north.x, TUNNEL_PORTALS.north.z]],
      { type: 'gravel', lighted: true });
    ISLAND_ROADS.push(westService, northService);
    PERIMETER_ROADS.westService = westService;
    PERIMETER_ROADS.northService = northService;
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
        if (outerShelfWaterAt(x, z)) return true;
        // Editor land wins over the northern-sea blanket: when the original
        // coast carries the terrain-area/elevation land patches, their dry
        // verdict stands (expanded-section land+hills stay dry).
        var orig = originalIsWater(x, z);
        if (!orig && (baseCoast._elevationLandPatched || baseCoast._terrainAreaPatched)) return false;
        // Extra north + east gridded extension is open sea, not empty land.
        var A = (CC.C && CC.C.ASSET_WORLD) || null;
        if (A && (x < A.minX || x > A.maxX || z < A.minZ || z > A.maxZ)) return true;
        // The open sea north of the mainland, between it and the island.
        if (z < -360) return true;
        return orig;
      },
      distanceToWater: function (x, z) {
        var own = islandDistanceToWater(x, z);
        if (onIsland(x, z)) return own;
        if (outerShelfWaterAt(x, z)) {
          var r = Math.hypot(x - OUTER_SHELF.x, z - OUTER_SHELF.z);
          return -Math.max(1.5, r - OUTER_SHELF.radius);
        }
        // Editor land (terrain polygons + raised hills rasterized into the
        // terrain-type grid) is dry: report a positive land distance there
        // instead of the northern-sea island distance.
        if (CC.editorTerrainTypeAt && CC.editorTerrainTypeAt(x, z) === 1) {
          return Math.max(originalDistanceToWater(x, z), 2);
        }
        // In the northern sea, distance is measured from the island shore.
        if (z < -360) return own;
        var other = originalDistanceToWater(x, z);
        return own > 0 ? Math.max(own, other) : other;
      }
    };

    CC.groundHeightAt = function (x, z) {
      if (onIsland(x, z)) return baseIslandHeight(x, z);
      var base = originalGroundHeightAt ? originalGroundHeightAt(x, z)
        : (originalHeightAt ? originalHeightAt(x, z) : 0);
      return outerTerrainHeightAt(x, z, base);
    };
    CC.heightAt = function (x, z) {
      if (onIsland(x, z)) return baseIslandHeight(x, z);
      var base = originalHeightAt ? originalHeightAt(x, z)
        : (originalGroundHeightAt ? originalGroundHeightAt(x, z) : 0);
      return outerTerrainHeightAt(x, z, base);
    };
    CC.surfaceAt = function (x, z) {
      var roadHit = islandRoadAt(x, z, 0);
      if (roadHit) return roadHit.type === 'gravel' ? 'gravel' : 'road';
      if (onLaunchPad(x, z)) return 'road';
      if (onIsland(x, z)) return 'grass';
      if (inOilTerminalYard(x, z)) return 'gravel';
      var bi = beachInfoAt(x, z);
      if (bi && bi.r <= OUTER_SHELF.radius + 1.5) return 'grass';
      if (CC.lighthouseTrailKindAt && CC.lighthouseTrailKindAt(x, z)) return 'gravel';
      return originalSurfaceAt ? originalSurfaceAt(x, z) : 'grass';
    };

    // Elevated drone runway: solid walk/drive surface across its entire top,
    // while ground traffic underneath stays on AIRBASE MAIN STREET. The y
    // context picks the deck only when an entity is already on/above it (or
    // flying onto it); callers without y remain on the ground underneath.
    if (!airstripSurfaceWrapped && CC.getSurfaceHeight) {
      airstripSurfaceWrapped = true;
      baseGetSurfaceHeight = CC.getSurfaceHeight;
      CC.getSurfaceHeight = function (x, z, opts) {
        var base = baseGetSurfaceHeight(x, z, opts);
        var top = airstripTopAt(x, z);
        if (top == null || !(top > base)) return base;
        opts = opts || {};
        if (opts.mode === 'aircraft' || opts.aircraft) {
          return (opts.y != null && opts.y >= top - 1.1) ? top : base;
        }
        if (opts.y != null && opts.y >= top - 0.45) return top;
        return base;
      };
    }

    CC.roadDefs = (CC.roadDefs || []).concat(ISLAND_ROADS);
    if (CC.buildRoadSegments) CC.buildRoadSegments();
    if (CC.buildBridgeSegments) CC.buildBridgeSegments();
  }

  function mat(color, opts) {
    opts = opts || {};
    return new THREE.MeshStandardMaterial({
      color: color,
      map: opts.map || (CC.TextureGenerator && CC.TextureGenerator.surfaceGrain
        ? CC.TextureGenerator.surfaceGrain() : null),
      roughness: opts.roughness == null ? 0.75 : opts.roughness,
      metalness: opts.metalness == null ? 0.25 : opts.metalness,
      emissive: opts.emissive || 0x000000,
      emissiveIntensity: opts.emissiveIntensity == null ? 0 : opts.emissiveIntensity
    });
  }

  var runwayAsphaltFallbackMat = null;
  function runwayAsphaltMaterial() {
    if (CC.Details && CC.Details.roadwayAsphaltMaterial) return CC.Details.roadwayAsphaltMaterial();
    if (runwayAsphaltFallbackMat) return runwayAsphaltFallbackMat;
    runwayAsphaltFallbackMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: CC.TextureGenerator ? CC.TextureGenerator.asphaltPlain() : null,
      roughness: 0.96, metalness: 0, side: THREE.DoubleSide
    });
    runwayAsphaltFallbackMat.name = 'roadwayAsphalt';
    return runwayAsphaltFallbackMat;
  }
  function tileRunwayAsphaltUV(geo) {
    if (CC.Details && CC.Details.tileAsphaltUV) return CC.Details.tileAsphaltUV(geo, 8);
    var t = 8, pos = geo.attributes.position, uv = geo.attributes.uv;
    if (!uv) {
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.count * 2), 2));
      uv = geo.attributes.uv;
    }
    var norm = geo.attributes.normal;
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      var nx = norm ? Math.abs(norm.getX(i)) : 0;
      var ny = norm ? Math.abs(norm.getY(i)) : 1;
      var nz = norm ? Math.abs(norm.getZ(i)) : 0;
      if (ny >= nx && ny >= nz) uv.setXY(i, z / t, x / t);
      else if (nx >= nz) uv.setXY(i, z / t, y / t);
      else uv.setXY(i, x / t, y / t);
    }
    uv.needsUpdate = true;
    return geo;
  }

  function addBox(scene, name, x, y, z, sx, sy, sz, material, obstacle) {
    var mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    scene.add(mesh);
    if (obstacle !== false && CC.World && CC.World.obstacles) {
      CC.World.obstacles.push({ x: x, z: z, r: Math.max(sx, sz) * 0.5, y: y - sy * 0.5, type: name.toLowerCase() });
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

  // Willys MB jeep from the supplied Sketchfab model, baked offline into
  // js/AirportAssets.js as `jeep_willys`. Local forward is +Z with wheels at
  // Y=0, matching the island's vehicle heading convention.
  var WILLYS_MODEL_KEY = 'jeep_willys';
  function buildWillysJeep(scale) {
    var loader = CC.AssetLoader;
    if (!loader || typeof loader.buildModel !== 'function' ||
        !loader.models || !loader.models[WILLYS_MODEL_KEY]) return null;
    var jeep = loader.buildModel(WILLYS_MODEL_KEY, { scale: scale || 1 });
    if (!jeep) return null;
    jeep.name = 'WILLYS_JEEP';
    jeep.traverse(function (o) {
      o.userData = o.userData || {};
      o.userData.dynamic = true;
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });
    return jeep;
  }

  // Parked Willys military jeep. Registers an obstacle and tracks the vehicle.
  function addMilitaryPickup(scene, name, x, z, heading) {
    var ground = onIsland(x, z) ? baseIslandHeight(x, z)
      : (CC.heightAt ? CC.heightAt(x, z) : 0);
    var model = buildWillysJeep(1);
    if (!model) return null;
    var g = new THREE.Group(); g.name = name;
    g.position.set(x, ground + 0.04, z); g.rotation.y = heading || 0;
    g.add(model);
    scene.add(g);
    if (CC.World && CC.World.obstacles) {
      CC.World.obstacles.push({ x: x, z: z, r: 2.2, y: ground, type: 'military jeep' });
    }
    MILITARY_VEHICLES.push({
      kind: 'jeep', modelKey: WILLYS_MODEL_KEY, name: name,
      x: x, z: z, heading: heading || 0, mesh: g
    });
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
    if (CC.World && CC.World.obstacles) CC.World.obstacles.push({ x: x, z: z, r: 3.2, y: ground, type: 'tank' });
    MILITARY_VEHICLES.push({ kind: 'tank', name: name, x: x, z: z, heading: heading || 0, mesh: g });
    return g;
  }

  function boxMesh(w, h, d, m, x, y, z) {
    var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x || 0, y || 0, z || 0); mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  }

  function attachIslandCarModel(group, modelId, target) {
    if (!CC.ModelAdapter || !CC.ModelAdapter.attachNormalizedModel) return null;
    try {
      return CC.ModelAdapter.attachNormalizedModel(group, 'car', {
        modelId: modelId, target: target, fit: 'stretch'
      });
    } catch (err) {
      if (CC.ModelAdapter.recordError) CC.ModelAdapter.recordError(err);
      return null;
    }
  }

  function markIslandVehicleDynamic(group) {
    group.traverse(function (o) {
      o.userData = o.userData || {};
      o.userData.dynamic = true;
    });
  }

  // Scripted island soldiers (parade, perimeter patrol, deep-water port
  // platoons, missile-city guards) register here so the shared NPC collision
  // pass can push them clear of player/NPC vehicles just like the tracked
  // pedestrians/soldiers on the mainland. Optional `opts.xform` maps a
  // parent-local position to world space (used by rotated facility groups).
  function registerIslandWalker(group, radius, opts) {
    if (!group) return null;
    opts = opts || {};
    var rec = {
      group: group, radius: radius || 0.45,
      xform: opts.xform || null, yOffset: opts.yOffset || 0,
      x: group.position.x || 0, y: (group.position.y || 0) + (opts.yOffset || 0),
      z: group.position.z || 0,
      baseX: 0, baseZ: 0, pushX: 0, pushZ: 0, _lastT: null,
      onCollisionSync: function (x, z) {
        this.pushX = x - this.baseX;
        this.pushZ = z - this.baseZ;
      }
    };
    if (rec.xform) {
      var w = rec.xform.toWorld(rec.x, rec.z);
      rec.x = w.x; rec.z = w.z;
      rec.y = w.y != null ? w.y : rec.y;
    }
    rec.baseX = rec.x; rec.baseZ = rec.z;
    ISLAND_WALKERS.push(rec);
    return rec;
  }

  function applyIslandWalkerPose(rec, bx, bz, y, time) {
    if (!rec) return;
    var last = rec._lastT == null ? time : rec._lastT;
    var dt = Math.max(0, Math.min(0.1, time - last));
    rec._lastT = time;
    if (dt > 0 && (rec.pushX || rec.pushZ)) {
      var ease = Math.exp(-3.4 * dt);
      rec.pushX *= ease;
      rec.pushZ *= ease;
      if (Math.abs(rec.pushX) < 0.01) rec.pushX = 0;
      if (Math.abs(rec.pushZ) < 0.01) rec.pushZ = 0;
    }
    if (rec.xform) {
      var wb = rec.xform.toWorld(bx, bz);
      rec.baseX = wb.x; rec.baseZ = wb.z;
      rec.x = wb.x + rec.pushX; rec.z = wb.z + rec.pushZ;
      rec.y = (wb.y != null ? wb.y : y + rec.yOffset);
      var lp = rec.xform.toLocal(rec.x, rec.z);
      rec.group.position.set(lp.x, y, lp.z);
    } else {
      rec.baseX = bx; rec.baseZ = bz;
      rec.x = bx + rec.pushX; rec.z = bz + rec.pushZ;
      rec.y = y;
      rec.group.position.set(rec.x, y, rec.z);
    }
  }

  function registerIslandVehicle(group, halfWidth, halfLength) {
    if (!group) return null;
    var rec = {
      group: group,
      hw: halfWidth || 1.0,
      hl: halfLength || 2.2
    };
    ISLAND_VEHICLES.push(rec);
    return rec;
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

  // Paired blue runway edge lights: sequential blue lighting from west to east
  // with lead-in lamps past both runway ends.
  function buildAerodromeRunwayLights(scene, gy) {
    var cfg = AERODROME.runwayLights || {};
    var half = cfg.halfLength != null ? cfg.halfLength : 124;
    var step = cfg.step || 8;
    var zNorth = AERODROME.z + (cfg.zNorth != null ? cfg.zNorth : 21.4);
    var zSouth = AERODROME.z + (cfg.zSouth != null ? cfg.zSouth : 41.5);
    var group = new THREE.Group();
    group.name = 'AERODROME_RUNWAY_LIGHTS';
    group.position.set(0, gy, 0);
    scene.add(group);
    var postMat = new THREE.MeshStandardMaterial({
      color: 0x70787b, roughness: 0.75, metalness: 0.2
    });
    var dimBlue = 0x0b2c4d, litBlue = 0x2f9bff;
    var lights = [];
    var station = 0;
    for (var x = AERODROME.x - half; x <= AERODROME.x + half + 0.01; x += step) {
      [zNorth, zSouth].forEach(function (z) {
        var post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.09, 0.12, 0.75, 6), postMat);
        post.position.set(x, 0.38, z);
        post.castShadow = true;
        group.add(post);
        var bulbMat = new THREE.MeshStandardMaterial({
          color: dimBlue, emissive: dimBlue, emissiveIntensity: 0.35, roughness: 0.25
        });
        var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), bulbMat);
        bulb.position.set(x, 0.9, z);
        group.add(bulb);
        lights.push({
          mat: bulbMat, order: station, lit: false,
          dimColor: dimBlue, litColor: litBlue
        });
      });
      station++;
    }
    return { group: group, lights: lights, stations: station };
  }

  function updateAerodromeRunwayLights(time) {
    var a = CC.World && CC.World.aerodrome;
    if (!a || !a.runwayLights || !a.runwayLights.length) return;
    var cycle = 6;
    var phase = (time % cycle) / cycle;
    var sweep = Math.max(0, Math.min(1, (phase - 0.05) / 0.70));
    var reset = phase > 0.90;
    var last = Math.max(1, (a.runwayLightStations || 1) - 1);
    var litThrough = phase <= 0.05 ? -1 : Math.floor(sweep * last);
    for (var i = 0; i < a.runwayLights.length; i++) {
      var light = a.runwayLights[i];
      var lit = !reset && light.order <= litThrough;
      if (light.lit !== lit) {
        var color = lit ? light.litColor : light.dimColor;
        light.mat.color.setHex(color);
        light.mat.emissive.setHex(color);
        light.mat.emissiveIntensity = lit ? 3.0 : 0.35;
        light.lit = lit;
      }
    }
  }

  function buildAerodrome(scene) {
    var loader = CC.AssetLoader;
    if (!loader || typeof loader.buildModel !== 'function') return null;
    var model = loader.buildModel(AERODROME.modelKey, { scale: AERODROME.scale });
    if (!model) return null;
    var gy = CC.heightAt ? CC.heightAt(AERODROME.x, AERODROME.z) : 0;
    if (!isFinite(gy)) gy = 0;
    var g = new THREE.Group();
    g.name = 'NEON_CITY_AERODROME';
    g.position.set(AERODROME.x, gy + AERODROME.yOffset, AERODROME.z);
    g.rotation.y = AERODROME.rotationY;
    g.add(model);
    // Worn roadway asphalt across the baked runway strip (local z
    // -39.5..-23.4, full 230 m length). Sits just above part 0's flat black
    // runway surface and below the separate white/yellow painted markings.
    (function () {
      var x0 = -115.03, x1 = 115.03, z0 = -39.53, z1 = -23.38, y = 0.438;
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([
        x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1
      ], 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute([
        z0 / 8, x0 / 8, z0 / 8, x1 / 8, z1 / 8, x1 / 8, z1 / 8, x0 / 8
      ], 2));
      geo.setIndex([0, 2, 1, 0, 3, 2]);
      geo.computeVertexNormals();
      var runwayAsphalt = new THREE.Mesh(geo, runwayAsphaltMaterial());
      runwayAsphalt.name = 'AERODROME_RUNWAY_ASPHALT';
      runwayAsphalt.receiveShadow = true;
      model.add(runwayAsphalt);
    })();
    g.traverse(function (o) {
      o.userData = o.userData || {};
      o.userData.dynamic = true;
      if (o.isMesh) { o.receiveShadow = true; }
    });
    scene.add(g);
    var apronY = gy + AERODROME.yOffset + AERODROME.apronHeight;
    var runwayLights = buildAerodromeRunwayLights(scene, gy);
    var hangars = [];
    var hangarsGroup = new THREE.Group();
    hangarsGroup.name = 'NEON_CITY_AERODROME_HANGARS';
    var hangarSpec = AERODROME.hangars || {};
    if (loader.models && loader.models.aircraft_hangar) {
      var hangarScale = hangarSpec.scale || 1.2;
      var hangarFoot = loader.footprint ? loader.footprint('aircraft_hangar') : null;
      var hangarDepth = (hangarFoot ? hangarFoot.l : 20.586) * hangarScale;
      var hangarFrontZ = hangarSpec.frontZ != null ? hangarSpec.frontZ : -1706.0;
      var hangarCenterZ = hangarFrontZ - hangarDepth * 0.5;
      var hangarRotY = hangarSpec.rotationY != null ? hangarSpec.rotationY : Math.PI;
      (hangarSpec.centersX || [5, 37]).forEach(function (hx, hi) {
        var builtHangar = loader.buildModel('aircraft_hangar', { scale: hangarScale });
        if (!builtHangar) return;
        var holder = new THREE.Group();
        holder.name = 'AERODROME_HANGAR_' + (hi + 1);
        holder.add(builtHangar);
        var hy = CC.heightAt ? CC.heightAt(hx, hangarCenterZ) : gy;
        if (!isFinite(hy)) hy = gy;
        holder.position.set(hx, hy + 0.02, hangarCenterZ);
        holder.rotation.y = hangarRotY;
        holder.traverse(function (o) {
          o.userData = o.userData || {};
          o.userData.dynamic = true;
          if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
        });
        hangarsGroup.add(holder);
        hangars.push({
          modelKey: 'aircraft_hangar', x: hx, y: hy + 0.02,
          z: hangarCenterZ, frontZ: hangarFrontZ,
          rotationY: hangarRotY, scale: hangarScale, group: holder
        });
        if (CC.World && CC.World.obstacles) {
          CC.World.obstacles.push({
            x: hx, z: hangarCenterZ, r: hangarDepth * 0.45,
            y: hy, type: 'aircraft hangar'
          });
        }
      });
    }
    scene.add(hangarsGroup);
    var barracksList = [];
    var barracksGroup = new THREE.Group();
    barracksGroup.name = 'NEON_CITY_AERODROME_BARRACKS';
    var barracksSpec = AERODROME.barracks || {};
    var barracksKey = barracksSpec.modelKey || 'barracks';
    if (loader.models && loader.models[barracksKey]) {
      var barScale = barracksSpec.scale || 1;
      var barRotY = barracksSpec.rotationY != null ? barracksSpec.rotationY : Math.PI / 2;
      var barZ = barracksSpec.z != null ? barracksSpec.z : -1609;
      (barracksSpec.centersX || [10, 30, 50, 70]).forEach(function (bx, bi) {
        var builtBarracks = loader.buildModel(barracksKey, { scale: barScale });
        if (!builtBarracks) return;
        var holder = new THREE.Group();
        holder.name = 'AERODROME_BARRACKS_' + (bi + 1);
        holder.add(builtBarracks);
        var by = CC.heightAt ? CC.heightAt(bx, barZ) : gy;
        if (!isFinite(by)) by = gy;
        holder.position.set(bx, by + 0.02, barZ);
        holder.rotation.y = barRotY;
        holder.traverse(function (o) {
          o.userData = o.userData || {};
          o.userData.dynamic = true;
          if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
        });
        barracksGroup.add(holder);
        barracksList.push({
          modelKey: barracksKey, x: bx, y: by + 0.02, z: barZ,
          rotationY: barRotY, scale: barScale, group: holder
        });
        if (CC.World && CC.World.obstacles) {
          CC.World.obstacles.push({
            x: bx, z: barZ, r: 6.5, y: by, type: 'barracks'
          });
        }
      });
    }
    scene.add(barracksGroup);
    var planesGroup = new THREE.Group();
    planesGroup.name = 'NEON_CITY_AERODROME_AIRCRAFT';
    var planes = [];
    CC.aircraftSpawns = CC.aircraftSpawns || [];
    (AERODROME.planes || []).forEach(function (spec, i) {
      if (!spec || !spec.key) return;
      var built = loader.buildModel(spec.key, { scale: 1 });
      if (!built) return;
      var plane = new THREE.Group();
      plane.name = 'AERODROME_PLANE_' + spec.key + '_' + i;
      plane.add(built);
      plane.position.set(spec.x, apronY + 0.02, spec.z);
      plane.rotation.y = spec.heading || 0;
      plane.traverse(function (o) {
        o.userData = o.userData || {};
        o.userData.dynamic = true;
      });
      planesGroup.add(plane);
      var spawn = {
        key: 'plane',
        x: spec.x, z: spec.z,
        heading: spec.heading || 0,
        altitude: 1.3,
        label: AERODROME_AIRCRAFT_LABELS[spec.key] || 'Aircraft',
        model: plane,
        assetModel: spec.key,
        aerodrome: true
      };
      spawn.index = CC.aircraftSpawns.length;
      CC.aircraftSpawns.push(spawn);
      planes.push({
        key: spec.key, modelKey: spec.key,
        x: spec.x, y: apronY + 0.02, z: spec.z,
        heading: spec.heading || 0, group: plane, spawn: spawn,
        label: spawn.label
      });
    });
    scene.add(planesGroup);
    if (CC.World) {
      CC.World.aerodrome = {
        x: AERODROME.x, z: AERODROME.z, y: gy,
        apronY: apronY,
        group: g, rotationY: AERODROME.rotationY,
        modelKey: AERODROME.modelKey, scale: AERODROME.scale,
        bounds: loader.footprint ? loader.footprint(AERODROME.modelKey) : null,
        aircraftGroup: planesGroup, planes: planes,
        hangarGroup: hangarsGroup, hangars: hangars,
        barracksGroup: barracksGroup, barracks: barracksList,
        runwayLights: runwayLights.lights,
        runwayLightStations: runwayLights.stations,
        runwayLightGroup: runwayLights.group
      };
    }
    addLandmark('Neon City Aerodrome', AERODROME.x, AERODROME.z, 'AERODROME', 'aerodrome');
    return g;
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
      // Generous clearance keeps both airstrip side walls and the end cap open
      // across the full 14 m ring-road corridor so cars and pedestrians pass
      // underneath the launch strip without clipping concrete.
      return Math.abs(nn - 1) * ((ra + rb) / 2) < 14;
    }

    var group = new THREE.Group();
    group.name = 'DRONE_AIRSTRIP';
    group.position.set(midX, 0, midZ);
    group.rotation.y = yaw;
    scene.add(group);

    var deckMat = runwayAsphaltMaterial();
    var wallMat = new THREE.MeshStandardMaterial({
      color: 0xb8b6b0,
      map: CC.TextureGenerator ? CC.TextureGenerator.concrete() : null,
      roughness: 0.95, metalness: 0.05
    });
    var stripeMat = new THREE.MeshBasicMaterial({ color: 0xf2f2ea });

    // Sloped deck with the same tiled roadway asphalt texture.
    var deckGeo = new THREE.BoxGeometry(L, 0.8, W);
    tileRunwayAsphaltUV(deckGeo);
    var deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.set(0, midY, 0);
    deck.rotation.z = slope;
    deck.receiveShadow = true;
    group.add(deck);

    // Solid side walls, segment by segment, from the deck down to the ground.
    // Keep a grounding-height obstacle alongside every visible wall so walkers
    // and ground vehicles cannot pass through the raised runway's sides.
    var WALL_COLLIDER_Y = GROUND_Y - 1.55;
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
        var wx = midX + cosY * u + sinY * (side * (W / 2 - 0.45));
        var wz = midZ - sinY * u + cosY * (side * (W / 2 - 0.45));
        if (nearRingRoad(wx, wz)) continue;
        wall.receiveShadow = true;
        group.add(wall);
        if (CC.World && CC.World.obstacles) {
          CC.World.obstacles.push({
            x: wx, z: wz, box: true, rot: yaw,
            hx: segL * 0.5 + 0.1, hz: 0.45 + 0.05,
            r: Math.hypot(segL * 0.5 + 0.1, 0.5),
            y: WALL_COLLIDER_Y, solidHeight: h + 2.4, type: 'airstrip wall'
          });
        }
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
      if (CC.World && CC.World.obstacles) {
        CC.World.obstacles.push({
          x: xze[0], z: xze[1], box: true, rot: yaw,
          hx: 0.475 + 0.05, hz: W * 0.5 + 0.05,
          r: Math.hypot(0.525, W * 0.5 + 0.05),
          y: WALL_COLLIDER_Y, solidHeight: hE + 2.4, type: 'airstrip wall'
        });
      }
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
    updateDeepWaterPort(time);
    updateAerodromeRunwayLights(time);
    updatePerimeterPatrols(time);
    updateSmugglingRun(time);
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
    if (key === 'google' || key === 'goggle') {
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
    } else if (key === 'microsalt') {
      var sx = 250, sy = 64, sq = 50, gap = 8;
      [['#F25022', 0, 0], ['#7FBA00', 1, 0], ['#00A4EF', 0, 1], ['#FFB900', 1, 1]].forEach(function (q) {
        g.fillStyle = q[0];
        g.fillRect(sx + q[1] * (sq + gap), sy + q[2] * (sq + gap), sq, sq);
      });
      g.fillStyle = '#d7dde3';
      g.font = '600 80px "Segoe UI", Arial, sans-serif';
      g.textAlign = 'left';
      g.fillText('Microsalt', sx + 2 * sq + gap + 24, sy + 56);
    } else if (key === 'orakle') {
      g.fillStyle = '#C74634';
      g.font = '700 132px Arial, sans-serif';
      g.fillText('ORAKLE', 512, 112);
    } else {
      // Lies Social: bold L mark plus wordmark.
      g.fillStyle = '#ffffff';
      g.font = '700 140px Georgia, serif';
      g.fillText('L', 210, 112);
      g.font = '700 72px Georgia, serif';
      g.textAlign = 'left';
      g.fillText('LIES SOCIAL', 300, 96);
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
    // Downloaded pickup body; the former procedural chassis is error recovery.
    var truckModel = attachIslandCarModel(g, 'psx_pickup',
      { width: 1.9, height: 1.95, length: 4.9 });
    if (!truckModel) {
      g.add(boxMesh(1.9, 0.5, 4.6, tanDark, 0, 0.75, -0.1));
      g.add(boxMesh(1.8, 0.55, 2.2, tan, 0, 1.15, -1.2));
      g.add(boxMesh(0.12, 0.5, 2.2, tan, -0.9, 1.4, -1.2));
      g.add(boxMesh(0.12, 0.5, 2.2, tan, 0.9, 1.4, -1.2));
      g.add(boxMesh(1.8, 0.12, 0.12, tan, 0, 1.4, -2.3));
      g.add(boxMesh(1.8, 0.95, 1.5, tan, 0, 1.45, 1.05));
      g.add(boxMesh(1.6, 0.5, 0.08, glass, 0, 1.7, 1.78));
      g.add(boxMesh(1.7, 0.55, 0.9, tan, 0, 1.15, 2.0));
      g.add(boxMesh(1.9, 0.25, 0.3, dark, 0, 0.7, 2.45));
      var wheelGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.35, 10);
      [[-0.95, 1.5], [0.95, 1.5], [-0.95, -1.5], [0.95, -1.5]].forEach(function (p) {
        var w = new THREE.Mesh(wheelGeo, dark);
        w.rotation.z = Math.PI / 2;
        w.position.set(p[0], 0.5, p[1]);
        g.add(w);
      });
    }
    // Machine gun on the bed.
    var mount = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.9, 6), gunMetal);
    mount.position.set(0, 1.75, -0.9); g.add(mount);
    g.add(boxMesh(0.35, 0.28, 0.8, gunMetal, 0, 2.2, -0.7));
    var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 2.24, 0.4); g.add(barrel);
    g.add(boxMesh(0.25, 0.3, 0.35, mat(0x4a4f2e), 0.25, 2.05, -1.0));
    // Iranian flag with Arabic writing: hoist at the rear staff, cloth
    // streaming backward (-Z) with the truck's travel direction.
    var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.4, 6), mat(0x8a8f92));
    pole.position.set(-0.86, 2.4, -2.25); g.add(pole);
    var truckFlagGeo = new THREE.PlaneGeometry(1.9, 1.2);
    truckFlagGeo.translate(0.95, 0, 0);
    var flag = new THREE.Mesh(truckFlagGeo,
      new THREE.MeshLambertMaterial({ map: makeTruckFlagTexture(), side: THREE.DoubleSide }));
    flag.rotation.y = Math.PI / 2;
    flag.position.set(-0.86, 3.3, -2.25);
    g.add(flag);
    CC.World.ringTruck = g;
    CC.World.ringTruckFlag = flag;
    markIslandVehicleDynamic(g);
    scene.add(g);
    registerIslandVehicle(g, 1.0, 2.45);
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
      CC.World.ringTruckFlag.rotation.y = Math.PI / 2 + Math.sin(time * 3.8) * 0.14;
      CC.World.ringTruckFlag.rotation.z = Math.sin(time * 5.3) * 0.055;
    }
  }

  /* ---------- military parade around the ring road (clockwise) ---------- */
  var PARADE = { speed: 2.0, table: null, units: [], length: 0 };
  var paradeAssetsCache = null;

  function paradeAssets() {
    if (paradeAssetsCache) return paradeAssetsCache;
    paradeAssetsCache = {
      olive: mat(0x4c5a3b), oliveDark: mat(0x35402d),
      gun: mat(0x2a2e2c), tyre: mat(0x1a1a1a),
      glass: mat(0x7fa8b8, { roughness: 0.2, metalness: 0.6 }),
      missile: mat(0xd8d4c4, { roughness: 0.5, metalness: 0.3 }),
      wing: new THREE.MeshLambertMaterial({ color: 0x70797a, side: THREE.DoubleSide, flatShading: true })
    };
    return paradeAssetsCache;
  }

  // Island soldiers use downloaded rigs only (no procedural box fallback).
  // If a rig is unavailable the unit is skipped.
  function makeRiggedSoldier(rigKey, flag, weaponStyle, height, scale) {
    var rigApi = CC.SoldierRigs;
    if (!rigApi || !rigApi.available(rigKey)) return null;
    var A = paradeAssets();
    var g = new THREE.Group();
    var out = {
      group: g, rig: null, rigClip: '', rigPending: false, rigHeight: height || 1.75
    };
    out.onSoldierRigReady = function () {
      if (!flag) rigApi.addSlungRifle(out, weaponStyle || 'tactical', out.rigHeight);
    };
    out.onSoldierRigFailed = function () {
      if (g.parent) g.parent.remove(g);
    };
    rigApi.load(out, rigKey, {
      height: out.rigHeight, scale: 1, clip: 'Idle'
    });
    if (flag) {
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 3.2, 6), A.gun);
      pole.position.set(0.34, 1.8, 0.1);
      g.add(pole);
      var soldierFlagGeo = new THREE.PlaneGeometry(1.4, 0.88);
      soldierFlagGeo.translate(0.7, 0, 0);
      var flagMesh = new THREE.Mesh(soldierFlagGeo,
        new THREE.MeshLambertMaterial({ map: makeTruckFlagTexture(), side: THREE.DoubleSide }));
      flagMesh.position.set(0.34, 3.0, 0.1);
      flagMesh.rotation.y = Math.PI / 2;
      g.add(flagMesh);
      out.flagMesh = flagMesh;
    }
    return out;
  }

  function makeParadeSoldier(flag) {
    var rigApi = CC.SoldierRigs;
    var roboKey = rigApi && rigApi.keys ? rigApi.keys.robo : 'robo_soldier';
    return makeRiggedSoldier(roboKey, flag, 'tactical', 1.75, 1);
  }

  // Shared per-frame delta for the animated island soldier rigs; the parade,
  // missile-city and deep-port updates all run from updateAirstrip(time).
  var islandRigFrameTime = -1;
  var islandRigFrameDt = 0;
  function islandRigDt(time) {
    if (time !== islandRigFrameTime) {
      islandRigFrameDt = islandRigFrameTime < 0 ? 0.016
        : Math.max(0, Math.min(0.1, time - islandRigFrameTime));
      islandRigFrameTime = time;
    }
    return islandRigFrameDt;
  }
  function updateIslandSoldierRig(soldier, clip, dt) {
    if (!soldier || !soldier.rig || !CC.SoldierRigs) return false;
    return CC.SoldierRigs.update(soldier, dt, clip);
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
    g.name = 'PARADE_' + String(kind).toUpperCase() + '_TRUCK';
    var truckModel = attachIslandCarModel(g, 'psx_pickup',
      { width: 2.6, height: 2.35, length: 9.0 });
    var wheels = truckModel ? truckModel.wheels : [];
    if (!truckModel) {
      g.add(boxMesh(2.6, 0.5, 9.0, A.oliveDark, 0, 0.95, 0));
      g.add(boxMesh(2.5, 1.5, 2.4, A.olive, 0, 1.85, 3.2));
      g.add(boxMesh(2.2, 0.6, 0.1, A.glass, 0, 2.15, 4.42));
      g.add(boxMesh(2.6, 0.4, 0.5, A.oliveDark, 0, 0.8, 4.5));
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
    }
    // Launcher mounting deck and equipment remain independent of the GLB.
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
    markIslandVehicleDynamic(g);
    return { group: g, wheels: wheels, modelAdapter: truckModel || null };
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
      if (fs) {
        var fsWalker = registerIslandWalker(fs.group, 0.45);
        units.push({ kind: 'soldier', lane: (f - 1.5) * 1.6, offset: off, soldier: fs, walker: fsWalker });
        scene.add(fs.group);
      }
    }
    off += 2.4;
    // Marching formation: 4 columns x 5 rows.
    for (var row = 0; row < 5; row++) {
      for (var col = 0; col < 4; col++) {
        var m = makeParadeSoldier(false);
        if (m) {
          var mWalker = registerIslandWalker(m.group, 0.45);
          units.push({ kind: 'soldier', lane: (col - 1.5) * 1.5, offset: off, soldier: m, walker: mWalker });
          scene.add(m.group);
        }
      }
      off += 2.0;
    }
    off += 4;
    // Missile TEL trucks.
    for (var t1 = 0; t1 < 3; t1++) {
      var tel = makeParadeTruck('tel');
      registerIslandVehicle(tel.group, 1.35, 4.6);
      units.push({ kind: 'truck', lane: 0, offset: off, truck: tel });
      scene.add(tel.group);
      off += 13;
    }
    off += 2;
    // Shahed launcher trucks.
    for (var t2 = 0; t2 < 3; t2++) {
      var sh = makeParadeTruck('shahed');
      registerIslandVehicle(sh.group, 1.35, 4.6);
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
    var rigDt = islandRigDt(time);
    for (var i = 0; i < PARADE.units.length; i++) {
      var un = PARADE.units[i];
      var p = paradePoint(s - un.offset);
      var px = p.x + p.dz * un.lane, pz = p.z - p.dx * un.lane;
      var gy = onIsland(px, pz) ? baseIslandHeight(px, pz) : (CC.heightAt ? CC.heightAt(px, pz) : 0);
      var target = un.kind === 'soldier' ? un.soldier.group : un.truck.group;
      if (un.kind === 'soldier' && un.walker) {
        applyIslandWalkerPose(un.walker, px, pz, gy, time);
      } else {
        target.position.set(px, gy, pz);
      }
      target.rotation.y = Math.atan2(p.dx, p.dz);
      if (un.kind === 'soldier') {
        if (un.soldier.rig) updateIslandSoldierRig(un.soldier, 'Walk', rigDt);
        if (un.soldier.flagMesh) {
          un.soldier.flagMesh.rotation.y = Math.PI / 2 + Math.sin(time * 3.6 + i * 0.7) * 0.16;
          un.soldier.flagMesh.rotation.z = Math.sin(time * 2.5 + i * 0.5) * 0.045;
        }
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
    group.userData.batchableRoot = true;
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
          // Tunnel walls are solid registered colliders (gaps only at the
          // cardinal cut openings where cross tunnels connect).
          if (CC.World && CC.World.obstacles) {
            CC.World.obstacles.push({
              x: px + Math.cos(th) * side * 8, z: pz + Math.sin(th) * side * 8,
              r: segLen * 0.58, y: FY, type: 'tunnelwall'
            });
          }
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
        if (CC.World && CC.World.obstacles) {
          for (var wd = -ext + 4; wd < ext - 2; wd += 8) {
            CC.World.obstacles.push({
              x: axis === 'x' ? cx + wd : cx + side * w / 2,
              z: axis === 'x' ? cz + side * w / 2 : cz + wd,
              r: 4.4, y: FY, type: 'tunnelwall'
            });
          }
        }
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
      if (guard) {
        guard.group.position.set(-6.5, 0, 2.8);
        guard.group.rotation.y = Math.PI;
        g.add(guard.group);
        var portalX = p.x, portalZ = p.z, portalY = gy;
        var portalCos = Math.cos(g.rotation.y), portalSin = Math.sin(g.rotation.y);
        var portalXform = {
          toWorld: function (lx, lz) {
            return {
              x: portalX + lx * portalCos + lz * portalSin,
              z: portalZ - lx * portalSin + lz * portalCos,
              y: portalY
            };
          },
          toLocal: function (wx, wz) {
            var dx = wx - portalX, dz = wz - portalZ;
            return { x: dx * portalCos - dz * portalSin, z: dx * portalSin + dz * portalCos };
          }
        };
        var guardWalker = registerIslandWalker(guard.group, 0.45, {
          xform: portalXform, yOffset: portalY
        });
        MISSILE_SOLDIERS.push({
          soldier: guard, fixed: true, phase: 0,
          walker: guardWalker, localX: -6.5, localZ: 2.8
        });
      }
      group.add(g);
      // Portal pylons and booth are solid.
      if (CC.World && CC.World.obstacles) {
        g.updateMatrixWorld(true);
        [[-6.5, 0, 1.3], [6.5, 0, 1.3], [-9, 3, 2.2]].forEach(function (lp) {
          var v = new THREE.Vector3(lp[0], 0, lp[1]);
          g.localToWorld(v);
          CC.World.obstacles.push({ x: v.x, z: v.z, r: lp[2], type: 'landmark' });
        });
      }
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
      if (CC.World && CC.World.obstacles) {
        CC.World.obstacles.push({ x: dx, z: dz2, r: 2.6, y: FY, type: 'landmark' });
      }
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
      if (CC.World && CC.World.obstacles) {
        CC.World.obstacles.push({ x: mm.position.x, z: mm.position.z, r: 3.0, y: FY, type: 'landmark' });
      }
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
      if (!sol) continue;
      group.add(sol.group);
      MISSILE_SOLDIERS.push({
        soldier: sol, fixed: false, phase: si * Math.PI / 3,
        walker: registerIslandWalker(sol.group, 0.45)
      });
    }

    // West elevator shaft, surface launch pad and rail. The pad is kept just
    // west of the outer ring road so the road passes underneath the raised
    // drone airstrip/launch area instead of colliding with launch structures.
    var ex = cx - ringA - 16, ez = cz;
    var PAD_Y = GROUND_Y;
    var shaftH = PAD_Y - FY;
    [[-5.5, 0, 1, 12], [5.5, 0, 1, 12], [0, -5.5, 12, 1], [0, 5.5, 12, 1]].forEach(function (q) {
      var wall = new THREE.Mesh(new THREE.BoxGeometry(q[2], shaftH, q[3]), conc);
      wall.position.set(ex + q[0], FY + shaftH / 2, ez + q[1]);
      group.add(wall);
      if (CC.World && CC.World.obstacles) {
        CC.World.obstacles.push({ x: ex + q[0], z: ez + q[1], r: 3.0, y: FY, type: 'tunnelwall' });
      }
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

    // Surface launch pad above the shaft, clear of the ring road corridor.
    var pad = new THREE.Mesh(new THREE.BoxGeometry(14, 0.5, 16), conc);
    pad.position.set(ex, PAD_Y, ez);
    group.add(pad);
    [[0, -8, 14, 1], [-7, 0, 1, 16], [7, 0, 1, 16]].forEach(function (q) {
      var bw = new THREE.Mesh(new THREE.BoxGeometry(q[2], 3, q[3]), conc);
      bw.position.set(ex + q[0], PAD_Y + 1.75, ez + q[1]);
      group.add(bw);
    });
    var radar = makeSatelliteDish(3.2);
    radar.position.set(ex + 2, PAD_Y + 2.5, ez - 5.5);
    group.add(radar);
    var rail = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 14), mat(0x5a6065, { metalness: 0.6 }));
    rail.position.set(ex, PAD_Y + 3.6, ez + 3);
    rail.rotation.x = 0.6;
    group.add(rail);

    platform.userData.dynamic = true;
    liftDrone.traverse(function (o) { o.userData = o.userData || {}; o.userData.dynamic = true; });
    flame.userData.dynamic = true;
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
    var rigDt = islandRigDt(time);
    for (var i = 0; i < MISSILE_SOLDIERS.length; i++) {
      var rec = MISSILE_SOLDIERS[i];
      var sd = rec.soldier;
      if (!rec.fixed) {
        var ang = time * 0.035 + rec.phase;
        var px = ISLAND.x + Math.cos(ang) * (ringA - 4), pz = ISLAND.z + Math.sin(ang) * (ringB - 4);
        if (rec.walker) applyIslandWalkerPose(rec.walker, px, pz, MISSILE_FLOOR, time);
        else sd.group.position.set(px, MISSILE_FLOOR, pz);
        sd.group.rotation.y = Math.atan2(-Math.sin(ang) * ringA, Math.cos(ang) * ringB);
        if (sd.rig) updateIslandSoldierRig(sd, 'Walk', rigDt);
      } else {
        if (rec.walker) applyIslandWalkerPose(rec.walker, rec.localX, rec.localZ, 0, time);
        if (sd.rig) updateIslandSoldierRig(sd, 'Idle', rigDt);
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

  /* ---------- deep water port, power plant and launch complex ---------- */
  var DEEP_PORT = { x: 344, z: -1852, y: 2.6 };
  var deepPortAnim = null;
  var portAssetsCache = null;

  function portAssets() {
    if (portAssetsCache) return portAssetsCache;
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
    portAssetsCache = {
      gravel: px(128, 128, function (g) {
        g.fillStyle = '#7a7363'; g.fillRect(0, 0, 128, 128);
        for (var i = 0; i < 260; i++) {
          var v = 90 + (i * 37) % 60;
          g.fillStyle = 'rgb(' + v + ',' + (v - 6) + ',' + (v - 16) + ')';
          g.fillRect((i * 43) % 126, (i * 71) % 126, 2, 2);
        }
      }),
      fence: px(64, 64, function (g) {
        g.clearRect(0, 0, 64, 64);
        g.strokeStyle = '#8f9797'; g.lineWidth = 2;
        g.beginPath();
        for (var i = 0; i <= 64; i += 8) {
          g.moveTo(i, 0); g.lineTo(i, 64);
          g.moveTo(0, i); g.lineTo(64, i);
        }
        g.stroke();
      }),
      concrete: px(64, 64, function (g) {
        g.fillStyle = '#8a8d8a'; g.fillRect(0, 0, 64, 64);
        g.strokeStyle = '#74776f'; g.strokeRect(0, 0, 64, 64);
        g.fillStyle = '#9a9d98';
        for (var i = 0; i < 30; i++) g.fillRect((i * 29) % 62, (i * 17) % 62, 3, 3);
      }),
      // Brown weathered timber planks for the submarine/tanker dock.
      wood: px(64, 64, function (g) {
        g.fillStyle = '#7a5836'; g.fillRect(0, 0, 64, 64);
        for (var y = 0; y < 64; y += 8) {
          g.fillStyle = y % 16 === 0 ? '#6b4a2c' : '#886440';
          g.fillRect(0, y, 64, 7);
          g.fillStyle = 'rgba(42,28,16,0.55)'; g.fillRect(0, y, 64, 1);
          g.fillStyle = 'rgba(160,120,76,0.35)'; g.fillRect(0, y + 1, 64, 1);
          for (var k = 0; k < 4; k++) {
            g.fillStyle = 'rgba(48,32,18,0.32)';
            g.fillRect(((y * 13 + k * 19) % 56) + 2, y + 2 + ((k * 2) % 4), 5 + ((k * 3) % 7), 1);
          }
        }
      })
    };
    return portAssetsCache;
  }

  // Walk a rectangular loop: returns position and heading at arc length s.
  function portLoopPoint(rect, s) {
    var w = rect.x1 - rect.x0, d = rect.z1 - rect.z0;
    var per = 2 * (w + d);
    s = ((s % per) + per) % per;
    if (s < w) return { x: rect.x0 + s, z: rect.z0, dx: 1, dz: 0 };
    s -= w;
    if (s < d) return { x: rect.x1, z: rect.z0 + s, dx: 0, dz: 1 };
    s -= d;
    if (s < w) return { x: rect.x1 - s, z: rect.z1, dx: -1, dz: 0 };
    s -= w;
    return { x: rect.x0, z: rect.z1 - s, dx: 0, dz: -1 };
  }

  function buildDeepWaterPort(scene) {
    var A = portAssets();
    var g = new THREE.Group();
    g.name = 'DEEP_WATER_PORT';
    var px = DEEP_PORT.x, pz = DEEP_PORT.z, gy = DEEP_PORT.y;
    var conc = new THREE.MeshLambertMaterial({ map: A.concrete });
    var gravel = new THREE.MeshLambertMaterial({ map: A.gravel });
    var metal = mat(0x8b9295, { metalness: 0.5, roughness: 0.6 });
    var darkMetal = mat(0x4a5154);
    var containerColors = [0xb75043, 0x3f7f9c, 0xd0a94e, 0x6e8e63, 0x8a5a9c];
    var anim = { boats: [], jeeps: [], platoons: [], missile: null, runwayLights: [], flags: [] };
    // The whole facility lives under a pivot rotated 180 degrees about its
    // centre, so local <-> world coordinates mirror around (px, pz).
    var portXform = {
      toWorld: function (lx, lz) { return { x: 2 * px - lx, z: 2 * pz - lz }; },
      toLocal: function (wx, wz) { return { x: 2 * px - wx, z: 2 * pz - wz }; }
    };
    // Road, lights and pipelines stay in world space (they connect to the
    // eastern tunnel); everything else rotates with the facility.
    var roadG = new THREE.Group();
    roadG.name = 'DEEP_WATER_PORT_CONNECTIONS';

    // Gravel compound: the whole fenced yard is gravel, with a top surface
    // slightly above the terrain so no grass pokes through.
    g.add(boxMesh(140, 1, 140, gravel, px, gy - 0.5, pz));
    var yardTex = A.gravel.clone();
    yardTex.needsUpdate = true;
    yardTex.wrapS = yardTex.wrapT = THREE.RepeatWrapping;
    yardTex.repeat.set(18, 18);
    var yardTopMat = new THREE.MeshLambertMaterial({ map: yardTex });
    // Depth bias keeps the flat gravel deck above the underlying terrain at
    // grazing camera angles (no grass z-fighting through the yard).
    yardTopMat.polygonOffset = true;
    yardTopMat.polygonOffsetFactor = -4;
    yardTopMat.polygonOffsetUnits = -8;
    var yardTop = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), yardTopMat);
    yardTop.rotation.x = -Math.PI / 2;
    yardTop.position.set(px, gy + 0.10, pz);
    yardTop.receiveShadow = true;
    yardTop.renderOrder = 1;
    yardTop.name = 'OIL_TERMINAL_GRAVEL_YARD';
    roadG.add(yardTop);

    // Perimeter chainlink fence with a gate gap on the west side.
    var fenceMat = new THREE.MeshLambertMaterial({
      map: A.fence, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide,
      color: 0xcfd6d6
    });
    var half = 70;
    function fenceSide(x0, z0, x1, z1, gapCenter, gapHalf) {
      var len = Math.hypot(x1 - x0, z1 - z0);
      var n = Math.ceil(len / 10);
      for (var i = 0; i < n; i++) {
        var t0 = i / n, t1 = (i + 1) / n;
        var mx = x0 + (x1 - x0) * (t0 + t1) / 2, mz = z0 + (z1 - z0) * (t0 + t1) / 2;
        if (gapCenter != null && Math.abs(mx - gapCenter[0]) < gapHalf && Math.abs(mz - gapCenter[1]) < gapHalf) continue;
        var panel = new THREE.Mesh(new THREE.PlaneGeometry(len / n, 5), fenceMat);
        panel.position.set(mx, gy + 2.5, mz);
        panel.rotation.y = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2;
        g.add(panel);
        var post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 5.6, 5), darkMetal);
        post.position.set(x0 + (x1 - x0) * t0, gy + 2.8, z0 + (z1 - z0) * t0);
        g.add(post);
      }
    }
    fenceSide(px - half, pz - half, px + half, pz - half);
    // World-space gate at (274,-1868): because the facility group is rotated
    // 180 degrees, this is the local east side at z = pz + 15 (-1837).
    fenceSide(px + half, pz - half, px + half, pz + half, [px + half, pz + 15], 7);
    fenceSide(px + half, pz + half, px - half, pz + half);
    fenceSide(px - half, pz + half, px - half, pz - half);

    // Concrete quay along the west edge with bollards and bumpers.
    g.add(boxMesh(12, 3.5, 120, conc, px - half + 6, gy + 0.75, pz));
    for (var bz = -55; bz <= 55; bz += 11) {
      var bol = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.55, 1.3, 8), darkMetal);
      bol.position.set(px - half + 10, gy + 3.2, pz + bz);
      g.add(bol);
      var bump = boxMesh(1.2, 1.0, 2.6, mat(0x1d1f21), px - half - 0.2, gy + 1.2, pz + bz + 5);
      g.add(bump);
    }

    // Stacked shipping containers (corrugated sheet metal).
    var corrTex = CC.TextureGenerator ? CC.TextureGenerator.corrugated() : null;
    for (var row = 0; row < 6; row++) {
      for (var lev = 0; lev < 2; lev++) {
        g.add(boxMesh(6, 2.6, 7,
          new THREE.MeshStandardMaterial({
            color: containerColors[(row + lev) % containerColors.length],
            map: corrTex, roughness: 0.75, metalness: 0.25
          }),
          px - half + 16, gy + 1.3 + lev * 2.7, pz - 45 + row * 9));
      }
    }

    // Two skeletal gantry cranes over the berth.
    function gantry(x, z) {
      var c = new THREE.Group();
      [-1, 1].forEach(function (sx) {
        [-1, 1].forEach(function (sz) {
          c.add(boxMesh(1.1, 24, 1.1, metal, sx * 6, 12, sz * 10));
        });
      });
      c.add(boxMesh(14, 1.2, 1.2, metal, 0, 24.5, -10));
      c.add(boxMesh(14, 1.2, 1.2, metal, 0, 24.5, 10));
      c.add(boxMesh(1.2, 1.2, 22, metal, -6, 25, 0));
      c.add(boxMesh(1.2, 1.2, 22, metal, 6, 25, 0));
      c.add(boxMesh(2.2, 1.4, 34, metal, 0, 26, 10));
      c.add(boxMesh(1.4, 1.4, 2.6, darkMetal, 0, 24.3, -8));
      c.add(boxMesh(0.12, 8, 0.12, darkMetal, 0, 20, 20));
      var beacon = new THREE.Mesh(new THREE.SphereGeometry(0.3, 6, 5),
        new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
      beacon.position.set(0, 27, 27);
      c.add(beacon);
      c.position.set(x, gy, z);
      return c;
    }
    g.add(gantry(px - half + 10, pz - 28));
    g.add(gantry(px - half + 10, pz + 24));

    // Docked container ship and fuel tanker.
    function dockedShip(x, z, kind) {
      var s = new THREE.Group();
      var hullMat = mat(kind === 'tanker' ? 0x7a4a3a : 0x33424c);
      s.add(boxMesh(10, 6, 46, hullMat, 0, 2, 0));
      s.add(boxMesh(9, 0.4, 44, mat(0x6b6f6a), 0, 5.2, 0));
      if (kind === 'tanker') {
        for (var i = 0; i < 4; i++) {
          s.add(new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 0.6, 10), mat(0xb0a070)));
        }
        for (var j = 0; j < 4; j++) s.children[s.children.length - 4 + j].position.set(0, 5.6, -14 + j * 9);
        s.add(boxMesh(6, 5, 8, mat(0xe6e2d6), 0, 7.5, -17));
        s.add(boxMesh(0.5, 0.5, 36, mat(0x9aa0a3), -2, 5.8, 0));
      } else {
        for (var k2 = 0; k2 < 12; k2++) {
          s.add(boxMesh(7, 2.8, 8,
            new THREE.MeshLambertMaterial({ color: containerColors[k2 % containerColors.length] }),
            0, 6.6 + (k2 % 2) * 3, -14 + Math.floor(k2 / 2) * 5));
        }
        s.add(boxMesh(7, 6, 7, mat(0xe6e2d6), 0, 8, -19));
      }
      s.position.set(x, 0, z);
      return s;
    }
    g.add(dockedShip(px - half - 8, pz - 28, 'container'));
    // (The static tanker berth is replaced by the long fuel pier below,
    // served by moving tankers on the transit route.)

    // Multiple floating docks with an armed IRGC-style speedboat fleet in the
    // water off the oil terminal. Each boat carries missiles, a machine gun
    // and a flying Iranian flag.
    var iranFlagMat = new THREE.MeshBasicMaterial({
      map: makeTruckFlagTexture(), side: THREE.DoubleSide
    });
    var fleetHullMat = mat(0x4f5d47, { roughness: 0.85 });
    var fleetTrim = mat(0x283036, { metalness: 0.35, roughness: 0.6 });
    var fleetDeckMat = mat(0x6e7568, { roughness: 0.9 });
    var missileBodyMat = mat(0xbdc3bf, { metalness: 0.4, roughness: 0.5 });
    var missileNoseMat = mat(0xb13a2c, { roughness: 0.65 });
    var dockWoodMat = new THREE.MeshLambertMaterial({ map: A.wood });
    var dockPileMat = mat(0x60452b, { roughness: 0.92, metalness: 0.0 });
    var dockDeckMat = dockWoodMat;
    function makeFloatingDock(len, width) {
      var d = new THREE.Group();
      d.add(boxMesh(width, 0.55, len, darkMetal, 0, 0.45, 0));
      d.add(boxMesh(width - 0.5, 0.16, len - 0.4, dockDeckMat, 0, 0.80, 0));
      for (var bz2 = -len / 2 + 1.2; bz2 <= len / 2 - 1.2; bz2 += 2.6) {
        d.add(boxMesh(width + 0.45, 0.20, 0.32, darkMetal, 0, 0.93, bz2));
      }
      for (var bolZ = -len / 2 + 3; bolZ <= len / 2 - 3; bolZ += 8) {
        [-1, 1].forEach(function (sd) {
          var b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.62, 6), darkMetal);
          b2.position.set(sd * (width / 2 - 0.35), 1.26, bolZ);
          d.add(b2);
        });
      }
      // Fixed timber mooring piles at the corners so the dock is anchored to
      // the seabed instead of reading as a floating slab.
      [-len / 2 + 0.7, len / 2 - 0.7].forEach(function (pz3) {
        [-1, 1].forEach(function (sd) {
          var pile = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 5.8, 7), dockPileMat);
          pile.position.set(sd * (width / 2 + 0.1), -1.9, pz3);
          d.add(pile);
          var cap = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.30, 0.24, 7), dockPileMat);
          cap.position.set(sd * (width / 2 + 0.1), 1.12, pz3);
          d.add(cap);
        });
      });
      [-len / 2 + 1.5, len / 2 - 1.5].forEach(function (lz) {
        var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 3.0, 5), darkMetal);
        pole.position.set(0, 2.30, lz);
        d.add(pole);
        d.add(boxMesh(0.82, 0.22, 0.38,
          new THREE.MeshBasicMaterial({ color: 0xffdf8a }), 0, 3.82, lz));
      });
      return d;
    }
    function makeArmedSpeedboat() {
      var sb = new THREE.Group();
      sb.add(boxMesh(2.8, 1.0, 7.2, fleetHullMat, 0, 0.55, 0));
      var bow = new THREE.Mesh(new THREE.ConeGeometry(1.4, 2.7, 4), fleetHullMat);
      bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4;
      bow.position.set(0, 0.55, 4.9);
      sb.add(bow);
      sb.add(boxMesh(2.3, 0.14, 6.4, fleetDeckMat, 0, 1.08, 0.1));
      sb.add(boxMesh(1.65, 0.95, 2.0, fleetTrim, 0, 1.55, -0.75));
      sb.add(boxMesh(1.75, 0.38, 0.08, mat(0x91c8d8), 0, 1.78, 0.28));
      // Twin machine-gun mount on the bow.
      sb.add(boxMesh(0.85, 0.25, 0.62, darkMetal, 0, 1.62, 2.15));
      var mgPost = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.72, 6), darkMetal);
      mgPost.position.set(0, 1.38, 2.15);
      sb.add(mgPost);
      [-0.17, 0.17].forEach(function (dx3) {
        var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.9, 6), darkMetal);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(dx3, 1.76, 3.08);
        sb.add(barrel);
      });
      // Four anti-ship missiles in two aft launcher pods.
      [-1, 1].forEach(function (side3) {
        sb.add(boxMesh(0.86, 0.82, 1.85, fleetTrim, side3 * 0.95, 1.38, -1.78));
        [-0.20, 0.20].forEach(function (mx) {
          var tube = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 2.25, 6), missileBodyMat);
          tube.rotation.x = 1.12;
          tube.position.set(side3 * 0.95 + mx, 1.62, -1.35);
          sb.add(tube);
          var nose = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 5), missileNoseMat);
          nose.position.set(side3 * 0.95 + mx, 2.12, -0.31);
          sb.add(nose);
        });
      });
      // Flying Iranian flag on a stern staff, trailing aft (-Z).
      var staff = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 2.25, 5), darkMetal);
      staff.position.set(-0.98, 2.18, -2.72);
      sb.add(staff);
      var boatFlagGeo = new THREE.PlaneGeometry(1.42, 0.94);
      boatFlagGeo.translate(0.71, 0, 0);
      var flag = new THREE.Mesh(boatFlagGeo, iranFlagMat);
      flag.rotation.y = Math.PI / 2;
      flag.position.set(-0.98, 2.76, -2.72);
      sb.add(flag);
      anim.flags.push({ mesh: flag, phase: anim.flags.length * 1.7 });
      sb.traverse(function (o) {
        o.userData = o.userData || {};
        o.userData.dynamic = true;
      });
      return sb;
    }
    var dockDefs = [
      { x: 430, z: -1932, len: 48, boatX: 436,
        boatsZ: [-1950, -1939, -1928, -1917, -1906] },
      { x: 430, z: -1775, len: 34, boatX: 436,
        boatsZ: [-1787, -1777, -1767, -1757] },
      { x: 452, z: -1828, len: 40, boatX: 458,
        boatsZ: [-1845, -1834, -1823, -1812, -1801] }
    ];
    dockDefs.forEach(function (dd, di) {
      var dock = makeFloatingDock(dd.len, 5.0);
      dock.position.set(dd.x, 0.12, dd.z);
      dock.name = 'IRANIAN_DOCK_' + (di + 1);
      roadG.add(dock);
      dd.boatsZ.forEach(function (bz3, bi) {
        var sb = makeArmedSpeedboat();
        sb.position.set(dd.boatX, 0.22, bz3);
        sb.rotation.y = 0;
        sb.name = 'IRANIAN_SPEEDBOAT_' + (di + 1) + '_' + (bi + 1);
        roadG.add(sb);
        anim.boats.push({ group: sb, phase: di * 1.9 + bi * 1.1, y: 0.22 });
      });
    });

    // Four fuel tanks with containment berms and hazard rings.
    for (var ti = 0; ti < 4; ti++) {
      var tx = px - 4 + (ti % 2) * 26, tz = pz - 48 + Math.floor(ti / 2) * 30;
      var tank = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 11, 16), mat(0xd8d8d4));
      tank.position.set(tx, gy + 5.5, tz);
      g.add(tank);
      var dome = new THREE.Mesh(new THREE.SphereGeometry(8, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xc8c8c2));
      dome.position.set(tx, gy + 11, tz);
      g.add(dome);
      var berm = new THREE.Mesh(new THREE.BoxGeometry(20, 2, 20), conc);
      berm.position.set(tx, gy + 1, tz);
      g.add(berm);
      var stripe = new THREE.Mesh(new THREE.CylinderGeometry(8.05, 8.05, 1.2, 16), mat(0xd8b23a));
      stripe.position.set(tx, gy + 8.5, tz);
      g.add(stripe);
      g.add(boxMesh(1, 11, 1, darkMetal, tx + 8.5, gy + 5.5, tz));
    }

    // Elevated pipelines from the tanks toward the island, on trestle supports.
    // They run straight into the eastern tunnel portal.
    var pipeZ = ISLAND.z + 6;
    var pipeX0 = ISLAND.x + ISLAND.rx + 4, pipeX1 = 392;
    for (var pp = 0; pp < 3; pp++) {
      var pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, pipeX1 - pipeX0, 8),
        mat(0x9aa0a3, { metalness: 0.5 }));
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set((pipeX0 + pipeX1) / 2, gy + 5.6 + pp * 1.1, pipeZ);
      roadG.add(pipe);
    }
    for (var sx = pipeX0 + 8; sx < pipeX1; sx += 16) {
      roadG.add(boxMesh(0.8, 5.6, 0.8, darkMetal, sx, gy + 2.8, pipeZ));
      roadG.add(boxMesh(0.6, 0.4, 2.4, darkMetal, sx, gy + 5.7, pipeZ));
    }

    // Power plant: turbine hall, stacks, cooling fans, transformers.
    var ppX = px + 45, ppZ = pz + 42;
    g.add(boxMesh(30, 10, 22, mat(0x8a8f8c), ppX, gy + 5, ppZ));
    g.add(boxMesh(31, 0.5, 23, mat(0x6b7073), ppX, gy + 10.3, ppZ));
    [-8, 8].forEach(function (ox) {
      var stack = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 16, 10), mat(0xb9bfc1));
      stack.position.set(ppX + ox, gy + 18, ppZ - 6);
      g.add(stack);
      var fan = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 0.6, 12), darkMetal);
      fan.rotation.x = Math.PI / 2;
      fan.position.set(ppX + ox, gy + 6, ppZ + 11.3);
      g.add(fan);
    });
    for (var tf = 0; tf < 3; tf++) {
      g.add(boxMesh(4, 3, 4, mat(0x5a6064), ppX - 16 + tf * 7, gy + 1.5, ppZ + 18));
    }

    // Elevated electrical conduits alongside the pipelines.
    for (var cc2 = 0; cc2 < 2; cc2++) {
      roadG.add(boxMesh(pipeX1 - pipeX0, 0.35, 1.4, darkMetal,
        (pipeX0 + pipeX1) / 2, gy + 7.2 + cc2 * 1.0, pipeZ + 6));
    }
    for (var sx2 = pipeX0 + 12; sx2 < pipeX1; sx2 += 24) {
      roadG.add(boxMesh(0.6, 7.2, 0.6, darkMetal, sx2, gy + 3.6, pipeZ + 6));
    }

    // Oil-terminal vehicle gate at world (274,-1868) on the west fence. The
    // high-clearance gantry carries the second supplied Shadow Fleet Energy
    // sign face well above large vehicles and lights it with floodlights.
    (function buildOilTerminalGate() {
      var gateG = new THREE.Group();
      gateG.name = 'OIL_TERMINAL_GATE';
      gateG.userData.batchableRoot = true;
      var gx = 274, gz = -1868, base = gy;
      var gateSteel = mat(0x555d61, { metalness: 0.55, roughness: 0.5 });
      var gateDark = mat(0x242a2d, { metalness: 0.45, roughness: 0.6 });
      var gateYellow = mat(0xd8b23a, { metalness: 0.25, roughness: 0.6 });
      var postH = 13.4;
      [-4.3, 4.3].forEach(function (dz3) {
        var pz3 = gz + dz3;
        gateG.add(boxMesh(1.05, 0.48, 1.05, conc, gx, base + 0.24, pz3));
        gateG.add(boxMesh(0.64, postH, 0.64, gateSteel, gx, base + postH / 2, pz3));
        gateG.add(boxMesh(0.84, 0.28, 0.84, gateYellow, gx, base + 1.0, pz3));
        gateG.add(boxMesh(0.80, 0.28, 0.80, gateYellow, gx, base + 7.4, pz3));
        gateG.add(boxMesh(0.76, 0.30, 0.76, gateYellow, gx, base + postH - 0.65, pz3));
        // Open gate leaf swung inward along the fence line.
        gateG.add(boxMesh(3.6, 2.15, 0.14, gateDark, gx + 1.95, base + 1.35, pz3));
        gateG.add(boxMesh(3.7, 0.16, 0.20, gateYellow, gx + 1.95, base + 2.45, pz3));
      });

      // High-mounted sign frame: bottom edge sits 7.5 m above the yard base
      // (over 7 m clear above the road) so large tall vehicles can pass under.
      var signW = 7.9;
      var signH = signW * (832 / 1248); // second supplied JPG aspect (1.5)
      var signClearance = 7.5;
      var signBottomY = base + signClearance;
      var signCenterY = signBottomY + signH * 0.5;
      var signTopY = signBottomY + signH;
      // Structural truss spanning the two tall posts.
      gateG.add(boxMesh(0.46, 0.46, 9.3, gateSteel, gx + 0.16, signBottomY - 0.08, gz));
      gateG.add(boxMesh(0.46, 0.46, 9.3, gateSteel, gx + 0.16, signTopY + 0.18, gz));
      [-signW / 2 - 0.15, signW / 2 + 0.15].forEach(function (dz4) {
        gateG.add(boxMesh(0.38, signH + 0.55, 0.38, gateSteel,
          gx + 0.16, signCenterY, gz + dz4));
      });
      // Dark backing box behind the sign face.
      gateG.add(boxMesh(0.18, signH * 0.98, signW * 0.985, gateDark,
        gx - 0.02, signCenterY, gz));
      var signMat = CC.makeShadowFleetSignMaterial
        ? CC.makeShadowFleetSignMaterial('terminal') : null;
      var gs = null;
      if (signMat) {
        gs = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), signMat);
        gs.name = 'SHADOW_FLEET_OIL_TERMINAL_SIGN';
        gs.position.set(gx - 0.25, signCenterY, gz);
        gs.rotation.y = -Math.PI / 2;
        gateG.add(gs);
      }

      // Floodlight bar above the sign: four visible lamp heads + two warm
      // spotlights washing the face and a soft glow light around the gate.
      var lampBarY = signTopY + 0.72;
      gateG.add(boxMesh(0.30, 0.24, signW + 1.4, gateSteel, gx - 0.62, lampBarY, gz));
      var lampLensMat = new THREE.MeshBasicMaterial({ color: 0xfff8e4 });
      [-3.0, -1.0, 1.0, 3.0].forEach(function (dz5) {
        gateG.add(boxMesh(0.74, 0.09, 0.09, gateSteel,
          gx - 0.86, lampBarY - 0.02, gz + dz5));
        var housing = boxMesh(0.46, 0.28, 0.68, gateDark,
          gx - 1.18, lampBarY - 0.22, gz + dz5);
        housing.rotation.z = 0.48;
        gateG.add(housing);
        var lens = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), lampLensMat);
        lens.scale.set(1.0, 0.7, 1.35);
        lens.position.set(gx - 1.36, lampBarY - 0.36, gz + dz5);
        gateG.add(lens);
      });
      var signLights = [];
      if (THREE.SpotLight) {
        [-2.5, 2.5].forEach(function (dz6) {
          var sp = new THREE.SpotLight(0xfff1cf, 5.5, 38, Math.PI / 3.1, 0.55, 1.0);
          sp.position.set(gx - 1.45, lampBarY - 0.2, gz + dz6);
          sp.target.position.set(gx - 0.25, signCenterY, gz + dz6 * 0.35);
          gateG.add(sp);
          gateG.add(sp.target);
          signLights.push(sp);
        });
        var wash = new THREE.PointLight(0xfff1cf, 2.2, 30, 2.0);
        wash.position.set(gx - 1.7, signCenterY, gz);
        gateG.add(wash);
        signLights.push(wash);
      }
      roadG.add(gateG);
      CC.World.oilTerminalGate = {
        x: gx, z: gz, group: gateG, sign: gs,
        signBottomY: signBottomY, signTopY: signTopY,
        clearance: signClearance, lights: signLights
      };
    })();

    // Long tanker pier (world space, extends east from the quay into open
    // water): deck on pilings, bollards, lamps and fuel loading arms on
    // the south face where tankers berth to offload fuel.
    (function buildTankerPier() {
      var deckX0 = 408, deckX1 = 578, deckZ = -1876, deckTop = gy + 1.4;
      var deckTex = A.wood.clone();
      deckTex.needsUpdate = true;
      deckTex.wrapS = deckTex.wrapT = THREE.RepeatWrapping;
      deckTex.repeat.set(28, 3);
      var deckMaterial = new THREE.MeshLambertMaterial({ map: deckTex });
      var deck = new THREE.Mesh(new THREE.BoxGeometry(deckX1 - deckX0, 1.3, 14), deckMaterial);
      deck.name = 'TANKER_PIER_WOOD_DECK';
      deck.position.set((deckX0 + deckX1) / 2, deckTop - 0.65, deckZ);
      deck.castShadow = true; deck.receiveShadow = true;
      roadG.add(deck);
      var pileMat = mat(0x4a3f34, { roughness: 0.9 });
      var timberMat = mat(0x6a4b2e, { roughness: 0.9, metalness: 0.0 });
      for (var px2 = deckX0 + 6; px2 <= deckX1 - 4; px2 += 15) {
        [-6, 6].forEach(function (oz) {
          var pile = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.9, 8, 8), timberMat);
          pile.position.set(px2, deckTop - 4.2, deckZ + oz);
          roadG.add(pile);
        });
        // South fender piles where tankers tie up.
        var fender = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.4, 1.4), pileMat);
        fender.position.set(px2, deckTop - 1.6, deckZ - 7.6);
        roadG.add(fender);
      }
      // Rows of timber piling bents rising above the deck along both long
      // edges, braced beneath: reads unmistakably as a fixed wooden pier.
      for (var bx3 = deckX0 + 4; bx3 <= deckX1 - 4; bx3 += 12) {
        [-1, 1].forEach(function (side) {
          var pz4 = deckZ + side * 7.15;
          var piling = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.46, 9.6, 7), timberMat);
          piling.position.set(bx3, deckTop - 3.4, pz4);
          piling.castShadow = true;
          roadG.add(piling);
          var cap = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.24, 0.82), pileMat);
          cap.position.set(bx3, deckTop + 1.48, pz4);
          roadG.add(cap);
          var brace = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 14.3), timberMat);
          brace.position.set(bx3, deckTop - 1.5, deckZ);
          roadG.add(brace);
        });
      }
      for (var bx2 = deckX0 + 10; bx2 <= deckX1 - 6; bx2 += 22) {
        var bol2 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.58, 1.4, 8), darkMetal);
        bol2.position.set(bx2, deckTop + 0.7, deckZ + 5.5);
        roadG.add(bol2);
      }
      // Lamps along the north edge.
      for (var lx2 = deckX0 + 14; lx2 <= deckX1 - 10; lx2 += 44) {
        var lp2 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 6, 6), darkMetal);
        lp2.position.set(lx2, deckTop + 3, deckZ + 6);
        roadG.add(lp2);
        var lh = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.4, 0.5),
          new THREE.MeshBasicMaterial({ color: 0xffd98a }));
        lh.position.set(lx2, deckTop + 6.1, deckZ + 5.2);
        roadG.add(lh);
      }
      // Fuel loading arms reaching south over the tanker berth.
      [448, 498, 548].forEach(function (ax) {
        var riser = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 6, 8), mat(0xb0503a, { metalness: 0.4 }));
        riser.position.set(ax, deckTop + 3, deckZ - 6.2);
        riser.castShadow = true;
        roadG.add(riser);
        var boom = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 10), mat(0xb0503a, { metalness: 0.4 }));
        boom.position.set(ax, deckTop + 5.2, deckZ - 10.5);
        boom.rotation.x = 0.42;
        roadG.add(boom);
        var hose = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 3.2, 6), darkMetal);
        hose.position.set(ax, deckTop + 3.4, deckZ - 14.2);
        roadG.add(hose);
      });
      // Breast dolphin clusters at the pier head.
      [-12, 0, 12].forEach(function (oz) {
        var dol = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 9, 8), pileMat);
        dol.position.set(deckX1 + 2, deckTop - 3.4, deckZ + oz);
        roadG.add(dol);
      });
      if (CC.World) {
        CC.World.obstacles = CC.World.obstacles || [];
        for (var ox2 = deckX0 + 8; ox2 <= deckX1; ox2 += 17) {
          CC.World.obstacles.push({ x: ox2, z: deckZ, r: 8, y: 0, type: 'tanker pier' });
        }
        CC.World.noBoatZones = CC.World.noBoatZones || [];
        CC.World.noBoatZones.push({ x: (deckX0 + deckX1) / 2, z: deckZ - 6, hw: 95, hz: 20, label: 'TANKER PIER' });
      }
      CC.World.tankerPier = { x0: deckX0, x1: deckX1, z: deckZ, berth: { x: 490, z: -1890 } };
    })();

    // The old terminal runway/deck inside the oil-terminal yard has been
    // removed so the whole fenced compound reads as gravel. Keep the smuggler
    // landing-pad anchor data (invisible) so the Apache transport run keeps
    // working against the gravel surface height.
    CC.World.islandStrip = {
      x: 335, z: -1870, y: gy + 0.10, x0: 278, x1: 392, w: 18
    };

    // Amber floodlight towers.
    [[px - 40, pz - 50], [px + 30, pz - 30], [px + 30, pz + 30], [px - 30, pz + 50]].forEach(function (q) {
      var tw = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, 22, 6), darkMetal);
      tw.position.set(q[0], gy + 11, q[1]);
      g.add(tw);
      var bank = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.2, 0.4),
        new THREE.MeshBasicMaterial({ color: 0xffd98a }));
      bank.position.set(q[0], gy + 22.2, q[1]);
      g.add(bank);
    });

    // Launch complex: pad, bunker, radar, TEL and missile.
    var lcX = px - 30, lcZ = pz - 15;
    g.add(boxMesh(22, 0.6, 22, conc, lcX, gy + 0.3, lcZ));
    g.add(boxMesh(10, 4, 8, conc, lcX + 12, gy + 2, lcZ + 10));
    var lcRadar = makeSatelliteDish(3.0);
    lcRadar.position.set(lcX - 12, gy + 4, lcZ + 12);
    g.add(lcRadar);
    var tel = new THREE.Group();
    tel.name = 'OIL_TERMINAL_LAUNCH_TEL';
    tel.rotation.y = Math.PI / 2;
    var launchTruckModel = attachIslandCarModel(tel, 'psx_pickup',
      { width: 3.6, height: 3.6, length: 12 });
    if (!launchTruckModel) {
      tel.add(boxMesh(3.6, 1.2, 12, mat(0x4a4f45), 0, 1.0, 0));
      tel.add(boxMesh(3.2, 2.4, 3.6, mat(0x5d6350), 0, 2.6, 4.4));
    }
    var rail = new THREE.Group();
    rail.position.set(0, 1.8, -2);
    rail.add(boxMesh(2.0, 0.4, 12, mat(0x6b6f5a), 0, 0, 0));
    var missile = new THREE.Group();
    var body = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 8, 10), mat(0xd8d4c4, { metalness: 0.4 }));
    body.rotation.x = Math.PI / 2;
    missile.add(body);
    var nose = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.2, 10), mat(0xc8c0b0));
    nose.rotation.x = Math.PI / 2;
    nose.position.z = 5.1;
    missile.add(nose);
    var flame = new THREE.Mesh(new THREE.ConeGeometry(0.9, 4, 8),
      new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.9 }));
    flame.rotation.x = Math.PI / 2;
    flame.position.set(0, 0, -6);
    flame.visible = false;
    missile.add(flame);
    missile.position.y = 0.9;
    rail.add(missile);
    tel.add(rail);
    tel.position.set(lcX, gy + 0.6, lcZ);
    markIslandVehicleDynamic(tel);
    g.add(tel);
    var strobeMat = new THREE.MeshBasicMaterial({ color: 0x551111 });
    [-6, 6].forEach(function (ox) {
      var strobe = new THREE.Mesh(new THREE.SphereGeometry(0.35, 6, 5), strobeMat);
      strobe.position.set(lcX + ox, gy + 4, lcZ - 8);
      g.add(strobe);
    });
    anim.missile = { rail: rail, missile: missile, flame: flame, strobeMat: strobeMat };

    // Willys jeeps patrolling the compound.
    for (var ji = 0; ji < 3; ji++) {
      var jeep = buildWillysJeep(1);
      if (!jeep) break;
      g.add(jeep);
      anim.jeeps.push({
        group: jeep, offset: ji * 130,
        rec: registerIslandVehicle(jeep, 0.95, 1.95)
      });
    }

    // Marching soldier squads (rigged robo-soldiers only; skip if unavailable).
    for (var pi = 0; pi < 2; pi++) {
      var squad = [];
      for (var r2 = 0; r2 < 3; r2++) {
        for (var c2 = 0; c2 < 3; c2++) {
          var sol = makeParadeSoldier(false);
          if (!sol) continue;
          g.add(sol.group);
          squad.push({
            soldier: sol, trail: r2 * 2.2, lane: (c2 - 1) * 1.5,
            walker: registerIslandWalker(sol.group, 0.45, { xform: portXform })
          });
        }
      }
      if (squad.length) anim.platoons.push({ members: squad, offset: pi * 200 });
    }



    // Whole facility rotated 180 degrees about its centre; the road and
    // pipeline connections stay in world space.
    scene.add(roadG);
    var pivot = new THREE.Group();
    pivot.position.set(px, 0, pz);
    pivot.rotation.y = Math.PI;
    g.position.set(-px, 0, -pz);
    pivot.add(g);
    scene.add(pivot);
    CC.World.deepPort = pivot;
    deepPortAnim = anim;
  }

  function updateDeepWaterPort(time) {
    var anim = deepPortAnim;
    if (!anim) return;
    var px = DEEP_PORT.x, pz = DEEP_PORT.z, gy = DEEP_PORT.y;
    // Bobbing speedboats and fluttering Iranian flags.
    for (var i = 0; i < anim.boats.length; i++) {
      var bt = anim.boats[i];
      bt.group.position.y = bt.y + Math.sin(time * 1.6 + bt.phase) * 0.18;
      bt.group.rotation.x = Math.sin(time * 1.3 + bt.phase) * 0.04;
      bt.group.rotation.z = Math.cos(time * 1.1 + bt.phase) * 0.05;
    }
    if (anim.flags) {
      for (var fi = 0; fi < anim.flags.length; fi++) {
        var fl = anim.flags[fi];
        fl.mesh.rotation.y = Math.PI / 2 + Math.sin(time * 4.2 + fl.phase) * 0.16;
        fl.mesh.rotation.z = Math.sin(time * 2.6 + fl.phase * 0.7) * 0.055;
      }
    }
    var loop = { x0: px - 62, x1: px + 62, z0: pz - 62, z1: pz + 62 };
    // Airstrip blue-light chase along both edges.
    if (anim.runwayLights && anim.runwayLights.length) {
      var nL = 0;
      for (var li2 = 0; li2 < anim.runwayLights.length; li2++) {
        if (anim.runwayLights[li2].i > nL) nL = anim.runwayLights[li2].i;
      }
      nL += 1;
      var head = ((time % 2.2) / 2.2) * nL;
      for (var li3 = 0; li3 < anim.runwayLights.length; li3++) {
        var bl3 = anim.runwayLights[li3];
        var dd = (head - bl3.i + nL) % nL;
        var bb = dd < 0.7 ? 1 : Math.max(0, 1 - (dd - 0.7) / 2.2);
        bl3.mat.color.copy(bl3.dim).lerp(bl3.lit, bb);
      }
    }
    // Willys jeep patrols.
    for (var j = 0; j < anim.jeeps.length; j++) {
      var jp = anim.jeeps[j];
      var lp = portLoopPoint(loop, time * 8 + jp.offset);
      jp.group.position.set(lp.x, gy + 0.10, lp.z);
      jp.group.rotation.y = Math.atan2(lp.dx, lp.dz);
      if (jp.rec) {
        jp.rec.x = 2 * px - lp.x;
        jp.rec.z = 2 * pz - lp.z;
        jp.rec.y = gy + 0.10;
        jp.rec.heading = jp.group.rotation.y + Math.PI;
      }
    }
    // Marching squads.
    var rigDt = islandRigDt(time);
    for (var p = 0; p < anim.platoons.length; p++) {
      var pl = anim.platoons[p];
      var base = time * 2.2 + pl.offset;
      for (var m = 0; m < pl.members.length; m++) {
        var mm = pl.members[m];
        var lp2 = portLoopPoint(loop, base - mm.trail);
        var nx2 = -lp2.dz, nz2 = lp2.dx;
        var lx2 = lp2.x + nx2 * mm.lane, lz2 = lp2.z + nz2 * mm.lane;
        if (mm.walker) applyIslandWalkerPose(mm.walker, lx2, lz2, gy, time);
        else mm.soldier.group.position.set(lx2, gy, lz2);
        mm.soldier.group.rotation.y = Math.atan2(lp2.dx, lp2.dz) + Math.PI;
        if (mm.soldier.rig) updateIslandSoldierRig(mm.soldier, 'Walk', rigDt);
      }
    }
    // Five-minute launch cycle.
    var ms = anim.missile;
    if (ms) {
      var t = time % 300;
      if (t < 288) {
        ms.missile.visible = true;
        ms.missile.position.set(0, 0.9, 0);
        ms.rail.rotation.x = 0;
        ms.flame.visible = false;
        ms.strobeMat.color.setHex(0x551111);
      } else if (t < 294) {
        ms.rail.rotation.x = -((t - 288) / 6) * 0.5;
        ms.strobeMat.color.setHex(Math.sin(time * 12) > 0 ? 0xff2222 : 0x551111);
      } else if (t < 298) {
        var f2 = (t - 294) / 4;
        ms.missile.visible = true;
        ms.missile.position.set(0, 0.9 + f2 * 70, -f2 * 50);
        ms.flame.visible = true;
        ms.strobeMat.color.setHex(0xff2222);
      } else {
        ms.missile.visible = false;
        ms.flame.visible = false;
        ms.rail.rotation.x = 0;
        ms.strobeMat.color.setHex(0x551111);
      }
    }
  }

  /* ---------- supplied offshore oil rigs ---------- */
  function buildOilRigs(scene) {
    var loader = CC.AssetLoader;
    var key = 'small_oil_rig';
    if (!loader || !loader.models || !loader.models[key] || !loader.buildModel) return null;
    var record = loader.models[key];
    var b = record.bounds;
    if (!b) return null;
    var group = new THREE.Group();
    group.name = 'OFFSHORE_OIL_RIGS';
    var rawWidth = Math.max(1, b.max[0] - b.min[0]);
    var scale = 48 / rawWidth;
    var centerX = (b.min[0] + b.max[0]) * 0.5;
    var centerZ = (b.min[2] + b.max[2]) * 0.5;
    var placed = [];
    OIL_RIG_SPOTS.forEach(function (spot, index) {
      var model = loader.buildModel(key, { scale: scale });
      if (!model) return;
      // AssetLoader already puts the deepest support at local Y=0. Center the
      // authored XZ origin too, then submerge those supports 6 m into the sea.
      model.position.x -= centerX * scale;
      model.position.z -= centerZ * scale;
      var rig = new THREE.Group();
      rig.name = 'OFFSHORE_OIL_RIG_' + (index + 1);
      rig.position.set(spot.x, -6, spot.z);
      rig.rotation.y = spot.heading;
      rig.add(model);
      group.add(rig);
      placed.push({ group: rig, x: spot.x, z: spot.z, radius: 24 });
      if (CC.World && CC.World.obstacles) {
        CC.World.obstacles.push({ x: spot.x, z: spot.z, r: 20, y: -6, type: 'oil rig' });
      }
    });
    scene.add(group);
    if (CC.World) CC.World.oilRigs = placed;
    return placed;
  }

  /* ---------- outer shoreline: grass shelf and oil-terminal bulkhead ---------- */
  var shoreGrassTexCache = null;
  function shoreGrassTexture() {
    if (shoreGrassTexCache) return shoreGrassTexCache;
    var c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    var g = c.getContext('2d');
    g.fillStyle = '#668d47'; g.fillRect(0, 0, 128, 128);
    for (var i = 0; i < 1100; i++) {
      var v = (i * 37 + 17) % 42;
      g.fillStyle = i % 3 === 0
        ? 'rgba(176,199,102,0.30)'
        : 'rgba(' + (52 + v) + ',' + (91 + v) + ',' + (38 + Math.floor(v * 0.45)) + ',0.32)';
      var x = (i * 43) % 128, y = (i * 71) % 128;
      g.fillRect(x, y, 1 + (i % 2), 1 + ((i >> 1) % 3));
    }
    g.strokeStyle = 'rgba(42,76,31,0.24)'; g.lineWidth = 1;
    for (var y2 = 5; y2 < 128; y2 += 8) {
      for (var x2 = 3; x2 < 128; x2 += 11) {
        g.beginPath();
        g.moveTo(x2, y2 + 3);
        g.lineTo(x2 + ((x2 + y2) % 3 - 1), y2);
        g.stroke();
      }
    }
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
    shoreGrassTexCache = t;
    return t;
  }

  function buildIslandBeach(scene) {
    var R = OUTER_SHELF.radius;
    var start = BULKHEAD_ARC.halfAngle;
    var span = Math.PI * 2 - BULKHEAD_ARC.halfAngle * 2;
    var A = 144, J = 10;
    var verts = [], uvs = [], colors = [], indices = [];
    for (var i = 0; i <= A; i++) {
      var th = start + span * i / A;
      var width = beachWidthAt(th);
      var inner = R - width;
      for (var j = 0; j <= J; j++) {
        var r, y;
        if (j < J) {
          r = inner + (R - inner) * (j / J);
          var info = { r: r, theta: th, width: width, inner: inner,
            t: (r - inner) / width };
          y = beachSurfaceY(info, 2.6);
        } else {
          r = R + 2.6;
          y = -0.42;
        }
        verts.push(OUTER_SHELF.x + Math.cos(th) * r, y,
          OUTER_SHELF.z + Math.sin(th) * r);
        uvs.push(i / A * 48, j / J * 3.2);
        var wet = j === J ? 0.68 : (j / J > 0.80 ? 0.80 : 1.0);
        colors.push(wet, wet * 0.97, wet * 0.91);
      }
    }
    for (var i2 = 0; i2 < A; i2++) {
      for (var j2 = 0; j2 < J; j2++) {
        var a = i2 * (J + 1) + j2;
        var b = a + 1;
        var c2 = a + (J + 1);
        var d2 = c2 + 1;
        indices.push(a, c2, b, b, c2, d2);
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    var matBeach = new THREE.MeshStandardMaterial({
      map: shoreGrassTexture(), roughness: 1, metalness: 0,
      vertexColors: true, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    var mesh = new THREE.Mesh(geo, matBeach);
    mesh.name = 'NEON_CITY_GRASS_SHORE';
    // Cover the baked map's former sand texels as well as the old procedural
    // beach; a small lift prevents the two surfaces z-fighting at grazing angles.
    mesh.position.y = 0.09;
    mesh.receiveShadow = true;
    scene.add(mesh);
    if (CC.World) CC.World.islandBeach = mesh;
    return mesh;
  }

  function buildIslandBulkhead(scene) {
    var A = portAssets();
    var conc = new THREE.MeshLambertMaterial({ map: A.concrete });
    var capMat = new THREE.MeshLambertMaterial({ map: A.concrete, color: 0xd2d4d0 });
    var g = new THREE.Group();
    g.name = 'OIL_TERMINAL_BULKHEAD';
    g.userData.batchableRoot = true;
    var R = OUTER_SHELF.radius;
    var topY = BULKHEAD_ARC.topY, bottomY = BULKHEAD_ARC.bottomY;
    var wallH = topY - bottomY;
    function addSeg(x1, z1, x2, z2) {
      var dx = x2 - x1, dz = z2 - z1;
      var len = Math.hypot(dx, dz);
      if (len < 0.02) return;
      var ang = -Math.atan2(dz, dx);
      var wall = new THREE.Mesh(new THREE.BoxGeometry(len + 0.28, wallH, 2.3), conc);
      wall.position.set((x1 + x2) / 2, (topY + bottomY) / 2, (z1 + z2) / 2);
      wall.rotation.y = ang;
      wall.receiveShadow = true;
      g.add(wall);
      var cap = new THREE.Mesh(new THREE.BoxGeometry(len + 0.36, 0.28, 2.85), capMat);
      cap.position.set((x1 + x2) / 2, topY + 0.14, (z1 + z2) / 2);
      cap.rotation.y = ang;
      g.add(cap);
    }
    function addArc(a0, a1, steps) {
      var prev = null;
      for (var i = 0; i <= steps; i++) {
        var th = a0 + (a1 - a0) * i / steps;
        var p = { x: OUTER_SHELF.x + Math.cos(th) * R,
          z: OUTER_SHELF.z + Math.sin(th) * R };
        if (prev) addSeg(prev.x, prev.z, p.x, p.z);
        prev = p;
      }
    }
    var dzN = BULKHEAD_ARC.northEdgeZ - OUTER_SHELF.z;
    var dzS = BULKHEAD_ARC.southEdgeZ - OUTER_SHELF.z;
    var xN = OUTER_SHELF.x + Math.sqrt(Math.max(0, R * R - dzN * dzN));
    var xS = OUTER_SHELF.x + Math.sqrt(Math.max(0, R * R - dzS * dzS));
    var thetaN = Math.atan2(dzN, xN - OUTER_SHELF.x);
    var thetaS = Math.atan2(dzS, xS - OUTER_SHELF.x);
    addArc(-BULKHEAD_ARC.halfAngle, thetaN, 28);
    addArc(thetaS, BULKHEAD_ARC.halfAngle, 28);
    // Oil-terminal reclamation / quay perimeter.
    addSeg(xN, BULKHEAD_ARC.northEdgeZ, BULKHEAD_ARC.x1, BULKHEAD_ARC.northEdgeZ);
    addSeg(BULKHEAD_ARC.x1, BULKHEAD_ARC.northEdgeZ,
      BULKHEAD_ARC.x1, BULKHEAD_ARC.southEdgeZ);
    addSeg(BULKHEAD_ARC.x1, BULKHEAD_ARC.southEdgeZ,
      xS, BULKHEAD_ARC.southEdgeZ);
    // Mooring bollards along the oil-terminal face.
    for (var bz = BULKHEAD_ARC.northEdgeZ + 8; bz <= BULKHEAD_ARC.southEdgeZ - 8; bz += 13) {
      var b = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.40, 0.85, 7),
        mat(0x3e4447, { metalness: 0.45, roughness: 0.6 }));
      b.position.set(BULKHEAD_ARC.x1 - 0.3, topY + 0.65, bz);
      g.add(b);
    }
    scene.add(g);
    if (CC.World) {
      CC.World.bulkhead = {
        group: g, halfAngle: BULKHEAD_ARC.halfAngle,
        x0: BULKHEAD_ARC.x0, x1: BULKHEAD_ARC.x1,
        northEdgeZ: BULKHEAD_ARC.northEdgeZ, southEdgeZ: BULKHEAD_ARC.southEdgeZ
      };
    }
    return g;
  }

  /* ---------- smuggling run: Apaches, bales, retrieval boats ----------
     Both airport Apaches cycle independently: vertical takeoff from their
     parking pads, fly to Neon City Island's terminal airstrip, land while
     crews load bales, lift off for a low hover over the water near Beacon
     Seafood to drop them, return to the mainland airport and land back on
     their pads to wait before the next run. Beacon dock boats recover the
     bales from the water between drops. */
  var SMUGGLE = null;

  function smuggleIsWater(x, z) {
    return (CC.coast && CC.coast.isWater(x, z)) ||
      (CC.RetroWater && CC.RetroWater.gridSeaAt && CC.RetroWater.gridSeaAt(x, z));
  }
  function smuggleFindWater(cx, cz) {
    for (var r = 0; r <= 160; r += 10) {
      var steps = Math.max(4, Math.floor(r / 6));
      for (var i = 0; i < steps; i++) {
        var a = i / steps * Math.PI * 2;
        var x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        if (smuggleIsWater(x, z)) return { x: x, z: z };
      }
    }
    return { x: cx, z: cz };
  }
  function smuggleWaterY(x, z, t) {
    return CC.RetroWater ? CC.RetroWater.waterYFor(x, z, t, 0) : 0.25;
  }
  function smuggleAngleDelta(a, b) {
    var d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function makeSmuggleBale(kind, scale) {
    var b = new THREE.Group();
    var col = kind === 'cocaine' ? 0xe8e2d4 : 0x51683c;
    var main = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.75, 1.05), mat(col, { roughness: 0.85 }));
    main.castShadow = true;
    b.add(main);
    var strapMat = mat(kind === 'cocaine' ? 0x8a7a5c : 0x33402a);
    [-0.6, 0.6].forEach(function (ox) {
      var strap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.8, 1.1), strapMat);
      strap.position.x = ox;
      b.add(strap);
    });
    if (scale && scale !== 1) b.scale.setScalar(scale);
    b.traverse(function (o) { o.userData.dynamic = true; });
    return b;
  }

  function buildRetrieverBoat(colorHex) {
    var b = new THREE.Group();
    var hullMat = mat(colorHex, { roughness: 0.6, metalness: 0.2 });
    var hull = boxMesh(2.4, 1.0, 6.2, hullMat, 0, 0.55, 0);
    b.add(hull);
    var bow = new THREE.Mesh(new THREE.ConeGeometry(1.2, 2.4, 4), hullMat);
    bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 0.55, 4.1);
    b.add(bow);
    b.add(boxMesh(2.0, 0.15, 5.6, mat(0xd9c8a4), 0, 1.1, 0));
    var cab = boxMesh(1.9, 1.25, 2.1, mat(0xf1eee2), 0, 1.8, -0.4);
    b.add(cab);
    b.add(boxMesh(1.95, 0.6, 0.1, mat(0x2e566b), 0, 1.95, 0.68));
    // Deck stack slots where recovered bales are piled.
    var deckBales = [];
    for (var i = 0; i < 3; i++) {
      var db = makeSmuggleBale(i % 2 === 0 ? 'cocaine' : 'weed', 0.8);
      db.position.set(0, 1.5 + i * 0.62, -1.9);
      db.visible = false;
      b.add(db);
      deckBales.push(db);
    }
    b.rotation.order = 'YXZ';
    b.traverse(function (o) { o.userData.dynamic = true; });
    return { group: b, deckBales: deckBales };
  }

  function smuggleGroundAt(x, z) {
    var y = null;
    if (CC.getSurfaceHeight) {
      try { y = CC.getSurfaceHeight(x, z, { mode: 'vehicle' }); } catch (e) {}
    }
    if (y == null || !isFinite(y)) y = CC.heightAt ? CC.heightAt(x, z) : 2;
    return y;
  }

  function smuggleFindRotors(root) {
    var found = null;
    if (!root) return {};
    root.traverse(function (o) {
      if (!found && o.userData && o.userData.rotors) found = o.userData.rotors;
    });
    return found || {};
  }

  function smuggleHeadingToward(c, x, z, dt, rate) {
    var dx = x - c.x, dz = z - c.z;
    if (dx * dx + dz * dz < 0.04) return;
    var want = Math.atan2(dx, dz);
    c.heading += smuggleAngleDelta(want, c.heading) * Math.min(1, dt * rate);
  }

  function buildSmugglingRun(scene) {
    if (SMUGGLE || !scene) return;
    var zones = (CC.ImageMap && CC.ImageMap.zones) || {};
    var az = zones.airport || { x: 20, z: -320 };
    var bz = zones.beaconSeafood || { x: -300, z: 216 };
    var runway = { x: az.x, z: az.z - 8 };
    var runwayY = CC.heightAt ? CC.heightAt(runway.x, runway.z) : 2;
    var dockEnds = (CC.Details && CC.Details.beaconDockEnds && CC.Details.beaconDockEnds.length)
      ? CC.Details.beaconDockEnds
      : [{ x: bz.x - 7, z: bz.z + 47 }, { x: bz.x + 7, z: bz.z + 47 }];
    var drop = smuggleFindWater(bz.x - 45, bz.z + 95);
    var dropHoverY = smuggleWaterY(drop.x, drop.z, 0) + 14;
    var strip = (CC.World && CC.World.islandStrip) || { x: 335, z: -1870, y: 2.15, x0: 278, x1: 392 };
    var heliSpawns = (CC.aircraftSpawns || []).filter(function (s) { return s.key === 'helicopter'; });
    var crafts = [];

    for (var ci = 0; ci < 2; ci++) {
      var sp = heliSpawns[ci] || null;
      var hx = sp ? sp.x : az.x + (ci === 0 ? 72 : -86);
      var hz = sp ? sp.z : az.z + (ci === 0 ? 21 : -24);
      var hheading = sp ? sp.heading : (ci === 0 ? -0.35 : 0.4);
      var group = sp && sp.model ? sp.model : null;
      if (group) {
        // The airport spawn model is parented under the airport site group;
        // move it into world space so the smuggling cycle can fly it away.
        scene.updateMatrixWorld(true);
        scene.attach(group);
      } else {
        group = new THREE.Group();
        group.name = 'SMUGGLER_APACHE_' + (ci + 1);
        var fallback = CC.AssetLoader && CC.AssetLoader.buildModel
          ? CC.AssetLoader.buildModel('apache', { scale: 1 }) : null;
        if (fallback) group.add(fallback);
        scene.add(group);
      }
      group.traverse(function (o) {
        o.userData = o.userData || {};
        o.userData.dynamic = true;
      });
      var rotors = smuggleFindRotors(group);
      var bellyBales = [];
      for (var bi = 0; bi < 6; bi++) {
        var bale = makeSmuggleBale(bi % 2 === 0 ? 'cocaine' : 'weed', 0.58);
        bale.position.set(bi < 3 ? -0.42 : 0.42, 0.95, -1.45 + (bi % 3) * 1.45);
        bale.rotation.y = Math.PI / 2;
        bale.visible = false;
        bale.traverse(function (o) {
          o.userData = o.userData || {};
          o.userData.dynamic = true;
        });
        group.add(bale);
        bellyBales.push(bale);
      }
      var homeGround = smuggleGroundAt(hx, hz);
      var lane = ci === 0 ? -14 : 14;
      var cruiseY = Math.max(homeGround + 42, 48 + ci * 10);
      var padX = strip.x0 + 27 + ci * 58;
      var pad = { x: padX, z: strip.z, y: strip.y + 0.03, heading: Math.PI / 2 };
      var outboundWps = [
        { x: hx + lane, z: hz - 170, y: cruiseY },
        { x: 25 + lane, z: -1000, y: cruiseY },
        { x: ISLAND.x + 190 + lane, z: ISLAND.z + 210, y: cruiseY },
        { x: pad.x, z: pad.z + 46, y: pad.y + 22 }
      ];
      var beaconWps = [
        { x: ISLAND.x + 30, z: ISLAND.z + 330 + lane, y: cruiseY },
        { x: drop.x + 150, z: drop.z + 190, y: Math.max(46, cruiseY - 6) },
        { x: drop.x + 35, z: drop.z + 45, y: 28 },
        { x: drop.x, z: drop.z, y: dropHoverY }
      ];
      var returnWps = [
        { x: drop.x + 60, z: drop.z - 130, y: cruiseY },
        { x: hx + lane * 0.5, z: hz + 135, y: Math.max(homeGround + 42, 42) },
        { x: hx, z: hz, y: homeGround + 26 }
      ];
      var craft = {
        index: ci,
        spawn: sp,
        group: group,
        rotors: rotors,
        home: { x: hx, z: hz, heading: hheading, ground: homeGround },
        islandPad: pad,
        islandLiftY: Math.max(cruiseY, pad.y + 30),
        cruiseY: cruiseY,
        dropHoverY: dropHoverY,
        laneOffset: lane,
        outboundWps: outboundWps,
        beaconWps: beaconWps,
        returnWps: returnWps,
        state: 'dwell',
        timer: 6 + ci * 16,
        vy: 0,
        speed: 0,
        bank: 0,
        pitch: 0,
        x: hx,
        y: homeGround + 0.03,
        z: hz,
        heading: hheading,
        wpIndex: 0,
        dropDone: false,
        dropTimer: 0,
        bellyBales: bellyBales
      };
      group.position.set(craft.x, craft.y, craft.z);
      group.rotation.order = 'YXZ';
      group.rotation.set(0, craft.heading, 0);
      crafts.push(craft);
    }

    var boats = [];
    [0x2e7f9c, 0xc75040].forEach(function (col, i) {
      var rb = buildRetrieverBoat(col);
      var slot = dockEnds[i % dockEnds.length];
      rb.group.position.set(slot.x, smuggleWaterY(slot.x, slot.z, 0) + 0.1, slot.z);
      scene.add(rb.group);
      boats.push({
        group: rb.group, deckBales: rb.deckBales,
        x: slot.x, z: slot.z, heading: Math.PI, state: 'idle',
        slot: { x: slot.x, z: slot.z }, load: 0, bale: null, phase: i * 2.1
      });
    });
    SMUGGLE = {
      scene: scene, crafts: crafts, group: crafts[0].group,
      bellyBales: crafts[0].bellyBales, rotors: crafts[0].rotors,
      boats: boats, bales: [], strip: strip,
      runway: runway, runwayY: runwayY, drop: drop,
      state: 'dwell', timer: crafts[0].timer, groundT: 0, speed: 0,
      heading: crafts[0].heading, pitch: 0, bank: 0,
      wpIndex: 0, orbitA: 0, orbitTotal: 0, turnT: 0, turnFrom: 0,
      lastT: -1, delivered: 0, drops: 0, completedTrips: 0
    };
  }

  function smuggleSeekCraft(c, wp, speed, dt, turnRate, altRate) {
    var dx = wp.x - c.x, dz = wp.z - c.z;
    var dist = Math.hypot(dx, dz);
    var desired = dist > 0.001 ? Math.atan2(dx, dz) : c.heading;
    var err = smuggleAngleDelta(desired, c.heading);
    c.heading += err * Math.min(1, dt * (turnRate || 1.5));
    c.speed += (speed - c.speed) * Math.min(1, dt * 1.1);
    var step = Math.min(dist, Math.max(0, c.speed) * dt);
    c.x += Math.sin(c.heading) * step;
    c.z += Math.cos(c.heading) * step;
    var dy = wp.y - c.y;
    if (dy > altRate * dt) dy = altRate * dt;
    else if (dy < -altRate * dt) dy = -altRate * dt;
    c.y += dy;
    c.pitch += (Math.min(0.13, Math.max(0, c.speed) / 44 * 0.13) - c.pitch) * Math.min(1, dt * 2.2);
    var wantBank = Math.max(-0.3, Math.min(0.3, -err * 0.85));
    c.bank += (wantBank - c.bank) * Math.min(1, dt * 2.4);
    return dist;
  }

  function smuggleDropBales(S, c, time) {
    for (var i = 0; i < 6; i++) {
      var kind = i % 2 === 0 ? 'cocaine' : 'weed';
      var mesh = makeSmuggleBale(kind, 1);
      var ang = c.heading + (i / 6) * Math.PI * 2 + 0.35;
      var rad = 0.7 + (i % 3) * 0.55;
      var bx = c.x + Math.cos(ang) * rad;
      var bz = c.z + Math.sin(ang) * rad;
      if (!smuggleIsWater(bx, bz)) { bx = c.x; bz = c.z; }
      mesh.position.set(bx, Math.max(1, c.y - 1.5), bz);
      mesh.rotation.y = ang;
      S.scene.add(mesh);
      S.bales.push({
        mesh: mesh, kind: kind, state: 'fall',
        vx: Math.cos(ang) * 0.8, vz: Math.sin(ang) * 0.8, vy: -1,
        claimedBy: null, phase: i * 1.7
      });
    }
    c.bellyBales.forEach(function (b) { b.visible = false; });
    S.drops++;
  }

  function smuggleUpdateCraft(S, c, dt, time) {
    var sp = c.spawn;
    var G = CC.Game;
    var unavailable = !!(sp && (sp.stolen || (G && G.activeAircraftSpawn === sp)));
    if (unavailable) {
      // Stolen by the player, or the player is flying the stock helicopter
      // that hides this spawn model: park it safely at home until released.
      c.state = 'dwell';
      c.timer = 8 + c.index * 12;
      c.speed = 0; c.bank = 0; c.pitch = 0; c.vy = 0;
      c.x = c.home.x; c.z = c.home.z; c.y = c.home.ground + 0.03;
      c.heading = c.home.heading;
      c.bellyBales.forEach(function (b) { b.visible = false; });
      if (sp) sp.disabled = true;
      c.group.position.set(c.x, c.y, c.z);
      c.group.rotation.order = 'YXZ';
      c.group.rotation.set(0, c.heading, 0);
      return;
    }
    if (sp) sp.disabled = c.state !== 'dwell';
    if (c.group.visible !== true) c.group.visible = true;

    if (c.state === 'dwell') {
      c.timer -= dt;
      c.x = c.home.x; c.z = c.home.z; c.y = c.home.ground + 0.03;
      c.heading = c.home.heading; c.speed = 0; c.bank = 0; c.pitch = 0;
      if (c.timer <= 0) {
        c.state = 'takeoff';
        c.vy = 0; c.speed = 0;
      }
    } else if (c.state === 'takeoff') {
      var firstOut = c.outboundWps[0];
      smuggleHeadingToward(c, firstOut.x, firstOut.z, dt, 1.8);
      c.vy = Math.min(8.5, (c.vy || 0) + 5.5 * dt);
      c.y += c.vy * dt;
      c.speed = 0;
      c.bank *= Math.max(0, 1 - dt * 2.5);
      c.pitch += (0.04 - c.pitch) * Math.min(1, dt * 2);
      if (c.y >= c.cruiseY) {
        c.y = c.cruiseY; c.vy = 0;
        c.state = 'outbound'; c.wpIndex = 0;
      }
    } else if (c.state === 'outbound') {
      var outWps = c.outboundWps;
      if (c.wpIndex >= outWps.length) {
        c.state = 'islandApproach';
      } else {
        var owp = outWps[c.wpIndex];
        var od = smuggleSeekCraft(c, owp, 38, dt, 1.5, 11);
        var oArrive = c.wpIndex === outWps.length - 1 ? 14 : 28;
        if (od < oArrive) {
          c.wpIndex++;
          if (c.wpIndex >= outWps.length) c.state = 'islandApproach';
        }
      }
    } else if (c.state === 'islandApproach') {
      var padA = c.islandPad;
      var tgtA = { x: padA.x, z: padA.z, y: padA.y + 10 };
      var ad = smuggleSeekCraft(c, tgtA, 20, dt, 1.8, 8);
      if (ad < 5 && Math.abs(c.y - tgtA.y) < 5) {
        c.state = 'islandLand'; c.vy = 0;
      }
    } else if (c.state === 'islandLand') {
      var padL = c.islandPad;
      c.x += (padL.x - c.x) * Math.min(1, dt * 2.2);
      c.z += (padL.z - c.z) * Math.min(1, dt * 2.2);
      c.heading += smuggleAngleDelta(padL.heading, c.heading) * Math.min(1, dt * 2.2);
      c.speed = 0;
      c.bank *= Math.max(0, 1 - dt * 3);
      c.pitch *= Math.max(0, 1 - dt * 3);
      c.vy = Math.min(6.5, (c.vy || 0) + 4 * dt);
      c.y -= c.vy * dt;
      if (c.y <= padL.y) {
        c.y = padL.y; c.x = padL.x; c.z = padL.z;
        c.heading = padL.heading; c.vy = 0;
        c.state = 'islandLoad'; c.timer = 14;
      }
    } else if (c.state === 'islandLoad') {
      c.timer -= dt;
      var elapsed = 14 - c.timer;
      var loaded = Math.min(c.bellyBales.length, Math.floor(elapsed / 2.2));
      for (var li = 0; li < c.bellyBales.length; li++) {
        c.bellyBales[li].visible = li < loaded;
      }
      if (c.timer <= 0) {
        for (var lj = 0; lj < c.bellyBales.length; lj++) c.bellyBales[lj].visible = true;
        c.state = 'islandTakeoff'; c.vy = 0;
      }
    } else if (c.state === 'islandTakeoff') {
      var firstBe = c.beaconWps[0];
      smuggleHeadingToward(c, firstBe.x, firstBe.z, dt, 1.7);
      c.vy = Math.min(8, (c.vy || 0) + 5 * dt);
      c.y += c.vy * dt;
      c.speed = 0;
      c.bank *= Math.max(0, 1 - dt * 2.5);
      c.pitch += (0.03 - c.pitch) * Math.min(1, dt * 2);
      if (c.y >= c.islandLiftY) {
        c.y = c.islandLiftY; c.vy = 0;
        c.state = 'toBeacon'; c.wpIndex = 0;
      }
    } else if (c.state === 'toBeacon') {
      var beWps = c.beaconWps;
      if (c.wpIndex >= beWps.length) {
        c.state = 'dropHover'; c.dropDone = false; c.dropTimer = 3.2;
      } else {
        var bwp = beWps[c.wpIndex];
        var bd = smuggleSeekCraft(c, bwp, 38, dt, 1.5, 10);
        var bArrive = c.wpIndex === beWps.length - 1 ? 9 : 26;
        if (bd < bArrive) {
          c.wpIndex++;
          if (c.wpIndex >= beWps.length) {
            c.state = 'dropHover';
            c.dropDone = false;
            c.dropTimer = 3.2;
          }
        }
      }
    } else if (c.state === 'dropHover') {
      if (!c.dropDone) {
        smuggleDropBales(S, c, time);
        c.dropDone = true;
        c.dropTimer = 3.2;
      }
      c.dropTimer -= dt;
      c.x += (S.drop.x - c.x) * Math.min(1, dt * 2.2);
      c.z += (S.drop.z - c.z) * Math.min(1, dt * 2.2);
      c.y += (c.dropHoverY - c.y) * Math.min(1, dt * 1.8);
      c.speed *= Math.max(0, 1 - dt * 4);
      c.bank *= Math.max(0, 1 - dt * 3);
      c.pitch *= Math.max(0, 1 - dt * 3);
      if (c.dropTimer <= 0) {
        c.state = 'returning'; c.wpIndex = 0; c.speed = 12;
      }
    } else if (c.state === 'returning') {
      var retWps = c.returnWps;
      if (c.wpIndex >= retWps.length) {
        c.state = 'landing'; c.vy = 0;
      } else {
        var rwp = retWps[c.wpIndex];
        var rd = smuggleSeekCraft(c, rwp, 38, dt, 1.5, 10);
        var rArrive = c.wpIndex === retWps.length - 1 ? 12 : 30;
        if (rd < rArrive) {
          c.wpIndex++;
          if (c.wpIndex >= retWps.length) { c.state = 'landing'; c.vy = 0; }
        }
      }
    } else if (c.state === 'landing') {
      c.x += (c.home.x - c.x) * Math.min(1, dt * 2.4);
      c.z += (c.home.z - c.z) * Math.min(1, dt * 2.4);
      c.heading += smuggleAngleDelta(c.home.heading, c.heading) * Math.min(1, dt * 2.2);
      c.speed = 0;
      c.bank *= Math.max(0, 1 - dt * 3);
      c.pitch *= Math.max(0, 1 - dt * 3);
      c.vy = Math.min(6.5, (c.vy || 0) + 4 * dt);
      c.y -= c.vy * dt;
      if (c.y <= c.home.ground + 0.05) {
        c.y = c.home.ground + 0.03;
        c.x = c.home.x; c.z = c.home.z; c.heading = c.home.heading;
        c.vy = 0; c.state = 'dwell'; c.timer = 80 + c.index * 15;
        c.bellyBales.forEach(function (b) { b.visible = false; });
        S.completedTrips++;
      }
    }

    c.group.position.set(c.x, c.y, c.z);
    c.group.rotation.order = 'YXZ';
    c.group.rotation.set(c.pitch, c.heading, c.bank);
    if (c.state !== 'dwell' && c.rotors) {
      var spin = 26 * dt;
      if (c.rotors.main) c.rotors.main.rotation.y += spin;
      if (c.rotors.tail) c.rotors.tail.rotation.x += spin * 1.15;
    }
  }

  function updateSmugglingRun(time) {
    var S = SMUGGLE;
    if (!S) return;
    var dt = S.lastT < 0 ? 0 : Math.max(0, Math.min(0.05, time - S.lastT));
    S.lastT = time;

    var crafts = S.crafts || [];
    for (var ci = 0; ci < crafts.length; ci++) {
      smuggleUpdateCraft(S, crafts[ci], dt, time);
    }
    if (crafts[0]) {
      var c0 = crafts[0];
      S.group = c0.group;
      S.bellyBales = c0.bellyBales;
      S.state = c0.state;
      S.timer = c0.timer;
      S.speed = c0.speed;
      S.heading = c0.heading;
      S.pitch = c0.pitch;
      S.bank = c0.bank;
      S.wpIndex = c0.wpIndex;
    }

    // --- bales in the water ---
    for (var bi = 0; bi < S.bales.length; bi++) {
      var bale = S.bales[bi];
      if (bale.state !== 'fall' && bale.state !== 'float') continue;
      var bp = bale.mesh.position;
      var wy = smuggleWaterY(bp.x, bp.z, time);
      if (bale.state === 'fall') {
        bale.vy -= 7 * dt;
        bp.x += bale.vx * dt; bp.z += bale.vz * dt; bp.y += bale.vy * dt;
        if (bp.y <= wy + 0.35) { bp.y = wy + 0.35; bale.state = 'float'; }
      } else {
        bp.y = wy + 0.32 + Math.sin(time * 2 + bale.phase) * 0.07;
        bale.mesh.rotation.x = Math.sin(time * 1.7 + bale.phase) * 0.1;
      }
    }

    // --- retrieval boats ---
    for (var bo = 0; bo < S.boats.length; bo++) {
      var boat = S.boats[bo];
      var bg = boat.group;
      bg.position.y = smuggleWaterY(boat.x, boat.z, time) + 0.12 + Math.sin(time * 1.8 + boat.phase) * 0.05;
      if (boat.state === 'idle') {
        bg.position.x += (boat.slot.x - bg.position.x) * Math.min(1, dt * 0.5);
        bg.position.z += (boat.slot.z - bg.position.z) * Math.min(1, dt * 0.5);
        boat.x = bg.position.x; boat.z = bg.position.z;
        // Claim the nearest floating bale.
        var best = null, bestD = 1e9;
        for (var i2 = 0; i2 < S.bales.length; i2++) {
          var bl = S.bales[i2];
          if (bl.state !== 'float' || bl.claimedBy) continue;
          var dd = Math.hypot(bl.mesh.position.x - boat.x, bl.mesh.position.z - boat.z);
          if (dd < bestD) { bestD = dd; best = bl; }
        }
        if (best) { boat.bale = best; best.claimedBy = boat; boat.state = 'seek'; }
      } else {
        var tgt = boat.state === 'seek' && boat.bale
          ? boat.bale.mesh.position : boat.slot;
        var bdx = tgt.x - boat.x, bdz = tgt.z - boat.z;
        var bdist = Math.hypot(bdx, bdz);
        var bdes = Math.atan2(bdx, bdz);
        var bdh = smuggleAngleDelta(bdes, boat.heading);
        boat.heading += bdh * Math.min(1, dt * 2.2);
        var nx = boat.x + Math.sin(boat.heading) * 8 * dt;
        var nz = boat.z + Math.cos(boat.heading) * 8 * dt;
        if (smuggleIsWater(nx, nz)) { boat.x = nx; boat.z = nz; }
        bg.position.x = boat.x; bg.position.z = boat.z;
        bg.rotation.y = boat.heading;
        if (boat.state === 'seek' && boat.bale && bdist < 4) {
          if (boat.load >= boat.deckBales.length) {
            // Deck full: leave this bale floating for the next trip.
            boat.bale.claimedBy = null;
            boat.bale = null;
            boat.state = 'return';
          } else {
            boat.bale.state = 'loaded';
            boat.bale.mesh.visible = false;
            boat.deckBales[boat.load++].visible = true;
            boat.bale = null;
            // Chain to the next floating bale if any remain.
            var nb = null, nd = 1e9;
            for (var i3 = 0; i3 < S.bales.length; i3++) {
              var bl2 = S.bales[i3];
              if (bl2.state !== 'float' || bl2.claimedBy) continue;
              var d3 = Math.hypot(bl2.mesh.position.x - boat.x, bl2.mesh.position.z - boat.z);
              if (d3 < nd) { nd = d3; nb = bl2; }
            }
            if (nb && boat.load < boat.deckBales.length) { boat.bale = nb; nb.claimedBy = boat; }
            else boat.state = 'return';
          }
        } else if (boat.state === 'return') {
          if (bdist < 3.5) {
            boat.state = 'idle';
            boat.deckBales.forEach(function (db) { db.visible = false; });
            S.delivered += boat.load;
            boat.load = 0;
          }
        }
      }
    }
  }

  /* ---------- perimeter security patrol route + barracks patrols ---------- */

  function makeRouteData(points) {
    var n = points.length, cum = [0], total = 0;
    for (var i = 0; i < n; i++) {
      var a = points[i], b = points[(i + 1) % n];
      total += Math.hypot(b[0] - a[0], b[1] - a[1]);
      cum.push(total);
    }
    return { points: points, cum: cum, total: total || 1, n: n };
  }

  function sampleRouteData(route, s, out) {
    var total = route.total;
    s = ((s % total) + total) % total;
    var lo = 0, hi = route.n;
    while (lo + 1 < hi) {
      var mid = (lo + hi) >> 1;
      if (route.cum[mid] <= s) lo = mid; else hi = mid;
    }
    var i = lo;
    var a = route.points[i], b = route.points[(i + 1) % route.n];
    var seg = route.cum[i + 1] - route.cum[i];
    var t = seg > 1e-6 ? (s - route.cum[i]) / seg : 0;
    out.x = a[0] + (b[0] - a[0]) * t;
    out.z = a[1] + (b[1] - a[1]) * t;
    if (seg > 1e-6) {
      out.dx = (b[0] - a[0]) / seg;
      out.dz = (b[1] - a[1]) / seg;
    } else {
      out.dx = 0; out.dz = 1;
    }
    return out;
  }

  function buildPerimeterPatrolPath() {
    var arc = perimeterArcPoints();
    var route = arc.slice();
    var Rl = PERIMETER_ROAD.loopRadius;
    var n = arc.length;
    function circleFrom(center, startPoint, steps) {
      var a0 = Math.atan2(startPoint[1] - center[1], startPoint[0] - center[0]);
      for (var i = 1; i <= steps; i++) {
        var a = a0 + (i / steps) * Math.PI * 2;
        route.push([center[0] + Math.cos(a) * Rl, center[1] + Math.sin(a) * Rl]);
      }
    }
    var tnx = arc[n - 1][0] - arc[n - 2][0], tnz = arc[n - 1][1] - arc[n - 2][1];
    var tnl = Math.hypot(tnx, tnz) || 1;
    var northCenter = PERIMETER_ROADS.northLoopCenter ||
      [arc[n - 1][0] + tnx / tnl * Rl, arc[n - 1][1] + tnz / tnl * Rl];
    circleFrom(northCenter, arc[n - 1], 16);
    for (var j = n - 2; j >= 0; j--) route.push([arc[j][0], arc[j][1]]);
    var tsx = arc[0][0] - arc[1][0], tsz = arc[0][1] - arc[1][1];
    var tsl = Math.hypot(tsx, tsz) || 1;
    var southCenter = PERIMETER_ROADS.southLoopCenter ||
      [arc[0][0] + tsx / tsl * Rl, arc[0][1] + tsz / tsl * Rl];
    circleFrom(southCenter, arc[0], 16);
    var first = route[0], last = route[route.length - 1];
    if (route.length > 2 && Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.05) route.pop();
    return route;
  }

  function patrolGroundY(x, z) {
    if (CC.getSurfaceHeight) {
      return CC.getSurfaceHeight(x, z, { surface: CC.surfaceAt ? CC.surfaceAt(x, z) : 'gravel' });
    }
    return CC.heightAt ? CC.heightAt(x, z) : 0;
  }

  function buildPerimeterPatrols(scene) {
    var route = makeRouteData(buildPerimeterPatrolPath());
    var anim = { route: route, jeeps: [], soldiers: [], nearestBarracksS: 0 };
    var smp = {};
    var bestD = Infinity, bestS = 0;
    for (var s = 0; s < route.total; s += 4) {
      sampleRouteData(route, s, smp);
      var dd = Math.hypot(smp.x - 56, smp.z + 1572);
      if (dd < bestD) { bestD = dd; bestS = s; }
    }
    anim.nearestBarracksS = bestS;
    var jeepCount = 4;
    for (var ji = 0; ji < jeepCount; ji++) {
      var jeep = buildWillysJeep(1);
      if (!jeep) break;
      var holder = new THREE.Group();
      holder.name = 'PERIMETER_PATROL_JEEP_' + (ji + 1);
      holder.add(jeep);
      scene.add(holder);
      registerIslandVehicle(holder, 0.95, 1.95);
      anim.jeeps.push({
        group: holder,
        speed: 11.5,
        offset: bestS + ji * route.total / jeepCount
      });
    }
    // Two Wehrmacht squads (4 soldiers each) based at the aerodrome barracks
    // march around the perimeter security road.
    var squads = [
      { offset: bestS, speed: 1.85 },
      { offset: bestS + route.total * 0.5, speed: 2.0 }
    ];
    squads.forEach(function (sq) {
      for (var m = 0; m < 4; m++) {
        var sol = makeRiggedSoldier('wehrmacht', false, 'kar98k', 1.9, 1);
        if (!sol) continue;
        scene.add(sol.group);
        anim.soldiers.push({
          soldier: sol, speed: sq.speed,
          offset: sq.offset - m * 2.4,
          lane: (m % 2 ? 1 : -1) * 1.15,
          walker: registerIslandWalker(sol.group, 0.45)
        });
      }
    });
    // Parked Willys jeeps at the barracks.
    addMilitaryPickup(scene, 'BARRACKS_JEEP_A', 18, -1588, Math.PI);
    addMilitaryPickup(scene, 'BARRACKS_JEEP_B', 42, -1588, Math.PI);
    PERIMETER_ANIM = anim;
    anim.jeeps.forEach(function (jp, i) {
      var p = sampleRouteData(route, jp.offset, {});
      var y = patrolGroundY(p.x, p.z);
      jp.group.position.set(p.x, y + 0.04, p.z);
      jp.group.rotation.y = Math.atan2(p.dx, p.dz);
    });
    anim.soldiers.forEach(function (rec) {
      var p = sampleRouteData(route, rec.offset, {});
      var nx = p.dz, nz = -p.dx;
      var x = p.x + nx * rec.lane, z = p.z + nz * rec.lane;
      rec.soldier.group.position.set(x, patrolGroundY(x, z), z);
      rec.soldier.group.rotation.y = Math.atan2(p.dx, p.dz);
    });
    if (CC.World) {
      CC.World.islandPerimeter = {
        route: route.points,
        totalLength: route.total,
        jeeps: anim.jeeps,
        soldiers: anim.soldiers,
        roads: PERIMETER_ROADS
      };
    }
  }

  function updatePerimeterPatrols(time) {
    var anim = PERIMETER_ANIM;
    if (!anim || !anim.route) return;
    var smp = {};
    for (var i = 0; i < anim.jeeps.length; i++) {
      var jp = anim.jeeps[i];
      sampleRouteData(anim.route, time * jp.speed + jp.offset, smp);
      var jy = patrolGroundY(smp.x, smp.z);
      jp.group.position.set(smp.x, jy + 0.04, smp.z);
      jp.group.rotation.y = Math.atan2(smp.dx, smp.dz);
    }
    var rigDt = islandRigDt(time);
    for (var k = 0; k < anim.soldiers.length; k++) {
      var rec = anim.soldiers[k];
      sampleRouteData(anim.route, time * rec.speed + rec.offset, smp);
      var nx = smp.dz, nz = -smp.dx;
      var x = smp.x + nx * rec.lane, z = smp.z + nz * rec.lane;
      var sf = rec.soldier;
      if (rec.walker) applyIslandWalkerPose(rec.walker, x, z, patrolGroundY(x, z), time);
      else sf.group.position.set(x, patrolGroundY(x, z), z);
      sf.group.rotation.y = Math.atan2(smp.dx, smp.dz);
      if (sf.rig) updateIslandSoldierRig(sf, 'Walk', rigDt);
    }
  }

  /* ---------- lower-island woods, tall grass, wildflowers and beach plants ---------- */

  function buildIslandWoods(scene) {
    var loader = CC.AssetLoader;
    if (!loader || !loader.models) return;
    var rng = (CC.rng || (CC.util && CC.util.rng))(0x15A0D5);
    // Ten times the original tree budget: exactly twice the previous six
    // ground-level groves, plus twice the scattered field trees. Instancing
    // keeps the doubled forest to one draw call per baked species.
    var groves = [
      { x: -62, z: -2026, rx: 98, rz: 64, count: 580,
        mix: { pine: 0.50, oak: 0.30, birch: 0.15, deadTree: 0.05 } },
      { x: 102, z: -2052, rx: 87, rz: 53, count: 460,
        mix: { pine: 0.42, oak: 0.34, birch: 0.19, deadTree: 0.05 } },
      { x: -177, z: -1892, rx: 46, rz: 79, count: 420,
        mix: { pine: 0.38, oak: 0.40, birch: 0.17, deadTree: 0.05 } },
      { x: -151, z: -1732, rx: 52, rz: 40, count: 320,
        mix: { pine: 0.46, oak: 0.34, birch: 0.15, deadTree: 0.05 } },
      { x: 205, z: -2012, rx: 50, rz: 45, count: 320,
        mix: { pine: 0.34, oak: 0.42, birch: 0.19, deadTree: 0.05 } },
      { x: 215, z: -1704, rx: 37, rz: 45, count: 280,
        mix: { pine: 0.40, oak: 0.35, birch: 0.20, deadTree: 0.05 } }
    ];
    var obstacles = (CC.World && CC.World.obstacles) || [];
    // Spatial hash of existing obstacles in the island area for fast rejection.
    var CELL = 16;
    var obsGrid = {};
    function obsKey(cx, cz) { return cx + ',' + cz; }
    obstacles.forEach(function (o) {
      if (!o || !isFinite(o.x) || !isFinite(o.z)) return;
      if (o.x < -260 || o.x > 440 || o.z < -2200 || o.z > -1520) return;
      var key = obsKey(Math.floor(o.x / CELL), Math.floor(o.z / CELL));
      (obsGrid[key] || (obsGrid[key] = [])).push(o);
    });
    function obstacleHit(x, z, minClear) {
      var cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
      for (var ox = -1; ox <= 1; ox++) {
        for (var oz = -1; oz <= 1; oz++) {
          var list = obsGrid[obsKey(cx + ox, cz + oz)];
          if (!list) continue;
          for (var i = 0; i < list.length; i++) {
            var o = list[i];
            if (Math.hypot(x - o.x, z - o.z) < (o.r || 0.5) + minClear) return true;
          }
        }
      }
      return false;
    }
    function validTreeSpot(x, z, spacing) {
      if (!isLowerLevel(x, z)) return false;
      if (inAerodromeClearZone(x, z, 2)) return false;
      if (inTunnelPortalClearZone(x, z, 4)) return false;
      if (CC.coast && CC.coast.isWater(x, z)) return false;
      if (CC.surfaceAt && CC.surfaceAt(x, z) !== 'grass') return false;
      if (islandRoadAt(x, z, 4.0)) return false;
      if (CC.nearestRoad) {
        var nr = CC.nearestRoad(x, z);
        if (nr && nr.dist < (nr.width || 8) * 0.5 + 4.5) return false;
      }
      if (CC.roadClearance && CC.roadClearance(x, z, 1.0) < 4.0) return false;
      // Keep clear of the outer beach/dune rim.
      var dx = x - OUTER_SHELF.x, dz = z - OUTER_SHELF.z;
      if (Math.hypot(dx, dz) > OUTER_SHELF.radius - 42) return false;
      if (obstacleHit(x, z, 2.2)) return false;
      var tcx = Math.floor(x / 7), tcz = Math.floor(z / 7);
      for (var ax = -1; ax <= 1; ax++) {
        for (var az = -1; az <= 1; az++) {
          var arr = treeGrid[obsKey(tcx + ax, tcz + az)];
          if (!arr) continue;
          for (var i = 0; i < arr.length; i++) {
            if (Math.hypot(x - arr[i][0], z - arr[i][1]) < spacing) return false;
          }
        }
      }
      return true;
    }
    var treeGrid = {};
    var treeRecords = [];
    function pickType(mix) {
      var r = rng();
      if (r < mix.pine) return 'pine';
      r -= mix.pine;
      if (r < mix.oak) return 'oak';
      r -= mix.oak;
      if (r < mix.birch) return 'birch';
      return 'deadTree';
    }
    function addTree(x, z, type, scale) {
      var ground = CC.heightAt ? CC.heightAt(x, z) : 2.6;
      var rec = { x: x, y: ground, z: z, type: type, scale: scale, rot: rng() * Math.PI * 2 };
      treeRecords.push(rec);
      var key = obsKey(Math.floor(x / 7), Math.floor(z / 7));
      (treeGrid[key] || (treeGrid[key] = [])).push([x, z]);
    }
    var spacing = 3.7;
    groves.forEach(function (g) {
      var added = 0;
      for (var attempt = 0; attempt < g.count * 60 && added < g.count; attempt++) {
        var ang = rng() * Math.PI * 2, rr = Math.sqrt(rng());
        var x = g.x + Math.cos(ang) * g.rx * rr;
        var z = g.z + Math.sin(ang) * g.rz * rr;
        if (!validTreeSpot(x, z, spacing)) continue;
        var type = pickType(g.mix);
        var scale = 0.78 + rng() * 0.55;
        addTree(x, z, type, scale);
        added++;
      }
    });
    // Scattered field trees / copses outside the main woods.
    var scatterMix = { pine: 0.28, oak: 0.42, birch: 0.24, deadTree: 0.06 };
    var scatterTarget = 460;
    for (var sa = 0; sa < 18000 && scatterTarget > 0; sa++) {
      var a = rng() * Math.PI * 2;
      var rad = 145 + Math.sqrt(rng()) * 112;
      var sx = OUTER_SHELF.x + Math.cos(a) * rad;
      var sz = OUTER_SHELF.z + Math.sin(a) * rad;
      if (!validTreeSpot(sx, sz, 6.5)) continue;
      addTree(sx, sz, pickType(scatterMix), 0.78 + rng() * 0.5);
      scatterTarget--;
    }
    // Build instanced meshes for each baked tree species (file:// safe).
    var dummy = new THREE.Object3D();
    var typeCounts = {};
    var byType = {};
    treeRecords.forEach(function (t) {
      (byType[t.type] || (byType[t.type] = [])).push(t);
      typeCounts[t.type] = (typeCounts[t.type] || 0) + 1;
    });
    var woodGroup = new THREE.Group();
    woodGroup.name = 'ISLAND_WOODS';
    Object.keys(byType).forEach(function (type) {
      var model = loader.models[type];
      if (!model || !model.parts || !model.parts.length) return;
      var part = model.parts[0];
      var geo = loader.geometry(part);
      var mat = loader.paletteMaterial(model.texture);
      if (mat && CC.windifyMaterial) CC.windifyMaterial(mat);
      var list = byType[type];
      var minY = model.bounds ? model.bounds.min[1] : 0;
      var mesh = new THREE.InstancedMesh(geo, mat, list.length);
      for (var i = 0; i < list.length; i++) {
        var it = list[i];
        dummy.position.set(it.x, it.y - minY * it.scale, it.z);
        dummy.rotation.set(0, it.rot, 0);
        dummy.scale.setScalar(it.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = true;
      if (mesh.computeBoundingSphere) mesh.computeBoundingSphere();
      mesh.name = 'ISLAND_WOODS_' + type;
      woodGroup.add(mesh);
    });
    scene.add(woodGroup);
    // Register tree colliders.
    treeRecords.forEach(function (t) {
      obstacles.push({ x: t.x, z: t.z, r: 0.8 * t.scale, type: 'tree' });
    });
    // Low woodland understory (bushes and ferns) for a fuller forest floor.
    var under = { bush: [], fern: [] };
    groves.forEach(function (g) {
      var target = Math.max(28, Math.min(105, Math.round(g.count * 0.5)));
      var attemptBudget = target * 12;
      for (var attempt = 0; attempt < attemptBudget && target > 0; attempt++) {
        var ang = rng() * Math.PI * 2, rr = Math.sqrt(rng());
        var x = g.x + Math.cos(ang) * g.rx * rr;
        var z = g.z + Math.sin(ang) * g.rz * rr;
        if (!isLowerLevel(x, z) || inAerodromeClearZone(x, z, 2)) continue;
        if (CC.surfaceAt && CC.surfaceAt(x, z) !== 'grass') continue;
        if (islandRoadAt(x, z, 2.5)) continue;
        if (CC.nearestRoad) {
          var nr = CC.nearestRoad(x, z);
          if (nr && nr.dist < (nr.width || 8) * 0.5 + 2.5) continue;
        }
        var kind = rng() < 0.58 ? 'bush' : 'fern';
        under[kind].push({ x: x, y: CC.heightAt ? CC.heightAt(x, z) : 2.6, z: z,
          scale: 0.75 + rng() * 0.85, rot: rng() * Math.PI * 2 });
        target--;
      }
    });
    Object.keys(under).forEach(function (kind) {
      var list = under[kind];
      if (!list.length) return;
      var model = loader.models[kind];
      if (!model || !model.parts || !model.parts.length) return;
      var geo = loader.geometry(model.parts[0]);
      var mat = loader.paletteMaterial(model.texture);
      if (mat && CC.windifyMaterial) CC.windifyMaterial(mat);
      var minY = model.bounds ? model.bounds.min[1] : 0;
      var mesh = new THREE.InstancedMesh(geo, mat, list.length);
      for (var i = 0; i < list.length; i++) {
        var it = list[i];
        dummy.position.set(it.x, it.y - minY * it.scale, it.z);
        dummy.rotation.set(0, it.rot, 0);
        dummy.scale.setScalar(it.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.frustumCulled = true;
      if (mesh.computeBoundingSphere) mesh.computeBoundingSphere();
      mesh.name = 'ISLAND_WOODS_UNDERSTORY_' + kind;
      scene.add(mesh);
    });
    ISLAND_WOODS = {
      count: treeRecords.length,
      counts: typeCounts,
      understory: under.bush.length + under.fern.length,
      groves: groves.length
    };
    if (CC.World) CC.World.islandWoods = ISLAND_WOODS;
  }

  function buildIslandFoliage(scene) {
    var Grass = CC.PSXGrassSystem;
    var grassApi = CC.PSXGrass;
    if (!Grass || !grassApi || !grassApi.systems) return;
    var seaY = (CC.C && typeof CC.C.SEA_LEVEL === 'number') ? CC.C.SEA_LEVEL : 0;
    var R = OUTER_SHELF.radius;
    function addSystem(opts) {
      var sys = new Grass(opts);
      sys.init();
      grassApi.systems.push(sys);
      return sys;
    }
    function baseBlocked(x, z) {
      if (!isLowerLevel(x, z)) return true;
      if (inTunnelPortalClearZone(x, z, 2)) return true;
      if (CC.coast && CC.coast.isWater(x, z)) return true;
      if (islandRoadAt(x, z, 1.8)) return true;
      if (CC.nearestRoad) {
        var nr = CC.nearestRoad(x, z);
        if (nr && nr.dist < (nr.width || 8) * 0.5 + 1.9) return true;
      }
      return false;
    }
    // Open-field meadow: dense wildflowers and taller grass across lower fields.
    var fieldSys = addSystem({
      THREE: THREE, scene: scene,
      bounds: { minX: -232, maxX: 382, minZ: -2160, maxZ: -1550 },
      waterLevel: seaY,
      getHeightAt: function (x, z) { return CC.heightAt(x, z); },
      isBlocked: function (x, z) {
        if (baseBlocked(x, z)) return true;
        if (inAerodromeClearZone(x, z, 0)) return true;
        if (CC.surfaceAt && CC.surfaceAt(x, z) !== 'grass') return true;
        return false;
      },
      isSandy: function () { return false; },
      isMarsh: function () { return false; },
      isSand: function () { return false; },
      // Dense wildflower fields: most meadow chunks bloom and the field cap is
      // raised so open ground around the island is thick with blossoms/grass.
      wildflowerChance: 0.88,
      duneDensityScale: 0.1,
      marshRange: 0,
      coastalRange: 0,
      marshMaxHeight: 2.4,
      maxSlope: 1.05,
      scaleMin: 1.05,
      scaleMax: 1.9,
      heightScale: 1.34,
      attempts: 200000,
      maxTufts: 20000,
      chunkSize: 56,
      maxRenderDistance: 185,
      psxJitter: false,
      windStrength: 0.5,
      windDirection: [0.82, 0.57],
      seed: 4111
    });
    // Shore meadow: the former sand rim is now grass, with a second dense
    // planting pass following the green shelf right down to the sea wall.
    var beachSys = addSystem({
      THREE: THREE, scene: scene,
      bounds: { minX: -232, maxX: 382, minZ: -2160, maxZ: -1550 },
      waterLevel: seaY,
      getHeightAt: function (x, z) { return CC.heightAt(x, z); },
      isBlocked: function (x, z) {
        if (baseBlocked(x, z)) return true;
        var bi = beachInfoAt(x, z);
        if (!bi || bi.r > R) return true;
        if (CC.surfaceAt && CC.surfaceAt(x, z) !== 'grass') return true;
        return false;
      },
      isSandy: function () { return false; },
      isMarsh: function () { return false; },
      isSand: function () { return false; },
      wildflowerChance: 0.38,
      duneDensityScale: 0.1,
      marshRange: 0,
      coastalRange: 0,
      marshMaxHeight: 4.4,
      maxSlope: 1.15,
      scaleMin: 0.85,
      scaleMax: 1.25,
      heightScale: 1.05,
      attempts: 85000,
      maxTufts: 7800,
      chunkSize: 56,
      maxRenderDistance: 180,
      psxJitter: false,
      windStrength: 0.55,
      windDirection: [0.82, 0.57],
      seed: 4113
    });
    // Upper city plateau: wildflowers and meadow grass across all open lawns
    // between the roads, data centers, launch pads and perimeter cliff.
    var upperSys = addSystem({
      THREE: THREE, scene: scene,
      bounds: { minX: -80, maxX: 226, minZ: -1974, maxZ: -1738 },
      waterLevel: seaY,
      getHeightAt: function (x, z) { return CC.heightAt(x, z); },
      isBlocked: function (x, z) {
        if (!onIsland(x, z)) return true;
        if (upperFeatureBlocked(x, z, 1.0)) return true;
        if (islandRoadAt(x, z, 2.6)) return true;
        if (UPPER_PLANTING && UPPER_PLANTING.obstacleHit &&
            UPPER_PLANTING.obstacleHit(x, z, 1.0)) return true;
        return false;
      },
      isSandy: function () { return false; },
      isMarsh: function () { return false; },
      isSand: function () { return false; },
      wildflowerChance: 1.0,
      duneDensityScale: 0.1,
      marshRange: 0,
      coastalRange: 0,
      marshMaxHeight: 2.4,
      maxSlope: 1.0,
      scaleMin: 0.9,
      scaleMax: 1.65,
      heightScale: 1.25,
      attempts: 120000,
      maxTufts: 7600,
      chunkSize: 40,
      maxRenderDistance: 180,
      psxJitter: false,
      windStrength: 0.5,
      windDirection: [0.82, 0.57],
      seed: 4117
    });
    if (UPPER_PLANTING) {
      UPPER_PLANTING.wildflowers = upperSys.stats && upperSys.stats.wildflower || 0;
      UPPER_PLANTING.totalTufts = upperSys.stats && upperSys.stats.total || 0;
      if (CC.World) CC.World.islandUpperPlanting = UPPER_PLANTING;
    }
    // Recompute aggregate stats after adding the island field/beach systems.
    var totals = { meadow: 0, wildflower: 0, dune: 0, marsh: 0, total: 0, sandHillGrass: 0 };
    grassApi.systems.forEach(function (sys) {
      var pl = (sys.stats && sys.stats.placed) || {};
      totals.meadow += pl.meadow || 0;
      totals.wildflower += pl.wildflower || 0;
      totals.dune += pl.dune || 0;
      totals.marsh += pl.marsh || 0;
      totals.total += (sys.stats && sys.stats.total) || 0;
    });
    totals.sandHillGrass = totals.dune;
    grassApi.stats = totals;
    if (CC.worldCleanupReport) {
      var neFlowers = (CC.NortheastExpansion && CC.NortheastExpansion.northAirportWoods &&
        CC.NortheastExpansion.northAirportWoods.flowers) || 0;
      CC.worldCleanupReport.wildflowers = totals.wildflower + neFlowers;
      CC.worldCleanupReport.psxWildflowerTufts = totals.wildflower;
      CC.worldCleanupReport.sandHillGrass = totals.sandHillGrass;
    }
    ISLAND_FOLIAGE = {
      field: fieldSys.stats ? fieldSys.stats.placed : null,
      beach: beachSys.stats ? beachSys.stats.placed : null,
      upper: upperSys.stats ? upperSys.stats.placed : null,
      fieldTotal: fieldSys.stats ? fieldSys.stats.total : 0,
      beachTotal: beachSys.stats ? beachSys.stats.total : 0,
      upperTotal: upperSys.stats ? upperSys.stats.total : 0
    };
    if (CC.World) CC.World.islandFoliage = ISLAND_FOLIAGE;
  }

  /* ---------- upper city plateau: scattered palms and wildflowers ---------- */

  function upperRectBlocked(x, z, cx, cz, w, d, pad) {
    return Math.abs(x - cx) <= w * 0.5 + pad && Math.abs(z - cz) <= d * 0.5 + pad;
  }

  function upperSegDist(px, pz, ax, az, bx, bz) {
    var vx = bx - ax, vz = bz - az;
    var l2 = vx * vx + vz * vz || 1e-9;
    var t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / l2));
    var dx = px - (ax + vx * t), dz = pz - (az + vz * t);
    return Math.hypot(dx, dz);
  }

  // Non-road hard surfaces on the upper plateau: runway, launch pads, portal,
  // sloped drone airstrip, data-center footprints and the barracks footprint.
  function upperFeatureBlocked(x, z, pad) {
    var p = pad || 0;
    if (!(islandN(x, z) <= 0.968)) return true;
    if (Math.abs(x - RUNWAY.x) <= RUNWAY.length * 0.5 + 3.0 + p &&
        Math.abs(z - RUNWAY.z) <= RUNWAY.width * 0.5 + 3.0 + p) return true;
    if (upperSegDist(x, z, AIRSTRIP.x0, AIRSTRIP.z0, AIRSTRIP.x1, AIRSTRIP.z1) <=
        AIRSTRIP.width * 0.5 + 14.0 + p) return true;
    if (Math.hypot(x - PORTAL.x, z - PORTAL.z) <= PORTAL.radius + 3.0 + p) return true;
    if (upperRectBlocked(x, z, SHAHED_ORIGIN.x, SHAHED_ORIGIN.z, 30, 24, 3.0 + p)) return true;
    if (upperRectBlocked(x, z, UFO_ORIGIN.x, UFO_ORIGIN.z, 32, 24, 3.0 + p)) return true;
    if (Math.hypot(x - ABDUCTION_ZONE.x, z - ABDUCTION_ZONE.z) <= ABDUCTION_ZONE.radius + 3.0 + p) return true;
    for (var i = 0; i < DATA_CENTERS.length; i++) {
      var dc = DATA_CENTERS[i];
      if (upperRectBlocked(x, z, dc.x, dc.z, dc.w, dc.d, 4.0 + p)) return true;
    }
    if (upperRectBlocked(x, z, ISLAND.x - 75, ISLAND.z + 45, 32, 18, 4.0 + p)) return true;
    return false;
  }

  function buildUpperLevelPlanting(scene) {
    var rng = (CC.rng || (CC.util && CC.util.rng))(0x15A0FA7);
    var obstacles = (CC.World && CC.World.obstacles) || [];
    var CELL = 12;
    var obsGrid = {};
    function okey(cx, cz) { return cx + ',' + cz; }
    function indexObstacle(o) {
      if (!o || !isFinite(o.x) || !isFinite(o.z)) return;
      if (o.x < -90 || o.x > 236 || o.z < -1990 || o.z > -1725) return;
      if (o.y != null && Math.abs(o.y - GROUND_Y) > 6) return;
      var type = String(o.type || '').toLowerCase();
      // Data centers/barracks use explicit rectangles above so their circular
      // obstacle approximations do not block the whole surrounding lawn.
      if (type.indexOf('massive_data_center') === 0 || type === 'barracks') return;
      var r = o.r || 0.5;
      var x0 = Math.floor((o.x - r) / CELL), x1 = Math.floor((o.x + r) / CELL);
      var z0 = Math.floor((o.z - r) / CELL), z1 = Math.floor((o.z + r) / CELL);
      for (var cx = x0; cx <= x1; cx++) {
        for (var cz = z0; cz <= z1; cz++) {
          var key = okey(cx, cz);
          (obsGrid[key] || (obsGrid[key] = [])).push(o);
        }
      }
    }
    obstacles.forEach(indexObstacle);
    // Existing simple north-shore preserve trees count as obstacles too.
    UPPER_PINES.forEach(function (p) {
      indexObstacle({ x: p.x, z: p.z, r: 1.1, type: 'upper_pine' });
    });
    function obstacleHit(x, z, clear) {
      var cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
      for (var ox = -1; ox <= 1; ox++) {
        for (var oz = -1; oz <= 1; oz++) {
          var list = obsGrid[okey(cx + ox, cz + oz)];
          if (!list) continue;
          for (var i = 0; i < list.length; i++) {
            var o = list[i];
            if (Math.hypot(x - o.x, z - o.z) < (o.r || 0.5) + clear) return true;
          }
        }
      }
      return false;
    }

    var palms = [];
    var PCELL = 8;
    var palmGrid = {};
    function palmFree(x, z, spacing) {
      var cx = Math.floor(x / PCELL), cz = Math.floor(z / PCELL);
      for (var ox = -1; ox <= 1; ox++) {
        for (var oz = -1; oz <= 1; oz++) {
          var list = palmGrid[okey(cx + ox, cz + oz)];
          if (!list) continue;
          for (var i = 0; i < list.length; i++) {
            if (Math.hypot(x - list[i][0], z - list[i][1]) < spacing) return false;
          }
        }
      }
      return true;
    }
    function addPalm(x, z, scale, spacing) {
      if (!isFinite(x) || !isFinite(z)) return false;
      if (upperFeatureBlocked(x, z, 0.6)) return false;
      if (islandRoadAt(x, z, 4.2)) return false;
      if (obstacleHit(x, z, 2.2)) return false;
      if (!palmFree(x, z, spacing == null ? 5.0 : spacing)) return false;
      var sc = scale != null ? scale : (0.84 + rng() * 0.34);
      var rec = { x: x, z: z, scale: sc, rot: rng() * Math.PI * 2 };
      palms.push(rec);
      var key = okey(Math.floor(x / PCELL), Math.floor(z / PCELL));
      (palmGrid[key] || (palmGrid[key] = [])).push([x, z]);
      return true;
    }

    // 1. Scenic palm clusters around the outer green belt outside the ring road.
    var outerAnchors = 22;
    for (var oi = 0; oi < outerAnchors; oi++) {
      if (oi % 7 === 3) continue; // intentional breathing gaps between groves
      var ang = (oi + 0.5) / outerAnchors * Math.PI * 2 + 0.05 * Math.sin(oi * 2.7);
      var clusterN = oi % 3 === 0 ? 3 : (oi % 3 === 1 ? 2 : 2);
      var placedCluster = 0;
      for (var t = 0; t < 30 && placedCluster < clusterN; t++) {
        var aa = ang + (rng() - 0.5) * 0.055;
        var nn = 0.932 + rng() * 0.034;
        var ox = ISLAND.x + Math.cos(aa) * ISLAND.rx * nn;
        var oz = ISLAND.z + Math.sin(aa) * ISLAND.rz * nn;
        if (addPalm(ox, oz, 0.88 + rng() * 0.32, 4.6)) placedCluster++;
      }
    }

    // 2. Framing groves in the open lawns between the ring road, data centers,
    //    launch pads and the central runway.
    var groves = [
      { x: 30, z: -1936, rx: 22, rz: 8, target: 4, spacing: 4.6 },   // north lawn west
      { x: 113, z: -1938, rx: 20, rz: 7, target: 3, spacing: 4.6 },  // north lawn east
      { x: 30, z: -1781, rx: 24, rz: 9, target: 4, spacing: 4.6 },   // south lawn west
      { x: 112, z: -1781, rx: 22, rz: 9, target: 4, spacing: 4.6 },  // south lawn east
      { x: -14, z: -1898, rx: 16, rz: 10, target: 4, spacing: 4.6 }, // west lawn beside DC3
      { x: -20, z: -1873, rx: 20, rz: 5, target: 3, spacing: 4.2 },  // north of main street
      { x: -22, z: -1838, rx: 18, rz: 5, target: 3, spacing: 4.2 },  // south of main street
      { x: 150, z: -1808, rx: 20, rz: 18, target: 4, spacing: 4.8 }, // southeast lawn
      { x: 172, z: -1920, rx: 8, rz: 14, target: 2, spacing: 4.6 },  // NE ring corner
      { x: 168, z: -1788, rx: 9, rz: 14, target: 2, spacing: 4.6 }   // SE ring corner
    ];
    groves.forEach(function (g) {
      var added = 0;
      for (var a = 0; a < g.target * 45 && added < g.target; a++) {
        var ang = rng() * Math.PI * 2, rr = Math.sqrt(rng());
        var x = g.x + Math.cos(ang) * g.rx * rr;
        var z = g.z + Math.sin(ang) * g.rz * rr;
        if (addPalm(x, z, null, g.spacing)) added++;
      }
    });

    // 3. Sparse individual palms in remaining open lawn pockets.
    var scatterTarget = 14;
    for (var sa = 0; sa < 5000 && scatterTarget > 0; sa++) {
      var a2 = rng() * Math.PI * 2;
      var r2 = Math.sqrt(rng()) * 0.958;
      var sx = ISLAND.x + Math.cos(a2) * ISLAND.rx * r2;
      var sz = ISLAND.z + Math.sin(a2) * ISLAND.rz * r2;
      if (addPalm(sx, sz, null, 7.0)) scatterTarget--;
    }

    // Queue the shared Sketchfab coconut palm instanced path so the whole
    // upper-level planting stays a handful of draw calls.
    var MA = CC.ModelAdapter;
    var queued = false;
    if (MA && typeof MA.canInstance === 'function' && MA.canInstance('sk_palm_tree')) {
      palms.forEach(function (p) {
        MA.queueInstance('sk_palm_tree', {
          x: p.x, y: GROUND_Y, z: p.z, rotation: p.rot, scale: p.scale
        });
      });
      queued = true;
    }
    if (!queued) {
      // Fallback for environments without the instanced palm template.
      var trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 6.6, 6);
      trunkGeo.translate(0, 3.3, 0);
      var leafGeo = new THREE.ConeGeometry(0.62, 3.6, 4);
      leafGeo.translate(0, 1.8, 0);
      var trunkMat = new THREE.MeshStandardMaterial({ color: 0x7b603f, roughness: 0.94, flatShading: true });
      var leafMat = new THREE.MeshLambertMaterial({ color: 0x3f8a45, flatShading: true });
      palms.forEach(function (p) {
        var g = new THREE.Group();
        g.position.set(p.x, GROUND_Y, p.z);
        g.rotation.y = p.rot;
        g.scale.setScalar(p.scale);
        var trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.castShadow = true; g.add(trunk);
        for (var k = 0; k < 7; k++) {
          var fr = new THREE.Mesh(leafGeo, leafMat);
          var fa = k / 7 * Math.PI * 2;
          fr.position.set(Math.cos(fa) * 1.4, 6.4, Math.sin(fa) * 1.4);
          fr.rotation.set(Math.PI / 2 - 0.3, 0, -fa + Math.PI / 2);
          fr.scale.set(1, 1, 0.2);
          g.add(fr);
        }
        scene.add(g);
      });
    }
    palms.forEach(function (p) {
      obstacles.push({ x: p.x, z: p.z, r: 0.62 * p.scale, type: 'palm' });
    });

    UPPER_PLANTING = {
      palms: palms.length,
      palmSpots: palms,
      obstacleHit: obstacleHit
    };
  }

  function build(scene) {
    if (!scene || built) return;
    built = true;
    applyPatch();
    ISLAND_WALKERS.length = 0;
    ISLAND_VEHICLES.length = 0;
    if (CC.World) {
      CC.World.islandWalkers = ISLAND_WALKERS;
      CC.World.islandVehicles = ISLAND_VEHICLES;
    }

    var cx = ISLAND.x, cz = ISLAND.z;
    var groundY = baseIslandHeight(cx, cz);

    // Procedural low-poly shoreline and grass. The green skirt sits at the
    // waterline and NEVER covers the walkable interior; paved roads sit on top
    // at exactly GROUND_Y (== CC.heightAt on the island).
    var sandTop = GROUND_Y - 0.02;
    var terrain = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.05, 0.5, 64), mat(0x668d47, { roughness: 0.95, metalness: 0.05 }));
    terrain.name = 'PROCEDURAL_ISLAND_TERRAIN';
    terrain.position.set(cx, sandTop - 0.25, cz);
    terrain.scale.set(ISLAND.rx, 1, ISLAND.rz);
    scene.add(terrain);

    var inner = new THREE.Mesh(new THREE.CylinderGeometry(0.985, 0.985, 0.14, 64), mat(0x6f9f4e, { roughness: 1, metalness: 0 }));
    inner.name = 'PROCEDURAL_ISLAND_GRASS';
    inner.position.set(cx, GROUND_Y - 0.07, cz);
    inner.scale.set(ISLAND.rx, 1, ISLAND.rz);
    scene.add(inner);

    var shore = new THREE.Mesh(new THREE.RingGeometry(0.94, 1.08, 96), new THREE.MeshBasicMaterial({ color: 0x668d47, side: THREE.DoubleSide }));
    shore.name = 'PROCEDURAL_ISLAND_GRASS_SHORELINE';
    shore.rotation.x = -Math.PI / 2;
    shore.position.set(cx, sandTop, cz);
    shore.scale.set(ISLAND.rx, ISLAND.rz, 1);
    scene.add(shore);

    // Launch pads remain, but the old ground-level runway slab and the wide
    // portal apron have been removed: the elevated east-west runway is the
    // only runway here, with just AIRBASE MAIN STREET passing underneath it
    // and plain island ground on either side.
    addBox(scene, 'SHAHED_136_LAUNCH_AREA', SHAHED_ORIGIN.x, baseIslandHeight(SHAHED_ORIGIN.x, SHAHED_ORIGIN.z) + 0.1, SHAHED_ORIGIN.z, 30, 0.14, 24, mat(0x34393c), false);
    addBox(scene, 'TRIANGLE_UFO_LAUNCH_AREA', UFO_ORIGIN.x, baseIslandHeight(UFO_ORIGIN.x, UFO_ORIGIN.z) + 0.1, UFO_ORIGIN.z, 32, 0.14, 24, mat(0x171b24, { emissive: 0x4f8bff, emissiveIntensity: 0.22 }), false);
    addBox(scene, 'UFO_ABDUCTION_ZONE', ABDUCTION_ZONE.x, baseIslandHeight(ABDUCTION_ZONE.x, ABDUCTION_ZONE.z) + 0.06, ABDUCTION_ZONE.z, ABDUCTION_ZONE.radius * 2, 0.12, ABDUCTION_ZONE.radius * 2, mat(0x120d22, { emissive: 0xb46cff, emissiveIntensity: 0.22 }), false);

    // Sloped drone landing strip over the east-west street.
    buildAirstrip(scene);
    // Machine-gun pickup circling the ring road.
    buildRingTruck(scene);
    // Clockwise military parade on the ring road.
    buildParade(scene);
    // Underground missile city beneath the ring road.
    buildMissileCity(scene);
    // Deep water port, power plant and missile launch complex east of the island.
    buildDeepWaterPort(scene);
    // Three supplied low-poly rigs in the open water to the southeast.
    buildOilRigs(scene);
    // Grass shelf around the remaining shoreline and the oil-terminal bulkhead.
    buildIslandBeach(scene);
    buildIslandBulkhead(scene);
    // Scripted Apache drug transport (airport <-> island <-> Beacon drop).
    buildSmugglingRun(scene);
    // Downloaded Sketchfab aerodrome on the south land shelf.
    buildAerodrome(scene);
    // Barracks-based jeep + Wehrmacht squads patrolling the perimeter road.
    buildPerimeterPatrols(scene);

    // Russian jets on the runway.
    addJet(scene, 'RUSSIAN_JET_A', cx - 45, cz - 12, 0.04);
    addJet(scene, 'RUSSIAN_JET_B', cx + 12, cz + 12, -0.05);
    addJet(scene, 'RUSSIAN_JET_C', cx + 58, cz - 8, 0.03);

    // Military-only vehicles on the paved road network: pickup trucks + tanks.
    buildMilitaryVehicles(scene);

    // Fuel depot removed (blocked the ring road).
    var barracksY = baseIslandHeight(cx - 75, cz + 45);
    addBox(scene, 'BARRACKS', cx - 75, barracksY + 3, cz + 45, 32, 6, 18,
      CC.TextureGenerator ? CC.TextureGenerator.facadeMaterial(0x6f765b, 'stucco')
        : mat(0x6f765b, { roughness: 0.9 }));
    addLandmark('Barracks', cx - 75, cz + 45, 'BARRACKS', 'barracks');

    // Massive data centers: black facades full of windows, big lit company
    // signs. Window lights stay on at night.
    DATA_CENTER_SPOTS.forEach(function (spot, idx) {
      var x = cx + spot.dx, z = cz + spot.dz;
      var y = baseIslandHeight(x, z);
      var w = spot.w, dp = spot.d, h = spot.h;
      var winTex = makeDataCenterWindowTexture(idx + 1);
      winTex.repeat.set(2, 2);
      // The window grid is baked into the map (dark facade + lit panes), so
      // keep the diffuse tint white or the dark base color would black out
      // every window. Emissive map makes lit panes glow at night.
      var dcMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, roughness: 0.45, metalness: 0.35,
        map: winTex, emissiveMap: winTex, emissive: 0xcfe8ff, emissiveIntensity: 0.55
      });
      DC_WINDOW_MATS.push(dcMat);
      addBox(scene, 'MASSIVE_DATA_CENTER_' + (idx + 1), x, y + h / 2, z, w, h, dp, dcMat);
      addBox(scene, 'DATA_CENTER_ROOF_RACK_' + (idx + 1), x, y + h + 1, z, w * 0.75, 1.5, dp * 0.55, mat(0x03080d, { metalness: 0.65 }), false);
      var ring = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.18, 8, 32), new THREE.MeshBasicMaterial({ color: 0x2ce8ff, transparent: true, opacity: 0.45 }));
      ring.name = 'DATA_CENTER_GLOW_' + (idx + 1); ring.position.set(x, y + h * 0.5, z + dp / 2 + 0.2); ring.rotation.x = Math.PI / 2; scene.add(ring);
      var companyName = DATA_CENTER_NAMES[idx] || 'DATA CENTER';
      var companySignMat = new THREE.MeshBasicMaterial({
        map: companySignTexture(companyName)
      });
      var signBack = new THREE.Mesh(new THREE.BoxGeometry(25.5, 7, 0.5), mat(0x0c0f12));
      signBack.position.set(x, y + h - 5, z + dp / 2 + 0.05);
      scene.add(signBack);
      var sign = new THREE.Mesh(new THREE.PlaneGeometry(24, 6), companySignMat);
      sign.position.set(x, y + h - 5, z + dp / 2 + 0.32);
      scene.add(sign);
      // Remaining sides carry the same company signs for Google, Microsalt
      // and Lies Social. Orakle keeps its Unit 8200 signage below.
      if (companyName === 'Google' || companyName === 'Microsalt' ||
          companyName === 'Lies Social') {
        [
          { side: 'north', ry: Math.PI,
            px: x, pz: z - dp / 2 - 0.32, bx: x, bz: z - dp / 2 - 0.05 },
          { side: 'east', ry: Math.PI / 2,
            px: x + w / 2 + 0.32, pz: z, bx: x + w / 2 + 0.05, bz: z },
          { side: 'west', ry: -Math.PI / 2,
            px: x - w / 2 - 0.32, pz: z, bx: x - w / 2 - 0.05, bz: z }
        ].forEach(function (q) {
          var sw = q.side === 'north' ? 24 : 22;
          var sh = q.side === 'north' ? 6 : 5.5;
          var back = new THREE.Mesh(new THREE.BoxGeometry(sw + 1.5, sh + 1, 0.5), mat(0x0c0f12));
          back.position.set(q.bx, y + h - 5, q.bz);
          if (q.ry !== 0 && q.ry !== Math.PI) back.rotation.y = Math.PI / 2;
          scene.add(back);
          var face = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), companySignMat);
          face.position.set(q.px, y + h - 5, q.pz);
          face.rotation.y = q.ry;
          scene.add(face);
        });
      }
      if (companyName === 'Lies Social') {
        // Ayatollah banner with Arabic writing, right below the company sign.
        var banner = new THREE.Mesh(new THREE.PlaneGeometry(10, 15),
          new THREE.MeshBasicMaterial({ map: makeAyatollahBannerTexture() }));
        banner.position.set(x, y + h - 5 - 3 - 7.5, z + dp / 2 + 0.32);
        scene.add(banner);
      }
      if (companyName === 'Orakle') {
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
      DATA_CENTERS.push({ id: 'DATA_CENTER_' + (idx + 1), name: 'MASSIVE DATA CENTER', company: companyName, x: x, z: z, w: w, d: dp, h: h });
      addLandmark('Massive Data Center ' + (idx + 1), x, z, 'DATA CENTER', 'dataCenter');
    });
    buildDataCenterTech(scene);

    // Nature preserve on north side.
    UPPER_PINES.length = 0;
    for (var n = 0; n < 42; n++) {
      var a = n * 1.618;
      var rad = 0.15 + (n % 7) * 0.055;
      var nx = cx + Math.cos(a) * ISLAND.rx * rad;
      var nz = cz - ISLAND.rz * (0.48 + (n % 5) * 0.055);
      if (islandN(nx, nz) < 0.88 && Math.abs(nx - cx) > 14) {
        addTree(scene, nx, nz, 0.8 + (n % 3) * 0.18);
        UPPER_PINES.push({ x: nx, z: nz });
      }
    }

    // Upper-plateau palms + lower shelf woods and wildflower systems. This
    // runs after structures exist so planting can avoid every road/building.
    buildUpperLevelPlanting(scene);
    buildIslandWoods(scene);
    buildIslandFoliage(scene);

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
    
    // Barracks. These runtime exports are for the map/editor only: mark them
    // so the generic mainland home/image-building passes do not grow duplicate
    // houses, lawns, gazebos, pools or driveways on top of Neon City Island.
    islandBuildings.push({
      x: cx - 75, z: cz + 45, w: 32, l: 18, h: 6, color: 0x6f765b, islandExport: true
    });
    islandLandmarks.push({ name: 'BARRACKS', label: 'BARRACKS', x: cx - 75, z: cz + 45, kind: 'barracks' });
    
    // Data centers - same layout as the 3D scene, all inside the ring road.
    DATA_CENTER_SPOTS.forEach(function (spot, idx) {
      var dx = cx + spot.dx;
      var dz = cz + spot.dz;
      islandBuildings.push({
        x: dx, z: dz, w: spot.w, l: spot.d, h: spot.h, color: 0x101820,
        islandExport: true
      });
      islandLandmarks.push({ name: 'MASSIVE DATA CENTER ' + (idx + 1), label: 'DATA CENTER', x: dx, z: dz, kind: 'dataCenter' });
    });
    
    // Shahed-136 runway (as building for visibility)
    // (Unchanged editor landmark export.)
    islandBuildings.push({
      x: cx, z: cz, w: 150, l: 28, h: 0.14, color: 0x252a2d,
      islandExport: true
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
    var originalWorldInitAsync = CC.World.initAsync;
    CC.World.init = function (scene) {
      exportToImageMap();
      applyPatch();
      var result = originalWorldInit.apply(CC.World, arguments);
      build(scene);
      return result;
    };
    // Async staged boot must run the same portal island setup: patch the
    // island roads/heights before world stages and build the island meshes
    // once the main world finishes.
    if (originalWorldInitAsync) {
      CC.World.initAsync = async function (scene, opts) {
        exportToImageMap();
        applyPatch();
        var result = await originalWorldInitAsync.call(CC.World, scene, opts);
        build(scene);
        return result;
      };
    }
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
    AERODROME: AERODROME,
    OUTER_SHELF: OUTER_SHELF,
    BULKHEAD_ARC: BULKHEAD_ARC,
    OIL_RIG_SPOTS: OIL_RIG_SPOTS,
    SMALL_HILLS: SMALL_HILLS,
    PERIMETER_ROAD: PERIMETER_ROAD,
    PERIMETER_ROADS: PERIMETER_ROADS,
    TUNNEL_PORTALS: TUNNEL_PORTALS,
    AERODROME_CLEAR: AERODROME_CLEAR,
    roads: ISLAND_ROADS,
    militaryVehicles: MILITARY_VEHICLES,
    dataCenters: DATA_CENTERS,
    signs: SIGNS,
    onIsland: onIsland,
    outerShelfWaterAt: outerShelfWaterAt,
    isLowerLevel: isLowerLevel,
    inAerodromeClearZone: inAerodromeClearZone,
    inTunnelPortalClearZone: inTunnelPortalClearZone,
    islandHeight: baseIslandHeight,
    // Ground-level island surface. The raised drone airstrip deck is exposed
    // separately so ground traffic can pass underneath it on both roads.
    heightAt: function (x, z) { return baseIslandHeight(x, z); },
    groundHeightAt: baseIslandHeight,
    airstripTopAt: airstripTopAt,
    tunnelGroundAt: tunnelGroundAt,
    build: build,
    applyPatch: applyPatch,
    smuggle: function () { return SMUGGLE; },
    smuggleUpdate: updateSmugglingRun
  };
  CC.tunnelGroundAt = tunnelGroundAt;
})();
