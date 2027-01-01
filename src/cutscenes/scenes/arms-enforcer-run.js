/* Cartel Del Sol: Enforcer Roll Call - arm the crews across the coast. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'arms-enforcer-run';
  const DURATION = 22.5;

  function label(parent, text, opts) {
    const o = opts || {};
    const w = o.w || 256, h = o.h || 96;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = o.bg || '#171d22'; g.fillRect(0, 0, w, h);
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
  function rifle(parent, x, y, z, ry) {
    const g = new THREE.Group();
    M.box(g, 0.075, 0.065, 0.98, 0x1a1e20, 0, 0.035, 0);
    M.box(g, 0.12, 0.1, 0.44, 0x2b211e, 0, 0.035, -0.46);
    M.box(g, 0.095, 0.1, 0.15, 0x24292c, 0, 0.115, 0.1);
    M.box(g, 0.065, 0.22, 0.13, 0xb08e40, 0, -0.075, 0.08);
    M.box(g, 0.065, 0.15, 0.085, 0x24282b, 0, -0.085, -0.18);
    g.position.set(x, y, z); g.rotation.y = ry || 0; parent.add(g); return g;
  }
  function crate(parent, x, y, z, ry, text, showRifles) {
    const g = new THREE.Group();
    M.box(g, 1.15, 0.58, 0.78, 0x3b473d, 0, 0.29, 0);
    M.box(g, 1.2, 0.07, 0.82, 0x151d19, 0, 0.58, 0);
    [-0.38, 0.38].forEach(function (bx) { M.box(g, 0.085, 0.6, 0.82, 0x151d19, bx, 0.29, 0); });
    M.box(g, 0.16, 0.055, 0.055, 0xc7a33f, 0.42, 0.4, 0.4);
    M.box(g, 0.16, 0.055, 0.055, 0xc7a33f, 0.42, 0.2, 0.4);
    label(g, text, { w: 256, h: 104, size: 28, bg: '#303a30', fg: '#f0e6c6', border: '#c7a33f', pw: 0.86, ph: 0.34, x: 0, y: 0.34, z: 0.4 });
    if (showRifles) {
      rifle(g, -0.25, 0.58, 0.0, 0.04);
      rifle(g, 0.18, 0.6, -0.06, -0.05);
    }
    g.position.set(x, y, z); g.rotation.y = ry || 0; parent.add(g); return g;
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
      const stage = ctx.stage = M.stage(api, 'ArmsEnforcerRunBriefing');
      const sy = M.surfaceAt(c.load.x, c.load.z);
      ctx.storeY = sy;
      ctx.storeProps = new THREE.Group();
      ctx.storeProps.position.set(c.load.x - 1.5, sy + 0.02, c.load.z - 3.2);
      ctx.storeProps.rotation.y = -0.32;
      crate(ctx.storeProps, 0, 0, 0, 0.02, 'SECOND AMENDMENT\nDEL SOL ENFORCER ORDER', false);
      crate(ctx.storeProps, 1.16, 0, 0.16, -0.05, 'MODIFIED RIFLES\n12 × 7.62', true);
      crate(ctx.storeProps, 0.55, 0.62, 0.05, 0.06, 'CARTEL DEL SOL\nENFORCER CREWS', false);
      stage.add(ctx.storeProps);
      ctx.openCrate = new THREE.Group();
      M.box(ctx.openCrate, 1.5, 0.14, 0.86, 0x1b2320, 0, 0.07, 0);
      M.box(ctx.openCrate, 1.44, 0.12, 0.8, 0x2d3b31, 0, 0.18, 0);
      M.box(ctx.openCrate, 1.46, 0.08, 0.28, 0x202b24, 0, 0.42, -0.27);
      rifle(ctx.openCrate, -0.42, 0.3, 0.02, 0.08);
      rifle(ctx.openCrate, 0.02, 0.32, 0.0, -0.04);
      rifle(ctx.openCrate, 0.44, 0.3, 0.04, 0.1);
      label(ctx.openCrate, 'SECOND AMENDMENT · MODIFIED FOR DEL SOL', { w: 256, h: 56, size: 17, bg: '#101619', fg: '#e7c878', border: '#5b4b2a', pw: 1.26, ph: 0.16, x: 0, y: 0.61, z: -0.27, rx: -Math.PI / 2 });
      ctx.openCrate.position.set(c.load.x - 2.0, sy + 0.02, c.load.z - 1.0);
      ctx.openCrate.rotation.y = 0.45;
      stage.add(ctx.openCrate);

      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'EnforcerRunArmoryTruck');
      ctx.escorts = [
        M.vehicle(stage, 'muscleCar', 0x171c22, 'EnforcerEscortAlpha'),
        M.vehicle(stage, 'muscleCar', 0x20252b, 'EnforcerEscortBravo')
      ];
      ctx.loader = M.redneck(stage, 'EnforcerRunLoader', { clip: 'Idle' });
      ctx.boss = M.nechaev(stage, 'EnforcerRunCartelBoss', { clip: 'Idle' });
      ctx.crewA = M.redneck(stage, 'EnforcerCrewReceiverA', { clip: 'Idle' });
      ctx.crewB = M.redneck(stage, 'EnforcerCrewReceiverB', { clip: 'Idle' });
      M.placeGround(ctx.loader.group, c.load.x - 3.8, c.load.z - 0.4, 2.4, 0);
      M.placeGround(ctx.boss.group, c.load.x + 2.8, c.load.z - 2.4, 3.1, 0);

      ctx.route = M.roadRoute([
        [c.vehiclePose.x, c.vehiclePose.z],
        [-60, -180],
        [-58, -198],
        [-53, -216],
        [-47, -232]
      ]);
      ctx.driver = M.routeDriver(ctx.route, { lane: false });
      ctx.driver.reset(0);

      const stop = c.stops[0];
      ctx.stop = stop;
      ctx.stopY = M.surfaceAt(stop.x, stop.z);
      ctx.handoffCrates = new THREE.Group();
      ctx.handoffCrates.position.set(stop.x - 2.4, ctx.stopY + 0.02, stop.z + 4.3);
      ctx.handoffCrates.rotation.y = 0.45;
      crate(ctx.handoffCrates, 0, 0, 0, 0.02, 'DEL SOL ARMS\nENFORCER CREW', true);
      crate(ctx.handoffCrates, 1.12, 0, 0.16, -0.05, 'CORAL CLUB\nRIFLE CRATE', false);
      stage.add(ctx.handoffCrates);
      M.placeGround(ctx.crewA.group, stop.x - 3.7, stop.z + 3.5, 2.3, 0);
      M.placeGround(ctx.crewB.group, stop.x - 0.9, stop.z + 4.6, 2.9, 0);
      M.finish(stage);
    },
    shots: [
      {
        id: 'storefrontLoad', start: 0, end: 4.3,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, { x: ctx.cfg.load.x, z: ctx.cfg.load.z, h: Math.PI / 2 }, 0);
          ctx.storeProps.visible = true; ctx.openCrate.visible = false;
          ctx.loader.group.visible = true; ctx.boss.group.visible = true;
          ctx.crewA.group.visible = false; ctx.crewB.group.visible = false;
          ctx.handoffCrates.visible = false;
          ctx.escorts.forEach(function (v) { v.group.visible = false; });
        },
        update: function (t, dt, ctx) {
          ctx.loader.setMoving(true); ctx.loader.update(dt); ctx.boss.update(dt);
          ctx.storeProps.rotation.y = -0.32 + Math.sin(t * 0.7) * 0.015;
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.3), c = ctx.cfg, gy = ctx.storeY;
          return M.cam(
            c.load.x + M.lerp(-11.5, -7.2, p), gy + M.lerp(5.2, 2.7, p), c.load.z + M.lerp(10.4, 8.0, p),
            c.load.x + 2.6, gy + 2.5, c.load.z - 6.8, M.lerp(54, 42, p), 0
          );
        }
      },
      {
        id: 'riflesOpen', start: 4.3, end: 8.5,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = false;
          ctx.storeProps.visible = true; ctx.openCrate.visible = true;
          ctx.loader.group.visible = true; ctx.boss.group.visible = true; ctx.crewA.group.visible = false; ctx.crewB.group.visible = false;
          ctx.handoffCrates.visible = false;
          ctx.escorts.forEach(function (v) { v.group.visible = false; });
        },
        update: function (t, dt, ctx) {
          ctx.loader.update(dt); ctx.boss.update(dt);
          const gy = ctx.storeY;
          ctx.openCrate.position.y = gy + 0.02 + Math.sin(t * 1.5) * 0.012;
          ctx.openCrate.rotation.y = 0.45 + Math.sin(t * 0.55) * 0.025;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2), gy = ctx.storeY;
          const tx = ctx.cfg.load.x - 2.0, tz = ctx.cfg.load.z - 1.0;
          return M.cam(
            tx + M.lerp(-3.6, 2.2, p), gy + M.lerp(1.2, 1.75, p), tz + M.lerp(4.6, 3.0, p),
            tx, gy + 0.7, tz + 0.1, M.lerp(38, 30, p), M.lerp(-0.035, 0.03, p)
          );
        }
      },
      {
        id: 'armoryConvoy', start: 8.5, end: 13.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.storeProps.visible = false; ctx.openCrate.visible = false;
          ctx.loader.group.visible = false; ctx.boss.group.visible = false;
          ctx.crewA.group.visible = false; ctx.crewB.group.visible = false;
          ctx.handoffCrates.visible = false;
          ctx.hero.group.visible = true;
          ctx.escorts.forEach(function (v) { v.group.visible = true; });
          ctx.driver.reset(0);
        },
        update: function (t, dt, ctx) {
          const p = M.smooth(t / 4.5);
          const pose = ctx.driver.update(dt, 15.5);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.2) * 0.018 });
          M.animateVehicle(ctx.hero, ctx.time, 15.5);
          const total = M.routeLength(ctx.route);
          const d = ctx.driver.d;
          ctx.escorts.forEach(function (car, i) {
            const gap = M.lerp(13 + i * 10, 9 + i * 11, p);
            const cp = M.roadDrive(ctx.route, M.clamp(d - gap, 0, total), { lane: false });
            M.place(car, cp, ctx.time, { tiltRoll: Math.sin(t * 2.4 + i) * 0.02 });
            M.animateVehicle(car, ctx.time, 15);
          });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.5);
          const trail = ctx.escorts[1]._scenePose || ctx.hero._scenePose;
          const lead = ctx.hero._scenePose;
          const h = trail.h || 0;
          const fx = Math.sin(h), fz = Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
          const gy = trail.y != null ? trail.y : M.surfaceAt(trail.x, trail.z);
          return M.cam(
            trail.x - fx * M.lerp(13.0, 9.8, p) + rx * M.lerp(-1.5, 1.5, p),
            gy + M.lerp(5.6, 4.0, p),
            trail.z - fz * M.lerp(13.0, 9.8, p) + rz * M.lerp(-1.5, 1.5, p),
            lead.x, lead.y + 1.3, lead.z, M.lerp(52, 45, p), 0
          );
        }
      },
      {
        id: 'coralHandoff', start: 13.0, end: 17.5,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.storeProps.visible = false; ctx.openCrate.visible = false;
          ctx.loader.group.visible = false; ctx.boss.group.visible = false;
          ctx.crewA.group.visible = true; ctx.crewB.group.visible = true;
          ctx.handoffCrates.visible = true;
          ctx.hero.group.visible = true;
          ctx.escorts.forEach(function (v) { v.group.visible = false; });
          M.place(ctx.hero, { x: ctx.stop.x, z: ctx.stop.z, h: -Math.PI / 2 }, 0);
        },
        update: function (t, dt, ctx) {
          ctx.crewA.setMoving(true); ctx.crewA.update(dt); ctx.crewB.update(dt);
          ctx.handoffCrates.rotation.y = 0.45 + Math.sin(t * 0.8) * 0.02;
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.5), s = ctx.stop, gy = ctx.stopY;
          return M.cam(
            s.x + M.lerp(10.8, 6.8, p), gy + M.lerp(4.4, 2.0, p), s.z + M.lerp(11.4, 8.2, p),
            s.x - 1.2, gy + 1.2, s.z + 1.6, M.lerp(52, 42, p), M.lerp(0.025, -0.02, p)
          );
        }
      },
      {
        id: 'gameplayStart', start: 17.5, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.storeProps.visible = false; ctx.openCrate.visible = false;
          ctx.loader.group.visible = false; ctx.boss.group.visible = false;
          ctx.crewA.group.visible = false; ctx.crewB.group.visible = false;
          ctx.handoffCrates.visible = false;
          ctx.escorts.forEach(function (v) { v.group.visible = false; });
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
      { start: 0.6, end: 4.0, kicker: 'SECOND AMENDMENT · PARK LOOP B', title: 'ENFORCER ROLL CALL', sub: 'CARTEL DEL SOL · RIFLES FOR THE CREWS' },
      { start: 17.7, end: 21.6, kicker: 'ARMORY TRUCK READY', title: 'ENFORCER ROLL CALL', sub: 'LOAD AT THE GUN STORE · ARM 3 ENFORCER CREWS' }
    ],
    captions: [
      { start: 0.8, end: 4.1, speaker: 'Storefront Boss', text: 'The Second Amendment back room is empty. Every crate goes out to Cartel del Sol enforcers tonight.' },
      { start: 4.7, end: 8.1, speaker: 'Storefront Boss', text: 'Chinese-made rifles, rebuilt here, stamped through the storefront. MAQ-25 money pays for all of it.' },
      { start: 8.9, end: 12.7, speaker: 'Dispatch', text: 'Two enforcer cars will ride with you. Stay on the roads — no cutting through yards, fences, or trees.' },
      { start: 13.4, end: 17.0, speaker: 'Coral Club Crew', text: 'Drop the first crate here. The crews at the motel and the mansion are waiting.' },
      { start: 17.8, end: 21.9, speaker: 'Dispatch', text: 'You are in the armory truck. Load the rifles at Second Amendment and arm all three enforcer crews.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
