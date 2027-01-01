/* MAQ-25: Coral Club Rollout - neon club, glowing sample case and club-circuit handoffs. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'maq25-coral-club-rollout';
  const DURATION = 20.5;

  function makeCase(parent, name) {
    const g = new THREE.Group();
    M.box(g, 0.62, 0.42, 0.28, 0x1b2630, 0, 0.21, 0);
    M.box(g, 0.68, 0.06, 0.32, 0x0d1117, 0, 0.43, 0);
    M.box(g, 0.44, 0.05, 0.05, 0x63f5ff, 0, 0.12, 0.16);
    M.box(g, 0.44, 0.05, 0.05, 0x63f5ff, 0, 0.31, 0.16);
    M.box(g, 0.04, 0.05, 0.05, 0x63f5ff, -0.2, 0.215, 0.16);
    M.box(g, 0.04, 0.05, 0.05, 0x63f5ff, 0.2, 0.215, 0.16);
    M.box(g, 0.2, 0.06, 0.1, 0x333d46, 0, 0.49, 0);
    const glow = new THREE.Mesh(
      new THREE.BoxGeometry(0.78, 0.58, 0.36),
      new THREE.MeshBasicMaterial({ color: 0x35e8ff, transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    glow.position.y = 0.22;
    g.add(glow);
    return M.adopt(parent, g, name || 'MAQ25SampleCase');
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
      const stage = ctx.stage = M.stage(api, 'CoralClubRolloutBriefing');
      ctx.route = M.roadRoute([
        [c.vehiclePose.x, c.vehiclePose.z],
        [c.stops[0].x, c.stops[0].z],
        [c.stops[1].x, c.stops[1].z],
        [c.stops[2].x, c.stops[2].z]
      ]);
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'MAQ25CourierCoupe');
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.suitcase = makeCase(stage, 'CoralClubMAQCase');
      ctx.redneck = M.redneck(stage, 'CoralClubRedneckCourier', { clip: 'Idle' });
      M.placeGround(ctx.redneck.group, c.vehiclePose.x - 2.4, c.vehiclePose.z + 1.8, 1.2, 0);
      ctx.beacons = c.stops.map(function (s) {
        return M.beacon(stage, s.x, s.z, 0x3ff0ff, 2.6, false);
      });
      ctx.driver = M.routeDriver(ctx.route, { lane: 'auto' });
      ctx.driver.reset(0);
      M.finish(stage);
    },
    shots: [
      {
        id: 'clubEstablish', start: 0, end: 4.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.suitcase.visible = false;
          ctx.redneck.group.visible = false;
          ctx.beacons.forEach(function (b) { b.visible = true; });
        },
        update: function (t, dt, ctx) {
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.animateVehicle(ctx.hero, ctx.time, 0);
          ctx.beacons.forEach(function (b, i) { b.rotation.y = ctx.time * (0.4 + i * 0.15); });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2);
          const gy = M.surfaceAt(-240, 30);
          return M.cam(
            M.lerp(-276, -252, p), gy + M.lerp(22, 10, p), M.lerp(96, 70, p),
            -240, gy + M.lerp(7, 3.8, p), 30, M.lerp(48, 54, p), M.lerp(-0.03, 0.02, p)
          );
        }
      },
      {
        id: 'caseHandoff', start: 4.2, end: 8.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.suitcase.visible = true;
          ctx.redneck.group.visible = true;
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.beacons.forEach(function (b) { b.visible = false; });
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.0);
          const gy = M.surfaceAt(c.vehiclePose.x, c.vehiclePose.z);
          const bx = M.lerp(c.vehiclePose.x - 2.1, c.vehiclePose.x + 1.4, p);
          const bz = M.lerp(c.vehiclePose.z + 1.8, c.vehiclePose.z + 1.55, p);
          ctx.suitcase.position.set(bx, gy + 1.08 + Math.sin(p * Math.PI) * 0.2, bz);
          ctx.suitcase.rotation.y = p * 0.55;
          const rx = c.vehiclePose.x + M.lerp(-2.5, -1.6, p);
          const rz = c.vehiclePose.z + M.lerp(2.6, 2.0, p);
          M.placeGround(ctx.redneck.group, rx, rz, Math.atan2(c.vehiclePose.x - rx, c.vehiclePose.z - rz), 0);
          ctx.redneck.setMoving(p < 0.92);
          ctx.redneck.update(dt);
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.0), c = ctx.cfg;
          const gy = M.surfaceAt(c.vehiclePose.x, c.vehiclePose.z);
          return M.cam(
            c.vehiclePose.x + M.lerp(-5.2, -2.2, p), gy + M.lerp(2.0, 2.5, p), c.vehiclePose.z + M.lerp(7.4, 4.1, p),
            c.vehiclePose.x + M.lerp(-0.8, 0.6, p), gy + 1.25, c.vehiclePose.z + 1.6, M.lerp(46, 40, p), M.lerp(0.04, -0.03, p)
          );
        }
      },
      {
        id: 'roadPush', start: 8.2, end: 12.6,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.suitcase.visible = false;
          ctx.redneck.group.visible = false;
          ctx.hero.group.visible = true;
          ctx.driver.reset(0);
        },
        update: function (t, dt, ctx) {
          const pose = ctx.driver.update(dt, 16);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.4) * 0.028 });
          M.animateVehicle(ctx.hero, ctx.time, 16);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4);
          return M.tracking(ctx.hero, M.lerp(11, 8.5, p), M.lerp(3.4, 2.2, p), M.lerp(-3.2, 2.8, p), 9, M.lerp(58, 48, p));
        }
      },
      {
        id: 'vipStop', start: 12.6, end: 16.6,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.suitcase.visible = true;
          ctx.redneck.group.visible = true;
          ctx.hero.group.visible = true;
          const stop = ctx.cfg.stops[1];
          ctx.stopSpot = { x: stop.x, z: stop.z };
          M.placeGround(ctx.hero, stop.x + 1.4, stop.z + 1.6, -2.1, 0);
          ctx.beacons.forEach(function (b, i) { b.visible = i === 1; });
        },
        update: function (t, dt, ctx) {
          const stop = ctx.stopSpot;
          const gy = M.surfaceAt(stop.x, stop.z);
          const p = M.smooth(t / 4.0);
          ctx.suitcase.position.set(stop.x - 0.1 + p * 0.8, gy + 1.08 + Math.sin(p * Math.PI) * 0.08, stop.z + 1.5);
          ctx.suitcase.rotation.y = 0.25 + p * 0.7;
          const rx = stop.x + M.lerp(-1.9, -1.1, p);
          const rz = stop.z + M.lerp(2.0, 1.6, p);
          M.placeGround(ctx.redneck.group, rx, rz, Math.atan2(stop.x + 1.0 - rx, stop.z + 1.4 - rz), 0);
          ctx.redneck.setMoving(p < 0.85);
          ctx.redneck.update(dt);
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.0), stop = ctx.stopSpot;
          const gy = M.surfaceAt(stop.x, stop.z);
          return M.orbit({ x: stop.x + 0.3, y: gy + 1.4, z: stop.z + 1.4 },
            M.lerp(13, 7.5, p), M.lerp(-0.75, -1.25, p), M.lerp(5.8, 3.2, p), 1.2, M.lerp(54, 46, p));
        }
      },
      {
        id: 'gameplayStart', start: 16.6, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.suitcase.visible = false;
          ctx.redneck.group.visible = false;
          ctx.beacons.forEach(function (b) { b.visible = false; });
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
      { start: 0.6, end: 4.0, kicker: 'MAQ-25 · CORAL CLUB', title: 'CLUB ROLLOUT', sub: 'CARTEL DEL SOL · ONE CASE · THREE VIP HANDOFFS' },
      { start: 16.9, end: 20.1, kicker: 'COURIER MODE', title: 'CORAL CLUB ROLLOUT', sub: 'FOLLOW THE CYAN CONES · 140 SECONDS' }
    ],
    captions: [
      { start: 0.8, end: 4.0, speaker: 'Coral Club', text: 'Cartel del Sol’s designer drug MAQ-25 just took the club scene by storm.' },
      { start: 4.8, end: 8.0, speaker: 'Courier', text: 'Micrograms are all it takes. One case keeps the whole East Coast curious.' },
      { start: 8.8, end: 12.4, speaker: 'Dispatch', text: 'Three nightlife buyers, one courier car. Keep it moving.' },
      { start: 13.2, end: 16.3, speaker: 'VIP Buyer', text: 'They cannot steer your thoughts anymore. This is the real thing.' },
      { start: 17.0, end: 20.3, speaker: 'Dispatch', text: 'You are already behind the wheel. Follow the cyan cones and close each handoff.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
