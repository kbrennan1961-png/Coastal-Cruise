/* Coastal Cruise Map Editor - spline/curved roads, width handles and profiles.
   Runtime only understands straight point polylines, so curved roads are sampled
   into `points` on export while original control points live in `roadCurve`. */
(function () {
  'use strict';
  const CC = (window.CC = window.CC || {});

  const ROAD_COLORS = { paved: '#3f454c', gravel: '#9b8e75', dirt: '#8a6b4a', boardwalk: '#a87b4e' };

  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function num(v, fb) { const n = Number(v); return isFinite(n) ? n : fb; }

  function tangentAt(road, i) {
    const pts = road.points || [];
    const n = pts.length;
    if (!n) return [0, 0];
    if (road.closed) {
      const prev = pts[(i - 1 + n) % n], next = pts[(i + 1) % n];
      return [next[0] - prev[0], next[1] - prev[1]];
    }
    const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(n - 1, i + 1)];
    return [next[0] - prev[0], next[1] - prev[1]];
  }

  function defaultHandle(road, i, which) {
    const t = tangentAt(road, i);
    // Reasonable cubic handle length for a smooth node.
    const k = which === 'out' ? 1 / 6 : -1 / 6;
    return [t[0] * k, t[1] * k];
  }

  function handleAt(road, i, which) {
    const h = road.handles && road.handles[i];
    if (h && Array.isArray(h[which])) return h[which];
    if (h && Array.isArray(h[which === 'in' ? 'in' : 'out'])) return h[which];
    return defaultHandle(road, i, which);
  }

  const Roads = (CC.EditorRoads = {
    ROAD_COLORS: ROAD_COLORS,

    ensureRoad(road) {
      if (!road) return road;
      if (!Array.isArray(road.points)) road.points = [];
      if (road.closed == null) road.closed = false;
      if (road.type == null) road.type = 'paved';
      if (!(Number(road.width) > 0)) road.width = 12;
      if (road.roadCurve && Array.isArray(road.roadCurve.controlPoints)) {
        road.points = clone(road.roadCurve.controlPoints);
        road.curve = road.roadCurve.type || 'catmull';
        road.handles = clone(road.roadCurve.handles || null);
        road.pointWidths = clone(road.roadCurve.pointWidths || null);
      }
      if (!road.curve) road.curve = 'linear';
      if (road.sidewalk == null) road.sidewalk = false;
      if (road.shoulder == null) road.shoulder = false;
      if (!(Number(road.sidewalkWidth) > 0)) road.sidewalkWidth = 2.2;
      if (!(Number(road.shoulderWidth) > 0)) road.shoulderWidth = 1.4;
      if (road.pointWidths && !Array.isArray(road.pointWidths)) road.pointWidths = null;
      if (road.handles && !Array.isArray(road.handles)) road.handles = null;
      if (road.pointWidths) {
        while (road.pointWidths.length < road.points.length) road.pointWidths.push(road.width);
      }
      return road;
    },

    widthAt(road, i) {
      if (road && Array.isArray(road.pointWidths) && road.pointWidths[i] != null) {
        return Math.max(1, num(road.pointWidths[i], road.width || 12));
      }
      return Math.max(1, num(road && road.width, 12));
    },

    widthBetween(road, i, j, t) {
      const a = Roads.widthAt(road, i);
      const b = Roads.widthAt(road, j);
      return a + (b - a) * t;
    },

    handlesFor(road, selectedVertex) {
      const pts = road && road.points || [];
      const out = [];
      if (!pts.length) return out;
      const verts = selectedVertex != null ? [selectedVertex] : pts.map(function (_, i) { return i; });
      if (road.curve === 'bezier') {
        verts.forEach(function (i) {
          const p = pts[i];
          if (!p) return;
          const hin = handleAt(road, i, 'in');
          const hout = handleAt(road, i, 'out');
          out.push({ type: 'curveIn', vertex: i, x: p[0] + hin[0], z: p[1] + hin[1] });
          out.push({ type: 'curveOut', vertex: i, x: p[0] + hout[0], z: p[1] + hout[1] });
        });
      }
      // Width handles on each relevant vertex (both sides).
      verts.forEach(function (i) {
        const p = pts[i];
        if (!p) return;
        const t = tangentAt(road, i);
        const len = Math.hypot(t[0], t[1]) || 1;
        const nx = -t[1] / len, nz = t[0] / len;
        const half = Roads.widthAt(road, i) * 0.5;
        out.push({ type: 'width', vertex: i, side: 1, x: p[0] + nx * half, z: p[1] + nz * half });
        out.push({ type: 'width', vertex: i, side: -1, x: p[0] - nx * half, z: p[1] - nz * half });
      });
      return out;
    },

    applyHandleDrag(road, handle, x, z) {
      if (!road || !handle) return;
      const pts = road.points || [];
      const p = pts[handle.vertex];
      if (!p) return;
      if (handle.type === 'width') {
        const t = tangentAt(road, handle.vertex);
        const len = Math.hypot(t[0], t[1]) || 1;
        const nx = -t[1] / len, nz = t[0] / len;
        const dist = Math.abs((x - p[0]) * nx + (z - p[1]) * nz);
        if (!Array.isArray(road.pointWidths)) road.pointWidths = pts.map(function () { return road.width || 12; });
        road.pointWidths[handle.vertex] = Math.max(2, Math.min(80, dist * 2));
        return;
      }
      if (!Array.isArray(road.handles)) road.handles = pts.map(function () { return null; });
      if (!road.handles[handle.vertex]) road.handles[handle.vertex] = {};
      const key = handle.type === 'curveIn' ? 'in' : 'out';
      road.handles[handle.vertex][key] = [x - p[0], z - p[1]];
    },

    sampleRoad(road, opts) {
      Roads.ensureRoad(road);
      const pts = road.points || [];
      if (pts.length < 2) return [];
      const curve = road.curve || 'linear';
      const res = [];
      const closed = !!road.closed;
      const segCount = pts.length - 1 + (closed ? 1 : 0);
      if (curve === 'linear') {
        for (let i = 0; i < pts.length; i++) {
          res.push({ x: pts[i][0], z: pts[i][1], w: Roads.widthAt(road, i), vertex: i });
        }
        if (closed) res.push({ x: pts[0][0], z: pts[0][1], w: Roads.widthAt(road, 0), vertex: 0 });
        return res;
      }
      const maxStep = (opts && opts.step) || 4;
      for (let s = 0; s < segCount; s++) {
        const i0 = s;
        const i1 = (s + 1) % pts.length;
        const p0 = pts[i0], p1 = pts[i1];
        const approx = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        const steps = Math.max(3, Math.min(64, Math.ceil(approx / maxStep)));
        for (let k = 0; k < steps; k++) {
          const t = k / steps;
          let x, z;
          if (curve === 'bezier') {
            const hout = handleAt(road, i0, 'out');
            const hin = handleAt(road, i1, 'in');
            const c1x = p0[0] + hout[0], c1z = p0[1] + hout[1];
            const c2x = p1[0] + hin[0], c2z = p1[1] + hin[1];
            const u = {
              x: p0[0], z: p0[1], w: Roads.widthAt(road, i0), vertex: i0
            };
            const om = 1 - t;
            x = om * om * om * p0[0] + 3 * om * om * t * c1x + 3 * om * t * t * c2x + t * t * t * p1[0];
            z = om * om * om * p0[1] + 3 * om * om * t * c1z + 3 * om * t * t * c2z + t * t * t * p1[1];
            void u;
          } else {
            // Catmull-Rom (uniform).
            const pm = closed ? pts[(i0 - 1 + pts.length) % pts.length] : pts[Math.max(0, i0 - 1)];
            const pn = closed ? pts[(i1 + 1) % pts.length] : pts[Math.min(pts.length - 1, i1 + 1)];
            const t2 = t * t, t3 = t2 * t;
            x = 0.5 * ((2 * p0[0]) + (-pm[0] + p1[0]) * t +
              (2 * pm[0] - 5 * p0[0] + 4 * p1[0] - pn[0]) * t2 +
              (-pm[0] + 3 * p0[0] - 3 * p1[0] + pn[0]) * t3);
            z = 0.5 * ((2 * p0[1]) + (-pm[1] + p1[1]) * t +
              (2 * pm[1] - 5 * p0[1] + 4 * p1[1] - pn[1]) * t2 +
              (-pm[1] + 3 * p0[1] - 3 * p1[1] + pn[1]) * t3);
          }
          res.push({
            x: x, z: z,
            w: Roads.widthBetween(road, i0, i1, t),
            vertex: null
          });
        }
      }
      if (!closed) {
        const last = pts.length - 1;
        res.push({ x: pts[last][0], z: pts[last][1], w: Roads.widthAt(road, last), vertex: last });
      } else {
        res.push({ x: pts[0][0], z: pts[0][1], w: Roads.widthAt(road, 0), vertex: 0 });
      }
      return res;
    },

    // Export a clone ready for MapEdits.js: curved roads are sampled into
    // straight runtime points while control geometry is kept in roadCurve.
    exportRoad(road) {
      Roads.ensureRoad(road);
      const out = clone(road);
      if (road.curve && road.curve !== 'linear') {
        out.roadCurve = {
          type: road.curve,
          controlPoints: clone(road.points),
          handles: clone(road.handles || null),
          pointWidths: clone(road.pointWidths || null)
        };
        const sampled = Roads.sampleRoad(road, { step: 4 });
        out.points = sampled.map(function (p) {
          return [Math.round(p.x * 1000) / 1000, Math.round(p.z * 1000) / 1000];
        });
      } else {
        delete out.roadCurve;
      }
      return out;
    },

    // Insert/magnet shared junction vertices on nearby roads.
    joinJunctions(state, road, pointIndex, opts) {
      if (!road || !Array.isArray(road.points)) return [];
      const tol = (opts && opts.tolerance) || 0.65;
      const indices = pointIndex == null ? road.points.map(function (_, i) { return i; }) : [pointIndex];
      const affected = [];
      const roads = state.roads || [];
      indices.forEach(function (vi) {
        const p = road.points[vi];
        if (!p) return;
        roads.forEach(function (other) {
          if (other === road || !other || !Array.isArray(other.points) || other.points.length < 2) return;
          let snappedToVertex = false;
          for (let j = 0; j < other.points.length; j++) {
            const q = other.points[j];
            if (Math.hypot(p[0] - q[0], p[1] - q[1]) <= tol) {
              p[0] = q[0]; p[1] = q[1];
              snappedToVertex = true;
              affected.push({ road: other, vertex: j });
              break;
            }
          }
          if (snappedToVertex) return;
          const segs = other.points.length - 1 + (other.closed ? 1 : 0);
          for (let si = 0; si < segs; si++) {
            const a = other.points[si];
            const b = other.points[(si + 1) % other.points.length];
            const dx = b[0] - a[0], dz = b[1] - a[1];
            const l2 = dx * dx + dz * dz || 1e-9;
            const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2;
            if (t <= 0.02 || t >= 0.98) continue;
            const qx = a[0] + dx * t, qz = a[1] + dz * t;
            if (Math.hypot(p[0] - qx, p[1] - qz) <= tol) {
              // Snap our vertex exactly onto the other road and split its segment.
              p[0] = qx; p[1] = qz;
              const insertAt = si + 1;
              other.points.splice(insertAt, 0, [qx, qz]);
              if (Array.isArray(other.pointWidths)) {
                const w = Roads.widthBetween(other, si, (si + 1) % other.points.length, t);
                other.pointWidths.splice(insertAt, 0, w);
              }
              if (Array.isArray(other.handles)) {
                other.handles.splice(insertAt, 0, null);
              }
              affected.push({ road: other, vertex: insertAt });
              if (CC.EditorRoads.ensureRoad) CC.EditorRoads.ensureRoad(other);
              break;
            }
          }
        });
      });
      return affected;
    },

    findJunctions(state) {
      const roads = state.roads || [];
      const nodes = [];
      function nodeAt(x, z) {
        for (let i = 0; i < nodes.length; i++) {
          if (Math.hypot(nodes[i].x - x, nodes[i].z - z) <= 0.4) return nodes[i];
        }
        const n = { x: x, z: z, members: [] };
        nodes.push(n);
        return n;
      }
      roads.forEach(function (road, ri) {
        if (!road || !Array.isArray(road.points)) return;
        road.points.forEach(function (p, pi) {
          const n = nodeAt(p[0], p[1]);
          if (!n.members.some(function (m) { return m.road === ri && m.vertex === pi; })) {
            n.members.push({ road: ri, vertex: pi });
          }
        });
      });
      // Vertices in the middle of another road segment also count as T junctions.
      roads.forEach(function (road, ri) {
        if (!road || !Array.isArray(road.points)) return;
        road.points.forEach(function (p, pi) {
          const n = nodeAt(p[0], p[1]);
          roads.forEach(function (other, oi) {
            if (oi === ri || !other || !Array.isArray(other.points) || other.points.length < 2) return;
            const segs = other.points.length - 1 + (other.closed ? 1 : 0);
            for (let si = 0; si < segs; si++) {
              const a = other.points[si], b = other.points[(si + 1) % other.points.length];
              const dx = b[0] - a[0], dz = b[1] - a[1];
              const l2 = dx * dx + dz * dz || 1e-9;
              const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2;
              if (t <= 0.02 || t >= 0.98) continue;
              const qx = a[0] + dx * t, qz = a[1] + dz * t;
              if (Math.hypot(p[0] - qx, p[1] - qz) <= 0.4) {
                if (!n.members.some(function (m) { return m.road === oi; })) n.members.push({ road: oi, vertex: null });
                break;
              }
            }
          });
        });
      });
      return nodes.filter(function (n) { return n.members.length >= 2; });
    }
  });
})();
