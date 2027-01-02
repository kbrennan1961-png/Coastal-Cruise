/* WhiteHouseFlagRow.js
 * Standalone ES6 Three.js module - standard "three" import only.
 *
 * A row of five tall ceremonial flagpoles with large GPU-deformed cloth
 * flags, arranged strictly left-to-right (-X to +X):
 *   Russia (-12), United States (-6), Israel (0), China (+6), Iran (+12)
 *
 * The root group sits flush on y = 0 and faces +Z by default. Night-time
 * ground floods use the same pastel pink/blue/green palette as the White
 * House ground cans, washing the flags in matching pastel light.
 */
import * as THREE from 'three';

const TEX_W = 512;
const TEX_H = 320;

const POLE_X = [-12, -6, 0, 6, 12];
const FLAG_KEYS = ['russia', 'usa', 'israel', 'china', 'iran'];
const FLAG_LABELS = ['Russia', 'UnitedStates', 'Israel', 'China', 'Iran'];
/* Same pink / blue / green flood colors as the White House ground cans. */
const WHITEHOUSE_PASTELS = [0xff2a8a, 0x12b5ff, 0x35ff72];
const FLAG_PASTEL = [
  WHITEHOUSE_PASTELS[0],
  WHITEHOUSE_PASTELS[1],
  WHITEHOUSE_PASTELS[2],
  WHITEHOUSE_PASTELS[1],
  WHITEHOUSE_PASTELS[0]
];

const PEDESTAL_RADIUS = 0.55;
const PEDESTAL_HEIGHT = 0.6;
const POLE_BOTTOM = 0.6;
const POLE_TOP = 14.0;
const FINIAL_Y = 14.12;
const FINIAL_RADIUS = 0.16;

const FLAG_WIDTH = 3.8;
const FLAG_HEIGHT = 2.3;
const FLAG_TOP = 13.75;
const FLAG_SEG_X = 24;
const FLAG_SEG_Y = 14;

const SPOT_Z = 1.4;
const SPOT_Y = 0.22;
const SPOT_TARGET_Y = 12.85;

const FLAG_PHASES = [0.17, 1.43, 2.78, 3.91, 5.26];

const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

function damp(current, target, lambda, dt) {
  if (dt <= 0) return target;
  return target + (current - target) * Math.exp(-lambda * dt);
}

function dampAngle(current, target, lambda, dt) {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return current + d * (1 - Math.exp(-lambda * dt));
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function canvasTexture(canvas, name, opts) {
  opts = opts || {};
  const tex = new THREE.CanvasTexture(canvas);
  tex.name = name || '';
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.anisotropy = 1;
  if (opts.repeat) {
    if (THREE.RepeatWrapping != null) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
    }
  } else if (THREE.ClampToEdgeWrapping != null) {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  if (THREE.SRGBColorSpace != null) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* Mild 4-bit PSX palette quantization, keeps flag shapes crisp. */
function quantizePSX(canvas, ctx, strength) {
  const w = canvas.width, h = canvas.height;
  let img;
  try { img = ctx.getImageData(0, 0, w, h); } catch (err) { return; }
  const d = img.data;
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const levels = 16;
  const step = 255 / (levels - 1);
  const ds = strength == null ? 5 : strength;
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

function drawStar(g, cx, cy, r, pointAngle, fill) {
  const inner = r * 0.382;
  g.fillStyle = fill;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = (i & 1) === 0 ? r : inner;
    const a = pointAngle + i * Math.PI / 5;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
  g.fill();
}

/* ---------- procedural 512 x 320 national flag canvases ---------- */

function drawRussia(g, w, h) {
  const band = h / 3;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, band + 1);
  g.fillStyle = '#0039a6'; g.fillRect(0, band, w, band + 1);
  g.fillStyle = '#d52b1e'; g.fillRect(0, band * 2, w, band + 1);
}

function drawUSA(g, w, h) {
  const stripeH = h / 13;
  for (let i = 0; i < 13; i++) {
    g.fillStyle = (i & 1) === 0 ? '#b22234' : '#ffffff';
    g.fillRect(0, Math.floor(i * stripeH), w, Math.ceil(stripeH) + 1);
  }
  const cantonW = Math.round(w * 0.4);
  const cantonH = stripeH * 7;
  g.fillStyle = '#3c3b6e';
  g.fillRect(0, 0, cantonW, Math.ceil(cantonH) + 1);
  const rows = 9;
  for (let r = 0; r < rows; r++) {
    const count = (r & 1) === 0 ? 6 : 5;
    const cy = (r + 0.5) * cantonH / rows;
    for (let i = 0; i < count; i++) {
      const cx = (r & 1) === 0
        ? (i + 0.5) * cantonW / 6
        : (i + 1) * cantonW / 6;
      drawStar(g, cx, cy, 5.1, -Math.PI / 2, '#ffffff');
    }
  }
}

function drawIsrael(g, w, h) {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#0038b8';
  const stripeH = Math.round(h * 0.095);
  const topY = Math.round(h * 0.085);
  g.fillRect(0, topY, w, stripeH);
  g.fillRect(0, h - topY - stripeH, w, stripeH);
  const cx = w * 0.5, cy = h * 0.5;
  const R = Math.min(w, h) * 0.215;
  g.strokeStyle = '#0038b8';
  g.lineWidth = Math.round(h * 0.034);
  g.lineJoin = 'miter';
  g.lineCap = 'butt';
  for (let t = 0; t < 2; t++) {
    g.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = (t === 0 ? -Math.PI / 2 : Math.PI / 2) + k * Math.PI * 2 / 3;
      const x = cx + Math.cos(a) * R;
      const y = cy + Math.sin(a) * R;
      if (k === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
    g.stroke();
  }
}

function drawChina(g, w, h) {
  g.fillStyle = '#de2910'; g.fillRect(0, 0, w, h);
  const sx = w / 30, sy = h / 20;
  const s = Math.min(sx, sy);
  const bigX = 5 * sx, bigY = 5 * sy;
  drawStar(g, bigX, bigY, 3 * s, -Math.PI / 2, '#ffde00');
  const smalls = [[10, 2], [12, 4], [12, 7], [10, 9]];
  for (let i = 0; i < smalls.length; i++) {
    const x = smalls[i][0] * sx, y = smalls[i][1] * sy;
    const aim = Math.atan2(bigY - y, bigX - x);
    drawStar(g, x, y, s, aim, '#ffde00');
  }
}

function drawKuficBorder(g, w, y, size, color) {
  const reps = 11;
  const unitW = w / reps;
  const h = size;
  g.fillStyle = color;
  for (let i = 0; i < reps; i++) {
    const x0 = i * unitW + unitW * 0.13;
    const u = unitW * 0.76;
    // Blocky geometric Kufic rhythm ("Allahu Akbar" style)
    g.fillRect(x0, y, u * 0.11, h);
    g.fillRect(x0 + u * 0.12, y + h * 0.72, u * 0.38, h * 0.18);
    g.fillRect(x0 + u * 0.36, y + h * 0.12, u * 0.10, h * 0.72);
    g.fillRect(x0 + u * 0.47, y + h * 0.26, u * 0.27, h * 0.16);
    g.fillRect(x0 + u * 0.68, y + h * 0.12, u * 0.10, h * 0.78);
    g.fillRect(x0 + u * 0.79, y, u * 0.12, h * 0.48);
    g.fillRect(x0 + u * 0.88, y + h * 0.62, u * 0.11, h * 0.26);
  }
}

function drawIranEmblem(g, cx, cy) {
  const RED = '#da0000';
  g.fillStyle = RED;
  // Outer pair of crescents (tulip petals)
  for (let side = -1; side <= 1; side += 2) {
    g.beginPath();
    g.moveTo(cx + side * 8, cy - 37);
    g.bezierCurveTo(cx + side * 42, cy - 20, cx + side * 42, cy + 14, cx + side * 10, cy + 38);
    g.bezierCurveTo(cx + side * 27, cy + 12, cx + side * 27, cy - 10, cx + side * 8, cy - 37);
    g.closePath();
    g.fill();
  }
  // Inner pair of smaller crescents
  for (let side = -1; side <= 1; side += 2) {
    g.beginPath();
    g.moveTo(cx + side * 7, cy - 33);
    g.bezierCurveTo(cx + side * 22, cy - 22, cx + side * 25, cy - 6, cx + side * 18, cy + 8);
    g.bezierCurveTo(cx + side * 21, cy - 4, cx + side * 16, cy - 18, cx + side * 7, cy - 33);
    g.closePath();
    g.fill();
  }
  // Central sword / vertical stroke with curved cap
  g.fillRect(cx - 2.5, cy - 39, 5, 77);
  g.strokeStyle = RED;
  g.lineWidth = 4.5;
  g.beginPath();
  g.arc(cx, cy - 36, 8, Math.PI * 1.08, Math.PI * 1.92);
  g.stroke();
  g.fillRect(cx - 8, cy + 33, 16, 4.5);
}

function drawIran(g, w, h) {
  const band = h / 3;
  g.fillStyle = '#239f40'; g.fillRect(0, 0, w, Math.ceil(band) + 1);
  g.fillStyle = '#ffffff'; g.fillRect(0, band, w, Math.ceil(band) + 1);
  g.fillStyle = '#da0000'; g.fillRect(0, band * 2, w, h - band * 2 + 1);
  drawKuficBorder(g, w, band - 18, 11, '#ffffff');
  drawKuficBorder(g, w, band * 2 + 7, 11, '#ffffff');
  drawIranEmblem(g, w * 0.5, h * 0.5);
}

function drawFlag(g, key, w, h) {
  if (key === 'russia') drawRussia(g, w, h);
  else if (key === 'usa') drawUSA(g, w, h);
  else if (key === 'israel') drawIsrael(g, w, h);
  else if (key === 'china') drawChina(g, w, h);
  else drawIran(g, w, h);
}

function makeFlagTexture(key) {
  const canvas = makeCanvas(TEX_W, TEX_H);
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  drawFlag(g, key, TEX_W, TEX_H);
  quantizePSX(canvas, g, 4);
  return canvasTexture(canvas, 'whitehouseFlag_' + key);
}

function makeGraniteTexture() {
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#858882';
  g.fillRect(0, 0, 64, 64);
  let s = 0x51a7e1;
  const rnd = function () {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 880; i++) {
    const x = Math.floor(rnd() * 64), y = Math.floor(rnd() * 64);
    const v = 100 + Math.floor(rnd() * 72);
    g.fillStyle = rnd() < 0.5
      ? 'rgba(' + v + ',' + (v + 2) + ',' + (v - 3) + ',0.55)'
      : 'rgba(50,54,50,0.35)';
    g.fillRect(x, y, 1 + (rnd() < 0.2 ? 1 : 0), 1);
  }
  g.fillStyle = 'rgba(40,44,40,0.35)';
  g.fillRect(0, 0, 64, 2);
  g.fillRect(0, 62, 64, 2);
  const tex = canvasTexture(c, 'whitehouseFlagGranite', { repeat: true });
  return tex;
}

function makeGlowTexture() {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  grd.addColorStop(0.0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.32, 'rgba(255,255,255,0.58)');
  grd.addColorStop(0.68, 'rgba(255,255,255,0.18)');
  grd.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return canvasTexture(c, 'whitehouseFlagGlow');
}

/* ---------- GPU cloth shader ---------- */

function makeFlagMaterial(options) {
  const uniforms = {
    uTime: { value: 0 },
    uWindSpeed: { value: 1.0 },
    uWetness: { value: 0 },
    uGust: { value: 0.5 },
    uPhase: { value: options.phase || 0 },
    uNight: { value: options.isNight ? 1 : 0 },
    uPastel: { value: new THREE.Color(options.pastelHex) }
  };

  const material = new THREE.MeshStandardMaterial({
    name: options.name,
    map: options.map,
    color: 0xffffff,
    side: THREE.DoubleSide,
    roughness: 0.85,
    metalness: 0.0
  });

  material.onBeforeCompile = function (shader) {
    material.userData.shader = shader;
    material.userData.uniforms = uniforms;
    material.userData.phase = options.phase || 0;
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWindSpeed = uniforms.uWindSpeed;
    shader.uniforms.uWetness = uniforms.uWetness;
    shader.uniforms.uGust = uniforms.uGust;
    shader.uniforms.uPhase = uniforms.uPhase;
    shader.uniforms.uNight = uniforms.uNight;
    shader.uniforms.uPastel = uniforms.uPastel;

    shader.vertexShader =
      'uniform float uTime;\n' +
      'uniform float uWindSpeed;\n' +
      'uniform float uWetness;\n' +
      'uniform float uGust;\n' +
      'uniform float uPhase;\n' +
      'varying vec2 vFlagUv;\n' +
      shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <beginnormal_vertex>',
      '#include <beginnormal_vertex>\n' +
      '  {\n' +
      '    float nU = clamp(position.x / 3.8, 0.0, 1.0);\n' +
      '    float nWind = clamp(uWindSpeed, 0.0, 3.4);\n' +
      '    float nDrive = clamp(nWind / 3.0, 0.0, 1.0);\n' +
      '    float nFreq = mix(2.4, 5.2, nDrive) + smoothstep(1.65, 2.65, nWind) * 4.5;\n' +
      '    float nSpeed = mix(1.3, 10.5, nDrive) + smoothstep(1.65, 2.65, nWind) * 3.5;\n' +
      '    float nAmp = mix(0.035, 0.26, smoothstep(0.2, 2.2, nWind));\n' +
      '    float nCurl = cos(nU * nFreq * 6.2831 - uTime * nSpeed + uPhase) * nAmp * (0.3 + 0.7 * nU);\n' +
      '    objectNormal = normalize(vec3(-nCurl * 1.7, 0.10 * sin(nU * 9.0 + uTime * 2.1 + uPhase), 1.0));\n' +
      '  }\n'
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n' +
      '  {\n' +
      '    float flagU = clamp(position.x / 3.8, 0.0, 1.0);\n' +
      '    float flagV = clamp((position.y - 11.45) / 2.3, 0.0, 1.0);\n' +
      '    float wind = clamp(uWindSpeed, 0.0, 3.4);\n' +
      '    float calm = 1.0 - smoothstep(0.10, 0.65, wind);\n' +
      '    float gale = smoothstep(1.65, 2.65, wind);\n' +
      '    float breeze = smoothstep(0.15, 1.0, wind) * (1.0 - gale);\n' +
      '    float wet = clamp(uWetness, 0.0, 1.0);\n' +
      '    float drive = clamp(wind / 3.0, 0.0, 1.0);\n' +
      '    float ext = mix(0.10, 0.98, smoothstep(0.12, 1.05, wind));\n' +
      '    ext = mix(ext, 1.0, gale * 0.85);\n' +
      '    ext *= 1.0 - wet * 0.26 * (1.0 - gale * 0.55);\n' +
      '    float span = 3.8;\n' +
      '    vec3 p = position;\n' +
      '    float droop = (1.0 - ext) * span * 0.72;\n' +
      '    droop += wet * (0.10 + 0.22 * breeze);\n' +
      '    float lift = gale * 0.32 * flagU * flagU;\n' +
      '    p.x = flagU * span * ext;\n' +
      '    p.y = position.y - droop * flagU + lift;\n' +
      '    float speed = mix(1.3, 10.5, drive) + gale * 3.5;\n' +
      '    float freq = mix(2.4, 5.2, drive) + gale * 4.5;\n' +
      '    float amp = 0.035 + 0.11 * breeze + 0.26 * gale;\n' +
      '    amp *= smoothstep(0.0, 0.18, flagU) * (0.35 + 0.65 * flagU);\n' +
      '    amp *= 1.0 + 0.35 * (uGust - 0.5);\n' +
      '    amp *= 1.0 - wet * 0.22;\n' +
      '    float travel = flagU * freq * 6.2831 - uTime * speed + uPhase;\n' +
      '    float wave = sin(travel);\n' +
      '    float crossWave = sin(flagV * 6.2831 + flagU * 2.8 - uTime * speed * 0.55 + uPhase * 1.7);\n' +
      '    float snapping = sin(flagU * 26.0 - uTime * 19.0 + uPhase * 2.1) * gale * smoothstep(0.5, 1.0, flagU) * 0.14;\n' +
      '    float sway = sin(uTime * 0.8 + uPhase + flagV * 1.8) * calm * (0.06 + 0.06 * flagU) * flagU;\n' +
      '    p.z += wave * amp + snapping + sway;\n' +
      '    p.y += crossWave * amp * 0.42 * (0.25 + 0.75 * flagU);\n' +
      '    p.y += cos(travel * 0.8 + uPhase) * amp * 0.25;\n' +
      '    p.y -= wet * (0.10 + 0.30 * flagU) * flagU * (1.0 - gale * 0.6);\n' +
      '    p.x += sway * 0.35;\n' +
      '    transformed = p;\n' +
      '    vFlagUv = vec2(flagU, flagV);\n' +
      '  }\n'
    );

    shader.fragmentShader =
      'uniform float uNight;\n' +
      'uniform vec3 uPastel;\n' +
      'varying vec2 vFlagUv;\n' +
      shader.fragmentShader;

    const pastelBlock =
      '  {\n' +
      '    float pastelShade = 0.55 + 0.45 * (1.0 - vFlagUv.y);\n' +
      '    outgoingLight += diffuseColor.rgb * (uPastel * 1.10 + vec3(0.12)) * uNight * pastelShade;\n' +
      '  }\n';
    if (shader.fragmentShader.indexOf('#include <opaque_fragment>') !== -1) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        pastelBlock + '#include <opaque_fragment>'
      );
    } else if (shader.fragmentShader.indexOf('#include <output_fragment>') !== -1) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <output_fragment>',
        pastelBlock + '#include <output_fragment>'
      );
    }
  };
  material.customProgramCacheKey = function () { return 'whitehouse-flag-row-v1'; };

  return { material: material, uniforms: uniforms };
}

/* ---------- main factory ---------- */

export function createWhiteHouseFlagRow(options = {}) {
  const opts = options || {};
  const group = new THREE.Group();
  group.name = opts.name || 'WhiteHouseFlagRow';

  const textures = [];
  const flagPivots = [];
  const flagEntries = [];
  const lights = [];
  const tempQuat = new THREE.Quaternion();
  const tempVec = new THREE.Vector3();

  /* ---------- shared textures / materials / geometries ---------- */
  const graniteTex = makeGraniteTexture();
  const glowTex = makeGlowTexture();
  textures.push(graniteTex, glowTex);

  const pedestalMat = new THREE.MeshStandardMaterial({
    name: 'WhiteHouseFlagPedestal',
    map: graniteTex,
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.02
  });
  const collarMat = new THREE.MeshStandardMaterial({
    name: 'WhiteHouseFlagCollar',
    color: 0x8f959a,
    roughness: 0.36,
    metalness: 0.78
  });
  const poleMat = new THREE.MeshStandardMaterial({
    name: 'WhiteHouseFlagPoleSteel',
    color: 0xb9c0c6,
    roughness: 0.32,
    metalness: 0.86
  });
  const finialMat = new THREE.MeshStandardMaterial({
    name: 'WhiteHouseFlagFinialGold',
    color: 0xd9b23c,
    roughness: 0.24,
    metalness: 0.92
  });
  const ropeMat = new THREE.MeshStandardMaterial({
    name: 'WhiteHouseFlagHalyard',
    color: 0xd7c9ad,
    roughness: 0.95,
    metalness: 0.0
  });
  const cleatMat = new THREE.MeshStandardMaterial({
    name: 'WhiteHouseFlagCleat',
    color: 0x6e757a,
    roughness: 0.38,
    metalness: 0.8
  });
  const fixtureBaseMat = new THREE.MeshStandardMaterial({
    name: 'WhiteHouseFlagSpotBase',
    color: 0x7c807a,
    roughness: 0.91,
    metalness: 0.04
  });
  const fixtureBodyMat = new THREE.MeshStandardMaterial({
    name: 'WhiteHouseFlagSpotBody',
    color: 0x1e2327,
    roughness: 0.5,
    metalness: 0.55
  });

  const pedestalGeo = new THREE.CylinderGeometry(PEDESTAL_RADIUS, PEDESTAL_RADIUS, PEDESTAL_HEIGHT, 8);
  const collarGeo = new THREE.CylinderGeometry(0.26, 0.36, 0.18, 8);
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.14, POLE_TOP - POLE_BOTTOM, 8);
  const finialGeo = new THREE.SphereGeometry(FINIAL_RADIUS, 12, 8);
  const ropeGeo = new THREE.CylinderGeometry(0.012, 0.012, 12.2, 5);
  const cleatGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.3, 6);
  cleatGeo.rotateX(Math.PI / 2);
  const fixturePadGeo = new THREE.CylinderGeometry(0.27, 0.30, 0.12, 8);
  const fixtureBodyGeo = new THREE.BoxGeometry(0.38, 0.24, 0.30);
  const lensGeo = new THREE.CircleGeometry(0.095, 12);
  const haloGeo = new THREE.PlaneGeometry(0.82, 0.82);
  const poolGeo = new THREE.PlaneGeometry(4.2, 4.2);

  const flagGeo = new THREE.PlaneGeometry(FLAG_WIDTH, FLAG_HEIGHT, FLAG_SEG_X, FLAG_SEG_Y);
  // Hoist edge (uv.x = 0) flush on the pole at x = 0, top edge at y = 13.75.
  flagGeo.translate(FLAG_WIDTH * 0.5, FLAG_TOP - FLAG_HEIGHT * 0.5, 0);

  const isNight = opts.isNight === true;

  /* ---------- per-flag poles, cloth, and pastel ground floods ---------- */
  for (let i = 0; i < POLE_X.length; i++) {
    const px = POLE_X[i];
    const name = FLAG_LABELS[i];
    const pastelHex = FLAG_PASTEL[i];
    const phase = FLAG_PHASES[i];

    const poleGroup = new THREE.Group();
    poleGroup.name = 'WhiteHouseFlagPole_' + name;
    group.add(poleGroup);

    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.name = 'WhiteHouseFlagPedestal_' + name;
    pedestal.position.set(px, PEDESTAL_HEIGHT * 0.5, 0);
    poleGroup.add(pedestal);

    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.name = 'WhiteHouseFlagCollar_' + name;
    collar.position.set(px, POLE_BOTTOM + 0.09, 0);
    poleGroup.add(collar);

    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.name = 'WhiteHouseFlagPoleShaft_' + name;
    pole.position.set(px, (POLE_BOTTOM + POLE_TOP) * 0.5, 0);
    poleGroup.add(pole);

    const finial = new THREE.Mesh(finialGeo, finialMat);
    finial.name = 'WhiteHouseFlagFinial_' + name;
    finial.position.set(px, FINIAL_Y, 0);
    poleGroup.add(finial);

    const halyard = new THREE.Mesh(ropeGeo, ropeMat);
    halyard.name = 'WhiteHouseFlagHalyard_' + name;
    halyard.position.set(px - 0.15, 7.2, 0.10);
    poleGroup.add(halyard);

    const cleat = new THREE.Mesh(cleatGeo, cleatMat);
    cleat.name = 'WhiteHouseFlagCleat_' + name;
    cleat.position.set(px - 0.16, 1.72, 0.05);
    poleGroup.add(cleat);

    // Cloth flag on a pivot at the pole axis.
    const flagTex = makeFlagTexture(FLAG_KEYS[i]);
    textures.push(flagTex);
    const matInfo = makeFlagMaterial({
      name: 'WhiteHouseFlagCloth_' + name,
      map: flagTex,
      phase: phase,
      pastelHex: pastelHex,
      isNight: isNight
    });
    const flagMesh = new THREE.Mesh(flagGeo, matInfo.material);
    flagMesh.name = 'WhiteHouseFlag_' + name;
    flagMesh.frustumCulled = false;
    const pivot = new THREE.Group();
    pivot.name = 'WhiteHouseFlagPivot_' + name;
    pivot.position.set(px, 0, 0);
    pivot.add(flagMesh);
    poleGroup.add(pivot);
    flagPivots.push(pivot);
    flagEntries.push({
      name: name,
      pivot: pivot,
      mesh: flagMesh,
      material: matInfo.material,
      uniforms: matInfo.uniforms,
      phase: phase
    });

    // Ground-mounted pastel flood fixture, slightly forward at z = +1.4.
    const fixturePos = new THREE.Vector3(px, SPOT_Y, SPOT_Z);
    const targetPos = new THREE.Vector3(px, SPOT_TARGET_Y, 0.12);
    const dir = targetPos.clone().sub(fixturePos);
    const dist = dir.length() || 1;
    dir.normalize();

    const fixturePad = new THREE.Mesh(fixturePadGeo, fixtureBaseMat);
    fixturePad.name = 'WhiteHouseFlagSpotPad_' + name;
    fixturePad.position.set(px, 0.06, SPOT_Z);
    poleGroup.add(fixturePad);

    const head = new THREE.Group();
    head.name = 'WhiteHouseFlagSpotHead_' + name;
    head.position.copy(fixturePos);
    head.quaternion.setFromUnitVectors(FORWARD, dir);
    poleGroup.add(head);

    const body = new THREE.Mesh(fixtureBodyGeo, fixtureBodyMat);
    body.name = 'WhiteHouseFlagSpotBody_' + name;
    body.position.set(0, 0, -0.04);
    head.add(body);

    const lensMat = new THREE.MeshBasicMaterial({
      name: 'WhiteHouseFlagSpotLensMat_' + name,
      color: isNight ? pastelHex : 0x1d2226,
      side: THREE.DoubleSide,
      fog: false
    });
    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.name = 'WhiteHouseFlagSpotLens_' + name;
    lens.position.set(0, 0, 0.115);
    head.add(lens);

    const haloMat = new THREE.MeshBasicMaterial({
      name: 'WhiteHouseFlagSpotHalo_' + name,
      map: glowTex,
      color: pastelHex,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.position.set(0, 0, 0.14);
    halo.visible = isNight;
    halo.renderOrder = 3;
    head.add(halo);

    const beamMat = new THREE.MeshBasicMaterial({
      name: 'WhiteHouseFlagSpotBeam_' + name,
      color: pastelHex,
      transparent: true,
      opacity: 0.075,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false
    });
    const beamGeo = new THREE.ConeGeometry(2.15, dist, 10, 1, true);
    // Apex at the fixture, expanding along +Z toward the flag.
    beamGeo.translate(0, -dist * 0.5, 0);
    beamGeo.rotateX(-Math.PI / 2);
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.name = 'WhiteHouseFlagSpotBeamMesh_' + name;
    beam.visible = isNight;
    beam.renderOrder = 2;
    head.add(beam);

    const poolMat = new THREE.MeshBasicMaterial({
      name: 'WhiteHouseFlagSpotPool_' + name,
      map: glowTex,
      color: pastelHex,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false
    });
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.name = 'WhiteHouseFlagSpotPoolMesh_' + name;
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(px, 0.035, SPOT_Z + 0.35);
    pool.visible = isNight;
    pool.renderOrder = 1;
    poleGroup.add(pool);

    // Real upward spotlight (decorative only in the main game, which locks
    // decorative lights hidden and relies on the beam/pool/shader wash).
    const spot = new THREE.SpotLight(pastelHex, 0, 30, 0.55, 0.68, 1.3);
    spot.name = 'WhiteHouseFlagSpotLight_' + name;
    spot.position.copy(fixturePos);
    spot.castShadow = false;
    const target = new THREE.Object3D();
    target.name = 'WhiteHouseFlagSpotTarget_' + name;
    target.position.copy(targetPos);
    poleGroup.add(target);
    spot.target = target;
    spot.visible = isNight;
    poleGroup.add(spot);

    lights.push({
      name: name,
      spot: spot,
      target: target,
      lensMat: lensMat,
      halo: halo,
      haloMat: haloMat,
      beam: beam,
      beamMat: beamMat,
      pool: pool,
      poolMat: poolMat,
      uniforms: matInfo.uniforms,
      pastelHex: pastelHex,
      phase: phase,
      spotIntensity: 190,
      beamBase: 0.075,
      poolBase: 0.26,
      haloBase: 0.65
    });
  }

  /* ---------- colliders (pedestal + flagpole base footprints) ---------- */
  const colliderHalf = 0.60;
  const colliderTop = 1.2;
  const localColliders = POLE_X.map(function (px) {
    return new THREE.Box3(
      new THREE.Vector3(px - colliderHalf, 0, -colliderHalf),
      new THREE.Vector3(px + colliderHalf, colliderTop, colliderHalf)
    );
  });
  const colliders = localColliders.map(function (b) { return b.clone(); });

  function updateColliders() {
    group.updateMatrixWorld(true);
    for (let i = 0; i < localColliders.length; i++) {
      colliders[i].copy(localColliders[i]).applyMatrix4(group.matrixWorld);
    }
    return colliders;
  }

  /* ---------- animation / weather ---------- */
  let elapsed = 0;
  let smoothWind = 1.0;
  let targetWind = 1.0;
  let smoothWet = 0;
  let targetWet = 0;
  let windAngle = 0.35;
  let targetAngle = 0.35;
  let gust = 0.5;
  let nightMode = isNight;

  function update(dt, weather) {
    dt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    elapsed += dt;
    const w = weather || {};
    if (isFinite(Number(w.windAngleRad))) targetAngle = Number(w.windAngleRad);
    if (isFinite(Number(w.windSpeed))) targetWind = Math.max(0, Number(w.windSpeed));
    if (isFinite(Number(w.wetness))) targetWet = clamp(Number(w.wetness), 0, 1);

    let g = 0.5 + 0.5 * Math.sin(elapsed * 0.7);
    if (isFinite(Number(w.gust))) g = clamp(Number(w.gust), 0, 1.2);
    else if (isFinite(Number(w.gustVariance))) g = clamp(0.5 + Number(w.gustVariance), 0, 1.2);

    if (dt <= 0) {
      smoothWind = targetWind;
      smoothWet = targetWet;
      windAngle = targetAngle;
      gust = g;
    } else {
      smoothWind = damp(smoothWind, targetWind, 2.2, dt);
      smoothWet = damp(smoothWet, targetWet, 1.4, dt);
      windAngle = dampAngle(windAngle, targetAngle, 1.3, dt);
      gust = damp(gust, g, 2.0, dt);
    }

    // Convert the world wind vector into root-local space so the pivots point
    // the flags downwind even when the row is placed at an angle.
    group.updateWorldMatrix(true, false);
    group.getWorldQuaternion(tempQuat).invert();
    tempVec.set(Math.cos(windAngle), 0, Math.sin(windAngle)).applyQuaternion(tempQuat);
    const targetYaw = Math.atan2(-tempVec.z, tempVec.x);

    const wetShade = 1 - 0.22 * smoothWet;
    const wetRoughness = 0.85 - 0.40 * smoothWet;
    const shimmerPhase = elapsed;

    for (let i = 0; i < flagEntries.length; i++) {
      const f = flagEntries[i];
      f.pivot.rotation.y = dt <= 0 ? targetYaw : dampAngle(f.pivot.rotation.y, targetYaw, 3.2, dt);
      const u = f.uniforms;
      u.uTime.value = elapsed;
      u.uWindSpeed.value = smoothWind;
      u.uWetness.value = smoothWet;
      u.uGust.value = gust;
      u.uNight.value = nightMode ? 1 : 0;
      f.material.roughness = wetRoughness;
      f.material.color.setRGB(wetShade, wetShade, wetShade);
    }

    for (let i = 0; i < lights.length; i++) {
      const l = lights[i];
      const wave = 0.93 + 0.07 * Math.sin(shimmerPhase * 0.85 + l.phase);
      l.beamMat.opacity = l.beamBase * wave;
      l.poolMat.opacity = l.poolBase * wave;
      l.haloMat.opacity = l.haloBase * (0.88 + 0.12 * wave);
      if (l.spot) l.spot.intensity = nightMode ? l.spotIntensity * (0.94 + 0.06 * wave) : 0;
    }
  }

  /* ---------- night toggle ---------- */
  function setNightMode(isNightNow) {
    nightMode = !!isNightNow;
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i];
      l.uniforms.uNight.value = nightMode ? 1 : 0;
      if (l.spot) {
        l.spot.intensity = nightMode ? l.spotIntensity : 0;
        l.spot.visible = nightMode;
      }
      l.beam.visible = nightMode;
      l.pool.visible = nightMode;
      l.halo.visible = nightMode;
      l.lensMat.color.setHex(nightMode ? l.pastelHex : 0x1d2226);
    }
    group.userData.isNight = nightMode;
  }

  /* ---------- cleanup ---------- */
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    const geoSet = new Set();
    const matSet = new Set();
    const texSet = new Set(textures);
    group.traverse(function (o) {
      if (o.geometry) geoSet.add(o.geometry);
      const m = o.material;
      if (Array.isArray(m)) {
        for (let i = 0; i < m.length; i++) matSet.add(m[i]);
      } else if (m) {
        matSet.add(m);
      }
      if (o.isLight && typeof o.dispose === 'function') {
        try { o.dispose(); } catch (err) {}
      }
    });
    matSet.forEach(function (m) {
      if (m.map) texSet.add(m.map);
      if (m.emissiveMap) texSet.add(m.emissiveMap);
      if (typeof m.dispose === 'function') m.dispose();
    });
    geoSet.forEach(function (g) { if (g && g.dispose) g.dispose(); });
    texSet.forEach(function (t) { if (t && t.dispose) t.dispose(); });
    if (group.parent) group.parent.remove(group);
  }

  /* ---------- placement convenience (same conventions as other modules) ---------- */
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

  group.userData.whiteHouseFlagRow = true;
  group.userData.isNight = isNight;
  group.userData.flagNames = FLAG_LABELS.slice();
  group.userData.pastelColors = FLAG_PASTEL.slice();
  group.userData.update = update;
  group.userData.setNightMode = setNightMode;
  group.userData.updateColliders = updateColliders;
  group.userData.colliders = colliders;
  group.userData.dispose = dispose;

  updateColliders();
  setNightMode(isNight);
  update(0, {
    windAngleRad: isFinite(Number(opts.windAngleRad)) ? Number(opts.windAngleRad) : 0.35,
    windSpeed: isFinite(Number(opts.windSpeed)) ? Number(opts.windSpeed) : 1.0,
    wetness: isFinite(Number(opts.wetness)) ? Number(opts.wetness) : 0
  });

  return {
    group: group,
    colliders: colliders,
    updateColliders: updateColliders,
    update: update,
    setNightMode: setNightMode,
    dispose: dispose
  };
}

export default createWhiteHouseFlagRow;
