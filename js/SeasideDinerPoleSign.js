/* SeasideDinerPoleSign.js
 * Reusable ES module (standard "three" import only) for a low-poly 1998
 * PSX-style roadside pole sign reading "SEASIDE DINER" with an
 * "OPEN 24 HOURS" lower cabinet and a top anchor crest. Double-sided by
 * default so oncoming and departing traffic both see the illuminated faces.
 *
 * Origin (0, 0, 0) is the bottom centre of the concrete footing.
 *
 * API:
 *   const sign = createSeasideDinerPoleSign({ doubleSided: true, includeCollider: true, enableFlicker: true });
 *   scene.add(sign);
 *   sign.placeAtRoadside(x, y, z, rotationY);
 *   sign.setNightMode(isNight);
 *   sign.update(deltaTime);            // or sign.update(dt, isNight)
 */
import * as THREE from 'three';

/* ---------- dimensions ---------- */
const FOOTING_W = 1.1;
const FOOTING_H = 0.85;
const FLANGE_SIZE = 0.65;
const FLANGE_H = 0.08;
const POLE_RADIUS = 0.22;
const POLE_BOTTOM = 0.85;
const POLE_TOP = 5.4;
const POLE_SEGMENTS = 8;

const SUB_W_TOP = 3.6;
const SUB_W_BOTTOM = 3.28;
const SUB_H = 0.65;
const SUB_D = 0.55;
const SUB_BOTTOM = 4.65;
const SUB_TOP = 5.3;

const MAIN_W_TOP = 7.2;
const MAIN_W_BOTTOM = 5.6;
const MAIN_H = 2.7;
const MAIN_D = 0.65;
const MAIN_BOTTOM = 5.3;
const MAIN_TOP = 8.0;

const CREST_W = 2.2;
const CREST_H = 1.2;
const CREST_D = 0.6;
const CREST_BOTTOM = 7.95;
const CREST_TOP = 9.15;

const FRONT_Z = MAIN_D * 0.5;
const SUB_FRONT_Z = SUB_D * 0.5;
const CREST_FRONT_Z = CREST_D * 0.5;

const NIGHT_EMISSIVE = 1.45;
const DAY_EMISSIVE = 0.12;
const FLICKER_DIP = 0.55;
const FLICKER_TIME = 0.08;

const COLOR_BODY = 0x2c4249;
const COLOR_TRIM = 0x484c50;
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
  for (let i = 0; i < (amount || 900); i++) {
    const x = Math.floor(rnd() * w), y = Math.floor(rnd() * h);
    const r = rnd();
    if (r < 0.34) g.fillStyle = 'rgba(5,13,16,0.28)';
    else if (r < 0.62) g.fillStyle = 'rgba(40,68,74,0.20)';
    else if (r < 0.82) g.fillStyle = 'rgba(72,102,106,0.12)';
    else g.fillStyle = 'rgba(150,170,168,0.07)';
    g.fillRect(x, y, rnd() < 0.25 ? 2 : 1, rnd() < 0.25 ? 2 : 1);
  }
  for (let i = 0; i < 58; i++) {
    const edge = Math.floor(rnd() * 4);
    let x, y;
    if (edge === 0) { x = rnd() * w; y = rnd() * 12; }
    else if (edge === 1) { x = rnd() * w; y = h - rnd() * 12; }
    else if (edge === 2) { x = rnd() * 10; y = rnd() * h; }
    else { x = w - rnd() * 10; y = rnd() * h; }
    g.fillStyle = rnd() < 0.55 ? 'rgba(116,72,40,0.26)' : 'rgba(4,10,12,0.24)';
    g.fillRect(Math.floor(x), Math.floor(y), 1 + Math.floor(rnd() * 3), 4 + Math.floor(rnd() * 16));
  }
}

/* ---------- procedural textures ---------- */
function createMainFaceTexture() {
  const W = 512, H = 256;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#19282e';
  g.fillRect(0, 0, W, H);
  addDistress(g, W, H, 0x5ea51de, 1500);
  g.fillStyle = 'rgba(22,40,46,0.55)';
  g.fillRect(22, 20, W - 44, H - 40);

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
  g.fillStyle = 'rgba(4,8,10,0.9)';
  g.fillText('SEASIDE', 262, sy + 6);
  g.lineJoin = 'round';
  g.strokeStyle = '#3d0f0a';
  g.lineWidth = 10;
  g.strokeText('SEASIDE', 256, sy);
  g.fillStyle = '#f04838';
  g.fillText('SEASIDE', 256, sy);
  g.strokeStyle = 'rgba(255,158,138,0.55)';
  g.lineWidth = 7;
  g.strokeText('SEASIDE', 256, sy);
  g.strokeStyle = '#ff9e8a';
  g.lineWidth = 2.5;
  g.strokeText('SEASIDE', 256, sy);
  g.restore();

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
  const grad = g.createRadialGradient(64, 68, 4, 64, 68, 54);
  grad.addColorStop(0, 'rgba(66,245,212,0.32)');
  grad.addColorStop(0.55, 'rgba(66,245,212,0.12)');
  grad.addColorStop(1, 'rgba(66,245,212,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#42f5d4';
  g.lineWidth = 5;
  g.strokeRect(5, 5, W - 10, H - 10);
  g.strokeStyle = '#fff3cf';
  g.lineWidth = 2;
  g.strokeRect(12, 12, W - 24, H - 24);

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
    g.beginPath(); g.arc(64, 32, 10, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(64, 44); g.lineTo(64, 104); g.stroke();
    g.beginPath(); g.moveTo(45, 54); g.lineTo(83, 54); g.stroke();
    g.beginPath(); g.arc(64, 82, 28, Math.PI * 0.14, Math.PI * 0.86, false); g.stroke();
    g.beginPath(); g.moveTo(32, 80); g.lineTo(46, 74); g.lineTo(39, 93); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(96, 80); g.lineTo(82, 74); g.lineTo(89, 93); g.closePath(); g.fill();
    g.shadowBlur = 0;
  }
  drawAnchor('#fff5d6', 9, '#42f5d4', 12);
  drawAnchor('#fff5d6', 6, null, 0);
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
    g.fillStyle = '#1b2022'; g.fillRect(x, 0, 2, 64);
    g.fillStyle = '#32393c'; g.fillRect(x + 2, 0, 2, 64);
    g.fillStyle = '#202528'; g.fillRect(x + 4, 0, 2, 64);
    g.fillStyle = '#2c3235'; g.fillRect(x + 6, 0, 2, 64);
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

function createConcreteTexture() {
  const W = 64, H = 128;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.fillStyle = '#7a7e80';
  g.fillRect(0, 0, W, H);
  const rnd = seeded(0xc0c2e7e);
  for (let i = 0; i < 360; i++) {
    const v = Math.floor(98 + rnd() * 48);
    g.fillStyle = 'rgba(' + v + ',' + (v + 2) + ',' + (v + 3) + ',0.5)';
    g.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H), 1 + Math.floor(rnd() * 2), 1 + Math.floor(rnd() * 2));
  }
  // Salt-stain darkening at the base (canvas bottom = v=0).
  for (let y = H - 38; y < H; y++) {
    const t = (y - (H - 38)) / 38;
    g.fillStyle = 'rgba(45,52,48,' + (0.1 + t * 0.45).toFixed(3) + ')';
    g.fillRect(0, y, W, 1);
  }
  for (let i = 0; i < 26; i++) {
    g.fillStyle = 'rgba(38,50,42,0.28)';
    const sx = Math.floor(rnd() * W);
    g.fillRect(sx, H - 18 - Math.floor(rnd() * 26), 1 + Math.floor(rnd() * 2), 12 + Math.floor(rnd() * 22));
  }
  return canvasTexture(c, true);
}

function createSteelTexture() {
  const c = makeCanvas(64, 128);
  const g = c.getContext('2d');
  g.fillStyle = '#454a4f';
  g.fillRect(0, 0, 64, 128);
  const rnd = seeded(0x57ee1d);
  for (let i = 0; i < 300; i++) {
    const r = rnd();
    g.fillStyle = r < 0.42 ? 'rgba(26,30,33,0.35)' :
      r < 0.72 ? 'rgba(96,104,110,0.28)' :
      r < 0.92 ? 'rgba(122,78,48,0.26)' : 'rgba(88,54,32,0.34)';
    g.fillRect(Math.floor(rnd() * 64), Math.floor(rnd() * 128), 1 + Math.floor(rnd() * 5), 1 + Math.floor(rnd() * 3));
  }
  for (let i = 0; i < 22; i++) {
    g.fillStyle = 'rgba(126,82,48,0.30)';
    g.fillRect(Math.floor(rnd() * 64), Math.floor(rnd() * 128), 1 + Math.floor(rnd() * 2), 8 + Math.floor(rnd() * 30));
  }
  const t = canvasTexture(c, true);
  t.repeat.set(3, 2);
  return t;
}

/* ---------- geometry helpers ---------- */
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
  const s = new THREE.Shape();
  const hw = w * 0.5;
  const straight = h * 0.26;
  const ry = h - straight;
  s.moveTo(-hw, 0);
  s.lineTo(hw, 0);
  s.lineTo(hw, straight);
  const segs = 8;
  for (let i = 1; i < segs; i++) {
    const a = (i / segs) * Math.PI;
    s.lineTo(Math.cos(a) * hw, straight + Math.sin(a) * ry);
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
    const [u, v] = uvFn(pos.getX(i), pos.getY(i));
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
    flatShading: true,
    side: THREE.FrontSide
  });
}

export function createSeasideDinerPoleSign(options = {}) {
  const opts = options || {};
  const doubleSided = opts.doubleSided !== false;
  const includeCollider = opts.includeCollider !== false;
  const enableFlicker = opts.enableFlicker !== false;

  const group = new THREE.Group();
  group.name = opts.name || 'SeasideDinerPoleSign';

  const concreteTex = createConcreteTexture();
  const steelTex = createSteelTexture();
  const corrTex = createCorrugatedTexture();
  const mainTex = createMainFaceTexture();
  const crestTex = createCrestTexture();
  const subTex = createSubFaceTexture();

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, map: concreteTex, roughness: 0.95, metalness: 0.02, flatShading: true
  });
  concreteMat.name = 'DinerPoleSignWeatheredConcrete';
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, map: steelTex, roughness: 0.68, metalness: 0.52, flatShading: true
  });
  steelMat.name = 'DinerPoleSignSteel';
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x3d4145, roughness: 0.72, metalness: 0.55, flatShading: true
  });
  darkSteelMat.name = 'DinerPoleSignRustedCollar';
  const bodyMat = new THREE.MeshStandardMaterial({
    color: COLOR_BODY, roughness: 0.82, metalness: 0.16, flatShading: true
  });
  bodyMat.name = 'DinerPoleSignTealSheetMetal';
  const trimMat = new THREE.MeshStandardMaterial({
    color: COLOR_TRIM, roughness: 0.74, metalness: 0.46, flatShading: true
  });
  trimMat.name = 'DinerPoleSignRustedTrim';
  const corrMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, map: corrTex, roughness: 0.86, metalness: 0.36, flatShading: true
  });
  corrMat.name = 'DinerPoleSignCorrugatedBack';

  const mainFaceMat = makeFaceMaterial(mainTex);
  mainFaceMat.name = 'DinerPoleSignMainFace';
  const crestFaceMat = makeFaceMaterial(crestTex);
  crestFaceMat.name = 'DinerPoleSignCrestFace';
  const subFaceMat = makeFaceMaterial(subTex);
  subFaceMat.name = 'DinerPoleSignSubFace';

  function neonMat(hex, name) {
    const m = new THREE.MeshStandardMaterial({
      color: hex, emissive: hex, emissiveIntensity: 0.15,
      roughness: 0.4, metalness: 0.15, flatShading: true
    });
    m.name = name;
    return m;
  }
  const borderNeonMat = neonMat(COLOR_SEAFOAM, 'DinerPoleSignBorderNeon');
  const accentNeonMat = neonMat(COLOR_SEAFOAM, 'DinerPoleSignShoulderAccentNeon');
  const creamNeonMat = neonMat(COLOR_CREAM, 'DinerPoleSignWarmCreamNeon');
  const coralNeonMat = neonMat(0xf04838, 'DinerPoleSignCoralStripeNeon');
  const faceMats = [mainFaceMat, crestFaceMat, subFaceMat];

  /* ---------- concrete footing, flange collar and steel pole ---------- */
  const baseGroup = new THREE.Group();
  baseGroup.name = 'DinerPoleSignBase';
  group.add(baseGroup);

  const pierRadius = FOOTING_W / (2 * Math.cos(Math.PI / 8));
  const pierGeo = new THREE.CylinderGeometry(pierRadius * 0.97, pierRadius, FOOTING_H, 8);
  const pier = new THREE.Mesh(pierGeo, concreteMat);
  pier.position.y = FOOTING_H * 0.5;
  pier.rotation.y = Math.PI / 8;
  pier.castShadow = true;
  pier.receiveShadow = true;
  pier.name = 'DinerPoleSignFooting';
  baseGroup.add(pier);
  // Chamfered concrete top cap.
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(pierRadius * 0.82, pierRadius * 0.97, 0.09, 8), concreteMat);
  cap.position.y = FOOTING_H - 0.045;
  cap.rotation.y = Math.PI / 8;
  cap.castShadow = true;
  baseGroup.add(cap);

  // Bolted steel flange plate (0.65 x 0.08 x 0.65) on top of the pier.
  addBox(baseGroup, FLANGE_SIZE, FLANGE_H, FLANGE_SIZE, darkSteelMat, 0, FOOTING_H, 0,
    'DinerPoleSignFlange');
  [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]].forEach(function (p) {
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 6), steelMat);
    bolt.position.set(p[0], FOOTING_H + FLANGE_H * 0.5 + 0.02, p[1]);
    bolt.castShadow = true;
    baseGroup.add(bolt);
  });
  // Rusted steel gusset collar at the pole base.
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.34, 0.16, 8), darkSteelMat);
  collar.position.y = FOOTING_H + 0.17;
  collar.rotation.y = Math.PI / 8;
  baseGroup.add(collar);
  [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (dir) {
    addBox(baseGroup, dir[0] ? 0.2 : 0.075, 0.34, dir[1] ? 0.2 : 0.075, darkSteelMat,
      dir[0] * 0.24, FOOTING_H + 0.25, dir[1] * 0.24);
  });

  // Tall 8-sided steel pole rising from the footing into the cabinets.
  const poleH = POLE_TOP - POLE_BOTTOM;
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(POLE_RADIUS, POLE_RADIUS, poleH, POLE_SEGMENTS),
    steelMat);
  pole.position.y = POLE_BOTTOM + poleH * 0.5;
  pole.castShadow = true;
  pole.receiveShadow = true;
  pole.name = 'DinerPoleSignPole';
  group.add(pole);
  // Horizontal weld-seam rings every ~1.5 m.
  [2.35, 3.85, 5.1, 6.6, 8.6].forEach(function (y) {
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(POLE_RADIUS + 0.016, POLE_RADIUS + 0.016, 0.055, POLE_SEGMENTS),
      trimMat);
    ring.position.y = y;
    ring.castShadow = false;
    ring.name = 'DinerPoleSignWeldSeam';
    group.add(ring);
  });
  // Short pole brace brackets under the lower cabinet.
  [4.45].forEach(function (y) {
    const collar2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.12, 8), darkSteelMat);
    collar2.position.y = y;
    group.add(collar2);
  });

  /* ---------- double-sided stepped Googie cabinet builder ---------- */
  function buildCabinet(cfg) {
    const g = new THREE.Group();
    g.name = cfg.name;
    const extrude = new THREE.ExtrudeGeometry(cfg.shape, {
      depth: cfg.depth, bevelEnabled: false, curveSegments: 1, steps: 1
    });
    // ExtrudeGeometry extrudes from z=0 to +depth; centre it on z=0.
    const body = new THREE.Mesh(extrude, [corrMat, bodyMat]);
    body.position.set(0, cfg.bottom, -cfg.depth * 0.5);
    body.castShadow = true;
    body.receiveShadow = true;
    body.name = cfg.name + 'Body';
    g.add(body);

    const faceGeo = makeFaceGeometry(cfg.shape, cfg.uvFn);
    const front = new THREE.Mesh(faceGeo, cfg.faceMat);
    front.position.set(0, cfg.bottom, cfg.depth * 0.5 + 0.004);
    front.name = cfg.name + 'FaceFront';
    g.add(front);
    if (doubleSided) {
      const back = new THREE.Mesh(faceGeo, cfg.faceMat);
      back.position.set(0, cfg.bottom, -cfg.depth * 0.5 - 0.004);
      back.rotation.y = Math.PI;
      back.name = cfg.name + 'FaceBack';
      g.add(back);
    }
    const wb = cfg.wBottom, wt = cfg.wTop, lipH = 0.08;
    const sides = doubleSided ? [1, -1] : [1];
    sides.forEach(function (side) {
      addBox(g, wt + 0.1, lipH, 0.13, trimMat, 0,
        cfg.bottom + cfg.height + lipH * 0.25, side * (cfg.depth * 0.5 - 0.03),
        cfg.name + 'RimLipTop');
      addBox(g, wb + 0.1, lipH, 0.13, trimMat, 0,
        cfg.bottom - lipH * 0.25, side * (cfg.depth * 0.5 - 0.03),
        cfg.name + 'RimLipBottom');
    });
    return g;
  }

  // Lower OPEN 24 HOURS sub-cabinet (Y 4.65 .. 5.3).
  const subShape = trapezoidShape(SUB_W_BOTTOM, SUB_W_TOP, SUB_H);
  const subUv = function (x, y) {
    const t = y / SUB_H;
    const w = SUB_W_BOTTOM + (SUB_W_TOP - SUB_W_BOTTOM) * t;
    return [(x + w * 0.5) / w, t];
  };
  const subGroup = buildCabinet({
    name: 'DinerPoleSignSubCabinet',
    shape: subShape,
    wBottom: SUB_W_BOTTOM, wTop: SUB_W_TOP, height: SUB_H,
    depth: SUB_D, bottom: SUB_BOTTOM,
    faceMat: subFaceMat, uvFn: subUv
  });
  group.add(subGroup);

  // Main trapezoidal cabinet (Y 5.3 .. 8.0).
  const mainShape = trapezoidShape(MAIN_W_BOTTOM, MAIN_W_TOP, MAIN_H);
  const mainUv = function (x, y) {
    const t = y / MAIN_H;
    const w = MAIN_W_BOTTOM + (MAIN_W_TOP - MAIN_W_BOTTOM) * t;
    return [(x + w * 0.5) / w, t];
  };
  const mainGroup = buildCabinet({
    name: 'DinerPoleSignMainCabinet',
    shape: mainShape,
    wBottom: MAIN_W_BOTTOM, wTop: MAIN_W_TOP, height: MAIN_H,
    depth: MAIN_D, bottom: MAIN_BOTTOM,
    faceMat: mainFaceMat, uvFn: mainUv
  });
  group.add(mainGroup);

  const sidesBoth = doubleSided ? [1, -1] : [1];
  sidesBoth.forEach(function (side) {
    const z = side * (FRONT_Z + 0.025);
    // Shoulder ledges and raised neon accent bars on both faces.
    [-1, 1].forEach(function (s) {
      addBox(mainGroup, 0.58, 0.18, 0.11, bodyMat,
        s * 3.18, 7.56, side * (FRONT_Z - 0.04));
      addBox(mainGroup, 0.66, 0.07, 0.13, trimMat,
        s * 3.18, 7.68, side * (FRONT_Z - 0.02));
      addBox(mainGroup, 0.52, 0.07, 0.06, accentNeonMat,
        s * 3.12, 7.34, z, 'DinerPoleSignShoulderAccent');
      addBox(mainGroup, 0.48, 0.055, 0.06, accentNeonMat,
        s * 3.1, 7.2, z, 'DinerPoleSignShoulderAccent');
      const stripeCols = [coralNeonMat, creamNeonMat, coralNeonMat];
      for (let i = 0; i < 3; i++) {
        const y = MAIN_BOTTOM + 0.64 + i * 0.17;
        const len = 0.62 - i * 0.08;
        addBox(mainGroup, len, 0.065, 0.055, stripeCols[i],
          s * (3.12 - i * 0.07), y, z, 'DinerPoleSignSpeedStripe');
      }
    });
    // Outer neon border tubes on each face.
    const pts = [
      [-MAIN_W_BOTTOM * 0.5, MAIN_BOTTOM], [MAIN_W_BOTTOM * 0.5, MAIN_BOTTOM],
      [MAIN_W_TOP * 0.5, MAIN_TOP], [-MAIN_W_TOP * 0.5, MAIN_TOP]
    ];
    for (let i = 0; i < 4; i++) {
      const a = pts[i], b = pts[(i + 1) % 4];
      addStrut(mainGroup, a[0], a[1], side * (FRONT_Z + 0.028),
        b[0], b[1], side * (FRONT_Z + 0.028),
        0.075, 0.055, borderNeonMat, 'DinerPoleSignBorderNeonTube');
    }
    addBox(mainGroup, 4.4, 0.055, 0.05, creamNeonMat, 0,
      MAIN_BOTTOM + 0.11, side * (FRONT_Z + 0.026));
  });

  // Top arched anchor crest (Y 7.95 .. 9.15).
  const crestShape = archShape(CREST_W, CREST_H);
  const crestUv = function (x, y) {
    return [(x + CREST_W * 0.5) / CREST_W, y / CREST_H];
  };
  const crestGroup = buildCabinet({
    name: 'DinerPoleSignAnchorCrest',
    shape: crestShape,
    wBottom: CREST_W, wTop: CREST_W, height: CREST_H,
    depth: CREST_D, bottom: CREST_BOTTOM,
    faceMat: crestFaceMat, uvFn: crestUv
  });
  // Shorten the crest lip boxes so they trim the base only.
  crestGroup.children.forEach(function (c) {
    if (c.name === 'DinerPoleSignAnchorCrestRimLipTop') c.visible = false;
  });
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
  sidesBoth.forEach(function (side) {
    const z = side * (CREST_FRONT_Z + 0.032);
    const outer = new THREE.Mesh(
      new THREE.TubeGeometry(archCurve(CREST_W * 0.5 - 0.04, straightCrest, CREST_H - straightCrest - 0.04, z),
        16, 0.046, 4, false), borderNeonMat);
    outer.name = 'DinerPoleSignCrestArchNeon';
    crestGroup.add(outer);
    const inner = new THREE.Mesh(
      new THREE.TubeGeometry(archCurve(CREST_W * 0.5 - 0.14, straightCrest, CREST_H - straightCrest - 0.14, z),
        16, 0.027, 4, false), creamNeonMat);
    inner.name = 'DinerPoleSignCrestInnerNeon';
    crestGroup.add(inner);
  });
  group.add(crestGroup);

  /* ---------- day / night neon light ---------- */
  const glowLight = new THREE.PointLight(0xff9b7a, 0, 18);
  glowLight.position.set(0, 5.2, 0);
  glowLight.castShadow = false;
  glowLight.name = 'DinerPoleSignDinerGlow';
  group.add(glowLight);

  /* ---------- collider (radius 0.35 m, height 9.2 m) ---------- */
  let collider = null;
  let colliderBox = null;
  const colliderMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.35, 9.2, 8),
    new THREE.MeshBasicMaterial({ visible: false }));
  colliderMesh.position.y = 4.6;
  colliderMesh.visible = false;
  colliderMesh.name = 'DinerPoleSignCollider';
  colliderMesh.userData.isCollider = true;
  if (includeCollider) group.add(colliderMesh);

  function syncCollider() {
    if (!includeCollider) return;
    group.updateMatrixWorld(true);
    colliderBox = new THREE.Box3().setFromObject(colliderMesh);
    if (!collider) {
      collider = { x: group.position.x, y: group.position.y, z: group.position.z, r: 0.35, type: 'seaside_diner_pole_sign', y0: group.position.y, y1: group.position.y + 9.2, height: 9.2, radius: 0.35 };
      if (CCWorld()) {
        if (!CCWorld().obstacles) CCWorld().obstacles = [];
        CCWorld().obstacles.push(collider);
      }
    } else {
      collider.x = group.position.x;
      collider.z = group.position.z;
      collider.y = group.position.y;
      collider.y0 = group.position.y;
      collider.y1 = group.position.y + 9.2;
    }
  }
  function CCWorld() {
    return (typeof window !== 'undefined' && window.CC && window.CC.World) ? window.CC.World : null;
  }
  syncCollider();

  /* ---------- night mode + flicker ---------- */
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
    glowLight.visible = night;
    glowLight.intensity = night ? 1.8 : 0;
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

  function placeAtRoadside(x, y, z, rotationY = 0) {
    group.position.set(Number(x) || 0, Number(y) || 0, Number(z) || 0);
    group.rotation.y = isFinite(Number(rotationY)) ? Number(rotationY) : 0;
    group.updateMatrixWorld(true);
    syncCollider();
    return group;
  }

  group.placeAtRoadside = placeAtRoadside;
  group.setNightMode = setNightMode;
  group.update = update;
  group.userData.isNight = false;
  group.userData.doubleSided = doubleSided;
  group.userData.enableFlicker = enableFlicker;
  group.userData.collider = collider;
  group.userData.colliderBox = colliderBox;
  group.userData.placeAtRoadside = placeAtRoadside;
  group.userData.setNightMode = setNightMode;
  group.userData.update = update;
  group.userData.info = {
    totalHeight: CREST_TOP,
    mainWidthTop: MAIN_W_TOP,
    mainWidthBottom: MAIN_W_BOTTOM,
    mainHeight: MAIN_H,
    mainBottom: MAIN_BOTTOM,
    subBottom: SUB_BOTTOM,
    subHeight: SUB_H,
    crestWidth: CREST_W,
    crestHeight: CREST_H,
    faceMats: faceMats,
    mainFaceMat: mainFaceMat,
    crestFaceMat: crestFaceMat,
    subFaceMat: subFaceMat,
    accentNeonMat: accentNeonMat,
    glowLight: glowLight,
    collider: collider,
    colliderBox: colliderBox
  };

  group.userData.batchableRoot = true;
  group.traverse(function (o) {
    if (!o.userData) o.userData = {};
    o.userData.seasideDinerPoleSign = true;
  });

  if (opts.position && isFinite(Number(opts.position.x))) {
    group.position.set(Number(opts.position.x) || 0, Number(opts.position.y) || 0, Number(opts.position.z) || 0);
  }
  if (isFinite(Number(opts.x))) group.position.x = Number(opts.x);
  if (isFinite(Number(opts.y))) group.position.y = Number(opts.y);
  if (isFinite(Number(opts.z))) group.position.z = Number(opts.z);
  if (isFinite(Number(opts.rotationY))) group.rotation.y = Number(opts.rotationY);
  if (opts.parent && typeof opts.parent.add === 'function') opts.parent.add(group);

  if (group.position.lengthSq() > 0 || group.rotation.y !== 0) {
    group.updateMatrixWorld(true);
    syncCollider();
  }
  setNightMode(opts.isNight === true);
  return group;
}

createSeasideDinerPoleSign.TOTAL_HEIGHT = CREST_TOP;
createSeasideDinerPoleSign.POLE_RADIUS = POLE_RADIUS;
createSeasideDinerPoleSign.NIGHT_EMISSIVE = NIGHT_EMISSIVE;

export default createSeasideDinerPoleSign;
