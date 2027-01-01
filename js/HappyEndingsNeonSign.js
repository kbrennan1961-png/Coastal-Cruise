/* HappyEndingsNeonSign.js
 * Self-contained ES module for a 1998 PSX-style rooftop neon sign:
 * an open rusted steel lattice frame on A-frame roof legs, a hot-pink neon
 * pin-up silhouette built from low-poly TubeGeometry, and crisp pixelated
 * emissive CanvasTexture neon lettering for HAPPY / ENDINGS / MASSAGE /
 * THERAPY, LLC / 24/7 / $100/HR.
 *
 * Origin (0, 0, 0) is the bottom centre of the support leg base plates.
 *
 * API:
 *   const sign = createHappyEndingsNeonSign({ isNight: true });
 *   scene.add(sign);
 *   mountSignOnRoof(sign, buildingMesh, { edgeOffset: 1.2, facing: 'south', lateralOffset: 0 });
 *   sign.update(elapsedTime, isNight);
 *   sign.dispose();
 */
import * as THREE from 'three';

const FRAME_W = 8.0;
const FRAME_H = 4.2;
const FRAME_BOTTOM = 1.8;
const FRAME_TOP = FRAME_BOTTOM + FRAME_H;
const FRAME_D = 0.10;
const FACE_Z = 0.06;
const TUBE_Z = 0.085;

const PINK_ON = 0xff2a85;
const PINK_OFF = 0x4a2838;
const CYAN_ON = 0x00f0ff;
const CYAN_OFF = 0x204a52;
const YELLOW_ON = 0xffe600;
const YELLOW_OFF = 0x4a2838;
const GREEN_ON = 0x2bff4b;
const GREEN_OFF = 0x204a52;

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
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function fitFontSize(g, text, maxSize, maxWidth, family) {
  let size = maxSize;
  do {
    g.font = '900 ' + size + 'px ' + family;
    if (g.measureText(text).width <= maxWidth) break;
    size--;
  } while (size > 10);
  return size;
}

function rustCanvas() {
  const c = makeCanvas(32, 32);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#262428';
  g.fillRect(0, 0, 32, 32);
  let seed = 0x52555354;
  const rnd = function () {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 380; i++) {
    const r = rnd();
    g.fillStyle = r < 0.28 ? '#1c1a1d' : r < 0.52 ? '#383230' :
      r < 0.72 ? '#4b3028' : r < 0.86 ? '#2d2a2c' : '#5b392d';
    g.fillRect((rnd() * 32) | 0, (rnd() * 32) | 0, 1 + (rnd() < 0.16 ? 1 : 0), 1);
  }
  const tex = canvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

function drawNeonTextLine(g, W, H, text, color, darkOutline, cx, cy, maxW, maxH) {
  const family = 'Impact, "Arial Black", "Arial Narrow", "DejaVu Sans Condensed", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  const size = fitFontSize(g, text, maxH, maxW, family);
  g.font = '900 ' + size + 'px ' + family;
  // Crisp dark rim + bright solid neon core; all opaque for alphaTest 0.5.
  g.strokeStyle = darkOutline;
  g.lineWidth = Math.max(3, Math.round(size * 0.12));
  g.strokeText(text, cx, cy);
  g.fillStyle = color;
  g.fillText(text, cx, cy);
  // A narrow lighter core highlight gives the pixel-text an electric tube look.
  g.save();
  g.globalAlpha = 0.55;
  g.fillStyle = color === '#00f0ff' ? '#d6ffff' : color === '#ff2a85' ? '#ffd0ec' :
    color === '#ffe600' ? '#fffbd0' : '#dcffe4';
  g.font = '900 ' + Math.max(8, Math.floor(size * 0.94)) + 'px ' + family;
  g.fillText(text, cx, cy - 1);
  g.restore();
}

function makeTextTexture(lines) {
  const W = 512, H = 256;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, W, H);
  lines.forEach(function (ln) {
    drawNeonTextLine(g, W, H, ln.text, ln.color, ln.outline, ln.cx, ln.cy, ln.maxW, ln.maxH);
  });
  return canvasTexture(c);
}

function neonMaterial(map, offColor, name) {
  const m = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: map,
    alphaTest: 0.5,
    transparent: false,
    roughness: 0.45,
    metalness: 0.0,
    emissive: 0xffffff,
    emissiveMap: map,
    emissiveIntensity: 0.15,
    flatShading: true
  });
  m.name = name;
  return m;
}

function tubeMaterial(color, offColor, name) {
  const m = new THREE.MeshStandardMaterial({
    color: offColor,
    emissive: 0x000000,
    emissiveIntensity: 0.0,
    roughness: 0.4,
    metalness: 0.0,
    flatShading: true
  });
  m.name = name;
  return m;
}

function addBox(parent, w, h, d, mat, x, y, z, name) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x || 0, y || 0, z || 0);
  m.name = name || '';
  m.castShadow = false;
  m.receiveShadow = false;
  parent.add(m);
  return m;
}

const _up = new THREE.Vector3(0, 1, 0);
function addBeam(parent, a, b, w, d, mat, name) {
  const start = new THREE.Vector3(a[0], a[1], a[2]);
  const end = new THREE.Vector3(b[0], b[1], b[2]);
  const dir = end.clone().sub(start);
  const len = dir.length();
  if (!(len > 0.001)) return null;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, d), mat);
  m.position.copy(start).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(_up, dir.normalize());
  m.castShadow = false;
  m.receiveShadow = false;
  if (name) m.name = name;
  parent.add(m);
  return m;
}

function addTubeCurve(parent, pts, closed, mat, radius, radial, name) {
  const v3 = pts.map(function (p) { return new THREE.Vector3(p[0], p[1], p[2] == null ? TUBE_Z : p[2]); });
  const curve = new THREE.CatmullRomCurve3(v3, closed, 'catmullrom', 0.5);
  const len = curve.getLength();
  const segs = Math.max(8, Math.min(36, Math.round(len * 5.5)));
  const geo = new THREE.TubeGeometry(curve, segs, radius, radial || 4, closed);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = false;
  m.receiveShadow = false;
  if (name) m.name = name;
  parent.add(m);
  return m;
}

function buildPinup(parent, mainMat, sputterMat) {
  const g = new THREE.Group();
  g.name = 'HappyEndingsPinupNeon';
  const z = TUBE_Z;
  const r = 0.044;
  // Stylised retro pin-up silhouette leaning back on a stool, built from
  // low-poly hot-pink neon tube paths on the left third of the sign.
  const head = [];
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    head.push([-2.94 + Math.cos(a) * 0.24, 5.17 + Math.sin(a) * 0.27, z]);
  }
  addTubeCurve(g, head, true, mainMat, r * 0.95, 4, 'PinupHead');
  // Swept retro hair curl / bun behind the head.
  addTubeCurve(g, [
    [-3.14, 5.28, z], [-3.36, 5.48, z], [-3.5, 5.34, z],
    [-3.42, 5.08, z], [-3.28, 4.9, z], [-3.38, 4.72, z]
  ], false, mainMat, r * 0.86, 4, 'PinupHairCurl');
  // Leaning-back torso: neck, bust, waist, hip, then back up to shoulder.
  addTubeCurve(g, [
    [-2.82, 4.78, z], [-2.62, 4.5, z], [-2.32, 4.2, z], [-2.06, 3.9, z],
    [-2.02, 3.68, z], [-2.34, 3.6, z], [-2.62, 3.78, z], [-2.76, 4.12, z],
    [-2.76, 4.44, z], [-2.82, 4.78, z]
  ], false, mainMat, r, 4, 'PinupTorso');
  // Bust / waist inner contour.
  addTubeCurve(g, [
    [-2.58, 4.46, z], [-2.34, 4.42, z], [-2.18, 4.24, z], [-2.28, 4.0, z]
  ], false, mainMat, r * 0.7, 4, 'PinupBustContour');
  // Raised arm behind the head.
  addTubeCurve(g, [
    [-2.66, 4.58, z], [-2.3, 4.72, z], [-2.04, 5.0, z],
    [-2.1, 5.3, z], [-2.34, 5.42, z], [-2.52, 5.34, z]
  ], false, mainMat, r * 0.9, 4, 'PinupRaisedArm');
  // Resting arm draped along the hip / thigh.
  addTubeCurve(g, [
    [-2.5, 4.36, z], [-2.12, 4.14, z], [-1.7, 3.96, z], [-1.38, 3.9, z]
  ], false, mainMat, r * 0.78, 4, 'PinupRestingArm');
  // Top leg with bent knee and pointed toe.
  addTubeCurve(g, [
    [-2.06, 3.78, z], [-1.62, 3.92, z], [-1.2, 4.1, z], [-1.02, 3.76, z],
    [-0.94, 3.26, z], [-0.86, 2.96, z], [-0.56, 2.86, z], [-0.38, 2.97, z]
  ], false, mainMat, r, 4, 'PinupLegTop');
  // Crossed / tucked lower leg, on its own tube material so it can sputter.
  addTubeCurve(g, [
    [-2.08, 3.64, z], [-1.64, 3.56, z], [-1.24, 3.48, z], [-1.02, 3.16, z],
    [-0.92, 2.76, z], [-0.68, 2.6, z], [-0.48, 2.68, z]
  ], false, sputterMat, r, 4, 'PinupLegCrossed');
  // Seated stool / chair hint.
  addTubeCurve(g, [
    [-2.62, 3.32, z], [-2.3, 3.24, z], [-2.04, 3.02, z],
    [-1.8, 3.04, z], [-1.7, 2.72, z], [-1.52, 2.56, z]
  ], false, mainMat, r * 0.66, 4, 'PinupStool');
  parent.add(g);
  return g;
}

export function createHappyEndingsNeonSign(options = {}) {
  const opts = options || {};
  const group = new THREE.Group();
  group.name = opts.name || 'HappyEndingsNeonSign';

  const rustTex = rustCanvas();
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, map: rustTex, roughness: 0.9, metalness: 0.28, flatShading: true
  });
  frameMat.name = 'happyEndingsRustedFrame';
  const rustMat = new THREE.MeshStandardMaterial({
    color: 0x9a7b6a, map: rustTex, roughness: 0.94, metalness: 0.2, flatShading: true
  });
  rustMat.name = 'happyEndingsRustSteel';
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x262428, roughness: 0.86, metalness: 0.32, flatShading: true
  });
  darkMat.name = 'happyEndingsDarkSteel';
  const boltMat = new THREE.MeshStandardMaterial({
    color: 0x1d1e20, roughness: 0.65, metalness: 0.55, flatShading: true
  });
  boltMat.name = 'happyEndingsBolts';
  const cableMat = new THREE.MeshStandardMaterial({
    color: 0x141216, roughness: 0.94, metalness: 0.08, flatShading: true
  });
  cableMat.name = 'happyEndingsConduit';

  /* ---------- open-lattice backing frame ---------- */
  const frame = new THREE.Group();
  frame.name = 'HappyEndingsFrame';
  const bar = 0.095;
  const halfW = FRAME_W * 0.5;
  const midY = FRAME_BOTTOM + FRAME_H * 0.5;
  // Perimeter beams.
  addBox(frame, FRAME_W, bar, FRAME_D, frameMat, 0, FRAME_TOP, 0, 'FrameTop');
  addBox(frame, FRAME_W, bar, FRAME_D, frameMat, 0, FRAME_BOTTOM, 0, 'FrameBottom');
  addBox(frame, bar, FRAME_H, FRAME_D, frameMat, -halfW, midY, 0, 'FrameLeft');
  addBox(frame, bar, FRAME_H, FRAME_D, frameMat, halfW, midY, 0, 'FrameRight');
  // Vertical lattice uprights.
  [-2.4, -0.8, 0.8, 2.4].forEach(function (x, i) {
    addBox(frame, bar * 0.78, FRAME_H - bar, FRAME_D * 0.8, frameMat,
      x, midY, -0.01, 'FrameUpright_' + i);
  });
  // Horizontal lattice rails.
  [2.62, 3.42, 4.22, 5.02].forEach(function (y, i) {
    addBox(frame, FRAME_W - bar, bar * 0.72, FRAME_D * 0.8, frameMat,
      0, y, -0.012, 'FrameRail_' + i);
  });
  // X-brace crossbars in alternating lattice bays.
  const bayEdges = [-4.0, -2.4, -0.8, 0.8, 2.4, 4.0];
  for (let i = 0; i < bayEdges.length - 1; i++) {
    const x0 = bayEdges[i], x1 = bayEdges[i + 1];
    const yb = FRAME_BOTTOM + 0.12, yt = FRAME_TOP - 0.12;
    addBeam(frame, [x0, yb, -0.02], [x1, yt, -0.02], 0.052, 0.055,
      darkMat, 'FrameXBraceA_' + i);
    addBeam(frame, [x0, yt, -0.02], [x1, yb, -0.02], 0.052, 0.055,
      rustMat, 'FrameXBraceB_' + i);
  }
  group.add(frame);

  /* ---------- A-frame rooftop legs + bolted base plates ---------- */
  const legs = new THREE.Group();
  legs.name = 'HappyEndingsAFrameLegs';
  const footSpread = 0.8;
  const topFootY = 0.05;
  const frameTopLegY = FRAME_BOTTOM;
  const legXs = [-2.7, 2.7];
  function addBasePlate(x, z) {
    addBox(legs, 0.46, 0.05, 0.46, rustMat, x, 0.025, z, 'HappyEndingsBasePlate');
    const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    corners.forEach(function (c) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.04, 6), boltMat);
      bolt.position.set(x + c[0] * 0.15, 0.07, z + c[1] * 0.15);
      bolt.name = 'HappyEndingsBaseBolt';
      legs.add(bolt);
    });
  }
  legXs.forEach(function (x, li) {
    addBasePlate(x, footSpread);
    addBasePlate(x, -footSpread);
    // Angled A-frame front and rear legs meeting under the frame.
    addBeam(legs, [x, topFootY, footSpread], [x, frameTopLegY, 0.03],
      0.12, 0.12, rustMat, 'HappyEndingsAFrameLegFront_' + li);
    addBeam(legs, [x, topFootY, -footSpread], [x, frameTopLegY, -0.03],
      0.12, 0.12, rustMat, 'HappyEndingsAFrameLegRear_' + li);
    // Apex gusset under the bottom frame rail.
    addBox(legs, 0.32, 0.18, 0.34, darkMat, x, FRAME_BOTTOM - 0.04, 0, 'HappyEndingsLegGusset');
  });
  // Horizontal cross-bracing between the two A-frames (front + rear, two levels).
  [0.78, 1.34].forEach(function (y, i) {
    const t = (y - topFootY) / (frameTopLegY - topFootY);
    const z = footSpread * (1 - t);
    addBeam(legs, [-2.7, y, z], [2.7, y, z], 0.075, 0.075,
      frameMat, 'HappyEndingsCrossBraceFront_' + i);
    addBeam(legs, [-2.7, y, -z], [2.7, y, -z], 0.075, 0.075,
      darkMat, 'HappyEndingsCrossBraceRear_' + i);
  });
  addBeam(legs, [-2.7, topFootY + 0.08, footSpread], [2.7, topFootY + 0.08, footSpread],
    0.065, 0.065, frameMat, 'HappyEndingsLowerFrontTie');
  group.add(legs);

  /* ---------- power conduit cables on the back / frame ---------- */
  const conduit = new THREE.Group();
  conduit.name = 'HappyEndingsPowerConduit';
  function addConduit(pts, radius, name) {
    const v3 = pts.map(function (p) { return new THREE.Vector3(p[0], p[1], p[2]); });
    const curve = new THREE.CatmullRomCurve3(v3, false, 'catmullrom', 0.35);
    const geo = new THREE.TubeGeometry(curve, 24, radius, 4, false);
    const m = new THREE.Mesh(geo, cableMat);
    m.name = name;
    conduit.add(m);
  }
  addConduit([[-2.55, 0.16, -0.52], [-2.5, 0.55, -0.42], [-2.45, 1.25, -0.18],
    [-2.35, 1.86, -0.11], [-1.2, 1.92, -0.11], [0.8, 1.94, -0.11],
    [2.25, 2.6, -0.12], [2.4, 4.2, -0.12], [2.28, 5.78, -0.11]], 0.022,
    'HappyEndingsConduitA');
  addConduit([[-2.1, 1.84, -0.13], [-1.3, 2.2, -0.13], [-0.4, 2.2, -0.13],
    [0.45, 2.55, -0.13], [0.5, 3.4, -0.13]], 0.016, 'HappyEndingsConduitB');
  addBox(conduit, 0.34, 0.26, 0.12, darkMat, 0.5, 3.35, -0.14, 'HappyEndingsJunctionBox');
  addBox(conduit, 0.18, 0.1, 0.05, rustMat, 0.5, 3.35, -0.08, 'HappyEndingsJunctionLatch');
  group.add(conduit);

  /* ---------- crisp pixelated emissive neon lettering planes ---------- */
  const cyanTex = makeTextTexture([
    { text: 'HAPPY', color: '#00f0ff', outline: '#043b42', cx: 344, cy: 37, maxW: 300, maxH: 46 },
    { text: 'ENDINGS', color: '#00f0ff', outline: '#043b42', cx: 344, cy: 84, maxW: 318, maxH: 46 }
  ]);
  const pinkTex = makeTextTexture([
    { text: 'MASSAGE', color: '#ff2a85', outline: '#4b0c27', cx: 344, cy: 130, maxW: 316, maxH: 42 },
    { text: 'THERAPY, LLC', color: '#ff2a85', outline: '#4b0c27', cx: 344, cy: 166, maxW: 300, maxH: 28 }
  ]);
  const yellowTex = makeTextTexture([
    { text: '24/7', color: '#ffe600', outline: '#4a3b05', cx: 258, cy: 216, maxW: 150, maxH: 40 }
  ]);
  const greenTex = makeTextTexture([
    { text: '$100/HR', color: '#2bff4b', outline: '#073d14', cx: 414, cy: 216, maxW: 176, maxH: 40 }
  ]);
  const faceW = 7.34;
  const faceH = faceW * 0.5;
  const faceGeo = new THREE.PlaneGeometry(faceW, faceH);
  const faceY = FRAME_BOTTOM + FRAME_H * 0.5;

  const cyanMat = neonMaterial(cyanTex, CYAN_OFF, 'happyEndingsNeonCyan');
  const pinkMat = neonMaterial(pinkTex, PINK_OFF, 'happyEndingsNeonPink');
  const yellowMat = neonMaterial(yellowTex, YELLOW_OFF, 'happyEndingsNeonYellow');
  const greenMat = neonMaterial(greenTex, GREEN_OFF, 'happyEndingsNeonGreen');

  function addFacePlane(mat, name) {
    const m = new THREE.Mesh(faceGeo, mat);
    m.position.set(0, faceY, FACE_Z);
    m.name = name;
    m.castShadow = false;
    m.receiveShadow = false;
    group.add(m);
    return m;
  }
  addFacePlane(cyanMat, 'HappyEndingsCyanLetters');
  addFacePlane(pinkMat, 'HappyEndingsPinkLetters');
  addFacePlane(yellowMat, 'HappyEndingsYellowRate');
  addFacePlane(greenMat, 'HappyEndingsGreenRate');

  /* ---------- hot-pink neon pin-up silhouette tubes ---------- */
  const pinkTubeMat = tubeMaterial(PINK_ON, PINK_OFF, 'happyEndingsNeonPinkTube');
  const pinkSputterMat = tubeMaterial(PINK_ON, PINK_OFF, 'happyEndingsNeonPinkTubeSputter');
  buildPinup(group, pinkTubeMat, pinkSputterMat);

  /* ---------- single lightweight rooftop bounce light ---------- */
  const glowLight = new THREE.PointLight(0xff4fd8, 0, 14, 2);
  glowLight.position.set(0, faceY + 0.1, 1.25);
  glowLight.castShadow = false;
  glowLight.name = 'HappyEndingsRooftopGlow';
  glowLight.visible = false;
  group.add(glowLight);

  /* ---------- day / night & flashing neon animation ---------- */
  let night = opts.isNight === true;
  let nightInitialized = false;
  let lastElapsed = 0;
  let nextSputter = 5.2 + Math.random() * 2.5;
  let sputterUntil = 0;

  function setTextMaterial(mat, on, offColor, intensity) {
    if (!on) {
      mat.color.setHex(offColor);
      mat.emissiveIntensity = night ? 0.04 : 0.15;
      return;
    }
    mat.color.setHex(0xffffff);
    mat.emissiveIntensity = intensity;
  }
  function setTubeMaterial(mat, on, color, offColor, intensity) {
    if (!on) {
      mat.color.setHex(offColor);
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0;
      return;
    }
    mat.color.setHex(color);
    mat.emissive.setHex(color);
    mat.emissiveIntensity = intensity;
  }

  function applyAnimation(elapsed) {
    const t = Math.max(0, Number(elapsed) || 0);
    if (!night) {
      // Day mode: dim unlit glass tubes and films, no rooftop glow.
      setTextMaterial(cyanMat, false, CYAN_OFF, 0.15);
      setTextMaterial(pinkMat, false, PINK_OFF, 0.15);
      setTextMaterial(yellowMat, false, YELLOW_OFF, 0.15);
      setTextMaterial(greenMat, false, GREEN_OFF, 0.15);
      setTubeMaterial(pinkTubeMat, false, PINK_ON, PINK_OFF, 0);
      setTubeMaterial(pinkSputterMat, false, PINK_ON, PINK_OFF, 0);
      glowLight.visible = false;
      glowLight.intensity = 0;
      return;
    }

    // Occasional electrical sputter on one nib of the pin-up tube every 5-8s.
    if (t >= nextSputter && t > sputterUntil) {
      sputterUntil = t + 0.18 + Math.random() * 0.16;
      nextSputter = t + 5.0 + Math.random() * 3.0;
    }
    const sputtering = t < sputterUntil;
    const sputterOn = sputtering ? (Math.floor(t * 42) % 2 === 0) : true;

    // Cyan HAPPY ENDINGS: steady with a faint 60-ish power hum.
    const hum = 1.92 + Math.sin(t * 19.0) * 0.055 + Math.sin(t * 7.3) * 0.03;
    setTextMaterial(cyanMat, true, CYAN_OFF, hum);

    // Pink MASSAGE THERAPY, LLC: smooth pulse / alternate glow.
    const pinkPulse = 1.42 + (0.5 + 0.5 * Math.sin(t * 2.7 - 0.5)) * 0.68;
    setTextMaterial(pinkMat, true, PINK_OFF, pinkPulse);
    setTubeMaterial(pinkTubeMat, true, PINK_ON, PINK_OFF, pinkPulse * 0.95);
    setTubeMaterial(pinkSputterMat, sputterOn, PINK_ON, PINK_OFF, pinkPulse * 0.7);

    // 24/7 (yellow) and $100/HR (green) alternate each 0.6s.
    const tick = Math.floor(t / 0.6) % 2;
    const yellowOn = tick === 0;
    const greenOn = tick === 1;
    setTextMaterial(yellowMat, yellowOn, YELLOW_OFF, 1.72 + (yellowOn ? 0.18 : 0));
    setTextMaterial(greenMat, greenOn, GREEN_OFF, 1.72 + (greenOn ? 0.18 : 0));

    // A subtle whole-sign extra flash when the two rates swap.
    const swapFlash = (t % 0.6) < 0.055 ? 0.28 : 0;
    if (swapFlash > 0) {
      cyanMat.emissiveIntensity += swapFlash;
      pinkMat.emissiveIntensity += swapFlash;
    }

    // Single rooftop glow light tinted magenta/cyan, pulsing with the rates.
    glowLight.visible = true;
    glowLight.color.setHex(tick === 0 ? 0xff4fd8 : 0x49d9ff);
    glowLight.intensity = 1.15 + 0.25 * Math.sin(t * 2.7) + swapFlash * 1.2 + (sputtering ? -0.25 : 0);
  }

  function setNightMode(isNight) {
    const n = !!isNight;
    if (nightInitialized && n === night) return night;
    night = n;
    nightInitialized = true;
    group.userData.isNight = night;
    applyAnimation(lastElapsed);
    return night;
  }

  function update(elapsedTime, isNight) {
    if (typeof isNight === 'boolean' && (!nightInitialized || isNight !== night)) {
      setNightMode(isNight);
    }
    lastElapsed = Math.max(0, Number(elapsedTime) || 0);
    applyAnimation(lastElapsed);
  }

  /* ---------- disposal ---------- */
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
        m.dispose();
      });
    });
    if (rustTex && !texs.has(rustTex)) { texs.add(rustTex); rustTex.dispose(); }
    if (group.parent) group.parent.remove(group);
  }

  if (opts.position && isFinite(Number(opts.position.x))) {
    group.position.set(Number(opts.position.x) || 0,
      Number(opts.position.y) || 0, Number(opts.position.z) || 0);
  }
  if (isFinite(Number(opts.x))) group.position.x = Number(opts.x);
  if (isFinite(Number(opts.y))) group.position.y = Number(opts.y);
  if (isFinite(Number(opts.z))) group.position.z = Number(opts.z);
  if (isFinite(Number(opts.rotationY))) group.rotation.y = Number(opts.rotationY);
  if (opts.parent && typeof opts.parent.add === 'function') opts.parent.add(group);

  setNightMode(opts.isNight === true);
  applyAnimation(0);

  group.update = update;
  group.setNightMode = setNightMode;
  group.dispose = dispose;
  group.mountSignOnRoof = function (buildingMesh, mountOpts) {
    return mountSignOnRoof(group, buildingMesh, mountOpts);
  };
  group.userData.isNight = night;
  group.userData.update = update;
  group.userData.setNightMode = setNightMode;
  group.userData.dispose = dispose;
  group.userData.info = {
    frameWidth: FRAME_W,
    frameHeight: FRAME_H,
    legHeight: FRAME_BOTTOM,
    totalWidth: FRAME_W,
    totalHeight: FRAME_TOP,
    cyanMat: cyanMat,
    pinkMat: pinkMat,
    yellowMat: yellowMat,
    greenMat: greenMat,
    pinupTubeMat: pinkTubeMat,
    glowLight: glowLight
  };

  group.userData.batchableRoot = true;
  group.traverse(function (o) {
    o.userData = o.userData || {};
    o.userData.happyEndingsNeonSign = true;
  });
  return group;
}

export function mountSignOnRoof(signGroup, buildingMesh, options = { edgeOffset: 1.2, facing: 'south', lateralOffset: 0 }) {
  if (!signGroup) return signGroup;
  const opts = Object.assign({ edgeOffset: 1.2, facing: 'south', lateralOffset: 0 }, options || {});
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
  const edgeOffset = isFinite(Number(opts.edgeOffset)) ? Number(opts.edgeOffset) : 1.2;
  const lateral = isFinite(Number(opts.lateralOffset)) ? Number(opts.lateralOffset) : 0;
  const elevation = isFinite(Number(opts.elevationOffset)) ? Number(opts.elevationOffset) : 0;
  const facing = String(opts.facing || 'south').toLowerCase();
  let x = center.x, z = center.z, yaw = 0;
  if (facing === 'north') {
    x = center.x + lateral;
    z = box.min.z + edgeOffset;
    yaw = Math.PI;
  } else if (facing === 'east') {
    x = box.max.x - edgeOffset;
    z = center.z + lateral;
    yaw = Math.PI / 2;
  } else if (facing === 'west') {
    x = box.min.x + edgeOffset;
    z = center.z + lateral;
    yaw = -Math.PI / 2;
  } else {
    x = center.x + lateral;
    z = box.max.z - edgeOffset;
    yaw = 0;
  }
  signGroup.position.set(x, box.max.y + elevation, z);
  signGroup.rotation.y = yaw;
  signGroup.updateMatrixWorld(true);
  signGroup.userData.edgeOffset = edgeOffset;
  signGroup.userData.facing = facing;
  signGroup.userData.lateralOffset = lateral;
  return signGroup;
}

export default createHappyEndingsNeonSign;
