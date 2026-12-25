/* Airport Bush Pilot Drop - runway departure, low coastal route and parachute crate. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'airport-bush-pilot';
  const DURATION = 28.0;

  function coastalPose(c, p) {
    const pose = M.sample(c.checkpoints.map(function (cp) { return [cp.x, cp.z]; }), p);
    pose.altitude = 15 + Math.sin(p * Math.PI) * 5;
    return pose;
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
      const stage = ctx.stage = M.stage(api, 'BushPilotBriefing');
      ctx.hero = M.plane(stage, 'BushPilotMissionPlane');
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.checkpoints = c.checkpoints.map(function (cp) {
        return M.beacon(stage, cp.x, cp.z, 0xffd500, 4.2, false);
      });
      ctx.cargo = M.adopt(stage, new THREE.Group(), 'BushPilotSupplyDrop');
      ctx.crate = M.model(ctx.cargo, 'createCrateMesh', [], 'BushPilotDropCrate');
      ctx.crate.scale.setScalar(1.3);
      ctx.chute = M.model(ctx.cargo, 'createParachuteMesh', [], 'BushPilotParachute');
      M.free(ctx.cargo, { x: c.dropZone.x, y: M.groundOrWaterAt(c.dropZone.x, c.dropZone.z) + 0.65, z: c.dropZone.z, h: 0 });
      M.finish(stage);
    },
    shots: [
      {
        id: 'runwayReveal', start: 0, end: 4.2,
        enter: function (ctx) {
          K.hidePed(ctx); ctx.cargo.visible = false;
          ctx.checkpoints.forEach(function (b) { b.visible = false; });
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
        },
        update: function (t, dt, ctx) {
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2);
          const target = { x: 45, y: M.surfaceAt(45, -328) + 2, z: -328 };
          return M.orbit(target, M.lerp(88, 58, p), M.lerp(-0.3, 0.75, p),
            M.lerp(42, 25, p), 2.0, M.lerp(62, 52, p));
        }
      },
      {
        id: 'pilotWalkaround', start: 4.2, end: 8.4,
        enter: function (ctx) { ctx.ped.setVisible(true); },
        update: function (t, dt, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.2);
          const x = M.lerp(c.startPed.x, c.vehiclePose.x + 3.2, p);
          K.posePed(ctx.ped, x, c.startPed.z, -Math.PI / 2, p < 0.96 ? 1.25 : 0, dt);
          M.place(ctx.hero, c.vehiclePose, 0);
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2), gy = M.surfaceAt(73, -328);
          return M.cam(M.lerp(81, 79, p), gy + M.lerp(3.1, 2.6, p), M.lerp(-316, -318, p),
            72, gy + 1.3, -328, M.lerp(48, 42, p));
        }
      },
      {
        id: 'takeoffRoll', start: 8.4, end: 13.0,
        enter: function (ctx) { K.hidePed(ctx); },
        update: function (t, dt, ctx) {
          const p = M.smooth(t / 4.6);
          M.place(ctx.hero, {
            x: M.lerp(ctx.cfg.vehiclePose.x, -72, p), z: -328,
            h: -Math.PI / 2, altitude: M.lerp(3.2, 18, p)
          }, ctx.time, { tiltPitch: -0.04 * p, tiltRoll: Math.sin(t * 1.7) * 0.025 });
          M.animateVehicle(ctx.hero, ctx.time, 12 + p * 30);
        },
        camera: function (t, shot, ctx) {
          return M.tracking(ctx.hero, 22, 8, 6, 19, 60);
        }
      },
      {
        id: 'coastalCheckpoints', start: 13.0, end: 18.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.checkpoints.forEach(function (b) { b.visible = true; });
        },
        update: function (t, dt, ctx) {
          M.place(ctx.hero, coastalPose(ctx.cfg, M.smooth(t / 5)), ctx.time,
            { tiltRoll: Math.sin(t * 1.8) * 0.13 });
          M.animateVehicle(ctx.hero, ctx.time, 38);
          ctx.checkpoints.forEach(function (b, i) { b.rotation.y = ctx.time * (i % 2 ? -0.35 : 0.35); });
        },
        camera: function (t, shot, ctx) {
          return M.tracking(ctx.hero, 28, 13, 9, 24, 62);
        }
      },
      {
        id: 'beachSupplyDrop', start: 18.0, end: 23.0,
        enter: function (ctx) {
          K.hidePed(ctx); ctx.cargo.visible = true;
          ctx.checkpoints.forEach(function (b) { b.visible = false; });
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 5);
          const planePose = M.sample([[-268, 334], [-245, 300], [-214, 274]], p);
          planePose.altitude = 19;
          M.place(ctx.hero, planePose, ctx.time, { tiltRoll: Math.sin(t * 1.6) * 0.08 });
          M.animateVehicle(ctx.hero, ctx.time, 34);
          if (t < 1.0) {
            ctx.chute.visible = false;
            M.free(ctx.cargo, {
              x: ctx.hero._scenePose.x, y: ctx.hero._scenePose.y - 1.6,
              z: ctx.hero._scenePose.z, h: ctx.hero._scenePose.h
            });
          } else {
            const q = M.clamp((t - 1.0) / 4.0, 0, 1), e = M.smooth(q);
            const x = M.lerp(-260, c.dropZone.x, e), z = M.lerp(315, c.dropZone.z, e);
            const top = M.surfaceAt(-260, 315) + 17.4;
            const floor = M.groundOrWaterAt(c.dropZone.x, c.dropZone.z) + 0.65;
            ctx.chute.visible = q < 0.88;
            M.free(ctx.cargo, { x: x, y: M.lerp(top, floor, e), z: z, h: ctx.time * 0.4 },
              0, Math.sin(ctx.time * 2.2) * 0.05 * (1 - q));
          }
        },
        camera: function (t, shot, ctx) {
          const air = M.tracking(ctx.hero, 24, 9, 7, 20, 58);
          const drop = M.orbit(ctx.cargo, 18, 0.7 + t * 0.22, 7, 2.2, 50);
          return M.blendCam(air, drop, M.clamp((t - 0.8) / 2.2, 0, 1));
        }
      },
      {
        id: 'gameplayStart', start: 23.0, end: DURATION,
        enter: function (ctx) {
          ctx.ped.setVisible(true); ctx.cargo.visible = false;
          ctx.checkpoints.forEach(function (b) { b.visible = false; });
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
        },
        update: function (t, dt, ctx) {
          const p = ctx.cfg.startPed;
          K.posePed(ctx.ped, p.x, p.z, p.h, 0, dt);
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.animateVehicle(ctx.hero, 0, 0);
        },
        camera: function (t, shot, ctx) {
          return M.pedCamera(ctx.ped, t, shot.end - shot.start);
        }
      }
    ],
    titleCards: [
      { start: 0.7, end: 4.0, kicker: 'COASTAL AIRPORT · BUSH PILOT', title: 'THE SUPPLY DROP', sub: 'FOUR LOW CHECKPOINTS · ONE BEACH DELIVERY' },
      { start: 23.5, end: 27.3, kicker: 'AIRCRAFT READY', title: 'BOARD ON THE RUNWAY', sub: 'FLY LOW · DROP THE CRATE · LAND INTACT' }
    ],
    captions: [
      { start: 0.8, end: 4.0, speaker: 'Airfield Radio', text: 'One light aircraft and a coastal supply run. The runway points straight into the job.' },
      { start: 4.8, end: 8.1, speaker: 'Ground Crew', text: 'Walkaround is complete. Board from the runway side and throttle up.' },
      { start: 8.9, end: 12.6, speaker: 'Airfield Radio', text: 'Build speed down the strip, then hold the coast below thirty-two metres.' },
      { start: 13.5, end: 17.6, speaker: 'Dispatch', text: 'Harbor bluff, pine coast, marina point, lighthouse. Four checkpoints in sequence.' },
      { start: 18.5, end: 22.6, speaker: 'Dispatch', text: 'Over the beach, release the supply crate. Then bring the aircraft home in one piece.' },
      { start: 23.6, end: 27.6, speaker: 'Ground Crew', text: 'You are beside the plane. Board up and make the first checkpoint.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
