/* ChinesePortSignPSX.js
 * Self-contained ES6 module - standard "three" import only.
 * 1998 PSX-style Chinese shipping port entrance sign: rusted twin lattice
 * towers, riveted navy signboard with pixel Chinese lettering/flag, and two
 * gooseneck floodlights with optional night-time spotlights and light cones.
 */
import * as THREE from 'three';

const TEX_W = 512;
const TEX_H = 160;

const FOOT_H = 0.45;
const TOWER_X = 3.6;
const TOWER_Z = -0.5;
const TOWER_TOP = 9.2;
const TOWER_SPAN = 0.34;
const BOARD_W = 10.4;
const BOARD_H = 3.2;
const BOARD_D = 0.45;
const BOARD_Y0 = 6.2;
const BOARD_Y1 = 9.4;
const BOARD_CY = (BOARD_Y0 + BOARD_Y1) * 0.5; // 7.8
const FACE_W = 9.84;
const FACE_H = 2.96;
const FACE_Z = 0.196;
const HOOD_XS = [-2.6, 2.6];
const DEFAULT_CHINESE = '中国远洋港口';
const DEFAULT_SUB = 'PORT TERMINAL NO. 4';

const UP = new THREE.Vector3(0, 1, 0);

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function pixelTexture(canvas, name, repeat) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.name = name || '';
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function seededRandom(seed) {
  let s = seed >>> 0;
  return function () {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/* 4-bit-per-channel ordered-dither quantization for a subtle PS1 palette feel. */
function quantizePSX(canvas, ctx, strength) {
  const w = canvas.width, h = canvas.height;
  let img;
  try { img = ctx.getImageData(0, 0, w, h); } catch (err) { return; }
  const d = img.data;
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const levels = 16;
  const step = 255 / (levels - 1);
  const ds = strength == null ? 11 : strength;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const b = (bayer[((y & 3) << 2) | (x & 3)] / 16 - 0.5) * ds;
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const noise = ((((x * 13 + y * 7 + c * 5) % 7) - 3) * 0.5);
        const v = Math.max(0, Math.min(255, d[i + c] + b + noise));
        d[i + c] = Math.round(v / step) * step;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

function makeConcreteTexture() {
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#8b8d86';
  g.fillRect(0, 0, 64, 64);
  const rnd = seededRandom(0xC0C0);
  for (let i = 0; i < 700; i++) {
    const x = Math.floor(rnd() * 64), y = Math.floor(rnd() * 64);
    const v = 100 + Math.floor(rnd() * 62);
    g.fillStyle = `rgb(${v + 2},${v + 3},${v - 2})`;
    g.fillRect(x, y, 1 + (rnd() < 0.18 ? 1 : 0), 1);
  }
  g.fillStyle = 'rgba(43,46,42,0.44)';
  g.fillRect(12, 0, 1, 31);
  g.fillRect(35, 24, 1, 28);
  g.fillRect(51, 6, 1, 24);
  g.fillStyle = 'rgba(190,194,185,0.25)';
  g.fillRect(24, 10, 1, 21);
  g.fillRect(45, 34, 1, 18);
  g.fillStyle = 'rgba(36,38,34,0.35)';
  g.fillRect(0, 58, 64, 6);
  return pixelTexture(c, 'chinesePortConcrete', true);
}

function makeRustTexture() {
  const c = makeCanvas(64, 128);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#62544a';
  g.fillRect(0, 0, 64, 128);
  const rnd = seededRandom(0x5257);
  for (let i = 0; i < 1050; i++) {
    const x = Math.floor(rnd() * 64), y = Math.floor(rnd() * 128);
    const k = Math.floor(rnd() * 12);
    if (k === 0) g.fillStyle = 'rgba(177,92,38,0.74)';
    else if (k === 1) g.fillStyle = 'rgba(139,66,27,0.7)';
    else if (k < 4) g.fillStyle = 'rgba(48,40,35,0.52)';
    else if (k < 7) g.fillStyle = 'rgba(101,88,76,0.5)';
    else if (k < 10) g.fillStyle = 'rgba(73,63,55,0.52)';
    else {
      const v = 112 + Math.floor(rnd() * 48);
      g.fillStyle = `rgba(${v + 8},${v - 2},${v - 12},0.55)`;
    }
    g.fillRect(x, y, 1 + (rnd() < 0.15 ? 1 : 0), 1 + (k === 0 || k === 1 ? 2 : 0));
  }
  for (let i = 0; i < 14; i++) {
    const x = Math.floor(rnd() * 64), y = Math.floor(rnd() * 86);
    g.fillStyle = rnd() < 0.5 ? 'rgba(147,72,29,0.55)' : 'rgba(45,37,32,0.5)';
    g.fillRect(x, y, 1 + Math.floor(rnd() * 2), 9 + Math.floor(rnd() * 26));
  }
  g.fillStyle = 'rgba(36,30,26,0.5)';
  g.fillRect(0, 0, 64, 2);
  g.fillRect(0, 125, 64, 3);
  return pixelTexture(c, 'chinesePortRustSteel', true);
}

function createGussetGeometry(w, h, depth) {
  const hd = depth * 0.5;
  const pos = [
    0, 0, -hd,  w, 0, -hd,  0, h, -hd,
    0, 0,  hd,  w, 0,  hd,  0, h,  hd
  ];
  const idx = [
    0, 1, 2, 3, 5, 4,          // triangular caps
    0, 3, 4, 0, 4, 1,          // bottom
    1, 4, 5, 1, 5, 2,          // slope
    0, 2, 5, 0, 5, 3           // upright back
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function drawStarInto(g, cx, cy, rOuter, rotation, fill) {
  const pts = [];
  const inner = rOuter * 0.382;
  for (let i = 0; i < 10; i++) {
    const a = rotation - Math.PI * 0.5 + i * Math.PI / 5;
    const r = i % 2 === 0 ? rOuter : inner;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
  g.fill();
}

function starPolygon(cx, cy, rOuter, rotation) {
  const pts = [];
  const inner = rOuter * 0.382;
  for (let i = 0; i < 10; i++) {
    const a = rotation - Math.PI * 0.5 + i * Math.PI / 5;
    const r = i % 2 === 0 ? rOuter : inner;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

function pointInPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    if (((yi > py) !== (yj > py)) &&
        (px < (xj - xi) * (py - yi) / ((yj - yi) || 1e-9) + xi)) inside = !inside;
  }
  return inside;
}

function drawPixelFlag(g, x, y, w, h, emissive) {
  // Flag proportions 30 x 20 units, approximated with crisp 2 px blocks.
  const px = 2;
  const unit = w / 30;
  const big = { x: x + 5 * unit, y: y + 5 * unit, r: 3 * unit, rot: 0 };
  const smallDefs = [[10, 2], [12, 4], [12, 7], [10, 9]];
  const small = smallDefs.map(function (s) {
    const sx = x + s[0] * unit, sy = y + s[1] * unit;
    const toward = Math.atan2(big.y - sy, big.x - sx);
    return { x: sx, y: sy, r: unit, rot: toward + Math.PI * 0.5 };
  });
  const bigPoly = starPolygon(big.x, big.y, big.r, big.rot);
  const smallPolys = small.map(function (s) { return starPolygon(s.x, s.y, s.r, s.rot); });
  for (let yy = 0; yy < h; yy += px) {
    for (let xx = 0; xx < w; xx += px) {
      const cx = x + xx + px * 0.5, cy = y + yy + px * 0.5;
      let isStar = pointInPoly(cx, cy, bigPoly);
      if (!isStar) {
        for (let i = 0; i < smallPolys.length; i++) {
          if (pointInPoly(cx, cy, smallPolys[i])) { isStar = true; break; }
        }
      }
      const cell = ((xx / px) * 5 + (yy / px) * 11) | 0;
      if (isStar) {
        g.fillStyle = emissive ? '#ffd85a' : ((cell % 3) === 0 ? '#f7c62d' : '#ffd83b');
      } else if (emissive) {
        g.fillStyle = '#481418';
      } else {
        g.fillStyle = ((cell % 7) === 0) ? '#c31f24' : ((cell % 11) === 0 ? '#df2e30' : '#d32328');
      }
      g.fillRect(x + xx, y + yy, px, px);
    }
  }
  if (!emissive) {
    g.strokeStyle = '#302922';
    g.lineWidth = 3;
    g.strokeRect(x - 1.5, y - 1.5, w + 3, h + 3);
    g.strokeStyle = 'rgba(238,213,139,0.42)';
    g.lineWidth = 1;
    g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
  }
}

function measureSpacedText(g, chars, spacing) {
  let total = 0;
  for (let i = 0; i < chars.length; i++) total += g.measureText(chars[i]).width;
  total += Math.max(0, chars.length - 1) * spacing;
  return total;
}

function fitSpacedFont(g, chars, family, weight, maxSize, maxWidth, spacing, minSize) {
  let size = maxSize;
  const floor = minSize || 9;
  while (size > floor) {
    g.font = weight + ' ' + size + 'px ' + family;
    if (measureSpacedText(g, chars, spacing) <= maxWidth) break;
    size--;
  }
  g.font = weight + ' ' + size + 'px ' + family;
  return size;
}

function drawSpacedText(g, text, cx, cy, font, spacing, fill, outline, shadow, emissive) {
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const chars = Array.from(String(text || ''));
  if (!chars.length) return;
  const widths = chars.map(function (ch) { return g.measureText(ch).width; });
  let total = 0;
  for (let i = 0; i < widths.length; i++) total += widths[i];
  total += Math.max(0, widths.length - 1) * spacing;
  const starts = [];
  let cursor = cx - total * 0.5;
  for (let i = 0; i < chars.length; i++) {
    starts.push(cursor + widths[i] * 0.5);
    cursor += widths[i] + spacing;
  }
  if (!emissive && shadow) {
    g.fillStyle = shadow;
    for (let i = 0; i < chars.length; i++) g.fillText(chars[i], starts[i] + 3, cy + 4);
  }
  if (outline) {
    g.strokeStyle = outline;
    g.lineWidth = emissive ? 2 : 4;
    g.lineJoin = 'miter';
    for (let i = 0; i < chars.length; i++) g.strokeText(chars[i], starts[i], cy);
  }
  g.fillStyle = fill;
  for (let i = 0; i < chars.length; i++) g.fillText(chars[i], starts[i], cy);
}

function paintSignFace(canvas, opts, emissive) {
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  const W = canvas.width, H = canvas.height;
  const rnd = seededRandom(emissive ? 0xFACE : 0x1998);

  if (emissive) {
    g.fillStyle = '#000000';
    g.fillRect(0, 0, W, H);
  } else {
    // Dark weathered navy steel background.
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#162c43');
    grad.addColorStop(0.55, '#11243a');
    grad.addColorStop(1, '#0c1c2e');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    // Worn panel blocks, grime and scattered pixel noise.
    for (let i = 0; i < 65; i++) {
      const x = Math.floor(rnd() * W), y = Math.floor(rnd() * (H - 24));
      const w = 8 + Math.floor(rnd() * 70), h = 2 + Math.floor(rnd() * 18);
      g.fillStyle = rnd() < 0.45
        ? 'rgba(6,15,25,0.17)'
        : (rnd() < 0.75 ? 'rgba(45,70,94,0.13)' : 'rgba(105,66,34,0.12)');
      g.fillRect(x, y, w, h);
    }
    for (let i = 0; i < 720; i++) {
      const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H);
      const k = Math.floor(rnd() * 5);
      g.fillStyle = k === 0 ? 'rgba(154,80,35,0.36)'
        : k === 1 ? 'rgba(5,12,20,0.4)'
          : k === 2 ? 'rgba(72,103,128,0.24)'
            : k === 3 ? 'rgba(100,65,39,0.24)' : 'rgba(19,39,59,0.44)';
      g.fillRect(x, y, 1 + (rnd() < 0.22 ? 1 : 0), 1 + (rnd() < 0.35 ? 2 : 0));
    }
    // Rust streaks running down from rivets and seams.
    for (let i = 0; i < 46; i++) {
      const x = 8 + Math.floor(rnd() * (W - 16));
      const y = Math.floor(rnd() * 94);
      const len = 10 + Math.floor(rnd() * 64);
      g.fillStyle = rnd() < 0.55 ? 'rgba(130,66,27,0.36)' : 'rgba(159,87,37,0.24)';
      g.fillRect(x, y, 1 + (rnd() < 0.3 ? 1 : 0), len);
      if (rnd() < 0.35) g.fillRect(x - 1, y + len - 4, 3, 2);
    }
    // Steel plate seams.
    g.fillStyle = 'rgba(4,10,16,0.42)';
    g.fillRect(0, 52, W, 1);
    g.fillRect(0, 104, W, 1);
    g.fillStyle = 'rgba(92,116,132,0.22)';
    g.fillRect(0, 53, W, 1);
    g.fillRect(0, 105, W, 1);
  }

  // Riveted steel border trim.
  if (!emissive) {
    g.fillStyle = '#202b31';
    g.fillRect(0, 0, W, 7); g.fillRect(0, H - 6, W, 6);
    g.fillRect(0, 0, 7, H); g.fillRect(W - 7, 0, 7, H);
    g.fillStyle = '#53636a';
    g.fillRect(7, 6, W - 14, 1);
    g.fillRect(7, H - 7, W - 14, 1);
    g.fillRect(6, 7, 1, H - 14);
    g.fillRect(W - 7, 7, 1, H - 14);
    g.fillStyle = '#11181c';
    for (let x = 16; x < W - 8; x += 24) {
      g.fillRect(x, 2, 3, 3); g.fillRect(x, H - 5, 3, 3);
    }
    for (let y = 16; y < H - 10; y += 22) {
      g.fillRect(2, y, 3, 3); g.fillRect(W - 5, y, 3, 3);
    }
    g.fillStyle = '#8b8f86';
    for (let x = 16; x < W - 8; x += 24) {
      g.fillRect(x + 1, 2, 1, 1); g.fillRect(x + 1, H - 5, 1, 1);
    }
    for (let y = 16; y < H - 10; y += 22) {
      g.fillRect(2, y + 1, 1, 1); g.fillRect(W - 5, y + 1, 1, 1);
    }
  }

  // Lower hazard stripe strip.
  const hzX = 8, hzY = 134, hzW = W - 16, hzH = 19;
  g.save();
  g.beginPath();
  g.rect(hzX, hzY, hzW, hzH);
  g.clip();
  g.fillStyle = emissive ? '#4a3c12' : '#d09a18';
  g.fillRect(hzX, hzY, hzW, hzH);
  const stripeW = 9;
  const skew = Math.round(hzH * 0.72);
  for (let sx = hzX - hzH - 16; sx < hzX + hzW + 16; sx += 18) {
    g.fillStyle = emissive ? '#080808' : '#191b1a';
    g.beginPath();
    g.moveTo(sx, hzY + hzH);
    g.lineTo(sx + stripeW, hzY + hzH);
    g.lineTo(sx + stripeW + skew, hzY);
    g.lineTo(sx + skew, hzY);
    g.closePath();
    g.fill();
  }
  g.restore();
  if (!emissive) {
    g.strokeStyle = '#171e22';
    g.lineWidth = 2;
    g.strokeRect(hzX + 1, hzY + 1, hzW - 2, hzH - 2);
    g.fillStyle = 'rgba(255,228,124,0.2)';
    g.fillRect(hzX, hzY, hzW, 2);
  }

  // Chinese flag on the left.
  const showFlag = opts.showFlag !== false;
  if (showFlag) drawPixelFlag(g, 25, 18, 134, 89, emissive);

  // Chinese main lettering + stenciled English subtext.
  const chinese = String(opts.chineseText == null ? DEFAULT_CHINESE : opts.chineseText);
  const sub = String(opts.subText == null ? DEFAULT_SUB : opts.subText);
  const areaX = showFlag ? 174 : 22;
  const areaW = showFlag ? 318 : 468;
  const cx = areaX + areaW * 0.5;
  const cjkFamily = '"Noto Sans CJK SC","Noto Sans SC","Microsoft YaHei","SimHei",sans-serif';
  const cjkChars = Array.from(chinese);
  const cjkSpacing = 2;
  const cjkSize = fitSpacedFont(g, cjkChars, cjkFamily, '900', 58, areaW - 2, cjkSpacing, 15);
  const cjkFont = '900 ' + cjkSize + 'px ' + cjkFamily;
  drawSpacedText(g, chinese, cx, 61, cjkFont, cjkSpacing,
    emissive ? '#ffe18b' : '#ffd43a', emissive ? null : '#241600',
    emissive ? null : 'rgba(15,20,25,0.85)', emissive);

  const subFamily = '"Courier New","Liberation Mono",monospace';
  const subChars = Array.from(sub);
  const subSpacing = 2;
  fitSpacedFont(g, subChars, subFamily, '700', 20, areaW - 12, subSpacing, 9);
  const subFont = g.font;
  drawSpacedText(g, sub, cx, 108, subFont, subSpacing,
    emissive ? '#fff6df' : '#f1efe4', null,
    emissive ? null : 'rgba(6,12,18,0.9)', emissive);
}

function drawFlagBlock(g, x, y, w, h) {
  drawPixelFlag(g, x, y, w, h, false);
}

function makeCylinderSegment(parent, a, b, radius, material, name) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-4) return null;
  const geo = new THREE.CylinderGeometry(radius, radius, len, 6, 1, false);
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name || 'ChinesePortConduit';
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function buildTowerMatrices() {
  const mats = [];
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  function box(cx, cy, cz, sx, sy, sz) {
    p.set(cx, cy, cz);
    q.identity();
    s.set(sx, sy, sz);
    mats.push(new THREE.Matrix4().compose(p, q, s));
  }
  function strut(ax, ay, az, bx, by, bz, thick) {
    const a = new THREE.Vector3(ax, ay, az);
    const b = new THREE.Vector3(bx, by, bz);
    const d = new THREE.Vector3().subVectors(b, a);
    const len = d.length();
    if (len < 1e-4) return;
    p.copy(a).addScaledVector(d, 0.5);
    q.setFromUnitVectors(UP, d.normalize());
    s.set(thick, len, thick);
    mats.push(new THREE.Matrix4().compose(p, q, s));
  }
  const postH = TOWER_TOP - FOOT_H;
  const postCy = FOOT_H + postH * 0.5;
  const levels = [];
  for (let y = FOOT_H; y < TOWER_TOP - 1e-4; y += 1.1) levels.push(y);
  levels.push(TOWER_TOP);
  for (let t = 0; t < 2; t++) {
    const tx = t === 0 ? -TOWER_X : TOWER_X;
    [-1, 1].forEach(function (sx) {
      [-1, 1].forEach(function (sz) {
        box(tx + sx * TOWER_SPAN, postCy, TOWER_Z + sz * TOWER_SPAN,
          0.12, postH, 0.12);
      });
    });
    for (let li = 0; li < levels.length; li++) {
      const y = levels[li];
      [-1, 1].forEach(function (sz) {
        box(tx, y, TOWER_Z + sz * TOWER_SPAN, 0.80, 0.09, 0.09);
      });
      [-1, 1].forEach(function (sx) {
        box(tx + sx * TOWER_SPAN, y, TOWER_Z, 0.09, 0.09, 0.80);
      });
    }
    for (let bi = 0; bi < levels.length - 1; bi++) {
      const ya = levels[bi], yb = levels[bi + 1];
      [-1, 1].forEach(function (sz) {
        const z = TOWER_Z + sz * TOWER_SPAN;
        strut(tx - TOWER_SPAN, ya, z, tx + TOWER_SPAN, yb, z, 0.06);
        strut(tx + TOWER_SPAN, ya, z, tx - TOWER_SPAN, yb, z, 0.06);
      });
      [-1, 1].forEach(function (sx) {
        const x = tx + sx * TOWER_SPAN;
        strut(x, ya, TOWER_Z - TOWER_SPAN, x, yb, TOWER_Z + TOWER_SPAN, 0.06);
        strut(x, ya, TOWER_Z + TOWER_SPAN, x, yb, TOWER_Z - TOWER_SPAN, 0.06);
      });
    }
    // Short bracing lugs tying each tower into the back of the sign frame.
    [6.62, 8.95].forEach(function (by) {
      box(tx, by, TOWER_Z + 0.28, 0.18, 0.18, 0.62);
    });
  }
  return mats;
}

export function createChinesePortSignPSX(options = {}) {
  const opts = options || {};
  const chineseText = opts.chineseText == null ? DEFAULT_CHINESE : String(opts.chineseText);
  const subText = opts.subText == null ? DEFAULT_SUB : String(opts.subText);
  const showFlag = opts.showFlag !== false;

  const group = new THREE.Group();
  group.name = opts.name || 'ChinesePortSignPSX';

  const faceCanvas = makeCanvas(TEX_W, TEX_H);
  const emissiveCanvas = makeCanvas(TEX_W, TEX_H);
  const paintOpts = { chineseText: chineseText, subText: subText, showFlag: showFlag };
  paintSignFace(faceCanvas, paintOpts, false);
  const faceCtx = faceCanvas.getContext('2d');
  quantizePSX(faceCanvas, faceCtx, 11);
  paintSignFace(emissiveCanvas, paintOpts, true);
  const emCtx = emissiveCanvas.getContext('2d');
  quantizePSX(emissiveCanvas, emCtx, 5);

  const faceTex = pixelTexture(faceCanvas, 'chinesePortSignFace', false);
  const faceEmissiveTex = pixelTexture(emissiveCanvas, 'chinesePortSignFaceEmissive', false);
  const concreteTex = makeConcreteTexture();
  const rustTex = makeRustTexture();
  const textures = [faceTex, faceEmissiveTex, concreteTex, rustTex];

  const concreteMat = new THREE.MeshLambertMaterial({
    map: concreteTex, color: 0xffffff, flatShading: true
  });
  concreteMat.name = 'ChinesePortConcrete';
  const rustMat = new THREE.MeshLambertMaterial({
    map: rustTex, color: 0xffffff, flatShading: true
  });
  rustMat.name = 'ChinesePortRustSteel';
  const darkRustMat = new THREE.MeshLambertMaterial({
    map: rustTex, color: 0x76665a, flatShading: true
  });
  darkRustMat.name = 'ChinesePortDarkRust';
  const hoodMat = new THREE.MeshLambertMaterial({
    map: rustTex, color: 0x817268, flatShading: true, side: THREE.DoubleSide
  });
  hoodMat.name = 'ChinesePortLampHood';
  const boltMat = new THREE.MeshLambertMaterial({
    color: 0x77685c, flatShading: true
  });
  boltMat.name = 'ChinesePortBolt';
  const faceMat = new THREE.MeshLambertMaterial({
    map: faceTex,
    emissive: new THREE.Color(0xffdf9e),
    emissiveMap: faceEmissiveTex,
    emissiveIntensity: 0,
    flatShading: true
  });
  faceMat.name = 'ChinesePortSignFace';
  const bulbMat = new THREE.MeshLambertMaterial({
    color: 0xfff2cf,
    emissive: new THREE.Color(0xffdf9e),
    emissiveIntensity: 0,
    flatShading: true
  });
  bulbMat.name = 'ChinesePortFloodlightBulb';
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xffdf9e,
    transparent: true,
    opacity: 0.12,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  coneMat.name = 'ChinesePortLightCone';

  const materials = [concreteMat, rustMat, darkRustMat, hoodMat, boltMat, faceMat, bulbMat, coneMat];

  /* ---------- concrete footings, base plates and gussets ---------- */
  [-TOWER_X, TOWER_X].forEach(function (tx, ti) {
    const footGeo = new THREE.BoxGeometry(1.1, FOOT_H, 1.1);
    const foot = new THREE.Mesh(footGeo, concreteMat);
    foot.name = (ti === 0 ? 'ChinesePortFootingLeft' : 'ChinesePortFootingRight');
    foot.position.set(tx, FOOT_H * 0.5, TOWER_Z);
    foot.castShadow = true;
    foot.receiveShadow = true;
    group.add(foot);

    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.07, 0.86), darkRustMat);
    plate.name = 'ChinesePortBasePlate';
    plate.position.set(tx, FOOT_H + 0.035, TOWER_Z);
    plate.castShadow = true;
    plate.receiveShadow = true;
    group.add(plate);

    const gussetGeo = createGussetGeometry(0.24, 0.33, 0.075);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) {
      const gus = new THREE.Mesh(gussetGeo, darkRustMat);
      gus.name = 'ChinesePortGusset';
      gus.position.set(tx + c[0] * 0.25, FOOT_H + 0.07, TOWER_Z + c[1] * 0.25);
      // Point the horizontal leg outward along the corner diagonal.
      gus.rotation.y = Math.atan2(-c[1], c[0]);
      gus.castShadow = true;
      gus.receiveShadow = true;
      group.add(gus);
    });
  });

  /* ---------- twin lattice towers (one instanced steel mesh) ---------- */
  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  const towerMatrices = buildTowerMatrices();
  const towerMesh = new THREE.InstancedMesh(towerGeo, rustMat, towerMatrices.length);
  towerMesh.name = 'ChinesePortLatticeTowers';
  for (let i = 0; i < towerMatrices.length; i++) towerMesh.setMatrixAt(i, towerMatrices[i]);
  towerMesh.instanceMatrix.needsUpdate = true;
  towerMesh.castShadow = true;
  towerMesh.receiveShadow = true;
  if (typeof towerMesh.computeBoundingSphere === 'function') towerMesh.computeBoundingSphere();
  group.add(towerMesh);

  /* ---------- signboard frame + recessed faces ---------- */
  const frameGeoV = new THREE.BoxGeometry(0.28, BOARD_H, BOARD_D);
  const frameGeoH = new THREE.BoxGeometry(BOARD_W, 0.12, BOARD_D);
  [-5.06, 5.06].forEach(function (x) {
    const beam = new THREE.Mesh(frameGeoV, rustMat);
    beam.name = 'ChinesePortFrameSide';
    beam.position.set(x, BOARD_CY, 0);
    beam.castShadow = true;
    beam.receiveShadow = true;
    group.add(beam);
  });
  [BOARD_Y1 - 0.06, BOARD_Y0 + 0.06].forEach(function (y) {
    const beam = new THREE.Mesh(frameGeoH, rustMat);
    beam.name = 'ChinesePortFrameRail';
    beam.position.set(0, y, 0);
    beam.castShadow = true;
    beam.receiveShadow = true;
    group.add(beam);
  });
  // Flanges stand slightly proud of the frame front/back.
  const flangeGeo = new THREE.BoxGeometry(BOARD_W + 0.16, 0.07, 0.64);
  [BOARD_Y1 - 0.035, BOARD_Y0 + 0.035].forEach(function (y) {
    const flange = new THREE.Mesh(flangeGeo, darkRustMat);
    flange.name = 'ChinesePortTrimFlange';
    flange.position.set(0, y, 0);
    flange.castShadow = true;
    flange.receiveShadow = true;
    group.add(flange);
  });
  const backing = new THREE.Mesh(new THREE.BoxGeometry(9.9, 2.98, 0.34), darkRustMat);
  backing.name = 'ChinesePortSignBacking';
  backing.position.set(0, BOARD_CY, 0);
  backing.castShadow = true;
  backing.receiveShadow = true;
  group.add(backing);

  const faceGeo = new THREE.PlaneGeometry(FACE_W, FACE_H);
  const faceFront = new THREE.Mesh(faceGeo, faceMat);
  faceFront.name = 'ChinesePortSignFaceFront';
  faceFront.position.set(0, BOARD_CY, FACE_Z);
  faceFront.receiveShadow = true;
  group.add(faceFront);
  const faceBack = new THREE.Mesh(faceGeo, faceMat);
  faceBack.name = 'ChinesePortSignFaceBack';
  faceBack.position.set(0, BOARD_CY, -FACE_Z);
  faceBack.rotation.y = Math.PI;
  faceBack.receiveShadow = true;
  group.add(faceBack);

  // Vertical edge bolts along both side frame faces.
  const boltGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.08, 6);
  const boltY = [6.55, 7.05, 7.55, 8.05, 8.55, 9.05];
  const boltMatrices = [];
  const bp = new THREE.Vector3(), bq = new THREE.Quaternion(), bs = new THREE.Vector3(1, 1, 1);
  bq.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI * 0.5);
  [-5.06, 5.06].forEach(function (x) {
    boltY.forEach(function (y) {
      [BOARD_D * 0.5 + 0.005, -BOARD_D * 0.5 - 0.005].forEach(function (z) {
        bp.set(x, y, z);
        boltMatrices.push(new THREE.Matrix4().compose(bp, bq, bs));
      });
    });
  });
  const boltMesh = new THREE.InstancedMesh(boltGeo, boltMat, boltMatrices.length);
  boltMesh.name = 'ChinesePortVerticalBolts';
  for (let i = 0; i < boltMatrices.length; i++) boltMesh.setMatrixAt(i, boltMatrices[i]);
  boltMesh.instanceMatrix.needsUpdate = true;
  boltMesh.castShadow = false;
  boltMesh.receiveShadow = true;
  group.add(boltMesh);

  /* ---------- gooseneck floodlights + spotlights + volumetric cones ---------- */
  const spotlights = [];
  const bulbs = [];
  const cones = [];
  HOOD_XS.forEach(function (hx, hi) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.16, 0.34), darkRustMat);
    bracket.name = 'ChinesePortFloodlightBracket';
    bracket.position.set(hx, BOARD_Y1 + 0.02, 0.0);
    bracket.castShadow = true;
    bracket.receiveShadow = true;
    group.add(bracket);

    const pipePts = [
      new THREE.Vector3(hx, BOARD_Y1 - 0.05, -0.06),
      new THREE.Vector3(hx, BOARD_Y1 + 0.38, -0.03),
      new THREE.Vector3(hx, BOARD_Y1 + 0.69, 0.22),
      new THREE.Vector3(hx, BOARD_Y1 + 0.76, 0.72),
      new THREE.Vector3(hx, BOARD_Y1 + 0.68, 1.03)
    ];
    for (let p = 0; p < pipePts.length - 1; p++) {
      makeCylinderSegment(group, pipePts[p], pipePts[p + 1], 0.075, darkRustMat,
        'ChinesePortGooseneckPipe');
    }
    const hood = new THREE.Mesh(
      new THREE.CylinderGeometry(0.135, 0.37, 0.34, 8, 1, true), hoodMat);
    hood.name = 'ChinesePortFloodlightHood';
    hood.position.set(hx, BOARD_Y1 + 0.59, 1.02);
    hood.rotation.x = 0.38;
    hood.castShadow = true;
    hood.receiveShadow = true;
    group.add(hood);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), bulbMat);
    bulb.name = 'ChinesePortFloodlightBulb';
    bulb.position.set(hx, BOARD_Y1 + 0.48, 0.98);
    group.add(bulb);
    bulbs.push(bulb);

    const light = new THREE.SpotLight(0xffdf9e, 0, 22, Math.PI / 4.4, 0.58, 1.4);
    light.name = 'ChinesePortFloodlight' + (hi === 0 ? 'Left' : 'Right');
    light.position.set(hx, BOARD_Y1 + 0.48, 0.98);
    light.castShadow = false;
    const target = new THREE.Object3D();
    target.name = 'ChinesePortFloodlightTarget' + (hi === 0 ? 'Left' : 'Right');
    target.position.set(hi === 0 ? -2.25 : 2.25, BOARD_CY, 0.24);
    group.add(target);
    light.target = target;
    light.visible = false;
    group.add(light);
    spotlights.push(light);

    const lampPos = light.position.clone();
    const targetPos = target.position.clone();
    const dirUp = lampPos.clone().sub(targetPos);
    const coneLen = dirUp.length();
    const coneGeo = new THREE.ConeGeometry(0.92, coneLen, 8, 1, true);
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.name = 'ChinesePortLightCone' + (hi === 0 ? 'Left' : 'Right');
    cone.position.copy(lampPos).add(targetPos).multiplyScalar(0.5);
    cone.quaternion.setFromUnitVectors(UP, dirUp.normalize());
    cone.visible = false;
    cone.renderOrder = 3;
    group.add(cone);
    cones.push(cone);
  });

  /* ---------- world-space AABB colliders for the two pole columns ---------- */
  const localColliders = [
    new THREE.Box3(
      new THREE.Vector3(-TOWER_X - 0.55, 0, TOWER_Z - 0.55),
      new THREE.Vector3(-TOWER_X + 0.55, 9.4, TOWER_Z + 0.55)),
    new THREE.Box3(
      new THREE.Vector3(TOWER_X - 0.55, 0, TOWER_Z - 0.55),
      new THREE.Vector3(TOWER_X + 0.55, 9.4, TOWER_Z + 0.55))
  ];
  const colliders = localColliders.map(function (b) { return b.clone(); });

  function updateColliders() {
    group.updateMatrixWorld(true);
    for (let i = 0; i < localColliders.length; i++) {
      colliders[i].copy(localColliders[i]).applyMatrix4(group.matrixWorld);
    }
    return colliders;
  }

  let nightMode = false;
  function setNightMode(isNight) {
    nightMode = !!isNight;
    for (let i = 0; i < spotlights.length; i++) {
      spotlights[i].intensity = nightMode ? 4.2 : 0;
      spotlights[i].visible = nightMode;
    }
    bulbMat.emissiveIntensity = nightMode ? 2.7 : 0;
    faceMat.emissiveIntensity = nightMode ? 0.48 : 0;
    for (let i = 0; i < cones.length; i++) cones[i].visible = nightMode;
    group.userData.isNight = nightMode;
  }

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
      if (Array.isArray(m)) m.forEach(function (mm) { matSet.add(mm); });
      else if (m) matSet.add(m);
      if (o.isLight && typeof o.dispose === 'function') o.dispose();
    });
    matSet.forEach(function (m) {
      if (m.map) texSet.add(m.map);
      if (m.emissiveMap) texSet.add(m.emissiveMap);
      m.dispose();
    });
    geoSet.forEach(function (g) { g.dispose(); });
    texSet.forEach(function (t) { if (t && t.dispose) t.dispose(); });
    if (group.parent) group.parent.remove(group);
  }

  // Optional placement convenience for standalone reuse.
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

  group.userData.chinesePortSign = true;
  group.userData.isNight = false;
  group.userData.setNightMode = setNightMode;
  group.userData.updateColliders = updateColliders;
  group.userData.dispose = dispose;

  setNightMode(opts.isNight === true);
  updateColliders();

  return {
    group: group,
    colliders: colliders,
    updateColliders: updateColliders,
    setNightMode: setNightMode,
    dispose: dispose
  };
}

export default createChinesePortSignPSX;
