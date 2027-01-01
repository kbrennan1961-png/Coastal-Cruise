/* HarborMarinaSign.js
 * Self-contained low-poly 1998 PSX-style lighted HARBOR MARINA sign.
 * Standard "three" import only.
 */
import * as THREE from 'three';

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
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

function fitCanvasFont(g, text, maxW, maxSize, family) {
  let size = maxSize;
  while (size > 10) {
    g.font = '900 ' + size + 'px ' + family;
    if (g.measureText(text).width <= maxW) break;
    size--;
  }
  g.font = '900 ' + size + 'px ' + family;
  return size;
}

function createSignFaceTexture() {
  const W = 512, H = 256;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;

  // Weathered navy-blue horizontal planks.
  g.fillStyle = '#1f3a52';
  g.fillRect(0, 0, W, H);
  let seed = 1947;
  const plankTones = ['#1f3a52', '#24435e', '#284966', '#2b4c6b'];
  for (let i = 0; i < 16; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y0 = i * 16;
    g.fillStyle = plankTones[seed % plankTones.length];
    g.fillRect(0, y0, W, 16);
    g.fillStyle = 'rgba(10,24,38,0.45)';
    g.fillRect(0, y0 + 15, W, 1);
  }
  // Staggered vertical plank butt joints.
  g.fillStyle = 'rgba(10,23,36,0.65)';
  for (let row = 0; row < 16; row++) {
    const x = (row % 2 ? 120 : 370);
    seed = (seed * 1664525 + 1013904223) >>> 0;
    g.fillRect(x + (seed % 70), row * 16, 1, 16);
  }
  // Pixel grain / salt wear.
  for (let i = 0; i < 1800; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % W;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed % H;
    const t = (seed >>> 8) % 10;
    if (t < 4) g.fillStyle = 'rgba(9,23,36,0.28)';
    else if (t < 7) g.fillStyle = 'rgba(72,108,133,0.22)';
    else g.fillStyle = 'rgba(151,157,147,0.14)';
    g.fillRect(x, y, 1 + (t % 2), 1);
  }
  // Rust and salt streaks running down the planks.
  for (let i = 0; i < 34; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % W;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y0 = 24 + (seed % 130);
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const len = 35 + (seed % 110);
    const rust = (i % 3) !== 0;
    g.fillStyle = rust ? 'rgba(118,73,45,0.20)' : 'rgba(196,199,188,0.18)';
    g.fillRect(x, y0, 1 + (i % 2), len);
  }
  // Thin dark navy inner pinstripe.
  g.strokeStyle = '#12263a';
  g.lineWidth = 5;
  g.strokeRect(9, 9, W - 18, H - 18);
  g.strokeStyle = 'rgba(196,179,126,0.35)';
  g.lineWidth = 1;
  g.strokeRect(14, 14, W - 28, H - 28);

  // Distressed cream/gold serif lettering.
  const serif = 'Georgia, "DejaVu Serif", "Times New Roman", serif';
  function lettering(text, cx, cy, maxW, maxSize) {
    fitCanvasFont(g, text, maxW, maxSize, serif);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(10,22,34,0.85)';
    g.fillText(text, cx + 3, cy + 3);
    g.fillStyle = '#e5d39a';
    g.fillText(text, cx, cy);
    // Worn paint chips over the letters.
    seed = (seed * 1664525 + 1013904223) >>> 0;
    for (let i = 0; i < 90; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const x = cx + ((seed % 1000) / 1000 - 0.5) * maxW * 1.05;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const y = cy + ((seed % 1000) / 1000 - 0.5) * 74;
      g.fillStyle = 'rgba(20,42,62,0.55)';
      g.fillRect(x, y, 1 + (i % 3), 1);
    }
  }
  lettering('HARBOR', 256, 101, 400, 80);
  lettering('MARINA', 256, 181, 400, 82);

  return canvasTexture(c, false);
}

function createWoodTexture() {
  const c = makeCanvas(256, 256);
  const g = c.getContext('2d');
  g.fillStyle = '#786347';
  g.fillRect(0, 0, 256, 256);
  let seed = 7719;
  for (let i = 0; i < 2400; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed & 255;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed & 255;
    const k = (seed >>> 8) % 9;
    if (k < 3) g.fillStyle = 'rgba(43,33,23,0.46)';
    else if (k < 5) g.fillStyle = 'rgba(125,113,92,0.35)';
    else if (k === 5) g.fillStyle = 'rgba(86,94,88,0.30)';
    else g.fillStyle = 'rgba(97,78,56,0.30)';
    g.fillRect(x, y, 1, 2 + (k % 6));
  }
  // Long vertical grain cracks.
  g.fillStyle = 'rgba(41,31,22,0.58)';
  [17, 58, 103, 147, 197, 231].forEach(function (x) {
    g.fillRect(x, 0, 1, 256);
    g.fillRect(x + 2, 42, 1, 116);
  });
  g.fillStyle = 'rgba(157,142,114,0.34)';
  [33, 81, 129, 174, 216].forEach(function (x) { g.fillRect(x, 0, 1, 256); });
  // Knots.
  g.strokeStyle = 'rgba(42,31,21,0.7)';
  g.lineWidth = 2;
  [[86, 73, 8], [184, 169, 10], [128, 224, 6]].forEach(function (k) {
    g.beginPath();
    g.arc(k[0], k[1], k[2], 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#4b3926';
    g.fillRect(k[0] - 2, k[1] - 2, 4, 4);
  });
  return canvasTexture(c, true);
}

function createTrimTexture() {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  g.fillStyle = '#d8d2c5';
  g.fillRect(0, 0, 128, 128);
  let seed = 4127;
  for (let i = 0; i < 900; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed & 127;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed & 127;
    const k = (seed >>> 8) % 7;
    if (k < 3) g.fillStyle = 'rgba(116,109,96,0.34)';
    else if (k < 5) g.fillStyle = 'rgba(236,231,216,0.35)';
    else g.fillStyle = 'rgba(74,89,86,0.20)';
    g.fillRect(x, y, 1 + (k % 2), 1);
  }
  g.fillStyle = 'rgba(112,104,91,0.28)';
  for (let y = 19; y < 128; y += 37) g.fillRect(0, y, 128, 1);
  return canvasTexture(c, true);
}

function createEndGrainTexture() {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  g.fillStyle = '#9a825c';
  g.fillRect(0, 0, 128, 128);
  // Concentric growth rings.
  for (let r = 56; r > 2; r -= 5) {
    g.strokeStyle = (r % 10 === 1) ? 'rgba(83,63,40,0.68)' : 'rgba(123,101,71,0.55)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(64 + Math.sin(r) * 2, 64 + Math.cos(r * 0.7) * 2, r, 0, Math.PI * 2);
    g.stroke();
  }
  g.fillStyle = '#4f3b27';
  g.beginPath();
  g.arc(65, 63, 5, 0, Math.PI * 2);
  g.fill();
  // Radial checks / cracks.
  g.strokeStyle = 'rgba(54,40,26,0.72)';
  g.lineWidth = 2;
  [[64, 63, 12, 10], [65, 63, 114, 86], [64, 63, 22, 96], [65, 63, 104, 30]].forEach(function (l) {
    g.beginPath();
    g.moveTo(l[0], l[1]);
    g.lineTo(l[2], l[3]);
    g.stroke();
  });
  return canvasTexture(c, false);
}

function createRopeTexture() {
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#a48a61';
  g.fillRect(0, 0, 64, 64);
  // Diagonal twisted-rope strands.
  for (let i = -64; i < 128; i += 8) {
    g.strokeStyle = '#76603f';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 40, 64);
    g.stroke();
    g.strokeStyle = '#c2a77b';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(i + 3, 0);
    g.lineTo(i + 43, 64);
    g.stroke();
  }
  let seed = 9131;
  for (let i = 0; i < 190; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    g.fillStyle = 'rgba(68,52,34,0.35)';
    g.fillRect(seed & 63, (seed >>> 8) & 63, 1, 1);
  }
  return canvasTexture(c, true);
}

function createConeTexture() {
  const c = makeCanvas(32, 64);
  const g = c.getContext('2d');
  g.clearRect(0, 0, 32, 64);
  const grad = g.createLinearGradient(0, 64, 0, 0);
  grad.addColorStop(0, 'rgba(255,224,160,0.62)');
  grad.addColorStop(0.55, 'rgba(255,208,126,0.24)');
  grad.addColorStop(1, 'rgba(255,196,104,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 64);
  return canvasTexture(c, false);
}

function boardShape(d) {
  const sx = (3.25 - d) / 3.25;
  const sy = (1.8 - d) / 1.8;
  const yc = 6.8;
  function X(v) { return v * sx; }
  function Y(v) { return yc + (v - yc) * sy; }
  const s = new THREE.Shape();
  s.moveTo(X(-3.25), Y(5.0));
  s.lineTo(X(3.25), Y(5.0));
  s.lineTo(X(3.25), Y(7.0));
  s.lineTo(X(2.85), Y(7.0));
  s.lineTo(X(2.85), Y(7.30));
  s.lineTo(X(2.55), Y(7.30));
  s.quadraticCurveTo(X(1.85), Y(8.35), X(0), Y(8.60));
  s.quadraticCurveTo(X(-1.85), Y(8.35), X(-2.55), Y(7.30));
  s.lineTo(X(-2.85), Y(7.30));
  s.lineTo(X(-2.85), Y(7.0));
  s.lineTo(X(-3.25), Y(7.0));
  s.lineTo(X(-3.25), Y(5.0));
  return s;
}

function faceShapeGeometry(d) {
  const geo = new THREE.ShapeGeometry(boardShape(d), 6);
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const w = Math.max(0.001, bb.max.x - bb.min.x);
  const h = Math.max(0.001, bb.max.y - bb.min.y);
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) - bb.min.x) / w, (pos.getY(i) - bb.min.y) / h);
  }
  uv.needsUpdate = true;
  return geo;
}

export function createHarborMarinaSign(options = {}) {
  const group = new THREE.Group();
  group.name = options.name || 'HarborMarinaSign';

  const signTex = createSignFaceTexture();
  const woodTex = createWoodTexture();
  woodTex.repeat.set(1, 2.4);
  const trimTex = createTrimTexture();
  trimTex.repeat.set(0.5, 0.5);
  const endGrainTex = createEndGrainTexture();
  const ropeTex = createRopeTexture();
  ropeTex.repeat.set(2, 1);
  const coneTex = createConeTexture();

  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex, color: 0xffffff, roughness: 0.9, metalness: 0.04,
    flatShading: true, vertexColors: true
  });
  woodMat.name = 'harborMarinaWeatheredPiling';
  const woodPlainMat = new THREE.MeshStandardMaterial({
    map: woodTex, color: 0xffffff, roughness: 0.9, metalness: 0.04,
    flatShading: true
  });
  woodPlainMat.name = 'harborMarinaWeatheredTimber';
  const endGrainMat = new THREE.MeshStandardMaterial({
    map: endGrainTex, color: 0xffffff, roughness: 0.92, metalness: 0.02,
    flatShading: true
  });
  endGrainMat.name = 'harborMarinaEndGrain';
  const trimMat = new THREE.MeshStandardMaterial({
    map: trimTex, color: 0xffffff, roughness: 0.88, metalness: 0.03,
    flatShading: true
  });
  trimMat.name = 'harborMarinaCreamTrim';
  const pinstripeMat = new THREE.MeshStandardMaterial({
    color: 0x14283b, roughness: 0.84, metalness: 0.05, flatShading: true
  });
  pinstripeMat.name = 'harborMarinaNavyPinstripe';
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissiveMap: signTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0,
    roughness: 0.84,
    metalness: 0.05,
    flatShading: true
  });
  signMat.name = 'harborMarinaPlankFace';
  const ropeMat = new THREE.MeshStandardMaterial({
    map: ropeTex, color: 0xffffff, roughness: 0.95, metalness: 0.01,
    flatShading: true
  });
  ropeMat.name = 'harborMarinaRope';
  const wheelWoodMat = new THREE.MeshStandardMaterial({
    map: woodTex, color: 0xb59b72, roughness: 0.86, metalness: 0.04,
    flatShading: true
  });
  wheelWoodMat.name = 'harborMarinaWheelWood';
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb58a3a, roughness: 0.42, metalness: 0.68, flatShading: true
  });
  brassMat.name = 'harborMarinaBrass';
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x9aa3a8, roughness: 0.42, metalness: 0.72, flatShading: true
  });
  ironMat.name = 'harborMarinaAnchorIron';
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xffdf9e,
    emissive: new THREE.Color(0xffd280),
    emissiveIntensity: 0,
    roughness: 0.4,
    metalness: 0.08,
    flatShading: true
  });
  lensMat.name = 'harborMarinaWarmLens';
  const coneMat = new THREE.MeshBasicMaterial({
    map: coneTex,
    color: 0xffd280,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false
  });
  coneMat.name = 'harborMarinaLightCone';

  const POST_X = 2.2;
  const POST_R = 0.26;
  const POST_H = 9.2;
  const POST_Z = -0.36;

  /* ---------- tall 10-sided timber pilings with vertex darkening ---------- */
  const postGeos = [];
  const postMeshes = [];
  [-POST_X, POST_X].forEach(function (px, idx) {
    const geo = new THREE.CylinderGeometry(0.25, 0.29, POST_H, 10, 7, false);
    geo.translate(0, POST_H * 0.5, 0);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      let shade = 1.0;
      // Grime near the water/ground base.
      if (y < 1.5) shade *= 0.48 + 0.52 * (y / 1.5);
      // Darken at rope joints and just under the board.
      [4.40, 7.58].forEach(function (jy) {
        const d = Math.abs(y - jy);
        if (d < 0.42) shade *= 0.70 + 0.30 * (d / 0.42);
      });
      if (y > 8.8) shade *= 0.82;
      colors[i * 3] = shade * 0.95;
      colors[i * 3 + 1] = shade * 0.92;
      colors[i * 3 + 2] = shade * 0.86;
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    postGeos.push(geo);
    const post = new THREE.Mesh(geo, woodMat);
    post.position.set(px, 0, POST_Z);
    post.castShadow = true;
    post.receiveShadow = true;
    post.name = idx === 0 ? 'HarborMarinaPilingLeft' : 'HarborMarinaPilingRight';
    post.userData.dynamic = true;
    group.add(post);
    postMeshes.push(post);

    // Slightly beveled timber cap with end-grain texture on its top face.
    const capGeo = new THREE.CylinderGeometry(0.24, 0.30, 0.12, 10, 1, false);
    const cap = new THREE.Mesh(capGeo, [woodPlainMat, endGrainMat, endGrainMat]);
    cap.position.set(px, POST_H + 0.01, POST_Z);
    cap.castShadow = true;
    cap.name = 'HarborMarinaPilingCap';
    group.add(cap);

    // Chunky rope lashings below the signboard and near the upper corners.
    [4.30, 4.44, 7.50, 7.64].forEach(function (ry, ri) {
      const ropeGeo = new THREE.TorusGeometry(POST_R + 0.055, 0.055, 5, 10);
      const rope = new THREE.Mesh(ropeGeo, ropeMat);
      rope.rotation.x = Math.PI / 2;
      rope.rotation.y = ri * 0.28;
      rope.rotation.z = (ri % 2 ? 1 : -1) * 0.06;
      rope.position.set(px, ry, POST_Z);
      rope.castShadow = true;
      rope.name = 'HarborMarinaRopeLashing';
      group.add(rope);
    });
  });

  /* ---------- shaped/arched signboard silhouette ---------- */
  const outerShape = boardShape(0);
  const boardGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: 0.22, bevelEnabled: false, steps: 1, curveSegments: 6
  });
  boardGeo.translate(0, 0, -0.11);
  const board = new THREE.Mesh(boardGeo, trimMat);
  board.name = 'HarborMarinaBoardTrim';
  board.castShadow = true;
  board.receiveShadow = true;
  group.add(board);

  const pinstripeGeo = faceShapeGeometry(0.14);
  const faceGeo = faceShapeGeometry(0.20);
  function addBoardFaces() {
    const frontPin = new THREE.Mesh(pinstripeGeo, pinstripeMat);
    frontPin.position.z = 0.112;
    frontPin.name = 'HarborMarinaPinstripeFront';
    group.add(frontPin);
    const backPin = new THREE.Mesh(pinstripeGeo, pinstripeMat);
    backPin.position.z = -0.112;
    backPin.rotation.y = Math.PI;
    backPin.name = 'HarborMarinaPinstripeBack';
    group.add(backPin);
    const frontFace = new THREE.Mesh(faceGeo, signMat);
    frontFace.position.z = 0.115;
    frontFace.name = 'HarborMarinaSignFaceFront';
    group.add(frontFace);
    const backFace = new THREE.Mesh(faceGeo, signMat);
    backFace.position.z = -0.115;
    backFace.rotation.y = Math.PI;
    backFace.name = 'HarborMarinaSignFaceBack';
    group.add(backFace);
  }
  addBoardFaces();

  /* ---------- 3D ship's wheel centered in the upper arch ---------- */
  function buildShipWheel() {
    const w = new THREE.Group();
    w.name = 'HarborMarinaShipsWheel';
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.055, 5, 12), wheelWoodMat);
    w.add(rim);
    for (let i = 0; i < 8; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.065, 1.04, 0.065), wheelWoodMat);
      spoke.rotation.z = i * Math.PI / 4;
      spoke.castShadow = true;
      w.add(spoke);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.14, 8), brassMat);
    hub.rotation.x = Math.PI / 2;
    w.add(hub);
    return w;
  }
  const wheelFront = buildShipWheel();
  wheelFront.position.set(0, 8.02, 0.155);
  group.add(wheelFront);
  const wheelBack = buildShipWheel();
  wheelBack.position.set(0, 8.02, -0.155);
  wheelBack.rotation.y = Math.PI;
  group.add(wheelBack);

  /* ---------- chunky low-poly anchor below MARINA ---------- */
  function buildAnchor() {
    const a = new THREE.Group();
    a.name = 'HarborMarinaAnchor';
    const shank = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.58, 0.075), ironMat);
    shank.position.y = 0.02;
    a.add(shank);
    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.07, 0.07), ironMat);
    crossbar.position.y = 0.18;
    a.add(crossbar);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.028, 5, 8), ironMat);
    ring.position.y = 0.35;
    a.add(ring);
    const arms = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.05, 5, 9, Math.PI), ironMat);
    arms.rotation.z = Math.PI;
    arms.position.y = 0.03;
    a.add(arms);
    [-1, 1].forEach(function (side) {
      const fluke = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.17, 0.065), ironMat);
      fluke.position.set(side * 0.265, 0.055, 0);
      fluke.rotation.z = side * -0.55;
      a.add(fluke);
    });
    a.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
    return a;
  }
  const anchorFront = buildAnchor();
  anchorFront.position.set(0, 5.55, 0.155);
  group.add(anchorFront);
  const anchorBack = buildAnchor();
  anchorBack.position.set(0, 5.55, -0.155);
  anchorBack.rotation.y = Math.PI;
  group.add(anchorBack);

  /* ---------- twisted rope trim along stepped upper shoulders ---------- */
  function addRopeTrim(side, zSide) {
    const z = 0.145 * zSide;
    const pts = [
      new THREE.Vector3(side * 3.14, 7.08, z),
      new THREE.Vector3(side * 2.86, 7.27, z + 0.01 * zSide),
      new THREE.Vector3(side * 2.64, 7.22, z + 0.018 * zSide),
      new THREE.Vector3(side * 2.34, 7.48, z + 0.015 * zSide),
      new THREE.Vector3(side * 1.92, 7.76, z),
      new THREE.Vector3(side * 1.48, 8.02, z - 0.008 * zSide)
    ];
    if (side < 0) pts.reverse();
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 9, 0.055, 5, false);
    const mesh = new THREE.Mesh(geo, ropeMat);
    mesh.name = 'HarborMarinaRopeTrim';
    mesh.castShadow = true;
    group.add(mesh);
  }
  addRopeTrim(-1, 1);
  addRopeTrim(1, 1);
  addRopeTrim(-1, -1);
  addRopeTrim(1, -1);

  /* ---------- hooded brass floodlights + spotlights + light cones ---------- */
  const spotLights = [];
  const cones = [];
  [-1.6, 1.6].forEach(function (fx, fi) {
    // Short L-bracket attached to the lower sign frame.
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.28), brassMat);
    arm.position.set(fx, 4.96, 0.22);
    arm.castShadow = true;
    group.add(arm);
    const riser = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.07), brassMat);
    riser.position.set(fx, 4.92, 0.35);
    group.add(riser);

    const fixture = new THREE.Group();
    fixture.name = 'HarborMarinaFloodlight';
    fixture.position.set(fx, 4.95, 0.35);
    fixture.rotation.x = -0.26;
    group.add(fixture);
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.20, 0.22, 8), brassMat);
    housing.castShadow = true;
    fixture.add(housing);
    const hood = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.028, 5, 8), brassMat);
    hood.rotation.x = Math.PI / 2;
    hood.position.y = 0.105;
    fixture.add(hood);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.026, 8), lensMat);
    lens.position.y = 0.117;
    lens.name = 'HarborMarinaFloodlightLens';
    fixture.add(lens);

    const spot = new THREE.SpotLight(0xffd280, 0, 12, Math.PI / 4.2, 0.58, 1.5);
    spot.name = 'HarborMarinaUplight';
    spot.position.set(fx, 5.04, 0.35);
    spot.castShadow = false;
    const target = new THREE.Object3D();
    target.position.set(fx * 0.55, 7.05, 0.12);
    group.add(target);
    spot.target = target;
    group.add(spot);
    spotLights.push(spot);

    const coneGeo = new THREE.CylinderGeometry(0.82, 0.085, 2.05, 6, 1, true);
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(fx, 5.98, 0.27);
    cone.rotation.x = -0.12;
    cone.renderOrder = 3;
    cone.visible = false;
    cone.name = 'HarborMarinaVolumetricCone' + (fi + 1);
    group.add(cone);
    cones.push(cone);
  });

  /* ---------- colliders for the two timber pilings ---------- */
  const colliders = [
    { type: 'cylinder', x: -POST_X, z: 0, radius: 0.28, y0: 0, y1: POST_H, box: new THREE.Box3() },
    { type: 'cylinder', x: POST_X, z: 0, radius: 0.28, y0: 0, y1: POST_H, box: new THREE.Box3() }
  ];
  const _bottom = new THREE.Vector3();
  const _top = new THREE.Vector3();
  function updateColliders() {
    group.updateWorldMatrix(true, true);
    for (let i = 0; i < postMeshes.length; i++) {
      // The post geometry was translated to span local y = 0..POST_H, so map
      // both ends through the mesh world matrix to get the true base and top.
      _bottom.set(0, 0, 0).applyMatrix4(postMeshes[i].matrixWorld);
      _top.set(0, POST_H, 0).applyMatrix4(postMeshes[i].matrixWorld);
      const c = colliders[i];
      c.x = (_bottom.x + _top.x) * 0.5;
      c.z = (_bottom.z + _top.z) * 0.5;
      c.y0 = Math.min(_bottom.y, _top.y);
      c.y1 = Math.max(_bottom.y, _top.y);
      const r = 0.28 * (group.scale.x || 1);
      c.radius = r;
      c.box.min.set(c.x - r, c.y0, c.z - r);
      c.box.max.set(c.x + r, c.y1, c.z + r);
    }
    return colliders;
  }

  /* ---------- day / night lighting API ---------- */
  function updateLighting(isNight, sunIntensity = 1.0) {
    const night = !!isNight;
    const sun = Number.isFinite(Number(sunIntensity)) ? Number(sunIntensity) : 1.0;
    const level = night ? Math.max(0.35, Math.min(1.25, sun)) : 0;
    spotLights.forEach(function (l) { l.intensity = 8.0 * level; });
    lensMat.emissiveIntensity = 2.1 * level;
    signMat.emissiveIntensity = 0.35 * level;
    coneMat.opacity = 0.17 * level;
    cones.forEach(function (c) { c.visible = night; });
    group.userData.isNight = night;
    return level;
  }
  function setNightMode(enabled) {
    return updateLighting(!!enabled, 1.0);
  }

  /* ---------- transform / placement ---------- */
  const pos = options.position || { x: 0, y: 0, z: 0 };
  if (Array.isArray(pos)) {
    group.position.set(Number(pos[0]) || 0, Number(pos[1]) || 0, Number(pos[2]) || 0);
  } else {
    group.position.set(Number(pos.x) || 0, Number(pos.y) || 0, Number(pos.z) || 0);
  }
  group.rotation.y = Number(options.rotationY) || 0;
  const sc = Number(options.scale);
  if (isFinite(sc) && sc > 0) group.scale.setScalar(sc);

  function dispose() {
    const geos = new Set();
    const mats = new Set();
    const texs = new Set([signTex, woodTex, trimTex, endGrainTex, ropeTex, coneTex]);
    group.traverse(function (o) {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) {
        const list = Array.isArray(o.material) ? o.material : [o.material];
        list.forEach(function (m) { mats.add(m); });
      }
    });
    geos.forEach(function (g) { g.dispose(); });
    mats.forEach(function (m) {
      if (m.map) texs.add(m.map);
      if (m.emissiveMap) texs.add(m.emissiveMap);
      m.dispose();
    });
    texs.forEach(function (t) { if (t && t.dispose) t.dispose(); });
    if (group.parent) group.parent.remove(group);
  }

  group.userData.batchableRoot = true;
  group.userData.updateLighting = updateLighting;
  group.userData.setNightMode = setNightMode;
  group.userData.updateColliders = updateColliders;
  group.userData.colliders = colliders;
  group.userData.dispose = dispose;
  group.userData.signMaterial = signMat;
  group.userData.lensMaterial = lensMat;
  group.userData.coneMaterial = coneMat;
  group.userData.spotLights = spotLights;
  group.userData.cones = cones;
  group.userData.textures = { sign: signTex, wood: woodTex, trim: trimTex, endGrain: endGrainTex, rope: ropeTex, cone: coneTex };
  // Convenience aliases directly on the returned Group.
  group.updateLighting = updateLighting;
  group.setNightMode = setNightMode;
  group.updateColliders = updateColliders;

  updateColliders();
  updateLighting(options.isNight === true, 1.0);
  return group;
}

export default createHarborMarinaSign;
