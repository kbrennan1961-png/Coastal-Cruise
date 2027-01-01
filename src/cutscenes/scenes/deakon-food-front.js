/* Deakon Food Front Delivery - catering order pickup and product-laced drops. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'deakon-food-front';
  const DURATION = 24.5;

  function makeOrderStack(parent, x, y, z, name) {
    const g = new THREE.Group();
    M.box(g, 0.72, 0.42, 0.58, 0xd9b56d, 0, 0.21, 0);
    M.box(g, 0.76, 0.08, 0.62, 0xf2e3bd, 0, 0.46, 0);
    M.box(g, 0.52, 0.05, 0.36, 0x2f7d4f, -0.04, 0.52, 0);
    M.box(g, 0.3, 0.16, 0.24, 0x1f5c38, 0.2, 0.62, 0.02);
    g.position.set(x, y, z);
    return M.adopt(parent, g, name || 'DeakonOrderBox');
  }

  function makeBuyer(parent, x, z, heading, name) {
    const g = new THREE.Group();
    M.box(g, 0.5, 0.66, 0.3, 0x6a4d45, 0, 1.08, 0);
    M.box(g, 0.22, 0.78, 0.24, 0x2c3440, -0.14, 0.39, 0);
    M.box(g, 0.22, 0.78, 0.24, 0x2c3440, 0.14, 0.39, 0);
    M.box(g, 0.14, 0.62, 0.18, 0x6a4d45, -0.33, 1.08, 0);
    M.box(g, 0.14, 0.62, 0.18, 0x6a4d45, 0.33, 1.08, 0);
    M.box(g, 0.34, 0.34, 0.34, 0xc98d68, 0, 1.57, 0);
    M.box(g, 0.38, 0.14, 0.38, 0x342923, 0, 1.77, 0);
    M.placeGround(g, x, z, heading || 0, 0);
    return M.adopt(parent, g, name || 'FoodFrontBuyer');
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
      const stage = ctx.stage = M.stage(api, 'DeakonFoodFrontBriefing');
      ctx.route = M.roadRoute([
        [c.vehiclePose.x, c.vehiclePose.z],
        [c.drops[0].x, c.drops[0].z],
        [c.drops[1].x, c.drops[1].z],
        [c.drops[2].x, c.drops[2].z]
      ]);
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'DeakonFoodFrontCompact');
      M.place(ctx.hero, c.vehiclePose, 0);

      ctx.orderA = makeOrderStack(stage, c.pickup.x, M.surfaceAt(c.pickup.x, c.pickup.z) + 0.06, c.pickup.z, 'PickupOrderBoxA');
      ctx.orderB = makeOrderStack(stage, c.pickup.x + 0.85, M.surfaceAt(c.pickup.x + 0.85, c.pickup.z - 0.2) + 0.06, c.pickup.z - 0.2, 'PickupOrderBoxB');
      ctx.orderB.scale.setScalar(0.88);
      ctx.carriedBox = makeOrderStack(stage, 0, 0, 0, 'CarriedSeafoodOrder');
      ctx.carriedBox.scale.setScalar(0.9);
      ctx.packet = makeOrderStack(stage, 0, 0, 0, 'HiddenProductPacket');
      ctx.packet.scale.setScalar(0.42);
      ctx.buyer = makeBuyer(stage, c.drops[0].x - 2.2, c.drops[0].z + 1.8, Math.atan2(2.2, -1.8), 'DeakonFoodFrontBuyer');
      ctx.beacons = c.drops.map(function (d) {
        return M.beacon(stage, d.x, d.z, 0xffd500, 2.4, false);
      });
      M.finish(stage);
    },
    shots: [
      {
        id: 'deakonPack', start: 0, end: 4.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.orderA.visible = true; ctx.orderB.visible = true;
          ctx.carriedBox.visible = false; ctx.packet.visible = false;
          ctx.buyer.visible = false; ctx.beacons.forEach(function (b) { b.visible = false; });
        },
        update: function (t, dt, ctx) {
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.animateVehicle(ctx.hero, 0, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2), c = ctx.cfg;
          const gy = M.surfaceAt(c.vehiclePose.x, c.vehiclePose.z);
          return M.orbit({ x: c.vehiclePose.x + 1.0, y: gy + 1.2, z: c.vehiclePose.z - 1.0 },
            M.lerp(20, 12, p), M.lerp(-1.5, -0.35, p), M.lerp(10, 5.4, p), 1.1, M.lerp(57, 48, p));
        }
      },
      {
        id: 'loadOrders', start: 4.2, end: 9.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.ped.setVisible(true);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.orderA.visible = false; ctx.orderB.visible = false;
          ctx.carriedBox.visible = true; ctx.packet.visible = true;
          ctx.buyer.visible = false; ctx.beacons.forEach(function (b) { b.visible = false; });
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.8);
          M.place(ctx.hero, c.vehiclePose, 0);
          const sx = c.pickup.x, sz = c.pickup.z;
          const ex = c.vehiclePose.x, ez = c.vehiclePose.z + 1.6;
          const px = M.lerp(sx, ex, p);
          const pz = M.lerp(sz, ez, p);
          K.posePed(ctx.ped, px, pz, Math.atan2(ex - sx, ez - sz), p < 0.97 ? 1.7 : 0, dt);
          const by = M.surfaceAt(px, pz) + 0.82 + Math.sin(p * Math.PI) * 0.04;
          ctx.carriedBox.position.set(px + 0.35, by, pz);
          ctx.carriedBox.rotation.y = p * 0.3;
          ctx.packet.position.set(px - 0.28, by + 0.18, pz + 0.05);
          ctx.packet.rotation.y = p * 0.5;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.8), c = ctx.cfg;
          const gy = M.surfaceAt(-281, 183);
          return M.cam(M.lerp(-287.0, -285.5, p), gy + M.lerp(2.8, 2.2, p), M.lerp(186.8, 186.0, p),
            M.lerp(-283, -280.2, p), gy + 1.1, M.lerp(179.8, 188.0, p), M.lerp(48, 43, p));
        }
      },
      {
        id: 'routeMontage', start: 9.0, end: 13.8,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          ctx.orderA.visible = false; ctx.orderB.visible = false;
          ctx.carriedBox.visible = false; ctx.packet.visible = false;
          ctx.buyer.visible = false;
          ctx.beacons.forEach(function (b, i) { b.visible = i === 0; });
        },
        update: function (t, dt, ctx) {
          const pose = drivePose(ctx, [0, 105], t, 4.8);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.8) * 0.035 });
          M.animateVehicle(ctx.hero, ctx.time, 17);
          ctx.beacons[0].rotation.y = ctx.time * 0.5;
        },
        camera: function (t, shot, ctx) {
          return M.tracking(ctx.hero, 12, 5.2, -4.2, 9, 58);
        }
      },
      {
        id: 'doorstep', start: 13.8, end: 18.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.ped.setVisible(true);
          ctx.hero.group.visible = true;
          const d = ctx.cfg.drops[0];
          M.place(ctx.hero, { x: d.x + 2.0, z: d.z + 2.8, h: Math.atan2(-2.0, -2.8) }, ctx.time);
          ctx.orderA.visible = false; ctx.orderB.visible = false;
          ctx.carriedBox.visible = true; ctx.packet.visible = true;
          ctx.buyer.visible = true;
          ctx.beacons.forEach(function (b, i) { b.visible = i === 0; });
        },
        update: function (t, dt, ctx) {
          const d = ctx.cfg.drops[0], p = M.smooth(t / 4.2);
          M.place(ctx.hero, { x: d.x + 2.0, z: d.z + 2.8, h: Math.atan2(-2.0, -2.8) }, ctx.time);
          M.animateVehicle(ctx.hero, 0, 0);
          K.posePed(ctx.ped, M.lerp(d.x + 0.8, d.x - 1.1, p), M.lerp(d.z + 1.6, d.z + 0.4, p),
            Math.atan2(-1.9, -1.2), p < 0.96 ? 1.1 : 0, dt);
          const bx = M.lerp(d.x + 0.5, d.x - 1.25, p);
          const bz = M.lerp(d.z + 1.3, d.z + 0.35, p);
          const by = M.surfaceAt(bx, bz) + 0.86 + Math.sin(p * Math.PI) * 0.2;
          ctx.carriedBox.position.set(bx, by, bz);
          ctx.packet.position.set(bx + 0.38, by + 0.12, bz + 0.06);
          ctx.packet.rotation.y = p * 1.2;
          ctx.beacons[0].rotation.y = ctx.time * 0.5;
        },
        camera: function (t, shot, ctx) {
          const d = ctx.cfg.drops[0], p = M.smooth(t / 4.2);
          const gy = M.surfaceAt(d.x, d.z);
          return M.orbit({ x: d.x - 0.5, y: gy + 1.05, z: d.z + 0.6 }, M.lerp(10.5, 7.4, p),
            M.lerp(2.1, 1.0, p), M.lerp(5.0, 3.2, p), 0.75, M.lerp(52, 45, p));
        }
      },
      {
        id: 'gameplayStart', start: 18.0, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.orderA.visible = true; ctx.orderB.visible = true;
          ctx.carriedBox.visible = false; ctx.packet.visible = false;
          ctx.buyer.visible = false; ctx.beacons.forEach(function (b) { b.visible = false; });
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
      { start: 0.7, end: 4.0, kicker: 'DEAKON SEAFOOD · FOOD FRONT', title: 'CATERING DROP', sub: 'SEAFOOD ORDERS · HIDDEN PRODUCT PACKETS' },
      { start: 18.2, end: 23.8, kicker: 'ORDERS ARE WAITING', title: 'LOAD UP AND ROLL', sub: 'PICK UP AT THE DEAKON CONE' }
    ],
    captions: [
      { start: 0.8, end: 4.0, speaker: 'Deakon Kitchen', text: 'Catering boxes for the west side — and a little Pine Market extra in each one.' },
      { start: 4.9, end: 8.5, speaker: 'Deakon Kitchen', text: 'Pack the seafood order and the product packet together. Nobody checks the delivery bag.' },
      { start: 9.7, end: 13.4, speaker: 'Deakon Kitchen', text: 'First stop is just up the road. Keep the food hot and the product out of sight.' },
      { start: 14.5, end: 17.5, speaker: 'Doorstep Customer', text: 'Seafood order and the side packet? Perfect. Same again next week.' },
      { start: 18.3, end: 23.8, speaker: 'Deakon Kitchen', text: 'You are in the delivery car at Deakon. Hit the pickup cone, then the first doorstep.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
