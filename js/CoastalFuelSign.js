/* CoastalFuelSign.js
 * 1998 PSX-style rooftop commercial sign reading "COASTAL FUEL".
 *
 * Reusable Three.js module. Origin (0, 0, 0) is the bottom center of the three
 * roof sleeper pads, so the sign sits flush on any flat roof surface.
 *
 * API:
 *   const sign = createCoastalFuelSign({ isNight: false });
 *   scene.add(sign);
 *   sign.mountOnBuilding(roofMeshOrBox, { x: 0, z: 0 }, rotationY);
 *   sign.setNightMode(isNight);
 *   sign.update(deltaTime, isNight);
 */
(function () {
  'use strict';

  const CC = (window.CC = window.CC || {});
  const THREE = window.THREE;
  if (!CC || !THREE) return;

const TEX_W = 512;
const TEX_H = 256;

// Cabinet matches the Lucky Stop roadside lightbox proportions so the same
// 2:1 backlit artwork fills the face without stretching.
const CAB_W = 10.2;
const CAB_H = 5.2;
const CAB_D = 0.65;
const CAB_BOTTOM = 2.7;
const CAB_CENTER_Y = CAB_BOTTOM + CAB_H * 0.5; // 5.3
const FACE_W = 9.6;
const FACE_H = 4.8;

const TRUSS_W = 9.6;
const TRUSS_D = 2.4;

const PAD_W = 0.45;
const PAD_H = 0.25;
const PAD_D = 2.8;
const PAD_XS = [-4.2, 0, 4.2];

let faceTexCache = null;
let steelTexCache = null;
let backTexCache = null;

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

function roundRectPath(g, x, y, w, h, r) {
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

function fitText(g, text, maxSize, maxWidth, family, weight) {
  let size = maxSize;
  do {
    g.font = (weight || '900') + ' ' + size + 'px ' + family;
    if (g.measureText(text).width <= maxWidth) break;
    size--;
  } while (size > 10);
  g.font = (weight || '900') + ' ' + size + 'px ' + family;
  return size;
}

/* ---------- 512 x 256 procedural sign face ---------- */
function createFaceTexture() {
  if (faceTexCache) return faceTexCache;
  const c = makeCanvas(TEX_W, TEX_H);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;

  // Deep weathered navy background.
  g.fillStyle = '#162638';
  g.fillRect(0, 0, TEX_W, TEX_H);
  let seed = 981273;
  const rnd = function () {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Subtle PSX dither / paint texture.
  for (let i = 0; i < 1100; i++) {
    const x = Math.floor(rnd() * TEX_W);
    const y = Math.floor(rnd() * TEX_H);
    const v = rnd();
    if (v < 0.34) g.fillStyle = 'rgba(9,19,31,0.26)';
    else if (v < 0.62) g.fillStyle = 'rgba(35,57,80,0.20)';
    else if (v < 0.82) g.fillStyle = 'rgba(52,78,101,0.12)';
    else g.fillStyle = 'rgba(130,144,152,0.07)';
    g.fillRect(x, y, 1 + (rnd() < 0.25 ? 1 : 0), 1 + (rnd() < 0.25 ? 1 : 0));
  }

  // Subtle rust and coastal grime creeping in from the edges/corners.
  for (let i = 0; i < 120; i++) {
    const edge = Math.floor(rnd() * 4);
    let x, y;
    if (edge === 0) { x = rnd() * TEX_W; y = rnd() * 18; }
    else if (edge === 1) { x = rnd() * TEX_W; y = TEX_H - rnd() * 18; }
    else if (edge === 2) { x = rnd() * 18; y = rnd() * TEX_H; }
    else { x = TEX_W - rnd() * 18; y = rnd() * TEX_H; }
    const r = 2 + rnd() * 7;
    g.fillStyle = rnd() < 0.45 ? 'rgba(104,69,43,0.17)' : 'rgba(7,13,20,0.18)';
    g.fillRect(Math.floor(x - r), Math.floor(y - r * 0.5), Math.ceil(r * 2), Math.ceil(r));
  }

  // Warm off-white rounded inner border stripe.
  g.save();
  roundRectPath(g, 15, 15, TEX_W - 30, TEX_H - 30, 20);
  g.strokeStyle = '#e6dec8';
  g.lineWidth = 6;
  g.stroke();
  roundRectPath(g, 22, 22, TEX_W - 44, TEX_H - 44, 15);
  g.strokeStyle = 'rgba(84,96,102,0.42)';
  g.lineWidth = 2;
  g.stroke();
  g.restore();

  // Three angled retro speed-lines on each side of FUEL, bending downward at
  // 45 degrees toward the bottom corners.
  g.save();
  g.strokeStyle = '#a8b2bd';
  g.lineWidth = 5;
  g.lineCap = 'butt';
  g.lineJoin = 'miter';
  const leftLines = [
    [[154, 148], [98, 148], [36, 210]],
    [[148, 170], [90, 170], [38, 222]],
    [[142, 192], [82, 192], [40, 234]]
  ];
  const drawLine = function (pts) {
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    g.lineTo(pts[1][0], pts[1][1]);
    g.lineTo(pts[2][0], pts[2][1]);
    g.stroke();
  };
  leftLines.forEach(function (pts) {
    drawLine(pts);
    drawLine(pts.map(function (p) { return [TEX_W - p[0], p[1]]; }));
  });
  g.restore();

  // Top line: bold blocky red COASTAL with a crisp white outline.
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  const topFamily = 'Impact, "Arial Black", "Arial Narrow", "DejaVu Sans Condensed", sans-serif';
  fitText(g, 'COASTAL', 98, 392, topFamily, '900');
  g.strokeStyle = '#f7f3e6';
  g.lineWidth = 10;
  g.strokeText('COASTAL', TEX_W * 0.5, 86);
  g.fillStyle = 'rgba(74,16,12,0.46)';
  g.fillText('COASTAL', TEX_W * 0.5 + 2, 88);
  g.fillStyle = '#c93628';
  g.fillText('COASTAL', TEX_W * 0.5, 86);
  g.restore();

  // Bottom line: glowing warm yellow-white FUEL.
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const fuelFamily = 'Impact, "Arial Black", "Arial Narrow", "DejaVu Sans Condensed", sans-serif';
  fitText(g, 'FUEL', 86, 205, fuelFamily, '900');
  g.shadowColor = 'rgba(255, 226, 146, 0.72)';
  g.shadowBlur = 10;
  g.fillStyle = '#fff3c4';
  g.fillText('FUEL', TEX_W * 0.5, 183);
  g.shadowBlur = 4;
  g.fillStyle = '#fffbe6';
  g.fillText('FUEL', TEX_W * 0.5, 183);
  g.restore();

  faceTexCache = canvasTexture(c, false);
  faceTexCache.name = 'coastalFuelSignFace';
  return faceTexCache;
}

/* ---------- weathered steel / rust texture ---------- */
function createSteelTexture() {
  if (steelTexCache) return steelTexCache;
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#3a3e42';
  g.fillRect(0, 0, 64, 64);
  let seed = 44019;
  for (let i = 0; i < 760; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % 64;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed % 64;
    const k = (seed >>> 11) % 12;
    if (k === 0) g.fillStyle = 'rgba(118,74,44,0.46)';       // rust
    else if (k === 1) g.fillStyle = 'rgba(143,91,51,0.34)';  // lighter rust
    else if (k < 4) g.fillStyle = 'rgba(20,23,25,0.44)';     // grime
    else if (k < 7) g.fillStyle = 'rgba(85,92,97,0.30)';     // worn steel
    else g.fillStyle = 'rgba(48,53,57,0.34)';
    g.fillRect(x, y, 1, 1 + (k & 1));
  }
  // Vertical grime streaking on the posts/struts.
  g.fillStyle = 'rgba(15,18,20,0.32)';
  g.fillRect(10, 4, 1, 21);
  g.fillRect(28, 20, 1, 26);
  g.fillRect(45, 9, 1, 18);
  g.fillRect(55, 36, 2, 17);
  steelTexCache = canvasTexture(c, true);
  steelTexCache.name = 'coastalFuelWeatheredSteel';
  return steelTexCache;
}

/* ---------- corrugated dark back-panel sheet metal ---------- */
function createBackTexture() {
  if (backTexCache) return backTexCache;
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#2b2f33';
  g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const rib = x % 8;
      if (rib === 0) g.fillStyle = 'rgba(10,12,14,0.50)';
      else if (rib === 1) g.fillStyle = 'rgba(66,73,78,0.34)';
      else if (rib === 6) g.fillStyle = 'rgba(23,26,29,0.32)';
      else if (rib === 7) g.fillStyle = 'rgba(54,60,64,0.22)';
      else continue;
      g.fillRect(x, y, 1, 1);
    }
  }
  let seed = 66171;
  for (let i = 0; i < 180; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % 64;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed % 64;
    g.fillStyle = (i % 5 === 0) ? 'rgba(113,73,46,0.25)' : 'rgba(13,15,17,0.24)';
    g.fillRect(x, y, 1, 1);
  }
  backTexCache = canvasTexture(c, true);
  backTexCache.repeat.set(5, 1);
  backTexCache.name = 'coastalFuelCorrugatedBack';
  return backTexCache;
}

function addBox(parent, name, w, h, d, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x || 0, y || 0, z || 0);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = name || '';
  parent.add(mesh);
  return mesh;
}

function addBeam(parent, name, ax, ay, az, bx, by, bz, thickness, material) {
  const a = new THREE.Vector3(ax, ay, az);
  const b = new THREE.Vector3(bx, by, bz);
  const dir = b.clone().sub(a);
  const len = dir.length();
  if (len < 0.001) return null;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(thickness, len, thickness), material);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  dir.normalize();
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = name || '';
  parent.add(mesh);
  return mesh;
}

function buildCoastalFuelSign() {
  const group = new THREE.Group();
  group.name = 'CoastalFuelRoofSign';

  const steelMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    map: createSteelTexture(),
    flatShading: true
  });
  steelMat.name = 'coastalFuelWeatheredSteel';

  const cabinetMetalMat = new THREE.MeshLambertMaterial({
    color: 0x484c50,
    flatShading: true
  });
  cabinetMetalMat.name = 'coastalFuelCabinetMetal';

  const bezelMat = new THREE.MeshLambertMaterial({
    color: 0x484c50,
    flatShading: true
  });
  bezelMat.name = 'coastalFuelBezelFrame';

  // Same backlit Lucky Stop artwork + material as the large roadside pylon
  // sign, so the store rooftop sign matches it from both sides.
  const faceMat = (CC.createLuckyStopFaceMaterial
    ? CC.createLuckyStopFaceMaterial()
    : new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createFaceTexture(),
      emissiveMap: createFaceTexture(),
      emissive: new THREE.Color(0xd8f5ff),
      emissiveIntensity: 0.25,
      roughness: 0.42,
      metalness: 0.05
    }));
  faceMat.name = 'luckyStopBacklitFace';

  /* ---------- roof sleeper pads + steel truss ---------- */
  PAD_XS.forEach(function (x, i) {
    const pad = addBox(group, 'CoastalFuelSleeperPad_' + i,
      PAD_W, PAD_H, PAD_D, steelMat, x, PAD_H * 0.5, 0);
    pad.userData.basePad = true;
  });

  const postZ = TRUSS_D * 0.5 - 0.15; // front and rear lines of posts
  const postBottom = 0.1;
  const postTop = CAB_BOTTOM;
  const postH = postTop - postBottom;
  const postCY = (postTop + postBottom) * 0.5;

  PAD_XS.forEach(function (x, i) {
    [postZ, -postZ].forEach(function (z, side) {
      addBox(group, 'CoastalFuelTrussPost_' + i + '_' + side,
        0.18, postH, 0.18, steelMat, x, postCY, z);
    });
    // Top cross beam tying the front/rear posts into a rigid saddle.
    addBox(group, 'CoastalFuelTopCrossbeam_' + i,
      0.16, 0.16, TRUSS_D, steelMat, x, 2.58, 0);
  });

  // Longitudinal top and lower chords give the truss its 9.6 m frame width.
  [postZ, -postZ].forEach(function (z, side) {
    addBox(group, 'CoastalFuelTopChord_' + side,
      TRUSS_W, 0.16, 0.14, steelMat, 0, 2.6, z);
    addBox(group, 'CoastalFuelLowerChord_' + side,
      TRUSS_W, 0.12, 0.12, steelMat, 0, 0.38, z);
  });

  // Front X-bracing across both bays.
  const bottomY = 0.42;
  const topY = 2.46;
  [-4.2, 0].forEach(function (x0, bay) {
    const x1 = x0 + 4.2;
    addBeam(group, 'CoastalFuelFrontX_' + bay + 'A',
      x0, bottomY, postZ, x1, topY, postZ, 0.11, steelMat);
    addBeam(group, 'CoastalFuelFrontX_' + bay + 'B',
      x0, topY, postZ, x1, bottomY, postZ, 0.11, steelMat);
  });

  // Side X-bracing between the front and rear posts.
  [-4.2, 4.2].forEach(function (x, side) {
    addBeam(group, 'CoastalFuelSideX_' + side + 'A',
      x, bottomY, postZ, x, topY, -postZ, 0.11, steelMat);
    addBeam(group, 'CoastalFuelSideX_' + side + 'B',
      x, bottomY, -postZ, x, topY, postZ, 0.11, steelMat);
  });

  // Angled rear A-frame support struts (0.14 m thick) bracing the cabinet.
  PAD_XS.forEach(function (x, i) {
    addBeam(group, 'CoastalFuelRearAFrame_' + i,
      x, 0.25, -TRUSS_D * 0.5 - 0.02,
      x, 2.66, -CAB_D * 0.5 + 0.05, 0.14, steelMat);
  });

  /* ---------- sign cabinet ---------- */
  const cabinet = addBox(group, 'CoastalFuelCabinet',
    CAB_W, CAB_H, CAB_D, cabinetMetalMat,
    0, CAB_CENTER_Y, 0);

  // Outer metal bezel frames with a slight recessed lip on both faces.
  const bezelZ = CAB_D * 0.5 + 0.025;
  const bezelDepth = 0.05;
  [1, -1].forEach(function (side) {
    const z = side * bezelZ;
    addBox(group, 'CoastalFuelBezelTop_' + side, CAB_W, 0.18, bezelDepth, bezelMat,
      0, CAB_CENTER_Y + CAB_H * 0.5 - 0.09, z);
    addBox(group, 'CoastalFuelBezelBottom_' + side, CAB_W, 0.18, bezelDepth, bezelMat,
      0, CAB_CENTER_Y - CAB_H * 0.5 + 0.09, z);
    addBox(group, 'CoastalFuelBezelLeft_' + side, 0.18, CAB_H, bezelDepth, bezelMat,
      -CAB_W * 0.5 + 0.09, CAB_CENTER_Y, z);
    addBox(group, 'CoastalFuelBezelRight_' + side, 0.18, CAB_H, bezelDepth, bezelMat,
      CAB_W * 0.5 - 0.09, CAB_CENTER_Y, z);
  });

  // Recessed, backlit Lucky Stop faces on both the front and the rear so the
  // sign reads clearly from the road whichever side is visible.
  let faceFront = null, faceBack = null;
  const faceGeo = new THREE.PlaneGeometry(FACE_W, FACE_H);
  [1, -1].forEach(function (side) {
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.name = side > 0 ? 'CoastalFuelFaceFront' : 'CoastalFuelFaceBack';
    face.position.set(0, CAB_CENTER_Y, side * (CAB_D * 0.5 + 0.012));
    face.rotation.y = side > 0 ? 0 : Math.PI;
    face.castShadow = false;
    face.receiveShadow = false;
    group.add(face);
    if (side > 0) faceFront = face; else faceBack = face;
  });

  /* ---------- warm night glow light ---------- */
  const pointLight = new THREE.PointLight(0xcfe8ff, 1.6, 18);
  pointLight.name = 'CoastalFuelPointLight';
  pointLight.position.set(0, CAB_CENTER_Y, 1.4);
  pointLight.castShadow = false;
  pointLight.visible = false;
  pointLight.intensity = 0;
  group.add(pointLight);

  /* ---------- day / night backlighting (matches the Lucky Stop pylon) ---------- */
  let night = false;
  let nightApplied = false;

  function applyFaceEmissive() {
    faceMat.emissive.setHex(0xd8f5ff);
    faceMat.emissiveIntensity = night ? 1.2 : 0.25;
  }

  function setNightMode(isNight) {
    const n = !!isNight;
    if (nightApplied && n === night) return night;
    night = n;
    nightApplied = true;
    pointLight.visible = night;
    pointLight.intensity = night ? 1.6 : 0;
    group.userData.isNight = night;
    applyFaceEmissive();
    return night;
  }

  function update(dt, isNight) {
    if (typeof isNight === 'boolean' && isNight !== night) setNightMode(isNight);
  }

  function mountOnBuilding(buildingBoxOrMesh, offset = {}, rotationY = 0) {
    const box = new THREE.Box3();
    if (buildingBoxOrMesh && buildingBoxOrMesh.isBox3) {
      box.copy(buildingBoxOrMesh);
    } else if (buildingBoxOrMesh) {
      if (buildingBoxOrMesh.updateWorldMatrix) buildingBoxOrMesh.updateWorldMatrix(true, true);
      box.setFromObject(buildingBoxOrMesh);
    }
    if (box.isEmpty()) return group;
    const center = box.getCenter(new THREE.Vector3());
    const ox = Number(offset && offset.x) || 0;
    const oz = Number(offset && offset.z) || 0;
    group.position.set(center.x + ox, box.max.y, center.z + oz);
    group.rotation.y = isFinite(Number(rotationY)) ? Number(rotationY) : 0;
    group.updateMatrixWorld(true);
    return group;
  }

  group.mountOnBuilding = mountOnBuilding;
  group.setNightMode = setNightMode;
  group.update = update;
  group.userData.isNight = false;
  group.userData.faceMat = faceMat;
  group.userData.pointLight = pointLight;
  group.userData.mountOnBuilding = mountOnBuilding;
  group.userData.setNightMode = setNightMode;
  group.userData.update = update;
  group.userData.info = {
    width: CAB_W,
    cabinetHeight: CAB_H,
    cabinetDepth: CAB_D,
    totalHeight: CAB_BOTTOM + CAB_H,
    trussWidth: TRUSS_W,
    trussHeight: CAB_BOTTOM,
    trussDepth: TRUSS_D,
    face: faceFront,
    faceBack: faceBack,
    faces: [faceFront, faceBack],
    cabinet: cabinet,
    pointLight: pointLight,
    faceMat: faceMat
  };

  group.userData.batchableRoot = true;
  group.traverse(function (o) {
    if (!o.userData) o.userData = {};
    o.userData.coastalFuelSign = true;
  });

  // Default day state; caller can pass isNight: true.
  setNightMode(false);

  return group;
}

function disposeSignResources() {
  [faceTexCache, steelTexCache, backTexCache].forEach(function (t) {
    if (t && t.dispose) t.dispose();
  });
  faceTexCache = null;
  steelTexCache = null;
  backTexCache = null;
}

function createCoastalFuelSign(options = {}) {
  const opts = options || {};
  const group = buildCoastalFuelSign();

  if (opts.name) group.name = String(opts.name);
  const x = Number(opts.x);
  const y = Number(opts.y);
  const z = Number(opts.z);
  if (isFinite(x)) group.position.x = x;
  if (isFinite(y)) group.position.y = y;
  if (isFinite(z)) group.position.z = z;
  if (isFinite(Number(opts.rotationY))) group.rotation.y = Number(opts.rotationY);
  if (opts.isNight === true) group.setNightMode(true);

  if (opts.parent && typeof opts.parent.add === 'function') opts.parent.add(group);
  else if (opts.scene && typeof opts.scene.add === 'function') opts.scene.add(group);
  return group;
}

createCoastalFuelSign.DisposeResources = disposeSignResources;
createCoastalFuelSign.CABINET_WIDTH = CAB_W;
createCoastalFuelSign.CABINET_HEIGHT = CAB_H;
createCoastalFuelSign.CABINET_DEPTH = CAB_D;
createCoastalFuelSign.TRUSS_WIDTH = TRUSS_W;
createCoastalFuelSign.TRUSS_DEPTH = TRUSS_D;

CC.createCoastalFuelSign = createCoastalFuelSign;
window.createCoastalFuelSign = createCoastalFuelSign;
})();
