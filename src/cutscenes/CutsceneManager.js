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
        color: key === 'white' ? 0xe7e1d2 : 0x51683c,
        flatShading: true
      });
      P.strapMats[key] = new THREE.MeshLambertMaterial({
        color: key === 'white' ? 0x8d7c5e : 0x33402a,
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
    // Staged on the open apron between the Su-27 and the east hangar; the
    // old spot overlapped the hangar footprint (world x 59.1..76.9,
    // z -314.4..-289.6 after the hangar model upgrade).
    const specs = [
      [50.65, -300.9, 0.18, 0, 'white'],
      [50.5, -299.1, -0.32, 0, 'green'],
      [49.3, -300.2, 0.62, 0, 'white'],
      [49.6, -302.8, -0.52, 0, 'green'],
      [50.4, -300.2, 0.36, 1, 'green']
    ];
    specs.forEach(function (s, i) {
      const bale = makeBale(i % 2 === 0 ? 'white' : 'green', 0.9);
      bale.position.set(s[0], groundAt(s[0], s[1]) + 0.34 + s[3] * 0.58, s[1]);
      bale.rotation.y = s[2];
      group.add(bale);
    });
    // A couple of dark supply crates beside the stack.
    const crateMat = new THREE.MeshLambertMaterial({ color: 0x4a4133, flatShading: true });
    [[51.7, -303.8, 0.9, 0.75, 0.75], [49.1, -298.2, 1.1, 0.6, 0.8]].forEach(function (c) {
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
  function applyApache(ctx, dt, t, p4, t4, p5, t5) {
    const A = ctx.apache;
    if (!A || !A.group) return;
    let x, z, alt, heading, pitch, bank, spinRate;
    if (t < ctx.shots.s4.start) {
      x = 92; z = -299; alt = 0.03;
      heading = -0.35; pitch = 0; bank = 0;
      spinRate = 2.0;
    } else if (t <= ctx.shots.s4.end) {
      const p = clamp((t - ctx.shots.s4.start) / (ctx.shots.s4.end - ctx.shots.s4.start), 0, 1);
      const liftP = smooth(clamp((p - 0.14) / 0.50, 0, 1));
      const driftP = smooth(clamp((p - 0.25) / 0.75, 0, 1));
      const yawP = smooth(clamp((p - 0.10) / 0.76, 0, 1));
      x = lerp(92, 97, driftP);
      z = lerp(-299, -308, driftP);
      alt = 0.03 + liftP * 10.5;
      heading = lerp(-0.35, -2.55, yawP);
      pitch = 0.05 * driftP;
      bank = -0.10 * driftP + Math.sin(p * Math.PI) * 0.04;
      spinRate = lerp(2.0, 30.0, smooth(clamp(p / 0.28, 0, 1)));
      A.spin += spinRate * dt;
    } else {
      const p = clamp((t - ctx.shots.s5.start) / (ctx.shots.s5.end - ctx.shots.s5.start), 0, 1);
      const e = smooth(p);
      x = lerp(97, 42, e);
      z = lerp(-308, -390, e);
      alt = lerp(10.53, 28.0, e);
      heading = lerp(-2.55, -2.72, e);
      pitch = lerp(0.05, 0.10, p);
      bank = Math.sin(p * Math.PI) * -0.10;
      spinRate = 30.0;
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

  function cameraAt(shot, t) {
    return shot.camera(clamp(t, 0, shot.end - shot.start), shot);
  }

  /* ------------------------------------------------------------------ */
  /* NWO Airbase intro cutscene definition                               */
  /* ------------------------------------------------------------------ */
  const NWO_SHOTS = [
    {
      id: 'establishing', start: 0.0, end: 5.0,
      enter: function (ctx) {
        // Hidden player body out of this aerial frame.
        if (ctx.airportY == null) ctx.airportY = groundAt(12, -312);
      },
      update: function (t, dt, ctx) {
        if (ctx.balesGroup) ctx.balesGroup.visible = true;
        const A = ctx.apache;
        if (A) A.group.visible = true;
        // Keep Nechaev staged for the next shot out of frame.
        posePed(ctx.ped, -45, -340, Math.PI / 2, 0, dt);
        applyApache(ctx, dt, ctx.time, 0, 0, 0, 0);
      },
      camera: function (t, shot) {
        const ctx = CURRENT_CTX;
        const p = smooth(t / (shot.end - shot.start));
        const ay = ctx.airportY == null ? 1.3 : ctx.airportY;
        return {
          x: lerp(66, 30, p),
          y: ay + lerp(34, 18, p),
          z: lerp(-238, -262, p),
          lx: lerp(-24, -2, p),
          ly: ay + lerp(5.6, 4.2, p),
          lz: -313,
          fov: lerp(58, 48, p)
        };
      }
    },
    {
      id: 'nechaev-walk', start: 5.0, end: 11.0,
      enter: function (ctx) {
        if (ctx.balesGroup) ctx.balesGroup.visible = false;
      },
      update: function (t, dt, ctx) {
        // Walk the south apron right past the Ukrainian Su-27 (world 38, -302).
        const x = 30.2 + t * 1.62;
        posePed(ctx.ped, x, -294.2, Math.PI / 2, 1.62, dt);
        applyApache(ctx, dt, ctx.time, 0, 0, 0, 0);
      },
      camera: function (t, shot) {
        const ctx = CURRENT_CTX;
        const x = 30.2 + t * 1.62;
        const gy = groundAt(x, -294.2);
        return {
          x: x + 3.1,
          y: gy + 1.72,
          z: -288.2,
          lx: x + 0.15,
          ly: gy + 1.28,
          lz: -294.6,
          fov: 46
        };
      }
    },
    {
      id: 'cargo-guards', start: 11.0, end: 16.5,
      enter: function (ctx) {
        if (ctx.balesGroup) ctx.balesGroup.visible = true;
      },
      update: function (t, dt, ctx) {
        // Nechaev watches the cargo detail on the open apron between the
        // Su-27 and the east hangar, clear of the hangar footprint.
        posePed(ctx.ped, 48.9, -307.1, 1.96, 0, dt);
        stageGuard(ctx.guards[4], 49.7, -297.3, -1.18);
        stageGuard(ctx.guards[5], 49.3, -302.7, -0.92);
        applyApache(ctx, dt, ctx.time, 0, 0, 0, 0);
      },
      camera: function (t, shot) {
        const p = smooth(t / (shot.end - shot.start));
        const gy = groundAt(47.5, -312.5);
        const ty = groundAt(50.0, -300.2);
        return {
          x: lerp(47.8, 47.64, p),
          y: gy + lerp(1.92, 1.76, p),
          z: lerp(-312.8, -309.57, p),
          lx: lerp(50.1, 49.7, p),
          ly: ty + 0.84,
          lz: -300.2,
          fov: lerp(46, 43, p)
        };
      }
    },
    {
      id: 'apache-liftoff', start: 16.5, end: 24.5,
      enter: function (ctx) {
        if (ctx.balesGroup) ctx.balesGroup.visible = false;
      },
      update: function (t, dt, ctx) {
        posePed(ctx.ped, 88.2, -295.6, 2.30, 0, dt);
        stageGuard(ctx.guards[4], 87.0, -302.4, 0.96);
        applyApache(ctx, dt, ctx.time, 0, 0, 0, 0);
      },
      camera: function (t, shot) {
        const ctx = CURRENT_CTX;
        const p = smooth(t / (shot.end - shot.start));
        const A = ctx.apache;
        const gy = groundAt(100.2, -289.4);
        const tx = A ? A.x : 92;
        const ty = A ? A.y : groundAt(92, -299) + 0.8;
        const tz = A ? A.z : -299;
        return {
          x: lerp(100.2, 101.3, p),
          y: gy + lerp(2.45, 4.65, p),
          z: lerp(-289.4, -287.3, p),
          lx: tx - 0.2,
          ly: ty + lerp(1.2, 1.0, p),
          lz: tz + 0.3,
          fov: lerp(50, 42, p)
        };
      }
    },
    {
      id: 'apache-flight', start: 24.5, end: 30.0,
      enter: function (ctx) {
        if (ctx.balesGroup) ctx.balesGroup.visible = false;
      },
      update: function (t, dt, ctx) {
        posePed(ctx.ped, 88.0, -295.6, 2.30, 0, dt);
        applyApache(ctx, dt, ctx.time, 0, 0, 0, 0);
      },
      camera: function (t, shot) {
        const ctx = CURRENT_CTX;
        const p = clamp(t / (shot.end - shot.start), 0, 1);
        const e = smooth(p);
        const A = ctx.apache;
        const ax = A ? A.x : lerp(97, 42, e);
        const az = A ? A.z : lerp(-308, -390, e);
        const ay = A ? A.y : groundAt(ax, az) + lerp(10.53, 28, e);
        const h = A ? A.heading : lerp(-2.55, -2.72, e);
        const fwd = { x: Math.sin(h), z: Math.cos(h) };
        const right = { x: Math.cos(h), z: -Math.sin(h) };
        return {
          x: ax + fwd.x * 23 + right.x * 9.0,
          y: ay + 8.0,
          z: az + fwd.z * 23 + right.z * 9.0,
          lx: ax - fwd.x * 2.0,
          ly: ay + 1.2,
          lz: az - fwd.z * 2.0,
          fov: 55,
          roll: -0.03
        };
      }
    },
    {
      id: 'final-hero', start: 30.0, end: 35.5,
      enter: function (ctx) {
        if (ctx.balesGroup) ctx.balesGroup.visible = false;
        const A = ctx.apache;
        if (A) A.group.visible = false;
      },
      update: function (t, dt, ctx) {
        posePed(ctx.ped, 0.5, -292.5, 0, 0, dt);
        stageGuard(ctx.guards[0], 5.2, -291.5, 0.26);
      },
      camera: function (t, shot) {
        const p = smooth(t / (shot.end - shot.start));
        const gy = groundAt(0.6, -290);
        return {
          x: lerp(-0.8, 0.4, p),
          y: gy + lerp(2.25, 1.58, p),
          z: lerp(-288.0, -289.6, p),
          lx: 0.5,
          ly: gy + 1.28,
          lz: -292.5,
          fov: lerp(47, 43, p)
        };
      }
    }
  ];

  const DEFS = {
    'nwo-airbase-intro': {
      duration: 35.5,
      shots: NWO_SHOTS,
      titleCards: [
        {
          start: 0.65, end: 4.65,
          kicker: 'COASTAL CRUISE · NWO OPERATION',
          title: 'NEW WORLD ORDER AIRBASE',
          sub: 'CHAPTER 01 — FIRST SHIPMENT'
        },
        {
          start: 33.35, end: 35.15,
          kicker: 'NWO AIRBASE',
          title: 'OPERATION ONLINE',
          sub: 'NEW MISSIONS AVAILABLE — PRESS M'
        }
      ],
      captions: [
        { start: 2.35, end: 4.85, speaker: 'Narrator', text: 'The old coastal airfield now belongs to the New World Order.' },
        { start: 5.55, end: 10.55, speaker: 'Major Nechaev', text: 'The airbase is mine. From here, we move product across the whole coast.' },
        { start: 11.55, end: 16.15, speaker: 'Major Nechaev', text: 'The cargo moves by air. My guards answer to me.' },
        { start: 17.35, end: 23.95, speaker: 'Major Nechaev', text: 'Load the Apaches. The island airstrip is waiting.' },
        { start: 25.10, end: 29.55, speaker: 'Major Nechaev', text: 'Beakon Seafood pays upfront. No names, no questions.' },
        { start: 30.65, end: 33.25, speaker: 'Major Nechaev', text: 'Every shipment funds the operation. Every mission starts here.' }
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
    [0, 4, 5].forEach(function (i) {
      if (guards[i]) {
        const rec = stageGuardSaved(guards[i]);
        if (rec) savedGuards.push(rec);
      }
    });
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
    // Short aliases used by applyApache.
    ctx.shots.s4 = def.shots[3];
    ctx.shots.s5 = def.shots[4];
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

    G.camera.up.set(0, 1, 0);
    S.saved.camFov = G.camera.fov;
    G.camera.position.set(66, ctx.airportY + 34, -238);
    G.camera.fov = 58;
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
