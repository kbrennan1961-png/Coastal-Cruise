/* Coastal Cruise portal + bridge infrastructure.
 *
 * Legacy bridge infrastructure disabled; teleporter removed.
 */
(function () {
  'use strict';

  var CC = window.CC = window.CC || {};

  var SWARM_MS = 5 * 60 * 1000;
  var PORTAL = { x: 73, z: -1856, radius: 24 };
  // UFO abduction destination is Neon City Island, not the portal location.
  // Use CC.PortalIsland.ABDUCTION_ZONE if available, otherwise fall back to island coords.
  var ABDUCTION_ZONE = (CC.PortalIsland && CC.PortalIsland.ABDUCTION_ZONE) || { x: 150, z: -3860, radius: 20 };
  var SHAHED_ORIGIN = (CC.PortalIsland && CC.PortalIsland.SHAHED_ORIGIN) || { x: 150, z: -3905 };
  var BRIDGE_NAMESPACE = 'coastal-portal';
  var BRIDGE_VERSION = 1;

  var overlay = null, frame = null, prompt = null, group = null, abductionGroup = null;
  var open = false;
  var savedManualFrame = false;
  var savedPlayer = null;
  var lastPromptCheck = 0;
  var swarmTimer = null;
  var lastAbductionCheck = 0;
  var abductionInside = false;
  var frameReady = false;
  var pendingToFrame = [];
  var listeners = {};
  var messageSeq = 0;
  var abductionCooldown = 0;

  function el(id) { return document.getElementById(id); }

  function clampNumber(v, fallback, min, max) {
    var n = Number(v);
    if (!isFinite(n)) n = fallback;
    if (min != null) n = Math.max(min, n);
    if (max != null) n = Math.min(max, n);
    return n;
  }

  function ensureUi() {
    if (overlay) return;

    var style = document.createElement('style');
    style.textContent = [
      '.neon-overlay{position:fixed;inset:0;z-index:10000;background:#03030a;display:flex;flex-direction:column;}',
      '.neon-overlay.hidden{display:none!important;}',
      '.neon-bar{height:46px;flex:0 0 46px;display:flex;align-items:center;justify-content:space-between;',
      'padding:0 16px;background:linear-gradient(90deg,#120024,#06172b 55%,#00251f);',
      'border-bottom:1px solid #2ce8ff;box-shadow:0 0 24px rgba(44,232,255,.35);color:#e8fbff;',
      'font:700 14px/1 system-ui,sans-serif;letter-spacing:.18em;}',
      '.neon-bar button{cursor:pointer;border:1px solid #ff4fd8;background:rgba(255,79,216,.14);',
      'color:#fff;padding:7px 14px;border-radius:4px;font:700 12px/1 system-ui,sans-serif;letter-spacing:.08em;}',
      '.neon-bar button:hover{background:rgba(255,79,216,.32);}',
      '.neon-frame{flex:1 1 auto;width:100%;border:0;background:#000;}',
      '.neon-prompt{position:fixed;left:50%;bottom:92px;transform:translateX(-50%);z-index:9999;',
      'pointer-events:none;padding:10px 20px;border:1px solid #2ce8ff;border-radius:6px;',
      'background:rgba(3,5,16,.82);box-shadow:0 0 22px rgba(44,232,255,.35);',
      'color:#e9fdff;font:700 15px/1 system-ui,sans-serif;letter-spacing:.08em;white-space:nowrap;}',
      '.neon-prompt b{color:#ff4fd8;}',
      '.neon-prompt.hidden{display:none!important;}'
    ].join('\n');
    document.head.appendChild(style);

    /* Embedded game overlay removed (commented out).
    overlay = document.createElement('div');
    overlay.id = 'portalOverlay';
    overlay.className = 'portal-overlay hidden';

    var bar = document.createElement('div');
    bar.className = 'portal-bar';
    var title = document.createElement('span');
    title.textContent = 'AMUSEMENT PARK';
    var close = document.createElement('button');
    close.id = 'portalClose';
    close.type = 'button';
    close.textContent = 'BACK TO COASTAL CRUISE  ✕';
    close.addEventListener('click', function () { closePortal('button'); });
    bar.appendChild(title);
    bar.appendChild(close);

    frame = document.createElement('iframe');
    frame.id = 'portalFrame';
    frame.className = 'portal-frame';
    frame.title = 'Amusement Park';
    frame.setAttribute('allow', 'fullscreen; autoplay; clipboard-write; gamepad; pointer-lock');

    overlay.appendChild(bar);
    overlay.appendChild(frame);
    */
    // Dummy overlay marker so ensureUi doesn't rerun; embedded game disabled.
    overlay = { classList: { add: function(){}, remove: function(){} }, _disabled: true };

    prompt = document.createElement('div');
    prompt.id = 'portalPrompt';
    prompt.className = 'portal-prompt hidden';
    prompt.innerHTML = 'Press <b>E</b> to teleport to the Amusement Park';

    // document.body.appendChild(overlay); // embedded overlay disabled
    document.body.appendChild(prompt);
  }

  function signTexture() {
    var c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    var x = c.getContext('2d');
    x.fillStyle = '#050014';
    x.fillRect(0, 0, c.width, c.height);
    x.strokeStyle = '#2ce8ff';
    x.lineWidth = 6;
    x.strokeRect(8, 8, c.width - 16, c.height - 16);
    x.font = 'bold 54px system-ui, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.direction = 'rtl';
    x.shadowColor = '#ff4fd8';
    x.shadowBlur = 18;
    x.fillStyle = '#ffffff';
    // Big portal sign: "Amusement Park" in Arabic.
    x.fillText('منطقة الترفيه', c.width / 2, c.height / 2 + 2);
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildPortal() {
    if (group) return;
    if (!CC.Game || !CC.Game.scene || !window.THREE) { setTimeout(buildPortal, 120); return; }

    var scene = CC.Game.scene;
    var y = typeof CC.heightAt === 'function' ? CC.heightAt(PORTAL.x, PORTAL.z) : 0;
    var g = new THREE.Group();
    // Raised three feet off the ground (2 ft + 1 ft).
    g.position.set(PORTAL.x, y + 0.9144, PORTAL.z);
    g.name = 'PortalBridge';

    var dark = new THREE.MeshBasicMaterial({ color: 0x090014, fog: false });
    var cyan = new THREE.MeshBasicMaterial({ color: 0x2ce8ff, fog: false });
    var pink = new THREE.MeshBasicMaterial({ color: 0xff4fd8, fog: false });
    var glow = new THREE.MeshBasicMaterial({
      color: 0x9a5cff, transparent: true, opacity: 0.24,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
    });

    var pad = new THREE.Mesh(new THREE.CylinderGeometry(15, 15, 0.6, 40), dark);
    pad.position.y = 0.3;
    g.add(pad);

    var ring = new THREE.Mesh(new THREE.TorusGeometry(13.6, 0.42, 8, 56), cyan);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.75;
    g.add(ring);

    var ring2 = new THREE.Mesh(new THREE.TorusGeometry(9.2, 0.28, 8, 48), pink);
    ring2.rotation.x = Math.PI / 2;
    ring2.position.y = 0.82;
    g.add(ring2);

    var postGeo = new THREE.BoxGeometry(1.4, 18, 1.4);
    var left = new THREE.Mesh(postGeo, cyan);
    left.position.set(-8.5, 9, 0);
    var right = new THREE.Mesh(postGeo, pink);
    right.position.set(8.5, 9, 0);
    var beam = new THREE.Mesh(new THREE.BoxGeometry(18.4, 1.5, 1.5), cyan);
    beam.position.set(0, 18, 0);
    g.add(left, right, beam);

    var sign = new THREE.Sprite(new THREE.SpriteMaterial({
      map: signTexture(), transparent: true, depthTest: false, fog: false
    }));
    sign.position.set(0, 22, 0);
    sign.scale.set(34, 8.5, 1);
    sign.renderOrder = 20;
    g.add(sign);

    var spire = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 3.4, 68, 10, 1, true), glow);
    spire.position.y = 34;
    g.add(spire);

    var halo = new THREE.Mesh(new THREE.TorusGeometry(6.5, 0.35, 8, 40), pink);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 46;
    g.add(halo);

    scene.add(g);
    group = g;
  }

  function buildAbductionZone() {
    if (abductionGroup) return;
    if (!CC.Game || !CC.Game.scene || !window.THREE) { setTimeout(buildAbductionZone, 120); return; }

    var scene = CC.Game.scene;
    var y = typeof CC.heightAt === 'function' ? CC.heightAt(ABDUCTION_ZONE.x, ABDUCTION_ZONE.z) : 0;
    var g = new THREE.Group();
    g.position.set(ABDUCTION_ZONE.x, y, ABDUCTION_ZONE.z);
    g.name = 'PortalAbductionZone';

    var ringMat = new THREE.MeshBasicMaterial({ color: 0xb46cff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, fog: false });
    var ring = new THREE.Mesh(new THREE.TorusGeometry(ABDUCTION_ZONE.radius, 0.35, 8, 64), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.6;
    g.add(ring);

    var pad = new THREE.Mesh(new THREE.CylinderGeometry(ABDUCTION_ZONE.radius, ABDUCTION_ZONE.radius, 0.35, 48),
      new THREE.MeshBasicMaterial({ color: 0x090014, transparent: true, opacity: 0.45, fog: false }));
    pad.position.y = 0.18;
    g.add(pad);

    var beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, ABDUCTION_ZONE.radius * 0.72, 42, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x9a5cff, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    beam.position.y = 21;
    g.add(beam);

    scene.add(g);
    abductionGroup = g;
  }

  function playerPos() {
    var game = CC.Game;
    if (!game || !game.vehicles) return null;
    var v = game.vehicles[game.activeKey];
    return v && v.pos ? v.pos : null;
  }

  function activeVehicle() {
    var game = CC.Game;
    if (!game || !game.vehicles) return null;
    return game.vehicles[game.activeKey] || null;
  }

  function updatePrompt(now) {
    if (!prompt || now - lastPromptCheck < 140) return;
    lastPromptCheck = now;
    var game = CC.Game;
    var p = playerPos();
    var near = false;
    if (!open && game && game.started && !game.mapOpen && p) {
      near = Math.hypot(p.x - PORTAL.x, p.z - PORTAL.z) <= PORTAL.radius;
    }
    prompt.classList.toggle('hidden', !near);
  }

  // Relaunch Coastal Cruise's existing Shahed drones from the portal gate.
  // They are ordinary ShahedDrone instances, so they keep their normal dive,
  // explosion and shoot-down behaviour after crossing into the town.
  function launchShahedSwarm() {
    var drones = CC.NPCSystem && CC.NPCSystem.drones;
    if (!drones || !drones.length || !window.THREE) return false;

    var targets = [
      { x: 0, z: 0 },
      { x: 110, z: -70 },
      { x: -120, z: -30 },
      { x: 40, z: 130 }
    ];
    var launched = 0;
    for (var i = 0; i < drones.length; i++) {
      var d = drones[i];
      if (!d || typeof d.reset !== 'function') continue;
      d.reset(false);
      var ground = typeof CC.heightAt === 'function' ? CC.heightAt(PORTAL.x, PORTAL.z) : 0;
      d.pos.set(PORTAL.x + (i - (drones.length - 1) / 2) * 9, ground + 30 + i * 3, PORTAL.z);
      d.heading = Math.atan2(-PORTAL.x, -PORTAL.z) + (i - (drones.length - 1) / 2) * 0.18;
      d.cruiseAlt = 30 + i * 2;
      d.speed = 23 + i * 1.5;
      d.waypoint = targets[i % targets.length];
      d.state = 'cruise';
      d.target = null;
      d.crashTimer = 60 + i * 8;
      d.respawnTimer = 0;
      d.disabled = false;
      d.group.visible = true;
      if (typeof d.sync === 'function') d.sync(0, 0);
      launched++;
    }
    if (!launched) return false;

    if (CC.Game && CC.Game.showMessage) {
      CC.Game.showMessage('SHAHED SWARM LAUNCHED FROM AMUSEMENT PARK', 3.2);
    }
    return true;
  }

  function startSwarmSchedule() {
    if (swarmTimer) return;
    swarmTimer = setInterval(launchShahedSwarm, SWARM_MS);
  }

  function stopSwarmSchedule() {
    if (!swarmTimer) return;
    clearInterval(swarmTimer);
    swarmTimer = null;
  }

  function savePlayerState() {
    var game = CC.Game;
    var v = activeVehicle();
    if (!game || !v || !v.pos) { savedPlayer = null; return null; }
    var ground = typeof CC.heightAt === 'function' ? CC.heightAt(v.pos.x, v.pos.z) : 0;
    savedPlayer = {
      key: game.activeKey,
      x: v.pos.x, y: v.pos.y, z: v.pos.z,
      h: v.heading || 0,
      speed: v.speed || 0,
      altitude: v.pos.y - ground,
      wasVisible: v.group ? v.group.visible : true,
      savedManualFrame: !!game.manualFrame
    };
    return savedPlayer;
  }

  function hidePlayer() {
    var v = activeVehicle();
    if (v && v.setVisible) v.setVisible(false);
    if (v) v.speed = 0;
  }

  function restorePlayerState() {
    var s = savedPlayer;
    savedPlayer = null;
    if (!s || !CC.Game || !CC.Game.vehicles) return;
    var v = CC.Game.vehicles[s.key];
    if (!v) return;
    var heading = s.h || 0;
    if (v.isAircraft && typeof v.setPose === 'function') {
      v.setPose(s.x, s.z, heading, 0, s.altitude == null ? null : s.altitude);
    } else if (typeof v.setPose === 'function') {
      v.setPose(s.x, s.z, heading, 0);
    } else if (v.pos) {
      v.pos.set(s.x, s.y, s.z);
      v.heading = heading;
      v.speed = 0;
      if (v.syncMesh) v.syncMesh(0);
    }
    if (v.speed != null) v.speed = 0;
    if (v.setVisible) v.setVisible(s.wasVisible !== false);
  }

  function openPortal(options) {
    options = options || {};
    // Embedded game removed: portal iframe is disabled.
    // Keep no-op API for compatibility.
    return false;
    /*
    ensureUi();

    if (!open) {
      savedManualFrame = !!(CC.Game && CC.Game.manualFrame);
      if (!savedPlayer) savePlayerState();
      if (CC.Game) {
        CC.Game.keys = {};
        CC.Game.manualFrame = true;
      }
      open = true;
      frameReady = false;
      pendingToFrame = [];
      frame.src = ICON;
      overlay.classList.remove('hidden');
      if (prompt) prompt.classList.add('hidden');
      startSwarmSchedule();
      setTimeout(function () { try { el('neonClose').focus(); } catch (e) {} }, 0);
      emit('open', { source: options.source || 'portal' });
    } else {
      if (CC.Game) { CC.Game.keys = {}; CC.Game.manualFrame = true; }
    }

    if (options.hidePlayer) hidePlayer();
    return true;
    */
  }

  function closePortal(reason) {
    if (!open) return false;
    open = false;
    frameReady = false;
    pendingToFrame = [];
    if (overlay) overlay.classList.add('hidden');
    if (frame) frame.src = 'about:blank';
    stopSwarmSchedule();
    if (CC.Game) {
      CC.Game.manualFrame = savedManualFrame;
      CC.Game.keys = {};
    }
    restorePlayerState();
    emit('close', { reason: reason || 'close' });
    return true;
  }

  function makeMessage(source, type, payload) {
    return {
      namespace: BRIDGE_NAMESPACE,
      version: BRIDGE_VERSION,
      source: source,
      type: type,
      id: BRIDGE_NAMESPACE + '-' + (++messageSeq),
      time: Date.now(),
      payload: payload == null ? {} : payload
    };
  }

  function sendToFrame(type, payload) {
    var msg = makeMessage('coastal-cruise', type, payload);
    if (!frame || !open || !frame.contentWindow || !frameReady) {
      pendingToFrame.push(msg);
      return false;
    }
    frame.contentWindow.postMessage(msg, '*');
    return true;
  }

  function flushPendingToFrame() {
    if (!frame || !open || !frame.contentWindow || !frameReady) return;
    var queue = pendingToFrame;
    pendingToFrame = [];
    for (var i = 0; i < queue.length; i++) {
      try { frame.contentWindow.postMessage(queue[i], '*'); } catch (e) { pendingToFrame.push(queue[i]); }
    }
  }

  function on(type, fn) {
    if (!listeners[type]) listeners[type] = [];
    listeners[type].push(fn);
    return fn;
  }

  function off(type, fn) {
    var list = listeners[type];
    if (!list) return;
    var i = list.indexOf(fn);
    if (i >= 0) list.splice(i, 1);
  }

  function emit(type, payload) {
    var list = listeners[type];
    if (!list || !list.length) return;
    var copy = list.slice();
    for (var i = 0; i < copy.length; i++) {
      try { copy[i](payload); } catch (e) { console.warn('Amusement Park bridge listener failed', e); }
    }
  }

  function launchShahed(options) {
    options = options || {};
    if (!CC.NPCSystem || typeof CC.NPCSystem.launchShahed !== 'function') return [];
    var origin = options.origin || options.launchPoint ||
      SHAHED_ORIGIN;
    var args = {};
    for (var k in options) if (Object.prototype.hasOwnProperty.call(options, k)) args[k] = options[k];
    args.origin = origin;
    if (!args.target && !args.destination && !args.waypoint) args.target = options.target || options.destination || null;
    return CC.NPCSystem.launchShahed(args);
  }

  function launchAttackAtAmusementPark(kind, options) {
    options = options || {};
    // Bridge UI disabled; attacks are handled elsewhere.
    return false;
  }

  function spawnTriangleUfo(options) {
    options = options || {};
    if (!CC.UFOSystem || typeof CC.UFOSystem.activate !== 'function') return false;
    var origin = options.origin || options.start ||
      { x: PORTAL.x, z: PORTAL.z };
    return CC.UFOSystem.activate({
      origin: origin,
      source: options.source || 'portal',
      target: options.target || null
    });
  }

  function transferNpc(entity, restorePos) {
    if (!entity) return false;
    // Abductees are delivered to the Neon City Island location instead.
    var dest = ABDUCTION_ZONE || PORTAL;
    var tx = dest.x + (Math.random() - 0.5) * 10;
    var tz = dest.z + (Math.random() - 0.5) * 10;
    var ground = typeof CC.heightAt === 'function' ? CC.heightAt(tx, tz) : 0;
    if (entity.position && typeof entity.position.set === 'function') {
      entity.position.set(tx, ground + 0.5, tz);
    } else if (entity.position) {
      entity.position.x = tx; entity.position.y = ground + 0.5; entity.position.z = tz;
    } else if (entity.pos) {
      entity.pos.x = tx; entity.pos.y = ground + 0.5; entity.pos.z = tz;
    }
    if (entity.group && entity.group.position) entity.group.position.set(tx, ground + 0.5, tz);
    emit('npc-abducted', { source: 'coastal-cruise', id: entity.id || entity.name || 'npc', destination: 'neon-city-island' });
    return true;
    /*
    var p = entity.position || entity.pos || {};
    var restore = restorePos || p;
    var payload = {
      id: entity.id || entity.name || entity.label || entity.role || ('npc-' + messageSeq),
      name: entity.name || entity.label || entity.role || entity.kind || 'NPC',
      kind: entity.kind || entity.role || entity.type || 'npc',
      position: { x: p.x || 0, y: p.y || 0, z: p.z || 0 },
      restore: { x: restore.x || 0, y: restore.y || 0, z: restore.z || 0 },
      source: 'coastal-cruise',
      time: Date.now()
    };
    ensureUi();
    if (!open) openPortal({ hidePlayer: false, source: 'npc-abduction' });
    sendToFrame('npc-abducted', payload);
    emit('npc-abducted', payload);
    return true;
    */
  }

  function isPlayerUnderBeam(ufo, point, radius) {
    if (!CC.PortalBridge || CC.PortalBridge.isOpen()) return false;
    var game = CC.Game;
    if (!game || !game.started || game.mapOpen) return false;
    var p = playerPos();
    if (!p) return false;
    var x = point ? point.x : ufo.pos.x;
    var z = point ? point.z : ufo.pos.z;
    var d = Math.hypot(p.x - x, p.z - z);
    return d <= (radius == null ? 15 : radius);
  }

  function abductPlayer(options) {
    options = options || {};
    // Abductees are moved to the Neon City Island location instead.
    var game = CC.Game;
    var v = activeVehicle();
    if (!game || !v) return false;
    var tx = ABDUCTION_ZONE.x + (Math.random() - 0.5) * 8;
    var tz = ABDUCTION_ZONE.z + (Math.random() - 0.5) * 8;
    var ground = typeof CC.heightAt === 'function' ? CC.heightAt(tx, tz) : 0;
    if (v.isAircraft && typeof v.setPose === 'function') {
      v.setPose(tx, tz, v.heading || 0, 0, Math.max(30, (v.pos && v.pos.y ? v.pos.y - ground : 0)));
    } else {
      if (v.pos) { v.pos.x = tx; v.pos.y = ground + (v.isBoat ? -0.2 : 0.35); v.pos.z = tz; }
      if (typeof v.speed === 'number') v.speed = 0;
      if (v.group && v.group.position) v.group.position.set(v.pos.x, v.pos.y, v.pos.z);
    }
    if (CC.Game && CC.Game.showMessage) CC.Game.showMessage('TRIANGLE UFO — ABDUCTED YOU TO NEON CITY ISLAND', 3.2);
    emit('player-abducted', options);
    return true;
    /*
    if (open) return false;
    if (CC.Game && CC.Game.showMessage) CC.Game.showMessage('TRIANGLE UFO — ABDUCTING YOU TO PORTAL', 3.2);
    openPortal({ hidePlayer: true, source: options.source || 'ufo' });
    sendToFrame('player-abducted', {
      source: options.source || 'ufo',
      ufo: options.ufo == null ? null : options.ufo,
      zone: options.zone || null,
      time: Date.now()
    });
    emit('player-abducted', options);
    return true;
    */
  }

  function checkAbductionZone(now) {
    if (open || now - lastAbductionCheck < 120) return;
    lastAbductionCheck = now;
    var game = CC.Game;
    var p = playerPos();
    if (!game || !game.started || game.mapOpen || !p) { abductionInside = false; return; }
    var inside = Math.hypot(p.x - ABDUCTION_ZONE.x, p.z - ABDUCTION_ZONE.z) <= ABDUCTION_ZONE.radius;
    if (inside && !abductionInside && abductionCooldown <= 0) {
      abductionCooldown = 1200;
      abductPlayer({ source: 'abduction-zone', zone: ABDUCTION_ZONE });
    }
    abductionInside = inside;
  }

  function handleBridgeMessage(e) {
    if (!frame || e.source !== frame.contentWindow) return;
    var d = e.data || {};
    if (d.namespace && d.namespace !== BRIDGE_NAMESPACE) return;
    var payload = d.payload || {};
    var type = d.type || '';

    if (type === 'portal-escape') { closePortal('portal-escape'); return; }
    if (type === 'portal-ready') {
      frameReady = true;
      flushPendingToFrame();
      emit('ready', payload);
      return;
    }
    if (type === 'shahed-launch' || type === 'launch-shahed' || type === 'launchShahed') {
      var created = launchShahed(payload);
      emit('shahed-launch', { payload: payload, created: created });
      return;
    }
    if (type === 'triangle-ufo' || type === 'spawn-triangle-ufo' || type === 'spawnTriangleUfo') {
      var ok = spawnTriangleUfo(payload);
      emit('triangle-ufo', { payload: payload, ok: ok });
      return;
    }
    if (type === 'player-abduct' || type === 'abduct-player') { abductPlayer(payload); return; }
    emit(type, payload || d);
  }

  function teleportToAmusementPark() {
    var game = CC.Game;
    if (!game) return false;
    var z = (CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.amusement) || { x: -260, z: -250, w: 100, h: 110 };
    var tx = (z.x || 0);
    var tz = (z.z || 0) + (z.h ? z.h * 0.35 : 40); // near entrance side
    var v = activeVehicle();
    if (!v) return false;
    var ground = typeof CC.heightAt === 'function' ? CC.heightAt(tx, tz) : 0;
    if (v.isAircraft && typeof v.setPose === 'function') {
      v.setPose(tx, tz, v.heading || 0, 0, Math.max(30, (v.pos && v.pos.y ? v.pos.y - ground : 0)));
    } else {
      if (v.pos) { v.pos.x = tx; v.pos.y = ground + (v.isBoat ? -0.2 : 0.35); v.pos.z = tz; }
      if (typeof v.speed === 'number') v.speed = 0;
      if (v.group && v.group.position) v.group.position.set(v.pos.x, v.pos.y, v.pos.z);
    }
    if (CC.Game && CC.Game.showMessage) CC.Game.showMessage('Teleported to Harbor Amusement Park', 2.5);
    return true;
  }

  window.addEventListener('keydown', function (e) {
    if (open) {
      if ((e.key || '').toLowerCase() === 'escape') { e.preventDefault(); closePortal('escape'); }
      if (e.stopPropagation) e.stopPropagation();
      return;
    }
    var game = CC.Game;
    if (!game || !game.started || game.mapOpen) return;
    var p = playerPos();
    if (!p || Math.hypot(p.x - PORTAL.x, p.z - PORTAL.z) > PORTAL.radius) return;
    if ((e.key || '').toLowerCase() !== 'e') return;
    e.preventDefault();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    else if (e.stopPropagation) e.stopPropagation();
    teleportToAmusementPark();
  }, true);

  // Embedded game removed (iframe bridge disabled).
  // window.addEventListener('message', handleBridgeMessage);

  function tickUi() {
    var now = performance.now();
    updatePrompt(now);
    checkAbductionZone(now);
    if (abductionCooldown > 0) abductionCooldown -= 16;
    requestAnimationFrame(tickUi);
  }

  function init() {
    ensureUi();
    buildPortal();
    buildAbductionZone();
    requestAnimationFrame(tickUi);
  }

  CC.PortalBridge = {
    namespace: BRIDGE_NAMESPACE,
    version: BRIDGE_VERSION,
    portal: PORTAL,
    abductionZone: ABDUCTION_ZONE,
    shahedOrigin: SHAHED_ORIGIN,
    open: openPortal,
    teleportToAmusementPark: teleportToAmusementPark,
    close: closePortal,
    returnToCoastalCruise: closePortal,
    isOpen: function () { return open; },
    send: sendToFrame,
    request: sendToFrame,
    on: on,
    off: off,
    emit: emit,
    launchShahed: launchShahed,
    launchShahedAtCoastalCruise: launchShahed,
    launchMissileAtAmusementPark: function (options) { return launchAttackAtAmusementPark('missile', options); },
    launchDroneAtAmusementPark: function (options) { return launchAttackAtAmusementPark('drone', options); },
    launchAttackAtAmusementPark: launchAttackAtAmusementPark,
    spawnTriangleUfo: spawnTriangleUfo,
    spawnTriangleUFO: spawnTriangleUfo,
    transferNpc: transferNpc,
    isPlayerUnderBeam: isPlayerUnderBeam,
    abductPlayer: abductPlayer,
    playerPos: playerPos
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
