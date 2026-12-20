/* Coastal Cruise Map Editor - LDtk-style prefab/entity stamp system.
   Prefab definitions and instance anchors are stored under editorMeta.prefabs /
   editorMeta.prefabInstances; stamped items are baked as normal map objects
   carrying optional prefabId/prefabInstanceId fields (ignored by runtime). */
(function () {
  'use strict';
  const CC = (window.CC = window.CC || {});

  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function num(v, fb) { const n = Number(v); return Number.isFinite(n) ? n : fb; }
  function uid(prefix) { return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6); }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rotateOffset(dx, dz, rot) {
    const c = Math.cos(rot || 0), s = Math.sin(rot || 0);
    return { x: dx * c + dz * s, z: -dx * s + dz * c };
  }

  function parseProps(text) {
    const out = {};
    const raw = String(text || '').trim();
    if (!raw) return out;
    if (raw.charAt(0) === '{') {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          Object.keys(parsed).forEach(function (k) { out[k] = parsed[k]; });
          return out;
        }
      } catch (e) { /* fall through to key=value */ }
    }
    raw.split(/\r?\n/).forEach(function (line) {
      const s = line.trim();
      if (!s || s.charAt(0) === '#') return;
      const idx = s.search(/[=:]/);
      if (idx < 0) { out[s] = true; return; }
      const key = s.slice(0, idx).trim();
      const val = s.slice(idx + 1).trim();
      if (!key) return;
      let v = val;
      if (val === 'true') v = true;
      else if (val === 'false') v = false;
      else if (val !== '' && !isNaN(Number(val))) v = Number(val);
      out[key] = v;
    });
    return out;
  }

  function formatProps(props) {
    if (!props || typeof props !== 'object') return '';
    return Object.keys(props).map(function (k) {
      const v = props[k];
      return k + '=' + (typeof v === 'object' ? JSON.stringify(v) : String(v));
    }).join('\n');
  }

  function itemKindForRef(ref, ctx) {
    if (!ref) return null;
    if (ref.kind === 'asset' || ref.kind === 'building' || ref.kind === 'landmark' ||
        ref.kind === 'hill' || ref.kind === 'mission' || ref.kind === 'terrain') return ref.kind;
    if (ref.kind === 'road') return 'road';
    return null;
  }

  function positionForItem(kind, ref, obj, ctx) {
    if (!obj) return null;
    if (kind === 'mission') return { x: num(obj.x, 0), z: num(obj.z, 0) };
    if (kind === 'road') {
      const pts = obj.points || [];
      if (!pts.length) return null;
      // Use first point as item anchor; full points are stored relative below.
      return { x: pts[0][0], z: pts[0][1] };
    }
    if (kind === 'terrain') {
      const pts = obj.points || [];
      if (!pts.length) return null;
      let sx = 0, sz = 0;
      pts.forEach(function (p) { sx += p[0]; sz += p[1]; });
      return { x: sx / pts.length, z: sz / pts.length };
    }
    return { x: num(obj.x, 0), z: num(obj.z, 0) };
  }

  const Prefabs = (CC.EditorPrefabs = {
    parseProps: parseProps,
    formatProps: formatProps,

    ensure(state) {
      if (!Array.isArray(state.prefabs)) state.prefabs = [];
      if (!Array.isArray(state.prefabInstances)) state.prefabInstances = [];
      state.prefabs.forEach(function (p) {
        if (!p.id) p.id = uid('prefab');
        if (!p.name) p.name = 'Prefab';
        if (!p.properties || typeof p.properties !== 'object') p.properties = {};
        if (!Array.isArray(p.items)) p.items = [];
        if (!p.variance || typeof p.variance !== 'object') p.variance = {};
        if (p.variance.randomRotation == null) p.variance.randomRotation = false;
        if (p.variance.scaleVariance == null) p.variance.scaleVariance = 0;
        if (p.variance.rotationJitter == null) p.variance.rotationJitter = 0;
        p.variance.randomRotation = !!p.variance.randomRotation;
        p.variance.scaleVariance = Math.max(0, Math.min(0.8, num(p.variance.scaleVariance, 0)));
        p.variance.rotationJitter = Math.max(0, Math.min(180, num(p.variance.rotationJitter, 0)));
        p.items.forEach(function (it) {
          if (it && it.data && it.dx == null) it.dx = 0;
          if (it && it.data && it.dz == null) it.dz = 0;
        });
      });
      return state.prefabs;
    },

    find(state, id) {
      return (state.prefabs || []).find(function (p) { return p.id === id; }) || null;
    },

    instanceCount(state, prefabId) {
      return (state.prefabInstances || []).filter(function (i) { return i.prefabId === prefabId; }).length;
    },

    createFromSelection(ctx, name, propsText) {
      const state = ctx.getState();
      Prefabs.ensure(state);
      const refs = ctx.getSelectionRefs();
      if (!refs.length) {
        ctx.setMessage('Select assets, buildings, hills, roads or waypoints first to create a prefab.');
        return null;
      }
      const items = [];
      const seen = {};
      refs.forEach(function (ref) {
        const kind = itemKindForRef(ref, ctx);
        if (!kind) return;
        // For roads, collapse vertex selections into the whole road.
        const key = kind === 'road' ? 'road:' + ref.index
          : kind === 'mission' ? 'mission:' + ref.mission + ':' + ref.index
            : kind + ':' + ref.index;
        if (seen[key]) return;
        seen[key] = true;
        const obj = ctx.getObjectByRef(ref);
        if (!obj) return;
        const pos = positionForItem(kind, ref, obj, ctx);
        if (!pos) return;
        let data = clone(obj);
        if (kind === 'mission') {
          const m = state.missions && state.missions[ref.mission];
          data = {
            waypoint: clone(obj),
            missionName: m ? (m.name || 'Mission') : 'Mission',
            missionMeta: m ? {
              nav_wp_radius: m.nav_wp_radius, nav_wp_safe_distance: m.nav_wp_safe_distance,
              nav_wp_enforce_altitude: m.nav_wp_enforce_altitude
            } : null
          };
        }
        items.push({ kind: kind, data: data, dx: pos.x, dz: pos.z });
      });
      if (!items.length) {
        ctx.setMessage('Selection has no prefab-compatible objects.');
        return null;
      }
      // Origin = centroid of item anchors.
      let ox = 0, oz = 0;
      items.forEach(function (it) { ox += it.dx; oz += it.dz; });
      ox /= items.length; oz /= items.length;
      items.forEach(function (it) {
        it.dx = it.dx - ox;
        it.dz = it.dz - oz;
        if (it.kind === 'road' && it.data && Array.isArray(it.data.points)) {
          it.data.points = it.data.points.map(function (p) { return [p[0] - ox, p[1] - oz]; });
          if (Array.isArray(it.data.handles)) {
            // Handles are relative offsets already.
          }
        } else if (it.kind === 'mission' && it.data && it.data.waypoint) {
          it.data.waypoint.x = num(it.data.waypoint.x, 0) - ox;
          it.data.waypoint.z = num(it.data.waypoint.z, 0) - oz;
        } else if (it.kind === 'terrain' && it.data && Array.isArray(it.data.points)) {
          it.data.points = it.data.points.map(function (p) { return [p[0] - ox, p[1] - oz]; });
        } else if (it.data) {
          it.data.x = num(it.data.x, 0) - ox;
          it.data.z = num(it.data.z, 0) - oz;
        }
      });
      const prefab = {
        id: uid('prefab'),
        name: String(name || '').trim() || ('Prefab ' + (state.prefabs.length + 1)),
        properties: parseProps(propsText),
        items: items,
        variance: {
          randomRotation: !!(ctx.$('prefabNewVarianceRot') && ctx.$('prefabNewVarianceRot').checked),
          scaleVariance: Number(ctx.$('prefabNewVarianceScale') ? ctx.$('prefabNewVarianceScale').value : 0) / 100,
          rotationJitter: 0
        },
        createdAt: new Date().toISOString()
      };
      ctx.pushUndo('Create Prefab: ' + prefab.name);
      state.prefabs.push(prefab);
      state.editingPrefabId = prefab.id;
      state.activePrefabId = prefab.id;
      ctx.afterChange();
      ctx.setMessage('Created prefab "' + prefab.name + '" with ' + items.length +
        ' item(s). Click the prefab list to stamp instances on the map.');
      return prefab;
    },

    instantiateItem(ctx, def, item, instance, index) {
      const state = ctx.getState();
      const seed = instance.seed || 1;
      const rnd = mulberry32(seed + index * 7919 + 17);
      const scale = num(instance.scale, 1);
      const rot = num(instance.rot, 0);
      const pos = rotateOffset(num(item.dx, 0) * scale, num(item.dz, 0) * scale, rot);
      const gx = instance.x + pos.x;
      const gz = instance.z + pos.z;
      const defVar = def.variance || {};
      const jitterRad = defVar.rotationJitter ? ((rnd() * 2 - 1) * defVar.rotationJitter * Math.PI / 180) : 0;
      const surface = CC.EditorSnapping ? CC.EditorSnapping.surfaceEnabled(state) : true;

      function tag(obj) {
        obj.prefabId = def.id;
        obj.prefabInstanceId = instance.id;
        obj.prefabItemIndex = index;
        if (item.kind !== 'mission') obj.id = obj.id ? obj.id : uid('prefabitem');
        return obj;
      }

      if (item.kind === 'asset') {
        const a = clone(item.data);
        a.id = uid('prefabitem');
        a.x = gx; a.z = gz;
        a.rot = num(item.data.rot, 0) + rot + jitterRad;
        if (a.scale != null || a.type === 'model' || a.type === 'glb' || a.type === 'gltf' || a.type === 'tree') {
          a.scale = Math.max(0.05, num(item.data.scale, 1) * scale);
        }
        if (a.w != null) a.w = num(item.data.w, 4) * scale;
        if (a.l != null) a.l = num(item.data.l, 4) * scale;
        if (a.h != null) a.h = num(item.data.h, 3) * scale;
        if (surface) {
          a.y = 0;
          a.seatedElevation = ctx.terrainHeightAt ? ctx.terrainHeightAt(gx, gz) : 0;
        }
        tag(a);
        state.assets.push(a);
        return { kind: 'asset', index: state.assets.length - 1 };
      }
      if (item.kind === 'building') {
        const a = clone(item.data);
        a.x = gx; a.z = gz;
        a.rot = num(item.data.rot, 0) + rot + jitterRad;
        a.w = Math.max(1, num(item.data.w, 10) * scale);
        a.l = Math.max(1, num(item.data.l, 8) * scale);
        if (a.h != null) a.h = Math.max(0.5, num(item.data.h, 4) * scale);
        tag(a);
        state.buildings.push(a);
        return { kind: 'building', index: state.buildings.length - 1 };
      }
      if (item.kind === 'landmark') {
        const a = clone(item.data);
        a.x = gx; a.z = gz;
        a.rot = num(item.data.rot, 0) + rot + jitterRad;
        a.w = Math.max(1, num(item.data.w, 8) * scale);
        a.l = Math.max(1, num(item.data.l, 8) * scale);
        if (a.h != null) a.h = Math.max(0.5, num(item.data.h, 4) * scale);
        tag(a);
        state.landmarks.push(a);
        return { kind: 'landmark', index: state.landmarks.length - 1 };
      }
      if (item.kind === 'hill') {
        if (!state.elevation) state.elevation = { hills: [], points: [], grid: null };
        if (!Array.isArray(state.elevation.hills)) state.elevation.hills = [];
        const a = clone(item.data);
        a.x = gx; a.z = gz;
        a.r = Math.max(1, num(item.data.r, 25) * scale);
        a.h = num(item.data.h, 10) * scale;
        tag(a);
        state.elevation.hills.push(a);
        return { kind: 'hill', index: state.elevation.hills.length - 1 };
      }
      if (item.kind === 'road') {
        const a = clone(item.data);
        a.name = (a.name || 'Prefab Road') + ' · ' + def.name;
        if (Array.isArray(a.points)) {
          a.points = a.points.map(function (p) {
            const loc = rotateOffset(p[0] * scale, p[1] * scale, rot);
            return [instance.x + loc.x, instance.z + loc.z];
          });
        }
        if (a.width != null) a.width = num(a.width, 12) * scale;
        if (Array.isArray(a.pointWidths)) a.pointWidths = a.pointWidths.map(function (w) { return num(w, 12) * scale; });
        tag(a);
        if (!Array.isArray(state.roads)) state.roads = [];
        state.roads.push(a);
        return { kind: 'road', index: state.roads.length - 1 };
      }
      if (item.kind === 'terrain') {
        const a = clone(item.data);
        if (Array.isArray(a.points)) {
          a.points = a.points.map(function (p) {
            const loc = rotateOffset(p[0] * scale, p[1] * scale, rot);
            return [instance.x + loc.x, instance.z + loc.z];
          });
        }
        tag(a);
        if (!Array.isArray(state.terrainAreas)) state.terrainAreas = [];
        state.terrainAreas.push(a);
        return { kind: 'terrain', index: state.terrainAreas.length - 1 };
      }
      if (item.kind === 'mission') {
        const wrap = clone(item.data || {});
        const wp = wrap.waypoint || {};
        let mIndex = state.missionEditIndex;
        let m = state.missions && state.missions[mIndex];
        if (!m) {
          const newM = ctx.newMission ? ctx.newMission('Prefab: ' + def.name) : {
            name: 'Prefab: ' + def.name, version: 1, actions: [], home: null,
            nav_wp_radius: 200, nav_wp_safe_distance: 500, nav_wp_enforce_altitude: true,
            finalAction: 'RTH'
          };
          state.missions = state.missions || [];
          state.missions.push(newM);
          mIndex = state.missions.length - 1;
          state.missionEditIndex = mIndex;
          m = newM;
        }
        if (!Array.isArray(m.actions)) m.actions = [];
        const loc = rotateOffset(num(wp.x, 0) * scale, num(wp.z, 0) * scale, rot);
        wp.x = instance.x + loc.x;
        wp.z = instance.z + loc.z;
        wp.altCm = wp.altCm;
        wp.name = wp.name || def.name;
        wp.prefabId = def.id;
        wp.prefabInstanceId = instance.id;
        wp.prefabItemIndex = index;
        m.actions.push(wp);
        return { kind: 'mission', mission: mIndex, index: m.actions.length - 1 };
      }
      return null;
    },

    stamp(ctx, prefabId, x, z, opts) {
      const state = ctx.getState();
      Prefabs.ensure(state);
      const def = Prefabs.find(state, prefabId);
      if (!def) { ctx.setMessage('Prefab not found.'); return null; }
      const options = opts || {};
      if (!options.noUndo) ctx.pushUndo('Stamp Prefab: ' + def.name);
      const seed = Math.floor(Math.random() * 0xffffffff);
      const rnd = mulberry32(seed);
      const variance = def.variance || {};
      const rot = options.rot != null ? Number(options.rot)
        : (variance.randomRotation ? rnd() * Math.PI * 2 : 0);
      const sv = num(variance.scaleVariance, 0);
      const scale = options.scale != null ? Number(options.scale)
        : (sv > 0 ? Math.max(0.2, 1 + (rnd() * 2 - 1) * sv) : 1);
      const instance = {
        id: uid('pinst'), prefabId: def.id, x: x, z: z,
        rot: rot, scale: scale, seed: seed, created: new Date().toISOString()
      };
      state.prefabInstances.push(instance);
      const refs = [];
      def.items.forEach(function (item, idx) {
        const ref = Prefabs.instantiateItem(ctx, def, item, instance, idx);
        if (ref) refs.push(ref);
      });
      if (!options.keepSelection) ctx.setSelectionRefs(refs);
      if (CC.EditorTerrain) {
        state.probeDirty = true;
        state.dataRevision = (state.dataRevision || 0) + 1;
      }
      ctx.afterChange();
      if (!options.silent) ctx.setMessage('Stamped prefab "' + def.name + '" (' + refs.length + ' item' +
        (refs.length === 1 ? '' : 's') + ').');
      return { instance: instance, refs: refs };
    },

    removeInstanceItems(ctx, instanceIds) {
      const state = ctx.getState();
      const idSet = {};
      instanceIds.forEach(function (id) { idSet[id] = true; });
      ['assets', 'buildings', 'landmarks', 'roads', 'terrainAreas'].forEach(function (key) {
        if (!Array.isArray(state[key])) return;
        state[key] = state[key].filter(function (o) { return !(o && idSet[o.prefabInstanceId]); });
      });
      if (state.elevation && Array.isArray(state.elevation.hills)) {
        state.elevation.hills = state.elevation.hills.filter(function (o) { return !(o && idSet[o.prefabInstanceId]); });
      }
      (state.missions || []).forEach(function (m) {
        if (m && Array.isArray(m.actions)) {
          m.actions = m.actions.filter(function (w) { return !(w && idSet[w.prefabInstanceId]); });
        }
      });
    },

    updateAllInstances(ctx, prefabId) {
      const state = ctx.getState();
      Prefabs.ensure(state);
      const def = Prefabs.find(state, prefabId);
      if (!def) return;
      const instances = state.prefabInstances.filter(function (i) { return i.prefabId === prefabId; });
      if (!instances.length) {
        ctx.setMessage('Prefab "' + def.name + '" has no stamped instances yet.');
        return;
      }
      ctx.pushUndo('Update All Prefab Instances: ' + def.name);
      Prefabs.removeInstanceItems(ctx, instances.map(function (i) { return i.id; }));
      ctx.clearSelectionRefs();
      let count = 0;
      instances.forEach(function (instance) {
        def.items.forEach(function (item, idx) {
          const ref = Prefabs.instantiateItem(ctx, def, item, instance, idx);
          if (ref) count++;
        });
      });
      ctx.afterChange();
      ctx.setMessage('Updated ' + instances.length + ' instance(s) of "' + def.name + '" (' + count + ' objects).');
    },

    deletePrefab(ctx, prefabId) {
      const state = ctx.getState();
      Prefabs.ensure(state);
      const def = Prefabs.find(state, prefabId);
      if (!def) return;
      ctx.pushUndo('Delete Prefab: ' + def.name);
      const instanceIds = state.prefabInstances.filter(function (i) { return i.prefabId === prefabId; }).map(function (i) { return i.id; });
      Prefabs.removeInstanceItems(ctx, instanceIds);
      state.prefabInstances = state.prefabInstances.filter(function (i) { return i.prefabId !== prefabId; });
      state.prefabs = state.prefabs.filter(function (p) { return p.id !== prefabId; });
      if (state.activePrefabId === prefabId) state.activePrefabId = null;
      if (state.editingPrefabId === prefabId) state.editingPrefabId = null;
      ctx.afterChange();
      ctx.setMessage('Deleted prefab "' + def.name + '" and its ' + instanceIds.length + ' instance(s).');
    },

    applyEdits(ctx, prefabId) {
      const state = ctx.getState();
      Prefabs.ensure(state);
      const def = Prefabs.find(state, prefabId);
      if (!def) return;
      const nameEl = ctx.$('prefabEditName');
      const propsEl = ctx.$('prefabEditProps');
      const rotEl = ctx.$('prefabVarianceRot');
      const scaleEl = ctx.$('prefabVarianceScale');
      const jitterEl = ctx.$('prefabRotationJitter');
      ctx.pushUndo('Edit Prefab: ' + def.name);
      if (nameEl && nameEl.value.trim()) def.name = nameEl.value.trim();
      if (propsEl) def.properties = parseProps(propsEl.value);
      def.variance = {
        randomRotation: !!(rotEl && rotEl.checked),
        scaleVariance: scaleEl ? Math.max(0, Math.min(0.8, Number(scaleEl.value) / 100)) : 0,
        rotationJitter: jitterEl ? Math.max(0, Math.min(180, Number(jitterEl.value))) : 0
      };
      def.updatedAt = new Date().toISOString();
      ctx.afterChange();
      ctx.setMessage('Saved prefab "' + def.name + '". Use “Update All Instances” to push changes to stamped copies.');
    },

    drawGhost(ctx2d, state, view, world, wx, wz) {
      if (state.tool !== 'prefabStamp' || !state.activePrefabId) return;
      const def = Prefabs.find(state, state.activePrefabId);
      if (!def) return;
      ctx2d.save();
      ctx2d.strokeStyle = 'rgba(53,198,216,0.9)';
      ctx2d.fillStyle = 'rgba(53,198,216,0.16)';
      ctx2d.lineWidth = 1.5;
      ctx2d.setLineDash([5, 4]);
      const minX = world.minX, minZ = world.minZ;
      const sx = function (x) { return (x - minX) * view.scale + view.tx; };
      const sy = function (z) { return (z - minZ) * view.scale + view.ty; };
      def.items.forEach(function (item) {
        const gx = wx + num(item.dx, 0), gz = wz + num(item.dz, 0);
        const d = item.data || {};
        const halfW = Math.max(2, num(d.w || d.r || 4, 4)) * 0.5;
        const p = { x: sx(gx), y: sy(gz) };
        const r = Math.max(5, Math.max(halfW, 3) * view.scale);
        ctx2d.beginPath();
        ctx2d.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.stroke();
      });
      const p = { x: sx(wx), y: sy(wz) };
      ctx2d.setLineDash([]);
      ctx2d.fillStyle = '#35c6d8';
      ctx2d.beginPath(); ctx2d.arc(p.x, p.y, 3.5, 0, Math.PI * 2); ctx2d.fill();
      ctx2d.font = '11px Arial';
      ctx2d.fillStyle = '#ffffff';
      ctx2d.fillText('Stamp: ' + def.name, p.x + 9, p.y - 8);
      ctx2d.restore();
    },

    init(ctx) {
      const state = ctx.getState();
      Prefabs.ensure(state);
      state.editingPrefabId = state.editingPrefabId || null;
      const createBtn = ctx.$('createPrefabBtn');
      if (createBtn) {
        createBtn.addEventListener('click', function () {
          const name = ctx.$('prefabName') ? ctx.$('prefabName').value : '';
          const props = ctx.$('prefabProps') ? ctx.$('prefabProps').value : '';
          const created = Prefabs.createFromSelection(ctx, name, props);
          if (created) {
            if (ctx.$('prefabName')) ctx.$('prefabName').value = '';
            if (ctx.$('prefabProps')) ctx.$('prefabProps').value = '';
          }
        });
      }
      const applyBtn = ctx.$('prefabApplyEditBtn');
      if (applyBtn) applyBtn.addEventListener('click', function () {
        if (state.editingPrefabId) Prefabs.applyEdits(ctx, state.editingPrefabId);
      });
      const updateBtn = ctx.$('prefabUpdateInstancesBtn');
      if (updateBtn) updateBtn.addEventListener('click', function () {
        if (state.editingPrefabId) Prefabs.updateAllInstances(ctx, state.editingPrefabId);
      });
      const stampBtn = ctx.$('prefabStampSelectedBtn');
      if (stampBtn) stampBtn.addEventListener('click', function () {
        if (!state.editingPrefabId) return;
        state.activePrefabId = state.editingPrefabId;
        ctx.setTool('prefabStamp');
      });
      const scaleEl = ctx.$('prefabNewVarianceScale');
      if (scaleEl) {
        const out = ctx.$('prefabNewVarianceScaleOut');
        const upd = function () { if (out) out.textContent = scaleEl.value + '%'; };
        scaleEl.addEventListener('input', upd); upd();
      }
      const editScaleEl = ctx.$('prefabVarianceScale');
      if (editScaleEl) {
        const out = ctx.$('prefabVarianceScaleOut');
        const upd = function () { if (out) out.textContent = editScaleEl.value + '%'; };
        editScaleEl.addEventListener('input', upd); upd();
      }
      Prefabs.renderList(ctx);
    },

    renderList(ctx) {
      const host = ctx.$('prefabList');
      if (!host) return;
      const state = ctx.getState();
      Prefabs.ensure(state);
      host.textContent = '';
      if (!state.prefabs.length) {
        const empty = document.createElement('div');
        empty.className = 'empty';
        empty.textContent = 'No prefabs yet. Select objects on the map, name the group above and click “Create Prefab”.';
        host.appendChild(empty);
      } else {
        state.prefabs.forEach(function (def) {
          const row = document.createElement('div');
          row.className = 'prefabRow' + (state.activePrefabId === def.id ? ' active' : '') +
            (state.editingPrefabId === def.id ? ' editing' : '');
          const main = document.createElement('button');
          main.type = 'button';
          main.className = 'prefabMain';
          main.title = 'Click to stamp "' + def.name + '" on the map';
          const count = Prefabs.instanceCount(state, def.id);
          main.innerHTML = '<b>' + escapeHtml(def.name) + '</b><small>' + def.items.length +
            ' items · ' + count + ' instances</small>';
          main.addEventListener('click', function () {
            state.activePrefabId = def.id;
            state.editingPrefabId = def.id;
            ctx.setTool('prefabStamp');
            Prefabs.renderList(ctx);
          });
          row.appendChild(main);
          const edit = document.createElement('button');
          edit.type = 'button'; edit.className = 'small'; edit.textContent = 'Edit';
          edit.addEventListener('click', function () {
            state.editingPrefabId = def.id;
            Prefabs.renderList(ctx);
          });
          row.appendChild(edit);
          const upd = document.createElement('button');
          upd.type = 'button'; upd.className = 'small'; upd.textContent = 'Update All';
          upd.title = 'Push the master prefab to every stamped instance';
          upd.addEventListener('click', function () { Prefabs.updateAllInstances(ctx, def.id); });
          row.appendChild(upd);
          const del = document.createElement('button');
          del.type = 'button'; del.className = 'small danger'; del.textContent = '✕';
          del.title = 'Delete prefab and its instances';
          del.addEventListener('click', function () { Prefabs.deletePrefab(ctx, def.id); });
          row.appendChild(del);
          host.appendChild(row);
        });
      }
      // Edit fields for the editing prefab.
      const box = ctx.$('prefabEditBox');
      const def = Prefabs.find(state, state.editingPrefabId);
      if (box) box.hidden = !def;
      if (def) {
        const nameEl = ctx.$('prefabEditName');
        const propsEl = ctx.$('prefabEditProps');
        const rotEl = ctx.$('prefabVarianceRot');
        const scaleEl = ctx.$('prefabVarianceScale');
        const scaleOut = ctx.$('prefabVarianceScaleOut');
        const jitterEl = ctx.$('prefabRotationJitter');
        if (nameEl && document.activeElement !== nameEl) nameEl.value = def.name;
        if (propsEl && document.activeElement !== propsEl) propsEl.value = formatProps(def.properties);
        if (rotEl) rotEl.checked = !!def.variance.randomRotation;
        if (scaleEl) {
          scaleEl.value = String(Math.round((def.variance.scaleVariance || 0) * 100));
          if (scaleOut) scaleOut.textContent = scaleEl.value + '%';
        }
        if (jitterEl) jitterEl.value = String(def.variance.rotationJitter || 0);
        const countEl = ctx.$('prefabInstanceCount');
        if (countEl) countEl.textContent = Prefabs.instanceCount(state, def.id) + ' instance(s) on map';
      }
      const stampHint = ctx.$('prefabStampHint');
      if (stampHint) {
        const active = Prefabs.find(state, state.activePrefabId);
        stampHint.textContent = active && state.tool === 'prefabStamp'
          ? 'Stamping "' + active.name + '" — click the map to place; Esc exits.'
          : '';
      }
    }
  });

  function escapeHtml(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
})();
