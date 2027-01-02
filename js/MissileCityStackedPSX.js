/* MissileCityStackedPSX.js
 * Standalone ES6 Three.js module - standard "three" import only.
 *
 * Three vertically stacked circular tunnel loops for a 1998 PSX-style
 * underground missile city, with four Level-1 cardinal entrances, a central
 * freight elevator shaft, Lincoln-Tunnel style ventilation fans, parked
 * TEL trucks, missile cradles, delta-wing drones, a Level-3 surface exit ramp
 * and a top-shaft surface launch pad with animated blast hatch.
 */
import * as THREE from 'three';

const DEG = Math.PI / 180;
const LEVEL_PRESET = [0, 14, 28];
const RING_R = 65;
const INNER_R = 57;
const OUTER_R = 73;
const TUNNEL_W = 16;
const TUNNEL_H = 8.5;
const WALL_TOP = 4.5;
const SIDE_W = 14;
const SIDE_H = 8.5;
const SHAFT_HALF = 8;
const PLATFORM_SIZE = 12;
const ENTRANCE_END = 105;
const RING_SEGS = 48;
const CARDINALS = [0, Math.PI / 2, Math.PI, Math.PI * 1.5];
const FAN_DIAMETER = 2.6;
const RAMP_GRADE_DEG = 10;

/* ---------- small math helpers ---------- */
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function angleDist(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}
function damp(cur, target, lambda, dt) {
  if (dt <= 0) return target;
  return target + (cur - target) * Math.exp(-lambda * dt);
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
  const levels = 16, step = 255 / (levels - 1);
  const ds = strength == null ? 7 : strength;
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

/* ---------- procedural PSX textures (all NearestFilter, no mipmaps) ---------- */
function makeConcreteTexture(seed, base, dark) {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  const rnd = seeded(seed || 0x51a7);
  g.imageSmoothingEnabled = false;
  g.fillStyle = base || '#71767a';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1500; i++) {
    const x = Math.floor(rnd() * 128), y = Math.floor(rnd() * 128);
    const v = 80 + Math.floor(rnd() * 65);
    g.fillStyle = 'rgba(' + v + ',' + (v + 3) + ',' + (v + 4) + ',' + (0.18 + rnd() * 0.25).toFixed(2) + ')';
    g.fillRect(x, y, 1 + (rnd() < 0.25 ? 1 : 0), 1 + (rnd() < 0.15 ? 1 : 0));
  }
  g.fillStyle = dark || 'rgba(38,43,46,0.65)';
  // Formwork seams and water streaks.
  for (let y = 0; y < 128; y += 32) g.fillRect(0, y, 128, 2);
  for (let x = 0; x < 128; x += 64) g.fillRect(x, 0, 2, 128);
  const streaks = [[18, 9, 3, 34], [86, 15, 3, 44], [112, 40, 2, 30], [49, 36, 3, 26]];
  streaks.forEach(s => {
    g.fillStyle = 'rgba(44,40,33,0.35)';
    g.fillRect(s[0], s[1], s[2], s[3]);
  });
  g.strokeStyle = 'rgba(28,32,33,0.55)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(10, 20); g.lineTo(24, 30); g.lineTo(21, 48);
  g.moveTo(98, 78); g.lineTo(110, 86); g.lineTo(107, 104);
  g.stroke();
  quantizeCanvas(c, g, 6);
  return canvasTex(c, true, 'missileCityConcrete');
}

function makeCeilingTexture() {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  const rnd = seeded(0x9ce1);
  g.fillStyle = '#5c6266';
  g.fillRect(0, 0, 128, 128);
  // Ribbed concrete ceiling panels.
  for (let i = 0; i < 128; i += 16) {
    g.fillStyle = i % 32 === 0 ? 'rgba(150,156,158,0.25)' : 'rgba(28,32,35,0.34)';
    g.fillRect(0, i, 128, 3);
    g.fillStyle = 'rgba(25,28,30,0.4)';
    g.fillRect(0, i + 3, 128, 2);
  }
  for (let i = 0; i < 128; i += 32) {
    g.fillStyle = 'rgba(30,34,37,0.5)';
    g.fillRect(i, 0, 2, 128);
  }
  for (let i = 0; i < 900; i++) {
    const x = Math.floor(rnd() * 128), y = Math.floor(rnd() * 128);
    const v = 80 + Math.floor(rnd() * 55);
    g.fillStyle = 'rgba(' + v + ',' + (v + 3) + ',' + (v + 5) + ',0.22)';
    g.fillRect(x, y, 1 + (rnd() < 0.2 ? 1 : 0), 1);
  }
  quantizeCanvas(c, g, 6);
  return canvasTex(c, true, 'missileCityCeiling');
}

function makeAsphaltTexture() {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  const rnd = seeded(0xa59a);
  g.fillStyle = '#24282b';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 2200; i++) {
    const x = Math.floor(rnd() * 128), y = Math.floor(rnd() * 128);
    const v = 32 + Math.floor(rnd() * 45);
    g.fillStyle = 'rgba(' + v + ',' + (v + 2) + ',' + (v + 3) + ',0.55)';
    g.fillRect(x, y, 1 + (rnd() < 0.15 ? 1 : 0), 1);
  }
  g.fillStyle = 'rgba(13,15,17,0.32)';
  for (let i = 0; i < 16; i++) {
    const x = (i * 37) % 126, y = (i * 53) % 126;
    g.fillRect(x, y, 8 + (i % 5), 2);
  }
  quantizeCanvas(c, g, 5);
  return canvasTex(c, true, 'missileCityAsphalt');
}

function makeHazardTexture() {
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#d8ae1f';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#18191a';
  for (let i = -64; i < 128; i += 24) {
    g.beginPath();
    g.moveTo(i, 0); g.lineTo(i + 12, 0); g.lineTo(i + 12 + 64, 64); g.lineTo(i + 64, 64);
    g.closePath(); g.fill();
  }
  quantizeCanvas(c, g, 4);
  return canvasTex(c, true, 'missileCityHazard');
}

function makeCamoTexture(baseHex, altHex, seed) {
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  const rnd = seeded(seed || 0x4f11);
  g.fillStyle = baseHex;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = altHex;
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(rnd() * 64), y = Math.floor(rnd() * 64);
    const w = 4 + Math.floor(rnd() * 10), h = 2 + Math.floor(rnd() * 6);
    g.fillRect(x, y, w, h);
    if (x + w > 64) g.fillRect(x - 64, y, w, h);
  }
  g.fillStyle = 'rgba(25,27,24,0.28)';
  for (let i = 0; i < 55; i++) {
    g.fillRect(Math.floor(rnd() * 64), Math.floor(rnd() * 64), 1 + Math.floor(rnd() * 3), 1);
  }
  g.fillStyle = 'rgba(18,20,18,0.38)';
  for (let i = 0; i < 64; i += 16) g.fillRect(0, i, 64, 1);
  quantizeCanvas(c, g, 5);
  return canvasTex(c, true, 'missileCityCamo_' + baseHex);
}

function makeStencilTexture(text, color, bg) {
  const c = makeCanvas(256, 64);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = bg || 'rgba(0,0,0,0)';
  if (bg) g.fillRect(0, 0, 256, 64);
  g.fillStyle = color || '#171717';
  g.font = 'bold 36px "Courier New",monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 34);
  quantizeCanvas(c, g, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  if (THREE.SRGBColorSpace != null) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ---------- geometry batching helper ---------- */
function getBucket(batch, material) {
  const key = material.uuid || material.name || material.id;
  let bucket = batch.get(key);
  if (!bucket) {
    bucket = { material: material, pos: [], nor: [], uv: [] };
    batch.set(key, bucket);
  }
  return bucket;
}

function addGeometryToBatch(batch, material, geo, matrix) {
  if (!geo || !material) return;
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (matrix) g.applyMatrix4(matrix);
  const pos = g.getAttribute('position');
  if (!pos) { g.dispose(); return; }
  const nor = g.getAttribute('normal');
  const uv = g.getAttribute('uv');
  const b = getBucket(batch, material);
  for (let i = 0; i < pos.count; i++) {
    b.pos.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    if (nor) b.nor.push(nor.getX(i), nor.getY(i), nor.getZ(i));
    else b.nor.push(0, 1, 0);
    if (uv) b.uv.push(uv.getX(i), uv.getY(i));
    else b.uv.push(0, 0);
  }
  g.dispose();
}

function addQuadToBatch(batch, material, a, b, c, d, normal, uvs) {
  const bucket = getBucket(batch, material);
  const nx = normal ? normal[0] : 0, ny = normal ? normal[1] : 1, nz = normal ? normal[2] : 0;
  const pts = [a, b, c, a, c, d];
  let uvList;
  if (uvs && uvs.length >= 6) uvList = uvs;
  else if (uvs && uvs.length >= 4) uvList = [uvs[0], uvs[1], uvs[2], uvs[0], uvs[2], uvs[3]];
  else uvList = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];
  for (let i = 0; i < 6; i++) {
    const p = pts[i];
    bucket.pos.push(p[0], p[1], p[2]);
    bucket.nor.push(nx, ny, nz);
    bucket.uv.push(uvList[i][0], uvList[i][1]);
  }
}

function flushBatch(batch, parent) {
  batch.forEach(function (bucket) {
    if (!bucket.pos.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(bucket.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uv, 2));
    const mesh = new THREE.Mesh(geo, bucket.material);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    parent.add(mesh);
  });
  batch.clear();
}

function buildMergedGeometry(parts) {
  const pos = [], nor = [], uv = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part || !part.geo) continue;
    const g = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
    if (part.matrix) g.applyMatrix4(part.matrix);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const u = g.getAttribute('uv');
    for (let k = 0; k < p.count; k++) {
      pos.push(p.getX(k), p.getY(k), p.getZ(k));
      if (n) nor.push(n.getX(k), n.getY(k), n.getZ(k));
      else nor.push(0, 1, 0);
      if (u) uv.push(u.getX(k), u.getY(k));
      else uv.push(0, 0);
    }
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

/* ========================================================================== */
export function createMissileCityStackedPSX(options = {}) {
  const opts = options || {};
  const surfaceY = isFinite(Number(opts.surfaceY)) ? Number(opts.surfaceY) : 44.0;
  const rampEnabled = opts.rampEnabled !== false;
  const rampSurfaceY = isFinite(Number(opts.rampSurfaceY)) ? Number(opts.rampSurfaceY) : surfaceY;
  const rampAngleRad = isFinite(Number(opts.rampAngleRad)) ? Number(opts.rampAngleRad) : Math.PI;
  const levelHeights = [0.0, 14.0, 28.0, surfaceY];
  const LEVELS = [0, 14, 28];
  const rampRise = rampSurfaceY - 28.0;
  const rampGrade = Math.tan(RAMP_GRADE_DEG * DEG);
  const runLength = rampEnabled ? Math.max(1, rampRise / rampGrade) : 0;
  const rampDirX = Math.cos(rampAngleRad);
  const rampDirZ = Math.sin(rampAngleRad);
  const rampYaw = Math.atan2(rampDirX, rampDirZ);
  const rampStartX = rampDirX * OUTER_R;
  const rampStartZ = rampDirZ * OUTER_R;
  const rampRotationMatrix = new THREE.Matrix4().compose(
    new THREE.Vector3(rampStartX, 28.0, rampStartZ),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rampYaw, 0)),
    new THREE.Vector3(1, 1, 1)
  );

  const group = new THREE.Group();
  group.name = opts.name || 'MissileCityStackedPSX';

  const textures = [];
  const geos = [];
  const mats = [];
  const batch = new Map();
  const colliders = [];
  const fanMeshes = [];
  const beacons = [];
  const dynamicUpdaters = [];
  const ownedSharedGeos = [];

  /* ---------- textures & materials ---------- */
  const concreteTex = makeConcreteTexture(0x51a7e1, '#747a7d', 'rgba(36,42,45,0.65)');
  const ceilingTex = makeCeilingTexture();
  const asphaltTex = makeAsphaltTexture();
  const hazardTex = makeHazardTexture();
  const oliveCamo = makeCamoTexture('#4d553f', '#3a4233', 0x01d1);
  const desertCamo = makeCamoTexture('#b19a6d', '#8f7b55', 0x02d2);
  const droneCamo = makeCamoTexture('#465049', '#2f3734', 0x03d3);
  textures.push(concreteTex, ceilingTex, asphaltTex, hazardTex, oliveCamo, desertCamo, droneCamo);

  function stdMat(name, color, roughness, metalness, map, extra) {
    const params = {
      name: name, color: color == null ? 0xffffff : color,
      roughness: roughness == null ? 0.9 : roughness,
      metalness: metalness == null ? 0.05 : metalness,
      map: map || null
    };
    if (extra) Object.assign(params, extra);
    const m = new THREE.MeshStandardMaterial(params);
    mats.push(m);
    return m;
  }
  function basicMat(name, color, extra) {
    const params = { name: name, color: color == null ? 0xffffff : color };
    if (extra) Object.assign(params, extra);
    const m = new THREE.MeshBasicMaterial(params);
    mats.push(m);
    return m;
  }

  const MAT = {
    concrete: stdMat('mcConcrete', 0xffffff, 0.95, 0.02, concreteTex, { side: THREE.DoubleSide }),
    concreteDark: stdMat('mcConcreteDark', 0x8a8f90, 0.95, 0.03, concreteTex, { side: THREE.DoubleSide }),
    rib: stdMat('mcRib', 0x7f8587, 0.92, 0.03, concreteTex),
    ceiling: stdMat('mcCeiling', 0xffffff, 0.93, 0.04, ceilingTex, { side: THREE.DoubleSide }),
    asphalt: stdMat('mcAsphalt', 0xffffff, 0.96, 0.02, asphaltTex, { side: THREE.DoubleSide }),
    lineWhite: stdMat('mcLineWhite', 0xe8e8df, 0.78, 0.0),
    lineYellow: stdMat('mcLineYellow', 0xd8b62e, 0.78, 0.0),
    hazard: stdMat('mcHazard', 0xffffff, 0.82, 0.06, hazardTex, { side: THREE.DoubleSide }),
    steel: stdMat('mcSteel', 0x4c555c, 0.48, 0.66),
    steelLight: stdMat('mcSteelLight', 0x8c979e, 0.42, 0.62),
    steelDark: stdMat('mcSteelDark', 0x2b3034, 0.55, 0.55),
    shaftBeam: stdMat('mcShaftBeam', 0x3a4147, 0.45, 0.72),
    olive: stdMat('mcOlive', 0xffffff, 0.82, 0.18, oliveCamo),
    desert: stdMat('mcDesert', 0xffffff, 0.85, 0.12, desertCamo),
    drone: stdMat('mcDrone', 0xffffff, 0.7, 0.25, droneCamo, { side: THREE.DoubleSide }),
    tire: stdMat('mcTire', 0x17191a, 0.95, 0.02),
    glass: stdMat('mcGlass', 0x17262e, 0.25, 0.55),
    missileBody: stdMat('mcMissileBody', 0xd5d2c4, 0.55, 0.28),
    missileDark: stdMat('mcMissileDark', 0x596168, 0.55, 0.45),
    missileRed: stdMat('mcMissileRed', 0x9a2f2b, 0.65, 0.15),
    crateWood: stdMat('mcCrateWood', 0x6b6546, 0.92, 0.04, oliveCamo),
    crateSteel: stdMat('mcCrateSteel', 0x4c5a4f, 0.7, 0.3, oliveCamo),
    drumGreen: stdMat('mcDrumGreen', 0x3c5a44, 0.78, 0.28),
    drumRed: stdMat('mcDrumRed', 0x7c3b2b, 0.8, 0.25),
    lampWarm: basicMat('mcLampWarm', 0xffe3aa),
    lampCool: basicMat('mcLampCool', 0xdceeff),
    lampSodium: basicMat('mcLampSodium', 0xffb85c),
    amber: basicMat('mcAmber', 0xff9a22),
    red: basicMat('mcRed', 0xff3324),
    lens: basicMat('mcLens', 0xfff2c8),
    floodOff: basicMat('mcFloodOff', 0x3d3a30),
    marker: stdMat('mcMarker', 0x8b9193, 0.8, 0.1)
  };
  MAT.floodOnColor = 0xfff1c8;

  function makeBeaconMat(color) {
    return basicMat('mcBeacon', color == null ? 0xff8a1f : color);
  }

  /* ---------- shared geometry cache ---------- */
  const geoCache = new Map();
  function boxGeo(w, h, l) {
    const key = 'b:' + w + ',' + h + ',' + l;
    if (!geoCache.has(key)) {
      const geo = new THREE.BoxGeometry(w, h, l);
      geoCache.set(key, geo);
      ownedSharedGeos.push(geo);
    }
    return geoCache.get(key);
  }
  function cylGeo(rt, rb, h, seg, axis) {
    const key = 'c:' + rt + ',' + rb + ',' + h + ',' + seg + ',' + (axis || 'y');
    if (!geoCache.has(key)) {
      const geo = new THREE.CylinderGeometry(rt, rb, h, seg || 8);
      if (axis === 'x') geo.rotateZ(Math.PI / 2);
      else if (axis === 'z') geo.rotateX(Math.PI / 2);
      geoCache.set(key, geo);
      ownedSharedGeos.push(geo);
    }
    return geoCache.get(key);
  }
  function coneGeo(radius, h, seg, axisZ) {
    const key = 'cone:' + radius + ',' + h + ',' + seg + ',' + (axisZ ? 'z' : 'y');
    if (!geoCache.has(key)) {
      const geo = new THREE.ConeGeometry(radius, h, seg || 8);
      if (axisZ) geo.rotateX(Math.PI / 2);
      geoCache.set(key, geo);
      ownedSharedGeos.push(geo);
    }
    return geoCache.get(key);
  }

  function mat4(px, py, pz, ry, rx, rz, sx, sy, sz) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0, 'YXZ'));
    m.compose(
      new THREE.Vector3(px || 0, py || 0, pz || 0), q,
      new THREE.Vector3(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz)
    );
    return m;
  }

  function addBox(w, h, l, mat, x, y, z, ry, rx, rz, parentBatch, parentMatrix) {
    const m = mat4(x, y, z, ry, rx, rz);
    if (parentMatrix) m.premultiply(parentMatrix);
    addGeometryToBatch(parentBatch || batch, mat, boxGeo(w, h, l), m);
  }
  function addCyl(rt, rb, h, seg, mat, x, y, z, ry, rx, rz, axis, parentBatch, parentMatrix) {
    const m = mat4(x, y, z, ry, rx, rz);
    if (parentMatrix) m.premultiply(parentMatrix);
    addGeometryToBatch(parentBatch || batch, mat, cylGeo(rt, rb, h, seg, axis), m);
  }

  /* ---------- curved ring tunnel construction ---------- */
  const outerOpenHalf = Math.asin((TUNNEL_W * 0.5) / OUTER_R);
  const innerOpenHalf = Math.asin((SIDE_W * 0.5) / INNER_R);
  function isOuterWallOpen(levelIdx, angle) {
    if (levelIdx === 0) {
      for (let i = 0; i < CARDINALS.length; i++) {
        if (angleDist(angle, CARDINALS[i]) < outerOpenHalf + 0.001) return true;
      }
      return false;
    }
    if (rampEnabled && levelIdx === 2 && angleDist(angle, rampAngleRad) < outerOpenHalf + 0.001) return true;
    return false;
  }
  function isInnerWallOpen(levelIdx, angle) {
    return angleDist(angle, Math.PI / 2) < innerOpenHalf + 0.001;
  }

  const ringSpacing = Math.PI * 2 / RING_SEGS;
  const archProfile = [
    [INNER_R, WALL_TOP], [58.8, 6.1], [61.5, 7.5], [RING_R, TUNNEL_H],
    [68.5, 7.5], [71.2, 6.1], [OUTER_R, WALL_TOP]
  ];
  const archUV = [];
  {
    let acc = 0;
    for (let i = 0; i < archProfile.length; i++) {
      if (i > 0) acc += Math.hypot(archProfile[i][0] - archProfile[i - 1][0], archProfile[i][1] - archProfile[i - 1][1]);
      archUV.push(acc);
    }
  }

  function addRingFloor(y, material, r0, r1, segments) {
    const segs = segments || 96;
    for (let i = 0; i < segs; i++) {
      const a0 = i / segs * Math.PI * 2, a1 = (i + 1) / segs * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const p = [
        [r0 * c0, y, r0 * s0], [r0 * c1, y, r0 * s1],
        [r1 * c1, y, r1 * s1], [r1 * c0, y, r1 * s0]
      ];
      addQuadToBatch(batch, material, p[0], p[1], p[2], p[3], [0, 1, 0],
        [[0, 0], [0, 1], [1, 1], [1, 0], [1, 1], [0, 1]]);
    }
  }
  function addRingBand(y, material, rIn, rOut, aStart, aEnd, segs) {
    const n = Math.max(1, segs || 1);
    for (let i = 0; i < n; i++) {
      const a0 = aStart + (aEnd - aStart) * i / n;
      const a1 = aStart + (aEnd - aStart) * (i + 1) / n;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      addQuadToBatch(batch, material,
        [rIn * c0, y, rIn * s0], [rIn * c1, y, rIn * s1],
        [rOut * c1, y, rOut * s1], [rOut * c0, y, rOut * s0], [0, 1, 0]);
    }
  }
  function addRingWall(y0, y1, material, radius, a0, a1, normalSign) {
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const nx = c0 * normalSign, nz = s0 * normalSign;
    const len = (a1 - a0) * radius;
    const u0 = 0, u1 = len / 3.2;
    addQuadToBatch(batch, material,
      [radius * c0, y0, radius * s0], [radius * c1, y0, radius * s1],
      [radius * c1, y1, radius * s1], [radius * c0, y1, radius * s0],
      [nx, 0, nz],
      [[u0, 0], [u1, 0], [u1, (y1 - y0) / 3.2], [u0, (y1 - y0) / 3.2]]);
  }
  function addArchRoof(y, a0, a1) {
    for (let k = 0; k < archProfile.length - 1; k++) {
      const p0 = archProfile[k], p1 = archProfile[k + 1];
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const v0 = archUV[k] / 3.2, v1 = archUV[k + 1] / 3.2;
      const u0 = a0 * RING_R / 3.2, u1 = a1 * RING_R / 3.2;
      addQuadToBatch(batch, MAT.ceiling,
        [p0[0] * c0, y + p0[1], p0[0] * s0],
        [p0[0] * c1, y + p0[1], p0[0] * s1],
        [p1[0] * c1, y + p1[1], p1[0] * s1],
        [p1[0] * c0, y + p1[1], p1[0] * s0],
        [-c0, -0.4, -s0],
        [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
    }
  }
  function addArchRib(angle, y) {
    const er = [Math.cos(angle), 0, Math.sin(angle)];
    const et = [-Math.sin(angle), 0, Math.cos(angle)];
    const up = [0, 1, 0];
    const thickness = 0.34, depth = 0.42;
    for (let k = 0; k < archProfile.length - 1; k++) {
      const r0 = archProfile[k][0] - 0.05, y0 = archProfile[k][1] - 0.10;
      const r1 = archProfile[k + 1][0] - 0.05, y1 = archProfile[k + 1][1] - 0.10;
      const dr = r1 - r0, dy = y1 - y0;
      const len = Math.hypot(dr, dy);
      if (len < 0.01) continue;
      const xAxis = [
        er[0] * dr / len + up[0] * dy / len,
        up[1] * dy / len,
        er[2] * dr / len + up[2] * dy / len
      ];
      const yAxis = et;
      const zAxis = [
        -er[0] * dy / len + up[0] * dr / len,
        up[1] * dr / len,
        -er[2] * dy / len + up[2] * dr / len
      ];
      const rm = (r0 + r1) * 0.5, ym = (y0 + y1) * 0.5;
      const m = new THREE.Matrix4().makeBasis(
        new THREE.Vector3(xAxis[0] * len, xAxis[1] * len, xAxis[2] * len),
        new THREE.Vector3(yAxis[0] * thickness, yAxis[1] * thickness, yAxis[2] * thickness),
        new THREE.Vector3(zAxis[0] * depth, zAxis[1] * depth, zAxis[2] * depth)
      );
      m.setPosition(er[0] * rm + 0, y + ym, er[2] * rm);
      addGeometryToBatch(batch, MAT.rib, boxGeo(1, 1, 1), m);
    }
  }

  const ringOuterCardinalOpenings = [];
  for (let lv = 0; lv < 3; lv++) {
    const fy = LEVELS[lv];
    addRingFloor(fy + 0.02, MAT.asphalt, INNER_R, OUTER_R, 96);
    addRingBand(fy + 0.045, MAT.lineWhite, 58.2 - 0.12, 58.2 + 0.12, 0, Math.PI * 2, 96);
    addRingBand(fy + 0.045, MAT.lineYellow, 71.8 - 0.12, 71.8 + 0.12, 0, Math.PI * 2, 96);
    // Dashed yellow centre line at r=65.
    for (let d = 0; d < 48; d++) {
      const a0 = d / 48 * Math.PI * 2 + 0.012;
      const a1 = a0 + (Math.PI * 2 / 48) * 0.52;
      addRingBand(fy + 0.05, MAT.lineYellow, RING_R - 0.10, RING_R + 0.10, a0, a1, 2);
    }
    for (let i = 0; i < RING_SEGS; i++) {
      const a0 = i * ringSpacing, a1 = (i + 1) * ringSpacing, am = (a0 + a1) * 0.5;
      if (!isInnerWallOpen(lv, am)) addRingWall(fy, fy + WALL_TOP, MAT.concrete, INNER_R, a0, a1, -1);
      if (!isOuterWallOpen(lv, am)) addRingWall(fy, fy + WALL_TOP, MAT.concrete, OUTER_R, a0, a1, 1);
      addArchRoof(fy, a0, a1);
    }
    for (let r = 0; r < 24; r++) addArchRib(r * 15 * DEG, fy);
    // Overhead sodium / fluorescent light strips every 15 deg.
    for (let l = 0; l < 24; l++) {
      const a = l * 15 * DEG + 7.5 * DEG;
      const mat = l % 3 === 0 ? MAT.lampSodium : (l % 2 === 0 ? MAT.lampCool : MAT.lampWarm);
      const m = mat4(Math.cos(a) * RING_R, fy + TUNNEL_H - 0.36, Math.sin(a) * RING_R, -a + Math.PI / 2);
      addGeometryToBatch(batch, mat, boxGeo(0.52, 0.12, 3.1), m);
      addGeometryToBatch(batch, MAT.steelDark, boxGeo(0.68, 0.07, 3.35), mat4(Math.cos(a) * RING_R, fy + TUNNEL_H - 0.23, Math.sin(a) * RING_R, -a + Math.PI / 2));
    }
  }

  /* ---------- Level 1 cardinal entrance tunnels ---------- */
  function tunnelBasis(angle) {
    return {
      dx: Math.cos(angle), dz: Math.sin(angle),
      lx: -Math.sin(angle), lz: Math.cos(angle)
    };
  }
  function addOrientedBoxCollider(px, py, pz, sx, sy, sz, ry) {
    const c = Math.cos(ry || 0), s = Math.sin(ry || 0);
    const hx = sx * 0.5, hz = sz * 0.5;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].forEach(p => {
      const wx = px + p[0] * c + p[1] * s;
      const wz = pz - p[0] * s + p[1] * c;
      if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
      if (wz < minZ) minZ = wz; if (wz > maxZ) maxZ = wz;
    });
    const b = new THREE.Box3(
      new THREE.Vector3(minX, py - sy * 0.5, minZ),
      new THREE.Vector3(maxX, py + sy * 0.5, maxZ)
    );
    colliders.push(b);
    return b;
  }

  for (let ci = 0; ci < CARDINALS.length; ci++) {
    const ang = CARDINALS[ci];
    const basis = tunnelBasis(ang);
    const ry = Math.PI / 2 - ang;
    const midU = (OUTER_R + ENTRANCE_END) * 0.5;
    const len = ENTRANCE_END - OUTER_R;
    const mx = basis.dx * midU, mz = basis.dz * midU;
    // Road floor.
    addOrAddBox: {
      addBox(TUNNEL_W, 0.24, len, MAT.asphalt, mx, -0.12, mz, ry);
    }
    // Continuous white edge lines + dashed yellow centre line.
    [-6.9, 6.9].forEach(v => {
      const px = basis.dx * midU + basis.lx * v;
      const pz = basis.dz * midU + basis.lz * v;
      addBox(0.22, 0.04, len - 0.4, MAT.lineWhite, px, 0.04, pz, ry);
    });
    for (let u = OUTER_R + 2.5; u < ENTRANCE_END - 1.5; u += 4.4) {
      const px = basis.dx * u, pz = basis.dz * u;
      addBox(0.20, 0.04, 2.2, MAT.lineYellow, px, 0.04, pz, ry);
    }
    // Side walls, chamfered roof + ceiling strips.
    [-1, 1].forEach(side => {
      const wx = mx + basis.lx * side * (TUNNEL_W * 0.5 + 0.3);
      const wz = mz + basis.lz * side * (TUNNEL_W * 0.5 + 0.3);
      addBox(0.6, TUNNEL_H, len, MAT.concrete, wx, TUNNEL_H * 0.5, wz, ry);
      // Wall collar / header trim at the outer portal.
      addBox(1.25, 9.5, 1.35, MAT.concreteDark,
        basis.dx * 102.2 + basis.lx * side * 8.25, 4.75, basis.dz * 102.2 + basis.lz * side * 8.25, ry);
      // Straight wall collider.
      addOrientedBoxCollider(wx, TUNNEL_H * 0.5, wz, 0.6, TUNNEL_H, len, ry);
    });
    addBox(TUNNEL_W + 1.0, 0.45, len, MAT.ceiling, mx, TUNNEL_H + 0.22, mz, ry);
    // Ceiling collar bridging the rectangular entrance tunnel over the curved
    // ring arch mouth, closing the sky gaps on both sides of the opening.
    addBox(21.0, 0.72, 22.0, MAT.concreteDark,
      basis.dx * (OUTER_R - 3.8), TUNNEL_H + 0.34, basis.dz * (OUTER_R - 3.8), ry);
    // Vertical spandrel wings on either side seat the collar onto the ring
    // arch shoulders so no slivers of sky show beside the entrance.
    [-1, 1].forEach(side => {
      const wu = OUTER_R - 2.2;
      addBox(0.7, 4.4, 8.4, MAT.concreteDark,
        basis.dx * wu + basis.lx * side * 8.35, 6.5,
        basis.dz * wu + basis.lz * side * 8.35, ry);
    });
    addBox(19.5, 1.35, 1.5, MAT.concreteDark, basis.dx * 102.2, 8.85, basis.dz * 102.2, ry);
    // Hourglass-ish steel portal frame / retracted blast door leaves.
    addBox(0.35, 8.0, 0.9, MAT.steelDark, basis.dx * 102.2 + basis.lx * 6.9, 4.0, basis.dz * 102.2 + basis.lz * 6.9, ry);
    addBox(0.35, 8.0, 0.9, MAT.steelDark, basis.dx * 102.2 - basis.lx * 6.9, 4.0, basis.dz * 102.2 - basis.lz * 6.9, ry);
    addBox(1.0, 0.55, 0.95, MAT.hazard, basis.dx * 102.2, 8.25, basis.dz * 102.2, ry);
    // Ceiling light strips.
    for (let li = 0; li < 5; li++) {
      const u = OUTER_R + 4 + li * 6.1;
      addBox(0.65, 0.14, 2.6, li % 2 ? MAT.lampCool : MAT.lampSodium,
        basis.dx * u, TUNNEL_H - 0.25, basis.dz * u, ry);
    }
    // Warning beacons on both portal frame piers.
    [-1, 1].forEach(side => {
      const mat = makeBeaconMat(side < 0 ? 0xff3b2f : 0xffa326);
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), mat);
      mesh.position.set(
        basis.dx * 102.9 + basis.lx * side * 8.15, 9.65,
        basis.dz * 102.9 + basis.lz * side * 8.15
      );
      group.add(mesh);
      beacons.push({ mesh: mesh, mat: mat, phase: ci * 1.3 + (side > 0 ? 0.8 : 0), speed: 4.2 });
    });
    ringOuterCardinalOpenings.push({ angle: ang, basis: basis });
  }

  /* ---------- side tunnels on all 3 levels (+Z radial) ---------- */
  for (let lv = 0; lv < 3; lv++) {
    const fy = LEVELS[lv];
    const z0 = SHAFT_HALF, z1 = INNER_R;
    const len = z1 - z0;
    const midZ = (z0 + z1) * 0.5;
    addBox(SIDE_W, 0.24, len, MAT.asphalt, 0, fy - 0.12, midZ);
    [-1, 1].forEach(side => {
      addBox(0.22, 0.04, len - 0.5, MAT.lineWhite, side * 6.7, fy + 0.04, midZ);
      addBox(0.6, SIDE_H, len, MAT.concrete, side * (SIDE_W * 0.5 + 0.3), fy + SIDE_H * 0.5, midZ);
      addBox(0.65, 0.35, len, MAT.rib, side * (SIDE_W * 0.5 - 0.02), fy + 5.7, midZ, 0, 0, 0);
      addOrientedBoxCollider(side * (SIDE_W * 0.5 + 0.3), fy + SIDE_H * 0.5, midZ, 0.6, SIDE_H, len, 0);
      // Door jamb trim at the elevator bay.
      addBox(0.5, SIDE_H + 0.6, 0.65, MAT.concreteDark, side * 7.25, fy + (SIDE_H + 0.6) * 0.5, z0);
    });
    // Dashed yellow centre line.
    for (let z = z0 + 2.2; z < z1 - 1.2; z += 4.6) {
      addBox(0.2, 0.04, 2.25, MAT.lineYellow, 0, fy + 0.04, z);
    }
    // Yellow/black elevator bay hazard threshold.
    addBox(SIDE_W, 0.05, 1.25, MAT.hazard, 0, fy + 0.05, z0 + 1.15);
    addBox(SIDE_W - 1.0, 0.05, 0.6, MAT.hazard, 0, fy + 0.05, z1 - 1.0);
    // Ceiling + light strips.
    addBox(SIDE_W + 1.2, 0.4, len, MAT.ceiling, 0, fy + SIDE_H + 0.2, midZ);
    [-1, 1].forEach(side => {
      addBox(1.5, 0.3, len, MAT.concreteDark, side * 5.2, fy + SIDE_H - 0.1, midZ, 0, 0, side * 0.45);
    });
    for (let li = 0; li < 6; li++) {
      const z = z0 + 4.2 + li * 7.4;
      addBox(1.35, 0.12, 2.7, li % 2 ? MAT.lampCool : MAT.lampWarm, 0, fy + SIDE_H - 0.25, z);
    }
  }

  /* ---------- central shaft & elevator guide framing ---------- */
  const shaftTopY = surfaceY;
  const shaftBottomY = -1.0;
  const shaftH = shaftTopY - shaftBottomY;
  // Side walls (x = +-8), back wall (z = -8), front wall (z = +8) with door gaps.
  [-1, 1].forEach(side => {
    addBox(0.6, shaftH, 17.2, MAT.concrete, side * 8.3, (shaftTopY + shaftBottomY) * 0.5, 0);
    addOrientedBoxCollider(side * 8.3, (shaftTopY + shaftBottomY) * 0.5, 0, 0.6, shaftH, 17.2, 0);
  });
  addBox(17.2, shaftH, 0.6, MAT.concrete, 0, (shaftTopY + shaftBottomY) * 0.5, -8.3);
  // Front wall strips around each side-tunnel doorway.
  for (let lv = 0; lv < 3; lv++) {
    const fy = LEVELS[lv];
    [-1, 1].forEach(side => {
      addBox(1.0, SIDE_H, 0.6, MAT.concrete, side * 7.5, fy + SIDE_H * 0.5, 8.3);
    });
    const nextY = lv < 2 ? LEVELS[lv + 1] : surfaceY;
    const gapH = nextY - (fy + SIDE_H);
    if (gapH > 0.1) addBox(17.2, gapH, 0.6, MAT.concrete, 0, fy + SIDE_H + gapH * 0.5, 8.3);
  }
  addBox(17.2, 1.0, 0.6, MAT.concrete, 0, -0.5, 8.3);
  // Structural steel guide rails + frames.
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(q => {
    addBox(0.26, shaftH + 0.6, 0.34, MAT.shaftBeam, q[0] * 7.55, (shaftTopY + shaftBottomY) * 0.5, q[1] * 7.55);
  });
  [-0.55, 13.45, 27.45, surfaceY - 0.55].forEach(y => {
    const frameMat = MAT.shaftBeam;
    addBox(15.4, 0.32, 0.32, frameMat, 0, y, 7.55);
    addBox(15.4, 0.32, 0.32, frameMat, 0, y, -7.55);
    addBox(0.32, 0.32, 15.4, frameMat, 7.55, y, 0);
    addBox(0.32, 0.32, 15.4, frameMat, -7.55, y, 0);
  });
  // Level landing rings around the 12x12 platform hole.
  for (let lv = 0; lv < 3; lv++) {
    const fy = LEVELS[lv];
    const ringMat = MAT.concreteDark;
    const ringY = fy - 0.18;
    addBox(2.0, 0.36, 16.0, ringMat, -7.0, ringY, 0);
    addBox(2.0, 0.36, 16.0, ringMat, 7.0, ringY, 0);
    addBox(12.0, 0.36, 2.0, ringMat, 0, ringY, 7.0);
    addBox(12.0, 0.36, 2.0, ringMat, 0, ringY, -7.0);
    // Hazard border around inner landing edge.
    const hy = fy + 0.025;
    addBox(12.0, 0.035, 0.32, MAT.hazard, 0, hy, 6.15);
    addBox(12.0, 0.035, 0.32, MAT.hazard, 0, hy, -6.15);
    addBox(0.32, 0.035, 12.0, MAT.hazard, 6.15, hy, 0);
    addBox(0.32, 0.035, 12.0, MAT.hazard, -6.15, hy, 0);
  }

  /* ---------- dynamic freight elevator platform ---------- */
  const elevatorGroup = new THREE.Group();
  elevatorGroup.name = 'MissileCityElevatorPlatform';
  group.add(elevatorGroup);
  const platformGeo = new THREE.BoxGeometry(PLATFORM_SIZE, 0.5, PLATFORM_SIZE);
  const platformMesh = new THREE.Mesh(platformGeo, MAT.steelDark);
  platformMesh.position.y = -0.25;
  platformMesh.receiveShadow = true;
  elevatorGroup.add(platformMesh);
  const deckGeo = new THREE.BoxGeometry(PLATFORM_SIZE - 0.24, 0.08, PLATFORM_SIZE - 0.24);
  const deckMesh = new THREE.Mesh(deckGeo, MAT.steel);
  deckMesh.position.y = 0.0;
  elevatorGroup.add(deckMesh);
  // Hazard checker strips around the platform deck edge.
  const edgeMat = MAT.hazard;
  [[0, 5.8, 11.5, 0.34], [0, -5.8, 11.5, 0.34]].forEach(q => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(q[2], 0.06, q[3]), edgeMat);
    m.position.set(q[0], 0.05, q[1]);
    elevatorGroup.add(m);
  });
  [[5.8, 0, 0.34, 11.5], [-5.8, 0, 0.34, 11.5]].forEach(q => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(q[2], 0.06, q[3]), edgeMat);
    m.position.set(q[0], 0.05, q[1]);
    elevatorGroup.add(m);
  });
  // Corner guide shoes + underside beams.
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(q => {
    const shoe = new THREE.Mesh(boxGeo(0.5, 0.75, 0.5), MAT.steelLight);
    shoe.position.set(q[0] * 5.78, -0.1, q[1] * 5.78);
    elevatorGroup.add(shoe);
    const rail = new THREE.Mesh(boxGeo(0.18, 0.5, 1.1), MAT.shaftBeam);
    rail.position.set(q[0] * 5.98, -0.2, q[1] * 5.98);
    elevatorGroup.add(rail);
  });
  for (let k = -1; k <= 1; k++) {
    const beam = new THREE.Mesh(boxGeo(11.6, 0.22, 0.3), MAT.shaftBeam);
    beam.position.set(0, -0.62, k * 3.4);
    elevatorGroup.add(beam);
  }

  /* ---------- Level 3 exit ramp + surface portal bunker ---------- */
  const rampBatch = new Map();
  const portalGroup = new THREE.Group();
  const portalDoors = [];
  let portalOpenTarget = 0;
  let portalOpen = 0;
  let setSurfacePortalOpen = function (isOpen) {
    portalOpenTarget = isOpen ? 1 : 0;
    group.userData.surfacePortalOpen = !!isOpen;
  };
  if (rampEnabled) {
  const rampGroup = new THREE.Group();
  rampGroup.name = 'MissileCityRampAndPortal';
  // All ramp geometry is baked into the global batch using rampRotationMatrix.
  function rampPoint(x, z, yOff) {
    return [x, z * rampGrade + (yOff || 0), z];
  }
  // Sloped asphalt roadbed (built in ramp-local space and baked below).
  const rampSegs = 20;
  for (let i = 0; i < rampSegs; i++) {
    const z0 = runLength * i / rampSegs;
    const z1 = runLength * (i + 1) / rampSegs;
    const y0 = z0 * rampGrade, y1 = z1 * rampGrade;
    addQuadToBatch(rampBatch, MAT.asphalt,
      [-8, y0 + 0.02, z0], [-8, y1 + 0.02, z1], [8, y1 + 0.02, z1], [8, y0 + 0.02, z0], [0, 1, 0],
      [[0, 0], [0, 1], [1, 1], [1, 0], [1, 1], [0, 1]]);
  }
  // Edge lines and center dashes.
  [-6.9, 6.9].forEach(x => {
    for (let i = 0; i < rampSegs; i++) {
      const z0 = runLength * i / rampSegs, z1 = runLength * (i + 1) / rampSegs;
      const y0 = z0 * rampGrade + 0.045, y1 = z1 * rampGrade + 0.045;
      addQuadToBatch(rampBatch, MAT.lineWhite,
        [x - 0.11, y0, z0], [x - 0.11, y1, z1], [x + 0.11, y1, z1], [x + 0.11, y0, z0], [0, 1, 0]);
    }
  });
  for (let z = 2.2; z < runLength - 1.2; z += 5.0) {
    const y0 = z * rampGrade + 0.05, y1 = (z + 2.4) * rampGrade + 0.05;
    addQuadToBatch(rampBatch, MAT.lineYellow,
      [-0.10, y0, z], [-0.10, y1, z + 2.4], [0.10, y1, z + 2.4], [0.10, y0, z], [0, 1, 0]);
  }
  // Ramp walls/arch profile with slope; cross-section inset chamfered vault.
  const rampProfile = [
    [-8, 0], [-8, 5.2], [-6.1, 7.4], [-3.2, 8.5], [3.2, 8.5], [6.1, 7.4], [8, 5.2], [8, 0]
  ];
  for (let i = 0; i < rampSegs; i++) {
    const z0 = runLength * i / rampSegs, z1 = runLength * (i + 1) / rampSegs;
    const y0 = z0 * rampGrade, y1 = z1 * rampGrade;
    for (let k = 0; k < rampProfile.length - 1; k++) {
      const a = rampProfile[k], b = rampProfile[k + 1];
      const material = k === 0 || k === rampProfile.length - 2 ? MAT.concrete : MAT.ceiling;
      addQuadToBatch(rampBatch, material,
        [a[0], y0 + a[1], z0], [a[0], y1 + a[1], z1],
        [b[0], y1 + b[1], z1], [b[0], y0 + b[1], z0],
        [0, 0, -1]);
    }
  }
  // Ramp structural ribs every ~9 m and ceiling strips.
  const rampRibStep = 9.2;
  for (let z = 4.5; z < runLength + 10; z += rampRibStep) {
    const yb = z * rampGrade;
    // Ribs within the ramp section (vertical side posts + top cross-beam).
    if (z <= runLength) {
      addBox(0.36, 5.2, 0.48, MAT.rib, -7.85, yb + 2.6, z, 0, 0, 0, rampBatch);
      addBox(0.36, 5.2, 0.48, MAT.rib, 7.85, yb + 2.6, z, 0, 0, 0, rampBatch);
      addBox(13.0, 0.34, 0.48, MAT.rib, 0, yb + 8.25, z, 0, 0, 0, rampBatch);
      addBox(2.2, 0.32, 0.46, MAT.rib, -6.6, yb + 7.2, z, 0, 0, 0.48, rampBatch);
      addBox(2.2, 0.32, 0.46, MAT.rib, 6.6, yb + 7.2, z, 0, 0, -0.48, rampBatch);
    }
  }
  for (let z = 6; z < runLength - 2; z += 11.5) {
    addBox(0.7, 0.14, 2.8, (Math.round(z / 11.5) % 2) ? MAT.lampCool : MAT.lampSodium,
      0, z * rampGrade + 8.2, z, 0, 0, 0, rampBatch);
  }
  // Ramp portal bunker at surfaceY.
  const portalY = rampRise;
  const bunkerDepth = 12.0;
  const bunkerZ0 = runLength;
  const bunkerZMid = bunkerZ0 + bunkerDepth * 0.5;
  // Bunker side walls + roof.
  [-1, 1].forEach(side => {
    addBox(1.6, 9.5, bunkerDepth, MAT.concreteDark, side * 8.8, portalY + 4.75, bunkerZMid, 0, 0, 0, rampBatch);
    // Sloped buttress wings.
    addBox(2.4, 6.8, 9.0, MAT.concrete, side * 11.0, portalY + 3.4, bunkerZ0 + 7.5, 0, 0, side * 0.25, rampBatch);
  });
  addBox(19.2, 1.05, bunkerDepth + 0.6, MAT.concreteDark, 0, portalY + 8.98, bunkerZMid, 0, 0, 0, rampBatch);
  // Outer portal frame.
  addBox(2.0, 9.8, 1.2, MAT.concreteDark, -8.8, portalY + 4.9, bunkerZ0 + bunkerDepth, 0, 0, 0, rampBatch);
  addBox(2.0, 9.8, 1.2, MAT.concreteDark, 8.8, portalY + 4.9, bunkerZ0 + bunkerDepth, 0, 0, 0, rampBatch);
  addBox(19.6, 1.4, 1.25, MAT.concreteDark, 0, portalY + 9.1, bunkerZ0 + bunkerDepth, 0, 0, 0, rampBatch);
  // Flat concrete apron 16 x 14 extending from the outer doors.
  addBox(16.0, 0.42, 14.0, MAT.concrete, 0, portalY - 0.21, bunkerZ0 + bunkerDepth + 7.0, 0, 0, 0, rampBatch);
  addBox(16.0, 0.035, 0.6, MAT.hazard, 0, portalY + 0.02, bunkerZ0 + bunkerDepth + 1.0, 0, 0, 0, rampBatch);
  // Merge ramp local batch with ramp matrix into global batch.
  rampBatch.forEach(function (bucket) {
    if (!bucket.pos.length) return;
    const tempGeo = new THREE.BufferGeometry();
    tempGeo.setAttribute('position', new THREE.Float32BufferAttribute(bucket.pos, 3));
    tempGeo.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.nor, 3));
    tempGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uv, 2));
    addGeometryToBatch(batch, bucket.material, tempGeo, rampRotationMatrix);
    tempGeo.dispose();
  });
  rampBatch.clear();
  // Colliders for bunker side walls and apron edges (convert ramp local -> root local).
  function rampLocalToRoot(x, y, z) {
    const v = new THREE.Vector3(x, y, z).applyMatrix4(rampRotationMatrix);
    return v;
  }
  [-1, 1].forEach(side => {
    const p = rampLocalToRoot(side * 8.8, portalY + 4.75, bunkerZMid);
    addOrientedBoxCollider(p.x, portalY + 4.75, p.z, 1.6, 9.5, bunkerDepth, rampYaw);
  });
  // Sloped ramp side wall colliders (short segments).
  {
    const wallSegs = 6;
    const segL = runLength / wallSegs;
    for (let si = 0; si < wallSegs; si++) {
      const zm = (si + 0.5) * segL;
      [-1, 1].forEach(side => {
        const p = rampLocalToRoot(side * 8.3, 28 + zm * rampGrade + 4.25 - 28, zm);
        addOrientedBoxCollider(p.x, 28 + zm * rampGrade + 4.25, p.z, 0.6, 8.5, segL, rampYaw);
      });
    }
  }

  /* ---------- surface portal dynamic sliding blast doors ---------- */
  portalGroup.name = 'MissileCitySurfacePortal';
  {
    const p = rampLocalToRoot(0, portalY, bunkerZ0 + bunkerDepth - 0.35);
    portalGroup.position.copy(p);
    portalGroup.rotation.y = rampYaw;
  }
  group.add(portalGroup);
  const portalDoorMats = [];
  [-1, 1].forEach(side => {
    const dg = new THREE.Group();
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(8.05, 8.6, 0.42), MAT.steelDark);
    leaf.position.y = 4.3;
    dg.add(leaf);
    // Hazard lettering stripe across door.
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.65, 0.46), MAT.hazard);
    stripe.position.set(0, 4.5, 0.22);
    dg.add(stripe);
    const rib1 = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.22, 0.5), MAT.steel);
    rib1.position.set(0, 1.4, 0.22);
    dg.add(rib1);
    const rib2 = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.22, 0.5), MAT.steel);
    rib2.position.set(0, 7.2, 0.22);
    dg.add(rib2);
    dg.position.set(side * 4.03, 0, 0);
    portalGroup.add(dg);
    portalDoors.push({ group: dg, side: side });
  });
  // Heavy sliding door tracks.
  [-1, 1].forEach(side => {
    const track = new THREE.Mesh(new THREE.BoxGeometry(24, 0.25, 0.55), MAT.shaftBeam);
    track.position.set(0, 8.78, side * 0.48);
    portalGroup.add(track);
  });
  // Amber warning beacons on the portal lintel.
  [-1, 1].forEach(side => {
    const mat = makeBeaconMat(0xffa326);
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), mat);
    mesh.position.set(side * 7.4, 9.45, 0.75);
    portalGroup.add(mesh);
    beacons.push({ mesh: mesh, mat: mat, phase: side > 0 ? 0.7 : 0, speed: 5.2 });
  });
  setSurfacePortalOpen = function (isOpen) {
    portalOpenTarget = isOpen ? 1 : 0;
    group.userData.surfacePortalOpen = !!isOpen;
  };
  }

  /* ---------- top-shaft surface launch pad, hatch, apron & props ---------- */
  // 36 x 36 concrete apron at surfaceY.
  addBox(36, 0.62, 36, MAT.concrete, 0, surfaceY - 0.31, 0);
  // Perimeter yellow/black hazard striping.
  const apEdge = 17.35;
  addBox(34.2, 0.035, 0.7, MAT.hazard, 0, surfaceY + 0.025, apEdge);
  addBox(34.2, 0.035, 0.7, MAT.hazard, 0, surfaceY + 0.025, -apEdge);
  addBox(0.7, 0.035, 34.2, MAT.hazard, apEdge, surfaceY + 0.025, 0);
  addBox(0.7, 0.035, 34.2, MAT.hazard, -apEdge, surfaceY + 0.025, 0);
  // Hatch surround frame and steel tracks.
  const hatchHalf = 7.0;
  [[0, hatchHalf + 0.35, 14.8, 0.55], [0, -hatchHalf - 0.35, 14.8, 0.55]].forEach(q => {
    addBox(q[2], 0.28, q[3], MAT.shaftBeam, q[0], surfaceY + 0.06, q[1]);
  });
  [[hatchHalf + 0.35, 0, 0.55, 14.8], [-hatchHalf - 0.35, 0, 0.55, 14.8]].forEach(q => {
    addBox(q[2], 0.28, q[3], MAT.shaftBeam, q[0], surfaceY + 0.06, q[1]);
  });
  [[0, hatchHalf + 1.65, 28.0, 0.45], [0, -hatchHalf - 1.65, 28.0, 0.45]].forEach(q => {
    addBox(q[2], 0.22, q[3], MAT.steelDark, q[0], surfaceY + 0.08, q[1]);
  });
  // Split twin sliding hatch covers 14 x 14 (each 7 x 14) flush at surfaceY.
  const hatchPanels = [];
  let hatchOpen = 0;
  [-1, 1].forEach(side => {
    const pg = new THREE.Group();
    const panel = new THREE.Mesh(new THREE.BoxGeometry(7.02, 0.36, 14.02), MAT.steelDark);
    panel.position.y = -0.18;
    pg.add(panel);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.42, 0.55), MAT.hazard);
    stripe.position.set(0, 0.0, side * 6.3);
    pg.add(stripe);
    const rib = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.1, 0.35), MAT.steel);
    rib.position.set(0, 0.08, side * 2.1);
    pg.add(rib);
    const rib2 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.1, 0.35), MAT.steel);
    rib2.position.set(0, 0.08, side * -2.1);
    pg.add(rib2);
    pg.position.set(side * 3.51, surfaceY, 0);
    pg.userData.side = side;
    group.add(pg);
    hatchPanels.push(pg);
  });
  // Blast deflector shields around the pad.
  const deflectorPositions = [[-12.4, 12.4], [12.4, 12.4], [12.4, -12.4], [-12.4, -12.4]];
  const deflectorGeo = new THREE.BoxGeometry(5.2, 2.8, 1.7);
  deflectorPositions.forEach((p, i) => {
    const ang = Math.atan2(-p[0], -p[1]);
    addGeometryToBatch(batch, MAT.steelDark, deflectorGeo,
      mat4(p[0], surfaceY + 1.2, p[1], ang, -0.34, 0));
    addGeometryToBatch(batch, MAT.hazard, boxGeo(5.0, 0.45, 0.18),
      mat4(p[0], surfaceY + 2.35, p[1], ang, -0.34, 0));
    addOrientedBoxCollider(p[0], surfaceY + 1.2, p[1], 5.2, 2.8, 1.7, ang);
  });
  // Four corner floodlight towers (height 12m), toggled at night.
  const floodLights = [];
  const floodLampMeshes = [];
  const towerCorners = [[-15, -15], [15, -15], [15, 15], [-15, 15]];
  towerCorners.forEach((c, i) => {
    const bx = c[0], bz = c[1];
    addBox(1.7, 0.55, 1.7, MAT.concreteDark, bx, surfaceY + 0.27, bz);
    addCyl(0.9, 1.25, 0.7, 8, MAT.steelDark, bx, surfaceY + 0.9, bz);
    addCyl(0.16, 0.26, 11.0, 8, MAT.steel, bx, surfaceY + 6.6, bz);
    // Cross braces.
    addBox(0.12, 0.12, 2.2, MAT.shaftBeam, bx, surfaceY + 3.6, bz, 0, 0, 0.75);
    addBox(0.12, 0.12, 2.2, MAT.shaftBeam, bx, surfaceY + 7.4, bz, 0, 0, -0.75);
    // Lamp bank aimed toward the hatch.
    const yaw = Math.atan2(-bx, -bz);
    const head = new THREE.Group();
    head.position.set(bx, surfaceY + 12.3, bz);
    head.rotation.y = yaw;
    const housing = new THREE.Mesh(boxGeo(2.1, 0.42, 0.8), MAT.steelDark);
    housing.position.set(0, 0, 0.25);
    head.add(housing);
    for (let k = -1; k <= 1; k++) {
      const lens = new THREE.Mesh(boxGeo(0.58, 0.34, 0.12), MAT.floodOff);
      lens.position.set(k * 0.64, -0.02, 0.68);
      head.add(lens);
      floodLampMeshes.push(lens);
    }
    group.add(head);
    // Real SpotLight (hidden in main game decorative-light budget, visible standalone).
    const spot = new THREE.SpotLight(0xfff1c8, 0, 80, 0.72, 0.55, 1.1);
    spot.position.set(bx, surfaceY + 12.2, bz);
    spot.castShadow = false;
    spot.visible = false;
    const target = new THREE.Object3D();
    target.position.set(0, surfaceY + 0.2, 0);
    group.add(target);
    spot.target = target;
    group.add(spot);
    floodLights.push({ spot: spot, target: target });
    addOrientedBoxCollider(bx, surfaceY + 1.0, bz, 1.8, 2.0, 1.8, 0);
  });
  let nightMode = opts.isNight === true;
  function applyNightMode() {
    if (nightMode) {
      MAT.floodOff.color.setHex(0xfff1c8);
      for (let i = 0; i < floodLights.length; i++) {
        floodLights[i].spot.visible = true;
        floodLights[i].spot.intensity = 950;
      }
    } else {
      MAT.floodOff.color.setHex(0x3d3a30);
      for (let i = 0; i < floodLights.length; i++) {
        floodLights[i].spot.intensity = 0;
        floodLights[i].spot.visible = false;
      }
    }
    group.userData.isNight = nightMode;
  }
  function setNightMode(isNight) {
    nightMode = !!isNight;
    applyNightMode();
  }

  // Mobile radar / communications trailer on the apron.
  const radarTrailerGroup = new THREE.Group();
  radarTrailerGroup.position.set(12.2, surfaceY + 0.02, 1.6);
  radarTrailerGroup.rotation.y = Math.PI * 0.5;
  // Build trailer static parts in local coords into batch with transform; dynamic dish separately.
  {
    const rootM = new THREE.Matrix4().compose(radarTrailerGroup.position, new THREE.Quaternion().setFromEuler(radarTrailerGroup.rotation), new THREE.Vector3(1, 1, 1));
    addBox(2.6, 0.5, 5.4, MAT.olive, 0, 1.05, 0, 0, 0, 0, batch, rootM);
    addBox(2.45, 2.25, 3.5, MAT.olive, 0, 2.42, -0.65, 0, 0, 0, batch, rootM);
    addBox(2.5, 0.35, 3.7, MAT.desert, 0, 3.7, -0.65, 0, 0, 0, batch, rootM);
    addBox(0.9, 0.6, 0.9, MAT.steelDark, 0, 1.98, 2.35, 0, 0, 0, batch, rootM);
    addCyl(0.68, 0.68, 0.32, 10, MAT.tire, -1.45, 0.68, -1.75, 0, 0, 0, 'x', batch, rootM);
    addCyl(0.68, 0.68, 0.32, 10, MAT.tire, 1.45, 0.68, -1.75, 0, 0, 0, 'x', batch, rootM);
    addCyl(0.68, 0.68, 0.32, 10, MAT.tire, -1.45, 0.68, 1.65, 0, 0, 0, 'x', batch, rootM);
    addCyl(0.68, 0.68, 0.32, 10, MAT.tire, 1.45, 0.68, 1.65, 0, 0, 0, 'x', batch, rootM);
    addBox(0.16, 2.8, 0.16, MAT.steelDark, 0.8, 5.3, -1.6, 0, 0, 0, batch, rootM);
    addBox(0.08, 0.08, 1.3, MAT.steelLight, 0.8, 6.4, -1.6, 0, 0, 0, batch, rootM);
    addCyl(0.42, 0.42, 0.22, 10, MAT.desert, 0, 4.15, 0.25, 0, 0, 0, 'y', batch, rootM);
  }
  const radarDish = new THREE.Group();
  radarDish.position.set(0, 4.85, 0.25);
  {
    const dish = new THREE.Mesh(new THREE.SphereGeometry(1.15, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.42), MAT.steelLight);
    dish.rotation.x = Math.PI * 0.5;
    dish.scale.set(1, 0.35, 1);
    radarDish.add(dish);
    const mast = new THREE.Mesh(cylGeo(0.1, 0.14, 0.7, 6), MAT.steelDark);
    mast.position.y = -0.35;
    radarDish.add(mast);
    const feed = new THREE.Mesh(boxGeo(0.14, 0.14, 1.1), MAT.hazard);
    feed.position.set(0, 0.15, 0.8);
    radarDish.add(feed);
  }
  radarTrailerGroup.add(radarDish);
  // Trailer group is dynamic for dish; add static trailer batch already baked;
  // keep only dish + invisible group anchor in scene.
  radarTrailerGroup.visible = true;
  radarTrailerGroup.children.forEach(c => { if (c !== radarDish) c.visible = false; });
  group.add(radarTrailerGroup);
  dynamicUpdaters.push(function (dt) {
    radarDish.rotation.y += dt * 1.15;
  });
  addOrientedBoxCollider(12.2, surfaceY + 1.5, 1.6, 2.8, 3.0, 5.6, Math.PI * 0.5);

  /* ---------- ventilation fans ---------- */
  // Shared blade geometry built around local +Z axis (flow axis).
  const fanBladeMat = stdMat('mcFanBlade', 0x8b9499, 0.42, 0.62);
  const fanBladesGeo = (function () {
    const parts = [];
    const hub = new THREE.CylinderGeometry(0.25, 0.25, 0.5, 8);
    hub.rotateX(Math.PI / 2);
    parts.push({ geo: hub, matrix: mat4(0, 0, 0) });
    for (let i = 0; i < 5; i++) {
      const blade = new THREE.BoxGeometry(0.20, 1.02, 0.075);
      blade.translate(0, 0.68, 0);
      parts.push({ geo: blade, matrix: mat4(0, 0, 0, 0, 0, i * Math.PI * 2 / 5) });
    }
    const merged = buildMergedGeometry(parts);
    ownedSharedGeos.push(merged);
    return merged;
  })();
  const fanShroudGeo = (function () {
    const g = new THREE.CylinderGeometry(FAN_DIAMETER * 0.5, FAN_DIAMETER * 0.5, 1.35, 12, 1, true);
    g.rotateX(Math.PI / 2);
    ownedSharedGeos.push(g);
    return g;
  })();
  const fanHubGeo = (function () {
    const g = new THREE.CylinderGeometry(0.28, 0.28, 1.45, 8);
    g.rotateX(Math.PI / 2);
    ownedSharedGeos.push(g);
    return g;
  })();
  const fanGrilleGeo = (function () {
    const g = new THREE.TorusGeometry(FAN_DIAMETER * 0.5 - 0.06, 0.045, 4, 12);
    ownedSharedGeos.push(g);
    return g;
  })();
  function addFan(pos, forward) {
    const fx = forward.x, fy = forward.y || 0, fz = forward.z;
    const f = new THREE.Vector3(fx, fy, fz).normalize();
    const upRef = new THREE.Vector3(0, 1, 0);
    if (Math.abs(f.y) > 0.95) upRef.set(1, 0, 0);
    const xAxis = new THREE.Vector3().crossVectors(upRef, f).normalize();
    const yAxis = new THREE.Vector3().crossVectors(f, xAxis).normalize();
    const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, f);
    basis.setPosition(pos.x, pos.y, pos.z);
    // Static shroud, hub & mounting struts in fan local coords.
    addGeometryToBatch(batch, MAT.steelDark, fanShroudGeo, basis);
    addGeometryToBatch(batch, MAT.steel, fanHubGeo, basis);
    // Protective intake grille rings + crossbars at both ends.
    [-0.70, 0.70].forEach(z => {
      addGeometryToBatch(batch, MAT.steelLight, fanGrilleGeo, mat4(0, 0, z, 0, 0, 0, 1, 1, 1).premultiply(basis));
      addGeometryToBatch(batch, MAT.steelLight, boxGeo(2.36, 0.06, 0.06), mat4(0, 0, z, 0, 0, 0).premultiply(basis));
      addGeometryToBatch(batch, MAT.steelLight, boxGeo(0.06, 2.36, 0.06), mat4(0, 0, z, 0, 0, 0).premultiply(basis));
    });
    // Ceiling hanger struts.
    addGeometryToBatch(batch, MAT.shaftBeam, boxGeo(0.16, 1.15, 0.16), mat4(-0.62, 1.55, 0, 0, 0, 0).premultiply(basis));
    addGeometryToBatch(batch, MAT.shaftBeam, boxGeo(0.16, 1.15, 0.16), mat4(0.62, 1.55, 0, 0, 0, 0).premultiply(basis));
    addGeometryToBatch(batch, MAT.shaftBeam, boxGeo(0.16, 0.16, 1.8), mat4(0, 2.07, 0, 0, 0, 0).premultiply(basis));
    // Dynamic spinning blades.
    const fanGroup = new THREE.Group();
    fanGroup.position.set(pos.x, pos.y, pos.z);
    fanGroup.quaternion.setFromRotationMatrix(new THREE.Matrix4().extractRotation(basis));
    const blades = new THREE.Mesh(fanBladesGeo, fanBladeMat);
    blades.name = 'MissileCityFanBlades';
    blades.frustumCulled = false;
    blades.userData.spinSpeed = 4.5 + (fanMeshes.length % 5) * 0.65;
    blades.userData.phase = fanMeshes.length * 0.9;
    blades.rotation.z = blades.userData.phase;
    fanGroup.add(blades);
    group.add(fanGroup);
    fanMeshes.push(blades);
    // Blades mesh rotation is local z; spin update handles it.
  }
  // Ring ceiling fans: 8 per level at 45-degree intervals.
  for (let lv = 0; lv < 3; lv++) {
    const fy = LEVELS[lv];
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4 + Math.PI / 8;
      const pos = new THREE.Vector3(Math.cos(a) * RING_R, fy + TUNNEL_H - FAN_DIAMETER * 0.5 - 0.1, Math.sin(a) * RING_R);
      const tan = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
      addFan(pos, tan);
    }
  }
  // Two fans in each Level 1 entrance tunnel.
  for (let ci = 0; ci < CARDINALS.length; ci++) {
    const basis = tunnelBasis(CARDINALS[ci]);
    [80, 95].forEach(u => {
      const pos = new THREE.Vector3(basis.dx * u, TUNNEL_H - FAN_DIAMETER * 0.5 - 0.1, basis.dz * u);
      addFan(pos, new THREE.Vector3(basis.dx, 0, basis.dz));
    });
  }
  // Two fans inside the inclined exit ramp.
  if (rampEnabled) {
    const rampFanPositions = [runLength * 0.33, runLength * 0.67];
    const rampForwardRoot = new THREE.Vector3(0, rampGrade, 1).normalize().transformDirection(rampRotationMatrix);
    rampFanPositions.forEach(z => {
      const fy = z * rampGrade + (TUNNEL_H - FAN_DIAMETER * 0.5 - 0.1);
      const p = new THREE.Vector3(0, fy, z).applyMatrix4(rampRotationMatrix);
      addFan(p, rampForwardRoot);
    });
  }

  /* ---------- parked military hardware props ---------- */
  const missileLabels = [
    makeStencilTexture('ЗРК-7', '#2a2a25'),
    makeStencilTexture('شهاب 136', '#2a2a25'),
    makeStencilTexture('东风-21', '#2a2a25')
  ];
  textures.push.apply(textures, missileLabels);
  const labelMats = missileLabels.map((t, i) => {
    const m = basicMat('mcMissileLabel' + i, 0xffffff, { map: t, transparent: true, depthWrite: false });
    return m;
  });

  function propMesh(geo, mat, x, y, z, ry, rx, rz) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x || 0, y || 0, z || 0);
    mesh.rotation.set(rx || 0, ry || 0, rz || 0, 'YXZ');
    return mesh;
  }
  function propBox(group, w, h, l, mat, x, y, z, ry, rx, rz) {
    const m = propMesh(boxGeo(w, h, l), mat, x, y, z, ry, rx, rz);
    group.add(m);
    return m;
  }
  function propCyl(group, rt, rb, h, seg, mat, x, y, z, axis, ry, rx, rz) {
    const m = propMesh(cylGeo(rt, rb, h, seg, axis), mat, x, y, z, ry, rx, rz);
    group.add(m);
    return m;
  }
  function propCone(group, radius, h, seg, axisZ, mat, x, y, z, ry, rx, rz) {
    const m = propMesh(coneGeo(radius, h, seg, axisZ), mat, x, y, z, ry, rx, rz);
    group.add(m);
    return m;
  }
  function addMissileOnProp(group, centerY, centerZ, length, radius, variant, bodyMat) {
    const body = propCyl(group, radius, radius, length, 10, bodyMat || MAT.missileBody, 0, centerY, centerZ, 'z');
    propCone(group, radius, radius * 2.7, 10, true, MAT.missileBody, 0, centerY, centerZ + length * 0.5 + radius * 1.2, 0, 0, 0);
    propCyl(group, radius * 1.03, radius * 1.03, 0.55, 10, MAT.missileRed, 0, centerY, centerZ - length * 0.28, 'z');
    // Four tail fins around the tail.
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + Math.PI / 4;
      const fx = Math.cos(a) * (radius + 0.36);
      const fy = centerY + Math.sin(a) * (radius + 0.36);
      const fin = propBox(group, 0.72, 0.08, 1.5, MAT.missileDark, fx, fy, centerZ - length * 0.44, 0, 0, a);
    }
    // Stencil label planes on both sides of the body.
    [-1, 1].forEach(side => {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.48), labelMats[variant % labelMats.length]);
      plane.position.set(side * (radius + 0.015), centerY + 0.05, centerZ + 0.5);
      plane.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(plane);
    });
    return body;
  }
  function makeTELProp(variant) {
    const g = new THREE.Group();
    const chassisMat = variant % 3 === 1 ? MAT.desert : MAT.olive;
    propBox(g, 2.45, 0.55, 9.4, chassisMat, 0, 1.15, 0);
    propBox(g, 2.25, 0.5, 8.3, MAT.steelDark, 0, 0.78, 0);
    // Split armored cab at front (+Z).
    propBox(g, 1.22, 1.9, 2.25, chassisMat, -0.66, 2.45, 3.35);
    propBox(g, 1.22, 1.9, 2.25, chassisMat, 0.66, 2.45, 3.35);
    propBox(g, 2.4, 0.16, 0.32, MAT.steelDark, 0, 3.42, 4.42);
    propBox(g, 1.0, 0.82, 0.12, MAT.glass, -0.66, 2.85, 4.48, 0, -0.15, 0);
    propBox(g, 1.0, 0.82, 0.12, MAT.glass, 0.66, 2.85, 4.48, 0, -0.15, 0);
    // Grille guard + bumper.
    for (let k = -1; k <= 1; k++) propBox(g, 0.12, 1.2, 0.16, MAT.steelDark, k * 0.72, 1.85, 4.68);
    propBox(g, 3.0, 0.3, 0.3, MAT.steelDark, 0, 1.2, 4.62);
    propBox(g, 2.5, 0.45, 0.25, MAT.steelDark, 0, 0.95, -4.65);
    // Headlights / taillights.
    [-1, 1].forEach(side => {
      propBox(g, 0.42, 0.26, 0.12, MAT.lens, side * 0.9, 1.55, 4.66);
      propBox(g, 0.36, 0.22, 0.12, MAT.red, side * 0.95, 1.45, -4.67);
    });
    // Roof hatch + light bar.
    propBox(g, 0.7, 0.22, 0.7, MAT.steelDark, -0.66, 3.5, 3.4);
    propBox(g, 0.55, 0.24, 0.35, MAT.desert, 0.66, 3.52, 3.4);
    // Erector cradle / rail tilted slightly.
    const erector = propBox(g, 2.0, 0.28, 6.8, chassisMat, 0, 2.03, -1.15, 0, -0.1, 0);
    propBox(g, 0.26, 0.55, 0.26, MAT.steelDark, -0.72, 1.85, 1.25);
    propBox(g, 0.26, 0.55, 0.26, MAT.steelDark, 0.72, 1.85, 1.25);
    addMissileOnProp(g, 2.82, -0.75, 6.9, 0.48, variant, variant % 2 ? MAT.missileBody : MAT.desert);
    // 8 wheels on 4 axles.
    [3.25, 1.75, -1.65, -3.15].forEach(z => {
      [-1, 1].forEach(side => {
        propCyl(g, 0.57, 0.57, 0.44, 10, MAT.tire, side * 1.27, 0.57, z, 'x');
        propCyl(g, 0.22, 0.22, 0.47, 8, MAT.steelDark, side * 1.27, 0.57, z, 'x');
      });
    });
    return g;
  }
  function makeMissileCradleProp(variant) {
    const g = new THREE.Group();
    const frameMat = variant % 2 ? MAT.desert : MAT.olive;
    propBox(g, 2.1, 0.35, 7.4, frameMat, 0, 0.95, 0);
    propBox(g, 0.28, 0.85, 0.28, MAT.steelDark, -0.72, 1.15, 2.6);
    propBox(g, 0.28, 0.85, 0.28, MAT.steelDark, 0.72, 1.15, 2.6);
    propBox(g, 0.28, 0.85, 0.28, MAT.steelDark, -0.72, 1.15, -2.6);
    propBox(g, 0.28, 0.85, 0.28, MAT.steelDark, 0.72, 1.15, -2.6);
    propBox(g, 1.9, 0.18, 6.0, MAT.steelDark, 0, 1.7, 0, 0, -0.05, 0);
    addMissileOnProp(g, 2.5, 0, 7.4, 0.5, variant + 1, variant % 2 ? MAT.olive : MAT.missileBody);
    // Support wheels.
    [[-1.05, 2.4], [1.05, 2.4], [-1.05, -2.4], [1.05, -2.4]].forEach(p => {
      propCyl(g, 0.5, 0.5, 0.36, 10, MAT.tire, p[0], 0.5, p[1], 'x');
      propCyl(g, 0.2, 0.2, 0.38, 8, MAT.steelDark, p[0], 0.5, p[1], 'x');
    });
    propBox(g, 1.6, 0.3, 0.25, MAT.hazard, 0, 1.1, 3.62);
    return g;
  }
  const deltaWingGeo = (function () {
    const pos = [
      0, 0.04, 1.9, -1.75, 0.04, -1.35, 0, 0.04, -1.1,
      0, 0.04, 1.9, 0, 0.04, -1.1, 1.75, 0.04, -1.35
    ];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    ownedSharedGeos.push(geo);
    return geo;
  })();
  function makeDroneRackProp(variant) {
    const g = new THREE.Group();
    // Flatbed rack + wheeled transport sled.
    propBox(g, 3.0, 0.32, 5.4, MAT.desert, 0, 0.86, 0);
    propBox(g, 2.7, 0.24, 4.9, MAT.olive, 0, 1.12, 0);
    [-1.4, 1.4].forEach(z => {
      propBox(g, 0.18, 0.72, 0.18, MAT.steelDark, -1.15, 0.45, z);
      propBox(g, 0.18, 0.72, 0.18, MAT.steelDark, 1.15, 0.45, z);
      propCyl(g, 0.45, 0.45, 0.28, 10, MAT.tire, -1.25, 0.45, z, 'x');
      propCyl(g, 0.45, 0.45, 0.28, 10, MAT.tire, 1.25, 0.45, z, 'x');
    });
    // Launch rails on the rack.
    [-0.55, 0.55].forEach(x => propBox(g, 0.16, 0.16, 4.5, MAT.steelDark, x, 1.3, 0));
    // Delta-wing Shahed-style drone.
    const d = new THREE.Group();
    d.position.set(0, 1.85, -0.15);
    d.rotation.y = variant % 2 === 0 ? 0 : Math.PI;
    // Fuselage (nose +Z).
    propCyl(d, 0.30, 0.34, 2.9, 8, MAT.drone, 0, 0, 0, 'z');
    propCone(d, 0.31, 1.15, 8, true, MAT.drone, 0, 0, 2.02);
    // Cropped delta wing.
    const wing = new THREE.Mesh(deltaWingGeo, MAT.drone);
    wing.position.set(0, 0.2, 0);
    d.add(wing);
    // Dorsal fin.
    propBox(d, 0.10, 0.72, 0.88, MAT.drone, 0, 0.52, -1.05, 0, 0.22, 0);
    // Rear pusher propeller (hub + blades).
    propCyl(d, 0.14, 0.16, 0.3, 8, MAT.steelDark, 0, 0, -1.55, 'z');
    for (let b = 0; b < 3; b++) {
      const ang = b * Math.PI * 2 / 3;
      propBox(d, 0.12, 1.05, 0.06, MAT.steel, Math.sin(ang) * 0.42, Math.cos(ang) * 0.42, -1.68, 0, 0, -ang);
    }
    // Nose sensor + red stencil band.
    propBox(d, 0.22, 0.18, 0.12, MAT.missileRed, 0, 0.12, 2.65);
    propCyl(d, 0.315, 0.315, 0.25, 8, MAT.missileRed, 0, 0, 0.85, 'z');
    g.add(d);
    return g;
  }
  function makeCrateStackProp(variant) {
    const g = new THREE.Group();
    const matA = variant % 2 ? MAT.crateSteel : MAT.crateWood;
    const matB = variant % 3 === 0 ? MAT.crateWood : MAT.crateSteel;
    propBox(g, 1.35, 1.05, 1.35, matA, -0.72, 0.525, 0.2);
    propBox(g, 1.25, 0.95, 1.25, matB, 0.72, 0.475, -0.25, 0.12);
    propBox(g, 1.2, 0.9, 1.2, matA, -0.35, 1.5, 0.15, -0.1, 0, 0.05);
    propBox(g, 0.75, 0.65, 0.75, matB, 0.82, 1.3, 0.65, 0.25);
    // Metal strapping.
    [-0.38, 0.38].forEach(x => propBox(g, 0.08, 1.08, 1.38, MAT.steelDark, x - 0.72, 0.53, 0.2));
    propBox(g, 1.35, 0.08, 1.38, MAT.steel, -0.72, 0.82, 0.2);
    return g;
  }
  function makeFuelDrumsProp(variant) {
    const g = new THREE.Group();
    const colors = [MAT.drumGreen, MAT.drumRed, MAT.olive];
    for (let i = 0; i < 5; i++) {
      const col = i % 3;
      const x = (col - 1) * 1.05;
      const z = i < 3 ? 0.1 : -1.02;
      const mat = colors[(variant + i) % colors.length];
      propCyl(g, 0.44, 0.44, 1.12, 10, mat, x, 0.56, z, 'y');
      propCyl(g, 0.45, 0.45, 0.13, 10, MAT.steelDark, x, 0.72, z, 'y');
      propCyl(g, 0.45, 0.45, 0.13, 10, MAT.steelDark, x, 0.38, z, 'y');
      propCyl(g, 0.08, 0.08, 0.12, 6, MAT.steel, x + 0.18, 1.18, z, 'y');
    }
    return g;
  }
  function makeBlastBarrierProp() {
    const g = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(-1.5, 0); shape.lineTo(1.5, 0); shape.lineTo(1.05, 1.05); shape.lineTo(-1.05, 1.05); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.62, bevelEnabled: false });
    geo.translate(0, 0, -0.31);
    ownedSharedGeos.push(geo);
    const mesh = new THREE.Mesh(geo, MAT.concrete);
    g.add(mesh);
    const stripe = new THREE.Mesh(boxGeo(2.0, 0.18, 0.66), MAT.hazard);
    stripe.position.set(0, 0.84, 0);
    g.add(stripe);
    return g;
  }

  function registerProp(propGroup, pad, propName) {
    propGroup.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(propGroup.matrixWorld).invert();
    const localBox = new THREE.Box3();
    propGroup.traverse(function (o) {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const gb = o.geometry.boundingBox;
      if (!gb) return;
      const rel = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      const cb = gb.clone().applyMatrix4(rel);
      if (isFinite(cb.min.x)) localBox.union(cb);
    });
    if (isFinite(localBox.min.x)) {
      const p = pad == null ? 0.04 : pad;
      const zLen = localBox.max.z - localBox.min.z;
      // Long parked vehicles are split into three compact AABB colliders along
      // their local length so rotated vehicles do not cast giant AABB corners
      // across the driving lane.
      const chunks = zLen > 5.5 ? 4 : (zLen > 3.0 ? 2 : 1);
      for (let ci = 0; ci < chunks; ci++) {
        const z0 = localBox.min.z + zLen * ci / chunks;
        const z1 = localBox.min.z + zLen * (ci + 1) / chunks;
        const sub = new THREE.Box3(
          new THREE.Vector3(localBox.min.x - p, localBox.min.y, z0 - (ci > 0 ? 0 : p)),
          new THREE.Vector3(localBox.max.x + p, localBox.max.y, z1 + (ci < chunks - 1 ? 0 : p))
        );
        const pb = new THREE.Box3();
        const corners = [
          [sub.min.x, sub.min.y, sub.min.z], [sub.max.x, sub.min.y, sub.min.z],
          [sub.max.x, sub.min.y, sub.max.z], [sub.min.x, sub.min.y, sub.max.z],
          [sub.min.x, sub.max.y, sub.min.z], [sub.max.x, sub.max.y, sub.min.z],
          [sub.max.x, sub.max.y, sub.max.z], [sub.min.x, sub.max.y, sub.max.z]
        ];
        for (let k = 0; k < corners.length; k++) {
          const v = new THREE.Vector3(corners[k][0], corners[k][1], corners[k][2]).applyMatrix4(propGroup.matrixWorld);
          pb.expandByPoint(v);
        }
        colliders.push(pb);
      }
    }
    // Batch every mesh into the static material buckets.
    propGroup.traverse(function (o) {
      if (!o.isMesh) return;
      const matrix = o.matrixWorld.clone();
      addGeometryToBatch(batch, o.material, o.geometry, matrix);
    });
  }

  function bayBlocked(lv, angle, margin) {
    const m = margin == null ? 0.29 : margin;
    if (lv === 0) {
      for (let i = 0; i < CARDINALS.length; i++) {
        if (angleDist(angle, CARDINALS[i]) < m) return true;
      }
    }
    if (lv === 2 && angleDist(angle, rampAngleRad) < m) return true;
    return false;
  }

  const bayTypes = ['tel', 'drone', 'cradle', 'drone', 'tel', 'drone', 'cradle', 'drone', 'tel', 'drone'];
  let propCount = 0;
  for (let lv = 0; lv < 3; lv++) {
    const fy = LEVELS[lv];
    const bays = 10;
    const bayAngles = [];
    for (let i = 0; i < bays; i++) {
      const a = (i * 36 + 18) * DEG;
      if (bayBlocked(lv, a, 0.30)) continue;
      bayAngles.push(a);
      const type = bayTypes[i % bayTypes.length];
      let prop = null;
      if (type === 'tel') prop = makeTELProp(lv * 3 + i);
      else if (type === 'cradle') prop = makeMissileCradleProp(lv + i);
      else prop = makeDroneRackProp(lv + i);
      const r = 70.55;
      prop.position.set(Math.cos(a) * r, fy + 0.05, Math.sin(a) * r);
      prop.rotation.y = -a;
      registerProp(prop, 0.06, type);
      propCount++;
    }
    // Blast barriers and supply crates/drums between bays along the outer wall.
    for (let j = 0; j < 10; j++) {
      const a = (j * 36 + 36) * DEG;
      if (bayBlocked(lv, a, 0.25)) continue;
      if (j % 2 === 0) {
        const barrier = makeBlastBarrierProp();
        const r = 71.75;
        barrier.position.set(Math.cos(a) * r, fy + 0.05, Math.sin(a) * r);
        barrier.rotation.y = -a - Math.PI / 2;
        registerProp(barrier, 0.05, 'barrier');
        propCount++;
      } else {
        const crate = makeCrateStackProp(j + lv);
        const r = 71.0;
        const ang1 = a - 0.10;
        crate.position.set(Math.cos(ang1) * r, fy + 0.05, Math.sin(ang1) * r);
        crate.rotation.y = -ang1 + 0.1;
        registerProp(crate, 0.05, 'crates');
        propCount++;
        if (!bayBlocked(lv, a + 0.10, 0.25)) {
          const drums = makeFuelDrumsProp(lv + j);
          const ang2 = a + 0.10;
          drums.position.set(Math.cos(ang2) * r, fy + 0.05, Math.sin(ang2) * r);
          drums.rotation.y = -ang2;
          registerProp(drums, 0.05, 'drums');
          propCount++;
        }
      }
    }
    // A couple of crate/supply props also tucked toward the outer wall near
    // two bays on each level for denser storage.
    for (let s = 0; s < 2; s++) {
      const a = bayAngles.length ? bayAngles[(s * 4 + 2) % bayAngles.length] + 0.048 : 0.2;
      if (bayBlocked(lv, a, 0.24)) continue;
      const cr = makeCrateStackProp(s + lv * 2 + 3);
      const r = 71.05;
      cr.position.set(Math.cos(a) * r, fy + 0.03, Math.sin(a) * r);
      cr.rotation.y = -a + 0.3;
      registerProp(cr, 0.04, 'crates');
      propCount++;
    }
  }
  group.userData.parkedProps = propCount;

  /* ---------- flush static geometry into the root group ---------- */
  flushBatch(batch, group);

  /* ---------- dynamic short-wall colliders helper ---------- */
  // Prop colliders already in `colliders`; straight tunnel walls are also
  // represented analytically in resolveCollision below.

  /* ---------- elevator / hatch / door / fan animation state ---------- */
  let elevatorY = 0;
  let elevatorTargetY = 0;
  let elevatorVel = 0;
  let elevatorLevel = 0;
  let elapsed = 0;

  function levelToY(levelIndex) {
    if (typeof levelIndex === 'string') {
      const s = levelIndex.toLowerCase();
      if (s === 'surface' || s === 'top' || s === '3') return surfaceY;
      if (s === '2' || s === 'middle+1') return 28;
      if (s === '1' || s === 'middle') return 14;
      if (s === '0' || s === 'bottom') return 0;
      const sn = Number(levelIndex);
      if (isFinite(sn)) return levelToY(sn);
      return 0;
    }
    const n = Number(levelIndex);
    if (n === 0) return 0;
    if (n === 1) return 14;
    if (n === 2) return 28;
    if (n === 3) return surfaceY;
    return 0;
  }
  function callElevator(levelIndex) {
    elevatorTargetY = levelToY(levelIndex);
    const n = Number(levelIndex);
    if (isFinite(n)) elevatorLevel = clamp(Math.round(n), 0, 3);
    else elevatorLevel = 3;
  }
  function getElevatorY() { return elevatorY; }

  /* ---------- helper geometry predicates ---------- */
  function ringRadius(x, z) { return Math.hypot(x, z); }
  function inSideTunnel(x, y, z) {
    if (Math.abs(x) > SIDE_W * 0.5 || z < SHAFT_HALF || z > INNER_R) return false;
    for (let lv = 0; lv < 3; lv++) {
      const fy = LEVELS[lv];
      if (y >= fy - 0.6 && y <= fy + SIDE_H + 0.6) return true;
    }
    return false;
  }
  function entranceCorridor(x, z) {
    for (let i = 0; i < CARDINALS.length; i++) {
      const ang = CARDINALS[i];
      const dx = Math.cos(ang), dz = Math.sin(ang);
      const lx = -dz, lz = dx;
      const u = x * dx + z * dz;
      const v = x * lx + z * lz;
      if (u >= OUTER_R - 3.5 && u <= ENTRANCE_END + 2 && Math.abs(v) <= TUNNEL_W * 0.5 + 1.0) {
        return { index: i, u: u, v: v, ang: ang };
      }
    }
    return null;
  }
  function rampCorridor(x, z) {
    if (!rampEnabled) return null;
    const u = x * rampDirX + z * rampDirZ;
    const v = -x * rampDirZ + z * rampDirX;
    if (u >= OUTER_R - 4 && u <= OUTER_R + runLength + 27 && Math.abs(v) <= 9.5) {
      return { u: u, v: v };
    }
    return null;
  }
  function rampFloorYAtU(u) {
    const t = clamp((u - OUTER_R) / runLength, 0, 1);
    return 28.0 + t * rampRise;
  }
  function rampSlopeYAtU(u) {
    return 28.0 + ((u - OUTER_R) / runLength) * rampRise;
  }

  function isPointInTunnel(x, y, z) {
    x = Number(x) || 0; y = Number(y) || 0; z = Number(z) || 0;
    // Central shaft.
    if (Math.abs(x) <= SHAFT_HALF && Math.abs(z) <= SHAFT_HALF &&
        y >= -1.5 && y <= surfaceY + 9.5) return true;
    // Surface launch pad / apron.
    if (Math.abs(x) <= 18.2 && Math.abs(z) <= 18.2 &&
        y >= surfaceY - 0.7 && y <= surfaceY + 9.5) return true;
    // Ring loops.
    const r = ringRadius(x, z);
    if (r >= INNER_R - 0.4 && r <= OUTER_R + 0.4) {
      for (let lv = 0; lv < 3; lv++) {
        const fy = LEVELS[lv];
        if (y >= fy - 0.8 && y <= fy + TUNNEL_H + 0.8) return true;
      }
    }
    // Side tunnels.
    if (Math.abs(x) <= SIDE_W * 0.5 + 0.3 && z >= SHAFT_HALF - 0.2 && z <= INNER_R + 0.4) {
      for (let lv = 0; lv < 3; lv++) {
        const fy = LEVELS[lv];
        if (y >= fy - 0.8 && y <= fy + SIDE_H + 0.8) return true;
      }
    }
    // Level 1 cardinal entrances.
    const ec = entranceCorridor(x, z);
    if (ec && ec.u >= OUTER_R - 0.5 && ec.u <= ENTRANCE_END + 0.5 &&
        Math.abs(ec.v) <= TUNNEL_W * 0.5 + 0.3 && y >= -0.8 && y <= TUNNEL_H + 0.8) return true;
    // Sloped Level-3 exit ramp.
    const rc = rampCorridor(x, z);
    if (rc) {
      const u = rc.u;
      if (u >= OUTER_R - 0.1 && u <= OUTER_R + runLength) {
        const fy = rampSlopeYAtU(u);
        if (Math.abs(rc.v) <= TUNNEL_W * 0.5 + 0.3 && y >= fy - 0.8 && y <= fy + 8.5 + 0.9) return true;
      }
      // Surface portal bunker passage and apron.
      if (u >= OUTER_R + runLength && u <= OUTER_R + runLength + 26.5 &&
          Math.abs(rc.v) <= 9.0 && y >= rampSurfaceY - 0.8 && y <= rampSurfaceY + 9.8) return true;
    }
    return false;
  }

  function getCeilingHeightAt(x, y, z) {
    x = Number(x) || 0; y = Number(y) || 0; z = Number(z) || 0;
    const r = ringRadius(x, z);
    if (r >= INNER_R - 0.5 && r <= OUTER_R + 0.5) {
      for (let lv = 0; lv < 3; lv++) {
        const fy = LEVELS[lv];
        if (y >= fy - 0.8 && y <= fy + TUNNEL_H + 0.8) return fy + TUNNEL_H;
      }
    }
    if (Math.abs(x) <= 18.2 && Math.abs(z) <= 18.2 && y >= surfaceY - 0.7 && y <= surfaceY + 10) return surfaceY + 10;
    return null;
  }
  function isUnderground(posOrX, y, z) {
    let px, py, pz;
    if (typeof posOrX === 'object' && posOrX) {
      px = Number(posOrX.x) || 0; py = Number(posOrX.y) || 0; pz = Number(posOrX.z) || 0;
    } else {
      px = Number(posOrX) || 0; py = Number(y) || 0; pz = Number(z) || 0;
    }
    if (py >= surfaceY - 0.5) return false;
    return isPointInTunnel(px, py, pz) || (Math.abs(px) <= 18 && Math.abs(pz) <= 18) ||
      Math.hypot(px, pz) <= OUTER_R + 0.5;
  }

  function getFloorHeightAt(x, y, z) {
    x = Number(x) || 0; y = Number(y) || 0; z = Number(z) || 0;
    const r = ringRadius(x, z);
    // Elevator platform (use current platform height when the sample is near it).
    if (Math.abs(x) <= PLATFORM_SIZE * 0.5 + 0.1 && Math.abs(z) <= PLATFORM_SIZE * 0.5 + 0.1) {
      if (Math.abs(y - elevatorY) < 5.5) return elevatorY;
    }
    // Surface launch apron.
    if (Math.abs(x) <= 18.05 && Math.abs(z) <= 18.05 && y >= surfaceY - 4.0) return surfaceY;
    // Ramp and portal/apron (check before Level 3 ring to let the slope flow naturally).
    const rc = rampCorridor(x, z);
    if (rc) {
      const u = rc.u, v = Math.abs(rc.v);
      if (u >= OUTER_R - 0.1 && u <= OUTER_R + runLength) {
        const fy = rampSlopeYAtU(u);
        if (v <= TUNNEL_W * 0.5 + 0.35 && y >= fy - 2.5 && y <= fy + 10.0) return fy;
      }
      if (u > OUTER_R + runLength && u <= OUTER_R + runLength + 26.5 && v <= 8.35) {
        if (y >= rampSurfaceY - 2.5) return rampSurfaceY;
      }
    }
    // Ring loop levels.
    if (r >= INNER_R - 0.4 && r <= OUTER_R + 0.4) {
      for (let lv = 0; lv < 3; lv++) {
        const fy = LEVELS[lv];
        if (y >= fy - 2.0 && y <= fy + TUNNEL_H + 2.0) return fy;
      }
    }
    // Level 1 cardinal entrances.
    const ec = entranceCorridor(x, z);
    if (ec && ec.u >= OUTER_R - 0.1 && ec.u <= ENTRANCE_END + 1.0 &&
        Math.abs(ec.v) <= TUNNEL_W * 0.5 + 0.4 && y >= -2.0 && y <= 12.0) return 0;
    // Side tunnels.
    if (Math.abs(x) <= SIDE_W * 0.5 + 0.4 && z >= SHAFT_HALF && z <= INNER_R + 0.5) {
      for (let lv = 0; lv < 3; lv++) {
        const fy = LEVELS[lv];
        if (y >= fy - 2.0 && y <= fy + SIDE_H + 2.0) return fy;
      }
    }
    // Shaft landing rings / fallback level floor inside shaft.
    if (Math.abs(x) <= SHAFT_HALF + 0.3 && Math.abs(z) <= SHAFT_HALF + 0.3) {
      if (Math.abs(x) <= PLATFORM_SIZE * 0.5 && Math.abs(z) <= PLATFORM_SIZE * 0.5 &&
          Math.abs(y - elevatorY) < 5.5) return elevatorY;
      let best = null, bestD = Infinity;
      for (let lv = 0; lv < 3; lv++) {
        const fy = LEVELS[lv];
        if (y >= fy - 2.0 && y <= fy + SIDE_H + 2.0) {
          const d = Math.abs(y - fy);
          if (d < bestD) { bestD = d; best = fy; }
        }
      }
      if (best != null) return best;
      if (y >= surfaceY - 4.0) return surfaceY;
    }
    return null;
  }

  function resolveCollision(position, radius) {
    if (!position) return position;
    radius = Math.max(0, Number(radius == null ? 0.6 : radius));
    let x = Number(position.x) || 0, y = Number(position.y) || 0, z = Number(position.z) || 0;
    const r0 = Math.hypot(x, z);

    // Shaft walls (interior +-8) except while entering/leaving through the +Z side doorway.
    const inShaftBox = Math.abs(x) <= SHAFT_HALF + radius + 0.5 && Math.abs(z) <= SHAFT_HALF + radius + 0.5;
    const sideCorridor = z >= SHAFT_HALF - 0.4 && z <= INNER_R && Math.abs(x) <= SIDE_W * 0.5 + 0.6;
    if (inShaftBox && y >= -1.5 && y < surfaceY - 0.6 && !sideCorridor) {
      const lim = SHAFT_HALF - radius;
      if (lim > 0.2) {
        if (x > lim) x = lim; else if (x < -lim) x = -lim;
        if (z > lim) z = lim; else if (z < -lim) z = -lim;
      }
    }
    // Side-tunnel lateral walls.
    if (sideCorridor && y < surfaceY - 0.6) {
      const lim = SIDE_W * 0.5 - radius;
      if (lim > 0.2) {
        if (x > lim) x = lim; else if (x < -lim) x = -lim;
      }
    }
    // Level 1 entrance corridors.
    const ec = entranceCorridor(x, z);
    if (ec && y < 12 && ec.u > OUTER_R + 0.2) {
      const lim = TUNNEL_W * 0.5 - radius;
      if (lim > 0.2 && Math.abs(ec.v) > lim) {
        const ang = ec.ang;
        const dx = Math.cos(ang), dz = Math.sin(ang);
        const lx = -dz, lz = dx;
        const v = ec.v > 0 ? lim : -lim;
        x = dx * ec.u + lx * v;
        z = dz * ec.u + lz * v;
      }
    }
    // Level 3 ramp corridor lateral walls (and portal/apron access).
    if (y < surfaceY + 4.0) {
      const rc = rampCorridor(x, z);
      if (rc && rc.u > OUTER_R + 0.2) {
        let halfW = TUNNEL_W * 0.5;
        if (rc.u > OUTER_R + runLength) halfW = 8.0;
        const lim = halfW - radius;
        if (lim > 0.2 && Math.abs(rc.v) > lim) {
          const v = rc.v > 0 ? lim : -lim;
          x = rampDirX * rc.u - rampDirZ * v;
          z = rampDirZ * rc.u + rampDirX * v;
        }
      }
    }
    // Curved ring walls per level.
    for (let lv = 0; lv < 3; lv++) {
      const fy = LEVELS[lv];
      if (y < fy - 1.5 || y > fy + TUNNEL_H + 1.5) continue;
      const r = Math.hypot(x, z);
      if (r < INNER_R - 5.0 || r > OUTER_R + 5.0) continue;
      const ang = Math.atan2(z, x);
      const inSideOpening = Math.abs(x) <= SIDE_W * 0.5 + 0.4 && z > 5.0 && z < INNER_R + 1.0;
      let inOuterOpening = false;
      if (lv === 0) {
        for (let i = 0; i < CARDINALS.length; i++) {
          if (angleDist(ang, CARDINALS[i]) < outerOpenHalf + 0.025) { inOuterOpening = true; break; }
        }
      } else if (lv === 2 && rampEnabled) {
        if (angleDist(ang, rampAngleRad) < outerOpenHalf + 0.025) inOuterOpening = true;
      }
      if (!inSideOpening && r < INNER_R + radius) {
        const rr = INNER_R + radius;
        x = Math.cos(ang) * rr; z = Math.sin(ang) * rr;
      } else if (!inOuterOpening && r > OUTER_R - radius) {
        const rr = OUTER_R - radius;
        x = Math.cos(ang) * rr; z = Math.sin(ang) * rr;
      }
    }
    // AABB prop / wall colliders.
    for (let ci = 0; ci < colliders.length; ci++) {
      const b = colliders[ci];
      if (y < b.min.y - 1.2 || y > b.max.y + 1.2) continue;
      const minX = b.min.x - radius, maxX = b.max.x + radius;
      const minZ = b.min.z - radius, maxZ = b.max.z + radius;
      if (x <= minX || x >= maxX || z <= minZ || z >= maxZ) continue;
      const dL = x - minX, dR = maxX - x, dB = z - minZ, dT = maxZ - z;
      const m = Math.min(dL, dR, dB, dT);
      if (m === dL) x = minX;
      else if (m === dR) x = maxX;
      else if (m === dB) z = minZ;
      else z = maxZ;
    }
    position.x = x; position.z = z;
    return position;
  }

  /* ---------- update loop ---------- */
  function update(dt) {
    dt = clamp(Number(dt) || 0, 0, 0.2);
    elapsed += dt;
    // Freight elevator smooth motion.
    const dy = elevatorTargetY - elevatorY;
    if (Math.abs(dy) > 0.002) {
      const desiredVel = clamp(dy * 1.8, -7.5, 7.5);
      const accel = 5.5 * dt;
      elevatorVel += clamp(desiredVel - elevatorVel, -accel, accel);
      elevatorY += elevatorVel * dt;
      if (Math.abs(elevatorTargetY - elevatorY) < 0.003 && Math.abs(elevatorVel) < 0.05) {
        elevatorY = elevatorTargetY;
        elevatorVel = 0;
      }
    } else {
      elevatorY = elevatorTargetY;
      elevatorVel = 0;
    }
    elevatorGroup.position.y = elevatorY;

    // Hatch opens above y=29 and closes when the platform is lower.
    const hatchTarget = elevatorY > 29.0 ? 1 : 0;
    hatchOpen = damp(hatchOpen, hatchTarget, 3.6, dt);
    if (Math.abs(hatchOpen - hatchTarget) < 0.002) hatchOpen = hatchTarget;
    for (let i = 0; i < hatchPanels.length; i++) {
      const hp = hatchPanels[i];
      const side = hp.userData.side;
      hp.position.x = side * (3.51 + hatchOpen * 7.08);
    }
    group.userData.hatchOpen = hatchOpen;

    // Surface portal blast doors.
    portalOpen = damp(portalOpen, portalOpenTarget, 3.2, dt);
    if (Math.abs(portalOpen - portalOpenTarget) < 0.002) portalOpen = portalOpenTarget;
    for (let i = 0; i < portalDoors.length; i++) {
      const pd = portalDoors[i];
      pd.group.position.x = pd.side * (4.03 + portalOpen * 7.9);
    }
    group.userData.portalOpen = portalOpen;

    // Ventilation fan blades.
    for (let i = 0; i < fanMeshes.length; i++) {
      const fm = fanMeshes[i];
      fm.rotation.z += (fm.userData.spinSpeed || 5) * dt;
    }

    // Flashing warning beacons.
    for (let i = 0; i < beacons.length; i++) {
      const b = beacons[i];
      const blink = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(elapsed * b.speed + b.phase));
      b.mat.color.copy(b.baseColor || (b.baseColor = new THREE.Color(b.mat.color.getHex())));
      b.mat.color.multiplyScalar(0.35 + blink * 0.9);
    }

    for (let i = 0; i < dynamicUpdaters.length; i++) dynamicUpdaters[i](dt);
  }

  /* ---------- placement & initial state ---------- */
  const ox = Number(opts.x), oy = Number(opts.y), oz = Number(opts.z);
  if (isFinite(ox)) group.position.x = ox;
  if (isFinite(oy)) group.position.y = oy;
  if (isFinite(oz)) group.position.z = oz;
  if (isFinite(Number(opts.rotationY))) group.rotation.y = Number(opts.rotationY);
  if (opts.scale != null) {
    const sc = Number(opts.scale);
    if (isFinite(sc) && sc > 0) group.scale.setScalar(sc);
  }
  if (opts.parent && typeof opts.parent.add === 'function') opts.parent.add(group);
  else if (opts.scene && typeof opts.scene.add === 'function') opts.scene.add(group);

  applyNightMode();
  callElevator(0);
  update(0);
  portalOpen = 0;
  portalOpenTarget = 0;

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    const geoSet = new Set(ownedSharedGeos);
    const matSet = new Set(mats);
    const texSet = new Set(textures);
    group.traverse(function (o) {
      if (o.geometry) geoSet.add(o.geometry);
      const m = o.material;
      if (Array.isArray(m)) m.forEach(x => matSet.add(x));
      else if (m) matSet.add(m);
      if (o.isLight && typeof o.dispose === 'function') { try { o.dispose(); } catch (err) {} }
    });
    matSet.forEach(function (m) {
      if (m.map) texSet.add(m.map);
      if (m.emissiveMap) texSet.add(m.emissiveMap);
      if (typeof m.dispose === 'function') m.dispose();
    });
    texSet.forEach(function (t) { if (t && t.dispose) t.dispose(); });
    geoSet.forEach(function (g) { if (g && g.dispose) g.dispose(); });
    if (group.parent) group.parent.remove(group);
  }

  group.userData.missileCity = true;
  group.userData.rampEnabled = rampEnabled;
  group.userData.surfaceY = surfaceY;
  group.userData.rampSurfaceY = rampSurfaceY;
  group.userData.update = update;
  group.userData.callElevator = callElevator;
  group.userData.getFloorHeightAt = getFloorHeightAt;
  group.userData.isPointInTunnel = isPointInTunnel;
  group.userData.colliders = colliders;

  return {
    group: group,
    levelHeights: levelHeights,
    surfaceY: surfaceY,
    rampSurfaceY: rampSurfaceY,
    rampEnabled: rampEnabled,
    rampAngleRad: rampAngleRad,
    rampYaw: rampYaw,
    rampStartX: rampStartX,
    rampStartZ: rampStartZ,
    runLength: runLength,
    fanMeshes: fanMeshes,
    colliders: colliders,
    callElevator: callElevator,
    getElevatorY: getElevatorY,
    update: update,
    isPointInTunnel: isPointInTunnel,
    getFloorHeightAt: getFloorHeightAt,
    getCeilingHeightAt: getCeilingHeightAt,
    isUnderground: isUnderground,
    resolveCollision: resolveCollision,
    setSurfacePortalOpen: setSurfacePortalOpen,
    setNightMode: setNightMode,
    dispose: dispose
  };
}

export default createMissileCityStackedPSX;
