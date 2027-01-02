/* OrnateChineseGardenPSX.js
 * Standalone ES6 Three.js module - 1998 PSX-style elongated oval Chinese garden
 * island median for the Golden Dragon Restaurant turnaround loop, with:
 * carved stone balustrade, golden Baal statue, calligraphy pillars, octagonal
 * koi pond with animated koi/lily/lotus, miniature stone pavilion + wind chime,
 * swaying bamboo groves, stone/red lanterns and a procedural Web Audio
 * soundscape (water trickle, koi splashes, bamboo rustle, pentatonic chimes).
 *
 *   import { createOrnateChineseGardenPSX } from './OrnateChineseGardenPSX.js';
 */
import * as THREE from 'three';

const DEG = Math.PI / 180;
const DEFAULT_LENGTH = 22.0;
const DEFAULT_WIDTH = 11.5;
const BASE_H = 0.25;
const RAIL_H = 0.75;
const OVAL_POWER = 2.5;

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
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
function canvasTexture(canvas, repeat) {
  const t = new THREE.CanvasTexture(canvas);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.anisotropy = 1;
  if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  if (THREE.SRGBColorSpace != null) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/* ---------- procedural PSX pixel textures ---------- */
function makeStoneTexture(seed, base, dark, light) {
  const c = makeCanvas(64, 64), g = c.getContext('2d'), rnd = seeded(seed);
  g.imageSmoothingEnabled = false;
  g.fillStyle = base; g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 460; i++) {
    const x = (rnd() * 64) | 0, y = (rnd() * 64) | 0;
    g.fillStyle = rnd() < 0.55 ? dark : light;
    g.globalAlpha = 0.18 + rnd() * 0.36;
    const s = rnd() < 0.25 ? 3 : (rnd() < 0.6 ? 2 : 1);
    g.fillRect(x, y, s, rnd() < 0.3 ? s : 1);
  }
  g.globalAlpha = 1;
  // weathered seams / cracks
  g.fillStyle = dark;
  g.globalAlpha = 0.45;
  for (let k = 0; k < 5; k++) {
    let x = (rnd() * 64) | 0, y = (rnd() * 64) | 0;
    for (let s = 0; s < 12; s++) {
      g.fillRect(x, y, 1, 1);
      x = (x + ((rnd() * 3) | 0) - 1 + 64) % 64;
      y = (y + 1) % 64;
    }
  }
  g.globalAlpha = 1;
  return canvasTexture(c, true);
}
function makeFlagstoneTexture(seed) {
  const c = makeCanvas(64, 64), g = c.getContext('2d'), rnd = seeded(seed);
  g.fillStyle = '#7c7e78'; g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 280; i++) {
    const x = (rnd() * 64) | 0, y = (rnd() * 64) | 0;
    const v = 100 + ((rnd() * 58) | 0);
    g.fillStyle = 'rgb(' + v + ',' + (v + 2) + ',' + (v - 3) + ')';
    g.fillRect(x, y, 2, rnd() < 0.5 ? 2 : 1);
  }
  // irregular flagstone joints
  g.strokeStyle = '#3d413f'; g.lineWidth = 2;
  for (let y = 0; y <= 64; y += 20) {
    g.beginPath(); g.moveTo(0, y + ((y / 20) % 2 ? 2 : -2));
    for (let x = 0; x <= 64; x += 12) g.lineTo(x, y + Math.sin(x * 0.4 + y) * 3);
    g.stroke();
  }
  for (let x = 0; x <= 64; x += 22) {
    g.beginPath(); g.moveTo(x + 3, 0); g.lineTo(x - 2, 64); g.stroke();
  }
  return canvasTexture(c, true);
}
function makeSoilTexture(seed) {
  const c = makeCanvas(64, 64), g = c.getContext('2d'), rnd = seeded(seed);
  g.fillStyle = '#3d4b2c'; g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 520; i++) {
    const x = (rnd() * 64) | 0, y = (rnd() * 64) | 0;
    const p = rnd();
    g.fillStyle = p < 0.35 ? '#28351e' : p < 0.7 ? '#4e6037' : p < 0.88 ? '#5b573a' : '#6b7950';
    g.fillRect(x, y, p < 0.2 ? 2 : 1, p < 0.25 ? 2 : 1);
  }
  return canvasTexture(c, true);
}
function makeGoldTexture(seed) {
  const c = makeCanvas(64, 64), g = c.getContext('2d'), rnd = seeded(seed);
  // Light hammered-gold values; the gold material's 0xd4a22a color multiplies
  // this map so the final surface still reads as bright molten gold.
  g.fillStyle = '#fff2c8'; g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 420; i++) {
    const x = (rnd() * 64) | 0, y = (rnd() * 64) | 0;
    const r = rnd();
    g.fillStyle = r < 0.34 ? '#ffffff' : r < 0.68 ? '#d9c490' : '#b29a68';
    g.globalAlpha = 0.35 + rnd() * 0.42;
    g.fillRect(x, y, 2 + ((rnd() * 3) | 0), 1 + ((rnd() * 2) | 0));
  }
  g.globalAlpha = 1;
  return canvasTexture(c, true);
}
function makeRoofTileTexture(seed) {
  const c = makeCanvas(64, 64), g = c.getContext('2d'), rnd = seeded(seed);
  g.fillStyle = '#3c4347'; g.fillRect(0, 0, 64, 64);
  for (let x = 0; x < 64; x += 8) {
    g.fillStyle = 'rgba(118,126,129,0.38)'; g.fillRect(x + 1, 0, 2, 64);
    g.fillStyle = 'rgba(19,23,25,0.55)'; g.fillRect(x + 5, 0, 2, 64);
  }
  for (let y = 0; y < 64; y += 12) {
    g.fillStyle = 'rgba(20,24,26,0.58)'; g.fillRect(0, y, 64, 2);
    g.fillStyle = 'rgba(100,109,112,0.32)'; g.fillRect(0, y + 2, 64, 1);
  }
  for (let i = 0; i < 100; i++) {
    g.fillStyle = 'rgba(150,158,158,0.16)';
    g.fillRect((rnd() * 64) | 0, (rnd() * 64) | 0, 1, 1);
  }
  return canvasTexture(c, true);
}
function makeWaterTexture(seed) {
  const c = makeCanvas(64, 64), g = c.getContext('2d'), rnd = seeded(seed);
  g.fillStyle = '#13494a'; g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 220; i++) {
    const x = (rnd() * 64) | 0, y = (rnd() * 64) | 0;
    g.fillStyle = rnd() < 0.5 ? '#1f6b68' : '#0c383a';
    g.globalAlpha = 0.35 + rnd() * 0.4;
    g.fillRect(x, y, 3 + ((rnd() * 5) | 0), 1);
  }
  g.globalAlpha = 0.5; g.fillStyle = '#9fd0c1';
  for (let i = 0; i < 90; i++) {
    g.fillRect((rnd() * 64) | 0, (rnd() * 64) | 0, 2, 1);
  }
  g.globalAlpha = 1;
  return canvasTexture(c, true);
}
function makeLatticeTexture(seed) {
  const c = makeCanvas(64, 64), g = c.getContext('2d'), rnd = seeded(seed);
  g.fillStyle = '#777d7c'; g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 180; i++) {
    g.fillStyle = rnd() < 0.5 ? '#636a6b' : '#8a908d';
    g.fillRect((rnd() * 64) | 0, (rnd() * 64) | 0, 2, 1);
  }
  g.strokeStyle = '#2c3233'; g.lineWidth = 4;
  g.strokeRect(4, 4, 56, 56);
  g.fillStyle = '#262b2c';
  // recessed fretwork pattern
  for (let k = 0; k < 4; k++) {
    g.fillRect(8 + k * 14, 10, 5, 44);
    g.fillRect(8, 10 + k * 12, 48, 5);
  }
  g.fillStyle = '#8e9491';
  for (let k = 0; k < 3; k++) {
    g.fillRect(15 + k * 14, 15, 2, 34);
    g.fillRect(12, 15 + k * 12, 40, 2);
  }
  return canvasTexture(c, true);
}
function makeLeafTexture(seed) {
  const c = makeCanvas(64, 64), g = c.getContext('2d'), rnd = seeded(seed);
  g.clearRect(0, 0, 64, 64);
  function leaf(x, y, ang, len, col) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.fillStyle = col;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.42, -len * 0.16, len, 0);
    g.quadraticCurveTo(len * 0.42, len * 0.16, 0, 0); g.fill();
    g.fillStyle = 'rgba(20,55,25,0.55)';
    g.fillRect(len * 0.15, -0.5, len * 0.75, 1);
    g.restore();
  }
  const greens = ['#3f7b33', '#56973d', '#2f6d33', '#78a94e'];
  for (let i = 0; i < 10; i++) {
    const a = -0.9 + rnd() * 1.8;
    leaf(6 + rnd() * 12, 12 + rnd() * 40, a, 28 + rnd() * 24, greens[(rnd() * greens.length) | 0]);
  }
  for (let i = 0; i < 60; i++) {
    g.fillStyle = 'rgba(200,225,150,0.22)';
    g.fillRect((rnd() * 64) | 0, (rnd() * 64) | 0, 1, 1);
  }
  return canvasTexture(c, false);
}
function makeCalligraphyTexture(text, seed) {
  const W = 64, H = 256;
  const c = makeCanvas(W, H), g = c.getContext('2d'), rnd = seeded(seed);
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#777c7d'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) {
    const x = (rnd() * W) | 0, y = (rnd() * H) | 0;
    const v = 80 + ((rnd() * 65) | 0);
    g.fillStyle = 'rgba(' + v + ',' + (v + 3) + ',' + (v + 3) + ',0.42)';
    g.fillRect(x, y, 1 + ((rnd() * 2) | 0), 1 + ((rnd() * 2) | 0));
  }
  g.strokeStyle = 'rgba(45,49,50,0.7)'; g.lineWidth = 2;
  g.strokeRect(2, 2, W - 4, H - 4);
  // weathered stone cracks
  g.strokeStyle = 'rgba(52,55,56,0.55)'; g.lineWidth = 1;
  for (let k = 0; k < 4; k++) {
    let x = 6 + rnd() * (W - 12), y = 8 + rnd() * (H - 30);
    g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 7; s++) { x += (rnd() - 0.5) * 7; y += 4 + rnd() * 4; g.lineTo(x, y); }
    g.stroke();
  }
  // vertical red/gold-inlaid calligraphy characters
  const chars = Array.from(String(text || '风调雨顺'));
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const step = H / (chars.length + 0.6);
  for (let i = 0; i < chars.length; i++) {
    const cy = step * (i + 0.8);
    g.font = 'bold 44px "SimSun","Songti SC","Noto Serif CJK SC","Microsoft YaHei",serif';
    g.lineWidth = 5; g.strokeStyle = '#8e221b';
    g.strokeText(chars[i], W * 0.5, cy);
    g.lineWidth = 2; g.strokeStyle = '#ffcf5c';
    g.strokeText(chars[i], W * 0.5, cy);
    g.fillStyle = '#e8b13c';
    g.fillText(chars[i], W * 0.5, cy);
  }
  // small red seal block at the base
  g.fillStyle = '#a3291e'; g.fillRect(21, 226, 22, 22);
  g.strokeStyle = '#ffd27a'; g.lineWidth = 2; g.strokeRect(24, 229, 16, 16);
  g.fillStyle = '#ffd27a'; g.fillRect(28, 233, 8, 2); g.fillRect(28, 239, 8, 2);
  return canvasTexture(c, false);
}

/* ---------- custom polygon geometry helpers ---------- */
function superEllipsePoint(theta, halfL, halfW, p) {
  const ct = Math.cos(theta), st = Math.sin(theta);
  const ex = 2 / p;
  return {
    x: halfL * Math.sign(ct) * Math.pow(Math.abs(ct), ex),
    z: halfW * Math.sign(st) * Math.pow(Math.abs(st), ex)
  };
}
function superEllipsePoints(halfL, halfW, p, segs) {
  const pts = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push(superEllipsePoint(a, halfL, halfW, p));
  }
  return pts;
}
function insideOval(x, z, halfL, halfW, p, margin) {
  const m = margin || 0;
  const a = Math.max(0.01, halfL - m), b = Math.max(0.01, halfW - m);
  return Math.pow(Math.abs(x) / a, p) + Math.pow(Math.abs(z) / b, p) <= 1.0;
}
function fanTopGeometry(pts, y, uvScale) {
  const pos = [0, y, 0], nor = [0, 1, 0], uv = [0.5, 0.5], idx = [];
  const sc = uvScale || 0.5;
  for (let i = 0; i < pts.length; i++) {
    pos.push(pts[i].x, y, pts[i].z);
    nor.push(0, 1, 0);
    uv.push(0.5 + pts[i].x * sc, 0.5 + pts[i].z * sc);
  }
  for (let i = 0; i < pts.length; i++) {
    const a = 1 + i, b = 1 + ((i + 1) % pts.length);
    idx.push(0, b, a); // upward-facing winding
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}
function ringTopGeometry(outer, inner, y, uvScale) {
  const pos = [], nor = [], uv = [], idx = [];
  const n = outer.length, sc = uvScale || 0.5;
  for (let i = 0; i < n; i++) {
    const o = outer[i], q = inner[i % inner.length];
    pos.push(o.x, y, o.z, q.x, y, q.z);
    nor.push(0, 1, 0, 0, 1, 0);
    uv.push(0.5 + o.x * sc, 0.5 + o.z * sc, 0.5 + q.x * sc, 0.5 + q.z * sc);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2, b = a + 1, c = ((i + 1) % n) * 2, d = c + 1;
    idx.push(a, d, c, a, b, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}
function sideWallGeometry(pts, y0, y1, uvPerMeter, inward) {
  const pos = [], nor = [], uv = [], idx = [];
  const n = pts.length, sc = uvPerMeter || 0.5;
  let perim = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    let nx = dz / len, nz = -dx / len;
    if (inward) { nx = -nx; nz = -nz; }
    const p0 = pos.length / 3;
    pos.push(a.x, y0, a.z, b.x, y0, b.z, b.x, y1, b.z, a.x, y1, a.z);
    for (let k = 0; k < 4; k++) nor.push(nx, 0, nz);
    uv.push(perim * sc, 0, (perim + len) * sc, 0, (perim + len) * sc, (y1 - y0) * sc, perim * sc, (y1 - y0) * sc);
    if (!inward) idx.push(p0, p0 + 1, p0 + 2, p0, p0 + 2, p0 + 3);
    else idx.push(p0, p0 + 2, p0 + 1, p0, p0 + 3, p0 + 2);
    perim += len;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}
function planeWithUV(w, l, texScale) {
  const geo = new THREE.PlaneGeometry(w, l, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const uv = geo.attributes.uv;
  const sc = texScale || 0.6;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * w * sc, uv.getY(i) * l * sc);
  }
  return geo;
}

/* ========================================================================== */
export function createOrnateChineseGardenPSX(options = {}) {
  const opts = options || {};
  const group = new THREE.Group();
  group.name = opts.name || 'OrnateChineseGardenPSX';
  const colliders = [];
  let localColliders = [];
  const curbInset = isFinite(Number(opts.curbInset)) ? Math.max(0, Number(opts.curbInset)) : 0.15;
  let length = isFinite(Number(opts.length)) ? Math.max(4, Number(opts.length)) : DEFAULT_LENGTH;
  let width = isFinite(Number(opts.width)) ? Math.max(3, Number(opts.width)) : DEFAULT_WIDTH;
  let content = null;
  let builtL = 0, builtW = 0;
  let disposed = false;
  let elapsed = 0;
  let nightMode = false;
  let enableAudio = opts.enableAudio !== false;
  let audioVolume = 1;
  let audioMuted = false;
  let statueYaw = isFinite(Number(opts.statueYaw)) ? Number(opts.statueYaw) : -Math.PI / 2;

  // Runtime references to animated objects / materials / night lights.
  let refs = null;

  /* ---------- placement options ---------- */
  if (isFinite(Number(opts.x))) group.position.x = Number(opts.x);
  if (isFinite(Number(opts.y))) group.position.y = Number(opts.y);
  if (isFinite(Number(opts.z))) group.position.z = Number(opts.z);
  if (isFinite(Number(opts.rotationY))) group.rotation.y = Number(opts.rotationY);
  if (opts.parent && typeof opts.parent.add === 'function') opts.parent.add(group);

  /* ---------- audio system ---------- */
  const audio = {
    ctx: null, ownsCtx: false, ready: false, unlocked: false,
    master: null, waterGain: null, bambooGain: null,
    bambooLfoGainA: null, bambooLfoGainB: null,
    sources: [], nodes: [], timers: [],
    chimeTimer: 1.5, knockTimer: 2.2, splashTimer: 5.5,
    spatial: 0, audible: false, lastGain: -1,
    keyHandler: null, pointerHandler: null
  };
  const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.00, 1046.50];

  function ensureAudioContext() {
    if (audio.ctx) return audio.ctx;
    let ctx = opts.audioContext || null;
    if (ctx) {
      audio.ownsCtx = false;
    } else {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (err) { return null; }
      audio.ownsCtx = true;
    }
    audio.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    audio.master = master;

    // Shared pink/white noise buffer.
    const len = Math.max(1, Math.floor(ctx.sampleRate * 2.0));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.0990460;
      b1 = 0.96300 * b1 + white * 0.2965164;
      b2 = 0.57000 * b2 + white * 1.0526913;
      const pink = (b0 + b1 + b2 + white * 0.1848) * 0.25;
      d[i] = clamp(white * 0.55 + pink * 0.75, -1, 1);
    }
    audio.noiseBuffer = buf;
    function loopNoise() {
      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      audio.sources.push(src);
      return src;
    }
    function lfo(freq, depth, targetParam) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = freq;
      g.gain.value = depth;
      osc.connect(g); g.connect(targetParam);
      osc.start();
      audio.nodes.push(osc, g);
      return g;
    }

    // 1) Koi pond water trickle: dual resonant bandpass filters + slow LFOs.
    const waterGain = ctx.createGain(); waterGain.gain.value = 0.055;
    waterGain.connect(master);
    audio.waterGain = waterGain;
    const wNoise = loopNoise();
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 650; f1.Q.value = 4.5;
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1350; f2.Q.value = 4.5;
    const g1 = ctx.createGain(); g1.gain.value = 0.8;
    const g2 = ctx.createGain(); g2.gain.value = 0.55;
    wNoise.connect(f1); f1.connect(g1); g1.connect(waterGain);
    wNoise.connect(f2); f2.connect(g2); g2.connect(waterGain);
    lfo(0.17, 180, f1.frequency);
    lfo(0.29, 260, f2.frequency);
    lfo(0.13, 0.018, waterGain.gain);
    const dropLfo = ctx.createOscillator(); dropLfo.type = 'sine'; dropLfo.frequency.value = 0.09;
    const dropG = ctx.createGain(); dropG.gain.value = 0.018;
    const dropTarget = ctx.createGain(); dropTarget.gain.value = 1;
    dropLfo.connect(dropG); dropG.connect(dropTarget);
    dropTarget.connect(waterGain.gain);
    dropLfo.start(); audio.nodes.push(dropLfo, dropG, dropTarget);
    wNoise.start();

    // 2) Bamboo leaf/stalk rustle: high-pass + bandpass pink noise, dual wind LFOs.
    const bambooGain = ctx.createGain(); bambooGain.gain.value = 0.025;
    bambooGain.connect(master);
    audio.bambooGain = bambooGain;
    const bNoise = loopNoise();
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2400; hp.Q.value = 0.7;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3400; bp.Q.value = 1.8;
    bNoise.connect(hp); hp.connect(bp); bp.connect(bambooGain);
    audio.bambooLfoGainA = lfo(0.18, 0.022, bambooGain.gain);
    audio.bambooLfoGainB = lfo(0.43, 0.014, bambooGain.gain);
    bNoise.start();

    audio.ready = true;
    applyAudioGain(true);
    return ctx;
  }

  function applyAudioGain(force) {
    if (!audio.ctx || !audio.master || !audio.ready) return;
    const vol = audioMuted ? 0 : audioVolume;
    const target = vol * audio.spatial;
    if (!force && Math.abs(target - audio.lastGain) < 0.002) return;
    audio.lastGain = target;
    try { audio.master.gain.setTargetAtTime(target, audio.ctx.currentTime, 0.14); } catch (err) {}
  }

  function unlockAudio() {
    if (!enableAudio || disposed) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;
    audio.unlocked = true;
    try {
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(function () {});
    } catch (err) {}
  }

  function bindGestureUnlock() {
    if (!enableAudio || typeof window === 'undefined' || audio.keyHandler) return;
    audio.keyHandler = function () { unlockAudio(); };
    audio.pointerHandler = function () { unlockAudio(); };
    window.addEventListener('keydown', audio.keyHandler, { passive: true });
    window.addEventListener('pointerdown', audio.pointerHandler, { passive: true });
  }
  function unbindGestureUnlock() {
    if (typeof window === 'undefined') return;
    if (audio.keyHandler) window.removeEventListener('keydown', audio.keyHandler);
    if (audio.pointerHandler) window.removeEventListener('pointerdown', audio.pointerHandler);
    audio.keyHandler = audio.pointerHandler = null;
  }

  function playKoiSplash(intensity) {
    if (!audio.ready || !audio.unlocked || !audio.ctx || audio.spatial < 0.02) return;
    const ctx = audio.ctx, t = ctx.currentTime;
    const body = clamp(intensity == null ? 1 : intensity, 0.5, 1.4);
    // Filtered water noise burst sweeping 450 -> 180 Hz over 0.28 s.
    const src = ctx.createBufferSource(); src.buffer = audio.noiseBuffer; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.3;
    bp.frequency.setValueAtTime(450 * (0.85 + Math.random() * 0.3), t);
    bp.frequency.exponentialRampToValueAtTime(180, t + 0.28);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.15 * body, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    src.connect(bp); bp.connect(g); g.connect(audio.master);
    src.start(t); src.stop(t + 0.36);
    // 2-3 tiny resonant bubble-pop sine chirps 320 -> 680 Hz, ~45 ms each.
    const pops = 2 + ((Math.random() * 2) | 0);
    for (let i = 0; i < pops; i++) {
      const t0 = t + 0.02 + i * (0.035 + Math.random() * 0.04);
      const osc = ctx.createOscillator(); osc.type = 'sine';
      const f0 = 320 * (0.85 + Math.random() * 0.3);
      osc.frequency.setValueAtTime(f0, t0);
      osc.frequency.exponentialRampToValueAtTime(680 * (0.85 + Math.random() * 0.3), t0 + 0.045);
      const pg = ctx.createGain();
      pg.gain.setValueAtTime(0.0001, t0);
      pg.gain.exponentialRampToValueAtTime(0.055 * body, t0 + 0.006);
      pg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.055);
      osc.connect(pg); pg.connect(audio.master);
      osc.start(t0); osc.stop(t0 + 0.07);
    }
  }

  function playChimeNote(freq, vel) {
    if (!audio.ready || !audio.unlocked || !audio.ctx) return;
    const ctx = audio.ctx, t = ctx.currentTime;
    const v = (vel == null ? 0.11 : vel) * (0.78 + Math.random() * 0.28);
    const partials = [[1, 1.0, 'sine'], [2.01, 0.22, 'triangle'], [3.02, 0.09, 'sine']];
    partials.forEach(function (pt) {
      const osc = ctx.createOscillator(); osc.type = pt[2];
      osc.frequency.setValueAtTime(freq * pt[0], t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v * pt[1]), t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
      osc.connect(g); g.connect(audio.master);
      osc.start(t); osc.stop(t + 3.0);
    });
  }

  function playBambooKnock() {
    if (!audio.ready || !audio.unlocked || !audio.ctx) return;
    const ctx = audio.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator(); osc.type = 'triangle';
    osc.frequency.setValueAtTime(580 + Math.random() * 45, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.04, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(g); g.connect(audio.master);
    osc.start(t); osc.stop(t + 0.2);
  }

  function disposeAudio() {
    if (!audio.ctx) return;
    const ctx = audio.ctx;
    audio.sources.forEach(function (s) { try { s.stop(); } catch (e) {} try { s.disconnect(); } catch (e) {} });
    audio.nodes.forEach(function (n) { try { n.stop && n.stop(); } catch (e) {} try { n.disconnect(); } catch (e) {} });
    audio.sources.length = 0; audio.nodes.length = 0;
    if (audio.master) { try { audio.master.disconnect(); } catch (e) {} }
    if (audio.ownsCtx) { try { ctx.close(); } catch (e) {} }
    audio.ctx = null; audio.ready = false; audio.unlocked = false; audio.master = null;
    audio.waterGain = null; audio.bambooGain = null; audio.spatial = 0; audio.lastGain = -1;
  }

  /* ---------- content builder ---------- */
  function disposeContent() {
    if (!content) return;
    const geos = new Set(), mats = new Set(), texs = new Set(), lights = [];
    content.traverse(function (o) {
      if (o.geometry) geos.add(o.geometry);
      const m = o.material;
      if (Array.isArray(m)) m.forEach(function (x) { if (x) mats.add(x); });
      else if (m) mats.add(m);
      if (o.isLight) lights.push(o);
    });
    mats.forEach(function (m) {
      if (m.map) texs.add(m.map);
      if (m.emissiveMap) texs.add(m.emissiveMap);
      if (typeof m.dispose === 'function') m.dispose();
    });
    texs.forEach(function (t) { if (t && t.dispose) t.dispose(); });
    geos.forEach(function (g) { if (g && g.dispose) g.dispose(); });
    lights.forEach(function (l) { if (typeof l.dispose === 'function') try { l.dispose(); } catch (e) {} });
    group.remove(content);
    content = null;
  }

  function buildContent(L, W) {
    disposeContent();
    content = new THREE.Group();
    content.name = 'OrnateChineseGardenContent';
    group.add(content);
    const halfL = L / 2, halfW = W / 2;
    const sx = L / DEFAULT_LENGTH;
    const sz = W / DEFAULT_WIDTH;
    const s = Math.max(0.55, Math.min(sx, sz));
    const rnd = seeded(0x0c6a2d1);
    const local = [];
    refs = {
      koi: [], ripples: [], lilyPads: [], lotuses: [], bamboo: [], redLanterns: [],
      torchLights: [], lanternGlowMats: [], redGlowMats: [], statueLights: [],
      waterTex: null, waterMat: null, chime: null, chimePendulum: null,
      positionAnchors: { pondX: 0, pavilionZ: 0, chimePos: new THREE.Vector3() }
    };

    /* textures & materials */
    const stoneBaseTex = makeStoneTexture(0x51a701, '#838884', '#4d5354', '#b0b4ae');
    const stoneDarkTex = makeStoneTexture(0x51a702, '#606665', '#363b3d', '#8b908d');
    const flagTex = makeFlagstoneTexture(0x51a703);
    const soilTex = makeSoilTexture(0x51a704);
    const goldTex = makeGoldTexture(0x51a705);
    const roofTex = makeRoofTileTexture(0x51a706);
    const latticeTex = makeLatticeTexture(0x51a707);
    const leafTex = makeLeafTexture(0x51a708);
    const waterTex = makeWaterTexture(0x51a709);
    waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping;

    const graniteMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: stoneBaseTex, roughness: 0.94, metalness: 0.03, flatShading: true, side: THREE.DoubleSide
    });
    const graniteDarkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: stoneDarkTex, roughness: 0.94, metalness: 0.04, flatShading: true, side: THREE.DoubleSide
    });
    const curbTopMat = new THREE.MeshStandardMaterial({
      color: 0xf2f2ea, map: stoneBaseTex, roughness: 0.9, metalness: 0.03, side: THREE.DoubleSide
    });
    const soilMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: soilTex, roughness: 0.98, metalness: 0.0, side: THREE.DoubleSide
    });
    const flagMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: flagTex, roughness: 0.92, metalness: 0.02, side: THREE.DoubleSide
    });
    const latticeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: latticeTex, roughness: 0.9, metalness: 0.02, side: THREE.DoubleSide
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xd4a22a, map: goldTex, metalness: 0.78, roughness: 0.32, flatShading: true,
      emissive: 0x332000, emissiveIntensity: 0.08
    });
    const goldDarkMat = new THREE.MeshStandardMaterial({
      color: 0xa57a1d, map: goldTex, metalness: 0.72, roughness: 0.38, flatShading: true,
      emissive: 0x1e1200, emissiveIntensity: 0.05
    });
    const vermilionMat = new THREE.MeshStandardMaterial({
      color: 0xa73224, roughness: 0.62, metalness: 0.08, flatShading: true,
      emissive: 0x2a0804, emissiveIntensity: 0.12
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: roofTex, roughness: 0.88, metalness: 0.06, flatShading: true, side: THREE.DoubleSide
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc8983a, roughness: 0.34, metalness: 0.72, flatShading: true
    });
    const pondBedMat = new THREE.MeshStandardMaterial({
      color: 0x163e3e, roughness: 0.92, metalness: 0.02, side: THREE.DoubleSide
    });
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x9bd0c2, map: waterTex, transparent: true, opacity: 0.72,
      roughness: 0.12, metalness: 0.5, emissive: 0x0d3435, emissiveIntensity: 0.3,
      side: THREE.DoubleSide, depthWrite: false
    });
    waterMat.name = 'gardenKoiWater';
    refs.waterTex = waterTex; refs.waterMat = waterMat;
    const lilyMat = new THREE.MeshLambertMaterial({ color: 0x3f7d3f, side: THREE.DoubleSide, flatShading: true });
    const lotusPinkMat = new THREE.MeshLambertMaterial({ color: 0xf3a8c2, side: THREE.DoubleSide, flatShading: true });
    const lotusWhiteMat = new THREE.MeshLambertMaterial({ color: 0xffe7ef, side: THREE.DoubleSide, flatShading: true });
    const lotusCenterMat = new THREE.MeshLambertMaterial({ color: 0xffd24a, emissive: 0x4a2c00, emissiveIntensity: 0.3, flatShading: true });
    const mossRockMat = new THREE.MeshStandardMaterial({
      color: 0x5f6d58, roughness: 0.97, metalness: 0.0, flatShading: true
    });
    const mossMat = new THREE.MeshStandardMaterial({
      color: 0x4c6a3a, roughness: 0.98, metalness: 0.0, flatShading: true
    });
    const shrubMat = new THREE.MeshLambertMaterial({ color: 0x3d6a35, flatShading: true });
    const bambooMat = new THREE.MeshStandardMaterial({
      color: 0x5f8a3a, roughness: 0.8, metalness: 0.02, flatShading: true
    });
    const bambooNodeMat = new THREE.MeshStandardMaterial({
      color: 0x314d24, roughness: 0.88, metalness: 0.02, flatShading: true
    });
    const leafMat = new THREE.MeshLambertMaterial({
      map: leafTex, transparent: true, alphaTest: 0.36, side: THREE.DoubleSide,
      color: 0xffffff, flatShading: true, depthWrite: false
    });
    const stoneLanternMat = new THREE.MeshStandardMaterial({
      color: 0x9a9b92, map: stoneBaseTex, roughness: 0.92, metalness: 0.03, flatShading: true
    });
    const lanternGlowMat = new THREE.MeshStandardMaterial({
      color: 0x3a3020, emissive: 0xffaa33, emissiveIntensity: 0.0, roughness: 0.6, metalness: 0.0, flatShading: true
    });
    const redLanternMat = new THREE.MeshStandardMaterial({
      color: 0xb22c1e, emissive: 0xff3b1f, emissiveIntensity: 0.12, roughness: 0.6, metalness: 0.05, flatShading: true
    });
    refs.lanternGlowMats.push(lanternGlowMat);
    refs.redGlowMats.push(redLanternMat);
    refs.goldMat = goldMat;

    function addLocalCollider(minX, minY, minZ, maxX, maxY, maxZ) {
      local.push(new THREE.Box3(new THREE.Vector3(minX, minY, minZ), new THREE.Vector3(maxX, maxY, maxZ)));
    }
    function addMesh(geo, mat, parent, x, y, z, rx, ry, rz) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x || 0, y || 0, z || 0);
      if (rx) m.rotation.x = rx;
      if (ry) m.rotation.y = ry;
      if (rz) m.rotation.z = rz;
      (parent || content).add(m);
      return m;
    }
    /* ---------- 1. oval stadium base, curb, soil, flagstone paths ---------- */
    const baseSegs = 72;
    const outerPts = superEllipsePoints(halfL, halfW, OVAL_POWER, baseSegs);
    const curbW = 0.32;
    const innerPts = superEllipsePoints(Math.max(0.5, halfL - curbW), Math.max(0.5, halfW - curbW), OVAL_POWER, baseSegs);
    // outer vertical face
    addMesh(sideWallGeometry(outerPts, 0, BASE_H, 0.55, false), graniteDarkMat, content);
    // curb top ring
    addMesh(ringTopGeometry(outerPts, innerPts, BASE_H, 0.5), curbTopMat, content);
    // inner curb face down to recessed soil bed
    addMesh(sideWallGeometry(innerPts, 0.20, BASE_H, 0.55, true), graniteDarkMat, content);
    // recessed soil/moss bed
    addMesh(fanTopGeometry(innerPts, 0.205, 0.35), soilMat, content);

    // stone flagstone courtyard walkway: central axis + entry spur
    const statueX = -halfL * 0.56;
    const pondX = halfL * 0.56;
    const plinthHalf = 1.9 * s;
    const pondR = 2.6 * s;
    const pavHalf = 1.7 * s;
    const entryX = -halfL * 0.35;
    const pathY = 0.232;
    const walkW = Math.max(1.1, 1.6 * s);
    (function buildWalkways() {
      // main central walkway
      const x0 = statueX + plinthHalf + 0.05;
      const x1 = pondX - pondR - 0.05;
      const len = Math.max(0.5, x1 - x0);
      const mainGeo = planeWithUV(len, walkW, 0.72);
      addMesh(mainGeo, flagMat, content, (x0 + x1) * 0.5, pathY, 0);
      // entry spur from the north (+Z) gap to the central walkway
      const z0 = 0;
      const z1 = innerPts.reduce(function (mx, p) { return p.x > entryX - 0.4 && p.x < entryX + 0.4 ? Math.max(mx, p.z) : mx; }, 0) - 0.28;
      const spurLen = Math.max(0.5, z1 - z0);
      const spurGeo = planeWithUV(walkW, spurLen, 0.72);
      addMesh(spurGeo, flagMat, content, entryX, pathY + 0.002, (z0 + z1) * 0.5);
      // small circular/octagonal courtyard apron around the pavilion
      const apronR = pavHalf + 0.55 * s;
      const apron = new THREE.CircleGeometry(apronR, 8, Math.PI / 8);
      apron.rotateX(-Math.PI / 2);
      const uv = apron.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * apronR * 1.2, uv.getY(i) * apronR * 1.2);
      addMesh(apron, flagMat, content, 0, pathY + 0.003, 0);
    })();
    /* ---------- 2. carved stone balustrade fence ---------- */
    (function buildBalustrade() {
      const midPts = superEllipsePoints(Math.max(0.4, halfL - curbW * 0.5), Math.max(0.4, halfW - curbW * 0.5), OVAL_POWER, baseSegs);
      // approximate perimeter
      let perim = 0;
      for (let i = 0; i < baseSegs; i++) {
        const a = midPts[i], b = midPts[(i + 1) % baseSegs];
        perim += Math.hypot(b.x - a.x, b.z - a.z);
      }
      const gapHalf = 1.3;
      const posts = [], panels = [], railsTop = [], railsBot = [], finials = [];
      const postGeo = new THREE.BoxGeometry(0.28, RAIL_H, 0.28);
      const finialGeo = new THREE.IcosahedronGeometry(0.145, 1);
      const panelGeo = new THREE.BoxGeometry(0.16, 0.44, 1);
      const railGeo = new THREE.BoxGeometry(0.20, 0.075, 1);
      // collect kept outline points and segments (skipping the entry gap)
      const kept = [];
      for (let i = 0; i < baseSegs; i++) {
        const p = midPts[i];
        const inGap = p.z > halfW * 0.42 && Math.abs(p.x - entryX) <= gapHalf;
        kept.push(inGap ? null : p);
      }
      const yPostCenter = BASE_H + RAIL_H * 0.5;
      const yFinial = BASE_H + RAIL_H + 0.12;
      const yRailTop = BASE_H + RAIL_H - 0.09;
      const yRailBot = BASE_H + 0.12;
      const yPanel = BASE_H + 0.42;
      const placements = { post: [], finial: [], panel: [], rt: [], rb: [] };
      for (let i = 0; i < baseSegs; i++) {
        const a = midPts[i], b = midPts[(i + 1) % baseSegs], an = kept[i], bn = kept[(i + 1) % baseSegs];
        const segMid = { x: (a.x + b.x) * 0.5, z: (a.z + b.z) * 0.5 };
        const segInGap = segMid.z > halfW * 0.42 && Math.abs(segMid.x - entryX) <= gapHalf + 0.12;
        if (an) placements.post.push({ x: a.x, z: a.z });
        if (!an || !bn || segInGap) continue;
        // endpoints and orientation for this segment
        const dx = b.x - a.x, dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 0.08) continue;
        const yaw = Math.atan2(dx, dz);
        const mx = segMid.x, mz = segMid.z;
        placements.finial.push({ x: a.x, z: a.z });
        placements.panel.push({ x: mx, z: mz, yaw: yaw, len: Math.max(0.15, len - 0.18) });
        placements.rt.push({ x: mx, z: mz, yaw: yaw, len: Math.max(0.15, len - 0.06) });
        placements.rb.push({ x: mx, z: mz, yaw: yaw, len: Math.max(0.15, len - 0.06) });
        // collider AABB for this perimeter segment (skip gap)
        const bx0 = Math.min(a.x, b.x) - 0.2, bx1 = Math.max(a.x, b.x) + 0.2;
        const bz0 = Math.min(a.z, b.z) - 0.2, bz1 = Math.max(a.z, b.z) + 0.2;
        addLocalCollider(bx0, 0, bz0, bx1, BASE_H + RAIL_H, bz1);
      }
      // last post/finial for final kept point
      if (kept[0]) { placements.post.push({ x: kept[0].x, z: kept[0].z }); placements.finial.push({ x: kept[0].x, z: kept[0].z }); }
      function instance(list, geo, mat, yBase, useLen) {
        if (!list.length) return null;
        const inst = new THREE.InstancedMesh(geo, mat, list.length);
        const d = new THREE.Object3D();
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          d.position.set(p.x, yBase, p.z);
          d.rotation.set(0, p.yaw || 0, 0);
          const l = useLen ? p.len : 1;
          d.scale.set(1, 1, l);
          d.updateMatrix();
          inst.setMatrixAt(i, d.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
        content.add(inst);
        return inst;
      }
      instance(placements.post, postGeo, graniteMat, yPostCenter, false);
      instance(placements.finial, finialGeo, graniteDarkMat, yFinial, false);
      instance(placements.panel, panelGeo, latticeMat, yPanel, true);
      instance(placements.rt, railGeo, graniteMat, yRailTop, true);
      instance(placements.rb, railGeo, graniteDarkMat, yRailBot, true);
      // add a slightly wider cap slab on each post
      const capGeo = new THREE.BoxGeometry(0.38, 0.10, 0.38);
      instance(placements.post, capGeo, graniteDarkMat, BASE_H + RAIL_H + 0.0, false);
    })();
    /* ---------- 3. golden Baal statue on stepped stone plinth ---------- */
    (function buildStatue() {
      const plinthX = statueX;
      const tiers = [
        { w: 3.8 * s, h: 0.62 * s, y: 0 },
        { w: 3.28 * s, h: 0.54 * s, y: 0.62 * s },
        { w: 2.74 * s, h: 0.44 * s, y: 1.16 * s }
      ];
      // tier widths are 3.8 x 3.8 scaled
      tiers.forEach(function (tr, i) {
        addMesh(new THREE.BoxGeometry(tr.w, tr.h, tr.w), i === 2 ? graniteMat : graniteDarkMat,
          content, plinthX, 0.22 + tr.y + tr.h * 0.5, 0);
        // carved relief trim band
        addMesh(new THREE.BoxGeometry(tr.w + 0.08, 0.08 * s, tr.w + 0.08), graniteDarkMat,
          content, plinthX, 0.22 + tr.y + tr.h - 0.06, 0);
      });
      const plinthTop = 0.22 + 1.6 * s;
      addLocalCollider(plinthX - 1.9 * s, 0, -1.9 * s, plinthX + 1.9 * s, plinthTop, 1.9 * s);

      const statue = new THREE.Group();
      statue.name = 'BaalGoldenStatue';
      statue.position.set(plinthX, plinthTop, 0);
      statue.rotation.y = statueYaw;
      content.add(statue);
      // Build model facing +Z. Scale statue height 5.2m; base at y=0.
      const sh = 5.2 * s;
      const root = new THREE.Group();
      root.scale.setScalar(s);
      statue.add(root);
      const gold = goldMat, dark = goldDarkMat;
      // Throne base & seat
      addMesh(new THREE.BoxGeometry(1.85, 0.55, 1.25), dark, root, 0, 0.275, -0.36);
      addMesh(new THREE.BoxGeometry(1.62, 0.28, 1.08), gold, root, 0, 0.69, -0.34);
      // High throne back with ornate crest & side wings
      addMesh(new THREE.BoxGeometry(1.75, 2.35, 0.34), gold, root, 0, 1.86, -0.94);
      addMesh(new THREE.BoxGeometry(1.38, 0.28, 0.42), dark, root, 0, 3.06, -0.94);
      addMesh(new THREE.ConeGeometry(0.32, 0.65, 5), gold, root, 0, 3.32, -0.92);
      [-1, 1].forEach(function (side) {
        addMesh(new THREE.BoxGeometry(0.28, 1.55, 0.82), dark, root, side * 0.96, 1.34, -0.47);
        addMesh(new THREE.BoxGeometry(0.36, 0.26, 0.96), gold, root, side * 0.96, 2.18, -0.44);
        addMesh(new THREE.SphereGeometry(0.16, 6, 5), gold, root, side * 1.02, 2.42, -0.9);
      });
      // Seated legs / lap
      addMesh(new THREE.BoxGeometry(1.18, 0.44, 1.05), gold, root, 0, 0.96, 0.14);
      [-1, 1].forEach(function (side) {
        addMesh(new THREE.BoxGeometry(0.46, 0.62, 0.86), gold, root, side * 0.31, 0.62, 0.55);
        addMesh(new THREE.BoxGeometry(0.39, 0.95, 0.48), gold, root, side * 0.32, 0.66, 0.88, 0.16, 0, 0);
        addMesh(new THREE.BoxGeometry(0.48, 0.24, 0.42), dark, root, side * 0.32, 0.33, 1.08);
      });
      // Robed torso, broad shoulders
      addMesh(new THREE.CylinderGeometry(0.62, 0.78, 1.65, 7), gold, root, 0, 1.78, -0.05);
      addMesh(new THREE.BoxGeometry(1.72, 0.62, 0.88), gold, root, 0, 2.58, -0.08);
      addMesh(new THREE.BoxGeometry(1.88, 0.24, 0.94), dark, root, 0, 2.28, -0.06);
      // Arms resting forward on lap / armrests
      [-1, 1].forEach(function (side) {
        addMesh(new THREE.BoxGeometry(0.48, 0.58, 0.58), gold, root, side * 0.94, 2.35, 0.06);
        addMesh(new THREE.CylinderGeometry(0.24, 0.28, 1.0, 6), gold, root, side * 1.02, 1.96, 0.36, -0.65, 0, 0);
        addMesh(new THREE.SphereGeometry(0.25, 6, 5), gold, root, side * 1.02, 1.56, 0.72);
      });
      // Neck, head, beard
      addMesh(new THREE.CylinderGeometry(0.28, 0.34, 0.34, 7), goldDarkMat, root, 0, 3.0, 0);
      addMesh(new THREE.IcosahedronGeometry(0.44, 1), gold, root, 0, 3.42, 0.05);
      addMesh(new THREE.IcosahedronGeometry(0.33, 1), goldDarkMat, root, 0, 3.36, 0.32);
      addMesh(new THREE.ConeGeometry(0.32, 0.95, 6), goldDarkMat, root, 0, 2.94, 0.32);
      // Nose / brow ridge
      addMesh(new THREE.BoxGeometry(0.14, 0.24, 0.18), gold, root, 0, 3.43, 0.46);
      addMesh(new THREE.BoxGeometry(0.62, 0.12, 0.16), goldDarkMat, root, 0, 3.56, 0.36);
      // Royal headdress
      addMesh(new THREE.CylinderGeometry(0.48, 0.52, 0.42, 8), goldDarkMat, root, 0, 3.86, 0);
      addMesh(new THREE.CylinderGeometry(0.34, 0.44, 0.52, 8), gold, root, 0, 4.22, 0);
      addMesh(new THREE.ConeGeometry(0.16, 0.42, 6), gold, root, 0, 4.64, 0);
      // curved bull horns sweeping up from the crown
      [-1, 1].forEach(function (side) {
        let hx = side * 0.44, hy = 3.95, hz = -0.02;
        for (let k = 0; k < 4; k++) {
          const rad0 = 0.16 - k * 0.032;
          const rad1 = 0.13 - k * 0.028;
          const seg = new THREE.CylinderGeometry(Math.max(0.025, rad1), Math.max(0.025, rad0), 0.42, 5);
          const m = addMesh(seg, k < 2 ? gold : goldDarkMat, root, hx + side * 0.12 * (k + 1), hy + 0.28 + k * 0.31, hz - k * 0.05);
          m.rotation.z = -side * (0.75 - k * 0.12);
          m.rotation.x = -0.14 - k * 0.1;
        }
      });
      // Throne footrest / finials
      addMesh(new THREE.BoxGeometry(1.45, 0.20, 0.58), dark, root, 0, 0.28, 1.18);
      refs.statueGroup = statue;
    })();

    applyNightModeToMaterials(); // will be overwritten below with refs set
    /* ---------- 4. engraved stone pillars with Chinese calligraphy ---------- */
    (function buildPillars() {
      const calligraphy = ['风调雨顺', '国泰民安', '吉祥如意', '紫气东来'];
      // two flank the back statue plinth, two flank the path nearer the pond
      const pillarPos = [
        { x: statueX + plinthHalf + 0.9 * s, z: plinthHalf * 0.96 },
        { x: statueX + plinthHalf + 0.9 * s, z: -plinthHalf * 0.96 },
        { x: pondX - pondR - 0.62 * s, z: halfW * 0.28 },
        { x: pondX - pondR - 0.62 * s, z: -halfW * 0.28 }
      ];
      const pillarW = 0.65 * s, pillarH = 3.4 * s;
      pillarPos.forEach(function (p, idx) {
        // keep inside the oval
        if (!insideOval(p.x, p.z, halfL, halfW, OVAL_POWER, 0.65 * s)) {
          const k = 0.82;
          p.x *= k; p.z *= k;
        }
        const pg = new THREE.Group();
        pg.position.set(p.x, 0.22, p.z);
        content.add(pg);
        const baseMat = graniteDarkMat;
        addMesh(new THREE.BoxGeometry(pillarW * 1.5, 0.25, pillarW * 1.5), baseMat, pg, 0, 0.125, 0);
        addMesh(new THREE.BoxGeometry(pillarW * 1.25, 0.22, pillarW * 1.25), graniteMat, pg, 0, 0.36, 0);
        const tex = makeCalligraphyTexture(calligraphy[idx % calligraphy.length], 0x9001 + idx * 17);
        const faceMat = new THREE.MeshStandardMaterial({
          color: 0xffffff, map: tex, roughness: 0.92, metalness: 0.03
        });
        const sideMat = graniteMat;
        const shaft = new THREE.Mesh(
          new THREE.BoxGeometry(pillarW, pillarH, pillarW),
          [faceMat, faceMat, sideMat, sideMat, faceMat, faceMat]
        );
        shaft.position.y = 0.47 + pillarH * 0.5;
        pg.add(shaft);
        // stepped pagoda-style cap
        addMesh(new THREE.BoxGeometry(pillarW * 1.55, 0.16, pillarW * 1.55), graniteDarkMat, pg, 0, 0.55 + pillarH, 0);
        addMesh(new THREE.BoxGeometry(pillarW * 1.95, 0.13, pillarW * 1.95), graniteMat, pg, 0, 0.67 + pillarH, 0);
        const cap = addMesh(new THREE.ConeGeometry(pillarW * 1.05, 0.42 * s, 4), graniteDarkMat, pg, 0, 0.93 + pillarH, 0, 0, Math.PI / 4, 0);
        addMesh(new THREE.SphereGeometry(0.11 * s, 6, 5), graniteMat, pg, 0, 1.16 + pillarH, 0);
        addLocalCollider(p.x - pillarW * 0.75, 0, p.z - pillarW * 0.75, p.x + pillarW * 0.75, 0.22 + pillarH, p.z + pillarW * 0.75);
      });
    })();
    /* ---------- 5. octagonal koi pond, water, lilies, lotus, koi fish ---------- */
    const pondGroup = new THREE.Group();
    pondGroup.name = 'OctagonalKoiPond';
    pondGroup.position.set(pondX, 0, 0);
    content.add(pondGroup);
    refs.positionAnchors.pondX = pondX;
    (function buildPond() {
      const R = pondR;
      const rimH = 0.45;
      const rimW = 0.36 * s;
      // octagonal coping wall made from 8 low-poly box segments
      const sideLen = 2 * R * Math.tan(Math.PI / 8) + 0.16 * s;
      for (let i = 0; i < 8; i++) {
        const a = (i + 0.5) * Math.PI / 4;
        const rr = R * Math.cos(Math.PI / 8);
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        const m = addMesh(new THREE.BoxGeometry(rimW, rimH, sideLen), i % 2 ? graniteMat : graniteDarkMat, pondGroup,
          x, 0.20 + rimH * 0.5, z, 0, -a, 0);
        // slightly wider top coping slab
        addMesh(new THREE.BoxGeometry(rimW * 1.35, 0.10, sideLen + 0.1), curbTopMat, pondGroup,
          x, 0.20 + rimH + 0.04, z, 0, -a, 0);
      }
      // recessed pond bed & bottom dark liner
      const bed = new THREE.CircleGeometry(R - rimW * 0.9, 8, Math.PI / 8);
      bed.rotateX(-Math.PI / 2);
      addMesh(bed, pondBedMat, pondGroup, 0, 0.245, 0);
      // semi-transparent dithered water surface at y=0.34
      const waterGeo = new THREE.CircleGeometry(R - rimW * 0.85, 8, Math.PI / 8);
      waterGeo.rotateX(-Math.PI / 2);
      const wuv = waterGeo.attributes.uv;
      for (let i = 0; i < wuv.count; i++) wuv.setXY(i, wuv.getX(i) * 3.2, wuv.getY(i) * 3.2);
      const water = addMesh(waterGeo, waterMat, pondGroup, 0, 0.34, 0);
      water.renderOrder = 2;
      // small carved stone/bamboo water spout at one rim corner
      const spoutA = Math.PI * 0.25;
      const spx = Math.cos(spoutA) * (R * 0.93), spz = Math.sin(spoutA) * (R * 0.93);
      addMesh(new THREE.BoxGeometry(0.32 * s, 0.7 * s, 0.32 * s), graniteDarkMat, pondGroup, spx, 0.55, spz);
      addMesh(new THREE.CylinderGeometry(0.10 * s, 0.12 * s, 0.65 * s, 6), bambooMat, pondGroup,
        spx - Math.cos(spoutA) * 0.25 * s, 0.95, spz - Math.sin(spoutA) * 0.25 * s, 0, 0, 1.05);
      addMesh(new THREE.CylinderGeometry(0.045 * s, 0.03 * s, 0.7 * s, 5), waterMat, pondGroup,
        spx - Math.cos(spoutA) * 0.46 * s, 0.62, spz - Math.sin(spoutA) * 0.46 * s, 0.08, 0, 0.28);
      // rim collider
      addLocalCollider(pondX - R - rimW * 0.6, 0, -R - rimW * 0.6, pondX + R + rimW * 0.6, 0.2 + rimH, R + rimW * 0.6);

      // lily pads & lotus flowers
      const padCount = 12;
      const innerWaterR = R - rimW * 1.15;
      for (let i = 0; i < padCount; i++) {
        const ang = i * 2.39996 + rnd() * 0.7;
        const rad = (0.26 + rnd() * 0.6) * innerWaterR;
        const px = Math.cos(ang) * rad, pz = Math.sin(ang) * rad;
        const padR = (0.18 + rnd() * 0.13) * s;
        // notched flat lily pad (circle with a wedge missing)
        const padGeo = new THREE.CircleGeometry(padR, 10, 0.30, Math.PI * 2 - 0.60);
        padGeo.rotateX(-Math.PI / 2);
        const pad = addMesh(padGeo, lilyMat, pondGroup, px, 0.352 + rnd() * 0.006, pz, 0, rnd() * Math.PI * 2, 0);
        pad.userData.baseY = pad.position.y;
        pad.userData.phase = rnd() * Math.PI * 2;
        refs.lilyPads.push(pad);
        if (i < 5) {
          const lotus = new THREE.Group();
          lotus.position.set(px, 0.365, pz);
          lotus.rotation.y = rnd() * Math.PI * 2;
          // two layers of low-poly petals
          for (let layer = 0; layer < 2; layer++) {
            const nPet = layer === 0 ? 7 : 5;
            for (let k = 0; k < nPet; k++) {
              const pa = (k / nPet) * Math.PI * 2 + layer * 0.38;
              const petal = new THREE.Mesh(new THREE.ConeGeometry(0.10 * s, 0.34 * s, 4),
                layer === 0 ? lotusWhiteMat : lotusPinkMat);
              petal.position.set(Math.cos(pa) * 0.13 * s, 0.13 * s + layer * 0.045, Math.sin(pa) * 0.13 * s);
              petal.rotation.z = Math.cos(pa) * 0.82;
              petal.rotation.x = -Math.sin(pa) * 0.82;
              lotus.add(petal);
            }
          }
          const ctr = new THREE.Mesh(new THREE.IcosahedronGeometry(0.10 * s, 1), lotusCenterMat);
          ctr.position.y = 0.12 * s;
          lotus.add(ctr);
          pondGroup.add(lotus);
          lotus.userData.phase = rnd() * Math.PI * 2;
          refs.lotuses.push(lotus);
        }
      }

      // ripple rings pool
      const rippleGeo = new THREE.RingGeometry(0.18, 0.24, 18);
      rippleGeo.rotateX(-Math.PI / 2);
      for (let i = 0; i < 8; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: 0xb6e8e0, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false
        });
        const ring = addMesh(rippleGeo, mat, pondGroup, 0, 0.36, 0);
        ring.visible = false;
        refs.ripples.push({ mesh: ring, mat: mat, age: 0, life: 0.8, active: false });
      }

      // koi fish
      const koiCount = 7;
      const koiSpecs = [
        { body: 0xd96922, patch: 0xf4eee0, tail: 0xf2d7bd },
        { body: 0xf0e9d8, patch: 0xd44f1e, tail: 0xf6f1e8 },
        { body: 0xd4a22a, patch: 0x1f2323, tail: 0xc99728 },
        { body: 0xe29a42, patch: 0xf5efe2, tail: 0xe9cba4 },
        { body: 0x2b2d2c, patch: 0xe7b641, tail: 0x5c5030 },
        { body: 0xebcf9e, patch: 0xc7441d, tail: 0xf0dfbe },
        { body: 0xcf5b24, patch: 0xf7f1e5, tail: 0xf0d3b7 }
      ];
      for (let i = 0; i < koiCount; i++) {
        const spec = koiSpecs[i % koiSpecs.length];
        const bodyMatK = new THREE.MeshLambertMaterial({ color: spec.body, flatShading: true });
        const patchMatK = new THREE.MeshLambertMaterial({ color: spec.patch, flatShading: true });
        const tailMatK = new THREE.MeshLambertMaterial({ color: spec.tail, flatShading: true, side: THREE.DoubleSide });
        const koiGroup = new THREE.Group();
        // forward +Z; head, body, tail articulated
        const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.115 * s, 1), bodyMatK);
        body.scale.set(0.85, 0.55, 2.15);
        koiGroup.add(body);
        const patch = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075 * s, 0), patchMatK);
        patch.position.set(0.035 * s, 0.035 * s, -0.02 * s);
        patch.scale.set(0.8, 0.48, 1.2);
        koiGroup.add(patch);
        const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.085 * s, 1), bodyMatK);
        head.position.z = 0.24 * s;
        head.scale.set(1, 0.78, 1.15);
        koiGroup.add(head);
        const tailPivot = new THREE.Group();
        tailPivot.position.z = -0.22 * s;
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.13 * s, 0.32 * s, 4), tailMatK);
        tail.rotation.x = -Math.PI / 2;
        tail.position.z = -0.14 * s;
        tail.scale.set(1, 1, 0.38);
        tailPivot.add(tail);
        // side fins
        [-1, 1].forEach(function (side) {
          const fin = new THREE.Mesh(new THREE.ConeGeometry(0.065 * s, 0.19 * s, 3), tailMatK);
          fin.position.set(side * 0.12 * s, -0.01, 0.08 * s);
          fin.rotation.z = side * 1.2;
          fin.rotation.y = side * 0.5;
          koiGroup.add(fin);
        });
        koiGroup.add(tailPivot);
        koiGroup.rotation.y = rnd() * Math.PI * 2;
        pondGroup.add(koiGroup);
        refs.koi.push({
          group: koiGroup, body: body, head: head, tailPivot: tailPivot,
          phase: rnd() * Math.PI * 2,
          speed: 0.32 + rnd() * 0.28,
          rx: (0.45 + rnd() * 0.42) * innerWaterR,
          rz: (0.42 + rnd() * 0.38) * innerWaterR,
          fig8: i % 2 === 0,
          breach: 0,
          y: 0.30
        });
      }
    })();
    /* ---------- 6. miniature stone temple pavilion + hanging wind chime ---------- */
    (function buildPavilion() {
      const pav = new THREE.Group();
      pav.name = 'StoneTemplePavilion';
      pav.position.set(0, 0.20, 0);
      content.add(pav);
      const platformH = 0.24 * s;
      addMesh(new THREE.BoxGeometry(3.9 * s, platformH, 3.9 * s), graniteDarkMat, pav, 0, platformH * 0.5, 0);
      addMesh(new THREE.BoxGeometry(3.45 * s, 0.22 * s, 3.45 * s), graniteMat, pav, 0, platformH + 0.11 * s, 0);
      const floorY = platformH + 0.22 * s;
      const colH = 2.65 * s, colW = 0.24 * s;
      const colOff = 1.48 * s;
      const corners = [[-colOff, -colOff], [colOff, -colOff], [colOff, colOff], [-colOff, colOff]];
      corners.forEach(function (c) {
        addMesh(new THREE.BoxGeometry(colW * 1.45, 0.20 * s, colW * 1.45), graniteDarkMat, pav, c[0], floorY + 0.10 * s, c[1]);
        addMesh(new THREE.CylinderGeometry(colW * 0.55, colW * 0.65, colH, 7), vermilionMat, pav, c[0], floorY + colH * 0.5, c[1]);
        addMesh(new THREE.BoxGeometry(colW * 1.35, 0.17 * s, colW * 1.35), graniteDarkMat, pav, c[0], floorY + colH - 0.06 * s, c[1]);
        addLocalCollider(c[0] - colW, 0, c[1] - colW, c[0] + colW, 0.2 + floorY + colH, c[1] + colW);
      });
      // carved upper lattice frieze beams
      const friezeY = floorY + colH - 0.26 * s;
      const span = colOff * 2 + colW;
      [-1, 1].forEach(function (side) {
        addMesh(new THREE.BoxGeometry(span, 0.34 * s, 0.18 * s), latticeMat, pav, 0, friezeY, side * colOff);
        addMesh(new THREE.BoxGeometry(0.18 * s, 0.34 * s, span), latticeMat, pav, side * colOff, friezeY, 0);
      });
      // double-tiered curved dark-gray tiled roof with upturned eaves
      const roofBaseY = floorY + colH;
      const roof1 = addMesh(new THREE.ConeGeometry(2.85 * s, 0.92 * s, 4, 1, false), roofMat, pav, 0, roofBaseY + 0.38 * s, 0, 0, Math.PI / 4, 0);
      roof1.scale.set(1.0, 1.0, 1.0);
      const roof2 = addMesh(new THREE.ConeGeometry(2.05 * s, 0.92 * s, 4, 1, false), roofMat, pav, 0, roofBaseY + 1.14 * s, 0, 0, Math.PI / 4, 0);
      // upturned eave corner fins / ridges
      corners.forEach(function (c) {
        const dirX = Math.sign(c[0]), dirZ = Math.sign(c[1]);
        const px = dirX * 2.72 * s, pz = dirZ * 2.72 * s;
        const tip = addMesh(new THREE.ConeGeometry(0.15 * s, 0.72 * s, 4), graniteDarkMat, pav,
          px * 0.93, roofBaseY + 0.72 * s, pz * 0.93, 0.22 * dirZ, 0, -0.22 * dirX);
        tip.scale.set(0.9, 1, 0.9);
        addMesh(new THREE.ConeGeometry(0.11 * s, 0.45 * s, 4), graniteDarkMat, pav,
          dirX * 1.88 * s, roofBaseY + 1.55 * s, dirZ * 1.88 * s, 0.16 * dirZ, 0, -0.16 * dirX);
      });
      // ridge finials
      addMesh(new THREE.SphereGeometry(0.20 * s, 7, 6), graniteDarkMat, pav, 0, roofBaseY + 1.72 * s, 0);
      addMesh(new THREE.ConeGeometry(0.13 * s, 0.42 * s, 5), brassMat, pav, 0, roofBaseY + 2.03 * s, 0);

      // hanging brass wind chime under one eave corner
      const chime = new THREE.Group();
      chime.name = 'PavilionWindChime';
      const chX = colOff - colW * 0.8, chZ = colOff - colW * 0.8;
      chime.position.set(chX, roofBaseY - 0.05 * s, chZ);
      const pendulum = new THREE.Group();
      chime.add(pendulum);
      addMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.85 * s, 5), brassMat, pendulum, 0, -0.42 * s, 0);
      addMesh(new THREE.CylinderGeometry(0.24 * s, 0.24 * s, 0.07 * s, 10), woodMatFallback(), pendulum, 0, -0.86 * s, 0);
      const tubeOffsets = [[-0.14, 0.0], [0.14, 0.0], [0.0, 0.14], [0.0, -0.14], [0.0, 0.0]];
      tubeOffsets.forEach(function (o, i) {
        const h = (0.32 + (i % 2) * 0.10 + (i === 4 ? 0.08 : 0)) * s;
        addMesh(new THREE.CylinderGeometry(0.032 * s, 0.036 * s, h, 6), brassMat, pendulum,
          o[0] * s, -0.86 * s - h * 0.5, o[1] * s);
      });
      addMesh(new THREE.SphereGeometry(0.075 * s, 6, 5), brassMat, pendulum, 0, -0.90 * s, 0);
      pav.add(chime);
      refs.chime = chime;
      refs.chimePendulum = pendulum;
      refs.positionAnchors.chimePos.set(0 + chX, roofBaseY - 0.4 * s, chZ);
    })();
    /* ---------- 7. bamboo groves, boulders, shrubs ---------- */
    (function buildBambooAndRocks() {
      const groveSpots = [
        [-halfL * 0.76, halfW * 0.55], [-halfL * 0.76, -halfW * 0.55],
        [halfL * 0.76, halfW * 0.55], [halfL * 0.76, -halfW * 0.55]
      ];
      const totalStalks = 40;
      const perGrove = [10, 10, 10, 10];
      const stalkGeo = new THREE.CylinderGeometry(0.055, 0.075, 1, 6);
      const nodeGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.055, 6);
      const leafGeo = new THREE.PlaneGeometry(0.85, 0.85);
      const dummy = new THREE.Object3D();
      groveSpots.forEach(function (sp, gi) {
        // keep grove inside oval perimeter
        const k = insideOval(sp[0], sp[1], halfL, halfW, OVAL_POWER, 0.75 * s) ? 1 : 0.84;
        const gx = sp[0] * k, gz = sp[1] * k;
        const grove = new THREE.Group();
        grove.position.set(gx, 0.22, gz);
        grove.userData.phase = gi * 1.7 + rnd() * 0.7;
        content.add(grove);
        const count = perGrove[gi];
        const stalkMatrices = [], nodeMatrices = [], leafMatrices = [];
        for (let i = 0; i < count; i++) {
          const ang = rnd() * Math.PI * 2;
          const rad = Math.sqrt(rnd()) * 0.62 * s;
          const lx = Math.cos(ang) * rad, lz = Math.sin(ang) * rad;
          const h = (3.2 + rnd() * 2.2) * s;
          dummy.position.set(lx, h * 0.5, lz);
          dummy.rotation.set((rnd() - 0.5) * 0.08, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.10);
          dummy.scale.set(s, h, s);
          dummy.updateMatrix();
          stalkMatrices.push(dummy.matrix.clone());
          // node rings
          const segs = Math.max(3, Math.floor(h / (0.72 * s)));
          for (let n = 1; n <= segs; n++) {
            const ny = (n / (segs + 1)) * h;
            dummy.position.set(lx, ny, lz);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(s, s, s);
            dummy.updateMatrix();
            nodeMatrices.push(dummy.matrix.clone());
          }
          // leaf cards near top
          const leafy = 2 + ((rnd() * 3) | 0);
          for (let l = 0; l < leafy; l++) {
            dummy.position.set(lx + (rnd() - 0.5) * 0.6 * s, h * (0.63 + rnd() * 0.32), lz + (rnd() - 0.5) * 0.6 * s);
            dummy.rotation.set((rnd() - 0.5) * 0.25, rnd() * Math.PI * 2, 0);
            dummy.scale.setScalar((0.8 + rnd() * 0.55) * s);
            dummy.updateMatrix();
            leafMatrices.push(dummy.matrix.clone());
          }
        }
        function instancedFrom(geo, mat, mats) {
          if (!mats.length) return;
          const inst = new THREE.InstancedMesh(geo, mat, mats.length);
          for (let mi = 0; mi < mats.length; mi++) inst.setMatrixAt(mi, mats[mi]);
          inst.instanceMatrix.needsUpdate = true;
          grove.add(inst);
        }
        instancedFrom(stalkGeo, bambooMat, stalkMatrices);
        instancedFrom(nodeGeo, bambooNodeMat, nodeMatrices);
        instancedFrom(leafGeo, leafMat, leafMatrices);
        refs.bamboo.push({ group: grove, phase: grove.userData.phase, count: count, x: gx, z: gz });
      });

      // 7 faceted moss-covered boulders + low-poly shrubs around bamboo and pond
      const boulderGeo = new THREE.IcosahedronGeometry(1, 0);
      const rockSpots = [
        [-halfL * 0.72, halfW * 0.36, 0.50], [-halfL * 0.72, -halfW * 0.36, 0.42],
        [halfL * 0.72, halfW * 0.34, 0.48], [halfL * 0.72, -halfW * 0.34, 0.40],
        [pondX - pondR * 0.84, halfW * 0.43, 0.34], [pondX + pondR * 0.52, -halfW * 0.48, 0.38],
        [-halfL * 0.40, -halfW * 0.43, 0.36]
      ];
      rockSpots.forEach(function (r, i) {
        let rx = r[0], rz = r[1];
        if (!insideOval(rx, rz, halfL, halfW, OVAL_POWER, 0.45 * s)) { rx *= 0.9; rz *= 0.9; }
        const b = addMesh(boulderGeo, i % 2 ? mossRockMat : graniteDarkMat, content,
          rx, 0.20 + r[2] * s * 0.55, rz, rnd() * 0.5, rnd() * Math.PI * 2, rnd() * 0.4);
        b.scale.set(r[2] * s * 1.2, r[2] * s * 0.8, r[2] * s * 1.05);
        const moss = addMesh(boulderGeo, mossMat, content,
          rx, 0.20 + r[2] * s * 0.8, rz, rnd() * 0.4, rnd() * Math.PI * 2, 0);
        moss.scale.set(r[2] * s * 0.9, r[2] * s * 0.38, r[2] * s * 0.82);
      });
      const shrubGeo = new THREE.IcosahedronGeometry(0.28, 0);
      const shrubSpots = [
        [-halfL * 0.67, halfW * 0.48], [-halfL * 0.68, -halfW * 0.47],
        [halfL * 0.66, halfW * 0.44], [halfL * 0.67, -halfW * 0.46],
        [pondX - pondR * 1.08, -halfW * 0.24], [pondX - pondR * 1.05, halfW * 0.32],
        [-halfL * 0.43, halfW * 0.38], [-halfL * 0.42, -halfW * 0.38]
      ];
      shrubSpots.forEach(function (sp) {
        let sx2 = sp[0], sz2 = sp[1];
        if (!insideOval(sx2, sz2, halfL, halfW, OVAL_POWER, 0.35 * s)) { sx2 *= 0.88; sz2 *= 0.88; }
        const sh = addMesh(shrubGeo, shrubMat, content, sx2, 0.25 + 0.20 * s, sz2, 0, rnd() * Math.PI, 0);
        sh.scale.set(s * (0.8 + rnd() * 0.5), s * (0.65 + rnd() * 0.4), s * (0.8 + rnd() * 0.5));
      });
    })();
    /* ---------- 8. stone Toro lanterns & hanging red lanterns ---------- */
    (function buildLanterns() {
      const toroPositions = [
        [-L * 0.11, width * 0.115], [-L * 0.11, -width * 0.115],
        [L * 0.11, width * 0.115], [L * 0.11, -width * 0.115]
      ];
      const lh = 1.5; // meter scene height, scaled gently
      toroPositions.forEach(function (p) {
        if (!insideOval(p[0], p[1], halfL, halfW, OVAL_POWER, 0.35 * s)) { p[0] *= 0.85; p[1] *= 0.85; }
        const tg = new THREE.Group();
        tg.position.set(p[0], 0.20, p[1]);
        content.add(tg);
        addMesh(new THREE.BoxGeometry(0.50 * s, 0.18 * s, 0.50 * s), graniteDarkMat, tg, 0, 0.09 * s, 0);
        addMesh(new THREE.CylinderGeometry(0.14 * s, 0.22 * s, 0.70 * s, 6), stoneLanternMat, tg, 0, 0.53 * s, 0);
        addMesh(new THREE.BoxGeometry(0.56 * s, 0.12 * s, 0.56 * s), graniteDarkMat, tg, 0, 0.94 * s, 0);
        // light box with glowing windows
        addMesh(new THREE.BoxGeometry(0.42 * s, 0.46 * s, 0.42 * s), graniteDarkMat, tg, 0, 1.23 * s, 0);
        addMesh(new THREE.BoxGeometry(0.34 * s, 0.30 * s, 0.44 * s), lanternGlowMat, tg, 0, 1.23 * s, 0);
        addMesh(new THREE.BoxGeometry(0.44 * s, 0.30 * s, 0.34 * s), lanternGlowMat, tg, 0, 1.23 * s, 0);
        // curved pagoda cap
        addMesh(new THREE.ConeGeometry(0.55 * s, 0.34 * s, 6), graniteDarkMat, tg, 0, 1.66 * s, 0);
        addMesh(new THREE.SphereGeometry(0.09 * s, 6, 5), stoneLanternMat, tg, 0, 1.88 * s, 0);
        const light = new THREE.PointLight(0xffaa33, 0, 8.5 * s, 2);
        light.position.set(0, 1.3 * s, 0);
        tg.add(light);
        refs.torchLights.push(light);
        addLocalCollider(p[0] - 0.28 * s, 0, p[1] - 0.28 * s, p[0] + 0.28 * s, 0.2 + 1.8 * s, p[1] + 0.28 * s);
      });

      // hanging red silk lanterns under pavilion eaves
      const roofBaseY = 0.20 + 0.24 * s + 0.22 * s + 2.65 * s;
      const corners = [[-1, -1], [1, -1], [1, 1], [1, -1]];
      const eaveSpots = [[-1.45 * s, -1.45 * s], [1.45 * s, -1.45 * s], [1.45 * s, 1.45 * s], [-1.45 * s, 1.45 * s]];
      eaveSpots.forEach(function (sp, i) {
        const lg = new THREE.Group();
        lg.position.set(sp[0], roofBaseY - 0.06 * s, sp[1]);
        content.add(lg);
        addMesh(new THREE.CylinderGeometry(0.015 * s, 0.015 * s, 0.48 * s, 5), graniteDarkMat, lg, 0, -0.24 * s, 0);
        addMesh(new THREE.CylinderGeometry(0.14 * s, 0.15 * s, 0.09 * s, 8), brassMat, lg, 0, -0.50 * s, 0);
        const body = addMesh(new THREE.SphereGeometry(0.22 * s, 8, 6), redLanternMat, lg, 0, -0.70 * s, 0);
        body.scale.set(1, 1.12, 1);
        addMesh(new THREE.CylinderGeometry(0.12 * s, 0.13 * s, 0.08 * s, 8), brassMat, lg, 0, -0.93 * s, 0);
        addMesh(new THREE.CylinderGeometry(0.045 * s, 0.025 * s, 0.30 * s, 5), vermilionMat, lg, 0, -1.11 * s, 0);
        refs.redLanterns.push({ group: lg, phase: i * 1.4 + 0.3, baseY: lg.position.y });
        if (i < 2) {
          const rl = new THREE.PointLight(0xff3b1f, 0, 6.5 * s, 2);
          rl.position.set(sp[0], roofBaseY - 0.75 * s, sp[1]);
          content.add(rl);
          refs.torchLights.push(rl);
          refs.redLights = refs.redLights || [];
          refs.redLights.push(rl);
        }
      });

      // subtle upward uplights on golden statue
      [-1, 1].forEach(function (side) {
        const ul = new THREE.PointLight(0xffc24a, 0, 9 * s, 2);
        ul.position.set(statueX + side * 1.6 * s, 0.5, 1.6 * s);
        content.add(ul);
        refs.statueLights.push(ul);
      });
    })();

    function woodMatFallback() {
      return new THREE.MeshStandardMaterial({ color: 0x4b3423, roughness: 0.9, metalness: 0.0, flatShading: true });
    }
    localColliders = local;
    applyNightState();
    updateColliders();
  }

  function applyNightModeToMaterials() { /* no-op; kept for build ordering safety */ }

  function applyNightState() {
    if (!refs) return;
    const on = !!nightMode;
    refs.lanternGlowMats.forEach(function (m) {
      m.emissiveIntensity = on ? 2.4 : 0.02;
      m.color.setHex(on ? 0xffd080 : 0x5a4e32);
    });
    refs.redGlowMats.forEach(function (m) {
      m.emissiveIntensity = on ? 1.25 : 0.08;
    });
    refs.torchLights.forEach(function (l) {
      l.intensity = on ? 9.5 : 0.0;
      l.visible = on;
    });
    refs.statueLights.forEach(function (l) {
      l.intensity = on ? 18 : 0.0;
      l.visible = on;
    });
    if (refs.goldMat) {
      refs.goldMat.emissiveIntensity = on ? 0.22 : 0.06;
    }
  }

  function updateColliders() {
    colliders.length = 0;
    if (!localColliders || !localColliders.length) return colliders;
    group.updateMatrixWorld(true);
    const m = group.matrixWorld;
    const tmp = new THREE.Vector3();
    for (let i = 0; i < localColliders.length; i++) {
      const b = localColliders[i];
      const wb = new THREE.Box3();
      const corners = [
        [b.min.x, b.min.y, b.min.z], [b.max.x, b.min.y, b.min.z],
        [b.max.x, b.min.y, b.max.z], [b.min.x, b.min.y, b.max.z],
        [b.min.x, b.max.y, b.min.z], [b.max.x, b.max.y, b.min.z],
        [b.max.x, b.max.y, b.max.z], [b.min.x, b.max.y, b.max.z]
      ];
      for (let k = 0; k < corners.length; k++) {
        tmp.set(corners[k][0], corners[k][1], corners[k][2]).applyMatrix4(m);
        wb.expandByPoint(tmp);
      }
      colliders.push(wb);
    }
    return colliders;
  }

  function fitToTurnaroundLoop(loopMeshOrBounds, margin) {
    const inset = isFinite(Number(margin)) ? Math.max(0, Number(margin)) : curbInset;
    let inner = null;
    if (loopMeshOrBounds && typeof loopMeshOrBounds.isBox3 === 'boolean' && loopMeshOrBounds.isBox3) {
      inner = loopMeshOrBounds.clone();
    } else if (loopMeshOrBounds && loopMeshOrBounds.isObject3D) {
      const ud = loopMeshOrBounds.userData || {};
      if (ud.innerBounds && isFinite(ud.innerBounds.minX)) {
        inner = new THREE.Box3(
          new THREE.Vector3(ud.innerBounds.minX, 0, ud.innerBounds.minZ),
          new THREE.Vector3(ud.innerBounds.maxX, 0, ud.innerBounds.maxZ));
      } else {
        loopMeshOrBounds.updateMatrixWorld(true);
        inner = new THREE.Box3().setFromObject(loopMeshOrBounds);
        let roadW = Number(ud.roadWidth || ud.loopWidth || 0);
        if (!(roadW > 0) && typeof window !== 'undefined' && window.CC && Array.isArray(window.CC.roadDefs)) {
          const loop = window.CC.roadDefs.find(function (r) { return r && r.name === 'River Port Loop'; });
          if (loop && (!loopMeshOrBounds.name || /road|loop/i.test(loopMeshOrBounds.name))) roadW = loop.width || 6;
        }
        if (roadW > 0) inner.expandByVector(new THREE.Vector3(-roadW * 0.5, 0, -roadW * 0.5));
      }
    } else if (loopMeshOrBounds && isFinite(Number(loopMeshOrBounds.minX)) && isFinite(Number(loopMeshOrBounds.maxX))) {
      inner = new THREE.Box3(
        new THREE.Vector3(Number(loopMeshOrBounds.minX), 0, Number(loopMeshOrBounds.minZ)),
        new THREE.Vector3(Number(loopMeshOrBounds.maxX), 0, Number(loopMeshOrBounds.maxZ)));
    }
    if (!inner || !isFinite(inner.min.x) || !isFinite(inner.max.x)) return false;
    const cx = (inner.min.x + inner.max.x) * 0.5;
    const cz = (inner.min.z + inner.max.z) * 0.5;
    // account for group yaw when reading axis-aligned world bounds in local axes
    const rot = group.rotation.y || 0;
    const c = Math.cos(-rot), s = Math.sin(-rot);
    let lminX = Infinity, lmaxX = -Infinity, lminZ = Infinity, lmaxZ = -Infinity;
    const corners = [[inner.min.x, inner.min.z], [inner.max.x, inner.min.z],
      [inner.max.x, inner.max.z], [inner.min.x, inner.max.z]];
    corners.forEach(function (pt) {
      const dx = pt[0] - cx, dz = pt[1] - cz;
      const lx = dx * c + dz * s;
      const lz = -dx * s + dz * c;
      if (lx < lminX) lminX = lx; if (lx > lmaxX) lmaxX = lx;
      if (lz < lminZ) lminZ = lz; if (lz > lmaxZ) lmaxZ = lz;
    });
    const newL = Math.max(5.0, (lmaxX - lminX) - inset * 2);
    const newW = Math.max(4.0, (lmaxZ - lminZ) - inset * 2);
    length = newL; width = newW;
    group.position.x = cx;
    group.position.z = cz;
    // rebuild at fitted dimensions
    if (!disposed) {
      buildContent(length, width);
      builtL = length; builtW = width;
    }
    return true;
  }

  /* ---------- animation update ---------- */
  function update(dt, listenerPos, windSpeed) {
    if (disposed || !content) return;
    const step = clamp(Number(dt) || 0, 0, 0.1);
    elapsed += step;
    const wind = isFinite(Number(windSpeed)) ? Math.max(0, Number(windSpeed)) : 1.0;
    const breeze = Math.max(0.15, wind);

    if (refs.waterTex && refs.waterMat) {
      refs.waterTex.offset.x = (refs.waterTex.offset.x + step * 0.035) % 1;
      refs.waterTex.offset.y = (refs.waterTex.offset.y + step * 0.021) % 1;
    }
    // lily pads subtle bob
    if (refs.lilyPads) {
      for (let i = 0; i < refs.lilyPads.length; i++) {
        const p = refs.lilyPads[i];
        p.position.y = p.userData.baseY + Math.sin(elapsed * 1.2 + p.userData.phase) * 0.006;
      }
    }
    if (refs.lotuses) {
      for (let i = 0; i < refs.lotuses.length; i++) {
        const l = refs.lotuses[i];
        l.position.y = 0.365 + Math.sin(elapsed * 1.1 + l.userData.phase) * 0.005;
        l.rotation.y += step * 0.06;
      }
    }
    // koi swimming elliptical/figure-eight paths + tail flex + occasional breach
    if (refs.koi) {
      for (let i = 0; i < refs.koi.length; i++) {
        const f = refs.koi[i];
        const t = elapsed * f.speed + f.phase;
        let px, pz, vx, vz;
        if (f.fig8) {
          px = Math.sin(t) * f.rx;
          pz = Math.sin(t * 2) * f.rz * 0.55;
          vx = Math.cos(t) * f.rx;
          vz = Math.cos(t * 2) * 2 * f.rz * 0.55;
        } else {
          px = Math.cos(t) * f.rx;
          pz = Math.sin(t) * f.rz;
          vx = -Math.sin(t) * f.rx;
          vz = Math.cos(t) * f.rz;
        }
        const yaw = Math.atan2(vx, vz);
        let y = f.y + Math.sin(elapsed * 2.2 + f.phase) * 0.015;
        let roll = 0;
        if (f.breach > 0) {
          f.breach = Math.max(0, f.breach - step);
          const prog = 1 - f.breach / 0.9;
          const arc = Math.sin(clamp(prog, 0, 1) * Math.PI);
          y += arc * 0.36 * Math.max(0.7, Math.min(1.4, builtW / DEFAULT_WIDTH));
          roll = arc * Math.PI * 0.8 * (f.phase > Math.PI ? 1 : -1);
        }
        f.group.position.set(px, y, pz);
        f.group.rotation.set(0, yaw, roll);
        const tailFlex = Math.sin(elapsed * (5.2 + f.speed * 3) + f.phase) * (0.38 + breeze * 0.1);
        f.tailPivot.rotation.y = tailFlex;
        f.body.rotation.y = tailFlex * 0.14;
        f.head.rotation.y = -tailFlex * 0.12;
      }
    }
    // ripple rings fade
    if (refs.ripples) {
      for (let i = 0; i < refs.ripples.length; i++) {
        const r = refs.ripples[i];
        if (!r.active) continue;
        r.age += step;
        const t = clamp(r.age / r.life, 0, 1);
        const sc = 1 + t * 4.5;
        r.mesh.scale.set(sc, 1, sc);
        r.mat.opacity = Math.max(0, 0.7 * (1 - t));
        if (t >= 1) { r.active = false; r.mesh.visible = false; r.mat.opacity = 0; }
      }
    }
    // bamboo wind sway
    if (refs.bamboo) {
      for (let i = 0; i < refs.bamboo.length; i++) {
        const g = refs.bamboo[i];
        const amp = 0.012 + breeze * 0.028;
        g.group.rotation.z = Math.sin(elapsed * 0.72 + g.phase) * amp + Math.sin(elapsed * 1.63 + g.phase * 1.7) * amp * 0.38;
        g.group.rotation.x = Math.cos(elapsed * 0.57 + g.phase * 0.8) * amp * 0.6;
      }
    }
    // hanging wind chime sway
    if (refs.chimePendulum) {
      const amp = 0.05 + breeze * 0.18;
      refs.chimePendulum.rotation.z = Math.sin(elapsed * 1.05) * amp;
      refs.chimePendulum.rotation.x = Math.cos(elapsed * 0.83 + 0.7) * amp * 0.65;
    }
    // red silk lanterns gentle swing
    if (refs.redLanterns) {
      for (let i = 0; i < refs.redLanterns.length; i++) {
        const l = refs.redLanterns[i];
        l.group.rotation.z = Math.sin(elapsed * 1.1 + l.phase) * (0.02 + breeze * 0.05);
        l.group.rotation.x = Math.cos(elapsed * 0.9 + l.phase) * (0.015 + breeze * 0.04);
      }
    }
    // lantern flicker at night
    if (nightMode) {
      const fl = 0.92 + 0.08 * Math.sin(elapsed * 7.1) * Math.sin(elapsed * 2.3);
      refs.torchLights.forEach(function (l) { l.intensity = 9.5 * fl; });
      refs.statueLights.forEach(function (l) { l.intensity = 18 * (0.9 + 0.1 * fl); });
    }

    // periodic koi surfacing / splash synced with visible ripple + audio
    if (!update._splashInit) { update._splashInit = true; audio.splashTimer = 4 + Math.random() * 7; }
    audio.splashTimer -= step;
    if (audio.splashTimer <= 0) {
      audio.splashTimer = 4.0 + Math.random() * 7.0;
      triggerKoiBreach();
    }

    updateAudio(step, listenerPos, wind);
  }

  function triggerKoiBreach() {
    if (!refs || !refs.koi || !refs.koi.length) return;
    const f = refs.koi[(Math.random() * refs.koi.length) | 0];
    f.breach = 0.9;
    // spawn visual ripple at the fish's current pond-local position
    const g = f.group;
    for (let i = 0; i < refs.ripples.length; i++) {
      const r = refs.ripples[i];
      if (!r.active) {
        r.active = true;
        r.age = 0;
        r.life = 0.85;
        r.mesh.position.set(g.position.x, 0.36, g.position.z);
        r.mesh.scale.set(1, 1, 1);
        r.mat.opacity = 0.7;
        r.mesh.visible = true;
        break;
      }
    }
    playKoiSplash(0.85 + Math.random() * 0.35);
  }

  function updateAudio(dt, listenerPos, windSpeed) {
    if (!audio.ready || !audio.ctx) {
      // still compute spatial for next unlock
      audio.spatial = computeSpatial(listenerPos);
      return;
    }
    const ctx = audio.ctx;
    const sp = computeSpatial(listenerPos);
    audio.spatial = sp;
    const shouldAudible = sp > 0.01 && !audioMuted && audioVolume > 0;
    audio.audible = shouldAudible;
    applyAudioGain();
    if (audio.ownsCtx) {
      try {
        if (!shouldAudible && ctx.state === 'running') ctx.suspend();
        else if (shouldAudible && ctx.state === 'suspended' && audio.unlocked) ctx.resume();
      } catch (err) {}
    }
    if (!audio.unlocked || ctx.state !== 'running') return;
    const wind = Math.max(0, Number(windSpeed) || 0);
    if (audio.bambooGain) {
      audio.bambooGain.gain.setTargetAtTime(0.012 + wind * 0.055, ctx.currentTime, 0.4);
    }
    if (audio.bambooLfoGainA) audio.bambooLfoGainA.gain.setTargetAtTime(0.008 + wind * 0.026, ctx.currentTime, 0.4);
    if (audio.bambooLfoGainB) audio.bambooLfoGainB.gain.setTargetAtTime(0.004 + wind * 0.016, ctx.currentTime, 0.4);
    if (!shouldAudible) return;

    // pentatonic wind chimes
    audio.chimeTimer -= dt;
    if (audio.chimeTimer <= 0) {
      const base = 2.5 + Math.random() * 4.0;
      audio.chimeTimer = Math.max(1.1, base / (0.65 + wind * 0.65));
      const f = PENTATONIC[(Math.random() * PENTATONIC.length) | 0];
      const vel = 0.075 + Math.random() * 0.065 + wind * 0.025;
      playChimeNote(f, vel);
      if (Math.random() < 0.35) {
        const idx = Math.max(0, Math.min(PENTATONIC.length - 1, PENTATONIC.indexOf(f) + 1));
        playChimeNote(PENTATONIC[idx], vel * 0.62);
      }
    }
    // rare hollow bamboo knock during stronger gusts
    if (wind > 1.2) {
      audio.knockTimer -= dt;
      if (audio.knockTimer <= 0) {
        audio.knockTimer = 1.5 + Math.random() * 4.5;
        playBambooKnock();
        if (Math.random() < 0.35) window.setTimeout(function () { if (!disposed) playBambooKnock(); }, 140);
      }
    }
  }

  const _tmpWorld = new THREE.Vector3();
  function localToWorldXZ(lx, lz, out) {
    const c = Math.cos(group.rotation.y || 0), s = Math.sin(group.rotation.y || 0);
    out.x = group.position.x + lx * c + lz * s;
    out.z = group.position.z - lx * s + lz * c;
    out.y = group.position.y + 1.0;
    return out;
  }
  function computeSpatial(listenerPos) {
    let lx = 0, ly = 0, lz = 0;
    if (listenerPos) {
      if (typeof listenerPos.x === 'number') { lx = listenerPos.x; ly = listenerPos.y || 0; lz = listenerPos.z || 0; }
      else if (listenerPos.position) { lx = listenerPos.position.x; ly = listenerPos.position.y || 0; lz = listenerPos.position.z || 0; }
    } else {
      lx = group.position.x; ly = group.position.y + 1; lz = group.position.z;
    }
    // anchors: center, pond, pavilion/chime
    const a = localToWorldXZ(0, 0, _tmpWorld);
    let dMin = Math.hypot(lx - a.x, (ly - a.y) * 0.5, lz - a.z);
    if (refs && refs.positionAnchors) {
      const px = refs.positionAnchors.pondX || 0;
      localToWorldXZ(px, 0, _tmpWorld);
      dMin = Math.min(dMin, Math.hypot(lx - _tmpWorld.x, (ly - _tmpWorld.y) * 0.5, lz - _tmpWorld.z));
      localToWorldXZ(0, 0, _tmpWorld);
      dMin = Math.min(dMin, Math.hypot(lx - _tmpWorld.x, (ly - _tmpWorld.y) * 0.5, lz - _tmpWorld.z));
      if (refs.positionAnchors.chimePos) {
        const cp = refs.positionAnchors.chimePos;
        localToWorldXZ(cp.x, cp.z, _tmpWorld);
        dMin = Math.min(dMin, Math.hypot(lx - _tmpWorld.x, (ly - _tmpWorld.y) * 0.5, lz - _tmpWorld.z));
      }
    }
    if (dMin <= 6) return 1;
    if (dMin >= 28) return 0;
    return 1 - smoothstep(6, 28, dMin);
  }

  function setNightMode(isNight) {
    nightMode = !!isNight;
    applyNightState();
  }
  function setAudioVolume(vol) {
    audioVolume = clamp(Number(vol) || 0, 0, 1);
    applyAudioGain(true);
  }
  function setAudioMuted(muted) {
    audioMuted = !!muted;
    applyAudioGain(true);
  }

  /* ---------- initial sizing / build ---------- */
  function applyInitialBounds() {
    let hasBounds = false;
    if (opts.loopInnerBounds && isFinite(Number(opts.loopInnerBounds.minX))) {
      const b = opts.loopInnerBounds;
      const inner = new THREE.Box3(
        new THREE.Vector3(Number(b.minX), 0, Number(b.minZ)),
        new THREE.Vector3(Number(b.maxX), 0, Number(b.maxZ)));
      if (!isFinite(Number(opts.x)) && !isFinite(Number(opts.z))) {
        group.position.x = (inner.min.x + inner.max.x) * 0.5;
        group.position.z = (inner.min.z + inner.max.z) * 0.5;
      }
      // use fit logic without rebuilding yet; compute sizes directly
      const rot = group.rotation.y || 0;
      const c = Math.cos(-rot), s = Math.sin(-rot);
      const cx = (inner.min.x + inner.max.x) * 0.5, cz = (inner.min.z + inner.max.z) * 0.5;
      let lminX = Infinity, lmaxX = -Infinity, lminZ = Infinity, lmaxZ = -Infinity;
      [[inner.min.x, inner.min.z], [inner.max.x, inner.min.z], [inner.max.x, inner.max.z], [inner.min.x, inner.max.z]].forEach(function (pt) {
        const dx = pt[0] - cx, dz = pt[1] - cz;
        const lx = dx * c + dz * s, lz = -dx * s + dz * c;
        if (lx < lminX) lminX = lx; if (lx > lmaxX) lmaxX = lx;
        if (lz < lminZ) lminZ = lz; if (lz > lmaxZ) lmaxZ = lz;
      });
      length = Math.max(5.0, (lmaxX - lminX) - curbInset * 2);
      width = Math.max(4.0, (lmaxZ - lminZ) - curbInset * 2);
      hasBounds = true;
    } else if (isFinite(Number(opts.loopInnerRadiusX)) || isFinite(Number(opts.loopInnerRadiusZ))) {
      const rx = isFinite(Number(opts.loopInnerRadiusX)) ? Number(opts.loopInnerRadiusX) : Number(opts.length || DEFAULT_LENGTH) * 0.5;
      const rz = isFinite(Number(opts.loopInnerRadiusZ)) ? Number(opts.loopInnerRadiusZ) : Number(opts.width || DEFAULT_WIDTH) * 0.5;
      length = Math.max(5.0, (rx - curbInset) * 2);
      width = Math.max(4.0, (rz - curbInset) * 2);
      hasBounds = true;
    }
    return hasBounds;
  }
  applyInitialBounds();
  buildContent(length, width);
  builtL = length; builtW = width;
  bindGestureUnlock();
  if (opts.isNight === true) setNightMode(true);

  const api = {
    group: group,
    colliders: colliders,
    fitToTurnaroundLoop: fitToTurnaroundLoop,
    updateColliders: updateColliders,
    update: update,
    setNightMode: setNightMode,
    unlockAudio: unlockAudio,
    setAudioVolume: setAudioVolume,
    setAudioMuted: setAudioMuted,
    dispose: function () {
      if (disposed) return;
      disposed = true;
      unbindGestureUnlock();
      disposeAudio();
      disposeContent();
      localColliders = [];
      colliders.length = 0;
      if (group.parent) group.parent.remove(group);
    },
    get length() { return length; },
    get width() { return width; },
    get audioState() { return audio; }
  };
  return api;
}

export default createOrnateChineseGardenPSX;
