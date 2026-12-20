/* Coastal Cruise Map Editor - map validation checks and overlay markers. */
(function () {
  'use strict';
  const CC = (window.CC = window.CC || {});

  function num(v, fb) { const n = Number(v); return Number.isFinite(n) ? n : fb; }

  function rectPolygon(o) {
    const w = Math.max(0.5, num(o.w, 8)) * 0.5;
    const l = Math.max(0.5, num(o.l, 8)) * 0.5;
    const rot = num(o.rot, 0);
    const c = Math.cos(rot), s = Math.sin(rot);
    // Local +X axis (c, -s), local +Z axis (s, c).
    const ax = c, az = -s;
    const bx = s, bz = c;
    return [
      [o.x + ax * w + bx * l, o.z + az * w + bz * l],
      [o.x - ax * w + bx * l, o.z - az * w + bz * l],
      [o.x - ax * w - bx * l, o.z - az * w - bz * l],
      [o.x + ax * w - bx * l, o.z + az * w - bz * l]
    ];
  }

  function circlePolygon(x, z, r, sides) {
    const n = sides || 8;
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      out.push([x + Math.cos(a) * r, z + Math.sin(a) * r]);
    }
    return out;
  }

  function projectPoly(poly, ax, az) {
    let min = Infinity, max = -Infinity;
    for (let i = 0; i < poly.length; i++) {
      const v = poly[i][0] * ax + poly[i][1] * az;
      if (v < min) min = v;
      if (v > max) max = v;
    }
    return [min, max];
  }

  function satOverlap(a, b) {
    let minOverlap = Infinity;
    const polys = [a, b];
    for (let p = 0; p < 2; p++) {
      const poly = polys[p];
      for (let i = 0; i < poly.length; i++) {
        const p1 = poly[i], p2 = poly[(i + 1) % poly.length];
        const ex = p2[0] - p1[0], ez = p2[1] - p1[1];
        const len = Math.hypot(ex, ez) || 1;
        const nx = -ez / len, nz = ex / len;
        const ra = projectPoly(a, nx, nz);
        const rb = projectPoly(b, nx, nz);
        const overlap = Math.min(ra[1], rb[1]) - Math.max(ra[0], rb[0]);
        if (overlap <= 0) return 0;
        if (overlap < minOverlap) minOverlap = overlap;
      }
    }
    return minOverlap;
  }

  function footprintFor(ctx, kind, obj) {
    if (!obj) return null;
    const x = num(obj.x, 0), z = num(obj.z, 0);
    if (kind === 'asset' && obj.type === 'tree') {
      const r = Math.max(1, 2.2 * num(obj.scale, 1));
      return { poly: circlePolygon(x, z, r), x: x, z: z, r: r, name: obj.name || 'Tree' };
    }
    if (kind === 'asset' && (obj.type === 'model' || obj.type === 'glb' || obj.type === 'gltf')) {
      const fp = ctx.modelFootprint ? ctx.modelFootprint(obj) : null;
      const w = fp ? fp.w : num(obj.w, 4);
      const l = fp ? fp.l : num(obj.l, 4);
      if (!(w > 0) || !(l > 0)) return null;
      return {
        poly: rectPolygon({ x: x, z: z, w: w, l: l, rot: num(obj.rot, 0) }),
        x: x, z: z, r: Math.hypot(w, l) * 0.5,
        name: obj.name || obj.model || 'Model', w: w, l: l
      };
    }
    if (kind === 'building' || kind === 'landmark' || (kind === 'asset' && (obj.type === 'building' || obj.type === 'bridge' || obj.w))) {
      const w = Math.max(0.5, num(obj.w, 8)), l = Math.max(0.5, num(obj.l, 8));
      return {
        poly: rectPolygon({ x: x, z: z, w: w, l: l, rot: num(obj.rot, 0) }),
        x: x, z: z, r: Math.hypot(w, l) * 0.5,
        name: obj.name || (kind + ' #' + (obj.id || '')), w: w, l: l
      };
    }
    return null;
  }

  const Validation = (CC.EditorValidation = {
    ensure(state) {
      if (!Array.isArray(state.validationIssues)) state.validationIssues = [];
      if (state.showValidationOverlay == null) state.showValidationOverlay = true;
    },

    run(ctx) {
      const state = ctx.getState();
      Validation.ensure(state);
      const issues = [];
      let serial = 0;
      const maxIssues = 400;

      function add(issue) {
        if (issues.length >= maxIssues) return;
        issue.id = 'v' + (++serial) + '_' + issue.type;
        issues.push(issue);
      }

      // ---- overlapping / colliding objects ----
      const objs = [];
      (state.buildings || []).forEach(function (a, i) {
        if (!a) return;
        const fp = footprintFor(ctx, 'building', a);
        if (fp) objs.push({ kind: 'building', ref: { kind: 'building', index: i }, obj: a, fp: fp });
      });
      (state.landmarks || []).forEach(function (a, i) {
        if (!a) return;
        const fp = footprintFor(ctx, 'landmark', a);
        if (fp) objs.push({ kind: 'landmark', ref: { kind: 'landmark', index: i }, obj: a, fp: fp });
      });
      (state.assets || []).forEach(function (a, i) {
        if (!a || a.hidden || a.type === 'bridge') return;
        const fp = footprintFor(ctx, 'asset', a);
        if (fp) objs.push({ kind: 'asset', ref: { kind: 'asset', index: i }, obj: a, fp: fp });
      });
      for (let i = 0; i < objs.length; i++) {
        for (let j = i + 1; j < objs.length; j++) {
          const a = objs[i], b = objs[j];
          // Skip items from the same prefab instance (they were authored together).
          if (a.obj.prefabInstanceId && a.obj.prefabInstanceId === b.obj.prefabInstanceId) continue;
          const dc = Math.hypot(a.fp.x - b.fp.x, a.fp.z - b.fp.z);
          if (dc > a.fp.r + b.fp.r + 0.2) continue;
          const depth = satOverlap(a.fp.poly, b.fp.poly);
          if (depth > 0.35) {
            add({
              type: 'overlap', severity: 'warning',
              title: 'Overlapping objects (' + depth.toFixed(1) + 'm)',
              message: a.kind + ' "' + a.fp.name + '" overlaps ' + b.kind + ' "' + b.fp.name + '" by ~' +
                depth.toFixed(1) + 'm.',
              x: (a.fp.x + b.fp.x) * 0.5, z: (a.fp.z + b.fp.z) * 0.5,
              radius: Math.max(10, Math.max(a.fp.r, b.fp.r)),
              refs: [a.ref, b.ref], depth: depth
            });
          }
        }
      }

      // ---- road endpoint disconnected gaps < 2m ----
      const roads = state.roads || [];
      const gapTol = 2.0;
      const roadEndpoints = [];
      roads.forEach(function (road, ri) {
        if (!road || !Array.isArray(road.points) || road.points.length < 2) return;
        const pts = road.points;
        if (!road.closed) {
          roadEndpoints.push({ road: ri, vertex: 0, x: pts[0][0], z: pts[0][1] });
          const li = pts.length - 1;
          roadEndpoints.push({ road: ri, vertex: li, x: pts[li][0], z: pts[li][1] });
        }
      });
      function pointToRoadDist(px, pz, road) {
        const pts = road.points || [];
        let best = { dist: Infinity, t: 0, seg: 0, x: px, z: pz, vertex: null };
        for (let i = 0; i < pts.length; i++) {
          const d = Math.hypot(px - pts[i][0], pz - pts[i][1]);
          if (d < best.dist) best = { dist: d, t: 0, seg: i, x: pts[i][0], z: pts[i][1], vertex: i };
        }
        const segs = pts.length - 1 + (road.closed ? 1 : 0);
        for (let i = 0; i < segs; i++) {
          const a = pts[i], b = pts[(i + 1) % pts.length];
          const dx = b[0] - a[0], dz = b[1] - a[1];
          const l2 = dx * dx + dz * dz || 1e-9;
          let t = ((px - a[0]) * dx + (pz - a[1]) * dz) / l2;
          t = Math.max(0, Math.min(1, t));
          const qx = a[0] + dx * t, qz = a[1] + dz * t;
          const d = Math.hypot(px - qx, pz - qz);
          if (d < best.dist) best = { dist: d, t: t, seg: i, x: qx, z: qz, vertex: null };
        }
        return best;
      }
      const gapPairs = {};
      roadEndpoints.forEach(function (ep) {
        let nearest = null;
        roads.forEach(function (road, oi) {
          if (oi === ep.road || !road || !road.points) return;
          const r = pointToRoadDist(ep.x, ep.z, road);
          if (!nearest || r.dist < nearest.dist) nearest = { dist: r.dist, x: r.x, z: r.z, road: oi };
        });
        if (nearest && nearest.dist > 0.05 && nearest.dist < gapTol) {
          const key = Math.min(ep.road, nearest.road) + '-' + Math.max(ep.road, nearest.road) + '@' +
            Math.round(ep.x) + ',' + Math.round(ep.z);
          if (gapPairs[key]) return;
          gapPairs[key] = true;
          const ra = roads[ep.road] || {}, rb = roads[nearest.road] || {};
          add({
            type: 'road-gap', severity: 'warning',
            title: 'Road endpoint gap ' + nearest.dist.toFixed(2) + 'm',
            message: 'Endpoint of "' + (ra.name || ('Road ' + (ep.road + 1))) + '" is ' +
              nearest.dist.toFixed(2) + 'm from "' + (rb.name || ('Road ' + (nearest.road + 1))) +
              '" (disconnected gap < 2m).',
            x: (ep.x + nearest.x) * 0.5, z: (ep.z + nearest.z) * 0.5,
            radius: Math.max(8, nearest.dist * 4),
            refs: [{ kind: 'road', index: ep.road, vertex: ep.vertex }, { kind: 'road', index: nearest.road }],
            gap: nearest.dist
          });
        }
      });

      // ---- submerged assets (clearance < 0) ----
      const terrain = CC.EditorTerrain;
      const waterLevel = terrain ? terrain.waterLevel(state) : 0;
      const submergedRefs = [];
      function checkSubmerged(kind, arr) {
        (arr || []).forEach(function (a, i) {
          if (!a || a.x == null || a.z == null) return;
          if (kind === 'asset' && a.type === 'bridge') return;
          const terrainElev = terrain ? terrain.terrainHeightAt(state, num(a.x, 0), num(a.z, 0)) : 0;
          const elev = terrainElev + num(a.y, 0);
          const clearance = elev - waterLevel;
          if (clearance < -0.05) {
            submergedRefs.push({ kind: kind, index: i });
            add({
              type: 'submerged', severity: 'error',
              title: 'Asset below water level (' + clearance.toFixed(2) + 'm)',
              message: kind + ' "' + (a.name || a.model || a.id || (kind + ' #' + (i + 1))) +
                '" clearance ' + clearance.toFixed(2) + 'm below water level ' + waterLevel.toFixed(1) + 'm.',
              x: num(a.x, 0), z: num(a.z, 0),
              radius: Math.max(8, Math.hypot(num(a.w, 4), num(a.l, 4)) * 0.5),
              ref: { kind: kind, index: i }, clearance: clearance
            });
          }
        });
      }
      checkSubmerged('asset', state.assets);
      checkSubmerged('building', state.buildings);
      checkSubmerged('landmark', state.landmarks);

      // ---- missing model / texture paths ----
      const models = (CC.AssetLoader && CC.AssetLoader.models) || {};
      const textures = (CC.GeneratedAssets && CC.GeneratedAssets.textures) || {};
      const gtaTex = (CC.GTAImport && CC.GTAImport.textures) || {};
      (state.assets || []).forEach(function (a, i) {
        if (!a) return;
        if (a.type === 'model' || a.type === 'glb' || a.type === 'gltf') {
          const key = a.model || a.modelKey || a.key || '';
          if (!key || !models[key]) {
            add({
              type: 'missing-model', severity: 'error',
              title: 'Missing model path' + (key ? ': ' + key : ''),
              message: 'Asset "' + (a.name || a.id || ('Model #' + (i + 1))) + '" references missing model ' +
                (key ? '"' + key + '"' : '(no model key)') + '.',
              x: num(a.x, 0), z: num(a.z, 0), radius: 18,
              ref: { kind: 'asset', index: i }
            });
          }
        }
        if (a.texture && !textures[a.texture] && !gtaTex[a.texture]) {
          add({
            type: 'missing-texture', severity: 'error',
            title: 'Missing texture path: ' + a.texture,
            message: 'Asset "' + (a.name || a.id || ('Asset #' + (i + 1))) + '" references missing texture "' +
              a.texture + '".',
            x: num(a.x, 0), z: num(a.z, 0), radius: 16,
            ref: { kind: 'asset', index: i }
          });
        }
      });

      state.validationIssues = issues;
      state.validationRunAt = Date.now();
      state.selectedValidationIssueId = null;
      Validation.renderPanel(ctx);
      ctx.render();
      if (CC.MapPreview3D && CC.MapPreview3D.refresh) CC.MapPreview3D.refresh();
      const errors = issues.filter(function (i) { return i.severity === 'error'; }).length;
      ctx.setMessage(issues.length
        ? 'Validate Map: ' + issues.length + ' issue(s) found (' + errors + ' error' + (errors === 1 ? '' : 's') + '). Click an issue to focus the camera.'
        : 'Validate Map: no issues found — overlaps, road gaps, submerged assets and missing paths are clean.');
      return issues;
    },

    clear(ctx) {
      const state = ctx.getState();
      state.validationIssues = [];
      state.selectedValidationIssueId = null;
      Validation.renderPanel(ctx);
      ctx.render();
      if (CC.MapPreview3D && CC.MapPreview3D.refresh) CC.MapPreview3D.refresh();
      ctx.setMessage('Validation results cleared.');
    },

    focusIssue(ctx, issue) {
      if (!issue) return;
      const state = ctx.getState();
      state.selectedValidationIssueId = issue.id;
      ctx.focusPosition(issue.x, issue.z, issue.radius || 30);
      if (issue.refs && issue.refs.length) {
        ctx.setSelectionRefs(issue.refs.slice(0, 8));
      } else if (issue.ref) {
        ctx.setSelectionRefs([issue.ref]);
      }
      ctx.afterSelectionChange();
      Validation.renderPanel(ctx);
      ctx.render();
    },

    drawOverlay(ctx2d, state, worldToScreen, view) {
      Validation.ensure(state);
      if (!state.showValidationOverlay || !state.validationIssues.length) return;
      const scale = (view && view.scale) || 1;
      ctx2d.save();
      state.validationIssues.forEach(function (issue, i) {
        if (!Number.isFinite(issue.x) || !Number.isFinite(issue.z)) return;
        const p = worldToScreen(issue.x, issue.z);
        const color = issue.type === 'overlap' ? '#ff8c42'
          : issue.type === 'road-gap' ? '#35c6d8'
            : issue.type === 'submerged' ? '#e060e0' : '#ff5050';
        const selected = state.selectedValidationIssueId === issue.id;
        const r = Math.max(8, Math.min(90, (issue.radius || 12) * scale));
        ctx2d.strokeStyle = color;
        ctx2d.fillStyle = selected ? 'rgba(255,255,255,0.18)' : 'rgba(255,60,60,0.08)';
        ctx2d.lineWidth = selected ? 3 : 2;
        ctx2d.setLineDash(selected ? [] : [4, 3]);
        ctx2d.beginPath();
        ctx2d.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.stroke();
        ctx2d.setLineDash([]);
        ctx2d.beginPath();
        ctx2d.moveTo(p.x - 5, p.y); ctx2d.lineTo(p.x + 5, p.y);
        ctx2d.moveTo(p.x, p.y - 5); ctx2d.lineTo(p.x, p.y + 5);
        ctx2d.stroke();
        if (scale > 0.16) {
          ctx2d.font = 'bold 10px Arial';
          const tag = (issue.type === 'overlap' ? 'OVL' : issue.type === 'road-gap' ? 'GAP' :
            issue.type === 'submerged' ? 'SUB' : 'PATH') + ' ' + (i + 1);
          const tw = ctx2d.measureText(tag).width;
          ctx2d.fillStyle = 'rgba(10,16,20,0.8)';
          ctx2d.fillRect(p.x + 7, p.y - 14, tw + 8, 14);
          ctx2d.fillStyle = color;
          ctx2d.fillText(tag, p.x + 11, p.y - 3);
        }
      });
      ctx2d.restore();
    },

    renderPanel(ctx) {
      const state = ctx.getState();
      Validation.ensure(state);
      const host = ctx.$('validationList');
      const summary = ctx.$('validationSummary');
      const issues = state.validationIssues || [];
      if (summary) {
        if (!issues.length) {
          summary.textContent = state.validationRunAt ? 'No issues found.' : 'Run “Validate Map” to check overlaps, road gaps, submerged assets and missing asset paths.';
        } else {
          const counts = { overlap: 0, 'road-gap': 0, submerged: 0, 'missing-model': 0, 'missing-texture': 0 };
          issues.forEach(function (i) { counts[i.type] = (counts[i.type] || 0) + 1; });
          summary.textContent = issues.length + ' issue(s): ' +
            (counts.overlap ? counts.overlap + ' overlap · ' : '') +
            (counts['road-gap'] ? counts['road-gap'] + ' road gap · ' : '') +
            (counts.submerged ? counts.submerged + ' submerged · ' : '') +
            ((counts['missing-model'] + counts['missing-texture']) ? (counts['missing-model'] + counts['missing-texture']) + ' missing path · ' : '') +
            'click an issue to focus.';
        }
      }
      if (!host) return;
      host.textContent = '';
      if (!issues.length) {
        const empty = document.createElement('div');
        empty.className = 'empty';
        empty.textContent = state.validationRunAt ? '✓ No validation issues.' : 'No validation run yet.';
        host.appendChild(empty);
        return;
      }
      issues.forEach(function (issue, i) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'issueRow sev-' + issue.severity +
          (state.selectedValidationIssueId === issue.id ? ' selected' : '');
        const badge = document.createElement('span');
        badge.className = 'issueBadge';
        badge.textContent = issue.severity === 'error' ? '✖' : '▲';
        row.appendChild(badge);
        const body = document.createElement('span');
        body.className = 'issueBody';
        const title = document.createElement('b');
        title.textContent = (i + 1) + '. ' + issue.title;
        const msg = document.createElement('small');
        msg.textContent = issue.message;
        body.appendChild(title);
        body.appendChild(msg);
        row.appendChild(body);
        row.addEventListener('click', function () { Validation.focusIssue(ctx, issue); });
        host.appendChild(row);
      });
    },

    init(ctx) {
      const state = ctx.getState();
      Validation.ensure(state);
      const runBtn = ctx.$('validateBtn');
      if (runBtn) runBtn.addEventListener('click', function () { Validation.run(ctx); });
      const runSide = ctx.$('validateRunBtn');
      if (runSide) runSide.addEventListener('click', function () { Validation.run(ctx); });
      const clearBtn = ctx.$('validateClearBtn');
      if (clearBtn) clearBtn.addEventListener('click', function () { Validation.clear(ctx); });
      const overlay = ctx.$('showValidationOverlay');
      if (overlay) {
        overlay.checked = state.showValidationOverlay !== false;
        overlay.addEventListener('change', function () {
          state.showValidationOverlay = overlay.checked;
          ctx.render();
          if (CC.MapPreview3D && CC.MapPreview3D.refresh) CC.MapPreview3D.refresh();
        });
      }
      Validation.renderPanel(ctx);
    }
  });
})();
