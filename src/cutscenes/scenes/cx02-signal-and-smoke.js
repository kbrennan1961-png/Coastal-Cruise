/* Signal & Smoke - one fireworks launch draws the mansion guards out for 90 seconds. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'cx02-signal-and-smoke';
  const DURATION = 18.5;

  function makeBurst(parent, color) {
    const g = new THREE.Group();
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      const m = M.box(g, 0.26, 0.26, 0.26, color, Math.cos(a) * 2.5, Math.sin(a * 1.7) * 1.5, Math.sin(a) * 2.5);
      m.material = new THREE.MeshBasicMaterial({ color: color });
    }
    return M.adopt(parent, g, 'SignalFireworkBurst');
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
      const stage = ctx.stage = M.stage(api, 'SignalAndSmokeBriefing');
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'SignalCourierCoupe');
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.bursts = [
        makeBurst(stage, 0xffb347),
        makeBurst(stage, 0x6ad8ff),
        makeBurst(stage, 0xff6ac8)
      ];
      ctx.leaving = M.nechaev(stage, 'SignalDrawnGuard', { clip: 'Idle' });
      ctx.patrolGuards = [0, 1].map(function (i) {
        const g = M.redneck(stage, 'SignalPatrolGuard' + i, { clip: 'Idle' });
        M.placeGround(g.group, 554 + i * 4, -86 + i * 2, 1.2, 0);
        return g;
      });
      ctx.route = M.roadRoute([[-215, -250], [-170, -250], [-140, -250]]);
      ctx.driver = M.routeDriver(ctx.route, { lane: 'auto' });
      ctx.driver.reset(0);
      M.finish(stage);
    },
    shots: [
      {
        id: 'rackShow', start: 0, end: 4.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.leaving.group.visible = false;
          ctx.patrolGuards.forEach(function (g) { g.group.visible = false; });
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.bursts.forEach(function (b) { b.visible = true; });
        },
        update: function (t, dt, ctx) {
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.animateVehicle(ctx.hero, ctx.time, 0);
          ctx.bursts.forEach(function (b, i) {
            const ph = 0.5 + 0.5 * Math.sin(t * 2.6 + i * 1.7);
            b.position.set(-303 + i * 4.0, 11 + i * 3.5 + ph * 2, -247 - i * 2.0);
            b.scale.setScalar(0.55 + ph * 0.6);
            b.rotation.y = t * (0.5 + i * 0.2);
          });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4);
          const gy = M.surfaceAt(-294, -254);
          return M.cam(M.lerp(-282, -288, p), gy + M.lerp(8.5, 4.0, p), M.lerp(-263, -260, p),
            -299, gy + 6.5, -250, M.lerp(57, 48, p));
        }
      },
      {
        id: 'roadRace', start: 4.4, end: 9.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.bursts.forEach(function (b) { b.visible = false; });
          ctx.hero.group.visible = true;
          ctx.driver.reset(0);
        },
        update: function (t, dt, ctx) {
          const pose = ctx.driver.update(dt, 21);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.6) * 0.03 });
          M.animateVehicle(ctx.hero, ctx.time, 20);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.6);
          return M.tracking(ctx.hero, M.lerp(12.5, 8.0, p), M.lerp(3.5, 2.3, p), M.lerp(-3.5, 3.0, p), 10, M.lerp(57, 47, p));
        }
      },
      {
        id: 'mansionWindow', start: 9.0, end: 13.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = false;
          ctx.leaving.group.visible = true;
          ctx.patrolGuards.forEach(function (g) { g.group.visible = true; });
          M.placeGround(ctx.leaving.group, 546.5, -86.5, 1.2, 0);
          M.placeGround(ctx.patrolGuards[0].group, 553, -83.5, 1.1, 0);
          M.placeGround(ctx.patrolGuards[1].group, 558, -86.0, -1.4, 0);
        },
        update: function (t, dt, ctx) {
          ctx.leaving.update(dt); ctx.patrolGuards[0].update(dt); ctx.patrolGuards[1].update(dt);
          const p = M.smooth(M.clamp(t / 3.2, 0, 1));
          ctx.leaving.group.position.x = M.lerp(546.5, 533, p);
          ctx.leaving.group.position.z = M.lerp(-86.5, -80, p);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4);
          const gy = M.surfaceAt(552, -88);
          return M.cam(M.lerp(565, 558, p), gy + M.lerp(5.5, 3.4, p), M.lerp(-72, -79, p),
            550, gy + 2.6, -89, M.lerp(52, 44, p));
        }
      },
      {
        id: 'guardDrawdown', start: 13.4, end: 16.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.leaving.group.visible = false;
          ctx.patrolGuards.forEach(function (g) { g.group.visible = false; });
          ctx.bursts.forEach(function (b) { b.visible = true; });
        },
        update: function (t, dt, ctx) {
          const ph = 0.5 + 0.5 * Math.sin(t * 3.0);
          ctx.bursts[0].position.set(-302, 20 + ph * 3, -250);
          ctx.bursts[0].scale.setScalar(0.8 + ph * 0.5);
          ctx.bursts[1].position.set(-294, 24 + (1 - ph) * 3, -243);
          ctx.bursts[1].scale.setScalar(0.7 + (1 - ph) * 0.5);
          ctx.bursts[2].position.set(-286, 19 + ph * 2, -252);
          ctx.bursts[2].scale.setScalar(0.55 + ph * 0.45);
          ctx.bursts.forEach(function (b, i) { b.rotation.y = t * (0.6 + i * 0.15); });
        },
        camera: function (t, shot, ctx) {
          const gy = M.surfaceAt(-294, -250);
          return M.cam(-276, gy + 8.0, -264, -298, gy + 12.5, -249, 54);
        }
      },
      {
        id: 'gameplayStart', start: 16.2, end: DURATION,
        enter: function (ctx) {
          ctx.bursts.forEach(function (b) { b.visible = false; });
          ctx.hero.group.visible = true;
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
      { start: 0.5, end: 4.1, kicker: 'HARBOR AMUSEMENT PARK', title: 'SIGNAL & SMOKE', sub: 'ONE FIREWORKS LAUNCH · 90 SECONDS' },
      { start: 16.3, end: 18.1, kicker: 'COURIER MODE', title: 'SIGNAL & SMOKE', sub: 'LAUNCH · RACE · PLANT · EXFIL' }
    ],
    captions: [
      { start: 0.7, end: 3.8, speaker: 'Handler', text: 'One fireworks launch at the park back will pull every guard off the mansion.' },
      { start: 4.7, end: 8.4, speaker: 'Handler', text: 'The moment the show starts, you have ninety seconds before they return.' },
      { start: 9.2, end: 12.8, speaker: 'Guard Captain', text: 'Why are the fireworks going off? Every unit to the west fence, now!' },
      { start: 13.7, end: 15.8, speaker: 'Handler', text: 'The drawdown is working. Race the courier coupe to the office and back out.' },
      { start: 16.4, end: 18.0, speaker: 'Dispatch', text: 'Press E at the rack to launch. Every second counts.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
