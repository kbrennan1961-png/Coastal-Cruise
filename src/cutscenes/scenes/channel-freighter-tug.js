/* Channel Freighter & Tug Interdiction - current-position FPV launch and vessel recon. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'channel-freighter-tug';
  const DURATION = 26.5;
  const FALLBACK_CHANNEL = [
    [116, -196], [130, -260], [140, -330], [176, -385], [181, -416],
    [165.5, -433.8], [146.3, -451.5], [164.4, -473], [190.8, -487.1],
    [214, -488], [244, -531], [282, -582], [326, -648], [366, -730], [394, -830]
  ];

  function vesselPose(ctx, target, elapsed) {
    const route = ctx.channel, cum = ctx.cum;
    let s = (cum[Math.min(target.startIndex, route.length - 1)] || 0) + target.speed * elapsed;
    s = M.clamp(s, 0, cum[cum.length - 1]);
    let i = 0;
    while (i < cum.length - 2 && cum[i + 1] < s) i++;
    const a = route[i], b = route[i + 1];
    const seg = Math.max(0.001, cum[i + 1] - cum[i]);
    const p = M.clamp((s - cum[i]) / seg, 0, 1);
    return {
      x: M.lerp(a.x, b.x, p), z: M.lerp(a.z, b.z, p),
      h: Math.atan2(b.x - a.x, b.z - a.z)
    };
  }

  function updateVessels(ctx) {
    const c = ctx.cfg;
    ctx.targets.forEach(function (target, i) {
      const pose = vesselPose(ctx, c.targets[i], ctx.time);
      M.placeWater(target, pose, ctx.time, 0.14,
        Math.sin(ctx.time * 1.6 + i * 1.4) * 0.08, 0,
        Math.sin(ctx.time * 1.2 + i * 2) * 0.025);
      M.placeWater(ctx.markers[i], pose, ctx.time, 0.12);
    });
    M.placeWater(ctx.outer, ctx.outerPose, ctx.time, 0.12,
      Math.sin(ctx.time * 1.8) * 0.12, 0, Math.sin(ctx.time) * 0.035);
  }

  const def = {
    duration: DURATION,
    fadeOut: false,
    gameplayStart: { mode: 'current' },
    init: function (api) {
      const ctx = api.ctx, c = ctx.cfg = M.mission(ID);
      ctx.current = M.captureCurrent(api);
      const stage = ctx.stage = M.stage(api, 'ChannelInterdictionBriefing');
      const supplied = (CC.northChannel || []).map(function (p) { return [p.x, p.z]; });
      const source = supplied.length > 1 ? supplied : FALLBACK_CHANNEL;
      ctx.channel = source.slice(0, Math.min(c.outerIndex, source.length - 1) + 1)
        .map(function (p) { return { x: p[0], z: p[1] }; });
      ctx.cum = [0];
      for (let i = 1; i < ctx.channel.length; i++) {
        ctx.cum.push(ctx.cum[i - 1] + Math.hypot(
          ctx.channel[i].x - ctx.channel[i - 1].x, ctx.channel[i].z - ctx.channel[i - 1].z));
      }
      ctx.drone = M.vehicle(stage, 'fpv', 0x22272b, 'ChannelStrikeDrone');
      ctx.targets = [
        M.model(stage, 'createFreighterMesh', [], 'FPVTargetFreighter'),
        M.model(stage, 'createTugMesh', [], 'FPVTargetTugboat')
      ];
      ctx.markers = [
        M.beacon(stage, 0, 0, 0xffd500, 3.2, true),
        M.beacon(stage, 0, 0, 0xffd500, 2.5, true)
      ];
      const outer = ctx.channel[Math.min(c.outerIndex, ctx.channel.length - 1)];
      ctx.outerPose = { x: outer.x, z: outer.z, h: 0 };
      ctx.outer = M.model(stage, 'createBuoyMesh', ['red', 2.3, true], 'OuterChannelBuoy');
      M.free(ctx.drone, ctx.current.launch);
      updateVessels(ctx);
      M.holdCurrent(ctx.current);
      M.finish(stage);
    },
    shots: [
      {
        id: 'currentPositionLaunch', start: 0, end: 4.2,
        enter: function (ctx) {
          ctx.targets.forEach(function (g) { g.visible = false; });
          ctx.markers.forEach(function (g) { g.visible = false; });
          ctx.outer.visible = false;
          M.free(ctx.drone, ctx.current.launch);
        },
        update: function (t, dt, ctx) {
          M.holdCurrent(ctx.current);
          const p = ctx.current.launch;
          M.free(ctx.drone, { x: p.x, y: p.y + Math.sin(ctx.time * 2.2) * 0.10, z: p.z, h: p.h });
          M.animateVehicle(ctx.drone, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2);
          return M.orbit(ctx.drone, M.lerp(6.5, 8.5, p), M.lerp(0.4, 2.1, p),
            M.lerp(2.4, 3.8, p), 0.2, M.lerp(48, 53, p));
        }
      },
      {
        id: 'channelReveal', start: 4.2, end: 8.8,
        enter: function (ctx) {
          ctx.targets.forEach(function (g) { g.visible = true; });
          ctx.markers.forEach(function (g) { g.visible = true; });
          ctx.outer.visible = true;
        },
        update: function (t, dt, ctx) {
          M.holdCurrent(ctx.current); updateVessels(ctx);
          M.animateVehicle(ctx.drone, ctx.time, 18);
        },
        camera: function (t, shot, ctx) {
          const a = ctx.targets[0]._scenePose, b = ctx.targets[1]._scenePose;
          const target = { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 + 4, z: (a.z + b.z) * 0.5 };
          const p = M.smooth(t / 4.6);
          return M.orbit(target, M.lerp(92, 66, p), M.lerp(-0.5, 0.75, p),
            M.lerp(56, 36, p), 4, M.lerp(63, 55, p));
        }
      },
      {
        id: 'freighterTrack', start: 8.8, end: 13.2,
        enter: function (ctx) { M.holdCurrent(ctx.current); },
        update: function (t, dt, ctx) {
          M.holdCurrent(ctx.current); updateVessels(ctx);
          const ship = ctx.targets[0]._scenePose;
          M.free(ctx.drone, {
            x: ship.x - Math.sin(ship.h) * 18 + Math.cos(ship.h) * 5,
            y: ship.y + 12, z: ship.z - Math.cos(ship.h) * 18 - Math.sin(ship.h) * 5,
            h: ship.h
          }, 0.05, -0.06);
          M.animateVehicle(ctx.drone, ctx.time, 24);
        },
        camera: function (t, shot, ctx) {
          return M.tracking(ctx.targets[0], 27, 13, 10, 18, 58);
        }
      },
      {
        id: 'tugOrbit', start: 13.2, end: 17.6,
        enter: function (ctx) { M.holdCurrent(ctx.current); },
        update: function (t, dt, ctx) {
          M.holdCurrent(ctx.current); updateVessels(ctx);
          const tug = ctx.targets[1]._scenePose, a = ctx.time * 1.15;
          M.free(ctx.drone, {
            x: tug.x + Math.sin(a) * 10, y: tug.y + 8,
            z: tug.z + Math.cos(a) * 10, h: a + Math.PI
          });
          M.animateVehicle(ctx.drone, ctx.time, 20);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4);
          return M.orbit(ctx.targets[1], M.lerp(22, 15, p), M.lerp(0.2, 2.3, p),
            M.lerp(11, 6.5, p), 3.0, M.lerp(56, 47, p));
        }
      },
      {
        id: 'outerChannelAttack', start: 17.6, end: 22.0,
        enter: function (ctx) { M.holdCurrent(ctx.current); },
        update: function (t, dt, ctx) {
          M.holdCurrent(ctx.current); updateVessels(ctx);
          const ship = ctx.targets[0]._scenePose, p = M.smooth(t / 4.4);
          const fx = Math.sin(ship.h), fz = Math.cos(ship.h);
          M.free(ctx.drone, {
            x: ship.x + fx * M.lerp(-24, 8, p),
            y: ship.y + M.lerp(15, 5.5, p),
            z: ship.z + fz * M.lerp(-24, 8, p), h: ship.h
          }, M.lerp(0.05, 0.28, p), Math.sin(t * 2) * 0.08);
          M.animateVehicle(ctx.drone, ctx.time, 32);
        },
        camera: function (t, shot, ctx) {
          return M.tracking(ctx.drone, 11, 5.2, 2.8, 16, 66);
        }
      },
      {
        id: 'gameplayStart', start: 22.0, end: DURATION,
        enter: function (ctx) {
          ctx.targets.forEach(function (g) { g.visible = false; });
          ctx.markers.forEach(function (g) { g.visible = false; });
          ctx.outer.visible = false;
          M.free(ctx.drone, ctx.current.launch);
          M.holdCurrent(ctx.current);
        },
        update: function (t, dt, ctx) {
          M.holdCurrent(ctx.current);
          M.free(ctx.drone, ctx.current.launch);
          M.animateVehicle(ctx.drone, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          return M.currentCamera(ctx.current, t, shot.end - shot.start);
        }
      }
    ],
    titleCards: [
      { start: 0.7, end: 4.0, kicker: 'FPV KAMIKAZE · CHANNEL INTERDICTION', title: 'FREIGHTER & TUG', sub: 'TWO VESSELS · THREE AIRFRAMES · ONE EXIT BUOY' },
      { start: 22.5, end: 25.9, kicker: 'DRONE ARMED AT YOUR POSITION', title: 'LAUNCH AND INTERCEPT', sub: 'STRIKE BOTH TARGETS BEFORE THE OUTER BUOY' }
    ],
    captions: [
      { start: 0.8, end: 4.0, speaker: 'Drone Operator', text: 'The quad arms where you stand. No runway, no fixed launch pad.' },
      { start: 4.8, end: 8.4, speaker: 'Harbormaster', text: 'Two commercial vessels are northbound through the marked channel.' },
      { start: 9.3, end: 12.8, speaker: 'Drone Operator', text: 'Freighter first: big hull, slow rudder, plenty of deck to aim at.' },
      { start: 13.7, end: 17.2, speaker: 'Drone Operator', text: 'The tug is quicker. Match its heading before committing to the dive.' },
      { start: 18.1, end: 21.6, speaker: 'Mission Control', text: 'Both targets must be disabled before either clears the outer red buoy.' },
      { start: 22.6, end: 26.1, speaker: 'Drone Operator', text: 'Launch is live from your current position. You have three drones.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
