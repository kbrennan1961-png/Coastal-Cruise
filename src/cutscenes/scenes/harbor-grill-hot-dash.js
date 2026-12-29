/* Harbor Grill Hot Dash - seafood handoff and trailer-park delivery montage. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'harbor-grill-hot-dash';
  const DURATION = 26.0;

  function drivePose(ctx, distance, t, duration) {
    const len = M.routeLength(ctx.route);
    const d = M.lerp(distance[0], distance[1], M.smooth(t / duration));
    return M.roadDrive(ctx.route, Math.min(len, d));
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
      const stage = ctx.stage = M.stage(api, 'HotDashBriefing');
      ctx.route = M.roadRoute([
        [c.vehiclePose.x, c.vehiclePose.z],
        [c.drops[0].x, c.drops[0].z],
        [c.drops[1].x, c.drops[1].z],
        [c.drops[2].x, c.drops[2].z]
      ]);
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'HotDashDeliveryCoupe');
      M.place(ctx.hero, c.vehiclePose, 0);

      ctx.order = M.adopt(stage, new THREE.Group(), 'HarborGrillSeafoodOrder');
      M.box(ctx.order, 0.72, 0.48, 0.62, 0xd9b56d, 0, 0.24, 0);
      M.box(ctx.order, 0.76, 0.08, 0.66, 0xf2e3bd, 0, 0.52, 0);
      M.box(ctx.order, 0.08, 0.34, 0.08, 0x6f4930, -0.18, 0.73, 0);
      M.box(ctx.order, 0.08, 0.34, 0.08, 0x6f4930, 0.18, 0.73, 0);
      M.placeGround(ctx.order, c.pickup.x, c.pickup.z, 0, 0.05);

      ctx.dropMarkers = c.drops.map(function (d) {
        return M.beacon(stage, d.x, d.z, 0xffd500, 2.4, false);
      });
      M.finish(stage);
    },
    shots: [
      {
        id: 'harborReveal', start: 0, end: 4.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.placeGround(ctx.order, ctx.cfg.pickup.x, ctx.cfg.pickup.z, 0, 0.05);
          ctx.dropMarkers.forEach(function (m) { m.visible = false; });
        },
        update: function (t, dt, ctx) {
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2), c = ctx.cfg;
          const target = { x: -108, y: M.surfaceAt(-108, -264) + 1.2, z: -264 };
          return M.orbit(target, M.lerp(46, 32, p), M.lerp(-1.15, -0.2, p),
            M.lerp(24, 14, p), 1.6, M.lerp(58, 50, p));
        }
      },
      {
        id: 'hotOrder', start: 4.2, end: 8.4,
        enter: function (ctx) { K.hidePed(ctx); },
        update: function (t, dt, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.2);
          M.place(ctx.hero, c.vehiclePose, 0);
          const x = M.lerp(c.pickup.x, c.vehiclePose.x - 0.8, p);
          const z = M.lerp(c.pickup.z, c.vehiclePose.z - 0.4, p);
          M.free(ctx.order, {
            x: x, y: M.surfaceAt(x, z) + 0.75 + Math.sin(p * Math.PI) * 1.25,
            z: z, h: p * Math.PI * 1.5
          });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2), c = ctx.cfg;
          const gy = M.surfaceAt(-107, -266);
          return M.cam(M.lerp(-105, -103, p), gy + M.lerp(2.4, 2.8, p), M.lerp(-257, -256, p),
            M.lerp(c.pickup.x, c.vehiclePose.x, p), gy + 1.1,
            M.lerp(c.pickup.z, c.vehiclePose.z, p), M.lerp(43, 47, p));
        }
      },
      {
        id: 'coupeDeparture', start: 8.4, end: 13.0,
        enter: function (ctx) { K.hidePed(ctx); ctx.order.visible = false; },
        update: function (t, dt, ctx) {
          const pose = drivePose(ctx, [0, 90], t, 4.6);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.2) * 0.025 });
          M.animateVehicle(ctx.hero, ctx.time, 18);
        },
        camera: function (t, shot, ctx) {
          return M.tracking(ctx.hero, 11.5, 4.2, 3.2, 8, 57);
        }
      },
      {
        id: 'threeDrops', start: 13.0, end: 17.8,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.dropMarkers.forEach(function (m) { m.visible = true; });
        },
        update: function (t, dt, ctx) {
          const pose = drivePose(ctx, [145, 255], t, 4.8);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.6) * 0.04 });
          M.animateVehicle(ctx.hero, ctx.time, 16);
          ctx.dropMarkers.forEach(function (m, i) {
            m.rotation.y = ctx.time * (i % 2 ? -0.45 : 0.45);
          });
        },
        camera: function (t, shot, ctx) {
          return M.tracking(ctx.hero, 17, 10.5, 6.5, 11, 59);
        }
      },
      {
        id: 'lastDoorstep', start: 17.8, end: 22.0,
        enter: function (ctx) { K.hidePed(ctx); },
        update: function (t, dt, ctx) {
          const pose = drivePose(ctx, [600, 695], t, 4.2);
          M.place(ctx.hero, pose, ctx.time);
          M.animateVehicle(ctx.hero, ctx.time, 12 * (1 - t / 4.2));
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2);
          return M.orbit(ctx.hero, M.lerp(13, 9, p), M.lerp(0.65, 2.0, p),
            M.lerp(5.2, 3.2, p), 1.0, M.lerp(52, 45, p));
        }
      },
      {
        id: 'gameplayStart', start: 22.0, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.order.visible = false;
          ctx.dropMarkers.forEach(function (m) { m.visible = false; });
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
      { start: 0.7, end: 4.0, kicker: 'HARBOR GRILL · FOOD RUN', title: 'HOT DASH', sub: 'THREE DROPS · NINETY SECONDS' },
      { start: 22.4, end: 25.3, kicker: 'ORDER UP', title: 'KEEP IT HOT', sub: 'PICK UP AT THE YELLOW CONE' }
    ],
    captions: [
      { start: 0.8, end: 4.0, speaker: 'Chef Marina', text: 'Fresh seafood, three trailer-park doors, one very short clock.' },
      { start: 4.6, end: 8.2, speaker: 'Chef Marina', text: 'The order is packed. Get it into the coupe and roll.' },
      { start: 9.0, end: 12.7, speaker: 'Dispatch', text: 'The yellow coupe is your kitchen on wheels. Do not spill it.' },
      { start: 13.5, end: 17.4, speaker: 'Dispatch', text: 'Three cones, one after another. Slow down at each doorstep.' },
      { start: 18.3, end: 21.7, speaker: 'Customer', text: 'If the chowder is still warm, the tip is all yours.' },
      { start: 22.5, end: 25.7, speaker: 'Chef Marina', text: 'You are already in the car. Pull into the order cone and go.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
