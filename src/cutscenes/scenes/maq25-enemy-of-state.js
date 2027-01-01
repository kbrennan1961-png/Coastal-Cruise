/* MAQ-25: Enemy of the State - second dose, quantum overload and 4-star crackdown. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'maq25-enemy-of-state';
  const DURATION = 22.0;

  function makeQuantumRings(parent, color) {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: color || 0x5ff6ff, transparent: true, opacity: 0.8,
      depthWrite: false, blending: THREE.AdditiveBlending
    });
    const rings = [];
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62 + i * 0.14, 0.022, 6, 28), mat.clone());
      ring.rotation.x = i * 0.7;
      ring.rotation.y = i * 0.9;
      g.add(ring);
      rings.push(ring);
    }
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    g.add(core);
    g._rings = rings;
    g._core = core;
    g._mat = mat;
    return M.adopt(parent, g, 'MAQ25QuantumRings');
  }

  function spinRings(rings, time, speed) {
    if (!rings) return;
    const s = speed == null ? 1 : speed;
    rings._rings.forEach(function (r, i) {
      r.rotation.x += 0.0; // orientation is animated deterministically below
      r.rotation.y = time * s * (1.6 + i * 0.7) + i * 1.1;
      r.rotation.z = time * s * (1.1 - i * 0.25) + i * 0.5;
    });
    const pulse = 0.8 + 0.25 * Math.sin(time * 6);
    rings.scale.setScalar(pulse);
    if (rings._core) rings._core.scale.setScalar(0.9 + 0.35 * Math.sin(time * 9));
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
      const stage = ctx.stage = M.stage(api, 'MAQEnemyOfStateBriefing');
      ctx.route = M.roadRoute([
        [c.vehiclePose.x, c.vehiclePose.z],
        [-220.2, 90.7],
        [-87.3, -42.9],
        [93.52, 21.25],
        [87.8, -32.01],
        [c.target.x, c.target.z]
      ]);
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'MAQ25EnemyCourier');
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.headRings = makeQuantumRings(stage, 0x60f6ff);
      ctx.carRings = makeQuantumRings(stage, 0x7cc8ff);
      ctx.carRings.scale.setScalar(3.2);
      ctx.carAura = new THREE.Mesh(
        new THREE.TorusGeometry(2.9, 0.06, 6, 40),
        new THREE.MeshBasicMaterial({ color: 0x53eeff, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending })
      );
      ctx.carAura.rotation.x = Math.PI / 2;
      ctx.carAura.visible = false;
      stage.add(ctx.carAura);
      ctx.cops = [
        M.vehicle(stage, 'car', 0xf3f4f0, 'MAQPoliceCruiserA', 'police'),
        M.vehicle(stage, 'car', 0xf3f4f0, 'MAQPoliceCruiserB', 'police')
      ];
      ctx.cops.forEach(function (cop) { cop.group.visible = false; });
      ctx.beacon = M.beacon(stage, c.target.x, c.target.z, 0x5ff5ff, 3.2, false);
      ctx.driver = M.routeDriver(ctx.route, { lane: 'auto' });
      ctx.driver.reset(0);
      M.finish(stage);
    },
    shots: [
      {
        id: 'clubBefore', start: 0, end: 4.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.headRings.visible = false; ctx.carRings.visible = false;
          ctx.carAura.visible = false;
          ctx.cops.forEach(function (c) { c.group.visible = false; });
          ctx.beacon.visible = false;
        },
        update: function (t, dt, ctx) {
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4);
          const gy = M.surfaceAt(-240, 30);
          return M.cam(
            M.lerp(-278, -248, p), gy + M.lerp(12, 4.2, p), M.lerp(82, 88, p),
            -240, gy + 4.8, 30, M.lerp(48, 56, p), M.lerp(0.05, -0.02, p)
          );
        }
      },
      {
        id: 'quantumDose', start: 4.4, end: 8.8,
        enter: function (ctx) {
          ctx.ped.setVisible(true);
          ctx.headRings.visible = true;
          ctx.carRings.visible = false;
          ctx.carAura.visible = false;
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.cops.forEach(function (c) { c.group.visible = false; });
          ctx.beacon.visible = false;
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.4);
          const x = c.vehiclePose.x + M.lerp(-3.6, -0.8, p);
          const z = c.vehiclePose.z + M.lerp(3.4, 2.2, p);
          K.posePed(ctx.ped, x, z, Math.atan2(1, -1), 0, dt);
          ctx.headRings.position.set(x, M.surfaceAt(x, z) + 1.72, z);
          spinRings(ctx.headRings, ctx.time, 2.2);
          M.animateVehicle(ctx.hero, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.4);
          const gy = M.surfaceAt(c.vehiclePose.x, c.vehiclePose.z);
          return M.orbit({ x: c.vehiclePose.x - 1.7, y: gy + 1.65, z: c.vehiclePose.z + 2.7 },
            M.lerp(8.6, 4.0, p), M.lerp(-1.15, -0.25, p), M.lerp(2.6, 1.75, p), 0.1, M.lerp(50, 40, p), Math.sin(p * 3.1) * 0.06);
        }
      },
      {
        id: 'overdriveRoad', start: 8.8, end: 13.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.headRings.visible = false;
          ctx.carRings.visible = true;
          ctx.carAura.visible = true;
          ctx.hero.group.visible = true;
          ctx.cops.forEach(function (c) { c.group.visible = false; });
          ctx.beacon.visible = false;
          ctx.driver.reset(0);
        },
        update: function (t, dt, ctx) {
          const pose = ctx.driver.update(dt, 19);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.8) * 0.025 });
          M.animateVehicle(ctx.hero, ctx.time, 19);
          ctx.carRings.position.set(pose.x, M.surfaceAt(pose.x, pose.z) + 1.35, pose.z);
          spinRings(ctx.carRings, ctx.time, 2.6);
          ctx.carAura.position.set(pose.x, M.surfaceAt(pose.x, pose.z) + 0.35, pose.z);
          ctx.carAura.rotation.z = ctx.time * 2.2;
          ctx.carAura.material.opacity = 0.36 + 0.14 * Math.sin(ctx.time * 8);
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4);
          return M.tracking(ctx.hero, M.lerp(13.5, 10.2, p), M.lerp(2.3, 3.8, p), M.lerp(4.4, -4.2, p), 11, M.lerp(60, 50, p));
        }
      },
      {
        id: 'crackdownChase', start: 13.2, end: 17.8,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.headRings.visible = false;
          ctx.carRings.visible = true;
          ctx.carAura.visible = true;
          ctx.hero.group.visible = true;
          ctx.cops.forEach(function (c) { c.group.visible = true; });
          ctx.beacon.visible = false;
          // Cut to the River Port Road run-in near the port gate so the
          // chase visibly includes the new underpass road and guardrails.
          ctx.driver.reset(Math.max(0, M.routeLength(ctx.route) - 145));
          ctx.copGap = [34, 52];
        },
        update: function (t, dt, ctx) {
          const p = K.clamp(t / 4.4, 0, 1);
          const pose = ctx.driver.update(dt, 18.5);
          M.place(ctx.hero, pose, ctx.time, { tiltRoll: Math.sin(t * 2.9) * 0.025 });
          M.animateVehicle(ctx.hero, ctx.time, 18.5);
          ctx.carRings.position.set(pose.x, M.surfaceAt(pose.x, pose.z) + 1.35, pose.z);
          spinRings(ctx.carRings, ctx.time, 2.9);
          ctx.carAura.position.set(pose.x, M.surfaceAt(pose.x, pose.z) + 0.35, pose.z);
          ctx.carAura.rotation.z = ctx.time * 2.5;
          const total = M.routeLength(ctx.route);
          const d = ctx.driver.d;
          // Police come in from out of frame behind the courier and close the
          // gap into a two-car chase, each staying separated from the other.
          ctx.cops.forEach(function (cop, i) {
            const gap = K.lerp(ctx.copGap[i], 18 + i * 14, M.smooth(K.clamp((t - 0.5) / 3.0, 0, 1)));
            const cd = K.clamp(d - gap, 0, total);
            const cp = M.roadDrive(ctx.route, cd, { lane: 'auto' });
            M.place(cop, cp, ctx.time);
            M.animateVehicle(cop, ctx.time, 17);
          });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.6);
          const pose = ctx.hero._scenePose || ctx.hero.group.position;
          const h = (ctx.hero.group && ctx.hero.group.rotation.y) || 0;
          const fx = Math.sin(h), fz = Math.cos(h);
          const rx = Math.cos(h), rz = -Math.sin(h);
          const gy = pose.y || M.surfaceAt(pose.x, pose.z);
          // First half: camera stays behind the courier looking forward, so the
          // pursuing police are still out of frame. Then it sweeps around ahead
          // of the courier and looks back to reveal both police cars chasing.
          const back = M.lerp(14, -12.5, p);
          const side = M.lerp(0, 7.2, p);
          const camX = pose.x - fx * back + rx * side;
          const camZ = pose.z - fz * back + rz * side;
          const lookAhead = M.lerp(8, -7, p);
          return M.cam(
            camX, gy + M.lerp(4.4, 2.9, p), camZ,
            pose.x + fx * lookAhead, gy + 1.15, pose.z + fz * lookAhead,
            M.lerp(58, 50, p), M.lerp(0.05, -0.04, p)
          );
        }
      },
      {
        id: 'gameplayStart', start: 17.8, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.headRings.visible = false;
          ctx.carRings.visible = false;
          ctx.carAura.visible = false;
          ctx.cops.forEach(function (c) { c.group.visible = false; });
          ctx.beacon.visible = true;
          ctx.beacon.rotation.y = 0;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
        },
        update: function (t, dt, ctx) {
          K.hidePed(ctx);
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.animateVehicle(ctx.hero, 0, 0);
          ctx.beacon.rotation.y = ctx.time * 0.6;
        },
        camera: function (t, shot, ctx) {
          return M.vehicleCamera(ctx.hero, t, shot.end - shot.start);
        }
      }
    ],
    titleCards: [
      { start: 0.6, end: 4.1, kicker: 'MAQ-25 · CORAL CLUB', title: 'ENEMY OF THE STATE', sub: 'CARTEL DEL SOL · ONE DOSE AWAKENS · TWO MAKES YOU INVINCIBLE' },
      { start: 18.1, end: 21.6, kicker: 'MAQ-25 OVERDRIVE', title: 'ENEMY OF THE STATE', sub: '4★ WANTED · INVINCIBLE · RIVER PORT ROAD' }
    ],
    captions: [
      { start: 0.8, end: 4.1, speaker: 'Coral Club', text: 'One dose of Cartel del Sol’s MAQ-25 rewires the brain into a quantum engine.' },
      { start: 5.0, end: 8.4, speaker: 'MAQ-25 Overdrive', text: 'A second dose makes you invincible — and an enemy of the state.' },
      { start: 9.3, end: 12.8, speaker: 'Government Dispatch', text: 'All units: the subject can no longer be steered by the narrative. 4-star response authorized.' },
      { start: 13.8, end: 17.4, speaker: 'MAQ-25 Overdrive', text: 'No fear. No doubt. They cannot stop you.' },
      { start: 18.2, end: 21.6, speaker: 'Dispatch', text: 'You are invincible in the courier car. Run the master suitcase down River Port Road to Port City.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
