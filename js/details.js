/* Coastal Cruise - road markings, traffic furniture, signage, marina and scenery.
   Everything is generated at startup from the same baked road/coast data the
   rest of the game uses, so it works offline from file:// as well as http://. */
(function () {
  'use strict';

  const CC = window.CC;
  const C = CC.C, U = CC.util;
  const Details = (CC.Details = {
    trafficSignals: 0,
    stopSigns: 0,
    speedSigns: 0,
    streetSigns: 0,
    directionSigns: 0,
    billboards: 0,
    businesses: 0,
    businessFences: 0,
    businessFrontFencesSkipped: 0,
    businessSites: [],
    communitySites: 0,
    communitySiteNames: [],
    airport: false,
    airportHelis: 0,
    militaryOutpost: false,
    outpostPos: null,
    controlTower: false,
    radarDishes: 0,
    runwayLights: [],
    runwayLightStations: 0,
    waterTower: false,
    cemetery: false,
    church: false,
    churchGraves: 0,
    spiritualSign: null,
    spiritualSigns: 0,
    spiritualSignDay: -1,
    hospital: false,
    boatyard: false,
    boatyardLift: false,
    boatyardBoats: 0,
    dogPark: false,
    dogParkDogs: [],
    dogParkGates: null,
    dogParkGateSigns: [],
    dogParkFenceHeight: 2.44,
    saltyPawsSign: null,
    powerStation: false,
    powerTowers: 0,
    powerTransformers: 0,
    cellTowers: 0,
    satelliteSite: false,
    satelliteDishes: 0,
    airDefense: false,
    aaLaunchers: 0,
    aaVisuals: null,
    abcLiquorSign: null,
    walmart: false,
    walmartStalls: 0,
    walmartPoles: 0,
    walmartSecurityCameras: 0,
    walmartLights: [],
    nuclearPlant: false,
    riverPylons: 0,
    walkingStream: false,
    walkingStreamHomes: 0,
    beaconSeafood: false,
    realty: false,
    realtyName: '',
    realtyPhone: '',
    realtySign: null,
    realtyVehicles: 0,
    seawatchSigns: [],
    forSaleSigns: 0,
    motel: false,
    motelSigns: 0,
    motelSpots: [],
    noTellMotelRoadsideSign: null,
    noTellMotelRooftopSign: null,
    busStops: [],
    busStopSigns: 0,
    busStopShelters: 0,
    waveTransitSigns: [],
    riverDocks: 0,
    fishingBoats: 0,
    floatingBodies: [],
    marshReeds: 0,
    ponds: [],
    pondWater: 0,
    pondGrass: 0,
    mailboxes: 0,
    mailboxLabels: 0,
    deliveryAddresses: [],
    foodPickupSites: [],
    nightlifeSpots: [],
    businessCrowdSpots: [],
    beaconDockSpots: [],
    beaconCustomerSpot: null,
    beaconLotParkSpots: [],
    clubParkingSpots: [],
    clubEntranceSpots: [],
    massageParkingSpots: [],
    hotelParkingSpots: [],
    liquorParkingSpots: [],
    parkingLotLamps: 0,
    parkingLotCameras: 0,
    parkingLotLights: [],
    parkingLampPoolMat: null,
    streetLamps: 0,
    streetLampPools: 0,
    streetLampPoolMat: null,
    streetLampPoolMesh: null,
    telephonePoles: 0,
    telephonePolesSkipped: 0,
    telephonePolesCrossingRoads: 0,
    polesRemoved: 0,
    crosswalks: 0,
    guardRails: 0,
    extraTrees: 0,
    billboardTrees: 0,
    billboardBushes: 0,
    bushes: 0,
    shrubs: 0,
    grassTufts: 0,
    flowers: 0,
    parkedVehicles: 0,
    driveways: 0,
    homeWindows: 0,
    homeLitHomes: 0,
    homeLitWindows: 0,
    homePorchLights: 0,
    homeFences: 0,
    fencesRemoved: 0,
    homeFlowers: 0,
    homePools: 0,
    homeGazebos: 0,
    homeGardens: 0,
    homeBoatTrailers: 0,
    homeCampers: 0,
    safeHouses: [],
    surfacePatches: [],
    dunes: 0,
    seaGrass: 0,
    weeds: 0,
    denseTrees: 0,
    forestTrails: 0,
    trailhead: false,
    fastFood: false,
    beachGoers: 0,
    beachWavePeople: [],
    beachBalls: [],
    seaLife: [],
    waterWaves: false,
    park: false,
    parkFields: 0,
    parkSkatePark: false,
    parkSkateboardPark: false,
    parkJungleGym: false,
    farm: false,
    cropRows: 0,
    farmAnimals: [],
    windmillBlades: null,
    boardwalk: false,
    boardwalkShops: 0,
    boardwalkWorkers: 0,
    boardwalkWorkerAnchors: [],
    boardwalkDeckOffset: 1.07,
    boardwalkPath: null,
    surfShackRailing: 0,
    arcadeMachines: 0,
    foodVendors: 0,
    pier: false,
    pierRect: null,
    pierLength: 0,
    pierDeckY: 0,
    jetties: 0,
    fishermen: 0,
    fishingBobbers: [],
    dolphins: [],
    amusementRides: 0,
    amusementSignText: '',
    amusementVendorNames: [],
    rideStations: [],
    rideSeats: { ferris: [], coaster: [], carousel: [] },
    rideBulbMats: [],
    carouselHorses: [],
    ferrisRiders: [],
    coasterRiders: [],
    coasterPhase: 0,
    ferrisWheel: null,
    carousel: null,
    coasterCurve: null,
    coasterCars: [],
    clubNeon: [],
    gasStation: false,
    luckyStopSign: null,
    secondAmendmentSign: null,
    secondAmendmentRoadsideSign: null,
    gunStoreConnector: null,
    happyEndingsSign: null,
    happyEndingsStorefrontSign: null,
    seasideDinerSign: null,
    seasideDinerPoleSign: null,
    pawnShopSigns: null,
    northCarolinaPortsSign: null,
    jointAirBaseSign: null,
    chinesePortSign: null,
    postOfficeSign: null,
    marina: null,
    junctions: [],
    junctionAprons: 0,
    signals: [],
    signalStates: ['green', 'red']
  });
  const rng = CC.rng(20261120);
  const tmpMat = {};

  // World-space walkable/drivable surfaces registered during Details build
  // (piers, boardwalk, docks, etc.). World.rebuildSurfacePatches consumes these
  // together with every userData.paved pad mesh.
  function addSurfacePatchRect(cx, cz, hw, hd, topY, yaw) {
    Details.surfacePatches.push({ cx: cx, cz: cz, hw: hw, hd: hd, topY: topY, yaw: yaw || 0 });
  }
  // Collect static scenery cars for the final Box3 flush-grounding pass.
  function registerStaticCar(group) {
    if (!group) return group;
    (CC.staticParkedCars = CC.staticParkedCars || []).push(group);
    return group;
  }

  function attachStaticCarModel(group, modelId, target) {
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

  /* Shared pixel textures for the approved Beacon harbor look. They are drawn
     once from the same recipes as intro-cutscene.html, so the fish house, every
     pier/jetty and the tin roofs use the exact chunky wood/tin/window palette
     from the video. Nearest filtering keeps the PSX look at file:// too. */
  const pixelTexCache = {};
  function pixelTexture(key, w, h, paint) {
    if (pixelTexCache[key]) return pixelTexCache[key];
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    paint(c.getContext('2d'), w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    pixelTexCache[key] = tex;
    return tex;
  }
  function pixelRand(seed) {
    let s = seed >>> 0;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  function harborWoodTexture() {
    return pixelTexture('harborWood', 64, 64, function (g, w, h) {
      g.fillStyle = '#6d5138'; g.fillRect(0, 0, w, h);
      const r = pixelRand(23);
      for (let y = 0; y < h; y += 8) {
        g.fillStyle = y % 16 === 0 ? '#5a402c' : '#7a5a3d';
        g.fillRect(0, y, w, 7);
        for (let i = 0; i < 8; i++) {
          g.fillStyle = 'rgba(30,20,12,0.35)';
          g.fillRect((r() * w) | 0, y + 1 + ((r() * 5) | 0), 1 + ((r() * 6) | 0), 1);
        }
      }
    });
  }
  function harborTinTexture() {
    return pixelTexture('harborTin', 64, 64, function (g, w, h) {
      for (let x = 0; x < w; x += 4) {
        g.fillStyle = x % 8 === 0 ? '#8e9294' : '#666c70';
        g.fillRect(x, 0, 4, h);
      }
      const r = pixelRand(11);
      for (let i = 0; i < 30; i++) {
        g.fillStyle = 'rgba(120,70,40,0.25)';
        g.fillRect((r() * w) | 0, (r() * h) | 0, 2 + ((r() * 4) | 0), 2);
      }
    });
  }
  function harborWindowTexture() {
    return pixelTexture('harborWindow', 32, 32, function (g, w, h) {
      g.fillStyle = '#3a2410'; g.fillRect(0, 0, w, h);
      for (let y = 2; y < h; y += 8) for (let x = 2; x < w; x += 8) {
        g.fillStyle = (x + y) % 16 === 4 ? '#ffcf72' : '#f39c3c';
        g.fillRect(x, y, 6, 6);
      }
    });
  }

  const CLS = { WATER: 1, GRASS: 2, ROAD: 3, BUILDING: 4, SAND: 5, FOREST: 6, MARSH: 7 };

  const plainMatCache = {};
  function mat(color, opts) {
    // Shared flat Lambert cache for the common no-options case (static
    // scenery). Callers with custom opts still get a fresh material.
    const plain = !opts || !Object.keys(opts).length;
    if (plain && plainMatCache[color]) return plainMatCache[color];
    opts = opts || {};
    if (!opts.map && CC.TextureGenerator && CC.TextureGenerator.surfaceGrain) {
      opts.map = CC.TextureGenerator.surfaceGrain();
    }
    const m = new THREE.MeshLambertMaterial(Object.assign({ color, flatShading: true }, opts));
    if (plain) plainMatCache[color] = m;
    return m;
  }
  // Park/forest tree materials sway with the shared storm wind uniforms.
  const TREE_MATS = { extraTrunk: 1, extraPine: 1, extraBroad: 1, parkCrown: 1 };
  function getMat(key, color, opts) {
    if (!tmpMat[key]) {
      tmpMat[key] = mat(color, opts);
      tmpMat[key].name = key;
      if (TREE_MATS[key] && CC.windifyMaterial) CC.windifyMaterial(tmpMat[key]);
    }
    return tmpMat[key];
  }
  // Gritty facade with baked lower-wall AO and emissive window grid.
  // World-wide InstancedMeshes are never frustum-culled because their bounds
  // cover the whole map. Bake them into 160 m tiles so the renderer only
  // submits the tiles actually in view.
  const SCATTER_TILE = 100000; // single InstancedMesh per material; Batcher.cullInstances culls per instance
  function tiledInstances(scene, geo, material, spots, place, colors, shadows) {
    if (!spots.length) return null;
    const scratch = new THREE.Object3D();
    const tint = new THREE.Color();
    const buckets = new Map();
    const pickColor = typeof colors === 'function' ? colors :
      colors ? function (s) { return colors[Math.floor(rng() * colors.length)]; } : null;
    for (let i = 0; i < spots.length; i++) {
      place(scratch, spots[i]);
      scratch.updateMatrix();
      const m = scratch.matrix.elements;
      const key = Math.floor(m[12] / SCATTER_TILE) + '|' + Math.floor(m[14] / SCATTER_TILE);
      let bucket = buckets.get(key);
      if (!bucket) { bucket = []; buckets.set(key, bucket); }
      bucket.push({
        matrix: scratch.matrix.clone(),
        color: pickColor ? pickColor(spots[i]) : null
      });
    }
    const first = [];
    buckets.forEach(function (bucket) {
      const mesh = new THREE.InstancedMesh(geo, material, bucket.length);
      for (let i = 0; i < bucket.length; i++) {
        mesh.setMatrixAt(i, bucket[i].matrix);
        if (colors && bucket[i].color != null) mesh.setColorAt(i, tint.setHex(bucket[i].color));
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.castShadow = !!shadows;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      scene.add(mesh);
      if (!first.length) first.push(mesh);
    });
    return first[0] || null;
  }
  function facadeMat(color, style) {
    return CC.TextureGenerator
      ? CC.TextureGenerator.facadeMaterial(color, style)
      : getMat('facade' + (style || '') + color, color);
  }
  // Shared immutable primitives. StaticBatcher reads geometry but never
  // mutates a source, so repeated props can reuse one buffer per size.
  const boxGeoCache = Object.create(null);
  const cylGeoCache = Object.create(null);

  function box(w, h, d, material, x, y, z) {
    const key = w + '|' + h + '|' + d;
    const geo = boxGeoCache[key] || (boxGeoCache[key] = new THREE.BoxGeometry(w, h, d));
    const m = new THREE.Mesh(geo, material);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  function cylinder(rt, rb, h, segs, material, x, y, z) {
    const key = rt + '|' + rb + '|' + h + '|' + segs;
    const geo = cylGeoCache[key] || (cylGeoCache[key] = new THREE.CylinderGeometry(rt, rb, h, segs));
    const m = new THREE.Mesh(geo, material);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  function isGreen(x, z) {
    if (CC.World.imageMode && CC.ImageMap && CC.ImageMap.classify) {
      const c = CC.ImageMap.classify(x, z);
      return c === CLS.GRASS || c === CLS.FOREST;
    }
    return CC.surfaceAt(x, z) === 'grass';
  }
  function isRoad(x, z) {
    if (CC.inGoldenDragonLoopInterior && CC.inGoldenDragonLoopInterior(x, z, 0.1)) return true;
    if (CC.World.imageMode && CC.ImageMap && CC.ImageMap.classify) {
      if (CC.ImageMap.classify(x, z) === CLS.ROAD) return true;
    }
    // Include the rendered shoulder plus a small safety margin.
    return CC.roadClearance ? CC.roadClearance(x, z, 0) < 0.8 : false;
  }
  function dry(x, z) {
    if (CC.coast.onBridge && CC.coast.onBridge(x, z, 0)) return false;
    if (CC.coast.inMarsh && CC.coast.inMarsh(x, z)) return false;
    return !CC.coast.isWater(x, z) && CC.coast.distanceToWater(x, z) > 1.5;
  }
  // Like dry(), but marsh grass counts as buildable roadside ground (used for
  // the river-port T junction, which sits inside the river's marsh band).
  function dryRoadside(x, z) {
    if (CC.coast.onBridge && CC.coast.onBridge(x, z, 0)) return false;
    return !CC.coast.isWater(x, z) && CC.coast.distanceToWater(x, z) > 1.5;
  }
  // A prop sampled beside one road can still land on a crossing street. Nudge
  // it outward to the first dry spot that clears every road surface, so poles
  // never stick up through the asphalt at intersections.
  function clearRoadside(x, z, minClear, allowMarsh) {
    minClear = minClear == null ? 1.2 : minClear;
    if (!CC.roadClearance) return { x: x, z: z };
    if (CC.roadClearance(x, z, 0.3) >= minClear) return { x: x, z: z };
    const dryFn = allowMarsh ? dryRoadside : dry;
    for (let ring = 1; ring <= 14; ring++) {
      const radius = ring * 0.8;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const nx = x + Math.cos(a) * radius, nz = z + Math.sin(a) * radius;
        if (!dryFn(nx, nz)) continue;
        if (CC.roadClearance(nx, nz, 0.3) >= minClear) return { x: nx, z: nz };
      }
    }
    return null;
  }
  // Place a pole/sign a minimum distance outside the nearest asphalt edge
  // (not just outside the 1.8 m painted shoulder). Nudges outward in a small
  // spiral so signs never end up standing in the middle of a road or another
  // road's pavement where two streets converge.
  function placeRoadsideSpot(x, z, outside, allowMarsh) {
    const want = outside == null ? 1.0 : outside;
    const minClear = want - 1.8;
    const dryFn = allowMarsh ? dryRoadside : dry;
    if (!CC.roadClearance) return dryFn(x, z) ? { x: x, z: z } : null;
    if (dryFn(x, z) && CC.roadClearance(x, z, 0) >= minClear) return { x: x, z: z };
    for (let ring = 1; ring <= 28; ring++) {
      const radius = ring * 0.45;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const nx = x + Math.cos(a) * radius, nz = z + Math.sin(a) * radius;
        if (!dryFn(nx, nz)) continue;
        if (CC.roadClearance(nx, nz, 0) >= minClear) return { x: nx, z: nz };
      }
    }
    return null;
  }
  // Tag vertical roadside props so the final audit can remove the whole prop
  // (post, arm, sign head and glow together) instead of leaving floating bits.
  function markRoadside(g, kind) {
    g.name = 'roadside-' + kind;
    g.userData.roadside = true;
    g.userData.roadsideKind = kind;
    return g;
  }
  let playZoneCache = null, treeSkipZoneCache = null;
  function playZones() {
    if (!playZoneCache) {
      playZoneCache = Object.freeze(
        ['park', 'farm', 'boardwalk', 'amusement', 'pier', 'gas', 'fastfood', 'trailhead']
          .concat(CC.serviceZoneNames ? CC.serviceZoneNames() : []));
    }
    return playZoneCache;
  }
  function treeSkipZones() {
    if (!treeSkipZoneCache) {
      treeSkipZoneCache = Object.freeze(
        ['park', 'farm', 'boardwalk', 'amusement', 'pier', 'gas', 'fastfood']
          .concat(CC.serviceZoneNames ? CC.serviceZoneNames() : []));
    }
    return treeSkipZoneCache;
  }
  function inPlayZone(x, z) {
    const IM = CC.ImageMap;
    if (!IM || !IM.inZone) return false;
    if (CC.inBoardwalkApproachClear && CC.inBoardwalkApproachClear(x, z, 1)) return true;
    return playZones().some(function (name) {
      return IM.inZone(x, z, name);
    });
  }

  /* ---------- flat painted road lines (batched into one buffer) ---------- */
  function buffer() { return { pos: [], idx: [] }; }

  function quad(buf, a, b, c, d) {
    const i = buf.pos.length / 3;
    buf.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    buf.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    if (buf.uv) {
      // World-space tiling so textured ground patches (lots/aprons) match the
      // 8 m road texture scale instead of stretching one tile per quad.
      buf.uv.push(a[0] / 8, a[2] / 8, b[0] / 8, b[2] / 8,
        c[0] / 8, c[2] / 8, d[0] / 8, d[2] / 8);
    }
  }

  // A rectangle aligned with the road; offset is measured along the right normal.
  // Sample a road along its filleted render path (the same contour as the
  // pavement ribbon and guardrails) so painted lines hug the road through
  // bends instead of cutting corners on the raw polyline.
  function roadPathCum(road) {
    const path = CC.roadFilletPath ? CC.roadFilletPath(road) : null;
    if (!path || path.length < 2) return null;
    if (!road._fillPathSrc || road._fillPathSrc !== path) {
      const cum = [0];
      for (let i = 1; i < path.length; i++) {
        cum.push(cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
      }
      road._fillCum = cum;
      road._fillPathSrc = path;
    }
    return { path: path, cum: road._fillCum, len: road._fillCum[road._fillCum.length - 1] };
  }
  function roadPathLength(road) {
    const r = roadPathCum(road);
    return r ? r.len : road._length;
  }
  function roadPathSample(road, s) {
    const r = roadPathCum(road);
    if (!r) return CC.sampleRoad(road, s);
    const path = r.path, cum = r.cum;
    s = Math.max(0, Math.min(r.len, s));
    let lo = 0, hi = cum.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= s) lo = mid; else hi = mid;
    }
    const a = path[lo], b = path[Math.min(path.length - 1, lo + 1)];
    const segLen = (cum[Math.min(cum.length - 1, lo + 1)] - cum[lo]) || 1;
    const t = (s - cum[lo]) / segLen;
    const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
    const pa = path[Math.max(0, lo - 1)], pb = path[Math.min(path.length - 1, lo + 2)];
    let dx = pb[0] - pa[0], dz = pb[1] - pa[1];
    const l = Math.hypot(dx, dz) || 1;
    return { x: x, z: z, dx: dx / l, dz: dz / l };
  }

  function roadRect(buf, road, s0, s1, offset, halfWidth, lift) {
    const p0 = roadPathSample(road, s0), p1 = roadPathSample(road, s1);
    const n0x = p0.dz, n0z = -p0.dx, n1x = p1.dz, n1z = -p1.dx;
    const ax = p0.x + n0x * (offset - halfWidth), az = p0.z + n0z * (offset - halfWidth);
    const bx = p0.x + n0x * (offset + halfWidth), bz = p0.z + n0z * (offset + halfWidth);
    const cx = p1.x + n1x * (offset + halfWidth), cz = p1.z + n1z * (offset + halfWidth);
    const dx = p1.x + n1x * (offset - halfWidth), dz = p1.z + n1z * (offset - halfWidth);
    const h = function (x, z) {
      return CC.roadSurfaceHeightAt ? CC.roadSurfaceHeightAt(x, z, road) : CC.heightAt(x, z);
    };
    quad(buf,
      [ax, h(ax, az) + lift, az],
      [bx, h(bx, bz) + lift, bz],
      [cx, h(cx, cz) + lift, cz],
      [dx, h(dx, dz) + lift, dz]);
  }

  function commitBuffer(scene, buf, color) {
    if (!buf.pos.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
    if (buf.uv && buf.uv.length) geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
    geo.setIndex(buf.idx);
    geo.computeVertexNormals();
    const material = buf.material || getMat('paint' + color, color, {
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = false;
    mesh.castShadow = false;
    mesh.renderOrder = 2; // painted on top of the textured asphalt ribbon
    scene.add(mesh);
    return mesh;
  }

  // A tiny tileable grit texture gives the woodland path a dirt surface rather
  // than a flat brown ribbon. UVs run along the path so the speckles repeat.
  let dirtTrailTex = null;
  function dirtTrailTexture() {
    if (dirtTrailTex) return dirtTrailTex;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#9b7a50'; g.fillRect(0, 0, 64, 64);
    const er = CC.rng(41417);
    for (let i = 0; i < 900; i++) {
      const v = Math.floor(U.randRange(er, 92, 178));
      g.fillStyle = 'rgba(' + v + ',' + Math.floor(v * 0.82) + ',' + Math.floor(v * 0.55) + ',0.55)';
      g.fillRect(er() * 64, er() * 64, er() < 0.15 ? 2 : 1, 1);
    }
    for (let i = 0; i < 28; i++) {
      g.fillStyle = er() < 0.5 ? 'rgba(210,194,158,0.32)' : 'rgba(68,52,36,0.28)';
      g.beginPath(); g.arc(er() * 64, er() * 64, U.randRange(er, 0.7, 2.2), 0, 6.28); g.fill();
    }
    dirtTrailTex = new THREE.CanvasTexture(c);
    dirtTrailTex.wrapS = dirtTrailTex.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) dirtTrailTex.colorSpace = THREE.SRGBColorSpace;
    return dirtTrailTex;
  }

  let brickTrailTex = null;
  function brickTrailTexture() {
    if (brickTrailTex) return brickTrailTex;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#8a6250'; g.fillRect(0, 0, 128, 128);
    const er = CC.rng(27182);
    const bw = 32, bh = 16;
    for (let row = 0; row < 9; row++) {
      const offset = row % 2 ? bw * 0.5 : 0;
      for (let x = -bw; x < 128 + bw; x += bw) {
        const shade = Math.floor((er() - 0.5) * 26);
        const r = U.clamp(168 + shade, 110, 210);
        const gv = U.clamp(112 + shade, 70, 155);
        const b = U.clamp(88 + shade * 0.8, 55, 130);
        g.fillStyle = 'rgb(' + r + ',' + gv + ',' + b + ')';
        g.fillRect(x + offset + 1, row * bh + 1, bw - 2, bh - 2);
        if (er() < 0.25) {
          g.fillStyle = 'rgba(60,40,30,0.12)';
          g.fillRect(x + offset + 2, row * bh + 2, bw - 4, bh - 4);
        }
      }
    }
    for (let i = 0; i < 500; i++) {
      const v = Math.floor(U.randRange(er, 80, 180));
      g.fillStyle = 'rgba(' + v + ',' + Math.floor(v * 0.75) + ',' + Math.floor(v * 0.55) + ',0.18)';
      g.fillRect(er() * 128, er() * 128, 1, 1);
    }
    brickTrailTex = new THREE.CanvasTexture(c);
    brickTrailTex.wrapS = brickTrailTex.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) brickTrailTex.colorSpace = THREE.SRGBColorSpace;
    return brickTrailTex;
  }
  function quadUV(buf, a, b, c, d, u0, u1) {
    const i = buf.pos.length / 3;
    buf.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    buf.uv.push(u0, 0, u0, 1, u1, 1, u1, 0);
    buf.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  // Atlas version of quadUV: v coordinates are supplied so many unique labels
  // can share one canvas texture and one draw call.
  function quadUVAtlas(buf, a, b, c, d, u0, u1, v0, v1) {
    const i = buf.pos.length / 3;
    buf.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    buf.uv.push(u0, v0, u0, v1, u1, v1, u1, v0);
    buf.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  function commitTrailBuffer(scene, buf, tex) {
    if (!buf.pos.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
    geo.setIndex(buf.idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({
      map: tex || dirtTrailTexture(), side: THREE.DoubleSide
    }));
    mesh.receiveShadow = true;
    mesh.renderOrder = 2;
    scene.add(mesh);
  }

  /* ---------- junctions ---------- */
  function segmentCross(a, b) {
    const dx = a.bx - a.ax, dz = a.bz - a.az;
    const ex = b.bx - b.ax, ez = b.bz - b.az;
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-5) return null;
    const ox = b.ax - a.ax, oz = b.az - a.az;
    const t = (ox * ez - oz * ex) / den;
    const u = (ox * dz - oz * dx) / den;
    // Baked roads meet exactly at shared endpoints - those are real junctions.
    if (t < -0.01 || t > 1.01 || u < -0.01 || u > 1.01) return null;
    return { x: a.ax + dx * t, z: a.az + dz * t, t: t, u: u };
  }

  function armFor(seg, t) {
    const road = CC.roadDefs[seg.roadIndex];
    const s = U.clamp((road._cum ? road._cum[seg.segIndex] : 0) + t * seg.len, 0, road._length);
    return {
      road: road, roadIndex: seg.roadIndex, seg: seg, s: s,
      width: seg.width, dx: seg.dx, dz: seg.dz
    };
  }

  function findJunctions() {
    const segs = CC.roadSegments.filter(function (s) {
      return s.type === 'paved' && s.len > 0.5;
    });
    // Two aligned road pieces that simply continue into one another (e.g.
    // Main Street -> bridge ramp -> extension) are not crossroads: they must
    // not get zebra crossings, stop signs or signals laid across the ramp.
    function isRoadContinuation(a, ta, b, tb) {
      const aEnd = Math.abs(ta) < 0.02 || Math.abs(ta - 1) < 0.02;
      const bEnd = Math.abs(tb) < 0.02 || Math.abs(tb - 1) < 0.02;
      if (!aEnd || !bEnd) return false;
      if (Math.abs((a.width || 0) - (b.width || 0)) > 1.5) return false;
      const dot = a.dx * b.dx + a.dz * b.dz;
      return Math.abs(dot) > 0.97;
    }
    const raw = [];
    for (let i = 0; i < segs.length; i++) {
      for (let j = i + 1; j < segs.length; j++) {
        if (segs[i].roadIndex === segs[j].roadIndex) continue;
        const hit = segmentCross(segs[i], segs[j]);
        if (!hit) continue;
        if (isRoadContinuation(segs[i], hit.t, segs[j], hit.u)) continue;
        // A road passing under an elevated bridge shares plan coordinates but
        // is not a grade junction: keep crosswalks/signals/centre gaps off it.
        if (CC.UNDERPASS && CC.UNDERPASS.roadIndex >= 0 && CC.inUnderpassZone && CC.inUnderpassZone(hit.x, hit.z) &&
            (segs[i].roadIndex === CC.UNDERPASS.roadIndex || segs[j].roadIndex === CC.UNDERPASS.roadIndex)) continue;
        raw.push({
          x: hit.x, z: hit.z,
          arms: [armFor(segs[i], hit.t), armFor(segs[j], hit.u)]
        });
      }
    }
    // Group nearby hits so a four-way crossing is one junction with four approaches.
    const groups = [];
    raw.forEach(function (h) {
      let g = null;
      for (let i = 0; i < groups.length; i++) {
        if (U.distance2D(h.x, h.z, groups[i].x, groups[i].z) < 14) { g = groups[i]; break; }
      }
      if (!g) { g = { x: h.x, z: h.z, arms: [] }; groups.push(g); }
      h.arms.forEach(function (arm) {
        const seen = g.arms.some(function (a) {
          return a.roadIndex === arm.roadIndex && Math.abs(a.s - arm.s) < 12;
        });
        if (!seen) g.arms.push(arm);
      });
    });
    return groups.filter(function (g) { return g.arms.length >= 2; });
  }

  // Two roads that both terminate here and meet at a narrow angle form the
  // hairpin in the north woods. They get no zebra crossing and a guard rail.
  function sharpTerminalJunctions(junctions) {
    return junctions.filter(function (j) {
      if (j.arms.length !== 2) return false;
      const dirs = j.arms.map(function (arm) {
        const d = arm.s < arm.road._length * 0.5 ? 4 : -4;
        const p = CC.sampleRoad(arm.road, U.clamp(arm.s + d, 0, arm.road._length));
        const vx = j.x - p.x, vz = j.z - p.z, len = Math.hypot(vx, vz) || 1;
        return { x: vx / len, z: vz / len, end: Math.min(arm.s, arm.road._length - arm.s) };
      });
      return dirs.every(function (d) { return d.end < 8; }) &&
        (dirs[0].x * dirs[1].x + dirs[0].z * dirs[1].z) > Math.cos(50 * Math.PI / 180);
    });
  }

  /* ---------- paved junction aprons ----------
     Where a causeway-textured road (gravel deck with baked yellow edge
     lines) meets regular town asphalt, its ribbon used to end in a raw flat
     cut across the middle of the intersection. Drop a clean plain-asphalt
     apron over the junction core instead: a rounded centre with short
     straight mouths along each approach. The gravel road's yellow lines and
     texture now terminate neatly at the apron edge, and the town roads flow
     into one continuous paved surface. */
  const JUNCTION_APRON = {
    radius: 7.5,
    cutoff: 9.2,
    mouthGap: 0.8,
    lift: 0.05,
    shoulderPad: 1.8
  };
  let junctionApronMat = null;
  function junctionApronMaterial() {
    if (junctionApronMat) return junctionApronMat;
    const tex = CC.TextureGenerator ? CC.TextureGenerator.asphaltPlain() : null;
    junctionApronMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: tex, roughness: 0.96, metalness: 0,
      side: THREE.DoubleSide
    });
    junctionApronMat.name = 'junctionApron';
    junctionApronMat.polygonOffset = true;
    junctionApronMat.polygonOffsetFactor = -3;
    junctionApronMat.polygonOffsetUnits = -3;
    return junctionApronMat;
  }
  // Shared asphalt surface for parking lots and driveways. Uses the same
  // procedural worn-asphalt texture as the paved road ribbons (plain variant
  // without the dashed centre line) so every lot in town reads as one surface.
  let asphaltLotMat = null;
  function asphaltLotMaterial() {
    if (asphaltLotMat) return asphaltLotMat;
    const tex = CC.TextureGenerator ? CC.TextureGenerator.asphaltPlain() : null;
    asphaltLotMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: tex, roughness: 0.96, metalness: 0,
      side: THREE.DoubleSide, polygonOffset: true,
      polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    asphaltLotMat.name = 'asphaltParkingLot';
    return asphaltLotMat;
  }
  // Shared roadway-asphalt surface for airbase runways. Same worn aggregate
  // texture as the paved road ribbons/lots (plain variant so it does not
  // stamp a yellow road centreline over the runway markings).
  let roadwayAsphaltMat = null;
  function roadwayAsphaltMaterial() {
    if (roadwayAsphaltMat) return roadwayAsphaltMat;
    const tex = CC.TextureGenerator ? CC.TextureGenerator.asphaltPlain() : null;
    roadwayAsphaltMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: tex, roughness: 0.96, metalness: 0,
      side: THREE.DoubleSide
    });
    roadwayAsphaltMat.name = 'roadwayAsphalt';
    return roadwayAsphaltMat;
  }
  // Map a geometry's UVs to world-scale 8 m asphalt tiles (same density as
  // the road/lot textures) without mutating the shared canvas texture.
  function tileAsphaltUV(geo, tile) {
    const t = tile || 8;
    const pos = geo.attributes.position;
    let uv = geo.attributes.uv;
    if (!uv) {
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.count * 2), 2));
      uv = geo.attributes.uv;
    }
    const norm = geo.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const nx = norm ? Math.abs(norm.getX(i)) : 0;
      const ny = norm ? Math.abs(norm.getY(i)) : 1;
      const nz = norm ? Math.abs(norm.getZ(i)) : 0;
      if (ny >= nx && ny >= nz) uv.setXY(i, z / t, x / t);
      else if (nx >= nz) uv.setXY(i, z / t, y / t);
      else uv.setXY(i, x / t, y / t);
    }
    uv.needsUpdate = true;
    return geo;
  }
  Details.roadwayAsphaltMaterial = roadwayAsphaltMaterial;
  Details.tileAsphaltUV = tileAsphaltUV;
  function apronBaseHeight(x, z) {
    let base = CC.roadSurfaceHeightAt ? CC.roadSurfaceHeightAt(x, z) : CC.heightAt(x, z);
    if (CC.meshGroundHeightAt && !(CC.inUnderpassZone && CC.inUnderpassZone(x, z))) {
      const mg = CC.meshGroundHeightAt(x, z);
      if (mg != null) base = mg + (CC.bridgeLiftAt ? CC.bridgeLiftAt(x, z, mg) : 0);
    }
    return base;
  }
  function junctionApronSpec(junction) {
    const cwDefs = (CC.NortheastExpansion && CC.NortheastExpansion.userCauseways) || [];
    const arms = junction.arms || [];
    let causewayRibbons = 0, asphaltArms = 0;
    arms.forEach(function (arm) {
      const road = arm.road;
      if (!road) return;
      const deck = cwDefs.some(function (c) {
        return c.def === road || (c.def && c.def.name === road.name);
      });
      if (road.causewayTex && !deck) causewayRibbons++;
      else if (!road.causewayTex) asphaltArms++;
    });
    if (!causewayRibbons || !asphaltArms) return null;
    const legs = [];
    arms.forEach(function (arm) {
      const road = arm.road;
      if (!road || !road.points || road.points.length < 2) return;
      const seg = arm.seg;
      let fdx = seg ? seg.dx : arm.dx, fdz = seg ? seg.dz : arm.dz;
      const len = road._length || 0;
      const atStart = arm.s <= 1.0;
      const atEnd = arm.s >= len - 1.0;
      const addLeg = function (ux, uz) {
        const l = Math.hypot(ux, uz) || 1;
        ux /= l; uz /= l;
        // Every road ribbon carries a shoulder skirt 1.8 m wider than its
        // pavement. Cover the full corridor (pavement + shoulder) at each
        // mouth so no dark shoulder strip or raw tan gravel wing pokes out
        // beside the clean asphalt apron. The apron mouth then aligns flush
        // with the shoulder edges.
        legs.push({
          ux: ux, uz: uz,
          ang: Math.atan2(uz, ux),
          halfWidth: (arm.width || road.width || 10) * 0.5 + JUNCTION_APRON.shoulderPad,
          road: road
        });
      };
      if (road.closed || (!atStart && !atEnd)) {
        addLeg(fdx, fdz);
        addLeg(-fdx, -fdz);
      } else if (atStart) {
        addLeg(fdx, fdz);
      } else {
        addLeg(-fdx, -fdz);
      }
    });
    if (legs.length < 2) return null;
    const unique = [];
    legs.forEach(function (leg) {
      const dup = unique.some(function (o) {
        return o.road === leg.road && (o.ux * leg.ux + o.uz * leg.uz) > 0.999;
      });
      if (!dup) unique.push(leg);
    });
    let radius = JUNCTION_APRON.radius;
    unique.forEach(function (leg) {
      if (leg.halfWidth + 0.4 > radius) radius = leg.halfWidth + 0.4;
    });
    const cutoff = Math.max(JUNCTION_APRON.cutoff, radius + 1.2);
    const spec = {
      junction: junction,
      radius: radius,
      cutoff: cutoff,
      legs: unique,
      crosswalkCenter: cutoff + JUNCTION_APRON.mouthGap + 2.1,
      lineGap: cutoff + 0.45
    };
    spec.contains = function (x, z, margin) {
      const m = margin || 0;
      const dx = x - junction.x, dz = z - junction.z;
      const disk = radius + m;
      if (dx * dx + dz * dz <= disk * disk) return true;
      for (let i = 0; i < unique.length; i++) {
        const leg = unique[i];
        const along = dx * leg.ux + dz * leg.uz;
        if (along <= 0 || along > cutoff + m) continue;
        const lat = Math.abs(-dx * leg.uz + dz * leg.ux);
        if (lat <= leg.halfWidth + m) return true;
      }
      return false;
    };
    return spec;
  }

  // Smooth height envelope of the road ribbons near a junction. The apron
  // rides just above this so the underlying ribbons can never poke through,
  // even where a road ribbon chords across the sloped terrain mesh. Each
  // ribbon is reconstructed as path rows (same sampling as World.buildRoads)
  // and extended slightly past its edges/ends before fading to terrain, which
  // keeps the apron surface continuous instead of stepping at ribbon borders.
  function junctionRibbonHeightProbe(scene, junction, spec) {
    const strips = [];
    const scan = spec.cutoff + 8;
    const offs = [-1, -0.6, -0.25, 0.25, 0.6, 1];
    const addStrip = function (road, halfWidth, lift) {
      if (!road || !(halfWidth > 0)) return;
      const path = CC.roadFilletPath ? CC.roadFilletPath(road) : road.points;
      if (!path || path.length < 2) return;
      const stepLen = road._hillExpansion ? 1 : 2;
      const rows = [];
      for (let i = 0; i < path.length - 1; i++) {
        const a = path[i], b = path[i + 1];
        const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / stepLen));
        for (let k = 0; k < steps; k++) {
          const t = k / steps;
          rows.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
      }
      rows.push(path[path.length - 1]);
      let lo = rows.length, hi = -1;
      for (let i = 0; i < rows.length; i++) {
        const p = rows[i];
        if (Math.hypot(p[0] - junction.x, p[1] - junction.z) <= scan + halfWidth + 2) {
          if (i < lo) lo = i;
          if (i > hi) hi = i;
        }
      }
      if (hi < 0) return;
      lo = Math.max(0, lo - 2);
      hi = Math.min(rows.length - 1, hi + 2);
      const lvlHalf = ((road.width || 10) * 0.5) + 0.9;
      const levelAcross = !!road._levelAcross;
      const rowData = [];
      for (let i = lo; i <= hi; i++) {
        const p = rows[i];
        const prev = rows[Math.max(0, i - 1)];
        const next = rows[Math.min(rows.length - 1, i + 1)];
        let dx = next[0] - prev[0], dz = next[1] - prev[1];
        const len = Math.hypot(dx, dz) || 1;
        dx /= len; dz /= len;
        const nx = dz, nz = -dx;
        let yL, yR;
        if (levelAcross) {
          let m = apronBaseHeight(p[0], p[1]);
          for (let q = 0; q < 6; q++) {
            const ofs = offs[q] * lvlHalf;
            const h = apronBaseHeight(p[0] + nx * ofs, p[1] + nz * ofs);
            if (h > m) m = h;
          }
          yL = yR = m + lift;
        } else {
          yL = apronBaseHeight(p[0] + nx * halfWidth, p[1] + nz * halfWidth) + lift;
          yR = apronBaseHeight(p[0] - nx * halfWidth, p[1] - nz * halfWidth) + lift;
        }
        rowData.push({ x: p[0], z: p[1], yL: yL, yR: yR, idx: i });
      }
      const segs = [];
      for (let j = 0; j < rowData.length - 1; j++) {
        const A = rowData[j], B = rowData[j + 1];
        const dx = B.x - A.x, dz = B.z - A.z;
        const len2 = dx * dx + dz * dz;
        if (len2 < 1e-8) continue;
        segs.push({
          ax: A.x, az: A.z, bx: B.x, bz: B.z, dx: dx, dz: dz, len2: len2,
          yL0: A.yL, yR0: A.yR, yL1: B.yL, yR1: B.yR,
          halfWidth: halfWidth,
          first: A.idx === 0, last: B.idx === rows.length - 1
        });
      }
      if (segs.length) strips.push(segs);
    };
    const roads = [];
    (junction.arms || []).forEach(function (arm) {
      const road = arm && arm.road;
      if (road && roads.indexOf(road) === -1) roads.push(road);
    });
    roads.forEach(function (road) {
      const hill = !!road._hillExpansion;
      addStrip(road, (road.width || 10) * 0.5 + (hill ? 0.9 : 0), 0.11);
      addStrip(road, (road.width || 10) * 0.5 + 1.8, 0.05);
    });
    if (!strips.length) return null;
    const PAD = 1.5, FADE = 2.5;
    return function (x, z) {
      const ground = apronBaseHeight(x, z);
      let best = -Infinity;
      for (let s = 0; s < strips.length; s++) {
        const segs = strips[s];
        let bestD2 = Infinity, bg = null, bt = 0, bpx = 0, bpz = 0;
        for (let i = 0; i < segs.length; i++) {
          const g = segs[i];
          let t = ((x - g.ax) * g.dx + (z - g.az) * g.dz) / g.len2;
          if (t < 0) t = 0; else if (t > 1) t = 1;
          const px = g.ax + g.dx * t, pz = g.az + g.dz * t;
          const ex = x - px, ez = z - pz;
          const d2 = ex * ex + ez * ez;
          if (d2 < bestD2) {
            bestD2 = d2; bg = g; bt = t; bpx = px; bpz = pz;
          }
        }
        if (!bg) continue;
        const yL = bg.yL0 + (bg.yL1 - bg.yL0) * bt;
        const yR = bg.yR0 + (bg.yR1 - bg.yR0) * bt;
        const inv = 1 / Math.sqrt(bg.len2);
        const tx = bg.dx * inv, tz = bg.dz * inv;
        const nx = tz, nz = -tx;
        const lat = (x - bpx) * nx + (z - bpz) * nz;
        const absLat = Math.abs(lat);
        const hw = bg.halfWidth;
        const frac = Math.max(-1, Math.min(1, lat / hw));
        const edgeH = ((1 + frac) * 0.5) * yL + ((1 - frac) * 0.5) * yR;
        let distOut = Math.max(0, absLat - hw);
        if (bg.first && bt <= 0) {
          const over = -((x - bg.ax) * tx + (z - bg.az) * tz);
          if (over > distOut) distOut = over;
        } else if (bg.last && bt >= 1) {
          const over = (x - bg.bx) * tx + (z - bg.bz) * tz;
          if (over > distOut) distOut = over;
        }
        let h;
        if (distOut <= PAD) h = edgeH;
        else if (distOut < PAD + FADE) {
          const tt = (distOut - PAD) / FADE;
          const sm = tt * tt * (3 - 2 * tt);
          h = edgeH + (ground - edgeH) * sm;
        } else continue;
        if (h > best) best = h;
      }
      return best;
    };
  }

  function buildJunctionAprons(scene, junctions) {
    let count = 0;
    junctions.forEach(function (junction) {
      const spec = junctionApronSpec(junction);
      if (!spec) return;
      junction._apron = spec;
      count++;
      const R = spec.radius, L = spec.cutoff;
      // Build the union of a central disk and the capped approach corridors as
      // a radial polygon around the junction centre. Key boundary angles keep
      // the straight mouths crisp and the corner arcs smooth.
      const rawAngles = [];
      const N = 192;
      for (let i = 0; i < N; i++) rawAngles.push((i / N) * Math.PI * 2);
      spec.legs.forEach(function (leg) {
        const sideAlong = Math.sqrt(Math.max(0, R * R - leg.halfWidth * leg.halfWidth));
        const aSide = Math.atan2(leg.halfWidth, sideAlong);
        const aCorner = Math.atan2(leg.halfWidth, L);
        [leg.ang, leg.ang + aSide, leg.ang - aSide, leg.ang + aCorner, leg.ang - aCorner]
          .forEach(function (a) {
            rawAngles.push(((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
          });
      });
      rawAngles.sort(function (a, b) { return a - b; });
      const angles = [];
      for (let i = 0; i < rawAngles.length; i++) {
        if (!angles.length || rawAngles[i] - angles[angles.length - 1] > 1e-4) {
          angles.push(rawAngles[i]);
        }
      }
      if (angles.length > 1 && angles[0] + Math.PI * 2 - angles[angles.length - 1] < 1e-4) {
        angles.pop();
      }
      const radiusAt = function (theta) {
        let r = R;
        for (let i = 0; i < spec.legs.length; i++) {
          const leg = spec.legs[i];
          const d = theta - leg.ang;
          const along = Math.cos(d);
          if (along <= 1e-6) continue;
          const aLat = Math.abs(Math.sin(d));
          let exit;
          if (aLat < 1e-7) exit = L;
          else {
            const side = leg.halfWidth / aLat;
            exit = (side * along <= L) ? side : L / along;
          }
          if (exit > r) r = exit;
        }
        return r;
      };
      const radii = angles.map(radiusAt);
      const rings = [0.2, 0.4, 0.6, 0.8, 1];
      const pos = [], uv = [], idx = [];
      const probe = junctionRibbonHeightProbe(scene, junction, spec);
      const apronHeight = function (x, z) {
        let base = apronBaseHeight(x, z);
        if (probe) {
          const ribbon = probe(x, z);
          if (ribbon > base) base = ribbon;
        }
        return base + JUNCTION_APRON.lift;
      };
      pos.push(junction.x, apronHeight(junction.x, junction.z), junction.z);
      uv.push(junction.x / 8, junction.z / 8);
      const n = angles.length;
      for (let ri = 0; ri < rings.length; ri++) {
        const f = rings[ri];
        for (let k = 0; k < n; k++) {
          const a = angles[k];
          const rr = radii[k] * f;
          const x = junction.x + Math.cos(a) * rr;
          const z = junction.z + Math.sin(a) * rr;
          pos.push(x, apronHeight(x, z), z);
          uv.push(x / 8, z / 8);
        }
      }
      const vid = function (ri, k) { return 1 + ri * n + ((k % n) + n) % n; };
      for (let k = 0; k < n; k++) idx.push(0, vid(0, k + 1), vid(0, k));
      for (let ri = 1; ri < rings.length; ri++) {
        for (let k = 0; k < n; k++) {
          const a = vid(ri - 1, k), b = vid(ri - 1, k + 1);
          const c = vid(ri, k), d = vid(ri, k + 1);
          idx.push(a, b, c, b, d, c);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, junctionApronMaterial());
      mesh.name = 'junction-apron';
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      mesh.renderOrder = 1;
      mesh.frustumCulled = false;
      scene.add(mesh);
    });
    Details.junctionAprons = count;
  }

  function buildRoadGaps(junctions, skip) {
    const gaps = CC.roadDefs.map(function () { return []; });
    junctions.forEach(function (j) {
      // A terminal hairpin has no crossing furniture, so the centre lines can
      // run right through it instead of leaving a bare break in the asphalt.
      if (skip && skip.indexOf(j) !== -1) return;
      j.arms.forEach(function (a) {
        const r = j._apron ? j._apron.lineGap : Math.max(5.5, a.width * 0.5 + 1.5);
        gaps[a.roadIndex].push({ s: a.s, r: r });
      });
    });
    return gaps;
  }

  function buildRoadMarkings(scene, junctions) {
    const gaps = buildRoadGaps(junctions, sharpTerminalJunctions(junctions));
    const yellow = buffer();
    const step = 1.6;
    // Spatial index of asphalt segments so edge lines can be trimmed where
    // they would run onto another road's pavement (e.g. the converging
    // South Cul-de-sac / Palm Boulevard wedge, where two yellow edge lines
    // used to cross each other in the middle of the merged roadway).
    const SEG_CELL = 24;
    const paintSegGrid = new Map();
    (CC.roadSegments || []).forEach(function (sg) {
      const pad = sg.width * 0.5 + 0.4;
      const minX = Math.floor((Math.min(sg.ax, sg.bx) - pad) / SEG_CELL);
      const maxX = Math.floor((Math.max(sg.ax, sg.bx) + pad) / SEG_CELL);
      const minZ = Math.floor((Math.min(sg.az, sg.bz) - pad) / SEG_CELL);
      const maxZ = Math.floor((Math.max(sg.az, sg.bz) + pad) / SEG_CELL);
      for (let gx = minX; gx <= maxX; gx++) {
        for (let gz = minZ; gz <= maxZ; gz++) {
          const key = gx + ',' + gz;
          let bucket = paintSegGrid.get(key);
          if (!bucket) { bucket = []; paintSegGrid.set(key, bucket); }
          bucket.push(sg);
        }
      }
    });
    function onOtherPavement(x, z, ownIndex) {
      const bucket = paintSegGrid.get(Math.floor(x / SEG_CELL) + ',' + Math.floor(z / SEG_CELL));
      if (!bucket) return false;
      for (let i = 0; i < bucket.length; i++) {
        const sg = bucket[i];
        if (sg.roadIndex === ownIndex) continue;
        const vx = sg.bx - sg.ax, vz = sg.bz - sg.az;
        const l2 = vx * vx + vz * vz || 1e-6;
        let t = ((x - sg.ax) * vx + (z - sg.az) * vz) / l2;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        const dx = x - (sg.ax + vx * t), dz = z - (sg.az + vz * t);
        const lim = sg.width * 0.5 + 0.22;
        if (dx * dx + dz * dz <= lim * lim) return true;
      }
      return false;
    }
    CC.roadDefs.forEach(function (road, ri) {
      if (road.type !== 'paved') return;
      // Causeway-textured expansion roads already carry their painted yellow
      // shoulder lines in the pavement texture, and their design has no
      // centre line: no overlay markings there (they would double up).
      if (road.causewayTex) return;
      // Town asphalt already has a baked dashed yellow centre line in its
      // texture (which follows the ribbon contour), so only the shoulder
      // lines are painted here to avoid doubled-up yellow centre lines.
      const end = Math.min(road._length, roadPathLength(road)) - 0.02;
      const index = road._index == null ? ri : road._index;
      const blocked = gaps[index] || [];
      for (let s = 0; s < end; s += step) {
        const s1 = Math.min(s + step, end);
        let skip = false;
        for (let i = 0; i < blocked.length; i++) {
          if (s1 > blocked[i].s - blocked[i].r && s < blocked[i].s + blocked[i].r) {
            skip = true; break;
          }
        }
        if (skip) continue;
        // One solid yellow line down each edge of the pavement, following
        // the filleted road contour. Skip segments that overlap another road's
        // pavement so converging roads never draw crossed yellow lines.
        const edge = road.width * 0.5 - 0.7;
        const p0 = roadPathSample(road, s), p1 = roadPathSample(road, s1);
        const pm = roadPathSample(road, (s + s1) * 0.5);
        for (let side = -1; side <= 1; side += 2) {
          const off = side * edge;
          const hit0 = onOtherPavement(p0.x + p0.dz * off, p0.z - p0.dx * off, index);
          if (hit0) continue;
          const hit1 = onOtherPavement(p1.x + p1.dz * off, p1.z - p1.dx * off, index);
          if (hit1) continue;
          const hitm = onOtherPavement(pm.x + pm.dz * off, pm.z - pm.dx * off, index);
          if (hitm) continue;
          roadRect(yellow, road, s, s1, off, 0.08, 0.24);
        }
      }
    });
    commitBuffer(scene, yellow, 0xe4b227);
  }

  // One zebra crossing on a specific approach of a junction.
  function addCrosswalk(buf, arm, sign, centerDist) {
    const d = centerDist != null ? centerDist : arm.width * 0.5 + 3.7;
    const s = arm.s + sign * d;
    if (s < 1 || s > arm.road._length - 1) return false;
    const p = CC.sampleRoad(arm.road, s);
    const dx = p.dx, dz = p.dz, nx = dz, nz = -dx;
    const halfAcross = Math.max(2.2, arm.width * 0.5 - 0.9);
    const halfAlong = 0.26;
    const count = 5, gap = 0.92;
    for (let k = 0; k < count; k++) {
      const along = (k - (count - 1) * 0.5) * gap;
      const px = p.x + dx * along, pz = p.z + dz * along;
      const a = [px - dx * halfAlong - nx * halfAcross, 0, pz - dz * halfAlong - nz * halfAcross];
      const b = [px + dx * halfAlong - nx * halfAcross, 0, pz + dz * halfAlong - nz * halfAcross];
      const c = [px + dx * halfAlong + nx * halfAcross, 0, pz + dz * halfAlong + nz * halfAcross];
      const d2 = [px - dx * halfAlong + nx * halfAcross, 0, pz - dz * halfAlong + nz * halfAcross];
      a[1] = CC.heightAt(a[0], a[2]) + 0.24;
      b[1] = CC.heightAt(b[0], b[2]) + 0.24;
      c[1] = CC.heightAt(c[0], c[2]) + 0.24;
      d2[1] = CC.heightAt(d2[0], d2[2]) + 0.24;
      quad(buf, a, b, c, d2);
    }
    return true;
  }

  /* ---------- canvas-textured signs ---------- */
  const texCache = {};
  // Shrink long sign text until it fits its painted panel. Canvas text does not
  // wrap here, so the large entrance/business/directional signs need this.
  function fitFont(g, text, maxWidth, size, family, weight) {
    family = family || 'Arial';
    weight = weight || 'bold';
    let px = size;
    while (px > 7) {
      g.font = weight + ' ' + px + 'px ' + family;
      if (g.measureText(text).width <= maxWidth) break;
      px -= 2;
    }
    return px;
  }
  function fitText(g, text, x, y, maxWidth, size, family, weight) {
    fitFont(g, text, maxWidth, size, family, weight);
    g.fillText(text, x, y, maxWidth);
  }
  let usFlagTex = null;
  function usFlagTexture() {
    if (usFlagTex) return usFlagTex;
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
        const x = 7 + col * 13 + (row % 2) * 6;
        const y = 6 + row * 10;
        g.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = -Math.PI / 2 + k * Math.PI / 5;
          const r = k % 2 ? 1.5 : 3.2;
          if (k === 0) g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
          else g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        g.closePath(); g.fill();
      }
    }
    usFlagTex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) usFlagTex.colorSpace = THREE.SRGBColorSpace;
    return usFlagTex;
  }

  function signFaceTexture(text, kind) {
    const key = kind + '|' + text;
    if (texCache[key]) return texCache[key];
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 128, 128);
    g.textAlign = 'center'; g.textBaseline = 'middle';

    if (kind === 'stop') {
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = Math.PI / 8 + i * Math.PI / 4;
        const x = 64 + Math.cos(a) * 60, y = 64 + Math.sin(a) * 60;
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
      }
      g.closePath();
      g.fillStyle = '#c62828'; g.fill();
      g.lineWidth = 7; g.strokeStyle = '#f6f4ec'; g.stroke();
      g.fillStyle = '#ffffff'; fitText(g, 'STOP', 64, 66, 108, 29);
    } else if (kind === 'speed') {
      g.fillStyle = '#f7f7f0'; g.fillRect(3, 3, 122, 122);
      g.lineWidth = 8; g.strokeStyle = '#202020'; g.strokeRect(8, 8, 112, 112);
      g.fillStyle = '#202020'; fitText(g, text, 64, 56, 100, 62);
      fitText(g, 'SPEED LIMIT', 64, 106, 108, 12);
    } else if (kind === 'yield') {
      g.beginPath(); g.moveTo(64, 16); g.lineTo(118, 110); g.lineTo(10, 110); g.closePath();
      g.fillStyle = '#ffffff'; g.fill();
      g.lineWidth = 8; g.strokeStyle = '#c62828'; g.stroke();
      g.fillStyle = '#b71c1c'; fitText(g, 'YIELD', 64, 82, 88, 19);
    } else if (kind === 'street') {
      g.fillStyle = '#16603c'; g.fillRect(2, 38, 124, 52);
      g.lineWidth = 4; g.strokeStyle = '#f2f6ee'; g.strokeRect(4, 40, 120, 48);
      g.fillStyle = '#ffffff';
      fitText(g, text, 64, 64, 116, text.length > 13 ? 15 : 19);
    } else if (kind === 'dirRight' || kind === 'dirLeft') {
      g.fillStyle = '#176b45'; g.fillRect(2, 30, 124, 68);
      g.lineWidth = 4; g.strokeStyle = '#f2f6ee'; g.strokeRect(4, 32, 120, 64);
      g.fillStyle = '#ffffff';
      const right = kind === 'dirRight';
      g.beginPath();
      if (right) { g.moveTo(84, 64); g.lineTo(68, 52); g.lineTo(68, 76); }
      else { g.moveTo(44, 64); g.lineTo(60, 52); g.lineTo(60, 76); }
      g.closePath(); g.fill();
      g.textAlign = right ? 'left' : 'right';
      fitText(g, text, right ? 18 : 110, 66, right ? 46 : 50, 16);
    } else if (kind === 'info') {
      g.fillStyle = '#22577a'; g.fillRect(2, 28, 124, 72);
      g.lineWidth = 4; g.strokeStyle = '#eaf3f7'; g.strokeRect(4, 30, 120, 68);
      g.fillStyle = '#ffffff'; fitText(g, text, 64, 64, 116, 17);
    } else if (kind === 'bus') {
      g.fillStyle = '#176b45'; g.fillRect(2, 18, 124, 92);
      g.lineWidth = 5; g.strokeStyle = '#f4f1df'; g.strokeRect(5, 21, 118, 86);
      g.fillStyle = '#f4d35e'; fitText(g, 'bus stop', 64, 64, 110, 25, 'Arial', 'bold');
    } else if (kind === 'portOnly') {
      g.fillStyle = '#f2e6c8'; g.fillRect(2, 18, 124, 92);
      g.lineWidth = 6; g.strokeStyle = '#b02a22'; g.strokeRect(5, 21, 118, 86);
      g.fillStyle = '#1b1b1b';
      fitText(g, 'PORT TRAFFIC', 64, 53, 112, 22, 'Arial', 'bold');
      fitText(g, 'ONLY', 64, 85, 80, 25, 'Arial', 'bold');
    } else {
      g.fillStyle = '#1f6b8c'; g.fillRect(2, 28, 124, 72);
      g.lineWidth = 6; g.strokeStyle = '#e8f2f4'; g.strokeRect(7, 32, 114, 64);
      g.fillStyle = '#ffffff'; fitText(g, text, 64, 66, 108, 21);
    }
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    texCache[key] = tex;
    return tex;
  }

  function faceSize(kind, size) {
    if (kind === 'street') return [size * 2.6, size * 0.62];
    if (kind === 'dirRight' || kind === 'dirLeft' || kind === 'info') return [size * 2.3, size * 0.8];
    if (kind === 'bus') return [size * 2.2, size * 1.0];
    if (kind === 'portOnly') return [size * 2.5, size * 1.12];
    if (kind === 'billboard') return [size, size];
    return [size, size];
  }

  function addRoadSign(scene, x, z, yaw, text, kind, scale) {
    // No street furniture on the portal airbase island or the garden median.
    if (CC.PortalIsland && CC.PortalIsland.onIsland && CC.PortalIsland.onIsland(x, z)) return null;
    if (CC.inGoldenDragonLoopInterior && CC.inGoldenDragonLoopInterior(x, z, 0.05)) return null;
    if (kind === 'street' && CC.createStreetSign) {
      return CC.createStreetSign({
        x: x, z: z, y: CC.heightAt(x, z), rotationY: yaw,
        streetA: text, collider: true, parent: scene
      });
    }
    const size = scale || 1.6;
    const wide = kind === 'street' || kind === 'dirRight' || kind === 'dirLeft' ||
      kind === 'info' || kind === 'bus' || kind === 'portOnly';
    const postH = kind === 'stop' ? 3.1 : wide ? 3.6 : 2.9;
    const g = new THREE.Group();
    g.add(cylinder(0.075, 0.095, postH, 6, getMat('signPost', 0x9aa2a5), 0, postH * 0.5, 0));
    const wh = faceSize(kind, size);
    const faceMat = new THREE.MeshLambertMaterial({
      map: signFaceTexture(text, kind), transparent: true, alphaTest: 0.25
    });
    if (CC.blankBackSignMaterial) CC.blankBackSignMaterial(faceMat);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(wh[0], wh[1]), faceMat);
    face.position.y = postH + wh[1] * 0.42;
    g.add(face);
    g.position.set(x, CC.heightAt(x, z), z);
    g.rotation.y = yaw;
    scene.add(g);
    return g;
  }

  // Two perpendicular name blades on one post at a street corner.
  function addCornerNameSign(scene, x, z, yaw, nameA, nameB) {
    if (CC.PortalIsland && CC.PortalIsland.onIsland && CC.PortalIsland.onIsland(x, z)) return;
    if (CC.inGoldenDragonLoopInterior && CC.inGoldenDragonLoopInterior(x, z, 0.05)) return;
    if (CC.createStreetSign) {
      return CC.createStreetSign({
        x: x, z: z, y: CC.heightAt(x, z), rotationY: yaw,
        streetA: nameA, streetB: nameB, collider: true, parent: scene
      });
    }
    // Legacy fallback only when StreetSigns.js is unavailable.
    const g = new THREE.Group();
    const post = getMat('signPost', 0x9aa2a5);
    g.add(cylinder(0.09, 0.12, 4.0, 6, post, 0, 2.0, 0));
    [
      { text: nameA, ry: 0, y: 3.55 },
      { text: nameB, ry: Math.PI / 2, y: 2.35 }
    ].forEach(function (blade) {
      const bladeMat = new THREE.MeshLambertMaterial({
        map: signFaceTexture(blade.text, 'street'), transparent: true, alphaTest: 0.25
      });
      if (CC.blankBackSignMaterial) CC.blankBackSignMaterial(bladeMat);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.05), bladeMat);
      face.position.y = blade.y;
      face.rotation.y = blade.ry;
      g.add(face);
    });
    g.position.set(x, CC.heightAt(x, z), z);
    g.rotation.y = yaw;
    scene.add(g);
  }

  /* ---------- traffic lights and street lamps ---------- */
  function makeBulbMats() {
    return {
      red: new THREE.MeshStandardMaterial({ color: 0x8b241d, emissive: 0xff2a14, emissiveIntensity: 0.05, flatShading: true }),
      yellow: new THREE.MeshStandardMaterial({ color: 0x8a6d1e, emissive: 0xffc02a, emissiveIntensity: 0.05, flatShading: true }),
      green: new THREE.MeshStandardMaterial({ color: 0x1f6b3b, emissive: 0x2bff70, emissiveIntensity: 0.05, flatShading: true })
    };
  }
  // Axis 2 is the shared drawbridge approach phase.
  const bulbMats = [makeBulbMats(), makeBulbMats(), makeBulbMats()];
  const gateBeaconMat = new THREE.MeshBasicMaterial({ color: 0xffc928 });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff1c9, emissive: 0xffd98a, emissiveIntensity: 0.1, flatShading: true
  });
  const lampGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffe7ad, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  function addTrafficLight(scene, x, z, yaw, axis, signal, allowMarsh) {
    if (CC.PortalIsland && CC.PortalIsland.onIsland && CC.PortalIsland.onIsland(x, z)) return;
    // Keep the signal logic even if no safe roadside spot exists for a mesh.
    if (signal) {
      signal.state = 'red';
      Details.signals.push(signal);
      Details.trafficSignals++;
    }
    const spot = clearRoadside(x, z, 1.2, allowMarsh);
    if (!spot) return;
    x = spot.x; z = spot.z;
    const bulbs = bulbMats[axis];
    const g = markRoadside(new THREE.Group(), 'trafficLight');
    g.add(cylinder(0.13, 0.17, 5.6, 7, getMat('lightPole', 0x5b6366), 0, 2.8, 0));
    g.add(box(0.14, 0.14, 3.3, getMat('lightPole', 0x5b6366), 0, 5.45, 1.6));
    g.add(box(0.82, 2.25, 0.6, getMat('lightBox', 0x1d2326), 0, 4.3, 3.15));
    ['red', 'yellow', 'green'].forEach(function (key, i) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), bulbs[key]);
      bulb.position.set(0, 5.0 - i * 0.7, 3.5);
      g.add(bulb);
      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.3, 0.28, 8, 1, true),
        getMat('visor', 0x161a1c)
      );
      visor.rotation.x = Math.PI / 2;
      visor.position.set(0, 5.0 - i * 0.7, 3.62);
      g.add(visor);
    });
    g.position.set(x, CC.heightAt(x, z), z);
    g.rotation.y = yaw;
    scene.add(g);
  }

  function addStreetLamp(scene, x, z, yaw) {
    const spot = clearRoadside(x, z, 0.3);
    if (!spot) return false;
    x = spot.x; z = spot.z;
    const y = CC.heightAt(x, z);
    const MA = CC.ModelAdapter;
    if (MA && typeof MA.canInstance === 'function' && MA.canInstance('psx_street_lamp') &&
        MA.queueInstance('psx_street_lamp', { x: x, y: y, z: z, rotation: yaw })) {
      Details.sketchfabProps = Details.sketchfabProps || {};
      Details.sketchfabProps.streetlamp = (Details.sketchfabProps.streetlamp || 0) + 1;
      Details.streetLamps++;
      return { x: x, z: z, y: y, yaw: yaw };
    }
    const g = markRoadside(new THREE.Group(), 'streetLamp');
    g.add(cylinder(0.11, 0.16, 6.1, 7, getMat('lampPole', 0x596164), 0, 3.05, 0));
    const arm = box(0.13, 0.13, 2.5, getMat('lampPole', 0x596164), 0, 6.0, 1.2);
    arm.rotation.x = -0.1;
    g.add(arm);
    g.add(box(0.72, 0.2, 1.05, lampMat, 0, 5.82, 2.35));
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.75, 8, 6), lampGlowMat);
    glow.position.set(0, 5.65, 2.35);
    g.add(glow);
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    scene.add(g);
    attachSketchfabProp(g, 'streetlamp', { seed: x.toFixed(1) + '|' + z.toFixed(1) });
    Details.streetLamps++;
    return { x: x, z: z, y: y, yaw: yaw };
  }

  // Warm additive light pool stamped on the carriageway under each street lamp.
  // All pools share one InstancedMesh/material, driven by the night factor.
  function streetLampPoolMaterial() {
    if (Details.streetLampPoolMat) return Details.streetLampPoolMat;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,236,186,0.92)');
    gr.addColorStop(0.32, 'rgba(255,218,148,0.62)');
    gr.addColorStop(0.68, 'rgba(255,196,112,0.27)');
    gr.addColorStop(1, 'rgba(255,186,100,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
    Details.streetLampPoolMat = new THREE.MeshBasicMaterial({
      map: tex, color: 0xfff1df, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
    });
    return Details.streetLampPoolMat;
  }
  function buildStreetLampPools(scene, records) {
    if (!records.length) return;
    if (Details.streetLampPoolMesh) {
      const old = Details.streetLampPoolMesh;
      if (old.parent) old.parent.remove(old);
      if (old.geometry) old.geometry.dispose();
      Details.streetLampPoolMesh = null;
    }
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.InstancedMesh(geo, streetLampPoolMaterial(), records.length);
    mesh.name = 'StreetLampRoadPools';
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      dummy.position.set(r.x, r.y, r.z);
      dummy.rotation.set(0, r.yaw, 0);
      dummy.scale.set(r.width, 1, r.length);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.visible = CC.Weather ? (CC.Weather.night || 0) > 0.02 : false;
    scene.add(mesh);
    Details.streetLampPoolMesh = mesh;
    Details.streetLampPools = records.length;
  }

  /* ---------- parking-lot lights & security cameras ---------- */
  let lotCamBodyMat = null, lotCamTrimMat = null, lotCamLensMat = null, lotCamLedMat = null;
  function parkingLampPoolMaterial() {
    if (Details.parkingLampPoolMat) return Details.parkingLampPoolMat;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 2, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,238,194,0.95)');
    gr.addColorStop(0.4, 'rgba(255,221,154,0.48)');
    gr.addColorStop(0.75, 'rgba(255,213,138,0.16)');
    gr.addColorStop(1, 'rgba(255,210,130,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
    Details.parkingLampPoolMat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: 0.12,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false
    });
    return Details.parkingLampPoolMat;
  }
  function addParkingSecurityCamera(parent, lx, ly, lz, tx, ty, tz, name) {
    if (!lotCamBodyMat) lotCamBodyMat = getMat('parkingCamBody', 0x272d33);
    if (!lotCamTrimMat) lotCamTrimMat = getMat('parkingCamTrim', 0xd9dee2);
    if (!lotCamLensMat) lotCamLensMat = getMat('parkingCamLens', 0x0a1014);
    if (!lotCamLedMat) lotCamLedMat = new THREE.MeshBasicMaterial({ color: 0xff3322 });
    const cam = new THREE.Group();
    cam.name = name || 'Parking lot security camera';
    cam.add(box(0.46, 0.28, 0.8, lotCamTrimMat, 0, 0, 0));
    cam.add(box(0.54, 0.09, 0.9, lotCamBodyMat, 0, 0.17, 0.02));
    cam.add(box(0.36, 0.18, 0.08, lotCamBodyMat, 0, -0.02, 0.42));
    const lens = cylinder(0.09, 0.09, 0.13, 8, lotCamLensMat, 0, -0.02, 0.48);
    lens.rotation.x = Math.PI / 2;
    cam.add(lens);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.04, 5, 4), lotCamLedMat);
    led.position.set(0.14, 0.08, 0.42);
    cam.add(led);
    cam.add(box(0.14, 0.13, 0.42, lotCamBodyMat, 0, 0.2, -0.34));
    cam.position.set(lx, ly, lz);
    const dx = tx - lx, dy = ty - ly, dz = tz - lz;
    const len = Math.hypot(dx, dy, dz) || 1;
    cam.rotation.order = 'YXZ';
    cam.rotation.y = Math.atan2(dx, dz);
    cam.rotation.x = -Math.asin(U.clamp(dy / len, -1, 1));
    parent.add(cam);
    Details.parkingLotCameras = (Details.parkingLotCameras || 0) + 1;
    return cam;
  }
  // A tall parking-lot street lamp with a warm pool of light, a real point
  // light near the head, and two pole-mounted security cameras aimed across
  // the lot. Coordinates are world-space; the post is added to CC.World
  // obstacles so cars/walkers do not clip through it.
  function addParkingLotLamp(scene, wx, wz, yaw, opts) {
    opts = opts || {};
    if (!scene || !isFinite(wx) || !isFinite(wz)) return null;
    const gy = opts.baseY != null ? opts.baseY : (CC.heightAt ? CC.heightAt(wx, wz) : 0);
    const baseY = gy + 0.08;
    const g = new THREE.Group();
    g.name = 'ParkingLotLamp_' + (opts.name || Math.round(wx) + '_' + Math.round(wz));
    g.position.set(wx, baseY, wz);
    const H = opts.height || 9.2;
    const armLen = opts.armLength || 2.8;
    const poleMat = getMat('parkingLampPole', 0x4e565c);
    const housingMat = getMat('parkingLampHousing', 0x3a4146);
    g.add(cylinder(0.15, 0.24, H, 8, poleMat, 0, H * 0.5, 0));
    g.add(box(0.58, 0.28, 0.58, poleMat, 0, 0.14, 0));
    const rig = new THREE.Group();
    rig.rotation.y = yaw || 0;
    g.add(rig);
    rig.add(box(0.14, 0.14, armLen, poleMat, 0, H - 0.18, armLen * 0.5));
    rig.add(box(0.88, 0.18, 1.55, housingMat, 0, H - 0.26, armLen));
    rig.add(box(1.04, 0.14, 1.68, lampMat, 0, H - 0.37, armLen));
    const glow = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 6), lampGlowMat);
    glow.position.set(0, H - 0.52, armLen);
    glow.scale.set(1.3, 0.45, 1.0);
    rig.add(glow);
    // Warm light pool over the parking bay / aisle; follows the arm angle.
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), parkingLampPoolMaterial());
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.045, armLen * 0.82);
    pool.scale.set(opts.poolWidth || 11.5, opts.poolLength || 16.0, 1);
    pool.renderOrder = 3;
    rig.add(pool);
    const headX = Math.sin(yaw || 0) * armLen;
    const headZ = Math.cos(yaw || 0) * armLen;
    const light = new THREE.PointLight(0xffe7b5, 0.05, opts.lightDistance || 46, 2);
    light.position.set(headX, H - 0.45, headZ);
    light.visible = false;
    g.add(light);
    Details.parkingLotLights.push({ light: light, x: wx, z: wz });
    // Two cameras on the pole, aimed at the storefront/entrance and the far
    // side of the lot (passed as world-space targets).
    const cams = opts.cameras || [];
    for (let i = 0; i < cams.length && i < 2; i++) {
      const target = cams[i];
      if (!target) continue;
      const wy = target.y != null ? target.y :
        ((CC.heightAt ? CC.heightAt(target.x, target.z) : gy) +
          (target.yOffset == null ? 1.2 : target.yOffset));
      addParkingSecurityCamera(g, 0, i === 0 ? 5.35 : 6.55, 0.46,
        target.x - wx, wy - baseY, target.z - wz,
        'Parking lot security camera ' + (opts.name || '') + ' #' + (i + 1));
    }
    scene.add(g);
    Details.parkingLotLamps = (Details.parkingLotLamps || 0) + 1;
    if (CC.World && CC.World.obstacles) {
      CC.World.obstacles.push({ x: wx, z: wz, r: 0.48, type: 'parking_lot_lamp' });
    }
    return g;
  }

  // Optional Sketchfab prop swap for standalone visual prop groups. Physics,
  // colliders and spawn positions stay untouched; on any failure the
  // procedural children remain visible.
  const SKETCHFAB_CATEGORY_BY_KIND = {
    streetlamp: 'streetlight', streetlight: 'streetlight',
    bench: 'bench',
    trashcan: 'clutter', trash_can: 'clutter',
    pier_clutter: 'clutter', dock_clutter: 'clutter',
    rubbish: 'clutter', barrel: 'clutter', rusty_drum: 'clutter',
    dock: 'dock',
    boat: 'boat', fishingboat: 'boat'
  };
  function attachSketchfabProp(group, kind, options) {
    if (!group || !CC.ModelAdapter) return null;
    const MA = CC.ModelAdapter;
    if (typeof MA.attachNormalizedProp !== 'function' &&
        typeof MA.attachNormalizedModel !== 'function') return null;
    try {
      const opts = Object.assign({ kind: kind }, options || {});
      let handle;
      if (typeof MA.attachNormalizedProp === 'function') {
        const category = SKETCHFAB_CATEGORY_BY_KIND[kind] || null;
        handle = MA.attachNormalizedProp(group, opts.target || null, category, opts);
      } else {
        handle = MA.attachNormalizedModel(group, 'prop', opts);
      }
      if (handle && handle.attached) {
        Details.sketchfabProps = Details.sketchfabProps || {};
        Details.sketchfabProps[kind] = (Details.sketchfabProps[kind] || 0) + 1;
      }
      return handle;
    } catch (err) {
      if (CC.ModelAdapter.recordError) CC.ModelAdapter.recordError(err);
      return null;
    }
  }

  // Standalone attached building-detail prop (AC units, fire escapes, dishes).
  function addSketchfabDetail(parent, modelId, kind, x, y, z, rotation, scale) {
    if (!parent || !CC.ModelAdapter || typeof CC.ModelAdapter.canInstance !== 'function' ||
        !CC.ModelAdapter.canInstance(modelId)) return null;
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotation || 0;
    const handle = attachSketchfabProp(g, kind, {
      modelId: modelId,
      scale: scale == null ? 1 : scale
    });
    if (!handle || !handle.attached) return null;
    parent.add(g);
    return g;
  }

  // Visual-only crate/barrel clutter cluster. Adds no colliders or gameplay
  // geometry; returns null when the optional model is unavailable.
  function addPropClutter(parent, x, y, z, yaw, options) {
    const g = new THREE.Group();
    g.name = 'PierClutter';
    g.position.set(x, y, z);
    g.rotation.y = yaw || 0;
    const handle = attachSketchfabProp(g, 'pier_clutter', options);
    if (!handle) return null;
    parent.add(g);
    return g;
  }

  // Standalone visual-only Sketchfab prop (trash cans, etc.). No colliders,
  // no gameplay geometry; returns null when the model is unavailable.
  function addSketchfabPropGroup(parent, kind, x, y, z, yaw, options) {
    const g = new THREE.Group();
    g.name = 'Prop_' + kind;
    g.position.set(x, y, z);
    g.rotation.y = yaw || 0;
    const handle = attachSketchfabProp(g, kind, options);
    if (!handle) return null;
    parent.add(g);
    return g;
  }

  // Returns the approach just outside a junction, plus its direction toward it.
  function approachPoint(arm, sign, lateralPad) {
    const d = arm.width * 0.5 + (lateralPad == null ? 4.2 : lateralPad);
    const s = arm.s + sign * d;
    if (s < 1 || s > arm.road._length - 1) return null;
    const p = CC.sampleRoad(arm.road, s);
    // sign > 0 means the approach is after the junction, so travel back toward it.
    const toX = sign > 0 ? -p.dx : p.dx;
    const toZ = sign > 0 ? -p.dz : p.dz;
    // Right-hand normal = forward cross up = (-toZ, toX) in the x-z plane.
    return { x: p.x, z: p.z, toX: toX, toZ: toZ, rightX: -toZ, rightZ: toX, arm: arm };
  }

  function isMajor(junction) {
    if (junction.arms.length < 2) return false;
    // Signalise junctions where two wide roads meet - includes the T-junctions
    // formed where a cross street terminates on Harbor/Palm Boulevard.
    const wide = junction.arms.filter(function (a) { return a.width >= 11; });
    if (wide.length < 2) return false;
    return junction.arms.some(function (a) {
      return approachPoint(a, 1, 4.4) || approachPoint(a, -1, 4.4);
    });
  }

  // Group non-conflicting approaches into two phases by the road's dominant axis.
  function signalAxis(arm) {
    return Math.abs(arm.dx) >= Math.abs(arm.dz) ? 0 : 1;
  }

  function buildIntersectionFurniture(scene, junctions) {
    const white = buffer();
    const used = [];
    const sharp = sharpTerminalJunctions(junctions);
    Details.sharpJunctions = sharp;
    junctions.forEach(function (junction) {
      const major = isMajor(junction);
      const riverPortT = Math.hypot(junction.x - 93.52, junction.z - 21.25) < 14;
      const riverPortLink = junction.arms.some(function (a) {
        return a.road && (/^River Port (Road|Loop)/.test(a.road.name) || a.road.name === 'Golden Dragon Access');
      });
      // Only the Park Loop B T-junction gets furniture on the new port roads;
      // the split, turnaround and lot connector remain clean pavement.
      if (riverPortLink && !riverPortT) return;
      const triRoads = { 'Palm Boulevard': 1, 'Palm Connector': 1, 'South Cul-de-sac': 1, 'NC 12': 1 };
      const isTriangleJunction = junction.arms.length >= 2 &&
        junction.arms.every(function (a) { return a.road && triRoads[a.road.name]; }) &&
        junction.x > 225 && junction.x < 305 && junction.z > 205 && junction.z < 295;
      const forceSignal = riverPortT || junction.arms.some(function (a) {
        return a.road && a.road.name === 'Duke Lot Exit';
      });
      const stopControlled = (!major || isTriangleJunction) && !forceSignal;
      // The sharp wooded hairpin gets neither zebra stripes nor stop signs.
      const noFurniture = sharp.indexOf(junction) !== -1;
      // No zebra crossings / white transverse lines around NC 12
      // terminal junction near (266, 293).
      const noCrosswalk = noFurniture || Math.hypot(junction.x - 266, junction.z - 293) < 24;
      let nameSignPlaced = false;
      const crosswalkDist = junction._apron ? junction._apron.crosswalkCenter : null;
      junction.arms.forEach(function (arm, ai) {
        [-1, 1].forEach(function (sign) {
          const ap = approachPoint(arm, sign, 3.7);
          if (!ap) return;
          if (!noCrosswalk && addCrosswalk(white, arm, sign, crosswalkDist)) Details.crosswalks++;

          // Signalised junctions use lights instead of STOP signs. Other
          // approaches get a STOP on the right-hand corner only.
          const corner = approachPoint(arm, sign, 4.4);
          if (corner && (riverPortT ? dryRoadside(corner.x, corner.z) : dry(corner.x, corner.z))) {
            const lateral = arm.width * 0.5 + 1.7;
            const sx = corner.x + corner.rightX * lateral;
            const sz = corner.z + corner.rightZ * lateral;
            if (stopControlled && !noFurniture) {
              const stopSpot = placeRoadsideSpot(sx, sz, 1.1);
              if (stopSpot) {
                const duplicate = used.some(function (p) {
                  return U.distance2D(p.x, p.z, stopSpot.x, stopSpot.z) < 3.2;
                });
                if (!duplicate) {
                  used.push(stopSpot);
                  addRoadSign(scene, stopSpot.x, stopSpot.z,
                    Math.atan2(-corner.toX, -corner.toZ), 'STOP', 'stop', 1.45);
                  Details.stopSigns++;
                }
              }
            }
            // One two-blade name pole per junction, independent of signage.
            if (!nameSignPlaced) {
              const bx = sx + corner.rightX * 1.4, bz = sz + corner.rightZ * 1.4;
              const nameSpot = placeRoadsideSpot(bx, bz, 1.5, riverPortT);
              if (nameSpot) {
                const other = junction.arms.filter(function (a) {
                  return a.roadIndex !== arm.roadIndex;
                })[0];
                const ownName = (arm.road.name || 'STREET').toUpperCase();
                addCornerNameSign(scene, nameSpot.x, nameSpot.z,
                  Math.atan2(-corner.rightX, -corner.rightZ),
                  ownName, other ? (other.road.name || 'STREET').toUpperCase() : ownName);
                Details.streetSigns++;
                nameSignPlaced = true;
              }
            }
          }

          if (major || forceSignal) {
            const light = approachPoint(arm, sign, 4.5);
            if (light && (riverPortT ? dryRoadside(light.x, light.z) : dry(light.x, light.z))) {
              const lateral = arm.width * 0.5 + 2.6;
              const lx = light.x + light.rightX * lateral;
              const lz = light.z + light.rightZ * lateral;
              const signal = {
                x: lx, z: lz, fx: light.toX, fz: light.toZ,
                axis: signalAxis(arm), state: 'red'
              };
              addTrafficLight(scene, lx, lz, Math.atan2(-light.toX, -light.toZ),
                signal.axis, signal, riverPortT);
            }
          }
        });
      });
      // Park Loop B traffic must not turn up River Port Road: it is a
      // business-only road to the secured terminal. Post clearly readable
      // PORT TRAFFIC ONLY boards on both sides of the Park Loop B approach,
      // right at the intersection rather than along the port road itself.
      if (riverPortT) {
        const parkArm = junction.arms.filter(function (a) {
          return a.road && a.road.name === 'Park Loop B';
        })[0];
        if (parkArm) {
          [
            { pad: 7.8, side: 1 },
            { pad: 11.4, side: -1 }
          ].forEach(function (def) {
            const ap = approachPoint(parkArm, 1, def.pad);
            if (!ap) return;
            const lateral = parkArm.width * 0.5 + 2.3;
            const sx = ap.x + ap.rightX * lateral * def.side;
            const sz = ap.z + ap.rightZ * lateral * def.side;
            const spot = placeRoadsideSpot(sx, sz, 1.2, true);
            if (!spot) return;
            addRoadSign(scene, spot.x, spot.z,
              Math.atan2(-ap.toX, -ap.toZ),
              'PORT TRAFFIC ONLY', 'portOnly', 1.6);
            Details.portTrafficOnlySigns = (Details.portTrafficOnlySigns || 0) + 1;
          });
        }
        // Chinese ocean-shipping port entrance sign on the east side of the
        // north-south River Port Road, centred on the Park Loop B east-west
        // alignment and facing west toward approaching traffic.
        if (CC.createChinesePortSignPSX && !Details.chinesePortSign) {
          const csx = 102.5, csz = 21.25;
          const csy = CC.heightAt ? CC.heightAt(csx, csz) : 1.2;
          const chineseSign = CC.createChinesePortSignPSX({
            name: 'ChinesePortSignRiverPortT',
            x: csx, y: csy, z: csz,
            rotationY: -Math.PI / 2,
            isNight: !!(CC.Weather && CC.Weather.night > 0.45)
          });
          scene.add(chineseSign.group);
          Details.chinesePortSign = chineseSign;
          Details._chinesePortSignNight = !!(CC.Weather && CC.Weather.night > 0.45);
          chineseSign.updateColliders();
          if (CC.World && CC.World.obstacles) {
            Details.chinesePortSignObstacles = [];
            chineseSign.colliders.forEach(function (box) {
              const c = box.getCenter(new THREE.Vector3());
              const szx = box.max.x - box.min.x, szz = box.max.z - box.min.z;
              const obs = {
                x: c.x, z: c.z, box: true,
                hx: szx * 0.5, hz: szz * 0.5,
                y: csy, solidHeight: 9.4,
                type: 'sign', signCollider: true
              };
              CC.World.obstacles.push(obs);
              Details.chinesePortSignObstacles.push(obs);
            });
          }
        }
      }
    });
    commitBuffer(scene, white, 0xf2f2e8);
  }

  // A boom gate and flashing amber beacon accompany every drawbridge signal.
  // The gate obstacle is added before vehicles spawn and toggled by the shared
  // Drawbridges update, so traffic cannot slip through a closed crossing.
  function addDrawbridgeGate(scene, span, end, dx, dz) {
    const outX = dx * end, outZ = dz * end;
    const baseX = (end < 0 ? span.ax : span.bx) + outX * 8;
    const baseZ = (end < 0 ? span.az : span.bz) + outZ * 8;
    const toX = -outX, toZ = -outZ;
    const latX = -toZ, latZ = toX;
    const half = span.width * 0.5 + 1.2;
    const armLen = half * 2;
    const pivotX = baseX - latX * half;
    const pivotZ = baseZ - latZ * half;
    const g = new THREE.Group();
    g.position.set(pivotX, CC.heightAt(pivotX, pivotZ), pivotZ);
    g.rotation.y = Math.atan2(-toX, -toZ);
    const pole = getMat('gatePole', 0x394447);
    const armMat = getMat('gateArm', 0xe9e5d9);
    const stripe = getMat('gateStripe', 0xcf3b2f);
    g.add(box(0.55, 4.6, 0.55, pole, 0, 2.3, 0));
    g.add(box(0.55, 4.6, 0.55, pole, armLen, 2.3, 0));
    const arm = new THREE.Group();
    arm.add(box(armLen, 0.34, 0.34, armMat, armLen * 0.5, 2.65, 0));
    for (let i = 0; i < 4; i++) {
      arm.add(box(1.1, 0.36, 0.36, stripe, armLen * (0.18 + i * 0.21), 2.65, 0));
    }
    g.add(arm);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 6), gateBeaconMat);
    beacon.position.set(0, 4.9, 0);
    beacon.visible = false;
    g.add(beacon);
    scene.add(g);

    const obstacle = { x: baseX, z: baseZ, r: half + 0.5, type: 'gate', disabled: false };
    if (CC.World && CC.World.obstacles) CC.World.obstacles.push(obstacle);
    if (CC.Drawbridges) {
      CC.Drawbridges.registerGate(g, arm, obstacle, span);
      CC.Drawbridges.registerBeacon(beacon, span);
    }
  }

  function addFixedTrafficLight(scene, x, z, facingYaw, axis) {
    addTrafficLight(scene, x, z, facingYaw, axis, {
      x: x, z: z, fx: Math.sin(facingYaw), fz: Math.cos(facingYaw),
      axis: axis, state: axis === 0 ? 'green' : 'red', fixed: true
    });
  }

  // Both ends of every drawbridge get a red/green signal, a boom gate and a
  // flashing amber beacon. Fixed crossings like North Cross are excluded.
  function buildDrawbridgeLights(scene) {
    const spans = (CC.Drawbridges && CC.Drawbridges.spans) || [];
    spans.forEach(function (s) {
      const len = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1;
      const dx = (s.bx - s.ax) / len, dz = (s.bz - s.az) / len;
      [-1, 1].forEach(function (end) {
        const outX = dx * end, outZ = dz * end;
        const baseX = (end < 0 ? s.ax : s.bx) + outX * 8;
        const baseZ = (end < 0 ? s.az : s.bz) + outZ * 8;
        const toX = -outX, toZ = -outZ;
        const lateral = s.width * 0.5 + 3.2;
        const lx = baseX - toZ * lateral;
        const lz = baseZ + toX * lateral;
        const signal = {
          x: lx, z: lz, fx: toX, fz: toZ,
          axis: 2, state: 'green', drawbridge: true, span: s
        };
        addTrafficLight(scene, lx, lz, Math.atan2(-toX, -toZ), 2, signal);
        addDrawbridgeGate(scene, s, end, dx, dz);
      });

      // Add fixed intersection-style signals on the west approach where a
      // bridge meets a nearby stop-controlled cross street.
      const spanRoad = (CC.roadDefs && CC.roadDefs[s.roadIndex]) || {};
      if (spanRoad.name === 'South Cross' || spanRoad.name === 'Main Street') {
        const westBaseX = s.ax - dx * 38;
        const westBaseZ = s.az - dz * 38;
        const westLateral = s.width * 0.5 + 3.4;
        addFixedTrafficLight(scene,
          westBaseX + dz * westLateral, westBaseZ - dx * westLateral,
          Math.atan2(dx, dz), 0);
        addFixedTrafficLight(scene,
          westBaseX - dz * westLateral, westBaseZ + dx * westLateral,
          Math.atan2(dx, dz), 0);

        const junction = (Details.junctions || []).filter(function (j) {
          return j.arms.some(function (a) { return a.roadIndex === s.roadIndex && a.s < len * 0.45; }) &&
            j.arms.some(function (a) { return a.roadIndex !== s.roadIndex; });
        })[0];
        if (junction) {
          junction.arms.forEach(function (arm) {
            if (arm.roadIndex === s.roadIndex) return;
            const sign = arm.s < arm.road._length * 0.5 ? 1 : -1;
            const lx = junction.x - arm.toX * 16 - arm.toZ * 3.4;
            const lz = junction.z - arm.toZ * 16 + arm.toX * 3.4;
            addFixedTrafficLight(scene, lx, lz, Math.atan2(arm.toX * sign, arm.toZ * sign), 1);
          });
        }
      }
    });
  }

  // Curved rail on the outside of the sharp terminal turn, with capped posts
  // and collision so the player cannot drive through it into the trees.
  function buildGuardRails(scene, junctions) {
    const metal = getMat('guardRail', 0xc6ccd0);
    const post = getMat('guardPost', 0x7d8588);
    sharpTerminalJunctions(junctions).forEach(function (j) {
      const dirs = j.arms.map(function (arm) {
        const d = arm.s < arm.road._length * 0.5 ? 4 : -4;
        const p = CC.sampleRoad(arm.road, U.clamp(arm.s + d, 0, arm.road._length));
        const vx = j.x - p.x, vz = j.z - p.z, len = Math.hypot(vx, vz) || 1;
        return { x: vx / len, z: vz / len };
      });
      const bx = dirs[0].x + dirs[1].x, bz = dirs[0].z + dirs[1].z;
      const bl = Math.hypot(bx, bz) || 1;
      const baseAngle = Math.atan2(bz / bl, bx / bl);
      const pts = [];
      for (let k = -5; k <= 5; k++) {
        const a = baseAngle + k * 0.16, r = 12.5;
        const x = j.x + Math.cos(a) * r, z = j.z + Math.sin(a) * r;
        // Keep the rail off the carriageway: where the arc crosses another
        // road (e.g. a terminal junction beside an editor road), omit that
        // section so no fence is left across the pavement.
        const onRoad = CC.roadClearance && CC.roadClearance(x, z, 0) < 1.0;
        pts.push({ x: x, z: z, y: CC.heightAt(x, z), clear: !onRoad });
      }
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        if (!a.clear || !b.clear) continue;
        [0.62, 1.06].forEach(function (h) {
          beamBetween(scene, a.x, a.y + h, a.z, b.x, b.y + h, b.z, 0.085, metal);
        });
      }
      pts.forEach(function (p, i) {
        if (!p.clear) return;
        beamBetween(scene, p.x, p.y - 0.1, p.z, p.x, p.y + 1.15, p.z, 0.13, post);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 7, 5), metal);
        cap.position.set(p.x, p.y + 1.2, p.z);
        scene.add(cap);
        if (CC.World && CC.World.obstacles) {
          CC.World.obstacles.push({ x: p.x, z: p.z, r: 0.8, type: 'guardrail' });
        }
      });
      Details.guardRails++;
    });
  }

  function buildRoadSigns(scene) {
    const paved = CC.roadDefs.filter(function (r) { return r.type === 'paved'; });
    paved.forEach(function (road) {
      const p = CC.sampleRoad(road, 10);
      const side = rng() < 0.5 ? 1 : -1;
      const x = p.x + p.dz * side * (road.width * 0.5 + 2.6);
      const z = p.z - p.dx * side * (road.width * 0.5 + 2.6);
      if (dry(x, z)) {
        const limit = road.width >= 14 ? '45' : road.width >= 12 ? '35' : '25';
        addRoadSign(scene, x, z, Math.atan2(-p.dx, -p.dz), limit, 'speed', 1.5);
        Details.speedSigns++;
      }
      // Yield signs at the closed end of a cul-de-sac.
      if (/cul/i.test(road.name || '')) {
        const e = CC.sampleRoad(road, road._length - 9);
        const ex = e.x + e.dz * (road.width * 0.5 + 2.4);
        const ez = e.z - e.dx * (road.width * 0.5 + 2.4);
        const yieldSpot = placeRoadsideSpot(ex, ez, 1.1);
        if (yieldSpot) {
          addRoadSign(scene, yieldSpot.x, yieldSpot.z, Math.atan2(-e.dx, -e.dz), 'YIELD', 'yield', 1.45);
          Details.streetSigns++;
        }
      }
    });
    buildDirectionSigns(scene);
    buildBillboards(scene);
    buildWelcomeBillboard(scene);
  }

  function buildDirectionSigns(scene) {
    const lm = CC.World.imageLandmarks || [];
    const find = function (type) { return lm.filter(function (l) { return l.type === type; })[0]; };
    const targets = [];
    if (Details.marina) targets.push({ name: 'MARINA', x: Details.marina.x, z: Details.marina.z });
    const launch = find('launch');
    if (launch) targets.push({ name: 'BOAT LAUNCH', x: launch.x, z: launch.z });
    targets.push({ name: 'BEACH', x: CC.coast.westLine(120) + 10, z: 120 });
    const store = find('store'); if (store) targets.push({ name: 'PINE MARKET', x: store.x, z: store.z });

    const park = find('pavilion'); if (park) targets.push({ name: 'PARK', x: park.x, z: park.z });
    if (!targets.length) return;

    CC.roadDefs.filter(function (r) { return r.type === 'paved'; }).forEach(function (road) {
      [0.3, 0.72].forEach(function (frac) {
        const p = CC.sampleRoad(road, road._length * frac);
        let best = null, score = -Infinity;
        targets.forEach(function (t) {
          const dx = t.x - p.x, dz = t.z - p.z;
          const d = Math.hypot(dx, dz);
          if (d < 30 || d > 420) return;
          const align = Math.abs((dx * p.dx + dz * p.dz) / d);
          const s = align * 100 - d * 0.04;
          if (s > score) {
            score = s;
            const rightDot = -(dx * p.dz - dz * p.dx);
            best = { t: t, right: rightDot >= 0 ? 1 : -1 };
          }
        });
        if (!best) return;
        const off = road.width * 0.5 + 3.3;
        const x = p.x - p.dz * best.right * off;
        const z = p.z + p.dx * best.right * off;
        if (!dry(x, z)) return;
        // Face the sign toward the road (left for a right-side sign, right otherwise).
        const nx = best.right * p.dz, nz = -best.right * p.dx;
        const yaw = Math.atan2(nx, nz);
        addRoadSign(scene, x, z, yaw, best.t.name,
          best.right > 0 ? 'dirRight' : 'dirLeft', 1.5);
        Details.directionSigns++;
      });
    });
  }

  function billboardTexture(title, sub, color) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = color; g.fillRect(0, 0, 256, 128);
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 5;
    g.strokeRect(6, 6, 244, 116);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffffff';
    fitText(g, title, 128, 52, 232, 32);
    fitText(g, sub, 128, 91, 232, 18);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildBillboards(scene) {
    const ads = [
      null, // "COASTAL CRUISE / SEE THE WHOLE BAY" billboard removed.
      ['PINE MARKET', 'FRESH SUPPLIES', '#2c6b3f'],
      ['HARBOR GRILL', 'SEAFOOD & SUNSETS', '#8a3d2c'],
      null, // "MARINA / SLIPS & BOAT RENTAL" billboard removed.
      null, // "BEACH DAYS" billboard removed.
    ];
    const paved = CC.roadDefs.filter(function (r) { return r.type === 'paved' && r._length > 4; });
    if (!paved.length) return;
    adLoop:
    for (let i = 0; i < ads.length; i++) {
      for (let tries = 0; tries < 18; tries++) {
        const road = paved[i % paved.length];
        const s = road._length * (0.18 + rng() * 0.7);
        const p = CC.sampleRoad(road, s);
        const side = rng() < 0.5 ? 1 : -1;
        const off = road.width * 0.5 + 6.5;
        const x = p.x + p.dz * side * off, z = p.z - p.dx * side * off;
        if (!dry(x, z) || isRoad(x, z)) continue;
        if (CC.inGoldenDragonLoopInterior && CC.inGoldenDragonLoopInterior(x, z, 1.5)) continue;
        let nearJunction = false;
        for (let j = 0; j < CC.World.obstacles.length; j++) {
          const o = CC.World.obstacles[j];
          if (o.type === 'home' && U.distance2D(x, z, o.x, o.z) < o.r + 5) { nearJunction = true; break; }
        }
        if (nearJunction) continue;
        // Keep the RNG draws above so the remaining billboards stay put.
        if (!ads[i]) continue adLoop;
        const g = new THREE.Group();
        const postMat = getMat('billboardPost', 0x6f7376);
        g.add(cylinder(0.16, 0.2, 7.4, 6, postMat, -3.5, 3.7, 0));
        g.add(cylinder(0.16, 0.2, 7.4, 6, postMat, 3.5, 3.7, 0));
        const billboardMat = new THREE.MeshLambertMaterial({
          map: billboardTexture(ads[i][0], ads[i][1], ads[i][2])
        });
        if (CC.blankBackSignMaterial) CC.blankBackSignMaterial(billboardMat);
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), billboardMat);
        panel.position.y = 8;
        panel.castShadow = true;
        g.add(panel);
        g.position.set(x, CC.heightAt(x, z), z);
        g.rotation.y = Math.atan2(-side * p.dz, side * p.dx);
        scene.add(g);
        Details.billboards++;
        continue adLoop;
      }
    }
  }

  // Supplied Welcome to the Harbor artwork (trimmed to 808 x 989). It replaces
  // the old "COASTAL CRUISE / SEE THE WHOLE BAY" welcome billboard and stands
  // beside Harbor Avenue, facing the road.
  function buildWelcomeBillboard(scene) {
    const x = -149.2, z = -135.8;
    const texW = 808, texH = 989;
    const width = 7.2;
    const height = width * (texH / texW);
    let yaw = -Math.PI / 2;
    const road = CC.nearestRoad && CC.nearestRoad(x, z, 'paved');
    if (road && isFinite(road.x) && isFinite(road.z)) {
      yaw = Math.atan2(road.x - x, road.z - z);
    }
    const half = width * 0.5;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const cornerAX = x + half * cs, cornerAZ = z - half * sn;
    const cornerBX = x - half * cs, cornerBZ = z + half * sn;
    const baseY = Math.max(
      CC.heightAt(x, z),
      CC.heightAt(cornerAX, cornerAZ),
      CC.heightAt(cornerBX, cornerBZ)
    ) + 0.02;

    const tex = new THREE.TextureLoader().load(CC.WelcomeHarborSignTexture);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;

    const g = new THREE.Group();
    g.name = 'WelcomeHarborSign';
    // Lambert front face keeps the artwork reactive to scene light instead of
    // glowing from both sides. The shared blank-back shader renders the reverse
    // of the cut-out as solid white and kills any back-side emissive, so there
    // is no mirrored lettering and the back never looks illuminated.
    const signMat = new THREE.MeshLambertMaterial({
      map: tex, transparent: true, alphaTest: 0.08, depthWrite: false
    });
    if (CC.blankBackSignMaterial) {
      CC.blankBackSignMaterial(signMat, [1, 1, 1]);
    } else {
      signMat.side = THREE.DoubleSide;
    }
    signMat.name = 'welcomeHarborSignFace';
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, height), signMat);
    panel.name = 'WelcomeHarborSignFace';
    panel.position.y = height * 0.5;
    panel.renderOrder = 3;
    g.add(panel);

    // Front-only floodlights matching the two painted lamps at the bottom of
    // the board. They sit in front of the plane and aim at the artwork, so the
    // white back receives none of their light.
    const frontLights = [];
    const lampY = height * 0.545;
    const aimY = height * 0.68;
    [-1, 1].forEach(function (side) {
      const spot = new THREE.SpotLight(0xffe8c0, 40.0, 18, Math.PI / 4.2, 0.7, 1.25);
      spot.position.set(side * width * 0.41, lampY, 0.35);
      spot.target.position.set(side * width * 0.10, aimY, 0);
      g.add(spot);
      g.add(spot.target);
      frontLights.push(spot);
    });

    g.position.set(x, baseY, z);
    g.rotation.y = yaw;
    scene.add(g);
    Details.welcomeHarborSign = g;
    Details.welcomeHarborSignFace = panel;
    Details.welcomeHarborSignLights = frontLights;
    Details.welcomeHarborSignBaseY = baseY;
    Details.billboards++;
  }

  const spiritualSayings = [
    'Kindness is the best sermon',
    'The path is brighter when shared',
    'Faith is a journey, not a destination',
    'Grace is a gift with no return address',
    'Love your neighbor — parking is free',
    'Every soul has a seat at the table',
    'Mercy is always in season',
    'Peace begins with a hello',
    'The light finds those who look up',
    'Pray like it matters — because it does'
  ];
  function spiritualSignTexture(saying) {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 448;
    const g = c.getContext('2d');
    g.fillStyle = '#103b4d'; g.fillRect(0, 0, 1024, 448);
    g.strokeStyle = '#e9cf8b'; g.lineWidth = 12; g.strokeRect(14, 14, 996, 420);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#fff3d4';
    fitText(g, 'Community Chapel', 512, 112, 930, 86, 'Georgia');
    g.fillStyle = '#f4d78f';
    fitText(g, 'All are welcome', 512, 202, 900, 62, 'Georgia', 'normal');
    g.strokeStyle = '#e9cf8b'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(150, 258); g.lineTo(874, 258); g.stroke();
    g.fillStyle = '#dceef1';
    fitText(g, saying, 512, 338, 900, 46, 'Arial', 'normal');
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildSpiritualSign(scene) {
    const x = 205, z = 280;
    const map = CC.ImageMap;
    if (map && map.inWater && map.inWater(x, z)) return;
    if (CC.roadClearance && CC.roadClearance(x, z, 10) < 3) return;
    const road = CC.nearestRoad && CC.nearestRoad(x, z, 'paved');
    const yaw = road ? Math.atan2(road.x - x, road.z - z) : Math.PI;
    const g = new THREE.Group();
    const postMat = getMat('chapelSignPost', 0x5a6064);
    g.add(cylinder(0.34, 0.42, 11, 6, postMat, -9, 5.5, 0));
    g.add(cylinder(0.34, 0.42, 11, 6, postMat, 9, 5.5, 0));
    const textures = spiritualSayings.map(spiritualSignTexture);
    const material = new THREE.MeshStandardMaterial({
      map: textures[0], emissive: 0xffffff, emissiveMap: textures[0],
      emissiveIntensity: 0.18, roughness: 0.82
    });
    if (CC.blankBackSignMaterial) CC.blankBackSignMaterial(material);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(22, 9.6), material);
    panel.position.y = 11.6;
    panel.castShadow = true;
    g.add(panel);
    g.add(box(22.5, 0.4, 0.45, postMat, 0, 16.6, 0));
    g.add(box(22.5, 0.4, 0.45, postMat, 0, 6.6, 0));
    const lampMat = getMat('chapelSignLamp', 0xfff0bd, { emissive: 0xffd98a });
    const lights = [];
    [-7.2, 7.2].forEach(function (lx) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), lampMat);
      lamp.position.set(lx, 8.2, 1.1);
      g.add(lamp);
      const light = new THREE.PointLight(0xffdf9c, 0.05, 26, 2);
      light.position.set(lx, 8.2, 2.2);
      g.add(light);
      lights.push(light);
    });
    g.position.set(x, CC.heightAt(x, z), z);
    g.rotation.y = yaw;
    scene.add(g);
    Details.spiritualSign = { panel: panel, material: material, textures: textures, lights: lights };
    Details.spiritualSayings = spiritualSayings.slice();
    Details.spiritualSigns++;
    CC.World.obstacles.push({ x: x, z: z, r: 10, type: 'sign' });
  }

  function trailSignTexture() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#1f5b3a'; g.fillRect(0, 0, 512, 256);
    g.strokeStyle = '#e9dcb2'; g.lineWidth = 10; g.strokeRect(12, 12, 488, 232);
    g.fillStyle = '#e9dcb2';
    [-150, 0, 150].forEach(function (dx, i) {
      const x = 256 + dx, top = 58 + (i === 1 ? -12 : 6);
      g.beginPath(); g.moveTo(x, top); g.lineTo(x - 42, top + 68); g.lineTo(x + 42, top + 68); g.closePath(); g.fill();
      g.fillRect(x - 6, top + 66, 12, 32);
    });
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff7df';
    fitText(g, 'PINE WOODS', 256, 146, 450, 48, 'Georgia');
    fitText(g, 'NATURE TRAIL', 256, 204, 450, 56, 'Arial');
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Fenced trailhead car park with a big trail sign and roadside direction signs.
  function buildTrailhead(scene) {
    const q = CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.trailhead;
    if (!q) return;
    const y = CC.heightAt(q.x, q.z);
    const gravel = 0xa79b83;
    paintRect(scene, q.x - q.w * 0.5, q.z - q.h * 0.5,
      q.x + q.w * 0.5, q.z + q.h * 0.5, y + 0.08, gravel);
    for (let i = -2; i <= 2; i++) {
      paintLine(scene, q.x + i * 5.2, q.z - q.h * 0.5 + 1.5,
        q.x + i * 5.2, q.z + q.h * 0.5 - 1.5, y + 0.1, 0xd8d2c0, 0.18);
    }
    const wood = getMat('trailFence', 0xa98052);
    const x0 = q.x - q.w * 0.5, x1 = q.x + q.w * 0.5;
    const z0 = q.z - q.h * 0.5, z1 = q.z + q.h * 0.5;
    fenceRun(scene, x0, z0, x1, z0, y, wood, 1.4, 2.3, 'psx_wood_fence');
    fenceRun(scene, x0, z0, x0, z1, y, wood, 1.4, 2.3, 'psx_wood_fence');
    fenceRun(scene, x1, z0, x1, z1, y, wood, 1.4, 2.3, 'psx_wood_fence');
    // South edge has a central opening onto the trail spur.
    fenceRun(scene, x0, z1, q.x - 3.6, z1, y, wood, 1.4, 2.3, 'psx_wood_fence');
    fenceRun(scene, q.x + 3.6, z1, x1, z1, y, wood, 1.4, 2.3, 'psx_wood_fence');

    const sign = new THREE.Group();
    const postMat = getMat('trailPost', 0x7d5b3c);
    [-6.2, 6.2].forEach(function (ox) {
      const post = beamBetween(sign, ox, 0, 0, ox, 6.8, 0, 0.24, postMat);
      post.castShadow = true;
    });
    const trailMat = new THREE.MeshLambertMaterial({ map: trailSignTexture() });
    if (CC.blankBackSignMaterial) CC.blankBackSignMaterial(trailMat);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(14, 7), trailMat);
    panel.position.y = 6.6;
    panel.castShadow = true;
    sign.add(panel);
    sign.add(box(14.4, 0.35, 0.5, postMat, 0, 10.2, 0));
    sign.position.set(q.x, y, z0 + 1.2);
    sign.rotation.y = Math.PI; // face the car park
    scene.add(sign);

    // A small trail map/guide board beside the gate.
    const board = new THREE.Group();
    board.add(cylinder(0.09, 0.11, 2.4, 6, postMat, 0, 1.2, 0));
    board.add(box(2.6, 1.7, 0.14, getMat('trailBoard', 0xe7dfc5), 0, 2.5, 0));
    addShopSign(board, 'TRAIL MAP', 2.3, 0.75, 0x2c6b45, 0xfff4d5, 0, 2.9, 0.09, 0);
    board.position.set(q.x + 8.5, y, z1 - 1.8);
    scene.add(board);

    // Point drivers from the nearest main roads toward the trailhead.
    const candidates = [];
    CC.roadDefs.filter(function (r) { return r.type === 'paved'; }).forEach(function (road) {
      let best = null;
      for (let s = 0; s < road._length; s += 4) {
        const p = CC.sampleRoad(road, s);
        const d = U.distance2D(p.x, p.z, q.x, q.z);
        if (!best || d < best.d) best = { p: p, d: d, width: road.width };
      }
      if (best && best.d > 24 && best.d < 170) candidates.push(best);
    });
    candidates.sort(function (a, b) { return a.d - b.d; });
    candidates.slice(0, 3).forEach(function (c) {
      const p = c.p;
      const dot = (q.x - p.x) * p.dz + (q.z - p.z) * -p.dx;
      const side = dot >= 0 ? 1 : -1;
      const distance = c.width * 0.5 + 3.4;
      const x = p.x + p.dz * side * distance;
      const z = p.z - p.dx * side * distance;
      if (!dry(x, z) || CC.roadClearance(x, z, 0) < 0.8) return;
      addRoadSign(scene, x, z, Math.atan2(-side * p.dz, side * p.dx),
        'NATURE TRAIL', side > 0 ? 'dirLeft' : 'dirRight', 1.6);
      Details.directionSigns++;
    });
    Details.trailhead = true;
  }

  /* ---------- bus stops (CC0 Bus_stop shelter + painted signs) ---------- */
  function buildBusStops(scene) {
    const legs = CC.busRouteLegs ? CC.busRouteLegs() : [];
    const defs = CC.busStopDefs ? CC.busStopDefs() : [];
    Details.busStops.length = 0;
    Details.busStopSigns = 0;
    Details.busStopShelters = 0;
    Details.waveTransitSigns.length = 0;
    if (!legs.length || !defs.length) return;
    defs.forEach(function (def, defIndex) {
      const road = CC.roadDefs[def.road];
      const leg = legs[def.leg];
      if (!road || !leg || !road._length) return;
      const s = U.clamp(def.s, 0, road._length);
      const p = CC.sampleRoad(road, s);
      const tx = p.dx * leg.dir, tz = p.dz * leg.dir;
      const sx = -tz, sz = tx; // same right-side convention as traffic
      const offset = road.width * 0.5 + 4.2;
      const x = p.x + sx * offset, z = p.z + sz * offset;
      if (!dry(x, z) || CC.roadClearance(x, z, 1.6) < 0.5) return;
      const faceYaw = Math.atan2(-sx, -sz);
      if (CC.AssetLoader && CC.AssetLoader.buildProp) {
        const shelter = CC.AssetLoader.buildProp('busStop');
        if (shelter) {
          shelter.position.set(x, CC.heightAt(x, z), z);
          shelter.rotation.y = faceYaw;
          scene.add(shelter);
          Details.busStopShelters++;
        }
      }
      // Place the sign beside the shelter along the roadside (not behind it),
      // facing the road; try both sides if one falls on the road/shoulder.
      const signSides = defIndex % 2 ? [1, -1] : [-1, 1];
      let signX = null, signZ = null;
      for (let si = 0; si < signSides.length; si++) {
        const cx = x + tx * 3.0 * signSides[si];
        const cz = z + tz * 3.0 * signSides[si];
        if (dry(cx, cz) && (!CC.roadClearance || CC.roadClearance(cx, cz, 0.6) > 0.55)) {
          signX = cx; signZ = cz; break;
        }
      }
      if (signX == null) { signX = x + sx * 1.7; signZ = z + sz * 1.7; }
      if (CC.createWaveTransitBusStop) {
        const stopId = def.stopId || String(5136 + defIndex * 113);
        const busSign = CC.createWaveTransitBusStop({
          x: signX, y: CC.heightAt(signX, signZ), z: signZ,
          rotationY: faceYaw, stopId: stopId, routes: def.routes, collider: true
        });
        scene.add(busSign);
        Details.waveTransitSigns.push(busSign);
      } else {
        addRoadSign(scene, signX, signZ, faceYaw, 'bus stop', 'bus', 1.25);
      }
      Details.busStopSigns++;
      const stop = {
        name: def.name,
        x: x, z: z,
        waitX: x - sx * 1.1, waitZ: z - sz * 1.1,
        yaw: faceYaw,
        roadIndex: def.road, s: s, leg: def.leg,
        waiting: []
      };
      Details.busStops.push(stop);
      if (CC.World && CC.World.obstacles) {
        CC.World.obstacles.push({ x: x, z: z, r: 3.0, type: 'busstop' });
      }
    });
  }

  function buildStreetLamps(scene) {
    // Every road gets street lamps now (paved, gravel, dirt, boardwalk roads),
    // spaced closely enough that the additive roadway pools overlap into one
    // continuous lit carriageway at night. Neon City Island keeps its own
    // airport lighting instead of generic mainland street lamps.
    const onIsland = function (x, z) {
      return !!(CC.PortalIsland && CC.PortalIsland.onIsland && CC.PortalIsland.onIsland(x, z));
    };
    const pools = Details.streetLampPoolRecords || (Details.streetLampPoolRecords = []);
    CC.roadDefs.filter(function (r) { return (r._length || 0) > 8; }).forEach(function (road, ri) {
      if (road._streetLampsDone && (road._streetLampCount || 0) > 0) return;
      const mid = CC.sampleRoad(road, (road._length || 0) * 0.5);
      if (mid && onIsland(mid.x, mid.z)) {
        road._streetLampsDone = true;
        road._streetLampCount = 1;
        return;
      }
      road._streetLampsDone = true;
      let roadLampCount = 0;
      const isService = /service road/i.test(road.name || '');
      const isPerimeter = !!road.perimeter || !!road.perimeterLoop || /perimeter/i.test(road.name || '');
      const isBoardwalk = road.type === 'boardwalk';
      const isRough = road.type === 'gravel' || road.type === 'dirt';
      const spacing = isService ? 13
        : (road.perimeterLoop ? 18
          : (isPerimeter ? 20
            : (isBoardwalk ? 26 : (isRough ? 22 : 22))));
      const start = isService ? 8 : (road.perimeterLoop ? 8 : (isPerimeter ? 12 : 14));
      const endPad = isService ? 4 : 8;
      const startS = Math.min(start, Math.max(2, (road._length - endPad) * 0.5));
      const isRefinery = /refinery/i.test(road.name || '');
      let poolScaleW = Math.max(13, (road.width || 10) + 6.5);
      let poolScaleL = Math.max(18, spacing * 1.32);
      for (let s = startS; s < road._length - endPad + 0.01; s += spacing) {
        const p = CC.sampleRoad(road, s);
        const off = road.width * 0.5 + 2.55;
        const sides = isService
          ? [-1, 1]
          : [((Math.floor(s / spacing) + ri) % 2) ? 1 : -1];
        sides.forEach(function (side) {
          const x = p.x + p.dz * side * off, z = p.z - p.dx * side * off;
          if (onIsland(x, z)) return;
          if (CC.inGoldenDragonLoopInterior && CC.inGoldenDragonLoopInterior(x, z, 0.15)) return;
          if (CC.UNDERPASS && road._index === CC.UNDERPASS.roadIndex &&
              CC.inUnderpassZone && CC.inUnderpassZone(x, z)) return;
          const onBridgeDeck = !!(CC.coast.onBridge && CC.coast.onBridge(p.x, p.z, 0));
          const isDry = dry(x, z);
          if (!isDry && !onBridgeDeck) return;
          if (isDry && !isService && !isRefinery && CC.pointInPaved &&
              CC.pointInPaved(x, z, 1.1)) return;
          // Local +Z of the lamp must point toward the road centreline.
          const yaw = Math.atan2(-p.dz * side, p.dx * side);
          const placed = isDry ? addStreetLamp(scene, x, z, yaw) : null;
          // Bridges already carry their own lamp rigs; still stamp a roadway
          // pool on the deck so every bridge lane stays readable at night.
          if (!placed && !onBridgeDeck) return;
          roadLampCount++;
          const roadY = CC.getSurfaceHeight
            ? CC.getSurfaceHeight(p.x, p.z, { surface: road.type || 'paved' })
            : (CC.roadSurfaceHeightAt ? CC.roadSurfaceHeightAt(p.x, p.z, road)
              : CC.heightAt(p.x, p.z));
          pools.push({
            x: p.x, y: roadY + 0.2, z: p.z,
            yaw: Math.atan2(p.dx, p.dz),
            width: poolScaleW, length: poolScaleL
          });
        });
      }
      if (roadLampCount === 0 && road._length > 8) {
        // Guarantee at least one roadway light pool on very short/odd spur
        // roads where no roadside lamp position is valid.
        const p = CC.sampleRoad(road, road._length * 0.5);
        const roadY = CC.getSurfaceHeight
          ? CC.getSurfaceHeight(p.x, p.z, { surface: road.type || 'paved' })
          : (CC.roadSurfaceHeightAt ? CC.roadSurfaceHeightAt(p.x, p.z, road)
            : CC.heightAt(p.x, p.z));
        pools.push({
          x: p.x, y: roadY + 0.2, z: p.z,
          yaw: Math.atan2(p.dx, p.dz),
          width: Math.max(13, (road.width || 10) + 6.5),
          length: 20
        });
        roadLampCount = 1;
      }
      road._streetLampCount = roadLampCount;
    });
    // Drop any failed roads from the done flag so the late pass can retry them
    // after every expansion/refinery/cartel road definition exists.
    CC.roadDefs.forEach(function (road) {
      if (road._streetLampsDone && !(road._streetLampCount > 0)) road._streetLampsDone = false;
    });
    buildStreetLampPools(scene, pools);
  }
  // Expansion road definitions (NC 12, airbase, bridges, etc.) are registered
  // after the main Details stage; World calls this late pass so they receive
  // lamps and road pools too.
  Details.addMissingStreetLamps = function (scene) {
    buildStreetLamps(scene);
  };

  // Extra roadside furniture: hydrants, jersey barriers and storm drains.
  function buildStreetFurniture(scene) {
    const hydrantMat = getMat('hydrantRed', 0xb23a2e);
    const hydrantCap = getMat('hydrantCap', 0xd8d4c8);
    const concreteMat = getMat('jerseyConcrete', 0xb9b7ac);
    const drainMat = getMat('stormDrain', 0x22262a);
    const onIsland = function (x, z) {
      return !!(CC.PortalIsland && CC.PortalIsland.onIsland && CC.PortalIsland.onIsland(x, z));
    };
    // Roadside barriers must never be dropped into a shop frontage, motel or
    // the Harbor Realty driveway where they read as random concrete blocks.
    const serviceZones = CC.serviceZones ? CC.serviceZones() : {};
    const serviceLotNames = ['nightclub', 'pawn', 'liquor', 'postOffice',
      'massage', 'gunStore', 'chinese', 'motel', 'realty'];
    const insideServiceLot = function (x, z, margin) {
      const m = margin == null ? 2.4 : margin;
      for (let i = 0; i < serviceLotNames.length; i++) {
        const q = serviceZones[serviceLotNames[i]];
        if (!q) continue;
        if (x >= q.x - q.w * 0.5 - m && x <= q.x + q.w * 0.5 + m &&
            z >= q.z - q.h * 0.5 - m && z <= q.z + q.h * 0.5 + m) return true;
      }
      return false;
    };
    CC.roadDefs.filter(function (r) { return r.type === 'paved'; }).forEach(function (road, ri) {
      for (let s = 26; s < road._length - 10; s += 52) {
        const p = CC.sampleRoad(road, s);
        const side = ((Math.floor(s / 52) + ri) % 2) ? 1 : -1;
        const off = road.width * 0.5 + 2.2;
        let x = p.x + p.dz * side * off, z = p.z - p.dx * side * off;
        if (!dry(x, z) || onIsland(x, z)) continue;
        if (CC.UNDERPASS && road._index === CC.UNDERPASS.roadIndex &&
            CC.inUnderpassZone && CC.inUnderpassZone(x, z)) continue;
        const yaw = Math.atan2(-p.dx, -p.dz);
        const roll = (ri * 7 + Math.floor(s / 52)) % 5;
        if (roll === 0 || roll === 1) {
          // No hydrants on roads with no houses (or far from their homes).
          if (CC.roadsideHasHome && !CC.roadsideHasHome(road, x, z, 80)) continue;
          // Move a hydrant clear of the new Gun Store approach driveway or
          // roadside sign pad instead of leaving it in the carriageway.
          if (CC.pointInPaved && CC.pointInPaved(x, z, 1.2)) {
            let moved = false;
            const shifts = [8, -8, 14, -14, 22, -22, 30, -30];
            for (let mi = 0; mi < shifts.length && !moved; mi++) {
              const s2 = s + shifts[mi];
              if (s2 < 6 || s2 > road._length - 6) continue;
              const p2 = CC.sampleRoad(road, s2);
              const tx = p2.x + p2.dz * side * off, tz = p2.z - p2.dx * side * off;
              if (!dry(tx, tz) || onIsland(tx, tz)) continue;
              if (CC.pointInPaved && CC.pointInPaved(tx, tz, 1.2)) continue;
              if (CC.roadClearance && CC.roadClearance(tx, tz, 0.5) < 0.3) continue;
              x = tx; z = tz; moved = true;
            }
            if (!moved) continue;
          }
          // Keep hydrants spaced apart across all street-dressing passes.
          if (CC.claimStreetProp && !CC.claimStreetProp('hydrant', x, z, 18)) continue;
          const y = CC.heightAt(x, z);
          // Fire hydrant: prefer the instanced Sketchfab hydrant model.
          const queued = CC.ModelAdapter && typeof CC.ModelAdapter.canInstance === 'function' &&
            CC.ModelAdapter.canInstance('sk_hydrant') &&
            CC.ModelAdapter.queueInstance('sk_hydrant', { x: x, y: y, z: z, rotation: yaw });
          if (!queued) {
            const g = new THREE.Group();
            g.add(cylinder(0.17, 0.22, 0.85, 8, hydrantMat, 0, 0.42, 0));
            g.add(box(0.52, 0.15, 0.15, hydrantMat, 0, 0.58, 0));
            g.add(box(0.15, 0.15, 0.52, hydrantMat, 0, 0.58, 0));
            const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 5), hydrantCap);
            cap.position.y = 0.88;
            g.add(cap);
            g.position.set(x, y, z);
            g.rotation.y = yaw;
            scene.add(g);
          }
          Details.hydrants = (Details.hydrants || 0) + 1;
        } else if (roll === 2 || roll === 3) {
          // Jersey barrier, offset a bit further out.
          const bx = p.x + p.dz * side * (off + 1.6), bz = p.z - p.dx * side * (off + 1.6);
          if (!dry(bx, bz) || onIsland(bx, bz) || insideServiceLot(bx, bz)) continue;
          const bar = box(3.0, 0.45, 0.7, concreteMat, 0, 0.22, 0);
          const barTop = box(2.4, 0.55, 0.42, concreteMat, 0, 0.7, 0);
          const grp = new THREE.Group();
          grp.add(bar, barTop);
          grp.position.set(bx, CC.heightAt(bx, bz), bz);
          grp.rotation.y = yaw;
          scene.add(grp);
        } else {
          // Storm drain grate at the road edge.
          const dxp = p.x + p.dz * side * (road.width * 0.5 + 0.4);
          const dzp = p.z - p.dx * side * (road.width * 0.5 + 0.4);
          if (!dry(dxp, dzp) || onIsland(dxp, dzp)) continue;
          const grate = box(1.4, 0.06, 0.7, drainMat, 0, 0.03, 0);
          grate.position.set(dxp, CC.heightAt(dxp, dzp), dzp);
          grate.rotation.y = yaw;
          scene.add(grate);
        }
      }
    });
  }

  /* ---------- telephone poles and power lines ---------- */
  const wirePoints = [];
  const _wireScratch = { dist: 0, t: 0, x: 0, z: 0, dx: 0, dz: 0 };

  // A wire may not cut through a raised deck, its rail, or the swept volume of
  // an opening draw leaf. Checking the whole span (not just its endpoints)
  // stops the long wire between two bank poles from crossing the bridge.
  function wireHitsBridge(a, b, sag, clearance) {
    const segs = CC.bridgeSegments || [];
    if (!segs.length) return false;
    const span = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(8, Math.ceil(span / 4));
    const B = CC.BRIDGE;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = U.lerp(a.x, b.x, t);
      const z = U.lerp(a.z, b.z, t);
      const y = U.lerp(a.y, b.y, t) - Math.sin(t * Math.PI) * (sag || 0);
      for (let k = 0; k < segs.length; k++) {
        const s = segs[k];
        const r = U.distanceToSegment(x, z, s.ax, s.az, s.bx, s.bz, _wireScratch);
        if (r.dist > s.width * 0.5 + 1.6) continue;
        const maxDeck = C.SEA_LEVEL + B.deckHeight + (s.drawbridge ? B.drawLift : 0);
        if (y < maxDeck + (clearance || 1.5)) return true;
      }
    }
    return false;
  }

  // Causeway roads run on underground power (green transformers only):
  // no poles on them, and no wire may cross under/through their corridor
  // (the sagging spans near the bridge landing were ducking under the deck).
  function nearCauseway(x, z, radius) {
    const cws = (CC.NortheastExpansion && CC.NortheastExpansion.userCauseways) || [];
    const lim = radius || 16;
    for (let ci = 0; ci < cws.length; ci++) {
      const smp = cws[ci].samples || [];
      for (let si = 0; si < smp.length; si++) {
        const dx = x - smp[si].x, dz = z - smp[si].z;
        if (dx * dx + dz * dz < lim * lim) return true;
      }
      if (!smp.length && cws[ci].def && cws[ci].def.points) {
        const pts = cws[ci].def.points;
        for (let pi = 0; pi < pts.length; pi++) {
          const px = Array.isArray(pts[pi]) ? pts[pi][0] : pts[pi].x;
          const pz = Array.isArray(pts[pi]) ? pts[pi][1] : pts[pi].z;
          const ddx = x - px, ddz = z - pz;
          if (ddx * ddx + ddz * ddz < lim * lim) return true;
        }
      }
    }
    return false;
  }

  function addWire(a, b, sag) {
    if (nearCauseway((a.x + b.x) / 2, (a.z + b.z) / 2, 20)) return;
    if (wireHitsBridge(a, b, sag, 1.5)) {
      Details.bridgeWiresSkipped = (Details.bridgeWiresSkipped || 0) + 1;
      return;
    }
    const steps = 7;
    let prev = a;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const p = {
        x: U.lerp(a.x, b.x, t),
        y: U.lerp(a.y, b.y, t) - Math.sin(t * Math.PI) * sag,
        z: U.lerp(a.z, b.z, t)
      };
      wirePoints.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
      prev = p;
    }
  }

  function addTelephonePole(scene, x, z) {
    const y = CC.heightAt(x, z);
    const g = markRoadside(new THREE.Group(), 'telephonePole');
    g.add(cylinder(0.18, 0.25, 7.6, 7, getMat('telPole', 0x6f563f), 0, 3.8, 0));
    g.add(box(2.7, 0.15, 0.17, getMat('telCross', 0x7d6247), 0, 7.0, 0));
    [-0.98, 0, 0.98].forEach(function (dx) {
      g.add(cylinder(0.1, 0.1, 0.22, 6, getMat('insulator', 0xcbd6d2), dx, 7.22, 0));
    });
    g.position.set(x, y, z);
    scene.add(g);
    Details.telephonePoles++;
    return [-0.98, 0, 0.98].map(function (dx) {
      return { x: x + dx, y: y + 7.32, z: z };
    });
  }

  function buildTelephonePoles(scene) {
    const onIsland = function (x, z) {
      return !!(CC.PortalIsland && CC.PortalIsland.onIsland && CC.PortalIsland.onIsland(x, z));
    };
    const paved = CC.roadDefs.filter(function (r) { return r.type === 'paved'; });
    const homes = CC.World.obstacles.filter(function (o) { return o.type === 'home'; });
    const stops = Details.busStops || [];
    Details.telephonePolesSkipped = 0;
    Details.telephonePolesCrossingRoads = 0;
    const cwDefs = (CC.NortheastExpansion && CC.NortheastExpansion.userCauseways) || [];
    paved.forEach(function (road, ri) {
      // No overhead power on raised causeways: power runs underground
      // there, served by the green transformer boxes on the landside.
      if (cwDefs.some(function (c) { return c.def === road; })) return;
      const poles = [];
      const spacing = 58;
      for (let s = 14; s < road._length - 8; s += spacing) {
        const p = CC.sampleRoad(road, s);
        const side = ((Math.floor(s / spacing) + ri) % 2) ? 1 : -1;
        const off = road.width * 0.5 + 7.5;
        const x = p.x + p.dz * side * off, z = p.z - p.dx * side * off;
        if (CC.UNDERPASS && road._index === CC.UNDERPASS.roadIndex &&
            CC.inUnderpassZone && CC.inUnderpassZone(x, z)) continue;
        if (CC.coast.isWater(x, z) || CC.surfaceAt(x, z) === 'water') continue;
        if (onIsland(x, z)) { Details.telephonePolesSkipped++; continue; }
        if (CC.inGoldenDragonLoopInterior && CC.inGoldenDragonLoopInterior(x, z, 0.15)) { Details.telephonePolesSkipped++; continue; }
        if (nearCauseway(x, z, 18)) { Details.telephonePolesSkipped++; continue; }
        // Keep poles out of the refinery service-road / compound corridor.
        if (CC.isOilRefineryClearZone && CC.isOilRefineryClearZone(x, z, 1.0)) {
          Details.telephonePolesSkipped++;
          continue;
        }
        // A pole offset from one road can still land in the middle of the
        // crossing street at an intersection, or on top of a bus shelter.
        const clear = CC.roadClearance ? CC.roadClearance(x, z, 1.4) : 99;
        const nearStop = stops.some(function (b) {
          return U.distance2D(x, z, b.x, b.z) < 5.5;
        });
        if (clear < 2.2 || nearStop) {
          Details.telephonePolesSkipped++;
          continue;
        }
        if (clear < 0) Details.telephonePolesCrossingRoads++;
        poles.push(addTelephonePole(scene, x, z));
      }
      for (let i = 1; i < poles.length; i++) {
        for (let k = 0; k < 3; k++) addWire(poles[i - 1][k], poles[i][k], 0.65);
      }
      poles.forEach(function (tops) {
        let best = null, bestD = 24;
        homes.forEach(function (h) {
          const d = U.distance2D(tops[1].x, tops[1].z, h.x, h.z);
          if (d < bestD) { bestD = d; best = h; }
        });
        if (best) {
          addWire(tops[1], { x: best.x, y: CC.heightAt(best.x, best.z) + 3.6, z: best.z }, 1.1);
        }
      });
    });
    if (wirePoints.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(wirePoints, 3));
      scene.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x2b3033 })));
    }
    // Last-pass safety net for any pole whose base still touches the asphalt.
    if (CC.roadClearance) {
      const placed = [];
      scene.traverse(function (o) { if (o.name === 'telephonePole') placed.push(o); });
      placed.forEach(function (g) {
        if (CC.roadClearance(g.position.x, g.position.z, 0.3) < 0) {
          Details.telephonePolesCrossingRoads++;
          if (g.parent) g.parent.remove(g);
        }
      });
    }
  }

  /* ---------- painted sports surfaces ---------- */
  function paintRect(scene, x0, z0, x1, z1, y, color) {
    const b = buffer();
    quad(b, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);
    commitBuffer(scene, b, color);
    // Painted surfaces (paths, aprons, skate park, pools) are kept clear of
    // grass; the green park lawn patch is left open so PSXGrass fills it.
    if (color !== 0x669c55) {
      (CC._pavedRects = CC._pavedRects || []).push({
        x0: Math.min(x0, x1), z0: Math.min(z0, z1),
        x1: Math.max(x0, x1), z1: Math.max(z0, z1)
      });
    }
  }
  function paintLine(scene, x0, z0, x1, z1, y, color, thick) {
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len * thick * 0.5, nz = dx / len * thick * 0.5;
    const b = buffer();
    quad(b, [x0 + nx, y, z0 + nz], [x1 + nx, y, z1 + nz],
      [x1 - nx, y, z1 - nz], [x0 - nx, y, z0 - nz]);
    commitBuffer(scene, b, color);
  }
  // Terrain-conforming painted pavement/line helpers. These follow CC.heightAt
  // at every vertex so roadside lots stay visible on gently sloping ground.
  // Passing a material creates a UV-mapped textured patch (asphalt aprons).
  function paintGroundRect(scene, x0, z0, x1, z1, color, lift, material) {
    const minX = Math.min(x0, x1), maxX = Math.max(x0, x1);
    const minZ = Math.min(z0, z1), maxZ = Math.max(z0, z1);
    const yLift = lift == null ? 0.09 : lift;
    const nx = Math.max(1, Math.ceil((maxX - minX) / 4));
    const nz = Math.max(1, Math.ceil((maxZ - minZ) / 4));
    const xs = [], zs = [];
    for (let i = 0; i <= nx; i++) xs.push(U.lerp(minX, maxX, i / nx));
    for (let j = 0; j <= nz; j++) zs.push(U.lerp(minZ, maxZ, j / nz));
    const b = buffer();
    if (material) { b.material = material; b.uv = []; }
    // Ground lots follow the terrain base, never an elevated bridge deck that
    // happens to overlap the lot edge (Burger Bay's front lot touches the
    // Main Street Bridge approach; using heightAt lifted the entire lot and
    // its surface patch to bridge height, floating cars and pedestrians).
    const baseY = function (x, z) {
      if (CC.groundHeightAt) return CC.groundHeightAt(x, z);
      return CC.heightAt(x, z);
    };
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const xa = xs[i], xb = xs[i + 1], za = zs[j], zb = zs[j + 1];
        quad(b,
          [xa, baseY(xa, za) + yLift, za],
          [xb, baseY(xb, za) + yLift, za],
          [xb, baseY(xb, zb) + yLift, zb],
          [xa, baseY(xa, zb) + yLift, zb]);
      }
    }
    const mesh = commitBuffer(scene, b, color);
    if (material && mesh) {
      // Textured ground patches (parking lots, driveways, aprons) double as
      // drivable/walkable paved surfaces and block grass/tree placement.
      mesh.userData.paved = true;
      mesh.receiveShadow = true;
      mesh.castShadow = false;
    }
    (CC._pavedRects = CC._pavedRects || []).push({ x0: minX, z0: minZ, x1: maxX, z1: maxZ });
  }
  function paintGroundLine(scene, x0, z0, x1, z1, color, thick, lift) {
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz) || 1;
    const yLift = lift == null ? 0.15 : lift;
    const nx = -dz / len * thick * 0.5, nz = dx / len * thick * 0.5;
    const segs = Math.max(1, Math.ceil(len / 3));
    const b = buffer();
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const ax = U.lerp(x0, x1, t0), az = U.lerp(z0, z1, t0);
      const bx = U.lerp(x0, x1, t1), bz = U.lerp(z0, z1, t1);
      const ay = CC.heightAt(ax, az) + yLift, by = CC.heightAt(bx, bz) + yLift;
      quad(b, [ax + nx, ay, az + nz], [bx + nx, by, bz + nz],
        [bx - nx, by, bz - nz], [ax - nx, ay, az - nz]);
    }
    commitBuffer(scene, b, color);
  }
  function paintGroundDashes(scene, x0, z0, x1, z1, color, thick, lift, dash, gap) {
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz) || 1;
    const ux = dx / len, uz = dz / len;
    const d = dash || 2.0, g = gap || 2.0;
    for (let s = 0; s + d <= len; s += d + g) {
      paintGroundLine(scene,
        x0 + ux * s, z0 + uz * s,
        x0 + ux * (s + d), z0 + uz * (s + d),
        color, thick, lift);
    }
  }
  function paintCircle(scene, cx, cz, r, y, color, segments) {
    const b = buffer(), n = segments || 32;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, a2 = (i + 1) / n * Math.PI * 2;
      quad(b, [cx, y, cz], [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r],
        [cx + Math.cos(a2) * r, y, cz + Math.sin(a2) * r], [cx, y, cz]);
    }
    commitBuffer(scene, b, color);
  }
  function paintArc(scene, cx, cz, r, y, color, thick, a0, a1) {
    const steps = Math.max(4, Math.ceil(Math.abs(a1 - a0) * 12));
    for (let i = 0; i < steps; i++) {
      const t0 = a0 + (a1 - a0) * i / steps, t1 = a0 + (a1 - a0) * (i + 1) / steps;
      paintLine(scene, cx + Math.cos(t0) * r, cz + Math.sin(t0) * r,
        cx + Math.cos(t1) * r, cz + Math.sin(t1) * r, y, color, thick);
    }
  }
  function fenceRun(group, ax, az, bx, bz, baseY, material, height, spacing, modelId) {
    if (CC.FenceSystem && CC.FenceSystem.buildWoodRun) {
      const panels = CC.FenceSystem.buildWoodRun(group, ax, az, bx, bz, baseY, material, height, spacing, modelId);
      if (panels && panels.length && panels[0].kind === 'instance') {
        Details.modelFences = (Details.modelFences || 0) + panels.length;
      }
      return;
    }
    // Legacy fallback if FenceSystem is unavailable.
    const len = Math.hypot(bx - ax, bz - az) || 1;
    const yaw = Math.atan2(-(bz - az), bx - ax);
    const n = Math.max(1, Math.floor(len / (spacing || 2.4)));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      group.add(box(0.16, height, 0.16, material,
        U.lerp(ax, bx, t), baseY + height * 0.5, U.lerp(az, bz, t)));
    }
    [height * 0.42, height * 0.82].forEach(function (ry) {
      const rail = box(len, 0.12, 0.1, material, (ax + bx) * 0.5, baseY + ry, (az + bz) * 0.5);
      rail.rotation.y = yaw;
      group.add(rail);
    });
  }

  // Last-pass safety net: any ordinary fence mesh whose world footprint lands
  // on a road or its paved shoulder is removed. Instanced home fences already
  // filter each rail while it is generated, so they are skipped here.
  const fenceBounds = new THREE.Box3();
  function auditFenceClearance(scene) {
    let removed = 0;
    if (!CC.roadClearance) return removed;
    scene.updateMatrixWorld(true);
    const fences = [];
    scene.traverse(function (mesh) {
      if (!mesh.isMesh || mesh.isInstancedMesh || !mesh.geometry) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const named = materials.some(function (m) { return /fence/i.test((m && m.name) || ''); });
      if (named) fences.push(mesh);
    });
    for (let f = 0; f < fences.length; f++) {
      const mesh = fences[f];
      fenceBounds.setFromObject(mesh);
      if (fenceBounds.isEmpty()) continue;
      const min = fenceBounds.min, max = fenceBounds.max;
      let crossing = false;
      for (let ix = 0; ix <= 2 && !crossing; ix++) {
        for (let iz = 0; iz <= 2 && !crossing; iz++) {
          const x = U.lerp(min.x, max.x, ix * 0.5);
          const z = U.lerp(min.z, max.z, iz * 0.5);
          if (CC.roadClearance(x, z, 0.05) < 0) crossing = true;
        }
      }
      if (crossing && mesh.parent) {
        mesh.parent.remove(mesh);
        removed++;
      }
    }
    return removed;
  }

  // Same last-pass net for traffic-light masts, street lamps and utility poles.
  // Check the BASE of each tagged prop, not its arm or sign head: lights are
  // supposed to hang over the road, but their posts must stand beside it.
  const poleWorld = new THREE.Vector3();
  function auditPoleClearance(scene) {
    let removed = 0;
    if (!CC.roadClearance) return removed;
    scene.updateMatrixWorld(true);
    const poles = [];
    scene.traverse(function (o) {
      let root = null;
      if (o.userData && o.userData.roadside) {
        root = o;
      } else if (o.isMesh && o.parent === scene) {
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        const name = (m && m.name) || '';
        if (/pole|lamp|tel/i.test(name) && !/lightBox|lampGlow|clubNeon|visor/i.test(name)) root = o;
      }
      if (root && poles.indexOf(root) === -1) poles.push(root);
    });
    for (let i = 0; i < poles.length; i++) {
      const g = poles[i];
      g.getWorldPosition(poleWorld);
      if (CC.roadClearance(poleWorld.x, poleWorld.z, 0.3) >= 0) continue;
      const kind = (g.userData && g.userData.roadsideKind) || '';
      if (kind === 'telephonePole' && Details.telephonePoles > 0) Details.telephonePoles--;
      if (kind === 'streetLamp' && Details.streetLamps > 0) Details.streetLamps--;
      if (g.parent) g.parent.remove(g);
      removed++;
    }
    return removed;
  }

  /* ---------- community park ---------- */
  function buildPark(scene) {
    const q = CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.park;
    if (!q) return;
    const y = CC.heightAt(q.x, q.z);
    const g = new THREE.Group();
    g.position.set(q.x, y, q.z);
    const P = function (lx, lz) { return [q.x + lx, q.z + lz]; };
    const white = 0xf2f0e6;
    const wood = getMat('parkWood', 0xb08a5c);
    const metal = getMat('parkMetal', 0x8f9799);

    // Walking paths and the park lawn.
    paintRect(scene, q.x - q.w * 0.5 + 3, q.z + 3, q.x + q.w * 0.5 - 3, q.z + 9, y + 0.05, 0xb9aa81);
    paintRect(scene, q.x - 3, q.z - q.h * 0.5 + 3, q.x + 3, q.z + q.h * 0.5 - 3, y + 0.05, 0xb9aa81);

    // ---- baseball / softball diamond ----
    const bx = -39, bz = -20;
    paintCircle(scene, q.x + bx + 10, q.z + bz, 22, y + 0.06, 0x6ea35a, 40);
    paintCircle(scene, q.x + bx + 10, q.z + bz, 10.5, y + 0.07, 0xb07a4e, 28);
    paintLine(scene, q.x + bx, q.z + bz, q.x + bx + 10, q.z + bz - 10, y + 0.09, white, 0.35);
    paintLine(scene, q.x + bx + 10, q.z + bz - 10, q.x + bx + 20, q.z + bz, y + 0.09, white, 0.35);
    paintLine(scene, q.x + bx + 20, q.z + bz, q.x + bx + 10, q.z + bz + 10, y + 0.09, white, 0.35);
    paintLine(scene, q.x + bx + 10, q.z + bz + 10, q.x + bx, q.z + bz, y + 0.09, white, 0.35);
    paintArc(scene, q.x + bx + 10, q.z + bz, 4.5, y + 0.09, white, 0.3, -1.15, 1.15);
    [[bx, bz], [bx + 10, bz - 10], [bx + 20, bz], [bx + 10, bz + 10]].forEach(function (p, i) {
      const base = box(i === 0 ? 0.9 : 1.1, 0.14, i === 0 ? 0.7 : 1.1, getMat('baseWhite', white),
        p[0], 0.13, p[1]);
      g.add(base);
    });
    g.add(cylinder(1.1, 1.3, 0.18, 12, getMat('mound', 0xb07a4e), bx + 10, 0.09, bz));
    // Backstop and dugouts.
    fenceRun(g, bx - 5, bz - 8, bx - 5, bz + 8, 0, metal, 3.4, 2.2);
    fenceRun(g, bx - 5, bz - 8, bx + 1, bz - 8, 0, metal, 3.4, 2.2);
    fenceRun(g, bx - 5, bz + 8, bx + 1, bz + 8, 0, metal, 3.4, 2.2);
    [-8, 8].forEach(function (off) {
      g.add(box(5, 2.3, 3, getMat('dugout', 0xa8a49a), bx - 1, 1.15, bz + off));
      g.add(box(5.6, 0.25, 3.6, metal, bx - 1, 2.45, bz + off));
    });
    for (let r = 0; r < 3; r++) {
      g.add(box(8, 0.28, 0.7, wood, bx - 9 - r * 0.8, 0.4 + r * 0.42, bz));
    }

    // ---- soccer pitch ----
    const sx = 25, sz = -18;
    paintRect(scene, q.x + sx - 24, q.z + sz - 15, q.x + sx + 24, q.z + sz + 15, y + 0.06, 0x669c55);
    [[sx - 24, sz - 15, sx + 24, sz - 15], [sx - 24, sz + 15, sx + 24, sz + 15],
     [sx - 24, sz - 15, sx - 24, sz + 15], [sx + 24, sz - 15, sx + 24, sz + 15],
     [sx - 24, sz, sx + 24, sz]].forEach(function (l) {
      paintLine(scene, q.x + l[0], q.z + l[1], q.x + l[2], q.z + l[3], y + 0.08, white, 0.3);
    });
    paintArc(scene, q.x + sx, q.z + sz, 5, y + 0.08, white, 0.3, 0, Math.PI * 2);
    [-1, 1].forEach(function (side) {
      const gx = sx + side * 24;
      paintRect(scene, q.x + gx - side * 6, q.z + sz - 7, q.x + gx, q.z + sz + 7, y + 0.07, 0xb4b0a4);
      [-4, 4].forEach(function (oz) { g.add(cylinder(0.12, 0.12, 3, 6, getMat('goalPost', white), gx, 1.5, sz + oz)); });
      g.add(cylinder(0.12, 0.12, 8, 6, getMat('goalPost', white), gx, 1.5, sz));
    });

    // ---- basketball court ----
    const kx = -30, kz = 25;
    paintRect(scene, q.x + kx - 15, q.z + kz - 9, q.x + kx + 15, q.z + kz + 9, y + 0.06, 0x565b5c);
    [[kx - 15, kz - 9, kx + 15, kz - 9], [kx - 15, kz + 9, kx + 15, kz + 9],
     [kx - 15, kz - 9, kx - 15, kz + 9], [kx + 15, kz - 9, kx + 15, kz + 9],
     [kx, kz - 9, kx, kz + 9]].forEach(function (l) {
      paintLine(scene, q.x + l[0], q.z + l[1], q.x + l[2], q.z + l[3], y + 0.08, white, 0.28);
    });
    paintArc(scene, q.x + kx, q.z + kz, 3, y + 0.08, white, 0.28, 0, Math.PI * 2);
    [-1, 1].forEach(function (side) {
      const hx = kx + side * 13;
      g.add(cylinder(0.16, 0.2, 3.6, 8, metal, hx, 1.8, kz));
      g.add(box(0.2, 1.2, 1.9, getMat('backboard', 0xe9edf0), hx - side * 0.5, 3.4, kz));
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 6, 14), getMat('rim', 0xd9672f));
      rim.rotation.x = -Math.PI / 2;
      rim.position.set(hx - side * 1.3, 3.05, kz);
      g.add(rim);
    });

    // ---- two tennis courts ----
    // Shifted slightly west to leave room for the skate park along the east edge.
    [-6, 6].forEach(function (off) {
      const tx = 16 + off, tz = 26;
      paintRect(scene, q.x + tx - 5.5, q.z + tz - 11, q.x + tx + 5.5, q.z + tz + 11, y + 0.06, 0x3f7f8c);
      [[tx - 5, tz - 10, tx + 5, tz - 10], [tx - 5, tz + 10, tx + 5, tz + 10],
       [tx - 5, tz - 10, tx - 5, tz + 10], [tx + 5, tz - 10, tx + 5, tz + 10],
       [tx - 5, tz, tx + 5, tz]].forEach(function (l) {
        paintLine(scene, q.x + l[0], q.z + l[1], q.x + l[2], q.z + l[3], y + 0.08, white, 0.18);
      });
      g.add(cylinder(0.09, 0.09, 1.2, 6, metal, tx - 5.7, 0.6, tz));
      g.add(cylinder(0.09, 0.09, 1.2, 6, metal, tx + 5.7, 0.6, tz));
      const net = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 1),
        new THREE.MeshLambertMaterial({ color: 0xdedede, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
      net.position.set(tx, 0.55, tz);
      g.add(net);
    });

    // ---- jungle gym / playground ----
    const jx = -4, jz = 39;
    paintRect(scene, q.x + jx - 9, q.z + jz - 7, q.x + jx + 9, q.z + jz + 7,
      y + 0.055, 0xc98c61);
    const playMetal = getMat('playMetal', 0xd1543f);
    const playDeck = getMat('playDeck', 0xe0b36b);
    const ladderWood = getMat('ladderWood', 0xa97845);
    const slideMat = getMat('slide', 0xd8703f);
    const swingSeat = getMat('swingSeat', 0xc45d3f);
    // Four corner posts, two raised decks and a connecting bridge.
    [[-7, -4], [-1, -4], [-7, 2], [-1, 2]].forEach(function (p) {
      g.add(cylinder(0.12, 0.14, 4.8, 6, playMetal, jx + p[0], 2.4, jz + p[1]));
    });
    g.add(box(6.6, 0.22, 4.2, playDeck, jx - 4, 2.5, jz - 1));
    g.add(box(5.2, 0.22, 3.6, playDeck, jx + 2, 3.9, jz + 0.5));
    g.add(box(3.2, 0.18, 1.1, playMetal, jx + 1.1, 3.75, jz - 0.8));
    // Ladders and rungs up to each deck.
    [-5.2, -2.8].forEach(function (x) {
      g.add(cylinder(0.07, 0.07, 2.6, 5, playMetal, jx + x, 1.3, jz - 4.1));
    });
    for (let i = 0; i < 6; i++) {
      g.add(box(2.6, 0.1, 0.1, ladderWood, jx - 4, 0.45 + i * 0.42, jz - 4.1));
    }
    [-0.2, 1.8].forEach(function (x) {
      g.add(cylinder(0.07, 0.07, 4.1, 5, playMetal, jx + x, 2.05, jz - 1.3));
    });
    for (let i = 0; i < 8; i++) {
      g.add(box(2.2, 0.1, 0.1, ladderWood, jx + 0.8, 0.5 + i * 0.45, jz - 1.3));
    }
    // Monkey bars, climbing wall and two slides.
    [-3.2, 0.2].forEach(function (x) {
      g.add(cylinder(0.09, 0.09, 3.8, 5, playMetal, jx + x, 1.9, jz + 4.2));
    });
    g.add(box(3.8, 0.14, 0.14, playMetal, jx - 1.5, 3.75, jz + 4.2));
    for (let i = 0; i < 5; i++) {
      g.add(box(0.14, 0.55, 0.14, playMetal, jx - 3.1 + i * 0.8, 3.45, jz + 4.2));
    }
    const climb = box(2.8, 2.6, 0.18, getMat('climbWall', 0x5fa0a8), jx - 4, 1.3, jz + 3.9);
    climb.rotation.x = -0.28;
    g.add(climb);
    for (let i = 0; i < 8; i++) {
      g.add(box(0.4, 0.16, 0.22, playMetal,
        jx - 5 + (i % 4) * 0.65, 0.7 + Math.floor(i / 4) * 1.1, jz + 4.1));
    }
    const slideA = box(1.5, 0.18, 5.2, slideMat, jx - 4, 1.35, jz - 5.4);
    slideA.rotation.x = -0.42;
    g.add(slideA);
    const slideB = box(1.4, 0.18, 4.6, getMat('slideBlue', 0x4f93c4), jx + 3.4, 2.0, jz + 4.4);
    slideB.rotation.x = 0.38;
    g.add(slideB);
    // Swing frame and tyre swing complete the playground.
    [-6.5, -2.5].forEach(function (x) {
      g.add(cylinder(0.09, 0.11, 3.2, 6, metal, jx + x, 1.6, jz + 5.8));
    });
    g.add(box(4.4, 0.14, 0.14, metal, jx - 4.5, 3.2, jz + 5.8));
    [-5.6, -3.4].forEach(function (x) {
      g.add(box(0.05, 1.6, 0.05, metal, jx + x, 2.4, jz + 5.8));
      g.add(box(0.9, 0.1, 0.35, swingSeat, jx + x, 1.6, jz + 5.8));
    });
    Details.parkJungleGym = true;

    // ---- skate park ----
    const skx = 38, skz = 26;
    paintRect(scene, q.x + skx - 10, q.z + skz - 10, q.x + skx + 10, q.z + skz + 10,
      y + 0.055, 0x6a7075);
    const skateMetal = getMat('skateMetal', 0x9aa3a8);
    const skateCoping = getMat('skateCoping', 0xd6dde0);
    const skateWallMat = getMat('skateWall', 0x555d62);
    const rampMat = getMat('skateRamp', 0x8a9296);
    const skateSurfaces = [];
    const addSkateFloor = function (cx, cz, hw, hd) {
      if (CC.addStaticSurfacePatchRect) {
        CC.addStaticSurfacePatchRect(q.x + cx, q.z + cz, hw, hd, y + 0.06, 0);
      }
    };
    const addSkateObstacle = function (cx, cz, hx, hz) {
      if (CC.World && CC.World.obstacles) {
        CC.World.obstacles.push({
          x: q.x + cx, z: q.z + cz, box: true, hx: hx, hz: hz,
          r: Math.hypot(hx, hz), y: y, type: 'skatePark'
        });
      }
    };
    addSkateFloor(skx, skz, 10, 10);
    // Perimeter walls: east/north/south are solid, and the west wall has a
    // 4 m entrance gap centred on the park so walkers can step inside.
    g.add(box(0.4, 1.1, 19, skateWallMat, skx + 9, 0.55, skz));
    addSkateObstacle(skx + 9, skz, 0.2, 9.5);
    g.add(box(19, 1.1, 0.4, skateWallMat, skx, 0.55, skz - 9));
    addSkateObstacle(skx, skz - 9, 9.5, 0.2);
    g.add(box(19, 1.1, 0.4, skateWallMat, skx, 0.55, skz + 9));
    addSkateObstacle(skx, skz + 9, 9.5, 0.2);
    [-5.75, 5.75].forEach(function (zo) {
      g.add(box(0.4, 1.1, 7.5, skateWallMat, skx - 9, 0.55, skz + zo));
      addSkateObstacle(skx - 9, skz + zo, 0.2, 3.75);
    });
    // Quarter pipes on two ends and a central funbox with a rail.
    [-6.4, 6.4].forEach(function (off) {
      const ramp = box(10, 0.3, 4.4, rampMat, skx, 1.1, skz + off);
      ramp.rotation.x = off < 0 ? -0.42 : 0.42;
      g.add(ramp);
      skateSurfaces.push({
        axis: 'x', cx: skx, cy: 1.1, cz: skz + off,
        w: 10, h: 0.3, d: 4.4, angle: ramp.rotation.x,
        c: Math.cos(ramp.rotation.x), s: Math.sin(ramp.rotation.x)
      });
      g.add(cylinder(0.16, 0.16, 10, 8, skateCoping, skx, 2.0, skz + off * 0.62)
        .rotateZ(Math.PI / 2));
    });
    [-5.6, 5.6].forEach(function (off) {
      const ramp = box(4.4, 0.3, 8, rampMat, skx + off, 1.1, skz);
      ramp.rotation.z = off < 0 ? 0.42 : -0.42;
      g.add(ramp);
      skateSurfaces.push({
        axis: 'z', cx: skx + off, cy: 1.1, cz: skz,
        w: 4.4, h: 0.3, d: 8, angle: ramp.rotation.z,
        c: Math.cos(ramp.rotation.z), s: Math.sin(ramp.rotation.z)
      });
    });
    g.add(box(4.4, 1.3, 3.4, rampMat, skx, 0.65, skz));
    addSkateObstacle(skx, skz, 2.2, 1.7);
    const railTop = cylinder(0.09, 0.09, 4.6, 6, skateMetal, skx, 1.5, skz + 2.4);
    railTop.rotation.z = Math.PI / 2;
    g.add(railTop);
    [-2, 2].forEach(function (x) {
      g.add(cylinder(0.06, 0.06, 1.5, 5, skateMetal, skx + x, 0.75, skz + 2.4));
    });
    addShopSign(g, 'SKATE PARK', 8, 1.7, 0x23333a, 0xffd166, skx, 2.6, skz - 9.5, 0);
    Details.parkSkatePark = true;

    // A second, compact skateboard park sits beside the ball fields so players
    // walking the diamond can hop straight onto a quarter pipe or grind rail.
    const s2x = -12, s2z = -38;
    paintRect(scene, q.x + s2x - 6, q.z + s2z - 6, q.x + s2x + 6, q.z + s2z + 6,
      y + 0.055, 0x70787d);
    addSkateFloor(s2x, s2z, 6, 6);
    const s2Ramp = box(7, 0.26, 3.2, rampMat, s2x, 0.95, s2z - 2.4);
    s2Ramp.rotation.x = -0.4; g.add(s2Ramp);
    skateSurfaces.push({
      axis: 'x', cx: s2x, cy: 0.95, cz: s2z - 2.4,
      w: 7, h: 0.26, d: 3.2, angle: s2Ramp.rotation.x,
      c: Math.cos(s2Ramp.rotation.x), s: Math.sin(s2Ramp.rotation.x)
    });
    g.add(cylinder(0.13, 0.13, 7, 8, skateCoping, s2x, 1.7, s2z - 3.1).rotateZ(Math.PI / 2));
    g.add(box(3.4, 0.9, 2.2, rampMat, s2x + 1.2, 0.45, s2z + 2.1));
    addSkateObstacle(s2x + 1.2, s2z + 2.1, 1.7, 1.1);
    const s2Rail = cylinder(0.08, 0.08, 4.2, 6, skateMetal, s2x + 1.2, 1.25, s2z + 3.1);
    s2Rail.rotation.z = Math.PI / 2; g.add(s2Rail);
    [-1, 3.4].forEach(function (lx) {
      g.add(cylinder(0.06, 0.06, 1.25, 5, skateMetal, s2x + lx, 0.62, s2z + 3.1));
    });
    addShopSign(g, 'SKATEBOARD PARK', 7.6, 1.5, 0x23333a, 0xffd166, s2x, 2.4, s2z - 5.2, 0);
    Details.parkSkateboardPark = true;

    // Walkable top height for the tilted ramp slabs. Without this the player
    // (and cars) dropped to the painted ground plane and walked through the
    // ramps; now every ramp top is a solid surface.
    if (CC.registerSurfaceProvider && skateSurfaces.length) {
      CC.registerSurfaceProvider(function (wx, wz) {
        const lx = wx - q.x, lz = wz - q.z;
        // Both skate parks live in this compact local box; reject everything
        // else before touching the ramp list (this runs on every ground query).
        if (lx < -24 || lx > 54 || lz < -52 || lz > 42) return null;
        let best = null;
        for (let i = 0; i < skateSurfaces.length; i++) {
          const e = skateSurfaces[i];
          const dx = lx - e.cx, dz = lz - e.cz;
          const c = e.c, s = e.s;
          let top = null;
          if (e.axis === 'x') {
            if (Math.abs(dx) > e.w * 0.5) continue;
            const v = (dz - s * e.h * 0.5) / c;
            if (Math.abs(v) > e.d * 0.5) continue;
            top = y + e.cy + c * e.h * 0.5 - s * v;
          } else if (e.axis === 'z') {
            if (Math.abs(dz) > e.d * 0.5) continue;
            const u = (dx + s * e.h * 0.5) / c;
            if (Math.abs(u) > e.w * 0.5) continue;
            top = y + e.cy + s * u + c * e.h * 0.5;
          }
          if (top != null && (best == null || top > best)) best = top;
        }
        return best;
      }, true);
    }

    // Park entrance sign, benches, bins and lamps.
    g.add(cylinder(0.14, 0.18, 3, 6, metal, -52, 1.5, 0));
    g.add(cylinder(0.14, 0.18, 3, 6, metal, -52, 1.5, 4));
    const parkSignMat = new THREE.MeshLambertMaterial({ map: signFaceTexture('HARBOR PARK', 'plain') });
    if (CC.blankBackSignMaterial) CC.blankBackSignMaterial(parkSignMat);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 2), parkSignMat);
    sign.position.set(-52, 3.6, 2);
    sign.rotation.y = -Math.PI / 2;
    g.add(sign);
    for (let i = 0; i < 6; i++) {
      const p = P(U.randRange(rng, -46, 46), U.randRange(rng, -40, 24));
      const b = new THREE.Group();
      b.position.set(p[0] - q.x, 0, p[1] - q.z);
      b.add(box(2.2, 0.16, 0.6, wood, 0, 0.55, 0));
      b.add(box(2.2, 0.7, 0.14, wood, 0, 0.95, -0.25));
      attachSketchfabProp(b, 'bench', {
        seed: 'parkbench|' + i,
        target: { width: 2.2, height: 1.25, length: 0.8 }
      });
      g.add(b);
    }
    addSketchfabPropGroup(g, 'trashcan', -49, 0, 6.2, 0, { seed: 'parkbin-a' });
    addSketchfabPropGroup(g, 'trashcan', 49, 0, 6.2, 0, { seed: 'parkbin-b' });
    addSketchfabPropGroup(g, 'rubbish', -47.8, 0.01, 5.9, 0.8,
      { modelId: 'psx_rubbish_c', seed: 'parkrubbish-a' });
    addSketchfabPropGroup(g, 'rubbish', 47.8, 0.01, 6.0, -1.1,
      { modelId: 'psx_rubbish_a', seed: 'parkrubbish-b' });
    [[-48, -40], [46, -38], [-46, 36], [44, 38]].forEach(function (p) {
      g.add(cylinder(0.12, 0.16, 5, 6, metal, p[0], 2.5, p[1]));
      g.add(box(0.9, 0.22, 0.5, getMat('parkLamp', 0xfff0c0), p[0], 5.05, p[1]));
    });

    // A ring of shade trees just inside the boundary. Keep them off every
    // court, playground and skate surface so facilities stay clear.
    const playAreas = [
      [-45, 16, -15, 34],       // basketball
      [4.5, 15, 15.5, 37],      // tennis (west)
      [16.5, 15, 27.5, 37],     // tennis (east)
      [-13, 32, 5, 46],         // jungle gym / playground
      [28, 16, 48, 36]          // skate park
    ];
    const clearOfPlay = function (x, z, pad) {
      if (Math.hypot(x + 29, z + 20) < 24 + pad) return false; // baseball
      if (x > 1 - pad && x < 49 + pad && z > -33 - pad && z < -3 + pad) return false; // soccer
      return !playAreas.some(function (r) {
        return x > r[0] - pad && x < r[2] + pad && z > r[1] - pad && z < r[3] + pad;
      });
    };
    const treeSpots = [];
    for (let i = 0; i < 34; i++) {
      const a = i / 34 * Math.PI * 2;
      const tx = Math.cos(a) * (q.w * 0.5 - 4);
      const tz = Math.sin(a) * (q.h * 0.5 - 4);
      if (!clearOfPlay(tx, tz, 1.5)) continue;
      // Park boundary trees must stay off the surrounding roads and lots.
      if (CC.isSceneryBlocked && CC.isSceneryBlocked(q.x + tx, q.z + tz, 1.2)) continue;
      treeSpots.push([tx, tz]);
    }
    const dummy = new THREE.Object3D();
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.3, 2.4, 5),
      getMat('extraTrunk', C.COLORS.trunk), treeSpots.length);
    const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.2, 0),
      getMat('parkCrown', 0x568f4b), treeSpots.length);
    treeSpots.forEach(function (p, i) {
      const s = U.randRange(rng, 0.85, 1.3);
      dummy.position.set(p[0], 1.2 * s, p[1]); dummy.rotation.set(0, rng() * 6.28, 0); dummy.scale.setScalar(s);
      dummy.updateMatrix(); trunk.setMatrixAt(i, dummy.matrix);
      dummy.position.set(p[0], 3.9 * s, p[1]); dummy.updateMatrix(); crown.setMatrixAt(i, dummy.matrix);
    });
    g.add(trunk); g.add(crown);

    scene.add(g);
    Details.park = true;
    Details.parkFields = 6;
  }

  /* ---------- small farm ---------- */
  const _farmGeoCache = {};
  function farmModel(name, opts) {
    const data = CC.FarmBuildingsData && CC.FarmBuildingsData[name];
    if (!data) return null;
    if (!_farmGeoCache[name]) {
      const b64ToU8 = function (b64) {
        const bin = atob(b64); const u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        return u8;
      };
      const p = new Int16Array(b64ToU8(data.p).buffer);
      const n = new Int16Array(b64ToU8(data.n).buffer);
      const c = b64ToU8(data.c);
      const pos = new Float32Array(p.length);
      const nrm = new Float32Array(n.length);
      const col = new Float32Array(c.length);
      for (let i = 0; i < p.length; i++) pos[i] = p[i] / 1000;
      for (let i = 0; i < n.length; i++) nrm[i] = n[i] / 1000;
      for (let i = 0; i < c.length; i++) col[i] = c[i] / 255;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.computeBoundingBox();
      _farmGeoCache[name] = geo;
    }
    const geo = _farmGeoCache[name];
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mesh = new THREE.Mesh(geo, mat);
    const bb = geo.boundingBox;
    const size = new THREE.Vector3(); bb.getSize(size);
    const target = (opts && opts.height) ? opts.height : (size.y || 1);
    const s = target / (size.y || 1);
    mesh.scale.setScalar(s);
    if (opts && opts.yaw) mesh.rotation.y = opts.yaw;
    mesh.position.set((opts && opts.x) || 0, (opts && opts.y) || 0, (opts && opts.z) || 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // Animated Quaternius farm animals (CC0) inside the existing animal pen.
  // Purely visual scenery: no obstacles/spawns are added or changed. Cows and
  // horses use the authored Walk clip for a slow wander; the other animals
  // play their authored Idle clip in place.
  function buildFarmAnimals(scene, q) {
    Details.farmAnimals.length = 0;
    const MA = CC.ModelAdapter;
    if (!MA || typeof MA.attachNormalizedModel !== 'function' || !MA.templates) return;
    Details._farmAnimalRng = Details._farmAnimalRng || CC.rng(0x4641524d);
    const arng = Details._farmAnimalRng;
    // local farm coordinates: pen spanning x[-38,-4], z[-6,14].
    const defs = [
      { id: 'itch_farm_cow', kind: 'cow', lx: -22, lz: -2.4, heading: 1.3, canWalk: true, speed: 0.55 },
      { id: 'itch_farm_cow', kind: 'cow', lx: -13.5, lz: 7.6, heading: -2.0, canWalk: true, speed: 0.5 },
      { id: 'itch_farm_horse', kind: 'horse', lx: -33.2, lz: 10.0, heading: 0.7, canWalk: true, speed: 0.62 },
      { id: 'itch_farm_llama', kind: 'llama', lx: -34.8, lz: -2.8, heading: 1.9, canWalk: true, speed: 0.52 },
      { id: 'itch_farm_sheep', kind: 'sheep', lx: -17, lz: 1.5, heading: 2.6, canWalk: true, speed: 0.38 },
      { id: 'itch_farm_sheep', kind: 'sheep', lx: -9.5, lz: -2.0, heading: -0.9, canWalk: true, speed: 0.40 },
      { id: 'itch_farm_pig', kind: 'pig', lx: -22.5, lz: 8.8, heading: -0.6, canWalk: true, speed: 0.44 },
      { id: 'itch_farm_pig', kind: 'pig', lx: -11.5, lz: 3.2, heading: 0.5, canWalk: true, speed: 0.42 },
      { id: 'itch_farm_pug', kind: 'pug', lx: -35.4, lz: 5.4, heading: 0.2, canWalk: true, speed: 0.62 }
    ];
    for (let i = 0; i < defs.length; i++) {
      const d = defs[i];
      if (!MA.templates[d.id]) continue;
      const wx = q.x + d.lx, wz = q.z + d.lz;
      const group = new THREE.Group();
      group.name = 'FarmAnimal_' + d.kind;
      group.position.set(wx, CC.heightAt(wx, wz), wz);
      group.rotation.y = d.heading;
      const entity = { position: group.position };
      let handle = null;
      try {
        handle = MA.attachNormalizedModel(group, 'npc', {
          modelId: d.id, modelRole: 'farm_animal', entity: entity,
          bottomY: 0, runThreshold: 10
        });
      } catch (err) {
        if (MA.recordError) MA.recordError(err);
      }
      if (!handle || !handle.attached) { group.clear(); continue; }
      scene.add(group);
      const a = {
        group: group, handle: handle, kind: d.kind, canWalk: d.canWalk,
        speed: d.speed, homeX: wx, homeZ: wz,
        tx: wx, tz: wz, timer: 1.5 + arng() * 4, moving: false,
        baseY: CC.heightAt(wx, wz)
      };
      Details.farmAnimals.push(a);
    }
    Details.farmAnimalCount = Details.farmAnimals.length;
  }

  function pickFarmAnimalTarget(a, q) {
    const arng = Details._farmAnimalRng || (Details._farmAnimalRng = CC.rng(0x4641524d));
    const minX = q.x - 35.5, maxX = q.x - 6.0, minZ = q.z - 3.8, maxZ = q.z + 11.8;
    const avoid = [[-6, 10, 2.6], [-30, 3.2, 2.4], [-29, 5.5, 2.2]];
    for (let i = 0; i < 12; i++) {
      const lx = U.randRange(arng, minX, maxX);
      const lz = U.randRange(arng, minZ, maxZ);
      let ok = true;
      for (let k = 0; k < avoid.length; k++) {
        const dx = lx - (q.x + avoid[k][0]), dz = lz - (q.z + avoid[k][1]);
        if (dx * dx + dz * dz < avoid[k][2] * avoid[k][2]) { ok = false; break; }
      }
      if (!ok) continue;
      for (let k = 0; k < Details.farmAnimals.length; k++) {
        const o = Details.farmAnimals[k];
        if (o === a) continue;
        const dx = lx - o.group.position.x, dz = lz - o.group.position.z;
        if (dx * dx + dz * dz < 2.2 * 2.2) { ok = false; break; }
      }
      if (!ok) continue;
      a.tx = lx; a.tz = lz;
      return;
    }
    a.tx = a.homeX; a.tz = a.homeZ;
  }

  function buildFarm(scene) {
    const q = CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.farm;
    if (!q) return;
    const y = CC.heightAt(q.x, q.z);
    const g = new THREE.Group();
    g.position.set(q.x, y, q.z);
    const fenceMat = getMat('farmFence', 0xe6e1d2);
    const red = getMat('barnRed', 0xa63d31);
    const trim = getMat('farmTrim', 0xf0ead8);
    const roofMat = getMat('barnRoof', 0x5a514a);

    // Perimeter fence with a gate on the south side.
    const hx = q.w * 0.5 - 2, hz = q.h * 0.5 - 2;
    fenceRun(g, -hx, -hz, hx, -hz, 0, fenceMat, 1.6, 2.6, 'psx_wood_fence');
    fenceRun(g, -hx, hz, hx, hz, 0, fenceMat, 1.6, 2.6, 'psx_wood_fence');
    fenceRun(g, -hx, -hz, -hx, hz, 0, fenceMat, 1.6, 2.6, 'psx_wood_fence');
    fenceRun(g, hx, -hz, hx, hz, 0, fenceMat, 1.6, 2.6, 'psx_wood_fence');
    // A second fence around the animal pen.
    fenceRun(g, -38, -6, -4, -6, 0, fenceMat, 1.25, 2.4, 'psx_wood_fence');
    fenceRun(g, -38, 14, -4, 14, 0, fenceMat, 1.25, 2.4, 'psx_wood_fence');
    fenceRun(g, -38, -6, -38, 14, 0, fenceMat, 1.25, 2.4, 'psx_wood_fence');
    fenceRun(g, -4, -6, -4, 14, 0, fenceMat, 1.25, 2.4, 'psx_wood_fence');

    // Quaternius farm buildings replace procedural barn/silo/house where available.
    const barnM = farmModel('BigBarn', { height: 14, x: -19, z: -21, yaw: Math.PI });
    if (barnM) g.add(barnM);
    else {
      const barn = new THREE.Group();
      barn.position.set(-19, 0, -21);
      barn.add(box(24, 8.5, 16, red, 0, 4.25, 0));
      [-1, 1].forEach(function (s) {
        const slope = box(13.6, 0.6, 17, roofMat, s * 6.6, 10.4, 0);
        slope.rotation.z = s * 0.62;
        barn.add(slope);
      });
      barn.add(box(12, 0.5, 17.2, roofMat, 0, 12.9, 0));
      g.add(barn);
    }

    const siloM = farmModel('Silo', { height: 15, x: -1, z: -23, yaw: 0 });
    if (siloM) g.add(siloM);
    else {
      g.add(cylinder(3.2, 3.2, 15, 12, getMat('silo', 0xc9c6bb), -1, 7.5, -23));
    }
    const houseM = farmModel('Silo_House', { height: 9, x: 24, z: -23, yaw: Math.PI });
    if (houseM) g.add(houseM);
    else {
      const house = new THREE.Group();
      house.position.set(24, 0, -23);
      house.add(box(16, 6.5, 12, getMat('farmHouse', 0xe7dcc2), 0, 3.25, 0));
      g.add(house);
    }
    const coop = farmModel('ChickenCoop', { height: 4.2, x: -42, z: -18, yaw: Math.PI / 2 });
    if (coop) g.add(coop);
    const well = farmModel('Well', { height: 3.2, x: 34, z: -10, yaw: 0 });
    if (well) g.add(well);
    const openBarn = farmModel('OpenBarn', { height: 8, x: 40, z: 4, yaw: -Math.PI / 2 });
    if (openBarn) g.add(openBarn);

    // Tractor, hay bales and a water trough.
    const green = getMat('tractorGreen', 0x3f7a3a);
    const tyre = getMat('tyre', 0x27292a);
    const tractor = new THREE.Group();
    tractor.position.set(8, 0, -5);
    tractor.add(box(3.2, 1.4, 5, green, 0, 1.3, 0));
    tractor.add(box(1.6, 1.2, 1.8, green, 0, 2.4, -1.2));
    tractor.add(box(1.8, 0.2, 1.6, tyre, 0, 2.9, -1.2));
    tractor.add(cylinder(0.12, 0.12, 1.4, 6, tyre, 0.7, 2.7, -1.8));
    [[-1.5, 1.5], [1.5, 1.5]].forEach(function (p) {
      const wheel = cylinder(1.25, 1.25, 0.45, 12, tyre, p[0], 1.25, p[1]);
      wheel.rotation.z = Math.PI / 2; tractor.add(wheel);
    });
    [[-1.25, -1.7], [1.25, -1.7]].forEach(function (p) {
      const wheel = cylinder(0.8, 0.8, 0.35, 12, tyre, p[0], 0.8, p[1]);
      wheel.rotation.z = Math.PI / 2; tractor.add(wheel);
    });
    g.add(tractor);
    const hay = getMat('hay', 0xd8b95e);
    [[-30, 3], [-27.5, 3.5], [-29, 5.5], [36, -10]].forEach(function (p) {
      const bale = cylinder(0.9, 0.9, 1.5, 10, hay, p[0], 0.9, p[1]);
      bale.rotation.z = Math.PI / 2; g.add(bale);
    });
    g.add(box(4, 0.9, 1.6, getMat('trough', 0x8d9092), -6, 0.45, 10));
    // Visual-only weathered barrels beside the barn (PSX Street Pack).
    addSketchfabPropGroup(g, 'barrel', -5.6, 0, -14.6, 0.4,
      { modelId: 'psx_street_barrel', seed: 'farmbarrel-a' });
    addSketchfabPropGroup(g, 'barrel', -4.6, 0, -15.3, 1.7,
      { modelId: 'psx_street_barrel', seed: 'farmbarrel-b', scale: 0.94 });

    // Crop fields with painted furrows and instanced plants.
    const fields = [
      { x0: -48, x1: -18, color: 0x6a9a3f, row: 0xb28b52, kind: 'corn' },
      { x0: -14, x1: 16, color: 0xc6a94f, row: 0xa4803f, kind: 'wheat' },
      { x0: 20, x1: 48, color: 0x4e8c48, row: 0x8d7550, kind: 'soy' }
    ];
    const dummy = new THREE.Object3D();
    fields.forEach(function (f) {
      paintRect(scene, q.x + f.x0, q.z + 24, q.x + f.x1, q.z + 48, y + 0.05, f.row);
      for (let x = f.x0 + 2; x < f.x1 - 1; x += 2.6) {
        paintLine(scene, q.x + x, q.z + 25, q.x + x, q.z + 47, y + 0.06, 0x7a5c3a, 0.5);
      }
      const spots = [];
      for (let x = f.x0 + 1.5; x < f.x1 - 1; x += 2.6) {
        for (let z = 25.5; z < 47; z += 2.2) spots.push([x, z]);
      }
      const geo = f.kind === 'wheat' ? new THREE.ConeGeometry(0.28, 1.5, 4) :
        new THREE.ConeGeometry(0.42, f.kind === 'corn' ? 2.2 : 1.1, 5);
      const mesh = new THREE.InstancedMesh(geo, getMat('crop' + f.kind, f.color), spots.length);
      const col = new THREE.Color();
      spots.forEach(function (p, i) {
        dummy.position.set(p[0], f.kind === 'corn' ? 1.1 : 0.7, p[1]);
        dummy.rotation.set((rng() - 0.5) * 0.12, rng() * 6.28, (rng() - 0.5) * 0.12);
        dummy.scale.setScalar(U.randRange(rng, 0.85, 1.15));
        dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
        col.setHex(f.color); col.offsetHSL(0, 0, (rng() - 0.5) * 0.12);
        mesh.setColorAt(i, col);
      });
      mesh.castShadow = false; g.add(mesh);
    });

    // Windmill and farm sign.
    const windM = farmModel('Windmill', { height: 14, x: 42, z: -40, yaw: 0 });
    if (windM) {
      g.add(windM);
      Details.windmillBlades = null; // Quaternius windmill is static; no separate blade hub.
    } else {
      const tower = getMat('windmill', 0xbfc3c2);
      g.add(cylinder(0.9, 1.7, 13, 8, tower, 42, 6.5, -40));
      const hub = new THREE.Group();
      hub.position.set(42, 13.4, -39.2);
      for (let i = 0; i < 8; i++) {
        const blade = box(0.35, 3.4, 0.12, trim, 0, 1.9, 0);
        const arm = new THREE.Group();
        arm.rotation.z = i / 8 * Math.PI * 2;
        arm.add(blade); hub.add(arm);
      }
      g.add(hub);
      Details.windmillBlades = hub;
    }
    g.add(cylinder(0.12, 0.16, 3, 6, fenceMat, -50, 1.5, 0));
    g.add(cylinder(0.12, 0.16, 3, 6, fenceMat, -50, 1.5, 4));
    // Replacement hanging farm entrance sign, placed south of the old
    // Piney Acre sign so the western tree line no longer blocks it.
    if (CC.createMcDonaldFarmSign) {
      const signWorldX = q.x - 50;
      const signWorldZ = q.z + 12;
      const signWorldY = typeof CC.heightAt === 'function'
        ? CC.heightAt(signWorldX, signWorldZ) : y;
      const mcdSign = CC.createMcDonaldFarmSign({
        position: { x: signWorldX, y: signWorldY, z: signWorldZ },
        rotationY: -Math.PI / 2,
        isNight: CC.Weather ? (CC.Weather.night || 0) > 0.35 : false
      });
      scene.add(mcdSign.group);
      Details.mcdonaldFarmSign = mcdSign;
      if (CC.World && CC.World.obstacles) {
        mcdSign.colliders.forEach(function (c) {
          const ctr = c.getCenter(new THREE.Vector3());
          CC.World.obstacles.push({
            x: ctr.x, z: ctr.z, r: 0.16,
            y0: c.min.y, y1: c.max.y,
            type: 'mcdonald_farm_sign_post'
          });
        });
      }
    }

    scene.add(g);
    buildFarmAnimals(scene, q);
    Details.farm = true;
    Details.cropRows = fields.length;
  }

  /* ---------- coastal entertainment district ---------- */
  const shopTexCache = {};
  function cssHex(n) { return '#' + ('000000' + n.toString(16)).slice(-6); }
  function shopTexture(text, bg, fg) {
    const key = text + '|' + bg + '|' + fg;
    if (shopTexCache[key]) return shopTexCache[key];
    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = cssHex(bg); g.fillRect(0, 0, 512, 128);
    g.strokeStyle = cssHex(fg); g.lineWidth = 9; g.strokeRect(7, 7, 498, 114);
    g.fillStyle = cssHex(fg); g.textAlign = 'center'; g.textBaseline = 'middle';
    const size = text.length > 18 ? 40 : text.length > 12 ? 52 : 66;
    fitText(g, text, 256, 68, 474, size);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    shopTexCache[key] = tex;
    return tex;
  }
  function addShopSign(group, text, w, h, bg, fg, x, y, z, yaw) {
    const tex = shopTexture(text, bg, fg);
    let shopMat = null;
    if (CC.PSXBuildings && CC.PSXBuildings.signMaterialFromTexture) {
      shopMat = CC.PSXBuildings.signMaterialFromTexture(
        'detailShopSign|' + text + '|' + bg + '|' + fg, tex);
    }
    if (!shopMat) {
      shopMat = new THREE.MeshBasicMaterial({ map: tex });
      if (CC.blankBackSignMaterial) CC.blankBackSignMaterial(shopMat);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, h), shopMat);
    sign.position.set(x, y, z);
    sign.rotation.y = yaw || 0;
    group.add(sign);
    return sign;
  }

  // Harbor Realty branding: every little FOR SALE placard is a miniature
  // portrait version of the Harbor Realty office sign (dark metal board,
  // copper border, twin posts and top flood lamps).
  const harborTexCache = {};
  const HARBOR_NAME = 'Harbor Realty';
  const HARBOR_PHONE = '910-755-5444';
  function harborSignTexture(kind) {
    if (harborTexCache[kind]) return harborTexCache[kind];
    const c = document.createElement('canvas');
    const g = c.getContext('2d');
    if (kind === 'sale') {
      c.width = 192; c.height = 256;
      g.fillStyle = '#151515';
      g.fillRect(0, 0, 192, 256);
      // Copper outer border and thin inner rule matching the office sign.
      g.strokeStyle = '#d9a06a';
      g.lineWidth = 6;
      g.strokeRect(7, 7, 178, 242);
      g.strokeStyle = '#6f5a44';
      g.lineWidth = 1;
      g.strokeRect(14, 14, 164, 228);
      g.fillStyle = '#e4b27b';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      fitText(g, 'HARBOR REALTY', 96, 40, 154, 24, 'Arial', '900');
      g.fillStyle = '#d9a06a';
      g.fillRect(28, 62, 136, 2);
      g.fillStyle = '#e4b27b';
      fitText(g, 'FOR', 96, 96, 142, 34, 'Arial', '900');
      fitText(g, 'SALE', 96, 140, 150, 44, 'Arial', '900');
      g.fillStyle = '#d9a06a';
      g.fillRect(28, 176, 136, 2);
      g.fillStyle = '#e4b27b';
      fitText(g, HARBOR_PHONE, 96, 205, 152, 21, 'Arial', '700');
      fitText(g, 'COASTAL LISTINGS', 96, 230, 150, 12, 'Arial', '600');
      var saleTex = new THREE.CanvasTexture(c);
      saleTex.magFilter = THREE.NearestFilter;
      saleTex.minFilter = THREE.NearestFilter;
      saleTex.generateMipmaps = false;
      if (THREE.SRGBColorSpace) saleTex.colorSpace = THREE.SRGBColorSpace;
      harborTexCache[kind] = saleTex;
      return saleTex;
    }
    c.width = 512; c.height = 192;
    g.fillStyle = '#151515';
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = '#d9a06a';
    g.lineWidth = 8;
    g.strokeRect(8, 8, c.width - 16, c.height - 16);
    g.fillStyle = '#e4b27b';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, HARBOR_NAME, 256, 78, 460, 62);
    fitText(g, HARBOR_PHONE, 256, 138, 460, 42);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    harborTexCache[kind] = tex;
    return tex;
  }
  function harborSignMaterial(kind) {
    const key = 'harborSign' + kind;
    if (!tmpMat[key]) {
      tmpMat[key] = new THREE.MeshBasicMaterial({
        map: harborSignTexture(kind)
      });
      if (CC.blankBackSignMaterial) CC.blankBackSignMaterial(tmpMat[key]);
      tmpMat[key].name = key;
    }
    return tmpMat[key];
  }
  function beamBetween(group, ax, ay, az, bx, by, bz, r, material) {
    const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz);
    const dir = b.clone().sub(a), len = dir.length() || 0.001;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), material);
    m.position.copy(a).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    m.castShadow = true;
    group.add(m);
    return m;
  }
  function boardwalkX(z, offset) {
    const IM = CC.ImageMap;
    const shore = IM && IM.shoreLine ? IM.shoreLine(z) : C.WORLD.minX + 70;
    return shore + (offset === undefined ? 18 : offset);
  }
  // Shared by the boardwalk rail and the pier so the entrance stays clear.
  // The fishing pier used to run almost to the world edge; keeping it to a
  // manageable spur leaves a clear shipping lane around its offshore end.
  const PIER_Z = -250, PIER_MOUTH_HALF = 5.4, PIER_LENGTH = 62;
  function addBench(group, x, y, z, yaw) {
    const wood = getMat('boardBench', 0x9a6d43);
    const b = new THREE.Group();
    b.add(box(2.6, 0.16, 0.7, wood, 0, 0.55, 0));
    b.add(box(2.6, 0.7, 0.13, wood, 0, 0.95, -0.3));
    [-1.05, 1.05].forEach(function (lx) {
      b.add(box(0.14, 0.55, 0.14, getMat('benchIron', 0x4b4e50), lx, 0.28, 0));
    });
    b.position.set(x, y, z);
    b.rotation.y = yaw || 0;
    attachSketchfabProp(b, 'bench', {
      seed: 'bench|' + x.toFixed(1) + '|' + y.toFixed(2) + '|' + z.toFixed(1)
    });
    group.add(b);
    return b;
  }
  function addArcadeCabinet(group, x, y, z, yaw, color) {
    const cab = new THREE.Group();
    const body = getMat('cab' + color, color);
    cab.add(box(1.15, 2.15, 0.85, body, 0, 1.08, 0));
    cab.add(box(1.0, 0.72, 0.07, getMat('cabScreen', 0x14202c, { emissive: 0x123f5a }), 0, 1.55, 0.46));
    cab.add(box(1.05, 0.1, 0.48, getMat('cabPanel', 0x2b2e32), 0, 1.08, 0.48));
    [0xffd75e, 0xff5d6c, 0x66e0a3].forEach(function (c, i) {
      cab.add(cylinder(0.06, 0.06, 0.06, 6, getMat('cabBtn' + c, c), -0.28 + i * 0.28, 1.16, 0.52));
    });
    addShopSign(cab, 'PLAY', 1.0, 0.34, color, 0xffffff, 0, 2.3, 0.02, 0);
    cab.position.set(x, y, z);
    cab.rotation.y = yaw || 0;
    group.add(cab);
    Details.arcadeMachines++;
  }
  function addSurfboard(group, x, y, z, color, lean) {
    const board = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 12), getMat('surf' + color, color));
    board.scale.set(1, 2.7, 0.18);
    board.position.set(x, y + 1.45, z);
    board.rotation.z = lean || 0.12;
    group.add(board);
    const stripe = box(0.08, 2.2, 0.04, getMat('surfStripe', 0xf6f2e2), x, y + 1.45, z + 0.11);
    stripe.rotation.z = lean || 0.12;
    group.add(stripe);
  }
  function addFoodCart(group, x, z, name, color) {
    const y = CC.heightAt(x, z);
    const cart = new THREE.Group();
    cart.position.set(x, y, z);
    cart.rotation.y = -Math.PI / 2;
    cart.add(box(5.2, 1.3, 2.2, getMat('cart' + color, color), 0, 1.35, 0));
    cart.add(box(5.5, 0.12, 2.5, getMat('cartTop', 0xece5d1), 0, 2.05, 0));
    [-1.8, 1.8].forEach(function (wx) {
      const wheel = cylinder(0.42, 0.42, 0.18, 10, getMat('cartWheel', 0x333638), wx, 0.5, 1.15);
      wheel.rotation.x = Math.PI / 2; cart.add(wheel);
    });
    beamBetween(cart, -2.2, 2.1, 0, -2.2, 4.0, 0, 0.07, getMat('cartPole', 0xb9b6aa));
    beamBetween(cart, 2.2, 2.1, 0, 2.2, 4.0, 0, 0.07, getMat('cartPole', 0xb9b6aa));
    cart.add(box(5.6, 0.18, 3.0, getMat('cartCanopy', 0xf3e3bd), 0, 4.05, 0));
    addShopSign(cart, name, 4.8, 1.1, color, 0xffffff, 0, 2.85, 1.2, 0);
    group.add(cart);
    Details.boardwalkWorkerAnchors.push({
      x: x - 2.7, z: z + 1.4, yaw: -Math.PI / 2, role: 'vendor', name: name, color: color
    });
    Details.foodPickupSites.push({ key: 'cart-' + z, name: name, x: x - 3.2, z: z + 1.4 });
    Details.amusementVendorNames.push(name);
    Details.foodVendors++;
  }
  const rideBulbCache = {};
  const BULB_PHASE_STEPS = 12;
  function rideBulbMat(color, phase) {
    // The original continuous phase made a separate material for every bulb.
    // Twelve chase slots per colour keep the same travelling-light effect with
    // a fixed, tiny material set (the renderer no longer recompiles for each).
    const step = (Math.PI * 2) / BULB_PHASE_STEPS;
    const phaseKey = Math.round((((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / step) % BULB_PHASE_STEPS;
    const quantised = phaseKey * step;
    const key = color + '|' + phaseKey;
    if (!rideBulbCache[key]) {
      const m = mat(color, { emissive: color, emissiveIntensity: 0.7 });
      m.name = 'rideBulb' + key;
      rideBulbCache[key] = m;
      Details.rideBulbMats.push({ mat: m, phase: quantised });
    }
    return rideBulbCache[key];
  }
  function addRideBulb(parent, x, y, z, color, phase, r) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(r || 0.18, 6, 5), rideBulbMat(color, phase));
    b.position.set(x, y, z);
    parent.add(b);
    return b;
  }
  function addRiderFigure(parent, x, y, z, yaw, scale) {
    // Keep the old rng draws stable even though the procedural body is no
    // longer built when a downloaded human model is available.
    const skin = U.pick(rng, [0xe8bd96, 0xd39b72, 0xb87a54, 0xf0c9a0]);
    const shirt = U.pick(rng, [0xe45745, 0x4e9bd0, 0xe7b84d, 0x62a878, 0xb06fc0]);
    const pants = U.pick(rng, [0x3f4a5a, 0x5b5147, 0x2e3944]);
    const hair = U.pick(rng, [0x3b2c24, 0x1f1b18, 0x7a4b2a]);
    let figure = null;
    if (CC.NpcCasting && typeof CC.NpcCasting.makeFigure === 'function') {
      figure = CC.NpcCasting.makeFigure({
        parent: parent, x: x, y: y, z: z, rotationY: yaw || 0,
        scale: scale || 0.55, role: 'patron', adultOnly: true,
        name: 'RideRider'
      });
    } else if (CC.CharacterFactory) {
      figure = CC.CharacterFactory.build({ skin: skin, shirt: shirt, pants: pants, hair: hair, mergeStatic: true }).group;
      figure.scale.setScalar(scale || 0.55);
      figure.position.set(x, y, z);
      figure.rotation.y = yaw || 0;
    }
    if (!figure) return null;
    if (parent) parent.add(figure);
    return figure;
  }
  function addCarouselHorse(parent, hx, hz, localAngle, index) {
    const horse = new THREE.Group();
    const coats = [0xf3e6cf, 0x8c5c43, 0xd9a066, 0x5b4a42];
    const manes = [0x6b3f2e, 0x2f2724, 0x8c5a32, 0x211d1b];
    const coat = getMat('horseCoat' + (index % 4), coats[index % 4]);
    const mane = getMat('horseMane' + (index % 4), manes[index % 4]);
    const tack = getMat('horseTack', 0xb9453f);
    const gold = getMat('horseGold', 0xf2c94c);

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.62, 8, 6), coat);
    body.scale.set(0.92, 0.76, 1.5); body.position.y = 0.12; horse.add(body);
    const neck = box(0.4, 1.0, 0.52, coat, 0, 0.76, 0.78);
    neck.rotation.x = -0.5; horse.add(neck);
    const head = box(0.38, 0.42, 0.8, coat, 0, 1.26, 1.17);
    head.rotation.x = -0.2; horse.add(head);
    horse.add(box(0.3, 0.25, 0.28, getMat('horseMuzzle', 0xe4c8a6), 0, 1.12, 1.56));
    [-0.12, 0.12].forEach(function (ex) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 5), coat);
      ear.position.set(ex, 1.58, 1.02); horse.add(ear);
    });
    const crest = box(0.14, 0.9, 0.3, mane, 0, 1.2, 0.82);
    crest.rotation.x = -0.55; horse.add(crest);
    const tail = box(0.18, 0.18, 0.72, mane, 0, 0.42, -0.96);
    tail.rotation.x = -0.5; horse.add(tail);
    horse.add(box(0.72, 0.18, 0.72, tack, 0, 0.66, 0.04));
    horse.add(box(0.76, 0.06, 0.08, gold, 0, 0.78, -0.3));
    const legs = [];
    [-0.35, 0.35].forEach(function (lx) {
      [-0.55, 0.55].forEach(function (lz) {
        const leg = box(0.17, 0.82, 0.19, coat, lx, -0.52, lz);
        horse.add(leg); legs.push(leg);
      });
    });
    horse.add(cylinder(0.075, 0.075, 5.4, 6, getMat('horsePole', 0xd8b968), 0, 0.2, 0));
    horse.position.set(hx, 3.0, hz);
    horse.rotation.y = Math.PI / 2 - localAngle;
    parent.add(horse);
    const rider = addRiderFigure(horse, 0, 1.02, 0.02, 0, 0.52);
    Details.rideSeats.carousel.push({ host: horse, offset: { x: 0, y: 1.02, z: 0.02 } });
    Details.carouselHorses.push({ group: horse, rider: rider, legs: legs, phase: index * 0.78 });
  }
  function addParkStall(group, x, z, name, color, kind) {
    const y = CC.heightAt(x, z);
    const stall = new THREE.Group();
    stall.position.set(x, y, z);
    const roof = getMat('stallRoof', 0x4a4441);
    stall.add(box(9, 4.2, 6, getMat('stallBody' + name, color), 0, 2.1, 0));
    stall.add(box(10, 0.42, 7, roof, 0, 4.42, 0));
    stall.add(box(9.6, 0.18, 2.4, getMat('stallAwning', 0xf3e5c7), 0, 3.5, 3.45));
    addShopSign(stall, name, 7.8, 1.45, color, 0xffffff, 0, 4.95, 3.1, 0);
    [-4, 4].forEach(function (sx, i) {
      addRideBulb(stall, sx, 4.6, 3.2, [0xff5d6c, 0x66e0a3][i], i * 1.4, 0.16);
    });
    if (kind === 'arcade' || kind === 'video') {
      for (let i = 0; i < 4; i++) {
        addArcadeCabinet(stall, -3.1 + i * 2.05, 0, 3.7, 0,
          [0x8b55b0, 0x4f70bd, 0xd45f3f, 0x3f9a72][i]);
      }
    } else if (kind === 'shooting') {
      stall.add(box(8.4, 0.9, 1.1, getMat('shootCounter', 0x6c4c39), 0, 1.3, 3.7));
      for (let i = 0; i < 8; i++) {
        const target = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 10),
          getMat('shootTarget' + (i % 2), i % 2 ? 0xf5f1e4 : 0xe45745));
        target.rotation.x = Math.PI / 2;
        target.position.set(-3.1 + i * 0.9, 2.2 + (i % 3) * 0.42, 2.65);
        stall.add(target);
      }
      for (let i = 0; i < 3; i++) {
        stall.add(box(0.12, 0.12, 1.5, getMat('shootRifle', 0x3a2b23), -1.6 + i * 1.6, 1.9, 4.2));
      }
      Details.arcadeMachines += 3;
    }
    group.add(stall);
    Details.boardwalkWorkerAnchors.push({
      x: x + 3.4, z: z + 4.1, yaw: 0, role: 'vendor', name: name, color: color
    });
    if (kind === 'food') {
      Details.foodPickupSites.push({ key: 'stall-' + name, name: name, x: x + 3.5, z: z + 4.1 });
      Details.foodVendors++;
    }
    Details.amusementVendorNames.push(name);
  }
  function addShopBuilding(group, z, kind, name, color) {
    const x = boardwalkX(z, 29), y = CC.heightAt(x, z);
    const b = new THREE.Group();
    b.position.set(x, y, z);
    b.rotation.y = -Math.PI / 2; // front faces the boardwalk / water
    const dark = getMat('shopRoof', 0x4c4540);
    b.add(box(11, 5.2, 7.5, getMat('shopBody' + name, color), 0, 2.6, 0));
    b.add(box(12, 0.45, 8.4, dark, 0, 5.4, 0));
    b.add(box(11.5, 0.18, 2.4, getMat('awning' + name, 0xf3e8cf), 0, 3.85, 4.4));
    for (let i = 0; i < 6; i++) {
      b.add(box(1.85, 0.07, 2.45, getMat('awningStripe' + color, color), -4.65 + i * 1.86, 3.96, 4.4));
    }
    addShopSign(b, name, 9, 2.1, color, 0xffffff, 0, 6.5, 3.9, 0);
    b.add(box(1.7, 2.8, 0.16, getMat('shopDoor', 0x4a6b70), 0, 1.4, 3.82));
    [-3.4, 3.4].forEach(function (wx) {
      b.add(box(2.5, 1.7, 0.14, getMat('shopGlass', 0x4f7d90, { emissive: 0x102431 }), wx, 2.4, 3.82));
      b.add(box(2.7, 0.12, 0.18, dark, wx, 1.5, 3.9));
    });
    if (kind === 'apparel') {
      const shirtColors = [0xf06c7f, 0x59b7c8, 0xf2c65b, 0x8b78c9, 0x6fc08a];
      beamBetween(b, -2.4, 0.2, 5.7, -2.4, 2.6, 5.7, 0.07, getMat('rack', 0xb6b9b8));
      beamBetween(b, 2.4, 0.2, 5.7, 2.4, 2.6, 5.7, 0.07, getMat('rack', 0xb6b9b8));
      beamBetween(b, -2.4, 2.5, 5.7, 2.4, 2.5, 5.7, 0.07, getMat('rack', 0xb6b9b8));
      for (let i = 0; i < 8; i++) {
        const sc = shirtColors[i % shirtColors.length];
        b.add(box(0.85, 0.95, 0.12, getMat('shirt' + sc, sc),
          -2.0 + i * 0.57, 1.95, 5.7));
      }
      addSurfboard(b, -4.7, 0, 6.1, 0xe6644f, 0.18);
      addSurfboard(b, 4.7, 0, 6.1, 0x4aa8c4, -0.16);
    } else if (kind === 'souvenir') {
      b.add(box(3.4, 2.4, 0.6, getMat('postcardRack', 0xb28352), -2.8, 1.2, 5.6));
      for (let i = 0; i < 6; i++) {
        b.add(box(0.32, 0.55, 0.05, getMat('postcard' + i, [0xf2d06b, 0x69b5c6, 0xe97d6d][i % 3]),
          -4.0 + i * 0.48, 1.3, 5.95));
      }
      const shell = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 6), getMat('giantShell', 0xf0d9b0));
      shell.scale.set(1.4, 0.55, 1); shell.position.set(3.2, 0.6, 5.8); b.add(shell);
      b.add(box(2.5, 1.4, 1.1, getMat('giftBoxes', 0xd66e78), 3.2, 1.6, 5.8));
    } else if (kind === 'arcade') {
      [-3.1, 0, 3.1].forEach(function (cx, i) {
        addArcadeCabinet(b, cx, 0, 5.7, (i - 1) * 0.12, [0x9b57b5, 0xd24f5b, 0x3f8ec0][i]);
      });
      addShopSign(b, 'TOKENS', 2.2, 0.7, 0xf0c24c, 0x4a3010, 4.4, 2.0, 5.9, 0);
    } else if (kind === 'food') {
      b.add(box(5.2, 0.18, 1.6, getMat('foodCounter', 0xd8c9a7), 0, 1.3, 5.1));
      [-1.8, 0, 1.8].forEach(function (sx) {
        b.add(cylinder(0.35, 0.35, 0.14, 10, getMat('stool', 0xc45b45), sx, 0.85, 6.4));
        beamBetween(b, sx, 0.1, 6.4, sx, 0.8, 6.4, 0.07, getMat('stoolLeg', 0x55595b));
      });
      addShopSign(b, 'MENU', 2.2, 1.3, 0x2d4f5d, 0xfff2c9, -3.9, 2.1, 5.7, 0);
      Details.foodVendors++;
    } else if (kind === 'pizza') {
      b.add(box(5.4, 0.18, 1.7, getMat('pizzaCounter', 0xe8d6ae), 0, 1.3, 5.1));
      [-1.8, 0, 1.8].forEach(function (sx) {
        b.add(cylinder(0.35, 0.35, 0.14, 10, getMat('pizzaStool', 0xc45b45), sx, 0.85, 6.4));
        beamBetween(b, sx, 0.1, 6.4, sx, 0.8, 6.4, 0.07, getMat('stoolLeg', 0x55595b));
      });
      // Stone oven, pizza peels and a small stack of takeaway boxes.
      b.add(box(3.2, 2.3, 1.5, getMat('pizzaOven', 0xc96b45), -3.5, 1.15, 5.7));
      b.add(box(2.1, 1.2, 0.08, getMat('pizzaOvenMouth', 0x3b2418, { emissive: 0x6d2f0f }), -3.5, 1.15, 6.48));
      [0, 1].forEach(function (i) {
        const pie = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.12, 12),
          getMat('pizzaBase', 0xe8bd74));
        pie.position.set(1.4 + i * 1.8, 1.45, 5.45); b.add(pie);
        const sauce = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.04, 12),
          getMat('pizzaSauce', 0xc94a34));
        sauce.position.set(1.4 + i * 1.8, 1.53, 5.45); b.add(sauce);
      });
      b.add(box(1.4, 0.9, 1.0, getMat('pizzaBoxes', 0xd9b479), 4.4, 0.45, 5.7));
      addShopSign(b, 'PIZZA', 2.4, 1.0, 0x8f2f2f, 0xfff2c9, -4.0, 2.4, 6.2, 0);
      Details.foodVendors++;
    }
    group.add(b);
    // Staff stand just outside the door, facing the waterfront walkway.
    Details.boardwalkWorkerAnchors.push({
      x: x - 5.2, z: z + 1.1, yaw: -Math.PI / 2, role: 'worker', name: name, color: color
    });
    if (kind === 'arcade' || kind === 'food' || kind === 'pizza') {
      Details.boardwalkWorkerAnchors.push({
        x: x - 5.0, z: z - 2.4, yaw: -Math.PI / 2, role: 'worker', name: name, color: color
      });
    }
    if (kind === 'food' || kind === 'pizza') {
      Details.foodPickupSites.push({ key: 'shop-' + z, name: name, x: x - 6, z: z });
    }
    Details.boardwalkShops++;
  }

  function buildBoardwalk(scene) {
    const q = CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.boardwalk;
    if (!q) return;
    Details.boardwalkWorkerAnchors.length = 0;
    Details.boardwalkWorkers = 0;
    Details.boardwalkPath = function (z, offset) { return boardwalkX(z, offset); };
    // Food carts and food shops register pickup windows here. buildHomeDetails
    // runs later and must not clear this list (it used to wipe them all).
    Details.foodPickupSites.length = 0;
    const g = new THREE.Group();
    const z0 = q.z - q.h * 0.5 + 8, z1 = q.z + q.h * 0.5 - 8;
    // Wide wooden promenade: the old shopfront strip is now decking too, so
    // no paved apron is left between the boardwalk and the amusement park.
    const WATER_HALF = 4.8, LAND_HALF = 15.2;
    const DECK_W = WATER_HALF + LAND_HALF;
    const DECK_SHIFT = (LAND_HALF - WATER_HALF) * 0.5;
    const DECK_TOP_OFFSET = Details.boardwalkDeckOffset;
    Details.boardwalkZone = {
      z0: z0, z1: z1, halfWidth: LAND_HALF,
      waterHalf: WATER_HALF, landHalf: LAND_HALF,
      offset: Details.boardwalkDeckOffset
    };
    Details.boardwalkDeckWidth = DECK_W;
    Details.boardwalkLandHalf = LAND_HALF;
    Details.boardwalkSteps = 0;
    const pts = [];
    for (let z = z0; z < z1; z += 6) pts.push({ x: boardwalkX(z), z: z });
    pts.push({ x: boardwalkX(z1), z: z1 });
    const woodTex = harborWoodTexture();
    const deckMat = getMat('boardDeck', 0xa07d54, { map: woodTex });
    const plankMat = getMat('boardPlank', 0xa07d54, { map: woodTex });
    const railMat = getMat('boardRail', 0xe6d9a8);
    const plankXf = [];
    const dummy = new THREE.Object3D();
    const pierLo = PIER_Z - PIER_MOUTH_HALF, pierHi = PIER_Z + PIER_MOUTH_HALF;
    function waterPost(x, y, z) {
      beamBetween(g, x - WATER_HALF, y + 0.9, z, x - WATER_HALF, y + 2.2, z, 0.1, railMat);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.15, 7, 5), railMat);
      cap.position.set(x - WATER_HALF, y + 2.24, z);
      g.add(cap);
    }
    function railPoint(a, b, ay, by, z) {
      const t = Math.abs(b.z - a.z) > 0.001 ? (z - a.z) / (b.z - a.z) : 0;
      return { x: U.lerp(a.x, b.x, t), y: U.lerp(ay, by, t), z: z };
    }
    function railIntervals(za, zb) {
      if (zb <= pierLo || za >= pierHi) return [[za, zb]];
      const parts = [];
      if (za < pierLo) parts.push([za, pierLo]);
      if (zb > pierHi) parts.push([pierHi, zb]);
      return parts;
    }

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1;
      const yaw = Math.atan2(dx, dz);
      const ay = CC.heightAt(a.x, a.z), by = CC.heightAt(b.x, b.z);
      const shiftX = DECK_SHIFT * Math.cos(yaw), shiftZ = -DECK_SHIFT * Math.sin(yaw);
      const deck = box(DECK_W, 0.45, len + 0.35, deckMat,
        (a.x + b.x) * 0.5 + shiftX, (ay + by) * 0.5 + 0.75,
        (a.z + b.z) * 0.5 + shiftZ);
      deck.rotation.y = yaw; g.add(deck);
      const n = Math.max(1, Math.round(len / 1.05));
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n;
        const px = U.lerp(a.x, b.x, t), pz = U.lerp(a.z, b.z, t);
        dummy.position.set(px + shiftX, CC.heightAt(px, pz) + DECK_TOP_OFFSET - 0.05,
          pz + shiftZ);
        dummy.rotation.set(0, yaw, 0); dummy.scale.setScalar(1);
        dummy.updateMatrix(); plankXf.push(dummy.matrix.clone());
      }
      // Water-side rail (the shoreline is to the west / lower x). Leave the
      // fishing-pier mouth open instead of running a rail across the entrance.
      railIntervals(a.z, b.z).forEach(function (pair) {
        if (pair[1] - pair[0] < 0.05) return;
        const p0 = railPoint(a, b, ay, by, pair[0]);
        const p1 = railPoint(a, b, ay, by, pair[1]);
        [1.42, 2.05].forEach(function (h) {
          beamBetween(g, p0.x - WATER_HALF, p0.y + h, p0.z,
            p1.x - WATER_HALF, p1.y + h, p1.z, 0.075, railMat);
        });
        [p0, p1].forEach(function (p) {
          if (Math.abs(p.z - pierLo) < 0.01 || Math.abs(p.z - pierHi) < 0.01) {
            waterPost(p.x, p.y, p.z);
          }
        });
      });
      // Land-side rail along the full promenade edge.
      [1.42, 2.05].forEach(function (h) {
        beamBetween(g, a.x + LAND_HALF - 0.12, ay + h, a.z,
          b.x + LAND_HALF - 0.12, by + h, b.z, 0.075, railMat);
      });
    }
    // The old Surf Shack storefront framing is gone; keep the whole deck open.
    Details.surfShackRailing = 0;

    if (plankXf.length) {
      const planks = new THREE.InstancedMesh(
        new THREE.BoxGeometry(DECK_W - 0.4, 0.1, 0.82), plankMat, plankXf.length);
      plankXf.forEach(function (m, i) { planks.setMatrixAt(i, m); });
      planks.receiveShadow = true; g.add(planks);
    }
    pts.forEach(function (p, i) {
      const y = CC.heightAt(p.x, p.z);
      [-4.1, 4.1, 9.5, 14.1].forEach(function (ox) {
        // These are deck supports: keep their tops below the planks so they
        // cannot read as sharp posts sticking up through the walkway.
        beamBetween(g, p.x + ox, y - 0.25, p.z, p.x + ox, y + 0.64, p.z, 0.14, railMat);
      });
      // Land-side rail posts.
      beamBetween(g, p.x + LAND_HALF - 0.12, y + 0.05, p.z,
        p.x + LAND_HALF - 0.12, y + 2.2, p.z, 0.12, railMat);
      if (Math.abs(p.z - PIER_Z) >= PIER_MOUTH_HALF) waterPost(p.x, y, p.z);
    });
    // Benches and bins stay on the clear north/south ends of the promenade so
    // they do not sit inside the twelve boardwalk storefronts.
    [ { z: -334, rubbish: 'psx_rubbish_b' },
      { z: -213, rubbish: 'psx_rubbish_d' },
      { z: -206, rubbish: null } ].forEach(function (spec) {
      const z = spec.z;
      const bx = boardwalkX(z, 25.5);
      const by = CC.heightAt(bx, z) + DECK_TOP_OFFSET + 0.02;
      addBench(g, bx, by, z, -Math.PI / 2);
      addSketchfabPropGroup(g, 'trashcan', bx + 0.5, by, z + 2.5, 0,
        { seed: 'boardwalkbin|' + z });
      if (spec.rubbish) {
        const rz = z + 3.4, rx = boardwalkX(rz, 25.5) + 0.15;
        addSketchfabPropGroup(g, 'rubbish', rx, CC.heightAt(rx, rz) + DECK_TOP_OFFSET + 0.02, rz,
          spec.rubbish === 'psx_rubbish_b' ? 0.7 : -0.4,
          { modelId: spec.rubbish, seed: 'boardwalkrubbish|' + z });
      }
    });
    // Broad wooden stairs descend from both ends of the promenade to the sand.
    const stepCount = 4, stepRun = 0.5;
    [z0, z1].forEach(function (zEnd, endIndex) {
      const zDir = endIndex === 0 ? -1 : 1;
      const cx = boardwalkX(zEnd) + DECK_SHIFT;
      const deckTop = CC.heightAt(boardwalkX(zEnd), zEnd) + DECK_TOP_OFFSET;
      const sandY = CC.heightAt(cx, zEnd + zDir * (stepCount * stepRun + 0.4));
      const rise = (deckTop - sandY) / stepCount;
      for (let k = 1; k <= stepCount; k++) {
        const top = deckTop - rise * k;
        const zc = zEnd + zDir * ((k - 0.5) * stepRun + 0.005);
        const bottom = Math.min(sandY - 0.3, top - 0.14);
        const h = top - bottom;
        const step = box(DECK_W + 0.2, h, stepRun + 0.02, deckMat, cx, top - h * 0.5, zc);
        g.add(step);
        // A light nosing strip makes each tread read clearly from the sand.
        g.add(box(DECK_W + 0.24, 0.07, 0.09, plankMat, cx, top + 0.012,
          zc + zDir * (stepRun * 0.5 - 0.08)));
        addSurfacePatchRect(cx, zc, (DECK_W + 0.2) * 0.5, stepRun * 0.5 + 0.02, top, 0);
      }
      Details.boardwalkSteps++;
    });
    // Entrance arches at both ends of the wooden walkway, with a readable
    // BOARDWALK sign facing out over each staircase and inward along the deck.
    [z0 + 2, z1 - 2].forEach(function (z) {
      const x = boardwalkX(z), y = CC.heightAt(x, z);
      const xL = x - WATER_HALF, xR = x + LAND_HALF, xc = (xL + xR) * 0.5;
      [xL, xR].forEach(function (px) {
        beamBetween(g, px, y, z, px, y + 7.9, z, 0.24, railMat);
      });
      g.add(box(xR - xL + 0.6, 0.42, 0.42, railMat, xc, y + 7.75, z));
      addShopSign(g, 'BOARDWALK', 12, 2.1, 0x1f6b8c, 0xfff4d5, xc, y + 6.55, z + 0.04, 0);
      addShopSign(g, 'BOARDWALK', 12, 2.1, 0x1f6b8c, 0xfff4d5, xc, y + 6.55, z - 0.04, Math.PI);
      Details.boardwalkSigns = (Details.boardwalkSigns || 0) + 1;
    });

    // Storefronts and food carts were removed with the old boardwalk midway;
    // the wide wooden promenade, railings, benches and lamps remain open to
    // walkers, with sand stairs at both ends.

    scene.add(g);
    Details.boardwalkShops = 0;
    Details.boardwalkWorkers = 0;
    Details.boardwalk = true;
  }

  function buildAmusementPark(scene) {
    // The old midway buildings and rides are replaced by the PSX park in
    // js/AmusementParkPSX.js (go-karts, coaster, parachute jump, calliope and
    // fireworks with procedural spatial Web Audio).
    if (CC.AmusementParkPSX && CC.AmusementParkPSX.build) {
      CC.AmusementParkPSX.build(scene);
    }
  }

  function addAngler(group, x, z, deckY, yaw, shirt) {
    let figure;
    if (CC.NpcCasting && typeof CC.NpcCasting.makeFigure === 'function') {
      figure = CC.NpcCasting.makeFigure({
        parent: group, worldX: x, worldZ: z,
        x: x, y: deckY, z: z, rotationY: yaw,
        role: 'fish', adultOnly: true, name: 'PierAngler'
      });
    } else if (CC.CharacterFactory) {
      figure = CC.CharacterFactory.build({
        shirt: shirt, pants: 0x3f4a5a, skin: 0xdba978,
        hair: 0x3b2c24, hat: 0xd9b45c
      }).group;
    } else {
      figure = new THREE.Group();
      figure.add(box(0.6, 1.1, 0.4, getMat('anglerShirt', shirt), 0, 1.15, 0));
      figure.add(box(0.45, 0.45, 0.45, getMat('anglerHead', 0xdba978), 0, 1.9, 0));
    }
    figure.position.set(x, deckY, z);
    figure.rotation.y = yaw;
    const rodMat = getMat('fishingRod', 0x5b4630);
    const tipX = 0.5, tipY = 3.3, tipZ = 5.5;
    beamBetween(figure, 0.4, 1.3, 0.45, tipX, tipY, tipZ, 0.05, rodMat);
    beamBetween(figure, tipX, tipY, tipZ, tipX, -1.05, 9.0, 0.012, getMat('fishingLine', 0xe8eef0));
    const bobber = new THREE.Mesh(new THREE.SphereGeometry(0.17, 7, 5), getMat('bobber', 0xe64f46));
    bobber.position.set(tipX, -1.05, 9.0);
    figure.add(bobber);
    figure.add(cylinder(0.35, 0.3, 0.5, 8, getMat('bucket', 0x5c8ea0), -0.6, 0.25, 0.6));
    group.add(figure);
    Details.fishermen++;
    Details.fishingBobbers.push(bobber);
  }

  function buildPier(scene) {
    const q = CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.pier;
    if (!q) return;
    const g = new THREE.Group();
    const deckY = 1.15;
    const x0 = boardwalkX(PIER_Z) + 2;
    const x1 = Math.max(C.WORLD.minX + 5, x0 - PIER_LENGTH);
    const woodTex = harborWoodTexture();
    const deckMat = getMat('pierDeck', 0xa07d54, { map: woodTex });
    const plankMat = getMat('pierPlank', 0xa07d54, { map: woodTex });
    const railMat = getMat('pierRail', 0xe6d9a8);
    const planks = [];
    const dummy = new THREE.Object3D();
    for (let x = x0; x > x1; x -= 6) {
      const xb = Math.max(x1, x - 6), len = x - xb;
      g.add(box(len + 0.2, 0.42, 10, deckMat, (x + xb) * 0.5, deckY, PIER_Z));
      for (let t = 0.5; t < len; t += 1.05) {
        dummy.position.set(x - t, deckY + 0.27, PIER_Z);
        dummy.rotation.set(0, Math.PI / 2, 0); dummy.scale.setScalar(1);
        dummy.updateMatrix(); planks.push(dummy.matrix.clone());
      }
    }
    if (planks.length) {
      const m = new THREE.InstancedMesh(new THREE.BoxGeometry(9.6, 0.1, 0.8), plankMat, planks.length);
      planks.forEach(function (mtx, i) { m.setMatrixAt(i, mtx); });
      g.add(m);
    }
    // Piling supports down into the water.
    for (let x = x0; x >= x1; x -= 8) {
      [-4.2, 4.2].forEach(function (oz) {
        beamBetween(g, x, -2.6, PIER_Z + oz, x, deckY - 0.1, PIER_Z + oz, 0.24,
          getMat('pierPiling', 0x6d5138, { map: woodTex }));
      });
      [-4.8, 4.8].forEach(function (oz) {
        beamBetween(g, x, deckY + 0.7, PIER_Z + oz, Math.max(x1, x - 8), deckY + 0.7, PIER_Z + oz, 0.075, railMat);
      });
    }
    const pierCapMat = getMat('pierRailCap', 0xf2eee2);
    for (let x = x0; x >= x1; x -= 2.7) {
      [-4.8, 4.8].forEach(function (oz) {
        const z = PIER_Z + oz;
        beamBetween(g, x, deckY + 0.05, z, x, deckY + 1.8, z, 0.09, railMat);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 7, 5), pierCapMat);
        cap.position.set(x, deckY + 1.85, z);
        g.add(cap);
      });
    }
    for (let x = x0 - 18; x > x1; x -= 26) {
      const lampZ = PIER_Z - 4.1;
      beamBetween(g, x, deckY + 1.8, lampZ, x, deckY + 5.2, lampZ, 0.11, railMat);
      g.add(box(0.8, 0.22, 0.55, beaconBasic('pierLamp', 0xffd98a), x, deckY + 5.3, lampZ));
    }
    // Wide fishing platform at the end, with a cleaning table and bench.
    g.add(box(12, 0.45, 16, deckMat, x1 + 3, deckY, PIER_Z));
    addBench(g, x1 + 3, deckY + 0.3, PIER_Z, Math.PI / 2);
    addSketchfabPropGroup(g, 'trashcan', x1 + 6.4, deckY + 0.225, PIER_Z + 5.8, -0.4,
      { seed: 'pier-bin-a' });
    addSketchfabPropGroup(g, 'trashcan', x0 - 16.5, deckY + 0.225, PIER_Z + 4.1, 0.7,
      { seed: 'pier-bin-b' });
    addSketchfabPropGroup(g, 'rubbish', x1 + 5.1, deckY + 0.235, PIER_Z + 5.6, 0.9,
      { modelId: 'psx_rubbish_d', seed: 'pier-rubbish-a' });
    addSketchfabPropGroup(g, 'rubbish', x0 - 15.35, deckY + 0.235, PIER_Z + 3.85, -0.5,
      { modelId: 'psx_rubbish_e', seed: 'pier-rubbish-b' });
    g.add(box(3.8, 0.18, 1.8, getMat('fishTable', 0xa9adb0), x1 + 3, deckY + 1.2, PIER_Z - 6));
    addShopSign(g, 'PIER END', 5.5, 1.3, 0x1f6b8c, 0xfff4d5, x1 + 8, deckY + 3.6, PIER_Z, -Math.PI / 2);
    // Bait shack at the shore end.
    const shack = new THREE.Group();
    shack.position.set(x0 + 3, deckY, -242);
    shack.add(box(6, 3.6, 5, getMat('baitShack', 0xc28a5b), 0, 1.8, 0));
    shack.add(box(6.8, 0.3, 5.8, getMat('baitRoof', 0x6b5b4b), 0, 3.75, 0));
    addShopSign(shack, 'BAIT & TACKLE', 5.5, 1.2, 0xe2b14c, 0x3d2c18, 0, 2.9, 2.6, 0);
    g.add(shack);

    // Visual-only dock/pier clutter: Sketchfab crate & barrel clusters tucked
    // against the rails and end platform, away from the walking lane. These
    // add no colliders and leave the pier collision/surface rects untouched.
    addPropClutter(g, x0 - 9, deckY + 0.32, PIER_Z - 3.7, 0.35, { seed: 'pier-a', scale: 0.82 });
    addPropClutter(g, x0 - 28, deckY + 0.32, PIER_Z + 3.7, -0.5, { seed: 'pier-b', scale: 0.74 });
    addPropClutter(g, x0 - 46, deckY + 0.32, PIER_Z - 3.7, 0.8, { seed: 'pier-c', scale: 0.78 });
    addPropClutter(g, x1 - 1.4, deckY + 0.225, PIER_Z - 6.1, 1.1, { seed: 'pier-d', scale: 0.78 });

    [
      [x0 - 10, -254, 0xc7524c], [x0 - 22, -246, 0x4f8fc0],
      [x0 - 35, -255, 0xe0a441], [x0 - 47, -245, 0x6aa36a],
      [x1 + 8, -246, 0xc46b91], [x1 + 8, -255, 0x5aa4b4]
    ].forEach(function (a) { addAngler(g, a[0], a[1], deckY + 0.35, -Math.PI / 2, a[2]); });
    scene.add(g);
    Details.pier = true;
    // Conservative collision rectangle for the shortened pier, including the
    // wide end platform and railings. Watercraft use it to steer around the
    // spur instead of sailing through the pilings.
    Details.pierRect = { startX: x0, endX: x1 - 4, z: PIER_Z, halfZ: 9 };
    Details.pierLength = x0 - Details.pierRect.endX;
    Details.pierDeckY = deckY + 0.32;
    const bwCenter = boardwalkX(PIER_Z);
    const bwWaterHalf = (Details.boardwalkZone && Details.boardwalkZone.waterHalf) || 4.8;
    Details.pierPath = {
      minX: x1 + 5,
      maxX: Math.min(x0 - 2, bwCenter - bwWaterHalf - 0.9),
      z: PIER_Z, halfZ: 3.2
    };
    // Walkable pier planks (top = deckY + 0.27 + 0.05) plus the end platform.
    addSurfacePatchRect((x0 + x1) * 0.5, PIER_Z, (x0 - x1) * 0.5 + 0.2, 5.0, deckY + 0.32, 0);
    addSurfacePatchRect(x1 + 3, PIER_Z, 6.0, 8.0, deckY + 0.225, 0);
  }

  function makeDolphin() {
    const g = new THREE.Group();
    const skin = getMat('dolphinSkin', 0x718f9f);
    const belly = getMat('dolphinBelly', 0xcbd8d9);
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), skin);
    body.scale.set(0.78, 0.62, 2.4); body.castShadow = true; g.add(body);
    const underside = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), belly);
    underside.scale.set(0.6, 0.3, 2.05); underside.position.y = -0.27; g.add(underside);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.95, 8), skin);
    snout.rotation.x = Math.PI / 2; snout.position.set(0, -0.05, 2.45); g.add(snout);
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.95, 4), skin);
    fin.position.set(0, 0.72, -0.15); fin.rotation.x = -0.4; g.add(fin);
    [-0.5, 0.5].forEach(function (ex) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 5), getMat('dolphinEye', 0x1c2427));
      eye.position.set(ex, 0.16, 1.6); g.add(eye);
    });
    const tail = new THREE.Group();
    tail.position.z = -2.25;
    [-1, 1].forEach(function (s) {
      const fluke = box(1.15, 0.1, 0.55, skin, s * 0.55, 0, -0.2);
      fluke.rotation.z = s * 0.32; tail.add(fluke);
    });
    g.add(tail);
    g.userData.tail = tail;
    mergeSeaLifeRigid(tail);
    mergeSeaLifeRigid(g, [tail]);
    return g;
  }

  function buildDolphins(scene) {
    if (!CC.ImageMap || !CC.ImageMap.zones || !CC.ImageMap.zones.pier) return;
    for (let i = 0; i < 6; i++) {
      const d = makeDolphin();
      d.userData.phase = i / 6 * Math.PI * 2;
      d.userData.speed = 0.28 + (i % 3) * 0.06;
      d.userData.rx = 24 + (i % 3) * 9;
      d.userData.rz = 12 + (i % 4) * 4;
      // Seed each dolphin on its sea orbit so none ever sit at (0, 0, 0)
      // before the first update tick near the pier.
      const a = d.userData.phase;
      const x = -382 + Math.cos(a) * d.userData.rx;
      const z = -250 + Math.sin(a) * d.userData.rz;
      const wy = CC.RetroWater
        ? CC.RetroWater.waterYFor(x, z, 0, -0.4)
        : C.SEA_LEVEL - 0.4;
      d.position.set(x, wy, z);
      d.rotation.y = Math.atan2(-Math.sin(a) * d.userData.rx, Math.cos(a) * d.userData.rz);
      scene.add(d);
      Details.dolphins.push(d);
    }
  }

  /* ---------- Lucky Stop gas station ---------- */
  // Clean paved driveway from the given parking-lot edge point east to Palm
  // Boulevard. The strip tucks a little way under the lot asphalt at the
  // start and underneath the main road ribbon at the far end, so both seams
  // read as one continuous asphalt surface.
  function buildLuckyStopConnector(scene) {
    const startX = 266.07, startZ = -159.89;
    const nr = CC.nearestRoad ? CC.nearestRoad(startX, startZ, 'paved') : null;
    if (!nr || !isFinite(nr.x) || !isFinite(nr.z)) return null;
    let ux = nr.x - startX, uz = nr.z - startZ;
    const toCenter = Math.hypot(ux, uz);
    if (!(toCenter > 2)) return null;
    ux /= toCenter; uz /= toCenter;
    const nx = -uz, nz = ux;
    const halfWidth = 3.0;
    const lotOverlap = 3.2;
    const roadOverlap = 0.7;
    const ax = startX - ux * lotOverlap, az = startZ - uz * lotOverlap;
    const bx = nr.x + ux * roadOverlap, bz = nr.z + uz * roadOverlap;
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    const rows = Math.max(2, Math.ceil(len / 1.5));
    const pos = [], uv = [], idx = [];
    // Above the lot pads (0.08) and their painted lines (0.09), below the
    // road surface (0.11) so the road ribbon covers the overlapping mouth.
    const yLift = 0.095;
    for (let i = 0; i <= rows; i++) {
      const t = i / rows;
      const cx = ax + dx * t, cz = az + dz * t;
      const lx = cx - nx * halfWidth, lz = cz - nz * halfWidth;
      const rx = cx + nx * halfWidth, rz = cz + nz * halfWidth;
      const ly = (CC.heightAt ? CC.heightAt(lx, lz) : 0) + yLift;
      const ry = (CC.heightAt ? CC.heightAt(rx, rz) : 0) + yLift;
      pos.push(lx, ly, lz, rx, ry, rz);
      // World-space UVs match the parking lots, so the worn asphalt pattern
      // flows continuously from lot to driveway with no visible seam.
      uv.push(lx / 8, lz / 8, rx / 8, rz / 8);
      if (i > 0) {
        const a = (i - 1) * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, asphaltLotMaterial());
    mesh.name = 'LuckyStopConnectorRoad';
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.userData.paved = true;
    scene.add(mesh);
    const midX = (ax + bx) * 0.5, midZ = (az + bz) * 0.5;
    const topY = (CC.heightAt ? CC.heightAt(midX, midZ) : 0) + yLift;
    addSurfacePatchRect(midX, midZ, halfWidth, len * 0.5, topY, Math.atan2(dx, dz));
    const pad = halfWidth + 1.5;
    if (CC.addPavedRect) {
      CC.addPavedRect(
        Math.min(ax, bx) - pad, Math.min(az, bz) - pad,
        Math.max(ax, bx) + pad, Math.max(az, bz) + pad);
    }
    Details.luckyStopConnector = {
      startX: startX, startZ: startZ, endX: nr.x, endZ: nr.z,
      len: toCenter, halfWidth: halfWidth, ux: ux, uz: uz
    };
    return mesh;
  }

  // Curved asphalt approach road from Park Loop B at the supplied start point
  // into the west edge of the Shore Guns & Ammo parking lot. The curve sweeps
  // clear of the roadside sign at (-66.5, -134.86) and lands square on the
  // lot boundary; the same worn road asphalt map keeps the join seamless.
  function buildGunStoreConnector(scene) {
    const gd = CC.gunStoreDriveway;
    if (!gd || typeof CC.gunStoreDrivewayCenterline !== 'function') return null;
    const halfWidth = gd.halfWidth || 2.4;
    const centerline = CC.gunStoreDrivewayCenterline(1.4);
    if (!centerline || centerline.length < 2) return null;
    const first = centerline[0], second = centerline[1];
    let ux0 = second[0] - first[0], uz0 = second[1] - first[1];
    const l0 = Math.hypot(ux0, uz0) || 1;
    ux0 /= l0; uz0 /= l0;
    const last = centerline[centerline.length - 1];
    const prev = centerline[centerline.length - 2];
    let ex = last[0] - prev[0], ez = last[1] - prev[1];
    const le = Math.hypot(ex, ez) || 1;
    ex /= le; ez /= le;
    // Extend a little way under Park Loop's road ribbon at the start and just
    // inside the parking lot at the end so both joins are gap-free.
    const rows = [];
    rows.push([first[0] - ux0 * 3.4, first[1] - uz0 * 3.4]);
    rows.push([first[0], first[1]]);
    for (let i = 1; i < centerline.length; i++) rows.push(centerline[i].slice());
    rows[rows.length - 1] = [last[0] + ex * 0.45, last[1] + ez * 0.45];

    const pos = [], uv = [], idx = [];
    const yLift = 0.095;
    for (let i = 0; i < rows.length; i++) {
      const cur = rows[i];
      const a = rows[Math.max(0, i - 1)], b = rows[Math.min(rows.length - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1];
      const dl = Math.hypot(dx, dz) || 1;
      dx /= dl; dz /= dl;
      const nx = -dz, nz = dx;
      const lx = cur[0] - nx * halfWidth, lz = cur[1] - nz * halfWidth;
      const rx = cur[0] + nx * halfWidth, rz = cur[1] + nz * halfWidth;
      const ly = (CC.heightAt ? CC.heightAt(lx, lz) : 1.2) + yLift;
      const ry = (CC.heightAt ? CC.heightAt(rx, rz) : 1.2) + yLift;
      pos.push(lx, ly, lz, rx, ry, rz);
      uv.push(lx / 8, lz / 8, rx / 8, rz / 8);
      if (i > 0) {
        const a0 = (i - 1) * 2;
        idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, asphaltLotMaterial());
    mesh.name = 'GunStoreConnectorRoad';
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.userData.paved = true;
    scene.add(mesh);
    for (let i = 1; i < rows.length; i++) {
      const ax = rows[i - 1][0], az = rows[i - 1][1];
      const bx = rows[i][0], bz = rows[i][1];
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.08) continue;
      const midX = (ax + bx) * 0.5, midZ = (az + bz) * 0.5;
      const topY = (CC.heightAt ? CC.heightAt(midX, midZ) : 1.2) + yLift;
      addSurfacePatchRect(midX, midZ, halfWidth, len * 0.5, topY, Math.atan2(dx, dz));
    }
    Details.gunStoreConnector = {
      startX: first[0], startZ: first[1], endX: last[0], endZ: last[1],
      halfWidth: halfWidth, rows: rows.length
    };
    return mesh;
  }

  function buildGasStation(scene) {
    const q = CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.gas;
    if (!q) return;
    const g = new THREE.Group();
    const concrete = getMat('gasConcrete', 0x8d908e);
    const red = getMat('luckyRed', 0xd4463f);
    const yellow = getMat('luckyYellow', 0xf0c34b);
    const white = getMat('gasWhite', 0xe9e9e2);

    // Apron and painted parking bays: worn road asphalt, matching the other
    // two neighbouring business lots and the main road network.
    paintGroundRect(scene, q.x - 31, q.z - 24, q.x + 31, q.z + 24, 0xffffff, 0.08, asphaltLotMaterial());
    // Clean shared parking lot for Lucky Stop and the adjacent Coastal Fuel
    // store: two aligned rows of standard 3 m stalls separated by a drive
    // aisle. The east end stays clear for the connector driveway.
    const lotStallW = 3.0;
    const lotStallCount = 16;
    const lotStallX0 = q.x - 28; // 207 .. 255, clear of the east entry lane
    const lotRows = [
      { z0: q.z + 7.7, z1: q.z + 13.6, centerZ: q.z + 10.65, rot: 0 },          // north row, faces aisle
      { z0: q.z + 18.1, z1: q.z + 24.0, centerZ: q.z + 21.05, rot: Math.PI }   // south row, faces aisle
    ];
    lotRows.forEach(function (row) {
      for (let i = 0; i <= lotStallCount; i++) {
        const lx = lotStallX0 + i * lotStallW;
        paintGroundLine(scene, lx, row.z0, lx, row.z1, 0xf0efe6, 0.14, 0.10);
      }
    });
    buildLuckyStopConnector(scene);
    // Customer cars sit squarely in their own stalls. Both stores share this
    // aligned lot, so no vehicle or line crosses another bay.
    if (CC.VehicleFactory) {
      const gasCars = [
        // Lucky Stop customers (north row).
        { stall: 1, row: 0, kind: 'car', color: 0xd9d6c9 },
        { stall: 4, row: 0, kind: 'truck', color: 0x7d9ab5 },
        { stall: 8, row: 0, kind: 'coupe', color: 0xc67d6a },
        { stall: 12, row: 0, kind: 'compact', color: 0x9fb08b },
        { stall: 14, row: 0, kind: 'car', color: 0xe8e5dc },
        // Coastal Fuel customers (south row).
        { stall: 2, row: 1, kind: 'car', color: 0xb9b6aa },
        { stall: 6, row: 1, kind: 'coupe', color: 0x6d889f },
        { stall: 10, row: 1, kind: 'compact', color: 0xb56d5e }
      ];
      gasCars.forEach(function (c) {
        const row = lotRows[c.row];
        const cx = lotStallX0 + (c.stall + 0.5) * lotStallW;
        const cz = row.centerZ;
        const car = CC.VehicleFactory.build(c.kind, c.color);
        car.group.position.set(cx, CC.heightAt(cx, cz) + 0.09, cz);
        car.group.rotation.y = row.rot;
        g.add(registerStaticCar(car.group));
        Details.parkedVehicles++;
      });
    }
    // Convenience store.
    const sx = q.x, sz = q.z - 16;
    const sy = CC.heightAt(sx, sz);
    const store = new THREE.Group();
    store.position.set(sx, sy, sz);
    store.add(box(25, 6.2, 11, white, 0, 3.1, 0));
    store.add(box(26.5, 0.55, 12.5, red, 0, 6.45, 0));
    store.add(box(11, 3.4, 0.16, getMat('storeGlass', 0x6b9db0, { emissive: 0x183440 }), -5.5, 2.6, 5.6));
    store.add(box(2.2, 3.2, 0.18, getMat('storeDoor', 0x3d6e7c), 5.5, 1.6, 5.62));
    store.add(box(2.0, 1.3, 0.1, getMat('storePoster', 0xf0c34b), 9.5, 3.2, 5.65));
    addShopSign(store, 'Lucky Stop', 17, 3.4, 0xd4463f, 0xffe08a, 0, 7.7, 5.7, 0);
    // Shelf silhouettes and a coffee counter visible through the glass.
    for (let i = 0; i < 4; i++) {
      store.add(box(1.0, 2.0, 0.6, getMat('shelf' + i, [0xc7a26b, 0x8fa9b5, 0xd17868, 0x89a96e][i]),
        -9 + i * 2.4, 1.1, 4.7));
    }
    g.add(store);

    // Service canopy and four dual pumps.
    const canopyY = sy + 6.8;
    g.add(box(38, 0.9, 19, red, q.x, canopyY + 0.8, q.z - 2));
    g.add(box(38.8, 0.35, 19.8, yellow, q.x, canopyY + 1.35, q.z - 2));
    [-16, 16].forEach(function (ox) {
      [-9, 9].forEach(function (oz) {
        beamBetween(g, q.x + ox, sy, q.z - 2 + oz, q.x + ox, canopyY + 0.4, q.z - 2 + oz, 0.42, concrete);
      });
    });
    [-12, -4, 4, 12].forEach(function (ox, i) {
      const px = q.x + ox, pz = q.z - 2;
      const py = CC.heightAt(px, pz);
      g.add(box(1.6, 0.22, 5.4, concrete, px, py + 0.12, pz));
      const pump = new THREE.Group();
      pump.position.set(px, py, pz);
      pump.add(box(1.4, 2.4, 1.1, white, 0, 1.3, 0));
      pump.add(box(1.5, 0.3, 1.2, red, 0, 2.55, 0));
      pump.add(box(0.85, 0.55, 0.08, getMat('pumpScreen', 0x1d3e4c, { emissive: 0x1a5a72 }), 0, 1.85, 0.6));
      addShopSign(pump, String(87 + i), 0.9, 0.38, 0xf0c34b, 0x3d2c18, 0, 1.25, 0.58, 0);
      [-0.55, 0.55].forEach(function (hx) {
        const hose = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.055, 5, 10, Math.PI * 1.4),
          getMat('hose', 0x242728));
        hose.position.set(hx, 1.1, 0.7); hose.rotation.y = Math.PI / 2; pump.add(hose);
      });
      g.add(pump);
    });
    // Air pump, bin and a pair of hay? No - a tidy roadside flower bed.
    // Keep the air pump on the west side so the relocated liquor store and
    // its parking lot to the east do not collide with it.
    const airX = q.x - 27, airZ = q.z - 6;
    g.add(box(1.1, 1.6, 0.8, getMat('airPump', 0x5f9a8b), airX, CC.heightAt(airX, airZ) + 0.8, airZ));
    g.add(cylinder(0.5, 0.45, 1.2, 8, getMat('gasBin', 0x3f4a4e), q.x - 26, CC.heightAt(q.x - 26, q.z + 18) + 0.6, q.z + 18));
    for (let i = 0; i < 8; i++) {
      g.add(cylinder(0.08, 0.1, 0.6, 5, getMat('stationFlower', i % 2 ? 0xf06b7b : 0xf0c34b),
        q.x - 12 + i * 3.4, CC.heightAt(q.x - 12 + i * 3.4, q.z + 25) + 0.3, q.z + 25));
    }

    // Tall roadside pylon - moved to the east side of the neighbouring store
    // building so it stands clear of the building and faces Palm Boulevard.
    const signX = 276.5, signZ = -150.5;
    const signY = CC.heightAt(signX, signZ);
    if (CC.createLuckyStopSign) {
      const pylon = CC.createLuckyStopSign({ x: signX, y: signY, z: signZ, rotationY: 0 });
      scene.add(pylon);
      Details.luckyStopSign = pylon;
    } else {
      [-2.2, 2.2].forEach(function (ox) {
        beamBetween(g, signX + ox, signY, signZ, signX + ox, signY + 16, signZ, 0.32, concrete);
      });
      const pylon = new THREE.Group();
      pylon.position.set(signX, signY + 13, signZ);
      pylon.add(box(15, 7.2, 1.1, red, 0, 0, 0));
      pylon.add(box(15.6, 0.4, 1.3, yellow, 0, 3.7, 0));
      pylon.add(box(15.6, 0.4, 1.3, yellow, 0, -3.7, 0));
      addShopSign(pylon, 'Lucky Stop', 14, 5.4, 0xd4463f, 0xffe08a, 0, 0, 0.62, 0);
      addShopSign(pylon, 'Lucky Stop', 14, 5.4, 0xd4463f, 0xffe08a, 0, 0, -0.62, Math.PI);
      g.add(pylon);
      Details.luckyStopSign = pylon;
    }

    // Parking-lot street lamps and pole cameras for the shared Lucky Stop /
    // Coastal Fuel car park: one covers the Lucky Stop north row, one covers
    // the Coastal Fuel south row and forecourt. The Bay Liquor/ABC lot gets
    // its own lamp in buildCommunityShops.
    addParkingLotLamp(scene, q.x - 30.0, q.z + 10.65, Math.PI / 2, {
      name: 'Lucky Stop',
      height: 9.5, armLength: 3.0, lightDistance: 46,
      cameras: [
        { x: q.x, z: q.z - 10.5, yOffset: 2.3 },
        { x: q.x - 5.0, z: q.z + 14.4, yOffset: 1.2 }
      ]
    });
    addParkingLotLamp(scene, q.x + 21.5, q.z + 21.05, -Math.PI / 2, {
      name: 'Coastal Fuel',
      height: 9.5, armLength: 3.0, lightDistance: 46,
      cameras: [
        { x: q.x + 22.0, z: q.z + 34.5, yOffset: 1.8 },
        { x: q.x + 2.0, z: q.z + 16.0, yOffset: 1.2 }
      ]
    });

    scene.add(g);
    Details.gasStation = true;
  }

  /* ---------- roadside fast food with drive-thru ---------- */
  function buildFastFood(scene) {
    const q = CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.fastfood;
    if (!q) return;
    const asphalt = 0x4f5254;
    const lineWhite = 0xece8d8;
    const lineYellow = 0xf0c64d;
    // Use the same procedural worn-asphalt texture as the town roads (plain
    // variant without the centreline) so the drive-thru and car park read as
    // real paved asphalt instead of flat grey paint.
    const tex = CC.TextureGenerator && CC.TextureGenerator.asphaltPlain
      ? CC.TextureGenerator.asphaltPlain() : null;
    const asphaltLotMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: tex, roughness: 0.96, metalness: 0,
      side: THREE.DoubleSide, polygonOffset: true,
      polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    asphaltLotMat.name = 'BurgerBayAsphaltLot';
    // Complete drive-thru loop: west, north and east lanes wrap the Burger Bay
    // building and connect to the front parking lot and Main Street. Terrain-
    // conforming quads keep the east lane visible on the gentle ground slope.
    paintGroundRect(scene, q.x - 25, q.z - 21, q.x + 21, q.z - 11, asphalt, 0.09, asphaltLotMat);   // north lane
    paintGroundRect(scene, q.x - 25, q.z - 11, q.x - 16, q.z + 6, asphalt, 0.09, asphaltLotMat);    // west lane
    paintGroundRect(scene, q.x + 12, q.z - 11, q.x + 21, q.z + 6, asphalt, 0.09, asphaltLotMat);    // east lane
    paintGroundRect(scene, q.x - 25, q.z + 6, q.x + 21, q.z + 43, asphalt, 0.09, asphaltLotMat);    // front lot + entry/exit
    // Dashed yellow drive-thru lane centreline around the building.
    paintGroundDashes(scene, q.x + 16.5, q.z - 19, q.x + 16.5, q.z + 3, lineYellow, 0.2, 0.16, 2.0, 2.0);
    paintGroundDashes(scene, q.x + 14, q.z - 16, q.x - 18, q.z - 16, lineYellow, 0.2, 0.16, 2.0, 2.0);
    paintGroundDashes(scene, q.x - 20.5, q.z + 3, q.x - 20.5, q.z - 19, lineYellow, 0.2, 0.16, 2.0, 2.0);
    // Painted parking bays in the front lot, facing the restaurant.
    const stallX0 = q.x - 15, stallX1 = q.x + 9;
    const stallZ0 = q.z + 7.5, stallZ1 = q.z + 12.9;
    const stallCount = 7;
    for (let i = 0; i <= stallCount; i++) {
      const sx = U.lerp(stallX0, stallX1, i / stallCount);
      paintGroundLine(scene, sx, stallZ0, sx, stallZ1, lineWhite, 0.16, 0.17);
    }
    paintGroundLine(scene, stallX0, stallZ0, stallX1, stallZ0, lineWhite, 0.16, 0.17);
    paintGroundLine(scene, stallX0, stallZ1 - 0.08, stallX1, stallZ1 - 0.08, lineWhite, 0.16, 0.17);
    const stallW = (stallX1 - stallX0) / stallCount;
    Details.fastFoodParkingSpots = [
      { x: stallX0 + stallW * 0.5, z: (stallZ0 + stallZ1) * 0.5, h: Math.PI, kind: 'compact', color: 0x7d9ab5 },
      { x: stallX0 + stallW * 2.5, z: (stallZ0 + stallZ1) * 0.5, h: Math.PI, kind: 'car', color: 0xd9d6c9 },
      { x: stallX0 + stallW * 4.5, z: (stallZ0 + stallZ1) * 0.5, h: Math.PI, kind: 'coupe', color: 0xc67d6a },
      { x: stallX0 + stallW * 6.5, z: (stallZ0 + stallZ1) * 0.5, h: Math.PI, kind: 'car', color: 0x9fb08b }
    ];

    const g = new THREE.Group();
    const bx = q.x - 2, bz = q.z - 2;
    const by = CC.heightAt(bx, bz);
    const wall = facadeMat(0xf1e6cf, 'stucco');
    const red = getMat('fastFoodRed', 0xd84538);
    const yellow = getMat('fastFoodYellow', 0xf2c247);
    const dark = getMat('fastFoodDark', 0x34383a);
    const b = new THREE.Group();
    b.position.set(bx, by, bz);
    b.add(box(26, 6.4, 15, wall, 0, 3.2, 0));
    b.add(box(27.5, 0.6, 16.5, red, 0, 6.7, 0));
    b.add(box(27, 0.25, 3.2, yellow, 0, 4.55, 8.1));
    for (let i = 0; i < 9; i++) {
      b.add(box(2.7, 0.08, 3.3, i % 2 ? red : yellow, -11.2 + i * 2.8, 4.7, 8.1));
    }
    // Front counter and windows face the car park.
    b.add(box(9, 3.4, 0.14, getMat('fastGlass', 0x6d9caf, { emissive: 0x173743 }), -7, 2.8, 7.6));
    b.add(box(2.4, 3.4, 0.14, getMat('fastDoor', 0x3f6d79), 3, 1.7, 7.62));
    b.add(box(6.5, 2.6, 0.16, getMat('fastGlass', 0x6d9caf, { emissive: 0x173743 }), 9, 2.8, 7.62));
    addShopSign(b, 'BURGER BAY', 18, 3.5, 0xd84538, 0xfff0c4, 0, 8.4, 7.8, 0);
    // Drive-thru order and pickup windows on the east wall.
    addShopSign(b, 'ORDER', 3.4, 1.1, 0x2e6d4b, 0xffffff, 13.1, 3.3, 3.6, Math.PI / 2);
    addShopSign(b, 'PICK UP', 3.4, 1.1, 0xc06a2c, 0xffffff, 13.1, 3.3, -2.6, Math.PI / 2);
    b.add(box(0.16, 2.4, 3.6, getMat('fastGlass', 0x6d9caf, { emissive: 0x173743 }), 13.08, 2.5, 3.6));
    b.add(box(0.16, 2.4, 3.6, getMat('fastGlass', 0x6d9caf, { emissive: 0x173743 }), 13.08, 2.5, -2.6));
    g.add(b);

    // Menu board and speaker beside the order point.
    const menu = new THREE.Group();
    menu.add(cylinder(0.1, 0.12, 3.1, 6, dark, 0, 1.55, 0));
    menu.add(box(3.2, 2.1, 0.25, dark, 0, 3.25, 0));
    addShopSign(menu, 'MENU', 2.8, 1.7, 0x26343a, 0xffe9b0, 0, 3.3, 0.14, 0);
    // Keep the order board outside the drive-thru lane, facing approaching cars.
    menu.position.set(q.x + 23.4, CC.heightAt(q.x + 23.4, q.z + 2), q.z + 2);
    menu.rotation.y = -Math.PI / 2;
    g.add(menu);

    // Roadside pylon sign: west end of the river bridge near the guardrail
    // end and several feet back from the road edge.
    const sx = 45, sz = -51.5, sy = CC.heightAt(sx, sz);
    [-2, 2].forEach(function (ox) {
      beamBetween(g, sx + ox, sy, sz, sx + ox, sy + 11, sz, 0.28, dark);
    });
    const pylon = new THREE.Group();
    pylon.position.set(sx, sy + 9.5, sz);
    pylon.add(box(13, 5.6, 1, red, 0, 0, 0));
    pylon.add(box(13.6, 0.35, 1.2, yellow, 0, 2.9, 0));
    pylon.add(box(13.6, 0.35, 1.2, yellow, 0, -2.9, 0));
    addShopSign(pylon, 'BURGER BAY', 12, 4.2, 0xd84538, 0xfff0c4, 0, 0, 0.55, 0);
    addShopSign(pylon, 'BURGER BAY', 12, 4.2, 0xd84538, 0xfff0c4, 0, 0, -0.55, Math.PI);
    addShopSign(pylon, 'DRIVE THRU', 8, 1.5, 0x2e6d4b, 0xffffff, 0, -3.9, 0.55, 0);
    g.add(pylon);

    scene.add(g);
    Details.fastFood = true;
  }

  /* ---------- small jetties along the beach ---------- */
  function buildJetties(scene) {
    const shoreAt = CC.coast && CC.coast.westLine ? CC.coast.westLine : function () { return -300; };
    const woodTex = harborWoodTexture();
    const wood = getMat('jettyWood', 0xa07d54, { map: woodTex });
    const post = getMat('jettyPost', 0x6d5138, { map: woodTex });
    const capMat = getMat('jettyCap', 0xe6d9a8);
    const deckTop = 1.33;
    [-180, -125, 250, 310].forEach(function (z, i) {
      const shore = shoreAt(z);
      const length = i % 2 ? 22 : 28;
      const width = 5;
      const x0 = shore + 2, x1 = shore - length;
      const mx = CC.ImageMap && CC.ImageMap.inZone && CC.ImageMap.inZone((x0 + x1) * 0.5, z, 'pier');
      if (mx) return;
      const jg = new THREE.Group();
      jg.name = 'Jetty';
      const span = x0 - x1;
      const moduleCount = Math.max(1, Math.ceil(span / 4.4));
      const slotLen = span / moduleCount;
      const firstX = x0 - slotLen * 0.5;
      // The fallback deck + pilings stay inside deckGroup. The first Sketchfab
      // dock module is attached to it (hiding the fallback only on success);
      // the remaining modules tile along the jetty as static visual siblings.
      const deckGroup = new THREE.Group();
      deckGroup.name = 'JettyDeck';
      deckGroup.position.set(firstX, 0, z);
      deckGroup.add(box(span, 0.35, width, wood, (x0 + x1) * 0.5 - firstX, 1.15, 0));
      for (let x = x1 + 2; x <= x0; x += 5) {
        [-width * 0.5 + 0.4, width * 0.5 - 0.4].forEach(function (dz) {
          beamBetween(deckGroup, x - firstX, 0.05, dz, x - firstX, 1.45, dz, 0.16, post);
          const cap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 5), capMat);
          cap.position.set(x - firstX, 1.5, dz);
          deckGroup.add(cap);
        });
      }
      const dockTarget = { width: slotLen + 0.08, height: deckTop, length: width };
      const firstDock = attachSketchfabProp(deckGroup, 'dock', {
        seed: 'jetty|' + i + '|0', target: dockTarget
      });
      jg.add(deckGroup);
      if (firstDock) {
        for (let k = 1; k < moduleCount; k++) {
          const mg = new THREE.Group();
          mg.name = 'JettyDeckModule';
          mg.position.set(firstX - k * slotLen, 0, z);
          if (attachSketchfabProp(mg, 'dock', {
            seed: 'jetty|' + i + '|' + k, target: dockTarget
          })) jg.add(mg);
        }
      }
      // A bench, bin and small lamp make each jetty read as a fishing spot.
      const bench = new THREE.Group();
      bench.position.set(x1 + 5, deckTop, z);
      bench.add(box(2.6, 0.16, 0.8, post, 0, 0.08, 0));
      attachSketchfabProp(bench, 'bench', { seed: 'jettybench|' + i });
      jg.add(bench);
      addSketchfabPropGroup(jg, 'trashcan', x1 + 7.5, deckTop, z + 1.2, 0,
        { seed: 'jettybin|' + i });
      const lampZ = z + width * 0.5 - 0.5;
      jg.add(cylinder(0.08, 0.1, 3.2, 6, post, x1 + 3, 2.8, lampZ));
      jg.add(box(0.85, 0.18, 0.5, lampMat, x1 + 3, 4.5, lampZ));
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.5, 7, 5), lampGlowMat);
      glow.position.set(x1 + 3, 4.4, lampZ);
      jg.add(glow);
      scene.add(jg);
      Details.jetties++;
    });
  }

  /* ---------- businesses and parking lots ---------- */
  const businessDefs = [
    { name: 'COASTAL FUEL', sub: 'GAS & SNACKS', x: 258, z: -145, w: 18, l: 12, color: 0xe8e2d2, roof: 0xb5553f, stalls: 5, noFence: true,
      style: 'clapboard', roofStyle: 'shingle', kind: 'market', awning1: '#b64836', awning2: '#efe4c9',
      signBg: '#9a3a2c', signFg: '#fff2cf', doorColor: 0x4c6863 },
    { name: 'SEASIDE DINER', sub: 'OPEN ALL DAY', x: -125, z: -145, w: 20, l: 14, color: 0xf0e4c8, roof: 0x3f6b8a, stalls: 6, noFence: true,
      style: 'stucco', roofStyle: 'shingle', kind: 'diner', awning1: '#2f6f86', awning2: '#f0e4c8',
      signBg: '#1f4f68', signFg: '#fff1c8', doorColor: 0x395866, noSign: true, roofClutter: false },
    { name: 'BAY HARDWARE', sub: 'TOOLS & SUPPLIES', x: 258, z: 115, w: 22, l: 14, color: 0xd8dfd2, roof: 0x9a5e3c, stalls: 6, noFrontFence: true,
      style: 'brick', roofStyle: 'shingle', kind: 'hardware', awning1: '#8a5a34', awning2: '#e6d6b8',
      signBg: '#4c3623', signFg: '#ffe3a6', doorColor: 0x5b3e2c },
    { name: 'DRIFTWOOD MOTEL', sub: 'VACANCY', x: -205, z: 212, w: 24, l: 12, color: 0xe6d9c4, roof: 0x6a5a72, stalls: 7,
      style: 'stucco', roofStyle: 'shingle', kind: 'motel', awning1: '#6a4d74', awning2: '#e6d9c4',
      signBg: '#48112f', signFg: '#ffd166', doorColor: 0x4b3941 }
  ];

  function parkingTexture(stalls, dinerEntrance) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const g = c.getContext('2d');
    // Worn grey asphalt (matches the GTA-SA-style road texture, not black):
    // tonal patches, coarse aggregate speckle, cracks and oil stains.
    g.fillStyle = '#54585c'; g.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 14; i++) {
      const w = 30 + rng() * 70, h = 20 + rng() * 50;
      const v = Math.floor(72 + rng() * 34);
      g.fillStyle = 'rgba(' + v + ',' + (v + 3) + ',' + (v + 6) + ',0.4)';
      g.fillRect(rng() * (512 - w), rng() * (128 - h), w, h);
    }
    for (let i = 0; i < 2600; i++) {
      const v = Math.floor(U.randRange(rng, 58, 148));
      g.fillStyle = 'rgba(' + v + ',' + (v + 2) + ',' + (v + 4) + ',0.55)';
      const sz = rng() < 0.2 ? 2 : 1;
      g.fillRect(rng() * 512, rng() * 128, sz, sz);
    }
    for (let i = 0; i < 10; i++) {
      const x = rng() * 512, y = rng() * 128, r = 8 + rng() * 22;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, 'rgba(30,33,36,0.3)');
      grad.addColorStop(1, 'rgba(30,33,36,0)');
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      let x = rng() * 512, y = rng() * 128;
      g.strokeStyle = 'rgba(30,33,36,0.55)';
      g.lineWidth = 1 + rng() * 1.4;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (rng() - 0.5) * 30; y += (rng() - 0.5) * 22; g.lineTo(x, y); }
      g.stroke();
    }
    g.strokeStyle = '#e6e6dc'; g.lineWidth = 3;
    for (let i = 0; i <= stalls; i++) {
      const x = 8 + i * (496 / stalls);
      // The center stall line stops short of the Seaside Diner driveway
      // entrance so no white paint runs across the connecting asphalt apron.
      const yEnd = (dinerEntrance && i === Math.floor(stalls / 2)) ? 86 : 114;
      g.beginPath(); g.moveTo(x, 14); g.lineTo(x, yEnd); g.stroke();
    }
    if (dinerEntrance) {
      // Leave the front boundary line open where the driveway apron joins.
      g.beginPath(); g.moveTo(8, 114); g.lineTo(174, 114); g.stroke();
      g.beginPath(); g.moveTo(338, 114); g.lineTo(504, 114); g.stroke();
    } else {
      g.beginPath(); g.moveTo(8, 114); g.lineTo(504, 114); g.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Painted white parking-bay lines for a textured-asphalt lot, matching the
  // old parkingTexture stripe layout without replacing the road asphalt map.
  function addAsphaltLotStripes(group, lotW, lotZ, stalls, yLocal) {
    const lineMat = getMat('asphaltLotLine', 0xe6e6dc, {
      side: THREE.DoubleSide, polygonOffset: true,
      polygonOffsetFactor: -3, polygonOffsetUnits: -3
    });
    const lineW = 3 / 512 * lotW;
    const z0 = lotZ - 10 + 14 / 128 * 20;
    const z1 = lotZ - 10 + 114 / 128 * 20;
    const len = z1 - z0;
    for (let i = 0; i <= stalls; i++) {
      const xPx = 8 + i * (496 / stalls);
      const lx = (xPx / 512 - 0.5) * lotW;
      const line = new THREE.Mesh(new THREE.PlaneGeometry(lineW, len), lineMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(lx, yLocal, (z0 + z1) * 0.5);
      line.receiveShadow = false;
      line.castShadow = false;
      group.add(line);
    }
    const edgeW = (504 - 8) / 512 * lotW;
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(edgeW, lineW), lineMat);
    edge.rotation.x = -Math.PI / 2;
    edge.position.set(0, yLocal, z1);
    edge.receiveShadow = false;
    edge.castShadow = false;
    group.add(edge);
  }

  function buildBusinesses(scene) {
    if (!CC.VehicleFactory) return;
    Details.businessSites = [];
    Details.businessFrontFencesSkipped = 0;
    businessDefs.forEach(function (b) {
      const checkFront = b.l * 0.5 + 0.04;
      const checkLotW = b.stalls * 3.4 + 4;
      const checkFx = checkLotW * 0.5 + 2, checkBack = -b.l * 0.5 - 3, checkFrontZ = checkFront + 24;
      // Check the building AND the whole fenced yard, not just the centre, so
      // no rail or parking bay can end up on the asphalt.
      function compoundClearBase(cx, cz, rot) {
        const cos = Math.cos(rot), sin = Math.sin(rot);
        function world(lx, lz) {
          // Three.js Y-rotation convention (matches the rendered group):
          // local +X -> (cos, -sin), local +Z -> (sin, cos) in world XZ.
          return { x: cx + lx * cos + lz * sin, z: cz - lx * sin + lz * cos };
        }
        const samples = [];
        [[-checkFx, checkBack], [checkFx, checkBack], [-checkFx, checkFrontZ], [checkFx, checkFrontZ],
         [-4, checkFrontZ], [4, checkFrontZ]].forEach(function (p) { samples.push(world(p[0], p[1])); });
        [-b.w * 0.5, b.w * 0.5].forEach(function (lx) {
          [-b.l * 0.5, b.l * 0.5].forEach(function (lz) { samples.push(world(lx, lz)); });
        });
        // Walk each fence edge as well, so a long rail crossing a road is caught.
        [[-checkFx, checkBack, -checkFx, checkFrontZ], [checkFx, checkBack, checkFx, checkFrontZ],
         [-checkFx, checkBack, checkFx, checkBack], [-checkFx, checkFrontZ, checkFx, checkFrontZ],
         [-checkFx, checkFrontZ, -4, checkFrontZ], [4, checkFrontZ, checkFx, checkFrontZ]].forEach(function (e) {
          const len = Math.hypot(e[2] - e[0], e[3] - e[1]);
          const n = Math.max(2, Math.ceil(len / 2));
          for (let i = 0; i <= n; i++) samples.push(world(U.lerp(e[0], e[2], i / n), U.lerp(e[1], e[3], i / n)));
        });
        for (let i = 0; i < samples.length; i++) {
          const p = samples[i];
          if (!dry(p.x, p.z) || CC.roadClearance(p.x, p.z, 0.6) < 2.5) return false;
        }
        for (let i = 0; i < CC.World.obstacles.length; i++) {
          const o = CC.World.obstacles[i];
          if (o.type === 'tree' || o.type === 'bush') continue;
          if (U.distance2D(cx, cz, o.x, o.z) < o.r + 11) return false;
        }
        return true;
      }
      // Baked homes that would sit inside the fenced lot (30 m in front).
      // Centre-only checks let a home sit inside the parking lot even when it
      // clears the building by 11 m.
      function lotHomesAt(cx, cz, rot) {
        const cos = Math.cos(rot), sin = Math.sin(rot);
        const homes = CC.World.imageBuildings || [];
        const hits = [];
        for (let i = 0; i < homes.length; i++) {
          const h = homes[i];
          if (!h || !isFinite(h.x) || !isFinite(h.z)) continue;
          const dx = h.x - cx, dz = h.z - cz;
          const lx = dx * cos - dz * sin;
          const lz2 = dx * sin + dz * cos;
          if (Math.abs(lx) < checkFx + 5 && lz2 > checkBack - 4 && lz2 < checkFrontZ + 4) hits.push(h);
        }
        return hits;
      }
      // A home in the lot: nudge the whole site over by one lot width along the
      // frontage until the fenced yard clears every baked home, instead of
      // dropping the building.
      function shiftOverOneLot(cx, cz, rot) {
        const cos = Math.cos(rot), sin = Math.sin(rot);
        const step = checkLotW + 4;
        for (let s = 0; s < 2; s++) {
          const dir = s === 0 ? -1 : 1;
          const sx = cx + dir * step * cos;
          const sz = cz - dir * step * sin;
          if (!dry(sx, sz) || isRoad(sx, sz)) continue;
          if (!compoundClearBase(sx, sz, rot)) continue;
          if (lotHomesAt(sx, sz, rot).length) continue;
          return { x: sx, z: sz, rot: rot };
        }
        return null;
      }
      let x = b.x, z = b.z, rot = 0, ok = false;
      if (b.name === 'COASTAL FUEL') {
        // Keep Coastal Fuel on a deterministic, road-aligned plot beside the
        // Lucky Stop apron. Its former random diagonal placement clipped the
        // shared parking lot and painted a second set of angled bay lines.
        x = b.x; z = b.z; rot = Math.PI; ok = true;
      } else {
        for (let attempt = 0; attempt < 64 && !ok; attempt++) {
          const ang = attempt * 2.399;
          const rad = Math.floor(attempt / 8) * 11;
          const tx = b.x + Math.cos(ang) * rad;
          const tz = b.z + Math.sin(ang) * rad;
          if (!dry(tx, tz) || isRoad(tx, tz)) continue;
          const base = Math.atan2(-tx, -tz) + Math.PI;
          const rotations = [base, base + Math.PI * 0.5, base - Math.PI * 0.5, base + Math.PI];
          for (let r = 0; r < rotations.length && !ok; r++) {
            if (!compoundClearBase(tx, tz, rotations[r])) continue;
            if (lotHomesAt(tx, tz, rotations[r]).length) {
              const shifted = shiftOverOneLot(tx, tz, rotations[r]);
              if (shifted) { x = shifted.x; z = shifted.z; rot = shifted.rot; ok = true; }
            } else {
              x = tx; z = tz; rot = rotations[r]; ok = true;
            }
          }
        }
      }
      if (!ok) return;
      const y = CC.heightAt(x, z);
      const g = new THREE.Group();
      g.userData.batchableRoot = true;
      const isCoastalFuel = b.name === 'COASTAL FUEL';
      const isSeasideDiner = b.name === 'SEASIDE DINER';
      let roofSlab = null;

      // Building body and roof. Footprint, centre, elevation and rotation
      // stay exactly as generated; only the facade/roof dressing changes.
      const front = b.l * 0.5 + 0.04;
      const P = CC.PSXBuildings || null;
      if (P) {
        const wall = P.wallMaterial(b.style || 'brick', b.color);
        const roof = P.roofMaterial(b.roofStyle || 'shingle', b.roof);
        g.add(box(b.w, 4.6, b.l, wall, 0, 2.3, 0));
        roofSlab = box(b.w + 1.2, 0.5, b.l + 1.2, roof, 0, 4.85, 0);
        g.add(roofSlab);
        if (b.kind === 'motel') {
          P.decorateMotelBlock(g, {
            name: b.name, sub: b.sub, w: b.w, l: b.l, h: 4.6, rooms: 6,
            bz: 0, front: front, trim: 0xe4d7b9, roofY: 5.1,
            doorColor: b.doorColor, signW: 11, signY: 5.95,
            signBg: b.signBg, signFg: b.signFg, porchRail: true, railDepth: 1.65
          });
        } else {
          P.decorateStorefront(g, {
            name: b.name, sub: b.sub, w: b.w, l: b.l, h: 4.6, bz: 0, front: front,
            kind: b.kind || 'shop', trim: 0xe1d6bf, roofY: 5.1,
            awning1: b.awning1, awning2: b.awning2,
            signBg: b.signBg, signFg: b.signFg, doorColor: b.doorColor,
            signW: Math.min(b.w - 2.2, 13.5), signY: 5.95,
            // COASTAL FUEL and SEASIDE DINER use dedicated rooftop sign
            // modules instead of the generic fascia sign / roof clutter.
            noSign: isCoastalFuel || isSeasideDiner,
            roofClutter: !isCoastalFuel && !isSeasideDiner
          });
        }
      } else {
        const wall = facadeMat(b.color, 'brick');
        const roof = getMat('bizRoof' + b.name, b.roof);
        g.add(box(b.w, 4.6, b.l, wall, 0, 2.3, 0));
        roofSlab = box(b.w + 1.2, 0.5, b.l + 1.2, roof, 0, 4.85, 0);
        g.add(roofSlab);
        // Horizontal siding lines.
        const siding = getMat('bizSiding', 0xbfc3ba);
        for (let ry = 0.7; ry < 4.5; ry += 0.85) {
          g.add(box(b.w + 0.06, 0.08, b.l + 0.06, siding, 0, ry, 0));
        }
        // Storefront glazing and door on the front (+Z) face.
        const glass = new THREE.MeshStandardMaterial({
          color: 0x9fc4d4, emissive: 0x18303a, emissiveIntensity: 0.35,
          metalness: 0.25, roughness: 0.25
        });
        const doorMat = getMat('bizDoor', 0x6b4a33);
        const winW = b.w / 5;
        for (let i = 0; i < 5; i++) {
          if (i === 2) {
            g.add(box(winW * 0.8, 2.9, 0.14, doorMat, (i - 2) * winW, 1.45, front));
            g.add(box(0.16, 0.16, 0.16, getMat('bizKnob', 0xd9c27a), (i - 2) * winW + 0.5, 1.5, front + 0.12));
          } else {
            g.add(box(winW * 0.85, 2.3, 0.14, glass, (i - 2) * winW, 2.5, front));
          }
        }
        // Awning.
        g.add(box(b.w + 1, 0.22, 2.6, roof, 0, 4.0, front + 1.3));
        // Fascia sign with business name (COASTAL FUEL and SEASIDE DINER use
        // dedicated rooftop signs).
        if (!isCoastalFuel && !isSeasideDiner) {
          const fasciaMat = new THREE.MeshLambertMaterial({ map: signFaceTexture(b.name, 'plain') });
          if (CC.blankBackSignMaterial) CC.blankBackSignMaterial(fasciaMat);
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(b.w, 20), 2.1), fasciaMat);
          sign.position.set(0, 5.9, front + 0.3);
          g.add(sign);
          g.add(box(0.16, 0.16, 0.16, roof, 0, 5.0, front + 1.0));
        }
      }

      // Parking lot in front of the building. COASTAL FUEL shares Lucky
      // Stop's clean aligned parking lot, so it only gets a short paved front
      // apron joining the storefront to that lot (no duplicate rotated bays).
      const lotZ = front + 12;
      const lotW = b.stalls * 3.4 + 4;
      if (isCoastalFuel) {
        const northFace = z - b.l * 0.5;
        paintGroundRect(scene, x - b.w * 0.5 - 1.5, northFace - 6.2,
          x + b.w * 0.5 + 1.5, northFace + 0.7, 0xffffff, 0.085, asphaltLotMaterial());
      } else {
        const lot = new THREE.Mesh(new THREE.PlaneGeometry(lotW, 20),
          new THREE.MeshLambertMaterial({ map: parkingTexture(b.stalls, isSeasideDiner) }));
        lot.rotation.x = -Math.PI / 2;
        lot.position.set(0, 0.07, lotZ);
        lot.receiveShadow = true;
        lot.userData.paved = true;
        g.add(lot);
        // Parked cars in the stalls.
        const carColors = [0xd9d6c9, 0x7d9ab5, 0xc67d6a, 0x9fb08b, 0xd6b45f, 0xe8e5dc];
        for (let i = 0; i < b.stalls; i++) {
          if (rng() < 0.25) continue;
          const cx = (i - (b.stalls - 1) / 2) * 3.4;
          const car = CC.VehicleFactory.build(rng() < 0.2 ? 'truck' : 'car',
            carColors[Math.floor(rng() * carColors.length)]);
          car.group.position.set(cx, 0.08, lotZ + (rng() < 0.5 ? 3.5 : -3.5));
          car.group.rotation.y = (rng() < 0.5 ? 0 : Math.PI) + (rng() - 0.5) * 0.05;
          g.add(registerStaticCar(car.group));
          Details.parkedVehicles++;
        }
      }

      // Perimeter fence with an entrance gap at the front. The former
      // COASTAL FUEL site sits inside the Lucky Stop apron, so it stays open.
      const fx = lotW * 0.5 + 2, fzBack = -b.l * 0.5 - 3, fzFront = front + 24;
      let businessFenceRuns = null;
      if (!b.noFence) {
        const fenceMat = getMat('bizFence', 0xcfd3cb);
        businessFenceRuns = [
          [-fx, fzBack, -fx, fzFront],
          [fx, fzBack, fx, fzFront],
          [-fx, fzBack, fx, fzBack]
        ];
        if (!b.noFrontFence) {
          businessFenceRuns.push([-fx, fzFront, -4, fzFront]);
          businessFenceRuns.push([4, fzFront, fx, fzFront]);
        } else {
          // Bay Hardware's frontage faces the North Shops bus stop, so the
          // sidewalk stays open all the way across the property line.
          Details.businessFrontFencesSkipped = (Details.businessFrontFencesSkipped || 0) + 1;
        }
        Details.businessFences = (Details.businessFences || 0) + 1;
      }

      g.position.set(x, y, z);
      g.rotation.y = rot;
      scene.add(g);
      if (businessFenceRuns) {
        g.updateMatrixWorld(true);
        const bfMat = getMat('bizFence', 0xcfd3cb);
        for (let bri = 0; bri < businessFenceRuns.length; bri++) {
          const r = businessFenceRuns[bri];
          if (CC.FenceSystem && CC.FenceSystem.buildWoodRun) {
            CC.FenceSystem.buildWoodRun(g, r[0], r[1], r[2], r[3], 0, bfMat, 1.6, 2.6, null);
          }
        }
      }
      if (isCoastalFuel && CC.createCoastalFuelSign) {
        g.updateMatrixWorld(true);
        const fuelSign = CC.createCoastalFuelSign({
          isNight: !!(CC.Weather && U.clamp(CC.Weather.night || 0, 0, 1) > 0.5)
        });
        scene.add(fuelSign);
        fuelSign.mountOnBuilding(roofSlab || g, { x: 0, z: 0 }, rot);
        Details.coastalFuelSign = fuelSign;
        Details.coastalFuelSignGroup = fuelSign;
      }
      Details.businessSites.push({
        name: b.name, x: x, z: z, rot: rot,
        fx: fx, fzBack: fzBack, fzFront: fzFront
      });
      // Seaside Diner: clean, smooth connecting driveway from the open lot
      // straight to the near edge of the nearest paved road. The old white
      // edge-line ribbons ran across the roadway and were removed.
      if (isSeasideDiner) {
        g.updateMatrixWorld(true);
        const nightNow = !!(CC.Weather && U.clamp(CC.Weather.night || 0, 0, 1) > 0.5);
        if (CC.createSeasideDinerSign) {
          const roofTop = roofSlab || g;
          const roofTopBox = new THREE.Box3().setFromObject(roofTop);
          const dinerSign = CC.createSeasideDinerSign({
            isNight: nightNow,
            includeColliders: true,
            enableFlicker: true
          });
          scene.add(dinerSign);
          // The roof top sits at y ~= 5.1; pull the sign toward the street
          // (local +Z) so the whole cabinet stays over the roof slab.
          const zOff = Math.min(4.3, Math.max(0, (roofTopBox.max.z - roofTopBox.min.z) * 0.5 - 3.1));
          dinerSign.mountOnRoof(roofTopBox, {
            x: zOff * Math.sin(rot),
            z: zOff * Math.cos(rot)
          }, rot);
          dinerSign.name = 'SeasideDinerRooftopSign';
          Details.seasideDinerSign = dinerSign;
        }
        if (CC.nearestRoad) {
          const dCos = Math.cos(rot), dSin = Math.sin(rot);
          const toWorld = function (lx, lz) {
            return { x: x + lx * dCos + lz * dSin, z: z - lx * dSin + lz * dCos };
          };
          const dStart = toWorld(0, fzFront - 2);
          const nr = CC.nearestRoad(dStart.x, dStart.z, 'paved');
          if (nr && isFinite(nr.x) && isFinite(nr.z)) {
            let ddx = nr.x - dStart.x, ddz = nr.z - dStart.z;
            const toCenter = Math.hypot(ddx, ddz) || 1;
            const roadHalf = Math.max(4, (nr.width || 12) * 0.5);
            // Stop at the road pavement edge (with a small overlap so the
            // driveway and highway meet without a gap or a seam wedge).
            const driveLen = Math.max(2, toCenter - roadHalf + 0.65);
            const ux = ddx / toCenter, uz = ddz / toCenter;
            const dEnd = { x: dStart.x + ux * driveLen, z: dStart.z + uz * driveLen };
            ddx = dEnd.x - dStart.x; ddz = dEnd.z - dStart.z;
            const dLen = Math.hypot(ddx, ddz) || 1;
            if (driveLen > 3 && driveLen < 48) {
              const nx = uz, nz = -ux;
              const surfAt = function (px, pz) {
                return CC.getSurfaceHeight
                  ? CC.getSurfaceHeight(px, pz, { surface: 'paved', mode: 'vehicle' })
                  : CC.heightAt(px, pz);
              };
              const halfWidth = 3.8;
              // Start the asphalt a little way inside the parking lot so the
              // angled lot edge and driveway become one clean, gap-free apron.
              const lotOverlap = 4.4;
              const rStart = { x: dStart.x - ux * lotOverlap, z: dStart.z - uz * lotOverlap };
              const rdx = dEnd.x - rStart.x, rdz = dEnd.z - rStart.z;
              const rLen = Math.hypot(rdx, rdz) || 1;
              const posArr = [], uvArr = [], idxArr = [];
              const steps = Math.max(10, Math.ceil(rLen / 1.25));
              for (let si = 0; si <= steps; si++) {
                const t = si / steps;
                const cxr = rStart.x + rdx * t, czr = rStart.z + rdz * t;
                // Average the two shoulder heights (plus a touch of centre
                // grade) so each cross-section stays planar and smooth.
                const lx = cxr - nx * halfWidth, lz = czr - nz * halfWidth;
                const rx2 = cxr + nx * halfWidth, rz2 = czr + nz * halfWidth;
                const yL = surfAt(lx, lz);
                const yR = surfAt(rx2, rz2);
                const yC = surfAt(cxr, czr);
                const rowY = (yL + yR + yC * 2) * 0.25 + 0.095;
                posArr.push(lx, rowY, lz);
                posArr.push(rx2, rowY, rz2);
                uvArr.push(lx / 8, lz / 8);
                uvArr.push(rx2 / 8, rz2 / 8);
                if (si > 0) {
                  const a0 = (si - 1) * 2;
                  idxArr.push(a0, a0 + 2, a0 + 1, a0 + 1, a0 + 2, a0 + 3);
                }
              }
              const geo = new THREE.BufferGeometry();
              geo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
              geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
              geo.setIndex(idxArr);
              geo.computeVertexNormals();
              const driveMat = (typeof junctionApronMaterial === 'function')
                ? junctionApronMaterial() : getMat('bizDriveAsphalt', 0x565a5e);
              const driveMesh = new THREE.Mesh(geo, driveMat);
              driveMesh.name = 'SeasideDinerDriveway';
              driveMesh.receiveShadow = true;
              driveMesh.castShadow = false;
              driveMesh.userData.paved = true;
              scene.add(driveMesh);
              const midX = (rStart.x + dEnd.x) * 0.5, midZ = (rStart.z + dEnd.z) * 0.5;
              const topY = Math.max(surfAt(dStart.x, dStart.z), surfAt(dEnd.x, dEnd.z)) + 0.095;
              addSurfacePatchRect(midX, midZ, halfWidth, rLen * 0.5, topY, Math.atan2(rdx, rdz));
              Details.dinerDriveway = {
                x0: dStart.x, z0: dStart.z, x1: dEnd.x, z1: dEnd.z,
                len: dLen, ux: ux, uz: uz, nx: nx, nz: nz
              };
              // Roadside pole sign next to the connecting road, facing
              // traffic along the highway (double-sided faces).
              if (CC.createSeasideDinerPoleSign) {
                const poleCandidates = [
                  { t: 0.58, side: 1 }, { t: 0.58, side: -1 },
                  { t: 0.46, side: 1 }, { t: 0.46, side: -1 },
                  { t: 0.70, side: 1 }, { t: 0.70, side: -1 }
                ];
                let spot = null;
                for (let ci = 0; ci < poleCandidates.length && !spot; ci++) {
                  const cand = poleCandidates[ci];
                  const cx0 = dStart.x + ddx * cand.t, cz0 = dStart.z + ddz * cand.t;
                  const px = cx0 + nx * cand.side * 5.9;
                  const pz = cz0 + nz * cand.side * 5.9;
                  if (!dry(px, pz)) continue;
                  if (CC.roadClearance && CC.roadClearance(px, pz, 0.6) < 0.35) continue;
                  let clear = true;
                  const obs = CC.World.obstacles || [];
                  for (let oi = 0; oi < obs.length; oi++) {
                    const oo = obs[oi];
                    if (!oo || oo.type === 'tree' || oo.type === 'bush') continue;
                    if (Math.hypot(px - oo.x, pz - oo.z) < (oo.r || 1) + 1.1) { clear = false; break; }
                  }
                  if (!clear) continue;
                  spot = { x: px, z: pz };
                }
                if (spot) {
                  const py = CC.getSurfaceHeight
                    ? CC.getSurfaceHeight(spot.x, spot.z, { surface: 'paved', mode: 'vehicle' })
                    : CC.heightAt(spot.x, spot.z);
                  const roadHit = CC.nearestRoad(spot.x, spot.z, 'paved') || nr;
                  let yaw = Math.atan2(roadHit.dx, roadHit.dz);
                  const poleSign = CC.createSeasideDinerPoleSign({
                    isNight: nightNow,
                    doubleSided: true,
                    includeCollider: true,
                    enableFlicker: true
                  });
                  scene.add(poleSign);
                  poleSign.placeAtRoadside(spot.x, py, spot.z, yaw);
                  poleSign.name = 'SeasideDinerPoleSign';
                  Details.seasideDinerPoleSign = poleSign;
                }
              }
            }
          }
        }
      }
      CC.World.obstacles.push({ x: x, z: z, r: Math.max(b.w, b.l) * 0.52, type: 'landmark' });
      Details.businesses = (Details.businesses || 0) + 1;
    });
  }

  /* ---------- community sites ---------- */
  function serviceSite(name) {
    const zones = CC.ImageMap && CC.ImageMap.zones;
    const q = zones && zones[name];
    if (!q) return null;
    const g = new THREE.Group();
    g.position.set(q.x, CC.heightAt(q.x, q.z), q.z);
    return { q: q, g: g, name: name };
  }
  function servicePad(g, w, d, color, y) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(color, { side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = y == null ? 0.06 : y;
    m.receiveShadow = true;
    m.userData.paved = true;
    g.add(m);
    return m;
  }
  let satelliteGravelMat = null;
  function satelliteGravelMaterial() {
    if (satelliteGravelMat) return satelliteGravelMat;
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#968d7b'; ctx.fillRect(0, 0, 128, 128);
    const random = pixelRand(84371);
    const chips = ['#b8ae99', '#aaa18e', '#837c6e', '#c8bda6', '#756f64', '#9f9684'];
    for (let i = 0; i < 3100; i++) {
      ctx.fillStyle = chips[Math.floor(random() * chips.length)];
      const size = random() < 0.88 ? 1 : 2;
      ctx.fillRect(Math.floor(random() * 128), Math.floor(random() * 128), size, size);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 10);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestMipmapNearestFilter;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    satelliteGravelMat = new THREE.MeshLambertMaterial({
      color: 0xe0d5c0, map: tex, side: THREE.DoubleSide, flatShading: true
    });
    satelliteGravelMat.name = 'SatelliteUplinkGravel';
    return satelliteGravelMat;
  }
  let airportGravelMat = null;
  function airportGravelMaterial(w, d) {
    if (!airportGravelMat) {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 128;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#a39d90'; ctx.fillRect(0, 0, 128, 128);
      const random = pixelRand(31837);
      const chips = ['#beb6a3', '#b0a795', '#8c8477', '#cdc3ad', '#7e786d', '#a69d8a'];
      for (let i = 0; i < 3400; i++) {
        ctx.fillStyle = chips[Math.floor(random() * chips.length)];
        const size = random() < 0.84 ? 1 : 2;
        ctx.fillRect(Math.floor(random() * 128), Math.floor(random() * 128), size, size);
      }
      for (let i = 0; i < 140; i++) {
        ctx.fillStyle = random() < 0.5 ? 'rgba(82,75,64,0.35)' : 'rgba(226,218,200,0.28)';
        ctx.fillRect(Math.floor(random() * 128), Math.floor(random() * 128), 2 + Math.floor(random() * 3), 1 + Math.floor(random() * 2));
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestMipmapNearestFilter;
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      airportGravelMat = new THREE.MeshLambertMaterial({
        color: 0xffffff, map: tex, side: THREE.DoubleSide, flatShading: true
      });
      airportGravelMat.name = 'AirportGravel';
    }
    airportGravelMat.map.repeat.set(Math.max(1, w / 5), Math.max(1, d / 5));
    return airportGravelMat;
  }

  /* ---------- airport perimeter: PSX chain-link + razor wire ---------- */
  let airportLinkTex = null, airportSteelTex = null;
  function airportChainLinkTexture() {
    if (airportLinkTex) return airportLinkTex;
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 64, 64);
    for (let k = -64; k < 128; k += 16) {
      // Two diagonals make a crisp diamond weave; the pattern tiles at 64px.
      g.strokeStyle = 'rgba(184,194,195,0.98)';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(k + 0.5, -0.5); g.lineTo(k + 64.5, 63.5); g.stroke();
      g.beginPath(); g.moveTo(k + 0.5, 63.5); g.lineTo(k + 64.5, -0.5); g.stroke();
      g.strokeStyle = 'rgba(232,238,238,0.82)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(k + 1.5, -0.5); g.lineTo(k + 65.5, 63.5); g.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    airportLinkTex = tex;
    return tex;
  }
  function airportWeatheredSteelTexture() {
    if (airportSteelTex) return airportSteelTex;
    const c = document.createElement('canvas');
    c.width = 32; c.height = 32;
    const g = c.getContext('2d');
    g.fillStyle = '#8f9999'; g.fillRect(0, 0, 32, 32);
    const r = pixelRand(7183);
    for (let i = 0; i < 190; i++) {
      const v = 108 + Math.floor(r() * 68);
      g.fillStyle = r() < 0.16
        ? 'rgb(' + (v + 20) + ',' + (v - 4) + ',' + (v - 22) + ')'
        : 'rgb(' + v + ',' + (v + 5) + ',' + (v + 7) + ')';
      g.fillRect(Math.floor(r() * 32), Math.floor(r() * 32), 1 + Math.floor(r() * 2), 1);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    airportSteelTex = tex;
    return tex;
  }
  function buildAirportChainLinkFence(g, site, options) {
    const opts = options || {};
    const fenceH = opts.height || 2.45;
    const topRailY = opts.topRailY || 2.42;
    const coilY = opts.coilY || 2.95;
    const postHeight = opts.postHeight || 2.75;
    const colliderHeight = opts.colliderHeight || 3.45;
    const obstacleType = opts.obstacleType || 'airport_fence';
    const razorWire = opts.razorWire !== false;
    const q = site.q, baseY = site.g.position.y;
    const hw = q.w * 0.5 - 2, hd = q.h * 0.5 - 2;
    const yaw = site.g.rotation.y || 0, cy = Math.cos(yaw), sy = Math.sin(yaw);
    function worldXZ(lx, lz) {
      return { x: q.x + lx * cy + lz * sy, z: q.z - lx * sy + lz * cy };
    }
    // Drop any legacy airport perimeter-fence circle colliders first.
    if (CC.World && CC.World.obstacles) {
      CC.World.obstacles = CC.World.obstacles.filter(function (o) {
        if (!o || !/fence/i.test(o.type || '')) return true;
        return !(Math.abs(o.x - q.x) <= q.w * 0.5 + 2 && Math.abs(o.z - q.z) <= q.h * 0.5 + 2);
      });
    }
    const colliders = opts.colliderKey ? (CC.World[opts.colliderKey] = []) : (CC.World.airportFenceColliders = []);
    const linkMat = new THREE.MeshLambertMaterial({
      map: airportChainLinkTexture(), transparent: true, alphaTest: 0.45,
      side: THREE.DoubleSide, depthWrite: false, color: 0xffffff
    });
    linkMat.name = 'airportChainLink';
    const steelMat = new THREE.MeshLambertMaterial({
      color: 0x9aa3a4, map: airportWeatheredSteelTexture(), flatShading: true
    });
    steelMat.name = 'airportGalvanizedSteel';
    const coilMat = new THREE.MeshLambertMaterial({ color: 0xb8c2c4, flatShading: true });
    coilMat.name = 'airportRazorWire';

    const groundLocal = typeof opts.localGroundY === 'number'
      ? function () { return opts.localGroundY; }
      : function (lx, lz) {
        const wp = worldXZ(lx, lz), wx = wp.x, wz = wp.z;
        const y = CC.getSurfaceHeight
          ? CC.getSurfaceHeight(wx, wz, { surface: 'paved' })
          : CC.heightAt(wx, wz);
        return (isFinite(y) ? y : baseY) - baseY;
      };
    function roadBlocked(lx, lz) {
      if (!CC.roadClearance) return false;
      const wp = worldXZ(lx, lz);
      return CC.roadClearance(wp.x, wp.z, 0.5) < 0.5;
    }
    const runs = [];
    function addRun(ax, az, bx, bz) {
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.5) return;
      runs.push({ ax: ax, az: az, bx: bx, bz: bz, len: len });
    }
    function splitSide(ax, az, bx, bz, gateT, gateHalf, extraCuts) {
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const ux = (bx - ax) / len, uz = (bz - az) / len;
      const cuts = [];
      if (gateHalf > 0 && gateT != null) cuts.push([gateT * len - gateHalf, gateT * len + gateHalf]);
      if (extraCuts && extraCuts.length) {
        for (let xc = 0; xc < extraCuts.length; xc++) cuts.push(extraCuts[xc]);
      }
      let roadStart = -1;
      const n = Math.max(1, Math.ceil(len / 1.0));
      for (let i = 0; i <= n; i++) {
        const s = len * i / n;
        const blocked = roadBlocked(ax + ux * s, az + uz * s);
        if (blocked && roadStart < 0) roadStart = s;
        else if (!blocked && roadStart >= 0) {
          cuts.push([Math.max(0, roadStart - 0.5), Math.min(len, s - 0.5)]);
          roadStart = -1;
        }
      }
      if (roadStart >= 0) cuts.push([Math.max(0, roadStart - 0.5), len]);
      cuts.sort(function (a, b) { return a[0] - b[0]; });
      const merged = [];
      for (let i = 0; i < cuts.length; i++) {
        const c = cuts[i];
        if (c[1] - c[0] < 0.5) continue;
        if (merged.length && c[0] <= merged[merged.length - 1][1] + 0.2) {
          merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], c[1]);
        } else merged.push(c);
      }
      let cursor = 0;
      for (let i = 0; i < merged.length; i++) {
        const m = merged[i];
        if (m[0] > cursor + 0.5) addRun(ax + ux * cursor, az + uz * cursor, ax + ux * m[0], az + uz * m[0]);
        cursor = Math.max(cursor, m[1]);
      }
      if (len > cursor + 0.5) addRun(ax + ux * cursor, az + uz * cursor, bx, bz);
    }
    // Main south gate (local +Z, world z = q.z + hd) keeps the existing 14 m
    // opening; callers can instead supply custom front gate spans (`gates`).
    if (opts.gates && opts.gates.length) {
      const frontCuts = opts.gates.map(function (g) {
        return [g.x + hw - g.half, g.x + hw + g.half];
      });
      splitSide(-hw, hd, hw, hd, null, 0, frontCuts);
    } else {
      splitSide(-hw, hd, hw, hd,
        opts.gateT == null ? 0.5 : opts.gateT,
        opts.gateHalf == null ? 7 : opts.gateHalf);
    }
    splitSide(hw, hd, hw, -hd, null, 0);
    splitSide(hw, -hd, -hw, -hd, null, 0);
    splitSide(-hw, -hd, -hw, hd, null, 0);
    if (opts.extraRuns && opts.extraRuns.length) {
      opts.extraRuns.forEach(function (r) { addRun(r.ax, r.az, r.bx, r.bz); });
    }

    const panelPos = [], panelUv = [], panelIdx = [];
    const postMatrices = [], railMatrices = [], armMatrices = [], coilMatrices = [];
    const postGeo = new THREE.CylinderGeometry(0.075, 0.095, postHeight, 5);
    postGeo.translate(0, postHeight * 0.5, 0);
    const railGeo = new THREE.CylinderGeometry(0.055, 0.055, 1, 5);
    const armGeo = new THREE.CylinderGeometry(0.035, 0.035, 1, 4);
    const coilGeo = new THREE.TorusGeometry(0.34, 0.045, 4, 8);
    const dummy = new THREE.Object3D();
    const _vA = new THREE.Vector3(), _vB = new THREE.Vector3(), _dir = new THREE.Vector3();
    const _mid = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0), zAxis = new THREE.Vector3(0, 0, 1);
    function addBeamMatrix(list, ax, ay, az, bx, by, bz) {
      _vA.set(ax, ay, az); _vB.set(bx, by, bz); _dir.copy(_vB).sub(_vA);
      const l = _dir.length();
      if (l < 1e-4) return;
      _mid.copy(_vA).addScaledVector(_dir, 0.5);
      _q.setFromUnitVectors(up, _dir.normalize());
      dummy.position.copy(_mid); dummy.quaternion.copy(_q); dummy.scale.set(1, l, 1);
      dummy.updateMatrix();
      list.push(dummy.matrix.clone());
    }

    runs.forEach(function (run) {
      const ax = run.ax, az = run.az, bx = run.bx, bz = run.bz, len = run.len;
      const ux = (bx - ax) / len, uz = (bz - az) / len;
      const nx = -uz, nz = ux;
      // Alpha-cutout diamond chain-link panels (single merged mesh).
      const segCount = Math.max(1, Math.ceil(len / 2.4));
      for (let si = 0; si < segCount; si++) {
        const t0 = si / segCount, t1 = (si + 1) / segCount;
        const p0x = ax + ux * len * t0, p0z = az + uz * len * t0;
        const p1x = ax + ux * len * t1, p1z = az + uz * len * t1;
        const g0 = groundLocal(p0x, p0z), g1 = groundLocal(p1x, p1z);
        const h = fenceH, bottom = 0.04;
        const base = panelPos.length / 3;
        panelPos.push(p0x, g0 + bottom, p0z, p1x, g1 + bottom, p1z,
          p1x, g1 + bottom + h, p1z, p0x, g0 + bottom + h, p0z);
        const segLen = len / segCount;
        const u1 = segLen / 1.15, v1 = h / 1.15;
        panelUv.push(0, 0, u1, 0, u1, v1, 0, v1);
        panelIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
      // Galvanized posts with angled Y-arms for the razor coil.
      const postN = Math.max(1, Math.round(len / 3.8));
      for (let pi = 0; pi <= postN; pi++) {
        const t = pi / postN;
        const px = ax + ux * len * t, pz = az + uz * len * t;
        const gy = groundLocal(px, pz);
        dummy.position.set(px, gy, pz);
        dummy.quaternion.identity(); dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        postMatrices.push(dummy.matrix.clone());
        if (razorWire) {
          const topY = gy + topRailY;
          addBeamMatrix(armMatrices, px, topY, pz, px + nx * 0.55, topY + 0.62, pz + nz * 0.55);
          addBeamMatrix(armMatrices, px, topY, pz, px - nx * 0.55, topY + 0.62, pz - nz * 0.55);
        }
      }
      // Top rail.
      const gA = groundLocal(ax, az), gB = groundLocal(bx, bz);
      addBeamMatrix(railMatrices, ax, gA + topRailY, az, bx, gB + topRailY, bz);
      // Low-poly coiled razor-wire rings along the top of the fence.
      if (razorWire) {
        const ringN = Math.max(1, Math.round(len / 0.8));
        for (let ri = 0; ri <= ringN; ri++) {
          const t = ri / ringN;
          const px = ax + ux * len * t, pz = az + uz * len * t;
          const gy = groundLocal(px, pz);
          const tilt = (ri % 2 ? 1 : -1) * 0.42;
          _q.setFromUnitVectors(zAxis, _dir.set(ux, 0, uz));
          _q2.setFromAxisAngle(new THREE.Vector3(1, 0, 0), tilt);
          dummy.position.set(px, gy + coilY, pz);
          dummy.quaternion.copy(_q).multiply(_q2);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          coilMatrices.push(dummy.matrix.clone());
        }
      }
      // World-space Box3 collider for this run + gameplay circle obstacles.
      const wpA = worldXZ(ax, az), wpB = worldXZ(bx, bz);
      const wxA = wpA.x, wzA = wpA.z, wxB = wpB.x, wzB = wpB.z;
      const gyA = baseY + gA, gyB = baseY + gB;
      colliders.push(new THREE.Box3(
        new THREE.Vector3(Math.min(wxA, wxB) - 0.32, Math.min(gyA, gyB) - 0.25, Math.min(wzA, wzB) - 0.32),
        new THREE.Vector3(Math.max(wxA, wxB) + 0.32, Math.max(gyA, gyB) + colliderHeight, Math.max(wzA, wzB) + 0.32)
      ));
      const steps = Math.max(1, Math.round(len / 2.2));
      for (let oi = 0; oi <= steps; oi++) {
        const t = oi / steps;
        const lx = ax + (bx - ax) * t, lz = az + (bz - az) * t;
        const wp = worldXZ(lx, lz), gy = baseY + groundLocal(lx, lz);
        CC.World.obstacles.push({
          x: wp.x, z: wp.z, r: 0.55, type: obstacleType, y: gy,
          solidHeight: colliderHeight
        });
      }
    });

    const panelGeo = new THREE.BufferGeometry();
    panelGeo.setAttribute('position', new THREE.Float32BufferAttribute(panelPos, 3));
    panelGeo.setAttribute('uv', new THREE.Float32BufferAttribute(panelUv, 2));
    panelGeo.setIndex(panelIdx);
    panelGeo.computeVertexNormals();
    const panels = new THREE.Mesh(panelGeo, linkMat);
    panels.name = 'AirportChainLinkPanels';
    panels.renderOrder = 2;
    g.add(panels);

    function addInstanced(geo, mat, matrices, name) {
      if (!matrices.length) return null;
      const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
      for (let i = 0; i < matrices.length; i++) mesh.setMatrixAt(i, matrices[i]);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.name = name;
      g.add(mesh);
      return mesh;
    }
    addInstanced(postGeo, steelMat, postMatrices, 'AirportFencePosts');
    addInstanced(railGeo, steelMat, railMatrices, 'AirportFenceTopRails');
    addInstanced(armGeo, steelMat, armMatrices, 'AirportFenceYArms');
    addInstanced(coilGeo, coilMat, coilMatrices, 'AirportFenceRazorCoils');

    if (!opts.skipStats) {
      Details.airportFenceRuns = runs.length;
      Details.airportFencePosts = postMatrices.length;
      Details.airportFenceCoils = coilMatrices.length;
      Details.airportFenceColliders = colliders.length;
      Details.airportFenceMaterial = linkMat;
      Details.airportFenceGate = { x: q.x, z: q.z + hd, halfWidth: 7 };
    }
    return colliders;
  }

  function serviceFence(g, w, d, gateHalf, gateCenter, noFront) {
    const fence = getMat('serviceFence', 0xc8ccc3);
    const hw = w * 0.5, hd = d * 0.5, gate = gateHalf || 4;
    const gc = gateCenter == null ? 0 : gateCenter;
    function run(ax, az, bx, bz) {
      if (CC.FenceSystem && CC.FenceSystem.buildWoodRun) {
        CC.FenceSystem.buildWoodRun(g, ax, az, bx, bz, 0, fence, 1.65, 2.8, null);
        return;
      }
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const yaw = Math.atan2(-(bz - az), bx - ax);
      const n = Math.max(2, Math.ceil(len / 3));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        g.add(box(0.14, 1.65, 0.14, fence, U.lerp(ax, bx, t), 0.83, U.lerp(az, bz, t)));
      }
      [0.55, 1.3].forEach(function (ry) {
        const rail = box(len, 0.1, 0.1, fence, (ax + bx) * 0.5, ry, (az + bz) * 0.5);
        rail.rotation.y = yaw;
        g.add(rail);
      });
    }
    run(-hw, -hd, hw, -hd);
    run(-hw, -hd, -hw, hd);
    run(hw, -hd, hw, hd);
    if (!noFront) {
      run(-hw, hd, gc - gate, hd);
      run(gc + gate, hd, hw, hd);
    }
  }
  function servicePylon(g, text, x, z, bg, fg, height) {
    const post = getMat('servicePylonPost', 0x5b6064);
    beamBetween(g, x, 0, z, x, height, z, 0.24, post);
    // Offset the two outward faces slightly so the blank back of one never
    // z-fights with the printed front of the other.
    addShopSign(g, text, 13, 3, bg, fg, x, height - 0.6, z + 0.03, 0);
    addShopSign(g, text, 13, 3, bg, fg, x, height - 0.6, z - 0.03, Math.PI);
  }
  function serviceObstacle(site, ox, oz, r) {
    CC.World.obstacles.push({ x: site.q.x + ox, z: site.q.z + oz, r: r, type: 'landmark' });
  }
  function serviceDone(site) {
    sceneAdd(site.g);
    Details.communitySites++;
    Details.communitySiteNames.push(site.name);
  }
  // Kept as a tiny wrapper so each builder reads the same as the older ones.
  let serviceScene = null;
  function sceneAdd(group) { if (serviceScene) serviceScene.add(group); }

  // A compact storefront shell shared by the seven small town businesses.
  function storeShell(site, opts) {
    const g = site.g, q = site.q;
    const w = opts.w != null ? Math.min(opts.w, q.w - 4) : Math.min(opts.w || 24, q.w - 13);
    const l = 10, wallH = 5.2;
    const bz = -Math.max(4, q.h * 0.16);
    const P = CC.PSXBuildings || null;
    const wall = P ? P.wallMaterial(opts.style || 'stucco', opts.wall) : facadeMat(opts.wall, 'stucco');
    const roof = P ? P.roofMaterial(opts.roofStyle || 'shingle', opts.roof) : getMat('svcRoof' + site.name, opts.roof);
    const shell = box(w, wallH, l, wall, 0, wallH * 0.5, bz);
    shell.name = site.name + 'BuildingShell';
    g.add(shell);
    const roofSlab = box(w + 1.2, 0.5, l + 1.2, roof, 0, wallH + 0.25, bz);
    roofSlab.name = site.name + 'RoofSlab';
    g.add(roofSlab);
    const front = bz + l * 0.5 + 0.06;
    if (P) {
      P.decorateStorefront(g, {
        name: opts.sign || opts.name, sub: opts.sub, w: w, l: l, h: wallH, bz: bz, front: front,
        kind: opts.kind || 'shop', trim: 0xe8dec9, roofY: wallH + 0.5,
        awning1: opts.awning1, awning2: opts.awning2, awningY: opts.awningY,
        signBg: cssHex(opts.bg), signFg: cssHex(opts.fg),
        signW: Math.min(w - 2.2, 15.5),
        signY: opts.signY == null ? wallH + 1.55 : opts.signY,
        signH: opts.signH, parapet: opts.parapet, roofClutter: opts.roofClutter,
        doorColor: opts.doorColor == null ? 0x3f4a50 : opts.doorColor,
        neon: opts.neon !== false,
        noSign: opts.noSign === true
      });
      // Matching rear sign face, still blank-backed via the shared shader.
      if (opts.backSign !== false && opts.noSign !== true) {
        P.addSign(g, opts.sign || opts.name,
          Math.min(w - 2.2, 15.5), opts.signH == null ? 1.35 : opts.signH,
          0, opts.signY == null ? wallH + 1.55 : opts.signY,
          bz - l * 0.5 - 0.1, Math.PI, {
            sub: opts.sub, bg: cssHex(opts.bg), fg: cssHex(opts.fg), neon: opts.neon !== false
          });
      }
    } else {
      // Trim and corner pilasters keep the small boxes from looking like sheds.
      [-w * 0.5 + 0.5, w * 0.5 - 0.5].forEach(function (x) {
        g.add(box(0.9, wallH + 0.5, 0.9, roof, x, (wallH + 0.5) * 0.5, bz + l * 0.5 - 0.4));
      });
      const glass = getMat('svcGlass' + site.name, 0x9fc4d4, { emissive: 0x183440 });
      const door = getMat('svcDoor' + site.name, 0x3f4a50);
      for (let i = -2; i <= 2; i++) {
        const wx = i * (w / 5.4);
        if (i === 0) {
          g.add(box(2.1, 3.1, 0.14, door, wx, 1.55, front));
          g.add(box(0.14, 0.14, 0.14, getMat('svcKnob', 0xe0c976), wx + 0.7, 1.55, front + 0.12));
        } else {
          g.add(box(w / 6, 2.4, 0.14, glass, wx, 2.7, front));
        }
      }
      g.add(box(w + 0.8, 0.22, 1.9, roof, 0, 4.0, front + 0.85));
      addShopSign(g, opts.sign || opts.name, Math.min(w - 1, 22), 3.1, opts.bg, opts.fg,
        0, wallH + 2.1, front + 0.1, 0);
      addShopSign(g, opts.sign || opts.name, Math.min(w - 1, 22), 3.1, opts.bg, opts.fg,
        0, wallH + 2.1, bz - l * 0.5 - 0.1, Math.PI);
    }

    // BAY LIQUOR shares the Lucky Stop plaza. Keep its forecourt east of the
    // fuel-station apron and north of the connector driveway so its bay lines
    // and parked cars never overlap the shared lot or block the entrance.
    const liquorLot = site.name === 'liquor';
    const lotW = liquorLot ? 17 : (q.w - 5);
    const lotCenterX = liquorLot ? 5.5 : 0;
    const lotBack = liquorLot ? front + 1.06 : front + 1.9;
    const lotFront = liquorLot ? 12.8 : q.h * 0.5 - 1.6;
    const lotDepth = Math.max(7, lotFront - lotBack);
    const lotCenter = (lotFront + lotBack) * 0.5;
    if (opts.asphaltLot) {
      // Worn road asphalt for BAY LIQUOR's forecourt, world-tiled to match
      // the Lucky Stop and COASTAL FUEL lots.
      const padGeo = new THREE.PlaneGeometry(lotW, lotDepth);
      const ppos = padGeo.attributes.position, puv = padGeo.attributes.uv;
      for (let vi = 0; vi < ppos.count; vi++) {
        const lx = ppos.getX(vi), lz = -ppos.getY(vi);
        puv.setXY(vi, (q.x + lotCenterX + lx) / 8, (q.z + lotCenter + lz) / 8);
      }
      puv.needsUpdate = true;
      const pad = new THREE.Mesh(padGeo, asphaltLotMaterial());
      pad.name = site.name + 'AsphaltLot';
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(lotCenterX, 0.082, lotCenter);
      pad.receiveShadow = true;
      pad.userData.paved = true;
      g.add(pad);
    } else {
      servicePad(g, lotW, lotDepth, 0x5c5f62, 0.07).position.z = lotCenter;
      g.children[g.children.length - 1].position.x = lotCenterX;
    }
    const lineMat = getMat('svcLotLine', 0xe8e8df);
    if (liquorLot) {
      for (let i = 0; i <= 5; i++) {
        const line = new THREE.Mesh(new THREE.PlaneGeometry(0.12, lotDepth - 0.5), lineMat);
        line.rotation.x = -Math.PI / 2;
        line.position.set(-1 + i * 3.0, 0.09, lotCenter);
        g.add(line);
      }
    } else {
      const stalls = Math.max(3, Math.floor((q.w - 9) / 3.4));
      for (let i = 0; i <= stalls; i++) {
        const line = new THREE.Mesh(new THREE.PlaneGeometry(0.12, lotDepth - 1.6), lineMat);
        line.rotation.x = -Math.PI / 2;
        line.position.set((i - stalls * 0.5) * 3.4, 0.09, lotCenter);
        g.add(line);
      }
    }
    // BAY LIQUOR keeps an open forecourt so nothing can jut into the street.
    if (opts.fence !== false) serviceFence(g, q.w - 3, q.h - 3, 4, 0, opts.noFrontFence === true);
    // Tight box footprint for the storefront shell (no oversized invisible
    // circular barrier sticking out over the parking spaces).
    if (CC.World && CC.World.obstacles) {
      CC.World.obstacles.push({
        x: q.x, z: q.z + bz, hx: w * 0.5, hz: l * 0.5, box: true,
        r: Math.hypot(w * 0.5, l * 0.5), type: 'landmark'
      });
    } else {
      serviceObstacle(site, 0, bz, Math.max(w, l) * 0.5);
    }
    return {
      front: front, lotCenter: lotCenter, bz: bz, w: w, wallH: wallH,
      shell: shell, roofSlab: roofSlab
    };
  }

  const communityShops = [
    { zone: 'nightclub', name: 'THE CORAL CLUB', sign: 'CORAL CLUB', wall: 0x5c3365, roof: 0x271b34,
      bg: 0x321342, fg: 0xff77c4, style: 'stucco', awning1: '#4b2458', awning2: '#efc6df',
      fence: false, noSign: true },
    { zone: 'pawn', name: 'HARBOR PAWN', sign: 'PAWN & LOAN', wall: 0x8f8869, roof: 0x5b5036,
      bg: 0x4d432a, fg: 0xf2cf68, style: 'brick', awning1: '#6f6040', awning2: '#e6dcc2',
      signY: 6.35, signH: 1.1, noSign: true, noFrontFence: true },
    { zone: 'liquor', name: 'BAY LIQUOR', sign: 'LIQUOR STORE', wall: 0x6d8a6e, roof: 0x34503b,
      bg: 0x21442e, fg: 0xeaf3d9, fence: false, style: 'stucco', w: 20, noSign: true,
      awning1: '#2f5b3c', awning2: '#e7ecd7', awningY: 4.15, asphaltLot: true },
    { zone: 'postOffice', name: 'COASTAL POST OFFICE', sign: 'POST OFFICE', wall: 0xb27662, roof: 0x6d4640,
      bg: 0x234f73, fg: 0xffffff, w: 28, style: 'brick', noSign: true,
      awning1: '#28557a', awning2: '#f2eee2', sub: 'MAIL & SHIPPING' },
    { zone: 'massage', name: 'SERENITY MASSAGE', sign: 'MASSAGE', wall: 0x9c86a8, roof: 0x5d4a68,
      bg: 0x5b466c, fg: 0xffe1ad, style: 'stucco', awning1: '#6a5078', awning2: '#efe0d4',
      fence: false, noSign: true },
    { zone: 'gunStore', name: 'SHORE GUNS & AMMO', sign: 'GUNS & AMMO', wall: 0x747c78, roof: 0x3d4644,
      bg: 0x2f3a38, fg: 0xe7d8a8, style: 'cinder', awning1: '#3a4140', awning2: '#d9d2b8',
      signBg: '#2f3a38', sub: 'FIREARMS & TACKLE', fence: false, noSign: true },
    { zone: 'chinese', name: 'GOLDEN DRAGON', sign: 'GOLDEN DRAGON', wall: 0xa94b3f, roof: 0x7b241f,
      bg: 0x8f1f1a, fg: 0xffd469, w: 28, style: 'stucco',
      fence: false, noSign: true, awning1: '#8f1f1a', awning2: '#ffd469', awningY: 4.2,
      signY: 7.35, signH: 1.0, parapet: false, roofClutter: false }
  ];

  // Static customer cars for the small storefront parking lots. Uses fixed
  // palettes instead of the shared world RNG so existing town layout stays put.
  const shopLotCarKinds = ['car', 'coupe', 'compact', 'truck', 'muscleCar', 'car'];
  const shopLotCarColors = [0xd9d6c9, 0x7d9ab5, 0xc67d6a, 0x9fb08b, 0xd6b45f,
    0xe8e5dc, 0x25282d, 0x8d2f2f, 0x566f86, 0xb9a16d];
  function parkShopLotCars(site, s, zone, colsAndRows) {
    if (!CC.VehicleFactory) return 0;
    const cols = zone === 'liquor'
      ? [0.5, 3.5, 6.5, 9.5, 12.5]
      : [-6.8, -3.4, 0, 3.4, 6.8];
    const rowStep = zone === 'liquor' ? 3.3 : 3.4;
    const seed = zone.length + zone.charCodeAt(0);
    let added = 0;
    colsAndRows.forEach(function (cr, i) {
      const col = cr[0], row = cr[1];
      const kind = shopLotCarKinds[(seed + i * 2) % shopLotCarKinds.length];
      const color = shopLotCarColors[(seed * 3 + i * 5) % shopLotCarColors.length];
      const car = CC.VehicleFactory.build(kind, color);
      car.group.position.set(cols[col], 0.1, s.lotCenter + row * rowStep);
      car.group.rotation.y = (row > 0 ? Math.PI : 0) + ((i % 2) ? -0.035 : 0.025);
      site.g.add(registerStaticCar(car.group));
      Details.parkedVehicles++;
      added++;
    });
    return added;
  }

  function buildCommunityShops() {
    Details.nightlifeSpots.length = 0;
    Details.clubParkingSpots.length = 0;
    Details.clubEntranceSpots.length = 0;
    Details.massageParkingSpots.length = 0;
    Details.liquorParkingSpots.length = 0;
    Details.pawnShopSigns = [];
    const lotCarsByZone = {
      pawn: [[0, -1], [2, -1], [4, -1], [1, 1], [3, 1]],
      liquor: [[1, -1], [3, -1], [0, 1], [2, 1], [4, 1]],
      postOffice: [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1]],
      massage: [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1]],
      gunStore: [[0, -1], [2, -1], [4, -1], [1, 1], [3, 1]],
      chinese: [[0, -1], [2, -1], [4, -1], [0, 1], [2, 1], [4, 1]]
    };
    communityShops.forEach(function (def) {
      const site = serviceSite(def.zone);
      if (!site) return;
      const s = storeShell(site, def);
      if (lotCarsByZone[def.zone]) parkShopLotCars(site, s, def.zone, lotCarsByZone[def.zone]);
      if (def.zone === 'postOffice' && s.shell && CC.mountSignToFacade) {
        const postSign = CC.mountSignToFacade(s.shell, {
          wallNormal: [0, 0, 1],
          heightOffset: 2.02,
          horizontalOffset: 0,
          zOffset: 0.02,
          scale: 0.88
        });
        if (postSign) Details.postOfficeSign = postSign;
      }
      const fg = getMat('svcAccent' + def.zone, def.fg);
      if (def.zone === 'nightclub') {
        // Rooftop multi-tier neon sign replacing the old fascia sign.
        if (CC.createCoralClubRooftopSign) {
          const roofSign = CC.createCoralClubRooftopSign(new THREE.TextureLoader(), {});
          roofSign.name = 'CoralClubRooftopSign';
          roofSign.position.set(0, s.wallH + 0.5, s.bz + 3.55);
          site.g.add(roofSign);
          Details.coralClubRooftopSign = roofSign;
        }
        // Neon framing and flashing front lights.
        const neonMats = [];
        [-s.w * 0.48, s.w * 0.48].forEach(function (x) {
          const m = getMat('clubNeonSide' + (x < 0 ? 'L' : 'R'), 0xff6fbd, { emissive: 0xc42d84 });
          neonMats.push(m);
          site.g.add(box(0.16, 4.4, 0.16, m, x, 2.6, s.front + 0.2));
        });
        // Front neon strips above door
        [0xff44aa, 0x44ddff, 0xffd166, 0x7cff6b].forEach(function (c, i) {
          const m = mat(c, { emissive: c });
          neonMats.push(m);
          site.g.add(box(2.2, 0.12, 0.12, m, -3.3 + i * 2.2, 4.7, s.front + 0.22));
        });
        // Ground/front flashing beacons
        [-4, -2, 0, 2, 4].forEach(function (x, i) {
          const c = [0xff3f8e, 0x47e0ff, 0xffe066, 0x7dff70, 0xff7a3c][i];
          const m = mat(c, { emissive: c });
          neonMats.push(m);
          const b = box(0.35, 0.35, 0.35, m, x, 0.35, s.front + 1.8);
          site.g.add(b);
        });
        Details.clubNeon = Details.clubNeon || [];
        neonMats.forEach(function (m, i) { Details.clubNeon.push({ mat: m, phase: i * 0.7 }); });
        Details.nightlifeSpots.push({
          name: 'THE CORAL CLUB', x: site.q.x, z: site.q.z + site.q.h * 0.5 + 6, spread: 12
        });
        // Parking lot NPCs and entrance NPC spots for Coral Club.
        const lotZ1 = s.lotCenter;
        const lotAnchors = [
          [-5.2, -0.75], [-1.7, 0.55], [1.9, -0.45],
          [5.3, 0.65], [-3.5, -0.15], [3.7, 0.1]
        ];
        lotAnchors.forEach(function (a) {
          Details.clubParkingSpots.push({
            x: site.q.x + a[0], z: site.q.z + lotZ1 + a[1], spread: 5.5
          });
        });
        for (let i = 0; i < 3; i++) {
          Details.clubEntranceSpots.push({ x: site.q.x + (i - 1) * 1.8, z: site.q.z + s.front + 1.2 });
        }
        // 10 parked cars in the Coral Club lot.
        if (CC.VehicleFactory) {
          const carColors = [0xd9d6c9, 0x7d9ab5, 0xc67d6a, 0x9fb08b, 0xd6b45f, 0xe8e5dc, 0x25282d, 0x8d2f2f];
          const kinds = ['car', 'coupe', 'muscleCar', 'compact', 'truck'];
          for (let i = 0; i < 10; i++) {
            const row = i < 5 ? -1 : 1;
            const col = i % 5;
            const cx = (col - 2) * 3.4;
            const cz = s.lotCenter + row * 3.4;
            const car = CC.VehicleFactory.build(kinds[i % kinds.length], carColors[i % carColors.length]);
            car.group.position.set(cx, 0.1, cz);
            car.group.rotation.y = row > 0 ? Math.PI : 0;
            site.g.add(registerStaticCar(car.group));
            Details.parkedVehicles++;
          }
        }
        // Two tall lot lamps + pole cameras: one at each side of the Coral
        // Club car park, arms reaching across the parking rows.
        const clubLot = serviceScene || site.g.parent;
        if (clubLot) {
          addParkingLotLamp(clubLot, site.q.x - 17.6, site.q.z + s.lotCenter, Math.PI / 2, {
            name: 'Coral Club',
            height: 9.4, armLength: 2.9, lightDistance: 46,
            cameras: [
              { x: site.q.x, z: site.q.z + s.front - 0.4, yOffset: 2.2 },
              { x: site.q.x + 6.5, z: site.q.z + s.lotCenter + 4.0, yOffset: 1.2 }
            ]
          });
          addParkingLotLamp(clubLot, site.q.x + 17.6, site.q.z + s.lotCenter, -Math.PI / 2, {
            name: 'Coral Club',
            height: 9.4, armLength: 2.9, lightDistance: 46,
            cameras: [
              { x: site.q.x + 2.0, z: site.q.z + s.lotCenter - 4.0, yOffset: 1.2 },
              { x: site.q.x - 7.0, z: site.q.z + s.lotCenter + 2.0, yOffset: 1.2 }
            ]
          });
        }
      } else if (def.zone === 'pawn') {
        [-5.5, 5.5].forEach(function (x) {
          const ball = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 8),
            getMat('pawnBall', 0xe4b84b));
          ball.position.set(x, 7.8, s.front);
          site.g.add(ball);
        });
        // Replace the old front and rear PAWN & LOAN fascia signs with the
        // new PSX rooftop neon sign module, one facing each street frontage.
        if (CC.createPawnShopRooftopSign && s.roofSlab) {
          site.g.updateMatrixWorld(true);
          const pawnNight = !!(CC.Weather && U.clamp(CC.Weather.night || 0, 0, 1) > 0.5);
          [-1, 1].forEach(function (side) {
            const pawnSign = CC.createPawnShopRooftopSign({ isNight: pawnNight });
            pawnSign.name = side > 0 ? 'PawnShopRooftopSignFront' : 'PawnShopRooftopSignRear';
            sceneAdd(pawnSign);
            pawnSign.mountSignOnRoof(s.roofSlab, {
              x: 0, z: side * 4.3, rotY: side > 0 ? 0 : Math.PI
            });
            Details.pawnShopSigns.push(pawnSign);
          });
        }
      } else if (def.zone === 'liquor') {
        // Parking-aisle anchors (between the two rows of parked cars) for the
        // women placed around Bay Liquor's forecourt.
        [[1.5, -0.15], [4.3, 0.2], [7.2, -0.1], [10.0, 0.15]].forEach(function (a) {
          Details.liquorParkingSpots.push({
            x: site.q.x + a[0], z: site.q.z + s.lotCenter + a[1], spread: 4.6
          });
        });
        if (serviceScene) {
          addParkingLotLamp(serviceScene, site.q.x - 2.2, site.q.z + s.lotCenter, Math.PI / 2, {
            name: 'Bay Liquor',
            height: 8.8, armLength: 2.6, lightDistance: 40,
            poolWidth: 9.5, poolLength: 15,
            cameras: [
              { x: site.q.x + 0.2, z: site.q.z + s.front + 0.4, yOffset: 2.2 },
              { x: site.q.x + 10.5, z: site.q.z + s.lotCenter + 1.8, yOffset: 1.1 }
            ]
          });
        }
        [-5, -2.5, 2.5, 5].forEach(function (x, i) {
          const bottle = getMat('liquorBottle' + i, [0x3f7d4d, 0x8e4b2e, 0x365d78, 0x8c7535][i]);
          site.g.add(cylinder(0.22, 0.28, 1.1, 8, bottle, x, 3.1, s.front + 0.25));
          site.g.add(cylinder(0.09, 0.09, 0.5, 8, bottle, x, 3.85, s.front + 0.25));
        });
        // Free-standing ABC LIQUOR STORE pole sign east of the store facing
        // Palm Boulevard, a few metres back from the road edge.
        if (CC.createABCLiquorSign) {
          const signX = site.q.x + 15.5;
          const signZ = site.q.z;
          const signY = CC.heightAt ? CC.heightAt(signX, signZ) : 0;
          const abcSign = CC.createABCLiquorSign({
            x: signX, y: signY, z: signZ, rotationY: Math.PI / 2, collider: true
          });
          sceneAdd(abcSign);
          Details.abcLiquorSign = abcSign;
        }
      } else if (def.zone === 'postOffice') {
        const poleX = -s.w * 0.5 - 2.2, poleZ = s.bz + 2;
        beamBetween(site.g, poleX, 0, poleZ, poleX, 10, poleZ, 0.09, getMat('flagPole', 0xd6d8d2));
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.8),
          mat(0xce4238, { side: THREE.DoubleSide }));
        flag.position.set(poleX + 1.7, 8.9, poleZ);
        site.g.add(flag);
        [-4, 4].forEach(function (x) {
          site.g.add(box(1.3, 1.6, 1.0, getMat('mailbox', 0x2f5f8d), x, 0.8, s.front + 3));
        });
        site.g.add(box(4.4, 3.4, 0.2, getMat('loadingDoor', 0x8b8f8a), s.w * 0.5 - 4, 1.7, s.bz - 5.1));
      } else if (def.zone === 'massage') {
        [-5, 0, 5].forEach(function (x) {
          site.g.add(cylinder(0.42, 0.5, 0.9, 8,
            getMat('lotus', 0xe9c2a4), x, 0.45, s.front + 4.5));
        });
        // Continue adding the parking-spot anchors used by the lot NPCs.
        const massageLotAnchors = [
          [-5.0, -0.7], [-1.5, 0.5], [1.8, -0.4],
          [5.1, 0.6], [-3.4, 0.1], [3.6, -0.1]
        ];
        massageLotAnchors.forEach(function (a) {
          Details.massageParkingSpots.push({
            x: site.q.x + a[0], z: site.q.z + s.lotCenter + a[1], spread: 5.5
          });
        });
        if (serviceScene) {
          addParkingLotLamp(serviceScene, site.q.x - 14.6, site.q.z + s.lotCenter, Math.PI / 2, {
            name: 'Serenity Massage',
            height: 9.0, armLength: 2.8, lightDistance: 42,
            cameras: [
              { x: site.q.x, z: site.q.z + s.front - 0.2, yOffset: 2.1 },
              { x: site.q.x + 4.5, z: site.q.z + s.lotCenter + 3.6, yOffset: 1.1 }
            ]
          });
          addParkingLotLamp(serviceScene, site.q.x + 14.6, site.q.z + s.lotCenter, -Math.PI / 2, {
            name: 'Serenity Massage',
            height: 9.0, armLength: 2.8, lightDistance: 42,
            cameras: [
              { x: site.q.x + 1.5, z: site.q.z + s.lotCenter - 3.8, yOffset: 1.1 },
              { x: site.q.x - 6.0, z: site.q.z + s.lotCenter + 2.2, yOffset: 1.1 }
            ]
          });
        }
        // Existing rooftop neon sign on the parlor roof edge.
        const massageNight = !!(CC.Weather && U.clamp(CC.Weather.night || 0, 0, 1) > 0.45);
        if (CC.createHappyEndingsNeonSign) {
          const happySign = CC.createHappyEndingsNeonSign({ isNight: massageNight });
          happySign.name = 'HappyEndingsRooftopSign';
          if (s.roofSlab && CC.mountHappyEndingsSignOnRoof) {
            CC.mountHappyEndingsSignOnRoof(happySign, s.roofSlab, {
              edgeOffset: 1.2, facing: 'south', lateralOffset: 0
            });
          } else {
            happySign.position.set(site.q.x, site.g.position.y + 6.9, site.q.z + 0.5);
          }
          sceneAdd(happySign);
          Details.happyEndingsSign = happySign;
        }
        // New PSX backlit storefront sign, centred on the massage parlor
        // facade directly above the entrance door (wall front at s.bz + 5).
        if (CC.createHappyEndingsSign) {
          const wallFrontZ = s.bz + 5;
          const storefrontSign = CC.createHappyEndingsSign({
            width: 6.5,
            height: 1.15,
            depth: 0.35,
            position: { x: 0, y: s.wallH - 0.60, z: wallFrontZ },
            rotationY: 0,
            mountType: 'wall',
            isNight: massageNight,
            flicker: true,
            enableLight: true,
            collider: false
          });
          storefrontSign.name = 'HappyEndingsStorefrontSign';
          site.g.add(storefrontSign);
          Details.happyEndingsStorefrontSign = storefrontSign;
        }
      } else if (def.zone === 'gunStore') {
        for (let i = -2; i <= 2; i++) {
          if (!i) continue;
          site.g.add(box(0.1, 2.5, 0.12, getMat('securityBar', 0x343b3d),
            i * (s.w / 5.4), 2.7, s.front + 0.16));
        }
        // Replace the old fascia/roofline GUNS & AMMO sign with the new
        // weathered Second Amendment rooftop lightbox and add the matching
        // flashing-neon roadside sign beside the new Park Loop approach.
        const gunNight = !!(CC.Weather && U.clamp(CC.Weather.night || 0, 0, 1) > 0.5);
        if (CC.createSecondAmendmentSign) {
          const roofSign = CC.createSecondAmendmentSign({
            mountStyle: 'rooftop', singleSided: true, isNight: gunNight
          });
          roofSign.name = 'SecondAmendmentRooftopSign';
          if (s.roofSlab && CC.mountSignOnBuilding) {
            CC.mountSignOnBuilding(roofSign, s.roofSlab, {
              edge: 'front', inset: 0.4, offsetX: 0, elevationOffset: 0
            });
          } else {
            roofSign.position.set(site.q.x, site.g.position.y + 6.9, site.q.z + 4.5);
          }
          sceneAdd(roofSign);
          Details.secondAmendmentSign = roofSign;
        }
        const roadSignX = -66.5, roadSignZ = -134.86;
        const roadSignY = CC.heightAt ? CC.heightAt(roadSignX, roadSignZ) : site.g.position.y;
        let roadSignYaw = -Math.PI / 2;
        if (CC.nearestRoad) {
          const nr = CC.nearestRoad(roadSignX, roadSignZ, 'paved');
          if (nr) roadSignYaw = Math.atan2(nr.x - roadSignX, nr.z - roadSignZ);
        }
        if (CC.createSecondAmendmentSign) {
          const roadSign = CC.createSecondAmendmentSign({
            mountStyle: 'roadside', singleSided: false, isNight: gunNight,
            x: roadSignX, y: roadSignY, z: roadSignZ, rotationY: roadSignYaw
          });
          roadSign.name = 'SecondAmendmentRoadsideSign';
          sceneAdd(roadSign);
          Details.secondAmendmentRoadsideSign = roadSign;
          if (CC.World && CC.World.obstacles) {
            const cs = Math.cos(roadSignYaw), sn = Math.sin(roadSignYaw);
            [-1.75, 1.75].forEach(function (lx) {
              const wx = roadSignX + lx * cs;
              const wz = roadSignZ - lx * sn;
              CC.World.obstacles.push({
                x: wx, z: wz, r: 0.5, y: roadSignY, type: 'sign_post'
              });
            });
          }
        }
        if (serviceScene) buildGunStoreConnector(serviceScene);
      } else if (def.zone === 'chinese') {
        [0, 1].forEach(function (tier) {
          site.g.add(box(s.w + 4 - tier * 5, 0.42, 14 - tier * 3,
            getMat('pagodaRoof' + tier, 0x8f241e), 0, s.wallH + 1.4 + tier * 1.5, s.bz - tier));
        });
        [-s.w * 0.4, s.w * 0.4].forEach(function (x) {
          site.g.add(cylinder(0.06, 0.06, 2.2, 6, getMat('lanternCord', 0x3a2b22),
            x, 4.4, s.front + 1.2));
          site.g.add(new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 8),
            getMat('lantern', 0xe34a35, { emissive: 0x8c1d14 })).translateX(x).translateY(3.2).translateZ(s.front + 1.2));
        });
        if (CC.createGoldenDragonSign) {
          const roofW = s.w + 4 - 5;
          const roofD = 14 - 3;
          const roofTopLocal = s.wallH + 1.4 + 1.5 + 0.21;
          const roofBox = new THREE.Box3(
            new THREE.Vector3(site.q.x - roofW * 0.5, site.g.position.y,
              site.q.z + s.bz - 1 - roofD * 0.5),
            new THREE.Vector3(site.q.x + roofW * 0.5, site.g.position.y + roofTopLocal,
              site.q.z + s.bz - 1 + roofD * 0.5)
          );
          const dragonSign = CC.createGoldenDragonSign({
            isNight: !!(CC.Weather && U.clamp(CC.Weather.night || 0, 0, 1) > 0.5)
          });
          sceneAdd(dragonSign);
          // Sit on top of the pagoda roof, flush with its front edge.
          dragonSign.mountOnRoof(roofBox, { x: 0, z: roofD * 0.5 - 1.0 }, 0);
          Details.goldenDragonSign = dragonSign;
          Details.goldenDragonRoofBox = roofBox;
        }
      }
      serviceDone(site);
    });
  }

  function buildRealtyOffice(scene) {
    const site = serviceSite('realty');
    if (!site) return;
    const g = site.g, q = site.q;
    // The lot is north of Main Street, so turn the shared +Z frontage toward
    // the road (−Z in world space).
    g.rotation.y = Math.PI;
    servicePad(g, q.w - 3, q.h - 3, 0x747068, 0.06);

    const w = 21, l = 9, wallH = 4.8, bz = -5.5;
    const P = CC.PSXBuildings || null;
    const wall = P ? P.wallMaterial('stucco', 0xd9d1be) : facadeMat(0xd9d1be, 'stucco');
    const roof = P ? P.roofMaterial('concrete', 0x27313a) : getMat('realtyRoof', 0x27313a);
    const trim = P ? P.trimMaterial(0xf1ede2) : getMat('realtyTrim', 0xf1ede2);
    const glass = getMat('realtyGlass', 0x9fc4d4, { emissive: 0x183440 });
    g.add(box(w, wallH, l, wall, 0, wallH * 0.5, bz));
    g.add(box(w + 1.2, 0.45, l + 1.2, roof, 0, wallH + 0.25, bz));
    const front = bz + l * 0.5 + 0.07;
    if (P) {
      [-w * 0.5 + 0.6, w * 0.5 - 0.6].forEach(function (x) {
        g.add(box(0.8, wallH + 0.45, 0.8, trim, x, (wallH + 0.45) * 0.5, front - 0.3));
      });
      // Plate-glass office windows with warm/cool interior glow.
      [-w * 0.31, w * 0.31].forEach(function (x, i) {
        P.addPane(g, i ? 'shopWarm' : 'shopCool', 4.2, 2.1, x, 2.7, front + 0.07, 0);
        const fm = P.trimMaterial(0x3a4141);
        P.addBox(g, fm, 4.42, 0.14, 0.12, x, 3.81, front + 0.08);
        P.addBox(g, fm, 4.42, 0.16, 0.16, x, 1.6, front + 0.1);
        [-2.16, 0, 2.16].forEach(function (dx) {
          P.addBox(g, fm, 0.12, 2.14, 0.12, x + dx, 2.7, front + 0.08);
        });
      });
      // Recessed glass entry door with transom and handle.
      P.addBox(g, P.trimMaterial(0x2d3536), 2.04, 3.12, 0.18, 0, 1.56, front);
      P.addBox(g, P.doorMaterial(0x3d474c), 1.72, 2.76, 0.12, 0, 1.38, front + 0.1);
      P.addPane(g, 'warmDim', 1.2, 0.38, 0, 2.96, front + 0.16, 0);
      P.addBox(g, P.trimMaterial(0xd6b55a), 0.1, 0.1, 0.1, 0.62, 1.35, front + 0.2);
      // Striped canvas awning across the storefront.
      P.addAwning(g, {
        w: w - 0.6, depth: 1.7, y: 3.95, z: front + 0.06,
        c1: '#27313a', c2: '#f1ede2'
      });
      P.addCornerPilasters(g, { w: w, h: wallH, front: front, trim: 0xf1ede2, bz: bz, l: l });
      P.addParapet(g, { w: w, l: l, bz: bz, h: wallH, trim: 0xf1ede2, roofY: wallH + 0.475, hgt: 0.32 });
      P.addRoofClutter(g, { w: w, l: l, h: wallH, bz: bz, roofY: wallH + 0.475, seed: 9911 });
      [-8.6, 8.6].forEach(function (x, i) {
        P.addSconce(g, x, 3.35, front + 0.14, 0, i ? 'warm' : 'cool');
        P.addWallPool(g, x, 3.2, front + 0.24, 3.2, 2.5, 0, i ? 'warm' : 'cool');
        P.addGroundPool(g, x, 0.115, front + 1.3, 4.2, 2.3, i ? 'warm' : 'cool');
      });
    } else {
      [-w * 0.5 + 0.6, w * 0.5 - 0.6].forEach(function (x) {
        g.add(box(0.8, wallH + 0.45, 0.8, roof, x, (wallH + 0.45) * 0.5, front - 0.3));
      });
      g.add(box(2.2, 3.0, 0.14, getMat('realtyDoor', 0x3d474c), 0, 1.5, front));
      [-w * 0.31, w * 0.31].forEach(function (x) {
        g.add(box(4.2, 2.1, 0.12, glass, x, 2.7, front));
      });
      g.add(box(w + 0.6, 0.18, 1.8, trim, 0, 3.95, front + 0.85));
    }
    // Asphalt drive runs from the office to the Main Street shoulder.
    const driveLen = q.h * 0.5 - front + 3;
    servicePad(g, 7.2, driveLen, 0x5a5d60, 0.08).position.z = front + driveLen * 0.5 - 1;

    // Portrait Harbor Realty sign in front of the office, parallel to Main
    // Street and facing the road, supported by two poles and flood lamps.
    const realtySign = CC.createHarborRealtySign
      ? CC.createHarborRealtySign(scene, { x: -98.45, z: -30.39 })
      : null;
    if (realtySign) {
      Details.realtySign = realtySign.face;
      Details.realtySignGroup = realtySign.group;
      Details.harborRealtySign = realtySign;
    }

    // Large black SUV and a small golf cart parked side by side in the drive.
    const suv = CC.VehicleFactory.build('truck', 0x08090c);
    suv.group.scale.setScalar(1.08);
    suv.group.position.set(-3.6, 0.1, q.h * 0.5 - 6.4);
    suv.group.rotation.y = 0.04;
    g.add(registerStaticCar(suv.group));
    const cart = CC.VehicleFactory.build('cart', 0xe8e2cf);
    cart.group.position.set(4.1, 0.1, q.h * 0.5 - 8.1);
    cart.group.rotation.y = -0.12;
    g.add(registerStaticCar(cart.group));
    Details.realtyVehicles = 2;
    Details.realtyVehicleKinds = ['truck', 'cart'];

    CC.World.obstacles.push({ x: q.x, z: q.z - bz, r: Math.max(w, l) * 0.5, type: 'landmark' });
    Details.realty = true;
    Details.realtyName = HARBOR_NAME;
    Details.realtyPhone = HARBOR_PHONE;
    serviceDone(site);
  }

  function buildSeawatchSigns(scene) {
    Details.seawatchSigns = [];
    if (!CC.createSeaWatchAtvSign) return;
    [
      { x: 179.83, z: -694.16 },
      { x: -237.69, z: -500.10 }
    ].forEach(function (site) {
      const sign = CC.createSeaWatchAtvSign(scene, site);
      if (sign) Details.seawatchSigns.push(sign);
    });
  }

  function buildMotel(scene) {
    const site = serviceSite('motel');
    if (!site) return;
    const g = site.g, q = site.q;
    const asphalt = 0x5e6164;
    servicePad(g, q.w - 3, q.h - 3, 0x77706a, 0.06);
    // Perimeter fence removed per request; the lot stays open to the road.

    // Two-storey room block along the back of the lot.
    const blockW = 42, blockL = 10, bz = -9;
    const P = CC.PSXBuildings || null;
    const wall = P ? P.wallMaterial('stucco', 0xb9a48f) : facadeMat(0xb9a48f, 'stucco');
    const roof = P ? P.roofMaterial('shingle', 0x5c342f) : getMat('motelRoof', 0x5c342f);
    const trim = getMat('motelTrim', 0xe8d9b8);
    const concrete = getMat('motelConcrete', 0x9d9489);
    g.add(box(blockW, 6.8, blockL, wall, 0, 3.4, bz));
    g.add(box(blockW + 1.6, 0.6, blockL + 1.6, roof, 0, 7.1, bz));
    g.add(box(blockW + 0.8, 0.25, 2.7, concrete, 0, 3.55, bz + blockL * 0.5 + 1.2));
    [-blockW * 0.5 + 1.5, blockW * 0.5 - 1.5].forEach(function (x) {
      g.add(box(2.6, 0.22, 2.7, concrete, x, 5.25, bz + blockL * 0.5 + 1.2));
      for (let st = 0; st < 6; st++) {
        g.add(box(2.6, 0.18, 0.5, concrete, x, 0.55 + st * 0.8, bz + blockL * 0.5 + 2.4 - st * 0.42));
      }
    });
    if (P) {
      P.decorateMotelBlock(g, {
        name: 'NO TELL MOTEL', sub: 'COLOR TV / POOL', w: blockW, l: blockL, h: 6.8,
        rooms: 10, tiers: 2, acAll: true, bz: bz, front: bz + blockL * 0.5 + 0.04,
        trim: 0xe8d9b8, roofY: 7.4, signW: 18, signY: 8.55, noSign: true,
        signBg: '#48112f', signFg: '#ff56a8', doorColor: 0x4b3941,
        porchRail: true, railY: 3.68, railDepth: 2.3, railInset: 3.2, railPosts: 8
      });
    } else {
      const doorMat = getMat('motelDoor', 0x4b3941);
      const glow = getMat('motelRoomGlow', 0xffd98c, { emissive: 0xffb64d, emissiveIntensity: 0.5 });
      const darkGlass = getMat('motelGlass', 0x284b58, { emissive: 0x0c222c });
      for (let i = 0; i < 10; i++) {
        const x = (i - 4.5) * 4.05;
        [1.35, 4.85].forEach(function (y, tier) {
          g.add(box(2.2, 2.9, 0.16, doorMat, x, y, bz + blockL * 0.5 + 0.12));
          g.add(box(1.35, 0.85, 0.1, (i + tier) % 3 === 0 ? glow : darkGlass,
            x + 0.25, y + 0.85, bz + blockL * 0.5 + 0.23));
          g.add(box(0.12, 0.12, 0.12, trim, x - 0.82, y, bz + blockL * 0.5 + 0.24));
          g.add(box(2.5, 0.16, 0.5, roof, x, y + 1.6, bz + blockL * 0.5 + 0.32));
        });
      }
    }
    // Small office tucked beside the room block.
    const officeX = -q.w * 0.5 + 8;
    if (P) {
      const office = new THREE.Group();
      office.position.set(officeX, 0, 5);
      office.add(box(9, 4.4, 7, wall, 0, 2.2, 0));
      office.add(box(9.8, 0.4, 7.8, roof, 0, 4.6, 0));
      g.add(office);
      P.decorateStorefront(office, {
        name: 'OFFICE', w: 9, l: 7, h: 4.4, bz: 0, front: 3.5 + 0.02,
        kind: 'shop', trim: 0xe8d9b8, roofY: 4.8,
        awning1: '#6a4d74', awning2: '#e6d9c4',
        signBg: '#3b2430', signFg: '#ffdf9a',
        doorColor: 0x4b3941, signW: 6.8, signY: 5.6
      });
    } else {
      const glow = getMat('motelRoomGlow', 0xffd98c, { emissive: 0xffb64d, emissiveIntensity: 0.5 });
      g.add(box(9, 4.4, 7, wall, officeX, 2.2, 5));
      g.add(box(9.8, 0.4, 7.8, roof, officeX, 4.6, 5));
      g.add(box(1.8, 2.8, 0.14, glow, officeX, 1.4, 8.6));
      addShopSign(g, 'OFFICE', 5.5, 1.4, 0x3b2430, 0xffdf9a, officeX, 3.6, 8.75, 0);
    }

    // Striped parking apron in front of the rooms.
    servicePad(g, q.w - 6, 23, asphalt, 0.07).position.z = 6;
    const lineMat = getMat('motelLotLine', 0xf0e5c5);
    for (let i = 0; i <= 11; i++) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 19), lineMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set((i - 5.5) * 3.8, 0.09, 6);
      g.add(line);
    }
    const carColors = [0xc9c3b6, 0x6d889f, 0xb56d5e, 0x8ca178, 0xd6b45f, 0x3b4048];
    const motelCarKinds = ['compact', 'coupe', 'truck', 'car', 'muscleCar', 'compact'];
    // Keep the leftmost stall clear of the motel office (x -22.5..-13.5,
    // z 1.5..8.5 in motel-local space); the old -16 slot parked a car through
    // the office front wall.
    const motelCarXs = [-11.4, -7.6, -3, 3, 9.5, 16];
    motelCarXs.forEach(function (x, i) {
      const car = CC.VehicleFactory.build(motelCarKinds[i], carColors[i]);
      car.group.position.set(x, 0.1, (i % 2) ? 7.2 : 9.6);
      car.group.rotation.y = (i % 2 ? 0.05 : Math.PI + 0.03) + (i - 2.5) * 0.008;
      g.add(registerStaticCar(car.group));
      Details.parkedVehicles++;
    });

    // New roadside neon cabinet near South Cross, almost directly in front of
    // the office. The old 20 m pylon and its two flat sign boards are gone.
    const motelNight = !!(CC.Weather && U.clamp(CC.Weather.night || 0, 0, 1) > 0.5);
    if (CC.createNoTellMotelSign) {
      const roadSignX = q.x + officeX;
      const roadSignZ = q.z + 24.4;
      const roadSignY = CC.heightAt ? CC.heightAt(roadSignX, roadSignZ) : g.position.y;
      const roadside = CC.createNoTellMotelSign({
        legHeight: 4.2, isNight: true, alwaysOn: true, intensity: 1.0
      });
      roadside.group.name = 'NoTellMotelRoadsideSign';
      roadside.group.position.set(roadSignX, roadSignY, roadSignZ);
      roadside.group.rotation.y = 0;
      sceneAdd(roadside.group);
      Details.noTellMotelRoadsideSign = roadside;
      if (CC.World && CC.World.obstacles) {
        roadside.colliders.forEach(function (box) {
          const c = box.getCenter(new THREE.Vector3());
          const sz = box.getSize(new THREE.Vector3());
          CC.World.obstacles.push({
            x: roadSignX + c.x, z: roadSignZ + c.z,
            r: Math.max(sz.x, sz.z) * 0.5, y: roadSignY, type: 'motel_sign_post'
          });
        });
      }

      // Matching shorter-legged sign mounted on the front of the motel roof.
      const roofSign = CC.createNoTellMotelSign({
        legHeight: 1.15, isNight: true, alwaysOn: true, intensity: 1.0
      });
      roofSign.group.name = 'NoTellMotelRooftopSign';
      roofSign.group.position.set(0, 7.4, -3.75);
      roofSign.group.rotation.y = 0;
      g.add(roofSign.group);
      Details.noTellMotelRooftopSign = roofSign;
    }

    // Sketchfab building details: fire escapes on both side walls of the
    // two-storey room block and small satellite dishes on the roof slabs.
    addSketchfabDetail(g, 'sk_fire_escape', 'fire_escape', 22.94, 0.14, bz, Math.PI / 2, 1.0);
    addSketchfabDetail(g, 'sk_fire_escape', 'fire_escape', -22.94, 0.14, bz, -Math.PI / 2, 1.0);
    addSketchfabDetail(g, 'sk_satellite_dish', 'satellite_dish', 12.5, 7.42, bz, -0.55, 1.15);
    addSketchfabDetail(g, 'sk_satellite_dish', 'satellite_dish', officeX, 4.82, 5, 2.35, 0.9);

    serviceObstacle(site, 0, bz, 21);
    Details.motel = true;
    Details.motelSigns = 2;
    Details.motelSpots.push({
      name: 'NO TELL MOTEL', x: q.x, z: q.z + 6, spread: 12, motel: true
    });
    Details.nightlifeSpots.push({
      name: 'NO TELL MOTEL', x: q.x, z: q.z + 7, spread: 12, motel: true
    });
    // Two lot lamps with pole cameras cover the long motel parking apron.
    const motelLotScene = scene || serviceScene;
    if (motelLotScene) {
      addParkingLotLamp(motelLotScene, q.x - 21.2, q.z + 13.6, Math.PI / 2, {
        name: 'No Tell Motel',
        height: 9.2, armLength: 2.9, lightDistance: 44,
        cameras: [
          { x: q.x - 6.0, z: q.z + 8.0, yOffset: 1.2 },
          { x: q.x + 8.0, z: q.z + 12.0, yOffset: 1.2 }
        ]
      });
      addParkingLotLamp(motelLotScene, q.x + 21.2, q.z + 8.0, -Math.PI / 2, {
        name: 'No Tell Motel',
        height: 9.2, armLength: 2.9, lightDistance: 44,
        cameras: [
          { x: q.x - 2.0, z: q.z + 11.0, yOffset: 1.2 },
          { x: q.x + 10.0, z: q.z + 6.5, yOffset: 1.2 }
        ]
      });
    }
    serviceDone(site);
  }

  function buildWaterTreatment() {
    const site = serviceSite('treatment');
    if (!site) return;
    const g = site.g, q = site.q;
    servicePad(g, q.w - 4, q.h - 4, 0x9a9e9a, 0.06);
    // 10 ft (3.05 m) galvanized chain-link perimeter with razor wire, replacing
    // the old post-and-rail wooden-style fence.
    const fenceColliders = buildAirportChainLinkFence(g, site, {
      height: 3.05, topRailY: 2.98, coilY: 3.55, postHeight: 3.35,
      colliderHeight: 3.9, obstacleType: 'water_treatment_fence',
      colliderKey: 'waterTreatmentFenceColliders', skipStats: true,
      gateT: 0.5, gateHalf: 6
    });
    Details.waterTreatmentFenceColliders = fenceColliders;
    const concrete = getMat('treatConcrete', 0x929996);
    const water = getMat('treatWater', 0x3d8fb1, { emissive: 0x123c4f });
    const railMat = getMat('treatRail', 0xb0b6b2);
    const grateMat = getMat('treatGrate', 0x6f7b7b);
    // Four settling basins with low walls, handrails and a blue water surface.
    [-30, -2].forEach(function (x) {
      [-22, 8].forEach(function (z) {
        g.add(box(24, 1.8, 15, concrete, x, 0.9, z));
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(21.5, 12.5), water);
        pool.rotation.x = -Math.PI / 2; pool.position.set(x, 1.84, z); g.add(pool);
        for (let i = -1; i <= 1; i++) {
          g.add(box(0.45, 0.35, 12.5, concrete, x + i * 6.4, 1.95, z));
        }
        // Steel handrail around the basin rim, catwalk grate and a ladder.
        const hw = 12.1, hd = 7.6;
        [[-hw, -hd], [0, -hd], [hw, -hd], [-hw, hd], [0, hd], [hw, hd],
          [-hw, 0], [hw, 0]].forEach(function (p) {
          g.add(box(0.09, 1.05, 0.09, railMat, x + p[0], 2.35, z + p[1]));
        });
        [-hd, hd].forEach(function (dz) {
          beamBetween(g, x - hw, 2.85, z + dz, x + hw, 2.85, z + dz, 0.065, railMat);
          beamBetween(g, x - hw, 2.38, z + dz, x + hw, 2.38, z + dz, 0.05, railMat);
        });
        [-hw, hw].forEach(function (dx) {
          beamBetween(g, x + dx, 2.85, z - hd, x + dx, 2.85, z + hd, 0.065, railMat);
          beamBetween(g, x + dx, 2.38, z - hd, x + dx, 2.38, z + hd, 0.05, railMat);
        });
        g.add(box(1.25, 0.09, 14.4, grateMat, x - 6.4, 2.11, z));
        g.add(box(1.25, 0.09, 14.4, grateMat, x + 6.4, 2.11, z));
        for (let k = 0; k < 5; k++) {
          g.add(box(0.7, 0.06, 0.12, railMat, x + hw + 0.12, 0.35 + k * 0.34, z));
        }
        [-hw - 0.08, -hw + 0.38].forEach(function (lx) {
          beamBetween(g, x + lx, 0.1, z, x + lx, 2.2, z, 0.055, railMat);
        });
      });
    });
    // Two circular clarifiers with rotating scraper arms, guard rails and
    // a service bridge across the tank.
    [[27, -20, 13], [27, 19, 10]].forEach(function (t, i) {
      const x = t[0], z = t[1], r = t[2];
      g.add(cylinder(r, r, 1.7, 26, concrete, x, 0.85, z));
      const pool = new THREE.Mesh(new THREE.CircleGeometry(r - 1.1, 26), water);
      pool.rotation.x = -Math.PI / 2; pool.position.set(x, 1.76, z); g.add(pool);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r - 0.2, 0.3, 6, 26), getMat('treatRim', 0xb9c0bc));
      rim.rotation.x = -Math.PI / 2; rim.position.set(x, 1.78, z); g.add(rim);
      const guard = new THREE.Mesh(new THREE.TorusGeometry(r - 0.25, 0.055, 5, 26), railMat);
      guard.rotation.x = -Math.PI / 2; guard.position.set(x, 2.85, z); g.add(guard);
      for (let k = 0; k < 10; k++) {
        const a = k / 10 * Math.PI * 2;
        g.add(box(0.08, 1.0, 0.08, railMat, x + Math.cos(a) * (r - 0.25), 2.35, z + Math.sin(a) * (r - 0.25)));
      }
      g.add(cylinder(0.9, 0.9, 2.4, 10, concrete, x, 2.9, z));
      const arm = box(r * 1.75, 0.28, 0.5, getMat('treatArm', 0xd0d4cf), x, 3.7, z);
      arm.rotation.y = i ? 0.7 : -0.4; g.add(arm);
      const bridge = box(r * 2 + 0.6, 0.14, 1.1, grateMat, x, 2.45, z);
      bridge.rotation.y = i ? 0.7 : -0.4;
      g.add(bridge);
      serviceObstacle(site, x, z, r);
    });
    // Pipe runs and a small control house.
    [-28, 4, 34].forEach(function (x) {
      beamBetween(g, x, 2.2, -38, x, 2.2, 36, 0.42, getMat('treatPipe', 0x6f8b8e));
    });
    const P = CC.PSXBuildings || null;
    if (P) {
      const house = new THREE.Group();
      house.position.set(-31, 0, 32);
      house.add(box(19, 5.2, 13, P.wallMaterial('cinder', 0xd7d2c4), 0, 2.6, 0));
      house.add(box(20, 0.5, 14, P.roofMaterial('concrete', 0x8f9694), 0, 5.4, 0));
      g.add(house);
      P.decorateIndustrial(house, {
        name: 'WATER TREATMENT', sub: 'CITY UTILITY', w: 19, h: 5.2, d: 13,
        x: 0, z: 0, front: 6.5, bays: 1, trim: 0xb9b8ac,
        doorColor: 0x8c9b9c, roofY: 5.65, signW: 15, signY: 6.65,
        signBg: '#22577a', signFg: '#ffffff', loadingDock: true
      });
    } else {
      g.add(box(19, 5.2, 13, getMat('treatOffice', 0xd7d2c4), -31, 2.6, 32));
      g.add(box(20, 0.5, 14, concrete, -31, 5.4, 32));
      addShopSign(g, 'WATER TREATMENT', 15, 2.6, 0x22577a, 0xffffff, -31, 6.7, 38.7, 0);
    }
    servicePylon(g, 'WATER WORKS', -42, 40, 0x22577a, 0xffffff, 9);
    serviceObstacle(site, -31, 32, 11);
    serviceDone(site);
  }

  function buildFuelStorage() {
    const site = serviceSite('fuelStorage');
    if (!site) return;
    const g = site.g, q = site.q;
    servicePad(g, q.w - 4, q.h - 4, 0xa09d94, 0.06);
    const fenceColliders = buildAirportChainLinkFence(g, site, {
      height: 3.05, topRailY: 2.98, coilY: 3.55, postHeight: 3.35,
      colliderHeight: 3.9, obstacleType: 'fuel_storage_fence',
      colliderKey: 'fuelStorageFenceColliders', skipStats: true,
      gateT: 0.5, gateHalf: 5
    });
    Details.fuelStorageFenceColliders = fenceColliders;
    const bund = getMat('fuelBund', 0xb2aca0);
    const tankMat = getMat('fuelTank', 0xd8d9d1);
    const bandMat = getMat('fuelBand', 0x9aa0a0);
    [[-22, -16], [8, -16], [-22, 14], [8, 14]].forEach(function (p) {
      const x = p[0], z = p[1];
      g.add(box(18, 0.9, 18, bund, x, 0.45, z));
      g.add(cylinder(6.4, 6.4, 10, 20, tankMat, x, 5.9, z));
      const dome = new THREE.Mesh(new THREE.SphereGeometry(6.4, 20, 8), tankMat);
      dome.scale.y = 0.32; dome.position.set(x, 10.9, z); g.add(dome);
      [3.2, 6.4, 9.4].forEach(function (y) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(6.45, 0.16, 5, 20), bandMat);
        band.rotation.x = -Math.PI / 2; band.position.set(x, y, z); g.add(band);
      });
      serviceObstacle(site, x, z, 7);
    });
    beamBetween(g, -22, 3.4, -16, 8, 3.4, -16, 0.32, bandMat);
    beamBetween(g, -22, 3.4, 14, 8, 3.4, 14, 0.32, bandMat);
    beamBetween(g, -22, 3.4, -16, -22, 3.4, 14, 0.32, bandMat);
    beamBetween(g, 8, 3.4, -16, 8, 3.4, 14, 0.32, bandMat);
    const pumpMat = getMat('fuelPump', 0xd9b04b);
    g.add(box(11, 0.3, 6, getMat('fuelIsland', 0x8b8e8a), 29, 0.15, 0));
    [-3, 3].forEach(function (z) {
      g.add(box(1.6, 2.5, 1.2, pumpMat, 29, 1.55, z));
    });
    const fuelSignTex = new THREE.TextureLoader().load(CC.ShadowFleetFuelSignTexture);
    if (THREE.SRGBColorSpace) fuelSignTex.colorSpace = THREE.SRGBColorSpace;
    fuelSignTex.magFilter = THREE.LinearFilter;
    fuelSignTex.minFilter = THREE.LinearMipmapLinearFilter;
    const fuelSign = new THREE.Mesh(new THREE.PlaneGeometry(11.32, 8.4),
      new THREE.MeshBasicMaterial({
        map: fuelSignTex, side: THREE.DoubleSide, transparent: true,
        alphaTest: 0.08, depthWrite: false
      }));
    fuelSign.name = 'ShadowFleetFuelDepotSign';
    fuelSign.position.set(32, 4.2, 26);
    fuelSign.renderOrder = 3;
    g.add(fuelSign);
    Details.fuelDepotSign = fuelSign;
    serviceDone(site);
  }

  // Human-readable aircraft names used by the boarding prompt and toasts.
  const AIRCRAFT_LABELS = {
    f15i_raam: "F-15I Ra'am",
    me163_komet: 'Me 163B Komet',
    su25_frogfoot: 'Su-25',
    ps1_f16: 'F-16 Fighting Falcon',
    su27_flanker: 'Su-27 Flanker',
    apache: 'Apache AH Mk.1',
    fpv: 'FPV Kamikaze Quad'
  };
  function aircraftLabel(modelKey, fallback) {
    return AIRCRAFT_LABELS[modelKey] || fallback || 'Aircraft';
  }

  function airportGroundOffset(site, x, z) {
    if (!CC.heightAt) return 0;
    const gy = CC.heightAt(site.q.x + x, site.q.z + z);
    return isFinite(gy) ? gy - site.g.position.y : 0;
  }

  function markAircraftDynamic(group) {
    group.traverse(function (o) {
      o.userData = o.userData || {};
      o.userData.dynamic = true;
    });
  }

  // Place one of the baked airport buildings (hangar / control tower) at a
  // local site coordinate. Returns null if the offline model pack is missing
  // so buildAirport can fall back to the old procedural boxes.
  function airportBuildingModel(site, modelKey, x, z, yaw, scale) {
    const loader = CC.AssetLoader;
    if (!loader || !loader.buildModel || !loader.models || !loader.models[modelKey]) return null;
    const model = loader.buildModel(modelKey, { scale: scale || 1 });
    if (!model) return null;
    const holder = new THREE.Group();
    holder.name = modelKey === 'airport_tower' ? 'Airport control tower' : 'Airport hangar';
    holder.position.set(x, airportGroundOffset(site, x, z) + 0.02, z);
    holder.rotation.y = yaw || 0;
    holder.add(model);
    site.g.add(holder);
    return holder;
  }

  function airportPlane(site, x, z, yaw, modelKey) {
    const loader = CC.AssetLoader;
    const baked = modelKey && loader && loader.available && loader.models &&
      loader.models[modelKey]
      ? loader.buildModel(modelKey, { scale: 1 }) : null;
    if (!baked) return null;
    const p = new THREE.Group();
    p.add(baked);
    p.position.set(x, airportGroundOffset(site, x, z) + 0.03, z);
    p.rotation.y = yaw;
    markAircraftDynamic(p);
    site.g.add(p);
    const spawn = registerAircraftSpawn('plane', site, x, z, yaw);
    spawn.model = p;
    spawn.assetModel = modelKey;
    spawn.label = aircraftLabel(modelKey, 'Coastal Plane');
    Details.airportPlanes = Details.airportPlanes || [];
    Details.airportPlanes.push(modelKey);
    return p;
  }

  function airportHelicopter(site, x, z, yaw) {
    const h = new THREE.Group();
    const loader = CC.AssetLoader;
    const baked = loader && loader.available && loader.models && loader.models.apache
      ? loader.buildModel('apache', { scale: 1 }) : null;
    let rotor = null, tailRotor = null;
    if (baked) {
      h.add(baked);
      const rotors = baked.userData.rotors || {};
      rotor = rotors.main || null;
      tailRotor = rotors.tail || null;
      h.position.set(x, airportGroundOffset(site, x, z) + 0.03, z);
      h.rotation.y = yaw;
      h.userData.apacheModel = baked;
      markAircraftDynamic(h);
      site.g.add(h);
      const spawn = registerAircraftSpawn('helicopter', site, x, z, yaw, rotor, tailRotor);
      spawn.model = h;
      spawn.assetModel = 'apache';
      spawn.apacheModel = baked;
      spawn.label = aircraftLabel('apache');
      Details.airportHelis = (Details.airportHelis || 0) + 1;
      return h;
    }
    const body = getMat('heliBody', 0xd94f42);
    const glass = getMat('heliGlass', 0x9fc4d4, { emissive: 0x183440 });
    const trim = getMat('heliTrim', 0x3b4145);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1.5, 12, 8), body);
    shell.scale.set(1.05, 0.9, 1.8); shell.position.y = 0; h.add(shell);
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(1.0, 12, 8), glass);
    bubble.scale.set(0.9, 0.8, 1.15); bubble.position.set(0, 0.2, 1.7); h.add(bubble);
    h.add(box(0.5, 0.5, 5.4, body, 0, 0.4, -3.4));
    h.add(box(0.14, 1.6, 0.9, body, 0, 1.05, -5.6));
    for (const s of [-1, 1]) {
      h.add(box(0.16, 0.16, 4.4, trim, s * 1.1, -1.35, 0));
      for (const zz of [-1.3, 1.3]) {
        h.add(box(0.12, 1.0, 0.12, trim, s * 1.1, -0.85, zz));
      }
    }
    rotor = new THREE.Group();
    rotor.add(box(10.8, 0.12, 0.32, trim, 0, 0, 0));
    rotor.add(box(0.32, 0.12, 10.8, trim, 0, 0, 0));
    rotor.position.y = 1.9; h.add(rotor);
    tailRotor = new THREE.Group();
    tailRotor.add(box(0.1, 1.9, 0.12, trim, 0, 0, 0));
    tailRotor.add(box(0.1, 0.12, 1.9, trim, 0, 0, 0));
    tailRotor.position.set(0.32, 1.05, -5.6); h.add(tailRotor);
    h.position.set(x, 2.2, z); h.rotation.y = yaw;
    site.g.add(h);
    const spawn = registerAircraftSpawn('helicopter', site, x, z, yaw, rotor, tailRotor);
    spawn.model = h;
    spawn.label = aircraftLabel('apache');
    Details.airportHelis = (Details.airportHelis || 0) + 1;
    return h;
  }

  // Launch pad for the player's FPV kamikaze quad. The little parked quad is
  // also the boarding marker used by pedestrians (and hidden while flying).
  function airportFpv(site, x, z, yaw) {
    const pad = new THREE.Group();
    const concrete = getMat('fpvPad', 0x4a5154);
    const trim = getMat('fpvTrim', 0xff6b3d);
    pad.add(box(5.6, 0.12, 5.6, concrete, 0, 0.06, 0));
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.15, 20),
      getMat('fpvRing', 0xffb35c, { emissive: 0x7a3300, emissiveIntensity: 0.6 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.13;
    pad.add(ring);
    // A wide glowing ring, mast and sign make the pad visible from the
    // terminal, the runway and the road — the quad itself is tiny.
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(3.0, 3.5, 32),
      getMat('fpHalo', 0xff8a3d, { emissive: 0xff5a00, emissiveIntensity: 0.9,
        side: THREE.DoubleSide })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.14;
    pad.add(halo);
    beamBetween(pad, 0, 0.14, 0, 0, 8.2, 0, 0.1, getMat('fpvMast', 0x373d42));
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 8),
      getMat('fpvOrb', 0xffb35c, { emissive: 0xff7a1a, emissiveIntensity: 1.4 }));
    orb.position.y = 8.4;
    pad.add(orb);
    addShopSign(pad, 'FPV PAD', 7, 1.7, 0xff6b3d, 0x1a0e00, 0, 6.4, 0, 0);
    Details.fpvBeacon = orb;
    let quad = CC.BuildStrikeDroneModel ? CC.BuildStrikeDroneModel() : null;
    if (quad) {
      quad.position.y = 0.85;
    } else {
      quad = new THREE.Group();
      quad.add(box(0.85, 0.22, 1.05, trim, 0, 0.45, 0));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const arm = box(0.09, 0.09, 1.35, trim, sx * 0.48, 0.45, sz * 0.48);
        arm.rotation.y = Math.atan2(sx, sz);
        quad.add(arm);
        const rotor = new THREE.Mesh(
          new THREE.TorusGeometry(0.34, 0.035, 5, 12),
          getMat('fpvRotor', 0x2b3034)
        );
        rotor.rotation.x = Math.PI / 2;
        rotor.position.set(sx * 0.95, 0.52, sz * 0.95);
        quad.add(rotor);
      }
    }
    pad.add(quad);
    Details.airportFpvModel = quad;
    pad.position.set(x, 0, z);
    pad.rotation.y = yaw;
    site.g.add(pad);
    const spawn = registerAircraftSpawn('fpv', site, x, z, yaw);
    // Hide only the parked quad while flying/stealing, never the launch pad.
    spawn.model = quad;
    spawn.pad = pad;
    spawn.label = aircraftLabel('fpv');
    Details.airportFpvPad = pad;
    Details.airportFpvSpawn = spawn;
    return pad;
  }

  function registerAircraftSpawn(key, site, ox, oz, heading, rotor, tailRotor) {
    const spawn = {
      key: key,
      x: site.q.x + ox,
      z: site.q.z + oz,
      heading: heading,
      altitude: key === 'helicopter' ? 2.2 : key === 'fpv' ? 6 : 1.3,
      label: aircraftLabel(key),
      model: null,
      rotor: rotor || null,
      tailRotor: tailRotor || null
    };
    CC.aircraftSpawns = CC.aircraftSpawns || [];
    spawn.index = CC.aircraftSpawns.length;
    CC.aircraftSpawns.push(spawn);
    return spawn;
  }

  // A rotating weather/surveillance dish stands beyond the east runway end.
  function buildAirportRadar(g) {
    const x = 82, z = -27;
    const steel = getMat('radarSteel', 0x8d9699);
    const concrete = getMat('radarConcrete', 0xa4aaa5);
    const dishMat = getMat('radarDish', 0xe2e5df, { side: THREE.DoubleSide });
    const rimMat = getMat('radarRim', 0xb0b8ba);
    const feedMat = getMat('radarFeed', 0x555e63);

    g.add(cylinder(3.4, 3.9, 0.9, 12, concrete, x, 0.45, z));
    [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]].forEach(function (p) {
      beamBetween(g, x + p[0], 0.8, z + p[1],
        x + p[0] * 0.42, 12.6, z + p[1] * 0.42, 0.22, steel);
    });
    [4, 8, 12].forEach(function (y) {
      const s = 2.2 - (y / 12.6) * 1.28;
      beamBetween(g, x - s, y, z - s, x + s, y, z - s, 0.1, steel);
      beamBetween(g, x - s, y, z + s, x + s, y, z + s, 0.1, steel);
      beamBetween(g, x - s, y, z - s, x - s, y, z + s, 0.1, steel);
      beamBetween(g, x + s, y, z - s, x + s, y, z + s, 0.1, steel);
    });
    beamBetween(g, x, 12.4, z, x, 13.4, z, 0.7, steel);

    const rotating = new THREE.Group();
    rotating.position.set(x, 13.4, z);
    rotating.rotation.y = 0.6;
    g.add(rotating);

    const radius = 7.5;
    const capStart = Math.PI * 0.62;
    const rimRadius = Math.sin(capStart) * radius;
    const bowlDrop = Math.cos(capStart) * radius;
    const face = new THREE.Group();
    face.rotation.x = Math.PI / 2 - 0.16;
    rotating.add(face);

    const bowl = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 22, 10, 0, Math.PI * 2, capStart, Math.PI - capStart),
      dishMat
    );
    bowl.position.y = -bowlDrop;
    bowl.castShadow = true; bowl.receiveShadow = true;
    face.add(bowl);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(rimRadius, 0.18, 6, 28), rimMat);
    rim.rotation.x = -Math.PI / 2;
    face.add(rim);
    face.add(cylinder(0.9, 0.9, 1.4, 10, steel, 0, -radius * 0.72, 0));

    const feedY = radius * 0.58;
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.2, 10), feedMat);
    horn.rotation.x = Math.PI;
    horn.position.y = feedY;
    face.add(horn);
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3 + 0.4;
      beamBetween(face,
        Math.cos(a) * rimRadius * 0.8, -0.1, Math.sin(a) * rimRadius * 0.8,
        0, feedY - 0.45, 0, 0.09, steel);
    }

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xb02016, emissive: 0xff2a14, emissiveIntensity: 0.3 }));
    beacon.position.set(x, 12.9, z);
    g.add(beacon);

    Details.airportRadar = rotating;
    Details.radarBeacon = beacon;
    Details.radarDishes = 1;
  }

  // Paired edge lights continue a little past both runway ends as lead-in
  // lights. The sequence starts white and sweeps blue from west to east.
  function buildRunwayLights(g) {
    Details.runwayLights = [];
    const postMat = getMat('runwayLightPost', 0x70787b);
    const white = 0xf6f3e4, blue = 0x3da9ff;
    let station = 0;
    for (let x = -96; x <= 96; x += 8) {
      [-18, 2].forEach(function (z) {
        g.add(cylinder(0.09, 0.12, 0.75, 6, postMat, x, 0.38, z));
        const bulbMat = new THREE.MeshStandardMaterial({
          color: white, emissive: white, emissiveIntensity: 0.9, roughness: 0.25
        });
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), bulbMat);
        bulb.position.set(x, 0.9, z);
        g.add(bulb);
        Details.runwayLights.push({
          mat: bulbMat, order: station, blue: false, white: white, blueColor: blue
        });
      });
      station++;
    }
    Details.runwayLightStations = station;
  }

  // Large gate sign: "New World Order Airbase" in big letters flanked by
  // the US flag (left) and the Israeli flag (right), drawn on one canvas.
  function newWorldOrderSignTexture() {
    const c = document.createElement('canvas');
    c.width = 1536; c.height = 256;
    const g2 = c.getContext('2d');
    g2.fillStyle = '#10151d'; g2.fillRect(0, 0, 1536, 256);
    g2.strokeStyle = '#d8b23a'; g2.lineWidth = 8; g2.strokeRect(8, 8, 1520, 240);
    // US flag (left): stripes + blue canton with star dots.
    const fx = 34, fy = 58, fw = 190, fh = 140;
    g2.save();
    g2.beginPath(); g2.rect(fx, fy, fw, fh); g2.clip();
    for (let i = 0; i < 13; i++) {
      g2.fillStyle = i % 2 === 0 ? '#b22234' : '#f5f0e6';
      g2.fillRect(fx, fy + i * (fh / 13), fw, fh / 13 + 1);
    }
    g2.fillStyle = '#3c3b6e';
    g2.fillRect(fx, fy, fw * 0.42, fh * 7 / 13);
    g2.fillStyle = '#ffffff';
    for (let r = 0; r < 5; r++) for (let s = 0; s < 6; s++) {
      g2.beginPath();
      g2.arc(fx + 8 + s * 12, fy + 8 + r * 13, 2.4, 0, Math.PI * 2);
      g2.fill();
    }
    g2.restore();
    g2.strokeStyle = '#8a929c'; g2.lineWidth = 3; g2.strokeRect(fx, fy, fw, fh);
    // Israeli flag (right): white, blue stripes, Star of David.
    const ix = 1536 - 34 - 190;
    g2.fillStyle = '#ffffff'; g2.fillRect(ix, fy, fw, fh);
    g2.fillStyle = '#0038b8';
    g2.fillRect(ix, fy + 14, fw, 20);
    g2.fillRect(ix, fy + fh - 34, fw, 20);
    g2.strokeStyle = '#0038b8'; g2.lineWidth = 7;
    const cx = ix + fw / 2, cy = fy + fh / 2, R = 34;
    const tri = function (rot) {
      g2.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = rot + k * Math.PI * 2 / 3;
        const px = cx + Math.cos(a) * R, py = cy + Math.sin(a) * R;
        if (k === 0) g2.moveTo(px, py); else g2.lineTo(px, py);
      }
      g2.closePath(); g2.stroke();
    };
    tri(-Math.PI / 2); tri(Math.PI / 2);
    g2.strokeRect(ix, fy, fw, fh);
    // Big centre lettering.
    const text = 'New World Order Airbase';
    let size = 92;
    g2.textAlign = 'center'; g2.textBaseline = 'middle';
    while (size > 40) {
      g2.font = '800 ' + size + 'px Arial, sans-serif';
      if (g2.measureText(text).width <= 1060) break;
      size -= 4;
    }
    g2.fillStyle = '#f5f2e8';
    g2.fillText(text, 768, 134);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.LinearFilter;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildNWOAirbaseSign(g) {
    const x = -80, z = 31;
    if (CC.createJointAirBaseSign) {
      const jointSign = CC.createJointAirBaseSign({
        isNight: true, doubleSided: true, enableBeacon: true,
        enablePointLight: false, psxJitter: false, scale: 1
      });
      jointSign.position.set(x, 0, z);
      g.add(jointSign);
      Details.jointAirBaseSign = jointSign;
      return;
    }
    const postMat = getMat('nwoSignPost', 0x5b6064);
    [-19, 19].forEach(function (dx) {
      g.add(cylinder(0.35, 0.45, 10, 8, postMat, x + dx, 5, z));
    });
    const board = box(46, 7.7, 0.7, getMat('nwoSignBack', 0x232930), x, 8.6, z);
    g.add(board);
    const faceMat = new THREE.MeshBasicMaterial({ map: newWorldOrderSignTexture() });
    [0, Math.PI].forEach(function (rot) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(45.4, 7.15), faceMat);
      face.position.set(x, 8.6, z + (rot === 0 ? 0.37 : -0.37));
      face.rotation.y = rot;
      g.add(face);
    });
  }

  function buildAirport() {
    const site = serviceSite('airport');
    if (!site) return;
    CC.aircraftSpawns = [];
    const g = site.g, q = site.q;
    const apron = servicePad(g, q.w - 4, q.h - 4, 0x9b9f9a, 0.06);
    apron.material = airportGravelMaterial(q.w - 4, q.h - 4);
    apron.name = 'AirportGravelApron';
    apron.userData.gravel = true;
    buildAirportChainLinkFence(g, site);
    const paintWhite = getMat('runwayPaint', 0xf0f0e8);
    const runwayGeo = new THREE.BoxGeometry(170, 0.2, 16);
    tileAsphaltUV(runwayGeo, 8);
    const runwayMesh = new THREE.Mesh(runwayGeo, roadwayAsphaltMaterial());
    runwayMesh.name = 'AirportRunway';
    runwayMesh.position.set(0, 0.18, -8);
    runwayMesh.castShadow = true;
    runwayMesh.receiveShadow = true;
    g.add(runwayMesh);
    for (let x = -78; x <= 78; x += 13) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(7, 0.55), paintWhite);
      dash.rotation.x = -Math.PI / 2; dash.position.set(x, 0.3, -8); g.add(dash);
    }
    [-79, 79].forEach(function (x) {
      [-5, -2.5, 2.5, 5].forEach(function (z) {
        const bar = new THREE.Mesh(new THREE.PlaneGeometry(5, 0.6), paintWhite);
        bar.rotation.x = -Math.PI / 2; bar.position.set(x, 0.31, -8 + z); g.add(bar);
      });
    });
    buildRunwayLights(g);
    buildAirportRadar(g);
    // Two supplied AirCraft Hanger models flank the control tower; the tower
    // itself is the supplied Airport Tower asset. Both are baked offline into
    // js/AirportAssets.js (open hangar bays and tower entrance face the runway).
    const hangarWest = airportBuildingModel(site, 'aircraft_hangar', -58, 19, 0, 1.2);
    const hangarEast = airportBuildingModel(site, 'aircraft_hangar', 48, 18, 0, 1.2);
    if (!hangarWest) {
      g.add(box(27, 6, 12, getMat('terminal', 0xd9dedb), -58, 3, 19));
      g.add(box(28, 0.6, 13, getMat('terminalRoof', 0x4d6f88), -58, 6.3, 19));
      addShopSign(g, 'COASTAL AIR', 20, 3, 0x22577a, 0xffffff, -58, 7.4, 25.2, 0);
    }
    if (!hangarEast) {
      g.add(box(31, 8, 15, getMat('hangar', 0xb9bec0), 48, 4, 18));
      g.add(box(32, 0.5, 16, getMat('hangarRoof', 0x6f777b), 48, 8.3, 18));
    }
    const towerModel = airportBuildingModel(site, 'airport_tower', -4, 20, 0, 1.0);
    if (!towerModel) {
      // Fallback full-height control tower if the baked pack fails to load.
      const towerWall = getMat('towerShaft', 0xc6c9c6);
      const towerGlass = getMat('towerCab', 0x3f6d8b, { emissive: 0x18384b });
      const towerTrim = getMat('towerTrim', 0xe3e5df);
      g.add(box(8, 18, 8, towerWall, -4, 9, 20));
      g.add(box(9, 0.5, 9, towerTrim, -4, 18.2, 20));
      g.add(box(12, 3.8, 12, towerGlass, -4, 20.2, 20));
      g.add(box(13, 0.6, 13, towerTrim, -4, 22.4, 20));
      [14.1, 25.9].forEach(function (tz) {
        g.add(box(10.5, 2.4, 0.16, towerGlass, -4, 20.2, tz));
      });
      [-9.9, 1.9].forEach(function (tx) {
        g.add(box(0.16, 2.4, 10.5, towerGlass, tx, 20.2, 20));
      });
      const rail = getMat('towerRail', 0xb9c0c0);
      [-5.5, 5.5].forEach(function (dz) {
        beamBetween(g, -9.5, 22.9, 20 + dz, 1.5, 22.9, 20 + dz, 0.07, rail);
      });
      [-9.5, 1.5].forEach(function (dx) {
        beamBetween(g, dx, 22.9, 14.5, dx, 22.9, 25.5, 0.07, rail);
      });
      g.add(cylinder(0.12, 0.12, 6, 6, getMat('towerMast', 0x9aa0a2), -4, 25.7, 20));
    }
    Details.airportHangars = (hangarWest ? 1 : 0) + (hangarEast ? 1 : 0);
    Details.airportTowerModel = !!towerModel;
    const towerLight = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xc6281c, emissive: 0xff2a14, emissiveIntensity: 0.5 }));
    towerLight.position.set(-4, towerModel ? 29.25 : 28.9, 20);
    g.add(towerLight);
    Details.controlTowerBeacon = towerLight;
    Details.controlTower = true;
    // South apron: player-flyable jets (two F-16s and three Su-27s, parked
    // clear of the control tower and flanking hangars).
    airportPlane(site, -32, 18, 0.15, 'ps1_f16');
    airportPlane(site, -20, 18, 0.15, 'ps1_f16');
    airportPlane(site, 7.5, 18, 0, 'su27_flanker');
    airportPlane(site, 18, 18, -0.1, 'su27_flanker');
    airportPlane(site, 28.8, 18, 0, 'su27_flanker');
    // North apron: all jets are real boardable/flyable spawns too. Three
    // F-15Is sit on the west side, three Me-163s in the centre, Su-25 east.
    airportPlane(site, -63, -24, 0, 'f15i_raam');
    airportPlane(site, -49, -24, 0, 'f15i_raam');
    airportPlane(site, -35, -24, 0, 'f15i_raam');
    airportPlane(site, -13, -24, 0, 'me163_komet');
    airportPlane(site, 0, -24, 0, 'me163_komet');
    airportPlane(site, 13, -24, 0, 'me163_komet');
    airportPlane(site, 35, -24, 0, 'su25_frogfoot');
    // Two Apaches: southeast corner and northwest corner of the runway. Both
    // fly the independent smuggling cycles; their spawns hide while airborne.
    airportHelicopter(site, 72, 21, -0.35);
    airportHelicopter(site, -86, -24, 0.4);
    airportFpv(site, -68, 2, 0);
    const windX = 88, windZ = 21;
    beamBetween(g, windX, 0, windZ, windX, 7, windZ, 0.1, getMat('windPole', 0xc7cac6));
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.45, 2.6, 9, 1, true),
      mat(0xe46b3c, { side: THREE.DoubleSide }));
    sock.rotation.z = Math.PI / 2; sock.position.set(windX + 1.3, 6.7, windZ); g.add(sock);
    // Keep the airport sign beside the perimeter gate, clear of the Army
    // compound that occupies the north-west apron.
    buildNWOAirbaseSign(g);
    serviceObstacle(site, -58, 19, 16);
    serviceObstacle(site, 48, 18, 16);
    serviceObstacle(site, -4, 20, 6);
    serviceObstacle(site, -8, 15.2, 4.2);
    serviceObstacle(site, 82, -27, 6);
    Details.airport = true;
    serviceDone(site);
  }

  // Small fenced Army compound inside the airport apron. Marching platoons
  // muster just outside its gate; the flagpole and crates make the home base
  // easy to spot from the control tower.
  function buildMilitaryOutpost() {
    if (!CC.militaryOutpost) return;
    const site = serviceSite('airport');
    if (!site) return;
    const out = CC.militaryOutpost();
    const ox = out.x - site.q.x, oz = out.z - site.q.z;
    const g = site.g;
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(23, 18),
      getMat('outpostPad', 0x8e8a75, { side: THREE.DoubleSide }));
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(ox, 0.07, oz);
    pad.receiveShadow = true;
    g.add(pad);
    const fence = new THREE.Group();
    fence.position.set(ox, 0, oz);
    serviceFence(fence, 23, 18, 3.6);
    g.add(fence);

    const canvas = getMat('armyCanvas', 0x697449);
    const dark = getMat('armyDark', 0x35402e);
    function tent(dx, dz, r, h) {
      const t = new THREE.Mesh(new THREE.ConeGeometry(r, h, 4), canvas);
      t.rotation.y = Math.PI / 4;
      t.position.set(ox + dx, h * 0.5, oz + dz);
      g.add(t);
      const flap = new THREE.Mesh(new THREE.PlaneGeometry(r * 0.68, h * 0.72), dark);
      flap.position.set(ox + dx, h * 0.36, oz + dz + r * 0.72);
      flap.rotation.y = Math.PI;
      g.add(flap);
    }
    tent(0, 0, 4.5, 3.4);
    tent(-7, -5, 3.1, 2.5);
    tent(7, -5, 3.1, 2.5);

    const crateMat = getMat('armyCrate', 0x8a6a43);
    [[-8, 3], [-8, 4.4], [8.5, 3], [7, 4.2]].forEach(function (p, i) {
      g.add(box(1.7, 1.4, 1.7, crateMat, ox + p[0], 0.7 + (i === 1 || i === 3 ? 1.45 : 0), oz + p[1]));
    });

    // A utilitarian staff car parked beside the command tent. The old body was
    // X-forward, so only the downloaded model pivot gets the quarter turn.
    const car = new THREE.Group();
    car.name = 'MILITARY_OUTPOST_STAFF_CAR';
    car.position.set(ox + 8.5, 0, oz + 7);
    const staffPivot = new THREE.Group();
    staffPivot.rotation.y = Math.PI / 2;
    car.add(staffPivot);
    const staffModel = attachStaticCarModel(staffPivot, 'itch_elbo_car_05',
      { width: 1.8, height: 1.85, length: 3.8 });
    if (!staffModel) {
      car.remove(staffPivot);
      car.add(box(3.6, 0.9, 1.8, dark, 0, 0.85, 0));
      car.add(box(1.7, 0.85, 1.55, canvas, -0.3, 1.65, 0));
      car.add(box(0.12, 0.7, 1.7, getMat('armyWindshield', 0x87a9ad), 0.58, 1.65, 0));
      [[-1.25, 0.95], [1.25, 0.95], [-1.25, -0.95], [1.25, -0.95]].forEach(function (p) {
        const wheel = cylinder(0.48, 0.48, 0.24, 10, getMat('armyTyre', 0x242724), p[0], 0.48, p[1]);
        wheel.rotation.z = Math.PI / 2;
        car.add(wheel);
      });
    }
    g.add(car);

    const poleMat = getMat('outpostFlagPole', 0xc8c9c2);
    beamBetween(g, ox - 9, 0, oz + 6, ox - 9, 8, oz + 6, 0.09, poleMat);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.36),
      new THREE.MeshLambertMaterial({ map: usFlagTexture(), side: THREE.DoubleSide }));
    flag.position.set(ox - 7.7, 7.1, oz + 6);
    g.add(flag);
    Details.outpostFlag = flag;
    servicePylon(g, 'MILITARY OUTPOST', ox, oz + 12, 0x3f4a32, 0xf3efdd, 8);
    serviceObstacle(site, ox, oz, 4.6);
    serviceObstacle(site, ox + 8.5, oz + 7, 2.4);
    Details.militaryOutpost = true;
    Details.outpostPos = { x: out.x, z: out.z, yaw: out.yaw };
  }

  function buildWaterTowerSite() {
    const site = serviceSite('waterTower');
    if (!site) return;
    const g = site.g;
    servicePad(g, 28, 28, 0xa4a8a2, 0.06);
    // Supplied Sketchfab water tower, normalized to the old 27.6 m beacon height.
    if (CC.AssetLoader && CC.AssetLoader.models.water_tower) {
      const record = CC.AssetLoader.models.water_tower;
      const b = record.bounds;
      const scale = 27.6 / (b.max[1] - b.min[1]);
      const model = CC.AssetLoader.buildModel('water_tower', { scale: scale, wheels: false });
      model.name = 'WaterTowerWaterTanker';
      model.position.x -= (b.min[0] + b.max[0]) * 0.5 * scale;
      model.position.z -= (b.min[2] + b.max[2]) * 0.5 * scale;
      g.add(model);
      Details.waterTowerModel = model;
    }
    serviceObstacle(site, 0, 0, 8);
    Details.waterTower = true;
    serviceDone(site);
  }

  function buildCemetery() {
    const site = serviceSite('cemetery');
    if (!site) return;
    const g = site.g, q = site.q;
    servicePad(g, q.w - 4, q.h - 4, 0x6f9a5f, 0.05);
    serviceFence(g, q.w - 4, q.h - 4, 5);
    servicePad(g, 5, q.h - 8, 0xc8bfaa, 0.08);
    servicePad(g, q.w - 8, 4, 0xc8bfaa, 0.09);
    const stone = getMat('gravestone', 0xc7c7bd);
    const stoneDark = getMat('gravestoneDark', 0xa8aaa0);
    const stoneMoss = getMat('gravestoneMoss', 0xb4b7a8);
    for (let row = 0; row < 14; row++) {
      for (let col = 0; col < 18; col++) {
        const x = -40 + col * 4.6 + (row % 2 ? 1.8 : 0);
        const z = -28 + row * 4.2;
        if (Math.abs(x) < 6 && Math.abs(z) < 5) continue;
        if (z > 20 && Math.abs(x) < 12) continue; // keep chapel front clear
        if ((row + col) % 7 === 0) continue; // slight randomness/gaps
        const mat = (row + col) % 3 === 0 ? stoneDark : (row + col) % 5 === 0 ? stoneMoss : stone;
        const h = 1.0 + ((row * 3 + col * 5) % 5) * 0.12;
        const w = 0.85 + ((row + col * 2) % 3) * 0.12;
        const thick = 0.24 + ((row + col) % 2) * 0.04;
        g.add(box(w, h, thick, mat, x, h * 0.5, z));
        if ((row + col) % 4 === 0) {
          const cap = new THREE.Mesh(new THREE.SphereGeometry(w * 0.45, 7, 5), mat);
          cap.scale.y = 0.45; cap.position.set(x, h, z); g.add(cap);
        } else if ((row + col) % 4 === 1) {
          g.add(box(w * 0.85, 0.2, thick + 0.02, mat, x, h + 0.1, z));
        } else if ((row + col) % 4 === 2) {
          const crossV = box(0.12, 0.55, 0.12, mat, x, h + 0.28, z);
          const crossH = box(0.42, 0.12, 0.12, mat, x, h + 0.38, z);
          g.add(crossV); g.add(crossH);
        }
      }
    }
    g.add(box(16, 5.5, 11, getMat('cemeteryChapel', 0xe0dbcd), 0, 2.75, 27));
    g.add(box(17, 0.5, 12, getMat('cemeteryChapelRoof', 0x6c5b57), 0, 5.7, 27));
    g.add(box(1.2, 5, 1.2, getMat('cemeteryCross', 0xcfcac0), 0, 8.3, 27));
    g.add(box(3.2, 1.1, 1.2, getMat('cemeteryCross', 0xcfcac0), 0, 9.4, 27));
    beamBetween(g, -32, 0, 32, -32, 8, 32, 0.08, getMat('cemeteryFlag', 0xc8cbc6));
    serviceObstacle(site, 0, 27, 10);
    Details.cemetery = true;
    serviceDone(site);
  }

  function buildChurch() {
    // Church removed per request.
    Details.church = false;
    Details.churchGraves = 0;
  }

  function buildHospital() {
    const site = serviceSite('hospital');
    if (!site) return;
    const g = site.g, q = site.q;
    servicePad(g, q.w - 4, q.h - 4, 0xb9bcb4, 0.06);
    serviceFence(g, q.w - 4, q.h - 4, 6);

    const wall = facadeMat(0xe8eae3, 'stucco');
    const roof = getMat('hospitalRoof', 0x4c7184);
    const trim = getMat('hospitalTrim', 0xd8d9d0);
    const glass = getMat('hospitalGlass', 0x9fc4d4, { emissive: 0x183440 });
    const red = getMat('hospitalRed', 0xd94f42);

    g.add(box(44, 9, 20, wall, 0, 4.5, -7));
    g.add(box(45, 0.6, 21, roof, 0, 9.3, -7));
    [-26, 26].forEach(function (x) {
      g.add(box(12, 6.2, 15, wall, x, 3.1, -6));
      g.add(box(13, 0.5, 16, roof, x, 6.45, -6));
    });
    for (let x = -18; x <= 18; x += 6) {
      g.add(box(3.4, 2.2, 0.14, glass, x, 5.2, 3.12));
      g.add(box(3.8, 0.18, 0.3, trim, x, 6.45, 3.2));
    }
    // Emergency entrance canopy and a clearly readable red cross.
    g.add(box(18, 4.2, 7, trim, 0, 2.1, 5.5));
    g.add(box(19, 0.4, 8, roof, 0, 4.4, 5.5));
    g.add(box(5, 3.1, 0.16, glass, 0, 1.6, 9.08));
    g.add(box(1.4, 6.2, 0.28, red, 0, 7.4, 3.3));
    g.add(box(6.2, 1.4, 0.28, red, 0, 7.4, 3.3));
    // Supplied freestanding Emergency Room sign west of the entrance canopy.
    const emergencyTex = new THREE.TextureLoader().load(CC.EmergencyRoomSignTexture);
    if (THREE.SRGBColorSpace) emergencyTex.colorSpace = THREE.SRGBColorSpace;
    emergencyTex.magFilter = THREE.LinearFilter;
    emergencyTex.minFilter = THREE.LinearMipmapLinearFilter;
    const emergencySign = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 8.04),
      new THREE.MeshBasicMaterial({
        map: emergencyTex, side: THREE.DoubleSide, transparent: true,
        alphaTest: 0.08, depthWrite: false
      }));
    emergencySign.name = 'EmergencyRoomWestSign';
    emergencySign.position.set(-16, 4.02, 9.2);
    emergencySign.renderOrder = 3;
    g.add(emergencySign);
    Details.emergencyRoomSign = emergencySign;
    // Supplied Harbor General rooftop sign with the exterior white removed.
    const harborSignTex = new THREE.TextureLoader().load(CC.HarborGeneralSignTexture);
    if (THREE.SRGBColorSpace) harborSignTex.colorSpace = THREE.SRGBColorSpace;
    harborSignTex.magFilter = THREE.LinearFilter;
    harborSignTex.minFilter = THREE.LinearMipmapLinearFilter;
    const harborSign = new THREE.Mesh(new THREE.PlaneGeometry(20, 9.462),
      new THREE.MeshBasicMaterial({
        map: harborSignTex, side: THREE.DoubleSide, transparent: true,
        alphaTest: 0.08, depthWrite: false
      }));
    harborSign.name = 'HarborGeneralRooftopSign';
    // Front roof edge, clear of the helipad; short support feet sit at y=9.6.
    harborSign.position.set(0, 14.331, 3.68);
    harborSign.renderOrder = 3;
    g.add(harborSign);
    Details.harborGeneralSign = harborSign;

    // Rooftop helipad.
    g.add(cylinder(7, 7, 0.3, 24, getMat('helipad', 0x3f4548), 0, 9.75, -7));
    const padH = getMat('helipadPaint', 0xf2efe4);
    [-2.4, 2.4].forEach(function (x) { g.add(box(0.65, 0.08, 5, padH, x, 9.96, -7)); });
    g.add(box(4.9, 0.08, 0.65, padH, 0, 9.96, -7));

    // Twelve low-profile green perimeter lights leave the H and landing area
    // unobstructed. Emissive lenses and soft glows remain visible without the
    // shader cost of twelve real-time point lights.
    const landingBaseGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.12, 8);
    const landingLensGeo = new THREE.SphereGeometry(0.14, 8, 6);
    const landingGlowGeo = new THREE.SphereGeometry(0.34, 8, 6);
    const landingBaseMat = getMat('helipadLightBase', 0x687174);
    const landingLensMat = new THREE.MeshStandardMaterial({
      color: 0xa8ffc4, emissive: 0x39ff88, emissiveIntensity: 1.8,
      roughness: 0.3, metalness: 0.05
    });
    const landingGlowMat = new THREE.MeshBasicMaterial({
      color: 0x55ff9d, transparent: true, opacity: 0.16,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    Details.hospitalHelipadLights = [];
    Details.hospitalLandingLightMat = landingLensMat;
    Details.hospitalLandingGlowMat = landingGlowMat;
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI * 2 / 12;
      const x = Math.cos(a) * 7.35, z = -7 + Math.sin(a) * 7.35;
      const base = new THREE.Mesh(landingBaseGeo, landingBaseMat);
      base.position.set(x, 9.96, z); g.add(base);
      const lens = new THREE.Mesh(landingLensGeo, landingLensMat);
      lens.position.set(x, 10.08, z); g.add(lens);
      const glow = new THREE.Mesh(landingGlowGeo, landingGlowMat);
      glow.position.copy(lens.position); glow.renderOrder = 2; g.add(glow);
      Details.hospitalHelipadLights.push({ x: x, z: z, lens: lens, glow: glow });
    }

    // Two roof searchlights sweep outward from the front corners. The heads,
    // housings and translucent beams share one animated pivot per light.
    const searchSteel = getMat('hospitalSearchSteel', 0x667176);
    const searchLensMat = new THREE.MeshStandardMaterial({
      color: 0xf4fbff, emissive: 0xd9f3ff, emissiveIntensity: 2.2,
      roughness: 0.2, metalness: 0.05
    });
    const searchBeamMat = new THREE.MeshBasicMaterial({
      color: 0xc7e9ff, transparent: true, opacity: 0.045,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false
    });
    Details.hospitalSearchlights = [];
    Details.hospitalSearchlightBeamMat = searchBeamMat;
    Details.hospitalSearchlightLensMat = searchLensMat;
    [-1, 1].forEach(function (side, i) {
      const mount = new THREE.Group();
      mount.name = side < 0 ? 'HospitalSearchlightWest' : 'HospitalSearchlightEast';
      mount.position.set(side * 18, 9.6, 0.8);
      mount.add(cylinder(0.45, 0.55, 0.35, 10, searchSteel, 0, 0.18, 0));
      mount.add(box(0.18, 0.9, 0.18, searchSteel, 0, 0.72, 0));
      const head = new THREE.Group();
      head.position.y = 1.12;
      head.rotation.order = 'YXZ';
      const baseYaw = side * 0.9;
      head.rotation.set(-0.38, baseYaw, 0);
      const housing = cylinder(0.42, 0.42, 0.66, 12, searchSteel, 0, 0, 0);
      housing.rotation.x = Math.PI / 2; head.add(housing);
      const lens = cylinder(0.34, 0.34, 0.06, 16, searchLensMat, 0, 0, 0.36);
      lens.rotation.x = Math.PI / 2; head.add(lens);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(4.8, 0.08, 32, 16, 1, true), searchBeamMat);
      beam.rotation.x = Math.PI / 2;
      beam.position.z = 16.35;
      beam.renderOrder = 1;
      head.add(beam);
      mount.add(head);
      mount.traverse(function (o) { o.userData.dynamic = true; });
      g.add(mount);
      Details.hospitalSearchlights.push({ head: head, baseYaw: baseYaw, phase: i * Math.PI });
    });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6),
      getMat('hospitalBeacon', 0xff6b5b, { emissive: 0xd92f22 }));
    beacon.position.set(0, 10.4, -13); g.add(beacon);

    // Parking apron, marked bays and a few waiting cars. Keep the central
    // 10 m entrance corridor from HOSPITAL ACCESS ROAD (local x -5..5) clear:
    // omit the stall lines crossing it and park the cars in side stalls.
    servicePad(g, q.w - 9, 13, 0x4b4f4f, 0.08).position.z = 14;
    for (let x = -21; x <= 21; x += 4.2) {
      if (Math.abs(x) < 6) continue;
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 10), getMat('hospitalLine', 0xf0eee2));
      line.rotation.x = -Math.PI / 2; line.position.set(x, 0.11, 14); g.add(line);
    }
    [-14.7, -10.5, 10.5].forEach(function (x, i) {
      const car = CC.VehicleFactory.build(rng() < 0.25 ? 'truck' : 'car',
        [0xd9d6c9, 0x7d9ab5, 0xc67d6a][i]);
      car.group.position.set(x, 0.13, 13 + (i % 2 ? 2.6 : -2.6));
      car.group.rotation.y = Math.PI + (rng() - 0.5) * 0.06;
      g.add(registerStaticCar(car.group));
      Details.parkedVehicles++;
    });
    // Ambulance by the emergency door: a downloaded step van with the original
    // X-forward placement, plus explicit medical livery and its roof lightbar.
    const ambulance = new THREE.Group();
    ambulance.name = 'HOSPITAL_AMBULANCE';
    ambulance.position.set(17, 0, 16);
    const ambulancePivot = new THREE.Group();
    ambulancePivot.rotation.y = Math.PI / 2;
    ambulance.add(ambulancePivot);
    const ambulanceModel = attachStaticCarModel(ambulancePivot, 'itch_gg_stepvan',
      { width: 3.1, height: 3.1, length: 6 });
    if (!ambulanceModel) {
      ambulance.remove(ambulancePivot);
      ambulance.add(box(6, 3.1, 3.1, getMat('ambulanceWhite', 0xf1f1ea), 0, 1.65, 0));
      ambulance.add(box(6.1, 0.55, 3.2, red, 0, 1.2, 0));
      ambulance.add(box(2.2, 1.5, 0.12, glass, 2.1, 2.3, 1.6));
      [-2, 2].forEach(function (x) {
        [-1.5, 1.5].forEach(function (z) {
          const wheel = new THREE.Mesh(new THREE.SphereGeometry(0.62, 8, 6), getMat('ambulanceTyre', 0x2d3133));
          wheel.position.set(x, 0.55, z); ambulance.add(wheel);
        });
      });
    } else {
      [-1, 1].forEach(function (side) {
        ambulance.add(box(5.95, 0.34, 0.06, red, 0, 1.25, side * 1.58));
      });
    }
    [-1, 1].forEach(function (side) {
      ambulance.add(box(0.95, 0.2, 0.07, red, -0.65, 2.15, side * 1.6));
      ambulance.add(box(0.2, 0.95, 0.07, red, -0.65, 2.15, side * 1.6));
    });
    ambulance.add(box(1.6, 0.4, 1.6,
      getMat('ambulanceLight', 0x5fc7ff, { emissive: 0x2a88c9 }), -0.8, 3.4, 0));
    g.add(ambulance);
    serviceObstacle(site, 0, -7, 23);
    serviceObstacle(site, 26, -6, 8);
    serviceObstacle(site, 17, 16, 4);
    Details.hospital = true;
    serviceDone(site);
  }

  function policePatrolCar(x, z, yaw) {
    const car = CC.VehicleFactory.build('car', 0xf3f4f0, 'police');
    const extraLivery = !(car.modelAdapter && car.modelAdapter.attached);
    const blue = getMat('policeBlue', 0x244f8c);
    const dark = getMat('policeDark', 0x222a32);
    const red = getMat('policeRed', 0xd93c34, { emissive: 0x8a1712 });
    const lightBlue = getMat('policeLightBlue', 0x3e8fe0, { emissive: 0x1b5ea8 });
    // Door stripe and roof light bar make the fallback procedural car read as
    // a patrol unit. The GLB police model already carries its own livery and
    // roof light bar, so those boxes would float above it.
    if (extraLivery) {
      [-1.1, 1.1].forEach(function (sx) {
        car.group.add(box(0.09, 0.55, 3.4, blue, sx, 1.05, 0));
      });
      car.group.add(box(1.9, 0.18, 0.55, dark, 0, 2.05, -0.2));
      car.group.add(box(0.82, 0.24, 0.5, red, -0.48, 2.22, -0.2));
      car.group.add(box(0.82, 0.24, 0.5, lightBlue, 0.48, 2.22, -0.2));
    }
    car.group.position.set(x, 0.13, z);
    car.group.rotation.y = yaw;
    return registerStaticCar(car.group);
  }

  function buildPoliceStation() {
    const site = serviceSite('police');
    if (!site) return;
    const g = site.g, q = site.q;
    // Rotate the whole site so its entrance and parking apron face the road
    // south of the zone, while the shared fence still gates the +z side.
    g.rotation.y = Math.PI;
    servicePad(g, q.w - 4, q.h - 4, 0xb7bbb6, 0.06);
    // The north-side gate gap sits at world x=213.73 (the new entrance road);
    // local x is mirrored by the 180-degree site rotation.
    const hw = (q.w - 4) * 0.5;
    const gateT = ((q.x - 213.73) + hw) / (2 * hw);
    const policeFenceColliders = buildAirportChainLinkFence(g, site, {
      height: 3.05, topRailY: 2.98, coilY: 3.55, postHeight: 3.35,
      colliderHeight: 3.9, obstacleType: 'police_fence',
      colliderKey: 'policeFenceColliders', skipStats: true,
      gateT: gateT, gateHalf: 7
    });
    Details.policeFenceColliders = policeFenceColliders;

    // Supplied low-poly station fitted to the previous 31 x 16 m footprint.
    if (CC.AssetLoader && CC.AssetLoader.models.police_station) {
      const record = CC.AssetLoader.models.police_station;
      const b = record.bounds;
      const model = CC.AssetLoader.buildModel('police_station', { scale: 1, wheels: false });
      model.name = 'LowPolyPoliceStation';
      model.scale.set(31 / (b.max[0] - b.min[0]), 8.5 / (b.max[1] - b.min[1]), 16 / (b.max[2] - b.min[2]));
      model.position.x -= (b.min[0] + b.max[0]) * 0.5 * model.scale.x;
      model.position.z -= (b.min[2] + b.max[2]) * 0.5 * model.scale.z;
      g.add(model);
      Details.policeStationModel = model;
    }
    // Small emergency beacon above the dispatch entrance; no rooftop text sign.
    const entryLight = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6),
      getMat('policeBadgeRed', 0xd0453c, { emissive: 0x721b16 }));
    entryLight.position.set(0, 5.9, 1.6);
    g.add(entryLight);

    // Parking apron and two marked patrol cars facing out toward the gate.
    // Extend the apron slightly to the fence line so the new north entrance
    // road meets it without a gap.
    servicePad(g, q.w - 9, 13.7, 0x4c5254, 0.08).position.z = 13.35;
    for (let x = -18; x <= 18; x += 4.5) {
      const worldLineX = q.x - x;
      // Clear the parking bay lines where the entrance road crosses the lot.
      if (Math.abs(worldLineX - 213.73) < 5.6) continue;
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 10),
        getMat('policeLotLine', 0xf0eee2));
      line.rotation.x = -Math.PI / 2;
      line.position.set(x, 0.11, 13);
      g.add(line);
    }
    g.add(policePatrolCar(-2.25, 14, 0));
    g.add(policePatrolCar(8, 14, Math.PI));
    Details.parkedVehicles += 2;

    // The north fence gate now opens onto the dedicated POLICE STATION ROAD
    // (a real paved road def perpendicular to Main Street Extension). The old
    // long painted asphalt driveway that ran south across town to South Cross
    // was a stray black-pavement artifact, so it is no longer built here.
    const gateZ = q.z - (q.h - 4) * 0.5;
    const entranceX = 213.73;
    Details.policeDriveway = {
      from: { x: entranceX, z: -0.14 },
      to: { x: entranceX, z: gateZ },
      gateZ: gateZ, width: 9,
      roadWidth: 13,
      roadName: 'POLICE STATION ROAD'
    };

    const policeGateArm = new THREE.Group();
    policeGateArm.position.set(q.x - 213.73, 0, (q.h - 4) * 0.5 - 2);
    policeGateArm.add(box(14, 0.2, 0.24, getMat('policeGateArm', 0xe6e2cf), 7, 1.3, 0));
    for (let i = 0; i < 7; i++) {
      policeGateArm.add(box(0.9, 0.24, 0.28, getMat('policeGateStripe', 0xcf3b2f), 1 + i * 2, 1.3, 0));
    }
    g.add(policeGateArm);
    Details.policeGateArm = policeGateArm;

    // Group is flipped, so local z = -7 maps to world z = q.z + 7.
    serviceObstacle(site, 0, 7, 18);
    Details.policeStation = true;
    Details.policeCars = 2;
    serviceDone(site);
  }

  function boatyardRackBoat(color) {
    const b = new THREE.Group();
    const hull = getMat('rackHull' + color, color);
    b.add(box(2.0, 0.55, 5.2, hull, 0, 0.4, 0));
    const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 1.0, 1.6, 4), hull);
    bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 0.4, 2.9); b.add(bow);
    b.add(box(1.5, 0.45, 1.5, getMat('rackCabin', 0xf1ede0), 0, 0.9, -0.7));
    b.add(box(1.7, 0.12, 4.4, getMat('rackDeck', 0xd7c59e), 0, 0.72, 0));
    attachSketchfabProp(b, 'boat', { seed: 'rackBoat' });
    return b;
  }

  function buildBoatyard() {
    const site = serviceSite('boatyard');
    if (!site) return;
    const g = site.g, q = site.q;
    // Only the dry yard gets a pad; the west edge stays as open water for the lift.
    servicePad(g, 32, q.h - 4, 0xa9a59a, 0.06).position.x = 4;
    const fence = getMat('boatyardFence', 0xa9afa7);
    function fenceRunLocal(ax, az, bx, bz) {
      if (CC.FenceSystem && CC.FenceSystem.buildWoodRun) {
        CC.FenceSystem.buildWoodRun(g, ax, az, bx, bz, 0, fence, 1.7, 2.6, null);
        return;
      }
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const yaw = Math.atan2(-(bz - az), bx - ax);
      const n = Math.max(2, Math.ceil(len / 2.6));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        g.add(box(0.14, 1.7, 0.14, fence, U.lerp(ax, bx, t), 0.85, U.lerp(az, bz, t)));
      }
      [0.55, 1.35].forEach(function (ry) {
        const rail = box(len, 0.1, 0.1, fence, (ax + bx) * 0.5, ry, (az + bz) * 0.5);
        rail.rotation.y = yaw; g.add(rail);
      });
    }
    fenceRunLocal(-12, -28, 20, -28);
    fenceRunLocal(-12, 28, 20, 28);
    fenceRunLocal(20, -28, 20, 28);
    fenceRunLocal(-12, -28, -12, -8);
    fenceRunLocal(-12, 8, -12, 28);

    const steel = getMat('boatyardSteel', 0x6d7b80);
    const concrete = getMat('boatyardConcrete', 0x9b9d97);
    const sling = getMat('boatyardSling', 0xe0b64e);
    // Slipway slopes down to the sheltered west shore.
    const ramp = box(19, 0.5, 15, concrete, -21, -0.45, 0);
    ramp.rotation.z = 0.13; g.add(ramp);
    [-7.7, 7.7].forEach(function (z) {
      const curb = box(19, 0.7, 0.7, concrete, -21, 0.1, z);
      curb.rotation.z = 0.13; g.add(curb);
      beamBetween(g, -30, -1.7, z, -9, 1.0, z, 0.3, steel);
    });
    // Travel lift: rails, legs, top bridge and a boat held in slings.
    beamBetween(g, -21, 3.8, -7.4, -21, 3.8, 7.4, 0.5, steel);
    [-7.4, 7.4].forEach(function (z) {
      beamBetween(g, -21, 0.7, z, -21, 5.6, z, 0.5, steel);
      [-1.2, 1.2].forEach(function (dx) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.3, 10), steel);
        wheel.rotation.z = Math.PI / 2; wheel.position.set(-21 + dx, 0.55, z); g.add(wheel);
      });
    });
    beamBetween(g, -21, 3.6, -6, -21, 1.8, -6, 0.1, sling);
    beamBetween(g, -21, 3.6, 6, -21, 1.8, 6, 0.1, sling);
    beamBetween(g, -21, 1.9, -6, -21, 1.9, 6, 0.18, sling);
    const lifted = boatyardRackBoat(0x2f7f93);
    lifted.position.set(-21, 1.2, 0); lifted.rotation.y = Math.PI / 2; g.add(lifted);

    // Dry-stack racks: four bays, four rows and three tiers of boats.
    const colors = [0xe8e5dc, 0x4b8fb5, 0xd97c68, 0xe8b44f, 0x7fb08b, 0xb9d0d8];
    const rack = getMat('boatyardRack', 0x8e9894);
    let boats = 0;
    for (let row = 0; row < 4; row++) {
      const cz = -18 + row * 11;
      for (let bay = 0; bay < 4; bay++) {
        const cx = -4 + bay * 6.6;
        [-2.7, 2.7].forEach(function (dx) {
          [-3.2, 3.2].forEach(function (dz) {
            g.add(box(0.22, 8.4, 0.22, rack, cx + dx, 4.2, cz + dz));
          });
        });
        for (let level = 0; level < 3; level++) {
          const y = 0.8 + level * 2.6;
          [-3.2, 3.2].forEach(function (dz) {
            g.add(box(5.8, 0.22, 0.3, rack, cx, y, cz + dz));
          });
          g.add(box(5.8, 0.18, 6.8, rack, cx, y - 0.12, cz));
          const boat = boatyardRackBoat(colors[(row * 4 + bay + level) % colors.length]);
          boat.position.set(cx, y + 0.2, cz);
          boat.scale.setScalar(0.88);
          g.add(boat);
          boats++;
        }
        serviceObstacle(site, cx, cz, 3.2);
      }
    }
    // Yard office and a small parts shed.
    const P = CC.PSXBuildings || null;
    if (P) {
      const office = new THREE.Group();
      office.position.set(12, 0, 21);
      office.add(box(14, 5.4, 9, P.wallMaterial('corrugated', 0xd8d3c1), 0, 2.7, 0));
      office.add(box(15, 0.5, 10, P.roofMaterial('tin', 0x4f6f7a), 0, 5.65, 0));
      g.add(office);
      P.decorateIndustrial(office, {
        name: 'HARBOR BOATYARD', sub: 'SALES & SERVICE', w: 14, h: 5.4, d: 9,
        x: 0, z: 0, front: 4.5 + 0.02, bays: 1, trim: 0xb9b8ac,
        doorColor: 0x9fb0b4, roofY: 5.9, signW: 12.4, signY: 6.9,
        signBg: '#22577a', signFg: '#ffffff', noDumpster: true
      });
      const shed = new THREE.Group();
      shed.position.set(-5, 0, 21);
      shed.add(box(6, 3.2, 6, P.wallMaterial('cinder', 0xb0a99a), 0, 1.6, 0));
      g.add(shed);
      P.decorateIndustrial(shed, {
        w: 6, h: 3.2, d: 6, x: 0, z: 0, front: 3.0 + 0.02, bays: 1,
        trim: 0xb0aa9c, doorColor: 0x9ca7a6, roofY: 3.2,
        noDumpster: true, roofClutter: false
      });
    } else {
      g.add(box(14, 5.4, 9, getMat('boatyardOffice', 0xd8d3c1), 12, 2.7, 21));
      g.add(box(15, 0.5, 10, getMat('boatyardOfficeRoof', 0x4f6f7a), 12, 5.65, 21));
      addShopSign(g, 'HARBOR BOATYARD', 13, 2.6, 0x22577a, 0xffffff, 12, 6.9, 25.6, 0);
      g.add(box(6, 3.2, 6, getMat('boatyardShed', 0xb0a99a), -5, 1.6, 21));
    }
    serviceObstacle(site, -21, 0, 6);
    serviceObstacle(site, 12, 21, 8);
    Details.boatyard = true;
    Details.boatyardLift = true;
    Details.boatyardBoats = boats + 1;
    serviceDone(site);
  }

  function dogParkDog(coat) {
    const d = new THREE.Group();
    const fur = getMat('dogFur' + coat, coat);
    const dark = getMat('dogNose', 0x2d3133);
    d.add(box(0.95, 0.65, 1.8, fur, 0, 0.78, 0));
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 10, 8), fur);
    head.position.set(0, 1.25, 1.05); d.add(head);
    d.add(box(0.42, 0.3, 0.45, dark, 0, 1.15, 1.48));
    [-0.32, 0.32].forEach(function (x) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.45, 5), fur);
      ear.position.set(x, 1.65, 1.0); ear.rotation.z = x < 0 ? 0.25 : -0.25; d.add(ear);
    });
    [-0.32, 0.32].forEach(function (x) {
      [-0.6, 0.6].forEach(function (z) {
        d.add(box(0.22, 0.62, 0.24, fur, x, 0.32, z));
      });
    });
    const tail = new THREE.Group();
    tail.position.set(0, 1.0, -0.9);
    tail.add(box(0.18, 0.18, 0.95, fur, 0, 0.22, -0.4));
    tail.rotation.x = -0.45; d.add(tail);
    d.userData.tail = tail;
    return d;
  }

  function dogParkChainLinkGate(group, cx, cz, width, opts) {
    opts = opts || {};
    const gateH = opts.height || 2.36;
    const steel = getMat('dogParkGateSteel', 0x9aa3a4, { flatShading: true });
    const gate = new THREE.Group();
    gate.name = 'DogParkChainLinkGate';
    gate.position.set(cx, 0.05, cz);
    const leafCount = opts.leaves || 1;
    const leafW = width / leafCount;
    const chainTex = airportChainLinkTexture().clone();
    chainTex.wrapS = chainTex.wrapT = THREE.RepeatWrapping;
    chainTex.repeat.set(Math.max(1, leafW / 1.15), Math.max(1, gateH / 1.15));
    chainTex.needsUpdate = true;
    const meshMat = new THREE.MeshLambertMaterial({
      map: chainTex, transparent: true, alphaTest: 0.45,
      side: THREE.DoubleSide, depthWrite: false, color: 0xffffff
    });
    meshMat.name = 'dogParkGateChainLink';
    function makeLeaf(hingeX, dir) {
      const leaf = new THREE.Group();
      leaf.position.set(hingeX, 0, 0);
      const stileGeo = new THREE.BoxGeometry(0.065, gateH, 0.065);
      [0, dir * leafW].forEach(function (x) {
        const stile = new THREE.Mesh(stileGeo, steel);
        stile.position.set(x, gateH * 0.5, 0);
        stile.castShadow = true;
        leaf.add(stile);
      });
      [0.05, gateH - 0.05].forEach(function (y) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.065, 0.065), steel);
        rail.position.set(dir * leafW * 0.5, y, 0);
        rail.castShadow = true;
        leaf.add(rail);
      });
      const midRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.048, 0.048), steel);
      midRail.position.set(dir * leafW * 0.5, gateH * 0.5, 0);
      leaf.add(midRail);
      const diagLen = Math.hypot(leafW, gateH - 0.12);
      const diag = new THREE.Mesh(new THREE.BoxGeometry(diagLen, 0.044, 0.044), steel);
      diag.position.set(dir * leafW * 0.5, gateH * 0.5, 0.018);
      diag.rotation.z = dir * -Math.atan2(gateH - 0.12, leafW);
      leaf.add(diag);
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.max(0.1, leafW - 0.10), gateH - 0.16), meshMat
      );
      mesh.position.set(dir * leafW * 0.5, gateH * 0.5, 0);
      mesh.renderOrder = 2;
      leaf.add(mesh);
      [0.45, gateH - 0.45].forEach(function (hy) {
        const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.10), steel);
        hinge.position.set(0, hy, 0.02);
        leaf.add(hinge);
      });
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.16, 0.09), steel);
      latch.position.set(dir * (leafW - 0.01), gateH * 0.52, 0.03);
      leaf.add(latch);
      return leaf;
    }
    if (leafCount === 2) {
      gate.add(makeLeaf(-width * 0.5, 1));
      gate.add(makeLeaf(width * 0.5, -1));
    } else {
      gate.add(makeLeaf(-width * 0.5, 1));
    }
    group.add(gate);
    return gate;
  }

  function buildDogPark() {
    const site = serviceSite('dogpark');
    if (!site) return;
    const g = site.g, q = site.q;
    servicePad(g, q.w - 3, q.h - 3, 0x9fc083, 0.06);
    const hw = q.w * 0.5 - 2, hd = q.h * 0.5 - 2;
    // 8 ft (2.44 m) galvanized chain-link perimeter with a central gate under
    // the main sign and one separate gate for each dog side beside it.
    buildAirportChainLinkFence(g, site, {
      height: 2.44, topRailY: 2.39, postHeight: 2.52,
      colliderHeight: 2.55, razorWire: false, skipStats: true,
      obstacleType: 'dogpark_fence', colliderKey: 'dogParkFenceColliders',
      gates: [
        { x: 0, half: 2.1 },
        { x: -12, half: 1.6 },
        { x: 12, half: 1.6 }
      ],
      extraRuns: [{ ax: 0, az: -hd, bx: 0, bz: hd - 4 }]
    });
    Details.dogParkFenceHeight = 2.44;
    const centralGate = dogParkChainLinkGate(g, 0, hd, 4.2, { leaves: 2 });
    const smallGate = dogParkChainLinkGate(g, -12, hd, 3.2, { leaves: 1 });
    const largeGate = dogParkChainLinkGate(g, 12, hd, 3.2, { leaves: 1 });
    // Procedural Salty Paws Dog Park sign replaces the old flat text sign.
    const signX = site.q.x, signZ = site.q.z + hd + 0.3;
    let signY = site.g.position.y;
    if (typeof CC.heightAt === 'function') {
      const h = CC.heightAt(signX, signZ);
      if (isFinite(h)) signY = h;
    }
    const saltySign = CC.createSaltyPawsSign
      ? CC.createSaltyPawsSign(signX, signY, signZ, 0)
      : null;
    if (saltySign) {
      sceneAdd(saltySign);
      Details.saltyPawsSign = saltySign;
    } else {
      addShopSign(g, 'SALTY PAWS / DOG PARK', 14, 3.2, 0x2f6b45, 0xffffff, 0, 3.5, hd + 0.3, 0);
    }
    // The SMALL DOGS / LARGE DOGS signs live on the gates either side of the
    // central entrance instead of the old back-fence flat signs.
    if (CC.createSaltyPawsGateSign) {
      const smallSign = CC.createSaltyPawsGateSign('SMALL DOGS');
      smallSign.position.set(0, 1.78, 0.055);
      smallGate.add(smallSign);
      const largeSign = CC.createSaltyPawsGateSign('LARGE DOGS');
      largeSign.position.set(0, 1.78, 0.055);
      largeGate.add(largeSign);
      Details.dogParkGateSigns = [smallSign, largeSign];
    } else {
      addShopSign(g, 'SMALL DOGS', 2.9, 1.2, 0x2f6b45, 0xffffff, -12, 1.78, hd + 0.08, 0);
      addShopSign(g, 'LARGE DOGS', 2.9, 1.2, 0x2f6b45, 0xffffff, 12, 1.78, hd + 0.08, 0);
    }
    Details.dogParkGates = { central: centralGate, small: smallGate, large: largeGate };

    // Houses, water bowls and benches in both runs.
    [-12, 12].forEach(function (x) {
      const house = new THREE.Group();
      house.position.set(x, 0, -10);
      house.add(box(3.2, 2.2, 3.0, getMat('dogHouse', 0xb18658), 0, 1.1, 0));
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.5, 1.5, 4), getMat('dogHouseRoof', 0x7c4f38));
      roof.rotation.y = Math.PI / 4; roof.position.y = 2.9; house.add(roof);
      g.add(house);
      g.add(cylinder(0.55, 0.62, 0.35, 10, getMat('dogBowl', 0x5fa9c4), x + 5, 0.2, 4));
      g.add(box(4, 0.22, 1.1, getMat('dogBench', 0xa98052), x - 5, 0.85, 8));
      g.add(box(4, 0.7, 0.18, getMat('dogBench', 0xa98052), x - 5, 1.2, 8.5));
      serviceObstacle(site, x, -10, 2.6);
    });
    // Agility tunnel, hurdles and a seesaw.
    const tunnel = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.28, 6, 14, Math.PI),
      getMat('dogTunnel', 0x4b8fb5, { side: THREE.DoubleSide }));
    tunnel.position.set(-10, 0, 6); g.add(tunnel);
    [8, 16].forEach(function (x) {
      g.add(box(5.5, 0.22, 0.5, getMat('dogHurdle', 0xe0b64e), x, 1.1, 2));
      [-2.6, 2.6].forEach(function (dz) {
        g.add(box(0.18, 1.1, 0.18, getMat('dogHurdle', 0xe0b64e), x + dz, 0.55, 2));
      });
    });
    const seesaw = box(6.5, 0.28, 0.9, getMat('dogSeesaw', 0xd9d3c1), 10, 0.95, -2);
    seesaw.rotation.z = 0.08; g.add(seesaw);
    g.add(box(0.6, 0.7, 1.2, getMat('dogSeesawBase', 0x8a8d86), 10, 0.35, -2));

    Details.dogParkDogs = Details.dogParkDogs || [];
    [[-15, 0, 0xb58257], [-8, 10, 0xe0d6c4], [10, -2, 0x4c4642], [17, 9, 0xd9b45f]].forEach(function (d, i) {
      const dog = dogParkDog(d[2]);
      dog.position.set(d[0], 0, d[1]);
      dog.rotation.y = i * 1.4 + 0.4;
      g.add(dog);
      Details.dogParkDogs.push({ group: dog, tail: dog.userData.tail, phase: rng() * 6.28, baseY: 0 });
    });
    Details.dogPark = true;
    serviceDone(site);
  }

  function buildPowerStation() {
    const site = serviceSite('powerStation');
    if (!site) return;
    const g = site.g, q = site.q;
    servicePad(g, q.w - 4, q.h - 4, 0x9ca19b, 0.06);
    const fenceColliders = buildAirportChainLinkFence(g, site, {
      height: 3.05, topRailY: 2.98, coilY: 3.55, postHeight: 3.35,
      colliderHeight: 3.9, obstacleType: 'power_station_fence',
      colliderKey: 'powerStationFenceColliders', skipStats: true,
      gateT: 0.5, gateHalf: 6
    });
    Details.powerStationFenceColliders = fenceColliders;
    const steel = getMat('powerSteel', 0x8b9294);
    const concrete = getMat('powerConcrete', 0xa7aaa3);
    const copper = getMat('powerCopper', 0xb87345);
    const porcelain = getMat('powerPorcelain', 0xe2dfd2);
    const wireMat = getMat('powerWire', 0x3b4245);

    // Two rows of large transformer banks with cooling fins and porcelain
    // bushings: the original row at z=9 and a second row at z=-5.
    const transformerRows = [
      { z: 9, banks: [-24, -8, 8, 24] },
      { z: -5, banks: [-24, -8, 8, 24] }
    ];
    const unitTopXsByRow = {};
    function addTransformerBank(bx, bz) {
      g.add(box(12, 0.8, 9, concrete, bx, 0.4, bz));
      for (let i = -1; i <= 1; i++) {
        const x = bx + i * 3.4;
        g.add(cylinder(1.35, 1.35, 4.6, 14, steel, x, 3.1, bz));
        g.add(cylinder(1.45, 1.45, 0.35, 14, copper, x, 5.3, bz));
        for (let f = 0; f < 4; f++) {
          g.add(box(0.18, 3.2, 1.6, steel, x + 1.5, 3.0, bz - 2.5 + f * 1.7));
        }
        [0, 1, 2].forEach(function (j) {
          g.add(cylinder(0.3, 0.36, 1.5 - j * 0.25, 8, porcelain, x, 6.2 + j * 1.1, bz));
        });
        beamBetween(g, x, 7.4, bz, x, 8.6, bz, 0.12, copper);
      }
      serviceObstacle(site, bx, bz, 7);
    }
    transformerRows.forEach(function (row) {
      const tops = [];
      row.banks.forEach(function (bx) {
        addTransformerBank(bx, row.z);
        for (let i = -1; i <= 1; i++) tops.push(bx + i * 3.4);
      });
      tops.sort(function (a, b) { return a - b; });
      unitTopXsByRow[row.z] = tops;
    });

    function sagWire(ax, ay, az, bx, by, bz, sag, steps, wireMaterial, thickness) {
      let prev = null;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const p = {
          x: U.lerp(ax, bx, t),
          y: U.lerp(ay, by, t) - Math.sin(t * Math.PI) * sag,
          z: U.lerp(az, bz, t)
        };
        if (prev) beamBetween(g, prev.x, prev.y, prev.z, p.x, p.y, p.z, thickness || 0.06, wireMaterial || wireMat);
        prev = p;
      }
    }

    // Overhead bus conductors linking every transformer in each row.
    transformerRows.forEach(function (row) {
      const tops = unitTopXsByRow[row.z];
      for (let i = 0; i < tops.length - 1; i++) {
        sagWire(tops[i], 8.68, row.z, tops[i + 1], 8.68, row.z, 0.2, 3, copper, 0.075);
      }
    });
    // Cross-row jumpers tie the original transformer row into the new row.
    [-24, -8, 8, 24].forEach(function (x) {
      sagWire(x, 8.68, 9, x, 8.68, -5, 0.75, 7, wireMat, 0.065);
    });
    // Three-phase taps connect the new row to the high-tension lines on
    // the lattice towers (z=-13, -18 and -23 conductors).
    function highLineY(x, baseY) {
      const halfSpan = 30;
      const t = x <= 0 ? (x + halfSpan) / halfSpan : x / halfSpan;
      return baseY - 1.6 - Math.sin(U.clamp(t, 0, 1) * Math.PI) * 1.9;
    }
    [
      { x: -24, phaseZ: -13 },
      { x: -8, phaseZ: -18 },
      { x: 8, phaseZ: -23 }
    ].forEach(function (tap) {
      sagWire(tap.x, 8.68, -5, tap.x, highLineY(tap.x, 19.5), tap.phaseZ, 0.55, 10, wireMat, 0.07);
    });

    // Electrical arcs jumping between transformer bushings, casings and the
    // ground. Lines and glow sprites are animated by Details.updatePowerArcs.
    const arcGroup = new THREE.Group();
    arcGroup.name = 'PowerStationArcs';
    g.add(arcGroup);
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = glowCanvas.height = 64;
    const glowCtx = glowCanvas.getContext('2d');
    const glowGrad = glowCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
    glowGrad.addColorStop(0, 'rgba(255,255,255,1)');
    glowGrad.addColorStop(0.25, 'rgba(180,232,255,0.85)');
    glowGrad.addColorStop(0.55, 'rgba(90,180,255,0.35)');
    glowGrad.addColorStop(1, 'rgba(60,140,255,0)');
    glowCtx.fillStyle = glowGrad;
    glowCtx.fillRect(0, 0, 64, 64);
    const glowTex = new THREE.CanvasTexture(glowCanvas);
    const arcSpecs = [
      { x: -27.4, z: 9 }, { x: -8, z: 9 }, { x: 24, z: 9 },
      { x: -20.6, z: -5 }, { x: 8, z: -5 }, { x: 27.4, z: -5 }
    ];
    const arcEmitters = [];
    arcSpecs.forEach(function (spec, idx) {
      const sx = spec.x, sy = 8.95, sz = spec.z;
      const targets = [];
      (unitTopXsByRow[spec.z] || []).forEach(function (u) {
        if (Math.abs(u - sx) > 0.2 && Math.abs(u - sx) < 7.2) {
          targets.push({ x: u, y: 8.55, z: sz });
        }
      });
      targets.push({ x: sx + 1.35, y: 4.9, z: sz + 0.55 });
      targets.push({ x: sx + 1.9, y: 3.1, z: sz - 1.6 });
      targets.push({ x: sx + 2.2, y: 0.85, z: sz + 1.8 });
      targets.push({ x: sx - 2.1, y: 0.85, z: sz - 1.4 });
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((8 + 1) * 3), 3));
      const lineMat = new THREE.LineBasicMaterial({
        color: 0xd6f2ff, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false
      });
      const line = new THREE.Line(lineGeo, lineMat);
      line.frustumCulled = false;
      line.visible = false;
      line.renderOrder = 6;
      arcGroup.add(line);
      const glowMat = new THREE.SpriteMaterial({
        map: glowTex, color: 0x9fdcff, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false
      });
      const glow = new THREE.Sprite(glowMat);
      glow.visible = false;
      glow.renderOrder = 5;
      arcGroup.add(glow);
      arcEmitters.push({
        sx: sx, sy: sy, sz: sz, targets: targets, line: line, glow: glow,
        life: 0, duration: 0.2, timer: 0.15 + idx * 0.37 + Math.random() * 0.5,
        flicker: 0, target: targets[0]
      });
    });
    Details.powerArcState = {
      group: arcGroup, emitters: arcEmitters, x: q.x, z: q.z
    };

    function latticeTower(tx) {
      const tz = -18;
      [-2.2, 2.2].forEach(function (dx) {
        [-2.2, 2.2].forEach(function (dz) {
          beamBetween(g, tx + dx, 0, tz + dz, tx + dx * 0.28, 24, tz + dz * 0.28, 0.28, steel);
        });
      });
      [6, 12, 18, 24].forEach(function (y) {
        const s = 2.2 - y / 24 * 1.6;
        beamBetween(g, tx - s, y, tz - s, tx + s, y, tz - s, 0.12, steel);
        beamBetween(g, tx - s, y, tz + s, tx + s, y, tz + s, 0.12, steel);
        beamBetween(g, tx - s, y, tz - s, tx - s, y, tz + s, 0.12, steel);
        beamBetween(g, tx + s, y, tz - s, tx + s, y, tz + s, 0.12, steel);
      });
      [19.5, 23.5].forEach(function (y) {
        beamBetween(g, tx, y, tz - 7, tx, y, tz + 7, 0.32, steel);
        [-5, 0, 5].forEach(function (dz) {
          g.add(cylinder(0.14, 0.2, 1.4, 6, porcelain, tx, y - 0.9, tz + dz));
        });
      });
      serviceObstacle(site, tx, tz, 3.6);
    }
    [-30, 0, 30].forEach(latticeTower);
    function spanWires(x0, x1) {
      const tz = -18;
      [19.5, 23.5].forEach(function (y) {
        [-5, 0, 5].forEach(function (dz) {
          const steps = 12;
          for (let i = 0; i < steps; i++) {
            const t0 = i / steps, t1 = (i + 1) / steps;
            const sag = 1.9;
            const y0 = y - 1.6 - Math.sin(t0 * Math.PI) * sag;
            const y1 = y - 1.6 - Math.sin(t1 * Math.PI) * sag;
            beamBetween(g, U.lerp(x0, x1, t0), y0, tz + dz,
              U.lerp(x0, x1, t1), y1, tz + dz, 0.055, wireMat);
          }
        });
      });
    }
    spanWires(-30, 0);
    spanWires(0, 30);

    g.add(box(17, 5.2, 9, getMat('powerOffice', 0xd7d2c4), 0, 2.6, 24));
    g.add(box(18, 0.5, 10, concrete, 0, 5.45, 24));
    // Replace the old rooftop text with the supplied Dewk Energy artwork.
    addDewkCornerSign(g, 0, 28.7, 0, 5.45);
    Details.powerStationSign = Details.dewkEnergySigns[Details.dewkEnergySigns.length - 1];
    // Supplied freestanding warning sign; its transparent posts reach ground.
    const highVoltageTex = new THREE.TextureLoader().load(CC.HighVoltageSignTexture);
    if (THREE.SRGBColorSpace) highVoltageTex.colorSpace = THREE.SRGBColorSpace;
    highVoltageTex.magFilter = THREE.LinearFilter;
    highVoltageTex.minFilter = THREE.LinearMipmapLinearFilter;
    const highVoltageSign = new THREE.Mesh(new THREE.PlaneGeometry(5.31, 9.0),
      new THREE.MeshBasicMaterial({
        map: highVoltageTex, side: THREE.DoubleSide, transparent: true,
        alphaTest: 0.08, depthWrite: false
      }));
    highVoltageSign.name = 'HighVoltageWarningSign';
    highVoltageSign.position.set(-34, 4.5, 27);
    highVoltageSign.renderOrder = 3;
    g.add(highVoltageSign);
    Details.highVoltageSign = highVoltageSign;
    serviceObstacle(site, 0, 24, 10);
    const gateArm = new THREE.Group();
    gateArm.position.set(-6, 0, q.h * 0.5 - 2);
    gateArm.add(box(12, 0.2, 0.24, getMat('powerGateArm', 0xe6e2cf), 6, 1.3, 0));
    for (let i = 0; i < 6; i++) {
      gateArm.add(box(0.9, 0.24, 0.28, getMat('powerGateStripe', 0xcf3b2f), 1 + i * 2, 1.3, 0));
    }
    g.add(gateArm);
    Details.powerStationGateArm = gateArm;
    Details.powerStationGate = { x: q.x, z: q.z + q.h * 0.5 - 2, halfWidth: 6 };
    Details.powerStation = true;
    Details.powerTowers = 3;
    Details.powerTransformers = 24;
    serviceDone(site);
  }

  // Fenced missile battery on the eastern edge. Its rotating radar and
  // launcher head are driven by the air-defence controller in js/npcs.js.
  function buildAirDefense() {
    const site = serviceSite('airDefense');
    if (!site) return;
    const g = site.g, q = site.q;
    servicePad(g, q.w - 4, q.h - 4, 0x7a7e79, 0.06);
    const fenceColliders = buildAirportChainLinkFence(g, site, {
      height: 3.05, topRailY: 2.98, coilY: 3.55, postHeight: 3.35,
      colliderHeight: 3.9, obstacleType: 'air_defense_fence',
      colliderKey: 'airDefenseFenceColliders', skipStats: true,
      gateT: 0.5, gateHalf: 7
    });
    Details.airDefenseFenceColliders = fenceColliders;
    const olive = getMat('aaOlive', 0x59665a), dark = getMat('aaDark', 0x303835);
    const steel = getMat('aaSteel', 0x9aa29d);

    g.add(box(11, 4.2, 8, olive, -14, 2.1, -10));
    g.add(box(12, 0.45, 9, dark, -14, 4.4, -10));
    addShopSign(g, 'AIR DEFENSE', 10, 1.6, 0x2f3b34, 0xf0dc8a, -14, 5.1, -10, 0);
    g.add(box(3.2, 2.2, 0.12, getMat('aaScreen', 0x183b39, { emissive: 0x0d5c55 }), -14, 2.6, -5.92));

    const radarMast = new THREE.Group();
    radarMast.position.set(11, 7.5, -8);
    g.add(radarMast);
    beamBetween(g, 11, 0, -8, 11, 7.5, -8, 0.35, steel);
    const dishMat = mat(steel.color, { side: THREE.DoubleSide, flatShading: true });
    const dish = new THREE.Mesh(
      new THREE.SphereGeometry(5.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), dishMat);
    dish.rotation.x = -Math.PI / 2;
    dish.scale.set(1, 0.42, 1);
    radarMast.add(dish);
    radarMast.add(cylinder(0.16, 0.16, 2.4, 6, steel, 0, 0, -1.4).rotateX(Math.PI / 2));
    const feed = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6),
      getMat('aaFeed', 0xd8c46a, { emissive: 0x6a5418 }));
    feed.position.z = -2.6;
    radarMast.add(feed);

    // The supplied BM-27 sits in the south-west corner, about 34 m from the
    // V2 TEL at local (14.2, 8.19), rather than beside it at the old (6, 9).
    const launcher = new THREE.Group();
    launcher.name = 'AirDefenseUraganMount';
    launcher.position.set(-18, 0, 16);
    g.add(launcher);
    let uragan = null;
    const uraganRecord = CC.AssetLoader && CC.AssetLoader.models && CC.AssetLoader.models.uragan;
    if (uraganRecord && uraganRecord.bounds) {
      const b = uraganRecord.bounds;
      const raw = CC.AssetLoader.buildModel('uragan', { scale: 1, wheels: false });
      raw.position.x = -(b.min[0] + b.max[0]) * 0.5;
      raw.position.z = -(b.min[2] + b.max[2]) * 0.5;
      uragan = new THREE.Group();
      uragan.name = 'SuppliedBM27Uragan';
      uragan.add(raw);
      uragan.scale.setScalar(10.4 / (b.max[2] - b.min[2]));
      launcher.add(uragan);
      Details.uraganModel = uragan;
    }
    // AirDefenseBattery retains its original aiming/muzzle interface. The
    // truck stays grounded while this invisible launch anchor tracks targets.
    const head = new THREE.Group();
    head.position.y = 2.1;
    launcher.add(head);
    const muzzleMat = new THREE.MeshBasicMaterial({
      color: 0xffd27a, transparent: true, opacity: 0
    });
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.75, 8, 6), muzzleMat);
    muzzle.position.set(0, 0.4, 4.2);
    head.add(muzzle);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff4b3c });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), beaconMat);
    beacon.position.set(-14, 4.8, -10);
    g.add(beacon);

    const gateArm = new THREE.Group();
    gateArm.position.set(-7, 0, q.h * 0.5 - 2);
    gateArm.add(box(14, 0.2, 0.24, getMat('aaGateArm', 0xe6e2cf), 7, 1.3, 0));
    for (let i = 0; i < 7; i++) {
      gateArm.add(box(0.9, 0.24, 0.28, getMat('aaGateStripe', 0xcf3b2f), 1 + i * 2, 1.3, 0));
    }
    g.add(gateArm);
    Details.airDefenseGateArm = gateArm;
    Details.airDefenseGate = { x: q.x, z: q.z + q.h * 0.5 - 2, halfWidth: 7 };

    serviceObstacle(site, -14, -10, 7);
    serviceObstacle(site, 11, -8, 3.5);
    serviceObstacle(site, -18, 16, 5.4);
    serviceDone(site);
    Details.airDefense = true;
    Details.aaLaunchers = 16;
    Details.uraganPosition = { x: q.x - 18, z: q.z + 16 };
    Details.aaVisuals = {
      radar: radarMast, launcher: head, launcherModel: uragan,
      muzzle: muzzleMat, muzzleMesh: muzzle, beacon: beaconMat,
      origin: new THREE.Vector3(q.x - 18, g.position.y, q.z + 16)
    };
  }

  // Blue-and-white big-box frontage. The sign is painted on a canvas so the
  // logo and lettering stay crisp without any external image files.
  function walmartSignTexture() {
    const key = 'walmart-sign';
    if (shopTexCache[key]) return shopTexCache[key];
    const c = document.createElement('canvas');
    c.width = 512; c.height = 160;
    const g = c.getContext('2d');
    g.fillStyle = '#0757a6'; g.fillRect(0, 0, 512, 160);
    g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.strokeRect(6, 6, 500, 148);
    g.strokeStyle = '#ffd414'; g.lineWidth = 15; g.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      g.beginPath();
      g.moveTo(76, 80);
      g.lineTo(76 + Math.cos(a) * 43, 80 + Math.sin(a) * 43);
      g.stroke();
    }
    g.fillStyle = '#ffffff'; g.textAlign = 'left'; g.textBaseline = 'middle';
    fitText(g, 'Wallmart', 138, 84, 350, 78);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    shopTexCache[key] = tex;
    return tex;
  }

  function walmartSign(group, w, h, x, y, z, yaw) {
    const walmartMat = new THREE.MeshBasicMaterial({ map: walmartSignTexture() });
    if (CC.blankBackSignMaterial) CC.blankBackSignMaterial(walmartMat);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, h), walmartMat);
    sign.position.set(x, y, z);
    sign.rotation.y = yaw || 0;
    group.add(sign);
    return sign;
  }

  // High-mounted parking section markers ("A1".."A5", "B1".."B5") shown on
  // the tall lot light posts so shoppers can find their row and zone.
  function walmartLotSignTexture(code) {
    const key = 'walmart-lot-' + code;
    if (shopTexCache[key]) return shopTexCache[key];
    const c = document.createElement('canvas');
    c.width = 256; c.height = 192;
    const g = c.getContext('2d');
    g.fillStyle = '#0757a6'; g.fillRect(0, 0, 256, 192);
    g.strokeStyle = '#ffd414'; g.lineWidth = 12; g.strokeRect(8, 8, 240, 176);
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 112px Arial, sans-serif';
    g.fillText(String(code), 128, 86);
    g.fillStyle = '#ffd414'; g.font = '700 24px Arial, sans-serif';
    g.fillText('PARKING', 128, 160);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    shopTexCache[key] = tex;
    return tex;
  }

  function buildWalmart() {
    const site = serviceSite('walmart');
    if (!site) return;
    const g = site.g, q = site.q;
    servicePad(g, q.w - 4, q.h - 4, 0x7c8386, 0.06);

    const blue = CC.PSXBuildings
      ? CC.PSXBuildings.wallMaterial('corrugated', 0x0b5ca8)
      : getMat('walmartBlue', 0x0b5ca8);
    const white = getMat('walmartWhite', 0xf5f8fb);
    const roof = CC.PSXBuildings
      ? CC.PSXBuildings.roofMaterial('concrete', 0x2b628f)
      : getMat('walmartRoof', 0x2b628f);
    const glass = getMat('walmartGlass', 0x9fc4d4, { emissive: 0x183440 });
    const yellow = getMat('walmartYellow', 0xffd414, { emissive: 0x6b4d00 });
    const dockDoor = getMat('walmartDockDoor', 0xb9c0c2);
    const roofUnit = getMat('walmartRoofUnit', 0x6d747a);
    const poleMat = getMat('walmartPole', 0x555d63);
    const camBodyMat = getMat('walmartCamBody', 0x272d33);
    const camTrimMat = getMat('walmartCamTrim', 0xd9dee2);
    const camLensMat = getMat('walmartCamLens', 0x0a1014);
    const camLedMat = new THREE.MeshBasicMaterial({ color: 0xff3322 });
    const lotSignBackMat = getMat('walmartLotSignBack', 0x172330);

    // Store shell: blue walls, white parapet/pilasters and a broad glass front.
    const bw = 74, bd = 30, bz = -27, bh = 11.5;
    const front = bz + bd * 0.5 + 0.08;
    g.add(box(bw, bh, bd, blue, 0, bh * 0.5, bz));
    g.add(box(bw + 1.2, 0.8, bd + 1.2, roof, 0, bh + 0.4, bz));
    g.add(box(bw + 0.6, 1.3, bd + 0.6, white, 0, bh - 1.2, bz));
    g.add(box(bw + 0.6, 0.5, bd + 0.6, white, 0, 0.4, bz));
    for (let x = -32; x <= 32; x += 8) {
      g.add(box(1.0, bh - 1.0, 0.8, white, x, bh * 0.5 - 0.2, front + 0.2));
    }
    for (let i = -7; i <= 7; i++) {
      if (i >= -1 && i <= 1) continue;
      g.add(box(4.2, 3.2, 0.18, glass, i * 4.8, 3.3, front + 0.18));
    }
    [-2.6, 2.6].forEach(function (x) {
      g.add(box(3.4, 4.3, 0.22, glass, x, 2.4, front + 0.3));
      g.add(box(0.16, 0.16, 0.16, yellow, x + 0.9, 2.1, front + 0.46));
    });
    g.add(box(bw + 1.5, 0.5, 3.2, white, 0, 5.1, front + 1.6));
    g.add(box(2.4, 0.34, 0.22, yellow, 0, 6.9, front + 0.45));
    // Canopy support posts, side-wall display windows, loading bays and
    // rooftop HVAC units break up the large blue shell into a real big-box
    // storefront rather than a plain blue box.
    [-17, -8.5, 8.5, 17].forEach(function (x) {
      g.add(box(0.42, 5.0, 0.42, white, x, 2.5, front + 2.85));
      g.add(box(0.62, 0.28, 0.62, yellow, x, 0.16, front + 2.85));
    });
    [-1, 1].forEach(function (side) {
      const wx = side * (bw * 0.5 + 0.07);
      [-12.5, -6.5, -0.5, 5.5, 10.5].forEach(function (dz) {
        g.add(box(0.18, 2.8, 4.6, glass, wx, 3.5, bz + dz));
        g.add(box(0.22, 0.22, 5.1, white, wx, 5.02, bz + dz));
        g.add(box(0.22, 0.22, 5.1, white, wx, 1.98, bz + dz));
      });
      g.add(box(0.22, 0.38, bd + 0.4, yellow, side * (bw * 0.5 + 0.08), 6.3, bz));
      g.add(box(0.65, bh - 0.5, 0.8, white, side * bw * 0.5, bh * 0.5 + 0.1, bz + bd * 0.5 + 0.25));
      g.add(box(0.65, bh - 0.5, 0.8, white, side * bw * 0.5, bh * 0.5 + 0.1, bz - bd * 0.5 - 0.25));
    });
    // Rear loading docks under the back wall sign.
    [-24, 0, 24].forEach(function (x) {
      const dz = bz - bd * 0.5 - 0.1;
      g.add(box(8.8, 5.2, 0.2, white, x, 2.8, dz));
      g.add(box(8.0, 4.5, 0.18, dockDoor, x, 2.55, dz - 0.06));
      g.add(box(8.4, 0.24, 0.2, yellow, x, 0.55, dz - 0.14));
      for (let k = 0; k < 4; k++) {
        g.add(box(7.6, 0.12, 0.12, getMat('walmartDockSlat', 0x8c9496), x, 1.0 + k * 0.9, dz - 0.16));
      }
    });
    g.add(box(bw + 0.4, 0.38, 0.24, yellow, 0, 6.3, bz - bd * 0.5 - 0.12));
    // Rooftop plant: HVAC boxes, fans and vent stacks.
    [[-22, -8, 8, 4.6, 2.2], [4, -4, 6.5, 4.0, 1.9], [24, -11, 7, 5.0, 2.0]].forEach(function (u) {
      g.add(box(u[2], u[4], u[3], roofUnit, u[0], bh + 0.85 + u[4] * 0.5, bz + u[1]));
      g.add(box(u[2] - 1.2, 0.18, u[3] - 1.0, getMat('walmartHvacTop', 0x3b4247), u[0], bh + 0.9 + u[4], bz + u[1]));
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.22, 10),
        getMat('walmartFan', 0x30363a));
      fan.position.set(u[0], bh + 1.06 + u[4], bz + u[1]);
      g.add(fan);
    });
    for (let i = 0; i < 5; i++) {
      g.add(cylinder(0.22, 0.28, 1.8, 6, roofUnit, -30 + i * 15, bh + 1.3, bz - 11));
    }
    walmartSign(g, 43, 5.6, 0, 9.0, front + 0.35, 0);
    walmartSign(g, 43, 5.6, 0, 9.0, bz - bd * 0.5 - 0.35, Math.PI);

    // Wide asphalt apron with two rows of painted parking bays.
    servicePad(g, q.w - 6, 58, 0x3a4044, 0.07).position.z = 16.5;
    const lineMat = getMat('walmartLine', 0xf2f5f0);
    const stalls = 22, stallW = 3.8, rowDepth = 18, rowW = stalls * stallW;
    [-1.5, 28.5].forEach(function (rowZ) {
      for (let i = 0; i <= stalls; i++) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.16, rowDepth), lineMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set((i - stalls * 0.5) * stallW, 0.09, rowZ);
        g.add(stripe);
      }
      [rowZ - rowDepth * 0.5, rowZ + rowDepth * 0.5].forEach(function (z) {
        const edge = new THREE.Mesh(new THREE.PlaneGeometry(rowW + 0.3, 0.16), lineMat);
        edge.rotation.x = -Math.PI / 2;
        edge.position.set(0, 0.09, z);
        g.add(edge);
      });
    });
    const carColors = [0xd9d6c9, 0x7d9ab5, 0xc67d6a, 0x9fb08b, 0xd6b45f, 0xe8e5dc];
    [[-4, -5], [4, -5], [8, 7], [-7, 7], [3, 25], [-8, 33]].forEach(function (p, i) {
      const car = CC.VehicleFactory.build(i % 4 === 0 ? 'truck' : 'car',
        carColors[i % carColors.length]);
      car.group.position.set(p[0], 0.1, p[1]);
      car.group.rotation.y = i % 2 ? Math.PI : 0;
      g.add(registerStaticCar(car.group));
      Details.parkedVehicles++;
    });

    Details.walmartSecurityCameras = 0;
    function addSecurityCamera(parent, x, y, z, tx, ty, tz) {
      const cam = new THREE.Group();
      cam.name = 'Wallmart security camera';
      cam.add(box(0.52, 0.3, 0.84, camTrimMat, 0, 0, 0));
      cam.add(box(0.6, 0.1, 0.94, camBodyMat, 0, 0.18, 0.02));
      cam.add(box(0.42, 0.2, 0.08, camBodyMat, 0, -0.02, 0.44));
      const lens = cylinder(0.1, 0.1, 0.14, 8, camLensMat, 0, -0.02, 0.5);
      lens.rotation.x = Math.PI / 2;
      cam.add(lens);
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.04, 5, 4), camLedMat);
      led.position.set(0.16, 0.09, 0.44);
      cam.add(led);
      // Bracket arm reaching back toward the pole/wall.
      cam.add(box(0.14, 0.14, 0.48, camBodyMat, 0, 0.24, -0.36));
      cam.add(box(0.24, 0.3, 0.09, camBodyMat, 0, 0.27, -0.57));
      cam.position.set(x, y, z);
      const dx = tx - x, dy = ty - y, dz = tz - z;
      const len = Math.hypot(dx, dy, dz) || 1;
      cam.rotation.order = 'YXZ';
      cam.rotation.y = Math.atan2(dx, dz);
      cam.rotation.x = -Math.asin(U.clamp(dy / len, -1, 1));
      parent.add(cam);
      Details.walmartSecurityCameras++;
      return cam;
    }
    function addPostSign(lamp, codeNegZ, codePosZ, y) {
      lamp.add(box(2.16, 1.6, 0.16, lotSignBackMat, 0, y, 0));
      function face(code, z, rotY) {
        const mat = new THREE.MeshBasicMaterial({ map: walmartLotSignTexture(code) });
        const board = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.45), mat);
        board.position.set(0, y, z);
        board.rotation.y = rotY;
        lamp.add(board);
      }
      face(codeNegZ, -0.09, Math.PI);
      face(codePosZ, 0.09, 0);
    }

    // Tall lot light posts with roof-level-ish heads, parking-zone signs and
    // downward-facing security cameras. Shared lamp materials brighten at night.
    Details.walmartLights.length = 0;
    function addLotLamp(x, z, codeNegZ, codePosZ) {
      const lamp = new THREE.Group();
      lamp.name = 'Wallmart light post ' + codeNegZ;
      lamp.add(cylinder(0.16, 0.25, 11.5, 8, poleMat, 0, 5.75, 0));
      lamp.add(box(0.62, 0.5, 0.62, poleMat, 0, 0.25, 0));
      lamp.add(box(3.0, 0.16, 0.16, poleMat, 0, 11.4, 0));
      lamp.add(box(2.9, 0.22, 0.86, white, 0, 11.52, 0));
      lamp.add(box(2.5, 0.14, 0.64, lampMat, 0, 11.34, 0));
      const glow = new THREE.Mesh(new THREE.SphereGeometry(1.5, 8, 6), lampGlowMat);
      glow.position.set(0, 11.15, 0);
      glow.scale.set(1.6, 0.5, 0.66);
      lamp.add(glow);
      const light = new THREE.PointLight(0xffe7b5, 0.08, 56, 2);
      light.position.set(0, 11.15, 0);
      lamp.add(light);
      Details.walmartLights.push(light);
      addPostSign(lamp, codeNegZ, codePosZ, 8.45);
      // Cameras look down over the front (A) and rear (B) parking rows.
      addSecurityCamera(lamp, 0, 6.8, -0.46, 0.35, 0.55, -7.6);
      addSecurityCamera(lamp, 0, 6.8, 0.46, -0.35, 0.55, 7.6);
      lamp.position.set(x, 0, z);
      g.add(lamp);
    }
    [
      { x: -36, z: 14, neg: 'A1', pos: 'B1' },
      { x: -18, z: 14, neg: 'A2', pos: 'B2' },
      { x: 0, z: 14, neg: 'A3', pos: 'B3' },
      { x: 18, z: 14, neg: 'A4', pos: 'B4' },
      { x: 36, z: 14, neg: 'A5', pos: 'B5' },
      // Rear posts sit slightly inboard so their B1/B5 boards clear the tall
      // roadside Wallmart pylon at the rear-left corner.
      { x: -28, z: 43, neg: 'B1', pos: 'B1' },
      { x: 28, z: 43, neg: 'B5', pos: 'B5' }
    ].forEach(function (spot) { addLotLamp(spot.x, spot.z, spot.neg, spot.pos); });

    // Security cameras on all four store corners at roof level, angled down.
    const roofCamY = bh - 0.35;
    const camX = bw * 0.5 + 0.5;
    const camFrontZ = bz + bd * 0.5 + 0.45;
    const camRearZ = bz - bd * 0.5 - 0.45;
    addSecurityCamera(g, -camX, roofCamY, camFrontZ, -30, 0.5, -1.5);
    addSecurityCamera(g, camX, roofCamY, camFrontZ, 30, 0.5, -1.5);
    addSecurityCamera(g, -camX, roofCamY, camRearZ, -33, 0.5, -47);
    addSecurityCamera(g, camX, roofCamY, camRearZ, 33, 0.5, -47);

    // Double-sided roadside pylon beside the entrance gap.
    beamBetween(g, -39, 0, 44, -39, 11, 44, 0.28, poleMat);
    walmartSign(g, 18, 4.8, -39, 9.2, 44.03, 0);
    walmartSign(g, 18, 4.8, -39, 9.2, 43.97, Math.PI);
    serviceObstacle(site, 0, bz, 39);
    serviceObstacle(site, -39, 44, 2.6);
    serviceDone(site);
    Details.walmart = true;
    Details.walmartStalls = stalls * 2;
    Details.walmartPoles = 7;
    Details.walmartLampCount = Details.walmartLights.length;
  }

  // The club, diner, motel bar and liquor store are the town's nightlife frontage.
  function collectNightlifeSpots() {
    Details.businessCrowdSpots.length = 0;
    Details.clubParkingSpots = Details.clubParkingSpots || [];
    Details.clubEntranceSpots = Details.clubEntranceSpots || [];
    Details.massageParkingSpots = Details.massageParkingSpots || [];
    Details.hotelParkingSpots.length = 0;
    Details.liquorParkingSpots = Details.liquorParkingSpots || [];
    const zones = (CC.ImageMap && CC.ImageMap.zones) || {};
    (Details.businessSites || []).forEach(function (b) {
      const fx = b.x + Math.sin(b.rot) * (b.fzFront + 3);
      const fz = b.z + Math.cos(b.rot) * (b.fzFront + 3);
      Details.businessCrowdSpots.push({ name: b.name, x: fx, z: fz, spread: 9 });
      if (!/GRILL|DINER|TAVERN|LOUNGE|MOTEL|BAR/i.test(b.name)) return;
      Details.nightlifeSpots.push({ name: b.name, x: fx, z: fz, spread: 9 });
    });
    // Driftwood Motel (and any other motel/hotel business site): place women
    // in the parking aisle between the two car rows, not just on the kerb.
    (Details.businessSites || []).forEach(function (b) {
      if (!/MOTEL|HOTEL/i.test(b.name || '')) return;
      const cos = Math.cos(b.rot), sin = Math.sin(b.rot);
      const lotZ = Math.max(6, (b.fzFront || 24) - 12);
      const halfX = Math.min(10, Math.max(6, (b.fx || 14) * 0.62));
      [-0.62, -0.2, 0.22, 0.62].forEach(function (t) {
        const lx = halfX * t, lz = lotZ + (t < 0 ? -0.3 : 0.3);
        Details.hotelParkingSpots.push({
          name: b.name,
          x: b.x + lx * cos + lz * sin,
          z: b.z - lx * sin + lz * cos,
          spread: 4.8
        });
      });
      // Every built motel/hotel business lot gets its own street lamp with
      // pole cameras, matching the No Tell Motel lot.
      if (serviceScene) {
        const edgeX = Math.max(8, (b.fx || 14) - 2.2);
        const lx = edgeX, lz = lotZ;
        const wx = b.x + lx * cos + lz * sin;
        const wz = b.z - lx * sin + lz * cos;
        // Arm points from the lot edge back toward the lot centre (local -X).
        const yaw = b.rot - Math.PI / 2;
        const targetLocal = function (tx, tz, yOff) {
          return {
            x: b.x + tx * cos + tz * sin,
            z: b.z - tx * sin + tz * cos,
            yOffset: yOff
          };
        };
        addParkingLotLamp(serviceScene, wx, wz, yaw, {
          name: b.name,
          height: 9.0, armLength: 2.8, lightDistance: 42,
          cameras: [
            targetLocal(0.5, lotZ, 1.2),
            targetLocal(-(halfX - 2), lotZ + 3.0, 1.2)
          ]
        });
      }
    });
    const liquor = zones.liquor;
    if (liquor) {
      const spot = { name: 'BAY LIQUOR', x: liquor.x, z: liquor.z + liquor.h * 0.5 + 5, spread: 7 };
      Details.nightlifeSpots.push(spot);
      Details.businessCrowdSpots.push(spot);
    }
    // Retail and service storefronts get smaller clusters too, so every
    // business frontage has people moving around it instead of empty pavement.
    const retailZones = ['nightclub', 'pawn', 'postOffice', 'massage', 'gunStore',
      'chinese', 'beaconSeafood', 'motel', 'gas', 'fastfood', 'realty'];
    retailZones.forEach(function (name) {
      const q = zones[name];
      if (!q) return;
      // Golden Dragon's lot ends at the River Port Loop. Keep its customers
      // inside the parking lot, clear of the loop carriageway and the access
      // driveway, so cars using the new traffic loop do not stop forever for
      // patrons standing in the road.
      if (name === 'chinese') {
        [-9, 9].forEach(function (dx) {
          Details.businessCrowdSpots.push({
            name: 'GOLDEN DRAGON',
            x: q.x + dx,
            z: q.z + q.h * 0.5 - 6,
            spread: 4
          });
        });
        return;
      }
      // The realty office faces south toward Main Street, unlike the +Z
      // storefronts, so its little crowd belongs on the road side of the lot.
      const frontZ = name === 'realty' ? q.z - q.h * 0.5 - 5 : q.z + q.h * 0.5 + 5;
      Details.businessCrowdSpots.push({
        name: name === 'nightclub' ? 'CORAL CLUB' : name,
        x: q.x + U.randRange(rng, -q.w * 0.18, q.w * 0.18),
        z: frontZ,
        spread: Math.max(5, Math.min(q.w, q.h) * 0.3)
      });
    });
  }

  /* ---------- river coast ---------- */
  function buildDukeEnergyParking() {
    // Parking lot east of Palm Boulevard at the old Riverbend Loop crossing,
    // in front of Dewk Energy. Entry-only gate faces Palm Blvd; single-lane
    // exit is Duke Lot Exit road.
    const cx = 334, cz = -92;
    const w = 56, d = 54;
    const g = new THREE.Group();
    g.position.set(cx, CC.heightAt(cx, cz), cz);
    const pad = box(w, 0.08, d, getMat('dukeLotPad', 0x7f8688), 0, 0.04, 0);
    pad.receiveShadow = true; pad.userData.paved = true; g.add(pad);

    const lineMat = getMat('dukeLotLine', 0xe7e2d5);
    const stallW = 3.3, stallD = 6.2, rows = 4, cols = 12;
    const startX = -((cols - 1) * stallW) * 0.5;
    const rowZ = [-18, -10.5, 8.5, 16];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = startX + c * stallW;
        const z = rowZ[r];
        // stall lines
        g.add(box(0.08, 0.02, stallD, lineMat, x - stallW * 0.5, 0.09, z));
        if (c === cols - 1) g.add(box(0.08, 0.02, stallD, lineMat, x + stallW * 0.5, 0.09, z));
      }
    }
    // Drive aisles markings
    [-14.25, 12.5].forEach(function (z) {
      g.add(box(w - 6, 0.02, 0.12, lineMat, 0, 0.09, z));
    });

    // Parked cars
    const carColors = [0xd9d6c9, 0x7d9ab5, 0xc67d6a, 0x9fb08b, 0xd6b45f, 0xe8e5dc, 0x8b4a4a, 0x5f7f9a];
    let parked = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (rng() < 0.08) continue;
        const x = startX + c * stallW;
        const z = rowZ[r] + (rng() < 0.5 ? -0.3 : 0.3);
        const faceSouth = r < 2;
        const car = CC.VehicleFactory.build(rng() < 0.15 ? 'truck' : 'car',
          carColors[Math.floor(rng() * carColors.length)]);
        car.group.position.set(x, 0.08, z);
        car.group.rotation.y = (faceSouth ? Math.PI : 0) + (rng() - 0.5) * 0.06;
        g.add(registerStaticCar(car.group));
        parked++;
      }
    }
    Details.parkedVehicles = (Details.parkedVehicles || 0) + parked;

    // Fence around lot with entry gap on west side and exit gap on north side.
    const fx = w * 0.5, fz = d * 0.5;
    const fenceMat = getMat('dukeFence', 0xcfd3cb);
    function fenceRun(ax, az, bx, bz, gapA, gapB) {
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const dx = (bx - ax) / len, dz = (bz - az) / len;
      const segs = [];
      if (gapA == null) segs.push([0, len]);
      else { if (gapA > 0.2) segs.push([0, gapA]); if (gapB < len - 0.2) segs.push([gapB, len]); }
      segs.forEach(function (seg) {
        if (seg[1] - seg[0] < 0.4) return;
        const ax2 = ax + dx * seg[0], az2 = az + dz * seg[0];
        const bx2 = ax + dx * seg[1], bz2 = az + dz * seg[1];
        if (CC.FenceSystem && CC.FenceSystem.buildWoodRun) {
          CC.FenceSystem.buildWoodRun(g, ax2, az2, bx2, bz2, 0, fenceMat, 1.8, 2.6, null);
          return;
        }
        const yaw = Math.atan2(-(bz2 - az2), bx2 - ax2);
        const sLen = Math.hypot(bx2 - ax2, bz2 - az2);
        const n = Math.max(2, Math.floor(sLen / 2.4));
        for (let i = 0; i <= n; i++) {
          const t = i / n;
          g.add(box(0.14, 1.8, 0.14, fenceMat, U.lerp(ax2, bx2, t), 0.9, U.lerp(az2, bz2, t)));
        }
        const mx = (ax2 + bx2) * 0.5, mz = (az2 + bz2) * 0.5;
        [0.65, 1.45].forEach(function (ry) {
          const rail = box(sLen, 0.1, 0.1, fenceMat, mx, ry, mz);
          rail.rotation.y = yaw; g.add(rail);
        });
      });
    }
    // west side: entry gate gap near middle (facing Palm Blvd)
    fenceRun(-fx, -fz, -fx, fz, d * 0.45, d * 0.45 + 8);
    fenceRun(fx, -fz, fx, fz); // east
    fenceRun(-fx, fz, fx, fz); // north
    fenceRun(-fx, -fz, fx, -fz, w * 0.72, w * 0.72 + 7); // south exit gap toward Duke Lot Exit

    // Entry gate system (entrance only) - boom arm on west gap
    const gateZ = -fz + d * 0.45 + 4;
    const gate = new THREE.Group();
    gate.position.set(-fx, 0, gateZ);
    const poleMat = getMat('dukeGatePole', 0x394447);
    gate.add(box(0.5, 3.8, 0.5, poleMat, 0, 1.9, -4));
    gate.add(box(0.5, 3.8, 0.5, poleMat, 0, 1.9, 4));
    const arm = box(8.2, 0.22, 0.5, getMat('dukeGateArm', 0xe9e5d9), 0, 3.2, 0);
    gate.add(arm);
    for (let i = 0; i < 5; i++) {
      gate.add(box(0.9, 0.24, 0.52, getMat('dukeGateStripe', 0xcf3b2f), -3 + i * 1.5, 3.2, 0));
    }
    const sign = box(3.2, 0.9, 0.12, getMat('dukeGateSign', 0x1f4f7a), 0, 4.5, -4);
    gate.add(sign);
    addShopSign(g, 'ENTRY ONLY', 5.5, 1.1, 0x1f4f7a, 0xffffff, -fx + 0.2, 4.5, gateZ - 4, Math.PI / 2);
    addShopSign(g, 'ENTRY ONLY', 5.5, 1.1, 0x1f4f7a, 0xffffff, -fx - 0.2, 4.5, gateZ - 4, -Math.PI / 2);
    // Gate arm stays down by default for visual? Entrance-only - keep it raised/open for entry
    arm.rotation.x = -Math.PI / 2.4;
    g.add(gate);

    // Exit sign
    addShopSign(g, 'EXIT ONLY', 4.8, 1.0, 0xb63b2b, 0xffffff, -fx + w * 0.72 + 3.5, 3.2, -fz + 0.2, 0);

    serviceScene.add(g);

    // Breakable fence panels registered their own obstacle circles above.
    Details.dukeParkingLot = { x: cx, z: cz, w: w, d: d, parked: parked, entryGapZ: gateZ, exitGapX: -fx + w * 0.72 + 3.5 };
  }

  function addDewkCornerSign(g, x, z, yaw, baseY) {
    const tex = new THREE.TextureLoader().load(CC.DewkSignTexture);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 7.4),
      new THREE.MeshBasicMaterial({
        map: tex, side: THREE.DoubleSide, transparent: true,
        alphaTest: 0.08, depthWrite: false
      }));
    panel.name = 'DewkEnergySign';
    panel.position.y = 4.1;
    panel.renderOrder = 3;
    const sign = new THREE.Group();
    sign.position.set(x, baseY || 0, z);
    sign.rotation.y = yaw;
    sign.add(panel);
    const postMat = getMat('dewkSignPosts', 0x4b5356);
    [-3.2, 3.2].forEach(function (px) {
      sign.add(box(0.18, 2.6, 0.18, postMat, px, 1.3, 0));
    });
    g.add(sign);
    Details.dewkEnergySigns = Details.dewkEnergySigns || [];
    Details.dewkEnergySigns.push(panel);
  }

  function makeEnergyRobotGuard(x, z, opts) {
    opts = opts || {};
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    // The downloaded rig loader requires a live parent when its promise resolves.
    serviceScene.add(group);
    const guard = {
      group: group, rig: null, rigClip: 'Idle',
      speed: opts.speed || 1.15, s: opts.s || 0,
      gate: !!opts.gate
    };
    if (CC.SoldierRigs && CC.SoldierRigs.available && CC.SoldierRigs.available('robo_soldier') &&
        CC.SoldierRigs.load) {
      CC.SoldierRigs.load(guard, 'robo_soldier', {
        height: 1.75, scale: 1, clip: 'Idle'
      });
    }
    return guard;
  }

  function setPowerArcLine(e) {
    const pos = e.line.geometry.attributes.position;
    const count = pos.count;
    const sx = e.sx, sy = e.sy, sz = e.sz;
    const tx = e.target.x, ty = e.target.y, tz = e.target.z;
    const dx = tx - sx, dy = ty - sy, dz = tz - sz;
    const len = Math.hypot(dx, dy, dz) || 1;
    for (let i = 0; i < count; i++) {
      const f = i / (count - 1);
      const fade = Math.sin(Math.PI * f);
      const amp = (0.25 + len * 0.075) * fade;
      const jx = i === 0 || i === count - 1 ? 0 : (Math.random() - 0.5) * amp * 2;
      const jy = i === 0 || i === count - 1 ? 0 : Math.random() * amp * 0.75;
      const jz = i === 0 || i === count - 1 ? 0 : (Math.random() - 0.5) * amp * 2;
      pos.setXYZ(i, sx + dx * f + jx, sy + dy * f + jy, sz + dz * f + jz);
    }
    pos.needsUpdate = true;
    e.line.geometry.computeBoundingSphere();
    e.glow.position.set(sx + dx * 0.28, sy + dy * 0.28 + 0.15, sz + dz * 0.28);
    const sc = 1.7 + Math.random() * 1.7;
    e.glow.scale.set(sc, sc, 1);
  }

  function updatePowerArcs(dt, time) {
    const st = Details.powerArcState;
    if (!st || !st.emitters || !st.group) return;
    const player = CC.Game && CC.Game.vehicles ? CC.Game.vehicles[CC.Game.activeKey] : null;
    if (!player || !player.pos) {
      if (st.group.visible) st.group.visible = false;
      return;
    }
    const px = player.pos.x, pz = player.pos.z;
    const dx = px - st.x, dz = pz - st.z;
    if (dx * dx + dz * dz > 235 * 235) {
      if (st.group.visible) {
        st.group.visible = false;
        for (let i = 0; i < st.emitters.length; i++) {
          const e = st.emitters[i];
          e.life = 0;
          e.line.visible = false;
          e.glow.visible = false;
          e.timer = 0.2 + Math.random() * 0.8;
        }
      }
      return;
    }
    st.group.visible = true;
    const step = Math.min(0.05, Math.max(0, Number(dt) || 0));
    if (step <= 0) return;
    for (let i = 0; i < st.emitters.length; i++) {
      const e = st.emitters[i];
      if (e.life > 0) {
        e.life -= step;
        if (e.life <= 0) {
          e.line.visible = false;
          e.glow.visible = false;
          e.line.material.opacity = 0;
          e.glow.material.opacity = 0;
          e.timer = 0.65 + Math.random() * 2.1;
          continue;
        }
        e.flicker -= step;
        if (e.flicker <= 0) {
          e.flicker = 0.025 + Math.random() * 0.035;
          const lit = Math.random() < 0.78;
          e.line.visible = lit;
          e.glow.visible = lit;
          if (lit) {
            setPowerArcLine(e);
            e.line.material.opacity = 0.55 + Math.random() * 0.45;
            const fade = U.clamp((e.life / e.duration) * 1.4, 0.2, 1);
            e.glow.material.opacity = (0.25 + Math.random() * 0.35) * fade;
          }
        }
      } else {
        e.timer -= step;
        if (e.timer <= 0) {
          e.duration = 0.14 + Math.random() * 0.24;
          e.life = e.duration;
          e.flicker = 0;
          e.target = e.targets[Math.floor(Math.random() * e.targets.length)];
          const wx = st.x + e.sx, wz = st.z + e.sz;
          const dist = Math.hypot(wx - px, wz - pz);
          const vol = U.clamp(1 - dist / 190, 0, 1);
          if (vol > 0.015 && CC.Audio && CC.Audio.powerArc) CC.Audio.powerArc(vol);
        }
      }
    }
  }
  Details.updatePowerArcs = updatePowerArcs;

  function updateEnergyGuards(dt, time) {
    const guards = Details.energyGuards || [];
    const q = CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.nuclear;
    if (!q || !guards.length) return;
    const player = CC.Game && CC.Game.vehicles && CC.Game.vehicles[CC.Game.activeKey];
    const px = player && player.pos ? player.pos.x : 0;
    const pz = player && player.pos ? player.pos.z : 0;
    const nearEnergy = Math.hypot(px - q.x, pz - q.z) <= 260;
    const route = [[-22, -20], [22, -20], [22, 20], [-22, 20]];
    const lengths = [44, 40, 44, 40], total = 168;
    guards.forEach(function (guard) {
      if (!nearEnergy) return;
      if (guard.gate) {
        CC.SoldierRigs.update(guard, dt, 'Idle');
        return;
      }
      guard.s = (guard.s + guard.speed * dt) % total;
      let s = guard.s, idx = 0;
      while (s > lengths[idx]) { s -= lengths[idx]; idx = (idx + 1) % 4; }
      const a = route[idx], b = route[(idx + 1) % 4];
      const f = lengths[idx] > 0.001 ? s / lengths[idx] : 0;
      const lx = a[0] + (b[0] - a[0]) * f, lz = a[1] + (b[1] - a[1]) * f;
      const wx = q.x + lx, wz = q.z + lz;
      guard.group.position.set(wx, CC.getSurfaceHeight(wx, wz, { surface: 'paved' }), wz);
      guard.group.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
      CC.SoldierRigs.update(guard, dt, 'Walk');
    });
    if (Details.energyGateArm) {
      const gate = Details.energyGateArm;
      const d = Math.hypot(px - (q.x - 7), pz - (q.z + 23));
      const target = d < 24 ? -Math.PI * 0.5 : 0;
      gate.rotation.z = U.damp(gate.rotation.z, target, 5, dt);
    }
    if (Details.policeGateArm) {
      const gate = Details.policeGateArm;
      const d = Math.hypot(px - 213.73, pz + 3);
      const target = d < 24 ? -Math.PI * 0.5 : 0;
      gate.rotation.z = U.damp(gate.rotation.z, target, 5, dt);
    }
    if (Details.airDefenseGateArm && Details.airDefenseGate) {
      const gate = Details.airDefenseGateArm, gp = Details.airDefenseGate;
      const d = Math.hypot(px - gp.x, pz - gp.z);
      const target = d < 24 ? -Math.PI * 0.5 : 0;
      gate.rotation.z = U.damp(gate.rotation.z, target, 5, dt);
    }
    if (Details.powerStationGateArm && Details.powerStationGate) {
      const gate = Details.powerStationGateArm, gp = Details.powerStationGate;
      const d = Math.hypot(px - gp.x, pz - gp.z);
      const target = d < 24 ? -Math.PI * 0.5 : 0;
      gate.rotation.z = U.damp(gate.rotation.z, target, 5, dt);
    }
    if (Details.satelliteGateArm && Details.satelliteGate) {
      const gate = Details.satelliteGateArm, gp = Details.satelliteGate;
      const d = Math.hypot(px - gp.x, pz - gp.z);
      const target = d < 24 ? -Math.PI * 0.5 : 0;
      gate.rotation.z = U.damp(gate.rotation.z, target, 5, dt);
    }
  }

  function buildDukeEnergyPlant() {
    const site = serviceSite('nuclear');
    if (!site) return;
    const g = site.g, q = site.q;
    servicePad(g, q.w - 3, q.h - 3, 0xa2a7a2, 0.06);
    const fenceColliders = buildAirportChainLinkFence(g, site, {
      height: 3.05, topRailY: 2.98, coilY: 3.55, postHeight: 3.35,
      colliderHeight: 3.9, obstacleType: 'dewk_fence',
      colliderKey: 'dewkFenceColliders', skipStats: true
    });
    Details.dewkFenceColliders = fenceColliders;
    const concrete = getMat('nukeConcrete', 0xb9bcb5);
    const steel = getMat('nukeSteel', 0x79858a);
    const domeMat = getMat('nukeDome', 0xd5d8d2);
    const glass = getMat('nukeGlass', 0x4d7f96, { emissive: 0x14364a });
    const accent = getMat('nukeAccent', 0x0d5c88);

    // Containment building and its rounded dome.
    g.add(box(17, 7, 15, concrete, -7, 3.5, -3));
    const dome = new THREE.Mesh(new THREE.SphereGeometry(8.6, 20, 12,
      0, Math.PI * 2, 0, Math.PI * 0.5), domeMat);
    dome.position.set(-7, 7, -3);
    g.add(dome);
    g.add(new THREE.Mesh(new THREE.TorusGeometry(8.6, 0.28, 6, 24), steel)
      .translateX(-7).translateY(7.05).translateZ(-3).rotateX(Math.PI / 2));

    // Hyperbolic cooling towers read as the classic nuclear-plant silhouette.
    [-14, 14].forEach(function (tx) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 5.2, 15, 18), concrete);
      tower.position.set(tx, 7.5, 10);
      g.add(tower);
      const lip = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.38, 6, 18), steel);
      lip.position.set(tx, 15.1, 10);
      lip.rotation.x = Math.PI / 2;
      g.add(lip);
      serviceObstacle(site, tx, 10, 5.4);
    });
    g.add(box(20, 6, 10, concrete, 13, 3, -8));
    g.add(box(20.4, 0.4, 10.4, accent, 13, 6.2, -8));
    for (let i = -3; i <= 3; i++) {
      g.add(box(1.2, 1.8, 0.16, glass, 13 + i * 2.5, 4.1, -2.9));
    }
    // No rooftop brand text. The supplied sign art sits at both south corners,
    // angled 45 degrees outward toward approaching traffic.
    addDewkCornerSign(g, 26, 23, Math.PI / 4);
    addDewkCornerSign(g, -26, 23, -Math.PI / 4);
    // Guarded 14 m south gate. The boom opens for approaching traffic and the
    // robot sentries patrol the secured interior.
    const gateArm = new THREE.Group();
    gateArm.position.set(-7, 0, 23);
    const gateMat = getMat('dewkGateArm', 0xe6e2cf);
    gateArm.add(box(14, 0.2, 0.24, gateMat, 7, 1.3, 0));
    for (let i = 0; i < 7; i++) {
      gateArm.add(box(0.9, 0.24, 0.28, getMat('dewkGateStripe', 0xcf3b2f), 1 + i * 2, 1.3, 0));
    }
    g.add(gateArm);
    Details.energyGateArm = gateArm;
    Details.energyGuards = [makeEnergyRobotGuard(q.x, q.z + 21, { gate: true })];
    for (let gi = 0; gi < 4; gi++) {
      Details.energyGuards.push(makeEnergyRobotGuard(q.x, q.z, { s: gi * 42, speed: 1.05 + gi * 0.12 }));
    }
    serviceObstacle(site, -7, -3, 9);
    serviceObstacle(site, 13, -8, 10);

    // High-tension line following the east bank of the river. Pylons are only
    // placed on dry, road-free ground so nothing ends up in the channel.
    const wireMat = getMat('nukeWire', 0x3b4146);
    const towerMat = getMat('nukeLattice', 0x8d9597);
    const porcelain = getMat('nukePorcelain', 0xe6e2d4);
    const anchors = [
      [205, -178], [198, -120], [218, -62], [198, 4], [205, 62],
      [205, 122], [160, 176], [105, 222], [10, 232], [-90, 238]
    ];
    const placed = [];
    anchors.forEach(function (a) {
      const x = a[0], z = a[1];
      if (CC.coast.isWater(x, z) || CC.coast.inMarsh(x, z)) return;
      if (CC.roadClearance && CC.roadClearance(x, z, 2.5) < 3) return;
      const p = new THREE.Group();
      p.position.set(x, CC.heightAt(x, z), z);
      [-1.7, 1.7].forEach(function (dx) {
        [-1.7, 1.7].forEach(function (dz) {
          beamBetween(p, dx, 0, dz, dx * 0.25, 21, dz * 0.25, 0.24, towerMat);
        });
      });
      [6, 12, 17, 21].forEach(function (y) {
        const s = 1.7 - y / 21 * 1.25;
        beamBetween(p, -s, y, -s, s, y, -s, 0.11, towerMat);
        beamBetween(p, -s, y, s, s, y, s, 0.11, towerMat);
        beamBetween(p, -s, y, -s, -s, y, s, 0.11, towerMat);
        beamBetween(p, s, y, -s, s, y, s, 0.11, towerMat);
      });
      [-5.5, 0, 5.5].forEach(function (dz) {
        beamBetween(p, 0, 18.5, dz - 0.8, 0, 18.5, dz + 0.8, 0.22, towerMat);
        p.add(cylinder(0.13, 0.19, 1.3, 6, porcelain, 0, 17.8, dz));
      });
      serviceScene.add(p);
      placed.push({ x: x, z: z, base: p.position.y });
    });
    for (let i = 0; i < placed.length - 1; i++) {
      const a = placed[i], b = placed[i + 1];
      const span = Math.hypot(b.x - a.x, b.z - a.z);
      if (span > 125) continue;
      [-5.5, 0, 5.5].forEach(function (dz) {
        const wireA = { x: a.x, y: a.base + 17.8, z: a.z + dz };
        const wireB = { x: b.x, y: b.base + 17.8, z: b.z + dz };
        if (wireHitsBridge(wireA, wireB, 2.1, 1.5)) {
          Details.bridgeWiresSkipped = (Details.bridgeWiresSkipped || 0) + 1;
          return;
        }
        const steps = 10;
        for (let k = 0; k < steps; k++) {
          const t0 = k / steps, t1 = (k + 1) / steps;
          const sag = 2.1;
          const y0 = a.base + 17.8 - Math.sin(t0 * Math.PI) * sag;
          const y1 = b.base + 17.8 - Math.sin(t1 * Math.PI) * sag;
          beamBetween(serviceScene, U.lerp(a.x, b.x, t0), y0, a.z + dz,
            U.lerp(a.x, b.x, t1), y1, b.z + dz, 0.05, wireMat);
        }
      });
    }
    Details.nuclearPlant = true;
    Details.riverPylons = placed.length;
    serviceDone(site);
  }

  function buildWalkingStream() {
    const site = serviceSite('walkingStream');
    if (!site) return;
    const g = site.g, q = site.q;
    servicePad(g, q.w - 3, q.h - 3, 0x8fae7c, 0.06);
    serviceFence(g, q.w - 3, q.h - 3, 4.5);
    const lane = new THREE.Mesh(new THREE.PlaneGeometry(q.w - 7, 7),
      getMat('wsLane', 0x303438));
    lane.rotation.x = -Math.PI / 2;
    lane.position.y = 0.09;
    g.add(lane);
    const brick = facadeMat(0xcbb9a2, 'brick');
    const roof = getMat('wsRoof', 0x5b4f47);
    const trim = getMat('wsTrim', 0xf1ece0);
    [[-18, -12], [0, -12], [18, -12], [-18, 12], [0, 12], [18, 12]].forEach(function (p) {
      g.add(box(10, 3.6, 7.5, brick, p[0], 1.8, p[1]));
      g.add(box(10.8, 0.5, 8.2, roof, p[0], 3.85, p[1]));
      g.add(box(1.8, 2.4, 0.16, trim, p[0], 1.2, p[1] + 3.85));
      g.add(box(2.6, 1.2, 0.16, getMat('wsWindow', 0x8fb5c6, { emissive: 0x17303c }),
        p[0], 2.4, p[1] + 3.85));
      serviceObstacle(site, p[0], p[1], 5.5);
    });
    // Gated entry with a guard booth and a rising boom.
    const fenceMat = getMat('wsGate', 0x394b3f);
    [-5.4, 5.4].forEach(function (x) {
      g.add(box(1.2, 4.8, 1.2, fenceMat, x, 2.4, q.h * 0.5 - 2));
    });
    g.add(box(4.6, 2.6, 3.4, trim, 8.6, 1.3, q.h * 0.5 - 4));
    g.add(box(5.2, 0.35, 4, fenceMat, 8.6, 2.75, q.h * 0.5 - 4));
    beamBetween(g, -4.8, 1.2, q.h * 0.5 - 2, 4.8, 1.2, q.h * 0.5 - 2, 0.13, trim);
    addShopSign(g, 'WALKING STREAM', 18, 2.6, 0x244a32, 0xf4e9c8, 0, 6.4, q.h * 0.5 - 1.6, 0);
    serviceObstacle(site, 8.6, q.h * 0.5 - 4, 3);
    Details.walkingStream = true;
    Details.walkingStreamHomes = 6;
    serviceDone(site);
  }

  // Pixel-art materials shared by the PSX-style Deakon Seafood rebuild. The
  // textures themselves come from the harbor-wide cache above so every dock in
  // the game uses the same cutscene wood, tin and warm window palette.
  function beaconTexture(key, w, h, paint) {
    return pixelTexture('beacon:' + key, w, h, paint);
  }
  function beaconRand(seed) { return pixelRand(seed); }
  function beaconBasic(key, color, opts) {
    const cacheKey = 'beaconBasic:' + key;
    if (!tmpMat[cacheKey]) {
      tmpMat[cacheKey] = new THREE.MeshBasicMaterial(
        Object.assign({ color: color, fog: true }, opts || {}));
      tmpMat[cacheKey].name = key;
    }
    return tmpMat[cacheKey];
  }

  function buildBeaconSeafood() {
    const site = serviceSite('beaconSeafood');
    if (!site) return;
    const g = site.g, q = site.q;
    const bx = q.x, bz = q.z;
    const groundY = g.position.y;
    const waterY = C.SEA_LEVEL - groundY;
    const deckY = waterY + 1.05;
    const deckTopLocal = deckY + 0.2;   // top face of the 0.4 m-thick dock planks
    g.name = 'Deakon Seafood PSX fish house';

    /* ---------- cutscene pixel textures ---------- */
    const woodTex = harborWoodTexture();
    const tinTex = harborTinTexture();
    const windowTex = harborWindowTexture();
    const signTex = beaconTexture('beaconSign', 256, 64, function (g2, w, h) {
      g2.fillStyle = '#4a3a26'; g2.fillRect(0, 0, w, h);
      g2.strokeStyle = '#2a1f14'; g2.lineWidth = 6; g2.strokeRect(3, 3, w - 6, h - 6);
      g2.fillStyle = '#f4d38a';
      g2.font = 'bold 27px "Courier New", monospace';
      g2.textAlign = 'center'; g2.textBaseline = 'middle';
      g2.fillText('DEAKON SEAFOOD', w / 2, h / 2 + 2);
      const r = beaconRand(41);
      for (let i = 0; i < 40; i++) {
        g2.fillStyle = 'rgba(74,58,38,0.8)';
        g2.fillRect((r() * w) | 0, (r() * h) | 0, 2 + ((r() * 4) | 0), 2);
      }
    });

    /* ---------- shared PSX materials ---------- */
    const wallMat = getMat('beaconWallWood', 0xb08a60, { map: woodTex, side: THREE.DoubleSide });
    const darkWood = getMat('beaconDarkWood', 0x6d5138, { map: woodTex });
    const plankMat = getMat('beaconDockPlank', 0xa07d54, { map: woodTex });
    const tinMat = getMat('beaconTinRoof', 0xc0c4c6, { map: tinTex, side: THREE.DoubleSide });
    const rustMat = getMat('beaconRust', 0x8a5236);
    const metalMat = getMat('beaconMetal', 0x5b6166);
    const potMat = getMat('beaconCrabPot', 0x6b6a52);
    const glowMat = beaconBasic('beaconWindowGlow', 0xffc25a, { map: windowTex });
    const signMat = beaconBasic('beaconSignFace', 0xffffff, { map: signTex, side: THREE.DoubleSide });
    if (CC.blankBackSignMaterial) CC.blankBackSignMaterial(signMat);
    const lampMat = beaconBasic('beaconDeckLamp', 0xffd98a);
    const asphaltMat = getMat('beaconAsphalt', 0x56595c);
    const lineMat = beaconBasic('beaconLotLine', 0xe6d9a8);
    const headMat = beaconBasic('beaconCarHead', 0xffe7a8);
    const tailMat = beaconBasic('beaconCarTail', 0xb8352c);
    const tireMat = getMat('beaconCarTire', 0x242629);
    const glassMat = getMat('beaconCarGlass', 0x3c5b68);

    function part(parent, w, h, d, material, x, y, z) {
      const m = box(w, h, d, material, x, y, z);
      parent.add(m);
      return m;
    }

    /* ---------- fish house, mirrored so the water is on +Z ---------- */
    const house = new THREE.Group();
    house.name = 'Deakon Seafood fish house';
    g.add(house);
    const houseZ = -7, houseW = 30, houseD = 13;
    // The fish house's lowest wall course used to sit at water level; lift the
    // whole building (walls, roof, signs, props) up onto the dock deck.
    house.position.y = deckTopLocal - 0.4 + 0.02;
    part(house, houseW, 6.2, houseD, wallMat, 0, 3.5, houseZ);

    const roofL = part(house, 16.5, 0.35, 14.5, tinMat, -7.5, 7.7, houseZ);
    roofL.rotation.z = 0.36;
    const roofR = part(house, 16.5, 0.35, 14.5, tinMat, 7.5, 7.7, houseZ);
    roofR.rotation.z = -0.36;

    [houseZ - houseD / 2, houseZ + houseD / 2].forEach(function (z) {
      const gable = new THREE.BufferGeometry();
      gable.setAttribute('position', new THREE.Float32BufferAttribute([
        -15, 6.6, z, 15, 6.6, z, 0, 10.6, z
      ], 3));
      gable.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
      gable.computeVertexNormals();
      house.add(new THREE.Mesh(gable, wallMat));
    });

    [-10, -3.3, 3.3, 10].forEach(function (x) {
      part(house, 2.5, 2.2, 0.16, glowMat, x, 3.8, houseZ + houseD / 2 + 0.1);
      part(house, 2.5, 2.2, 0.16, glowMat, x, 3.8, houseZ - houseD / 2 - 0.1);
    });
    [-3.5, 3.5].forEach(function (z) {
      part(house, 0.16, 2.2, 2.5, glowMat, houseW / 2 + 0.1, 3.8, houseZ + z);
      part(house, 0.16, 2.2, 2.5, glowMat, -houseW / 2 - 0.1, 3.8, houseZ + z);
    });

    const frontSign = new THREE.Mesh(new THREE.PlaneGeometry(12, 2.8), signMat);
    frontSign.name = 'Deakon Seafood sign';
    frontSign.position.set(0, 7.4, houseZ + houseD / 2 + 0.12);
    house.add(frontSign);
    const backSign = new THREE.Mesh(new THREE.PlaneGeometry(12, 2.8), signMat);
    backSign.name = 'Deakon Seafood sign';
    backSign.position.set(0, 7.4, houseZ - houseD / 2 - 0.12);
    backSign.rotation.y = Math.PI;
    house.add(backSign);

    // Crab pots and drums stacked beside the land-facing door.
    const propRand = beaconRand(57);
    [[-12.5, 0.8, -2], [-12.5, 0.8, 0], [-12.5, 0.8, 2],
     [-12.5, 1.6, -1], [-12.5, 1.6, 1], [12.5, 0.8, -2], [12.5, 0.8, 0]
    ].forEach(function (p) {
      const pot = part(house, 1.8, 0.8, 1.5, potMat, p[0], p[1], houseZ + p[2]);
      pot.rotation.y = (propRand() - 0.5) * 0.3;
    });
    [[-11.5, 1.15, 5.5], [-9.8, 1.15, 5.8], [11.6, 1.15, 5.3]].forEach(function (p) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.5, 7), rustMat);
      barrel.position.set(p[0], p[1], houseZ + p[2]);
      house.add(barrel);
    });

    // Tight rectangular footprint for the fish house so the old oversized
    // 17 m circle no longer juts out over the wharf as an invisible barrier.
    if (CC.World && CC.World.obstacles) {
      CC.World.obstacles.push({
        x: bx, z: bz + houseZ,
        hx: houseW / 2, hz: houseD / 2, box: true,
        r: Math.hypot(houseW / 2, houseD / 2),
        type: 'landmark'
      });
    }

    /* ---------- U-shaped commercial dock wrapped around the water side ---------- */
    const dock = new THREE.Group();
    dock.name = 'Deakon Seafood U-shaped dock';
    g.add(dock);
    // Broad plank platform under the whole fish house and wrapping around
    // both sides and the land-facing back wall, flush with the wharf.
    part(dock, 38, 0.4, 17.5, plankMat, 0, deckY, -8.25); // house deck x[-19,19] z[-17,0.5]
    part(dock, 38, 0.4, 6, plankMat, 0, deckY, 3.5);      // wharf along the shop
    part(dock, 5, 0.4, 28, plankMat, -14, deckY, 16);     // port walkway
    part(dock, 5, 0.4, 28, plankMat, 14, deckY, 16);      // starboard walkway
    part(dock, 33, 0.4, 4, plankMat, 0, deckY, 28);       // outer cross dock
    part(dock, 3, 0.4, 18, plankMat, -7, deckY, 38);      // port finger
    part(dock, 3, 0.4, 18, plankMat, 7, deckY, 38);       // starboard finger
    // Register the U-shaped dock decks as walkable surfaces (top face).
    {
      const dockTopWorld = groundY + deckY + 0.2;
      addSurfacePatchRect(bx, bz - 8.25, 19, 8.75, dockTopWorld, 0);
      addSurfacePatchRect(bx, bz + 3.5, 19, 3.0, dockTopWorld, 0);
      addSurfacePatchRect(bx - 14, bz + 16, 2.5, 14, dockTopWorld, 0);
      addSurfacePatchRect(bx + 14, bz + 16, 2.5, 14, dockTopWorld, 0);
      addSurfacePatchRect(bx, bz + 28, 16.5, 2.0, dockTopWorld, 0);
      addSurfacePatchRect(bx - 7, bz + 38, 1.5, 9, dockTopWorld, 0);
      addSurfacePatchRect(bx + 7, bz + 38, 1.5, 9, dockTopWorld, 0);
    }

    function dockPile(x, z) {
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 2.2, 6), darkWood);
      pile.position.set(x, waterY + 0.35, z);
      dock.add(pile);
    }
    // Piles around the new house deck (back edge + both sides).
    for (let px = -18; px <= 18; px += 4.5) dockPile(px, -16.4);
    [-16.4, -12.5, -8.5, -4.5, -0.5, 4.5, 6.5].forEach(function (z) {
      dockPile(-18.4, z); dockPile(18.4, z);
    });
    for (let px = -16; px <= 16; px += 4) dockPile(px, 6.5);
    [-2, 4, 10, 16, 22, 28].forEach(function (z) {
      dockPile(-16.2, z); dockPile(-11.8, z);
      dockPile(11.8, z); dockPile(16.2, z);
    });
    [-8.5, -5.5, 5.5, 8.5].forEach(function (x) {
      [29, 34, 39, 44].forEach(function (z) { dockPile(x, z); });
    });
    Details.riverDocks += 4;
    Details.beaconDockEnds = [{ x: bx - 7, z: bz + 47 }, { x: bx + 7, z: bz + 47 }];

    /* ---------- blocky shrimp trawlers, same silhouette as the cutscene ---------- */
    function makeTrawler(color) {
      const boat = new THREE.Group();
      const hullMat = getMat('beaconTrawlerHull' + color, color,
        { flatShading: true, side: THREE.DoubleSide });
      const deckMat = getMat('beaconTrawlerDeck', 0x8a7048, { map: woodTex });
      const cabinMat = getMat('beaconTrawlerCabin', 0xd8d6c8);

      part(boat, 4.4, 1.8, 12, hullMat, 0, 0.9, 0);
      const bow = new THREE.BufferGeometry();
      bow.setAttribute('position', new THREE.Float32BufferAttribute([
        -2.2, 0, 6, 2.2, 0, 6, 0, 0, 9.5,
        -2.2, 1.8, 6, 2.2, 1.8, 6, 0, 1.8, 9.5
      ], 3));
      bow.setIndex([0, 1, 2, 3, 5, 4, 0, 3, 4, 0, 4, 1,
                    1, 4, 5, 1, 5, 2, 2, 5, 3, 2, 3, 0]);
      bow.computeVertexNormals();
      boat.add(new THREE.Mesh(bow, hullMat));

      part(boat, 4.0, 0.2, 11, deckMat, 0, 1.85, 0);
      part(boat, 3.2, 2.6, 3.4, cabinMat, 0, 3.2, -2.2);
      part(boat, 3.6, 0.25, 3.8, hullMat, 0, 4.6, -2.2);
      [-1.1, 0, 1.1].forEach(function (wx) {
        part(boat, 0.85, 0.9, 0.1, glowMat, wx, 3.5, -0.42);
      });
      part(boat, 0.16, 5.5, 0.16, metalMat, 0, 4.6, 1.5);
      [-1, 1].forEach(function (side) {
        const outrigger = part(boat, 0.12, 0.12, 9, metalMat, side * 3.6, 3.6, 2.0);
        outrigger.rotation.x = -0.18;
        [[0, 6.8, 1.5, side * 3.6, 3.6, -1.5],
         [0, 6.8, 1.5, side * 3.6, 3.6, 6.5]].forEach(function (seg) {
          beamBetween(boat, seg[0], seg[1], seg[2], seg[3], seg[4], seg[5], 0.035, darkWood);
        });
      });
      [[-1.8, 2.4, 4], [1.8, 2.4, 4], [0, 2.4, -5]].forEach(function (p) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 4), lampMat);
        lamp.position.set(p[0], p[1], p[2]);
        boat.add(lamp);
      });
      [[-1.1, 2.25, 2.6], [1.1, 2.25, 2.6], [0, 2.95, 2.6]].forEach(function (p) {
        part(boat, 1.2, 0.55, 1.1, potMat, p[0], p[1], p[2]);
      });
      const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 1.6, 8), metalMat);
      reel.rotation.z = Math.PI / 2;
      reel.position.set(0, 2.5, -4.4);
      boat.add(reel);
      // Visual-only Sketchfab trawler; the floating-body registration below
      // still uses the original explicit halfLength/halfWidth parameters.
      attachSketchfabProp(boat, 'fishingboat', { seed: 'beaconTrawler', dynamic: true });
      return boat;
    }

    [
      { x: -9.5, z: 38, yaw: Math.PI + 0.05, color: 0x2f5d66, label: 'port finger trawler' },
      { x: 9.5, z: 38, yaw: Math.PI - 0.05, color: 0x7a4038, label: 'starboard finger trawler' },
      { x: -19, z: 16, yaw: Math.PI + 0.03, color: 0x3f5a75, label: 'port side trawler' },
      { x: 19, z: 16, yaw: Math.PI - 0.03, color: 0xc0a45c, label: 'starboard workboat' }
    ].forEach(function (spec) {
      const boat = makeTrawler(spec.color);
      if (CC.StaticBatcher && typeof CC.StaticBatcher.mergeRigid === 'function') {
        CC.StaticBatcher.mergeRigid(boat);
      }
      boat.name = 'Deakon Seafood ' + spec.label;
      // The trawler mesh uses its keel as origin. Seat the hull ~0.35 m deep
      // so it floats in the water rather than hovering above the surface.
      boat.position.set(spec.x, waterY - 0.35, spec.z);
      boat.rotation.y = spec.yaw;
      g.add(boat);
      boat.traverse(function (o) { o.userData.dynamic = true; });
      if (CC.StormSystem && CC.StormSystem.ready && CC.StormSystem.registerFloatingBody) {
        CC.StormSystem.registerFloatingBody(boat, {
          halfLength: 5.2, halfWidth: 2.2, forwardAxis: 'z',
          centerOffsetY: 0.24, stiffness: 36, buoyancyFactor: 2.4,
          maxDepth: 0.9, verticalDamping: 5.4,
          pitchStiffness: 7.0, rollStiffness: 8.0, angularDamping: 3.8
        });
      } else Details.floatingBodies.push(boat);
    });
    Details.fishingBoats += 4;

    /* ---------- game-style parking lot with parked cars ---------- */
    const lot = new THREE.Group();
    lot.name = 'Deakon Seafood parking lot';
    g.add(lot);
    // Keep the lot on the open grass immediately north of the fish-house pad.
    // The old roadside lot straddled Dune Road A/B and reached across the
    // street into the front yards of the houses there; this smaller lot sits
    // clear of the road corridors and those houses while staying a short walk
    // from the dock.
    const lotCx = 19, lotCz = -32, lotW = 24, lotD = 14;
    const lotRel = CC.heightAt(bx + lotCx, bz + lotCz) - groundY;
    part(lot, lotW, 0.08, lotD, asphaltMat, lotCx, lotRel + 0.08, lotCz).userData.paved = true;
    const rowZ = [lotCz - 4.2, lotCz + 4.2];
    const spotXs = [];
    for (let x = lotCx - 10; x <= lotCx + 10; x += 4) spotXs.push(x);
    spotXs.forEach(function (x) {
      part(lot, 0.18, 0.03, 5, lineMat, x, lotRel + 0.15, rowZ[0]);
      part(lot, 0.18, 0.03, 5, lineMat, x, lotRel + 0.15, rowZ[1]);
    });

    const parkSpots = []
      .concat(spotXs.map(function (x) { return { x: x, z: rowZ[0], h: 0 }; }))
      .concat(spotXs.map(function (x) { return { x: x, z: rowZ[1], h: Math.PI }; }));

    const carPalette = [0xb23b35, 0x2e5d8f, 0xd6c7a1, 0x4c6b46,
                        0x8d8d92, 0xe0d9c8, 0x2b2b2f, 0xd8a13a];
    const carKinds = ['car', 'coupe', 'compact', 'truck'];

    function fallbackParkedCar(color, truck) {
      const grp = new THREE.Group();
      const len = truck ? 5 : 4.2;
      const spec = { wheelRadius: truck ? 0.55 : 0.42 };
      const downloaded = attachStaticCarModel(grp, truck ? 'psx_pickup' : 'itch_gg_sedan',
        { width: 2.2, height: truck ? 2.2 : 1.75, length: len });
      if (downloaded) return { group: grp, spec: spec, modelAdapter: downloaded };
      // Error recovery only: retain the former simple parked-car visual.
      const bodyMat = getMat('beaconParkedBody' + color, color);
      part(grp, 2.2, 0.72, len, bodyMat, 0, 0.72, 0);
      part(grp, 1.94, 0.72, truck ? 1.8 : 2, bodyMat, 0, 1.42, truck ? 0.9 : -0.2);
      part(grp, 1.98, 0.42, truck ? 1.9 : 2.1, glassMat, 0, 1.46, truck ? 0.9 : -0.2);
      [-1.12, 1.12].forEach(function (wx) {
        [-1.4, 1.4].forEach(function (wz) {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.22, 7), tireMat);
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(wx, 0.32, wz);
          grp.add(wheel);
        });
      });
      [-0.72, 0.72].forEach(function (hx) {
        part(grp, 0.34, 0.18, 0.08, headMat, hx, 0.78, len / 2 + 0.04);
        part(grp, 0.34, 0.16, 0.08, tailMat, hx, 0.78, -len / 2 - 0.04);
      });
      return { group: grp, spec: spec };
    }

    let parkedCars = 0;
    parkSpots.forEach(function (spot, i) {
      // Leave two stalls open so the customer's car still has somewhere to park.
      if (i === 2 || i === 9) return;
      const color = carPalette[i % carPalette.length];
      const kind = carKinds[i % carKinds.length];
      let car = null;
      if (CC.VehicleFactory && CC.VehicleFactory.build && CC.vehicleSpecs[kind]) {
        car = CC.VehicleFactory.build(kind, color);
        (car.beams || []).forEach(function (beam) { beam.visible = false; });
      }
      if (!car || !car.group) car = fallbackParkedCar(color, kind === 'truck');
      car.group.name = 'Beacon parked car ' + (parkedCars + 1);
      car.group.position.set(spot.x, lotRel + 0.12 + car.spec.wheelRadius, spot.z);
      car.group.rotation.y = spot.h;
      lot.add(registerStaticCar(car.group));
      parkedCars++;
    });
    Details.beaconStaticCars = parkedCars;
    Details.beaconParkingLot = { x: bx + lotCx, z: bz + lotCz, w: lotW, h: lotD };
    Details.beaconTrawlers = 4;
    // Staged dockside seafood crates + loaded hand truck on the outer cross
    // dock, clear of the worker spots and trawler moorings.
    const dockTopWorld = groundY + deckY + 0.2;
    if (CC.createSeafoodCrateCluster && serviceScene) {
      const cl = CC.createSeafoodCrateCluster({
        count: 2, stacked: true, x: bx - 14, y: dockTopWorld, z: bz + 28,
        rotationY: 0.28, seed: 6157, name: 'DeakonDockSeafoodCrateStack'
      });
      serviceScene.add(cl);
      Details.beaconCrateCluster = cl;
    }
    if (CC.createHandTruck && serviceScene) {
      const truck = CC.createHandTruck({
        loaded: true, tiltAngle: 0.42, crateScale: 0.55,
        name: 'DeakonLoadedHandTruck'
      });
      truck.position.set(bx - 11.1, dockTopWorld, bz + 28.4);
      truck.rotation.y = 1.08;
      serviceScene.add(truck);
      Details.beaconHandTruck = truck;
    }

    // Keep NPC boats clear of the new moorings.
    CC.World = CC.World || {};
    CC.World.noBoatZones = (CC.World.noBoatZones || []).filter(function (z) {
      return z.label !== 'Deakon Seafood Docks';
    });
    CC.World.noBoatZones.push({ x: bx, z: bz + 22, hw: 42, hz: 44, label: 'Deakon Seafood Docks' });

    /* ---------- worker spots on the new deck ---------- */
    Details.beaconDockSpots = Details.beaconDockSpots || [];
    Details.beaconDockSpots.length = 0;
    for (let x = -14; x <= 14; x += 4) {
      Details.beaconDockSpots.push({ x: bx + x, z: bz + 3.5 });
    }
    [-14, 14].forEach(function (x) {
      [8, 14, 20, 26].forEach(function (z) {
        Details.beaconDockSpots.push({ x: bx + x, z: bz + z });
      });
    });
    [-12, -6, 0, 6, 12].forEach(function (x) {
      Details.beaconDockSpots.push({ x: bx + x, z: bz + 28 });
    });
    [-7, 7].forEach(function (x) {
      [34, 40, 44].forEach(function (z) {
        Details.beaconDockSpots.push({ x: bx + x, z: bz + z });
      });
    });
    Details.businessCrowdSpots = (Details.businessCrowdSpots || []).filter(function (s) {
      return s.name !== 'DEAKON SEAFOOD DOCK';
    });
    Details.businessCrowdSpots.push({
      name: 'DEAKON SEAFOOD DOCK', x: bx, z: bz - 16, spread: 16
    });

    const openSpot = parkSpots[2];
    Details.beaconCustomerSpot = { x: bx + openSpot.x, z: bz + openSpot.z, yaw: openSpot.h };
    Details.beaconLotParkSpots = [2, 9].map(function (i) {
      const spot = parkSpots[i];
      return { x: bx + spot.x, z: bz + spot.z, h: spot.h };
    });
    Details.beaconSeafood = true;
    serviceDone(site);
  }

  // River marsh reeds (and the pond fringe reeds below) are planted by the
  // PSXGrass coastal foliage system instead of legacy CC0 grass / cylinder
  // reeds; see CC.buildPSXGrass near the end of this file.

  // The baked map owns the water classification (so driving, swimming, the
  // minimap and the animated water shader all see these ponds). This pass adds
  // the visible surface and muddy bank; CC.PSXGrass plants the reed fringe.
  function buildPonds(scene) {
    const ponds = (CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.ponds) || [];
    Details.ponds = ponds.slice();
    if (!ponds.length) return;
    Details.pondWater = 0;
    ponds.forEach(function (p) {
      if (!p || !(p.r > 0)) return;
      const y = CC.heightAt(p.x, p.z);
      const bank = new THREE.Mesh(new THREE.RingGeometry(p.r, p.r + 2.6, 40),
        getMat('pondBank', 0x8b7955));
      bank.rotation.x = -Math.PI / 2;
      bank.position.set(p.x, y + 0.025, p.z);
      bank.receiveShadow = true;
      scene.add(bank);
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x3d9bb4, emissive: 0x123f4b, emissiveIntensity: 0.35,
        roughness: 0.18, metalness: 0.05,
        transparent: true, opacity: 0.92, depthWrite: false
      });
      waterMat.name = 'pondWater';
      const water = new THREE.Mesh(new THREE.CircleGeometry(p.r, 40), waterMat);
      water.rotation.x = -Math.PI / 2;
      water.position.set(p.x, y + 0.07, p.z);
      water.receiveShadow = false;
      scene.add(water);
      Details.pondWater++;
    });
    // Pond fringe reeds are planted by CC.PSXGrass (marsh species).
    Details.pondGrass = 0;
  }

  /* ---------- river container terminal ---------- */
  function buildPort(scene) {
    const site = serviceSite('port');
    if (!site) return;
    const g = site.g, q = site.q;
    const concrete = getMat('portConcrete', 0x8b9190,
      { map: CC.TextureGenerator ? CC.TextureGenerator.concrete() : null });
    const apronMat = getMat('portApron', 0x6f7678);
    const steel = getMat('portSteel', 0x4f575c);
    const crane = getMat('portCrane', 0xd6a63f);
    const dark = getMat('portDark', 0x30383c);
    const wall = facadeMat(0xd8d8cf, 'concrete');
    const containerColors = [0xb75043, 0x3f7f9c, 0xd0a94e, 0x6e8e63];
    const portY = g.position.y;
    const padLift = 0.07;
    const padTopY = portY + padLift;
    const PAD = { x0: 70, x1: 136, z0: -238, z1: -169.0 };
    const padW = PAD.x1 - PAD.x0;
    const padD = PAD.z1 - PAD.z0;
    const padCX = (PAD.x0 + PAD.x1) * 0.5;
    const padCZ = (PAD.z0 + PAD.z1) * 0.5;
    Details.riverPortPad = { x0: PAD.x0, x1: PAD.x1, z0: PAD.z0, z1: PAD.z1, y: padTopY };
    Details.portPadY = padTopY;

    // Big rectangular paved yard from the River Port Road terminus north,
    // covering the cargo shed, container stacks, apron and gatehouse.
    {
      const padGeo = new THREE.PlaneGeometry(padW, padD,
        Math.max(1, Math.round(padW / 4)), Math.max(1, Math.round(padD / 4)));
      padGeo.rotateX(-Math.PI / 2);
      const ppos = padGeo.attributes.position, puv = padGeo.attributes.uv;
      for (let vi = 0; vi < ppos.count; vi++) {
        const wx = padCX + ppos.getX(vi), wz = padCZ + ppos.getZ(vi);
        puv.setXY(vi, wx / 8, wz / 8);
      }
      puv.needsUpdate = true;
      const padMesh = new THREE.Mesh(padGeo, asphaltLotMaterial());
      padMesh.name = 'RiverPortPavedYard';
      padMesh.position.set(padCX - q.x, padLift, padCZ - q.z);
      padMesh.receiveShadow = true;
      padMesh.userData.paved = true;
      g.add(padMesh);
      (CC._pavedRects = CC._pavedRects || []).push({
        x0: PAD.x0, z0: PAD.z0, x1: PAD.x1, z1: PAD.z1
      });
    }

    // 10 ft galvanized chain-link security fence with razor wire, wrapped
    // around the paved yard with a 14 m gate aligned to River Port Road.
    const portFenceCX = 103, portFenceCZ = -203.5;
    const portGateX = 86.5;
    const portGateHalf = 7.0;
    const fenceGroup = new THREE.Group();
    fenceGroup.name = 'RiverPortSecurityFence';
    fenceGroup.position.set(portFenceCX, padTopY, portFenceCZ);
    scene.add(fenceGroup);
    const portFenceColliders = buildAirportChainLinkFence(
      fenceGroup,
      { q: { x: portFenceCX, z: portFenceCZ, w: 66, h: 69 }, g: fenceGroup },
      {
        height: 3.05, topRailY: 2.98, coilY: 3.55, postHeight: 3.35,
        colliderHeight: 3.9, obstacleType: 'port_fence',
        colliderKey: 'portFenceColliders', skipStats: true,
        localGroundY: 0,
        gates: [{ x: portGateX - portFenceCX, half: portGateHalf }]
      }
    );
    Details.portFenceColliders = portFenceColliders;

    // Gate posts, striped boom barrier and the armed guardhouse beside it.
    const gatePostMat = getMat('portGatePost', 0x596266);
    const gateBaseMat = getMat('portGateBase', 0x8f9694);
    function portLocalX(wx) { return wx - q.x; }
    function portLocalZ(wz) { return wz - q.z; }
    const gateZ = -171.0;
    [portGateX - portGateHalf, portGateX + portGateHalf].forEach(function (gx) {
      g.add(box(0.85, 0.5, 0.85, gateBaseMat, portLocalX(gx), padLift + 0.25, portLocalZ(gateZ)));
      g.add(box(0.28, 4.0, 0.28, gatePostMat, portLocalX(gx), padLift + 2.25, portLocalZ(gateZ)));
      g.add(box(0.5, 0.18, 0.5, gatePostMat, portLocalX(gx), padLift + 4.28, portLocalZ(gateZ)));
      CC.World.obstacles.push({
        x: gx, z: gateZ, r: 0.55, y: padTopY, type: 'port_gate_post', solidHeight: 4.4
      });
    });
    // Two lane barrier arms (one across each direction) pivot from the gate
    // posts and lower across the road to stop vehicles for inspection.
    const armMat = getMat('portGateArm', 0xe8e4d6);
    const armStripe = getMat('portGateStripe', 0xc33b2e);
    const gateArmLen = portGateHalf - 0.15;
    function makeGateArm(side) {
      const arm = new THREE.Group();
      arm.name = side < 0 ? 'RiverPortBoomGateWest' : 'RiverPortBoomGateEast';
      const px = side < 0 ? portGateX - portGateHalf - 0.1 : portGateX + portGateHalf + 0.1;
      arm.position.set(portLocalX(px), padLift, portLocalZ(gateZ - 0.32));
      const dirSign = side < 0 ? 1 : -1;
      arm.add(box(gateArmLen, 0.2, 0.22, armMat, dirSign * gateArmLen * 0.5, 1.32, 0));
      for (let si = 0; si < 4; si++) {
        arm.add(box(0.95, 0.23, 0.25, armStripe,
          dirSign * (0.55 + si * 1.65), 1.32, 0));
      }
      // small counterweight stub on the far side of the pivot
      arm.add(box(0.8, 0.4, 0.5, gatePostMat, -dirSign * 0.35, 1.05, 0));
      g.add(arm);
      return arm;
    }
    Details.portGateArms = [makeGateArm(-1), makeGateArm(1)];
    Details.portGateArm = Details.portGateArms[0];
    Details.portGateObstacle = {
      x: portGateX, z: gateZ - 0.32, r: 5.8, y: padTopY,
      type: 'port_gate', disabled: false, solidHeight: 2.4
    };
    Details.portGateState = { open: false, openTimer: 0, inspectTimer: 0, guardT: 0 };
    CC.World.obstacles.push(Details.portGateObstacle);
    function makePortWehrmachtGuard(x, z, heading) {
      const grp = new THREE.Group();
      grp.name = 'RiverPortWehrmachtGuard';
      (serviceScene || scene).add(grp);
      const gd = {
        group: grp, rig: null, rigClip: 'Idle', rigKey: 'wehrmacht',
        rigHeight: 1.82, padY: padTopY, baseHeading: heading,
        restX: x, restZ: z, heading: heading
      };
      if (CC.SoldierRigs && CC.SoldierRigs.available && CC.SoldierRigs.available('wehrmacht')) {
        gd.onSoldierRigReady = function () {
          if (CC.SoldierRigs.addSlungRifle) CC.SoldierRigs.addSlungRifle(gd, 'kar98k', 1.82);
        };
        CC.SoldierRigs.load(gd, 'wehrmacht', { height: 1.82, scale: 1, clip: 'Idle' });
      } else {
        // simple olive-uniform fallback so the gatehouse is still visibly armed
        const uni = getMat('portGuardUniform', 0x4c5640);
        grp.add(box(0.46, 0.72, 0.28, uni, 0, 1.08, 0));
        grp.add(box(0.2, 0.7, 0.22, uni, -0.13, 0.38, 0));
        grp.add(box(0.2, 0.7, 0.22, uni, 0.13, 0.38, 0));
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 6, 5), mat(0xc9a07a));
        head.position.set(0, 1.6, 0); grp.add(head);
        grp.add(box(0.28, 0.12, 0.28, getMat('portGuardHelmet', 0x343c30), 0, 1.79, 0));
        grp.add(box(0.08, 0.1, 1.1, getMat('portGuardRifle', 0x5b4630), 0.28, 1.12, 0.25));
        gd.fallback = true;
      }
      grp.position.set(x, padTopY, z);
      grp.rotation.y = heading;
      Details.portGateGuards.push(gd);
      return gd;
    }
    Details.portGateGuards = [];
    makePortWehrmachtGuard(92.3, -172.6, -0.75);
    makePortWehrmachtGuard(98.2, -173.2, -0.55);

    const ghX = 99.2, ghZ = -175.5;
    const gh = new THREE.Group();
    gh.name = 'RiverPortGuardhouse';
    gh.position.set(portLocalX(ghX), padLift, portLocalZ(ghZ));
    const ghWall = getMat('portGuardWall', 0xc9cbc4);
    const ghRoof = getMat('portGuardRoof', 0x4a555a);
    const ghGlass = getMat('portGuardGlass', 0x6f97a8, { emissive: 0x17313d });
    gh.add(box(5.2, 0.18, 4.4, gateBaseMat, 0, 0.09, 0));
    gh.add(box(4.4, 2.65, 3.6, ghWall, 0, 1.42, 0));
    gh.add(box(5.0, 0.26, 4.2, ghRoof, 0, 2.9, 0));
    [-1.3, 1.3].forEach(function (wz) {
      gh.add(box(0.08, 1.15, 1.45, ghGlass, -2.24, 1.85, wz));
      gh.add(box(0.08, 1.15, 1.45, ghGlass, 2.24, 1.85, wz));
    });
    gh.add(box(1.55, 1.15, 0.08, ghGlass, 0.85, 1.85, 1.84));
    gh.add(box(1.15, 2.15, 0.09, getMat('portGuardDoor', 0x3b494e), -0.85, 1.16, 1.82));
    addShopSign(gh, 'PORT SECURITY', 3.4, 0.62, 0x243844, 0xffe9b0, 0, 3.28, 1.92, 0);
    const ghLamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xffe2a2 }));
    ghLamp.position.set(-2.18, 3.12, 0);
    gh.add(ghLamp);
    g.add(gh);
    CC.World.obstacles.push({
      x: ghX, z: ghZ, box: true, hx: 2.65, hz: 2.25, r: 3.2,
      y: padTopY, type: 'port_guardhouse', solidHeight: 4.2
    });

    // Plenty of tall yard floodlights around the perimeter and interior.
    const portLampDefs = [
      [74, -176, Math.PI / 2], [74, -194, Math.PI / 2], [74, -214, Math.PI / 2], [74, -230, Math.PI / 2],
      [131, -180, -Math.PI / 2], [131, -204, -Math.PI / 2], [130, -228, -Math.PI / 2],
      [88, -232, 0], [106, -232, 0], [104, -174, Math.PI], [108, -200, 0]
    ];
    portLampDefs.forEach(function (ld, li) {
      addParkingLotLamp(scene, ld[0], ld[1], ld[2], {
        name: 'River Port ' + (li + 1),
        baseY: padTopY, height: 10.6, armLength: 3.2,
        lightDistance: 58, poolWidth: 21, poolLength: 26,
        cameras: li === 9 ? [
          { x: portGateX, z: -168.8, yOffset: 1.3 },
          { x: 100, z: -184, yOffset: 1.4 }
        ] : null
      });
    });

    // Robo-soldier security patrols inside the fence plus armed gate sentries.
    Details.portGuards = [];
    function makePortPatrolRoute(points) {
      const cum = [0];
      for (let ri = 1; ri < points.length; ri++) {
        cum.push(cum[ri - 1] + Math.hypot(points[ri][0] - points[ri - 1][0],
          points[ri][1] - points[ri - 1][1]));
      }
      return { points: points, cum: cum, length: cum[cum.length - 1], pingPong: true };
    }
    function samplePortRoute(route, dist) {
      const L = route.length || 0.001;
      let forward = true, d = dist;
      if (route.pingPong) {
        const per = L * 2;
        let m = ((dist % per) + per) % per;
        if (m > L) { d = L - (m - L); forward = false; } else d = m;
      }
      d = Math.max(0, Math.min(L, d));
      let i = 0;
      while (i < route.cum.length - 2 && route.cum[i + 1] < d) i++;
      const a = route.points[i], b = route.points[i + 1];
      const segLen = Math.max(0.0001, route.cum[i + 1] - route.cum[i]);
      const t = Math.max(0, Math.min(1, (d - route.cum[i]) / segLen));
      const x = a[0] + (b[0] - a[0]) * t;
      const z = a[1] + (b[1] - a[1]) * t;
      let dx = b[0] - a[0], dz = b[1] - a[1];
      if (!forward) { dx = -dx; dz = -dz; }
      return { x: x, z: z, h: Math.atan2(dx, dz) };
    }
    function addPortPatrolGuard(route, startS, speed) {
      const p0 = samplePortRoute(route, startS);
      const gd = makeEnergyRobotGuard(p0.x, p0.z, { speed: speed });
      gd.group.name = 'RiverPortRoboSoldier';
      gd.padY = padTopY;
      gd.route = route;
      gd.s = startS;
      gd.speed = speed;
      gd.group.position.set(p0.x, padTopY, p0.z);
      gd.group.rotation.y = p0.h;
      if (CC.SoldierRigs && CC.SoldierRigs.update) CC.SoldierRigs.update(gd, 0.016, 'Walk');
      Details.portGuards.push(gd);
      return gd;
    }
    const centralPatrol = makePortPatrolRoute([[102, -179], [102, -230]]);
    addPortPatrolGuard(centralPatrol, 0, 1.45);
    addPortPatrolGuard(centralPatrol, centralPatrol.length, 1.55);
    const southPatrol = makePortPatrolRoute([[78, -181], [104, -181]]);
    addPortPatrolGuard(southPatrol, 0, 1.25);
    addPortPatrolGuard(southPatrol, southPatrol.length, 1.4);
    const northPatrol = makePortPatrolRoute([[78, -231], [128, -231]]);
    addPortPatrolGuard(northPatrol, 0, 1.35);
    addPortPatrolGuard(northPatrol, northPatrol.length, 1.5);

    // The quay follows the west bank; its rotation keeps the wall and cranes
    // parallel to the shipping lane instead of pointing across the river.
    const apron = new THREE.Group();
    apron.position.set(10, 0, 0);
    apron.rotation.y = -0.16;
    site.g.add(apron);
    apron.add(box(20, 0.5, 58, apronMat, 0, -0.25, 0));
    apron.add(box(1.3, 2.6, 58, concrete, 10, -0.4, 0));
    for (let z = -26; z <= 26; z += 8) {
      apron.add(cylinder(0.26, 0.3, 1.1, 6, dark, 8.6, 0.35, z));
    }

    // Two floating berths sit between the quay and the moored ship.
    [-14, 14].forEach(function (z) {
      apron.add(box(15, 0.5, 5.2, getMat('portDock', 0x8a6a49, { map: harborWoodTexture() }), 17, 0.1, z));
      [12, 24].forEach(function (x) {
        [-2.2, 2.2].forEach(function (oz) {
          apron.add(cylinder(0.22, 0.22, 3.2, 6, steel, x, -1.35, z + oz));
        });
      });
    });

    // Gantry cranes: a pair of portal frames, a boom over the ship and a hoist.
    [-14, 14].forEach(function (z) {
      const g = new THREE.Group();
      g.position.set(12, 0, z);
      apron.add(g);
      // Crane legs are solid (world space via the apron transform).
      if (CC.World && CC.World.obstacles) {
        [-4, 4].forEach(function (oz) {
          [[9, z + oz], [17, z + oz]].forEach(function (lp) {
            const v = new THREE.Vector3(lp[0], 0, lp[1]);
            apron.localToWorld(v);
            CC.World.obstacles.push({ x: v.x, z: v.z, r: 1.1, type: 'landmark' });
          });
        });
      }
      [-4, 4].forEach(function (oz) {
        beamBetween(g, -3, 0, oz, -3, 14, oz, 0.34, crane);
        beamBetween(g, 5, 0, oz, 5, 14, oz, 0.34, crane);
        beamBetween(g, -3, 14, oz, 5, 14, oz, 0.28, crane);
      });
      beamBetween(g, -3, 14, -4, -3, 14, 4, 0.24, crane);
      beamBetween(g, 5, 14, -4, 5, 14, 4, 0.24, crane);
      beamBetween(g, 5, 14, 0, 25, 12, 0, 0.3, crane);
      beamBetween(g, -3, 14, 0, -10, 12, 0, 0.22, crane);
      beamBetween(g, 16, 13.2, 0, 16, 4.6, 0, 0.06, dark);
      g.add(box(2.2, 0.6, 3.2, dark, 16, 4.2, 0));
    });

    // Shipping containers use the supplied Dark Ruin Games low-poly pack.
    // Stacks stay on the same apron bays as before; 40ft units fill the north
    // pair of bays and 20ft units (plus the open yellow unit) fill the south.
    const MA = CC.ModelAdapter || null;
    const container20Models = [
      'sk_port_container_blue20', 'sk_port_container_green20',
      'sk_port_container_grey20', 'sk_port_container_maroon20',
      'sk_port_container_orange20'
    ];
    const container40Models = [
      'sk_port_container_blue40', 'sk_port_container_red40',
      'sk_port_container_teal40'
    ];
    const apronYaw = -0.16;
    const apronCos = Math.cos(apronYaw), apronSin = Math.sin(apronYaw);
    function apronWorldXZ(lx, lz) {
      return {
        x: q.x + 10 + lx * apronCos + lz * apronSin,
        z: q.z - lx * apronSin + lz * apronCos
      };
    }
    function queuePortContainer(modelId, lx, ly, lz, fallbackColor) {
      const wp = apronWorldXZ(lx, lz);
      if (MA && typeof MA.canInstance === 'function' && MA.canInstance(modelId) &&
          MA.queueInstance(modelId, {
            x: wp.x, y: portY + ly, z: wp.z, rotation: apronYaw
          })) {
        Details.portContainers = (Details.portContainers || 0) + 1;
        return true;
      }
      // Procedural fallback only if the container GLB pack failed to load.
      const c = getMat('portContainerFallback' + (fallbackColor % 4),
        containerColors[fallbackColor % 4]);
      apron.add(box(2.6, 2.62, modelId.indexOf('40') >= 0 ? 12.56 : 6.42,
        c, lx, ly + 1.31, lz));
      return false;
    }
    const containerStacks = [
      { x: -7, z: -21.0, levels: 3, size: 40, start: 0 },
      { x: -2, z: -21.0, levels: 3, size: 40, start: 1 },
      { x: -7, z: 13.2, levels: 3, size: 20, start: 2 },
      { x: -2, z: 13.2, levels: 2, size: 20, start: 1 },
      { x: -7, z: 20.4, levels: 2, size: 20, start: 4 },
      { x: -2, z: 20.4, levels: 1, size: 20, start: 0, open: true }
    ];
    containerStacks.forEach(function (stack) {
      const models = stack.size === 40 ? container40Models : container20Models;
      for (let level = 0; level < stack.levels; level++) {
        const isOpen = stack.open && level === 0;
        const modelId = isOpen ? 'sk_port_container_yellow20_open'
          : models[(stack.start + level) % models.length];
        queuePortContainer(modelId, stack.x, level * 2.62, stack.z,
          stack.start + level);
      }
      // Solid stack footprints (oriented boxes matching the apron rotation).
      if (CC.World && CC.World.obstacles) {
        const wp = apronWorldXZ(stack.x, stack.z);
        const open = !!stack.open;
        CC.World.obstacles.push({
          x: wp.x, z: wp.z, box: true, rot: apronYaw,
          hx: open ? 3.29 : 1.3,
          hz: open ? 3.762 : (stack.size === 40 ? 6.28 : 3.21),
          y: padTopY, solidHeight: stack.levels * 2.62,
          type: 'port_container'
        });
      }
    });

    const shed = new THREE.Group();
    shed.position.set(-30, 0, -8);
    site.g.add(shed);
    const P = CC.PSXBuildings || null;
    let shedRoof = null;
    if (P) {
      shed.add(box(14, 7, 20, P.wallMaterial('corrugated', 0xd8d8cf), 0, 3.5, 0));
      shedRoof = box(15.5, 0.5, 21.5, P.roofMaterial('tin', 0x8d989b), 0, 7.25, 0);
      shed.add(shedRoof);
      P.decorateIndustrial(shed, {
        name: 'RIVER PORT', sub: 'CARGO TERMINAL', noSign: true, w: 14, h: 7, d: 20,
        x: 0, z: 0, front: 10.0 + 0.02, bays: 2, trim: 0xb9b8ac,
        doorColor: 0xb4bcbc, roofY: 7.5, signW: 12, signY: 8.5,
        signBg: '#2f5d70', signFg: '#ffe9b0', loadingDock: true
      });
    } else {
      shed.add(box(14, 7, 20, wall, 0, 3.5, 0));
      shedRoof = box(15.5, 0.5, 21.5, concrete, 0, 7.25, 0);
      shed.add(shedRoof);
    }
    if (CC.createPortCityCargoSign) {
      site.g.updateMatrixWorld(true);
      const cargoSign = CC.createPortCityCargoSign({
        dockLabel: 'DOCK 4',
        includeColliders: true,
        isNight: !!(CC.Weather && U.clamp(CC.Weather.night || 0, 0, 1) > 0.5)
      });
      scene.add(cargoSign);
      cargoSign.mountOnBuilding(shedRoof, { x: 0, z: 0 }, 0);
      Details.portCityCargoSign = cargoSign;
    }
    // The North Carolina Ports sign stands outside the security fence on the
    // east shoulder of River Port Road just before the gate approach. Facing
    // south (default +Z face) it greets drivers heading north into the port.
    const portSignX = 96.2, portSignZ = -165.5;
    if (CC.createNorthCarolinaPortsSign) {
      const portsSign = CC.createNorthCarolinaPortsSign({
        isNight: true, doubleSided: true, enablePointLight: false,
        psxJitter: false, scale: 1
      });
      portsSign.position.set(portLocalX(portSignX), 0, portLocalZ(portSignZ));
      site.g.add(portsSign);
      Details.northCarolinaPortsSign = portsSign;
    } else {
      servicePylon(site.g, 'RIVER PORT', portLocalX(portSignX),
        portLocalZ(portSignZ), 0x2f5d70, 0xffe9b0, 12);
    }
    if (CC.World && CC.World.obstacles) {
      CC.World.obstacles.push({
        x: portSignX, z: portSignZ, r: 0.65,
        y: CC.heightAt ? CC.heightAt(portSignX, portSignZ) : portY,
        type: 'sign', solidHeight: 8.9
      });
    }

    // A berthed ship makes the terminal read as a working cargo port. The
    // roaming cargo ships share the same lane and dock at these berths.
    const ship = new THREE.Group();
    // Parked at the south berth so inbound ships have the north berth free.
    // Leave enough longitudinal clearance for the visiting freighter's hull.
    ship.position.set(16, 0, -30);
    apron.add(ship);
    ship.add(box(5.6, 2.6, 34, getMat('portShipHull', 0x33424c), 0, 0.5, 0));
    const bow = new THREE.Mesh(new THREE.ConeGeometry(2.8, 5, 4),
      getMat('portShipHull', 0x33424c));
    bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 0.5, 19);
    ship.add(bow);
    const shipDeckY = 1.68;
    const shipContainers = [
      { id: 'sk_port_container_red40', x: -1.35, y: shipDeckY, z: -7.8 },
      { id: 'sk_port_container_teal40', x: 1.35, y: shipDeckY, z: -7.8 },
      { id: 'sk_port_container_blue20', x: -1.35, y: shipDeckY, z: 3.2 },
      { id: 'sk_port_container_orange20', x: 1.35, y: shipDeckY, z: 3.2 },
      { id: 'sk_port_container_blue20', x: -1.35, y: shipDeckY + 2.62, z: -7.8 },
      { id: 'sk_port_container_grey20', x: 1.35, y: shipDeckY + 2.62, z: -7.8 }
    ];
    shipContainers.forEach(function (sc, si) {
      const placed = addSketchfabDetail(ship, sc.id, 'port_container',
        sc.x, sc.y, sc.z, 0, 1);
      if (placed) {
        Details.portContainers = (Details.portContainers || 0) + 1;
      } else {
        const c = getMat('portShipContainer' + (si % 4), containerColors[si % 4]);
        const is40 = sc.id.indexOf('40') >= 0;
        ship.add(box(2.6, 2.62, is40 ? 12.56 : 6.42, c,
          sc.x, sc.y + 1.31, sc.z));
      }
    });
    ship.add(box(3, 2.4, 3, getMat('portShipCabin', 0xe6e2d6), 0, 3.2, 12));
    ship.traverse(function (o) { o.userData.dynamic = true; });
    if (CC.StormSystem && CC.StormSystem.ready && CC.StormSystem.registerFloatingBody) {
      CC.StormSystem.registerFloatingBody(ship, {
        halfLength: 16.0, halfWidth: 2.8, forwardAxis: 'z',
        centerOffsetY: -0.34, stiffness: 30, buoyancyFactor: 2.0,
        maxDepth: 2.2, verticalDamping: 4.6,
        pitchStiffness: 0.9, rollStiffness: 1.1, angularDamping: 2.4
      });
    } else Details.floatingBodies.push(ship);

    serviceObstacle(site, -30, -8, 12);
    serviceObstacle(site, -6, -22, 6);
    serviceObstacle(site, -6, 24, 6);
    serviceDone(site);
  }

  // Lit channel markers are instanced: four meshes for the whole river instead
  // of one object per buoy. Red sits on the right when returning to port.
  function buildPalmLoopPylons(scene) {
    // Road crosses river at grade here; add pylons for support with a center gap for boats.
    const pts = [[196,264],[192,266],[188,268]];
    const concrete = getMat('bridgeConcrete', 0x8d9290, { map: CC.TextureGenerator ? CC.TextureGenerator.concrete() : null });
    const steel = getMat('bridgeSteel', 0x535b60);
    pts.forEach(function (p, i) {
      const x = p[0], z = p[1];
      if (CC.coast && CC.coast.isWater && CC.coast.isWater(x, z)) return; // center gap for boat traffic
      const groundY = CC.groundHeightAt ? CC.groundHeightAt(x, z) : CC.heightAt(x, z);
      const roadY = CC.heightAt(x, z);
      const h = Math.max(1.2, roadY - groundY + 1.2);
      [-1, 1].forEach(function (side) {
        const px = x + side * 4.2;
        const pz = z;
        const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, h, 8), concrete);
        pylon.position.set(px, groundY + h * 0.5 - 0.1, pz);
        pylon.castShadow = false; pylon.receiveShadow = true;
        scene.add(pylon);
        scene.add(box(0.8, 0.25, 0.8, steel, px, roadY - 0.2, pz));
      });
      scene.add(box(8.8, 0.28, 0.7, steel, x, roadY - 0.28, z));
    });
  }

  function buildChannelMarkers(scene) {
    const markers = CC.channelMarkers || [];
    if (!markers.length) return;
    const dummy = new THREE.Object3D();
    const lightMats = { red: null, green: null };
    const animGroups = {};
    ['red', 'green'].forEach(function (color) {
      const group = markers.filter(function (m) { return m.color === color; });
      if (!group.length) return;
      const bodyMat = getMat('channelBuoy' + color,
        color === 'red' ? 0xc94138 : 0x2f9d63);
      const lightMat = mat(color === 'red' ? 0xff4b40 : 0x4dffa0, {
        emissive: color === 'red' ? 0xd21d14 : 0x0fbf62,
        emissiveIntensity: 0.4
      });
      lightMats[color] = lightMat;
      const bodies = new THREE.InstancedMesh(
        new THREE.ConeGeometry(0.85, 2.4, 7), bodyMat, group.length);
      const lights = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.42, 7, 5), lightMat, group.length);
      bodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      lights.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const items = group.map(function (m, i) {
        return {
          x: m.x, z: m.z,
          phase: i * 1.37 + (color === 'red' ? 0 : 1.9),
          yaw: (i * 2.399) % (Math.PI * 2)
        };
      });
      animGroups[color] = { bodies: bodies, lights: lights, items: items };
      bodies.frustumCulled = false;
      lights.frustumCulled = false;
      bodies.name = 'ChannelBuoys_' + color;
      lights.name = 'ChannelBuoyLights_' + color;
      scene.add(bodies);
      scene.add(lights);
    });
    Details.channelLights = lightMats;
    Details.channelBuoyGroups = animGroups;
    Details.channelBuoyDummy = new THREE.Object3D();
    Details.channelBuoys = markers.length;
    Details.channelBuoysOriginal = CC.channelMarkersOriginal || markers.length;
    Details.updateChannelBuoys(0);
  }

  // Per-frame bobbing + wave-tilt for the remaining channel markers. The
  // flashing beacon lights are animated by Details.update() via channelLights.
  Details.updateChannelBuoys = function (time) {
    const groups = Details.channelBuoyGroups;
    if (!groups) return;
    const dummy = Details.channelBuoyDummy ||
      (Details.channelBuoyDummy = new THREE.Object3D());
    const t = Number(time) || 0;
    const seaY = (C && typeof C.SEA_LEVEL === 'number') ? C.SEA_LEVEL : 0;
    const hasWater = CC.RetroWater && CC.RetroWater.waterYFor && CC.RetroWater.getWaterHeight;
    for (const color in groups) {
      const g = groups[color];
      if (!g) continue;
      const items = g.items;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const wy = hasWater
          ? CC.RetroWater.waterYFor(it.x, it.z, t, 0.12)
          : seaY + Math.sin(t * 1.8 + it.phase) * 0.12;
        const tiltX = Math.cos(t * 1.1 + it.phase) * 0.06;
        const tiltZ = Math.sin(t * 1.3 + it.phase) * 0.05 +
          (hasWater ? (CC.RetroWater.getWaterHeight(it.x + 1, it.z, t) -
                       CC.RetroWater.getWaterHeight(it.x - 1, it.z, t)) * 0.08 : 0);
        dummy.position.set(it.x, wy + 1.0, it.z);
        dummy.rotation.set(tiltX, it.yaw, tiltZ);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        g.bodies.setMatrixAt(i, dummy.matrix);
        dummy.position.y = wy + 2.5;
        dummy.updateMatrix();
        g.lights.setMatrixAt(i, dummy.matrix);
      }
      g.bodies.instanceMatrix.needsUpdate = true;
      g.lights.instanceMatrix.needsUpdate = true;
    }
  };

  function buildCommunityServices(scene) {
    serviceScene = scene;
    buildCommunityShops();
    buildMotel(scene);
    collectNightlifeSpots();
    buildWaterTreatment();
    buildFuelStorage();
    buildAirport();
    buildMilitaryOutpost();
    buildWaterTowerSite();
    buildCemetery();
    // buildChurch(); removed
    buildSpiritualSign(scene);
    buildHospital();
    buildPoliceStation();
    buildBoatyard();
    buildDogPark();
    buildPowerStation();
    buildSatelliteDishes();
    buildAirDefense();
    buildWalmart();
    buildDukeEnergyPlant();
    buildDukeEnergyParking();
    buildWalkingStream();
    buildBeaconSeafood();
    buildRealtyOffice(scene);
    buildPort(scene);
    buildPalmLoopPylons(scene);
    buildChannelMarkers(scene);
    serviceScene = null;
  }

  function makeMooredBoat(color) {
    const g = new THREE.Group();
    const hull = getMat('marinaHull' + color, color);
    g.add(box(2.1, 0.65, 5.0, hull, 0, 0.35, 0));
    const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 1.05, 2.2, 4), hull);
    bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 0.35, 3.3);
    g.add(bow);
    g.add(box(1.7, 0.7, 1.6, getMat('marinaCabin', 0xf1ede0), 0, 1.0, -0.4));
    g.add(box(1.8, 0.12, 4.6, getMat('marinaDeck', 0xd7c59e), 0, 0.72, 0.2));
    attachSketchfabProp(g, 'boat', { seed: 'mooredBoat' });
    return g;
  }

  function makeFishingTrawler(color, deckColor) {
    const g = new THREE.Group();
    const hull = getMat('trawlHull' + color, color);
    const deck = getMat('trawlDeck' + (deckColor||0), deckColor || 0xbfae8f);
    const cabin = getMat('trawlCabin', 0xe8e2d2);
    g.add(box(3.8, 1.2, 12.5, hull, 0, 0.55, 0));
    const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 1.9, 3.2, 4), hull);
    bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 0.55, 7.6);
    g.add(bow);
    g.add(box(4.0, 0.18, 12.8, deck, 0, 1.15, 0.2));
    g.add(box(2.8, 2.0, 3.0, cabin, 0, 2.2, -2.8));
    g.add(box(2.9, 0.14, 3.2, getMat('trawlCabRoof', 0x7a8a96), 0, 3.25, -2.8));
    // wheelhouse windows
    [-0.7, 0.7].forEach(function (x) {
      g.add(box(0.8, 0.6, 0.08, getMat('trawlGlass', 0x9fc4cd, { emissive: 0x183541 }), x, 2.45, -1.28));
    });
    g.add(box(1.4, 0.5, 0.08, getMat('trawlGlass', 0x9fc4cd, { emissive: 0x183541 }), 0, 2.45, -4.34));
    // mast/boom
    g.add(cylinder(0.12, 0.16, 6.5, 6, getMat('trawlMast', 0x6b6058), 0, 4.2, 0.5));
    g.add(box(0.12, 0.12, 5.5, getMat('trawlBoom', 0x7a6a5a), 0, 5.4, 2.8));
    // net/reel area
    g.add(box(2.2, 0.8, 2.2, getMat('trawlReel', 0x5f6770), 0, 1.55, 3.2));
    g.add(box(1.8, 0.5, 1.4, getMat('trawlNet', 0x6f7a5a), 0, 1.4, 5.0));
    return g;
  }

  // Concrete waterfront bulkhead wrapping the marina's southwest shoreline:
  // starts beside the boatyard service shed, runs south along the bay edge,
  // breaks at the boat ramp, then resumes around the corner just past it.
  function buildMarinaBulkhead(scene, launch) {
    const bulk = new THREE.Group();
    bulk.name = 'MarinaSouthwestBulkhead';
    const concreteTex = pixelTexture('marinaBulkheadConcrete', 64, 64, function (g) {
      g.fillStyle = '#8f938c';
      g.fillRect(0, 0, 64, 64);
      let seed = 7741;
      for (let i = 0; i < 720; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const x = seed & 63;
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const y = seed & 63;
        const v = 112 + ((seed >>> 8) % 52);
        g.fillStyle = 'rgb(' + (v - 2) + ',' + v + ',' + (v - 6) + ')';
        g.fillRect(x, y, 1 + (i % 2 ? 1 : 0), 1);
      }
      // Formwork seams and damp staining near the waterline.
      g.fillStyle = 'rgba(46,52,48,0.42)';
      for (let y = 8; y < 64; y += 16) g.fillRect(0, y, 64, 1);
      for (let x = 5; x < 64; x += 20) g.fillRect(x, 0, 1, 64);
      g.fillStyle = 'rgba(43,63,50,0.45)';
      g.fillRect(0, 47, 64, 5);
      g.fillStyle = 'rgba(126,139,126,0.28)';
      g.fillRect(0, 0, 64, 2);
    });
    const wallMat = getMat('marinaBulkheadWall', 0xe2e4dc, { map: concreteTex });
    const capMat = getMat('marinaBulkheadCap', 0xc4c5b8, { map: concreteTex });
    const wetMat = getMat('marinaBulkheadWet', 0x6f7d69, { map: concreteTex });
    const seamMat = getMat('marinaBulkheadSeam', 0x6f756d);
    const bollardMat = getMat('marinaBulkheadBollard', 0x353d40);

    function shoreLineX(z) {
      if (CC.coast && typeof CC.coast.westLine === 'function') return CC.coast.westLine(z);
      const IM = CC.ImageMap;
      return IM && typeof IM.shoreLine === 'function' ? IM.shoreLine(z) : -296;
    }

    const rampHalf = Math.max(5.5, (launch.w || 12) * 0.5);
    const rampNorth = launch.z - rampHalf - 0.35;
    const rampSouth = launch.z + rampHalf + 0.35;
    const northZ = [43.0, 47.0, 51.0, 55.0, 59.0, 63.5, 68.0, 72.5, 77.0, 81.5, 85.5, rampNorth];
    const southZ = [rampSouth, 104.2, 107.0, 109.8, 112.6, 115.2];
    const sections = [northZ, southZ];
    const obstaclePts = [];

    sections.forEach(function (zs) {
      const pts = zs.map(function (z) {
        return { x: shoreLineX(z) + 0.08, z: z };
      });
      pts.forEach(function (p, pi) {
        if (pi > 0) {
          const a = pts[pi - 1];
          const dx = p.x - a.x, dz = p.z - a.z;
          const len = Math.hypot(dx, dz) || 0.1;
          const mx = (a.x + p.x) * 0.5, mz = (a.z + p.z) * 0.5;
          const yaw = Math.atan2(dx, dz);
          const wall = box(0.95, 2.05, len + 0.06, wallMat, mx, 0.375, mz);
          wall.rotation.y = yaw;
          wall.name = 'MarinaBulkheadWall';
          bulk.add(wall);
          const wet = box(0.98, 0.88, len + 0.08, wetMat, mx, -0.18, mz);
          wet.rotation.y = yaw;
          wet.name = 'MarinaBulkheadWaterline';
          bulk.add(wet);
          const cap = box(1.18, 0.18, len + 0.12, capMat, mx, 1.49, mz);
          cap.rotation.y = yaw;
          cap.receiveShadow = true;
          cap.name = 'MarinaBulkheadCap';
          bulk.add(cap);
          // Expansion seam at each joint.
          const seam = box(0.975, 1.92, 0.13, seamMat, a.x, 0.34, a.z);
          seam.rotation.y = yaw;
          seam.name = 'MarinaBulkheadSeam';
          bulk.add(seam);
          // Collision markers along the wall (boat ramp stays open).
          const steps = Math.max(1, Math.round(len / 2.4));
          for (let si = 0; si < steps; si++) {
            const t = (si + 0.5) / steps;
            obstaclePts.push({ x: a.x + dx * t, z: a.z + dz * t, r: 0.72 });
          }
        }
      });
      // Chunky end pier blocks at the service building, ramp mouth and corner.
      [pts[0], pts[pts.length - 1]].forEach(function (p) {
        const pier = box(1.15, 2.18, 1.15, capMat, p.x, 0.44, p.z);
        pier.name = 'MarinaBulkheadEndPier';
        bulk.add(pier);
      });
    });

    // Backfill the strip behind the bulkhead where the coarse terrain mesh
    // dips below the shore (leaving open water between the wall and the
    // beach). The concrete apron overlaps both the cap and the ground and is
    // registered as a solid walkable surface patch.
    const backfillMat = new THREE.MeshLambertMaterial({
      color: 0xffffff, map: concreteTex, side: THREE.DoubleSide, flatShading: true
    });
    backfillMat.name = 'marinaBulkheadBackfill';
    const backfillGroup = new THREE.Group();
    backfillGroup.name = 'MarinaBulkheadBackfill';
    function buildBulkheadBackfill(zs) {
      const zStart = zs[0], zEnd = zs[zs.length - 1];
      if (!(zEnd > zStart + 0.5)) return;
      const rowsN = Math.max(2, Math.ceil((zEnd - zStart) / 1.0));
      const rows = [];
      const meshGround = function (x, z) {
        return CC.meshGroundHeightAt ? CC.meshGroundHeightAt(x, z) : CC.heightAt(x, z);
      };
      for (let i = 0; i <= rowsN; i++) {
        const z = zStart + (zEnd - zStart) * i / rowsN;
        const shore = shoreLineX(z);
        const xIn = shore + 0.08 + 0.52;
        let w = 0.55;
        if (meshGround(xIn + 0.22, z) < 1.12) {
          let found = false;
          for (let x = xIn + 0.22; x <= xIn + 11; x += 0.25) {
            if (meshGround(x, z) >= 1.12) {
              w = Math.max(0.55, x + 0.7 - xIn);
              found = true;
              break;
            }
          }
          if (!found) w = 7.4;
        }
        rows.push({ z: z, x: xIn, w: w });
      }
      // Smooth the outer fill edge so gaps taper cleanly instead of stepping.
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 1; i < rows.length; i++) rows[i].w = Math.max(rows[i].w, rows[i - 1].w - 0.45);
        for (let i = rows.length - 2; i >= 0; i--) rows[i].w = Math.max(rows[i].w, rows[i + 1].w - 0.45);
      }
      const rawW = rows.map(function (r) { return r.w; });
      for (let i = 1; i < rows.length - 1; i++) {
        rows[i].w = (rawW[i - 1] + rawW[i] * 2 + rawW[i + 1]) * 0.25;
      }
      const topY = 1.225;
      const pos = [], uv = [], idx = [];
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i], xOut = r.x + r.w;
        pos.push(r.x, topY, r.z, xOut, topY, r.z);
        uv.push(r.x / 2, r.z / 2, xOut / 2, r.z / 2);
      }
      for (let i = 0; i < rows.length - 1; i++) {
        const a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
      const tBase = rows.length * 2;
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i], xOut = r.x + r.w;
        pos.push(xOut, topY, r.z, xOut, -1.2, r.z);
        uv.push(xOut / 2, r.z / 2, xOut / 2, r.z / 2 + 0.5);
      }
      for (let i = 0; i < rows.length - 1; i++) {
        const a = tBase + i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, backfillMat);
      mesh.name = 'MarinaBulkheadBackfillMesh';
      mesh.receiveShadow = true;
      mesh.userData.paved = true;
      backfillGroup.add(mesh);
      for (let i = 0; i < rows.length - 1; i++) {
        const a = rows[i], b = rows[i + 1];
        const minX = Math.min(a.x, b.x), maxX = Math.max(a.x + a.w, b.x + b.w);
        addSurfacePatchRect((minX + maxX) * 0.5, (a.z + b.z) * 0.5,
          Math.max(0.25, (maxX - minX) * 0.5), Math.abs(b.z - a.z) * 0.5 + 0.08,
          topY, 0);
      }
    }
    buildBulkheadBackfill(northZ);
    buildBulkheadBackfill(southZ);
    bulk.add(backfillGroup);

    // Low-poly mooring bollards along the cap.
    [49, 60, 71, 82, 105.5, 112.0].forEach(function (z) {
      const x = shoreLineX(z) + 0.08;
      const post = cylinder(0.15, 0.18, 0.42, 6, bollardMat, x, 1.79, z);
      post.name = 'MarinaBulkheadBollard';
      bulk.add(post);
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 6), bollardMat);
      head.position.set(x, 1.99, z);
      head.name = 'MarinaBulkheadBollardHead';
      bulk.add(head);
    });

    scene.add(bulk);
    if (CC.World && CC.World.obstacles) {
      obstaclePts.forEach(function (o) {
        CC.World.obstacles.push({ x: o.x, z: o.z, r: o.r, type: 'marina_bulkhead' });
      });
    }
    bulk.userData.batchableRoot = true;
    Details.marinaBulkhead = bulk;
    return bulk;
  }

  function ensureMarinaFuelHud() {
    if (Details._marinaFuelHud) return Details._marinaFuelHud;
    let wrap = document.getElementById('marinaFuelHud');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'marinaFuelHud';
      wrap.style.cssText = [
        'position:fixed', 'left:50%', 'bottom:118px', 'transform:translateX(-50%)',
        'z-index:9000', 'display:none', 'min-width:310px', 'padding:8px 14px 10px',
        'background:rgba(4,12,22,0.88)', 'border:2px solid #ffd27d',
        'box-shadow:0 0 0 2px #0a1826,0 0 18px rgba(255,210,125,0.28)',
        'color:#f6edcf', 'font:700 13px/1.2 "Courier New",monospace',
        'letter-spacing:1px', 'text-align:center', 'pointer-events:none'
      ].join(';');
      wrap.innerHTML =
        '<div id="marinaFuelText" style="margin-bottom:6px"></div>' +
        '<div style="height:9px;background:#12263a;border:1px solid #5b7890">' +
        '<div id="marinaFuelBar" style="height:100%;width:0%;background:linear-gradient(90deg,#ffb347,#ffe6a3)"></div></div>';
      const root = document.getElementById('hud') || document.body;
      root.appendChild(wrap);
    }
    Details._marinaFuelHud = {
      wrap: wrap,
      text: document.getElementById('marinaFuelText'),
      bar: document.getElementById('marinaFuelBar')
    };
    return Details._marinaFuelHud;
  }
  function updateMarinaFuelHud(state) {
    const hud = ensureMarinaFuelHud();
    if (!hud || !hud.wrap) return;
    if (!state || !state.visible) {
      hud.wrap.style.display = 'none';
      return;
    }
    hud.wrap.style.display = 'block';
    hud.text.textContent = state.text || '';
    hud.text.style.color = state.isRefueling ? '#ffe9ad' : '#f6edcf';
    hud.bar.style.width = Math.round((Number(state.progress) || 0) * 100) + '%';
  }

  function buildMarina(scene) {
    const launch = (CC.World.imageLandmarks || []).filter(function (l) { return l.type === 'launch'; })[0] ||
      { x: -291, z: 95 };
    const z0 = launch.z;
    let shoreX = launch.x - 40;
    for (let x = launch.x - 4; x > launch.x - 110; x -= 2) {
      if (CC.coast.isWater(x, z0)) { shoreX = x; break; }
    }
    const isNight = CC.Weather ? (CC.Weather.night || 0) > 0.35 : false;
    const dockX = shoreX + 3;
    const seaY = (C && typeof C.SEA_LEVEL === 'number') ? C.SEA_LEVEL : 0;

    let marinaDock = null;
    let slipCount = 0;
    let marinaSpawn = { x: shoreX - 22, z: z0 + 14, heading: -Math.PI / 2 };
    if (CC.createMarinaDock) {
      marinaDock = CC.createMarinaDock({
        position: { x: dockX, y: seaY, z: z0 },
        rotationY: -Math.PI / 2,
        slipPairs: 4,
        slipWidth: 8.0,
        fingerLength: 8.5,
        hasFuelCanopy: true,
        hasShoreShack: true,
        isNight: isNight,
        mooredBoats: [
          { slipIndex: 0, type: 'fishing_skiff', hullColor: '#9e2a2b' },
          { slipIndex: 2, type: 'cabin_cruiser', hullColor: '#f4f1de' },
          { slipIndex: 5, type: 'cabin_cruiser', hullColor: '#2b4c7e' },
          { slipIndex: 7, type: 'fishing_skiff', hullColor: '#e09f3e' }
        ]
      });
      marinaDock.name = 'HarborMarinaDock';
      scene.add(marinaDock);
      Details.marinaDock = marinaDock;
      // The dock structure is static; only the moored boats bob and turn
      // their radar, so flag those subtrees dynamic and let StaticBatcher
      // collapse the hundreds of dock planks/props.
      (marinaDock.userData._boatBobbers || []).forEach(function (e) {
        if (!e || !e.boat) return;
        e.boat.traverse(function (o) { o.userData = o.userData || {}; o.userData.dynamic = true; });
      });
      (marinaDock.userData.mooredBoats || []).forEach(function (boat) {
        if (!boat) return;
        boat.traverse(function (o) { o.userData = o.userData || {}; o.userData.dynamic = true; });
      });
      marinaDock.userData.batchableRoot = true;
      slipCount = marinaDock.userData.boatSlipZones ? marinaDock.userData.boatSlipZones.length : 8;
      marinaDock.updateMatrixWorld(true);
      const sp = marinaDock.localToWorld(new THREE.Vector3(0, 0, 72));
      marinaSpawn = { x: sp.x, z: sp.z, heading: Math.PI / 2 };

      if (CC.MarinaFuelSystem) {
        Details.marinaFuelSystem = new CC.MarinaFuelSystem({
          dockGroup: marinaDock,
          autoRefuel: false,
          freeFuel: false,
          pricePerUnit: 2,
          refuelRate: 18,
          onPromptChange: updateMarinaFuelHud
        });
        Details.marinaFuelSystem.isNight = isNight;
      }
      // Shore shack and main walkway post obstacles for land-side collision.
      if (CC.World && CC.World.obstacles) {
        const sb = marinaDock.userData.colliders && marinaDock.userData.colliders.shackBox;
        if (sb) {
          const c = sb.getCenter(new THREE.Vector3());
          const w = marinaDock.localToWorld(c.clone());
          CC.World.obstacles.push({ x: w.x, z: w.z, r: 2.6, type: 'marina_shack' });
        }
      }
    }

    // Large lighted HARBOR MARINA timber-piling sign near the dock approach.
    if (CC.createHarborMarinaSign) {
      const signX = shoreX + 9, signZ = z0 + 9;
      const signY = typeof CC.heightAt === 'function' ? CC.heightAt(signX, signZ) : 0;
      const marinaSign = CC.createHarborMarinaSign({
        position: { x: signX, y: signY, z: signZ },
        rotationY: Math.PI / 2,
        isNight: isNight
      });
      marinaSign.name = 'HarborMarinaSign';
      scene.add(marinaSign);
      marinaSign.updateColliders();
      if (CC.World && CC.World.obstacles) {
        marinaSign.userData.colliders.forEach(function (c) {
          CC.World.obstacles.push({
            x: c.x, z: c.z, r: c.radius, y0: c.y0, y1: c.y1,
            type: 'marina_sign_post'
          });
        });
      }
      Details.marinaSign = marinaSign;
    }

    buildMarinaBulkhead(scene, launch);
    // Dockside seafood cargo staging by the boatyard/bulkhead, plus a loaded
    // hand truck ready to wheel crates down to the marina vehicles.
    if (CC.createSeafoodCrateCluster) {
      const cy = CC.getSurfaceHeight
        ? CC.getSurfaceHeight(-284, 110, { surface: 'grass', mode: 'pedestrian' })
        : CC.heightAt(-284, 110);
      const cluster = CC.createSeafoodCrateCluster({
        count: 3, stacked: true, x: -284, y: cy, z: 110, rotationY: 0.38,
        seed: 4421, name: 'HarborDockSeafoodCrateStack'
      });
      scene.add(cluster);
      Details.harborCrateCluster = cluster;
    }
    if (CC.createHandTruck) {
      const hy = CC.getSurfaceHeight
        ? CC.getSurfaceHeight(-281.4, 111.2, { surface: 'grass', mode: 'pedestrian' })
        : CC.heightAt(-281.4, 111.2);
      const truck = CC.createHandTruck({
        loaded: true, tiltAngle: 0.42, crateScale: 0.55,
        name: 'HarborLoadedHandTruck'
      });
      truck.position.set(-281.4, hy, 111.2);
      truck.rotation.y = -0.72;
      scene.add(truck);
      Details.harborHandTruck = truck;
    }
    CC.marinaSpawn = marinaSpawn;
    CC.launchSpawn = { x: launch.x + 5, z: z0, heading: Math.PI / 2 };
    Details.marina = {
      x: shoreX, z: z0, slips: slipCount,
      dockX: dockX, dockZ: z0, dock: marinaDock,
      fuelSystem: Details.marinaFuelSystem || null
    };
  }

  /* ---------- animated water overlay for the baked map ---------- */
  // The old noise-texture shader was removed. The shared retro-water module
  // builds two masked low-poly planes with pixelated canvas textures and the
  // same wave equation used by buoyancy.
  function buildAnimatedWater(scene) {
    if (!CC.World.imageMode || !CC.RetroWater) return;
    // The animated plane must match the WORLD rect exactly: the alpha masks
    // are generated in WORLD coordinates (ImageMap pixels), so any padding
    // stretches their UVs and shifts every shoreline (water rendered on
    // land and dry sea — the classic misaligned-mask bug). Coverage beyond
    // the WORLD rect comes from the unmasked 8 km skirt inside RetroWater.
    CC.RetroWater.createRetroWater(scene, {
      width: C.WORLD.maxX - C.WORLD.minX,
      height: C.WORLD.maxZ - C.WORLD.minZ,
      cx: (C.WORLD.minX + C.WORLD.maxX) * 0.5,
      cz: (C.WORLD.minZ + C.WORLD.maxZ) * 0.5,
      segments: 48
    });
    Details.waterWaves = true;
  }

  /* ---------- beachgoers, umbrellas and lifeguard stations ---------- */
  function beachX(z, offset) {
    const IM = CC.ImageMap;
    const shore = IM && IM.shoreLine ? IM.shoreLine(z) : C.WORLD.minX + 120;
    return shore + (offset == null ? 16 : offset);
  }
  function addBeachUmbrella(group, x, z, color) {
    const y = CC.heightAt(x, z);
    const pole = getMat('beachUmbrellaPole', 0xd9d4c6);
    beamBetween(group, x, y, z, x, y + 3.6, z, 0.07, pole);
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.2, 10), getMat('umbrella' + color, color));
    canopy.position.set(x, y + 3.7, z);
    canopy.castShadow = true; group.add(canopy);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5), pole);
    tip.position.set(x, y + 4.35, z); group.add(tip);
  }
  function addBeachChair(group, x, z, yaw, color) {
    const y = CC.heightAt(x, z);
    const chair = new THREE.Group();
    const fabric = getMat('chairFabric' + color, color);
    const frame = getMat('chairFrame', 0x9b8570);
    chair.add(box(1.25, 0.11, 1.25, fabric, 0, 0.42, 0));
    const back = box(1.25, 1.2, 0.1, fabric, 0, 1.0, -0.6);
    back.rotation.x = -0.28; chair.add(back);
    [-0.52, 0.52].forEach(function (lx) {
      chair.add(box(0.09, 0.5, 0.09, frame, lx, 0.25, 0));
      chair.add(box(0.09, 0.95, 0.09, frame, lx, 0.65, -0.62));
    });
    chair.position.set(x, y, z);
    chair.rotation.y = yaw || 0;
    group.add(chair);
  }
  function addBeachTowel(group, x, z, yaw, color) {
    const y = CC.heightAt(x, z);
    const towel = box(1.7, 0.06, 2.4, getMat('towel' + color, color), x, y + 0.05, z);
    towel.rotation.y = yaw || 0;
    group.add(towel);
  }
  function addLifeguardStation(scene, x, z) {
    const y = CC.heightAt(x, z);
    const g = new THREE.Group();
    const wood = getMat('lifeWood', 0xc28d58);
    const red = getMat('lifeRed', 0xd9503f);
    const white = getMat('lifeWhite', 0xf2ede0);
    [-2.2, 2.2].forEach(function (ox) {
      [-1.8, 1.8].forEach(function (oz) {
        beamBetween(g, x + ox, y - 0.2, z + oz, x + ox, y + 3.4, z + oz, 0.16, wood);
      });
    });
    g.add(box(5.6, 0.3, 4.4, wood, x, y + 3.5, z));
    g.add(box(4.4, 1.1, 0.16, wood, x, y + 4.3, z - 2.0));
    g.add(box(5.8, 0.28, 4.6, red, x, y + 5.0, z));
    g.add(box(3.4, 0.14, 0.5, white, x, y + 4.4, z + 2.15));
    addShopSign(g, 'LIFEGUARD', 4.6, 1.1, 0xd9503f, 0xffffff, x, y + 5.6, z + 2.25, 0);
    // Ladder and rescue board.
    [-0.55, 0.55].forEach(function (ox) {
      beamBetween(g, x + ox, y, z + 2.6, x + ox, y + 3.5, z + 2.6, 0.07, wood);
    });
    for (let i = 0; i < 5; i++) {
      g.add(box(1.2, 0.08, 0.12, wood, x, y + 0.6 + i * 0.65, z + 2.6));
    }
    const board = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 10), white);
    board.scale.set(0.7, 2.0, 0.12);
    board.position.set(x + 3.2, y + 1.0, z);
    board.rotation.z = Math.PI / 2;
    g.add(board);
    addBeachChair(g, x, z + 1.6, 0, 0xf2c14e);
    scene.add(g);
  }
  function addVolleyballNet(scene, x, z) {
    const y = CC.heightAt(x, z);
    const g = new THREE.Group();
    const post = getMat('volleyPost', 0xd7d1c2);
    [-4.5, 4.5].forEach(function (ox) {
      beamBetween(g, x + ox, y, z, x + ox, y + 2.6, z, 0.1, post);
    });
    const lines = [];
    for (let i = 0; i <= 12; i++) {
      const px = x - 4.5 + i * 0.75;
      lines.push(px, y + 1.1, z, px, y + 2.45, z);
    }
    for (let j = 0; j <= 6; j++) {
      const py = y + 1.1 + j * 0.225;
      lines.push(x - 4.5, py, z, x + 4.5, py, z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    g.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xf5f2e8 })));
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8),
      getMat('volleyBall', 0xf2d66c));
    g.add(ball);
    scene.add(g);
    Details.beachBalls.push({ mesh: ball, base: new THREE.Vector3(x, y + 2.2, z), phase: rng() * 6.28 });
  }
  function addBeachPerson(scene, x, z, yaw, palette, wave) {
    // Preserve the old rng draws so beach/foliage placement stays identical.
    const skin = U.pick(rng, [0xe8bd96, 0xc98f62, 0xf1c9a5, 0x9b6247]);
    const pants = U.pick(rng, [0xf0e3c2, 0x6f8fa8, 0xdc8a6a]);
    const hair = U.pick(rng, [0x35291f, 0x5b3b20, 0x201a17]);
    const hat = rng() < 0.45 ? U.pick(rng, [0xf3d98a, 0xe7745e, 0x5aa7bd]) : null;
    let person = null;
    if (CC.NpcCasting && typeof CC.NpcCasting.makeFigure === 'function') {
      person = { group: CC.NpcCasting.makeFigure({
        x: x, y: CC.heightAt(x, z), z: z, rotationY: yaw || 0,
        worldX: x, worldZ: z, role: 'patron',
        adultOnly: !!wave, name: 'BeachGoer'
      }) };
    } else if (CC.CharacterFactory && CC.CharacterFactory.build) {
      person = CC.CharacterFactory.build({
        skin: skin, shirt: palette, pants: pants, hair: hair, hat: hat
      });
    }
    if (!person) return;
    person.group.position.set(x, CC.heightAt(x, z), z);
    person.group.rotation.y = yaw || 0;
    scene.add(person.group);
    if (wave) {
      // Downloaded models play their authored Idle clip; keep a harmless
      // placeholder so the wave loop and counts stay intact.
      Details.beachWavePeople.push({
        armL: new THREE.Group(), armR: new THREE.Group(),
        phase: rng() * 6.28, speed: U.randRange(rng, 1.6, 3.1)
      });
    }
  }
  function buildBeachRecreation(scene) {
    const IM = CC.ImageMap;
    const spots = [35, 70, 125, 165, 205];
    spots.forEach(function (z, i) {
      const bx = beachX(z, 14 + (i % 2) * 4);
      if (IM && IM.classify && IM.classify(bx, z) !== CLS.SAND) return;
      if (isRoad(bx, z) || !dry(bx, z)) return;
      const palettes = [0xe96f5a, 0x4ea5c4, 0xf3c34f, 0x8a72c6, 0x6fbb82];
      addBeachUmbrella(scene, bx, z, palettes[i % palettes.length]);
      addBeachChair(scene, bx + 2.4, z + 1.2, -0.4, 0xf3e6c7);
      addBeachChair(scene, bx - 2.6, z + 1.8, 0.3, 0xd9d2bb);
      addBeachTowel(scene, bx + 0.4, z + 4.0, 0.12, palettes[(i + 2) % palettes.length]);
      addBeachPerson(scene, bx + 2.4, z + 1.2, -0.4, palettes[i % palettes.length], false);
      addBeachPerson(scene, bx - 2.2, z + 3.4, 0.6, palettes[(i + 1) % palettes.length], i % 2 === 0);
      Details.beachGoers += 2;
    });
    const lifeZ = [95, 182];
    lifeZ.forEach(function (z) {
      const x = beachX(z, 20);
      if (IM && IM.classify && IM.classify(x, z) !== CLS.SAND) return;
      if (isRoad(x, z)) return;
      addLifeguardStation(scene, x, z);
      addBeachPerson(scene, x + 1.5, z + 3.2, Math.PI, 0xe45745, true);
      Details.beachGoers++;
    });
    const vz = 147;
    const vx = beachX(vz, 17);
    if ((!IM || !IM.classify || IM.classify(vx, vz) === CLS.SAND) && !isRoad(vx, vz)) {
      addVolleyballNet(scene, vx, vz);
      addBeachPerson(scene, vx - 5.6, vz + 2.5, 1.0, 0xf2c14e, true);
      addBeachPerson(scene, vx + 5.6, vz + 2.5, -1.0, 0x58a7c4, true);
      Details.beachGoers += 2;
    }
  }

  /* ---------- sea life on the bay floor ---------- */
  function mergeSeaLifeRigid(g, preserve) {
    if (CC.StaticBatcher && typeof CC.StaticBatcher.mergeRigid === 'function') {
      CC.StaticBatcher.mergeRigid(g, preserve || null);
    }
  }
  function makeFish(color) {
    const g = new THREE.Group();
    const skin = getMat('fish' + color, color);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 9, 7), skin);
    body.scale.set(0.55, 0.42, 1.5); g.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.65, 4), skin);
    tail.rotation.x = -Math.PI / 2; tail.position.z = -0.9; g.add(tail);
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 4), skin);
    fin.position.y = 0.42; fin.rotation.x = -0.5; g.add(fin);
    [-0.26, 0.26].forEach(function (ex) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 5, 4), getMat('fishEye', 0x161a1c));
      eye.position.set(ex, 0.08, 0.62); g.add(eye);
    });
    g.userData.tail = tail;
    mergeSeaLifeRigid(g, [tail]);
    return g;
  }
  function makeCrab(color) {
    const g = new THREE.Group();
    const shell = getMat('crab' + color, color);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 9, 6), shell);
    body.scale.set(1.15, 0.45, 0.85); body.position.y = 0.3; g.add(body);
    [-0.5, 0.5].forEach(function (ex) {
      const claw = new THREE.Mesh(new THREE.SphereGeometry(0.24, 7, 5), shell);
      claw.position.set(ex * 2.1, 0.35, 0.5); g.add(claw);
      for (let i = 0; i < 3; i++) {
        const leg = box(0.5, 0.07, 0.08, shell, ex * 1.5, 0.18, -0.3 + i * 0.3);
        leg.rotation.y = ex * 0.5; g.add(leg);
      }
    });
    mergeSeaLifeRigid(g);
    return g;
  }
  function makeLobster() {
    const g = new THREE.Group();
    const shell = getMat('lobsterShell', 0xc4513d);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.5, 7), shell);
    body.rotation.x = Math.PI / 2; body.position.y = 0.3; g.add(body);
    [-0.3, 0.3].forEach(function (ex) {
      const claw = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), shell);
      claw.scale.set(0.8, 0.6, 1.3); claw.position.set(ex, 0.35, 1.0); g.add(claw);
      beamBetween(g, ex, 0.3, 0.5, ex, 0.35, 0.9, 0.07, shell);
      beamBetween(g, ex * 0.7, 0.4, 0.7, ex * 1.6, 0.25, 2.0, 0.025, shell);
    });
    mergeSeaLifeRigid(g);
    return g;
  }
  function makeClam() {
    const g = new THREE.Group();
    const shell = getMat('clamShell', 0xd8c7a3);
    const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 6, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), shell);
    bottom.scale.set(1, 0.5, 1); g.add(bottom);
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), shell);
    top.scale.set(1, 0.45, 1); top.position.y = 0.05; g.add(top);
    g.userData.top = top;
    return g;
  }
  function makeStarfish() {
    const g = new THREE.Group();
    const skin = getMat('starfish', 0xe39a55);
    for (let i = 0; i < 5; i++) {
      const arm = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.1, 5), skin);
      const a = i / 5 * Math.PI * 2;
      arm.position.set(Math.cos(a) * 0.45, 0.05, Math.sin(a) * 0.45);
      arm.rotation.z = Math.PI / 2;
      arm.rotation.y = -a;
      g.add(arm);
    }
    mergeSeaLifeRigid(g);
    return g;
  }
  function buildSeaLife(scene) {
    const colors = [0xf2c14e, 0x5fa8c9, 0xe9776a, 0x9fd0c1, 0xb28ad0];
    for (let i = 0; i < 18; i++) {
      const z = U.randRange(rng, -330, 250);
      const x = (CC.coast.westLine ? CC.coast.westLine(z) : -300) - U.randRange(rng, 12, 95);
      if (x < C.WORLD.minX + 3) continue;
      const fish = makeFish(U.pick(rng, colors));
      fish.userData = {
        kind: 'fish', cx: x, cz: z, rx: U.randRange(rng, 8, 22),
        rz: U.randRange(rng, 5, 14), speed: U.randRange(rng, 0.3, 0.7),
        phase: rng() * 6.28, depth: U.randRange(rng, 1.2, 3.8)
      };
      scene.add(fish); Details.seaLife.push(fish);
    }
    const floorTypes = [makeCrab, makeCrab, makeLobster, makeClam, makeStarfish];
    for (let i = 0; i < 30; i++) {
      const z = U.randRange(rng, -330, 250);
      const x = (CC.coast.westLine ? CC.coast.westLine(z) : -300) - U.randRange(rng, 8, 90);
      if (x < C.WORLD.minX + 3) continue;
      const kind = floorTypes[i % floorTypes.length];
      const creature = kind(0xc96f4f);
      creature.position.set(x, -5.7, z);
      creature.rotation.y = rng() * 6.28;
      creature.userData = { kind: i % floorTypes.length, phase: rng() * 6.28 };
      scene.add(creature); Details.seaLife.push(creature);
    }
  }

  /* ---------- beach plants, dunes, dense forest and trails ---------- */
  function buildBeachPlants(scene) {
    const IM = CC.ImageMap, W = C.ASSET_WORLD;
    const dunes = [];
    const ponds = (IM && IM.zones && IM.zones.ponds) || [];
    // Bay Liquor: keep the lot, storefront and the ground directly behind
    // the building clear of sand dunes. Follow the live service zone because
    // the store is no longer at its original x=214 site.
    const liquor = (CC.serviceZones && CC.serviceZones().liquor) || { x: 268, z: -176, w: 28, h: 32 };
    const liquorClear = {
      x0: Math.min(liquor.x - liquor.w * 0.5 - 55, 184),
      x1: liquor.x + liquor.w * 0.5 + 20,
      z0: liquor.z - liquor.h * 0.5 - 58,
      z1: liquor.z + liquor.h * 0.5 + 10
    };
    // Golden Dragon restaurant: keep the whole lot and its surroundings
    // clear of sand dunes.
    const dragon = (CC.serviceZones && CC.serviceZones().chinese) || { x: 70, z: 70, w: 46, h: 36 };
    const dragonClear = {
      x0: dragon.x - dragon.w * 0.5 - 22,
      x1: dragon.x + dragon.w * 0.5 + 22,
      z0: dragon.z - dragon.h * 0.5 - 22,
      z1: dragon.z + dragon.h * 0.5 + 22
    };
    let attempts = 0;
    while (dunes.length < 340 && attempts < 40000) {
      attempts++;
      const x = U.randRange(rng, W.minX + 6, W.maxX - 6);
      const z = U.randRange(rng, W.minZ + 6, W.maxZ - 6);
      if (CC.World.imageMode && IM && IM.classify) {
        if (IM.classify(x, z) !== CLS.SAND) continue;
      } else if (CC.surfaceAt(x, z) !== 'sand') continue;
      const dw = CC.coast.distanceToWater(x, z);
      if (dw < 2 || dw > 34) continue;
      if (isRoad(x, z)) continue;
      if (CC.isSceneryBlocked && CC.isSceneryBlocked(x, z, 1.5)) continue;
      // Keep the whole west-side beach free of sand dunes: the working
      // waterfront between the boatyard and Deakon Seafood plus the beach
      // north of the boatyard.
      if (x < -225 && z < 248) continue;
      // No sand dunes on inland pond rims (e.g. the Heron Pond field near
      // x191,z61): their painted sand rings are not coastal beach.
      let onPondRim = false;
      for (let pi = 0; pi < ponds.length; pi++) {
        const pd = ponds[pi];
        if (Math.hypot(x - pd.x, z - pd.z) < pd.r + 45) { onPondRim = true; break; }
      }
      if (onPondRim) continue;
      // River port cleanup: no sand dunes, dune props or terrain stamps inside
      // the port footprint; its ground stays flat industrial pavement.
      if (CC.inRiverPortZone && CC.inRiverPortZone(x, z, 5)) continue;
      // Bay Liquor: no sand dunes crowding the storefront, parking forecourt
      // or the slope behind the building.
      if (x >= liquorClear.x0 && x <= liquorClear.x1 &&
          z >= liquorClear.z0 && z <= liquorClear.z1) continue;
      if (x >= dragonClear.x0 && x <= dragonClear.x1 &&
          z >= dragonClear.z0 && z <= dragonClear.z1) continue;
      dunes.push([x, z, U.randRange(rng, 1.6, 4.2)]);
    }
    function inst(geo, material, spots, placeFn, colors) {
      tiledInstances(scene, geo, material, spots, placeFn, colors, false);
    }
    inst(new THREE.IcosahedronGeometry(1, 0),
      getMat('duneSand', 0xd9c79a), dunes, function (d, s) {
        d.position.set(s[0], CC.heightAt(s[0], s[1]) + 0.15 * s[2], s[1]);
        d.rotation.set(0, rng() * 6.28, 0);
        d.scale.set(s[2] * 1.5, s[2] * 0.32, s[2]);
        // Solid + walkable: vehicles collide with the mound and
        // pedestrians ground on it instead of walking through it.
        const base = CC.heightAt(s[0], s[1]);
        if (CC.World && CC.World.obstacles) {
          CC.World.obstacles.push({ x: s[0], z: s[1], r: s[2] * 0.8, y: base, type: 'dune' });
        }
        if (CC.duneGroundAdd) CC.duneGroundAdd(s[0], s[1], s[2] * 1.3, base, base + 0.32 * s[2]);
      }, [0xe0cfa4, 0xd2bd8e, 0xe8d8b2]);
    // Coastal sea oats, dune grass and shore reeds are rendered by the
    // instanced PSXGrass system (dune / marsh species).
    Details.dunes = dunes.length;
    Details.seaGrass = 0;
  }

  function buildDenseForest(scene) {
    const IM = CC.ImageMap;
    const forests = (IM && IM.zones && IM.zones.forest) || [];
    if (!forests.length) return;
    if (CC.refreshPavedFootprints) CC.refreshPavedFootprints(scene);
    const pines = [], broads = [];
    const trailPaths = CC.natureTrailPaths ? CC.natureTrailPaths() : [];
    const trailSegments = [];
    const trailBuf = { pos: [], idx: [], uv: [] };
    const skipZones = treeSkipZones();
    const inSkipZone = function (x, z) {
      return skipZones.some(function (name) { return IM && IM.inZone && IM.inZone(x, z, name); });
    };

    trailPaths.forEach(function (runs) {
      runs.forEach(function (path) {
        let along = 0;
        for (let i = 0; i < path.length - 1; i++) {
          const a = path[i], b = path[i + 1];
          const dx = b.x - a.x, dz = b.z - a.z;
          const len = Math.hypot(dx, dz) || 1;
          const mx = (a.x + b.x) * 0.5, mz = (a.z + b.z) * 0.5;
          trailSegments.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z });
          if (inSkipZone(mx, mz) || CC.roadClearance(mx, mz, 2.1) < 1.5) {
            along += len; continue;
          }
          const nx = -dz / len * 2.1, nz = dx / len * 2.1;
          const pts = [
            [a.x + nx, a.z + nz], [a.x - nx, a.z - nz],
            [b.x - nx, b.z - nz], [b.x + nx, b.z + nz]
          ];
          const q = pts.map(function (p) {
            return [p[0], CC.heightAt(p[0], p[1]) + 0.14, p[1]];
          });
          quadUV(trailBuf, q[0], q[1], q[2], q[3], along / 5, (along + len) / 5);
          along += len;
        }
      });
    });
    commitTrailBuffer(scene, trailBuf);

    forests.forEach(function (f, fi) {
      if (fi > 2) return; // densify up to three woods
      const cx = f.x, cz = f.z, r = f.r * 0.92;
      let placed = 0, attempts = 0;
      while (placed < 900 && attempts < 24000) {
        attempts++;
        const a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * r;
        const x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
        if (!dry(x, z) || isRoad(x, z) || inPlayZone(x, z)) continue;
        if (CC.isSceneryBlocked && CC.isSceneryBlocked(x, z, 1.0)) continue;
        // Canopies overhang the dirt ribbon, so leave a generous green tunnel.
        if (CC.nearNatureTrail && CC.nearNatureTrail(x, z)) continue;
        if (!clearOfObstacles(x, z, 1.5)) continue;
        (rng() < 0.72 ? pines : broads).push([x, z, U.randRange(rng, 0.8, 1.5)]);
        placed++;
      }
    });

    const dummy = new THREE.Object3D();
    function inst(geo, material, spots, placeFn) {
      if (!spots.length) return;
      const mesh = new THREE.InstancedMesh(geo, material, spots.length);
      spots.forEach(function (s, i) {
        placeFn(dummy, s);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.castShadow = false; mesh.receiveShadow = true;
      scene.add(mesh);
    }
    const MA = CC.ModelAdapter;
    const pineModels = availableFoliageModels(['itch_tree_01', 'itch_tree_03', 'itch_tree_05', 'itch_tree_11', 'itch_tree_12']);
    const broadModels = availableFoliageModels(['itch_tree_17', 'itch_tree_19', 'itch_tree_20', 'itch_tree_23', 'itch_tree_25']);
    if (pineModels.length && MA && typeof MA.queueInstance === 'function') {
      // Billboard forest: keep the original placement and rng stream, swap
      // the hand-built cone/cylinder trees for crossed-card PSX trees.
      for (let i = 0; i < pines.length; i++) {
        const s = pines[i];
        const rot = rng() * 6.28; rng(); // trunk + crown rotations
        const id = pineModels[Math.abs(i * 7 + Math.floor(s[0] * 3 + s[1] * 5)) % pineModels.length];
        MA.queueInstance(id, {
          x: s[0], y: CC.heightAt(s[0], s[1]), z: s[1],
          rotation: rot, scale: s[2] * 0.82
        });
      }
      Details.billboardTrees = (Details.billboardTrees || 0) + pines.length;
    } else {
      inst(new THREE.CylinderGeometry(0.18, 0.26, 3.0, 5), getMat('extraTrunk', C.COLORS.trunk), pines,
        function (d, s) { d.position.set(s[0], CC.heightAt(s[0], s[1]) + 1.5 * s[2], s[1]); d.rotation.set(0, rng() * 6.28, 0); d.scale.setScalar(s[2]); });
      inst(new THREE.ConeGeometry(1.9, 5.4, 6), getMat('extraPine', C.COLORS.pine), pines,
        function (d, s) { d.position.set(s[0], CC.heightAt(s[0], s[1]) + 4.8 * s[2], s[1]); d.rotation.set(0, rng() * 6.28, 0); d.scale.setScalar(s[2]); });
    }
    if (broadModels.length && MA && typeof MA.queueInstance === 'function') {
      for (let i = 0; i < broads.length; i++) {
        const s = broads[i];
        const rot = rng() * 6.28; rng(); // trunk + crown rotations
        const id = broadModels[Math.abs(i * 11 + Math.floor(s[0] * 5 + s[1] * 3)) % broadModels.length];
        MA.queueInstance(id, {
          x: s[0], y: CC.heightAt(s[0], s[1]), z: s[1],
          rotation: rot, scale: s[2] * 0.82
        });
      }
      Details.billboardTrees = (Details.billboardTrees || 0) + broads.length;
    } else {
      inst(new THREE.CylinderGeometry(0.22, 0.3, 3.4, 6), getMat('extraTrunk', C.COLORS.trunk), broads,
        function (d, s) { d.position.set(s[0], CC.heightAt(s[0], s[1]) + 1.7 * s[2], s[1]); d.rotation.set(0, rng() * 6.28, 0); d.scale.setScalar(s[2]); });
      inst(new THREE.IcosahedronGeometry(2.3, 0), getMat('extraBroad', 0x4e8c48), broads,
        function (d, s) { d.position.set(s[0], CC.heightAt(s[0], s[1]) + 4.6 * s[2], s[1]); d.rotation.set(0, rng() * 6.28, 0); d.scale.set(s[2], s[2] * 0.85, s[2]); });
    }
    Details.denseTrees = pines.length + broads.length;
    Details.forestTrails = trailPaths.reduce(function (n, runs) { return n + runs.length; }, 0);
  }

  const FOLIAGE_BILLBOARD_PINES = ['itch_tree_01', 'itch_tree_03', 'itch_tree_05', 'itch_tree_11', 'itch_tree_12'];
  const FOLIAGE_BILLBOARD_BROADS = ['itch_tree_17', 'itch_tree_19', 'itch_tree_20', 'itch_tree_23', 'itch_tree_25'];
  const FOLIAGE_BILLBOARD_BUSHES = ['itch_bush_02', 'itch_bush_03', 'itch_bush_04', 'itch_bush_06'];
  function availableFoliageModels(ids) {
    const MA = CC.ModelAdapter;
    if (!MA || typeof MA.canInstance !== 'function') return [];
    return ids.filter(function (id) { return MA.canInstance(id); });
  }

  /* ---------- house detail: windows, fences, pools and gardens ---------- */
  let homeLitWindowMat = null;
  let homePorchMat = null;
  let homePorchGlowMat = null;

  function buildHomeDetails(scene) {
    const homes = (CC.World.imageBuildings || []).filter(function (b) {
      return b && !b.islandExport;
    });
    if (!homes.length) return;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    Details.safeHouses.length = 0;
    Details.deliveryAddresses.length = 0;
    Details.homeBoatTrailers = 0;
    Details.homeCampers = 0;
    function inAnyServiceZone(x, z) {
      return CC.serviceZoneNames().some(function (name) {
        return CC.ImageMap.inZone(x, z, name);
      });
    }
    const winXf = [], frameXf = [], doorXf = [], postXf = [], railXf = [], flowerXf = [];
    const winDarkXf = [], winLitXf = [], porchXf = [], shutterXf = [];
    const winLitBuckets = { warm: [], warmDim: [], tv: [], fluor: [] };
    // Parked driveway props are instanced so a whole neighbourhood of campers
    // and boat trailers still costs only a handful of draw calls.
    const camperBodyXf = [], camperRoofXf = [], camperCabXf = [], camperGlassXf = [];
    const camperWheelXf = [], boatHullXf = [], boatCabinXf = [], boatBeamXf = [], boatWheelXf = [];
    const flowerColors = [];
    const bloomPalette = [0xffd166, 0xff8fa3, 0xf3f0e6, 0xb69cff, 0xff9f45, 0xf25f5c];
    const mailPostXf = [], mailBoxXf = [], mailFlagXf = [];
    const saleSpots = [], saleCandidates = [];
    const mailBuf = { pos: [], uv: [], idx: [] };
    const frontPropSpots = [];
    const surnames = [
      'Bailey', 'Brooks', 'Carter', 'Chen', 'Collins', 'Diaz', 'Ellis', 'Foster',
      'Garcia', 'Harris', 'Hayes', 'Ibrahim', 'Jensen', 'Kowalski', 'Lopez', 'Morgan',
      'Nguyen', 'Ortiz', 'Patel', 'Quinn', 'Rivera', 'Sanders', 'Singh', 'Turner',
      'Vasquez', 'Walker', 'Yates', 'Zhang'
    ];
    // One small atlas holds every household label, so 130 mailboxes cost one
    // canvas texture and one merged label draw call instead of 130 signs.
    const MAIL_CELL_W = 128, MAIL_CELL_H = 64, MAIL_COLS = 16, MAIL_ROWS = 16;
    const mailCanvas = document.createElement('canvas');
    mailCanvas.width = MAIL_CELL_W * MAIL_COLS;
    mailCanvas.height = MAIL_CELL_H * MAIL_ROWS;
    const mailCtx = mailCanvas.getContext('2d');
    const mailCells = {};
    let mailSlot = 0;

    function mailboxCell(number, names) {
      const key = number + '|' + names.join('|');
      if (mailCells[key]) return mailCells[key];
      if (mailSlot >= MAIL_COLS * MAIL_ROWS) return null;
      const col = mailSlot % MAIL_COLS, row = Math.floor(mailSlot / MAIL_COLS);
      const x = col * MAIL_CELL_W, y = row * MAIL_CELL_H;
      mailCtx.fillStyle = '#204a6e';
      mailCtx.fillRect(x + 2, y + 2, MAIL_CELL_W - 4, MAIL_CELL_H - 4);
      mailCtx.strokeStyle = '#ece7d5';
      mailCtx.lineWidth = 3;
      mailCtx.strokeRect(x + 5, y + 5, MAIL_CELL_W - 10, MAIL_CELL_H - 10);
      mailCtx.textAlign = 'center';
      mailCtx.textBaseline = 'middle';
      mailCtx.fillStyle = '#ffffff';
      fitFont(mailCtx, String(number), MAIL_CELL_W - 20, 30);
      mailCtx.fillText(String(number), x + MAIL_CELL_W / 2, y + 21, MAIL_CELL_W - 20);
      const line = names.join(' & ');
      fitFont(mailCtx, line, MAIL_CELL_W - 14, 17, 'Arial', 'normal');
      mailCtx.fillText(line, x + MAIL_CELL_W / 2, y + 46, MAIL_CELL_W - 14);
      mailSlot++;
      return {
        u0: col / MAIL_COLS, u1: (col + 1) / MAIL_COLS,
        v0: 1 - (row + 1) / MAIL_ROWS, v1: 1 - row / MAIL_ROWS
      };
    }

    // Backyard features must stay clear of roads, other homes, trees and the
    // community sites. Sample the whole footprint, not just its centre.
    function yardSpotClear(x, z, halfX, halfZ, home) {
      const corners = [[0, 0], [-halfX, -halfZ], [halfX, -halfZ], [-halfX, halfZ], [halfX, halfZ]];
      for (let i = 0; i < corners.length; i++) {
        const px = x + corners[i][0], pz = z + corners[i][1];
        if (!dry(px, pz) || isRoad(px, pz) || inPlayZone(px, pz)) return false;
        if (CC.roadClearance && CC.roadClearance(px, pz, 1.2) < 1.2) return false;
        if (CC.nearNatureTrail && CC.nearNatureTrail(px, pz, Math.max(halfX, halfZ) + 1)) return false;
        const obstacles = CC.World.obstacles || [];
        for (let k = 0; k < obstacles.length; k++) {
          const o = obstacles[k];
          if (o === home || (Math.abs(o.x - home.x) < 0.01 && Math.abs(o.z - home.z) < 0.01)) continue;
          if (U.distance2D(px, pz, o.x, o.z) < o.r + 0.8) return false;
        }
      }
      return true;
    }

    function backyardCenter(b, sx, sz, alongX, gap, halfDepth, lateral) {
      const depth = (alongX ? b.l : b.w) * 0.5 + gap + halfDepth;
      const lx = alongX ? lateral : 0, lz = alongX ? 0 : lateral;
      return { x: b.x - sx * depth + lx, z: b.z - sz * depth + lz };
    }

    // A parked boat/camper is long and low. Check all four rotated corners so
    // it cannot poke into a road, a neighbour's tree or a fenced pool.
    function parkingSpotClear(cx, cz, yaw, halfLength, halfWidth, home) {
      const ax = Math.cos(yaw), az = -Math.sin(yaw);
      const bx = Math.sin(yaw), bz = Math.cos(yaw);
      for (let sideA = -1; sideA <= 1; sideA += 2) {
        for (let sideB = -1; sideB <= 1; sideB += 2) {
          const px = cx + sideA * halfLength * ax + sideB * halfWidth * bx;
          const pz = cz + sideA * halfLength * az + sideB * halfWidth * bz;
          if (!dry(px, pz) || isRoad(px, pz) || inPlayZone(px, pz)) return false;
          if (CC.roadClearance && CC.roadClearance(px, pz, 1.2) < 1.2) return false;
          if (CC.nearNatureTrail && CC.nearNatureTrail(px, pz, 3.2)) return false;
          const obstacles = CC.World.obstacles || [];
          for (let k = 0; k < obstacles.length; k++) {
            const o = obstacles[k];
            if (o === home || (Math.abs(o.x - home.x) < 0.01 && Math.abs(o.z - home.z) < 0.01)) continue;
            if (U.distance2D(px, pz, o.x, o.z) < o.r + 0.7) return false;
          }
        }
      }
      return true;
    }

    function parkedPoint(cx, cy, cz, yaw, localX, localZ, localY) {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      return {
        x: cx + localX * c + localZ * s,
        y: cy + (localY || 0),
        z: cz - localX * s + localZ * c,
        ry: yaw
      };
    }

    function addCamper(cx, baseY, cz, yaw) {
      const L = 6.2, W = 2.35;
      camperBodyXf.push(parkedPoint(cx, baseY, cz, yaw, 0, 0, 1.55));
      camperRoofXf.push(parkedPoint(cx, baseY, cz, yaw, 0, 0, 2.86));
      camperCabXf.push(parkedPoint(cx, baseY, cz, yaw, L * 0.5 - 0.65, 0, 1.1));
      [-1.9, 0.1, 2.0].forEach(function (lx) {
        [-1, 1].forEach(function (side) {
          camperGlassXf.push(parkedPoint(cx, baseY, cz, yaw, lx, side * (W * 0.5 + 0.045), 1.95));
        });
      });
      [-2.05, 2.1].forEach(function (lx) {
        [-1, 1].forEach(function (side) {
          camperWheelXf.push(parkedPoint(cx, baseY, cz, yaw, lx, side * (W * 0.5 - 0.05), 0.43));
        });
      });
      frontPropSpots.push({ x: cx, z: cz });
      Details.homeCampers++;
    }

    function addBoatTrailer(cx, baseY, cz, yaw) {
      boatHullXf.push(parkedPoint(cx, baseY, cz, yaw, 0, 0, 0.78));
      boatCabinXf.push(parkedPoint(cx, baseY, cz, yaw, -0.45, 0, 1.34));
      [-1, 1].forEach(function (side) {
        boatBeamXf.push(parkedPoint(cx, baseY, cz, yaw, 0, side * 0.72, 0.34));
      });
      [0.35, -2.1].forEach(function (lx) {
        [-1, 1].forEach(function (side) {
          boatWheelXf.push(parkedPoint(cx, baseY, cz, yaw, lx, side * 0.82, 0.42));
        });
      });
      frontPropSpots.push({ x: cx, z: cz });
      Details.homeBoatTrailers++;
    }

    function poolFence(g, w, d) {
      const fence = getMat('poolFence', 0xe1e7e1);
      const h = 1.5;
      const nx = Math.max(3, Math.round(w / 1.7)), nz = Math.max(3, Math.round(d / 1.7));
      for (let i = 0; i <= nx; i++) {
        const x = -w * 0.5 + w * i / nx;
        [-d * 0.5, d * 0.5].forEach(function (z) { g.add(box(0.09, h, 0.09, fence, x, h * 0.5, z)); });
      }
      for (let i = 1; i < nz; i++) {
        const z = -d * 0.5 + d * i / nz;
        [-w * 0.5, w * 0.5].forEach(function (x) { g.add(box(0.09, h, 0.09, fence, x, h * 0.5, z)); });
      }
      [h * 0.42, h - 0.1].forEach(function (y) {
        g.add(box(w, 0.07, 0.07, fence, 0, y, -d * 0.5));
        g.add(box(w, 0.07, 0.07, fence, 0, y, d * 0.5));
        g.add(box(0.07, 0.07, d, fence, -w * 0.5, y, 0));
        g.add(box(0.07, 0.07, d, fence, w * 0.5, y, 0));
      });
    }

    function makePool(b, cx, cz, yaw, baseY, w, d, skipFence) {
      const g = new THREE.Group();
      g.position.set(cx, baseY + 0.03, cz);
      g.rotation.y = yaw;
      scene.add(g);
      g.add(box(w + 0.8, 0.18, d + 0.8, getMat('poolCoping', 0xe6e1d2), 0, 0.09, 0));
      g.add(box(w, 0.24, d, getMat('poolLiner', 0x277f9b), 0, 0.16, 0));
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x45bcd8, emissive: 0x0d5368, emissiveIntensity: 0.35,
        roughness: 0.18, metalness: 0.05, transparent: true, opacity: 0.92
      });
      const surface = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.35, d - 0.35), waterMat);
      surface.rotation.x = -Math.PI / 2;
      surface.position.y = 0.3;
      g.add(surface);
      const ladder = getMat('poolLadder', 0xcbd3d4);
      [-0.65, 0.65].forEach(function (x) {
        beamBetween(g, x, 0.2, d * 0.5 + 0.1, x, 1.3, d * 0.5 + 0.1, 0.055, ladder);
      });
      beamBetween(g, -0.65, 1.3, d * 0.5 + 0.1, 0.65, 1.3, d * 0.5 + 0.1, 0.055, ladder);
      if (!skipFence) poolFence(g, w + 2.2, d + 2.2);
      // Cover the full fenced pool footprint (not just the water circle) so
      // bushes, vehicles and pedestrians cannot clip into the fence corners.
      const fenceW = w + (skipFence ? 0 : 2.2);
      const fenceD = d + (skipFence ? 0 : 2.2);
      const hx = fenceW * 0.5, hz = fenceD * 0.5;
      CC.World.obstacles.push({
        x: cx, z: cz, hx: hx, hz: hz, box: true,
        // Slightly inflated bounding radius for vegetation placement checks
        // so shrubs/trees cannot grow into the fenced pool corners.
        r: Math.hypot(hx, hz) + 1.6, type: 'landmark'
      });
      Details.homePools++;
    }

    function makeGazebo(b, cx, cz, yaw, baseY) {
      const g = new THREE.Group();
      g.position.set(cx, baseY + 0.03, cz);
      g.rotation.y = yaw;
      scene.add(g);
      const woodTex = harborWoodTexture();
      const wood = getMat('gazeboWood', 0xffffff, { map: woodTex });
      const woodDark = getMat('gazeboWoodDark', 0x6a573f);
      const roof = CC.PSXBuildings
        ? CC.PSXBuildings.roofMaterial('shingle', 0x536d76)
        : getMat('gazeboRoof', 0x536d76);
      const r = 2.7;
      const deck = cylinder(3.15, 3.15, 0.18, 8, wood, 0, 0.09, 0);
      deck.rotation.y = Math.PI / 8;
      g.add(deck);
      const posts = [];
      for (let i = 0; i < 8; i++) {
        const a = Math.PI / 8 + i * Math.PI / 4;
        const px = Math.cos(a) * r, pz = Math.sin(a) * r;
        g.add(cylinder(0.11, 0.13, 2.9, 6, wood, px, 1.55, pz));
        // Decorative post base plinths and caps.
        g.add(cylinder(0.19, 0.21, 0.22, 6, woodDark, px, 0.22, pz));
        g.add(cylinder(0.17, 0.15, 0.18, 6, woodDark, px, 2.98, pz));
        posts.push([px, pz]);
      }
      for (let i = 0; i < 8; i++) {
        const a = posts[i], n = posts[(i + 1) % 8];
        [0.78, 2.86].forEach(function (y) {
          beamBetween(g, a[0], y, a[1], n[0], y, n[1], 0.065, wood);
        });
        // Slim balusters and lower cross-brace on every side except the
        // front entrance (midpoint facing +z).
        const mz = (a[1] + n[1]) * 0.5;
        if (mz < 2.25) {
          [0.33, 0.67].forEach(function (t) {
            const bx = a[0] + (n[0] - a[0]) * t;
            const bz = a[1] + (n[1] - a[1]) * t;
            g.add(cylinder(0.035, 0.04, 2.06, 4, wood, bx, 1.82, bz));
          });
          beamBetween(g, a[0], 1.42, a[1], n[0], 1.42, n[1], 0.055, woodDark);
          beamBetween(g, a[0], 0.34, a[1], n[0], 0.34, n[1], 0.045, woodDark);
        }
      }
      g.add(box(3.7, 0.16, 0.5, wood, 0, 0.72, 2.35));
      g.add(box(3.9, 0.14, 0.62, woodDark, 0, 0.15, 2.35));
      // Small hexagonal picnic table and benches inside the gazebo.
      g.add(cylinder(1.05, 1.05, 0.12, 6, wood, 0, 0.92, 0));
      g.add(cylinder(0.16, 0.2, 0.78, 6, woodDark, 0, 0.49, 0));
      [-1.35, 1.35].forEach(function (z) {
        g.add(box(1.9, 0.12, 0.38, wood, 0, 0.52, z));
      });
      const cap = new THREE.Mesh(new THREE.ConeGeometry(3.9, 1.9, 8), roof);
      cap.position.y = 3.55;
      cap.rotation.y = Math.PI / 8;
      cap.castShadow = true;
      g.add(cap);
      const eave = cylinder(3.9, 3.9, 0.16, 8, woodDark, 0, 2.72, 0);
      eave.rotation.y = Math.PI / 8;
      g.add(eave);
      g.add(cylinder(0.12, 0.12, 0.65, 6, roof, 0, 4.75, 0));
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6),
        getMat('gazeboFinial', 0xd8c477));
      finial.position.y = 5.12;
      g.add(finial);
      CC.World.obstacles.push({ x: cx, z: cz, r: 3.2, type: 'landmark' });
      Details.homeGazebos++;
    }

    function makeGarden(b, cx, cz, yaw, baseY) {
      const g = new THREE.Group();
      g.position.set(cx, baseY + 0.03, cz);
      g.rotation.y = yaw;
      scene.add(g);
      const soil = getMat('gardenSoil', 0x5d4a38);
      const stone = getMat('gardenStone', 0xd6cfba);
      const hedge = getMat('gardenHedge', 0x3f7e49);
      const w = 6.2, d = 5.2;
      g.add(box(w, 0.12, d, soil, 0, 0.06, 0));
      g.add(box(w + 0.45, 0.3, 0.24, stone, 0, 0.2, -d * 0.5));
      g.add(box(w + 0.45, 0.3, 0.24, stone, 0, 0.2, d * 0.5));
      g.add(box(0.24, 0.3, d, stone, -w * 0.5, 0.2, 0));
      g.add(box(0.24, 0.3, d, stone, w * 0.5, 0.2, 0));
      [-1, 1].forEach(function (sx2) {
        [-1, 1].forEach(function (sz2) {
          g.add(box(1.75, 0.6, 1.25, hedge, sx2 * 1.75, 0.42, sz2 * 1.35));
          const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1), hedge);
          ball.position.set(sx2 * 2.75, 1.1, sz2 * 1.95);
          g.add(ball);
        });
      });
      const petalMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
      for (let i = 0; i < 28; i++) {
        const a = i * 2.399;
        const rr = 0.85 + (i % 4) * 0.42;
        const bloom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), petalMat);
        bloom.position.set(Math.cos(a) * rr, 0.32, Math.sin(a) * rr * 0.8);
        if (i % 4 === 0) bloom.material = getMat('gardenBloomGold', 0xffd166);
        else if (i % 4 === 1) bloom.material = getMat('gardenBloomPink', 0xff8fa3);
        else if (i % 4 === 2) bloom.material = getMat('gardenBloomWhite', 0xf3f0e6);
        else bloom.material = getMat('gardenBloomViolet', 0xb69cff);
        g.add(bloom);
      }
      g.add(cylinder(0.16, 0.22, 0.8, 8, stone, 0, 0.45, 0));
      g.add(cylinder(0.72, 0.62, 0.18, 10, stone, 0, 0.92, 0));
      g.add(cylinder(0.58, 0.58, 0.03, 10,
        getMat('gardenBirdbathWater', 0x5fc4d5, { emissive: 0x123f4b }), 0, 1.02, 0));
      CC.World.obstacles.push({ x: cx, z: cz, r: 3.1, type: 'landmark' });
      Details.homeGardens++;
    }

    homes.forEach(function (b, i) {
      const nr = CC.nearestRoad(b.x, b.z);
      if (!nr) return;
      let fx = nr.x - b.x, fz = nr.z - b.z;
      const fl = Math.hypot(fx, fz) || 1;
      fx /= fl; fz /= fl;
      // Snap the front to a cardinal direction because baked homes are axis-aligned.
      const sx = Math.abs(fx) >= Math.abs(fz) ? Math.sign(fx) : 0;
      const sz = sx === 0 ? Math.sign(fz) : 0;
      const h = b.h || 2.8;
      const frontX = sx * b.w * 0.5, frontZ = sz * b.l * 0.5;
      const alongX = sx === 0, alongZ = sz === 0;
      // The wooden yard/pool fencing beside the Seaside Diner driveway is
      // removed (the neighbouring home and its garden stay in place).
      const skipSeasideDinerFence = Math.hypot(b.x + 142.9, b.z + 210.7) < 3.5;
      const baseY = CC.heightAt(b.x, b.z);
      const homeLit = rng() < 0.46;
      let litHere = 0;

      function addWindow(p, wallOutX, wallOutZ) {
        winXf.push(p);
        if (homeLit && rng() < 0.72) {
          const idx = winLitXf.length;
          winLitXf.push(p);
          // Deterministic warm / TV-blue / fluorescent mix (no extra RNG draw).
          const variants = ['warm', 'warm', 'warmDim', 'tv', 'fluor', 'warm'];
          const hv = Math.abs(Math.floor(b.x * 7.31 + b.z * 13.17)) + idx * 5;
          winLitBuckets[variants[hv % variants.length]].push(p);
          litHere++;
        } else {
          winDarkXf.push(p);
        }
        if (CC.PSXBuildings) {
          const rx = p.ry || 0;
          const outX = wallOutX == null ? Math.sin(rx) : wallOutX;
          const outZ = wallOutZ == null ? Math.cos(rx) : wallOutZ;
          const tx = Math.cos(rx), tz = -Math.sin(rx);
          [-1, 1].forEach(function (side) {
            shutterXf.push({
              x: p.x + tx * side * 1.195 + outX * 0.075,
              y: p.y,
              z: p.z + tz * side * 1.195 + outZ * 0.075,
              ry: rx
            });
          });
        }
      }

      function facePos(off, y, out) {
        return {
          x: b.x + (alongX ? off : frontX + sx * out),
          y: baseY + y,
          z: b.z + (alongZ ? off : frontZ + sz * out),
          ry: alongX ? 0 : Math.PI / 2
        };
      }
      // Windows on the front face.
      [-b.w * 0.27, b.w * 0.27].forEach(function (off) {
        if (alongZ) { /* front is along X, use b.w offset */ }
        const p = alongX ? facePos(off * (b.l / b.w), h * 0.55, 0.09) : facePos(off, h * 0.55, 0.09);
        addWindow(p, sx, sz);
        const fp = alongX ? facePos(off * (b.l / b.w), h * 0.55, 0.06) : facePos(off, h * 0.55, 0.06);
        frameXf.push(fp);
      });
      // Door.
      const doorPos = facePos(0, h * 0.38, 0.1);
      doorXf.push(doorPos);

      // A few ordinary homes double as safe houses: a teal plaque and soft glow
      // mark the door. They stay ordinary houses in every other respect.
      if (Details.safeHouses.length < 6 && i % 9 === 4 &&
          !inAnyServiceZone(b.x, b.z) &&
          CC.roadClearance(b.x, b.z, Math.max(b.w, b.l) * 0.5 + 2) > 3) {
        const entry = facePos(0, 0, 2.4);
        Details.safeHouses.push({
          name: 'SAFE HOUSE ' + (Details.safeHouses.length + 1),
          x: b.x, z: b.z,
          doorX: doorPos.x, doorY: doorPos.y, doorZ: doorPos.z,
          entryX: entry.x, entryZ: entry.z,
          heading: Math.atan2(sx, sz)
        });
        const marker = new THREE.Group();
        marker.position.set(doorPos.x + Math.sin(doorPos.ry) * 0.28,
          doorPos.y + 0.82, doorPos.z + Math.cos(doorPos.ry) * 0.28);
        marker.rotation.y = doorPos.ry;
        marker.add(box(1.05, 0.48, 0.08,
          getMat('safeHousePlaque', 0x1e6a66, { emissive: 0x12514d }), 0, 0, 0));
        const glow = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6),
          new THREE.MeshBasicMaterial({
            color: 0x68ffd2, transparent: true, opacity: 0.32,
            blending: THREE.AdditiveBlending, depthWrite: false
          }));
        glow.scale.set(1.6, 0.7, 0.4);
        marker.add(glow);
        scene.add(marker);
      }
      // Additional windows on the two side walls.
      if (alongX) {
        [-1, 1].forEach(function (side) {
          addWindow({ x: b.x + side * (b.w * 0.5 + 0.09), y: baseY + h * 0.55, z: b.z, ry: Math.PI / 2 }, side, 0);
          frameXf.push({ x: b.x + side * (b.w * 0.5 + 0.06), y: baseY + h * 0.55, z: b.z, ry: Math.PI / 2 });
        });
      } else {
        [-1, 1].forEach(function (side) {
          addWindow({ x: b.x, y: baseY + h * 0.55, z: b.z + side * (b.l * 0.5 + 0.09), ry: 0 }, 0, side);
          frameXf.push({ x: b.x, y: baseY + h * 0.55, z: b.z + side * (b.l * 0.5 + 0.06), ry: 0 });
        });
      }
      // A glowing porch lamp marks the homes that have lights on.
      if (homeLit && litHere) {
        porchXf.push(facePos(b.w * 0.3, h * 0.82, 0.18));
        Details.homeLitHomes++;
      }

      // Backyard upgrades: only a subset of homes get each feature, and every
      // footprint is checked against roads, water, trees and other buildings.
      const yawFront = Math.atan2(sx, sz);
      const featureRoll = rng();
      if (featureRoll < 0.2) {
        const w = 5.2, d = 7;
        const c = backyardCenter(b, sx, sz, alongX, 2, d * 0.5, U.randRange(rng, -1.2, 1.2));
        const halfX = (alongX ? w : d) * 0.5 + 1.1;
        const halfZ = (alongX ? d : w) * 0.5 + 1.1;
        // The bright rectangular pool beside Burger Bay was removed per
        // request (skip that home's pool while keeping its yard/other detail).
        const besideBurgerBay = U.distance2D(c.x, c.z, 23.8, -104.8) < 8;
        if (!besideBurgerBay && yardSpotClear(c.x, c.z, halfX, halfZ, b)) {
          makePool(b, c.x, c.z, yawFront, CC.heightAt(c.x, c.z), w, d, skipSeasideDinerFence);
        }
      } else if (featureRoll < 0.34) {
        const c = backyardCenter(b, sx, sz, alongX, 2.4, 3.2, U.randRange(rng, -1, 1));
        if (yardSpotClear(c.x, c.z, 3.2, 3.2, b)) {
          makeGazebo(b, c.x, c.z, yawFront, CC.heightAt(c.x, c.z));
        }
      } else if (featureRoll < 0.58) {
        const c = backyardCenter(b, sx, sz, alongX, 1.9, 2.8, U.randRange(rng, -1, 1));
        const halfX = (alongX ? 3.3 : 2.8), halfZ = (alongX ? 2.8 : 3.3);
        if (yardSpotClear(c.x, c.z, halfX, halfZ, b)) {
          makeGarden(b, c.x, c.z, yawFront, CC.heightAt(c.x, c.z));
        }
      }

      // Driveway campers and boat trailers. They are parked parallel to the
      // road inside the front yard, so the narrow depth fits ordinary lots.
      const parkedRoll = rng();
      if (parkedRoll < 0.38 && !inAnyServiceZone(b.x, b.z)) {
        const isBoat = parkedRoll < 0.19;
        const halfLength = isBoat ? 3.5 : 3.35;
        const halfWidth = isBoat ? 1.25 : 1.3;
        const frontDepth = alongX ? b.l * 0.5 : b.w * 0.5;
        const frontage = alongX ? b.w * 0.5 : b.l * 0.5;
        const frontRoom = U.clamp(CC.roadClearance(b.x, b.z, frontDepth + 2) - 3, 0, 6.5);
        if (frontRoom > 1.9 + halfWidth * 2) {
          const lateral = (rng() < 0.5 ? -1 : 1) * frontage * U.randRange(rng, 0.25, 0.52);
          const forward = frontDepth + 1.9 + halfWidth;
          const cx = b.x + sx * forward + sz * lateral;
          const cz = b.z + sz * forward - sx * lateral;
          if (parkingSpotClear(cx, cz, yawFront, halfLength, halfWidth, b)) {
            if (isBoat) addBoatTrailer(cx, baseY, cz, yawFront);
            else addCamper(cx, baseY, cz, yawFront);
          }
        }
      }

      // Fence around the front yard, never crossing the neighbouring road.
      // Fence lines are built outward from the house, so size the yard from
      // the swept footprint (house half-width + side extension), not just the
      // centre-to-centre road distance. Skip the fence entirely if there is no
      // room; a short fence poking into the shoulder is worse than no fence.
      const extent = sx ? b.w * 0.5 + 2 : b.l * 0.5 + 2;
      const yard = U.clamp(CC.roadClearance(b.x, b.z, extent) - 3, 0, 6.5);

      // A numbered family mailbox just inside the front fence. The label is a
      // merged atlas quad so every home can have its own street number and
      // 2-3 surnames without hundreds of tiny textures.
      const frontDepth = alongX ? b.l * 0.5 : b.w * 0.5;
      const frontage = alongX ? b.w * 0.5 : b.l * 0.5;
      const sideX = sz, sideZ = -sx;
      const out = U.clamp(yard - 1, 0.7, 3.2);
      const lateral = U.randRange(rng, -Math.min(frontage * 0.5, 3.4), Math.min(frontage * 0.5, 3.4));
      const mx = b.x + sx * (frontDepth + out) + sideX * lateral;
      const mz = b.z + sz * (frontDepth + out) + sideZ * lateral;
      let mailboxClear = dry(mx, mz) && !isRoad(mx, mz) && !inPlayZone(mx, mz) &&
        CC.roadClearance(mx, mz, 0.5) > 0.8;
      if (mailboxClear) {
        const obstacles = CC.World.obstacles || [];
        for (let k = 0; k < obstacles.length; k++) {
          const o = obstacles[k];
          if (Math.abs(o.x - b.x) < 0.01 && Math.abs(o.z - b.z) < 0.01) continue;
          if (U.distance2D(mx, mz, o.x, o.z) < o.r + 0.5) { mailboxClear = false; break; }
        }
      }
      if (mailboxClear) {
        for (let k = 0; k < frontPropSpots.length; k++) {
          if (U.distance2D(mx, mz, frontPropSpots[k].x, frontPropSpots[k].z) < 3.2) {
            mailboxClear = false; break;
          }
        }
      }
      if (mailboxClear) {
        const yawMail = Math.atan2(sx, sz);
        mailPostXf.push({ x: mx, y: baseY + 0.68, z: mz, ry: yawMail });
        mailBoxXf.push({ x: mx, y: baseY + 1.5, z: mz, ry: yawMail });
        mailFlagXf.push(parkedPoint(mx, baseY, mz, yawMail, -0.4, 0.02, 1.66));
        const number = 100 + ((i * 37 + Math.floor(Math.abs(b.x * 3 + b.z))) % 899);
        const count = 2 + (rng() < 0.35 ? 1 : 0);
        const household = [];
        while (household.length < count) {
          const name = U.pick(rng, surnames);
          if (household.indexOf(name) < 0) household.push(name);
        }
        Details.deliveryAddresses.push({
          key: 'home-' + i,
          number: number,
          household: household.slice(),
          residentName: household[0],
          x: mx, z: mz,
          residentX: mx - sx * 1.2, residentZ: mz - sz * 1.2,
          homeX: b.x, homeZ: b.z,
          label: '#' + number + ' ' + household[0] + ' household'
        });
        const cell = mailboxCell(number, household);
        if (cell) {
          const lx = mx + sx * 0.31, lz = mz + sz * 0.31;
          const hw = 0.32, hh = 0.16, ly = baseY + 1.5;
          quadUVAtlas(mailBuf,
            [lx - sideX * hw, ly - hh, lz - sideZ * hw],
            [lx - sideX * hw, ly + hh, lz - sideZ * hw],
            [lx + sideX * hw, ly + hh, lz + sideZ * hw],
            [lx + sideX * hw, ly - hh, lz + sideZ * hw],
            cell.u0, cell.u1, cell.v0, cell.v1);
        }
      }

      // Collect safe kerbside spots for every home. The exact one-in-eight
      // selection happens after the loop so blocked frontages can be skipped
      // without shrinking the final sign count.
      if (!inAnyServiceZone(b.x, b.z)) {
        const saleOut = U.clamp(yard + 0.1, 1.1, 5.8);
        const saleSide = (lateral >= 0 ? -1 : 1) * Math.min(frontage * 0.5, 3.2);
        const px = b.x + sx * (frontDepth + saleOut) + sideX * saleSide;
        const pz = b.z + sz * (frontDepth + saleOut) + sideZ * saleSide;
        let saleClear = dry(px, pz) && !isRoad(px, pz) && !inPlayZone(px, pz) &&
          CC.roadClearance(px, pz, 0.65) > 0.7;
        if (saleClear) {
          const obstacles = CC.World.obstacles || [];
          for (let k = 0; k < obstacles.length; k++) {
            const o = obstacles[k];
            if (Math.abs(o.x - b.x) < 0.01 && Math.abs(o.z - b.z) < 0.01) continue;
            if (U.distance2D(px, pz, o.x, o.z) < o.r + 0.5) { saleClear = false; break; }
          }
        }
        if (saleClear) {
          saleCandidates.push({
            index: i, x: px, y: baseY, z: pz,
            ry: Math.atan2(sx, sz)
          });
        }
      }

      if (yard < 0.8) return;
      const fx0 = b.x + sx * (b.w * 0.5 + yard);
      const fz0 = b.z + sz * (b.l * 0.5 + yard);
      function addFenceLine(ax, az, bx2, bz2) {
        const len = Math.hypot(bx2 - ax, bz2 - az);
        if (len < 0.2) return;
        // Every home's driveway runs from its centre to the nearest road.
        // Compute that exact intersection and leave a 4.8 m opening in the
        // wooden fence instead of putting posts and rails through the car.
        const dx = nr.x - b.x, dz = nr.z - b.z;
        const rx = bx2 - ax, rz = bz2 - az;
        const den = rx * dz - rz * dx;
        const cuts = [];
        if (Math.abs(den) > 1e-7) {
          const ex = b.x - ax, ez = b.z - az;
          const t = (ex * dz - ez * dx) / den;
          const u = (ex * rz - ez * rx) / den;
          if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
            const half = 2.4 / len;
            const lo = Math.max(0, t - half), hi = Math.min(1, t + half);
            if (lo > 0.025) cuts.push([0, lo]);
            if (hi < 0.975) cuts.push([hi, 1]);
            Details.drivewayFenceGaps = (Details.drivewayFenceGaps || 0) + 1;
          } else {
            cuts.push([0, 1]);
          }
        } else {
          cuts.push([0, 1]);
        }
        cuts.forEach(function (cut) {
          const x0 = ax + rx * cut[0], z0 = az + rz * cut[0];
          const x1 = ax + rx * cut[1], z1 = az + rz * cut[1];
          const runLen = Math.hypot(x1 - x0, z1 - z0);
          const steps = Math.max(2, Math.ceil(runLen / 1.5));
          for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            if (CC.roadClearance(U.lerp(x0, x1, t), U.lerp(z0, z1, t), 0.05) < 0) return;
          }
          const yaw = Math.atan2(-(z1 - z0), x1 - x0);
          const count = Math.max(2, Math.floor(runLen / 2.2));
          for (let i = 0; i <= count; i++) {
            const t = i / count;
            postXf.push({ x: U.lerp(x0, x1, t), y: baseY + 0.7, z: U.lerp(z0, z1, t), ry: yaw });
          }
          railXf.push({ x: (x0 + x1) / 2, y: baseY + 0.95, z: (z0 + z1) / 2, ry: yaw, len: runLen });
          railXf.push({ x: (x0 + x1) / 2, y: baseY + 0.42, z: (z0 + z1) / 2, ry: yaw, len: runLen });
        });
      }
      if (!skipSeasideDinerFence) {
        if (alongX) {
          const half = b.w * 0.5 + 2;
          addFenceLine(b.x - half, fz0, b.x + half, fz0);
          addFenceLine(b.x - half, b.z - b.l * 0.5, b.x - half, fz0);
          addFenceLine(b.x + half, b.z - b.l * 0.5, b.x + half, fz0);
        } else {
          const half = b.l * 0.5 + 2;
          addFenceLine(fx0, b.z - half, fx0, b.z + half);
          addFenceLine(b.x - b.w * 0.5, b.z - half, fx0, b.z - half);
          addFenceLine(b.x - b.w * 0.5, b.z + half, fx0, b.z + half);
        }
      }

      // Flower garden beds in front of the windows.
      const bedCount = 8 + Math.floor(rng() * 8);
      for (let i = 0; i < bedCount; i++) {
        const off = U.randRange(rng, -b.w * 0.42, b.w * 0.42);
        const out = U.randRange(rng, 1.4, 4.2);
        const px = alongX ? b.x + off : b.x + sx * (b.l * 0.5 + out);
        const pz = alongX ? b.z + sz * (b.l * 0.5 + out) : b.z + off;
        flowerXf.push({ x: px, y: baseY + 0.34, z: pz, ry: rng() * 6.28 });
        flowerColors.push(bloomPalette[Math.floor(rng() * bloomPalette.length)]);
      }
    });

    // Pick every eighth home from the safe candidates, spreading the signs
    // evenly across the neighbourhood instead of clustering them by index.
    const saleTarget = Math.floor(homes.length / 8);
    if (saleCandidates.length && saleTarget > 0) {
      const usedSale = new Set();
      for (let k = 0; k < saleTarget; k++) {
        const start = Math.min(saleCandidates.length - 1,
          Math.floor((k + 0.5) * saleCandidates.length / saleTarget));
        for (let j = 0; j < saleCandidates.length; j++) {
          const c = saleCandidates[(start + j) % saleCandidates.length];
          if (usedSale.has(c.index)) continue;
          let free = true;
          for (let m = 0; m < frontPropSpots.length; m++) {
            if (U.distance2D(c.x, c.z, frontPropSpots[m].x, frontPropSpots[m].z) < 2.6) {
              free = false; break;
            }
          }
          if (!free) continue;
          usedSale.add(c.index);
          frontPropSpots.push({ x: c.x, z: c.z });
          saleSpots.push({ x: c.x, y: c.y, z: c.z, ry: c.ry });
          break;
        }
      }
    }

    function place(entries, geo, material, setter) {
      if (!entries.length) return;
      const mesh = new THREE.InstancedMesh(geo, material, entries.length);
      entries.forEach(function (e, i) {
        dummy.position.set(e.x, e.y, e.z);
        dummy.rotation.set(0, e.ry || 0, 0);
        dummy.scale.set(1, 1, 1);
        if (setter) setter(dummy, e);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.castShadow = false; mesh.receiveShadow = true;
      scene.add(mesh);
      return mesh;
    }
    const frameMat = getMat('homeFrame', 0xf2efe4);
    homePorchMat = new THREE.MeshStandardMaterial({
      color: 0xffdf9e, emissive: 0xffc46a, emissiveIntensity: 0.08, flatShading: true
    });
    homePorchGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffd28a, transparent: true, opacity: 0.02,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const windowGeo = new THREE.BoxGeometry(1.6, 1.2, 0.13);
    place(frameXf, new THREE.BoxGeometry(1.95, 1.55, 0.1), frameMat);
    if (CC.PSXBuildings) {
      const wx = CC.PSXBuildings.windowMaterial;
      place(winDarkXf, windowGeo, wx('unlit'));
      place(winLitBuckets.warm, windowGeo, wx('warm'));
      place(winLitBuckets.warmDim, windowGeo, wx('warmDim'));
      place(winLitBuckets.tv, windowGeo, wx('tv'));
      place(winLitBuckets.fluor, windowGeo, wx('fluor'));
      place(shutterXf, new THREE.PlaneGeometry(0.44, 1.3),
        CC.PSXBuildings.shutterMaterial(0x557a72));
      Details.homeShutters = shutterXf.length;
    } else {
      const darkGlassMat = new THREE.MeshStandardMaterial({
        color: 0x9dc6d8, emissive: 0x1b3540, emissiveIntensity: 0.25,
        metalness: 0.3, roughness: 0.2
      });
      homeLitWindowMat = new THREE.MeshStandardMaterial({
        color: 0xffe6a8, emissive: 0xffc466, emissiveIntensity: 0.08,
        metalness: 0.15, roughness: 0.35
      });
      place(winDarkXf, windowGeo, darkGlassMat);
      place(winLitXf, windowGeo, homeLitWindowMat);
    }
    place(doorXf, new THREE.BoxGeometry(1.3, 2.25, 0.14), getMat('homeDoor', 0x6b4a33));
    if (porchXf.length) {
      place(porchXf, new THREE.SphereGeometry(0.22, 8, 6), homePorchMat);
      place(porchXf, new THREE.SphereGeometry(0.72, 8, 6), homePorchGlowMat);
      Details.homePorchLights = porchXf.length;
    }

    // Mailbox posts, boxes and flags are instanced; the labels are one merged
    // geometry sampling the atlas painted while the homes were iterated.
    place(mailPostXf, new THREE.BoxGeometry(0.13, 1.35, 0.13),
      getMat('mailboxPost', 0x6d5138));
    place(mailBoxXf, new THREE.BoxGeometry(0.72, 0.44, 0.6),
      getMat('mailboxBody', 0x547187));
    place(mailFlagXf, new THREE.BoxGeometry(0.08, 0.3, 0.08),
      getMat('mailboxFlag', 0xd8443d));
    if (mailBuf.pos.length) {
      const labelGeo = new THREE.BufferGeometry();
      labelGeo.setAttribute('position', new THREE.Float32BufferAttribute(mailBuf.pos, 3));
      labelGeo.setAttribute('uv', new THREE.Float32BufferAttribute(mailBuf.uv, 2));
      labelGeo.setIndex(mailBuf.idx);
      labelGeo.computeVertexNormals();
      const labelTex = new THREE.CanvasTexture(mailCanvas);
      if (THREE.SRGBColorSpace) labelTex.colorSpace = THREE.SRGBColorSpace;
      labelTex.minFilter = THREE.LinearFilter;
      labelTex.magFilter = THREE.LinearFilter;
      labelTex.generateMipmaps = false;
      const labelMat = new THREE.MeshLambertMaterial({ map: labelTex });
      if (CC.blankBackSignMaterial) CC.blankBackSignMaterial(labelMat);
      const labelMesh = new THREE.Mesh(labelGeo, labelMat);
      labelMesh.castShadow = false; labelMesh.receiveShadow = false;
      scene.add(labelMesh);
    }
    Details.mailboxes = mailPostXf.length;
    Details.mailboxLabels = mailSlot;

    // Miniature Harbor Realty style FOR SALE signs: dark portrait board,
    // copper-bordered face, twin steel posts, footings and top flood lamps.
    if (saleSpots.length) {
      function saleLocal(s, lx, ly, lz) {
        const cs = Math.cos(s.ry), sn = Math.sin(s.ry);
        return {
          x: s.x + lx * cs + lz * sn,
          y: s.y + ly,
          z: s.z - lx * sn + lz * cs,
          ry: s.ry
        };
      }
      const salePoleXf = [], saleCapXf = [], saleFootingXf = [];
      const saleBoardXf = [], saleFaceXf = [];
      const saleArmXf = [], saleHousingXf = [], saleLensXf = [];
      saleSpots.forEach(function (s) {
        [-0.30, 0.30].forEach(function (lx) {
          salePoleXf.push(saleLocal(s, lx, 1.24, -0.08));
          saleCapXf.push(saleLocal(s, lx, 2.50, -0.08));
          saleFootingXf.push(saleLocal(s, lx, 0.05, -0.08));
          saleArmXf.push(saleLocal(s, lx, 2.40, 0.03));
          saleHousingXf.push(saleLocal(s, lx, 2.33, 0.15));
          saleLensXf.push(saleLocal(s, lx, 2.33, 0.226));
        });
        saleBoardXf.push(saleLocal(s, 0, 1.56, 0));
        saleFaceXf.push(saleLocal(s, 0, 1.56, 0.044));
      });
      const saleFrameMat = new THREE.MeshStandardMaterial({
        color: 0x1f2225, roughness: 0.72, metalness: 0.35, flatShading: true
      });
      const salePoleMat = new THREE.MeshStandardMaterial({
        color: 0x3a4044, roughness: 0.55, metalness: 0.55, flatShading: true
      });
      const saleFootingMat = new THREE.MeshStandardMaterial({
        color: 0x8d8a80, roughness: 0.95, metalness: 0.0, flatShading: true
      });
      const saleLampMat = new THREE.MeshStandardMaterial({
        color: 0x2c3032, roughness: 0.55, metalness: 0.5, flatShading: true
      });
      const saleLensMat = new THREE.MeshBasicMaterial({ color: 0xcbbd97 });
      place(salePoleXf, new THREE.BoxGeometry(0.075, 2.48, 0.075), salePoleMat);
      place(saleCapXf, new THREE.BoxGeometry(0.11, 0.05, 0.11), salePoleMat);
      place(saleFootingXf, new THREE.BoxGeometry(0.22, 0.10, 0.22), saleFootingMat);
      place(saleBoardXf, new THREE.BoxGeometry(1.04, 1.38, 0.08), saleFrameMat);
      place(saleFaceXf, new THREE.PlaneGeometry(0.94, 1.28), harborSignMaterial('sale'));
      place(saleArmXf, new THREE.BoxGeometry(0.035, 0.035, 0.24), salePoleMat);
      place(saleHousingXf, new THREE.BoxGeometry(0.20, 0.10, 0.15), saleLampMat);
      place(saleLensXf, new THREE.PlaneGeometry(0.14, 0.06), saleLensMat);
    }
    Details.forSaleSigns = saleSpots.length;

    place(postXf, new THREE.BoxGeometry(0.14, 1.4, 0.14), getMat('homeFence', 0xd8d5c8));
    place(railXf, new THREE.BoxGeometry(1, 0.12, 0.1), getMat('homeFence', 0xd8d5c8), function (d, e) {
      d.scale.set(e.len, 1, 1);
    });
    const flowerMesh = place(flowerXf, new THREE.IcosahedronGeometry(0.22, 0),
      new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }));
    if (flowerMesh) {
      flowerColors.forEach(function (c, i) { col.setHex(c); flowerMesh.setColorAt(i, col); });
    }

    // Parked camper bodies and windows.
    const camperPalette = [0xd9d4c4, 0xe8e2d0, 0xb7c5c8, 0xd6c4a3];
    const camperBodyGeo = new THREE.BoxGeometry(6.2, 2.5, 2.35);
    const camperMesh = place(camperBodyXf, camperBodyGeo,
      getMat('camperBody', 0xd9d4c4));
    if (camperMesh) {
      camperBodyXf.forEach(function (e, i) {
        col.setHex(camperPalette[i % camperPalette.length]);
        camperMesh.setColorAt(i, col);
      });
      if (camperMesh.instanceColor) camperMesh.instanceColor.needsUpdate = true;
    }
    place(camperRoofXf, new THREE.BoxGeometry(6.45, 0.22, 2.55),
      getMat('camperRoof', 0x9aa5a5));
    place(camperCabXf, new THREE.BoxGeometry(1.6, 1.7, 2.2),
      getMat('camperCab', 0xb6bebb));
    place(camperGlassXf, new THREE.BoxGeometry(1.0, 0.62, 0.07),
      new THREE.MeshStandardMaterial({
        color: 0x8ab8c9, emissive: 0x19323c, metalness: 0.28, roughness: 0.24
      }));
    const tyreGeo = new THREE.CylinderGeometry(0.43, 0.43, 0.2, 10);
    tyreGeo.rotateX(Math.PI / 2);
    place(camperWheelXf, tyreGeo, getMat('camperTyre', 0x2a2d2f));

    // Tapered hull, trailer rails and wheels for the boats on trailers.
    const hullGeo = new THREE.CylinderGeometry(0.14, 1.0, 6.5, 6);
    hullGeo.rotateZ(Math.PI / 2);
    hullGeo.scale(1, 0.52, 1.0);
    place(boatHullXf, hullGeo, getMat('trailerBoatHull', 0xe9e6d7));
    place(boatCabinXf, new THREE.BoxGeometry(1.7, 0.8, 1.35),
      getMat('trailerBoatCabin', 0xb9d3d8));
    place(boatBeamXf, new THREE.BoxGeometry(7.3, 0.13, 0.13),
      getMat('boatTrailerSteel', 0x72797c));
    const trailerTyreGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.16, 10);
    trailerTyreGeo.rotateX(Math.PI / 2);
    place(boatWheelXf, trailerTyreGeo, getMat('boatTrailerTyre', 0x222628));

    Details.homeWindows = winXf.length;
    Details.homeLitWindows = winLitXf.length;
    Details.homeFences = postXf.length;
    Details.homeFlowers = flowerXf.length;
  }

  /* ---------- cell phone tower ---------- */
  let towerBeacon = null;

  function beam(a, b, radius, material) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz) || 0.001;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 5), material);
    m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(dx / len, dy / len, dz / len));
    m.castShadow = true;
    return m;
  }

  function buildCellTower(scene) {
    const x = 345, z = 120;
    const baseY = CC.heightAt(x, z);
    const g = new THREE.Group();
    const steel = getMat('towerSteel', 0xa8b0b3);
    const dark = getMat('towerDark', 0x646d71);
    const panelMat = getMat('towerPanel', 0xd8dcd6);
    const levels = 8, segH = 9, topW = 1.4, bottomW = 7;

    function corners(w, y) {
      return [[-w/2,y,-w/2],[-w/2,y,w/2],[w/2,y,-w/2],[w/2,y,w/2]];
    }
    for (let i = 0; i < levels; i++) {
      const y0 = i * segH, y1 = (i + 1) * segH;
      const w0 = bottomW + (topW - bottomW) * (i / levels);
      const w1 = bottomW + (topW - bottomW) * ((i + 1) / levels);
      const c0 = corners(w0, y0), c1 = corners(w1, y1);
      // Legs.
      for (let k = 0; k < 4; k++) g.add(beam(c0[k], c1[k], 0.18, steel));
      // Horizontal rings and X braces on each face.
      for (let k = 0; k < 4; k++) {
        const k2 = (k + 1) % 4;
        g.add(beam(c1[k], c1[k2], 0.09, dark));
        g.add(beam(c0[k], c1[k2], 0.07, dark));
        g.add(beam(c0[k2], c1[k], 0.07, dark));
      }
    }
    // Antenna arrays on three sides at three heights.
    [0.42, 0.62, 0.82].forEach(function (frac) {
      const y = frac * levels * segH;
      const w = bottomW + (topW - bottomW) * frac;
      for (let side = 0; side < 3; side++) {
        const a = side * Math.PI * 2 / 3;
        const px = Math.cos(a) * (w * 0.5 + 0.7), pz = Math.sin(a) * (w * 0.5 + 0.7);
        const panel = box(2.6, 1.9, 0.35, panelMat, px, y, pz);
        panel.rotation.y = -a + Math.PI / 2;
        g.add(panel);
      }
    });
    // Top beacon.
    towerBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0x8b1a12, emissive: 0xff2a14, emissiveIntensity: 0.2 }));
    towerBeacon.position.y = levels * segH + 1.2;
    g.add(towerBeacon);
    g.add(beam([0, levels * segH, 0], [0, levels * segH + 1.2, 0], 0.12, dark));

    // Fenced compound and equipment shed.
    const fenceMat = getMat('towerFence', 0x8d9496);
    for (let dx = -11; dx <= 11; dx += 2.2) {
      [-11, 11].forEach(function (dz) {
        g.add(cylinder(0.07, 0.07, 2.6, 4, fenceMat, dx, 1.3, dz));
        g.add(cylinder(0.07, 0.07, 2.6, 4, fenceMat, dz, 1.3, dx));
      });
    }
    [-11, 11].forEach(function (d) {
      g.add(box(22, 0.06, 0.06, fenceMat, 0, 2.5, d));
      g.add(box(0.06, 0.06, 22, fenceMat, d, 2.5, 0));
    });
    const shed = box(5, 3, 4, getMat('towerShed', 0x9fa39b), 8, 1.5, 8);
    g.add(shed);
    g.add(box(5.4, 0.3, 4.4, getMat('towerShedRoof', 0x6d746e), 8, 3.15, 8));

    g.position.set(x, baseY, z);
    scene.add(g);
    Details.cellTowers = (Details.cellTowers || 0) + 1;
  }

  // Two large parabolic dishes share a fenced pad immediately west of the
  // cell tower, so they read as part of the same communications site.
  function satelliteDish(g, x, z, rimY, radius, yaw, tilt) {
    const steel = getMat('satDishSteel', 0x929a9d);
    const shell = getMat('satDishShell', 0xe7e9e3, { side: THREE.DoubleSide });
    const rimMat = getMat('satDishRim', 0xa8b0b2);
    const feedMat = getMat('satDishFeed', 0x596166);
    const capStart = Math.PI * 0.62;
    const rimRadius = Math.sin(capStart) * radius;
    const bowlDrop = Math.cos(capStart) * radius;

    g.add(cylinder(1.25, 1.55, 0.55, 12, getMat('satDishBase', 0xa6aaa5), x, 0.28, z));
    beamBetween(g, x, 0.4, z, x, rimY - 0.25, z, 0.42, steel);
    // Diagonal braces keep the tall pedestal from looking like a bare pole.
    [-1, 1].forEach(function (s) {
      beamBetween(g, x, 1.1, z, x, rimY - 1.5, z + s * 1.7, 0.13, steel);
    });

    const mount = new THREE.Group();
    mount.position.set(x, rimY, z);
    mount.rotation.y = yaw;
    g.add(mount);
    const face = new THREE.Group();
    face.rotation.x = tilt;
    mount.add(face);

    const bowl = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 22, 10, 0, Math.PI * 2, capStart, Math.PI - capStart),
      shell
    );
    bowl.position.y = -bowlDrop;
    bowl.castShadow = true; bowl.receiveShadow = true;
    face.add(bowl);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(rimRadius, 0.16, 6, 28), rimMat);
    rim.rotation.x = -Math.PI / 2;
    face.add(rim);

    const feedY = radius * 0.62;
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.1, 10), feedMat);
    horn.rotation.x = Math.PI;
    horn.position.y = feedY;
    face.add(horn);
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3 + 0.35;
      beamBetween(face,
        Math.cos(a) * rimRadius * 0.82, -0.1, Math.sin(a) * rimRadius * 0.82,
        0, feedY - 0.45, 0, 0.08, steel);
    }
    return face;
  }

  function buildSatelliteDishes() {
    const site = serviceSite('satellite');
    if (!site) return;
    const g = site.g, q = site.q;
    const gravelPad = servicePad(g, q.w - 2, q.h - 4, 0xa1a59f, 0.06);
    gravelPad.material = satelliteGravelMaterial();
    gravelPad.name = 'SatelliteUplinkGravelPad';
    gravelPad.userData.paved = false;
    gravelPad.userData.gravel = true;
    Details.satelliteGravel = gravelPad;
    const fenceColliders = buildAirportChainLinkFence(g, site, {
      height: 3.05, topRailY: 2.98, coilY: 3.55, postHeight: 3.35,
      colliderHeight: 3.9, obstacleType: 'satellite_fence',
      colliderKey: 'satelliteFenceColliders', skipStats: true,
      gateT: 0.5, gateHalf: 4
    });
    Details.satelliteFenceColliders = fenceColliders;
    satelliteDish(g, 0, -10, 5.2, 5.6, 0.35, 0.16);
    satelliteDish(g, 0, 10, 4.6, 4.8, Math.PI + 0.45, 0.22);

    const cabinet = getMat('satCabinet', 0x9fa6a3);
    g.add(box(4.8, 3.2, 4.4, cabinet, 6, 1.6, 0));
    g.add(box(5.2, 0.35, 4.8, getMat('satCabinetRoof', 0x6d7475), 6, 3.35, 0));
    [-1.4, 0, 1.4].forEach(function (oz) {
      g.add(box(0.16, 1.5, 0.55, getMat('satVent', 0x60686b), 8.48, 1.8, oz));
    });
    // Sketchfab satellite dish on the equipment cabinet roof.
    addSketchfabDetail(g, 'sk_satellite_dish', 'satellite_dish', 6, 3.54, 0, 0.45, 1.0);
    // Three windowless faces carry the supplied logo; the east vent face is
    // intentionally left clear for airflow and service access.
    const skyTapLogoTex = new THREE.TextureLoader().load(CC.SkyTapLogoTexture);
    if (THREE.SRGBColorSpace) skyTapLogoTex.colorSpace = THREE.SRGBColorSpace;
    skyTapLogoTex.magFilter = THREE.LinearFilter;
    skyTapLogoTex.minFilter = THREE.LinearMipmapLinearFilter;
    const skyTapLogoMat = new THREE.MeshBasicMaterial({
      map: skyTapLogoTex, side: THREE.DoubleSide
    });
    Details.satelliteControlLogos = [];
    [
      { side: 'South', x: 6, z: 2.23, yaw: 0 },
      { side: 'North', x: 6, z: -2.23, yaw: Math.PI },
      { side: 'West', x: 3.57, z: 0, yaw: -Math.PI / 2 }
    ].forEach(function (face) {
      const logo = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 2.35), skyTapLogoMat);
      logo.name = 'SkyTapControlLogo' + face.side;
      logo.position.set(face.x, 1.65, face.z);
      logo.rotation.y = face.yaw;
      logo.renderOrder = 2;
      g.add(logo);
      Details.satelliteControlLogos.push(logo);
    });

    // Keep the freestanding sign left of the entrance so its posts never block
    // the eight-metre vehicle and pedestrian gate.
    const skyTapTex = new THREE.TextureLoader().load(CC.SkyTapSignTexture);
    if (THREE.SRGBColorSpace) skyTapTex.colorSpace = THREE.SRGBColorSpace;
    skyTapTex.magFilter = THREE.LinearFilter;
    skyTapTex.minFilter = THREE.LinearMipmapLinearFilter;
    const skyTapSign = new THREE.Mesh(new THREE.PlaneGeometry(6.95, 9.0),
      new THREE.MeshBasicMaterial({
        map: skyTapTex, side: THREE.DoubleSide, transparent: true,
        alphaTest: 0.08, depthWrite: false
      }));
    skyTapSign.name = 'SkyTapNetworksUplinkSign';
    skyTapSign.position.set(-5, 4.5, 21.5);
    skyTapSign.renderOrder = 3;
    g.add(skyTapSign);
    Details.skyTapSign = skyTapSign;

    const satelliteWarningTex = new THREE.TextureLoader().load(CC.HighVoltageSignTexture);
    if (THREE.SRGBColorSpace) satelliteWarningTex.colorSpace = THREE.SRGBColorSpace;
    satelliteWarningTex.magFilter = THREE.LinearFilter;
    satelliteWarningTex.minFilter = THREE.LinearMipmapLinearFilter;
    const satelliteWarningMat = new THREE.MeshBasicMaterial({
      map: satelliteWarningTex, side: THREE.DoubleSide, transparent: true,
      alphaTest: 0.08, depthWrite: false
    });
    Details.satelliteWarningSigns = [];
    [
      { x: 5.5, z: q.h * 0.5 - 1.88, yaw: 0 },
      { x: -q.w * 0.5 + 1.88, z: 3, yaw: -Math.PI / 2 }
    ].forEach(function (p, i) {
      const warning = new THREE.Mesh(new THREE.PlaneGeometry(2.12, 3.6), satelliteWarningMat);
      warning.name = 'SatelliteHighVoltageWarning' + (i + 1);
      warning.position.set(p.x, 1.8, p.z);
      warning.rotation.y = p.yaw;
      warning.renderOrder = 3;
      g.add(warning);
      Details.satelliteWarningSigns.push(warning);
    });

    const gateArm = new THREE.Group();
    gateArm.position.set(-4, 0, q.h * 0.5 - 2);
    gateArm.add(box(8, 0.18, 0.22, getMat('satGateArm', 0xe6e2cf), 4, 1.25, 0));
    for (let i = 0; i < 4; i++) {
      gateArm.add(box(0.85, 0.22, 0.26, getMat('satGateStripe', 0xcf3b2f), 1 + i * 2, 1.25, 0));
    }
    g.add(gateArm);
    Details.satelliteGateArm = gateArm;
    Details.satelliteGate = { x: q.x, z: q.z + q.h * 0.5 - 2, halfWidth: 4 };

    serviceObstacle(site, 0, -10, 5.4);
    serviceObstacle(site, 0, 10, 4.6);
    serviceObstacle(site, 6, 0, 2.7);
    Details.satelliteSite = true;
    Details.satelliteDishes = 2;
    serviceDone(site);
  }

  /* ---------- scenery ---------- */
  function clearOfObstacles(x, z, r) {
    for (let i = 0; i < CC.World.obstacles.length; i++) {
      const o = CC.World.obstacles[i];
      const min = r + o.r;
      if ((x - o.x) * (x - o.x) + (z - o.z) * (z - o.z) < min * min) return false;
    }
    return true;
  }

  function buildExtraVegetation(scene) {
    const IM = CC.ImageMap;
    const W = C.ASSET_WORLD;
    if (CC.refreshPavedFootprints) CC.refreshPavedFootprints(scene);
    const pines = [], broads = [], bushes = [];
    let attempts = 0;
    while (pines.length + broads.length < 1500 && attempts < 60000) {
      attempts++;
      const x = U.randRange(rng, W.minX + 10, W.maxX - 10);
      const z = U.randRange(rng, W.minZ + 10, W.maxZ - 10);
      if (!dry(x, z) || !isGreen(x, z) || isRoad(x, z) || inPlayZone(x, z)) continue;
      if (CC.isSceneryBlocked && CC.isSceneryBlocked(x, z, 1.0)) continue;
      if (CC.isOilRefineryClearZone && CC.isOilRefineryClearZone(x, z)) continue;
      if (CC.nearNatureTrail && CC.nearNatureTrail(x, z)) continue;
      if (!clearOfObstacles(x, z, 2.6)) continue;
      (rng() < 0.62 ? pines : broads).push([x, z, U.randRange(rng, 0.75, 1.35)]);
    }
    attempts = 0;
    while (bushes.length < 2400 && attempts < 50000) {
      attempts++;
      const x = U.randRange(rng, W.minX + 8, W.maxX - 8);
      const z = U.randRange(rng, W.minZ + 8, W.maxZ - 8);
      if (inPlayZone(x, z)) continue;
      if (CC.isSceneryBlocked && CC.isSceneryBlocked(x, z, 0.5)) continue;
      if (CC.isOilRefineryClearZone && CC.isOilRefineryClearZone(x, z)) continue;
      if (CC.nearNatureTrail && CC.nearNatureTrail(x, z, 4.8)) continue;
      if (!clearOfObstacles(x, z, 0.5)) continue;
      if (!dry(x, z) || !isGreen(x, z) || isRoad(x, z)) {
        if (!dry(x, z) || (CC.World.imageMode && IM && IM.classify(x, z) !== CLS.SAND)) continue;
      }
      bushes.push([x, z, U.randRange(rng, 0.55, 1.5)]);
    }

    // Keep the front driveway clear of procedural scenery trees (the pine on
    // the approach to the home at x -87.7, z -231.0 blocked the driveway).
    function clearDrivewayTrees(list) {
      for (let i = list.length - 1; i >= 0; i--) {
        const x = list[i][0], z = list[i][1];
        if (U.distance2D(x, z, -72.54, -224.23) < 2.5 ||
            U.distance2D(x, z, -76.49, -227.12) < 2.5) {
          list.splice(i, 1);
        }
      }
    }
    clearDrivewayTrees(pines);
    clearDrivewayTrees(broads);

    function instanced(geo, material, spots, place) {
      return tiledInstances(scene, geo, material, spots, place, null, false);
    }
    const trunkMat = getMat('extraTrunk', C.COLORS.trunk);
    const pineMat = getMat('extraPine', C.COLORS.pine);
    const broadMat = getMat('extraBroad', 0x5d9a52);
    const MA = CC.ModelAdapter;
    const canBillboard = !!(MA && typeof MA.queueInstance === 'function');
    const pineModels = availableFoliageModels(FOLIAGE_BILLBOARD_PINES);
    const broadModels = availableFoliageModels(FOLIAGE_BILLBOARD_BROADS);
    const bushModels = availableFoliageModels(FOLIAGE_BILLBOARD_BUSHES);

    if (canBillboard && pineModels.length) {
      for (let i = 0; i < pines.length; i++) {
        const s = pines[i];
        const rot = rng() * Math.PI * 2; rng(); // matches old trunk + cone passes
        const id = pineModels[Math.abs(i * 7 + Math.floor(s[0] * 3 + s[1] * 5)) % pineModels.length];
        MA.queueInstance(id, {
          x: s[0], y: CC.heightAt(s[0], s[1]), z: s[1],
          rotation: rot, scale: s[2] * 0.82
        });
      }
      Details.billboardTrees = (Details.billboardTrees || 0) + pines.length;
    } else {
      instanced(new THREE.CylinderGeometry(0.16, 0.23, 2.7, 5), trunkMat, pines, function (d, s) {
        d.position.set(s[0], CC.heightAt(s[0], s[1]) + 1.35 * s[2], s[1]);
        d.rotation.set(0, rng() * Math.PI * 2, 0);
        d.scale.setScalar(s[2]);
      });
      instanced(new THREE.ConeGeometry(1.7, 4.7, 6), pineMat, pines, function (d, s) {
        d.position.set(s[0], CC.heightAt(s[0], s[1]) + 4.2 * s[2], s[1]);
        d.rotation.set(0, rng() * Math.PI * 2, 0);
        d.scale.setScalar(s[2]);
      });
    }
    if (canBillboard && broadModels.length) {
      for (let i = 0; i < broads.length; i++) {
        const s = broads[i];
        const rot = rng() * Math.PI * 2; rng(); // matches old trunk + crown passes
        const id = broadModels[Math.abs(i * 11 + Math.floor(s[0] * 5 + s[1] * 3)) % broadModels.length];
        MA.queueInstance(id, {
          x: s[0], y: CC.heightAt(s[0], s[1]), z: s[1],
          rotation: rot, scale: s[2] * 0.82
        });
      }
      Details.billboardTrees = (Details.billboardTrees || 0) + broads.length;
    } else {
      instanced(new THREE.CylinderGeometry(0.2, 0.28, 3.2, 6), trunkMat, broads, function (d, s) {
        d.position.set(s[0], CC.heightAt(s[0], s[1]) + 1.6 * s[2], s[1]);
        d.rotation.set(0, rng() * Math.PI * 2, 0);
        d.scale.setScalar(s[2]);
      });
      instanced(new THREE.IcosahedronGeometry(2.1, 0), broadMat, broads, function (d, s) {
        d.position.set(s[0], CC.heightAt(s[0], s[1]) + 4.3 * s[2], s[1]);
        d.rotation.set(0, rng() * Math.PI * 2, 0);
        d.scale.set(s[2], s[2] * 0.85, s[2]);
      });
    }

    let bushMesh = null;
    if (canBillboard && bushModels.length) {
      for (let i = 0; i < bushes.length; i++) {
        const s = bushes[i];
        const rot = rng() * Math.PI * 2;
        // The old instanced color loop consumed three rng values per bush;
        // consume them here too so later world dressing keeps its layout.
        rng(); rng(); rng();
        const id = bushModels[Math.abs(i * 5 + Math.floor(s[0] * 7 + s[1] * 3)) % bushModels.length];
        MA.queueInstance(id, {
          x: s[0], y: CC.heightAt(s[0], s[1]), z: s[1],
          rotation: rot, scale: s[2] * 0.9
        });
      }
      Details.billboardBushes = (Details.billboardBushes || 0) + bushes.length;
    } else {
      bushMesh = instanced(new THREE.IcosahedronGeometry(1, 0),
        getMat('bush', 0x4f8a49), bushes, function (d, s) {
          d.position.set(s[0], CC.heightAt(s[0], s[1]) + 0.55 * s[2], s[1]);
          d.rotation.set(0, rng() * Math.PI * 2, 0);
          d.scale.set(s[2], s[2] * 0.7, s[2]);
        });
      if (bushMesh) {
        const col = new THREE.Color();
        bushes.forEach(function (s, i) {
          col.setHSL(0.27 + rng() * 0.07, 0.34 + rng() * 0.16, 0.28 + rng() * 0.16);
          bushMesh.setColorAt(i, col);
        });
      }
    }
    Details.extraTrees = pines.length + broads.length;
    Details.bushes = bushes.length;
  }

  // Grass fields, roadside tufts, weeds and wildflowers are all rendered by
  // the chunked instanced PSXGrass system (CC.PSXGrass).

  function buildHomeShrubs(scene) {
    const homes = CC.World.obstacles.filter(function (o) { return o.type === 'home'; });
    const spots = [];
    homes.forEach(function (h) {
      const count = 3 + Math.floor(rng() * 4);
      for (let i = 0; i < count; i++) {
        const a = rng() * Math.PI * 2;
        const r = h.r + U.randRange(rng, 1.4, 4.2);
        const x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r;
        if (!dry(x, z) || isRoad(x, z)) continue;
        if (CC.isSceneryBlocked && CC.isSceneryBlocked(x, z, 0.5)) continue;
        if (CC.isOilRefineryClearZone && CC.isOilRefineryClearZone(x, z)) continue;
        if (!clearOfObstacles(x, z, 0.6)) continue;
        spots.push([x, z, U.randRange(rng, 0.55, 1.15), rng()]);
      }
    });
    if (!spots.length) return;
    const MA = CC.ModelAdapter;
    const bushModels = availableFoliageModels(FOLIAGE_BILLBOARD_BUSHES);
    if (bushModels.length && MA && typeof MA.queueInstance === 'function') {
      for (let i = 0; i < spots.length; i++) {
        const s = spots[i];
        const rot = rng() * Math.PI * 2;
        const id = bushModels[Math.abs(i * 5 + Math.floor(s[0] * 7 + s[1] * 3)) % bushModels.length];
        MA.queueInstance(id, {
          x: s[0], y: CC.heightAt(s[0], s[1]), z: s[1],
          rotation: rot, scale: s[2] * 0.85
        });
      }
      Details.billboardBushes = (Details.billboardBushes || 0) + spots.length;
      Details.shrubs = spots.length;
      return;
    }
    const mesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.85, 0),
      new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), spots.length
    );
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const greens = [0x4f8a49, 0x5f9c4e, 0x3f7a43, 0x79a75a];
    spots.forEach(function (s, i) {
      dummy.position.set(s[0], CC.heightAt(s[0], s[1]) + 0.5 * s[2], s[1]);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(s[2], s[2] * 0.8, s[2]);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      col.setHex(greens[Math.floor(s[3] * greens.length) % greens.length]);
      mesh.setColorAt(i, col);
    });
    mesh.castShadow = false; mesh.receiveShadow = true;
    scene.add(mesh);
    Details.shrubs = spots.length;
  }

  function buildParkedVehicles(scene) {
    if (!CC.VehicleFactory) return;
    const buildings = (CC.World.imageBuildings && CC.World.imageBuildings.length) ?
      CC.World.imageBuildings.filter(function (b) { return b && !b.islandExport; }) :
      CC.World.obstacles.filter(function (o) { return o.type === 'home'; }).map(function (o) {
        return { x: o.x, z: o.z, w: o.r * 2.1, l: o.r * 2.1 };
      });
    const gravel = getMat('driveway', 0x8b8577);
    const colors = [0xd9d6c9, 0x7d9ab5, 0xc67d6a, 0x9fb08b, 0xd6b45f, 0xe8e5dc];
    const kinds = ['car', 'car', 'truck', 'coupe', 'muscleCar', 'taxi', 'limo', 'offroad', 'compact'];
    const spots = (CC.drivewayCarSpots = []);
    // Fast-food parking bays get real stealable ParkedCar instances too.
    (Details.fastFoodParkingSpots || []).forEach(function (spot) {
      spots.push({ x: spot.x, z: spot.z, h: spot.h, kind: spot.kind, color: spot.color });
      Details.parkedVehicles++;
    });
    buildings.forEach(function (b) {
      const driveRoll = rng();
      // The relocated Harbor Grill house always receives a driveway; keeping
      // the rng draw above preserves the rest of the neighbourhood layout.
      const forceDrive = b.forceDriveway === true;
      if (driveRoll > 0.48 && !forceDrive) return;
      const nr = CC.nearestRoad(b.x, b.z, 'paved');
      if (!nr) return;
      const dx = nr.x - b.x, dz = nr.z - b.z;
      const d = Math.hypot(dx, dz) || 1;
      const ux = dx / d, uz = dz / d;
      // Start the driveway outside the building's actual footprint (no clipping).
      const hw = b.w * 0.5, hl = b.l * 0.5;
      const tx = Math.abs(ux) > 1e-4 ? hw / Math.abs(ux) : Infinity;
      const tz = Math.abs(uz) > 1e-4 ? hl / Math.abs(uz) : Infinity;
      const start = Math.min(tx, tz) + 0.9;
      const end = Math.min(d - nr.width * 0.5 - 1.5, start + 13);
      if (end - start < 4.5) return;
      const mid = (start + end) * 0.5;
      const cx = b.x + ux * mid, cz = b.z + uz * mid;
      if (!dry(cx, cz)) return;
      const len = end - start;
      const drive = box(3.6, 0.07, len, gravel, cx, CC.heightAt(cx, cz) + 0.05, cz);
      drive.rotation.y = Math.atan2(ux, uz);
      drive.castShadow = false;
      drive.userData.paved = true;
      scene.add(drive);
      Details.driveways++;

      if (!forceDrive && rng() < 0.82) {
        const vx = b.x + ux * (end - 2.6), vz = b.z + uz * (end - 2.6);
        if (!dry(vx, vz)) return;
        const kind = U.pick(rng, kinds);
        const color = colors[Math.floor(rng() * colors.length)];
        const heading = Math.atan2(ux, uz) + (rng() < 0.5 ? 0 : Math.PI);
        // NPCSystem turns these into real stealable ParkedCar instances after
        // the world is built, so every driveway car can be entered with E.
        spots.push({ x: vx, z: vz, h: heading, kind: kind, color: color });
        Details.parkedVehicles++;
      }
    });
  }

  /* ---------- PSXGrass procedural grass & coastal foliage ---------- */
  // Replaces every legacy grass generator (old instanced ground cover, beach
  // sea-grass blobs, marsh / pond reeds and the CC0 grass & flower cards) with
  // the chunked instanced PSXGrass system: inland meadow, coastal dune sea
  // oats and tidal marsh reeds. Built after all roads, trails, buildings,
  // scenery and beach dunes exist so masks and biome hooks see the final world.
  const GRASS_MASK = { minX: -475, maxX: 895, minZ: -2255, maxZ: 425, cell: 2 };
  let grassMask = null, grassMaskW = 0, grassMaskH = 0;

  function stampGrassDisc(x, z, r) {
    const M = GRASS_MASK, c = M.cell, r2 = r * r;
    const ix0 = Math.max(0, Math.floor((x - r - M.minX) / c));
    const ix1 = Math.min(grassMaskW - 1, Math.floor((x + r - M.minX) / c));
    const iz0 = Math.max(0, Math.floor((z - r - M.minZ) / c));
    const iz1 = Math.min(grassMaskH - 1, Math.floor((z + r - M.minZ) / c));
    for (let iz = iz0; iz <= iz1; iz++) {
      const cz = M.minZ + (iz + 0.5) * c;
      for (let ix = ix0; ix <= ix1; ix++) {
        const cx = M.minX + (ix + 0.5) * c;
        const dx = cx - x, dz = cz - z;
        if (dx * dx + dz * dz <= r2) grassMask[iz * grassMaskW + ix] = 1;
      }
    }
  }
  function stampGrassSegment(ax, az, bx, bz, r) {
    const len = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(1, Math.ceil(len / 1.4));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      stampGrassDisc(ax + (bx - ax) * t, az + (bz - az) * t, r);
    }
  }
  function stampGrassRect(x0, z0, x1, z1) {
    const M = GRASS_MASK, c = M.cell;
    const ix0 = Math.max(0, Math.floor((x0 - 0.6 - M.minX) / c));
    const ix1 = Math.min(grassMaskW - 1, Math.floor((x1 + 0.6 - M.minX) / c));
    const iz0 = Math.max(0, Math.floor((z0 - 0.6 - M.minZ) / c));
    const iz1 = Math.min(grassMaskH - 1, Math.floor((z1 + 0.6 - M.minZ) / c));
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) grassMask[iz * grassMaskW + ix] = 1;
    }
  }
  function buildGrassMask(scene) {
    const M = GRASS_MASK, c = M.cell;
    grassMaskW = Math.ceil((M.maxX - M.minX) / c);
    grassMaskH = Math.ceil((M.maxZ - M.minZ) / c);
    grassMask = new Uint8Array(grassMaskW * grassMaskH);
    // Painted ground rectangles (paths, aprons, skate park, pools).
    (CC._pavedRects || []).forEach(function (r) {
      stampGrassRect(r.x0, r.z0, r.x1, r.z1);
    });
    // The amusement park grounds are kept completely grass-free.
    {
      const zones = CC.ImageMap && CC.ImageMap.zones;
      const q = zones && zones.amusement;
      if (q && q.w > 0 && q.h > 0) {
        stampGrassRect(q.x - q.w * 0.5, q.z - q.h * 0.5,
          q.x + q.w * 0.5, q.z + q.h * 0.5);
      }
    }
    // Tagged flat pavement meshes (service pads, parking lots, parking aprons).
    if (scene && scene.traverse) {
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3();
      scene.traverse(function (o) {
        if (!o || !o.isMesh || o.isInstancedMesh || !o.geometry) return;
        if (!(o.userData && o.userData.paved)) return;
        const g = o.geometry;
        if (!g.boundingBox) g.computeBoundingBox();
        if (!g.boundingBox) return;
        box.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
        if (!isFinite(box.min.x) || !isFinite(box.max.x)) return;
        stampGrassRect(box.min.x, box.min.z, box.max.x, box.max.z);
      });
    }
    // Paved roads, gravel roads, shoulders and bridges.
    (CC.roadSegments || []).forEach(function (seg) {
      stampGrassSegment(seg.ax, seg.az, seg.bx, seg.bz, seg.width * 0.5 + 2.05);
    });
    // Dirt trails: town nature trails + Northeast Expansion footpaths.
    function stampPath(path, radius) {
      if (!path || path.length < 2) return;
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i];
        if (!a || !b) continue;
        stampGrassSegment(a.x, a.z, b.x, b.z, radius);
      }
    }
    try {
      const runs = CC.natureTrailPaths ? CC.natureTrailPaths() : [];
      runs.forEach(function (group) {
        (group || []).forEach(function (path) { stampPath(path, 2.0); });
      });
    } catch (err) { /* trail data unavailable */ }
    if (CC.NortheastExpansion && CC.NortheastExpansion.trails) {
      CC.NortheastExpansion.trails.forEach(function (t) {
        if (t && t.points) stampPath(t.points, 1.9);
      });
    }
    // Blocking structures and large props. Small / natural scenery (trees,
    // rocks, dunes, signs, fences, lamps...) is left alone so grass grows
    // naturally around trunks, posts and rocks.
    const SKIP = {
      tree: 1, palm: 1, dune: 1, rock: 1, sign: 1, 'harbor sign': 1,
      fence: 1, guardrail: 1, busstop: 1, trashcan: 1, trash: 1, umbrella: 1,
      lamp: 1, hydrant: 1, coastalBarrier: 1, boat: 1, 'map edit tree': 1
    };
    ((CC.World && CC.World.obstacles) || []).forEach(function (o) {
      if (!o || o.disabled || SKIP[o.type]) return;
      if (!isFinite(o.x) || !isFinite(o.z)) return;
      stampGrassDisc(o.x, o.z, Math.max(0.5, Number(o.r) || 0.5) + 0.35);
    });
  }
  function grassMasked(x, z) {
    const M = GRASS_MASK, c = M.cell;
    const ix = Math.floor((x - M.minX) / c), iz = Math.floor((z - M.minZ) / c);
    if (ix < 0 || iz < 0 || ix >= grassMaskW || iz >= grassMaskH) return true;
    return grassMask[iz * grassMaskW + ix] !== 0;
  }

  const PSXGrass = (CC.PSXGrass = {
    ready: false,
    systems: [],
    stats: null,
    init: function (scene) {
      if (PSXGrass.ready) return PSXGrass;
      const Grass = CC.PSXGrassSystem;
      if (!Grass) {
        if (window.console) console.warn('[PSXGrass] PSXGrass.global.js is not loaded');
        return PSXGrass;
      }
      const t0 = (window.performance && performance.now) ? performance.now() : Date.now();
      buildGrassMask(scene);
      const IM = CC.ImageMap;
      const CLS = (IM && IM.CLS) || { WATER: 1, GRASS: 2, ROAD: 3, BUILDING: 4, SAND: 5, FOREST: 6, MARSH: 7 };
      const seaY = (C && typeof C.SEA_LEVEL === 'number') ? C.SEA_LEVEL : 0;
      const ponds = Details.ponds || [];
      // Draped NE beach ribbons (NC 12 corridor) live on a spatial hash
      // inside NortheastExpansion; this box rejects all other queries cheaply.
      const beachIn = function (x, z) { return x > 200 && x < 880 && z > -650 && z < 405; };
      const beachAt = function (x, z, base) {
        if (!CC.beachSurfaceAt || !beachIn(x, z)) return -Infinity;
        return CC.beachSurfaceAt(x, z, base);
      };
      const getHeightAt = function (x, z) {
        const base = CC.heightAt(x, z);
        const b = beachAt(x, z, base);
        return b > base ? b : base;
      };
      const isBlocked = function (x, z) {
        if (grassMasked(x, z)) return true;
        if (CC.inGoldenDragonLoopInterior && CC.inGoldenDragonLoopInterior(x, z, 0.15)) return true;
        const bev = beachAt(x, z, 0);
        if (bev === -Infinity && CC.coast.isWater(x, z)) return true;
        if (IM && IM.classify) {
          const cls = IM.classify(x, z);
          if (cls === CLS.ROAD || cls === CLS.BUILDING) return true;
          if (cls === CLS.WATER && bev === -Infinity) return true;
        }
        return false;
      };
      const isSandy = function (x, z, h) {
        const bev = beachAt(x, z, h);
        if (bev > seaY + 0.45 && bev < seaY + 7.5) return true; // dry beach ribbon & dunes
        const cls = IM && IM.classify ? IM.classify(x, z) : CLS.GRASS;
        if (cls === CLS.SAND) return h > seaY + 0.5;
        if (cls === CLS.MARSH || cls === CLS.WATER) return false;
        if (CC.coast.distanceToWater) {
          const dw = CC.coast.distanceToWater(x, z);
          if (dw >= 0 && dw <= 36 && h > seaY + 0.7 && h < seaY + 4.8) return true;
        }
        return false;
      };
      const isMarsh = function (x, z, h) {
        if (h > seaY + 2.4) return false;
        const cls = IM && IM.classify ? IM.classify(x, z) : 0;
        if (cls === CLS.MARSH) return true;
        if (CC.coast.inMarsh && CC.coast.inMarsh(x, z)) return true;
        for (let i = 0; i < ponds.length; i++) {
          const p = ponds[i];
          if (!p || !(p.r > 0)) continue;
          const dx = x - p.x, dz = z - p.z, rr = p.r + 4.5;
          if (dx * dx + dz * dz < rr * rr) return true;
        }
        const bev = beachAt(x, z, h);
        if (bev > -Infinity && bev <= seaY + 0.95) return true; // wet sand fringe -> cordgrass
        if (cls !== CLS.SAND && cls !== CLS.WATER && CC.coast.distanceToWater && h <= seaY + 1.7) {
          const dw = CC.coast.distanceToWater(x, z);
          if (dw >= 0 && dw <= 12) return true;
        }
        return false;
      };
      // Strict sand-terrain mask: beaches, sandbars, sandy roadsides and
      // sand-covered hills all reject wildflowers entirely.
      const isSand = function (x, z, h) {
        const cls = IM && IM.classify ? IM.classify(x, z) : -1;
        if (cls === CLS.SAND) return h > seaY + 0.35;
        if (CC.surfaceAt && CC.surfaceAt(x, z) === 'sand') return h > seaY + 0.35;
        if (CC.editorTerrainTypeAt) {
          const et = CC.editorTerrainTypeAt(x, z);
          if (et === 2 || et === 'beach' || et === 'sand') return true;
        }
        const bev = beachAt(x, z, h);
        if (bev > seaY + 0.25) return true;
        return false;
      };
      // Grass density reduced 30% from the previous 46,700-tuft budget
      // (13,500 / 28,000 / 5,200 -> 9,450 / 19,600 / 3,640 = 32,690).
      const regions = [
        { bounds: { minX: -380, maxX: 452, minZ: -336, maxZ: 392 }, attempts: 63000, maxTufts: 9450, maxRenderDistance: 172, seed: 4101 },
        { bounds: { minX: -440, maxX: 860, minZ: -862, maxZ: -336 }, attempts: 122500, maxTufts: 19600, maxRenderDistance: 178, seed: 4102 },
        { bounds: { minX: -270, maxX: 430, minZ: -2220, maxZ: -1600 }, attempts: 42000, maxTufts: 3640, maxRenderDistance: 165, seed: 4103 }
      ];
      regions.forEach(function (r) {
        const sys = new Grass({
          THREE: THREE, scene: scene,
          bounds: r.bounds,
          waterLevel: seaY,
          getHeightAt: getHeightAt,
          isBlocked: isBlocked,
          isSandy: isSandy,
          isMarsh: isMarsh,
          isSand: isSand,
          wildflowerChance: 0.38,
          duneDensityScale: 0.1,
          marshRange: 20,
          coastalRange: 34,
          marshMaxHeight: 2.4,
          maxSlope: 1.05,
          attempts: r.attempts,
          maxTufts: r.maxTufts,
          chunkSize: 56,
          maxRenderDistance: r.maxRenderDistance,
          psxJitter: false,
          windStrength: 0.5,
          windDirection: [0.82, 0.57],
          seed: r.seed
        });
        sys.init();
        PSXGrass.systems.push(sys);
      });
      const totals = { meadow: 0, wildflower: 0, dune: 0, marsh: 0, total: 0, sandHillGrass: 0 };
      PSXGrass.systems.forEach(function (sys) {
        const pl = (sys.stats && sys.stats.placed) || {};
        totals.meadow += pl.meadow || 0;
        totals.wildflower += pl.wildflower || 0;
        totals.dune += pl.dune || 0;
        totals.marsh += pl.marsh || 0;
        totals.total += (sys.stats && sys.stats.total) || 0;
      });
      totals.sandHillGrass = totals.dune;
      PSXGrass.stats = totals;
      PSXGrass.ready = true;
      if (CC.worldCleanupReport) {
        CC.worldCleanupReport.wildflowers = (CC.worldCleanupReport.wildflowers || 0) +
          totals.wildflower + ((CC.NortheastExpansion && CC.NortheastExpansion.northAirportWoods &&
            CC.NortheastExpansion.northAirportWoods.flowers) || 0);
        CC.worldCleanupReport.psxWildflowerTufts = totals.wildflower;
        CC.worldCleanupReport.sandHillGrass = totals.sandHillGrass;
      }
      if (window.console) {
        const now = (window.performance && performance.now) ? performance.now() : Date.now();
        console.info('[PSXGrass] built:', JSON.stringify({
          meadow: totals.meadow, wildflower: totals.wildflower, dune: totals.dune, marsh: totals.marsh,
          sandHillGrass: totals.sandHillGrass,
          total: totals.total,
          chunks: PSXGrass.systems.reduce(function (n, sys) { return n + sys.chunks.length; }, 0),
          ms: Math.round(now - t0)
        }));
      }
      return PSXGrass;
    },
    update: function (dt, camera, entities) {
      if (!PSXGrass.ready) return;
      const systems = PSXGrass.systems;
      for (let i = 0; i < systems.length; i++) systems[i].update(dt, camera, entities);
    },
    setWind: function (strength, direction) {
      const systems = PSXGrass.systems;
      for (let i = 0; i < systems.length; i++) systems[i].setWind(strength, direction);
    },
    setPSXJitter: function (on, resolution) {
      const systems = PSXGrass.systems;
      for (let i = 0; i < systems.length; i++) systems[i].setPSXJitter(on, resolution);
    },
    dispose: function () {
      const systems = PSXGrass.systems;
      for (let i = 0; i < systems.length; i++) systems[i].dispose();
      systems.length = 0;
      PSXGrass.ready = false;
      PSXGrass.stats = null;
      grassMask = null;
    }
  });
  CC.buildPSXGrass = function (scene) { return PSXGrass.init(scene); };

  /* ---------- public lifecycle ---------- */
  // Staged startup list: World.initAsync() executes these with yields between
  // time slices so the loading UI stays responsive; Details.init() remains a
  // synchronous compatibility wrapper.
  Details.buildInitStages = function (scene) {
    let junctions = null;
    const stage = function (name, fn) { return { name: 'details:' + name, run: fn }; };
    return [
      stage('junctions', function () {
        Details.surfacePatches.length = 0;
        CC.staticParkedCars = [];
        junctions = findJunctions();
        Details.junctions = junctions;
      }),
      stage('junctionAprons', function () { buildJunctionAprons(scene, junctions); }),
      stage('roadMarkings', function () { buildRoadMarkings(scene, junctions); }),
      stage('intersectionFurniture', function () { buildIntersectionFurniture(scene, junctions); }),
      stage('drawbridgeLights', function () { buildDrawbridgeLights(scene); }),
      stage('guardRails', function () { buildGuardRails(scene, junctions); }),
      stage('roadSigns', function () { buildRoadSigns(scene); }),
      stage('trailhead', function () { buildTrailhead(scene); }),
      stage('busStops', function () { buildBusStops(scene); }),
      stage('businesses', function () { buildBusinesses(scene); }),
      stage('communityServices', function () { buildCommunityServices(scene); }),
      stage('seawatchSigns', function () { buildSeawatchSigns(scene); }),
      stage('streetLamps', function () { buildStreetLamps(scene); }),
      stage('streetFurniture', function () { buildStreetFurniture(scene); }),
      stage('telephonePoles', function () { buildTelephonePoles(scene); }),
      stage('marina', function () { buildMarina(scene); }),
      stage('cellTower', function () { buildCellTower(scene); }),
      stage('animatedWater', function () { buildAnimatedWater(scene); }),
      stage('ponds', function () { buildPonds(scene); }),
      stage('park', function () { buildPark(scene); }),
      stage('farm', function () { buildFarm(scene); }),
      stage('boardwalk', function () { buildBoardwalk(scene); }),
      stage('boardwalkStores', function () {
        if (CC.BoardwalkStoresPSX) {
          const stores = new CC.BoardwalkStoresPSX({ onInteract: null });
          scene.add(stores.group);
          CC.BoardwalkStores = stores;
          Details.boardwalkStores = stores.storeCount;
          Details.boardwalkShops = stores.storeCount;
        }
      }),
      stage('amusementPark', function () { buildAmusementPark(scene); }),
      stage('pier', function () { buildPier(scene); }),
      stage('jetties', function () { buildJetties(scene); }),
      stage('dolphins', function () { buildDolphins(scene); }),
      stage('gasStation', function () { buildGasStation(scene); }),
      stage('fastFood', function () { buildFastFood(scene); }),
      stage('beachRecreation', function () { buildBeachRecreation(scene); }),
      stage('seaLife', function () { buildSeaLife(scene); }),
      // Home upgrades register obstacles first so later trees and shrubs are
      // kept out of the pools, gazebos and formal gardens.
      stage('homeDetails', function () { buildHomeDetails(scene); }),
      stage('extraVegetation', function () { buildExtraVegetation(scene); }),
      stage('beachPlants', function () { buildBeachPlants(scene); }),
      stage('denseForest', function () { buildDenseForest(scene); }),
      stage('homeShrubs', function () { buildHomeShrubs(scene); }),
      stage('parkedVehicles', function () { buildParkedVehicles(scene); }),
      stage('cleanupBridgeDebris', function () { Details.cleanupBridgeDebris(scene); }),
      stage('auditFenceClearance', function () { Details.fencesRemoved = auditFenceClearance(scene); }),
      stage('auditPoleClearance', function () { Details.polesRemoved = auditPoleClearance(scene); })
    ];
  };
  Details.init = function (scene) {
    const stages = Details.buildInitStages(scene);
    if (CC.runStagesSync) return CC.runStagesSync(stages);
    for (let i = 0; i < stages.length; i++) stages[i].run();
    return stages.length;
  };

  function updatePortGuards(dt, time) {
    const padY = Details.portPadY != null ? Details.portPadY : 1.27;
    const player = CC.Game && CC.Game.vehicles ? CC.Game.vehicles[CC.Game.activeKey] : null;
    const px = player && player.pos ? player.pos.x : 0;
    const pz = player && player.pos ? player.pos.z : 0;
    const pSpeed = player && player.speed != null ? Math.abs(player.speed) : 0;
    const gateX = 86.5, gateZ = -171.0;
    const st = Details.portGateState || (Details.portGateState = {
      open: false, openTimer: 0, inspectTimer: 0, guardT: 0
    });
    const gdx = px - gateX, gdz = pz - gateZ;
    const gdist = Math.hypot(gdx, gdz);
    if (st.open) {
      st.openTimer -= dt;
      st.inspectTimer = 0;
      if (st.openTimer <= 0 && gdist > 8.5) {
        st.open = false;
        st.openTimer = 0;
        if (Details.portGateObstacle) Details.portGateObstacle.disabled = false;
      } else if (st.openTimer <= 0) {
        st.openTimer = 0.5; // keep open until the vehicle clears the gate
      }
    } else {
      const nearStop = gdist < 15 && gdist > 4.2 && Math.abs(gdx) < 8.5 && pSpeed < 2.4;
      if (nearStop) {
        st.inspectTimer += dt;
        if (st.inspectTimer >= 1.5) {
          st.open = true;
          st.openTimer = 3.4;
          st.inspectTimer = 1;
          if (Details.portGateObstacle) Details.portGateObstacle.disabled = true;
        }
      } else {
        st.inspectTimer = Math.max(0, st.inspectTimer - dt * 2.5);
      }
    }
    const targetAngle = st.open ? 1.14 : 0;
    const arms = Details.portGateArms || (Details.portGateArm ? [Details.portGateArm] : []);
    arms.forEach(function (arm, i) {
      const sign = arms.length > 1 ? (i === 0 ? 1 : -1) : 1;
      arm.rotation.z = U.damp(arm.rotation.z, sign * targetAngle, 4.5, dt);
    });
    // Wehrmacht gate guards: one steps out of the gatehouse to inspect the
    // stopped vehicle, then returns to his post after the arms lift.
    const gGuards = Details.portGateGuards || [];
    if (gGuards.length) {
      const nearGate = gdist < 90;
      st.guardT = U.damp(st.guardT, st.inspectTimer > 0.02 ? 1 : 0, 3.2, dt);
      const insp = gGuards[0];
      if (insp) {
        const ix = 91.4, iz = -165.2;
        const t = U.smoothstep(0, 1, st.guardT);
        const gx = U.lerp(insp.restX, ix, t), gz = U.lerp(insp.restZ, iz, t);
        insp.group.position.set(gx, padY, gz);
        insp.group.rotation.y = t > 0.15
          ? Math.atan2(px - gx, pz - gz)
          : insp.baseHeading;
        if (nearGate && CC.SoldierRigs && CC.SoldierRigs.update) {
          CC.SoldierRigs.update(insp, dt, t > 0.05 && t < 0.95 ? 'Walk' : 'Idle');
        }
      }
      for (let i = 1; i < gGuards.length; i++) {
        const gd = gGuards[i];
        gd.group.position.set(gd.restX, padY, gd.restZ);
        gd.group.rotation.y = nearGate && gdist < 28 && !st.open
          ? Math.atan2(px - gd.restX, pz - gd.restZ) : gd.baseHeading;
        if (nearGate && CC.SoldierRigs && CC.SoldierRigs.update) {
          CC.SoldierRigs.update(gd, dt, 'Idle');
        }
      }
    }
    const guards = Details.portGuards || [];
    if (!guards.length) return;
    if (Math.hypot(px - 103, pz + 203) > 260) return;
    guards.forEach(function (gd) {
      if (gd.gate || !gd.route) {
        if (CC.SoldierRigs && CC.SoldierRigs.update) CC.SoldierRigs.update(gd, dt, 'Idle');
        return;
      }
      gd.s = (gd.s || 0) + gd.speed * dt;
      const route = gd.route;
      const L = route.length || 0.001;
      const per = L * 2;
      const m = ((gd.s % per) + per) % per;
      let forward = true, dist = m;
      if (m > L) { dist = L - (m - L); forward = false; }
      dist = Math.max(0, Math.min(L, dist));
      let i = 0;
      while (i < route.cum.length - 2 && route.cum[i + 1] < dist) i++;
      const a = route.points[i], b = route.points[i + 1];
      const segLen = Math.max(0.0001, route.cum[i + 1] - route.cum[i]);
      const tt = Math.max(0, Math.min(1, (dist - route.cum[i]) / segLen));
      const x = a[0] + (b[0] - a[0]) * tt;
      const z = a[1] + (b[1] - a[1]) * tt;
      let ddx = b[0] - a[0], ddz = b[1] - a[1];
      if (!forward) { ddx = -ddx; ddz = -ddz; }
      gd.group.position.set(x, gd.padY || 0, z);
      gd.group.rotation.y = Math.atan2(ddx, ddz);
      if (CC.SoldierRigs && CC.SoldierRigs.update) CC.SoldierRigs.update(gd, dt, 'Walk');
    });
  }

  Details.update = function (dt, time) {
    // The two approaches alternate green every 12 seconds, with a yellow change.
    const cycle = 12;
    const phase = (time / cycle) % 1;
    const greenAxis = phase < 0.5 ? 0 : 1;
    const local = (phase < 0.5 ? phase : phase - 0.5) / 0.5;
    const changing = local > 0.86;
    Details.signalStates[0] = greenAxis === 0 ? (changing ? 'yellow' : 'green') : 'red';
    Details.signalStates[1] = greenAxis === 1 ? (changing ? 'yellow' : 'green') : 'red';
    Details.signalStates[2] = CC.Drawbridges ? CC.Drawbridges.lightState() : 'green';
    for (let axis = 0; axis < bulbMats.length; axis++) {
      const state = Details.signalStates[axis], bulbs = bulbMats[axis];
      bulbs.red.emissiveIntensity = state === 'red' ? 2.2 : 0.05;
      bulbs.yellow.emissiveIntensity = state === 'yellow' ? 2.2 : 0.05;
      bulbs.green.emissiveIntensity = state === 'green' ? 2.0 : 0.05;
    }
    for (let i = 0; i < Details.signals.length; i++) {
      const sig = Details.signals[i];
      if (sig.drawbridge && sig.span && sig.span.bascule && CC.Drawbridges) {
        sig.state = CC.Drawbridges.lightState(sig.span);
      } else {
        sig.state = Details.signalStates[sig.axis];
      }
    }
    const player = CC.Game && CC.Game.vehicles ? CC.Game.vehicles[CC.Game.activeKey] : null;
    const px = player && player.pos ? player.pos.x : 0;
    const pz = player && player.pos ? player.pos.z : 0;
    const near = function (x, z, r) { const dx = x - px, dz = z - pz; return dx * dx + dz * dz < r * r; };
    const night = CC.Weather ? U.clamp(CC.Weather.night || 0, 0, 1) : 0;
    if (CC.PSXBuildings) {
      CC.PSXBuildings.updateLighting(CC.Weather ? CC.Weather.timeOfDay : null, night);
    }
    if (Details.harborRealtySign && Details.harborRealtySign.setNight) {
      Details.harborRealtySign.setNight(night);
    }
    if (Details.seawatchSigns && Details.seawatchSigns.length) {
      for (let i = 0; i < Details.seawatchSigns.length; i++) {
        if (Details.seawatchSigns[i] && Details.seawatchSigns[i].setNight) {
          Details.seawatchSigns[i].setNight(night);
        }
      }
    }
    if (Details.saltyPawsSign && Details.saltyPawsSign.userData &&
        Details.saltyPawsSign.userData.setNight) {
      Details.saltyPawsSign.userData.setNight(night);
    }
    if (CC.setPineMarketSignNight) CC.setPineMarketSignNight(night);
    if (Details.coastalFuelSign) {
      const fuelSign = Details.coastalFuelSign;
      const fuelNight = night > 0.5;
      if (fuelSign.setNightMode) fuelSign.setNightMode(fuelNight);
      if (fuelSign.update) fuelSign.update(dt, fuelNight);
    }
    if (Details.seasideDinerSign) {
      const dinerSign = Details.seasideDinerSign;
      const dinerNight = night > 0.5;
      if (dinerSign.setNightMode) dinerSign.setNightMode(dinerNight);
      if (dinerSign.update) dinerSign.update(dt);
    }
    if (Details.seasideDinerPoleSign) {
      const dinerPole = Details.seasideDinerPoleSign;
      const dinerPoleNight = night > 0.5;
      if (dinerPole.setNightMode) dinerPole.setNightMode(dinerPoleNight);
      if (dinerPole.update) dinerPole.update(dt);
    }
    if (Details.pawnShopSigns && Details.pawnShopSigns.length) {
      const pawnNight = night > 0.5;
      for (let pi = 0; pi < Details.pawnShopSigns.length; pi++) {
        const ps = Details.pawnShopSigns[pi];
        if (ps && ps.userData && ps.userData.update) ps.userData.update(time, pawnNight);
        else if (ps && ps.update) ps.update(time, pawnNight);
      }
    }
    if (Details.goldenDragonSign) {
      const dragonSign = Details.goldenDragonSign;
      const dragonNight = night > 0.5;
      if (dragonSign.setNightMode) dragonSign.setNightMode(dragonNight);
      if (dragonSign.update) dragonSign.update(dt);
    }
    if (Details.portCityCargoSign) {
      const cargoSign = Details.portCityCargoSign;
      const cargoNight = night > 0.5;
      if (cargoSign.setNightMode) cargoSign.setNightMode(cargoNight);
      if (cargoSign.update) cargoSign.update(dt);
    }
    if (CC.updateABCLiquorSigns) CC.updateABCLiquorSigns(night);
    if (CC.updateLuckyStopSigns) CC.updateLuckyStopSigns(night);
    if (Details.secondAmendmentSign) {
      const secondSign = Details.secondAmendmentSign;
      if (secondSign.update) secondSign.update(time, night > 0.45);
      else if (secondSign.setNightMode) secondSign.setNightMode(night > 0.45);
    }
    if (Details.secondAmendmentRoadsideSign) {
      const secondRoad = Details.secondAmendmentRoadsideSign;
      if (secondRoad.update) secondRoad.update(time, night > 0.45);
      else if (secondRoad.setNightMode) secondRoad.setNightMode(night > 0.45);
    }
    if (Details.happyEndingsSign) {
      const happySign = Details.happyEndingsSign;
      if (happySign.update) happySign.update(time, night > 0.45);
      else if (happySign.setNightMode) happySign.setNightMode(night > 0.45);
    }
    if (Details.happyEndingsStorefrontSign) {
      const storefrontSign = Details.happyEndingsStorefrontSign;
      if (storefrontSign.setNightMode) storefrontSign.setNightMode(night > 0.45);
      if (storefrontSign.update) storefrontSign.update(dt);
    }
    if (Details.noTellMotelRoadsideSign) {
      const motelSign = Details.noTellMotelRoadsideSign;
      // Flashing neon stays lit and readable in broad daylight as well.
      if (motelSign.setNightMode) motelSign.setNightMode(true, 1.0);
      if (motelSign.update) motelSign.update(time, dt);
    }
    if (Details.noTellMotelRooftopSign) {
      const motelRoofSign = Details.noTellMotelRooftopSign;
      if (motelRoofSign.setNightMode) motelRoofSign.setNightMode(true, 1.0);
      if (motelRoofSign.update) motelRoofSign.update(time, dt);
    }
    const ncPortsSign = Details.northCarolinaPortsSign;
    if (ncPortsSign && ncPortsSign.userData && ncPortsSign.userData.update) {
      const portsTod = CC.Weather && typeof CC.Weather.timeOfDay === 'number'
        ? CC.Weather.timeOfDay : (night > 0.5 ? 0.85 : 0.45);
      ncPortsSign.userData.update(dt, { timeOfDay: portsTod });
    }
    const chinesePortSign = Details.chinesePortSign;
    if (chinesePortSign && typeof chinesePortSign.setNightMode === 'function') {
      const signNight = night > 0.45;
      if (Details._chinesePortSignNight !== signNight) {
        Details._chinesePortSignNight = signNight;
        chinesePortSign.setNightMode(signNight);
      }
    }
    const jointSign = Details.jointAirBaseSign;
    if (jointSign && jointSign.userData && jointSign.userData.update) {
      const jointTod = CC.Weather && typeof CC.Weather.timeOfDay === 'number'
        ? CC.Weather.timeOfDay : (night > 0.5 ? 0.85 : 0.45);
      jointSign.userData.update(dt, { timeOfDay: jointTod });
    }
    const postSign = Details.postOfficeSign;
    if (postSign && postSign.userData) {
      if (postSign.userData.updateLighting) postSign.userData.updateLighting(night > 0.5, night);
      if (postSign.userData.update) postSign.userData.update(time);
    }
    const marinaSign = Details.marinaSign;
    if (marinaSign && marinaSign.userData && marinaSign.userData.updateLighting) {
      marinaSign.userData.updateLighting(night > 0.35, 1.0);
    }
    const marinaDock = Details.marinaDock;
    if (marinaDock && marinaDock.userData && marinaDock.userData.setNightMode) {
      marinaDock.userData.setNightMode(night > 0.35);
    }
    const mcdSign = Details.mcdonaldFarmSign;
    if (mcdSign) {
      if (mcdSign.setNightMode) mcdSign.setNightMode(night > 0.35);
      if (mcdSign.update) mcdSign.update(dt, time);
    }
    const coralSign = Details.coralClubRooftopSign;
    if (coralSign && coralSign.userData && coralSign.userData.update) {
      coralSign.userData.update(time, night > 0.5);
    }
    // No need to reassign every Walmart light every frame once it is dark;
    // only refresh when the night level actually moves a visible amount.
    if (Math.abs((Details._lastNight || -1) - night) > 0.01) {
      lampMat.emissiveIntensity = 0.08 + night * 2.1;
      lampGlowMat.opacity = 0.03 + night * 0.4;
      if (Details.parkingLampPoolMat) {
        Details.parkingLampPoolMat.opacity = 0.10 + night * 0.40;
      }
      if (CC.ModelAdapter && CC.ModelAdapter.setNight) CC.ModelAdapter.setNight(night);
      for (let i = 0; i < Details.walmartLights.length; i++) {
        Details.walmartLights[i].intensity = 0.05 + night * 1.35;
      }
      Details._lastNight = night;
    }
    if (Details.streetLampPoolMat) Details.streetLampPoolMat.opacity = night * 0.30;
    if (Details.streetLampPoolMesh) {
      const poolVis = night > 0.02;
      if (Details.streetLampPoolMesh.visible !== poolVis) Details.streetLampPoolMesh.visible = poolVis;
    }
    // Parking-lot lamps (Coral Club, massage, motel/hotels, gas station and
    // Bay Liquor) keep a local pool of warm light at night. Visibility-gate
    // their point lights by player distance so they add no shader cost from
    // across the map.
    for (let i = 0; i < Details.parkingLotLights.length; i++) {
      const pl = Details.parkingLotLights[i];
      if (!pl || !pl.light) continue;
      const pv = near(pl.x, pl.z, 118);
      if (pl.light.visible !== pv) pl.light.visible = pv;
      if (pv) pl.light.intensity = 0.05 + night * 2.2;
    }
    // Point-light distance gating: every visible point light adds a shader
    // loop iteration to all Lambert/Standard materials, even far beyond its
    // cutoff. The Walmart lot (7, cutoff 38 m) and chapel sign (2, ~0.05
    // intensity) therefore switch off as a group beyond 110 m from the
    // player, where their contribution is already exactly zero. Toggling is
    // all-or-nothing per site so only two light-count program variants exist
    // (both pre-compiled in game.js at boot).
    if (Details.walmartLights.length) {
      if (!Details._walmartCenter) {
        const wp = new THREE.Vector3();
        Details.walmartLights[0].getWorldPosition(wp);
        Details._walmartCenter = { x: wp.x, z: wp.z };
      }
      const wd = near(Details._walmartCenter.x, Details._walmartCenter.z, 110);
      if (wd !== Details._walmartVisible) {
        Details._walmartVisible = wd;
        for (let i = 0; i < Details.walmartLights.length; i++) {
          Details.walmartLights[i].visible = wd;
        }
      }
    }
    if (Details.spiritualSign && Details.spiritualSign.lights.length) {
      if (!Details._chapelCenter) {
        const wp = new THREE.Vector3();
        Details.spiritualSign.lights[0].getWorldPosition(wp);
        Details._chapelCenter = { x: wp.x, z: wp.z };
      }
      const cd = near(Details._chapelCenter.x, Details._chapelCenter.z, 90);
      if (cd !== Details._chapelVisible) {
        Details._chapelVisible = cd;
        for (let i = 0; i < Details.spiritualSign.lights.length; i++) {
          Details.spiritualSign.lights[i].visible = cd;
        }
      }
    }
    if (homeLitWindowMat) homeLitWindowMat.emissiveIntensity = 0.08 + night * 2.6;
    if (homePorchMat) {
      homePorchMat.emissiveIntensity = (0.08 + night * 3.2) *
        (0.94 + 0.06 * Math.sin(time * 1.7));
    }
    if (homePorchGlowMat) homePorchGlowMat.opacity = 0.02 + night * 0.38;

    if (towerBeacon) {
      towerBeacon.material.emissiveIntensity = 0.25 + night * (Math.sin(time * 3.1) > 0.6 ? 4.5 : 0.2);
    }
    if (Details.hospitalLandingLightMat) {
      Details.hospitalLandingLightMat.emissiveIntensity = 1.4 + night * 2.8;
      Details.hospitalLandingGlowMat.opacity = 0.12 + night * 0.32;
    }
    if (Details.hospitalSearchlights) {
      for (let i = 0; i < Details.hospitalSearchlights.length; i++) {
        const s = Details.hospitalSearchlights[i];
        s.head.rotation.y = s.baseYaw + Math.sin(time * 0.24 + s.phase) * 0.34;
        s.head.rotation.x = -0.38 + Math.sin(time * 0.17 + s.phase) * 0.07;
      }
      Details.hospitalSearchlightBeamMat.opacity = 0.018 + night * 0.095;
      Details.hospitalSearchlightLensMat.emissiveIntensity = 1.4 + night * 3.2;
    }
    if (Details.airportRadar) Details.airportRadar.rotation.y += dt * 0.5;
    if (Details.outpostFlag) Details.outpostFlag.rotation.y = Math.sin(time * 2.1) * 0.12;
    if (Details.radarBeacon) {
      Details.radarBeacon.material.emissiveIntensity =
        0.3 + night * (Math.sin(time * 4.7) > 0.65 ? 4.2 : 0.2);
    }
    if (Details.controlTowerBeacon) {
      Details.controlTowerBeacon.material.emissiveIntensity =
        0.5 + night * (Math.sin(time * 3.6) > 0.7 ? 3.8 : 0.3);
    }
    if (Details.channelLights) {
      const lights = Details.channelLights;
      if (lights.red) lights.red.emissiveIntensity = 0.35 + night *
        (Math.sin(time * 2.4) > 0 ? 3.2 : 0.45);
      if (lights.green) lights.green.emissiveIntensity = 0.35 + night *
        (Math.sin(time * 2.4 + Math.PI) > 0 ? 3.2 : 0.45);
    }
    // Hold white briefly, sweep blue from one end to the other, hold, reset.
    if (Details.runwayLights.length) {
      const cycle = 8;
      const phase = (time % cycle) / cycle;
      const sweep = U.clamp((phase - 0.08) / 0.62, 0, 1);
      const reset = phase > 0.86;
      const last = Math.max(1, Details.runwayLightStations - 1);
      const litThrough = phase <= 0.08 ? -1 : Math.floor(sweep * last);
      for (let i = 0; i < Details.runwayLights.length; i++) {
        const light = Details.runwayLights[i];
        const blue = !reset && light.order <= litThrough;
        if (light.blue !== blue) {
          const color = blue ? light.blueColor : light.white;
          light.mat.color.setHex(color);
          light.mat.emissive.setHex(color);
          light.mat.emissiveIntensity = blue ? 2.8 : 0.9;
          light.blue = blue;
        }
      }
    }
    if (Details.farmAnimals.length) {
      const fq = CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.farm;
      if (fq && near(fq.x, fq.z, 190)) {
        for (let i = 0; i < Details.farmAnimals.length; i++) {
          const a = Details.farmAnimals[i];
          if (!a.canWalk || !a.handle || !a.handle.attached) continue;
          a.timer -= dt;
          const dx = a.tx - a.group.position.x, dz = a.tz - a.group.position.z;
          const dist = Math.hypot(dx, dz);
          if (a.moving) {
            if (dist < 0.35 || a.timer <= 0) {
              a.moving = false;
              a.timer = 2.2 + (Details._farmAnimalRng ? Details._farmAnimalRng() : Math.random()) * 4.5;
              a.handle.setSpeed(0);
            } else {
              const step = Math.min(dist, a.speed * dt);
              const oldX = a.group.position.x, oldZ = a.group.position.z;
              let nx = oldX + dx / dist * step;
              let nz = oldZ + dz / dist * step;
              // Walk around fences, barns and pen obstacles instead of sliding
              // straight through them; stay inside the fenced farm pen too.
              const penMinX = fq.x - 37.2, penMaxX = fq.x - 4.8;
              const penMinZ = fq.z - 5.2, penMaxZ = fq.z + 13.2;
              nx = U.clamp(nx, penMinX, penMaxX);
              nz = U.clamp(nz, penMinZ, penMaxZ);
              a.group.position.x = nx;
              a.group.position.z = nz;
              let slid = false;
              if (CC.resolveObstacleSlide) {
                const hit = CC.resolveObstacleSlide(a.group.position, oldX, oldZ, 0.56,
                  { allowWoods: false, padding: 0.08 });
                slid = !!hit;
              }
              a.group.position.x = U.clamp(a.group.position.x, penMinX, penMaxX);
              a.group.position.z = U.clamp(a.group.position.z, penMinZ, penMaxZ);
              a.group.position.y = CC.heightAt(a.group.position.x, a.group.position.z);
              const actual = Math.hypot(a.group.position.x - oldX, a.group.position.z - oldZ);
              const want = actual > 0.002
                ? Math.atan2(a.group.position.x - oldX, a.group.position.z - oldZ)
                : Math.atan2(dx, dz);
              let diff = want - a.group.rotation.y;
              diff = ((diff + Math.PI) % (Math.PI * 2)) - Math.PI;
              if (diff < -Math.PI) diff += Math.PI * 2;
              a.group.rotation.y += diff * Math.min(1, dt * 3.2);
              if (slid && actual < step * 0.1) {
                a.stuck = (a.stuck || 0) + dt;
                if (a.stuck > 0.7) {
                  a.stuck = 0;
                  pickFarmAnimalTarget(a, fq);
                }
              } else {
                a.stuck = 0;
              }
              if (a.handle._stateName !== 'Walk') a.handle.setSpeed(a.speed);
            }
          } else if (a.timer <= 0 && fq) {
            pickFarmAnimalTarget(a, fq);
            a.moving = true;
            a.timer = 12 + (Details._farmAnimalRng ? Details._farmAnimalRng() : Math.random()) * 6;
          }
        }
      }
    }
    if (Details.dogParkDogs && near(0, 0, 260)) {
      for (let i = 0; i < Details.dogParkDogs.length; i++) {
        const dog = Details.dogParkDogs[i];
        dog.group.position.y = dog.baseY + Math.sin(time * 2.1 + dog.phase) * 0.045;
        if (dog.tail) dog.tail.rotation.z = Math.sin(time * 7 + dog.phase) * 0.5;
      }
    }
    if (Details.windmillBlades && near(280, 320, 220)) Details.windmillBlades.rotation.z += dt * 0.55;

    // Colored midway bulbs chase each other around the rides, day and night.
    const nearAmusement = near(340, -300, 260);
    if (nearAmusement) for (let i = 0; i < Details.rideBulbMats.length; i++) {
      const bulb = Details.rideBulbMats[i];
      const flash = Math.max(0, Math.sin(time * 5.2 + bulb.phase));
      bulb.mat.emissiveIntensity = 0.35 + night * (0.9 + flash * 2.6) + flash * 0.8;
    }
    const club = (CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.nightclub) || null;
    const nearClub = club ? near(club.x, club.z, 140) : nearAmusement;
    if (nearClub) for (let i = 0; i < Details.clubNeon.length; i++) {
      const n = Details.clubNeon[i];
      const flash = Math.sin(time * (4.5 + (i % 3) * 0.8) + n.phase) > 0.1;
      const pulse = 0.6 + 0.4 * Math.max(0, Math.sin(time * 6.0 + n.phase));
      n.mat.emissiveIntensity = flash ? (1.2 + pulse * 2.2) : 0.08;
    }
    if (Details.ferrisWheel && nearAmusement) {
      Details.ferrisWheel.group.rotation.x += dt * 0.16;
      for (let i = 0; i < Details.ferrisWheel.cabins.length; i++) {
        Details.ferrisWheel.cabins[i].rotation.x = -Details.ferrisWheel.group.rotation.x;
      }
    }
    if (Details.carousel && nearAmusement) Details.carousel.rotation.y += dt * 0.35;
    if (nearAmusement) for (let i = 0; i < Details.carouselHorses.length; i++) {
      const h = Details.carouselHorses[i];
      h.group.position.y = 3 + Math.sin(time * 3.2 + h.phase) * 0.32;
      for (let j = 0; j < h.legs.length; j++) {
        h.legs[j].rotation.x = Math.sin(time * 4.4 + h.phase + j * Math.PI * 0.5) * 0.16;
      }
    }
    if (Details.coasterCurve && nearAmusement) {
      // A rider aboard makes the train run a full lap in about eighteen seconds.
      const racing = CC.Game && CC.Game.ride && CC.Game.ride.key === 'coaster';
      Details.coasterPhase = (Details.coasterPhase + dt * (racing ? 0.055 : 0.027)) % 1;
      for (let i = 0; i < Details.coasterCars.length; i++) {
        const car = Details.coasterCars[i];
        const t = (car.userData.offset + Details.coasterPhase) % 1;
        const p = Details.coasterCurve.getPointAt(t), tan = Details.coasterCurve.getTangentAt(t);
        car.position.copy(p);
        car.rotation.y = Math.atan2(tan.x, tan.z);
        car.rotation.x = -Math.asin(U.clamp(tan.y, -1, 1)) * 0.45;
      }
    }
    if (near(-220, 260, 220)) for (let i = 0; i < Details.fishingBobbers.length; i++) {
      const bob = Details.fishingBobbers[i];
      bob.position.y = (CC.RetroWater
        ? CC.RetroWater.waterYFor(bob.position.x, bob.position.z, time, 0.04) : C.SEA_LEVEL - 1.05)
        + Math.sin(time * 2.6 + i * 1.7) * 0.08;
    }
    if (near(-382, -250, 260)) for (let i = 0; i < Details.dolphins.length; i++) {
      const d = Details.dolphins[i], u = d.userData;
      const a = time * u.speed + u.phase;
      const x = -382 + Math.cos(a) * u.rx, z = -250 + Math.sin(a) * u.rz;
      const tx = -Math.sin(a) * u.rx, tz = Math.cos(a) * u.rz;
      const wy = CC.RetroWater
        ? CC.RetroWater.waterYFor(x, z, time, -0.4 + Math.max(0, Math.sin(time * 0.8 + u.phase)) * 1.5)
        : C.SEA_LEVEL - 0.4 + Math.max(0, Math.sin(time * 0.8 + u.phase)) * 1.5;
      d.position.set(x, wy + Math.sin(time * 2.1 + u.phase) * 0.12, z);
      d.rotation.y = Math.atan2(tx, tz);
      d.rotation.z = Math.sin(time * 3 + u.phase) * 0.07;
      u.tail.rotation.y = Math.sin(time * 11 + u.phase) * 0.45;
    }
    if (near(-180, -320, 220)) for (let i = 0; i < Details.beachWavePeople.length; i++) {
      const p = Details.beachWavePeople[i];
      const wave = Math.max(0, Math.sin(time * p.speed + p.phase));
      p.armL.rotation.z = -0.15 - wave * 2.1;
      p.armR.rotation.z = 0.15 + wave * 0.4;
    }
    if (near(-180, -320, 220)) for (let i = 0; i < Details.beachBalls.length; i++) {
      const b = Details.beachBalls[i], t = time * 2.4 + b.phase;
      b.mesh.position.set(b.base.x + Math.sin(t) * 3.2,
        b.base.y + Math.abs(Math.sin(t * 1.7)) * 2.2,
        b.base.z + Math.cos(t * 0.7) * 1.1);
    }
    if (near(-320, 40, 320)) for (let i = 0; i < Details.seaLife.length; i++) {
      const c = Details.seaLife[i], u = c.userData;
      if (u.kind === 'fish') {
        const a = time * u.speed + u.phase;
        const px = u.cx + Math.cos(a) * u.rx, pz = u.cz + Math.sin(a) * u.rz;
        c.position.set(px, CC.RetroWater
          ? CC.RetroWater.waterYFor(px, pz, time, -u.depth)
          : C.SEA_LEVEL - u.depth + Math.sin(time * 2 + u.phase) * 0.22, pz);
        c.rotation.y = Math.atan2(-Math.sin(a) * u.rx, Math.cos(a) * u.rz);
        if (u.tail) u.tail.rotation.y = Math.sin(time * 12 + u.phase) * 0.5;
      } else if (u.kind === 3 && u.top) {
        u.top.rotation.x = Math.sin(time * 1.8 + u.phase) * 0.28;
      } else if (u.kind === 0 || u.kind === 1) {
        c.rotation.y = Math.sin(time * 0.9 + u.phase) * 0.5;
      }
    }
    updateEnergyGuards(dt, time);
    updatePortGuards(dt, time);
  };

  // Used by NPC traffic so red lights actually make cars stop. Only signals
  // facing the same direction as the vehicle count; previously a car on one
  // street could see the cross street's red lamp ~24 m ahead and stop forever.
  Details.signalAhead = function (x, z, fx, fz, maxAlong) {
    const limit = maxAlong == null ? 28 : maxAlong;
    let best = null, bestAlong = Infinity;
    for (let i = 0; i < Details.signals.length; i++) {
      const s = Details.signals[i];
      if (s.fx != null && s.fz != null) {
        const facing = s.fx * fx + s.fz * fz;
        if (facing < 0.55) continue;
      }
      const dx = s.x - x, dz = s.z - z;
      const along = dx * fx + dz * fz;
      if (along <= 0 || along > limit) continue;
      const lateral = Math.abs(dx * fz - dz * fx);
      if (lateral >= 9) continue;
      if (along < bestAlong) { bestAlong = along; best = s; }
    }
    return best ? { state: best.state, along: bestAlong, signal: best } : null;
  };
  Details.signalFor = function (x, z, fx, fz) {
    const hit = Details.signalAhead(x, z, fx, fz, 28);
    return hit ? hit.state : null;
  };

  // Cleanup known problematic debris/beam artifacts under bridges.
  Details.cleanupBridgeDebris = function (scene) {
    if (Details._debrisCleaned) return;
    Details._debrisCleaned = true;
    const targets = [
      { x: 103, z: 175, r: 10 },
      { x: 141, z: 177, r: 8 },
      { x: 137, z: -39, r: 14 } // reported rectangles across river at bascule span
    ];
    const wp = new THREE.Vector3();
    scene.traverse(function (obj) {
      if (!obj || !obj.isMesh || !obj.geometry) return;
      if (obj.geometry.type !== 'BoxGeometry') return;
      const p = obj.geometry.parameters || {};
      const maxDim = Math.max(p.width || 0, p.height || 0, p.depth || 0);
      if (obj.getWorldPosition) obj.getWorldPosition(wp); else wp.copy(obj.position);
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        const dx = wp.x - t.x, dz = wp.z - t.z;
        if (dx * dx + dz * dz > t.r * t.r) continue;
        // hide thin/long or low beams/debris; keep large roadway/building pieces
        const looksBeam = maxDim >= 4 && (p.height || 0) <= 2.8;
        if (looksBeam || wp.y < 6) { obj.visible = false; break; }
      }
    });
    if (CC.World && CC.World.obstacles) {
      CC.World.obstacles = CC.World.obstacles.filter(function (o) {
        for (let i = 0; i < targets.length; i++) {
          const t = targets[i];
          const dx = o.x - t.x, dz = o.z - t.z;
          if (dx * dx + dz * dz < t.r * t.r && (o.type === 'debris' || o.type === 'beam' || !o.type)) return false;
        }
        return true;
      });
    }
  };
})();
