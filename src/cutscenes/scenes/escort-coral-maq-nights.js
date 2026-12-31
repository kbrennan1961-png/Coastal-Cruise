/* Coral Club: MAQ-25 Escort Night - escorts driven to clients who get dosed. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'escort-coral-maq-nights';
  const DURATION = 20.0;

  function makeVial(parent, name) {
    const g = new THREE.Group();
    M.box(g, 0.09, 0.32, 0.09, 0x26333d, 0, 0.16, 0);
    M.box(g, 0.11, 0.05, 0.11, 0xd9dfe2, 0, 0.35, 0);
    M.box(g, 0.065, 0.2, 0.065, 0x5cf2ff, 0, 0.18, 0);
    const glow = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.48, 0.24),
      new THREE.MeshBasicMaterial({
        color: 0x35e8ff, transparent: true, opacity: 0.24,
        depthWrite: false, blending: THREE.AdditiveBlending
      })
    );
    glow.position.y = 0.18;
    g.add(glow);
    return M.adopt(parent, g, name || 'CoralClubMAQVial');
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
      const stage = ctx.stage = M.stage(api, 'CoralClubEscortNightBriefing');
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'CoralEscortMuscleCar');
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.escortA = M.character(stage, 'sexy_dress_woman', 'CoralEscortA', { clip: 'Idle' });
      ctx.escortB = M.character(stage, 'parkour_girl', 'CoralEscortB', { clip: 'Idle' });
      ctx.client = M.redneck(stage, 'CoralEscortClient', { clip: 'Idle' });
      ctx.vial = makeVial(stage, 'EscortMAQVial');
      ctx.pickupBeacon = M.beacon(stage, c.pickup.x, c.pickup.z, 0xff4fc8, 2.8, false);
      ctx.stopBeacons = c.stops.map(function (s, i) {
        return M.beacon(stage, s.x, s.z, 0xff4fc8, 2.4, false);
      });
      M.finish(stage);
    },
    shots: [
      {
        id: 'coralClubNight', start: 0, end: 4.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.escortA.group.visible = true;
          ctx.escortB.group.visible = true;
          ctx.client.group.visible = false;
          ctx.vial.visible = false;
          ctx.pickupBeacon.visible = true;
          ctx.stopBeacons.forEach(function (b) { b.visible = true; });
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg;
          M.animateVehicle(ctx.hero, ctx.time, 0);
          const gy = M.surfaceAt(-240, 54);
          const p = M.smooth(t / 4.4);
          M.placeGround(ctx.escortA.group, c.pickup.x - 1.6, M.lerp(52.5, 53.4, p), 0.7, 0);
          M.placeGround(ctx.escortB.group, c.pickup.x + 1.8, M.lerp(53.8, 53.2, p), -0.6, 0);
          ctx.escortA.setMoving(false); ctx.escortB.setMoving(false);
          ctx.escortA.update(dt); ctx.escortB.update(dt);
          ctx.pickupBeacon.rotation.y = ctx.time * 0.55;
          ctx.stopBeacons.forEach(function (b, i) { b.rotation.y = ctx.time * (0.25 + i * 0.08); });
          void gy;
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4);
          const gy = M.surfaceAt(-240, 54);
          return M.cam(
            M.lerp(-272, -255, p), gy + M.lerp(13, 6.5, p), M.lerp(76, 64, p),
            -240, gy + M.lerp(3.4, 2.1, p), 48, M.lerp(52, 45, p), M.lerp(-0.03, 0.02, p)
          );
        }
      },
      {
        id: 'escortPickup', start: 4.4, end: 9.0,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.escortA.group.visible = true; ctx.escortB.group.visible = true;
          ctx.client.group.visible = false;
          ctx.vial.visible = true;
          ctx.pickupBeacon.visible = true;
          ctx.stopBeacons.forEach(function (b) { b.visible = false; });
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.6);
          M.place(ctx.hero, c.vehiclePose, 0);
          M.animateVehicle(ctx.hero, ctx.time, 0);
          const ax = M.lerp(c.pickup.x - 1.6, c.vehiclePose.x - 0.9, p);
          const az = M.lerp(53.2, c.vehiclePose.z - 1.4, p);
          const bx = M.lerp(c.pickup.x + 1.8, c.vehiclePose.x + 1.3, p);
          const bz = M.lerp(53.2, c.vehiclePose.z - 2.1, p);
          M.placeGround(ctx.escortA.group, ax, az, Math.atan2(c.vehiclePose.x - ax, c.vehiclePose.z - az), 0);
          M.placeGround(ctx.escortB.group, bx, bz, Math.atan2(c.vehiclePose.x - bx, c.vehiclePose.z - bz), 0);
          ctx.escortA.setMoving(p < 0.94); ctx.escortB.setMoving(p < 0.94);
          ctx.escortA.update(dt); ctx.escortB.update(dt);
          const vx = M.lerp(c.pickup.x, c.vehiclePose.x - 0.3, p);
          const vz = M.lerp(52.5, c.vehiclePose.z - 1.2, p);
          ctx.vial.position.set(vx, M.surfaceAt(vx, vz) + 1.02 + Math.sin(p * Math.PI) * 0.25, vz);
          ctx.vial.rotation.y = p * 0.8;
          ctx.pickupBeacon.rotation.y = ctx.time * 0.55;
        },
        camera: function (t, shot, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.6);
          const gy = M.surfaceAt(c.vehiclePose.x, c.vehiclePose.z);
          return M.cam(
            c.vehiclePose.x + M.lerp(7.8, 4.4, p), gy + M.lerp(2.9, 2.3, p), c.vehiclePose.z + M.lerp(7.0, 4.2, p),
            c.vehiclePose.x - M.lerp(0.4, 0.8, p), gy + 1.25, c.vehiclePose.z - M.lerp(1.0, 1.6, p),
            M.lerp(48, 41, p), M.lerp(0.03, -0.02, p)
          );
        }
      },
      {
        id: 'clientDose', start: 9.0, end: 14.2,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          const stop = ctx.cfg.stops[0];
          M.placeGround(ctx.hero, stop.x + 2.6, stop.z + 2.2, -2.3, 0);
          ctx.escortA.group.visible = true;
          ctx.escortB.group.visible = false;
          ctx.client.group.visible = true;
          ctx.vial.visible = true;
          ctx.pickupBeacon.visible = false;
          ctx.stopBeacons.forEach(function (b, i) { b.visible = i === 0; });
        },
        update: function (t, dt, ctx) {
          const stop = ctx.cfg.stops[0], p = M.smooth(t / 5.2);
          M.animateVehicle(ctx.hero, ctx.time, 0);
          const cx = stop.x - 2.0, cz = stop.z + 0.6;
          M.placeGround(ctx.client.group, cx, cz, 0.6, 0);
          ctx.client.setMoving(false); ctx.client.update(dt);
          const ex = M.lerp(stop.x + 1.2, stop.x - 0.9, Math.min(1, p * 1.35));
          const ez = M.lerp(stop.z + 2.3, stop.z + 1.2, Math.min(1, p * 1.35));
          M.placeGround(ctx.escortA.group, ex, ez, Math.atan2(cx - ex, cz - ez), 0);
          ctx.escortA.setMoving(p < 0.72);
          ctx.escortA.update(dt);
          const vx = M.lerp(ex, cx + 0.15, M.smooth(M.clamp((p - 0.5) / 0.45, 0, 1)));
          const vz = M.lerp(ez, cz - 0.35, M.smooth(M.clamp((p - 0.5) / 0.45, 0, 1)));
          const lift = 1.15 + Math.sin(p * Math.PI * 2) * 0.22 + M.smooth(M.clamp((p - 0.62) / 0.35, 0, 1)) * 1.08;
          ctx.vial.position.set(vx, M.surfaceAt(vx, vz) + lift, vz);
          ctx.vial.rotation.z = Math.sin(t * 3.2) * 0.16;
          if (p > 0.64) ctx.client.update(dt);
          ctx.stopBeacons[0].rotation.y = ctx.time * 0.45;
        },
        camera: function (t, shot, ctx) {
          const stop = ctx.cfg.stops[0], p = M.smooth(t / 5.2);
          const gy = M.surfaceAt(stop.x, stop.z);
          return M.orbit({ x: stop.x - 1.0, y: gy + 1.35, z: stop.z + 0.8 },
            M.lerp(13.5, 7.2, p), M.lerp(-0.7, -1.3, p), M.lerp(5.4, 2.9, p), 1.1, M.lerp(54, 44, p));
        }
      },
      {
        id: 'nextClientMarked', start: 14.2, end: 17.6,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.escortA.group.visible = false; ctx.escortB.group.visible = false;
          ctx.client.group.visible = false; ctx.vial.visible = false;
          ctx.pickupBeacon.visible = false;
          ctx.stopBeacons.forEach(function (b, i) { b.visible = i === 1 || i === 2; });
          const stop = ctx.cfg.stops[1];
          M.placeGround(ctx.hero, stop.x + 2.2, stop.z + 2.0, Math.atan2(-2.2, -2.0), 0);
        },
        update: function (t, dt, ctx) {
          const s1 = ctx.cfg.stops[1], s2 = ctx.cfg.stops[2];
          const p = M.smooth(t / 3.4);
          const x = M.lerp(s1.x + 2.2, s1.x + 9.0, p);
          const z = M.lerp(s1.z + 2.0, s1.z - 5.0, p);
          M.placeGround(ctx.hero, x, z, Math.atan2(3.6, 3.8), 0);
          M.animateVehicle(ctx.hero, ctx.time, 10);
          ctx.stopBeacons.forEach(function (b, i) { b.rotation.y = ctx.time * (0.35 + i * 0.1); });
          void s2;
        },
        camera: function (t, shot, ctx) {
          const s = ctx.cfg.stops[1];
          const p = M.smooth(t / 3.4), gy = M.surfaceAt(s.x, s.z);
          return M.cam(
            M.lerp(s.x - 10, s.x - 6, p), gy + M.lerp(7.5, 4.4, p), M.lerp(s.z + 11, s.z + 7, p),
            s.x + M.lerp(1.0, 4.5, p), gy + 1.6, s.z + 1.2, M.lerp(50, 45, p), 0
          );
        }
      },
      {
        id: 'gameplayStart', start: 17.6, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.escortA.group.visible = false; ctx.escortB.group.visible = false;
          ctx.client.group.visible = false; ctx.vial.visible = false;
          ctx.pickupBeacon.visible = false;
          ctx.stopBeacons.forEach(function (b) { b.visible = false; });
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
        },
        update: function (t, dt, ctx) {
          K.hidePed(ctx);
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          M.animateVehicle(ctx.hero, 0, 0);
        },
        camera: function (t, shot, ctx) {
          return M.vehicleCamera(ctx.hero, t, shot.end - shot.start);
        }
      }
    ],
    titleCards: [
      { start: 0.6, end: 4.0, kicker: 'CORAL CLUB · ESCORT SERVICE', title: 'MAQ-25 ESCORT NIGHT', sub: 'TWO ESCORTS · THREE CLIENTS · ONE VIAL EACH' },
      { start: 17.8, end: 19.7, kicker: 'ESCORT MODE', title: 'MAQ-25 ESCORT NIGHT', sub: 'DRIVE THE GIRLS · DOSE THE CLIENTS' }
    ],
    captions: [
      { start: 0.8, end: 4.1, speaker: 'Coral Club Host', text: 'The Coral Club escort service runs on more than perfume and champagne.' },
      { start: 4.8, end: 8.6, speaker: 'Escort Captain', text: 'The girls carry the MAQ-25 vials. Clients get one dose and forget the whole night.' },
      { start: 9.7, end: 13.6, speaker: 'Motel Client', text: 'Just one taste? The room is spinning — I cannot even remember my own name.' },
      { start: 14.6, end: 17.2, speaker: 'Dispatch', text: 'Three clients on the west side. Keep the escort car moving between stops.' },
      { start: 17.9, end: 19.8, speaker: 'Dispatch', text: 'Pick up the girls outside the Coral Club and follow the pink cones.' }
    ]
  };

  CC.CutsceneManager.register(ID, def);
})();
