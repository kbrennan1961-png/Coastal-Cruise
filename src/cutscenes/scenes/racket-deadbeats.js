/* Protection Racket: Deadbeat Visits - Major Nechaev persuades late businesses to pay cash. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'racket-deadbeats';
  const DURATION = 20.5;

  function makePhone(parent) {
    const g = new THREE.Group();
    M.box(g, 0.34, 0.62, 0.04, 0x11151a, 0, 0.31, 0);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.48),
      new THREE.MeshBasicMaterial({ color: 0xff5848 }));
    screen.position.set(0, 0.32, 0.023);
    g.add(screen);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.74),
      new THREE.MeshBasicMaterial({ color: 0xff4030, transparent: true, opacity: 0.24, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.position.set(0, 0.32, 0.03);
    g.add(halo);
    return M.adopt(parent, g, 'DeadbeatListPhone');
  }

  function makeCashBundle(parent) {
    const g = new THREE.Group();
    M.box(g, 0.34, 0.07, 0.17, 0x4a7a52, 0, 0.04, 0);
    M.box(g, 0.34, 0.07, 0.17, 0x5d8f63, 0, 0.115, 0);
    M.box(g, 0.07, 0.155, 0.18, 0xe7dcc0, 0, 0.08, 0);
    M.box(g, 0.36, 0.025, 0.19, 0x233228, 0, 0.16, 0);
    return M.adopt(parent, g, 'DeadbeatCashBundle');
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
      const stage = ctx.stage = M.stage(api, 'ProtectionDeadbeatVisitsBriefing');
      ctx.route = M.roadRoute([
        [c.vehiclePose.x, c.vehiclePose.z],
        [c.stops[2].x, c.stops[2].z],
        [c.stops[1].x, c.stops[1].z],
        [c.stops[0].x, c.stops[0].z]
      ]);
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'MajorNechaevBulletproofSedan');
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.nechaev = M.nechaev(stage, 'MajorNechaev', { clip: 'Idle' });
      ctx.deadbeat = M.redneck(stage, 'DeadbeatOwner', { clip: 'Idle' });
      ctx.phone = makePhone(stage);
      ctx.cash = makeCashBundle(stage);
      ctx.driver = M.routeDriver(ctx.route, { lane: 'auto' });
      ctx.driver.reset(0);
      M.finish(stage);
    },
    shots: [
      {
        id: 'missedList', start: 0, end: 4.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.nechaev.group.visible = true;
          ctx.deadbeat.group.visible = false;
          ctx.phone.visible = true; ctx.cash.visible = false;
          const w = ctx.cfg.vehiclePose;
          M.placeGround(ctx.nechaev.group, w.x + 1.0, w.z + 2.1, -0.3, 0);
        },
        update: function (t, dt, ctx) {
          const w = ctx.cfg.vehiclePose;
          const gy = M.surfaceAt(w.x, w.z);
          ctx.nechaev.update(dt);
          ctx.phone.position.set(w.x + 0.55, gy + 1.2 + Math.sin(t * 2) * 0.025, w.z + 2.35);
          ctx.phone.rotation.y = -0.18 + Math.sin(t * 0.7) * 0.1;
          ctx.phone.rotation.x = -0.18;
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2), w = ctx.cfg.vehiclePose;
          const gy = M.surfaceAt(w.x, w.z);
          return M.cam(
            M.lerp(w.x - 4.6, w.x - 2.5, p), gy + M.lerp(2.1, 1.85, p), M.lerp(w.z + 6.2, w.z + 4.0, p),
            w.x + 0.7, gy + 1.42, w.z + 2.25, M.lerp(46, 38, p), M.lerp(-0.03, 0.02, p)
          );
        }
      },
      {
        id: 'deadbeatConfront', start: 4.2, end: 8.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          const s = ctx.cfg.stops[0];
          ctx.hero.group.visible = true;
          M.placeGround(ctx.hero, s.x - 2.6, s.z + 2.7, 0.7, 0);
          ctx.nechaev.group.visible = true;
          ctx.deadbeat.group.visible = true;
          M.placeGround(ctx.nechaev.group, s.x - 0.7, s.z + 0.9, 0.5, 0);
          M.placeGround(ctx.deadbeat.group, s.x + 0.35, s.z + 0.75, Math.PI, 0);
          ctx.phone.visible = true; ctx.cash.visible = false;
        },
        update: function (t, dt, ctx) {
          const s = ctx.cfg.stops[0], p = M.smooth(t / 4.2);
          const gy = M.surfaceAt(s.x, s.z);
          ctx.nechaev.update(dt); ctx.deadbeat.update(dt);
          ctx.phone.position.set(M.lerp(s.x - 0.25, s.x + 0.1, p), gy + 1.18, s.z + 1.2);
          ctx.phone.rotation.y = -0.25;
          ctx.phone.rotation.x = -0.18;
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2), s = ctx.cfg.stops[0];
          const gy = M.surfaceAt(s.x, s.z);
          return M.orbit({ x: s.x - 0.2, y: gy + 1.42, z: s.z + 0.8 },
            M.lerp(6.8, 3.8, p), M.lerp(-0.8, -0.1, p), M.lerp(2.0, 1.55, p), 0.05, M.lerp(42, 35, p));
        }
      },
      {
        id: 'deadbeatDrive', start: 8.4, end: 12.8,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.nechaev.group.visible = false;
          ctx.deadbeat.group.visible = false;
          ctx.phone.visible = false; ctx.cash.visible = false;
          ctx.hero.group.visible = true;
          ctx.driver.reset(0);
        },
        update: function (t, dt, ctx) {
          const pose = ctx.driver.update(dt, 18);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.5) * 0.025 });
          M.animateVehicle(ctx.hero, ctx.time, 17.5);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4);
          return M.tracking(ctx.hero, M.lerp(12.0, 8.4, p), M.lerp(3.4, 2.2, p), M.lerp(3.3, -3.0, p), 10, M.lerp(57, 46, p));
        }
      },
      {
        id: 'cashPayment', start: 12.8, end: 16.9,
        enter: function (ctx) {
          K.hidePed(ctx);
          const s = ctx.cfg.stops[1];
          ctx.hero.group.visible = true;
          M.placeGround(ctx.hero, s.x + 2.6, s.z + 2.4, -2.2, 0);
          ctx.nechaev.group.visible = true;
          ctx.deadbeat.group.visible = true;
          M.placeGround(ctx.nechaev.group, s.x - 0.8, s.z + 0.8, 0.4, 0);
          M.placeGround(ctx.deadbeat.group, s.x + 0.35, s.z + 0.8, Math.PI, 0);
          ctx.phone.visible = false; ctx.cash.visible = true;
        },
        update: function (t, dt, ctx) {
          const s = ctx.cfg.stops[1], p = M.smooth(t / 4.1);
          const gy = M.surfaceAt(s.x, s.z);
          ctx.nechaev.update(dt); ctx.deadbeat.update(dt);
          ctx.cash.position.set(M.lerp(s.x + 0.45, s.x - 0.45, p), gy + 1.05 + Math.sin(p * Math.PI) * 0.12, s.z + 1.1);
          ctx.cash.rotation.y = p * 0.35;
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.1), s = ctx.cfg.stops[1];
          const gy = M.surfaceAt(s.x, s.z);
          return M.orbit({ x: s.x - 0.2, y: gy + 1.35, z: s.z + 0.9 },
            M.lerp(9.6, 4.8, p), M.lerp(0.9, 0.2, p), M.lerp(3.0, 1.8, p), 0.1, M.lerp(48, 39, p));
        }
      },
      {
        id: 'gameplayStart', start: 16.9, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.nechaev.group.visible = false;
          ctx.deadbeat.group.visible = false;
          ctx.phone.visible = false; ctx.cash.visible = false;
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
      { start: 0.6, end: 4.0, kicker: 'MISSED PAYMENT', title: 'DEADBEAT VISITS', sub: 'MAJOR NECHAEV COLLECTS IN PERSON' },
      { start: 17.2, end: 20.1, kicker: 'COURIER MODE', title: 'DEADBEAT VISITS', sub: '3 CASH COLLECTIONS · $450' }
    ],
    captions: [
      { start: 0.8, end: 4.0, speaker: 'Major Nechaev', text: 'Three businesses missed their PayPool protection fee. I pay my deadbeats a visit.' },
      { start: 4.8, end: 8.1, speaker: 'Major Nechaev', text: 'You missed a payment. I am standing here in person with a simple choice.' },
      { start: 9.0, end: 12.5, speaker: 'Dispatch', text: 'Three stops. Collect the $100 fee plus $50 late cash at every deadbeat business.' },
      { start: 13.5, end: 16.5, speaker: 'Deadbeat Owner', text: 'Here — the hundred and the late fee in cash. Do not come back.' },
      { start: 17.2, end: 20.2, speaker: 'Major Nechaev', text: 'You are in the sedan. Make the three deadbeats pay up in cash.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
