/* Paint It Red - rival cartel forces seize the park, then dig in at the mansion gate. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'cx01-paint-it-red';
  const DURATION = 20.0;

  function makeKart(parent, color, name) {
    const g = new THREE.Group();
    M.box(g, 1.35, 0.3, 2.5, color, 0, 0.48, 0);
    M.box(g, 1.05, 0.2, 1.25, 0xf2ede0, 0, 0.66, 0.5);
    M.box(g, 0.95, 0.35, 0.55, color, 0, 0.78, 0.95);
    [[-0.82, 1.0], [0.82, 1.0], [-0.86, -1.0], [0.86, -1.0]].forEach(function (w) {
      const wh = M.cylinder(g, 0.32, 0.32, 0.26, 0x1b1d1f, w[0], 0.34, w[1], 8);
      wh.rotation.z = Math.PI / 2;
    });
    return M.adopt(parent, g, name || 'PaintItRedKart');
  }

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
      const stage = ctx.stage = M.stage(api, 'PaintItRedBriefing');
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'PaintItRedCoupe');
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.karts = [0x2f8fb3, 0xd7a72e, 0x5a9d5e, 0xc95a48].map(function (col, i) {
        const k = makeKart(stage, col, 'PaintItRedRivalKart' + i);
        const track = CC.AmusementParkPSX && CC.AmusementParkPSX.state.track;
        const u = 0.10 + i * 0.21;
        const p = track ? track.curve.getPointAt(u) : { x: -260 + i * 8, z: -220 };
        M.placeGround(k, p.x, p.z, i * 1.4, 0.14);
        return k;
      });
      ctx.gateDefs = [0, 1, 2, 3].map(function (i) {
        const a = M.redneck(stage, 'PaintItRedGateDefender' + i, { clip: 'Idle' });
        const w = mansionPoint([-8, 7, -4, 5][i], [62, 62, 67, 67][i]);
        M.placeGround(a.group, w.x, w.z, 1.35, 0);
        return a;
      });
      ctx.parkRoute = M.roadRoute([[-160, -250], [-212, -250]]);
      ctx.parkDriver = M.routeDriver(ctx.parkRoute, { lane: 'auto' });
      ctx.parkDriver.reset(0);
      ctx.mansionRoute = M.roadRoute([[736, -47], [660, -63], [617.5, -74]]);
      ctx.mansionDriver = M.routeDriver(ctx.mansionRoute, { lane: 'auto' });
      ctx.mansionDriver.reset(0);
      ctx.gateCar = M.vehicle(stage, 'muscleCar', 0x2a2f38, 'PaintItRedMansionCar');
      M.finish(stage);
    },
    shots: [
      {
        id: 'parkOverrun', start: 0, end: 4.3,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = false;
          ctx.gateCar.group.visible = false;
          ctx.gateDefs.forEach(function (g) { g.group.visible = false; });
          ctx.karts.forEach(function (k) { k.visible = true; });
        },
        update: function (t, dt, ctx) {
          ctx.karts.forEach(function (k, i) {
            k.position.y += 0;
            k.rotation.y = Math.sin(ctx.time * 0.9 + i) * 0.1;
          });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.3);
          const gy = M.surfaceAt(-262, -225);
          return M.cam(M.lerp(-274, -255, p), gy + M.lerp(13, 7.5, p), M.lerp(-198, -210, p),
            -258, gy + 1.0, -226, M.lerp(56, 48, p));
        }
      },
      {
        id: 'parkClear', start: 4.3, end: 8.6,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.karts.forEach(function (k) { k.visible = false; });
          ctx.hero.group.visible = true;
          ctx.gateDefs.forEach(function (g) { g.group.visible = false; });
          ctx.gateCar.group.visible = false;
          ctx.parkDriver.reset(0);
        },
        update: function (t, dt, ctx) {
          const pose = ctx.parkDriver.update(dt, 12);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.4) * 0.03 });
          M.animateVehicle(ctx.hero, ctx.time, 12);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.3);
          return M.tracking(ctx.hero, M.lerp(12, 8.2, p), M.lerp(3.8, 2.5, p), M.lerp(-3.4, 3.0, p), 10, M.lerp(56, 47, p));
        }
      },
      {
        id: 'roadPush', start: 8.6, end: 13.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = false;
          ctx.karts.forEach(function (k) { k.visible = false; });
          ctx.gateCar.group.visible = true;
          ctx.gateDefs.forEach(function (g) { g.group.visible = false; });
          ctx.mansionDriver.reset(0);
        },
        update: function (t, dt, ctx) {
          const pose = ctx.mansionDriver.update(dt, 16);
          M.place(ctx.gateCar, pose, ctx.time, { tiltRoll: Math.sin(t * 2.8) * 0.03 });
          M.animateVehicle(ctx.gateCar, ctx.time, 16);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4);
          const car = ctx.gateCar._scenePose || { x: 660, z: -63 };
          return M.cam(car.x + M.lerp(12, 7, p), M.surfaceAt(car.x, car.z) + M.lerp(4.2, 2.7, p), car.z + M.lerp(-11, -7, p),
            car.x - 6, M.surfaceAt(car.x, car.z) + 1.4, car.z, M.lerp(55, 47, p));
        }
      },
      {
        id: 'mansionGate', start: 13.0, end: 16.6,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.gateCar.group.visible = false;
          ctx.gateDefs.forEach(function (g) { g.group.visible = true; });
          ctx.gateDefs[0].group.rotation.y = Math.PI;
          ctx.gateDefs[1].group.rotation.y = Math.PI;
        },
        update: function (t, dt, ctx) {
          const p = M.smooth(t / 3.6);
          ctx.gateDefs.forEach(function (g, i) {
            g.update(dt);
            const lx = [-8, 7, -4, 5][i] + Math.sin(t * 0.9 + i) * 0.7 * p;
            const lz = [62, 62, 67, 67][i];
            const w = mansionPoint(lx, lz);
            M.placeGround(g.group, w.x, w.z, 1.2 + i * 0.3, 0);
          });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 3.6);
          const w = mansionPoint(0, 61);
          const gy = M.surfaceAt(w.x, w.z);
          return M.cam(w.x + M.lerp(17, 11, p), gy + M.lerp(5.6, 3.8, p), w.z + M.lerp(10, 6, p),
            w.x, gy + 1.5, w.z, M.lerp(54, 46, p));
        }
      },
      {
        id: 'gameplayStart', start: 16.6, end: DURATION,
        enter: function (ctx) {
          ctx.karts.forEach(function (k) { k.visible = true; });
          ctx.gateDefs.forEach(function (g) { g.group.visible = false; });
          ctx.gateCar.group.visible = false;
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
        },
        update: function (t, dt, ctx) {
          const s = ctx.cfg.startPed;
          K.posePed(ctx.ped, s.x, s.z, s.h, 0, dt);
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.animateVehicle(ctx.hero, 0, 0);
        },
        camera: function (t, shot, ctx) {
          return M.pedCamera(ctx.ped, t, shot.end - shot.start);
        }
      }
    ],
    titleCards: [
      { start: 0.5, end: 4.1, kicker: 'HARBOR AMUSEMENT PARK', title: 'PAINT IT RED', sub: 'RIVAL CARTEL SEIZES THE PARK' },
      { start: 16.7, end: 19.6, kicker: 'PARK TO MANSION', title: 'PAINT IT RED', sub: 'CLEAR THE PARK · BREAK THE GATE' }
    ],
    captions: [
      { start: 0.7, end: 3.8, speaker: 'Cartel Dispatch', text: 'Rival cartel crews have seized the amusement park as a staging ground.' },
      { start: 4.6, end: 8.0, speaker: 'Cartel Dispatch', text: 'Clear the go-kart circuit and secure the coaster platform before they dig in.' },
      { start: 8.8, end: 12.3, speaker: 'Cartel Dispatch', text: 'Then push the connecting road straight to our mansion gate.' },
      { start: 13.3, end: 16.0, speaker: 'Gate Defender', text: 'The gate is sealed. Nobody gets inside the White House.' },
      { start: 16.8, end: 19.4, speaker: 'Dispatch', text: 'Clear every ride, break the gate defense, and secure the entrance.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
