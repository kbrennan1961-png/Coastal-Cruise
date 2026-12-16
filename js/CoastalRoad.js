/* Coastal Cruise - raised coastal causeway (PSX style).
 *
 * buildRaisedCoastalRoad(scene, getTerrainHeight, worldAssets)
 *   Radio-station bridge east end (398,-558) -> south along the east
 *   shoreline past (399,-258) -> gentle curve at (259,373) -> merge with
 *   the existing road at (263,305).
 * Level cross-section spline ribbon (dense CatmullRom sampling), terrain
 * cut/fill grading via coastalRoadSamples() (consumed by
 * NortheastExpansion.prepare so the terrain mesh and height queries agree
 * with the deck), instanced concrete pylons, riprap boulders, jersey
 * barriers, sodium streetlights with light pools, corridor purge of
 * trees/rocks/props, and road-graph registration for traffic.
 */
(function () {
  'use strict';
  var CC = (window.CC = window.CC || {});

  var CTRL = [
    { x: 398, z: -558 }, { x: 408, z: -515 }, { x: 410, z: -455 }, { x: 405, z: -380 },
    { x: 399, z: -258 }, { x: 408, z: -190 }, { x: 415, z: -110 }, { x: 419, z: -20 },
    { x: 417, z: 70 }, { x: 411, z: 155 }, { x: 400, z: 225 }, { x: 368, z: 285 },
    { x: 312, z: 340 }, { x: 259, z: 373 }, { x: 256, z: 338 }, { x: 263, z: 305 }
  ];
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

  function asphaltTexture() {
    return canvasTex(256, 256, function (g, w, h) {
      var r = mulberry(7331);
      g.fillStyle = '#33363b'; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 1600; i++) {
        var v = 44 + Math.floor(r() * 26);
        g.fillStyle = 'rgb(' + v + ',' + (v + 3) + ',' + (v + 6) + ')';
        g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 2, 2);
      }
      g.fillStyle = 'rgba(20,22,25,0.35)';
      g.fillRect(58, 0, 34, h);
      g.fillRect(164, 0, 34, h);
      // Solid white shoulder lines.
      g.fillStyle = 'rgba(236,236,228,0.94)';
      g.fillRect(7, 0, 8, h);
      g.fillRect(241, 0, 8, h);
      // Double-yellow centreline.
      g.fillStyle = 'rgba(216,168,56,0.94)';
      g.fillRect(117, 0, 7, h);
      g.fillRect(132, 0, 7, h);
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

  /* Graded centreline samples from a terrain height function.
     Raised envelope (11.5 m over the flat shore) ramps up from the bridge
     match at the start and back down to the existing road at the end; the
     profile is smoothed and grade-clamped to ~12% until converged. */
  function coastalRoadSamples(getH) {
    var curve = new THREE.CatmullRomCurve3(CTRL.map(function (p) {
      return new THREE.Vector3(p.x, 0, p.z);
    }));
    var total = curve.getLength();
    var n = Math.max(10, Math.round(total / 6));
    var spaced = curve.getSpacedPoints(n);
    var ss = function (a, b, t) {
      var u = Math.max(0, Math.min(1, (t - a) / (b - a)));
      return u * u * (3 - 2 * u);
    };
    var samples = spaced.map(function (p, i) {
      var t = i / (spaced.length - 1);
      var raw = getH(p.x, p.z);
      var raise = 11.5 * ss(0, 0.16, t) * (1 - ss(0.84, 1, t));
      return { x: p.x, z: p.z, y: Math.max(raw + 0.8, raise) };
    });
    if (samples.length > 1) {
      // Start flush with the radio bridge east deck end (its deck top sits
      // ~0.12 above local ground at (398,-558)).
      samples[0].y = getH(CTRL[0].x, CTRL[0].z) + 0.15;
      samples[samples.length - 1].y = getH(CTRL[CTRL.length - 1].x, CTRL[CTRL.length - 1].z) + 0.3;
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
        samples[0].y = startY;
        samples[samples.length - 1].y = endY;
        if (viol < 1e-9) break;
      }
    }
    return samples;
  }

  function buildRaisedCoastalRoad(scene, getTerrainHeight, worldAssets) {
    var rand = mulberry(90260);
    var group = new THREE.Group();
    group.name = 'RAISED_COASTAL_ROAD';
    scene.add(group);

    var samples = (CC.coastalRoadSamplesStored && CC.coastalRoadSamplesStored.length)
      ? CC.coastalRoadSamplesStored
      : coastalRoadSamples(getTerrainHeight);
    var curve = new THREE.CatmullRomCurve3(samples.map(function (p) {
      return new THREE.Vector3(p.x, p.y, p.z);
    }));
    var totalLen = curve.getLength();
    var nPts = Math.max(2, Math.round(totalLen / 1.8));
    var spaced = curve.getSpacedPoints(nPts);
    var profY = function (t) {
      var f = Math.max(0, Math.min(samples.length - 1, t * (samples.length - 1)));
      var i = Math.floor(f), frac = f - i;
      var a = samples[i], b = samples[Math.min(samples.length - 1, i + 1)];
      return a.y + (b.y - a.y) * frac;
    };
    var tangentAt = function (i) {
      var a = spaced[Math.max(0, i - 1)], b = spaced[Math.min(spaced.length - 1, i + 1)];
      var dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
      return { x: dx / l, z: dz / l };
    };
    var hw = DECK_W / 2;
    var distToRoad = function (x, z) {
      var bd = 1e9;
      for (var i = 0; i < spaced.length; i++) {
        var d = Math.hypot(x - spaced[i].x, z - spaced[i].z);
        if (d < bd) bd = d;
      }
      return bd;
    };

    /* ----- corridor purge: trees/rocks/props off the deck + shoulder ----- */
    var CORR = hw + 4;
    var cleared = 0;
    [CC.AssetVegetation, CC.AssetRocks].forEach(function (sys) {
      if (!sys || !sys.queues) return;
      Object.keys(sys.queues).forEach(function (name) {
        var q = sys.queues[name];
        var kept = q.filter(function (it) { return distToRoad(it.x, it.z) >= CORR; });
        cleared += q.length - kept.length;
        sys.queues[name] = kept;
      });
    });
    if (CC.World && CC.World.obstacles) {
      var before = CC.World.obstacles.length;
      CC.World.obstacles = CC.World.obstacles.filter(function (o) {
        if (!/tree|rock|boulder|pine|oak|birch|palm|bush/i.test(o.type || '')) return true;
        return distToRoad(o.x, o.z) >= CORR;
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
        var wp = o.localToWorld(tmpV.clone());
        if (distToRoad(wp.x, wp.z) < CORR) {
          for (let k = 0; k < 16; k++) arr[i * 16 + k] = zeroM.elements[k];
          changed = true; cleared++;
        }
      }
      if (changed) o.instanceMatrix.needsUpdate = true;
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
      verts.push(p.x + px * hw, y, p.z + pz * hw);
      verts.push(p.x - px * hw, y, p.z - pz * hw);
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

    /* ----- embankment skirts to natural ground ----- */
    var skirtMat = psxify(new THREE.MeshLambertMaterial({ map: rockTexture(), color: 0x8a8578, flatShading: true, side: THREE.DoubleSide }));
    [-1, 1].forEach(function (side) {
      var sv = [], si = [];
      for (let i = 0; i < spaced.length; i++) {
        var p2 = spaced[i];
        var y2 = profY(i / (spaced.length - 1)) + 0.04;
        var tg2 = tangentAt(i);
        var px2 = -tg2.z * side, pz2 = tg2.x * side;
        var ex = p2.x + px2 * hw, ez = p2.z + pz2 * hw;
        var bx = p2.x + px2 * (hw + 4), bz = p2.z + pz2 * (hw + 4);
        sv.push(ex, y2, ez);
        sv.push(bx, getTerrainHeight(bx, bz) - 0.2, bz);
        if (i < spaced.length - 1) {
          var a2 = i * 2;
          if (side > 0) si.push(a2, a2 + 1, a2 + 2, a2 + 1, a2 + 3, a2 + 2);
          else si.push(a2, a2 + 2, a2 + 1, a2 + 1, a2 + 2, a2 + 3);
        }
      }
      var sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.Float32BufferAttribute(sv, 3));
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
    for (let i = 0; i < spaced.length; i += 2) {
      var rp = spaced[i];
      var tg4 = tangentAt(i);
      var px4 = -tg4.z, pz4 = tg4.x;
      var nR = (i % 8 === 0) ? 3 : 1;
      for (let k = 0; k < nR; k++) {
        var side4 = k % 2 === 0 ? 1 : -1;
        var off4 = hw + 1 + rand() * 3.5;
        var bxp = rp.x + px4 * side4 * off4 + (rand() - 0.5) * 3;
        var bzp = rp.z + pz4 * side4 * off4 + (rand() - 0.5) * 3;
        var bs = 0.9 + rand() * 2.4;
        dummy.position.set(bxp, getTerrainHeight(bxp, bzp) + bs * 0.25, bzp);
        dummy.rotation.set(rand() * 0.7, rand() * Math.PI * 2, rand() * 0.7);
        dummy.scale.set(bs, bs * 0.72, bs);
        dummy.updateMatrix();
        rockMats.push(dummy.matrix.clone());
      }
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
    for (let i = 0; i < spaced.length - 1; i++) {
      var bp = spaced[i], bn = spaced[i + 1];
      var by = profY(i / (spaced.length - 1));
      var byn = profY((i + 1) / (spaced.length - 1));
      var tg5 = tangentAt(i);
      var px5 = -tg5.z, pz5 = tg5.x;
      [-1, 1].forEach(function (side5) {
        var mx5 = (bp.x + bn.x) / 2 + px5 * side5 * barrierOff;
        var mz5 = (bp.z + bn.z) / 2 + pz5 * side5 * barrierOff;
        dummy.position.set(mx5, (by + byn) / 2 + 0.07, mz5);
        dummy.lookAt(bn.x + px5 * side5 * barrierOff, byn + 0.07, bn.z + pz5 * side5 * barrierOff);
        var segL5 = Math.hypot(bn.x - bp.x, bn.z - bp.z) + 0.25;
        dummy.scale.set(1, 1, segL5);
        dummy.updateMatrix();
        barrierMats.push(dummy.matrix.clone());
        dummy.scale.set(1, 1, 1);
        if (i % 4 === 0) {
          colliders.push({
            x: bp.x + px5 * side5 * barrierOff, z: bp.z + pz5 * side5 * barrierOff,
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
    var lampStep = Math.max(1, Math.round(36 / 1.8));
    var lampRigs = [];
    for (let i = 0; i < spaced.length; i += lampStep) {
      var lp2 = spaced[i];
      var ly2 = profY(i / (spaced.length - 1));
      var tg6 = tangentAt(i);
      var px6 = -tg6.z, pz6 = tg6.x;
      // Seaward side: the side facing away from the curve centre (259,373)
      // on the curve, east (+x) on the straight run.
      var toC = { x: lp2.x - 259, z: lp2.z - 373 };
      var side6 = (px6 * toC.x + pz6 * toC.z) >= 0 ? 1 : -1;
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

    // Never let the batcher freeze the deck/skirts (instanced parts are
    // already exempt).
    group.traverse(function (o) { o.userData.dynamic = true; });

    // Road-graph registration so NPC traffic can drive the causeway.
    if (CC.roadDefs) {
      var rCum = [0], rLen = 0;
      for (let i = 1; i < samples.length; i++) {
        rLen += Math.hypot(samples[i].x - samples[i - 1].x, samples[i].z - samples[i - 1].z);
        rCum.push(rLen);
      }
      CC.roadDefs.push({
        name: 'COASTAL CAUSEWAY ROAD', type: 'paved', width: DECK_W,
        points: samples.map(function (rp) { return [rp.x, rp.z]; }),
        _length: rLen, _cum: rCum
      });
      if (CC.buildRoadSegments) CC.buildRoadSegments();
    }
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
      bounds: { minX: 240, maxX: 430, minZ: -575, maxZ: 385 },
      colliders: colliders,
      cleared: cleared,
      samples: samples,
      getCoastalRoadHeight: getCoastalRoadHeight,
      update: update
    };
  }

  CC.buildRaisedCoastalRoad = buildRaisedCoastalRoad;
  CC.coastalRoadSamples = coastalRoadSamples;
})();
