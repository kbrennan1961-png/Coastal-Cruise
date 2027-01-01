/* GoldenDragonSign.js
 * 1998 PSX-style rooftop neon sign for the Golden Dragon Chinese restaurant.
 *
 * Reusable Three.js module. Origin (0, 0, 0) is the bottom center of the two
 * post base plates so the sign sits flush on a flat roof.
 *
 * API:
 *   const sign = createGoldenDragonSign({ isNight: false });
 *   scene.add(sign);
 *   sign.mountOnRoof(roofMeshOrBox, { x: 0, z: 0 }, rotationY);
 *   sign.setNightMode(isNight);
 *   sign.update(deltaTime);
 */
(function () {
  'use strict';

  const CC = (window.CC = window.CC || {});
  const THREE = window.THREE;
  if (!CC || !THREE) return;

  const TEX_W = 512, TEX_H = 256;
  const CAB_W = 8.2, CAB_H = 3.2, CAB_D = 0.6;
  const CAB_BOTTOM = 1.5, CAB_CY = CAB_BOTTOM + CAB_H * 0.5; // 3.1
  const POST_H = 1.5, POST_SIZE = 0.22, POST_X = 2.6;
  const PLATE_W = 0.65, PLATE_H = 0.15, PLATE_D = 2.0;
  const DRAGON_DEPTH = 0.35;
  const DRAGON_Z = 0.12;

  let faceTexCache = null;
  let backTexCache = null;
  let steelTexCache = null;
  let scaleTexCache = null;
  let cabinetTexCache = null;

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function pixelTexture(canvas, wrapRepeat) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = wrapRepeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = wrapRepeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  function fitText(g, text, maxSize, maxWidth, family, weight) {
    let size = maxSize;
    do {
      g.font = (weight || '900') + ' ' + size + 'px ' + family;
      if (g.measureText(text).width <= maxWidth) break;
      size--;
    } while (size > 8);
    g.font = (weight || '900') + ' ' + size + 'px ' + family;
    return size;
  }

  function roundRect(g, x, y, w, h, r) {
    r = Math.min(r, w * 0.5, h * 0.5);
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y);
    g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r);
    g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r);
    g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }

  function glowStroke(g, color, width, blur, drawPath) {
    g.save();
    g.strokeStyle = color;
    g.lineWidth = width;
    g.shadowColor = color;
    g.shadowBlur = blur;
    g.lineCap = 'butt';
    g.lineJoin = 'miter';
    drawPath();
    g.restore();
  }

  /* ---------- 512 x 256 procedurally painted neon sign face ---------- */
  function createFaceTexture() {
    if (faceTexCache) return faceTexCache;
    const c = makeCanvas(TEX_W, TEX_H);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;

    // Deep charcoal-black background with subtle PSX dither/grime.
    g.fillStyle = '#121417';
    g.fillRect(0, 0, TEX_W, TEX_H);
    let seed = 195803;
    const rnd = function () {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 850; i++) {
      const x = Math.floor(rnd() * TEX_W), y = Math.floor(rnd() * TEX_H);
      const v = rnd();
      g.fillStyle = v < 0.35 ? 'rgba(5,6,8,0.34)'
        : v < 0.7 ? 'rgba(42,46,50,0.22)'
          : v < 0.9 ? 'rgba(74,64,48,0.10)' : 'rgba(110,92,58,0.08)';
      g.fillRect(x, y, 1 + (rnd() < 0.2 ? 1 : 0), 1);
    }
    for (let i = 0; i < 90; i++) {
      const edge = Math.floor(rnd() * 4);
      let x, y;
      if (edge === 0) { x = rnd() * TEX_W; y = rnd() * 14; }
      else if (edge === 1) { x = rnd() * TEX_W; y = TEX_H - rnd() * 14; }
      else if (edge === 2) { x = rnd() * 14; y = rnd() * TEX_H; }
      else { x = TEX_W - rnd() * 14; y = rnd() * TEX_H; }
      g.fillStyle = rnd() < 0.5 ? 'rgba(91,56,34,0.20)' : 'rgba(3,4,6,0.32)';
      g.fillRect(Math.floor(x - 5), Math.floor(y - 3), 10 + Math.floor(rnd() * 8), 6);
    }

    // Chinese corner key-fret patterns (jade-green geometric meanders).
    function drawKeyFret(cx, cy, sx, sy) {
      g.save();
      g.translate(cx, cy);
      g.scale(sx, sy);
      const path = function () {
        g.beginPath();
        g.moveTo(2, 30);
        g.lineTo(2, 4);
        g.lineTo(64, 4);
        g.lineTo(64, 12);
        g.lineTo(52, 12);
        g.lineTo(52, 22);
        g.lineTo(32, 22);
        g.lineTo(32, 30);
        g.lineTo(22, 30);
        g.lineTo(22, 14);
        g.lineTo(42, 14);
        g.lineTo(42, 8);
        g.lineTo(14, 8);
        g.lineTo(14, 24);
        g.lineTo(58, 24);
        g.lineTo(58, 30);
        g.closePath();
      };
      glowStroke(g, '#38e078', 4, 7, path);
      glowStroke(g, '#9effc0', 1.4, 2, function () {
        // Re-trace with a crisp hot core.
        path();
      });
      g.restore();
    }
    drawKeyFret(20, 18, 1, 1);
    drawKeyFret(492, 18, -1, 1);
    drawKeyFret(20, 238, 1, -1);
    drawKeyFret(492, 238, -1, -1);

    // Neon border tubes: red top/bottom, jade green left.
    const topTube = function () {
      g.beginPath(); g.moveTo(12, 12); g.lineTo(500, 12);
    };
    const bottomTube = function () {
      g.beginPath(); g.moveTo(12, 244); g.lineTo(500, 244);
    };
    const leftTube = function () {
      g.beginPath(); g.moveTo(12, 12); g.lineTo(12, 244);
    };
    glowStroke(g, '#ff3b28', 5, 9, topTube);
    glowStroke(g, '#ff8a70', 1.6, 2, topTube);
    glowStroke(g, '#ff3b28', 5, 9, bottomTube);
    glowStroke(g, '#ff8a70', 1.6, 2, bottomTube);
    glowStroke(g, '#38e078', 5, 9, leftTube);
    glowStroke(g, '#a8ffc4', 1.6, 2, leftTube);

    // Main lettering: GOLDEN (warm gold) over DRAGON (red neon, white core).
    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    const latin = 'Impact, "Arial Black", "Arial Narrow", "DejaVu Sans Condensed", sans-serif';
    const mainCx = 218;

    fitText(g, 'GOLDEN', 82, 330, latin, '900');
    g.shadowColor = 'rgba(255, 198, 60, 0.78)';
    g.shadowBlur = 14;
    g.lineWidth = 5;
    g.strokeStyle = '#7c4512';
    g.strokeText('GOLDEN', mainCx, 80);
    g.fillStyle = '#ffd84d';
    g.fillText('GOLDEN', mainCx, 80);
    g.shadowBlur = 5;
    g.fillStyle = '#fff3b4';
    g.fillText('GOLDEN', mainCx, 79);

    fitText(g, 'DRAGON', 80, 332, latin, '900');
    g.shadowColor = 'rgba(255, 51, 34, 0.88)';
    g.shadowBlur = 16;
    g.lineWidth = 9;
    g.strokeStyle = '#ff3322';
    g.strokeText('DRAGON', mainCx, 171);
    g.shadowBlur = 6;
    g.fillStyle = '#ff3b28';
    g.fillText('DRAGON', mainCx, 171);
    g.shadowColor = 'rgba(255, 236, 205, 0.8)';
    g.shadowBlur = 4;
    g.fillStyle = '#fff0d2';
    g.fillText('DRAGON', mainCx, 171);
    g.restore();

    // Vertical gold-bordered plaque with traditional characters 金龍酒家.
    g.save();
    const plaqueX = 428, plaqueY = 48, plaqueW = 62, plaqueH = 160;
    g.fillStyle = '#15181a';
    g.fillRect(plaqueX, plaqueY, plaqueW, plaqueH);
    g.strokeStyle = '#d9a63d';
    g.lineWidth = 4;
    g.strokeRect(plaqueX + 1, plaqueY + 1, plaqueW - 2, plaqueH - 2);
    g.strokeStyle = '#ffe066';
    g.lineWidth = 1.5;
    g.strokeRect(plaqueX + 6, plaqueY + 6, plaqueW - 12, plaqueH - 12);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffe066';
    g.shadowColor = 'rgba(255, 224, 102, 0.85)';
    g.shadowBlur = 8;
    g.font = '900 34px "Noto Serif CJK SC", "Noto Sans CJK SC", "WenQuanYi Zen Hei", serif';
    const chars = ['金', '龍', '酒', '家'];
    chars.forEach(function (ch, i) {
      g.fillText(ch, plaqueX + plaqueW * 0.5, plaqueY + 25 + i * 36);
    });
    g.restore();

    faceTexCache = pixelTexture(c, false);
    faceTexCache.name = 'goldenDragonNeonFace';
    return faceTexCache;
  }

  function createBackTexture() {
    if (backTexCache) return backTexCache;
    const c = makeCanvas(64, 64);
    const g = c.getContext('2d');
    g.fillStyle = '#232629';
    g.fillRect(0, 0, 64, 64);
    for (let x = 0; x < 64; x++) {
      const r = x % 8;
      if (r === 0) g.fillStyle = 'rgba(8,9,10,0.55)';
      else if (r === 1) g.fillStyle = 'rgba(61,66,70,0.38)';
      else if (r === 6) g.fillStyle = 'rgba(19,21,23,0.32)';
      else if (r === 7) g.fillStyle = 'rgba(48,53,56,0.22)';
      else continue;
      g.fillRect(x, 0, 1, 64);
    }
    let seed = 88291;
    for (let i = 0; i < 160; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const x = seed % 64;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const y = seed % 64;
      g.fillStyle = i % 6 === 0 ? 'rgba(106,72,44,0.23)' : 'rgba(11,13,15,0.28)';
      g.fillRect(x, y, 1, 1);
    }
    backTexCache = pixelTexture(c, true);
    backTexCache.repeat.set(4, 1);
    backTexCache.name = 'goldenDragonCorrugatedBack';
    return backTexCache;
  }

  function createSteelTexture() {
    if (steelTexCache) return steelTexCache;
    const c = makeCanvas(64, 64);
    const g = c.getContext('2d');
    g.fillStyle = '#3b3f44';
    g.fillRect(0, 0, 64, 64);
    let seed = 61357;
    for (let i = 0; i < 680; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const x = seed % 64;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const y = seed % 64;
      const k = (seed >>> 11) % 12;
      if (k === 0) g.fillStyle = 'rgba(116,72,43,0.43)';
      else if (k === 1) g.fillStyle = 'rgba(146,93,54,0.30)';
      else if (k < 4) g.fillStyle = 'rgba(18,21,23,0.46)';
      else if (k < 7) g.fillStyle = 'rgba(94,101,107,0.30)';
      else g.fillStyle = 'rgba(47,52,56,0.34)';
      g.fillRect(x, y, 1, 1 + (k & 1));
    }
    g.fillStyle = 'rgba(13,15,17,0.32)';
    g.fillRect(9, 6, 1, 22); g.fillRect(29, 18, 1, 25);
    g.fillRect(47, 12, 1, 19); g.fillRect(56, 34, 2, 17);
    steelTexCache = pixelTexture(c, true);
    steelTexCache.name = 'goldenDragonWeatheredSteel';
    return steelTexCache;
  }

  function createCabinetTexture() {
    if (cabinetTexCache) return cabinetTexCache;
    const c = makeCanvas(64, 64);
    const g = c.getContext('2d');
    g.fillStyle = '#2a2d30';
    g.fillRect(0, 0, 64, 64);
    let seed = 50117;
    for (let i = 0; i < 520; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const x = seed % 64;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const y = seed % 64;
      const k = (seed >>> 10) % 10;
      if (k === 0) g.fillStyle = 'rgba(102,68,43,0.34)';
      else if (k < 3) g.fillStyle = 'rgba(10,12,14,0.44)';
      else if (k < 6) g.fillStyle = 'rgba(63,69,73,0.28)';
      else g.fillStyle = 'rgba(33,37,40,0.36)';
      g.fillRect(x, y, 1, 1 + (k & 1));
    }
    cabinetTexCache = pixelTexture(c, true);
    cabinetTexCache.name = 'goldenDragonCabinetMetal';
    return cabinetTexCache;
  }

  function createScaleTexture() {
    if (scaleTexCache) return scaleTexCache;
    const c = makeCanvas(64, 64);
    const g = c.getContext('2d');
    g.fillStyle = '#8c7d4b';
    g.fillRect(0, 0, 64, 64);
    // Staggered low-poly fish/dragon scale rows.
    for (let row = 0; row < 8; row++) {
      const y = row * 8;
      const off = (row & 1) ? 4 : 0;
      for (let col = -1; col < 9; col++) {
        const x = col * 8 + off;
        g.strokeStyle = 'rgba(52,45,23,0.65)';
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(x + 4, y + 4, 4.5, 0.15 * Math.PI, 0.85 * Math.PI);
        g.stroke();
        g.fillStyle = (row + col) % 2 ? 'rgba(184,166,102,0.28)' : 'rgba(112,98,54,0.34)';
        g.fillRect(x + 2, y + 1, 3, 2);
      }
    }
    g.fillStyle = 'rgba(45,39,20,0.34)';
    g.fillRect(9, 14, 1, 5); g.fillRect(37, 38, 1, 6); g.fillRect(55, 8, 1, 4);
    scaleTexCache = pixelTexture(c, true);
    scaleTexCache.name = 'goldenDragonScaleTexture';
    return scaleTexCache;
  }

  function addBox(parent, name, w, h, d, mat, x, y, z) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    m.receiveShadow = true;
    m.name = name || '';
    parent.add(m);
    return m;
  }

  function addBeam(parent, name, ax, ay, az, bx, by, bz, thickness, mat) {
    const a = new THREE.Vector3(ax, ay, az);
    const b = new THREE.Vector3(bx, by, bz);
    const dir = b.clone().sub(a);
    const len = dir.length();
    if (len < 0.001) return null;
    const m = new THREE.Mesh(new THREE.BoxGeometry(thickness, len, thickness), mat);
    m.position.copy(a).addScaledVector(dir, 0.5);
    dir.normalize();
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    m.castShadow = true;
    m.receiveShadow = true;
    m.name = name || '';
    parent.add(m);
    return m;
  }

  function pointsToShape(points) {
    const shape = new THREE.Shape();
    shape.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
    shape.closePath();
    return shape;
  }

  function extrudeShape(shape, depth, mat, name) {
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: depth,
      bevelEnabled: false,
      curveSegments: 1,
      steps: 1
    });
    geo.translate(0, 0, -depth * 0.5);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name || '';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // Build a tapered silhouette ribbon polygon from a point-width centreline.
  function ribbonPoints(centers, which, widthScale) {
    const ws = widthScale == null ? 1 : widthScale;
    const pts = [];
    for (let i = 0; i < centers.length; i++) {
      const p = centers[i];
      const prev = centers[Math.max(0, i - 1)];
      const next = centers[Math.min(centers.length - 1, i + 1)];
      let tx = next.x - prev.x, ty = next.y - prev.y;
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl; ty /= tl;
      const nx = -ty, ny = tx;
      const w = p.w * ws;
      const side = which === 'top' ? 1 : -1;
      pts.push([p.x + nx * w * side, p.y + ny * w * side]);
    }
    return pts;
  }

  function createDragonGeometry(materials) {
    const dragon = new THREE.Group();
    dragon.name = 'GoldenDragonEmblem';
    dragon.position.z = DRAGON_Z;

    const spine = [
      { x: -3.05, y: 5.24, w: 0.42 },
      { x: -2.25, y: 5.48, w: 0.44 },
      { x: -1.30, y: 5.59, w: 0.42 },
      { x: -0.30, y: 5.60, w: 0.40 },
      { x: 0.70, y: 5.52, w: 0.37 },
      { x: 1.60, y: 5.29, w: 0.33 },
      { x: 2.38, y: 4.92, w: 0.29 },
      { x: 3.00, y: 4.50, w: 0.25 },
      { x: 3.52, y: 4.12, w: 0.20 },
      { x: 3.96, y: 3.78, w: 0.15 },
      { x: 4.30, y: 3.52, w: 0.07 }
    ];
    const top = ribbonPoints(spine, 'top');
    const bottom = ribbonPoints(spine, 'bottom');
    const bodyPoly = top.concat(bottom.slice().reverse());
    const body = extrudeShape(pointsToShape(bodyPoly), DRAGON_DEPTH, materials.scale, 'GoldenDragonBody');
    dragon.add(body);

    // Warm cream/gold underbelly ribbon along the underside.
    const bellyOuter = ribbonPoints(spine, 'bottom', 1.0);
    const bellyInner = ribbonPoints(spine, 'bottom', 0.42);
    const belly = extrudeShape(pointsToShape(bellyOuter.concat(bellyInner.slice().reverse())),
      DRAGON_DEPTH + 0.03, materials.belly, 'GoldenDragonBelly');
    dragon.add(belly);

    // Head silhouette roaring toward the top-left.
    const headPts = [
      [-4.44, 5.88], [-4.02, 6.13], [-3.44, 6.18], [-2.96, 5.98],
      [-2.86, 5.62], [-2.98, 5.24], [-3.36, 5.06], [-3.88, 5.16],
      [-4.31, 5.28], [-3.84, 5.43], [-3.56, 5.55], [-3.78, 5.73],
      [-4.14, 5.68], [-4.36, 5.75]
    ];
    const head = extrudeShape(pointsToShape(headPts), DRAGON_DEPTH, materials.scale, 'GoldenDragonHead');
    dragon.add(head);

    // Low-poly horns, teeth and ears.
    function addHorn(ax, ay, bx, by) {
      addBeam(dragon, 'GoldenDragonHorn', ax, ay, 0, bx, by, 0, 0.13, materials.horn);
      addBeam(dragon, 'GoldenDragonHornTip', bx, by, 0,
        bx + (bx - ax) * 0.24, by + (by - ay) * 0.24, 0, 0.07, materials.neonGold);
    }
    addHorn(-3.55, 6.02, -3.28, 6.14);
    addHorn(-3.10, 6.00, -2.84, 6.11);
    // Small fangs at the open mouth.
    addBeam(dragon, 'GoldenDragonFang', -3.90, 5.70, 0.12, -3.86, 5.54, 0.12, 0.055, materials.belly);
    addBeam(dragon, 'GoldenDragonFang', -4.12, 5.63, -0.12, -4.08, 5.50, -0.12, 0.055, materials.belly);

    // Neon spine spikes alternating gold and jade green.
    for (let i = 0; i < spine.length; i++) {
      const p = spine[i];
      const prev = spine[Math.max(0, i - 1)];
      const next = spine[Math.min(spine.length - 1, i + 1)];
      let tx = next.x - prev.x, ty = next.y - prev.y;
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl; ty /= tl;
      const nx = -ty, ny = tx;
      const baseX = p.x + nx * p.w * 0.98;
      const baseY = p.y + ny * p.w * 0.98;
      const height = i === 0 ? 0.20 : Math.max(0.12, 0.26 - i * 0.014);
      const spike = new THREE.Mesh(
        new THREE.ConeGeometry(0.13, height, 4),
        i % 2 === 0 ? materials.neonGold : materials.neonJade
      );
      spike.position.set(baseX + nx * height * 0.5, baseY + ny * height * 0.5, 0);
      spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(nx, ny, 0).normalize());
      spike.castShadow = false;
      spike.name = 'GoldenDragonSpineSpike';
      dragon.add(spike);
    }

    // Front-face neon outline strips down the spine and along the belly ridge.
    const zFront = DRAGON_DEPTH * 0.5 + 0.012;
    for (let i = 0; i < top.length - 1; i++) {
      const mat = i % 2 === 0 ? materials.neonGold : materials.neonJade;
      addBeam(dragon, 'GoldenDragonSpineNeon',
        top[i][0], top[i][1], zFront, top[i + 1][0], top[i + 1][1], zFront, 0.05, mat);
      addBeam(dragon, 'GoldenDragonBellyNeon',
        bellyInner[i][0], bellyInner[i][1], zFront + 0.02,
        bellyInner[i + 1][0], bellyInner[i + 1][1], zFront + 0.02, 0.045,
        i % 2 === 0 ? materials.neonJade : materials.neonGold);
    }
    // Outline rim around the head silhouette.
    for (let i = 0; i < headPts.length; i++) {
      const a = headPts[i], b = headPts[(i + 1) % headPts.length];
      addBeam(dragon, 'GoldenDragonHeadNeon',
        a[0], a[1], zFront + 0.01, b[0], b[1], zFront + 0.01, 0.038,
        i % 2 === 0 ? materials.neonGold : materials.neonJade);
    }

    // Whiskers curling forward from the roaring snout.
    addBeam(dragon, 'GoldenDragonWhisker', -4.32, 5.78, zFront + 0.03,
      -4.43, 5.98, zFront + 0.03, 0.045, materials.neonGold);
    addBeam(dragon, 'GoldenDragonWhisker', -4.43, 5.98, zFront + 0.03,
      -4.30, 6.16, zFront + 0.03, 0.045, materials.neonGold);
    addBeam(dragon, 'GoldenDragonWhisker', -4.24, 5.34, zFront + 0.03,
      -4.42, 5.44, zFront + 0.03, 0.045, materials.neonJade);
    addBeam(dragon, 'GoldenDragonWhisker', -4.42, 5.44, zFront + 0.03,
      -4.35, 5.60, zFront + 0.03, 0.045, materials.neonJade);

    // Glowing eyes on both faces of the extruded head.
    [-1, 1].forEach(function (side, i) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.095, 5, 4),
        i === 0 ? materials.neonJade : materials.neonGold);
      eye.position.set(-3.64, 5.84, side * (DRAGON_DEPTH * 0.5 + 0.011));
      eye.name = 'GoldenDragonEye';
      eye.castShadow = false;
      dragon.add(eye);
    });

    // Small curved tail flame/whisker accent at the right tip.
    addBeam(dragon, 'GoldenDragonTailNeon', 4.28, 3.56, zFront,
      4.38, 3.70, zFront, 0.055, materials.neonGold);
    addBeam(dragon, 'GoldenDragonTailNeon', 4.29, 3.58, zFront,
      4.08, 3.45, zFront, 0.045, materials.neonJade);

    return dragon;
  }

  function buildSign() {
    const group = new THREE.Group();
    group.name = 'GoldenDragonRoofSign';

    const steelMat = new THREE.MeshLambertMaterial({
      color: 0xffffff, map: createSteelTexture(), flatShading: true
    });
    steelMat.name = 'goldenDragonWeatheredSteel';

    const cabinetMat = new THREE.MeshLambertMaterial({
      color: 0xffffff, map: createCabinetTexture(), flatShading: true
    });
    cabinetMat.name = 'goldenDragonCabinetMetal';

    const trimMat = new THREE.MeshLambertMaterial({ color: 0x3b3f44, flatShading: true });
    trimMat.name = 'goldenDragonTrimRivet';
    const rivetMat = new THREE.MeshLambertMaterial({ color: 0x50565b, flatShading: true });

    const backMat = new THREE.MeshLambertMaterial({
      color: 0xffffff, map: createBackTexture(), flatShading: true
    });
    backMat.name = 'goldenDragonCorrugatedBack';

    const faceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createFaceTexture(),
      emissiveMap: createFaceTexture(),
      emissive: new THREE.Color(0xfff1d6),
      emissiveIntensity: 0.15,
      roughness: 0.82,
      metalness: 0.05,
      flatShading: true
    });
    faceMat.name = 'goldenDragonNeonFaceMaterial';

    const scaleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: createScaleTexture(), emissive: new THREE.Color(0x4a3210),
      emissiveIntensity: 0.35, roughness: 0.86, metalness: 0.06, flatShading: true
    });
    scaleMat.name = 'goldenDragonOliveGoldScales';
    const bellyMat = new THREE.MeshStandardMaterial({
      color: 0xe8c872, emissive: new THREE.Color(0x5a441a), emissiveIntensity: 0.3,
      roughness: 0.84, metalness: 0.02, flatShading: true
    });
    bellyMat.name = 'goldenDragonCreamBelly';
    const hornMat = new THREE.MeshStandardMaterial({
      color: 0xd9c58c, emissive: new THREE.Color(0x4a3a18), emissiveIntensity: 0.3,
      roughness: 0.82, metalness: 0.03, flatShading: true
    });
    hornMat.name = 'goldenDragonHornCream';

    const dragonNeonGold = new THREE.MeshStandardMaterial({
      color: 0xffcf48,
      emissive: new THREE.Color(0xffcf48),
      emissiveIntensity: 0.15,
      roughness: 0.42,
      metalness: 0.05,
      flatShading: true
    });
    dragonNeonGold.name = 'goldenDragonNeonGold';
    const dragonNeonJade = new THREE.MeshStandardMaterial({
      color: 0x3cff88,
      emissive: new THREE.Color(0x3cff88),
      emissiveIntensity: 0.15,
      roughness: 0.42,
      metalness: 0.05,
      flatShading: true
    });
    dragonNeonJade.name = 'goldenDragonNeonJade';

    /* ---------- two short steel posts & roof base plates ---------- */
    [-POST_X, POST_X].forEach(function (x, i) {
      addBox(group, 'GoldenDragonBasePlate_' + i,
        PLATE_W, PLATE_H, PLATE_D, steelMat, x, PLATE_H * 0.5, 0);
      // Vertical post near the front edge of the base plate.
      addBox(group, 'GoldenDragonPost_' + i,
        POST_SIZE, POST_H, POST_SIZE, steelMat, x, POST_H * 0.5, 0.18);
      // Short angled rear A-frame kick-brace (0.16 m thick).
      addBeam(group, 'GoldenDragonKickBrace_' + i,
        x, 0.17, -0.86, x, 1.22, 0.17, 0.16, steelMat);
      // One horizontal cross-tie per post tying the post to the brace.
      addBeam(group, 'GoldenDragonCrossTie_' + i,
        x, 0.68, -0.16, x, 0.68, 0.20, 0.10, steelMat);
    });

    /* ---------- sign cabinet ---------- */
    addBox(group, 'GoldenDragonCabinet', CAB_W, CAB_H, CAB_D, cabinetMat,
      0, CAB_CY, 0);
    // Subtle riveted trim lip around the front perimeter.
    const lipZ = CAB_D * 0.5 - 0.005;
    const lipT = 0.14;
    addBox(group, 'GoldenDragonTrimTop', CAB_W + 0.06, lipT, 0.08, trimMat, 0, CAB_CY + CAB_H * 0.5 - lipT * 0.5, lipZ);
    addBox(group, 'GoldenDragonTrimBottom', CAB_W + 0.06, lipT, 0.08, trimMat, 0, CAB_CY - CAB_H * 0.5 + lipT * 0.5, lipZ);
    addBox(group, 'GoldenDragonTrimLeft', lipT, CAB_H + 0.06, 0.08, trimMat, -CAB_W * 0.5 + lipT * 0.5, CAB_CY, lipZ);
    addBox(group, 'GoldenDragonTrimRight', lipT, CAB_H + 0.06, 0.08, trimMat, CAB_W * 0.5 - lipT * 0.5, CAB_CY, lipZ);
    const rivetGeo = new THREE.BoxGeometry(0.09, 0.09, 0.045);
    for (let i = 0; i < 7; i++) {
      const rx = -CAB_W * 0.5 + 0.55 + i * ((CAB_W - 1.1) / 6);
      [1, -1].forEach(function (side) {
        const r = new THREE.Mesh(rivetGeo, rivetMat);
        r.position.set(rx, CAB_CY + side * (CAB_H * 0.5 - 0.07), lipZ + 0.055);
        r.name = 'GoldenDragonRivet';
        group.add(r);
      });
    }
    for (let i = 0; i < 4; i++) {
      const ry = CAB_CY - CAB_H * 0.5 + 0.52 + i * ((CAB_H - 1.04) / 3);
      [-1, 1].forEach(function (side) {
        const r = new THREE.Mesh(rivetGeo, rivetMat);
        r.position.set(side * (CAB_W * 0.5 - 0.07), ry, lipZ + 0.055);
        r.name = 'GoldenDragonRivet';
        group.add(r);
      });
    }

    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(CAB_W - 0.26, CAB_H - 0.26), faceMat);
    face.name = 'GoldenDragonFaceFront';
    face.position.set(0, CAB_CY, CAB_D * 0.5 + 0.012);
    face.castShadow = false;
    face.receiveShadow = false;
    group.add(face);

    const back = new THREE.Mesh(
      new THREE.PlaneGeometry(CAB_W - 0.12, CAB_H - 0.12), backMat);
    back.name = 'GoldenDragonBackPanel';
    back.position.set(0, CAB_CY, -CAB_D * 0.5 - 0.002);
    back.rotation.y = Math.PI;
    back.castShadow = false;
    back.receiveShadow = true;
    group.add(back);

    /* ---------- extruded low-poly Chinese dragon emblem ---------- */
    const dragon = createDragonGeometry({
      scale: scaleMat,
      belly: bellyMat,
      horn: hornMat,
      neonGold: dragonNeonGold,
      neonJade: dragonNeonJade
    });
    group.add(dragon);

    /* ---------- night neon spill lights ---------- */
    const warmLight = new THREE.PointLight(0xff6a2b, 0, 12);
    warmLight.name = 'GoldenDragonWarmLight';
    warmLight.position.set(0, CAB_CY, CAB_D * 0.5 + 1.0);
    warmLight.castShadow = false;
    warmLight.visible = false;
    group.add(warmLight);

    const jadeLight = new THREE.PointLight(0x38e078, 0, 12);
    jadeLight.name = 'GoldenDragonJadeLight';
    jadeLight.position.set(-3.15, 5.48, CAB_D * 0.5 + 1.0);
    jadeLight.castShadow = false;
    jadeLight.visible = false;
    group.add(jadeLight);

    /* ---------- day/night + animated dragon neon ---------- */
    let isNight = false;
    let nightApplied = false;
    let elapsed = 0;
    let borderFlicker = 0;
    let nextBorderFlicker = 3 + Math.random() * 5;

    function applyDayNight() {
      // The Golden Dragon neon stays lit in broad daylight as well as at
      // night; it needs to read clearly against the sunlit roof.
      if (!isNight) {
        const dayPulse = 1.08 + 0.12 * Math.sin(elapsed * Math.PI * 2 * 1.5);
        faceMat.emissiveIntensity = 1.05;
        dragonNeonGold.emissiveIntensity = dayPulse;
        dragonNeonJade.emissiveIntensity = dayPulse;
        scaleMat.emissiveIntensity = 0.38;
        bellyMat.emissiveIntensity = 0.34;
        hornMat.emissiveIntensity = 0.32;
        warmLight.visible = false;
        jadeLight.visible = false;
        warmLight.intensity = 0;
        jadeLight.intensity = 0;
        return;
      }
      const pulse = 1.425 + 0.425 * Math.sin(elapsed * Math.PI * 2 * 1.5);
      faceMat.emissiveIntensity = borderFlicker > 0 ? 1.08 : 1.45;
      dragonNeonGold.emissiveIntensity = pulse;
      dragonNeonJade.emissiveIntensity = pulse;
      scaleMat.emissiveIntensity = 0.6;
      bellyMat.emissiveIntensity = 0.52;
      hornMat.emissiveIntensity = 0.46;
      warmLight.visible = true;
      jadeLight.visible = true;
      warmLight.intensity = 1.5;
      jadeLight.intensity = 0.9;
    }

    function setNightMode(night) {
      const n = !!night;
      if (nightApplied && n === isNight) return isNight;
      isNight = n;
      nightApplied = true;
      if (isNight) {
        elapsed = 0;
        borderFlicker = 0;
        nextBorderFlicker = 3 + Math.random() * 5;
      } else {
        borderFlicker = 0;
      }
      group.userData.isNight = isNight;
      applyDayNight();
      return isNight;
    }

    function update(dt) {
      const step = Number(dt);
      if (!(step > 0)) {
        if (!isNight) applyDayNight();
        return;
      }
      if (!isNight) {
        elapsed += step;
        applyDayNight();
        return;
      }
      elapsed += step;
      if (borderFlicker > 0) {
        borderFlicker -= step;
        if (borderFlicker <= 0) {
          borderFlicker = 0;
          nextBorderFlicker = 3 + Math.random() * 6;
        }
      } else {
        nextBorderFlicker -= step;
        if (nextBorderFlicker <= 0) {
          borderFlicker = 0.05 + Math.random() * 0.12;
        }
      }
      applyDayNight();
    }

    /* ---------- roof snapshot + box colliders ---------- */
    const localColliders = [
      // Left post assembly
      new THREE.Box3(new THREE.Vector3(-POST_X - 0.55, 0, -1.08),
        new THREE.Vector3(-POST_X + 0.55, POST_H, 1.08)),
      // Right post assembly
      new THREE.Box3(new THREE.Vector3(POST_X - 0.55, 0, -1.08),
        new THREE.Vector3(POST_X + 0.55, POST_H, 1.08)),
      // Main sign cabinet
      new THREE.Box3(new THREE.Vector3(-CAB_W * 0.5, CAB_BOTTOM, -CAB_D * 0.5),
        new THREE.Vector3(CAB_W * 0.5, CAB_BOTTOM + CAB_H, CAB_D * 0.5))
    ];
    const colliders = localColliders.map(function (b) { return b.clone(); });

    function refreshColliders() {
      group.updateMatrixWorld(true);
      for (let i = 0; i < localColliders.length; i++) {
        const world = new THREE.Box3().copy(localColliders[i]).applyMatrix4(group.matrixWorld);
        colliders[i].copy(world);
      }
      if (CC.World) {
        if (!CC.World.goldenDragonSignColliders) CC.World.goldenDragonSignColliders = [];
        if (!CC.World.signColliderBoxes) CC.World.signColliderBoxes = [];
        for (let i = 0; i < colliders.length; i++) {
          if (CC.World.goldenDragonSignColliders.indexOf(colliders[i]) < 0) {
            CC.World.goldenDragonSignColliders.push(colliders[i]);
          }
          if (CC.World.signColliderBoxes.indexOf(colliders[i]) < 0) {
            CC.World.signColliderBoxes.push(colliders[i]);
          }
        }
      }
    }

    function mountOnRoof(roofMeshOrBox, offset = {}, rotationY = 0) {
      const box = new THREE.Box3();
      if (roofMeshOrBox && roofMeshOrBox.isBox3) {
        box.copy(roofMeshOrBox);
      } else if (roofMeshOrBox) {
        if (roofMeshOrBox.updateWorldMatrix) roofMeshOrBox.updateWorldMatrix(true, true);
        box.setFromObject(roofMeshOrBox);
      }
      if (box.isEmpty()) return group;
      const center = box.getCenter(new THREE.Vector3());
      const ox = Number(offset && offset.x) || 0;
      const oz = Number(offset && offset.z) || 0;
      group.position.set(center.x + ox, box.max.y, center.z + oz);
      group.rotation.y = isFinite(Number(rotationY)) ? Number(rotationY) : 0;
      group.updateMatrixWorld(true);
      refreshColliders();
      return group;
    }

    group.mountOnRoof = mountOnRoof;
    group.setNightMode = setNightMode;
    group.update = update;
    group.refreshColliders = refreshColliders;
    group.colliders = colliders;
    group.userData.isNight = false;
    group.userData.colliders = colliders;
    group.userData.faceMat = faceMat;
    group.userData.dragonNeonGold = dragonNeonGold;
    group.userData.dragonNeonJade = dragonNeonJade;
    group.userData.warmLight = warmLight;
    group.userData.jadeLight = jadeLight;
    group.userData.mountOnRoof = mountOnRoof;
    group.userData.setNightMode = setNightMode;
    group.userData.update = update;
    group.userData.refreshColliders = refreshColliders;
    group.userData.info = {
      width: CAB_W, height: CAB_H, cabinetDepth: CAB_D,
      totalHeight: 6.2, postHeight: POST_H,
      dragonWidth: 8.8, dragonHeight: 2.8, dragonDepth: DRAGON_DEPTH,
      face: face, back: back, dragon: dragon,
      colliders: colliders
    };

    group.userData.batchableRoot = true;
    group.traverse(function (o) {
      if (!o.userData) o.userData = {};
      o.userData.goldenDragonSign = true;
    });

    setNightMode(false);
    return group;
  }

  function createGoldenDragonSign(options = {}) {
    const opts = options || {};
    const group = buildSign();
    if (opts.name) group.name = String(opts.name);
    const x = Number(opts.x), y = Number(opts.y), z = Number(opts.z);
    if (isFinite(x)) group.position.x = x;
    if (isFinite(y)) group.position.y = y;
    if (isFinite(z)) group.position.z = z;
    if (isFinite(Number(opts.rotationY))) group.rotation.y = Number(opts.rotationY);
    if (opts.parent && typeof opts.parent.add === 'function') opts.parent.add(group);
    else if (opts.scene && typeof opts.scene.add === 'function') opts.scene.add(group);
    if (opts.isNight === true) group.setNightMode(true);
    group.updateMatrixWorld(true);
    group.refreshColliders();
    return group;
  }

  CC.createGoldenDragonSign = createGoldenDragonSign;
  window.createGoldenDragonSign = createGoldenDragonSign;
})();
