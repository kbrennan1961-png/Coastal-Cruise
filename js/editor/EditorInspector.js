/* Coastal Cruise Map Editor - typed selection inspector (terrain, hills, roads,
   assets/models/buildings) with multi-select Apply to All / align / duplicate. */
(function () {
  'use strict';
  const CC = (window.CC = window.CC || {});

  function num(v, fb) { const n = Number(v); return Number.isFinite(n) ? n : fb; }
  function el(tag, attrs, text) {
    const n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }

  function field(labelText, input) {
    const label = el('label');
    label.appendChild(document.createTextNode(labelText + ' '));
    label.appendChild(input);
    return label;
  }

  function select(options, value) {
    const s = el('select');
    options.forEach(function (o) {
      const opt = el('option', { value: o[0] }, o[1]);
      s.appendChild(opt);
    });
    if (value != null) s.value = String(value);
    return s;
  }

  function checkbox(id, checked, text) {
    const label = el('label', { 'class': 'check' });
    const input = el('input', { type: 'checkbox', id: id });
    input.checked = !!checked;
    label.appendChild(input);
    label.appendChild(document.createTextNode(' ' + text));
    return label;
  }

  function tagsToString(tags) {
    if (Array.isArray(tags)) return tags.join(', ');
    return '';
  }

  function parseTags(text) {
    return String(text || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  }

  function kindOf(ref, obj) {
    if (!ref) return '';
    if (ref.kind === 'terrain') return 'terrain';
    if (ref.kind === 'hill') return 'hill';
    if (ref.kind === 'road') return 'road';
    if (ref.kind === 'mission') return 'mission';
    if (ref.kind === 'asset') return 'asset';
    if (ref.kind === 'building') return 'building';
    if (ref.kind === 'landmark') return 'landmark';
    return ref.kind || '';
  }

  const Inspector = (CC.EditorInspector = {
    parseTags: parseTags,
    tagsToString: tagsToString,

    init(ctx) {
      const applyAll = ctx.$('applyAllBtn');
      if (applyAll) applyAll.addEventListener('click', function () { ctx.applySelection(true); });
      const alignBtns = document.querySelectorAll('[data-align]');
      alignBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          const parts = String(b.dataset.align || '').split('-');
          ctx.alignSelection(parts[0], parts[1]);
        });
      });
      const distBtns = document.querySelectorAll('[data-distribute]');
      distBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          ctx.distributeSelection(b.dataset.distribute);
        });
      });
      const dupBtn = ctx.$('dupSelectionBtn');
      if (dupBtn) dupBtn.addEventListener('click', function () {
        const ox = num(ctx.$('dupOffsetX') && ctx.$('dupOffsetX').value, 2);
        const oz = num(ctx.$('dupOffsetZ') && ctx.$('dupOffsetZ').value, 0);
        ctx.duplicateSelection(ox, oz);
      });
    },

    // Build typed fields for the primary selection. Returns values via read().
    render(ctx) {
      const state = ctx.getState();
      const host = ctx.$('typedFields');
      if (!host) return;
      host.textContent = '';
      const refs = ctx.getSelectionRefs();
      const primaryRef = state.selection;
      const obj = ctx.getObjectByRef(primaryRef);
      const countEl = ctx.$('selCount');
      if (countEl) {
        countEl.textContent = refs.length > 1
          ? refs.length + ' objects selected — primary: ' + (kindOf(primaryRef, obj) || 'object')
          : '';
      }
      const multi = ctx.$('multiTools');
      const alignBox = ctx.$('multiAlign');
      const applyAll = ctx.$('applyAllBtn');
      if (multi) multi.hidden = !obj;
      if (alignBox) alignBox.hidden = refs.length < 2;
      if (applyAll) applyAll.hidden = refs.length < 2;
      if (!obj || !primaryRef) return;
      const kind = kindOf(primaryRef, obj);

      if (kind === 'terrain') {
        host.appendChild(el('div', { 'class': 'typedTitle' }, 'TERRAIN POLYGON'));
        const typeSel = select([
          ['land', 'Land'], ['grass', 'Grass'], ['beach', 'Beach'], ['sand', 'Sand'],
          ['water', 'Water'], ['dirt', 'Dirt'], ['rock', 'Rock'], ['roads', 'Roads']
        ], obj.type || 'land');
        typeSel.id = 'typedTerrainType';
        host.appendChild(field('Biome type', typeSel));

        const stackSel = select((state.terrainStack || ['water', 'beach', 'grass', 'dirt', 'rock', 'roads']).map(function (l) {
          const labels = (CC.EditorTerrain && CC.EditorTerrain.STACK_LABELS) || {};
          return [l, labels[l] || l];
        }), obj.stackLayer || 'grass');
        stackSel.id = 'typedTerrainStack';
        host.appendChild(field('Stack layer', stackSel));

        const fall = el('input', { type: 'number', id: 'typedTerrainFalloff', min: '0', max: '25', step: '0.5' });
        fall.value = String(num(obj.edgeFalloff, 0));
        host.appendChild(field('Edge falloff (0–25m)', fall));
        const fallRange = el('input', { type: 'range', id: 'typedTerrainFalloffRange', min: '0', max: '25', step: '0.5' });
        fallRange.value = String(num(obj.edgeFalloff, 0));
        const fallOut = el('output', null, num(obj.edgeFalloff, 0) + 'm');
        fallRange.addEventListener('input', function () {
          fall.value = fallRange.value;
          fallOut.textContent = fallRange.value + 'm';
        });
        fall.addEventListener('input', function () {
          fallRange.value = fall.value;
          fallOut.textContent = fall.value + 'm';
        });
        const fallRow = el('label');
        fallRow.appendChild(document.createTextNode('Feather width '));
        fallRow.appendChild(fallRange);
        fallRow.appendChild(fallOut);
        host.appendChild(fallRow);

        const curve = select((CC.EditorTerrain ? CC.EditorTerrain.CURVE_OPTIONS : ['linear', 'smoothstep', 'ease-out']).map(function (c) {
          return [c, c];
        }), obj.falloffCurve || 'smoothstep');
        curve.id = 'typedTerrainCurve';
        host.appendChild(field('Falloff curve', curve));

        const elev = el('input', { type: 'number', id: 'typedTerrainElev', step: '0.5' });
        elev.value = String(num(obj.elevation, 0));
        host.appendChild(field('Elevation offset (m)', elev));

        if (obj.mergedGroupId) {
          const revert = el('button', { type: 'button', id: 'revertMergeBtn', 'class': 'small wide' }, '↩ Revert Merge');
          revert.title = 'Restore the original unmerged source polygons for this merged polygon';
          revert.addEventListener('click', function () { ctx.revertMergeGroup(obj.mergedGroupId); });
          host.appendChild(revert);
          host.appendChild(el('p', { 'class': 'hintLine' }, 'This polygon is the result of a merge. Revert restores the source polygons.'));
        }
      } else if (kind === 'hill') {
        host.appendChild(el('div', { 'class': 'typedTitle' }, 'ELEVATION ZONE / HILL'));
        const curve = select([
          ['quad', 'Quadratic (game default)'], ['linear', 'linear'],
          ['smoothstep', 'smoothstep'], ['ease-out', 'ease-out']
        ], obj.falloffCurve || 'quad');
        curve.id = 'typedHillCurve';
        host.appendChild(field('Falloff curve', curve));
        const ef = el('input', { type: 'number', id: 'typedHillEdgeFalloff', min: '0', max: '25', step: '0.5' });
        ef.value = String(num(obj.edgeFalloff, 0));
        host.appendChild(field('Edge falloff (0–25m)', ef));
        host.appendChild(el('p', { 'class': 'hintLine' }, 'Edge falloff feathers the outer rim beyond the radius; use Bake elevation to bake curves/feather into the export grid.'));
      } else if (kind === 'road') {
        host.appendChild(el('div', { 'class': 'typedTitle' }, 'ROAD / SPLINE'));
        const rt = select([
          ['paved', 'Paved'], ['gravel', 'Gravel'], ['dirt', 'Dirt'], ['boardwalk', 'Boardwalk']
        ], obj.type || 'paved');
        rt.id = 'typedRoadType';
        host.appendChild(field('Road type', rt));
        const curve = select([
          ['linear', 'Linear (straight segments)'],
          ['catmull', 'Catmull-Rom spline'],
          ['bezier', 'Bezier curve handles']
        ], obj.curve || 'linear');
        curve.id = 'typedRoadCurve';
        host.appendChild(field('Curve mode', curve));
        host.appendChild(checkbox('typedRoadSidewalk', !!obj.sidewalk, 'Sidewalk profile'));
        host.appendChild(checkbox('typedRoadShoulder', !!obj.shoulder, 'Shoulder profile'));
        host.appendChild(checkbox('typedRoadClosed', !!obj.closed, 'Closed loop'));
        const sw = el('input', { type: 'number', id: 'typedRoadSidewalkWidth', min: '0.5', max: '10', step: '0.1' });
        sw.value = String(num(obj.sidewalkWidth, 2.2));
        host.appendChild(field('Sidewalk width (m)', sw));
        const sh = el('input', { type: 'number', id: 'typedRoadShoulderWidth', min: '0.2', max: '10', step: '0.1' });
        sh.value = String(num(obj.shoulderWidth, 1.4));
        host.appendChild(field('Shoulder width (m)', sh));
        if (primaryRef.vertex != null) {
          const wv = el('div', { 'class': 'hintLine' }, 'Vertex ' + (primaryRef.vertex + 1) + ' selected: edit X/Z/Width above; curve handles and width handles are draggable in 2D.');
          host.appendChild(wv);
        } else {
          host.appendChild(el('p', { 'class': 'hintLine' }, 'Select the road to see draggable Bezier handles and per-vertex width handles in 2D.'));
        }
      } else if (kind === 'asset' || kind === 'building' || kind === 'landmark') {
        host.appendChild(el('div', { 'class': 'typedTitle' }, kind.toUpperCase() + ' TYPED PROPERTIES'));
        const tags = el('input', { type: 'text', id: 'typedTags', placeholder: 'coastal, house, palm' });
        tags.value = tagsToString(obj.tags);
        host.appendChild(field('Tags (comma separated)', tags));
        if (obj.type === 'model' || obj.type === 'glb' || obj.type === 'gltf' || kind === 'asset') {
          const yOff = el('input', { type: 'number', id: 'typedYOffset', step: '0.1' });
          yOff.value = String(num(obj.y, 0));
          host.appendChild(field('Elevation offset Y (m)', yOff));
          if (obj.seatedElevation != null) {
            host.appendChild(el('p', { 'class': 'hintLine' }, 'Seated on terrain at Y ' + num(obj.seatedElevation, 0).toFixed(2) + 'm (surface snap).'));
          }
        }
        if (obj.prefabId) {
          host.appendChild(el('p', { 'class': 'hintLine' }, 'Part of prefab · instance ' + (obj.prefabInstanceId || '—')));
        }
      } else if (kind === 'mission') {
        host.appendChild(el('div', { 'class': 'typedTitle' }, 'MISSION WAYPOINT'));
        host.appendChild(el('p', { 'class': 'hintLine' }, 'Edit action, altitude, speed, hold and POI in the INAV MISSIONS panel (Tools tab).'));
      }

      // Populate duplicate offset inputs from state.
      const dx = ctx.$('dupOffsetX');
      const dz = ctx.$('dupOffsetZ');
      if (dx && document.activeElement !== dx) dx.value = String(num(state.duplicateOffset && state.duplicateOffset.x, 2));
      if (dz && document.activeElement !== dz) dz.value = String(num(state.duplicateOffset && state.duplicateOffset.z, 0));
    },

    read(ctx) {
      const v = {};
      const g = ctx.$;
      function val(id) { const e = g(id); return e ? e.value : null; }
      function chk(id) { const e = g(id); return e ? !!e.checked : null; }
      if (g('typedTerrainType')) {
        v.terrainType = val('typedTerrainType');
        v.terrainStack = val('typedTerrainStack');
        v.terrainFalloff = num(val('typedTerrainFalloff'), 0);
        v.terrainCurve = val('typedTerrainCurve');
        v.terrainElevation = num(val('typedTerrainElev'), 0);
      }
      if (g('typedHillCurve')) {
        v.hillCurve = val('typedHillCurve');
        v.hillEdgeFalloff = num(val('typedHillEdgeFalloff'), 0);
      }
      if (g('typedRoadType')) {
        v.roadType = val('typedRoadType');
        v.roadCurve = val('typedRoadCurve');
        v.roadSidewalk = chk('typedRoadSidewalk');
        v.roadShoulder = chk('typedRoadShoulder');
        v.roadClosed = chk('typedRoadClosed');
        v.roadSidewalkWidth = num(val('typedRoadSidewalkWidth'), 2.2);
        v.roadShoulderWidth = num(val('typedRoadShoulderWidth'), 1.4);
      }
      if (g('typedTags')) v.tags = parseTags(val('typedTags'));
      if (g('typedYOffset')) v.yOffset = num(val('typedYOffset'), 0);
      return v;
    },

    applyTyped(ctx, ref, obj, v) {
      if (!ref || !obj) return false;
      const kind = kindOf(ref, obj);
      if (kind === 'terrain') {
        if (v.terrainType) obj.type = v.terrainType;
        if (v.terrainStack) obj.stackLayer = v.terrainStack;
        if (v.terrainFalloff != null) obj.edgeFalloff = Math.max(0, Math.min(25, num(v.terrainFalloff, 0)));
        if (v.terrainCurve) obj.falloffCurve = v.terrainCurve;
        if (v.terrainElevation != null) obj.elevation = num(v.terrainElevation, 0);
        return true;
      }
      if (kind === 'hill') {
        if (v.hillCurve) obj.falloffCurve = v.hillCurve;
        if (v.hillEdgeFalloff != null) obj.edgeFalloff = Math.max(0, Math.min(25, num(v.hillEdgeFalloff, 0)));
        return true;
      }
      if (kind === 'road') {
        if (v.roadType) obj.type = v.roadType;
        if (v.roadCurve) obj.curve = v.roadCurve;
        if (v.roadSidewalk != null) obj.sidewalk = !!v.roadSidewalk;
        if (v.roadShoulder != null) obj.shoulder = !!v.roadShoulder;
        if (v.roadClosed != null) obj.closed = !!v.roadClosed;
        if (v.roadSidewalkWidth != null) obj.sidewalkWidth = Math.max(0.2, num(v.roadSidewalkWidth, 2.2));
        if (v.roadShoulderWidth != null) obj.shoulderWidth = Math.max(0.2, num(v.roadShoulderWidth, 1.4));
        if (obj.curve === 'bezier' && !obj.handles) {
          obj.handles = (obj.points || []).map(function () { return null; });
        }
        if (CC.EditorRoads) CC.EditorRoads.ensureRoad(obj);
        return true;
      }
      if (kind === 'asset' || kind === 'building' || kind === 'landmark') {
        if (v.tags) {
          if (v.tags.length) obj.tags = v.tags.slice();
          else delete obj.tags;
        }
        if (v.yOffset != null && kind === 'asset') obj.y = num(v.yOffset, 0);
        return true;
      }
      return false;
    },

    applyToAll(ctx, v) {
      const refs = ctx.getSelectionRefs();
      let changed = 0;
      refs.forEach(function (ref) {
        const obj = ctx.getObjectByRef(ref);
        if (!obj) return;
        if (Inspector.applyTyped(ctx, ref, obj, v)) changed++;
      });
      return changed;
    }
  });
})();
