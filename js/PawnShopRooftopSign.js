/* PawnShopRooftopSign.js
 * Reusable ES module (standard "three" import only) for a low-poly 1998
 * PSX-style rooftop pawn shop neon sign: two rusty 6-sided steel posts on
 * flanged base plates, a weathered charcoal frame with rear crossbars and
 * corner gussets, a pixel-art 256x128 sign face, raised emissive neon
 * overlay planes, and a retro day/night flashing sequence.
 *
 * Origin (0, 0, 0) is the bottom centre between the two post base plates.
 *
 * API:
 *   const sign = createPawnShopRooftopSign({ isNight: false });
 *   scene.add(sign);
 *   mountSignOnRoof(sign, roofMeshOrBox, { x: 0, z: 0, rotY: 0 });
 *   sign.update(elapsedTime, isNight);
 */
import * as THREE from 'three';

const FACE_W = 4.8;
const FACE_H = 1.9;
const FRAME_D = 0.14;
const FRAME_BOTTOM = 1.6;
const FRAME_TOP = 3.5;
const POST_X = 2.1;
const POST_H = 2.2;
const POST_R = 0.08;
const BASE_PLATE = 0.4;
const PLATE_H = 0.06;
const FACE_Z = 0.08;

const DAY_ON = 0.35;
const DAY_OFF = 0.16;
const NIGHT_ON = 2.25;
const NIGHT_OFF = 0.07;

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
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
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

/* ---------- 256 x 128 backing face (unlit glass tubes + dithering) ---------- */
function createBackingFaceTexture() {
  const W = 256, H = 128;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#10191c';
  g.fillRect(0, 0, W, H);
  const rnd = seeded(0x9a0b5a0);
  // Subtle 16-bit-ish colour dithering / worn paint.
  for (let i = 0; i < 900; i++) {
    const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H);
    const r = rnd();
    if (r < 0.36) g.fillStyle = 'rgba(4,9,11,0.45)';
    else if (r < 0.68) g.fillStyle = 'rgba(30,48,52,0.34)';
    else if (r < 0.88) g.fillStyle = 'rgba(60,80,82,0.16)';
    else g.fillStyle = 'rgba(104,68,40,0.25)';
    g.fillRect(x, y, 1 + (rnd() < 0.2 ? 1 : 0), 1 + (rnd() < 0.2 ? 1 : 0));
  }
  // Corner rust and grime.
  for (let i = 0; i < 28; i++) {
    const edge = Math.floor(rnd() * 4);
    let x, y;
    if (edge === 0) { x = rnd() * W; y = rnd() * 8; }
    else if (edge === 1) { x = rnd() * W; y = H - rnd() * 8; }
    else if (edge === 2) { x = rnd() * 8; y = rnd() * H; }
    else { x = W - rnd() * 8; y = rnd() * H; }
    g.fillStyle = 'rgba(92,58,36,0.35)';
    g.fillRect(Math.floor(x), Math.floor(y), 1 + Math.floor(rnd() * 3), 3 + Math.floor(rnd() * 12));
  }
  // Dark recessed panel border.
  g.strokeStyle = '#1c272b';
  g.lineWidth = 4;
  g.strokeRect(4, 4, W - 8, H - 8);

  // Unlit glass neon tubes (dim dark red / green so the sign still reads).
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.font = '900 27px Impact, "Arial Black", Arial, sans-serif';
  // Top row dim tubes.
  g.strokeStyle = '#082012';
  g.lineWidth = 4;
  g.fillStyle = '#134626';
  g.strokeText('$', 25, 43); g.fillText('$', 25, 43);
  g.strokeText('$', 231, 43); g.fillText('$', 231, 43);
  g.font = '900 28px Impact, "Arial Black", Arial, sans-serif';
  g.strokeStyle = '#2e0b0b';
  g.fillStyle = '#5a1818';
  g.strokeText('PAWN SHOP', 128, 43);
  g.fillText('PAWN SHOP', 128, 43);
  // Bottom row dim tubes.
  g.font = '900 21px Impact, "Arial Black", Arial, sans-serif';
  g.fillStyle = '#124324';
  g.strokeStyle = '#071b0e';
  g.lineWidth = 3;
  g.fillText('BUY', 47, 96); g.strokeText('BUY', 47, 96);
  g.fillText('SELL', 128, 96); g.strokeText('SELL', 128, 96);
  g.fillText('LOAN', 208, 96); g.strokeText('LOAN', 208, 96);
  g.fillRect(79, 93, 11, 3);
  g.fillRect(170, 93, 11, 3);

  // Unlit rubber electrode caps / breaks where bent glass tubes meet.
  g.fillStyle = '#070b0c';
  const caps = [
    [7, 27, 5, 8], [39, 27, 5, 8], [48, 38, 5, 9], [148, 38, 5, 9],
    [208, 27, 5, 8], [245, 27, 5, 8],
    [20, 82, 5, 8], [73, 82, 5, 8], [94, 82, 5, 8], [160, 82, 5, 8],
    [183, 82, 5, 8], [238, 82, 5, 8]
  ];
  caps.forEach(function (r) { g.fillRect(r[0], r[1], r[2], r[3]); });
  // Fine horizontal scanline/dither bands.
  g.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);

  return canvasTexture(c);
}

/* ---------- translucent lit neon element textures ---------- */
function makeNeonElementTexture(text, color, core, w, h, fontPx, opts) {
  const o = opts || {};
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, w, h);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.font = '900 ' + fontPx + 'px Impact, "Arial Black", Arial, sans-serif';

  function strokeGlow(lw, col, blur) {
    g.save();
    g.shadowColor = col;
    g.shadowBlur = blur;
    g.strokeStyle = col;
    g.lineWidth = lw;
    g.strokeText(text, w * 0.5, h * 0.5 + (o.dy || 0));
    g.restore();
  }
  // Layered neon glow, coloured tube body, creamy-hot core.
  strokeGlow(Math.max(3, fontPx * 0.12), color, fontPx * 0.28);
  strokeGlow(Math.max(2, fontPx * 0.08), color, fontPx * 0.16);
  g.strokeStyle = color;
  g.lineWidth = Math.max(2.2, fontPx * 0.095);
  g.strokeText(text, w * 0.5, h * 0.5 + (o.dy || 0));
  g.strokeStyle = core;
  g.lineWidth = Math.max(1.2, fontPx * 0.036);
  g.strokeText(text, w * 0.5, h * 0.5 + (o.dy || 0));
  g.fillStyle = color;
  g.fillText(text, w * 0.5, h * 0.5 + (o.dy || 0));
  // Inner bright tube highlight.
  g.fillStyle = core;
  g.fillText(text, w * 0.5, h * 0.5 + (o.dy || 0));

  if (o.doubleBar) {
    // Double-barred dollar sign: two crisp vertical neon bars through the S.
    const cx = w * 0.5;
    [cx - w * 0.055, cx + w * 0.055].forEach(function (bx) {
      g.save();
      g.shadowColor = color; g.shadowBlur = fontPx * 0.2;
      g.strokeStyle = color; g.lineWidth = Math.max(2.5, fontPx * 0.085);
      g.beginPath(); g.moveTo(bx, h * 0.17); g.lineTo(bx, h * 0.83); g.stroke();
      g.strokeStyle = core; g.lineWidth = Math.max(1.2, fontPx * 0.03);
      g.beginPath(); g.moveTo(bx, h * 0.19); g.lineTo(bx, h * 0.81); g.stroke();
      g.restore();
    });
  }
  // Small dark unlit electrode caps at each end of the tube.
  g.shadowBlur = 0;
  g.fillStyle = '#080c0d';
  const capH = Math.max(4, h * 0.1), capW = Math.max(3, w * 0.035);
  g.fillRect(2, h * 0.5 - capH * 0.5, capW, capH);
  g.fillRect(w - capW - 2, h * 0.5 - capH * 0.5, capW, capH);
  return canvasTexture(c);
}

function makeFaceOverlayMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: 0xffffff,
    emissiveIntensity: NIGHT_ON,
    transparent: true,
    alphaTest: 0.02,
    depthWrite: false,
    roughness: 0.45,
    metalness: 0.0
  });
  return m;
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

function addOverlayPlane(parent, tex, w, h, x, y, z, name) {
  const mat = makeFaceOverlayMaterial(tex);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.name = name || 'PawnShopNeonOverlay';
  mesh.renderOrder = 2;
  parent.add(mesh);
  return { mesh: mesh, material: mat };
}

export function createPawnShopRooftopSign(options = {}) {
  const opts = options || {};
  const group = new THREE.Group();
  group.name = opts.name || 'PawnShopRooftopSign';

  /* ---------- materials ---------- */
  const rustMat = new THREE.MeshStandardMaterial({
    color: 0x3b3532, roughness: 0.82, metalness: 0.48, flatShading: true
  });
  rustMat.name = 'PawnSignRustySteel';
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x24282b, roughness: 0.78, metalness: 0.42, flatShading: true
  });
  frameMat.name = 'PawnSignCharcoalFrame';
  const backingMat = new THREE.MeshStandardMaterial({
    color: 0x14191b, roughness: 0.88, metalness: 0.18, flatShading: true
  });
  backingMat.name = 'PawnSignBacking';
  const capMat = new THREE.MeshStandardMaterial({
    color: 0x080b0c, roughness: 0.6, metalness: 0.1, flatShading: true
  });
  capMat.name = 'PawnSignElectrodeCaps';

  /* ---------- 1. two 6-sided vertical support posts + base plates ---------- */
  const postsGroup = new THREE.Group();
  postsGroup.name = 'PawnSignPosts';
  group.add(postsGroup);
  [-POST_X, POST_X].forEach(function (x, i) {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(POST_R, POST_R, POST_H, 6), rustMat);
    post.position.set(x, POST_H * 0.5, 0);
    post.castShadow = true;
    post.receiveShadow = true;
    post.name = 'PawnSignPost' + (i + 1);
    postsGroup.add(post);
    // Flanged base plate 0.4 x 0.06 x 0.4 resting at y = 0.
    addBox(postsGroup, BASE_PLATE, PLATE_H, BASE_PLATE, frameMat,
      x, PLATE_H * 0.5, 0, 'PawnSignPostBasePlate');
    // Four small bolt heads on each flange.
    [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]].forEach(function (b) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.03, 6), rustMat);
      bolt.position.set(x + b[0], PLATE_H + 0.015, b[1]);
      postsGroup.add(bolt);
    });
    // Rusted collar ring where the post leaves the plate.
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.135, 0.14, 6), frameMat);
    collar.position.set(x, PLATE_H + 0.07, 0);
    postsGroup.add(collar);
  });

  /* ---------- 2. backing frame, crossbars and diagonal gussets ---------- */
  const frameGroup = new THREE.Group();
  frameGroup.name = 'PawnSignFrame';
  group.add(frameGroup);
  const frameCenterY = (FRAME_BOTTOM + FRAME_TOP) * 0.5;
  // Hollow rectangular charcoal-metal frame (4.8 wide x 1.9 tall x 0.14 deep).
  const railThick = 0.13;
  addBox(frameGroup, FACE_W, railThick, FRAME_D, frameMat, 0, FRAME_TOP - railThick * 0.5, 0,
    'PawnSignFrameTopRail');
  addBox(frameGroup, FACE_W, railThick, FRAME_D, frameMat, 0, FRAME_BOTTOM + railThick * 0.5, 0,
    'PawnSignFrameBottomRail');
  [-1, 1].forEach(function (s) {
    addBox(frameGroup, railThick, FACE_H - railThick * 2, FRAME_D, frameMat,
      s * (FACE_W * 0.5 - railThick * 0.5), frameCenterY, 0, 'PawnSignFrameSideRail');
  });
  // Dark backing board behind the face.
  addBox(frameGroup, FACE_W - 0.22, FACE_H - 0.22, 0.06, backingMat, 0, frameCenterY, -0.015,
    'PawnSignBackingBoard');

  // Rear horizontal steel crossbars.
  addBox(frameGroup, FACE_W - 0.3, 0.1, 0.075, rustMat, 0, FRAME_BOTTOM + 0.42, -0.1,
    'PawnSignRearCrossbarLower');
  addBox(frameGroup, FACE_W - 0.3, 0.1, 0.075, rustMat, 0, FRAME_TOP - 0.42, -0.1,
    'PawnSignRearCrossbarUpper');
  // Diagonal corner gussets on the rear.
  addStrut(frameGroup, -2.34, FRAME_BOTTOM + 0.08, -0.12, -1.92, FRAME_BOTTOM + 0.54, -0.12,
    0.085, 0.06, rustMat, 'PawnSignCornerGusset');
  addStrut(frameGroup, 2.34, FRAME_BOTTOM + 0.08, -0.12, 1.92, FRAME_BOTTOM + 0.54, -0.12,
    0.085, 0.06, rustMat, 'PawnSignCornerGusset');
  addStrut(frameGroup, -2.34, FRAME_TOP - 0.08, -0.12, -1.92, FRAME_TOP - 0.54, -0.12,
    0.085, 0.06, rustMat, 'PawnSignCornerGusset');
  addStrut(frameGroup, 2.34, FRAME_TOP - 0.08, -0.12, 1.92, FRAME_TOP - 0.54, -0.12,
    0.085, 0.06, rustMat, 'PawnSignCornerGusset');
  // Bracket straps tying the lower frame to the two posts.
  [-POST_X, POST_X].forEach(function (x) {
    addStrut(frameGroup, x, 1.98, -0.1, x, FRAME_BOTTOM + 0.2, -0.1, 0.11, 0.07, frameMat,
      'PawnSignPostBracket');
  });

  /* ---------- 3. pixel-art sign face + raised neon overlays ---------- */
  const faceW = 4.6, faceH = 1.72;
  const backingTex = createBackingFaceTexture();
  const backingFaceMat = new THREE.MeshStandardMaterial({
    map: backingTex,
    emissiveMap: backingTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.1,
    roughness: 0.8,
    metalness: 0.1
  });
  backingFaceMat.name = 'PawnSignBackingFace';
  const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(faceW, faceH), backingFaceMat);
  facePlane.position.set(0, frameCenterY, FACE_Z - 0.008);
  facePlane.name = 'PawnShopRooftopSignFace';
  frameGroup.add(facePlane);

  // Overlay textures (lit neon tubes placed in front of the backing face).
  const dollarTex = makeNeonElementTexture('$', '#1eff3c', '#d8ffe0', 80, 112, 74, { doubleBar: true });
  const pawnTex = makeNeonElementTexture('PAWN SHOP', '#ff1e1e', '#ffe0d8', 384, 80, 58, {});
  const buyTex = makeNeonElementTexture('BUY', '#1eff3c', '#d8ffe0', 144, 72, 50, {});
  const sellTex = makeNeonElementTexture('SELL', '#1eff3c', '#d8ffe0', 160, 72, 50, {});
  const loanTex = makeNeonElementTexture('LOAN', '#1eff3c', '#d8ffe0', 160, 72, 50, {});

  const topRowY = frameCenterY + 0.38;
  const botRowY = frameCenterY - 0.44;
  const leftDollar = addOverlayPlane(frameGroup, dollarTex, 0.44, 0.63,
    -2.02, topRowY, FACE_Z + 0.002, 'PawnSignNeonDollarLeft');
  const rightDollar = addOverlayPlane(frameGroup, dollarTex, 0.44, 0.63,
    2.02, topRowY, FACE_Z + 0.002, 'PawnSignNeonDollarRight');
  const pawnShop = addOverlayPlane(frameGroup, pawnTex, 3.08, 0.64,
    0, topRowY, FACE_Z + 0.002, 'PawnSignNeonPawnShop');

  const buy = addOverlayPlane(frameGroup, buyTex, 1.02, 0.52,
    -1.48, botRowY, FACE_Z + 0.002, 'PawnSignNeonBuy');
  const sell = addOverlayPlane(frameGroup, sellTex, 1.12, 0.52,
    0, botRowY, FACE_Z + 0.002, 'PawnSignNeonSell');
  const loan = addOverlayPlane(frameGroup, loanTex, 1.16, 0.52,
    1.48, botRowY, FACE_Z + 0.002, 'PawnSignNeonLoan');

  // Raised low-poly emissive tube strips between and around the neon words.
  const stripRedMat = new THREE.MeshStandardMaterial({
    color: 0xff1e1e, emissive: 0xff1e1e, emissiveIntensity: 1.5,
    roughness: 0.45, metalness: 0.1, flatShading: true
  });
  stripRedMat.name = 'PawnSignRedTubeStrip';
  const stripGreenMat = new THREE.MeshStandardMaterial({
    color: 0x1eff3c, emissive: 0x1eff3c, emissiveIntensity: 1.5,
    roughness: 0.45, metalness: 0.1, flatShading: true
  });
  stripGreenMat.name = 'PawnSignGreenTubeStrip';

  // Raised horizontal divider tube between the two rows.
  addBox(frameGroup, 4.05, 0.045, 0.045, stripRedMat, 0, frameCenterY - 0.02, FACE_Z + 0.01,
    'PawnSignDividerTube');
  // Short raised green dashes between BUY / SELL / LOAN.
  addBox(frameGroup, 0.17, 0.055, 0.045, stripGreenMat, -0.76, botRowY, FACE_Z + 0.012,
    'PawnSignDashTube');
  addBox(frameGroup, 0.17, 0.055, 0.045, stripGreenMat, 0.76, botRowY, FACE_Z + 0.012,
    'PawnSignDashTube');
  // Dark rubber electrode caps terminating the raised strips.
  [-2.05, 2.05].forEach(function (x) {
    addBox(frameGroup, 0.07, 0.085, 0.07, capMat, x, frameCenterY - 0.02, FACE_Z + 0.01);
  });
  addBox(frameGroup, 0.07, 0.085, 0.07, capMat, -0.88, botRowY, FACE_Z + 0.012);
  addBox(frameGroup, 0.07, 0.085, 0.07, capMat, 0.88, botRowY, FACE_Z + 0.012);

  /* ---------- 4. optional spill light (only on at night) ---------- */
  const spillLight = new THREE.PointLight(0xff3a3a, 0, 11);
  spillLight.position.set(0, 2.65, 1.15);
  spillLight.castShadow = false;
  spillLight.name = 'PawnSignNeonSpillLight';
  group.add(spillLight);

  /* ---------- 5. colliders for the two support posts ---------- */
  const localPostBoxes = [-POST_X, POST_X].map(function (x) {
    return new THREE.Box3(
      new THREE.Vector3(x - 0.14, 0, -0.14),
      new THREE.Vector3(x + 0.14, POST_H, 0.14));
  });
  const worldPostBoxes = [new THREE.Box3(), new THREE.Box3()];
  const colliderMeshes = [];
  localPostBoxes.forEach(function (b, i) {
    const size = b.getSize(new THREE.Vector3());
    const center = b.getCenter(new THREE.Vector3());
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z),
      new THREE.MeshBasicMaterial({ visible: false }));
    mesh.position.copy(center);
    mesh.visible = false;
    mesh.name = 'PawnSignPostCollider_' + (i + 1);
    mesh.userData.isCollider = true;
    group.add(mesh);
    colliderMeshes.push({ mesh: mesh, localBox: b });
  });
  function refreshColliders() {
    group.updateMatrixWorld(true);
    for (let i = 0; i < localPostBoxes.length; i++) {
      worldPostBoxes[i].copy(localPostBoxes[i]).applyMatrix4(group.matrixWorld);
    }
  }
  refreshColliders();

  /* ---------- 6. day / night & retro flashing sequence ---------- */
  let night = false;
  let nightApplied = false;
  let flickerTimer = 0;
  let nextFlicker = 2.5 + Math.random() * 4;

  function setMat(material, on) {
    material.emissiveIntensity = on
      ? (night ? NIGHT_ON : DAY_ON)
      : (night ? NIGHT_OFF : DAY_OFF);
  }

  function setNightMode(isNight) {
    const n = !!isNight;
    if (nightApplied && n === night) return night;
    night = n;
    nightApplied = true;
    flickerTimer = 0;
    if (night) nextFlicker = 2.2 + Math.random() * 4;
    spillLight.visible = night;
    spillLight.intensity = night ? 0.9 : 0;
    backingFaceMat.emissiveIntensity = night ? 0.55 : 0.1;
    stripRedMat.emissiveIntensity = night ? 1.65 : DAY_ON;
    stripGreenMat.emissiveIntensity = night ? 1.75 : DAY_ON;
    group.userData.isNight = night;
    // Re-apply current animation state for the new mode.
    if (lastElapsed != null) applyAnimation(lastElapsed);
    return night;
  }

  function applyAnimation(elapsed) {
    const t = Math.max(0, Number(elapsed) || 0);
    const nOn = night ? NIGHT_ON : DAY_ON;
    const nOff = night ? NIGHT_OFF : DAY_OFF;

    // 1) Left $ and right $ blink alternately every 0.5 s; PAWN SHOP steady.
    const dollarPhase = Math.floor(t / 0.5) % 2;
    setMat(leftDollar.material, dollarPhase === 0);
    setMat(rightDollar.material, dollarPhase === 1);
    const pawnFlicker = night && flickerTimer > 0;
    pawnShop.material.emissiveIntensity = pawnFlicker ? nOn * 0.55 : nOn * 1.04;

    // 2) BUY, SELL, LOAN sequentially (0.4 s each), then all three flash
    // together twice, then repeat.
    const seq = 1.2;
    const period = 1.84;
    const ph = t % period;
    let bOn, sOn, lOn;
    if (ph < seq) {
      const idx = Math.min(2, Math.floor(ph / 0.4));
      bOn = idx === 0; sOn = idx === 1; lOn = idx === 2;
    } else {
      const fp = ph - seq; // 0.64 s: on, off, on, off
      const flashOn = (fp < 0.2) || (fp >= 0.34 && fp < 0.54);
      bOn = sOn = lOn = flashOn;
    }
    buy.material.emissiveIntensity = bOn ? nOn : nOff;
    sell.material.emissiveIntensity = sOn ? nOn : nOff;
    loan.material.emissiveIntensity = lOn ? nOn : nOff;

    // 3) Occasional subtle electrical flicker on the PAWN SHOP letters.
    if (!flickerTimer && night && Math.random() >= 0) {
      // Timer advancement is handled in update(dt) via nextFlicker.
    }
  }

  let lastElapsed = 0;
  function update(deltaTime, isNight) {
    if (typeof isNight === 'boolean' && isNight !== night) setNightMode(isNight);
    // deltaTime is also treated as elapsed time when callers pass a clock.
    const t = Math.max(0, Number(deltaTime) || 0);
    const dt = Math.max(0, t - lastElapsed);
    lastElapsed = t;
    if (night) {
      if (flickerTimer > 0) {
        flickerTimer -= Math.min(dt, 0.1);
        if (flickerTimer < 0) {
          flickerTimer = 0;
          nextFlicker = 2.4 + Math.random() * 4.5;
        }
      } else {
        nextFlicker -= Math.min(dt, 0.1);
        if (nextFlicker <= 0) {
          flickerTimer = 0.075;
          nextFlicker = 3 + Math.random() * 5;
        }
      }
    } else {
      flickerTimer = 0;
    }
    applyAnimation(t);
  }

  /* ---------- expose API ---------- */
  group.mountSignOnRoof = function (buildingMesh, offset) {
    return mountSignOnRoof(group, buildingMesh, offset);
  };
  group.userData.refreshColliders = refreshColliders;
  group.setNightMode = setNightMode;
  group.update = update;
  group.userData.isNight = false;
  group.userData.colliders = worldPostBoxes;
  group.userData.postColliderMeshes = colliderMeshes;
  group.userData.setNightMode = setNightMode;
  group.userData.update = update;
  group.userData.info = {
    faceWidth: FACE_W,
    faceHeight: FACE_H,
    frameBottom: FRAME_BOTTOM,
    frameTop: FRAME_TOP,
    totalHeight: FRAME_TOP,
    faceY: frameCenterY,
    faceZ: FACE_Z,
    backingFaceMat: backingFaceMat,
    overlays: {
      leftDollar: leftDollar, rightDollar: rightDollar, pawnShop: pawnShop,
      buy: buy, sell: sell, loan: loan
    },
    spillLight: spillLight
  };

  group.userData.batchableRoot = true;
  group.traverse(function (o) {
    if (!o.userData) o.userData = {};
    o.userData.pawnShopRooftopSign = true;
  });

  if (opts.position && isFinite(Number(opts.position.x))) {
    group.position.set(Number(opts.position.x) || 0, Number(opts.position.y) || 0, Number(opts.position.z) || 0);
  }
  if (isFinite(Number(opts.x))) group.position.x = Number(opts.x);
  if (isFinite(Number(opts.y))) group.position.y = Number(opts.y);
  if (isFinite(Number(opts.z))) group.position.z = Number(opts.z);
  if (isFinite(Number(opts.rotY))) group.rotation.y = Number(opts.rotY);
  else if (isFinite(Number(opts.rotationY))) group.rotation.y = Number(opts.rotationY);
  if (opts.parent && typeof opts.parent.add === 'function') opts.parent.add(group);

  setNightMode(opts.isNight === true);
  applyAnimation(0);
  return group;
}

/* Rooftop mounting helper: snaps the group's origin (bottom centre between
 * its two post base plates) onto the building's world Box3 top (max.y) and
 * refreshes the two lightweight post collider boxes. */
function mountSignOnRoof(signGroup, buildingMesh, offset = {}) {
  if (!signGroup) return signGroup;
  const box = new THREE.Box3();
  if (buildingMesh && buildingMesh.isBox3) {
    box.copy(buildingMesh);
  } else if (buildingMesh) {
    if (buildingMesh.updateWorldMatrix) buildingMesh.updateWorldMatrix(true, true);
    else if (buildingMesh.updateMatrixWorld) buildingMesh.updateMatrixWorld(true);
    box.setFromObject(buildingMesh);
  }
  if (box.isEmpty()) return signGroup;
  const center = box.getCenter(new THREE.Vector3());
  const ox = Number(offset && offset.x) || 0;
  const oz = Number(offset && offset.z) || 0;
  const ry = offset && offset.rotY != null
    ? Number(offset.rotY)
    : (offset && offset.rotationY != null ? Number(offset.rotationY) : 0);
  signGroup.position.set(center.x + ox, box.max.y, center.z + oz);
  signGroup.rotation.y = isFinite(ry) ? ry : 0;
  signGroup.updateMatrixWorld(true);
  if (signGroup.userData && typeof signGroup.userData.refreshColliders === 'function') {
    signGroup.userData.refreshColliders();
  }
  return signGroup;
}

export { mountSignOnRoof };

export default createPawnShopRooftopSign;
