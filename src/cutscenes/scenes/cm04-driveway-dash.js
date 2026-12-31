/* Driveway Dash - steal the cartel cruiser and ram out through the front gate. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'cm04-driveway-dash';
  const DURATION = 18.0;

  function mansionPoint(lx, lz) {
    const c = CC.CartelWhiteHouse;
    const x0 = c && c.state && c.state.pos ? c.state.pos.x : 562.90;
    const z0 = c && c.state && c.state.pos ? c.state.pos.z : -85.79;
    const yaw = c && c.state ? c.state.yaw : 1.35;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    return { x: x0 + lx * cs + lz * sn, z: z0 - lx * sn + lz * cs };
  }

  const def = {
    duration: DURATION,
    fadeOut: false,
    gameplayStart: {
      mode: 'pedestrian',
      get pose() { return M.mission(ID).startPed; }
    },
    init: function (api) {
      const ctx = api.ctx, c = ctx.cfg = M.mission(ID);
      M.suppressTraffic(api);
      const stage = ctx.stage = M.stage(api, 'DrivewayDashBriefing');
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'DrivewayCartelCruiser');
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.pursuers = [0, 1].map(function (i) {
        return M.vehicle(stage, 'muscleCar', 0x15181d, 'DrivewayPursuer' + i);
      });
      ctx.route = M.roadRoute([[735, -47], [660, -63], [617.5, -74]]);
      ctx.driver = M.routeDriver(ctx.route, { lane: 'auto' });
      ctx.driver.reset(0);
      ctx.guards = [0, 1, 2].map(function (i) {
        const g = M.redneck(stage, 'DrivewayGuard' + i, { clip: 'Idle' });
        const w = mansionPoint(-7 + i * 7, 58);
        M.placeGround(g.group, w.x, w.z, 2.4 + i * 0.4, 0);
        return g;
      });
      M.finish(stage);
    },
    shots: [
      {
        id: 'drivewayTarget', start: 0, end: 4.3,
        enter: function (ctx) {
          K.hidePed(ctx);
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.pursuers.forEach(function (p) { p.group.visible = false; });
          ctx.guards.forEach(function (g) { g.group.visible = false; });
        },
        update: function (t, dt, ctx) {
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.3);
          const w = ctx.cfg.vehiclePose;
          const gy = M.surfaceAt(w.x, w.z);
          return M.cam(w.x + M.lerp(6.5, 4.1, p), gy + M.lerp(3.0, 2.0, p), w.z - M.lerp(7.4, 5.2, p),
            w.x, gy + 1.25, w.z, M.lerp(48, 40, p));
        }
      },
      {
        id: 'hotwire', start: 4.3, end: 8.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          ctx.guards.forEach(function (g) { g.group.visible = true; });
        },
        update: function (t, dt, ctx) {
          ctx.guards.forEach(function (g) { g.update(dt); });
          const s = ctx.cfg.startPed;
          K.posePed(ctx.ped, s.x, s.z, s.h, 0, dt);
          ctx.guards[0].group.rotation.y = Math.atan2(s.x - ctx.guards[0].group.position.x, s.z - ctx.guards[0].group.position.z);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.1);
          const w = ctx.cfg.vehiclePose;
          const gy = M.surfaceAt(w.x, w.z);
          return M.orbit({ x: w.x, y: gy + 1.2, z: w.z }, M.lerp(5.2, 3.5, p),
            M.lerp(-0.6, -0.15, p), M.lerp(2.4, 1.8, p), 0.9, M.lerp(43, 37, p));
        }
      },
      {
        id: 'gateCrash', start: 8.4, end: 12.5,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.guards.forEach(function (g) { g.group.visible = false; });
          ctx.pursuers.forEach(function (p) { p.group.visible = false; });
          ctx.hero.group.visible = true;
        },
        update: function (t, dt, ctx) {
          const p = M.smooth(t / 4.1);
          const a = M.surfaceAt(ctx.cfg.vehiclePose.x, ctx.cfg.vehiclePose.z);
          const x = M.lerp(ctx.cfg.vehiclePose.x, ctx.cfg.gate.x, p);
          const z = M.lerp(ctx.cfg.vehiclePose.z, ctx.cfg.gate.z, p);
          M.placeGround(ctx.hero, x, z, Math.atan2(ctx.cfg.gate.x - ctx.cfg.vehiclePose.x, ctx.cfg.gate.z - ctx.cfg.vehiclePose.z), 0);
          M.animateVehicle(ctx.hero, ctx.time, 14);
          void a;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.1);
          const g = ctx.cfg.gate;
          const gy = M.surfaceAt(g.x, g.z);
          return M.cam(g.x + M.lerp(18, 12, p), gy + M.lerp(6.2, 4.0, p), g.z + M.lerp(8, 4, p),
            g.x - 2, gy + 1.4, g.z, M.lerp(54, 46, p));
        }
      },
      {
        id: 'roadPursuit', start: 12.5, end: 15.6,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = false;
          ctx.pursuers.forEach(function (p) { p.group.visible = true; });
          ctx.driver.reset(0);
          ctx.pursuerD2 = 0;
        },
        update: function (t, dt, ctx) {
          const len = M.routeLength(ctx.route);
          const pose = ctx.driver.update(dt, 16);
          M.place(ctx.pursuers[0], pose, ctx.time, { tiltRoll: Math.sin(t * 2.8) * 0.03 });
          ctx.pursuerD2 = Math.min(len - 2, (ctx.pursuerD2 || 0) + 14 * dt);
          const p2 = M.roadDrive(ctx.route, Math.max(0, ctx.pursuerD2));
          M.place(ctx.pursuers[1], p2, ctx.time, { tiltRoll: Math.sin(t * 2.4) * 0.03 });
          M.animateVehicle(ctx.pursuers[0], ctx.time, 15);
          M.animateVehicle(ctx.pursuers[1], ctx.time, 15);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 3.1);
          return M.tracking(ctx.pursuers[0], M.lerp(12, 8.4, p), M.lerp(3.3, 2.4, p), M.lerp(-3.0, 2.8, p), 9, M.lerp(54, 47, p));
        }
      },
      {
        id: 'gameplayStart', start: 15.6, end: DURATION,
        enter: function (ctx) {
          ctx.hero.group.visible = true;
          ctx.pursuers.forEach(function (p) { p.group.visible = false; });
          ctx.guards.forEach(function (g) { g.group.visible = true; });
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
        },
        update: function (t, dt, ctx) {
          const s = ctx.cfg.startPed;
          K.posePed(ctx.ped, s.x, s.z, s.h, 0, dt);
          ctx.guards.forEach(function (g) { g.update(dt); });
        },
        camera: function (t, shot, ctx) {
          return M.pedCamera(ctx.ped, t, shot.end - shot.start);
        }
      }
    ],
    titleCards: [
      { start: 0.5, end: 4.0, kicker: 'CARTEL DEL SOL WHITE HOUSE', title: 'DRIVEWAY DASH', sub: 'STEAL THE CRUISER · RAM THE GATE' },
      { start: 15.7, end: 17.8, kicker: 'FRONT DRIVEWAY', title: 'DRIVEWAY DASH', sub: 'HOT-WIRE 3s · LOSE 2 PURSUERS' }
    ],
    captions: [
      { start: 0.7, end: 3.8, speaker: 'Handler', text: 'The black cartel cruiser sits in the front driveway, keyed and waiting.' },
      { start: 4.6, end: 8.0, speaker: 'Handler', text: 'Three seconds to hot-wire it. The sandbag gunners on the roof will open up the moment it turns over.' },
      { start: 8.8, end: 12.1, speaker: 'Handler', text: 'The gate arch is narrow. Hit it at speed or you will be stuck in the kill zone.' },
      { start: 13.0, end: 15.4, speaker: 'Handler', text: 'Two cartel cruisers will come after you. Lose them before they box you in.' },
      { start: 15.8, end: 17.8, speaker: 'Dispatch', text: 'Press E at the cruiser to start the hot-wire. Then ram the front gate.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
