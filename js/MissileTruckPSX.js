/* MissileTruckPSX.js
 * Standalone ES6 Three.js module - standard "three" import only.
 * Low-poly PSX 8x8 heavy Transporter Erector Launcher (TEL) with tunnel-tuned
 * arcade physics, animated missile erector, stabilizers, chase camera and a
 * complete surface ballistic launch sequence with smoke/flight/explosion FX.
 */
import * as THREE from 'three';

const DEG = Math.PI / 180;
const WHEEL_RADIUS = 0.68;
const WHEEL_WIDTH = 0.52;
const WHEEL_X = 1.32;
const AXLES = [
  { z: 4.1, steer: true, factor: 1.0 },
  { z: 2.3, steer: true, factor: 0.6 },
  { z: -2.2, steer: false, factor: 0 },
  { z: -4.0, steer: false, factor: 0 }
];
const WHEELBASE = 8.1;
const MAX_FORWARD = 22.0;
const MAX_REVERSE = 9.0;
const MIN_TURN_RADIUS = 13.5;
const PITCH_RAD = 85 * DEG;
const DEPLOY_SECONDS = 2.8;
const IGNITION_SECONDS = 0.8;
const BOOST_SECONDS = 2.5;
const SMOKE_LIFE = 6.0;
const FORWARD = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function damp(cur, target, lambda, dt) {
  if (dt <= 0) return target;
  return target + (cur - target) * Math.exp(-lambda * dt);
}
function dampAngle(cur, target, lambda, dt) {
  let d = target - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return cur + d * (1 - Math.exp(-lambda * dt));
}
function moveToward(cur, target, maxDelta) {
  const d = target - cur;
  if (Math.abs(d) <= maxDelta) return target;
  return cur + Math.sign(d) * maxDelta;
}
function seeded(seed) {
  let s = seed >>> 0;
  return function () {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function canvasTex(canvas, repeat, name) {
  const t = new THREE.CanvasTexture(canvas);
  t.name = name || '';
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.anisotropy = 1;
  if (repeat && THREE.RepeatWrapping != null) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  if (THREE.SRGBColorSpace != null) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
function quantizeCanvas(canvas, ctx, strength) {
  const w = canvas.width, h = canvas.height;
  let img;
  try { img = ctx.getImageData(0, 0, w, h); } catch (err) { return; }
  const d = img.data;
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const step = 255 / 15, ds = strength == null ? 6 : strength;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const b = (bayer[((y & 3) << 2) | (x & 3)] / 16 - 0.5) * ds;
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const v = Math.max(0, Math.min(255, d[i + c] + b));
        d[i + c] = Math.round(v / step) * step;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

/* ---------- pixel-art truck / missile textures ---------- */
function makeBodyTexture(base, alt, seam, seed) {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  const rnd = seeded(seed);
  g.imageSmoothingEnabled = false;
  g.fillStyle = base;
  g.fillRect(0, 0, 128, 128);
  // Camo blocks.
  g.fillStyle = alt;
  for (let i = 0; i < 22; i++) {
    const x = Math.floor(rnd() * 128), y = Math.floor(rnd() * 128);
    const w = 8 + Math.floor(rnd() * 20), h = 5 + Math.floor(rnd() * 12);
    g.fillRect(x, y, w, h);
    if (x + w > 128) g.fillRect(x - 128, y, w, h);
  }
  // Grime and pixel noise.
  for (let i = 0; i < 900; i++) {
    const x = Math.floor(rnd() * 128), y = Math.floor(rnd() * 128);
    const dark = rnd() < 0.6;
    g.fillStyle = dark ? 'rgba(20,22,20,0.28)' : 'rgba(210,204,176,0.16)';
    g.fillRect(x, y, 1 + (rnd() < 0.25 ? 1 : 0), 1);
  }
  // Panel seams and rivets.
  g.fillStyle = seam;
  for (let y = 0; y < 128; y += 32) g.fillRect(0, y, 128, 2);
  for (let x = 0; x < 128; x += 64) g.fillRect(x, 0, 2, 128);
  g.fillStyle = 'rgba(20,22,20,0.45)';
  for (let y = 7; y < 128; y += 32) {
    for (let x = 7; x < 128; x += 16) g.fillRect(x, y, 2, 2);
  }
  // Tactical stencil number.
  g.fillStyle = 'rgba(215,210,180,0.78)';
  g.font = 'bold 21px "Courier New",monospace';
  g.fillText('8x8', 12, 58);
  g.font = 'bold 13px "Courier New",monospace';
  g.fillText('TEL-07', 68, 88);
  quantizeCanvas(c, g, 5);
  return canvasTex(c, true, 'missileTruckBody_' + base);
}

function makeStencilTexture(text, color, w, h) {
  const c = makeCanvas(w || 256, h || 64);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = color || '#d8d2b8';
  g.font = 'bold ' + Math.round((h || 64) * 0.56) + 'px "Courier New",monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, c.width * 0.5, c.height * 0.54);
  quantizeCanvas(c, g, 0);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  if (THREE.SRGBColorSpace != null) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function makeSmokeTexture() {
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  const rnd = seeded(0x5a0c);
  g.clearRect(0, 0, 64, 64);
  const cols = ['rgba(238,238,232,0.92)', 'rgba(200,200,196,0.85)', 'rgba(155,155,152,0.72)', 'rgba(105,105,103,0.55)'];
  for (let i = 0; i < 64; i++) {
    const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * 24;
    const x = Math.floor(32 + Math.cos(a) * rr);
    const y = Math.floor(32 + Math.sin(a) * rr);
    const s = 3 + Math.floor(rnd() * 8);
    g.fillStyle = cols[Math.min(cols.length - 1, Math.floor(rnd() * cols.length))];
    g.fillRect(x - (s >> 1), y - (s >> 1), s, s);
  }
  g.fillStyle = 'rgba(235,235,228,0.8)';
  g.fillRect(27, 27, 10, 10);
  quantizeCanvas(c, g, 4);
  return canvasTex(c, false, 'missileTruckSmoke');
}

/* ========================================================================== */
export function createMissileTruckPSX(options = {}) {
  const opts = options || {};
  const textures = [];
  const sharedGeos = [];
  const extraMats = [];
  const effectsUpdaters = [];
  const explosions = [];
  const smokePool = [];
  const wheelEntries = [];
  const outriggers = [];
  const tempVec = new THREE.Vector3();
  const tempVec2 = new THREE.Vector3();
  const tempQuat = new THREE.Quaternion();
  const tempMat = new THREE.Matrix4();

  /* ---------- textures & materials ---------- */
  const oliveTex = makeBodyTexture('#4d563f', '#3a4333', 'rgba(24,27,22,0.6)', 0x0a1);
  const desertTex = makeBodyTexture('#b29b6d', '#8e7a53', 'rgba(58,48,32,0.55)', 0x0a2);
  const smokeTex = makeSmokeTexture();
  const stencilTex = makeStencilTexture('ЗРК-7', '#d8d2b8', 256, 64);
  const tacticalTex = makeStencilTexture('07', '#e2ddc4', 64, 64);
  textures.push(oliveTex, desertTex, smokeTex, stencilTex, tacticalTex);

  function stdMat(name, color, rough, metal, map, extra) {
    const p = { name: name, color: color == null ? 0xffffff : color, roughness: rough == null ? 0.85 : rough, metalness: metal == null ? 0.1 : metal, map: map || null };
    if (extra) Object.assign(p, extra);
    const m = new THREE.MeshStandardMaterial(p);
    extraMats.push(m);
    return m;
  }
  function basicMat(name, color, extra) {
    const p = { name: name, color: color == null ? 0xffffff : color };
    if (extra) Object.assign(p, extra);
    const m = new THREE.MeshBasicMaterial(p);
    extraMats.push(m);
    return m;
  }

  const bodyMatOlive = stdMat('mtTruckOlive', 0xffffff, 0.84, 0.16, oliveTex);
  const bodyMatDesert = stdMat('mtTruckDesert', 0xffffff, 0.86, 0.12, desertTex);
  const chassisMat = opts.desert === true ? bodyMatDesert : bodyMatOlive;
  const steelDark = stdMat('mtSteelDark', 0x2c3135, 0.55, 0.6);
  const steel = stdMat('mtSteel', 0x6c747a, 0.45, 0.65);
  const steelLight = stdMat('mtSteelLight', 0x9aa3a8, 0.42, 0.62);
  const rubber = stdMat('mtRubber', 0x151718, 0.95, 0.02);
  const glassMat = stdMat('mtGlass', 0x14242c, 0.2, 0.55);
  const missileMat = stdMat('mtMissile', 0xd4d1c2, 0.52, 0.28);
  const missileDark = stdMat('mtMissileDark', 0x555e64, 0.55, 0.42);
  const missileRed = stdMat('mtMissileRed', 0x9c2f2b, 0.62, 0.2);
  const hydraulicMat = stdMat('mtHydraulic', 0xb3b9bb, 0.28, 0.85);
  const stencilMat = basicMat('mtStencil', 0xffffff, { map: stencilTex, transparent: true, depthWrite: false });
  const tacticalMat = basicMat('mtTactical', 0xffffff, { map: tacticalTex, transparent: true, depthWrite: false });
  const headlightMat = basicMat('mtHeadlight', 0x5f563d);
  const tailMat = basicMat('mtTaillight', 0x45100c);
  const strobeMat = basicMat('mtStrobe', 0x573b10);
  const exhaustMat = basicMat('mtExhaust', 0xffb14a, { transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const exhaustCoreMat = basicMat('mtExhaustCore', 0xfff0c8, { transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const reticleMat = basicMat('mtReticle', 0xff4c3a, { transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, fog: false });
  const reticleAmberMat = basicMat('mtReticleAmber', 0xffb347, { transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, fog: false });

  /* ---------- shared geometry ---------- */
  function cacheGeo(key, build) {
    let g = null;
    // Local cache per truck is small; geometries are disposed together.
    const found = sharedGeos.find(item => item.key === key);
    if (found) return found.geo;
    g = build();
    sharedGeos.push({ key: key, geo: g });
    return g;
  }
  function boxGeo(w, h, l) { return cacheGeo('b' + w + ',' + h + ',' + l, () => new THREE.BoxGeometry(w, h, l)); }
  function cylGeo(rt, rb, h, seg, axis) {
    return cacheGeo('c' + rt + ',' + rb + ',' + h + ',' + seg + ',' + (axis || 'y'), () => {
      const g = new THREE.CylinderGeometry(rt, rb, h, seg || 8);
      if (axis === 'x') g.rotateZ(Math.PI / 2);
      else if (axis === 'z') g.rotateX(Math.PI / 2);
      return g;
    });
  }
  function coneGeo(r, h, seg, axisZ) {
    return cacheGeo('k' + r + ',' + h + ',' + seg + ',' + (axisZ ? 'z' : 'y'), () => {
      const g = new THREE.ConeGeometry(r, h, seg || 8);
      if (axisZ) g.rotateX(Math.PI / 2);
      return g;
    });
  }
  function sphereGeo(r, ws, hs) { return cacheGeo('s' + r + ',' + ws + ',' + hs, () => new THREE.SphereGeometry(r, ws || 8, hs || 6)); }
  const tireGeo = cacheGeo('tire', () => {
    const g = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, WHEEL_WIDTH, 10);
    g.rotateZ(Math.PI / 2);
    return g;
  });
  const rimGeo = cacheGeo('rim', () => {
    const g = new THREE.CylinderGeometry(0.32, 0.32, WHEEL_WIDTH + 0.03, 8);
    g.rotateZ(Math.PI / 2);
    return g;
  });
  const hubGeo = cacheGeo('hub', () => {
    const g = new THREE.CylinderGeometry(0.14, 0.14, WHEEL_WIDTH + 0.08, 6);
    g.rotateZ(Math.PI / 2);
    return g;
  });

  function makeMesh(geo, mat, x, y, z, parent, rx, ry, rz) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.rotation.set(rx || 0, ry || 0, rz || 0, 'YXZ');
    if (parent) parent.add(m);
    return m;
  }

  /* ---------- truck scene graph ---------- */
  const group = new THREE.Group();
  group.name = opts.name || 'MissileTruckPSX';
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'MissileTruckBody';
  group.add(bodyGroup);

  // Chassis rails, cross-members and belly armor.
  makeMesh(boxGeo(1.15, 0.42, 10.7), steelDark, -0.84, 1.12, 0, bodyGroup);
  makeMesh(boxGeo(1.15, 0.42, 10.7), steelDark, 0.84, 1.12, 0, bodyGroup);
  makeMesh(boxGeo(2.55, 0.18, 9.9), chassisMat, 0, 1.02, -0.15, bodyGroup);
  [3.25, 1.75, -1.65, -3.15].forEach(z => {
    makeMesh(boxGeo(2.85, 0.22, 0.26), steelDark, 0, 0.86, z, bodyGroup);
  });
  makeMesh(boxGeo(2.7, 0.16, 0.32), steel, 0, 1.34, 5.16, bodyGroup);

  // Split armored cab at forward +Z.
  [-1, 1].forEach(side => {
    const cx = side * 0.74;
    makeMesh(boxGeo(1.34, 1.75, 2.3), chassisMat, cx, 2.35, 3.35, bodyGroup);
    // Sloped windshield.
    makeMesh(boxGeo(1.16, 0.86, 0.12), glassMat, cx, 2.85, 4.48, bodyGroup, -0.24, 0, 0);
    // Side window + door seam.
    makeMesh(boxGeo(0.10, 0.68, 0.92), glassMat, cx + side * 0.68, 2.76, 3.72, bodyGroup);
    makeMesh(boxGeo(0.06, 1.45, 0.08), steelDark, cx + side * 0.70, 2.12, 3.18, bodyGroup);
    // Roof armor slab.
    makeMesh(boxGeo(1.42, 0.18, 2.15), chassisMat, cx, 3.32, 3.3, bodyGroup);
    // Fender.
    makeMesh(boxGeo(0.52, 0.2, 2.55), chassisMat, side * 1.5, 1.72, 3.15, bodyGroup);
    // Side mirrors.
    makeMesh(boxGeo(0.05, 0.05, 0.7), steelDark, side * 1.85, 2.88, 4.05, bodyGroup);
    makeMesh(boxGeo(0.10, 0.42, 0.24), steelDark, side * 1.9, 2.78, 4.38, bodyGroup);
    // Door stencil.
    makeMesh(cacheGeo('doorStencilPlane', () => new THREE.PlaneGeometry(0.6, 0.6)), tacticalMat, cx + side * 0.685, 2.32, 3.55, bodyGroup, 0, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
  });
  // Armored central cab divider.
  makeMesh(boxGeo(0.24, 1.9, 2.35), steelDark, 0, 2.4, 3.3, bodyGroup);
  makeMesh(boxGeo(0.42, 0.42, 0.55), glassMat, 0, 2.75, 4.38, bodyGroup);
  // Roof light bar + amber strobe.
  makeMesh(boxGeo(1.25, 0.14, 0.34), steelDark, 0, 3.52, 3.15, bodyGroup);
  const strobeMesh = makeMesh(sphereGeo(0.15, 8, 6), strobeMat, 0, 3.67, 3.15, bodyGroup);
  makeMesh(boxGeo(0.42, 0.1, 0.42), steelDark, 0, 3.46, 3.15, bodyGroup);
  // Steel grille guard and bumper.
  for (let k = -1; k <= 1; k++) {
    makeMesh(boxGeo(0.12, 1.15, 0.14), steel, k * 0.78, 1.82, 4.62, bodyGroup);
  }
  makeMesh(boxGeo(2.45, 0.14, 0.16), steel, 0, 2.32, 4.62, bodyGroup);
  makeMesh(boxGeo(2.7, 0.26, 0.3), steelDark, 0, 1.36, 4.72, bodyGroup);
  // Forward ram bumper reaching the 11.4 m overall vehicle length envelope.
  makeMesh(boxGeo(3.05, 0.36, 0.36), steelDark, 0, 1.28, 5.48, bodyGroup);
  makeMesh(boxGeo(2.75, 0.5, 0.16), steel, 0, 1.52, 5.32, bodyGroup);
  [-1, 1].forEach(sd => makeMesh(boxGeo(0.34, 0.9, 0.5), steelDark, sd * 1.15, 1.38, 5.12, bodyGroup));
  // Headlights and red taillights.
  [-1, 1].forEach(side => {
    makeMesh(boxGeo(0.44, 0.26, 0.12), headlightMat, side * 1.05, 1.65, 4.67, bodyGroup);
    makeMesh(boxGeo(0.38, 0.22, 0.12), tailMat, side * 1.02, 1.52, -5.5, bodyGroup);
    // Rear bumper.
  });
  makeMesh(boxGeo(2.95, 0.28, 0.32), steelDark, 0, 0.98, -5.48, bodyGroup);
  // Rear deck / erector base.
  makeMesh(boxGeo(2.9, 0.22, 7.6), chassisMat, 0, 1.5, -1.45, bodyGroup);
  makeMesh(boxGeo(2.2, 0.35, 0.6), steelDark, 0, 1.8, -5.1, bodyGroup);
  [-1, 1].forEach(side => {
    makeMesh(boxGeo(0.18, 0.65, 0.55), steelDark, side * 1.1, 1.95, -5.1, bodyGroup);
    // Rear stabilizer/erector hinge cheeks.
    makeMesh(boxGeo(0.24, 0.82, 0.72), steel, side * 0.78, 2.25, -5.0, bodyGroup);
  });

  // Headlight spotlights.
  const headlightSpots = [];
  [-1, 1].forEach(side => {
    const spot = new THREE.SpotLight(0xfff1c8, 0, 55, 0.48, 0.5, 1.25);
    spot.position.set(side * 1.05, 1.65, 4.75);
    spot.castShadow = false;
    spot.visible = false;
    const target = new THREE.Object3D();
    target.position.set(side * 1.1, 0.6, 22);
    group.add(target);
    spot.target = target;
    group.add(spot);
    headlightSpots.push(spot);
  });

  // Erector cradle pivot at the rear of the chassis.
  const erectorGroup = new THREE.Group();
  erectorGroup.name = 'MissileTruckErector';
  erectorGroup.position.set(0, 2.15, -5.0);
  bodyGroup.add(erectorGroup);
  // Cradle side rails and cross beams along local +Z.
  [-0.62, 0.62].forEach(x => {
    makeMesh(boxGeo(0.26, 0.3, 9.1), steelDark, x, 0.58, 4.55, erectorGroup);
    makeMesh(boxGeo(0.16, 0.56, 0.3), steel, x, 0.86, 1.2, erectorGroup);
    makeMesh(boxGeo(0.16, 0.56, 0.3), steel, x, 0.86, 4.5, erectorGroup);
    makeMesh(boxGeo(0.16, 0.56, 0.3), steel, x, 0.86, 7.8, erectorGroup);
  });
  for (let z = 0.8; z <= 8.8; z += 2.0) {
    makeMesh(boxGeo(1.5, 0.18, 0.26), steel, 0, 0.48, z, erectorGroup);
  }
  // Hydraulic rams at the sides of the cradle.
  [-1, 1].forEach(side => {
    const ram = makeMesh(cylGeo(0.11, 0.13, 3.4, 6), hydraulicMat, side * 0.9, 0.95, 2.4, erectorGroup, -0.08, 0, 0);
    ram.name = 'ErectorRam';
  });
  // Raised cradle stop rails.
  makeMesh(boxGeo(1.45, 0.16, 0.4), steelDark, 0, 0.86, 0.2, erectorGroup);
  makeMesh(boxGeo(1.45, 0.16, 0.4), steel, 0, 0.86, 9.0, erectorGroup);

  // Build a full missile object with local +Z nose and total length 9.2 m.
  function createMissileObject() {
    const m = new THREE.Group();
    m.name = 'BallisticMissile';
    // Main body cylinder: length 7.2 centered at z=-1.0 (tail -4.6, front +2.6).
    makeMesh(cylGeo(0.58, 0.58, 7.2, 10, 'z'), missileMat, 0, 0, -1.0, m);
    // Nose cone: height 2.0 from z=+2.6 to tip z=+4.6.
    makeMesh(coneGeo(0.58, 2.0, 10, true), missileMat, 0, 0, 3.6, m);
    // Warhead band and raceway.
    makeMesh(cylGeo(0.595, 0.595, 0.34, 10, 'z'), missileRed, 0, 0, 1.9, m);
    makeMesh(boxGeo(0.10, 0.08, 6.4), missileDark, 0.40, 0.43, -1.0, m);
    // Tail thrust ring / nozzle.
    makeMesh(cylGeo(0.46, 0.58, 0.45, 10, 'z'), missileDark, 0, 0, -4.82, m);
    makeMesh(cylGeo(0.28, 0.4, 0.4, 8, 'z'), steelDark, 0, 0, -5.12, m);
    // Four tail fins.
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI * 0.5 + Math.PI * 0.25;
      const fx = Math.cos(a) * 0.82;
      const fy = Math.sin(a) * 0.82;
      const fin = makeMesh(boxGeo(0.08, 0.72, 1.55), missileDark, fx, fy, -4.05, m);
      fin.rotation.z = a - Math.PI * 0.5;
    }
    // Stencil markings on both sides.
    [-1, 1].forEach(side => {
      const label = makeMesh(cacheGeo('missileStencilPlane', () => new THREE.PlaneGeometry(1.75, 0.45)), stencilMat, side * 0.595, 0.06, -1.0, m, 0, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
      label.name = 'MissileStencil';
    });
    // Forward lifting lugs.
    makeMesh(boxGeo(0.1, 0.24, 0.24), steel, -0.32, 0.7, -2.7, m);
    makeMesh(boxGeo(0.1, 0.24, 0.24), steel, 0.32, 0.7, -2.7, m);
    return m;
  }
  const erectorMissile = createMissileObject();
  erectorMissile.position.set(0, 0.9, 4.5);
  erectorGroup.add(erectorMissile);

  // Outrigger stabilizer jacks at four chassis corners (in root, stay near ground).
  const outriggerPos = [[-1.38, 3.55], [1.38, 3.55], [1.38, -3.45], [-1.38, -3.45]];
  outriggerPos.forEach(q => {
    const side = Math.sign(q[0]);
    const g = new THREE.Group();
    g.position.set(q[0], 1.24, q[1]);
    const boom = makeMesh(boxGeo(1.0, 0.16, 0.2), steelDark, side * 0.45, 0, 0, g);
    boom.name = 'OutriggerBoom';
    const jack = makeMesh(cylGeo(0.12, 0.12, 1.0, 6), hydraulicMat, side * 0.82, -0.5, 0, g);
    jack.name = 'OutriggerJack';
    const pad = makeMesh(boxGeo(0.62, 0.14, 0.62), steelDark, side * 0.82, -1.06, 0, g);
    pad.name = 'OutriggerPad';
    group.add(g);
    outriggers.push({ group: g, jack: jack, pad: pad, side: side, x: q[0], z: q[1] });
  });

  // Eight wheels.
  AXLES.forEach((axle, ai) => {
    [-1, 1].forEach(side => {
      const steerPivot = new THREE.Group();
      steerPivot.position.set(side * WHEEL_X, WHEEL_RADIUS, axle.z);
      group.add(steerPivot);
      const spinGroup = new THREE.Group();
      const tire = new THREE.Mesh(tireGeo, rubber);
      tire.castShadow = true;
      spinGroup.add(tire);
      const rim = new THREE.Mesh(rimGeo, steelDark);
      spinGroup.add(rim);
      const hub = new THREE.Mesh(hubGeo, steel);
      spinGroup.add(hub);
      // Simple hub bolts / tread lugs.
      for (let b = 0; b < 6; b++) {
        const lug = new THREE.Mesh(boxGeo(0.10, 0.20, 0.30), rubber);
        const ang = b / 6 * Math.PI * 2;
        lug.position.set(0, Math.sin(ang) * (WHEEL_RADIUS - 0.02), Math.cos(ang) * (WHEEL_RADIUS - 0.02));
        spinGroup.add(lug);
      }
      steerPivot.add(spinGroup);
      wheelEntries.push({
        pivot: steerPivot, spin: spinGroup,
        x: side * WHEEL_X, z: axle.z, side: side,
        axle: ai, steerable: axle.steer, steerFactor: axle.factor,
        compression: 0, baseY: WHEEL_RADIUS
      });
    });
  });

  // Effects group lives in world space (target reticle, flight missile, smoke).
  const effectsGroup = new THREE.Group();
  effectsGroup.name = 'MissileTruckFX';
  if (opts.scene && opts.scene.add) opts.scene.add(effectsGroup);
  else if (opts.parent && opts.parent.add) opts.parent.add(effectsGroup);

  // Target reticle rings.
  const reticleGroup = new THREE.Group();
  const reticleRing1 = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.16, 4, 24), reticleMat);
  reticleRing1.rotation.x = Math.PI / 2;
  reticleGroup.add(reticleRing1);
  const reticleRing2 = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.12, 4, 20), reticleAmberMat);
  reticleRing2.rotation.x = Math.PI / 2;
  reticleGroup.add(reticleRing2);
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI * 0.5;
    const tick = new THREE.Mesh(boxGeo(0.22, 0.08, 2.4), reticleMat);
    tick.position.set(Math.cos(a) * 6.2, 0, Math.sin(a) * 6.2);
    tick.rotation.y = -a;
    reticleGroup.add(tick);
  }
  const reticleBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.4, 18, 6, 1, true), basicMat('mtReticleBeam', 0xff5a42, { transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  reticleBeam.position.y = 9;
  reticleGroup.add(reticleBeam);
  effectsGroup.add(reticleGroup);

  // Exhaust plume group (repositioned every frame while burning).
  const exhaustGroup = new THREE.Group();
  const exhaustGeo = (function () {
    const g = new THREE.ConeGeometry(0.62, 3.6, 7, 1, true);
    g.rotateX(Math.PI / 2);
    g.translate(0, 0, 1.8); // base at origin, tip trailing +Z
    sharedGeos.push({ key: 'exhaustCone', geo: g });
    return g;
  })();
  const exhaustCoreGeo = (function () {
    const g = new THREE.ConeGeometry(0.32, 2.4, 6, 1, true);
    g.rotateX(Math.PI / 2);
    g.translate(0, 0, 1.2);
    sharedGeos.push({ key: 'exhaustCore', geo: g });
    return g;
  })();
  const exhaustOuter = new THREE.Mesh(exhaustGeo, exhaustMat);
  exhaustGroup.add(exhaustOuter);
  const exhaustInner = new THREE.Mesh(exhaustCoreGeo, exhaustCoreMat);
  exhaustGroup.add(exhaustInner);
  const exhaustLight = new THREE.PointLight(0xffb050, 0, 70, 1.7);
  exhaustLight.castShadow = false;
  exhaustGroup.add(exhaustLight);
  exhaustGroup.visible = false;
  effectsGroup.add(exhaustGroup);

  // Pixelated smoke sprite pool.
  const smokePoolSize = 110;
  for (let i = 0; i < smokePoolSize; i++) {
    const mat = new THREE.SpriteMaterial({
      map: smokeTex, color: 0xd6d6d0, transparent: true, opacity: 0,
      depthWrite: false, fog: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    sprite.frustumCulled = false;
    effectsGroup.add(sprite);
    smokePool.push({ sprite: sprite, mat: mat, active: false, age: 0, life: 0, vel: new THREE.Vector3(), baseScale: 1, growth: 1, opacity: 0.8, wind: 0.4 });
  }
  let smokeCursor = 0;
  let smokeAccumulator = 0;
  const smokeRnd = seeded(0x5a0c9);
  function spawnSmoke(x, y, z, scale, life, vel, colorHex, opacity) {
    let p = null;
    for (let i = 0; i < smokePoolSize; i++) {
      const idx = (smokeCursor + i) % smokePoolSize;
      if (!smokePool[idx].active) { p = smokePool[idx]; smokeCursor = (idx + 1) % smokePoolSize; break; }
    }
    if (!p) {
      p = smokePool[smokeCursor];
      smokeCursor = (smokeCursor + 1) % smokePoolSize;
    }
    p.active = true;
    p.age = 0;
    p.life = life || SMOKE_LIFE;
    p.baseScale = scale || 1;
    p.growth = 1.4 + smokeRnd() * 1.2;
    p.opacity = opacity == null ? 0.72 : opacity;
    p.wind = 0.4 + smokeRnd() * 0.6;
    p.sprite.position.set(x, y, z);
    p.sprite.scale.setScalar(p.baseScale);
    p.mat.color.setHex(colorHex == null ? 0xd6d6d0 : colorHex);
    p.mat.opacity = p.opacity;
    p.sprite.material.rotation = smokeRnd() * Math.PI * 2;
    p.sprite.visible = true;
    if (vel) p.vel.copy(vel);
    else p.vel.set((smokeRnd() - 0.5) * 1.5, 0.8 + smokeRnd() * 1.6, (smokeRnd() - 0.5) * 1.5);
    return p;
  }

  // Shared explosion geometries.
  const expSphereGeo = cacheGeo('expSphere', () => new THREE.IcosahedronGeometry(1, 1));
  const expRingGeo = cacheGeo('expRing', () => new THREE.TorusGeometry(1, 0.12, 4, 24));
  function spawnExplosion(tc) {
    const root = new THREE.Group();
    root.name = 'MissileImpactExplosion';
    root.position.set(tc.x, tc.y + 0.3, tc.z);
    effectsGroup.add(root);
    const mats = [];
    // Inner orange/yellow fireball.
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xffa02e, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const core = new THREE.Mesh(expSphereGeo, coreMat);
    core.scale.setScalar(2.5);
    root.add(core);
    mats.push(coreMat);
    const hotMat = new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const hot = new THREE.Mesh(expSphereGeo, hotMat);
    hot.scale.setScalar(1.2);
    root.add(hot);
    mats.push(hotMat);
    // Dark mushroom smoke sphere/ring.
    const smokeMat = new THREE.MeshBasicMaterial({ color: 0x383735, transparent: true, opacity: 0.85, depthWrite: false, fog: false });
    const smoke = new THREE.Mesh(expSphereGeo, smokeMat);
    smoke.position.y = 2;
    smoke.scale.setScalar(2.0);
    root.add(smoke);
    mats.push(smokeMat);
    // Ground shockwave ring.
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd08a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const ring = new THREE.Mesh(expRingGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.25;
    ring.scale.setScalar(2.0);
    root.add(ring);
    mats.push(ringMat);
    const light = new THREE.PointLight(0xffaa55, 1800, 140, 1.6);
    light.position.y = 6;
    root.add(light);
    // Burst of smoke sprites.
    for (let i = 0; i < 22; i++) {
      const a = smokeRnd() * Math.PI * 2;
      const rr = 2 + smokeRnd() * 9;
      const v = new THREE.Vector3(Math.cos(a) * (2 + smokeRnd() * 8), 1.5 + smokeRnd() * 6, Math.sin(a) * (2 + smokeRnd() * 8));
      spawnSmoke(tc.x + Math.cos(a) * rr, tc.y + 1 + smokeRnd() * 3, tc.z + Math.sin(a) * rr,
        2.6 + smokeRnd() * 2.8, 4.5 + smokeRnd() * 2.2, v, i % 3 === 0 ? 0x4c4a46 : 0x8e8a82, 0.75);
    }
    const e = { group: root, mats: mats, light: light, age: 0, duration: 3.8, core: core, hot: hot, smoke: smoke, ring: ring };
    explosions.push(e);
    const updater = function (dt) {
      if (e.done) return;
      e.age += dt;
      const t = clamp(e.age / e.duration, 0, 1);
      const grow = 1 - Math.pow(1 - Math.min(1, t * 2.2), 3);
      core.scale.setScalar(2.5 + grow * 22);
      coreMat.opacity = Math.max(0, 0.95 * (1 - t * 1.25));
      hot.scale.setScalar(1.2 + grow * 10);
      hotMat.opacity = Math.max(0, 0.95 * (1 - Math.min(1, t * 2.6)));
      smoke.position.y = 2 + grow * 24;
      smoke.scale.setScalar(2.0 + grow * 26);
      smokeMat.opacity = Math.max(0, 0.85 * (1 - t * 1.1));
      ring.scale.setScalar(2.0 + grow * 68);
      ringMat.opacity = Math.max(0, 0.9 * (1 - t * 1.8));
      light.intensity = Math.max(0, 1800 * (1 - t * 3.2));
      if (e.age >= e.duration) {
        effectsGroup.remove(root);
        for (let mi = 0; mi < mats.length; mi++) mats[mi].dispose();
        e.done = true;
        updater._done = true;
      }
    };
    effectsUpdaters.push(updater);
  }

  /* ---------- state ---------- */
  const state = {
    position: new THREE.Vector3(
      isFinite(Number(opts.x)) ? Number(opts.x) : 0,
      isFinite(Number(opts.y)) ? Number(opts.y) : 0,
      isFinite(Number(opts.z)) ? Number(opts.z) : 0
    ),
    velocity: new THREE.Vector3(),
    yaw: isFinite(Number(opts.yaw)) ? Number(opts.yaw) : (isFinite(Number(opts.rotationY)) ? Number(opts.rotationY) : 0),
    speed: 0,
    steering: 0,
    steerAngle: 0,
    pitch: 0,
    roll: 0,
    slopePitch: 0,
    wheelSpin: 0,
    erectorAngle: 0,
    erectorTarget: 0,
    erectorRaised: false,
    deployStabilizers: false,
    erectorProgress: 0,
    stabilizer: 0,
    stabilizerTarget: 0,
    bodyLift: 0,
    lightsOn: false,
    parkingBrake: opts.parkingBrake === true,
    hasMissile: true,
    launchPhase: 'IDLE',
    deployTimer: 0,
    ignitionTimer: 0,
    boostTimer: 0,
    impactTimer: 0,
    flightProgress: 0,
    arcTime: 0,
    arcDuration: 8,
    arcDist: 0,
    arcApexY: 180,
    arcStart: new THREE.Vector3(),
    boostStart: new THREE.Vector3(),
    flightPos: new THREE.Vector3(),
    flightVelocity: new THREE.Vector3(),
    flightMissile: null,
    impactCallback: null,
    targetCoords: new THREE.Vector3(450, 0, -600),
    missilePosition: new THREE.Vector3(450, 0, -600),
    lastEnv: null,
    lastCity: opts.missileCity || null,
    shake: 0,
    smokeIgnitionAccum: 0,
    smokeTrailAccum: 0,
    audio: null,
    camPos: new THREE.Vector3(),
    camInit: false,
    lastGroundY: isFinite(Number(opts.y)) ? Number(opts.y) : 0,
    wheelComp: [0, 0, 0, 0, 0, 0, 0, 0]
  };
  state.velocity.set(0, 0, 0);
  state.position.copy(state.position);
  if (opts.targetCoords) {
    const t = opts.targetCoords;
    state.targetCoords.set(Number(t.x) || 450, Number(t.y) || 0, Number(t.z) || -600);
    state.missilePosition.copy(state.targetCoords);
  }
  const position = state.position;
  const velocity = state.velocity;

  /* ---------- environment / city helpers ---------- */
  function pickCity(env) {
    let city = null;
    if (env) {
      if (typeof env.getFloorHeightAt === 'function' || typeof env.isPointInTunnel === 'function') city = env;
      else if (env.missileCity) city = env.missileCity;
      else if (env.city) city = env.city;
    }
    if (!city) city = state.lastCity || opts.missileCity || null;
    if (city) state.lastCity = city;
    return city;
  }
  function getAudio(env) {
    let a = null;
    if (env && env.audio) a = env.audio;
    if (!a && opts.audio) a = opts.audio;
    if (a && typeof a.updateEngine === 'function') { state.audio = a; return a; }
    return state.audio || null;
  }
  function getTerrainHeight(env, x, z) {
    if (env) {
      const f = env.getTerrainHeightAt || env.terrainHeightAt || env.getTerrainHeight || env.heightAt;
      if (typeof f === 'function') {
        try { const h = f(x, z); if (isFinite(Number(h))) return Number(h); } catch (err) {}
      }
      if (isFinite(Number(env.groundHeightAt))) return Number(env.groundHeightAt);
    }
    if (typeof opts.getTerrainHeightAt === 'function') {
      try { const h = opts.getTerrainHeightAt(x, z); if (isFinite(Number(h))) return Number(h); } catch (err) {}
    }
    if (typeof opts.getTerrainHeight === 'function') {
      try { const h = opts.getTerrainHeight(x, z); if (isFinite(Number(h))) return Number(h); } catch (err) {}
    }
    if (typeof window !== 'undefined' && window.CC && typeof window.CC.heightAt === 'function') {
      try { const h = window.CC.heightAt(x, z); if (isFinite(Number(h))) return Number(h); } catch (err) {}
    }
    if (opts.baseTerrainY != null && isFinite(Number(opts.baseTerrainY))) return Number(opts.baseTerrainY);
    return state.lastGroundY;
  }
  function sampleGround(x, z, refY, env, city) {
    if (city && typeof city.getFloorHeightAt === 'function') {
      try {
        const fy = city.getFloorHeightAt(x, refY, z);
        if (fy != null && isFinite(Number(fy))) return Number(fy);
      } catch (err) {}
    }
    if (env && env !== city && typeof env.getFloorHeightAt === 'function') {
      try {
        const fy = env.getFloorHeightAt(x, refY, z);
        if (fy != null && isFinite(Number(fy))) return Number(fy);
      } catch (err) {}
    }
    return getTerrainHeight(env, x, z);
  }
  function citySurfaceY(city) {
    if (city && isFinite(Number(city.surfaceY))) return Number(city.surfaceY);
    if (isFinite(Number(opts.surfaceY))) return Number(opts.surfaceY);
    return 44.0;
  }
  function ceilingBlocksErector(env, city) {
    let underground = null;
    if (city && typeof city.isUnderground === 'function') {
      try { underground = !!city.isUnderground(position); } catch (err) {}
    }
    if (underground == null && env && typeof env.isUnderground === 'function') {
      try { underground = !!env.isUnderground(position); } catch (err) {}
    }
    if (underground == null) {
      const surf = citySurfaceY(city);
      underground = position.y < surf - 0.5;
    }
    if (!underground) return false;
    // Inside a tunnel / shaft the 8.5 m ceiling is well below the raised
    // 85-degree erector tip (~11.5 m above the chassis).
    if (city && typeof city.getCeilingHeightAt === 'function') {
      try {
        const ch = city.getCeilingHeightAt(position.x, position.y, position.z);
        if (ch != null && ch - position.y < 11.6) return true;
      } catch (err) {}
    }
    if (env && env.ceilingClearance != null && Number(env.ceilingClearance) < 11.6) return true;
    return true;
  }

  /* ---------- controls & state methods ---------- */
  function setHeadlights(on) {
    state.lightsOn = !!on;
    headlightMat.color.setHex(state.lightsOn ? 0xfff2c8 : 0x5f563d);
    tailMat.color.setHex(state.lightsOn ? 0xff3324 : 0x45100c);
    for (let i = 0; i < headlightSpots.length; i++) {
      headlightSpots[i].visible = state.lightsOn;
      headlightSpots[i].intensity = state.lightsOn ? 160 : 0;
    }
    return state.lightsOn;
  }
  function setParkingBrake(on) {
    state.parkingBrake = !!on;
    return state.parkingBrake;
  }
  function setErectorRaised(isRaised) {
    if (isRaised) {
      if (state.launchPhase === 'IGNITION' || state.launchPhase === 'BOOST' ||
          state.launchPhase === 'BALLISTIC_ARC' || state.launchPhase === 'IMPACT') return false;
      if (ceilingBlocksErector(state.lastEnv, state.lastCity)) return false;
      state.erectorTarget = PITCH_RAD;
      state.erectorRaised = true;
      return true;
    }
    state.erectorTarget = 0;
    state.erectorRaised = false;
    return true;
  }
  function setTargetCoords(x, y, z) {
    const nx = Number(x), ny = Number(y), nz = Number(z);
    if (isFinite(nx) && isFinite(nz)) {
      state.targetCoords.set(nx, isFinite(ny) ? ny : 0, nz);
    }
  }
  function nudgeTarget(dx, dz) {
    if (isFinite(Number(dx))) state.targetCoords.x += Number(dx);
    if (isFinite(Number(dz))) state.targetCoords.z += Number(dz);
  }
  function isReadyToLaunch(missileCity) {
    const city = missileCity || state.lastCity || opts.missileCity || null;
    if (missileCity) state.lastCity = missileCity;
    const surf = citySurfaceY(city);
    if (!state.hasMissile) return { ready: false, reason: 'NO MISSILE LOADED' };
    if (state.launchPhase !== 'IDLE' && state.launchPhase !== 'ARMED') {
      return { ready: false, reason: 'LAUNCH SEQUENCE ACTIVE' };
    }
    if (position.y < surf - 0.5) return { ready: false, reason: 'SURFACE LAUNCH PAD REQUIRED' };
    if (city && typeof city.isOnLaunchPad === 'function') {
      try { if (!city.isOnLaunchPad(position)) return { ready: false, reason: 'SURFACE LAUNCH PAD REQUIRED' }; } catch (err) {}
    }
    if (city && typeof city.isUnderground === 'function') {
      try { if (city.isUnderground(position)) return { ready: false, reason: 'UNDERGROUND — CLEAR SKY REQUIRED' }; } catch (err) {}
    }
    if (Math.abs(state.speed) >= 0.35) return { ready: false, reason: 'STOP VEHICLE TO LAUNCH' };
    if (!state.parkingBrake && !state.deployStabilizers) return { ready: false, reason: 'ENGAGE PARKING BRAKE' };
    return { ready: true, reason: 'READY TO LAUNCH' };
  }
  function deployForLaunch() {
    const check = isReadyToLaunch(state.lastCity || opts.missileCity);
    if (!check.ready) return false;
    if (state.launchPhase !== 'IDLE' && state.launchPhase !== 'ARMED') return false;
    state.speed = 0;
    state.launchPhase = 'DEPLOYING';
    state.deployTimer = 0;
    state.stabilizerTarget = 1;
    state.erectorTarget = PITCH_RAD;
    state.erectorRaised = true;
    state.deployStabilizers = true;
    const audio = getAudio(state.lastEnv);
    if (audio) {
      try { if (audio.playLaunchKlaxon) audio.playLaunchKlaxon(2.5); } catch (err) {}
    }
    return true;
  }
  function packUp() {
    if (state.launchPhase === 'IGNITION' || state.launchPhase === 'BOOST' || state.launchPhase === 'BALLISTIC_ARC') return;
    state.erectorTarget = 0;
    state.erectorRaised = false;
    state.stabilizerTarget = 0;
    state.deployStabilizers = false;
    if (state.launchPhase !== 'RELOAD') state.launchPhase = 'IDLE';
  }
  function reloadMissile() {
    if (state.launchPhase === 'IGNITION' || state.launchPhase === 'BOOST' || state.launchPhase === 'BALLISTIC_ARC') return;
    state.hasMissile = true;
    erectorMissile.visible = true;
    state.launchPhase = 'IDLE';
    state.flightProgress = 0;
    state.deployStabilizers = false;
    if (state.erectorTarget === 0) state.erectorRaised = false;
  }
  function getLaunchState() {
    const check = isReadyToLaunch(state.lastCity || opts.missileCity);
    const dx = state.targetCoords.x - position.x;
    const dz = state.targetCoords.z - position.z;
    return {
      phase: state.launchPhase,
      ready: check.ready,
      reason: check.reason,
      erectorProgress: clamp(state.erectorAngle / PITCH_RAD, 0, 1),
      targetCoords: state.targetCoords.clone(),
      flightProgress: state.flightProgress,
      distanceKm: Math.hypot(dx, dz) / 1000
    };
  }

  /* ---------- ballistic launch helpers ---------- */
  function computeMissileWorldPose() {
    erectorGroup.updateMatrixWorld(true);
    erectorMissile.updateMatrixWorld(true);
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    erectorMissile.getWorldPosition(p);
    erectorMissile.getWorldQuaternion(q);
    return { pos: p, quat: q };
  }
  function fireMissile(onImpactCallback) {
    if (state.launchPhase !== 'ARMED' || !state.hasMissile) return false;
    state.impactCallback = typeof onImpactCallback === 'function' ? onImpactCallback : null;
    state.launchPhase = 'IGNITION';
    state.ignitionTimer = 0;
    state.flightProgress = 0;
    state.smokeIgnitionAccum = 0;
    state.smokeTrailAccum = 0;
    state.shake = Math.max(state.shake, 0.35);
    const audio = getAudio(state.lastEnv);
    if (audio) {
      try { if (audio.triggerRocketIgnition) audio.triggerRocketIgnition(6.0); } catch (err) {}
    }
    return true;
  }
  function beginBoost() {
    const pose = computeMissileWorldPose();
    state.boostStart.copy(pose.pos);
    state.flightPos.copy(pose.pos);
    state.flightVelocity.set(0, 8, 0);
    state.boostTimer = 0;
    erectorMissile.visible = false;
    state.hasMissile = false;
    if (state.flightMissile && state.flightMissile.parent) state.flightMissile.parent.remove(state.flightMissile);
    const fm = createMissileObject();
    fm.position.copy(pose.pos);
    fm.quaternion.copy(pose.quat);
    effectsGroup.add(fm);
    state.flightMissile = fm;
    state.launchPhase = 'BOOST';
    state.smokeTrailAccum = 0;
  }
  function triggerImpact() {
    const tc = state.targetCoords.clone();
    if (state.flightMissile && state.flightMissile.parent) state.flightMissile.parent.remove(state.flightMissile);
    state.flightMissile = null;
    state.flightProgress = 1;
    state.missilePosition.copy(tc);
    state.launchPhase = 'IMPACT';
    state.impactTimer = 0;
    spawnExplosion(tc);
    state.shake = Math.max(state.shake, 1.15);
    const cb = state.impactCallback;
    state.impactCallback = null;
    if (cb) { try { cb(tc.clone()); } catch (err) {} }
    const audio = getAudio(state.lastEnv);
    if (audio && audio.triggerImpactExplosion) {
      try { audio.triggerImpactExplosion(Math.hypot(tc.x - position.x, tc.z - position.z)); } catch (err) {}
    }
  }
  function placeExhaustAt(worldPos, noseDir, intensity) {
    exhaustGroup.visible = intensity > 0.01;
    if (!exhaustGroup.visible) { exhaustLight.intensity = 0; return; }
    exhaustGroup.position.copy(worldPos);
    // Exhaust plume trails opposite the missile nose.
    const back = tempVec.copy(noseDir).multiplyScalar(-1);
    if (back.lengthSq() < 1e-5) back.set(0, -1, 0);
    back.normalize();
    exhaustGroup.quaternion.setFromUnitVectors(FORWARD, back);
    const flick = 0.75 + 0.35 * smokeRnd();
    exhaustGroup.scale.setScalar((0.8 + intensity * 0.6) * flick);
    exhaustMat.opacity = 0.65 + 0.25 * flick;
    exhaustCoreMat.opacity = 0.8 + 0.18 * flick;
    exhaustLight.intensity = 1200 * intensity * flick;
  }

  /* ---------- update effects ---------- */
  function updateSmoke(dt) {
    let indoor = false;
    if (state.lastEnv && typeof state.lastEnv.isUnderground === 'function') {
      try { indoor = !!state.lastEnv.isUnderground(position); } catch (err) { indoor = false; }
    }
    const driftX = indoor ? 0 : (opts.windX == null ? 0.55 : Number(opts.windX));
    const driftZ = indoor ? 0 : (opts.windZ == null ? 0.25 : Number(opts.windZ));
    for (let i = 0; i < smokePool.length; i++) {
      const p = smokePool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.sprite.visible = false;
        p.mat.opacity = 0;
        continue;
      }
      const t = p.age / p.life;
      p.vel.y *= Math.exp(-0.55 * dt);
      p.vel.x = damp(p.vel.x, driftX * p.wind, 1.1, dt);
      p.vel.z = damp(p.vel.z, driftZ * p.wind, 1.1, dt);
      p.sprite.position.x += p.vel.x * dt;
      p.sprite.position.y += p.vel.y * dt;
      p.sprite.position.z += p.vel.z * dt;
      const sc = p.baseScale * (1 + p.growth * t * 1.9);
      p.sprite.scale.set(sc, sc, 1);
      p.mat.opacity = p.opacity * Math.pow(1 - t, 1.35);
    }
  }
  function updateExplosions(dt) {
    for (let i = explosions.length - 1; i >= 0; i--) {
      const e = explosions[i];
      if (e.done) explosions.splice(i, 1);
    }
  }

  /* ---------- physics & animation update ---------- */
  let disposed = false;
  function update(dt, input, environmentCallbacks) {
    if (disposed) return;
    dt = clamp(Number(dt) || 0, 0, 0.1);
    input = input || {};
    const env = environmentCallbacks || opts.environment || null;
    if (env) state.lastEnv = env;
    const city = pickCity(env);
    const prevSpeed = state.speed;
    const prevX = position.x, prevZ = position.z, prevY = position.y;

    // Audio hookup.
    const audio = getAudio(env);
    if (audio) {
      try {
        audio.updateEngine(dt, {
          speed: state.speed,
          throttle: Number(input.throttle) || 0,
          rpmRatio: clamp(Math.abs(state.speed) / MAX_FORWARD + Math.abs(Number(input.throttle) || 0) * 0.18, 0, 1),
          isRunning: true,
          isUnderground: city && typeof city.isUnderground === 'function' ? city.isUnderground(position) : false
        });
      } catch (err) {}
    }

    // One-shot input toggles.
    if (input.toggleLights) setHeadlights(!state.lightsOn);
    if (input.toggleErector) setErectorRaised(!state.erectorRaised);

    // Handbrake / parking brake.
    const handbrake = !!(input.handbrake || input.parkingBrake);
    if (handbrake) state.parkingBrake = true;
    else if (input.handbrake === false || input.handbrake === 0 || input.parkingBrake === false) state.parkingBrake = false;
    else if (Math.abs(Number(input.throttle) || 0) > 0.05) state.parkingBrake = false;

    // Sample local slope from the surface ahead/behind for gravity/lock.
    const cosYaw = Math.cos(state.yaw), sinYaw = Math.sin(state.yaw);
    const fwdX = sinYaw, fwdZ = cosYaw;
    const rightX = cosYaw, rightZ = -sinYaw;
    const surfNow = sampleGround(position.x, position.z, position.y, env, city);
    const frontH0 = sampleGround(position.x + fwdX * 3.8, position.z + fwdZ * 3.8, surfNow, env, city);
    const rearH0 = sampleGround(position.x - fwdX * 3.8, position.z - fwdZ * 3.8, surfNow, env, city);
    const slopeRad = Math.atan2(frontH0 - rearH0, 7.6);
    state.slopePitch = slopeRad;

    // Driving is locked during launch/prep or when the erector/stabilizers are deployed.
    const canDrive = state.launchPhase === 'IDLE' && state.erectorAngle < 0.05 && state.stabilizer < 0.05;
    const rawThrottle = clamp(Number(input.throttle) || 0, -1, 1);
    const rawBrake = clamp(Number(input.brake) || 0, 0, 1);
    const rawSteer = clamp(Number(input.steer) || 0, -1, 1);
    let throttle = canDrive ? rawThrottle : 0;
    let brake = rawBrake;
    if (!canDrive || state.parkingBrake || handbrake) {
      throttle = 0;
      brake = Math.max(brake, 1);
    }

    // Longitudinal dynamics.
    let accel = 0;
    if (throttle > 0 && state.speed < MAX_FORWARD) {
      accel += throttle * 4.4 * (1 - clamp(state.speed / MAX_FORWARD, 0, 1) * 0.42);
    } else if (throttle < 0 && state.speed > -MAX_REVERSE) {
      accel += throttle * 3.2 * (1 - clamp(-state.speed / MAX_REVERSE, 0, 1) * 0.35);
    }
    // Gravity along the ramp/slope.
    accel -= 9.81 * Math.sin(slopeRad);
    // Rolling drag.
    accel -= state.speed * 0.075;
    state.speed += accel * dt;

    // Brake and friction.
    if (brake > 0.001) {
      const dec = brake * (handbrake || state.parkingBrake ? 22 : 11.5) * dt;
      if (Math.abs(state.speed) <= dec) state.speed = 0;
      else state.speed -= Math.sign(state.speed) * dec;
    } else if (Math.abs(throttle) < 0.02) {
      const dec = (1.15 + Math.abs(state.speed) * 0.05) * dt;
      if (Math.abs(state.speed) <= dec) state.speed = 0;
      else state.speed -= Math.sign(state.speed) * dec;
    }
    state.speed = clamp(state.speed, -MAX_REVERSE, MAX_FORWARD);

    // Speed-sensitive steering (13.5m turn radius at low speed, damped high speed).
    const speedRatio = clamp(Math.abs(state.speed) / MAX_FORWARD, 0, 1);
    const maxSteer = 0.54 * (1 - speedRatio * 0.68);
    const targetSteer = (handbrake ? rawSteer * 0.5 : rawSteer) * maxSteer;
    state.steerAngle = dampAngle(state.steerAngle, targetSteer, 4.2, dt);
    state.steering = state.steerAngle;
    if (dt > 0) {
      const yawRate = state.speed * Math.tan(state.steerAngle) / WHEELBASE;
      state.yaw += yawRate * dt;
      state.yawRate = yawRate;
    } else {
      state.yawRate = 0;
    }

    // Candidate horizontal position.
    const cosY = Math.cos(state.yaw), sinY = Math.sin(state.yaw);
    let px = position.x + Math.sin(state.yaw) * state.speed * dt;
    let pz = position.z + Math.cos(state.yaw) * state.speed * dt;

    // Multi-point hull collision: corners + edge midpoints, 3 relaxation passes.
    const hull = [
      [-1.42, -5.05], [1.42, -5.05], [1.42, 5.05], [-1.42, 5.05],
      [0, -5.05], [0, 5.05], [-1.42, 0], [1.42, 0],
      [-1.42, 3.3], [1.42, 3.3], [-1.42, -3.3], [1.42, -3.3]
    ];
    let collisionHits = 0;
    let collisionTotalCorrection = 0;
    if (city || env) {
      for (let iter = 0; iter < 3; iter++) {
        let sumDx = 0, sumDz = 0, count = 0;
        for (let hi = 0; hi < hull.length; hi++) {
          const lx = hull[hi][0], lz = hull[hi][1];
          const sx = px + lx * cosY + lz * sinY;
          const sz = pz - lx * sinY + lz * cosY;
          const point = { x: sx, y: position.y, z: sz };
          let moved = false;
          if (city && typeof city.resolveCollision === 'function') {
            try { city.resolveCollision(point, 0.20); moved = true; } catch (err) {}
          }
          if (env && typeof env.resolveCollision === 'function' && env.resolveCollision !== (city && city.resolveCollision)) {
            try { env.resolveCollision(point, 0.20); moved = true; } catch (err) {}
          }
          if (moved) {
            const ddx = point.x - sx, ddz = point.z - sz;
            if (Math.abs(ddx) + Math.abs(ddz) > 1e-5) {
              sumDx += ddx; sumDz += ddz; count++;
            }
          }
        }
        if (!count) break;
        collisionHits++;
        const ax = sumDx / count, az = sumDz / count;
        px += ax; pz += az;
        collisionTotalCorrection += Math.hypot(ax, az);
      }
      // Also check colliders if an environment supplies them without resolveCollision.
      if (!city && env && Array.isArray(env.colliders)) {
        for (let ci = 0; ci < env.colliders.length; ci++) {
          const b = env.colliders[ci];
          if (!b || !b.min || !b.max) continue;
          if (position.y < b.min.y - 1.2 || position.y > b.max.y + 1.2) continue;
          if (px > b.min.x - 1.45 && px < b.max.x + 1.45 && pz > b.min.z - 4.7 && pz < b.max.z + 4.7) {
            const dL = Math.abs(px - (b.min.x - 1.45)), dR = Math.abs(px - (b.max.x + 1.45));
            const dB = Math.abs(pz - (b.min.z - 4.7)), dT = Math.abs(pz - (b.max.z + 4.7));
            if (Math.min(dL, dR) < Math.min(dB, dT)) {
              px += (dL < dR ? -1 : 1) * dL;
            } else {
              pz += (dB < dT ? -1 : 1) * dB;
            }
            collisionHits++;
          }
        }
      }
    }
    if (collisionHits > 0) {
      // Smooth wall deflection: bleed a little speed when the hull is held back.
      const intended = Math.hypot(Math.sin(state.yaw) * state.speed * dt, Math.cos(state.yaw) * state.speed * dt);
      const actual = Math.hypot(px - position.x, pz - position.z);
      if (intended > 1e-5 && actual < intended * 0.65) {
        state.speed *= Math.max(0.15, 1 - 0.42 * (1 - actual / intended));
      }
    }
    position.x = px;
    position.z = pz;

    // Ground following (elevator, ramp, tunnel floor or external terrain).
    const groundTarget = sampleGround(position.x, position.z, position.y, env, city);
    state.lastGroundY = groundTarget;
    if (dt > 0) {
      position.y = damp(position.y, groundTarget, 28, dt);
      if (Math.abs(groundTarget - position.y) < 0.002) position.y = groundTarget;
    } else {
      position.y = groundTarget;
    }

    // Surface orientation from front/rear/left/right ground samples.
    const frontH = sampleGround(position.x + sinY * 3.8, position.z + cosY * 3.8, groundTarget, env, city);
    const rearH = sampleGround(position.x - sinY * 3.8, position.z - cosY * 3.8, groundTarget, env, city);
    const rightH = sampleGround(position.x + cosY * 1.25, position.z - sinY * 1.25, groundTarget, env, city);
    const leftH = sampleGround(position.x - cosY * 1.25, position.z + sinY * 1.25, groundTarget, env, city);
    const terrainPitch = -Math.atan2(frontH - rearH, 7.6);
    const terrainRoll = Math.atan2(rightH - leftH, 2.5);
    state.pitch = damp(state.pitch, terrainPitch, 12, dt);
    state.roll = damp(state.roll, terrainRoll, 12, dt);

    // Wheel spin + visual steering + suspension compression.
    state.wheelSpin += (state.speed / WHEEL_RADIUS) * dt;
    for (let i = 0; i < wheelEntries.length; i++) {
      const w = wheelEntries[i];
      let steer = 0;
      if (w.steerable) {
        const ack = w.axle === 1 ? 0.6 : 1.0;
        steer = state.steerAngle * ack;
        // Inner wheel turns slightly tighter.
        const inner = (w.side * state.steerAngle) > 0;
        if (inner) steer *= 0.86;
      }
      w.pivot.rotation.y = steer;
      w.spin.rotation.x = state.wheelSpin;
      // Height sample near each wheel vs plane gives subtle spring travel.
      const wx = position.x + w.x * cosY + w.z * sinY;
      const wz = position.z - w.x * sinY + w.z * cosY;
      const wh = sampleGround(wx, wz, groundTarget, env, city);
      const planeWheelY = groundTarget + (frontH - rearH) * (w.z / 7.6) + (rightH - leftH) * (w.x / 2.5);
      let comp = clamp((wh - planeWheelY) * 0.55, -0.11, 0.11);
      comp += clamp(-(state.speed - prevSpeed) * 0.012, -0.035, 0.035);
      state.wheelComp[i] = damp(state.wheelComp[i] || 0, comp, 10, dt);
      w.pivot.position.y = w.baseY + state.wheelComp[i];
    }

    // Erector and stabilizer animations.
    const erectorRate = PITCH_RAD / DEPLOY_SECONDS;
    state.erectorAngle = moveToward(state.erectorAngle, state.erectorTarget, erectorRate * dt);
    state.erectorProgress = clamp(state.erectorAngle / PITCH_RAD, 0, 1);
    erectorGroup.rotation.x = -state.erectorAngle;
    const stabilizerRate = 1 / 1.9;
    state.stabilizer = moveToward(state.stabilizer, state.stabilizerTarget, stabilizerRate * dt);
    state.bodyLift = 0.15 * state.stabilizer;
    for (let i = 0; i < outriggers.length; i++) {
      const o = outriggers[i];
      const prog = state.stabilizer;
      const jackLen = 0.2 + prog * 0.98;
      o.jack.scale.y = jackLen;
      o.jack.position.y = -jackLen * 0.5;
      o.pad.position.y = -jackLen - 0.08;
      o.pad.visible = prog > 0.01;
      o.jack.visible = prog > 0.03;
    }
    // Hydraulic audio follows active erector/stabilizer motion.
    if (audio && typeof audio.setHydraulicActive === 'function') {
      const moving = Math.abs(state.erectorTarget - state.erectorAngle) > 0.008 ||
        Math.abs(state.stabilizerTarget - state.stabilizer) > 0.008;
      if (state._hydAudio !== moving) {
        state._hydAudio = moving;
        try { audio.setHydraulicActive(moving); } catch (err) {}
      }
    }

    // Crew body lean / pitch + stabilizer lift.
    const longAccel = dt > 0 ? (state.speed - prevSpeed) / dt : 0;
    const latAccel = state.speed * (state.yawRate || 0);
    const bodyPitch = clamp(-longAccel * 0.0075, -0.045, 0.05);
    const bodyRoll = clamp(latAccel * 0.0045, -0.05, 0.05);
    bodyGroup.rotation.x = damp(bodyGroup.rotation.x, bodyPitch, 5, dt);
    bodyGroup.rotation.z = damp(bodyGroup.rotation.z, bodyRoll, 5, dt);
    bodyGroup.position.y = state.bodyLift + Math.sin(state.wheelSpin * 0.6) * 0.006 * speedRatio;

    // Roof strobe and beacon flash.
    const strobeActive = state.launchPhase === 'DEPLOYING' || state.launchPhase === 'ARMED' ||
      state.launchPhase === 'IGNITION' || state.launchPhase === 'BOOST' || state.launchPhase === 'BALLISTIC_ARC';
    const blink = 0.5 + 0.5 * Math.sin(elapsedClock * (strobeActive ? 12 : 4.5));
    strobeMat.color.setHex(strobeActive ? (blink > 0.4 ? 0xffb02e : 0x4d2a08) : (state.lightsOn ? 0x3a2a12 : 0x1d1810));

    // Root transform.
    group.position.copy(position);
    group.rotation.order = 'YXZ';
    group.rotation.set(state.pitch, state.yaw, state.roll);

    // Launch phase state machine.
    if (dt > 0) elapsedClock += dt;
    if (state.launchPhase === 'DEPLOYING') {
      state.deployTimer += dt;
      if (state.erectorAngle >= PITCH_RAD - 0.002 && state.stabilizer >= 0.995) {
        state.launchPhase = 'ARMED';
        state.erectorAngle = PITCH_RAD;
        state.stabilizer = 1;
      }
    } else if (state.launchPhase === 'DEPLOYING' && dt === 0) {
      // no-op
    }
    updateLaunchSequence(dt, env, city);
    updateSmoke(dt);
    updateExplosions(dt);
    for (let i = 0; i < effectsUpdaters.length; i++) effectsUpdaters[i](dt);
    // Clean finished explosion updaters.
    for (let i = effectsUpdaters.length - 1; i >= 0; i--) {
      if (effectsUpdaters[i]._done) effectsUpdaters.splice(i, 1);
    }

    // Velocity vector (world).
    if (dt > 0) {
      velocity.set((position.x - prevX) / dt, (position.y - prevY) / dt, (position.z - prevZ) / dt);
    } else {
      velocity.set(0, 0, 0);
    }

    // Target reticle + effects group scene attachment.
    if (group.parent && effectsGroup.parent !== group.parent) {
      try { group.parent.add(effectsGroup); } catch (err) {}
    }
    reticleGroup.position.set(state.targetCoords.x, state.targetCoords.y + 0.2, state.targetCoords.z);
    const rPulse = 1 + 0.06 * Math.sin(elapsedClock * 4.5);
    reticleRing1.scale.setScalar(rPulse);
    reticleRing2.scale.setScalar(2 - rPulse + 0.15 * Math.sin(elapsedClock * 3.1));
    reticleMat.opacity = 0.65 + 0.3 * (0.5 + 0.5 * Math.sin(elapsedClock * 5.2));
    reticleGroup.visible = opts.showTargetReticle !== false;
  }

  let elapsedClock = 0;

  function updateLaunchSequence(dt, env, city) {
    // Update the target/missile smoke and exhaust visuals during launch.
    if (state.launchPhase === 'IGNITION') {
      state.ignitionTimer += dt;
      const pose = computeMissileWorldPose();
      const nose = new THREE.Vector3(0, 0, 1).applyQuaternion(pose.quat).normalize();
      const tail = pose.pos.clone().addScaledVector(nose, -4.6);
      placeExhaustAt(tail.clone().addScaledVector(nose, -0.2), nose, 0.65 + 0.35 * clamp(state.ignitionTimer / IGNITION_SECONDS, 0, 1));
      state.shake = Math.max(state.shake, 0.3);
      // Ignition smoke billowing outward across the concrete pad/deflectors.
      state.smokeIgnitionAccum += dt;
      while (state.smokeIgnitionAccum > 0.035) {
        state.smokeIgnitionAccum -= 0.035;
        const a = smokeRnd() * Math.PI * 2;
        const rr = 1.2 + smokeRnd() * 3.6;
        const v = new THREE.Vector3(Math.cos(a) * (2.2 + smokeRnd() * 4.5), 0.5 + smokeRnd() * 1.6, Math.sin(a) * (2.2 + smokeRnd() * 4.5));
        spawnSmoke(tail.x + Math.cos(a) * rr, Math.max(state.lastGroundY + 0.2, tail.y - 3.5 + smokeRnd() * 1.2), tail.z + Math.sin(a) * rr,
          1.1 + smokeRnd() * 1.4, 3.5 + smokeRnd() * 2.2, v, smokeRnd() < 0.35 ? 0xd8d5cc : 0xaaa79f, 0.55);
      }
      if (state.ignitionTimer >= IGNITION_SECONDS) beginBoost();
      return;
    }
    if (state.launchPhase === 'BOOST') {
      state.boostTimer += dt;
      state.flightVelocity.y += 22 * dt;
      state.flightPos.x = state.boostStart.x;
      state.flightPos.z = state.boostStart.z;
      state.flightPos.y += state.flightVelocity.y * dt;
      if (state.flightMissile) {
        state.flightMissile.position.copy(state.flightPos);
        state.flightMissile.quaternion.setFromUnitVectors(FORWARD, UP);
        const tail = tempVec.copy(state.flightPos).addScaledVector(UP, -4.6);
        placeExhaustAt(tail, UP, 1.0);
        spawnFlightTrail(dt, tail, UP);
      }
      state.missilePosition.copy(state.flightPos);
      state.flightProgress = clamp(state.boostTimer / BOOST_SECONDS, 0, 1) * 0.12;
      state.shake = Math.max(state.shake, 0.18);
      if (state.boostTimer >= BOOST_SECONDS) {
        state.arcStart.copy(state.flightPos);
        state.arcTime = 0;
        const dx = state.targetCoords.x - state.arcStart.x;
        const dz = state.targetCoords.z - state.arcStart.z;
        state.arcDist = Math.hypot(dx, dz);
        state.arcDuration = clamp(4.5 + state.arcDist / 180, 6, 16);
        state.arcApexY = Math.max(state.arcStart.y + 15, state.targetCoords.y + Math.max(180, state.arcDist * 0.42));
        state.launchPhase = 'BALLISTIC_ARC';
        state.smokeTrailAccum = 0;
      }
      return;
    }
    if (state.launchPhase === 'BALLISTIC_ARC') {
      state.arcTime += dt;
      const s = clamp(state.flightTimerToS(state.arcTime, state.arcDuration), 0, 1);
      const sh = s * s;
      const tx = state.targetCoords.x, ty = state.targetCoords.y, tz = state.targetCoords.z;
      const nx = state.arcStart.x + (tx - state.arcStart.x) * sh;
      const nz = state.arcStart.z + (tz - state.arcStart.z) * sh;
      let ny;
      const apexS = 0.35;
      if (s <= apexS) {
        const u = apexS > 0 ? s / apexS : 1;
        ny = state.arcStart.y + (state.arcApexY - state.arcStart.y) * (1 - (1 - u) * (1 - u));
      } else {
        const v = (s - apexS) / (1 - apexS);
        ny = state.arcApexY - (state.arcApexY - ty) * v * v;
      }
      const nextPos = new THREE.Vector3(nx, ny, nz);
      const d = nextPos.clone().sub(state.flightPos);
      const dir = d.lengthSq() > 1e-7 ? d.normalize() : UP.clone();
      state.flightVelocity.copy(d).divideScalar(Math.max(dt, 1e-4));
      state.flightPos.copy(nextPos);
      if (state.flightMissile) {
        state.flightMissile.position.copy(nextPos);
        state.flightMissile.quaternion.setFromUnitVectors(FORWARD, dir);
        const tail = tempVec.copy(nextPos).addScaledVector(dir, -4.6);
        placeExhaustAt(tail, dir, 0.9);
        spawnFlightTrail(dt, tail, dir);
      }
      state.missilePosition.copy(nextPos);
      state.flightProgress = 0.12 + 0.88 * s;
      if (s >= 1) triggerImpact();
      return;
    }
    if (state.launchPhase === 'IMPACT') {
      state.impactTimer += dt;
      exhaustGroup.visible = false;
      exhaustLight.intensity = 0;
      if (state.impactTimer >= 2.6) {
        state.launchPhase = 'RELOAD';
        state.impactTimer = 0;
        state.flightMissile = null;
      }
      return;
    }
    exhaustGroup.visible = false;
    exhaustLight.intensity = 0;
  }

  // Firefox-safe helper attached temporarily; Flight S implementation.
  // (Defined as a method to keep arc timing clear.)
  state.flightTimerToS = function (t, dur) { return dur > 0 ? t / dur : 1; };

  function spawnFlightTrail(dt, tail, dir) {
    if (!state.flightMissile) return;
    state.smokeTrailAccum += dt;
    const interval = 0.045;
    while (state.smokeTrailAccum > interval) {
      state.smokeTrailAccum -= interval;
      const jitter = 0.25;
      const v = new THREE.Vector3(
        -dir.x * (2.0 + smokeRnd() * 2.0) + (smokeRnd() - 0.5) * 1.2,
        -dir.y * (1.5 + smokeRnd() * 1.5) + 0.2,
        -dir.z * (2.0 + smokeRnd() * 2.0) + (smokeRnd() - 0.5) * 1.2
      );
      spawnSmoke(tail.x + (smokeRnd() - 0.5) * jitter, tail.y + (smokeRnd() - 0.5) * jitter, tail.z + (smokeRnd() - 0.5) * jitter,
        0.7 + smokeRnd() * 0.6, SMOKE_LIFE, v, smokeRnd() < 0.5 ? 0xd8d6ce : 0xb0aea6, 0.68);
    }
  }

  /* ---------- camera ---------- */
  function updateChaseCamera(camera, dt) {
    if (!camera || disposed) return;
    dt = clamp(Number(dt) || 0, 0, 0.1);
    const city = state.lastCity || opts.missileCity || null;
    let underground = false;
    if (city && typeof city.isUnderground === 'function') {
      try { underground = city.isUnderground(position); } catch (err) {}
    } else if (city && isFinite(Number(city.surfaceY))) {
      underground = position.y < Number(city.surfaceY) - 0.5;
    }
    const distance = underground ? 8.5 : 13.0;
    const height = underground ? 3.4 : 4.8;
    const fx = Math.sin(state.yaw), fz = Math.cos(state.yaw);
    const desired = tempVec.set(
      position.x - fx * distance,
      position.y + height,
      position.z - fz * distance
    );
    if (underground && city && typeof city.getFloorHeightAt === 'function') {
      // Keep the tighter tunnel camera below the ceiling / above the floor.
      const camFloor = sampleGround(desired.x, desired.z, position.y, state.lastEnv, city);
      const camCeiling = typeof city.getCeilingHeightAt === 'function'
        ? city.getCeilingHeightAt(desired.x, desired.y, desired.z) : null;
      if (isFinite(camFloor)) desired.y = Math.max(desired.y, camFloor + height);
      if (camCeiling != null && isFinite(camCeiling)) desired.y = Math.min(desired.y, camCeiling - 0.8);
    }
    if (!state.camInit) {
      state.camPos.copy(desired);
      state.camInit = true;
    } else {
      const k = 1 - Math.exp(-7.5 * dt);
      state.camPos.lerp(desired, k);
    }
    const shake = state.shake;
    camera.position.set(
      state.camPos.x + (shake > 0 ? (Math.random() - 0.5) * shake * 0.55 : 0),
      state.camPos.y + (shake > 0 ? (Math.random() - 0.5) * shake * 0.45 : 0),
      state.camPos.z + (shake > 0 ? (Math.random() - 0.5) * shake * 0.55 : 0)
    );
    const lookX = position.x + fx * 2.2 + (shake > 0 ? (Math.random() - 0.5) * shake * 0.4 : 0);
    const lookY = position.y + (underground ? 2.0 : 2.3) + (shake > 0 ? (Math.random() - 0.5) * shake * 0.35 : 0);
    const lookZ = position.z + fz * 2.2 + (shake > 0 ? (Math.random() - 0.5) * shake * 0.4 : 0);
    camera.lookAt(lookX, lookY, lookZ);
    state.shake = Math.max(0, state.shake - dt * 1.8);
  }

  /* ---------- teleport / dispose ---------- */
  function teleportTo(x, y, z, yawRad) {
    position.set(Number(x) || 0, Number(y) || 0, Number(z) || 0);
    state.yaw = Number(yawRad) || 0;
    state.speed = 0;
    state.steering = 0;
    state.steerAngle = 0;
    state.pitch = 0;
    state.roll = 0;
    state.camInit = false;
    state.lastGroundY = position.y;
    state.wheelSpin = 0;
    velocity.set(0, 0, 0);
    group.position.copy(position);
    group.rotation.order = 'YXZ';
    group.rotation.set(0, state.yaw, 0);
    // Reset transient effects if not mid-flight.
    if (state.launchPhase !== 'BOOST' && state.launchPhase !== 'BALLISTIC_ARC' && state.launchPhase !== 'IGNITION') {
      if (state.flightMissile && state.flightMissile.parent) state.flightMissile.parent.remove(state.flightMissile);
      state.flightMissile = null;
      state.flightProgress = 0;
    }
    return position;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    const geoSet = new Set(sharedGeos.map(x => x.geo));
    const matSet = new Set(extraMats);
    const texSet = new Set(textures);
    const visit = function (root) {
      if (!root) return;
      root.traverse(function (o) {
        if (o.geometry) geoSet.add(o.geometry);
        const m = o.material;
        if (Array.isArray(m)) m.forEach(x => matSet.add(x));
        else if (m) matSet.add(m);
        if (o.isLight && typeof o.dispose === 'function') { try { o.dispose(); } catch (err) {} }
      });
    };
    visit(group);
    visit(effectsGroup);
    for (let i = 0; i < smokePool.length; i++) {
      if (smokePool[i].mat) { matSet.add(smokePool[i].mat); }
    }
    for (let i = 0; i < explosions.length; i++) {
      for (let k = 0; k < explosions[i].mats.length; k++) matSet.add(explosions[i].mats[k]);
    }
    matSet.forEach(function (m) {
      if (m.map) texSet.add(m.map);
      if (typeof m.dispose === 'function') m.dispose();
    });
    texSet.forEach(function (t) { if (t && t.dispose) t.dispose(); });
    geoSet.forEach(function (g) { if (g && g.dispose) g.dispose(); });
    if (group.parent) group.parent.remove(group);
    if (effectsGroup.parent) effectsGroup.parent.remove(effectsGroup);
  }

  /* ---------- placement & initial values ---------- */
  const initX = Number(opts.x), initY = Number(opts.y), initZ = Number(opts.z);
  if (isFinite(initX)) position.x = initX;
  if (isFinite(initY)) position.y = initY;
  if (isFinite(initZ)) position.z = initZ;
  state.lastGroundY = position.y;
  if (isFinite(Number(opts.yaw))) state.yaw = Number(opts.yaw);
  else if (isFinite(Number(opts.rotationY))) state.yaw = Number(opts.rotationY);
  group.position.copy(position);
  group.rotation.order = 'YXZ';
  group.rotation.set(0, state.yaw, 0);
  if (opts.scene && opts.scene.add) { opts.scene.add(group); if (effectsGroup.parent !== opts.scene) opts.scene.add(effectsGroup); }
  else if (opts.parent && opts.parent.add) { opts.parent.add(group); if (effectsGroup.parent !== opts.parent) opts.parent.add(effectsGroup); }
  if (opts.lightsOn === true || opts.headlights === true) setHeadlights(true);
  if (Array.isArray(opts.targetCoords)) {
    state.targetCoords.set(Number(opts.targetCoords[0]) || 450, Number(opts.targetCoords[1]) || 0, Number(opts.targetCoords[2]) || -600);
  }

  const api = {
    group: group,
    effectsGroup: effectsGroup,
    position: position,
    velocity: velocity,
    targetCoords: state.targetCoords,
    missilePosition: state.missilePosition,
    update: update,
    updateChaseCamera: updateChaseCamera,
    setHeadlights: setHeadlights,
    setParkingBrake: setParkingBrake,
    setErectorRaised: setErectorRaised,
    teleportTo: teleportTo,
    deployForLaunch: deployForLaunch,
    packUp: packUp,
    setTargetCoords: setTargetCoords,
    nudgeTarget: nudgeTarget,
    isReadyToLaunch: isReadyToLaunch,
    fireMissile: fireMissile,
    reloadMissile: reloadMissile,
    getLaunchState: getLaunchState,
    dispose: dispose
  };
  Object.defineProperty(api, 'speed', {
    enumerable: true,
    get: function () { return state.speed; }
  });
  Object.defineProperty(api, 'hasMissile', {
    enumerable: true,
    get: function () { return state.hasMissile; }
  });
  Object.defineProperty(api, 'yaw', {
    enumerable: true,
    get: function () { return state.yaw; },
    set: function (v) { state.yaw = Number(v) || 0; }
  });
  Object.defineProperty(api, 'parkingBrake', {
    enumerable: true,
    get: function () { return state.parkingBrake; },
    set: function (v) { state.parkingBrake = !!v; }
  });
  Object.defineProperty(api, 'launchPhase', {
    enumerable: true,
    get: function () { return state.launchPhase; }
  });

  // Initial transform / effects sync.
  group.userData.missileTruck = true;
  group.userData.update = update;
  group.userData.api = api;
  update(0, {}, opts.environment || null);

  return api;
}

export default createMissileTruckPSX;
