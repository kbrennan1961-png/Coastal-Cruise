/* Midway Mayhem - rival gang snipers seize the rides and taunt from the calliope. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'ap02-midway-mayhem';
  const DURATION = 17.5;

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
      const stage = ctx.stage = M.stage(api, 'MidwayMayhemBriefing');
      ctx.route = M.roadRoute([[-160, -252], [-202, -250]]);
      ctx.driver = M.routeDriver(ctx.route, { lane: 'auto' });
      ctx.gangCar = M.vehicle(stage, 'muscleCar', 0x23272e, 'MidwayGangCar');
      ctx.leader = M.nechaev(stage, 'MidwayGangLeader', { clip: 'Idle' });
      ctx.snipers = [];
      const spots = [[-221.5, -246.5], [-230.2, -253.6], [-254.5, -266.0], [-262.5, -272.5]];
      spots.forEach(function (s, i) {
        const a = M.redneck(stage, 'MidwayGangSniper' + i, { clip: 'Idle' });
        M.placeGround(a.group, s[0], s[1], i * 1.3, i < 2 ? 0.8 : 0.35);
        ctx.snipers.push(a);
      });
      ctx.driver.reset(0);
      M.finish(stage);
    },
    shots: [
      {
        id: 'seizedGate', start: 0, end: 4.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.leader.group.visible = false;
          ctx.snipers.forEach(function (a) { a.group.visible = false; });
          ctx.driver.reset(0);
        },
        update: function (t, dt, ctx) {
          const pose = ctx.driver.update(dt, 12);
          M.place(ctx.gangCar, pose, ctx.time, { tiltRoll: Math.sin(t * 2.2) * 0.03 });
          M.animateVehicle(ctx.gangCar, ctx.time, 12);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.0);
          const gy = M.surfaceAt(-214, -250);
          return M.cam(M.lerp(-188, -196, p), gy + M.lerp(7, 4.4, p), M.lerp(-232, -238, p),
            -216, gy + M.lerp(6.2, 4.5, p), -250, M.lerp(55, 48, p));
        }
      },
      {
        id: 'tiltPerch', start: 4.0, end: 8.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.gangCar.group.visible = false;
          ctx.snipers[0].group.visible = true;
          ctx.snipers[1].group.visible = true;
          ctx.snipers[2].group.visible = false;
          ctx.snipers[3].group.visible = false;
          ctx.leader.group.visible = true;
          M.placeGround(ctx.leader.group, -222, -246, 0.2, 0.75);
        },
        update: function (t, dt, ctx) {
          ctx.snipers[0].update(dt); ctx.snipers[1].update(dt); ctx.leader.update(dt);
          ctx.snipers[0].group.rotation.y = -0.4 + Math.sin(t * 1.1) * 0.12;
          ctx.snipers[1].group.rotation.y = 0.5 + Math.sin(t * 0.9) * 0.12;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2);
          const gy = M.surfaceAt(-226, -250);
          return M.orbit({ x: -226, y: gy + 2.1, z: -250 }, M.lerp(18, 12.5, p),
            M.lerp(-0.5, 0.3, p), M.lerp(7.2, 4.8, p), 1.9, M.lerp(52, 44, p));
        }
      },
      {
        id: 'ferrisPerch', start: 8.2, end: 12.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.snipers[0].group.visible = false;
          ctx.snipers[1].group.visible = false;
          ctx.snipers[2].group.visible = true;
          ctx.snipers[3].group.visible = true;
          ctx.leader.group.visible = false;
        },
        update: function (t, dt, ctx) {
          ctx.snipers[2].update(dt); ctx.snipers[3].update(dt);
          ctx.snipers[2].group.rotation.y = Math.sin(t * 1.2) * 0.16;
          ctx.snipers[3].group.rotation.y = Math.PI + Math.sin(t * 1.0) * 0.16;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2);
          const gy = M.surfaceAt(-259, -269);
          return M.orbit({ x: -259, y: gy + 8.5, z: -269 }, M.lerp(30, 21, p),
            M.lerp(0.25, -0.2, p), M.lerp(10.5, 7.6, p), 6.4, M.lerp(55, 47, p));
        }
      },
      {
        id: 'calliopeTaunt', start: 12.4, end: 15.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.snipers.forEach(function (a) { a.group.visible = false; });
          ctx.leader.group.visible = true;
          M.placeGround(ctx.leader.group, -224.2, -264.4, -0.4, 0);
        },
        update: function (t, dt, ctx) {
          ctx.leader.update(dt);
          ctx.leader.group.rotation.y = Math.sin(t * 0.9) * 0.08;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 2.6);
          const gy = M.surfaceAt(-222, -266);
          return M.orbit({ x: -222, y: gy + 2.9, z: -266 }, M.lerp(11, 7.4, p),
            M.lerp(0.5, 0.15, p), M.lerp(3.6, 2.6, p), 2.4, M.lerp(48, 42, p));
        }
      },
      {
        id: 'gameplayStart', start: 15.0, end: DURATION,
        enter: function (ctx) {
          ctx.leader.group.visible = false;
          ctx.snipers.forEach(function (a) { a.group.visible = false; });
          ctx.gangCar.group.visible = false;
        },
        update: function (t, dt, ctx) {
          const s = ctx.cfg.startPed;
          K.posePed(ctx.ped, s.x, s.z, s.h, 0, dt);
        },
        camera: function (t, shot, ctx) {
          return M.pedCamera(ctx.ped, t, shot.end - shot.start);
        }
      }
    ],
    titleCards: [
      { start: 0.5, end: 3.8, kicker: 'HARBOR AMUSEMENT PARK', title: 'MIDWAY MAYHEM', sub: 'RIDE RIOT AFTER HOURS' },
      { start: 15.1, end: 17.2, kicker: 'MIDWAY', title: 'MIDWAY MAYHEM', sub: 'CLEAR THE RIDES · JAM THE CALLIOPE' }
    ],
    captions: [
      { start: 0.7, end: 3.6, speaker: 'Park Security', text: 'A rival gang has seized the park after closing time.' },
      { start: 4.5, end: 7.8, speaker: 'Gang Spotter', text: 'Snipers on the Tilt-A-Whirl. Watch the cars and the platforms.' },
      { start: 8.7, end: 12.0, speaker: 'Gang Spotter', text: 'More on the Ferris Wheel gondolas. The calliope is broadcasting their taunts.' },
      { start: 12.8, end: 14.9, speaker: 'Gang Leader', text: 'Clear every perch, silence the wagon, and get out before five stars.' },
      { start: 15.2, end: 17.0, speaker: 'Dispatch', text: 'Enter the gate on foot. The midway is hostile.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
