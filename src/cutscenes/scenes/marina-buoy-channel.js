/* Marina Buoy Channel Run - red/green slalom and offshore floating-crate pickup. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'marina-buoy-channel';
  const DURATION = 27.0;

  function showRoute(ctx, visible) {
    ctx.buoys.forEach(function (b) { b.mesh.visible = visible; });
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
      const stage = ctx.stage = M.stage(api, 'BuoyChannelBriefing');
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'BuoyRunSpeedboat');
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.buoys = [];
      [0.18, 0.34, 0.50, 0.66].forEach(function (f, pair) {
        const p = M.sample(c.route, f);
        [-1, 1].forEach(function (side) {
          const x = p.x + Math.cos(p.h) * side * 9.5;
          const z = p.z - Math.sin(p.h) * side * 9.5;
          const color = (side < 0) === (pair % 2 === 0) ? 'red' : 'green';
          const mesh = M.model(stage, 'createBuoyMesh', [color, 1, true], 'CutsceneChannelBuoy');
          M.placeWater(mesh, { x: x, z: z, h: 0 }, 0, 0.12);
          ctx.buoys.push({ mesh: mesh, x: x, z: z, phase: pair * 1.3 + side });
        });
      });
      ctx.drop = M.adopt(stage, new THREE.Group(), 'OffshoreDropBuoyAndCrate');
      ctx.dropBuoy = M.model(ctx.drop, 'createBuoyMesh', ['red', 2.1, true], 'OffshoreDropBuoy');
      ctx.dropCrate = M.model(ctx.drop, 'createCrateMesh', [], 'OffshoreFloatingCrate');
      ctx.dropCrate.scale.setScalar(1.5);
      ctx.dropCrate.position.set(4.8, 0.05, 2.2);
      M.placeWater(ctx.drop, { x: c.drop.x, z: c.drop.z, h: 0 }, 0, 0.12);
      M.finish(stage);
    },
    shots: [
      {
        id: 'marinaReveal', start: 0, end: 4.2,
        enter: function (ctx) {
          K.hidePed(ctx); showRoute(ctx, false); ctx.drop.visible = false;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
        },
        update: function (t, dt, ctx) {
          M.place(ctx.hero, ctx.cfg.vehiclePose, ctx.time, { bob: Math.sin(ctx.time * 1.6) * 0.05 });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2);
          const target = { x: -301, y: M.waterAt(-301, 99, 0, 0.12), z: 99 };
          return M.orbit(target, M.lerp(47, 31, p), M.lerp(0.5, 1.55, p),
            M.lerp(25, 14, p), 1.7, M.lerp(60, 50, p));
        }
      },
      {
        id: 'dockBriefing', start: 4.2, end: 8.5,
        enter: function (ctx) { ctx.ped.setVisible(true); },
        update: function (t, dt, ctx) {
          const p = ctx.cfg.startPed;
          K.posePed(ctx.ped, p.x, p.z, p.h, 0, dt);
          M.place(ctx.hero, ctx.cfg.vehiclePose, ctx.time,
            { bob: Math.sin(ctx.time * 1.8) * 0.07, roll: Math.sin(ctx.time) * 0.018 });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.3), gy = M.surfaceAt(-296, 95);
          return M.cam(M.lerp(-289, -291, p), gy + M.lerp(3.4, 2.7, p), M.lerp(107, 104, p),
            -302, gy + 0.9, 100, M.lerp(49, 43, p));
        }
      },
      {
        id: 'channelDeparture', start: 8.5, end: 13.1,
        enter: function (ctx) { K.hidePed(ctx); showRoute(ctx, true); },
        update: function (t, dt, ctx) {
          const pose = M.sample(ctx.cfg.route, M.lerp(0, 0.42, M.smooth(t / 4.6)));
          M.place(ctx.hero, pose, ctx.time,
            { bob: Math.sin(ctx.time * 2) * 0.08, tiltRoll: Math.sin(t * 2.2) * 0.06 });
          M.animateVehicle(ctx.hero, ctx.time, 12);
          ctx.buoys.forEach(function (b) {
            M.placeWater(b.mesh, { x: b.x, z: b.z, h: 0 }, ctx.time, 0.12,
              Math.sin(ctx.time * 2.1 + b.phase) * 0.12, 0, Math.sin(ctx.time + b.phase) * 0.04);
          });
        },
        camera: function (t, shot, ctx) {
          return M.tracking(ctx.hero, 13, 5.0, -3.5, 12, 58);
        }
      },
      {
        id: 'redGreenSlalom', start: 13.1, end: 17.8,
        enter: function (ctx) { K.hidePed(ctx); },
        update: function (t, dt, ctx) {
          const pose = M.sample(ctx.cfg.route, M.lerp(0.42, 0.80, M.smooth(t / 4.7)));
          M.place(ctx.hero, pose, ctx.time,
            { bob: Math.sin(ctx.time * 2.2) * 0.09, tiltRoll: Math.sin(t * 2.8) * 0.09 });
          M.animateVehicle(ctx.hero, ctx.time, 16);
          ctx.buoys.forEach(function (b) {
            M.placeWater(b.mesh, { x: b.x, z: b.z, h: 0 }, ctx.time, 0.12,
              Math.sin(ctx.time * 2.1 + b.phase) * 0.12, 0, Math.sin(ctx.time + b.phase) * 0.04);
          });
        },
        camera: function (t, shot, ctx) {
          return M.tracking(ctx.hero, 21, 13, 7, 15, 61);
        }
      },
      {
        id: 'offshoreCrate', start: 17.8, end: 22.2,
        enter: function (ctx) { K.hidePed(ctx); ctx.drop.visible = true; },
        update: function (t, dt, ctx) {
          const c = ctx.cfg;
          M.place(ctx.hero, M.sample(c.route, M.lerp(0.80, 1, M.smooth(t / 4.4))), ctx.time,
            { bob: Math.sin(ctx.time * 2) * 0.08 });
          M.placeWater(ctx.drop, { x: c.drop.x, z: c.drop.z, h: 0 }, ctx.time, 0.12,
            Math.sin(ctx.time * 1.8) * 0.14, 0, Math.sin(ctx.time * 1.3) * 0.035);
          ctx.dropCrate.rotation.y = ctx.time * 0.35;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4);
          return M.orbit(ctx.drop, M.lerp(25, 14, p), M.lerp(-0.9, 0.65, p),
            M.lerp(12, 5, p), 1.8, M.lerp(58, 45, p));
        }
      },
      {
        id: 'gameplayStart', start: 22.2, end: DURATION,
        enter: function (ctx) {
          ctx.ped.setVisible(true); showRoute(ctx, false); ctx.drop.visible = false;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
        },
        update: function (t, dt, ctx) {
          const p = ctx.cfg.startPed;
          K.posePed(ctx.ped, p.x, p.z, p.h, 0, dt);
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.animateVehicle(ctx.hero, 0, 0);
        },
        camera: function (t, shot, ctx) {
          return M.pedCamera(ctx.ped, t, shot.end - shot.start);
        }
      }
    ],
    titleCards: [
      { start: 0.7, end: 4.0, kicker: 'HARBOR MARINA · BOAT RUN', title: 'BUOY CHANNEL', sub: 'RED AND GREEN OUT · FLOATING CRATE BACK' },
      { start: 22.7, end: 26.3, kicker: 'SPEEDBOAT READY', title: 'BOARD AT THE DOCK', sub: 'FOLLOW THE CHANNEL TO THE OFFSHORE DROP' }
    ],
    captions: [
      { start: 0.8, end: 4.0, speaker: 'Marina Control', text: 'A fast runabout, a marked river channel, and one crate waiting offshore.' },
      { start: 4.8, end: 8.2, speaker: 'Marina Control', text: 'Board from the dock. The blue speedboat is fueled and trimmed.' },
      { start: 9.0, end: 12.7, speaker: 'Harbor Guide', text: 'Hold the center line. Red and green buoys mark the safe water.' },
      { start: 13.6, end: 17.4, speaker: 'Harbor Guide', text: 'Keep your speed through the bends, but do not clip the markers.' },
      { start: 18.3, end: 21.8, speaker: 'Marina Control', text: 'The floating crate is beside the large red drop buoy. Collect it and come home.' },
      { start: 22.8, end: 26.6, speaker: 'Marina Control', text: 'You are on the pier. Board up, fetch the crate, and return to this slip.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
