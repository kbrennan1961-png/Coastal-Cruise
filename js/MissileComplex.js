/* MissileComplex.js
 * Live-game integration for the standalone Missile City modules:
 *   - js/MissileCityStackedPSX.js  (three stacked tunnel rings + elevator/hatch)
 *   - js/MissileTruckPSX.js        (drivable 8x8 TEL + launch sequence)
 *   - js/RadarTargetPickerPSX.js   (CRT radar / target picker)
 *   - js/MissileAudioPSX.js        (procedural engine/hydraulics/launch audio)
 *
 * The island sits on a floating plateau at y = 76.15 m with a lower shelf at
 * y = 2.6 m.  The stacked city is rooted at the lower shelf (2.6) under the
 * island centre (73, -1856); its Level-1 cardinal exits continue out through
 * four connector tunnels to the existing ground portals, and its central
 * elevator climbs to the top launch pad / hatch under the coloured lights.
 */
(function () {
  'use strict';

  var CC = window.CC = window.CC || {};
  if (CC.MissileComplex) return;

  var CX = 73, CZ = -1856, FLOOR_Y = 2.6, GROUND_Y = 76.15;
  var OUTER_R = 73, INNER_R = 57, TUNNEL_W = 16, TUNNEL_H = 8.5;
  var ENTRANCE_END = 105;

  var built = false;
  var sceneRef = null;
  var city = null;
  var cityWorld = null;
  var connectors = [];
  var connectorGroup = null;
  var truck = null;
  var radar = null;
  var audio = null;
  var gameRef = null;
  var driving = false;
  var truckLights = false;
  var lastPhase = 'IDLE';
  var lastNight = null;
  var radarLandmarksSet = false;
  var baseResolveObstacleSlide = null;
  var audioGestureBound = false;
  var hud = null, hudTitle = null, hudBody = null;
  var hudTimer = 0;
  var currentPromptMode = '';
  var lastImpact = null;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function angleOf(dx, dz) { return Math.atan2(dx, dz); }

  function portalList(opts) {
    var P = (CC.PortalIsland && CC.PortalIsland.TUNNEL_PORTALS) || (opts && opts.portals) || {};
    return {
      east: P.east || { x: CX + 156, z: CZ },
      west: P.west || { x: CX - 156, z: CZ },
      north: P.north || { x: CX, z: CZ - 121 },
      south: P.south || { x: CX, z: CZ + 121 }
    };
  }

  /* ---------- small world/local helpers for the stacked city ---------- */
  function floorWorldFromLocal(fy) { return FLOOR_Y + fy; }

  function connectorAt(lx, lz, margin) {
    var lim = margin == null ? 8.6 : margin;
    for (var i = 0; i < connectors.length; i++) {
      var c = connectors[i];
      var u = lx * c.dx + lz * c.dz;
      if (u < 103.2 || u > c.dist + 5.5) continue;
      var v = -lx * c.dz + lz * c.dx;
      if (Math.abs(v) <= lim) return { c: c, u: u, v: v };
    }
    return null;
  }

  function inEntranceCorridor(lx, lz) {
    for (var i = 0; i < connectors.length; i++) {
      var c = connectors[i];
      var u = lx * c.dx + lz * c.dz;
      if (u < OUTER_R - 5 || u > Math.min(c.dist + 5.5, ENTRANCE_END + 4)) continue;
      var v = -lx * c.dz + lz * c.dx;
      if (Math.abs(v) <= 10.5) return true;
    }
    return false;
  }

  function floorLocalAt(lx, ly, lz) {
    if (city) {
      var f = city.getFloorHeightAt(lx, ly, lz);
      if (f != null && isFinite(f)) return f;
    }
    var cc = connectorAt(lx, lz, 8.7);
    if (cc && ly >= -2.6 && ly <= 12.0) return 0;
    return null;
  }

  function isUndergroundLocal(lp) {
    if (!city) return false;
    if (lp.y >= city.surfaceY - 0.5) return false;
    if (city.isUnderground(lp)) return true;
    var cc = connectorAt(lp.x, lp.z, 9.0);
    if (cc && lp.y >= -1.6 && lp.y <= 10.5) return true;
    return false;
  }

  function nearCityCollisionLocal(lx, ly, lz, radius) {
    var r = Math.hypot(lx, lz);
    if (r <= OUTER_R + 9 + (radius || 0)) return true;
    if (inEntranceCorridor(lx, lz)) return true;
    if (connectorAt(lx, lz, 10.0)) return true;
    // Top launch pad apron / prop colliders.
    if (ly >= city.surfaceY - 4.0 && Math.abs(lx) <= 22 && Math.abs(lz) <= 22) return true;
    return false;
  }

  function cityCollisionLocal(lp, radius) {
    if (!city || !nearCityCollisionLocal(lp.x, lp.y, lp.z, radius)) return false;
    var beforeX = lp.x, beforeZ = lp.z;
    city.resolveCollision(lp, radius);
    return lp.x !== beforeX || lp.z !== beforeZ;
  }

  function clampConnectorLocal(lp, radius) {
    for (var i = 0; i < connectors.length; i++) {
      var c = connectors[i];
      var u = lp.x * c.dx + lp.z * c.dz;
      if (u < 104.0 || u > c.dist + 1.0) continue;
      if (lp.y < -2.0 || lp.y > 12.0) continue;
      var v = -lp.x * c.dz + lp.z * c.dx;
      var lim = TUNNEL_W * 0.5 - radius;
      if (lim > 0.2 && Math.abs(v) > lim) {
        v = v > 0 ? lim : -lim;
        lp.x = c.dx * u - c.dz * v;
        lp.z = c.dz * u + c.dx * v;
        return true;
      }
    }
    return false;
  }

  /* ---------- connector tunnels (Level 1 exits -> ground portals) ---------- */
  function makeTunnelMaterials() {
    var concMap = null;
    if (CC.TextureGenerator && CC.TextureGenerator.concrete) {
      try { concMap = CC.TextureGenerator.concrete(); } catch (e) { concMap = null; }
    }
    var asphMap = null;
    if (CC.TextureGenerator && CC.TextureGenerator.asphaltPlain) {
      try { asphMap = CC.TextureGenerator.asphaltPlain(); } catch (e) { asphMap = null; }
    }
    return {
      wall: new THREE.MeshStandardMaterial({ color: 0x8a8f90, map: concMap, roughness: 0.95, metalness: 0.03 }),
      wallDark: new THREE.MeshStandardMaterial({ color: 0x565d61, map: concMap, roughness: 0.94, metalness: 0.04 }),
      ceiling: new THREE.MeshStandardMaterial({ color: 0x4c5256, map: concMap, roughness: 0.95, metalness: 0.03 }),
      asphalt: new THREE.MeshStandardMaterial({ color: 0x4c4f51, map: asphMap, roughness: 0.96, metalness: 0.02 }),
      hazard: new THREE.MeshStandardMaterial({ color: 0xc9a92c, roughness: 0.82, metalness: 0.03 }),
      lampWarm: new THREE.MeshBasicMaterial({ color: 0xffe3aa }),
      lampCool: new THREE.MeshBasicMaterial({ color: 0xdceeff })
    };
  }

  function buildConnectors(scene, mats) {
    connectorGroup = new THREE.Group();
    connectorGroup.name = 'MissileCityConnectors';
    connectorGroup.position.set(CX, FLOOR_Y, CZ);
    scene.add(connectorGroup);

    connectors.forEach(function (c) {
      var startU = ENTRANCE_END - 0.8;
      var shellLen = Math.max(1, c.dist - startU);
      var tg = new THREE.Group();
      tg.name = 'MissileCityConnector_' + c.key;
      tg.position.set(c.dx * startU, 0, c.dz * startU);
      tg.rotation.y = angleOf(c.dx, c.dz);
      connectorGroup.add(tg);

      function box(w, h, len, mat, x, y, z) {
        var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, len), mat);
        m.position.set(x || 0, y || 0, z || 0);
        m.receiveShadow = true;
        tg.add(m);
        return m;
      }
      // Roadbed extends through the portal mouth onto the lower shelf.
      box(16.4, 0.24, shellLen + 5.0, mats.asphalt, 0, -0.105, shellLen * 0.5 + 2.5);
      // Ceiling slab and side walls.
      box(17.4, 0.5, shellLen, mats.ceiling, 0, TUNNEL_H + 0.25, shellLen * 0.5);
      [-1, 1].forEach(function (side) {
        box(0.62, TUNNEL_H, shellLen, mats.wall, side * (TUNNEL_W * 0.5 + 0.31), TUNNEL_H * 0.5, shellLen * 0.5);
      });
      // Cross ribs and ceiling lamps.
      var ribStep = 6.2;
      for (var rz = 2.4; rz < shellLen - 0.5; rz += ribStep) {
        [-1, 1].forEach(function (side) {
          box(0.38, 7.9, 0.55, mats.wallDark, side * 7.85, 4.05, rz);
        });
        box(15.4, 0.38, 0.55, mats.wallDark, 0, 8.28, rz);
      }
      for (var lz = 4.2, li = 0; lz < shellLen - 1.2; lz += 8.2, li++) {
        box(1.5, 0.1, 2.4, li % 2 ? mats.lampWarm : mats.lampCool, 0, TUNNEL_H - 0.08, lz);
      }
      // Hazard edge stripes near the portal mouth.
      box(0.32, 0.03, 1.4, mats.hazard, -7.6, 0.025, shellLen - 1.0);
      box(0.32, 0.03, 1.4, mats.hazard, 7.6, 0.025, shellLen - 1.0);
    });
  }

  /* ---------- world-coordinate city adapter ---------- */
  function makeCityWorld() {
    var adapter = {
      city: city,
      group: city.group,
      centerX: CX,
      centerZ: CZ,
      floorY: FLOOR_Y,
      surfaceY: GROUND_Y,
      surfaceLocalY: GROUND_Y - FLOOR_Y,
      levelHeights: city.levelHeights,
      levelHeightsWorld: city.levelHeights.map(function (h) { return FLOOR_Y + h; }),
      rampEnabled: false,
      isMissileComplexWorld: true,
      audio: null,
      getFloorHeightAt: function (wx, wy, wz) {
        var lx = wx - CX, ly = (Number(wy) || 0) - FLOOR_Y, lz = wz - CZ;
        var f = floorLocalAt(lx, ly, lz);
        return f == null ? null : floorWorldFromLocal(f);
      },
      getCeilingHeightAt: function (wx, wy, wz) {
        var lx = wx - CX, ly = (Number(wy) || 0) - FLOOR_Y, lz = wz - CZ;
        if (city) {
          var c = city.getCeilingHeightAt(lx, ly, lz);
          if (c != null && isFinite(c)) return floorWorldFromLocal(c);
        }
        if (connectorAt(lx, lz, 9.0) && ly >= -1.5 && ly <= TUNNEL_H + 1.0) {
          return floorWorldFromLocal(TUNNEL_H);
        }
        return null;
      },
      isPointInTunnel: function (wx, wy, wz) {
        var lx = wx - CX, ly = (Number(wy) || 0) - FLOOR_Y, lz = wz - CZ;
        if (city && city.isPointInTunnel(lx, ly, lz)) return true;
        return !!connectorAt(lx, lz, 8.5) && ly >= -0.8 && ly <= TUNNEL_H + 0.8;
      },
      isUnderground: function (posOrX, y, z) {
        var wx, wy, wz;
        if (posOrX && typeof posOrX === 'object') {
          wx = Number(posOrX.x) || 0; wy = Number(posOrX.y) || 0; wz = Number(posOrX.z) || 0;
        } else {
          wx = Number(posOrX) || 0; wy = Number(y) || 0; wz = Number(z) || 0;
        }
        return isUndergroundLocal({ x: wx - CX, y: wy - FLOOR_Y, z: wz - CZ });
      },
      resolveCollision: function (position, radius) {
        if (!position) return position;
        radius = Math.max(0.05, Number(radius == null ? 0.6 : radius));
        var wx = Number(position.x) || 0;
        var wy = Number(position.y) || 0;
        var wz = Number(position.z) || 0;
        var lp = { x: wx - CX, y: wy - FLOOR_Y, z: wz - CZ };
        cityCollisionLocal(lp, radius);
        clampConnectorLocal(lp, radius);
        var nx = CX + lp.x;
        var nz = CZ + lp.z;
        // Surface/rescue obstacles from the main world when not inside the city.
        if (baseResolveObstacleSlide && !isUndergroundLocal(lp)) {
          var p = { x: nx, y: wy, z: nz };
          try { baseResolveObstacleSlide(p, nx, nz, radius, { allowWoods: false, padding: 0 }); } catch (e) {}
          nx = p.x; nz = p.z;
        }
        position.x = nx;
        position.z = nz;
        return position;
      },
      isOnLaunchPad: function (posOrX, y, z) {
        var wx, wy, wz;
        if (posOrX && typeof posOrX === 'object') {
          wx = Number(posOrX.x) || 0; wy = Number(posOrX.y) || 0; wz = Number(posOrX.z) || 0;
        } else {
          wx = Number(posOrX) || 0; wy = Number(y) || 0; wz = Number(z) || 0;
        }
        var lx = Math.abs(wx - CX), lz = Math.abs(wz - CZ);
        return lx <= 17.8 && lz <= 17.8 && wy >= GROUND_Y - 1.5 && wy <= GROUND_Y + 8.0;
      },
      callElevator: function (level) { if (city) city.callElevator(level); },
      getElevatorY: function () { return city ? FLOOR_Y + city.getElevatorY() : GROUND_Y; },
      update: function (dt) { if (city) city.update(dt); },
      setNightMode: function (isNight) { if (city) city.setNightMode(!!isNight); }
    };
    return adapter;
  }

  /* ---------- HUD ---------- */
  function ensureHud() {
    if (hud || typeof document === 'undefined') return;
    if (!document.getElementById('missile-complex-style')) {
      var style = document.createElement('style');
      style.id = 'missile-complex-style';
      style.textContent = [
        '#missile-complex-hud{position:fixed;left:18px;bottom:18px;z-index:10040;pointer-events:none;',
        'max-width:560px;padding:9px 12px;border:2px solid #496a52;border-radius:3px;',
        'background:rgba(5,12,9,0.86);box-shadow:0 0 18px rgba(0,0,0,.5),inset 0 0 18px rgba(0,0,0,.5);',
        'font:700 11px/1.45 "Courier New",Courier,monospace;color:#c6ffcf;letter-spacing:.4px;',
        'text-shadow:0 0 5px rgba(70,255,130,.25);white-space:pre-line;display:none;}',
        '#missile-complex-hud.show{display:block;}',
        '#missile-complex-hud .mc-title{color:#ffd27a;border-bottom:1px solid #234a31;padding-bottom:3px;margin-bottom:4px;}',
        '#missile-complex-hud .mc-keys{color:#9cdcff;font-weight:400;}'
      ].join('\n');
      document.head.appendChild(style);
    }
    hud = document.createElement('div');
    hud.id = 'missile-complex-hud';
    hudTitle = document.createElement('div');
    hudTitle.className = 'mc-title';
    hudBody = document.createElement('div');
    hudBody.className = 'mc-body';
    hud.appendChild(hudTitle);
    hud.appendChild(hudBody);
    document.body.appendChild(hud);
  }

  function setHud(mode, title, body) {
    if (!hud) return;
    if (!title) { hud.classList.remove('show'); currentPromptMode = ''; return; }
    if (currentPromptMode !== mode) {
      currentPromptMode = mode;
      hudTitle.textContent = title;
    }
    if (hudBody.textContent !== body) hudBody.textContent = body;
    hud.classList.add('show');
  }

  function nearestElevatorLevel(worldY) {
    var localY = worldY - FLOOR_Y;
    var levels = [0, 14, 28, GROUND_Y - FLOOR_Y];
    var best = 0, bd = Infinity;
    for (var i = 0; i < levels.length; i++) {
      var d = Math.abs(localY - levels[i]);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  var LEVEL_NAMES = ['Level 1', 'Level 2', 'Level 3', 'Surface Launch Pad'];

  function onFootNearTruck(game) {
    if (!truck || !game || !game.vehicles) return false;
    var ped = game.vehicles.pedestrian;
    if (!ped || !ped.pos) return false;
    var dx = ped.pos.x - truck.position.x;
    var dz = ped.pos.z - truck.position.z;
    return Math.hypot(dx, dz) <= 9.5 && Math.abs(ped.pos.y - truck.position.y) <= 5.0;
  }

  function onFootNearElevator(game) {
    if (!city || !game || !game.vehicles) return false;
    var ped = game.vehicles.pedestrian;
    if (!ped || !ped.pos) return false;
    var dx = ped.pos.x - CX, dz = ped.pos.z - CZ;
    if (Math.abs(dx) > 11.5 || Math.abs(dz) > 11.5) return false;
    var minWorldY = FLOOR_Y - 1.5;
    var maxWorldY = city.group.position.y + city.surfaceY + 8.0;
    return ped.pos.y >= minWorldY && ped.pos.y <= maxWorldY;
  }

  /* ---------- entity selection / entering / exiting ---------- */
  function enterTruck(game) {
    if (!truck || driving || !game) return false;
    if (game.activeKey !== 'pedestrian') return false;
    if (CC.CutsceneManager && CC.CutsceneManager.isPlaying && CC.CutsceneManager.isPlaying()) return false;
    if (!onFootNearTruck(game)) return false;
    if (audio && !audio.isUnlocked) audio.unlock();
    if (CC.WeaponWheel && CC.WeaponWheel.forceClose) CC.WeaponWheel.forceClose();
    driving = true;
    gameRef = game;
    var ped = game.vehicles && game.vehicles.pedestrian;
    if (ped && ped.setVisible) ped.setVisible(false);
    if (game.resetCameraLook) game.resetCameraLook();
    if (radar) { radar.setVisible(true); radar.close(); }
    truck.setParkingBrake(true);
    if (game.showMessage) game.showMessage('MISSILE TEL — W/S DRIVE · SPACE BRAKE · T DEPLOY · ENTER FIRE · F RADAR · E EXIT', 4.2);
    return true;
  }

  function probeExitFloor(x, z, refY) {
    var y = null;
    if (cityWorld) {
      var f = cityWorld.getFloorHeightAt(x, refY, z);
      if (f != null && isFinite(f)) y = f;
    }
    if (y == null && CC.getSurfaceHeight) {
      try { y = CC.getSurfaceHeight(x, z, { mode: 'pedestrian', y: refY, surface: CC.surfaceAt ? CC.surfaceAt(x, z) : 'grass' }); } catch (e) { y = null; }
    }
    if (y == null && CC.heightAt) y = CC.heightAt(x, z);
    if (y == null) y = refY;
    return y;
  }

  function exitTruck(game) {
    if (!driving || !truck) return false;
    game = game || gameRef || CC.Game;
    var phase = truck.launchPhase;
    if (phase === 'IGNITION' || phase === 'BOOST' || phase === 'BALLISTIC_ARC') {
      if (game && game.showMessage) game.showMessage('Cannot exit during missile launch', 1.8);
      return true;
    }
    if (Math.abs(truck.speed) > 2.0) {
      if (game && game.showMessage) game.showMessage('Stop the TEL before exiting', 1.6);
      return true;
    }
    driving = false;
    if (audio) {
      try { audio.updateEngine(0, { speed: 0, throttle: 0, rpmRatio: 0, isRunning: false, isUnderground: false }); } catch (e) {}
      try { audio.setHydraulicActive(false); } catch (e) {}
    }
    if (radar) { radar.close(); radar.setVisible(false); }
    var yaw = truck.yaw || 0;
    var fx = Math.sin(yaw), fz = Math.cos(yaw);
    var rx = Math.cos(yaw), rz = -Math.sin(yaw);
    // Try right side, left side, and behind the truck until a clean floor is found.
    var candidates = [[rx * 3.4, rz * 3.4], [-rx * 3.4, -rz * 3.4], [-fx * 6.4, -fz * 6.4]];
    var chosen = null;
    for (var i = 0; i < candidates.length; i++) {
      var sx = truck.position.x + candidates[i][0];
      var sz = truck.position.z + candidates[i][1];
      var gy = probeExitFloor(sx, sz, truck.position.y);
      if (Math.abs(gy - truck.position.y) <= 3.0) {
        chosen = { x: sx, z: sz, y: gy };
        break;
      }
    }
    if (!chosen) {
      chosen = {
        x: truck.position.x + candidates[0][0],
        z: truck.position.z + candidates[0][1],
        y: probeExitFloor(truck.position.x + candidates[0][0], truck.position.z + candidates[0][1], truck.position.y)
      };
    }
    var ped = game && game.vehicles && game.vehicles.pedestrian;
    if (ped) {
      if (ped.pos) ped.pos.set(chosen.x, chosen.y, chosen.z);
      if (ped.setVisible) ped.setVisible(true);
      if (game && game.selectVehicle) {
        game.selectVehicle('pedestrian', { x: chosen.x, z: chosen.z, h: yaw, s: 0 });
      } else if (ped.setPose) {
        ped.setPose(chosen.x, chosen.z, yaw, 0, chosen.y);
      }
    }
    if (game && game.resetCameraLook) game.resetCameraLook();
    if (game && game.showMessage) game.showMessage('Left Missile TEL', 1.5);
    return true;
  }

  /* ---------- radar / audio / launch actions ---------- */
  function toggleRadar() {
    if (!radar) return;
    if (radar.isOpen && radar.isOpen()) radar.close();
    else radar.open();
  }

  function launchBlockReason() {
    if (!truck || !cityWorld) return 'MISSILE SYSTEM OFFLINE';
    var check = truck.isReadyToLaunch(cityWorld);
    if (check && !check.ready) return check.reason;
    if (!cityWorld.isOnLaunchPad(truck.position)) return 'SURFACE LAUNCH PAD REQUIRED';
    var hatch = (city && city.group.userData && city.group.userData.hatchOpen) || 0;
    var elevY = city ? city.getElevatorY() : cityWorld.surfaceLocalY;
    if (hatch < 0.80 || elevY < cityWorld.surfaceLocalY - 1.0) {
      if (city) city.callElevator('surface');
      return 'OPENING LAUNCH HATCH — WAIT FOR ELEVATOR';
    }
    return null;
  }

  function tryDeployLaunch(game) {
    if (!truck) return;
    var state = truck.getLaunchState();
    if (state.phase === 'ARMED') {
      if (game && game.showMessage) game.showMessage('MISSILE ARMED — PRESS ENTER TO FIRE', 2.2);
      return;
    }
    if (state.phase !== 'IDLE') {
      if (game && game.showMessage) game.showMessage('LAUNCH SEQUENCE: ' + state.phase, 1.5);
      return;
    }
    var blocked = launchBlockReason();
    if (blocked) {
      if (game && game.showMessage) game.showMessage('LAUNCH BLOCKED — ' + blocked, 2.4);
      return;
    }
    if (truck.deployForLaunch()) {
      if (game && game.showMessage) game.showMessage('DEPLOYING TEL — STABILIZERS + ERECTOR', 2.4);
    } else {
      var reason = truck.isReadyToLaunch(cityWorld);
      if (game && game.showMessage) game.showMessage('LAUNCH BLOCKED — ' + (reason.reason || 'NOT READY'), 2.2);
    }
  }

  function tryFireMissile(game) {
    if (!truck) return;
    var state = truck.getLaunchState();
    if (state.phase !== 'ARMED') {
      if (game && game.showMessage) game.showMessage('DEPLOY FIRST (T) AND WAIT FOR ERECTOR ARMED', 2.2);
      return;
    }
    var ok = truck.fireMissile(function (tc) {
      lastImpact = { x: tc.x, y: tc.y, z: tc.z, time: (game && game.time) || 0 };
      if (game && game.showMessage) {
        game.showMessage('IMPACT CONFIRMED — ' + Math.round(tc.x) + ' / ' + Math.round(tc.z), 3.2);
      }
    });
    if (ok && game && game.showMessage) game.showMessage('MISSILE AWAY', 2.0);
  }

  function packOrReload(game) {
    if (!truck) return;
    var phase = truck.launchPhase;
    if (phase === 'IGNITION' || phase === 'BOOST' || phase === 'BALLISTIC_ARC') {
      if (game && game.showMessage) game.showMessage('Cannot reload during launch', 1.6);
      return;
    }
    if (!truck.hasMissile) {
      truck.packUp();
      truck.reloadMissile();
      if (audio) { try { audio.playLatchClunk(); } catch (e) {} }
      if (game && game.showMessage) game.showMessage('MISSILE RELOADED — ERECTOR LOWERING', 1.9);
      return;
    }
    truck.packUp();
    if (game && game.showMessage) game.showMessage('TEL PACKED UP', 1.5);
  }

  function toggleErector(game) {
    if (!truck) return;
    var st = truck.getLaunchState();
    var raised = st.erectorProgress > 0.5;
    var ok = truck.setErectorRaised(!raised);
    if (!ok) {
      if (game && game.showMessage) game.showMessage('ERECTOR BLOCKED — TUNNEL CEILING TOO LOW', 2.0);
    } else if (game && game.showMessage) {
      game.showMessage(raised ? 'ERECTOR LOWERING' : 'ERECTOR RAISING', 1.4);
    }
  }

  function toggleLights(game) {
    if (!truck) return;
    truckLights = !truckLights;
    truck.setHeadlights(truckLights);
    if (game && game.showMessage) game.showMessage(truckLights ? 'TEL LIGHTS ON' : 'TEL LIGHTS OFF', 1.2);
  }

  function cycleElevatorFromTruck(game) {
    if (!city || !truck) return;
    var dx = truck.position.x - CX, dz = truck.position.z - CZ;
    var r = Math.hypot(dx, dz);
    var elevLocalY = city.getElevatorY();
    var truckLocalY = truck.position.y - FLOOR_Y;
    if (r > 6.4 || Math.abs(truckLocalY - elevLocalY) > 2.5) {
      if (game && game.showMessage) game.showMessage('DRIVE ONTO THE CENTER ELEVATOR PLATFORM (12 x 12 M)', 2.2);
      return;
    }
    var cur = nearestElevatorLevel(cityWorld.getElevatorY());
    // From the surface pad G takes the TEL down to Level 1 (where the four
    // portal tunnels meet the ring); from below it brings the TEL back up
    // through the hatch in the middle of the lights.
    var next = cur === 3 ? 0 : 3;
    city.callElevator(next);
    if (game && game.showMessage) game.showMessage('FREIGHT ELEVATOR -> ' + LEVEL_NAMES[next], 2.0);
  }

  function handleFootElevator(game) {
    if (!city) return false;
    var ped = game && game.vehicles && game.vehicles.pedestrian;
    if (!ped || !ped.pos) return false;
    var dx = ped.pos.x - CX, dz = ped.pos.z - CZ;
    var r = Math.hypot(dx, dz);
    if (r > 10.5) return false;
    var pedLocalY = ped.pos.y - FLOOR_Y;
    var elevLocalY = city.getElevatorY();
    if (r <= 6.4 && Math.abs(pedLocalY - elevLocalY) <= 2.5) {
      var cur = nearestElevatorLevel(cityWorld.getElevatorY());
      var next = (cur + 1) % 4;
      city.callElevator(next);
      if (game.showMessage) game.showMessage('FREIGHT ELEVATOR -> ' + LEVEL_NAMES[next], 2.0);
    } else {
      var want = nearestElevatorLevel(ped.pos.y);
      city.callElevator(want);
      if (game.showMessage) game.showMessage('ELEVATOR SUMMONED -> ' + LEVEL_NAMES[want], 2.0);
    }
    return true;
  }

  /* ---------- gameplay init (called after StaticBatcher/vehicles exist) ---------- */
  function initGameplay(scene, game) {
    if (!built || !scene || !city || truck) return;
    gameRef = game || CC.Game || null;
    if (CC.createMissileAudioPSX && !audio) {
      audio = CC.createMissileAudioPSX({ volume: 0.75 });
    }
    if (audio) cityWorld.audio = audio;
    if (!audioGestureBound && typeof window !== 'undefined') {
      audioGestureBound = true;
      var unlock = function () { if (audio && !audio.isUnlocked) audio.unlock(); };
      window.addEventListener('pointerdown', unlock, true);
      window.addEventListener('keydown', unlock, true);
    }
    if (CC.createMissileTruckPSX) {
      // Spawn the TEL dead-centre on the freight elevator platform so the
      // launcher sits inside the middle of every floor ring light and the
      // rotating coloured halo, with the open blast hatch under its wheels.
      var spawnX = CX, spawnZ = CZ, spawnY = GROUND_Y;
      truck = CC.createMissileTruckPSX({
        scene: scene,
        name: 'MissileTEL',
        x: spawnX, y: spawnY, z: spawnZ, yaw: 0,
        missileCity: cityWorld,
        environment: cityWorld,
        audio: audio,
        parkingBrake: true,
        targetCoords: [50, 2.6, -300],
        showTargetReticle: true
      });
      truck.teleportTo(spawnX, spawnY, spawnZ, 0);
      truck.setParkingBrake(true);
      if (cityWorld) cityWorld.truck = truck;
    }
    if (CC.createRadarTargetPickerPSX && truck) {
      var bounds = { minX: -1000, maxX: 2000, minZ: -2600, maxZ: 400 };
      radar = CC.createRadarTargetPickerPSX({
        truck: truck,
        worldBounds: bounds,
        landmarks: radarLandmarks(),
        enableKey: false,
        compact: true,
        startHidden: true,
        audio: audio,
        getTerrainHeight: function (x, z) {
          try {
            if (CC.getSurfaceHeight) return CC.getSurfaceHeight(x, z, { mode: 'vehicle', surface: CC.surfaceAt ? CC.surfaceAt(x, z) : 'grass' });
            if (CC.heightAt) return CC.heightAt(x, z);
          } catch (e) {}
          return 2.6;
        }
      });
      radar.setVisible(false);
    }
    ensureHud();
  }

  function radarLandmarks() {
    var list = [];
    var seen = {};
    function add(name, x, z, type) {
      if (!isFinite(x) || !isFinite(z)) return;
      var key = Math.round(x) + ',' + Math.round(z);
      if (seen[key] || list.length >= 34) return;
      seen[key] = true;
      list.push({ name: name, x: x, z: z, type: type });
    }
    add('Missile City', CX, CZ, 'missile complex');
    var lm = (CC.World && CC.World.imageLandmarks) || [];
    for (var i = 0; i < lm.length; i++) {
      var m = lm[i];
      if (!m || !isFinite(m.x) || !isFinite(m.z)) continue;
      var kind = String(m.kind || '').toLowerCase();
      var name = String(m.name || m.label || '');
      if (/missile|data center|island|airbase|aerodrome|barracks|amusement|port|white.?house/i.test(kind + ' ' + name)) {
        add(name || m.label || kind, m.x, m.z, kind || 'landmark');
      }
    }
    return list;
  }

  /* ---------- public build ---------- */
  function build(scene, opts) {
    if (built) return;
    opts = opts || {};
    sceneRef = scene;
    var P = CC.PortalIsland || {};
    var isl = P.ISLAND || {};
    CX = isFinite(Number(opts.centerX)) ? Number(opts.centerX) : (isFinite(Number(isl.x)) ? Number(isl.x) : 73);
    CZ = isFinite(Number(opts.centerZ)) ? Number(opts.centerZ) : (isFinite(Number(isl.z)) ? Number(isl.z) : -1856);
    FLOOR_Y = isFinite(Number(opts.floorY)) ? Number(opts.floorY) : 2.6;
    GROUND_Y = isFinite(Number(opts.groundY)) ? Number(opts.groundY) : 76.15;
    if (!CC.createMissileCityStackedPSX) {
      if (window.console) console.warn('[MissileComplex] MissileCityStackedPSX module not loaded yet');
      return;
    }
    built = true;

    // Cardinal connector data (local coordinates relative to city root).
    var portals = portalList(opts);
    var keys = ['east', 'south', 'west', 'north'];
    connectors = [];
    keys.forEach(function (key) {
      var p = portals[key];
      if (!p) return;
      var dx = p.x - CX, dz = p.z - CZ;
      var dist = Math.hypot(dx, dz);
      if (dist < 1) return;
      connectors.push({ key: key, dx: dx / dist, dz: dz / dist, dist: dist, portal: p });
    });

    city = CC.createMissileCityStackedPSX({
      scene: scene,
      name: 'MissileCityStackedPSX',
      x: CX,
      y: FLOOR_Y,
      z: CZ,
      surfaceY: GROUND_Y - FLOOR_Y,
      rampEnabled: false,
      rampAngleRad: Math.PI,
      isNight: false
    });
    // Start with the elevator parked at the surface: the top hatch under the
    // coloured lights is open and the launch pad is ready for the TEL.
    city.callElevator('surface');
    for (var i = 0; i < 360; i++) city.update(0.05);

    var mats = makeTunnelMaterials();
    buildConnectors(scene, mats);

    cityWorld = makeCityWorld();
    cityWorld.connectors = connectors;
    cityWorld.connectorGroup = connectorGroup;
    if (CC.World) CC.World.missileConnectors = connectorGroup;

    // World floor hook for pedestrians, regular vehicles and the TEL.
    var prevTunnel = CC.tunnelGroundAt;
    CC.tunnelGroundAt = function (x, z, currentY) {
      if (currentY == null || !(Number(currentY) < GROUND_Y - 0.5)) return null;
      if (!cityWorld) return null;
      var f = cityWorld.getFloorHeightAt(x, currentY, z);
      if (f != null && isFinite(f)) return f;
      return null;
    };
    CC.tunnelGroundAtWorld = CC.tunnelGroundAt;
    if (P && typeof P === 'object') P.tunnelGroundAt = CC.tunnelGroundAt;

    // City collision for pedestrians / other ground actors that use the shared
    // obstacle slide helper. This runs before the original world obstacle pass
    // was captured for the TEL adapter.
    if (!baseResolveObstacleSlide && CC.resolveObstacleSlide) {
      baseResolveObstacleSlide = CC.resolveObstacleSlide;
      CC.resolveObstacleSlide = function (pos, oldX, oldZ, radius, options) {
        var hit = baseResolveObstacleSlide.apply(this, arguments);
        if (!pos || !cityWorld) return hit;
        var dx = pos.x - CX, dz = pos.z - CZ;
        if (Math.abs(dx) > 180 || Math.abs(dz) > 180) return hit;
        var lp = { x: dx, y: (Number(pos.y) || 0) - FLOOR_Y, z: dz };
        var moved = cityCollisionLocal(lp, radius == null ? 0.45 : radius);
        if (clampConnectorLocal(lp, radius == null ? 0.45 : radius)) moved = true;
        if (moved) {
          pos.x = CX + lp.x;
          pos.z = CZ + lp.z;
          if (!hit) hit = { obstacle: null, nx: 1, nz: 0 };
        }
        return hit;
      };
    }

    CC.World.missileCity = cityWorld;
    CC.World.missileComplex = api;
    CC.World.missileTruck = function () { return truck; };
  }

  /* ---------- per-frame city update / HUD ---------- */
  function update(dt, time, game) {
    if (!built || !city) return;
    city.update(dt);
    var night = !!(CC.Weather && CC.Weather.night > 0.45);
    if (night !== lastNight) {
      lastNight = night;
      try { city.setNightMode(night); } catch (e) {}
    }
    if (!radarLandmarksSet && radar && CC.World && CC.World.imageLandmarks && CC.World.imageLandmarks.length) {
      radarLandmarksSet = true;
      try { radar.setLandmarks(radarLandmarks()); } catch (e) {}
    }
    if (driving) return; // updateDriving handles HUD/radar while in the TEL
    game = game || gameRef || CC.Game;
    if (!game || !game.started) { setHud('', '', ''); return; }
    if (audio && audio.isUnlocked) {
      // Keep the engine silent when not seated.
      try { audio.updateEngine(dt, { speed: 0, throttle: 0, rpmRatio: 0, isRunning: false, isUnderground: false }); } catch (e) {}
    }
    hudTimer -= dt;
    if (hudTimer > 0) return;
    hudTimer = 0.12;
    ensureHud();
    if (!hud) return;
    if (game.activeKey === 'pedestrian' && onFootNearTruck(game)) {
      setHud('nearTruck', 'MISSILE TEL // 8x8 TRANSPORTER ERECTOR LAUNCHER',
        'PRESS [E] TO BOARD\nDrive to the coloured launch pad · T deploy · Enter fire');
    } else if (game.activeKey === 'pedestrian' && onFootNearElevator(game)) {
      var lvl = nearestElevatorLevel(game.vehicles.pedestrian.pos.y);
      setHud('elevator', 'MISSILE CITY // CENTRAL FREIGHT ELEVATOR',
        'T: summon / cycle elevator  ·  current car: ' + LEVEL_NAMES[lvl] + '\nLevel 1 exits: W/E/N/S ground portals');
    } else {
      setHud('', '', '');
    }
  }

  /* ---------- driving update ---------- */
  function updateDriving(dt, input, game, time) {
    if (!driving || !truck) return;
    game = game || gameRef || CC.Game;
    input = input || {};
    var tk = {
      throttle: clamp(Number(input.throttle) || 0, -1, 1),
      steer: clamp(Number(input.steer) || 0, -1, 1)
    };
    // Keep handbrake omitted when released so the parking brake latches on
    // Space and only releases again when the driver applies throttle.
    if (input.handbrake) tk.handbrake = true;
    if (input.brake) tk.brake = clamp(Number(input.brake) || 0, 0, 1);
    if (cityWorld) cityWorld.audio = audio;
    truck.update(dt, tk, cityWorld);

    // Keep the hidden pedestrian (and therefore culling, weather, minimap and
    // mission systems) anchored to the truck.
    var ped = game && game.vehicles && game.vehicles.pedestrian;
    if (ped) {
      if (ped.pos) ped.pos.set(truck.position.x, truck.position.y, truck.position.z);
      ped.heading = truck.yaw;
    }

    var state = truck.getLaunchState();
    if (state.phase !== lastPhase) {
      var prev = lastPhase;
      lastPhase = state.phase;
      if (game && game.showMessage) {
        if (state.phase === 'ARMED') game.showMessage('ERECTOR ARMED — PRESS ENTER TO FIRE', 2.8);
        else if (state.phase === 'DEPLOYING' && prev !== 'DEPLOYING') game.showMessage('STABILIZERS DEPLOYING — ERECTOR RAISING', 2.2);
        else if (state.phase === 'RELOAD' && prev === 'IMPACT') game.showMessage('MISSILE SPENT — PRESS R TO RELOAD', 2.8);
        else if (state.phase === 'IDLE' && prev === 'RELOAD') game.showMessage('RELOADED — TEL READY', 2.0);
      }
    }

    if (radar) radar.update(dt, truck);
    if (audio && !audio.isUnlocked) {
      // Remain silent until a user gesture unlocks WebAudio.
    }
    if (game && game.camera) truck.updateChaseCamera(game.camera, dt);

    ensureHud();
    hudTimer -= dt;
    if (hud && hudTimer <= 0) {
      hudTimer = 0.10;
      var phase = state.phase;
      var readyText = state.ready ? 'READY TO LAUNCH' : (state.reason || 'NOT READY');
      var tg = truck.targetCoords;
      var lines = [
        'PHASE: ' + phase + '   STATUS: ' + readyText,
        'TARGET: ' + Math.round(tg.x) + ' / ' + Math.round(tg.z) + '   RANGE: ' + state.distanceKm.toFixed(2) + ' KM   SPEED: ' + Math.round(Math.abs(truck.speed) * 3.6) + ' KM/H',
        '[F] RADAR  [T] DEPLOY  [ENTER] FIRE  [R] RELOAD / PACK  [Y] ERECTOR  [L] LIGHTS  [G] ELEVATOR  [E] EXIT'
      ];
      setHud('driving', 'MISSILE TEL // 8x8 LAUNCHER', lines.join('\n'));
    }
  }

  /* ---------- keydown hook ---------- */
  function onKeyDown(e, game) {
    if (!built) return false;
    if (e && !e.repeat && audio && !audio.isUnlocked) {
      try { audio.unlock(); } catch (err) {}
    }
    if (!game || !game.started || game.paused) return false;
    if (CC.CutsceneManager && CC.CutsceneManager.isPlaying && CC.CutsceneManager.isPlaying()) return false;
    if (CC.MissionMenu && CC.MissionMenu.isOpen && CC.MissionMenu.isOpen()) return false;
    if (game.mapOpen) return false;
    var k = e && e.key ? String(e.key).toLowerCase() : '';
    if (!k) return false;

    if (driving) {
      if (k === 'e') { if (!e.repeat) exitTruck(game); return true; }
      if (k === 't') { if (!e.repeat) tryDeployLaunch(game); return true; }
      if (k === 'enter') { if (!e.repeat) tryFireMissile(game); return true; }
      if (k === 'f') { if (!e.repeat) toggleRadar(); return true; }
      if (k === 'r') { if (!e.repeat) packOrReload(game); return true; }
      if (k === 'y') { if (!e.repeat) toggleErector(game); return true; }
      if (k === 'l') { if (!e.repeat) toggleLights(game); return true; }
      if (k === 'g') { if (!e.repeat) cycleElevatorFromTruck(game); return true; }
      // Space / Shift are read as driving controls through Game.keys.
      if (k === ' ' || k === 'shift' || k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright' ||
          k === 'w' || k === 'a' || k === 's' || k === 'd') return false;
      // Swallow vehicle-switch / horn / camera / weather / audio hotkeys while
      // seated so the player stays in the TEL.
      if (k === 'escape' || k === 'p' || k === 'h') return false;
      if (/^[0-9]$/.test(k) || ['j', 'i', 'k', 'u', 'c', 'v', 'n', 'b', 'x', 'm'].indexOf(k) >= 0) return true;
      return false;
    }

    if (k === 'e' && !e.repeat && game.activeKey === 'pedestrian') {
      if (enterTruck(game)) return true;
    }
    if (k === 't' && !e.repeat && game.activeKey === 'pedestrian') {
      if (handleFootElevator(game)) return true;
    }
    return false;
  }

  function isSheltered(posOrX, y, z) {
    if (!cityWorld) return false;
    if (posOrX && typeof posOrX === 'object') return !!cityWorld.isUnderground(posOrX);
    return !!cityWorld.isUnderground(posOrX, y, z);
  }

  /* ---------- public reset / debug hooks ---------- */
  function reset() {
    if (driving) {
      driving = false;
      var ped = gameRef && gameRef.vehicles && gameRef.vehicles.pedestrian;
      if (ped && ped.setVisible) ped.setVisible(true);
    }
    if (radar) { radar.close(); radar.setVisible(false); }
    if (audio) { try { audio.updateEngine(0, { speed: 0, throttle: 0, rpmRatio: 0, isRunning: false, isUnderground: false }); } catch (e) {} }
    setHud('', '', '');
  }

  var api = {
    centerTeleportDisabled: true,
    build: build,
    initGameplay: initGameplay,
    update: update,
    updateDriving: updateDriving,
    onKeyDown: onKeyDown,
    enterTruck: enterTruck,
    exitTruck: exitTruck,
    isDriving: function () { return driving; },
    isSheltered: isSheltered,
    isInside: isSheltered,
    reset: reset,
    get city() { return city; },
    get cityWorld() { return cityWorld; },
    get truck() { return truck; },
    get radar() { return radar; },
    get audio() { return audio; },
    get lastImpact() { return lastImpact; },
    get connectors() { return connectors; }
  };

  CC.MissileComplex = api;
})();
