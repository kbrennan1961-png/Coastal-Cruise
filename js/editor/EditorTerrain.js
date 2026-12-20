/* Coastal Cruise Map Editor - non-destructive terrain stack, edge falloff,
   biome paint mask, sculpt grid, probe readout and terrain/water debug overlay. */
(function () {
  'use strict';
  const CC = (window.CC = window.CC || {});

  const STACK_DEFAULT = ['water', 'beach', 'grass', 'dirt', 'rock', 'roads'];
  const STACK_LABELS = {
    water: 'Water', beach: 'Beach / Sand', grass: 'Grass', dirt: 'Dirt', rock: 'Rock', roads: 'Roads'
  };
  const CURVES = {
    linear: function (t) { return t; },
    smoothstep: function (t) { return t * t * (3 - 2 * t); },
    'ease-out': function (t) { return 1 - (1 - t) * (1 - t); },
    quad: function (t) { return t * t; }
  };
  const CURVE_OPTIONS = ['linear', 'smoothstep', 'ease-out'];
  const BIOME_LIST = ['grass', 'dirt', 'sand', 'wetsand', 'rock'];
  const BIOME_LABELS = {
    grass: 'Grass', dirt: 'Dirt', sand: 'Sand', wetsand: 'Wet Sand', rock: 'Rock',
    water: 'Water', beach: 'Beach', land: 'Land', roads: 'Roads', none: 'None'
  };
  const CODE_BY_BIOME = { grass: 1, dirt: 2, sand: 3, wetsand: 4, rock: 5 };
  const BIOME_BY_CODE = { 0: null, 1: 'grass', 2: 'dirt', 3: 'sand', 4: 'wetsand', 5: 'rock' };
  const BIOME_RGB = {
    grass: [79, 154, 74], dirt: [138, 107, 74], sand: [224, 207, 150],
    wetsand: [185, 160, 110], rock: [139, 143, 150],
    water: [47, 143, 216], beach: [231, 213, 154], land: [183, 169, 138],
    roads: [90, 90, 96], sand2: [214, 194, 146]
  };
  const TYPE_RGB = {
    water: [47, 143, 216], beach: [231, 213, 154], grass: [111, 176, 106],
    land: [183, 169, 138], dirt: [138, 107, 74], rock: [139, 143, 150],
    sand: [224, 207, 150], roads: [90, 90, 96]
  };

  const boundsCache = new WeakMap();
  let probeSerial = 0;

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function num(v, fb) { const n = Number(v); return Number.isFinite(n) ? n : fb; }

  function typeStackLayer(type) {
    switch (type) {
      case 'water': return 'water';
      case 'beach': case 'sand': case 'wetsand': return 'beach';
      case 'grass': return 'grass';
      case 'dirt': return 'dirt';
      case 'rock': return 'rock';
      case 'roads': case 'road': return 'roads';
      default: return 'grass';
    }
  }

  function areaToBiome(type) {
    if (type === 'sand') return 'sand';
    if (type === 'beach') return 'beach';
    if (type === 'water') return 'water';
    if (type === 'dirt') return 'dirt';
    if (type === 'rock') return 'rock';
    if (type === 'roads') return 'roads';
    return 'grass';
  }

  function polygonBounds(area) {
    const pts = area && area.points;
    if (!pts || pts.length < 3) return null;
    let cached = boundsCache.get(area);
    if (cached && cached.pts === pts) return cached;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (!p) continue;
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minZ) minZ = p[1];
      if (p[1] > maxZ) maxZ = p[1];
    }
    if (!Number.isFinite(minX)) return null;
    cached = { pts: pts, minX: minX, maxX: maxX, minZ: minZ, maxZ: maxZ };
    boundsCache.set(area, cached);
    return cached;
  }

  function pointInPoly(x, z, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], zi = pts[i][1];
      const xj = pts[j][0], zj = pts[j][1];
      const intersect = ((zi > z) !== (zj > z)) &&
        (x < (xj - xi) * (z - zi) / ((zj - zi) || 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function distToPolyEdges(x, z, pts) {
    let best = Infinity;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const ax = pts[j][0], az = pts[j][1];
      const bx = pts[i][0], bz = pts[i][1];
      const dx = bx - ax, dz = bz - az;
      const l2 = dx * dx + dz * dz;
      let t = l2 > 0 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = ax + dx * t, pz = az + dz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < best) best = d;
    }
    return best;
  }

  function signedDistanceToPoly(x, z, pts) {
    const inside = pointInPoly(x, z, pts);
    const d = distToPolyEdges(x, z, pts);
    return inside ? d : -d;
  }

  function elevationExtraGrid(grid, x, z) {
    if (!grid || !Array.isArray(grid.values) || !(grid.width > 0) || !(grid.height > 0)) return 0;
    const cell = Number(grid.cell) || 1;
    const gx = (x - Number(grid.minX)) / cell;
    const gz = (z - Number(grid.minZ)) / cell;
    if (gx < 0 || gz < 0 || gx > grid.width - 1 || gz > grid.height - 1) return 0;
    const x0 = Math.min(grid.width - 1, Math.max(0, Math.floor(gx)));
    const z0 = Math.min(grid.height - 1, Math.max(0, Math.floor(gz)));
    const x1 = Math.min(grid.width - 1, x0 + 1);
    const z1 = Math.min(grid.height - 1, z0 + 1);
    const tx = gx - x0, tz = gz - z0;
    const v = function (ix, iz) { return Number(grid.values[iz * grid.width + ix]) || 0; };
    return (1 - tx) * (1 - tz) * v(x0, z0) + tx * (1 - tz) * v(x1, z0) +
      (1 - tx) * tz * v(x0, z1) + tx * tz * v(x1, z1);
  }

  function bumpWithCurve(x, z, p, fallbackCurve) {
    const r = Math.max(0.5, num(p.r, 25));
    const dx = x - num(p.x, 0), dz = z - num(p.z, 0);
    const curve = p.falloffCurve || fallbackCurve || 'quad';
    const ew = Math.max(0, num(p.edgeFalloff, 0));
    if (ew > 0) {
      const outer = r + ew * 0.5;
      if (Math.abs(dx) >= outer || Math.abs(dz) >= outer) return 0;
      const d = Math.hypot(dx, dz);
      if (d >= outer) return 0;
      const t = clamp((outer - d) / ew, 0, 1);
      const fn = CURVES[curve] || CURVES.smoothstep;
      return num(p.h, 0) * fn(t);
    }
    if (Math.abs(dx) >= r || Math.abs(dz) >= r) return 0;
    const d = Math.hypot(dx, dz);
    if (d >= r) return 0;
    const t = 1 - d / r;
    const w = curve === 'quad' || !CURVES[curve] ? t * t : CURVES[curve](t);
    return num(p.h, 0) * w;
  }

  function rawElevationExtra(e, x, z, opts) {
    if (!e) return 0;
    const options = opts || {};
    let add = 0;
    if (!options.skipHills) {
      const hills = Array.isArray(e.hills) ? e.hills : [];
      for (let i = 0; i < hills.length; i++) add += bumpWithCurve(x, z, hills[i], 'quad');
      const points = Array.isArray(e.points) ? e.points : [];
      for (let i = 0; i < points.length; i++) add += bumpWithCurve(x, z, points[i], 'quad');
    }
    if (!options.skipGrid && e.grid) add += elevationExtraGrid(e.grid, x, z);
    return add;
  }

  const Terrain = (CC.EditorTerrain = {
    STACK_LAYERS: STACK_DEFAULT,
    STACK_LABELS: STACK_LABELS,
    CURVE_OPTIONS: CURVE_OPTIONS,
    BIOME_LIST: BIOME_LIST,
    BIOME_LABELS: BIOME_LABELS,
    BIOME_RGB: BIOME_RGB,
    TYPE_RGB: TYPE_RGB,
    CODE_BY_BIOME: CODE_BY_BIOME,
    BIOME_BY_CODE: BIOME_BY_CODE,

    evalCurve(curve, t) {
      const c = clamp(t, 0, 1);
      const fn = CURVES[curve] || CURVES.smoothstep;
      return fn(c);
    },

    normalizeArea(area, state) {
      if (!area) return area;
      if (!area.id) area.id = 'terrain_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      if (!area.type) area.type = 'land';
      if (area.edgeFalloff == null) area.edgeFalloff = 0;
      area.edgeFalloff = clamp(num(area.edgeFalloff, 0), 0, 25);
      if (!area.falloffCurve) area.falloffCurve = 'smoothstep';
      if (area.elevation == null) area.elevation = 0;
      area.elevation = num(area.elevation, 0);
      if (!area.stackLayer) area.stackLayer = typeStackLayer(area.type);
      void state;
      return area;
    },

    ensure(state, meta) {
      if (!state.terrainStack || !Array.isArray(state.terrainStack) || !state.terrainStack.length) {
        state.terrainStack = STACK_DEFAULT.slice();
      }
      if (!Array.isArray(state.mergeGroups)) state.mergeGroups = [];
      if (!Array.isArray(state.biomeStrokes)) state.biomeStrokes = [];
      if (!Array.isArray(state.terrainAreas)) state.terrainAreas = [];
      state.terrainAreas.forEach(function (a) { Terrain.normalizeArea(a, state); });
      if (meta) {
        if (Array.isArray(meta.mergeGroups)) state.mergeGroups = meta.mergeGroups.slice();
        if (Array.isArray(meta.biomeStrokes)) state.biomeStrokes = meta.biomeStrokes.slice();
        if (Array.isArray(meta.terrainStack) && meta.terrainStack.length) state.terrainStack = meta.terrainStack.slice();
        state.biomeMaskPngMeta = meta.biomeMaskPng || null;
        if (state.biomeStrokes.length) {
          state.biomeStrokes.forEach(function (s) {
            Terrain.stampBiome(state, s.x, s.z, s.biome, s.r, s.opacity, s.softness, s.curve, { record: false });
          });
        } else if (meta.biomeMaskPng) {
          Terrain.loadBiomeMaskDataUrl(state, meta.biomeMaskPng);
        }
      }
      return state.terrainStack;
    },

    stackIndex(state, area) {
      const stack = state.terrainStack || STACK_DEFAULT;
      const layer = (area && area.stackLayer) || typeStackLayer(area && area.type);
      const idx = stack.indexOf(layer);
      return idx < 0 ? 1 : idx;
    },

    sortedAreaIndices(state) {
      const areas = state.terrainAreas || [];
      const stack = state.terrainStack || STACK_DEFAULT;
      const idx = areas.map(function (_, i) { return i; });
      idx.sort(function (a, b) {
        const la = stack.indexOf(areas[a].stackLayer || typeStackLayer(areas[a].type));
        const lb = stack.indexOf(areas[b].stackLayer || typeStackLayer(areas[b].type));
        if (la !== lb) return (la < 0 ? 1 : la) - (lb < 0 ? 1 : lb);
        return a - b;
      });
      return idx;
    },

    setStackOrder(state, layers) {
      if (!Array.isArray(layers)) return;
      const next = layers.filter(function (l) { return STACK_DEFAULT.indexOf(l) >= 0; });
      STACK_DEFAULT.forEach(function (l) { if (next.indexOf(l) < 0) next.push(l); });
      state.terrainStack = next;
    },

    polygonBounds: polygonBounds,
    pointInPoly: pointInPoly,
    signDistance: signedDistanceToPoly,

    // Signed distance weight across inner/outer feather width.
    areaWeightAt(x, z, area) {
      const b = polygonBounds(area);
      if (!b) return { weight: 0, signed: -Infinity };
      const w = num(area.edgeFalloff, 0);
      const margin = w * 0.5;
      if (x < b.minX - margin || x > b.maxX + margin || z < b.minZ - margin || z > b.maxZ + margin) {
        return { weight: 0, signed: -Infinity };
      }
      if (w <= 0) {
        if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) return { weight: 0, signed: -Infinity };
        const inside = pointInPoly(x, z, area.points);
        return { weight: inside ? 1 : 0, signed: inside ? 1 : -1 };
      }
      const sd = signedDistanceToPoly(x, z, area.points);
      const t = clamp(0.5 + sd / w, 0, 1);
      return { weight: Terrain.evalCurve(area.falloffCurve || 'smoothstep', t), signed: sd };
    },

    // Topmost terrain polygon (respecting the non-destructive layer stack).
    topTerrainAt(state, x, z) {
      const areas = state.terrainAreas || [];
      if (!areas.length) return null;
      const sorted = Terrain.sortedAreaIndices(state);
      let best = null;
      for (let k = sorted.length - 1; k >= 0; k--) {
        const i = sorted[k];
        const a = areas[i];
        if (!a) continue;
        const r = Terrain.areaWeightAt(x, z, a);
        if (r.weight > 0.015) {
          best = {
            index: i, area: a, weight: r.weight, signed: r.signed,
            biome: areaToBiome(a.type), stackLayer: a.stackLayer || typeStackLayer(a.type)
          };
          break;
        }
      }
      return best;
    },

    // All polygon weights at a point (used for blending diagnostics).
    weightsAt(state, x, z) {
      const out = [];
      const areas = state.terrainAreas || [];
      for (let i = 0; i < areas.length; i++) {
        const a = areas[i];
        if (!a) continue;
        const r = Terrain.areaWeightAt(x, z, a);
        if (r.weight > 0.001) {
          out.push({ index: i, area: a, weight: r.weight, signed: r.signed, stackLayer: a.stackLayer || typeStackLayer(a.type) });
        }
      }
      return out;
    },

    polygonElevationAt(state, x, z) {
      const areas = state.terrainAreas || [];
      let sum = 0;
      for (let i = 0; i < areas.length; i++) {
        const a = areas[i];
        if (!a || !num(a.elevation, 0)) continue;
        const r = Terrain.areaWeightAt(x, z, a);
        if (r.weight > 0.001) sum += num(a.elevation, 0) * r.weight;
      }
      return sum;
    },

    elevationExtra(state, x, z, opts) {
      if (!state.elevation) return 0;
      const options = opts || {};
      let add = rawElevationExtra(state.elevation, x, z, options);
      if (!options.skipPoly) add += Terrain.polygonElevationAt(state, x, z);
      return add;
    },

    // Terrain height as used by editor probe / preview / surface snap.
    baseHeightAt(state, x, z) {
      if (state.newMap) return 0;
      let h = 0;
      if (typeof CC.heightAt === 'function') h = CC.heightAt(x, z);
      else if (typeof CC.groundHeightAt === 'function') h = CC.groundHeightAt(x, z);
      if (!Number.isFinite(h)) h = 0;
      const orig = state.appliedPatchElevation;
      if (orig) {
        // js/MapEdits.js elevation was already applied to CC.heightAt at boot.
        h -= rawElevationExtra(orig, x, z, {});
      }
      return h;
    },

    heightWithTop(state, x, z, top) {
      let h = Terrain.baseHeightAt(state, x, z);
      h += Terrain.elevationExtra(state, x, z);
      // Mirror the runtime land/water height clamp for editor-added polygons.
      if (top && top.weight > 0.001) {
        const w = top.weight;
        const t = top.area.type;
        if (t === 'water') {
          const target = Math.min(h, -2.5);
          h = h * (1 - w) + target * w;
        } else {
          const minLand = (t === 'beach' || t === 'sand') ? 0.6 : ((t === 'land' || t === 'grass') ? 2.6 : 1.2);
          if (h < minLand) h = h * (1 - w) + minLand * w;
        }
      }
      return h;
    },

    terrainHeightAt(state, x, z) {
      const top = Terrain.topTerrainAt(state, x, z);
      return Terrain.heightWithTop(state, x, z, top);
    },

    waterLevel(state) {
      void state;
      if (CC.C && Number.isFinite(CC.C.SEA_LEVEL)) return Number(CC.C.SEA_LEVEL);
      if (Number.isFinite(CC.SEA_LEVEL)) return Number(CC.SEA_LEVEL);
      return 0;
    },

    gameWaterMaskAt(x, z) {
      const IM = CC.ImageMap;
      if (IM && IM._waterMask && IM.W > 0 && IM.H > 0 && CC.C && CC.C.WORLD) {
        const W = CC.C.WORLD;
        const ix = Math.floor((x - W.minX) / (W.maxX - W.minX) * IM.W);
        const iy = Math.floor((z - W.minZ) / (W.maxZ - W.minZ) * IM.H);
        if (ix >= 0 && iy >= 0 && ix < IM.W && iy < IM.H) {
          return IM._waterMask[iy * IM.W + ix] ? 1 : 0;
        }
      }
      if (IM && typeof IM.inWater === 'function') return IM.inWater(x, z) ? 1 : 0;
      if (CC.coast && typeof CC.coast.isWater === 'function') return CC.coast.isWater(x, z) ? 1 : 0;
      return 0;
    },

    baseBiomeAt(state, x, z, waterMask) {
      const IM = CC.ImageMap;
      if (IM && typeof IM.classAt === 'function') {
        const cls = IM.classAt(x, z);
        if (cls === 2) return 'water';
        if (cls === 3) return 'sand';
        if (cls === 4 || cls === 6) return 'grass';
        if (cls === 7) return 'wetsand';
        if (cls === 1) return 'roads';
      }
      if (waterMask) return 'water';
      return 'land';
    },

    biomeMaskCell(state, x, z) {
      const m = state.biomeMask;
      if (!m) return null;
      const ix = Math.floor((x - m.minX) / m.cell);
      const iz = Math.floor((z - m.minZ) / m.cell);
      if (ix < 0 || iz < 0 || ix >= m.width || iz >= m.height) return null;
      const i = iz * m.width + ix;
      const s = m.strength[i] / 255;
      if (s <= 0.01) return null;
      return { biome: BIOME_BY_CODE[m.codes[i]], strength: s, code: m.codes[i] };
    },

    probeAt(state, x, z) {
      const top = Terrain.topTerrainAt(state, x, z);
      const elevation = Terrain.heightWithTop(state, x, z, top);
      const waterLevel = Terrain.waterLevel(state);
      const clearance = elevation - waterLevel;
      const maskGame = Terrain.gameWaterMaskAt(x, z);
      const painted = Terrain.biomeMaskCell(state, x, z);
      const polyWater = top && top.area.type === 'water' ? top.weight : 0;
      const waterMask = Math.max(maskGame, polyWater >= 0.5 ? 1 : 0);
      let biome;
      if (painted && painted.strength >= 0.4) biome = painted.biome;
      else if (top) biome = top.biome;
      else biome = Terrain.baseBiomeAt(state, x, z, waterMask);
      return {
        x: x, z: z, y: elevation,
        terrainElevation: elevation,
        waterLevel: waterLevel,
        clearance: clearance,
        depth: Math.max(0, -clearance),
        biome: biome,
        biomeLabel: BIOME_LABELS[biome] || biome,
        waterMask: waterMask,
        waterMaskGame: maskGame,
        waterMaskPoly: polyWater,
        painted: painted,
        top: top,
        weight: top ? top.weight : 0
      };
    },

    // ---------- biome paint mask ----------
    ensureBiomeMask(state) {
      const b = state.world;
      const cell = 6;
      const w = Math.max(1, Math.ceil((b.maxX - b.minX) / cell));
      const h = Math.max(1, Math.ceil((b.maxZ - b.minZ) / cell));
      let m = state.biomeMask;
      if (!m || m.cell !== cell || m.width !== w || m.height !== h ||
          m.minX !== b.minX || m.minZ !== b.minZ) {
        // Preserve existing pixels when only world changed slightly? Start fresh.
        m = state.biomeMask = {
          cell: cell, width: w, height: h,
          minX: b.minX, minZ: b.minZ,
          codes: new Uint8Array(w * h),
          strength: new Uint8Array(w * h),
          canvas: null, revision: 0
        };
      }
      return m;
    },

    brushWeight(t, softness, curve) {
      // t = 0 at center, 1 at rim. softness 0..1 controls edge feathering.
      const s = clamp(softness == null ? 0.7 : softness, 0.02, 1);
      const inner = 1 - s;
      let w;
      if (t <= inner) w = 1;
      else w = 1 - (t - inner) / s;
      return Terrain.evalCurve(curve || 'smoothstep', clamp(w, 0, 1));
    },

    stampBiome(state, x, z, biome, radius, opacity, softness, curve, opts) {
      const code = CODE_BY_BIOME[biome];
      if (!code) return 0;
      const m = Terrain.ensureBiomeMask(state);
      const r = Math.max(1, num(radius, 20));
      const op = clamp(num(opacity, 0.7), 0, 1);
      const soft = softness == null ? 0.7 : clamp(Number(softness), 0, 1);
      const x0 = Math.max(0, Math.floor((x - r - m.minX) / m.cell));
      const x1 = Math.min(m.width - 1, Math.floor((x + r - m.minX) / m.cell));
      const z0 = Math.max(0, Math.floor((z - r - m.minZ) / m.cell));
      const z1 = Math.min(m.height - 1, Math.floor((z + r - m.minZ) / m.cell));
      let changed = 0;
      for (let iz = z0; iz <= z1; iz++) {
        const wz = m.minZ + (iz + 0.5) * m.cell;
        for (let ix = x0; ix <= x1; ix++) {
          const wx = m.minX + (ix + 0.5) * m.cell;
          const d = Math.hypot(wx - x, wz - z);
          if (d > r) continue;
          const w = Terrain.brushWeight(d / r, soft, curve || 'smoothstep') * op;
          if (w <= 0.015) continue;
          const i = iz * m.width + ix;
          let exCode = m.codes[i];
          let s = m.strength[i] / 255;
          let ns;
          if (exCode === code) {
            ns = Math.min(1, s + w * 0.6);
          } else if (w >= s * 0.4) {
            exCode = code;
            ns = Math.min(1, w + s * 0.12);
          } else {
            ns = Math.max(0, s - w * 0.22);
          }
          const nsv = Math.round(ns * 255);
          if (m.codes[i] !== exCode || m.strength[i] !== nsv) {
            m.codes[i] = exCode;
            m.strength[i] = nsv;
            changed++;
          }
        }
      }
      if (changed) {
        m.canvas = null;
        m.revision++;
        state.probeDirty = true;
        if (!opts || opts.record !== false) {
          state.biomeStrokes = state.biomeStrokes || [];
          if (state.biomeStrokes.length < 12000) {
            state.biomeStrokes.push({
              x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10,
              r: Math.round(r * 10) / 10, biome: biome,
              opacity: Math.round(op * 100) / 100,
              softness: Math.round(soft * 100) / 100,
              curve: curve || 'smoothstep'
            });
          }
        }
      }
      return changed;
    },

    biomeMaskCanvas(state) {
      const m = state.biomeMask;
      if (!m) return null;
      if (m.canvas) return m.canvas;
      for (let i = 0; i < m.strength.length; i++) if (m.strength[i] > 0) break;
      const c = document.createElement('canvas');
      c.width = m.width; c.height = m.height;
      const g = c.getContext('2d');
      const img = g.createImageData(m.width, m.height);
      const data = img.data;
      for (let i = 0; i < m.codes.length; i++) {
        const s = m.strength[i];
        if (!s || !m.codes[i]) continue;
        const biome = BIOME_BY_CODE[m.codes[i]];
        const rgb = BIOME_RGB[biome] || [128, 128, 128];
        const p = i * 4;
        data[p] = rgb[0]; data[p + 1] = rgb[1]; data[p + 2] = rgb[2];
        data[p + 3] = Math.round(clamp(s / 255, 0, 1) * 235);
      }
      g.putImageData(img, 0, 0);
      m.canvas = c;
      return c;
    },

    compositeTerrainCanvas(state) {
      const base = state.terrainCanvas;
      const m = state.biomeMask;
      if (!m || m.revision === 0) {
        state.previewTerrainCanvas = base;
        return base;
      }
      if (!base) {
        state.previewTerrainCanvas = Terrain.biomeMaskCanvas(state);
        return state.previewTerrainCanvas;
      }
      const key = (base.width || 0) + 'x' + (base.height || 0) + ':' + m.revision + ':' + (state.world.minX + ',' + state.world.minZ);
      if (state._compositeKey === key && state._compositeCanvas) return state._compositeCanvas;
      const c = document.createElement('canvas');
      c.width = base.width; c.height = base.height;
      const g = c.getContext('2d');
      g.drawImage(base, 0, 0, c.width, c.height);
      const mc = Terrain.biomeMaskCanvas(state);
      if (mc) {
        g.imageSmoothingEnabled = true;
        g.drawImage(mc, 0, 0, c.width, c.height);
      }
      state._compositeKey = key;
      state._compositeCanvas = c;
      state.previewTerrainCanvas = c;
      return c;
    },

    drawBiomeOverlay(ctx2d, state, view, world) {
      const m = state.biomeMask;
      if (!m || !m.revision) return;
      const c = Terrain.biomeMaskCanvas(state);
      if (!c) return;
      const scale = view.scale;
      const dx = (m.minX - world.minX) * scale + view.tx;
      const dy = (m.minZ - world.minZ) * scale + view.ty;
      const dw = m.width * m.cell * scale;
      const dh = m.height * m.cell * scale;
      const alpha = CC.EditorLayers ? CC.EditorLayers.opacity(state, 'terrain') : 1;
      if (alpha <= 0.01) return;
      ctx2d.save();
      ctx2d.globalAlpha = alpha * 0.78;
      ctx2d.imageSmoothingEnabled = true;
      ctx2d.drawImage(c, dx, dy, dw, dh);
      ctx2d.restore();
    },

    loadBiomeMaskDataUrl(state, dataUrl) {
      if (!dataUrl) return;
      try {
        const img = new Image();
        img.onload = function () {
          try {
            const m = Terrain.ensureBiomeMask(state);
            const c = document.createElement('canvas');
            c.width = m.width; c.height = m.height;
            const g = c.getContext('2d');
            g.drawImage(img, 0, 0, m.width, m.height);
            const data = g.getImageData(0, 0, m.width, m.height).data;
            for (let i = 0; i < m.width * m.height; i++) {
              const p = i * 4;
              const a = data[p + 3];
              if (a < 20) continue;
              const rgb = [data[p], data[p + 1], data[p + 2]];
              const biome = Terrain.nearestBiomeRgb(rgb, true);
              if (!biome) continue;
              m.codes[i] = CODE_BY_BIOME[biome] || 0;
              m.strength[i] = a;
            }
            m.canvas = null;
            m.revision++;
            state.probeDirty = true;
            state.dataRevision = (state.dataRevision || 0) + 1;
            if (CC.MapPreview3D && CC.MapPreview3D.refresh) CC.MapPreview3D.refresh();
            if (state.onBiomeLoaded) state.onBiomeLoaded();
          } catch (e) { /* best effort */ }
        };
        img.src = dataUrl;
      } catch (e) { /* ignore */ }
    },

    biomeMaskPngDataUrl(state) {
      const m = state.biomeMask;
      if (!m || !m.revision) return null;
      try {
        let any = false;
        for (let i = 0; i < m.strength.length; i++) if (m.strength[i] > 0) { any = true; break; }
        if (!any) return null;
        // Render as RGBA biome IDs/colors at mask resolution.
        const c = document.createElement('canvas');
        c.width = m.width; c.height = m.height;
        const g = c.getContext('2d');
        const img = g.createImageData(m.width, m.height);
        const d = img.data;
        for (let i = 0; i < m.codes.length; i++) {
          const s = m.strength[i];
          if (!s || !m.codes[i]) continue;
          const biome = BIOME_BY_CODE[m.codes[i]];
          const rgb = BIOME_RGB[biome];
          if (!rgb) continue;
          const p = i * 4;
          d[p] = rgb[0]; d[p + 1] = rgb[1]; d[p + 2] = rgb[2]; d[p + 3] = Math.max(64, s);
        }
        g.putImageData(img, 0, 0);
        return c.toDataURL('image/png');
      } catch (e) { return null; }
    },

    nearestBiomeRgb(rgb, includeNeutral) {
      let best = null, bestD = Infinity;
      const entries = BIOME_LIST.slice();
      entries.forEach(function (b) {
        const c = BIOME_RGB[b];
        const d = (c[0] - rgb[0]) * (c[0] - rgb[0]) + (c[1] - rgb[1]) * (c[1] - rgb[1]) +
          (c[2] - rgb[2]) * (c[2] - rgb[2]);
        if (d < bestD) { bestD = d; best = b; }
      });
      if (includeNeutral) {
        // Treat near-neutral / near-transparent as unpainted.
        const water = BIOME_RGB.water;
        const dw = (water[0] - rgb[0]) * (water[0] - rgb[0]) + (water[1] - rgb[1]) * (water[1] - rgb[1]) +
          (water[2] - rgb[2]) * (water[2] - rgb[2]);
        if (dw < bestD) return null;
      }
      return best;
    },

    // ---------- sculpting ----------
    ensureSculptGrid(state, cell) {
      if (!state.elevation) state.elevation = { hills: [], points: [], grid: null };
      const g = state.elevation.grid;
      if (g && Array.isArray(g.values) && g.width > 0 && g.height > 0) return g;
      const cs = cell || 8;
      const b = state.world;
      const width = Math.ceil((b.maxX - b.minX) / cs) + 1;
      const height = Math.ceil((b.maxZ - b.minZ) / cs) + 1;
      const grid = {
        minX: b.minX, minZ: b.minZ, cell: cs,
        width: width, height: height,
        values: new Array(width * height).fill(0)
      };
      state.elevation.grid = grid;
      return grid;
    },

    sculptAt(state, x, z, mode, opts) {
      const options = opts || {};
      const radius = Math.max(1, num(options.radius, 30));
      const strength = clamp(num(options.strength, 0.5), 0, 1);
      const softness = clamp(options.falloff == null ? 0.7 : Number(options.falloff), 0.02, 1);
      const curve = options.curve || 'smoothstep';
      if (mode === 'raise' || mode === 'lower' || mode === 'flatten' || mode === 'smooth') {
        const grid = Terrain.ensureSculptGrid(state);
        const cell = grid.cell;
        const x0 = Math.max(0, Math.floor((x - radius - grid.minX) / cell));
        const x1 = Math.min(grid.width - 1, Math.floor((x + radius - grid.minX) / cell));
        const z0 = Math.max(0, Math.floor((z - radius - grid.minZ) / cell));
        const z1 = Math.min(grid.height - 1, Math.floor((z + radius - grid.minZ) / cell));
        const snapshot = [];
        for (let iz = z0; iz <= z1; iz++) {
          for (let ix = x0; ix <= x1; ix++) {
            snapshot.push({ ix: ix, iz: iz, i: iz * grid.width + ix, old: Number(grid.values[iz * grid.width + ix]) || 0 });
          }
        }
        const targetTotal = options.target != null ? Number(options.target)
          : (mode === 'flatten' ? Terrain.terrainHeightAt(state, x, z) : null);
        let changed = 0;
        for (let si = 0; si < snapshot.length; si++) {
          const s = snapshot[si];
          const wx = grid.minX + s.ix * cell;
          const wz = grid.minZ + s.iz * cell;
          const d = Math.hypot(wx - x, wz - z);
          if (d > radius) continue;
          const w = Terrain.brushWeight(d / radius, softness, curve) * strength;
          if (w <= 0.002) continue;
          let nv = s.old;
          if (mode === 'raise') nv = s.old + w * 2.2;
          else if (mode === 'lower') nv = s.old - w * 2.2;
          else if (mode === 'smooth') {
            let sum = 0, cnt = 0;
            for (let dz = -1; dz <= 1; dz++) {
              for (let dx = -1; dx <= 1; dx++) {
                const jx = clamp(s.ix + dx, 0, grid.width - 1);
                const jz = clamp(s.iz + dz, 0, grid.height - 1);
                sum += Number(grid.values[jz * grid.width + jx]) || 0;
                cnt++;
              }
            }
            const avg = sum / Math.max(1, cnt);
            nv = s.old + (avg - s.old) * Math.min(0.85, w * 1.1);
          } else if (mode === 'flatten') {
            const other = Terrain.baseHeightAt(state, wx, wz) +
              rawElevationExtra(state.elevation, wx, wz, { skipGrid: true }) +
              Terrain.polygonElevationAt(state, wx, wz);
            const targetGrid = targetTotal - other;
            nv = s.old + (targetGrid - s.old) * Math.min(0.8, w * 0.95);
          }
          if (Math.abs(nv - s.old) > 1e-5) {
            grid.values[s.i] = Math.round(nv * 1000) / 1000;
            changed++;
          }
        }
        if (changed) {
          state.probeDirty = true;
          state.dataRevision = (state.dataRevision || 0) + 1;
        }
        return changed;
      }
      return 0;
    },

    bakeElevationGrid(state, cell) {
      const cs = cell || 8;
      const b = state.world;
      const width = Math.ceil((b.maxX - b.minX) / cs) + 1;
      const height = Math.ceil((b.maxZ - b.minZ) / cs) + 1;
      const values = new Array(width * height).fill(0);
      for (let iz = 0; iz < height; iz++) {
        const wz = b.minZ + iz * cs;
        for (let ix = 0; ix < width; ix++) {
          const wx = b.minX + ix * cs;
          let v = Terrain.elevationExtra(state, wx, wz, {});
          values[iz * width + ix] = Math.round(v * 1000) / 1000;
        }
      }
      return { minX: b.minX, minZ: b.minZ, cell: cs, width: width, height: height, values: values };
    },

    // Bake biome paint mask into terrain polygons via boundary tracing.
    bakeBiomeMaskToAreas(state) {
      const m = state.biomeMask;
      if (!m || !m.revision) return 0;
      const threshold = 80;
      const added = [];
      const W = m.width, H = m.height;
      for (let code = 1; code <= 5; code++) {
        try {
          const biome = BIOME_BY_CODE[code];
          let minX = W, maxX = -1, minZ = H, maxZ = -1;
          const on = new Uint8Array(W * H);
          for (let iz = 0; iz < H; iz++) {
            for (let ix = 0; ix < W; ix++) {
              const i = iz * W + ix;
              if (m.codes[i] === code && m.strength[i] >= threshold) {
                on[i] = 1;
                if (ix < minX) minX = ix; if (ix > maxX) maxX = ix;
                if (iz < minZ) minZ = iz; if (iz > maxZ) maxZ = iz;
              }
            }
          }
          if (maxX < minX) continue;
          const segments = [];
          function isOn(x, y) { return x >= 0 && y >= 0 && x < W && y < H && on[y * W + x] === 1; }
          for (let y = minZ; y <= maxZ; y++) {
            for (let x = minX; x <= maxX; x++) {
              if (!isOn(x, y)) continue;
              if (!isOn(x, y - 1)) segments.push([x, y, x + 1, y]);
              if (!isOn(x + 1, y)) segments.push([x + 1, y, x + 1, y + 1]);
              if (!isOn(x, y + 1)) segments.push([x + 1, y + 1, x, y + 1]);
              if (!isOn(x - 1, y)) segments.push([x, y + 1, x, y]);
            }
          }
          const contours = traceContours(segments, { all: true });
          contours.forEach(function (contour, ci) {
            if (contour.length < 4) return;
            const worldPts = contour.map(function (pt) {
              return [m.minX + pt[0] * m.cell, m.minZ + pt[1] * m.cell];
            });
            const simplified = rdpClosed(worldPts, 1.4);
            if (simplified.length < 3) return;
            const type = biome === 'wetsand' ? 'beach' : (biome === 'dirt' ? 'dirt' : biome === 'rock' ? 'rock' : biome === 'sand' ? 'sand' : 'grass');
            const area = Terrain.normalizeArea({
              id: 'biome_' + Date.now() + '_' + code + '_' + ci,
              type: type, points: simplified,
              stackLayer: typeStackLayer(type),
              edgeFalloff: 2, falloffCurve: 'smoothstep', elevation: 0,
              biome: biome, source: 'biomeBrush'
            }, state);
            added.push(area);
          });
        } catch (e) { /* skip biome */ }
      }
      if (!added.length) return 0;
      pushArray(state.terrainAreas, added);
      m.codes.fill(0);
      m.strength.fill(0);
      m.canvas = null;
      m.revision++;
      state.biomeStrokes = [];
      state.probeDirty = true;
      state.dataRevision = (state.dataRevision || 0) + 1;
      return added.length;

      function pushArray(arr, items) {
        for (let i = 0; i < items.length; i++) arr.push(items[i]);
      }
    },

    // ---------- terrain & water probe overlay ----------
    buildProbeCanvas(state, opts) {
      const force = !!(opts && opts.force);
      const key = [
        state.dataRevision || 0,
        state.world.minX, state.world.maxX, state.world.minZ, state.world.maxZ,
        state.newMap ? 1 : 0,
        (state.terrainStack || []).join(','),
        (state.terrainAreas || []).length,
        (state.elevation && state.elevation.grid && state.elevation.grid.width) || 0,
        state.biomeMask ? state.biomeMask.revision : 0
      ].join('|');
      if (!force && state._probeCache && state._probeCache.key === key) return state._probeCache;
      const b = state.world;
      const cell = 10;
      const gw = Math.max(1, Math.ceil((b.maxX - b.minX) / cell));
      const gh = Math.max(1, Math.ceil((b.maxZ - b.minZ) / cell));
      const canvas = document.createElement('canvas');
      canvas.width = gw; canvas.height = gh;
      const g = canvas.getContext('2d');
      const img = g.createImageData(gw, gh);
      const data = img.data;
      const water = new Uint8Array(gw * gh);
      const distW = new Float32Array(gw * gh);
      const clearanceArr = new Float32Array(gw * gh);
      const maskArr = new Float32Array(gw * gh);
      const mismatch = new Uint8Array(gw * gh);
      const waterLevel = Terrain.waterLevel(state);
      let mismatchCount = 0;
      for (let iz = 0; iz < gh; iz++) {
        const wz = b.minZ + (iz + 0.5) * cell;
        for (let ix = 0; ix < gw; ix++) {
          const wx = b.minX + (ix + 0.5) * cell;
          const i = iz * gw + ix;
          const top = Terrain.topTerrainAt(state, wx, wz);
          const elevation = Terrain.heightWithTop(state, wx, wz, top);
          const clearance = elevation - waterLevel;
          clearanceArr[i] = clearance;
          const maskGame = Terrain.gameWaterMaskAt(wx, wz);
          const polyWater = top && top.area.type === 'water' ? top.weight : 0;
          const polyLand = top && top.area.type !== 'water' ? top.weight : 0;
          const isWater = maskGame >= 0.5 || polyWater >= 0.5;
          // Diagnostic mismatch: water mask says water but terrain is dry land
          // above the water plane, or land mask but terrain below the plane.
          const dryMismatch = isWater && clearance > 0.25 && !(top && top.area.type === 'water' && top.weight > 0.5);
          const wetMismatch = !isWater && clearance < -0.25;
          water[i] = isWater ? 1 : 0;
          maskArr[i] = Math.max(maskGame, polyWater >= 0.5 ? 1 : 0);
          if (dryMismatch && polyLand >= 0.2) mismatch[i] = 1;
          else if (dryMismatch) mismatch[i] = 2;
          else if (wetMismatch) mismatch[i] = 3;
          if (mismatch[i]) mismatchCount++;

          let r, gg, bb;
          const painted = Terrain.biomeMaskCell(state, wx, wz);
          if (mismatch[i] === 2) { r = 255; gg = 140; bb = 40; }        // water mask over land polygon
          else if (mismatch[i] === 3) { r = 220; gg = 60; bb = 220; }   // submerged land (water bleed)
          else if (mismatch[i] === 1) { r = 255; gg = 190; bb = 60; }
          else if (isWater) {
            const depth = Math.max(0, -clearance);
            const t = clamp(depth / 8, 0, 1);
            r = Math.round(120 - t * 100);
            gg = Math.round(205 - t * 140);
            bb = Math.round(255 - t * 110);
          } else {
            const biome = painted && painted.strength >= 0.35 ? painted.biome
              : (top ? top.biome : Terrain.baseBiomeAt(state, wx, wz, 0));
            const base = BIOME_RGB[biome] || [143, 174, 99];
            const shore = clamp(1 - Math.abs(clearance) / 3, 0, 1);
            if (shore > 0.4 && (biome === 'beach' || biome === 'sand' || biome === 'wetsand')) {
              r = 236; gg = 220; bb = 160;
            } else {
              const shade = 0.78 + clamp(clearance / 24, -0.25, 0.4);
              r = Math.min(255, Math.round(base[0] * shade));
              gg = Math.min(255, Math.round(base[1] * shade));
              bb = Math.min(255, Math.round(base[2] * shade));
            }
            if (top && top.area && top.area.edgeFalloff > 0 && top.weight < 0.92) {
              // Feather transition tint.
              r = Math.round(r * 0.75 + 80);
              gg = Math.round(gg * 0.85 + 50);
              bb = Math.round(bb * 0.75 + 30);
            }
          }
          const p = i * 4;
          data[p] = r; data[p + 1] = gg; data[p + 2] = bb; data[p + 3] = 255;
        }
      }
      // Chamfer distance to water (land positive, water negative).
      const INF = 1e9;
      for (let i = 0; i < gw * gh; i++) distW[i] = water[i] ? 0 : INF;
      // Distance on land to nearest water.
      for (let iz = 0; iz < gh; iz++) {
        for (let ix = 0; ix < gw; ix++) {
          const i = iz * gw + ix;
          if (!distW[i]) continue;
          let m = distW[i];
          if (ix > 0) m = Math.min(m, distW[i - 1] + 1);
          if (iz > 0) {
            m = Math.min(m, distW[i - gw] + 1);
            if (ix > 0) m = Math.min(m, distW[i - gw - 1] + 1.414);
            if (ix < gw - 1) m = Math.min(m, distW[i - gw + 1] + 1.414);
          }
          distW[i] = m;
        }
      }
      for (let iz = gh - 1; iz >= 0; iz--) {
        for (let ix = gw - 1; ix >= 0; ix--) {
          const i = iz * gw + ix;
          if (!distW[i]) continue;
          let m = distW[i];
          if (ix < gw - 1) m = Math.min(m, distW[i + 1] + 1);
          if (iz < gh - 1) {
            m = Math.min(m, distW[i + gw] + 1);
            if (ix < gw - 1) m = Math.min(m, distW[i + gw + 1] + 1.414);
            if (ix > 0) m = Math.min(m, distW[i + gw - 1] + 1.414);
          }
          distW[i] = m;
        }
      }
      // Contour levels (meters) on land; 0 = shoreline.
      const levels = [0, 5, 15, 30];
      for (let iz = 0; iz < gh; iz++) {
        for (let ix = 0; ix < gw; ix++) {
          const i = iz * gw + ix;
          if (water[i]) continue;
          const dm = distW[i] * cell;
          let contour = -1;
          if (dm < cell * 0.75) contour = 0;
          else if (Math.abs(dm - 5) < cell * 0.5) contour = 5;
          else if (Math.abs(dm - 15) < cell * 0.5) contour = 15;
          else if (Math.abs(dm - 30) < cell * 0.5) contour = 30;
          if (contour >= 0) {
            const p = i * 4;
            const col = contour === 0 ? [255, 255, 255] : contour === 5 ? [255, 240, 150] :
              contour === 15 ? [255, 190, 80] : [255, 120, 70];
            data[p] = col[0]; data[p + 1] = col[1]; data[p + 2] = col[2];
          }
        }
      }
      g.putImageData(img, 0, 0);
      // Paint mismatch pixels brighter on top.
      const img2 = g.getImageData(0, 0, gw, gh);
      for (let i = 0; i < mismatch.length; i++) {
        if (!mismatch[i]) continue;
        const p = i * 4;
        const col = mismatch[i] === 3 ? [235, 60, 235] : mismatch[i] === 2 ? [255, 140, 40] : [255, 200, 70];
        img2.data[p] = col[0]; img2.data[p + 1] = col[1]; img2.data[p + 2] = col[2];
      }
      g.putImageData(img2, 0, 0);
      const cache = {
        key: key, canvas: canvas, cell: cell, gw: gw, gh: gh,
        waterLevel: waterLevel, mismatchCount: mismatchCount,
        levels: levels, serial: ++probeSerial
      };
      state._probeCache = cache;
      return cache;
    },

    drawProbeOverlay(ctx2d, state, helpers) {
      if (!state.probeOverlay) return;
      const cache = state._probeCache || Terrain.buildProbeCanvas(state);
      const view = state.view;
      const b = state.world;
      const dx = view.tx;
      const dy = view.ty;
      const dw = (b.maxX - b.minX) * view.scale;
      const dh = (b.maxZ - b.minZ) * view.scale;
      ctx2d.save();
      ctx2d.globalAlpha = 0.84;
      ctx2d.imageSmoothingEnabled = false;
      ctx2d.drawImage(cache.canvas, dx, dy, dw, dh);
      ctx2d.imageSmoothingEnabled = true;
      ctx2d.globalAlpha = 1;
      // Sea / river level plane outline (world water level line marker).
      ctx2d.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx2d.lineWidth = 1;
      ctx2d.setLineDash([6, 6]);
      ctx2d.strokeRect(dx + 0.5, dy + 0.5, dw - 1, dh - 1);
      ctx2d.setLineDash([]);
      // Legend.
      const x = 12;
      const vh = ctx2d.canvas ? ctx2d.canvas.clientHeight : 600;
      const y = Math.max(12, vh - 158);
      const items = [
        ['#78c8ff', 'Water mask'],
        ['#558a4a', 'Dry terrain'],
        ['#ecdc9e', 'Shoreline / beach'],
        ['#ffd24a', 'Water mask over land'],
        ['#ff8c28', 'Land over water mask'],
        ['#eb3ceb', 'Submerged land (clearance < 0)'],
        ['#ffffff', 'Shore contours 0 / 5 / 15 / 30 m']
      ];
      ctx2d.fillStyle = 'rgba(10,16,20,0.86)';
      ctx2d.strokeStyle = 'rgba(120,150,165,0.55)';
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      ctx2d.rect(x - 6, y - 6, 236, items.length * 16 + 34);
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.font = '10px Arial';
      ctx2d.fillStyle = '#e8eef4';
      ctx2d.fillText('TERRAIN & WATER PROBE · water ' + cache.waterLevel.toFixed(1) + 'm · cell ' + cache.cell + 'm', x, y + 8);
      items.forEach(function (it, i) {
        const yy = y + 24 + i * 16;
        ctx2d.fillStyle = it[0];
        ctx2d.fillRect(x, yy - 8, 10, 10);
        ctx2d.fillStyle = '#cfe0ea';
        ctx2d.fillText(it[1], x + 16, yy + 1);
      });
      if (cache.mismatchCount) {
        ctx2d.fillStyle = '#ffb070';
        ctx2d.fillText('Mismatch cells: ' + cache.mismatchCount, x, y + items.length * 16 + 22);
      }
      ctx2d.restore();
      void helpers;
    }
  });

  // ---------- contour tracing / simplification helpers ----------
  function traceContours(segments, options) {
    const opts = options || {};
    const items = segments.map(function (s, i) { return { s: s, i: i, used: false }; });
    const map = new Map();
    function key(x, y) { return x + ',' + y; }
    for (let i = 0; i < items.length; i++) {
      const k = key(items[i].s[0], items[i].s[1]);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(items[i]);
    }
    const contours = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].used) continue;
      const contour = [];
      let cur = items[i];
      const startK = key(cur.s[0], cur.s[1]);
      let guard = 0;
      while (cur && !cur.used && guard++ < 200000) {
        cur.used = true;
        contour.push([cur.s[0], cur.s[1]]);
        const nk = key(cur.s[2], cur.s[3]);
        if (nk === startK) break;
        const cand = map.get(nk) || [];
        let next = null;
        for (let j = 0; j < cand.length; j++) {
          if (!cand[j].used) { next = cand[j]; break; }
        }
        cur = next;
      }
      if (contour.length > 2) {
        if (opts.all) contours.push(contour);
        else if (contour.length > (contours[0] ? contours[0].length : 0)) contours[0] = contour;
      }
    }
    return contours;
  }

  function rdpClosed(points, tolerance) {
    if (points.length <= 4) return points.slice();
    function perp(p, a, b) {
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const l2 = dx * dx + dz * dz;
      if (!l2) return Math.hypot(p[0] - a[0], p[1] - a[1]);
      let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2;
      t = Math.max(0, Math.min(1, t));
      return Math.hypot(p[0] - (a[0] + dx * t), p[1] - (a[1] + dz * t));
    }
    function rdp(pts) {
      if (pts.length <= 2) return pts;
      let maxD = 0, idx = 0;
      for (let i = 1; i < pts.length - 1; i++) {
        const d = perp(pts[i], pts[0], pts[pts.length - 1]);
        if (d > maxD) { maxD = d; idx = i; }
      }
      if (maxD > tolerance) {
        const l = rdp(pts.slice(0, idx + 1));
        const r = rdp(pts.slice(idx));
        return l.slice(0, -1).concat(r);
      }
      return [pts[0], pts[pts.length - 1]];
    }
    const mid = Math.floor(points.length / 2);
    const a = rdp(points.slice(0, mid + 1));
    const b = rdp(points.slice(mid).concat([points[0]]));
    const out = a.slice(0, -1).concat(b.slice(0, -1));
    return out.length >= 3 ? out : points;
  }
})();
