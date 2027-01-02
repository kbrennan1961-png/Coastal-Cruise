/* Coastal Cruise — PSXStormSystem.js
 *
 * Random variable-intensity coastal storm system for the Three.js game.
 *
 *   Clear (0.0) -> Overcast / Breezy (0.25) -> Moderate Squall (0.55)
 *                -> Nor'easter / Severe Storm (0.85–1.0)
 *
 * The controller owns storm intensity, wind, rain, lightning, surf and the
 * water surface state. Weather.js keeps owning time-of-day / sky / sun and
 * reads these fields, so there is only one storm brain in the game.
 *
 * Public surface
 *   CC.StormSystem.init(scene, { sun, hemi, weather })
 *   CC.StormSystem.update(dt, time, player, camera)
 *   CC.StormSystem.cycle()                     // debug hotkey K / Shift+F8 (F8 also fires bare when the OS passes it)
 *   CC.StormSystem.setState('noreaster')       // clear|breezy|squall|noreaster|hurricane
 *   CC.StormSystem.triggerStorm(0.9)
 *   CC.StormSystem.getWaveHeightAt(x, z, time, stormIntensity)
 *   CC.StormSystem.getWaveNormalAt(x, z, time, stormIntensity)
 *   CC.StormSystem.registerFloatingBody(object3D, options)
 *
 * Shared wave evaluation delegates to PSXWater.getWaveHeightAt(), the same
 * CPU mirror of the vertex shader used by RetroWater buoyancy, so boats float
 * on exactly the surface that is drawn.
 */
(function () {
  'use strict';

  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  const C = CC.C || {};

  const U = CC.util || {};
  const clamp = U.clamp || function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  const lerp = U.lerp || function (a, b, t) { return a + (b - a) * t; };
  const damp = U.damp || function (a, b, lambda, dt) { return lerp(a, b, 1 - Math.exp(-lambda * dt)); };
  const randRange = U.randRange || function (rng, a, b) { return a + rng() * (b - a); };
  const angleLerp = U.angleLerp || function (a, b, t) {
    let d = (b - a + Math.PI) % (Math.PI * 2) - Math.PI;
    if (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  };

  function smooth01(x) {
    const t = clamp(x, 0, 1);
    return t * t * (3 - 2 * t);
  }

  function seaLevel() { return Number(C.SEA_LEVEL) || 0; }

  function surfaceAt(x, z) {
    if (CC.groundHeightAt) {
      const h = CC.groundHeightAt(x, z);
      if (Number.isFinite(h)) return h;
    }
    if (CC.heightAt) {
      const h = CC.heightAt(x, z);
      if (Number.isFinite(h)) return h;
    }
    return 0;
  }

  const STATE_DEFS = {
    clear: {
      key: 'clear', label: 'CLEAR', weather: 'clear',
      min: 0.0, max: 0.06, hold: [55, 120]
    },
    breezy: {
      key: 'breezy', label: 'OVERCAST / BREEZY', weather: 'cloudy',
      min: 0.17, max: 0.33, hold: [42, 90]
    },
    squall: {
      key: 'squall', label: 'MODERATE SQUALL', weather: 'rain',
      min: 0.45, max: 0.68, hold: [32, 66]
    },
    noreaster: {
      key: 'noreaster', label: "NOR'EASTER", weather: 'rain',
      min: 0.82, max: 0.94, hold: [26, 54]
    },
    hurricane: {
      key: 'hurricane', label: 'SEVERE STORM', weather: 'rain',
      min: 0.94, max: 1.0, hold: [22, 46]
    }
  };

  const CYCLE = ['clear', 'breezy', 'squall', 'noreaster', 'hurricane'];
  const NEXT_WEIGHTS = {
    clear: [['clear', 0.30], ['breezy', 0.52], ['squall', 0.18]],
    breezy: [['clear', 0.28], ['breezy', 0.18], ['squall', 0.42], ['noreaster', 0.12]],
    squall: [['clear', 0.08], ['breezy', 0.28], ['squall', 0.24], ['noreaster', 0.34], ['hurricane', 0.06]],
    noreaster: [['breezy', 0.12], ['squall', 0.44], ['noreaster', 0.22], ['hurricane', 0.22]],
    hurricane: [['breezy', 0.14], ['squall', 0.38], ['noreaster', 0.48]]
  };

  const RAIN_MAX = 3200;
  const SURF_MAX = 56;

  const WORLD_UP = new THREE.Vector3(0, 1, 0);
  const TMP_POS = new THREE.Vector3();
  const TMP_QUAT = new THREE.Quaternion();
  const TMP_FWD = new THREE.Vector3();
  const TMP_RIGHT = new THREE.Vector3();
  const TMP_NORMAL = new THREE.Vector3();
  const TMP_DUMMY = new THREE.Object3D();

  function pickNextState(current) {
    const rows = NEXT_WEIGHTS[current] || NEXT_WEIGHTS.clear;
    let r = Math.random(), sum = 0;
    for (let i = 0; i < rows.length; i++) {
      sum += rows[i][1];
      if (r <= sum) return rows[i][0];
    }
    return rows[rows.length - 1][0];
  }

  function makeFoamTexture() {
    const size = 64;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    // Tileable value noise made from a handful of sine lattices. Chunky,
    // contrasty cells read as PS1 foam rather than soft modern spray.
    const grid = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size, v = y / size;
        let n = Math.sin((u * 6 + v * 2) * Math.PI * 2 + 0.7) * 0.5 + 0.5;
        n = n * 0.55 + (Math.sin((u * 13 - v * 9) * Math.PI * 2 + 2.1) * 0.5 + 0.5) * 0.30;
        n += (Math.sin((u * 23 + v * 19) * Math.PI * 2 + 4.2) * 0.5 + 0.5) * 0.15;
        grid[y * size + x] = n;
      }
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        // Blur once so the cells clump instead of looking like static.
        let sum = 0, count = 0;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            sum += grid[((y + oy + size) % size) * size + ((x + ox + size) % size)];
            count++;
          }
        }
        let v = sum / count;
        v = clamp((v - 0.42) * 3.6, 0, 1);
        v = Math.round(v * 3) / 3;
        const p = (y * size + x) * 4;
        const g = Math.round(90 + v * 165);
        img.data[p] = g;
        img.data[p + 1] = g;
        img.data[p + 2] = g;
        img.data[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  const Storm = CC.StormSystem = {
    ready: false,
    state: 'clear',
    stateLabel: 'CLEAR',
    weatherName: 'clear',
    intensity: 0,
    targetIntensity: 0,
    rain: 0,
    windSpeed: 1.5,
    windNorm: 0,
    gust: 0.5,
    windDirX: 0.82,
    windDirZ: 0.57,
    windX: 1.2,
    windZ: 0.8,
    cloudCoverage: 0.42,
    flash: 0,

    // Debug/UI helpers.
    debugHotkeys: true,

    init(scene, opts) {
      if (this.ready || !scene || !THREE) return this;
      opts = opts || {};
      this.scene = scene;
      this.sun = opts.sun || null;
      this.hemi = opts.hemi || null;
      this.weather = opts.weather || CC.Weather || null;
      this.camera = opts.camera || null;

      this._windAngle = Math.atan2(0.57, 0.82);
      this._windTargetAngle = this._windAngle;
      this._windAngleTimer = randRange(Math.random, 18, 42);
      this._holdTimer = randRange(Math.random, 24, 62);
      this._transitioning = false;
      this._transitionElapsed = 0;
      this._transitionDuration = 0;
      this._fromIntensity = 0;
      this._waveTimer = 0;
      this._lastWaveIntensity = -1;
      this._lastWaveAngle = 999;
      this._lastPSX = null;
      this._surfBands = [];
      this._surfScanTimer = 0;
      this._floatingBodies = [];
      this._lightningTimer = randRange(Math.random, 6, 14);
      this._pulses = [];
      this._surfActive = 0;
      this.rainActive = 0;

      this._makeLightningLight();
      this._makeRain();
      this._makeSurf();

      // Set the initial clear state without a long transition.
      this._applyState('clear', { duration: 0, intensity: 0 });
      this._syncWeatherFields();
      this._applyStormToWater(0);

      this.ready = true;
      this._bindHotkeys();

      // Expose the shared global wave helpers requested by gameplay code.
      CC.getWaveHeightAt = function (x, z, time, stormIntensity) {
        return Storm.getWaveHeightAt(x, z, time, stormIntensity);
      };
      CC.getWaveNormalAt = function (x, z, time, stormIntensity) {
        return Storm.getWaveNormalAt(x, z, time, stormIntensity);
      };
      return this;
    },

    /* ------------------------------------------------------------------ */
    /* Public state control                                               */
    /* ------------------------------------------------------------------ */

    setState(key, opts) {
      opts = opts || {};
      if (!STATE_DEFS[key]) key = 'clear';
      this._applyState(key, opts);
      return this;
    },

    setWeatherPreset(name) {
      const map = {
        clear: 'clear', cloudy: 'breezy', breezy: 'breezy',
        rain: 'squall', squall: 'squall', storm: 'noreaster',
        noreaster: 'noreaster', hurricane: 'hurricane', severe: 'noreaster'
      };
      return this.setState(map[String(name || '').toLowerCase()] || 'clear');
    },

    triggerStorm(level) {
      const n = Number(level);
      if (!isFinite(n)) return this.setState('noreaster');
      if (n >= 0.94) return this.setState('hurricane', { intensity: 1 });
      if (n >= 0.8) return this.setState('noreaster', { intensity: n });
      if (n >= 0.45) return this.setState('squall', { intensity: n });
      if (n >= 0.16) return this.setState('breezy', { intensity: n });
      return this.setState('clear', { intensity: n });
    },

    /** Debug/UI cycle: clear -> breezy -> squall -> nor'easter -> severe. */
    cycle(debug) {
      const idx = CYCLE.indexOf(this.state);
      const next = CYCLE[(idx + 1) % CYCLE.length];
      // Manual weather changes (V key / settings Weather button) apply right
      // away; the natural random state machine keeps its 20-40 s timing.
      this._applyState(next, { duration: debug ? 3.2 : 0 });
      if (CC.Game && CC.Game.showMessage) {
        CC.Game.showMessage('Storm: ' + this.stateLabel + ' (' + Math.round(this.targetIntensity * 100) + '%)', 2.2);
      }
      return this.stateLabel;
    },

    _applyState(key, opts) {
      opts = opts || {};
      const def = STATE_DEFS[key] || STATE_DEFS.clear;
      this.state = def.key;
      this.stateLabel = def.label;
      this.weatherName = def.weather;
      this.targetIntensity = opts.intensity != null
        ? clamp(Number(opts.intensity) || 0, 0, 1)
        : randRange(Math.random, def.min, def.max);
      this._fromIntensity = this.intensity;
      this._transitionElapsed = 0;
      this._transitionDuration = opts.duration != null
        ? Math.max(0, Number(opts.duration) || 0)
        : randRange(Math.random, 20, 40);
      this._transitioning = this._transitionDuration > 0 &&
        Math.abs(this.targetIntensity - this.intensity) > 0.001;
      if (!this._transitioning) {
        this.intensity = this.targetIntensity;
        this._holdTimer = randRange(Math.random, def.hold[0], def.hold[1]);
      }
    },

    _chooseNext() {
      const next = pickNextState(this.state);
      this._applyState(next);
    },

    _bindHotkeys() {
      if (!this.debugHotkeys || this._hotkeyBound) return;
      this._hotkeyBound = true;
      const self = this;
      window.addEventListener('keydown', function (e) {
        if (e.repeat) return;
        const isK = e.key === 'k' || e.key === 'K';
        const isF8 = e.key === 'F8' || e.keyCode === 119;
        if (!isK && !isF8) return;
        const tag = e.target && e.target.tagName;
        if (tag && /^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
        if (CC.Game && CC.Game.started === false) return;
        e.preventDefault();
        self.cycle(true);
      });
    },

    /* ------------------------------------------------------------------ */
    /* Frame update                                                       */
    /* ------------------------------------------------------------------ */

    update(dt, time, player, camera) {
      if (!this.ready) return this;
      dt = clamp(Number(dt) || 0, 0, 0.1);
      time = Number(time) || 0;
      this.time = time;

      // Weather state machine: 20–40 s smooth transitions, then hold.
      if (this._transitioning) {
        this._transitionElapsed += dt;
        const t = clamp(this._transitionElapsed / Math.max(0.001, this._transitionDuration), 0, 1);
        const e = smooth01(t);
        this.intensity = lerp(this._fromIntensity, this.targetIntensity, e);
        if (t >= 1) {
          this.intensity = this.targetIntensity;
          this._transitioning = false;
          const def = STATE_DEFS[this.state] || STATE_DEFS.clear;
          this._holdTimer = randRange(Math.random, def.hold[0], def.hold[1]);
        }
      } else {
        this._holdTimer -= dt;
        if (this._holdTimer <= 0) this._chooseNext();
      }
      const s = clamp(this.intensity, 0, 1);
      const eased = smooth01(s);

      // Wind direction slowly veers around the compass, with periodic gusts.
      this._windAngleTimer -= dt;
      if (this._windAngleTimer <= 0) {
        this._windTargetAngle = this._windAngle + randRange(Math.random, -0.85, 0.85);
        this._windAngleTimer = randRange(Math.random, 18, 55);
      }
      this._windAngle = angleLerp(this._windAngle, this._windTargetAngle, 1 - Math.exp(-0.42 * dt));
      const gustWave = clamp(
        0.50 +
        0.27 * Math.sin(time * 0.41 + 0.7) +
        0.15 * Math.sin(time * 1.13 + 2.1) +
        0.08 * Math.sin(time * 2.71 + 0.3),
        0.05, 1.15
      );
      this.gust = gustWave;
      const baseWind = 1.4 + s * 24.5;
      this.windSpeed = baseWind * (0.72 + 0.52 * gustWave);
      this.windDirX = Math.cos(this._windAngle);
      this.windDirZ = Math.sin(this._windAngle);
      this.windX = this.windDirX * this.windSpeed;
      this.windZ = this.windDirZ * this.windSpeed;
      this.windNorm = clamp(this.windSpeed / 30, 0, 1);
      // Trees, bushes and crowns lean in the same gale: push the shared
      // vegetation wind uniforms that AssetLoader's windify() shader reads.
      this._syncVegetationWind();

      // Rain ramps in after a breeze and reaches full density in a squall.
      this.rain = smooth01((s - 0.14) / 0.76) * (0.76 + 0.24 * this.windNorm);
      this.cloudCoverage = clamp(0.40 + s * 0.60 + eased * 0.03, 0, 1);

      this._applyStormToWater(dt);

      const focus = this._focus(player, camera);
      // Missile City is an enclosed underground facility: no rain, wind or
      // lightning flashes while the player / camera is inside it.
      const shel = CC.MissileComplex && CC.MissileComplex.isSheltered;
      this.sheltered = !!(shel && (
        shel(focus) ||
        (player && player.pos && shel(player.pos)) ||
        (camera && camera.position && shel(camera.position))
      ));
      this._updateRain(dt, focus, camera);
      this._updateSurf(dt, time, focus);
      this._updateLightning(dt, focus);
      this._updateFloatingBodies(dt, time);
      this._syncWeatherFields();

      // Keep CPU-side RetroWater/PSXWater storm flags in sync for tools that
      // inspect the water state directly. applyStorm() already wrote the
      // intensity used by the shader; do not advance it between 8 Hz updates.
      CC.stormIntensity = s;
      return this;
    },

    _focus(player, camera) {
      if (camera && camera.position && isFinite(camera.position.x)) return camera.position;
      if (player && player.pos && isFinite(player.pos.x)) return player.pos;
      if (CC.Game && CC.Game.camera && CC.Game.camera.position) return CC.Game.camera.position;
      return TMP_POS.set(0, 0, 0);
    },

    _psxWater() {
      const rw = CC.RetroWater;
      return rw && rw.state && rw.state.psx ? rw.state.psx : null;
    },

    _applyStormToWater(dt) {
      const psx = this._psxWater();
      if (!psx) return;
      this._waveTimer -= dt;
      const angleDiff = Math.abs(Math.atan2(
        Math.sin(this._windAngle - this._lastWaveAngle),
        Math.cos(this._windAngle - this._lastWaveAngle)
      ));
      if (psx === this._lastPSX &&
          Math.abs(this.intensity - this._lastWaveIntensity) < 0.003 &&
          angleDiff < 0.012 &&
          this._waveTimer > 0) {
        return;
      }
      psx.applyStorm(this.intensity, [this.windDirX, this.windDirZ]);
      this._lastPSX = psx;
      this._lastWaveIntensity = this.intensity;
      this._lastWaveAngle = this._windAngle;
      this._waveTimer = 0.12;
    },

    _syncWeatherFields() {
      const w = CC.Weather || this.weather;
      if (!w) return;
      w.rain = this.rain;
      w.rainTarget = this.rain;
      w.weather = this.weatherName;
      w.wind = this.windNorm;
      w.windX = this.windDirX;
      w.windZ = this.windDirZ;
      w.flash = this.flash;
      w.stormIntensity = this.intensity;
      w.stormState = this.state;
      w.stormStateLabel = this.stateLabel;
    },

    // Tree/bush materials share one wind dir/amp uniform pair (AssetLoader's
    // CC.windifyMaterial). Publishing here makes every merged tree card lean
    // downwind with the same gusts that drive the water, grass and clouds.
    _syncVegetationWind() {
      const veg = CC.VegetationWind;
      if (!veg) return;
      veg.dirX = this.windDirX;
      veg.dirZ = this.windDirZ;
      veg.amp = clamp(this.intensity * (0.55 + this.gust * 0.45), 0, 1.05);
      if (veg.dirUniform && veg.dirUniform.value) {
        veg.dirUniform.value.set(this.windDirX, this.windDirZ);
      }
      if (veg.ampUniform) veg.ampUniform.value = veg.amp;
    },

    /* ------------------------------------------------------------------ */
    /* Shared wave queries                                                */
    /* ------------------------------------------------------------------ */

    getWaveHeightAt(x, z, time, stormIntensity) {
      const psx = this._psxWater();
      const s = stormIntensity == null
        ? (psx && psx.stormIntensity != null ? psx.stormIntensity : this.intensity)
        : clamp(stormIntensity, 0, 1);
      if (psx) {
        // Use the wind direction most recently written to the shader so the
        // CPU query matches the drawn surface exactly between 8 Hz updates.
        return psx.getWaterHeightAt(x, z, time, s, psx.stormWindX, psx.stormWindZ);
      }
      const rw = CC.RetroWater;
      if (rw && rw.getWaterHeight) return rw.getWaterHeight(x, z, time);
      return seaLevel() + Math.sin(x * 0.06 + time * 1.1) * 0.25 +
        Math.cos(z * 0.08 - time * 0.9) * 0.18;
    },

    getWaveOffsetAt(x, z, time, stormIntensity) {
      return this.getWaveHeightAt(x, z, time, stormIntensity) - seaLevel();
    },

    getWaveNormalAt(x, z, time, stormIntensity, out) {
      const psx = this._psxWater();
      const s = stormIntensity == null
        ? (psx && psx.stormIntensity != null ? psx.stormIntensity : this.intensity)
        : clamp(stormIntensity, 0, 1);
      if (psx && psx.getWaveNormalAt) {
        return psx.getWaveNormalAt(x, z, time, s, out || new THREE.Vector3());
      }
      return out && out.set ? out.set(0, 1, 0) : new THREE.Vector3(0, 1, 0);
    },

    /* ------------------------------------------------------------------ */
    /* Rain                                                               */
    /* ------------------------------------------------------------------ */

    _makeRain() {
      this.rainData = new Float32Array(RAIN_MAX * 4); // x, y, z, length
      const positions = new Float32Array(RAIN_MAX * 6);
      for (let i = 0; i < RAIN_MAX; i++) {
        this._respawnDrop(i, true);
        const o = i * 6;
        positions[o] = this.rainData[i * 4];
        positions[o + 1] = this.rainData[i * 4 + 1];
        positions[o + 2] = this.rainData[i * 4 + 2];
        positions[o + 3] = positions[o];
        positions[o + 4] = positions[o + 1];
        positions[o + 5] = positions[o + 2];
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.attributes.position.setUsage(THREE.DynamicDrawUsage);
      geo.setDrawRange(0, 0);
      this.rainGeo = geo;
      this.rainPositions = positions;
      this.rainMat = new THREE.LineBasicMaterial({
        color: 0xcfe4f2,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        fog: false
      });
      const lines = new THREE.LineSegments(geo, this.rainMat);
      lines.frustumCulled = false;
      lines.visible = false;
      lines.renderOrder = 8;
      lines.name = 'StormRain';
      this.rainField = lines;
      this.scene.add(lines);
    },

    _respawnDrop(i, randomY) {
      const d = this.rainData;
      const o = i * 4;
      d[o] = randRange(Math.random, -52, 52);
      d[o + 1] = randomY ? randRange(Math.random, -20, 38) : randRange(Math.random, 34, 40);
      d[o + 2] = randRange(Math.random, -52, 52);
      d[o + 3] = randRange(Math.random, 1.1, 3.4);
    },

    _writeRainSegment(i) {
      const d = this.rainData, pos = this.rainPositions;
      const o = i * 4, p = i * 6;
      const x = d[o], y = d[o + 1], z = d[o + 2];
      const len = d[o + 3] * (1 + this.windNorm * 0.9);
      // Velocity direction: mostly down, shoved hard by the wind.
      const vx = this.windDirX * (0.25 + this.windNorm * 1.75);
      const vz = this.windDirZ * (0.25 + this.windNorm * 1.75);
      const vy = -1;
      const il = 1 / Math.hypot(vx, vy, vz);
      pos[p] = x;
      pos[p + 1] = y;
      pos[p + 2] = z;
      pos[p + 3] = x - vx * il * len;
      pos[p + 4] = y - vy * il * len;
      pos[p + 5] = z - vz * il * len;
    },

    _updateRain(dt, focus, camera) {
      if (!this.rainField) return;
      const visible = !this.sheltered && this.rain > 0.012;
      this.rainField.visible = visible;
      if (!visible) {
        this.rainActive = 0;
        this.rainGeo.setDrawRange(0, 0);
        this.rainMat.opacity = 0;
        return;
      }
      const cam = camera || (CC.Game && CC.Game.camera);
      const px = cam && cam.position ? cam.position.x : focus.x;
      const py = cam && cam.position ? cam.position.y : focus.y;
      const pz = cam && cam.position ? cam.position.z : focus.z;
      this.rainField.position.set(px, py, pz);

      const active = Math.max(0, Math.min(RAIN_MAX,
        Math.round(2000 + 1200 * clamp(this.rain, 0, 1))));
      this.rainActive = active;
      this.rainGeo.setDrawRange(0, active * 2);
      this.rainMat.opacity = clamp(this.rain * 0.82, 0, 0.82);

      const fall = (30 + this.windNorm * 20) * dt;
      const drift = this.windSpeed * 0.9 * dt;
      const d = this.rainData;
      for (let i = 0; i < active; i++) {
        const o = i * 4;
        d[o] += this.windDirX * drift;
        d[o + 1] -= fall;
        d[o + 2] += this.windDirZ * drift;
        if (d[o + 1] < -22 || d[o] < -58 || d[o] > 58 || d[o + 2] < -58 || d[o + 2] > 58) {
          this._respawnDrop(i, false);
        }
        this._writeRainSegment(i);
      }
      this.rainGeo.attributes.position.needsUpdate = true;
    },

    /* ------------------------------------------------------------------ */
    /* Surf / beach breakers                                              */
    /* ------------------------------------------------------------------ */

    _makeSurf() {
      this.surfTex = makeFoamTexture();
      const geo = new THREE.PlaneGeometry(1, 1, 1, 1);
      geo.rotateX(-Math.PI / 2);
      const fades = new Float32Array(SURF_MAX);
      geo.setAttribute('aFade', new THREE.InstancedBufferAttribute(fades, 1));
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: this.surfTex },
          uColor: { value: new THREE.Color(0xe4f1f8) },
          uOpacity: { value: 0.62 }
        },
        vertexShader: [
          'attribute float aFade;',
          'varying vec2 vUv;',
          'varying float vFade;',
          'varying vec3 vWorld;',
          'void main() {',
          '  vUv = uv;',
          '  vFade = aFade;',
          '  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);',
          '  vWorld = world.xyz;',
          '  gl_Position = projectionMatrix * viewMatrix * world;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform sampler2D uMap;',
          'uniform vec3 uColor;',
          'uniform float uOpacity;',
          'varying vec2 vUv;',
          'varying float vFade;',
          'varying vec3 vWorld;',
          'void main() {',
          '  vec2 uvT = vUv * vec2(2.2, 1.4);',
          '  float a = texture2D(uMap, uvT).r;',
          '  float edge = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x) *',
          '               smoothstep(0.0, 0.20, vUv.y) * smoothstep(1.0, 0.80, vUv.y);',
          '  a = step(0.44, a) * edge * vFade * uOpacity;',
          '  if (a < 0.02) discard;',
          '  vec3 col = floor(uColor * 31.0 + 0.5) / 31.0;',
          '  gl_FragColor = vec4(col, a);',
          '}'
        ].join('\n'),
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
      });
      const mesh = new THREE.InstancedMesh(geo, mat, SURF_MAX);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      geo.attributes.aFade.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.renderOrder = 3;
      mesh.name = 'StormSurfFoam';
      this.surfMesh = mesh;
      this.surfFades = fades;
      this.scene.add(mesh);

      for (let i = 0; i < SURF_MAX; i++) {
        this._surfBands.push({
          active: false, x: 0, z: 0, dirX: 0, dirZ: 1, yaw: 0,
          age: 0, life: 1, scaleX: 8, scaleZ: 3, fade: 0, speed: 1, seed: 0
        });
      }
    },

    _nearSurf(x, z, radius) {
      const r2 = radius * radius;
      for (let i = 0; i < this._surfBands.length; i++) {
        const b = this._surfBands[i];
        if (!b.active) continue;
        const dx = b.x - x, dz = b.z - z;
        if (dx * dx + dz * dz < r2) return true;
      }
      return false;
    },

    _spawnSurfBand(x, z, dirX, dirZ) {
      let band = null;
      for (let i = 0; i < this._surfBands.length; i++) {
        const b = this._surfBands[i];
        if (!b.active) { band = b; break; }
        if (!band || b.age / b.life > band.age / band.life) band = b;
      }
      if (!band) return;
      const storm = clamp(this.intensity, 0, 1);
      band.active = true;
      band.x = x; band.z = z;
      band.dirX = dirX; band.dirZ = dirZ;
      band.yaw = Math.atan2(dirX, dirZ);
      band.age = 0;
      band.life = randRange(Math.random, 1.5, 2.9) * (0.7 + storm * 0.5);
      band.scaleX = randRange(Math.random, 4.5, 9.5) * (0.8 + storm * 0.35);
      band.scaleZ = randRange(Math.random, 1.2, 2.6) * (0.8 + storm * 0.30);
      band.fade = 0;
      band.speed = randRange(Math.random, 0.65, 1.35) * (0.6 + storm * 1.4);
      band.seed = Math.random() * 10;
    },

    _updateSurf(dt, time, focus) {
      if (!this.surfMesh) return;
      const storm = clamp(this.intensity, 0, 1);
      this._surfScanTimer -= dt;
      if (this._surfScanTimer <= 0 && storm > 0.24 && CC.coast && CC.coast.isWater) {
        this._surfScanTimer = storm > 0.65 ? 0.22 : 0.42;
        const attempts = storm > 0.65 ? 16 : storm > 0.4 ? 10 : 5;
        const radius = 128;
        for (let n = 0; n < attempts; n++) {
          const a = Math.random() * Math.PI * 2;
          const r = 12 + Math.random() * radius;
          const x = focus.x + Math.cos(a) * r;
          const z = focus.z + Math.sin(a) * r;
          if (!CC.coast.isWater(x, z)) continue;
          // The river stays glassy in storms: no rolling ocean surf bands there.
          if (CC.coast.riverDepth && CC.coast.riverDepth(x, z) < 14) continue;
          const dw = CC.coast.distanceToWater(x, z);
          if (dw > -0.4 || dw < -42) continue;
          const terrain = surfaceAt(x, z);
          const depth = seaLevel() - terrain;
          if (depth < 0.12 || depth > 3.5) continue;
          if (this._nearSurf(x, z, 7.5)) continue;
          // Distance-to-water gradient points inland; surf rolls that way.
          const e = 2.5;
          const gx = CC.coast.distanceToWater(x + e, z) - CC.coast.distanceToWater(x - e, z);
          const gz = CC.coast.distanceToWater(x, z + e) - CC.coast.distanceToWater(x, z - e);
          const gl = Math.hypot(gx, gz) || 1;
          this._spawnSurfBand(x, z, gx / gl, gz / gl);
        }
      }

      let n = 0;
      const dummy = TMP_DUMMY;
      for (let i = 0; i < this._surfBands.length; i++) {
        const b = this._surfBands[i];
        if (!b.active) continue;
        b.age += dt;
        const u = clamp(b.age / b.life, 0, 1);
        if (u >= 1) { b.active = false; continue; }

        // Ride the surface and push up the beach.
        b.x += b.dirX * b.speed * dt;
        b.z += b.dirZ * b.speed * dt;
        const dry = CC.coast && CC.coast.distanceToWater ? CC.coast.distanceToWater(b.x, b.z) : -1;
        if (dry > 0.6) { b.active = false; continue; }

        const waveY = this.getWaveHeightAt(b.x, b.z, time);
        const normal = this.getWaveNormalAt(b.x, b.z, time, undefined, TMP_NORMAL);
        if (normal.y < 0.55) {
          normal.y = 0.55;
          const nl = Math.hypot(normal.x, normal.y, normal.z) || 1;
          normal.x /= nl; normal.y /= nl; normal.z /= nl;
        }
        const env = Math.sin(Math.PI * Math.min(1, u * 1.08));
        b.fade = clamp(env * (0.45 + storm * 0.45), 0, 0.9);
        const sx = b.scaleX * (0.78 + 0.28 * u);
        const sz = b.scaleZ * (0.65 + 0.75 * u);
        dummy.position.set(b.x, waveY + 0.09, b.z);
        dummy.quaternion.setFromUnitVectors(WORLD_UP, normal);
        dummy.rotateY(b.yaw);
        dummy.scale.set(sx, 1, sz);
        dummy.updateMatrix();
        this.surfMesh.setMatrixAt(n, dummy.matrix);
        this.surfFades[n] = b.fade;
        n++;

        // Pixel sea-spray puffs where the crest folds over.
        if (storm > 0.38 && u > 0.12 && u < 0.72 && Math.random() < dt * (3.5 + storm * 6)) {
          if (CC.World && CC.World.particles) {
            const opts = {
              spread: 1.2 + storm * 1.2,
              rise: 1.2 + storm * 1.8,
              vy: 1.2 + storm * 2.2,
              vxz: 0.8 + storm * 1.6,
              life: 0.7 + storm * 0.5,
              vx: b.dirX * 1.8,
              vz: b.dirZ * 1.8
            };
            CC.World.particles.spawn(b.x, waveY + 0.35, b.z,
              storm > 0.7 ? 3 : 2, 0xdbeeff, 0.7 + storm * 0.8, opts);
          }
        }
      }
      this._surfActive = n;
      this.surfMesh.count = n;
      this.surfMesh.visible = n > 0;
      if (n > 0) {
        this.surfMesh.instanceMatrix.needsUpdate = true;
        this.surfMesh.geometry.attributes.aFade.needsUpdate = true;
      }
    },

    /* ------------------------------------------------------------------ */
    /* Lightning & thunder                                                */
    /* ------------------------------------------------------------------ */

    _makeLightningLight() {
      this.flashLight = new THREE.DirectionalLight(0xdfeaff, 0);
      this.flashLight.name = 'StormLightningFlash';
      this.flashLight.target = new THREE.Object3D();
      this.scene.add(this.flashLight);
      this.scene.add(this.flashLight.target);
    },

    _updateLightning(dt, focus) {
      this._lightningTimer -= dt;
      if (!this.sheltered && this.intensity > 0.5 && this._lightningTimer <= 0) {
        this._strike(focus);
        const rate = lerp(13, 3.6, clamp((this.intensity - 0.5) / 0.5, 0, 1));
        this._lightningTimer = rate * randRange(Math.random, 0.65, 1.45);
      }

      let flash = 0;
      if (this.sheltered) {
        this._pulses.length = 0;
      } else {
        for (let i = this._pulses.length - 1; i >= 0; i--) {
          const p = this._pulses[i];
          if (p.delay > 0) {
            p.delay -= dt;
            continue;
          }
          if (p.life > 0) {
            p.life -= dt;
            const k = Math.max(0, p.life / p.maxLife);
            flash = Math.max(flash, p.amp * k * k);
          }
          if (p.life <= 0) this._pulses.splice(i, 1);
        }
      }
      this.flash = flash;

      if (this.flashLight) {
        this.flashLight.intensity = this.sheltered ? 0 : flash * 3.4;
        const fx = focus.x, fy = focus.y, fz = focus.z;
        this.flashLight.position.set(fx + 40, fy + 120, fz + 30);
        this.flashLight.target.position.set(fx, fy, fz);
        this.flashLight.target.updateMatrixWorld();
      }
    },

    _strike(focus) {
      const w = CC.Weather;
      if (w && w.ready && w.strikeBolt) {
        try { w.strikeBolt(focus.x, focus.z); } catch (e) {}
      }
      // Double-flash: a hard white pulse followed by a slightly dimmer echo.
      this._pulses.push({ delay: 0, life: 0.24, maxLife: 0.24, amp: 1.0 });
      this._pulses.push({ delay: 0.085, life: 0.20, maxLife: 0.20, amp: 0.72 });
      if (this.intensity > 0.8) {
        this._pulses.push({ delay: 0.23, life: 0.14, maxLife: 0.14, amp: 0.42 });
      }
      if (CC.Audio && CC.Audio.thunder) {
        const delay = 220 + Math.random() * 1900;
        window.setTimeout(function () {
          if (CC.Audio && CC.Audio.thunder) CC.Audio.thunder();
        }, delay);
      }
    },

    /* ------------------------------------------------------------------ */
    /* Moored / static vessel buoyancy                                    */
    /* ------------------------------------------------------------------ */

    /**
     * Register a moored or static vessel for four-point wave buoyancy.
     * options: halfLength, halfWidth, forwardAxis ('z' default, 'x'),
     * centerOffsetY, stiffness, buoyancyFactor, maxDepth, verticalDamping,
     * pitchStiffness, rollStiffness, angularDamping.
     */
    registerFloatingBody(object3D, options) {
      if (!object3D) return null;
      const body = {
        object: object3D,
        halfLength: Math.max(0.5, Number(options && options.halfLength) || 4),
        halfWidth: Math.max(0.3, Number(options && options.halfWidth) || 1.5),
        forwardAxis: options && options.forwardAxis === 'x' ? 'x' : 'z',
        centerOffsetY: options && options.centerOffsetY != null ? Number(options.centerOffsetY) : 0,
        stiffness: options && options.stiffness != null ? Number(options.stiffness) : 26,
        buoyancyFactor: options && options.buoyancyFactor != null ? Number(options.buoyancyFactor) : 2.2,
        maxDepth: options && options.maxDepth != null ? Number(options.maxDepth) : 1.2,
        verticalDamping: options && options.verticalDamping != null ? Number(options.verticalDamping) : 4.5,
        pitchStiffness: options && options.pitchStiffness != null ? Number(options.pitchStiffness) : 3.2,
        rollStiffness: options && options.rollStiffness != null ? Number(options.rollStiffness) : 3.2,
        angularDamping: options && options.angularDamping != null ? Number(options.angularDamping) : 3.4,
        vy: 0,
        angX: 0,
        angZ: 0,
        prevVy: 0,
        submersion: 0,
        sprayTimer: 0
      };
      this._floatingBodies.push(body);
      if (CC.Details) {
        if (!CC.Details.floatingBodies) CC.Details.floatingBodies = [];
        CC.Details.floatingBodies.push(object3D);
      }
      return body;
    },

    _updateFloatingBodies(dt, time) {
      for (let i = 0; i < this._floatingBodies.length; i++) {
        this._applyFloatingBody(this._floatingBodies[i], dt, time);
      }
    },

    _applyFloatingBody(body, dt, time) {
      const obj = body.object;
      if (!obj || !obj.position) return;
      obj.updateWorldMatrix(true, false);
      obj.getWorldPosition(TMP_POS);
      obj.getWorldQuaternion(TMP_QUAT);

      if (body.forwardAxis === 'x') {
        TMP_FWD.set(1, 0, 0).applyQuaternion(TMP_QUAT);
        TMP_RIGHT.set(0, 0, 1).applyQuaternion(TMP_QUAT);
      } else {
        TMP_FWD.set(0, 0, 1).applyQuaternion(TMP_QUAT);
        TMP_RIGHT.set(1, 0, 0).applyQuaternion(TMP_QUAT);
      }
      TMP_FWD.y = 0;
      TMP_RIGHT.y = 0;
      if (TMP_FWD.lengthSq() < 1e-6) TMP_FWD.set(0, 0, 1);
      if (TMP_RIGHT.lengthSq() < 1e-6) TMP_RIGHT.set(1, 0, 0);
      TMP_FWD.normalize();
      TMP_RIGHT.normalize();

      const L = body.halfLength, W = body.halfWidth;
      const cx = TMP_POS.x, cz = TMP_POS.z;
      const fx = TMP_FWD.x * L, fz = TMP_FWD.z * L;
      const rx = TMP_RIGHT.x * W, rz = TMP_RIGHT.z * W;
      const fr = this.getWaveHeightAt(cx + fx + rx, cz + fz + rz, time);
      const fl = this.getWaveHeightAt(cx + fx - rx, cz + fz - rz, time);
      const br = this.getWaveHeightAt(cx - fx + rx, cz - fz + rz, time);
      const bl = this.getWaveHeightAt(cx - fx - rx, cz - fz - rz, time);
      const front = (fr + fl) * 0.5;
      const back = (br + bl) * 0.5;
      const right = (fr + br) * 0.5;
      const left = (fl + bl) * 0.5;
      const avgWater = (fr + fl + br + bl) * 0.25;

      if (dt <= 0) {
        obj.position.y += avgWater - TMP_POS.y;
        return;
      }

      const centerY = TMP_POS.y + body.centerOffsetY;
      const depth = avgWater - centerY;
      const submerged = clamp(depth / Math.max(0.2, body.maxDepth), 0, 1);
      const prevVy = body.vy;
      if (depth > 0.01) {
        body.vy += (depth * body.stiffness * body.buoyancyFactor - 9.8) * dt;
        body.vy -= body.vy * body.verticalDamping * submerged * dt;
      } else {
        body.vy -= 9.8 * dt;
      }
      body.vy = clamp(body.vy, -9, 9);
      body.prevVy = prevVy;
      body.submersion = submerged;
      obj.position.y += body.vy * dt;

      // Target pitch/roll from the four corner heights. Heavy hulls use low
      // stiffness and high damping so they ride deep swells without jitter.
      let targetPitch, targetRoll;
      if (body.forwardAxis === 'x') {
        targetPitch = Math.atan2(front - back, 2 * L) * submerged;
        targetRoll = -Math.atan2(right - left, 2 * W) * submerged;
        body.angZ += ((targetPitch - obj.rotation.z) * body.pitchStiffness - body.angZ * body.angularDamping) * dt;
        body.angX += ((targetRoll - obj.rotation.x) * body.rollStiffness - body.angX * body.angularDamping) * dt;
        obj.rotation.z = clamp(obj.rotation.z + body.angZ * dt, -0.32, 0.32);
        obj.rotation.x = clamp(obj.rotation.x + body.angX * dt, -0.32, 0.32);
      } else {
        targetPitch = -Math.atan2(front - back, 2 * L) * submerged;
        targetRoll = Math.atan2(right - left, 2 * W) * submerged;
        body.angX += ((targetPitch - obj.rotation.x) * body.pitchStiffness - body.angX * body.angularDamping) * dt;
        body.angZ += ((targetRoll - obj.rotation.z) * body.rollStiffness - body.angZ * body.angularDamping) * dt;
        obj.rotation.x = clamp(obj.rotation.x + body.angX * dt, -0.32, 0.32);
        obj.rotation.z = clamp(obj.rotation.z + body.angZ * dt, -0.32, 0.32);
      }

      // A hard landing after a crest can throw a little spray.
      body.sprayTimer = (body.sprayTimer || 0) - dt;
      if (body.sprayTimer <= 0 && submerged > 0.18 && prevVy < -1.8 &&
          this.intensity > 0.4 && CC.World && CC.World.particles) {
        const cam = CC.Game && CC.Game.camera;
        const dx = cam ? TMP_POS.x - cam.position.x : 0;
        const dz = cam ? TMP_POS.z - cam.position.z : 0;
        if (dx * dx + dz * dz < 220 * 220) {
          CC.World.particles.spawn(TMP_POS.x + fx, avgWater + 0.4, TMP_POS.z + fz,
            2, 0xdbeeff, 0.6 + this.intensity * 0.8);
          body.sprayTimer = 0.16;
        }
      }
    },

    /** Stateless four-point hull pose helper for refinery / custom vessels. */
    sampleHullPose(x, z, time, halfLength, halfWidth, forwardX, forwardZ, stormIntensity) {
      const fl = Math.hypot(forwardX, forwardZ) || 1;
      const fx = forwardX / fl, fz = forwardZ / fl;
      const rx = fz, rz = -fx;
      const L = halfLength, W = halfWidth;
      const fr = this.getWaveHeightAt(x + fx * L + rx * W, z + fz * L + rz * W, time, stormIntensity);
      const flh = this.getWaveHeightAt(x + fx * L - rx * W, z + fz * L - rz * W, time, stormIntensity);
      const br = this.getWaveHeightAt(x - fx * L + rx * W, z - fz * L + rz * W, time, stormIntensity);
      const bl = this.getWaveHeightAt(x - fx * L - rx * W, z - fz * L - rz * W, time, stormIntensity);
      const front = (fr + flh) * 0.5;
      const back = (br + bl) * 0.5;
      const right = (fr + br) * 0.5;
      const left = (flh + bl) * 0.5;
      return {
        y: (fr + flh + br + bl) * 0.25,
        pitch: -Math.atan2(front - back, 2 * L),
        roll: Math.atan2(right - left, 2 * W)
      };
    },

    dispose() {
      if (this.rainField && this.rainField.parent) this.rainField.parent.remove(this.rainField);
      if (this.surfMesh && this.surfMesh.parent) this.surfMesh.parent.remove(this.surfMesh);
      if (this.flashLight && this.flashLight.parent) this.flashLight.parent.remove(this.flashLight);
      if (this.flashLight && this.flashLight.target && this.flashLight.target.parent) {
        this.flashLight.target.parent.remove(this.flashLight.target);
      }
      this.ready = false;
    }
  };
})();
