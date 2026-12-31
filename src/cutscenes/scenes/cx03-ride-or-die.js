/* Ride or Die - mansion safe to park parachute jump and the woods safe house. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'cx03-ride-or-die';
  const DURATION = 20.5;

  function makeCanopy(parent) {
    const g = new THREE.Group();
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(2.7, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshLambertMaterial({ color: 0xe8dcc0, flatShading: true, side: THREE.DoubleSide })
    );
    g.add(dome);
    M.box(g, 5.2, 0.12, 0.18, 0xc73d36, 0, 0.2, 0);
    return M.adopt(parent, g, 'RideOrDieParachuteCanopy');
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
      const stage = ctx.stage = M.stage(api, 'RideOrDieBriefing');
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'RideOrDieCourierCoupe');
      M.place(ctx.hero, c.vehiclePose, 0);
      // Office safe.
      const safe = new THREE.Group();
      M.box(safe, 1.25, 1.5, 0.85, 0x3a4046, 0, 0.75, 0);
      M.box(safe, 0.72, 0.12, 0.08, 0xd4a83a, 0, 1.0, 0.47);
      const sd = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 10), new THREE.MeshLambertMaterial({ color: 0xc8a23e, flatShading: true }));
      sd.rotation.x = Math.PI / 2;
      sd.position.set(0, 0.68, 0.48);
      safe.add(sd);
      safe.position.set(c.safe.x + 1.6, M.surfaceAt(c.safe.x, c.safe.z), c.safe.z);
      ctx.safe = M.adopt(stage, safe, 'RideOrDieOfficeSafe');
      // Police roadblock.
      ctx.roadblock = [];
      for (let i = 0; i < 2; i++) {
        const v = M.vehicle(stage, 'car', 0xf1f3f0, 'RideOrDieRoadblock' + i, 'police');
        const rx = c.roadblock.x + (i ? 2.1 : -2.1);
        const rz = c.roadblock.z + (i ? 0.5 : -0.4);
        M.place(v, { x: rx, z: rz, h: (i ? -Math.PI / 2 : Math.PI / 2) + (i ? -0.1 : 0.12) }, 0);
        ctx.roadblock.push(v);
      }
      ctx.police = [0, 1].map(function (i) {
        const a = M.redneck(stage, 'RideOrDiePolice' + i, { clip: 'Idle' });
        M.placeGround(a.group, c.roadblock.x + (i ? 3.4 : -3.4), c.roadblock.z + 2.5, 0.4, 0);
        return a;
      });
      ctx.canopy = makeCanopy(stage);
      ctx.canopy.position.set(c.parachute.x, M.surfaceAt(c.parachute.x, c.parachute.z) + 10, c.parachute.z);
      ctx.landing = M.beacon(stage, c.dropZone.x, c.dropZone.z, 0xffd500, 3.4, false);
      ctx.route = M.roadRoute([[735, -47], [660, -63], [617.5, -74], [560, -70]]);
      ctx.driver = M.routeDriver(ctx.route, { lane: 'auto' });
      ctx.driver.reset(0);
      M.finish(stage);
    },
    shots: [
      {
        id: 'safeCrack', start: 0, end: 4.3,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = false;
          ctx.safe.visible = true;
          ctx.canopy.visible = false;
          ctx.landing.visible = false;
          ctx.roadblock.forEach(function (v) { v.group.visible = false; });
          ctx.police.forEach(function (a) { a.group.visible = false; });
        },
        update: function (t, dt, ctx) {
          ctx.safe.rotation.y = Math.sin(t * 0.7) * 0.03;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.3);
          const x = ctx.cfg.safe.x + 1.6, z = ctx.cfg.safe.z;
          const gy = M.surfaceAt(x, z);
          return M.orbit({ x: x, y: gy + 1.0, z: z }, M.lerp(5.4, 3.6, p),
            M.lerp(-0.5, -0.15, p), M.lerp(2.2, 1.55, p), 0.85, M.lerp(44, 37, p));
        }
      },
      {
        id: 'escapeRoad', start: 4.3, end: 9.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.safe.visible = false;
          ctx.hero.group.visible = true;
          ctx.roadblock.forEach(function (v) { v.group.visible = false; });
          ctx.police.forEach(function (a) { a.group.visible = false; });
          ctx.canopy.visible = false;
          ctx.landing.visible = false;
          ctx.driver.reset(0);
        },
        update: function (t, dt, ctx) {
          const pose = ctx.driver.update(dt, 19);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.5) * 0.03 });
          M.animateVehicle(ctx.hero, ctx.time, 18);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.7);
          return M.tracking(ctx.hero, M.lerp(12.5, 8.2, p), M.lerp(3.6, 2.4, p), M.lerp(-3.4, 3.0, p), 10, M.lerp(56, 47, p));
        }
      },
      {
        id: 'northRoadblock', start: 9.0, end: 13.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = false;
          ctx.roadblock.forEach(function (v) { v.group.visible = true; });
          ctx.police.forEach(function (a) { a.group.visible = true; });
          ctx.canopy.visible = false;
          ctx.landing.visible = false;
        },
        update: function (t, dt, ctx) {
          const mats = ctx.roadblock[0].sirenMats;
          if (mats) {
            const ph = Math.sin(t * 12) > 0;
            if (mats.red) mats.red.emissiveIntensity = ph ? 3 : 0.2;
            if (mats.blue) mats.blue.emissiveIntensity = ph ? 0.2 : 3;
          }
          ctx.police.forEach(function (a) { a.update(dt); });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2);
          const rb = ctx.cfg.roadblock;
          const gy = M.surfaceAt(rb.x, rb.z);
          return M.cam(rb.x + M.lerp(14, 9, p), gy + M.lerp(6.0, 3.4, p), rb.z + M.lerp(18, 12, p),
            rb.x, gy + 1.4, rb.z, M.lerp(52, 45, p));
        }
      },
      {
        id: 'parachuteBypass', start: 13.2, end: 16.8,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.roadblock.forEach(function (v) { v.group.visible = false; });
          ctx.police.forEach(function (a) { a.group.visible = false; });
          ctx.canopy.visible = true;
          ctx.landing.visible = true;
        },
        update: function (t, dt, ctx) {
          const p = M.smooth(t / 3.6);
          const a = ctx.cfg.parachute, b = ctx.cfg.dropZone;
          const x = M.lerp(a.x, b.x, p), z = M.lerp(a.z, b.z, p);
          const y = M.surfaceAt(x, z) + 10 + Math.sin(p * Math.PI) * 11;
          ctx.canopy.position.set(x, y, z);
          ctx.canopy.rotation.y = t * 0.35;
          ctx.canopy.rotation.z = Math.sin(t * 1.3) * 0.07;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 3.6);
          const a = ctx.cfg.parachute, b = ctx.cfg.dropZone;
          const x = M.lerp(a.x, b.x, p), z = M.lerp(a.z, b.z, p);
          const gy = M.surfaceAt(x, z);
          return M.cam(x + 12, gy + 15, z + 14, x, gy + 10, z, 50);
        }
      },
      {
        id: 'gameplayStart', start: 16.8, end: DURATION,
        enter: function (ctx) {
          ctx.canopy.visible = false;
          ctx.landing.visible = false;
          ctx.safe.visible = true;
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
      { start: 0.5, end: 4.1, kicker: 'CARTEL DEL SOL WHITE HOUSE', title: 'RIDE OR DIE', sub: 'SAFE TO PARK TO WOODS SAFE HOUSE' },
      { start: 16.9, end: 20.2, kicker: 'OFFICE SAFE', title: 'RIDE OR DIE', sub: 'CRACK · ESCAPE · PARACHUTE · DELIVER' }
    ],
    captions: [
      { start: 0.7, end: 3.8, speaker: 'Handler', text: 'The encrypted documents are in the mansion office safe. Crack it and get out.' },
      { start: 4.7, end: 8.4, speaker: 'Police Dispatch', text: 'The courier car is moving. Block the north road before it reaches the safe house.' },
      { start: 9.4, end: 12.8, speaker: 'Handler', text: 'They have the north road sealed. Leave the car at the park and reach the parachute jump.' },
      { start: 13.5, end: 16.2, speaker: 'Handler', text: 'Jump north over the roadblock, then carry the documents into the woods.' },
      { start: 17.0, end: 20.0, speaker: 'Dispatch', text: 'Press E at the office safe to crack it. The clock is running.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
