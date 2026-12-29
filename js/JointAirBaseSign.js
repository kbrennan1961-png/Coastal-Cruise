/* JointAirBaseSign.js
 * Self-contained ES6 module - standard "three" import only.
 * Large doubled-scale 1998 PSX-style internally backlit JOINT AIR BASE entrance sign.
 */
import * as THREE from 'three';

const TEX_SIZE = 512;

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

function finishTexture(canvas, repeat) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeConcreteTexture() {
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#8d908b';
  g.fillRect(0, 0, 64, 64);
  let seed = 6617;
  for (let i = 0; i < 600; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % 64;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed % 64;
    const v = 110 + ((seed >>> 8) % 50);
    g.fillStyle = `rgb(${v},${v + 2},${v - 4})`;
    g.fillRect(x, y, 1 + (i % 2), 1);
  }
  g.fillStyle = 'rgba(45,49,46,0.42)';
  g.fillRect(9, 6, 1, 27);
  g.fillRect(29, 21, 1, 24);
  g.fillRect(49, 11, 1, 38);
  g.fillRect(0, 56, 64, 8);
  g.fillStyle = 'rgba(186,191,181,0.30)';
  g.fillRect(18, 14, 1, 17);
  g.fillRect(41, 38, 1, 14);
  return finishTexture(c, true);
}

function makeSteelTexture() {
  const c = makeCanvas(64, 128);
  const g = c.getContext('2d');
  g.fillStyle = '#747f84';
  g.fillRect(0, 0, 64, 128);
  let seed = 8873;
  for (let i = 0; i < 780; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % 64;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed % 128;
    const kind = (seed >>> 9) % 10;
    if (kind === 0) g.fillStyle = 'rgba(116,75,45,0.52)';
    else if (kind < 3) g.fillStyle = 'rgba(39,46,50,0.48)';
    else if (kind < 6) g.fillStyle = 'rgba(55,63,67,0.36)';
    else {
      const v = 132 + ((seed >>> 4) % 46);
      g.fillStyle = `rgba(${v},${v + 5},${v + 7},0.42)`;
    }
    g.fillRect(x, y, 1, 1 + (kind > 7 ? 2 : 0));
  }
  g.fillStyle = 'rgba(43,51,55,0.42)';
  g.fillRect(14, 0, 2, 128);
  g.fillRect(46, 0, 1, 128);
  g.fillStyle = 'rgba(176,187,191,0.28)';
  g.fillRect(15, 0, 1, 128);
  g.fillRect(0, 42, 64, 1);
  g.fillRect(0, 91, 64, 1);
  return finishTexture(c, true);
}

function dayNightEmissive(isEmissive, color) {
  if (!isEmissive) return color;
  const map = {
    '#d4a838': '#f0c24c',
    '#8c9ba5': '#dbe8f0',
    '#f4f8fb': '#ffffff',
    '#f7f8fa': '#ffffff',
    '#e8f2f8': '#ffffff',
    '#aebcc5': '#dbe8f0',
    '#e8f6ff': '#ffffff',
    '#cbd7df': '#dbe8f0',
    '#00a8e8': '#19b5fe',
    '#19b5fe': '#38c6ff'
  };
  return map[color] || color;
}

function drawArtwork(g, emissive) {
  const bg = '#050a12';
  if (emissive) {
    g.fillStyle = '#000000';
    g.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  } else {
    g.fillStyle = bg;
    g.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    // PS1-style dark navy dithering / grain.
    for (let y = 0; y < TEX_SIZE; y += 2) {
      for (let x = 0; x < TEX_SIZE; x += 2) {
        const h = ((x * 11 + y * 17) ^ (x * y)) & 31;
        if (h < 4) {
          g.fillStyle = h < 2 ? 'rgba(14,30,48,0.38)' : 'rgba(4,9,16,0.58)';
          g.fillRect(x, y, 2, 2);
        }
      }
    }
  }

  const gold = dayNightEmissive(emissive, '#d4a838');
  const goldDark = emissive ? '#8f6a1c' : '#a67e24';
  const steel = dayNightEmissive(emissive, '#8c9ba5');
  const white = emissive ? '#ffffff' : '#f4f8fb';
  const offWhite = emissive ? '#ffffff' : '#e8f2f8';
  const jetColor = dayNightEmissive(emissive, '#aebcc5');
  const silver = dayNightEmissive(emissive, '#cbd7df');
  const blueA = dayNightEmissive(emissive, '#00a8e8');
  const blueB = dayNightEmissive(emissive, '#19b5fe');
  const innerDark = emissive ? '#000000' : '#07111f';
  const bannerDark = emissive ? '#000000' : '#09162a';

  /* ---------- swept golden side wings ---------- */
  function wing(side) {
    g.save();
    g.translate(256, 0);
    g.scale(side, 1);
    // Outer swept gold wing shape.
    g.beginPath();
    g.moveTo(-106, 170);
    g.lineTo(-232, 145);
    g.lineTo(-246, 175);
    g.lineTo(-186, 196);
    g.lineTo(-232, 213);
    g.lineTo(-170, 238);
    g.lineTo(-220, 260);
    g.lineTo(-150, 280);
    g.lineTo(-200, 305);
    g.lineTo(-104, 322);
    g.closePath();
    g.fillStyle = gold;
    g.fill();
    // Sharp feather cuts.
    g.strokeStyle = emissive ? '#b88b26' : goldDark;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(-226, 176); g.lineTo(-148, 184);
    g.moveTo(-212, 219); g.lineTo(-136, 224);
    g.moveTo(-196, 262); g.lineTo(-124, 264);
    g.stroke();
    g.restore();
  }
  wing(-1);
  wing(1);

  /* ---------- shield crest ---------- */
  // Outer gold trim.
  g.beginPath();
  g.moveTo(146, 66); g.lineTo(256, 48); g.lineTo(366, 66);
  g.lineTo(366, 348); g.lineTo(256, 470); g.lineTo(146, 348);
  g.closePath();
  g.fillStyle = gold;
  g.fill();
  // Steel-gray middle border.
  g.beginPath();
  g.moveTo(158, 80); g.lineTo(256, 64); g.lineTo(354, 80);
  g.lineTo(354, 342); g.lineTo(256, 452); g.lineTo(158, 342);
  g.closePath();
  g.fillStyle = steel;
  g.fill();
  // Dark inner field.
  g.beginPath();
  g.moveTo(170, 94); g.lineTo(256, 80); g.lineTo(342, 94);
  g.lineTo(342, 336); g.lineTo(256, 436); g.lineTo(170, 336);
  g.closePath();
  g.fillStyle = innerDark;
  g.fill();

  /* ---------- top banner + header lettering ---------- */
  g.beginPath();
  g.moveTo(168, 104); g.lineTo(344, 104);
  g.lineTo(334, 216); g.lineTo(178, 216);
  g.closePath();
  g.fillStyle = bannerDark;
  g.fill();
  g.strokeStyle = gold;
  g.lineWidth = 3;
  g.stroke();

  function fitted(text, cx, cy, maxW, maxSize, family, color) {
    let size = maxSize;
    do {
      g.font = `900 ${size}px ${family}`;
      if (g.measureText(text).width <= maxW) break;
      size--;
    } while (size > 10);
    g.font = `900 ${size}px ${family}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = color;
    g.fillText(text, cx, cy, maxW);
  }
  fitted('JOINT AIR BASE', 256, 143, 154, 30,
    'Impact, "Arial Narrow", "Arial Black", "DejaVu Sans Condensed", sans-serif', white);
  fitted('COASTAL NORTH CAROLINA', 256, 180, 154, 15,
    '"Arial Narrow", Arial, "DejaVu Sans", sans-serif', offWhite);

  /* ---------- tactical radar reticle + compass star ---------- */
  const rcx = 256, rcy = 288;
  g.save();
  g.strokeStyle = steel;
  g.lineWidth = 3;
  g.beginPath(); g.arc(rcx, rcy, 72, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 1.5;
  g.beginPath(); g.arc(rcx, rcy, 58, 0, Math.PI * 2); g.stroke();
  // reticle ticks
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    g.beginPath();
    g.moveTo(rcx + Math.cos(a) * 62, rcy + Math.sin(a) * 62);
    g.lineTo(rcx + Math.cos(a) * 76, rcy + Math.sin(a) * 76);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(rcx - 72, rcy); g.lineTo(rcx + 72, rcy);
  g.moveTo(rcx, rcy - 72); g.lineTo(rcx, rcy + 72);
  g.stroke();
  // Compass star (8 points, alternating long/short).
  const starColor = emissive ? '#e1f0fb' : '#aebfca';
  g.fillStyle = starColor;
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 8;
    const rr = (i % 2 === 0) ? 52 : 18;
    const px = rcx + Math.cos(a) * rr;
    const py = rcy + Math.sin(a) * rr;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.closePath();
  g.fill();
  g.restore();

  /* ---------- angled fighter jet + twin contrails ---------- */
  g.save();
  g.translate(rcx, rcy);
  g.rotate(Math.PI * 0.28); // ~40 degrees above horizontal
  g.scale(0.74, 0.74);
  // twin white exhaust contrails
  g.strokeStyle = emissive ? '#ffffff' : '#e8f6ff';
  g.lineCap = 'round';
  g.lineWidth = 7;
  [-7, 7].forEach(function (ox) {
    g.beginPath();
    g.moveTo(ox, 66);
    g.lineTo(ox, 142);
    g.stroke();
  });
  // low-poly silver fighter silhouette
  g.beginPath();
  g.moveTo(0, -116);
  g.lineTo(9, -74);
  g.lineTo(21, -42);
  g.lineTo(78, 17);
  g.lineTo(77, 34);
  g.lineTo(22, 23);
  g.lineTo(17, 61);
  g.lineTo(35, 85);
  g.lineTo(13, 81);
  g.lineTo(0, 66);
  g.lineTo(-13, 81);
  g.lineTo(-35, 85);
  g.lineTo(-17, 61);
  g.lineTo(-22, 23);
  g.lineTo(-77, 34);
  g.lineTo(-78, 17);
  g.lineTo(-21, -42);
  g.lineTo(-9, -74);
  g.closePath();
  g.fillStyle = jetColor;
  g.fill();
  g.strokeStyle = emissive ? '#ffffff' : '#6e808c';
  g.lineWidth = 3;
  g.stroke();
  // cockpit accent
  g.beginPath();
  g.moveTo(0, -70); g.lineTo(7, -44); g.lineTo(0, -34); g.lineTo(-7, -44);
  g.closePath();
  g.fillStyle = emissive ? '#9fd4ef' : '#3e5666';
  g.fill();
  g.restore();

  /* ---------- bottom waves + naval anchor ---------- */
  function waveBar(y, color, thick, phase) {
    g.strokeStyle = color;
    g.lineWidth = thick;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(210, y);
    g.bezierCurveTo(226, y - 7 + phase, 242, y + 7 - phase, 256, y);
    g.bezierCurveTo(270, y - 7 + phase, 286, y + 7 - phase, 302, y);
    g.stroke();
  }
  waveBar(361, blueA, 5, 0);
  waveBar(370, blueB, 5, 1.5);
  waveBar(379, blueA, 4, 3);

  // Silver naval anchor at the shield's bottom point.
  g.save();
  g.strokeStyle = silver;
  g.fillStyle = silver;
  g.lineWidth = 4;
  g.lineCap = 'round';
  // top ring
  g.beginPath();
  g.arc(256, 388, 4.2, 0, Math.PI * 2);
  g.stroke();
  // shank
  g.beginPath();
  g.moveTo(256, 393);
  g.lineTo(256, 411);
  g.stroke();
  // crossbar
  g.beginPath();
  g.moveTo(246, 397);
  g.lineTo(266, 397);
  g.stroke();
  // curved flukes
  g.beginPath();
  g.moveTo(240, 403);
  g.quadraticCurveTo(243, 411, 256, 411);
  g.quadraticCurveTo(269, 411, 272, 403);
  g.stroke();
  g.beginPath();
  g.moveTo(240, 403); g.lineTo(236, 408);
  g.moveTo(272, 403); g.lineTo(276, 408);
  g.stroke();
  g.restore();
}

function makeFaceTextures() {
  const colorCanvas = makeCanvas(TEX_SIZE, TEX_SIZE);
  const cg = colorCanvas.getContext('2d');
  cg.imageSmoothingEnabled = false;
  drawArtwork(cg, false);

  const emissiveCanvas = makeCanvas(TEX_SIZE, TEX_SIZE);
  const eg = emissiveCanvas.getContext('2d');
  eg.imageSmoothingEnabled = false;
  drawArtwork(eg, true);

  return {
    color: finishTexture(colorCanvas, false),
    emissive: finishTexture(emissiveCanvas, false)
  };
}

function psxJitterHook(material) {
  material.onBeforeCompile = function (shader) {
    shader.uniforms.uPsxJitterRes = { value: new THREE.Vector2(240, 180) };
    shader.vertexShader = 'uniform vec2 uPsxJitterRes;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n' +
      '  vec2 psxNdc = gl_Position.xy / max(gl_Position.w, 0.0001);\n' +
      '  psxNdc = floor(psxNdc * uPsxJitterRes + 0.5) / uPsxJitterRes;\n' +
      '  gl_Position.xy = psxNdc * gl_Position.w;'
    );
  };
  material.customProgramCacheKey = function () { return 'jointairbase_psx_jitter'; };
  material.needsUpdate = true;
}

export function createJointAirBaseSign(options = {}) {
  const isNight = options.isNight !== false;
  const doubleSided = options.doubleSided !== false;
  const enableBeacon = options.enableBeacon !== false;
  const enablePointLight = options.enablePointLight === true;
  const psxJitter = options.psxJitter === true;
  const scale = Number(options.scale) > 0 ? Number(options.scale) : 1;

  const group = new THREE.Group();
  group.name = options.name || 'JointAirBaseSign';

  const concreteTex = makeConcreteTexture();
  const steelTex = makeSteelTexture();
  const faceTex = makeFaceTextures();

  const concreteMat = new THREE.MeshStandardMaterial({
    map: concreteTex, color: 0xffffff, roughness: 0.96, metalness: 0.02,
    flatShading: true
  });
  concreteMat.name = 'jointBaseConcrete';
  const steelMat = new THREE.MeshStandardMaterial({
    map: steelTex, color: 0xb9c4c8, roughness: 0.56, metalness: 0.58,
    flatShading: true
  });
  steelMat.name = 'jointBaseGalvanizedSteel';
  const cabinetMat = new THREE.MeshStandardMaterial({
    map: steelTex, color: 0x414d56, roughness: 0.62, metalness: 0.5,
    flatShading: true
  });
  cabinetMat.name = 'jointBaseTacticalGunmetal';
  const trimMat = new THREE.MeshStandardMaterial({
    map: steelTex, color: 0x2d373f, roughness: 0.66, metalness: 0.48,
    flatShading: true
  });
  trimMat.name = 'jointBaseTrim';
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex.color,
    emissiveMap: faceTex.emissive,
    emissive: new THREE.Color(0xe8f6ff),
    emissiveIntensity: isNight ? 1.55 : 0.15,
    roughness: 0.5, metalness: 0.05, flatShading: true
  });
  faceMat.name = 'jointBaseBacklitAcrylic';
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xb41c16, emissive: 0xff2418, emissiveIntensity: 0.05,
    roughness: 0.35, metalness: 0.1, flatShading: true
  });
  beaconMat.name = 'jointBaseBeacon';

  const mats = [concreteMat, steelMat, cabinetMat, trimMat, faceMat, beaconMat];
  if (psxJitter) mats.forEach(function (m) { psxJitterHook(m); });

  /* ---------- concrete pier + bolted tactical base plate ---------- */
  const pier = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.17, 1.0, 8, 1), concreteMat
  );
  pier.position.y = 0.5;
  pier.castShadow = true;
  pier.receiveShadow = true;
  pier.name = 'JointBaseConcretePier';
  group.add(pier);

  const plateY = 1.08;
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(1.44, 0.16, 1.44), trimMat
  );
  plate.position.y = plateY;
  plate.castShadow = true;
  plate.receiveShadow = true;
  plate.name = 'JointBaseSteelPlate';
  group.add(plate);

  [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]].forEach(function (b) {
    const bolt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, 0.11, 6, 1),
      steelMat
    );
    bolt.position.set(b[0], 1.215, b[1]);
    bolt.name = 'JointBaseHexBolt';
    group.add(bolt);
  });

  /* ---------- tall heavy-gauge galvanized pole ---------- */
  const poleBottom = 1.16;
  const poleH = 10.4;
  const poleCenter = poleBottom + poleH * 0.5;
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.44, 0.49, poleH, 8, 1, true), steelMat
  );
  pole.position.y = poleCenter;
  pole.castShadow = true;
  pole.receiveShadow = true;
  pole.name = 'JointBasePole';
  group.add(pole);

  [3.6, 7.4].forEach(function (y) {
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.475, 0.485, 0.12, 8, 1, true), trimMat
    );
    ring.position.y = y;
    ring.name = 'JointBaseSeamRing';
    group.add(ring);
  });

  // Staggered box maintenance pegs alternating left/right of the pole.
  [[-1, 2.45], [1, 5.35], [-1, 8.25]].forEach(function (p) {
    const peg = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.11, 0.15), steelMat
    );
    peg.position.set(p[0] * 0.68, p[1], 0);
    peg.castShadow = true;
    peg.name = 'JointBaseClimbPeg';
    group.add(peg);
  });

  /* ---------- massive backlit cabinet ---------- */
  const cabW = 8.4, cabH = 7.2, cabD = 1.15;
  const cabBottom = poleBottom + poleH - 0.70; // pole seated inside cabinet
  const cabY = cabBottom + cabH * 0.5;          // cabinet top ~18.06
  const cabinet = new THREE.Mesh(
    new THREE.BoxGeometry(cabW, cabH, cabD), cabinetMat
  );
  cabinet.position.y = cabY;
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;
  cabinet.name = 'JointBaseCabinet';
  group.add(cabinet);

  const FACE_W = 7.8, FACE_H = 7.2;
  function addBezel(side) {
    const zf = side * (cabD * 0.5 + 0.025);
    const strips = [
      [cabW, 0.20, 0.10, 0, cabY + cabH * 0.5 - 0.10, zf],
      [cabW, 0.20, 0.10, 0, cabY - cabH * 0.5 + 0.10, zf],
      [0.20, cabH, 0.10, -cabW * 0.5 + 0.10, cabY, zf],
      [0.20, cabH, 0.10, cabW * 0.5 - 0.10, cabY, zf]
    ];
    strips.forEach(function (s) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(s[0], s[1], s[2]), trimMat);
      m.position.set(s[3], s[4], s[5]);
      m.castShadow = true;
      m.name = 'JointBaseBezel';
      group.add(m);
    });
  }
  addBezel(1);
  if (doubleSided) addBezel(-1);

  const faceFront = new THREE.Mesh(new THREE.PlaneGeometry(FACE_W, FACE_H), faceMat);
  faceFront.position.set(0, cabY, cabD * 0.5 + 0.006);
  faceFront.name = 'JointBaseFaceFront';
  group.add(faceFront);
  if (doubleSided) {
    const faceBack = new THREE.Mesh(new THREE.PlaneGeometry(FACE_W, FACE_H), faceMat);
    faceBack.position.set(0, cabY, -cabD * 0.5 - 0.006);
    faceBack.rotation.y = Math.PI;
    faceBack.name = 'JointBaseFaceBack';
    group.add(faceBack);
  }

  /* ---------- optional red aviation obstruction beacon ---------- */
  let beacon = null;
  if (enableBeacon) {
    beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 4), beaconMat);
    beacon.position.set(0, cabY + cabH * 0.5 + 0.24, 0);
    beacon.name = 'JointBaseBeacon';
    group.add(beacon);
  }

  /* ---------- optional subtle point light ---------- */
  let pointLight = null;
  if (enablePointLight) {
    pointLight = new THREE.PointLight(0xe8f6ff, 0, 18, 2);
    pointLight.position.set(0, cabY, 1.8);
    pointLight.name = 'JointBaseGlowLight';
    group.add(pointLight);
  }

  group.scale.setScalar(scale);
  group.traverse(function (o) {
    o.userData = o.userData || {};
    o.userData.dynamic = true;
  });

  /* ---------- day/night + beacon + dispose API ---------- */
  const state = {
    nightMode: isNight,
    current: isNight ? 1.55 : 0.15,
    target: isNight ? 1.55 : 0.15,
    elapsed: 0
  };
  faceMat.emissiveIntensity = state.current;

  function setNightMode(night) {
    state.nightMode = !!night;
    state.target = state.nightMode ? 1.55 : 0.15;
    state.current = state.target;
    faceMat.emissiveIntensity = state.current;
    if (beacon) {
      beaconMat.emissiveIntensity = state.nightMode
        ? 0.2 + 1.8 * (0.5 + 0.5 * Math.sin(state.elapsed * 2.4)) : 0.05;
    }
    if (pointLight) pointLight.intensity = state.current * 0.62;
    return state.current;
  }

  function update(dt, envState) {
    const delta = Math.max(0, Math.min(0.25, Number(dt) || 0));
    state.elapsed += delta;
    let factor = state.nightMode ? 1 : 0;
    if (envState && typeof envState === 'object') {
      if (typeof envState.night === 'number') {
        factor = clamp01(envState.night);
      } else if (typeof envState.timeOfDay === 'number') {
        const tod = ((envState.timeOfDay % 1) + 1) % 1;
        factor = Math.max(smoothstep(0.72, 0.86, tod), 1 - smoothstep(0.16, 0.30, tod));
      } else if (typeof envState.isNight === 'boolean') {
        factor = envState.isNight ? 1 : 0;
      }
    }
    state.target = 0.15 + (1.55 - 0.15) * clamp01(factor);
    const rate = delta > 0 ? 1 - Math.exp(-4.5 * delta) : 1;
    state.current += (state.target - state.current) * rate;
    faceMat.emissiveIntensity = state.current;

    const nightAmount = clamp01((state.current - 0.15) / 1.4);
    if (beacon) {
      if (nightAmount > 0.02) {
        const blink = 0.5 + 0.5 * Math.sin(state.elapsed * 2.4);
        beaconMat.emissiveIntensity = nightAmount * (0.2 + 1.8 * blink);
      } else {
        beaconMat.emissiveIntensity = 0.05;
      }
    }
    if (pointLight) pointLight.intensity = state.current * 0.62;
    return state.current;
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
  group.userData.beaconMaterial = beaconMat;
  group.userData.beacon = beacon;
  group.userData.pointLight = pointLight;
  group.userData.height = 18.06;
  group.userData.options = { isNight, doubleSided, enableBeacon, enablePointLight, psxJitter, scale };

  if (isNight) setNightMode(true);
  return group;
}

export default createJointAirBaseSign;
