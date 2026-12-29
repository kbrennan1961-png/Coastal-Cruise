/* Coastal Cruise - breakable fence panels.
 *
 * Wooden and chain-link fence runs are built as short independent panels.
 * Each panel owns its collision circles (tagged with `fencePanel`); when a
 * vehicle drives into one the panel tips flat and its colliders are disabled
 * so the car can smash through. Once no vehicle remains near that stretch of
 * fence the panel stands back up and its colliders return.
 */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE) return;

  const _v = new THREE.Vector3();
  const _v2 = new THREE.Vector3();
  const _qRx = new THREE.Quaternion();
  const _q = new THREE.Quaternion();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();
  const _m = new THREE.Matrix4();
  const X_AXIS = new THREE.Vector3(1, 0, 0);

  const geoCache = Object.create(null);
  function boxGeo(w, h, d) {
    const key = w.toFixed(3) + '|' + h.toFixed(3) + '|' + d.toFixed(3);
    return geoCache[key] || (geoCache[key] = new THREE.BoxGeometry(w, h, d));
  }
  const planeCache = Object.create(null);
  function planeGeo(w, h) {
    const key = w.toFixed(3) + '|' + h.toFixed(3);
    return planeCache[key] || (planeCache[key] = new THREE.PlaneGeometry(w, h));
  }

  function panelMesh(geo, material) {
    const m = new THREE.Mesh(geo, material);
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData = m.userData || {};
    m.userData.dynamic = true;
    return m;
  }

  const FenceSystem = CC.FenceSystem = {
    panels: [],
    knockedPanels: [],
    stats: { panels: 0, knocked: 0, restored: 0 },
    _scanTimer: 0,
    _scanDt: 0,

    reset() {
      this.panels.length = 0;
      this.knockedPanels.length = 0;
      this.stats.panels = 0;
      this.stats.knocked = 0;
      this.stats.restored = 0;
      this._scanTimer = 0;
      this._scanDt = 0;
    },

    _world(parent, x, y, z, out) {
      out.set(x, y, z);
      if (parent && parent.isObject3D) {
        parent.updateMatrixWorld(true);
        out.applyMatrix4(parent.matrixWorld);
      }
      return out;
    },

    _makePanel(parent, i, count, ax, az, bx, bz, baseY, pitch, height, kind) {
      const len = Math.hypot(bx - ax, bz - az);
      const t0 = i / count, t1 = (i + 1) / count;
      const tMid = (t0 + t1) * 0.5;
      const dx = len > 1e-4 ? (bx - ax) / len : 1;
      const dz = len > 1e-4 ? (bz - az) / len : 0;
      const cx = ax + (bx - ax) * tMid;
      const cz = az + (bz - az) * tMid;
      const localYaw = Math.atan2(-(bz - az), bx - ax);
      const wc = this._world(parent, cx, baseY, cz, new THREE.Vector3());
      const wa = this._world(parent, ax + (bx - ax) * t0, baseY, az + (bz - az) * t0, new THREE.Vector3());
      const wb = this._world(parent, ax + (bx - ax) * t1, baseY, az + (bz - az) * t1, new THREE.Vector3());
      const worldYaw = Math.atan2(-(wb.z - wa.z), wb.x - wa.x);
      const panel = {
        index: this.panels.length,
        kind: kind || 'wood',
        length: pitch,
        height: height || 1.6,
        x: wc.x, y: wc.y, z: wc.z,
        yaw: worldYaw,
        localX: cx, localY: baseY, localZ: cz, localYaw: localYaw,
        obstacles: [],
        instances: [],
        group: null,
        knocked: false,
        knockedAt: 0,
        restoreTimer: 0,
        tilt: 0,
        _lastTilt: 0
      };
      this.panels.push(panel);
      this.stats.panels++;

      // Collision circles spaced along this panel, in world space.
      const obs = CC.World && CC.World.obstacles;
      const samples = Math.max(1, Math.round(pitch / 1.25));
      for (let j = 0; j < samples; j++) {
        const tt = t0 + ((j + 0.5) / samples) * (t1 - t0);
        const lx = ax + (bx - ax) * tt;
        const lz = az + (bz - az) * tt;
        const wp = this._world(parent, lx, baseY, lz, new THREE.Vector3());
        const obstacle = {
          x: wp.x, z: wp.z, r: 0.62, type: 'fence',
          fencePanel: panel, disabled: false
        };
        panel.obstacles.push(obstacle);
        if (obs) obs.push(obstacle);
      }
      return { panel: panel, cx: cx, cz: cz, localYaw: localYaw, wc: wc, wa: wa, wb: wb, pitch: pitch, dx: dx, dz: dz };
    },

    buildWoodRun(parent, ax, az, bx, bz, baseY, material, height, spacing, modelId) {
      if (!parent || !isFinite(ax) || !isFinite(az) || !isFinite(bx) || !isFinite(bz)) return [];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.25) return [];
      const H = height || 1.6;
      const pitchTarget = Math.max(1.4, Math.min(3.0, spacing || 2.4));
      const count = Math.max(1, Math.round(len / pitchTarget));
      const pitch = len / count;
      const MA = CC.ModelAdapter;
      let useModel = !!(modelId && MA && MA.canInstance && MA.canInstance(modelId));
      let tw = 2.2, th = 1.2;
      if (useModel) {
        const entries = MA.entries || MA.manifest || [];
        for (let ei = 0; ei < entries.length; ei++) {
          if (entries[ei] && entries[ei].id === modelId) {
            const t = entries[ei].target || {};
            if (Number(t.width) > 0 && Number(t.height) > 0) {
              tw = Number(t.width); th = Number(t.height);
            }
            break;
          }
        }
      }
      const panels = [];
      for (let i = 0; i < count; i++) {
        const info = this._makePanel(parent, i, count, ax, az, bx, bz, baseY, pitch, H, 'wood');
        const p = info.panel;
        let placedModel = false;
        if (useModel) {
          const sx = pitch / tw;
          const sy = H / th;
          placedModel = !!MA.queueInstance(modelId, {
            x: info.wc.x, y: info.wc.y, z: info.wc.z,
            rotation: info.localYaw + (parent.rotation ? parent.rotation.y || 0 : 0),
            scale: [sx, sy, sy],
            fencePanel: p
          });
        }
        if (!placedModel) {
          const g = new THREE.Group();
          g.position.set(info.cx, baseY, info.cz);
          g.rotation.order = 'YXZ';
          g.rotation.y = info.localYaw;
          const post = panelMesh(boxGeo(0.16, H, 0.16), material);
          post.position.set(-pitch * 0.5, H * 0.5, 0);
          g.add(post);
          if (i === count - 1) {
            const post2 = panelMesh(boxGeo(0.16, H, 0.16), material);
            post2.position.set(pitch * 0.5, H * 0.5, 0);
            g.add(post2);
          }
          [H * 0.42, H * 0.82].forEach(function (ry) {
            const rail = panelMesh(boxGeo(pitch, 0.12, 0.1), material);
            rail.position.set(0, ry, 0);
            g.add(rail);
          });
          parent.add(g);
          p.group = g;
        } else {
          p.kind = 'instance';
          p.modelId = modelId;
        }
        panels.push(p);
      }
      return panels;
    },

    buildChainLinkRun(parent, ax, az, bx, bz, baseY, postMaterial, wireMaterial, height, spacing) {
      if (!parent || !isFinite(ax) || !isFinite(az) || !isFinite(bx) || !isFinite(bz)) return [];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.25) return [];
      const H = height || 1.85;
      const pitchTarget = Math.max(1.4, Math.min(3.0, spacing || 2.4));
      const count = Math.max(1, Math.round(len / pitchTarget));
      const pitch = len / count;
      const panels = [];
      for (let i = 0; i < count; i++) {
        const info = this._makePanel(parent, i, count, ax, az, bx, bz, baseY, pitch, H, 'chain');
        const p = info.panel;
        const g = new THREE.Group();
        g.position.set(info.cx, baseY, info.cz);
        g.rotation.order = 'YXZ';
        g.rotation.y = info.localYaw;
        const post = panelMesh(boxGeo(0.12, H, 0.12), postMaterial);
        post.position.set(-pitch * 0.5, H * 0.5, 0);
        g.add(post);
        if (i === count - 1) {
          const post2 = panelMesh(boxGeo(0.12, H, 0.12), postMaterial);
          post2.position.set(pitch * 0.5, H * 0.5, 0);
          g.add(post2);
        }
        if (wireMaterial) {
          const wireH = Math.max(1.0, H - 0.15);
          const wire = panelMesh(planeGeo(pitch, wireH), wireMaterial);
          wire.position.set(0, wireH * 0.5 + 0.1, 0);
          g.add(wire);
        }
        parent.add(g);
        p.group = g;
        panels.push(p);
      }
      return panels;
    },

    _applyPanelVisual(panel, tilt) {
      panel.tilt = tilt;
      if (panel.group) {
        panel.group.rotation.x = tilt;
      }
      if (panel.instances && panel.instances.length) {
        _qRx.setFromAxisAngle(X_AXIS, tilt);
        for (let i = 0; i < panel.instances.length; i++) {
          const ref = panel.instances[i];
          if (!ref || !ref.mesh) continue;
          _q.copy(ref.quat).multiply(_qRx);
          _m.compose(ref.pos, _q, ref.scale);
          _m.multiply(ref.partMatrix);
          ref.mesh.setMatrixAt(ref.index, _m);
          ref.mesh.instanceMatrix.needsUpdate = true;
          if (typeof ref.mesh.computeBoundingSphere === 'function') {
            // keep culling bounds generous enough for the fallen panel
            ref.mesh.boundingSphere = null;
          }
        }
      }
    },

    knockPanel(panel, source) {
      if (!panel || panel.knocked) return false;
      panel.knocked = true;
      panel.knockedAt = (CC.Game && CC.Game.time) || (performance.now() * 0.001);
      panel.restoreTimer = 0;
      for (let i = 0; i < panel.obstacles.length; i++) panel.obstacles[i].disabled = true;
      // Tip the panel away from whatever vehicle hit it.
      let side = 1;
      if (source && source.pos) {
        const dx = source.pos.x - panel.x, dz = source.pos.z - panel.z;
        const localZ = dx * Math.sin(panel.yaw) + dz * Math.cos(panel.yaw);
        side = localZ >= 0 ? -1 : 1;
      } else {
        side = (panel.index % 2) ? 1 : -1;
      }
      panel.tilt = side * 1.46;
      this._applyPanelVisual(panel, panel.tilt);
      if (this.knockedPanels.indexOf(panel) === -1) this.knockedPanels.push(panel);
      this.stats.knocked++;
      if (CC.World && CC.World.particles) {
        try {
          const py = (CC.heightAt ? CC.heightAt(panel.x, panel.z) : panel.y) + 0.25;
          CC.World.particles.spawn(panel.x, py, panel.z, 4, 0xc9b592, 0.35);
        } catch (e) {}
      }
      return true;
    },

    restorePanel(panel) {
      if (!panel || !panel.knocked) return false;
      panel.knocked = false;
      panel.restoreTimer = 0;
      for (let i = 0; i < panel.obstacles.length; i++) panel.obstacles[i].disabled = false;
      this._applyPanelVisual(panel, 0);
      const idx = this.knockedPanels.indexOf(panel);
      if (idx !== -1) this.knockedPanels.splice(idx, 1);
      this.stats.restored++;
      return true;
    },

    smashNear(x, z, radius, source) {
      if (typeof CC.forEachNearbyObstacle !== 'function') return false;
      let hit = false;
      let src = source;
      if (!src || !src.pos) src = { pos: { x: x, z: z } };
      CC.forEachNearbyObstacle(x, z, (radius || 1) + 3, function (o) {
        if (!o || !o.fencePanel || o.disabled) return;
        const dx = x - o.x, dz = z - o.z;
        const rr = (o.r || 0.62) + (radius || 1) + 0.12;
        if (dx * dx + dz * dz < rr * rr) {
          if (FenceSystem.knockPanel(o.fencePanel, src)) hit = true;
        }
      });
      return hit;
    },

    smashBetween(oldX, oldZ, newX, newZ, radius, source) {
      if (!isFinite(oldX) || !isFinite(oldZ)) return this.smashNear(newX, newZ, radius, source);
      const dx = newX - oldX, dz = newZ - oldZ;
      const d = Math.hypot(dx, dz);
      if (d < 0.05) return this.smashNear(newX, newZ, radius, source);
      const steps = Math.max(1, Math.ceil(d / 0.7));
      let hit = false;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        if (this.smashNear(oldX + dx * t, oldZ + dz * t, radius, source)) hit = true;
      }
      return hit;
    },

    update(dt, player) {
      if (!this.knockedPanels.length) return;
      const step = Math.min(0.1, dt || 0);
      this._scanTimer -= step;
      this._scanDt += step;
      if (this._scanTimer > 0) return;
      const scanDt = this._scanDt;
      this._scanTimer = 0.15;
      this._scanDt = 0;

      const vehicles = [];
      const pushVeh = function (v) {
        if (!v) return;
        const p = v.pos || (v.group && v.group.position);
        if (!p) return;
        vehicles.push(p);
      };
      if (player && !player.isAircraft && !player.isPedestrian &&
          !(player.spec && (player.spec.water || player.spec.submarine))) pushVeh(player);
      const N = CC.NPCSystem;
      if (N) {
        for (let i = 0; i < N.traffic.length; i++) pushVeh(N.traffic[i]);
        for (let i = 0; i < N.policeCars.length; i++) pushVeh(N.policeCars[i]);
        for (let i = 0; i < N.buses.length; i++) pushVeh(N.buses[i]);
        for (let i = 0; i < N.gangCars.length; i++) pushVeh(N.gangCars[i]);
      }
      const RESTORE_R = 15;
      for (let i = this.knockedPanels.length - 1; i >= 0; i--) {
        const panel = this.knockedPanels[i];
        let near = false;
        for (let vi = 0; vi < vehicles.length; vi++) {
          const vp = vehicles[vi];
          const dx = vp.x - panel.x, dz = vp.z - panel.z;
          if (dx * dx + dz * dz < RESTORE_R * RESTORE_R) { near = true; break; }
        }
        if (near) {
          panel.restoreTimer = 0;
        } else {
          panel.restoreTimer += scanDt;
          if (panel.restoreTimer >= 0.55) this.restorePanel(panel);
        }
      }
    }
  };
})();
