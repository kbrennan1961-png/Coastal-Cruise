/* Pine Market Street Sales - dispensary loadup, handoff and three street buyers. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'pine-market-street-sales';
  const DURATION = 24.0;

  function makeBuyer(parent, opts) {
    const g = new THREE.Group();
    const shirt = opts.shirt || 0x486858, pants = opts.pants || 0x2c3440;
    M.box(g, 0.5, 0.66, 0.3, shirt, 0, 1.08, 0);
    M.box(g, 0.22, 0.78, 0.24, pants, -0.14, 0.39, 0);
    M.box(g, 0.22, 0.78, 0.24, pants, 0.14, 0.39, 0);
    M.box(g, 0.14, 0.62, 0.18, shirt, -0.33, 1.08, 0);
    M.box(g, 0.14, 0.62, 0.18, shirt, 0.33, 1.08, 0);
    M.box(g, 0.34, 0.34, 0.34, 0xc98d68, 0, 1.57, 0);
    M.box(g, 0.38, 0.14, 0.38, opts.hair || 0x2d2520, 0, 1.77, 0);
    M.box(g, 0.42, 0.84, 0.26, opts.bag || 0x34424c, 0.3, 0.86, -0.22);
    return M.adopt(parent, g, opts.name || 'StreetBuyer');
  }

  function makeBag(parent) {
    const g = new THREE.Group();
    M.box(g, 0.58, 0.34, 0.42, 0x255d40, 0, 0.17, 0);
    M.box(g, 0.62, 0.07, 0.46, 0x173e2a, 0, 0.35, 0);
    M.box(g, 0.2, 0.12, 0.2, 0xf1dfb0, -0.18, 0.42, 0);
    M.box(g, 0.2, 0.12, 0.2, 0x9fd66e, 0.16, 0.42, 0.02);
    return M.adopt(parent, g, 'StreetSaleProductBag');
  }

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
      const stage = ctx.stage = M.stage(api, 'PineMarketStreetSalesBriefing');
      ctx.route = M.roadRoute([
        [c.sales[0].x, c.sales[0].z],
        [c.sales[1].x, c.sales[1].z],
        [c.sales[2].x, c.sales[2].z]
      ]);
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'PineMarketCourierCoupe');
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.bag = makeBag(stage);
      M.placeGround(ctx.bag, 214.5, -72, 0, 0.02);
      ctx.buyers = c.sales.map(function (s, i) {
        const b = makeBuyer(stage, {
          name: 'StreetSaleBuyer' + (i + 1),
          shirt: [0x486858, 0x6b4c46, 0x3f536e][i],
          hair: [0x2d2520, 0x5a3b27, 0x1f1c19][i]
        });
        M.placeGround(b, s.x - 2.0, s.z + 1.4, Math.atan2(2.0, -1.4), 0);
        return b;
      });
      ctx.beacons = c.sales.map(function (s) {
        return M.beacon(stage, s.x, s.z, 0xffd500, 2.4, false);
      });
      M.finish(stage);
    },
    shots: [
      {
        id: 'neonStorefront', start: 0, end: 4.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.bag.visible = false;
          ctx.buyers.forEach(function (b) { b.visible = false; });
          ctx.beacons.forEach(function (b) { b.visible = false; });
        },
        update: function (t, dt, ctx) {
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.animateVehicle(ctx.hero, 0, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2), gy = M.surfaceAt(210, -72);
          return M.orbit({ x: 209, y: gy + 2.1, z: -72 }, M.lerp(21, 13, p),
            M.lerp(-0.9, 0.05, p), M.lerp(10.5, 5.6, p), 1.35, M.lerp(56, 48, p));
        }
      },
      {
        id: 'bagHandoff', start: 4.2, end: 8.8,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.ped.setVisible(true);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.bag.visible = true;
          ctx.buyers.forEach(function (b) { b.visible = false; });
          ctx.beacons.forEach(function (b) { b.visible = false; });
        },
        update: function (t, dt, ctx) {
          const p = M.smooth(t / 4.6);
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          const px = M.lerp(211.9, 216.1, p);
          const pz = -72 + Math.sin(p * Math.PI) * -0.45;
          const still = p >= 0.98 ? 0 : 1.7;
          const h = Math.atan2(1, 0); // facing +X toward the coupe
          K.posePed(ctx.ped, px, pz, h, still, dt);
          if (p < 0.78) {
            const bx = px + 0.45;
            ctx.bag.position.set(bx, M.surfaceAt(bx, pz) + 0.95 + Math.sin(p * Math.PI * 3) * 0.05, pz);
          } else {
            const q = M.smooth((p - 0.78) / 0.22);
            const bx = M.lerp(px + 0.45, 217.2, q);
            ctx.bag.position.set(bx, M.surfaceAt(bx, pz) + M.lerp(0.95, 0.92, q), pz);
          }
          ctx.bag.rotation.y = p * 0.4;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.6), gy = M.surfaceAt(214, -72);
          return M.cam(M.lerp(210.5, 212.2, p), gy + M.lerp(2.7, 2.2, p), M.lerp(-65.5, -66.4, p),
            M.lerp(213.5, 216.2, p), gy + 1.15, -72, M.lerp(47, 42, p));
        }
      },
      {
        id: 'saleEastBlock', start: 8.8, end: 13.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          const s = ctx.cfg.sales[0];
          M.place(ctx.hero, { x: s.x + 1.8, z: s.z + 3.2, h: Math.atan2(-1.8, -3.2) }, ctx.time);
          ctx.bag.visible = true;
          ctx.buyers.forEach(function (b, i) { b.visible = i === 0; });
          ctx.beacons.forEach(function (b, i) { b.visible = i === 0; });
        },
        update: function (t, dt, ctx) {
          const s = ctx.cfg.sales[0], p = M.smooth(t / 4.2);
          M.place(ctx.hero, { x: s.x + 1.8, z: s.z + 3.2, h: Math.atan2(-1.8, -3.2) }, ctx.time);
          M.animateVehicle(ctx.hero, 0, 0);
          const bx = M.lerp(s.x + 0.8, s.x - 1.2, p);
          const bz = M.lerp(s.z + 1.8, s.z + 0.6, p);
          ctx.bag.position.set(bx, M.surfaceAt(bx, bz) + 0.82 + Math.sin(p * Math.PI) * 0.35, bz);
          ctx.bag.rotation.y = p * 0.9;
          ctx.beacons[0].rotation.y = ctx.time * 0.5;
          const buyer = ctx.buyers[0];
          buyer.position.y += Math.sin(ctx.time * 2.1) * 0.002;
        },
        camera: function (t, shot, ctx) {
          const s = ctx.cfg.sales[0], p = M.smooth(t / 4.2);
          const gy = M.surfaceAt(s.x, s.z);
          return M.orbit({ x: s.x, y: gy + 1.1, z: s.z + 0.4 }, M.lerp(10.5, 7.2, p),
            M.lerp(-2.2, -1.1, p), M.lerp(5.2, 3.2, p), 0.8, M.lerp(52, 45, p));
        }
      },
      {
        id: 'salesRoute', start: 13.0, end: 17.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          ctx.bag.visible = false;
          ctx.buyers.forEach(function (b) { b.visible = true; });
          ctx.beacons.forEach(function (b) { b.visible = true; });
        },
        update: function (t, dt, ctx) {
          const pose = drivePose(ctx, [42, 168], t, 4.4);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.6) * 0.04 });
          M.animateVehicle(ctx.hero, ctx.time, 18);
          ctx.beacons.forEach(function (b, i) { b.rotation.y = ctx.time * (i % 2 ? -0.45 : 0.45); });
        },
        camera: function (t, shot, ctx) {
          return M.tracking(ctx.hero, 12.5, 5.8, 4.5, 9.5, 58);
        }
      },
      {
        id: 'gameplayStart', start: 17.4, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.bag.visible = false;
          ctx.buyers.forEach(function (b) { b.visible = false; });
          ctx.beacons.forEach(function (b) { b.visible = false; });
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
      { start: 0.7, end: 4.0, kicker: 'PINE MARKET DISPENSARY · EAST SIDE', title: 'STREET SALES', sub: 'THREE BUYERS · ONE COURIER CAR' },
      { start: 17.6, end: 22.8, kicker: 'PRODUCT ON BOARD', title: 'HIT THE BUYERS', sub: 'SLOW DOWN INSIDE EACH YELLOW CONE' }
    ],
    captions: [
      { start: 0.8, end: 4.0, speaker: 'Dispensary Clerk', text: 'Pine Market product goes out the front door in plain green bags.' },
      { start: 4.9, end: 8.4, speaker: 'Dispensary Clerk', text: 'The coupe is loaded. Three regulars are already waiting on the east side.' },
      { start: 9.5, end: 12.6, speaker: 'East Block Buyer', text: 'Right here. Slow down and hand the packet through the window.' },
      { start: 13.6, end: 17.0, speaker: 'Dispensary Clerk', text: 'Palm Court next, then Marina Hills. Keep the car moving between cones.' },
      { start: 17.9, end: 23.2, speaker: 'Dispensary Clerk', text: 'You are parked outside the dispensary. Follow the first buyer cone and make the sale.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
