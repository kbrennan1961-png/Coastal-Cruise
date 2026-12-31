/* Protection Racket: Coastwide Collection - $100 weekly fee round ends at the mansion. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'cm02-protection-racket';
  const DURATION = 19.5;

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
      const stage = ctx.stage = M.stage(api, 'ProtectionRacketBriefing');
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'ProtectionRacketCollectionsCar');
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.route = M.roadRoute([
        [c.vehiclePose.x, c.vehiclePose.z],
        [c.stops[0].x, c.stops[0].z],
        [c.stops[2].x, c.stops[2].z],
        [c.dropoff.x, c.dropoff.z]
      ]);
      ctx.driver = M.routeDriver(ctx.route, { lane: 'auto' });
      ctx.driver.reset(0);
      ctx.nechaev = M.nechaev(stage, 'ProtectionRacketBoss', { clip: 'Idle' });
      ctx.owner = M.redneck(stage, 'ProtectionRacketOwner', { clip: 'Idle' });
      ctx.guards = [
        M.redneck(stage, 'ProtectionRacketGuardA', { clip: 'Idle' }),
        M.redneck(stage, 'ProtectionRacketGuardB', { clip: 'Idle' })
      ];
      M.placeGround(ctx.nechaev.group, c.vehiclePose.x - 1.2, c.vehiclePose.z + 2.0, 0.3, 0);
      M.finish(stage);
    },
    shots: [
      {
        id: 'clubReveal', start: 0, end: 4.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.nechaev.group.visible = true;
          ctx.owner.group.visible = false;
          ctx.guards.forEach(function (g) { g.group.visible = false; });
          M.placeGround(ctx.nechaev.group, ctx.cfg.vehiclePose.x - 1.2, ctx.cfg.vehiclePose.z + 2.0, 0.3, 0);
        },
        update: function (t, dt, ctx) {
          ctx.nechaev.update(dt);
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2);
          const w = ctx.cfg.vehiclePose;
          const gy = M.surfaceAt(w.x, w.z);
          return M.cam(w.x + M.lerp(5.5, 3.0, p), gy + M.lerp(2.6, 1.9, p), w.z + M.lerp(6.5, 4.3, p),
            w.x - 0.8, gy + 1.35, w.z + 1.6, M.lerp(46, 38, p));
        }
      },
      {
        id: 'roundDrive', start: 4.2, end: 8.8,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.nechaev.group.visible = false;
          ctx.owner.group.visible = false;
          ctx.guards.forEach(function (g) { g.group.visible = false; });
          ctx.driver.reset(0);
        },
        update: function (t, dt, ctx) {
          const pose = ctx.driver.update(dt, 18);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.4) * 0.025 });
          M.animateVehicle(ctx.hero, ctx.time, 17);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.6);
          return M.tracking(ctx.hero, M.lerp(12.5, 8.4, p), M.lerp(3.8, 2.5, p), M.lerp(-3.6, 3.2, p), 10, M.lerp(56, 47, p));
        }
      },
      {
        id: 'businessStop', start: 8.8, end: 12.8,
        enter: function (ctx) {
          K.hidePed(ctx);
          const s = ctx.cfg.stops[0];
          ctx.owner.group.visible = true;
          ctx.nechaev.group.visible = true;
          ctx.guards.forEach(function (g) { g.group.visible = false; });
          M.placeGround(ctx.hero, s.x + 2.2, s.z - 2.2, Math.PI, 0);
          M.placeGround(ctx.nechaev.group, s.x - 0.8, s.z - 0.6, 0.2, 0);
          M.placeGround(ctx.owner.group, s.x + 0.8, s.z - 0.5, Math.PI, 0);
        },
        update: function (t, dt, ctx) {
          ctx.nechaev.update(dt); ctx.owner.update(dt);
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.0), s = ctx.cfg.stops[0];
          const gy = M.surfaceAt(s.x, s.z);
          return M.orbit({ x: s.x, y: gy + 1.35, z: s.z - 0.5 },
            M.lerp(8.0, 4.8, p), M.lerp(0.65, 0.25, p), M.lerp(2.6, 1.85, p), 0.1, M.lerp(45, 38, p));
        }
      },
      {
        id: 'mansionDropoff', start: 12.8, end: 16.8,
        enter: function (ctx) {
          K.hidePed(ctx);
          const d = ctx.cfg.dropoff;
          ctx.nechaev.group.visible = false;
          ctx.owner.group.visible = false;
          ctx.guards.forEach(function (g) { g.group.visible = true; });
          M.placeGround(ctx.hero, d.x + 3.0, d.z - 1.8, -0.4, 0);
          M.placeGround(ctx.guards[0].group, d.x - 2.6, d.z + 1.8, 0.9, 0);
          M.placeGround(ctx.guards[1].group, d.x - 1.2, d.z - 2.2, -0.7, 0);
        },
        update: function (t, dt, ctx) {
          ctx.guards.forEach(function (g) { g.update(dt); });
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.0), d = ctx.cfg.dropoff;
          const gy = M.surfaceAt(d.x, d.z);
          return M.orbit({ x: d.x + 1.0, y: gy + 1.3, z: d.z - 0.5 },
            M.lerp(12.5, 7.0, p), M.lerp(-1.6, -0.9, p), M.lerp(4.2, 2.6, p), 1.1, M.lerp(50, 42, p));
        }
      },
      {
        id: 'gameplayStart', start: 16.8, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.nechaev.group.visible = false;
          ctx.owner.group.visible = false;
          ctx.guards.forEach(function (g) { g.group.visible = false; });
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
        },
        update: function (t, dt, ctx) {
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.animateVehicle(ctx.hero, 0, 0);
        },
        camera: function (t, shot, ctx) {
          return M.vehicleCamera(ctx.hero, t, shot.end - shot.start);
        }
      }
    ],
    titleCards: [
      { start: 0.5, end: 4.0, kicker: 'CARTEL DEL SOL', title: 'PROTECTION RACKET', sub: '$100 A WEEK · COASTWIDE COLLECTION' },
      { start: 16.9, end: 19.2, kicker: 'COURIER MODE', title: 'COASTWIDE COLLECTION', sub: '5 BUSINESSES · $500 · 20% MANSION CUT' }
    ],
    captions: [
      { start: 0.7, end: 3.8, speaker: 'Major Nechaev', text: 'Five coastal businesses owe the weekly $100 protection fee.' },
      { start: 4.7, end: 8.3, speaker: 'Dispatch', text: 'Some owners pay, some short-change you, one calls the cops. Hold in each cone until the fee is settled.' },
      { start: 9.0, end: 12.3, speaker: 'Serenity Massage', text: 'The envelope is short? Fine — we will find the rest. Just do not send the Major.' },
      { start: 13.4, end: 16.3, speaker: 'Major Nechaev', text: 'Bring the $500 envelope to the mansion gate. The guards will skim their twenty percent.' },
      { start: 17.0, end: 19.0, speaker: 'Dispatch', text: 'Five stops, then the mansion drop-off. Bank the net after the guard cut.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
