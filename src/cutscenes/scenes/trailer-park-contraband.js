/* Trailer Park Contraband Run - marina handoff, police chase and hidden stash. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'trailer-park-contraband';
  const DURATION = 27.0;

  function escapePose(ctx, p) {
    const len = M.routeLength(ctx.route);
    return M.roadDrive(ctx.route, M.clamp(p, 0, 1) * len);
  }
  function offsetPose(ctx, p, metres) {
    const len = M.routeLength(ctx.route);
    return M.roadDrive(ctx.route, M.clamp(p, 0, 1) * len - (metres || 0));
  }

  function flashPolice(police, time) {
    const mats = police && police.sirenMats;
    if (!mats) return;
    const phase = Math.sin(time * 15) > 0;
    if (mats.red) mats.red.emissiveIntensity = phase ? 3.2 : 0.25;
    if (mats.blue) mats.blue.emissiveIntensity = phase ? 0.25 : 3.2;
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
      ctx.route = M.roadRoute([[-235, 95], [c.stash.x, c.stash.z]]);
      const stage = ctx.stage = M.stage(api, 'ContrabandRunBriefing');
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'ContrabandGetawayPickup');
      ctx.police = M.vehicle(stage, 'car', 0xf3f4f0, 'ContrabandPoliceCruiser', 'police');
      ctx.moored = M.model(stage, 'createSmallBoatMesh', [0xe9e4d4], 'ContrabandMooredBoat');
      ctx.package = M.model(stage, 'createCrateMesh', [], 'ContrabandPackage');
      ctx.stashCrate = M.model(stage, 'createCrateMesh', [], 'TrailerParkHiddenStash');
      M.place(ctx.hero, c.vehiclePose, 0);
      M.place(ctx.police, { x: -250, z: 123, h: 0.8 }, 0);
      M.placeWater(ctx.moored, c.mooredBoat, 0, 0.12);
      M.placeGround(ctx.package, c.pickup.x, c.pickup.z, 0.25, 0.04);
      M.placeGround(ctx.stashCrate, c.stash.x, c.stash.z, -0.35, 0.03);
      M.finish(stage);
    },
    shots: [
      {
        id: 'marinaMooring', start: 0, end: 4.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.police.group.visible = false; ctx.stashCrate.visible = false;
          ctx.package.visible = true; ctx.moored.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
        },
        update: function (t, dt, ctx) {
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.placeWater(ctx.moored, ctx.cfg.mooredBoat, ctx.time, 0.12,
            Math.sin(ctx.time * 1.5) * 0.07, 0, Math.sin(ctx.time * 1.1) * 0.025);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2);
          const target = { x: -293, y: M.waterAt(-293, 99, 0, 0.12), z: 99 };
          return M.orbit(target, M.lerp(45, 30, p), M.lerp(-1.3, -0.25, p),
            M.lerp(24, 13, p), 2.0, M.lerp(60, 51, p));
        }
      },
      {
        id: 'packagePickup', start: 4.2, end: 8.6,
        enter: function (ctx) {
          ctx.ped.setVisible(true); ctx.police.group.visible = false;
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.4);
          const x = M.lerp(c.startPed.x, c.pickup.x + 0.8, p);
          K.posePed(ctx.ped, x, c.startPed.z, -Math.PI / 2, p < 0.98 ? 1.9 : 0, dt);
          M.placeWater(ctx.moored, c.mooredBoat, ctx.time, 0.12,
            Math.sin(ctx.time * 1.5) * 0.07);
          ctx.package.rotation.y = ctx.time * 0.4;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4), gy = M.surfaceAt(-294, 95);
          return M.cam(M.lerp(-290, -291.5, p), gy + M.lerp(2.8, 2.2, p), M.lerp(103, 101, p),
            M.lerp(-293, -296, p), gy + 1.1, 95.5, M.lerp(48, 42, p));
        }
      },
      {
        id: 'instantHeat', start: 8.6, end: 12.4,
        enter: function (ctx) {
          ctx.ped.setVisible(true); ctx.police.group.visible = true;
          ctx.package.visible = false;
        },
        update: function (t, dt, ctx) {
          K.posePed(ctx.ped, ctx.cfg.pickup.x + 0.8, ctx.cfg.startPed.z, -Math.PI / 2, 0, dt);
          const pose = offsetPose(ctx, M.lerp(0.38, 0.55, t / 3.8), 0);
          M.place(ctx.police, pose, ctx.time);
          M.animateVehicle(ctx.police, ctx.time, 10);
          flashPolice(ctx.police, ctx.time);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 3.8);
          return M.orbit(ctx.ped.pos, M.lerp(8, 11, p), M.lerp(1.2, 2.7, p),
            M.lerp(3.0, 4.8, p), 1.1, M.lerp(45, 55, p));
        }
      },
      {
        id: 'pickupEscape', start: 12.4, end: 17.5,
        enter: function (ctx) {
          K.hidePed(ctx); ctx.police.group.visible = true; ctx.moored.visible = false;
        },
        update: function (t, dt, ctx) {
          const p = M.smooth(t / 5.1);
          M.place(ctx.hero, escapePose(ctx, p), ctx.time,
            { tiltRoll: Math.sin(t * 3) * 0.055 });
          M.place(ctx.police, offsetPose(ctx, p, 14), ctx.time);
          M.animateVehicle(ctx.hero, ctx.time, 20);
          M.animateVehicle(ctx.police, ctx.time, 20);
          flashPolice(ctx.police, ctx.time);
        },
        camera: function (t, shot, ctx) {
          return M.tracking(ctx.hero, 12, 4.5, -3.5, 9, 59);
        }
      },
      {
        id: 'hiddenStash', start: 17.5, end: 22.2,
        enter: function (ctx) {
          K.hidePed(ctx); ctx.stashCrate.visible = true;
        },
        update: function (t, dt, ctx) {
          const endPose = escapePose(ctx, 1);
          M.place(ctx.hero, endPose, ctx.time);
          M.place(ctx.police, escapePose(ctx, M.lerp(0.72, 1, t / 4.7)), ctx.time);
          M.animateVehicle(ctx.police, ctx.time, 10);
          flashPolice(ctx.police, ctx.time);
          ctx.stashCrate.rotation.y = Math.sin(ctx.time * 0.7) * 0.08;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.7), c = ctx.cfg;
          const target = { x: c.stash.x, y: M.surfaceAt(c.stash.x, c.stash.z) + 0.8, z: c.stash.z };
          return M.orbit(target, M.lerp(15, 9, p), M.lerp(-1.0, 0.4, p),
            M.lerp(7, 3.2, p), 1.0, M.lerp(54, 43, p));
        }
      },
      {
        id: 'gameplayStart', start: 22.2, end: DURATION,
        enter: function (ctx) {
          ctx.ped.setVisible(true);
          ctx.police.group.visible = false; ctx.stashCrate.visible = false;
          ctx.moored.visible = true; ctx.package.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.placeWater(ctx.moored, ctx.cfg.mooredBoat, 0, 0.12);
          M.placeGround(ctx.package, ctx.cfg.pickup.x, ctx.cfg.pickup.z, 0.25, 0.04);
        },
        update: function (t, dt, ctx) {
          const p = ctx.cfg.startPed;
          K.posePed(ctx.ped, p.x, p.z, p.h, 0, dt);
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.placeWater(ctx.moored, ctx.cfg.mooredBoat, 0, 0.12);
          M.animateVehicle(ctx.hero, 0, 0);
        },
        camera: function (t, shot, ctx) {
          return M.pedCamera(ctx.ped, t, shot.end - shot.start);
        }
      }
    ],
    titleCards: [
      { start: 0.7, end: 4.0, kicker: 'HARBOR MARINA · SMUGGLING', title: 'CONTRABAND RUN', sub: 'ONE PACKAGE · TWO STARS · NO QUESTIONS' },
      { start: 22.7, end: 26.3, kicker: 'THE BOAT IS WAITING', title: 'TAKE THE PACKAGE', sub: 'THE GETAWAY COUPE IS ON THE DOCK' }
    ],
    captions: [
      { start: 0.8, end: 4.0, speaker: 'The Courier', text: 'A quiet mooring, a getaway pickup, and a package that does not officially exist.' },
      { start: 4.8, end: 8.3, speaker: 'The Courier', text: 'Walk to the yellow cone and lift the crate from the boat.' },
      { start: 9.0, end: 12.1, speaker: 'Police Radio', text: 'Suspicious handoff at the marina. All units, two-star response.' },
      { start: 12.9, end: 17.1, speaker: 'The Courier', text: 'The pickup is your way out. Keep the cruisers behind you.' },
      { start: 18.0, end: 21.8, speaker: 'The Courier', text: 'The trailer hides the stash. Break their line of sight and stay quiet.' },
      { start: 22.8, end: 26.6, speaker: 'The Courier', text: 'Start on the pier. Grab the package, then make the trailer park.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
