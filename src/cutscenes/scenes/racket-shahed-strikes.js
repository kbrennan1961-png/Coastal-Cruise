/* Protection Racket: Shahed Collection Call - two-time deadbeats get a drone visit. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'racket-shahed-strikes';
  const DURATION = 22.0;

  function makeShahed(parent, name) {
    const g = new THREE.Group();
    g.name = name || 'CutsceneShahed136';
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([
      -3.4, 0, -2.5, 3.4, 0, -2.5, 0, 0, 3.6
    ], 3));
    wingGeo.setIndex([0, 1, 2]);
    wingGeo.computeVertexNormals();
    const wing = new THREE.Mesh(wingGeo, new THREE.MeshLambertMaterial({
      color: 0x70797a, side: THREE.DoubleSide, flatShading: true
    }));
    g.add(wing);
    M.box(g, 0.62, 0.38, 4.8, 0x3f484a, 0, 0.08, 0.15);
    M.box(g, 0.28, 0.16, 2.2, 0x9a8f72, 0, 0.3, 0.55);
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 1.2, 8),
      new THREE.MeshLambertMaterial({ color: 0x242b2d, flatShading: true }));
    engine.rotation.x = Math.PI / 2;
    engine.position.set(0, 0.02, -2.35);
    g.add(engine);
    [-1, 1].forEach(function (side) {
      const fin = M.box(g, 0.1, 0.85, 1.1, 0x3f484a, side * 1.15, 0.42, -1.95);
      fin.rotation.z = side * 0.16;
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 5, 4),
        new THREE.MeshBasicMaterial({ color: side < 0 ? 0xe64b43 : 0x66dd88 }));
      lamp.position.set(side * 3.0, 0.08, -1.9);
      g.add(lamp);
      M.box(g, 1.05, 0.02, 0.38, 0xf2efe4, side * 1.55, 0.04, 0.7);
      M.box(g, 1.05, 0.02, 0.12, 0x2149a8, side * 1.55, 0.045, 0.61);
      M.box(g, 1.05, 0.02, 0.12, 0xc23a2f, side * 1.55, 0.045, 0.79);
    });
    g.scale.setScalar(1.25);
    return M.adopt(parent, g, g.name);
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
      const stage = ctx.stage = M.stage(api, 'ProtectionShahedStrikesBriefing');
      ctx.route = M.roadRoute([
        [c.vehiclePose.x, c.vehiclePose.z],
        [c.targets[0].x, c.targets[0].z],
        [c.targets[1].x, c.targets[1].z],
        [c.targets[2].x, c.targets[2].z]
      ]);
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'MajorNechaevCommandSedan');
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.nechaev = M.nechaev(stage, 'MajorNechaev', { clip: 'Idle' });
      ctx.droneA = makeShahed(stage, 'Shahed136_A');
      ctx.droneB = makeShahed(stage, 'Shahed136_B');
      ctx.droneA.visible = false; ctx.droneB.visible = false;
      ctx.block = { x: c.targets[0].strikeX, z: c.targets[0].strikeZ };
      ctx.driver = M.routeDriver(ctx.route, { lane: 'auto' });
      ctx.driver.reset(0);
      ctx.exploded = false;
      M.finish(stage);
    },
    shots: [
      {
        id: 'orderStrike', start: 0, end: 4.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.nechaev.group.visible = true;
          ctx.droneA.visible = false; ctx.droneB.visible = false;
          ctx.exploded = false;
          const w = ctx.cfg.vehiclePose;
          M.placeGround(ctx.nechaev.group, w.x - 1.1, w.z + 2.2, 0.35, 0);
        },
        update: function (t, dt, ctx) {
          ctx.nechaev.update(dt);
          // Nechaev's phone glows red as he confirms the two-strike order.
          const w = ctx.cfg.vehiclePose;
          const gy = M.surfaceAt(w.x, w.z);
          if (!ctx.orderGlow) {
            ctx.orderGlow = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 5),
              new THREE.MeshBasicMaterial({ color: 0xff3a2e, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
            ctx.stage.add(ctx.orderGlow);
          }
          ctx.orderGlow.position.set(w.x - 0.7, gy + 1.25, w.z + 2.35);
          ctx.orderGlow.visible = true;
          ctx.orderGlow.material.opacity = 0.4 + Math.sin(ctx.time * 7) * 0.2;
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2), w = ctx.cfg.vehiclePose;
          const gy = M.surfaceAt(w.x, w.z);
          return M.cam(
            M.lerp(w.x + 4.6, w.x + 2.4, p), gy + M.lerp(2.1, 1.85, p), M.lerp(w.z + 6.2, w.z + 4.0, p),
            w.x - 0.8, gy + 1.45, w.z + 2.3, M.lerp(46, 37, p), M.lerp(-0.02, 0.03, p)
          );
        }
      },
      {
        id: 'shahedReveal', start: 4.2, end: 8.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.nechaev.group.visible = false;
          ctx.hero.group.visible = false;
          ctx.droneA.visible = true; ctx.droneB.visible = true;
          if (ctx.orderGlow) ctx.orderGlow.visible = false;
        },
        update: function (t, dt, ctx) {
          const p = t / 4.2;
          const a = ctx.droneA, b = ctx.droneB;
          const x = M.lerp(-40, 96, p), z = M.lerp(-30, 35, p);
          const y = M.surfaceAt(x, z) + 34 + Math.sin(p * Math.PI) * 5;
          a.position.set(x, y, z);
          a.lookAt(x + 15, y - 2, z + 15);
          b.position.set(x - 8, y + 2, z - 7);
          b.lookAt(x + 10, y, z + 9);
          a.rotation.z = Math.sin(t * 3.2) * 0.12;
          b.rotation.z = Math.sin(t * 3.2 + 1.1) * 0.12;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2), d = ctx.droneA;
          const gy = d.position.y;
          return M.cam(
            d.position.x - M.lerp(9, 13, p), gy + M.lerp(2.0, 4.4, p), d.position.z - M.lerp(16, 11, p),
            d.position.x + 8, gy - 1, d.position.z + 12, M.lerp(55, 44, p), M.lerp(0.04, -0.03, p)
          );
        }
      },
      {
        id: 'goldenDragonImpact', start: 8.4, end: 12.8,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.nechaev.group.visible = true;
          ctx.hero.group.visible = true;
          const b = ctx.block, p = ctx.cfg.targets[0];
          M.placeGround(ctx.nechaev.group, p.x + 10, p.z - 9, 0.5, 0);
          M.placeGround(ctx.hero, p.x + 12, p.z - 11, 0.6, 0);
          ctx.droneA.visible = true; ctx.droneB.visible = true;
        },
        update: function (t, dt, ctx) {
          const p = Math.min(1, t / 2.25);
          const b = ctx.block;
          const gy = M.surfaceAt(b.x, b.z);
          ctx.nechaev.update(dt);
          const e = p * p;
          ctx.droneA.visible = p < 1;
          ctx.droneB.visible = p < 0.82;
          ctx.droneA.position.set(M.lerp(b.x - 46, b.x, e), M.lerp(gy + 55, gy + 3, e), M.lerp(b.z - 38, b.z, e));
          ctx.droneA.lookAt(b.x, gy + 2, b.z);
          ctx.droneB.position.set(M.lerp(b.x - 60, b.x - 8, e), M.lerp(gy + 62, gy + 18, e), M.lerp(b.z - 45, b.z - 6, e));
          ctx.droneB.lookAt(b.x - 8, gy + 18, b.z - 6);
          if (!ctx.exploded && p >= 1) {
            ctx.exploded = true;
            if (CC.MissionManager && CC.MissionManager.spawnBoom) {
              CC.MissionManager.spawnBoom(b.x, gy + 3.2, b.z, 18, 'structure');
            }
            if (CC.Audio && CC.Audio.explosion) CC.Audio.explosion();
            if (ctx.droneB) ctx.droneB.visible = false;
          }
          ctx.hero.group.position.y = M.surfaceAt(ctx.hero.group.position.x, ctx.hero.group.position.z) +
            (ctx.exploded ? Math.sin((t - 2.25) * 22) * Math.max(0, 0.22 - (t - 2.25) * 0.15) : 0);
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4), b = ctx.block;
          const gy = M.surfaceAt(b.x, b.z);
          const shake = ctx.exploded ? Math.sin(t * 34) * 0.16 * Math.max(0, 1 - (t - 2.25) * 0.45) : 0;
          return M.cam(
            b.x + M.lerp(26, 20, p) + shake, gy + M.lerp(12, 8, p) + shake * 0.5, b.z + M.lerp(34, 26, p),
            b.x, gy + 4.5, b.z, M.lerp(52, 44, p), M.lerp(-0.04, 0.05, p)
          );
        }
      },
      {
        id: 'nextTargetDrive', start: 12.8, end: 17.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.nechaev.group.visible = false;
          ctx.droneA.visible = false; ctx.droneB.visible = false;
          if (ctx.orderGlow) ctx.orderGlow.visible = false;
          ctx.hero.group.visible = true;
          ctx.driver.reset(0);
        },
        update: function (t, dt, ctx) {
          const pose = ctx.driver.update(dt, 18.5);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.6) * 0.025 });
          M.animateVehicle(ctx.hero, ctx.time, 18);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.6);
          return M.tracking(ctx.hero, M.lerp(12.5, 8.8, p), M.lerp(3.4, 2.2, p), M.lerp(-3.4, 3.0, p), 11, M.lerp(57, 46, p));
        }
      },
      {
        id: 'gameplayStart', start: 17.4, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.nechaev.group.visible = false;
          ctx.droneA.visible = false; ctx.droneB.visible = false;
          if (ctx.orderGlow) ctx.orderGlow.visible = false;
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
      { start: 0.6, end: 4.0, kicker: 'TWO PAYMENTS MISSED', title: 'SHAHED COLLECTION CALL', sub: 'SHAHED-136 · CHANGE THEIR MIND' },
      { start: 17.6, end: 21.6, kicker: 'COURIER MODE', title: 'SHAHED COLLECTION CALL', sub: 'DESIGNATE 3 DEADBEAT BUSINESSES' }
    ],
    captions: [
      { start: 0.8, end: 4.0, speaker: 'Major Nechaev', text: 'Two payments missed. Talking is over. Send the Shahed-136.' },
      { start: 4.8, end: 8.1, speaker: 'Strike Control', text: 'Shahed-136 airborne. Terminal guidance locked on the deadbeat business.' },
      { start: 9.0, end: 12.5, speaker: 'Strike Control', text: 'Impact confirmed. The next deadbeat gets the same message.' },
      { start: 13.5, end: 16.8, speaker: 'Major Nechaev', text: 'Every business pays $100 a week. Two misses and I stop asking politely.' },
      { start: 17.7, end: 21.5, speaker: 'Major Nechaev', text: 'You are in the command sedan. Mark each deadbeat business for the Shahed-136.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
