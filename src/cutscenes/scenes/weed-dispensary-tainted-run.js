/* Pine Market: Tainted Weed Run - MAQ-25-laced weed loaded at the dispensary and delivered to three buyers. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'weed-dispensary-tainted-run';
  const DURATION = 22.0;

  function makeTaintedBundle(parent, name, scale) {
    const g = new THREE.Group();
    const s = scale == null ? 1 : scale;
    M.box(g, 0.6 * s, 0.34 * s, 0.44 * s, 0x2f7d4f, 0, 0.17 * s, 0);
    M.box(g, 0.64 * s, 0.08 * s, 0.48 * s, 0x1c5635, 0, 0.24 * s, 0);
    M.box(g, 0.2 * s, 0.12 * s, 0.2 * s, 0xf1e2b2, -0.16 * s, 0.42 * s, 0.02 * s);
    M.box(g, 0.16 * s, 0.1 * s, 0.16 * s, 0x9fd66e, 0.17 * s, 0.41 * s, 0);
    M.box(g, 0.08 * s, 0.2 * s, 0.08 * s, 0x5cf2ff, 0.05 * s, 0.38 * s, 0.18 * s);
    const glow = new THREE.Mesh(
      new THREE.BoxGeometry(0.72 * s, 0.56 * s, 0.56 * s),
      new THREE.MeshBasicMaterial({
        color: 0x35e8ff, transparent: true, opacity: 0.16,
        depthWrite: false, blending: THREE.AdditiveBlending
      })
    );
    glow.position.y = 0.22 * s;
    g.add(glow);
    return M.adopt(parent, g, name || 'TaintedWeedBundle');
  }

  const def = {
    duration: DURATION,
    fadeOut: false,
    gameplayStart: {
      mode: 'vehicle',
      get pose() { return M.mission(ID).vehiclePose; }
    },
    init: function (api) {
      const ctx = api.ctx, c = ctx.cfg = M.mission(ID);
      M.suppressTraffic(api);
      const stage = ctx.stage = M.stage(api, 'PineMarketTaintedWeedBriefing');
      ctx.route = M.roadRoute([
        [c.vehiclePose.x, c.vehiclePose.z],
        [c.stops[0].x, c.stops[0].z],
        [c.stops[1].x, c.stops[1].z],
        [c.stops[2].x, c.stops[2].z]
      ]);
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'PineMarketTaintedCoupe');
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.clerk = M.redneck(stage, 'PineMarketDispensaryClerk', { clip: 'Idle' });
      ctx.buyer = M.redneck(stage, 'TaintedWeedBuyer', { clip: 'Idle' });
      ctx.bundleA = makeTaintedBundle(stage, 'TaintedWeedBundleA', 1.0);
      ctx.bundleB = makeTaintedBundle(stage, 'TaintedWeedBundleB', 0.82);
      ctx.vial = new THREE.Group();
      M.box(ctx.vial, 0.09, 0.3, 0.09, 0x26333d, 0, 0.15, 0);
      M.box(ctx.vial, 0.065, 0.19, 0.065, 0x5cf2ff, 0, 0.17, 0);
      const vg = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.46, 0.24),
        new THREE.MeshBasicMaterial({
          color: 0x35e8ff, transparent: true, opacity: 0.24,
          depthWrite: false, blending: THREE.AdditiveBlending
        })
      );
      vg.position.y = 0.16; ctx.vial.add(vg);
      M.adopt(stage, ctx.vial, 'TaintedWeedMAQVial');
      ctx.beacons = c.stops.map(function (s) {
        return M.beacon(stage, s.x, s.z, 0x55f5ff, 2.4, false);
      });
      ctx.driver = M.routeDriver(ctx.route, { lane: 'auto' });
      ctx.driver.reset(0);
      M.finish(stage);
    },
    shots: [
      {
        id: 'dispensaryStorefront', start: 0, end: 4.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.clerk.group.visible = true;
          ctx.buyer.group.visible = false;
          ctx.bundleA.visible = true; ctx.bundleB.visible = true; ctx.vial.visible = false;
          ctx.beacons.forEach(function (b) { b.visible = true; });
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.4);
          const gy = M.surfaceAt(214, -72);
          M.place(ctx.hero, c.vehiclePose, 0);
          M.animateVehicle(ctx.hero, ctx.time, 0);
          M.placeGround(ctx.clerk.group, 212.6, -71.2, 1.2, 0);
          ctx.clerk.setMoving(false); ctx.clerk.update(dt);
          ctx.bundleA.position.set(M.lerp(214.1, 214.5, p), gy + 0.04, M.lerp(-71.5, -72.0, p));
          ctx.bundleA.rotation.y = 0.25 + p * 0.35;
          ctx.bundleB.position.set(M.lerp(214.6, 214.9, p), gy + 0.04, M.lerp(-72.4, -72.5, p));
          ctx.bundleB.rotation.y = -0.35 + p * 0.25;
          ctx.beacons.forEach(function (b, i) { b.rotation.y = ctx.time * (0.3 + i * 0.08); });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4), gy = M.surfaceAt(210, -72);
          return M.orbit({ x: 209, y: gy + 2.1, z: -72 }, M.lerp(21, 12.5, p),
            M.lerp(-0.9, 0.05, p), M.lerp(10.5, 5.4, p), 1.35, M.lerp(56, 47, p));
        }
      },
      {
        id: 'loadTaintedBundle', start: 4.4, end: 9.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.clerk.group.visible = true;
          ctx.buyer.group.visible = false;
          ctx.bundleA.visible = true; ctx.bundleB.visible = true; ctx.vial.visible = true;
          ctx.beacons.forEach(function (b) { b.visible = false; });
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.8);
          const gy = M.surfaceAt(c.vehiclePose.x, c.vehiclePose.z);
          M.place(ctx.hero, c.vehiclePose, 0);
          M.animateVehicle(ctx.hero, ctx.time, 0);
          const cx = M.lerp(212.6, 215.3, Math.min(1, p * 1.2));
          M.placeGround(ctx.clerk.group, cx, M.lerp(-71.2, -72.0, p), 1.4, 0);
          ctx.clerk.setMoving(p < 0.72); ctx.clerk.update(dt);
          const q = M.smooth(M.clamp((p - 0.32) / 0.5, 0, 1));
          const q2 = M.smooth(M.clamp((p - 0.5) / 0.46, 0, 1));
          const endX = c.vehiclePose.x + 1.8;
          const endZ = c.vehiclePose.z;
          ctx.bundleA.position.set(M.lerp(214.3, endX, q), gy + 0.04 + q * 1.02 + Math.sin(q * Math.PI) * 0.42, M.lerp(-71.8, endZ, q));
          ctx.bundleA.rotation.y = q * 0.8;
          ctx.bundleB.position.set(M.lerp(214.7, endX + 0.4, q2), gy + 0.04 + q2 * 1.06 + Math.sin(q2 * Math.PI) * 0.4, M.lerp(-72.3, endZ + 0.25, q2));
          ctx.bundleB.rotation.y = -0.3 + q2 * 0.6;
          const vp = M.smooth(M.clamp((p - 0.25) / 0.5, 0, 1));
          const vx = M.lerp(213.6, endX - 0.9, vp);
          const vz = M.lerp(-71.1, endZ + 0.55, vp);
          ctx.vial.position.set(vx, M.surfaceAt(vx, vz) + 1.02 + Math.sin(vp * Math.PI) * 0.3, vz);
          ctx.vial.rotation.z = Math.sin(t * 3) * 0.15;
        },
        camera: function (t, shot, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.8), gy = M.surfaceAt(c.vehiclePose.x, c.vehiclePose.z);
          return M.cam(
            c.vehiclePose.x + M.lerp(5.6, 8.4, p), gy + M.lerp(2.8, 2.2, p), c.vehiclePose.z + M.lerp(-7.2, -4.4, p),
            c.vehiclePose.x - 1.1, gy + 1.25, c.vehiclePose.z, M.lerp(50, 42, p), M.lerp(-0.02, 0.03, p)
          );
        }
      },
      {
        id: 'taintedBuyerDose', start: 9.2, end: 13.8,
        enter: function (ctx) {
          K.hidePed(ctx);
          const stop = ctx.cfg.stops[0];
          ctx.hero.group.visible = true;
          M.placeGround(ctx.hero, stop.x + 2.4, stop.z + 3.2, -2.4, 0);
          ctx.clerk.group.visible = false;
          ctx.buyer.group.visible = true;
          ctx.bundleA.visible = true; ctx.bundleB.visible = false; ctx.vial.visible = true;
          ctx.beacons.forEach(function (b, i) { b.visible = i === 0; });
        },
        update: function (t, dt, ctx) {
          const stop = ctx.cfg.stops[0], p = M.smooth(t / 4.6);
          M.animateVehicle(ctx.hero, ctx.time, 0);
          const bx = stop.x - 2.2, bz = stop.z + 1.0;
          M.placeGround(ctx.buyer.group, bx, bz, 0.55, 0);
          ctx.buyer.setMoving(false); ctx.buyer.update(dt);
          const q = M.smooth(M.clamp(p / 0.58, 0, 1));
          const px = M.lerp(stop.x + 1.4, bx + 0.35, q);
          const pz = M.lerp(stop.z + 2.2, bz + 0.25, q);
          ctx.bundleA.position.set(px, M.surfaceAt(px, pz) + 0.92 + Math.sin(q * Math.PI) * 0.28, pz);
          ctx.bundleA.rotation.y = 0.4 + q * 1.1;
          const vq = M.smooth(M.clamp((p - 0.42) / 0.45, 0, 1));
          const vx = M.lerp(stop.x + 0.9, bx + 0.1, vq);
          const vz = M.lerp(stop.z + 1.5, bz - 0.35, vq);
          ctx.vial.position.set(vx, M.surfaceAt(vx, vz) + 1.12 + vq * 1.02 + Math.sin(vq * Math.PI) * 0.22, vz);
          ctx.vial.rotation.z = Math.sin(t * 3.3) * 0.16;
          ctx.beacons[0].rotation.y = ctx.time * 0.5;
        },
        camera: function (t, shot, ctx) {
          const stop = ctx.cfg.stops[0], p = M.smooth(t / 4.6), gy = M.surfaceAt(stop.x, stop.z);
          return M.orbit({ x: stop.x - 0.9, y: gy + 1.25, z: stop.z + 0.8 },
            M.lerp(12.5, 7.0, p), M.lerp(-1.0, -1.45, p), M.lerp(5.6, 3.0, p), 1.05, M.lerp(53, 44, p));
        }
      },
      {
        id: 'taintedRoute', start: 13.8, end: 18.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          ctx.clerk.group.visible = false; ctx.buyer.group.visible = false;
          ctx.bundleA.visible = false; ctx.bundleB.visible = false; ctx.vial.visible = false;
          ctx.beacons.forEach(function (b, i) { b.visible = i === 1 || i === 2; });
          ctx.driver.reset(0);
        },
        update: function (t, dt, ctx) {
          const pose = ctx.driver.update(dt, 17.2);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.5) * 0.035 });
          M.animateVehicle(ctx.hero, ctx.time, 17.2);
          ctx.beacons.forEach(function (b, i) { b.rotation.y = ctx.time * (0.35 + i * 0.1); });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2);
          return M.tracking(ctx.hero, M.lerp(11.8, 8.4, p), M.lerp(5.4, 3.8, p), M.lerp(-3.0, 2.8, p), 10, M.lerp(58, 48, p));
        }
      },
      {
        id: 'gameplayStart', start: 18.0, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.clerk.group.visible = false; ctx.buyer.group.visible = false;
          ctx.bundleA.visible = false; ctx.bundleB.visible = false; ctx.vial.visible = false;
          ctx.beacons.forEach(function (b) { b.visible = false; });
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
        },
        update: function (t, dt, ctx) {
          K.hidePed(ctx);
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.animateVehicle(ctx.hero, 0, 0);
        },
        camera: function (t, shot, ctx) {
          return M.vehicleCamera(ctx.hero, t, shot.end - shot.start);
        }
      }
    ],
    titleCards: [
      { start: 0.6, end: 4.0, kicker: 'PINE MARKET DISPENSARY', title: 'TAINTED WEED RUN', sub: 'LACED WITH MAQ-25 · THREE BUYERS' },
      { start: 18.2, end: 21.8, kicker: 'DISPENSARY DELIVERY MODE', title: 'TAINTED WEED RUN', sub: 'LOAD THE BUNDLE · DOSE THE BUYERS' }
    ],
    captions: [
      { start: 0.8, end: 4.0, speaker: 'Pine Market Clerk', text: 'The dispensary weed is clean on the label — and laced with MAQ-25 under the counter.' },
      { start: 4.9, end: 8.8, speaker: 'Dispensary Grower', text: 'The cyan vial gets mixed into every batch. One bag hooks a buyer for good.' },
      { start: 9.7, end: 13.4, speaker: 'Tainted Weed Buyer', text: 'That is not ordinary weed — the whole street is folding in on itself.' },
      { start: 14.4, end: 17.6, speaker: 'Dispatch', text: 'Three east-side buyers. Keep the tainted bundle moving and dose every one.' },
      { start: 18.3, end: 21.8, speaker: 'Dispatch', text: 'You are parked outside Pine Market Dispensary. Load the cyan bundle and run the yellow cones.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
