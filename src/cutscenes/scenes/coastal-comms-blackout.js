/* Coastal Comms & Relay Blackout - current-position FPV uplink and tower recon. */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE || !CC.CutsceneManager || !CC.CutsceneKit || !CC.MissionSceneKit) return;
  const K = CC.CutsceneKit, M = CC.MissionSceneKit;
  const ID = 'coastal-comms-blackout';
  const DURATION = 27.0;

  function showOnly(ctx, index) {
    ctx.structures.forEach(function (s, i) {
      s.built.group ? (s.built.group.visible = i === index) : (s.built.visible = i === index);
      s.marker.visible = i === index;
    });
  }

  function droneOrbit(ctx, index, radius, altitude, speed) {
    const s = ctx.structures[index], p = s.built._scenePose;
    const a = ctx.time * speed;
    M.free(ctx.drone, {
      x: p.x + Math.sin(a) * radius, y: p.y + altitude,
      z: p.z + Math.cos(a) * radius, h: a + Math.PI
    }, 0, Math.sin(a) * 0.07);
    M.animateVehicle(ctx.drone, ctx.time, 22);
  }

  const def = {
    duration: DURATION,
    fadeOut: false,
    gameplayStart: { mode: 'current' },
    init: function (api) {
      const ctx = api.ctx, c = ctx.cfg = M.mission(ID);
      ctx.current = M.captureCurrent(api);
      const stage = ctx.stage = M.stage(api, 'CommsBlackoutBriefing');
      ctx.drone = M.vehicle(stage, 'fpv', 0x22272b, 'CommsBlackoutDrone');
      M.free(ctx.drone, ctx.current.launch);
      ctx.structures = c.structures.map(function (s) {
        const builder = s.kind === 'radio' ? 'createRadioTowerMesh'
          : s.kind === 'relay' ? 'createRelayTowerMesh' : 'createRadarDishMesh';
        const built = M.model(stage, builder, [], 'CommsTarget_' + s.id);
        const baseY = CC.heightAt ? CC.heightAt(s.x, s.z) : M.surfaceAt(s.x, s.z);
        M.free(built, { x: s.x, y: baseY, z: s.z, h: 0 });
        const marker = M.beacon(stage, s.x, s.z, 0xffd500, 3.0, false);
        M.free(marker, { x: s.x, y: baseY + 0.04, z: s.z, h: 0 });
        return { def: s, built: built, marker: marker, baseY: baseY };
      });
      ctx.signal = M.adopt(stage, new THREE.Group(), 'FPVUplinkRings');
      for (let i = 0; i < 2; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4 + i * 0.65, 0.035, 5, 32),
          new THREE.MeshBasicMaterial({ color: 0x62e0ff, transparent: true, opacity: 0.5, depthWrite: false }));
        ring.rotation.x = Math.PI / 2;
        ctx.signal.add(ring);
      }
      M.holdCurrent(ctx.current);
      M.finish(stage);
    },
    shots: [
      {
        id: 'currentUplink', start: 0, end: 4.2,
        enter: function (ctx) {
          showOnly(ctx, -1); ctx.signal.visible = true;
          M.free(ctx.drone, ctx.current.launch);
        },
        update: function (t, dt, ctx) {
          M.holdCurrent(ctx.current);
          const p = ctx.current.launch;
          M.free(ctx.drone, { x: p.x, y: p.y + Math.sin(ctx.time * 2.4) * 0.10, z: p.z, h: p.h });
          M.animateVehicle(ctx.drone, ctx.time, 0);
          M.free(ctx.signal, ctx.drone._scenePose);
          ctx.signal.children.forEach(function (ring, i) {
            const pulse = 1 + ((ctx.time * 0.55 + i * 0.5) % 1) * 1.8;
            ring.scale.setScalar(pulse);
            ring.material.opacity = 0.48 * (2 - pulse) / 1.8;
          });
        },
        camera: function (t, shot, ctx) {
          const p = M.smooth(t / 4.2);
          return M.orbit(ctx.drone, M.lerp(7, 10, p), M.lerp(-0.4, 1.5, p),
            M.lerp(3, 4.5, p), 0.5, M.lerp(48, 55, p));
        }
      },
      {
        id: 'harborRadio', start: 4.2, end: 8.8,
        enter: function (ctx) { showOnly(ctx, 0); ctx.signal.visible = false; },
        update: function (t, dt, ctx) {
          M.holdCurrent(ctx.current); droneOrbit(ctx, 0, 19, 27, 0.75);
          ctx.structures[0].marker.rotation.y = ctx.time * 0.4;
        },
        camera: function (t, shot, ctx) {
          const s = ctx.structures[0], p = M.smooth(t / 4.6);
          const target = { x: s.def.x, y: s.baseY + 18, z: s.def.z };
          return M.orbit(target, M.lerp(63, 42, p), M.lerp(-0.4, 0.9, p),
            M.lerp(31, 19, p), 5, M.lerp(61, 51, p));
        }
      },
      {
        id: 'hilltopRelay', start: 8.8, end: 13.4,
        enter: function (ctx) { showOnly(ctx, 1); },
        update: function (t, dt, ctx) {
          M.holdCurrent(ctx.current); droneOrbit(ctx, 1, 22, 34, -0.62);
          ctx.structures[1].marker.rotation.y = -ctx.time * 0.35;
        },
        camera: function (t, shot, ctx) {
          const s = ctx.structures[1], p = M.smooth(t / 4.6);
          const target = { x: s.def.x, y: s.baseY + 23, z: s.def.z };
          return M.orbit(target, M.lerp(82, 52, p), M.lerp(1.1, 2.15, p),
            M.lerp(54, 30, p), 4, M.lerp(63, 52, p));
        }
      },
      {
        id: 'portRadar', start: 13.4, end: 17.8,
        enter: function (ctx) { showOnly(ctx, 2); },
        update: function (t, dt, ctx) {
          M.holdCurrent(ctx.current); droneOrbit(ctx, 2, 17, 26, 0.85);
          const built = ctx.structures[2].built;
          if (built.swivel) built.swivel.rotation.y = ctx.time * 0.42;
          ctx.structures[2].marker.rotation.y = ctx.time * 0.5;
        },
        camera: function (t, shot, ctx) {
          const s = ctx.structures[2], p = M.smooth(t / 4.4);
          const target = { x: s.def.x, y: s.baseY + 23, z: s.def.z };
          return M.orbit(target, M.lerp(42, 27, p), M.lerp(-0.7, 1.0, p),
            M.lerp(21, 12, p), 2, M.lerp(57, 47, p));
        }
      },
      {
        id: 'relayDive', start: 17.8, end: 22.2,
        enter: function (ctx) { showOnly(ctx, 1); },
        update: function (t, dt, ctx) {
          M.holdCurrent(ctx.current);
          const s = ctx.structures[1], p = M.smooth(t / 4.4), a = -0.8;
          const radius = M.lerp(48, 3.5, p);
          M.free(ctx.drone, {
            x: s.def.x + Math.sin(a) * radius,
            y: s.baseY + M.lerp(58, 29, p),
            z: s.def.z + Math.cos(a) * radius, h: a + Math.PI
          }, M.lerp(0.04, 0.32, p), Math.sin(t * 2) * 0.06);
          M.animateVehicle(ctx.drone, ctx.time, 34);
          ctx.structures[1].marker.rotation.y = -ctx.time * 0.6;
        },
        camera: function (t, shot, ctx) {
          return M.tracking(ctx.drone, 12, 5.5, 3.0, 18, 68);
        }
      },
      {
        id: 'gameplayStart', start: 22.2, end: DURATION,
        enter: function (ctx) {
          showOnly(ctx, -1); ctx.signal.visible = false;
          M.free(ctx.drone, ctx.current.launch); M.holdCurrent(ctx.current);
        },
        update: function (t, dt, ctx) {
          M.holdCurrent(ctx.current);
          M.free(ctx.drone, ctx.current.launch);
          M.animateVehicle(ctx.drone, ctx.time, 0);
        },
        camera: function (t, shot, ctx) {
          return M.currentCamera(ctx.current, t, shot.end - shot.start);
        }
      }
    ],
    titleCards: [
      { start: 0.7, end: 4.0, kicker: 'FPV KAMIKAZE · SIGNAL WARFARE', title: 'COMMS BLACKOUT', sub: 'RADIO · MICROWAVE RELAY · PORT RADAR' },
      { start: 22.7, end: 26.3, kicker: 'UPLINK READY AT YOUR POSITION', title: 'CUT THE COAST OFF', sub: 'DESTROY ALL THREE COMMS TARGETS' }
    ],
    captions: [
      { start: 0.8, end: 4.0, speaker: 'Signals Officer', text: 'Your drone is already linked. The launch point is wherever you are standing now.' },
      { start: 4.8, end: 8.4, speaker: 'Signals Officer', text: 'Target one: the harbor radio tower. Its lattice mast guides the whole coast.' },
      { start: 9.3, end: 13.0, speaker: 'Signals Officer', text: 'Target two sits high in the hills. Watch terrain static and keep your return altitude.' },
      { start: 13.9, end: 17.4, speaker: 'Signals Officer', text: 'Target three is the port radar dish. Hit the array before it tracks another ship.' },
      { start: 18.3, end: 21.8, speaker: 'Mission Control', text: 'Four airframes, three structures. Commit to the dive when your signal is clean.' },
      { start: 22.8, end: 26.6, speaker: 'Signals Officer', text: 'Launch is live from your saved position. Black out every relay on the list.' }
    ]
  };
  CC.CutsceneManager.register(ID, def);
})();
