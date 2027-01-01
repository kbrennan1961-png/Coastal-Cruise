/* Burn the Ledger - ATF raid at Second Amendment and the River Port Road escape to Port City. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'arms-burn-ledger';
  const DURATION = 22.0;

  function label(parent, text, opts) {
    const o = opts || {};
    const w = o.w || 256, h = o.h || 96;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = o.bg || '#13181d'; g.fillRect(0, 0, w, h);
    if (o.border) { g.strokeStyle = o.border; g.lineWidth = Math.max(3, h * 0.06); g.strokeRect(4, 4, w - 8, h - 8); }
    const lines = String(text).split('\n');
    const size = o.size || Math.floor(h / (lines.length * 1.25));
    g.font = '900 ' + size + 'px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = o.fg || '#f1e6c5';
    lines.forEach(function (line, i) { g.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.08); });
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(o.pw || 1.2, o.ph || 0.45), mat);
    mesh.position.set(o.x || 0, o.y || 0, o.z || 0);
    if (o.rx) mesh.rotation.x = o.rx; if (o.ry) mesh.rotation.y = o.ry; if (o.rz) mesh.rotation.z = o.rz;
    parent.add(mesh); return mesh;
  }
  function makeLedgerEvidence(parent) {
    const g = new THREE.Group();
    M.box(g, 0.95, 0.72, 0.62, 0x5e3b2a, 0, 0.36, 0);       // evidence trunk
    M.box(g, 1.02, 0.08, 0.68, 0x2a1b14, 0, 0.72, 0);
    M.box(g, 0.86, 0.06, 0.54, 0xd8cba6, 0, 0.77, 0);       // ledger pages stack
    M.box(g, 0.9, 0.035, 0.58, 0x171d22, 0, 0.81, 0);       // ledger cover
    M.box(g, 0.72, 0.03, 0.05, 0x5ff5ff, 0, 0.805, 0.32);
    label(g, 'CARTEL DEL SOL\nARMS LEDGER', { w: 256, h: 92, size: 30, bg: '#171d1b', fg: '#f2e5b5', border: '#b48b37', pw: 0.8, ph: 0.28, x: 0, y: 0.36, z: 0.32 });
    return M.adopt(parent, g, 'ATFSeizedArmsLedgerTrunk');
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
      const stage = ctx.stage = M.stage(api, 'BurnTheLedgerBriefing');
      const sy = M.surfaceAt(c.ledger.x, c.ledger.z);
      ctx.lotY = sy;
      ctx.evidence = makeLedgerEvidence(stage);
      ctx.evidence.position.set(c.ledger.x, sy, c.ledger.z);
      ctx.evidence.rotation.y = 0.4;
      // A few nearby arms crates frame the storefront loading area.
      ctx.crates = new THREE.Group();
      ctx.crates.position.set(c.ledger.x - 2.6, sy, c.ledger.z - 3.4);
      ctx.crates.rotation.y = -0.25;
      [0, 1].forEach(function (i) {
        const x = i * 0.98;
        M.box(ctx.crates, 0.9, 0.55, 0.64, 0x3a463d, x, 0.275, 0);
        M.box(ctx.crates, 0.94, 0.07, 0.68, 0x141c19, x, 0.55, 0);
        label(ctx.crates, 'SECOND AMENDMENT\nHOLD FOR DEL SOL', { w: 256, h: 92, size: 26, bg: '#253329', fg: '#efe4c5', border: '#b48b37', pw: 0.7, ph: 0.26, x: x, y: 0.32, z: 0.325 });
      });
      stage.add(ctx.crates);
      ctx.agents = [];
      for (let i = 0; i < c.agents.length; i++) {
        const a = c.agents[i];
        const actor = M.redneck(stage, 'ATFEvidenceAgent' + i, { clip: 'Idle' });
        M.placeGround(actor.group, a.x, a.z, a.h || 0, 0);
        ctx.agents.push(actor);
      }
      ctx.flashMat = new THREE.MeshBasicMaterial({ color: 0xffcf7d, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      ctx.flashes = [];
      const fgeo = new THREE.SphereGeometry(0.16, 6, 4);
      for (let i = 0; i < c.agents.length; i++) {
        const f = new THREE.Mesh(fgeo, ctx.flashMat);
        const a = c.agents[i];
        f.position.set(a.x + 0.3, sy + 1.25, a.z - 0.55);
        f.visible = false;
        stage.add(f);
        ctx.flashes.push(f);
      }
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'BurnLedgerGetawayMuscleCar');
      ctx.cops = [
        M.vehicle(stage, 'car', 0xf1f3f0, 'BurnLedgerATFCruiserA', 'police'),
        M.vehicle(stage, 'car', 0xf1f3f0, 'BurnLedgerATFCruiserB', 'police')
      ];
      ctx.route = M.roadRoute([
        [-77.2, -133.4],
        [c.portDrop.x, c.portDrop.z]
      ]);
      ctx.driver = M.routeDriver(ctx.route, { lane: false, accel: 16 });
      ctx.driver.reset(0);
      M.finish(stage);
    },
    shots: [
      {
        id: 'ledgerStorefront', start: 0, end: 4.3,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.evidence.visible = true; ctx.crates.visible = true;
          ctx.agents.forEach(function (a, i) {
            a.group.visible = true;
            const c = ctx.cfg.agents[i];
            M.placeGround(a.group, c.x, c.z, c.h || 0, 0);
          });
          ctx.flashes.forEach(function (f) { f.visible = false; });
          ctx.cops.forEach(function (v) { v.group.visible = false; });
        },
        update: function (t, dt, ctx) {
          ctx.agents.forEach(function (a) { a.update(dt); });
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.3), c = ctx.cfg, gy = ctx.lotY;
          return M.cam(
            c.startPed.x + M.lerp(-4.4, 1.5, p), gy + M.lerp(4.8, 2.2, p), c.startPed.z + M.lerp(11.5, 8.5, p),
            c.ledger.x + 4.2, gy + 2.8, c.ledger.z - 7.4, M.lerp(55, 42, p), M.lerp(0.02, -0.02, p)
          );
        }
      },
      {
        id: 'atfEvidence', start: 4.3, end: 8.7,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.evidence.visible = true; ctx.crates.visible = true;
          ctx.agents.forEach(function (a, i) {
            a.group.visible = true;
            const c = ctx.cfg.agents[i];
            M.placeGround(a.group, c.x, c.z, c.h || 0, 0);
          });
          ctx.flashes.forEach(function (f) { f.visible = false; });
          ctx.cops.forEach(function (v) { v.group.visible = false; });
        },
        update: function (t, dt, ctx) {
          ctx.agents.forEach(function (a, i) {
            const c = ctx.cfg.agents[i];
            M.placeGround(a.group, c.x, c.z, c.h || 0, 0);
            a.update(dt);
          });
          ctx.evidence.rotation.y = 0.4 + Math.sin(t * 0.55) * 0.02;
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4), l = ctx.cfg.ledger, gy = ctx.lotY;
          return M.orbit({ x: l.x, y: gy + 1.0, z: l.z }, M.lerp(7.8, 4.4, p),
            M.lerp(-0.9, 0.25, p), M.lerp(2.7, 1.55, p), 0.32, M.lerp(47, 37, p), Math.sin(p * 2.7) * 0.045);
        }
      },
      {
        id: 'raidFlash', start: 8.7, end: 13.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.evidence.visible = true; ctx.crates.visible = true;
          ctx.agents.forEach(function (a, i) {
            a.group.visible = true;
            const c = ctx.cfg.agents[i];
            M.placeGround(a.group, c.x, c.z, c.h || 0, 0);
          });
          ctx.cops.forEach(function (v) { v.group.visible = false; });
        },
        update: function (t, dt, ctx) {
          ctx.agents.forEach(function (a, i) {
            const c = ctx.cfg.agents[i];
            M.placeGround(a.group, c.x, c.z, c.h || 0, 0);
            a.update(dt);
          });
          const pulse = (Math.sin(t * 19) > 0.35) || (Math.sin(t * 13 + 1.2) > 0.55);
          ctx.flashMat.opacity = pulse ? 0.85 : 0;
          ctx.flashes.forEach(function (f, i) {
            f.visible = pulse && ((Math.floor(t * 12) + i) % 3 === 0);
            f.scale.setScalar(0.7 + ((Math.floor(t * 24) + i) % 2) * 0.45);
          });
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.3), c = ctx.cfg, gy = ctx.lotY;
          const l = c.ledger, shake = Math.sin(t * 24) * 0.035;
          // Push from the open west side of the lot so the parked muscle car
          // never blocks the ATF agents, evidence trunk and muzzle flashes.
          return M.cam(
            l.x + M.lerp(-6.6, -4.2, p) + shake, gy + M.lerp(2.9, 1.9, p), l.z + M.lerp(5.6, 4.1, p),
            l.x + 0.7, gy + 1.15, l.z - 0.2, M.lerp(47, 38, p), Math.sin(t * 3.1) * 0.03
          );
        }
      },
      {
        id: 'escapeDrive', start: 13.0, end: 17.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.evidence.visible = false; ctx.crates.visible = false;
          ctx.agents.forEach(function (a) { a.group.visible = false; });
          ctx.flashes.forEach(function (f) { f.visible = false; });
          ctx.flashMat.opacity = 0;
          ctx.hero.group.visible = true;
          ctx.cops.forEach(function (v) { v.group.visible = true; });
          ctx.driver.reset(Math.max(0, M.routeLength(ctx.route) - 85));
        },
        update: function (t, dt, ctx) {
          const p = M.smooth(t / 4.4);
          const pose = ctx.driver.update(dt, 19);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.8) * 0.023 });
          M.animateVehicle(ctx.hero, ctx.time, 19);
          const total = M.routeLength(ctx.route);
          const d = ctx.driver.d;
          ctx.cops.forEach(function (car, i) {
            const gap = M.lerp(18 + i * 11, 11 + i * 13, p);
            const cp = M.roadDrive(ctx.route, M.clamp(d - gap, 0, total), { lane: false });
            M.place(car, cp, ctx.time, { tiltRoll: Math.sin(t * 2.2 + i) * 0.02 });
            M.animateVehicle(car, ctx.time, 18);
          });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4);
          const trail = ctx.cops[1]._scenePose || ctx.hero._scenePose;
          const lead = ctx.hero._scenePose;
          const h = trail.h || 0;
          const fx = Math.sin(h), fz = Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
          const gy = trail.y != null ? trail.y : M.surfaceAt(trail.x, trail.z);
          return M.cam(
            trail.x - fx * M.lerp(13.5, 10.2, p) + rx * M.lerp(-1.6, 1.6, p),
            gy + M.lerp(5.8, 4.2, p),
            trail.z - fz * M.lerp(13.5, 10.2, p) + rz * M.lerp(-1.6, 1.6, p),
            lead.x, lead.y + 1.3, lead.z, M.lerp(52, 45, p), 0
          );
        }
      },
      {
        id: 'gameplayStart', start: 17.4, end: DURATION,
        enter: function (ctx) {
          ctx.evidence.visible = true; ctx.crates.visible = true;
          ctx.agents.forEach(function (a, i) {
            a.group.visible = true;
            const c = ctx.cfg.agents[i];
            M.placeGround(a.group, c.x, c.z, c.h || 0, 0);
          });
          ctx.flashes.forEach(function (f) { f.visible = false; });
          ctx.flashMat.opacity = 0;
          ctx.cops.forEach(function (v) { v.group.visible = false; });
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
        },
        update: function (t, dt, ctx) {
          const s = ctx.cfg.startPed;
          K.posePed(ctx.ped, s.x, s.z, s.h, 0, dt);
          ctx.agents.forEach(function (a) { a.update(dt); });
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          return M.pedCamera(ctx.ped, t, shot.end - shot.start);
        }
      }
    ],
    titleCards: [
      { start: 0.6, end: 4.0, kicker: 'SECOND AMENDMENT · EVIDENCE RAID', title: 'BURN THE LEDGER', sub: 'CARTEL DEL SOL ARMS · MAQ-25 MONEY TRAIL' },
      { start: 17.6, end: 21.5, kicker: 'SECOND AMENDMENT PARKING LOT', title: 'BURN THE LEDGER', sub: 'CLEAR THE AGENTS · GRAB THE LEDGER · ESCAPE DOWN RIVER PORT ROAD' }
    ],
    captions: [
      { start: 0.8, end: 4.0, speaker: 'ATF Agent', text: 'The Second Amendment storefront is a front. This ledger ties Cartel del Sol guns to the port and to MAQ-25 cash.' },
      { start: 4.6, end: 8.3, speaker: 'ATF Agent', text: 'Three agents on the evidence case. The rest of the task force is minutes out.' },
      { start: 9.0, end: 12.5, speaker: 'Cartel Boss', text: 'They grabbed the ledger. Burn it before they can read every name in the Cartel del Sol arms pipeline.' },
      { start: 13.4, end: 17.0, speaker: 'Dispatch', text: 'The muscle car is in the lot. Get on the road and drive down River Port Road to Port City — the ATF is on your tail.' },
      { start: 17.7, end: 21.7, speaker: 'Dispatch', text: 'Clear the agents, grab the ledger at the evidence trunk, then take the car and burn it at Port City Berth 4.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
