/* Ballroom Blitz - crash the high-society party and plant a bug on the main table. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'cm03-ballroom-blitz';
  const DURATION = 17.5;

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
      const stage = ctx.stage = M.stage(api, 'BallroomBlitzBriefing');
      ctx.guest = M.redneck(stage, 'BallroomGuest', { clip: 'Idle' });
      M.placeGround(ctx.guest.group, c.guest.x, c.guest.z, 3.6, 0);
      ctx.guards = [0, 1, 2].map(function (i) {
        const g = M.redneck(stage, 'BallroomGuard' + i, { clip: 'Idle' });
        const w = mansionPoint(24 + i * 7, -6 - (i % 2) * 2);
        M.placeGround(g.group, w.x, w.z, 1.6 + i, 0);
        return g;
      });
      const dw = mansionPoint(32, -10);
      const dev = new THREE.Group();
      M.box(dev, 0.44, 0.28, 0.32, 0x1b2329, 0, 0.14, 0);
      M.box(dev, 0.04, 0.55, 0.04, 0x9fe7ff, 0.1, 0.5, 0);
      dev.position.set(dw.x, M.surfaceAt(dw.x, dw.z) + 0.7, dw.z);
      ctx.device = M.adopt(stage, dev, 'BallroomListeningDevice');
      ctx.device.visible = false;
      ctx.ballroom = mansionPoint(32, -12);
      M.finish(stage);
    },
    shots: [
      {
        id: 'ballroomExterior', start: 0, end: 4.3,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.guest.group.visible = false;
          ctx.guards.forEach(function (g) { g.group.visible = false; });
          ctx.device.visible = false;
        },
        update: function () {},
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.3);
          const w = ctx.ballroom;
          const gy = M.surfaceAt(w.x, w.z);
          return M.cam(w.x + M.lerp(18, 10, p), gy + M.lerp(8.2, 4.6, p), w.z + M.lerp(20, 14, p),
            w.x, gy + 4.4, w.z, M.lerp(55, 47, p));
        }
      },
      {
        id: 'invitation', start: 4.3, end: 8.5,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.guest.group.visible = true;
          ctx.guards.forEach(function (g) { g.group.visible = false; });
          ctx.device.visible = false;
        },
        update: function (t, dt, ctx) {
          ctx.guest.update(dt);
          ctx.guest.group.rotation.y = Math.PI + Math.sin(t * 1.1) * 0.08;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2);
          const gx = ctx.cfg.guest.x, gz = ctx.cfg.guest.z;
          const gy = M.surfaceAt(gx, gz);
          return M.orbit({ x: gx, y: gy + 1.35, z: gz }, M.lerp(5.6, 3.7, p),
            M.lerp(0.4, -0.25, p), M.lerp(2.2, 1.75, p), 1.15, M.lerp(42, 36, p));
        }
      },
      {
        id: 'partyGuards', start: 8.5, end: 12.5,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.guest.group.visible = false;
          ctx.guards.forEach(function (g) { g.group.visible = true; });
          ctx.device.visible = true;
        },
        update: function (t, dt, ctx) {
          ctx.guards.forEach(function (g, i) {
            g.update(dt);
            const w = mansionPoint(24 + i * 7 + Math.sin(t * 0.7 + i) * 1.4, -6 - (i % 2) * 2 + Math.cos(t * 0.6 + i) * 1.1);
            M.placeGround(g.group, w.x, w.z, 1.6 + i + Math.sin(t * 0.8 + i) * 0.2, 0);
          });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.0);
          const w = mansionPoint(31, -6);
          const gy = M.surfaceAt(w.x, w.z);
          return M.orbit({ x: w.x, y: gy + 1.5, z: w.z }, M.lerp(13, 8, p),
            M.lerp(0.55, 0.1, p), M.lerp(5.0, 3.2, p), 1.2, M.lerp(47, 40, p));
        }
      },
      {
        id: 'gameplayStart', start: 12.5, end: DURATION,
        enter: function (ctx) {
          ctx.guest.group.visible = true;
          ctx.guards.forEach(function (g) { g.group.visible = true; });
          ctx.device.visible = false;
        },
        update: function (t, dt, ctx) {
          const s = ctx.cfg.startPed;
          K.posePed(ctx.ped, s.x, s.z, s.h, 0, dt);
          ctx.guest.update(dt);
          ctx.guards.forEach(function (g) { g.update(dt); });
        },
        camera: function (t, shot, ctx) {
          return M.pedCamera(ctx.ped, t, shot.end - shot.start);
        }
      }
    ],
    titleCards: [
      { start: 0.5, end: 4.0, kicker: 'CARTEL DEL SOL WHITE HOUSE', title: 'BALLROOM BLITZ', sub: 'CRASH THE HIGH-SOCIETY PARTY' },
      { start: 12.6, end: 16.4, kicker: 'BALLROOM FORECOURT', title: 'BALLROOM BLITZ', sub: 'TAKE AN INVITATION · PLANT THE BUG · EXIT' }
    ],
    captions: [
      { start: 0.7, end: 3.8, speaker: 'Handler', text: 'The cartel is hosting high society in the Big Beautiful Ballroom annex.' },
      { start: 4.6, end: 8.0, speaker: 'Handler', text: 'Take an invitation from the guest outside, then get to the main table.' },
      { start: 8.8, end: 12.2, speaker: 'Handler', text: 'Three guards walk the forecourt. If more than two notice you, the party locks down.' },
      { start: 12.8, end: 16.5, speaker: 'Handler', text: 'Plant the listening device, then leave through the terrace before their sweep is up.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
