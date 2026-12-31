/* Fireworks Fiasco - stolen mortar cart runs the park gauntlet under police pressure. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'ap03-fireworks-fiasco';
  const DURATION = 18.5;

  function makeMortarRack(parent) {
    const g = new THREE.Group();
    M.box(g, 3.0, 0.25, 2.2, 0x4c3728, 0, 0.13, 0);
    for (let i = 0; i < 3; i++) {
      M.cylinder(g, 0.18, 0.22, 1.5, 0x2d3236, -0.85 + i * 0.85, 1.02, 0, 7);
    }
    M.box(g, 0.24, 1.2, 1.4, 0xc73d36, 1.55, 0.75, 0);
    return M.adopt(parent, g, 'CutsceneMortarRack');
  }
  function makeBurst(parent, color) {
    const g = new THREE.Group();
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2;
      const m = M.box(g, 0.28, 0.28, 0.28, color, Math.cos(a) * 2.2, Math.sin(a * 1.8) * 1.4, Math.sin(a) * 2.2);
      m.material = new THREE.MeshBasicMaterial({ color: color });
    }
    return M.adopt(parent, g, 'CutsceneFireworkBurst');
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
      const stage = ctx.stage = M.stage(api, 'FireworksFiascoBriefing');
      ctx.cart = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'FireworksMortarCart');
      ctx.police = M.vehicle(stage, 'car', 0xf1f3f0, 'FireworksPoliceCruiser', 'police');
      ctx.rack = makeMortarRack(stage);
      ctx.burstA = makeBurst(stage, 0xffb347);
      ctx.burstB = makeBurst(stage, 0x6ad8ff);
      ctx.loader = M.redneck(stage, 'FireworksLoader', { clip: 'Idle' });
      ctx.route = M.roadRoute([[-150, -250], [-206, -250]]);
      ctx.driver = M.routeDriver(ctx.route, { lane: 'auto' });
      ctx.driver.reset(0);
      M.place(ctx.cart, c.vehiclePose, 0);
      M.placeGround(ctx.rack, c.vehiclePose.x, c.vehiclePose.z + 1.4, 0, 0.02);
      M.finish(stage);
    },
    shots: [
      {
        id: 'rackReveal', start: 0, end: 4.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.police.group.visible = false;
          ctx.burstA.visible = true; ctx.burstB.visible = true;
          M.place(ctx.cart, ctx.cfg.vehiclePose, 0);
          M.placeGround(ctx.rack, ctx.cfg.vehiclePose.x, ctx.cfg.vehiclePose.z + 1.4, 0, 0.02);
          M.placeGround(ctx.loader.group, ctx.cfg.vehiclePose.x + 1.9, ctx.cfg.vehiclePose.z + 1.8, -1.2, 0);
        },
        update: function (t, dt, ctx) {
          M.place(ctx.cart, ctx.cfg.vehiclePose, 0);
          ctx.loader.update(dt);
          const p = 0.5 + 0.5 * Math.sin(t * 2.2);
          ctx.burstA.position.set(-302.4, 12.5 + p * 2.5, -246.4);
          ctx.burstA.scale.setScalar(0.7 + p * 0.45);
          ctx.burstA.rotation.y = t * 0.8;
          ctx.burstB.position.set(-297, 17 + p * 2, -243);
          ctx.burstB.scale.setScalar(0.55 + (1 - p) * 0.4);
          ctx.burstB.rotation.y = -t * 0.6;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2);
          const gy = M.surfaceAt(-300, -253);
          return M.cam(M.lerp(-291, -295, p), gy + M.lerp(5.5, 3.0, p), M.lerp(-260, -258, p),
            -301, gy + 2.2, -250, M.lerp(55, 46, p));
        }
      },
      {
        id: 'policeApproach', start: 4.2, end: 8.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.loader.group.visible = false;
          ctx.burstA.visible = false; ctx.burstB.visible = false;
          ctx.cart.group.visible = false;
          ctx.police.group.visible = true;
          ctx.driver.reset(0);
        },
        update: function (t, dt, ctx) {
          const pose = ctx.driver.update(dt, 12.5);
          M.place(ctx.police, pose, ctx.time, { tiltRoll: Math.sin(t * 3) * 0.04 });
          M.animateVehicle(ctx.police, ctx.time, 12);
          const mats = ctx.police.sirenMats;
          if (mats) {
            const ph = Math.sin(ctx.time * 15) > 0;
            if (mats.red) mats.red.emissiveIntensity = ph ? 3 : 0.2;
            if (mats.blue) mats.blue.emissiveIntensity = ph ? 0.2 : 3;
          }
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2);
          const car = ctx.police._scenePose || { x: -180, z: -250 };
          return M.cam(car.x - 9, M.surfaceAt(car.x, car.z) + 3.0, car.z - M.lerp(10, 7, p),
            car.x + 5, M.surfaceAt(car.x, car.z) + 1.4, car.z, M.lerp(54, 48, p));
        }
      },
      {
        id: 'gateExit', start: 8.4, end: 12.8,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.police.group.visible = false;
          ctx.cart.group.visible = true;
          ctx.burstA.visible = true; ctx.burstB.visible = false;
          M.place(ctx.cart, ctx.cfg.vehiclePose, 0);
        },
        update: function (t, dt, ctx) {
          const p = M.smooth(t / 4.4);
          const x = M.lerp(-298, -214, p);
          const z = M.lerp(-253, -250, p);
          M.placeGround(ctx.cart, x, z, M.lerp(Math.PI / 2, Math.PI / 2 + 0.06, p), 0);
          M.animateVehicle(ctx.cart, ctx.time, 12);
          ctx.burstA.position.set(x + 2.5, 11 + Math.sin(t * 3) * 2, z - 3);
          ctx.burstA.scale.setScalar(0.5 + 0.4 * Math.abs(Math.sin(t * 4)));
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4);
          const gy = M.surfaceAt(-240, -250);
          return M.cam(M.lerp(-230, -198, p), gy + M.lerp(7.0, 4.2, p), M.lerp(-238, -236, p),
            M.lerp(-255, -225, p), gy + 2.4, -250, M.lerp(56, 48, p));
        }
      },
      {
        id: 'gameplayStart', start: 12.8, end: DURATION,
        enter: function (ctx) {
          ctx.burstA.visible = false; ctx.burstB.visible = false;
          ctx.police.group.visible = false;
          ctx.cart.group.visible = true;
          ctx.rack.visible = true;
          ctx.loader.group.visible = true;
          M.place(ctx.cart, ctx.cfg.vehiclePose, 0);
          M.placeGround(ctx.rack, ctx.cfg.vehiclePose.x, ctx.cfg.vehiclePose.z + 1.4, 0, 0.02);
          M.placeGround(ctx.loader.group, ctx.cfg.vehiclePose.x + 1.9, ctx.cfg.vehiclePose.z + 1.8, -1.2, 0);
        },
        update: function (t, dt, ctx) {
          const s = ctx.cfg.startPed;
          K.posePed(ctx.ped, s.x, s.z, s.h, 0, dt);
          M.place(ctx.cart, ctx.cfg.vehiclePose, 0);
          ctx.loader.update(dt);
        },
        camera: function (t, shot, ctx) {
          return M.pedCamera(ctx.ped, t, shot.end - shot.start);
        }
      }
    ],
    titleCards: [
      { start: 0.5, end: 4.0, kicker: 'HARBOR AMUSEMENT PARK', title: 'FIREWORKS FIASCO', sub: 'STOLEN MORTAR CART RUN' },
      { start: 12.9, end: 16.6, kicker: 'FIREWORKS RACK', title: 'FIREWORKS FIASCO', sub: 'SLOW CART · ACCIDENTAL DETONATIONS' }
    ],
    captions: [
      { start: 0.7, end: 3.8, speaker: 'Park Pyro Tech', text: 'The fireworks rack is loaded and unstable. The police already have the park surrounded.' },
      { start: 4.6, end: 8.0, speaker: 'Police Dispatch', text: 'All units, the stolen mortar cart is moving. Contain the park exits.' },
      { start: 8.7, end: 12.2, speaker: 'Park Pyro Tech', text: 'Every accidental shell gives away our position — but it blinds the cruisers too.' },
      { start: 12.9, end: 16.8, speaker: 'Dispatch', text: 'Board the cart at the rack and drive it to the boardwalk drop-off intact.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
