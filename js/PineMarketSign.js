/* Coastal Cruise - Pine Market Dispensary roadside / rooftop sign.
 *
 * Procedural low-poly PSX-style 3D sign asset:
 *   - two heavy weathered wooden posts spaced 6.4 apart (buried -0.5)
 *   - 7.6 x 2.4 x 0.18 white painted wooden board with weathered wood trim
 *   - 512x176 NearestFilter canvas texture on front & back with red header,
 *     product list, phone number, green 7-point cannabis leaf and pine tree
 *   - four hooded gooseneck floodlights with warm #ffe2a8 lenses plus baked
 *     additive warm glow planes that fade in automatically at dusk/night
 *   - optional legs=false mode for the rooftop board replacement
 *
 * Usage: CC.createPineMarketSign({ x, y, z, rotationY, legs, colliders })
 */
(function () {
  'use strict';

  var CC = (window.CC = window.CC || {});
  var THREE = window.THREE;
  if (!CC || !THREE) return;

  var TEX_W = 512, TEX_H = 176;
  var SIGN_W = 7.6, SIGN_H = 2.4, SIGN_D = 0.18;
  var POST_SPACING = 6.4, POST_X = 3.2;
  var POST_TOP = 3.96, POST_BOTTOM = -0.5, POST_SIZE = 0.34;
  var BOARD_Y_LEGS = 2.7;      // board spans y = 1.5 .. 3.9 above ground

  var RED = '#b81d18';
  var GREEN = '#2f6b2c';

  /* ---------- canvas texture ---------- */
  function paintPlanks(g) {
    g.fillStyle = '#ded8c4';
    g.fillRect(0, 0, TEX_W, TEX_H);
    var plankH = 44;
    var tones = ['#e3ddca', '#dcd5c0', '#e0dac6', '#d8d1ba'];
    for (var p = 0; p < 4; p++) {
      var y0 = p * plankH;
      g.fillStyle = tones[p];
      g.fillRect(0, y0, TEX_W, plankH);
      var seed = 7127 + p * 1319;
      for (var s = 0; s < 58; s++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        var sx = (seed >>> 19) % TEX_W;
        var sy = y0 + 2 + ((seed >>> 7) % (plankH - 5));
        var len = 14 + ((seed >>> 3) % 92);
        g.fillStyle = (s & 1) ? 'rgba(112,96,70,0.10)' : 'rgba(255,252,240,0.17)';
        g.fillRect(sx, sy, len, 1);
      }
      if (p > 0) {
        g.fillStyle = 'rgba(72,57,38,0.55)';
        g.fillRect(0, y0, TEX_W, 1);
        g.fillStyle = 'rgba(255,250,235,0.32)';
        g.fillRect(0, y0 + 1, TEX_W, 1);
      }
      for (var w = 0; w < 18; w++) {
        seed = (seed * 1103515245 + 12345) >>> 0;
        var wx = (seed >>> 17) % TEX_W;
        var wy = y0 + 1 + ((seed >>> 8) % (plankH - 3));
        var ww = 1 + ((seed >>> 4) % 9);
        var wh = 1 + ((seed >>> 1) % 2);
        g.fillStyle = (w % 3 === 0) ? 'rgba(108,86,58,0.27)' : 'rgba(122,112,94,0.20)';
        g.fillRect(wx, wy, ww, wh);
      }
    }
    // coastal wear / edge grime
    g.fillStyle = 'rgba(89,100,82,0.10)';
    g.fillRect(0, TEX_H - 16, TEX_W, 16);
    g.fillStyle = 'rgba(98,82,55,0.24)';
    g.fillRect(0, 0, 3, TEX_H);
    g.fillRect(TEX_W - 3, 0, 3, TEX_H);
    g.fillRect(0, 0, TEX_W, 3);
    g.fillRect(0, TEX_H - 3, TEX_W, 3);
    // nail heads along plank ends
    g.fillStyle = 'rgba(54,45,34,0.58)';
    for (var n = 0; n < 4; n++) {
      var ny = n * plankH + 18;
      g.fillRect(14, ny, 2, 2);
      g.fillRect(TEX_W - 16, ny, 2, 2);
    }
  }

  function drawFittedText(g, text, x, y, maxW, maxSize, color) {
    var size = maxSize;
    var family = 'Impact, "Arial Narrow", "Arial Black", "DejaVu Sans Condensed", sans-serif';
    do {
      g.font = '900 ' + size + 'px ' + family;
      if (g.measureText(text).width <= maxW) break;
      size--;
    } while (size > 10);
    g.font = '900 ' + size + 'px ' + family;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // Subtle dark offset shadow keeps the red lettering readable on the planks.
    g.fillStyle = 'rgba(58,18,12,0.36)';
    g.fillText(text, x + 1, y + 1, maxW);
    g.fillStyle = color;
    g.fillText(text, x, y, maxW);
  }

  function drawLeaflet(g, ox, oy, angle, len, width) {
    g.save();
    g.translate(ox, oy);
    g.rotate(angle);
    g.beginPath();
    var steps = 8;
    var i, t, y, w;
    for (i = 0; i <= steps; i++) {
      t = i / steps;
      y = -t * len;
      w = Math.sin(Math.PI * t) * width * (i % 2 ? 0.66 : 1.0);
      if (i === 0) g.moveTo(0, 0); else g.lineTo(w, y);
    }
    for (i = steps; i >= 0; i--) {
      t = i / steps;
      y = -t * len;
      w = Math.sin(Math.PI * t) * width * (i % 2 ? 0.66 : 1.0);
      g.lineTo(-w, y);
    }
    g.closePath();
    g.fill();
    g.restore();
  }

  function drawCannabisLeaf(g, cx, cy, size, color) {
    g.fillStyle = color;
    var ox = cx, oy = cy + size * 0.42;
    var angles = [-1.08, -0.72, -0.36, 0, 0.36, 0.72, 1.08];
    var lens = [0.70, 0.82, 0.93, 1.0, 0.93, 0.82, 0.70];
    for (var i = 0; i < angles.length; i++) {
      drawLeaflet(g, ox, oy, angles[i], size * lens[i], size * 0.105 * lens[i]);
    }
    // short stem
    g.fillRect(cx - 2, oy - 2, 4, size * 0.16);
  }

  function drawPineTree(g, cx, cy, size, color) {
    g.fillStyle = color;
    // trunk
    g.fillRect(cx - size * 0.07, cy + size * 0.32, size * 0.14, size * 0.17);
    // four layered, slightly serrated evergreen tiers
    var top = cy - size * 0.48;
    for (var i = 0; i < 4; i++) {
      var ty = top + i * size * 0.165;
      var th = size * 0.34;
      var hw = size * (0.16 + i * 0.085);
      g.beginPath();
      g.moveTo(cx, ty);
      g.lineTo(cx + hw, ty + th);
      g.lineTo(cx + hw * 0.56, ty + th - size * 0.045);
      g.lineTo(cx + hw * 0.28, ty + th);
      g.lineTo(cx, ty + th - size * 0.062);
      g.lineTo(cx - hw * 0.28, ty + th);
      g.lineTo(cx - hw * 0.56, ty + th - size * 0.045);
      g.lineTo(cx - hw, ty + th);
      g.closePath();
      g.fill();
    }
  }

  var signTexCache = null;
  function signTexture() {
    if (signTexCache) return signTexCache;
    var c = document.createElement('canvas');
    c.width = TEX_W;
    c.height = TEX_H;
    var g = c.getContext('2d');
    paintPlanks(g);

    // Graphics flanking the product text.
    drawCannabisLeaf(g, 55, 112, 76, GREEN);
    drawPineTree(g, 457, 108, 84, GREEN);

    // Header across the upper third.
    drawFittedText(g, 'PINE MARKET DISPENSARY', 256, 29, 454, 48, RED);
    // Product list + phone centered below the header.
    drawFittedText(g, 'CBD \u2022 VAPES \u2022 HERBAL INCENSE', 256, 78, 300, 26, RED);
    drawFittedText(g, 'THC-A \u2022 KRATOM \u2022 MUSHROOMS', 256, 108, 300, 26, RED);
    drawFittedText(g, '(910) 278-5551', 256, 140, 220, 29, RED);

    var tex = new THREE.CanvasTexture(c);
    tex.name = 'pineMarketDispensarySign';
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    signTexCache = tex;
    return tex;
  }

  var glowTexCache = null;
  function glowTexture() {
    if (glowTexCache) return glowTexCache;
    var c = document.createElement('canvas');
    c.width = 256;
    c.height = 96;
    var g = c.getContext('2d');
    // Soft downward warm wash from the top edge.
    var linear = g.createLinearGradient(0, 0, 0, 96);
    linear.addColorStop(0, 'rgba(255,226,168,0.26)');
    linear.addColorStop(0.55, 'rgba(255,220,158,0.10)');
    linear.addColorStop(1, 'rgba(255,214,145,0)');
    g.fillStyle = linear;
    g.fillRect(0, 0, 256, 96);
    // Four brighter pools under the floodlight positions.
    [0.125, 0.375, 0.625, 0.875].forEach(function (u) {
      var cx = u * 256;
      var grad = g.createRadialGradient(cx, 2, 2, cx, 2, 58);
      grad.addColorStop(0, 'rgba(255,231,180,0.52)');
      grad.addColorStop(0.45, 'rgba(255,221,160,0.22)');
      grad.addColorStop(1, 'rgba(255,214,145,0)');
      g.fillStyle = grad;
      g.fillRect(cx - 60, 0, 120, 96);
    });
    var tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    glowTexCache = tex;
    return tex;
  }

  /* ---------- procedural wood texture ---------- */
  var woodTexCache = null;
  function woodTexture() {
    if (woodTexCache) return woodTexCache;
    var c = document.createElement('canvas');
    c.width = 32;
    c.height = 128;
    var g = c.getContext('2d');
    g.fillStyle = '#6c5035';
    g.fillRect(0, 0, 32, 128);
    var seed = 8813;
    for (var i = 0; i < 240; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      var x = seed % 32;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      var y = seed % 128;
      var len = 2 + ((seed >>> 7) % 10);
      var light = (i & 1) === 0;
      g.fillStyle = light ? 'rgba(176,140,94,0.32)' : 'rgba(60,40,22,0.42)';
      g.fillRect(x, y, 1, len);
    }
    // knots / cracks
    g.fillStyle = 'rgba(48,32,18,0.55)';
    g.fillRect(11, 92, 5, 3);
    g.fillRect(22, 34, 4, 2);
    g.fillRect(6, 58, 1, 14);
    var tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    woodTexCache = tex;
    return tex;
  }

  /* ---------- shared materials / night state ---------- */
  var shared = {
    night: -1,
    lensMat: null,
    glowMat: null,
    haloMat: null,
    woodMat: null,
    metalMat: null,
    hoodMat: null,
    boardSideMat: null,
    signs: []
  };

  function ensureShared() {
    if (shared.lensMat) return;
    shared.lensMat = new THREE.MeshStandardMaterial({
      color: 0xffe2a8, emissive: 0xffe2a8, emissiveIntensity: 0.75,
      roughness: 0.35, metalness: 0.05
    });
    shared.lensMat.name = 'pineMarketLampLens';
    shared.glowMat = new THREE.MeshBasicMaterial({
      map: glowTexture(), transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    shared.glowMat.name = 'pineMarketGlowWash';
    shared.haloMat = new THREE.MeshBasicMaterial({
      color: 0xffe2a8, transparent: true, opacity: 0.015,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    shared.haloMat.name = 'pineMarketLampHalo';
    shared.woodMat = new THREE.MeshLambertMaterial({ map: woodTexture(), color: 0xffffff });
    shared.woodMat.name = 'pineMarketWeatheredWood';
    shared.metalMat = new THREE.MeshLambertMaterial({ color: 0x3a4042, flatShading: true });
    shared.metalMat.name = 'pineMarketFloodMetal';
    shared.hoodMat = new THREE.MeshLambertMaterial({
      color: 0x2d3336, flatShading: true, side: THREE.DoubleSide
    });
    shared.hoodMat.name = 'pineMarketFloodHood';
    shared.boardSideMat = new THREE.MeshLambertMaterial({ color: 0xd9d3c0, flatShading: true });
    shared.boardSideMat.name = 'pineMarketWhitePaint';
  }

  function setPineMarketSignNight(night) {
    ensureShared();
    var n = Math.max(0, Math.min(1, Number(night) || 0));
    if (Math.abs(n - shared.night) < 0.01) return;
    shared.night = n;
    shared.lensMat.emissiveIntensity = 0.6 + n * 2.9;
    shared.lensMat.color.setRGB(1.0, 0.886, 0.659);
    shared.lensMat.emissive.setRGB(1.0, 0.886 - n * 0.02, 0.659 - n * 0.02);
    shared.glowMat.opacity = n * 0.62;
    shared.haloMat.opacity = 0.015 + n * 0.46;
  }
  CC.setPineMarketSignNight = setPineMarketSignNight;

  /* ---------- geometry helpers ---------- */
  function beamBetween(group, a, b, radius, mat) {
    var dir = b.clone().sub(a);
    var len = dir.length();
    if (len < 0.001) return null;
    var mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 6), mat);
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    dir.normalize();
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  }

  function addBox(group, w, h, d, mat, x, y, z) {
    var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x || 0, y || 0, z || 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  function makeFloodlight(group, lx, boardTop, boardCenterY, side, D) {
    var metal = shared.metalMat, hoodMat = shared.hoodMat;
    var mount = addBox(group, 0.16, 0.15, 0.14, metal, lx, boardTop + 0.01, side * (D * 0.5 + 0.02));
    mount.name = 'PineMarketLampMount';
    var p0 = new THREE.Vector3(lx, boardTop + 0.06, side * (D * 0.5 + 0.04));
    var p1 = new THREE.Vector3(lx, boardTop + 0.32, side * (D * 0.5 + 0.18));
    var p2 = new THREE.Vector3(lx, boardTop + 0.40, side * (D * 0.5 + 0.40));
    var p3 = new THREE.Vector3(lx, boardTop + 0.20, side * (D * 0.5 + 0.62));
    beamBetween(group, p0, p1, 0.042, metal);
    beamBetween(group, p1, p2, 0.042, metal);
    beamBetween(group, p2, p3, 0.042, metal);
    [p1, p2].forEach(function (pt) {
      var joint = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), metal);
      joint.position.copy(pt);
      group.add(joint);
    });
    var fixture = new THREE.Group();
    fixture.position.copy(p3);
    var hoodGeo = new THREE.CylinderGeometry(0.23, 0.11, 0.25, 8, 1, true);
    hoodGeo.rotateX(Math.PI / 2);
    var hood = new THREE.Mesh(hoodGeo, hoodMat);
    hood.position.z = 0.03;
    fixture.add(hood);
    var collar = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.13, 0.08, 8), metal);
    collar.rotation.x = Math.PI / 2;
    collar.position.z = -0.10;
    fixture.add(collar);
    var lens = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), shared.lensMat);
    lens.position.z = 0.08;
    lens.name = 'PineMarketWarmLens';
    fixture.add(lens);
    var halo = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 6), shared.haloMat);
    halo.position.z = 0.11;
    halo.scale.set(1.15, 0.9, 1.0);
    fixture.add(halo);
    group.add(fixture);
    group.updateMatrixWorld(true);
    var aimLocal = new THREE.Vector3(lx * 0.82, boardCenterY + 0.30, side * (D * 0.5 + 0.06));
    fixture.lookAt(group.localToWorld(aimLocal.clone()));
    return fixture;
  }

  function rotatedPostBox(x, y, z, yaw, lx, lz, bottom, top) {
    var cs = Math.cos(yaw), sn = Math.sin(yaw);
    var half = POST_SIZE * 0.5 + 0.03;
    var minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    [-1, 1].forEach(function (ix) {
      [-1, 1].forEach(function (iz) {
        var px = lx + ix * half, pz = lz + iz * half;
        var wx = x + px * cs + pz * sn;
        var wz = z - px * sn + pz * cs;
        if (wx < minX) minX = wx;
        if (wx > maxX) maxX = wx;
        if (wz < minZ) minZ = wz;
        if (wz > maxZ) maxZ = wz;
      });
    });
    return new THREE.Box3(
      new THREE.Vector3(minX, y + bottom, minZ),
      new THREE.Vector3(maxX, y + top, maxZ)
    );
  }

  /* ---------- factory ---------- */
  CC.createPineMarketSign = function (options) {
    ensureShared();
    options = options || {};
    var x = Number(options.x) || 0;
    var y = options.y == null ? 0 : (Number(options.y) || 0);
    var z = Number(options.z) || 0;
    var yaw = isFinite(Number(options.rotationY)) ? Number(options.rotationY) : 0;
    var legs = options.legs !== false;
    var cs = Math.cos(yaw), sn = Math.sin(yaw);

    var group = new THREE.Group();
    group.name = options.name || (legs ? 'PineMarketDispensarySign' : 'PineMarketDispensaryRoofSign');
    group.position.set(x, y, z);
    group.rotation.y = yaw;

    var shift = legs ? 0 : -1.5;
    var boardY = BOARD_Y_LEGS + shift;
    var boardTop = boardY + SIGN_H * 0.5;
    var boardBottom = boardY - SIGN_H * 0.5;

    // Board core, painted-white wood with dark weathered trim strips.
    var board = addBox(group, SIGN_W, SIGN_H, SIGN_D, shared.boardSideMat, 0, boardY, 0);
    board.name = 'PineMarketBoard';
    var trimMat = shared.woodMat;
    var faceMat = new THREE.MeshLambertMaterial({ map: signTexture(), color: 0xffffff });
    faceMat.name = 'pineMarketDispensaryFace';
    [1, -1].forEach(function (side) {
      var fz = side * (SIGN_D * 0.5 + 0.003);
      var face = new THREE.Mesh(new THREE.PlaneGeometry(SIGN_W, SIGN_H), faceMat);
      face.name = sceneFaceName(side);
      face.position.set(0, boardY, fz);
      if (side < 0) face.rotation.y = Math.PI;
      group.add(face);
      // Weathered wood trim strips framing each face.
      var tz = side * (SIGN_D * 0.5 + 0.012);
      addBox(group, SIGN_W + 0.04, 0.11, 0.09, trimMat, 0, boardTop - 0.045, tz);
      addBox(group, SIGN_W + 0.04, 0.11, 0.09, trimMat, 0, boardBottom + 0.045, tz);
      addBox(group, 0.11, SIGN_H, 0.09, trimMat, -SIGN_W * 0.5 + 0.045, boardY, tz);
      addBox(group, 0.11, SIGN_H, 0.09, trimMat, SIGN_W * 0.5 - 0.045, boardY, tz);
    });

    // Additive warm wash plane across the front face (toggles at night).
    var glow = new THREE.Mesh(new THREE.PlaneGeometry(SIGN_W, SIGN_H), shared.glowMat);
    glow.name = 'PineMarketNightGlow';
    glow.position.set(0, boardY, SIGN_D * 0.5 + 0.004);
    glow.renderOrder = 3;
    group.add(glow);

    // Heavy wooden support posts + rails and solid colliders.
    var obstacles = [];
    var poleBoxes = [];
    var postZ = -SIGN_D * 0.5 - POST_SIZE * 0.5 - 0.03;
    if (legs) {
      var postH = POST_TOP - POST_BOTTOM;
      var postCy = (POST_TOP + POST_BOTTOM) * 0.5;
      [-POST_X, POST_X].forEach(function (lx) {
        var post = addBox(group, POST_SIZE, postH, POST_SIZE, shared.woodMat, lx, postCy, postZ);
        post.name = 'PineMarketWoodPost';
        // back cross rails tying the posts to the board
      });
      [boardY - 0.56, boardY + 0.56].forEach(function (ry) {
        addBox(group, POST_SPACING + 0.30, 0.20, 0.16, shared.woodMat, 0, ry, postZ + 0.08);
      });

      if (options.colliders !== false && CC.World) {
        [-POST_X, POST_X].forEach(function (lx) {
          var wx = x + lx * cs + postZ * sn;
          var wz = z - lx * sn + postZ * cs;
          var obs = {
            x: wx, z: wz, r: POST_SIZE * 0.5 + 0.12,
            type: 'sign', name: 'PineMarketDispensary', y: y
          };
          obstacles.push(obs);
          if (!CC.World.obstacles) CC.World.obstacles = [];
          CC.World.obstacles.push(obs);
          var box = rotatedPostBox(x, y, z, yaw, lx, postZ, POST_BOTTOM, POST_TOP);
          poleBoxes.push(box);
          if (!CC.World.signColliderBoxes) CC.World.signColliderBoxes = [];
          CC.World.signColliderBoxes.push(box);
        });
        if (!CC.World.pineMarketSignColliders) CC.World.pineMarketSignColliders = [];
        poleBoxes.forEach(function (b) { CC.World.pineMarketSignColliders.push(b); });
      }
    }

    // Four evenly spaced hooded floodlights along the top edge.
    var lampXs = [-2.85, -0.95, 0.95, 2.85];
    var lamps = [];
    lampXs.forEach(function (lx) {
      lamps.push(makeFloodlight(group, lx, boardTop, boardY, 1, SIGN_D));
    });

    group.traverse(function (o) {
      o.userData = o.userData || {};
      o.userData.dynamic = true;
    });
    var info = {
      group: group,
      board: board,
      legs: legs,
      posts: legs ? group.children.filter(function (c) { return c.name === 'PineMarketWoodPost'; }) : [],
      lamps: lamps,
      colliders: obstacles,
      colliderBoxes: poleBoxes,
      x: x, y: y, z: z, rotationY: yaw,
      width: SIGN_W, height: SIGN_H, thickness: SIGN_D,
      boardCenterY: boardY,
      setNight: setPineMarketSignNight
    };
    group.userData.setNight = setPineMarketSignNight;
    group.userData.info = info;
    group.info = info;
    if (shared.signs.indexOf(group) < 0) shared.signs.push(group);
    if (CC.Weather && typeof CC.Weather.night === 'number') setPineMarketSignNight(CC.Weather.night);
    if (options.parent && options.parent.add) options.parent.add(group);
    else if (options.scene && options.scene.add) options.scene.add(group);
    return group;
  };

  function sceneFaceName(side) {
    return side > 0 ? 'PineMarketSignFaceFront' : 'PineMarketSignFaceBack';
  }

  CC.PineMarketSigns = shared.signs;
  window.createPineMarketSign = CC.createPineMarketSign;
})();
