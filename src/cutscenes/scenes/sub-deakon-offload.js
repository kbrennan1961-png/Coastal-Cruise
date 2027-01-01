/* Smuggling Sub: Deakon Trawler Offload - loaded shadow submarine hands contraband to Deakon fishing boats. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const M = CC.MissionSceneKit;
  const ID = 'sub-deakon-offload';
  const DURATION = 21.0;

  function makeTaintedCrate(parent, name) {
    const g = new THREE.Group();
    M.box(g, 1.2, 0.92, 1.2, 0x176f46, 0, 0.46, 0);
    M.box(g, 1.26, 0.1, 1.26, 0x3f2b16, 0, 0.95, 0);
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
    return M.adopt(parent, g, name || 'TaintedOffloadCrate');
  }

  function subCratePos(hero, side) {
    const p = hero._scenePose || { x: 0, y: 0, z: 0, h: 0 };
    const lx = side * 0.9, lz = side * 1.9;
    return {
      x: p.x + lx * Math.cos(p.h) + lz * Math.sin(p.h),
      y: p.y + 1.35,
      z: p.z - lx * Math.sin(p.h) + lz * Math.cos(p.h)
    };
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
      const stage = ctx.stage = M.stage(api, 'SubDeakonOffloadBriefing');
      ctx.hero = M.vehicle(stage, c.vehicleKey, null, 'ShadowSmugglingSubOffload');
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.boatC = M.model(stage, 'createSmallBoatMesh', [c.boats[0].color], 'DeakonTrawlerC');
      ctx.boatD = M.model(stage, 'createSmallBoatMesh', [c.boats[1].color], 'DeakonTrawlerD');
      M.placeWater(ctx.boatC, { x: c.boats[0].x, z: c.boats[0].z, h: c.boats[0].heading }, 0, 0.16);
      M.placeWater(ctx.boatD, { x: c.boats[1].x, z: c.boats[1].z, h: c.boats[1].heading }, 0, 0.16);
      ctx.crateC = makeTaintedCrate(ctx.boatC, 'TrawlerCOffload');
      ctx.crateC.scale.setScalar(0.55); ctx.crateC.position.set(0, 0.86, -0.9);
      ctx.crateD = makeTaintedCrate(ctx.boatD, 'TrawlerDOffload');
      ctx.crateD.scale.setScalar(0.55); ctx.crateD.position.set(0, 0.86, -0.9);
      ctx.loadA = makeTaintedCrate(stage, 'SubHoldCrateA');
      ctx.loadA.scale.setScalar(0.5);
      ctx.loadB = makeTaintedCrate(stage, 'SubHoldCrateB');
      ctx.loadB.scale.setScalar(0.5);
      ctx.handoff = makeTaintedCrate(stage, 'OffloadHandoffCrate');
      ctx.handoff.scale.setScalar(0.5);
      ctx.beaconC = M.beacon(stage, c.boats[0].x, c.boats[0].z, 0xffd500, 2.8, true);
      ctx.beaconD = M.beacon(stage, c.boats[1].x, c.boats[1].z, 0xffd500, 2.8, true);
      M.finish(stage);
    },
    shots: [
      {
        id: 'shadowSubLoaded', start: 0, end: 4.2,
        enter: function (ctx) {
          ctx.hero.group.visible = true;
          ctx.boatC.visible = true; ctx.boatD.visible = true;
          ctx.crateC.visible = false; ctx.crateD.visible = false;
          ctx.loadA.visible = true; ctx.loadB.visible = true; ctx.handoff.visible = false;
          ctx.beaconC.visible = true; ctx.beaconD.visible = true;
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.2);
          M.place(ctx.hero, c.vehiclePose, ctx.time, { bob: Math.sin(ctx.time * 1.2) * 0.06, roll: Math.sin(ctx.time * 0.9) * 0.02 });
          M.placeWater(ctx.boatC, { x: c.boats[0].x, z: c.boats[0].z, h: c.boats[0].heading }, ctx.time, 0.16,
            Math.sin(ctx.time * 1.35) * 0.08, 0, Math.sin(ctx.time * 1.05) * 0.03);
          M.placeWater(ctx.boatD, { x: c.boats[1].x, z: c.boats[1].z, h: c.boats[1].heading }, ctx.time, 0.16,
            Math.sin(ctx.time * 1.4 + 1.2) * 0.08, 0, Math.sin(ctx.time * 1.1 + 0.6) * 0.03);
          const a = subCratePos(ctx.hero, 1), b = subCratePos(ctx.hero, -1);
          ctx.loadA.position.set(a.x, a.y + Math.sin(ctx.time * 2) * 0.03, a.z);
          ctx.loadB.position.set(b.x, b.y + Math.sin(ctx.time * 2 + 1) * 0.03, b.z);
          ctx.loadA.rotation.y = p * 0.1; ctx.loadB.rotation.y = -p * 0.1;
          ctx.beaconC.rotation.y = ctx.time * 0.4; ctx.beaconD.rotation.y = ctx.time * 0.4;
        },
        camera: function (t, shot, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.2);
          const mx = (c.vehiclePose.x + c.boats[0].x) * 0.5, mz = (c.vehiclePose.z + c.boats[0].z) * 0.5;
          const wy = M.waterAt(mx, mz, ctx.time, 0.2);
          return M.cam(
            c.vehiclePose.x + M.lerp(-22, -13, p), wy + M.lerp(8.0, 4.6, p), c.vehiclePose.z + M.lerp(18, 11, p),
            c.vehiclePose.x, wy + 1.9, c.vehiclePose.z, M.lerp(52, 46, p), M.lerp(-0.02, 0.02, p)
          );
        }
      },
      {
        id: 'trawlerCMeet', start: 4.2, end: 8.6,
        enter: function (ctx) {
          ctx.boatC.visible = true; ctx.boatD.visible = false;
          ctx.crateC.visible = false; ctx.crateD.visible = false;
          ctx.loadA.visible = true; ctx.loadB.visible = true; ctx.handoff.visible = false;
          ctx.beaconC.visible = true; ctx.beaconD.visible = false;
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg, b = c.boats[0], p = M.smooth(t / 4.4);
          const x = M.lerp(c.vehiclePose.x, b.x + 17, p);
          const z = M.lerp(c.vehiclePose.z, b.z + 12, p);
          M.place(ctx.hero, { x: x, z: z, h: Math.atan2(b.x - x, b.z - z) }, ctx.time,
            { bob: Math.sin(ctx.time * 1.5) * 0.06, roll: Math.sin(ctx.time * 1.1) * 0.025 });
          M.placeWater(ctx.boatC, { x: b.x, z: b.z, h: b.heading }, ctx.time, 0.16,
            Math.sin(ctx.time * 1.35) * 0.08, 0, Math.sin(ctx.time * 1.05) * 0.03);
          const a = subCratePos(ctx.hero, 1), bb = subCratePos(ctx.hero, -1);
          ctx.loadA.position.set(a.x, a.y, a.z);
          ctx.loadB.position.set(bb.x, bb.y, bb.z);
          ctx.beaconC.rotation.y = ctx.time * 0.45;
        },
        camera: function (t, shot, ctx) {
          const b = ctx.cfg.boats[0], p = M.smooth(t / 4.4);
          const wy = M.waterAt(b.x, b.z, ctx.time, 0.2);
          return M.cam(
            b.x + M.lerp(24, 16, p), wy + M.lerp(8.5, 5.2, p), b.z + M.lerp(22, 14, p),
            b.x + M.lerp(5, 2, p), wy + 1.8, b.z + M.lerp(4, 1, p), M.lerp(54, 47, p), 0
          );
        }
      },
      {
        id: 'offloadFirstCrate', start: 8.6, end: 13.4,
        enter: function (ctx) {
          const c = ctx.cfg, b = c.boats[0];
          ctx.boatC.visible = true; ctx.boatD.visible = false;
          ctx.beaconC.visible = false; ctx.beaconD.visible = false;
          ctx.crateC.visible = false; ctx.crateD.visible = false;
          ctx.loadA.visible = false; ctx.loadB.visible = true; ctx.handoff.visible = true;
          M.place(ctx.hero, { x: b.x + 17, z: b.z + 12, h: Math.atan2(-17, -12) }, 0, {});
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg, b = c.boats[0], p = M.smooth(t / 4.8);
          M.place(ctx.hero, { x: b.x + 17, z: b.z + 12, h: Math.atan2(-17, -12) }, ctx.time,
            { bob: Math.sin(ctx.time * 1.5) * 0.06, roll: Math.sin(ctx.time * 1.1) * 0.02 });
          M.placeWater(ctx.boatC, { x: b.x, z: b.z, h: b.heading }, ctx.time, 0.16,
            Math.sin(ctx.time * 1.35) * 0.08, 0, Math.sin(ctx.time * 1.05) * 0.03);
          const b2 = subCratePos(ctx.hero, -1);
          ctx.loadB.position.set(b2.x, b2.y, b2.z);
          const wy = M.waterAt(b.x, b.z, ctx.time, 0.2);
          const dx = b.x + Math.sin(b.heading) * -0.9;
          const dz = b.z + Math.cos(b.heading) * -0.9;
          const q = M.smooth(p);
          ctx.handoff.position.set(
            M.lerp(b2.x, dx, q),
            M.lerp(b2.y, wy + 0.9, q) + Math.sin(q * Math.PI) * 2.6,
            M.lerp(b2.z, dz, q)
          );
          ctx.handoff.rotation.y = q * 0.8;
          ctx.handoff.rotation.z = Math.sin(q * Math.PI) * 0.16;
          ctx.crateC.visible = p > 0.9;
        },
        camera: function (t, shot, ctx) {
          const b = ctx.cfg.boats[0], p = M.smooth(t / 4.8);
          const wy = M.waterAt(b.x, b.z, ctx.time, 0.2);
          return M.cam(
            b.x + M.lerp(13, 17, p), wy + M.lerp(4.6, 7.0, p), b.z + M.lerp(14, 18, p),
            b.x + M.lerp(4, 6, p), wy + 1.7, b.z + M.lerp(2, 4, p), M.lerp(47, 52, p), M.lerp(0.02, -0.02, p)
          );
        }
      },
      {
        id: 'offloadSecondCrate', start: 13.4, end: 17.6,
        enter: function (ctx) {
          const c = ctx.cfg, b = c.boats[1];
          ctx.boatC.visible = false; ctx.boatD.visible = true;
          ctx.beaconC.visible = false; ctx.beaconD.visible = true;
          ctx.crateC.visible = false; ctx.crateD.visible = false;
          ctx.loadA.visible = false; ctx.loadB.visible = true; ctx.handoff.visible = true;
          M.place(ctx.hero, { x: b.x + 16, z: b.z - 10, h: Math.atan2(-16, 10) }, 0, {});
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg, b = c.boats[1], p = M.smooth(t / 4.2);
          M.place(ctx.hero, { x: b.x + 16, z: b.z - 10, h: Math.atan2(-16, 10) }, ctx.time,
            { bob: Math.sin(ctx.time * 1.5) * 0.06, roll: Math.sin(ctx.time * 1.1) * 0.02 });
          M.placeWater(ctx.boatD, { x: b.x, z: b.z, h: b.heading }, ctx.time, 0.16,
            Math.sin(ctx.time * 1.4 + 1.2) * 0.08, 0, Math.sin(ctx.time * 1.1 + 0.6) * 0.03);
          const a = subCratePos(ctx.hero, 1);
          const q = M.smooth(M.clamp((p - 0.15) / 0.75, 0, 1));
          const wy = M.waterAt(b.x, b.z, ctx.time, 0.2);
          const dx = b.x + Math.sin(b.heading) * -0.9;
          const dz = b.z + Math.cos(b.heading) * -0.9;
          ctx.handoff.position.set(
            M.lerp(a.x, dx, q),
            M.lerp(a.y, wy + 0.9, q) + Math.sin(q * Math.PI) * 2.5,
            M.lerp(a.z, dz, q)
          );
          ctx.handoff.rotation.y = q * 0.7;
          ctx.crateD.visible = p > 0.88;
          ctx.beaconD.rotation.y = ctx.time * 0.45;
        },
        camera: function (t, shot, ctx) {
          const b = ctx.cfg.boats[1], p = M.smooth(t / 4.2);
          const wy = M.waterAt(b.x, b.z, ctx.time, 0.2);
          return M.cam(
            b.x + M.lerp(25, 17, p), wy + M.lerp(12, 6.5, p), b.z + M.lerp(-25, -16, p),
            b.x + 2, wy + 1.8, b.z, M.lerp(55, 48, p), M.lerp(0.02, -0.02, p)
          );
        }
      },
      {
        id: 'gameplayStart', start: 17.6, end: DURATION,
        enter: function (ctx) {
          ctx.boatC.visible = false; ctx.boatD.visible = false;
          ctx.crateC.visible = false; ctx.crateD.visible = false;
          ctx.loadA.visible = false; ctx.loadB.visible = false; ctx.handoff.visible = false;
          ctx.beaconC.visible = false; ctx.beaconD.visible = false;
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
      { start: 0.6, end: 4.0, kicker: 'SHADOW FLEET · CONTRABAND ABOARD', title: 'TRAWLER OFFLOAD', sub: 'SMUGGLING SUBMARINE · TWO DEAKON TRAWLERS' },
      { start: 17.8, end: 20.7, kicker: 'SUBMARINE MODE', title: 'DEAKON TRAWLER OFFLOAD', sub: 'MEET THE TRAWLERS · SURFACE · HOLD TO OFFLOAD' }
    ],
    captions: [
      { start: 0.8, end: 4.0, speaker: 'Shadow Fleet', text: 'The submarine is loaded with MAQ-25 contraband and waiting offshore.' },
      { start: 4.9, end: 8.2, speaker: 'Deakon Deck Boss', text: 'Trawler C is on station. Bring the submarine alongside and surface.' },
      { start: 9.3, end: 13.0, speaker: 'Shadow Fleet', text: 'First crate going over. The fishing boat will move it through Deakon Seafood.' },
      { start: 13.9, end: 17.2, speaker: 'Deakon Deck Boss', text: 'Trawler D is waiting further out. Offload the last crate and disappear.' },
      { start: 17.9, end: 20.8, speaker: 'Shadow Fleet', text: 'You have the submarine. Meet the yellow trawler cones and hold position to unload.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
