/* Coastal Cruise Map Editor - searchable scene outliner, hierarchy grouping,
   isolate selection and hide unselected. Editor-only visibility state is kept
   out of exported map data. */
(function () {
  'use strict';
  const CC = (window.CC = window.CC || {});

  function num(v, fb) { const n = Number(v); return Number.isFinite(n) ? n : fb; }

  function keyFor(ref) {
    if (!ref) return '';
    if (ref.kind === 'mission') return 'mission:' + ref.mission + ':' + ref.index;
    if (ref.kind === 'road') return 'road:' + ref.index;
    if (ref.kind === 'terrain') return 'terrain:' + ref.index;
    if (ref.kind === 'hill') return 'hill:' + ref.index;
    return ref.kind + ':' + ref.index;
  }

  function centerOfPoints(pts) {
    if (!pts || !pts.length) return { x: 0, z: 0, r: 10 };
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    pts.forEach(function (p) {
      if (!p) return;
      if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
      if (p[1] < minZ) minZ = p[1]; if (p[1] > maxZ) maxZ = p[1];
    });
    if (!Number.isFinite(minX)) return { x: 0, z: 0, r: 10 };
    return {
      x: (minX + maxX) * 0.5, z: (minZ + maxZ) * 0.5,
      r: Math.max(8, Math.hypot(maxX - minX, maxZ - minZ) * 0.5)
    };
  }

  const Outliner = (CC.EditorOutliner = {
    keyFor: keyFor,

    ensure(state) {
      if (!Array.isArray(state.outlinerHidden)) state.outlinerHidden = [];
      if (!Array.isArray(state.isolatedKeys)) state.isolatedKeys = [];
      if (!state.outlinerSearch) state.outlinerSearch = '';
      if (!state.outlinerGroupBy) state.outlinerGroupBy = 'layer';
      if (!state.outlinerLayerFilter) state.outlinerLayerFilter = '';
    },

    isRenderable(state, key) {
      Outliner.ensure(state);
      if (state.isolatedKeys.length) return state.isolatedKeys.indexOf(key) >= 0;
      return state.outlinerHidden.indexOf(key) < 0;
    },

    isHidden(state, key) {
      Outliner.ensure(state);
      return state.outlinerHidden.indexOf(key) >= 0;
    },

    allKeys(state) {
      const keys = [];
      (state.terrainAreas || []).forEach(function (_, i) { keys.push('terrain:' + i); });
      ((state.elevation && state.elevation.hills) || []).forEach(function (_, i) { keys.push('hill:' + i); });
      (state.roads || []).forEach(function (_, i) { keys.push('road:' + i); });
      (state.buildings || []).forEach(function (_, i) { keys.push('building:' + i); });
      (state.landmarks || []).forEach(function (_, i) { keys.push('landmark:' + i); });
      (state.assets || []).forEach(function (_, i) { keys.push('asset:' + i); });
      (state.missions || []).forEach(function (m, mi) {
        (m.actions || []).forEach(function (_, wi) { keys.push('mission:' + mi + ':' + wi); });
      });
      return keys;
    },

    collectEntries(ctx) {
      const state = ctx.getState();
      const Layer = CC.EditorLayers;
      const entries = [];
      function push(entry) {
        entry.key = keyFor(entry.ref);
        entries.push(entry);
      }
      (state.terrainAreas || []).forEach(function (a, i) {
        if (!a) return;
        const c = centerOfPoints(a.points);
        push({
          ref: { kind: 'terrain', index: i },
          layer: a.prefabInstanceId ? 'prefabs' : 'terrain', group: a.prefabInstanceId ? ('prefab:' + a.prefabInstanceId) : 'layer:terrain',
          label: 'Terrain · ' + (a.type || 'land') + (a.mergedGroupId ? ' (merged)' : ''),
          sub: (a.edgeFalloff ? 'falloff ' + a.edgeFalloff + 'm' : 'hard edge') + (a.elevation ? ' · ' + a.elevation + 'm' : ''),
          x: c.x, z: c.z, r: c.r
        });
      });
      ((state.elevation && state.elevation.hills) || []).forEach(function (h, i) {
        if (!h) return;
        push({
          ref: { kind: 'hill', index: i },
          layer: h.prefabInstanceId ? 'prefabs' : 'elevation', group: h.prefabInstanceId ? ('prefab:' + h.prefabInstanceId) : 'layer:elevation',
          label: 'Hill · +' + num(h.h, 0).toFixed(1) + 'm',
          sub: 'r ' + num(h.r, 25).toFixed(0) + 'm · ' + (h.falloffCurve || 'quad'),
          x: num(h.x, 0), z: num(h.z, 0), r: Math.max(8, num(h.r, 25))
        });
      });
      (state.roads || []).forEach(function (road, i) {
        if (!road) return;
        const c = centerOfPoints(road.points);
        push({
          ref: { kind: 'road', index: i },
          layer: road.prefabInstanceId ? 'prefabs' : 'roads', group: road.prefabInstanceId ? ('prefab:' + road.prefabInstanceId) : 'layer:roads',
          label: 'Road · ' + (road.name || ('Road ' + (i + 1))),
          sub: (road.type || 'paved') + ' · ' + num(road.width, 12) + 'm' +
            (road.curve && road.curve !== 'linear' ? ' · ' + road.curve : '') +
            (road.sidewalk ? ' · sidewalk' : '') + (road.shoulder ? ' · shoulder' : ''),
          x: c.x, z: c.z, r: c.r
        });
      });
      (state.buildings || []).forEach(function (a, i) {
        if (!a) return;
        push({
          ref: { kind: 'building', index: i },
          layer: a.prefabInstanceId ? 'prefabs' : 'buildings', group: a.prefabInstanceId ? ('prefab:' + a.prefabInstanceId) : 'layer:buildings',
          label: 'Building · ' + (a.name || ('Building ' + (i + 1))),
          sub: num(a.w, 10).toFixed(0) + '×' + num(a.l, 8).toFixed(0) + 'm · h' + num(a.h, 4).toFixed(1),
          x: num(a.x, 0), z: num(a.z, 0), r: Math.max(6, Math.hypot(num(a.w, 10), num(a.l, 8)) * 0.5)
        });
      });
      (state.landmarks || []).forEach(function (a, i) {
        if (!a) return;
        push({
          ref: { kind: 'landmark', index: i },
          layer: a.prefabInstanceId ? 'prefabs' : 'buildings', group: a.prefabInstanceId ? ('prefab:' + a.prefabInstanceId) : 'layer:buildings',
          label: 'Landmark · ' + (a.name || a.type || ('Landmark ' + (i + 1))),
          sub: a.type || 'landmark',
          x: num(a.x, 0), z: num(a.z, 0), r: Math.max(6, Math.hypot(num(a.w, 8), num(a.l, 8)) * 0.5)
        });
      });
      (state.assets || []).forEach(function (a, i) {
        if (!a) return;
        const layer = a.prefabInstanceId ? 'prefabs' : 'props';
        const isModel = a.type === 'model' || a.type === 'glb' || a.type === 'gltf';
        const fp = isModel && CC.AssetLoader && CC.AssetLoader.footprint
          ? CC.AssetLoader.footprint(a.model || a.modelKey || a.key) : null;
        const sc = num(a.scale, 1);
        const r = Math.max(4, (fp ? Math.max(fp.w, fp.l) * sc * 0.5 : Math.max(num(a.w, 4), num(a.l, 4)) * 0.5));
        push({
          ref: { kind: 'asset', index: i },
          layer: layer,
          group: a.prefabInstanceId ? ('prefab:' + a.prefabInstanceId) : ('layer:' + layer),
          label: (a.type || 'asset') + ' · ' + (a.name || a.model || a.id || ('Asset ' + (i + 1))),
          sub: (isModel ? (a.model || 'model') : (a.type || 'asset')) +
            (a.prefabId ? ' · prefab' : '') +
            (!a.hidden ? '' : ' · hidden in game'),
          x: num(a.x, 0), z: num(a.z, 0), r: r,
          prefabInstanceId: a.prefabInstanceId || null
        });
      });
      (state.missions || []).forEach(function (m, mi) {
        (m.actions || []).forEach(function (wp, wi) {
          if (!wp) return;
          push({
            ref: { kind: 'mission', mission: mi, index: wi },
            layer: 'missions',
            group: wp.prefabInstanceId ? ('prefab:' + wp.prefabInstanceId) : 'layer:missions',
            label: 'Mission · ' + (m.name || ('Mission ' + (mi + 1))) + ' · WP ' + (wi + 1) + ' ' + (wp.action || 'WAYPOINT'),
            sub: wp.name || (num(wp.altCm, 0) + 'cm'),
            x: num(wp.x, 0), z: num(wp.z, 0), r: 12,
            prefabInstanceId: wp.prefabInstanceId || null
          });
        });
      });
      // Keep layer filter metadata.
      entries.forEach(function (e) {
        e.visible = Layer ? Layer.isVisible(state, e.layer) : true;
        e.locked = Layer ? Layer.isLocked(state, e.layer) : false;
      });
      return entries;
    },

    focusEntry(ctx, entry) {
      if (!entry) return;
      ctx.focusPosition(entry.x, entry.z, entry.r);
    },

    selectEntry(ctx, entry, additive) {
      if (!entry) return;
      ctx.setSelectionRef(entry.ref, { additive: !!additive });
      ctx.afterSelectionChange();
    },

    toggleHidden(ctx, key) {
      const state = ctx.getState();
      Outliner.ensure(state);
      const idx = state.outlinerHidden.indexOf(key);
      if (idx >= 0) state.outlinerHidden.splice(idx, 1);
      else state.outlinerHidden.push(key);
      ctx.afterChange();
    },

    isolateSelection(ctx) {
      const state = ctx.getState();
      Outliner.ensure(state);
      const refs = ctx.getSelectionRefs();
      if (!refs.length) { ctx.setMessage('Select objects first to isolate them.'); return; }
      // If an asset in a prefab instance is selected, isolate the whole prefab group.
      const entries = Outliner.collectEntries(ctx);
      const selectedKeys = refs.map(keyFor);
      const groups = {};
      entries.forEach(function (e) {
        if (selectedKeys.indexOf(e.key) >= 0 && e.prefabInstanceId) groups[e.prefabInstanceId] = true;
      });
      state.isolatedKeys = entries.filter(function (e) {
        return selectedKeys.indexOf(e.key) >= 0 || (e.prefabInstanceId && groups[e.prefabInstanceId]);
      }).map(function (e) { return e.key; });
      state.outlinerHidden = [];
      ctx.afterChange();
      ctx.setMessage('Isolated ' + state.isolatedKeys.length + ' object(s). Press / again to show all.');
    },

    toggleIsolate(ctx) {
      const state = ctx.getState();
      Outliner.ensure(state);
      if (state.isolatedKeys.length) {
        state.isolatedKeys = [];
        ctx.afterChange();
        ctx.setMessage('Isolation cleared.');
      } else {
        Outliner.isolateSelection(ctx);
      }
    },

    hideUnselected(ctx) {
      const state = ctx.getState();
      Outliner.ensure(state);
      const selected = ctx.getSelectionRefs().map(keyFor);
      const all = Outliner.allKeys(state);
      state.isolatedKeys = [];
      state.outlinerHidden = all.filter(function (k) { return selected.indexOf(k) < 0; });
      ctx.afterChange();
      ctx.setMessage('Hid ' + state.outlinerHidden.length + ' unselected object(s).');
    },

    showAll(ctx) {
      const state = ctx.getState();
      Outliner.ensure(state);
      state.outlinerHidden = [];
      state.isolatedKeys = [];
      ctx.afterChange();
      ctx.setMessage('All outliner objects shown.');
    },

    init(ctx) {
      const state = ctx.getState();
      Outliner.ensure(state);
      const search = ctx.$('outlinerSearch');
      const group = ctx.$('outlinerGroupBy');
      const filter = ctx.$('outlinerLayerFilter');
      if (search) search.addEventListener('input', function () {
        state.outlinerSearch = search.value || '';
        Outliner.render(ctx);
      });
      if (group) {
        group.value = state.outlinerGroupBy;
        group.addEventListener('change', function () {
          state.outlinerGroupBy = group.value;
          Outliner.render(ctx);
        });
      }
      if (filter) {
        if (!filter.options.length) {
          const all = document.createElement('option');
          all.value = ''; all.textContent = 'All layers';
          filter.appendChild(all);
          (CC.EditorLayers ? CC.EditorLayers.defs : []).forEach(function (d) {
            const o = document.createElement('option');
            o.value = d.id; o.textContent = d.name;
            filter.appendChild(o);
          });
        }
        filter.value = state.outlinerLayerFilter || '';
        filter.addEventListener('change', function () {
          state.outlinerLayerFilter = filter.value;
          Outliner.render(ctx);
        });
      }
      const isolateBtn = ctx.$('outlinerIsolateBtn');
      if (isolateBtn) isolateBtn.addEventListener('click', function () { Outliner.isolateSelection(ctx); });
      const hideBtn = ctx.$('outlinerHideUnselectedBtn');
      if (hideBtn) hideBtn.addEventListener('click', function () { Outliner.hideUnselected(ctx); });
      const showBtn = ctx.$('outlinerShowAllBtn');
      if (showBtn) showBtn.addEventListener('click', function () { Outliner.showAll(ctx); });
      Outliner.render(ctx);
    },

    render(ctx) {
      const host = ctx.$('outlinerList');
      if (!host) return;
      const state = ctx.getState();
      Outliner.ensure(state);
      const entries = Outliner.collectEntries(ctx);
      const search = String(state.outlinerSearch || '').trim().toLowerCase();
      const layerFilter = state.outlinerLayerFilter || '';
      const selectedKeys = ctx.getSelectionRefs().map(keyFor);
      const shown = entries.filter(function (e) {
        if (layerFilter && e.layer !== layerFilter) return false;
        if (search) {
          const hay = (e.label + ' ' + (e.sub || '') + ' ' + (e.layer || '')).toLowerCase();
          if (hay.indexOf(search) < 0) return false;
        }
        return true;
      });
      const countEl = ctx.$('outlinerCount');
      if (countEl) countEl.textContent = shown.length + ' / ' + entries.length + ' objects' +
        (state.isolatedKeys.length ? ' · isolated ' + state.isolatedKeys.length : '') +
        (state.outlinerHidden.length ? ' · hidden ' + state.outlinerHidden.length : '');
      host.textContent = '';
      if (!shown.length) {
        const empty = document.createElement('div');
        empty.className = 'empty';
        empty.textContent = entries.length ? 'No objects match the current filter.' : 'Map is empty.';
        host.appendChild(empty);
        return;
      }
      const groups = new Map();
      shown.forEach(function (e) {
        let gKey, gLabel;
        if (state.outlinerGroupBy === 'parent') {
          if (e.prefabInstanceId) {
            const inst = (state.prefabInstances || []).find(function (x) { return x.id === e.prefabInstanceId; });
            const def = inst && (state.prefabs || []).find(function (p) { return p.id === inst.prefabId; });
            gKey = 'prefab:' + e.prefabInstanceId;
            gLabel = 'Prefab · ' + (def ? def.name : 'Instance') + ' @ ' +
              num(inst && inst.x, 0).toFixed(0) + ',' + num(inst && inst.z, 0).toFixed(0);
          } else {
            gKey = e.group;
            const ldef = CC.EditorLayers && CC.EditorLayers.defs.find(function (d) { return d.id === e.layer; });
            gLabel = ldef ? ldef.name : (e.layer || 'Other');
          }
        } else {
          gKey = 'layer:' + e.layer;
          const ldef = CC.EditorLayers && CC.EditorLayers.defs.find(function (d) { return d.id === e.layer; });
          gLabel = ldef ? ldef.name : (e.layer || 'Other');
        }
        if (!groups.has(gKey)) groups.set(gKey, { label: gLabel, items: [] });
        groups.get(gKey).items.push(e);
      });
      groups.forEach(function (group) {
        const header = document.createElement('div');
        header.className = 'outlinerGroup';
        header.textContent = group.label + ' (' + group.items.length + ')';
        host.appendChild(header);
        group.items.forEach(function (e) {
          const row = document.createElement('div');
          const selected = selectedKeys.indexOf(e.key) >= 0;
          const renderable = Outliner.isRenderable(state, e.key);
          row.className = 'outlinerRow' + (selected ? ' selected' : '') +
            (renderable ? '' : ' hiddenObj') + (e.locked ? ' locked' : '');
          row.title = 'Click to select · Double-click to focus camera';
          const eye = document.createElement('button');
          eye.type = 'button';
          eye.className = 'iconBtn tiny';
          eye.textContent = renderable ? '👁' : '🚫';
          eye.title = renderable ? 'Hide object in editor' : 'Show object in editor';
          eye.addEventListener('click', function (ev) {
            ev.stopPropagation();
            Outliner.toggleHidden(ctx, e.key);
          });
          row.appendChild(eye);
          const label = document.createElement('span');
          label.className = 'outlinerLabel';
          label.textContent = e.label;
          row.appendChild(label);
          if (e.sub) {
            const sub = document.createElement('span');
            sub.className = 'outlinerSub';
            sub.textContent = e.sub;
            row.appendChild(sub);
          }
          row.addEventListener('click', function (ev) {
            Outliner.selectEntry(ctx, e, ev.shiftKey);
          });
          row.addEventListener('dblclick', function (ev) {
            ev.preventDefault();
            Outliner.focusEntry(ctx, e);
          });
          host.appendChild(row);
        });
      });
    }
  });
})();
