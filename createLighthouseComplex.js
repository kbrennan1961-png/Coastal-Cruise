/* Coastal Cruise - Cape Hatteras candy-cane lighthouse complex (PSX).
 *
 * Classic script (no ES modules) so it works from file:// like the rest of
 * the project. Builds:
 *   - the 14-sided crimson/white spiral lighthouse tower at (-298, 361) with
 *     octagonal brick pedestal, apron, steps, wooden door, oil house, gallery,
 *     lantern room, rotating Fresnel lens, twin additive beam cones and a
 *     sweeping night SpotLight;
 *   - the 1.5-story white clapboard keeper's house at (-282, 345) with wrap
 *     porch, red front door, glowing windows/red shutters, chimney and picket
 *     fence;
 *   - the levelled 18 x 14 m gravel/shell parking lot at (-280, 363) with
 *     wooden wheel-stops and bollards;
 *   - the curved 6.5 m gravel access road from (-171, 327) to (-272, 363)
 *     and a small wooden junction sign.
 *
 * Integration:
 *   CC.prepareLighthouseComplex()   - called by World after terrain/roads,
 *                                     before props/details/grass (registers
 *                                     roadDef, paved rect and clear zone).
 *   CC.buildLighthouseComplex(scene) - called by World before asset vegetation
 *                                     flush; clears procedural trees/rocks in
 *                                     the 12 m corridor and builds the complex.
 *   CC.LighthouseComplex.update(delta)
 *   CC.LighthouseComplex.setNightMode(isNight)
 */
(function () {
  'use strict';

  var CC = (window.CC = window.CC || {});
  var THREE = window.THREE;
  if (!CC || !THREE) return;

  var SITE = {
    lighthouse: { x: -298, z: 361 },
    keeper: { x: -282, z: 345 },
    oilHouse: { x: -305, z: 367, yaw: Math.PI / 2 },
    parking: { x: -280, z: 363, w: 18, d: 14, x0: -289, z0: 356, x1: -271, z1: 370 },
    roadStart: { x: -171, z: 327 },
    roadEnd: { x: -272, z: 363 },
    roadWidth: 6.5,
    // Matches the existing forest-trail ribbon height offset (+0.14 m) at the
    // (-171, 327) junction so the two surfaces meet cleanly.
    roadSurfaceLift: 0.14,
    roadShoulderLift: 0.06,
    clearMargin: 12,
    fenceRect: { x0: -292.2, z0: 336.5, x1: -271.8, z1: 353.2, gateHalf: 1.4 }
  };

  // Curved access-road control points (Catmull-Rom): starts at the existing
  // forest-trail junction at (-171, 327) and sweeps around the dune ridge to
  // the east edge of the parking lot at (-272, 363).
  var ROAD_CTRL = [
    [-171, 327], [-179, 330.5], [-188, 335], [-198, 337.5], [-210, 337.5],
    [-222, 335.5], [-233, 339], [-243, 346.5], [-253, 354], [-263, 358.5],
    [-272, 363]
  ];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function prng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function getTerrainHeight(x, z) {
    // The rendered terrain mesh is authoritative for the trail surface. Using
    // meshAwareGround here could reject a steep dune sample (> 2 m from the
    // analytic height) and drop one ribbon vertex metres below its neighbours,
    // which is what opened gaps across the trail.
    if (typeof CC.meshGroundHeightAt === 'function') {
      var mg = CC.meshGroundHeightAt(x, z);
      if (mg != null && isFinite(mg)) return mg;
    }
    var analytic = CC.heightAt ? CC.heightAt(x, z) : 0;
    if (typeof CC.meshAwareGround === 'function') return CC.meshAwareGround(x, z, analytic);
    return analytic;
  }

  function catmullRomSample(ctrl, step) {
    var out = [];
    function cr(p0, p1, p2, p3, t) {
      var t2 = t * t, t3 = t2 * t;
      return 0.5 * ((2 * p1) + (-p0 + p2) * t +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
        (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
    }
    for (var i = 0; i < ctrl.length - 1; i++) {
      var p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i];
      var p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
      var segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      var steps = Math.max(2, Math.ceil(segLen / step));
      for (var k = 0; k < steps; k++) {
        var t = k / steps;
        out.push({
          x: cr(p0[0], p1[0], p2[0], p3[0], t),
          z: cr(p0[1], p1[1], p2[1], p3[1], t)
        });
      }
    }
    var last = ctrl[ctrl.length - 1];
    out.push({ x: last[0], z: last[1] });
    return out;
  }

  // Dense curve sampling (0.75 m) keeps turns smooth and avoids chord gaps.
  var ROAD_POINTS = catmullRomSample(ROAD_CTRL, 0.75);
  var ROAD_SEGS = [];
  for (var ri = 0; ri < ROAD_POINTS.length - 1; ri++) {
    ROAD_SEGS.push([
      ROAD_POINTS[ri].x, ROAD_POINTS[ri].z,
      ROAD_POINTS[ri + 1].x, ROAD_POINTS[ri + 1].z
    ]);
  }

  function rectDist(x, z, x0, z0, x1, z1) {
    var dx = x < x0 ? x0 - x : (x > x1 ? x - x1 : 0);
    var dz = z < z0 ? z0 - z : (z > z1 ? z - z1 : 0);
    return Math.hypot(dx, dz);
  }

  function pointSegDistSq(px, pz, ax, az, bx, bz) {
    var dx = bx - ax, dz = bz - az;
    var l2 = dx * dx + dz * dz || 1e-6;
    var t = ((px - ax) * dx + (pz - az) * dz) / l2;
    t = clamp(t, 0, 1);
    var qx = ax + dx * t - px, qz = az + dz * t - pz;
    return qx * qx + qz * qz;
  }

  function roadDistance(x, z) {
    var best = Infinity;
    for (var i = 0; i < ROAD_SEGS.length; i++) {
      var s = ROAD_SEGS[i];
      var d2 = pointSegDistSq(x, z, s[0], s[1], s[2], s[3]);
      if (d2 < best) best = d2;
    }
    return Math.sqrt(best);
  }

  // 12 m scenery-clearance envelope around the lighthouse compound, oil
  // house, keeper's house/yard, parking lot and the full access-road corridor.
  function isLighthouseClearZone(x, z, extra) {
    var e = extra || 0;
    var margin = SITE.clearMargin + e;
    var lx = x - SITE.lighthouse.x, lz = z - SITE.lighthouse.z;
    if (lx * lx + lz * lz <= (5.7 + margin) * (5.7 + margin)) return true;
    var ox = x - SITE.oilHouse.x, oz = z - SITE.oilHouse.z;
    if (ox * ox + oz * oz <= (2.4 + margin) * (2.4 + margin)) return true;
    if (rectDist(x, z, SITE.fenceRect.x0, SITE.fenceRect.z0,
        SITE.fenceRect.x1, SITE.fenceRect.z1) <= margin) return true;
    if (rectDist(x, z, SITE.parking.x0, SITE.parking.z0,
        SITE.parking.x1, SITE.parking.z1) <= margin) return true;
    if (roadDistance(x, z) <= SITE.roadWidth * 0.5 + margin) return true;
    return false;
  }
  CC.isLighthouseClearZone = isLighthouseClearZone;

  // Make all existing procedural tree/rock/dune/prop passes respect the zone.
  if (!CC._lighthouseBlockedWrapped) {
    CC._lighthouseBlockedWrapped = true;
    var baseSceneryBlocked = CC.isSceneryBlocked;
    CC.isSceneryBlocked = function (x, z, extent, margin) {
      if (baseSceneryBlocked && baseSceneryBlocked.apply(this, arguments)) return true;
      return isLighthouseClearZone(x, z, extent || 0);
    };
  }

  function prepareLighthouseComplex() {
    if (CC._lighthousePrepared) return;
    CC._lighthousePrepared = true;
    // The 12 m clear zone (installed above) already keeps trees, rocks,
    // dunes, grass and EnvironmentManager clutter off the future road, while
    // leaving the existing dirt trail mesh intact right up to the junction.
    if (CC.addPavedRect) {
      CC.addPavedRect(SITE.parking.x0, SITE.parking.z0, SITE.parking.x1, SITE.parking.z1);
    }
  }
  CC.prepareLighthouseComplex = prepareLighthouseComplex;

  // Registered in the build stage, after the existing trail ribbon has been
  // generated, so Details' trail-clearance skip does not cut a gap at the
  // (-171, 327) junction. Vehicles and the PSXGrass mask still see real gravel.
  function registerLighthouseRoadDef() {
    if (CC._lighthouseRoadRegistered) return;
    CC._lighthouseRoadRegistered = true;
    if (!Array.isArray(CC.roadDefs)) return;
    var roadDef = {
      name: 'Cape Hatteras Lighthouse Road',
      type: 'gravel',
      width: SITE.roadWidth,
      closed: false,
      noTraffic: true,
      noNpcCars: true,
      noParkedCars: true,
      noPolice: true,
      lighthouseAccess: true,
      points: ROAD_POINTS.map(function (p) { return [p.x, p.z]; })
    };
    var idx = -1;
    for (var i = 0; i < CC.roadDefs.length; i++) {
      if (CC.roadDefs[i] && CC.roadDefs[i].name === roadDef.name) { idx = i; break; }
    }
    if (idx >= 0) CC.roadDefs[idx] = roadDef;
    else CC.roadDefs.push(roadDef);
    if (typeof CC.buildRoadSegments === 'function') CC.buildRoadSegments();
  }

  /* ================================================================== */
  /* Procedural textures & materials                                     */
  /* ================================================================== */
  function canvasTex(w, h, draw, opts) {
    opts = opts || {};
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var g = c.getContext('2d');
    draw(g, w, h);
    var tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.wrapT = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    if (opts.repeat) tex.repeat.set(opts.repeat[0], opts.repeat[1]);
    tex.needsUpdate = true;
    return tex;
  }
  function cloneTex(tex, rx, ry) {
    var t = tex.clone();
    t.needsUpdate = true;
    t.repeat.set(rx, ry);
    return t;
  }

  function makeMaterials() {
    var M = {};

    // --- red brick texture (128 px staggered courses) ---
    var brickTex = canvasTex(128, 128, function (g, w, h) {
      var rnd = prng(90210);
      g.fillStyle = '#5f5146'; g.fillRect(0, 0, w, h);
      var cols = 8, rows = 16, bw = w / cols, bh = h / rows;
      for (var row = 0; row < rows; row++) {
        var off = (row % 2) ? bw * 0.5 : 0;
        for (var x = -bw; x < w + bw; x += bw) {
          var v = rnd();
          var r = 138 + Math.floor(v * 48);
          var gg = 55 + Math.floor(v * 28);
          var b = 42 + Math.floor(v * 24);
          g.fillStyle = 'rgb(' + r + ',' + gg + ',' + b + ')';
          g.fillRect(x + off + 1, row * bh + 1, bw - 2, bh - 2);
          g.fillStyle = 'rgba(255,214,178,0.12)';
          g.fillRect(x + off + 1, row * bh + 1, bw - 2, 1);
          g.fillStyle = 'rgba(42,28,20,0.16)';
          g.fillRect(x + off + 1, row * bh + bh - 3, bw - 2, 2);
        }
      }
      for (var i = 0; i < 170; i++) {
        g.fillStyle = rnd() < 0.5 ? 'rgba(50,36,28,0.16)' : 'rgba(222,188,156,0.12)';
        g.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 1 + Math.floor(rnd() * 2), 1);
      }
      for (var s = 0; s < 7; s++) {
        var sx = Math.floor(rnd() * w);
        g.fillStyle = 'rgba(54,42,32,0.16)';
        g.fillRect(sx, 0, 1 + Math.floor(rnd() * 2), h);
      }
    });
    M.pedestalBrick = new THREE.MeshLambertMaterial({ color: 0xffffff, map: cloneTex(brickTex, 10, 4), flatShading: true });
    M.oilBrick = new THREE.MeshLambertMaterial({ color: 0xffffff, map: cloneTex(brickTex, 2, 2), flatShading: true });
    M.houseBrick = new THREE.MeshLambertMaterial({ color: 0xffffff, map: cloneTex(brickTex, 6, 1.4), flatShading: true });
    M.chimneyBrick = new THREE.MeshLambertMaterial({ color: 0xffffff, map: cloneTex(brickTex, 1, 2), flatShading: true });

    // --- weathered concrete / stone ---
    var concreteTex = canvasTex(128, 128, function (g, w, h) {
      var rnd = prng(3117);
      g.fillStyle = '#98978f'; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 900; i++) {
        var v = 118 + Math.floor(rnd() * 58);
        g.fillStyle = 'rgba(' + v + ',' + (v - 1) + ',' + (v - 6) + ',0.34)';
        g.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), rnd() < 0.25 ? 2 : 1, 1);
      }
      for (var k = 0; k < 12; k++) {
        var x = rnd() * w, y = rnd() * h, r = 3 + rnd() * 10;
        g.fillStyle = rnd() < 0.5 ? 'rgba(70,68,62,0.12)' : 'rgba(196,194,184,0.12)';
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
      g.strokeStyle = 'rgba(58,58,54,0.34)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(12, 0); g.lineTo(46, 52); g.lineTo(36, 94); g.lineTo(60, 128); g.stroke();
      g.beginPath(); g.moveTo(96, 14); g.lineTo(78, 54); g.lineTo(104, 88); g.stroke();
    });
    M.apronConcrete = new THREE.MeshLambertMaterial({ color: 0xffffff, map: cloneTex(concreteTex, 3, 2), flatShading: true });
    M.padConcrete = new THREE.MeshLambertMaterial({ color: 0xffffff, map: cloneTex(concreteTex, 2, 2), flatShading: true });

    var stoneTex = canvasTex(128, 128, function (g, w, h) {
      var rnd = prng(7741);
      g.fillStyle = '#63645f'; g.fillRect(0, 0, w, h);
      var bh = 32;
      for (var row = 0; row < 4; row++) {
        var off = (row % 2) ? 24 : 0;
        for (var x = -48; x < w + 48; x += 48) {
          var v = rnd();
          var c = 146 + Math.floor(v * 40);
          g.fillStyle = 'rgb(' + c + ',' + (c + 2) + ',' + (c - 2) + ')';
          g.fillRect(x + off + 1, row * bh + 1, 46, bh - 2);
          g.fillStyle = 'rgba(255,255,250,0.14)';
          g.fillRect(x + off + 1, row * bh + 1, 46, 2);
          g.fillStyle = 'rgba(38,38,36,0.2)';
          g.fillRect(x + off + 1, row * bh + bh - 4, 46, 3);
        }
      }
      for (var i = 0; i < 300; i++) {
        var vv = 70 + Math.floor(rnd() * 120);
        g.fillStyle = 'rgba(' + vv + ',' + vv + ',' + (vv - 4) + ',0.22)';
        g.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 1, 1);
      }
    });
    M.stone = new THREE.MeshLambertMaterial({ color: 0xffffff, map: cloneTex(stoneTex, 2, 1), flatShading: true });
    M.stoneTrim = new THREE.MeshLambertMaterial({ color: 0xd9d6cb, map: cloneTex(stoneTex, 1.5, 1), flatShading: true });

    // --- white clapboard ---
    var clapTex = canvasTex(128, 128, function (g, w, h) {
      var rnd = prng(1239);
      g.fillStyle = '#efede3'; g.fillRect(0, 0, w, h);
      for (var y = 0; y < h; y += 16) {
        g.fillStyle = 'rgba(42,48,50,0.34)'; g.fillRect(0, y + 14, w, 2);
        g.fillStyle = 'rgba(255,255,252,0.5)'; g.fillRect(0, y, w, 1);
        for (var i = 0; i < 5; i++) {
          g.fillStyle = 'rgba(110,110,102,0.14)';
          g.fillRect(Math.floor(rnd() * w), y + 3 + Math.floor(rnd() * 9), 3 + Math.floor(rnd() * 12), 1);
        }
      }
      for (var k = 0; k < 10; k++) {
        g.fillStyle = 'rgba(112,116,112,0.11)';
        g.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 1, 5 + Math.floor(rnd() * 16));
      }
    });
    M.clapboard = new THREE.MeshLambertMaterial({ color: 0xffffff, map: cloneTex(clapTex, 3, 2), flatShading: true });
    M.clapboardGable = new THREE.MeshLambertMaterial({ color: 0xffffff, map: cloneTex(clapTex, 1, 1), flatShading: true, side: THREE.DoubleSide });
    M.whiteTrim = new THREE.MeshLambertMaterial({ color: 0xf1eee3, flatShading: true });
    var paintWoodTex = canvasTex(128, 128, function (g, w, h) {
      var rnd = prng(8152);
      g.fillStyle = '#e4e0d4'; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 300; i++) {
        g.fillStyle = 'rgba(150,145,132,0.14)';
        g.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 2 + Math.floor(rnd() * 8), 1);
      }
      for (var y = 0; y < h; y += 24) {
        g.fillStyle = 'rgba(80,80,74,0.18)'; g.fillRect(0, y, w, 1);
      }
    });
    M.paintWood = new THREE.MeshLambertMaterial({ color: 0xffffff, map: paintWoodTex, flatShading: true });

    // --- dark weathered wood / planks ---
    var woodTex = canvasTex(128, 128, function (g, w, h) {
      var rnd = prng(4451);
      g.fillStyle = '#6a4d32'; g.fillRect(0, 0, w, h);
      for (var x = 0; x < w; x += 16) {
        var v = 88 + Math.floor(rnd() * 38);
        g.fillStyle = 'rgb(' + v + ',' + Math.floor(v * 0.7) + ',' + Math.floor(v * 0.45) + ')';
        g.fillRect(x + 1, 0, 14, h);
        g.fillStyle = 'rgba(36,24,14,0.45)';
        g.fillRect(x, 0, 2, h);
        g.fillStyle = 'rgba(238,206,158,0.16)';
        g.fillRect(x + 2, 0, 1, h);
        for (var i = 0; i < 14; i++) {
          g.fillStyle = 'rgba(45,30,18,0.22)';
          g.fillRect(x + 3 + Math.floor(rnd() * 10), Math.floor(rnd() * h), 1, 4 + Math.floor(rnd() * 16));
        }
      }
    });
    M.wood = new THREE.MeshLambertMaterial({ color: 0xffffff, map: woodTex, flatShading: true });
    M.woodDark = new THREE.MeshLambertMaterial({ color: 0x8a7a68, map: cloneTex(woodTex, 1, 1), flatShading: true });
    M.wheelStop = new THREE.MeshLambertMaterial({ color: 0xb9aa95, map: woodTex, flatShading: true });
    M.bollard = new THREE.MeshLambertMaterial({ color: 0xa89e90, map: woodTex, flatShading: true });

    // --- roof shingles ---
    var shingleTex = canvasTex(128, 128, function (g, w, h) {
      var rnd = prng(6112);
      g.fillStyle = '#484843'; g.fillRect(0, 0, w, h);
      for (var row = 0; row < 8; row++) {
        var y = row * 16, off = (row % 2) ? 12 : 0;
        for (var x = -24; x < w + 24; x += 24) {
          var v = rnd();
          var c = 82 + Math.floor(v * 48);
          g.fillStyle = 'rgb(' + c + ',' + (c - 3) + ',' + (c - 7) + ')';
          g.fillRect(x + off + 1, y + 1, 22, 13);
          g.fillStyle = 'rgba(220,220,210,0.12)';
          g.fillRect(x + off + 1, y + 1, 22, 1);
          g.fillStyle = 'rgba(18,18,16,0.42)';
          g.fillRect(x + off, y + 14, 24, 2);
        }
      }
    });
    M.shingle = new THREE.MeshLambertMaterial({ color: 0xb8b4ab, map: cloneTex(shingleTex, 4, 2), flatShading: true });
    M.shinglePorch = new THREE.MeshLambertMaterial({ color: 0xa5a29b, map: cloneTex(shingleTex, 3, 2), flatShading: true });
    M.redRoof = new THREE.MeshLambertMaterial({ color: 0xb32a2d, map: cloneTex(shingleTex, 3, 1.5), flatShading: true });

    // --- crushed-shell / gravel texture (same palette as world gravel roads) ---
    var gravelTex = canvasTex(128, 128, function (g, w, h) {
      var rnd = prng(8842);
      g.fillStyle = '#a89a7f'; g.fillRect(0, 0, w, h);
      for (var b = 0; b < 60; b++) {
        var bx = rnd() * w, by = rnd() * h, br = 4 + rnd() * 13;
        g.fillStyle = rnd() < 0.5 ? 'rgba(112,102,84,0.16)' : 'rgba(212,202,178,0.14)';
        g.beginPath(); g.ellipse(bx, by, br, br * 0.6, rnd() * 3, 0, Math.PI * 2); g.fill();
      }
      for (var i = 0; i < 1900; i++) {
        var v = 116 + Math.floor(rnd() * 108);
        var warm = Math.floor(rnd() * 26);
        g.fillStyle = 'rgba(' + Math.min(255, v + warm) + ',' + Math.min(255, v + Math.floor(warm * 0.7)) + ',' + Math.max(0, v - 14) + ',0.55)';
        var sz = rnd() < 0.2 ? 2 : 1;
        g.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), sz, sz);
      }
      // pale crushed shells & darker pebbles
      for (var k = 0; k < 90; k++) {
        var sx = Math.floor(rnd() * w), sy = Math.floor(rnd() * h);
        if (rnd() < 0.58) {
          g.fillStyle = rnd() < 0.5 ? 'rgba(238,232,214,0.85)' : 'rgba(228,220,198,0.75)';
          g.fillRect(sx, sy, 2 + Math.floor(rnd() * 2), 1 + Math.floor(rnd() * 2));
        } else {
          g.fillStyle = 'rgba(62,55,45,0.55)';
          g.fillRect(sx, sy, 1 + Math.floor(rnd() * 3), 1 + Math.floor(rnd() * 2));
        }
      }
    });
    M.gravelLot = new THREE.MeshLambertMaterial({ color: 0xffffff, map: cloneTex(gravelTex, 1, 1), flatShading: true });
    M.gravelRoad = new THREE.MeshLambertMaterial({
      color: 0xffffff, map: cloneTex(gravelTex, 1, 1), vertexColors: true,
      flatShading: false, side: THREE.DoubleSide
    });
    M.gravelRoad.polygonOffset = true;
    M.gravelRoad.polygonOffsetFactor = -2;
    M.gravelRoad.polygonOffsetUnits = -2;
    M.gravelShoulder = new THREE.MeshLambertMaterial({
      color: 0xcdc0a7, map: cloneTex(gravelTex, 1, 1),
      flatShading: false, side: THREE.DoubleSide
    });
    M.gravelShoulder.polygonOffset = true;
    M.gravelShoulder.polygonOffsetFactor = -1;
    M.gravelShoulder.polygonOffsetUnits = -1;

    // --- painted white picket / railing ---
    M.picket = new THREE.MeshLambertMaterial({ color: 0xf0ede2, map: paintWoodTex, flatShading: true });

    // --- dark wrought iron ---
    M.iron = new THREE.MeshLambertMaterial({ color: 0x181b1e, flatShading: true });
    M.ironSoft = new THREE.MeshLambertMaterial({ color: 0x262b2d, flatShading: true });
    M.brass = new THREE.MeshLambertMaterial({ color: 0x9d7a35, flatShading: true });
    M.terracotta = new THREE.MeshLambertMaterial({ color: 0x9c5a3c, flatShading: true });

    // --- red door & red shutters ---
    if (CC.PSXBuildings && CC.PSXBuildings.doorMaterial) {
      M.redDoor = CC.PSXBuildings.doorMaterial(0xb12728);
    } else {
      M.redDoor = new THREE.MeshLambertMaterial({ color: 0xa92426, flatShading: true });
    }
    if (CC.PSXBuildings && CC.PSXBuildings.shutterMaterial) {
      M.redShutter = CC.PSXBuildings.shutterMaterial(0xa62a2b);
    } else {
      M.redShutter = new THREE.MeshLambertMaterial({ color: 0xa62a2b, flatShading: true, side: THREE.DoubleSide });
    }
    M.doorWood = new THREE.MeshLambertMaterial({ color: 0x8e6c4e, map: woodTex, flatShading: true });

    // --- glowing house windows (day glass map + warm emissive panes) ---
    var winDayTex = canvasTex(64, 64, function (g, w, h) {
      g.fillStyle = '#1d262a'; g.fillRect(0, 0, w, h);
      var gr = g.createLinearGradient(4, 4, w - 4, h - 4);
      gr.addColorStop(0, '#7897a3'); gr.addColorStop(0.45, '#3f5d68'); gr.addColorStop(1, '#243a42');
      g.fillStyle = gr; g.fillRect(4, 4, w - 8, h - 8);
      g.fillStyle = 'rgba(230,244,244,0.18)';
      g.beginPath(); g.moveTo(10, 4); g.lineTo(28, 4); g.lineTo(8, 38); g.lineTo(4, 38); g.closePath(); g.fill();
      g.fillStyle = '#e9e6d8';
      g.fillRect(w / 2 - 2, 4, 4, h - 8);
      g.fillRect(4, h / 2 - 2, w - 8, 4);
      g.strokeStyle = '#efede2'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
      g.fillStyle = 'rgba(20,26,28,0.35)'; g.fillRect(0, h - 5, w, 5);
    }, { clamp: true });
    var winLitTex = canvasTex(64, 64, function (g, w, h) {
      g.fillStyle = '#000000'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffcf7a'; g.fillRect(6, 6, 24, 52); g.fillRect(34, 6, 24, 52);
      g.fillStyle = '#ffb65b'; g.fillRect(6, 36, 24, 10); g.fillRect(40, 42, 18, 8);
      g.fillStyle = 'rgba(255,238,190,0.65)'; g.fillRect(10, 10, 8, 22); g.fillRect(36, 12, 7, 18);
      g.fillStyle = '#000000';
      g.fillRect(w / 2 - 2, 4, 4, h - 8); g.fillRect(4, h / 2 - 2, w - 8, 4);
      g.fillRect(0, 0, w, 5); g.fillRect(0, h - 5, w, 5); g.fillRect(0, 0, 5, h); g.fillRect(w - 5, 0, 5, h);
    }, { clamp: true });
    M.window = new THREE.MeshLambertMaterial({
      map: winDayTex, emissive: 0xffffff, emissiveMap: winLitTex, emissiveIntensity: 0.18, flatShading: true
    });
    M.porchBulb = new THREE.MeshBasicMaterial({ color: 0x6b583a });

    // --- lighthouse lantern glass / Fresnel lens / beams ---
    M.lanternGlass = new THREE.MeshLambertMaterial({
      color: 0x88b9c5, emissive: 0xffd98b, emissiveIntensity: 0.08,
      transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide, flatShading: true
    });
    M.lens = new THREE.MeshLambertMaterial({
      color: 0xfff1bd, emissive: 0xffc866, emissiveIntensity: 0.22,
      transparent: true, opacity: 0.86, flatShading: true, side: THREE.DoubleSide
    });
    M.lampCore = new THREE.MeshBasicMaterial({ color: 0xffe3a0 });
    M.beam = new THREE.MeshBasicMaterial({
      color: 0xfff1c0, transparent: true, opacity: 0.04,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      fog: false, toneMapped: false
    });
    M.lighthouseSlit = new THREE.MeshLambertMaterial({ color: 0x16232b, emissive: 0x24353a, emissiveIntensity: 0.15, flatShading: true });

    // --- candy-cane spiral shaft texture ---
    var spiralTex = canvasTex(256, 512, function (g, w, h) {
      var img = g.createImageData(w, h);
      var d = img.data;
      var TAU = Math.PI * 2;
      for (var y = 0; y < h; y++) {
        var v = y / h;
        for (var x = 0; x < w; x++) {
          var u = x / w;
          var phase = (u * 6 + v * 1) % 1;
          if (phase < 0) phase += 1;
          var isRed = phase < 0.5;
          var low = Math.sin((u * 6 + v * 2) * TAU) * 0.5 +
            Math.sin((u * 15 - v * 4) * TAU) * 0.25 +
            Math.sin((u * 3 + v * 9) * TAU) * 0.25;
          var grain = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453);
          grain = grain - Math.floor(grain) - 0.5;
          var shade = low * 8 + grain * 14;
          var r, gg, b;
          if (isRed) {
            r = 178 + shade; gg = 30 + shade * 0.35; b = 38 + shade * 0.3;
          } else {
            r = 238 + shade; gg = 232 + shade; b = 216 + shade * 0.9;
          }
          var salt = Math.max(0, Math.sin((u * 4 + v * 1.5) * TAU)) * 0.07;
          var grime = Math.max(0, Math.sin((u * 3 - v * 2) * TAU + 1.2)) * 0.06;
          r = clamp(r + 255 * salt - 70 * grime, 0, 255);
          gg = clamp(gg + 245 * salt - 58 * grime, 0, 255);
          b = clamp(b + 235 * salt - 50 * grime, 0, 255);
          var p = (y * w + x) * 4;
          d[p] = r; d[p + 1] = gg; d[p + 2] = b; d[p + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
      var rnd = prng(55021);
      for (var i = 0; i < 34; i++) {
        var sx = Math.floor(rnd() * w), sw = 1 + Math.floor(rnd() * 3);
        var sy = Math.floor(rnd() * h), sh = 18 + Math.floor(rnd() * 150);
        g.fillStyle = rnd() < 0.58 ? 'rgba(90,84,74,0.20)' : 'rgba(250,246,234,0.14)';
        g.fillRect(sx, sy, sw, sh);
        if (sy + sh > h) g.fillRect(sx, sy - h, sw, sh);
      }
      for (var j = 0; j < 240; j++) {
        g.fillStyle = rnd() < 0.55 ? 'rgba(244,240,226,0.28)' : 'rgba(74,68,60,0.22)';
        g.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 1 + Math.floor(rnd() * 3), 1 + Math.floor(rnd() * 2));
      }
    }, { repeat: [1, 3] });
    M.towerShaft = new THREE.MeshLambertMaterial({ color: 0xffffff, map: spiralTex, flatShading: true });

    return { M: M, textures: { brickTex: brickTex, spiralTex: spiralTex } };
  }

  /* ================================================================== */
  /* Geometry helpers                                                    */
  /* ================================================================== */
  function addBox(parent, w, h, d, material, x, y, z, opts) {
    opts = opts || {};
    var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x || 0, y || 0, z || 0);
    if (opts.rx) mesh.rotation.x = opts.rx;
    if (opts.ry) mesh.rotation.y = opts.ry;
    if (opts.rz) mesh.rotation.z = opts.rz;
    mesh.castShadow = opts.castShadow !== false;
    mesh.receiveShadow = opts.receiveShadow !== false;
    parent.add(mesh);
    return mesh;
  }
  function addCyl(parent, rTop, rBot, h, seg, material, x, y, z, opts) {
    opts = opts || {};
    var mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, !!opts.open), material);
    mesh.position.set(x || 0, y || 0, z || 0);
    if (opts.rx) mesh.rotation.x = opts.rx;
    if (opts.ry) mesh.rotation.y = opts.ry;
    if (opts.rz) mesh.rotation.z = opts.rz;
    mesh.castShadow = opts.castShadow !== false;
    mesh.receiveShadow = opts.receiveShadow !== false;
    parent.add(mesh);
    return mesh;
  }
  function addPlane(parent, w, h, material, x, y, z, ry, rx) {
    var mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.position.set(x || 0, y || 0, z || 0);
    mesh.rotation.set(rx || 0, ry || 0, 0);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function addTorus(parent, radius, tube, material, y, x, z) {
    var geo = new THREE.TorusGeometry(radius, tube, 4, 20);
    var mesh = new THREE.Mesh(geo, material);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(x || 0, y, z || 0);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    parent.add(mesh);
    return mesh;
  }

  /* ================================================================== */
  /* Lighthouse tower                                                    */
  /* ================================================================== */
  function buildLighthouse(root, mats, colliders, obstacles) {
    var M = mats.M;
    var lx = SITE.lighthouse.x, lz = SITE.lighthouse.z;
    var groundY = getTerrainHeight(lx, lz);
    var group = new THREE.Group();
    group.name = 'CapeHatterasLighthouse';
    group.position.set(lx, groundY, lz);
    // Local +Z faces world +X (east) toward the parking lot / entrance.
    group.rotation.y = Math.PI / 2;
    root.add(group);

    // --- concrete apron with octagonal stone curb ---
    var apron = addCyl(group, 5.5, 5.75, 1.45, 8, M.apronConcrete, 0, -0.375, 0, { ry: Math.PI / 8 });
    apron.name = 'LighthouseApron';
    addCyl(group, 5.7, 5.82, 0.24, 8, M.stoneTrim, 0, 0.24, 0, { ry: Math.PI / 8 });
    addCyl(group, 4.2, 4.2, 0.05, 8, M.padConcrete, 0, 0.35, 0, { ry: Math.PI / 8, castShadow: false });

    // --- stone steps at the front (+Z local = east toward parking) ---
    addBox(group, 3.2, 0.18, 0.95, M.stone, 0, 0.25, 5.45);
    addBox(group, 3.45, 0.17, 0.95, M.stone, 0, 0.09, 6.25);
    addBox(group, 3.7, 0.12, 0.85, M.stoneTrim, 0, -0.015, 6.95);
    addBox(group, 0.34, 0.48, 1.75, M.stoneTrim, -1.82, 0.24, 5.9);
    addBox(group, 0.34, 0.48, 1.75, M.stoneTrim, 1.82, 0.24, 5.9);

    // --- octagonal red-brick pedestal (5.2 m) ---
    addCyl(group, 3.02, 3.45, 5.2, 8, M.pedestalBrick, 0, 2.95, 0, { ry: Math.PI / 8 });
    addCyl(group, 3.39, 3.48, 0.30, 8, M.stoneTrim, 0, 0.50, 0, { ry: Math.PI / 8 });
    addCyl(group, 3.02, 3.2, 0.28, 8, M.stoneTrim, 0, 5.62, 0, { ry: Math.PI / 8 });

    // --- wooden door & stone surround ---
    addBox(group, 0.28, 2.65, 0.45, M.stoneTrim, -0.76, 1.75, 3.03);
    addBox(group, 0.28, 2.65, 0.45, M.stoneTrim, 0.76, 1.75, 3.03);
    addBox(group, 1.98, 0.32, 0.52, M.stoneTrim, 0, 3.08, 3.03);
    addBox(group, 0.42, 0.26, 0.58, M.stone, 0, 3.34, 3.04);
    var door = addBox(group, 1.16, 2.48, 0.12, M.doorWood, 0, 1.62, 3.21);
    door.name = 'LighthouseDoor';
    for (var gx = -0.42; gx <= 0.43; gx += 0.28) {
      addBox(group, 0.045, 2.42, 0.035, M.iron, gx, 1.62, 3.275, { castShadow: false });
    }
    addBox(group, 1.08, 0.11, 0.05, M.iron, 0, 0.86, 3.285, { castShadow: false });
    addBox(group, 1.08, 0.11, 0.05, M.iron, 0, 2.38, 3.285, { castShadow: false });
    var knob = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), M.brass);
    knob.position.set(0.42, 1.58, 3.31);
    group.add(knob);
    addBox(group, 0.82, 0.42, 0.08, M.lighthouseSlit, 0, 3.55, 2.92, { castShadow: false });
    addBox(group, 0.06, 0.4, 0.04, M.ironSoft, 0, 3.55, 2.98, { castShadow: false });
    addBox(group, 0.8, 0.06, 0.04, M.ironSoft, 0, 3.55, 2.98, { castShadow: false });
    addBox(group, 1.55, 0.16, 0.7, M.stoneTrim, 0, 0.39, 3.25);

    // --- tapering 14-sided candy-cane shaft (26 m) ---
    var shaftBottom = 5.76, shaftH = 26, shaftTop = shaftBottom + shaftH;
    var shaft = addCyl(group, 1.62, 2.42, shaftH, 14, M.towerShaft, 0, shaftBottom + shaftH / 2, 0);
    shaft.name = 'LighthouseShaft';
    addCyl(group, 2.44, 2.5, 0.32, 14, M.stoneTrim, 0, shaftBottom + 0.13, 0);
    addCyl(group, 1.66, 1.76, 0.32, 14, M.stoneTrim, 0, shaftTop - 0.08, 0);

    // alternating vertical slit windows
    var slitLevels = [
      { h: 4.7, a: 0 },
      { h: 8.8, a: Math.PI },
      { h: 12.9, a: Math.PI / 2 },
      { h: 17.0, a: -Math.PI / 2 },
      { h: 20.6, a: 0 },
      { h: 23.8, a: Math.PI }
    ];
    slitLevels.forEach(function (w) {
      var t = w.h / shaftH;
      var rad = 2.42 + (1.62 - 2.42) * t;
      var wx = Math.sin(w.a) * (rad + 0.02), wz = Math.cos(w.a) * (rad + 0.02);
      var wy = shaftBottom + w.h;
      var slit = addBox(group, 0.34, 1.72, 0.08, M.lighthouseSlit, wx, wy, wz, { ry: w.a, castShadow: false });
      slit.name = 'LighthouseSlitWindow';
      addBox(group, 0.52, 0.12, 0.18, M.stoneTrim, Math.sin(w.a) * (rad + 0.06),
        wy - 0.93, Math.cos(w.a) * (rad + 0.06), { ry: w.a });
      addBox(group, 0.52, 0.12, 0.18, M.stoneTrim, Math.sin(w.a) * (rad + 0.06),
        wy + 0.93, Math.cos(w.a) * (rad + 0.06), { ry: w.a });
    });

    // --- corbelled stone cornice ---
    addCyl(group, 1.98, 1.68, 0.38, 14, M.stone, 0, 32.25, 0);
    addCyl(group, 2.36, 1.98, 0.36, 14, M.stone, 0, 32.62, 0);
    addCyl(group, 2.74, 2.36, 0.32, 14, M.stoneTrim, 0, 32.96, 0);

    // --- gallery deck, corbels and wrought-iron railing ---
    var deckY = 33.21;
    addCyl(group, 2.95, 2.95, 0.18, 16, M.ironSoft, 0, deckY, 0);
    for (var k = 0; k < 12; k++) {
      var ca = (k / 12) * Math.PI * 2;
      addBox(group, 0.24, 0.32, 0.55, M.iron, Math.sin(ca) * 2.52, 33.0, Math.cos(ca) * 2.52, { ry: ca });
    }
    var deckTop = deckY + 0.09; // 33.30
    var railR = 2.78, railH = 1.0;
    for (var p = 0; p < 16; p++) {
      var pa = (p / 16) * Math.PI * 2;
      var post = addBox(group, 0.07, railH, 0.07, M.iron, Math.sin(pa) * railR, deckTop + railH / 2, Math.cos(pa) * railR, { castShadow: false });
      post.name = 'GalleryRailPost';
      if (p % 4 === 0) {
        var finial = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 4), M.iron);
        finial.position.set(Math.sin(pa) * railR, deckTop + railH + 0.07, Math.cos(pa) * railR);
        group.add(finial);
      }
    }
    addTorus(group, railR, 0.05, M.iron, deckTop + railH);
    addTorus(group, railR, 0.038, M.iron, deckTop + railH * 0.52);
    addTorus(group, railR, 0.045, M.iron, deckTop + 0.08);

    // --- lantern room base / octagonal glass-and-iron lantern ---
    addCyl(group, 1.52, 1.64, 0.75, 8, M.ironSoft, 0, deckTop + 0.375, 0);
    addBox(group, 0.56, 0.62, 0.08, M.iron, 0, deckTop + 0.36, 1.56, { castShadow: false });
    var lanternBottom = deckTop + 0.75; // 34.05
    var lanternH = 2.55;
    var lanternGlass = addCyl(group, 1.34, 1.44, lanternH, 8, M.lanternGlass, 0, lanternBottom + lanternH / 2, 0, { open: true, castShadow: false, receiveShadow: false });
    lanternGlass.name = 'LanternGlass';
    lanternGlass.renderOrder = 3;
    for (var m = 0; m < 8; m++) {
      var ma = (m / 8) * Math.PI * 2;
      addBox(group, 0.11, lanternH + 0.1, 0.11, M.iron, Math.sin(ma) * 1.43,
        lanternBottom + lanternH / 2, Math.cos(ma) * 1.43, { ry: ma, castShadow: false });
    }
    addTorus(group, 1.43, 0.055, M.iron, lanternBottom + 0.02);
    addTorus(group, 1.43, 0.055, M.iron, lanternBottom + lanternH - 0.02);
    addTorus(group, 1.43, 0.035, M.iron, lanternBottom + lanternH * 0.5);
    var eaveY = lanternBottom + lanternH + 0.02; // 36.62
    addCyl(group, 1.78, 1.92, 0.28, 8, M.stoneTrim, 0, eaveY + 0.14, 0);
    var roof = new THREE.Mesh(new THREE.ConeGeometry(1.9, 2.5, 8), M.redRoof);
    roof.position.y = eaveY + 0.28 + 1.25;
    roof.castShadow = true; roof.receiveShadow = true;
    group.add(roof);
    addCyl(group, 0.13, 0.2, 0.26, 8, M.ironSoft, 0, eaveY + 0.28 + 2.5 + 0.06, 0);
    var ventBall = new THREE.Mesh(new THREE.SphereGeometry(0.27, 8, 6), M.ironSoft);
    ventBall.position.y = eaveY + 0.28 + 2.5 + 0.44;
    group.add(ventBall);
    addCyl(group, 0.035, 0.06, 2.6, 6, M.iron, 0, eaveY + 0.28 + 2.5 + 0.8 + 1.3, 0, { castShadow: false });
    var rodBall = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 4), M.brass);
    rodBall.position.y = eaveY + 0.28 + 2.5 + 1.25;
    group.add(rodBall);

    // --- rotating Fresnel lens, twin beam cones & sweeping SpotLight ---
    var lensGroup = new THREE.Group();
    lensGroup.name = 'LighthouseLens';
    lensGroup.position.set(0, lanternBottom + lanternH * 0.5, 0);
    group.add(lensGroup);

    var profile = [
      [0.30, -1.12], [0.58, -1.12], [0.78, -0.94], [0.54, -0.86],
      [0.82, -0.64], [0.54, -0.56], [0.85, -0.30], [0.54, -0.22],
      [0.86, 0.05], [0.54, 0.13], [0.82, 0.40], [0.54, 0.48],
      [0.75, 0.76], [0.52, 0.84], [0.58, 1.06], [0.30, 1.14]
    ];
    var lathePts = profile.map(function (p) { return new THREE.Vector2(p[0], p[1]); });
    var lensGeo = new THREE.LatheGeometry(lathePts, 12);
    var lensMesh = new THREE.Mesh(lensGeo, M.lens);
    lensMesh.castShadow = false; lensMesh.receiveShadow = false;
    lensMesh.userData.dynamic = true;
    lensGroup.add(lensMesh);

    var lensBase = addCyl(lensGroup, 0.46, 0.52, 0.16, 10, M.brass, 0, -1.2, 0, { castShadow: false });
    lensBase.userData.dynamic = true;
    var lensCap = addCyl(lensGroup, 0.34, 0.44, 0.15, 10, M.brass, 0, 1.2, 0, { castShadow: false });
    lensCap.userData.dynamic = true;
    var lampCore = new THREE.Mesh(new THREE.SphereGeometry(0.30, 10, 8), M.lampCore);
    lampCore.position.y = 0.05;
    lampCore.userData.dynamic = true;
    lensGroup.add(lampCore);
    var ribR = [0.72, 0.80, 0.84, 0.78, 0.66];
    var ribY = [-0.78, -0.40, 0.02, 0.44, 0.84];
    for (var rb = 0; rb < ribY.length; rb++) {
      var rib = addTorus(lensGroup, ribR[rb], 0.03, M.brass, ribY[rb]);
      rib.userData.dynamic = true;
    }

    // Long lighthouse beams sweeping across the bay and shoreline. The cone
    // was extended from 62 m to 320 m with a proportionally wider mouth so the
    // light reads clearly from across the map.
    var beamLen = 320;
    var beamRadius = 26;
    var beamGeo = new THREE.ConeGeometry(beamRadius, beamLen, 16, 1, true);
    beamGeo.rotateZ(Math.PI / 2);
    beamGeo.translate(beamLen / 2, 0, 0);
    var beamA = new THREE.Mesh(beamGeo, M.beam);
    beamA.userData.dynamic = true;
    beamA.renderOrder = 6;
    beamA.frustumCulled = false;
    lensGroup.add(beamA);
    var beamB = new THREE.Mesh(beamGeo, M.beam);
    beamB.rotation.y = Math.PI;
    beamB.userData.dynamic = true;
    beamB.renderOrder = 6;
    beamB.frustumCulled = false;
    lensGroup.add(beamB);

    var spot = new THREE.SpotLight(0xfff0be, 0, 420, 0.24, 0.72, 1.0);
    spot.position.set(0, 0.05, 0);
    spot.target.position.set(320, -45, 0);
    spot.castShadow = false;
    lensGroup.add(spot);
    lensGroup.add(spot.target);

    // --- lighthouse base Box3 collider + game circle obstacle ---
    var b = new THREE.Box3(
      new THREE.Vector3(lx - 5.8, groundY - 0.4, lz - 5.8),
      new THREE.Vector3(lx + 5.8, groundY + 6.0, lz + 5.8)
    );
    b.userData = { type: 'lighthouse_base' };
    colliders.push(b);
    obstacles.push({ x: lx, z: lz, r: 5.82, type: 'lighthouse' });

    return {
      group: group,
      lensGroup: lensGroup,
      beamMeshes: [beamA, beamB],
      beamLength: beamLen,
      beamRadius: beamRadius,
      spotLight: spot,
      lensMat: M.lens,
      lampMat: M.lampCore,
      beamMat: M.beam,
      glassMat: M.lanternGlass
    };
  }

  /* ================================================================== */
  /* Brick oil house                                                     */
  /* ================================================================== */
  function buildOilHouse(root, mats, colliders, obstacles) {
    var M = mats.M;
    var ox = SITE.oilHouse.x, oz = SITE.oilHouse.z;
    var gy = getTerrainHeight(ox, oz);
    var g = new THREE.Group();
    g.name = 'LighthouseOilHouse';
    g.position.set(ox, gy, oz);
    g.rotation.y = SITE.oilHouse.yaw;
    root.add(g);

    addBox(g, 4.0, 0.9, 3.4, M.padConcrete, 0, -0.22, 0);
    addBox(g, 3.9, 0.22, 3.3, M.stoneTrim, 0, 0.23, 0);
    addBox(g, 2.8, 2.55, 2.2, M.oilBrick, 0, 1.62, 0);
    addBox(g, 3.0, 0.18, 2.4, M.stoneTrim, 0, 2.94, 0);
    var roof = new THREE.Mesh(new THREE.ConeGeometry(2.02, 1.15, 4), M.shingle);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 3.58;
    roof.castShadow = true; roof.receiveShadow = true;
    g.add(roof);
    addBox(g, 0.45, 0.7, 0.45, M.chimneyBrick, 0.35, 3.55, -0.25);
    addBox(g, 0.58, 0.12, 0.58, M.stoneTrim, 0.35, 3.94, -0.25);
    // iron door & vent on local +Z (east toward the road)
    addBox(g, 0.95, 1.85, 0.12, M.ironSoft, 0, 1.28, 1.13);
    addBox(g, 1.1, 2.02, 0.18, M.stoneTrim, 0, 1.32, 1.04);
    addBox(g, 0.08, 0.08, 0.1, M.brass, 0.32, 1.28, 1.22);
    addBox(g, 0.65, 0.42, 0.08, M.lighthouseSlit, -0.82, 1.95, 1.12);
    for (var i = -2; i <= 2; i++) addBox(g, 0.05, 0.42, 0.05, M.iron, -0.82 + i * 0.11, 1.95, 1.17, { castShadow: false });
    addBox(g, 0.08, 0.55, 0.75, M.lighthouseSlit, 1.42, 1.85, 0);
    addBox(g, 0.08, 0.06, 0.75, M.iron, 1.47, 2.12, 0, { castShadow: false });
    addBox(g, 0.08, 0.06, 0.75, M.iron, 1.47, 1.6, 0, { castShadow: false });

    var wx0 = ox - 1.6, wx1 = ox + 1.6, wz0 = oz - 1.35, wz1 = oz + 1.35;
    var b = new THREE.Box3(
      new THREE.Vector3(wx0, gy - 0.4, wz0),
      new THREE.Vector3(wx1, gy + 4.3, wz1)
    );
    b.userData = { type: 'oil_house' };
    colliders.push(b);
    obstacles.push({ x: ox, z: oz - 0.65, r: 1.45, type: 'lighthouse' });
    obstacles.push({ x: ox, z: oz + 0.65, r: 1.45, type: 'lighthouse' });
  }

  /* ================================================================== */
  /* Keeper's house + wrap-around porch + picket fence                   */
  /* ================================================================== */
  function addHouseWindow(group, M, wall, u, y, w, h) {
    var px, pz, ry;
    if (wall === '+z') { px = u; pz = 3.7; ry = 0; }
    else if (wall === '-z') { px = -u; pz = -3.7; ry = Math.PI; }
    else if (wall === '+x') { px = 5.5; pz = -u; ry = Math.PI / 2; }
    else { px = -5.5; pz = u; ry = -Math.PI / 2; }
    var ox = Math.sin(ry) * 0.045, oz = Math.cos(ry) * 0.045;
    var wg = new THREE.Group();
    wg.position.set(px + ox, y, pz + oz);
    wg.rotation.y = ry;
    group.add(wg);
    var pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M.window);
    pane.position.z = 0.02;
    wg.add(pane);
    addBox(wg, w + 0.26, 0.14, 0.14, M.whiteTrim, 0, h / 2 + 0.07, 0.04);
    addBox(wg, w + 0.32, 0.16, 0.22, M.whiteTrim, 0, -h / 2 - 0.08, 0.06);
    addBox(wg, 0.14, h + 0.28, 0.14, M.whiteTrim, -w / 2 - 0.07, 0, 0.04);
    addBox(wg, 0.14, h + 0.28, 0.14, M.whiteTrim, w / 2 + 0.07, 0, 0.04);
    var sw = Math.max(0.30, w * 0.38);
    var shutterGeo = new THREE.BoxGeometry(sw, h + 0.06, 0.07);
    var sL = new THREE.Mesh(shutterGeo, M.redShutter);
    sL.position.set(-w / 2 - 0.12 - sw / 2, 0, 0.03);
    wg.add(sL);
    var sR = new THREE.Mesh(shutterGeo, M.redShutter);
    sR.position.set(w / 2 + 0.12 + sw / 2, 0, 0.03);
    wg.add(sR);
    return wg;
  }

  function buildKeeperHouse(root, mats, colliders, obstacles) {
    var M = mats.M;
    var hx = SITE.keeper.x, hz = SITE.keeper.z;
    var gy = getTerrainHeight(hx, hz);
    var group = new THREE.Group();
    group.name = 'CapeHatterasKeepersHouse';
    group.position.set(hx, gy, hz);
    root.add(group);

    // --- brick foundation (extends well below sloped terrain) ---
    addBox(group, 11.4, 1.68, 7.8, M.houseBrick, 0, -0.19, 0);
    addBox(group, 11.55, 0.16, 7.95, M.stoneTrim, 0, 0.62, 0);
    // --- 1.5-story white clapboard body ---
    addBox(group, 11.0, 3.0, 7.4, M.clapboard, 0, 2.15, 0);
    [[-5.52, -3.72], [5.52, -3.72], [-5.52, 3.72], [5.52, 3.72]].forEach(function (c) {
      addBox(group, 0.24, 3.1, 0.24, M.whiteTrim, c[0], 2.15, c[1]);
    });
    addBox(group, 11.2, 0.2, 0.22, M.whiteTrim, 0, 3.58, 3.76);
    addBox(group, 11.2, 0.2, 0.22, M.whiteTrim, 0, 3.58, -3.76);
    addBox(group, 0.22, 0.2, 7.6, M.whiteTrim, 5.56, 3.58, 0);
    addBox(group, 0.22, 0.2, 7.6, M.whiteTrim, -5.56, 3.58, 0);
    addBox(group, 11.15, 0.22, 0.2, M.whiteTrim, 0, 0.84, 3.75);
    addBox(group, 11.15, 0.22, 0.2, M.whiteTrim, 0, 0.84, -3.75);

    // --- pitched shingle gable roof (ridge along X, gables east/west) ---
    var roofBase = 3.65, rise = 2.6, halfD = 3.7, oh = 0.45;
    var eaveZ = halfD + oh, slope = Math.hypot(eaveZ, rise);
    var pitch = Math.atan2(rise, eaveZ);
    var roofW = 11.0 + oh * 2;
    addBox(group, roofW, 0.16, slope + 0.15, M.shingle, 0, roofBase + rise / 2, eaveZ / 2, { rx: pitch });
    addBox(group, roofW, 0.16, slope + 0.15, M.shingle, 0, roofBase + rise / 2, -eaveZ / 2, { rx: -pitch });
    addBox(group, roofW + 0.1, 0.17, 0.34, M.ironSoft, 0, roofBase + rise + 0.06, 0);
    addBox(group, roofW + 0.05, 0.18, 0.2, M.whiteTrim, 0, roofBase - 0.02, eaveZ - 0.05);
    addBox(group, roofW + 0.05, 0.18, 0.2, M.whiteTrim, 0, roofBase - 0.02, -eaveZ + 0.05);

    function addGable(side) {
      var x = side * 5.54;
      var geo = new THREE.BufferGeometry();
      var x0 = side * 5.52;
      var zA = -halfD - 0.1, zB = halfD + 0.1;
      var verts;
      if (side > 0) verts = [x0, roofBase, zA, x0, roofBase, zB, x0, roofBase + rise - 0.15, 0];
      else verts = [x0, roofBase, zB, x0, roofBase, zA, x0, roofBase + rise - 0.15, 0];
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
      geo.computeVertexNormals();
      var mesh = new THREE.Mesh(geo, M.clapboardGable);
      mesh.castShadow = false; mesh.receiveShadow = true;
      group.add(mesh);
      addBox(group, 0.18, 0.2, slope + 0.2, M.whiteTrim, x + side * 0.04,
        roofBase + rise / 2, eaveZ / 2, { rx: pitch });
      addBox(group, 0.18, 0.2, slope + 0.2, M.whiteTrim, x + side * 0.04,
        roofBase + rise / 2, -eaveZ / 2, { rx: -pitch });
    }
    addGable(1); addGable(-1);

    // --- brick chimney and clay pots ---
    addBox(group, 0.82, 2.8, 0.82, M.chimneyBrick, 3.1, 5.65, -0.85);
    addBox(group, 1.02, 0.16, 1.02, M.stoneTrim, 3.1, 7.12, -0.85);
    addCyl(group, 0.13, 0.16, 0.38, 6, M.terracotta, 2.92, 7.36, -0.85);
    addCyl(group, 0.13, 0.16, 0.38, 6, M.terracotta, 3.28, 7.36, -0.85);

    // --- red front door + frame + transom ---
    addBox(group, 1.5, 2.62, 0.16, M.whiteTrim, 0, 2.0, 3.73);
    var door = addBox(group, 1.12, 2.3, 0.14, M.redDoor, 0, 1.84, 3.79);
    door.name = 'KeepersRedDoor';
    addBox(group, 1.25, 0.14, 0.28, M.whiteTrim, 0, 3.26, 3.82);
    addBox(group, 1.18, 0.2, 0.55, M.stoneTrim, 0, 0.63, 3.92);
    var transom = addPlane(group, 0.92, 0.32, M.window, 0, 3.08, 3.88, 0, 0);
    transom.name = 'KeepersTransom';
    var knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), M.brass);
    knob.position.set(0.4, 1.86, 3.9);
    group.add(knob);

    // --- glowing windows with red shutters ---
    addHouseWindow(group, M, '+z', -3.4, 2.12, 1.15, 1.55);
    addHouseWindow(group, M, '+z', 3.4, 2.12, 1.15, 1.55);
    addHouseWindow(group, M, '-z', -3.3, 2.12, 1.15, 1.55);
    addHouseWindow(group, M, '-z', 3.3, 2.12, 1.15, 1.55);
    addHouseWindow(group, M, '+x', -1.7, 2.12, 1.05, 1.5);
    addHouseWindow(group, M, '+x', 1.4, 2.12, 1.05, 1.5);
    addHouseWindow(group, M, '-x', -1.5, 2.12, 1.05, 1.5);
    addHouseWindow(group, M, '-x', 0.9, 2.12, 1.05, 1.5);
    function addAtticWindow(side) {
      var x = side * 5.57, ry = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      var wg = new THREE.Group();
      wg.position.set(x, 4.95, 0);
      wg.rotation.y = ry;
      group.add(wg);
      var pane = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.9), M.window);
      pane.position.z = 0.02;
      wg.add(pane);
      addBox(wg, 0.92, 0.13, 0.13, M.whiteTrim, 0, 0.515, 0.03);
      addBox(wg, 0.94, 0.15, 0.2, M.whiteTrim, 0, -0.525, 0.05);
      addBox(wg, 0.13, 1.1, 0.13, M.whiteTrim, -0.45, 0, 0.03);
      addBox(wg, 0.13, 1.1, 0.13, M.whiteTrim, 0.45, 0, 0.03);
      var sg = new THREE.BoxGeometry(0.27, 0.95, 0.07);
      var sl = new THREE.Mesh(sg, M.redShutter); sl.position.set(-0.68, 0, 0.03); wg.add(sl);
      var sr = new THREE.Mesh(sg, M.redShutter); sr.position.set(0.68, 0, 0.03); wg.add(sr);
    }
    addAtticWindow(1); addAtticWindow(-1);

    // --- wrap-around front porch ---
    var deckTop = 0.58, deckT = 0.18;
    addBox(group, 11.4, deckT, 2.4, M.paintWood, 0.2, deckTop - deckT / 2, 4.9);
    addBox(group, 2.4, deckT, 8.3, M.paintWood, -6.7, deckTop - deckT / 2, 1.95);
    addBox(group, 11.4, 0.24, 0.14, M.whiteTrim, 0.2, deckTop - 0.2, 6.08);
    addBox(group, 0.14, 0.24, 8.3, M.whiteTrim, -7.88, deckTop - 0.2, 1.95);
    addBox(group, 0.14, 0.24, 2.4, M.whiteTrim, 5.88, deckTop - 0.2, 4.9);
    var porchPitch = 0.2;
    addBox(group, 14.2, 0.16, 3.15, M.shinglePorch, -0.95, 3.24, 5.05, { rx: porchPitch });
    addBox(group, 3.15, 0.16, 5.85, M.shinglePorch, -6.5, 3.24, 0.55, { rz: porchPitch });
    addBox(group, 14.2, 0.18, 0.18, M.whiteTrim, -0.95, 2.86, 6.58);
    addBox(group, 0.18, 0.18, 5.85, M.whiteTrim, -8.02, 2.86, 0.55);
    var postGeo = new THREE.BoxGeometry(0.17, 2.38, 0.17);
    var porchPosts = [
      [-7.72, -2.02], [-7.72, 0.5], [-7.72, 3.2], [-7.72, 5.94],
      [-3.8, 5.94], [3.8, 5.94], [5.72, 5.94]
    ];
    porchPosts.forEach(function (p) {
      var post = new THREE.Mesh(postGeo, M.whiteTrim);
      post.position.set(p[0], deckTop + 1.19, p[1]);
      post.castShadow = true; post.receiveShadow = true;
      group.add(post);
      addBox(group, 0.27, 0.22, 0.27, M.whiteTrim, p[0], deckTop + 0.11, p[1]);
      addBox(group, 0.24, 0.12, 0.24, M.whiteTrim, p[0], deckTop + 2.34, p[1]);
    });
    function addRailSegment(ax, az, bx, bz) {
      var len = Math.hypot(bx - ax, bz - az);
      if (len < 0.2) return;
      var mx = (ax + bx) / 2, mz = (az + bz) / 2;
      var horiz = Math.abs(bx - ax) > Math.abs(bz - az);
      addBox(group, len, 0.10, 0.11, M.whiteTrim, mx, deckTop + 0.84, mz, { ry: horiz ? 0 : Math.PI / 2 });
      addBox(group, len, 0.08, 0.09, M.whiteTrim, mx, deckTop + 0.20, mz, { ry: horiz ? 0 : Math.PI / 2 });
      var balusters = Math.max(1, Math.floor(len / 0.28));
      var geo = new THREE.BoxGeometry(0.055, 0.62, 0.055);
      var mesh = new THREE.InstancedMesh(geo, M.whiteTrim, balusters);
      var dummy = new THREE.Object3D();
      for (var i = 0; i < balusters; i++) {
        var t = (i + 0.5) / balusters;
        dummy.position.set(ax + (bx - ax) * t, deckTop + 0.53, az + (bz - az) * t);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = false; mesh.receiveShadow = true;
      group.add(mesh);
    }
    addRailSegment(-7.72, 6.02, -1.22, 6.02);
    addRailSegment(1.22, 6.02, 5.72, 6.02);
    addRailSegment(-7.72, -2.02, -7.72, 5.94);

    // --- porch steps & handrails ---
    var stepTops = [0.38, 0.16, -0.06, -0.28];
    stepTops.forEach(function (top, i) {
      var z = 6.34 + i * 0.48;
      addBox(group, 2.45, 0.22, 0.48, M.paintWood, 0, top - 0.11, z);
      var wz = SITE.keeper.z + z;
      var tg = getTerrainHeight(hx, wz) - gy;
      if (top - 0.22 > tg) {
        addBox(group, 2.42, (top - 0.22 - tg) + 0.09, 0.42, M.paintWood, 0,
          (top - 0.22 + tg) / 2, z, { castShadow: false });
      }
    });
    [-1.28, 1.28].forEach(function (sx) {
      addBox(group, 0.11, 1.05, 0.11, M.whiteTrim, sx, 0.13, 7.86);
      addBox(group, 0.11, 0.95, 0.11, M.whiteTrim, sx, 0.46, 6.35);
      var rail = addBox(group, 0.09, 0.1, 2.15, M.whiteTrim, sx, 0.93, 7.05);
      rail.rotation.x = -0.37;
      addBox(group, 0.06, 0.75, 0.06, M.whiteTrim, sx, 0.28, 6.85);
      addBox(group, 0.06, 0.75, 0.06, M.whiteTrim, sx, 0.06, 7.35);
    });
    addBox(group, 11.45, 0.07, 2.2, M.paintWood, 0.2, 3.46, 4.88, { castShadow: false });
    addBox(group, 2.2, 0.07, 8.1, M.paintWood, -6.62, 3.46, 2.0, { castShadow: false });

    // --- glowing porch lantern by the front door ---
    addBox(group, 0.16, 0.36, 0.18, M.iron, 1.02, 2.68, 3.82);
    var porchBulb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), M.porchBulb);
    porchBulb.position.set(1.02, 2.62, 3.96);
    group.add(porchBulb);
    var porchGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffd78a, transparent: true, opacity: 0.0,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false
    });
    var porchGlow = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), porchGlowMat);
    porchGlow.position.set(1.02, 2.58, 3.98);
    group.add(porchGlow);

    // --- flagstone walk from the steps through the fence gate ---
    for (var fz = 353.5; fz <= 355.9; fz += 0.8) {
      var fy = getTerrainHeight(hx, fz);
      addBox(root, 1.15, 0.09, 0.58, M.stoneTrim, hx + ((fz * 7) % 0.12 - 0.06), fy + 0.045, fz, { castShadow: false });
    }

    // --- keeper's house Box3 collider + game circle obstacles ---
    var b = new THREE.Box3(
      new THREE.Vector3(hx - 8.0, gy - 1.0, hz - 4.2),
      new THREE.Vector3(hx + 6.1, gy + 8.0, hz + 7.9)
    );
    b.userData = { type: 'keepers_house' };
    colliders.push(b);
    obstacles.push({ x: hx - 2.8, z: hz, r: 3.85, type: 'lighthouse' });
    obstacles.push({ x: hx, z: hz, r: 3.9, type: 'lighthouse' });
    obstacles.push({ x: hx + 2.8, z: hz, r: 3.85, type: 'lighthouse' });
    obstacles.push({ x: hx - 6.7, z: hz + 1.8, r: 2.25, type: 'lighthouse' });
    obstacles.push({ x: hx - 2.8, z: hz + 5.0, r: 1.75, type: 'lighthouse' });
    obstacles.push({ x: hx, z: hz + 5.2, r: 1.8, type: 'lighthouse' });
    obstacles.push({ x: hx + 3.0, z: hz + 5.0, r: 1.75, type: 'lighthouse' });

    return { group: group, porchBulbMat: M.porchBulb, porchGlowMat: porchGlowMat };
  }

  function buildPicketFence(root, mats, obstacles) {
    var M = mats.M;
    var F = SITE.fenceRect;
    var segments = [
      [F.x0, F.z0, F.x1, F.z0, false],
      [F.x0, F.z0, F.x0, F.z1, false],
      [F.x1, F.z0, F.x1, F.z1, false],
      [F.x0, F.z1, SITE.keeper.x - F.gateHalf, F.z1, true],
      [SITE.keeper.x + F.gateHalf, F.z1, F.x1, F.z1, true]
    ];
    var pickets = [], tips = [], rails = [], posts = [];
    var seenPickets = {};
    var spacing = 0.31;
    segments.forEach(function (seg) {
      var ax = seg[0], az = seg[1], bx = seg[2], bz = seg[3];
      var dx = bx - ax, dz = bz - az;
      var len = Math.hypot(dx, dz);
      if (len < 0.2) return;
      var n = Math.max(1, Math.floor(len / spacing));
      var alongZ = Math.abs(dz) > Math.abs(dx);
      for (var i = 0; i <= n; i++) {
        var t = i / n;
        var px = ax + dx * t, pz = az + dz * t;
        var key = px.toFixed(2) + ',' + pz.toFixed(2);
        if (seenPickets[key]) continue;
        seenPickets[key] = true;
        var gy = getTerrainHeight(px, pz);
        pickets.push({ x: px, z: pz, y: gy + 0.55, ry: alongZ ? Math.PI / 2 : 0 });
        tips.push({ x: px, z: pz, y: gy + 1.16, ry: alongZ ? Math.PI / 2 : 0 });
      }
      var pn = Math.max(1, Math.round(len / 2.4));
      for (var k = 0; k <= pn; k++) {
        var pt = k / pn;
        var qx = ax + dx * pt, qz = az + dz * pt;
        posts.push({ x: qx, z: qz, y: getTerrainHeight(qx, qz) + 0.68 });
      }
      var railPanels = Math.max(1, Math.round(len / 2.0));
      for (var r = 0; r < railPanels; r++) {
        var t0 = r / railPanels, t1 = (r + 1) / railPanels;
        var x0 = ax + dx * t0, z0 = az + dz * t0;
        var x1 = ax + dx * t1, z1 = az + dz * t1;
        var y0 = getTerrainHeight(x0, z0), y1 = getTerrainHeight(x1, z1);
        [0.34, 0.83].forEach(function (h) {
          rails.push({ x0: x0, y0: y0 + h, z0: z0, x1: x1, y1: y1 + h, z1: z1 });
        });
      }
      if (CC.World && CC.World.obstacles) {
        var on = Math.max(1, Math.round(len / 2.2));
        for (var o = 0; o <= on; o++) {
          var ot = o / on;
          obstacles.push({ x: ax + dx * ot, z: az + dz * ot, r: 0.55, type: 'lighthouse_fence' });
        }
      }
    });

    var dummy = new THREE.Object3D();
    var picketGeo = new THREE.BoxGeometry(0.085, 1.08, 0.05);
    var pMesh = new THREE.InstancedMesh(picketGeo, M.picket, pickets.length);
    pickets.forEach(function (p, i) {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.ry, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pMesh.setMatrixAt(i, dummy.matrix);
    });
    pMesh.instanceMatrix.needsUpdate = true;
    pMesh.castShadow = false; pMesh.receiveShadow = true;
    root.add(pMesh);
    var tipGeo = new THREE.ConeGeometry(0.065, 0.16, 4);
    tipGeo.rotateY(Math.PI / 4);
    var tMesh = new THREE.InstancedMesh(tipGeo, M.picket, tips.length);
    tips.forEach(function (p, i) {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.ry, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tMesh.setMatrixAt(i, dummy.matrix);
    });
    tMesh.instanceMatrix.needsUpdate = true;
    tMesh.castShadow = false; tMesh.receiveShadow = true;
    root.add(tMesh);
    var postGeo = new THREE.BoxGeometry(0.13, 1.36, 0.13);
    var postMesh = new THREE.InstancedMesh(postGeo, M.picket, posts.length);
    posts.forEach(function (p, i) {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.quaternion.identity();
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postMesh.setMatrixAt(i, dummy.matrix);
    });
    postMesh.instanceMatrix.needsUpdate = true;
    postMesh.castShadow = false; postMesh.receiveShadow = true;
    root.add(postMesh);
    var railGeo = new THREE.BoxGeometry(1, 0.085, 0.055);
    var railMesh = new THREE.InstancedMesh(railGeo, M.picket, rails.length);
    var xAxis = new THREE.Vector3(1, 0, 0);
    var dir = new THREE.Vector3();
    rails.forEach(function (r, i) {
      var dx = r.x1 - r.x0, dy = r.y1 - r.y0, dz = r.z1 - r.z0;
      var len = Math.hypot(dx, dy, dz) || 1;
      dir.set(dx / len, dy / len, dz / len);
      dummy.position.set((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, (r.z0 + r.z1) / 2);
      dummy.quaternion.setFromUnitVectors(xAxis, dir);
      dummy.scale.set(len, 1, 1);
      dummy.updateMatrix();
      railMesh.setMatrixAt(i, dummy.matrix);
    });
    railMesh.instanceMatrix.needsUpdate = true;
    railMesh.castShadow = false; railMesh.receiveShadow = true;
    root.add(railMesh);
  }

  /* ================================================================== */
  /* Gravel parking lot, wheel stops, bollards, shells                   */
  /* ================================================================== */
  function buildParkingLot(root, mats, colliders, obstacles) {
    var M = mats.M;
    var P = SITE.parking;
    var y0 = getTerrainHeight(P.x, P.z);
    var segX = 10, segZ = 8;
    var geo = new THREE.PlaneGeometry(P.w, P.d, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position;
    var uv = geo.attributes.uv;
    for (var i = 0; i < pos.count; i++) {
      var lx = pos.getX(i), lz = pos.getZ(i);
      var wx = P.x + lx, wz = P.z + lz;
      pos.setXYZ(i, wx, getTerrainHeight(wx, wz) + 0.09, wz);
      uv.setXY(i, lx / 2.0, lz / 2.0);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    var lotMat = M.gravelLot;
    lotMat.polygonOffset = true;
    lotMat.polygonOffsetFactor = -1;
    lotMat.polygonOffsetUnits = -1;
    var lot = new THREE.Mesh(geo, lotMat);
    lot.name = 'LighthouseParkingLot';
    lot.receiveShadow = true;
    lot.userData.paved = true;
    root.add(lot);

    // gravel border curb stones (leaving the east road entrance open)
    var curbMat = M.stoneTrim;
    var cy = y0 + 0.10;
    addBox(root, P.w + 0.4, 0.14, 0.24, curbMat, P.x, cy, P.z0, { castShadow: false });
    addBox(root, P.w + 0.4, 0.14, 0.24, curbMat, P.x, cy, P.z1, { castShadow: false });
    addBox(root, 0.24, 0.14, P.d + 0.4, curbMat, P.x0, cy, P.z, { castShadow: false });
    addBox(root, 0.24, 0.14, 3.4, curbMat, P.x1, cy, P.z - 5.4, { castShadow: false });
    addBox(root, 0.24, 0.14, 3.4, curbMat, P.x1, cy, P.z + 5.4, { castShadow: false });

    // crushed-shell flecks
    var shellGeo = new THREE.IcosahedronGeometry(0.075, 0);
    var shellMat = new THREE.MeshLambertMaterial({ color: 0xe8e1cd, flatShading: true });
    var shellCount = 70;
    var shells = new THREE.InstancedMesh(shellGeo, shellMat, shellCount);
    var rnd = prng(19772), dummy = new THREE.Object3D();
    for (var s = 0; s < shellCount; s++) {
      var sx = P.x0 + 0.6 + rnd() * (P.w - 1.2);
      var sz = P.z0 + 0.6 + rnd() * (P.d - 1.2);
      dummy.position.set(sx, getTerrainHeight(sx, sz) + 0.105, sz);
      dummy.rotation.set(0, rnd() * 6.28, 0);
      dummy.scale.set(1 + rnd() * 0.9, 0.32 + rnd() * 0.3, 0.7 + rnd() * 0.9);
      dummy.updateMatrix();
      shells.setMatrixAt(s, dummy.matrix);
    }
    shells.instanceMatrix.needsUpdate = true;
    shells.castShadow = false; shells.receiveShadow = true;
    root.add(shells);

    // wooden wheel-stops + static Box3 colliders
    var stops = [];
    var stallXs = [-286.2, -283.0, -279.8, -276.6];
    stallXs.forEach(function (x) {
      stops.push({ x: x, z: P.z0 + 1.25 });
      stops.push({ x: x, z: P.z1 - 1.25 });
    });
    var stopGeo = new THREE.BoxGeometry(1.85, 0.18, 0.28);
    stops.forEach(function (st, i) {
      var gy = getTerrainHeight(st.x, st.z);
      var beam = new THREE.Mesh(stopGeo, M.wheelStop);
      beam.position.set(st.x, gy + 0.09 + 0.09, st.z);
      beam.castShadow = true; beam.receiveShadow = true;
      beam.name = 'ParkingWheelStop_' + i;
      root.add(beam);
      addBox(root, 0.13, 0.06, 0.30, M.picket, st.x - 0.7, gy + 0.24, st.z, { castShadow: false });
      addBox(root, 0.13, 0.06, 0.30, M.picket, st.x + 0.7, gy + 0.24, st.z, { castShadow: false });
      var b = new THREE.Box3(
        new THREE.Vector3(st.x - 0.925, gy + 0.09, st.z - 0.14),
        new THREE.Vector3(st.x + 0.925, gy + 0.27, st.z + 0.14)
      );
      b.userData = { type: 'parking_wheel_stop' };
      colliders.push(b);
      obstacles.push({ x: st.x - 0.5, z: st.z, r: 0.4, type: 'wheel_stop' });
      obstacles.push({ x: st.x + 0.5, z: st.z, r: 0.4, type: 'wheel_stop' });
    });

    // perimeter bollards (leave east entrance open)
    var bollards = [];
    for (var bx = P.x0; bx <= P.x1 + 0.01; bx += 4.5) {
      bollards.push({ x: bx, z: P.z0 - 0.65 });
      bollards.push({ x: bx, z: P.z1 + 0.65 });
    }
    for (var bz = P.z0 + 3.5; bz <= P.z1 - 3.49; bz += 4.6) {
      bollards.push({ x: P.x0 - 0.7, z: bz });
    }
    bollards.push({ x: P.x1 + 0.6, z: P.z0 - 0.4 });
    bollards.push({ x: P.x1 + 0.6, z: P.z1 + 0.4 });
    var bollGeo = new THREE.CylinderGeometry(0.14, 0.17, 0.92, 7);
    var bollMesh = new THREE.InstancedMesh(bollGeo, M.bollard, bollards.length);
    var bandGeo = new THREE.CylinderGeometry(0.155, 0.16, 0.13, 7);
    var bandMesh = new THREE.InstancedMesh(bandGeo, M.picket, bollards.length);
    bollards.forEach(function (p, i) {
      var gy = getTerrainHeight(p.x, p.z);
      dummy.position.set(p.x, gy + 0.46, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.quaternion.identity();
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bollMesh.setMatrixAt(i, dummy.matrix);
      dummy.position.y = gy + 0.72;
      dummy.updateMatrix();
      bandMesh.setMatrixAt(i, dummy.matrix);
      obstacles.push({ x: p.x, z: p.z, r: 0.32, type: 'lighthouse_bollard' });
    });
    bollMesh.instanceMatrix.needsUpdate = true;
    bandMesh.instanceMatrix.needsUpdate = true;
    bollMesh.castShadow = true; bollMesh.receiveShadow = true;
    bandMesh.castShadow = false; bandMesh.receiveShadow = true;
    root.add(bollMesh); root.add(bandMesh);
  }

  /* ================================================================== */
  /* Curved gravel access road mesh                                      */
  /* ================================================================== */
  var LIGHTHOUSE_ROAD_DATA = null;

  function buildRibbon(points, halfWidth, cols, lift, material, name, opts) {
    opts = opts || {};
    var verts = [], uvs = [], indices = [], colors = [];
    var rows = [];
    var C = cols.length;
    var running = 0;
    for (var i = 0; i < points.length; i++) {
      var p = points[i];
      var prev = points[Math.max(0, i - 1)], next = points[Math.min(points.length - 1, i + 1)];
      var dx = next.x - prev.x, dz = next.z - prev.z;
      var l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
      var nx = dz, nz = -dx;
      if (i > 0) running += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z);
      var wScale = 1;
      if (opts.taperStart) {
        var tt = clamp(running / opts.taperStart, 0, 1);
        tt = tt * tt * (3 - 2 * tt);
        wScale = opts.taperFrom + (1 - opts.taperFrom) * tt;
      }
      // warm dirt-to-gravel tint at the trail junction
      var blend = opts.dirtBlend ? clamp(running / opts.dirtBlend, 0, 1) : 1;
      blend = blend * blend * (3 - 2 * blend);
      var cr = 0.72 + 0.28 * blend, cg = 0.54 + 0.46 * blend, cb = 0.34 + 0.66 * blend;
      var row = { x: p.x, z: p.z, nx: nx, nz: nz, wScale: wScale, ys: [], cr: cr, cg: cg, cb: cb };
      for (var c = 0; c < C; c++) {
        var frac = cols[c];
        var vx = p.x + nx * halfWidth * wScale * frac;
        var vz = p.z + nz * halfWidth * wScale * frac;
        var vy = getTerrainHeight(vx, vz) + lift;
        row.ys.push(vy);
        verts.push(vx, vy, vz);
        // one texture tile per ~2 m in both directions
        uvs.push(((1 - frac) / 2) * halfWidth, running / 2);
        if (opts.dirtBlend) colors.push(cr, cg, cb);
      }
      rows.push(row);
      if (i < points.length - 1) {
        var a = i * C;
        for (var k = 0; k < C - 1; k++) {
          indices.push(a + k, a + C + k, a + k + 1,
            a + k + 1, a + C + k, a + C + k + 1);
        }
      }
    }
    // Solid side skirts bury both edges below the terrain so turns and terrain
    // creases never expose a see-through gap along the trail.
    var skirtBase = verts.length / 3;
    var bottomL = [], bottomR = [];
    for (var si = 0; si < rows.length; si++) {
      var rowS = rows[si];
      for (var side = -1; side <= 1; side += 2) {
        var fracS = side;
        var sx = rowS.x + rowS.nx * halfWidth * rowS.wScale * fracS;
        var sz = rowS.z + rowS.nz * halfWidth * rowS.wScale * fracS;
        var sy = getTerrainHeight(sx, sz) - 0.55;
        var bi = verts.length / 3;
        verts.push(sx, sy, sz);
        uvs.push((side < 0 ? 1 : 0) * halfWidth, 0);
        if (opts.dirtBlend) colors.push(rowS.cr, rowS.cg, rowS.cb);
        if (side < 0) bottomL.push(bi); else bottomR.push(bi);
      }
    }
    for (var sj = 0; sj < rows.length - 1; sj++) {
      var tL0 = sj * C, tL1 = (sj + 1) * C;
      var tR0 = sj * C + C - 1, tR1 = (sj + 1) * C + C - 1;
      // left edge skirt
      indices.push(tL0, bottomL[sj], tL1, tL1, bottomL[sj], bottomL[sj + 1]);
      // right edge skirt
      indices.push(tR0, tR1, bottomR[sj], tR1, bottomR[sj + 1], bottomR[sj]);
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    if (opts.dirtBlend) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    var mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    var minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (var ri = 0; ri < rows.length; ri++) {
      if (rows[ri].x < minX) minX = rows[ri].x;
      if (rows[ri].x > maxX) maxX = rows[ri].x;
      if (rows[ri].z < minZ) minZ = rows[ri].z;
      if (rows[ri].z > maxZ) maxZ = rows[ri].z;
    }
    var pad = halfWidth + 1;
    mesh.userData.roadRibbon = {
      rows: rows, cols: cols.slice(), halfWidth: halfWidth,
      bounds: { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad }
    };
    return mesh;
  }

  function ribbonTopAt(meta, x, z) {
    if (!meta || !meta.rows || meta.rows.length < 2) return null;
    var b = meta.bounds;
    if (b && (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ)) return null;
    var rows = meta.rows;
    var best = Infinity, bi = -1, bt = 0;
    for (var i = 0; i < rows.length - 1; i++) {
      var a = rows[i], b = rows[i + 1];
      var dx = b.x - a.x, dz = b.z - a.z;
      var l2 = dx * dx + dz * dz || 1e-6;
      var t = clamp(((x - a.x) * dx + (z - a.z) * dz) / l2, 0, 1);
      var qx = a.x + dx * t, qz = a.z + dz * t;
      var d2 = (x - qx) * (x - qx) + (z - qz) * (z - qz);
      if (d2 < best) { best = d2; bi = i; bt = t; }
    }
    if (bi < 0) return null;
    var r0 = rows[bi], r1 = rows[bi + 1];
    var t2 = bt;
    var cx = r0.x + (r1.x - r0.x) * t2;
    var cz = r0.z + (r1.z - r0.z) * t2;
    var nX = r0.nx + (r1.nx - r0.nx) * t2;
    var nZ = r0.nz + (r1.nz - r0.nz) * t2;
    var nLen = Math.hypot(nX, nZ) || 1;
    nX /= nLen; nZ /= nLen;
    var widthScale = r0.wScale + (r1.wScale - r0.wScale) * t2;
    var half = meta.halfWidth * widthScale;
    var lateral = (x - cx) * nX + (z - cz) * nZ;
    var dist = Math.hypot(x - cx, z - cz);
    if (dist > half + 0.35) return null;
    var frac = clamp(lateral / (half || 1), -1, 1);
    var cols = meta.cols;
    var ci = 0;
    while (ci < cols.length - 2 && frac > cols[ci + 1]) ci++;
    var c0 = cols[ci], c1 = cols[ci + 1];
    var v = clamp((frac - c0) / ((c1 - c0) || 1), 0, 1);
    var u = t2;
    var h00 = r0.ys[ci], h10 = r1.ys[ci], h01 = r0.ys[ci + 1], h11 = r1.ys[ci + 1];
    if (u + v <= 1) return h00 + u * (h10 - h00) + v * (h01 - h00);
    return h11 + (1 - u) * (h01 - h11) + (1 - v) * (h10 - h11);
  }

  function lighthouseTrailKindAt(x, z) {
    if (!LIGHTHOUSE_ROAD_DATA) return null;
    if (ribbonTopAt(LIGHTHOUSE_ROAD_DATA.surface, x, z) != null) return 'surface';
    if (ribbonTopAt(LIGHTHOUSE_ROAD_DATA.shoulder, x, z) != null) return 'shoulder';
    return null;
  }

  function lighthouseTrailHeightAt(x, z) {
    if (!LIGHTHOUSE_ROAD_DATA) return null;
    var h = ribbonTopAt(LIGHTHOUSE_ROAD_DATA.surface, x, z);
    if (h != null) return h;
    return ribbonTopAt(LIGHTHOUSE_ROAD_DATA.shoulder, x, z);
  }

  function buildAccessRoad(root, mats) {
    var M = mats.M;
    // The junction at (-171, 327) meets a 4.2 m dirt trail: taper from that
    // width up to the full 6.5 m gravel road and blend the tint over 12 m.
    var shoulder = buildRibbon(ROAD_POINTS, SITE.roadWidth * 0.5 + 1.8,
      [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1],
      SITE.roadShoulderLift, M.gravelShoulder,
      'LighthouseRoadShoulder', { taperStart: 12, taperFrom: 0.42 });
    root.add(shoulder);
    var surface = buildRibbon(ROAD_POINTS, SITE.roadWidth * 0.5,
      [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1],
      SITE.roadSurfaceLift, M.gravelRoad,
      'LighthouseAccessRoad', { taperStart: 10, taperFrom: 0.65, dirtBlend: 16 });
    root.add(surface);
    LIGHTHOUSE_ROAD_DATA = {
      surface: surface.userData.roadRibbon,
      shoulder: shoulder.userData.roadRibbon
    };
  }

  /* ================================================================== */
  /* Wooden junction sign                                                */
  /* ================================================================== */
  function buildJunctionSign(root, mats) {
    var M = mats.M;
    var sx = -165.5, sz = 331.5;
    var gy = getTerrainHeight(sx, sz);
    var g = new THREE.Group();
    g.name = 'LighthouseJunctionSign';
    g.position.set(sx, gy, sz);
    var dx = SITE.roadStart.x - sx, dz = SITE.roadStart.z - sz;
    g.rotation.y = Math.atan2(dx, dz);
    root.add(g);

    var signTex = canvasTex(256, 144, function (ctx, w, h) {
      ctx.fillStyle = '#203c3e'; ctx.fillRect(0, 0, w, h);
      var rnd = prng(8211);
      for (var i = 0; i < 700; i++) {
        ctx.fillStyle = rnd() < 0.5 ? 'rgba(232,222,190,0.07)' : 'rgba(8,16,16,0.12)';
        ctx.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 1 + Math.floor(rnd() * 5), 1);
      }
      ctx.strokeStyle = '#e9dfbc'; ctx.lineWidth = 5; ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.strokeStyle = 'rgba(233,223,188,0.45)'; ctx.lineWidth = 1; ctx.strokeRect(11, 11, w - 22, h - 22);
      ctx.fillStyle = '#f4efe0'; ctx.fillRect(24, 42, 22, 58);
      ctx.fillStyle = '#b62c2d';
      ctx.fillRect(24, 52, 22, 9); ctx.fillRect(24, 72, 22, 9);
      ctx.fillStyle = '#f4efe0'; ctx.fillRect(20, 36, 30, 8);
      ctx.fillStyle = '#1b2426'; ctx.fillRect(28, 24, 14, 14);
      ctx.fillStyle = '#e9c85a'; ctx.fillRect(31, 27, 8, 8);
      ctx.beginPath(); ctx.moveTo(18, 36); ctx.lineTo(35, 17); ctx.lineTo(52, 36); ctx.closePath(); ctx.fillStyle = '#b62c2d'; ctx.fill();
      ctx.fillStyle = '#fff8e2';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 21px "Courier New", monospace';
      ctx.fillText('CAPE HATTERAS', 62, 34);
      ctx.font = 'bold 30px "Courier New", monospace';
      ctx.fillText('LIGHTHOUSE', 62, 68);
      ctx.fillStyle = '#f0cf62';
      ctx.font = 'bold 14px "Courier New", monospace';
      ctx.fillText('PARKING · KEEPERS QTRS', 24, 108);
      ctx.fillStyle = '#fff8e2';
      ctx.beginPath(); ctx.moveTo(216, 102); ctx.lineTo(236, 102); ctx.lineTo(236, 93);
      ctx.lineTo(250, 108); ctx.lineTo(236, 123); ctx.lineTo(236, 114); ctx.lineTo(216, 114); ctx.closePath(); ctx.fill();
    }, { clamp: true });
    var signMat = new THREE.MeshLambertMaterial({ map: signTex, flatShading: true });
    if (CC.blankBackSignMaterial) CC.blankBackSignMaterial(signMat);

    addBox(g, 0.15, 2.65, 0.15, M.woodDark, -0.94, 1.22, -0.06);
    addBox(g, 0.15, 2.65, 0.15, M.woodDark, 0.94, 1.22, -0.06);
    addBox(g, 2.4, 1.4, 0.12, M.woodDark, 0, 2.02, 0.02);
    var face = addPlane(g, 2.2, 1.24, signMat, 0, 2.02, 0.09, 0, 0);
    face.castShadow = false;
    addBox(g, 2.62, 0.12, 0.46, M.shinglePorch, 0, 2.78, 0.02, { rx: 0.16 });
    addBox(g, 2.48, 0.1, 0.14, M.whiteTrim, 0, 2.672, 0.02);
  }

  /* ================================================================== */
  /* Cleanup of procedural trees/rocks in the 12 m envelope              */
  /* ================================================================== */
  function cleanupLighthouseScenery(scene) {
    var report = { trees: 0, rocks: 0, queued: 0, obstacles: 0 };
    var obstacles = (CC.World && CC.World.obstacles) || [];
    var obstacleRe = /^(tree|palm|rock|dune|bush|shrub|sceneryTree)$/i;
    for (var i = obstacles.length - 1; i >= 0; i--) {
      var o = obstacles[i];
      if (!o || !obstacleRe.test(o.type || '')) continue;
      if (!isLighthouseClearZone(o.x, o.z, 0)) continue;
      if (/rock|dune/i.test(o.type || '')) report.rocks++; else report.trees++;
      obstacles.splice(i, 1);
      report.obstacles++;
    }
    if (scene && scene.traverse) {
      var remove = [];
      scene.traverse(function (obj) {
        if (!obj) return;
        var isProcTree = (obj.userData && obj.userData.sceneryTree) ||
          obj.name === 'sceneryTree' || obj.name === 'mapEditTree';
        if (isProcTree && obj.position && isLighthouseClearZone(obj.position.x, obj.position.z, 0)) {
          remove.push(obj);
        }
      });
      remove.forEach(function (obj) {
        if (obj.parent) obj.parent.remove(obj);
        report.trees++;
      });
    }
    [CC.AssetVegetation, CC.AssetRocks].forEach(function (sys) {
      if (!sys || !sys.queues) return;
      Object.keys(sys.queues).forEach(function (name) {
        var q = sys.queues[name];
        if (!Array.isArray(q)) return;
        var kept = q.filter(function (it) {
          if (!it || !isLighthouseClearZone(it.x, it.z, 0)) return true;
          report.queued++;
          return false;
        });
        sys.queues[name] = kept;
      });
    });
    return report;
  }

  /* ================================================================== */
  /* Factory / controller                                                */
  /* ================================================================== */
  function createLighthouseComplex(scene, opts) {
    opts = opts || {};
    if (!scene) throw new Error('createLighthouseComplex requires a scene');
    var mats = makeMaterials();
    var root = new THREE.Group();
    root.name = 'LighthouseComplex';
    var colliders = [];
    var obstacles = (CC.World && CC.World.obstacles) || [];
    var cleanup = opts.cleanup || cleanupLighthouseScenery(scene);

    var lighthouse = buildLighthouse(root, mats, colliders, obstacles);
    buildOilHouse(root, mats, colliders, obstacles);
    var keeper = buildKeeperHouse(root, mats, colliders, obstacles);
    buildPicketFence(root, mats, obstacles);
    buildParkingLot(root, mats, colliders, obstacles);
    buildAccessRoad(root, mats);
    buildJunctionSign(root, mats);

    // Register the gravel trail as a solid walkable surface matching the top
    // of the ribbon mesh, and classify its footprint as gravel. The provider is
    // persistent so rebuildSurfacePatches does not drop it later in world boot.
    if (CC.registerSurfaceProvider && !CC._lighthouseTrailProviderRegistered) {
      CC._lighthouseTrailProviderRegistered = true;
      CC.registerSurfaceProvider(lighthouseTrailHeightAt, true);
    }
    CC.lighthouseTrailKindAt = lighthouseTrailKindAt;
    CC.lighthouseTrailHeightAt = lighthouseTrailHeightAt;
    if (!CC._lighthouseTrailSurfaceWrapped) {
      CC._lighthouseTrailSurfaceWrapped = true;
      var prevSurfaceAt = CC.surfaceAt;
      CC.surfaceAt = function (x, z) {
        if (lighthouseTrailKindAt(x, z)) return 'gravel';
        return prevSurfaceAt ? prevSurfaceAt.call(CC, x, z) : 'grass';
      };
    }

    scene.add(root);
    root.updateMatrixWorld(true);

    lighthouse.lensGroup.traverse(function (o) {
      if (o.isMesh) o.userData.dynamic = true;
    });
    // Keep the landmark's static batches exempt from StaticBatcher's 280-560 m
    // distance cull so the tower never vanishes from the skyline at range.
    root.traverse(function (o) {
      if (o.isMesh) o.userData.alwaysVisible = true;
    });

    var targetNight = 0;
    var currentNight = 0;
    var initialized = false;
    var NIGHT_SPOT_INTENSITY = 78;
    var DAY_SPOT_INTENSITY = 0;

    function applyNight(n) {
      lighthouse.spotLight.intensity = DAY_SPOT_INTENSITY + (NIGHT_SPOT_INTENSITY - DAY_SPOT_INTENSITY) * n;
      lighthouse.beamMat.opacity = 0.012 + 0.24 * n;
      lighthouse.lensMat.emissiveIntensity = 0.2 + 1.55 * n;
      lighthouse.glassMat.emissiveIntensity = 0.06 + 0.9 * n;
      lighthouse.lampMat.color.setRGB(
        0.58 + 0.42 * n,
        0.50 + 0.46 * n,
        0.32 + 0.46 * n
      );
      mats.M.window.emissiveIntensity = 0.16 + 1.95 * n;
      mats.M.porchBulb.color.setRGB(0.34 + 0.66 * n, 0.27 + 0.66 * n, 0.16 + 0.45 * n);
      if (keeper && keeper.porchGlowMat) keeper.porchGlowMat.opacity = 0.02 + 0.34 * n;
    }

    var ownObstacles = obstacles.filter(function (o) {
      return o && /^(lighthouse|wheel_stop|lighthouse_bollard|lighthouse_fence)$/.test(o.type || '');
    });
    var api = {
      group: root,
      colliders: colliders,
      obstacles: ownObstacles,
      cleanup: cleanup,
      site: SITE,
      lensGroup: lighthouse.lensGroup,
      spotLight: lighthouse.spotLight,
      beams: lighthouse.beamMeshes,
      beamLength: lighthouse.beamLength,
      beamRadius: lighthouse.beamRadius,
      get nightFactor() { return currentNight; },
      setNightMode: function (isNight, smooth) {
        if (typeof isNight === 'number' && isFinite(isNight)) targetNight = clamp(isNight, 0, 1);
        else targetNight = isNight ? 1 : 0;
        // Direct callers get an immediate state change; the main game loop
        // passes smooth=true so the floodlight ramps up at dusk / dims at dawn.
        if (!smooth) {
          currentNight = targetNight;
          initialized = true;
          applyNight(currentNight);
        }
      },
      update: function (delta) {
        var dt = (typeof delta === 'number' && isFinite(delta)) ? delta : 0;
        lighthouse.lensGroup.rotation.y += dt * 0.85;
        if (!initialized || dt <= 0) {
          currentNight = targetNight;
          initialized = true;
        } else {
          var k = Math.min(1, dt * 4.5);
          currentNight += (targetNight - currentNight) * k;
          if (Math.abs(targetNight - currentNight) < 0.002) currentNight = targetNight;
        }
        applyNight(currentNight);
      }
    };

    var initialNight = !!(CC.Weather && typeof CC.Weather.night === 'number' && CC.Weather.night > 0.45);
    api.setNightMode(initialNight);
    api.update(0);
    return api;
  }
  CC.createLighthouseComplex = createLighthouseComplex;
  window.createLighthouseComplex = createLighthouseComplex;

  function buildLighthouseComplex(scene) {
    if (CC.LighthouseComplex) return CC.LighthouseComplex;
    if (!CC._lighthousePrepared) prepareLighthouseComplex();
    registerLighthouseRoadDef();
    var cleanup = cleanupLighthouseScenery(scene);
    var controller = createLighthouseComplex(scene, { cleanup: cleanup });
    CC.LighthouseComplex = controller;
    if (CC.World) CC.World.lighthouseColliders = controller.colliders;
    if (window.console && console.info) {
      console.info('[Lighthouse] built Cape Hatteras complex at (-298, 361); 12 m clear zone active (' +
        (cleanup.trees + cleanup.rocks + cleanup.queued) + ' residual trees/rocks removed)');
    }
    return controller;
  }
  CC.buildLighthouseComplex = buildLighthouseComplex;
})();
