/* Coastal Cruise - reusable in-engine cutscene director.
 *
 * Cutscenes run inside the live Three.js world: scripted cameras, staged
 * characters/aircraft/props, DOM letterbox bars, title cards, subtitles and a
 * skippable timeline. They intentionally keep the world simulation running
 * underneath so ambient traffic, guards and weather stay alive; the director
 * overrides the camera and any actors it stages after the normal world update.
 */
(function () {
  'use strict';

  const CC = window.CC = window.CC || {};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => {
    const c = clamp(Number(t) || 0, 0, 1);
    return c * c * (3 - 2 * c);
  };
  const wrap = (v, a, b) => {
    let x = v;
    while (x < a) x += (b - a);
    while (x > b) x -= (b - a);
    return x;
  };

  function groundAt(x, z) {
    if (CC.getSurfaceHeight) {
      try {
        const y = CC.getSurfaceHeight(x, z, { mode: 'pedestrian' });
        if (isFinite(y)) return y;
      } catch (e) {}
    }
    if (CC.heightAt) {
      const y = CC.heightAt(x, z);
      if (isFinite(y)) return y;
    }
    return 1.3;
  }

  /* ------------------------------------------------------------------ */
  /* Shared cutscene prop builders                                       */
  /* ------------------------------------------------------------------ */
  const propAssets = {
    baleGeo: null,
    strapGeo: null,
    baleMats: {},
    strapMats: {}
  };
  function baleParts() {
    if (!propAssets.baleGeo) {
      propAssets.baleGeo = new THREE.BoxGeometry(1.55, 0.62, 0.95);
      propAssets.strapGeo = new THREE.BoxGeometry(0.16, 0.66, 1.0);
    }
    return propAssets;
  }
  function makeBale(kind, scale) {
    const P = baleParts();
    const key = kind === 'white' ? 'white' : 'green';
    if (!P.baleMats[key]) {
      P.baleMats[key] = new THREE.MeshLambertMaterial({
        color: key === 'white' ? 0xf1ead8 : 0x789657,
        flatShading: true
      });
      P.strapMats[key] = new THREE.MeshLambertMaterial({
        color: key === 'white' ? 0x9b8b6d : 0x4f6139,
        flatShading: true
      });
    }
    const g = new THREE.Group();
    const main = new THREE.Mesh(P.baleGeo, P.baleMats[key]);
    main.castShadow = true; main.receiveShadow = true;
    g.add(main);
    [-0.48, 0.48].forEach(function (x) {
      const s = new THREE.Mesh(P.strapGeo, P.strapMats[key]);
      s.position.x = x;
      s.castShadow = true;
      g.add(s);
    });
    g.scale.setScalar(scale == null ? 0.88 : scale);
    g.traverse(function (o) { o.userData.dynamic = true; });
    return g;
  }

  function makeCargoBales() {
    const group = new THREE.Group();
    group.name = 'CutsceneCargo';
    // Staged on the open apron in front of the Su-27 line / east hangar,
    // clear of the jet noses (which reach z -295.4) and the perimeter fence.
    const specs = [
      [39.55, -291.0, 0.18, 0, 'white'],
      [39.0, -292.0, -0.32, 0, 'green'],
      [40.25, -291.5, 0.62, 0, 'white'],
      [38.3, -290.75, -0.52, 0, 'green'],
      [39.3, -291.0, 0.36, 1, 'green']
    ];
    specs.forEach(function (s, i) {
      const bale = makeBale(i % 2 === 0 ? 'white' : 'green', 0.9);
      bale.position.set(s[0], groundAt(s[0], s[1]) + 0.34 + s[3] * 0.58, s[1]);
      bale.rotation.y = s[2];
      group.add(bale);
    });
    // A couple of dark supply crates beside the stack.
    const crateMat = new THREE.MeshLambertMaterial({ color: 0x6b5a45, flatShading: true });
    [[40.9, -292.25, 0.95, 0.72, 0.8], [37.75, -292.2, 1.05, 0.6, 0.72]].forEach(function (c) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(c[2], c[3], c[4]), crateMat);
      box.position.set(c[0], groundAt(c[0], c[1]) + c[3] * 0.5 + 0.02, c[1]);
      box.castShadow = true; box.receiveShadow = true;
      box.userData.dynamic = true;
      group.add(box);
    });
    group.traverse(function (o) { o.userData.dynamic = true; });
    return group;
  }

  function makeCutsceneApache() {
    const root = new THREE.Group();
    root.name = 'CutsceneApache';
    const baked = CC.AssetLoader && CC.AssetLoader.buildModel
      ? CC.AssetLoader.buildModel('apache', { scale: 1 }) : null;
    if (baked) root.add(baked);
    const rotors = (baked && baked.userData && baked.userData.rotors) || {};
    const bales = [];
    // Same under-belly loadout positions as the live smuggling Apaches.
    for (let i = 0; i < 6; i++) {
      const bale = makeBale(i % 2 === 0 ? 'white' : 'green', 0.58);
      bale.position.set(i < 3 ? -0.42 : 0.42, 0.98, -1.45 + (i % 3) * 1.45);
      bale.rotation.y = Math.PI / 2;
      bale.visible = true;
      root.add(bale);
      bales.push(bale);
    }
    root.rotation.order = 'YXZ';
    root.traverse(function (o) { o.userData.dynamic = true; });
    return {
      group: root,
      baked: baked,
      mainRotor: rotors.main || null,
      tailRotor: rotors.tail || null,
      bales: bales,
      spin: 0,
      x: 92, y: groundAt(92, -299) + 0.03, z: -299,
      heading: -0.35
    };
  }

  function posePed(ped, x, z, heading, speed, dt) {
    if (!ped) return;
    const gy = groundAt(x, z) + (ped.footOffset || 0);
    ped.pos.set(x, gy, z);
    ped.heading = heading;
    ped.speed = speed || 0;
    ped.isSwimming = false;
    ped.swimDepth = 0;
    ped.setVisible(true);
    ped.syncMesh(dt || 0, false);
  }

  function guardUsesRig(guard) {
    return !!(guard && (guard.rig || guard.useWehrmacht));
  }
  function stageGuardSaved(guard) {
    if (!guard || !guard.group) return null;
    const g = guard.group;
    const rigged = guardUsesRig(guard);
    return {
      guard: guard,
      rigged: rigged,
      px: g.position.x, py: g.position.y, pz: g.position.z,
      ry: g.rotation.y,
      visible: g.visible,
      legL: !rigged && guard.legL ? guard.legL.rotation.x : 0,
      legR: !rigged && guard.legR ? guard.legR.rotation.x : 0,
      armL: !rigged && guard.armL ? guard.armL.rotation.x : 0,
      armR: !rigged && guard.armR ? guard.armR.rotation.x : 0,
      rifleRx: !rigged && guard.rifle ? guard.rifle.rotation.x : 0,
      riflePx: !rigged && guard.rifle ? guard.rifle.position.x : 0
    };
  }
  function restoreGuard(saved) {
    if (!saved || !saved.guard || !saved.guard.group) return;
    const g = saved.guard.group;
    g.position.set(saved.px, saved.py, saved.pz);
    g.rotation.y = saved.ry;
    g.visible = saved.visible !== false;
    if (!saved.rigged) {
      if (saved.guard.legL) saved.guard.legL.rotation.x = saved.legL;
      if (saved.guard.legR) saved.guard.legR.rotation.x = saved.legR;
      if (saved.guard.armL) saved.guard.armL.rotation.x = saved.armL;
      if (saved.guard.armR) saved.guard.armR.rotation.x = saved.armR;
      if (saved.guard.rifle) {
        saved.guard.rifle.rotation.x = saved.rifleRx;
        saved.guard.rifle.position.x = saved.riflePx;
      }
    }
    if (saved.guard.setStaged) saved.guard.setStaged(false);
  }
  function stageGuard(guard, x, z, heading) {
    if (!guard || !guard.group) return;
    guard.group.visible = true;
    guard.group.position.set(x, groundAt(x, z) + (guard.footOffset || 0), z);
    guard.group.rotation.y = heading;
    if (guard.setStaged) guard.setStaged(true);
    if (guardUsesRig(guard)) return;
    if (guard.legL) guard.legL.rotation.x = 0;
    if (guard.legR) guard.legR.rotation.x = 0;
    if (guard.armL) guard.armL.rotation.x = -0.72;
    if (guard.armR) guard.armR.rotation.x = -0.95;
    if (guard.rifle) {
      guard.rifle.rotation.x = -0.18;
      guard.rifle.position.x = 0.12;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Overlay DOM                                                         */
  /* ------------------------------------------------------------------ */
  const S = {
    active: false,
    id: null,
    def: null,
    time: 0,
    duration: 0,
    shotIndex: -1,
    ctx: null,
    saved: null,
    savedSpawn: null,
    savedGuards: [],
    onComplete: null,
    overlay: null,
    dom: null,
    cardIndex: -99,
    captionIndex: -99,
    lastFade: -1
  };

  function ensureDom() {
    if (S.overlay) return S.dom;
    const root = document.createElement('div');
    root.id = 'cutsceneOverlay';
    root.className = 'cutsceneOverlay hidden';
    root.setAttribute('aria-live', 'polite');
    root.innerHTML =
      '<div class="cutsceneBar top"></div>' +
      '<div class="cutsceneBar bottom"></div>' +
      '<div class="cutsceneTitleCard">' +
        '<div class="cutsceneKicker"></div>' +
        '<div class="cutsceneTitle"></div>' +
        '<div class="cutsceneTitleSub"></div>' +
      '</div>' +
      '<div class="cutsceneCaption">' +
        '<span class="cutsceneSpeaker"></span><span class="cutsceneLine"></span>' +
      '</div>' +
      '<div class="cutsceneSkip">SPACE / ENTER / ESC &nbsp;—&nbsp; SKIP INTRO</div>' +
      '<div class="cutsceneFade"></div>';
    document.body.appendChild(root);
    S.overlay = root;
    S.dom = {
      root: root,
      card: root.querySelector('.cutsceneTitleCard'),
      kicker: root.querySelector('.cutsceneKicker'),
      title: root.querySelector('.cutsceneTitle'),
      titleSub: root.querySelector('.cutsceneTitleSub'),
      caption: root.querySelector('.cutsceneCaption'),
      speaker: root.querySelector('.cutsceneSpeaker'),
      line: root.querySelector('.cutsceneLine'),
      fade: root.querySelector('.cutsceneFade')
    };
    root.addEventListener('click', function () {
      if (S.active) skip();
    });
    return S.dom;
  }

  function updateOverlay(t, def) {
    const dom = S.dom;
    if (!dom) return;
    // Title cards.
    const cards = def.titleCards || [];
    let ci = -1;
    for (let i = 0; i < cards.length; i++) {
      if (t >= cards[i].start && t <= cards[i].end) { ci = i; break; }
    }
    if (ci !== S.cardIndex) {
      S.cardIndex = ci;
      const c = ci >= 0 ? cards[ci] : null;
      if (c) {
        dom.kicker.textContent = c.kicker || '';
        dom.title.textContent = c.title || '';
        dom.titleSub.textContent = c.sub || '';
      }
    }
    if (ci >= 0) {
      const c = cards[ci];
      const a = Math.min(
        smooth((t - c.start) / 0.55),
        smooth((c.end - t) / 0.5)
      );
      dom.card.style.opacity = String(a);
      dom.card.style.transform = 'translateY(' + ((1 - a) * 10).toFixed(2) + 'px)';
    } else {
      dom.card.style.opacity = '0';
    }
    // Subtitles.
    const caps = def.captions || [];
    let si = -1;
    for (let i = 0; i < caps.length; i++) {
      if (t >= caps[i].start && t <= caps[i].end) { si = i; break; }
    }
    if (si !== S.captionIndex) {
      S.captionIndex = si;
      const c = si >= 0 ? caps[si] : null;
      if (c) {
        dom.speaker.textContent = c.speaker ? c.speaker.toUpperCase() : '';
        dom.line.textContent = c.text || '';
      }
    }
    if (si >= 0) {
      const c = caps[si];
      const a = Math.min(
        smooth((t - c.start) / 0.16),
        smooth((c.end - t) / 0.22)
      );
      dom.caption.style.opacity = String(a);
    } else {
      dom.caption.style.opacity = '0';
    }
    // Opening/closing fade from/to black.
    let fade = 0;
    if (t < 0.9) fade = 1 - smooth(t / 0.9);
    if (t > S.duration - 0.85) fade = Math.max(fade, smooth((t - (S.duration - 0.85)) / 0.85));
    if (Math.abs(fade - S.lastFade) > 0.001) {
      S.lastFade = fade;
      dom.fade.style.opacity = String(fade);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Shot helpers                                                        */
  /* ------------------------------------------------------------------ */
  function applyApache(ctx, dt, t) {
    const A = ctx.apache;
    if (!A || !A.group) return;
    const launch = ctx.shots.apacheLaunch;
    const flight = ctx.shots.apacheFlight;
    let x = 92, z = -299, alt = 0.03, heading = -0.35, pitch = 0, bank = 0, spinRate = 2.0;
    if (launch && t >= launch.start && t < launch.end) {
      const p = clamp((t - launch.start) / (launch.end - launch.start), 0, 1);
      const spool = smooth(clamp(p / 0.28, 0, 1));
      const lift = smooth(clamp((p - 0.18) / 0.55, 0, 1));
      const drift = smooth(clamp((p - 0.25) / 0.75, 0, 1));
      const yaw = smooth(clamp((p - 0.22) / 0.68, 0, 1));
      x = lerp(92, 90.5, drift);
      z = lerp(-299, -305, drift);
      alt = 0.03 + lift * 11.2;
      heading = lerp(-0.35, -2.05, yaw);
      pitch = 0.04 * drift;
      bank = -0.08 * drift + Math.sin(p * Math.PI) * 0.03;
      spinRate = lerp(2.0, 30.0, spool);
      A.spin += spinRate * dt;
    } else if (flight && t >= flight.start) {
      const p = clamp((t - flight.start) / (flight.end - flight.start), 0, 1);
      const e = smooth(p);
      x = lerp(90.5, 24, e);
      z = lerp(-305, -336, e);
      alt = lerp(11.23, 26.5, e);
      heading = lerp(-2.05, -2.18, e);
      pitch = lerp(0.04, 0.10, p);
      bank = Math.sin(p * Math.PI) * -0.10;
      spinRate = 30.0;
      A.spin += spinRate * dt;
    } else {
      A.spin += spinRate * dt;
    }
    const y = groundAt(x, z) + alt;
    A.group.position.set(x, y, z);
    A.group.rotation.order = 'YXZ';
    A.group.rotation.set(pitch || 0, heading || 0, bank || 0);
    if (A.mainRotor) A.mainRotor.rotation.y = A.spin;
    if (A.tailRotor) A.tailRotor.rotation.x = A.spin * 1.15;
    A.x = x; A.y = y; A.z = z; A.heading = heading || 0;
  }

  function stageGuardSet(ctx, placements) {
    const guards = (ctx && ctx.guards) || [];
    for (let i = 0; i < guards.length; i++) {
      const g = guards[i];
      if (!g || !g.group) continue;
      const p = placements && placements[i];
      if (p) {
        stageGuard(g, p[0], p[1], p[2]);
      } else {
        g.group.visible = false;
        if (g.setStaged) g.setStaged(true);
      }
    }
  }
  function hidePed(ctx) {
    if (!ctx || !ctx.ped) return;
    if (ctx.ped.setVisible) ctx.ped.setVisible(false);
    else if (ctx.ped.group) ctx.ped.group.visible = false;
  }

  function cameraAt(shot, t) {
    return shot.camera(clamp(t, 0, shot.end - shot.start), shot);
  }

  /* ------------------------------------------------------------------ */
  /* NWO Airbase intro cutscene definition                               */
  /* Remade around the upgraded airbase kit: supplied curved hangars,    */
  /* control tower, F-16/Su-27/F-15I/Me-163/Su-25 flight lines, Apaches,*/
  /* radar dish, runway lights, rigged Wehrmacht guards and NWO sign.    */
  /* ------------------------------------------------------------------ */
  const NWO_SHOTS = [
    {
      id: 'gateSign', start: 0.0, end: 3.4,
      enter: function (ctx) {
        hidePed(ctx);
        if (ctx.balesGroup) ctx.balesGroup.visible = false;
        if (ctx.apache) ctx.apache.group.visible = false;
        stageGuardSet(ctx, null);
      },
      update: function (t, dt, ctx) {
        if (ctx.balesGroup) ctx.balesGroup.visible = false;
      },
      camera: function (t, shot) {
        const ctx = CURRENT_CTX;
        const p = smooth(t / (shot.end - shot.start));
        const ay = ctx.airportY == null ? 1.3 : ctx.airportY;
        return {
          x: lerp(-22, -34, p),
          y: ay + lerp(7.35, 6.95, p),
          z: lerp(-243, -252.5, p),
          lx: lerp(-58, -60, p),
          ly: ay + lerp(7.75, 7.45, p),
          lz: -289,
          fov: lerp(47, 43.5, p)
        };
      }
    },
    {
      id: 'baseReveal', start: 3.4, end: 8.2,
      enter: function (ctx) {
        hidePed(ctx);
        if (ctx.balesGroup) ctx.balesGroup.visible = false;
        if (ctx.apache) ctx.apache.group.visible = true;
        stageGuardSet(ctx, null);
      },
      update: function (t, dt, ctx) {
        applyApache(ctx, dt, ctx.time);
      },
      camera: function (t, shot) {
        const ctx = CURRENT_CTX;
        const p = smooth(t / (shot.end - shot.start));
        const ay = ctx.airportY == null ? 1.3 : ctx.airportY;
        return {
          x: lerp(-30, 66, p),
          y: ay + lerp(35, 25.5, p),
          z: lerp(-240, -246, p),
          lx: lerp(-2, 20, p),
          ly: ay + 5.0,
          lz: lerp(-318, -316, p),
          fov: lerp(54, 50, p)
        };
      }
    },
    {
      id: 'nechaevWalk', start: 8.2, end: 13.6,
      enter: function (ctx) {
        if (ctx.balesGroup) ctx.balesGroup.visible = false;
        if (ctx.apache) ctx.apache.group.visible = true;
        stageGuardSet(ctx, null);
      },
      update: function (t, dt, ctx) {
        const x = 22.4 + t * 1.55;
        posePed(ctx.ped, x, -292.8, Math.PI / 2, 1.55, dt);
        applyApache(ctx, dt, ctx.time);
      },
      camera: function (t, shot) {
        const x = 22.4 + t * 1.55;
        const gy = groundAt(x, -292.8);
        const p = smooth(t / (shot.end - shot.start));
        return {
          x: x + 3.55,
          y: gy + 1.70,
          z: -288.25,
          lx: x + 0.12,
          ly: gy + 1.28,
          lz: -293.15,
          fov: lerp(45, 42, p)
        };
      }
    },
    {
      id: 'cargoGuards', start: 13.6, end: 19.0,
      enter: function (ctx) {
        if (ctx.apache) ctx.apache.group.visible = false;
        if (ctx.balesGroup) ctx.balesGroup.visible = true;
        ctx.ped.setVisible(true);
        stageGuardSet(ctx, [
          [40.8, -290.2, 2.6],
          [38.25, -293.15, 0.55]
        ]);
      },
      update: function (t, dt, ctx) {
        posePed(ctx.ped, 37.0, -290.25, 1.05, 0, dt);
      },
      camera: function (t, shot) {
        const p = smooth(t / (shot.end - shot.start));
        const gy = groundAt(39.0, -292.0);
        return {
          x: lerp(32.2, 33.4, p),
          y: gy + lerp(2.08, 2.0, p),
          z: lerp(-288.3, -288.9, p),
          lx: lerp(39.1, 39.6, p),
          ly: gy + 1.12,
          lz: lerp(-291.8, -291.7, p),
          fov: lerp(46, 43, p)
        };
      }
    },
    {
      id: 'apacheLaunch', start: 19.0, end: 25.2,
      enter: function (ctx) {
        if (ctx.balesGroup) ctx.balesGroup.visible = false;
        if (ctx.apache) ctx.apache.group.visible = true;
        ctx.ped.setVisible(true);
        stageGuardSet(ctx, null);
      },
      update: function (t, dt, ctx) {
        posePed(ctx.ped, 86.8, -294.0, 2.35, 0, dt);
        applyApache(ctx, dt, ctx.time);
      },
      camera: function (t, shot) {
        const ctx = CURRENT_CTX;
        const p = smooth(t / (shot.end - shot.start));
        const A = ctx.apache;
        const gy = groundAt(100.4, -289.4);
        const tx = A ? A.x : 92;
        const ty = A ? A.y : groundAt(92, -299) + 0.8;
        const tz = A ? A.z : -299;
        return {
          x: lerp(100.4, 101.8, p),
          y: gy + lerp(2.35, 4.15, p),
          z: lerp(-289.4, -288.4, p),
          lx: tx - 0.2,
          ly: ty + lerp(1.2, 0.9, p),
          lz: tz + 0.2,
          fov: lerp(50, 43, p)
        };
      }
    },
    {
      id: 'apacheFlight', start: 25.2, end: 30.8,
      enter: function (ctx) {
        hidePed(ctx);
        if (ctx.balesGroup) ctx.balesGroup.visible = false;
        if (ctx.apache) ctx.apache.group.visible = true;
        stageGuardSet(ctx, null);
      },
      update: function (t, dt, ctx) {
        applyApache(ctx, dt, ctx.time);
      },
      camera: function (t, shot) {
        const ctx = CURRENT_CTX;
        const p = clamp(t / (shot.end - shot.start), 0, 1);
        const e = smooth(p);
        const A = ctx.apache;
        const ax = A ? A.x : lerp(90.5, 24, e);
        const az = A ? A.z : lerp(-305, -336, e);
        const ay = A ? A.y : groundAt(ax, az) + lerp(11.23, 26.5, e);
        const h = A ? A.heading : lerp(-2.05, -2.18, e);
        const fwd = { x: Math.sin(h), z: Math.cos(h) };
        const right = { x: Math.cos(h), z: -Math.sin(h) };
        return {
          x: ax - fwd.x * 18 + right.x * 7.5,
          y: ay + 6.4,
          z: az - fwd.z * 18 + right.z * 7.5,
          lx: ax + fwd.x * 18,
          ly: ay + 0.2,
          lz: az + fwd.z * 18,
          fov: 55,
          roll: 0.02
        };
      }
    },
    {
      id: 'finalHero', start: 30.8, end: 36.6,
      enter: function (ctx) {
        if (ctx.balesGroup) ctx.balesGroup.visible = false;
        if (ctx.apache) ctx.apache.group.visible = false;
        ctx.ped.setVisible(true);
        stageGuardSet(ctx, [
          [40.4, -293.7, 0],
          [45.4, -293.7, 0]
        ]);
      },
      update: function (t, dt, ctx) {
        posePed(ctx.ped, 42.9, -293.7, 0, 0, dt);
      },
      camera: function (t, shot) {
        const p = smooth(t / (shot.end - shot.start));
        const gy = groundAt(42.9, -293.7);
        return {
          x: 42.9,
          y: gy + lerp(2.34, 2.24, p),
          z: lerp(-288.0, -288.75, p),
          lx: 42.9,
          ly: gy + 1.5,
          lz: -295.8,
          fov: lerp(49, 47, p)
        };
      }
    }
  ];

  const DEFS = {
    'nwo-airbase-intro': {
      duration: 36.6,
      shots: NWO_SHOTS,
      titleCards: [
        {
          start: 3.5, end: 7.9,
          kicker: 'COASTAL CRUISE · NWO OPERATION',
          title: 'NEW WORLD ORDER AIRBASE',
          sub: 'CHAPTER 01 — FIRST SHIPMENT'
        },
        {
          start: 34.35, end: 36.05,
          kicker: 'NWO AIRBASE',
          title: 'OPERATION ONLINE',
          sub: 'NEW MISSIONS AVAILABLE — PRESS M'
        }
      ],
      captions: [
        { start: 0.8, end: 3.35, speaker: 'Narrator', text: 'The old coastal airfield now belongs to the New World Order.' },
        { start: 4.35, end: 7.75, speaker: 'Narrator', text: 'New hangars. A new tower. A flight line ready for war.' },
        { start: 9.1, end: 13.3, speaker: 'Major Nechaev', text: 'The airbase is mine. From here, we move product across the whole coast.' },
        { start: 14.65, end: 18.7, speaker: 'Major Nechaev', text: 'The cargo moves by air. My guards answer to me.' },
        { start: 20.15, end: 24.9, speaker: 'Major Nechaev', text: 'Load the Apaches. The island airstrip is waiting.' },
        { start: 26.1, end: 30.5, speaker: 'Major Nechaev', text: 'Beakon Seafood pays upfront. No names, no questions.' },
        { start: 31.7, end: 35.7, speaker: 'Major Nechaev', text: 'Every shipment funds the operation. Every mission starts here.' }
      ],
      titleCardAt: true
    }
  };

  // Current cutscene context for camera helpers (set while active).
  let CURRENT_CTX = null;

  function startCutscene(id, opts) {
    if (S.active) endCutscene(false, true);
    const def = DEFS[id];
    if (!def) return false;
    const G = CC.Game;
    if (!G || !G.started || !G.scene) return false;
    ensureDom();
    const ped = G.vehicles.pedestrian;
    if (!ped) return false;

    // Close any competing modal panels.
    if (CC.MissionMenu && CC.MissionMenu.isOpen && CC.MissionMenu.isOpen()) CC.MissionMenu.close(true);
    if (CC.GTA3UI && CC.GTA3UI.pause && CC.GTA3UI.pause.open) CC.GTA3UI.closePause();
    if (G.mapOpen && G.toggleFullMap) G.toggleFullMap(false);
    ['settings', 'help', 'volumePopup', 'vehiclePanel'].forEach(function (id2) {
      const el = document.getElementById(id2);
      if (el) el.classList.add('hidden');
    });
    if (CC.NPCSystem && CC.NPCSystem.clearWanted) CC.NPCSystem.clearWanted();

    S.active = true;
    S.id = id;
    S.def = def;
    S.time = 0;
    S.duration = def.duration;
    S.shotIndex = 0;
    S.onComplete = (opts && opts.onComplete) || null;
    S.cardIndex = -99;
    S.captionIndex = -99;
    S.lastFade = -1;
    S.saved = {
      ped: { x: ped.pos.x, z: ped.pos.z, h: ped.heading }
    };

    // Stage actors/props.
    const apache = makeCutsceneApache();
    const balesGroup = makeCargoBales();
    const guards = (CC.NPCSystem && CC.NPCSystem.airportGuards) || [];
    const savedGuards = [];
    for (let gi = 0; gi < guards.length; gi++) {
      if (guards[gi]) {
        const rec = stageGuardSaved(guards[gi]);
        if (rec) savedGuards.push(rec);
      }
    }
    const ctx = {
      G: G,
      ped: ped,
      apache: apache,
      balesGroup: balesGroup,
      guards: guards,
      airportY: groundAt(12, -312),
      time: 0,
      shots: {}
    };
    def.shots.forEach(function (sh) { ctx.shots[sh.id] = sh; });
    CURRENT_CTX = ctx;

    // Hide the live smuggler Apache parked at the same pad while the hero
    // aircraft is staged there. Marking the spawn stolen parks its live cycle.
    const spawns = CC.aircraftSpawns || [];
    const sp = spawns.filter(function (s) { return s.key === 'helicopter'; })
      .sort(function (a, b) { return Math.hypot(a.x - 92, a.z + 299) - Math.hypot(b.x - 92, b.z + 299); })[0];
    let savedSpawn = null;
    if (sp) {
      savedSpawn = {
        spawn: sp,
        stolen: !!sp.stolen,
        disabled: !!sp.disabled,
        visible: sp.model ? sp.model.visible : true
      };
      sp.stolen = true;
      sp.disabled = true;
      if (sp.model) sp.model.visible = false;
    }

    G.scene.add(apache.group);
    G.scene.add(balesGroup);
    S.ctx = ctx;
    S.savedGuards = savedGuards;
    S.savedSpawn = savedSpawn;
    // Chain the newly created cutscene prop materials into the PS2 tone-map
    // encode pass immediately (otherwise they can render dark for a beat).
    if (CC.PS2Pipeline && CC.PS2Pipeline.applyTextures) CC.PS2Pipeline.applyTextures();

    G.camera.up.set(0, 1, 0);
    S.saved.camFov = G.camera.fov;
    G.camera.position.set(-22, ctx.airportY + 7.35, -243);
    G.camera.fov = 47;
    G.camera.updateProjectionMatrix();

    document.body.classList.add('cutsceneActive');
    S.overlay.classList.remove('hidden');
    S.overlay.style.display = '';
    S.dom.card.style.opacity = '0';
    S.dom.caption.style.opacity = '0';
    S.dom.fade.style.opacity = '1';
    S.dom.kicker.textContent = '';
    S.dom.title.textContent = '';
    S.dom.titleSub.textContent = '';
    S.dom.speaker.textContent = '';
    S.dom.line.textContent = '';

    if (def.shots[0].enter) def.shots[0].enter(ctx, 0);
    updateCutscene(0, ped);
    return true;
  }

  function restorePedAndWorld() {
    const ctx = S.ctx;
    const G = CC.Game;
    if (S.savedSpawn) {
      const ss = S.savedSpawn;
      const sp = ss.spawn;
      if (sp) {
        sp.stolen = ss.stolen;
        sp.disabled = ss.disabled;
        if (sp.model) sp.model.visible = ss.visible;
      }
      S.savedSpawn = null;
    }
    if (S.savedGuards) {
      S.savedGuards.forEach(restoreGuard);
      S.savedGuards = [];
    }
    if (ctx && ctx.apache && ctx.apache.group.parent) {
      ctx.apache.group.parent.remove(ctx.apache.group);
    }
    if (ctx && ctx.balesGroup && ctx.balesGroup.parent) {
      ctx.balesGroup.parent.remove(ctx.balesGroup);
    }
    if (ctx && ctx.ped) {
      const saved = S.saved && S.saved.ped;
      if (saved) ctx.ped.setPose(saved.x, saved.z, saved.h, 0);
      ctx.ped.setVisible(true);
      if (G && G.resetCameraLook) G.resetCameraLook();
      if (G && G.camera) {
        G.camera.up.set(0, 1, 0);
        if (S.saved && isFinite(S.saved.camFov)) G.camera.fov = S.saved.camFov;
        if (G.updateCamera) {
          try { G.updateCamera(0, ctx.ped, {}, true); } catch (e) {}
        }
      }
    }
    if (S.overlay) {
      S.overlay.classList.add('hidden');
      S.overlay.style.display = 'none';
    }
    document.body.classList.remove('cutsceneActive');
    CURRENT_CTX = null;
    S.ctx = null;
    S.saved = null;
    S.shotIndex = -1;
    S.cardIndex = -99;
    S.captionIndex = -99;
    S.lastFade = -1;
  }

  function endCutscene(runCallback, skipped) {
    if (!S.active) return;
    S.active = false;
    const cb = S.onComplete;
    S.onComplete = null;
    restorePedAndWorld();
    if (runCallback && cb) {
      try { cb({ skipped: !!skipped }); } catch (err) {
        if (window.console && console.error) console.error('[CutsceneManager] onComplete failed', err);
      }
    }
  }

  function updateCutscene(dt, v) {
    if (!S.active) return;
    const def = S.def;
    const ctx = S.ctx;
    if (!def || !ctx) return;
    S.time = Math.min(S.duration, S.time + Math.max(0, Math.min(Number(dt) || 0, 0.1)));
    ctx.time = S.time;
    const t = S.time;
    let idx = def.shots.length - 1;
    for (let i = 0; i < def.shots.length; i++) {
      if (t < def.shots[i].end) { idx = i; break; }
    }
    if (idx !== S.shotIndex) {
      const old = def.shots[S.shotIndex];
      if (old && old.exit) old.exit(ctx);
      S.shotIndex = idx;
      const next = def.shots[idx];
      if (next && next.enter) next.enter(ctx, t - next.start);
    }
    const shot = def.shots[idx];
    const st = t - shot.start;
    if (shot.update) shot.update(st, dt, ctx, shot);
    const cam = cameraAt(shot, st);
    const G = ctx.G;
    if (G && G.camera) {
      G.camera.far = 1400;
      G.camera.position.set(cam.x, cam.y, cam.z);
      G.camera.up.set(0, 1, 0);
      G.camera.lookAt(cam.lx, cam.ly, cam.lz);
      if (cam.roll) G.camera.rotateZ(cam.roll);
      G.camera.fov = cam.fov || 55;
      G.camera.updateProjectionMatrix();
      if (G.camTarget && G.camTarget.set) G.camTarget.set(cam.lx, cam.ly, cam.lz);
    }
    updateOverlay(t, def);
    if (t >= S.duration) endCutscene(true, false);
  }

  function skip() {
    if (!S.active) return false;
    endCutscene(true, true);
    return true;
  }

  function stop() {
    if (!S.active) return false;
    endCutscene(false, true);
    return true;
  }

  // Public API. update(dt, v) is called from game.js after the normal camera +
  // mission update so the director has the final say on the frame.
  CC.CutsceneManager = {
    play: startCutscene,
    skip: skip,
    stop: stop,
    update: updateCutscene,
    isPlaying: function () { return !!S.active; },
    currentId: function () { return S.active ? S.id : null; },
    currentTime: function () { return S.active ? S.time : 0; },
    duration: function (id) { return id ? (DEFS[id] && DEFS[id].duration) || 0 : (S.active ? S.duration : 0); },
    definitions: DEFS
  };
})();
