/* The Drawbridge Getaway - westbound chase, bascule trap and safe-house beat. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'drawbridge-getaway';
  const DURATION = 26.5;

  function bridgePose(p) {
    const x = M.lerp(200, 42, M.clamp(p, 0, 1));
    const z = x > 100 ? 184.1 : M.lerp(184.1, 179, (100 - x) / 58);
    return { x: x, z: z, h: -Math.PI / 2 };
  }
  function safePose(c, p) {
    return M.sample([[42, 179], [-20, 177], [-92, 158], [c.safeHouse.x, c.safeHouse.z]], p);
  }
  function flash(car, time, offset) {
    const mats = car && car.sirenMats;
    if (!mats) return;
    const phase = Math.sin(time * 16 + (offset || 0)) > 0;
    if (mats.red) mats.red.emissiveIntensity = phase ? 3.4 : 0.2;
    if (mats.blue) mats.blue.emissiveIntensity = phase ? 0.2 : 3.4;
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
      const stage = ctx.stage = M.stage(api, 'DrawbridgeGetawayBriefing');
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'DrawbridgeMuscleCar');
      ctx.cops = [
        M.vehicle(stage, 'car', 0xf3f4f0, 'DrawbridgePoliceOne', 'police'),
        M.vehicle(stage, 'car', 0xf3f4f0, 'DrawbridgePoliceTwo', 'police')
      ];
      ctx.ship = M.model(stage, 'createFreighterMesh', [], 'DrawbridgeFreighter');
      ctx.safeBeacon = M.beacon(stage, c.safeHouse.x, c.safeHouse.z, 0xffd500, 2.8, false);
      ctx.bridgeBeacon = M.beacon(stage, 100, 179, 0xff8a3d, 3.0, false);
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.cops.forEach(function (cop, i) {
        M.place(cop, { x: 230 + i * 13, z: 184.1 + i * 1.2, h: -Math.PI / 2 }, 0);
      });
      M.placeWater(ctx.ship, M.sample(c.shipRoute, 0), 0, 0.14);
      M.finish(stage);
    },
    shots: [
      {
        id: 'commercialStrip', start: 0, end: 4.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.ship.visible = false; ctx.safeBeacon.visible = false;
          ctx.cops.forEach(function (cop) { cop.group.visible = true; });
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
        },
        update: function (t, dt, ctx) {
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.cops.forEach(function (cop, i) {
            M.place(cop, { x: 238 - t * 4 + i * 13, z: 184.1 + i * 1.2, h: -Math.PI / 2 }, ctx.time);
            flash(cop, ctx.time, i * 2.2);
          });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4);
          const target = { x: 198, y: M.surfaceAt(198, 184) + 1, z: 184 };
          return M.orbit(target, M.lerp(42, 27, p), M.lerp(-0.5, 0.6, p),
            M.lerp(21, 11, p), 1.5, M.lerp(59, 49, p));
        }
      },
      {
        id: 'threeStarIgnition', start: 4.0, end: 8.0,
        enter: function (ctx) { K.hidePed(ctx); },
        update: function (t, dt, ctx) {
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.animateVehicle(ctx.hero, ctx.time, 0);
          ctx.cops.forEach(function (cop, i) {
            M.place(cop, { x: 222 - t * 3 + i * 12, z: 184.1 + i * 1.2, h: -Math.PI / 2 }, ctx.time);
            flash(cop, ctx.time, i * 2.2);
          });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4);
          return M.orbit(ctx.hero, M.lerp(8, 11, p), M.lerp(1.5, 3.0, p),
            M.lerp(2.2, 3.4, p), 1.0, M.lerp(43, 50, p));
        }
      },
      {
        id: 'westbound', start: 8.0, end: 12.6,
        enter: function (ctx) { K.hidePed(ctx); ctx.bridgeBeacon.visible = true; },
        update: function (t, dt, ctx) {
          const p = M.smooth(t / 4.6) * 0.55;
          M.place(ctx.hero, bridgePose(p), ctx.time, { tiltRoll: Math.sin(t * 3) * 0.035 });
          ctx.cops.forEach(function (cop, i) {
            const pose = bridgePose(Math.max(0, p - 0.09 - i * 0.055));
            pose.z += i * 1.2;
            M.place(cop, pose, ctx.time);
            M.animateVehicle(cop, ctx.time, 23);
            flash(cop, ctx.time, i * 2.2);
          });
          M.animateVehicle(ctx.hero, ctx.time, 25);
        },
        camera: function (t, shot, ctx) {
          return M.tracking(ctx.hero, 12, 4.4, 3.0, 10, 60);
        }
      },
      {
        id: 'shipAndSpan', start: 12.6, end: 17.4,
        enter: function (ctx) { K.hidePed(ctx); ctx.ship.visible = true; },
        update: function (t, dt, ctx) {
          const c = ctx.cfg, p = M.lerp(0.55, 1, M.smooth(t / 4.8));
          M.place(ctx.hero, bridgePose(p), ctx.time);
          M.animateVehicle(ctx.hero, ctx.time, 20);
          ctx.cops.forEach(function (cop, i) {
            const pose = bridgePose(Math.max(0, p - 0.14 - i * 0.06));
            M.place(cop, pose, ctx.time);
            flash(cop, ctx.time, i * 2.2);
          });
          M.placeWater(ctx.ship, M.sample(c.shipRoute, M.lerp(0.05, 0.56, t / 4.8)),
            ctx.time, 0.14, Math.sin(ctx.time * 1.4) * 0.07, 0, Math.sin(ctx.time) * 0.018);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.8);
          const target = { x: 100, y: M.waterAt(100, 179, 0, 0.12) + 3, z: 179 };
          return M.orbit(target, M.lerp(58, 43, p), M.lerp(0.2, 1.45, p),
            M.lerp(38, 27, p), 3.5, M.lerp(62, 54, p));
        }
      },
      {
        id: 'safeHouse', start: 17.4, end: 22.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.cops.forEach(function (cop) { cop.group.visible = false; });
          ctx.safeBeacon.visible = true; ctx.bridgeBeacon.visible = false;
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg;
          M.place(ctx.hero, safePose(c, M.smooth(t / 4.6)), ctx.time);
          M.animateVehicle(ctx.hero, ctx.time, 13 * (1 - t / 4.6));
          M.placeWater(ctx.ship, M.sample(c.shipRoute, M.lerp(0.56, 0.9, t / 4.6)),
            ctx.time, 0.14, Math.sin(ctx.time * 1.4) * 0.07);
          ctx.safeBeacon.rotation.y = ctx.time * 0.4;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.6);
          return M.orbit(ctx.hero, M.lerp(24, 13, p), M.lerp(-0.8, 0.55, p),
            M.lerp(13, 5, p), 1.3, M.lerp(59, 46, p));
        }
      },
      {
        id: 'gameplayStart', start: 22.0, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.cops.forEach(function (cop) { cop.group.visible = false; });
          ctx.ship.visible = false; ctx.safeBeacon.visible = false; ctx.bridgeBeacon.visible = false;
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
      { start: 0.7, end: 3.8, kicker: 'DOWNTOWN · THREE-STAR GETAWAY', title: 'THE DRAWBRIDGE', sub: 'GO WEST · DO NOT LIFT' },
      { start: 22.5, end: 25.9, kicker: 'ENGINE RUNNING', title: 'MAKE THE BRIDGE', sub: 'THE SHIP WILL COVER YOUR ESCAPE' }
    ],
    captions: [
      { start: 0.8, end: 3.8, speaker: 'Lookout', text: 'Blue lights behind you. The muscle car is pointed west for a reason.' },
      { start: 4.5, end: 7.8, speaker: 'Police Radio', text: 'Suspect is in the dark muscle car. Three stars. Move in.' },
      { start: 8.5, end: 12.2, speaker: 'Lookout', text: 'Stay on the commercial strip and hit the bascule bridge at full speed.' },
      { start: 13.1, end: 17.0, speaker: 'Harbor Control', text: 'Freighter inbound. Once you cross, the gates and span will cut off the pursuit.' },
      { start: 17.9, end: 21.7, speaker: 'Lookout', text: 'Bridge behind you, safe house ahead. Cool it down inside the yellow cone.' },
      { start: 22.6, end: 26.1, speaker: 'Lookout', text: 'You are in the driver seat. Westbound, now. Let the ship do the rest.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
