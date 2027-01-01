/* Neon City: Ghost Cargo - Chinese arms arrive through Neon Island City. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'arms-neon-ghost';
  const DURATION = 22.0;

  function label(parent, text, opts) {
    const o = opts || {};
    const w = o.w || 256, h = o.h || 96;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = o.bg || '#13211c';
    g.fillRect(0, 0, w, h);
    if (o.border) {
      g.strokeStyle = o.border; g.lineWidth = Math.max(3, h * 0.06);
      g.strokeRect(4, 4, w - 8, h - 8);
    }
    const lines = String(text).split('\n');
    const size = o.size || Math.floor(h / (lines.length * 1.25));
    g.font = '900 ' + size + 'px monospace';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = o.fg || '#f1e6c5';
    lines.forEach(function (line, i) {
      g.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.08);
    });
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(o.pw || 1.2, o.ph || 0.45), mat);
    mesh.position.set(o.x || 0, o.y || 0, o.z || 0);
    if (o.rx) mesh.rotation.x = o.rx;
    if (o.ry) mesh.rotation.y = o.ry;
    if (o.rz) mesh.rotation.z = o.rz;
    parent.add(mesh);
    return mesh;
  }

  function crate(parent, x, y, z, ry, text) {
    const g = new THREE.Group();
    M.box(g, 1.15, 0.58, 0.78, 0x3b473d, 0, 0.29, 0);
    M.box(g, 1.2, 0.07, 0.82, 0x151d19, 0, 0.58, 0);
    [-0.38, 0.38].forEach(function (bx) {
      M.box(g, 0.085, 0.6, 0.82, 0x151d19, bx, 0.29, 0);
    });
    M.box(g, 0.16, 0.055, 0.055, 0xc7a33f, 0.42, 0.4, 0.4);
    M.box(g, 0.16, 0.055, 0.055, 0xc7a33f, 0.42, 0.2, 0.4);
    label(g, text, { w: 256, h: 104, size: 30, bg: '#234332', fg: '#f0e6c6', border: '#c7a33f', pw: 0.86, ph: 0.34, x: 0, y: 0.33, z: 0.4 });
    label(g, '中国 · NEON FREE PORT', { w: 256, h: 64, size: 22, bg: '#171b20', fg: '#8fe7ff', border: '#2d6f86', pw: 0.72, ph: 0.17, x: 0, y: 0.62, z: 0.32, rx: -Math.PI / 2 });
    g.position.set(x, y, z);
    g.rotation.y = ry || 0;
    parent.add(g);
    return g;
  }

  function rifle(parent, x, y, z, ry) {
    const g = new THREE.Group();
    M.box(g, 0.075, 0.065, 0.98, 0x1a1e20, 0, 0.035, 0);
    M.box(g, 0.12, 0.1, 0.44, 0x2b211e, 0, 0.035, -0.46);
    M.box(g, 0.095, 0.1, 0.15, 0x24292c, 0, 0.115, 0.1);
    M.box(g, 0.065, 0.22, 0.13, 0xb08e40, 0, -0.075, 0.08);
    M.box(g, 0.065, 0.15, 0.085, 0x24282b, 0, -0.085, -0.18);
    g.position.set(x, y, z);
    g.rotation.y = ry || 0;
    parent.add(g);
    return g;
  }

  function finalHeroCam(ctx, t, dur) {
    const p = M.smooth(t / dur);
    const hero = ctx.hero, pose = hero._scenePose || ctx.cfg.vehiclePose;
    const h = pose.h || 0;
    const fx = Math.sin(h), fz = Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
    const gy = pose.y != null ? pose.y : M.surfaceAt(pose.x, pose.z);
    const ahead = M.lerp(7.6, 6.2, p), side = M.lerp(5.6, 4.4, p);
    return M.cam(
      pose.x + fx * ahead + rx * side, gy + M.lerp(3.8, 3.0, p), pose.z + fz * ahead + rz * side,
      pose.x, gy + 1.15, pose.z, M.lerp(45, 40, p), 0
    );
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
      const stage = ctx.stage = M.stage(api, 'NeonGhostCargoBriefing');
      const portX = 344, portZ = -1852;
      // Stage the crates and contacts on the crane apron (the open-water port
      // coordinate itself sits below the apron grade).
      ctx.port = { x: portX, z: portZ, y: M.surfaceAt(portX - 16, portZ + 4) };

      // Deep-water port dressing around the live container terminal.
      ctx.portCrates = new THREE.Group();
      ctx.portCrates.name = 'NeonPortArmsCrates';
      ctx.portCrates.position.set(ctx.port.x - 16, ctx.port.y + 0.02, ctx.port.z + 4);
      ctx.portCrates.rotation.y = 0.35;
      crate(ctx.portCrates, 0, 0, 0, 0.06, 'SECOND AMENDMENT\nCHINA → DEL SOL');
      crate(ctx.portCrates, 1.28, 0, 0.12, -0.06, 'ARMS · 7.62\nNEON ISLAND CITY');
      crate(ctx.portCrates, 0.55, 0.62, 0.05, 0.08, 'CARTEL DEL SOL\nMAQ-25 FUNDS');
      stage.add(ctx.portCrates);
      ctx.openCase = new THREE.Group();
      M.box(ctx.openCase, 1.55, 0.14, 0.86, 0x1b2320, 0, 0.07, 0);
      M.box(ctx.openCase, 1.48, 0.12, 0.8, 0x2c3b31, 0, 0.18, 0);
      M.box(ctx.openCase, 1.5, 0.08, 0.28, 0x202b24, 0, 0.42, -0.27);
      rifle(ctx.openCase, -0.42, 0.3, 0.02, 0.08);
      rifle(ctx.openCase, 0.02, 0.32, 0.0, -0.04);
      rifle(ctx.openCase, 0.44, 0.3, 0.04, 0.1);
      label(ctx.openCase, 'SECOND AMENDMENT · ARMS LEDGER', { w: 256, h: 56, size: 18, bg: '#101619', fg: '#e7c878', border: '#5b4b2a', pw: 1.26, ph: 0.16, x: 0, y: 0.61, z: -0.27, rx: -Math.PI / 2 });
      ctx.openCase.position.set(ctx.port.x - 15.2, ctx.port.y + 0.02, ctx.port.z + 4.25);
      ctx.openCase.rotation.y = 0.4;
      stage.add(ctx.openCase);

      ctx.docker = M.redneck(stage, 'NeonGhostDockworker', { clip: 'Idle' });
      ctx.contact = M.nechaev(stage, 'NeonGhostCartelContact', { clip: 'Idle' });
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'NeonGhostArmsTruck');
      ctx.secCars = [
        M.vehicle(stage, 'car', 0x172238, 'NeonSecurityCruiserA', 'police'),
        M.vehicle(stage, 'car', 0x172238, 'NeonSecurityCruiserB', 'police')
      ];
      ctx.route = M.roadRoute([
        [c.vehiclePose.x + 8, c.vehiclePose.z],
        [199, -1856],
        [c.drop.x, c.drop.z]
      ]);
      ctx.driver = M.routeDriver(ctx.route, { lane: 'auto' });
      ctx.driver.reset(0);
      ctx.heroPos = { x: c.vehiclePose.x, z: c.vehiclePose.z, h: c.vehiclePose.h };
      M.placeGround(ctx.docker.group, ctx.port.x - 18.2, ctx.port.z + 3.7, 2.5, 0);
      M.placeGround(ctx.contact.group, ctx.port.x - 13.6, ctx.port.z + 5.0, 2.8, 0);
      M.finish(stage);
    },
    shots: [
      {
        id: 'neonPortEstablish', start: 0, end: 4.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = false;
          ctx.secCars.forEach(function (v) { v.group.visible = false; });
          ctx.portCrates.visible = true; ctx.openCase.visible = false;
          ctx.docker.group.visible = false; ctx.contact.group.visible = false;
        },
        update: function (t, dt, ctx) {},
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4), gy = ctx.port.y;
          return M.cam(
            M.lerp(428, 398, p), gy + M.lerp(30, 17, p), M.lerp(-1730, -1775, p),
            ctx.port.x - 12, gy + 4.2, ctx.port.z - 2, M.lerp(52, 46, p), M.lerp(0.04, -0.03, p)
          );
        }
      },
      {
        id: 'ghostCrateOpen', start: 4.4, end: 9.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = false;
          ctx.secCars.forEach(function (v) { v.group.visible = false; });
          ctx.portCrates.visible = true; ctx.openCase.visible = true;
          ctx.docker.group.visible = true; ctx.contact.group.visible = true;
        },
        update: function (t, dt, ctx) {
          const p = M.smooth(t / 4.6);
          ctx.docker.setMoving(true); ctx.docker.update(dt);
          ctx.contact.update(dt);
          const cs = ctx.portCrates;
          ctx.openCase.position.y = ctx.port.y + 0.02 + Math.sin(t * 1.6) * 0.015;
          cs.rotation.y = 0.35 + Math.sin(t * 0.45) * 0.02;
          void p;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.6), gy = ctx.port.y;
          const tx = ctx.port.x - 16.4, tz = ctx.port.z + 4.8;
          return M.cam(
            tx + M.lerp(-3.8, -0.9, p), gy + M.lerp(1.1, 1.55, p), tz + M.lerp(5.1, 3.5, p),
            tx + 0.45, gy + 0.6, tz + 0.1, M.lerp(40, 33, p), M.lerp(-0.035, 0.025, p)
          );
        }
      },
      {
        id: 'neonCityRoad', start: 9.0, end: 13.6,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.portCrates.visible = false; ctx.openCase.visible = false;
          ctx.docker.group.visible = false; ctx.contact.group.visible = false;
          ctx.hero.group.visible = true;
          ctx.secCars.forEach(function (v) { v.group.visible = false; });
          ctx.driver.reset(0);
        },
        update: function (t, dt, ctx) {
          const pose = ctx.driver.update(dt, 17.5);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.4) * 0.018 });
          M.animateVehicle(ctx.hero, ctx.time, 17.5);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.6);
          return M.tracking(ctx.hero, M.lerp(10.5, 7.4, p), M.lerp(3.0, 2.6, p), M.lerp(-3.6, 3.4, p), 9, M.lerp(52, 46, p));
        }
      },
      {
        id: 'neonSecurityChase', start: 13.6, end: 18.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.portCrates.visible = false; ctx.openCase.visible = false;
          ctx.docker.group.visible = false; ctx.contact.group.visible = false;
          ctx.hero.group.visible = true;
          ctx.secCars.forEach(function (v) { v.group.visible = true; });
          ctx.driver.reset(22);
        },
        update: function (t, dt, ctx) {
          const p = M.smooth(t / 4.4);
          const pose = ctx.driver.update(dt, 18.5);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.8) * 0.02 });
          M.animateVehicle(ctx.hero, ctx.time, 18.5);
          const total = M.routeLength(ctx.route);
          const d = ctx.driver.d;
          ctx.secCars.forEach(function (car, i) {
            const gap = M.lerp(24 + i * 10, 12 + i * 11, p);
            const cd = M.clamp(d - gap, 0, total);
            const cp = M.roadDrive(ctx.route, cd, { lane: 'auto' });
            M.place(car, cp, ctx.time, { tiltRoll: Math.sin(t * 2.1 + i) * 0.02 });
            M.animateVehicle(car, ctx.time, 18);
          });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4);
          const trail = ctx.secCars[1]._scenePose || ctx.hero._scenePose;
          const lead = ctx.hero._scenePose;
          const h = trail.h || 0;
          const fx = Math.sin(h), fz = Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
          const gy = trail.y != null ? trail.y : M.surfaceAt(trail.x, trail.z);
          return M.cam(
            trail.x - fx * M.lerp(12.5, 9.5, p) + rx * M.lerp(-1.4, 1.4, p),
            gy + M.lerp(5.4, 4.0, p),
            trail.z - fz * M.lerp(12.5, 9.5, p) + rz * M.lerp(-1.4, 1.4, p),
            lead.x, lead.y + 1.25, lead.z, M.lerp(52, 46, p), 0
          );
        }
      },
      {
        id: 'gameplayStart', start: 18.0, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.portCrates.visible = false; ctx.openCase.visible = false;
          ctx.docker.group.visible = false; ctx.contact.group.visible = false;
          ctx.secCars.forEach(function (v) { v.group.visible = false; });
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
        },
        update: function (t, dt, ctx) {
          K.hidePed(ctx);
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.animateVehicle(ctx.hero, 0, 0);
        },
        camera: function (t, shot, ctx) {
          return finalHeroCam(ctx, t, shot.end - shot.start);
        }
      }
    ],
    titleCards: [
      { start: 0.6, end: 4.0, kicker: 'NEON ISLAND CITY · DEEP WATER PORT', title: 'GHOST CARGO', sub: 'CHINESE ARMS · CARTEL DEL SOL' },
      { start: 18.2, end: 21.4, kicker: 'NEON CITY MAIN STREET', title: 'GHOST CARGO', sub: 'LOAD THE CRATE · REACH THE NORTH FREIGHT GATE' }
    ],
    captions: [
      { start: 0.8, end: 4.0, speaker: 'Cartel Contact', text: 'The container cleared Neon City customs an hour ago. Chinese steel, no paper trail.' },
      { start: 4.8, end: 8.6, speaker: 'Dock Worker', text: 'Second Amendment labeled the crates before they ever touched the mainland. Cartel del Sol owns the storefront.' },
      { start: 9.2, end: 13.1, speaker: 'Dispatch', text: 'Load the crate on Main Street, then take the ring road north. The cartel’s MAQ-25 money paid for every rifle.' },
      { start: 13.9, end: 17.4, speaker: 'Neon Security', text: 'Security cruisers are moving on the truck. Keep it on the road and outrun them.' },
      { start: 18.3, end: 21.6, speaker: 'Dispatch', text: 'You are in the pickup. Load the Chinese crate and run the ring road to the north freight gate.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
