/* Coastal Cruise Map Editor - snapping controls (grid, angle, road magnet, surface). */
(function () {
  'use strict';
  const CC = (window.CC = window.CC || {});

  const GRID_OPTIONS = [0, 0.5, 1, 2, 5, 10];
  const ANGLE_OPTIONS = [0, 15, 45, 90];

  function projectToSegment(px, pz, ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az;
    const l2 = dx * dx + dz * dz || 1e-9;
    let t = ((px - ax) * dx + (pz - az) * dz) / l2;
    t = Math.max(0, Math.min(1, t));
    const x = ax + dx * t, z = az + dz * t;
    return { x: x, z: z, t: t, dist: Math.hypot(px - x, pz - z) };
  }

  const Snapping = (CC.EditorSnapping = {
    GRID_OPTIONS: GRID_OPTIONS,
    ANGLE_OPTIONS: ANGLE_OPTIONS,

    ensure(state) {
      if (!state.snap || typeof state.snap !== 'object') state.snap = {};
      const s = state.snap;
      if (![0, 0.5, 1, 2, 5, 10].includes(Number(s.grid))) s.grid = 1;
      else s.grid = Number(s.grid);
      if (![0, 15, 45, 90].includes(Number(s.angle))) s.angle = 0;
      else s.angle = Number(s.angle);
      if (s.roadSnap == null) s.roadSnap = true;
      if (s.surface == null) s.surface = true;
      s.roadSnap = !!s.roadSnap;
      s.surface = !!s.surface;
      return s;
    },

    gridSize(state) {
      return Snapping.ensure(state).grid;
    },

    angleStep(state) {
      const deg = Snapping.ensure(state).angle;
      return deg > 0 ? deg * Math.PI / 180 : 0;
    },

    snapCoord(state, v) {
      const g = Snapping.gridSize(state);
      if (!(g > 0)) return v;
      return Math.round(v / g) * g;
    },

    snapAngle(state, angle) {
      const step = Snapping.angleStep(state);
      if (!(step > 0)) return angle;
      return Math.round(angle / step) * step;
    },

    // Magnetic snap to road vertices/endpoints and road segments (T junctions).
    // radiusPx is screen-space tolerance converted with the 2D view scale.
    findRoadSnap(state, x, z, opts) {
      const options = opts || {};
      const scale = (state.view && state.view.scale) || 1;
      const radiusPx = options.radiusPx || 14;
      const vertexRadius = radiusPx / Math.max(0.05, scale);
      const segRadius = (options.segmentPx || 9) / Math.max(0.05, scale);
      if (!Array.isArray(state.roads) || !state.roads.length) return null;
      let bestVertex = null;
      let bestSeg = null;
      const roads = state.roads;
      const excludeRoad = options.excludeRoad;
      for (let ri = 0; ri < roads.length; ri++) {
        if (ri === excludeRoad) continue;
        const road = roads[ri];
        if (!road || !Array.isArray(road.points) || road.points.length < 2) continue;
        if (CC.EditorLayers && !CC.EditorLayers.isVisible(state, 'road', road)) continue;
        const pts = road.points;
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          const d = Math.hypot(x - p[0], z - p[1]);
          if (d <= vertexRadius && (!bestVertex || d < bestVertex.dist - 1e-6)) {
            const isEnd = !road.closed && (i === 0 || i === pts.length - 1);
            bestVertex = {
              x: p[0], z: p[1], dist: d, kind: isEnd ? 'endpoint' : 'vertex',
              roadIndex: ri, vertex: i, t: null
            };
          }
        }
        const segCount = pts.length - 1 + (road.closed ? 1 : 0);
        for (let i = 0; i < segCount; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          const r = projectToSegment(x, z, a[0], a[1], b[0], b[1]);
          if (r.dist <= segRadius && r.dist <= vertexRadius &&
              (!bestSeg || r.dist < bestSeg.dist - 1e-6)) {
            bestSeg = {
              x: r.x, z: r.z, dist: r.dist, kind: 'segment',
              roadIndex: ri, vertex: null, seg: i, t: r.t
            };
          }
        }
      }
      // Vertices/endpoints take priority over segment interiors so clicking
      // near an endpoint magnetically joins it instead of sliding along the road.
      return bestVertex || bestSeg;
    },

    // Snap a ground-plane point. opts.magnet enables road vertex/endpoint/segment snap.
    snapPoint(state, x, z, opts) {
      const options = opts || {};
      const s = Snapping.ensure(state);
      let outX = x, outZ = z;
      let roadSnap = null;
      if (s.roadSnap && options.magnet) {
        roadSnap = Snapping.findRoadSnap(state, x, z, options);
        if (roadSnap) {
          outX = roadSnap.x;
          outZ = roadSnap.z;
        }
      }
      if (!roadSnap) {
        const g = Snapping.gridSize(state);
        if (g > 0) {
          outX = Math.round(outX / g) * g;
          outZ = Math.round(outZ / g) * g;
        }
      }
      return { x: outX, z: outZ, roadSnap: roadSnap, gridSnapped: !roadSnap && s.grid > 0 };
    },

    surfaceEnabled(state) {
      return !!Snapping.ensure(state).surface;
    },

    activeSummary(state) {
      const s = Snapping.ensure(state);
      return {
        grid: s.grid > 0 ? 'Grid ' + s.grid + 'm' : 'Grid Off',
        angle: s.angle > 0 ? 'Angle ' + s.angle + '°' : 'Angle Off',
        roadSnap: s.roadSnap ? 'Road Snap ON' : 'Road Snap OFF',
        surface: s.surface ? 'Surface Snap ON' : 'Surface Snap OFF'
      };
    },

    updateHud(state) {
      const a = Snapping.activeSummary(state);
      const text = 'Snap: ' + a.grid + ' · ' + a.angle + ' · ' + a.roadSnap + ' · ' + a.surface;
      ['snapStatus', 'snapStatusFooter'].forEach(function (id) {
        const host = document.getElementById(id);
        if (!host) return;
        host.textContent = id === 'snapStatusFooter' ? text.replace('Road Snap ', 'Road ').replace('Surface Snap ', 'Surface ') : text;
        host.dataset.state = a.grid + '|' + a.angle + '|' + a.roadSnap + '|' + a.surface;
      });
    },

    bindUI(ctx) {
      const state = ctx.getState();
      Snapping.ensure(state);
      const grid = document.getElementById('snapGrid');
      const angle = document.getElementById('snapAngle');
      const roadSnap = document.getElementById('snapRoad');
      const surface = document.getElementById('snapSurface');
      function sync() {
        Snapping.ensure(state);
        if (grid) grid.value = String(state.snap.grid);
        if (angle) angle.value = String(state.snap.angle);
        if (roadSnap) roadSnap.classList.toggle('on', state.snap.roadSnap);
        if (surface) surface.classList.toggle('on', state.snap.surface);
        Snapping.updateHud(state);
      }
      if (grid) {
        grid.textContent = '';
        GRID_OPTIONS.forEach(function (v) {
          const o = document.createElement('option');
          o.value = String(v);
          o.textContent = v === 0 ? 'Off' : v + 'm';
          grid.appendChild(o);
        });
        grid.value = String(state.snap.grid);
        grid.addEventListener('change', function () {
          state.snap.grid = Number(grid.value) || 0;
          sync();
          ctx.setMessage('Grid snap: ' + (state.snap.grid > 0 ? state.snap.grid + 'm' : 'Off'));
        });
      }
      if (angle) {
        angle.textContent = '';
        ANGLE_OPTIONS.forEach(function (v) {
          const o = document.createElement('option');
          o.value = String(v);
          o.textContent = v === 0 ? 'Off' : v + '°';
          angle.appendChild(o);
        });
        angle.value = String(state.snap.angle);
        angle.addEventListener('change', function () {
          state.snap.angle = Number(angle.value) || 0;
          sync();
          ctx.setMessage('Angle snap: ' + (state.snap.angle > 0 ? state.snap.angle + '°' : 'Off'));
        });
      }
      if (roadSnap) {
        roadSnap.addEventListener('click', function () {
          state.snap.roadSnap = !state.snap.roadSnap;
          sync();
          ctx.setMessage('Road vertex/endpoint snap ' + (state.snap.roadSnap ? 'enabled' : 'disabled') + '.');
        });
      }
      if (surface) {
        surface.addEventListener('click', function () {
          state.snap.surface = !state.snap.surface;
          sync();
          ctx.setMessage('Terrain elevation snap ' + (state.snap.surface ? 'enabled' : 'disabled') + '.');
        });
      }
      Snapping.syncUI = sync;
      sync();
    }
  });
})();
