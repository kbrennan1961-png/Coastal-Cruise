/* NorthCarolinaPortsSign.js
 * Self-contained ES6 module - standard "three" import only.
 * Procedural 1998 PSX-style internally backlit NORTH CAROLINA PORTS pole sign.
 */
import * as THREE from 'three';

const TEX_W = 256;
const TEX_H = 192;

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function configureTexture(tex, repeat) {
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function concreteTexture() {
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#8f928c';
  g.fillRect(0, 0, 64, 64);
  let seed = 4411;
  for (let i = 0; i < 520; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % 64;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed % 64;
    const v = 112 + ((seed >>> 8) % 48);
    g.fillStyle = `rgb(${v},${v + 2},${v - 4})`;
    g.fillRect(x, y, 1 + (i % 2), 1);
  }
  // Weather streaks, hairline cracks and damp bottom grime.
  g.fillStyle = 'rgba(50,54,50,0.38)';
  g.fillRect(11, 9, 1, 27);
  g.fillRect(31, 26, 1, 20);
  g.fillRect(48, 7, 1, 34);
  g.fillRect(0, 57, 64, 7);
  g.fillStyle = 'rgba(185,190,180,0.32)';
  g.fillRect(20, 14, 1, 18);
  g.fillRect(42, 35, 1, 15);
  return configureTexture(new THREE.CanvasTexture(c), true);
}

function steelTexture() {
  const c = makeCanvas(64, 128);
  const g = c.getContext('2d');
  g.fillStyle = '#7d888c';
  g.fillRect(0, 0, 64, 128);
  let seed = 7331;
  for (let i = 0; i < 750; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % 64;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed % 128;
    const kind = (seed >>> 9) % 10;
    if (kind === 0) g.fillStyle = 'rgba(112,73,45,0.5)';        // rust
    else if (kind < 3) g.fillStyle = 'rgba(46,53,56,0.45)';     // grime
    else if (kind < 6) g.fillStyle = 'rgba(56,64,67,0.35)';
    else {
      const v = 136 + ((seed >>> 4) % 44);
      g.fillStyle = `rgba(${v},${v + 5},${v + 7},0.45)`;
    }
    g.fillRect(x, y, 1, 1 + (kind > 7 ? 2 : 0));
  }
  // Long vertical galvanized streaks and panel seams.
  g.fillStyle = 'rgba(45,53,56,0.4)';
  g.fillRect(13, 0, 2, 128);
  g.fillRect(47, 0, 1, 128);
  g.fillStyle = 'rgba(180,190,192,0.28)';
  g.fillRect(14, 0, 1, 128);
  g.fillRect(0, 31, 64, 1);
  g.fillRect(0, 95, 64, 1);
  return configureTexture(new THREE.CanvasTexture(c), true);
}

function drawFaceArtwork(g, emissive) {
  if (emissive) {
    g.fillStyle = '#000000';
    g.fillRect(0, 0, TEX_W, TEX_H);
  } else {
    g.fillStyle = '#060d14';
    g.fillRect(0, 0, TEX_W, TEX_H);
    // Subtle PS1 dithering / grain in the dark navy background.
    for (let y = 0; y < TEX_H; y += 2) {
      for (let x = 0; x < TEX_W; x += 2) {
        const h = ((x * 7 + y * 13) ^ (x * y)) & 31;
        if (h < 4) {
          g.fillStyle = h < 2 ? 'rgba(15,32,48,0.32)' : 'rgba(5,11,17,0.55)';
          g.fillRect(x, y, 2, 2);
        }
      }
    }
  }

  const white = emissive ? '#ffffff' : '#f3f7fb';
  const blueA = '#00a8e8';
  const blueB = '#19b5fe';
  const family = 'Impact, "Arial Narrow", "Arial Black", "DejaVu Sans Condensed", sans-serif';

  function line(text, x, cy, maxW, maxSize, color) {
    let size = maxSize;
    do {
      g.font = `900 ${size}px ${family}`;
      if (g.measureText(text).width <= maxW) break;
      size--;
    } while (size > 12);
    g.font = `900 ${size}px ${family}`;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = color;
    if (!emissive) {
      g.fillStyle = 'rgba(0,0,0,0.55)';
      g.fillText(text, x + 1.5, cy + 1.5, maxW);
    }
    g.fillStyle = color;
    g.fillText(text, x, cy, maxW);
    return { width: g.measureText(text).width, size };
  }

  const x = 14;
  line('NORTH', x, 32, 150, 48, white);
  line('CAROLINA', x, 77, 196, 48, white);
  const ports = line('PORTS', x, 122, 142, 48, white);
  // Small registered mark at upper-right of PORTS.
  g.font = 'bold 13px Arial, "DejaVu Sans", sans-serif';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillStyle = white;
  g.fillText('\u00ae', x + ports.width + 2, 122 - ports.size * 0.36);

  // Three layered cyan-blue wave curves sweeping under/right of PORTS.
  function waveBand(baseY, thickness, color, phase) {
    const x0 = 12, x1 = 244;
    const cp1x = 70 + phase, cp2x = 158;
    const top1 = baseY - 15 - phase * 0.35;
    const top2 = baseY + 11 + phase * 0.5;
    const endTop = baseY - 9 - phase * 0.3;
    const bot1 = top1 + thickness;
    const bot2 = top2 + thickness;
    const endBot = endTop + thickness;
    g.beginPath();
    g.moveTo(x0, baseY);
    g.bezierCurveTo(cp1x, top1, cp2x, top2, x1, endTop);
    g.lineTo(x1, endBot);
    g.bezierCurveTo(cp2x, bot2, cp1x, bot1, x0, baseY + thickness);
    g.closePath();
    g.fillStyle = color;
    g.fill();
  }
  waveBand(146, 9, blueA, 0);
  waveBand(161, 9, blueB, 8);
  waveBand(176, 9, blueA, 16);
}

function signalTextures() {
  const colorCanvas = makeCanvas(TEX_W, TEX_H);
  const colorCtx = colorCanvas.getContext('2d');
  colorCtx.imageSmoothingEnabled = false;
  drawFaceArtwork(colorCtx, false);

  const emissiveCanvas = makeCanvas(TEX_W, TEX_H);
  const emissiveCtx = emissiveCanvas.getContext('2d');
  emissiveCtx.imageSmoothingEnabled = false;
  drawFaceArtwork(emissiveCtx, true);

  return {
    color: configureTexture(new THREE.CanvasTexture(colorCanvas), false),
    emissive: configureTexture(new THREE.CanvasTexture(emissiveCanvas), false)
  };
}

function psxJitterHook(material, resolution) {
  material.onBeforeCompile = function (shader) {
    shader.uniforms.uPsxJitterRes = { value: resolution || new THREE.Vector2(240, 180) };
    shader.vertexShader = 'uniform vec2 uPsxJitterRes;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n' +
      '  vec2 psxNdc = gl_Position.xy / max(gl_Position.w, 0.0001);\n' +
      '  psxNdc = floor(psxNdc * uPsxJitterRes + 0.5) / uPsxJitterRes;\n' +
      '  gl_Position.xy = psxNdc * gl_Position.w;'
    );
  };
  material.customProgramCacheKey = function () { return 'ncports_psx_jitter'; };
  material.needsUpdate = true;
}

export function createNorthCarolinaPortsSign(options = {}) {
  const isNight = options.isNight !== false;
  const doubleSided = options.doubleSided !== false;
  const enablePointLight = options.enablePointLight === true;
  const psxJitter = options.psxJitter === true;
  const scale = Number(options.scale) > 0 ? Number(options.scale) : 1;

  const group = new THREE.Group();
  group.name = options.name || 'NorthCarolinaPortsSign';

  const concreteTex = concreteTexture();
  const steelTex = steelTexture();
  const faceTex = signalTextures();

  const concreteMat = new THREE.MeshStandardMaterial({
    map: concreteTex, color: 0xffffff, roughness: 0.96, metalness: 0.02,
    flatShading: true
  });
  concreteMat.name = 'ncPortsConcretePier';
  const steelMat = new THREE.MeshStandardMaterial({
    map: steelTex, color: 0xbec8cb, roughness: 0.56, metalness: 0.58,
    flatShading: true
  });
  steelMat.name = 'ncPortsGalvanizedSteel';
  const cabinetMat = new THREE.MeshStandardMaterial({
    map: steelTex, color: 0x505b61, roughness: 0.62, metalness: 0.5,
    flatShading: true
  });
  cabinetMat.name = 'ncPortsGunmetalCabinet';
  const trimMat = new THREE.MeshStandardMaterial({
    map: steelTex, color: 0x343d42, roughness: 0.66, metalness: 0.48,
    flatShading: true
  });
  trimMat.name = 'ncPortsDarkTrim';
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex.color,
    emissiveMap: faceTex.emissive,
    emissive: new THREE.Color(0xd8f4ff),
    emissiveIntensity: isNight ? 1.5 : 0.15,
    roughness: 0.5, metalness: 0.05, flatShading: true
  });
  faceMat.name = 'ncPortsBacklitAcrylic';

  const mats = [concreteMat, steelMat, cabinetMat, trimMat, faceMat];
  if (psxJitter) mats.forEach(function (m) { psxJitterHook(m); });

  /* ---------- concrete pier + bolted steel base plate ---------- */
  const pier = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.60, 0.5, 8, 1), concreteMat
  );
  pier.position.y = 0.25;
  pier.castShadow = true;
  pier.receiveShadow = true;
  pier.name = 'NCPortsConcretePier';
  group.add(pier);

  const plateY = 0.54;
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.08, 0.7), trimMat
  );
  plate.position.y = plateY;
  plate.castShadow = true;
  plate.receiveShadow = true;
  plate.name = 'NCPortsBasePlate';
  group.add(plate);

  [[-0.26, -0.26], [0.26, -0.26], [-0.26, 0.26], [0.26, 0.26]].forEach(function (b) {
    const bolt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.052, 6, 1),
      steelMat
    );
    bolt.position.set(b[0], 0.61, b[1]);
    bolt.name = 'NCPortsHexBolt';
    group.add(bolt);
  });

  /* ---------- tall galvanized steel support pole ---------- */
  const poleBottom = 0.58;
  const poleH = 5.2;
  const poleCenter = poleBottom + poleH * 0.5;
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.24, poleH, 8, 1, true),
    steelMat
  );
  pole.position.y = poleCenter;
  pole.castShadow = true;
  pole.receiveShadow = true;
  pole.name = 'NCPortsPole';
  group.add(pole);

  // Horizontal seam rings.
  [2.15, 4.05].forEach(function (y) {
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.248, 0.252, 0.07, 8, 1, true),
      trimMat
    );
    ring.position.y = y;
    ring.name = 'NCPortsSeamRing';
    group.add(ring);
  });

  // Staggered maintenance climbing pegs (compact BoxGeometry brackets).
  [[-1, 1.35], [1, 2.45], [-1, 3.55], [1, 4.65]].forEach(function (p) {
    const peg = new THREE.Mesh(
      new THREE.BoxGeometry(0.27, 0.055, 0.075),
      steelMat
    );
    peg.position.set(p[0] * 0.35, p[1], 0);
    peg.castShadow = true;
    peg.name = 'NCPortsClimbPeg';
    group.add(peg);
  });

  /* ---------- backlit metal cabinet ---------- */
  const cabBottom = poleBottom + poleH; // 5.78
  const cabY = cabBottom + 1.55;       // total height 8.88
  const cabinet = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 3.1, 0.55),
    cabinetMat
  );
  cabinet.position.y = cabY;
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;
  cabinet.name = 'NCPortsCabinet';
  group.add(cabinet);

  const FACE_W = 4.0, FACE_H = 3.0;
  function addBezel(side) {
    const zf = side * (0.55 * 0.5 + 0.02);
    const strips = [
      [4.4, 0.13, 0.09, 0, cabY + 1.485, zf],
      [4.4, 0.13, 0.09, 0, cabY - 1.485, zf],
      [0.13, 3.1, 0.09, -2.135, cabY, zf],
      [0.13, 3.1, 0.09, 2.135, cabY, zf]
    ];
    strips.forEach(function (s) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(s[0], s[1], s[2]), trimMat);
      m.position.set(s[3], s[4], s[5]);
      m.castShadow = true;
      m.name = 'NCPortsBezel';
      group.add(m);
    });
  }
  addBezel(1);
  if (doubleSided) addBezel(-1);

  const faceFront = new THREE.Mesh(new THREE.PlaneGeometry(FACE_W, FACE_H), faceMat);
  faceFront.position.set(0, cabY, 0.55 * 0.5 + 0.006);
  faceFront.name = 'NCPortsFaceFront';
  group.add(faceFront);
  let faceBack = null;
  if (doubleSided) {
    faceBack = new THREE.Mesh(new THREE.PlaneGeometry(FACE_W, FACE_H), faceMat);
    faceBack.position.set(0, cabY, -0.55 * 0.5 - 0.006);
    faceBack.rotation.y = Math.PI;
    faceBack.name = 'NCPortsFaceBack';
    group.add(faceBack);
  }

  /* ---------- optional subtle point light ---------- */
  let pointLight = null;
  if (enablePointLight) {
    pointLight = new THREE.PointLight(0xd8f4ff, 0, 10, 2);
    pointLight.position.set(0, cabY, 0.95);
    pointLight.name = 'NCPortsGlowLight';
    group.add(pointLight);
  }

  group.scale.setScalar(scale);
  group.traverse(function (o) {
    o.userData = o.userData || {};
    o.userData.dynamic = true;
  });

  /* ---------- lighting / update / dispose API ---------- */
  const state = {
    nightMode: isNight,
    current: isNight ? 1.5 : 0.15,
    target: isNight ? 1.5 : 0.15,
    flicker: 1.1,
    elapsed: 0
  };
  faceMat.emissiveIntensity = state.current;

  function setNightMode(night) {
    state.nightMode = !!night;
    state.target = state.nightMode ? 1.5 : 0.15;
    state.current = state.target;
    faceMat.emissiveIntensity = state.current;
    if (pointLight) pointLight.intensity = state.current * 0.55;
    return state.current;
  }

  function update(dt, envState) {
    const delta = Math.max(0, Math.min(0.25, Number(dt) || 0));
    state.elapsed += delta;
    let factor = state.nightMode ? 1 : 0;
    let phase = 'steady';
    if (envState && typeof envState === 'object') {
      if (typeof envState.night === 'number') {
        factor = clamp01(envState.night);
        phase = (factor > 0.04 && factor < 0.96) ? 'dusk' : 'steady';
      } else if (typeof envState.timeOfDay === 'number') {
        const tod = ((envState.timeOfDay % 1) + 1) % 1;
        factor = Math.max(smoothstep(0.72, 0.86, tod), 1 - smoothstep(0.16, 0.30, tod));
        phase = (tod > 0.70 && tod < 0.90) || (tod > 0.12 && tod < 0.32) ? 'dusk' : 'steady';
      } else if (typeof envState.isNight === 'boolean') {
        factor = envState.isNight ? 1 : 0;
      }
    }
    state.target = 0.15 + (1.5 - 0.15) * clamp01(factor);
    const rate = delta > 0 ? 1 - Math.exp(-5.0 * delta) : 1;
    state.current += (state.target - state.current) * rate;

    // Optional startup / dusk fluorescent flicker.
    let flick = 0;
    if (state.flicker > 0) {
      state.flicker = Math.max(0, state.flicker - (delta || 0.016));
      flick += (Math.sin(state.elapsed * 67.0) * 0.055 + Math.sin(state.elapsed * 113.0 + 1.4) * 0.035) *
        Math.min(1, state.flicker * 2.5);
    }
    if (phase === 'dusk' && state.target > 0.5) {
      flick += Math.sin(state.elapsed * 83.0) * 0.022;
    }
    const intensity = Math.max(0.05, Math.min(1.65, state.current + flick));
    faceMat.emissiveIntensity = intensity;
    if (pointLight) pointLight.intensity = intensity * 0.55;
    return intensity;
  }

  function dispose() {
    const geos = new Set();
    const matsToDispose = new Set();
    const texs = new Set([concreteTex, steelTex, faceTex.color, faceTex.emissive]);
    group.traverse(function (o) {
      if (o.geometry) geos.add(o.geometry);
      const m = o.material;
      if (Array.isArray(m)) m.forEach(function (mm) { matsToDispose.add(mm); });
      else if (m) matsToDispose.add(m);
    });
    geos.forEach(function (g) { g.dispose(); });
    matsToDispose.forEach(function (m) {
      if (m.map) texs.add(m.map);
      if (m.emissiveMap) texs.add(m.emissiveMap);
      m.dispose();
    });
    texs.forEach(function (t) { if (t && t.dispose) t.dispose(); });
    if (group.parent) group.parent.remove(group);
  }

  group.userData.setNightMode = setNightMode;
  group.userData.update = update;
  group.userData.dispose = dispose;
  group.userData.state = state;
  group.userData.faceMaterial = faceMat;
  group.userData.pointLight = pointLight;
  group.userData.height = 8.88;
  group.userData.options = { isNight, doubleSided, enablePointLight, psxJitter, scale };

  if (pointLight) pointLight.intensity = state.current * 0.55;
  return group;
}

export default createNorthCarolinaPortsSign;
