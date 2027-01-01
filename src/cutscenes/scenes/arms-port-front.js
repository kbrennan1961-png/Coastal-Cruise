/* Second Amendment: Paper Front - Port City river port import down River Port Road to the gun store front. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'arms-port-front';
  const DURATION = 22.0;

  function label(parent, text, opts) {
    const o = opts || {};
    const w = o.w || 256, h = o.h || 96;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = o.bg || '#171d22';
    g.fillRect(0, 0, w, h);
    if (o.border) { g.strokeStyle = o.border; g.lineWidth = Math.max(3, h * 0.06); g.strokeRect(4, 4, w - 8, h - 8); }
    const lines = String(text).split('\n');
    const size = o.size || Math.floor(h / (lines.length * 1.25));
    g.font = '900 ' + size + 'px monospace';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = o.fg || '#f1e6c5';
    lines.forEach(function (line, i) { g.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.08); });
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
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
  function crate(parent, x, y, z, ry, text, sub) {
    const g = new THREE.Group();
    M.box(g, 1.15, 0.58, 0.78, 0x3d443c, 0, 0.29, 0);
    M.box(g, 1.2, 0.07, 0.82, 0x171c19, 0, 0.58, 0);
    [-0.38, 0.38].forEach(function (bx) { M.box(g, 0.085, 0.6, 0.82, 0x171c19, bx, 0.29, 0); });
    M.box(g, 0.16, 0.055, 0.055, 0xc7a33f, 0.42, 0.4, 0.4);
    M.box(g, 0.16, 0.055, 0.055, 0xc7a33f, 0.42, 0.2, 0.4);
    label(g, text, { w: 256, h: 104, size: 28, bg: '#2e3c31', fg: '#f0e6c6', border: '#c7a33f', pw: 0.86, ph: 0.34, x: 0, y: 0.34, z: 0.4 });
    if (sub) label(g, sub, { w: 256, h: 64, size: 22, bg: '#181e22', fg: '#8fe7ff', border: '#2d6f86', pw: 0.72, ph: 0.17, x: 0, y: 0.63, z: 0.32, rx: -Math.PI / 2 });
    g.position.set(x, y, z); g.rotation.y = ry || 0; parent.add(g); return g;
  }
  function makeCase(parent, name, color, glow) {
    const g = new THREE.Group();
    M.box(g, 0.74, 0.46, 0.34, color || 0x39434d, 0, 0.23, 0);
    M.box(g, 0.8, 0.06, 0.38, 0x11161c, 0, 0.48, 0);
    M.box(g, 0.52, 0.045, 0.05, glow || 0x5ff5ff, 0, 0.14, 0.2);
    M.box(g, 0.52, 0.045, 0.05, glow || 0x5ff5ff, 0, 0.34, 0.2);
    return M.adopt(parent, g, name);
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
      const stage = ctx.stage = M.stage(api, 'PortFrontBriefing');
      const py = M.surfaceAt(c.pickup.x, c.pickup.z);
      ctx.portY = py;
      ctx.portGroup = new THREE.Group();
      ctx.portGroup.name = 'PortChineseArmsProps';
      ctx.portGroup.position.set(c.pickup.x - 1.2, py + 0.02, c.pickup.z + 1.8);
      ctx.portGroup.rotation.y = 0.2;
      crate(ctx.portGroup, 0, 0, 0, 0.05, 'SECOND AMENDMENT\nPORT CITY BERTH 4', '中国 → NEON → RIVER PORT');
      crate(ctx.portGroup, 1.22, 0, 0.15, -0.07, 'RIFLES · 7.62\nHOLD FOR DEL SOL');
      crate(ctx.portGroup, 0.6, 0.62, 0.05, 0.03, 'ARMS · 12 CRATES\nPROPERTY OF DEL SOL');
      stage.add(ctx.portGroup);
      ctx.case = makeCase(stage, 'PortArmsManifestCase', 0x323b43, 0xffb347);
      ctx.case.position.set(c.pickup.x + 0.9, py + 0.7, c.pickup.z + 0.4);
      ctx.docker = M.redneck(stage, 'PortArmsDockworker', { clip: 'Idle' });
      ctx.contact = M.nechaev(stage, 'PortArmsCartelContact', { clip: 'Idle' });
      M.placeGround(ctx.docker.group, c.pickup.x - 2.6, c.pickup.z + 2.6, 2.5, 0);
      M.placeGround(ctx.contact.group, c.pickup.x + 2.2, c.pickup.z + 2.4, 2.8, 0);

      // Storefront dressing: arms crates tucked in the open west lot beside the truck.
      ctx.storeGroup = new THREE.Group();
      ctx.storeGroup.name = 'SecondAmendmentArmsProps';
      const sy = M.surfaceAt(c.drop.x, c.drop.z);
      ctx.storeGroup.position.set(c.drop.x - 1.8, sy + 0.02, c.drop.z - 3.0);
      ctx.storeGroup.rotation.y = -0.35;
      crate(ctx.storeGroup, 0, 0, 0, 0.02, 'SECOND AMENDMENT\nGUNS & AMMO · FRONT');
      crate(ctx.storeGroup, 1.16, 0, 0.16, -0.06, 'PAPER STOCK\nDEL SOL ARMS');
      crate(ctx.storeGroup, 0.52, 0.62, 0.04, 0.04, 'STORE FRONT\nLAUNDRY');
      stage.add(ctx.storeGroup);
      ctx.storeClerk = M.redneck(stage, 'StorefrontArmsClerk', { clip: 'Idle' });
      ctx.storeBoss = M.nechaev(stage, 'StorefrontCartelBoss', { clip: 'Idle' });

      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'PaperFrontCourierTruck');
      ctx.portRoute = M.roadRoute([
        [c.pickup.x, c.pickup.z],
        [87.8, -32.01],
        [93.52, 21.25],
        [c.drop.x, c.drop.z]
      ]);
      ctx.driver = M.routeDriver(ctx.portRoute, { lane: 'auto', accel: 18 });
      ctx.driver.reset(0);
      M.finish(stage);
    },
    shots: [
      {
        id: 'portBerthEstablish', start: 0, end: 4.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = false;
          ctx.portGroup.visible = true; ctx.case.visible = false;
          ctx.docker.group.visible = true; ctx.contact.group.visible = true;
          ctx.storeGroup.visible = false;
          ctx.storeClerk.group.visible = false; ctx.storeBoss.group.visible = false;
        },
        update: function (t, dt, ctx) {
          ctx.docker.setMoving(true); ctx.docker.update(dt); ctx.contact.update(dt);
          ctx.portGroup.rotation.y = 0.2 + Math.sin(t * 0.7) * 0.015;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4), gy = ctx.portY;
          const cx = ctx.cfg.pickup.x, cz = ctx.cfg.pickup.z;
          return M.orbit({ x: cx, y: gy + 1.2, z: cz }, M.lerp(30, 17, p),
            M.lerp(-1.5, -0.35, p), M.lerp(15, 8, p), 1.1, M.lerp(57, 48, p));
        }
      },
      {
        id: 'portArmsLoad', start: 4.4, end: 8.8,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.portGroup.visible = true; ctx.case.visible = true;
          ctx.docker.group.visible = true; ctx.contact.group.visible = true;
          ctx.storeGroup.visible = false;
          ctx.storeClerk.group.visible = false; ctx.storeBoss.group.visible = false;
        },
        update: function (t, dt, ctx) {
          const p = M.smooth(t / 4.4), gy = ctx.portY;
          ctx.docker.setMoving(true); ctx.docker.update(dt); ctx.contact.update(dt);
          const x = M.lerp(ctx.cfg.pickup.x - 1.2, ctx.cfg.pickup.x + 1.6, p);
          const z = M.lerp(ctx.cfg.pickup.z + 1.2, ctx.cfg.pickup.z - 0.2, p);
          ctx.case.position.set(x, gy + 0.8 + Math.sin(p * Math.PI) * 0.2, z);
          ctx.case.rotation.y = p * 0.5;
          ctx.portGroup.rotation.y = 0.2 + Math.sin(t * 0.7) * 0.015;
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4), gy = ctx.portY;
          const cx = ctx.cfg.pickup.x, cz = ctx.cfg.pickup.z;
          return M.cam(
            cx + M.lerp(-5.0, -2.2, p), gy + M.lerp(1.05, 1.8, p), cz + M.lerp(6.2, 4.2, p),
            cx - 0.2, gy + 0.85, cz + 1.6, M.lerp(40, 33, p), M.lerp(-0.03, 0.025, p)
          );
        }
      },
      {
        id: 'portAccessRoad', start: 8.8, end: 13.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.portGroup.visible = false; ctx.case.visible = false;
          ctx.docker.group.visible = false; ctx.contact.group.visible = false;
          ctx.storeGroup.visible = false;
          ctx.storeClerk.group.visible = false; ctx.storeBoss.group.visible = false;
          ctx.hero.group.visible = true;
          ctx.driver.reset(24);
        },
        update: function (t, dt, ctx) {
          const pose = ctx.driver.update(dt, 24);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.1) * 0.02 });
          M.animateVehicle(ctx.hero, ctx.time, 24);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2);
          return M.tracking(ctx.hero, M.lerp(14, 9, p), M.lerp(5.4, 2.7, p), M.lerp(5.0, -4.6, p), 11, M.lerp(55, 44, p));
        }
      },
      {
        id: 'storeFrontUnload', start: 13.0, end: 17.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.portGroup.visible = false; ctx.case.visible = false;
          ctx.docker.group.visible = false; ctx.contact.group.visible = false;
          ctx.storeGroup.visible = true;
          ctx.storeClerk.group.visible = true; ctx.storeBoss.group.visible = true;
          ctx.hero.group.visible = true;
          M.place(ctx.hero, { x: ctx.cfg.drop.x, z: ctx.cfg.drop.z, h: Math.PI / 2 }, 0);
          const cs = ctx.cfg.drop;
          const gy = M.surfaceAt(cs.x, cs.z);
          M.placeGround(ctx.storeClerk.group, cs.x - 3.4, cs.z - 1.3, 2.7, 0);
          M.placeGround(ctx.storeBoss.group, cs.x + 3.0, cs.z - 2.7, 3.3, 0);
        },
        update: function (t, dt, ctx) {
          const p = M.smooth(t / 4.4);
          ctx.storeClerk.setMoving(true); ctx.storeClerk.update(dt); ctx.storeBoss.update(dt);
          ctx.storeGroup.rotation.y = -0.35 + Math.sin(t * 0.6) * 0.015;
          const cs = ctx.cfg.drop, gy = M.surfaceAt(cs.x, cs.z);
          ctx.case.visible = true;
          ctx.case.position.set(cs.x - 0.6 + p * 1.8, gy + 0.8 + Math.sin(p * Math.PI) * 0.12, cs.z - 1.3 + p * 0.8);
          ctx.case.rotation.y = 0.4 + p * 0.6;
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4), cs = ctx.cfg.drop;
          const gy = M.surfaceAt(cs.x, cs.z);
          // Low push across the lot toward the Second Amendment facade.
          return M.cam(
            cs.x + M.lerp(-11.0, -7.5, p), gy + M.lerp(4.9, 2.4, p), cs.z + M.lerp(10.5, 8.2, p),
            cs.x + 3.2, gy + 2.6, cs.z - 7.0, M.lerp(55, 44, p), 0
          );
        }
      },
      {
        id: 'gameplayStart', start: 17.4, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.portGroup.visible = false; ctx.case.visible = false;
          ctx.docker.group.visible = false; ctx.contact.group.visible = false;
          ctx.storeGroup.visible = false;
          ctx.storeClerk.group.visible = false; ctx.storeBoss.group.visible = false;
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
      { start: 0.6, end: 4.0, kicker: 'PORT CITY · RIVER PORT', title: 'PAPER FRONT', sub: 'CHINESE ARMS · SECOND AMENDMENT LAUNDRY' },
      { start: 17.6, end: 21.4, kicker: 'SECOND AMENDMENT FRONT', title: 'PAPER FRONT', sub: 'LOAD AT RIVER PORT · DELIVER TO THE GUN STORE' }
    ],
    captions: [
      { start: 0.8, end: 4.0, speaker: 'Port Manifest', text: 'Twelve crates of Chinese rifles, routed through Neon Island City and cleared at Port City Berth 4 at the end of River Port Road.' },
      { start: 4.7, end: 8.4, speaker: 'Dock Worker', text: 'Every crate is stamped for Second Amendment. The storefront makes the paper look like legal stock.' },
      { start: 9.0, end: 12.6, speaker: 'Cartel Contact', text: 'Take River Port Road under Main Street Bridge into town. The Cartel del Sol arms pipeline runs on MAQ-25 money.' },
      { start: 13.4, end: 17.0, speaker: 'Storefront Boss', text: 'Drive it into the loading lot. Keep the cargo clean — that ledger has to balance.' },
      { start: 17.7, end: 21.6, speaker: 'Dispatch', text: 'You are in the pickup. Load the Chinese arms at Port City Berth 4 and deliver them to Second Amendment.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
