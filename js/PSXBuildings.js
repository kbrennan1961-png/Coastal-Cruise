/* Coastal Cruise - PSX/PS1-era coastal town architecture kit.
 *
 * Shared procedural 64/128px textures (NearestFilter, no mipmaps), cached
 * facade/window/sign materials, instanced architectural props and automatic
 * dusk/night emissive lighting for windows, signs, sconces and baked light
 * pools. Building geometry is decorative only: callers keep their original
 * footprints, positions, rotations, elevation and collision bounds.
 */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE) return;

  const TEX = new Map();
  const MATS = new Map();
  const WIN_MATS = new Map();
  const SIGN_MATS = new Map();
  const BULB_MATS = new Map();
  const POOL_MATS = new Map();
  const WINDOW_ENTRIES = [];
  const SIGN_ENTRIES = [];
  const BULB_ENTRIES = [];
  const POOL_ENTRIES = [];
  const QUEUES = new Map();
  const PARTS = Object.create(null);
  const unitPlane = new THREE.PlaneGeometry(1, 1);
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  let lastNight = -1, lastTod = -1, inited = false, flushCount = 0;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hashStr(s) {
    let h = 2166136261;
    s = String(s == null ? '' : s);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function prng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const BAYER = [
    [0, 8, 2, 10], [12, 4, 14, 6],
    [3, 11, 1, 9], [15, 7, 13, 5]
  ];
  function dither(ctx, w, h, amount) {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4;
        const n = ((BAYER[y & 3][x & 3] + 0.5) / 16 - 0.5) * (amount || 10);
        d[p] = clamp(d[p] + n, 0, 255);
        d[p + 1] = clamp(d[p + 1] + n, 0, 255);
        d[p + 2] = clamp(d[p + 2] + n, 0, 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  function canvas(size, h) {
    const c = document.createElement('canvas');
    c.width = size; c.height = h || size;
    return { c: c, g: c.getContext('2d'), w: c.width, h: c.height };
  }
  function registryTex(key, draw, size, opts) {
    if (TEX.has(key)) return TEX.get(key);
    opts = opts || {};
    const h = opts.height || size;
    const cv = canvas(size, h);
    draw(cv.g, cv.w, cv.h, prng(hashStr(key)));
    if (!opts.noDither) dither(cv.g, cv.w, cv.h, opts.dither == null ? 10 : opts.dither);
    const tex = new THREE.CanvasTexture(cv.c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    if (opts.repeat) tex.repeat.set(opts.repeat[0], opts.repeat[1]);
    if (opts.linear) tex.colorSpace = THREE.NoColorSpace;
    else if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    TEX.set(key, tex);
    return tex;
  }

  /* ---------- procedural pixel-art textures ---------- */
  function wallTexture(name) {
    if (name === 'clapboard') {
      return registryTex('wall:clapboard', function (g, w, h, r) {
        g.fillStyle = '#ecece8'; g.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 8) {
          g.fillStyle = 'rgba(40,44,44,0.32)'; g.fillRect(0, y + 6, w, 2);
          g.fillStyle = 'rgba(255,255,255,0.34)'; g.fillRect(0, y, w, 1);
          for (let i = 0; i < 3; i++) {
            const x = Math.floor(r() * w), len = 3 + Math.floor(r() * 9);
            g.fillStyle = 'rgba(85,78,65,0.16)'; g.fillRect(x, y + 2, len, 1);
          }
        }
        for (let i = 0; i < 26; i++) {
          g.fillStyle = 'rgba(108,100,82,0.16)';
          g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1, 4 + Math.floor(r() * 12));
        }
      }, 64, { dither: 12 });
    }
    if (name === 'stucco') {
      return registryTex('wall:stucco', function (g, w, h, r) {
        g.fillStyle = '#ebebe6'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 110; i++) {
          const x = Math.floor(r() * w), y = Math.floor(r() * h);
          g.fillStyle = r() < 0.5 ? 'rgba(100,98,86,0.15)' : 'rgba(255,255,250,0.22)';
          g.fillRect(x, y, 1 + Math.floor(r() * 4), 1 + Math.floor(r() * 3));
        }
        for (let i = 0; i < 12; i++) {
          const x = Math.floor(r() * w);
          g.fillStyle = 'rgba(96,90,78,0.16)';
          g.fillRect(x, Math.floor(r() * h), 1, 5 + Math.floor(r() * 14));
        }
      }, 64, { dither: 16 });
    }
    if (name === 'brick') {
      return registryTex('wall:brick', function (g, w, h, r) {
        g.fillStyle = '#bcb7ac'; g.fillRect(0, 0, w, h);
        for (let row = 0; row < 8; row++) {
          const y = row * 8;
          const off = row % 2 ? 8 : 0;
          for (let x = -16; x < w; x += 16) {
            const v = 188 + Math.floor(r() * 38);
            g.fillStyle = 'rgb(' + v + ',' + (v - 4) + ',' + (v - 10) + ')';
            g.fillRect(x + off + 1, y + 1, 14, 6);
            g.fillStyle = 'rgba(255,255,250,0.22)';
            g.fillRect(x + off + 1, y + 1, 14, 1);
          }
        }
        for (let i = 0; i < 10; i++) {
          g.fillStyle = 'rgba(70,58,46,0.16)';
          g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1, 4 + Math.floor(r() * 8));
        }
      }, 64, { dither: 12 });
    }
    if (name === 'cinder') {
      return registryTex('wall:cinder', function (g, w, h, r) {
        g.fillStyle = '#9da09a'; g.fillRect(0, 0, w, h);
        for (let row = 0; row < 8; row++) {
          const y = row * 8;
          const off = row % 2 ? 16 : 0;
          for (let x = -32; x < w; x += 32) {
            const v = 198 + Math.floor(r() * 24);
            g.fillStyle = 'rgb(' + v + ',' + (v + 1) + ',' + (v - 2) + ')';
            g.fillRect(x + off + 1, y + 1, 30, 6);
          }
        }
        for (let i = 0; i < 7; i++) {
          const x = Math.floor(r() * w);
          g.fillStyle = 'rgba(108,76,54,0.2)';
          g.fillRect(x, Math.floor(r() * h), 1, 7 + Math.floor(r() * 14));
        }
      }, 64, { dither: 12 });
    }
    if (name === 'corrugated') {
      return registryTex('wall:corrugated', function (g, w, h, r) {
        g.fillStyle = '#d4d7d5'; g.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 4) {
          g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(x, 0, 1, h);
          g.fillStyle = 'rgba(58,64,64,0.26)'; g.fillRect(x + 2, 0, 1, h);
        }
        g.fillStyle = 'rgba(50,56,56,0.2)';
        g.fillRect(0, 0, w, 1); g.fillRect(0, h - 2, w, 2);
        for (let i = 0; i < 10; i++) {
          const x = Math.floor(r() * w / 4) * 4 + 2;
          const y = Math.floor(r() * h * 0.5);
          g.fillStyle = 'rgba(142,84,50,0.42)';
          g.fillRect(x, y, 2, 4 + Math.floor(r() * 18));
        }
      }, 64, { dither: 12 });
    }
    if (name === 'concrete') {
      return registryTex('wall:concrete', function (g, w, h, r) {
        g.fillStyle = '#dedfda'; g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(64,68,66,0.24)';
        g.fillRect(0, 31, w, 2); g.fillRect(31, 0, 2, h);
        for (let i = 0; i < 80; i++) {
          g.fillStyle = r() < 0.5 ? 'rgba(90,90,82,0.14)' : 'rgba(255,255,250,0.2)';
          g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1 + Math.floor(r() * 2), 1);
        }
      }, 64, { dither: 14 });
    }
    return null;
  }
  function roofTexture(name) {
    if (name === 'shingle') {
      return registryTex('roof:shingle', function (g, w, h, r) {
        g.fillStyle = '#b7b7b0'; g.fillRect(0, 0, w, h);
        for (let row = 0; row < 8; row++) {
          const y = row * 8, off = row % 2 ? 6 : 0;
          for (let x = -12; x < w; x += 12) {
            if (r() < 0.26) continue;
            const v = 196 + Math.floor(r() * 34);
            g.fillStyle = 'rgb(' + v + ',' + v + ',' + (v - 5) + ')';
            g.fillRect(x + off, y, 10, 6);
            g.fillStyle = 'rgba(42,42,38,0.3)';
            g.fillRect(x + off, y + 6, 10, 2);
          }
        }
      }, 64, { dither: 12 });
    }
    if (name === 'tin') {
      return registryTex('roof:tin', function (g, w, h, r) {
        g.fillStyle = '#c9ccca'; g.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 6) {
          g.fillStyle = 'rgba(255,255,255,0.26)'; g.fillRect(x, 0, 1, h);
          g.fillStyle = 'rgba(50,56,56,0.28)'; g.fillRect(x + 3, 0, 2, h);
        }
        for (let i = 0; i < 8; i++) {
          g.fillStyle = 'rgba(132,77,46,0.45)';
          g.fillRect(Math.floor(r() * w), Math.floor(r() * h * 0.6), 2, 5 + Math.floor(r() * 14));
        }
      }, 64, { dither: 12 });
    }
    if (name === 'concrete') return wallTexture('concrete');
    return wallTexture('shingle');
  }
  function extraTexture(name) {
    if (name === 'hazard') {
      return registryTex('extra:hazard', function (g, w, h) {
        g.fillStyle = '#d6b22e'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#1c1d1c';
        for (let i = -h; i < w + h; i += 16) {
          for (let y = 0; y < h; y++) {
            const x = i + y;
            if (x >= 0 && x < w) g.fillRect(x, y, 8, 1);
          }
        }
      }, 64, { dither: 8 });
    }
    if (name === 'garage') {
      return registryTex('extra:garage', function (g, w, h, r) {
        g.fillStyle = '#c2c7c7'; g.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 4) {
          g.fillStyle = 'rgba(255,255,255,0.26)'; g.fillRect(0, y, w, 1);
          g.fillStyle = 'rgba(48,54,54,0.28)'; g.fillRect(0, y + 3, w, 1);
        }
        for (let y = 6; y < h; y += 12) {
          for (let x = 5; x < w; x += 12) {
            g.fillStyle = 'rgba(70,74,72,0.4)'; g.fillRect(x, y, 1, 1);
          }
        }
        for (let i = 0; i < 8; i++) {
          g.fillStyle = 'rgba(136,78,44,0.42)';
          g.fillRect(Math.floor(r() * w), Math.floor(r() * h * 0.6), 2, 5 + Math.floor(r() * 14));
        }
      }, 64, { dither: 12 });
    }
    if (name === 'door') {
      return registryTex('extra:door', function (g, w, h) {
        g.fillStyle = '#d8d8d0'; g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(32,34,34,0.72)'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
        [8, 32].forEach(function (x, i) {
          g.strokeStyle = 'rgba(42,44,44,0.5)'; g.lineWidth = 2;
          g.strokeRect(x + (i ? 0 : 2), 8, 22, h - 16);
          g.fillStyle = 'rgba(255,255,250,0.2)'; g.fillRect(x + 4, 12, 2, h - 24);
        });
        g.fillStyle = '#b6943f'; g.fillRect(w - 13, h * 0.53, 4, 4);
      }, 64, { height: 64, dither: 8 });
    }
    if (name === 'shutter') {
      return registryTex('extra:shutter', function (g, w, h) {
        g.fillStyle = '#d9d8cf'; g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(34,36,36,0.55)'; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4);
        for (let y = 5; y < h - 3; y += 6) {
          g.fillStyle = 'rgba(45,47,45,0.38)'; g.fillRect(4, y + 4, w - 8, 2);
          g.fillStyle = 'rgba(255,255,250,0.22)'; g.fillRect(4, y, w - 8, 1);
        }
      }, 64, { dither: 8 });
    }
    if (name === 'pool') {
      return registryTex('extra:pool', function (g, w, h) {
        g.clearRect(0, 0, w, h);
        const gr = g.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
        gr.addColorStop(0, 'rgba(255,255,255,0.92)');
        gr.addColorStop(0.45, 'rgba(255,255,255,0.38)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
      }, 64, { clamp: true, noDither: true, linear: false });
    }
    return null;
  }
  function awningTexture(c1, c2) {
    const key = 'awning:' + c1 + ':' + c2;
    return registryTex(key, function (g, w, h) {
      for (let x = 0; x < w; x += 8) {
        g.fillStyle = ((x / 8) % 2 === 0) ? c1 : c2;
        g.fillRect(x, 0, 8, h);
        g.fillStyle = 'rgba(255,255,255,0.12)';
        g.fillRect(x, 0, 2, h);
        g.fillStyle = 'rgba(30,34,34,0.12)';
        g.fillRect(x + 7, 0, 1, h);
      }
      g.fillStyle = 'rgba(256,256,256,0.12)';
      g.fillRect(0, 0, w, 3);
    }, 64, { dither: 10 });
  }

  /* ---------- window textures / materials ---------- */
  const WIN_DEFS = {
    unlit: { boost: 0 },
    dim: { boost: 0.45, bg: '#5a4a38', a: '#8f6f4a', b: '#6d5032' },
    warm: { boost: 1.35, bg: '#ffd591', a: '#e7a45b', b: '#ffcb82' },
    warmDim: { boost: 0.85, bg: '#b99160', a: '#7c5d3c', b: '#d0a36a' },
    tv: { boost: 1.15, bg: '#79a6e0', a: '#4874bd', b: '#a5c6f5' },
    fluor: { boost: 1.25, bg: '#e1e9d5', a: '#fbf8df', b: '#8fa38a' },
    shopWarm: { boost: 1.45, bg: '#f1c37d', a: '#b67a3c', b: '#ffdf9c', shop: true },
    shopCool: { boost: 1.2, bg: '#bfe1df', a: '#6f9c9b', b: '#e5f7f1', shop: true },
    shopDim: { boost: 0.8, bg: '#9d8d72', a: '#655845', b: '#cbb38d', shop: true }
  };
  function windowDayTexture(variant) {
    return registryTex('winDay:' + variant, function (g, w, h) {
      g.fillStyle = '#262d2e'; g.fillRect(0, 0, w, h);
      const grad = g.createLinearGradient(0, 5, w - 5, h - 5);
      grad.addColorStop(0, '#7e9ca7'); grad.addColorStop(0.45, '#456371');
      grad.addColorStop(1, '#2a414b');
      g.fillStyle = grad; g.fillRect(5, 5, w - 10, h - 10);
      g.fillStyle = 'rgba(225,242,241,0.2)';
      g.beginPath(); g.moveTo(11, 5); g.lineTo(29, 5); g.lineTo(9, 40); g.lineTo(5, 40); g.closePath(); g.fill();
      g.fillStyle = 'rgba(225,242,241,0.12)';
      g.fillRect(38, 5, 5, h - 10);
      g.strokeStyle = '#1e2526'; g.lineWidth = 3;
      g.strokeRect(5, 5, w - 10, h - 10);
      g.beginPath(); g.moveTo(w / 2, 5); g.lineTo(w / 2, h - 5); g.stroke();
      g.fillStyle = 'rgba(30,38,40,0.35)'; g.fillRect(0, h - 5, w, 5);
    }, 64, { clamp: true, dither: 8 });
  }
  function windowLitTexture(variant) {
    const d = WIN_DEFS[variant] || WIN_DEFS.unlit;
    return registryTex('winLit:' + variant, function (g, w, h, r) {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      if (!d.bg) return;
      g.fillStyle = d.bg; g.fillRect(5, 5, w - 10, h - 10);
      if (d.shop) {
        // storefront shelves + products, silhouetted against the interior glow
        g.fillStyle = d.a;
        g.fillRect(5, 29, w - 10, 3); g.fillRect(5, 47, w - 10, 3);
        for (let x = 9; x < w - 8; x += 6) {
          const bh = 4 + Math.floor(r() * 8);
          g.fillStyle = r() < 0.5 ? d.a : d.b;
          g.fillRect(x, 29 - bh, 4, bh);
          if (r() < 0.75) g.fillRect(x + 1, 47 - bh + 1, 3, bh - 1);
        }
        g.fillStyle = 'rgba(55,42,28,0.58)';
        g.fillRect(36, 40, 12, 16);
        g.fillRect(43, 49, 2, 10);
      } else {
        // curtains / blinds / silhouettes
        for (let x = 5; x < w - 5; x += 5) {
          g.fillStyle = ((x / 5) % 2 === 0) ? d.a : d.b;
          g.fillRect(x, 5, 3, h - 10);
        }
        g.fillStyle = 'rgba(38,32,26,0.4)';
        g.fillRect(5, Math.floor(h * 0.5), w - 10, 1);
        if (r() < 0.55) {
          g.fillStyle = 'rgba(30,28,26,0.55)';
          g.fillRect(18 + Math.floor(r() * 20), 37, 4, 16);
          g.fillRect(20 + Math.floor(r() * 20), 30, 9, 9);
        }
      }
      // center mullion dark like the day texture
      g.fillStyle = '#000';
      g.fillRect(w / 2 - 1, 5, 3, h - 10);
      g.fillRect(0, 0, w, 5); g.fillRect(0, h - 5, w, 5);
      g.fillRect(0, 0, 5, h); g.fillRect(w - 5, 0, 5, h);
    }, 64, { clamp: true, dither: 9 });
  }
  function windowMaterial(variant) {
    ensureInit();
    if (!WIN_DEFS[variant]) variant = 'warm';
    if (WIN_MATS.has(variant)) return WIN_MATS.get(variant);
    const def = WIN_DEFS[variant];
    const mat = new THREE.MeshLambertMaterial({
      map: windowDayTexture(variant),
      emissiveMap: windowLitTexture(variant),
      emissive: 0xffffff,
      emissiveIntensity: 0.02,
      flatShading: true
    });
    mat.name = 'psxWindow:' + variant;
    WIN_MATS.set(variant, mat);
    WINDOW_ENTRIES.push({ mat: mat, boost: def.boost });
    return mat;
  }

  /* ---------- signage, bulbs, pools, walls ---------- */
  function wallMaterial(style, color) {
    ensureInit();
    const safe = (color == null ? 0xd8d4c8 : color) >>> 0;
    const key = 'wall:' + style + ':' + safe.toString(16);
    if (MATS.has(key)) return MATS.get(key);
    const tex = wallTexture(style) || wallTexture('stucco');
    const mat = new THREE.MeshLambertMaterial({ color: safe, map: tex, flatShading: true });
    mat.name = key;
    MATS.set(key, mat);
    return mat;
  }
  function roofMaterial(style, color) {
    ensureInit();
    const safe = (color == null ? 0x7b7e7a : color) >>> 0;
    const key = 'roof:' + style + ':' + safe.toString(16);
    if (MATS.has(key)) return MATS.get(key);
    const mat = new THREE.MeshLambertMaterial({
      color: safe, map: roofTexture(style), flatShading: true
    });
    mat.name = key;
    MATS.set(key, mat);
    return mat;
  }
  function plainMaterial(key, color) {
    ensureInit();
    if (MATS.has(key)) return MATS.get(key);
    const c = color == null ? 0xffffff : color;
    const mat = new THREE.MeshLambertMaterial({ color: c, flatShading: true });
    mat.name = key;
    MATS.set(key, mat);
    return mat;
  }
  function trimMaterial(color) {
    const c = color == null ? 0xe2d9c4 : color;
    return plainMaterial('trim:' + (c >>> 0).toString(16), c);
  }
  function awningMaterial(c1, c2) {
    ensureInit();
    const k = 'awningMat:' + c1 + ':' + c2;
    if (MATS.has(k)) return MATS.get(k);
    const mat = new THREE.MeshLambertMaterial({ map: awningTexture(c1, c2), flatShading: true });
    mat.name = k;
    MATS.set(k, mat);
    return mat;
  }
  function doorMaterial(color) {
    ensureInit();
    const safe = (color == null ? 0x50645f : color) >>> 0;
    const key = 'door:' + safe.toString(16);
    if (MATS.has(key)) return MATS.get(key);
    const mat = new THREE.MeshLambertMaterial({
      color: safe, map: extraTexture('door'), flatShading: true
    });
    mat.name = key;
    MATS.set(key, mat);
    return mat;
  }
  function shutterMaterial(color) {
    ensureInit();
    const safe = (color == null ? 0x4e7770 : color) >>> 0;
    const key = 'shutter:' + safe.toString(16);
    if (MATS.has(key)) return MATS.get(key);
    const mat = new THREE.MeshLambertMaterial({
      color: safe, map: extraTexture('shutter'), flatShading: true, side: THREE.DoubleSide
    });
    mat.name = key;
    MATS.set(key, mat);
    return mat;
  }
  function hazardMaterial() {
    ensureInit();
    if (!MATS.has('extra:hazardMat')) {
      const m = new THREE.MeshLambertMaterial({ map: extraTexture('hazard'), flatShading: true });
      m.name = 'extra:hazardMat'; MATS.set('extra:hazardMat', m);
    }
    return MATS.get('extra:hazardMat');
  }
  function garageMaterial(color) {
    ensureInit();
    const safe = (color == null ? 0xb4bcbc : color) >>> 0;
    const key = 'garage:' + safe.toString(16);
    if (MATS.has(key)) return MATS.get(key);
    const m = new THREE.MeshLambertMaterial({ color: safe, map: extraTexture('garage'), flatShading: true });
    m.name = key; MATS.set(key, m);
    return m;
  }
  function bulbMaterial(kind) {
    ensureInit();
    const defs = {
      warm: { color: 0xffe7b0, emissive: 0xffbf62, boost: 2.6 },
      cool: { color: 0xe4f2ff, emissive: 0xc2ddff, boost: 2.4 },
      red: { color: 0xff6a58, emissive: 0xff3524, boost: 2.8 }
    };
    const d = defs[kind] || defs.warm;
    if (BULB_MATS.has(kind)) return BULB_MATS.get(kind);
    const mat = new THREE.MeshLambertMaterial({
      color: d.color, emissive: d.emissive, emissiveIntensity: 0.04, flatShading: true
    });
    mat.name = 'psxBulb:' + kind;
    BULB_MATS.set(kind, mat);
    BULB_ENTRIES.push({ mat: mat, boost: d.boost });
    return mat;
  }
  function poolMaterial(kind) {
    ensureInit();
    if (POOL_MATS.has(kind)) return POOL_MATS.get(kind);
    const color = kind === 'cool' ? 0xa4d6ff : 0xffc878;
    const mat = new THREE.MeshBasicMaterial({
      map: extraTexture('pool'), color: color, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true
    });
    mat.name = 'psxPool:' + kind;
    POOL_MATS.set(kind, mat);
    POOL_ENTRIES.push({ mat: mat, max: kind === 'cool' ? 0.4 : 0.5 });
    return mat;
  }
  function signCanvas(text, opts, aspect) {
    opts = opts || {};
    const vertical = !!opts.vertical;
    // Match the canvas aspect to the sign board (up to 8:1) so lettering
    // stays crisp and legible instead of being crushed into a 2:1 strip.
    const a = Math.max(1.2, Math.min(8, aspect || 2.5));
    const w = vertical ? 64 : Math.max(128, Math.min(512, Math.round(64 * a)));
    const h = vertical ? 128 : 64;
    const bg = opts.bg || '#1f4d68';
    const fg = opts.fg || '#ffffff';
    const cv = canvas(w, h);
    const g = cv.g;
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = opts.neon ? 4 : 3;
    g.strokeRect(3, 3, w - 6, h - 6);
    if (opts.neon) {
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1;
      g.strokeRect(6, 6, w - 12, h - 12);
    }
    g.fillStyle = fg;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const chars = String(text == null ? '' : text);
    if (vertical) {
      const n = chars.length;
      const size = Math.min(22, Math.floor((h - 20) / Math.max(1, n)));
      g.font = 'bold ' + size + 'px "Courier New", monospace';
      for (let i = 0; i < n; i++) {
        g.fillText(chars[i], w / 2, 14 + size * 0.5 + i * ((h - 24) / Math.max(1, n)));
      }
    } else {
      const maxW = w - 28;
      function tracked(str, size, cy, allowTracking) {
        g.font = 'bold ' + size + 'px "Courier New", monospace';
        g.textAlign = 'left'; g.textBaseline = 'middle';
        const cs = str.split('');
        const n = cs.length || 1;
        const widths = cs.map(function (c) { return g.measureText(c).width; });
        let sum = 0;
        for (let i = 0; i < widths.length; i++) sum += widths[i];
        let gap = 0;
        if (allowTracking && cs.length > 1) {
          gap = Math.max(0, Math.min(size * 0.32, (maxW * 0.9 - sum) / (cs.length - 1)));
        }
        const total = sum + gap * (cs.length - 1);
        let x = Math.round((w - total) * 0.5);
        for (let i = 0; i < cs.length; i++) {
          g.fillText(cs[i], x, cy);
          x += widths[i] + gap;
        }
      }
      let size = opts.small ? Math.round(h * 0.36) : Math.round(h * 0.46);
      g.font = 'bold ' + size + 'px "Courier New", monospace';
      const natural = g.measureText(chars).width;
      if (natural > maxW) size = Math.max(8, Math.floor(size * maxW / natural));
      tracked(chars, size, Math.round(h * (opts.sub ? 0.4 : 0.52)), true);
      if (opts.sub) {
        let ss = Math.max(9, Math.round(h * 0.22));
        g.font = 'bold ' + ss + 'px "Courier New", monospace';
        const sw = g.measureText(opts.sub).width;
        if (sw > maxW) ss = Math.max(7, Math.floor(ss * maxW / sw));
        tracked(opts.sub, ss, Math.round(h * 0.74), false);
      }
    }
    // subtle pixel dither blocks
    dither(g, w, h, 8);
    return cv.c;
  }
  function signMaterial(text, opts, aspect) {
    ensureInit();
    opts = opts || {};
    const aspectKey = Math.round(Math.max(1.2, Math.min(8, aspect || 2.5)) * 10) / 10;
    const key = 'sign:' + text + '|' + (opts.sub || '') + '|' + (opts.bg || '') + '|' +
      (opts.fg || '') + '|' + (opts.neon ? 1 : 0) + '|' + (opts.vertical ? 1 : 0) + '|' +
      (opts.small ? 1 : 0) + '|a' + aspectKey;
    if (SIGN_MATS.has(key)) return SIGN_MATS.get(key);
    const c = signCanvas(text, opts, aspectKey);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshLambertMaterial({
      map: tex, emissiveMap: tex, emissive: 0xffffff,
      emissiveIntensity: opts.neon ? 0.55 : 0.28, flatShading: true
    });
    mat.name = key;
    if (CC.blankBackSignMaterial) CC.blankBackSignMaterial(mat);
    SIGN_MATS.set(key, mat);
    SIGN_ENTRIES.push({ mat: mat, day: opts.neon ? 0.5 : 0.26, boost: opts.neon ? 1.7 : 1.15 });
    return mat;
  }
  // Reuse an already-created texture (e.g. Details.shopTexture) with the
  // shared night-glow + blank-back sign material treatment.
  function signMaterialFromTexture(key, tex, opts) {
    ensureInit();
    opts = opts || {};
    if (SIGN_MATS.has(key)) return SIGN_MATS.get(key);
    if (!tex) return null;
    if (tex.magFilter !== THREE.NearestFilter) {
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
    }
    const mat = new THREE.MeshLambertMaterial({
      map: tex, emissiveMap: tex, emissive: 0xffffff,
      emissiveIntensity: 0.22, flatShading: true
    });
    mat.name = key;
    if (CC.blankBackSignMaterial) CC.blankBackSignMaterial(mat);
    SIGN_MATS.set(key, mat);
    SIGN_ENTRIES.push({ mat: mat, day: 0.2, boost: 1.15 });
    return mat;
  }

  /* ---------- low-level builders ---------- */

  function markStaticBatchable(group) {
    if (!group) return;
    let top = group;
    while (top.parent && !(top.parent.isScene)) top = top.parent;
    if (!top.userData) top.userData = {};
    top.userData.batchableRoot = true;
  }

  function addBox(group, material, w, h, d, x, y, z, ry, rx, rz) {
    markStaticBatchable(group);
    const m = new THREE.Mesh(unitBox, material);
    m.scale.set(w, h, d);
    m.position.set(x || 0, y || 0, z || 0);
    if (ry || rx || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
    m.castShadow = false; m.receiveShadow = true;
    group.add(m);
    return m;
  }
  function addPlane(group, material, w, h, x, y, z, ry, rx) {
    markStaticBatchable(group);
    const m = new THREE.Mesh(unitPlane, material);
    m.scale.set(w, h, 1);
    m.position.set(x || 0, y || 0, z || 0);
    if (ry || rx) m.rotation.set(rx || 0, ry || 0, 0);
    m.castShadow = false; m.receiveShadow = true;
    group.add(m);
    return m;
  }
  function addSign(group, text, w, h, x, y, z, ry, opts) {
    markStaticBatchable(group);
    opts = opts || {};
    const sg = new THREE.Group();
    sg.position.set(x, y, z);
    sg.rotation.y = ry || 0;
    const frameMat = trimMaterial(opts.frame || 0x1d2426);
    addBox(sg, frameMat, w + 0.16, h + 0.16, 0.09, 0, 0, -0.055);
    const mat = signMaterial(text, opts, w / Math.max(0.01, h));
    const face = addPlane(sg, mat, w, h, 0, 0, 0.02, 0, 0);
    group.add(sg);
    return face;
  }
  function addPane(group, variant, w, h, x, y, z, ry) {
    return addPlane(group, windowMaterial(variant), w, h, x, y, z, ry || 0, 0);
  }

  /* ---------- instanced architectural prop registry ---------- */
  function addPartGeo(name, geo, mat) {
    PARTS[name] = { geo: geo, mat: mat };
  }
  function initParts() {
    if (Object.keys(PARTS).length) return;
    const metal = plainMaterial('psxMetal', 0xb4b9b6);
    const dark = plainMaterial('psxMetalDark', 0x4a5153);
    const rusty = plainMaterial('psxMetalRust', 0x765f4c);
    const box = function (w, h, d, ox, oy, oz) {
      const g = new THREE.BoxGeometry(w, h, d);
      if (ox || oy || oz) g.translate(ox || 0, oy || 0, oz || 0);
      return g;
    };
    // AC unit fixture: local origin sits on the wall surface, +Z protrudes.
    addPartGeo('ac_body', box(0.95, 0.55, 0.46, 0, 0, 0.24), metal);
    addPartGeo('ac_grille', box(0.68, 0.33, 0.045, 0, 0, 0.475), dark);
    addPartGeo('ac_drip', box(0.58, 0.2, 0.02, 0, -0.42, 0.02), rusty);
    // Wall sconces / floodlights
    addPartGeo('sconce_base', box(0.2, 0.32, 0.1, 0, 0, 0.06), dark);
    addPartGeo('sconce_bulb_warm', box(0.16, 0.22, 0.16, 0, -0.02, 0.19), bulbMaterial('warm'));
    addPartGeo('sconce_bulb_cool', box(0.16, 0.22, 0.16, 0, -0.02, 0.19), bulbMaterial('cool'));
    addPartGeo('flood_base', box(0.34, 0.24, 0.16, 0, 0, 0.1), dark);
    addPartGeo('flood_bulb_cool', box(0.26, 0.16, 0.12, 0, -0.04, 0.23), bulbMaterial('cool'));
    addPartGeo('flood_bulb_warm', box(0.26, 0.16, 0.12, 0, -0.04, 0.23), bulbMaterial('warm'));
    // Roof vents
    const vp = new THREE.CylinderGeometry(0.15, 0.18, 0.72, 6);
    vp.translate(0, 0.36, 0);
    addPartGeo('vent_pipe', vp, metal);
    addPartGeo('vent_cap', box(0.44, 0.08, 0.44, 0, 0.76, 0), dark);
    // Light pools (unit plane; matrices scale + orient)
    addPartGeo('pool_warm', unitPlane, poolMaterial('warm'));
    addPartGeo('pool_cool', unitPlane, poolMaterial('cool'));
  }
  function queueFixture(parts, group, x, y, z, ry, rx, rz, sx, sy, sz) {
    ensureInit();
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(x || 0, y || 0, z || 0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0, 'XYZ')),
      new THREE.Vector3(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz)
    );
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!PARTS[p]) continue;
      let q = QUEUES.get(p);
      if (!q) { q = []; QUEUES.set(p, q); }
      q.push({ group: group || null, local: local });
    }
  }
  function addAC(group, x, y, z, ry) {
    queueFixture(['ac_body', 'ac_grille', 'ac_drip'], group, x, y, z, ry || 0);
  }
  function addSconce(group, x, y, z, ry, kind) {
    const parts = kind === 'cool'
      ? ['sconce_base', 'sconce_bulb_cool'] : ['sconce_base', 'sconce_bulb_warm'];
    queueFixture(parts, group, x, y, z, ry || 0);
  }
  function addFloodlight(group, x, y, z, ry, kind) {
    const parts = kind === 'warm'
      ? ['flood_base', 'flood_bulb_warm'] : ['flood_base', 'flood_bulb_cool'];
    queueFixture(parts, group, x, y, z, ry || 0);
  }
  function addRoofVent(group, x, y, z, s) {
    const sc = s == null ? 1 : s;
    queueFixture(['vent_pipe', 'vent_cap'], group, x, y, z, 0, 0, 0, sc, sc, sc);
  }
  function addGroundPool(group, x, y, z, w, d, kind) {
    queueFixture([kind === 'cool' ? 'pool_cool' : 'pool_warm'], group,
      x, y == null ? 0.105 : y, z, 0, -Math.PI / 2, 0, w, d, 1);
  }
  function addWallPool(group, x, y, z, w, h, ry, kind) {
    queueFixture([kind === 'cool' ? 'pool_cool' : 'pool_warm'], group,
      x, y, z, ry || 0, 0, 0, w, h, 1);
  }

  /* ---------- shared facade helpers ---------- */
  function variantFor(seed, list) {
    const r = prng(seed >>> 0)();
    return list[Math.floor(r * list.length) % list.length];
  }
  function addAwning(group, opts) {
    const w = opts.w, depth = opts.depth || 1.8;
    const y = opts.y, z = opts.z;
    const mat = awningMaterial(opts.c1 || '#b64836', opts.c2 || '#f0e4ca');
    // Tilt the canopy down toward the street (rotation around local X).
    const canopy = addBox(group, mat, w, 0.14, depth, opts.x || 0, y, z + depth * 0.48, 0, 0.15, 0);
    addBox(group, mat, w, 0.3, 0.08, opts.x || 0, y - 0.19, z + depth * 0.97);
    // thin metal support arms
    const frame = trimMaterial(0x4a5052);
    [-w * 0.45, w * 0.45].forEach(function (ax) {
      addBox(group, frame, 0.06, 0.06, depth * 0.95, (opts.x || 0) + ax, y - 0.05, z + depth * 0.48);
    });
    return canopy;
  }
  function addShopProps(group, o) {
    const front = o.front, w = o.w, seed = o.seed || 1;
    const pick = prng(seed ^ 0x55aa)();
    const x0 = -w * 0.5 + 1.0 + pick * 1.2;
    // sidewalk ice chest
    if (o.kind === 'shop' || o.kind === 'diner' || o.kind === 'market' || o.kind === 'hardware') {
      const ice = plainMaterial('psxIceChest', 0xd8e0dc);
      const blue = plainMaterial('psxIceChestBlue', 0x3d86a8);
      const ix = x0;
      addBox(group, ice, 1.1, 0.72, 0.65, ix, 0.36, front + 0.62);
      addBox(group, blue, 1.14, 0.12, 0.69, ix, 0.76, front + 0.62);
      addBox(group, trimMaterial(0x6d7679), 0.95, 0.04, 0.45, ix, 0.84, front + 0.62);
      // postcard spinner rack beside the door
      const rx = -x0 * 0.75;
      addBox(group, plainMaterial('psxRackPost', 0x4c5052), 0.08, 1.7, 0.08, rx, 0.85, front + 0.55);
      addBox(group, plainMaterial('psxRackCard', 0xe3c67a), 0.55, 0.8, 0.36, rx, 1.25, front + 0.55);
      addBox(group, plainMaterial('psxRackCard2', 0x7fb3c7), 0.55, 0.35, 0.38, rx, 0.75, front + 0.55);
    }
    if (o.kind === 'diner' || o.kind === 'restaurant' || o.kind === 'shop') {
      // simple wooden porch bench against wall
      const wood = plainMaterial('psxBenchWood', 0x8d6846);
      const bx = w * 0.32;
      addBox(group, wood, 1.8, 0.12, 0.5, bx, 0.5, front + 0.45);
      addBox(group, wood, 1.8, 0.55, 0.1, bx, 0.85, front + 0.22);
      [-0.7, 0.7].forEach(function (dx) {
        addBox(group, wood, 0.1, 0.55, 0.45, bx + dx, 0.28, front + 0.45);
      });
    }
  }
  function addCornerPilasters(group, o) {
    const trim = trimMaterial(o.trim || 0xd7cdb8);
    const front = o.front, h = o.h;
    [-o.w * 0.5 + 0.35, o.w * 0.5 - 0.35].forEach(function (x) {
      addBox(group, trim, 0.7, h + 0.12, 0.26, x, h * 0.5, front + 0.02);
    });
    addBox(group, trim, o.w + 0.7, 0.26, 0.34, 0, h + 0.04, front + 0.06);
    addBox(group, trim, o.w + 0.3, 0.18, 0.24, 0, 3.45, front + 0.04);
  }
  // Low masonry parapet wall around the roof slab edge.
  function addParapet(group, o) {
    const trim = trimMaterial(o.trim || 0xd7cdb8);
    const roofY = o.roofY == null ? o.h + 0.5 : o.roofY;
    const w = o.w - 0.25, l = o.l - 0.25, bz = o.bz || 0;
    const ph = o.hgt || 0.34, pt = 0.22;
    addBox(group, trim, w, ph, pt, 0, roofY + ph * 0.5, bz + l * 0.5);
    addBox(group, trim, w, ph, pt, 0, roofY + ph * 0.5, bz - l * 0.5);
    addBox(group, trim, pt, ph, l, -w * 0.5, roofY + ph * 0.5, bz);
    addBox(group, trim, pt, ph, l, w * 0.5, roofY + ph * 0.5, bz);
  }
  function addRoofClutter(group, o) {
    const y = o.roofY == null ? o.h + 0.45 : o.roofY;
    const seed = o.seed || 1;
    const r = prng(seed ^ 0x9e37);
    const n = o.h >= 6 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * Math.min(4.2, o.w * 0.23) + (r() - 0.5) * 0.8;
      const z = (o.bz || 0) + (r() - 0.5) * Math.max(1, (o.l || 8) * 0.42);
      if (r() < 0.55) addRoofVent(group, x, y, z, 0.85 + r() * 0.4);
      else addBox(group, plainMaterial('psxRoofUnit', 0x9ea5a3), 1.25, 0.72, 0.9, x, y + 0.36, z);
    }
    // downspouts on both front corners
    const pipe = plainMaterial('psxDownspout', 0x777f80);
    [-o.w * 0.5 - 0.06, o.w * 0.5 + 0.06].forEach(function (x) {
      addBox(group, pipe, 0.12, o.h + 0.25, 0.12, x, (o.h + 0.25) * 0.5, o.front + 0.12);
    });
  }

  /* ---------- high-level archetype decorators ---------- */
  // Coastal shops, diners, hardware stores, markets and storefronts.
  function decorateStorefront(group, o) {
    ensureInit();
    o = o || {};
    const w = o.w || 18, l = o.l || 12, h = o.h || 5.2;
    const bz = o.bz == null ? 0 : o.bz;
    const front = o.front == null ? bz + l * 0.5 : o.front;
    const seed = hashStr((o.name || 'shop') + '|' + w + '|' + l);
    const trim = o.trim == null ? 0xd8cdb6 : o.trim;
    const baseY = 0;
    addCornerPilasters(group, { w: w, h: h, front: front, trim: trim, bz: bz, l: l });

    // recessed storefront: dark backing band + plate glass display windows
    const fz = front + 0.07;
    addBox(group, trimMaterial(0x3a4141), w - 1.2, 0.18, 0.22, 0, 0.11, front + 0.08);
    addBox(group, trimMaterial(0x343b3c), w - 1.2, 0.14, 0.2, 0, 3.42, front + 0.08);
    const doorW = 1.75, doorH = 2.78;
    const winH = 2.3, winY = 1.55;
    const slots = w >= 24 ? [-w * 0.38, -w * 0.2, w * 0.2, w * 0.38]
      : w >= 16.5 ? [-w * 0.33, w * 0.33] : [-w * 0.29, w * 0.29];
    const glassVariants = ['shopWarm', 'shopCool', 'shopDim', 'shopWarm'];
    slots.forEach(function (sx, i) {
      const ww = Math.max(2.7, Math.min(4.3, w * (slots.length > 2 ? 0.16 : 0.24)));
      const variant = glassVariants[(seed + i) % glassVariants.length];
      addPane(group, variant, ww, winH, sx, winY, fz, 0);
      // window frame / mullion trim
      const fm = trimMaterial(0x2f3738);
      addBox(group, fm, ww + 0.18, 0.12, 0.12, sx, winY + winH * 0.5 + 0.04, front + 0.09);
      addBox(group, fm, ww + 0.18, 0.16, 0.16, sx, winY - winH * 0.5 - 0.06, front + 0.11);
      [-ww * 0.5 - 0.06, ww * 0.5 + 0.06].forEach(function (dx) {
        addBox(group, fm, 0.12, winH, 0.12, sx + dx, winY, front + 0.09);
      });
      addBox(group, fm, 0.08, winH, 0.1, sx, winY, front + 0.1);
    });
    // center recessed door with frame, transom and handle
    const dframe = trimMaterial(0x2d3536);
    addBox(group, dframe, doorW + 0.34, doorH + 0.26, 0.18, 0, (doorH + 0.26) * 0.5, front + 0.04);
    addBox(group, doorMaterial(o.doorColor == null ? 0x4c6863 : o.doorColor),
      doorW, doorH, 0.12, 0, doorH * 0.5, front + 0.13);
    addPane(group, 'warmDim', doorW * 0.62, 0.5, 0, doorH - 0.38, front + 0.2, 0);
    addBox(group, trimMaterial(0xd6b55a), 0.1, 0.1, 0.1, doorW * 0.34, 1.35, front + 0.22);
    addBox(group, trimMaterial(0x3c4344), 1.4, 0.12, 0.25, 0, 0.08, front + 0.5);
    // awning over the storefront
    addAwning(group, {
      w: w * 0.9, depth: o.awningDepth || 1.85,
      y: o.awningY == null ? 3.95 : o.awningY,
      z: front + 0.08, x: 0,
      c1: o.awning1 || '#b64836', c2: o.awning2 || '#efe4c9'
    });
    // flat-roof parapet wall and rooftop clutter
    const roofY = o.roofY == null ? h + 0.5 : o.roofY;
    if (o.parapet !== false) {
      addParapet(group, { w: w, l: l, bz: bz, h: h, trim: trim, roofY: roofY, hgt: o.parapetH });
    }
    // fascia sign board + support frame (optional: replaced by custom signs)
    const signW = Math.min(w - 2.2, o.signW || 12.5);
    const signH = o.signH == null ? 1.35 : o.signH;
    const signY = o.signY == null ? h + 1.45 : o.signY;
    if (o.noSign !== true) {
      addBox(group, trimMaterial(0x262e2f), signW + 0.35, signH + 0.2, 0.14, 0, signY, front + 0.05);
      addSign(group, o.name || 'COASTAL SHOP', signW, signH, 0, signY, front + 0.15, 0, {
        sub: o.sub, bg: o.signBg || '#1f4e67', fg: o.signFg || '#fff6df',
        neon: o.neon !== false
      });
      // sign posts rising from the roof slab when the fascia sits above the roof
      if (signY - signH * 0.5 > roofY + 0.05) {
        const postMat = trimMaterial(0x202829);
        const top = signY + signH * 0.5 + 0.08;
        const ph = Math.max(0.2, top - roofY);
        [-signW * 0.34, signW * 0.34].forEach(function (sx) {
          addBox(group, postMat, 0.16, ph, 0.12, sx, roofY + ph * 0.5, front - 0.05);
        });
      }
    }
    // sill lights + pools
    [-w * 0.36, w * 0.36].forEach(function (sx, i) {
      if (Math.abs(sx) < w * 0.5 - 0.9) {
        addSconce(group, sx, 2.95, front + 0.12, 0, i ? 'warm' : 'cool');
        addWallPool(group, sx, 2.8, front + 0.22, 3.2, 2.6, 0, i ? 'warm' : 'cool');
        addGroundPool(group, sx, 0.115, front + 1.15, 4.4, 2.4, i ? 'warm' : 'cool');
      }
    });
    // small OPEN neon sign tucked into a window
    if (slots.length) {
      addSign(group, 'OPEN', 1.25, 0.62, slots[0], winY + 0.15, front + 0.14, 0, {
        bg: '#120b16', fg: '#ff5aa8', neon: true, small: true
      });
    }
    addShopProps(group, { front: front, w: w, kind: o.kind || 'shop', seed: seed });
    if (o.roofClutter !== false && o.upper !== false) {
      addRoofClutter(group, { w: w, l: l, h: h, bz: bz, roofY: roofY + (o.parapet === false ? 0 : 0.02), seed: seed });
    }
    return { front: front, signY: signY };
  }

  // One-storey / multi-storey roadside motel facade.
  function decorateMotelBlock(group, o) {
    ensureInit();
    o = o || {};
    const w = o.w, h = o.h || 4.6, bz = o.bz == null ? 0 : o.bz, front = o.front;
    const seed = hashStr((o.name || 'motel') + w + front);
    const trim = trimMaterial(o.trim == null ? 0xe4d7b9 : o.trim);
    addCornerPilasters(group, { w: w, h: h, front: front, trim: trim, bz: bz, l: o.l || 10 });
    const rooms = o.rooms || Math.max(4, Math.floor(w / 4));
    const pitch = (w - 2.2) / rooms;
    const winVariants = ['warm', 'warmDim', 'tv', 'warm', 'fluor', 'warm', 'dim', 'warm'];
    const tierCount = o.tiers || 1;
    const doorW = 1.0, doorH = 2.08;
    const winW = Math.max(1.0, Math.min(1.5, pitch * 0.4));
    for (let tier = 0; tier < tierCount; tier++) {
      const base = tier === 0 ? 0 : (h / tierCount);
      const doorY = base + (tier === 0 ? 1.25 : 1.34);
      const paneY = base + 1.65;
      for (let i = 0; i < rooms; i++) {
        const cell = -w * 0.5 + 1.1 + pitch * (i + 0.5);
        const doorX = cell - pitch * 0.26;
        const winX = cell + pitch * 0.16;
        addBox(group, trimMaterial(0x3a3235), doorW + 0.18, doorH + 0.17, 0.14, doorX, doorY, front + 0.07);
        addBox(group, doorMaterial(o.doorColor == null ? 0x4b3941 : o.doorColor),
          doorW, doorH, 0.11, doorX, doorY, front + 0.15);
        addBox(group, trimMaterial(0xc9b07a), 0.09, 0.09, 0.1, doorX + 0.33, doorY, front + 0.22);
        // room number plate above the door
        addBox(group, plainMaterial('psxMotelNum', 0xe8e0c5), 0.32, 0.22, 0.05, doorX, doorY + 1.28, front + 0.14);
        // curtained window with deterministic per-room lit state
        const variant = winVariants[(seed + i + tier * 3) % winVariants.length];
        addPane(group, variant, winW, 0.95, winX, paneY, front + 0.17, 0);
        addBox(group, trimMaterial(0xd9cfb8), winW + 0.23, 0.12, 0.18, winX, paneY - 0.55, front + 0.13);
        addBox(group, trimMaterial(0xd9cfb8), winW + 0.23, 0.1, 0.15, winX, paneY + 0.53, front + 0.14);
        addSconce(group, doorX - 0.78, doorY + 1.24, front + 0.1, 0, 'warm');
        addWallPool(group, doorX - 0.78, doorY + 1.08, front + 0.2, 2.1, 1.8, 0, 'warm');
        if (tier === 0 || o.acAll) addAC(group, winX, paneY - 0.85, front + 0.14, 0);
      }
    }
    // fascia / roof sign (can be suppressed when a dedicated sign module
    // replaces it, e.g. the No Tell Motel's roadside-style roof sign).
    const roofY = o.roofY == null ? h + 0.5 : o.roofY;
    if (!o.noSign) {
      const signW = Math.min(w - 2.5, o.signW || 14);
      const signY = o.signY == null ? h + 1.45 : o.signY;
      addBox(group, trimMaterial(0x2b2426), signW + 0.4, 1.45, 0.16, 0, signY, front + 0.06);
      addSign(group, o.name || 'MOTEL', signW, 1.25, 0, signY, front + 0.17, 0, {
        sub: o.sub, bg: o.signBg || '#48112f', fg: o.signFg || '#ffd166', neon: true
      });
      if (signY - 0.625 > roofY + 0.05) {
        const postMat = trimMaterial(0x242326);
        const top = signY + 0.76;
        const ph = Math.max(0.2, top - roofY);
        [-signW * 0.34, signW * 0.34].forEach(function (sx) {
          addBox(group, postMat, 0.16, ph, 0.12, sx, roofY + ph * 0.5, front - 0.05);
        });
      }
    }
    // retro VACANCY neon on the roof edge
    const vacX = w * 0.31;
    const vacY = Math.max(h + 1.5, roofY + 1.05);
    addBox(group, trimMaterial(0x242326), 0.12, 1.9, 0.12, vacX - 0.85, vacY - 0.45, front + 0.15);
    addBox(group, trimMaterial(0x242326), 0.12, 1.9, 0.12, vacX + 0.85, vacY - 0.45, front + 0.15);
    addSign(group, 'VACANCY', 2.2, 0.9, vacX, vacY, front + 0.18, 0, {
      bg: '#141018', fg: '#59ff9c', neon: true, small: true
    });
    // walkway light pools
    addGroundPool(group, 0, 0.115, front + 1.55, w * 0.85, 3.0, 'warm');
    if (o.porchRail) {
      const railMat = trimMaterial(0x7d7465);
      const zRail = front + (o.railDepth || 1.75);
      const railBase = o.railY || 0;
      const inset = o.railInset == null ? 0.9 : o.railInset;
      const span = w - inset * 2;
      const posts = o.railPosts || rooms;
      for (let i = 0; i <= posts; i++) {
        const px = -w * 0.5 + inset + (i / posts) * span;
        addBox(group, railMat, 0.14, 1.1, 0.14, px, railBase + 0.55, zRail);
      }
      addBox(group, railMat, span, 0.12, 0.12, 0, railBase + 1.08, zRail);
      addBox(group, railMat, span, 0.1, 0.1, 0, railBase + 0.58, zRail);
    }
    return { rooms: rooms, pitch: pitch };
  }

  // Industrial warehouse / garage / parts shed details.
  function decorateIndustrial(group, o) {
    ensureInit();
    o = o || {};
    const w = o.w, h = o.h, d = o.d;
    const bx = o.x || 0, bz = o.z || 0, baseY = o.baseY || 0;
    const front = o.front == null ? bz + d * 0.5 : o.front;
    const seed = hashStr((o.name || 'industrial') + bx + bz);
    const trim = trimMaterial(o.trim == null ? 0xb9b8ac : o.trim);
    const hazard = hazardMaterial();
    // corner posts / parapet / door frames
    [-w * 0.5 + 0.3, w * 0.5 - 0.3].forEach(function (x) {
      addBox(group, trim, 0.55, h + 0.1, 0.3, bx + x, baseY + h * 0.5, front + 0.02);
    });
    addBox(group, trim, w + 0.45, 0.28, 0.42, bx, baseY + h + 0.05, front + 0.12);
    // roll-up bay doors
    const bays = o.bays || (w >= 14 ? 2 : 1);
    const bayW = Math.min(4.4, (w - 2.4) / bays - 1.4);
    const bayH = Math.min(h - 1.15, 3.1);
    const hasDock = !!o.loadingDock;
    const dockD = 0.95;
    for (let i = 0; i < bays; i++) {
      const x = bx + (i - (bays - 1) / 2) * (bayW + 2.0);
      addBox(group, trimMaterial(0x4d5354), bayW + 0.42, bayH + 0.35, 0.16, x, baseY + bayH * 0.5 + 0.12, front + 0.06);
      const openBay = bays > 1 && i === bays - 1 && o.openBay !== false;
      if (openBay) {
        // Raised roll-up door: dark bay interior below a partly rolled shutter.
        addBox(group, plainMaterial('psxBayDark', 0x101619), bayW - 0.08, bayH - 0.04, 0.03,
          x, baseY + bayH * 0.5, front + 0.1);
        const dh = bayH * 0.58;
        addBox(group, garageMaterial(o.doorColor == null ? 0xb4bcbc : o.doorColor),
          bayW, dh, 0.1, x, baseY + bayH - dh * 0.5 + 0.06, front + 0.14);
        addBox(group, trimMaterial(0x303638), bayW, 0.13, 0.14,
          x, baseY + bayH - dh + 0.06, front + 0.15);
      } else {
        addBox(group, garageMaterial(o.doorColor == null ? 0xb4bcbc : o.doorColor),
          bayW, bayH, 0.1, x, baseY + bayH * 0.5, front + 0.14);
      }
      // hazard bollards by bay door (pushed to the kerb when a dock projects out)
      const bollardZ = front + (hasDock ? dockD + 0.2 : 0.35);
      [-bayW * 0.5 - 0.45, bayW * 0.5 + 0.45].forEach(function (dx) {
        addBox(group, hazard, 0.28, 0.82, 0.28, x + dx, baseY + 0.41, bollardZ);
      });
      addFloodlight(group, x, baseY + bayH + 0.58, front + 0.13, 0, 'cool');
      addWallPool(group, x, baseY + bayH * 0.5 + 0.2, front + 0.3, bayW * 1.5, bayH * 1.15, 0, 'cool');
      addGroundPool(group, x, baseY + 0.12, front + (hasDock ? 2.25 : 1.45), bayW * 1.45, 2.8, 'cool');
    }
    if (hasDock) {
      // Steel loading platform with hazard lip and rubber bumpers.
      const baySpan = bays * (bayW + 2.0) - 2.0;
      const dockW = Math.min(w - 1.2, baySpan + 0.7);
      const dockH = 0.55;
      const dockZ = front + 0.02 + dockD * 0.5;
      addBox(group, plainMaterial('psxDockSteel', 0x6e7678), dockW, dockH, dockD,
        bx, baseY + dockH * 0.5, dockZ);
      addBox(group, plainMaterial('psxDockDeck', 0x8d9899), dockW - 0.12, 0.08, dockD - 0.12,
        bx, baseY + dockH + 0.02, dockZ - 0.02);
      addBox(group, hazard, dockW + 0.02, 0.1, 0.08, bx, baseY + dockH - 0.06,
        dockZ + dockD * 0.5 + 0.02);
      const rubber = plainMaterial('psxDockRubber', 0x23272a);
      [-dockW * 0.36, 0, dockW * 0.36].forEach(function (dx) {
        addBox(group, rubber, 0.46, 0.3, 0.16, bx + dx, baseY + 0.3, dockZ + dockD * 0.5 + 0.09);
      });
    }
    // exposed conduit and meter box
    const pipeMat = plainMaterial('psxConduit', 0x6e7678);
    addBox(group, pipeMat, 0.12, h * 0.72, 0.12, bx - w * 0.5 + 0.9, baseY + h * 0.36, front + 0.13);
    addBox(group, pipeMat, w * 0.18, 0.11, 0.11, bx - w * 0.5 + 1.45, baseY + h * 0.3, front + 0.13);
    addBox(group, plainMaterial('psxMeter', 0x8d9290), 0.55, 0.72, 0.24, bx - w * 0.5 + 1.45, baseY + 1.7, front + 0.12);
    addBox(group, plainMaterial('psxMeterGlass', 0x283236), 0.28, 0.2, 0.04, bx - w * 0.5 + 1.45, baseY + 1.82, front + 0.26);
    const roofY = o.roofY == null ? baseY + h + 0.18 : o.roofY;
    if (o.name && o.noSign !== true) {
      const sw = Math.min(w - 1.6, o.signW || 10.5);
      const signH = o.signH == null ? 1.2 : o.signH;
      const signY = o.signY == null ? baseY + h + 1.45 : o.signY;
      addBox(group, trimMaterial(0x282f30), sw + 0.35, signH + 0.2, 0.14, bx, signY, front + 0.05);
      addSign(group, o.name, sw, signH, bx, signY, front + 0.15, 0, {
        sub: o.sub, bg: o.signBg || '#274650', fg: o.signFg || '#ffedbf', neon: o.neon !== false
      });
      if (signY - signH * 0.5 > roofY + 0.05) {
        const postMat = trimMaterial(0x202829);
        const top = signY + signH * 0.5 + 0.08;
        const ph = Math.max(0.2, top - roofY);
        [-sw * 0.34, sw * 0.34].forEach(function (sx) {
          addBox(group, postMat, 0.16, ph, 0.12, bx + sx, roofY + ph * 0.5, front - 0.05);
        });
      }
    }
    // drums, pallets and dumpster flush against the wall
    const drumColors = [0x42647c, 0x8a4b36, 0x6c7572];
    const propPush = hasDock ? 0.02 + dockD : 0;
    if (!o.noDrums) for (let i = 0; i < 3; i++) {
      const dx = bx + w * 0.5 - 1.0 - i * 0.86;
      const dz = front + (hasDock ? propPush + 0.75 : 0.35);
      const mat = plainMaterial('psxDrum' + drumColors[i % drumColors.length], drumColors[i % drumColors.length]);
      addBox(group, mat, 0.62, 1.05, 0.62, dx, baseY + 0.525, dz);
      addBox(group, trimMaterial(0x303638), 0.66, 0.08, 0.66, dx, baseY + 0.72, dz);
      addBox(group, trimMaterial(0x303638), 0.66, 0.08, 0.66, dx, baseY + 0.3, dz);
    }
    if (!o.noPallet) {
      const pallet = plainMaterial('psxPallet', 0x94754e);
      const px = bx - w * 0.5 + 2.9, pz = front + (hasDock ? propPush + 0.68 : 0.5);
      for (let l = 0; l < 2; l++) {
        addBox(group, pallet, 1.5, 0.12, 1.1, px, baseY + 0.09 + l * 0.22, pz);
        addBox(group, pallet, 0.16, 0.18, 1.1, px - 0.58, baseY + 0.05 + l * 0.22, pz);
        addBox(group, pallet, 0.16, 0.18, 1.1, px + 0.58, baseY + 0.05 + l * 0.22, pz);
      }
    }
    if (!o.noDumpster) {
      const dumpMat = plainMaterial('psxDumpster', 0x3d6d58);
      addBox(group, dumpMat, 1.9, 1.25, 1.15, bx - w * 0.5 + 0.5, baseY + 0.63, front + 2.0);
      addBox(group, plainMaterial('psxDumpsterLid', 0x2b4c40), 2.0, 0.14, 1.22, bx - w * 0.5 + 0.5, baseY + 1.31, front + 2.0, 0, 0.08, 0);
    }
    if (o.roofClutter !== false) {
      addRoofClutter(group, { w: w, l: d, h: h, bz: bz, roofY: roofY, seed: seed });
    }
    return { front: front, seed: seed };
  }

  // Layered pitched gable roof mesh (ridge along local X if w >= d else Z).
  // Outward-facing winding so standard front-side materials shade correctly.
  function gableRoofGeometry(w, d, rise, overhang) {
    const oh = overhang == null ? 0.35 : overhang;
    const hw = w * 0.5 + oh, hd = d * 0.5 + oh;
    const alongX = w >= d;
    const verts = [], uvs = [], idx = [];
    function quad(a, b, c, dd, uvScaleU, uvScaleV) {
      const base = verts.length / 3;
      verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], dd[0], dd[1], dd[2]);
      uvs.push(0, 0, uvScaleU, 0, uvScaleU, uvScaleV, 0, uvScaleV);
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    function tri(a, b, c, uvScale) {
      const base = verts.length / 3;
      verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(0, 0, uvScale[0], 0, uvScale[0] * 0.5, uvScale[1]);
      idx.push(base, base + 1, base + 2);
    }
    if (alongX) {
      const L = hw, half = hd;
      const slope = Math.hypot(half, rise);
      // +Z slope
      quad([-L, 0, half], [L, 0, half], [L, rise, 0], [-L, rise, 0], L, slope * 0.5);
      // -Z slope
      quad([L, 0, -half], [-L, 0, -half], [-L, rise, 0], [L, rise, 0], L, slope * 0.5);
      // gable ends
      tri([-w * 0.5, 0, -d * 0.5], [-w * 0.5, 0, d * 0.5], [-w * 0.5, rise, 0], [d * 0.5, rise * 0.5]);
      tri([w * 0.5, 0, d * 0.5], [w * 0.5, 0, -d * 0.5], [w * 0.5, rise, 0], [d * 0.5, rise * 0.5]);
    } else {
      const L = hd, half = hw;
      const slope = Math.hypot(half, rise);
      // +X slope
      quad([half, 0, L], [half, 0, -L], [0, rise, -L], [0, rise, L], L, slope * 0.5);
      // -X slope
      quad([-half, 0, -L], [-half, 0, L], [0, rise, L], [0, rise, -L], L, slope * 0.5);
      // gable ends
      tri([-w * 0.5, 0, d * 0.5], [w * 0.5, 0, d * 0.5], [0, rise, d * 0.5], [w * 0.5, rise * 0.5]);
      tri([w * 0.5, 0, -d * 0.5], [-w * 0.5, 0, -d * 0.5], [0, rise, -d * 0.5], [w * 0.5, rise * 0.5]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }
  function addGableRoof(group, w, d, rise, material, x, y, z, ry) {
    markStaticBatchable(group);
    const geo = gableRoofGeometry(w, d, rise, 0.38);
    const m = new THREE.Mesh(geo, material);
    m.position.set(x || 0, y || 0, z || 0);
    m.rotation.y = ry || 0;
    m.castShadow = false; m.receiveShadow = true;
    group.add(m);
    return m;
  }

  function addWallShutters(group, x, y, z, ry, width, height, color) {
    markStaticBatchable(group);
    const mat = shutterMaterial(color == null ? 0x4e7770 : color);
    const sg = new THREE.Group();
    sg.position.set(x, y, z);
    sg.rotation.y = ry || 0;
    const sw = Math.min(0.46, Math.max(0.32, width * 0.24));
    [-1, 1].forEach(function (side) {
      const m = new THREE.Mesh(unitPlane, mat);
      m.scale.set(sw, height, 1);
      m.position.set(side * (width * 0.5 + sw * 0.5 + 0.05), 0, 0.015);
      m.receiveShadow = true;
      sg.add(m);
    });
    group.add(sg);
    return sg;
  }

  /* ---------- startup flush of instanced props ---------- */
  function flush(scene) {
    ensureInit();
    if (!scene) return 0;
    let total = 0;
    if (scene.updateMatrixWorld) scene.updateMatrixWorld(true);
    const m = new THREE.Matrix4(), gm = new THREE.Matrix4();
    const MA = CC.ModelAdapter;
    const skAC = !!(MA && typeof MA.canInstance === 'function' && MA.canInstance('sk_ac_unit'));
    // Fixture local origin is the wall centre; the Sketchfab AC model is
    // centred in XZ with its bottom at y=0, so shift it into the wall slot.
    const acOff = new THREE.Matrix4().makeTranslation(0, -0.32, 0.28);
    QUEUES.forEach(function (list, part) {
      const def = PARTS[part];
      if (!def || !list.length) return;
      if (skAC && (part === 'ac_body' || part === 'ac_grille' || part === 'ac_drip')) {
        if (part === 'ac_body') {
          for (let i = 0; i < list.length; i++) {
            const it = list[i];
            if (it.group) {
              gm.copy(it.group.matrixWorld || new THREE.Matrix4());
              m.multiplyMatrices(gm, it.local);
            } else m.copy(it.local);
            m.multiply(acOff);
            MA.queueInstanceMatrix('sk_ac_unit', m);
          }
        }
        total += (part === 'ac_body') ? list.length : 0;
        return;
      }
      const mesh = new THREE.InstancedMesh(def.geo, def.mat, list.length);
      mesh.name = 'PSX_' + part;
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        if (it.group) {
          gm.copy(it.group.matrixWorld || new THREE.Matrix4());
          m.multiplyMatrices(gm, it.local);
        } else m.copy(it.local);
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = false; mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      scene.add(mesh);
      total += list.length;
    });
    // Pools share one additive material per temperature but may be split across
    // multiple flushes; create one InstancedMesh per flush batch (small count).
    QUEUES.clear();
    flushCount++;
    updateLighting(null, null, true);
    return total;
  }

  function updateLighting(timeOfDay, isNight, force) {
    let t;
    if (typeof isNight === 'number' && isFinite(isNight)) t = clamp(isNight, 0, 1);
    else if (isNight === true) t = 1;
    else if (isNight === false) t = 0;
    else t = clamp((CC.Weather && Number(CC.Weather.night)) || 0, 0, 1);
    const tod = timeOfDay == null ? (CC.Weather ? CC.Weather.timeOfDay : 0) : timeOfDay;
    if (!force && Math.abs(t - lastNight) < 0.003 && tod === lastTod) return t;
    lastNight = t; lastTod = tod;
    const duskRaw = clamp((t - 0.06) / 0.72, 0, 1);
    const ease = duskRaw * duskRaw * (3 - 2 * duskRaw);
    for (let i = 0; i < WINDOW_ENTRIES.length; i++) {
      const e = WINDOW_ENTRIES[i];
      e.mat.emissiveIntensity = 0.02 + e.boost * ease;
    }
    for (let i = 0; i < SIGN_ENTRIES.length; i++) {
      const e = SIGN_ENTRIES[i];
      e.mat.emissiveIntensity = e.day + e.boost * ease;
    }
    for (let i = 0; i < BULB_ENTRIES.length; i++) {
      const e = BULB_ENTRIES[i];
      e.mat.emissiveIntensity = 0.04 + e.boost * ease;
    }
    for (let i = 0; i < POOL_ENTRIES.length; i++) {
      const e = POOL_ENTRIES[i];
      e.mat.opacity = e.max * ease;
    }
    return t;
  }

  function ensureInit() {
    if (inited) return;
    inited = true;
    // Warm shared base textures/materials on first building call (not at
    // script evaluation, so module load stays cheap).
    wallTexture('clapboard'); wallTexture('stucco'); wallTexture('brick');
    wallTexture('cinder'); wallTexture('corrugated'); wallTexture('concrete');
    roofTexture('shingle'); roofTexture('tin');
    extraTexture('hazard'); extraTexture('garage'); extraTexture('door');
    extraTexture('shutter'); extraTexture('pool');
    initParts();
  }

  const PSXB = (CC.PSXBuildings = {
    wallMaterial: wallMaterial,
    roofMaterial: roofMaterial,
    trimMaterial: trimMaterial,
    awningMaterial: awningMaterial,
    doorMaterial: doorMaterial,
    shutterMaterial: shutterMaterial,
    hazardMaterial: hazardMaterial,
    garageMaterial: garageMaterial,
    windowMaterial: windowMaterial,
    signMaterial: signMaterial,
    signMaterialFromTexture: signMaterialFromTexture,
    bulbMaterial: bulbMaterial,
    poolMaterial: poolMaterial,
    addBox: addBox,
    addPlane: addPlane,
    addSign: addSign,
    addPane: addPane,
    addAC: addAC,
    addSconce: addSconce,
    addFloodlight: addFloodlight,
    addRoofVent: addRoofVent,
    addGroundPool: addGroundPool,
    addWallPool: addWallPool,
    addAwning: addAwning,
    addShopProps: addShopProps,
    addCornerPilasters: addCornerPilasters,
    addParapet: addParapet,
    addRoofClutter: addRoofClutter,
    addWallShutters: addWallShutters,
    addGableRoof: addGableRoof,
    decorateStorefront: decorateStorefront,
    decorateMotelBlock: decorateMotelBlock,
    decorateIndustrial: decorateIndustrial,
    flush: flush,
    updateLighting: updateLighting,
    updateBuildingLighting: updateLighting,
    _internal: {
      windowEntries: WINDOW_ENTRIES, signEntries: SIGN_ENTRIES,
      bulbEntries: BULB_ENTRIES, poolEntries: POOL_ENTRIES,
      textures: TEX, materials: MATS
    }
  });
  CC.updateBuildingLighting = function (timeOfDay, isNight) {
    return PSXB.updateLighting(timeOfDay, isNight);
  };
})();
