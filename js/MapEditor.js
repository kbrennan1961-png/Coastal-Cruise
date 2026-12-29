/* Coastal Cruise - offline companion map editor.
   Runs from file:// next to index.html. Exports js/MapEdits.js patches. */
(function () {
  'use strict';

  const CC = window.CC;
  const C = CC.C;
  const DEFAULT_WORLD = C.WORLD;

  /* ---------- runtime prefab catalog (3D scene / map placement schemas) ---------- */
  const PREFAB_CATALOG = (CC.PrefabCatalog = Array.isArray(CC.PrefabCatalog) ? CC.PrefabCatalog : []);
  function registerRuntimePrefab(def) {
    if (!def || !def.id) return null;
    const existing = PREFAB_CATALOG.findIndex(function (p) { return p.id === def.id; });
    if (existing >= 0) PREFAB_CATALOG[existing] = def;
    else PREFAB_CATALOG.push(def);
    return def;
  }
  CC.registerPrefabCatalogEntry = registerRuntimePrefab;
  CC.findPrefabCatalogEntry = function (id) {
    return PREFAB_CATALOG.find(function (p) { return p.id === id; }) || null;
  };
  CC.placePrefabFromSchema = function (scene, schema, parent) {
    if (!scene || !schema || !schema.prefabId) return null;
    const def = CC.findPrefabCatalogEntry(schema.prefabId);
    if (!def || typeof def.factory !== 'function') return null;
    const params = Object.assign({}, schema.params || {});
    const inst = def.factory(params);
    if (!inst) return null;
    if (schema.position) {
      inst.position.set(Number(schema.position.x) || 0,
        Number(schema.position.y) || 0, Number(schema.position.z) || 0);
    }
    inst.rotation.y = Number(schema.rotationY) || 0;
    inst.userData = inst.userData || {};
    inst.userData.prefabId = schema.prefabId;
    if (schema.id) inst.userData.placementId = schema.id;
    (parent || scene).add(inst);
    if (typeof def.onPlace === 'function') def.onPlace(inst, schema);
    if (typeof def.syncNightMode === 'function') {
      def.syncNightMode(inst, !!(params.isNight || schema.isNight));
    }
    return inst;
  };
  CC.PrefabCatalogExamples = [
    {
      prefabId: 'marina_dock_fuel',
      id: 'harbor_main_marina_01',
      position: { x: 142.0, y: 0.0, z: -64.0 },
      rotationY: 1.5708,
      params: {
        slipPairs: 4,
        slipWidth: 8.0,
        fingerLength: 8.5,
        hasFuelCanopy: true,
        hasShoreShack: true,
        mooredBoats: [
          { slipIndex: 0, type: 'fishing_skiff', hullColor: '#9e2a2b' },
          { slipIndex: 2, type: 'cabin_cruiser', hullColor: '#f4f1de' },
          { slipIndex: 5, type: 'cabin_cruiser', hullColor: '#2b4c7e' },
          { slipIndex: 7, type: 'fishing_skiff', hullColor: '#e09f3e' }
        ]
      }
    }
  ];
  registerRuntimePrefab({
    id: 'marina_dock_fuel',
    label: 'Harbor Marina Dock & Fuel Pier',
    factory: function (params) {
      if (typeof CC.createMarinaDock !== 'function') return null;
      return CC.createMarinaDock(params || {});
    },
    syncNightMode: function (instance, isNight) {
      if (instance && instance.userData && typeof instance.userData.setNightMode === 'function') {
        instance.userData.setNightMode(isNight);
      }
    }
  });
  CC.MapEditorPrefabs = CC.PrefabCatalog;
  if (CC.EditorPrefabs) {
    CC.EditorPrefabs.catalog = PREFAB_CATALOG;
    CC.EditorPrefabs.findCatalog = CC.findPrefabCatalogEntry;
    CC.EditorPrefabs.placeFromSchema = CC.placePrefabFromSchema;
  }

  const canvas = document.getElementById('mapCanvas');
  const ctx = canvas.getContext('2d');
  const $ = function (id) { return document.getElementById(id); };

  const HINTS = {
    select: 'Select: click to select, Shift+click to add/remove, drag empty space for marquee box-select, drag selected objects to move. Alt+click a terrain polygon interior; edge click selects its outline.',
    road: 'Road: click to add points; double-click or Enter to finish; Esc cancels.',
    roadErase: 'Erase road: click a segment to split it; Shift+click deletes the whole road.',
    building: 'Building: drag to size a rectangle, or click for the default size.',
    bridge: 'Bridge: drag across the water; adds a road plus a bridge deck.',
    tree: 'Tree: click to place one at the current brush scale.',
    paint: 'Paint brush: drag to paint trees, pines, oaks, bushes, ferns, grass, wildflowers or rocks. Pick a kind, then adjust size, spacing, scatter and scale in the Brush panel.',
    assetErase: 'Erase asset: click a building, landmark or custom asset to remove it.',
    model: 'Model: click to place a baked Blender/baked model from the brush list.',
    trailer: 'Trailer: click a start point, then a finish point to script a road-following or straight-flight shot.',
    mission: 'Mission: click to add an INAV waypoint; drag an existing waypoint to move it. Double-click to edit.',
    land: 'Land: click/drag to draw a land polygon. Double-click or Enter to finish, Esc to cancel.',
    grass: 'Grass: click/drag to draw a grass polygon. Double-click or Enter to finish, Esc to cancel.',
    beach: 'Beach: click/drag to draw a beach/sand polygon. Double-click or Enter to finish, Esc to cancel.',
    water: 'Water: click/drag to draw a water polygon. Double-click or Enter to finish, Esc to cancel.',
    magicSelect: 'Magic select: double-click a same-terrain area to select it (dashed outline). Then press G=grass, W=water, B=beach, L=land, T=trees. Esc clears selection.',
    hill: 'Terrain Brush: pick Raise/Lower/Smooth/Flatten/Stamp Hill or a biome paint mode in the Terrain tab, then click/drag on the map.',
    prefabStamp: 'Prefab stamp: click the map to place the selected prefab; Esc exits stamp mode.',
    pan: 'Pan: drag the map. Middle mouse or Space+drag also pans.'
  };

  const MODEL_RECORDS = (CC.AssetLoader && CC.AssetLoader.models) || {};
  let MODEL_KEYS = Object.keys(MODEL_RECORDS).sort();

  const GTA_TYPES = [
    { key: 'textures', label: 'Textures' },
    { key: 'buildings', label: 'Buildings' },
    { key: 'roads', label: 'Roads' },
    { key: 'characters', label: 'Characters' },
    { key: 'vehicles', label: 'Vehicles' },
    { key: 'trees', label: 'Trees' },
    { key: 'props', label: 'Props' },
    { key: 'models', label: 'Models' }
  ];
  const GTA = (CC.GTAImport = CC.GTAImport || { version: 1, assets: [], categories: GTA_TYPES });
  if (!Array.isArray(GTA.assets)) GTA.assets = [];
  if (!Array.isArray(GTA.categories)) GTA.categories = GTA_TYPES;
  if (!GTA.models || typeof GTA.models !== 'object' || Array.isArray(GTA.models)) GTA.models = {};
  if (!GTA.textures || typeof GTA.textures !== 'object' || Array.isArray(GTA.textures)) GTA.textures = {};
  // A converter-generated CommunityAssets.js may already hold models/textures
  // without listing them on GTAImport. Keep those in the writable registry too
  // so "Apply to game" never drops assets that the editor can already see.
  Object.keys(MODEL_RECORDS).forEach(function (key) {
    if (MODEL_RECORDS[key] && MODEL_RECORDS[key].gtaType && !GTA.models[key]) {
      GTA.models[key] = MODEL_RECORDS[key];
    }
  });
  GTA.communityAssetsText = communityAssetsText;

  function refreshModelKeys() {
    MODEL_KEYS = Object.keys(MODEL_RECORDS).sort();
  }

  function modelLabel(key) {
    return String(key)
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
      .replace(/([a-z])(\d)/g, '$1 $2')
      .replace(/^./, function (c) { return c.toUpperCase(); });
  }

  function modelGroup(key) {
    const m = MODEL_RECORDS[key] || {};
    if (m.kind === 'downloadedRock') return 'Rocks';
    if (m.gtaType) {
      const found = GTA.categories.find(function (c) { return c.key === m.gtaType; });
      return found ? 'GTA · ' + found.label : 'GTA assets';
    }
    if (m.kind) return modelLabel(m.kind) + 's';
    if (m.wheels) return 'Vehicles';
    return 'Baked scenery';
  }

  function fillModelSelect(select, selected) {
    if (!select) return;
    select.textContent = '';
    const groups = new Map();
    MODEL_KEYS.forEach(function (key) {
      const name = modelGroup(key);
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(key);
    });
    groups.forEach(function (keys, name) {
      const group = document.createElement('optgroup');
      group.label = name;
      keys.forEach(function (key) {
        const option = document.createElement('option');
        option.value = key;
        option.textContent = modelLabel(key);
        group.appendChild(option);
      });
      select.appendChild(group);
    });
    if (selected && MODEL_RECORDS[selected]) select.value = selected;
  }

  function textureLabel(key) {
    const found = GTA.assets.find(function (a) { return a.texture === key || a.key === key; });
    if (found && found.label) return String(found.label);
    return String(key).replace(/^gtaTex_/, '').replace(/_/g, ' ');
  }

  function fillTextureSelect(select, selected) {
    if (!select) return;
    const textures = (CC.GeneratedAssets && CC.GeneratedAssets.textures) || {};
    select.textContent = '';
    const none = document.createElement('option');
    none.value = '';
    none.textContent = 'None';
    select.appendChild(none);
    Object.keys(textures).sort(function (a, b) {
      return textureLabel(a).localeCompare(textureLabel(b));
    }).forEach(function (key) {
      const option = document.createElement('option');
      option.value = key;
      option.textContent = textureLabel(key);
      select.appendChild(option);
    });
    select.value = selected || '';
  }

  function gtaTypeLabel(type) {
    const found = GTA.categories.find(function (c) { return c.key === type; });
    return found ? found.label : modelLabel(type || 'asset');
  }

  function modelFootprint(a) {
    const key = a && (a.model || a.modelKey || a.key);
    const model = key && MODEL_RECORDS[key];
    if (!model || !model.bounds || !CC.AssetLoader || !CC.AssetLoader.footprint) return null;
    const fp = CC.AssetLoader.footprint(key);
    if (!fp) return null;
    const scale = (Number(a.scale) || 1) * (Number(model.scale) || 1);
    return { w: fp.w * scale, l: fp.l * scale, h: fp.h * scale };
  }

  let paintSerial = 0;
  // Paint-brush presets: kind -> baked vegetation model + sensible brush
  // defaults (size/spacing/scale) applied when the kind is picked.
  const BRUSH_PRESETS = {
    tree: { size: 14, spacing: 10, scale: 1 },
    pine: { size: 10, spacing: 9, scale: 1.2 },
    oak: { size: 10, spacing: 9, scale: 1.2 },
    birch: { size: 10, spacing: 8, scale: 1.1 },
    bush: { size: 8, spacing: 5, scale: 1 },
    fern: { size: 6, spacing: 3, scale: 1 },
    grass: { size: 8, spacing: 3, scale: 1.4 },
    flowers: { size: 8, spacing: 3, scale: 1.2 },
    rocks: { size: 8, spacing: 7, scale: 1 },
    boulder: { size: 8, spacing: 9, scale: 1.2 }
  };
  function brushSettings() {
    const num = function (id, fallback) {
      const el = $(id);
      const v = el ? Number(el.value) : NaN;
      return Number.isFinite(v) ? v : fallback;
    };
    const checked = function (id) {
      const el = $(id);
      return !!(el && el.checked);
    };
    return {
      kind: ($('paintKind') && $('paintKind').value) || 'tree',
      model: ($('paintModel') && $('paintModel').value) || MODEL_KEYS[0],
      size: Math.max(2, num('paintSize', 14)),
      spacing: Math.max(2, num('paintSpacing', 10)),
      scatter: Math.max(0, Math.min(1, num('paintJitter', 35) / 100)),
      scale: Math.max(0.05, num('paintScale', 1)),
      randomRot: checked('paintRandomRot'),
      varyScale: checked('paintVaryScale')
    };
  }

  // Deterministic scatter keeps a painted stroke reproducible after export.
  function brushNoise(seed, salt) {
    const n = Math.sin((seed + 1) * 127.1 + salt * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }

  function stampBrushAt(x, z, stampIndex) {
    const b = brushSettings();
    const radius = b.size * b.scatter;
    const angle = brushNoise(stampIndex, 1) * Math.PI * 2;
    const offset = radius ? Math.sqrt(brushNoise(stampIndex, 2)) * radius : 0;
    const px = x + Math.cos(angle) * offset;
    const pz = z + Math.sin(angle) * offset;
    const scale = b.scale * (b.varyScale ? 0.82 + brushNoise(stampIndex, 3) * 0.36 : 1);
    const asset = {
      id: 'paint_' + Date.now().toString(36) + '_' + (paintSerial++),
      x: px, z: pz, y: 0, scale: scale,
      rot: b.randomRot ? brushNoise(stampIndex, 4) * Math.PI * 2 : 0,
      description: ''
    };
    const presetModel = BRUSH_PRESETS[b.kind] && b.kind !== 'tree' ? b.kind : null;
    const modelKey = presetModel || (b.kind === 'model' ? b.model : null);
    if (modelKey && MODEL_RECORDS[modelKey]) {
      asset.type = 'model';
      asset.model = modelKey;
      asset.name = 'Painted ' + modelLabel(modelKey);
      const fp = modelFootprint(asset);
      if (fp) { asset.w = fp.w; asset.l = fp.l; asset.h = fp.h; }
    } else {
      asset.type = 'tree';
      asset.name = 'Painted tree';
    }
    state.assets.push(asset);
    return asset;
  }

  const state = {
    world: Object.assign({}, DEFAULT_WORLD),
    newMap: false,
    standaloneGame: false,
    gameName: '',
    mapName: 'Coastal Cruise',
    roads: [], buildings: [], landmarks: [], challenges: [], assets: [], trailerShots: [],
    terrainAreas: [],
    missions: [], missionEditIndex: -1, wpEditIndex: -1,
    trailerDraft: null, shotEditIndex: -1, transformMode: 'view', transformBase: null,
    elevation: { hills: [], points: [], grid: null },
    view: { scale: 1, tx: 0, ty: 0 },
    tool: 'select',
    grid: true,
    layers: { roads: true, buildings: true, landmarks: true, custom: true, elevation: true, terrain: true },
    legacyShowBuildings: true,
    legacyShowLandmarks: true,
    editorLayers: null,
    selection: null,
    selectionSet: [],
    magicSelection: null,
    draft: null,
    drag: null,
    mouse: { sx: 0, sy: 0, wx: 0, wz: 0, inside: false, snap: null },
    spaceDown: false,
    undo: [], redo: [],
    snap: { grid: 1, angle: 0, roadSnap: true, surface: true },
    terrainStack: ['water', 'beach', 'grass', 'dirt', 'rock', 'roads'],
    mergeGroups: [],
    biomeMask: null,
    biomeStrokes: [],
    prefabs: [],
    prefabInstances: [],
    activePrefabId: null,
    editingPrefabId: null,
    outlinerHidden: [],
    isolatedKeys: [],
    outlinerSearch: '',
    outlinerGroupBy: 'layer',
    outlinerLayerFilter: '',
    probeOverlay: false,
    probeDirty: true,
    dataRevision: 0,
    validationIssues: [],
    validationRunAt: 0,
    selectedValidationIssueId: null,
    showValidationOverlay: true,
    bakeElevationOnExport: false,
    duplicateOffset: { x: 2, z: 0 },
    previewPerf: { frustumCulling: true, distanceCulling: false, distance: 650, lodProxies: false, lodDistance: 220 },
    appliedPatchElevation: null,
    didFit: false
  };

  let assetDialogResolve = null;
  let assetDialogDefault = '';
  let blenderGenerateCommand = '';

  function clone(v) { return JSON.parse(JSON.stringify(v)); }

  function bounds() { return state.world; }

  function currentPatch() {
    return CC.mapEdits && CC.mapEdits.active ? CC.mapEdits : null;
  }

  /* ---------- editor module helpers / selection / layers ---------- */
  function refKey(ref) {
    if (!ref) return '';
    if (CC.EditorOutliner) return CC.EditorOutliner.keyFor(ref);
    if (ref.kind === 'mission') return 'mission:' + ref.mission + ':' + ref.index;
    if (ref.kind === 'road') return 'road:' + ref.index;
    if (ref.kind === 'terrain') return 'terrain:' + ref.index;
    if (ref.kind === 'hill') return 'hill:' + ref.index;
    return ref.kind + ':' + ref.index;
  }

  function getObjectByRef(ref) {
    if (!ref) return null;
    if (ref.kind === 'road') return state.roads[ref.index] || null;
    if (ref.kind === 'terrain') return state.terrainAreas[ref.index] || null;
    if (ref.kind === 'hill') {
      const hills = (state.elevation && state.elevation.hills) || [];
      return hills[ref.index] || null;
    }
    if (ref.kind === 'mission') {
      const m = state.missions[ref.mission];
      return m && (m.actions || [])[ref.index] || null;
    }
    if (ref.kind === 'asset') return state.assets[ref.index] || null;
    if (ref.kind === 'landmark') return state.landmarks[ref.index] || null;
    if (ref.kind === 'building') return state.buildings[ref.index] || null;
    return null;
  }

  function getSelectionRefs() {
    if (!Array.isArray(state.selectionSet)) state.selectionSet = [];
    if (state.selection && state.selectionSet.indexOf(state.selection) < 0 &&
        !(state.selectionSet.length && state.selectionSet[state.selectionSet.length - 1] === state.selection)) {
      // Legacy code may assign state.selection directly; keep the set in sync.
      state.selectionSet = [state.selection];
    }
    return state.selectionSet.slice();
  }

  function getSelectionObjects() {
    return getSelectionRefs().map(function (ref) { return { ref: ref, obj: getObjectByRef(ref) }; })
      .filter(function (e) { return !!e.obj; });
  }

  function setSelectionRef(ref, opts) {
    const options = opts || {};
    if (!ref) {
      state.selectionSet = [];
      state.selection = null;
      return;
    }
    if (options.additive) {
      const key = refKey(ref);
      const idx = state.selectionSet.findIndex(function (r) { return refKey(r) === key; });
      if (idx >= 0) state.selectionSet.splice(idx, 1);
      else state.selectionSet.push(ref);
      state.selection = state.selectionSet.length ? state.selectionSet[state.selectionSet.length - 1] : null;
    } else {
      state.selectionSet = [ref];
      state.selection = ref;
    }
  }

  function setSelectionRefs(refs) {
    const seen = {};
    const out = [];
    (refs || []).forEach(function (r) {
      if (!r) return;
      const k = refKey(r);
      if (seen[k]) return;
      seen[k] = true;
      out.push(r);
    });
    state.selectionSet = out;
    state.selection = out.length ? out[out.length - 1] : null;
  }

  function clearSelectionRefs() {
    state.selectionSet = [];
    state.selection = null;
  }

  function layerKindForRef(ref, obj) {
    if (!ref) return 'asset';
    if (ref.kind === 'terrain') return 'terrain';
    if (ref.kind === 'hill') return 'hill';
    if (ref.kind === 'road') return 'road';
    if (ref.kind === 'mission') return 'mission';
    return ref.kind;
  }

  function outlinerVisibleKey(key) {
    if (!CC.EditorOutliner) return true;
    return CC.EditorOutliner.isRenderable(state, key);
  }

  function refRenderable(ref, obj) {
    if (!ref) return false;
    if (CC.EditorLayers) {
      const kind = layerKindForRef(ref, obj);
      if (!CC.EditorLayers.isVisible(state, kind, obj)) return false;
    }
    if (CC.EditorOutliner && !outlinerVisibleKey(refKey(ref))) return false;
    return true;
  }

  function refEditable(ref, obj) {
    if (!ref || !obj) return false;
    if (CC.EditorOutliner && !outlinerVisibleKey(refKey(ref))) return false;
    if (CC.EditorLayers && CC.EditorLayers.isLocked(state, layerKindForRef(ref, obj), obj)) return false;
    if (CC.EditorLayers && !CC.EditorLayers.isVisible(state, layerKindForRef(ref, obj), obj)) return false;
    return true;
  }

  function layerAlpha(kindOrId, obj) {
    return CC.EditorLayers ? CC.EditorLayers.opacity(state, kindOrId, obj) : 1;
  }

  function terrainHeightAt(x, z) {
    if (CC.EditorTerrain) return CC.EditorTerrain.terrainHeightAt(state, x, z);
    if (typeof CC.heightAt === 'function') return CC.heightAt(x, z) || 0;
    return 0;
  }

  function seatOnTerrain(obj, x, z, force) {
    if (!obj || !CC.EditorSnapping || !CC.EditorSnapping.surfaceEnabled(state)) return;
    const elevation = terrainHeightAt(x == null ? Number(obj.x) || 0 : x, z == null ? Number(obj.z) || 0 : z);
    if (obj.type === 'model' || obj.type === 'glb' || obj.type === 'gltf' || obj.type === 'tree' ||
        obj.type === 'building' || obj.type === 'bridge' || obj.type === 'asset') {
      if (force !== false && obj.type !== 'bridge') obj.y = 0;
      obj.seatedElevation = Math.round(elevation * 100) / 100;
    }
  }

  function probeDirty() {
    state.probeDirty = true;
    state.dataRevision = (state.dataRevision || 0) + 1;
  }

  function afterChange() {
    ensureModules();
    updateSelectionForm();
    renderMissionList();
    renderMissionWaypointList();
    renderShotList();
    if (CC.EditorHistory) CC.EditorHistory.render(editorCtx);
    if (CC.EditorOutliner) CC.EditorOutliner.render(editorCtx);
    if (CC.EditorPrefabs) CC.EditorPrefabs.renderList(editorCtx);
    if (CC.EditorValidation) CC.EditorValidation.renderPanel(editorCtx);
    if (CC.EditorLayers) CC.EditorLayers.renderPanel(editorCtx);
    if (CC.EditorTerrain) renderTerrainPanels();
    if (CC.EditorSnapping) CC.EditorSnapping.updateHud(state);
    updateHistoryButtons();
    render();
  }

  function afterSelectionChange() {
    ensureModules();
    updateSelectionForm();
    if (CC.EditorOutliner) CC.EditorOutliner.render(editorCtx);
    render();
  }

  function refreshPanels() {
    if (CC.EditorLayers) CC.EditorLayers.renderPanel(editorCtx);
    if (CC.EditorPrefabs) CC.EditorPrefabs.renderList(editorCtx);
    if (CC.EditorOutliner) CC.EditorOutliner.render(editorCtx);
    if (CC.EditorHistory) CC.EditorHistory.render(editorCtx);
    if (CC.EditorValidation) CC.EditorValidation.renderPanel(editorCtx);
    if (CC.EditorInspector) CC.EditorInspector.render(editorCtx);
    renderTerrainPanels();
    if (CC.EditorSnapping && CC.EditorSnapping.updateHud) CC.EditorSnapping.updateHud(state);
    render();
  }

  function focusPosition(x, z, radius) {
    if (previewMode && CC.MapPreview3D) {
      CC.MapPreview3D.focusOn(x, z, radius);
      return;
    }
    const cx = Number(x) || 0, cz = Number(z) || 0;
    const vw = canvas.clientWidth || 800, vh = canvas.clientHeight || 600;
    const r = Math.max(10, Number(radius) || 30);
    state.view.scale = Math.max(0.25, Math.min(3, Math.min(vw, vh) / (r * 4.5)));
    state.view.tx = vw * 0.5 - (cx - state.world.minX) * state.view.scale;
    state.view.ty = vh * 0.5 - (cz - state.world.minZ) * state.view.scale;
    updateZoomLabel();
    render();
  }

  function ensureModules() {
    if (CC.EditorLayers) CC.EditorLayers.ensure(state);
    if (CC.EditorSnapping) CC.EditorSnapping.ensure(state);
    if (CC.EditorTerrain) CC.EditorTerrain.ensure(state);
    if (CC.EditorPrefabs) CC.EditorPrefabs.ensure(state);
    if (CC.EditorOutliner) CC.EditorOutliner.ensure(state);
    if (CC.EditorValidation) CC.EditorValidation.ensure(state);
    if (CC.EditorHistory) CC.EditorHistory.ensure(state);
    if (CC.EditorRoads) state.roads.forEach(function (r) { CC.EditorRoads.ensureRoad(r); });
  }

  let editorCtx = null;

  /* ---------- mission model ----------
     INAV units throughout: altCm/speedCmS/nav_wp_* are centimetres (and cm/s),
     100 cm = 1 game world unit. Jump targets are 1-based waypoint numbers. */
  const MISSION_ACTIONS = ['WAYPOINT', 'POSHOLD_TIME', 'JUMP', 'SET_POI', 'LAND'];
  const ACTION_LABELS = {
    WAYPOINT: 'WP', POSHOLD_TIME: 'HOLD', JUMP: 'JUMP', SET_POI: 'POI', LAND: 'LAND'
  };
  const ACTION_COLORS = {
    WAYPOINT: '#8fd3ff', POSHOLD_TIME: '#f2b35c', JUMP: '#c792ea',
    SET_POI: '#ff8fb1', LAND: '#ff5c5c'
  };

  function missionNumber(value, fallback) {
    if (value == null || String(value).trim() === '') return fallback;
    const n = Number(value);
    return isFinite(n) ? n : fallback;
  }

  function normalizeMission(m) {
    m = m || {};
    m.version = 1;
    m.name = m.name || 'Mission';
    m.actions = Array.isArray(m.actions) ? m.actions
      : (Array.isArray(m.waypoints) ? m.waypoints : []);
    m.nav_wp_radius = Math.max(50, missionNumber(
      m.nav_wp_radius != null ? m.nav_wp_radius : m.safeRadius, 200));
    m.nav_wp_safe_distance = Math.max(0, missionNumber(
      m.nav_wp_safe_distance != null ? m.nav_wp_safe_distance : m.safeDistance, 500));
    m.nav_wp_enforce_altitude = m.nav_wp_enforce_altitude != null
      ? !!m.nav_wp_enforce_altitude : !!m.enforceAltitude;
    m.finalAction = 'RTH';
    // Runtime aliases keep hand-edited patches readable in both naming styles.
    m.safeRadius = m.nav_wp_radius;
    m.safeDistance = m.nav_wp_safe_distance;
    m.enforceAltitude = m.nav_wp_enforce_altitude;
    if (m.home && (!isFinite(Number(m.home.x)) || !isFinite(Number(m.home.z)))) m.home = null;
    return m;
  }

  function newMission(name) {
    return normalizeMission({
      version: 1,
      name: name || ('Mission ' + (state.missions.length + 1)),
      home: null,
      actions: [],
      nav_wp_radius: 200,
      nav_wp_safe_distance: 500,
      nav_wp_enforce_altitude: true,
      finalAction: 'RTH'
    });
  }

  function newWaypoint(x, z, index) {
    return {
      action: 'WAYPOINT',
      name: '',
      x: x, z: z,
      altCm: 500,
      speedCmS: 1500,
      holdSec: 2,
      jumpTarget: index || 1,
      poi: { x: x, z: z, y: 0 }
    };
  }

  function activeMission() {
    if (!state.missions.length) return null;
    if (state.missionEditIndex < 0 || state.missionEditIndex >= state.missions.length) {
      state.missionEditIndex = 0;
    }
    return state.missions[state.missionEditIndex];
  }

  // Editing enforces nav_wp_safe_distance as a minimum spacing between points.
  function clampMissionPoint(m, wp, ignoreIndex) {
    const min = m ? missionNumber(m.nav_wp_safe_distance, 500) / 100 : 0;
    if (!(min > 0) || !wp) return;
    const actions = m.actions || [];
    for (let i = 0; i < actions.length; i++) {
      if (i === ignoreIndex || actions[i] === wp) continue;
      const other = actions[i];
      let dx = wp.x - other.x, dz = wp.z - other.z;
      let d = Math.hypot(dx, dz);
      if (d >= min) continue;
      if (d < 1e-6) { dx = 1; dz = 0; d = 1; }
      wp.x = other.x + dx / d * min;
      wp.z = other.z + dz / d * min;
    }
  }

  function gameMapData() {
    const baked = CC.bakedMap || {};
    const IM = CC.ImageMap;
    const active = IM && IM.ready ? IM : null;
    return {
      roads: active && active.roads && active.roads.length ? active.roads : (baked.roads || []),
      buildings: active && active.buildings ? active.buildings : (baked.buildings || []),
      landmarks: active && active.landmarks ? active.landmarks : (baked.landmarks || []),
      challenges: active && active.challenges ? active.challenges : (baked.challenges || [])
    };
  }

  function gameBaseRoads() {
    const IM = CC.ImageMap;
    if (IM && IM.ready && IM.roads && IM.roads.length) return clone(IM.roads);
    const bakedRoads = (CC.bakedMap && CC.bakedMap.roads) || [];
    return CC.simplifyRoads ? CC.simplifyRoads(clone(bakedRoads)) : clone(bakedRoads);
  }

  function initData() {
    const patch = currentPatch();
    const baked = gameMapData();
    state.world = patch && patch.world ? clone(patch.world) : clone(DEFAULT_WORLD);
    state.newMap = !!(patch && patch.newMap);
    state.standaloneGame = !!(patch && patch.standaloneGame);
    state.gameName = patch && patch.gameName ? patch.gameName : '';
    state.mapName = patch && patch.mapName ? patch.mapName : 'Coastal Cruise';
    state.roads = clone(patch && Array.isArray(patch.roads)
      ? patch.roads
      : gameBaseRoads());
    // Reflect the runtime NE expansion map state: NE.prepare() applies the
    // plateau/terrace/garage-road height carves to CC.heightAt (used by the
    // 3D preview), and the carved garage road is adopted as an editor road
    // (once saved via Apply, the game skips its runtime duplicate).
    try {
      if (CC.NortheastExpansion && CC.NortheastExpansion.prepare) CC.NortheastExpansion.prepare();
      var ne = CC.NortheastExpansion;
      if (ne && ne.garageRoad && ne.garageRoad.length > 1 &&
          !state.roads.some(function (r) { return r.name === 'PLAYBACK FM GARAGE ROAD'; })) {
        state.roads.push({
          name: 'PLAYBACK FM GARAGE ROAD', type: 'paved', width: 7.5,
          points: ne.garageRoad.map(function (p) { return [p.x, p.z]; })
        });
      }
    } catch (err) { /* NE reflection is best-effort */ }
    state.buildings = clone(patch && Array.isArray(patch.buildings) ? patch.buildings : baked.buildings);
    state.landmarks = clone(patch && Array.isArray(patch.landmarks) ? patch.landmarks : baked.landmarks);
    state.challenges = clone(patch && Array.isArray(patch.challenges) ? patch.challenges : baked.challenges);
    state.trailerShots = clone(patch && Array.isArray(patch.trailerShots) ? patch.trailerShots : []);
    state.terrainAreas = clone(patch && Array.isArray(patch.terrainAreas) ? patch.terrainAreas : (CC.terrainAreas || []));
    state.missions = clone(patch && Array.isArray(patch.missions)
      ? patch.missions : (CC.missions || []));
    state.missions.forEach(normalizeMission);
    state.missionEditIndex = state.missions.length ? 0 : -1;
    state.assets = clone(patch && patch.assets ? patch.assets : []);
    state.elevation = clone(patch && patch.elevation
      ? patch.elevation : { hills: [], points: [], grid: null });
    state.appliedPatchElevation = patch && patch.elevation ? clone(patch.elevation) : null;
    const meta = patch && patch.editorMeta && typeof patch.editorMeta === 'object' ? patch.editorMeta : {};
    state.editorLayers = meta.layers ? clone(meta.layers) : null;
    state.terrainStack = Array.isArray(meta.terrainStack) && meta.terrainStack.length
      ? clone(meta.terrainStack) : ['water', 'beach', 'grass', 'dirt', 'rock', 'roads'];
    state.mergeGroups = Array.isArray(meta.mergeGroups) ? clone(meta.mergeGroups) : [];
    state.prefabs = Array.isArray(meta.prefabs) ? clone(meta.prefabs) : [];
    state.prefabInstances = Array.isArray(meta.prefabInstances) ? clone(meta.prefabInstances) : [];
    state.biomeStrokes = Array.isArray(meta.biomeStrokes) ? clone(meta.biomeStrokes) : [];
    if (meta.snap) Object.assign(state.snap, meta.snap);
    if (meta.previewPerf) Object.assign(state.previewPerf, meta.previewPerf);
    if (meta.bakeElevationOnExport != null) state.bakeElevationOnExport = !!meta.bakeElevationOnExport;
    if (meta.duplicatedOffset) state.duplicateOffset = meta.duplicatedOffset;
    if (CC.EditorRoads) state.roads.forEach(function (r) { CC.EditorRoads.ensureRoad(r); });
    if (CC.EditorTerrain) state.terrainAreas.forEach(function (a) { CC.EditorTerrain.normalizeArea(a, state); });
    if (state.elevation) {
      if (!Array.isArray(state.elevation.hills)) state.elevation.hills = [];
      if (!Array.isArray(state.elevation.points)) state.elevation.points = [];
      state.elevation.hills.forEach(function (h) {
        if (!h) return;
        if (!h.falloffCurve) h.falloffCurve = 'quad';
        if (h.edgeFalloff == null) h.edgeFalloff = 0;
        h.edgeFalloff = Math.max(0, Math.min(25, Number(h.edgeFalloff) || 0));
      });
    }
    ensureModules();
    if (CC.EditorTerrain && (state.biomeStrokes.length || meta.biomeMaskPng)) {
      CC.EditorTerrain.ensure(state, meta);
    }
    updateApplyButton();
  }

  /* ---------- terrain preview ----------
     The game paints its playable ground into ImageMap.groundCanvas. Use that
     exact canvas as the editor backdrop so the 2D map, full-screen planner and
     3D preview all show the same shoreline, river, zones and road corridor. */
  let terrainCanvas = null;
  function buildTerrain() {
    state.terrainCanvas = null;
    state._compositeKey = null;
    state._compositeCanvas = null;
    state._probeCache = null;
    state.probeDirty = true;
    const IM = CC.ImageMap;
    if (IM && IM.groundCanvas && !state.newMap) {
      terrainCanvas = IM.groundCanvas;
      state.terrainCanvas = terrainCanvas;
      return;
    }
    const cell = 3;
    const w = Math.ceil((bounds().maxX - bounds().minX) / cell);
    const h = Math.ceil((bounds().maxZ - bounds().minZ) / cell);
    terrainCanvas = document.createElement('canvas');
    terrainCanvas.width = w;
    terrainCanvas.height = h;
    const tctx = terrainCanvas.getContext('2d');
    const img = tctx.createImageData(w, h);
    const d = img.data;
    for (let j = 0; j < h; j++) {
      const z = bounds().minZ + (j + 0.5) * cell;
      for (let i = 0; i < w; i++) {
        const x = bounds().minX + (i + 0.5) * cell;
        let r = 143, g = 174, b = 99;
        if (state.newMap) {
          const shade = ((i + j) % 7) - 3;
          r += shade; g += shade; b += shade;
        } else if (CC.coast && CC.coast.isWater(x, z)) {
          r = 45; g = 143; b = 181;
        } else if (CC.coast) {
          const dist = CC.coast.distanceToWater(x, z);
          if (dist < 10) { r = 232; g = 212; b = 162; }
          else if (CC.coast.inMarsh(x, z)) { r = 127; g = 160; b = 106; }
        }
        const p = (j * w + i) * 4;
        d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255;
      }
    }
    tctx.putImageData(img, 0, 0);
    state.terrainCanvas = terrainCanvas;
  }

  /* ---------- coordinate helpers ---------- */
  const worldW = function () { return bounds().maxX - bounds().minX; };
  const worldH = function () { return bounds().maxZ - bounds().minZ; };

  function worldToScreen(x, z) {
    const v = state.view;
    return { x: (x - bounds().minX) * v.scale + v.tx, y: (z - bounds().minZ) * v.scale + v.ty };
  }

  function screenToWorld(sx, sy) {
    const v = state.view;
    return { x: (sx - v.tx) / v.scale + bounds().minX, z: (sy - v.ty) / v.scale + bounds().minZ };
  }

  function fitView() {
    const vw = canvas.clientWidth || 800;
    const vh = canvas.clientHeight || 600;
    state.view.scale = Math.min(vw / worldW(), vh / worldH()) * 0.94;
    state.view.tx = (vw - worldW() * state.view.scale) * 0.5;
    state.view.ty = (vh - worldH() * state.view.scale) * 0.5;
    state.didFit = true;
    updateZoomLabel();
  }

  function zoomAt(factor, sx, sy) {
    const before = screenToWorld(sx, sy);
    state.view.scale = Math.max(0.12, Math.min(8, state.view.scale * factor));
    const after = screenToWorld(sx, sy);
    state.view.tx += (after.x - before.x) * state.view.scale;
    state.view.ty += (after.z - before.z) * state.view.scale;
    updateZoomLabel();
    render();
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!state.didFit) fitView();
    render();
    if (CC.MapPreview3D) CC.MapPreview3D.resize();
  }

  /* ---------- drawing ---------- */
  function roadColor(type) {
    return ({ paved: '#3f454c', gravel: '#9b8e75', dirt: '#8a6b4a', boardwalk: '#a87b4e' })[type] || '#3f454c';
  }

  function drawGrid() {
    if (!state.grid) return;
    const vw = canvas.clientWidth, vh = canvas.clientHeight;
    const tl = screenToWorld(0, 0), br = screenToWorld(vw, vh);
    ctx.save();
    ctx.font = '10px Arial';
    ctx.textBaseline = 'top';

    for (let x = Math.ceil(tl.x / 25) * 25; x <= br.x; x += 25) {
      const sx = worldToScreen(x, 0).x;
      const major = Math.abs(x % 100) < 0.01;
      ctx.strokeStyle = major ? 'rgba(180,220,235,0.30)' : 'rgba(150,190,210,0.10)';
      ctx.lineWidth = major ? 1 : 0.6;
      ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, vh); ctx.stroke();
      if (major) {
        ctx.fillStyle = 'rgba(210,235,245,0.72)';
        ctx.fillText('x' + x, sx + 3, 3);
      }
    }
    for (let z = Math.ceil(tl.z / 25) * 25; z <= br.z; z += 25) {
      const sy = worldToScreen(0, z).y;
      const major = Math.abs(z % 100) < 0.01;
      ctx.strokeStyle = major ? 'rgba(180,220,235,0.30)' : 'rgba(150,190,210,0.10)';
      ctx.lineWidth = major ? 1 : 0.6;
      ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(vw, sy); ctx.stroke();
      if (major) {
        ctx.fillStyle = 'rgba(210,235,245,0.72)';
        ctx.fillText('z' + z, 3, sy + 3);
      }
    }
    // Axes.
    ctx.strokeStyle = 'rgba(245,190,90,0.5)';
    ctx.lineWidth = 1.2;
    const ox = worldToScreen(0, 0).x, oy = worldToScreen(0, 0).y;
    ctx.beginPath(); ctx.moveTo(ox, 0); ctx.lineTo(ox, vh); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, oy); ctx.lineTo(vw, oy); ctx.stroke();
    ctx.restore();
  }

  function drawElevation() {
    if (!state.elevation) return;
    if (CC.EditorLayers && !CC.EditorLayers.isVisible(state, 'elevation') &&
        !CC.EditorLayers.isVisible(state, 'prefabs')) return;
    const items = (state.elevation.hills || []).concat(state.elevation.points || []);
    if (!items.length) return;
    ctx.save();
    items.forEach(function (h, idx) {
      const isHill = idx < (state.elevation.hills || []).length;
      const layerId = h && h.prefabInstanceId ? 'prefabs' : 'elevation';
      if (CC.EditorLayers && !CC.EditorLayers.isVisible(state, layerId)) return;
      if (isHill && CC.EditorOutliner && !outlinerVisibleKey('hill:' + idx)) return;
      ctx.globalAlpha = layerAlpha(layerId);
      const p = worldToScreen(h.x, h.z);
      const r = Math.max(3, (h.r || 25) * state.view.scale);
      // Translucent filled disc so hills read at full-map zoom, not just
      // as faint rings.
      ctx.fillStyle = 'rgba(242,179,92,0.16)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(242,179,92,0.75)';
      ctx.lineWidth = 1.2;
      const curve = h.falloffCurve || 'quad';
      for (let i = 1; i <= 3; i++) {
        let rr = r * i / 3;
        if (curve === 'linear') rr = r * (1 - TerrainCurveEval('linear', 1 - i / 3));
        else if (curve === 'ease-out') rr = r * (1 - TerrainCurveEval('ease-out', 1 - i / 3));
        else if (curve === 'smoothstep') rr = r * (1 - TerrainCurveEval('smoothstep', 1 - i / 3));
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, rr), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,214,150,0.95)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
      if (state.view.scale > 0.12) {
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('+' + Math.round(Number(h.h) || 0) + 'm', p.x, p.y - r - 4);
      }
    });
    ctx.restore();
  }

  function TerrainCurveEval(curve, t) {
    if (CC.EditorTerrain) return CC.EditorTerrain.evalCurve(curve, t);
    return t * t * (3 - 2 * t);
  }

  function roadSegments(road) {
    const pts = road.points || [];
    if (pts.length < 2) return [];
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) out.push({ a: pts[i], b: pts[i + 1], i: i });
    if (road.closed) out.push({ a: pts[pts.length - 1], b: pts[0], i: pts.length - 1 });
    return out;
  }

  function drawRibbonSamples(samples, offset, color, alpha) {
    if (!samples || samples.length < 2) return;
    const left = [], right = [];
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i];
      const prev = samples[Math.max(0, i - 1)];
      const next = samples[Math.min(samples.length - 1, i + 1)];
      const dx = next.x - prev.x, dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len, nz = dx / len;
      const half = Math.max(0.5, p.w * 0.5 + (offset || 0));
      left.push(worldToScreen(p.x + nx * half, p.z + nz * half));
      right.push(worldToScreen(p.x - nx * half, p.z - nz * half));
    }
    ctx.save();
    if (alpha != null) ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(left[0].x, left[0].y);
    for (let i = 1; i < left.length; i++) ctx.lineTo(left[i].x, left[i].y);
    for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function getSelectedRoadRefs() {
    const out = [];
    getSelectionRefs().forEach(function (r) {
      if (r && r.kind === 'road') out.push(r);
    });
    return out;
  }

  function drawRoads() {
    const scale = state.view.scale;
    const selectedRoads = {};
    getSelectedRoadRefs().forEach(function (r) { selectedRoads[r.index] = r; });
    state.roads.forEach(function (road, ri) {
      const pts = road.points || [];
      if (pts.length < 2) return;
      const layerId = road && road.prefabInstanceId ? 'prefabs' : 'roads';
      if (CC.EditorLayers && !CC.EditorLayers.isVisible(state, layerId)) return;
      if (CC.EditorOutliner && !outlinerVisibleKey('road:' + ri)) return;
      if (CC.EditorRoads) CC.EditorRoads.ensureRoad(road);
      const alpha = layerAlpha(layerId);
      const samples = CC.EditorRoads ? CC.EditorRoads.sampleRoad(road, { step: 5 }) :
        pts.map(function (p) { return { x: p[0], z: p[1], w: road.width || 12, vertex: null }; });
      if (samples.length < 2) return;
      const sidewalk = road.sidewalk ? Math.max(0.2, Number(road.sidewalkWidth) || 2.2) : 0;
      const shoulder = road.shoulder ? Math.max(0.2, Number(road.shoulderWidth) || 1.4) : 0;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (shoulder > 0) drawRibbonSamples(samples, sidewalk + shoulder, '#9a8a6e', alpha * 0.95);
      if (sidewalk > 0) drawRibbonSamples(samples, sidewalk, '#b8b6aa', alpha * 0.95);
      drawRibbonSamples(samples, 0, roadColor(road.type), alpha);
      // Centerline dashed marking.
      if (scale > 0.55) {
        ctx.save();
        ctx.beginPath();
        samples.forEach(function (p, i) {
          const s = worldToScreen(p.x, p.z);
          if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
        });
        if (road.closed) ctx.closePath();
        ctx.setLineDash([5, 7]);
        ctx.strokeStyle = 'rgba(255,255,255,0.38)';
        ctx.lineWidth = Math.max(0.6, (road.width || 10) * scale * 0.07);
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();
      }
      if (scale > 0.42 && road.name) {
        const mid = samples[Math.floor(samples.length / 2)];
        const s = worldToScreen(mid.x, mid.z);
        ctx.font = '10px Arial';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillText(road.name, s.x, s.y - Math.max(4, (mid.w || 10) * scale * 0.5) - 3);
        ctx.textAlign = 'left';
      }
      ctx.restore();

      // Spline handles and width handles for selected roads.
      const selRef = selectedRoads[ri];
      if (selRef) {
        if (CC.EditorRoads) {
          const handles = CC.EditorRoads.handlesFor(road, selRef.vertex);
          handles.forEach(function (h) {
            const sp = worldToScreen(h.x, h.z);
            ctx.save();
            ctx.globalAlpha = alpha;
            if (h.type === 'width') {
              ctx.strokeStyle = 'rgba(73,196,107,0.8)';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(sp.x - 4, sp.y); ctx.lineTo(sp.x + 4, sp.y);
              ctx.moveTo(sp.x, sp.y - 4); ctx.lineTo(sp.x, sp.y + 4);
              ctx.stroke();
              ctx.fillStyle = '#49c46b';
              ctx.fillRect(sp.x - 3, sp.y - 3, 6, 6);
            } else {
              const vp = road.points[h.vertex];
              const vs = vp ? worldToScreen(vp[0], vp[1]) : sp;
              ctx.strokeStyle = h.type === 'curveOut' ? '#f2b35c' : '#35c6d8';
              ctx.lineWidth = 1.2;
              ctx.setLineDash([3, 3]);
              ctx.beginPath(); ctx.moveTo(vs.x, vs.y); ctx.lineTo(sp.x, sp.y); ctx.stroke();
              ctx.setLineDash([]);
              ctx.fillStyle = h.type === 'curveOut' ? '#f2b35c' : '#35c6d8';
              ctx.beginPath(); ctx.arc(sp.x, sp.y, 4, 0, Math.PI * 2); ctx.fill();
              ctx.strokeStyle = '#0d1216'; ctx.lineWidth = 1; ctx.stroke();
            }
            ctx.restore();
          });
        }
      }
    });
    // T / 4-way intersection markers (labels/debug layer).
    if (CC.EditorRoads && scale > 0.22 && state.roads.length > 1 &&
        (!CC.EditorLayers || CC.EditorLayers.isVisible(state, 'labels'))) {
      const junctions = CC.EditorRoads.findJunctions(state);
      if (junctions.length) {
        ctx.save();
        ctx.globalAlpha = layerAlpha('labels');
        junctions.forEach(function (j) {
          const p = worldToScreen(j.x, j.z);
          const degree = j.members.length;
          const color = degree >= 4 ? '#ff8fb1' : '#ffe08a';
          ctx.strokeStyle = color;
          ctx.fillStyle = 'rgba(12,18,22,0.8)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - 6); ctx.lineTo(p.x + 6, p.y);
          ctx.lineTo(p.x, p.y + 6); ctx.lineTo(p.x - 6, p.y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          if (scale > 0.5) {
            ctx.font = 'bold 9px Arial';
            ctx.fillStyle = color;
            ctx.textAlign = 'center';
            ctx.fillText(degree >= 4 ? '4' : 'T', p.x, p.y - 9);
          }
        });
        ctx.restore();
      }
    }
  }

  function assetColor(a, kind) {
    if (a.color != null) {
      if (typeof a.color === 'string') return a.color;
      return '#' + (a.color >>> 0).toString(16).padStart(6, '0');
    }
    if (kind === 'landmark') {
      return ({ store: '#e6d6ad', restaurant: '#d9c7a8', launch: '#8db8c9', pavilion: '#b6a37c' })[a.type] || '#c9b79a';
    }
    if (a.type === 'tree') return '#4d8a4a';
    if (a.type === 'model' || a.type === 'glb' || a.type === 'gltf') return '#57b7c8';
    if (a.type === 'bridge') return '#5b5f66';
    return '#d9c7a8';
  }

  function drawRectAsset(a, kind, dashed) {
    const p = worldToScreen(a.x, a.z);
    const w = Math.max(1, (a.w || 10) * state.view.scale);
    const l = Math.max(1, (a.l || 8) * state.view.scale);
    const inherited = ctx.globalAlpha;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(-(a.rot || 0));
    ctx.fillStyle = assetColor(a, kind);
    ctx.globalAlpha = inherited * 0.88;
    ctx.fillRect(-w / 2, -l / 2, w, l);
    ctx.globalAlpha = inherited;
    ctx.lineWidth = dashed ? 2 : 1;
    ctx.strokeStyle = dashed ? '#35c6d8' : 'rgba(20,28,34,0.8)';
    if (dashed) ctx.setLineDash([4, 3]);
    ctx.strokeRect(-w / 2, -l / 2, w, l);
    ctx.setLineDash([]);
    ctx.restore();
    if ((a.name || a.type) && state.view.scale > 0.36 && (!CC.EditorLayers || CC.EditorLayers.isVisible(state, 'labels'))) {
      ctx.save();
      ctx.globalAlpha = inherited * layerAlpha('labels');
      ctx.font = '10px Arial';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillText(a.name || a.type, p.x, p.y + l * 0.5 + 11);
      ctx.textAlign = 'left';
      ctx.restore();
    }
  }

  function drawTree(a, dashed) {
    const p = worldToScreen(a.x, a.z);
    const r = Math.max(3, 2.2 * (a.scale || 1) * state.view.scale);
    const inherited = ctx.globalAlpha;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = assetColor(a, 'asset');
    ctx.globalAlpha = inherited * 0.9;
    ctx.fill();
    ctx.globalAlpha = inherited;
    ctx.strokeStyle = dashed ? '#35c6d8' : '#2d5c34';
    ctx.lineWidth = dashed ? 2 : 1;
    if (dashed) ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawModel(a, dashed) {
    const fp = modelFootprint(a);
    const proxy = Object.assign({}, a, {
      w: fp ? fp.w : (a.w || 4),
      l: fp ? fp.l : (a.l || 4),
      color: a.color != null ? a.color : 0x57b7c8,
      name: a.name || modelLabel(a.model || a.key || 'Model') + ' · model'
    });
    drawRectAsset(proxy, 'asset', dashed);
  }

  function drawAssets() {
    state.buildings.forEach(function (a, i) {
      const layerId = a && a.prefabInstanceId ? 'prefabs' : 'buildings';
      if (CC.EditorLayers && !CC.EditorLayers.isVisible(state, layerId)) return;
      if (layerId === 'buildings' && state.legacyShowBuildings === false) return;
      if (CC.EditorOutliner && !outlinerVisibleKey('building:' + i)) return;
      ctx.save();
      ctx.globalAlpha = layerAlpha(layerId);
      drawRectAsset(a, 'building', false);
      ctx.restore();
    });
    state.landmarks.forEach(function (a, i) {
      const layerId = a && a.prefabInstanceId ? 'prefabs' : 'buildings';
      if (CC.EditorLayers && !CC.EditorLayers.isVisible(state, layerId)) return;
      if (layerId === 'buildings' && state.legacyShowLandmarks === false) return;
      if (CC.EditorOutliner && !outlinerVisibleKey('landmark:' + i)) return;
      ctx.save();
      ctx.globalAlpha = layerAlpha(layerId);
      drawRectAsset(a, 'landmark', false);
      ctx.restore();
    });
    state.assets.forEach(function (a, i) {
      if (!a || a.hidden) return;
      const layerId = a.prefabInstanceId ? 'prefabs' : 'props';
      if (CC.EditorLayers && !CC.EditorLayers.isVisible(state, layerId)) return;
      if (layerId === 'props' && !state.layers.custom) return;
      if (CC.EditorOutliner && !outlinerVisibleKey('asset:' + i)) return;
      ctx.save();
      ctx.globalAlpha = layerAlpha(layerId);
      if (a.type === 'tree') drawTree(a, false);
      else if (a.type === 'model' || a.type === 'glb' || a.type === 'gltf') drawModel(a, false);
      else drawRectAsset(a, 'asset', false);
      ctx.restore();
    });
  }

  function drawTrailerShots() {
    const pending = state.trailerDraft;
    const entries = state.trailerShots.map(function (s, i) { return { shot: s, index: i, pending: false }; });
    if (pending) entries.push({ shot: pending, index: -1, pending: true });
    if (!entries.length) return;
    if (CC.EditorLayers && !CC.EditorLayers.isVisible(state, 'labels')) return;
    ctx.save();
    ctx.globalAlpha = layerAlpha('labels');
    ctx.font = '10px Arial';
    entries.forEach(function (entry) {
      const shot = entry.shot || {};
      const start = shot.start || {};
      const finish = shot.finish || {};
      if (!isFinite(Number(start.x)) || !isFinite(Number(start.z))) return;
      const a = worldToScreen(Number(start.x), Number(start.z));
      const mode = shot.mode || (isAirVehicle(shot.vehicle) ? 'straight' : 'road');
      const color = mode === 'straight' ? '#f2b35c' : '#35c6d8';
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = entry.pending ? 1.5 : 2;
      ctx.setLineDash(entry.pending ? [5, 4] : [9, 5]);
      if (isFinite(Number(finish.x)) && isFinite(Number(finish.z))) {
        const b = worldToScreen(Number(finish.x), Number(finish.z));
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillRect(b.x - 4, b.y - 4, 8, 8);
      } else {
        const b = worldToScreen(state.mouse.wx, state.mouse.wz);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.beginPath(); ctx.arc(a.x, a.y, 5, 0, Math.PI * 2); ctx.fill();
      const label = entry.pending ? 'PICK FINISH' : ((entry.index + 1) + ' · ' + (shot.name || shot.vehicle || 'shot'));
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillText(label, a.x + 8, a.y - 6);
    });
    ctx.restore();
  }

  function drawMissions() {
    if (!state.missions.length) return;
    if (CC.EditorLayers && !CC.EditorLayers.isVisible(state, 'missions')) return;
    const selectedMissionKeys = {};
    getSelectionRefs().forEach(function (r) {
      if (r && r.kind === 'mission') selectedMissionKeys['mission:' + r.mission + ':' + r.index] = true;
    });
    ctx.save();
    ctx.globalAlpha = layerAlpha('missions');
    ctx.font = '10px Arial';
    ctx.textBaseline = 'middle';
    state.missions.forEach(function (m, mi) {
      const actions = m.actions || [];
      if (!actions.length) return;
      const home = m.home;
      if (home && isFinite(Number(home.x)) && isFinite(Number(home.z))) {
        const hp = worldToScreen(Number(home.x), Number(home.z));
        ctx.strokeStyle = '#f2b35c';
        ctx.fillStyle = 'rgba(242,179,92,0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(hp.x, hp.y - 6); ctx.lineTo(hp.x + 6, hp.y);
        ctx.lineTo(hp.x, hp.y + 6); ctx.lineTo(hp.x - 6, hp.y);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffe2a8';
        ctx.fillText('HOME', hp.x + 9, hp.y);
      }
      const first = actions[0];
      const fp = worldToScreen(missionNumber(first.x, 0), missionNumber(first.z, 0));
      const radius = missionNumber(m.nav_wp_radius, 200) / 100 * state.view.scale;
      if (radius > 3 && radius < canvas.clientWidth) {
        ctx.strokeStyle = 'rgba(143,211,255,0.28)';
        ctx.setLineDash([3, 5]);
        ctx.beginPath(); ctx.arc(fp.x, fp.y, radius, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.beginPath();
      actions.forEach(function (wp, i) {
        const p = worldToScreen(missionNumber(wp.x, 0), missionNumber(wp.z, 0));
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      });
      ctx.strokeStyle = 'rgba(143,211,255,0.65)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([7, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      actions.forEach(function (wp, i) {
        if (CC.EditorOutliner && !outlinerVisibleKey('mission:' + mi + ':' + i)) return;
        const p = worldToScreen(missionNumber(wp.x, 0), missionNumber(wp.z, 0));
        if (!isFinite(p.x) || !isFinite(p.y)) return;
        const action = MISSION_ACTIONS.indexOf(wp.action) >= 0 ? wp.action : 'WAYPOINT';
        const color = ACTION_COLORS[action];
        const sel = !!selectedMissionKeys['mission:' + mi + ':' + i];
        ctx.fillStyle = color;
        ctx.strokeStyle = sel ? '#ffffff' : 'rgba(12,20,26,0.9)';
        ctx.lineWidth = sel ? 2.5 : 1;
        ctx.beginPath(); ctx.arc(p.x, p.y, sel ? 7 : 5, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.fillText((i + 1) + ' ' + ACTION_LABELS[action], p.x + 9, p.y - 7);
        if (state.view.scale > 0.5) {
          ctx.fillStyle = 'rgba(220,240,250,0.72)';
          ctx.fillText(Math.round(missionNumber(wp.altCm, 0)) + 'cm', p.x + 9, p.y + 6);
        }
        if (action === 'SET_POI' && wp.poi && isFinite(Number(wp.poi.x)) && isFinite(Number(wp.poi.z))) {
          const q = worldToScreen(Number(wp.poi.x), Number(wp.poi.z));
          ctx.strokeStyle = '#ff8fb1';
          ctx.setLineDash([3, 3]);
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
          ctx.setLineDash([]);
          ctx.strokeRect(q.x - 4, q.y - 4, 8, 8);
        }
      });
    });
    ctx.restore();
  }

  function isAirVehicle(vehicle) {
    return vehicle === 'jetpack' || vehicle === 'plane' || vehicle === 'helicopter' || vehicle === 'fpv';
  }

  function drawDraft() {
    if (!state.draft) return;
    // Terrain draft (object)
    if (state.draft.kind === 'terrain') {
      const pts = state.draft.points || [];
      if (pts.length === 0) return;
      const color = terrainColor(state.draft.type);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color + '33';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      pts.forEach(function (p, i) {
        const s = worldToScreen(p[0], p[1]);
        if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
      });
      // preview line to cursor
      const cur = worldToScreen(state.mouse.wx, state.mouse.wz);
      ctx.lineTo(cur.x, cur.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      pts.forEach(function (p) {
        const s = worldToScreen(p[0], p[1]);
        ctx.fillRect(s.x - 3, s.y - 3, 6, 6);
      });
      ctx.restore();
      return;
    }

    // Road draft (array)
    if (!state.draft.length) return;
    const pts = state.draft.concat([[state.mouse.wx, state.mouse.wz]]);
    ctx.save();
    ctx.strokeStyle = '#f2b35c';
    ctx.lineWidth = Math.max(1.5, Number($('roadWidth').value) * state.view.scale);
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    pts.forEach(function (p, i) {
      const s = worldToScreen(p[0], p[1]);
      if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#f2b35c';
    state.draft.forEach(function (p) {
      const s = worldToScreen(p[0], p[1]);
      ctx.fillRect(s.x - 3, s.y - 3, 6, 6);
    });
    ctx.restore();
  }

  function drawTerrainAreas() {
    const areas = state.terrainAreas || [];
    if (!areas.length) return;
    if (CC.EditorLayers && !CC.EditorLayers.isVisible(state, 'terrain') &&
        !CC.EditorLayers.isVisible(state, 'prefabs')) return;
    const order = CC.EditorTerrain ? CC.EditorTerrain.sortedAreaIndices(state)
      : areas.map(function (_, i) { return i; });
    ctx.save();
    for (let oi = 0; oi < order.length; oi++) {
      const i = order[oi];
      const a = areas[i];
      const pts = a && a.points;
      if (!pts || pts.length < 3) continue;
      const layerId = a.prefabInstanceId ? 'prefabs' : 'terrain';
      if (CC.EditorLayers && !CC.EditorLayers.isVisible(state, layerId)) continue;
      if (CC.EditorOutliner && !outlinerVisibleKey('terrain:' + i)) continue;
      const alpha = layerAlpha(layerId);
      if (alpha <= 0.01) continue;
      ctx.save();
      ctx.globalAlpha = alpha;
      const color = terrainColor(a.type);
      const fall = Math.max(0, Math.min(25, Number(a.edgeFalloff) || 0));
      ctx.beginPath();
      for (let j = 0; j < pts.length; j++) {
        const s = worldToScreen(pts[j][0], pts[j][1]);
        if (j === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
      }
      ctx.closePath();
      // Expanded inner/outer feather halo for falloff polygons.
      if (fall > 0) {
        const widthPx = Math.max(2, fall * state.view.scale);
        ctx.save();
        ctx.lineJoin = 'round';
        for (let k = 4; k >= 1; k--) {
          ctx.strokeStyle = color;
          ctx.globalAlpha = alpha * (0.10 + (5 - k) * 0.035);
          ctx.lineWidth = widthPx * (k / 4);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.fillStyle = color + '55';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.setLineDash(fall > 0 ? [6, 4] : []);
      ctx.stroke();
      ctx.setLineDash([]);
      if (fall > 0 && state.view.scale > 0.3 && (!CC.EditorLayers || CC.EditorLayers.isVisible(state, 'labels'))) {
        ctx.save();
        ctx.globalAlpha = alpha * layerAlpha('labels') * 0.85;
        ctx.font = '9px Arial';
        ctx.fillStyle = '#ffffff';
        const p0 = pts[0];
        const sp = worldToScreen(p0[0], p0[1]);
        ctx.fillText('feather ' + fall.toFixed(0) + 'm · ' + (a.falloffCurve || 'smoothstep'), sp.x + 4, sp.y - 4);
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawMagicSelection() {
    const sel = state.magicSelection;
    if (!sel || !sel.contour || sel.contour.length < 2) return;
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < sel.contour.length; i++) {
      const p = sel.contour[i];
      const s = worldToScreen(p[0], p[1]);
      if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
    }
    ctx.closePath();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = 5;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fill();
    ctx.restore();
  }

  function drawShapePreview() {
    const d = state.drag;
    if (!d || d.type !== 'shape') return;
    const a = d.anchor, b = d.current;
    ctx.save();
    ctx.strokeStyle = '#35c6d8';
    ctx.fillStyle = 'rgba(53,198,216,0.18)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    if (d.tool === 'building') {
      const p1 = worldToScreen(a.x, a.z), p2 = worldToScreen(b.x, b.z);
      const x = Math.min(p1.x, p2.x), y = Math.min(p1.y, p2.y);
      ctx.fillRect(x, y, Math.abs(p2.x - p1.x), Math.abs(p2.y - p1.y));
      ctx.strokeRect(x, y, Math.abs(p2.x - p1.x), Math.abs(p2.y - p1.y));
    } else if (d.tool === 'bridge') {
      const p1 = worldToScreen(a.x, a.z), p2 = worldToScreen(b.x, b.z);
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
    }
    ctx.restore();
  }

  function getSelectedObject() {
    return getObjectByRef(state.selection);
  }

  function drawSelection() {
    const refs = (state.selectionSet && state.selectionSet.length) ? state.selectionSet : (state.selection ? [state.selection] : []);
    if (!refs.length) return;
    ctx.save();
    ctx.strokeStyle = '#35c6d8';
    ctx.lineWidth = 2;
    refs.forEach(function (s) {
      if (!s) return;
      const obj = getObjectByRef(s);
      if (!obj) return;
      if (s.kind === 'road') {
        const road = obj;
        if (CC.EditorRoads) CC.EditorRoads.ensureRoad(road);
        const samples = CC.EditorRoads ? CC.EditorRoads.sampleRoad(road, { step: 3 }) : null;
        if (samples && samples.length > 1 && road.curve && road.curve !== 'linear') {
          ctx.save();
          ctx.strokeStyle = 'rgba(53,198,216,0.5)';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          samples.forEach(function (p, i) {
            const sp = worldToScreen(p.x, p.z);
            if (i === 0) ctx.moveTo(sp.x, sp.y); else ctx.lineTo(sp.x, sp.y);
          });
          ctx.stroke();
          ctx.restore();
        }
        (road.points || []).forEach(function (p, i) {
          const sp = worldToScreen(p[0], p[1]);
          ctx.fillStyle = i === s.vertex ? '#f2b35c' : '#35c6d8';
          ctx.fillRect(sp.x - 4, sp.y - 4, 8, 8);
        });
      } else if (s.kind === 'hill') {
        const p = worldToScreen(obj.x, obj.z);
        const r = Math.max(6, (obj.r || 25) * state.view.scale);
        ctx.strokeStyle = '#35c6d8';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fillStyle = '#35c6d8'; ctx.fill();
        ctx.strokeStyle = '#f2b35c';
        ctx.setLineDash([6, 4]);
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(8, r * 0.66), 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      } else if (s.kind === 'terrain') {
        const pts = obj.points || [];
        if (pts.length >= 2) {
          ctx.save();
          ctx.beginPath();
          pts.forEach(function (p, i) {
            const sp = worldToScreen(p[0], p[1]);
            if (i === 0) ctx.moveTo(sp.x, sp.y); else ctx.lineTo(sp.x, sp.y);
          });
          ctx.closePath();
          ctx.fillStyle = 'rgba(53,198,216,0.10)';
          ctx.fill();
          ctx.strokeStyle = '#35c6d8';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.stroke();
          ctx.restore();
        }
      } else if (s.kind === 'mission') {
        const sp = worldToScreen(missionNumber(obj.x, 0), missionNumber(obj.z, 0));
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(sp.x, sp.y, 8, 0, Math.PI * 2); ctx.stroke();
      } else {
        const a = obj;
        if (a.type === 'tree') drawTree(a, true);
        else if (a.type === 'model' || a.type === 'glb' || a.type === 'gltf') drawModel(a, true);
        else drawRectAsset(a, s.kind, true);
      }
    });
    ctx.restore();
  }

  function drawCursor() {
    if (!state.mouse.inside) return;
    const s = worldToScreen(state.mouse.wx, state.mouse.wz);
    ctx.save();
    if (state.tool === 'paint') {
      const b = brushSettings();
      const r = Math.max(4, b.size * state.view.scale);
      ctx.strokeStyle = 'rgba(53,198,216,0.95)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(53,198,216,0.95)';
      ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    } else if (state.tool === 'hill') {
      const b = terrainBrushSettings();
      const r = Math.max(4, b.radius * state.view.scale);
      ctx.strokeStyle = b.biome ? 'rgba(140,220,120,0.95)' : 'rgba(242,179,92,0.95)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = b.biome ? 'rgba(140,220,120,0.12)' : 'rgba(242,179,92,0.10)';
      ctx.fill();
      ctx.fillStyle = b.biome ? '#9be28a' : '#f2b35c';
      ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    }
    // Magnetic road snap indicator.
    const snapInfo = state.mouse.snap;
    if (snapInfo && snapInfo.roadSnap) {
      const rs = worldToScreen(snapInfo.x, snapInfo.z);
      ctx.strokeStyle = '#ffe08a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(rs.x, rs.y, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(rs.x - 4, rs.y); ctx.lineTo(rs.x + 4, rs.y);
      ctx.moveTo(rs.x, rs.y - 4); ctx.lineTo(rs.x, rs.y + 4);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(s.x - 9, s.y); ctx.lineTo(s.x - 3, s.y);
    ctx.moveTo(s.x + 3, s.y); ctx.lineTo(s.x + 9, s.y);
    ctx.moveTo(s.x, s.y - 9); ctx.lineTo(s.x, s.y - 3);
    ctx.moveTo(s.x, s.y + 3); ctx.lineTo(s.x, s.y + 9);
    ctx.stroke();
    ctx.restore();
  }

  function drawMarquee() {
    const d = state.drag;
    if (!d || d.type !== 'marquee') return;
    const x = Math.min(d.sx, d.cx), y = Math.min(d.sy, d.cy);
    const w = Math.abs(d.cx - d.sx), h = Math.abs(d.cy - d.sy);
    ctx.save();
    ctx.fillStyle = 'rgba(53,198,216,0.12)';
    ctx.strokeStyle = '#35c6d8';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.setLineDash([]);
    ctx.restore();
  }

  let probeRefreshTimer = null;
  function scheduleProbeRefresh() {
    if (probeRefreshTimer) clearTimeout(probeRefreshTimer);
    probeRefreshTimer = setTimeout(function () {
      probeRefreshTimer = null;
      if (!state.probeOverlay || !CC.EditorTerrain) return;
      CC.EditorTerrain.buildProbeCanvas(state, { force: true });
      state.probeDirty = false;
      render();
    }, 180);
  }

  function drawProbeOverlay() {
    if (!state.probeOverlay || !CC.EditorTerrain) return;
    if (!state._probeCache) {
      CC.EditorTerrain.buildProbeCanvas(state, { force: true });
      state.probeDirty = false;
    } else if (state.probeDirty) {
      scheduleProbeRefresh();
    }
    CC.EditorTerrain.drawProbeOverlay(ctx, state, { worldToScreen: worldToScreen });
  }

  function drawValidationOverlay() {
    if (!CC.EditorValidation) return;
    if (CC.EditorLayers && !CC.EditorLayers.isVisible(state, 'labels')) return;
    ctx.save();
    ctx.globalAlpha = layerAlpha('labels');
    CC.EditorValidation.drawOverlay(ctx, state, worldToScreen, state.view);
    ctx.restore();
  }

  function render() {
    const vw = canvas.clientWidth, vh = canvas.clientHeight;
    ctx.clearRect(0, 0, vw, vh);
    ctx.fillStyle = '#0d1216';
    ctx.fillRect(0, 0, vw, vh);
    if (terrainCanvas) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(terrainCanvas, state.view.tx, state.view.ty, worldW() * state.view.scale, worldH() * state.view.scale);
    }
    if (CC.EditorTerrain) {
      CC.EditorTerrain.drawBiomeOverlay(ctx, state, state.view, state.world);
    }
    drawGrid();
    if (state.probeOverlay) {
      drawProbeOverlay();
    }
    drawElevation();
    drawTerrainAreas();
    drawRoads();
    drawAssets();
    drawShapePreview();
    drawDraft();
    drawMagicSelection();
    if (CC.EditorPrefabs) CC.EditorPrefabs.drawGhost(ctx, state, state.view, state.world, state.mouse.wx, state.mouse.wz);
    drawTrailerShots();
    drawMissions();
    drawValidationOverlay();
    drawMarquee();
    drawSelection();
    drawCursor();
    updateCounts();
    updateProbeReadout();
    if (CC.EditorSnapping) CC.EditorSnapping.updateHud(state);
    if (CC.MapPreview3D && CC.MapPreview3D.active) CC.MapPreview3D.refresh();
  }

  /* ---------- hit testing ---------- */
  function hitAsset(sx, sy) {
    const p = screenToWorld(sx, sy);
    const groups = [
      { kind: 'asset', arr: state.assets },
      { kind: 'landmark', arr: state.landmarks },
      { kind: 'building', arr: state.buildings }
    ];
    const pad = 3 / state.view.scale;
    for (let g = groups.length - 1; g >= 0; g--) {
      const group = groups[g];
      for (let i = group.arr.length - 1; i >= 0; i--) {
        const a = group.arr[i];
        if (!a || a.hidden) continue;
        const ref = { kind: group.kind, index: i };
        if (!refEditable(ref, a)) continue;
        if (a.type === 'tree' && group.kind === 'asset') {
          if (Math.hypot(p.x - a.x, p.z - a.z) <= 2.6 * (a.scale || 1) + pad) {
            return ref;
          }
          continue;
        }
        const fp = (a.type === 'model' || a.type === 'glb' || a.type === 'gltf')
          ? modelFootprint(a) : null;
        const hitW = fp ? fp.w : (a.w || 10);
        const hitL = fp ? fp.l : (a.l || 8);
        const dx = p.x - a.x, dz = p.z - a.z;
        const c = Math.cos(a.rot || 0), s = Math.sin(a.rot || 0);
        const lx = dx * c - dz * s;
        const ly = dx * s + dz * c;
        if (Math.abs(lx) <= hitW * 0.5 + pad && Math.abs(ly) <= hitL * 0.5 + pad) {
          return ref;
        }
      }
    }
    return null;
  }

  function hitHill(sx, sy) {
    const hills = (state.elevation && state.elevation.hills) || [];
    if (!hills.length) return null;
    const p = screenToWorld(sx, sy);
    let best = null, bestD = Infinity;
    for (let i = 0; i < hills.length; i++) {
      const h = hills[i];
      const ref = { kind: 'hill', index: i };
      if (!refEditable(ref, h)) continue;
      const d = Math.hypot(p.x - (h.x || 0), p.z - (h.z || 0));
      const r = Math.max(10, Number(h.r) || 25);
      if (d <= r && d < bestD) { bestD = d; best = ref; }
    }
    return best;
  }

  function hitRoadVertex(sx, sy) {
    const radius = 7;
    let best = null, bestD = radius;
    state.roads.forEach(function (road, ri) {
      if (!refEditable({ kind: 'road', index: ri }, road)) return;
      (road.points || []).forEach(function (p, pi) {
        if (CC.EditorOutliner && !outlinerVisibleKey('road:' + ri)) return;
        const s = worldToScreen(p[0], p[1]);
        const d = Math.hypot(s.x - sx, s.y - sy);
        if (d < bestD) { bestD = d; best = { kind: 'road', index: ri, vertex: pi }; }
      });
    });
    return best;
  }

  function hitRoadHandle(sx, sy) {
    if (!CC.EditorRoads) return null;
    const refs = getSelectedRoadRefs();
    let best = null, bestD = 9;
    refs.forEach(function (ref) {
      const road = state.roads[ref.index];
      if (!road || !refEditable(ref, road)) return;
      const handles = CC.EditorRoads.handlesFor(road, ref.vertex);
      handles.forEach(function (h) {
        const s = worldToScreen(h.x, h.z);
        if (h.type === 'width' && road.points && road.points[h.vertex]) {
          const vs = worldToScreen(road.points[h.vertex][0], road.points[h.vertex][1]);
          // At low zoom, width handles sit on top of vertices; let vertex dragging win.
          if (Math.hypot(vs.x - s.x, vs.y - s.y) < 5) return;
        }
        const d = Math.hypot(s.x - sx, s.y - sy);
        if (d < bestD) {
          bestD = d;
          best = { ref: ref, handle: h, roadIndex: ref.index };
        }
      });
    });
    return best;
  }

  function hitMissionWaypoint(sx, sy) {
    let best = null, bestD = 10;
    state.missions.forEach(function (m, mi) {
      (m.actions || []).forEach(function (wp, wi) {
        const ref = { kind: 'mission', mission: mi, index: wi };
        if (!refEditable(ref, wp)) return;
        const s = worldToScreen(missionNumber(wp.x, 0), missionNumber(wp.z, 0));
        const d = Math.hypot(s.x - sx, s.y - sy);
        if (d < bestD) { bestD = d; best = ref; }
      });
    });
    return best;
  }

  function hitRoadSegment(sx, sy) {
    const p = screenToWorld(sx, sy);
    let best = null, bestD = Infinity;
    state.roads.forEach(function (road, ri) {
      const ref = { kind: 'road', index: ri };
      if (!refEditable(ref, road)) return;
      let samples = null;
      if (CC.EditorRoads) {
        CC.EditorRoads.ensureRoad(road);
        samples = CC.EditorRoads.sampleRoad(road, { step: 4 });
      }
      const segs = samples && samples.length > 1
        ? samples.slice(0, -1).map(function (s, i) {
          return { a: [s.x, s.z], b: [samples[i + 1].x, samples[i + 1].z], i: i, w: s.w };
        })
        : roadSegments(road).map(function (seg) { return { a: seg.a, b: seg.b, i: seg.i, w: road.width || 10 }; });
      segs.forEach(function (seg) {
        const r = CC.util.distanceToSegment(p.x, p.z, seg.a[0], seg.a[1], seg.b[0], seg.b[1]);
        const tol = (seg.w || road.width || 10) * 0.5 + 5 / state.view.scale;
        if (r.dist <= tol && r.dist < bestD) {
          bestD = r.dist;
          best = { kind: 'road', index: ri, seg: seg.i, t: r.t };
        }
      });
    });
    return best;
  }

  function hitTerrain(sx, sy, altInside) {
    const p = screenToWorld(sx, sy);
    const areas = state.terrainAreas || [];
    if (!areas.length) return null;
    if (CC.EditorLayers && !CC.EditorLayers.isVisible(state, 'terrain')) return null;
    const order = CC.EditorTerrain ? CC.EditorTerrain.sortedAreaIndices(state)
      : areas.map(function (_, i) { return i; });
    const edgeTolWorld = 8 / Math.max(0.05, state.view.scale);
    for (let k = order.length - 1; k >= 0; k--) {
      const i = order[k];
      const a = areas[i];
      if (!a || !Array.isArray(a.points) || a.points.length < 3) continue;
      const ref = { kind: 'terrain', index: i };
      if (!refEditable(ref, a)) continue;
      if (altInside) {
        if (pointInPolyXZ(p.x, p.z, a.points)) return ref;
        continue;
      }
      // Select terrain polygons by their outline so empty-space marquee works.
      const sd = CC.EditorTerrain ? CC.EditorTerrain.signDistance(p.x, p.z, a.points)
        : (pointInPolyXZ(p.x, p.z, a.points) ? 1 : -1);
      if (Math.abs(sd) <= edgeTolWorld) return ref;
      if (!CC.EditorTerrain && sd > 0) return ref;
    }
    return null;
  }

  function hitValidationIssue(sx, sy) {
    if (!state.showValidationOverlay || !state.validationIssues.length) return null;
    for (let i = state.validationIssues.length - 1; i >= 0; i--) {
      const issue = state.validationIssues[i];
      if (!Number.isFinite(issue.x) || !Number.isFinite(issue.z)) continue;
      const s = worldToScreen(issue.x, issue.z);
      const r = Math.max(12, Math.min(90, (issue.radius || 12) * state.view.scale));
      if (Math.hypot(s.x - sx, s.y - sy) <= r) return issue;
    }
    return null;
  }

  /* ---------- history ---------- */
  function snapshot() {
    return {
      world: clone(state.world), newMap: state.newMap,
      standaloneGame: state.standaloneGame, gameName: state.gameName,
      mapName: state.mapName,
      roads: clone(state.roads), buildings: clone(state.buildings),
      landmarks: clone(state.landmarks), challenges: clone(state.challenges),
      assets: clone(state.assets), trailerShots: clone(state.trailerShots),
      terrainAreas: clone(state.terrainAreas || []),
      missions: clone(state.missions),
      elevation: clone(state.elevation),
      terrainStack: clone(state.terrainStack || []),
      mergeGroups: clone(state.mergeGroups || []),
      prefabs: clone(state.prefabs || []),
      prefabInstances: clone(state.prefabInstances || []),
      biomeStrokes: clone(state.biomeStrokes || []),
      biomeMaskPng: (state.biomeMask && state.biomeMask.revision && !(state.biomeStrokes && state.biomeStrokes.length) && CC.EditorTerrain)
        ? CC.EditorTerrain.biomeMaskPngDataUrl(state) : null
    };
  }

  function restore(s) {
    if (!s) return;
    if (s.world) state.world = clone(s.world);
    state.newMap = !!s.newMap;
    state.standaloneGame = !!s.standaloneGame;
    state.gameName = s.gameName || '';
    state.mapName = s.mapName || state.mapName;
    buildTerrain();
    state.roads = clone(s.roads || []);
    state.buildings = clone(s.buildings || []);
    state.landmarks = clone(s.landmarks || []);
    state.challenges = clone(s.challenges || []);
    state.assets = clone(s.assets || []);
    state.trailerShots = clone(s.trailerShots || []);
    state.terrainAreas = clone(s.terrainAreas || []);
    state.missions = clone(s.missions || []);
    state.missions.forEach(normalizeMission);
    state.missionEditIndex = state.missions.length ? Math.min(
      Math.max(0, state.missionEditIndex), state.missions.length - 1) : -1;
    state.elevation = clone(s.elevation || { hills: [], points: [], grid: null });
    state.terrainStack = clone(s.terrainStack || ['water', 'beach', 'grass', 'dirt', 'rock', 'roads']);
    state.mergeGroups = clone(s.mergeGroups || []);
    state.prefabs = clone(s.prefabs || []);
    state.prefabInstances = clone(s.prefabInstances || []);
    state.biomeStrokes = clone(s.biomeStrokes || []);
    state.biomeMask = null;
    state.biomeMaskPngMeta = s.biomeMaskPng || null;
    if (s.editorLayers) {
      state.editorLayers = clone(s.editorLayers);
      if (CC.EditorLayers) { CC.EditorLayers.ensure(state); CC.EditorLayers.syncLegacy(state); }
    }
    if (CC.EditorRoads) state.roads.forEach(function (r) { CC.EditorRoads.ensureRoad(r); });
    if (CC.EditorTerrain) {
      state.terrainAreas.forEach(function (a) { CC.EditorTerrain.normalizeArea(a, state); });
      if (state.biomeStrokes.length) {
        state.biomeStrokes.forEach(function (st) {
          CC.EditorTerrain.stampBiome(state, st.x, st.z, st.biome, st.r, st.opacity, st.softness, st.curve, { record: false });
        });
      } else if (state.biomeMaskPngMeta) {
        CC.EditorTerrain.loadBiomeMaskDataUrl(state, state.biomeMaskPngMeta);
      }
    }
    ensureModules();
    if (state.prefabs && state.activePrefabId &&
        !state.prefabs.some(function (p) { return p.id === state.activePrefabId; })) {
      state.activePrefabId = null;
    }
    if (state.prefabs && state.editingPrefabId &&
        !state.prefabs.some(function (p) { return p.id === state.editingPrefabId; })) {
      state.editingPrefabId = null;
    }
    clearSelectionRefs();
    state.outlinerHidden = [];
    state.isolatedKeys = [];
    state.validationIssues = [];
    state.selectedValidationIssueId = null;
    state.magicSelection = null;
    state.draft = null;
    state.drag = null;
    state.probeDirty = true;
    state.dataRevision = (state.dataRevision || 0) + 1;
    $('draftHint').hidden = true;
    updateSelectionForm();
    renderMissionList();
    renderMissionWaypointList();
    renderShotList();
    if (CC.EditorHistory) CC.EditorHistory.render(editorCtx);
    if (CC.EditorOutliner) CC.EditorOutliner.render(editorCtx);
    if (CC.EditorPrefabs) CC.EditorPrefabs.renderList(editorCtx);
    if (CC.EditorValidation) CC.EditorValidation.renderPanel(editorCtx);
    if (CC.EditorLayers) CC.EditorLayers.renderPanel(editorCtx);
    renderTerrainPanels();
    syncPerfUI();
    updateHistoryButtons();
    updateApplyButton();
    render();
  }

  function pushUndo(label) {
    const name = label || 'Edit';
    state.undo.push({ label: name, snap: snapshot() });
    if (state.undo.length > 100) state.undo.shift();
    state.redo.length = 0;
    state.probeDirty = true;
    state.dataRevision = (state.dataRevision || 0) + 1;
    updateHistoryButtons();
    if (CC.EditorHistory) CC.EditorHistory.render(editorCtx);
  }

  function undo() {
    if (!state.undo.length) return;
    const item = state.undo.pop();
    state.redo.push({ label: item.label, snap: snapshot() });
    restore(item.snap);
    updateHistoryButtons();
    if (CC.EditorHistory) CC.EditorHistory.render(editorCtx);
    setMessage('Undo: ' + (item.label || 'Edit') + '.');
  }

  function redo() {
    if (!state.redo.length) return;
    const item = state.redo.pop();
    state.undo.push({ label: item.label, snap: snapshot() });
    restore(item.snap);
    updateHistoryButtons();
    if (CC.EditorHistory) CC.EditorHistory.render(editorCtx);
    setMessage('Redo: ' + (item.label || 'Edit') + '.');
  }

  function getHistoryTimeline() {
    const nodes = [];
    const undo = state.undo || [];
    const redo = state.redo || [];
    if (!undo.length) {
      nodes.push({ target: 0, label: 'Initial State', sub: 'current', current: true, future: false });
    } else {
      nodes.push({ target: 0, label: 'Initial State', sub: 'start', current: false, future: false });
      for (let k = 1; k < undo.length; k++) {
        nodes.push({
          target: k, label: undo[k - 1].label || 'Edit',
          sub: 'step ' + k, current: false, future: false
        });
      }
      nodes.push({
        target: undo.length, label: undo[undo.length - 1].label || 'Edit',
        sub: 'current', current: true, future: false
      });
    }
    for (let k = 1; k <= redo.length; k++) {
      const item = redo[redo.length - k];
      nodes.push({
        target: undo.length + k, label: item.label || 'Edit',
        sub: 'redo', current: false, future: true
      });
    }
    return { nodes: nodes, current: undo.length };
  }

  function jumpHistory(target) {
    const t = Math.max(0, Math.floor(Number(target)));
    let guard = 0;
    while (state.undo.length > t && guard++ < 500) {
      const item = state.undo.pop();
      state.redo.push({ label: item.label, snap: snapshot() });
      restore(item.snap);
    }
    while (state.undo.length < t && state.redo.length && guard++ < 500) {
      const item = state.redo.pop();
      state.undo.push({ label: item.label, snap: snapshot() });
      restore(item.snap);
    }
    updateHistoryButtons();
    if (CC.EditorHistory) CC.EditorHistory.render(editorCtx);
    setMessage('History jumped to step ' + state.undo.length + '.');
  }

  function updateHistoryButtons() {
    $('undoBtn').disabled = state.undo.length === 0;
    $('redoBtn').disabled = state.redo.length === 0;
    const hu = $('historyUndoBtn'); if (hu) hu.disabled = state.undo.length === 0;
    const hr = $('historyRedoBtn'); if (hr) hr.disabled = state.redo.length === 0;
  }

  /* ---------- selection inspector ---------- */
  function updateSelectionForm() {
    const refs = getSelectionRefs();
    const obj = getSelectedObject();
    if (!obj) {
      $('selectionEmpty').hidden = false;
      $('selectionEmpty').textContent = state.selection && state.selection.kind === 'mission'
        ? 'Mission waypoint selected — drag to move, Delete to remove, or edit it in the INAV MISSIONS panel.'
        : 'Nothing selected.';
      $('selectionForm').hidden = true;
      $('multiTools').hidden = true;
      $('selModelRow').hidden = true;
      $('selTextureRow').hidden = true;
      $('selScaleRow').hidden = true;
      if (CC.EditorInspector) CC.EditorInspector.render(editorCtx);
      return;
    }
    $('selectionEmpty').textContent = 'Nothing selected.';
    $('selectionEmpty').hidden = true;
    $('selectionForm').hidden = false;
    $('multiTools').hidden = false;
    const s = state.selection;
    const isRoad = s.kind === 'road';
    const isHill = s.kind === 'hill';
    const isTerrain = s.kind === 'terrain';
    const isMission = s.kind === 'mission';
    const isModel = !isRoad && !isHill && !isTerrain && !isMission &&
      (obj.type === 'model' || obj.type === 'glb' || obj.type === 'gltf');
    $('selModelRow').hidden = !isModel;
    $('selTextureRow').hidden = !isModel;
    $('selScaleRow').hidden = !isModel && obj.type !== 'tree';
    if (isModel) {
      fillModelSelect($('selModel'), obj.model || obj.modelKey || obj.key);
      fillTextureSelect($('selTexture'), obj.texture || '');
      $('selScale').value = Number(obj.scale) || 1;
    } else if (obj.type === 'tree') {
      $('selScale').value = Number(obj.scale) || 1;
    }
    $('selType').value = isRoad ? (obj.type || 'road')
      : isHill ? 'hill'
        : isTerrain ? ('terrain · ' + (obj.type || 'land'))
          : isMission ? ('mission · ' + (obj.action || 'WAYPOINT'))
            : (obj.type || s.kind);
    $('selName').value = obj.name || (isHill ? 'Hill' : '');
    if (isRoad && s.vertex != null) {
      const p = obj.points[s.vertex];
      $('selX').value = p ? p[0].toFixed(1) : 0;
      $('selZ').value = p ? p[1].toFixed(1) : 0;
    } else if (isTerrain) {
      let mx = 0, mz = 0;
      (obj.points || []).forEach(function (p) { mx += p[0]; mz += p[1]; });
      const n = (obj.points || []).length || 1;
      $('selX').value = (mx / n).toFixed(1);
      $('selZ').value = (mz / n).toFixed(1);
    } else {
      $('selX').value = Number(obj.x || 0).toFixed(1);
      $('selZ').value = Number(obj.z || 0).toFixed(1);
    }
    if (isHill) $('selW').value = Number(obj.r || 0);
    else if (isRoad && s.vertex != null && obj.pointWidths && obj.pointWidths[s.vertex] != null) $('selW').value = Number(obj.pointWidths[s.vertex]);
    else if (isRoad) $('selW').value = Number(obj.width || 0);
    else $('selW').value = isTerrain || isMission ? '' : Number(obj.w || 0);
    $('selL').value = isTerrain || isMission ? '' : Number(obj.l || 0);
    $('selRot').value = isTerrain || isMission ? '' : Number(obj.rot || 0).toFixed(2);
    $('selH').value = isHill ? Number(obj.h || 0) : (isTerrain || isMission ? '' : Number(obj.h || 0));
    $('selColor').value = obj.color != null ? String(obj.color) : '';
    $('selDesc').value = obj.description || '';
    if (CC.EditorInspector) CC.EditorInspector.render(editorCtx);
  }

  function parseColor(v) {
    const s = String(v || '').trim();
    if (!s) return null;
    if (s.charAt(0) === '#') return parseInt(s.slice(1), 16);
    const n = Number(s);
    return isFinite(n) ? n : s;
  }

  function applySelection(applyAll) {
    const refs = getSelectionRefs().filter(function (ref) { return getObjectByRef(ref); });
    const obj = getSelectedObject();
    if (!obj || !refs.length) return;
    const typed = CC.EditorInspector ? CC.EditorInspector.read(editorCtx) : {};
    if (applyAll && refs.length > 1) {
      pushUndo('Apply Properties to ' + refs.length + ' Selected');
      let changed = CC.EditorInspector ? CC.EditorInspector.applyToAll(editorCtx, typed) : 0;
      const rotVal = $('selRot').value !== '' ? Number($('selRot').value) : null;
      const scaleVal = $('selScale').value !== '' ? Math.max(0.05, Number($('selScale').value) || 1) : null;
      const colorVal = parseColor($('selColor').value);
      const descVal = $('selDesc').value;
      const modelVal = $('selModel') && !$('selModelRow').hidden ? $('selModel').value : null;
      const texVal = $('selTexture') && !$('selTextureRow').hidden ? $('selTexture').value : null;
      refs.forEach(function (ref) {
        const o = getObjectByRef(ref);
        if (!o) return;
        if (ref.kind === 'terrain' || ref.kind === 'mission') return;
        if (rotVal != null && Number.isFinite(rotVal) && ref.kind !== 'hill') {
          o.rot = CC.EditorSnapping ? CC.EditorSnapping.snapAngle(state, rotVal) : rotVal;
          changed++;
        }
        if (scaleVal != null && (o.type === 'model' || o.type === 'glb' || o.type === 'gltf' || o.type === 'tree')) {
          o.scale = scaleVal;
          const fp = modelFootprint(o);
          if (fp) { o.w = fp.w; o.l = fp.l; o.h = fp.h; }
          changed++;
        }
        if (colorVal != null && ref.kind !== 'road' && ref.kind !== 'hill') { o.color = colorVal; changed++; }
        if (descVal !== '' || ref.kind === 'asset' || ref.kind === 'building' || ref.kind === 'landmark') o.description = descVal;
        if (modelVal && (o.type === 'model' || o.type === 'glb' || o.type === 'gltf')) {
          o.model = modelVal;
          const fp = modelFootprint(o);
          if (fp) { o.w = fp.w; o.l = fp.l; o.h = fp.h; }
          if (texVal) o.texture = texVal; else delete o.texture;
          changed++;
        }
      });
      ensureModules();
      afterChange();
      setMessage('Applied inspector properties to ' + refs.length + ' selected objects.');
      void changed;
      return;
    }
    pushUndo('Edit Selection');
    const s = state.selection;
    if (refs.length > 1) {
      // Primary-only update still keeps other selections.
    }
    if (s.kind === 'mission') {
      obj.x = Number($('selX').value) || 0;
      obj.z = Number($('selZ').value) || 0;
    } else if (s.kind === 'road') {
      if ($('selName').value) obj.name = $('selName').value;
      obj.description = $('selDesc').value;
      if (s.vertex != null && obj.points && obj.points[s.vertex]) {
        obj.points[s.vertex] = [Number($('selX').value) || 0, Number($('selZ').value) || 0];
        if ($('selW').value !== '') {
          if (!Array.isArray(obj.pointWidths)) obj.pointWidths = obj.points.map(function () { return obj.width || 12; });
          obj.pointWidths[s.vertex] = Math.max(1, Number($('selW').value) || 12);
        }
      } else {
        obj.width = Math.max(2, Number($('selW').value) || 10);
      }
      if (CC.EditorInspector) CC.EditorInspector.applyTyped(editorCtx, s, obj, typed);
    } else if (s.kind === 'hill') {
      obj.x = Number($('selX').value) || 0;
      obj.z = Number($('selZ').value) || 0;
      if ($('selW').value !== '') obj.r = Math.max(5, Number($('selW').value) || 25);
      if ($('selH').value !== '') obj.h = Number($('selH').value) || 0;
      if (CC.EditorInspector) CC.EditorInspector.applyTyped(editorCtx, s, obj, typed);
    } else if (s.kind === 'terrain') {
      if (CC.EditorInspector) CC.EditorInspector.applyTyped(editorCtx, s, obj, typed);
    } else {
      if ($('selName').value) obj.name = $('selName').value;
      obj.description = $('selDesc').value;
      obj.x = Number($('selX').value) || 0;
      obj.z = Number($('selZ').value) || 0;
      if ($('selW').value !== '') obj.w = Number($('selW').value);
      if ($('selL').value !== '') obj.l = Number($('selL').value);
      if ($('selRot').value !== '') {
        const rv = Number($('selRot').value) || 0;
        obj.rot = CC.EditorSnapping ? CC.EditorSnapping.snapAngle(state, rv) : rv;
      }
      if ($('selH').value !== '') obj.h = Number($('selH').value);
      const c = parseColor($('selColor').value);
      if (c != null) obj.color = c;
      if (obj.type === 'model' || obj.type === 'glb' || obj.type === 'gltf' || obj.type === 'tree') {
        if (!$('selScaleRow').hidden && $('selScale').value !== '') {
          obj.scale = Math.max(0.05, Number($('selScale').value) || 1);
        }
        if (obj.type !== 'tree') {
          if ($('selModel').value) obj.model = $('selModel').value || obj.model || obj.key;
          const texture = $('selTexture') ? $('selTexture').value : '';
          if (texture) obj.texture = texture;
          else delete obj.texture;
        }
        const fp = modelFootprint(obj);
        if (fp) {
          obj.w = fp.w;
          obj.l = fp.l;
          obj.h = fp.h;
        }
      }
      if (CC.EditorInspector) CC.EditorInspector.applyTyped(editorCtx, s, obj, typed);
      seatOnTerrain(obj, obj.x, obj.z, false);
    }
    ensureModules();
    afterChange();
    setMessage('Selection updated.');
  }

  function deleteSelection() {
    const refs = getSelectionRefs().filter(function (ref) {
      const obj = getObjectByRef(ref);
      return obj && refEditable(ref, obj);
    });
    if (!refs.length) {
      if (getSelectionRefs().length) setMessage('Selection is on a locked or hidden layer.');
      return;
    }
    const count = refs.length;
    pushUndo(count > 1 ? 'Delete ' + count + ' Objects' : 'Delete ' + (refs[0].kind === 'terrain' ? 'Terrain Polygon' : refs[0].kind));
    const removes = {
      mission: {}, hill: [], road: [], terrain: [], asset: [], building: [], landmark: []
    };
    refs.forEach(function (ref) {
      if (ref.kind === 'mission') {
        if (!removes.mission[ref.mission]) removes.mission[ref.mission] = [];
        removes.mission[ref.mission].push(ref.index);
      } else if (ref.kind === 'road') {
        removes.road.push(ref.index);
      } else if (refs && ref.kind && removes[ref.kind]) {
        removes[ref.kind].push(ref.index);
      }
    });
    Object.keys(removes.mission).forEach(function (mi) {
      const m = state.missions[Number(mi)];
      if (!m || !Array.isArray(m.actions)) return;
      removes.mission[mi].sort(function (a, b) { return b - a; }).forEach(function (idx) { m.actions.splice(idx, 1); });
    });
    function removeFrom(arr, indices) {
      if (!Array.isArray(arr) || !indices.length) return;
      Array.from(new Set(indices)).sort(function (a, b) { return b - a; }).forEach(function (idx) {
        if (idx >= 0 && idx < arr.length) arr.splice(idx, 1);
      });
    }
    removeFrom((state.elevation && state.elevation.hills) || [], removes.hill);
    removeFrom(state.roads, removes.road);
    removeFrom(state.terrainAreas, removes.terrain);
    removeFrom(state.assets, removes.asset);
    removeFrom(state.buildings, removes.building);
    removeFrom(state.landmarks, removes.landmark);
    // Drop prefab instance anchors that no longer own any items.
    const used = {};
    function mark(arr) {
      (arr || []).forEach(function (o) { if (o && o.prefabInstanceId) used[o.prefabInstanceId] = true; });
    }
    mark(state.assets); mark(state.buildings); mark(state.landmarks); mark(state.roads);
    mark(state.elevation && state.elevation.hills);
    (state.missions || []).forEach(function (m) { mark(m && m.actions); });
    state.prefabInstances = (state.prefabInstances || []).filter(function (inst) { return used[inst.id]; });
    clearSelectionRefs();
    probeDirty();
    ensureModules();
    afterChange();
    setMessage(count > 1 ? 'Deleted ' + count + ' objects.' : 'Deleted.');
  }

  /* ---------- terrain / magic select ---------- */
  function terrainColor(type) {
    return type === 'water' ? '#2f8fd8'
      : type === 'beach' ? '#e7d59a'
      : type === 'sand' ? '#e0cf96'
      : type === 'wetsand' ? '#b9a06e'
      : type === 'grass' ? '#6fb06a'
      : type === 'dirt' ? '#8a6b4a'
      : type === 'rock' ? '#8b8f96'
      : type === 'roads' ? '#5a5a60'
      : '#b7a98a'; // land
  }

  function finishTerrain() {
    const d = state.draft;
    if (!d || d.kind !== 'terrain' || !Array.isArray(d.points) || d.points.length < 3) {
      state.draft = null;
      $('draftHint').hidden = true;
      render();
      return;
    }
    pushUndo('Add Terrain Polygon');
    const type = d.type || 'land';
    const area = {
      id: 'terrain_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      type: type,
      points: clone(d.points),
      stackLayer: CC.EditorTerrain ? (type === 'grass' ? 'grass' : type === 'beach' || type === 'sand' ? 'beach' : type === 'water' ? 'water' : type === 'dirt' ? 'dirt' : 'grass') : 'grass',
      edgeFalloff: 0,
      falloffCurve: 'smoothstep',
      elevation: 0
    };
    if (CC.EditorTerrain && CC.EditorTerrain.normalizeArea) CC.EditorTerrain.normalizeArea(area, state);
    state.terrainAreas.push(area);
    state.draft = null;
    $('draftHint').hidden = true;
    probeDirty();
    ensureModules();
    afterChange();
    setMessage('Terrain area added: ' + area.type + '. Adjust edge falloff / elevation in the Inspector.');
  }

  function clearMagicSelection() {
    state.magicSelection = null;
    render();
  }

  function pointInPolyXZ(x, z, pts) {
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

  function mergeSimilarTerrainAreas() {
    const IM = CC.ImageMap;
    if (!IM || !IM.W || !IM.H) {
      setMessage('Merge unavailable: map image not loaded.');
      return;
    }
    const areas = Array.isArray(state.terrainAreas) ? state.terrainAreas : [];
    if (areas.length < 2) {
      setMessage('No similar terrain polygons to merge.');
      return;
    }
    const W = IM.W, H = IM.H;
    const b = bounds();
    const types = [];
    const byType = new Map();
    for (let i = 0; i < areas.length; i++) {
      const a = areas[i];
      const t = (a && a.type) || 'land';
      if (!byType.has(t)) { byType.set(t, []); types.push(t); }
      byType.get(t).push(a);
    }

    let mergedGroups = 0;
    const out = [];
    const newGroups = [];
    for (let ti = 0; ti < types.length; ti++) {
      const type = types[ti];
      const group = byType.get(type) || [];
      if (group.length < 2) {
        for (let k = 0; k < group.length; k++) out.push(group[k]);
        continue;
      }
      mergedGroups++;
      const groupId = 'merge_' + Date.now().toString(36) + '_' + ti + '_' + Math.random().toString(36).slice(2, 5);
      const sourceClones = clone(group);
      const createdIds = [];
      const mask = new Uint8Array(W * H);
      let minY = H, maxY = -1, minX = W, maxX = -1;
      for (let gi = 0; gi < group.length; gi++) {
        const pts = group[gi] && group[gi].points;
        if (!Array.isArray(pts) || pts.length < 3) continue;
        // bbox in pixel space
        let pminX = Infinity, pmaxX = -Infinity, pminZ = Infinity, pmaxZ = -Infinity;
        for (let p = 0; p < pts.length; p++) {
          const px = pts[p][0], pz = pts[p][1];
          if (px < pminX) pminX = px; if (px > pmaxX) pmaxX = px;
          if (pz < pminZ) pminZ = pz; if (pz > pmaxZ) pmaxZ = pz;
        }
        const ix0 = Math.max(0, Math.floor((pminX - b.minX) / (b.maxX - b.minX) * W) - 1);
        const ix1 = Math.min(W - 1, Math.ceil((pmaxX - b.minX) / (b.maxX - b.minX) * W) + 1);
        const iy0 = Math.max(0, Math.floor((pminZ - b.minZ) / (b.maxZ - b.minZ) * H) - 1);
        const iy1 = Math.min(H - 1, Math.ceil((pmaxZ - b.minZ) / (b.maxZ - b.minZ) * H) + 1);
        if (ix0 < minX) minX = ix0; if (ix1 > maxX) maxX = ix1;
        if (iy0 < minY) minY = iy0; if (iy1 > maxY) maxY = iy1;
        for (let y = iy0; y <= iy1; y++) {
          const wz = b.minZ + (y + 0.5) / H * (b.maxZ - b.minZ);
          for (let x = ix0; x <= ix1; x++) {
            const idx = y * W + x;
            if (mask[idx]) continue;
            const wx = b.minX + (x + 0.5) / W * (b.maxX - b.minX);
            if (pointInPolyXZ(wx, wz, pts)) mask[idx] = 1;
          }
        }
      }
      if (maxY < minY) continue;

      // Extract contours from mask.
      const segments = [];
      function isOn(x, y) { return x >= 0 && y >= 0 && x < W && y < H && mask[y * W + x] === 1; }
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          if (!isOn(x, y)) continue;
          if (!isOn(x, y - 1)) segments.push([x, y, x + 1, y]);         // top
          if (!isOn(x + 1, y)) segments.push([x + 1, y, x + 1, y + 1]); // right
          if (!isOn(x, y + 1)) segments.push([x + 1, y + 1, x, y + 1]); // bottom
          if (!isOn(x - 1, y)) segments.push([x, y + 1, x, y]);         // left
        }
      }
      const contours = stitchSegments(segments, { all: true });
      if (!contours.length) {
        // fallback: keep originals
        for (let k = 0; k < group.length; k++) out.push(group[k]);
        continue;
      }
      const falloff = group.length ? Math.max.apply(null, group.map(function (g) { return Number(g.edgeFalloff) || 0; })) : 0;
      const firstCurve = group.length && group[0].falloffCurve ? group[0].falloffCurve : 'smoothstep';
      for (let ci = 0; ci < contours.length; ci++) {
        const contour = contours[ci];
        if (!contour || contour.length < 3) continue;
        const worldPts = contour.map(function (pt) {
          const wp = imagePxToWorld(pt[0], pt[1]);
          return [wp.x, wp.z];
        });
        const simplified = simplifyContour(worldPts, 0.8);
        if (simplified.length < 3) continue;
        const id = 'terrain_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7) + '_' + ci;
        createdIds.push(id);
        out.push({
          id: id,
          type: type,
          points: simplified,
          stackLayer: group[0].stackLayer || (CC.EditorTerrain ? undefined : 'grass'),
          edgeFalloff: falloff,
          falloffCurve: firstCurve,
          elevation: Number(group[0].elevation) || 0,
          mergedGroupId: groupId
        });
      }
      if (createdIds.length) {
        newGroups.push({
          id: groupId, type: type,
          sources: sourceClones, createdIds: createdIds,
          time: Date.now()
        });
      }
    }

    if (!mergedGroups) {
      setMessage('No similar terrain polygons to merge (none share the same type).');
      return;
    }
    pushUndo('Merge Terrain Polygons');
    state.terrainAreas = out;
    state.terrainAreas.forEach(function (a) { if (CC.EditorTerrain) CC.EditorTerrain.normalizeArea(a, state); });
    state.mergeGroups = (state.mergeGroups || []).concat(newGroups);
    probeDirty();
    ensureModules();
    afterChange();
    setMessage('Merged similar terrain polygons by type. Result: ' + out.length + ' polygon(s). Use Inspector → Revert Merge to restore sources.');
  }

  function revertMergeGroup(groupId) {
    const groups = state.mergeGroups || [];
    const gi = groups.findIndex(function (g) { return g.id === groupId; });
    if (gi < 0) { setMessage('Merge snapshot not found.'); return; }
    const group = groups[gi];
    pushUndo('Revert Merge');
    const areas = state.terrainAreas || [];
    let insertAt = -1;
    for (let i = areas.length - 1; i >= 0; i--) {
      if (areas[i] && areas[i].mergedGroupId === groupId) {
        insertAt = Math.max(insertAt, i);
      }
    }
    const remaining = areas.filter(function (a) { return !(a && a.mergedGroupId === groupId); });
    const restored = clone(group.sources || []);
    restored.forEach(function (a) { if (CC.EditorTerrain) CC.EditorTerrain.normalizeArea(a, state); });
    const at = insertAt >= 0 ? Math.min(remaining.length, insertAt) : remaining.length;
    remaining.splice.apply(remaining, [at, 0].concat(restored));
    state.terrainAreas = remaining;
    state.mergeGroups = groups.filter(function (g) { return g.id !== groupId; });
    clearSelectionRefs();
    probeDirty();
    ensureModules();
    afterChange();
    setMessage('Reverted merge: restored ' + restored.length + ' source polygon(s).');
  }

  function renderTerrainPanels() {
    const stackHost = $('terrainStackList');
    if (stackHost) {
      stackHost.textContent = '';
      const stack = state.terrainStack || ['water', 'beach', 'grass', 'dirt', 'rock', 'roads'];
      const colors = { water: '#2f8fd8', beach: '#e7d59a', grass: '#6fb06a', dirt: '#8a6b4a', rock: '#8b8f96', roads: '#5a5a60' };
      stack.forEach(function (layer, i) {
        const row = document.createElement('div');
        row.className = 'stackRow';
        const sw = document.createElement('span');
        sw.className = 'swatch'; sw.style.background = colors[layer] || '#888';
        const name = document.createElement('span');
        name.className = 'stackName';
        const label = (CC.EditorTerrain && CC.EditorTerrain.STACK_LABELS[layer]) || layer;
        const count = (state.terrainAreas || []).filter(function (a) {
          const l = a.stackLayer || (a.type === 'water' ? 'water' : (a.type === 'beach' || a.type === 'sand') ? 'beach' : 'grass');
          return l === layer;
        }).length;
        name.textContent = (i + 1) + '. ' + label + ' (' + count + ')';
        const up = document.createElement('button');
        up.type = 'button'; up.textContent = '▲'; up.title = 'Move layer up';
        up.disabled = i === 0;
        up.addEventListener('click', function () {
          const next = stack.slice();
          const tmp = next[i - 1]; next[i - 1] = next[i]; next[i] = tmp;
          state.terrainStack = next;
          if (CC.EditorTerrain) CC.EditorTerrain.setStackOrder(state, next);
          probeDirty(); afterChange();
        });
        const down = document.createElement('button');
        down.type = 'button'; down.textContent = '▼'; down.title = 'Move layer down';
        down.disabled = i === stack.length - 1;
        down.addEventListener('click', function () {
          const next = stack.slice();
          const tmp = next[i + 1]; next[i + 1] = next[i]; next[i] = tmp;
          state.terrainStack = next;
          if (CC.EditorTerrain) CC.EditorTerrain.setStackOrder(state, next);
          probeDirty(); afterChange();
        });
        row.appendChild(sw); row.appendChild(name); row.appendChild(up); row.appendChild(down);
        stackHost.appendChild(row);
      });
    }
    const mergeHost = $('mergeGroupList');
    if (mergeHost) {
      mergeHost.textContent = '';
      const groups = state.mergeGroups || [];
      if (!groups.length) {
        const empty = document.createElement('div');
        empty.className = 'empty';
        empty.textContent = 'No merged polygons yet.';
        mergeHost.appendChild(empty);
      } else {
        groups.forEach(function (g) {
          const row = document.createElement('div');
          row.className = 'mergeRow';
          const label = document.createElement('span');
          label.textContent = (g.type || 'land') + ' · ' + (g.sources ? g.sources.length : 0) + ' source polygons';
          const btn = document.createElement('button');
          btn.type = 'button'; btn.textContent = '↩ Revert Merge';
          btn.addEventListener('click', function () { revertMergeGroup(g.id); });
          row.appendChild(label); row.appendChild(btn);
          mergeHost.appendChild(row);
        });
      }
    }
    const bakeEl = $('bakeElevationOnExport');
    if (bakeEl) bakeEl.checked = !!state.bakeElevationOnExport;
  }

  function worldToImagePx(wx, wz) {
    const IM = CC.ImageMap;
    const W = (IM && IM.W) || 0, H = (IM && IM.H) || 0;
    const b = bounds();
    if (!W || !H) return null;
    const x = Math.floor((wx - b.minX) / (b.maxX - b.minX) * W);
    const y = Math.floor((wz - b.minZ) / (b.maxZ - b.minZ) * H);
    if (x < 0 || y < 0 || x >= W || y >= H) return null;
    return { x: x, y: y, W: W, H: H };
  }

  function imagePxToWorld(ix, iy) {
    const IM = CC.ImageMap;
    const W = (IM && IM.W) || 0, H = (IM && IM.H) || 0;
    const b = bounds();
    return {
      x: b.minX + (ix + 0.5) / W * (b.maxX - b.minX),
      z: b.minZ + (iy + 0.5) / H * (b.maxZ - b.minZ)
    };
  }

  function getTerrainClassAtPixel(ix, iy) {
    const IM = CC.ImageMap;
    if (!IM || !IM.classes || !IM.W || !IM.H) return -1;
    if (ix < 0 || iy < 0 || ix >= IM.W || iy >= IM.H) return -1;
    return IM.classes[iy * IM.W + ix];
  }

  function magicSelectAt(wx, wz) {
    const IM = CC.ImageMap;
    if (!IM || !IM.classes || !IM.W || !IM.H) {
      setMessage('Magic select unavailable: map image not loaded.');
      return;
    }
    const p = worldToImagePx(wx, wz);
    if (!p) { setMessage('Click inside the map.'); return; }
    const W = p.W, H = p.H;
    const target = getTerrainClassAtPixel(p.x, p.y);
    if (target < 0) { setMessage('No terrain data at that point.'); return; }

    // Flood fill (4-connected) on class grid. Limit size to avoid hangs.
    const maxCells = 300000;
    const stack = [p.x, p.y];
    const visited = new Uint8Array(W * H);
    const mask = new Uint8Array(W * H);
    let count = 0;
    let minX = p.x, maxX = p.x, minY = p.y, maxY = p.y;
    while (stack.length) {
      const y = stack.pop();
      const x = stack.pop();
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const idx = y * W + x;
      if (visited[idx]) continue;
      visited[idx] = 1;
      if (IM.classes[idx] !== target) continue;
      mask[idx] = 1;
      count++;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (count > maxCells) { setMessage('Selection too large. Try a smaller area.'); return; }
      stack.push(x + 1, y);
      stack.push(x - 1, y);
      stack.push(x, y + 1);
      stack.push(x, y - 1);
    }
    if (!count) { setMessage('No area selected.'); return; }

    // Extract a simple boundary polyline by marching around mask edges.
    // Collect edge segments (cell edges) and stitch into contours.
    const segments = [];
    function isOn(x, y) { return x >= 0 && y >= 0 && x < W && y < H && mask[y * W + x] === 1; }
    // Scan for boundary edges; store as directed edges in image-pixel corner coords.
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (!isOn(x, y)) continue;
        if (!isOn(x, y - 1)) segments.push([x, y, x + 1, y]);         // top
        if (!isOn(x + 1, y)) segments.push([x + 1, y, x + 1, y + 1]); // right
        if (!isOn(x, y + 1)) segments.push([x + 1, y + 1, x, y + 1]); // bottom
        if (!isOn(x - 1, y)) segments.push([x, y + 1, x, y]);         // left
      }
    }
    // Stitch segments into a contour (simple greedy chaining).
    const contour = stitchSegments(segments);
    const worldPts = contour.map(function (pt) { return [imagePxToWorld(pt[0], pt[1]).x, imagePxToWorld(pt[0], pt[1]).z]; });
    // Simplify contour to keep it manageable.
    const simplified = simplifyContour(worldPts, 0.8);

    state.magicSelection = {
      mask: mask, W: W, H: H,
      minX: minX, maxX: maxX, minY: minY, maxY: maxY,
      targetClass: target,
      contour: simplified,
      count: count
    };
    setMessage('Magic selection: ' + count + ' px (' + simplified.length + ' pts). Press G=grass, W=water, B=beach, L=land, T=trees. Esc to clear.');
    render();
  }

  function stitchSegments(segments, options) {
    const opts = options || {};
    const allContours = !!opts.all;
    // Build map from start key to segments
    const map = new Map();
    function key(x, y) { return x + ',' + y; }
    for (let i = 0; i < segments.length; i++) {
      const s = segments[i];
      const k = key(s[0], s[1]);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(s);
    }
    const used = new Uint8Array(segments.length);
    // index segments for used tracking by identity is tricky; use object wrapper
    const items = segments.map(function (s, i) { return { s: s, i: i, used: false }; });
    const map2 = new Map();
    for (let i = 0; i < items.length; i++) {
      const k = key(items[i].s[0], items[i].s[1]);
      if (!map2.has(k)) map2.set(k, []);
      map2.get(k).push(items[i]);
    }
    // Find contours (largest only by default; all when requested).
    let best = [];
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
        const candidates = map2.get(nk) || [];
        let next = null;
        for (let j = 0; j < candidates.length; j++) {
          if (!candidates[j].used) { next = candidates[j]; break; }
        }
        cur = next;
      }
      if (contour.length > 2) {
        if (allContours) contours.push(contour);
        if (contour.length > best.length) best = contour;
      }
    }
    return allContours ? contours : best;
  }

  function simplifyContour(points, tolerance) {
    if (points.length <= 3) return points;
    // Ramer-Douglas-Peucker
    function perpDist(p, a, b) {
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const len2 = dx * dx + dz * dz;
      if (len2 === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
      let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / len2;
      t = Math.max(0, Math.min(1, t));
      return Math.hypot(p[0] - (a[0] + dx * t), p[1] - (a[1] + dz * t));
    }
    function rdp(pts) {
      if (pts.length <= 2) return pts;
      let maxD = 0, idx = 0;
      for (let i = 1; i < pts.length - 1; i++) {
        const d = perpDist(pts[i], pts[0], pts[pts.length - 1]);
        if (d > maxD) { maxD = d; idx = i; }
      }
      if (maxD > tolerance) {
        const left = rdp(pts.slice(0, idx + 1));
        const right = rdp(pts.slice(idx));
        return left.slice(0, -1).concat(right);
      }
      return [pts[0], pts[pts.length - 1]];
    }
    // For a closed contour, split in half to avoid bad closure simplification.
    if (points.length > 20) {
      const mid = Math.floor(points.length / 2);
      const a = rdp(points.slice(0, mid + 1));
      const b = rdp(points.slice(mid).concat([points[0]]));
      const out = a.slice(0, -1).concat(b.slice(0, -1));
      return out.length >= 3 ? out : points;
    }
    return rdp(points.concat([points[0]])).slice(0, -1);
  }

  function fillMagicSelection(type) {
    const sel = state.magicSelection;
    if (!sel) { setMessage('No magic selection. Double-click an area with the Magic tool first.'); return; }
    if (!type) return;
    pushUndo(type === 'trees' ? 'Magic Fill: Place Trees' : 'Magic Fill: ' + type);

    if (type === 'trees') {
      // Place trees scattered inside the selected mask.
      const IM = CC.ImageMap;
      const W = sel.W, H = sel.H;
      const step = 6; // pixel step
      let placed = 0;
      for (let y = sel.minY; y <= sel.maxY; y += step) {
        for (let x = sel.minX; x <= sel.maxX; x += step) {
          if (!sel.mask[y * W + x]) continue;
          // jitter
          const jx = ((x * 13 + y * 7) % 5) - 2;
          const jy = ((x * 3 + y * 17) % 5) - 2;
          const wxp = imagePxToWorld(x + jx, y + jy);
          state.assets.push({
            id: 'edit_' + Date.now() + '_' + placed,
            type: 'tree',
            name: 'Magic tree',
            description: '',
            x: wxp.x,
            z: wxp.z,
            scale: 0.8 + (((x * 11 + y * 5) % 7) / 10)
          });
          placed++;
          if (placed > 2000) break;
        }
        if (placed > 2000) break;
      }
      setMessage('Placed ' + placed + ' trees in selection.');
      state.magicSelection = null;
      probeDirty();
      ensureModules();
      afterChange();
      return;
    }

    // Terrain fill: create a terrain area from contour.
    const contour = sel.contour && sel.contour.length >= 3 ? clone(sel.contour) : null;
    if (!contour) {
      setMessage('Selection contour too small to fill.');
      return;
    }
    const area = {
      id: 'terrain_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      type: type,
      points: contour,
      edgeFalloff: 0,
      falloffCurve: 'smoothstep',
      elevation: 0
    };
    if (CC.EditorTerrain) CC.EditorTerrain.normalizeArea(area, state);
    state.terrainAreas.push(area);
    setMessage('Filled selection with ' + type + '.');
    state.magicSelection = null;
    probeDirty();
    ensureModules();
    afterChange();
  }

  /* ---------- tools ---------- */
  function uniqueRoadName(base) {
    let name = base, n = 2;
    const names = state.roads.map(function (r) { return r.name; });
    while (names.indexOf(name) !== -1) name = base + ' ' + (n++);
    return name;
  }

  function finishRoad() {
    if (!state.draft || !Array.isArray(state.draft) || state.draft.length < 2) {
      state.draft = null;
      $('draftHint').hidden = true;
      render();
      return;
    }
    pushUndo('Draw Road');
    const road = {
      name: uniqueRoadName('Coastal Road'),
      type: $('roadType').value,
      width: Number($('roadWidth').value) || 12,
      closed: false,
      points: clone(state.draft),
      curve: 'linear',
      sidewalk: false,
      shoulder: false
    };
    if (CC.EditorRoads) CC.EditorRoads.ensureRoad(road);
    state.roads.push(road);
    let junctionNote = '';
    if (CC.EditorRoads && state.snap.roadSnap) {
      const joined = CC.EditorRoads.joinJunctions(state, road, null);
      if (joined.length) junctionNote = ' Joined T/4-way intersection' + (joined.length > 1 ? 's' : '') + '.';
    }
    setSelectionRef({ kind: 'road', index: state.roads.length - 1 });
    state.draft = null;
    $('draftHint').hidden = true;
    ensureModules();
    afterChange();
    setMessage('Road added.' + junctionNote);
  }

  function splitRoad(hit) {
    const road = state.roads[hit.index];
    if (!road || road.closed) return;
    let seg = Math.min((road.points || []).length - 2, Math.max(0, hit.seg || 0));
    const a = road.points[seg], b = road.points[seg + 1];
    if (!a || !b) return;
    const p = [a[0] + (b[0] - a[0]) * hit.t, a[1] + (b[1] - a[1]) * hit.t];
    pushUndo('Split Road');
    const left = Object.assign({}, clone(road), {
      name: uniqueRoadName((road.name || 'Road') + ' A'),
      points: road.points.slice(0, seg + 1).concat([p]),
      pointWidths: Array.isArray(road.pointWidths) ? road.pointWidths.slice(0, seg + 1).concat([road.pointWidths[seg] || road.width || 12]) : null,
      handles: Array.isArray(road.handles) ? road.handles.slice(0, seg + 1).concat([null]) : null,
      roadCurve: null
    });
    const right = Object.assign({}, clone(road), {
      name: uniqueRoadName((road.name || 'Road') + ' B'),
      points: [p].concat(road.points.slice(seg + 1)),
      pointWidths: Array.isArray(road.pointWidths) ? [road.pointWidths[seg + 1] || road.width || 12].concat(road.pointWidths.slice(seg + 1)) : null,
      handles: Array.isArray(road.handles) ? [null].concat(road.handles.slice(seg + 1)) : null,
      roadCurve: null
    });
    if (left.roadCurve === null) delete left.roadCurve;
    if (right.roadCurve === null) delete right.roadCurve;
    state.roads.splice(hit.index, 1, left, right);
    clearSelectionRefs();
    ensureModules();
    afterChange();
    setMessage('Road split.');
  }

  function commitShape(d, info) {
    const a = d.anchor, b = d.current;
    const name = info && info.name ? info.name : 'Editor Asset';
    const description = info && info.description ? info.description : '';
    const dx = b.x - a.x, dz = b.z - a.z;
    if (d.tool === 'building') pushUndo('Place Building');
    else pushUndo('Place Bridge');
    if (d.tool === 'building') {
      const w = Math.abs(dx) < 4 ? 12 : Math.abs(dx);
      const l = Math.abs(dz) < 4 ? 8 : Math.abs(dz);
      const asset = {
        id: 'edit_' + Date.now(), type: 'building', name: name, description: description,
        x: Math.abs(dx) < 4 ? a.x : (a.x + b.x) * 0.5,
        z: Math.abs(dz) < 4 ? a.z : (a.z + b.z) * 0.5,
        w: w, l: l, h: 4.5, rot: 0, color: 0xd9c7a8
      };
      seatOnTerrain(asset, asset.x, asset.z, true);
      state.assets.push(asset);
      setSelectionRef({ kind: 'asset', index: state.assets.length - 1 });
      setMessage('Building added.');
    } else if (d.tool === 'bridge') {
      const len = Math.hypot(dx, dz);
      const ax = a.x, az = a.z;
      const bx = len < 8 ? a.x + 24 : b.x;
      const bz = len < 8 ? a.z : b.z;
      const width = Number($('roadWidth').value) || 10;
      const rot = Math.atan2(-(bz - az), bx - ax);
      state.assets.push({
        id: 'edit_' + Date.now(), type: 'bridge', name: name, description: description,
        x: (ax + bx) * 0.5, z: (az + bz) * 0.5,
        w: Math.hypot(bx - ax, bz - az), l: width, rot: rot, y: 10.5, color: 0x5b5f66
      });
      const bridgeRoad = {
        name: uniqueRoadName('Editor Bridge Road'),
        type: 'paved', width: width, closed: false, forceBridge: true,
        points: [[ax, az], [bx, bz]], curve: 'linear', sidewalk: false, shoulder: false
      };
      if (CC.EditorRoads) CC.EditorRoads.ensureRoad(bridgeRoad);
      state.roads.push(bridgeRoad);
      setSelectionRef({ kind: 'asset', index: state.assets.length - 1 });
      setMessage('Bridge and road added.');
    }
    ensureModules();
    afterChange();
  }

  function setTool(tool) {
    state.tool = tool;
    state.draft = null;
    $('draftHint').hidden = true;
    document.querySelectorAll('.tool').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tool === tool);
    });
    let hint = HINTS[tool] || '';
    if (tool === 'hill') {
      const bs = terrainBrushSettings();
      hint = 'Terrain Brush [' + bs.label + ']: click/drag on the map. Radius ' + bs.radius +
        'm · Strength ' + Math.round(bs.strength * 100) + '% · Falloff ' + Math.round(bs.softness * 100) + '%.';
    }
    if (tool === 'prefabStamp') {
      const def = state.activePrefabId && CC.EditorPrefabs ? CC.EditorPrefabs.find(state, state.activePrefabId) : null;
      hint = def ? 'Prefab stamp "' + def.name + '": click the map to stamp; Esc exits.' : (HINTS.prefabStamp || '');
    }
    $('toolHint').textContent = hint;
    canvas.style.cursor = tool === 'pan' ? 'grab' : tool === 'prefabStamp' ? 'copy' : 'crosshair';
    if (CC.EditorPrefabs) CC.EditorPrefabs.renderList(editorCtx);
    render();
  }

  let previewMode = false;
  function setPreviewMode(on) {
    const p = CC.MapPreview3D;
    if (on && (!p || !p.available)) {
      setMessage(p && p.hintText ? '3D preview unavailable in this browser.' : '3D preview script did not load.');
      return;
    }
    previewMode = !!on;
    $('canvasWrap').classList.toggle('preview', previewMode);
    $('mapCanvas').hidden = previewMode;
    $('previewWrap').hidden = !previewMode;
    $('view2DBtn').classList.toggle('on', !previewMode);
    $('preview3DBtn').classList.toggle('on', previewMode);
    $('previewFitBtn').hidden = !previewMode;
    $('renderTools').hidden = !previewMode;
    $('transformTools').hidden = !previewMode;
    if (p) {
      if (previewMode && p.setPerformance) p.setPerformance(Object.assign({}, state.previewPerf));
      p.setActive(previewMode);
      if (previewMode) {
        p.resize();
        if (p.setEditMode) p.setEditMode(state.transformMode || 'view');
      }
    }
    if (previewMode) {
      $('toolHint').textContent = p ? p.hintText : '';
      setMessage('3D preview active — press P for the 2D editor.');
    } else {
      setTool(state.tool);
      setMessage('2D editor active.');
    }
  }

  function setStyleMode(mode) {
    mode = mode === 'realistic' ? 'realistic' : 'game';
    document.querySelectorAll('#renderTools .style').forEach(function (b) {
      b.classList.toggle('active', b.dataset.style === mode);
    });
    const p = CC.MapPreview3D;
    if (p && p.setStyleMode) p.setStyleMode(mode);
    if (p) $('toolHint').textContent = p.hintText || '';
    setMessage(mode === 'realistic'
      ? 'Realistic preview: PBR lighting, shadows and building facades.'
      : 'Game-style preview active.');
  }

  function setTransformMode(mode) {
    state.transformMode = mode || 'view';
    document.querySelectorAll('#transformTools .transform').forEach(function (b) {
      b.classList.toggle('active', b.dataset.transform === state.transformMode);
    });
    if (CC.MapPreview3D && CC.MapPreview3D.setEditMode) CC.MapPreview3D.setEditMode(state.transformMode);
    if (CC.MapPreview3D) $('toolHint').textContent = CC.MapPreview3D.hintText || '';
    setMessage('3D tool: ' + state.transformMode + '.');
  }

  function apply3DTransform(pick, values, phase) {
    if (!pick || pick.kind === 'road') return;
    const obj = getSelectedObject();
    if (!obj) return;
    if (!refEditable(state.selection, obj)) {
      if (phase === 'start') setMessage('Object is on a locked or hidden layer.');
      return;
    }
    if (phase === 'start') {
      state.transformBase = clone(obj);
      pushUndo('Transform ' + (pick.kind || 'Object'));
      return;
    }
    if (phase === 'end') {
      state.transformBase = null;
      probeDirty();
      ensureModules();
      afterSelectionChange();
      setMessage('3D transform applied.');
      return;
    }
    const base = state.transformBase || obj;
    if (values.x != null) obj.x = shotNumber(values.x, obj.x);
    if (values.z != null) obj.z = shotNumber(values.z, obj.z);
    if (values.rot != null) {
      let rv = shotNumber(values.rot, obj.rot || 0);
      if (CC.EditorSnapping) rv = CC.EditorSnapping.snapAngle(state, rv);
      obj.rot = rv;
    }
    if (values.scale != null) {
      const factor = Math.max(0.05, shotNumber(values.scale, 1));
      if (obj.type === 'model' || obj.type === 'glb' || obj.type === 'gltf') {
        obj.scale = Math.max(0.05, shotNumber(base.scale, 1) * factor);
        const fp = modelFootprint(obj);
        if (fp) { obj.w = fp.w; obj.l = fp.l; obj.h = fp.h; }
      } else {
        if (base.w != null) obj.w = Math.max(0.5, base.w * factor);
        if (base.l != null) obj.l = Math.max(0.5, base.l * factor);
        if (base.h != null) obj.h = Math.max(0.5, base.h * factor);
      }
    }
    seatOnTerrain(obj, obj.x, obj.z, false);
  }

  /* ---------- export / import ---------- */
  function patchData() {
    ensureModules();
    let elevation = clone(state.elevation);
    if (state.bakeElevationOnExport && CC.EditorTerrain) {
      const grid = CC.EditorTerrain.bakeElevationGrid(state);
      elevation = { hills: [], points: [], grid: grid };
    }
    const roads = (state.roads || []).map(function (road) {
      return CC.EditorRoads ? CC.EditorRoads.exportRoad(road) : clone(road);
    });
    const terrainAreas = (state.terrainAreas || []).map(function (a) {
      const copy = clone(a);
      if (copy.edgeFalloff == null) copy.edgeFalloff = 0;
      if (!copy.falloffCurve) copy.falloffCurve = 'smoothstep';
      return copy;
    });
    const data = {
      version: 1,
      schemaVersion: CC.EditorSchema ? CC.EditorSchema.SCHEMA_VERSION : 2,
      generated: new Date().toISOString(),
      active: true,
      newMap: state.newMap,
      standaloneGame: state.standaloneGame,
      gameName: state.gameName,
      mapName: state.mapName,
      world: clone(state.world),
      mapWidth: worldW(),
      mapHeight: worldH(),
      elevation: elevation,
      roads: roads,
      buildings: clone(state.buildings),
      landmarks: clone(state.landmarks),
      challenges: clone(state.challenges),
      assets: clone(state.assets),
      trailerShots: clone(state.trailerShots),
      terrainAreas: terrainAreas,
      missions: clone(state.missions)
    };
    if (CC.EditorSchema) data.editorMeta = CC.EditorSchema.buildEditorMeta(editorCtx);
    return data;
  }

  function patchText(data) {
    const patch = data || patchData();
    return '/* Generated by map-editor.html - do not edit by hand.\n' +
      '   Save this file as js/MapEdits.js, then hard-refresh index.html. */\n' +
      '(function () {\n  \'use strict\';\n  var CC = window.CC = window.CC || {};\n' +
      '  CC.mapEdits = ' + JSON.stringify(patch, null, 2) + ';\n' +
      '})();\n';
  }

  /* Imported GLB/image assets live in CC.GeneratedAssets for the open editor
     session only. Apply to game also writes them into CommunityAssets.js so a
     placed model still exists after the game page reloads. */
  function communityAssetsText() {
    const models = {};
    const textures = {};
    const bakedModels = (CC.GeneratedAssets && CC.GeneratedAssets.models) || {};
    const bakedTextures = (CC.GeneratedAssets && CC.GeneratedAssets.textures) || {};

    Object.keys(GTA.models).forEach(function (key) {
      models[key] = bakedModels[key] || GTA.models[key];
    });
    GTA.assets.forEach(function (a) {
      const key = a.model || a.modelKey || a.key;
      if (key && bakedModels[key] && !models[key]) models[key] = bakedModels[key];
      if (a.texture && bakedTextures[a.texture]) textures[a.texture] = bakedTextures[a.texture];
    });
    Object.keys(models).forEach(function (key) {
      const parts = models[key].parts || [];
      parts.forEach(function (part) {
        if (part.texture && bakedTextures[part.texture]) {
          textures[part.texture] = bakedTextures[part.texture];
        }
      });
    });
    Object.keys(GTA.textures).forEach(function (key) {
      if (bakedTextures[key]) textures[key] = bakedTextures[key];
    });

    if (!Object.keys(models).length && !Object.keys(textures).length && !GTA.assets.length) return '';
    const registry = {
      version: 1,
      generated: new Date().toISOString(),
      categories: GTA.categories,
      assets: GTA.assets,
      models: models,
      textures: textures
    };
    return '/* Generated by map-editor.html - locally imported assets. Do not commit GTA-derived data. */\n' +
      '(function () {\n  \'use strict\';\n  var CC = window.CC = window.CC || {};\n' +
      '  CC.GeneratedAssets = Object.assign({ textures: {}, models: {} }, CC.GeneratedAssets || {});\n' +
      '  Object.assign(CC.GeneratedAssets.models, ' + JSON.stringify(models, null, 2) + ');\n' +
      '  Object.assign(CC.GeneratedAssets.textures, ' + JSON.stringify(textures, null, 2) + ');\n' +
      '  CC.GTAImport = Object.assign({}, CC.GTAImport || {}, ' + JSON.stringify(registry, null, 2) + ');\n' +
      '})();\n';
  }

  /* Direct-to-disk apply. Chrome/Edge can remember a project folder by storing
     its FileSystemDirectoryHandle in IndexedDB. One picker on first use, then
     Apply to game writes js/MapEdits.js with no save dialog. */
  const PROJECT_DB = 'coastal-cruise-map-editor';
  const PROJECT_STORE = 'settings';
  const GAME_FOLDER_KEY = 'gameFolderHandle';

  function openProjectDb() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('IndexedDB unavailable')); return; }
      const req = indexedDB.open(PROJECT_DB, 1);
      req.onupgradeneeded = function () {
        const db = req.result;
        if (!db.objectStoreNames.contains(PROJECT_STORE)) db.createObjectStore(PROJECT_STORE);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('Could not open editor settings')); };
    });
  }

  async function getProjectSetting(key) {
    const db = await openProjectDb();
    try {
      return await new Promise(function (resolve, reject) {
        const req = db.transaction(PROJECT_STORE, 'readonly').objectStore(PROJECT_STORE).get(key);
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      });
    } finally {
      db.close();
    }
  }

  async function setProjectSetting(key, value) {
    const db = await openProjectDb();
    try {
      await new Promise(function (resolve, reject) {
        const tx = db.transaction(PROJECT_STORE, 'readwrite');
        tx.objectStore(PROJECT_STORE).put(value, key);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    } finally {
      db.close();
    }
  }

  async function ensureWritePermission(handle) {
    if (!handle) return false;
    if (!handle.queryPermission) return true;
    const opts = { mode: 'readwrite' };
    let permission = await handle.queryPermission(opts);
    if (permission === 'granted') return true;
    if (permission === 'prompt' && handle.requestPermission) {
      permission = await handle.requestPermission(opts);
    }
    return permission === 'granted';
  }

  async function chooseGameFolder() {
    if (!window.showDirectoryPicker) {
      setMessage('Direct write is not available in this browser — MapEdits.js will be downloaded.');
      return null;
    }
    try {
      const handle = await window.showDirectoryPicker({
        id: 'coastal-cruise-game-folder',
        mode: 'readwrite'
      });
      let hasIndex = false;
      try {
        for await (const entry of handle.values()) {
          if (entry.kind === 'file' && entry.name === 'index.html') { hasIndex = true; break; }
        }
      } catch (e) { /* Some browsers hide directory iteration until permission is granted. */ }
      if (!hasIndex) {
        setMessage('Choose the Coastal Cruise folder that contains index.html, then try again.');
        return null;
      }
      await setProjectSetting(GAME_FOLDER_KEY, handle);
      setMessage('Game folder connected: ' + handle.name + '. Apply to game will write there from now on.');
      return handle;
    } catch (e) {
      if (e && e.name === 'AbortError') return null;
      setMessage('Could not connect that folder: ' + String((e && e.message) || e));
      return null;
    }
  }

  // Static hosts often cache assets for hours, so changing MapEdits.js alone
  // can leave the game reading yesterday's roads, or leave the editor running
  // an old prompt dialog. Rewrite all versioned page assets with each apply.
  function cacheBustScriptUrls(text, version) {
    return String(text)
      .replace(
        /(src=["'])js\/(MapEdits|CommunityAssets|MapEditor)\.js(?:\?v=[^"']*)?(["'])/g,
        function (_match, open, name, close) {
          return open + 'js/' + name + '.js?v=' + version + close;
        })
      .replace(
        /(href=["'])style\.css(?:\?v=[^"']*)?(["'])/g,
        function (_match, open, close) {
          return open + 'style.css?v=' + version + close;
        });
  }

  async function writeTextFile(dir, name, text) {
    const fileHandle = await dir.getFileHandle(name, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(text);
    await writable.close();
  }

  async function refreshScriptUrls(handle, version) {
    const pages = ['index.html', 'map-editor.html'];
    const notes = [];
    for (const name of pages) {
      try {
        const fileHandle = await handle.getFileHandle(name);
        const original = await (await fileHandle.getFile()).text();
        const updated = cacheBustScriptUrls(original, version);
        if (updated !== original) await writeTextFile(handle, name, updated);
        notes.push(name);
      } catch (e) {
        // The patch itself is already written; a missing/read-only page just
        // means the user must clear the browser cache or add ?v= manually.
      }
    }
    return notes;
  }

  async function applyPatchToGame() {
    if (!window.showDirectoryPicker) return false;
    let handle = null;
    try { handle = await getProjectSetting(GAME_FOLDER_KEY); } catch (e) { handle = null; }
    if (handle && !(await ensureWritePermission(handle))) handle = null;
    if (!handle) handle = await chooseGameFolder();
    if (!handle) return false;
    try {
      const data = patchData();
      const version = String(Date.parse(data.generated) || Date.now());
      const jsDir = await handle.getDirectoryHandle('js', { create: true });
      await writeTextFile(jsDir, 'MapEdits.js', patchText(data));
      const importedAssets = communityAssetsText();
      let assetNote = '';
      if (importedAssets) {
        try {
          await writeTextFile(jsDir, 'CommunityAssets.js', importedAssets);
          assetNote = ' and js/CommunityAssets.js';
        } catch (e) {
          setMessage('Map applied, but imported assets could not be written: ' +
            String((e && e.message) || e));
          return true;
        }
      }
      const pages = await refreshScriptUrls(handle, version);
      const pageNote = pages.length
        ? ' (refreshed script URLs in ' + pages.join(' and ') + ')'
        : ' (could not refresh script URLs — clear your browser cache if roads look old)';
      setMessage('Applied to game map: js/MapEdits.js' + assetNote + ' in “' +
        handle.name + '”' + pageNote + '. Hard-refresh index.html to play it.');
      return true;
    } catch (e) {
      setMessage('Direct write failed (' + String((e && e.message) || e) +
        ') — falling back to download.');
      return false;
    }
  }

  async function savePatch() {
    const text = patchText();
    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: 'MapEdits.js',
          types: [{ description: 'JavaScript', accept: { 'text/javascript': ['.js'] } }]
        });
        const writable = await handle.createWritable();
        await writable.write(text);
        await writable.close();
        setMessage('Saved patch. Hard-refresh index.html to play it.');
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    const blob = new Blob([text], { type: 'text/javascript' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'MapEdits.js';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    setMessage('Downloaded MapEdits.js — save it over js/MapEdits.js and refresh the game.');
  }

  async function copyPatch() {
    const text = patchText();
    try {
      await navigator.clipboard.writeText(text);
      setMessage('Patch JS copied to clipboard.');
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); setMessage('Patch JS copied to clipboard.'); }
      catch (err) { setMessage('Clipboard unavailable — use Apply to game instead.'); }
      ta.remove();
    }
  }

  /* ---------- standalone new-game project export ----------
     The normal export patches the existing game. A standalone project copies
     the engine into a new folder, rewrites the branding and installs the new
     map as js/MapEdits.js. Large optional radio MP3s are intentionally skipped:
     the game falls back to its built-in synth stations. */
  let sourceFileCache = null;
  const UTF8 = new TextEncoder();

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function slugify(value) {
    return String(value || '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'new-game';
  }

  function textBytes(text) { return UTF8.encode(String(text)); }

  function updateApplyButton() {
    const btn = $('applyBtn');
    if (!btn) return;
    if (state.standaloneGame) {
      btn.innerHTML = '✔ <span>Create game folder</span>';
      btn.title = 'Write a standalone game project for ' + (state.gameName || 'this map');
    } else {
      btn.innerHTML = '✔ <span>Apply to game</span>';
      btn.title = 'Write the patch directly to js/MapEdits.js in the game folder';
    }
    const menuItem = document.querySelector('#menuBar .menuItem[data-target="#applyBtn"]');
    if (menuItem && menuItem.childNodes[0] && menuItem.childNodes[0].nodeType === 3) {
      menuItem.childNodes[0].textContent = state.standaloneGame ? 'Create game folder ' : 'Apply to game ';
    }
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function pickTemplateFolder() {
    if (sourceFileCache) return Promise.resolve(sourceFileCache);
    return new Promise(function (resolve) {
      const input = $('sourceFolderInput');
      function done(files) {
        input.onchange = null;
        input.oncancel = null;
        input.value = '';
        sourceFileCache = files && files.length ? files : null;
        resolve(sourceFileCache);
      }
      input.onchange = function () { done(Array.prototype.slice.call(input.files || [])); };
      input.oncancel = function () { done(null); };
      setMessage('Select the current Coastal Cruise folder as the project template.');
      input.click();
    });
  }

  function includeTemplatePath(path) {
    if (path.startsWith('audio/') || path.startsWith('assets/') || path.startsWith('tools/')) return false;
    if (path.startsWith('.tmp')) return false;
    if (path.startsWith('js/')) return path.endsWith('.js');
    if (path === 'index.html' || path === 'style.css' || path === 'README.md' ||
        path === 'MEDIA-GUIDE.md' || path === 'map-editor.html' || path === 'map-editor.css') return true;
    if (path.startsWith('media/')) {
      return path !== 'media/intro.mp4' && path !== 'media/intro.webm' &&
        path !== 'media/intro-start.mp3';
    }
    return false;
  }

  function brandGameFiles(indexText, editorText, name) {
    const esc = escapeHtml(name);
    const upper = escapeHtml(name.toUpperCase());
    indexText = indexText.replace(/<title>[\s\S]*?<\/title>/i, '<title>' + esc + ' — Arcade Driving</title>');
    indexText = indexText.replace('A COASTAL DRIVING PLAYGROUND', upper + ' — ARCADE DRIVING');
    indexText = indexText.replace(/<h1 class="splashTitle">[\s\S]*?<\/h1>/i,
      '<h1 class="splashTitle"><span>' + esc + '</span></h1>');
    indexText = indexText.replace('COASTAL CRUISE MAP', upper + ' MAP');
    editorText = editorText.replace(/<title>[\s\S]*?<\/title>/i, '<title>' + esc + ' — Map Editor</title>');
    editorText = editorText.replace('COASTAL CRUISE <span>MAP EDITOR</span>',
      upper + ' <span>MAP EDITOR</span>');
    return { index: indexText, editor: editorText };
  }

  async function buildGameEntries(files, name) {
    const byPath = new Map();
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const rel = file.webkitRelativePath || file.name;
      const slash = rel.indexOf('/');
      const path = slash >= 0 ? rel.slice(slash + 1) : rel;
      if (path && !byPath.has(path)) byPath.set(path, file);
    }
    const indexFile = byPath.get('index.html');
    const editorFile = byPath.get('map-editor.html');
    if (!indexFile || !editorFile) throw new Error('The selected folder is not a game template.');
    const indexText = await indexFile.text();
    const required = [];
    const refs = indexText.matchAll(/(?:src|href)="([^"]+)"/g);
    for (const ref of refs) {
      const p = ref[1];
      if (p && !/^(?:https?:|data:|#)/.test(p) && required.indexOf(p) < 0) required.push(p);
    }
    const missing = required.filter(function (p) { return !byPath.has(p); });
    if (missing.length) {
      throw new Error('Template is missing: ' + missing.slice(0, 4).join(', '));
    }

    const branded = brandGameFiles(indexText, await editorFile.text(), name);
    const entries = [];
    for (const pair of byPath) {
      const path = pair[0];
      if (!includeTemplatePath(path)) continue;
      if (path === 'index.html' || path === 'map-editor.html' || path === 'js/MapEdits.js') continue;
      entries.push({ path: path, data: new Uint8Array(await pair[1].arrayBuffer()) });
    }
    entries.push({ path: 'index.html', data: textBytes(branded.index) });
    entries.push({ path: 'map-editor.html', data: textBytes(branded.editor) });
    entries.push({ path: 'js/MapEdits.js', data: textBytes(patchText()) });
    return entries;
  }

  /* Minimal store-only ZIP writer. No external library and no compression, so
     it works from file:// and keeps already-compressed JS/data URIs intact. */
  const CRC_TABLE = (function () {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function makeZip(entries) {
    const now = new Date();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const dosDate = ((Math.max(1980, now.getFullYear()) - 1980) << 9) |
      ((now.getMonth() + 1) << 5) | now.getDate();
    const local = [], central = [];
    let offset = 0, centralSize = 0;

    for (let i = 0; i < entries.length; i++) {
      const name = UTF8.encode(entries[i].path.replace(/\\/g, '/'));
      const data = entries[i].data;
      const crc = crc32(data);
      const localOffset = offset;

      const lh = new Uint8Array(30), lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, name.length, true);
      lv.setUint16(28, 0, true);
      local.push(lh, name, data);
      offset += 30 + name.length + data.length;

      const ch = new Uint8Array(46), cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, localOffset, true);
      central.push(ch, name);
      centralSize += 46 + name.length;
    }

    const end = new Uint8Array(22), ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const chunks = local.concat(central, [end]);
    let total = 0;
    for (let i = 0; i < chunks.length; i++) total += chunks[i].length;
    const out = new Uint8Array(total);
    let pos = 0;
    for (let i = 0; i < chunks.length; i++) {
      out.set(chunks[i], pos);
      pos += chunks[i].length;
    }
    return new Blob([out], { type: 'application/zip' });
  }

  async function writeEntriesToDirectory(entries, root) {
    for (let i = 0; i < entries.length; i++) {
      const parts = entries[i].path.split('/');
      let dir = root;
      for (let p = 0; p < parts.length - 1; p++) {
        dir = await dir.getDirectoryHandle(parts[p], { create: true });
      }
      const handle = await dir.getFileHandle(parts[parts.length - 1], { create: true });
      const writable = await handle.createWritable();
      await writable.write(entries[i].data);
      await writable.close();
    }
  }

  async function saveGameProject() {
    const files = await pickTemplateFolder();
    if (!files) { setMessage('Template folder selection cancelled.'); return; }
    const name = state.gameName || state.mapName || 'New Game';
    setMessage('Building standalone game project "' + name + '"…');
    let entries;
    try {
      entries = await buildGameEntries(files, name);
    } catch (e) {
      sourceFileCache = null;
      setMessage('Could not build game folder: ' + (e.message || e));
      return;
    }

    if (window.showDirectoryPicker) {
      let dir = null;
      try {
        dir = await window.showDirectoryPicker({ id: 'cc-new-game', mode: 'readwrite' });
      } catch (e) {
        if (e && e.name === 'AbortError') { setMessage('Game folder creation cancelled.'); return; }
      }
      if (dir) {
        try {
          let empty = true;
          if (dir.keys) {
            for await (const _key of dir.keys()) { empty = false; break; }
          }
          if (!empty && !window.confirm('Write the game into this folder and overwrite existing files?')) {
            setMessage('Game folder creation cancelled.');
            return;
          }
          await writeEntriesToDirectory(entries, dir);
          setMessage('Created "' + name + '" in the selected folder. Open its index.html to play.');
          return;
        } catch (e) {
          setMessage('Could not write game folder: ' + (e.message || e));
          return;
        }
      }
    }

    downloadBlob(makeZip(entries), slugify(name) + '.zip');
    setMessage('Downloaded ' + slugify(name) + '.zip — unzip it into a new folder and open index.html.');
  }

  function loadPatchFile(file) {
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const text = String(reader.result || '');
        let patch;
        const start = text.indexOf('CC.mapEdits =');
        if (start >= 0) {
          const brace = text.indexOf('{', start);
          if (brace < 0) throw new Error('No patch object found.');
          let depth = 0, inStr = false, esc = false, end = -1;
          for (let i = brace; i < text.length; i++) {
            const ch = text.charAt(i);
            if (inStr) {
              if (esc) esc = false;
              else if (ch === '\\') esc = true;
              else if (ch === '"') inStr = false;
              continue;
            }
            if (ch === '"') { inStr = true; continue; }
            if (ch === '{') depth++;
            else if (ch === '}') {
              depth--;
              if (depth === 0) { end = i; break; }
            }
          }
          if (end < 0) throw new Error('Unterminated patch object.');
          patch = JSON.parse(text.slice(brace, end + 1));
        } else {
          patch = JSON.parse(text);
        }
        if (!patch || (patch.version != null && patch.version !== 1)) throw new Error('Unsupported patch version.');
        const fromSchema = patch.schemaVersion || 1;
        if (CC.EditorSchema) patch = CC.EditorSchema.migrate(patch);
        const meta = patch.editorMeta || {};
        restore({
          world: patch.world || clone(DEFAULT_WORLD),
          newMap: !!patch.newMap,
          standaloneGame: !!patch.standaloneGame,
          gameName: patch.gameName || '',
          mapName: patch.mapName || 'Coastal Cruise',
          roads: patch.roads || [], buildings: patch.buildings || [],
          landmarks: patch.landmarks || [], challenges: patch.challenges || [],
          assets: patch.assets || [], trailerShots: patch.trailerShots || [],
          terrainAreas: patch.terrainAreas || [],
          missions: patch.missions || [],
          elevation: patch.elevation || null,
          terrainStack: meta.terrainStack || ['water', 'beach', 'grass', 'dirt', 'rock', 'roads'],
          mergeGroups: meta.mergeGroups || [],
          prefabs: meta.prefabs || [],
          prefabInstances: meta.prefabInstances || [],
          biomeStrokes: meta.biomeStrokes || [],
          biomeMaskPng: meta.biomeMaskPng || null,
          editorLayers: meta.layers || null
        });
        if (meta.snap) Object.assign(state.snap, meta.snap);
        if (meta.previewPerf) Object.assign(state.previewPerf, meta.previewPerf);
        if (meta.bakeElevationOnExport != null) state.bakeElevationOnExport = !!meta.bakeElevationOnExport;
        if (meta.duplicatedOffset) state.duplicateOffset = clone(meta.duplicatedOffset);
        ensureModules();
        if (CC.EditorSnapping && CC.EditorSnapping.syncUI) CC.EditorSnapping.syncUI();
        syncPerfUI();
        if (CC.EditorLayers) CC.EditorLayers.renderPanel(editorCtx);
        if (CC.EditorTerrain) { renderTerrainPanels(); }
        if (CC.EditorPrefabs) CC.EditorPrefabs.renderList(editorCtx);
        if (CC.EditorHistory) CC.EditorHistory.render(editorCtx);
        if (CC.EditorOutliner) CC.EditorOutliner.render(editorCtx);
        if (CC.EditorValidation) CC.EditorValidation.renderPanel(editorCtx);
        if (CC.MapPreview3D && CC.MapPreview3D.refresh) CC.MapPreview3D.refresh();
        render();
        setMessage('Loaded patch from ' + file.name + ' (schema v' + (CC.EditorSchema ? CC.EditorSchema.SCHEMA_VERSION : 2) +
          (fromSchema < 2 ? ', migrated from v' + fromSchema : '') + ').');
      } catch (e) {
        setMessage('Could not load patch: ' + (e.message || e));
      }
    };
    reader.readAsText(file);
  }

  /* ---------- map data import ---------- */
  function tagMap(el) {
    const out = {};
    if (!el || !el.querySelectorAll) return out;
    el.querySelectorAll('tag').forEach(function (t) {
      out[t.getAttribute('k')] = t.getAttribute('v');
    });
    return out;
  }

  function latLonMapper(bounds) {
    const spanLon = (bounds.maxLon - bounds.minLon) || 1;
    const spanLat = (bounds.maxLat - bounds.minLat) || 1;
    const world = clone(state.world);
    return function (lon, lat) {
      return {
        x: world.minX + ((lon - bounds.minLon) / spanLon) * worldW(),
        z: world.maxZ - ((lat - bounds.minLat) / spanLat) * worldH()
      };
    };
  }

  function osmRoadType(tags) {
    const h = tags.highway || '';
    if (/^(footway|pedestrian|steps|path)$/.test(h)) return 'boardwalk';
    if (/^(track|bridleway|cycleway)$/.test(h)) return 'dirt';
    return 'paved';
  }

  function osmRoadWidth(tags, type) {
    const w = parseFloat(tags.width);
    if (isFinite(w) && w > 0) return Math.max(3, Math.min(40, w));
    return type === 'paved' ? 12 : type === 'dirt' ? 7 : 4;
  }

  function normalizeElevation(e) {
    if (Array.isArray(e)) return { hills: clone(e), points: [], grid: null };
    e = e || {};
    return {
      hills: clone(e.hills || []),
      points: clone(e.points || []),
      grid: e.grid ? clone(e.grid) : null
    };
  }

  function parseOSM(text) {
    const doc = new DOMParser().parseFromString(text, 'text/xml');
    if (doc.querySelector('parsererror')) throw new Error('Invalid OSM XML.');
    const nodes = new Map();
    doc.querySelectorAll('node').forEach(function (n) {
      const lat = parseFloat(n.getAttribute('lat'));
      const lon = parseFloat(n.getAttribute('lon'));
      if (!isFinite(lat) || !isFinite(lon)) return;
      nodes.set(n.getAttribute('id'), { lat: lat, lon: lon, tags: tagMap(n) });
    });
    let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
    nodes.forEach(function (n) {
      minLat = Math.min(minLat, n.lat); maxLat = Math.max(maxLat, n.lat);
      minLon = Math.min(minLon, n.lon); maxLon = Math.max(maxLon, n.lon);
    });
    const b = doc.querySelector('bounds');
    if (b) {
      minLat = parseFloat(b.getAttribute('minlat')) || minLat;
      maxLat = parseFloat(b.getAttribute('maxlat')) || maxLat;
      minLon = parseFloat(b.getAttribute('minlon')) || minLon;
      maxLon = parseFloat(b.getAttribute('maxlon')) || maxLon;
    }
    if (!isFinite(minLat)) { minLat = -1; maxLat = 1; minLon = -1; maxLon = 1; }
    const map = latLonMapper({ minLat, maxLat, minLon, maxLon });
    const roads = [], buildings = [], assets = [], elevationPoints = [];

    doc.querySelectorAll('way').forEach(function (w) {
      const tags = tagMap(w);
      const pts = [];
      w.querySelectorAll('nd').forEach(function (nd) {
        const n = nodes.get(nd.getAttribute('ref'));
        if (!n) return;
        const p = map(n.lon, n.lat);
        pts.push([p.x, p.z]);
      });
      if (pts.length < 2) return;
      if (tags.highway) {
        const type = osmRoadType(tags);
        roads.push({
          name: tags.name || 'Imported Road', type: type,
          width: osmRoadWidth(tags, type),
          closed: pts.length > 2 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1],
          oneWay: tags.oneway === 'yes' ? 1 : 0,
          points: pts
        });
      } else if (tags.building) {
        const xs = pts.map(function (p) { return p[0]; });
        const zs = pts.map(function (p) { return p[1]; });
        const minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs);
        const minZ = Math.min.apply(null, zs), maxZ = Math.max.apply(null, zs);
        const levels = parseFloat(tags['building:levels']);
        const h = parseFloat(tags.height) || (isFinite(levels) ? levels * 3 : 5);
        buildings.push({
          name: tags.name || tags['addr:housenumber'] || 'Imported Building',
          description: 'Imported from OSM (' + tags.building + ')',
          x: (minX + maxX) * 0.5, z: (minZ + maxZ) * 0.5,
          w: Math.max(3, maxX - minX), l: Math.max(3, maxZ - minZ),
          h: h, rot: 0, color: 0xd9c7a8
        });
      }
    });

    nodes.forEach(function (n) {
      const p = map(n.lon, n.lat);
      if (n.tags.natural === 'tree') {
        assets.push({ type: 'tree', name: 'Imported Tree', x: p.x, z: p.z, scale: 1 });
      }
      if (n.tags.ele != null) {
        const h = parseFloat(n.tags.ele);
        if (isFinite(h)) elevationPoints.push({ x: p.x, z: p.z, h: h, r: 25 });
      }
    });

    return {
      roads: roads, buildings: buildings, assets: assets,
      elevation: { hills: [], points: elevationPoints, grid: null }
    };
  }

  function collectGeoCoords(value, out) {
    if (Array.isArray(value)) {
      if (value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') {
        out.push([value[0], value[1]]);
      } else {
        value.forEach(function (v) { collectGeoCoords(v, out); });
      }
    } else if (value && typeof value === 'object') {
      Object.keys(value).forEach(function (k) { collectGeoCoords(value[k], out); });
    }
  }

  function parseGeoJSON(obj) {
    const features = obj.type === 'FeatureCollection' ? obj.features : [obj];
    const coords = [];
    collectGeoCoords(features.map(function (f) { return f.geometry || f; }), coords);
    if (!coords.length) throw new Error('GeoJSON has no coordinates.');
    let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
    coords.forEach(function (c) {
      minLon = Math.min(minLon, c[0]); maxLon = Math.max(maxLon, c[0]);
      minLat = Math.min(minLat, c[1]); maxLat = Math.max(maxLat, c[1]);
    });
    const map = latLonMapper({ minLon, maxLon, minLat, maxLat });
    const roads = [], buildings = [], assets = [], elevationPoints = [];

    function addLine(line, props) {
      const pts = line.map(function (c) { const p = map(c[0], c[1]); return [p.x, p.z]; });
      if (pts.length < 2) return;
      const h = props.highway || (props.road ? 'road' : '');
      if (!h) return;
      const type = osmRoadType({ highway: h });
      roads.push({
        name: props.name || 'Imported Road', type: type,
        width: osmRoadWidth(props, type), closed: false,
        oneWay: props.oneway === 'yes' ? 1 : 0, points: pts
      });
    }

    function addPolygon(ring, props) {
      const pts = ring.map(function (c) { const p = map(c[0], c[1]); return [p.x, p.z]; });
      if (pts.length < 3) return;
      const xs = pts.map(function (p) { return p[0]; });
      const zs = pts.map(function (p) { return p[1]; });
      const minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs);
      const minZ = Math.min.apply(null, zs), maxZ = Math.max.apply(null, zs);
      const levels = parseFloat(props['building:levels']);
      const h = parseFloat(props.height) || (isFinite(levels) ? levels * 3 : 5);
      buildings.push({
        name: props.name || 'Imported Building',
        description: 'Imported from GeoJSON',
        x: (minX + maxX) * 0.5, z: (minZ + maxZ) * 0.5,
        w: Math.max(3, maxX - minX), l: Math.max(3, maxZ - minZ),
        h: h, rot: 0, color: 0xd9c7a8
      });
    }

    features.forEach(function (f) {
      const props = f.properties || {};
      const g = f.geometry || f;
      if (!g || !g.type) return;
      if (g.type === 'LineString') addLine(g.coordinates, props);
      else if (g.type === 'MultiLineString') g.coordinates.forEach(function (l) { addLine(l, props); });
      else if (g.type === 'Polygon') addPolygon(g.coordinates[0], props);
      else if (g.type === 'MultiPolygon') g.coordinates.forEach(function (p) { addPolygon(p[0], props); });
      else if (g.type === 'Point') {
        const p = map(g.coordinates[0], g.coordinates[1]);
        if (props.natural === 'tree' || props.tree) assets.push({ type: 'tree', name: 'Imported Tree', x: p.x, z: p.z, scale: 1 });
        if (props.ele != null) {
          const h = parseFloat(props.ele);
          if (isFinite(h)) elevationPoints.push({ x: p.x, z: p.z, h: h, r: 25 });
        }
      }
    });

    return {
      roads: roads, buildings: buildings, assets: assets,
      elevation: { hills: [], points: elevationPoints, grid: null }
    };
  }

  /* ---------- KML flight plans ---------- */
  function kmlNodes(root, localName) {
    if (!root || !root.querySelectorAll) return [];
    const out = [];
    const all = root.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      if (all[i].localName === localName || all[i].nodeName === localName) out.push(all[i]);
    }
    return out;
  }

  function kmlText(root, localName) {
    const node = kmlNodes(root, localName)[0];
    return node ? String(node.textContent || '').trim() : '';
  }

  function kmlMeta(text, fallbackAltCm, x, z) {
    const meta = String(text || '');
    const actionMatch = meta.match(/\b(WAYPOINT|POSHOLD_TIME|JUMP|SET_POI|LAND)\b/i);
    const action = actionMatch ? actionMatch[1].toUpperCase() : 'WAYPOINT';
    let altCm = fallbackAltCm;
    const altMatch = meta.match(/(?:alt(?:itude)?|AMSL)\s*[:=]?\s*(-?\d+(?:\.\d+)?)\s*(cm|ft|m)?/i);
    if (altMatch) {
      const unit = (altMatch[2] || 'm').toLowerCase();
      const factor = unit === 'cm' ? 1 : unit === 'ft' ? 30.48 : 100;
      altCm = Math.round(Number(altMatch[1]) * factor);
    }
    let speedCmS = 1500;
    const speedMatch = meta.match(/(?:speed|vel(?:ocity)?)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(cm\/s|m\/s|km\/h)?/i);
    if (speedMatch) {
      const unit = (speedMatch[2] || 'cm/s').toLowerCase();
      const factor = unit === 'm/s' ? 100 : unit === 'km/h' ? 100 / 3.6 : 1;
      speedCmS = Number(speedMatch[1]) * factor;
    }
    let holdSec = 2;
    const holdMatch = meta.match(/(?:hold|duration)\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
    if (holdMatch) holdSec = Number(holdMatch[1]);
    let jumpTarget = 1;
    const jumpMatch = meta.match(/jump(?:Target|To)?\s*(?:waypoint|#)?\s*[:=]?\s*(\d+)/i);
    if (jumpMatch) jumpTarget = Number(jumpMatch[1]);
    let poi = { x: x, z: z, y: 0 };
    const poiMatch = meta.match(/poi\s*[:=]?\s*(-?\d+(?:\.\d+)?)\s*[,;\s]+\s*(-?\d+(?:\.\d+)?)\s*[,;\s]+\s*(-?\d+(?:\.\d+)?)/i);
    if (poiMatch) poi = { x: Number(poiMatch[1]), z: Number(poiMatch[2]), y: Number(poiMatch[3]) };
    return { action: action, altCm: altCm, speedCmS: speedCmS, holdSec: holdSec, jumpTarget: jumpTarget, poi: poi };
  }

  function parseKML(text) {
    const doc = new DOMParser().parseFromString(text, 'text/xml');
    if (doc.querySelector('parsererror')) throw new Error('Invalid KML XML.');
    const places = [];
    let nodes = kmlNodes(doc, 'Placemark');
    if (!nodes.length) nodes = kmlNodes(doc, 'coordinates');
    nodes.forEach(function (placemark) {
      const coordText = placemark.localName === 'coordinates'
        ? String(placemark.textContent || '') : kmlText(placemark, 'coordinates');
      const rawTuples = coordText.trim().split(/\s+/).filter(Boolean);
      const name = placemark.localName === 'coordinates' ? '' : kmlText(placemark, 'name');
      const description = placemark.localName === 'coordinates' ? '' : kmlText(placemark, 'description');
      // A LineString/Polygon Placemark holds a whole path. KML polygons close
      // their ring by repeating the first point; drop that duplicate before
      // turning every vertex into a waypoint.
      const tuples = rawTuples.slice();
      if (tuples.length > 2) {
        const first = tuples[0], last = tuples[tuples.length - 1];
        if (first === last) tuples.pop();
      }
      tuples.forEach(function (tuple, index) {
        const parts = tuple.split(',');
        const lon = Number(parts[0]), lat = Number(parts[1]);
        if (!isFinite(lon) || !isFinite(lat)) return;
        const alt = parts.length > 2 && isFinite(Number(parts[2])) ? Number(parts[2]) : null;
        places.push({
          lon: lon, lat: lat, alt: alt,
          name: tuples.length > 1 && name ? name + ' #' + (index + 1) : name,
          description: description
        });
      });
    });
    if (!places.length) throw new Error('No Placemark coordinates found in the KML.');
    let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
    places.forEach(function (p) {
      minLon = Math.min(minLon, p.lon); maxLon = Math.max(maxLon, p.lon);
      minLat = Math.min(minLat, p.lat); maxLat = Math.max(maxLat, p.lat);
    });
    const map = latLonMapper({ minLon: minLon, maxLon: maxLon, minLat: minLat, maxLat: maxLat });
    const baseAlt = places[0].alt != null ? places[0].alt : 0;
    const points = places.map(function (p) {
      const world = map(p.lon, p.lat);
      const fallbackAltCm = Math.round(((p.alt != null ? p.alt : baseAlt) - baseAlt) * 100);
      const info = kmlMeta(p.name + '\n' + p.description, fallbackAltCm, world.x, world.z);
      const wp = newWaypoint(world.x, world.z, 1);
      wp.action = info.action;
      wp.name = p.name || '';
      wp.altCm = info.altCm;
      wp.speedCmS = info.speedCmS;
      wp.holdSec = info.holdSec;
      wp.jumpTarget = info.jumpTarget;
      wp.poi = info.poi;
      return { world: world, wp: wp };
    });
    const home = points[0].world;
    const mission = newMission(kmlText(doc, 'name') || 'KML Mission');
    mission.home = { x: home.x, z: home.z };
    mission.actions = points.map(function (p) { return p.wp; });
    return { missions: [normalizeMission(mission)] };
  }

  function parseEditorJSON(obj) {
    let source = obj;
    if ((obj.schemaVersion || obj.version === 1 || obj.editorMeta || obj.terrainAreas) && CC.EditorSchema) {
      source = CC.EditorSchema.migrate(obj);
    }
    const data = {};
    if (source.world) data.world = clone(source.world);
    ['roads', 'buildings', 'landmarks', 'assets', 'challenges', 'trailerShots', 'missions', 'terrainAreas'].forEach(function (k) {
      if (Array.isArray(source[k])) data[k] = clone(source[k]);
    });
    if (Array.isArray(data.missions)) data.missions.forEach(normalizeMission);
    if (source.elevation) data.elevation = normalizeElevation(source.elevation);
    if (source.mapName) data.mapName = source.mapName;
    if (source.editorMeta) data.editorMeta = clone(source.editorMeta);
    return data;
  }

  function applyImportedData(data, name) {
    pushUndo('Import Map Data');
    if (data.world) {
      state.world = clone(data.world);
      buildTerrain();
      fitView();
    }
    ['roads', 'buildings', 'landmarks', 'assets', 'challenges', 'trailerShots', 'missions', 'terrainAreas'].forEach(function (k) {
      if (Array.isArray(data[k])) state[k] = clone(data[k]);
    });
    if (CC.EditorRoads) state.roads.forEach(function (r) { CC.EditorRoads.ensureRoad(r); });
    if (CC.EditorTerrain) state.terrainAreas.forEach(function (a) { CC.EditorTerrain.normalizeArea(a, state); });
    state.missions.forEach(normalizeMission);
    state.missionEditIndex = state.missions.length ? 0 : -1;
    if (data.elevation) state.elevation = normalizeElevation(data.elevation);
    if (data.mapName) state.mapName = data.mapName;
    if (data.editorMeta) {
      const meta = data.editorMeta;
      if (meta.layers) state.editorLayers = clone(meta.layers);
      if (Array.isArray(meta.mergeGroups)) state.mergeGroups = clone(meta.mergeGroups);
      if (Array.isArray(meta.prefabs)) state.prefabs = clone(meta.prefabs);
      if (Array.isArray(meta.prefabInstances)) state.prefabInstances = clone(meta.prefabInstances);
      if (Array.isArray(meta.biomeStrokes)) state.biomeStrokes = clone(meta.biomeStrokes);
      if (Array.isArray(meta.terrainStack)) state.terrainStack = clone(meta.terrainStack);
    }
    clearSelectionRefs();
    state.draft = null;
    probeDirty();
    ensureModules();
    afterChange();
    setMessage('Imported ' + (data.roads || []).length + ' roads, ' +
      (data.buildings || []).length + ' buildings, ' + (data.assets || []).length +
      ' assets' + (data.terrainAreas ? ', ' + data.terrainAreas.length + ' terrain polygons' : '') +
      ' from ' + name + '.');
  }

  function importMapFile(file) {
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const text = String(reader.result || '');
        let data;
        if (/\.kml$/i.test(file.name)) {
          data = parseKML(text);
        } else if (/\.(osm|xml)$/i.test(file.name) || /^\s*</.test(text)) {
          if (/<Placemark|<kml:/i.test(text)) data = parseKML(text);
          else data = parseOSM(text);
        } else {
          const obj = JSON.parse(text);
          data = (obj.type === 'FeatureCollection' || obj.type === 'Feature')
            ? parseGeoJSON(obj) : parseEditorJSON(obj);
        }
        if (!Object.keys(data).length) throw new Error('No supported map data in the file.');
        applyImportedData(data, file.name);
      } catch (e) {
        setMessage('Import failed: ' + (e.message || e));
      }
    };
    reader.readAsText(file);
  }

  /* ---------- trailer shot dialog ---------- */
  function shotNumber(value, fallback) {
    const n = Number(value);
    return isFinite(n) ? n : fallback;
  }

  function renderShotList() {
    const host = $('shotList');
    if (!host) return;
    host.textContent = '';
    if (!state.trailerShots.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'No trailer shots yet.';
      host.appendChild(empty);
      return;
    }
    state.trailerShots.forEach(function (shot, i) {
      const row = document.createElement('div');
      row.className = 'shotEntry';
      const label = document.createElement('span');
      label.textContent = shotNumber(i + 1, 0) + ' · ' + (shot.name || shot.vehicle || 'Shot') +
        ' · ' + (shot.mode === 'straight' ? 'straight' : 'road');
      row.appendChild(label);
      const edit = document.createElement('button');
      edit.textContent = 'Edit';
      edit.addEventListener('click', function () { openShotDialog(i); });
      row.appendChild(edit);
      const del = document.createElement('button');
      del.className = 'danger';
      del.textContent = '✕';
      del.title = 'Delete shot';
      del.addEventListener('click', function () {
        pushUndo('Delete Trailer Shot');
        state.trailerShots.splice(i, 1);
        renderShotList(); render();
        setMessage('Trailer shot deleted.');
      });
      row.appendChild(del);
      host.appendChild(row);
    });
  }

  /* ---------- mission list + dialogs ---------- */
  function renderMissionList() {
    const host = $('missionList');
    if (!host) return;
    host.textContent = '';
    if (!state.missions.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'No missions yet.';
      host.appendChild(empty);
      return;
    }
    state.missions.forEach(function (m, i) {
      const row = document.createElement('div');
      row.className = 'shotEntry';
      const label = document.createElement('span');
      label.textContent = (i + 1) + ' · ' + (m.name || 'Mission') + ' · ' +
        (m.actions || []).length + ' wp · ' + (m.finalAction || 'RTH');
      row.appendChild(label);
      const edit = document.createElement('button');
      edit.textContent = 'Edit';
      edit.addEventListener('click', function () { openMissionDialog(i); });
      row.appendChild(edit);
      const del = document.createElement('button');
      del.className = 'danger';
      del.textContent = '✕';
      del.title = 'Delete mission';
      del.addEventListener('click', function () {
        pushUndo('Delete Mission');
        state.missions.splice(i, 1);
        if (state.missionEditIndex >= state.missions.length) {
          state.missionEditIndex = state.missions.length - 1;
        }
        clearSelectionRefs();
        afterChange();
        setMessage('Mission deleted.');
      });
      row.appendChild(del);
      host.appendChild(row);
    });
  }

  function renderMissionWaypointList() {
    const host = $('missionWaypointList');
    if (!host) return;
    host.textContent = '';
    const m = state.missions[state.missionEditIndex];
    const actions = m ? (m.actions || []) : [];
    if (!actions.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'No waypoints yet. Use Add on map (J), then click the map.';
      host.appendChild(empty);
      return;
    }
    actions.forEach(function (wp, i) {
      const row = document.createElement('div');
      row.className = 'shotEntry';
      const label = document.createElement('span');
      const action = MISSION_ACTIONS.indexOf(wp.action) >= 0 ? wp.action : 'WAYPOINT';
      label.textContent = (i + 1) + ' · ' + action + ' · ' +
        Math.round(missionNumber(wp.altCm, 0)) + 'cm · ' +
        Math.round(missionNumber(wp.speedCmS, 0)) + 'cm/s';
      row.appendChild(label);
      const edit = document.createElement('button');
      edit.textContent = 'Edit';
      edit.addEventListener('click', function () { openWaypointDialog(state.missionEditIndex, i); });
      row.appendChild(edit);
      if (i > 0) {
        const up = document.createElement('button');
        up.textContent = '▲';
        up.title = 'Move waypoint earlier';
        up.addEventListener('click', function () {
          pushUndo('Reorder Waypoint');
          const list = state.missions[state.missionEditIndex].actions;
          const tmp = list[i - 1]; list[i - 1] = list[i]; list[i] = tmp;
          renderMissionWaypointList(); render();
        });
        row.appendChild(up);
      }
      if (i < actions.length - 1) {
        const down = document.createElement('button');
        down.textContent = '▼';
        down.title = 'Move waypoint later';
        down.addEventListener('click', function () {
          pushUndo('Reorder Waypoint');
          const list = state.missions[state.missionEditIndex].actions;
          const tmp = list[i + 1]; list[i + 1] = list[i]; list[i] = tmp;
          renderMissionWaypointList(); render();
        });
        row.appendChild(down);
      }
      const del = document.createElement('button');
      del.className = 'danger';
      del.textContent = '✕';
      del.title = 'Delete waypoint';
      del.addEventListener('click', function () {
        pushUndo('Delete Waypoint');
        const list = state.missions[state.missionEditIndex].actions;
        list.splice(i, 1);
        clearSelectionRefs();
        afterChange();
        setMessage('Waypoint deleted.');
      });
      row.appendChild(del);
      host.appendChild(row);
    });
  }

  function openMissionDialog(index) {
    if (!state.missions[index]) {
      pushUndo('New Mission');
      state.missions.push(newMission());
      index = state.missions.length - 1;
      renderMissionList();
    }
    state.missionEditIndex = index;
    const m = state.missions[index];
    $('missionName').value = m.name || ('Mission ' + (index + 1));
    $('missionHomeX').value = m.home && isFinite(Number(m.home.x)) ? Number(m.home.x).toFixed(1) : '';
    $('missionHomeZ').value = m.home && isFinite(Number(m.home.z)) ? Number(m.home.z).toFixed(1) : '';
    $('missionRadius').value = missionNumber(m.nav_wp_radius, 200);
    $('missionSafeDistance').value = missionNumber(m.nav_wp_safe_distance, 500);
    $('missionEnforceAltitude').checked = !!m.nav_wp_enforce_altitude;
    $('missionFinalAction').value = 'RTH';
    renderMissionWaypointList();
    $('missionDialog').hidden = false;
    setTimeout(function () { $('missionName').focus(); $('missionName').select(); }, 0);
  }

  function closeMissionDialog() {
    $('missionDialog').hidden = true;
    render();
  }

  function saveMission() {
    const m = state.missions[state.missionEditIndex];
    if (!m) { closeMissionDialog(); return; }
    pushUndo('Save Mission');
    m.name = $('missionName').value.trim() || ('Mission ' + (state.missionEditIndex + 1));
    const hx = Number($('missionHomeX').value), hz = Number($('missionHomeZ').value);
    m.home = isFinite(hx) && isFinite(hz) && $('missionHomeX').value !== '' && $('missionHomeZ').value !== ''
      ? { x: hx, z: hz } : null;
    m.nav_wp_radius = Math.max(50, missionNumber($('missionRadius').value, 200));
    m.nav_wp_safe_distance = Math.max(0, missionNumber($('missionSafeDistance').value, 500));
    m.nav_wp_enforce_altitude = !!$('missionEnforceAltitude').checked;
    m.finalAction = 'RTH';
    normalizeMission(m);
    (m.actions || []).forEach(function (wp, i) { clampMissionPoint(m, wp, i); });
    closeMissionDialog();
    renderMissionList(); renderMissionWaypointList(); render();
    setMessage('Mission saved: ' + m.name + '.');
  }

  /* Turn the active INAV plan into trailer shots. Saving first makes sure the
     exported camera path matches any edits still open in the dialog. */
  function downloadMissionShots() {
    if (!CC.MissionShots) {
      setMessage('MissionShots.js is not loaded.');
      return;
    }
    if ($('missionDialog').hidden === false) saveMission();
    const result = CC.MissionShots.toShots({ missions: state.missions },
      { missionIndex: state.missionEditIndex });
    if (!result || !result.shots.length) {
      setMessage('Add waypoints to the mission before exporting trailer shots.');
      return;
    }
    const file = (slugify(result.mission) || 'mission') + '-shots.json';
    downloadBlob(new Blob([JSON.stringify(result, null, 2)],
      { type: 'application/json' }), file);
    setMessage('Downloaded ' + file + ' — render with npm run trailer -- --shots ' + file);
  }

  function deleteActiveMission() {
    const i = state.missionEditIndex;
    if (i < 0 || !state.missions[i]) { closeMissionDialog(); return; }
    pushUndo('Delete Mission');
    state.missions.splice(i, 1);
    state.missionEditIndex = state.missions.length ? Math.min(i, state.missions.length - 1) : -1;
    clearSelectionRefs();
    closeMissionDialog();
    afterChange();
    setMessage('Mission deleted.');
  }

  function updateWaypointDialogFields() {
    const action = $('wpAction').value;
    $('wpHoldRow').hidden = action !== 'POSHOLD_TIME';
    $('wpJumpRow').hidden = action !== 'JUMP';
    $('wpPoiRow').hidden = action !== 'SET_POI';
    $('wpAltRow').hidden = action === 'JUMP' || action === 'SET_POI';
  }

  function openWaypointDialog(missionIndex, wpIndex) {
    const m = state.missions[missionIndex];
    const wp = m && (m.actions || [])[wpIndex];
    if (!wp) return;
    state.missionEditIndex = missionIndex;
    state.wpEditIndex = wpIndex;
    $('wpAction').value = MISSION_ACTIONS.indexOf(wp.action) >= 0 ? wp.action : 'WAYPOINT';
    $('wpName').value = wp.name || '';
    $('wpX').value = missionNumber(wp.x, 0).toFixed(1);
    $('wpZ').value = missionNumber(wp.z, 0).toFixed(1);
    $('wpAltCm').value = missionNumber(wp.altCm, 500);
    $('wpSpeedCmS').value = missionNumber(wp.speedCmS, 1500);
    $('wpHoldSec').value = missionNumber(wp.holdSec, 2);
    $('wpJumpTarget').value = Math.max(1, Math.floor(missionNumber(wp.jumpTarget, 1)));
    const poi = wp.poi || {};
    $('wpPoiX').value = missionNumber(poi.x, wp.x);
    $('wpPoiZ').value = missionNumber(poi.z, wp.z);
    $('wpPoiY').value = missionNumber(poi.y, 0);
    updateWaypointDialogFields();
    $('wpDeleteBtn').hidden = false;
    $('wpDialog').hidden = false;
    setTimeout(function () { $('wpAction').focus(); }, 0);
  }

  function closeWaypointDialog() {
    $('wpDialog').hidden = true;
    state.wpEditIndex = -1;
    render();
  }

  function saveWaypoint() {
    const m = state.missions[state.missionEditIndex];
    const wp = m && (m.actions || [])[state.wpEditIndex];
    if (!wp) { closeWaypointDialog(); return; }
    pushUndo('Save Waypoint');
    const action = $('wpAction').value;
    wp.action = MISSION_ACTIONS.indexOf(action) >= 0 ? action : 'WAYPOINT';
    wp.name = $('wpName').value.trim();
    wp.x = missionNumber($('wpX').value, 0);
    wp.z = missionNumber($('wpZ').value, 0);
    wp.altCm = missionNumber($('wpAltCm').value, 500);
    wp.speedCmS = Math.max(0, missionNumber($('wpSpeedCmS').value, 1500));
    wp.holdSec = Math.max(0, missionNumber($('wpHoldSec').value, 2));
    wp.jumpTarget = Math.max(1, Math.floor(missionNumber($('wpJumpTarget').value, 1)));
    wp.poi = {
      x: missionNumber($('wpPoiX').value, wp.x),
      z: missionNumber($('wpPoiZ').value, wp.z),
      y: missionNumber($('wpPoiY').value, 0)
    };
    clampMissionPoint(m, wp, state.wpEditIndex);
    closeWaypointDialog();
    renderMissionList(); renderMissionWaypointList(); render();
    setMessage('Waypoint saved: ' + wp.action + '.');
  }

  function deleteActiveWaypoint() {
    const m = state.missions[state.missionEditIndex];
    const i = state.wpEditIndex;
    if (!m || !m.actions || !m.actions[i]) { closeWaypointDialog(); return; }
    pushUndo('Delete Waypoint');
    m.actions.splice(i, 1);
    clearSelectionRefs();
    closeWaypointDialog();
    afterChange();
    setMessage('Waypoint deleted.');
  }

  function addMissionWaypoint(x, z) {
    pushUndo('Add Mission Waypoint');
    let m = activeMission();
    if (!m) {
      m = newMission();
      state.missions.push(m);
      state.missionEditIndex = state.missions.length - 1;
      renderMissionList();
    }
    const wp = newWaypoint(x, z, m.actions.length + 1);
    clampMissionPoint(m, wp, -1);
    m.actions.push(wp);
    setSelectionRef({ kind: 'mission', mission: state.missionEditIndex, index: m.actions.length - 1 });
    afterChange();
    setMessage('Waypoint ' + m.actions.length + ' added — edit its action, altitude and speed in INAV MISSIONS.');
  }

  function openShotDialog(index) {
    const editing = Number(index) >= 0 && !!state.trailerShots[index];
    const shot = editing ? state.trailerShots[index] : (state.trailerDraft || {});
    state.shotEditIndex = editing ? index : -1;
    const start = shot.start || {};
    const finish = shot.finish || {};
    $('shotName').value = shot.name || ('Shot ' + (state.trailerShots.length + 1));
    $('shotVehicle').value = shot.vehicle || 'coupe';
    $('shotMode').value = shot.mode || (isAirVehicle(shot.vehicle) ? 'straight' : 'road');
    $('shotCamera').value = shotNumber(shot.camera, 0);
    $('shotStartX').value = shotNumber(start.x, 0);
    $('shotStartZ').value = shotNumber(start.z, 0);
    $('shotStartAlt').value = shotNumber(start.alt, 0);
    $('shotStartH').value = shotNumber(start.h, 0);
    $('shotStartS').value = shotNumber(start.s, 0);
    $('shotSpeed').value = shotNumber(shot.speed, 28);
    $('shotFinishX').value = shotNumber(finish.x, 0);
    $('shotFinishZ').value = shotNumber(finish.z, 0);
    $('shotFinishAlt').value = shotNumber(finish.alt, isAirVehicle(shot.vehicle) ? 35 : 0);
    $('shotDuration').value = shotNumber(shot.durationSec, 6);
    $('shotBoost').value = shot.boost ? 'true' : 'false';
    $('shotAudio').value = shot.audio || '';
    $('shotNote').value = shot.note || '';
    $('shotDeleteBtn').hidden = !editing;
    $('shotDialog').hidden = false;
    setTimeout(function () { $('shotName').focus(); $('shotName').select(); }, 0);
  }

  function closeShotDialog() {
    $('shotDialog').hidden = true;
    state.trailerDraft = null;
    state.shotEditIndex = -1;
    render();
  }

  function saveShot() {
    const vehicle = $('shotVehicle').value || 'coupe';
    let mode = $('shotMode').value || 'road';
    if (isAirVehicle(vehicle)) mode = 'straight';
    const shot = {
      name: $('shotName').value.trim() || ('Shot ' + (state.trailerShots.length + 1)),
      vehicle: vehicle,
      mode: mode,
      start: {
        x: shotNumber($('shotStartX').value, 0), z: shotNumber($('shotStartZ').value, 0),
        alt: shotNumber($('shotStartAlt').value, 0),
        h: shotNumber($('shotStartH').value, 0), s: shotNumber($('shotStartS').value, 0)
      },
      finish: {
        x: shotNumber($('shotFinishX').value, 0), z: shotNumber($('shotFinishZ').value, 0),
        alt: shotNumber($('shotFinishAlt').value, 0)
      },
      speed: Math.max(1, shotNumber($('shotSpeed').value, 28)),
      camera: shotNumber($('shotCamera').value, 0),
      durationSec: Math.max(0.5, shotNumber($('shotDuration').value, 6)),
      boost: $('shotBoost').value === 'true',
      audio: $('shotAudio').value.trim() || null,
      note: $('shotNote').value.trim() || ''
    };
    pushUndo('Save Trailer Shot');
    if (state.shotEditIndex >= 0 && state.trailerShots[state.shotEditIndex]) {
      state.trailerShots[state.shotEditIndex] = shot;
    } else {
      state.trailerShots.push(shot);
    }
    closeShotDialog();
    renderShotList();
    setMessage('Trailer shot saved: ' + shot.name + ' (' + mode + ').');
  }

  function deleteActiveShot() {
    const i = state.shotEditIndex;
    if (i < 0 || !state.trailerShots[i]) return;
    pushUndo('Delete Trailer Shot');
    state.trailerShots.splice(i, 1);
    closeShotDialog();
    renderShotList();
    setMessage('Trailer shot deleted.');
  }

  function exportTrailerShots() {
    const blob = new Blob([JSON.stringify({ shots: state.trailerShots }, null, 2)], { type: 'application/json' });
    downloadBlob(blob, 'trailer-shots.json');
    setMessage('Downloaded trailer-shots.json — render with npm run trailer -- --shots trailer-shots.json');
  }

  function showRenderCommand() {
    setMessage('Render: npm run trailer -- --shots trailer-shots.json');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText('npm run trailer -- --shots trailer-shots.json').catch(function () {});
    }
  }

  function openBlenderDialog() {
    $('blenderToCode').textContent = 'node tools/blender-map-bridge.js to-blender js/MapEdits.js map.blend';
    $('blenderFromCode').textContent = 'node tools/blender-map-bridge.js to-editor map.blend patch.json';
    const generateRow = $('blenderGenerateRow');
    if (generateRow) {
      generateRow.hidden = !blenderGenerateCommand;
      $('blenderGenerateCode').textContent = blenderGenerateCommand || '';
    }
    $('blenderDialog').hidden = false;
  }

  function downloadCurrentPatchJSON() {
    const blob = new Blob([JSON.stringify(patchData(), null, 2)], { type: 'application/json' });
    downloadBlob(blob, 'map-patch.json');
    setMessage('Downloaded map-patch.json for Blender.');
  }

  /* ---------- GTA / community asset import ---------- */
  function gtaEl(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = String(text);
    return node;
  }

  function refreshGtaCategoryFilter() {
    const select = $('gtaCategoryFilter');
    if (!select) return;
    const current = select.value;
    select.textContent = '';
    const all = document.createElement('option');
    all.value = '';
    all.textContent = 'All types';
    select.appendChild(all);
    GTA.categories.forEach(function (cat) {
      const option = document.createElement('option');
      option.value = cat.key;
      option.textContent = cat.label;
      select.appendChild(option);
    });
    select.value = current || '';
  }

  function renderGtaAssets() {
    const list = $('gtaAssetList');
    if (!list) return;
    list.textContent = '';
    const filter = $('gtaCategoryFilter') ? $('gtaCategoryFilter').value : '';
    const byType = {};
    GTA.assets.forEach(function (asset) {
      const type = asset.type || 'models';
      if (!byType[type]) byType[type] = [];
      byType[type].push(asset);
    });
    let shown = 0;
    GTA.categories.forEach(function (cat) {
      if (filter && filter !== cat.key) return;
      const entries = byType[cat.key] || [];
      if (!entries.length) return;
      entries.sort(function (a, b) {
        return String(a.label || a.key || '').localeCompare(String(b.label || b.key || ''));
      });
      shown += entries.length;
      const section = gtaEl('div', 'gtaAssetSection');
      section.appendChild(gtaEl('div', 'gtaAssetHeading', cat.label + ' (' + entries.length + ')'));
      entries.forEach(function (asset) {
        const row = gtaEl('div', 'gtaAssetRow');
        const isTexture = asset.type === 'textures' || (!asset.model && !!asset.texture);
        const uri = (CC.GeneratedAssets && CC.GeneratedAssets.textures || {})[asset.texture || asset.key];
        if (isTexture && uri) {
          const thumb = gtaEl('img', 'gtaAssetThumb');
          thumb.src = uri;
          thumb.alt = '';
          row.appendChild(thumb);
        }
        row.appendChild(gtaEl('span', 'gtaAssetName', asset.label || asset.key || 'Asset'));
        const available = !isTexture && !!MODEL_RECORDS[asset.key];
        row.appendChild(gtaEl('span', 'gtaAssetMeta',
          (isTexture ? 'texture' : available ? gtaTypeLabel(asset.type) : 'unavailable') +
          (asset.source ? ' · ' + asset.source : '')));
        const action = gtaEl('button', '', isTexture ? 'Apply' : 'Place');
        action.disabled = !isTexture && !available;
        action.addEventListener('click', function () {
          if (isTexture) applyTextureToSelection(asset.texture || asset.key);
          else placeGtaAsset(asset);
        });
        row.appendChild(action);
        section.appendChild(row);
      });
      list.appendChild(section);
    });
    if (!shown) {
      list.appendChild(gtaEl('div', 'gtaEmpty',
        'No assets yet. Import generated JSON / GLB / PNG files, or run the DFF/TXD converter.'));
    }
  }

  function openGtaImportDialog() {
    refreshGtaCategoryFilter();
    renderGtaAssets();
    $('gtaImportDialog').hidden = false;
  }

  function applyGtaImport(data) {
    if (!data) return false;
    const counts = { models: 0, textures: 0, assets: 0 };
    const selectedTexture = state.selection && state.selection.kind === 'asset'
      ? (getSelectedObject() || {}).texture : null;
    const selectedModels = {};
    [ $('modelKey'), $('assetModel'), $('paintModel'), $('selModel') ].forEach(function (select) {
      if (select) selectedModels[select.id] = select.value;
    });

    if (data.textures && Object.keys(data.textures).length) {
      if (CC.AssetLoader && CC.AssetLoader.registerTextures) {
        CC.AssetLoader.registerTextures(data.textures);
      } else {
        Object.assign(CC.GeneratedAssets.textures, data.textures);
      }
      Object.assign(GTA.textures, data.textures);
      counts.textures = Object.keys(data.textures).length;
    }
    if (data.models && Object.keys(data.models).length) {
      if (CC.AssetLoader && CC.AssetLoader.registerModels) {
        CC.AssetLoader.registerModels(data.models);
      } else {
        Object.assign(MODEL_RECORDS, data.models);
      }
      Object.assign(GTA.models, data.models);
      counts.models = Object.keys(data.models).length;
    }
    if (Array.isArray(data.assets) && data.assets.length) {
      if (Array.isArray(data.categories) && data.categories.length) GTA.categories = data.categories;
      const seen = {};
      GTA.assets.forEach(function (asset) {
        seen[(asset.type || '') + '|' + (asset.key || asset.label || '')] = true;
      });
      data.assets.forEach(function (asset) {
        const id = (asset.type || '') + '|' + (asset.key || asset.label || '');
        if (seen[id]) return;
        seen[id] = true;
        GTA.assets.push(asset);
        counts.assets++;
      });
      const order = {};
      GTA.categories.forEach(function (cat, i) { order[cat.key] = i; });
      GTA.assets.sort(function (a, b) {
        const d = (order[a.type] == null ? 99 : order[a.type]) - (order[b.type] == null ? 99 : order[b.type]);
        return d || String(a.label || a.key || '').localeCompare(String(b.label || b.key || ''));
      });
    }
    if (counts.models) {
      refreshModelKeys();
      [ $('modelKey'), $('assetModel'), $('paintModel'), $('selModel') ].forEach(function (select) {
        if (!select) return;
        const previous = selectedModels[select.id];
        fillModelSelect(select, MODEL_RECORDS[previous] ? previous : MODEL_KEYS[0]);
      });
    }
    fillTextureSelect($('selTexture'), selectedTexture);
    refreshGtaCategoryFilter();
    renderGtaAssets();
    updateSelectionForm();
    if (CC.MapPreview3D && CC.MapPreview3D.refresh) CC.MapPreview3D.refresh();
    const parts = [];
    if (counts.models) parts.push(counts.models + ' models');
    if (counts.textures) parts.push(counts.textures + ' textures');
    if (counts.assets) parts.push(counts.assets + ' entries');
    const notice = data.notices && data.notices.length ? ' — ' + data.notices[0] : '';
    setMessage(parts.length ? 'Asset import: ' + parts.join(', ') + '.' + notice : 'No importable assets found.' + notice);
    return counts.models + counts.textures + counts.assets > 0;
  }

  function placeGtaAsset(asset) {
    const key = asset.key || asset.model;
    if (!MODEL_RECORDS[key]) {
      setMessage('That model is not registered in this session.');
      return;
    }
    $('gtaImportDialog').hidden = true;
    $('modelKey').value = key;
    $('modelScale').value = '1';
    setTool('model');
    setMessage('Click the map to place ' + (asset.label || modelLabel(key)) +
      ' (' + gtaTypeLabel(asset.type) + ').');
  }

  function applyTextureToSelection(textureKey) {
    const obj = getSelectedObject();
    const s = state.selection;
    if (!s || s.kind !== 'asset' || !obj ||
        !(obj.type === 'model' || obj.type === 'glb' || obj.type === 'gltf')) {
      setMessage('Select a placed model first, then apply this texture.');
      return;
    }
    if (!textureKey || !(CC.GeneratedAssets.textures || {})[textureKey]) {
      setMessage('That texture is not registered in this session.');
      return;
    }
    pushUndo('Apply Texture');
    obj.texture = textureKey;
    updateSelectionForm();
    render();
    if (CC.MapPreview3D && CC.MapPreview3D.refresh) CC.MapPreview3D.refresh();
    setMessage('Applied texture "' + textureLabel(textureKey) + '" to ' + (obj.name || 'selected model') + '.');
  }

  /* ---------- new asset dialog ---------- */
  const ASSET_LABELS = { building: 'Building', bridge: 'Bridge', tree: 'Tree', model: 'Model' };

  function askAssetDetails(type, defaultName, defaultModel) {
    return new Promise(function (resolve) {
      const dialog = $('assetDialog');
      const isModel = type === 'model';
      $('assetDialogType').textContent = (ASSET_LABELS[type] || 'Asset') + ' — describe what you are adding to the map.';
      assetDialogDefault = defaultName || ('Editor ' + (ASSET_LABELS[type] || 'Asset'));
      $('assetName').value = assetDialogDefault;
      $('assetDesc').value = '';
      $('assetGenerate').checked = false;
      $('assetPrompt').value = '';
      $('assetPrompt').oninput = function () {
        // Typing a prompt is the common path, so don't make people discover a
        // separate checkbox before the field will accept text.
        if ($('assetPrompt').value.trim()) $('assetGenerate').checked = true;
      };
      $('assetGenerate').onchange = function () {
        const on = !!$('assetGenerate').checked;
        if (on && !$('assetPrompt').value.trim()) {
          $('assetPrompt').value = $('assetDesc').value.trim();
        }
        if (on) setTimeout(function () { $('assetPrompt').focus(); }, 0);
      };
      $('assetModelRow').hidden = !isModel;
      if (isModel) fillModelSelect($('assetModel'), defaultModel || MODEL_KEYS[0]);
      dialog.hidden = false;
      assetDialogResolve = resolve;
      setTimeout(function () { $('assetName').focus(); $('assetName').select(); }, 0);
    });
  }

  function closeAssetDialog(result) {
    $('assetDialog').hidden = true;
    const resolve = assetDialogResolve;
    assetDialogResolve = null;
    if (resolve) resolve(result);
  }

  function submitAssetDialog() {
    const name = $('assetName').value.trim() || assetDialogDefault;
    const generate = !!$('assetGenerate').checked;
    const prompt = ($('assetPrompt').value || $('assetDesc').value).trim();
    if (generate && !prompt) {
      setMessage('Enter a detailed prompt before generating with Blender.');
      $('assetPrompt').focus();
      return;
    }
    closeAssetDialog({
      name: name,
      description: $('assetDesc').value.trim(),
      model: $('assetModel').value || MODEL_KEYS[0],
      generate: generate,
      prompt: generate ? prompt : '',
      key: 'ai_' + (slugify(name) || 'generated-asset')
    });
  }

  /* Place a pending generated model at the click position, download the prompt
     job, and show the exact local Blender 3.6 command needed to bake it. */
  function placeGeneratedAsset(info, at) {
    pushUndo('Place Generated Asset');
    const asset = {
      id: 'edit_' + Date.now(), type: 'model', model: info.key,
      name: info.name, description: info.description || info.prompt,
      prompt: info.prompt, x: at.x, z: at.z, y: 0, scale: 1, rot: 0,
      w: 8, l: 8, h: 6, generated: true
    };
    seatOnTerrain(asset, at.x, at.z, true);
    state.assets.push(asset);
    setSelectionRef({ kind: 'asset', index: state.assets.length - 1 });
    probeDirty();
    ensureModules();
    afterChange();

    const file = slugify(info.name || info.key) + '.aiasset.json';
    const out = 'capture/generated-' + slugify(info.key) + '.json';
    const job = { version: 1, key: info.key, name: info.name,
      description: info.description || '', prompt: info.prompt, asset: clone(asset) };
    downloadBlob(new Blob([JSON.stringify(job, null, 2)],
      { type: 'application/json' }), file);
    blenderGenerateCommand = 'node tools/blender-ai-asset.js generate ~/Downloads/' +
      file + ' --out ' + out;
    openBlenderDialog();
    setMessage('Placed "' + info.name + '" at X ' + at.x.toFixed(1) +
      ' / Z ' + at.z.toFixed(1) + '. Bake it with Blender, then import the result JSON.');
  }

  /* Import the JSON written by tools/blender-ai-asset.js. Registering the model
     makes it visible immediately in the 2D/3D preview without a page reload. */
  function applyGeneratedAsset(data) {
    if (!data || !data.models) {
      setMessage('That file is not a generated-model result.');
      return false;
    }
    const keys = Object.keys(data.models);
    if (!keys.length) {
      setMessage('Generated result contains no models.');
      return false;
    }
    if (CC.AssetLoader && CC.AssetLoader.registerModels) {
      CC.AssetLoader.registerModels(data.models);
    } else {
      Object.keys(data.models).forEach(function (key) { MODEL_RECORDS[key] = data.models[key]; });
    }
    refreshModelKeys();
    [ $('modelKey'), $('assetModel'), $('paintModel'), $('selModel') ].forEach(function (select) {
      if (select) fillModelSelect(select, keys[0]);
    });

    const asset = data.asset || (data.job && data.job.asset) || null;
    if (asset) {
      pushUndo('Import Generated Model');
      let index = -1;
      if (asset.id) index = state.assets.findIndex(function (a) { return a.id === asset.id; });
      if (index < 0 && asset.model) {
        index = state.assets.findIndex(function (a) { return a.model === asset.model && a.generated; });
      }
      const placed = clone(asset);
      placed.generated = true;
      placed.model = placed.model || keys[0];
      if (index >= 0) state.assets[index] = placed;
      else { index = state.assets.length; state.assets.push(placed); }
      setSelectionRef({ kind: 'asset', index: index });
      probeDirty();
      ensureModules();
      afterChange();
    }
    setMessage('Imported generated model: ' + modelLabel(keys[0]) + '. Drag it to fine-tune its position.');
    return true;
  }

  function syncNewGameMode() {
    const on = !!$('newGameMode').checked;
    $('gameNameRow').hidden = !on;
    $('newMapCreateBtn').textContent = on ? 'Create game project' : 'Create map';
    if (on && !$('gameName').value.trim()) {
      $('gameName').value = $('newMapName').value.trim() || 'New Game';
    }
  }

  function openNewMapDialog(standalone) {
    $('newMapName').value = state.gameName || 'New Map';
    $('newMapWidth').value = 860;
    $('newMapHeight').value = 740;
    $('newGameMode').checked = !!standalone;
    $('gameName').value = state.gameName || $('newMapName').value || 'New Game';
    syncNewGameMode();
    $('newMapDialog').hidden = false;
    setTimeout(function () {
      const field = standalone ? $('gameName') : $('newMapName');
      field.focus(); field.select();
    }, 0);
  }

  function createNewMap() {
    const width = Number($('newMapWidth').value);
    const height = Number($('newMapHeight').value);
    if (!isFinite(width) || !isFinite(height) || width < 100 || height < 100 || width > 4000 || height > 4000) {
      setMessage('Map size must be between 100 and 4000 world units.');
      return;
    }
    pushUndo('New Map');
    state.world = {
      minX: -width * 0.5, maxX: width * 0.5,
      minZ: -height * 0.5, maxZ: height * 0.5
    };
    state.newMap = true;
    state.standaloneGame = !!$('newGameMode').checked;
    state.gameName = state.standaloneGame
      ? ($('gameName').value.trim() || $('newMapName').value.trim() || 'New Game') : '';
    state.mapName = state.standaloneGame ? state.gameName : ($('newMapName').value.trim() || 'New Map');
    state.roads = [];
    state.buildings = [];
    state.landmarks = [];
    state.challenges = [];
    state.assets = [];
    state.missions = [];
    state.missionEditIndex = -1;
    state.elevation = { hills: [], points: [], grid: null };
    state.terrainAreas = [];
    state.terrainStack = ['water', 'beach', 'grass', 'dirt', 'rock', 'roads'];
    state.mergeGroups = [];
    state.prefabs = [];
    state.prefabInstances = [];
    state.activePrefabId = null;
    state.editingPrefabId = null;
    state.biomeMask = null;
    state.biomeStrokes = [];
    state.biomeMaskPngMeta = null;
    state.appliedPatchElevation = null;
    clearSelectionRefs();
    state.draft = null;
    state.trailerDraft = null;
    state.outlinerHidden = [];
    state.isolatedKeys = [];
    state.validationIssues = [];
    $('draftHint').hidden = true;
    $('newMapDialog').hidden = true;
    probeDirty();
    ensureModules();
    updateApplyButton();
    renderMissionList(); renderMissionWaypointList();
    buildTerrain();
    fitView();
    afterChange();
    setMessage(state.standaloneGame
      ? 'New game "' + state.gameName + '" created — ' + width + ' × ' + height + '. Use Create game folder to export it.'
      : 'New blank map "' + state.mapName + '" created — ' + width + ' × ' + height + '.');
  }

  /* ---------- UI plumbing ---------- */
  function setMessage(text) { $('message').textContent = text; }
  function updateZoomLabel() { $('zoomLabel').textContent = Math.round(state.view.scale * 100) + '%'; }
  function updateCounts() {
    $('counts').textContent = state.roads.length + ' roads · ' +
      (state.buildings.length + state.landmarks.length + state.assets.length) + ' assets · ' +
      state.trailerShots.length + ' shots';
  }

  function pointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { sx: e.clientX - rect.left, sy: e.clientY - rect.top };
  }

  function terrainBrushSettings() {
    const mode = ($('terrainBrushMode') && $('terrainBrushMode').value) || 'stampHill';
    const radius = Math.max(1, Number($('terrainBrushRadius') && $('terrainBrushRadius').value) || 40);
    const strength = Math.max(0.01, Math.min(1, (Number($('terrainBrushStrength') && $('terrainBrushStrength').value) || 50) / 100));
    const softness = Math.max(0, Math.min(1, (Number($('terrainBrushFalloff') && $('terrainBrushFalloff').value) || 70) / 100));
    const curve = ($('terrainBrushCurve') && $('terrainBrushCurve').value) || 'smoothstep';
    const height = Math.max(1, Number($('terrainBrushHeight') && $('terrainBrushHeight').value) || 12);
    const labels = {
      stampHill: 'Stamp Hill', raise: 'Raise', lower: 'Lower', smooth: 'Smooth',
      flatten: 'Flatten', paint_grass: 'Grass', paint_dirt: 'Dirt', paint_sand: 'Sand',
      paint_wetsand: 'Wet Sand', paint_rock: 'Rock'
    };
    return {
      mode: mode, radius: radius, strength: strength, softness: softness,
      curve: curve, height: height,
      biome: mode.indexOf('paint_') === 0 ? mode.slice(6) : null,
      label: labels[mode] || mode
    };
  }

  function applyTerrainBrushAt(wx, wz, drag, fixed) {
    const bs = fixed || terrainBrushSettings();
    if (!CC.EditorTerrain) return;
    if (bs.biome) {
      CC.EditorTerrain.stampBiome(state, wx, wz, bs.biome, bs.radius, bs.strength, bs.softness, bs.curve);
      probeDirty();
      return;
    }
    if (bs.mode === 'raise' || bs.mode === 'lower' || bs.mode === 'smooth' || bs.mode === 'flatten') {
      CC.EditorTerrain.sculptAt(state, wx, wz, bs.mode, {
        radius: bs.radius, strength: bs.strength, falloff: bs.softness, curve: bs.curve,
        target: bs.mode === 'flatten' && drag ? drag.flattenTarget : undefined
      });
      probeDirty();
    }
  }

  function computeSnappedWorld(pos, options) {
    const raw = screenToWorld(pos.sx, pos.sy);
    const opts = options || {};
    if (!CC.EditorSnapping) return { x: raw.x, z: raw.z, roadSnap: null, raw: raw };
    CC.EditorSnapping.ensure(state);
    const magnet = !!(opts.magnet && state.snap.roadSnap);
    const snapped = CC.EditorSnapping.snapPoint(state, raw.x, raw.z, {
      magnet: magnet,
      excludeRoad: opts.excludeRoad,
      radiusPx: opts.radiusPx,
      segmentPx: opts.segmentPx
    });
    snapped.raw = raw;
    return snapped;
  }

  function readDupOffset() {
    const ox = $('dupOffsetX') ? Number($('dupOffsetX').value) : NaN;
    const oz = $('dupOffsetZ') ? Number($('dupOffsetZ').value) : NaN;
    const x = Number.isFinite(ox) ? ox : (Number(state.duplicateOffset && state.duplicateOffset.x) || 2);
    const z = Number.isFinite(oz) ? oz : (Number(state.duplicateOffset && state.duplicateOffset.z) || 0);
    state.duplicateOffset = { x: x, z: z };
    return { x: x, z: z };
  }

  function translateRef(ref, obj, dx, dz) {
    if (!ref || !obj) return;
    if (ref.kind === 'mission') {
      const m = state.missions[ref.mission];
      obj.x = (Number(obj.x) || 0) + dx;
      obj.z = (Number(obj.z) || 0) + dz;
      if (m) clampMissionPoint(m, obj, ref.index);
    } else if (ref.kind === 'terrain') {
      obj.points = (obj.points || []).map(function (p) { return [p[0] + dx, p[1] + dz]; });
    } else if (ref.kind === 'road') {
      if (ref.vertex != null && obj.points && obj.points[ref.vertex]) {
        obj.points[ref.vertex] = [obj.points[ref.vertex][0] + dx, obj.points[ref.vertex][1] + dz];
      } else if (Array.isArray(obj.points)) {
        obj.points = obj.points.map(function (p) { return [p[0] + dx, p[1] + dz]; });
      }
    } else {
      obj.x = (Number(obj.x) || 0) + dx;
      obj.z = (Number(obj.z) || 0) + dz;
      seatOnTerrain(obj, obj.x, obj.z, false);
    }
  }

  function refExtent(ref, obj) {
    if (!ref || !obj) return null;
    if (ref.kind === 'terrain' || (ref.kind === 'road' && ref.vertex == null)) {
      const pts = obj.points || [];
      if (!pts.length) return null;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      pts.forEach(function (p) {
        if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
        if (p[1] < minZ) minZ = p[1]; if (p[1] > maxZ) maxZ = p[1];
      });
      return { minX: minX, maxX: maxX, minZ: minZ, maxZ: maxZ, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2 };
    }
    if (ref.kind === 'road' && ref.vertex != null) {
      const p = obj.points && obj.points[ref.vertex];
      if (!p) return null;
      return { minX: p[0], maxX: p[0], minZ: p[1], maxZ: p[1], cx: p[0], cz: p[1] };
    }
    if (ref.kind === 'mission') {
      const x = Number(obj.x) || 0, z = Number(obj.z) || 0;
      return { minX: x, maxX: x, minZ: z, maxZ: z, cx: x, cz: z };
    }
    if (ref.kind === 'hill') {
      const x = Number(obj.x) || 0, z = Number(obj.z) || 0, r = Number(obj.r) || 25;
      return { minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, cx: x, cz: z };
    }
    const x = Number(obj.x) || 0, z = Number(obj.z) || 0;
    let hw, hl;
    if (obj.type === 'tree') {
      hw = hl = 2.2 * (Number(obj.scale) || 1);
    } else if (obj.type === 'model' || obj.type === 'glb' || obj.type === 'gltf') {
      const fp = modelFootprint(obj);
      hw = fp ? fp.w * 0.5 : (Number(obj.w) || 4) * 0.5;
      hl = fp ? fp.l * 0.5 : (Number(obj.l) || 4) * 0.5;
    } else {
      hw = (Number(obj.w) || 8) * 0.5;
      hl = (Number(obj.l) || 8) * 0.5;
    }
    const rot = Number(obj.rot) || 0;
    const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
    const ex = hw * c + hl * s;
    const ez = hw * s + hl * c;
    return { minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, cx: x, cz: z };
  }

  function alignSelection(axis, mode) {
    const entries = getSelectionObjects().filter(function (e) { return refEditable(e.ref, e.obj); })
      .map(function (e) { return { ref: e.ref, obj: e.obj, ext: refExtent(e.ref, e.obj) }; })
      .filter(function (e) { return e.ext; });
    if (entries.length < 2) { setMessage('Select at least two movable objects to align.'); return; }
    const isX = axis === 'x';
    const key = isX ? 'cx' : 'cz';
    const minAll = Math.min.apply(null, entries.map(function (e) { return isX ? e.ext.minX : e.ext.minZ; }));
    const maxAll = Math.max.apply(null, entries.map(function (e) { return isX ? e.ext.maxX : e.ext.maxZ; }));
    let target;
    if (mode === 'min') target = minAll;
    else if (mode === 'max') target = maxAll;
    else target = (minAll + maxAll) * 0.5;
    pushUndo('Align ' + axis.toUpperCase() + ' ' + mode);
    entries.forEach(function (e) {
      const cur = mode === 'min' ? (isX ? e.ext.minX : e.ext.minZ)
        : mode === 'max' ? (isX ? e.ext.maxX : e.ext.maxZ)
          : (isX ? e.ext.cx : e.ext.cz);
      const diff = target - cur;
      translateRef(e.ref, e.obj, isX ? diff : 0, isX ? 0 : diff);
    });
    probeDirty();
    ensureModules();
    afterChange();
    setMessage('Aligned ' + entries.length + ' objects on ' + axis.toUpperCase() + ' (' + mode + ').');
  }

  function distributeSelection(axis) {
    const entries = getSelectionObjects().filter(function (e) { return refEditable(e.ref, e.obj); })
      .map(function (e) { return { ref: e.ref, obj: e.obj, ext: refExtent(e.ref, e.obj) }; })
      .filter(function (e) { return e.ext; });
    if (entries.length < 3) { setMessage('Select at least three movable objects to distribute.'); return; }
    const isX = axis === 'x';
    entries.sort(function (a, b) {
      return (isX ? a.ext.cx : a.ext.cz) - (isX ? b.ext.cx : b.ext.cz);
    });
    const first = isX ? entries[0].ext.cx : entries[0].ext.cz;
    const last = isX ? entries[entries.length - 1].ext.cx : entries[entries.length - 1].ext.cz;
    const step = (last - first) / (entries.length - 1);
    pushUndo('Distribute ' + axis.toUpperCase());
    for (let i = 1; i < entries.length - 1; i++) {
      const cur = isX ? entries[i].ext.cx : entries[i].ext.cz;
      const target = first + step * i;
      const diff = target - cur;
      translateRef(entries[i].ref, entries[i].obj, isX ? diff : 0, isX ? 0 : diff);
    }
    probeDirty();
    ensureModules();
    afterChange();
    setMessage('Distributed ' + entries.length + ' objects evenly along ' + axis.toUpperCase() + '.');
  }

  function nudgeSelection(dx, dz) {
    const entries = getSelectionObjects().filter(function (e) { return refEditable(e.ref, e.obj); });
    if (!entries.length) { setMessage('Select objects to nudge.'); return; }
    const label = 'Nudge ' + entries.length + ' Object' + (entries.length === 1 ? '' : 's');
    pushUndo(label);
    entries.forEach(function (e) { translateRef(e.ref, e.obj, dx, dz); });
    // Join road junctions after nudging vertices/roads.
    entries.forEach(function (e) {
      if (e.ref.kind === 'road' && CC.EditorRoads) CC.EditorRoads.joinJunctions(state, e.obj, e.ref.vertex != null ? e.ref.vertex : null);
    });
    probeDirty();
    ensureModules();
    afterChange();
    setMessage('Nudged ' + entries.length + ' object' + (entries.length === 1 ? '' : 's') +
      ' by (' + (dx >= 0 ? '+' : '') + dx.toFixed(2) + ', ' + (dz >= 0 ? '+' : '') + dz.toFixed(2) + ').');
  }

  function duplicateSelection(offsetX, offsetZ) {
    const entries = getSelectionObjects().filter(function (e) { return refEditable(e.ref, e.obj); });
    if (!entries.length) { setMessage('Select objects to duplicate.'); return; }
    const ox = Number.isFinite(Number(offsetX)) ? Number(offsetX) : 2;
    const oz = Number.isFinite(Number(offsetZ)) ? Number(offsetZ) : 0;
    pushUndo('Duplicate ' + entries.length + ' Object' + (entries.length === 1 ? '' : 's'));
    const newRefs = [];
    entries.forEach(function (entry) {
      const ref = entry.ref;
      const obj = entry.obj;
      if (ref.kind === 'mission') {
        const m = state.missions[ref.mission];
        if (!m) return;
        const wp = clone(obj);
        wp.x = (Number(wp.x) || 0) + ox;
        wp.z = (Number(wp.z) || 0) + oz;
        delete wp.prefabInstanceId; delete wp.prefabId; delete wp.prefabItemIndex;
        clampMissionPoint(m, wp, -1);
        m.actions.push(wp);
        newRefs.push({ kind: 'mission', mission: ref.mission, index: m.actions.length - 1 });
      } else if (ref.kind === 'hill') {
        if (!state.elevation) state.elevation = { hills: [], points: [], grid: null };
        if (!Array.isArray(state.elevation.hills)) state.elevation.hills = [];
        const h = clone(obj);
        h.x = (Number(h.x) || 0) + ox;
        h.z = (Number(h.z) || 0) + oz;
        delete h.prefabInstanceId; delete h.prefabId; delete h.prefabItemIndex;
        state.elevation.hills.push(h);
        newRefs.push({ kind: 'hill', index: state.elevation.hills.length - 1 });
      } else if (ref.kind === 'road') {
        const r = clone(obj);
        r.name = uniqueRoadName(((r.name || 'Road').replace(/\s+\d+$/, '')) + ' Copy');
        r.points = (r.points || []).map(function (p) { return [p[0] + ox, p[1] + oz]; });
        if (r.roadCurve && Array.isArray(r.roadCurve.controlPoints)) {
          r.roadCurve.controlPoints = r.roadCurve.controlPoints.map(function (p) { return [p[0] + ox, p[1] + oz]; });
        }
        if (CC.EditorRoads) CC.EditorRoads.ensureRoad(r);
        state.roads.push(r);
        newRefs.push({ kind: 'road', index: state.roads.length - 1 });
      } else if (ref.kind === 'terrain') {
        const a = clone(obj);
        a.id = 'terrain_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
        a.points = (a.points || []).map(function (p) { return [p[0] + ox, p[1] + oz]; });
        delete a.mergedGroupId;
        if (CC.EditorTerrain) CC.EditorTerrain.normalizeArea(a, state);
        state.terrainAreas.push(a);
        newRefs.push({ kind: 'terrain', index: state.terrainAreas.length - 1 });
      } else {
        const arr = ref.kind === 'asset' ? state.assets
          : ref.kind === 'landmark' ? state.landmarks : state.buildings;
        const a = clone(obj);
        if (a.id) a.id = (String(a.id).replace(/_[^_]+$/, '') || 'edit') + '_dup_' + Date.now().toString(36) + '_' + newRefs.length;
        a.x = (Number(a.x) || 0) + ox;
        a.z = (Number(a.z) || 0) + oz;
        delete a.prefabInstanceId; delete a.prefabId; delete a.prefabItemIndex;
        seatOnTerrain(a, a.x, a.z, true);
        arr.push(a);
        newRefs.push({ kind: ref.kind, index: arr.length - 1 });
      }
    });
    setSelectionRefs(newRefs);
    probeDirty();
    ensureModules();
    afterChange();
    setMessage('Duplicated ' + newRefs.length + ' object' + (newRefs.length === 1 ? '' : 's') +
      ' with offset (' + ox + ', ' + oz + ').');
  }

  function itemsInRect(sx0, sy0, sx1, sy1) {
    const minSx = Math.min(sx0, sx1), maxSx = Math.max(sx0, sx1);
    const minSy = Math.min(sy0, sy1), maxSy = Math.max(sy0, sy1);
    const found = [];
    const seen = {};
    function addRef(ref, obj) {
      if (!obj || !refEditable(ref, obj)) return;
      const k = refKey(ref);
      if (seen[k]) return;
      seen[k] = true;
      found.push(ref);
    }
    function circleHits(cx, cy, r) {
      const nx = Math.max(minSx, Math.min(cx, maxSx));
      const ny = Math.max(minSy, Math.min(cy, maxSy));
      return Math.hypot(cx - nx, cy - ny) <= r;
    }
    function testPointObject(kind, arr) {
      (arr || []).forEach(function (a, i) {
        if (!a || a.hidden) return;
        const ref = { kind: kind, index: i };
        if (!refEditable(ref, a)) return;
        const ext = refExtent(ref, a);
        if (!ext) return;
        const p = worldToScreen(ext.cx, ext.cz);
        const ex = Math.hypot(ext.maxX - ext.minX, ext.maxZ - ext.minZ) * 0.5 * state.view.scale;
        if (circleHits(p.x, p.y, Math.max(3, ex))) addRef(ref, a);
      });
    }
    testPointObject('asset', state.assets);
    testPointObject('building', state.buildings);
    testPointObject('landmark', state.landmarks);
    testPointObject('hill', (state.elevation && state.elevation.hills) || []);
    // Terrain polygons: vertices, bbox fully inside, or polygon centroid in rect.
    (state.terrainAreas || []).forEach(function (a, i) {
      const ref = { kind: 'terrain', index: i };
      if (!a || !refEditable(ref, a)) return;
      const pts = a.points || [];
      if (!pts.length) return;
      let tx0 = Infinity, ty0 = Infinity, tx1 = -Infinity, ty1 = -Infinity;
      let cx = 0, cy = 0, vertexIn = false;
      pts.forEach(function (p) {
        const s = worldToScreen(p[0], p[1]);
        cx += s.x; cy += s.y;
        if (s.x < tx0) tx0 = s.x; if (s.x > tx1) tx1 = s.x;
        if (s.y < ty0) ty0 = s.y; if (s.y > ty1) ty1 = s.y;
        if (s.x >= minSx && s.x <= maxSx && s.y >= minSy && s.y <= maxSy) vertexIn = true;
      });
      cx /= pts.length; cy /= pts.length;
      const bboxInside = tx0 >= minSx && tx1 <= maxSx && ty0 >= minSy && ty1 <= maxSy;
      const centroidIn = cx >= minSx && cx <= maxSx && cy >= minSy && cy <= maxSy;
      if (vertexIn || bboxInside || centroidIn) addRef(ref, a);
    });
    // Roads: any sample point or endpoint in rect.
    (state.roads || []).forEach(function (road, i) {
      const ref = { kind: 'road', index: i };
      if (!road || !refEditable(ref, road)) return;
      const samples = CC.EditorRoads ? CC.EditorRoads.sampleRoad(road, { step: 8 }) : (road.points || []).map(function (p) { return { x: p[0], z: p[1] }; });
      for (let k = 0; k < samples.length; k++) {
        const s = worldToScreen(samples[k].x, samples[k].z);
        if (s.x >= minSx && s.x <= maxSx && s.y >= minSy && s.y <= maxSy) { addRef(ref, road); break; }
      }
    });
    // Mission waypoints.
    (state.missions || []).forEach(function (m, mi) {
      (m.actions || []).forEach(function (wp, wi) {
        const ref = { kind: 'mission', mission: mi, index: wi };
        if (!refEditable(ref, wp)) return;
        const s = worldToScreen(missionNumber(wp.x, 0), missionNumber(wp.z, 0));
        if (s.x >= minSx && s.x <= maxSx && s.y >= minSy && s.y <= maxSy) addRef(ref, wp);
      });
    });
    return found;
  }

  function updateProbeReadout() {
    const box = $('probeReadout');
    if (!box) return;
    if (!state.probeOverlay || previewMode || !state.mouse.inside || !CC.EditorTerrain) {
      box.hidden = true;
      return;
    }
    const probe = CC.EditorTerrain.probeAt(state, state.mouse.wx, state.mouse.wz);
    const depthText = probe.clearance >= 0
      ? '+' + probe.clearance.toFixed(2) + ' m above water'
      : probe.clearance.toFixed(2) + ' m (depth ' + probe.depth.toFixed(2) + ' m)';
    const warn = probe.clearance < 0 || (probe.waterMask && probe.clearance > 0.25);
    const maskLine = probe.waterMask.toFixed(2) +
      ' (game ' + probe.waterMaskGame.toFixed(2) + ' · water poly ' + probe.waterMaskPoly.toFixed(2) + ')';
    box.innerHTML =
      '<b>X</b> ' + probe.x.toFixed(2) + '  <b>Y</b> ' + probe.y.toFixed(2) + '  <b>Z</b> ' + probe.z.toFixed(2) + '\n' +
      'Terrain Elevation : ' + probe.terrainElevation.toFixed(2) + ' m\n' +
      'Water Level       : ' + probe.waterLevel.toFixed(2) + ' m\n' +
      'Depth / Clearance : ' + (warn ? '<span class="warn">' + depthText + '</span>' : depthText) + '\n' +
      'Assigned Biome    : ' + (probe.biomeLabel || probe.biome) + (probe.painted ? ' (painted ' + Math.round(probe.painted.strength * 100) + '%)' : '') + '\n' +
      'Water Mask Value  : ' + maskLine;
    box.hidden = false;
    const wrap = $('canvasWrap');
    const maxX = (wrap ? wrap.clientWidth : 800) - 252;
    const maxY = (wrap ? wrap.clientHeight : 600) - 132;
    box.style.left = Math.max(8, Math.min(maxX, state.mouse.sx + 18)) + 'px';
    box.style.top = Math.max(8, Math.min(maxY, state.mouse.sy + 18)) + 'px';
  }

  function toggleProbeOverlay(force) {
    state.probeOverlay = force == null ? !state.probeOverlay : !!force;
    if (probeRefreshTimer) { clearTimeout(probeRefreshTimer); probeRefreshTimer = null; }
    const btn = $('probeBtn');
    if (btn) btn.classList.toggle('on', state.probeOverlay);
    if (state.probeOverlay && previewMode) setPreviewMode(false);
    if (CC.EditorTerrain) CC.EditorTerrain.buildProbeCanvas(state, { force: true });
    state.probeDirty = false;
    render();
    setMessage(state.probeOverlay
      ? 'Terrain & Water Probe ON — move the cursor for live X/Y/Z, elevation, depth, biome and water mask readout.'
      : 'Terrain & Water Probe OFF.');
  }

  function startTestFromHere() {
    if (!CC.MapPreview3D || !CC.MapPreview3D.available) {
      setMessage('3D preview is unavailable — cannot start Test From Here.');
      return;
    }
    let x = null, z = null;
    const sel = getSelectionObjects()[0];
    if (sel && sel.obj && sel.obj.x != null && sel.obj.z != null) {
      x = Number(sel.obj.x) || 0;
      z = Number(sel.obj.z) || 0;
    } else if (state.mouse.inside && CC.EditorSnapping) {
      const raw = screenToWorld(state.mouse.sx, state.mouse.sy);
      x = raw.x; z = raw.z;
    }
    if (x == null) {
      x = (state.world.minX + state.world.maxX) * 0.5;
      z = (state.world.minZ + state.world.maxZ) * 0.5;
    }
    if (previewMode && CC.MapPreview3D.isPlaytesting && CC.MapPreview3D.isPlaytesting()) {
      CC.MapPreview3D.stopPlaytest();
    }
    if (!previewMode) setPreviewMode(true);
    const yaw = sel && sel.obj && Number.isFinite(Number(sel.obj.rot)) &&
      (sel.ref.kind === 'asset' || sel.ref.kind === 'building' || sel.ref.kind === 'landmark')
      ? Math.PI - Number(sel.obj.rot) : undefined;
    CC.MapPreview3D.startPlaytest(x, z, { mode: 'walk', yaw: yaw });
    setMessage('Test From Here started at X ' + x.toFixed(1) + ' / Z ' + z.toFixed(1) +
      ' — WASD/Arrows move, drag look, Shift sprint, F toggle Walk/Drive, Esc exits.');
  }

  function syncPerfUI() {
    const perf = state.previewPerf || {};
    const f = $('perfFrustum'); if (f) f.checked = perf.frustumCulling !== false;
    const d = $('perfDistance'); if (d) d.checked = !!perf.distanceCulling;
    const dv = $('perfDistanceVal'); if (dv) dv.value = String(Number(perf.distance) || 650);
    const l = $('perfLod'); if (l) l.checked = !!perf.lodProxies;
    const bake = $('bakeElevationOnExport'); if (bake) bake.checked = !!state.bakeElevationOnExport;
    if (CC.MapPreview3D && CC.MapPreview3D.setPerformance) {
      CC.MapPreview3D.setPerformance(Object.assign({}, state.previewPerf));
    }
  }

  function activateSidebarTab(tab) {
    document.querySelectorAll('#sidebarTabs .tabBtn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    document.querySelectorAll('#sidebar .sidePanel').forEach(function (p) {
      p.classList.toggle('active', p.dataset.panel === tab);
    });
  }

  function initSidebarTabs() {
    document.querySelectorAll('#sidebarTabs .tabBtn').forEach(function (btn) {
      btn.addEventListener('click', function () { activateSidebarTab(btn.dataset.tab); });
    });
  }

  function initTerrainToolUI() {
    const bindOut = function (id, outId, fmt) {
      const el = $(id), out = $(outId);
      if (!el) return;
      const upd = function () { if (out) out.textContent = fmt ? fmt(el.value) : el.value; };
      el.addEventListener('input', function () {
        upd();
        if (state.tool === 'hill') setTool('hill');
      });
      upd();
    };
    bindOut('terrainBrushRadius', 'terrainBrushRadiusOut', function (v) { return v + 'm'; });
    bindOut('terrainBrushStrength', 'terrainBrushStrengthOut', function (v) { return v + '%'; });
    bindOut('terrainBrushFalloff', 'terrainBrushFalloffOut', function (v) { return v + '%'; });
    const modeEl = $('terrainBrushMode');
    if (modeEl) {
      const upd = function () {
        const row = $('terrainBrushHeightRow');
        if (row) row.hidden = modeEl.value !== 'stampHill';
        if (state.tool === 'hill') setTool('hill');
        render();
      };
      modeEl.addEventListener('change', upd);
      upd();
    }
    const toolBtn = $('terrainBrushToolBtn');
    if (toolBtn) toolBtn.addEventListener('click', function () {
      if (previewMode) setPreviewMode(false);
      setTool('hill');
    });
    const mergeBtn = $('mergeTerrainBtn');
    if (mergeBtn) mergeBtn.addEventListener('click', mergeSimilarTerrainAreas);
    const stackBtn = $('applyStackOrderBtn');
    if (stackBtn) stackBtn.addEventListener('click', function () {
      if (!CC.EditorTerrain) return;
      const order = CC.EditorTerrain.sortedAreaIndices(state);
      pushUndo('Apply Terrain Stack Order');
      state.terrainAreas = order.map(function (i) { return state.terrainAreas[i]; });
      probeDirty();
      ensureModules();
      afterChange();
      setMessage('Terrain polygons sorted into the non-destructive layer stack order.');
    });
    const bakeBiome = $('bakeBiomeBtn');
    if (bakeBiome) bakeBiome.addEventListener('click', function () {
      if (!CC.EditorTerrain) return;
      if (!state.biomeMask || !state.biomeMask.revision) {
        setMessage('No painted biome mask to bake. Use a Biome Paint mode with the Terrain Brush first.');
        return;
      }
      pushUndo('Bake Biome Paint to Terrain Polygons');
      const n = CC.EditorTerrain.bakeBiomeMaskToAreas(state);
      probeDirty();
      ensureModules();
      afterChange();
      setMessage(n ? 'Baked biome paint into ' + n + ' terrain polygon(s).' : 'Biome mask had no cells above threshold.');
    });
    const bakeTerrain = $('bakeTerrainBtn');
    if (bakeTerrain) bakeTerrain.addEventListener('click', function () {
      if (!CC.EditorTerrain) return;
      pushUndo('Bake Terrain Stack + Elevation');
      if (state.biomeMask && state.biomeMask.revision) {
        CC.EditorTerrain.bakeBiomeMaskToAreas(state);
      }
      const grid = CC.EditorTerrain.bakeElevationGrid(state);
      state.elevation = { hills: [], points: [], grid: grid };
      state.bakeElevationOnExport = true;
      probeDirty();
      ensureModules();
      afterChange();
      if (CC.EditorSnapping && CC.EditorSnapping.syncUI) CC.EditorSnapping.syncUI();
      setMessage('Baked terrain stack and elevation into export grid (' + grid.width + '×' + grid.height + ' @ ' + grid.cell + 'm).');
    });
  }

  function initDataPanel() {
    const ctx = editorCtx;
    const wire = function (btnId, inputId, handler) {
      const btn = $(btnId), input = $(inputId);
      if (btn && input) btn.addEventListener('click', function () { input.click(); });
      if (input) input.addEventListener('change', async function () {
        const file = input.files && input.files[0];
        input.value = '';
        if (!file) return;
        try { await handler(file); }
        catch (e) { setMessage('Import failed: ' + (e && e.message ? e.message : e)); }
      });
    };
    const ej = $('exportJsonBtn');
    if (ej) ej.addEventListener('click', downloadCurrentPatchJSON);
    const eh = $('exportHeightmapBtn');
    if (eh) eh.addEventListener('click', function () { if (CC.EditorSchema) CC.EditorSchema.exportHeightmapPng(ctx); });
    wire('importHeightmapBtn', 'heightmapInput', async function (file) {
      await CC.EditorSchema.importHeightmapPng(ctx, file);
      if (CC.MapPreview3D && CC.MapPreview3D.refresh) CC.MapPreview3D.refresh();
    });
    const eb = $('exportBiomePngBtn');
    if (eb) eb.addEventListener('click', function () { if (CC.EditorSchema) CC.EditorSchema.exportBiomeMaskPng(ctx); });
    wire('importBiomePngBtn', 'biomeInput', async function (file) {
      await CC.EditorSchema.importBiomeMaskPng(ctx, file);
    });
    const ep = $('exportPlacementBtn');
    if (ep) ep.addEventListener('click', function () { if (CC.EditorSchema) CC.EditorSchema.exportPlacementGLTF(ctx); });
    const eg = $('exportGlbPlacementBtn');
    if (eg) eg.addEventListener('click', function () { if (CC.EditorSchema) CC.EditorSchema.exportPlacementGLB(ctx); });
    wire('importPlacementBtn', 'placementInput', async function (file) {
      await CC.EditorSchema.importPlacementMetadata(ctx, file);
    });
    const bake = $('bakeElevationOnExport');
    if (bake) bake.addEventListener('change', function () {
      state.bakeElevationOnExport = !!bake.checked;
      setMessage(state.bakeElevationOnExport
        ? 'Export will bake elevation, terrain-polygon elevation and falloff curves into elevation.grid.'
        : 'Export will keep elevation zones/hills as authored (runtime quadratic falloff).');
    });
    // Viewport performance controls.
    const updatePerf = function () {
      state.previewPerf = {
        frustumCulling: !!($('perfFrustum') && $('perfFrustum').checked),
        distanceCulling: !!($('perfDistance') && $('perfDistance').checked),
        distance: Math.max(40, Number($('perfDistanceVal') && $('perfDistanceVal').value) || 650),
        lodProxies: !!($('perfLod') && $('perfLod').checked),
        lodDistance: Number(state.previewPerf && state.previewPerf.lodDistance) || 220
      };
      if (CC.MapPreview3D && CC.MapPreview3D.setPerformance) {
        CC.MapPreview3D.setPerformance(Object.assign({}, state.previewPerf));
      }
    };
    ['perfFrustum', 'perfDistance', 'perfDistanceVal', 'perfLod'].forEach(function (id) {
      const el = $(id);
      if (el) el.addEventListener('change', function () { updatePerf(); setMessage('3D viewport performance options updated.'); });
    });
    // Probe / playtest buttons.
    const probeBtn = $('probeBtn');
    if (probeBtn) probeBtn.addEventListener('click', function () { toggleProbeOverlay(); });
    const playBtn = $('playtestBtn');
    if (playBtn) playBtn.addEventListener('click', startTestFromHere);
    const playSide = $('playtestSideBtn');
    if (playSide) playSide.addEventListener('click', startTestFromHere);
    if (CC.MapPreview3D && CC.MapPreview3D.setPlaytestHandler) {
      CC.MapPreview3D.setPlaytestHandler(function (active) {
        if (active) setMessage('Test From Here active — WASD/Arrows move, drag look, Shift sprint, F toggle Walk/Drive, Esc exits.');
        else {
          setMessage('Test From Here ended.');
          if (previewMode) $('toolHint').textContent = CC.MapPreview3D.hintText || '';
        }
      });
    }
    syncPerfUI();
  }

  function createEditorCtx() {
    return {
      CC: CC, $: $, canvas: canvas,
      getState: function () { return state; },
      render: render,
      buildTerrain: buildTerrain,
      pushUndo: pushUndo,
      undo: undo,
      redo: redo,
      setMessage: setMessage,
      getSelectionRefs: getSelectionRefs,
      setSelectionRef: setSelectionRef,
      setSelectionRefs: setSelectionRefs,
      clearSelectionRefs: clearSelectionRefs,
      getObjectByRef: getObjectByRef,
      getSelectedObject: getSelectedObject,
      refKey: refKey,
      applySelection: applySelection,
      afterChange: afterChange,
      afterSelectionChange: afterSelectionChange,
      refreshPanels: refreshPanels,
      probeDirty: probeDirty,
      focusPosition: focusPosition,
      terrainHeightAt: terrainHeightAt,
      modelFootprint: modelFootprint,
      downloadBlob: downloadBlob,
      newMission: newMission,
      clampMissionPoint: clampMissionPoint,
      getHistoryTimeline: getHistoryTimeline,
      jumpHistory: jumpHistory,
      revertMergeGroup: revertMergeGroup,
      setTool: setTool,
      toggleProbeOverlay: toggleProbeOverlay,
      alignSelection: alignSelection,
      distributeSelection: distributeSelection,
      duplicateSelection: duplicateSelection,
      nudgeSelection: nudgeSelection
    };
  }

  function initEditorModules() {
    editorCtx = createEditorCtx();
    CC.EditorDebug = {
      getState: function () { return state; },
      getCtx: function () { return editorCtx; },
      patchData: function () { return patchData(); },
      history: { undo: undo, redo: redo, jump: jumpHistory }
    };
    ensureModules();
    initSidebarTabs();
    if (CC.EditorSnapping) CC.EditorSnapping.bindUI(editorCtx);
    if (CC.EditorLayers) CC.EditorLayers.renderPanel(editorCtx);
    if (CC.EditorInspector) CC.EditorInspector.init(editorCtx);
    if (CC.EditorPrefabs) CC.EditorPrefabs.init(editorCtx);
    if (CC.EditorOutliner) CC.EditorOutliner.init(editorCtx);
    if (CC.EditorHistory) CC.EditorHistory.init(editorCtx);
    if (CC.EditorValidation) CC.EditorValidation.init(editorCtx);
    initTerrainToolUI();
    initDataPanel();
    renderTerrainPanels();
  }

  function snap(p) {
    if (CC.EditorSnapping) {
      const s = CC.EditorSnapping.snapPoint(state, p.x, p.z, { magnet: false });
      return { x: s.x, z: s.z };
    }
    if (!state.spaceDown) return p;
    return { x: Math.round(p.x / 5) * 5, z: Math.round(p.z / 5) * 5 };
  }

  function beginSelectionDrag(world, pos) {
    const refs = getSelectionRefs().filter(function (r) { return refEditable(r, getObjectByRef(r)); });
    const bases = [];
    refs.forEach(function (r) {
      const o = getObjectByRef(r);
      if (!o) return;
      if (r.kind === 'terrain') {
        bases.push({ ref: r, obj: o, points: clone(o.points || []) });
      } else if (r.kind === 'road') {
        if (r.vertex != null && o.points && o.points[r.vertex]) {
          bases.push({ ref: r, obj: o, isVertex: true, vertex: r.vertex, px: o.points[r.vertex][0], pz: o.points[r.vertex][1] });
        } else {
          bases.push({ ref: r, obj: o, points: clone(o.points || []) });
        }
      } else if (r.kind === 'mission') {
        bases.push({ ref: r, obj: o, x: missionNumber(o.x, 0), z: missionNumber(o.z, 0) });
      } else {
        bases.push({ ref: r, obj: o, x: Number(o.x) || 0, z: Number(o.z) || 0 });
      }
    });
    state.drag = { type: 'selectionMove', start: world, bases: bases, undoPushed: false, moved: false };
    return bases.length > 0;
  }

  function hasLockedLayer(id) {
    return !!(CC.EditorLayers && CC.EditorLayers.isLocked(state, id));
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (document.activeElement && document.activeElement !== document.body &&
        document.activeElement.blur) document.activeElement.blur();
    const pos = pointerPos(e);
    const rawWorld = screenToWorld(pos.sx, pos.sy);
    const useMagnet = state.snap && state.snap.roadSnap &&
      (state.tool === 'road' || state.tool === 'prefabStamp');
    const snapped = computeSnappedWorld(pos, { magnet: useMagnet });
    const world = { x: snapped.x, z: snapped.z };
    state.mouse.sx = pos.sx; state.mouse.sy = pos.sy;
    state.mouse.wx = world.x; state.mouse.wz = world.z;
    state.mouse.snap = snapped.roadSnap || null;
    state.mouse.inside = true;
    canvas.setPointerCapture(e.pointerId);

    if (e.button === 1 || state.spaceDown || state.tool === 'pan') {
      state.drag = { type: 'pan', sx: pos.sx, sy: pos.sy, tx: state.view.tx, ty: state.view.ty };
      canvas.classList.add('panning');
      return;
    }
    if (e.button !== 0) return;

    if (state.tool === 'select') {
      const mh = hitMissionWaypoint(pos.sx, pos.sy);
      if (mh) {
        if (e.shiftKey) {
          setSelectionRef(mh, { additive: true });
          afterSelectionChange();
          return;
        }
        setSelectionRef(mh);
        const wp = getObjectByRef(mh);
        state.drag = { type: 'mission', start: world, ox: wp.x, oz: wp.z,
          mission: mh.mission, index: mh.index, undoPushed: false };
        afterSelectionChange();
        return;
      }
      const rh = hitRoadHandle(pos.sx, pos.sy);
      if (rh) {
        setSelectionRef(rh.ref);
        state.drag = { type: 'roadHandle', roadIndex: rh.roadIndex, handle: rh.handle,
          start: world, undoPushed: false };
        afterSelectionChange();
        return;
      }
      const v = hitRoadVertex(pos.sx, pos.sy);
      if (v) {
        if (e.shiftKey) {
          setSelectionRef(v, { additive: true });
          afterSelectionChange();
          return;
        }
        setSelectionRef(v);
        const road = state.roads[v.index];
        const p = road && road.points && road.points[v.vertex];
        state.drag = { type: 'vertex', roadIndex: v.index, vertex: v.vertex,
          start: world, grabX: (p ? p[0] : world.x) - world.x, grabZ: (p ? p[1] : world.z) - world.z,
          undoPushed: false };
        afterSelectionChange();
        return;
      }
      const hHit = hitHill(pos.sx, pos.sy);
      if (hHit) {
        if (e.shiftKey) { setSelectionRef(hHit, { additive: true }); afterSelectionChange(); return; }
        const wasSelected = getSelectionRefs().some(function (r) { return refKey(r) === refKey(hHit); });
        if (!wasSelected || getSelectionRefs().length <= 1) setSelectionRef(hHit);
        beginSelectionDrag(world, pos);
        afterSelectionChange();
        return;
      }
      const a = hitAsset(pos.sx, pos.sy);
      if (a) {
        if (e.shiftKey) { setSelectionRef(a, { additive: true }); afterSelectionChange(); return; }
        const wasSelected = getSelectionRefs().some(function (r) { return refKey(r) === refKey(a); });
        if (!wasSelected || getSelectionRefs().length <= 1) setSelectionRef(a);
        beginSelectionDrag(world, pos);
        afterSelectionChange();
        return;
      }
      const issue = hitValidationIssue(pos.sx, pos.sy);
      if (issue) {
        if (CC.EditorValidation) CC.EditorValidation.focusIssue(editorCtx, issue);
        return;
      }
      const tHit = hitTerrain(pos.sx, pos.sy, e.altKey);
      if (tHit) {
        if (e.shiftKey) { setSelectionRef(tHit, { additive: true }); afterSelectionChange(); return; }
        const wasSelected = getSelectionRefs().some(function (r) { return refKey(r) === refKey(tHit); });
        if (!wasSelected || getSelectionRefs().length <= 1) setSelectionRef(tHit);
        beginSelectionDrag(world, pos);
        afterSelectionChange();
        return;
      }
      // Empty space: start a marquee box-select drag.
      state.drag = { type: 'marquee', sx: pos.sx, sy: pos.sy, cx: pos.sx, cy: pos.sy,
        additive: e.shiftKey };
      render();
      return;
    }

    if (state.tool === 'road') {
      if (hasLockedLayer('roads')) { setMessage('Roads layer is locked.'); return; }
      const s = computeSnappedWorld(pos, { magnet: true });
      world.x = s.x; world.z = s.z;
      state.mouse.wx = world.x; state.mouse.wz = world.z;
      state.mouse.snap = s.roadSnap || null;
      if (!state.draft) state.draft = [];
      const last = state.draft[state.draft.length - 1];
      if (!last || Math.hypot(last[0] - world.x, last[1] - world.z) > 0.25) {
        state.draft.push([world.x, world.z]);
      }
      $('draftHint').hidden = false;
      $('draftHint').textContent = state.draft.length + ' point(s) — double-click or Enter to finish' +
        (s.roadSnap ? ' · snapped to road ' + s.roadSnap.kind : '');
      render();
      return;
    }

    if (state.tool === 'roadErase') {
      const hit = hitRoadSegment(pos.sx, pos.sy);
      if (!hit) { setMessage('No road under the cursor.'); return; }
      if (e.shiftKey || state.roads[hit.index].closed) {
        pushUndo('Delete Road');
        state.roads.splice(hit.index, 1);
        clearSelectionRefs();
        setMessage('Road deleted.');
        ensureModules();
        afterChange();
      } else {
        splitRoad(hit);
      }
      return;
    }

    if (state.tool === 'mission') {
      if (hasLockedLayer('missions')) { setMessage('Missions/Triggers layer is locked.'); return; }
      const hit = hitMissionWaypoint(pos.sx, pos.sy);
      if (hit) {
        const wp = state.missions[hit.mission].actions[hit.index];
        setSelectionRef(hit);
        state.missionEditIndex = hit.mission;
        state.drag = { type: 'mission', start: world, ox: wp.x, oz: wp.z,
          mission: hit.mission, index: hit.index, undoPushed: false };
        afterSelectionChange();
        return;
      }
      addMissionWaypoint(world.x, world.z);
      return;
    }

    if (state.tool === 'trailer') {
      if (!state.trailerDraft || state.trailerDraft.finish) {
        state.trailerDraft = { start: { x: world.x, z: world.z }, finish: null, vehicle: 'coupe', mode: 'road' };
        setMessage('Trailer start set — click the finish point.');
      } else {
        state.trailerDraft.finish = { x: world.x, z: world.z };
        openShotDialog(-1);
        return;
      }
      render();
      return;
    }

    if (state.tool === 'building' || state.tool === 'bridge') {
      state.drag = { type: 'shape', tool: state.tool, anchor: world, current: world };
      render();
      return;
    }

    if (state.tool === 'paint') {
      pushUndo('Paint Brush');
      state.drag = { type: 'paint', last: { x: world.x, z: world.z }, count: 0, index: 1 };
      stampBrushAt(world.x, world.z, state.drag.index++);
      state.drag.count++;
      render();
      return;
    }

    if (state.tool === 'land' || state.tool === 'grass' || state.tool === 'beach' || state.tool === 'water') {
      if (hasLockedLayer('terrain')) { setMessage('Terrain Polygons layer is locked.'); return; }
      if (!state.draft) {
        state.draft = { kind: 'terrain', type: state.tool, points: [] };
      }
      const pts = state.draft.points;
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(last[0] - world.x, last[1] - world.z) > 0.25) {
        pts.push([world.x, world.z]);
      }
      $('draftHint').hidden = false;
      $('draftHint').textContent = state.draft.type.toUpperCase() + ': ' + pts.length + ' point(s) — double-click or Enter to finish, Esc to cancel';
      render();
      return;
    }

    if (state.tool === 'magicSelect') {
      setMessage('Magic select: double-click an area to select connected terrain. Then press G/W/B/L/T to fill, or Esc to clear.');
      return;
    }

    if (state.tool === 'hill') {
      const bs = terrainBrushSettings();
      if (bs.mode === 'stampHill') {
        if (hasLockedLayer('elevation')) { setMessage('Hills/Elevation layer is locked.'); return; }
        pushUndo('Place Hill');
        if (!state.elevation) state.elevation = { hills: [], points: [], grid: null };
        if (!Array.isArray(state.elevation.hills)) state.elevation.hills = [];
        const hill = { x: world.x, z: world.z, r: bs.radius, h: bs.height, falloffCurve: bs.curve, edgeFalloff: 0 };
        state.elevation.hills.push(hill);
        setSelectionRef({ kind: 'hill', index: state.elevation.hills.length - 1 });
        probeDirty();
        ensureModules();
        afterChange();
        setMessage('Hill placed (+' + bs.height + 'm, r ' + bs.radius + 'm).');
        return;
      }
      if (bs.biome && hasLockedLayer('terrain')) { setMessage('Terrain Polygons layer is locked.'); return; }
      if (!bs.biome && hasLockedLayer('elevation')) { setMessage('Hills/Elevation layer is locked.'); return; }
      pushUndo(bs.biome ? 'Paint Biome: ' + bs.label : 'Sculpt Terrain: ' + bs.label);
      state.drag = {
        type: 'terrainBrush', mode: bs.mode, fixed: bs,
        last: { x: world.x, z: world.z },
        flattenTarget: bs.mode === 'flatten' ? terrainHeightAt(world.x, world.z) : null,
        count: 0
      };
      applyTerrainBrushAt(world.x, world.z, state.drag, bs);
      state.drag.count++;
      probeDirty();
      render();
      return;
    }

    if (state.tool === 'tree') {
      const at = { x: world.x, z: world.z };
      askAssetDetails('tree', 'Editor Tree').then(function (info) {
        if (!info) { setMessage('Asset creation cancelled.'); return; }
        if (info.generate) { placeGeneratedAsset(info, at); return; }
        pushUndo('Place Tree');
        const asset = {
          id: 'edit_' + Date.now(), type: 'tree', name: info.name,
          description: info.description, x: at.x, z: at.z,
          scale: Number($('treeScale').value) || 1
        };
        seatOnTerrain(asset, at.x, at.z, true);
        state.assets.push(asset);
        setSelectionRef({ kind: 'asset', index: state.assets.length - 1 });
        probeDirty();
        ensureModules();
        afterChange();
        setMessage('Tree placed.');
      });
      return;
    }

    if (state.tool === 'model') {
      const at = { x: world.x, z: world.z };
      const key = $('modelKey').value || MODEL_KEYS[0];
      askAssetDetails('model', 'Editor ' + modelLabel(key), key).then(function (info) {
        if (!info) { setMessage('Asset creation cancelled.'); return; }
        if (info.generate) { placeGeneratedAsset(info, at); return; }
        pushUndo('Place Model');
        const chosen = info.model || key;
        const scale = Math.max(0.05, Number($('modelScale').value) || 1);
        const asset = {
          id: 'edit_' + Date.now(), type: 'model', model: chosen,
          name: info.name, description: info.description,
          x: at.x, z: at.z, y: 0, scale: scale, rot: 0
        };
        const fp = modelFootprint(asset);
        if (fp) { asset.w = fp.w; asset.l = fp.l; asset.h = fp.h; }
        if (info.color != null) asset.color = info.color;
        seatOnTerrain(asset, at.x, at.z, true);
        state.assets.push(asset);
        setSelectionRef({ kind: 'asset', index: state.assets.length - 1 });
        probeDirty();
        ensureModules();
        afterChange();
        setMessage('Model placed: ' + modelLabel(chosen) + '.');
      });
      return;
    }

    if (state.tool === 'prefabStamp') {
      if (!state.activePrefabId) { setMessage('Select a prefab in the Prefabs tab first.'); return; }
      if (hasLockedLayer('prefabs')) { setMessage('Prefabs layer is locked.'); return; }
      if (CC.EditorPrefabs) {
        CC.EditorPrefabs.stamp(editorCtx, state.activePrefabId, world.x, world.z, {});
      }
      return;
    }

    if (state.tool === 'assetErase') {
      const a = hitAsset(pos.sx, pos.sy);
      if (!a) { setMessage('No asset under the cursor.'); return; }
      setSelectionRef(a);
      deleteSelection();
    }
  });

  canvas.addEventListener('pointermove', function (e) {
    const pos = pointerPos(e);
    const d = state.drag;
    const useMagnet = state.snap && state.snap.roadSnap &&
      (state.tool === 'road' || state.tool === 'prefabStamp' ||
        (d && (d.type === 'vertex' || d.type === 'roadHandle')));
    const snapped = computeSnappedWorld(pos, {
      magnet: useMagnet,
      excludeRoad: d && d.type === 'vertex' ? d.roadIndex : undefined
    });
    const world = { x: snapped.x, z: snapped.z };
    state.mouse.sx = pos.sx; state.mouse.sy = pos.sy;
    state.mouse.wx = world.x; state.mouse.wz = world.z;
    state.mouse.snap = snapped.roadSnap || null;
    state.mouse.inside = true;
    $('coord').textContent = 'X ' + world.x.toFixed(1) + '   Y ' + terrainHeightAt(world.x, world.z).toFixed(1) + '   Z ' + world.z.toFixed(1);

    // Freehand terrain drawing: append points while dragging.
    if (!state.drag && state.draft && state.draft.kind === 'terrain' && (e.buttons & 1)) {
      const pts = state.draft.points;
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(last[0] - world.x, last[1] - world.z) > 1.5) {
        pts.push([world.x, world.z]);
        $('draftHint').hidden = false;
        $('draftHint').textContent = state.draft.type.toUpperCase() + ': ' + pts.length + ' point(s) — double-click or Enter to finish, Esc to cancel';
        render();
      }
    }

    if (d) {
      if (d.type === 'pan') {
        state.view.tx = d.tx + (pos.sx - d.sx);
        state.view.ty = d.ty + (pos.sy - d.sy);
      } else if (d.type === 'marquee') {
        d.cx = pos.sx; d.cy = pos.sy;
      } else if (d.type === 'terrainBrush') {
        const bs = d.fixed || terrainBrushSettings();
        const spacing = Math.max(1.2, bs.radius * 0.28);
        const dx = world.x - d.last.x, dz = world.z - d.last.z;
        const dist = Math.hypot(dx, dz);
        if (dist > spacing * 0.5) {
          const n = Math.min(80, Math.max(1, Math.floor(dist / spacing)));
          for (let i = 1; i <= n; i++) {
            const t = (i * spacing) / dist;
            applyTerrainBrushAt(d.last.x + dx * t, d.last.z + dz * t, d, bs);
            d.count++;
          }
          const used = Math.min(1, (n * spacing) / dist);
          d.last.x += dx * used;
          d.last.z += dz * used;
          probeDirty();
        }
      } else if (d.type === 'selectionMove') {
        const dx = world.x - d.start.x, dz = world.z - d.start.z;
        if (Math.hypot(dx, dz) > 1e-4) {
          if (!d.undoPushed) {
            pushUndo(d.bases.length > 1 ? 'Move ' + d.bases.length + ' Objects' : 'Move Object');
            d.undoPushed = true;
          }
          d.moved = true;
          d.bases.forEach(function (b) {
            if (b.ref.kind === 'terrain' || (b.ref.kind === 'road' && !b.isVertex)) {
              b.obj.points = b.points.map(function (p) { return [p[0] + dx, p[1] + dz]; });
            } else if (b.isVertex) {
              b.obj.points[b.vertex] = [b.px + dx, b.pz + dz];
            } else if (b.ref.kind === 'mission') {
              b.obj.x = b.x + dx; b.obj.z = b.z + dz;
              const m = state.missions[b.ref.mission];
              if (m) clampMissionPoint(m, b.obj, b.ref.index);
            } else {
              b.obj.x = b.x + dx; b.obj.z = b.z + dz;
              seatOnTerrain(b.obj, b.obj.x, b.obj.z, false);
            }
          });
          probeDirty();
        }
      } else if (d.type === 'vertex') {
        const road = state.roads[d.roadIndex];
        if (road && road.points && road.points[d.vertex]) {
          if (!d.undoPushed) { pushUndo('Move Road Vertex'); d.undoPushed = true; }
          road.points[d.vertex] = [world.x + d.grabX, world.z + d.grabZ];
          probeDirty();
        }
      } else if (d.type === 'roadHandle') {
        const road = state.roads[d.roadIndex];
        if (road && CC.EditorRoads) {
          if (!d.undoPushed) { pushUndo('Edit Road Handle'); d.undoPushed = true; }
          CC.EditorRoads.applyHandleDrag(road, d.handle, world.x, world.z);
          probeDirty();
        }
      } else if (d.type === 'mission') {
        const m = state.missions[d.mission];
        const wp = m && (m.actions || [])[d.index];
        if (wp) {
          if (!d.undoPushed) { pushUndo('Move Waypoint'); d.undoPushed = true; }
          wp.x = d.ox + (world.x - d.start.x);
          wp.z = d.oz + (world.z - d.start.z);
          clampMissionPoint(m, wp, d.index);
        }
      } else if (d.type === 'shape') {
        d.current = world;
      } else if (d.type === 'paint') {
        const step = brushSettings().spacing;
        const dx = world.x - d.last.x, dz = world.z - d.last.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.01) {
          const n = Math.min(200, Math.floor(dist / step));
          for (let i = 1; i <= n; i++) {
            const t = (i * step) / dist;
            stampBrushAt(d.last.x + dx * t, d.last.z + dz * t, d.index++);
            d.count++;
          }
          if (n) {
            const t = (n * step) / dist;
            d.last.x += dx * t;
            d.last.z += dz * t;
            probeDirty();
          }
        }
      }
    }
    render();
  });

  canvas.addEventListener('pointerleave', function () {
    state.mouse.inside = false;
    render();
  });

  canvas.addEventListener('pointerup', function (e) {
    const pos = pointerPos(e);
    const d = state.drag;
    const shape = d && d.type === 'shape' ? d : null;
    const painted = d && d.type === 'paint' ? d.count : 0;
    if (shape) {
      const s = computeSnappedWorld(pos, { magnet: false });
      shape.current = { x: s.x, z: s.z };
    }
    if (d && d.type === 'marquee') {
      const dist = Math.hypot(d.cx - d.sx, d.cy - d.sy);
      state.drag = null;
      if (dist >= 4) {
        const refs = itemsInRect(d.sx, d.sy, d.cx, d.cy);
        if (d.additive) {
          const existing = getSelectionRefs();
          setSelectionRefs(existing.concat(refs));
        } else {
          setSelectionRefs(refs);
        }
        afterSelectionChange();
        setMessage('Marquee selected ' + refs.length + ' object' + (refs.length === 1 ? '' : 's') + '.');
      } else {
        if (!d.additive) clearSelectionRefs();
        afterSelectionChange();
      }
      return;
    }
    if (d && d.type === 'terrainBrush') {
      state.drag = null;
      ensureModules();
      afterChange();
      setMessage('Terrain brush ' + d.mode + ': ' + d.count + ' dab' + (d.count === 1 ? '' : 's') + '.');
      return;
    }
    if (d && d.type === 'selectionMove') {
      state.drag = null;
      if (d.moved) {
        probeDirty();
        ensureModules();
        afterSelectionChange();
        setMessage('Moved ' + d.bases.length + ' object' + (d.bases.length === 1 ? '' : 's') + '.');
      } else {
        afterSelectionChange();
      }
      return;
    }
    if (d && d.type === 'vertex') {
      state.drag = null;
      if (d.undoPushed) {
        const road = state.roads[d.roadIndex];
        let junction = '';
        if (road && state.snap.roadSnap && CC.EditorRoads) {
          const joined = CC.EditorRoads.joinJunctions(state, road, d.vertex);
          if (joined.length) junction = ' Joined intersection.';
        }
        probeDirty();
        ensureModules();
        afterSelectionChange();
        setMessage('Road vertex moved.' + junction);
      } else {
        afterSelectionChange();
      }
      return;
    }
    if (d && d.type === 'roadHandle') {
      state.drag = null;
      if (d.undoPushed) {
        probeDirty();
        ensureModules();
        afterSelectionChange();
        setMessage('Road handle updated.');
      } else {
        afterSelectionChange();
      }
      return;
    }
    if (d && d.type === 'mission') {
      state.drag = null;
      if (d.undoPushed) {
        ensureModules();
        afterSelectionChange();
        setMessage('Waypoint moved.');
      } else {
        afterSelectionChange();
      }
      return;
    }
    state.drag = null;
    canvas.classList.remove('panning');
    if (painted) {
      ensureModules();
      afterChange();
      setMessage('Painted ' + painted + ' brush stamp' + (painted === 1 ? '' : 's') + '.');
    }
    if (shape) {
      updateSelectionForm();
      render();
      askAssetDetails(shape.tool, 'Editor ' + (ASSET_LABELS[shape.tool] || 'Asset')).then(function (info) {
        if (!info) { setMessage('Asset creation cancelled.'); return; }
        if (info.generate) {
          const a = shape.anchor || {}, b = shape.current || a;
          placeGeneratedAsset(info, { x: (Number(a.x) + Number(b.x)) * 0.5,
            z: (Number(a.z) + Number(b.z)) * 0.5 });
        } else commitShape(shape, info);
      });
    }
  });

  canvas.addEventListener('dblclick', function (e) {
    if (state.tool === 'road' && state.draft && state.draft.length >= 2) { finishRoad(); return; }
    if (state.draft && state.draft.kind === 'terrain' && (state.tool === 'land' || state.tool === 'grass' || state.tool === 'beach' || state.tool === 'water')) {
      finishTerrain();
      return;
    }
    if (state.tool === 'magicSelect') {
      const pos = pointerPos(e);
      const raw = screenToWorld(pos.sx, pos.sy);
      magicSelectAt(raw.x, raw.z);
      return;
    }
    if (state.tool === 'mission' || state.tool === 'select') {
      const pos = pointerPos(e);
      const hit = hitMissionWaypoint(pos.sx, pos.sy);
      if (hit) openWaypointDialog(hit.mission, hit.index);
    }
  });

  canvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    const pos = pointerPos(e);
    zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, pos.sx, pos.sy);
  }, { passive: false });

  window.addEventListener('keydown', function (e) {
    if (!$('newMapDialog').hidden) {
      if (e.key === 'Escape') { e.preventDefault(); $('newMapDialog').hidden = true; }
      else if (e.key === 'Enter' && (e.target === $('newMapName') || e.target === $('gameName') || e.target === $('newMapWidth') || e.target === $('newMapHeight'))) {
        e.preventDefault(); createNewMap();
      }
      return;
    }
    if (!$('gtaImportDialog').hidden) {
      if (e.key === 'Escape') { e.preventDefault(); $('gtaImportDialog').hidden = true; }
      return;
    }
    if (!$('assetDialog').hidden) {
      if (e.key === 'Escape') { e.preventDefault(); closeAssetDialog(null); }
      return;
    }
    if (!$('shotDialog').hidden) {
      if (e.key === 'Escape') { e.preventDefault(); closeShotDialog(); }
      else if (e.key === 'Enter' && e.target === $('shotName')) { e.preventDefault(); saveShot(); }
      return;
    }
    if (!$('missionDialog').hidden) {
      if (e.key === 'Escape') { e.preventDefault(); closeMissionDialog(); }
      else if (e.key === 'Enter' && e.target === $('missionName')) { e.preventDefault(); saveMission(); }
      return;
    }
    if (!$('wpDialog').hidden) {
      if (e.key === 'Escape') { e.preventDefault(); closeWaypointDialog(); }
      else if (e.key === 'Enter' && e.target === $('wpName')) { e.preventDefault(); saveWaypoint(); }
      return;
    }
    if (!$('blenderDialog').hidden) {
      if (e.key === 'Escape') { e.preventDefault(); $('blenderDialog').hidden = true; }
      return;
    }
    if (previewMode && CC.MapPreview3D && CC.MapPreview3D.isPlaytesting && CC.MapPreview3D.isPlaytesting()) return;
    const tag = (e.target && e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'select' || tag === 'textarea';
    if (!typing && e.key.toLowerCase() === 'p' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault(); setPreviewMode(!previewMode); return;
    }
    if (!typing && previewMode && ['1', '2', '3', '4'].indexOf(e.key) !== -1) {
      e.preventDefault();
      setTransformMode({ '1': 'view', '2': 'move', '3': 'rotate', '4': 'scale' }[e.key]);
      return;
    }
    if (!typing && e.key === 'F4') { e.preventDefault(); toggleProbeOverlay(); return; }
    if (!typing && e.key === 'F6') { e.preventDefault(); startTestFromHere(); return; }
    if (typing) return;
    if (e.code === 'Space') { state.spaceDown = true; canvas.style.cursor = 'grab'; e.preventDefault(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      const off = readDupOffset();
      duplicateSelection(off.x, off.z);
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (getSelectionRefs().length) {
        e.preventDefault();
        const grid = (CC.EditorSnapping && CC.EditorSnapping.gridSize(state)) || 0;
        const step = e.shiftKey ? 5 : e.altKey ? 0.1 : (grid > 0 ? grid : 0.5);
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dz = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        nudgeSelection(dx, dz);
        return;
      }
    }
    if (e.key === 'Enter' && state.tool === 'road') { finishRoad(); return; }
    if (e.key === 'Enter' && state.draft && state.draft.kind === 'terrain') { finishTerrain(); return; }
    if (e.key === '/' || e.code === 'Slash') {
      if (CC.EditorOutliner) {
        e.preventDefault();
        CC.EditorOutliner.toggleIsolate(editorCtx);
        return;
      }
    }
    if (e.key === 'Escape') {
      if (state.tool === 'prefabStamp') setTool('select');
      state.draft = null; clearSelectionRefs(); state.trailerDraft = null;
      state.magicSelection = null;
      $('draftHint').hidden = true;
      afterSelectionChange();
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') { deleteSelection(); return; }
    if (e.key === '+' || e.key === '=') { zoomAt(1.2, canvas.clientWidth / 2, canvas.clientHeight / 2); return; }
    if (e.key === '-') { zoomAt(1 / 1.2, canvas.clientWidth / 2, canvas.clientHeight / 2); return; }
    if (e.key === '0') {
      if (previewMode && CC.MapPreview3D) CC.MapPreview3D.focus();
      else { fitView(); render(); }
      return;
    }
    const k = e.key.toLowerCase();
    // Magic-select fill keys (only when a selection exists).
    if (state.magicSelection && (k === 'g' || k === 'w' || k === 'b' || k === 'l' || k === 't')) {
      const fillMap = { g: 'grass', w: 'water', b: 'beach', l: 'land', t: 'trees' };
      fillMagicSelection(fillMap[k]);
      return;
    }
    const shortcuts = { v: 'select', b: 'road', e: 'roadErase', r: 'building', g: 'bridge', t: 'tree', w: 'paint', m: 'model', k: 'trailer', j: 'mission', x: 'assetErase', h: 'pan' };
    if (shortcuts[k]) {
      if (previewMode) setPreviewMode(false);
      setTool(shortcuts[k]);
    }
  });

  window.addEventListener('keyup', function (e) {
    if (e.code === 'Space') {
      state.spaceDown = false;
      canvas.style.cursor = state.tool === 'pan' ? 'grab' : state.tool === 'prefabStamp' ? 'copy' : 'crosshair';
    }
  });

  document.querySelectorAll('.tool').forEach(function (b) {
    b.addEventListener('click', function () { setTool(b.dataset.tool); });
  });
  $('undoBtn').addEventListener('click', undo);
  $('redoBtn').addEventListener('click', redo);
  $('gridBtn').addEventListener('click', function () {
    state.grid = !state.grid;
    $('gridBtn').classList.toggle('on', state.grid);
    render();
  });
  $('zoomInBtn').addEventListener('click', function () { zoomAt(1.2, canvas.clientWidth / 2, canvas.clientHeight / 2); });
  $('zoomOutBtn').addEventListener('click', function () { zoomAt(1 / 1.2, canvas.clientWidth / 2, canvas.clientHeight / 2); });
  $('zoomFitBtn').addEventListener('click', function () { fitView(); render(); });
  // This is the primary view toggle: clicking it while already in 2D enters
  // 3D, and clicking it in 3D returns to the 2D editor. The dedicated 3D
  // button below still jumps straight to 3D.
  $('view2DBtn').addEventListener('click', function () { setPreviewMode(!previewMode); });
  $('preview3DBtn').addEventListener('click', function () { setPreviewMode(true); });
  $('previewFitBtn').addEventListener('click', function () {
    if (CC.MapPreview3D) CC.MapPreview3D.focus();
  });
  document.querySelectorAll('#renderTools .style').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!previewMode) setPreviewMode(true);
      setStyleMode(b.dataset.style);
    });
  });
  document.querySelectorAll('#transformTools .transform').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!previewMode) setPreviewMode(true);
      setTransformMode(b.dataset.transform);
    });
  });
  $('addShotBtn').addEventListener('click', function () {
    if (previewMode) setPreviewMode(false);
    setTool('trailer');
    state.trailerDraft = null;
    setMessage('Click a start point, then a finish point on the map.');
  });
  $('exportShotsBtn').addEventListener('click', exportTrailerShots);
  $('renderShotsBtn').addEventListener('click', showRenderCommand);
  $('shotCancelBtn').addEventListener('click', closeShotDialog);
  $('shotSaveBtn').addEventListener('click', saveShot);
  $('shotDeleteBtn').addEventListener('click', deleteActiveShot);
  $('missionNewBtn').addEventListener('click', function () { openMissionDialog(-1); });
  $('missionToolBtn').addEventListener('click', function () {
    if (previewMode) setPreviewMode(false);
    setTool('mission');
    setMessage('Click the map to add waypoints; double-click a waypoint to edit it.');
  });
  $('missionKmlBtn').addEventListener('click', function () { $('kmlInput').click(); });
  $('kmlInput').addEventListener('change', function () {
    if ($('kmlInput').files && $('kmlInput').files[0]) importMapFile($('kmlInput').files[0]);
    $('kmlInput').value = '';
  });
  $('missionCancelBtn').addEventListener('click', closeMissionDialog);
  $('missionSaveBtn').addEventListener('click', saveMission);
  $('missionShotsBtn').addEventListener('click', downloadMissionShots);
  $('missionDeleteBtn').addEventListener('click', deleteActiveMission);
  $('missionAddWpBtn').addEventListener('click', function () {
    closeMissionDialog();
    setTool('mission');
    setMessage('Click the map to add a waypoint.');
  });
  $('wpAction').addEventListener('change', updateWaypointDialogFields);
  $('wpCancelBtn').addEventListener('click', closeWaypointDialog);
  $('wpSaveBtn').addEventListener('click', saveWaypoint);
  $('wpDeleteBtn').addEventListener('click', deleteActiveWaypoint);
  $('blenderSendBtn').addEventListener('click', openBlenderDialog);
  $('blenderPromptBtn').addEventListener('click', function () {
    const prompt = $('blenderPrompt').value.trim();
    if (!prompt) {
      setMessage('Enter a detailed prompt before creating a Blender job.');
      $('blenderPrompt').focus();
      return;
    }
    const name = $('blenderAssetName').value.trim() || 'Blender model';
    const info = {
      name: name, description: '', model: MODEL_KEYS[0], generate: true,
      prompt: prompt, key: 'ai_' + (slugify(name) || 'generated-asset')
    };
    const at = snap(screenToWorld(canvas.clientWidth * 0.5, canvas.clientHeight * 0.5));
    placeGeneratedAsset(info, at);
  });
  $('blenderCloseBtn').addEventListener('click', function () { $('blenderDialog').hidden = true; });
  $('blenderPatchBtn').addEventListener('click', downloadCurrentPatchJSON);
  $('blenderImportBtn').addEventListener('click', function () {
    $('blenderDialog').hidden = true;
    $('importInput').click();
  });
  $('generatedModelBtn').addEventListener('click', function () {
    $('generatedModelInput').click();
  });
  $('generatedModelInput').addEventListener('change', async function () {
    const file = this.files && this.files[0];
    this.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      $('blenderDialog').hidden = true;
      applyGeneratedAsset(data);
    } catch (e) {
      setMessage('Could not read generated model JSON: ' + (e && e.message ? e.message : e));
    }
  });
  $('roadWidth').addEventListener('input', function () { $('roadWidthOut').textContent = $('roadWidth').value; render(); });
  $('treeScale').addEventListener('input', function () { $('treeScaleOut').textContent = Number($('treeScale').value).toFixed(1); });
  $('modelScale').addEventListener('input', function () { $('modelScaleOut').textContent = Number($('modelScale').value).toFixed(2); });
  $('paintKind').addEventListener('change', function () {
    $('paintModelRow').hidden = $('paintKind').value !== 'model';
    const p = BRUSH_PRESETS[$('paintKind').value];
    if (p) {
      $('paintSize').value = p.size;
      $('paintSizeOut').textContent = p.size;
      $('paintSpacing').value = p.spacing;
      $('paintSpacingOut').textContent = p.spacing;
      $('paintScale').value = p.scale;
      $('paintScaleOut').textContent = Number(p.scale).toFixed(2);
    }
  });
  $('paintSize').addEventListener('input', function () {
    $('paintSizeOut').textContent = $('paintSize').value;
    render();
  });
  $('paintSpacing').addEventListener('input', function () {
    $('paintSpacingOut').textContent = $('paintSpacing').value;
  });
  $('paintJitter').addEventListener('input', function () {
    $('paintJitterOut').textContent = $('paintJitter').value + '%';
  });
  $('paintScale').addEventListener('input', function () {
    $('paintScaleOut').textContent = Number($('paintScale').value).toFixed(2);
  });
  function applyLegacyLayerToggle(base, checked) {
    if (CC.EditorLayers) {
      if (base === 'roads') CC.EditorLayers.setVisible(state, 'roads', checked);
      else if (base === 'buildings') state.legacyShowBuildings = !!checked;
      else if (base === 'landmarks') state.legacyShowLandmarks = !!checked;
      else if (base === 'custom') CC.EditorLayers.setVisible(state, 'props', checked);
      else if (base === 'elevation') CC.EditorLayers.setVisible(state, 'elevation', checked);
      CC.EditorLayers.syncLegacy(state);
      ['showRoads', 'showRoads2'].forEach(function (id) { if ($(id)) $(id).checked = state.editorLayers.roads.visible; });
      ['showBuildings', 'showBuildings2'].forEach(function (id) { if ($(id)) $(id).checked = state.legacyShowBuildings !== false; });
      ['showLandmarks', 'showLandmarks2'].forEach(function (id) { if ($(id)) $(id).checked = state.legacyShowLandmarks !== false; });
      ['showCustom', 'showCustom2'].forEach(function (id) { if ($(id)) $(id).checked = state.editorLayers.props.visible; });
      ['showElevation', 'showElevation2'].forEach(function (id) { if ($(id)) $(id).checked = state.editorLayers.elevation.visible; });
      if (CC.EditorLayers.renderPanel) CC.EditorLayers.renderPanel(editorCtx);
    }
    probeDirty();
    render();
  }
  ['showRoads', 'showRoads2', 'showBuildings', 'showBuildings2',
    'showLandmarks', 'showLandmarks2', 'showCustom', 'showCustom2',
    'showElevation', 'showElevation2'].forEach(function (id) {
    const el = $(id);
    if (!el) return;
    const base = id.replace(/2$/, '').replace('show', '').toLowerCase();
    el.addEventListener('change', function () { applyLegacyLayerToggle(base, el.checked); });
  });
  $('applySelectionBtn').addEventListener('click', function () { applySelection(false); });
  $('deleteSelectionBtn').addEventListener('click', function () { deleteSelection(); });
  const histUndo = $('historyUndoBtn'); if (histUndo) histUndo.addEventListener('click', undo);
  const histRedo = $('historyRedoBtn'); if (histRedo) histRedo.addEventListener('click', redo);
  const menuDup = $('menuDuplicateItem');
  if (menuDup) menuDup.addEventListener('click', function () {
    const off = readDupOffset();
    duplicateSelection(off.x, off.z);
  });
  const menuIso = $('menuIsolateItem');
  if (menuIso) menuIso.addEventListener('click', function () {
    if (CC.EditorOutliner) CC.EditorOutliner.toggleIsolate(editorCtx);
  });
  $('newMapBtn').addEventListener('click', function () { openNewMapDialog(false); });
  $('newGameBtn').addEventListener('click', function () { openNewMapDialog(true); });
  $('newGameMode').addEventListener('change', syncNewGameMode);
  $('newMapImportBtn').addEventListener('click', function () {
    createNewMap();
    if ($('newMapDialog').hidden) $('importInput').click();
  });
  $('newMapCancelBtn').addEventListener('click', function () { $('newMapDialog').hidden = true; });
  $('newMapCreateBtn').addEventListener('click', createNewMap);
  $('assetCreateBtn').addEventListener('click', submitAssetDialog);
  $('assetCancelBtn').addEventListener('click', function () { closeAssetDialog(null); });
  $('assetName').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); submitAssetDialog(); }
  });
  $('applyBtn').addEventListener('click', async function () {
    if (state.standaloneGame) return saveGameProject();
    const applied = await applyPatchToGame();
    if (!applied) return savePatch();
  });
  $('chooseGameFolderBtn').addEventListener('click', function () {
    return chooseGameFolder();
  });
  $('copyBtn').addEventListener('click', copyPatch);
  $('resetBtn').addEventListener('click', function () {
    pushUndo('Reset to Game Map');
    const baked = gameMapData();
    const fresh = gameBaseRoads();
    restore({
      world: clone(DEFAULT_WORLD),
      newMap: false,
      standaloneGame: false,
      gameName: '',
      mapName: 'Coastal Cruise',
      roads: fresh,
      buildings: clone(baked.buildings),
      landmarks: clone(baked.landmarks),
      challenges: clone(baked.challenges),
      assets: [],
      trailerShots: [],
      terrainAreas: [],
      missions: [],
      elevation: { hills: [], points: [], grid: null },
      terrainStack: ['water', 'beach', 'grass', 'dirt', 'rock', 'roads'],
      mergeGroups: [],
      prefabs: [],
      prefabInstances: [],
      biomeStrokes: [],
      biomeMaskPng: null
    });
    if (CC.MapPreview3D) CC.MapPreview3D.refresh();
    setMessage('Reloaded the current game map.');
  });
  $('loadBtn').addEventListener('click', function () { $('loadInput').click(); });
  $('loadInput').addEventListener('change', function () {
    if ($('loadInput').files && $('loadInput').files[0]) loadPatchFile($('loadInput').files[0]);
    $('loadInput').value = '';
  });
  $('importBtn').addEventListener('click', function () { $('importInput').click(); });
  $('importInput').addEventListener('change', function () {
    if ($('importInput').files && $('importInput').files[0]) importMapFile($('importInput').files[0]);
    $('importInput').value = '';
  });
  $('gtaImportBtn').addEventListener('click', openGtaImportDialog);
  $('gtaImportCloseBtn').addEventListener('click', function () {
    $('gtaImportDialog').hidden = true;
  });
  $('gtaImportFileBtn').addEventListener('click', function () {
    $('gtaImportInput').click();
  });
  $('gtaImportInput').addEventListener('change', async function () {
    const files = Array.prototype.slice.call(this.files || []);
    this.value = '';
    if (!files.length) return;
    if (!CC.GtaImporter || !CC.GtaImporter.importFiles) {
      setMessage('BrowserGtaImport.js did not load.');
      return;
    }
    try {
      const data = await CC.GtaImporter.importFiles(files);
      applyGtaImport(data);
    } catch (e) {
      setMessage('Asset import failed: ' + (e && e.message ? e.message : e));
    }
  });
  window.addEventListener('resize', resize);

  /* ---------- application menu ---------- */
  function initMenuBar() {
    const bar = $('menuBar');
    if (!bar) return;
    const menus = Array.prototype.slice.call(bar.querySelectorAll('.menu'));

    function setOpen(menu, open) {
      menu.classList.toggle('open', open);
      const title = menu.querySelector('.menuTitle');
      if (title) title.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    function closeAll() {
      menus.forEach(function (menu) { setOpen(menu, false); });
    }

    menus.forEach(function (menu) {
      const title = menu.querySelector('.menuTitle');
      title.addEventListener('click', function (e) {
        e.stopPropagation();
        const wasOpen = menu.classList.contains('open');
        closeAll();
        if (!wasOpen) setOpen(menu, true);
      });
    });

    function runItem(item) {
      closeAll();
      if (item.dataset.target) {
        const target = document.querySelector(item.dataset.target);
        if (target) target.click();
        return;
      }
      if (item.dataset.menuTool) {
        const toolBtn = document.querySelector('.tool[data-tool="' + item.dataset.menuTool + '"]');
        if (toolBtn) toolBtn.click();
        return;
      }
      if (item.dataset.key) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: item.dataset.key, bubbles: true }));
        return;
      }
      if (item.dataset.menuStyle) {
        if (!previewMode) setPreviewMode(true);
        const styleBtn = document.querySelector('#renderTools .style[data-style="' + item.dataset.menuStyle + '"]');
        if (styleBtn) styleBtn.click();
        return;
      }
      if (item.dataset.menuTransform) {
        if (!previewMode) setPreviewMode(true);
        setTransformMode(item.dataset.menuTransform);
        return;
      }
      const action = item.dataset.action;
      if (action === 'fullscreen') toggleFullscreen();
      else if (action === 'help') {
        activateSidebarTab('tools');
        const help = document.querySelector('#sidebar section.help');
        if (help && help.scrollIntoView) help.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setMessage('Editor guide shown in the sidebar.');
      } else if (action === 'open-game') {
        window.open('index.html', '_blank');
      } else if (action === 'merge-terrain') {
        mergeSimilarTerrainAreas();
      }
    }

    bar.querySelectorAll('.menuItem').forEach(function (item) {
      item.addEventListener('click', function (e) {
        e.stopPropagation();
        runItem(item);
      });
    });
    document.addEventListener('click', closeAll);
    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && bar.querySelector('.menu.open')) {
        e.stopImmediatePropagation();
        closeAll();
      }
    }, true);
    document.addEventListener('fullscreenchange', function () {
      const item = $('fullscreenItem');
      if (!item) return;
      const label = item.childNodes[0];
      if (label && label.nodeType === 3) {
        label.textContent = document.fullscreenElement ? 'Exit full screen ' : 'Enter full screen ';
      }
    });
  }

  function toggleFullscreen() {
    const root = document.documentElement;
    if (document.fullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen();
      return;
    }
    if (!root.requestFullscreen) {
      setMessage('This browser does not support element full screen — use F11.');
      return;
    }
    root.requestFullscreen().catch(function () {
      setMessage('Full screen was blocked by the browser — press F11.');
    });
  }

  /* ---------- boot ---------- */
  function boot() {
    initMenuBar();
    fillModelSelect($('modelKey'), MODEL_KEYS[0]);
    fillModelSelect($('assetModel'), MODEL_KEYS[0]);
    fillModelSelect($('selModel'), MODEL_KEYS[0]);
    fillModelSelect($('paintModel'), MODEL_KEYS[0]);
    fillTextureSelect($('selTexture'), '');
    initEditorModules();
    initData();
    buildTerrain();
    if (CC.MapPreview3D) {
      CC.MapPreview3D.init($('previewWrap'), null, function () { return state; });
      if (CC.MapPreview3D.setPerformance) CC.MapPreview3D.setPerformance(Object.assign({}, state.previewPerf));
      if (CC.MapPreview3D.setSelectHandler) {
        CC.MapPreview3D.setSelectHandler(function (pick, ev) {
          if (pick && (pick.kind === 'road' || pick.kind === 'asset' || pick.kind === 'building' || pick.kind === 'landmark')) {
            if (ev && ev.shiftKey) setSelectionRef(pick, { additive: true });
            else setSelectionRef(pick);
            afterSelectionChange();
            setMessage(pick.kind === 'road' ? 'Road selected in 3D.' : 'Object selected in 3D.');
          } else if (!(ev && ev.shiftKey)) {
            clearSelectionRefs();
            afterSelectionChange();
          }
        });
      }
      if (CC.MapPreview3D.setMarqueeHandler) {
        CC.MapPreview3D.setMarqueeHandler(function (picks, additive) {
          const refs = [];
          (picks || []).forEach(function (p) {
            const ref = { kind: p.kind, index: p.index };
            const obj = getObjectByRef(ref);
            if (obj && refEditable(ref, obj)) refs.push(ref);
          });
          if (additive) setSelectionRefs(getSelectionRefs().concat(refs));
          else setSelectionRefs(refs);
          afterSelectionChange();
          setMessage('3D marquee selected ' + refs.length + ' object' + (refs.length === 1 ? '' : 's') + '.');
        });
      }
      if (CC.MapPreview3D.setTransformHandler) CC.MapPreview3D.setTransformHandler(apply3DTransform);
      if (CC.MapPreview3D.setEditMode) CC.MapPreview3D.setEditMode(state.transformMode);
      if (CC.MapPreview3D.setStyleMode) CC.MapPreview3D.setStyleMode('game');
    }
    renderShotList();
    renderMissionList();
    renderMissionWaypointList();
    resize();
    fitView();
    if (currentPatch()) setMessage('Editing the patch in js/MapEdits.js.');
    else setMessage('Editing the current game map.');
    setTool('select');
    ensureModules();
    if (CC.EditorSnapping && CC.EditorSnapping.syncUI) CC.EditorSnapping.syncUI();
    if (CC.EditorLayers) CC.EditorLayers.renderPanel(editorCtx);
    if (CC.EditorPrefabs) CC.EditorPrefabs.renderList(editorCtx);
    if (CC.EditorOutliner) CC.EditorOutliner.render(editorCtx);
    if (CC.EditorHistory) CC.EditorHistory.render(editorCtx);
    if (CC.EditorValidation) CC.EditorValidation.renderPanel(editorCtx);
    if (CC.EditorTerrain) { CC.EditorTerrain.buildProbeCanvas(state, { force: true }); }
    renderTerrainPanels();
    syncPerfUI();
    updateSelectionForm();
    updateHistoryButtons();
    render();
  }

  // Load the same baked image map the game uses before reading any map data.
  // ImageMap.apply() installs the game's coastal/height/surface functions and
  // paints the ground canvas, so the editor never drifts to procedural data.
  if (CC.ImageMap && CC.ImageMap.load) {
    CC.ImageMap.load(CC.imageMapDef && CC.imageMapDef.src).then(function (ok) {
      if (ok && CC.ImageMap.apply) CC.ImageMap.apply();
      boot();
    }).catch(function (err) {
      console.warn('[MapEditor] Could not load the game map:', err);
      boot();
    });
  } else {
    boot();
  }
})();
