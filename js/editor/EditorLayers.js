/* Coastal Cruise Map Editor - editor-only layer panel / visibility / lock / opacity.
   Runtime ignores all of this; layers are exported under editorMeta.layers. */
(function () {
  'use strict';
  const CC = (window.CC = window.CC || {});

  const DEFS = [
    { id: 'terrain', name: 'Terrain Polygons', icon: '▧' },
    { id: 'elevation', name: 'Hills/Elevation', icon: '⛰' },
    { id: 'roads', name: 'Roads/Splines', icon: '╱' },
    { id: 'buildings', name: 'Buildings', icon: '▭' },
    { id: 'props', name: 'Props/Assets', icon: '♣' },
    { id: 'prefabs', name: 'Prefabs', icon: '❖' },
    { id: 'missions', name: 'Missions/Triggers', icon: '⌖' },
    { id: 'labels', name: 'Labels/Debug', icon: '🏷' }
  ];

  function clamp01(v) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 1;
  }

  const Layers = (CC.EditorLayers = {
    defs: DEFS,

    ensure(state) {
      if (!state) return null;
      if (!state.editorLayers || typeof state.editorLayers !== 'object') state.editorLayers = {};
      DEFS.forEach(function (d) {
        const cur = state.editorLayers[d.id] || {};
        state.editorLayers[d.id] = {
          visible: cur.visible !== false,
          locked: !!cur.locked,
          opacity: cur.opacity == null ? 1 : clamp01(cur.opacity)
        };
      });
      // Legacy flags used by older code paths and MapPreview3D.
      if (state.legacyShowBuildings == null) state.legacyShowBuildings = true;
      if (state.legacyShowLandmarks == null) state.legacyShowLandmarks = true;
      if (!state.layers || typeof state.layers !== 'object') state.layers = {};
      Layers.syncLegacy(state);
      return state.editorLayers;
    },

    syncLegacy(state) {
      const L = state.editorLayers;
      if (!L) return;
      if (state.legacyShowBuildings == null) state.legacyShowBuildings = true;
      if (state.legacyShowLandmarks == null) state.legacyShowLandmarks = true;
      state.layers.roads = L.roads.visible;
      state.layers.buildings = L.buildings.visible && state.legacyShowBuildings;
      state.layers.landmarks = L.buildings.visible && state.legacyShowLandmarks;
      state.layers.custom = L.props.visible;
      state.layers.elevation = L.elevation.visible;
      state.layers.terrain = L.terrain.visible;
      state.layers.prefabs = L.prefabs.visible;
      state.layers.missions = L.missions.visible;
      state.layers.labels = L.labels.visible;
    },

    layerIdForKind(kind, obj) {
      if (obj && obj.prefabInstanceId) return 'prefabs';
      if (kind === 'terrain') return 'terrain';
      if (kind === 'hill' || kind === 'elevation') return 'elevation';
      if (kind === 'road') return 'roads';
      if (kind === 'building' || kind === 'landmark') return 'buildings';
      if (kind === 'asset') return 'props';
      if (kind === 'mission') return 'missions';
      if (kind === 'label' || kind === 'validation' || kind === 'debug') return 'labels';
      return 'props';
    },

    get(state, id) {
      Layers.ensure(state);
      return state.editorLayers[id] || { visible: true, locked: false, opacity: 1 };
    },

    resolveId(kindOrId, obj) {
      if (obj && Layers.layerIdForKind(kindOrId, obj) === 'prefabs') return 'prefabs';
      for (let i = 0; i < DEFS.length; i++) {
        if (DEFS[i].id === kindOrId) return kindOrId;
      }
      return Layers.layerIdForKind(kindOrId, obj);
    },

    isVisible(state, kindOrId, obj) {
      if (!state) return true;
      Layers.ensure(state);
      const id = Layers.resolveId(kindOrId, obj);
      const l = state.editorLayers[id];
      if (!l) return true;
      if (!l.visible) return false;
      // Legacy landmark visibility checkbox still works.
      if (id === 'buildings') {
        if (kindOrId === 'building' && state.legacyShowBuildings === false) return false;
        if (kindOrId === 'landmark' && state.legacyShowLandmarks === false) return false;
      }
      return true;
    },

    isLocked(state, kindOrId, obj) {
      if (!state) return false;
      Layers.ensure(state);
      const id = Layers.resolveId(kindOrId, obj);
      const l = state.editorLayers[id];
      return !!(l && l.locked);
    },

    opacity(state, kindOrId, obj) {
      if (!state) return 1;
      Layers.ensure(state);
      const id = Layers.resolveId(kindOrId, obj);
      const l = state.editorLayers[id];
      return l ? clamp01(l.opacity) : 1;
    },

    setVisible(state, id, visible) {
      Layers.ensure(state);
      if (!state.editorLayers[id]) return;
      state.editorLayers[id].visible = !!visible;
      Layers.syncLegacy(state);
    },

    setLocked(state, id, locked) {
      Layers.ensure(state);
      if (!state.editorLayers[id]) return;
      state.editorLayers[id].locked = !!locked;
    },

    setOpacity(state, id, opacity) {
      Layers.ensure(state);
      if (!state.editorLayers[id]) return;
      state.editorLayers[id].opacity = clamp01(opacity);
    },

    exportMeta(state) {
      Layers.ensure(state);
      const out = {};
      DEFS.forEach(function (d) {
        const l = state.editorLayers[d.id];
        out[d.id] = { visible: l.visible !== false, locked: !!l.locked, opacity: clamp01(l.opacity) };
      });
      return out;
    },

    renderPanel(ctx) {
      const host = document.getElementById('layerList');
      if (!host) return;
      const state = ctx.getState();
      Layers.ensure(state);
      host.textContent = '';
      DEFS.forEach(function (d) {
        const l = state.editorLayers[d.id];
        const row = document.createElement('div');
        row.className = 'layerRow' + (l.locked ? ' locked' : '') + (!l.visible ? ' off' : '');
        row.dataset.layer = d.id;

        const eye = document.createElement('button');
        eye.type = 'button';
        eye.className = 'iconBtn' + (l.visible ? ' on' : '');
        eye.title = l.visible ? 'Hide layer' : 'Show layer';
        eye.textContent = l.visible ? '👁' : '🚫';
        eye.addEventListener('click', function (e) {
          e.stopPropagation();
          Layers.setVisible(state, d.id, !l.visible);
          ctx.probeDirty();
          ctx.render();
          ctx.refreshPanels();
        });

        const lock = document.createElement('button');
        lock.type = 'button';
        lock.className = 'iconBtn' + (l.locked ? ' on locked' : '');
        lock.title = l.locked ? 'Unlock layer' : 'Lock layer (prevents select/drag/delete)';
        lock.textContent = l.locked ? '🔒' : '🔓';
        lock.addEventListener('click', function (e) {
          e.stopPropagation();
          Layers.setLocked(state, d.id, !l.locked);
          ctx.render();
          ctx.refreshPanels();
          ctx.setMessage((l.locked ? 'Layer unlocked: ' : 'Layer locked: ') + d.name);
        });

        const label = document.createElement('span');
        label.className = 'layerName';
        label.textContent = d.icon + ' ' + d.name;

        const opWrap = document.createElement('label');
        opWrap.className = 'layerOpacity';
        opWrap.title = 'Layer opacity (2D overlay & 3D preview tint)';
        const slider = document.createElement('input');
        slider.type = 'range';
        slider.min = '0';
        slider.max = '100';
        slider.step = '5';
        slider.value = String(Math.round(l.opacity * 100));
        const out = document.createElement('output');
        out.textContent = Math.round(l.opacity * 100) + '%';
        slider.addEventListener('input', function () {
          Layers.setOpacity(state, d.id, Number(slider.value) / 100);
          out.textContent = slider.value + '%';
          ctx.render();
          if (CC.MapPreview3D && CC.MapPreview3D.refresh) CC.MapPreview3D.refresh();
        });
        opWrap.appendChild(slider);
        opWrap.appendChild(out);

        row.appendChild(eye);
        row.appendChild(lock);
        row.appendChild(label);
        row.appendChild(opWrap);
        host.appendChild(row);
      });
      // Keep legacy checkboxes in sync if present.
      const legacy = [['showRoads', 'roads'], ['showBuildings', 'buildings'],
        ['showLandmarks', 'landmarks'], ['showCustom', 'props'], ['showElevation', 'elevation']];
      legacy.forEach(function (pair) {
        const el = document.getElementById(pair[0]);
        if (!el) return;
        if (pair[1] === 'landmarks') el.checked = state.legacyShowLandmarks !== false;
        else if (pair[1] === 'buildings') el.checked = state.legacyShowBuildings !== false;
        else el.checked = state.editorLayers[pair[1]].visible;
      });
    }
  });
})();
