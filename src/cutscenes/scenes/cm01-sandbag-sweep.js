/* Sandbag Sweep - silent infiltration to clear the White House rooftop gun nests. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'cm01-sandbag-sweep';
  const DURATION = 17.0;

  function mansionPoint(lx, lz) {
    const c = CC.CartelWhiteHouse;
    const x0 = c && c.state && c.state.pos ? c.state.pos.x : 562.90;
    const z0 = c && c.state && c.state.pos ? c.state.pos.z : -85.79;
    const yaw = c && c.state ? c.state.yaw : 1.35;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    return { x: x0 + lx * cs + lz * sn, z: z0 - lx * sn + lz * cs };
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
      const stage = ctx.stage = M.stage(api, 'SandbagSweepBriefing');
      const baseY = (CC.CartelWhiteHouse && CC.CartelWhiteHouse.state && CC.CartelWhiteHouse.state.baseY) || 3.2;
      const roofY = baseY + 12.9;
      ctx.nests = [[-11, -34], [11, -34], [-11, -22], [11, -22]].map(function (p, i) {
        const w = mansionPoint(p[0], p[1]);
        const g = new THREE.Group();
        M.box(g, 4.6, 0.8, 1.4, 0xb9aa80, 0, 0.4, 0);
        M.box(g, 0.2, 0.2, 2.4, 0x161819, 0, 1.1, 0.8);
        M.box(g, 0.2, 0.2, 2.4, 0x161819, 0, 1.1, -0.8);
        g.position.set(w.x, roofY, w.z);
        g.rotation.y = 1.35 + Math.PI / 2;
        const adopted = M.adopt(stage, g, 'SandbagEmplacement' + i);
        adopted.visible = false;
        return adopted;
      });
      ctx.guards = [
        M.redneck(stage, 'InteriorPatrolA', { clip: 'Idle' }),
        M.redneck(stage, 'InteriorPatrolB', { clip: 'Idle' })
      ];
      const g0 = mansionPoint(-38, 18), g1 = mansionPoint(-14, 12);
      M.placeGround(ctx.guards[0].group, g0.x, g0.z, 2.1, 0);
      M.placeGround(ctx.guards[1].group, g1.x, g1.z, -2.2, 0);
      ctx.garden = mansionPoint(-55, 28);
      M.finish(stage);
    },
    shots: [
      {
        id: 'gardenApproach', start: 0, end: 4.3,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.nests.forEach(function (n) { n.visible = false; });
          ctx.guards.forEach(function (g) { g.group.visible = false; });
        },
        update: function () {},
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.3);
          const gp = ctx.garden;
          const gy = M.surfaceAt(gp.x, gp.z);
          return M.cam(gp.x + M.lerp(14, 8, p), gy + M.lerp(6, 2.6, p), gp.z + M.lerp(-12, -8, p),
            gp.x + 4, gy + 1.6, gp.z + 4, M.lerp(52, 44, p));
        }
      },
      {
        id: 'roofNests', start: 4.3, end: 8.6,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.nests.forEach(function (n) { n.visible = true; });
          ctx.guards.forEach(function (g) { g.group.visible = false; });
        },
        update: function (t, dt, ctx) {
          ctx.nests.forEach(function (n, i) { n.rotation.y = 1.35 + Math.PI / 2 + Math.sin(t * 0.9 + i) * 0.05; });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.3);
          const center = mansionPoint(0, -28);
          const gy = M.surfaceAt(center.x, center.z);
          return M.cam(center.x + M.lerp(42, 33, p), gy + M.lerp(21, 17, p), center.z + M.lerp(14, 4, p),
            center.x, gy + 13.5, center.z, M.lerp(52, 45, p));
        }
      },
      {
        id: 'courtyardPatrol', start: 8.6, end: 12.6,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.nests.forEach(function (n) { n.visible = false; });
          ctx.guards.forEach(function (g) { g.group.visible = true; });
        },
        update: function (t, dt, ctx) {
          const p = M.smooth(t / 4.0);
          const a = mansionPoint(-41 + p * 8, 20 - p * 4);
          const b = mansionPoint(-17 + p * 4, 14 - p * 3);
          M.placeGround(ctx.guards[0].group, a.x, a.z, 2.2, 0);
          M.placeGround(ctx.guards[1].group, b.x, b.z, -2.2, 0);
          ctx.guards[0].update(dt); ctx.guards[1].update(dt);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.0);
          const c = mansionPoint(-28, 15);
          const gy = M.surfaceAt(c.x, c.z);
          return M.orbit({ x: c.x, y: gy + 1.3, z: c.z }, M.lerp(15, 10, p),
            M.lerp(0.3, 0.8, p), M.lerp(5.0, 3.2, p), 1.25, M.lerp(48, 42, p));
        }
      },
      {
        id: 'gameplayStart', start: 12.6, end: DURATION,
        enter: function (ctx) {
          ctx.nests.forEach(function (n) { n.visible = true; });
          ctx.guards.forEach(function (g) { g.group.visible = true; });
        },
        update: function (t, dt, ctx) {
          const s = ctx.cfg.startPed;
          K.posePed(ctx.ped, s.x, s.z, s.h, 0, dt);
          ctx.guards[0].update(dt); ctx.guards[1].update(dt);
        },
        camera: function (t, shot, ctx) {
          return M.pedCamera(ctx.ped, t, shot.end - shot.start);
        }
      }
    ],
    titleCards: [
      { start: 0.5, end: 4.0, kicker: 'CARTEL DEL SOL WHITE HOUSE', title: 'SANDBAG SWEEP', sub: 'ROOFTOP CLEAR · SILENT INFILTRATION' },
      { start: 12.7, end: 16.2, kicker: 'GARDEN APPROACH', title: 'SANDBAG SWEEP', sub: '4 ROOFTOP NESTS · 3 MINUTES' }
    ],
    captions: [
      { start: 0.7, end: 3.8, speaker: 'Handler', text: 'Four machine-gun nests control the whole coastal street from the mansion roof.' },
      { start: 4.6, end: 8.1, speaker: 'Handler', text: 'Four sandbagged emplacements, all with clear fields of fire over the driveway.' },
      { start: 9.0, end: 12.2, speaker: 'Handler', text: 'The courtyard patrol is the real risk. Stay out of their sight and never fire near them.' },
      { start: 12.8, end: 16.3, speaker: 'Handler', text: 'Use the garden fence break. Drop all four nests, then exfiltrate before backup arrives.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
