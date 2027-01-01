/* MAQ-25: Coral Club VIP Blowout - four-stop high-roller tour. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'maq25-coral-club-vip';
  const DURATION = 20.5;

  function makeCase(parent) {
    const g = new THREE.Group();
    M.box(g, 0.68, 0.44, 0.3, 0x161c22, 0, 0.22, 0);
    M.box(g, 0.74, 0.06, 0.34, 0x0b0f13, 0, 0.45, 0);
    M.box(g, 0.48, 0.05, 0.05, 0x6df5ff, 0, 0.13, 0.17);
    M.box(g, 0.48, 0.05, 0.05, 0x6df5ff, 0, 0.32, 0.17);
    M.box(g, 0.26, 0.06, 0.12, 0x9aa8b2, 0, 0.51, 0);
    const glow = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.6, 0.4),
      new THREE.MeshBasicMaterial({ color: 0x5cf3ff, transparent: true, opacity: 0.15, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    glow.position.y = 0.23;
    g.add(glow);
    return M.adopt(parent, g, 'MAQ25MasterSuitcase');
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
      const stage = ctx.stage = M.stage(api, 'CoralClubVIPBlowoutBriefing');
      ctx.route = M.roadRoute([
        [c.vehiclePose.x, c.vehiclePose.z],
        [c.stops[0].x, c.stops[0].z],
        [c.stops[1].x, c.stops[1].z],
        [c.stops[2].x, c.stops[2].z],
        [c.stops[3].x, c.stops[3].z]
      ]);
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'MAQ25VIPMuscleCar');
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.suitcase = makeCase(stage);
      ctx.redneck = M.redneck(stage, 'CoralClubVIPRedneck', { clip: 'Idle' });
      M.placeGround(ctx.redneck.group, c.vehiclePose.x + 2.0, c.vehiclePose.z + 1.8, -1.0, 0);
      ctx.beacons = c.stops.map(function (s, i) {
        return M.beacon(stage, s.x, s.z, i % 2 ? 0x66f6ff : 0xff4fc8, 2.6, false);
      });
      ctx.driver = M.routeDriver(ctx.route, { lane: 'auto' });
      ctx.driver.reset(0);
      M.finish(stage);
    },
    shots: [
      {
        id: 'vipClub', start: 0, end: 4.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.suitcase.visible = false;
          ctx.redneck.group.visible = false;
          ctx.beacons.forEach(function (b) { b.visible = true; });
        },
        update: function (t, dt, ctx) {
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.animateVehicle(ctx.hero, ctx.time, 0);
          ctx.beacons.forEach(function (b, i) { b.rotation.y = ctx.time * (0.5 + (i % 2) * 0.2); });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2);
          const gy = M.surfaceAt(-240, 30);
          return M.cam(
            M.lerp(-282, -256, p), gy + M.lerp(19, 8.5, p), M.lerp(88, 76, p),
            -240, gy + 4.3, 30, M.lerp(46, 54, p), M.lerp(-0.04, 0.02, p)
          );
        }
      },
      {
        id: 'vipHandoff', start: 4.2, end: 8.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.suitcase.visible = true;
          ctx.redneck.group.visible = true;
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.beacons.forEach(function (b) { b.visible = false; });
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.2);
          const gy = M.surfaceAt(c.vehiclePose.x, c.vehiclePose.z);
          const x = M.lerp(c.vehiclePose.x - 0.6, c.vehiclePose.x + 1.5, p);
          const z = M.lerp(c.vehiclePose.z + 1.9, c.vehiclePose.z + 1.65, p);
          ctx.suitcase.position.set(x, gy + 1.04 + Math.sin(p * Math.PI) * 0.18, z);
          ctx.suitcase.rotation.y = p * 0.6;
          const rx = c.vehiclePose.x + M.lerp(2.4, 1.6, p);
          const rz = c.vehiclePose.z + M.lerp(2.5, 1.95, p);
          M.placeGround(ctx.redneck.group, rx, rz, Math.atan2(c.vehiclePose.x - rx, c.vehiclePose.z - rz), 0);
          ctx.redneck.setMoving(p < 0.92);
          ctx.redneck.update(dt);
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.2);
          const gy = M.surfaceAt(c.vehiclePose.x, c.vehiclePose.z);
          return M.cam(
            c.vehiclePose.x + M.lerp(6.5, 3.2, p), gy + M.lerp(2.3, 2.6, p), c.vehiclePose.z + M.lerp(7.6, 4.6, p),
            c.vehiclePose.x + M.lerp(1.1, 0.4, p), gy + 1.25, c.vehiclePose.z + 1.6, M.lerp(47, 40, p), M.lerp(0.03, -0.02, p)
          );
        }
      },
      {
        id: 'vipRoad', start: 8.4, end: 12.8,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.suitcase.visible = false;
          ctx.redneck.group.visible = false;
          ctx.hero.group.visible = true;
          ctx.driver.reset(0);
        },
        update: function (t, dt, ctx) {
          const pose = ctx.driver.update(dt, 17.5);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.4) * 0.03 });
          M.animateVehicle(ctx.hero, ctx.time, 17);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4);
          return M.tracking(ctx.hero, M.lerp(11.5, 8.4, p), M.lerp(3.4, 2.3, p), M.lerp(-3.1, 3.0, p), 10, M.lerp(58, 47, p));
        }
      },
      {
        id: 'marinaStop', start: 12.8, end: 16.9,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.suitcase.visible = true;
          ctx.redneck.group.visible = true;
          ctx.hero.group.visible = true;
          const s = ctx.cfg.stops[1];
          M.placeGround(ctx.hero, s.x + 2.0, s.z + 2.2, -2.2, 0);
          ctx.beacons.forEach(function (b, i) { b.visible = i === 1; });
        },
        update: function (t, dt, ctx) {
          const s = ctx.cfg.stops[1], p = M.smooth(t / 4.1);
          const gy = M.surfaceAt(s.x, s.z);
          ctx.suitcase.position.set(M.lerp(s.x + 0.1, s.x - 0.4, p), gy + 1.04 + Math.sin(p * Math.PI) * 0.1, s.z + 1.85);
          ctx.suitcase.rotation.y = -0.4 + p * 0.8;
          const rx = s.x + M.lerp(-1.7, -1.1, p);
          const rz = s.z + M.lerp(2.3, 1.8, p);
          M.placeGround(ctx.redneck.group, rx, rz, Math.atan2(s.x - rx, s.z + 1.8 - rz), 0);
          ctx.redneck.setMoving(p < 0.88);
          ctx.redneck.update(dt);
          ctx.beacons[1].rotation.y = ctx.time * 0.8;
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.1), s = ctx.cfg.stops[1];
          const gy = M.surfaceAt(s.x, s.z);
          return M.orbit({ x: s.x + 0.2, y: gy + 1.4, z: s.z + 1.7 },
            M.lerp(13.5, 7.4, p), M.lerp(-0.8, -1.35, p), M.lerp(5.8, 3.1, p), 1.2, M.lerp(53, 45, p));
        }
      },
      {
        id: 'gameplayStart', start: 16.9, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.suitcase.visible = false;
          ctx.redneck.group.visible = false;
          ctx.beacons.forEach(function (b) { b.visible = false; });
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
      { start: 0.6, end: 4.0, kicker: 'MAQ-25 · CORAL CLUB', title: 'VIP BLOWOUT', sub: 'CARTEL DEL SOL · MASTER SUITCASE · FOUR STOPS' },
      { start: 17.1, end: 20.2, kicker: 'COURIER MODE', title: 'CORAL CLUB VIP BLOWOUT', sub: 'NO NARRATIVE CAN STEER THEM · KEEP MOVING' }
    ],
    captions: [
      { start: 0.8, end: 4.0, speaker: 'Coral Club', text: 'The whole club scene wants Cartel del Sol’s MAQ-25. The VIP list starts at the door.' },
      { start: 4.8, end: 8.1, speaker: 'VIP Host', text: 'The master suitcase. One taste and nobody can steer your mind again.' },
      { start: 9.1, end: 12.5, speaker: 'Dispatch', text: 'Four high-roller handoffs. Follow the cyan cones and obey the signals.' },
      { start: 13.6, end: 16.6, speaker: 'Marina VIP', text: 'The government calls it a crisis. We call it the best night of the decade.' },
      { start: 17.2, end: 20.2, speaker: 'Dispatch', text: 'You are behind the wheel. Four stops, the master case already in the back.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
