/* Coastal Cruise - Mission FPV Kamikaze Drone controller.
 *
 * A self-contained quadcopter with:
 *   - Mode 2 controls (keyboard + standard gamepad raw polling)
 *   - first-person FPV camera and DOM/canvas OSD
 *   - per-frame line-of-sight ray tests against terrain and large structures
 *   - signal degradation, analog noise/scanline static and auto-RTH
 *   - continuous swept raycast collision against target colliders, terrain,
 *     water and world structures (no discrete-point tunneling)
 *   - fiery detonation with debris/smoke and smooth camera return to the pilot
 *
 * Owned by CC.MissionManager, which passes target colliders and callbacks.
 * Everything created here (drone mesh + overlay DOM) is removed in dispose().
 */
(function () {
  'use strict';

  const CC = window.CC = window.CC || {};

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function damp(a, b, lambda, dt) { return b + (a - b) * Math.exp(-lambda * dt); }
  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }
  function smooth01(t) { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function rawPads() {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return [];
    try {
      return Array.prototype.slice.call(navigator.getGamepads()).filter(function (pad) {
        if (!pad || pad.connected === false) return false;
        return !!((pad.buttons && pad.buttons.length) || (pad.axes && pad.axes.length));
      });
    } catch (err) { return []; }
  }
  function padAxis(v, dead) {
    const d = dead == null ? 0.12 : dead;
    if (v == null || Math.abs(v) < d) return 0;
    return clamp((v - Math.sign(v) * d) / (1 - d), -1, 1);
  }
  function padBtn(pad, i) {
    return !!(pad && pad.buttons && pad.buttons[i] && pad.buttons[i].pressed);
  }
  function padVal(pad, i) {
    if (!pad || !pad.buttons || !pad.buttons[i]) return 0;
    const b = pad.buttons[i];
    return typeof b.value === 'number' ? b.value : (b.pressed ? 1 : 0);
  }

  // Segment vs axis-aligned box with radius padding. Returns entry t in [0,1]
  // or null when there is no intersection.
  function segmentAabb(p0, p1, box, pad) {
    const r = pad || 0;
    let tmin = 0, tmax = 1;
    const p = [p0.x, p0.y, p0.z];
    const q = [p1.x, p1.y, p1.z];
    const mn = [box.minX - r, box.minY - r, box.minZ - r];
    const mx = [box.maxX + r, box.maxY + r, box.maxZ + r];
    for (let a = 0; a < 3; a++) {
      const d = q[a] - p[a];
      if (Math.abs(d) < 1e-9) {
        if (p[a] < mn[a] || p[a] > mx[a]) return null;
      } else {
        let t1 = (mn[a] - p[a]) / d;
        let t2 = (mx[a] - p[a]) / d;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        if (t1 > tmin) tmin = t1;
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) return null;
      }
    }
    return tmin;
  }

  class FPVDroneController {
    constructor(scene, opts) {
      opts = opts || {};
      this.scene = scene || (CC.Game && CC.Game.scene);
      this.opts = opts;
      this.targets = opts.targets || [];
      this.launch = new THREE.Vector3(
        opts.launch && opts.launch.x || 0,
        opts.launch && opts.launch.y || 2.2,
        opts.launch && opts.launch.z || 0
      );
      this.rthPoint = new THREE.Vector3(this.launch.x, this.launch.y + (opts.rthAltitude || 28), this.launch.z);
      this.maxRange = opts.maxRange || 620;
      this.rthAltitude = opts.rthAltitude || 28;
      this.maxSpeed = opts.maxSpeed || 34;
      this.climbSpeed = opts.climbSpeed || 13;
      this.turnRate = opts.turnRate || 2.75;
      this.radius = 0.55;
      this.hoverCeiling = opts.ceiling || 260;

      this.pos = new THREE.Vector3(this.launch.x, this.launch.y + 0.35, this.launch.z);
      this.prevPos = this.pos.clone();
      this.velocity = new THREE.Vector3();
      this.heading = Number.isFinite(opts.heading) ? opts.heading : 0;
      this.vy = 0;
      this.pitch = 0;
      this.roll = 0;
      this.pitchSmoothed = 0;
      this.rollSmoothed = 0;
      this.yawSmoothed = 0;
      this.inputs = { throttle: 0, yaw: 0, pitch: 0, roll: 0 };

      this.state = 'piloting'; // piloting | rth | returning | done
      this.rthReason = '';
      this.signal = 1;
      this.los = true;
      this.distance = this.pos.distanceTo(this.launch);
      this.blockedTime = 0;
      this.time = 0;
      this.flightTime = 0;
      this.batteryVoltage = 25.2;
      this.grace = 0.28;
      this.disposed = false;
      this.returnTime = 0;
      this.returnDuration = 1.15;
      this.returnStartPos = new THREE.Vector3();
      this.returnStartQuat = new THREE.Quaternion();
      this.returnStartFov = 66;
      this._returnedCalled = false;
      this._prevSpace = !!(CC.Game && CC.Game.keys && CC.Game.keys[' ']);
      this._prevRT = false;
      this._noiseFrame = 0;
      this._domCache = {};
      this.hudInfo = {};
      this.camera = CC.Game && CC.Game.camera || null;

      this.group = this.buildMesh();
      if (this.scene) this.scene.add(this.group);
      this.group.position.copy(this.pos);
      this.group.rotation.y = this.heading;
      // First-person goggles: the airframe itself does not block the lens.
      this.group.visible = false;

      this.createOverlay();
      if (document.body) document.body.classList.add('missionFpvActive');
    }

    /* ------------------------------------------------------------ */
    /* Drone mesh (unique geometries/materials, fully disposable)   */
    /* ------------------------------------------------------------ */
    buildMesh() {
      if (CC.BuildStrikeDroneModel) {
        const supplied = CC.BuildStrikeDroneModel();
        if (supplied) {
          supplied.name = 'MissionFPVStrikeDrone';
          this.rotors = [];
          this.sharedAssetMesh = true;
          return supplied;
        }
      }
      const g = new THREE.Group();
      g.name = 'MissionFPVQuad';
      const bodyMat = new THREE.MeshLambertMaterial({ color: 0x272d34, flatShading: true });
      const accentMat = new THREE.MeshLambertMaterial({ color: 0xff6b2d, flatShading: true });
      const darkMat = new THREE.MeshLambertMaterial({ color: 0x14181c, flatShading: true });
      const metalMat = new THREE.MeshLambertMaterial({ color: 0x9aa4ab, flatShading: true });
      const lensMat = new THREE.MeshBasicMaterial({ color: 0x10202a });
      const ledFrontMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const ledRedMat = new THREE.MeshBasicMaterial({ color: 0xff3344 });
      const ledGreenMat = new THREE.MeshBasicMaterial({ color: 0x39ff88 });
      const box = (w, h, d, mat, x, y, z) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x || 0, y || 0, z || 0);
        g.add(m);
        return m;
      };
      box(0.72, 0.18, 1.02, bodyMat, 0, 0, 0);
      box(0.62, 0.08, 0.86, accentMat, 0, 0.11, 0.02);
      box(0.34, 0.22, 0.42, darkMat, 0, 0.06, 0.38);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10), lensMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, 0.08, 0.61);
      g.add(lens);
      box(0.46, 0.13, 0.32, darkMat, 0, -0.01, -0.38);
      // Antennas.
      box(0.035, 0.52, 0.035, metalMat, -0.23, 0.22, -0.45);
      box(0.035, 0.42, 0.035, metalMat, 0.23, 0.18, -0.45);
      box(0.14, 0.09, 0.14, accentMat, -0.23, 0.49, -0.45);
      box(0.14, 0.09, 0.14, accentMat, 0.23, 0.40, -0.45);
      // Arms + motors + rotors.
      this.rotors = [];
      const armLen = 1.36;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach((s, i) => {
        const sx = s[0], sz = s[1];
        const arm = box(0.11, 0.09, armLen, accentMat, sx * 0.5, 0, sz * 0.5);
        arm.rotation.y = Math.atan2(sx, sz);
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.2, 8), darkMat);
        pod.position.set(sx * 0.96, 0.06, sz * 0.96);
        g.add(pod);
        const rotor = new THREE.Group();
        rotor.position.set(sx * 0.96, 0.17, sz * 0.96);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.03, 0.075), darkMat);
        const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.03, 0.94), darkMat);
        rotor.add(blade, blade2);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.09, 6), metalMat);
        rotor.add(hub);
        g.add(rotor);
        this.rotors.push(rotor);
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.12), sz > 0 ? ledFrontMat : (i === 0 ? ledRedMat : ledGreenMat));
        led.position.set(sx * 0.96, 0.0, sz * 1.13);
        g.add(led);
      });
      g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      return g;
    }

    /* ------------------------------------------------------------ */
    /* OSD + static overlay DOM                                      */
    /* ------------------------------------------------------------ */
    createOverlay() {
      const root = document.createElement('div');
      root.id = 'missionFpvOverlay';
      root.className = 'missionFpvOverlay';
      root.innerHTML =
        '<canvas class="mfStatic" width="640" height="360"></canvas>' +
        '<div class="mfScan"></div>' +
        '<canvas class="mfOsd" width="1280" height="720"></canvas>' +
        '<div class="mfTop">' +
          '<span id="mfArm" class="mfArm">ARMED</span>' +
          '<span id="mfTitle" class="mfTitle">FPV STRIKE</span>' +
          '<span id="mfTimer" class="mfTimer">1:30</span>' +
        '</div>' +
        '<div class="mfLeft">' +
          '<div class="mfStat"><span>BATT</span><b id="mfVolt">25.2V</b></div>' +
          '<div class="mfStat"><span>RSSI</span><b id="mfRssi">100%</b><i id="mfBars" class="mfBars"><em></em><em></em><em></em><em></em><em></em></i></div>' +
          '<div class="mfStat"><span>LAUNCH</span><b id="mfDist">0m</b></div>' +
          '<div class="mfStat"><span>DRONES</span><b id="mfDrones">0</b></div>' +
          '<div class="mfStat"><span>TARGETS</span><b id="mfTargets">0/2</b></div>' +
        '</div>' +
        '<div id="mfLost" class="mfLost" role="alert">SIGNAL LOST - RTH ENGAGED</div>' +
        '<div id="mfSub" class="mfSub"></div>' +
        '<div class="mfBottom">' +
          '<span>W/S THROTTLE</span><span>A/D YAW</span><span>ARROWS PITCH / ROLL</span>' +
          '<span class="mfWarn">SPACE / RT DETONATE</span>' +
        '</div>';
      document.body.appendChild(root);
      this.overlay = root;
      this.el = {
        root: root,
        staticCanvas: root.querySelector('.mfStatic'),
        osdCanvas: root.querySelector('.mfOsd'),
        arm: root.querySelector('#mfArm'),
        title: root.querySelector('#mfTitle'),
        timer: root.querySelector('#mfTimer'),
        volt: root.querySelector('#mfVolt'),
        rssi: root.querySelector('#mfRssi'),
        bars: root.querySelector('#mfBars'),
        dist: root.querySelector('#mfDist'),
        drones: root.querySelector('#mfDrones'),
        targets: root.querySelector('#mfTargets'),
        lost: root.querySelector('#mfLost'),
        sub: root.querySelector('#mfSub')
      };
      this.staticCtx = this.el.staticCanvas.getContext('2d');
      this.osdCtx = this.el.osdCanvas.getContext('2d');
      this.noiseCanvas = document.createElement('canvas');
      this.noiseCanvas.width = 160;
      this.noiseCanvas.height = 90;
      this.noiseCtx = this.noiseCanvas.getContext('2d');
      this.noiseImage = this.noiseCtx.createImageData(160, 90);
      for (let i = 0; i < this.noiseImage.data.length; i += 4) {
        this.noiseImage.data[i] = 255;
        this.noiseImage.data[i + 1] = 255;
        this.noiseImage.data[i + 2] = 255;
        this.noiseImage.data[i + 3] = 255;
      }
    }

    setHudInfo(info) {
      if (!info) return;
      this.hudInfo = info;
      if (info.targets) this.targets = info.targets;
    }

    setText(el, value) {
      if (!el) return;
      if (el.textContent !== value) el.textContent = value;
    }

    /* ------------------------------------------------------------ */
    /* Input                                                         */
    /* ------------------------------------------------------------ */
    readRawInput(dt) {
      const k = (CC.Game && CC.Game.keys) || {};
      const keyboard = {
        throttle: (k['w'] || k['shift'] ? 1 : 0) - (k['s'] ? 1 : 0),
        yaw: (k['d'] ? 1 : 0) - (k['a'] ? 1 : 0),
        pitch: (k['arrowup'] ? 1 : 0) - (k['arrowdown'] ? 1 : 0),
        roll: (k['arrowright'] ? 1 : 0) - (k['arrowleft'] ? 1 : 0)
      };
      const pad = rawPads()[0] || null;
      let padInput = { throttle: 0, yaw: 0, pitch: 0, roll: 0, rt: false };
      if (pad) {
        const axes = pad.axes || [];
        const lx = padAxis(axes[0], 0.12);
        const ly = padAxis(axes[1], 0.12);
        const rx = padAxis(axes[2], 0.12);
        const ry = padAxis(axes[3], 0.12);
        padInput = {
          throttle: -ly, // stick up = positive throttle
          yaw: lx,       // right = yaw right
          pitch: -ry,    // stick up/forward = pitch forward
          roll: rx,      // right = roll right
          rt: padBtn(pad, 7) || padVal(pad, 7) > 0.55
        };
      }
      const spaceNow = !!(k[' '] || k['space']);
      const hookedEdge = this.opts.consumeDetonate ? !!this.opts.consumeDetonate() : false;
      const detonateKey = (spaceNow && !this._prevSpace) || hookedEdge;
      const detonatePad = padInput.rt && !this._prevRT;
      this._prevSpace = spaceNow;
      this._prevRT = padInput.rt;
      this.padConnected = !!pad;
      return {
        throttle: clamp(keyboard.throttle + padInput.throttle, -1, 1),
        yaw: clamp(keyboard.yaw + padInput.yaw, -1, 1),
        pitch: clamp(keyboard.pitch + padInput.pitch, -1, 1),
        roll: clamp(keyboard.roll + padInput.roll, -1, 1),
        detonate: detonateKey || detonatePad,
        pad
      };
    }

    /* ------------------------------------------------------------ */
    /* LOS + collision ray tests                                     */
    /* ------------------------------------------------------------ */
    hasLineOfSight(from, to) {
      const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 0.75) return true;
      const minX = Math.min(from.x, to.x) - 1, maxX = Math.max(from.x, to.x) + 1;
      const minY = Math.min(from.y, to.y) - 1, maxY = Math.max(from.y, to.y) + 1;
      const minZ = Math.min(from.z, to.z) - 1, maxZ = Math.max(from.z, to.z) + 1;

      // Terrain / hills: sample along the radio ray.
      const steps = clamp(Math.ceil(dist / 4.5), 8, 72);
      for (let i = 2; i < steps; i++) {
        const t = i / steps;
        const x = from.x + dx * t, y = from.y + dy * t, z = from.z + dz * t;
        if (CC.heightAt && y < CC.heightAt(x, z) + 0.65) return false;
      }

      // Large structures: buildings from the world + major obstacles.
      const W = CC.World || {};
      const buildings = W.imageBuildings || [];
      for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        if (!b) continue;
        const w = b.w || 8, l = b.l || 8;
        const rot = b.rot || 0;
        const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
        const hx = (c * w + s * l) * 0.5, hz = (s * w + c * l) * 0.5;
        if (b.x + hx < minX || b.x - hx > maxX || b.z + hz < minZ || b.z - hz > maxZ) continue;
        const gy = CC.heightAt ? CC.heightAt(b.x, b.z) : 0;
        const box = {
          minX: b.x - hx, maxX: b.x + hx,
          minY: gy, maxY: gy + (b.h || 8),
          minZ: b.z - hz, maxZ: b.z + hz
        };
        if (box.maxY < minY || box.minY > maxY) continue;
        if (segmentAabb(from, to, box, 0) != null) return false;
      }
      const obstacles = W.obstacles || [];
      for (let i = 0; i < obstacles.length; i++) {
        const o = obstacles[i];
        if (!o || o.r < 1.7) continue;
        const t = o.type || '';
        if (t === 'tree' || t === 'palm' || t === 'rock' || t === 'fence' || t === 'lamp' ||
            t === 'hydrant' || t === 'trash' || t === 'psxBusShelter' || t === 'gate') continue;
        if (!(t === 'home' || t === 'landmark' || t === 'building' || /sign|refinery|tower|warehouse|hangar|terminal/i.test(t))) continue;
        if (o.x + o.r < minX || o.x - o.r > maxX || o.z + o.r < minZ || o.z - o.r > maxZ) continue;
        const gy = CC.heightAt ? CC.heightAt(o.x, o.z) : 0;
        const h = o.h || (t === 'home' ? 5.6 : 13);
        if (gy + h < minY || gy > maxY) continue;
        const box = {
          minX: o.x - o.r, maxX: o.x + o.r,
          minY: gy, maxY: gy + h,
          minZ: o.z - o.r, maxZ: o.z + o.r
        };
        if (segmentAabb(from, to, box, 0) != null) return false;
      }
      return true;
    }

    findSurfaceHit(p0, p1, radius) {
      const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
      const len = Math.hypot(dx, dy, dz);
      const steps = clamp(Math.ceil(len / 1.25), 5, 64);
      const sea = (CC.C && Number(CC.C.SEA_LEVEL)) || 0;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const x = p0.x + dx * t, y = p0.y + dy * t, z = p0.z + dz * t;
        const th = CC.heightAt ? CC.heightAt(x, z) : 0;
        const water = CC.coast && CC.coast.isWater ? CC.coast.isWater(x, z) : false;
        const surface = water ? Math.max(th, sea) : th;
        if (y <= surface + (radius || this.radius) * 0.55) {
          return { x: x, y: surface + 0.15, z: z, type: water && th < sea ? 'water' : 'terrain' };
        }
      }
      return null;
    }

    findWorldHit(p0, p1, radius) {
      const r = radius || this.radius;
      const minX = Math.min(p0.x, p1.x) - r, maxX = Math.max(p0.x, p1.x) + r;
      const minY = Math.min(p0.y, p1.y) - r, maxY = Math.max(p0.y, p1.y) + r;
      const minZ = Math.min(p0.z, p1.z) - r, maxZ = Math.max(p0.z, p1.z) + r;
      const W = CC.World || {};
      const buildings = W.imageBuildings || [];
      let bestT = null, bestLabel = 'STRUCTURE';
      for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        if (!b) continue;
        const w = b.w || 8, l = b.l || 8, rot = b.rot || 0;
        const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
        const hx = (c * w + s * l) * 0.5, hz = (s * w + c * l) * 0.5;
        if (b.x + hx < minX || b.x - hx > maxX || b.z + hz < minZ || b.z - hz > maxZ) continue;
        const gy = CC.heightAt ? CC.heightAt(b.x, b.z) : 0;
        const box = {
          minX: b.x - hx, maxX: b.x + hx, minY: gy, maxY: gy + (b.h || 8),
          minZ: b.z - hz, maxZ: b.z + hz
        };
        if (box.maxY < minY || box.minY > maxY) continue;
        const t = segmentAabb(p0, p1, box, r);
        if (t != null && (bestT == null || t < bestT)) { bestT = t; bestLabel = 'BUILDING'; }
      }
      const obstacles = W.obstacles || [];
      for (let i = 0; i < obstacles.length; i++) {
        const o = obstacles[i];
        if (!o || o.r < 1.5) continue;
        const t = o.type || '';
        if (!(t === 'home' || t === 'landmark' || t === 'building' || /sign|refinery|tower|warehouse|hangar|terminal/i.test(t))) continue;
        if (o.x + o.r < minX || o.x - o.r > maxX || o.z + o.r < minZ || o.z - o.r > maxZ) continue;
        const gy = CC.heightAt ? CC.heightAt(o.x, o.z) : 0;
        const box = {
          minX: o.x - o.r, maxX: o.x + o.r,
          minY: gy, maxY: gy + (o.h || (t === 'home' ? 5.6 : 13)),
          minZ: o.z - o.r, maxZ: o.z + o.r
        };
        if (box.maxY < minY || box.minY > maxY) continue;
        const tHit = segmentAabb(p0, p1, box, r);
        if (tHit != null && (bestT == null || tHit < bestT)) { bestT = tHit; bestLabel = 'STRUCTURE'; }
      }
      if (bestT == null) return null;
      return {
        x: lerp(p0.x, p1.x, bestT), y: lerp(p0.y, p1.y, bestT), z: lerp(p0.z, p1.z, bestT),
        t: bestT, label: bestLabel
      };
    }

    findTargetHit(p0, p1, pad) {
      let best = null;
      for (let i = 0; i < this.targets.length; i++) {
        const target = this.targets[i];
        if (!target || target.alive === false || target.destroyed || !target.colliders) continue;
        for (let j = 0; j < target.colliders.length; j++) {
          const box = target.colliders[j];
          if (!box || box.disabled) continue;
          const t = segmentAabb(p0, p1, box, pad == null ? this.radius : pad);
          if (t == null) continue;
          if (!best || t < best.t) {
            best = {
              target: target, t: t,
              point: new THREE.Vector3(lerp(p0.x, p1.x, t), lerp(p0.y, p1.y, t), lerp(p0.z, p1.z, t))
            };
          }
        }
      }
      return best;
    }

    /* ------------------------------------------------------------ */
    /* RTH + detonation + camera                                     */
    /* ------------------------------------------------------------ */
    engageRth(reason) {
      if (this.state !== 'piloting') return;
      this.state = 'rth';
      this.rthReason = reason || 'SIGNAL LOST';
      this.velocity.multiplyScalar(0.55);
      if (this.opts.onMessage) this.opts.onMessage('SIGNAL LOST — RTH ENGAGED', 'rth');
    }

    fovForState() {
      return clamp(84 + Math.abs(this.velocity.length()) * 0.12, 84, 94);
    }

    computeFpvCameraPosition(out) {
      const f = { x: Math.sin(this.heading), z: Math.cos(this.heading) };
      return out.set(this.pos.x + f.x * 0.28, this.pos.y + 0.18, this.pos.z + f.z * 0.28);
    }

    applyFpvCamera(outEuler) {
      const cam = this.camera || (CC.Game && CC.Game.camera);
      if (!cam) return;
      this.computeFpvCameraPosition(cam.position);
      const e = outEuler || (this._camEuler || (this._camEuler = new THREE.Euler(0, 0, 0, 'YXZ')));
      e.set(-this.pitchSmoothed * 0.52, this.heading + Math.PI, this.rollSmoothed * 0.68, 'YXZ');
      cam.quaternion.setFromEuler(e);
      const fov = this.fovForState();
      if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
    }

    detonate(reason, target, point) {
      if (this.state === 'returning' || this.state === 'done') return;
      const boomPoint = point ? new THREE.Vector3(point.x, point.y, point.z) : this.pos.clone();
      // Capture the current FPV view so the return blend begins there.
      this.applyFpvCamera();
      const cam = this.camera || (CC.Game && CC.Game.camera);
      if (cam) {
        this.returnStartPos.copy(cam.position);
        this.returnStartQuat.copy(cam.quaternion);
        this.returnStartFov = cam.fov;
      }
      this.state = 'returning';
      this.returnTime = 0;
      this._returnedCalled = false;
      this.group.visible = false;
      this.velocity.set(0, 0, 0);
      this.vy = 0;
      if (this.overlay) this.overlay.classList.add('hidden');
      if (document.body) document.body.classList.remove('missionFpvActive');
      if (this.opts.onExplosion) this.opts.onExplosion(boomPoint.x, boomPoint.y, boomPoint.z, 11, 'drone');
      if (CC.Audio && CC.Audio.explosion) { try { CC.Audio.explosion(); } catch (e) {} }
      if (this.opts.onDetonate) {
        this.opts.onDetonate({
          reason: reason || 'DRONE DETONATED',
          target: target || null,
          point: boomPoint,
          x: boomPoint.x, y: boomPoint.y, z: boomPoint.z
        });
      }
    }

    updateReturn(dt) {
      const cam = this.camera || (CC.Game && CC.Game.camera);
      this.returnTime += dt;
      if (!cam) { this.finishReturn(); return; }
      const raw = clamp(this.returnTime / this.returnDuration, 0, 1);
      const a = smooth01(raw);
      // Game.updateCamera already ran earlier this frame, so camera now holds
      // the live chase view of the player. Blend from the FPV view to it.
      const targetPos = this._retPos || (this._retPos = new THREE.Vector3());
      const targetQuat = this._retQuat || (this._retQuat = new THREE.Quaternion());
      targetPos.copy(cam.position);
      targetQuat.copy(cam.quaternion);
      const targetFov = cam.fov;
      cam.position.lerpVectors(this.returnStartPos, targetPos, a);
      cam.quaternion.slerpQuaternions(this.returnStartQuat, targetQuat, a);
      const fov = lerp(this.returnStartFov, targetFov, a);
      if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
      if (raw >= 1) this.finishReturn();
    }

    finishReturn() {
      if (this._returnedCalled) return;
      this._returnedCalled = true;
      this.state = 'done';
      if (this.opts.onReturned) this.opts.onReturned(this);
    }

    /* ------------------------------------------------------------ */
    /* Per-frame update                                              */
    /* ------------------------------------------------------------ */
    update(dt) {
      if (this.disposed || this.state === 'done') return;
      const step = clamp(Number(dt) || 0, 0, 0.05);
      if (this.state === 'returning') {
        this.updateReturn(step);
        return;
      }

      this.time += step;
      this.flightTime += step;
      this.batteryVoltage = 21.2 + 4.0 * (1 - clamp(this.flightTime / 220, 0, 1));

      const input = this.readRawInput(step);
      if (input.detonate) {
        this.detonate('MANUAL DETONATION', null, this.pos.clone());
        return;
      }

      // --- flight model ---
      const prevX = this.pos.x, prevY = this.pos.y, prevZ = this.pos.z;
      this.prevPos.set(prevX, prevY, prevZ);
      if (this.state === 'rth') {
        const dx = this.rthPoint.x - this.pos.x;
        const dz = this.rthPoint.z - this.pos.z;
        const hdist = Math.hypot(dx, dz);
        if (hdist > 0.8) {
          const want = Math.atan2(dx, dz);
          const diff = wrapAngle(want - this.heading);
          this.heading += clamp(diff, -this.turnRate * step, this.turnRate * step);
        }
        const dirx = hdist > 0.001 ? dx / hdist : 0;
        const dirz = hdist > 0.001 ? dz / hdist : 0;
        const sea = (CC.C && Number(CC.C.SEA_LEVEL)) || 0;
        const terrainHere = Math.max(CC.heightAt ? CC.heightAt(this.pos.x, this.pos.z) : 0, sea);
        const aheadT = Math.max(CC.heightAt ? CC.heightAt(this.pos.x + dirx * 12, this.pos.z + dirz * 12) : 0, sea);
        // Climb over coastal hills while returning instead of flying into them.
        const safeY = Math.max(this.rthPoint.y, terrainHere + 14, aheadT + 12);
        const climbNeed = safeY - this.pos.y;
        const speed = clamp(hdist * 1.15, 0, this.maxSpeed * 0.82) * (climbNeed > 7 ? 0.35 : 1);
        this.velocity.x = damp(this.velocity.x, dirx * speed, 3.2, step);
        this.velocity.z = damp(this.velocity.z, dirz * speed, 3.2, step);
        const wantVy = clamp(climbNeed * 1.6, -7, 14);
        this.vy = damp(this.vy, wantVy, 4.2, step);
        this.pitchSmoothed = damp(this.pitchSmoothed, hdist > 2.5 ? 0.42 : 0, 4, step);
        this.rollSmoothed = damp(this.rollSmoothed, 0, 4, step);
        this.inputs.throttle = clamp(climbNeed * 0.16, -1, 1);
        this.inputs.yaw = 0;
        this.inputs.pitch = this.pitchSmoothed;
        this.inputs.roll = 0;
      } else {
        // Mode 2: left stick Y throttle, X yaw; right stick Y pitch, X roll.
        this.heading -= input.yaw * this.turnRate * step;
        this.pitchSmoothed = damp(this.pitchSmoothed, input.pitch, 5.2, step);
        this.rollSmoothed = damp(this.rollSmoothed, input.roll, 5.6, step);
        const f = { x: Math.sin(this.heading), z: Math.cos(this.heading) };
        const right = { x: -Math.cos(this.heading), z: Math.sin(this.heading) };
        const tvx = (f.x * this.pitchSmoothed + right.x * this.rollSmoothed * 0.78) * this.maxSpeed;
        const tvz = (f.z * this.pitchSmoothed + right.z * this.rollSmoothed * 0.78) * this.maxSpeed;
        this.velocity.x = damp(this.velocity.x, tvx, 3.3, step);
        this.velocity.z = damp(this.velocity.z, tvz, 3.3, step);
        this.vy = damp(this.vy, input.throttle * this.climbSpeed, 4.3, step);
        this.inputs.throttle = input.throttle;
        this.inputs.yaw = input.yaw;
        this.inputs.pitch = input.pitch;
        this.inputs.roll = input.roll;
      }

      this.pos.x += this.velocity.x * step;
      this.pos.z += this.velocity.z * step;
      this.pos.y += this.vy * step;
      if (this.pos.y > this.hoverCeiling) { this.pos.y = this.hoverCeiling; this.vy = Math.min(0, this.vy); }

      // mesh animation (airframe hidden in goggles, but keep it positioned)
      this.group.position.copy(this.pos);
      this.group.rotation.y = this.heading;
      this.group.rotation.x = this.pitchSmoothed * 0.5;
      this.group.rotation.z = -this.rollSmoothed * 0.6;
      const rotorRate = 46 + this.velocity.length() * 1.2;
      for (let i = 0; i < this.rotors.length; i++) this.rotors[i].rotation.y += step * rotorRate * (i % 2 ? -1 : 1);

      this.grace = Math.max(0, this.grace - step);

      // --- continuous swept collisions (disabled for the brief launch grace) ---
      if (this.grace <= 0) {
        const hit = this.findTargetHit(this.prevPos, this.pos, this.radius);
        if (hit) {
          if (this.opts.onHitTarget) this.opts.onHitTarget(hit.target, hit.point, this);
          this.detonate('TARGET IMPACT — ' + (hit.target.label || 'TARGET'), hit.target, hit.point);
          return;
        }
        const surf = this.findSurfaceHit(this.prevPos, this.pos, this.radius);
        if (surf) {
          this.detonate(surf.type === 'water' ? 'WATER IMPACT' : 'TERRAIN IMPACT', null, surf);
          return;
        }
        // Give the quad launch clearance so hovering beside a trailer or
        // building does not immediately count as a structure impact.
        const launchH = Math.hypot(this.pos.x - this.launch.x, this.pos.z - this.launch.z);
        const launchClear = this.time < 1.25 && launchH < 3.0;
        if (!launchClear) {
          const world = this.findWorldHit(this.prevPos, this.pos, 0.35);
          if (world) {
            this.detonate('IMPACT — ' + world.label, null, world);
            return;
          }
        }
      }

      // --- LOS / signal / RTH ---
      this.los = this.hasLineOfSight(this.launch, this.pos);
      this.distance = this.pos.distanceTo(this.launch);
      if (!this.los) this.blockedTime += step; else this.blockedTime = 0;
      const distFactor = clamp(1 - this.distance / this.maxRange, 0, 1);
      let targetSignal = this.los ? Math.pow(distFactor, 0.82) : 0;
      if (distFactor <= 0.002) targetSignal = 0;
      const rate = this.signal > targetSignal ? (this.los ? 2.4 : 3.6) : 2.0;
      this.signal = damp(this.signal, targetSignal, rate, step);
      if (targetSignal <= 0.0001 && this.signal < 0.012) this.signal = 0;
      if (this.signal > 0.998) this.signal = 1;

      if (this.state === 'piloting') {
        if (!this.los && this.blockedTime >= 0.12 && this.signal <= 0.02) {
          this.signal = 0;
          this.engageRth('LINE OF SIGHT LOST');
        } else if (this.distance >= this.maxRange || (distFactor <= 0.002 && this.signal <= 0.02)) {
          this.signal = 0;
          this.engageRth('OUT OF RADIO RANGE');
        } else if (this.signal <= 0.012 && targetSignal <= 0.0001 && this.blockedTime >= 0.12) {
          this.signal = 0;
          this.engageRth('SIGNAL LOST');
        }
      } else if (this.state === 'rth') {
        const hdist = Math.hypot(this.pos.x - this.launch.x, this.pos.z - this.launch.z);
        const highEnough = this.pos.y >= this.launch.y + this.rthAltitude * 0.55;
        if (this.los && this.signal >= 0.32 && hdist < 60 && highEnough) {
          this.state = 'piloting';
          this.rthReason = '';
          this.velocity.multiplyScalar(0.45);
          if (this.opts.onMessage) this.opts.onMessage('SIGNAL RESTORED — MANUAL CONTROL', 'restored');
        }
      }

      this.applyFpvCamera();
      this.drawOsd(step);
      this.updateDom();
    }

    /* ------------------------------------------------------------ */
    /* OSD rendering                                                 */
    /* ------------------------------------------------------------ */
    drawOsd(dt) {
      const c = this.osdCtx;
      const w = this.el.osdCanvas.width, h = this.el.osdCanvas.height;
      const cx = w * 0.5, cy = h * 0.5;
      if (!c) return;
      c.clearRect(0, 0, w, h);

      // Artificial horizon + pitch ladder (blends with camera roll).
      const pitch = this.pitchSmoothed;
      const roll = this.rollSmoothed;
      const horizonY = -pitch * h * 0.24;
      const far = Math.max(w, h) * 1.5;
      c.save();
      c.translate(cx, cy);
      c.rotate(-roll * 0.55);
      c.strokeStyle = 'rgba(170, 255, 220, 0.82)';
      c.lineWidth = 3;
      c.beginPath(); c.moveTo(-far, horizonY); c.lineTo(far, horizonY); c.stroke();
      for (let deg = -40; deg <= 40; deg += 10) {
        if (!deg) continue;
        const y = horizonY - (deg * Math.PI / 180) * (h * 0.42);
        if (Math.abs(y) > h * 0.42) continue;
        const half = deg % 20 === 0 ? 84 : 46;
        c.strokeStyle = 'rgba(170, 255, 220, 0.52)';
        c.lineWidth = 2;
        c.beginPath(); c.moveTo(-half, y); c.lineTo(half, y); c.stroke();
      }
      c.restore();

      // Fixed crosshair / reticle.
      c.save();
      c.translate(cx, cy);
      c.strokeStyle = 'rgba(230, 255, 240, 0.92)';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(-42, 0); c.lineTo(-12, 0);
      c.moveTo(12, 0); c.lineTo(42, 0);
      c.moveTo(0, -42); c.lineTo(0, -12);
      c.moveTo(0, 12); c.lineTo(0, 42);
      c.stroke();
      c.strokeStyle = 'rgba(255, 209, 102, 0.9)';
      c.lineWidth = 2;
      c.beginPath(); c.arc(0, 0, 66, 0, Math.PI * 2); c.stroke();
      c.fillStyle = 'rgba(255, 90, 70, 0.95)';
      c.beginPath(); c.arc(0, 0, 3.2, 0, Math.PI * 2); c.fill();
      c.restore();

      // Target direction arrows around the reticle.
      c.save();
      c.font = 'bold 17px Arial';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const seen = {};
      for (let i = 0; i < this.targets.length; i++) {
        const t = this.targets[i];
        if (!t || t.alive === false || t.destroyed) continue;
        const p = t.center;
        const dx = p.x - this.pos.x, dz = p.z - this.pos.z, dy = p.y - this.pos.y;
        const horiz = Math.hypot(dx, dz);
        const dist = Math.hypot(horiz, dy);
        const rel = wrapAngle(Math.atan2(dx, dz) - this.heading);
        const ringR = 238;
        const px = cx - Math.sin(rel) * ringR;
        const py = cy - Math.cos(rel) * ringR;
        const col = t.color || '#ffd166';
        c.save();
        c.translate(px, py);
        c.rotate(-rel);
        c.fillStyle = col;
        c.strokeStyle = 'rgba(0,0,0,0.85)';
        c.lineWidth = 4;
        c.beginPath(); c.moveTo(0, -17); c.lineTo(12, 12); c.lineTo(0, 6); c.lineTo(-12, 12); c.closePath();
        c.stroke(); c.fill();
        c.restore();
        c.font = 'bold 15px Arial';
        c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,0.9)';
        const label = (t.shortLabel || t.label || 'TARGET') + ' ' + Math.round(dist) + 'm';
        c.strokeText(label, px, py + 32);
        c.fillStyle = col;
        c.fillText(label, px, py + 32);
        seen[t.id || i] = true;
      }
      c.restore();

      // Scrollbar/RSSI ticks on the right edge.
      c.save();
      c.translate(w - 64, cy - 90);
      for (let i = 0; i < 10; i++) {
        const on = i < Math.ceil(this.signal * 10);
        c.fillStyle = on ? (this.signal < 0.35 ? 'rgba(255,70,60,0.9)' : 'rgba(90,240,160,0.85)') : 'rgba(120,150,150,0.25)';
        c.fillRect(0, i * 18, 22 - i * 1.2, 9);
      }
      c.restore();

      // Analog snow/static + scanline noise blended with signal strength.
      const staticAmt = clamp(1 - this.signal, 0, 1);
      const sc = this.el.staticCanvas;
      if (sc) {
        const opacity = clamp(staticAmt * 0.56 + (this.state === 'rth' ? 0.11 : 0), 0, 0.72);
        sc.style.opacity = opacity.toFixed(2);
        if (opacity > 0.015) {
          this._noiseFrame++;
          const data = this.noiseImage.data;
          const nW = this.noiseCanvas.width, nH = this.noiseCanvas.height;
          const density = 0.25 + staticAmt * 0.75;
          for (let i = 0; i < data.length; i += 4) {
            if (Math.random() < density) {
              const v = Math.random() < 0.5 ? 255 : Math.floor(Math.random() * 190);
              data[i] = v; data[i + 1] = v; data[i + 2] = v;
              data[i + 3] = Math.floor(40 + Math.random() * 215);
            } else {
              data[i] = 10; data[i + 1] = 12; data[i + 2] = 12; data[i + 3] = Math.floor(Math.random() * 55);
            }
          }
          this.noiseCtx.putImageData(this.noiseImage, 0, 0);
          const ctx = this.staticCtx;
          ctx.clearRect(0, 0, sc.width, sc.height);
          ctx.imageSmoothingEnabled = false;
          ctx.globalAlpha = 0.82;
          ctx.drawImage(this.noiseCanvas, 0, 0, nW, nH, 0, 0, sc.width, sc.height);
          ctx.globalAlpha = clamp(0.12 + staticAmt * 0.35, 0, 0.6);
          ctx.fillStyle = '#050a0a';
          for (let y = (this._noiseFrame % 3); y < sc.height; y += 3) ctx.fillRect(0, y, sc.width, 1);
          ctx.globalAlpha = 1;
        } else {
          this.staticCtx.clearRect(0, 0, sc.width, sc.height);
        }
      }
      void dt;
    }

    updateDom() {
      if (!this.el) return;
      const info = this.hudInfo || {};
      const lost = this.state === 'rth';
      this.el.arm.textContent = lost ? 'ARMED · RTH' : 'ARMED';
      this.el.arm.classList.toggle('mfArmLost', lost);
      this.el.title.textContent = info.title || 'FPV STRIKE';
      if (info.timeRemaining != null) {
        const s = Math.max(0, Math.ceil(info.timeRemaining));
        this.el.timer.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
        this.el.timer.classList.remove('mfHidden');
      } else {
        this.el.timer.textContent = '';
        this.el.timer.classList.add('mfHidden');
      }
      this.setText(this.el.volt, this.batteryVoltage.toFixed(1) + 'V');
      this.setText(this.el.rssi, Math.round(this.signal * 100) + '%');
      const bars = clamp(Math.ceil(this.signal * 5), 0, 5);
      if (this.el.bars) {
        const kids = this.el.bars.children;
        for (let i = 0; i < kids.length; i++) kids[i].classList.toggle('on', i < bars);
        this.el.bars.classList.toggle('low', this.signal < 0.35);
      }
      this.setText(this.el.dist, Math.round(this.distance) + 'm');
      this.setText(this.el.drones, info.dronesRemaining != null ? String(info.dronesRemaining) : '—');
      this.setText(this.el.targets, info.targetsText || '—');
      this.setText(this.el.sub, info.sub || '');
      if (this.el.lost) this.el.lost.classList.toggle('show', lost);
      if (info.sub) this.el.sub.classList.remove('mfHidden'); else this.el.sub.classList.add('mfHidden');
    }

    /* ------------------------------------------------------------ */
    /* Disposal                                                      */
    /* ------------------------------------------------------------ */
    dispose() {
      if (this.disposed) return;
      this.disposed = true;
      this.state = 'done';
      if (this.overlay && this.overlay.parentNode) this.overlay.parentNode.removeChild(this.overlay);
      this.overlay = null;
      this.el = null;
      if (document.body) {
        // Only clear the FPV body class if no replacement controller claimed it.
        const other = CC.MissionManager && CC.MissionManager.active && CC.MissionManager.active.fpv && CC.MissionManager.active.fpv.controller;
        if (!other || other === this) document.body.classList.remove('missionFpvActive');
      }
      if (this.group) {
        if (this.group.parent) this.group.parent.remove(this.group);
        // Baked geometries/materials are shared with the stock drone and
        // cutscenes; disposing them here would invalidate every other visual.
        if (!this.sharedAssetMesh) this.group.traverse((o) => {
          if (o.isMesh) {
            if (o.geometry) o.geometry.dispose();
            if (o.material) {
              if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
              else o.material.dispose();
            }
          }
        });
        this.group = null;
      }
      this.targets = [];
    }
  }

  CC.FPVDroneController = FPVDroneController;
})();
