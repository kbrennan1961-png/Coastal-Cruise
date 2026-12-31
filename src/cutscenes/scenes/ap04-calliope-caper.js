/* Calliope Caper - the steam calliope broadcasts a coded signal to sleeper cells. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'ap04-calliope-caper';
  const DURATION = 16.5;

  function makeNote(parent, x, y, z, color) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 4),
      new THREE.MeshBasicMaterial({ color: color }));
    g.add(m);
    const stem = M.box(g, 0.06, 0.72, 0.06, color, 0.18, 0.38, 0);
    void stem;
    const p = M.adopt(parent, g, 'CutsceneCalliopeNote');
    p.position.set(x, y, z);
    return p;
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
      const stage = ctx.stage = M.stage(api, 'CalliopeCaperBriefing');
      ctx.notes = [0xffd166, 0x6ad8ff, 0xff7ad8, 0x9be37a].map(function (col, i) {
        return makeNote(stage, -222 + (i - 1.5) * 1.5, 6.4 + (i % 2) * 0.6, -266 - 1.2, col);
      });
      ctx.guards = [
        M.redneck(stage, 'CalliopeGuardA', { clip: 'Idle' }),
        M.redneck(stage, 'CalliopeGuardB', { clip: 'Idle' })
      ];
      M.placeGround(ctx.guards[0].group, -234, -261, 0.7, 0);
      M.placeGround(ctx.guards[1].group, -243, -255, -0.8, 0);
      ctx.route = M.roadRoute([[-170, -250], [-208, -250]]);
      ctx.driver = M.routeDriver(ctx.route, { lane: 'auto' });
      ctx.car = M.vehicle(stage, 'coupe', 0x1d232b, 'CalliopeArrivalCoupe');
      ctx.driver.reset(0);
      M.finish(stage);
    },
    shots: [
      {
        id: 'parkArrival', start: 0, end: 4.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.guards.forEach(function (g) { g.group.visible = false; });
          ctx.notes.forEach(function (n) { n.visible = false; });
          ctx.driver.reset(0);
        },
        update: function (t, dt, ctx) {
          const pose = ctx.driver.update(dt, 11);
          M.place(ctx.car, pose, ctx.time, { tiltRoll: Math.sin(t * 2.6) * 0.03 });
          M.animateVehicle(ctx.car, ctx.time, 11);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.0);
          const gy = M.surfaceAt(-214, -250);
          return M.cam(M.lerp(-192, -198, p), gy + M.lerp(6.8, 4.3, p), M.lerp(-232, -238, p),
            -216, gy + 5.6, -250, M.lerp(54, 47, p));
        }
      },
      {
        id: 'calliopeWagon', start: 4.0, end: 8.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.car.group.visible = false;
          ctx.guards.forEach(function (g) { g.group.visible = false; });
          ctx.notes.forEach(function (n) { n.visible = true; });
        },
        update: function (t, dt, ctx) {
          ctx.notes.forEach(function (n, i) {
            n.position.y = 6.2 + (i % 2) * 0.6 + Math.sin(t * 3.2 + i * 1.1) * 0.35;
            n.rotation.y = t * 0.8 + i;
          });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4);
          const gy = M.surfaceAt(-222, -266);
          return M.orbit({ x: -222, y: gy + 3.1, z: -266 }, M.lerp(13, 8.4, p),
            M.lerp(-2.7, -2.0, p), M.lerp(4.2, 3.0, p), 2.8, M.lerp(50, 43, p));
        }
      },
      {
        id: 'patrolGuards', start: 8.4, end: 12.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.notes.forEach(function (n) { n.visible = false; });
          ctx.guards.forEach(function (g) { g.group.visible = true; });
        },
        update: function (t, dt, ctx) {
          const p = M.smooth(t / 4.0);
          M.placeGround(ctx.guards[0].group, M.lerp(-238, -232, p), M.lerp(-258, -263, p), 0.9, 0);
          M.placeGround(ctx.guards[1].group, M.lerp(-247, -241, p), M.lerp(-252, -257, p), -0.5, 0);
          ctx.guards[0].update(dt); ctx.guards[1].update(dt);
        },
        camera: function (t, shot, ctx) {
          const gy = M.surfaceAt(-238, -260);
          return M.cam(-230, gy + 3.4, -252, -242, gy + 1.4, -260, 47);
        }
      },
      {
        id: 'gameplayStart', start: 12.4, end: DURATION,
        enter: function (ctx) {
          ctx.guards.forEach(function (g) { g.group.visible = true; });
          ctx.notes.forEach(function (n) { n.visible = true; });
        },
        update: function (t, dt, ctx) {
          const s = ctx.cfg.startPed;
          K.posePed(ctx.ped, s.x, s.z, s.h, 0, dt);
          ctx.notes.forEach(function (n, i) { n.position.y = 6.2 + (i % 2) * 0.6 + Math.sin(t * 3 + i) * 0.3; });
          ctx.guards[0].update(dt); ctx.guards[1].update(dt);
        },
        camera: function (t, shot, ctx) {
          return M.pedCamera(ctx.ped, t, shot.end - shot.start);
        }
      }
    ],
    titleCards: [
      { start: 0.5, end: 3.8, kicker: 'HARBOR AMUSEMENT PARK', title: 'CALLIOPE CAPER', sub: 'AUDIO HEIST AT THE MIDWAY' },
      { start: 12.5, end: 15.8, kicker: 'STEAM CALLIOPE', title: 'CALLIOPE CAPER', sub: 'JAM THE PIPES OR SEND A FAKE SIGNAL' }
    ],
    captions: [
      { start: 0.7, end: 3.6, speaker: 'Dispatch', text: 'The steam calliope is not playing music. It is transmitting a coded signal.' },
      { start: 4.6, end: 8.0, speaker: 'Dispatch', text: 'Reach the wagon at the midway and jam the pipes before the broadcast completes.' },
      { start: 8.8, end: 12.0, speaker: 'Midway Guard', text: 'Two patrols cover the calliope and the go-kart pit. Keep clear or drop them.' },
      { start: 12.8, end: 15.9, speaker: 'Dispatch', text: 'Match 1-2-3-4 on the pipes to send a fake signal, or press E to jam it outright.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
