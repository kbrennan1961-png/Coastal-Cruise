/* HappyEndingsSign.js
 * Self-contained, zero-dependency (standard "three" import only) PSX-style
 * backlit commercial storefront sign:
 *   HAPPY ENDINGS MASSAGE THERAPY, LLC
 *
 * Origin (0, 0, 0) is the back-centre of the four mounting brackets, so the
 * sign snaps flush against a building facade with position.z = wall surface.
 *
 * API:
 *   const sign = createHappyEndingsSign({ width, height, depth, position, rotationY, mountType });
 *   scene.add(sign);
 *   sign.setNightMode(true);   // or sign.setNightMode(isNight)
 *   sign.update(dt);           // advances fluorescent flicker / hum
 *   sign.dispose();
 */
import * as THREE from 'three';

const DEFAULT_WIDTH = 6.5;
const DEFAULT_HEIGHT = 1.15;
const DEFAULT_DEPTH = 0.35;
const FACE_W = 1024;
const FACE_H = 192;

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function pixelTexture(canvas, repeat) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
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

/* ---------- 1024 x 192 procedural sign face ---------- */
function makeFaceCanvas() {
  const c = makeCanvas(FACE_W, FACE_H);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;

  // Warm off-white translucent acrylic background.
  g.fillStyle = '#f4efe6';
  g.fillRect(0, 0, FACE_W, FACE_H);

  // Subtle inner-perimeter dirt / vignette. Four edge gradients keep the
  // middle bright and evenly readable like an aged backlit acrylic panel.
  const edge = 42;
  function edgeGradient(x0, y0, x1, y1, stops) {
    const grad = g.createLinearGradient(x0, y0, x1, y1);
    for (let i = 0; i < stops.length; i++) grad.addColorStop(stops[i][0], stops[i][1]);
    return grad;
  }
  g.fillStyle = edgeGradient(0, 0, 0, edge, [
    [0, 'rgba(92,82,66,0.30)'], [0.45, 'rgba(108,97,78,0.13)'], [1, 'rgba(120,108,86,0)']
  ]);
  g.fillRect(0, 0, FACE_W, edge);
  g.fillStyle = edgeGradient(0, FACE_H, 0, FACE_H - edge, [
    [0, 'rgba(82,71,56,0.34)'], [0.5, 'rgba(104,92,74,0.14)'], [1, 'rgba(120,108,86,0)']
  ]);
  g.fillRect(0, FACE_H - edge, FACE_W, edge);
  g.fillStyle = edgeGradient(0, 0, edge, 0, [
    [0, 'rgba(96,85,68,0.28)'], [0.6, 'rgba(116,103,82,0.10)'], [1, 'rgba(120,108,86,0)']
  ]);
  g.fillRect(0, 0, edge, FACE_H);
  g.fillStyle = edgeGradient(FACE_W, 0, FACE_W - edge, 0, [
    [0, 'rgba(96,85,68,0.28)'], [0.6, 'rgba(116,103,82,0.10)'], [1, 'rgba(120,108,86,0)']
  ]);
  g.fillRect(FACE_W - edge, 0, edge, FACE_H);

  // Pixel dither / grime flecks around the inner perimeter.
  const rnd = seeded(0x48454e44);
  for (let i = 0; i < 520; i++) {
    let x = Math.floor(rnd() * FACE_W);
    let y = Math.floor(rnd() * FACE_H);
    const d = Math.min(x, FACE_W - 1 - x, y, FACE_H - 1 - y);
    if (d > 34 && rnd() < 0.86) continue;
    g.fillStyle = rnd() < 0.55 ? 'rgba(112,98,76,0.16)' : 'rgba(74,63,48,0.12)';
    g.fillRect(x, y, rnd() < 0.25 ? 2 : 1, 1);
  }

  // Two faint horizontal warm-white fluorescent tube glow bars behind the
  // acrylic, with shadow gaps near their ends for uneven internal lighting.
  const tubes = [
    { y: 37, h: 11, x0: 92, x1: 932 },
    { y: 143, h: 11, x0: 92, x1: 932 }
  ];
  tubes.forEach(function (tube) {
    // Soft halo around the tube.
    const halo = g.createLinearGradient(0, tube.y - 9, 0, tube.y + tube.h + 9);
    halo.addColorStop(0, 'rgba(255,250,230,0)');
    halo.addColorStop(0.42, 'rgba(255,250,230,0.20)');
    halo.addColorStop(0.58, 'rgba(255,250,230,0.20)');
    halo.addColorStop(1, 'rgba(255,250,230,0)');
    g.fillStyle = halo;
    g.fillRect(tube.x0 + 10, tube.y - 9, tube.x1 - tube.x0 - 20, tube.h + 18);

    // Main fluorescent tube bar.
    g.fillStyle = 'rgba(255, 250, 230, 0.85)';
    g.fillRect(tube.x0, tube.y, tube.x1 - tube.x0, tube.h);
    g.fillStyle = 'rgba(255, 253, 242, 0.88)';
    g.fillRect(tube.x0 + 10, tube.y + 2, tube.x1 - tube.x0 - 20, Math.max(2, tube.h - 4));

    // Darker shadow gaps / end clips near both tube ends.
    g.fillStyle = 'rgba(104,95,80,0.30)';
    g.fillRect(tube.x0 - 2, tube.y - 2, 22, tube.h + 4);
    g.fillRect(tube.x1 - 20, tube.y - 2, 22, tube.h + 4);
    g.fillStyle = 'rgba(76,68,56,0.34)';
    g.fillRect(tube.x0 + 20, tube.y - 1, 7, tube.h + 2);
    g.fillRect(tube.x1 - 27, tube.y - 1, 7, tube.h + 2);
    g.fillStyle = 'rgba(240,232,212,0.35)';
    g.fillRect(tube.x0 + 29, tube.y + 1, 3, tube.h - 2);
    g.fillRect(tube.x1 - 34, tube.y + 1, 3, tube.h - 2);
  });

  // Bold condensed red block lettering, centred both horizontally and vertically.
  const text = 'HAPPY ENDINGS MASSAGE THERAPY, LLC';
  const family = '"Arial Narrow", "DejaVu Sans Condensed", "Liberation Sans Narrow", Impact, "Arial Black", sans-serif';
  let size = 118;
  do {
    g.font = '900 ' + size + 'px ' + family;
    if (g.measureText(text).width <= FACE_W - 78) break;
    size--;
  } while (size > 28);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // Slight condensed x-scale for a classic block storefront sign.
  g.save();
  g.translate(FACE_W * 0.5, FACE_H * 0.5 + 1);
  const natural = g.measureText(text).width || 1;
  const targetW = Math.min(FACE_W - 82, natural * 0.92);
  g.scale(targetW / natural, 1);
  g.fillStyle = '#c91414';
  g.fillText(text, 0, 0);
  g.restore();
  // Fine pixel wear in the red ink so it sits in the acrylic rather than
  // looking like a flat vector overlay.
  const wear = seeded(0x52454431);
  g.fillStyle = 'rgba(244,239,230,0.22)';
  for (let i = 0; i < 170; i++) {
    const x = 48 + Math.floor(wear() * (FACE_W - 96));
    const y = 55 + Math.floor(wear() * 82);
    g.fillRect(x, y, 1 + (wear() < 0.2 ? 1 : 0), 1);
  }
  return c;
}

function makeTubeFlickerCanvas() {
  const c = makeCanvas(FACE_W, FACE_H);
  const g = c.getContext('2d');
  // Only the right half of the upper tube is separately animated.
  const y = 37, h = 11, x0 = 520, x1 = 932;
  const halo = g.createLinearGradient(0, y - 8, 0, y + h + 8);
  halo.addColorStop(0, 'rgba(255,250,230,0)');
  halo.addColorStop(0.45, 'rgba(255,250,230,0.25)');
  halo.addColorStop(0.55, 'rgba(255,250,230,0.25)');
  halo.addColorStop(1, 'rgba(255,250,230,0)');
  g.fillStyle = halo;
  g.fillRect(x0, y - 8, x1 - x0, h + 16);
  g.fillStyle = 'rgba(255, 250, 230, 0.85)';
  g.fillRect(x0, y, x1 - x0, h);
  g.fillStyle = 'rgba(255,253,244,0.75)';
  g.fillRect(x0 + 6, y + 2, x1 - x0 - 12, Math.max(2, h - 4));
  return c;
}

/* ---------- dark weathered metal cabinet texture ---------- */
function makeGrimeCanvas() {
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#222426';
  g.fillRect(0, 0, 64, 64);
  const rnd = seeded(0x48454e44 ^ 0x9e3779b9);
  for (let i = 0; i < 620; i++) {
    const x = Math.floor(rnd() * 64), y = Math.floor(rnd() * 64);
    const r = rnd();
    if (r < 0.26) g.fillStyle = 'rgba(12,13,14,0.62)';
    else if (r < 0.48) g.fillStyle = 'rgba(52,55,57,0.50)';
    else if (r < 0.64) g.fillStyle = 'rgba(80,54,38,0.44)';
    else if (r < 0.77) g.fillStyle = 'rgba(112,68,42,0.34)';
    else g.fillStyle = 'rgba(96,100,101,0.24)';
    g.fillRect(x, y, rnd() < 0.18 ? 2 : 1, 1);
  }
  // A few short vertical rust/grime streaks.
  for (let i = 0; i < 9; i++) {
    const x = Math.floor(rnd() * 64);
    const y = Math.floor(rnd() * 40);
    g.fillStyle = rnd() < 0.5 ? 'rgba(94,57,35,0.42)' : 'rgba(8,9,10,0.45)';
    g.fillRect(x, y, 1 + (rnd() < 0.3 ? 1 : 0), 5 + Math.floor(rnd() * 13));
  }
  g.fillStyle = 'rgba(120,126,128,0.13)';
  g.fillRect(0, 0, 64, 1);
  g.fillRect(0, 0, 1, 64);
  return c;
}

function makeWallGlowCanvas() {
  const c = makeCanvas(96, 64);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, 96, 64);
  const grad = g.createRadialGradient(48, 22, 2, 48, 26, 58);
  grad.addColorStop(0, 'rgba(255,246,224,0.62)');
  grad.addColorStop(0.42, 'rgba(255,240,204,0.30)');
  grad.addColorStop(0.78, 'rgba(255,232,184,0.10)');
  grad.addColorStop(1, 'rgba(255,232,184,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 96, 64);
  return c;
}

function addBox(parent, w, h, d, mat, x, y, z, name) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (name) mesh.name = name;
  parent.add(mesh);
  return mesh;
}

export function createHappyEndingsSign(options = {}) {
  const opts = options || {};
  const W = Number(opts.width) > 0 ? Number(opts.width) : DEFAULT_WIDTH;
  const H = Number(opts.height) > 0 ? Number(opts.height) : DEFAULT_HEIGHT;
  const D = Number(opts.depth) > 0 ? Number(opts.depth) : DEFAULT_DEPTH;
  const mountType = String(opts.mountType || 'wall');

  const group = new THREE.Group();
  group.name = opts.name || 'HappyEndingsSign';

  const faceCanvas = makeFaceCanvas();
  const faceTex = pixelTexture(faceCanvas, false);
  const grimeTex = pixelTexture(makeGrimeCanvas(), true);
  grimeTex.repeat.set(3, 2);
  const flickerTex = pixelTexture(makeTubeFlickerCanvas(), false);

  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    emissiveMap: faceTex,
    emissive: new THREE.Color(0xfff6e0),
    emissiveIntensity: 0.25,
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.02,
    flatShading: true
  });
  faceMat.name = 'happyEndingsBacklitAcrylic';

  const cabinetMat = new THREE.MeshStandardMaterial({
    map: grimeTex,
    color: 0xffffff,
    roughness: 0.82,
    metalness: 0.38,
    flatShading: true
  });
  cabinetMat.name = 'happyEndingsWeatheredCabinet';

  const frameMat = new THREE.MeshStandardMaterial({
    map: grimeTex,
    color: 0xbfc2c4,
    roughness: 0.72,
    metalness: 0.52,
    flatShading: true
  });
  frameMat.name = 'happyEndingsWeatheredFrame';

  const bracketMat = new THREE.MeshStandardMaterial({
    map: grimeTex,
    color: 0xb0b3b5,
    roughness: 0.86,
    metalness: 0.48,
    flatShading: true
  });
  bracketMat.name = 'happyEndingsMountingBracket';

  const boltMat = new THREE.MeshStandardMaterial({
    color: 0x5f6467,
    roughness: 0.55,
    metalness: 0.8,
    flatShading: true
  });
  boltMat.name = 'happyEndingsBracketBolt';

  /* ---------- outer cabinet + blocky frame rails ---------- */
  const bracketDepth = 0.065;
  const cabinetBack = bracketDepth;
  const cabD = Math.max(0.08, D - cabinetBack);
  const cabCenterZ = cabinetBack + cabD * 0.5;
  const cabinet = addBox(group, W, H, cabD, cabinetMat, 0, 0, cabCenterZ, 'HappyEndingsCabinet');
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;

  const railT = Math.max(0.06, Math.min(0.12, H * 0.095));
  const railD = Math.max(0.05, Math.min(0.12, D * 0.3));
  const railZ = D - railD * 0.5;
  addBox(group, W, railT, railD, frameMat, 0, H * 0.5 - railT * 0.5, railZ, 'HappyEndingsFrameTop');
  addBox(group, W, railT, railD, frameMat, 0, -H * 0.5 + railT * 0.5, railZ, 'HappyEndingsFrameBottom');
  addBox(group, railT, H - railT * 2, railD, frameMat, -W * 0.5 + railT * 0.5, 0, railZ, 'HappyEndingsFrameLeft');
  addBox(group, railT, H - railT * 2, railD, frameMat, W * 0.5 - railT * 0.5, 0, railZ, 'HappyEndingsFrameRight');

  // A slightly recessed dark inner lip frames the acrylic face.
  const lipT = Math.max(0.025, railT * 0.34);
  const lipZ = D + 0.004;
  const innerW = W - railT * 2 - 0.02;
  const innerH = H - railT * 2 - 0.02;
  addBox(group, innerW, lipT, 0.045, bracketMat, 0, innerH * 0.5 - lipT * 0.5, lipZ - 0.025, 'HappyEndingsFaceLipTop');
  addBox(group, innerW, lipT, 0.045, bracketMat, 0, -innerH * 0.5 + lipT * 0.5, lipZ - 0.025, 'HappyEndingsFaceLipBottom');

  /* ---------- acrylic sign face (1024x192 texture, slight PSX stretch) ---------- */
  const faceH = Math.max(0.12, H - railT * 2 - 0.025);
  let faceW = Math.min(W - railT * 2 - 0.025, faceH * (FACE_W / FACE_H) * 1.12);
  if (!(faceW > 0.1)) faceW = W * 0.86;
  const faceZ = D + 0.006;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(faceW, faceH), faceMat);
  face.position.set(0, 0, faceZ);
  face.name = 'HappyEndingsSignFace';
  face.castShadow = false;
  face.receiveShadow = false;
  group.add(face);

  // Extra subtle emissive tube flicker overlay on the right half of the upper tube.
  const flickerMat = new THREE.MeshBasicMaterial({
    map: flickerTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false
  });
  flickerMat.name = 'happyEndingsTubeFlickerOverlay';
  const flickerPlane = new THREE.Mesh(new THREE.PlaneGeometry(faceW, faceH), flickerMat);
  flickerPlane.position.set(0, 0, faceZ + 0.004);
  flickerPlane.name = 'HappyEndingsTubeFlicker';
  flickerPlane.renderOrder = 2;
  group.add(flickerPlane);

  /* ---------- four blocky rear mounting brackets (2 top, 2 bottom) ---------- */
  const brackets = new THREE.Group();
  brackets.name = 'HappyEndingsMountingBrackets';
  group.add(brackets);
  const bx = Math.min(W * 0.34, W * 0.5 - 0.55);
  const by = H * 0.31;
  const positions = [
    [-bx, by, 'TopLeft'], [bx, by, 'TopRight'],
    [-bx, -by, 'BottomLeft'], [bx, -by, 'BottomRight']
  ];
  positions.forEach(function (p) {
    const isTop = p[1] > 0;
    const b = new THREE.Group();
    b.name = 'HappyEndingsBracket' + p[2];
    b.position.set(p[0], p[1], 0);
    // Wall plate at the rear plane (z=0 .. bracketDepth).
    addBox(b, 0.42, 0.20, bracketDepth, bracketMat, 0, 0, bracketDepth * 0.5,
      'HappyEndingsBracketWallPlate');
    // Blocky arm bridging the wall plate and cabinet back.
    addBox(b, 0.24, 0.15, Math.max(0.09, bracketBack()), bracketMat, 0, isTop ? -0.045 : 0.045,
      bracketDepth + Math.max(0.04, bracketBack()) * 0.5, 'HappyEndingsBracketArm');
    // Small gusset under/over the arm for the chunky PSX silhouette.
    addBox(b, 0.13, 0.075, 0.075, bracketMat, 0, isTop ? -0.015 : 0.015, bracketDepth + 0.03,
      'HappyEndingsBracketGusset');
    // Two visible wall bolts.
    [-0.125, 0.125].forEach(function (bxp) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.026, 6), boltMat);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(bxp, 0, 0.013);
      bolt.name = 'HappyEndingsBracketBolt';
      b.add(bolt);
    });
    brackets.add(b);
  });
  function bracketBack() { return cabinetBack + 0.025; }

  /* ---------- night glow light ---------- */
  const enableLight = opts.enableLight !== false;
  let glowLight = null;
  if (enableLight) {
    glowLight = new THREE.PointLight(0xfff6e0, 0, 8, 2);
    glowLight.name = 'HappyEndingsSignPointLight';
    glowLight.castShadow = false;
    // Downward-facing wash below the cabinet, low range / decay 2.
    glowLight.position.set(0, -H * 0.30, D + 0.42);
    glowLight.visible = false;
    group.add(glowLight);
  }

  // Cheap additive wall-wash plane (works even when the project's low-end
  // lighting budget suppresses decorative PointLights). Mounted just in front
  // of the wall, behind the cabinet, washing downward below the sign.
  const glowTex = pixelTexture(makeWallGlowCanvas(), false);
  const wallGlowMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: 0xfff6e0,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false
  });
  wallGlowMat.name = 'happyEndingsWallGlow';
  const wallGlowGeo = new THREE.PlaneGeometry(
    Math.max(1.2, W * 1.22), Math.max(0.5, H * 2.35));
  wallGlowGeo.translate(0, -H * 1.08, 0.018);
  wallGlowGeo.computeBoundingSphere();
  // Keep the additive wash out of tight sign-footprint measurements while
  // retaining its true culling sphere for drawing.
  wallGlowGeo.boundingBox = new THREE.Box3(
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0));
  const wallGlow = new THREE.Mesh(wallGlowGeo, wallGlowMat);
  wallGlow.name = 'HappyEndingsWallGlow';
  wallGlow.visible = false;
  wallGlow.renderOrder = 1;
  group.add(wallGlow);

  /* ---------- day / night state ---------- */
  let night = opts.isNight === true;
  let initialized = false;
  let elapsed = 0;
  let nextFlicker = 2.8 + Math.random() * 4.5;
  let flickerUntil = 0;

  function applyStaticState() {
    if (night) {
      faceMat.emissive.setHex(0xfff6e0);
      faceMat.emissiveIntensity = 1.35;
      if (glowLight) {
        glowLight.visible = true;
        glowLight.color.setHex(0xfff6e0);
        glowLight.intensity = 0.72;
      }
      wallGlow.visible = true;
      wallGlowMat.opacity = 0.46;
      flickerMat.opacity = 0.42;
      flickerPlane.visible = true;
    } else {
      faceMat.emissive.setHex(0xfff6e0);
      faceMat.emissiveIntensity = 0.25;
      if (glowLight) {
        glowLight.visible = false;
        glowLight.intensity = 0;
      }
      wallGlow.visible = false;
      wallGlowMat.opacity = 0;
      flickerMat.opacity = 0;
      flickerPlane.visible = false;
    }
    group.userData.isNight = night;
  }

  function setNightMode(isNight) {
    const n = !!isNight;
    if (initialized && n === night) return night;
    night = n;
    initialized = true;
    applyStaticState();
    return night;
  }

  function update(dt, isNight) {
    if (typeof isNight === 'boolean') setNightMode(isNight);
    const step = Math.max(0, Math.min(0.25, Number(dt) || 0));
    elapsed += step;
    if (!night) {
      // Keep day emissive exactly at the requested low level.
      faceMat.emissiveIntensity = 0.25;
      if (glowLight) { glowLight.visible = false; glowLight.intensity = 0; }
      wallGlow.visible = false;
      wallGlowMat.opacity = 0;
      flickerMat.opacity = 0;
      flickerPlane.visible = false;
      return faceMat.emissiveIntensity;
    }
    // Occasional short ballast flicker on the one separately-driven tube.
    if (elapsed >= nextFlicker && elapsed > flickerUntil) {
      flickerUntil = elapsed + 0.10 + Math.random() * 0.14;
      nextFlicker = elapsed + 3.8 + Math.random() * 5.2;
    }
    const dipping = elapsed < flickerUntil;
    const flickerTick = dipping ? (Math.sin(elapsed * 92) > 0.1 ? 0.68 : 0.22) : 1;
    const hum = Math.sin(elapsed * 47.0) * 0.012 + Math.sin(elapsed * 7.3 + 0.8) * 0.008;
    faceMat.emissiveIntensity = 1.35 * (1 + hum) * (dipping ? 0.965 : 1);
    flickerMat.opacity = (0.42 + Math.sin(elapsed * 53.0) * 0.035) * flickerTick;
    if (glowLight) {
      glowLight.intensity = 0.72 * (1 + hum * 1.6) * (dipping ? 0.9 : 1);
    }
    wallGlow.visible = true;
    wallGlowMat.opacity = 0.46 * (1 + hum * 2.2) * (dipping ? 0.88 : 1);
    return faceMat.emissiveIntensity;
  }

  /* ---------- optional static collider, only at player/vehicle height ---------- */
  function computeColliderBox() {
    const box = new THREE.Box3(
      new THREE.Vector3(-W * 0.5 - 0.04, -H * 0.5 - 0.04, 0),
      new THREE.Vector3(W * 0.5 + 0.04, H * 0.5 + 0.04, D + 0.05)
    );
    group.updateMatrixWorld(true);
    return box.applyMatrix4(group.matrixWorld);
  }

  function registerCollider(force) {
    const box = computeColliderBox();
    group.userData.colliderBox = box;
    if (!force && !(box.min.y >= -0.5 && box.min.y <= 3.25 && box.max.y >= 0.15)) return box;
    if (typeof CC !== 'undefined' && CC.World && CC.World.obstacles) {
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const obstacle = {
        x: center.x, z: center.z,
        hx: Math.max(0.1, size.x * 0.5), hz: Math.max(0.1, size.z * 0.5),
        box: true, r: Math.hypot(size.x, size.z) * 0.5,
        y: box.min.y, solidHeight: Math.max(0.1, size.y),
        type: 'sign', signCollider: true
      };
      CC.World.obstacles.push(obstacle);
      group.userData.colliderObstacle = obstacle;
      if (CC.Solid && CC.Solid.reset) CC.Solid.reset();
    }
    return box;
  }

  function dispose() {
    const geos = new Set(), mats = new Set(), texs = new Set();
    group.traverse(function (o) {
      if (o.geometry) geos.add(o.geometry);
      const list = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      list.forEach(function (m) { if (m) mats.add(m); });
    });
    geos.forEach(function (g) { if (g.dispose) g.dispose(); });
    mats.forEach(function (m) {
      ['map', 'emissiveMap'].forEach(function (k) {
        if (m[k] && !texs.has(m[k])) { texs.add(m[k]); m[k].dispose(); }
      });
      if (m.dispose) m.dispose();
    });
    if (!texs.has(faceTex)) faceTex.dispose();
    if (!texs.has(grimeTex)) grimeTex.dispose();
    if (!texs.has(flickerTex)) flickerTex.dispose();
    if (group.parent) group.parent.remove(group);
  }

  /* ---------- transforms / public API ---------- */
  const pos = opts.position;
  if (pos && typeof pos === 'object' && isFinite(Number(pos.x))) {
    group.position.set(Number(pos.x) || 0, Number(pos.y) || 0, Number(pos.z) || 0);
  }
  if (isFinite(Number(opts.x))) group.position.x = Number(opts.x);
  if (isFinite(Number(opts.y))) group.position.y = Number(opts.y);
  if (isFinite(Number(opts.z))) group.position.z = Number(opts.z);
  if (isFinite(Number(opts.rotationY))) group.rotation.y = Number(opts.rotationY);
  if (opts.parent && typeof opts.parent.add === 'function') opts.parent.add(group);

  group.userData.width = W;
  group.userData.height = H;
  group.userData.depth = D;
  group.userData.mountType = mountType;
  group.userData.origin = 'back-center-mount';
  group.userData.faceCanvas = faceCanvas;
  group.userData.faceTexture = faceTex;
  group.userData.faceMaterial = faceMat;
  group.userData.cabinetMaterial = cabinetMat;
  group.userData.frameMaterial = frameMat;
  group.userData.bracketMaterial = bracketMat;
  group.userData.mountingBrackets = brackets;
  group.userData.glowLight = glowLight;
  group.userData.batchableRoot = true;
  wallGlow.userData = wallGlow.userData || {};
  wallGlow.userData.dynamic = true;
  if (typeof flickerPlane !== 'undefined' && flickerPlane) {
    flickerPlane.userData = flickerPlane.userData || {};
    flickerPlane.userData.dynamic = true;
  }
  group.userData.wallGlow = wallGlow;
  group.userData.wallGlowMaterial = wallGlowMat;
  group.userData.flickerOverlay = flickerPlane;

  group.setNightMode = setNightMode;
  group.update = update;
  group.dispose = dispose;
  group.registerCollider = registerCollider;
  group.getColliderBox = computeColliderBox;

  setNightMode(opts.isNight === true);

  // Automatic player/vehicle-height collider registration unless disabled.
  if (opts.collider !== false && (opts.collider === true || opts.registerCollider === true)) {
    registerCollider(true);
  } else if (opts.collider == null) {
    // Defer height test until the caller has placed the sign if not yet done.
    const box = computeColliderBox();
    if (box.min.y >= -0.5 && box.max.y <= 3.35) registerCollider(false);
  }

  return group;
}

export default createHappyEndingsSign;
