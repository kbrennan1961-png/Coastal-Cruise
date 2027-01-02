/* Coastal Cruise - additive low-poly PSX environmental detail & polish pass.
 *
 * Adds dense instanced street furniture, utility lines, streetlamps with baked
 * dusk glow, ground/wear decals, rooftop animations, roadside signage, marine
 * clutter, and static/emissive vehicle details without moving or rebuilding any
 * existing buildings, terrain, road splines, colliders, NPCs or vehicles.
 * Repeated props use InstancedMesh; wires/decals/signs/small parts are merged.
 * All animation is transform/material-uniform driven (no dynamic lights, no
 * CPU particle emitters).
 */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE) return;
  const C = CC.C || { SEA_LEVEL: 0 };

  /* ---------- deterministic local PRNG (never touches world rng) ---------- */
  function mulberry(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    let h = 2166136261;
    s = String(s == null ? '' : s);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  const _now = (typeof performance !== 'undefined' && performance.now)
    ? function () { return performance.now(); } : function () { return Date.now(); };

  const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
  const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m4 = new THREE.Matrix4();
  const _m4b = new THREE.Matrix4(), _one = new THREE.Vector3(1, 1, 1);
  const _col = new THREE.Color();
  const _smp = {};
  // Shared layout constants for the boardwalk / pier deck props. Boardwalk
  // planks and pier planks are built from CC.heightAt() samples; using the
  // same analytic reference here keeps added props flush with their tops.
  const BOARDWALK_LAMP_Z = [-336, -314, -292, -271, -231, -210];
  const BOARDWALK_LIFE_RING_Z = [-327, -303, -281, -220, -203];
  const PIER_DECK_TOP = 1.475;

  /* ---------- bounded occupancy grid (existing + added props) ---------- */
  function Occupancy() { this.cells = new Map(); this.cell = 8; }
  Occupancy.prototype.add = function (x, z, r, type) {
    if (!isFinite(x) || !isFinite(z)) return;
    r = Math.max(0.2, r || 0.5);
    const c = this.cell, pad = r + 3.0;
    const x0 = Math.floor((x - pad) / c), x1 = Math.floor((x + pad) / c);
    const z0 = Math.floor((z - pad) / c), z1 = Math.floor((z + pad) / c);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const k = ix + '|' + iz;
        let arr = this.cells.get(k);
        if (!arr) { arr = []; this.cells.set(k, arr); }
        arr.push({ x: x, z: z, r: r, type: type || '' });
      }
    }
  };
  Occupancy.prototype.blocked = function (x, z, r, opt) {
    const c = this.cell;
    const arr = this.cells.get(Math.floor(x / c) + '|' + Math.floor(z / c));
    if (!arr) return false;
    const ignore = opt && opt.ignoreTypes;
    for (let i = 0; i < arr.length; i++) {
      const o = arr[i];
      if (ignore && o.type && ignore[o.type]) continue;
      const dx = x - o.x, dz = z - o.z, rr = r + o.r;
      if (dx * dx + dz * dz < rr * rr) return true;
    }
    return false;
  };

  /* ---------- merged vertex-color geometry builder ---------- */
  function GeoBuilder() { this.pos = []; this.norm = []; this.uv = []; this.col = []; }
  GeoBuilder.prototype.addGeometry = function (geo, colorHex) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    _col.set(colorHex == null ? 0xffffff : colorHex);
    const r = _col.r, gg = _col.g, b = _col.b;
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      if (n) this.norm.push(n.getX(i), n.getY(i), n.getZ(i)); else this.norm.push(0, 1, 0);
      if (u) this.uv.push(u.getX(i), u.getY(i)); else this.uv.push(0, 0);
      this.col.push(r, gg, b);
    }
    if (g !== geo) g.dispose();
  };
  GeoBuilder.prototype.addGeometryMatrix = function (geo, colorHex, matrix) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (matrix) g.applyMatrix4(matrix);
    this.addGeometry(g, colorHex);
    if (g !== geo) g.dispose();
  };
  function _xformGeo(g, x, y, z, rx, ry, rz, sx, sy, sz) {
    if (rx || ry || rz || x || y || z || sx != null) {
      _e.set(rx || 0, ry || 0, rz || 0); _q.setFromEuler(_e);
      _m4.compose(_v1.set(x || 0, y || 0, z || 0), _q,
        _v2.set(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz));
      g.applyMatrix4(_m4);
    }
  }
  GeoBuilder.prototype.addBox = function (color, w, h, d, x, y, z, rx, ry, rz) {
    const g = new THREE.BoxGeometry(w, h, d);
    _xformGeo(g, x, y, z, rx, ry, rz); this.addGeometry(g, color); g.dispose();
  };
  GeoBuilder.prototype.addCyl = function (color, rt, rb, h, seg, x, y, z, rx, ry, rz) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg || 8);
    _xformGeo(g, x, y, z, rx, ry, rz); this.addGeometry(g, color); g.dispose();
  };
  GeoBuilder.prototype.addSphere = function (color, r, ws, hs, x, y, z, sx, sy, sz) {
    const g = new THREE.SphereGeometry(r, ws || 8, hs || 6);
    _xformGeo(g, x, y, z, 0, 0, 0, sx, sy, sz); this.addGeometry(g, color); g.dispose();
  };
  GeoBuilder.prototype.addIco = function (color, r, detail, x, y, z, sx, sy, sz, ry) {
    const g = new THREE.IcosahedronGeometry(r, detail || 0);
    _xformGeo(g, x, y, z, 0, ry || 0, 0, sx, sy, sz); this.addGeometry(g, color); g.dispose();
  };
  GeoBuilder.prototype.addTorus = function (color, R, tube, radSeg, tubSeg, arc, x, y, z, rx, ry, rz) {
    const g = new THREE.TorusGeometry(R, tube, radSeg || 5, tubSeg || 8, arc == null ? Math.PI * 2 : arc);
    _xformGeo(g, x, y, z, rx, ry, rz); this.addGeometry(g, color); g.dispose();
  };
  GeoBuilder.prototype.build = function () {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.computeBoundingSphere();
    return geo;
  };

  /* ---------- merged textured-quad builder (signs/decals/billboards/neon) ---------- */
  function TexBuilder(withColor, withPhase) {
    this.pos = []; this.norm = []; this.uv = []; this.phase = [];
    this.col = withColor ? [] : null;
    this.withPhase = !!withPhase;
  }
  TexBuilder.prototype.addQuad = function (a, b, c, d, ua, ub, uc, ud, phase, tint) {
    const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
    const e2x = d[0] - a[0], e2y = d[1] - a[1], e2z = d[2] - a[2];
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    const tr = tint == null ? 1 : tint;
    const pts = [a, b, c, a, c, d], uvs = [ua, ub, uc, ua, uc, ud];
    for (let i = 0; i < 6; i++) {
      const p = pts[i];
      this.pos.push(p[0], p[1], p[2]);
      this.norm.push(nx, ny, nz);
      this.uv.push(uvs[i][0], uvs[i][1]);
      if (this.col) this.col.push(tr, tr, tr);
      if (this.withPhase) this.phase.push(phase == null ? 0 : phase);
    }
  };
  TexBuilder.prototype.build = function () {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.col) geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (this.withPhase) geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(this.phase, 1));
    geo.computeBoundingSphere();
    return geo;
  };
  function addBillboardQuad(tb, cx, cy, cz, ry, w, h, cell, phase, tint) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const rx = c, rz = -s;
    const bx = cx - rx * w * 0.5, bz = cz - rz * w * 0.5;
    const tx = bx + rx * w, tz = bz + rz * w;
    const y0 = cy - h * 0.5, y1 = cy + h * 0.5;
    tb.addQuad(
      [bx, y0, bz], [tx, y0, tz], [tx, y1, tz], [bx, y1, bz],
      [cell.u0, cell.v0], [cell.u1, cell.v0], [cell.u1, cell.v1], [cell.u0, cell.v1],
      phase, tint);
  }
  function uvCell(cols, rows, idx) {
    const col = idx % cols, row = Math.floor(idx / cols);
    return { u0: col / cols, u1: (col + 1) / cols, v0: 1 - (row + 1) / rows, v1: 1 - row / rows };
  }

  /* ---------- state ---------- */
  const state = {
    built: false, building: false, scene: null, opts: null, ctx: null,
    textures: null, mats: null, occupancy: null,
    vehicleMeshes: null, vehicles: [], vehicleHook: false,
    anim: null, stats: null
  };

  /* ---------- textures ---------- */
  // Fast canvas-native ordered dither: a cached 4x4 alpha tile is composited
  // with source-atop so transparent atlas cells stay transparent. (Pixel
  // readback via getImageData/putImageData is notoriously slow on some
  // software canvas backends and stalls the time-sliced startup.)
  const _ditherTiles = {};
  function ditherTile(amount) {
    const key = String(amount);
    if (_ditherTiles[key]) return _ditherTiles[key];
    const B = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
    const tile = document.createElement('canvas');
    tile.width = 4; tile.height = 4;
    const tg = tile.getContext('2d');
    const alpha = clamp(amount / 180, 0.01, 0.2).toFixed(3);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const v = (B[y][x] + 0.5) / 16;
        tg.fillStyle = v < 0.5 ? 'rgba(0,0,0,' + alpha + ')' : 'rgba(255,255,255,' + alpha + ')';
        tg.fillRect(x, y, 1, 1);
      }
    }
    _ditherTiles[key] = tile;
    return tile;
  }
  function applyBayer(g, w, h, amount) {
    if (!amount) return;
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = g.createPattern(ditherTile(amount), 'repeat');
    g.fillRect(0, 0, w, h);
    g.restore();
  }
  function commitTexture(key, canvas, g, w, h, opts) {
    opts = opts || {};
    if (opts.dither) applyBayer(g, w, h, opts.dither);
    const tex = new THREE.CanvasTexture(canvas);
    tex.name = 'psxDetail:' + key;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = opts.noColorSpace ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    state.textures[key] = tex;
    return tex;
  }
  function scheduleTexture(add, key, w, h, paint, opts) {
    add('texture:' + key, function () {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      paint(g, w, h);
      commitTexture(key, c, g, w, h, opts);
    });
  }
  // Paint an atlas in small batches of cells, one task per batch, so even
  // text-heavy atlases stay inside the ~8-12 ms startup time slice.
  function scheduleAtlas(add, key, w, h, cols, rows, cells, opts, perTask) {
    const step = perTask || 4;
    let job = null;
    for (let start = 0; start < cells.length; start += step) {
      const end = Math.min(cells.length, start + step);
      add('texture:' + key + ':' + start, function () {
        if (!job) {
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          const g = c.getContext('2d');
          g.clearRect(0, 0, w, h);
          job = { canvas: c, g: g };
        }
        for (let i = start; i < end; i++) {
          if (!cells[i]) continue;
          wrappedCells(job.g, cols, rows, i, cells[i]);
        }
      });
    }
    add('texture:' + key + ':commit', function () {
      if (!job) return;
      const tex = commitTexture(key, job.canvas, job.g, w, h, opts);
      job = null;
      return tex;
    });
  }
  function fitPixelText(g, text, maxW, startSize, family, weight) {
    // Fast monospace estimate: avoids dozens of measureText() calls per atlas
    // cell (software canvas text measurement is a measurable startup cost).
    const chars = Math.max(1, String(text).length);
    let size = Math.min(startSize, Math.floor(maxW / (chars * 0.6)));
    if (size < 6) size = 6;
    g.font = (weight || 'bold') + ' ' + size + 'px ' + (family || '"Courier New", monospace');
    return size;
  }
  function wrappedCells(g, cols, rows, idx, fn) {
    const cw = g.canvas.width / cols, ch = g.canvas.height / rows;
    const col = idx % cols, row = Math.floor(idx / cols);
    const ox = col * cw, oy = row * ch;
    g.save();
    g.beginPath(); g.rect(ox, oy, cw, ch); g.clip();
    g.translate(ox, oy);
    fn(g, cw, ch);
    g.restore();
  }

  function registerTextures(add) {
    const tex = state.textures;
    // 128x128 ground decal atlas (4x4 cells of 32px)
    {
      const decalCells = [];
      const r = mulberry(0xdecaf1);
      decalCells[0] = function (c, cw, ch) {
        for (let i = 0; i < 95; i++) {
          const x = (r() * cw) | 0, y = (r() * ch) | 0;
          const dx = (x - cw / 2) / (cw * 0.5), dy = (y - ch / 2) / (ch * 0.5);
          if (dx * dx + dy * dy > 1.05 + r() * 0.3) continue;
          const t = 66 + ((r() * 62) | 0);
          c.fillStyle = 'rgba(' + t + ',' + (t - 14) + ',' + (t - 28) + ',' + (0.35 + r() * 0.45) + ')';
          c.fillRect(x, y, 1 + ((r() * 3) | 0), 1 + ((r() * 2) | 0));
        }
        for (let i = 0; i < 14; i++) {
          c.fillStyle = r() < 0.5 ? 'rgba(52,48,40,0.55)' : 'rgba(155,145,122,0.42)';
          c.fillRect(4 + ((r() * (cw - 8)) | 0), 4 + ((r() * (ch - 8)) | 0), 2, 2);
        }
      };
      decalCells[1] = function (c, cw, ch) {
        for (let i = 0; i < 120; i++) {
          const x = (r() * cw) | 0, y = (r() * ch) | 0;
          const dx = (x - cw / 2) / (cw * 0.5), dy = (y - ch / 2) / (ch * 0.45);
          if (dx * dx + dy * dy > 1.0 + r() * 0.25) continue;
          const t = 152 + ((r() * 52) | 0);
          c.fillStyle = 'rgba(' + t + ',' + (t - 18) + ',' + (t - 64) + ',' + (0.34 + r() * 0.42) + ')';
          c.fillRect(x, y, 1 + ((r() * 3) | 0), 1 + ((r() * 2) | 0));
        }
      };
      decalCells[2] = function (c, cw, ch) {
        c.fillStyle = 'rgba(68,72,46,0.5)'; c.fillRect(11, 27, 10, 3);
        const blades = [[15, 24, 8, 13, '#3b6334'], [17, 23, 13, 9, '#4e7a3a'], [16, 24, 18, 8, '#416b36'],
          [18, 24, 23, 12, '#5b8541'], [14, 26, 26, 17, '#3a5c32'], [12, 26, 5, 19, '#4b7039'],
          [13, 20, 11, 6, '#6b7a40'], [19, 22, 21, 6, '#385c30'], [16, 21, 16, 4, '#557b3e']];
        blades.forEach(function (b) {
          c.strokeStyle = b[4]; c.lineWidth = 1.5;
          c.beginPath(); c.moveTo(b[0], b[1]); c.lineTo(b[2], b[3]); c.stroke();
        });
        c.fillStyle = '#587f41'; c.fillRect(15, 22, 2, 6); c.fillRect(11, 18, 2, 4); c.fillRect(20, 19, 2, 5);
        c.fillStyle = '#7a8848'; c.fillRect(13, 15, 1, 3); c.fillRect(22, 14, 1, 3);
      };
      decalCells[3] = function (c, cw, ch) {
        c.fillStyle = 'rgba(16,19,24,0.88)';
        c.beginPath(); c.ellipse(16, 16, 13, 8.5, 0.2, 0, Math.PI * 2); c.fill();
        c.fillStyle = 'rgba(8,10,14,0.65)';
        c.beginPath(); c.ellipse(15, 17, 8, 4, -0.2, 0, Math.PI * 2); c.fill();
        const cols = ['rgba(73,146,177,0.55)', 'rgba(186,86,168,0.48)', 'rgba(226,198,93,0.36)', 'rgba(124,220,196,0.4)'];
        for (let i = 0; i < 18; i++) {
          c.fillStyle = cols[i % cols.length];
          c.fillRect(7 + ((r() * 18) | 0), 11 + ((r() * 10) | 0), 2 + ((r() * 2) | 0), 1);
        }
      };
      decalCells[4] = function (c, cw, ch) {
        c.fillStyle = '#383d3e'; c.beginPath(); c.arc(16, 16, 14, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#5b6262'; c.lineWidth = 2; c.beginPath(); c.arc(16, 16, 12, 0, Math.PI * 2); c.stroke();
        c.strokeStyle = '#232829'; c.lineWidth = 1;
        for (let i = 7; i <= 25; i += 6) { c.beginPath(); c.moveTo(6, i); c.lineTo(26, i); c.stroke(); }
        for (let i = 7; i <= 25; i += 6) { c.beginPath(); c.moveTo(i, 6); c.lineTo(i, 26); c.stroke(); }
        c.fillStyle = '#6d7473';
        [[16, 4], [16, 28], [4, 16], [28, 16]].forEach(function (p) { c.fillRect(p[0] - 1, p[1] - 1, 3, 3); });
      };
      decalCells[5] = function (c, cw, ch) {
        c.fillStyle = '#202526'; c.fillRect(6, 4, 20, 24);
        c.fillStyle = '#555c5c'; c.fillRect(8, 6, 16, 20);
        c.fillStyle = '#191d1e'; for (let x = 9; x < 24; x += 4) c.fillRect(x, 6, 2, 20);
        c.fillStyle = '#404748'; c.fillRect(8, 6, 16, 2); c.fillRect(8, 24, 16, 2);
      };
      decalCells[6] = function (c, cw, ch) {
        c.strokeStyle = 'rgba(18,20,21,0.9)'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(17, 1); c.lineTo(14, 6); c.lineTo(18, 11); c.lineTo(13, 17);
        c.lineTo(17, 22); c.lineTo(14, 27); c.lineTo(16, 31); c.stroke();
        c.lineWidth = 1;
        c.beginPath(); c.moveTo(14, 6); c.lineTo(21, 9); c.moveTo(13, 17); c.lineTo(7, 20);
        c.moveTo(17, 22); c.lineTo(24, 26); c.stroke();
      };
      decalCells[7] = function (c, cw, ch) {
        [10, 21].forEach(function (x) {
          for (let wdt = 0; wdt < 4; wdt++) {
            c.fillStyle = 'rgba(13,15,16,' + (0.42 - wdt * 0.09) + ')';
            c.fillRect(x - 2 + wdt, 2, 1, 28); c.fillRect(x + 2 - wdt, 2, 1, 28);
          }
          c.fillStyle = 'rgba(13,15,16,0.42)'; c.fillRect(x - 1, 2, 2, 28);
          for (let k = 0; k < 5; k++) c.clearRect(x - 2 + ((r() * 2) | 0), 3 + ((r() * 25) | 0), 2, 1);
        });
      };
      decalCells[8] = function (c, cw, ch) {
        c.fillStyle = 'rgba(232,232,223,0.94)'; c.fillRect(2, 2, 28, 28);
        c.fillStyle = 'rgba(186,186,176,0.5)';
        for (let i = 0; i < 28; i += 4) c.fillRect(2, 2 + i + ((r() * 2) | 0), 28, 1);
        for (let i = 0; i < 18; i++) c.clearRect(2 + ((r() * 26) | 0), 2 + ((r() * 26) | 0), 1 + ((r() * 3) | 0), 1 + ((r() * 2) | 0));
        c.fillStyle = 'rgba(80,78,70,0.3)';
        for (let i = 0; i < 32; i++) c.fillRect(2 + ((r() * 27) | 0), 2 + ((r() * 27) | 0), 1, 1);
      };
      decalCells[9] = function (c, cw, ch) {
        for (let i = 0; i < 145; i++) {
          const x = (r() * cw) | 0, y = (r() * ch) | 0;
          const ly = (y - ch * 0.55) / (ch * 0.45);
          if (Math.abs(ly) > 1.0 + r() * 0.2) continue;
          c.fillStyle = 'rgba(' + (48 + ((r() * 24) | 0)) + ',' + (52 + ((r() * 24) | 0)) + ',' + (50 + ((r() * 24) | 0)) + ',' + (0.35 + r() * 0.4) + ')';
          c.fillRect(x, y, 1 + ((r() * 3) | 0), 1);
        }
        c.fillStyle = 'rgba(202,214,207,0.45)';
        for (let i = 0; i < 10; i++) c.fillRect((r() * cw) | 0, 18 + ((r() * 10) | 0), 2 + ((r() * 4) | 0), 1);
      };
      decalCells[10] = function (c, cw, ch) {
        for (let i = 0; i < 90; i++) {
          const v = 49 + ((r() * 38) | 0);
          c.fillStyle = 'rgba(' + v + ',' + (v + 4) + ',' + (v - 2) + ',' + (0.28 + r() * 0.34) + ')';
          c.fillRect((r() * cw) | 0, 5 + ((r() * 22) | 0), 1 + ((r() * 5) | 0), 1 + ((r() * 2) | 0));
        }
      };
      decalCells[11] = function (c, cw, ch) {
        const scraps = [['#e3dfd0', 6, 8, 5, 4], ['#d8d3bd', 19, 15, 6, 3], ['#b75a45', 10, 22, 4, 3], ['#e9e3d0', 20, 6, 3, 5], ['#6e8ca0', 22, 24, 5, 3], ['#c9a24a', 6, 17, 4, 2]];
        scraps.forEach(function (s) { c.fillStyle = s[0]; c.fillRect(s[1], s[2], s[3], s[4]); });
        c.fillStyle = 'rgba(50,50,46,0.35)'; c.fillRect(7, 9, 2, 1); c.fillRect(21, 16, 2, 1); c.fillRect(23, 25, 2, 1);
      };
      decalCells[12] = function (c, cw, ch) {
        for (let i = 0; i < 100; i++) {
          const x = 5 + ((r() * 22) | 0), y = 4 + ((r() * 24) | 0);
          const dx = (x - 16) / 12, dy = (y - 16) / 13;
          if (dx * dx + dy * dy > 1) continue;
          c.fillStyle = 'rgba(' + (115 + ((r() * 60) | 0)) + ',' + (56 + ((r() * 35) | 0)) + ',' + (24 + ((r() * 22) | 0)) + ',' + (0.26 + r() * 0.4) + ')';
          c.fillRect(x, y, 1 + ((r() * 2) | 0), 2 + ((r() * 4) | 0));
        }
      };
      decalCells[13] = function (c, cw, ch) {
        const cols = ['#8f5b2e', '#b37634', '#c89a47', '#6c4e2c', '#a3452c', '#7c7f3a'];
        for (let i = 0; i < 42; i++) {
          c.fillStyle = cols[i % cols.length];
          c.fillRect(4 + ((r() * 24) | 0), 4 + ((r() * 24) | 0), 1 + ((r() * 3) | 0), 1 + ((r() * 2) | 0));
        }
      };
      decalCells[14] = function (c, cw, ch) {
        c.strokeStyle = 'rgba(74,76,73,0.75)'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(2, 16); c.lineTo(11, 14); c.lineTo(17, 18); c.lineTo(30, 15); c.stroke();
        c.strokeStyle = 'rgba(170,170,160,0.35)'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(2, 18); c.lineTo(11, 16); c.lineTo(17, 20); c.lineTo(30, 17); c.stroke();
      };
      decalCells[15] = function (c, cw, ch) {
        for (let i = 0; i < 100; i++) {
          const x = (r() * cw) | 0, y = (r() * ch) | 0;
          const dx = (x - 16) / 14, dy = (y - 16) / 10;
          if (dx * dx + dy * dy > 1) continue;
          c.fillStyle = 'rgba(24,29,30,' + (0.18 + r() * 0.26) + ')';
          c.fillRect(x, y, 1 + ((r() * 4) | 0), 1 + ((r() * 2) | 0));
        }
      };
      scheduleAtlas(add, 'decalAtlas', 128, 128, 4, 4, decalCells, { dither: 7 }, 8);
    }

    // 128x128 billboard ads (2x2 cells of 64px)
    {
      const billboardCells = [];
      billboardCells[0] = function (c, w, h) {
        const gr = c.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#2e466d'); gr.addColorStop(0.46, '#d26a58');
        gr.addColorStop(0.7, '#f2b266'); gr.addColorStop(1, '#3a6470');
        c.fillStyle = gr; c.fillRect(0, 0, w, h);
        c.fillStyle = '#ffe0a0'; c.beginPath(); c.arc(45, 31, 11, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#f3d39a'; c.fillRect(0, 31, w, 2);
        for (let y = 37; y < 56; y += 5) { c.fillStyle = 'rgba(52,98,112,0.55)'; c.fillRect(0, y, w, 2); }
        c.fillStyle = '#34202a'; c.fillRect(3, 3, w - 6, 17);
        c.strokeStyle = '#ffe6b0'; c.lineWidth = 2; c.strokeRect(3, 3, w - 6, 17);
        c.fillStyle = '#ffe8b4'; c.textAlign = 'center'; c.textBaseline = 'middle';
        fitPixelText(c, 'SUNSET MOTEL', w - 12, 11); c.fillText('SUNSET MOTEL', w / 2, 12);
        c.fillStyle = '#312830'; c.fillRect(6, 46, w - 12, 13);
        c.fillStyle = '#ffd166'; fitPixelText(c, 'VACANCY / POOL', w - 20, 9); c.fillText('VACANCY / POOL', w / 2, 53);
      };
      billboardCells[1] = function (c, w, h) {
        c.fillStyle = '#1c5b70'; c.fillRect(0, 0, w, h);
        c.fillStyle = '#2c7f91'; c.fillRect(0, 0, w, 25);
        c.fillStyle = '#f0d58a'; c.fillRect(5, 26, 17, 7); c.fillRect(9, 24, 9, 11);
        c.fillStyle = '#e8f3ec'; c.fillRect(22, 27, 7, 5);
        c.fillStyle = '#f5e7b0'; c.fillRect(8, 28, 2, 2); c.fillRect(11, 29, 2, 2); c.fillRect(14, 28, 2, 2);
        c.fillStyle = '#b5813f'; c.fillRect(39, 10, 3, 34);
        c.fillStyle = '#e8eef0'; c.fillRect(42, 12, 12, 1); c.fillRect(54, 12, 1, 13);
        c.fillStyle = '#e2a74a'; c.fillRect(51, 24, 5, 5);
        c.fillStyle = '#f8f0d8'; c.textAlign = 'center'; c.textBaseline = 'middle';
        fitPixelText(c, 'HARBOR BAIT', w - 10, 12); c.fillText('HARBOR BAIT', w / 2, 40);
        c.fillStyle = '#ffd166'; fitPixelText(c, 'FRESH BAIT & TACKLE', w - 12, 8); c.fillText('FRESH BAIT & TACKLE', w / 2, 52);
        c.strokeStyle = '#e8d9a8'; c.lineWidth = 2; c.strokeRect(2, 2, w - 4, h - 4);
      };
      billboardCells[2] = function (c, w, h) {
        c.fillStyle = '#a62f31'; c.fillRect(0, 0, w, h);
        c.fillStyle = '#c84935'; c.fillRect(0, 0, w, 32);
        c.fillStyle = '#f3c852'; c.fillRect(0, 3, w, 3); c.fillRect(0, h - 6, w, 3);
        c.fillStyle = '#e3e9dd'; c.fillRect(7, 10, 12, 22); c.fillStyle = '#d04a3f'; c.fillRect(7, 16, 12, 6);
        c.fillStyle = '#b9d2d8'; c.fillRect(12, 30, 2, 6);
        c.fillStyle = '#f6e9c4'; c.fillRect(31, 11, 12, 21); c.fillStyle = '#5ea0b9'; c.fillRect(31, 17, 12, 6);
        c.fillStyle = '#f3c852'; c.fillRect(50, 8, 5, 25);
        c.fillStyle = '#fff1c9'; c.textAlign = 'center'; c.textBaseline = 'middle';
        fitPixelText(c, 'ICE COLD', w - 12, 14); c.fillText('ICE COLD', w / 2, 39);
        fitPixelText(c, 'SURF CLUB', w - 12, 11); c.fillText('SURF CLUB', w / 2, 51);
      };
      billboardCells[3] = function (c, w, h) {
        c.fillStyle = '#1e5f52'; c.fillRect(0, 0, w, h);
        c.fillStyle = '#2e8a79'; c.fillRect(0, 0, w, 30);
        c.fillStyle = '#f1df9f'; c.beginPath(); c.arc(46, 13, 8, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#b46a3d'; c.fillRect(13, 24, 3, 20);
        c.fillStyle = '#2c6a44'; c.fillRect(8, 22, 15, 4); c.fillRect(5, 18, 13, 4); c.fillRect(15, 18, 14, 4);
        c.fillStyle = '#e8f4ec'; c.textAlign = 'center'; c.textBaseline = 'middle';
        fitPixelText(c, 'PALM SURF CO.', w - 10, 11); c.fillText('PALM SURF CO.', w / 2, 39);
        c.fillStyle = '#ffd166'; fitPixelText(c, 'BOARDS & BEACH GEAR', w - 12, 7); c.fillText('BOARDS & BEACH GEAR', w / 2, 52);
        c.fillStyle = '#e9e3c8'; for (let x = 4; x < w; x += 8) c.fillRect(x, 5, 4, 1);
      };
      scheduleAtlas(add, 'billboardAtlas', 128, 128, 2, 2, billboardCells, { dither: 8 }, 2);
    }

    // 128x128 road sign atlas (2 cols x 4 rows, cells 64x32)
    scheduleTexture(add, 'signAtlas', 128, 128, function (g) {
      g.clearRect(0, 0, 128, 128);
      [0, 1].forEach(function (idx) {
        wrappedCells(g, 2, 4, idx, function (c, w, h) {
          c.fillStyle = '#f2f2e8'; c.fillRect(3, 2, w - 6, h - 4);
          c.strokeStyle = '#202426'; c.lineWidth = 2; c.strokeRect(5, 4, w - 10, h - 8);
          c.fillStyle = '#1d2123'; c.textAlign = 'center'; c.textBaseline = 'middle';
          fitPixelText(c, 'SPEED LIMIT', w - 14, 8); c.fillText('SPEED LIMIT', w / 2, 9);
          fitPixelText(c, idx ? '45' : '35', 26, 16); c.fillText(idx ? '45' : '35', w / 2, 21);
        });
      });
      [true, false].forEach(function (left, i) {
        wrappedCells(g, 2, 4, 2 + i, function (c, w, h) {
          const cx = w / 2, cy = h / 2;
          c.beginPath(); c.moveTo(cx, 2); c.lineTo(cx + 15, cy); c.lineTo(cx, h - 2); c.lineTo(cx - 15, cy); c.closePath();
          c.fillStyle = '#e8c43b'; c.fill(); c.strokeStyle = '#1f2224'; c.lineWidth = 2; c.stroke();
          c.strokeStyle = '#1d2022'; c.lineWidth = 3; c.beginPath();
          if (left) { c.moveTo(cx + 3, cy + 8); c.lineTo(cx + 3, cy - 2); c.lineTo(cx - 4, cy - 6); }
          else { c.moveTo(cx - 3, cy + 8); c.lineTo(cx - 3, cy - 2); c.lineTo(cx + 4, cy - 6); }
          c.stroke();
          c.fillStyle = '#1d2022';
          if (left) { c.beginPath(); c.moveTo(cx - 9, cy - 8); c.lineTo(cx - 2, cy - 9); c.lineTo(cx - 4, cy - 2); c.fill(); }
          else { c.beginPath(); c.moveTo(cx + 9, cy - 8); c.lineTo(cx + 2, cy - 9); c.lineTo(cx + 4, cy - 2); c.fill(); }
        });
      });
      wrappedCells(g, 2, 4, 4, function (c, w, h) {
        c.fillStyle = '#2f6b4c';
        c.beginPath(); c.moveTo(20, 2); c.lineTo(44, 2); c.lineTo(48, 12); c.lineTo(44, 30); c.lineTo(20, 30); c.lineTo(16, 12); c.closePath(); c.fill();
        c.strokeStyle = '#f1ecdc'; c.lineWidth = 2; c.stroke();
        c.fillStyle = '#f5f0df'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = 'bold 7px "Courier New", monospace'; c.fillText('COAST', 32, 10);
        c.font = 'bold 12px "Courier New", monospace'; c.fillText('7', 32, 21);
      });
      wrappedCells(g, 2, 4, 5, function (c, w, h) {
        c.fillStyle = '#1c5f68'; c.fillRect(3, 2, w - 6, h - 4);
        c.strokeStyle = '#f0ead6'; c.lineWidth = 2; c.strokeRect(4, 3, w - 8, h - 6);
        c.fillStyle = '#f4f0dc';
        c.beginPath(); c.moveTo(12, 16); c.lineTo(22, 10); c.lineTo(22, 14); c.lineTo(30, 14); c.lineTo(30, 18); c.lineTo(22, 18); c.lineTo(22, 22); c.fill();
        c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = 'bold 8px "Courier New", monospace'; c.fillText('BOARDWALK', 33, 17);
      });
      wrappedCells(g, 2, 4, 6, function (c, w, h) {
        c.fillStyle = '#22577a'; c.fillRect(3, 2, w - 6, h - 4);
        c.strokeStyle = '#eef4f0'; c.lineWidth = 2; c.strokeRect(4, 3, w - 8, h - 6);
        c.fillStyle = '#f4f0dc';
        c.beginPath(); c.moveTo(52, 16); c.lineTo(42, 10); c.lineTo(42, 14); c.lineTo(34, 14); c.lineTo(34, 18); c.lineTo(42, 18); c.lineTo(42, 22); c.fill();
        c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = 'bold 10px "Courier New", monospace'; c.fillText('MARINA', 7, 17);
      });
      wrappedCells(g, 2, 4, 7, function (c, w, h) {
        c.fillStyle = '#f0e1b4'; c.fillRect(3, 2, w - 6, h - 4);
        c.strokeStyle = '#63381f'; c.lineWidth = 2; c.strokeRect(4, 3, w - 8, h - 6);
        c.fillStyle = '#5b2e19'; c.textAlign = 'left'; c.textBaseline = 'middle';
        c.font = 'bold 10px "Courier New", monospace'; c.fillText('BAIT', 8, 16);
        c.fillRect(41, 15, 11, 4); c.fillRect(49, 12, 5, 10);
        c.beginPath(); c.moveTo(41, 17); c.lineTo(35, 12); c.lineTo(35, 22); c.fill();
      });
    }, { dither: 6 });

    // 128x128 neon sign atlas (2x2 cells, transparent background)
    {
      const defs = [
        ['OPEN', '#ff5fb0', '#62dcff', 'star'], ['MOTEL', '#ff6b62', '#ffd166', 'arrow'],
        ['BAIT', '#ffe066', '#4be0d0', 'fish'], ['SURF', '#5fe6ff', '#ffe066', 'star']
      ];
      const neonCells = defs.map(function (d) {
        return function (c, w, h) {
          const label = d[0], primary = d[1], secondary = d[2], icon = d[3];
          c.textAlign = 'center'; c.textBaseline = 'middle';
          const size = fitPixelText(c, label, w - 12, label.length > 4 ? 23 : 29);
          c.lineJoin = 'round';
          c.strokeStyle = secondary; c.lineWidth = 5; c.strokeText(label, w / 2, h * 0.42);
          c.strokeStyle = primary; c.lineWidth = 2.5; c.strokeText(label, w / 2, h * 0.42);
          c.fillStyle = '#fff6e8'; c.font = 'bold ' + size + 'px "Courier New", monospace';
          c.fillText(label, w / 2, h * 0.42);
          c.strokeStyle = secondary; c.lineWidth = 3; c.strokeRect(4, 4, w - 8, h - 8);
          c.fillStyle = primary;
          if (icon === 'arrow') {
            c.beginPath(); c.moveTo(8, 51); c.lineTo(20, 45); c.lineTo(20, 49); c.lineTo(34, 49);
            c.lineTo(34, 53); c.lineTo(20, 53); c.lineTo(20, 57); c.fill();
          } else if (icon === 'fish') {
            c.fillRect(48, 45, 11, 7); c.fillRect(58, 46, 5, 5);
            c.fillStyle = secondary; c.fillRect(49, 47, 2, 2);
          } else {
            for (let i = 0; i < 5; i++) c.fillRect(10 + i * 10, 48, 5, 2);
          }
        };
      });
      scheduleAtlas(add, 'neonAtlas', 128, 128, 2, 2, neonCells, { dither: 0, noColorSpace: true }, 1);
    }

    scheduleTexture(add, 'sandwichTex', 64, 64, function (g) {
      g.fillStyle = '#463426'; g.fillRect(0, 0, 64, 64);
      g.fillStyle = '#20463e'; g.fillRect(5, 5, 54, 54);
      g.strokeStyle = '#e7dfc8'; g.lineWidth = 2; g.strokeRect(5, 5, 54, 54);
      g.fillStyle = '#ff5b72'; g.fillRect(9, 10, 46, 2); g.fillRect(9, 52, 46, 2);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#f5f0dc'; fitPixelText(g, 'OPEN', 44, 22); g.fillText('OPEN', 32, 25);
      g.fillStyle = '#ffd166'; fitPixelText(g, 'COLD DRINKS', 48, 10); g.fillText('COLD DRINKS', 32, 42);
      g.fillStyle = '#8ee0d1'; fitPixelText(g, 'FRESH DAILY', 46, 8); g.fillText('FRESH DAILY', 32, 50);
    }, { dither: 8 });

    scheduleTexture(add, 'plateTex', 64, 32, function (g) {
      g.fillStyle = '#e9e5cf'; g.fillRect(0, 0, 64, 32);
      g.fillStyle = '#2f5177'; g.fillRect(0, 0, 64, 9);
      g.fillStyle = '#f1edd8'; g.fillRect(2, 2, 60, 5);
      g.fillStyle = '#2f5177'; g.fillRect(0, 27, 64, 5);
      g.fillStyle = '#1c2c40'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = 'bold 8px "Courier New", monospace'; g.fillText('COASTAL', 32, 5);
      g.fillStyle = '#233a59'; g.font = 'bold 13px "Courier New", monospace'; g.fillText('CR 26', 32, 19);
      g.fillStyle = '#b94634'; g.fillRect(4, 12, 2, 2); g.fillRect(58, 12, 2, 2);
      g.strokeStyle = '#8e8a75'; g.lineWidth = 1; g.strokeRect(1, 1, 62, 30);
    }, { dither: 6 });

    scheduleTexture(add, 'rustTex', 64, 64, function (g) {
      g.clearRect(0, 0, 64, 64);
      const r = mulberry(0x771177);
      for (let i = 0; i < 190; i++) {
        const x = 8 + ((r() * 48) | 0), y = 12 + ((r() * 40) | 0);
        const dx = (x - 32) / 26, dy = (y - 32) / 20;
        if (dx * dx + dy * dy > 0.9 + r() * 0.25) continue;
        const c = r();
        g.fillStyle = c < 0.4 ? 'rgba(126,66,38,0.85)' :
          c < 0.68 ? 'rgba(166,84,42,0.78)' :
            c < 0.84 ? 'rgba(92,96,94,0.72)' : 'rgba(66,45,34,0.8)';
        g.fillRect(x, y, 1 + ((r() * 4) | 0), 1 + ((r() * 3) | 0));
      }
      for (let i = 0; i < 10; i++) {
        g.fillStyle = 'rgba(70,38,24,0.55)';
        g.fillRect(18 + ((r() * 28) | 0), 38 + ((r() * 14) | 0), 1, 3 + ((r() * 7) | 0));
      }
    }, { dither: 6 });

    scheduleTexture(add, 'foamTex', 64, 64, function (g) {
      g.clearRect(0, 0, 64, 64);
      const r = mulberry(0xfa0a11);
      for (let i = 0; i < 150; i++) {
        const y = 8 + ((r() * 48) | 0), band = 1 - Math.abs(y - 32) / 24;
        if (r() > band * 1.2) continue;
        const c = r();
        g.fillStyle = c < 0.52 ? 'rgba(238,246,238,' + (0.35 + r() * 0.5) + ')' :
          c < 0.8 ? 'rgba(120,162,140,' + (0.28 + r() * 0.35) + ')' : 'rgba(63,92,76,' + (0.3 + r() * 0.35) + ')';
        g.fillRect((r() * 64) | 0, y, 2 + ((r() * 5) | 0), 1 + ((r() * 2) | 0));
      }
      for (let i = 0; i < 20; i++) {
        g.fillStyle = 'rgba(244,250,242,' + (0.4 + r() * 0.4) + ')';
        g.fillRect((r() * 62) | 0, 22 + ((r() * 20) | 0), 1 + ((r() * 2) | 0), 1);
      }
    }, { dither: 5 });

    scheduleTexture(add, 'lampPool', 64, 64, function (g) {
      g.clearRect(0, 0, 64, 64);
      const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)');
      gr.addColorStop(0.35, 'rgba(255,255,255,0.46)');
      gr.addColorStop(0.7, 'rgba(255,255,255,0.16)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    }, { dither: 0 });
  }

  function buildMaterials() {
    const tex = state.textures, mats = {};
    mats.prop = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    mats.prop.name = 'psxDetailProp';
    mats.wire = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
    mats.wire.name = 'psxDetailWire';
    mats.decal = new THREE.MeshBasicMaterial({
      map: tex.decalAtlas, transparent: true, opacity: 0.94, depthWrite: false,
      side: THREE.DoubleSide, vertexColors: true, alphaTest: 0.06,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: true
    });
    mats.decal.name = 'psxDetailDecal';
    mats.billboard = new THREE.MeshLambertMaterial({
      map: tex.billboardAtlas, emissiveMap: tex.billboardAtlas,
      emissive: 0xffffff, emissiveIntensity: 0.1, flatShading: true
    });
    if (CC.blankBackSignMaterial) CC.blankBackSignMaterial(mats.billboard);
    mats.billboard.name = 'psxDetailBillboard';
    mats.sign = new THREE.MeshLambertMaterial({
      map: tex.signAtlas, emissiveMap: tex.signAtlas,
      emissive: 0xffffff, emissiveIntensity: 0.08, alphaTest: 0.18, flatShading: true
    });
    if (CC.blankBackSignMaterial) CC.blankBackSignMaterial(mats.sign);
    mats.sign.name = 'psxDetailRoadSign';
    mats.neon = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: tex.neonAtlas }, uTime: { value: 0 }, uNight: { value: 0 } },
      vertexShader: [
        'attribute float aPhase;',
        'varying vec2 vUv; varying float vPhase;',
        'void main() { vUv = uv; vPhase = aPhase; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D uMap; uniform float uTime; uniform float uNight;',
        'varying vec2 vUv; varying float vPhase;',
        'void main() {',
        '  vec4 c = texture2D(uMap, vUv);',
        '  if (c.a < 0.08) discard;',
        '  float flick = 0.82 + 0.18 * sin(uTime * 2.7 + vPhase) * sin(uTime * 6.1 + vPhase * 2.3);',
        '  float boost = mix(0.52, 1.32 * flick, uNight);',
        '  gl_FragColor = vec4(c.rgb * boost, c.a);',
        '}'
      ].join('\n'),
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false
    });
    mats.neon.name = 'psxDetailNeon';
    mats.sandwich = new THREE.MeshLambertMaterial({ map: tex.sandwichTex, flatShading: true });
    mats.sandwich.name = 'psxDetailSandwich';
    mats.plate = new THREE.MeshLambertMaterial({
      map: tex.plateTex, emissive: 0x24262a, emissiveIntensity: 0.25, flatShading: true
    });
    mats.plate.name = 'psxDetailPlate';
    mats.rust = new THREE.MeshLambertMaterial({
      map: tex.rustTex, transparent: true, alphaTest: 0.16, side: THREE.DoubleSide, flatShading: true
    });
    mats.rust.name = 'psxDetailRust';
    mats.foam = new THREE.MeshBasicMaterial({
      map: tex.foamTex, transparent: true, opacity: 0.82, depthWrite: false,
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, fog: true
    });
    mats.foam.name = 'psxDetailFoam';
    mats.lampBulb = new THREE.MeshStandardMaterial({
      color: 0xfff1c9, emissive: 0xffd98a, emissiveIntensity: 0.15, roughness: 0.45, metalness: 0.05, flatShading: true
    });
    mats.lampBulb.name = 'psxDetailLampBulb';
    mats.lampPool = new THREE.MeshBasicMaterial({
      map: tex.lampPool, color: 0xffd18a, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true
    });
    mats.lampPool.name = 'psxDetailLampPool';
    mats.beacon = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false });
    mats.beacon.name = 'psxDetailBeacon';
    mats.headGlow = new THREE.MeshLambertMaterial({
      color: 0xfff0b8, emissive: 0xffdf88, emissiveIntensity: 0.12, flatShading: true
    });
    mats.headGlow.name = 'psxDetailHeadGlow';
    mats.tailGlow = new THREE.MeshLambertMaterial({
      color: 0x8f2018, emissive: 0xff2a14, emissiveIntensity: 0.08, flatShading: true
    });
    mats.tailGlow.name = 'psxDetailTailGlow';
    return mats;
  }

  /* ---------- geometry builders for instanced prop archetypes ---------- */
  function registerPropGeometries(add, ctx) {
    const G = ctx.geoms;
    let b;
    add('geom:streetA', function () {
      // fire hydrant
      b = new GeoBuilder();
      b.addCyl(0x8c2f27, 0.17, 0.22, 0.62, 8, 0, 0.35, 0);
      b.addCyl(0x6f241f, 0.25, 0.28, 0.1, 8, 0, 0.07, 0);
      b.addCyl(0x952f27, 0.2, 0.2, 0.06, 8, 0, 0.68, 0);
      b.addBox(0x8c2f27, 0.72, 0.14, 0.17, 0, 0.5, 0);
      b.addBox(0x8c2f27, 0.17, 0.14, 0.62, 0, 0.5, 0);
      b.addCyl(0xc8c5b8, 0.075, 0.075, 0.08, 6, 0.36, 0.5, 0, 0, 0, Math.PI / 2);
      b.addCyl(0xc8c5b8, 0.075, 0.075, 0.08, 6, -0.36, 0.5, 0, 0, 0, Math.PI / 2);
      b.addCyl(0xc8c5b8, 0.18, 0.14, 0.12, 8, 0, 0.77, 0);
      b.addCyl(0xb9b6aa, 0.1, 0.1, 0.08, 6, 0, 0.86, 0);
      G.hydrant = b.build();
  
      // parking meter
      b = new GeoBuilder();
      b.addCyl(0x4e5558, 0.035, 0.05, 1.05, 6, 0, 0.53, 0);
      b.addCyl(0x3a4245, 0.11, 0.13, 0.06, 8, 0, 0.03, 0);
      b.addBox(0x394246, 0.23, 0.33, 0.17, 0, 1.26, 0);
      b.addBox(0xb9c2bc, 0.17, 0.19, 0.025, 0, 1.28, 0.095);
      b.addBox(0x20272a, 0.12, 0.05, 0.03, 0, 1.34, 0.11);
      b.addBox(0x1d2426, 0.12, 0.05, 0.03, 0, 1.18, 0.11);
      b.addCyl(0xc99a3a, 0.09, 0.12, 0.08, 8, 0, 1.46, 0);
      G.parkingMeter = b.build();
  
      // overflowing wire trash can
      b = new GeoBuilder();
      b.addCyl(0x334749, 0.33, 0.27, 0.82, 8, 0, 0.43, 0);
      b.addCyl(0x4b5e60, 0.36, 0.36, 0.06, 8, 0, 0.86, 0);
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2;
        b.addBox(0x5a6d6f, 0.025, 0.78, 0.025, Math.cos(a) * 0.32, 0.44, Math.sin(a) * 0.32);
      }
      b.addIco(0x1e2426, 0.2, 0, -0.08, 0.97, 0.04, 1.1, 0.85, 1.05);
      b.addIco(0x345c86, 0.18, 0, 0.15, 0.95, -0.04, 1, 0.8, 1);
      b.addIco(0xd5cfbb, 0.15, 0, 0.02, 1.0, 0.05, 1.1, 0.65, 0.9, 0.4);
      b.addBox(0xc4553f, 0.11, 0.08, 0.14, -0.12, 1.02, -0.14, 0, 0.7, 0.1);
      b.addBox(0xd4cfbd, 0.15, 0.05, 0.19, 0.1, 1.08, 0.13, 0, 0.3, 0.2);
      G.trashCan = b.build();
      // Visible trash bag mound that sits proud of the Sketchfab can rim.
      b = new GeoBuilder();
      b.addIco(0x232a27, 0.3, 0, 0, 0.12, 0, 1.05, 0.8, 1);
      b.addIco(0x3a4540, 0.22, 0, 0.1, 0.22, 0, 0.9, 0.8, 1);
      b.addBox(0xd5cfbb, 0.16, 0.05, 0.2, 0.14, 0.3, 0.1, 0, 0.5, 0.15);
      b.addBox(0xc4553f, 0.12, 0.07, 0.15, -0.18, 0.28, -0.12, 0, 0.8, 0.1);
      b.addCyl(0x8fa3ad, 0.05, 0.05, 0.22, 6, 0.2, 0.32, -0.08, 0, 0, 0.9);
      G.trashBag = b.build();
  
      // newspaper vending box
      b = new GeoBuilder();
      b.addBox(0x1f3b59, 0.5, 1.04, 0.4, 0, 0.72, 0);
      b.addBox(0x2e5f8e, 0.56, 0.2, 0.44, 0, 1.2, 0);
      b.addBox(0x101b26, 0.38, 0.44, 0.03, 0, 0.86, 0.21);
      b.addBox(0xd8cfa8, 0.3, 0.34, 0.015, 0, 0.85, 0.226);
      b.addBox(0x90958c, 0.19, 0.02, 0.016, 0, 0.93, 0.235);
      b.addBox(0x90958c, 0.19, 0.02, 0.016, 0, 0.84, 0.235);
      b.addBox(0x39464e, 0.11, 0.1, 0.03, 0.02, 0.43, 0.21);
      b.addBox(0x222a2e, 0.52, 0.08, 0.42, 0, 0.16, 0);
      [-0.2, 0.2].forEach(function (x) { b.addBox(0x222a2e, 0.08, 0.2, 0.34, x, 0.1, 0); });
      G.newspaperBox = b.build();
  
        });
    add('geom:streetA2', function () {
  // payphone booth
      b = new GeoBuilder();
      b.addBox(0x5d6467, 0.95, 0.1, 0.85, 0, 0.05, 0);
      [[-0.42, -0.36], [0.42, -0.36], [-0.42, 0.36], [0.42, 0.36]].forEach(function (p) {
        b.addBox(0x2d3c4a, 0.12, 2.1, 0.12, p[0], 1.1, p[1]);
      });
      b.addBox(0x2d3c4a, 0.98, 0.16, 0.84, 0, 2.22, 0);
      b.addBox(0x22557f, 0.86, 0.42, 0.07, 0, 2.04, 0.38);
      b.addBox(0xf0ead8, 0.6, 0.09, 0.02, 0, 2.04, 0.42);
      b.addBox(0x8de0d6, 0.05, 1.35, 0.67, -0.47, 1.13, -0.02);
      b.addBox(0x8de0d6, 0.05, 1.35, 0.67, 0.47, 1.13, -0.02);
      b.addBox(0x6b7578, 0.34, 0.46, 0.15, 0, 1.36, 0.2);
      b.addBox(0x2b3134, 0.15, 0.35, 0.08, -0.23, 1.36, 0.29, 0, 0, 0.13);
      b.addBox(0x1c2225, 0.24, 0.16, 0.025, 0, 1.48, 0.285);
      b.addBox(0xc8a149, 0.42, 0.16, 0.025, 0, 1.34, 0.29);
      G.payphone = b.build();
  
      // park bench
      b = new GeoBuilder();
      [-0.82, 0.82].forEach(function (x) {
        b.addBox(0x33383a, 0.08, 0.46, 0.08, x, 0.23, 0.23);
        b.addBox(0x33383a, 0.08, 0.46, 0.08, x, 0.23, -0.23);
        b.addBox(0x33383a, 0.08, 0.74, 0.08, x, 0.72, -0.3, -0.12, 0, 0);
        b.addBox(0x33383a, 0.08, 0.08, 0.54, x, 0.64, 0);
      });
      [0, 0.15, 0.3].forEach(function (z) { b.addBox(0x8a5c38, 1.88, 0.07, 0.14, 0, 0.5, z); });
      [0.68, 0.84, 1.0].forEach(function (y) { b.addBox(0x8a5c38, 1.88, 0.14, 0.06, 0, y, -0.32, -0.13, 0, 0); });
      G.bench = b.build();
  
      // bike rack (three inverted-U hoops)
      b = new GeoBuilder();
      b.addBox(0x30383a, 1.55, 0.07, 0.14, 0, 0.035, 0);
      [-0.42, 0, 0.42].forEach(function (z) {
        b.addTorus(0x9aa3a5, 0.36, 0.035, 5, 9, Math.PI, 0, 0.42, z, 0, 0, 0);
        b.addCyl(0x8c9496, 0.035, 0.035, 0.42, 6, -0.36, 0.21, z);
        b.addCyl(0x8c9496, 0.035, 0.035, 0.42, 6, 0.36, 0.21, z);
      });
      G.bikeRack = b.build();
  
      // blue mail drop box
      b = new GeoBuilder();
      [-0.23, 0.23].forEach(function (x) {
        [-0.2, 0.2].forEach(function (z) { b.addBox(0x33393d, 0.07, 0.52, 0.07, x, 0.26, z); });
      });
      b.addBox(0x2d4f8f, 0.64, 0.92, 0.58, 0, 0.98, 0);
      b.addBox(0x2d4f8f, 0.72, 0.14, 0.66, 0, 1.48, 0);
      b.addBox(0x1b3768, 0.52, 0.07, 0.6, 0, 1.38, 0);
      b.addBox(0xe0d6b7, 0.3, 0.17, 0.02, 0, 1.14, 0.3);
      b.addBox(0x1f2932, 0.37, 0.12, 0.03, 0, 0.91, 0.3);
      b.addBox(0x3a5f9e, 0.5, 0.08, 0.58, 0, 0.56, 0);
      G.mailBox = b.build();
    });
    add('geom:streetB', function () {
      // sandwich-board A-frame
      b = new GeoBuilder();
      b.addBox(0x8c6c4c, 0.68, 0.84, 0.05, 0, 0.48, 0.13, -0.18, 0, 0);
      b.addBox(0x7a5c40, 0.68, 0.84, 0.05, 0, 0.48, -0.13, 0.18, 0, 0);
      [-0.3, 0.3].forEach(function (x) {
        b.addBox(0x4a4f52, 0.06, 0.16, 0.06, x, 0.08, 0.13);
        b.addBox(0x4a4f52, 0.06, 0.16, 0.06, x, 0.08, -0.13);
      });
      G.sandwichFrame = b.build();
      const sf = new THREE.PlaneGeometry(0.6, 0.7);
      _e.set(-0.18, 0, 0); _q.setFromEuler(_e);
      _m4.compose(_v1.set(0, 0.48, 0.155), _q, _one);
      sf.applyMatrix4(_m4);
      G.sandwichFace = sf;
  
      // bus shelter with bench and route map board
      b = new GeoBuilder();
      b.addBox(0x6c6f6e, 3.25, 0.08, 1.42, 0, 0.04, 0);
      [[-1.45, -0.55], [1.45, -0.55], [-1.45, 0.45], [1.45, 0.45]].forEach(function (p) {
        b.addBox(0x3d484c, 0.09, 2.35, 0.09, p[0], 1.22, p[1]);
      });
      b.addBox(0x4e6a73, 3.34, 0.13, 1.62, 0, 2.45, 0);
      b.addBox(0x7fa0a8, 2.9, 0.06, 1.3, 0, 2.53, 0);
      b.addBox(0x7fa6b2, 2.72, 1.55, 0.05, 0, 1.42, -0.55);
      b.addBox(0x334046, 2.8, 0.08, 0.08, 0, 2.2, -0.55);
      b.addBox(0x334046, 2.8, 0.08, 0.08, 0, 0.65, -0.55);
      b.addBox(0x7fa6b2, 0.05, 1.55, 0.82, -1.45, 1.42, -0.05);
      b.addBox(0x7fa6b2, 0.05, 1.55, 0.82, 1.45, 1.42, -0.05);
      b.addBox(0x8b623e, 2.24, 0.1, 0.42, -0.1, 0.55, -0.2);
      b.addBox(0x8b623e, 2.24, 0.5, 0.08, -0.1, 0.86, -0.39, -0.1, 0, 0);
      [-0.9, -0.1, 0.7].forEach(function (x) { b.addBox(0x3a4245, 0.08, 0.5, 0.08, x, 0.27, -0.2); });
      b.addBox(0x1c3c59, 0.86, 1.06, 0.04, 0.85, 1.48, -0.505);
      b.addBox(0xf0ead8, 0.7, 0.08, 0.015, 0.85, 1.9, -0.48);
      b.addBox(0xf2c14e, 0.05, 0.74, 0.015, 0.62, 1.46, -0.48);
      b.addBox(0x55c7e8, 0.38, 0.05, 0.015, 0.86, 1.67, -0.48);
      b.addBox(0xe86b5a, 0.34, 0.05, 0.015, 0.88, 1.38, -0.48);
      b.addBox(0x6ee08a, 0.05, 0.48, 0.015, 1.05, 1.52, -0.48);
      b.addBox(0xdfe9e5, 0.12, 0.12, 0.02, 0.74, 1.16, -0.48);
      G.busShelter = b.build();
  
      // concrete jersey barrier
      b = new GeoBuilder();
      b.addBox(0x9da09a, 2.8, 0.28, 0.62, 0, 0.14, 0);
      b.addBox(0xa9aba4, 2.8, 0.5, 0.36, 0, 0.52, 0);
      b.addBox(0xd0b45b, 0.22, 0.28, 0.38, -0.72, 0.52, 0);
      b.addBox(0xd0b45b, 0.22, 0.28, 0.38, 0.72, 0.52, 0);
      b.addBox(0x7d2922, 0.22, 0.28, 0.38, -0.32, 0.52, 0);
      b.addBox(0x7d2922, 0.22, 0.28, 0.38, 0.32, 0.52, 0);
      G.jerseyBarrier = b.build();
  
      // cobra-head highway streetlamp (arm +Z over the road)
      b = new GeoBuilder();
      b.addCyl(0x4d5558, 0.24, 0.3, 0.32, 8, 0, 0.16, 0);
      b.addCyl(0x5c6466, 0.11, 0.18, 7.7, 7, 0, 4.0, 0);
      b.addBox(0x5c6466, 0.12, 0.12, 2.6, 0, 7.78, 1.15, 0.12, 0, 0);
      b.addBox(0x4c5457, 0.08, 0.08, 1.9, 0, 7.25, 0.95, 0.55, 0, 0);
      b.addBox(0x3d4548, 0.72, 0.16, 0.4, 0, 7.58, 2.36);
      b.addBox(0x596366, 0.62, 0.05, 0.32, 0, 7.71, 2.36);
      G.cobraLamp = b.build();
  
      // vintage coastal lantern post
      b = new GeoBuilder();
      b.addCyl(0x2f3d3b, 0.26, 0.34, 0.28, 8, 0, 0.14, 0);
      b.addCyl(0x344440, 0.12, 0.17, 0.5, 8, 0, 0.5, 0);
      b.addCyl(0x2f3d3b, 0.075, 0.11, 3.75, 8, 0, 2.6, 0);
      b.addCyl(0x4b5a55, 0.17, 0.2, 0.12, 8, 0, 4.42, 0);
      b.addBox(0x54635d, 0.42, 0.1, 0.42, 0, 4.52, 0);
      // open lantern cage: four slim corner posts + top frame (the instanced
      // lampBulb sits inside and glows at dusk/night)
      [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]].forEach(function (p) {
        b.addBox(0x3a4744, 0.035, 0.34, 0.035, p[0], 4.72, p[1]);
      });
      b.addBox(0x54635d, 0.34, 0.05, 0.05, 0, 4.89, 0.14);
      b.addBox(0x54635d, 0.34, 0.05, 0.05, 0, 4.89, -0.14);
      b.addBox(0x54635d, 0.05, 0.05, 0.34, 0.14, 4.89, 0);
      b.addBox(0x54635d, 0.05, 0.05, 0.34, -0.14, 4.89, 0);
      b.addCyl(0x3a4744, 0.08, 0.3, 0.22, 4, 0, 4.98, 0, 0, Math.PI / 4, 0);
      b.addSphere(0x3a4744, 0.1, 6, 4, 0, 5.13, 0, 1, 1, 1);
      G.coastalLamp = b.build();
  
      G.lampBulb = new THREE.BoxGeometry(1, 1, 1);
      const pool = new THREE.PlaneGeometry(1, 1);
      pool.rotateX(-Math.PI / 2);
      G.lampPool = pool;
    });
    add('geom:lampsAndRoof', function () {
      // weathered utility pole
      b = new GeoBuilder();
      b.addCyl(0x5d4937, 0.16, 0.23, 7.8, 7, 0, 3.9, 0);
      b.addCyl(0x46382c, 0.25, 0.28, 0.35, 7, 0, 0.17, 0);
      b.addBox(0x4d3e2f, 2.8, 0.14, 0.16, 0, 7.15, 0);
      b.addBox(0x4d3e2f, 2.05, 0.12, 0.14, 0, 6.45, 0);
      b.addBox(0x4d3e2f, 0.09, 0.09, 0.78, 0, 6.9, 0.32, 0.45, 0, 0);
      [-1.1, 0, 1.1].forEach(function (x) {
        b.addCyl(0xb9c8c5, 0.07, 0.09, 0.24, 6, x, 7.34, 0);
        b.addCyl(0x626c6e, 0.14, 0.16, 0.06, 6, x, 7.22, 0);
      });
      [-0.8, 0.8].forEach(function (x) { b.addCyl(0xb9c8c5, 0.055, 0.075, 0.2, 6, x, 6.6, 0); });
      b.addCyl(0x6f787a, 0.31, 0.36, 0.86, 8, 0.48, 6.02, 0.13);
      b.addBox(0x4b5355, 0.68, 0.1, 0.42, 0.48, 6.48, 0.13);
      b.addCyl(0x7d8586, 0.1, 0.12, 0.3, 6, 0.48, 5.46, 0.13);
      G.utilityPole = b.build();
  
      // rooftop turbine vent housing / spinner
      b = new GeoBuilder();
      b.addCyl(0x7c8587, 0.28, 0.37, 0.36, 8, 0, 0.18, 0);
      b.addCyl(0x646d70, 0.39, 0.43, 0.07, 8, 0, 0.035, 0);
      b.addCyl(0x4a5255, 0.32, 0.34, 0.07, 8, 0, 0.38, 0);
      G.turbineHousing = b.build();
      b = new GeoBuilder();
      b.addCyl(0x8f989a, 0.21, 0.28, 0.68, 8, 0, 0.34, 0);
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2;
        b.addBox(0x9aa3a5, 0.3, 0.68, 0.055, Math.cos(a) * 0.22, 0.34, Math.sin(a) * 0.22, 0, -a + 0.45, 0.35);
      }
      b.addSphere(0x7b8487, 0.22, 8, 5, 0, 0.72, 0, 1, 0.55, 1);
      G.turbineSpinner = b.build();
  
      // small rooftop rotating radar dish
      b = new GeoBuilder();
      b.addCyl(0x6f7779, 0.28, 0.42, 0.46, 8, 0, 0.23, 0);
      b.addCyl(0x8d9597, 0.07, 0.1, 1.15, 6, 0, 0.95, 0);
      const dishGeo = new THREE.SphereGeometry(0.88, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.4);
      _e.set(1.05, 0, 0); _q.setFromEuler(_e);
      _m4.compose(_v1.set(0, 1.55, 0.08), _q, _one);
      b.addGeometryMatrix(dishGeo, 0xdfe3de, _m4); dishGeo.dispose();
      b.addBox(0x5e676a, 0.06, 0.06, 0.9, 0, 1.92, 0.45, 0.7, 0, 0);
      b.addBox(0x3f474a, 0.12, 0.12, 0.12, 0, 2.2, 0.78);
      G.radarDish = b.build();
  
      // aviation beacon
      b = new GeoBuilder();
      b.addCyl(0x3d4547, 0.16, 0.22, 0.24, 6, 0, 0.12, 0);
      b.addSphere(0xff3b24, 0.27, 8, 6, 0, 0.4, 0, 1, 0.95, 1);
      b.addCyl(0x6e2a20, 0.16, 0.16, 0.06, 6, 0, 0.58, 0);
      G.aviationBeacon = b.build();
    });
    add('geom:marineA', function () {
      // shoreline: mooring piling
      b = new GeoBuilder();
      b.addCyl(0x654c38, 0.18, 0.23, 3.2, 7, 0, 0.2, 0);
      b.addCyl(0x3c5a45, 0.235, 0.245, 0.55, 7, 0, 0.12, 0);
      b.addSphere(0x99846a, 0.2, 7, 4, 0, 1.8, 0, 1, 0.55, 1);
      b.addTorus(0xb39a72, 0.245, 0.035, 5, 8, Math.PI * 2, 0, 0.82, 0, Math.PI / 2, 0, 0);
      b.addTorus(0xa88d65, 0.245, 0.03, 5, 8, Math.PI * 2, 0, 0.7, 0, Math.PI / 2, 0, 0);
      G.mooringPiling = b.build();
      // coiled rope
      b = new GeoBuilder();
      [0.3, 0.25, 0.19].forEach(function (R, i) {
        b.addTorus(0xb89b6d, R, 0.045, 5, 9, Math.PI * 2, 0, 0.055 + i * 0.075, 0, Math.PI / 2, 0, 0);
      });
      b.addBox(0xa88d65, 0.06, 0.05, 0.46, 0.28, 0.06, 0.1, 0, 0.5, 0);
      G.ropeCoil = b.build();
      // rusty drum
      b = new GeoBuilder();
      b.addCyl(0x7a4a36, 0.27, 0.29, 0.88, 8, 0, 0.44, 0);
      b.addCyl(0x4f3830, 0.3, 0.3, 0.07, 8, 0, 0.24, 0);
      b.addCyl(0x4f3830, 0.3, 0.3, 0.07, 8, 0, 0.65, 0);
      b.addCyl(0x8f5a3e, 0.27, 0.27, 0.06, 8, 0, 0.9, 0);
      b.addBox(0x59392c, 0.2, 0.02, 0.06, 0.12, 0.55, 0.24);
      G.rustyDrum = b.build();
      // crab trap
      b = new GeoBuilder();
      b.addBox(0x5c5042, 0.74, 0.07, 0.92, 0, 0.045, 0);
      [[-0.33, -0.42], [0.33, -0.42], [-0.33, 0.42], [0.33, 0.42]].forEach(function (p) {
        b.addBox(0x3b4a4a, 0.05, 0.46, 0.05, p[0], 0.28, p[1]);
      });
      b.addBox(0x3b4a4a, 0.72, 0.05, 0.05, 0, 0.5, -0.42);
      b.addBox(0x3b4a4a, 0.72, 0.05, 0.05, 0, 0.5, 0.42);
      b.addBox(0x3b4a4a, 0.05, 0.05, 0.9, -0.34, 0.5, 0);
      b.addBox(0x3b4a4a, 0.05, 0.05, 0.9, 0.34, 0.5, 0);
      for (let i = -2; i <= 2; i++) b.addBox(0x4d5f5d, 0.03, 0.42, 0.03, 0, 0.28, i * 0.17);
      b.addBox(0xd95b45, 0.22, 0.17, 0.22, 0.38, 0.55, -0.38);
      b.addBox(0xf0ead8, 0.23, 0.05, 0.23, 0.38, 0.55, -0.38);
      b.addBox(0xb39a72, 0.035, 0.035, 0.5, 0.4, 0.58, 0.02, 0.6, 0, 0);
      G.crabTrap = b.build();
      // fish crate
      b = new GeoBuilder();
      b.addBox(0x9b7a4f, 0.74, 0.07, 0.52, 0, 0.06, 0);
      b.addBox(0x8d6d45, 0.74, 0.32, 0.05, 0, 0.24, 0.23);
      b.addBox(0x8d6d45, 0.74, 0.32, 0.05, 0, 0.24, -0.23);
      b.addBox(0x8d6d45, 0.05, 0.32, 0.5, 0.35, 0.24, 0);
      b.addBox(0x8d6d45, 0.05, 0.32, 0.5, -0.35, 0.24, 0);
      b.addBox(0x5d4b33, 0.68, 0.05, 0.04, 0, 0.28, 0.25);
      b.addBox(0x5d4b33, 0.68, 0.05, 0.04, 0, 0.28, -0.25);
      b.addBox(0xb8d4d8, 0.58, 0.07, 0.35, 0, 0.38, 0);
      b.addBox(0xd8e4df, 0.22, 0.06, 0.08, -0.15, 0.42, 0.02, 0, 0.2, 0);
      b.addBox(0xd8e4df, 0.22, 0.06, 0.08, 0.12, 0.42, -0.05, 0, -0.2, 0);
      G.fishCrate = b.build();
    });
    add('geom:marineB', function () {
      // life ring cabinet
      b = new GeoBuilder();
      b.addBox(0x6a6255, 0.1, 0.5, 0.1, 0, 0.25, 0);
      b.addBox(0xe2e4dd, 0.52, 0.76, 0.24, 0, 1.05, 0);
      b.addBox(0xc94035, 0.56, 0.1, 0.27, 0, 1.46, 0);
      b.addBox(0xc94035, 0.56, 0.1, 0.27, 0, 0.66, 0);
      b.addTorus(0xc94035, 0.22, 0.065, 5, 9, Math.PI * 2, 0, 1.06, 0.13, 0, 0, 0);
      b.addBox(0xf0ead8, 0.1, 0.1, 0.03, 0.14, 1.06, 0.15);
      b.addBox(0xf0ead8, 0.1, 0.1, 0.03, -0.14, 1.06, 0.15);
      G.lifeRingCabinet = b.build();
      // riprap boulder
      b = new GeoBuilder();
      b.addIco(0x777b79, 0.55, 0, 0, 0.35, 0, 1.25, 0.8, 1, 0.4);
      b.addIco(0x676c6a, 0.35, 0, 0.38, 0.24, 0.22, 1.05, 0.8, 0.9, 1.1);
      G.riprapBoulder = b.build();
      // driftwood log
      b = new GeoBuilder();
      b.addCyl(0x9a8d79, 0.13, 0.18, 1.9, 7, 0, 0.17, 0, 0, 0, Math.PI / 2);
      b.addCyl(0x8a7d6a, 0.055, 0.08, 0.72, 6, 0.25, 0.36, 0.08, 0, 0, 0.85);
      b.addCyl(0x8a7d6a, 0.045, 0.065, 0.52, 6, -0.45, 0.26, -0.1, 0.35, 0, -0.75);
      b.addCyl(0xa69986, 0.14, 0.14, 0.04, 7, 0.95, 0.17, 0, 0, 0, Math.PI / 2);
      G.driftwoodLog = b.build();
      const fg = new THREE.PlaneGeometry(1, 1);
      fg.rotateX(-Math.PI / 2);
      G.foamBelt = fg;
    });
  }

  /* ---------- vehicle polish (instanced overlays following vehicles) ---------- */
  const VEHICLE_CAP = 256;
  const _vehTiltM = new THREE.Matrix4();

  function measureVehicle(visual) {
    if (!visual || !visual.tilt) return null;
    const bset = new Set(visual.beams || []);
    const box = new THREE.Box3(), tmp = new THREE.Box3(), partM = new THREE.Matrix4();
    const tilt = visual.tilt;
    tilt.updateWorldMatrix(true, true);
    const inv = new THREE.Matrix4().copy(tilt.matrixWorld).invert();
    tilt.traverse(function (o) {
      if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || bset.has(o)) return;
      if (!o.geometry) return;
      // Only measure what is actually visible. A Sketchfab/GLB swap hides the
      // procedural or baked body as a fallback, and its larger/different box
      // used to push the instanced headlights, taillights and plate far off
      // the visible car body.
      let vis = true, anc = o;
      while (anc && anc !== tilt) {
        if (anc.visible === false) { vis = false; break; }
        anc = anc.parent;
      }
      if (!vis) return;
      const mt = o.material;
      if (mt && (Array.isArray(mt) || mt.isShaderMaterial || mt.transparent)) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      if (!o.geometry.boundingBox) return;
      partM.multiplyMatrices(inv, o.matrixWorld);
      tmp.copy(o.geometry.boundingBox).applyMatrix4(partM);
      box.union(tmp);
    });
    if (box.isEmpty()) return null;
    const size = new THREE.Vector3(); box.getSize(size);
    if (!isFinite(size.x) || size.x <= 0.25 || size.z <= 0.5) return null;
    return {
      minX: box.min.x, maxX: box.max.x, minY: box.min.y, maxY: box.max.y,
      minZ: box.min.z, maxZ: box.max.z, width: size.x, height: size.y, length: size.z
    };
  }

  function registerVehicleVisual(visual, key) {
    if (!visual || visual.__psxDetail || !visual.tilt || !visual.group) return;
    const spec = visual.spec || {};
    if (spec.pedestrian || spec.water || spec.flying || spec.fpv || spec.jetpack) return;
    if (key === 'pedestrian' || key === 'boat' || key === 'plane' || key === 'helicopter' || key === 'fpv') return;
    const dims = measureVehicle(visual);
    if (!dims) return;
    const seed = hashStr(key + ':' + (visual.assetModel || 'proc') + ':' + state.vehicles.length);
    const rand = mulberry(seed);
    const entry = {
      visual: visual, group: visual.group, tilt: visual.tilt, dims: dims,
      kind: key || visual.key || 'car', seed: seed,
      plateLocal: new THREE.Matrix4(), headLocal: new THREE.Matrix4(), tailLocal: new THREE.Matrix4(),
      rustLocal: null
    };
    const w = dims.width, h = dims.height, l = dims.length;
    const small = key === 'motorcycle' || key === 'atv' || key === 'cart';
    const big = key === 'bus' || key === 'truck' || key === 'offroad' || key === 'limo';
    const wheelR = spec.wheelRadius || 0.4;
    const plateW = small ? 0.36 : big ? 0.66 : 0.56;
    const plateH = small ? 0.18 : big ? 0.3 : 0.25;
    const plateScale = plateW / 0.56;
    _e.set(0, Math.PI, 0); _q.setFromEuler(_e);
    _m4.compose(_v1.set((dims.minX + dims.maxX) * 0.5, dims.minY + Math.max(0.36, wheelR * 0.95), dims.minZ - 0.025),
      _q, _v2.set(plateScale * 0.56, plateH, 1));
    entry.plateLocal.copy(_m4);
    const lightY = clamp(dims.minY + h * 0.34, wheelR + 0.25, dims.maxY - 0.15);
    _e.set(0, 0, 0); _q.setFromEuler(_e);
    _m4.compose(_v1.set((dims.minX + dims.maxX) * 0.5, lightY, dims.maxZ + 0.025),
      _q, _v2.set(w, 1, 1));
    entry.headLocal.copy(_m4);
    _m4.compose(_v1.set((dims.minX + dims.maxX) * 0.5, lightY + 0.05, dims.minZ - 0.02),
      _q, _v2.set(w, 1, 1));
    entry.tailLocal.copy(_m4);
    // Roof rack frames and cargo boxes are intentionally omitted from
    // vehicles; they read as floating black rectangles above the car roofs.
    if (rand() < 0.4) {
      const side = rand() < 0.5 ? 1 : -1;
      const halfW = Math.max(0.55, w * 0.5);
      const py = dims.minY + h * (0.34 + rand() * 0.16);
      const pz = (dims.minZ + dims.maxZ) * 0.5 + (rand() - 0.5) * l * 0.34;
      const ps = 0.72 + rand() * 0.56;
      _e.set(0, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0); _q.setFromEuler(_e);
      _m4.compose(_v1.set((dims.minX + dims.maxX) * 0.5 + side * (halfW + 0.016), py, pz),
        _q, _v2.set(ps * 0.95, ps * 0.62, 1));
      entry.rustLocal = new THREE.Matrix4().copy(_m4);
    }
    visual.__psxDetail = entry;
    state.vehicles.push(entry);
  }

  function installVehicleFactoryHook() {
    if (state.vehicleHook || !CC.VehicleFactory || !CC.VehicleFactory.build) return;
    state.vehicleHook = true;
    const orig = CC.VehicleFactory.build;
    CC.VehicleFactory.build = function (key, colorOverride, variant) {
      const visual = orig.call(this, key, colorOverride, variant);
      try { registerVehicleVisual(visual, key); } catch (e) { /* keep vehicle build robust */ }
      return visual;
    };
  }

  // A stolen car rebuilds its visual to match the source model/color. The
  // Factory hook registers the replacement automatically; drop the stale
  // entry pointing at the removed group so its overlays do not linger.
  function replaceVehicleVisual(oldVisual, newVisual, key) {
    if (oldVisual) {
      for (let i = state.vehicles.length - 1; i >= 0; i--) {
        if (state.vehicles[i].visual === oldVisual) state.vehicles.splice(i, 1);
      }
      oldVisual.__psxDetail = null;
    }
    if (newVisual && !newVisual.__psxDetail && state.vehicleMeshes) {
      try { registerVehicleVisual(newVisual, key || newVisual.key || 'car'); } catch (e) {}
    }
  }

  function buildVehicleDetailGeometries() {
    const plate = new THREE.PlaneGeometry(1, 1);
    const hb = new GeoBuilder();
    hb.addBox(0xffffff, 0.15, 0.13, 0.06, -0.32, 0, 0);
    hb.addBox(0xffffff, 0.15, 0.13, 0.06, 0.32, 0, 0);
    const tb = new GeoBuilder();
    tb.addBox(0xffffff, 0.16, 0.12, 0.06, -0.32, 0, 0);
    tb.addBox(0xffffff, 0.16, 0.12, 0.06, 0.32, 0, 0);
    return { plate: plate, head: hb.build(), tail: tb.build(), rust: new THREE.PlaneGeometry(1, 1) };
  }

  function initVehicleLayer(ctx) {
    installVehicleFactoryHook();
    const geo = buildVehicleDetailGeometries(), mats = state.mats;
    const mk = function (name, geometry, material, capacity) {
      const mesh = new THREE.InstancedMesh(geometry, material, capacity);
      mesh.name = 'PSXDetail_' + name;
      mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;
      mesh.matrixAutoUpdate = false; mesh.count = 0; mesh.visible = false;
      if (mesh.instanceMatrix) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      ctx.scene.add(mesh); ctx.meshes.push(mesh); ctx.drawables.push(mesh);
      return mesh;
    };
    state.vehicleMeshes = {
      plate: mk('vehiclePlates', geo.plate, mats.plate, VEHICLE_CAP),
      head: mk('vehicleHeadlights', geo.head, mats.headGlow, VEHICLE_CAP),
      tail: mk('vehicleTailLights', geo.tail, mats.tailGlow, VEHICLE_CAP),
      rust: mk('vehicleRustPatches', geo.rust, mats.rust, VEHICLE_CAP)
    };
  }

  /* ---------- placement helpers ---------- */
  function groundHeightAt(x, z) {
    if (state.opts && state.opts.getTerrainHeight) {
      const h = state.opts.getTerrainHeight(x, z);
      if (isFinite(h)) return h;
    }
    if (CC.meshAwareGround) return CC.meshAwareGround(x, z, CC.heightAt(x, z));
    return CC.heightAt(x, z);
  }
  function roadYAt(x, z, road) {
    if (CC.roadSurfaceHeightAt) return CC.roadSurfaceHeightAt(x, z, road);
    return CC.heightAt(x, z);
  }
  function onPortalIsland(x, z) {
    return !!(CC.PortalIsland && CC.PortalIsland.onIsland && CC.PortalIsland.onIsland(x, z));
  }
  function dryLand(x, z, waterMargin) {
    if (!isFinite(x) || !isFinite(z)) return false;
    if (CC.coast) {
      if (CC.coast.isWater(x, z)) return false;
      if (CC.coast.distanceToWater(x, z) < (waterMargin == null ? 1.6 : waterMargin)) return false;
      if (CC.coast.inMarsh && CC.coast.inMarsh(x, z)) return false;
      if (CC.coast.onBridge && CC.coast.onBridge(x, z, 0)) return false;
    }
    if (onPortalIsland(x, z)) return false;
    return true;
  }
  const EXCLUDED_ZONES = [
    'airport', 'treatment', 'fuelStorage', 'port', 'boatyard', 'powerStation',
    'walmart', 'nuclear', 'cemetery', 'airDefense', 'satellite', 'walkingStream',
    'dogpark', 'park', 'farm', 'amusement', 'boardwalk', 'pier', 'gas', 'fastfood'
  ];
  function inExcludedZone(x, z, pad) {
    const IM = CC.ImageMap;
    if (!IM || !IM.zones) return false;
    const p = pad || 0;
    for (let i = 0; i < EXCLUDED_ZONES.length; i++) {
      const q = IM.zones[EXCLUDED_ZONES[i]];
      if (!q) continue;
      if (Math.abs(x - q.x) < q.w * 0.5 + p && Math.abs(z - q.z) < q.h * 0.5 + p) return true;
    }
    return false;
  }
  function nearCauseway(x, z, radius) {
    const cws = (CC.NortheastExpansion && CC.NortheastExpansion.userCauseways) || [];
    const lim = radius || 16;
    for (let ci = 0; ci < cws.length; ci++) {
      const smp = cws[ci].samples || [];
      for (let si = 0; si < smp.length; si++) {
        const dx = x - smp[si].x, dz = z - smp[si].z;
        if (dx * dx + dz * dz < lim * lim) return true;
      }
    }
    return false;
  }
  function clearForProp(x, z, r, opt) {
    opt = opt || {};
    if (CC.inGoldenDragonLoopInterior && CC.inGoldenDragonLoopInterior(x, z, (r || 0.4) * 0.8 + 0.15)) return false;
    if (!dryLand(x, z, opt.waterMargin)) return false;
    if (CC.roadClearance && CC.roadClearance(x, z, r + (opt.roadPad == null ? 0.2 : opt.roadPad)) <
        (opt.minClearance == null ? 0.12 : opt.minClearance)) return false;
    if (!opt.allowPaved && CC.pointInPaved && CC.pointInPaved(x, z, Math.max(0.05, r * 0.45))) return false;
    if (CC.isOilRefineryClearZone && CC.isOilRefineryClearZone(x, z, r * 0.4 + 0.3)) return false;
    if (!opt.allowZones && inExcludedZone(x, z, r * 0.45)) return false;
    if (nearCauseway(x, z, 10)) return false;
    if (state.occupancy && state.occupancy.blocked(x, z, r,
        opt.ignoreTypes ? { ignoreTypes: opt.ignoreTypes } : null)) return false;
    return true;
  }
  function addProp(ctx, type, x, z, yaw, radius, scale) {
    if (CC.inGoldenDragonLoopInterior && CC.inGoldenDragonLoopInterior(x, z, (radius || 0.4) + 0.1)) return;
    const y = groundHeightAt(x, z);
    const sc = scale == null ? 1 : scale;
    ctx.lists[type].push({ x: x, y: y, z: z, ry: yaw || 0, sx: sc, sy: sc, sz: sc });
    if (ctx.occupancy) ctx.occupancy.add(x, z, radius);
    ctx.propCount++;
  }

  // Sketchfab street-furniture swaps. These queue instanced GLB placements
  // through ModelAdapter and fall back to the original procedural meshes when
  // the optional model pack is unavailable (e.g. file:// boot).
  const SKETCHFAB_STREET_MODELS = {
    hydrant: 'sk_hydrant',
    jerseyBarrier: 'sk_road_barrier',
    trafficCone: 'sk_traffic_cone',
    deadEndSign: 'sk_dead_end_sign',
    fence: 'sk_fence',
    bench: 'psx_bench',
    trashCan: 'psx_trash_can'
  };
  function sketchfabKindModel(kind) {
    const id = SKETCHFAB_STREET_MODELS[kind];
    if (!id || !CC.ModelAdapter || typeof CC.ModelAdapter.canInstance !== 'function') return null;
    return CC.ModelAdapter.canInstance(id) ? id : null;
  }
  function queueSketchfab(ctx, kind, x, y, z, ry, scale) {
    const id = sketchfabKindModel(kind);
    if (!id) return false;
    const ok = CC.ModelAdapter.queueInstance(id, {
      x: x, y: y, z: z, rotation: ry || 0, scale: scale == null ? 1 : scale
    });
    if (ok) {
      ctx.sketchfabCounts = ctx.sketchfabCounts || {};
      ctx.sketchfabCounts[kind] = (ctx.sketchfabCounts[kind] || 0) + 1;
    }
    return ok;
  }
  // Batch an already-built list of repeated static placements through the
  // ModelAdapter instancer, then clear the procedural list so the old
  // GeoBuilder InstancedMesh is not emitted.
  function queueSketchfabList(ctx, listName, modelId, scale) {
    if (!CC.ModelAdapter || typeof CC.ModelAdapter.canInstance !== 'function' ||
        !CC.ModelAdapter.canInstance(modelId)) return false;
    const list = ctx.lists[listName];
    if (!list || !list.length) return false;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      const sc = (e.sx == null ? 1 : e.sx) * (scale == null ? 1 : scale);
      CC.ModelAdapter.queueInstance(modelId, {
        x: e.x, y: e.y, z: e.z, rotation: e.ry || 0, scale: sc
      });
    }
    ctx.sketchfabCounts = ctx.sketchfabCounts || {};
    ctx.sketchfabCounts[listName] = (ctx.sketchfabCounts[listName] || 0) + list.length;
    ctx.lists[listName] = [];
    return true;
  }
  function roadSample(road, s) {
    CC.sampleRoad(road, s, _smp);
    return { x: _smp.x, z: _smp.z, dx: _smp.dx, dz: _smp.dz };
  }
  function roadPoint(p, side, off) {
    return { x: p.x + p.dz * side * off, z: p.z - p.dx * side * off };
  }
  function yawFacingRoad(p, side) { return Math.atan2(-p.dz * side, p.dx * side); }
  function yawAlongRoad(p) { return Math.atan2(p.dx, p.dz); }
  function yawTangent(p) { return Math.atan2(-p.dz, p.dx); }
  function transformLocal(cx, cz, rot, lx, lz) {
    const c = Math.cos(rot), s = Math.sin(rot);
    return { x: cx + lx * c + lz * s, z: cz - lx * s + lz * c };
  }
  function nearCommercial(x, z) {
    const D = CC.Details;
    if (D && D.businessSites) {
      for (let i = 0; i < D.businessSites.length; i++) {
        const s = D.businessSites[i];
        if (Math.hypot(x - s.x, z - s.z) < 45) return true;
      }
    }
    const zones = CC.serviceZones ? CC.serviceZones() : null;
    if (zones) {
      const names = ['nightclub', 'pawn', 'liquor', 'postOffice', 'massage', 'gunStore', 'chinese', 'motel', 'realty'];
      for (let i = 0; i < names.length; i++) {
        const q = zones[names[i]];
        if (q && Math.hypot(x - q.x, z - q.z) < Math.max(q.w, q.h) * 0.65 + 16) return true;
      }
    }
    return false;
  }

  /* ---------- detail context / occupancy ---------- */
  function initDetailCtx(scene) {
    const ctx = {
      scene: scene, lists: {}, occupancy: null, meshes: [], drawables: [],
      propCount: 0, decalCount: 0, geoms: {}, decalBuckets: null, wireBuckets: null,
      builders: null, lampAnims: [], newObstacles: [], shoreClutterTotal: 0
    };
    [
      'hydrant', 'parkingMeter', 'trashCan', 'trashBag', 'newspaperBox', 'payphone', 'bench',
      'bikeRack', 'mailBox', 'sandwichFrame', 'sandwichFace', 'busShelter',
      'jerseyBarrier', 'cobraLamp', 'coastalLamp', 'lampBulb', 'lampPool',
      'utilityPole', 'turbineHousing', 'turbineSpinner', 'radarDish', 'aviationBeacon',
      'mooringPiling', 'ropeCoil', 'rustyDrum', 'crabTrap', 'fishCrate',
      'lifeRingCabinet', 'riprapBoulder', 'driftwoodLog', 'foamBelt'
    ].forEach(function (k) { ctx.lists[k] = []; });
    ctx.occupancy = state.occupancy = new Occupancy();
    ctx.streetTrashSpots = [];
    ctx.decalBuckets = [new TexBuilder(true), new TexBuilder(true), new TexBuilder(true), new TexBuilder(true)];
    ctx.wireBuckets = [new GeoBuilder(), new GeoBuilder()];
    ctx.builders = {
      billboard: new TexBuilder(false), roadSign: new TexBuilder(false),
      neon: new TexBuilder(false, true), staticPosts: new GeoBuilder()
    };
    state.ctx = ctx;
    return ctx;
  }

  function prepareOccupancyEnv(ctx) {
    const occ = ctx.occupancy;
    if (CC.EnvironmentManager && CC.EnvironmentManager.occupied) {
      const arr = CC.EnvironmentManager.occupied;
      for (let i = 0; i < arr.length; i++) {
        const o = arr[i];
        if (o && isFinite(o.x) && isFinite(o.z)) occ.add(o.x, o.z, o.r || 0.5);
      }
    }
  }
  function prepareOccupancySceneChunk(ctx, from, to) {
    const occ = ctx.occupancy;
    const kids = (ctx.scene && ctx.scene.children) || [];
    const end = Math.min(kids.length, to);
    for (let i = from; i < end; i++) {
      const o = kids[i];
      if (!o || !o.position) continue;
      const x = o.position.x, z = o.position.z;
      if (!isFinite(x) || !isFinite(z) || (Math.abs(x) < 1 && Math.abs(z) < 1)) continue;
      const marked = (o.userData && o.userData.roadside) || (o.name && o.name.indexOf('telephonePole') >= 0);
      occ.add(x, z, marked ? (o.name && o.name.indexOf('telephonePole') >= 0 ? 1.5 : 1.1) : 1.05);
    }
  }
  function prepareOccupancyReserve(ctx) {
    const occ = ctx.occupancy;
    const path = CC.Details && CC.Details.boardwalkPath;
    if (path) {
      for (let z = -340; z <= -200; z += 10) {
        const cx = path(z, 18);
        if (isFinite(cx)) occ.add(cx, z, 1.2);
      }
    }
  }
  function prepareOccupancyObstacleChunk(ctx, from, to) {
    const occ = ctx.occupancy;
    const list = (CC.World && CC.World.obstacles) || [];
    const end = Math.min(list.length, to);
    for (let i = from; i < end; i++) {
      const o = list[i];
      if (!o || !isFinite(o.x) || !isFinite(o.z) || !(o.r > 0)) continue;
      occ.add(o.x, o.z, Math.min(o.r, 3.2), o.type);
    }
  }

  /* ---------- sidewalk clutter ---------- */
  function placeStreetClutterRoad(ctx, road, ri) {
    if (!road || road.type !== 'paved' || road._length < 26) return;
    const rand = mulberry(0x51de0000 + ri * 7919);
    const step = 9.4;
    for (let s = 6; s < road._length - 5; s += step) {
      const p = roadSample(road, s);
      for (const side of [-1, 1]) {
        if (rand() > 0.68) continue;
        const off = road.width * 0.5 + 3.0 + rand() * 0.85;
        const pt = roadPoint(p, side, off);
        if (!dryLand(pt.x, pt.z, 1.8)) continue;
        const com = nearCommercial(pt.x, pt.z);
        const r = rand(), yr = yawFacingRoad(p, side);
        let type, rad, yaw;
        if (com) {
          if (r < 0.16) { type = 'parkingMeter'; rad = 0.3; yaw = yr; }
          else if (r < 0.28) { type = 'newspaperBox'; rad = 0.48; yaw = yr + (rand() - 0.5) * 0.25; }
          else if (r < 0.36) { type = 'payphone'; rad = 0.64; yaw = yr; }
          else if (r < 0.49) { type = 'bench'; rad = 0.96; yaw = yr + (rand() - 0.5) * 0.12; }
          else if (r < 0.59 && !inExcludedZone(pt.x, pt.z, 0)) { type = 'sandwichFrame'; rad = 0.44; yaw = yr + (rand() - 0.5) * 0.35; }
          else if (r < 0.68) { type = 'trashCan'; rad = 0.56; yaw = rand() * Math.PI; }
          else if (r < 0.77) { type = 'bikeRack'; rad = 0.78; yaw = yawTangent(p); }
          else if (r < 0.85) { type = 'mailBox'; rad = 0.48; yaw = yr; }
          else if (r < 0.93) { type = 'hydrant'; rad = 0.38; yaw = yr; }
          else { type = 'trashCan'; rad = 0.56; yaw = rand() * Math.PI; }
        } else {
          if (r < 0.13) { type = 'hydrant'; rad = 0.38; yaw = yr; }
          else if (r < 0.25) { type = 'parkingMeter'; rad = 0.3; yaw = yr; }
          else if (r < 0.36) { type = 'trashCan'; rad = 0.56; yaw = rand() * Math.PI; }
          else if (r < 0.46) { type = 'newspaperBox'; rad = 0.48; yaw = yr + (rand() - 0.5) * 0.3; }
          else if (r < 0.57) { type = 'bench'; rad = 0.96; yaw = yr + (rand() - 0.5) * 0.14; }
          else if (r < 0.66) { type = 'bikeRack'; rad = 0.78; yaw = yawTangent(p); }
          else if (r < 0.74) { type = 'mailBox'; rad = 0.48; yaw = yr; }
          else if (r < 0.80) { type = 'payphone'; rad = 0.64; yaw = yr; }
          else if (r < 0.89 && !inExcludedZone(pt.x, pt.z, 0)) { type = 'sandwichFrame'; rad = 0.44; yaw = yr + (rand() - 0.5) * 0.35; }
          else { type = 'trashCan'; rad = 0.56; yaw = rand() * Math.PI; }
        }
        if ((type === 'hydrant' || type === 'mailBox') &&
            CC.roadsideHasHome && !CC.roadsideHasHome(road, pt.x, pt.z, 80)) continue;
        if (!clearForProp(pt.x, pt.z, rad, { roadPad: 0.1, minClearance: 0.12, waterMargin: 1.9 })) continue;
        if ((type === 'hydrant' || type === 'trashCan') && CC.claimStreetProp) {
          const claimType = type === 'hydrant' ? 'hydrant' : 'trash';
          if (!CC.claimStreetProp(claimType, pt.x, pt.z, claimType === 'hydrant' ? 18 : 3.8)) continue;
        }
        const sc = 0.94 + rand() * 0.14;
        if (type === 'trashCan') {
          // Remember bin positions so the later street-litter pass can drop
          // PSX Street Pack rubbish beside some of them (visual only).
          ctx.streetTrashSpots.push({
            x: pt.x, y: groundHeightAt(pt.x, pt.z), z: pt.z, yaw: yaw,
            outX: p.dz * side, outZ: -p.dx * side,
            tanX: p.dx, tanZ: p.dz
          });
        }
        if (type === 'hydrant' && queueSketchfab(ctx, 'hydrant', pt.x, groundHeightAt(pt.x, pt.z), pt.z, yaw, sc)) {
          ctx.occupancy.add(pt.x, pt.z, rad);
          ctx.propCount++;
          continue;
        }
        if ((type === 'bench' || type === 'trashCan') &&
            queueSketchfab(ctx, type, pt.x, groundHeightAt(pt.x, pt.z), pt.z, yaw,
              type === 'bench' ? sc * 0.88 : sc)) {
          ctx.occupancy.add(pt.x, pt.z, rad);
          ctx.propCount++;
          if (type === 'trashCan') {
            // The Sketchfab can reads as clean/closed: stuff it with a
            // visible procedural trash bag spilling over the rim.
            ctx.lists.trashBag.push({
              x: pt.x, y: groundHeightAt(pt.x, pt.z), z: pt.z,
              ry: rand() * Math.PI * 2, sx: sc, sy: sc, sz: sc
            });
            ctx.propCount++;
          }
          continue;
        }
        addProp(ctx, type, pt.x, pt.z, yaw, rad, sc);
        if (type === 'sandwichFrame') {
          ctx.lists.sandwichFace.push({ x: pt.x, y: groundHeightAt(pt.x, pt.z), z: pt.z, ry: yaw, sx: sc, sy: 1, sz: 1 });
        }
      }
    }
  }

  // Scatter a few PSX Street Pack litter props (cup/box/bag/can) beside some
  // terrain street bins. Visual-only, with its own deterministic RNG so the
  // existing road-dressing layout and collision occupancy stay identical.
  function placeStreetRubbish(ctx) {
    const spots = ctx.streetTrashSpots || [];
    if (!spots.length || !CC.ModelAdapter ||
        typeof CC.ModelAdapter.canInstance !== 'function' ||
        typeof CC.ModelAdapter.queueInstance !== 'function') return;
    const ids = ['psx_rubbish_a', 'psx_rubbish_b', 'psx_rubbish_c',
      'psx_rubbish_d', 'psx_rubbish_e', 'psx_rubbish_f'].filter(function (id) {
      return CC.ModelAdapter.canInstance(id);
    });
    if (!ids.length) return;
    const rrand = mulberry(0x52554242);
    let placed = 0;
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      if (rrand() > 0.8) continue;
      const pieces = rrand() < 0.4 ? 2 : 1;
      for (let pk = 0; pk < pieces; pk++) {
        const sign = rrand() < 0.5 ? -1 : 1;
        const along = 0.7 + rrand() * 0.6;
        const out = 0.16 + rrand() * 0.5;
        const x = s.x + s.tanX * along * sign + s.outX * out;
        const z = s.z + s.tanZ * along * sign + s.outZ * out;
        if (!clearForProp(x, z, 0.16, { roadPad: 0.02, minClearance: 0.04, waterMargin: 1.5 })) continue;
        const id = ids[Math.floor(rrand() * ids.length) % ids.length];
        const sc = 0.9 + rrand() * 0.28;
        if (CC.ModelAdapter.queueInstance(id, {
          x: x, y: groundHeightAt(x, z), z: z,
          rotation: rrand() * Math.PI * 2, scale: sc
        })) {
          placed++;
        }
      }
    }
    if (placed) {
      ctx.sketchfabCounts = ctx.sketchfabCounts || {};
      ctx.sketchfabCounts.rubbish = (ctx.sketchfabCounts.rubbish || 0) + placed;
      ctx.propCount += placed;
    }
  }

  function placeBusShelters(ctx) {
    const roads = ((state.opts && state.opts.roads) || CC.roadDefs || []).filter(function (r) {
      return r && r.type === 'paved' && r._length > 110;
    });
    let placed = 0;
    const rand = mulberry(0xb105be17);
    for (let ri = 0; ri < roads.length && placed < 9; ri++) {
      const road = roads[ri];
      const start = 38 + (ri % 3) * 17;
      for (let s = start; s < road._length - 34 && placed < 9; s += 112) {
        const p = roadSample(road, s + (rand() - 0.5) * 20);
        const side = ((placed + ri) % 2) ? 1 : -1;
        const off = road.width * 0.5 + 4.55;
        const pt = roadPoint(p, side, off);
        if (!clearForProp(pt.x, pt.z, 2.0, { roadPad: 0.1, minClearance: 0.25, waterMargin: 2.2 })) continue;
        const yaw = yawFacingRoad(p, side);
        ctx.lists.busShelter.push({ x: pt.x, y: groundHeightAt(pt.x, pt.z), z: pt.z, ry: yaw, sx: 1, sy: 1, sz: 1 });
        ctx.occupancy.add(pt.x, pt.z, 2.3);
        ctx.propCount++;
        ctx.newObstacles.push({ x: pt.x, z: pt.z, r: 1.5, type: 'psxBusShelter' });
        placed++;
        break;
      }
    }
    ctx.busShelterCount = placed;
  }

  function placeJerseyBarriers(ctx) {
    const roads = ((state.opts && state.opts.roads) || CC.roadDefs || []).filter(function (r) {
      return r && r.type === 'paved' && r._length > 100;
    });
    const rand = mulberry(0x1e25e4);
    let placed = 0;
    for (let ri = 0; ri < roads.length && placed < 6; ri++) {
      const road = roads[ri];
      for (let s = 26; s < road._length - 24 && placed < 6; s += 93) {
        const p = roadSample(road, s + rand() * 18);
        const side = rand() < 0.5 ? 1 : -1;
        const off = road.width * 0.5 + 4.6;
        const pt = roadPoint(p, side, off);
        if (!clearForProp(pt.x, pt.z, 1.55, { roadPad: 0.1, minClearance: 0.25, waterMargin: 2.0 })) continue;
        const yaw = yawTangent(p);
        const gy = groundHeightAt(pt.x, pt.z);
        if (queueSketchfab(ctx, 'jerseyBarrier', pt.x, gy, pt.z, Math.atan2(p.dx, p.dz), 1.05)) {
          ctx.sketchfabJerseyCount = (ctx.sketchfabJerseyCount || 0) + 1;
          // Flank the closed barrier with two traffic cones.
          [[-1.65, 0.55], [1.65, -0.15]].forEach(function (cfg, ci) {
            const cx = pt.x + p.dx * cfg[0] + p.dz * side * cfg[1];
            const cz = pt.z + p.dz * cfg[0] - p.dx * side * cfg[1];
            if (!dryLand(cx, cz, 0.3)) return;
            if (!clearForProp(cx, cz, 0.25, { roadPad: 0.05, minClearance: 0.05, waterMargin: 1.2 })) return;
            if (queueSketchfab(ctx, 'trafficCone', cx, groundHeightAt(cx, cz), cz,
                Math.atan2(p.dx, p.dz) + (ci ? 0.55 : -0.35), 1.0)) {
              ctx.propCount++;
              ctx.sketchfabCones = (ctx.sketchfabCones || 0) + 1;
            }
          });
        } else {
          ctx.lists.jerseyBarrier.push({ x: pt.x, y: gy, z: pt.z, ry: yaw, sx: 1, sy: 1, sz: 1 });
        }
        ctx.occupancy.add(pt.x, pt.z, 1.6);
        ctx.propCount++;
        ctx.newObstacles.push({ x: pt.x, z: pt.z, r: 1.45, type: 'psxJerseyBarrier' });
        placed++;
      }
    }
    ctx.jerseyCount = placed;
  }

  function placeDeadEndSigns(ctx) {
    const roads = ((state.opts && state.opts.roads) || CC.roadDefs || []);
    const wanted = ['South Cul-de-sac', 'Dune Road A', 'Cape No Fear Lighthouse Road', 'Park North Connector'];
    let placed = 0;
    for (let i = 0; i < wanted.length && placed < 4; i++) {
      let road = null;
      for (let r = 0; r < roads.length; r++) {
        if (roads[r] && roads[r].name === wanted[i]) { road = roads[r]; break; }
      }
      if (!road || !road._length || road._length < 12) continue;
      const ends = [Math.max(4, road._length - 10), 10];
      let done = false;
      for (let e = 0; e < ends.length && !done; e++) {
        for (let si = 0; si < 2 && !done; si++) {
          const side = si ? 1 : -1;
          const p = roadSample(road, ends[e]);
          for (let off = 3.2; off <= 5.2 && !done; off += 0.8) {
            const pt = roadPoint(p, side, road.width * 0.5 + off);
            if (!dryLand(pt.x, pt.z, 1.4)) continue;
            if (CC.roadClearance && CC.roadClearance(pt.x, pt.z, 0.45) < 0.15) continue;
            if (CC.pointInPaved && CC.pointInPaved(pt.x, pt.z, 0.25)) continue;
            const yaw = Math.atan2(-p.dx, -p.dz);
            if (queueSketchfab(ctx, 'deadEndSign', pt.x, groundHeightAt(pt.x, pt.z), pt.z, yaw, 1.0)) {
              ctx.occupancy.add(pt.x, pt.z, 0.55);
              ctx.propCount++;
              placed++;
              done = true;
            }
          }
        }
      }
    }
    ctx.sketchfabDeadEndSigns = placed;
  }

  function placeSketchfabFenceRun(ctx, ax, az, bx, bz, maxSegs) {
    if (!sketchfabKindModel('fence')) return 0;
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len, uz = dz / len;
    const yaw = Math.atan2(-uz, ux);
    const spacing = 2.25;
    const n = Math.max(1, Math.min(maxSegs || 12, Math.floor(len / spacing)));
    let count = 0;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const x = ax + dx * t, z = az + dz * t;
      if (!dryLand(x, z, 1.2)) continue;
      if (!clearForProp(x, z, 1.1, {
        roadPad: 0.4, minClearance: 0.6, waterMargin: 2.5,
        allowZones: true, ignoreTypes: { tree: 1, palm: 1, rock: 1, dune: 1 }
      })) continue;
      const sc = 0.95 + ((i * 7) % 5) * 0.018;
      if (queueSketchfab(ctx, 'fence', x, groundHeightAt(x, z), z, yaw, sc)) {
        ctx.newObstacles.push({ x: x, z: z, r: 0.48, type: 'fence' });
        ctx.propCount++;
        count++;
      }
    }
    return count;
  }

  function placeSketchfabFenceRuns(ctx) {
    const lines = [
      [-96, 344, -68, 344, 12],
      [-96, 336, -68, 336, 12],
      [-26, 292, -26, 320, 12],
      [-322, -128, -322, -100, 12],
      [-300, -100, -272, -100, 12]
    ];
    let total = 0;
    for (let i = 0; i < lines.length && total < 18; i++) {
      total += placeSketchfabFenceRun(ctx, lines[i][0], lines[i][1], lines[i][2], lines[i][3], lines[i][4]);
    }
    ctx.sketchfabFences = total;
  }

  /* ---------- utility poles and merged overhead wires ---------- */
  function pushWire(wb, ax, ay, az, bx, by, bz, color) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz) || 0.001;
    const ux = dx / len, uy = dy / len, uz = dz / len;
    let hx = -uz, hy = 0, hz = ux;
    const hl = Math.hypot(hx, hz) || 1; hx /= hl; hz /= hl;
    let vx = hy * hz - hz * uy, vy = hz * ux - hx * uz, vz = hx * uy - hy * ux;
    const vl = Math.hypot(vx, vy, vz) || 1; vx /= vl; vy /= vl; vz /= vl;
    const w = 0.026;
    _col.set(color);
    const cr = _col.r, cg = _col.g, cb = _col.b;
    function pushV(x, y, z) { wb.pos.push(x, y, z); wb.norm.push(0, 1, 0); wb.uv.push(0, 0); wb.col.push(cr, cg, cb); }
    function quad(nx, ny, nz) {
      const p0 = [ax + nx * w, ay + ny * w, az + nz * w];
      const p1 = [ax - nx * w, ay - ny * w, az - nz * w];
      const p2 = [bx - nx * w, by - ny * w, bz - nz * w];
      const p3 = [bx + nx * w, by + ny * w, bz + nz * w];
      pushV(p0[0], p0[1], p0[2]); pushV(p1[0], p1[1], p1[2]); pushV(p2[0], p2[1], p2[2]);
      pushV(p0[0], p0[1], p0[2]); pushV(p2[0], p2[1], p2[2]); pushV(p3[0], p3[1], p3[2]);
    }
    quad(hx, hy, hz);
    quad(vx, vy, vz);
  }
  function addCatenary(wb, a, b, sag, color) {
    const steps = 7;
    let px = a.x, py = a.y, pz = a.z;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = lerp(a.x, b.x, t);
      const y = lerp(a.y, b.y, t) - Math.sin(t * Math.PI) * sag;
      const z = lerp(a.z, b.z, t);
      pushWire(wb, px, py, pz, x, y, z, color);
      px = x; py = y; pz = z;
    }
  }
  function placeUtilityPolesRoad(ctx, road, ri) {
    if (!road || road.type !== 'paved' || road._length < 34) return;
    const cwDefs = (CC.NortheastExpansion && CC.NortheastExpansion.userCauseways) || [];
    if (cwDefs.some(function (c) { return c.def === road; })) return;
    const rand = mulberry(0x91110000 + ri * 3571);
    const side = (ri % 2 === 0) ? 1 : -1;
    const spacing = 44;
    let prevAnchors = null, poleIndex = 0;
    const buildings = (CC.World && CC.World.imageBuildings) || [];
    const W = C.WORLD || { minZ: -360, maxZ: 330 };
    const midZ = (W.minZ + W.maxZ) * 0.5;
    for (let s = 18; s < road._length - 12; s += spacing) {
      const p = roadSample(road, s + (rand() - 0.5) * 5);
      const off = road.width * 0.5 + 5.25;
      const pt = roadPoint(p, side, off);
      if (!clearForProp(pt.x, pt.z, 1.45, { roadPad: 0.15, minClearance: 0.4, waterMargin: 2.0, obstacleCap: 2.6 })) {
        prevAnchors = null; continue;
      }
      const yaw = yawAlongRoad(p);
      const y = groundHeightAt(pt.x, pt.z);
      ctx.lists.utilityPole.push({ x: pt.x, y: y, z: pt.z, ry: yaw, sx: 1, sy: 1, sz: 1 });
      ctx.occupancy.add(pt.x, pt.z, 1.5);
      ctx.propCount++;
      const c = Math.cos(yaw), sn = Math.sin(yaw);
      // The GLB wood pole's crossarm is narrower than the old procedural one
      // (2.2 m wide at 8.2 m tall); keep wire ends seated on its insulators.
      const glbPole = !!(CC.ModelAdapter && typeof CC.ModelAdapter.canInstance === 'function' &&
        CC.ModelAdapter.canInstance('psx_utility_pole'));
      const locals = glbPole
        ? [[-0.82, 7.45, 0], [0, 7.45, 0], [0.82, 7.45, 0], [-0.28, 6.72, 0], [0.28, 6.72, 0]]
        : [[-1.1, 7.45, 0], [0, 7.45, 0], [1.1, 7.45, 0], [-0.8, 6.72, 0], [0.8, 6.72, 0]];
      const anchors = locals.map(function (a) {
        return { x: pt.x + a[0] * c, y: y + a[1], z: pt.z - a[0] * sn };
      });
      if (prevAnchors) {
        const wb = ctx.wireBuckets[(anchors[1].z + prevAnchors[1].z) * 0.5 < midZ ? 0 : 1];
        const span = Math.hypot(anchors[1].x - prevAnchors[1].x, anchors[1].z - prevAnchors[1].z);
        const sag = 0.5 + span * 0.008;
        for (let wi = 0; wi < anchors.length; wi++) addCatenary(wb, prevAnchors[wi], anchors[wi], sag, wi < 3 ? 0x171b1d : 0x202629);
        ctx.wireSpans = (ctx.wireSpans || 0) + 1;
      }
      if (poleIndex % 2 === 1 && buildings.length) {
        let best = null, bd = 30 * 30;
        const outX = p.dz * side, outZ = -p.dx * side;
        for (let i = 0; i < buildings.length; i++) {
          const b = buildings[i];
          const dx = b.x - pt.x, dz = b.z - pt.z, d2 = dx * dx + dz * dz;
          if (d2 > bd) continue;
          if (dx * outX + dz * outZ < -2) continue;
          bd = d2; best = b;
        }
        if (best) {
          const roofH = CC.heightAt(best.x, best.z) + (best.h || 2.8) + 0.6;
          const wb = ctx.wireBuckets[pt.z < midZ ? 0 : 1];
          addCatenary(wb, anchors[1], { x: best.x, y: roofH, z: best.z }, 0.95, 0x202427);
          ctx.serviceDrops = (ctx.serviceDrops || 0) + 1;
        }
      }
      prevAnchors = anchors;
      poleIndex++;
    }
  }

  /* ---------- streetlamps (cobra + vintage coastal) ---------- */
  function addLampPoolEntry(ctx, x, z, w, d) {
    ctx.lists.lampPool.push({ x: x, y: groundHeightAt(x, z) + 0.115, z: z, ry: 0, sx: w, sy: 1, sz: d });
  }
  function placeRoadLampsRoad(ctx, road, ri) {
    if (!road || road.type !== 'paved' || road._length < 28) return;
    const rand = mulberry(0x1a3b0000 + ri * 811);
    for (let s = 15; s < road._length - 10; s += 26) {
      for (const side of [-1, 1]) {
        if (rand() > 0.62) continue;
        const p = roadSample(road, s + (rand() - 0.5) * 6);
        const off = road.width * 0.5 + 2.75 + rand() * 1.15;
        const pt = roadPoint(p, side, off);
        if (!clearForProp(pt.x, pt.z, 0.58, { roadPad: 0.1, minClearance: 0.18, waterMargin: 1.8 })) continue;
        const yaw = yawFacingRoad(p, side);
        const y = groundHeightAt(pt.x, pt.z);
        ctx.lists.cobraLamp.push({ x: pt.x, y: y, z: pt.z, ry: yaw, sx: 1, sy: 1, sz: 1 });
        ctx.occupancy.add(pt.x, pt.z, 0.65);
        ctx.propCount++;
        const lx = Math.sin(yaw) * 2.36, lz = Math.cos(yaw) * 2.36;
        ctx.lists.lampBulb.push({ x: pt.x + lx, y: y + 7.53, z: pt.z + lz, ry: yaw, sx: 0.64, sy: 0.1, sz: 0.28 });
        addLampPoolEntry(ctx, pt.x + lx, pt.z + lz, 7.2, 5.8);
      }
    }
  }
  function addCoastalLamp(ctx, x, y, z, yaw, onDeck) {
    ctx.lists.coastalLamp.push({ x: x, y: y, z: z, ry: yaw || 0, sx: 1, sy: 1, sz: 1 });
    ctx.lists.lampBulb.push({ x: x, y: y + 4.73, z: z, ry: yaw || 0, sx: 0.24, sy: 0.31, sz: 0.24 });
    ctx.lists.lampPool.push({ x: x, y: onDeck ? y + 0.02 : y + 0.115, z: z, ry: 0, sx: 4.8, sy: 1, sz: 4.2 });
    ctx.propCount++;
  }
  function placeCoastalLamps(ctx) {
    const D = CC.Details || {}, path = D.boardwalkPath, pierZ = -250;
    if (path) {
      const shore = path(pierZ, 0), x0 = shore + 2;
      const x1 = Math.max((C.WORLD ? C.WORLD.minX + 5 : -500), x0 - 62);
      for (let x = x0 - 12; x > x1 + 9; x -= 17) {
        if (Math.abs(x - (x1 + 3)) < 4) continue;
        addCoastalLamp(ctx, x, PIER_DECK_TOP, pierZ + 4.12, Math.PI, true);
      }
      // vintage lamps along the boardwalk water-side rail, spaced around the
      // pier mouth and the life-ring posts
      const deckOff = D.boardwalkDeckOffset || 1.07;
      BOARDWALK_LAMP_Z.forEach(function (z) {
        if (Math.abs(z - pierZ) < 8) return;
        const x = path(z, 13.68), cx = path(z, 18);
        if (!isFinite(x) || !dryLand(cx, z, 0.5)) return;
        const y = CC.heightAt(cx, z) + deckOff + 0.005;
        addCoastalLamp(ctx, x, y, z, Math.PI / 2, true);
        ctx.occupancy.add(x, z, 0.45);
      });
    }
    const mar = D.marina;
    if (mar) {
      [-5.4, 5.4].forEach(function (dz) {
        const x = mar.x + 2.4, z = mar.z + dz;
        if (!dryLand(x, z, 1.2)) return;
        const y = groundHeightAt(x, z);
        if (y > -0.2) addCoastalLamp(ctx, x, y, z, dz > 0 ? Math.PI : 0, false);
      });
    }
    const lm = (CC.World && CC.World.imageLandmarks) || [];
    const launch = lm.filter(function (l) { return l.type === 'launch'; })[0];
    if (launch) {
      [-7.2, 7.2].forEach(function (dz) {
        const x = launch.x + 7.5, z = launch.z + dz;
        if (dryLand(x, z, 1.0) && !(CC.pointInPaved && CC.pointInPaved(x, z, 0.4))) {
          addCoastalLamp(ctx, x, groundHeightAt(x, z), z, Math.PI / 2, false);
        }
      });
    }
  }

  /* ---------- ground decals / road wear / curbs ---------- */
  function decalBucketIndex(x, z) {
    const W = C.WORLD || { minX: -350, maxX: 450, minZ: -360, maxZ: 330 };
    return (x < (W.minX + W.maxX) * 0.5 ? 0 : 1) + (z < (W.minZ + W.maxZ) * 0.5 ? 0 : 2);
  }
  function addDecal(ctx, cellIdx, x, z, yaw, w, d, opts) {
    opts = opts || {};
    if (!isFinite(x) || !isFinite(z) || !isFinite(yaw)) return false;
    const cx = Math.cos(yaw), sx = Math.sin(yaw);
    const rx = cx, rz = -sx, fx = sx, fz = cx;
    const pts = [
      [x - rx * w * 0.5 - fx * d * 0.5, z - rz * w * 0.5 - fz * d * 0.5],
      [x + rx * w * 0.5 - fx * d * 0.5, z + rz * w * 0.5 - fz * d * 0.5],
      [x + rx * w * 0.5 + fx * d * 0.5, z + rz * w * 0.5 + fz * d * 0.5],
      [x - rx * w * 0.5 + fx * d * 0.5, z - rz * w * 0.5 + fz * d * 0.5]
    ];
    const cell = uvCell(4, 4, cellIdx);
    const lift = opts.lift == null ? 0.045 : opts.lift;
    const yAt = function (px, pz) {
      if (opts.y != null) return opts.y;
      return opts.yFn ? opts.yFn(px, pz) + lift : groundHeightAt(px, pz) + lift;
    };
    const A = [pts[0][0], yAt(pts[0][0], pts[0][1]), pts[0][1]];
    const B = [pts[1][0], yAt(pts[1][0], pts[1][1]), pts[1][1]];
    const Cc = [pts[2][0], yAt(pts[2][0], pts[2][1]), pts[2][1]];
    const Dd = [pts[3][0], yAt(pts[3][0], pts[3][1]), pts[3][1]];
    if (!isFinite(A[1]) || !isFinite(B[1]) || !isFinite(Cc[1]) || !isFinite(Dd[1])) return false;
    ctx.decalBuckets[decalBucketIndex(x, z)].addQuad(
      A, B, Cc, Dd,
      [cell.u0, cell.v0], [cell.u1, cell.v0], [cell.u1, cell.v1], [cell.u0, cell.v1],
      0, opts.tint == null ? 0.92 : opts.tint);
    ctx.decalCount++;
    return true;
  }
  function placeFoundationDecalsChunk(ctx, from, to) {
    const buildings = (CC.World && CC.World.imageBuildings) || [];
    const end = Math.min(buildings.length, to);
    const rand = mulberry(0xdecaf000 + from * 37);
    for (let i = from; i < end; i++) {
      const b = buildings[i];
      if (!b || b.islandExport) continue;
      const rot = b.rot || 0, w = b.w || 8, l = b.l || 4;
      const coastDist = CC.coast ? CC.coast.distanceToWater(b.x, b.z) : 100;
      const cellBase = coastDist < 55 ? 1 : 0;
      const frontSide = rand() < 0.5 ? 1 : -1;
      const fp = transformLocal(b.x, b.z, rot, (rand() - 0.5) * w * 0.42, frontSide * (l * 0.5 + 0.42));
      if (dryLand(fp.x, fp.z, 1.6) && (!CC.roadClearance || CC.roadClearance(fp.x, fp.z, 0.1) > 0.1)) {
        addDecal(ctx, cellBase, fp.x, fp.z, rot + (frontSide < 0 ? Math.PI : 0),
          Math.min(4.2, w * 0.62), 0.82, { lift: 0.04, tint: 0.86 + rand() * 0.12 });
      }
      const side = rand() < 0.5 ? 1 : -1;
      const sp = transformLocal(b.x, b.z, rot, side * (w * 0.5 + 0.42), (rand() - 0.5) * l * 0.34);
      if (dryLand(sp.x, sp.z, 1.6) && (!CC.roadClearance || CC.roadClearance(sp.x, sp.z, 0.1) > 0.1)) {
        const weed = rand() < 0.45;
        addDecal(ctx, weed ? 2 : cellBase, sp.x, sp.z, rot + Math.PI / 2,
          weed ? 0.9 : Math.min(3.2, l * 0.42), weed ? 0.9 : 0.72,
          { lift: 0.042, tint: 0.82 + rand() * 0.14 });
      }
      if (rand() < 0.72) {
        const cp = transformLocal(b.x, b.z, rot, (rand() < 0.5 ? -1 : 1) * (w * 0.5 + 0.35),
          (rand() < 0.5 ? -1 : 1) * (l * 0.5 + 0.35));
        if (dryLand(cp.x, cp.z, 1.6) && (!CC.roadClearance || CC.roadClearance(cp.x, cp.z, 0.1) > 0.12)) {
          addDecal(ctx, rand() < 0.55 ? 2 : cellBase, cp.x, cp.z, rot + rand() * 0.7,
            0.95 + rand() * 0.3, 0.95 + rand() * 0.3, { lift: 0.043, tint: 0.85 + rand() * 0.12 });
        }
      }
    }
  }
  function placeServiceFoundationDecals(ctx) {
    const zones = CC.serviceZones ? CC.serviceZones() : {};
    if (!CC.ImageMap) return;
    const rand = mulberry(0x5e7f1ce);
    const shopNames = ['nightclub', 'pawn', 'liquor', 'postOffice', 'massage', 'gunStore', 'chinese'];
    const defs = { postOffice: 28, chinese: 28 };
    shopNames.forEach(function (name) {
      const q = zones[name];
      if (!q) return;
      const w = Math.min(defs[name] || 24, q.w - 13), l = 10;
      const bz = -Math.max(4, q.h * 0.16);
      const baseY = groundHeightAt(q.x, q.z) + 0.095;
      const frontZ = bz + l * 0.5;
      [-w * 0.28, w * 0.28].forEach(function (dx, i) {
        addDecal(ctx, i ? 10 : 0, q.x + dx, q.z + frontZ + 0.46, 0, Math.min(4.2, w * 0.3), 0.72,
          { y: baseY, tint: 0.82 + rand() * 0.1 });
      });
      addDecal(ctx, 12, q.x + (rand() < 0.5 ? -1 : 1) * (w * 0.5 + 0.42),
        q.z + bz + (rand() - 0.5) * 3, Math.PI / 2, 1.2, 0.55, { y: baseY, tint: 0.8 });
    });
    const industrial = [
      { zone: 'treatment', lx: -31, lz: 32, w: 19, l: 13 },
      { zone: 'boatyard', lx: 12, lz: 21, w: 14, l: 9 },
      { zone: 'boatyard', lx: -5, lz: 21, w: 6, l: 6 },
      { zone: 'port', lx: -30, lz: -8, w: 14, l: 20 }
    ];
    industrial.forEach(function (b) {
      const q = zones[b.zone];
      if (!q) return;
      const baseY = groundHeightAt(q.x, q.z) + 0.095;
      const cx = q.x + b.lx, cz = q.z + b.lz;
      addDecal(ctx, 0, cx, cz + b.l * 0.5 + 0.55, 0, Math.min(5, b.w * 0.5), 0.8, { y: baseY, tint: 0.82 });
      addDecal(ctx, 12, cx - b.w * 0.5 - 0.5, cz + (rand() - 0.5) * b.l * 0.4, Math.PI / 2, 1.7, 0.7, { y: baseY, tint: 0.82 });
      addDecal(ctx, 13, cx + b.w * 0.5 + 0.6, cz - b.l * 0.2, 0.4, 1.0, 0.8, { y: baseY, tint: 0.85 });
    });
    const realty = zones.realty;
    if (realty) {
      const baseY = groundHeightAt(realty.x, realty.z) + 0.095;
      addDecal(ctx, 0, realty.x - 4, realty.z - 2.7, 0, 3.6, 0.7, { y: baseY, tint: 0.84 });
      addDecal(ctx, 10, realty.x + 6.5, realty.z - 2.7, 0, 2.8, 0.65, { y: baseY, tint: 0.8 });
    }
    const motel = zones.motel;
    if (motel) {
      const baseY = groundHeightAt(motel.x, motel.z) + 0.095;
      [-10, 11].forEach(function (dx) {
        addDecal(ctx, 0, motel.x + dx, motel.z - 4.9, 0, 4.2, 0.75, { y: baseY, tint: 0.82 });
        addDecal(ctx, 10, motel.x + dx + 1.4, motel.z - 5.0, 0, 2.5, 0.6, { y: baseY, tint: 0.78 });
      });
    }
  }
  function placeFenceDecalsChunk(ctx, from, to) {
    const obs = (CC.World && CC.World.obstacles) || [];
    const rand = mulberry(0xfe0ce000 + from * 53);
    let seen = 0;
    for (let i = 0; i < obs.length; i++) {
      const o = obs[i];
      if (!o || o.type !== 'fence') continue;
      if (seen++ < from) continue;
      if (seen > to) break;
      if (rand() > 0.34) continue;
      const a = rand() * Math.PI * 2;
      const x = o.x + Math.cos(a) * 0.55, z = o.z + Math.sin(a) * 0.55;
      if (!dryLand(x, z, 1.6)) continue;
      if (CC.roadClearance && CC.roadClearance(x, z, 0.1) < 0.15) continue;
      if (CC.pointInPaved && CC.pointInPaved(x, z, 0.1)) continue;
      addDecal(ctx, rand() < 0.5 ? 2 : 0, x, z, rand() * Math.PI,
        0.9 + rand() * 0.55, 0.9 + rand() * 0.45, { lift: 0.04, tint: 0.82 + rand() * 0.13 });
    }
  }
  function placeShoreDecalsWest(ctx, part, parts) {
    if (!CC.coast) return;
    const W = C.WORLD || { minX: -350, maxX: 450, minZ: -360, maxZ: 330 };
    const rand = mulberry(0x5a0e0c0a + (part + 1) * 7919);
    const z0 = W.minZ - 40, total = Math.ceil((W.maxZ + 40 - z0) / 12) + 1;
    const k0 = Math.floor(total * part / parts), k1 = Math.floor(total * (part + 1) / parts);
    for (let k = k0; k < k1; k++) {
      const z = z0 + k * 12;
      const wx = CC.coast.westLine(z);
      [1.0, 2.3].forEach(function (off) {
        const x = wx + off + rand() * 0.5, pz = z + (rand() - 0.5) * 4;
        if (!dryLand(x, pz, 0.65)) return;
        if (CC.roadClearance && CC.roadClearance(x, pz, 0.2) < 0.2) return;
        if (CC.pointInPaved && CC.pointInPaved(x, pz, 0.2)) return;
        addDecal(ctx, off < 1.5 ? 9 : 0, x, pz, Math.PI / 2 + rand() * 0.2,
          off < 1.5 ? 1.3 : 1.1, 2.4 + rand() * 2.2, { lift: 0.045, tint: 0.78 + rand() * 0.15 });
      });
    }
  }
  function placeShoreDecalsSouth(ctx, part, parts) {
    if (!CC.coast) return;
    const W = C.WORLD || { minX: -350, maxX: 450, minZ: -360, maxZ: 330 };
    const rand = mulberry(0x5a0e5a07 + (part + 1) * 6151);
    const x0 = W.minX - 40, total = Math.ceil((W.maxX + 40 - x0) / 14) + 1;
    const k0 = Math.floor(total * part / parts), k1 = Math.floor(total * (part + 1) / parts);
    for (let k = k0; k < k1; k++) {
      const x = x0 + k * 14;
      const sz = CC.coast.southLine(x);
      [1.0, 2.4].forEach(function (off) {
        const z = sz - off - rand() * 0.5, px = x + (rand() - 0.5) * 4;
        if (!dryLand(px, z, 0.65)) return;
        if (CC.roadClearance && CC.roadClearance(px, z, 0.2) < 0.2) return;
        if (CC.pointInPaved && CC.pointInPaved(px, z, 0.2)) return;
        addDecal(ctx, off < 1.5 ? 9 : 0, px, z, rand() * 0.2,
          off < 1.5 ? 1.3 : 1.1, 2.6 + rand() * 2.2, { lift: 0.045, tint: 0.78 + rand() * 0.15 });
      });
    }
  }
  function placeShoreDecalsDeck(ctx) {
    const D = CC.Details || {}, path = D.boardwalkPath, pz = -250;
    if (!path) return;
    const deckOff = D.boardwalkDeckOffset || 1.07;
    for (let z = -340; z <= -202; z += 9) {
      if (Math.abs(z - pz) < 8) continue;
      const x = path(z, 14.0);
      const y = CC.heightAt(path(z, 18), z) + deckOff + 0.005;
      addDecal(ctx, 9, x, z, Math.PI / 2, 0.6, 2.8, { y: y, tint: 0.75 });
    }
    const shore = path(pz, 0), x0 = shore + 2, x1 = x0 - 62;
    const pierTop = 1.475;
    for (let x = x0 - 6; x > x1 + 6; x -= 8.5) {
      addDecal(ctx, 9, x, pz + 4.25, 0, 2.4, 0.55, { y: pierTop + 0.012, tint: 0.76 });
    }
  }

  function placeBridgeDecals(ctx) {
    const segs = CC.bridgeSegments || [];
    const rand = mulberry(0xb21d6e);
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (!s || !isFinite(s.ax)) continue;
      const len = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1;
      const dx = (s.bx - s.ax) / len, dz = (s.bz - s.az) / len;
      const nx = dz, nz = -dx;
      [0, 1].forEach(function (end) {
        const bx = end ? s.bx : s.ax, bz = end ? s.bz : s.az;
        const dirX = end ? dx : -dx, dirZ = end ? dz : -dz;
        [[-1, 2.6], [1, 2.6], [-1, 4.2], [1, 4.2]].forEach(function (q, k) {
          const x = bx + nx * q[0] * (s.width * 0.5 + q[1]) + dirX * (1.8 + k * 1.3);
          const z = bz + nz * q[0] * (s.width * 0.5 + q[1]) + dirZ * (1.8 + k * 1.3);
          if (!dryLand(x, z, 1.6)) return;
          if (CC.roadClearance && CC.roadClearance(x, z, 0.15) < 0.2) return;
          if (CC.pointInPaved && CC.pointInPaved(x, z, 0.2)) return;
          addDecal(ctx, rand() < 0.5 ? 10 : (rand() < 0.5 ? 2 : 0), x, z, rand() * Math.PI,
            1.25 + rand() * 0.7, 1.05 + rand() * 0.6, { lift: 0.04, tint: 0.76 + rand() * 0.12 });
        });
      });
    }
  }
  function addRoadWearDecalsRoad(ctx, road, ri) {
    if (!road || road.type !== 'paved' || road._length < 26) return;
    const rand = mulberry(0x0ad0a000 + ri * 619);
    const junctionList = (CC.Details && CC.Details.junctions) || [];
    const farFromJunctions = function (x, z, d) {
      for (let i = 0; i < junctionList.length; i++) {
        const j = junctionList[i];
        if (Math.hypot(j.x - x, j.z - z) < d) return false;
      }
      return true;
    };
    const rY = function (x, z) { return roadYAt(x, z, road); };
    for (let s = 16; s < road._length - 16; s += 15) {
      if (rand() < 0.35) {
        const p = roadSample(road, s);
        const lane = (rand() < 0.5 ? -1 : 1) * (0.15 + rand() * 0.28) * road.width;
        const x = p.x + p.dz * lane, z = p.z - p.dx * lane;
        addDecal(ctx, 6, x, z, yawAlongRoad(p), 0.36 + rand() * 0.18, 1.7 + rand() * 1.3,
          { yFn: rY, lift: 0.145, tint: 0.72 + rand() * 0.12 });
      }
      if ((Math.floor(s / 15) + ri) % 2 === 0) {
        const p = roadSample(road, s + 5);
        const side = rand() < 0.5 ? 1 : -1;
        const pt = roadPoint(p, side, road.width * 0.5 + 1.22);
        addDecal(ctx, 10, pt.x, pt.z, yawAlongRoad(p), 0.95, 2.6 + rand() * 1.8,
          { yFn: rY, lift: 0.137, tint: 0.74 + rand() * 0.1 });
      }
    }
    for (let s = 12; s < road._length - 12; s += 8) {
      const a = roadSample(road, s), b = roadSample(road, s + 8);
      let turn = Math.atan2(b.dx, b.dz) - Math.atan2(a.dx, a.dz);
      turn = Math.abs(((turn + Math.PI) % (Math.PI * 2)) - Math.PI);
      if (turn < 0.16 || rand() > 0.45) continue;
      const nx = a.dz, nz = -a.dx;
      [-0.58, 0.58].forEach(function (lane) {
        addDecal(ctx, 7, a.x + nx * lane, a.z + nz * lane, yawAlongRoad(a),
          0.58, 1.6 + turn * 2.4, { yFn: rY, lift: 0.148, tint: 0.6 });
      });
    }
    for (let s = 34; s < road._length - 20; s += 37) {
      const p = roadSample(road, s);
      const side = (Math.floor(s / 37) + ri) % 2 ? 1 : -1;
      const gp = roadPoint(p, side, road.width * 0.5 + 0.12);
      if (dryLand(gp.x, gp.z, 0.5)) {
        addDecal(ctx, 5, gp.x, gp.z, yawAlongRoad(p), 0.62, 1.0, { yFn: rY, lift: 0.152, tint: 0.78 });
      }
    }
    for (let s = 67; s < road._length - 30; s += 118) {
      const p = roadSample(road, s);
      const lane = (rand() < 0.5 ? -1 : 1) * road.width * 0.18;
      addDecal(ctx, 4, p.x + p.dz * lane, p.z - p.dx * lane, rand() * Math.PI,
        1.32, 1.32, { yFn: rY, lift: 0.164, tint: 0.86 });
    }
    if (road._length > 170 && !road.causewayTex) {
      [0.36, 0.68].forEach(function (frac, ci) {
        const s = road._length * frac + (ri % 2 ? 17 : -13) + ci * 21;
        if (s < 28 || s > road._length - 30) return;
        const p = roadSample(road, s);
        if (!farFromJunctions(p.x, p.z, 30)) return;
        if (CC.isOilRefineryClearZone && CC.isOilRefineryClearZone(p.x, p.z, 2)) return;
        const across = Math.max(4.5, road.width * 0.82);
        for (let k = -2; k <= 2; k++) {
          const sp = roadSample(road, s + k * 0.92);
          addDecal(ctx, 8, sp.x, sp.z, yawAlongRoad(sp), across, 0.46, { yFn: rY, lift: 0.252, tint: 0.9 });
        }
        const b1 = roadSample(road, s - 2.9), b2 = roadSample(road, s + 2.9);
        const r1 = { x: b1.x - b1.dz * road.width * 0.22, z: b1.z + b1.dx * road.width * 0.22 };
        const r2 = { x: b2.x + b2.dz * road.width * 0.22, z: b2.z - b2.dx * road.width * 0.22 };
        addDecal(ctx, 8, r1.x, r1.z, yawAlongRoad(b1), road.width * 0.4, 0.38, { yFn: rY, lift: 0.248, tint: 0.86 });
        addDecal(ctx, 8, r2.x, r2.z, yawAlongRoad(b2), road.width * 0.4, 0.38, { yFn: rY, lift: 0.248, tint: 0.86 });
        ctx.crosswalks = (ctx.crosswalks || 0) + 1;
      });
    }
  }
  function placeOilPuddles(ctx) {
    const rand = mulberry(0x0119a11);
    const addPuddle = function (x, z, w, d, y, tint) {
      if (!dryLand(x, z, 1.0)) return;
      if (CC.roadClearance && CC.roadClearance(x, z, 0.1) < 0.05) return;
      addDecal(ctx, 3, x, z, rand() * Math.PI, w || 1.5, d || 1.15, {
        y: y == null ? groundHeightAt(x, z) + 0.095 : y, tint: tint == null ? 0.9 : tint
      });
    };
    const zones = CC.ImageMap && CC.ImageMap.zones;
    if (zones) {
      const gas = zones.gas;
      if (gas) {
        const base = groundHeightAt(gas.x, gas.z) + 0.095;
        [[-18, 15, 1.8], [-6, 21, 1.35], [8, 12, 1.6], [19, 19, 1.25], [-23, 4, 1.2], [14, 5, 1.05]].forEach(function (p) {
          addPuddle(gas.x + p[0], gas.z + p[1], p[2], p[2] * 0.72, base, 0.92);
        });
      }
      const fast = zones.fastfood;
      if (fast) {
        const base = groundHeightAt(fast.x, fast.z) + 0.105;
        [[12, -8, 1.4], [16, 9, 1.15], [-11, -12, 1.25]].forEach(function (p) {
          addPuddle(fast.x + p[0], fast.z + p[1], p[2], p[2] * 0.75, base, 0.9);
        });
      }
      const walmart = zones.walmart;
      if (walmart) {
        let tries = 0, got = 0;
        while (tries++ < 60 && got < 5) {
          const x = walmart.x + (rand() - 0.5) * walmart.w * 0.78;
          const z = walmart.z + (rand() - 0.5) * walmart.h * 0.78;
          if (!CC.pointInPaved(x, z, 0.2) || !dryLand(x, z, 1.2)) continue;
          if (ctx.occupancy && ctx.occupancy.blocked(x, z, 1.4)) continue;
          addPuddle(x, z, 1.5 + rand() * 0.6, 1.05 + rand() * 0.5, groundHeightAt(x, z) + 0.115, 0.9);
          got++;
        }
      }
      const port = zones.port;
      if (port) {
        const base = groundHeightAt(port.x, port.z) + 0.1;
        [[-28, -22, 1.7], [-24, 6, 1.3], [-8, -10, 1.4]].forEach(function (p) {
          addPuddle(port.x + p[0], port.z + p[1], p[2], p[2] * 0.7, base, 0.88);
        });
      }
      const boatyard = zones.boatyard;
      if (boatyard) {
        const base = groundHeightAt(boatyard.x, boatyard.z) + 0.095;
        [[8, -13, 1.45], [15, 17, 1.2], [-8, 8, 1.1]].forEach(function (p) {
          addPuddle(boatyard.x + p[0], boatyard.z + p[1], p[2], p[2] * 0.7, base, 0.9);
        });
      }
      const motel = zones.motel;
      if (motel) {
        const base = groundHeightAt(motel.x, motel.z) + 0.095;
        [[-12, 5, 1.4], [6, 8, 1.2], [13, 13, 1.05], [-4, 14, 1.1]].forEach(function (p) {
          addPuddle(motel.x + p[0], motel.z + p[1], p[2], p[2] * 0.72, base, 0.88);
        });
      }
      const realty = zones.realty;
      if (realty) {
        const base = groundHeightAt(realty.x, realty.z) + 0.105;
        [[-2.4, -7.2, 1.2], [2.8, -10.5, 1.0]].forEach(function (p) {
          addPuddle(realty.x + p[0], realty.z + p[1], p[2], p[2] * 0.72, base, 0.88);
        });
      }
    }
    const D = CC.Details;
    if (D && D.businessSites) {
      const defs = {
        'COASTAL FUEL': { w: 18, l: 12, stalls: 5 },
        'SEASIDE DINER': { w: 20, l: 14, stalls: 6 },
        'BAY HARDWARE': { w: 22, l: 14, stalls: 6 }
      };
      D.businessSites.forEach(function (site) {
        const def = defs[site.name];
        if (!def) return;
        const base = groundHeightAt(site.x, site.z) + 0.095;
        const lotW = def.stalls * 3.4 + 4;
        [-lotW * 0.24, lotW * 0.2].forEach(function (lx, i) {
          const pt = transformLocal(site.x, site.z, site.rot, lx, def.l * 0.5 + 7 + i * 6);
          addPuddle(pt.x, pt.z, 1.3 + i * 0.25, 0.95 + i * 0.15, base, 0.9);
        });
      });
    }
    const OR = CC.OilRefinerySite;
    if (OR && OR.accessRoute && OR.accessRoute.length > 1) {
      for (let i = 0; i < OR.accessRoute.length - 1; i += 2) {
        const a = OR.accessRoute[i], b = OR.accessRoute[i + 1];
        const x = lerp(a.x, b.x, 0.5) + (rand() - 0.5) * 3.2;
        const z = lerp(a.z, b.z, 0.5) + (rand() - 0.5) * 3.2;
        addPuddle(x, z, 1.35 + rand() * 0.5, 1.0 + rand() * 0.35, groundHeightAt(x, z) + 0.095, 0.88);
      }
    }
  }
  function placeLitterDecals(ctx) {
    const rand = mulberry(0x1177e2);
    ['trashCan', 'busShelter', 'bench'].forEach(function (k) {
      ctx.lists[k].forEach(function (p) {
        if (rand() > 0.6) return;
        const a = rand() * Math.PI * 2, r = 1.1 + rand() * 1.3;
        const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
        if (!dryLand(x, z, 1.0)) return;
        if (CC.roadClearance && CC.roadClearance(x, z, 0.1) < 0.12) return;
        if (CC.pointInPaved && CC.pointInPaved(x, z, 0.1)) return;
        addDecal(ctx, rand() < 0.65 ? 11 : 13, x, z, rand() * Math.PI,
          0.7 + rand() * 0.55, 0.6 + rand() * 0.45, { lift: 0.045, tint: 0.9 });
      });
    });
  }

  /* ---------- billboards / road signs / neon / rooftop details ---------- */
  function placeBillboards(ctx) {
    const roads = ((state.opts && state.opts.roads) || CC.roadDefs || []).filter(function (r) {
      return r && r.type === 'paved' && r._length > 80 && !r.causewayTex;
    });
    if (!roads.length) return;
    const rand = mulberry(0xb111b0a2);
    // Harbor Bait & Tackle billboard cell (1) removed from circulation.
    const cells = [uvCell(2, 2, 0), uvCell(2, 2, 2), uvCell(2, 2, 3)];
    let placed = 0;
    for (let tries = 0; tries < 160 && placed < 7; tries++) {
      const road = roads[(tries + placed) % roads.length];
      const s = road._length * (0.12 + ((tries * 0.173) % 0.76));
      const p = roadSample(road, s);
      const side = (tries % 2) ? 1 : -1;
      const pt = roadPoint(p, side, road.width * 0.5 + 7.3);
      if (CC.inGoldenDragonLoopInterior && CC.inGoldenDragonLoopInterior(pt.x, pt.z, 2.5)) continue;
      if (!clearForProp(pt.x, pt.z, 2.0, { roadPad: 0.2, minClearance: 0.55, waterMargin: 3.0, obstacleCap: 2.2 })) continue;
      if (CC.ImageMap && CC.ImageMap.inZone && CC.ImageMap.inZone(pt.x, pt.z, 'airport')) continue;
      const y = groundHeightAt(pt.x, pt.z);
      const yaw = Math.atan2(-side * p.dz, side * p.dx);
      const c = Math.cos(yaw), sn = Math.sin(yaw);
      const b = ctx.builders.staticPosts;
      [-3.0, 3.0].forEach(function (lx) {
        const wx = pt.x + lx * c, wz = pt.z - lx * sn;
        b.addBox(0x666c6f, 0.3, 7.0, 0.3, wx, y + 3.5, wz, 0, yaw, 0);
        b.addBox(0x4e5456, 0.7, 0.22, 0.7, wx, y + 0.11, wz, 0, yaw, 0);
      });
      b.addBox(0x4e5456, 6.4, 0.16, 0.16, pt.x, y + 4.9, pt.z, 0, yaw, 0);
      b.addBox(0x4e5456, 6.4, 0.16, 0.16, pt.x, y + 7.2, pt.z, 0, yaw, 0);
      b.addBox(0x3f4547, 9.2, 0.1, 0.5, pt.x, y + 4.42, pt.z, 0, yaw, 0);
      const pnx = Math.sin(yaw), pnz = Math.cos(yaw);
      addBillboardQuad(ctx.builders.billboard, pt.x + pnx * 0.22, y + 6.75, pt.z + pnz * 0.22,
        yaw, 8.8, 4.4, cells[placed % cells.length], 0, 1);
      ctx.occupancy.add(pt.x, pt.z, 2.2);
      ctx.propCount++;
      ctx.billboardCount = (ctx.billboardCount || 0) + 1;
      placed++;
    }
  }
  function placeRoadSignsRoad(ctx, road, ri) {
    if (!road || road.type !== 'paved' || road._length < 60) return;
    const rand = mulberry(0x51a90000 + ri * 991);
    const cells = {
      speed35: uvCell(2, 4, 0), speed45: uvCell(2, 4, 1),
      curveL: uvCell(2, 4, 2), curveR: uvCell(2, 4, 3),
      mile: uvCell(2, 4, 4)
    };
    const b = ctx.builders.staticPosts, signB = ctx.builders.roadSign;
    let placed = 0;
    for (let s = 42; s < road._length - 28 && placed < 4; s += 78) {
      const p0 = roadSample(road, Math.max(4, s - 7));
      const p1 = roadSample(road, Math.min(road._length - 4, s + 7));
      let turn = Math.atan2(p1.dx, p1.dz) - Math.atan2(p0.dx, p0.dz);
      turn = ((turn + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      const side = ((placed + ri) % 2) ? 1 : -1;
      const p = roadSample(road, s + (rand() - 0.5) * 10);
      const pt = roadPoint(p, side, road.width * 0.5 + 3.15);
      if (CC.inGoldenDragonLoopInterior && CC.inGoldenDragonLoopInterior(pt.x, pt.z, 0.4)) continue;
      if (!clearForProp(pt.x, pt.z, 0.42, { roadPad: 0.1, minClearance: 0.22, waterMargin: 1.8 })) continue;
      let cell, w = 1.45, h = 0.72;
      if (Math.abs(turn) > 0.15) { cell = turn > 0 ? cells.curveR : cells.curveL; w = 1.1; h = 1.1; }
      else if (placed === 1) cell = cells.mile;
      else cell = road.width >= 14 ? cells.speed45 : cells.speed35;
      const y = groundHeightAt(pt.x, pt.z);
      const yaw = Math.atan2(-p.dx, -p.dz);
      b.addBox(0x8b9396, 0.1, 2.65, 0.1, pt.x, y + 1.32, pt.z, 0, yaw, 0);
      b.addBox(0x4e5558, 0.42, 0.12, 0.42, pt.x, y + 0.06, pt.z, 0, yaw, 0);
      addBillboardQuad(signB, pt.x, y + 2.35, pt.z + 0.055, yaw, w, h, cell, 0, 1);
      ctx.occupancy.add(pt.x, pt.z, 0.55);
      ctx.propCount++;
      ctx.roadSignCount = (ctx.roadSignCount || 0) + 1;
      placed++;
    }
  }
  function placeBoardwalkDirectionSigns(ctx) {
    const D = CC.Details || {}, path = D.boardwalkPath;
    if (!path) return;
    const deckOff = D.boardwalkDeckOffset || 1.07;
    const bz = D.boardwalkZone;
    const cells = { boardwalk: uvCell(2, 4, 5), marina: uvCell(2, 4, 6), bait: uvCell(2, 4, 7) };
    const spots = [
      // Clear of the new boardwalk store row (which spans z ~ -328..-222).
      { z: -330.5, off: 24.1, cell: 'boardwalk', yaw: Math.PI / 2 },
      { z: -209.5, off: 24.1, cell: 'bait', yaw: Math.PI / 2 },
      { z: -244, off: 17.4, cell: 'marina', yaw: -Math.PI / 2 }
    ];
    spots.forEach(function (sp) {
      const x = path(sp.z, sp.off);
      if (!isFinite(x) || !dryLand(x, sp.z, 0.8)) return;
      let y = groundHeightAt(x, sp.z);
      if (bz && sp.z >= bz.z0 && sp.z <= bz.z1) {
        const lat = sp.off - 18;
        const wh = bz.waterHalf != null ? bz.waterHalf : bz.halfWidth;
        const lh = bz.landHalf != null ? bz.landHalf : bz.halfWidth;
        if (lat >= -wh && lat <= lh) y = CC.heightAt(path(sp.z, 18), sp.z) + deckOff;
      }
      ctx.builders.staticPosts.addBox(0x7c8585, 0.12, 2.7, 0.12, x, y + 1.35, sp.z, 0, sp.yaw, 0);
      addBillboardQuad(ctx.builders.roadSign, x, y + 2.35, sp.z, sp.yaw, 1.8, 0.9, cells[sp.cell], 0, 1);
      ctx.propCount++;
      ctx.roadSignCount = (ctx.roadSignCount || 0) + 1;
    });
  }
  function addNeonSign(ctx, labelCell, cx, cy, cz, yaw, w, h, phase) {
    // Dark sign-box backing slightly behind the glowing tubes so the neon
    // stays readable against bright water/sky while costing no extra draw call
    // (merged into the shared sign-post mesh).
    const nx = Math.sin(yaw), nz = Math.cos(yaw);
    ctx.builders.staticPosts.addBox(0x0f171e, w * 0.96, h * 0.92, 0.08,
      cx - nx * 0.075, cy, cz - nz * 0.075, 0, yaw, 0);
    addBillboardQuad(ctx.builders.neon, cx, cy, cz, yaw, w, h, uvCell(2, 2, labelCell), phase, 1);
    ctx.propCount++;
    ctx.neonCount = (ctx.neonCount || 0) + 1;
  }
  function placeRooftopDetails(ctx) {
    const rand = mulberry(0x700f7a11);
    const addTurbineAtLocal = function (cx, cz, rot, baseY, lx, lz, roofY) {
      const p = transformLocal(cx, cz, rot || 0, lx, lz);
      const y = baseY + roofY, phase = rand() * Math.PI * 2, sp = 2.4 + rand() * 2.2;
      const sc = 1.25;
      ctx.lists.turbineHousing.push({ x: p.x, y: y, z: p.z, ry: rand() * Math.PI, sx: sc, sy: sc, sz: sc });
      ctx.lists.turbineSpinner.push({ x: p.x, y: y + 0.46, z: p.z, ry: phase, phase: phase, speed: sp, sx: sc, sy: sc, sz: sc });
      ctx.turbineCount = (ctx.turbineCount || 0) + 1;
    };
    const addRadarAt = function (x, y, z, phase) {
      ctx.lists.radarDish.push({ x: x, y: y, z: z, ry: phase, phase: phase, speed: 0.35, sx: 1, sy: 1, sz: 1 });
      ctx.radarCount = (ctx.radarCount || 0) + 1;
    };
    const addBeaconAt = function (x, y, z) {
      ctx.lists.aviationBeacon.push({ x: x, y: y, z: z, ry: 0, sx: 1, sy: 1, sz: 1 });
      ctx.beaconCount = (ctx.beaconCount || 0) + 1;
    };
    const D = CC.Details || {};
    const defs = {
      'COASTAL FUEL': { w: 18, l: 12 }, 'SEASIDE DINER': { w: 20, l: 14 }, 'BAY HARDWARE': { w: 22, l: 14 }
    };
    if (D.businessSites) {
      D.businessSites.forEach(function (site) {
        const def = defs[site.name];
        if (!def) return;
        const base = groundHeightAt(site.x, site.z);
        const w = def.w, l = def.l, rot = site.rot || 0;
        addTurbineAtLocal(site.x, site.z, rot, base, -w * 0.3, -l * 0.26, 5.1);
        addTurbineAtLocal(site.x, site.z, rot, base, w * 0.3, -l * 0.26, 5.1);
        // The Seaside Diner's old rooftop corner sign is removed; its new
        // dedicated rooftop neon sign module replaces it.
        if (site.name !== 'SEASIDE DINER') {
          const nl = transformLocal(site.x, site.z, rot, w * 0.5 - 1.15, l * 0.5 + 0.16);
          addNeonSign(ctx, 0, nl.x, base + 5.95, nl.z, rot, 1.65, 0.88, rand() * 6);
          [-0.55, 0.55].forEach(function (dx) {
            const pp = transformLocal(site.x, site.z, rot, w * 0.5 - 1.15 + dx, l * 0.5 - 0.02);
            ctx.builders.staticPosts.addBox(0x242b2c, 0.1, 1.05, 0.1, pp.x, base + 5.56, pp.z, 0, rot, 0);
          });
        }
      });
    }
    const zones = CC.serviceZones ? CC.serviceZones() : {};
    if (zones && CC.ImageMap) {
      ['nightclub', 'pawn', 'liquor', 'postOffice', 'massage', 'gunStore'].forEach(function (name) {
        const q = zones[name];
        if (!q) return;
        const w = Math.min(name === 'postOffice' ? 28 : 24, q.w - 13);
        const bz = -Math.max(4, q.h * 0.16);
        const base = groundHeightAt(q.x, q.z);
        addTurbineAtLocal(q.x, q.z, 0, base, -(w * 0.5 - 2.1), bz - 2.4, 5.7);
        addTurbineAtLocal(q.x, q.z, 0, base, w * 0.5 - 2.1, bz - 2.4, 5.7);
      });
    }
    const realty = zones.realty;
    if (realty) {
      const base = groundHeightAt(realty.x, realty.z);
      addTurbineAtLocal(realty.x, realty.z, Math.PI, base, -7.4, -9.0, 5.275);
      addTurbineAtLocal(realty.x, realty.z, Math.PI, base, 7.4, -9.0, 5.275);
    }
    const motel = zones.motel;
    if (motel) {
      const base = groundHeightAt(motel.x, motel.z);
      addTurbineAtLocal(motel.x, motel.z, 0, base, -14.5, -10.4, 7.4);
      addTurbineAtLocal(motel.x, motel.z, 0, base, -8.5, -10.4, 7.4);
      addTurbineAtLocal(motel.x, motel.z, 0, base, 8.5, -11.2, 7.4);
      const nx = motel.x - 13.5, nz = motel.z - 3.86, ny = base + 8.45;
      addNeonSign(ctx, 1, nx, ny, nz, 0, 2.7, 1.15, rand() * 6);
      [-0.85, 0.85].forEach(function (dx) {
        ctx.builders.staticPosts.addBox(0x242326, 0.12, 2.1, 0.12, nx + dx, base + 7.35, nz - 0.08, 0, 0, 0);
      });
    }
    const treatment = zones.treatment;
    if (treatment) {
      const base = groundHeightAt(treatment.x, treatment.z);
      const cx = treatment.x - 31, cz = treatment.z + 32;
      addTurbineAtLocal(cx, cz, 0, base, -4.5, -2.5, 5.65);
      addTurbineAtLocal(cx, cz, 0, base, 4.5, -2.5, 5.65);
      addRadarAt(cx + 2.2, base + 5.65, cz + 1.2, 0.5);
    }
    const boatyard = zones.boatyard;
    if (boatyard) {
      const base = groundHeightAt(boatyard.x, boatyard.z);
      const cx = boatyard.x + 12, cz = boatyard.z + 21;
      addTurbineAtLocal(cx, cz, 0, base, -4.0, -2.0, 5.9);
      addTurbineAtLocal(cx, cz, 0, base, 4.0, -2.0, 5.9);
      addRadarAt(cx + 5.2, base + 5.9, cz + 1.8, 2.2);
      addTurbineAtLocal(boatyard.x - 5, boatyard.z + 21, 0, base, 0, 0, 3.22);
    }
    const port = zones.port;
    if (port) {
      const base = groundHeightAt(port.x, port.z);
      const cx = port.x - 30, cz = port.z - 8;
      addTurbineAtLocal(cx, cz, 0, base, -4.4, -4.2, 7.5);
      addTurbineAtLocal(cx, cz, 0, base, 4.4, -4.2, 7.5);
      addRadarAt(cx + 4.6, base + 7.5, cz - 5.8, 4.1);
      const path = D.boardwalkPath;
      if (path) {
        const shore = path(-250, 0), bx = shore + 2 + 3, bz = -242;
        // Bait shack roof top sits at pier deck (1.15) + 3.9; mount the sign
        // just above it with two short support posts.
        addNeonSign(ctx, 2, bx, 5.98, bz, 0, 2.5, 1.2, rand() * 6);
        [-0.75, 0.75].forEach(function (dx) {
          ctx.builders.staticPosts.addBox(0x3b3f41, 0.1, 1.0, 0.1, bx + dx, 5.5, bz - 0.08, 0, 0, 0);
        });
      }
    }
    // freestanding SURF neon near the south boardwalk entrance
    const path = D.boardwalkPath;
    if (path) {
      const z = -194.5, x = path(z, 25.6);
      if (isFinite(x) && dryLand(x, z, 1.0)) {
        const y = groundHeightAt(x, z);
        addNeonSign(ctx, 3, x, y + 5.4, z, -Math.PI / 2, 2.0, 1.0, rand() * 6);
        ctx.builders.staticPosts.addBox(0x353c3e, 0.16, 5.6, 0.16, x + 0.13, y + 2.8, z - 0.72, 0, 0, 0);
        ctx.builders.staticPosts.addBox(0x353c3e, 0.16, 5.6, 0.16, x + 0.13, y + 2.8, z + 0.72, 0, 0, 0);
        ctx.builders.staticPosts.addBox(0x353c3e, 0.12, 0.12, 1.3, x + 0.13, y + 4.95, z, 0, 0, 0);
      }
    }
    const waterTower = zones.waterTower;
    if (waterTower) addBeaconAt(waterTower.x, groundHeightAt(waterTower.x, waterTower.z) + 27.6, waterTower.z);
    const power = zones.powerStation;
    if (power) {
      const pb = groundHeightAt(power.x, power.z);
      [-30, 0, 30].forEach(function (dx) { addBeaconAt(power.x + dx, pb + 24.55, power.z - 18); });
    }
  }

  /* ---------- shoreline / docks / marine clutter ---------- */
  function addShoreProp(ctx, rand, x, z, type, r, sc) {
    if (!dryLand(x, z, 1.1)) return false;
    if (CC.roadClearance && CC.roadClearance(x, z, r + 0.2) < 0.35) return false;
    if (CC.pointInPaved && CC.pointInPaved(x, z, 0.25)) return false;
    if (inExcludedZone(x, z, 0.5)) return false;
    if (ctx.occupancy.blocked(x, z, r, { ignoreTypes: { fence: 1, tree: 1, palm: 1, rock: 1 } })) return false;
    ctx.lists[type].push({
      x: x, y: groundHeightAt(x, z), z: z, ry: rand() * Math.PI * 2,
      sx: sc || 1, sy: sc || 1, sz: sc || 1
    });
    ctx.occupancy.add(x, z, r);
    ctx.shoreClutterTotal++;
    return true;
  }
  function placeBoardwalkClutter(ctx) {
    const rand = mulberry(0x5a0e11f1);
    const path = CC.Details && CC.Details.boardwalkPath, pierZ = -250;
    if (!path) return;
    const deckOff = (CC.Details && CC.Details.boardwalkDeckOffset) || 1.07;
    for (let z = -337; z <= -204; z += 9) {
      if (Math.abs(z - pierZ) < 8 || rand() < 0.22) continue;
      if (BOARDWALK_LAMP_Z.some(function (lz) { return Math.abs(z - lz) < 1.9; })) continue;
      if (BOARDWALK_LIFE_RING_Z.some(function (lz) { return Math.abs(z - lz) < 1.8; })) continue;
      const cx = path(z, 18), x = path(z, 14.15);
      if (!isFinite(x)) continue;
      const y = CC.heightAt(cx, z) + deckOff + 0.005;
      const t = rand();
      if (t < 0.24) ctx.lists.crabTrap.push({ x: x, y: y, z: z, ry: rand() * 0.5 - 0.25, sx: 1, sy: 1, sz: 1 });
      else if (t < 0.45) ctx.lists.fishCrate.push({ x: x, y: y, z: z, ry: rand() * 0.6 - 0.3, sx: 1, sy: 1, sz: 1 });
      else if (t < 0.62) ctx.lists.ropeCoil.push({ x: x, y: y, z: z, ry: rand() * 6.28, sx: 1, sy: 1, sz: 1 });
      else if (t < 0.81) ctx.lists.rustyDrum.push({ x: x, y: y, z: z, ry: rand() * 6.28, sx: 1, sy: 1, sz: 1 });
      else {
        ctx.lists.crabTrap.push({ x: x, y: y, z: z, ry: rand() * 0.4, sx: 1, sy: 1, sz: 1 });
        ctx.lists.crabTrap.push({ x: x, y: y + 0.52, z: z + 0.05, ry: rand() * 0.4, sx: 1, sy: 1, sz: 1 });
      }
      ctx.shoreClutterTotal++;
    }
    BOARDWALK_LIFE_RING_Z.forEach(function (z) {
      const cx = path(z, 18), x = path(z, 14.35);
      if (!isFinite(x)) return;
      ctx.lists.lifeRingCabinet.push({
        x: x, y: CC.heightAt(cx, z) + deckOff + 0.005, z: z, ry: Math.PI / 2,
        sx: 0.92, sy: 0.92, sz: 0.92
      });
      ctx.shoreClutterTotal++;
    });
  }
  function placePierClutter(ctx) {
    const rand = mulberry(0x51e2c1a7);
    const path = CC.Details && CC.Details.boardwalkPath, pierZ = -250;
    if (!path) return;
    const shore = path(pierZ, 0), x0 = shore + 2;
    const x1 = Math.max((C.WORLD ? C.WORLD.minX + 5 : -500), x0 - 62);
    const deckY = PIER_DECK_TOP;
    for (let x = x0 - 9; x > x1 + 9; x -= 7.2) {
      const sideZ = ((Math.round(x) % 2) === 0) ? 1 : -1;
      const z = pierZ + sideZ * 4.12;
      if (rand() < 0.18) continue;
      const t = rand();
      if (t < 0.27) ctx.lists.crabTrap.push({ x: x, y: deckY, z: z, ry: rand() * 0.5 - 0.25, sx: 1, sy: 1, sz: 1 });
      else if (t < 0.5) ctx.lists.fishCrate.push({ x: x, y: deckY, z: z, ry: rand() * 0.5 - 0.25, sx: 1, sy: 1, sz: 1 });
      else if (t < 0.68) ctx.lists.ropeCoil.push({ x: x, y: deckY, z: z, ry: rand() * 6.28, sx: 1, sy: 1, sz: 1 });
      else if (t < 0.84) ctx.lists.rustyDrum.push({ x: x, y: deckY, z: z, ry: rand() * 6.28, sx: 1, sy: 1, sz: 1 });
      else ctx.lists.lifeRingCabinet.push({ x: x, y: deckY, z: z, ry: sideZ > 0 ? Math.PI : 0, sx: 0.8, sy: 0.8, sz: 0.8 });
      ctx.shoreClutterTotal++;
    }
    ctx.lists.lifeRingCabinet.push({ x: x0 - 5.5, y: deckY, z: pierZ + 4.1, ry: Math.PI, sx: 0.92, sy: 0.92, sz: 0.92 });
    ctx.shoreClutterTotal++;
    for (let x = x0 - 12; x > x1 + 6; x -= 11) {
      [-1, 1].forEach(function (sideZ) {
        const z = pierZ + sideZ * 6.9;
        if (!CC.coast || !CC.coast.isWater(x, z)) return;
        ctx.lists.mooringPiling.push({ x: x, y: C.SEA_LEVEL || 0, z: z, ry: rand() * 6.28, sx: 1, sy: 1, sz: 1 });
        ctx.lists.foamBelt.push({ x: x, y: (C.SEA_LEVEL || 0) + 0.14, z: z, ry: 0, sx: 2.0, sy: 1, sz: 1.5 });
        ctx.shoreClutterTotal++;
      });
    }
  }
  function placeMarinaJettiesClutter(ctx) {
    const rand = mulberry(0x3a21a0b5);
    const mar = CC.Details && CC.Details.marina;
    if (mar) {
      const sx = mar.x, z0 = mar.z, pierStart = sx + 4, pierEnd = sx - 40;
      for (let x = pierEnd + 7; x <= pierStart - 5; x += 10.5) {
        if (rand() < 0.25) continue;
        const sideZ = rand() < 0.5 ? 2.05 : -2.05, y = 1.25;
        if (rand() < 0.45) ctx.lists.fishCrate.push({ x: x, y: y, z: z0 + sideZ, ry: rand() * 0.5 - 0.25, sx: 0.9, sy: 0.9, sz: 0.9 });
        else if (rand() < 0.75) ctx.lists.crabTrap.push({ x: x, y: y, z: z0 + sideZ, ry: rand() * 0.5 - 0.25, sx: 0.9, sy: 0.9, sz: 0.9 });
        else ctx.lists.ropeCoil.push({ x: x, y: y, z: z0 + sideZ, ry: rand() * 6.28, sx: 1, sy: 1, sz: 1 });
        ctx.shoreClutterTotal++;
      }
      ctx.lists.lifeRingCabinet.push({ x: sx + 5.0, y: groundHeightAt(sx + 5.0, z0 + 4.7), z: z0 + 4.7, ry: -Math.PI / 2, sx: 0.95, sy: 0.95, sz: 0.95 });
      ctx.shoreClutterTotal++;
      [sx - 9, sx - 18, sx - 27, sx - 36].forEach(function (px) {
        [-1, 1].forEach(function (side) {
          const zc = z0 + side * 8.5;
          [-5.6, 5.6].forEach(function (dz) {
            const x = px - 1.9, z = zc + dz;
            if (!CC.coast || !CC.coast.isWater(x, z)) return;
            // Keep the boat spawn slip clear: no mooring piling may rise
            // through the player boat when it is selected at the marina.
            const sp = CC.marinaSpawn;
            if (sp && x > sp.x - 6.5 && x < sp.x + 6.5 && z > sp.z - 3.2 && z < sp.z + 3.2) return;
            if (x > -326 && x < -313 && z > 106 && z < 112) return;
            ctx.lists.mooringPiling.push({ x: x, y: C.SEA_LEVEL || 0, z: z, ry: rand() * 6.28, sx: 1.05, sy: 1.1, sz: 1.05 });
            ctx.lists.foamBelt.push({ x: x, y: (C.SEA_LEVEL || 0) + 0.14, z: z, ry: 0, sx: 1.9, sy: 1, sz: 1.4 });
            ctx.shoreClutterTotal++;
          });
        });
      });
    }
    const shoreAt = CC.coast && CC.coast.westLine ? CC.coast.westLine : function () { return -300; };
    [-180, -125, 250, 310].forEach(function (z, i) {
      const shore = shoreAt(z), length = i % 2 ? 22 : 28, x0j = shore + 2, x1j = shore - length;
      if (CC.ImageMap && CC.ImageMap.inZone && CC.ImageMap.inZone((x0j + x1j) * 0.5, z, 'pier')) return;
      const cx = x1j + 8, y = 1.35;
      if (rand() < 0.8) ctx.lists.crabTrap.push({ x: cx, y: y, z: z + 1.4, ry: 0.2, sx: 0.9, sy: 0.9, sz: 0.9 });
      if (rand() < 0.75) ctx.lists.fishCrate.push({ x: cx + 2.4, y: y, z: z - 1.45, ry: -0.1, sx: 0.9, sy: 0.9, sz: 0.9 });
      if (rand() < 0.55) ctx.lists.ropeCoil.push({ x: cx + 4.2, y: y, z: z + 1.2, ry: rand() * 6.28, sx: 1, sy: 1, sz: 1 });
      ctx.shoreClutterTotal += 3;
    });
  }
  function placeShorelineWest(ctx) {
    const rand = mulberry(0x5a0e11f1);
    const W = C.WORLD || { minX: -350, maxX: 450, minZ: -360, maxZ: 330 };
    for (let z = W.minZ - 20; z <= W.maxZ + 20; z += 6.4) {
      const wx = CC.coast ? CC.coast.westLine(z) : W.minX;
      const x = wx + 1.2 + rand() * 2.8, zz = z + (rand() - 0.5) * 5, r = rand();
      if (r < 0.36) addShoreProp(ctx, rand, x, zz, 'riprapBoulder', 0.7, 0.75 + rand() * 0.9);
      else if (r < 0.56) addShoreProp(ctx, rand, x + 0.8, zz, 'driftwoodLog', 0.7, 0.8 + rand() * 0.5);
      else if (r < 0.65) addShoreProp(ctx, rand, x + 0.4, zz, 'ropeCoil', 0.5, 0.8);
      else if (r < 0.76) addShoreProp(ctx, rand, x + 1.0, zz, 'crabTrap', 0.55, 0.8);
      else if (r < 0.84) addShoreProp(ctx, rand, x + 0.9, zz, 'rustyDrum', 0.5, 0.8);
      else if (r < 0.9) addShoreProp(ctx, rand, x + 0.6, zz, 'fishCrate', 0.5, 0.82);
      if (rand() < 0.44) {
        const fx = wx - 0.35 - rand() * 0.5, fz = z + (rand() - 0.5) * 6;
        if (CC.coast && CC.coast.isWater(fx, fz)) {
          ctx.lists.foamBelt.push({ x: fx, y: (C.SEA_LEVEL || 0) + 0.14, z: fz, ry: rand() * 0.5 - 0.25, sx: 2.2 + rand() * 2.2, sy: 1, sz: 0.9 + rand() * 0.7 });
        }
      }
    }
  }
  function placeShorelineSouth(ctx) {
    const rand = mulberry(0x5a0e5017);
    const W = C.WORLD || { minX: -350, maxX: 450, minZ: -360, maxZ: 330 };
    for (let x = W.minX - 20; x <= W.maxX + 20; x += 7.6) {
      const sz = CC.coast ? CC.coast.southLine(x) : W.maxZ;
      const z = sz - (1.2 + rand() * 2.8), xx = x + (rand() - 0.5) * 6, r = rand();
      if (r < 0.38) addShoreProp(ctx, rand, xx, z, 'riprapBoulder', 0.72, 0.75 + rand() * 0.95);
      else if (r < 0.58) addShoreProp(ctx, rand, xx, z - 0.7, 'driftwoodLog', 0.72, 0.8 + rand() * 0.5);
      else if (r < 0.67) addShoreProp(ctx, rand, xx, z - 0.3, 'ropeCoil', 0.5, 0.8);
      else if (r < 0.77) addShoreProp(ctx, rand, xx, z - 0.8, 'fishCrate', 0.55, 0.82);
      else if (r < 0.85) addShoreProp(ctx, rand, xx, z - 0.7, 'rustyDrum', 0.5, 0.8);
      else if (r < 0.91) addShoreProp(ctx, rand, xx, z - 0.6, 'crabTrap', 0.55, 0.8);
      if (rand() < 0.44) {
        const fz = sz + 0.35 + rand() * 0.5, fx = x + (rand() - 0.5) * 6;
        if (CC.coast && CC.coast.isWater(fx, fz)) {
          ctx.lists.foamBelt.push({ x: fx, y: (C.SEA_LEVEL || 0) + 0.14, z: fz, ry: rand() * 0.4, sx: 2.2 + rand() * 2.2, sy: 1, sz: 0.9 + rand() * 0.7 });
        }
      }
    }
  }

  /* ---------- finalize instanced / merged meshes ---------- */
  function matrixFromEntry(e) {
    _e.set(0, e.ry || 0, 0); _q.setFromEuler(_e);
    _m4.compose(_v1.set(e.x || 0, e.y || 0, e.z || 0), _q,
      _v2.set(e.sx == null ? 1 : e.sx, e.sy == null ? 1 : e.sy, e.sz == null ? 1 : e.sz));
    return _m4;
  }
  function emitInstances(ctx, name, geometry, material, list, dynamic) {
    if (!list || !list.length) { state.stats.layers[name] = 0; return null; }
    // Static instance layers used to be one world-spanning InstancedMesh with
    // frustumCulled=false, so every lamp/meter/trash bag on the whole map was
    // submitted every frame. Split them into 160 m spatial tiles and let the
    // frustum cull whole tiles; vertices, materials and instance transforms
    // are identical to the original single mesh.
    if (!dynamic && list.length > 1) {
      const TILE = 100000; // single static InstancedMesh per layer; per-instance culled
      const buckets = new Map();
      const mats = [];
      for (let i = 0; i < list.length; i++) {
        const m = matrixFromEntry(list[i]);
        mats.push(m);
        const px = m.elements[12], pz = m.elements[14];
        const key = Math.floor(px / TILE) + '|' + Math.floor(pz / TILE);
        let b = buckets.get(key);
        if (!b) { b = []; buckets.set(key, b); }
        b.push(i);
      }
      if (buckets.size > 1) {
        const out = [];
        buckets.forEach(function (indices, key) {
          const mesh = new THREE.InstancedMesh(geometry, material, indices.length);
          mesh.name = 'PSXDetail_' + name + '_' + key;
          for (let k = 0; k < indices.length; k++) mesh.setMatrixAt(k, mats[indices[k]]);
          mesh.instanceMatrix.needsUpdate = true;
          mesh.castShadow = false; mesh.receiveShadow = false;
          mesh.frustumCulled = true;
          mesh.matrixAutoUpdate = false;
          if (typeof mesh.computeBoundingSphere === 'function') mesh.computeBoundingSphere();
          ctx.scene.add(mesh); ctx.meshes.push(mesh); ctx.drawables.push(mesh);
          out.push(mesh);
        });
        state.stats.layers[name] = list.length;
        return out[0] || null;
      }
    }
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    mesh.name = 'PSXDetail_' + name;
    for (let i = 0; i < list.length; i++) mesh.setMatrixAt(i, matrixFromEntry(list[i]));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.frustumCulled = dynamic ? false : true;
    mesh.matrixAutoUpdate = false;
    if (dynamic) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    else if (typeof mesh.computeBoundingSphere === 'function') mesh.computeBoundingSphere();
    ctx.scene.add(mesh); ctx.meshes.push(mesh); ctx.drawables.push(mesh);
    state.stats.layers[name] = list.length;
    return mesh;
  }
  function emitStaticPosts(ctx) {
    const b = ctx.builders.staticPosts;
    if (!b.pos.length) return;
    const mesh = new THREE.Mesh(b.build(), state.mats.prop);
    mesh.name = 'PSXDetail_StaticSignPosts';
    mesh.castShadow = false; mesh.receiveShadow = false; mesh.matrixAutoUpdate = false;
    ctx.scene.add(mesh); ctx.meshes.push(mesh); ctx.drawables.push(mesh);
    state.stats.layers.staticPosts = 1;
  }
  function emitTexMesh(ctx, name, builder, material) {
    if (!builder.pos.length) return null;
    const mesh = new THREE.Mesh(builder.build(), material);
    mesh.name = 'PSXDetail_' + name;
    mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.frustumCulled = true; mesh.matrixAutoUpdate = false;
    ctx.scene.add(mesh); ctx.meshes.push(mesh); ctx.drawables.push(mesh);
    state.stats.layers[name] = 1;
    return mesh;
  }
  function emitWires(ctx) {
    const names = ['WiresSouth', 'WiresNorth'];
    for (let i = 0; i < 2; i++) {
      const b = ctx.wireBuckets[i];
      if (!b.pos.length) continue;
      const mesh = new THREE.Mesh(b.build(), state.mats.wire);
      mesh.name = 'PSXDetail_' + names[i];
      mesh.castShadow = false; mesh.receiveShadow = false; mesh.matrixAutoUpdate = false;
      ctx.scene.add(mesh); ctx.meshes.push(mesh); ctx.drawables.push(mesh);
      state.stats.layers[names[i]] = 1;
    }
  }
  function emitDecals(ctx, bucketIdx) {
    const b = ctx.decalBuckets[bucketIdx];
    if (!b.pos.length) return;
    const mesh = new THREE.Mesh(b.build(), state.mats.decal);
    mesh.name = 'PSXDetail_Decals_' + bucketIdx;
    mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.matrixAutoUpdate = false; mesh.renderOrder = 1;
    ctx.scene.add(mesh); ctx.meshes.push(mesh); ctx.drawables.push(mesh);
    state.stats.layers['decals_' + bucketIdx] = 1;
  }

  /* ---------- task graph ---------- */
  function createTasks(scene, opts) {
    const ctx = initDetailCtx(scene);
    const tasks = [];
    const add = function (name, fn) { tasks.push({ name: 'psxdetail:' + name, run: fn }); };
    state.textures = {};
    registerTextures(add);
    add('materials', function () { state.mats = buildMaterials(); });
    registerPropGeometries(add, ctx);
    add('vehicleLayer', function () { initVehicleLayer(ctx); });
    add('occupancy:env', function () { prepareOccupancyEnv(ctx); });
    const occKids = (ctx.scene && ctx.scene.children) ? ctx.scene.children.length : 0;
    const OCC_CHUNK = 900;
    for (let from = 0, ci = 0; from < occKids; from += OCC_CHUNK, ci++) {
      (function (a, b) {
        add('occupancy:scene:' + ci, function () { prepareOccupancySceneChunk(ctx, a, b); });
      })(from, Math.min(occKids, from + OCC_CHUNK));
    }
    add('occupancy:reserve', function () { prepareOccupancyReserve(ctx); });
    const occObs = (CC.World && CC.World.obstacles) ? CC.World.obstacles.length : 0;
    const OBS_CHUNK = 1500;
    for (let from = 0, oi = 0; from < occObs; from += OBS_CHUNK, oi++) {
      (function (a, b) {
        add('occupancy:obstacles:' + oi, function () { prepareOccupancyObstacleChunk(ctx, a, b); });
      })(from, Math.min(occObs, from + OBS_CHUNK));
    }
    const roads = ((opts && opts.roads) || CC.roadDefs || []).filter(function (r) { return r && r.type === 'paved'; });
    roads.forEach(function (road, ri) { add('utility:' + ri, function () { placeUtilityPolesRoad(ctx, road, ri); }); });
    roads.forEach(function (road, ri) { add('lamps:' + ri, function () { placeRoadLampsRoad(ctx, road, ri); }); });
    add('coastalLamps', function () { placeCoastalLamps(ctx); });
    add('busShelters', function () { placeBusShelters(ctx); });
    add('jerseyBarriers', function () { placeJerseyBarriers(ctx); });
    roads.forEach(function (road, ri) { add('clutter:' + ri, function () { placeStreetClutterRoad(ctx, road, ri); }); });
    add('streetRubbish', function () { placeStreetRubbish(ctx); });
    add('sketchfabStreet', function () { placeDeadEndSigns(ctx); placeSketchfabFenceRuns(ctx); });
    add('decals:service', function () { placeServiceFoundationDecals(ctx); });
    const BCOUNT = (CC.World && CC.World.imageBuildings) ? CC.World.imageBuildings.length : 0;
    const CHUNK = 16;
    for (let from = 0, ci = 0; from < BCOUNT; from += CHUNK, ci++) {
      (function (a, b) { add('decals:foundation:' + ci, function () { placeFoundationDecalsChunk(ctx, a, b); }); })(from, Math.min(BCOUNT, from + CHUNK));
    }
    let fenceTotal = 0;
    const allObsForFence = (CC.World && CC.World.obstacles) || [];
    for (let fi = 0; fi < allObsForFence.length; fi++) {
      if (allObsForFence[fi] && allObsForFence[fi].type === 'fence') fenceTotal++;
    }
    const FENCE_CHUNK = 30;
    for (let ff = 0, fc = 0; ff < fenceTotal; ff += FENCE_CHUNK, fc++) {
      (function (a, b) { add('decals:fence' + fc, function () { placeFenceDecalsChunk(ctx, a, b); }); })(ff, Math.min(fenceTotal, ff + FENCE_CHUNK));
    }
    for (let sp = 0; sp < 3; sp++) {
      (function (part) { add('decals:shoreW' + part, function () { placeShoreDecalsWest(ctx, part, 3); }); })(sp);
    }
    for (let sp = 0; sp < 3; sp++) {
      (function (part) { add('decals:shoreS' + part, function () { placeShoreDecalsSouth(ctx, part, 3); }); })(sp);
    }
    add('decals:shoreDeck', function () { placeShoreDecalsDeck(ctx); });
    add('decals:bridges', function () { placeBridgeDecals(ctx); });
    roads.forEach(function (road, ri) { add('decals:road:' + ri, function () { addRoadWearDecalsRoad(ctx, road, ri); }); });
    add('decals:oil', function () { placeOilPuddles(ctx); });
    add('decals:litter', function () { placeLitterDecals(ctx); });
    add('billboards', function () { placeBillboards(ctx); });
    roads.forEach(function (road, ri) { add('roadSigns:' + ri, function () { placeRoadSignsRoad(ctx, road, ri); }); });
    add('boardwalkSigns', function () { placeBoardwalkDirectionSigns(ctx); });
    add('rooftop', function () { placeRooftopDetails(ctx); });
    add('shore:boardwalk', function () { placeBoardwalkClutter(ctx); });
    add('shore:pier', function () { placePierClutter(ctx); });
    add('shore:marina', function () { placeMarinaJettiesClutter(ctx); });
    add('shore:west', function () { placeShorelineWest(ctx); });
    add('shore:south', function () { placeShorelineSouth(ctx); });

    const rows = [
      ['hydrant', 'hydrant', 'prop'], ['parkingMeter', 'parkingMeter', 'prop'],
      ['trashCan', 'trashCan', 'prop'], ['trashBag', 'trashBag', 'prop'], ['newspaperBox', 'newspaperBox', 'prop'],
      ['payphone', 'payphone', 'prop'], ['bench', 'bench', 'prop'],
      ['bikeRack', 'bikeRack', 'prop'], ['mailBox', 'mailBox', 'prop'],
      ['sandwichFrame', 'sandwichFrame', 'prop'], ['sandwichFace', 'sandwichFace', 'sandwich'],
      ['busShelter', 'busShelter', 'prop'], ['jerseyBarrier', 'jerseyBarrier', 'prop'],
      ['cobraLamp', 'cobraLamp', 'prop'], ['coastalLamp', 'coastalLamp', 'prop'],
      ['lampBulb', 'lampBulb', 'lampBulb'], ['lampPool', 'lampPool', 'lampPool'],
      ['utilityPole', 'utilityPole', 'prop'], ['turbineHousing', 'turbineHousing', 'prop'],
      ['turbineSpinner', 'turbineSpinner', 'prop'], ['radarDish', 'radarDish', 'prop'],
      ['aviationBeacon', 'aviationBeacon', 'beacon'], ['mooringPiling', 'mooringPiling', 'prop'],
      ['ropeCoil', 'ropeCoil', 'prop'], ['rustyDrum', 'rustyDrum', 'prop'],
      ['crabTrap', 'crabTrap', 'prop'], ['fishCrate', 'fishCrate', 'prop'],
      ['lifeRingCabinet', 'lifeRingCabinet', 'prop'], ['riprapBoulder', 'riprapBoulder', 'prop'],
      ['driftwoodLog', 'driftwoodLog', 'prop'], ['foamBelt', 'foamBelt', 'foam']
    ];
    rows.forEach(function (row) {
      const name = row[0], gkey = row[1], mkey = row[2];
      add('emit:' + name, function () {
        if (name === 'rustyDrum' && queueSketchfabList(ctx, name, 'psx_street_barrel', 1)) {
          // PSX Street Pack rusty barrel (low-poly, 128px texture).
          return;
        }
        if (name === 'fishCrate') {
          // Repeatable harbor clutter: swap loose crates for the low-poly
          // Sketchfab crate-and-barrel cluster, instanced with shared materials.
          if (queueSketchfabList(ctx, name, 'psx_crates_barrels', 0.56)) return;
        }
        if (name === 'utilityPole') {
          // PSX wood utility pole (Utility Infrastructure pack, LOD2).
          if (queueSketchfabList(ctx, name, 'psx_utility_pole', 1)) return;
        }
        const geometry = ctx.geoms[gkey], material = state.mats[mkey], list = ctx.lists[name];
        if (name === 'turbineSpinner') {
          const mesh = emitInstances(ctx, name, geometry, material, list, true);
          state.anim.turbineMesh = mesh; state.anim.turbineList = list;
          return;
        }
        if (name === 'radarDish') {
          const mesh = emitInstances(ctx, name, geometry, material, list, true);
          state.anim.radarMesh = mesh; state.anim.radarList = list;
          return;
        }
        emitInstances(ctx, name, geometry, material, list, false);
      });
    });
    add('emit:staticPosts', function () { emitStaticPosts(ctx); });
    add('emit:billboards', function () { emitTexMesh(ctx, 'Billboards', ctx.builders.billboard, state.mats.billboard); });
    add('emit:roadSigns', function () { emitTexMesh(ctx, 'RoadSigns', ctx.builders.roadSign, state.mats.sign); });
    add('emit:neon', function () { emitTexMesh(ctx, 'NeonSigns', ctx.builders.neon, state.mats.neon); });
    add('emit:wires', function () { emitWires(ctx); });
    add('emit:decals0', function () { emitDecals(ctx, 0); });
    add('emit:decals1', function () { emitDecals(ctx, 1); });
    add('emit:decals2', function () { emitDecals(ctx, 2); });
    add('emit:decals3', function () { emitDecals(ctx, 3); });
    add('finalize', function () { finalizeBuild(ctx); });
    return { tasks: tasks, ctx: ctx };
  }

  /* ---------- animation / update ---------- */
  function resolveNight(timeOfDayState) {
    if (timeOfDayState && typeof timeOfDayState === 'object') {
      if (typeof timeOfDayState.night === 'number') return clamp(timeOfDayState.night, 0, 1);
      if (typeof timeOfDayState.timeOfDay === 'number') return resolveNight(timeOfDayState.timeOfDay);
    }
    if (typeof timeOfDayState === 'number') {
      const angle = (timeOfDayState - 0.25) * Math.PI * 2;
      return clamp((-Math.sin(angle) - 0.02) / 0.35, 0, 1);
    }
    return CC.Weather ? clamp(CC.Weather.night || 0, 0, 1) : 0;
  }
  function finalizeBuild(ctx) {
    const st = state.stats;
    if (CC.World && CC.World.obstacles && ctx.newObstacles && ctx.newObstacles.length) {
      for (let i = 0; i < ctx.newObstacles.length; i++) CC.World.obstacles.push(ctx.newObstacles[i]);
    }
    st.layers.busShelters = ctx.lists.busShelter.length;
    st.layers.jerseyBarriers = ctx.lists.jerseyBarrier.length + (ctx.sketchfabJerseyCount || 0);
    st.layers.turbines = ctx.turbineCount || 0;
    if (ctx.sketchfabCounts) {
      st.sketchfabStreet = Object.assign({}, ctx.sketchfabCounts);
      st.sketchfabStreet.fences = ctx.sketchfabFences || 0;
      st.sketchfabStreet.deadEndSigns = ctx.sketchfabDeadEndSigns || 0;
      st.sketchfabStreet.cones = ctx.sketchfabCones || 0;
    }
    st.layers.radarDishes = ctx.radarCount || 0;
    st.layers.aviationBeacons = ctx.beaconCount || 0;
    st.layers.neonSigns = ctx.neonCount || 0;
    st.billboards = ctx.billboardCount || 0;
    st.roadSigns = ctx.roadSignCount || 0;
    st.neonSigns = ctx.neonCount || 0;
    st.turbines = ctx.turbineCount || 0;
    st.radarDishes = ctx.radarCount || 0;
    st.aviationBeacons = ctx.beaconCount || 0;
    st.busShelters = ctx.busShelterCount || 0;
    st.jerseyBarriers = ctx.jerseyCount || 0;
    st.wireSpans = ctx.wireSpans || 0;
    st.serviceDrops = ctx.serviceDrops || 0;
    st.crosswalks = ctx.crosswalks || 0;
    st.shoreClutter = ctx.shoreClutterTotal || 0;
    st.decalQuads = ctx.decalCount;
    st.propCount = ctx.propCount;
    st.drawCalls = ctx.drawables.length;
    st.meshes = ctx.drawables.length;
    st.vehiclesTracked = state.vehicles.length;
    state.anim.turbineMesh = state.anim.turbineMesh || null;
    state.anim.turbineList = state.anim.turbineList || [];
    state.anim.radarMesh = state.anim.radarMesh || null;
    state.anim.radarList = state.anim.radarList || [];
    updateAnimatedMeshes(0, 0, resolveNight(CC.Weather));
  }

  function updateAnimatedMeshes(dt, elapsed, night) {
    const mats = state.mats;
    if (!mats) return;
    const ease = clamp(night, 0, 1);
    if (mats.lampBulb) mats.lampBulb.emissiveIntensity = 0.12 + ease * 3.0;
    if (mats.lampPool) mats.lampPool.opacity = ease * 0.58;
    if (mats.billboard) mats.billboard.emissiveIntensity = 0.1 + ease * 0.34;
    if (mats.sign) mats.sign.emissiveIntensity = 0.07 + ease * 0.32;
    if (mats.headGlow) mats.headGlow.emissiveIntensity = 0.1 + ease * 2.7;
    if (mats.tailGlow) mats.tailGlow.emissiveIntensity = 0.05 + ease * 2.2;
    if (mats.beacon) {
      const blink = 0.5 + 0.5 * Math.sin(elapsed * 3.2);
      const k = 0.22 + (blink > 0.55 ? 1 : 0.18) * (0.25 + ease * 0.85);
      mats.beacon.color.setRGB(k, k, k);
    }
    if (mats.neon) {
      mats.neon.uniforms.uTime.value = elapsed;
      mats.neon.uniforms.uNight.value = ease;
    }
    const anim = state.anim;
    if (anim.turbineMesh && anim.turbineList && anim.turbineList.length) {
      const mesh = anim.turbineMesh, list = anim.turbineList;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        _e.set(0, (e.phase || 0) + elapsed * (e.speed || 2.5), 0); _q.setFromEuler(_e);
        _m4.compose(_v1.set(e.x, e.y, e.z), _q,
          _v2.set(e.sx == null ? 1 : e.sx, e.sy == null ? 1 : e.sy, e.sz == null ? 1 : e.sz));
        mesh.setMatrixAt(i, _m4);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (anim.radarMesh && anim.radarList && anim.radarList.length) {
      const mesh = anim.radarMesh, list = anim.radarList;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        _e.set(0, (e.phase || 0) + elapsed * (e.speed || 0.3), 0); _q.setFromEuler(_e);
        _m4.compose(_v1.set(e.x, e.y, e.z), _q,
          _v2.set(e.sx == null ? 1 : e.sx, e.sy == null ? 1 : e.sy, e.sz == null ? 1 : e.sz));
        mesh.setMatrixAt(i, _m4);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    // vehicle overlays
    const vm = state.vehicleMeshes, entries = state.vehicles;
    if (entries && state.stats) state.stats.vehiclesTracked = entries.length;
    if (vm && entries && entries.length) {
      let nPlate = 0, nHead = 0, nTail = 0, nRust = 0;
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        if (nPlate >= VEHICLE_CAP) break;
        const g = e.group;
        if (!g || !g.parent || !g.visible) continue;
        // Instance overlays live in the root scene, so use the full world
        // transform of the tilt (not group-local matrices). Static lot cars
        // sit under translated/rotated site groups; local matrices left
        // their lights floating at the site origin / wrong rotation.
        e.tilt.updateWorldMatrix(true, false);
        _m4b.copy(e.tilt.matrixWorld);
        _m4.multiplyMatrices(_m4b, e.plateLocal); vm.plate.setMatrixAt(nPlate++, _m4);
        _m4.multiplyMatrices(_m4b, e.headLocal); vm.head.setMatrixAt(nHead++, _m4);
        _m4.multiplyMatrices(_m4b, e.tailLocal); vm.tail.setMatrixAt(nTail++, _m4);
        if (e.rustLocal) { _m4.multiplyMatrices(_m4b, e.rustLocal); vm.rust.setMatrixAt(nRust++, _m4); }
      }
      const applyCount = function (mesh, count) {
        mesh.count = count; mesh.visible = count > 0;
        if (count > 0) mesh.instanceMatrix.needsUpdate = true;
      };
      applyCount(vm.plate, nPlate); applyCount(vm.head, nHead); applyCount(vm.tail, nTail);
      applyCount(vm.rust, nRust);
      state.stats.layers.vehiclePlates = nPlate;
      state.stats.layers.vehicleRoofRacks = 0;
      state.stats.layers.vehicleRustPatches = nRust;
      state.stats.layers.vehicleHeadlights = nHead;
      state.stats.layers.vehicleTailLights = nTail;
    }
  }

  function update(dt, elapsedTime, timeOfDayState) {
    if (!state.built || !state.anim) return 0;
    const t = elapsedTime == null ? (CC.Game ? CC.Game.time || 0 : 0) : elapsedTime;
    const night = resolveNight(timeOfDayState);
    updateAnimatedMeshes(dt || 0, t, night);
    return night;
  }

  function resetForBuild(scene, opts) {
    state.scene = scene;
    state.opts = opts || {};
    state.ctx = null; state.mats = null; state.textures = {};
    state.vehicleMeshes = null;
    state.anim = { turbineMesh: null, turbineList: [], radarMesh: null, radarList: [], neonMat: null };
    state.stats = {
      layers: {}, buildMs: 0, chunks: 0, tasks: 0, drawCalls: 0, meshes: 0,
      propCount: 0, decalQuads: 0, wireSpans: 0, serviceDrops: 0,
      busShelters: 0, jerseyBarriers: 0, billboards: 0, roadSigns: 0,
      neonSigns: 0, turbines: 0, radarDishes: 0, aviationBeacons: 0,
      crosswalks: 0, shoreClutter: 0, vehiclesTracked: 0
    };
  }

  function buildSync(scene, opts) {
    if (state.built || state.building) return state.stats;
    state.building = true;
    resetForBuild(scene, opts);
    const pack = createTasks(scene, opts);
    const t0 = _now();
    for (let i = 0; i < pack.tasks.length; i++) pack.tasks[i].run();
    state.stats.tasks = pack.tasks.length;
    state.stats.chunks = 1;
    state.stats.buildMs = Math.round(_now() - t0);
    state.built = true; state.building = false;
    if (typeof console !== 'undefined' && console.info) {
      console.info('[PSXDetailPass] built ' + state.stats.propCount + ' props, ' +
        state.stats.decalQuads + ' decals, ' + state.stats.drawCalls + ' draw layers in ' +
        state.stats.buildMs + ' ms');
    }
    return state.stats;
  }

  async function buildAsync(scene, opts) {
    opts = opts || {};
    if (state.built) return state.stats;
    if (state.building) {
      while (state.building) await new Promise(function (r) { setTimeout(r, 16); });
      return state.stats;
    }
    state.building = true;
    resetForBuild(scene, opts);
    const pack = createTasks(scene, opts);
    const tasks = pack.tasks, total = tasks.length;
    const budget = opts.budgetMs == null ? 9 : opts.budgetMs;
    const t0 = _now();
    let i = 0, chunks = 0, cpuMs = 0, maxTaskMs = 0, slowest = '';
    const slowTasks = [];
    while (i < total) {
      const slice = _now();
      while (i < total) {
        const task = tasks[i++];
        const ts = _now();
        task.run();
        const td = _now() - ts;
        cpuMs += td;
        if (td > maxTaskMs) { maxTaskMs = td; slowest = task.name; }
        if (td >= 2) slowTasks.push({ name: task.name, ms: Math.round(td * 10) / 10 });
        if (_now() - slice >= budget) break;
      }
      chunks++;
      if (opts.onProgress) {
        try { opts.onProgress(i, total, tasks[Math.min(total - 1, i - 1)].name); } catch (e) {}
      }
      if (i < total) {
        if (CC.yieldToBrowser) await CC.yieldToBrowser();
        else await new Promise(function (r) { setTimeout(r, 0); });
      }
    }
    state.stats.tasks = total;
    state.stats.chunks = chunks;
    state.stats.cpuMs = Math.round(cpuMs);
    state.stats.maxTaskMs = Math.round(maxTaskMs * 10) / 10;
    state.stats.slowestTask = slowest;
    slowTasks.sort(function (a, b) { return b.ms - a.ms; });
    state.stats.slowTasks = slowTasks.slice(0, 14);
    state.stats.buildMs = Math.round(_now() - t0);
    state.built = true; state.building = false;
    if (typeof console !== 'undefined' && console.info) {
      console.info('[PSXDetailPass] built ' + state.stats.propCount + ' props, ' +
        state.stats.decalQuads + ' decals, ' + state.stats.drawCalls + ' draw layers in ' +
        state.stats.buildMs + ' ms / ' + chunks + ' slices');
    }
    return state.stats;
  }

  /* ---------- public API ---------- */
  const Pass = (CC.PSXDetailPass = {
    pureStaticMode: true,
    init: function (opts) {
      if (opts && opts.scene) return buildSync(opts.scene, opts);
      if (opts && opts.isObject3D) return buildSync(opts, arguments[1] || {});
      return state.stats;
    },
    initAsync: function (opts) {
      if (opts && opts.scene) return buildAsync(opts.scene, opts);
      if (opts && opts.isObject3D) return buildAsync(opts, arguments[1] || {});
      return Promise.resolve(state.stats);
    },
    buildAsync: buildAsync,
    buildSync: buildSync,
    update: update,
    getStats: function () { return state.stats; },
    getVehicles: function () { return state.vehicles; },
    replaceVehicleVisual: replaceVehicleVisual
  });
  Object.defineProperty(Pass, 'ready', {
    get: function () { return !!state.built; }, set: function () {}, configurable: true
  });
  Object.defineProperty(Pass, 'drawCalls', {
    get: function () { return state.stats ? state.stats.drawCalls : 0; }, configurable: true
  });
  Object.defineProperty(Pass, 'stats', {
    get: function () { return state.stats; }, configurable: true
  });
  CC.initEnvironmentalDetails = function (opts) {
    if (opts && opts.scene) return Pass.initAsync(opts);
    if (opts && opts.isObject3D) return Pass.initAsync(opts, arguments[1] || {});
    return Promise.resolve(state.stats);
  };
  CC.updateEnvironmentalDetails = function (dt, elapsedTime, timeOfDayState) {
    return update(dt, elapsedTime, timeOfDayState);
  };
  installVehicleFactoryHook();
})();
