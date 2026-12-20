/* Coastal Cruise Map Editor - schema versioning / migration + PNG heightmap,
   biome mask and glTF placement metadata import/export. */
(function () {
  'use strict';
  const CC = (window.CC = window.CC || {});

  const SCHEMA_VERSION = 2;
  const HEIGHT_RANGE = { min: -10, max: 50 };

  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function num(v, fb) { const n = Number(v); return Number.isFinite(n) ? n : fb; }

  function migrate(raw) {
    if (!raw || typeof raw !== 'object') return raw;
    const patch = clone(raw);
    patch.version = 1;
    patch.schemaVersion = SCHEMA_VERSION;
    ['roads', 'buildings', 'landmarks', 'challenges', 'assets', 'trailerShots',
      'terrainAreas', 'missions'].forEach(function (k) {
      if (!Array.isArray(patch[k])) patch[k] = [];
    });
    if (!patch.elevation || typeof patch.elevation !== 'object') {
      patch.elevation = { hills: [], points: [], grid: null };
    } else {
      if (!Array.isArray(patch.elevation.hills)) patch.elevation.hills = [];
      if (!Array.isArray(patch.elevation.points)) patch.elevation.points = [];
      if (patch.elevation.grid == null) patch.elevation.grid = null;
    }
    if (CC.EditorTerrain) {
      patch.terrainAreas.forEach(function (a) { CC.EditorTerrain.normalizeArea(a); });
      patch.elevation.hills.forEach(function (h) {
        if (!h) return;
        if (!h.falloffCurve) h.falloffCurve = 'quad';
        if (h.edgeFalloff == null) h.edgeFalloff = 0;
        h.edgeFalloff = Math.max(0, Math.min(25, Number(h.edgeFalloff) || 0));
      });
    }
    if (CC.EditorRoads) {
      patch.roads.forEach(function (r) { CC.EditorRoads.ensureRoad(r); });
    }
    const meta = patch.editorMeta && typeof patch.editorMeta === 'object' ? patch.editorMeta : {};
    meta.schemaVersion = SCHEMA_VERSION;
    if (!Array.isArray(meta.mergeGroups)) meta.mergeGroups = [];
    if (!Array.isArray(meta.prefabs)) meta.prefabs = [];
    if (!Array.isArray(meta.prefabInstances)) meta.prefabInstances = [];
    if (!Array.isArray(meta.biomeStrokes)) meta.biomeStrokes = [];
    if (!Array.isArray(meta.terrainStack) || !meta.terrainStack.length) {
      meta.terrainStack = ['water', 'beach', 'grass', 'dirt', 'rock', 'roads'];
    }
    // Migrate v1 terrain polygons that may have had a flat mergeSources field.
    patch.terrainAreas.forEach(function (a) {
      if (a && Array.isArray(a.mergedSources) && !a.mergedGroupId) {
        const gid = 'merge_migrated_' + Date.now();
        a.mergedGroupId = gid;
        meta.mergeGroups.push({ id: gid, type: a.type || 'land', sources: clone(a.mergedSources), createdIds: [a.id], time: Date.now() });
        delete a.mergedSources;
      }
      if (a) delete a._bounds;
    });
    patch.editorMeta = meta;
    return patch;
  }

  function readFileAsDataURL(file) {
    return new Promise(function (resolve, reject) {
      const r = new FileReader();
      r.onload = function () { resolve(String(r.result || '')); };
      r.onerror = function () { reject(r.error || new Error('Could not read file')); };
      r.readAsDataURL(file);
    });
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      const img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('Could not decode image')); };
      img.src = src;
    });
  }

  function download(ctx, blob, name) {
    if (ctx && ctx.downloadBlob) ctx.downloadBlob(blob, name);
  }

  const Schema = (CC.EditorSchema = {
    SCHEMA_VERSION: SCHEMA_VERSION,
    HEIGHT_RANGE: HEIGHT_RANGE,
    migrate: migrate,
    readFileAsDataURL: readFileAsDataURL,
    loadImage: loadImage,

    buildEditorMeta(ctx) {
      const state = ctx.getState();
      return {
        schemaVersion: SCHEMA_VERSION,
        layers: CC.EditorLayers ? CC.EditorLayers.exportMeta(state) : state.editorLayers || null,
        terrainStack: clone(state.terrainStack || ['water', 'beach', 'grass', 'dirt', 'rock', 'roads']),
        mergeGroups: clone(state.mergeGroups || []),
        prefabs: clone(state.prefabs || []),
        prefabInstances: clone(state.prefabInstances || []),
        biomeStrokes: clone(state.biomeStrokes || []),
        biomeMaskPng: CC.EditorTerrain ? CC.EditorTerrain.biomeMaskPngDataUrl(state) : null,
        snap: clone(state.snap || null),
        previewPerf: clone(state.previewPerf || null),
        bakeElevationOnExport: !!state.bakeElevationOnExport,
        duplicatedOffset: clone(state.duplicateOffset || { x: 2, z: 0 })
      };
    },

    // ---------- heightmap PNG ----------
    heightAtFast(state, x, z) {
      if (!CC.EditorTerrain) return 0;
      let h = CC.EditorTerrain.baseHeightAt(state, x, z) + CC.EditorTerrain.elevationExtra(state, x, z);
      return h;
    },

    exportHeightmapPng(ctx) {
      const state = ctx.getState();
      const b = state.world;
      const spanX = b.maxX - b.minX, spanZ = b.maxZ - b.minZ;
      const maxDim = 320;
      const scale = Math.min(maxDim / spanX, maxDim / spanZ);
      const W = Math.max(16, Math.round(spanX * scale));
      const H = Math.max(16, Math.round(spanZ * scale));
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const g = c.getContext('2d');
      const img = g.createImageData(W, H);
      const d = img.data;
      const range = HEIGHT_RANGE.max - HEIGHT_RANGE.min;
      for (let iy = 0; iy < H; iy++) {
        const wz = b.minZ + (iy + 0.5) / H * spanZ;
        for (let ix = 0; ix < W; ix++) {
          const wx = b.minX + (ix + 0.5) / W * spanX;
          const h = Schema.heightAtFast(state, wx, wz);
          const v = Math.round(clamp((h - HEIGHT_RANGE.min) / range, 0, 1) * 255);
          const p = (iy * W + ix) * 4;
          d[p] = v; d[p + 1] = v; d[p + 2] = v; d[p + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
      c.toBlob(function (blob) {
        if (!blob) { ctx.setMessage('Could not encode heightmap PNG.'); return; }
        download(ctx, blob, 'heightmap.png');
        ctx.setMessage('Exported heightmap.png (' + W + '×' + H + ', grayscale range ' +
          HEIGHT_RANGE.min + 'm..' + HEIGHT_RANGE.max + 'm).');
      }, 'image/png');
    },

    async importHeightmapPng(ctx, file) {
      const state = ctx.getState();
      const dataUrl = await readFileAsDataURL(file);
      const img = await loadImage(dataUrl);
      const b = state.world;
      const spanX = b.maxX - b.minX, spanZ = b.maxZ - b.minZ;
      const cell = 8;
      const gw = Math.max(2, Math.ceil(spanX / cell) + 1);
      const gh = Math.max(2, Math.ceil(spanZ / cell) + 1);
      const c = document.createElement('canvas');
      c.width = gw; c.height = gh;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0, gw, gh);
      const data = g.getImageData(0, 0, gw, gh).data;
      const values = new Array(gw * gh).fill(0);
      const range = HEIGHT_RANGE.max - HEIGHT_RANGE.min;
      for (let iz = 0; iz < gh; iz++) {
        const wz = b.minZ + iz * cell;
        for (let ix = 0; ix < gw; ix++) {
          const p = (iz * gw + ix) * 4;
          const lum = (data[p] * 0.299 + data[p + 1] * 0.587 + data[p + 2] * 0.114) / 255;
          const h = HEIGHT_RANGE.min + lum * range;
          const wx = b.minX + ix * cell;
          const base = CC.EditorTerrain ? CC.EditorTerrain.baseHeightAt(state, wx, wz) : 0;
          const poly = CC.EditorTerrain ? CC.EditorTerrain.polygonElevationAt(state, wx, wz) : 0;
          values[iz * gw + ix] = Math.round((h - base - poly) * 1000) / 1000;
        }
      }
      ctx.pushUndo('Import Heightmap PNG');
      state.elevation = { hills: [], points: [], grid: createGrid() };
      state.probeDirty = true;
      state.dataRevision = (state.dataRevision || 0) + 1;
      ctx.afterChange();
      ctx.setMessage('Imported heightmap from ' + file.name + ' (' + gw + '×' + gh + ' grid).');
      return true;

      function createGrid() {
        return {
          minX: b.minX, minZ: b.minZ, cell: cell,
          width: gw, height: gh, values: values
        };
      }
    },

    // ---------- biome mask PNG ----------
    exportBiomeMaskPng(ctx) {
      const state = ctx.getState();
      const b = state.world;
      const spanX = b.maxX - b.minX, spanZ = b.maxZ - b.minZ;
      const maxDim = 300;
      const scale = Math.min(maxDim / spanX, maxDim / spanZ);
      const W = Math.max(16, Math.round(spanX * scale));
      const H = Math.max(16, Math.round(spanZ * scale));
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const g = c.getContext('2d');
      const img = g.createImageData(W, H);
      const d = img.data;
      const T = CC.EditorTerrain;
      const BIOME_RGB = T ? T.BIOME_RGB : {};
      const screen = function (wx, wz) {
        return [(wx - b.minX) / spanX * W, (wz - b.minZ) / spanZ * H];
      };
      // Rasterize terrain polygons with their biome colours first.
      if (T) {
        const sorted = T.sortedAreaIndices(state);
        sorted.forEach(function (idx) {
          const a = state.terrainAreas[idx];
          if (!a || !Array.isArray(a.points) || a.points.length < 3) return;
          let biome = a.type;
          if (a.biome) biome = a.biome;
          if (biome === 'wet_sand' || biome === 'wetsand') biome = 'wetsand';
          if (biome === 'beach') biome = 'beach';
          if (biome === 'sand') biome = 'sand';
          if (biome === 'land') biome = 'grass';
          const rgb = BIOME_RGB[biome] || BIOME_RGB.grass;
          g.beginPath();
          a.points.forEach(function (p, i) {
            const s = screen(p[0], p[1]);
            if (i === 0) g.moveTo(s[0], s[1]); else g.lineTo(s[0], s[1]);
          });
          g.closePath();
          g.fillStyle = 'rgb(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ')';
          g.fill();
        });
        // Overlay painted biome mask.
        const m = state.biomeMask;
        if (m && m.revision) {
          const mc = T.biomeMaskCanvas(state);
          g.globalAlpha = 1;
          g.drawImage(mc, 0, 0, W, H);
        }
        const painted = g.getImageData(0, 0, W, H);
        const dd = painted.data;
        const colorList = [];
        Object.keys(BIOME_RGB).forEach(function (name) {
          if (['land', 'roads', 'sand2'].indexOf(name) >= 0) return;
          colorList.push({ name: name, rgb: BIOME_RGB[name] });
        });
        for (let i = 0; i < W * H; i++) {
          const p = i * 4;
          const r = dd[p], gg = dd[p + 1], bb = dd[p + 2];
          if (r === 0 && gg === 0 && bb === 0) {
            // No polygon: classify from the base map classes.
            const wx = b.minX + ((i % W) + 0.5) / W * spanX;
            const wz = b.minZ + (Math.floor(i / W) + 0.5) / H * spanZ;
            let biome = T.baseBiomeAt(state, wx, wz, T.gameWaterMaskAt(wx, wz));
            if (biome === 'land') biome = 'grass';
            if (biome === 'beach') biome = 'sand';
            const rgb2 = BIOME_RGB[biome] || BIOME_RGB.grass;
            d[p] = rgb2[0]; d[p + 1] = rgb2[1]; d[p + 2] = rgb2[2]; d[p + 3] = 255;
            continue;
          }
          let best = colorList[0], bestD = Infinity;
          colorList.forEach(function (entry) {
            const col = entry.rgb;
            const dist = (col[0] - r) * (col[0] - r) + (col[1] - gg) * (col[1] - gg) + (col[2] - bb) * (col[2] - bb);
            if (dist < bestD) { bestD = dist; best = entry; }
          });
          const rgb2 = best ? best.rgb : [128, 128, 128];
          d[p] = rgb2[0]; d[p + 1] = rgb2[1]; d[p + 2] = rgb2[2]; d[p + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
      c.toBlob(function (blob) {
        if (!blob) { ctx.setMessage('Could not encode biome mask PNG.'); return; }
        download(ctx, blob, 'biome-mask.png');
        ctx.setMessage('Exported biome-mask.png (' + W + '×' + H + ' RGBA: green=grass, brown=dirt, yellow=sand, tan=wet sand, grey=rock, blue=water).');
      }, 'image/png');
    },

    async importBiomeMaskPng(ctx, file) {
      const state = ctx.getState();
      const T = CC.EditorTerrain;
      if (!T) return false;
      const dataUrl = await readFileAsDataURL(file);
      const img = await loadImage(dataUrl);
      const m = T.ensureBiomeMask(state);
      const c = document.createElement('canvas');
      c.width = m.width; c.height = m.height;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0, m.width, m.height);
      const data = g.getImageData(0, 0, m.width, m.height).data;
      ctx.pushUndo('Import Biome Mask PNG');
      m.codes.fill(0);
      m.strength.fill(0);
      for (let i = 0; i < m.width * m.height; i++) {
        const p = i * 4;
        if (data[p + 3] < 20) continue;
        const biome = T.nearestBiomeRgb([data[p], data[p + 1], data[p + 2]], true);
        if (!biome) continue;
        m.codes[i] = T.CODE_BY_BIOME[biome] || 0;
        m.strength[i] = data[p + 3];
      }
      m.canvas = null;
      m.revision++;
      state.biomeStrokes = [];
      state.probeDirty = true;
      state.dataRevision = (state.dataRevision || 0) + 1;
      ctx.afterChange();
      ctx.setMessage('Imported biome mask from ' + file.name + ' (' + m.width + '×' + m.height + ' cells). Use “Bake Biome Paint” to turn it into terrain polygons.');
      return true;
    },

    // ---------- glTF / GLB placement metadata ----------
    buildPlacementGLTF(state) {
      const nodes = [];
      function addNode(kind, a, index) {
        if (!a || a.x == null || a.z == null) return;
        const rot = num(a.rot, 0);
        const scale = Math.max(0.05, num(a.scale, 1));
        nodes.push({
          name: a.name || (kind + '_' + index),
          translation: [num(a.x, 0), num(a.y, 0), num(a.z, 0)],
          rotation: [0, Math.sin(rot / 2), 0, Math.cos(rot / 2)],
          scale: [scale, scale, scale],
          extras: {
            kind: kind, type: a.type || kind, editorIndex: index,
            id: a.id || null, model: a.model || a.modelKey || a.key || null,
            texture: a.texture || null,
            name: a.name || null,
            w: a.w == null ? null : a.w, l: a.l == null ? null : a.l,
            h: a.h == null ? null : a.h,
            description: a.description || '',
            tags: Array.isArray(a.tags) ? a.tags.slice() : [],
            prefabId: a.prefabId || null,
            prefabInstanceId: a.prefabInstanceId || null
          }
        });
      }
      state.assets.forEach(function (a, i) { addNode('asset', a, i); });
      state.buildings.forEach(function (a, i) { addNode('building', a, i); });
      state.landmarks.forEach(function (a, i) { addNode('landmark', a, i); });
      state.elevation && Array.isArray(state.elevation.hills) && state.elevation.hills.forEach(function (h, i) {
        nodes.push({
          name: 'hill_' + i,
          translation: [num(h.x, 0), 0, num(h.z, 0)],
          extras: { kind: 'hill', type: 'elevation', editorIndex: i, r: h.r, h: h.h, falloffCurve: h.falloffCurve || 'quad' }
        });
      });
      return {
        asset: { version: '2.0', generator: 'Coastal Cruise Map Editor ' + SCHEMA_VERSION },
        scene: 0,
        scenes: [{ name: state.mapName || 'Map', nodes: nodes.map(function (_, i) { return i; }) }],
        nodes: nodes,
        extras: {
          schemaVersion: SCHEMA_VERSION,
          mapName: state.mapName || '',
          world: clone(state.world),
          placementMetadata: true
        }
      };
    },

    exportPlacementGLTF(ctx) {
      const state = ctx.getState();
      const gltf = Schema.buildPlacementGLTF(state);
      const blob = new Blob([JSON.stringify(gltf, null, 2)], { type: 'model/gltf+json' });
      download(ctx, blob, 'map-placements.gltf');
      ctx.setMessage('Exported map-placements.gltf with ' + gltf.nodes.length + ' placement nodes.');
    },

    // Minimal valid GLB container carrying the placement metadata JSON chunk.
    exportPlacementGLB(ctx) {
      const state = ctx.getState();
      const gltf = Schema.buildPlacementGLTF(state);
      let jsonBytes = new TextEncoder().encode(JSON.stringify(gltf));
      const pad = (4 - (jsonBytes.length % 4)) % 4;
      if (pad) {
        const padded = new Uint8Array(jsonBytes.length + pad);
        padded.set(jsonBytes);
        for (let i = 0; i < pad; i++) padded[jsonBytes.length + i] = 0x20;
        jsonBytes = padded;
      }
      const total = 12 + 8 + jsonBytes.length;
      const out = new Uint8Array(total);
      const dv = new DataView(out.buffer);
      dv.setUint32(0, 0x46546C67, true); // 'glTF'
      dv.setUint32(4, 2, true);
      dv.setUint32(8, total, true);
      dv.setUint32(12, jsonBytes.length, true);
      dv.setUint32(16, 0x4E4F534A, true); // 'JSON'
      out.set(jsonBytes, 20);
      download(ctx, new Blob([out], { type: 'model/gltf-binary' }), 'map-placements.glb');
      ctx.setMessage('Exported map-placements.glb with ' + gltf.nodes.length + ' placement nodes.');
    },

    async importPlacementMetadata(ctx, file) {
      const state = ctx.getState();
      let data;
      try {
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        if (bytes.length >= 20 && bytes[0] === 0x67 && bytes[1] === 0x6C && bytes[2] === 0x54 && bytes[3] === 0x46) {
          const dv = new DataView(buf);
          const jsonLen = dv.getUint32(12, true);
          const chunkType = dv.getUint32(16, true);
          if (chunkType !== 0x4E4F534A) throw new Error('GLB missing JSON chunk.');
          const jsonText = new TextDecoder().decode(bytes.slice(20, 20 + jsonLen));
          data = JSON.parse(jsonText);
        } else {
          const text = new TextDecoder().decode(bytes);
          data = JSON.parse(text);
        }
      } catch (e) { throw new Error('Invalid glTF/GLB/JSON placement file.'); }
      const nodes = Array.isArray(data.nodes) ? data.nodes : [];
      if (!nodes.length) throw new Error('No nodes found in placement metadata.');
      ctx.pushUndo('Import glTF Placement Metadata');
      let updated = 0, created = 0;
      const arrays = { building: state.buildings, landmark: state.landmarks, asset: state.assets };
      nodes.forEach(function (node) {
        const ex = node.extras || {};
        if (ex.kind === 'hill' || !ex.kind) return;
        const arr = arrays[ex.kind];
        if (!arr) return;
        const t = Array.isArray(node.translation) ? node.translation : null;
        const x = t ? num(t[0], 0) : null;
        const z = t ? num(t[2], 0) : null;
        if (x == null || z == null) return;
        let target = null;
        if (ex.id) target = arr.find(function (a) { return a && a.id === ex.id; });
        if (!target && ex.name) target = arr.find(function (a) { return a && a.name === ex.name; });
        if (!target && Number.isInteger(ex.editorIndex) && arr[ex.editorIndex]) {
          const cand = arr[ex.editorIndex];
          if (!cand.name || !ex.name || cand.name === ex.name) target = cand;
        }
        if (!target && ex.kind === 'asset' && ex.model && CC.AssetLoader && CC.AssetLoader.models && CC.AssetLoader.models[ex.model]) {
          target = {
            id: ex.id || ('import_' + Date.now() + '_' + created),
            type: ex.type || 'model', model: ex.model,
            name: ex.name || ('Imported ' + ex.model),
            description: ex.description || '',
            x: x, z: z, y: 0, scale: 1, rot: 0
          };
          arr.push(target);
          created++;
        }
        if (!target) return;
        const oldX = target.x, oldZ = target.z;
        target.x = x; target.z = z;
        if (t && t[1] != null) target.y = num(t[1], target.y || 0);
        if (Array.isArray(node.rotation)) {
          const qy = num(node.rotation[1], 0), qw = num(node.rotation[3], 1);
          target.rot = 2 * Math.atan2(qy, qw);
        }
        if (Array.isArray(node.scale) && node.scale.length) {
          const s = num(node.scale[0], 1);
          if (target.type === 'model' || target.type === 'glb' || target.type === 'gltf') target.scale = Math.max(0.05, s);
          else if (s !== 1) {
            target.w = Math.max(1, num(target.w, 8) * s);
            target.l = Math.max(1, num(target.l, 8) * s);
            target.h = Math.max(0.5, num(target.h, 4) * s);
          }
        }
        if (ex.tags && Array.isArray(ex.tags)) target.tags = ex.tags.slice();
        if (ex.description) target.description = ex.description;
        void oldX; void oldZ;
        updated++;
      });
      ctx.afterChange();
      ctx.setMessage('Imported placement metadata from ' + file.name + ': ' + updated + ' updated, ' + created + ' created.');
      return true;
    }
  });
})();
