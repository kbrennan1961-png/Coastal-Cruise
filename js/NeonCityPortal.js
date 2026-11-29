/* Neon City portal — places a reachable gate in the empty extension grid and
 * opens the full standalone Neon City game in a same-origin overlay. */
(function () {
  'use strict';
  var CC = window.CC = window.CC || {};

  var PORTAL = { x: 750, z: -1200, radius: 24 };
  var ICON = 'neon-city.html?v=3&autostart=1';
  var SWARM_MS = 5 * 60 * 1000;

  var overlay = null, frame = null, prompt = null, group = null;
  var open = false;
  var savedManualFrame = false;
  var lastPromptCheck = 0;
  var swarmTimer = null;

  function el(id) { return document.getElementById(id); }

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

    overlay = document.createElement('div');
    overlay.id = 'neonOverlay';
    overlay.className = 'neon-overlay hidden';

    var bar = document.createElement('div');
    bar.className = 'neon-bar';
    var title = document.createElement('span');
    title.textContent = 'NEON CITY';
    var close = document.createElement('button');
    close.id = 'neonClose';
    close.type = 'button';
    close.textContent = 'BACK TO COASTAL CRUISE  ✕';
    close.addEventListener('click', closePortal);
    bar.appendChild(title);
    bar.appendChild(close);

    frame = document.createElement('iframe');
    frame.id = 'neonFrame';
    frame.className = 'neon-frame';
    frame.title = 'Neon City';
    frame.setAttribute('allow', 'fullscreen; autoplay; clipboard-write; gamepad; pointer-lock');

    overlay.appendChild(bar);
    overlay.appendChild(frame);

    prompt = document.createElement('div');
    prompt.id = 'neonPortalPrompt';
    prompt.className = 'neon-prompt hidden';
    prompt.innerHTML = 'Press <b>E</b> to enter Neon City';

    document.body.appendChild(overlay);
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
    x.font = 'bold 58px system-ui, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.shadowColor = '#ff4fd8';
    x.shadowBlur = 18;
    x.fillStyle = '#ffffff';
    x.fillText('NEON CITY', c.width / 2, c.height / 2 + 2);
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
    g.position.set(PORTAL.x, y, PORTAL.z);
    g.name = 'NeonCityPortal';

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

  function playerPos() {
    var game = CC.Game;
    if (!game || !game.vehicles) return null;
    var v = game.vehicles[game.activeKey];
    return v && v.pos ? v.pos : null;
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

  // Relaunch Coastal Cruise's existing Shahed drones from the Neon City gate.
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
      CC.Game.showMessage('SHAHED SWARM LAUNCHED FROM NEON CITY', 3.2);
    }
    if (frame && frame.contentWindow) {
      try {
        frame.contentWindow.postMessage({
          type: 'neon-city-notice',
          text: 'SHAHED SWARM LAUNCHED → COASTAL CRUISE'
        }, '*');
      } catch (e) {}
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

  function openPortal() {
    if (open) return;
    ensureUi();
    open = true;
    savedManualFrame = !!(CC.Game && CC.Game.manualFrame);
    if (CC.Game) {
      CC.Game.keys = {};
      CC.Game.manualFrame = true;
    }
    frame.src = ICON;
    overlay.classList.remove('hidden');
    prompt.classList.add('hidden');
    startSwarmSchedule();
    setTimeout(function () { try { el('neonClose').focus(); } catch (e) {} }, 0);
  }

  function closePortal() {
    if (!open) return;
    open = false;
    overlay.classList.add('hidden');
    frame.src = 'about:blank';
    stopSwarmSchedule();
    if (CC.Game) CC.Game.manualFrame = savedManualFrame;
  }

  window.addEventListener('keydown', function (e) {
    if (open) {
      if ((e.key || '').toLowerCase() === 'escape') { e.preventDefault(); closePortal(); }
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
    openPortal();
  }, true);

  window.addEventListener('message', function (e) {
    if (!open || !frame || e.source !== frame.contentWindow) return;
    if (e.data && e.data.type === 'neon-city-escape') closePortal();
  });

  function tickUi() {
    updatePrompt(performance.now());
    requestAnimationFrame(tickUi);
  }

  function init() {
    ensureUi();
    buildPortal();
    requestAnimationFrame(tickUi);
  }

  CC.NeonCityPortal = {
    position: PORTAL,
    open: openPortal,
    close: closePortal,
    isOpen: function () { return open; },
    launchSwarm: launchShahedSwarm,
    swarmIntervalMs: SWARM_MS,
    swarmActive: function () { return !!swarmTimer; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
