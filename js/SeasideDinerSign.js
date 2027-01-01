/* SeasideDinerSign.js
 * Reusable ES module (standard "three" import only) for a low-poly 1998
 * PSX-style rooftop Googie/coastal diner neon sign reading "SEASIDE DINER"
 * with an "OPEN 24 HOURS" lower cabinet, an arched anchor crest and a
 * weathered steel rooftop truss mount.
 *
 * Origin (0, 0, 0) is the bottom centre of the three roof sleeper pads.
 *
 * API:
 *   const sign = createSeasideDinerSign({ includeColliders: true, enableFlicker: true });
 *   scene.add(sign);
 *   sign.mountOnRoof(roofMeshOrBox3, { x: 0, z: 0 }, rotationY);
 *   sign.setNightMode(isNight);
 *   sign.update(deltaTime);            // or sign.update(dt, isNight)
 */
import * as THREE from 'three';

/* ---------- dimensions (metres / world units) ---------- */
const TRUSS_W = 7.2;
const TRUSS_D = 2.2;
const TRUSS_H = 1.6;
const PAD_W = 0.55;
const PAD_H = 0.16;
const PAD_D = 2.4;
const PAD_XS = [-3.1, 0, 3.1];

const SUB_W_TOP = 4.8;
const SUB_W_BOTTOM = 4.3;
const SUB_H = 0.75;
const SUB_D = 0.55;
const SUB_BOTTOM = 1.45;
const SUB_TOP = 2.2;

const MAIN_W_TOP = 9.4;
const MAIN_W_BOTTOM = 7.6;
const MAIN_H = 3.2;
const MAIN_D = 0.65;
const MAIN_BOTTOM = 2.2;
const MAIN_TOP = 5.4;

const CREST_W = 2.6;
const CREST_H = 1.3;
const CREST_D = 0.6;
const CREST_BOTTOM = 5.3;
const CREST_TOP = 6.6;

/* Cabinet front faces all sit around z = +0.75 on top of the truss. */
const MAIN_FRONT_Z = 0.75;
const SUB_FRONT_Z = 0.73;
const CREST_FRONT_Z = 0.75;

const NIGHT_EMISSIVE = 1.45;
const DAY_EMISSIVE = 0.12;
const FLICKER_DIP = 0.55;
const FLICKER_TIME = 0.08;

const COLOR_BODY = 0x2c4249;
const COLOR_TRIM = 0x484c50;
const COLOR_STEEL = 0x3a3f44;
const COLOR_BACK = 0x262b2e;
const COLOR_SEAFOAM = 0x42f5d4;
const COLOR_CREAM = 0xfff3cf;

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function canvasTexture(canvas, repeat) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function seeded(seed) {
  let s = seed >>> 0;
  return function () {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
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

function addDistress(g, w, h, seed, amount) {
  const rnd = seeded(seed);
  const n = amount || 900;
  for (let i = 0; i < n; i++) {
    const x = Math.floor(rnd() * w), y = Math.floor(rnd() * h);
    const r = rnd();
    if (r < 0.34) g.fillStyle = 'rgba(5,13,16,0.28)';
    else if (r < 0.62) g.fillStyle = 'rgba(40,68,74,0.20)';
    else if (r < 0.82) g.fillStyle = 'rgba(72,102,106,0.12)';
    else g.fillStyle = 'rgba(150,170,168,0.07)';
    g.fillRect(x, y, rnd() < 0.25 ? 2 : 1, rnd() < 0.25 ? 2 : 1);
  }
  // Rust streaks creeping in from edges and corners.
  for (let i = 0; i < 62; i++) {
    const edge = Math.floor(rnd() * 4);
    let x, y;
    if (edge === 0) { x = rnd() * w; y = rnd() * 12; }
    else if (edge === 1) { x = rnd() * w; y = h - rnd() * 12; }
    else if (edge === 2) { x = rnd() * 10; y = rnd() * h; }
    else { x = w - rnd() * 10; y = rnd() * h; }
    const rw = 1 + Math.floor(rnd() * 3);
    const rh = 4 + Math.floor(rnd() * 18);
    g.fillStyle = rnd() < 0.55 ? 'rgba(116,72,40,0.26)' : 'rgba(4,10,12,0.24)';
    g.fillRect(Math.floor(x), Math.floor(y), rw, rh);
  }
}

/* ---------- procedural sign face textures ---------- */
function createMainFaceTexture() {
  const W = 512, H = 256;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;

  g.fillStyle = '#19282e';
  g.fillRect(0, 0, W, H);
  addDistress(g, W, H, 0x5ea51de, 1500);

  // Weathered badge-panel slightly lighter inside the border.
  g.fillStyle = 'rgba(22,40,46,0.55)';
  g.fillRect(22, 20, W - 44, H - 40);

  // Continuous seafoam outer neon border tube.
  g.save();
  roundRect(g, 10, 10, W - 20, H - 20, 12);
  g.strokeStyle = '#0f5049';
  g.lineWidth = 12;
  g.stroke();
  g.strokeStyle = '#42f5d4';
  g.lineWidth = 7;
  g.stroke();
  g.strokeStyle = '#c8fff5';
  g.lineWidth = 2;
  g.stroke();
  g.restore();

  // Stepped shoulder ledges: twin horizontal accent bars left/right.
  function accentBar(x, y, w, h, col) {
    g.fillStyle = 'rgba(6,24,25,0.9)';
    g.fillRect(x - 2, y - 2, w + 4, h + 4);
    g.fillStyle = col || '#42f5d4';
    g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(210,255,248,0.65)';
    g.fillRect(x, y, w, 1);
  }
  accentBar(28, 34, 88, 5);
  accentBar(28, 44, 70, 4);
  accentBar(W - 116, 34, 88, 5);
  accentBar(W - 98, 44, 70, 4);

  // Three short coral-red / cream speed stripes on each wing.
  const stripes = ['#f04838', '#fff1cf', '#e85a3c'];
  for (let i = 0; i < 3; i++) {
    const y = 150 + i * 14;
    const w = 74 - i * 8;
    g.fillStyle = 'rgba(8,18,20,0.85)';
    g.fillRect(20, y - 1, w + 4, 9);
    g.fillRect(W - 20 - w - 4, y - 1, w + 4, 9);
    g.fillStyle = stripes[i];
    g.fillRect(22, y, w, 6);
    g.fillRect(W - 22 - w, y, w, 6);
  }

  // Top line: SEASIDE, italic bold coral red with inner neon stroke.
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  let size = 76;
  do {
    g.font = 'italic 900 ' + size + 'px "Arial Black", Impact, Arial, sans-serif';
    if (g.measureText('SEASIDE').width <= 400) break;
    size--;
  } while (size > 30);
  const sy = 108;
  // dark drop shadow
  g.fillStyle = 'rgba(4,8,10,0.9)';
  g.fillText('SEASIDE', 262, sy + 6);
  g.lineJoin = 'round';
  g.strokeStyle = '#3d0f0a';
  g.lineWidth = 10;
  g.strokeText('SEASIDE', 256, sy);
  g.fillStyle = '#f04838';
  g.fillText('SEASIDE', 256, sy);
  // warm inner neon tube stroke + glow
  g.strokeStyle = 'rgba(255,158,138,0.55)';
  g.lineWidth = 7;
  g.strokeText('SEASIDE', 256, sy);
  g.strokeStyle = '#ff9e8a';
  g.lineWidth = 2.5;
  g.strokeText('SEASIDE', 256, sy);
  g.restore();

  // Bottom line: DINER, chunky cream-white block letters with coral outline
  // and glowing neon center bars clipped to the letterforms.
  const tmp = makeCanvas(W, H);
  const tg = tmp.getContext('2d');
  tg.imageSmoothingEnabled = false;
  tg.textAlign = 'center';
  tg.textBaseline = 'alphabetic';
  let dsize = 108;
  do {
    tg.font = '900 ' + dsize + 'px Impact, "Arial Black", Arial, sans-serif';
    if (tg.measureText('DINER').width <= 380) break;
    dsize--;
  } while (dsize > 40);
  const dy = 226;
  tg.lineJoin = 'round';
  tg.strokeStyle = '#e85a3c';
  tg.lineWidth = 15;
  tg.strokeText('DINER', 256, dy);
  tg.strokeStyle = '#7c2416';
  tg.lineWidth = 4;
  tg.strokeText('DINER', 256, dy);
  tg.fillStyle = '#fff4d2';
  tg.fillText('DINER', 256, dy);
  // Neon center bars showing through the letters.
  tg.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 6; i++) {
    const y = dy - 68 + i * 12;
    tg.fillStyle = i % 2 ? 'rgba(255,214,150,0.55)' : 'rgba(255,247,214,0.8)';
    tg.fillRect(40, y, W - 80, 4);
  }
  tg.globalCompositeOperation = 'source-over';
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.85)';
  g.shadowOffsetX = 5;
  g.shadowOffsetY = 5;
  g.shadowBlur = 0;
  g.drawImage(tmp, 0, 0);
  g.restore();

  return canvasTexture(c);
}

function createCrestTexture() {
  const W = 128, H = 128;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#19282e';
  g.fillRect(0, 0, W, H);
  addDistress(g, W, H, 0xc4e57, 260);

  // Glowing halo behind the anchor.
  const grad = g.createRadialGradient(64, 68, 4, 64, 68, 54);
  grad.addColorStop(0, 'rgba(66,245,212,0.32)');
  grad.addColorStop(0.55, 'rgba(66,245,212,0.12)');
  grad.addColorStop(1, 'rgba(66,245,212,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);

  // Pixel-stepped arch trim (seafoam outside, warm-white inside).
  g.strokeStyle = '#42f5d4';
  g.lineWidth = 5;
  g.strokeRect(5, 5, W - 10, H - 10);
  g.strokeStyle = '#fff3cf';
  g.lineWidth = 2;
  g.strokeRect(12, 12, W - 24, H - 24);

  // Classic nautical anchor emblem: ring, crossbar, shank and curved flukes.
  function drawAnchor(color, lineWidth, shadowColor, shadowBlur) {
    g.strokeStyle = color;
    g.fillStyle = color;
    g.lineWidth = lineWidth;
    g.lineCap = 'square';
    g.lineJoin = 'miter';
    if (shadowColor) {
      g.shadowColor = shadowColor;
      g.shadowBlur = shadowBlur || 8;
    }
    // ring
    g.beginPath();
    g.arc(64, 32, 10, 0, Math.PI * 2);
    g.stroke();
    // shank
    g.beginPath();
    g.moveTo(64, 44);
    g.lineTo(64, 104);
    g.stroke();
    // crossbar / stock
    g.beginPath();
    g.moveTo(45, 54);
    g.lineTo(83, 54);
    g.stroke();
    // curved flukes (lower arc)
    g.beginPath();
    g.arc(64, 82, 28, Math.PI * 0.14, Math.PI * 0.86, false);
    g.stroke();
    // fluke arrow tips
    g.beginPath();
    g.moveTo(32, 80); g.lineTo(46, 74); g.lineTo(39, 93); g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(96, 80); g.lineTo(82, 74); g.lineTo(89, 93); g.closePath();
    g.fill();
    g.shadowBlur = 0;
  }
  drawAnchor('#fff5d6', 9, '#42f5d4', 12);
  drawAnchor('#fff5d6', 6, null, 0);
  // Slightly brighter highlight ridge.
  g.strokeStyle = '#ffffff';
  g.lineWidth = 1.5;
  g.beginPath(); g.arc(64, 32, 10, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(64, 46); g.lineTo(64, 102); g.stroke();

  return canvasTexture(c);
}

function createSubFaceTexture() {
  const W = 256, H = 64;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#182226';
  g.fillRect(0, 0, W, H);
  addDistress(g, W, H, 0x0be24, 380);

  g.strokeStyle = '#42f5d4';
  g.lineWidth = 4;
  g.strokeRect(3, 3, W - 6, H - 6);
  g.strokeStyle = 'rgba(255,243,207,0.55)';
  g.lineWidth = 1;
  g.strokeRect(7, 7, W - 14, H - 14);

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '900 34px Impact, "Arial Black", Arial, sans-serif';
  g.lineJoin = 'round';

  function neonWord(text, x, color, glow) {
    g.save();
    g.fillStyle = 'rgba(4,8,9,0.85)';
    g.fillText(text, x + 2, 35);
    g.shadowColor = glow || color;
    g.shadowBlur = 10;
    g.strokeStyle = '#160707';
    g.lineWidth = 6;
    g.strokeText(text, x, 33);
    g.fillStyle = color;
    g.fillText(text, x, 33);
    g.shadowBlur = 0;
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillText(text, x, 33);
    g.restore();
  }

  neonWord('OPEN', 54, '#ff4b3a', '#ff2d1a');
  neonWord('24', 128, '#42f5d4', '#16d9b7');
  neonWord('HOURS', 204, '#ff4b3a', '#ff2d1a');

  return canvasTexture(c);
}

function createCorrugatedTexture() {
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#262b2e';
  g.fillRect(0, 0, 64, 64);
  for (let x = 0; x < 64; x += 8) {
    g.fillStyle = '#1b2022';
    g.fillRect(x, 0, 2, 64);
    g.fillStyle = '#32393c';
    g.fillRect(x + 2, 0, 2, 64);
    g.fillStyle = '#202528';
    g.fillRect(x + 4, 0, 2, 64);
    g.fillStyle = '#2c3235';
    g.fillRect(x + 6, 0, 2, 64);
  }
  const rnd = seeded(0xc022);
  for (let i = 0; i < 70; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(102,68,42,0.3)' : 'rgba(10,12,13,0.3)';
    g.fillRect(Math.floor(rnd() * 64), Math.floor(rnd() * 64), 1 + Math.floor(rnd() * 2), 2 + Math.floor(rnd() * 6));
  }
  const t = canvasTexture(c, true);
  t.repeat.set(0.55, 0.55);
  return t;
}

function createSteelTexture() {
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#3a3f44';
  g.fillRect(0, 0, 64, 64);
  const rnd = seeded(0x57ee1);
  for (let i = 0; i < 260; i++) {
    const r = rnd();
    g.fillStyle = r < 0.4 ? 'rgba(24,27,30,0.35)' :
      r < 0.7 ? 'rgba(84,91,96,0.3)' :
      r < 0.9 ? 'rgba(116,76,48,0.28)' : 'rgba(92,56,34,0.35)';
    const w = 1 + Math.floor(rnd() * 7), h = 1 + Math.floor(rnd() * 3);
    g.fillRect(Math.floor(rnd() * 64), Math.floor(rnd() * 64), w, h);
  }
  // Salt-air streaks.
  for (let i = 0; i < 12; i++) {
    g.fillStyle = 'rgba(128,90,58,0.22)';
    g.fillRect(Math.floor(rnd() * 64), Math.floor(rnd() * 40), 1, 8 + Math.floor(rnd() * 20));
  }
  const t = canvasTexture(c, true);
  t.repeat.set(2, 2);
  return t;
}

/* ---------- low-poly geometry helpers ---------- */
function addBox(parent, w, h, d, material, x, y, z, name) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (name) mesh.name = name;
  parent.add(mesh);
  return mesh;
}

function addStrut(parent, ax, ay, az, bx, by, bz, thickness, depth, material, name) {
  const a = new THREE.Vector3(ax, ay, az);
  const b = new THREE.Vector3(bx, by, bz);
  const dir = b.clone().sub(a);
  const len = dir.length() || 0.001;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(thickness, depth || thickness, len), material);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (name) mesh.name = name;
  parent.add(mesh);
  return mesh;
}

function trapezoidShape(wBottom, wTop, h) {
  const s = new THREE.Shape();
  s.moveTo(-wBottom * 0.5, 0);
  s.lineTo(wBottom * 0.5, 0);
  s.lineTo(wTop * 0.5, h);
  s.lineTo(-wTop * 0.5, h);
  s.closePath();
  return s;
}

function archShape(w, h) {
  // Flat-bottomed 8-segment half-octagon arch.
  const s = new THREE.Shape();
  const hw = w * 0.5;
  const straight = h * 0.26;
  const rx = hw;
  const ry = h - straight;
  s.moveTo(-hw, 0);
  s.lineTo(hw, 0);
  s.lineTo(hw, straight);
  const segs = 8;
  for (let i = 1; i < segs; i++) {
    const a = (i / segs) * Math.PI;
    s.lineTo(Math.cos(a) * rx, straight + Math.sin(a) * ry);
  }
  s.lineTo(-hw, straight);
  s.closePath();
  return s;
}

function makeFaceGeometry(shape, uvFn) {
  const geom = new THREE.ShapeGeometry(shape);
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const [u, v] = uvFn(x, y);
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  return geom;
}

function makeFaceMaterial(tex) {
  return new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: 0xffffff,
    emissiveIntensity: DAY_EMISSIVE,
    roughness: 0.74,
    metalness: 0.08,
    flatShading: true
  });
}

export function createSeasideDinerSign(options = {}) {
  const opts = options || {};
  const includeColliders = opts.includeColliders !== false;
  const enableFlicker = opts.enableFlicker !== false;

  const group = new THREE.Group();
  group.name = opts.name || 'SeasideDinerSign';

  const steelTex = createSteelTexture();
  const corrTex = createCorrugatedTexture();
  const mainTex = createMainFaceTexture();
  const crestTex = createCrestTexture();
  const subTex = createSubFaceTexture();

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, map: steelTex, roughness: 0.78, metalness: 0.42, flatShading: true
  });
  steelMat.name = 'DinerSignWeatheredSteel';
  const bodyMat = new THREE.MeshStandardMaterial({
    color: COLOR_BODY, roughness: 0.82, metalness: 0.16, flatShading: true
  });
  bodyMat.name = 'DinerSignTealSheetMetal';
  const trimMat = new THREE.MeshStandardMaterial({
    color: COLOR_TRIM, roughness: 0.74, metalness: 0.46, flatShading: true
  });
  trimMat.name = 'DinerSignRustedTrim';
  const corrMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, map: corrTex, roughness: 0.86, metalness: 0.36, flatShading: true
  });
  corrMat.name = 'DinerSignCorrugatedBack';
  const concretePadMat = new THREE.MeshStandardMaterial({
    color: 0x3a3f44, roughness: 0.92, metalness: 0.12, flatShading: true
  });
  concretePadMat.name = 'DinerSignSleeperPads';

  const mainFaceMat = makeFaceMaterial(mainTex);
  mainFaceMat.name = 'DinerSignMainFace';
  const crestFaceMat = makeFaceMaterial(crestTex);
  crestFaceMat.name = 'DinerSignCrestFace';
  const subFaceMat = makeFaceMaterial(subTex);
  subFaceMat.name = 'DinerSignSubFace';

  function neonMat(hex, name) {
    const m = new THREE.MeshStandardMaterial({
      color: hex, emissive: hex, emissiveIntensity: 0.15,
      roughness: 0.4, metalness: 0.15, flatShading: true
    });
    m.name = name;
    return m;
  }
  const borderNeonMat = neonMat(COLOR_SEAFOAM, 'DinerSignBorderNeon');
  const accentNeonMat = neonMat(COLOR_SEAFOAM, 'DinerSignShoulderAccentNeon');
  const creamNeonMat = neonMat(COLOR_CREAM, 'DinerSignWarmCreamNeon');
  const coralNeonMat = neonMat(0xf04838, 'DinerSignCoralStripeNeon');
  const neonMats = [borderNeonMat, accentNeonMat, creamNeonMat, coralNeonMat];

  const faceMats = [mainFaceMat, crestFaceMat, subFaceMat];

  /* ---------- 1. rooftop sleeper pads and steel truss frame ---------- */
  const truss = new THREE.Group();
  truss.name = 'SeasideDinerSignTruss';
  group.add(truss);

  PAD_XS.forEach(function (x) {
    addBox(truss, PAD_W, PAD_H, PAD_D, concretePadMat, x, PAD_H * 0.5, 0,
      'DinerSignSleeperPad');
    // Little steel end caps on the sleepers.
    [-1, 1].forEach(function (s) {
      addBox(truss, PAD_W + 0.04, PAD_H + 0.04, 0.08, steelMat,
        x, PAD_H * 0.5, s * (PAD_D * 0.5 - 0.04));
    });
  });

  const postZ = 0.85;
  const postTop = TRUSS_H;
  PAD_XS.forEach(function (x) {
    [-1, 1].forEach(function (s) {
      const z = s * postZ;
      // 0.2 x 0.2 x 1.6 vertical steel posts at the front and rear of each pad.
      addBox(truss, 0.2, postTop - PAD_H, 0.2, steelMat, x, PAD_H + (postTop - PAD_H) * 0.5, z,
        'DinerSignTrussPost');
      // base gusset plates
      addBox(truss, 0.42, 0.05, 0.42, trimMat, x, PAD_H + 0.025, z);
    });
    // Cross ties front to rear at the top of each bent.
    addBox(truss, 0.16, 0.16, postZ * 2, steelMat, x, postTop - 0.1, 0);
    addBox(truss, 0.12, 0.12, postZ * 2, steelMat, x, PAD_H + 0.7, 0);
  });

  // Top rails tie the three bents together at front and rear.
  [-1, 1].forEach(function (s) {
    const z = s * postZ;
    addBox(truss, TRUSS_W, 0.18, 0.18, steelMat, 0, postTop - 0.09, z);
    addBox(truss, TRUSS_W, 0.12, 0.12, steelMat, 0, PAD_H + 0.72, z);
    // X-bracing crossbars spanning the bays on the front and rear frame.
    for (let i = 0; i < PAD_XS.length - 1; i++) {
      const x0 = PAD_XS[i], x1 = PAD_XS[i + 1];
      addStrut(truss, x0, PAD_H + 0.18, z, x1, postTop - 0.22, z, 0.095, 0.075, steelMat,
        'DinerSignXBrace');
      addStrut(truss, x0, postTop - 0.22, z, x1, PAD_H + 0.18, z, 0.095, 0.075, steelMat,
        'DinerSignXBrace');
    }
  });
  // Side X-bracing across the depth at the outer bents.
  [-1, 1].forEach(function (s) {
    const x = s * PAD_XS[2];
    addStrut(truss, x, PAD_H + 0.18, -postZ, x, postTop - 0.22, postZ, 0.09, 0.075, steelMat,
      'DinerSignSideXBrace');
    addStrut(truss, x, postTop - 0.22, -postZ, x, PAD_H + 0.18, postZ, 0.09, 0.075, steelMat,
      'DinerSignSideXBrace');
  });
  // Angled rear A-frame kick-braces (0.15 m thick).
  PAD_XS.forEach(function (x) {
    [-1, 1].forEach(function (s) {
      addStrut(truss, x + s * 0.1, 1.32, -postZ + 0.05, x + s * 0.25, PAD_H + 0.08, -1.08,
        0.15, 0.15, steelMat, 'DinerSignKickBrace');
      addStrut(truss, x - s * 0.1, 1.32, -postZ + 0.05, x - s * 0.25, PAD_H + 0.08, -1.08,
        0.15, 0.15, steelMat, 'DinerSignKickBrace');
    });
  });
  // Cradle beams under the cabinet between the top rails.
  [-0.32, 0, 0.32].forEach(function (z) {
    addBox(truss, 6.8, 0.14, 0.14, steelMat, 0, postTop - 0.03, z);
  });

  /* ---------- cabinet builder ---------- */
  function buildCabinet(cfg) {
    const g = new THREE.Group();
    g.name = cfg.name;
    const shape = cfg.shape;
    const extrude = new THREE.ExtrudeGeometry(shape, {
      depth: cfg.depth, bevelEnabled: false, curveSegments: 1, steps: 1
    });
    const body = new THREE.Mesh(extrude, [corrMat, bodyMat]);
    body.position.set(0, cfg.bottom, cfg.frontZ - cfg.depth);
    body.castShadow = true;
    body.receiveShadow = true;
    body.name = cfg.name + 'Body';
    g.add(body);
    // Front face plane slightly proud of the extruded front cap.
    const faceMat = cfg.faceMat;
    const face = new THREE.Mesh(makeFaceGeometry(shape, cfg.uvFn), faceMat);
    face.position.set(0, cfg.bottom, cfg.frontZ + 0.004);
    face.castShadow = false;
    face.receiveShadow = false;
    face.name = cfg.name + 'Face';
    g.add(face);
    // Rusted trim lip strips top and bottom.
    const wb = cfg.wBottom, wt = cfg.wTop, lipH = 0.085;
    addBox(g, wt + 0.12, lipH, 0.16, trimMat, 0, cfg.bottom + cfg.height + lipH * 0.3, cfg.frontZ - 0.06,
      cfg.name + 'RimLipTop');
    addBox(g, wb + 0.12, lipH, 0.16, trimMat, 0, cfg.bottom - lipH * 0.25, cfg.frontZ - 0.06,
      cfg.name + 'RimLipBottom');
    return g;
  }

  // Lower OPEN 24 HOURS cabinet (Y 1.45 .. 2.2).
  const subShape = trapezoidShape(SUB_W_BOTTOM, SUB_W_TOP, SUB_H);
  const subUv = function (x, y) {
    const t = y / SUB_H;
    const w = SUB_W_BOTTOM + (SUB_W_TOP - SUB_W_BOTTOM) * t;
    return [(x + w * 0.5) / w, t];
  };
  const subGroup = buildCabinet({
    name: 'DinerSignSubCabinet',
    shape: subShape,
    wBottom: SUB_W_BOTTOM, wTop: SUB_W_TOP, height: SUB_H,
    depth: SUB_D, bottom: SUB_BOTTOM, frontZ: SUB_FRONT_Z,
    faceMat: subFaceMat, uvFn: subUv
  });
  group.add(subGroup);

  // Main trapezoidal diner cabinet (Y 2.2 .. 5.4).
  const mainShape = trapezoidShape(MAIN_W_BOTTOM, MAIN_W_TOP, MAIN_H);
  const mainUv = function (x, y) {
    const t = y / MAIN_H;
    const w = MAIN_W_BOTTOM + (MAIN_W_TOP - MAIN_W_BOTTOM) * t;
    return [(x + w * 0.5) / w, t];
  };
  const mainGroup = buildCabinet({
    name: 'DinerSignMainCabinet',
    shape: mainShape,
    wBottom: MAIN_W_BOTTOM, wTop: MAIN_W_TOP, height: MAIN_H,
    depth: MAIN_D, bottom: MAIN_BOTTOM, frontZ: MAIN_FRONT_Z,
    faceMat: mainFaceMat, uvFn: mainUv
  });
  group.add(mainGroup);

  // Stepped shoulder ledges on the main cabinet silhouette.
  [-1, 1].forEach(function (s) {
    addBox(mainGroup, 0.72, 0.2, MAIN_D * 0.86, bodyMat,
      s * 4.16, 4.94, MAIN_FRONT_Z - MAIN_D * 0.5);
    addBox(mainGroup, 0.8, 0.075, 0.14, trimMat,
      s * 4.16, 5.06, MAIN_FRONT_Z - 0.05);
    // Raised low-poly neon accent bars on the stepped shoulders (flicker target).
    addBox(mainGroup, 0.62, 0.075, 0.07, accentNeonMat,
      s * 4.08, 4.68, MAIN_FRONT_Z + 0.02, 'DinerSignShoulderAccent');
    addBox(mainGroup, 0.56, 0.06, 0.07, accentNeonMat,
      s * 4.05, 4.52, MAIN_FRONT_Z + 0.02, 'DinerSignShoulderAccent');
    // Three short coral-red / cream raised neon speed stripes per wing.
    const stripeCols = [coralNeonMat, creamNeonMat, coralNeonMat];
    for (let i = 0; i < 3; i++) {
      const y = MAIN_BOTTOM + 0.78 + i * 0.19;
      const len = 0.78 - i * 0.1;
      addBox(mainGroup, len, 0.07, 0.06, stripeCols[i],
        s * (4.0 - i * 0.08), y, MAIN_FRONT_Z + 0.018, 'DinerSignSpeedStripe');
    }
  });

  // Continuous seafoam outer neon border tubes on the main trapezoid.
  const mainBorderPts = [
    [-MAIN_W_BOTTOM * 0.5, MAIN_BOTTOM], [MAIN_W_BOTTOM * 0.5, MAIN_BOTTOM],
    [MAIN_W_TOP * 0.5, MAIN_TOP], [-MAIN_W_TOP * 0.5, MAIN_TOP]
  ];
  for (let i = 0; i < 4; i++) {
    const a = mainBorderPts[i], b = mainBorderPts[(i + 1) % 4];
    addStrut(mainGroup, a[0], a[1], MAIN_FRONT_Z + 0.025, b[0], b[1], MAIN_FRONT_Z + 0.025,
      0.075, 0.055, borderNeonMat, 'DinerSignBorderNeonTube');
  }
  // A couple of inner warm-cream trim strips along the bottom edge.
  addBox(mainGroup, 5.8, 0.055, 0.05, creamNeonMat, 0, MAIN_BOTTOM + 0.12, MAIN_FRONT_Z + 0.022);

  // Top arched anchor crest (Y 5.3 .. 6.6).
  const crestShape = archShape(CREST_W, CREST_H);
  const crestUv = function (x, y) {
    return [(x + CREST_W * 0.5) / CREST_W, y / CREST_H];
  };
  const crestGroup = buildCabinet({
    name: 'DinerSignAnchorCrest',
    shape: crestShape,
    wBottom: CREST_W, wTop: CREST_W, height: CREST_H,
    depth: CREST_D, bottom: CREST_BOTTOM, frontZ: CREST_FRONT_Z,
    faceMat: crestFaceMat, uvFn: crestUv
  });
  // Override the rim lips added by buildCabinet for the arch with a warmer look.
  crestGroup.children.forEach(function (c) {
    if (/RimLip/.test(c.name || '')) c.material = trimMat;
  });
  // Low-poly neon arch trim strips (seafoam outer + warm-cream inner).
  function archCurve(hw, straight, ry, z) {
    const pts = [];
    const segs = 8;
    pts.push(new THREE.Vector3(-hw, CREST_BOTTOM, z));
    pts.push(new THREE.Vector3(-hw, CREST_BOTTOM + straight, z));
    for (let i = 1; i < segs; i++) {
      const a = (i / segs) * Math.PI;
      pts.push(new THREE.Vector3(-Math.cos(a) * hw, CREST_BOTTOM + straight + Math.sin(a) * ry, z));
    }
    pts.push(new THREE.Vector3(hw, CREST_BOTTOM + straight, z));
    pts.push(new THREE.Vector3(hw, CREST_BOTTOM, z));
    return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05);
  }
  const straightCrest = CREST_H * 0.26;
  const outerArch = new THREE.Mesh(
    new THREE.TubeGeometry(archCurve(CREST_W * 0.5 - 0.04, straightCrest, CREST_H - straightCrest - 0.04, CREST_FRONT_Z + 0.03),
      16, 0.048, 4, false), borderNeonMat);
  outerArch.name = 'DinerSignCrestArchNeon';
  outerArch.castShadow = false;
  crestGroup.add(outerArch);
  const innerArch = new THREE.Mesh(
    new THREE.TubeGeometry(archCurve(CREST_W * 0.5 - 0.15, straightCrest, CREST_H - straightCrest - 0.15, CREST_FRONT_Z + 0.034),
      16, 0.028, 4, false), creamNeonMat);
  innerArch.name = 'DinerSignCrestInnerNeon';
  innerArch.castShadow = false;
  crestGroup.add(innerArch);
  group.add(crestGroup);

  /* ---------- 2. day / night neon lights ---------- */
  const warmLight = new THREE.PointLight(0xff9b7a, 0, 14);
  warmLight.position.set(0, 3.8, 1.2);
  warmLight.castShadow = false;
  warmLight.name = 'DinerSignWarmNeonLight';
  group.add(warmLight);

  const seamLight = new THREE.PointLight(0x42f5d4, 0, 14);
  seamLight.position.set(0, 5.6, 1.2);
  seamLight.castShadow = false;
  seamLight.name = 'DinerSignSeafoamNeonLight';
  group.add(seamLight);

  /* ---------- 3. optional colliders ---------- */
  const localColliders = [
    new THREE.Box3(new THREE.Vector3(-TRUSS_W * 0.5, 0, -TRUSS_D * 0.5),
      new THREE.Vector3(TRUSS_W * 0.5, TRUSS_H, TRUSS_D * 0.5)),
    new THREE.Box3(new THREE.Vector3(-MAIN_W_TOP * 0.5, SUB_BOTTOM, 0.1),
      new THREE.Vector3(MAIN_W_TOP * 0.5, CREST_TOP, MAIN_FRONT_Z + 0.05))
  ];
  const colliderMeshes = [];
  if (includeColliders) {
    localColliders.forEach(function (b, i) {
      const size = b.getSize(new THREE.Vector3());
      const center = b.getCenter(new THREE.Vector3());
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z));
      mesh.position.copy(center);
      mesh.visible = false;
      mesh.name = 'DinerSignCollider_' + i;
      mesh.userData.isCollider = true;
      mesh.userData.dynamic = true;
      group.add(mesh);
      colliderMeshes.push(mesh);
    });
  }
  const worldColliders = [new THREE.Box3(), new THREE.Box3()];
  function refreshColliders() {
    if (!includeColliders) return;
    group.updateMatrixWorld(true);
    for (let i = 0; i < localColliders.length; i++) {
      worldColliders[i].copy(localColliders[i]).applyMatrix4(group.matrixWorld);
    }
  }
  refreshColliders();

  /* ---------- 4. night mode + transformer flicker ---------- */
  let night = false;
  let nightApplied = false;
  let flickerTimer = 0;
  let nextFlicker = 3 + Math.random() * 4;
  const ACCENT_NIGHT = 1.65;
  const ACCENT_DAY = 0.15;

  function applyEmissive() {
    const faceI = night ? NIGHT_EMISSIVE : DAY_EMISSIVE;
    for (let i = 0; i < faceMats.length; i++) faceMats[i].emissiveIntensity = faceI;
    borderNeonMat.emissiveIntensity = night ? 1.7 : ACCENT_DAY;
    creamNeonMat.emissiveIntensity = night ? 1.55 : ACCENT_DAY;
    coralNeonMat.emissiveIntensity = night ? 1.55 : ACCENT_DAY;
    accentNeonMat.emissiveIntensity = night
      ? (flickerTimer > 0 ? FLICKER_DIP : ACCENT_NIGHT) : ACCENT_DAY;
  }

  function setNightMode(isNight) {
    const n = !!isNight;
    if (nightApplied && n === night) return night;
    night = n;
    nightApplied = true;
    flickerTimer = 0;
    if (night) nextFlicker = 2.5 + Math.random() * 4.5;
    warmLight.visible = night;
    seamLight.visible = night;
    warmLight.intensity = night ? 1.5 : 0;
    seamLight.intensity = night ? 0.9 : 0;
    group.userData.isNight = night;
    applyEmissive();
    return night;
  }

  function update(deltaTime, isNight) {
    if (typeof isNight === 'boolean' && isNight !== night) setNightMode(isNight);
    const dt = Number(deltaTime);
    if (!(dt > 0) || !night || !enableFlicker) return;
    if (flickerTimer > 0) {
      flickerTimer -= dt;
      if (flickerTimer <= 0) {
        flickerTimer = 0;
        nextFlicker = 2.8 + Math.random() * 5.5;
      }
      accentNeonMat.emissiveIntensity = flickerTimer > 0 ? FLICKER_DIP : ACCENT_NIGHT;
    } else {
      nextFlicker -= dt;
      if (nextFlicker <= 0) {
        flickerTimer = FLICKER_TIME;
        accentNeonMat.emissiveIntensity = FLICKER_DIP;
      }
    }
  }

  /* ---------- 5. roof mounting helper ---------- */
  function mountOnRoof(buildingMeshOrBox, offset = {}, rotationY = 0) {
    const box = new THREE.Box3();
    if (buildingMeshOrBox && buildingMeshOrBox.isBox3) {
      box.copy(buildingMeshOrBox);
    } else if (buildingMeshOrBox) {
      if (buildingMeshOrBox.updateWorldMatrix) buildingMeshOrBox.updateWorldMatrix(true, true);
      box.setFromObject(buildingMeshOrBox);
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

  /* ---------- expose API ---------- */
  group.mountOnRoof = mountOnRoof;
  group.setNightMode = setNightMode;
  group.update = update;
  group.userData.isNight = false;
  group.userData.enableFlicker = enableFlicker;
  group.userData.includeColliders = includeColliders;
  group.userData.colliders = worldColliders;
  group.userData.colliderMeshes = colliderMeshes;
  group.userData.mountOnRoof = mountOnRoof;
  group.userData.setNightMode = setNightMode;
  group.userData.update = update;
  group.userData.info = {
    width: MAIN_W_TOP,
    cabinetHeight: MAIN_H,
    cabinetDepth: MAIN_D,
    totalHeight: CREST_TOP,
    trussWidth: TRUSS_W,
    trussHeight: TRUSS_H,
    trussDepth: TRUSS_D,
    faceMats: faceMats,
    mainFaceMat: mainFaceMat,
    crestFaceMat: crestFaceMat,
    subFaceMat: subFaceMat,
    accentNeonMat: accentNeonMat,
    warmLight: warmLight,
    seamLight: seamLight
  };

  group.userData.batchableRoot = true;
  group.traverse(function (o) {
    if (!o.userData) o.userData = {};
    o.userData.seasideDinerSign = true;
  });

  if (opts.position && isFinite(Number(opts.position.x))) {
    group.position.set(Number(opts.position.x) || 0, Number(opts.position.y) || 0, Number(opts.position.z) || 0);
  }
  if (isFinite(Number(opts.x))) group.position.x = Number(opts.x);
  if (isFinite(Number(opts.y))) group.position.y = Number(opts.y);
  if (isFinite(Number(opts.z))) group.position.z = Number(opts.z);
  if (isFinite(Number(opts.rotationY))) group.rotation.y = Number(opts.rotationY);
  if (opts.parent && typeof opts.parent.add === 'function') opts.parent.add(group);

  setNightMode(opts.isNight === true);
  return group;
}

export function disposeSeasideDinerSignResources() {
  // Textures/materials are created per sign instance, so disposal is handled
  // by the caller walking the sign group.
}

createSeasideDinerSign.NIGHT_EMISSIVE = NIGHT_EMISSIVE;
createSeasideDinerSign.DAY_EMISSIVE = DAY_EMISSIVE;
createSeasideDinerSign.TOTAL_HEIGHT = CREST_TOP;
createSeasideDinerSign.TRUSS_WIDTH = TRUSS_W;
createSeasideDinerSign.TRUSS_DEPTH = TRUSS_D;

export default createSeasideDinerSign;
