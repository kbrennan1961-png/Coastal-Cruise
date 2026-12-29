/* Beakon Seafood Supply Run - dock handoff, truck loading and Pine Market drop. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'beakon-dispensary-supply';
  const DURATION = 22.5;

  function makeProductBundle(parent, x, y, z, name) {
    const g = new THREE.Group();
    M.box(g, 0.62, 0.2, 0.42, 0x2f7d4f, 0, 0.1, 0);
    M.box(g, 0.66, 0.05, 0.46, 0x1f5c38, 0, 0.22, 0);
    M.box(g, 0.16, 0.12, 0.16, 0xf2e6c4, 0, 0.26, 0);
    g.position.set(x, y, z);
    return M.adopt(parent, g, name || 'ProductBundle');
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
      const stage = ctx.stage = M.stage(api, 'BeakonSupplyBriefing');
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'BeakonSupplyPickup');
      M.place(ctx.hero, c.vehiclePose, 0);

      ctx.boat = M.model(stage, 'createSmallBoatMesh', [0x7a4038], 'BeakonSupplyTrawler');
      M.placeWater(ctx.boat, { x: -313.5, z: 250.5, h: Math.PI / 2 }, 0, 0.12);

      const isNight = CC.Weather ? (CC.Weather.night || 0) > 0.35 : false;
      function makeCrate(name, scale) {
        const crate = CC.createSeafoodCrate
          ? CC.createSeafoodCrate({ name: name })
          : M.model(stage, 'createCrateMesh', [], name);
        crate.name = name;
        if (scale && crate.scale) crate.scale.setScalar(scale);
        return M.adopt(stage, crate, name);
      }

      ctx.crateDockA = makeCrate('DockContrabandCrateA', 0.90);
      ctx.crateDockB = makeCrate('DockContrabandCrateB', 0.78);
      M.placeGround(ctx.crateDockA, -307, 252.2, 0.3, 0.02);
      M.placeGround(ctx.crateDockB, -306.4, 249.8, -0.4, 0.02);

      ctx.handoffCrate = makeCrate('DockHandoffCrate', 0.72);
      M.placeGround(ctx.handoffCrate, -307, 251, 0, 0.02);

      ctx.dispensaryCrate = makeCrate('PineMarketDropCrate', 0.84);
      M.placeGround(ctx.dispensaryCrate, 214.2, -72.3, 0.2, 0.04);
      ctx.dispensaryBundle = makeProductBundle(stage, 214.2, M.surfaceAt(214.2, -72.3) + 1.08, -72.3, 'PineMarketDropProduct');

      // Cargo sitting in the pickup bed for the loading shot and final frame.
      const bedX = c.vehiclePose.x;
      const bedZ = c.vehiclePose.z - 1.45;
      const bedScale = 0.72;
      const bedCrateH = 0.75 * bedScale;
      ctx.bedCrate = makeCrate('PickupBedContrabandCrate', bedScale);
      ctx.bedBundle = makeProductBundle(stage, 0, 0, 0, 'PickupBedProductBundle');
      const bedY = M.surfaceAt(bedX, bedZ) + 1.42;
      ctx.bedCrate.position.set(bedX, bedY, bedZ);
      ctx.bedBundle.position.set(bedX + 0.05, bedY + bedCrateH + 0.02, bedZ);

      ctx.loadCrate = makeCrate('TruckLoadCrate', bedScale);
      M.placeGround(ctx.loadCrate, -281.8, 177.6, 0.1, 0.03);

      // Loaded hand truck used to wheel the seafood contraband to the pickup.
      if (CC.createHandTruck) {
        ctx.handTruck = M.adopt(stage, CC.createHandTruck({
          loaded: true, tiltAngle: 0.42, crateScale: 0.62,
          name: 'BeakonLoadedHandTruck'
        }), 'BeakonLoadedHandTruck');
        ctx.handTruck.visible = false;
      } else {
        ctx.handTruck = null;
      }
      M.finish(stage);
    },
    shots: [
      {
        id: 'beakonDusk', start: 0, end: 4.3,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = false;
          ctx.boat.visible = true; ctx.crateDockA.visible = true; ctx.crateDockB.visible = true;
          ctx.handoffCrate.visible = false; ctx.dispensaryCrate.visible = false;
          ctx.dispensaryBundle.visible = false; ctx.bedCrate.visible = false; ctx.bedBundle.visible = false;
          ctx.loadCrate.visible = false;
          if (ctx.handTruck) ctx.handTruck.visible = false;
        },
        update: function (t, dt, ctx) {
          M.placeWater(ctx.boat, { x: -313.5, z: 250.5, h: Math.PI / 2 }, ctx.time, 0.12,
            Math.sin(ctx.time * 1.4) * 0.08, 0, Math.sin(ctx.time * 1.1) * 0.03);
          M.placeGround(ctx.crateDockA, -307, 252.2, 0.3, 0.02);
          M.placeGround(ctx.crateDockB, -306.4, 249.8, -0.4, 0.02);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.3);
          const gy = M.surfaceAt(-307, 250);
          return M.orbit({ x: -307, y: gy + 1.2, z: 250.5 }, M.lerp(34, 19, p),
            M.lerp(-1.25, -0.2, p), M.lerp(17, 8.5, p), 1.0, M.lerp(58, 49, p));
        }
      },
      {
        id: 'dockHandoff', start: 4.3, end: 9.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.ped.setVisible(true);
          ctx.hero.group.visible = false;
          ctx.boat.visible = true; ctx.crateDockA.visible = true; ctx.crateDockB.visible = true;
          ctx.handoffCrate.visible = true;
          ctx.dispensaryCrate.visible = false; ctx.dispensaryBundle.visible = false;
          ctx.bedCrate.visible = false; ctx.bedBundle.visible = false; ctx.loadCrate.visible = false;
          if (ctx.handTruck) ctx.handTruck.visible = false;
        },
        update: function (t, dt, ctx) {
          const p = M.smooth(t / 4.7);
          K.posePed(ctx.ped, -307.2, M.lerp(253.0, 249.4, p), Math.PI, p < 0.96 ? 1.7 : 0, dt);
          M.placeWater(ctx.boat, { x: -313.5, z: 250.5, h: Math.PI / 2 }, ctx.time, 0.12,
            Math.sin(ctx.time * 1.4) * 0.08);
          const cx = M.lerp(-307.6, -311.4, p);
          const cz = M.lerp(251.4, 250.4, p);
          const cy = M.surfaceAt(-307, 251) + 0.45 + Math.sin(p * Math.PI) * 1.5 + Math.max(0, p - 0.55) * 0.7;
          ctx.handoffCrate.position.set(cx, cy, cz);
          ctx.handoffCrate.rotation.y = p * 1.4;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.7);
          const gy = M.surfaceAt(-307, 250);
          return M.cam(M.lerp(-301.5, -302.5, p), gy + M.lerp(3.0, 2.3, p), M.lerp(256.5, 255.5, p),
            M.lerp(-307.5, -309.5, p), gy + 1.25, M.lerp(251.2, 250.4, p), M.lerp(48, 43, p));
        }
      },
      {
        id: 'loadTruck', start: 9.0, end: 13.8,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.ped.setVisible(true);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.boat.visible = false; ctx.crateDockA.visible = false; ctx.crateDockB.visible = false;
          ctx.handoffCrate.visible = false; ctx.dispensaryCrate.visible = false;
          ctx.dispensaryBundle.visible = false;
          if (ctx.handTruck) ctx.handTruck.visible = true;
          ctx.bedCrate.visible = false; ctx.bedBundle.visible = false; ctx.loadCrate.visible = false;
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg;
          M.place(ctx.hero, c.vehiclePose, 0);
          M.animateVehicle(ctx.hero, 0, 0);
          const rollEnd = 2.25;
          const truck = ctx.handTruck;
          const loadedCrate = truck && truck.userData && truck.userData.loadedCrate;
          if (t < rollEnd) {
            // Worker wheels the loaded seafood hand truck from the dock side
            // across the parking lot to the pickup's tailgate.
            const q = M.smooth(t / rollEnd);
            const hx = M.lerp(-278.6, -281.55, q);
            const hz = M.lerp(177.95, 177.35, q);
            const hy = M.surfaceAt(hx, hz) + 0.01;
            if (truck) {
              truck.visible = true;
              truck.position.set(hx, hy, hz);
              truck.rotation.y = -Math.PI / 2;
              if (loadedCrate) loadedCrate.visible = true;
            }
            K.posePed(ctx.ped, hx + 0.86, hz + 0.02, -Math.PI / 2, q < 0.96 ? 1.25 : 0, dt);
            ctx.loadCrate.visible = false;
            ctx.bedCrate.visible = false;
            ctx.bedBundle.visible = false;
          } else {
            const u = M.smooth((t - rollEnd) / Math.max(0.1, 4.8 - rollEnd));
            const hx = -281.55, hz = 177.35;
            const hy = M.surfaceAt(hx, hz) + 0.01;
            if (truck) {
              truck.visible = true;
              truck.position.set(hx, hy, hz);
              truck.rotation.y = -Math.PI / 2;
              if (loadedCrate) loadedCrate.visible = false;
            }
            K.posePed(ctx.ped, M.lerp(-280.65, -281.45, u),
              M.lerp(177.38, 178.15, u), -1.35, u < 0.84 ? 0.9 : 0, dt);
            const bedX = c.vehiclePose.x;
            const bedZ = c.vehiclePose.z - 1.45;
            const bedY = M.surfaceAt(bedX, bedZ) + 1.42;
            const startY = M.surfaceAt(hx, hz) + 0.15;
            const lx = M.lerp(hx, bedX, u);
            const lz = M.lerp(hz, bedZ, u);
            const ly = M.lerp(startY, bedY, u) + Math.sin(u * Math.PI) * 0.55;
            ctx.loadCrate.visible = u < 0.90;
            ctx.loadCrate.position.set(lx, ly, lz);
            ctx.loadCrate.rotation.y = u * 0.5;
            ctx.bedCrate.visible = u >= 0.84;
            ctx.bedBundle.visible = u >= 0.84;
          }
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.8), c = ctx.cfg;
          const gy = M.surfaceAt(c.vehiclePose.x, c.vehiclePose.z);
          return M.orbit({ x: c.vehiclePose.x + 0.4, y: gy + 1.25, z: c.vehiclePose.z - 1.1 },
            M.lerp(12.5, 8.2, p), M.lerp(-1.9, -0.55, p), M.lerp(7.5, 4.1, p), 1.0, M.lerp(55, 47, p));
        }
      },
      {
        id: 'dispensaryNeon', start: 13.8, end: 17.8,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = false; ctx.boat.visible = false;
          ctx.crateDockA.visible = false; ctx.crateDockB.visible = false; ctx.handoffCrate.visible = false;
          ctx.loadCrate.visible = false; ctx.bedCrate.visible = false; ctx.bedBundle.visible = false;
          if (ctx.handTruck) ctx.handTruck.visible = false;
          ctx.dispensaryCrate.visible = true; ctx.dispensaryBundle.visible = true;
        },
        update: function (t, dt, ctx) {
          M.placeGround(ctx.dispensaryCrate, 214.2, -72.3, 0.2, 0.04);
          ctx.dispensaryBundle.position.y = M.surfaceAt(214.2, -72.3) + 1.08 + Math.sin(ctx.time * 2.2) * 0.04;
          ctx.dispensaryBundle.rotation.y = ctx.time * 0.35;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.0);
          const gy = M.surfaceAt(210, -72);
          return M.orbit({ x: 208.5, y: gy + 2.0, z: -72 }, M.lerp(19, 12, p),
            M.lerp(-0.85, 0.25, p), M.lerp(9.5, 5.2, p), 1.35, M.lerp(56, 48, p));
        }
      },
      {
        id: 'gameplayStart', start: 17.8, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          ctx.boat.visible = false; ctx.crateDockA.visible = false; ctx.crateDockB.visible = false;
          ctx.handoffCrate.visible = false; ctx.dispensaryCrate.visible = false;
          ctx.dispensaryBundle.visible = false; ctx.loadCrate.visible = false;
          if (ctx.handTruck) ctx.handTruck.visible = false;
          ctx.bedCrate.visible = true; ctx.bedBundle.visible = true;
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
      { start: 0.7, end: 4.0, kicker: 'BEAKON SEAFOOD · AFTER HOURS', title: 'THE SUPPLY RUN', sub: 'DOCK TO PINE MARKET DISPENSARY' },
      { start: 17.9, end: 21.8, kicker: 'PINE MARKET IS WAITING', title: 'MOVE THE PRODUCT', sub: 'FOLLOW THE YELLOW DROP CONE' }
    ],
    captions: [
      { start: 0.8, end: 4.1, speaker: 'Beakon Deck Boss', text: 'Fresh catch on the dock, and a second crate that never hits the manifest.' },
      { start: 4.8, end: 8.6, speaker: 'Deck Boss', text: 'Hand the product packet across to the dock runner. Quietly.' },
      { start: 9.5, end: 13.4, speaker: 'Pine Market Dispatch', text: 'Load it in the pickup bed. The dispensary counter is already waiting.' },
      { start: 14.4, end: 17.4, speaker: 'Pine Market Dispatch', text: 'Pine Market Dispensary. Front curb, products moving before closing.' },
      { start: 18.2, end: 22.1, speaker: 'Deck Boss', text: 'You are behind the wheel. Keep the load steady and get it to the dispensary.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
