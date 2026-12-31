/* Pine Market: Tainted Weed Wholesale - bulk MAQ-25-laced sacks run across the coast. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'weed-dispensary-wholesale';
  const DURATION = 23.0;

  function makeBulkSack(parent, name, scale) {
    const g = new THREE.Group();
    const s = scale == null ? 1 : scale;
    M.box(g, 0.78 * s, 0.58 * s, 0.62 * s, 0x2c7548, 0, 0.29 * s, 0);
    M.box(g, 0.84 * s, 0.1 * s, 0.68 * s, 0x1a4f31, 0, 0.57 * s, 0);
    M.box(g, 0.46 * s, 0.16 * s, 0.34 * s, 0x9fd66e, 0, 0.69 * s, 0.06 * s);
    M.box(g, 0.1 * s, 0.24 * s, 0.1 * s, 0x5cf2ff, -0.24 * s, 0.5 * s, 0.32 * s);
    const glow = new THREE.Mesh(
      new THREE.BoxGeometry(1.0 * s, 0.8 * s, 0.84 * s),
      new THREE.MeshBasicMaterial({
        color: 0x35e8ff, transparent: true, opacity: 0.14,
        depthWrite: false, blending: THREE.AdditiveBlending
      })
    );
    glow.position.y = 0.34 * s;
    g.add(glow);
    return M.adopt(parent, g, name || 'BulkTaintedWeedSack');
  }

  function makeVial(parent, name) {
    const g = new THREE.Group();
    M.box(g, 0.09, 0.32, 0.09, 0x26333d, 0, 0.16, 0);
    M.box(g, 0.11, 0.05, 0.11, 0xd9dfe2, 0, 0.35, 0);
    M.box(g, 0.065, 0.2, 0.065, 0x5cf2ff, 0, 0.18, 0);
    const glow = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.48, 0.24),
      new THREE.MeshBasicMaterial({
        color: 0x35e8ff, transparent: true, opacity: 0.24,
        depthWrite: false, blending: THREE.AdditiveBlending
      })
    );
    glow.position.y = 0.18;
    g.add(glow);
    return M.adopt(parent, g, name || 'WholesaleMAQVial');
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
      const stage = ctx.stage = M.stage(api, 'PineMarketTaintedWholesaleBriefing');
      ctx.route = M.roadRoute([
        [c.vehiclePose.x, c.vehiclePose.z],
        [c.stops[0].x, c.stops[0].z],
        [c.stops[1].x, c.stops[1].z],
        [c.stops[2].x, c.stops[2].z]
      ]);
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'PineMarketTaintedTruck');
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.clerk = M.redneck(stage, 'WholesaleDispensaryClerk', { clip: 'Idle' });
      ctx.buyerA = M.redneck(stage, 'WholesaleBuyerA', { clip: 'Idle' });
      ctx.buyerB = M.redneck(stage, 'WholesaleBuyerB', { clip: 'Idle' });
      ctx.sackA = makeBulkSack(stage, 'BulkTaintedSackA', 1.0);
      ctx.sackB = makeBulkSack(stage, 'BulkTaintedSackB', 0.9);
      ctx.sackC = makeBulkSack(stage, 'BulkTaintedSackC', 0.85);
      ctx.vial = makeVial(stage, 'WholesaleMAQVial');
      ctx.pickupBeacon = M.beacon(stage, c.pickup.x, c.pickup.z, 0x55f5ff, 2.8, false);
      ctx.beacons = c.stops.map(function (s) {
        return M.beacon(stage, s.x, s.z, 0xffd500, 2.4, false);
      });
      ctx.driver = M.routeDriver(ctx.route, { lane: 'auto' });
      ctx.driver.reset(0);
      M.finish(stage);
    },
    shots: [
      {
        id: 'wholesaleDispensary', start: 0, end: 4.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.clerk.group.visible = true;
          ctx.buyerA.group.visible = false; ctx.buyerB.group.visible = false;
          ctx.sackA.visible = true; ctx.sackB.visible = true; ctx.sackC.visible = true;
          ctx.vial.visible = false;
          ctx.pickupBeacon.visible = true;
          ctx.beacons.forEach(function (b) { b.visible = true; });
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.4), gy = M.surfaceAt(213, -72);
          M.place(ctx.hero, c.vehiclePose, 0);
          M.animateVehicle(ctx.hero, ctx.time, 0);
          M.placeGround(ctx.clerk.group, 212.4, -71.2, 1.2, 0);
          ctx.clerk.setMoving(false); ctx.clerk.update(dt);
          ctx.sackA.position.set(214.0, gy + 0.04, -71.2);
          ctx.sackA.rotation.y = 0.2 + p * 0.3;
          ctx.sackB.position.set(214.6, gy + 0.04, -72.0);
          ctx.sackB.rotation.y = -0.4 + p * 0.25;
          ctx.sackC.position.set(214.1, gy + 0.04, -72.8);
          ctx.sackC.rotation.y = 0.7 - p * 0.2;
          ctx.pickupBeacon.rotation.y = ctx.time * 0.5;
          ctx.beacons.forEach(function (b, i) { b.rotation.y = ctx.time * (0.3 + i * 0.08); });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4), gy = M.surfaceAt(210, -72);
          return M.orbit({ x: 209, y: gy + 2.1, z: -72 }, M.lerp(22, 13, p),
            M.lerp(-0.95, 0.08, p), M.lerp(11, 5.6, p), 1.35, M.lerp(57, 48, p));
        }
      },
      {
        id: 'loadTruckBulk', start: 4.4, end: 9.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.clerk.group.visible = true;
          ctx.buyerA.group.visible = false; ctx.buyerB.group.visible = false;
          ctx.sackA.visible = true; ctx.sackB.visible = true; ctx.sackC.visible = true;
          ctx.vial.visible = true;
          ctx.pickupBeacon.visible = true;
          ctx.beacons.forEach(function (b) { b.visible = false; });
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 5.0);
          const gy = M.surfaceAt(c.vehiclePose.x, c.vehiclePose.z);
          M.place(ctx.hero, c.vehiclePose, 0);
          M.animateVehicle(ctx.hero, ctx.time, 0);
          const endX = c.vehiclePose.x + 2.1;
          const endZ = c.vehiclePose.z;
          M.placeGround(ctx.clerk.group, M.lerp(212.4, 215.4, Math.min(1, p * 1.25)),
            M.lerp(-71.2, -72.0, p), 1.4, 0);
          ctx.clerk.setMoving(p < 0.76); ctx.clerk.update(dt);
          const qA = M.smooth(M.clamp((p - 0.12) / 0.44, 0, 1));
          const qB = M.smooth(M.clamp((p - 0.32) / 0.44, 0, 1));
          const qC = M.smooth(M.clamp((p - 0.52) / 0.44, 0, 1));
          ctx.sackA.position.set(M.lerp(214.0, endX, qA), gy + 0.04 + qA * 1.15 + Math.sin(qA * Math.PI) * 0.5, M.lerp(-71.2, endZ - 0.4, qA));
          ctx.sackB.position.set(M.lerp(214.6, endX + 0.2, qB), gy + 0.04 + qB * 1.18 + Math.sin(qB * Math.PI) * 0.5, M.lerp(-72.0, endZ, qB));
          ctx.sackC.position.set(M.lerp(214.1, endX - 0.15, qC), gy + 0.04 + qC * 1.12 + Math.sin(qC * Math.PI) * 0.48, M.lerp(-72.8, endZ + 0.42, qC));
          ctx.sackA.rotation.y = qA * 0.7; ctx.sackB.rotation.y = -0.3 + qB * 0.5; ctx.sackC.rotation.y = 0.5 + qC * 0.6;
          const vp = M.smooth(M.clamp((p - 0.2) / 0.5, 0, 1));
          const vx = M.lerp(213.4, endX - 0.8, vp);
          const vz = M.lerp(-70.9, endZ + 0.65, vp);
          ctx.vial.position.set(vx, M.surfaceAt(vx, vz) + 1.0 + Math.sin(vp * Math.PI) * 0.32, vz);
          ctx.vial.rotation.z = Math.sin(t * 3.1) * 0.16;
        },
        camera: function (t, shot, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 5.0), gy = M.surfaceAt(c.vehiclePose.x, c.vehiclePose.z);
          return M.cam(
            c.vehiclePose.x + M.lerp(6.8, 9.6, p), gy + M.lerp(3.3, 2.5, p), c.vehiclePose.z + M.lerp(-8.2, -5.2, p),
            c.vehiclePose.x - 1.2, gy + 1.35, c.vehiclePose.z, M.lerp(52, 43, p), M.lerp(-0.02, 0.03, p)
          );
        }
      },
      {
        id: 'wholesaleHandoff', start: 9.4, end: 13.9,
        enter: function (ctx) {
          K.hidePed(ctx);
          const stop = ctx.cfg.stops[1];
          ctx.hero.group.visible = true;
          M.placeGround(ctx.hero, stop.x + 3.0, stop.z + 2.2, -2.3, 0);
          ctx.clerk.group.visible = false;
          ctx.buyerA.group.visible = true; ctx.buyerB.group.visible = false;
          ctx.sackA.visible = true; ctx.sackB.visible = false; ctx.sackC.visible = false;
          ctx.vial.visible = true;
          ctx.pickupBeacon.visible = false;
          ctx.beacons.forEach(function (b, i) { b.visible = i === 1; });
        },
        update: function (t, dt, ctx) {
          const stop = ctx.cfg.stops[1], p = M.smooth(t / 4.5);
          M.animateVehicle(ctx.hero, ctx.time, 0);
          const bx = stop.x - 2.1, bz = stop.z + 0.9;
          M.placeGround(ctx.buyerA.group, bx, bz, 0.6, 0);
          ctx.buyerA.setMoving(false); ctx.buyerA.update(dt);
          const q = M.smooth(M.clamp(p / 0.58, 0, 1));
          const px = M.lerp(stop.x + 1.2, bx + 0.42, q);
          const pz = M.lerp(stop.z + 2.0, bz + 0.28, q);
          ctx.sackA.position.set(px, M.surfaceAt(px, pz) + 0.88 + Math.sin(q * Math.PI) * 0.42, pz);
          ctx.sackA.rotation.y = 0.35 + q * 0.8;
          const vq = M.smooth(M.clamp((p - 0.42) / 0.45, 0, 1));
          const vx = M.lerp(stop.x + 0.7, bx + 0.1, vq);
          const vz = M.lerp(stop.z + 1.4, bz - 0.38, vq);
          ctx.vial.position.set(vx, M.surfaceAt(vx, vz) + 1.12 + vq * 1.04 + Math.sin(vq * Math.PI) * 0.22, vz);
          ctx.vial.rotation.z = Math.sin(t * 3.2) * 0.16;
          ctx.beacons[1].rotation.y = ctx.time * 0.45;
        },
        camera: function (t, shot, ctx) {
          const stop = ctx.cfg.stops[1], p = M.smooth(t / 4.5), gy = M.surfaceAt(stop.x, stop.z);
          return M.orbit({ x: stop.x - 0.8, y: gy + 1.35, z: stop.z + 0.9 },
            M.lerp(13.5, 7.4, p), M.lerp(-1.0, -1.45, p), M.lerp(5.6, 3.0, p), 1.1, M.lerp(54, 44, p));
        }
      },
      {
        id: 'motelHandoff', start: 13.9, end: 18.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          const stop = ctx.cfg.stops[2];
          ctx.hero.group.visible = true;
          M.placeGround(ctx.hero, stop.x + 3.2, stop.z + 2.0, -2.4, 0);
          ctx.clerk.group.visible = false;
          ctx.buyerA.group.visible = false; ctx.buyerB.group.visible = true;
          ctx.sackA.visible = false; ctx.sackB.visible = true; ctx.sackC.visible = false;
          ctx.vial.visible = true;
          ctx.pickupBeacon.visible = false;
          ctx.beacons.forEach(function (b, i) { b.visible = i === 2; });
        },
        update: function (t, dt, ctx) {
          const stop = ctx.cfg.stops[2], p = M.smooth(t / 4.3);
          M.animateVehicle(ctx.hero, ctx.time, 0);
          const bx = stop.x - 2.2, bz = stop.z + 0.8;
          M.placeGround(ctx.buyerB.group, bx, bz, 0.65, 0);
          ctx.buyerB.setMoving(false); ctx.buyerB.update(dt);
          const q = M.smooth(M.clamp(p / 0.58, 0, 1));
          const px = M.lerp(stop.x + 1.3, bx + 0.45, q);
          const pz = M.lerp(stop.z + 1.9, bz + 0.3, q);
          ctx.sackB.position.set(px, M.surfaceAt(px, pz) + 0.84 + Math.sin(q * Math.PI) * 0.4, pz);
          ctx.sackB.rotation.y = -0.25 + q * 0.7;
          const vq = M.smooth(M.clamp((p - 0.44) / 0.44, 0, 1));
          const vx = M.lerp(stop.x + 0.7, bx + 0.1, vq);
          const vz = M.lerp(stop.z + 1.4, bz - 0.36, vq);
          ctx.vial.position.set(vx, M.surfaceAt(vx, vz) + 1.12 + vq * 1.04 + Math.sin(vq * Math.PI) * 0.22, vz);
          ctx.vial.rotation.z = Math.sin(t * 3.4 + 1) * 0.16;
          ctx.beacons[2].rotation.y = ctx.time * 0.45;
        },
        camera: function (t, shot, ctx) {
          const stop = ctx.cfg.stops[2], p = M.smooth(t / 4.3), gy = M.surfaceAt(stop.x, stop.z);
          return M.orbit({ x: stop.x - 0.9, y: gy + 1.35, z: stop.z + 0.9 },
            M.lerp(13.0, 7.2, p), M.lerp(-0.9, -1.4, p), M.lerp(5.4, 2.9, p), 1.1, M.lerp(54, 44, p));
        }
      },
      {
        id: 'wholesaleRun', start: 18.2, end: 19.9,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          ctx.clerk.group.visible = false; ctx.buyerA.group.visible = false; ctx.buyerB.group.visible = false;
          ctx.sackA.visible = false; ctx.sackB.visible = false; ctx.sackC.visible = false; ctx.vial.visible = false;
          ctx.pickupBeacon.visible = false;
          ctx.beacons.forEach(function (b) { b.visible = false; });
          ctx.driver.reset(0);
        },
        update: function (t, dt, ctx) {
          const pose = ctx.driver.update(dt, 15.0);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.6) * 0.03 });
          M.animateVehicle(ctx.hero, ctx.time, 15);
        },
        camera: function (t, shot, ctx) {
          return M.tracking(ctx.hero, 12, 4.8, 3.4, 10, 57);
        }
      },
      {
        id: 'gameplayStart', start: 19.9, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.clerk.group.visible = false; ctx.buyerA.group.visible = false; ctx.buyerB.group.visible = false;
          ctx.sackA.visible = false; ctx.sackB.visible = false; ctx.sackC.visible = false; ctx.vial.visible = false;
          ctx.pickupBeacon.visible = false;
          ctx.beacons.forEach(function (b) { b.visible = false; });
          ctx.hero.group.visible = true;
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
      { start: 0.6, end: 4.0, kicker: 'PINE MARKET · WHOLESALE', title: 'TAINTED WEED SACKS', sub: 'BULK MAQ-25 WEED · FOUR COASTAL DROPS' },
      { start: 20.1, end: 22.7, kicker: 'WHOLESALE MODE', title: 'TAINTED WEED WHOLESALE', sub: 'LOAD THE TRUCK · HIT ALL FOUR BUYERS' }
    ],
    captions: [
      { start: 0.8, end: 4.0, speaker: 'Pine Market Clerk', text: 'These are the wholesale sacks — every leaf laced with MAQ-25.' },
      { start: 4.9, end: 9.0, speaker: 'Dispensary Grower', text: 'Three sacks in the truck bed. Four businesses waiting to move them.' },
      { start: 9.9, end: 13.5, speaker: 'Massage Buyer', text: 'The clients will not know what hit them. One hit and they are ours.' },
      { start: 14.4, end: 17.8, speaker: 'Motel Buyer', text: 'Bulk tainted weed, straight from Pine Market. Keep the truck quiet.' },
      { start: 20.1, end: 22.8, speaker: 'Dispatch', text: 'You are in the delivery truck outside the dispensary. Load up and follow the yellow cones.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
