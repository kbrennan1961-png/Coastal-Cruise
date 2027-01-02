/* RadarTargetPickerPSX.js
 * Standalone retro 1998 military CRT tactical radar + target picker overlay.
 * Click or drag on the scope to convert canvas coordinates into world X/Z and
 * call truck.setTargetCoords(x, groundY, z). Toggle expanded mode with M.
 */
(function (global) {
  'use strict';

  var DEFAULT_BOUNDS = { minX: -1500, maxX: 1500, minZ: -1500, maxZ: 1500 };
  var RADAR_RANGES = [500, 1000, 1500, 2000];
  var SAFETY_RANGE = 120;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function num(v, fallback) { var n = Number(v); return isFinite(n) ? n : fallback; }

  function createRadarTargetPickerPSX(options) {
    var opts = options || {};
    if (typeof document === 'undefined') {
      // Headless / non-DOM environment: keep a harmless inert API.
      return {
        open: function () {}, close: function () {}, toggle: function () {},
        isOpen: function () { return false; }, update: function () {},
        setLandmarks: function () {}, dispose: function () {}
      };
    }

    var worldBounds = {
      minX: num(opts.worldBounds && opts.worldBounds.minX, DEFAULT_BOUNDS.minX),
      maxX: num(opts.worldBounds && opts.worldBounds.maxX, DEFAULT_BOUNDS.maxX),
      minZ: num(opts.worldBounds && opts.worldBounds.minZ, DEFAULT_BOUNDS.minZ),
      maxZ: num(opts.worldBounds && opts.worldBounds.maxZ, DEFAULT_BOUNDS.maxZ)
    };
    var landmarks = Array.isArray(opts.landmarks) ? opts.landmarks.slice() : [];
    var truck = opts.truck || null;
    var expanded = false;
    var compact = opts.compact !== false;
    var hidden = opts.startHidden === true;
    var enableKey = opts.enableKey !== false;
    var disposed = false;
    var elapsed = 0;
    var lastTarget = null;
    var dragging = false;
    var lastBeep = -10;
    var ownAudio = null;

    /* ---------- DOM ---------- */
    var styleEl = document.getElementById('missile-radar-style');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'missile-radar-style';
      styleEl.textContent = [
        '#missile-radar-overlay{position:fixed;inset:0;z-index:10060;pointer-events:none;',
        'font-family:"Courier New",Courier,monospace;color:#9dffb0;user-select:none}',
        '#missile-radar-overlay .mrp-backdrop{position:absolute;inset:0;background:rgba(1,8,4,.72);',
        'opacity:0;pointer-events:none;transition:opacity .14s}',
        '#missile-radar-overlay.mrp-expanded .mrp-backdrop{opacity:1;pointer-events:auto}',
        '#missile-radar-overlay .mrp-panel{position:absolute;pointer-events:auto;box-sizing:border-box;',
        'display:flex;flex-direction:column;gap:5px;padding:8px;background:#07140c;',
        'border:2px solid #2e7a43;box-shadow:0 0 0 2px #030a05,0 0 22px rgba(42,255,115,.22),inset 0 0 22px rgba(0,0,0,.65)}',
        '#missile-radar-overlay:not(.mrp-expanded) .mrp-panel{width:236px;right:18px;bottom:18px}',
        '#missile-radar-overlay.mrp-expanded .mrp-panel{width:600px;left:50%;top:50%;transform:translate(-50%,-50%)}',
        '#missile-radar-overlay.mrp-hidden .mrp-panel{display:none}',
        '#missile-radar-overlay .mrp-header{display:flex;justify-content:space-between;align-items:center;',
        'font-size:10px;letter-spacing:1px;color:#ffd27a;border-bottom:1px solid #1f5b33;padding-bottom:3px}',
        '#missile-radar-overlay .mrp-title{color:#7dffc0;font-weight:bold}',
        '#missile-radar-overlay .mrp-scope{position:relative;background:#07140c;border:1px solid #1d5c34;overflow:hidden}',
        '#missile-radar-overlay .mrp-canvas{display:block;width:100%;height:auto;cursor:crosshair;',
        'image-rendering:pixelated;image-rendering:crisp-edges;touch-action:none;background:#07140c}',
        '#missile-radar-overlay .mrp-scan{position:absolute;inset:0;pointer-events:none;',
        'background:repeating-linear-gradient(0deg,rgba(0,0,0,.24) 0px,rgba(0,0,0,.24) 1px,transparent 1px,transparent 3px)}',
        '#missile-radar-overlay .mrp-telemetry{display:grid;grid-template-columns:1fr 1fr;gap:2px 8px;',
        'font-size:11px;line-height:1.25;color:#8ef5ab;letter-spacing:.4px}',
        '#missile-radar-overlay .mrp-telemetry span{color:#fff2b0}',
        '#missile-radar-overlay:not(.mrp-expanded) .mrp-telemetry{font-size:9px}',
        '#missile-radar-overlay .mrp-status{grid-column:1 / span 2;color:#ffbe6b;font-size:10px;',
        'border-top:1px solid #1a4a2a;padding-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      ].join('');
      (document.head || document.documentElement).appendChild(styleEl);
    }

    var root = document.createElement('div');
    root.id = 'missile-radar-overlay';
    root.innerHTML =
      '<div class="mrp-backdrop"></div>' +
      '<div class="mrp-panel">' +
        '<div class="mrp-header">' +
          '<span class="mrp-title">TACTICAL RADAR // TGT DESIGNATION</span>' +
          '<span class="mrp-hint">[M]</span>' +
        '</div>' +
        '<div class="mrp-scope">' +
          '<canvas class="mrp-canvas" width="220" height="220"></canvas>' +
          '<div class="mrp-scan"></div>' +
        '</div>' +
        '<div class="mrp-telemetry">' +
          '<div>TGT GRID <span data-mrp="grid">---- / ----</span></div>' +
          '<div>RANGE <span data-mrp="range">--.-- KM</span></div>' +
          '<div>BEARING <span data-mrp="bearing">--- DEG</span></div>' +
          '<div>EST FLIGHT <span data-mrp="eta">--.- S</span></div>' +
          '<div class="mrp-status" data-mrp="status">SYSTEM READY</div>' +
        '</div>' +
      '</div>';
    (opts.container || document.body).appendChild(root);
    var backdrop = root.querySelector('.mrp-backdrop');
    var panel = root.querySelector('.mrp-panel');
    var canvas = root.querySelector('.mrp-canvas');
    var ctx2d = canvas.getContext('2d');
    var telemetry = {
      grid: root.querySelector('[data-mrp="grid"]'),
      range: root.querySelector('[data-mrp="range"]'),
      bearing: root.querySelector('[data-mrp="bearing"]'),
      eta: root.querySelector('[data-mrp="eta"]'),
      status: root.querySelector('[data-mrp="status"]')
    };

    function refreshLayout() {
      root.classList.toggle('mrp-expanded', expanded);
      root.classList.toggle('mrp-hidden', !expanded && (!compact || hidden));
      var size = expanded ? 560 : 220;
      if (canvas.width !== size) { canvas.width = size; canvas.height = size; }
      if (ctx2d) ctx2d.imageSmoothingEnabled = false;
    }

    /* ---------- audio lock beep ---------- */
    function playLockSound() {
      if (opts.audio && typeof opts.audio.playTargetLock === 'function') {
        try { opts.audio.playTargetLock(); return; } catch (err) {}
      }
      try {
        var AC = global.AudioContext || global.webkitAudioContext;
        if (!AC) return;
        if (!ownAudio) ownAudio = new AC();
        if (ownAudio.state === 'suspended' && ownAudio.resume) ownAudio.resume();
        var t = ownAudio.currentTime;
        var osc = ownAudio.createOscillator();
        var gain = ownAudio.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(1320, t);
        osc.frequency.setValueAtTime(1760, t + 0.035);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.045, t + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
        osc.connect(gain);
        gain.connect(ownAudio.destination);
        osc.start(t);
        osc.stop(t + 0.1);
      } catch (err) {}
    }

    /* ---------- click / drag world mapping ---------- */
    function sampleTerrain(x, z) {
      if (typeof opts.getTerrainHeight === 'function') {
        try {
          var h = opts.getTerrainHeight(x, z);
          if (isFinite(Number(h))) return Number(h);
        } catch (err) {}
      }
      return 0;
    }

    function setTargetFromPointer(ev, allowBeep) {
      if (!truck) truck = opts.truck || null;
      var rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var u = clamp((ev.clientX - rect.left) / rect.width, 0, 1);
      var v = clamp((ev.clientY - rect.top) / rect.height, 0, 1);
      var wx = worldBounds.minX + u * (worldBounds.maxX - worldBounds.minX);
      var wz = worldBounds.minZ + v * (worldBounds.maxZ - worldBounds.minZ);
      var wy = sampleTerrain(wx, wz);
      lastTarget = { x: wx, y: wy, z: wz };
      if (truck && typeof truck.setTargetCoords === 'function') {
        truck.setTargetCoords(wx, wy, wz);
      }
      if (allowBeep || elapsed - lastBeep > 0.15) {
        lastBeep = elapsed;
        playLockSound();
      }
      if (typeof opts.onTargetLock === 'function') {
        try { opts.onTargetLock(wx, wy, wz); } catch (err) {}
      }
      draw();
    }

    function onPointerDown(ev) {
      dragging = true;
      try { canvas.setPointerCapture(ev.pointerId); } catch (err) {}
      setTargetFromPointer(ev, true);
      ev.preventDefault();
    }
    function onPointerMove(ev) {
      if (!dragging) return;
      setTargetFromPointer(ev, false);
      ev.preventDefault();
    }
    function onPointerUp(ev) {
      dragging = false;
      try { canvas.releasePointerCapture(ev.pointerId); } catch (err) {}
    }
    function onKeyDown(ev) {
      if (disposed) return;
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      var target = ev.target;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (ev.key === 'm' || ev.key === 'M') {
        toggle();
        ev.preventDefault();
        ev.stopPropagation();
      }
    }
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('lostpointercapture', onPointerUp);
    if (enableKey) global.addEventListener('keydown', onKeyDown, true);

    /* ---------- state helpers ---------- */
    function getLaunchState() {
      if (truck && typeof truck.getLaunchState === 'function') {
        try { return truck.getLaunchState() || {}; } catch (err) {}
      }
      return {};
    }
    function getTruckPos() {
      if (truck && truck.position && isFinite(truck.position.x) && isFinite(truck.position.z)) {
        return { x: truck.position.x, y: truck.position.y || 0, z: truck.position.z };
      }
      return { x: 0, y: 0, z: 0 };
    }
    function getTruckYaw() {
      if (!truck) return 0;
      if (isFinite(Number(truck.yaw))) return Number(truck.yaw);
      if (isFinite(Number(truck.heading))) return Number(truck.heading);
      if (truck.group && truck.group.rotation) return truck.group.rotation.y || 0;
      return 0;
    }
    function getTargetCoords() {
      var st = getLaunchState();
      var tc = (truck && truck.targetCoords) || st.targetCoords || lastTarget;
      if (tc && isFinite(tc.x) && isFinite(tc.z)) return { x: tc.x, y: tc.y || 0, z: tc.z };
      return { x: 450, y: 0, z: -600 };
    }
    function estimateFlightSeconds(rangeMeters) {
      // Matches MissileTruckPSX's boost (2.5s ignition + vertical boost) and arc.
      var arc = clamp(4.5 + rangeMeters / 180, 6, 16);
      return 2.5 + arc;
    }

    function mapX(x, size) {
      return (x - worldBounds.minX) / (worldBounds.maxX - worldBounds.minX) * size;
    }
    function mapY(z, size) {
      return (z - worldBounds.minZ) / (worldBounds.maxZ - worldBounds.minZ) * size;
    }
    function rangeScale(size) {
      return ((size / (worldBounds.maxX - worldBounds.minX)) + (size / (worldBounds.maxZ - worldBounds.minZ))) * 0.5;
    }

    /* ---------- canvas drawing ---------- */
    function draw() {
      if (!ctx2d || disposed) return;
      var S = canvas.width;
      var g = ctx2d;
      var st = getLaunchState();
      var tp = getTruckPos();
      var tg = getTargetCoords();
      var yaw = getTruckYaw();
      var scale = rangeScale(S);
      var cx = S * 0.5, cy = S * 0.5;
      var compactMode = !expanded;

      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      g.clearRect(0, 0, S, S);
      g.fillStyle = '#07140c';
      g.fillRect(0, 0, S, S);

      // CRT phosphor vignette / radial glow.
      var grad = g.createRadialGradient(cx, cy, S * 0.05, cx, cy, S * 0.72);
      grad.addColorStop(0, 'rgba(30,128,66,0.20)');
      grad.addColorStop(0.6, 'rgba(12,55,29,0.10)');
      grad.addColorStop(1, 'rgba(0,0,0,0.55)');
      g.fillStyle = grad;
      g.fillRect(0, 0, S, S);

      // Grid.
      var gridStep = 300;
      g.strokeStyle = 'rgba(64,190,105,0.18)';
      g.lineWidth = 1;
      g.beginPath();
      for (var gx = Math.ceil(worldBounds.minX / gridStep) * gridStep; gx <= worldBounds.maxX; gx += gridStep) {
        var px = mapX(gx, S);
        g.moveTo(px, 0); g.lineTo(px, S);
      }
      for (var gz = Math.ceil(worldBounds.minZ / gridStep) * gridStep; gz <= worldBounds.maxZ; gz += gridStep) {
        var py = mapY(gz, S);
        g.moveTo(0, py); g.lineTo(S, py);
      }
      g.stroke();

      // Concentric range rings + range labels.
      g.save();
      g.beginPath();
      g.rect(1, 1, S - 2, S - 2);
      g.clip();
      for (var ri = 0; ri < RADAR_RANGES.length; ri++) {
        var rr = RADAR_RANGES[ri] * scale;
        g.strokeStyle = ri % 2 === 0 ? 'rgba(95,255,150,0.34)' : 'rgba(95,255,150,0.22)';
        g.lineWidth = 1;
        g.setLineDash(ri === 3 ? [4, 4] : []);
        g.beginPath();
        g.arc(cx, cy, rr, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);
        if (expanded || ri < 2) {
          g.fillStyle = 'rgba(137,255,176,0.62)';
          g.font = (expanded ? 11 : 8) + 'px "Courier New",monospace';
          g.fillText(RADAR_RANGES[ri] + 'm', cx + rr * 0.707 + 2, cy - rr * 0.707 - 2);
        }
      }

      // Degree ticks around the scope + cardinal labels.
      g.strokeStyle = 'rgba(140,255,180,0.42)';
      for (var deg = 0; deg < 360; deg += 10) {
        var a = (deg - 90) * Math.PI / 180;
        var major = deg % 90 === 0;
        var r0 = S * 0.5 - (major ? 8 : (deg % 30 === 0 ? 5 : 3));
        var r1 = S * 0.5 - 1;
        g.lineWidth = major ? 1.6 : 1;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        g.stroke();
      }
      g.fillStyle = 'rgba(170,255,195,0.65)';
      g.font = 'bold ' + (expanded ? 11 : 8) + 'px "Courier New",monospace';
      g.textAlign = 'center';
      g.fillText('N', cx, 12);
      g.fillText('S', cx, S - 4);
      g.fillText('E', S - 6, cy + 3);
      g.fillText('W', 7, cy + 3);
      g.textAlign = 'left';

      // Radar sweep line and trail wedge from map centre.
      var sweep = elapsed * 1.9;
      var sweepLen = S * 0.72;
      for (var k = 0; k < 10; k++) {
        var ka = sweep - k * 0.055;
        g.strokeStyle = 'rgba(95,255,150,' + (0.20 * (1 - k / 10)).toFixed(3) + ')';
        g.lineWidth = k === 0 ? 1.6 : 1;
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(ka) * sweepLen, cy + Math.sin(ka) * sweepLen);
        g.stroke();
      }

      // Landmark icons / labels.
      for (var li = 0; li < landmarks.length; li++) {
        var lm = landmarks[li];
        if (!lm || !isFinite(lm.x) || !isFinite(lm.z)) continue;
        if (lm.x < worldBounds.minX || lm.x > worldBounds.maxX || lm.z < worldBounds.minZ || lm.z > worldBounds.maxZ) continue;
        var lx = mapX(lm.x, S), ly = mapY(lm.z, S);
        var type = String(lm.type || '').toLowerCase();
        var col = '#8effb5';
        if (/missile|military|base|bunker/.test(type)) col = '#5cff9a';
        else if (/white|house|cartel/.test(type)) col = '#8fd7ff';
        else if (/port|harbor|dock/.test(type)) col = '#ffd27a';
        else if (/amuse|park|fun/.test(type)) col = '#ff8fd0';
        g.fillStyle = col;
        g.strokeStyle = col;
        g.lineWidth = 1;
        if (/amuse|park/.test(type)) {
          g.beginPath(); g.arc(lx, ly, expanded ? 4 : 2.5, 0, Math.PI * 2); g.fill();
        } else if (/white|house/.test(type)) {
          g.beginPath(); g.moveTo(lx, ly - 4); g.lineTo(lx + 4, ly); g.lineTo(lx, ly + 4); g.lineTo(lx - 4, ly); g.closePath(); g.fill();
        } else {
          g.fillRect(lx - 3, ly - 3, 6, 6);
          g.strokeRect(lx - 5, ly - 5, 10, 10);
        }
        if (expanded && lm.name) {
          g.font = '9px "Courier New",monospace';
          g.fillStyle = col;
          g.fillText(String(lm.name).slice(0, 18), lx + 7, ly + 3);
        }
      }

      // Safety circle around truck (120m minimum firing range).
      var tpx = mapX(tp.x, S), tpy = mapY(tp.z, S);
      g.strokeStyle = 'rgba(255,126,72,0.72)';
      g.lineWidth = 1;
      g.setLineDash([3, 3]);
      g.beginPath();
      g.arc(tpx, tpy, Math.max(2, SAFETY_RANGE * scale), 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);

      // Dashed trajectory from truck to target.
      var tgx = mapX(tg.x, S), tgy = mapY(tg.z, S);
      g.strokeStyle = 'rgba(255,207,92,0.55)';
      g.lineWidth = 1;
      g.setLineDash([5, 4]);
      g.beginPath();
      g.moveTo(tpx, tpy);
      g.lineTo(tgx, tgy);
      g.stroke();
      g.setLineDash([]);

      // Target crosshair reticle + pulse.
      var pulse = 0.5 + 0.5 * Math.sin(elapsed * 5.2);
      var retR = (expanded ? 12 : 7) + pulse * 3;
      g.strokeStyle = '#ff5442';
      g.lineWidth = 1.5;
      g.beginPath(); g.arc(tgx, tgy, retR, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(tgx, tgy, retR * 0.45, 0, Math.PI * 2); g.stroke();
      g.beginPath();
      g.moveTo(tgx - retR - 4, tgy); g.lineTo(tgx - retR + 2, tgy);
      g.moveTo(tgx + retR - 2, tgy); g.lineTo(tgx + retR + 4, tgy);
      g.moveTo(tgx, tgy - retR - 4); g.lineTo(tgx, tgy - retR + 2);
      g.moveTo(tgx, tgy + retR - 2); g.lineTo(tgx, tgy + retR + 4);
      g.stroke();
      g.strokeStyle = 'rgba(255,196,92,' + (0.35 + 0.4 * pulse).toFixed(3) + ')';
      g.beginPath(); g.arc(tgx, tgy, retR + 5 + pulse * 2, 0, Math.PI * 2); g.stroke();

      // Truck marker: bright cyan/green triangle showing heading.
      var fx = Math.sin(yaw), fz = Math.cos(yaw);
      var sx = Math.cos(yaw), sz = -Math.sin(yaw);
      var mr = expanded ? 10 : 6.5;
      g.fillStyle = '#72fff0';
      g.strokeStyle = '#0a3d35';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(tpx + fx * mr, tpy + fz * mr);
      g.lineTo(tpx - fx * mr * 0.72 + sx * mr * 0.62, tpy - fz * mr * 0.72 + sz * mr * 0.62);
      g.lineTo(tpx - fx * mr * 0.38, tpy - fz * mr * 0.38);
      g.lineTo(tpx - fx * mr * 0.72 - sx * mr * 0.62, tpy - fz * mr * 0.72 - sz * mr * 0.62);
      g.closePath();
      g.fill();
      g.stroke();

      // Live missile flight dot while in flight.
      var progress = num(st.flightProgress, 0);
      var phase = String(st.phase || 'IDLE');
      var inFlight = phase === 'IGNITION' || phase === 'BOOST' || phase === 'BALLISTIC_ARC' || phase === 'IMPACT' || progress > 0;
      if (inFlight && progress > 0 && progress < 1) {
        var mx, my;
        var mp = truck && (truck.missilePosition || (truck.getMissileFlightPosition && truck.getMissileFlightPosition()));
        if (mp && isFinite(mp.x) && isFinite(mp.z)) {
          mx = mapX(mp.x, S); my = mapY(mp.z, S);
        } else {
          mx = tpx + (tgx - tpx) * progress;
          my = tpy + (tgy - tpy) * progress;
        }
        g.fillStyle = '#fff7b0';
        g.beginPath(); g.arc(mx, my, expanded ? 4 : 2.5, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(255,190,75,0.8)';
        g.beginPath(); g.arc(mx, my, (expanded ? 8 : 5) + pulse * 2, 0, Math.PI * 2); g.stroke();
      }
      if (phase === 'IMPACT') {
        g.strokeStyle = 'rgba(255,120,60,0.85)';
        g.lineWidth = 2;
        g.beginPath(); g.arc(tgx, tgy, (expanded ? 22 : 12) + pulse * 8, 0, Math.PI * 2); g.stroke();
      }
      g.restore();

      // Scope frame.
      g.strokeStyle = 'rgba(88,220,130,0.45)';
      g.lineWidth = 1;
      g.strokeRect(0.5, 0.5, S - 1, S - 1);

      // Telemetry DOM readout.
      var dx = tg.x - tp.x, dz = tg.z - tp.z;
      var range = Math.hypot(dx, dz);
      var bearing = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360;
      if (telemetry.grid) telemetry.grid.textContent = Math.round(tg.x) + ' / ' + Math.round(tg.z);
      if (telemetry.range) telemetry.range.textContent = (range / 1000).toFixed(2) + ' KM';
      if (telemetry.bearing) telemetry.bearing.textContent = String(Math.round(bearing)).padStart(3, '0') + ' DEG';
      if (telemetry.eta) telemetry.eta.textContent = estimateFlightSeconds(range).toFixed(1) + ' S';
      if (telemetry.status) {
        var statusText = 'STATUS: ' + phase;
        if (st.ready === false && st.reason) statusText += ' // ' + st.reason;
        else if (st.ready === true) statusText += ' // READY TO FIRE';
        if (range < SAFETY_RANGE) statusText = 'NO-FIRE: TARGET INSIDE 120M SAFETY RING';
        telemetry.status.textContent = statusText;
      }
    }

    /* ---------- public API ---------- */
    function open() {
      expanded = true;
      hidden = false;
      refreshLayout();
      draw();
    }
    function close() {
      expanded = false;
      if (!compact) hidden = true;
      refreshLayout();
      draw();
    }
    function toggle() {
      if (expanded) close(); else open();
    }
    function isOpen() { return expanded; }
    function update(dt, nextTruck) {
      if (disposed) return;
      elapsed += Math.max(0, Number(dt) || 0);
      if (nextTruck) truck = nextTruck;
      draw();
    }
    function setLandmarks(list) {
      landmarks = Array.isArray(list) ? list.slice() : [];
      draw();
    }
    function setVisible(show) {
      hidden = !show;
      if (!show) expanded = false;
      refreshLayout();
      draw();
    }
    function dispose() {
      if (disposed) return;
      disposed = true;
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('lostpointercapture', onPointerUp);
      if (enableKey) global.removeEventListener('keydown', onKeyDown, true);
      if (root && root.parentNode) root.parentNode.removeChild(root);
      if (ownAudio && ownAudio.close) {
        try { ownAudio.close(); } catch (err) {}
      }
      ownAudio = null;
    }

    refreshLayout();
    draw();

    return {
      root: root,
      canvas: canvas,
      open: open,
      close: close,
      toggle: toggle,
      isOpen: isOpen,
      update: update,
      setLandmarks: setLandmarks,
      setVisible: setVisible,
      dispose: dispose,
      setExpanded: function (v) { if (v) open(); else close(); }
    };
  }

  global.createRadarTargetPickerPSX = createRadarTargetPickerPSX;
  if (typeof module !== 'undefined' && module.exports) module.exports = { createRadarTargetPickerPSX: createRadarTargetPickerPSX };
})(typeof window !== 'undefined' ? window : globalThis);

const createRadarTargetPickerPSX = (typeof globalThis !== 'undefined' ? globalThis : window).createRadarTargetPickerPSX;
export { createRadarTargetPickerPSX };
export default createRadarTargetPickerPSX;
