/* Protection Racket: Weekly PayPool Round - Major Nechaev collects the $100 weekly fee. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'racket-weekly-round';
  const DURATION = 20.5;

  function makePhone(parent) {
    const g = new THREE.Group();
    M.box(g, 0.34, 0.62, 0.04, 0x11151a, 0, 0.31, 0);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.48),
      new THREE.MeshBasicMaterial({ color: 0x66d9ff }));
    screen.position.set(0, 0.32, 0.023);
    g.add(screen);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.72),
      new THREE.MeshBasicMaterial({ color: 0x56c8ff, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.position.set(0, 0.32, 0.03);
    g.add(halo);
    return M.adopt(parent, g, 'MajorNechaevPayPoolPhone');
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
      const stage = ctx.stage = M.stage(api, 'WeeklyProtectionRoundBriefing');
      ctx.route = M.roadRoute([
        [c.vehiclePose.x, c.vehiclePose.z],
        [c.stops[0].x, c.stops[0].z],
        [c.stops[1].x, c.stops[1].z],
        [c.stops[4].x, c.stops[4].z]
      ]);
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'ProtectionCollectionsCoupe');
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.nechaev = M.nechaev(stage, 'MajorNechaev', { clip: 'Idle' });
      ctx.owner = M.redneck(stage, 'GoldenDragonOwner', { clip: 'Idle' });
      ctx.phone = makePhone(stage);
      ctx.driver = M.routeDriver(ctx.route, { lane: 'auto' });
      ctx.driver.reset(0);
      M.finish(stage);
    },
    shots: [
      {
        id: 'paypoolLedger', start: 0, end: 4.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.nechaev.group.visible = true;
          ctx.owner.group.visible = false;
          ctx.phone.visible = true;
          const p = ctx.cfg.vehiclePose;
          M.placeGround(ctx.nechaev.group, p.x - 1.1, p.z + 2.1, 0.2, 0);
        },
        update: function (t, dt, ctx) {
          const w = ctx.cfg.vehiclePose;
          ctx.nechaev.update(dt);
          const gy = M.surfaceAt(w.x, w.z);
          ctx.phone.position.set(w.x - 0.72, gy + 1.18 + Math.sin(t * 2.1) * 0.025, w.z + 2.35);
          ctx.phone.rotation.y = Math.sin(t * 0.8) * 0.12;
          ctx.phone.rotation.x = -0.18;
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2), w = ctx.cfg.vehiclePose;
          const gy = M.surfaceAt(w.x, w.z);
          return M.cam(
            M.lerp(w.x + 4.8, w.x + 2.6, p), gy + M.lerp(2.2, 1.85, p), M.lerp(w.z + 6.3, w.z + 4.1, p),
            w.x - 0.9, gy + 1.45, w.z + 2.25, M.lerp(46, 38, p), M.lerp(0.03, -0.02, p)
          );
        }
      },
      {
        id: 'goldenDragonStop', start: 4.2, end: 8.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          const s = ctx.cfg.stops[0];
          ctx.hero.group.visible = true;
          M.placeGround(ctx.hero, s.x + 2.0, s.z - 2.4, Math.PI, 0);
          ctx.nechaev.group.visible = true;
          ctx.owner.group.visible = true;
          M.placeGround(ctx.nechaev.group, s.x - 0.7, s.z - 0.7, 0.2, 0);
          M.placeGround(ctx.owner.group, s.x + 0.9, s.z - 0.5, Math.PI, 0);
          ctx.phone.visible = true;
        },
        update: function (t, dt, ctx) {
          const s = ctx.cfg.stops[0], p = M.smooth(t / 4.2);
          const gy = M.surfaceAt(s.x, s.z);
          ctx.nechaev.update(dt); ctx.owner.update(dt);
          ctx.phone.position.set(M.lerp(s.x - 0.2, s.x + 0.35, p), gy + 1.2 + Math.sin(t * 2) * 0.02, s.z - 0.15);
          ctx.phone.rotation.y = M.lerp(0.2, -0.3, p);
          ctx.phone.rotation.x = -0.2;
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2), s = ctx.cfg.stops[0];
          const gy = M.surfaceAt(s.x, s.z);
          return M.orbit({ x: s.x + 0.1, y: gy + 1.45, z: s.z - 0.6 },
            M.lerp(7.4, 4.6, p), M.lerp(0.8, 0.35, p), M.lerp(2.2, 1.75, p), 0.1, M.lerp(44, 38, p));
        }
      },
      {
        id: 'collectionsDrive', start: 8.4, end: 12.8,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.nechaev.group.visible = false;
          ctx.owner.group.visible = false;
          ctx.phone.visible = false;
          ctx.hero.group.visible = true;
          ctx.driver.reset(0);
        },
        update: function (t, dt, ctx) {
          const pose = ctx.driver.update(dt, 17.5);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.4) * 0.025 });
          M.animateVehicle(ctx.hero, ctx.time, 17);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4);
          return M.tracking(ctx.hero, M.lerp(12.5, 8.6, p), M.lerp(3.6, 2.3, p), M.lerp(-3.4, 3.0, p), 10, M.lerp(57, 47, p));
        }
      },
      {
        id: 'massageStop', start: 12.8, end: 16.9,
        enter: function (ctx) {
          K.hidePed(ctx);
          const s = ctx.cfg.stops[1];
          ctx.hero.group.visible = true;
          M.placeGround(ctx.hero, s.x + 2.1, s.z + 2.0, -2.2, 0);
          ctx.nechaev.group.visible = true;
          ctx.owner.group.visible = true;
          M.placeGround(ctx.nechaev.group, s.x - 1.3, s.z + 0.9, 0.6, 0);
          M.placeGround(ctx.owner.group, s.x - 0.1, s.z + 0.7, Math.PI, 0);
          ctx.phone.visible = true;
        },
        update: function (t, dt, ctx) {
          const s = ctx.cfg.stops[1], p = M.smooth(t / 4.1);
          const gy = M.surfaceAt(s.x, s.z);
          ctx.nechaev.update(dt); ctx.owner.update(dt);
          ctx.phone.position.set(M.lerp(s.x - 0.7, s.x + 0.1, p), gy + 1.2, s.z + 1.1 + Math.sin(p * Math.PI) * 0.08);
          ctx.phone.rotation.y = 0.25;
          ctx.phone.rotation.x = -0.18;
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.1), s = ctx.cfg.stops[1];
          const gy = M.surfaceAt(s.x, s.z);
          return M.orbit({ x: s.x - 0.5, y: gy + 1.4, z: s.z + 0.8 },
            M.lerp(9.5, 5.0, p), M.lerp(-1.2, -0.5, p), M.lerp(3.2, 1.9, p), 0.15, M.lerp(48, 40, p));
        }
      },
      {
        id: 'gameplayStart', start: 16.9, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.nechaev.group.visible = false;
          ctx.owner.group.visible = false;
          ctx.phone.visible = false;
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
      { start: 0.6, end: 4.0, kicker: 'MAJOR NECHAEV · PAYPOOL', title: 'WEEKLY PROTECTION ROUND', sub: '$100 A WEEK · EVERY BUSINESS' },
      { start: 17.2, end: 20.1, kicker: 'COURIER MODE', title: 'WEEKLY PAYPOOL ROUND', sub: 'CONFIRM 5 BUSINESSES · $500' }
    ],
    captions: [
      { start: 0.8, end: 4.0, speaker: 'Major Nechaev', text: 'Every business on the coast sends $100 a week by PayPool. I keep the ledger.' },
      { start: 4.8, end: 8.1, speaker: 'Major Nechaev', text: 'Golden Dragon is current. Five hundred dollars keeps this one off the list.' },
      { start: 9.0, end: 12.5, speaker: 'Dispatch', text: 'Five stops on the weekly round. Follow the roads, obey the signals, keep the money moving.' },
      { start: 13.5, end: 16.5, speaker: 'Serenity Massage', text: 'Payment sent. We do not want a personal visit from the Major.' },
      { start: 17.2, end: 20.2, speaker: 'Major Nechaev', text: 'You are behind the wheel. Confirm five PayPool protection fees and bank the $500 round.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
