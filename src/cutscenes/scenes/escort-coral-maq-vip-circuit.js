/* Coral Club: MAQ-25 VIP Escort Circuit - four clients across the coast. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'escort-coral-maq-vip-circuit';
  const DURATION = 21.5;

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
    return M.adopt(parent, g, name || 'CoralClubVIPVial');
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
      const stage = ctx.stage = M.stage(api, 'CoralClubVIPEscortCircuitBriefing');
      ctx.hero = M.vehicle(stage, c.vehicleKey, c.vehicleColor, 'CoralVIPEscortLimo');
      M.place(ctx.hero, c.vehiclePose, 0);
      ctx.escortA = M.character(stage, 'sexy_woman_in_stockings', 'CoralVIPEscortA', { clip: 'Idle' });
      ctx.escortB = M.character(stage, 'sexy_dress_woman', 'CoralVIPEscortB', { clip: 'Idle' });
      ctx.clientA = M.redneck(stage, 'VIPDinerClient', { clip: 'Idle' });
      ctx.clientB = M.redneck(stage, 'VIPLiquorClient', { clip: 'Idle' });
      ctx.vial = makeVial(stage, 'VIPEscortMAQVial');
      ctx.pickupBeacon = M.beacon(stage, c.pickup.x, c.pickup.z, 0xff4fc8, 2.8, false);
      ctx.beacons = c.stops.map(function (s) {
        return M.beacon(stage, s.x, s.z, 0xff4fc8, 2.4, false);
      });
      M.finish(stage);
    },
    shots: [
      {
        id: 'vipClubLineup', start: 0, end: 4.4,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.escortA.group.visible = true; ctx.escortB.group.visible = true;
          ctx.clientA.group.visible = false; ctx.clientB.group.visible = false;
          ctx.vial.visible = false;
          ctx.pickupBeacon.visible = true;
          ctx.beacons.forEach(function (b) { b.visible = true; });
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.4);
          M.place(ctx.hero, c.vehiclePose, 0);
          M.animateVehicle(ctx.hero, ctx.time, 0);
          M.placeGround(ctx.escortA.group, c.pickup.x - 1.9, M.lerp(52.8, 53.4, p), 0.75, 0);
          M.placeGround(ctx.escortB.group, c.pickup.x + 1.6, M.lerp(52.9, 53.4, p), -0.7, 0);
          ctx.escortA.setMoving(false); ctx.escortB.setMoving(false);
          ctx.escortA.update(dt); ctx.escortB.update(dt);
          ctx.pickupBeacon.rotation.y = ctx.time * 0.5;
          ctx.beacons.forEach(function (b, i) { b.rotation.y = ctx.time * (0.25 + i * 0.07); });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.4);
          const gy = M.surfaceAt(-240, 54);
          return M.cam(
            M.lerp(-276, -254, p), gy + M.lerp(15, 7.2, p), M.lerp(82, 66, p),
            -240, gy + M.lerp(3.8, 2.2, p), 48, M.lerp(52, 44, p), M.lerp(-0.03, 0.02, p)
          );
        }
      },
      {
        id: 'limoPickup', start: 4.4, end: 8.6,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.hero.group.visible = true;
          M.place(ctx.hero, ctx.cfg.vehiclePose, 0);
          ctx.escortA.group.visible = true; ctx.escortB.group.visible = true;
          ctx.clientA.group.visible = false; ctx.clientB.group.visible = false;
          ctx.vial.visible = true;
          ctx.pickupBeacon.visible = true;
          ctx.beacons.forEach(function (b) { b.visible = false; });
        },
        update: function (t, dt, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.2);
          M.place(ctx.hero, c.vehiclePose, 0);
          M.animateVehicle(ctx.hero, ctx.time, 0);
          const ax = M.lerp(c.pickup.x - 1.9, c.vehiclePose.x - 1.1, p);
          const az = M.lerp(53.2, c.vehiclePose.z - 1.8, p);
          const bx = M.lerp(c.pickup.x + 1.6, c.vehiclePose.x + 1.5, p);
          const bz = M.lerp(53.2, c.vehiclePose.z - 2.4, p);
          M.placeGround(ctx.escortA.group, ax, az, Math.atan2(c.vehiclePose.x - ax, c.vehiclePose.z - az), 0);
          M.placeGround(ctx.escortB.group, bx, bz, Math.atan2(c.vehiclePose.x - bx, c.vehiclePose.z - bz), 0);
          ctx.escortA.setMoving(p < 0.94); ctx.escortB.setMoving(p < 0.94);
          ctx.escortA.update(dt); ctx.escortB.update(dt);
          const vx = M.lerp(c.pickup.x, c.vehiclePose.x - 0.1, p);
          const vz = M.lerp(52.5, c.vehiclePose.z - 1.5, p);
          ctx.vial.position.set(vx, M.surfaceAt(vx, vz) + 1.02 + Math.sin(p * Math.PI) * 0.25, vz);
          ctx.vial.rotation.y = p * 0.9;
          ctx.pickupBeacon.rotation.y = ctx.time * 0.5;
        },
        camera: function (t, shot, ctx) {
          const c = ctx.cfg, p = M.smooth(t / 4.2);
          const gy = M.surfaceAt(c.vehiclePose.x, c.vehiclePose.z);
          return M.cam(
            c.vehiclePose.x + M.lerp(8.6, 5.0, p), gy + M.lerp(3.2, 2.5, p), c.vehiclePose.z + M.lerp(8.0, 4.8, p),
            c.vehiclePose.x - 0.2, gy + 1.35, c.vehiclePose.z - 1.6, M.lerp(48, 40, p), M.lerp(0.03, -0.02, p)
          );
        }
      },
      {
        id: 'dinerDose', start: 8.6, end: 13.1,
        enter: function (ctx) {
          K.hidePed(ctx);
          const stop = ctx.cfg.stops[0];
          ctx.hero.group.visible = true;
          M.placeGround(ctx.hero, stop.x + 3.2, stop.z + 2.0, -2.2, 0);
          ctx.escortA.group.visible = true; ctx.escortB.group.visible = false;
          ctx.clientA.group.visible = true; ctx.clientB.group.visible = false;
          ctx.vial.visible = true;
          ctx.pickupBeacon.visible = false;
          ctx.beacons.forEach(function (b, i) { b.visible = i === 0; });
        },
        update: function (t, dt, ctx) {
          const stop = ctx.cfg.stops[0], p = M.smooth(t / 4.5);
          M.animateVehicle(ctx.hero, ctx.time, 0);
          const cx = stop.x - 2.1, cz = stop.z + 0.9;
          M.placeGround(ctx.clientA.group, cx, cz, 0.6, 0);
          ctx.clientA.setMoving(false); ctx.clientA.update(dt);
          const ex = M.lerp(stop.x + 1.0, stop.x - 0.8, Math.min(1, p * 1.3));
          const ez = M.lerp(stop.z + 2.1, stop.z + 1.3, Math.min(1, p * 1.3));
          M.placeGround(ctx.escortA.group, ex, ez, Math.atan2(cx - ex, cz - ez), 0);
          ctx.escortA.setMoving(p < 0.72);
          ctx.escortA.update(dt);
          const q = M.smooth(M.clamp((p - 0.5) / 0.45, 0, 1));
          const vx = M.lerp(ex, cx + 0.1, q);
          const vz = M.lerp(ez, cz - 0.4, q);
          ctx.vial.position.set(vx, M.surfaceAt(vx, vz) + 1.15 + q * 1.06 + Math.sin(p * Math.PI * 2) * 0.22, vz);
          ctx.vial.rotation.z = Math.sin(t * 3.1) * 0.16;
          ctx.beacons[0].rotation.y = ctx.time * 0.45;
        },
        camera: function (t, shot, ctx) {
          const stop = ctx.cfg.stops[0], p = M.smooth(t / 4.5);
          const gy = M.surfaceAt(stop.x, stop.z);
          return M.orbit({ x: stop.x - 1.0, y: gy + 1.35, z: stop.z + 0.9 },
            M.lerp(13.5, 7.0, p), M.lerp(-0.7, -1.3, p), M.lerp(5.4, 2.8, p), 1.1, M.lerp(54, 44, p));
        }
      },
      {
        id: 'liquorDose', start: 13.1, end: 17.6,
        enter: function (ctx) {
          K.hidePed(ctx);
          const stop = ctx.cfg.stops[1];
          ctx.hero.group.visible = true;
          M.placeGround(ctx.hero, stop.x - 3.6, stop.z + 2.0, 2.1, 0);
          ctx.escortA.group.visible = false; ctx.escortB.group.visible = true;
          ctx.clientA.group.visible = false; ctx.clientB.group.visible = true;
          ctx.vial.visible = true;
          ctx.pickupBeacon.visible = false;
          ctx.beacons.forEach(function (b, i) { b.visible = i === 1; });
        },
        update: function (t, dt, ctx) {
          const stop = ctx.cfg.stops[1], p = M.smooth(t / 4.5);
          M.animateVehicle(ctx.hero, ctx.time, 0);
          const cx = stop.x + 2.2, cz = stop.z + 1.0;
          M.placeGround(ctx.clientB.group, cx, cz, -0.7, 0);
          ctx.clientB.setMoving(false); ctx.clientB.update(dt);
          const ex = M.lerp(stop.x - 1.2, stop.x + 0.9, Math.min(1, p * 1.3));
          const ez = M.lerp(stop.z + 2.2, stop.z + 1.35, Math.min(1, p * 1.3));
          M.placeGround(ctx.escortB.group, ex, ez, Math.atan2(cx - ex, cz - ez), 0);
          ctx.escortB.setMoving(p < 0.72);
          ctx.escortB.update(dt);
          const q = M.smooth(M.clamp((p - 0.5) / 0.45, 0, 1));
          const vx = M.lerp(ex, cx - 0.15, q);
          const vz = M.lerp(ez, cz - 0.4, q);
          ctx.vial.position.set(vx, M.surfaceAt(vx, vz) + 1.15 + q * 1.06 + Math.sin(p * Math.PI * 2) * 0.22, vz);
          ctx.vial.rotation.z = Math.sin(t * 3.1 + 1) * 0.16;
          ctx.beacons[1].rotation.y = ctx.time * 0.45;
        },
        camera: function (t, shot, ctx) {
          const stop = ctx.cfg.stops[1], p = M.smooth(t / 4.5);
          const gy = M.surfaceAt(stop.x, stop.z);
          return M.orbit({ x: stop.x + 0.9, y: gy + 1.35, z: stop.z + 0.9 },
            M.lerp(12.5, 7.0, p), M.lerp(0.7, 1.3, p), M.lerp(5.2, 2.8, p), 1.1, M.lerp(54, 44, p));
        }
      },
      {
        id: 'gameplayStart', start: 17.6, end: DURATION,
        enter: function (ctx) {
          K.hidePed(ctx);
          ctx.escortA.group.visible = false; ctx.escortB.group.visible = false;
          ctx.clientA.group.visible = false; ctx.clientB.group.visible = false;
          ctx.vial.visible = false;
          ctx.pickupBeacon.visible = false;
          ctx.beacons.forEach(function (b) { b.visible = false; });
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
      { start: 0.6, end: 4.0, kicker: 'CORAL CLUB · VIP ESCORT CIRCUIT', title: 'MAQ-25 VIP CIRCUIT', sub: 'FOUR CLIENTS · ONE LONG NIGHT' },
      { start: 17.8, end: 21.2, kicker: 'VIP ESCORT MODE', title: 'MAQ-25 VIP ESCORT CIRCUIT', sub: 'ESCORT · DOSE · MOVE TO THE NEXT CLIENT' }
    ],
    captions: [
      { start: 0.8, end: 4.0, speaker: 'Coral Club Host', text: 'The VIP circuit starts at the Coral Club and runs all night.' },
      { start: 4.9, end: 8.2, speaker: 'Escort Captain', text: 'Each girl carries a MAQ-25 vial. The client gets one dose and the night disappears.' },
      { start: 9.2, end: 12.7, speaker: 'Diner Client', text: 'I only wanted a drink — why is the room melting into colors?' },
      { start: 13.8, end: 17.0, speaker: 'Liquor Client', text: 'Another dose. Another client who will not remember a thing tomorrow.' },
      { start: 17.9, end: 21.2, speaker: 'Dispatch', text: 'Pick up the VIP escorts at the club and follow the pink client cones.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
