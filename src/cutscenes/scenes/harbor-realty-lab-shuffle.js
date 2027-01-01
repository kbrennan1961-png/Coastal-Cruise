/* MAQ-25: Harbor Realty Lab Shuffle - mobile lab leaving one empty for-sale house for another. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'maq25-lab-shuffle';
  const DURATION = 20.5;

  function makeLabCrate(parent, name, glow) {
    const g = new THREE.Group();
    M.box(g, 0.72, 0.54, 0.58, 0x4c555b, 0, 0.27, 0);
    M.box(g, 0.76, 0.08, 0.62, 0x2b3136, 0, 0.58, 0);
    M.box(g, 0.08, 0.42, 0.06, 0x1e2429, -0.36, 0.3, 0);
    M.box(g, 0.08, 0.42, 0.06, 0x1e2429, 0.36, 0.3, 0);
    M.box(g, 0.34, 0.08, 0.06, glow || 0x55f5ff, 0, 0.36, 0.31);
    M.box(g, 0.16, 0.14, 0.05, 0x9adfff, -0.18, 0.22, 0.31);
    const halo = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.7, 0.7),
      new THREE.MeshBasicMaterial({ color: glow || 0x55f5ff, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    halo.position.y = 0.3;
    g.add(halo);
    return M.adopt(parent, g, name || 'MAQ25LabCrate');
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
      const stage = ctx.stage = M.stage(api, 'HarborRealtyLabShuffleBriefing');
      ctx.route = M.roadRoute([
        [c.vehiclePose.x, c.vehiclePose.z],
        [-87.3, -42.9],
        [-99.8, -205.4],
        [-45.6, -158.1]
      ]);
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'HarborRealtyMovingTruck');
      M.place(ctx.hero, c.vehiclePose, 0);
      // Front yard south of the house, well clear of the fenced backyard pool.
      ctx.houseSpot = { x: -45.6, z: -166.0 };
      ctx.crates = [
        makeLabCrate(stage, 'LabCrateA', 0x55f5ff),
        makeLabCrate(stage, 'LabCrateB', 0x7a8cff),
        makeLabCrate(stage, 'LabCrateC', 0x55f5ff)
      ];
      ctx.crates.forEach(function (crate, i) {
        M.placeGround(crate, ctx.houseSpot.x + 0.9 + i * 0.9, ctx.houseSpot.z + 0.5 + (i % 2) * 0.7, i * 0.4, 0);
      });
      ctx.redneck = M.redneck(stage, 'HarborRealtyRedneckMover', { clip: 'Idle' });
      M.placeGround(ctx.redneck.group, ctx.houseSpot.x + 0.2, ctx.houseSpot.z + 0.6, 0.7, 0);
      ctx.beacon = M.beacon(stage, ctx.houseSpot.x, ctx.houseSpot.z, 0x55f5ff, 2.8, false);
      // A simple Harbor Realty FOR SALE board for the front porch.
      const board = new THREE.Group();
      M.box(board, 0.1, 2.4, 0.1, 0x30363a, -0.35, 1.2, 0);
      M.box(board, 0.1, 2.4, 0.1, 0x30363a, 0.35, 1.2, 0);
      M.box(board, 1.5, 1.9, 0.12, 0x1c2125, 0, 1.45, 0.04);
      M.box(board, 0.08, 0.24, 0.03, 0xe0b04a, 0, 1.95, 0.11);
      M.box(board, 0.86, 0.08, 0.03, 0xe0b04a, 0, 1.64, 0.11);
      M.box(board, 0.72, 0.08, 0.03, 0xe0b04a, 0, 1.42, 0.11);
      M.adopt(stage, board, 'HarborRealtyForSaleBoard');
      M.placeGround(board, ctx.houseSpot.x - 2.7, ctx.houseSpot.z + 0.3, 0.45, 0);
      ctx.driver = M.routeDriver(ctx.route, { lane: 'auto' });
      ctx.driver.reset(0);
      M.finish(stage);
    },
    shots: [
      {
        id: 'realtyOffice', start: 0, end: 4.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.crates.forEach(function (c) { c.visible = false; });
          ctx.redneck.group.visible = false; ctx.beacon.visible = false;
        },
        update: function (t, dt, ctx) {
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2), c = ctx.cfg;
          const gy = M.surfaceAt(c.vehiclePose.x, c.vehiclePose.z);
          return M.cam(
            M.lerp(c.vehiclePose.x - 11, c.vehiclePose.x - 5.4, p), gy + M.lerp(6.5, 3.2, p), M.lerp(c.vehiclePose.z + 10, c.vehiclePose.z + 6.4, p),
            c.vehiclePose.x - 1, gy + 1.5, c.vehiclePose.z - 2, M.lerp(52, 43, p), 0
          );
        }
      },
      {
        id: 'houseLab', start: 4.2, end: 8.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          // The moving truck stops in the front yard before the fenced pool
          // and house; it never enters or crosses the fence.
          M.placeGround(ctx.hero, ctx.houseSpot.x, ctx.houseSpot.z - 3.4, 0, 0);
          ctx.crates.forEach(function (c) { c.visible = true; });
          ctx.redneck.group.visible = true; ctx.beacon.visible = true;
          ctx.crates[0].position.set(ctx.houseSpot.x + 0.9, M.surfaceAt(ctx.houseSpot.x + 0.9, ctx.houseSpot.z + 0.5) + 0.02, ctx.houseSpot.z + 0.5);
          ctx.crates[1].position.set(ctx.houseSpot.x + 1.8, M.surfaceAt(ctx.houseSpot.x + 1.8, ctx.houseSpot.z + 1.2) + 0.02, ctx.houseSpot.z + 1.2);
          ctx.crates[2].position.set(ctx.houseSpot.x + 2.7, M.surfaceAt(ctx.houseSpot.x + 2.7, ctx.houseSpot.z + 0.5) + 0.02, ctx.houseSpot.z + 0.5);
        },
        update: function (t, dt, ctx) {
          const p = M.smooth(t / 4.2), s = ctx.houseSpot;
          ctx.beacon.rotation.y = ctx.time * 0.8;
          const gy = M.surfaceAt(s.x, s.z);
          const rx = s.x + 0.2 + Math.sin(p * 3) * 0.25;
          M.placeGround(ctx.redneck.group, rx, s.z + 0.6, Math.PI, 0);
          ctx.redneck.setMoving(false);
          ctx.redneck.update(dt);
          ctx.crates[0].rotation.y = 0.2 + Math.sin(t * 2) * 0.04;
          ctx.crates[1].rotation.y = 0.55;
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2), s = ctx.houseSpot;
          const gy = M.surfaceAt(s.x, s.z);
          return M.orbit({ x: s.x + 1.8, y: gy + 1.2, z: s.z + 0.8 }, M.lerp(15, 9, p), M.lerp(0.45, 1.15, p), M.lerp(5.8, 3.0, p), 1.1, M.lerp(52, 44, p));
        }
      },
      {
        id: 'loadTruck', start: 8.4, end: 12.8,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.placeGround(ctx.hero, ctx.houseSpot.x, ctx.houseSpot.z - 3.4, 0, 0);
          ctx.crates.forEach(function (c) { c.visible = true; });
          ctx.redneck.group.visible = true; ctx.beacon.visible = false;
        },
        update: function (t, dt, ctx) {
          const p = M.smooth(t / 4.4), s = ctx.houseSpot;
          const gy = M.surfaceAt(s.x, s.z);
          // Each crate lifts off the front yard and slides into the truck bed.
          ctx.crates.forEach(function (crate, i) {
            const q = M.smooth(M.clamp((p - i * 0.18) / 0.55, 0, 1));
            const sx = s.x + 0.9 + i * 0.9, sz = s.z + 0.5 + (i % 2) * 0.7;
            const ex = s.x + 0.9, ez = s.z - 2.6;
            const x = M.lerp(sx, ex, q), z = M.lerp(sz, ez, q);
            const lift = q > 0 ? Math.sin(q * Math.PI) * 0.9 : 0;
            crate.position.set(x, gy + 0.05 + q * 0.65 + lift, z);
            crate.rotation.y = q * 1.2 + i * 0.3;
          });
          const rx = M.lerp(s.x + 0.2, s.x + 2.4, p);
          const rz = M.lerp(s.z + 0.6, s.z - 1.4, p);
          M.placeGround(ctx.redneck.group, rx, rz, Math.atan2(s.x + 0.9 - rx, s.z - 2.6 - rz), 0);
          ctx.redneck.setMoving(p < 0.92);
          ctx.redneck.update(dt);
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4), s = ctx.houseSpot;
          const gy = M.surfaceAt(s.x, s.z);
          return M.cam(
            M.lerp(s.x - 2.6, s.x - 0.6, p), gy + M.lerp(2.4, 3.1, p), M.lerp(s.z - 8.4, s.z - 5.0, p),
            s.x + 0.9, gy + 1.15, s.z - 1.6, M.lerp(48, 40, p), M.lerp(-0.02, 0.03, p)
          );
        }
      },
      {
        id: 'newAddressRun', start: 12.8, end: 16.9,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.crates.forEach(function (c) { c.visible = false; });
          ctx.redneck.group.visible = false; ctx.beacon.visible = false;
          ctx.hero.group.visible = true;
          ctx.driver.reset(0);
        },
        update: function (t, dt, ctx) {
          const pose = ctx.driver.update(dt, 17);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.6) * 0.03 });
          M.animateVehicle(ctx.hero, ctx.time, 17);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.1);
          return M.tracking(ctx.hero, M.lerp(12.5, 8.2, p), M.lerp(3.6, 2.2, p), M.lerp(-3.4, 2.6, p), 10, M.lerp(57, 46, p));
        }
      },
      {
        id: 'gameplayStart', start: 16.9, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.crates.forEach(function (c) { c.visible = false; });
          ctx.redneck.group.visible = false; ctx.beacon.visible = false;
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
      { start: 0.6, end: 4.0, kicker: 'HARBOR REALTY · FOR SALE', title: 'LAB SHUFFLE', sub: 'CARTEL DEL SOL · EMPTY HOUSE · MOBILE MAQ-25 LAB' },
      { start: 17.1, end: 20.2, kicker: 'COURIER MODE', title: 'HARBOR REALTY LAB SHUFFLE', sub: 'MOVE THE LAB · NEVER THE SAME HOUSE TWICE' }
    ],
    captions: [
      { start: 0.8, end: 3.9, speaker: 'Harbor Realty', text: 'Empty houses for sale. No questions, cash only.' },
      { start: 4.9, end: 8.0, speaker: 'Lab Chemist', text: 'The Cartel del Sol MAQ-25 lab never stays in the same house twice.' },
      { start: 8.9, end: 12.4, speaker: 'Mover', text: 'Crates are clean. The next for-sale address is already waiting.' },
      { start: 13.4, end: 16.5, speaker: 'Dispatch', text: 'Follow the roads, obey the lights and keep the courier truck invisible.' },
      { start: 17.2, end: 20.2, speaker: 'Dispatch', text: 'You are in the moving truck. Grab the lab and run it to the new house.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
