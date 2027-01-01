/* MAQ-25: Port City Precursor Run - River Port Road, container berth, suitcase handoff and Harbor Realty lab house. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'maq25-port-precursor';
  const DURATION = 21.0;

  function makeCase(parent, name, caseColor, glowColor) {
    const g = new THREE.Group();
    M.box(g, 0.72, 0.48, 0.34, caseColor || 0x39434d, 0, 0.24, 0);
    M.box(g, 0.78, 0.06, 0.38, 0x11161c, 0, 0.49, 0);
    M.box(g, 0.5, 0.05, 0.05, glowColor || 0x4df2ff, 0, 0.14, 0.2);
    M.box(g, 0.5, 0.05, 0.05, glowColor || 0x4df2ff, 0, 0.35, 0.2);
    M.box(g, 0.22, 0.06, 0.12, 0x2e3740, 0, 0.56, 0);
    const glow = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.66, 0.46),
      new THREE.MeshBasicMaterial({ color: glowColor || 0x4df2ff, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    glow.position.y = 0.25;
    g.add(glow);
    return M.adopt(parent, g, name || 'MAQ25PrecursorCase');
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
      M.suppressTraffic(api);
      const stage = ctx.stage = M.stage(api, 'PortCityPrecursorBriefing');
      ctx.route = M.roadRoute([
        [86.5, -168.0],
        [87.8, -32.01],
        [93.52, 21.25],
        [-45.6, -166.0]
      ]);
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'PortCityCourierTruck');
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.suitcase = makeCase(stage, 'PortPrecursorSuitcase', 0x3a444e, 0x4df2ff);
      ctx.redneck = M.redneck(stage, 'PortCityRedneckLoader', { clip: 'Idle' });
      M.placeGround(ctx.redneck.group, 123.6, -193.4, 0.8, 0);
      // A few stacked shipping crates by the berth to frame the import pickup.
      const crateMat = new THREE.MeshLambertMaterial({ color: 0x4a5a66, flatShading: true });
      const crateMat2 = new THREE.MeshLambertMaterial({ color: 0x7b3c31, flatShading: true });
      [[126, -196, 2.2, 1.6, 2.0, crateMat], [128.4, -197.4, 1.8, 1.2, 1.8, crateMat2], [126.2, -196.2, 1.4, 1.1, 1.4, crateMat2]].forEach(function (b, i) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(b[2], b[3], b[4]), b[5]);
        crate.position.set(b[0], M.surfaceAt(b[0], b[1]) + (i === 2 ? 1.6 : b[3] * 0.5), b[1]);
        crate.castShadow = true; crate.receiveShadow = true;
        stage.add(crate);
      });
      // A representative Harbor Realty for-sale house for the final briefing
      // beat. Stage the truck out front, clear of the fenced backyard pool.
      ctx.house = { x: -45.6, z: -158.1 };
      ctx.houseSpot = { x: -45.6, z: -166.0 };
      ctx.dropBeacon = M.beacon(stage, ctx.houseSpot.x, ctx.houseSpot.z, 0x3ff0ff, 2.8, false);
      ctx.driver = M.routeDriver(ctx.route, { lane: 'auto', accel: 18 });
      ctx.driver.reset(0);
      M.finish(stage);
    },
    shots: [
      {
        id: 'portEstablish', start: 0, end: 4.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.suitcase.visible = false; ctx.redneck.group.visible = false;
          ctx.dropBeacon.visible = false;
        },
        update: function (t, dt, ctx) {
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4);
          const gy = M.surfaceAt(120, -196);
          return M.cam(
            M.lerp(78, 96, p), gy + M.lerp(28, 14, p), M.lerp(-236, -219, p),
            118, gy + 2, -194, M.lerp(50, 55, p), M.lerp(0.05, -0.02, p)
          );
        }
      },
      {
        id: 'suitcaseLoad', start: 4.4, end: 8.6,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.suitcase.visible = true;
          ctx.redneck.group.visible = true;
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.dropBeacon.visible = false;
        },
        update: function (t, dt, ctx) {
          const p = M.smooth(t / 4.2);
          const gy = M.surfaceAt(121, -192);
          const x = M.lerp(123.4, 99.1, p);
          const z = M.lerp(-193.2, -174.0, p);
          ctx.suitcase.position.set(x, gy + 1.05 + Math.sin(p * Math.PI) * 0.25, z);
          ctx.suitcase.rotation.y = p * 0.5;
          const rx = M.lerp(123.6, 121.8, p);
          const rz = M.lerp(-193.4, -190.2, p);
          M.placeGround(ctx.redneck.group, rx, rz, Math.atan2(99.4 - rx, -173.4 - rz), 0);
          ctx.redneck.setMoving(p < 0.95);
          ctx.redneck.update(dt);
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2);
          const gy = M.surfaceAt(120, -193);
          return M.cam(
            M.lerp(116, 109, p), gy + M.lerp(2.1, 2.9, p), M.lerp(-185, -181, p),
            M.lerp(122, 114, p), gy + 1.25, M.lerp(-193, -190, p), M.lerp(46, 39, p), M.lerp(-0.03, 0.03, p)
          );
        }
      },
      {
        id: 'portRoadDrive', start: 8.6, end: 13.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.suitcase.visible = false; ctx.redneck.group.visible = false;
          ctx.hero.group.visible = true;
          ctx.driver.reset(24);
        },
        update: function (t, dt, ctx) {
          const pose = ctx.driver.update(dt, 23);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.3) * 0.03 });
          M.animateVehicle(ctx.hero, ctx.time, 23);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4);
          return M.tracking(ctx.hero, M.lerp(12.5, 8.5, p), M.lerp(3.8, 2.4, p), M.lerp(3.6, -3.4, p), 10, M.lerp(58, 48, p));
        }
      },
      {
        id: 'labDrop', start: 13.0, end: 17.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.suitcase.visible = true;
          ctx.redneck.group.visible = false;
          ctx.hero.group.visible = true;
          ctx.dropBeacon.visible = true;
          const spot = ctx.houseSpot;
          // Stop the courier truck in the front yard, south of the house and
          // clear of the fenced backyard pool fence.
          M.placeGround(ctx.hero, spot.x, spot.z - 3.4, 0, 0);
        },
        update: function (t, dt, ctx) {
          const spot = ctx.houseSpot, p = M.smooth(t / 4.4);
          const gy = M.surfaceAt(spot.x, spot.z);
          const x = spot.x + Math.sin(p * Math.PI) * 0.25;
          const z = M.lerp(spot.z - 1.8, spot.z + 1.2, p);
          ctx.suitcase.position.set(x, gy + 1.05 + Math.sin(p * Math.PI) * 0.12, z);
          ctx.suitcase.rotation.y = p * 0.8;
          ctx.dropBeacon.rotation.y = ctx.time * 0.7;
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4), spot = ctx.houseSpot;
          const gy = M.surfaceAt(spot.x, spot.z);
          return M.cam(
            spot.x + M.lerp(9.5, 5.2, p), gy + M.lerp(5.2, 2.8, p), spot.z - M.lerp(10.5, 6.2, p),
            spot.x + 0.2, gy + 1.4, spot.z + 1.8, M.lerp(56, 45, p), 0
          );
        }
      },
      {
        id: 'gameplayStart', start: 17.4, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.suitcase.visible = false;
          ctx.redneck.group.visible = false;
          ctx.dropBeacon.visible = false;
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
      { start: 0.6, end: 4.1, kicker: 'PORT CITY · RIVER PORT ROAD', title: 'PRECURSOR SUITCASE', sub: 'CARTEL DEL SOL · CHINESE IMPORT · EAST COAST SUPPLY' },
      { start: 17.7, end: 20.6, kicker: 'COURIER MODE', title: 'PORT CITY PRECURSOR RUN', sub: 'LOAD AT THE BERTH · DELIVER TO THE LAB' }
    ],
    captions: [
      { start: 0.8, end: 4.1, speaker: 'Port Manifest', text: 'One suitcase of Cartel del Sol’s MAQ-25 precursor just cleared the container berth.' },
      { start: 5.0, end: 8.3, speaker: 'Dock Worker', text: 'Careful with that case. One trip is all it takes to wake up the whole East Coast.' },
      { start: 9.2, end: 12.7, speaker: 'Dispatch', text: 'Take River Port Road back under Main Street Bridge and straight to Harbor Realty’s current empty for-sale house.' },
      { start: 13.8, end: 17.0, speaker: 'Lab Chemist', text: 'The lab never stays in the same house twice. Drive it to the marked cone.' },
      { start: 17.7, end: 20.8, speaker: 'Dispatch', text: 'You are in the pickup. Pass the port gate, load the Chinese precursor at Port City and take River Port Road to the lab house.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
