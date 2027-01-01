/* NoTellMotelSign.js
 * Self-contained ES module for a weathered late-90s PSX roadside neon sign:
 * "NO TELL MOTEL" on a tall rusted sheet-metal cabinet carried by two steel
 * lattice posts. The front face is one custom ShaderMaterial combining a
 * riveted/grungy metal backing with four independent pixel-art neon masks:
 *   Channel A  NO TELL                  (hot magenta-pink)
 *   Channel B  MOTEL                    (warm red-coral)
 *   Channel C  HOURLY RATES AVAILABLE   (electric cyan)
 *   Channel D  winking "shhh" pin-up    (yellow / pink / cyan line art)
 *
 * Origin (0, 0, 0) is the bottom-centre of the two support posts on ground.
 *
 * API:
 *   const sign = createNoTellMotelSign({ legHeight: 4.2, isNight: false });
 *   scene.add(sign.group);
 *   sign.update(elapsedTime, deltaTime);
 *   sign.setNightMode(isNight, intensity);
 *   sign.colliders // two THREE.Box3 post bounds in local space
 */
import * as THREE from 'three';

const CABINET_W = 8.4;
const CABINET_H = 4.4;
const CABINET_D = 0.65;
const POST_SPACING = 2.4;
const DEFAULT_LEG_HEIGHT = 4.2;
const FACE_W = 512;
const FACE_H = 256;

const FONT_STACK = 'Impact, "Arial Black", "Arial Narrow", "DejaVu Sans Condensed", sans-serif';
const COLORS = {
  noTell: '#ff33aa',
  noTellCore: '#fff0fb',
  motel: '#ff3b30',
  motelCore: '#fff0e6',
  hourly: '#33e6ff',
  hourlyCore: '#e8ffff',
  hair: '#ffcc44',
  hairCore: '#fff8d6',
  top: '#ff44aa',
  topCore: '#ffe4f4',
  shorts: '#33ddff',
  shortsCore: '#e8fcff'
};

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function canvasTexture(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function seedRandom(seed) {
  let a = seed >>> 0;
  return function () {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash01(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function fitFont(g, text, maxSize, maxWidth) {
  let size = Math.max(8, maxSize | 0);
  do {
    g.font = '900 ' + size + 'px ' + FONT_STACK;
    if (g.measureText(text).width <= maxWidth) break;
    size--;
  } while (size > 8);
  return size;
}

/* ---------- rusted cabinet backing ---------- */
function drawRustedBacking(g) {
  g.imageSmoothingEnabled = false;
  const W = FACE_W, H = FACE_H;
  const rnd = seedRandom(0x4e4f5445);

  // Dark sheet-metal base with broad tonal patches.
  g.fillStyle = '#342d2c';
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 34; i++) {
    const w = 28 + rnd() * 110, h = 16 + rnd() * 62;
    const x = rnd() * (W - w), y = rnd() * (H - h);
    const v = 34 + (rnd() * 24 | 0);
    g.fillStyle = 'rgba(' + (v + 10) + ',' + (v + 4) + ',' + (v + 2) + ',' + (0.25 + rnd() * 0.25).toFixed(2) + ')';
    g.fillRect(x | 0, y | 0, w | 0, h | 0);
  }

  // Rust blooms, concentrated around the seams and lower corners.
  for (let i = 0; i < 44; i++) {
    const x = rnd() * W, y = rnd() * H;
    const r = 7 + rnd() * 28;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const warm = rnd() < 0.55;
    gr.addColorStop(0, warm ? 'rgba(128,63,31,0.48)' : 'rgba(91,42,25,0.42)');
    gr.addColorStop(0.55, warm ? 'rgba(99,49,27,0.24)' : 'rgba(64,34,24,0.22)');
    gr.addColorStop(1, 'rgba(40,24,20,0)');
    g.fillStyle = gr;
    g.fillRect((x - r) | 0, (y - r) | 0, (r * 2) | 0, (r * 2) | 0);
  }

  // Subtle vertical grime streaks running down from top seams/rivets.
  for (let i = 0; i < 42; i++) {
    const x = (rnd() * W) | 0;
    const y0 = rnd() < 0.45 ? 0 : (rnd() * H * 0.7) | 0;
    const len = (32 + rnd() * 150) | 0;
    const w = 1 + (rnd() * 3 | 0);
    const a = 0.07 + rnd() * 0.15;
    const gr = g.createLinearGradient(0, y0, 0, y0 + len);
    gr.addColorStop(0, 'rgba(12,10,10,' + (a * 1.5).toFixed(3) + ')');
    gr.addColorStop(0.55, 'rgba(22,15,12,' + a.toFixed(3) + ')');
    gr.addColorStop(1, 'rgba(22,15,12,0)');
    g.fillStyle = gr;
    g.fillRect(x, y0, w, len);
  }

  // Vertical rain/rust runs.
  for (let i = 0; i < 16; i++) {
    const x = (rnd() * W) | 0;
    const y = (rnd() * H * 0.6) | 0;
    g.fillStyle = 'rgba(120,57,27,' + (0.18 + rnd() * 0.22).toFixed(2) + ')';
    g.fillRect(x, y, 1 + (rnd() * 2 | 0), 20 + (rnd() * 80 | 0));
  }

  // Panel seams: border, horizontal middle seam and vertical panel splits.
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(12,11,11,0.95)';
  g.strokeRect(5, 5, W - 10, H - 10);
  g.strokeStyle = 'rgba(112,96,82,0.55)';
  g.lineWidth = 1;
  g.strokeRect(7, 7, W - 14, H - 14);
  g.strokeStyle = 'rgba(10,9,9,0.85)';
  g.lineWidth = 2;
  [128, 348].forEach(function (x) {
    g.beginPath(); g.moveTo(x, 6); g.lineTo(x, H - 6); g.stroke();
  });
  g.beginPath(); g.moveTo(6, 128); g.lineTo(W - 6, 128); g.stroke();
  g.strokeStyle = 'rgba(122,101,84,0.38)';
  g.lineWidth = 1;
  g.beginPath(); g.moveTo(349, 6); g.lineTo(349, H - 6); g.stroke();
  g.beginPath(); g.moveTo(6, 130); g.lineTo(W - 6, 130); g.stroke();

  // Rivets / bolts around the cabinet border and seams.
  function rivet(x, y) {
    g.fillStyle = 'rgba(10,9,9,0.85)';
    g.fillRect(x - 2, y - 2, 5, 5);
    g.fillStyle = 'rgba(122,108,94,0.75)';
    g.fillRect(x - 1, y - 2, 2, 2);
  }
  for (let x = 18; x < W - 12; x += 28) { rivet(x, 13); rivet(x, H - 13); }
  for (let y = 28; y < H - 16; y += 28) { rivet(13, y); rivet(W - 13, y); }
  for (let y = 26; y < H - 12; y += 28) { rivet(342, y); rivet(354, y); }

  // Fine metallic speckle and scratches.
  for (let i = 0; i < 1100; i++) {
    const v = 40 + (rnd() * 62 | 0);
    g.fillStyle = 'rgba(' + v + ',' + (v - 2) + ',' + (v - 4) + ',' + (0.18 + rnd() * 0.22).toFixed(2) + ')';
    g.fillRect((rnd() * W) | 0, (rnd() * H) | 0, rnd() < 0.2 ? 2 : 1, 1);
  }
  for (let i = 0; i < 18; i++) {
    g.strokeStyle = 'rgba(128,118,104,0.18)';
    g.lineWidth = 1;
    const x = rnd() * W, y = rnd() * H;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 28, y + (rnd() - 0.5) * 12); g.stroke();
  }
}

/* ---------- neon drawing helpers ---------- */
function drawNeonText(g, text, cx, cy, maxSize, maxWidth, color, core, unlit) {
  const size = fitFont(g, text, maxSize, maxWidth);
  g.save();
  g.font = '900 ' + size + 'px ' + FONT_STACK;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  if (unlit) {
    g.fillStyle = '#171c20';
    g.fillText(text, cx, cy);
    g.strokeStyle = '#2d363d';
    g.lineWidth = Math.max(2, size * 0.055);
    g.strokeText(text, cx, cy);
    g.strokeStyle = 'rgba(104,120,128,0.45)';
    g.lineWidth = 1;
    g.strokeText(text, cx, cy - 1);
  } else {
    // Wide soft halo passes, then the saturated glass colour.
    const halo = [
      [Math.max(8, size * 0.15), 0.11],
      [Math.max(5, size * 0.095), 0.22],
      [Math.max(3, size * 0.052), 0.42]
    ];
    for (let i = 0; i < halo.length; i++) {
      g.strokeStyle = color;
      g.globalAlpha = halo[i][1];
      g.lineWidth = halo[i][0];
      g.strokeText(text, cx, cy);
    }
    g.globalAlpha = 1;
    g.fillStyle = color;
    g.fillText(text, cx, cy);
    // White-hot inner tube core.
    g.globalAlpha = 0.34;
    g.fillStyle = core;
    g.fillText(text, cx, cy - 0.5);
    g.globalAlpha = 0.92;
    g.strokeStyle = core;
    g.lineWidth = Math.max(1.2, size * 0.025);
    g.strokeText(text, cx, cy);
    g.globalAlpha = 0.52;
    g.fillStyle = core;
    g.fillText(text, cx, cy - 0.7);
  }
  g.restore();
  return size;
}

function strokePath(g, pathFn, color, core, width, unlit) {
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (unlit) {
    g.beginPath(); pathFn(g);
    g.strokeStyle = '#191f24';
    g.lineWidth = width * 1.65;
    g.stroke();
    g.beginPath(); pathFn(g);
    g.strokeStyle = 'rgba(75,89,98,0.52)';
    g.lineWidth = Math.max(1, width * 0.55);
    g.stroke();
  } else {
    const passes = [[width * 4.0, 0.11], [width * 2.5, 0.22], [width * 1.45, 0.42]];
    for (let i = 0; i < passes.length; i++) {
      g.beginPath(); pathFn(g);
      g.strokeStyle = color;
      g.globalAlpha = passes[i][1];
      g.lineWidth = passes[i][0];
      g.stroke();
    }
    g.beginPath(); pathFn(g);
    g.globalAlpha = 1;
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
    g.beginPath(); pathFn(g);
    g.globalAlpha = 0.92;
    g.strokeStyle = core;
    g.lineWidth = Math.max(1.1, width * 0.36);
    g.stroke();
  }
  g.restore();
}

function fillNeonPath(g, pathFn, fill, color, core, width, unlit) {
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (unlit) {
    g.beginPath(); pathFn(g);
    g.fillStyle = 'rgba(21,26,31,0.72)';
    g.fill();
    g.strokeStyle = '#1b2228';
    g.lineWidth = width * 1.55;
    g.stroke();
    g.strokeStyle = 'rgba(78,92,102,0.5)';
    g.lineWidth = Math.max(1, width * 0.5);
    g.stroke();
  } else {
    g.beginPath(); pathFn(g);
    g.fillStyle = fill;
    g.fill();
    const passes = [[width * 3.7, 0.11], [width * 2.25, 0.22], [width * 1.35, 0.45]];
    for (let i = 0; i < passes.length; i++) {
      g.beginPath(); pathFn(g);
      g.strokeStyle = color;
      g.globalAlpha = passes[i][1];
      g.lineWidth = passes[i][0];
      g.stroke();
    }
    g.beginPath(); pathFn(g);
    g.globalAlpha = 1;
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
    g.beginPath(); pathFn(g);
    g.globalAlpha = 0.92;
    g.strokeStyle = core;
    g.lineWidth = Math.max(1.1, width * 0.36);
    g.stroke();
  }
  g.restore();
}

/* ---------- pin-up line art on the right third ---------- */
function drawPinup(g, unlit) {
  const Y = COLORS.hair, YC = COLORS.hairCore;
  const P = COLORS.top, PC = COLORS.topCore;
  const C = COLORS.shorts, CC = COLORS.shortsCore;

  // Hair silhouette and retro curls.
  strokePath(g, function (c) {
    c.moveTo(401, 91);
    c.bezierCurveTo(388, 73, 388, 47, 405, 32);
    c.bezierCurveTo(421, 18, 451, 19, 465, 35);
    c.bezierCurveTo(475, 47, 474, 70, 464, 88);
  }, Y, YC, 4.2, unlit);
  strokePath(g, function (c) {
    c.moveTo(404, 84);
    c.bezierCurveTo(396, 98, 404, 112, 396, 128);
    c.moveTo(463, 82);
    c.bezierCurveTo(472, 97, 462, 113, 471, 128);
  }, Y, YC, 3.6, unlit);
  strokePath(g, function (c) {
    c.moveTo(407, 43);
    c.bezierCurveTo(420, 29, 445, 27, 456, 41);
    c.moveTo(410, 51);
    c.bezierCurveTo(402, 64, 409, 78, 402, 88);
    c.moveTo(459, 51);
    c.bezierCurveTo(466, 64, 458, 78, 466, 88);
  }, Y, YC, 2.8, unlit);

  // Face / head outline.
  strokePath(g, function (c) {
    c.moveTo(430, 43);
    c.bezierCurveTo(446, 43, 452, 55, 451, 69);
    c.bezierCurveTo(450, 85, 441, 96, 430, 96);
    c.bezierCurveTo(419, 96, 410, 85, 409, 69);
    c.bezierCurveTo(408, 55, 414, 43, 430, 43);
  }, Y, YC, 4.0, unlit);

  // Winking eye (viewer left), open eye, brows and nose.
  strokePath(g, function (c) {
    c.moveTo(416, 65);
    c.quadraticCurveTo(421, 59, 426, 65);
    c.moveTo(436, 63);
    c.quadraticCurveTo(441, 58, 446, 63);
    c.quadraticCurveTo(441, 68, 436, 63);
    c.moveTo(414, 55);
    c.quadraticCurveTo(420, 51, 427, 54);
    c.moveTo(435, 53);
    c.quadraticCurveTo(442, 50, 448, 54);
    c.moveTo(430, 68);
    c.quadraticCurveTo(432, 73, 428, 76);
  }, Y, YC, 2.9, unlit);

  // Lips (pink) around the shushing finger.
  fillNeonPath(g, function (c) {
    c.moveTo(428, 82);
    c.quadraticCurveTo(434, 78, 441, 82);
    c.quadraticCurveTo(435, 89, 428, 82);
    c.closePath();
  }, 'rgba(255,68,170,0.34)', P, PC, 3.4, unlit);

  // Neck and shoulders.
  strokePath(g, function (c) {
    c.moveTo(424, 95);
    c.lineTo(424, 107);
    c.moveTo(438, 95);
    c.lineTo(439, 107);
    c.moveTo(424, 107);
    c.bezierCurveTo(408, 108, 396, 118, 393, 132);
    c.moveTo(439, 107);
    c.bezierCurveTo(453, 108, 463, 116, 467, 127);
    c.moveTo(393, 132);
    c.bezierCurveTo(392, 146, 396, 157, 404, 167);
  }, Y, YC, 3.7, unlit);

  // Raised right arm and the index finger held to the lips ("shhh").
  strokePath(g, function (c) {
    c.moveTo(467, 127);
    c.bezierCurveTo(479, 129, 480, 115, 469, 105);
    c.bezierCurveTo(462, 98, 453, 94, 447, 91);
    c.moveTo(447, 91);
    c.quadraticCurveTo(443, 85, 440, 77);
    c.moveTo(447, 91);
    c.quadraticCurveTo(452, 88, 451, 84);
  }, Y, YC, 3.8, unlit);
  strokePath(g, function (c) {
    // Finger tip and knuckle highlight.
    c.moveTo(438, 80);
    c.quadraticCurveTo(437, 76, 440, 75);
  }, Y, YC, 3.3, unlit);

  // Retro bikini top in pink.
  fillNeonPath(g, function (c) {
    c.moveTo(404, 120);
    c.bezierCurveTo(399, 132, 404, 146, 416, 148);
    c.bezierCurveTo(424, 149, 430, 143, 432, 136);
    c.bezierCurveTo(424, 137, 414, 130, 408, 120);
    c.closePath();
  }, 'rgba(255,68,170,0.36)', P, PC, 3.6, unlit);
  fillNeonPath(g, function (c) {
    c.moveTo(432, 136);
    c.bezierCurveTo(434, 125, 443, 118, 455, 120);
    c.bezierCurveTo(457, 134, 448, 146, 438, 148);
    c.bezierCurveTo(434, 149, 432, 143, 432, 136);
    c.closePath();
  }, 'rgba(255,68,170,0.36)', P, PC, 3.6, unlit);
  strokePath(g, function (c) {
    c.moveTo(404, 120); c.lineTo(424, 108);
    c.moveTo(455, 120); c.lineTo(440, 108);
    c.moveTo(432, 136); c.lineTo(432, 146);
  }, P, PC, 3.0, unlit);

  // Midriff / waist curves.
  strokePath(g, function (c) {
    c.moveTo(410, 150);
    c.bezierCurveTo(412, 158, 414, 165, 414, 172);
    c.moveTo(452, 150);
    c.bezierCurveTo(450, 158, 448, 165, 448, 172);
    c.moveTo(431, 157);
    c.quadraticCurveTo(433, 159, 431, 161);
  }, Y, YC, 3.5, unlit);

  // High-waisted cyan shorts.
  fillNeonPath(g, function (c) {
    c.moveTo(406, 170);
    c.bezierCurveTo(420, 174, 442, 174, 458, 169);
    c.bezierCurveTo(466, 178, 470, 190, 466, 202);
    c.bezierCurveTo(452, 208, 438, 209, 432, 209);
    c.bezierCurveTo(426, 209, 412, 208, 398, 202);
    c.bezierCurveTo(394, 190, 398, 178, 406, 170);
    c.closePath();
  }, 'rgba(51,221,255,0.26)', C, CC, 3.6, unlit);
  strokePath(g, function (c) {
    c.moveTo(432, 176);
    c.lineTo(432, 209);
    c.moveTo(432, 209);
    c.bezierCurveTo(424, 204, 414, 205, 402, 201);
    c.moveTo(432, 209);
    c.bezierCurveTo(440, 204, 450, 205, 464, 201);
  }, C, CC, 3.3, unlit);

  // Legs extending to the bottom of the sign artwork.
  strokePath(g, function (c) {
    c.moveTo(410, 204);
    c.bezierCurveTo(407, 219, 408, 232, 412, 248);
    c.moveTo(425, 210);
    c.bezierCurveTo(422, 224, 422, 238, 420, 248);
    c.moveTo(446, 204);
    c.bezierCurveTo(450, 219, 449, 232, 445, 248);
    c.moveTo(438, 210);
    c.bezierCurveTo(442, 224, 441, 238, 439, 248);
  }, Y, YC, 3.6, unlit);
}

/* ---------- sign face canvases ---------- */
function drawSignArtwork(g, channel, unlit) {
  const isBase = !!unlit;
  const noTell = isBase || channel === 'A';
  const motel = isBase || channel === 'B';
  const hourly = isBase || channel === 'C';
  const pinup = isBase || channel === 'D';

  if (noTell) {
    drawNeonText(g, 'NO TELL', 176, 72, 86, 316, COLORS.noTell, COLORS.noTellCore, isBase);
  }
  if (motel) {
    drawNeonText(g, 'MOTEL', 176, 151, 94, 316, COLORS.motel, COLORS.motelCore, isBase);
  }
  if (hourly) {
    drawNeonText(g, 'HOURLY RATES', 176, 203, 30, 300, COLORS.hourly, COLORS.hourlyCore, isBase);
    drawNeonText(g, 'AVAILABLE', 176, 234, 30, 244, COLORS.hourly, COLORS.hourlyCore, isBase);
  }
  if (pinup) drawPinup(g, isBase);
}

function createFaceTextures() {
  const baseCanvas = makeCanvas(FACE_W, FACE_H);
  const bctx = baseCanvas.getContext('2d');
  drawRustedBacking(bctx);
  // Dark unlit glass tube tracks remain visible in daylight / when off.
  drawSignArtwork(bctx, null, true);

  function makeChannelCanvas(channel) {
    const c = makeCanvas(FACE_W, FACE_H);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#000000';
    g.fillRect(0, 0, FACE_W, FACE_H);
    drawSignArtwork(g, channel, false);
    return c;
  }

  return {
    base: canvasTexture(baseCanvas),
    channelA: canvasTexture(makeChannelCanvas('A')),
    channelB: canvasTexture(makeChannelCanvas('B')),
    channelC: canvasTexture(makeChannelCanvas('C')),
    channelD: canvasTexture(makeChannelCanvas('D'))
  };
}

/* ---------- additive night glow textures (work with PointLights suppressed) ---------- */
function createRadialGlowTexture() {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.28, 'rgba(255,255,255,0.52)');
  grad.addColorStop(0.62, 'rgba(255,255,255,0.16)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFaceHaloTexture() {
  const c = makeCanvas(256, 128);
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 128);
  g.globalCompositeOperation = 'lighter';
  function blob(cx, cy, r, rgb, a) {
    const gr = g.createRadialGradient(cx, cy, 1, cx, cy, r);
    gr.addColorStop(0, 'rgba(' + rgb + ',' + a + ')');
    gr.addColorStop(0.45, 'rgba(' + rgb + ',' + (a * 0.38).toFixed(3) + ')');
    gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = gr;
    g.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  blob(88, 36, 84, '255,70,175', 0.9);   // NO TELL
  blob(88, 76, 78, '255,75,55', 0.82);   // MOTEL
  blob(88, 104, 56, '60,225,255', 0.55); // HOURLY RATES
  blob(206, 64, 56, '255,190,90', 0.5);  // pin-up
  blob(206, 74, 42, '255,75,175', 0.38);
  g.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ---------- geometry helpers ---------- */
function addBox(parent, w, h, d, mat, x, y, z, name) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x || 0, y || 0, z || 0);
  m.castShadow = false;
  m.receiveShadow = false;
  if (name) m.name = name;
  parent.add(m);
  return m;
}

function addBeamBetween(parent, ax, ay, az, bx, by, bz, thick, mat, name) {
  const a = new THREE.Vector3(ax, ay, az);
  const b = new THREE.Vector3(bx, by, bz);
  const dir = b.clone().sub(a);
  const len = dir.length();
  if (!(len > 0.001)) return null;
  const m = new THREE.Mesh(new THREE.BoxGeometry(thick, len, thick), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  if (name) m.name = name;
  parent.add(m);
  return m;
}

/* ---------- main factory ---------- */
export function createNoTellMotelSign(options = {}) {
  const opts = options || {};
  const totLegHeight = Number(opts.legHeight);
  const legHeight = isFinite(totLegHeight) && totLegHeight >= 0 ? totLegHeight : DEFAULT_LEG_HEIGHT;
  const cabinetCY = legHeight + CABINET_H * 0.5;
  const cabinetFrontZ = CABINET_D * 0.5;

  const group = new THREE.Group();
  group.name = opts.name || 'NoTellMotelSign';

  // Rusted dark steel, lattice steel and electrical conduit materials.
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x4d4640, roughness: 0.82, metalness: 0.38, flatShading: true
  });
  steelMat.name = 'NoTellMotelLatticeSteel';

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x2e2b2b, roughness: 0.78, metalness: 0.42, flatShading: true
  });
  darkSteelMat.name = 'NoTellMotelDarkSteel';

  const bezelMat = new THREE.MeshStandardMaterial({
    color: 0x5a3c2e, roughness: 0.92, metalness: 0.25, flatShading: true
  });
  bezelMat.name = 'NoTellMotelRustBezel';

  const cabinetMat = new THREE.MeshStandardMaterial({
    color: 0x3c3431, roughness: 0.86, metalness: 0.38, flatShading: true
  });
  cabinetMat.name = 'NoTellMotelCabinetMetal';

  const conduitMat = new THREE.MeshStandardMaterial({
    color: 0x20252a, roughness: 0.64, metalness: 0.6, flatShading: true
  });
  conduitMat.name = 'NoTellMotelConduit';

  /* ---- two steel lattice columns (x = +/-2.4) ---- */
  const POST_HALF = 0.235;
  const CORNER = 0.085;
  const BRACE = 0.045;
  const BASE = 0.95;
  const bayCount = Math.max(1, Math.round(Math.max(0.45, legHeight) / 1.35));
  const bayH = legHeight > 0.001 ? legHeight / bayCount : 0;

  [-POST_SPACING, POST_SPACING].forEach(function (px, pi) {
    const sideName = pi === 0 ? 'Left' : 'Right';
    // Base plate at ground level.
    addBox(group, BASE, 0.085, BASE, darkSteelMat, px, 0.0425, 0, 'SignPostBase' + sideName);
    // Four corner angle-iron beams.
    const cornerXZ = [[-POST_HALF, -POST_HALF], [POST_HALF, -POST_HALF],
      [-POST_HALF, POST_HALF], [POST_HALF, POST_HALF]];
    cornerXZ.forEach(function (c, ci) {
      addBox(group, CORNER, Math.max(0.08, legHeight), CORNER, steelMat,
        px + c[0], legHeight * 0.5 + 0.04, c[1], 'SignPostCorner' + sideName + ci);
    });
    // Top cap plate under the cabinet.
    addBox(group, BASE * 0.9, 0.07, BASE * 0.9, darkSteelMat, px, legHeight + 0.015, 0,
      'SignPostTopPlate' + sideName);

    // X-brace struts on all four sides of the lattice column.
    for (let b = 0; b < bayCount; b++) {
      const y0 = 0.08 + b * bayH;
      const y1 = 0.08 + (b + 1) * bayH;
      const ym = (y0 + y1) * 0.5;
      const bh = y1 - y0;
      const span = POST_HALF * 2;
      const diag = Math.sqrt(span * span + bh * bh);
      const angZ = Math.atan2(span, bh);
      // front/back faces (+/- z)
      [-POST_HALF, POST_HALF].forEach(function (z) {
        [1, -1].forEach(function (sign) {
          const m = new THREE.Mesh(new THREE.BoxGeometry(diag, BRACE, BRACE), steelMat);
          m.position.set(px, ym, z);
          m.rotation.z = sign * angZ;
          m.name = 'SignPostBrace' + sideName;
          group.add(m);
        });
      });
      // inner/outer side faces (+/- x)
      [-POST_HALF, POST_HALF].forEach(function (x) {
        [1, -1].forEach(function (sign) {
          const m = new THREE.Mesh(new THREE.BoxGeometry(BRACE, diag, BRACE), steelMat);
          m.position.set(px + x, ym, 0);
          m.rotation.x = sign * angZ;
          m.name = 'SignPostBrace' + sideName;
          group.add(m);
        });
      });
    }

    // Subtle electrical conduit curving from inner post face into cabinet underside.
    const s = px < 0 ? 1 : -1;
    const innerX = px + s * (POST_HALF + 0.02);
    const pts = [
      new THREE.Vector3(innerX, Math.max(0.15, legHeight - 0.42), 0),
      new THREE.Vector3(innerX + s * 0.08, legHeight - 0.2, 0.04),
      new THREE.Vector3(px - s * 0.35, legHeight - 0.04, 0.06),
      new THREE.Vector3(px - s * 0.82, legHeight - 0.015, 0.02)
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const conduit = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.045, 5, false), conduitMat);
    conduit.name = 'SignConduit' + sideName;
    group.add(conduit);
  });

  /* ---- sign cabinet ---- */
  const cabinet = addBox(group, CABINET_W, CABINET_H, CABINET_D, cabinetMat,
    0, cabinetCY, 0, 'NoTellMotelCabinet');

  // Raised rusted outer bezel / lip around front face (depth 0.12).
  const lipD = 0.12;
  const lipT = 0.16;
  const bezelZ = cabinetFrontZ + lipD * 0.5;
  addBox(group, CABINET_W + 0.18, lipT, lipD, bezelMat, 0, cabinetCY + CABINET_H * 0.5, bezelZ, 'SignBezelTop');
  addBox(group, CABINET_W + 0.18, lipT, lipD, bezelMat, 0, cabinetCY - CABINET_H * 0.5, bezelZ, 'SignBezelBottom');
  addBox(group, lipT, CABINET_H + 0.18, lipD, bezelMat, -CABINET_W * 0.5, cabinetCY, bezelZ, 'SignBezelLeft');
  addBox(group, lipT, CABINET_H + 0.18, lipD, bezelMat, CABINET_W * 0.5, cabinetCY, bezelZ, 'SignBezelRight');

  // Electrical junction box mounted on the left side panel.
  const jx = -CABINET_W * 0.5 - 0.13;
  const jy = cabinetCY - 1.0;
  addBox(group, 0.26, 0.64, 0.48, darkSteelMat, jx, jy, 0.08, 'SignJunctionBox');
  addBox(group, 0.05, 0.52, 0.36, steelMat, jx - 0.155, jy, 0.08, 'SignJunctionBoxLid');
  addBox(group, 0.035, 0.09, 0.07, conduitMat, jx - 0.19, jy + 0.18, 0.16, 'SignJunctionLatchA');
  addBox(group, 0.035, 0.09, 0.07, conduitMat, jx - 0.19, jy - 0.18, 0.16, 'SignJunctionLatchB');
  addBox(group, 0.11, 0.12, 0.12, conduitMat, jx, jy - 0.38, 0.08, 'SignJunctionStub');

  /* ---- custom ShaderMaterial front face with 4 independent neon channels ---- */
  const tex = createFaceTextures();
  const uniforms = {
    uBaseMap: { value: tex.base },
    uNeonA: { value: tex.channelA },
    uNeonB: { value: tex.channelB },
    uNeonC: { value: tex.channelC },
    uNeonD: { value: tex.channelD },
    uChannelA: { value: 0 },
    uChannelB: { value: 0 },
    uChannelC: { value: 0 },
    uChannelD: { value: 0 },
    uBoost: { value: 1.0 }
  };
  const faceMat = new THREE.ShaderMaterial({
    uniforms: uniforms,
    vertexShader: [
      'varying vec2 vUv;',
      'void main() {',
      '  vUv = uv;',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
      '}'
    ].join('\n'),
    fragmentShader: [
      'uniform sampler2D uBaseMap;',
      'uniform sampler2D uNeonA;',
      'uniform sampler2D uNeonB;',
      'uniform sampler2D uNeonC;',
      'uniform sampler2D uNeonD;',
      'uniform float uChannelA;',
      'uniform float uChannelB;',
      'uniform float uChannelC;',
      'uniform float uChannelD;',
      'uniform float uBoost;',
      'varying vec2 vUv;',
      'void main() {',
      '  vec3 base = texture2D(uBaseMap, vUv).rgb;',
      '  vec3 neon = texture2D(uNeonA, vUv).rgb * uChannelA',
      '            + texture2D(uNeonB, vUv).rgb * uChannelB',
      '            + texture2D(uNeonC, vUv).rgb * uChannelC',
      '            + texture2D(uNeonD, vUv).rgb * uChannelD;',
      '  vec3 col = base + neon * uBoost;',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n'),
    side: THREE.FrontSide,
    toneMapped: false,
    transparent: false,
    depthWrite: true
  });
  faceMat.name = 'NoTellMotelNeonFace';
  faceMat.emissiveIntensity = 1.0;

  const faceMesh = new THREE.Mesh(new THREE.PlaneGeometry(CABINET_W - 0.12, CABINET_H - 0.12), faceMat);
  faceMesh.name = 'NoTellMotelSignFace';
  faceMesh.position.set(0, cabinetCY, cabinetFrontZ + 0.008);
  group.add(faceMesh);

  // Optional colored spill light just in front of the sign face. The engine
  // suppresses decorative PointLights for performance, so the visible night
  // bloom/spill is carried by additive emissive meshes below.
  const spillLight = new THREE.PointLight(0xff55aa, 0, 14, 2);
  spillLight.name = 'NoTellMotelSignSpillLight';
  spillLight.position.set(0, cabinetCY, cabinetFrontZ + 1.15);
  spillLight.castShadow = false;
  spillLight.visible = false;
  group.add(spillLight);

  const haloTexture = createFaceHaloTexture();
  const radialGlowTexture = createRadialGlowTexture();

  // Soft colored bloom directly in front of the neon tubes.
  const haloMat = new THREE.MeshBasicMaterial({
    map: haloTexture, color: 0xffffff, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
    side: THREE.DoubleSide, fog: false
  });
  haloMat.name = 'NoTellMotelNeonHaloMaterial';
  haloMat.toneMapped = false;
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(CABINET_W + 2.9, CABINET_H + 1.9), haloMat);
  halo.name = 'NoTellMotelNeonHalo';
  halo.position.set(0, cabinetCY, cabinetFrontZ + 0.045);
  halo.renderOrder = 3;
  halo.visible = false;
  group.add(halo);

  // Wide atmospheric bloom behind the cabinet silhouette.
  const backHaloMat = new THREE.MeshBasicMaterial({
    map: radialGlowTexture, color: 0xff4fa8, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
    side: THREE.DoubleSide, fog: false
  });
  backHaloMat.name = 'NoTellMotelBackHaloMaterial';
  backHaloMat.toneMapped = false;
  const backHalo = new THREE.Mesh(new THREE.PlaneGeometry(CABINET_W + 7.6, CABINET_H + 6.6), backHaloMat);
  backHalo.name = 'NoTellMotelBackHalo';
  backHalo.position.set(0, cabinetCY, cabinetFrontZ - 0.08);
  backHalo.renderOrder = 1;
  backHalo.visible = false;
  group.add(backHalo);

  // Colored light pool on the ground in front of the sign.
  const spillMat = new THREE.MeshBasicMaterial({
    map: radialGlowTexture, color: 0xff4f9e, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
    side: THREE.DoubleSide, fog: false
  });
  spillMat.name = 'NoTellMotelGroundSpillMaterial';
  spillMat.toneMapped = false;
  const groundSpill = new THREE.Mesh(new THREE.PlaneGeometry(18, 15), spillMat);
  groundSpill.name = 'NoTellMotelGroundSpill';
  groundSpill.rotation.x = -Math.PI / 2;
  groundSpill.position.set(0, 0.055, 4.7);
  groundSpill.renderOrder = 1;
  groundSpill.visible = false;
  group.add(groundSpill);

  /* ---- colliders: local bounding boxes for the two support posts ---- */
  const postHalf = 0.48;
  const colliders = [-POST_SPACING, POST_SPACING].map(function (px) {
    const box = new THREE.Box3(
      new THREE.Vector3(px - postHalf, 0, -postHalf),
      new THREE.Vector3(px + postHalf, legHeight, postHalf)
    );
    box.name = px < 0 ? 'NoTellMotelPostLeft' : 'NoTellMotelPostRight';
    return box;
  });

  /* ---- animation / day-night state ---- */
  let nightMode = false;
  let alwaysOn = opts.alwaysOn !== false;
  let intensity = 1.0;
  let lastElapsed = 0;
  let activeChannels = { a: 0, b: 0, c: 0, d: 0 };
  let boostValue = 1.0;

  function applyState(elapsed) {
    const t = Math.max(0, Number(elapsed) || 0);
    if (!nightMode && !alwaysOn) {
      activeChannels = { a: 0, b: 0, c: 0, d: 0 };
      boostValue = 1.0;
      uniforms.uChannelA.value = 0;
      uniforms.uChannelB.value = 0;
      uniforms.uChannelC.value = 0;
      uniforms.uChannelD.value = 0;
      uniforms.uBoost.value = 1.0;
      faceMat.emissiveIntensity = 0;
      spillLight.visible = false;
      spillLight.intensity = 0;
      halo.visible = false; haloMat.opacity = 0;
      backHalo.visible = false; backHaloMat.opacity = 0;
      groundSpill.visible = false; spillMat.opacity = 0;
      group.userData.channels = activeChannels;
      group.userData.emissiveIntensity = 0;
      return;
    }

    // 3-beat neon chase: NO TELL -> MOTEL -> both together.
    const beat = 1.6;
    const cycleT = t % (beat * 3);
    let phaseA, phaseB;
    if (cycleT < beat) { phaseA = 1; phaseB = 0; }
    else if (cycleT < beat * 2) { phaseA = 0; phaseB = 1; }
    else { phaseA = 1; phaseB = 1; }
    const withinBeat = cycleT % beat;
    // A touch of tube stutter as the next word strikes.
    const strike = withinBeat < 0.12
      ? 0.82 + 0.18 * hash01(Math.floor(t * 55) + 3)
      : 1.0;
    const aVal = phaseA * strike;
    const bVal = phaseB * strike;

    // HOURLY RATES: subtle intermittent high-frequency electrical buzz.
    let cVal = 1.0;
    const cWindow = t % 5.7;
    if (cWindow < 0.34) {
      const f = Math.abs(Math.sin(t * 73.0) * Math.sin(t * 29.0));
      cVal = 0.58 + 0.42 * f;
      if (hash01(Math.floor(t * 48) + 11) < 0.24) cVal *= 0.5;
    }

    // Pin-up outline: occasional brief high-frequency flicker on a beat.
    let dVal = 1.0;
    const dWindow = t % 7.4;
    if (dWindow > 7.08) {
      const f = Math.abs(Math.sin(t * 67.0 + 1.7));
      dVal = 0.6 + 0.4 * f;
      if (hash01(Math.floor(t * 52) + 23) < 0.22) dVal *= 0.46;
    }

    // Additive emissive boost > 1.5 so neon bloom/clipping triggers cleanly.
    const smooth = 0.97 + 0.03 * Math.sin(t * 2.6);
    boostValue = 1.65 * Math.max(0, intensity) * smooth;
    activeChannels = { a: aVal, b: bVal, c: cVal, d: dVal };

    uniforms.uChannelA.value = aVal;
    uniforms.uChannelB.value = bVal;
    uniforms.uChannelC.value = cVal;
    uniforms.uChannelD.value = dVal;
    uniforms.uBoost.value = boostValue;
    faceMat.emissiveIntensity = boostValue;

    spillLight.visible = true;
    const both = aVal > 0.1 && bVal > 0.1;
    spillLight.color.setHex(both ? 0xff557f : (bVal > 0.1 ? 0xff3b30 : 0xff33aa));
    const pulse = 1.05 + 0.16 * Math.sin(t * 3.1) + (both ? 0.28 : 0);
    spillLight.intensity = pulse * Math.max(0, intensity) * (aVal > 0.05 || bVal > 0.05 ? 1 : 0.35);
    spillLight.distance = 14;
    spillLight.decay = 2;

    // Additive meshes guarantee visible neon glow even when decorative
    // PointLights are performance-suppressed by the engine.
    const inten = Math.max(0, intensity);
    const active = Math.max(aVal, bVal, cVal * 0.45, dVal * 0.45);
    halo.visible = true;
    haloMat.opacity = Math.min(1, inten * (0.34 + 0.20 * active + 0.05 * smooth));
    backHalo.visible = true;
    backHaloMat.opacity = Math.min(1, inten * (0.30 + 0.14 * active + 0.06 * Math.sin(t * 1.9)));
    const spillColor = both ? 0xff557f : (bVal > 0.1 ? 0xff3b30 : 0xff33aa);
    backHaloMat.color.setHex(spillColor);
    spillMat.color.setHex(spillColor);
    groundSpill.visible = true;
    spillMat.opacity = Math.min(1, inten * (0.44 + 0.18 * active + 0.06 * Math.sin(t * 2.4))) * smooth;

    group.userData.channels = activeChannels;
    group.userData.emissiveIntensity = boostValue;
  }

  function setNightMode(isNight, nightIntensity) {
    nightMode = !!isNight;
    if (nightIntensity != null && isFinite(Number(nightIntensity))) {
      intensity = Math.max(0, Number(nightIntensity));
    }
    group.userData.isNight = nightMode;
    group.userData.alwaysOn = alwaysOn;
    group.userData.intensity = intensity;
    applyState(lastElapsed);
    return api;
  }

  function update(elapsedTime, deltaTime, nightFlag) {
    let dt = deltaTime;
    if (typeof dt === 'boolean') {
      nightFlag = dt;
      dt = 0;
    }
    if (typeof nightFlag === 'boolean' && nightFlag !== nightMode) {
      setNightMode(nightFlag, intensity);
    }
    const t = Number(elapsedTime);
    if (isFinite(t)) lastElapsed = Math.max(0, t);
    applyState(lastElapsed);
    return api;
  }

  function dispose() {
    const geos = new Set(), mats = new Set(), texs = new Set();
    group.traverse(function (o) {
      if (o.geometry && !geos.has(o.geometry)) { geos.add(o.geometry); o.geometry.dispose(); }
      const list = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      list.forEach(function (m) {
        if (!m || mats.has(m)) return;
        mats.add(m);
        ['map', 'emissiveMap', 'alphaMap'].forEach(function (k) {
          if (m[k] && !texs.has(m[k])) { texs.add(m[k]); m[k].dispose(); }
        });
        if (m.uniforms) {
          Object.keys(m.uniforms).forEach(function (k) {
            const v = m.uniforms[k] && m.uniforms[k].value;
            if (v && v.isTexture && !texs.has(v)) { texs.add(v); v.dispose(); }
          });
        }
        m.dispose();
      });
    });
    if (group.parent) group.parent.remove(group);
  }

  // Placement convenience options.
  if (opts.position && isFinite(Number(opts.position.x))) {
    group.position.set(Number(opts.position.x) || 0,
      Number(opts.position.y) || 0, Number(opts.position.z) || 0);
  }
  if (isFinite(Number(opts.x))) group.position.x = Number(opts.x);
  if (isFinite(Number(opts.y))) group.position.y = Number(opts.y);
  if (isFinite(Number(opts.z))) group.position.z = Number(opts.z);
  if (isFinite(Number(opts.rotationY))) group.rotation.y = Number(opts.rotationY);
  if (opts.parent && typeof opts.parent.add === 'function') opts.parent.add(group);

  group.userData.noTellMotelSign = true;
  group.userData.legHeight = legHeight;
  group.userData.cabinet = {
    width: CABINET_W, height: CABINET_H, depth: CABINET_D,
    centerY: cabinetCY, frontZ: cabinetFrontZ
  };
  group.userData.colliders = colliders;
  group.userData.update = update;
  group.userData.setNightMode = setNightMode;
  group.userData.dispose = dispose;
  group.update = update;
  group.setNightMode = setNightMode;
  group.dispose = dispose;
  group.userData.batchableRoot = true;
  group.traverse(function (o) {
    o.userData = o.userData || {};
    o.userData.noTellMotelSign = true;
  });

  const api = {
    group: group,
    update: update,
    setNightMode: setNightMode,
    colliders: colliders,
    dispose: dispose
  };
  group.userData.api = api;
  group.userData.alwaysOn = alwaysOn;
  setNightMode(opts.isNight === true || alwaysOn, opts.intensity == null ? 1.0 : opts.intensity);
  return api;
}

export default createNoTellMotelSign;
