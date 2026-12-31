/* Smuggling Sub: Beakon Trawler Pickup - shadow submarine loads tainted contraband from Beakon fishing boats. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'sub-beakon-pickup';
  const DURATION = 20.5;

  function makeTaintedCrate(parent, name) {
    const g = new THREE.Group();
    M.box(g, 1.2, 0.92, 1.2, 0x176f46, 0, 0.46, 0);
    M.box(g, 1.26, 0.1, 1.26, 0x0f3f2a, 0, 0.95, 0);
    M.box(g, 0.26, 0.16, 1.27, 0x57f0ff, 0, 0.56, 0);
    M.box(g, 0.62, 0.1, 0.16, 0x9cf46c, 0, 0.82, 0.61);
    const glow = new THREE.Mesh(
      new THREE.BoxGeometry(1.46, 1.2, 1.46),
      new THREE.MeshBasicMaterial({
        color: 0x35e8ff, transparent: true, opacity: 0.16,
        depthWrite: false, blending: THREE.AdditiveBlending
      })
    );
    glow.position.y = 0.5;
    g.add(glow);
    return M.adopt(parent, g, name || 'TaintedCargoCrate');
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
      const stage = ctx.stage = M.stage(api, 'SubBeakonPickupBriefing');
      ctx.hero = M.vehicle(stage, c.vehicleKey, null, 'ShadowSmugglingSubPickup');
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.boatA = M.model(stage, 'createSmallBoatMesh', [c.boats[0].color], 'BeakonTrawlerA');
      ctx.boatB = M.model(stage, 'createSmallBoatMesh', [c.boats[1].color], 'BeakonTrawlerB');
      M.placeWater(ctx.boatA, { x: c.boats[0].x, z: c.boats[0].z, h: c.boats[0].heading }, 0, 0.16);
      M.placeWater(ctx.boatB, { x: c.boats[1].x, z: c.boats[1].z, h: c.boats[1].heading }, 0, 0.16);
      ctx.crateA = makeTaintedCrate(ctx.boatA, 'TrawlerAContraband');
      ctx.crateA.scale.setScalar(0.55); ctx.crateA.position.set(0, 0.86, -0.9);
      ctx.crateB = makeTaintedCrate(ctx.boatB, 'TrawlerBContraband');
      ctx.crateB.scale.setScalar(0.55); ctx.crateB.position.set(0, 0.86, -0.9);
      ctx.handoff = makeTaintedCrate(stage, 'TrawlerHandoffCrate');
      ctx.handoff.scale.setScalar(0.5);
      ctx.beaconA = M.beacon(stage, c.boats[0].x, c.boats[0].z, 0xffd500, 2.8, true);
      ctx.beaconB = M.beacon(stage, c.boats[1].x, c.boats[1].z, 0xffd500, 2.8, true);
      M.finish(stage);
    },
    shots: [
      {
        id: 'beakonWaters', start: 0, end: 4.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          ctx.boatA.visible = true; ctx.boatB.visible = true;
          ctx.crateA.visible = true; ctx.crateB.visible = true;
          ctx.handoff.visible = false;
          ctx.beaconA.visible = true; ctx.beaconB.visible = true;
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg;
          M.place(ctx.hero, c.vehiclePose, ctx.time, { bob: Math.sin(ctx.time * 1.2) * 0.06, roll: Math.sin(ctx.time * 0.9) * 0.02 });
          M.placeWater(ctx.boatA, { x: c.boats[0].x, z: c.boats[0].z, h: c.boats[0].heading }, ctx.time, 0.16,
            Math.sin(ctx.time * 1.35) * 0.08, 0, Math.sin(ctx.time * 1.05) * 0.03);
          M.placeWater(ctx.boatB, { x: c.boats[1].x, z: c.boats[1].z, h: c.boats[1].heading }, ctx.time, 0.16,
            Math.sin(ctx.time * 1.4 + 1.2) * 0.08, 0, Math.sin(ctx.time * 1.1 + 0.6) * 0.03);
          ctx.beaconA.rotation.y = ctx.time * 0.4; ctx.beaconB.rotation.y = ctx.time * 0.4;
        },
        camera: function (t, shot, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.2);
          const mx = (c.vehiclePose.x + c.boats[0].x) * 0.5, mz = (c.vehiclePose.z + c.boats[0].z) * 0.5;
          const wy = M.waterAt(mx, mz, ctx.time, 0.2);
          return M.cam(
            mx + M.lerp(-50, -32, p), wy + M.lerp(25, 13, p), mz + M.lerp(-38, -22, p),
            mx + 10, wy + 2.2, mz + 10, M.lerp(55, 49, p), M.lerp(-0.02, 0.02, p)
          );
        }
      },
      {
        id: 'trawlerAApproach', start: 4.2, end: 8.6,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.boatA.visible = true; ctx.boatB.visible = false;
          ctx.crateA.visible = true; ctx.handoff.visible = false;
          ctx.beaconA.visible = true; ctx.beaconB.visible = false;
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.4);
          const b = c.boats[0];
          const sx = c.vehiclePose.x, sz = c.vehiclePose.z;
          const ex = b.x + 17, ez = b.z + 12;
          const x = M.lerp(sx, ex, p), z = M.lerp(sz, ez, p);
          const h = Math.atan2(b.x - x, b.z - z);
          M.place(ctx.hero, { x: x, z: z, h: h }, ctx.time, { bob: Math.sin(ctx.time * 1.5) * 0.06, roll: Math.sin(ctx.time * 1.1) * 0.025 });
          M.placeWater(ctx.boatA, { x: b.x, z: b.z, h: b.heading }, ctx.time, 0.16,
            Math.sin(ctx.time * 1.35) * 0.08, 0, Math.sin(ctx.time * 1.05) * 0.03);
          ctx.beaconA.rotation.y = ctx.time * 0.45;
        },
        camera: function (t, shot, ctx) {
          const b = ctx.cfg.boats[0], p = M.smooth(t / 4.4);
          const wy = M.waterAt(b.x, b.z, ctx.time, 0.2);
          return M.cam(
            b.x + M.lerp(20, 12, p), wy + M.lerp(7.5, 4.6, p), b.z + M.lerp(22, 13, p),
            b.x + M.lerp(6, 2, p), wy + 1.7, b.z + M.lerp(5, 1, p), M.lerp(54, 47, p), 0
          );
        }
      },
      {
        id: 'cargoFromTrawler', start: 8.6, end: 13.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          const b = ctx.cfg.boats[0];
          ctx.boatA.visible = true; ctx.boatB.visible = false;
          ctx.crateA.visible = false; ctx.handoff.visible = true;
          ctx.beaconA.visible = false; ctx.beaconB.visible = false;
          M.place(ctx.hero, { x: b.x + 17, z: b.z + 12, h: Math.atan2(-17, -12) }, 0, {});
        },
        update: function (t, dt, ctx) {
          const b = ctx.cfg.boats[0], p = M.smooth(t / 4.8);
          M.place(ctx.hero, { x: b.x + 17, z: b.z + 12, h: Math.atan2(-17, -12) }, ctx.time,
            { bob: Math.sin(ctx.time * 1.5) * 0.06, roll: Math.sin(ctx.time * 1.1) * 0.02 });
          M.placeWater(ctx.boatA, { x: b.x, z: b.z, h: b.heading }, ctx.time, 0.16,
            Math.sin(ctx.time * 1.35) * 0.08, 0, Math.sin(ctx.time * 1.05) * 0.03);
          const wy = M.waterAt(b.x, b.z, ctx.time, 0.2);
          const bx = b.x + Math.sin(b.heading) * -0.9;
          const bz = b.z + Math.cos(b.heading) * -0.9;
          const hx = b.x + 10, hz = b.z + 7;
          const q = M.smooth(p);
          const cx = M.lerp(bx, hx, q), cz = M.lerp(bz, hz, q);
          const cy = wy + 0.9 + Math.sin(q * Math.PI) * 3.2 + q * 0.35;
          ctx.handoff.position.set(cx, cy, cz);
          ctx.handoff.rotation.y = q * 0.9;
          ctx.handoff.rotation.z = Math.sin(q * Math.PI) * 0.18;
        },
        camera: function (t, shot, ctx) {
          const b = ctx.cfg.boats[0], p = M.smooth(t / 4.8);
          const wy = M.waterAt(b.x, b.z, ctx.time, 0.2);
          return M.cam(
            b.x + M.lerp(10, 15, p), wy + M.lerp(4.2, 7.0, p), b.z + M.lerp(13, 17, p),
            b.x + M.lerp(4, 7, p), wy + 1.7, b.z + M.lerp(2, 5, p), M.lerp(47, 52, p), M.lerp(0.02, -0.02, p)
          );
        }
      },
      {
        id: 'trawlerBApproach', start: 13.4, end: 17.6,
        enter: function (ctx) {
          K.hidePed(ctx);
          const b = ctx.cfg.boats[1];
          ctx.boatA.visible = false; ctx.boatB.visible = true;
          ctx.crateA.visible = false; ctx.crateB.visible = true; ctx.handoff.visible = true;
          ctx.beaconA.visible = false; ctx.beaconB.visible = true;
          M.place(ctx.hero, { x: b.x + 16, z: b.z - 10, h: Math.atan2(-16, 10) }, 0, {});
        },
        update: function (t, dt, ctx) {
          const b = ctx.cfg.boats[1], p = M.smooth(t / 4.2);
          M.place(ctx.hero, { x: b.x + 16, z: b.z - 10, h: Math.atan2(-16, 10) }, ctx.time,
            { bob: Math.sin(ctx.time * 1.5) * 0.06, roll: Math.sin(ctx.time * 1.1) * 0.02 });
          M.placeWater(ctx.boatB, { x: b.x, z: b.z, h: b.heading }, ctx.time, 0.16,
            Math.sin(ctx.time * 1.4 + 1.2) * 0.08, 0, Math.sin(ctx.time * 1.1 + 0.6) * 0.03);
          const wy = M.waterAt(b.x, b.z, ctx.time, 0.2);
          const bx = b.x + Math.sin(b.heading) * -0.9;
          const bz = b.z + Math.cos(b.heading) * -0.9;
          const q = M.smooth(M.clamp((p - 0.2) / 0.7, 0, 1));
          ctx.handoff.position.set(M.lerp(bx, b.x + 11, q), wy + 0.9 + Math.sin(q * Math.PI) * 2.8 + q * 0.3, M.lerp(bz, b.z - 7, q));
          ctx.handoff.rotation.y = q * 0.8;
          ctx.beaconB.rotation.y = ctx.time * 0.45;
        },
        camera: function (t, shot, ctx) {
          const b = ctx.cfg.boats[1], p = M.smooth(t / 4.2);
          const wy = M.waterAt(b.x, b.z, ctx.time, 0.2);
          return M.cam(
            b.x + M.lerp(26, 18, p), wy + M.lerp(12, 6.5, p), b.z + M.lerp(-26, -17, p),
            b.x + 2, wy + 1.8, b.z, M.lerp(55, 48, p), M.lerp(0.02, -0.02, p)
          );
        }
      },
      {
        id: 'gameplayStart', start: 17.6, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.boatA.visible = false; ctx.boatB.visible = false;
          ctx.crateA.visible = false; ctx.crateB.visible = false; ctx.handoff.visible = false;
          ctx.beaconA.visible = false; ctx.beaconB.visible = false;
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
        },
        update: function (t, dt, ctx) {
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.animateVehicle(ctx.hero, 0, 0);
        },
        camera: function (t, shot, ctx) {
          return M.vehicleCamera(ctx.hero, t, shot.end - shot.start);
        }
      }
    ],
    titleCards: [
      { start: 0.6, end: 4.0, kicker: 'SHADOW FLEET · BEAKON SEAFOOD', title: 'TRAWLER PICKUP', sub: 'SMUGGLING SUBMARINE · TWO TRAWLER RENDEZVOUS' },
      { start: 17.8, end: 20.2, kicker: 'SUBMARINE MODE', title: 'BEAKON TRAWLER PICKUP', sub: 'SURFACE · HOLD POSITION · LOAD TAINTED PRODUCT' }
    ],
    captions: [
      { start: 0.8, end: 4.0, speaker: 'Beakon Deck Boss', text: 'The fishing boats leave Beakon Seafood with a second, invisible catch.' },
      { start: 4.9, end: 8.2, speaker: 'Shadow Fleet', text: 'Submarine surfacing. Meet Trawler A and hold alongside her hull.' },
      { start: 9.2, end: 13.0, speaker: 'Beakon Deck Boss', text: 'Two crates of MAQ-25-tainted weed come off the first boat. Load them quiet.' },
      { start: 13.9, end: 17.2, speaker: 'Shadow Fleet', text: 'Trawler B is waiting further out. Same drill — match speed and take the cargo.' },
      { start: 17.9, end: 20.3, speaker: 'Shadow Fleet', text: 'You have the submarine. Surface at the yellow cones and hold position to load.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
