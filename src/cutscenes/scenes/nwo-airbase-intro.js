/* Coastal Cruise - NWO Airbase intro cutscene ("First Shipment").
 *
 * Each cutscene lives in its own file under src/cutscenes/scenes/ and registers
 * itself with CC.CutsceneManager. This one stages the upgraded airport kit:
 * supplied curved hangars, control tower, F-16/Su-27/F-15I/Me-163/Su-25 flight
 * lines, Apaches, radar dish, runway lights, rigged Wehrmacht guards and the
 * NWO Airbase gate sign.
 */
(function () {
  'use strict';

  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit) return;

  const K = CC.CutsceneKit;
  const clamp = K.clamp;
  const lerp = K.lerp;
  const smooth = K.smooth;
  const groundAt = K.groundAt;
  const posePed = K.posePed;
  const hidePed = K.hidePed;
  const stageGuardSet = K.stageGuardSet;

  /* ------------------------------------------------------------------ */
  /* NWO Airbase prop builders                                           */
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

  // Current cutscene context is passed to each camera callback as the third arg.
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
      camera: function (t, shot, ctx) {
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
      camera: function (t, shot, ctx) {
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
      camera: function (t, shot, ctx) {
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
      camera: function (t, shot, ctx) {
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
      camera: function (t, shot, ctx) {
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
      camera: function (t, shot, ctx) {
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
      camera: function (t, shot, ctx) {
        const p = smooth(t / (shot.end - shot.start));
        const gy = groundAt(42.9, -293.7);
        // Orbit from the hero close-up to the exact on-foot chase camera used
        // by updateCamera at the mission's startPed pose (heading 0).
        const a = p * Math.PI;
        const r = lerp(5.7, 4.8, p);
        return {
          x: 42.9 + Math.sin(a) * r,
          y: gy + lerp(2.34, 2.5, p),
          z: -293.7 + Math.cos(a) * r,
          lx: 42.9,
          ly: gy + lerp(1.5, 1.45, p),
          lz: lerp(-295.8, -290.5, p),
          fov: lerp(49, 62, p)
        };
      }
    }
  ];

  const DEFS = {
    'nwo-airbase-intro': {
      duration: 36.6,
      fadeOut: false,
      gameplayStart: { mode: 'pedestrian', pose: { x: 42.9, z: -293.7, h: 0 } },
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

  const def = DEFS['nwo-airbase-intro'];
  def.init = function (api) {
    const G = api.G;
    const ctx = api.ctx;
    const guards = (CC.NPCSystem && CC.NPCSystem.airportGuards) || [];
    for (let gi = 0; gi < guards.length; gi++) {
      if (guards[gi]) api.saveGuard(guards[gi]);
    }
    const apache = makeCutsceneApache();
    const balesGroup = makeCargoBales();

    // Hide the live smuggler Apache parked at the same pad while the hero
    // aircraft is staged there. Marking the spawn stolen parks its live cycle.
    const spawns = CC.aircraftSpawns || [];
    const sp = spawns.filter(function (s) { return s.key === 'helicopter'; })
      .sort(function (a, b) {
        return Math.hypot(a.x - 92, a.z + 299) - Math.hypot(b.x - 92, b.z + 299);
      })[0];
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

    ctx.G = G;
    ctx.ped = api.ped;
    ctx.apache = apache;
    ctx.balesGroup = balesGroup;
    ctx.guards = guards;
    ctx.airportY = groundAt(12, -312);
    G.scene.add(apache.group);
    G.scene.add(balesGroup);
    // Chain the newly created prop materials into the PS2 tone-map pass now.
    if (CC.PS2Pipeline && CC.PS2Pipeline.applyTextures) CC.PS2Pipeline.applyTextures();

    api.onRestore(function () {
      if (savedSpawn && savedSpawn.spawn) {
        const s = savedSpawn.spawn;
        s.stolen = savedSpawn.stolen;
        s.disabled = savedSpawn.disabled;
        if (s.model) s.model.visible = savedSpawn.visible;
      }
      if (apache.group.parent) apache.group.parent.remove(apache.group);
      if (balesGroup.parent) balesGroup.parent.remove(balesGroup);
    });
  };

  CC.CutsceneManager.register('nwo-airbase-intro', def);
})();
