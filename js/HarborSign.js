/* Coastal Cruise - "THE HARBOR" monumental hillside sign (PSX style).
 *
 * Hollywood-sign inspired landmark at (50, -540) facing south (+Z):
 * nine extruded block letters on steel pylon/A-frame scaffolding with
 * concrete footings, rear catwalk + ladder, ground spotlights with
 * sweeping volumetric cones, perimeter chain-link fence, utility shed,
 * scrub and boulders. Everything anchors to getTerrainHeight(x, z) so
 * structures extend into the slope. Repetitive parts are instanced;
 * letter/steel materials get a PS1 vertex-snap shader injection.
 *
 * Usage: var sign = CC.buildTheHarborSign(scene, getTerrainHeight);
 *        sign.update(dt, elapsedTime);  // call every frame
 */
(function () {
  'use strict';
  var CC = (window.CC = window.CC || {});

  function mulberry(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function canvasTex(w, h, draw, repeat) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    if (repeat) tex.repeat.set(repeat[0], repeat[1]);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // PS1 vertex snapping: quantize clip-space XY so distant geometry
  // jitters on the classic low-res grid.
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

  function steelTexture() {
    return canvasTex(64, 64, function (g, w, h) {
      var r = mulberry(71);
      g.fillStyle = '#6a7076'; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 220; i++) {
        var v = 84 + Math.floor(r() * 50);
        g.fillStyle = 'rgb(' + v + ',' + (v + 4) + ',' + (v + 9) + ')';
        g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 2, 2);
      }
      g.fillStyle = 'rgba(40,44,48,0.35)';
      for (var x = 0; x < w; x += 16) g.fillRect(x, 0, 2, h);
    });
  }

  function concreteTexture() {
    return canvasTex(64, 64, function (g, w, h) {
      var r = mulberry(97);
      g.fillStyle = '#9a968c'; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 320; i++) {
        var v = 120 + Math.floor(r() * 60);
        g.fillStyle = 'rgb(' + v + ',' + v + ',' + (v - 8) + ')';
        g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 2, 2);
      }
      g.fillStyle = 'rgba(90,84,74,0.4)';
      for (var j = 0; j < 7; j++) g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 3, 8);
    });
  }

  function chainLinkTexture() {
    return canvasTex(64, 64, function (g, w, h) {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = 'rgba(200,208,212,0.95)';
      g.lineWidth = 2;
      for (var i = -h; i < w + h; i += 16) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke();
        g.beginPath(); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke();
      }
    }, [10, 1]);
  }

  function coneGradientTexture() {
    return canvasTex(64, 128, function (g, w, h) {
      var grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.55, '#8a8a8a');
      grad.addColorStop(1, '#000000');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      // PSX dithering: punch random dark specks through the gradient.
      var r = mulberry(31);
      g.fillStyle = 'rgba(0,0,0,0.55)';
      for (var i = 0; i < 260; i++) g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 2, 2);
    });
  }

  function glowTexture() {
    return canvasTex(64, 64, function (g, w, h) {
      var grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
      grad.addColorStop(0, 'rgba(255,246,220,1)');
      grad.addColorStop(0.35, 'rgba(255,220,150,0.75)');
      grad.addColorStop(1, 'rgba(255,200,110,0)');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
    });
  }

  function warningSignTexture() {
    return canvasTex(128, 80, function (g, w, h) {
      g.fillStyle = '#d8b23a'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#141414'; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8);
      g.fillStyle = '#141414';
      g.font = 'bold 26px Arial'; g.textAlign = 'center';
      g.fillText('RESTRICTED', w / 2, 36);
      g.fillText('AREA', w / 2, 64);
    });
  }

  // Corrugated off-white panel with seams, rivets and salt/rust weathering,
  // masked to the letter glyph (transparent elsewhere).
  function letterFaceTexture(ch) {
    return canvasTex(192, 256, function (g, w, h) {
      var r = mulberry(40 + ch.charCodeAt(0));
      g.fillStyle = '#e9e7df'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(0,0,0,0.16)';
      for (var x = 0; x < w; x += 16) g.fillRect(x, 0, 2, h);
      g.fillStyle = 'rgba(70,72,70,0.55)';
      for (var ry = 14; ry < h; ry += 42) {
        for (var rx = 8; rx < w; rx += 16) {
          g.beginPath(); g.arc(rx, ry, 2, 0, Math.PI * 2); g.fill();
        }
      }
      for (var i = 0; i < 46; i++) {
        g.fillStyle = 'rgba(150,90,50,' + (0.05 + r() * 0.16).toFixed(2) + ')';
        g.fillRect(Math.floor(r() * w), h - 14 - Math.floor(r() * 46), 3 + Math.floor(r() * 9), 3 + Math.floor(r() * 7));
      }
      g.fillStyle = 'rgba(255,255,255,0.10)';
      for (var s2 = 0; s2 < 12; s2++) g.fillRect(Math.floor(r() * w), 0, 2, h);
      g.globalCompositeOperation = 'destination-in';
      g.fillStyle = '#ffffff';
      g.font = '900 218px Arial, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(ch, w / 2, h / 2 + 12);
      g.globalCompositeOperation = 'source-over';
    });
  }

  /* ---------- low-poly block letter shapes (local: x 0..w, y 0..h) ---------- */
  function shapeFromPts(pts, holes) {
    var s = new THREE.Shape();
    s.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
    s.closePath();
    (holes || []).forEach(function (hp) {
      var hole = new THREE.Path();
      hole.moveTo(hp[0][0], hp[0][1]);
      for (var j = 1; j < hp.length; j++) hole.lineTo(hp[j][0], hp[j][1]);
      hole.closePath();
      s.holes.push(hole);
    });
    return s;
  }

  function letterShape(ch, w, h) {
    var t = 3; // stroke width
    if (ch === 'T') {
      return shapeFromPts([
        [0, h], [w, h], [w, h - t], [w / 2 + t / 2, h - t], [w / 2 + t / 2, 0],
        [w / 2 - t / 2, 0], [w / 2 - t / 2, h - t], [0, h - t]
      ]);
    }
    if (ch === 'H') {
      return shapeFromPts([
        [0, 0], [t, 0], [t, 6], [w - t, 6], [w - t, 0], [w, 0],
        [w, h], [w - t, h], [w - t, 9], [t, 9], [t, h], [0, h]
      ]);
    }
    if (ch === 'E') {
      return shapeFromPts([
        [w, h], [0, h], [0, 0], [w, 0], [w, t], [t, t], [t, 6],
        [w - 1.6, 6], [w - 1.6, 9], [t, 9], [t, h - t], [w, h - t]
      ]);
    }
    if (ch === 'A') {
      // Frame with bottom notch; crossbar added separately as a box.
      return shapeFromPts([
        [0, 0], [2.8, 0], [w / 2, 8.6], [w - 2.8, 0], [w, 0],
        [w * 0.74, h], [w * 0.26, h]
      ]);
    }
    if (ch === 'R') {
      return shapeFromPts([
        [0, 0], [3, 0], [3, 4.8], [5.2, 4.8], [8.2, 0], [w, 0], [7.4, 6.8],
        [9.8, 8.4], [10.4, 11], [9.4, 14], [6.8, h], [0, h]
      ], [[[3, 9], [7.2, 9], [7.6, 11], [7.2, 12.6], [3, 12.6]]]);
    }
    if (ch === 'B') {
      return shapeFromPts([
        [0, 0], [6.8, 0], [9.3, 1.6], [9.8, 4.2], [8.4, 6.8], [10, 8.2],
        [10.5, 11], [9.5, 13.8], [6.8, h], [0, h]
      ], [
        [[3, 8.8], [7.2, 8.8], [7.6, 10.8], [7.2, 12.6], [3, 12.6]],
        [[3, 2.6], [6.8, 2.6], [7.4, 4.2], [6.8, 6.2], [3, 6.2]]
      ]);
    }
    // O: faceted ring
    var outer = [], inner = [], N = 14;
    for (var k = 0; k < N; k++) {
      var a = k / N * Math.PI * 2;
      outer.push([w / 2 + Math.cos(a) * w / 2, h / 2 + Math.sin(a) * h / 2]);
    }
    for (var k2 = 0; k2 < N; k2++) {
      var a2 = k2 / N * Math.PI * 2;
      inner.push([w / 2 + Math.cos(a2) * w * 0.29, h / 2 + Math.sin(a2) * h * 0.31]);
    }
    return shapeFromPts(outer, [inner]);
  }

  function buildTheHarborSign(scene, getTerrainHeight) {
    var CX = 50, CZ = -540, LH = 15;
    var rand = mulberry(90250);
    var group = new THREE.Group();
    group.name = 'THE_HARBOR_SIGN';
    group.userData.batchableRoot = true;
    scene.add(group);

    var steelTex = steelTexture();
    var concTex = concreteTexture();
    var steelMat = psxify(new THREE.MeshLambertMaterial({ map: steelTex, color: 0xb8bec4, flatShading: true }));
    var darkSteelMat = psxify(new THREE.MeshLambertMaterial({ map: steelTex, color: 0x555b62, flatShading: true }));
    var concMat = psxify(new THREE.MeshLambertMaterial({ map: concTex, flatShading: true }));
    var letterBodyMat = darkSteelMat;

    var struts = [];    // {a:Vector3, b:Vector3, th}
    var footings = [];  // {x,z}
    var planks = [];    // Matrix4 list
    var colliders = [];
    function V(x, y, z) { return new THREE.Vector3(x, y, z); }
    function strut(a, b, th) { struts.push({ a: a, b: b, th: th }); }
    function footing(x, z) {
      footings.push({ x: x, z: z });
      colliders.push({ x: x, z: z, r: 1.7 });
    }

    /* ----- letters ----- */
    var DEFS = [
      { ch: 'T', w: 10.5 }, { ch: 'H', w: 10.5 }, { ch: 'E', w: 9.5 }, { ch: ' ', w: 5 },
      { ch: 'H', w: 10.5 }, { ch: 'A', w: 10.5 }, { ch: 'R', w: 11 }, { ch: 'B', w: 10.5 },
      { ch: 'O', w: 11 }, { ch: 'R', w: 11 }
    ];
    var GAP = 1.6;
    var totalW = 0;
    DEFS.forEach(function (d, i) { totalW += d.w + (i ? GAP : 0); });
    var startX = CX - totalW / 2;
    var faceTexCache = {};
    var letterSpans = []; // {left, w, ch, bottomY}
    var lx = startX;
    DEFS.forEach(function (def, idx) {
      if (def.ch !== ' ') {
        var centerX = lx + def.w / 2;
        var gyC = getTerrainHeight(centerX, CZ);
        var bottomY = gyC + 5 + rand() * 3;
        letterSpans.push({ left: lx, w: def.w, ch: def.ch, bottomY: bottomY, centerX: centerX });
        var shape = letterShape(def.ch, def.w, LH);
        var geo = new THREE.ExtrudeGeometry(shape, { depth: 1.2, bevelEnabled: false });
        geo.translate(0, 0, -0.6);
        var mesh = new THREE.Mesh(geo, letterBodyMat);
        mesh.position.set(lx, bottomY, CZ);
        mesh.castShadow = true; mesh.receiveShadow = true;
        group.add(mesh);
        if (def.ch === 'A') {
          var cross = new THREE.Mesh(new THREE.BoxGeometry(def.w * 0.36, 1.7, 1.2), letterBodyMat);
          cross.position.set(lx + def.w / 2, bottomY + 5.2, CZ);
          cross.castShadow = true;
          group.add(cross);
        }
        if (!faceTexCache[def.ch]) faceTexCache[def.ch] = letterFaceTexture(def.ch);
        var decal = new THREE.Mesh(new THREE.PlaneGeometry(def.w + 0.3, LH + 0.3),
          psxify(new THREE.MeshLambertMaterial({
            map: faceTexCache[def.ch], transparent: true, alphaTest: 0.45, flatShading: true
          })));
        decal.position.set(lx + def.w / 2, bottomY + LH / 2, CZ + 0.66);
        group.add(decal);
      }
      lx += def.w + GAP;
    });
    var endX = startX + totalW;
    var refY = getTerrainHeight(CX, CZ);

    /* ----- per-letter support skeleton ----- */
    var dummy = new THREE.Object3D();
    letterSpans.forEach(function (sp) {
      var px1 = sp.left + sp.w * 0.24, px2 = sp.left + sp.w * 0.76;
      [px1, px2].forEach(function (px) {
        var gyB = getTerrainHeight(px, CZ - 0.9);
        // Vertical H-pylon behind the letter
        strut(V(px, gyB - 1.5, CZ - 0.9), V(px, sp.bottomY + LH * 0.66, CZ - 0.9), 0.95);
        footing(px, CZ - 0.9);
        // Strut from pylon top into the letter back
        strut(V(px, sp.bottomY + LH * 0.6, CZ - 0.9), V(px, sp.bottomY + LH * 0.55, CZ - 0.65), 0.55);
        // Rear A-frame buttress anchored north into the hillside
        var az2 = CZ - 13;
        var gyA = getTerrainHeight(px, az2);
        strut(V(px, gyA - 1.5, az2), V(px, sp.bottomY + LH * 0.8, CZ - 0.8), 0.8);
        footing(px, az2);
        // Ground strut from buttress foot forward to pylon base
        strut(V(px, gyA + 0.4, az2), V(px, gyB + 0.4, CZ - 0.9), 0.4);
      });
      // Horizontal cross beams behind the letter
      [0.22, 0.72].forEach(function (fh) {
        strut(V(px1 - 0.6, sp.bottomY + LH * fh, CZ - 1.1),
          V(px2 + 0.6, sp.bottomY + LH * fh, CZ - 1.1), 0.55);
      });
      // X-bracing between the pylons
      strut(V(px1, sp.bottomY + 2.2, CZ - 1.1), V(px2, sp.bottomY + LH * 0.62, CZ - 1.1), 0.32);
      strut(V(px2, sp.bottomY + 2.2, CZ - 1.1), V(px1, sp.bottomY + LH * 0.62, CZ - 1.1), 0.32);
      // Catwalk planks along the rear at low-mid height + handrails
      var catY = sp.bottomY + 2.1, catZ = CZ - 2.5;
      var nPlank = 8;
      for (var pi = 0; pi < nPlank; pi++) {
        dummy.position.set(sp.left - 0.5 + (sp.w + 1) * (pi + 0.5) / nPlank, catY, catZ);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set((sp.w + 1) / nPlank - 0.15, 0.16, 1.15);
        dummy.updateMatrix();
        planks.push(dummy.matrix.clone());
      }
      var railZ = catZ - 0.55;
      strut(V(sp.left - 0.5, catY + 1.05, railZ), V(sp.left + sp.w + 0.5, catY + 1.05, railZ), 0.12);
      strut(V(sp.left - 0.5, catY + 0.55, railZ), V(sp.left + sp.w + 0.5, catY + 0.55, railZ), 0.09);
      [sp.left - 0.3, sp.left + sp.w / 2, sp.left + sp.w + 0.3].forEach(function (hx) {
        strut(V(hx, catY, railZ), V(hx, catY + 1.05, railZ), 0.1);
      });
    });
    // Access ladder at the east end, ground to catwalk height
    var ladX = endX + 2.5, ladZ = CZ - 2.5;
    var ladTop = letterSpans[letterSpans.length - 1].bottomY + 3.2;
    var ladBot = getTerrainHeight(ladX, ladZ) - 1;
    strut(V(ladX - 0.45, ladBot, ladZ), V(ladX - 0.45, ladTop, ladZ), 0.14);
    strut(V(ladX + 0.45, ladBot, ladZ), V(ladX + 0.45, ladTop, ladZ), 0.14);
    for (var ry2 = ladBot + 0.6; ry2 < ladTop; ry2 += 0.85) {
      strut(V(ladX - 0.45, ry2, ladZ), V(ladX + 0.45, ry2, ladZ), 0.09);
    }
    footing(ladX, ladZ);

    /* ----- instanced struts / footings / planks / bolts ----- */
    var upVec = V(0, 1, 0);
    var strutMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), steelMat, struts.length);
    struts.forEach(function (st, i) {
      var dir = V(0, 0, 0).subVectors(st.b, st.a);
      var len = dir.length() || 1;
      var q = new THREE.Quaternion().setFromUnitVectors(upVec, dir.clone().normalize());
      var mid = V(0, 0, 0).addVectors(st.a, st.b).multiplyScalar(0.5);
      var m = new THREE.Matrix4().compose(mid, q, V(st.th, len, st.th));
      strutMesh.setMatrixAt(i, m);
    });
    strutMesh.castShadow = true;
    group.add(strutMesh);

    var footMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(2.3, 1.3, 2.3), concMat, footings.length);
    footings.forEach(function (f, i) {
      dummy.position.set(f.x, getTerrainHeight(f.x, f.z) + 0.25, f.z);
      dummy.rotation.set(0, rand() * 0.4 - 0.2, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      footMesh.setMatrixAt(i, dummy.matrix);
    });
    footMesh.castShadow = true; footMesh.receiveShadow = true;
    group.add(footMesh);

    var plankMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), darkSteelMat, planks.length);
    planks.forEach(function (m, i) { plankMesh.setMatrixAt(i, m); });
    plankMesh.castShadow = true;
    group.add(plankMesh);

    // Pylon base bolts (instanced small cylinders on each footing corner)
    var boltGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.22, 6);
    var boltMesh = new THREE.InstancedMesh(boltGeo, darkSteelMat, footings.length * 4);
    var bi = 0;
    footings.forEach(function (f) {
      var gyF = getTerrainHeight(f.x, f.z);
      [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]].forEach(function (o) {
        dummy.position.set(f.x + o[0], gyF + 0.95, f.z + o[1]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        boltMesh.setMatrixAt(bi++, dummy.matrix);
      });
    });
    group.add(boltMesh);

    /* ----- perimeter fence with warning signs ----- */
    var fenceRect = { x0: CX - 62, x1: CX + 62, z0: CZ - 14, z1: CZ + 10 };
    var fencePosts = [];
    function fenceRun(x0, z0, x1, z1) {
      var len = Math.hypot(x1 - x0, z1 - z0);
      var n = Math.max(1, Math.round(len / 6));
      for (var i = 0; i <= n; i++) {
        var t = i / n;
        fencePosts.push({ x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t });
      }
    }
    fenceRun(fenceRect.x0, fenceRect.z1, fenceRect.x1, fenceRect.z1);
    fenceRun(fenceRect.x1, fenceRect.z1, fenceRect.x1, fenceRect.z0);
    fenceRun(fenceRect.x1, fenceRect.z0, fenceRect.x0, fenceRect.z0);
    fenceRun(fenceRect.x0, fenceRect.z0, fenceRect.x0, fenceRect.z1);
    var postMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.11, 2.8, 6), darkSteelMat, fencePosts.length);
    fencePosts.forEach(function (p, i) {
      dummy.position.set(p.x, getTerrainHeight(p.x, p.z) + 1.3, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postMesh.setMatrixAt(i, dummy.matrix);
    });
    group.add(postMesh);
    var linkMat = new THREE.MeshLambertMaterial({
      map: chainLinkTexture(), transparent: true, alphaTest: 0.35,
      side: THREE.DoubleSide, flatShading: true
    });
    var fenceRailSegs = [];
    function fencePanel(x0, z0, x1, z1) {
      var len = Math.hypot(x1 - x0, z1 - z0);
      var yaw = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2;
      var segs = Math.max(1, Math.round(len / 12));
      for (var i = 0; i < segs; i++) {
        var ax = x0 + (x1 - x0) * i / segs, az = z0 + (z1 - z0) * i / segs;
        var bx = x0 + (x1 - x0) * (i + 1) / segs, bz = z0 + (z1 - z0) * (i + 1) / segs;
        var panel = new THREE.Mesh(new THREE.PlaneGeometry(len / segs, 2.1), linkMat);
        panel.position.set((ax + bx) / 2,
          (getTerrainHeight(ax, az) + getTerrainHeight(bx, bz)) / 2 + 1.35, (az + bz) / 2);
        panel.rotation.y = yaw;
        group.add(panel);
      }
      // Top rail following the posts
      var steps2 = Math.max(1, Math.round(len / 12));
      for (var j = 0; j < steps2; j++) {
        var ta = j / steps2, tb = (j + 1) / steps2;
        var ax2 = x0 + (x1 - x0) * ta, az2 = z0 + (z1 - z0) * ta;
        var bx2 = x0 + (x1 - x0) * tb, bz2 = z0 + (z1 - z0) * tb;
        fenceRailSegs.push({
          a: V(ax2, getTerrainHeight(ax2, az2) + 2.55, az2),
          b: V(bx2, getTerrainHeight(bx2, bz2) + 2.55, bz2), th: 0.07
        });
      }
    }
    fencePanel(fenceRect.x0, fenceRect.z1, fenceRect.x1, fenceRect.z1);
    fencePanel(fenceRect.x1, fenceRect.z1, fenceRect.x1, fenceRect.z0);
    fencePanel(fenceRect.x1, fenceRect.z0, fenceRect.x0, fenceRect.z0);
    fencePanel(fenceRect.x0, fenceRect.z0, fenceRect.x0, fenceRect.z1);
    // Fence top rails as their own instanced set (collected above).
    var fenceRailMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), darkSteelMat, fenceRailSegs.length);
    fenceRailSegs.forEach(function (st, i) {
      var dir2 = V(0, 0, 0).subVectors(st.b, st.a);
      var len2 = dir2.length() || 1;
      var q2 = new THREE.Quaternion().setFromUnitVectors(upVec, dir2.normalize());
      var mid2 = V(0, 0, 0).addVectors(st.a, st.b).multiplyScalar(0.5);
      fenceRailMesh.setMatrixAt(i, new THREE.Matrix4().compose(mid2, q2, V(st.th, len2, st.th)));
    });
    group.add(fenceRailMesh);
    var railStruts = struts.slice(-60);
    // Warning signs on the south fence
    var warnTex = warningSignTexture();
    var warnMat = new THREE.MeshLambertMaterial({ map: warnTex, flatShading: true });
    if (CC.blankBackSignMaterial) CC.blankBackSignMaterial(warnMat);
    [CX - 34, CX + 6, CX + 44].forEach(function (wx2) {
      var wz2 = fenceRect.z1 + 0.06;
      var sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.5), warnMat);
      sign.position.set(wx2, getTerrainHeight(wx2, wz2) + 1.5, wz2);
      group.add(sign);
    });

    /* ----- utility shed + power lines ----- */
    var shedX = endX + 7, shedZ = CZ - 8;
    var shedY = getTerrainHeight(shedX, shedZ);
    var shedMat = psxify(new THREE.MeshLambertMaterial({ map: steelTex, color: 0x9aa4a8, flatShading: true }));
    var shed = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.7, 3.6), shedMat);
    shed.position.set(shedX, shedY + 1.35, shedZ);
    shed.castShadow = true;
    group.add(shed);
    var shedRoof = new THREE.Mesh(new THREE.BoxGeometry(6, 0.3, 4.1), darkSteelMat);
    shedRoof.position.set(shedX, shedY + 2.85, shedZ);
    shedRoof.rotation.z = 0.07;
    group.add(shedRoof);
    var shedDoor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.12), darkSteelMat);
    shedDoor.position.set(shedX - 1.2, shedY + 1.05, shedZ + 1.85);
    group.add(shedDoor);
    var xfmr = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.6, 1.4), darkSteelMat);
    xfmr.position.set(shedX + 3.6, getTerrainHeight(shedX + 3.6, shedZ) + 0.8, shedZ + 0.4);
    xfmr.castShadow = true;
    group.add(xfmr);

    /* ----- scrub bushes + boulders ----- */
    var bushGeo = new THREE.IcosahedronGeometry(1, 0);
    var bushMat = psxify(new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }));
    var bushMesh = new THREE.InstancedMesh(bushGeo, bushMat, 90);
    var bushCol = new THREE.Color();
    var placedB = 0, guard = 0;
    while (placedB < 90 && guard++ < 500) {
      var bx3 = CX - 75 + rand() * 150, bz3 = CZ - 25 + rand() * 50;
      if (bz3 > CZ - 3.5 && bz3 < CZ + 3.5) continue; // keep the letter line clear
      var bs = 0.8 + rand() * 1.6;
      dummy.position.set(bx3, getTerrainHeight(bx3, bz3) + bs * 0.35, bz3);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(bs, bs * (0.5 + rand() * 0.3), bs);
      dummy.updateMatrix();
      bushMesh.setMatrixAt(placedB, dummy.matrix);
      bushCol.setHSL(0.29 + rand() * 0.06, 0.4, 0.16 + rand() * 0.12);
      bushMesh.setColorAt(placedB, bushCol);
      placedB++;
    }
    bushMesh.count = placedB;
    group.add(bushMesh);
    var rockMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), concMat, 26);
    for (var ri2 = 0; ri2 < 26; ri2++) {
      var rx2 = CX - 70 + rand() * 140, rz2 = CZ - 24 + rand() * 46;
      var rs = 0.7 + rand() * 1.8;
      dummy.position.set(rx2, getTerrainHeight(rx2, rz2) + rs * 0.25, rz2);
      dummy.rotation.set(rand() * 0.6, rand() * Math.PI * 2, rand() * 0.6);
      dummy.scale.set(rs, rs * 0.7, rs);
      dummy.updateMatrix();
      rockMesh.setMatrixAt(ri2, dummy.matrix);
    }
    rockMesh.castShadow = true;
    group.add(rockMesh);

    /* ----- south-side spotlight rigs with sweeping cones ----- */
    var coneTex = coneGradientTexture();
    var glowTex = glowTexture();
    var lensMat = new THREE.MeshBasicMaterial({ color: 0xffe9bb });
    var coneGeo = new THREE.ConeGeometry(1, 1, 16, 1, true);
    coneGeo.translate(0, -0.5, 0); // apex at origin, base at -Y
    var rigs = [];
    var rigXs = [-45, -27, -9, 9, 27, 45];
    rigXs.forEach(function (off, i) {
      var rx3 = CX + off, rz3 = CZ + 14 + (i % 2) * 4;
      var gy3 = getTerrainHeight(rx3, rz3);
      var pad = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.9, 3.6), concMat);
      pad.position.set(rx3, gy3 + 0.35, rz3);
      pad.castShadow = true; pad.receiveShadow = true;
      group.add(pad);
      var base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 1.1, 8), darkSteelMat);
      base.position.set(rx3, gy3 + 1.1, rz3);
      group.add(base);
      var headPos = V(rx3, gy3 + 2.1, rz3);
      var head = new THREE.Group();
      head.position.copy(headPos);
      var housing = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.2, 2.0), darkSteelMat);
      housing.castShadow = true;
      head.add(housing);
      var lens = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.9), lensMat);
      lens.position.z = 1.02;
      head.add(lens);
      var flare = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, transparent: true, opacity: 0.8,
        blending: THREE.AdditiveBlending, depthWrite: false
      }));
      flare.scale.set(7, 7, 1);
      flare.position.z = 1.3;
      head.add(flare);
      group.add(head);
      var coneMat = new THREE.MeshBasicMaterial({
        color: 0xffe2ae, transparent: true, opacity: 0.3, alphaMap: coneTex,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
      });
      var cone = new THREE.Mesh(coneGeo, coneMat);
      cone.renderOrder = 6;
      cone.frustumCulled = false;
      group.add(cone);
      var light = null;
      if (i % 2 === 0) {
        light = new THREE.SpotLight(0xffdfae, 0, 260, 0.42, 0.65, 0.4);
        light.position.copy(headPos);
        group.add(light);
        group.add(light.target);
      }
      rigs.push({
        head: head, headPos: headPos, cone: cone, coneMat: coneMat,
        flare: flare, light: light,
        phase: i * 1.13, speed: 0.16 + (i % 3) * 0.035
      });
      colliders.push({ x: rx3, z: rz3, r: 2.2 });
    });
    // Overhead power lines: shed -> each spotlight (sagging catenary-ish curves)
    var lineMat = new THREE.LineBasicMaterial({ color: 0x22262a });
    rigs.forEach(function (r) {
      var a3 = V(shedX, shedY + 3.1, shedZ);
      var b3 = r.headPos.clone();
      var mid3 = V(0, 0, 0).addVectors(a3, b3).multiplyScalar(0.5);
      mid3.y -= a3.distanceTo(b3) * 0.06;
      var curve3 = new THREE.QuadraticBezierCurve3(a3, mid3, b3);
      var pts3 = curve3.getPoints(14);
      var lg = new THREE.BufferGeometry().setFromPoints(pts3);
      group.add(new THREE.Line(lg, lineMat));
    });

    if (CC.World && CC.World.obstacles) {
      colliders.forEach(function (c2) {
        CC.World.obstacles.push({ x: c2.x, z: c2.z, r: c2.r, type: 'harbor sign' });
      });
    }

    var DOWN = V(0, -1, 0);
    var tmpDir = V(0, 0, 0);
    function update(delta, elapsedTime) {
      var nightF = (CC.Weather && typeof CC.Weather.night === 'number')
        ? Math.max(0, Math.min(1, CC.Weather.night)) : 0.85;
      for (var i = 0; i < rigs.length; i++) {
        var r = rigs[i];
        var ph = elapsedTime * r.speed + r.phase;
        var tx = CX + Math.sin(ph) * 52 + Math.sin(ph * 2.7 + r.phase) * 10;
        var ty = refY + 10 + Math.sin(elapsedTime * 0.6 + r.phase * 2) * 3.5;
        r.head.lookAt(tx, ty, CZ);
        tmpDir.set(tx - r.headPos.x, ty - r.headPos.y, CZ - r.headPos.z);
        var len = tmpDir.length() || 1;
        tmpDir.normalize();
        r.cone.position.copy(r.headPos);
        r.cone.quaternion.setFromUnitVectors(DOWN, tmpDir);
        r.cone.scale.set(9, len * 0.97, 9);
        r.coneMat.opacity = (0.08 + 0.3 * nightF) * (0.82 + 0.18 * Math.sin(elapsedTime * 7 + r.phase * 3));
        r.flare.material.opacity = 0.2 + 0.7 * nightF;
        if (r.light) {
          r.light.intensity = 2.6 * nightF;
          r.light.target.position.set(tx, ty, CZ);
        }
      }
      var ls = 0.35 + 0.65 * nightF;
      lensMat.color.setRGB(ls, ls * 0.9, ls * 0.68);
    }
    update(0, 0);

    return {
      group: group,
      bounds: { minX: CX - 58, maxX: CX + 58, minZ: CZ - 20, maxZ: CZ + 25 },
      colliders: colliders,
      update: update
    };
  }

  CC.buildTheHarborSign = buildTheHarborSign;
})();
