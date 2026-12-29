/* Coastal Cruise - Salty Paws Dog Park roadside sign.
 *
 * Procedural low-poly PSX-style 3D sign asset:
 *   - two weathered wooden support poles (spaced 4.2 units, planted below y=0)
 *   - a dark wood-trimmed 4.8 x 1.6 x 0.15 signboard with a crisp 256x96
 *     NearestFilter canvas texture on both faces
 *   - two overhead gooseneck flood fixtures with warm emissive bulbs, a soft
 *     point light and baked additive glow planes for night illumination
 *   - solid pole colliders pushed into CC.World.obstacles / signColliderBoxes
 *
 * Usage: CC.createSaltyPawsSign(x, y, z, rotationY) returns a THREE.Group.
 */
(function () {
  'use strict';

  var CC = (window.CC = window.CC || {});
  var THREE = window.THREE;
  if (!CC || !THREE) return;

  var TEX_W = 256;
  var TEX_H = 96;
  var SIGN_W = 4.8;
  var SIGN_H = 1.6;
  var SIGN_D = 0.15;
  var BOARD_Y = 3.4;          // board spans y = 2.6 .. 4.2 (raised ~2 ft)
  var POLE_SPACING = 4.2;
  var POLE_OFFSET = POLE_SPACING * 0.5;
  var POLE_TOP = 4.30;
  var POLE_BOTTOM = -0.42;
  var POLE_SIZE = 0.24;

  /* 5x7 block/pixel alphabet for the two sign lines. */
  var PIXEL_FONT = {
    'A': ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
    'D': ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
    'E': ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
    'G': ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
    'K': ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
    'L': ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
    'M': ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
    'O': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
    'P': ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
    'R': ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
    'S': ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
    'T': ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
    'W': ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
    'Y': ['10001', '10001', '01010', '00100', '00100', '00100', '00100']
  };

  function pxTextWidth(text, scale) {
    return (text.length * 6 - 1) * scale;
  }

  function drawPixelText(g, text, centerX, topY, scale, color) {
    var x = Math.round(centerX - pxTextWidth(text, scale) * 0.5);
    g.fillStyle = color;
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (ch === ' ') { x += 6 * scale; continue; }
      var glyph = PIXEL_FONT[ch];
      if (!glyph) { x += 6 * scale; continue; }
      for (var row = 0; row < 7; row++) {
        var line = glyph[row];
        for (var col = 0; col < 5; col++) {
          if (line.charAt(col) === '1') {
            g.fillRect(x + col * scale, topY + row * scale, scale, scale);
          }
        }
      }
      x += 6 * scale;
    }
  }

  function drawPaw(g, cx, cy, rot) {
    g.save();
    g.translate(cx, cy);
    g.rotate(rot || 0);
    g.fillStyle = '#171411';
    // Main pad: rounded heart-ish pad built from an ellipse + lower lobe.
    g.beginPath();
    g.ellipse(0, 6.5, 8.8, 6.6, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(0, 3.6, 7.1, 4.3, 0, 0, Math.PI * 2);
    g.fill();
    // Four toe pads.
    var toes = [
      [-8.7, -5.0, 3.0, 4.2, -0.42],
      [-3.1, -10.2, 3.2, 4.5, -0.14],
      [3.1, -10.2, 3.2, 4.5, 0.14],
      [8.7, -5.0, 3.0, 4.2, 0.42]
    ];
    for (var i = 0; i < toes.length; i++) {
      var t = toes[i];
      g.save();
      g.translate(t[0], t[1]);
      g.rotate(t[4]);
      g.beginPath();
      g.ellipse(0, 0, t[2], t[3], 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    g.restore();
  }

  function paintWeatheredPlanks(g) {
    // Weathered off-white painted wooden planks.
    g.fillStyle = '#e5dfcc';
    g.fillRect(0, 0, TEX_W, TEX_H);
    var plankH = 24;
    var plankTones = ['#e9e3d2', '#e2dbc7', '#e7e1ce', '#ddd6c0'];
    for (var p = 0; p < 4; p++) {
      var y0 = p * plankH;
      g.fillStyle = plankTones[p];
      g.fillRect(0, y0, TEX_W, plankH);
      // Subtle horizontal wood grain / brushed paint streaks.
      var seed = 1307 + p * 919;
      for (var s = 0; s < 34; s++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        var sx = (seed >>> 20) % TEX_W;
        var sy = y0 + 2 + ((seed >>> 8) % (plankH - 5));
        var len = 8 + ((seed >>> 3) % 42);
        g.fillStyle = (s & 1) ? 'rgba(118,103,78,0.10)' : 'rgba(255,252,240,0.16)';
        g.fillRect(sx, sy, len, 1);
      }
      // Plank seams with a thin shadow and paint lip highlight.
      if (p > 0) {
        g.fillStyle = 'rgba(75,59,41,0.58)';
        g.fillRect(0, y0, TEX_W, 1);
        g.fillStyle = 'rgba(255,250,235,0.34)';
        g.fillRect(0, y0 + 1, TEX_W, 1);
      }
      // Coastal wear: chipped paint, knots and scuffs along the plank edges.
      for (var w = 0; w < 9; w++) {
        seed = (seed * 1103515245 + 12345) >>> 0;
        var wx = (seed >>> 18) % TEX_W;
        var wy = y0 + 1 + ((seed >>> 9) % (plankH - 3));
        var ww = 1 + ((seed >>> 5) % 5);
        var wh = 1 + ((seed >>> 2) % 2);
        g.fillStyle = (w % 3 === 0) ? 'rgba(112,91,64,0.28)' : 'rgba(126,116,98,0.22)';
        g.fillRect(wx, wy, ww, wh);
      }
    }
    // Slight edge grime and salt/weather staining at the bottom corners.
    g.fillStyle = 'rgba(87,98,82,0.11)';
    g.fillRect(0, TEX_H - 9, TEX_W, 9);
    g.fillStyle = 'rgba(104,88,61,0.22)';
    g.fillRect(0, 0, 2, TEX_H);
    g.fillRect(TEX_W - 2, 0, 2, TEX_H);
    g.fillRect(0, 0, TEX_W, 2);
    g.fillRect(0, TEX_H - 2, TEX_W, 2);
    // Small dark nail heads at the plank ends.
    g.fillStyle = 'rgba(55,46,35,0.6)';
    for (var n = 0; n < 4; n++) {
      var ny = n * plankH + 11;
      g.fillRect(9, ny, 2, 2);
      g.fillRect(TEX_W - 11, ny, 2, 2);
    }
  }

  function makeCanvasTexture(canvas) {
    var tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  var signTextureCache = null;
  function signTexture() {
    if (signTextureCache) return signTextureCache;
    var canvas = document.createElement('canvas');
    canvas.width = TEX_W;
    canvas.height = TEX_H;
    var g = canvas.getContext('2d');
    paintWeatheredPlanks(g);

    // Flanking dog paw prints.
    drawPaw(g, 23, 49, -0.15);
    drawPaw(g, TEX_W - 23, 49, 0.15);

    // Bold black pixel lettering on two lines.
    drawPixelText(g, 'SALTY PAWS', TEX_W * 0.5, 20, 3, '#171411');
    drawPixelText(g, 'DOG PARK', TEX_W * 0.5, 54, 3, '#171411');

    signTextureCache = makeCanvasTexture(canvas);
    return signTextureCache;
  }

  var gateTextureCache = {};
  function gateSignTexture(text) {
    var key = String(text || '').toUpperCase();
    if (gateTextureCache[key]) return gateTextureCache[key];
    var canvas = document.createElement('canvas');
    canvas.width = TEX_W;
    canvas.height = TEX_H;
    var g = canvas.getContext('2d');
    paintWeatheredPlanks(g);
    // Paw prints flank the single gate-sign line.
    drawPaw(g, 23, 49, -0.15);
    drawPaw(g, TEX_W - 23, 49, 0.15);
    drawPixelText(g, key, TEX_W * 0.5, 36, 3, '#171411');
    gateTextureCache[key] = makeCanvasTexture(canvas);
    return gateTextureCache[key];
  }

  var warmGlowTextureCache = null;
  function warmGlowTexture() {
    if (warmGlowTextureCache) return warmGlowTextureCache;
    var c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(64, 4, 2, 64, 4, 72);
    grad.addColorStop(0, 'rgba(255,226,170,0.58)');
    grad.addColorStop(0.42, 'rgba(255,215,150,0.24)');
    grad.addColorStop(1, 'rgba(255,205,130,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 64);
    var tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    warmGlowTextureCache = tex;
    return tex;
  }

  function beamBetween(group, a, b, radius, material) {
    var dir = b.clone().sub(a);
    var len = dir.length();
    if (len < 0.001) return null;
    var mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 6), material);
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    dir.normalize();
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  CC.createSaltyPawsSign = function (x, y, z, rotationY) {
    x = Number(x) || 0;
    z = Number(z) || 0;
    if (y == null || !isFinite(Number(y))) {
      y = (typeof CC.heightAt === 'function') ? CC.heightAt(x, z) : 0;
    }
    y = Number(y) || 0;
    var yaw = isFinite(Number(rotationY)) ? Number(rotationY) : 0;
    var cs = Math.cos(yaw), sn = Math.sin(yaw);

    var group = new THREE.Group();
    group.name = 'SaltyPawsSign';
    group.position.set(x, y, z);
    group.rotation.y = yaw;

    var trimMat = new THREE.MeshStandardMaterial({ color: 0x3d2b1c, roughness: 0.92, metalness: 0.0 });
    trimMat.name = 'saltyPawsTrim';
    var poleMat = new THREE.MeshStandardMaterial({ color: 0x6b4d32, roughness: 0.95, metalness: 0.0 });
    poleMat.name = 'saltyPawsWoodPole';
    var poleCapMat = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.94, metalness: 0.0 });
    var faceMat = new THREE.MeshLambertMaterial({ map: signTexture(), color: 0xffffff });
    faceMat.name = 'saltyPawsSignFace';
    var metalMat = new THREE.MeshStandardMaterial({ color: 0x353a3c, roughness: 0.52, metalness: 0.55 });
    metalMat.name = 'saltyPawsLampMetal';
    var hoodMat = new THREE.MeshStandardMaterial({
      color: 0x2e3336, roughness: 0.48, metalness: 0.55, side: THREE.DoubleSide
    });
    var bulbMat = new THREE.MeshStandardMaterial({
      color: 0xffdd99, emissive: 0xffdd99, emissiveIntensity: 1.2, roughness: 0.35, metalness: 0.05
    });
    bulbMat.name = 'saltyPawsWarmBulb';
    var lampGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffdd99, transparent: true, opacity: 0.02,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    var washGlowMat = new THREE.MeshBasicMaterial({
      map: warmGlowTexture(), transparent: true, opacity: 0.0,
      blending: THREE.AdditiveBlending, depthWrite: false
    });

    // Board body / dark wood trim frame.
    var board = new THREE.Mesh(new THREE.BoxGeometry(SIGN_W, SIGN_H, SIGN_D), trimMat);
    board.name = 'SaltyPawsSignBoard';
    board.position.set(0, BOARD_Y, 0);
    board.castShadow = true;
    board.receiveShadow = true;
    group.add(board);
    // Subtle proud frame strips around the front and back faces.
    [1, -1].forEach(function (side) {
      var fz = side * (SIGN_D * 0.5 + 0.012);
      group.add(trimStrip(SIGN_W + 0.04, 0.12, 0.06, trimMat, 0, BOARD_Y + SIGN_H * 0.5 - 0.02, fz));
      group.add(trimStrip(SIGN_W + 0.04, 0.12, 0.06, trimMat, 0, BOARD_Y - SIGN_H * 0.5 + 0.02, fz));
      group.add(trimStrip(0.12, SIGN_H, 0.06, trimMat, -SIGN_W * 0.5 + 0.02, BOARD_Y, fz));
      group.add(trimStrip(0.12, SIGN_H, 0.06, trimMat, SIGN_W * 0.5 - 0.02, BOARD_Y, fz));
    });

    // Front and back painted faces, inset inside the dark wood trim.
    var faceW = SIGN_W - 0.24, faceH = SIGN_H - 0.22;
    var faceFront = new THREE.Mesh(new THREE.PlaneGeometry(faceW, faceH), faceMat);
    faceFront.name = 'SaltyPawsSignFaceFront';
    faceFront.position.set(0, BOARD_Y, SIGN_D * 0.5 + 0.014);
    group.add(faceFront);
    var faceBack = new THREE.Mesh(new THREE.PlaneGeometry(faceW, faceH), faceMat);
    faceBack.name = 'SaltyPawsSignFaceBack';
    faceBack.position.set(0, BOARD_Y, -SIGN_D * 0.5 - 0.014);
    faceBack.rotation.y = Math.PI;
    group.add(faceBack);

    // Soft additive warm wash planes over both faces (subtle in daylight).
    var washFront = new THREE.Mesh(new THREE.PlaneGeometry(faceW, faceH), washGlowMat);
    washFront.position.set(0, BOARD_Y + 0.04, SIGN_D * 0.5 + 0.019);
    washFront.renderOrder = 2;
    group.add(washFront);
    var washBack = new THREE.Mesh(new THREE.PlaneGeometry(faceW, faceH), washGlowMat);
    washBack.position.set(0, BOARD_Y + 0.04, -SIGN_D * 0.5 - 0.019);
    washBack.rotation.y = Math.PI;
    washBack.renderOrder = 2;
    group.add(washBack);

    // Two wooden support poles extending below y=0 into uneven terrain.
    var poleZ = -SIGN_D * 0.5 - 0.14;
    var poleH = POLE_TOP - POLE_BOTTOM;
    var poleCy = (POLE_TOP + POLE_BOTTOM) * 0.5;
    var poleMeshes = [];
    [-POLE_OFFSET, POLE_OFFSET].forEach(function (lx) {
      var pole = new THREE.Mesh(new THREE.BoxGeometry(POLE_SIZE, poleH, POLE_SIZE), poleMat);
      pole.name = 'SaltyPawsSignPole';
      pole.position.set(lx, poleCy, poleZ);
      pole.castShadow = true;
      pole.receiveShadow = true;
      group.add(pole);
      poleMeshes.push(pole);
      var cap = new THREE.Mesh(new THREE.BoxGeometry(POLE_SIZE + 0.08, 0.08, POLE_SIZE + 0.08), poleCapMat);
      cap.position.set(lx, POLE_TOP + 0.03, poleZ);
      cap.castShadow = true;
      group.add(cap);
      // Small mounting cleat where the board meets each pole.
      var cleat = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.11), trimMat);
      cleat.position.set(lx, BOARD_Y, -SIGN_D * 0.5 - 0.045);
      cleat.castShadow = true;
      group.add(cleat);
    });
    // Back cross-rails tying the poles to the signboard.
    [BOARD_Y - 0.48, BOARD_Y + 0.48].forEach(function (ry) {
      group.add(trimStrip(POLE_SPACING + 0.22, 0.14, 0.10, trimMat, 0, ry, poleZ + 0.04));
    });

    // Two overhead gooseneck hooded floodlights pointing down at the face.
    var lamps = [];
    var bulbs = [];
    var glows = [];
    [-1, 1].forEach(function (side) {
      var lx = side * 1.42;
      // Mount plate on the top edge.
      var mount = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.14), metalMat);
      mount.position.set(lx, BOARD_Y + SIGN_H * 0.5 + 0.02, 0.01);
      group.add(mount);
      // Gooseneck arm: three low-poly bent segments reaching forward/down.
      var a = new THREE.Vector3(lx, BOARD_Y + SIGN_H * 0.5 + 0.11, 0.0);
      var b = new THREE.Vector3(lx, BOARD_Y + SIGN_H * 0.5 + 0.31, 0.20);
      var c = new THREE.Vector3(lx, BOARD_Y + SIGN_H * 0.5 + 0.29, 0.48);
      var d = new THREE.Vector3(lx, BOARD_Y + SIGN_H * 0.5 + 0.02, 0.77);
      beamBetween(group, a, b, 0.045, metalMat);
      beamBetween(group, b, c, 0.045, metalMat);
      beamBetween(group, c, d, 0.045, metalMat);
      // Rounded elbow joints.
      [b, c].forEach(function (pt) {
        var joint = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), metalMat);
        joint.position.copy(pt);
        group.add(joint);
      });

      var fixture = new THREE.Group();
      fixture.position.copy(d);
      // Hooded shade: open cone with mouth aimed along local +Z at the board.
      var hoodGeo = new THREE.CylinderGeometry(0.23, 0.11, 0.24, 8, 1, true);
      hoodGeo.rotateX(Math.PI / 2);
      var hood = new THREE.Mesh(hoodGeo, hoodMat);
      hood.position.z = 0.03;
      hood.castShadow = true;
      fixture.add(hood);
      var collar = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.13, 0.08, 8), metalMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.z = -0.10;
      fixture.add(collar);
      var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.082, 8, 6), bulbMat);
      bulb.position.z = 0.08;
      fixture.add(bulb);
      var glow = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 6), lampGlowMat);
      glow.position.z = 0.11;
      glow.scale.set(1.15, 0.9, 1.0);
      fixture.add(glow);
      group.add(fixture);
      group.updateMatrixWorld(true);
      var aimLocal = new THREE.Vector3(side * 0.42, BOARD_Y + 0.12, SIGN_D * 0.5 + 0.03);
      fixture.lookAt(group.localToWorld(aimLocal.clone()));
      lamps.push(fixture);
      bulbs.push(bulb);
      glows.push(glow);
    });

    // One soft warm point light in front of the board (no shadows, short range).
    var warmLight = new THREE.PointLight(0xffddaa, 0.15, 8.5, 2);
    warmLight.position.set(0, BOARD_Y + 0.1, 1.05);
    group.add(warmLight);

    // Solid world colliders for the two support poles.
    var obstacles = [];
    var poleBoxes = [];
    var boxSize = new THREE.Vector3(POLE_SIZE + 0.10, poleH, POLE_SIZE + 0.10);
    [-POLE_OFFSET, POLE_OFFSET].forEach(function (lx) {
      var wx = x + lx * cs + poleZ * sn;
      var wz = z - lx * sn + poleZ * cs;
      var obs = { x: wx, z: wz, r: POLE_SIZE * 0.5 + 0.12, type: 'sign', name: 'SaltyPawsDogPark', y: y };
      obstacles.push(obs);
      if (CC.World) {
        if (!CC.World.obstacles) CC.World.obstacles = [];
        CC.World.obstacles.push(obs);
      }
      var box = new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(wx, y + (POLE_TOP + POLE_BOTTOM) * 0.5, wz),
        boxSize
      );
      poleBoxes.push(box);
      if (CC.World) {
        if (!CC.World.signColliderBoxes) CC.World.signColliderBoxes = [];
        CC.World.signColliderBoxes.push(box);
      }
    });

    group.traverse(function (o) {
      o.userData = o.userData || {};
      o.userData.dynamic = true;
    });

    var info = {
      group: group,
      board: board,
      faceFront: faceFront,
      faceBack: faceBack,
      poles: poleMeshes,
      lamps: lamps,
      bulbs: bulbs,
      glows: glows,
      light: warmLight,
      washMaterial: washGlowMat,
      colliders: obstacles,
      poleBoxes: poleBoxes,
      x: x, y: y, z: z, rotationY: yaw,
      width: SIGN_W, height: SIGN_H, thickness: SIGN_D,
      _lastNight: -1,
      setNight: function (night) {
        var n = Math.max(0, Math.min(1, Number(night) || 0));
        if (Math.abs(n - info._lastNight) < 0.01) return;
        info._lastNight = n;
        bulbMat.emissiveIntensity = 0.65 + n * 2.8;
        bulbMat.color.setRGB(1.0, 0.87 + n * 0.04, 0.60 + n * 0.06);
        lampGlowMat.opacity = 0.02 + n * 0.5;
        washGlowMat.opacity = n * 0.48;
        warmLight.intensity = 0.12 + n * 2.25;
      }
    };
    group.userData.setNight = info.setNight;
    group.userData.info = info;
    group.setNight = info.setNight;
    group.info = info;
    if (CC.Weather && typeof CC.Weather.night === 'number') info.setNight(CC.Weather.night);
    return group;
  };

  function trimStrip(w, h, d, material, x, y, z) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  /* Smaller painted board for the dog-park chain-link gates. */
  CC.createSaltyPawsGateSign = function (text, opts) {
    opts = opts || {};
    var label = String(text || 'DOG PARK').toUpperCase();
    var faceW = opts.faceWidth || 2.24;
    var faceH = faceW * (TEX_H / TEX_W);
    var boardW = faceW + 0.14;
    var boardH = faceH + 0.14;
    var depth = opts.depth || 0.09;
    var group = new THREE.Group();
    group.name = 'SaltyPawsGateSign_' + label.replace(/[^A-Z0-9]+/g, '_');
    var trimMat = new THREE.MeshStandardMaterial({ color: 0x3d2b1c, roughness: 0.92, metalness: 0.0 });
    var tex = gateSignTexture(label);
    var faceMat = new THREE.MeshLambertMaterial({ map: tex, color: 0xffffff });
    faceMat.name = 'saltyPawsGateSignFace_' + label;
    var board = new THREE.Mesh(new THREE.BoxGeometry(boardW, boardH, depth), trimMat);
    board.castShadow = true;
    board.receiveShadow = true;
    group.add(board);
    var front = new THREE.Mesh(new THREE.PlaneGeometry(faceW, faceH), faceMat);
    front.position.z = depth * 0.5 + 0.004;
    group.add(front);
    var back = new THREE.Mesh(new THREE.PlaneGeometry(faceW, faceH), faceMat);
    back.position.z = -depth * 0.5 - 0.004;
    back.rotation.y = Math.PI;
    group.add(back);
    group.traverse(function (o) {
      o.userData = o.userData || {};
      o.userData.dynamic = true;
    });
    group.userData.width = boardW;
    group.userData.height = boardH;
    return group;
  };

  window.createSaltyPawsSign = CC.createSaltyPawsSign;
  window.createSaltyPawsGateSign = CC.createSaltyPawsGateSign;
})();
