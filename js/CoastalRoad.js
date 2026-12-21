/* Coastal Cruise - raised coastal causeways from map-editor roads (PSX).
 *
 * Any long road drawn in the map editor that runs over water (or is named
 * Coastal/Causeway) is detected at boot (detectCausewayRoads), graded into
 * the terrain by NortheastExpansion.prepare (causewayProfileSamples), and
 * rebuilt here as a raised causeway:
 * buildCausewayFromSamples(scene, samples, getTerrainHeight).
 * Level cross-section spline ribbon, terrain cut/fill grading, instanced
 * concrete pylons, riprap boulders, jersey barriers, sodium streetlights
 * with light pools, and corridor purge of trees/rocks/props.
 */
(function () {
  'use strict';
  var CC = (window.CC = window.CC || {});

  var DECK_W = 9;

  function mulberry(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function canvasTex(w, h, draw) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function psxify(mat) {
    mat.onBeforeCompile = function (shader) {
      shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>',
        'vec4 mvPosition = vec4( transformed, 1.0 );\n' +
        '#ifdef USE_INSTANCING\n' +
        'mvPosition = instanceMatrix * mvPosition;\n' +
        '#endif\n' +
        'mvPosition = modelViewMatrix * mvPosition;\n' +
        'gl_Position = projectionMatrix * mvPosition;\n' +
        'gl_Position.xy = floor( gl_Position.xy / gl_Position.w * 150.0 ) / 150.0 * gl_Position.w;\n');
    };
    mat.customProgramCacheKey = function () { return 'psx-snap'; };
    return mat;
  }

  // Gravel surface: tan-grey stone grain, worn solid YELLOW shoulder
  // lines inset from both edges (canvas X = across, Y = along road).
  // No centreline paint: the yellow belongs on the shoulders, following
  // the deck curve (ribbon UVs) at every bend.
  function asphaltTexture() {
    return canvasTex(256, 256, function (g, w, h) {
      var r = mulberry(7331);
      g.fillStyle = '#857a68'; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 2200; i++) {
        var v = 96 + Math.floor(r() * 72);
        var warm = Math.floor(r() * 18);
        g.fillStyle = 'rgb(' + (v + warm) + ',' + (v + Math.floor(warm * 0.7)) + ',' + (v - 6) + ')';
        var sz = r() < 0.25 ? 4 : 2;
        g.fillRect(Math.floor(r() * w), Math.floor(r() * h), sz, sz);
      }
      // Packed tyre tracks.
      g.fillStyle = 'rgba(66,60,50,0.35)';
      g.fillRect(56, 0, 36, h);
      g.fillRect(164, 0, 36, h);
      // Solid yellow shoulder lines, inset ~1.1 m from each deck edge
      // (just inside the jersey barriers), following the ribbon curve.
      g.fillStyle = 'rgba(216,168,56,0.95)';
      g.fillRect(20, 0, 9, h);
      g.fillRect(227, 0, 9, h);
      // Wear speckle back over the paint.
      for (var j = 0; j < 500; j++) {
        var v2 = 90 + Math.floor(r() * 70);
        g.fillStyle = 'rgba(' + v2 + ',' + v2 + ',' + (v2 - 6) + ',0.35)';
        g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 3, 3);
      }
    });
  }

  // Plain gravel (speckle + tyre tracks, NO painted lines) for embankment
  // skirts and verges, so no line paint ever shows on vertical faces.
  function gravelTexture() {
    return canvasTex(256, 256, function (g, w, h) {
      var r = mulberry(7332);
      g.fillStyle = '#9a8b72'; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 2600; i++) {
        var v = 110 + Math.floor(r() * 80);
        var warm = Math.floor(r() * 20);
        g.fillStyle = 'rgb(' + (v + warm) + ',' + (v + Math.floor(warm * 0.7)) + ',' + (v - 6) + ')';
        var sz = r() < 0.25 ? 4 : 2;
        g.fillRect(Math.floor(r() * w), Math.floor(r() * h), sz, sz);
      }
      g.fillStyle = 'rgba(80,70,54,0.28)';
      g.fillRect(56, 0, 36, h);
      g.fillRect(164, 0, 36, h);
    });
  }

  function concreteTexture() {
    return canvasTex(64, 64, function (g, w, h) {
      var r = mulberry(515);
      g.fillStyle = '#9a968c'; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 320; i++) {
        var v = 118 + Math.floor(r() * 62);
        g.fillStyle = 'rgb(' + v + ',' + v + ',' + (v - 8) + ')';
        g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 2, 2);
      }
      g.fillStyle = 'rgba(110,100,84,0.4)';
      for (var j = 0; j < 8; j++) g.fillRect(Math.floor(r() * w), h - 12 - Math.floor(r() * 10), 4, 8);
    });
  }

  function rockTexture() {
    return canvasTex(64, 64, function (g, w, h) {
      var r = mulberry(911);
      g.fillStyle = '#5d6066'; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 260; i++) {
        var v = 70 + Math.floor(r() * 60);
        g.fillStyle = 'rgb(' + v + ',' + (v + 3) + ',' + (v + 7) + ')';
        g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 3, 3);
      }
      // Wet barnacle/salt staining toward the bottom.
      for (var j = 0; j < 90; j++) {
        g.fillStyle = 'rgba(196,200,196,' + (0.15 + r() * 0.3).toFixed(2) + ')';
        g.fillRect(Math.floor(r() * w), h - 4 - Math.floor(r() * 22), 2, 2);
      }
    });
  }

  function glowTexture() {
    return canvasTex(64, 64, function (g, w, h) {
      var grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
      grad.addColorStop(0, 'rgba(255,240,205,1)');
      grad.addColorStop(0.4, 'rgba(255,205,120,0.55)');
      grad.addColorStop(1, 'rgba(255,180,90,0)');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
    });
  }

  function poolTexture() {
    return canvasTex(64, 128, function (g, w, h) {
      var grad = g.createRadialGradient(32, 64, 4, 32, 64, 60);
      grad.addColorStop(0, 'rgba(255,205,130,0.85)');
      grad.addColorStop(0.6, 'rgba(255,190,110,0.35)');
      grad.addColorStop(1, 'rgba(255,180,100,0)');
      g.fillStyle = grad;
      g.save();
      g.translate(32, 64); g.scale(1, 2); g.translate(-32, -64);
      g.fillRect(0, 0, w, h);
      g.restore();
    });
  }

  /* Graded centreline samples for an arbitrary drawn road polyline.
     The road stays DOWN at the terrain groundplane (no raised envelope,
     no embankment wall): profile = smoothed natural ground, grade-
     clamped to ~12% until converged (endpoints stay fixed). */
  function causewayProfileSamples(points, getH) {
    var pts = (points || []).map(function (p) {
      return Array.isArray(p) ? { x: p[0], z: p[1] } : { x: p.x, z: p.z };
    }).filter(function (p) { return isFinite(p.x) && isFinite(p.z); });
    if (pts.length < 2) return [];
    // Linear arc-length resample of the drawn polyline (NOT Catmull-Rom):
    // the deck centreline must coincide with the editor road the player
    // drew, which buildRoads/sampleRoad treat as straight segments.
    var spaced = [];
    var total = 0;
    for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    if (!(total > 20)) return [];
    var segIdx = 1, segAcc = 0;
    var segLenAt = function (i) { return Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); };
    for (let s = 0; s <= total; s += 6) {
      while (segIdx < pts.length - 1 && segAcc + segLenAt(segIdx) < s) segAcc += segLenAt(segIdx++);
      var sl2 = segLenAt(segIdx) || 1;
      var tt2 = Math.max(0, Math.min(1, (s - segAcc) / sl2));
      spaced.push({
        x: pts[segIdx - 1].x + (pts[segIdx].x - pts[segIdx - 1].x) * tt2,
        z: pts[segIdx - 1].z + (pts[segIdx].z - pts[segIdx - 1].z) * tt2
      });
    }
    if (spaced.length < 2 || Math.hypot(spaced[spaced.length - 1].x - pts[pts.length - 1].x, spaced[spaced.length - 1].z - pts[pts.length - 1].z) > 3) {
      spaced.push({ x: pts[pts.length - 1].x, z: pts[pts.length - 1].z });
    }
    var samples = spaced.map(function (p) {
      return { x: p.x, z: p.z, y: getH(p.x, p.z) + 0.3 };
    });
    if (samples.length > 1) {
      samples[0].y = getH(pts[0].x, pts[0].z) + 0.3;
      samples[samples.length - 1].y = getH(pts[pts.length - 1].x, pts[pts.length - 1].z) + 0.3;
      var endY = samples[samples.length - 1].y, startY = samples[0].y;
      for (var pass = 0; pass < 3; pass++) {
        for (let i = 1; i < samples.length - 1; i++) {
          samples[i].y = (samples[i - 1].y + samples[i].y * 2 + samples[i + 1].y) / 4;
        }
      }
      for (let iter = 0; iter < 500; iter++) {
        let viol = 0;
        for (let i = 1; i < samples.length - 1; i++) {
          const dSeg = Math.hypot(samples[i].x - samples[i - 1].x, samples[i].z - samples[i - 1].z);
          const maxStep = Math.max(0.5, dSeg * 0.12);
          const dy = samples[i].y - samples[i - 1].y;
          if (dy > maxStep) { samples[i].y = samples[i - 1].y + maxStep; viol = Math.max(viol, dy - maxStep); }
          else if (dy < -maxStep) { samples[i].y = samples[i - 1].y - maxStep; viol = Math.max(viol, -maxStep - dy); }
        }
        for (let i = samples.length - 2; i >= 1; i--) {
          const dSeg2 = Math.hypot(samples[i + 1].x - samples[i].x, samples[i + 1].z - samples[i].z);
          const maxStep2 = Math.max(0.5, dSeg2 * 0.12);
          const dy2 = samples[i + 1].y - samples[i].y;
          if (dy2 > maxStep2) { samples[i].y = samples[i + 1].y - maxStep2; viol = Math.max(viol, dy2 - maxStep2); }
          else if (dy2 < -maxStep2) { samples[i].y = samples[i + 1].y + maxStep2; viol = Math.max(viol, -maxStep2 - dy2); }
        }
        const dLast = Math.hypot(samples[samples.length - 1].x - samples[samples.length - 2].x,
          samples[samples.length - 1].z - samples[samples.length - 2].z);
        viol = Math.max(viol,
          Math.abs(samples[samples.length - 1].y - samples[samples.length - 2].y) - Math.max(0.5, dLast * 0.12));
        if (viol < 1e-9) break;
      }
      samples[0].y = startY;
      samples[samples.length - 1].y = endY;
    }
    return samples;
  }

  /* Roads drawn in the map editor that should become raised causeways:
     named Coastal/Causeway, or any long paved road whose sampled
     points lie over water for at least ~35% of its length. */
  function detectCausewayRoads(roadDefs, isWaterFn) {
    var out = [];
    (roadDefs || []).forEach(function (def) {
      if (!def || !def.points || def.points.length < 2 || def.closed) return;
      // Bridge crossings are declared as fixed spans with their own deck,
      // ramps and rails: never grade them into low causeway profiles.
      if (def.noCauseway || /bridge/i.test(def.name || '')) return;
      var named = /coast|causeway/i.test(def.name || '');
      if (!named && def.type && def.type !== 'paved') return;
      var pts = def.points.map(function (p) {
        return Array.isArray(p) ? { x: p[0], z: p[1] } : { x: p.x, z: p.z };
      });
      var len = 0;
      for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      if (!named && len < 150) return;
      if (!named && isWaterFn) {
        var wet = 0, nearWet = 0, tot = 0;
        for (let i = 1; i < pts.length; i++) {
          var segLen = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
          var steps = Math.max(1, Math.round(segLen / 10));
          for (let sIdx = 0; sIdx < steps; sIdx++) {
            var tt = sIdx / steps;
            var sx = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * tt;
            var sz = pts[i - 1].z + (pts[i].z - pts[i - 1].z) * tt;
            tot++;
            if (isWaterFn(sx, sz)) wet++;
            if (isWaterFn(sx, sz) || isWaterFn(sx + 30, sz) || isWaterFn(sx - 30, sz) ||
                isWaterFn(sx, sz + 30) || isWaterFn(sx, sz - 30)) nearWet++;
          }
        }
        var overWater = tot && wet / tot >= 0.35;
        // Shore-hugging: long road staying within 30 m of water (the NE
        // coastal road runs 12-30 m inland of the shoreline).
        var shoreHugging = len >= 300 && tot && nearWet / tot >= 0.6;
        if (!overWater && !shoreHugging) return;
      }
      out.push(def);
    });
    return out;
  }

  function buildCausewayFromSamples(scene, samples, getTerrainHeight, roadWidth) {
    var rand = mulberry(90260);
    var group = new THREE.Group();
    group.name = 'USER_CAUSEWAY';
    scene.add(group);

    if (!samples || samples.length < 2) return null;
    // Fillet the sample polyline (radius ~ deck half-width) so the deck and
    // its painted shoulder lines sweep around bends instead of folding over
    // themselves at kinks, then resample the filleted path at ~1.8 m. The
    // fillet stays close to the drawn road and the collision/collider
    // stations follow the same smoothed centreline.
    var hwFillet = Math.max(3.5, Math.min(7, (roadWidth || DECK_W) / 2));
    var fillet = [];
    var filletR = hwFillet * 1.5;
    for (var fi = 0; fi < samples.length; fi++) {
      if (fi === 0 || fi === samples.length - 1) { fillet.push(samples[fi]); continue; }
      var fa = samples[fi - 1], fb = samples[fi], fc = samples[fi + 1];
      var f1x = fb.x - fa.x, f1z = fb.z - fa.z, fl1 = Math.hypot(f1x, f1z);
      var f2x = fc.x - fb.x, f2z = fc.z - fb.z, fl2 = Math.hypot(f2x, f2z);
      if (fl1 < 1e-6 || fl2 < 1e-6) { fillet.push(fb); continue; }
      f1x /= fl1; f1z /= fl1; f2x /= fl2; f2z /= fl2;
      var fturn = Math.acos(Math.max(-1, Math.min(1, f1x * f2x + f1z * f2z)));
      if (fturn < 0.12) { fillet.push(fb); continue; }
      var ftan = Math.tan(fturn / 2);
      var ftrim = Math.min(filletR * ftan, fl1 * 0.45, fl2 * 0.45);
      var fR = ftrim / ftan;
      // Circular arc tangent to both legs: centre on the interior bisector.
      var fbx = -f1x + f2x, fbz = -f1z + f2z;
      var fbl = Math.hypot(fbx, fbz) || 1;
      fbx /= fbl; fbz /= fbl;
      var fcd = fR / Math.cos(fturn / 2);
      var fcx = fb.x + fbx * fcd, fcz = fb.z + fbz * fcd;
      var fix = fb.x - f1x * ftrim, fiz = fb.z - f1z * ftrim;
      var fox = fb.x + f2x * ftrim, foz = fb.z + f2z * ftrim;
      var fa0 = Math.atan2(fiz - fcz, fix - fcx);
      var fa1 = Math.atan2(foz - fcz, fox - fcx);
      var fda = fa1 - fa0;
      while (fda > Math.PI) fda -= Math.PI * 2;
      while (fda < -Math.PI) fda += Math.PI * 2;
      var fyi = fb.y + (fa.y - fb.y) * (ftrim / fl1);
      var fyo = fb.y + (fc.y - fb.y) * (ftrim / fl2);
      for (var fk = 0; fk <= 6; fk++) {
        var ft = fk / 6, fang = fa0 + fda * ft;
        fillet.push({
          x: fcx + fR * Math.cos(fang),
          y: fyi + (fyo - fyi) * ft,
          z: fcz + fR * Math.sin(fang)
        });
      }
    }
    var fcum = [0];
    for (var fci = 1; fci < fillet.length; fci++) {
      fcum.push(fcum[fci - 1] + Math.hypot(fillet[fci].x - fillet[fci - 1].x, fillet[fci].z - fillet[fci - 1].z));
    }
    var totalLen = fcum[fcum.length - 1];
    var nPts = Math.max(2, Math.round(totalLen / 1.8));
    var spaced = [];
    var fseg = 1;
    for (var fsi = 0; fsi <= nPts; fsi++) {
      var ftarget = totalLen * fsi / nPts;
      while (fseg < fillet.length - 1 && fcum[fseg] < ftarget) fseg++;
      var fsa = fillet[fseg - 1], fsb = fillet[fseg];
      var fsLen = (fcum[fseg] - fcum[fseg - 1]) || 1;
      var ftt = Math.max(0, Math.min(1, (ftarget - fcum[fseg - 1]) / fsLen));
      spaced.push(new THREE.Vector3(
        fsa.x + (fsb.x - fsa.x) * ftt,
        fsa.y + (fsb.y - fsa.y) * ftt,
        fsa.z + (fsb.z - fsa.z) * ftt));
    }
    var profY = function (t) {
      var f = Math.max(0, Math.min(spaced.length - 1, t * (spaced.length - 1)));
      var i = Math.floor(f), frac = f - i;
      var a = spaced[i], b = spaced[Math.min(spaced.length - 1, i + 1)];
      return a.y + (b.y - a.y) * frac;
    };
    var tangentAt = function (i) {
      var a = spaced[Math.max(0, i - 1)], b = spaced[Math.min(spaced.length - 1, i + 1)];
      var dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
      return { x: dx / l, z: dz / l };
    };
    var hw = Math.max(3.5, Math.min(7, (roadWidth || DECK_W) / 2));
    // Spatial hash of deck centreline stations. Every caller only needs the
    // boolean "within CORR of the road", so a 3x3 cell lookup replaces the
    // old O(items * stations) distance scan while testing the exact same
    // squared radius.
    var CORR = hw + 4;
    var corr2 = CORR * CORR;
    var roadGrid = new Map();
    var gridCell = Math.max(4, CORR);
    for (var gi = 0; gi < spaced.length; gi++) {
      var gsp = spaced[gi];
      var gkey = Math.floor(gsp.x / gridCell) + ',' + Math.floor(gsp.z / gridCell);
      var garr = roadGrid.get(gkey);
      if (!garr) { garr = []; roadGrid.set(gkey, garr); }
      garr.push(gsp);
    }
    var nearRoad = function (x, z) {
      var cx = Math.floor(x / gridCell), cz = Math.floor(z / gridCell);
      for (var gx = cx - 1; gx <= cx + 1; gx++) {
        for (var gz = cz - 1; gz <= cz + 1; gz++) {
          var arr = roadGrid.get(gx + ',' + gz);
          if (!arr) continue;
          for (var k = 0; k < arr.length; k++) {
            var p = arr[k];
            var dx = x - p.x, dz = z - p.z;
            if (dx * dx + dz * dz < corr2) return true;
          }
        }
      }
      return false;
    };

    /* ----- corridor purge: trees/rocks/props off the deck + shoulder ----- */
    var cleared = 0;
    [CC.AssetVegetation, CC.AssetRocks].forEach(function (sys) {
      if (!sys || !sys.queues) return;
      Object.keys(sys.queues).forEach(function (name) {
        var q = sys.queues[name];
        var kept = q.filter(function (it) { return !nearRoad(it.x, it.z); });
        cleared += q.length - kept.length;
        sys.queues[name] = kept;
      });
    });
    if (CC.World && CC.World.obstacles) {
      var before = CC.World.obstacles.length;
      CC.World.obstacles = CC.World.obstacles.filter(function (o) {
        if (!/tree|rock|boulder|pine|oak|birch|palm|bush/i.test(o.type || '')) return true;
        return !nearRoad(o.x, o.z);
      });
      cleared += before - CC.World.obstacles.length;
    }
    // Zero out any already-instanced foliage/prop instances in the corridor.
    var zeroM = new THREE.Matrix4().compose(
      new THREE.Vector3(0, -100, 0), new THREE.Quaternion(), new THREE.Vector3(0, 0, 0));
    var tmpV = new THREE.Vector3();
    scene.traverse(function (o) {
      if (!o.isInstancedMesh) return;
      var changed = false;
      var arr = o.instanceMatrix.array;
      for (let i = 0; i < o.count; i++) {
        tmpV.set(arr[i * 16 + 12], arr[i * 16 + 13], arr[i * 16 + 14]);
        tmpV.applyMatrix4(o.matrixWorld);
        if (nearRoad(tmpV.x, tmpV.z)) {
          arr.set(zeroM.elements, i * 16);
          changed = true; cleared++;
        }
      }
      if (changed) o.instanceMatrix.needsUpdate = true;
    });

    /* Per-vertex edge scale: on tight curves the inner offset edge folds
       over itself (bowtie/triangular loops in the painted edge/centre
       lines). Narrow the deck symmetrically where the curvature radius
       approaches the half-width so the lines stay clean curves. */
    var edgeScale = [];
    var segSpan = totalLen / Math.max(1, spaced.length - 1);
    for (let i = 0; i < spaced.length; i++) {
      var ei0 = Math.max(0, i - 2), ei1 = Math.min(spaced.length - 1, i + 2);
      var eta = tangentAt(ei0), etb = tangentAt(ei1);
      var ecross = eta.x * etb.z - eta.z * etb.x;
      var edot = eta.x * etb.x + eta.z * etb.z;
      var eang = Math.atan2(Math.abs(ecross), edot);
      var espanLen = Math.max(0.5, (ei1 - ei0) * segSpan);
      var eradius = eang > 1e-4 ? espanLen / eang : 1e9;
      edgeScale.push(Math.max(0.3, Math.min(1, (eradius - 2) / hw)));
    }
    edgeScale = edgeScale.map(function (_, i) {
      var m = 1;
      for (let k = -2; k <= 2; k++) {
        var ej = Math.max(0, Math.min(edgeScale.length - 1, i + k));
        m = Math.min(m, edgeScale[ej]);
      }
      return m;
    });

    /* ----- deck ribbon (level cross-section) ----- */
    var asphaltMat = psxify(new THREE.MeshLambertMaterial({
      map: asphaltTexture(), flatShading: true
    }));
    asphaltMat.polygonOffset = true;
    asphaltMat.polygonOffsetFactor = -2;
    asphaltMat.polygonOffsetUnits = -2;
    var verts = [], uvs = [], indices = [];
    var arc = 0;
    for (let i = 0; i < spaced.length; i++) {
      var p = spaced[i];
      var y = profY(i / (spaced.length - 1)) + 0.07;
      var tg = tangentAt(i);
      var px = -tg.z, pz = tg.x;
      if (i > 0) arc += spaced[i].distanceTo(spaced[i - 1]);
      var ew = hw * edgeScale[i];
      verts.push(p.x + px * ew, y, p.z + pz * ew);
      verts.push(p.x - px * ew, y, p.z - pz * ew);
      uvs.push(0, arc / 8, 1, arc / 8);
      if (i < spaced.length - 1) {
        var a = i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    var deckGeo = new THREE.BufferGeometry();
    deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    deckGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    deckGeo.setIndex(indices);
    deckGeo.computeVertexNormals();
    var deck = new THREE.Mesh(deckGeo, asphaltMat);
    deck.receiveShadow = true;
    deck.renderOrder = 2;
    group.add(deck);

    /* ----- embankment skirts to natural ground: wide gravel aprons that
       bury the painted asphalt margins of the terrain canvas beside the
       deck (9 m out each side, gravel texture, no asphalt) ----- */
    var skirtMat = psxify(new THREE.MeshLambertMaterial({ map: gravelTexture(), color: 0xf5ead2, flatShading: true, side: THREE.DoubleSide }));
    [-1, 1].forEach(function (side) {
      var sv = [], si = [], suv = [];
      for (let i = 0; i < spaced.length; i++) {
        var p2 = spaced[i];
        var y2 = profY(i / (spaced.length - 1)) + 0.04;
        var tg2 = tangentAt(i);
        var px2 = -tg2.z * side, pz2 = tg2.x * side;
        var ew2 = hw * edgeScale[i];
        var ex = p2.x + px2 * ew2, ez = p2.z + pz2 * ew2;
        // Clamp the apron width by the local curve radius so the inner side
        // of the skirt never folds over itself at bends.
        var tp = tangentAt(Math.max(0, i - 2)), tn = tangentAt(Math.min(spaced.length - 1, i + 2));
        var angS = Math.acos(Math.max(-1, Math.min(1, tp.x * tn.x + tp.z * tn.z)));
        var eradS = angS > 1e-4 ? (4 * segSpan) / angS : 1e9;
        var roomS = Math.max(0.5, eradS - ew2);
        var skirtW = Math.min(9, roomS * 0.72);
        var bx = p2.x + px2 * (ew2 + skirtW), bz = p2.z + pz2 * (ew2 + skirtW);
        sv.push(ex, y2, ez);
        sv.push(bx, getTerrainHeight(bx, bz) - 0.3, bz);
        var arc2 = i * segSpan;
        suv.push(0, arc2 / 8, 1, arc2 / 8);
        if (i < spaced.length - 1) {
          var a2 = i * 2;
          if (side > 0) si.push(a2, a2 + 1, a2 + 2, a2 + 1, a2 + 3, a2 + 2);
          else si.push(a2, a2 + 2, a2 + 1, a2 + 1, a2 + 2, a2 + 3);
        }
      }
      var sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.Float32BufferAttribute(sv, 3));
      sg.setAttribute('uv', new THREE.Float32BufferAttribute(suv, 2));
      sg.setIndex(si);
      sg.computeVertexNormals();
      var sm = new THREE.Mesh(sg, skirtMat);
      sm.receiveShadow = true;
      group.add(sm);
    });

    var concMat = psxify(new THREE.MeshLambertMaterial({ map: concreteTexture(), flatShading: true }));
    var dummy = new THREE.Object3D();
    var colliders = [];

    /* ----- concrete pylons (instanced pairs + pile caps) ----- */
    var pileMats = [], capMats = [];
    var pierStep = Math.max(4, Math.round(14 / 1.8));
    for (let i = 0; i < spaced.length; i += pierStep) {
      var pp = spaced[i];
      var py = profY(i / (spaced.length - 1));
      var tg3 = tangentAt(i);
      var px3 = -tg3.z, pz3 = tg3.x;
      var anyPile = false;
      [-3.1, 3.1].forEach(function (off) {
        var gx3 = pp.x + px3 * off, gz3 = pp.z + pz3 * off;
        var ground = getTerrainHeight(gx3, gz3);
        var topY3 = py - 0.5;
        var hgt = topY3 - (ground - 2);
        if (hgt < 2.5) return;
        anyPile = true;
        dummy.position.set(gx3, ground - 2 + hgt / 2, gz3);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, hgt, 1);
        dummy.updateMatrix();
        pileMats.push(dummy.matrix.clone());
        dummy.scale.set(1, 1, 1);
        colliders.push({ x: gx3, z: gz3, r: 1.6, y: ground });
      });
      if (anyPile) {
        dummy.position.set(pp.x, py - 1.05, pp.z);
        dummy.rotation.set(0, Math.atan2(px3, pz3), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        capMats.push(dummy.matrix.clone());
      }
    }
    if (pileMats.length) {
      var pileMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.15, 1.45, 1, 10), concMat, pileMats.length);
      pileMats.forEach(function (m, i) { pileMesh.setMatrixAt(i, m); });
      pileMesh.castShadow = true;
      group.add(pileMesh);
    }
    if (capMats.length) {
      var capMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 0.9, 9.4), concMat, capMats.length);
      capMats.forEach(function (m, i) { capMesh.setMatrixAt(i, m); });
      capMesh.castShadow = true;
      group.add(capMesh);
    }

    /* ----- riprap boulders at pylon bases, curve, and ramp-down ----- */
    var rockMat = psxify(new THREE.MeshLambertMaterial({ map: rockTexture(), flatShading: true }));
    var rockMats = [];
    // Sparse riprap: a single boulder roughly every 55 m, alternating sides.
    // The old loop dropped ~760 boulders (a rock every 2-4 m) along the whole
    // causeway; keep only a scattered few for the coastal look.
    var rockStep = Math.max(12, Math.round(55 / 1.8));
    for (let i = rockStep; i < spaced.length - rockStep; i += rockStep) {
      var rp = spaced[i];
      var tg4 = tangentAt(i);
      var px4 = -tg4.z, pz4 = tg4.x;
      var side4 = ((i / rockStep) % 2 === 0) ? 1 : -1;
      var bs = 0.9 + rand() * 1.8;
      // Keep the whole boulder (not just its centre) off the deck and
      // shoulder: place it at least radius + 1.2 m outside the road edge.
      var off4 = hw + bs + 1.2 + rand() * 2.8;
      var along4 = (rand() - 0.5) * 3.0;
      var bxp = rp.x + px4 * side4 * off4 + tg4.x * along4;
      var bzp = rp.z + pz4 * side4 * off4 + tg4.z * along4;
      dummy.position.set(bxp, getTerrainHeight(bxp, bzp) + bs * 0.25, bzp);
      dummy.rotation.set(rand() * 0.7, rand() * Math.PI * 2, rand() * 0.7);
      dummy.scale.set(bs, bs * 0.72, bs);
      dummy.updateMatrix();
      rockMats.push(dummy.matrix.clone());
    }
    var rockMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), rockMat, rockMats.length);
    var rockCol = new THREE.Color();
    rockMats.forEach(function (m, i) {
      rockMesh.setMatrixAt(i, m);
      rockCol.setHSL(0.08, 0.08 + rand() * 0.08, 0.32 + rand() * 0.2);
      rockMesh.setColorAt(i, rockCol);
    });
    rockMesh.castShadow = true;
    group.add(rockMesh);

    /* ----- jersey barriers (instanced prism segments, both shoulders) ----- */
    var profile = new THREE.Shape();
    profile.moveTo(-0.32, 0); profile.lineTo(0.32, 0); profile.lineTo(0.26, 0.32);
    profile.lineTo(0.13, 0.55); profile.lineTo(0.13, 0.85); profile.lineTo(-0.13, 0.85);
    profile.lineTo(-0.13, 0.55); profile.lineTo(-0.26, 0.32); profile.closePath();
    var jerseyGeo = new THREE.ExtrudeGeometry(profile, { depth: 1, bevelEnabled: false });
    jerseyGeo.translate(0, 0, -0.5);
    var barrierOff = hw - 0.35;
    var barrierMats = [];
    // No jersey barriers at fixed bridge mouths: the bridge's own rails
    // take over there (the harbor bridge deck joins at the causeway start).
    var fixedSpans = (CC.bridgeSegments || []).filter(function (s) { return s.fixed; });
    var nearBridgeMouth = function (x, z) {
      for (var fi = 0; fi < fixedSpans.length; fi++) {
        var fs = fixedSpans[fi];
        var efx = fs.bx - fs.ax, efz = fs.bz - fs.az;
        var el2 = efx * efx + efz * efz || 1e-6;
        var et5 = ((x - fs.ax) * efx + (z - fs.az) * efz) / el2;
        et5 = Math.max(0, Math.min(1, et5));
        var edx5 = x - (fs.ax + efx * et5), edz5 = z - (fs.az + efz * et5);
        if (edx5 * edx5 + edz5 * edz5 < 26 * 26) return true;
      }
      return false;
    };
    // Jersey barriers ONLY on curves (turn angle over +/-2 stations
    // above ~0.1 rad, i.e. radius under ~70 m); straights run open.
    for (let i = 0; i < spaced.length - 1; i++) {
      var bta5 = tangentAt(Math.max(0, i - 2));
      var btb5 = tangentAt(Math.min(spaced.length - 1, i + 2));
      var bang5 = Math.atan2(Math.abs(bta5.x * btb5.z - bta5.z * btb5.x), bta5.x * btb5.x + bta5.z * btb5.z);
      if (bang5 < 0.1) continue;
      var bp = spaced[i], bn = spaced[i + 1];
      if (nearBridgeMouth(bp.x, bp.z)) continue;
      var by = profY(i / (spaced.length - 1));
      var byn = profY((i + 1) / (spaced.length - 1));
      var tg5 = tangentAt(i);
      var px5 = -tg5.z, pz5 = tg5.x;
      var barrierOffI = barrierOff * edgeScale[i];
      [-1, 1].forEach(function (side5) {
        var mx5 = (bp.x + bn.x) / 2 + px5 * side5 * barrierOffI;
        var mz5 = (bp.z + bn.z) / 2 + pz5 * side5 * barrierOffI;
        dummy.position.set(mx5, (by + byn) / 2 + 0.07, mz5);
        dummy.lookAt(bn.x + px5 * side5 * barrierOffI, byn + 0.07, bn.z + pz5 * side5 * barrierOffI);
        var segL5 = Math.hypot(bn.x - bp.x, bn.z - bp.z) + 0.05;
        dummy.scale.set(1, 1, segL5);
        dummy.updateMatrix();
        barrierMats.push(dummy.matrix.clone());
        dummy.scale.set(1, 1, 1);
        if (i % 4 === 0) {
          colliders.push({
            x: bp.x + px5 * side5 * barrierOffI, z: bp.z + pz5 * side5 * barrierOffI,
            r: 1.1, y: by
          });
        }
      });
    }
    var barrierMesh = new THREE.InstancedMesh(jerseyGeo, concMat, barrierMats.length);
    barrierMats.forEach(function (m, i) { barrierMesh.setMatrixAt(i, m); });
    barrierMesh.castShadow = true;
    group.add(barrierMesh);

    /* ----- streetlights: instanced poles/arms/heads, glow sprites, light pools ----- */
    var poleMats = [], armMats = [], headMats = [];
    var poolMat = new THREE.MeshBasicMaterial({
      map: poolTexture(), transparent: true, opacity: 0.0,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    var glowTex = glowTexture();
    var lampStep = Math.max(1, Math.round(100 / 1.8));
    var lampRigs = [];
    var isWetAt = function (x, z) {
      return (CC.coast && CC.coast.isWater(x, z)) ||
        (CC.RetroWater && CC.RetroWater.gridSeaAt && CC.RetroWater.gridSeaAt(x, z));
    };
    // Land side at a sample: the side whose far point is dry (so poles sit
    // on land, never in the water), defaulting to +perp when both/neither.
    var landSideAt = function (p, px6, pz6) {
      var wetP = isWetAt(p.x + px6 * (hw + 6), p.z + pz6 * (hw + 6));
      var wetM = isWetAt(p.x - px6 * (hw + 6), p.z - pz6 * (hw + 6));
      if (wetP && !wetM) return -1;
      return 1;
    };
    for (let i = 0; i < spaced.length; i += lampStep) {
      var lp2 = spaced[i];
      var ly2 = profY(i / (spaced.length - 1));
      var tg6 = tangentAt(i);
      var px6 = -tg6.z, pz6 = tg6.x;
      var side6 = landSideAt(lp2, px6, pz6);
      var lx6 = lp2.x + px6 * side6 * (hw + 1.1), lz6 = lp2.z + pz6 * side6 * (hw + 1.1);
      dummy.position.set(lx6, ly2 + 3.4, lz6);
      dummy.rotation.set(0, Math.atan2(tg6.x, tg6.z), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleMats.push(dummy.matrix.clone());
      var armLen = 3.0;
      dummy.position.set(lx6 - px6 * side6 * armLen / 2, ly2 + 6.75, lz6 - pz6 * side6 * armLen / 2);
      dummy.rotation.set(0, Math.atan2(-px6 * side6, -pz6 * side6), 0);
      dummy.updateMatrix();
      armMats.push(dummy.matrix.clone());
      var hx6 = lx6 - px6 * side6 * armLen, hz6 = lz6 - pz6 * side6 * armLen;
      dummy.position.set(hx6, ly2 + 6.7, hz6);
      dummy.rotation.set(0, Math.atan2(tg6.x, tg6.z), 0);
      dummy.updateMatrix();
      headMats.push(dummy.matrix.clone());
      // Light pool decal on the road under the head.
      var pool = new THREE.Mesh(new THREE.PlaneGeometry(7, 12), poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.rotation.z = -Math.atan2(tg6.x, tg6.z);
      pool.position.set(lp2.x - px6 * side6 * 1.5, ly2 + 0.1, lp2.z - pz6 * side6 * 1.5);
      pool.renderOrder = 3;
      group.add(pool);
      var flare = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false
      }));
      flare.scale.set(6, 6, 1);
      flare.position.set(hx6, ly2 + 6.65, hz6);
      group.add(flare);
      lampRigs.push({ flare: flare });
      colliders.push({ x: lx6, z: lz6, r: 0.8, y: ly2 });
    }
    var poleMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.19, 6.8, 7), concMat, poleMats.length);
    poleMats.forEach(function (m, i) { poleMesh.setMatrixAt(i, m); });
    poleMesh.castShadow = true;
    group.add(poleMesh);
    var armMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.16, 3.0), concMat, armMats.length);
    armMats.forEach(function (m, i) { armMesh.setMatrixAt(i, m); });
    group.add(armMesh);
    var lampHeadMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
    var headInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.18, 1.15), lampHeadMat, headMats.length);
    headMats.forEach(function (m, i) { headInst.setMatrixAt(i, m); });
    group.add(headInst);

    /* ----- underground power: green transformer boxes on land side every ~250m ----- */
    // spaced points are ~1.8m apart, so 250m ≈ 139 steps
    var xfmrStep = Math.max(1, Math.round(250 / 1.8));
    var xfmrMats = [];
    for (let i = 4; i < spaced.length; i += xfmrStep) {
      var xp = spaced[i];
      var xy = profY(i / (spaced.length - 1));
      var xtg = tangentAt(i);
      var xpx = -xtg.z, xpz = xtg.x;
      var xSide = landSideAt(xp, xpx, xpz);
      var xx2 = xp.x + xpx * xSide * (hw + 3.0), xz2 = xp.z + xpz * xSide * (hw + 3.0);
      var xgy = getTerrainHeight(xx2, xz2);
      var xyaw = Math.atan2(xtg.x, xtg.z);
      dummy.position.set(xx2, xgy + 0.6, xz2);
      dummy.rotation.set(0, xyaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      xfmrMats.push(dummy.matrix.clone());
      colliders.push({ x: xx2, z: xz2, r: 1.0, y: xy });
    }
    if (xfmrMats.length) {
      var xfmrMat = psxify(new THREE.MeshLambertMaterial({ color: 0x2d5a2d, flatShading: true }));
      var xfmrMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 1.4, 1.4), xfmrMat, xfmrMats.length);
      xfmrMats.forEach(function (m, i) { xfmrMesh.setMatrixAt(i, m); });
      xfmrMesh.castShadow = true;
      group.add(xfmrMesh);
      // Yellow warning plate lying on top of each box (geometry pre-offset
      // so the same instance matrices place it correctly).
      var labelMat = psxify(new THREE.MeshBasicMaterial({ color: 0xffff00 }));
      var labelGeo = new THREE.BoxGeometry(1.2, 0.08, 0.7);
      labelGeo.translate(0, 0.74, 0);
      var labelMesh = new THREE.InstancedMesh(labelGeo, labelMat, xfmrMats.length);
      xfmrMats.forEach(function (m, i) { labelMesh.setMatrixAt(i, m); });
      labelMesh.castShadow = false;
      group.add(labelMesh);
    }

    /* ----- random roadside trash (cans, bags, tyres) ----- */
    var trashRand = mulberry(77031);
    var canMats = [], bagMats = [], tyreMats = [];
    for (let i = 3; i < spaced.length - 3; i += 2) {
      if (trashRand() > 0.38) continue;
      var tp = spaced[i];
      var ttg = tangentAt(i);
      var tpx = -ttg.z, tpz = ttg.x;
      var tSide = trashRand() < 0.5 ? -1 : 1;
      var tOff = hw + 0.9 + trashRand() * 3.2;
      var tx2 = tp.x + tpx * tSide * tOff + (trashRand() - 0.5) * 3;
      var tz2 = tp.z + tpz * tSide * tOff + (trashRand() - 0.5) * 3;
      var tgy = getTerrainHeight(tx2, tz2);
      var roll3 = trashRand();
      if (roll3 < 0.4) {
        dummy.position.set(tx2, tgy + 0.18, tz2);
        dummy.rotation.set(Math.PI / 2 + (trashRand() - 0.5) * 0.7, trashRand() * Math.PI, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        canMats.push(dummy.matrix.clone());
      } else if (roll3 < 0.72) {
        var bs3 = 0.7 + trashRand() * 0.7;
        dummy.position.set(tx2, tgy + bs3 * 0.32, tz2);
        dummy.rotation.set(0, trashRand() * Math.PI * 2, 0);
        dummy.scale.set(bs3, bs3 * 0.65, bs3);
        dummy.updateMatrix();
        bagMats.push(dummy.matrix.clone());
        dummy.scale.set(1, 1, 1);
      } else {
        dummy.position.set(tx2, tgy + 0.22, tz2);
        dummy.rotation.set(Math.PI / 2 + (trashRand() - 0.5) * 0.5, trashRand() * Math.PI, trashRand() * 0.6);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        tyreMats.push(dummy.matrix.clone());
      }
    }
    if (canMats.length) {
      var canMesh = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.16, 0.16, 0.42, 7),
        psxify(new THREE.MeshLambertMaterial({ color: 0xb8bcc0, flatShading: true })), canMats.length);
      canMats.forEach(function (m, i) { canMesh.setMatrixAt(i, m); });
      group.add(canMesh);
    }
    if (bagMats.length) {
      var bagMesh = new THREE.InstancedMesh(
        new THREE.IcosahedronGeometry(0.55, 0),
        psxify(new THREE.MeshLambertMaterial({ color: 0x2c2c30, flatShading: true })), bagMats.length);
      bagMats.forEach(function (m, i) { bagMesh.setMatrixAt(i, m); });
      bagMesh.castShadow = true;
      group.add(bagMesh);
    }
    if (tyreMats.length) {
      var tyreMesh = new THREE.InstancedMesh(
        new THREE.TorusGeometry(0.42, 0.17, 6, 10),
        psxify(new THREE.MeshLambertMaterial({ color: 0x1e2022, flatShading: true })), tyreMats.length);
      tyreMats.forEach(function (m, i) { tyreMesh.setMatrixAt(i, m); });
      tyreMesh.castShadow = true;
      group.add(tyreMesh);
    }

    // Never let the batcher freeze the deck/skirts (instanced parts are
    // already exempt).
    group.traverse(function (o) { o.userData.dynamic = true; });

    if (CC.World && CC.World.obstacles) {
      colliders.forEach(function (c2) {
        CC.World.obstacles.push({ x: c2.x, z: c2.z, r: c2.r, y: c2.y, type: 'coastalBarrier' });
      });
    }

    function getCoastalRoadHeight(x, z) {
      var bd = 1e9, by = null;
      for (let i = 0; i < spaced.length; i++) {
        var d = Math.hypot(x - spaced[i].x, z - spaced[i].z);
        if (d < bd) { bd = d; by = profY(i / (spaced.length - 1)) + 0.07; }
      }
      return bd <= hw + 1 ? by : null;
    }

    function update(delta, elapsedTime) {
      var nightF = (CC.Weather && typeof CC.Weather.night === 'number')
        ? Math.max(0, Math.min(1, CC.Weather.night)) : 0.85;
      poolMat.opacity = 0.55 * nightF;
      var ls = 0.3 + 0.7 * nightF;
      lampHeadMat.color.setRGB(ls, ls * 0.84, ls * 0.55);
      for (let i = 0; i < lampRigs.length; i++) {
        lampRigs[i].flare.material.opacity = 0.75 * nightF;
      }
    }
    update(0, 0);

    return {
      group: group,
      bounds: (function () {
        var mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9;
        samples.forEach(function (p) {
          mnx = Math.min(mnx, p.x); mxx = Math.max(mxx, p.x);
          mnz = Math.min(mnz, p.z); mxz = Math.max(mxz, p.z);
        });
        return { minX: mnx - 8, maxX: mxx + 8, minZ: mnz - 8, maxZ: mxz + 8 };
      })(),
      colliders: colliders,
      cleared: cleared,
      samples: samples,
      getCoastalRoadHeight: getCoastalRoadHeight,
      update: update
    };
  }

  CC.buildCausewayFromSamples = buildCausewayFromSamples;
  CC.causewayProfileSamples = causewayProfileSamples;
  CC.detectCausewayRoads = detectCausewayRoads;
  CC.causewaySkirtTexture = gravelTexture;
})();
