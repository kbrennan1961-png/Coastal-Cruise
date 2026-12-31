/* Lap of Shame - cartel go-kart demolition race at the Harbor Amusement Park. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'ap01-lap-of-shame';
  const DURATION = 18.0;

  function makeKart(parent, color, name) {
    const g = new THREE.Group();
    M.box(g, 1.35, 0.3, 2.5, color, 0, 0.48, 0);
    M.box(g, 1.05, 0.2, 1.25, 0xf2ede0, 0, 0.66, 0.5);
    M.box(g, 0.95, 0.35, 0.55, color, 0, 0.78, 0.95);
    M.box(g, 0.62, 0.18, 0.12, 0x1b1d1f, 0, 1.08, -0.55);
    M.box(g, 0.48, 0.5, 0.38, 0x2b3036, 0, 1.06, -0.16);
    [[-0.82, 1.0], [0.82, 1.0], [-0.86, -1.0], [0.86, -1.0]].forEach(function (w) {
      const wh = M.cylinder(g, 0.32, 0.32, 0.26, 0x1b1d1f, w[0], 0.34, w[1], 8);
      wh.rotation.z = Math.PI / 2;
    });
    return M.adopt(parent, g, name || 'CutsceneGoKart');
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
      const stage = ctx.stage = M.stage(api, 'LapOfShameBriefing');
      const pk = CC.AmusementParkPSX && CC.AmusementParkPSX.state.playerKart;
      const pitX = pk ? pk.pitX : -289.49, pitZ = pk ? pk.pitZ : -236.74;
      const pitH = pk ? pk.pitHeading : -0.534;
      ctx.pit = { x: pitX, z: pitZ, h: pitH };
      ctx.route = M.roadRoute([[-168, -250], [-205, -250]]);
      ctx.driver = M.routeDriver(ctx.route, { lane: 'auto' });
      ctx.arrivalCar = M.vehicle(stage, 'muscleCar', 0x1d242d, 'LapOfShameArrivalCar');
      ctx.playerKart = makeKart(stage, 0xe54c3e, 'LapOfShamePlayerKart');
      ctx.rivals = [0x2f8fb3, 0xd7a72e, 0x5a9d5e, 0xc95a48].map(function (col, i) {
        return makeKart(stage, col, 'LapOfShameRival' + i);
      });
      ctx.boss = M.nechaev(stage, 'LapOfShameSyndicateBoss', { clip: 'Idle' });
      ctx.driver.reset(0);
      M.finish(stage);
    },
    shots: [
      {
        id: 'parkArrival', start: 0, end: 4.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.playerKart.visible = false;
          ctx.rivals.forEach(function (k) { k.visible = false; });
          ctx.boss.group.visible = false;
          ctx.driver.reset(0);
        },
        update: function (t, dt, ctx) {
          const pose = ctx.driver.update(dt, 11.5);
          M.place(ctx.arrivalCar, pose, ctx.time, { tiltRoll: Math.sin(t * 2.4) * 0.03 });
          M.animateVehicle(ctx.arrivalCar, ctx.time, 11);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2);
          const car = ctx.arrivalCar._scenePose || { x: -190, z: -250 };
          return M.cam(
            M.lerp(-198, -188, p), M.surfaceAt(car.x, car.z) + M.lerp(7.5, 4.2, p), M.lerp(-228, -236, p),
            M.lerp(-208, -214, p), M.surfaceAt(-214, -250) + 4.4, -250, M.lerp(56, 48, p)
          );
        }
      },
      {
        id: 'pitBay', start: 4.2, end: 8.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.arrivalCar.group.visible = false;
          ctx.playerKart.visible = true;
          ctx.rivals.forEach(function (k) { k.visible = true; });
          ctx.boss.group.visible = true;
          M.placeGround(ctx.playerKart, ctx.pit.x, ctx.pit.z, ctx.pit.h, 0.14);
          M.placeGround(ctx.boss.group, ctx.pit.x + 2.4, ctx.pit.z + 1.8, -2.3, 0);
          const ru = [0.07, 0.30, 0.55, 0.80];
          ctx.rivals.forEach(function (k, i) {
            const p = CC.AmusementParkPSX && CC.AmusementParkPSX.state.track
              ? CC.AmusementParkPSX.state.track.curve.getPointAt(ru[i]) : { x: -270 + i * 8, z: -220 };
            M.placeGround(k, p.x, p.z, i * 1.4, 0.14);
          });
        },
        update: function (t, dt, ctx) {
          ctx.boss.update(dt);
          M.placeGround(ctx.playerKart, ctx.pit.x, ctx.pit.z, ctx.pit.h, 0.14);
          ctx.playerKart.rotation.y = ctx.pit.h + Math.sin(ctx.time * 0.9) * 0.04;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2);
          const gy = M.surfaceAt(ctx.pit.x, ctx.pit.z);
          return M.orbit({ x: ctx.pit.x, y: gy + 1.1, z: ctx.pit.z }, M.lerp(9.5, 6.4, p),
            M.lerp(-0.5, 0.35, p), M.lerp(4.4, 2.7, p), 1.15, M.lerp(52, 43, p));
        }
      },
      {
        id: 'rivalLineup', start: 8.4, end: 12.8,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.playerKart.visible = false;
          ctx.boss.group.visible = false;
        },
        update: function (t, dt, ctx) {
          ctx.rivals.forEach(function (k, i) {
            k.rotation.y = Math.sin(ctx.time * 1.2 + i) * 0.02;
          });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4);
          const center = M.mission(ID).startPed;
          const gy = M.surfaceAt(center.x, center.z);
          return M.cam(M.lerp(-264, -255, p), gy + M.lerp(3.5, 2.1, p), M.lerp(-214, -225, p),
            M.lerp(-278, -270, p), gy + 0.9, M.lerp(-207, -219, p), M.lerp(48, 45, p));
        }
      },
      {
        id: 'gameplayStart', start: 12.8, end: DURATION,
        enter: function (ctx) {
          ctx.arrivalCar.group.visible = false;
          ctx.rivals.forEach(function (k) { k.visible = true; });
          ctx.playerKart.visible = true;
          M.placeGround(ctx.playerKart, ctx.pit.x, ctx.pit.z, ctx.pit.h, 0.14);
          ctx.boss.group.visible = true;
          M.placeGround(ctx.boss.group, ctx.pit.x + 2.4, ctx.pit.z + 1.8, -2.3, 0);
        },
        update: function (t, dt, ctx) {
          const s = ctx.cfg.startPed;
          K.posePed(ctx.ped, s.x, s.z, s.h, 0, dt);
          ctx.playerKart.rotation.y = ctx.pit.h;
          ctx.boss.update(dt);
        },
        camera: function (t, shot, ctx) {
          return M.pedCamera(ctx.ped, t, shot.end - shot.start);
        }
      }
    ],
    titleCards: [
      { start: 0.5, end: 4.0, kicker: 'HARBOR AMUSEMENT PARK', title: 'LAP OF SHAME', sub: 'GO-KART DEMOLITION RACE' },
      { start: 12.9, end: 16.3, kicker: 'PIT BAY', title: 'LAP OF SHAME', sub: '3 LAPS · 4 HOSTILE KARTS' }
    ],
    captions: [
      { start: 0.7, end: 3.8, speaker: 'Park Announcer', text: 'The weekend kart event has been rigged by the racing syndicate.' },
      { start: 4.7, end: 8.0, speaker: 'Syndicate Boss', text: 'Four karts, no rules. They are hunting you, not each other.' },
      { start: 9.0, end: 12.3, speaker: 'Syndicate Boss', text: 'Win three laps and keep that kart above a quarter health.' },
      { start: 13.1, end: 16.6, speaker: 'Dispatch', text: 'Press E beside the parked kart to start. The track is yours.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
