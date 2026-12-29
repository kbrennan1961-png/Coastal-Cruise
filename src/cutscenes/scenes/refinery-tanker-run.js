/* Refinery Tanker Run - industrial loading, volatile haul and marina delivery. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'refinery-tanker-run';
  const DURATION = 26.5;

  function haulPose(ctx, distance, t, duration) {
    const len = M.routeLength(ctx.route);
    const d = M.lerp(distance[0], distance[1], M.smooth(t / duration));
    return M.roadDrive(ctx.route, Math.min(len, d));
  }

  function makeTank(stage, x, z, color) {
    const g = M.adopt(stage, new THREE.Group(), 'RefineryCutsceneTank');
    M.cylinder(g, 3.2, 3.2, 6.8, color, 0, 3.5, 0, 14);
    M.cylinder(g, 3.25, 3.25, 0.25, 0x424a4c, 0, 1.0, 0, 14);
    M.cylinder(g, 0.36, 0.36, 2.0, 0x9aabb0, 0, 7.5, 0, 8);
    M.box(g, 1.4, 0.85, 0.18, 0xd79b31, 0, 4.2, 3.18);
    M.placeGround(g, x, z, 0, 0);
    return g;
  }

  const def = {
    duration: DURATION,
    fadeOut: false,
    gameplayStart: {
      mode: 'pedestrian',
      get pose() { return M.mission(ID).pedPose; }
    },
    init: function (api) {
      const ctx = api.ctx, c = ctx.cfg = M.mission(ID);
      M.suppressTraffic(api);
      const stage = ctx.stage = M.stage(api, 'TankerRunBriefing');
      ctx.route = M.roadRoute([
        [c.vehiclePose.x, c.vehiclePose.z],
        [c.dock.x, c.dock.z]
      ]);
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'MissionFuelTanker');
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.tanks = [
        makeTank(stage, 282, -402, 0xadb5b0),
        makeTank(stage, 293, -402, 0x879794)
      ];
      ctx.valve = M.adopt(stage, new THREE.Group(), 'RefineryLoadingValve');
      M.cylinder(ctx.valve, 0.28, 0.28, 3.4, 0xd25527, 0, 1.7, 0, 8);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.1, 6, 16),
        new THREE.MeshLambertMaterial({ color: 0xe0b44c, flatShading: true }));
      wheel.position.set(0, 2.1, 0.35);
      ctx.valve.add(wheel); ctx.valveWheel = wheel;
      M.placeGround(ctx.valve, 270, -393, 0, 0);
      ctx.dockBoat = M.model(stage, 'createSmallBoatMesh', [0xe6dfca], 'MarinaFuelDockBoat');
      if (ctx.dockBoat) M.placeWater(ctx.dockBoat, { x: c.dock.x - 12, z: c.dock.z + 4, h: 0.25 }, 0, 0.12);
      M.finish(stage);
    },
    shots: [
      {
        id: 'refineryReveal', start: 0, end: 4.3,
        enter: function (ctx) {
          K.hidePed(ctx);
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.dockBoat.visible = false;
          ctx.valve.visible = true;
        },
        update: function (t, dt, ctx) {
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.valveWheel.rotation.z = ctx.time * 0.35;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.3);
          const target = { x: 270, y: M.surfaceAt(270, -386) + 3, z: -386 };
          return M.orbit(target, M.lerp(55, 36, p), M.lerp(0.3, 1.25, p),
            M.lerp(31, 19, p), 3.5, M.lerp(60, 51, p));
        }
      },
      {
        id: 'loadingValve', start: 4.3, end: 8.5,
        enter: function (ctx) {
          ctx.ped.setVisible(true);
          ctx.dockBoat.visible = false;
        },
        update: function (t, dt, ctx) {
          K.posePed(ctx.ped, 266.5, -386.5, 0.76, 0, dt);
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.valveWheel.rotation.z = ctx.time * 1.25;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2), gy = M.surfaceAt(268, -390);
          return M.cam(M.lerp(274, 272, p), gy + M.lerp(3.0, 2.4, p), M.lerp(-381, -382, p),
            266, gy + 1.7, -391, M.lerp(48, 42, p));
        }
      },
      {
        id: 'tankerDeparture', start: 8.5, end: 13.0,
        enter: function (ctx) { K.hidePed(ctx); ctx.valve.visible = false; },
        update: function (t, dt, ctx) {
          const pose = haulPose(ctx, [0, 88], t, 4.5);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.1) * 0.025 });
          M.animateVehicle(ctx.hero, ctx.time, 14);
        },
        camera: function (t, shot, ctx) {
          return M.tracking(ctx.hero, 14, 5.4, -4.5, 9, 56);
        }
      },
      {
        id: 'volatileHaul', start: 13.0, end: 17.7,
        enter: function (ctx) { K.hidePed(ctx); },
        update: function (t, dt, ctx) {
          const pose = haulPose(ctx, [350, 460], t, 4.7);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.8) * 0.045 });
          M.animateVehicle(ctx.hero, ctx.time, 22);
        },
        camera: function (t, shot, ctx) {
          return M.tracking(ctx.hero, 24, 16, 8, 16, 61);
        }
      },
      {
        id: 'marinaFuelDock', start: 17.7, end: 22.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.dockBoat.visible = true;
        },
        update: function (t, dt, ctx) {
          const pose = haulPose(ctx, [960, 1056], t, 4.3);
          M.place(ctx.hero, pose, ctx.time);
          M.animateVehicle(ctx.hero, ctx.time, 12 * (1 - t / 4.3));
          M.placeWater(ctx.dockBoat, {
            x: ctx.cfg.dock.x - 12, z: ctx.cfg.dock.z + 4, h: 0.25
          }, ctx.time, 0.12, Math.sin(ctx.time * 1.7) * 0.08, 0, Math.sin(ctx.time) * 0.025);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.3);
          return M.orbit(ctx.hero, M.lerp(21, 14, p), M.lerp(-0.8, 0.45, p),
            M.lerp(10, 5, p), 1.5, M.lerp(58, 48, p));
        }
      },
      {
        id: 'gameplayStart', start: 22.0, end: DURATION,
        enter: function (ctx) {
          ctx.ped.setVisible(true);
          ctx.dockBoat.visible = false;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          K.posePed(ctx.ped, ctx.cfg.pedPose.x, ctx.cfg.pedPose.z, ctx.cfg.pedPose.h, 0, 0);
        },
        update: function (t, dt, ctx) {
          const p = ctx.cfg.pedPose;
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
      { start: 0.7, end: 4.1, kicker: 'INDUSTRIAL REFINERY · FUEL RUN', title: 'TANKER RUN', sub: 'VOLATILE CARGO · HANDLE WITH CARE' },
      { start: 22.4, end: 25.8, kicker: 'TANK INTEGRITY 100%', title: 'KEEP IT IN ONE PIECE', sub: 'BOARD THE TRUCK BESIDE YOU' }
    ],
    captions: [
      { start: 0.8, end: 4.1, speaker: 'Terminal Foreman', text: 'One tanker, one marina delivery, and a whole refinery between you and the open road.' },
      { start: 4.8, end: 8.2, speaker: 'Terminal Foreman', text: 'Valves are shut. Tank is full. She is ready to roll.' },
      { start: 9.0, end: 12.7, speaker: 'Dispatch', text: 'That fuel is volatile. Every solid hit costs fifteen percent integrity.' },
      { start: 13.5, end: 17.3, speaker: 'Dispatch', text: 'Smooth steering, gentle braking. The payout is what remains in the tank.' },
      { start: 18.2, end: 21.7, speaker: 'Marina Control', text: 'Fuel dock is marked yellow. Bring her in slowly and stop inside the cone.' },
      { start: 22.5, end: 26.1, speaker: 'Terminal Foreman', text: 'The truck is beside you. Board up and keep that tank at one hundred.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
