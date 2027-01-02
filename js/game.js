/* Coastal Cruise - renderer, input, cameras, HUD, challenges, audio and main loop. */
(function () {
  'use strict';

  const CC = window.CC;
  const C = CC.C, U = CC.util;

  /* ---------- audio: engine, weather, procedural + file-backed radio ---------- */
  const VOLUME_KEY = 'cc.audio.volumes';
  // Bundled MP3s are the only in-game radio. The old WebAudio chiptune fallback
  // stays in the file for reference but is never allowed to make sound.
  const SYNTH_RADIO_ENABLED = false;
  function storedVolumes() {
    try {
      const value = JSON.parse(localStorage.getItem(VOLUME_KEY) || 'null');
      return value && typeof value === 'object' ? value : {};
    } catch (e) { return {}; }
  }
  function normalizeVolume(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? U.clamp(n, 0, 1) : fallback;
  }

  const RADIO_DEFS = (CC.radioStationDefs && CC.radioStationDefs.length ? CC.radioStationDefs : [
    { name: 'COASTAL FM', files: [], fallback: 'chill' },
    { name: 'CRUISE 101', files: [], fallback: 'cruise' },
    { name: 'ISLAND WAVE', files: [], fallback: 'island' },
    { name: 'MOONLIGHT', files: [], fallback: 'night' },
    { name: 'RADIO OFF', files: [], fallback: 'silent', off: true }
  ]);

  // Legacy synth styles; ignored while SYNTH_RADIO_ENABLED is false.
  const MUSIC_STYLES = {
    chill: {
      chords: [[48, 52, 55, 59, 64, 67], [45, 48, 52, 55, 60, 64],
        [41, 45, 48, 52, 57, 60], [43, 47, 50, 55, 59, 62]],
      arp: [0, 2, 4, 3, 5, 4, 2, 3], tempo: 0.26,
      bass: -12, lead: 12, bassVol: 0.16, leadVol: 0.075, harmonyVol: 0.045,
      bassWave: 'triangle', leadWave: 'sine'
    },
    cruise: {
      chords: [[45, 48, 52, 55, 60, 64], [41, 45, 48, 52, 57, 60],
        [48, 52, 55, 59, 64, 67], [43, 47, 50, 55, 59, 62]],
      arp: [0, 2, 4, 5, 4, 2, 3, 4], tempo: 0.19,
      bass: -12, lead: 12, bassVol: 0.2, leadVol: 0.07, harmonyVol: 0.03,
      bassWave: 'square', leadWave: 'triangle'
    },
    island: {
      chords: [[50, 53, 57, 60, 65, 69], [43, 47, 50, 53, 59, 62],
        [48, 52, 55, 59, 64, 67], [45, 49, 52, 55, 61, 64]],
      arp: [0, 2, 3, 5, 3, 2, 4, 3], tempo: 0.22,
      bass: -12, lead: 24, bassVol: 0.13, leadVol: 0.06, harmonyVol: 0.04,
      bassWave: 'sine', leadWave: 'sine'
    },
    night: {
      chords: [[45, 48, 52, 55, 59, 64], [41, 45, 48, 52, 57, 60],
        [48, 52, 55, 59, 64, 67], [40, 43, 47, 50, 55, 59]],
      arp: [0, 3, 5, 4, 2, 3, 5, 4], tempo: 0.34,
      bass: -12, lead: 12, bassVol: 0.14, leadVol: 0.055, harmonyVol: 0.05,
      bassWave: 'sine', leadWave: 'triangle'
    },
    retro: {
      chords: [[43, 50, 55, 58, 62, 65], [39, 46, 51, 55, 58, 62],
        [41, 48, 53, 57, 60, 65], [38, 45, 50, 53, 57, 62]],
      arp: [0, 2, 3, 5, 4, 2, 3, 1], tempo: 0.28,
      bass: -12, lead: 24, bassVol: 0.22, leadVol: 0.06, harmonyVol: 0.04,
      bassWave: 'square', leadWave: 'triangle'
    },
    country: {
      chords: [[45, 49, 52, 57, 61, 64], [43, 47, 50, 55, 59, 62],
        [41, 45, 48, 53, 57, 60], [43, 47, 50, 57, 60, 64]],
      arp: [0, 2, 4, 3, 5, 4, 2, 4], tempo: 0.23,
      bass: -12, lead: 12, bassVol: 0.18, leadVol: 0.08, harmonyVol: 0.03,
      bassWave: 'triangle', leadWave: 'square'
    },
    pulse: {
      chords: [[40, 47, 52, 56, 59, 64], [36, 43, 48, 52, 55, 60],
        [38, 45, 50, 53, 57, 62], [35, 42, 47, 50, 54, 59]],
      arp: [0, 1, 2, 3, 4, 5, 4, 3], tempo: 0.15,
      bass: -12, lead: 24, bassVol: 0.2, leadVol: 0.07, harmonyVol: 0.03,
      bassWave: 'sawtooth', leadWave: 'sawtooth'
    },
    talk: {
      chords: [[40, 47, 52, 55], [38, 45, 50, 53], [36, 43, 48, 52], [38, 45, 50, 55]],
      arp: [0, 0, 2, 0, 3, 0, 1, 0], tempo: 0.42,
      bass: -12, lead: 12, bassVol: 0.11, leadVol: 0.025, harmonyVol: 0.02,
      bassWave: 'sine', leadWave: 'square'
    },
    sports: {
      chords: [[43, 47, 50, 55, 59, 62], [41, 45, 48, 53, 57, 60],
        [45, 49, 52, 57, 61, 64], [40, 43, 47, 52, 55, 59]],
      arp: [0, 2, 3, 2, 5, 4, 2, 1], tempo: 0.19,
      bass: -12, lead: 24, bassVol: 0.19, leadVol: 0.075, harmonyVol: 0.035,
      bassWave: 'square', leadWave: 'sawtooth'
    },
    oldies: {
      chords: [[48, 52, 55, 59, 64, 67], [45, 49, 52, 57, 61, 64],
        [43, 47, 50, 55, 59, 62], [45, 49, 52, 57, 61, 64]],
      arp: [0, 2, 4, 3, 5, 4, 2, 1], tempo: 0.22,
      bass: -12, lead: 12, bassVol: 0.17, leadVol: 0.085, harmonyVol: 0.045,
      bassWave: 'triangle', leadWave: 'sine'
    }
  };

  const Audio = (CC.Audio = {
    ctx: null,
    ready: false,
    volumes: Object.assign({ master: 0.85, music: 0.7, sfx: 0.85 }, storedVolumes()),
    radio: {
      index: 0, audio: null, source: 'silent', token: 0,
      suspendedForPedestrian: false, lastOnIndex: -1
    },
    musicOn: false,
    musicStep: 0,
    musicNext: 0,
    musicTimer: null,

    unlock() {
      // Call from a real user gesture (keydown / pointerdown / button click).
      // Firefox enforces autoplay permission much more strictly than Chrome,
      // so a delayed radio .play() can be rejected until the next gesture.
      this.init();
      if (this.ctx && this.ctx.state === 'suspended' && this.ctx.resume) {
        this.ctx.resume().catch(function () {});
      }
      if (this.radio && this.radio.needsGesture && this.musicOn && this.radioAllowed()) {
        const idx = this.radio.pendingIndex != null ? this.radio.pendingIndex : this.radio.index;
        this.radio.needsGesture = false;
        this.radio.pendingIndex = null;
        this.tryRadioStation(idx, false, true);
      }
    },
    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended' && this.ctx.resume) {
          this.ctx.resume().catch(function () {});
        }
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const saved = this.volumes;
      this.volumes = {
        master: normalizeVolume(saved.master, 0.85),
        music: normalizeVolume(saved.music, 0.7),
        sfx: normalizeVolume(saved.sfx, 0.85)
      };
      const ctx = (this.ctx = new AC());
      this.master = ctx.createGain();
      this.master.gain.value = this.volumes.master;
      this.master.connect(ctx.destination);

      // Game sounds (engine, surf, horns, weather) use their own volume bus.
      this.sfxGain = ctx.createGain();
      this.sfxGain.gain.value = this.volumes.sfx;
      this.sfxGain.connect(this.master);

      // Synthesized radio bus (works from file:// with no audio files).
      this.musicGain = ctx.createGain();
      this.musicGain.gain.value = 0;
      this.musicGain.connect(this.master);

      this.filter = ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 1400;
      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0;
      this.filter.connect(this.engineGain);
      this.engineGain.connect(this.sfxGain);

      this.osc = ctx.createOscillator();
      this.osc.type = 'sawtooth';
      this.osc.frequency.value = 70;
      this.sub = ctx.createOscillator();
      this.sub.type = 'sine';
      this.sub.frequency.value = 35;
      this.subGain = ctx.createGain();
      this.subGain.gain.value = 0.35;
      this.osc.connect(this.filter);
      this.sub.connect(this.subGain);
      this.subGain.connect(this.filter);
      this.osc.start(); this.sub.start();

      // Shared noise sample for surf, off-road rumble, rain and thunder.
      const len = ctx.sampleRate * 2;
      const buf = (this.noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate));
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.5;

      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'lowpass'; bp.frequency.value = 420;
      const ambGain = ctx.createGain();
      ambGain.gain.value = 0.028;
      src.connect(bp); bp.connect(ambGain); ambGain.connect(this.sfxGain);
      src.start();

      const rough = ctx.createBufferSource();
      rough.buffer = buf; rough.loop = true;
      const rbp = ctx.createBiquadFilter();
      rbp.type = 'bandpass'; rbp.frequency.value = 260; rbp.Q.value = 0.7;
      this.roughGain = ctx.createGain();
      this.roughGain.gain.value = 0;
      rough.connect(rbp); rbp.connect(this.roughGain); this.roughGain.connect(this.sfxGain);
      rough.start();

      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = buf; rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'highpass'; rainFilter.frequency.value = 900;
      this.rainGain = ctx.createGain();
      this.rainGain.gain.value = 0;
      rainSrc.connect(rainFilter); rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.sfxGain);
      rainSrc.start();

      // Low, whooshing wind bed that rises with the storm.
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = buf; windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass'; windFilter.frequency.value = 360; windFilter.Q.value = 0.55;
      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0;
      windSrc.connect(windFilter); windFilter.connect(this.windGain);
      this.windGain.connect(this.sfxGain);
      windSrc.start();

      this.ready = true;
      this.setVehicle(this.spec || CC.vehicleSpecs.motorcycle);
      this.applyRadioVolume();
    },

    /* ---------- volume settings ---------- */
    setMasterVolume(value) {
      this.volumes.master = U.clamp(Number(value) || 0, 0, 1);
      if (this.master) this.master.gain.setTargetAtTime(this.volumes.master, this.ctx.currentTime, 0.05);
      this.applyRadioVolume();
      this.saveVolumes();
      updateVolumeUI();
    },
    setMusicVolume(value) {
      this.volumes.music = U.clamp(Number(value) || 0, 0, 1);
      this.applyRadioVolume();
      if (SYNTH_RADIO_ENABLED && this.ready && this.musicOn && this.radio.source === 'procedural') {
        this.musicGain.gain.setTargetAtTime(0.42 * this.volumes.music, this.ctx.currentTime, 0.08);
      }
      this.saveVolumes();
      updateVolumeUI();
    },
    setSfxVolume(value) {
      this.volumes.sfx = U.clamp(Number(value) || 0, 0, 1);
      if (this.sfxGain) this.sfxGain.gain.setTargetAtTime(this.volumes.sfx, this.ctx.currentTime, 0.05);
      this.saveVolumes();
      updateVolumeUI();
    },
    saveVolumes() {
      try { localStorage.setItem(VOLUME_KEY, JSON.stringify(this.volumes)); } catch (e) {}
    },
    applyRadioVolume(audio) {
      const el = audio || (this.radio && this.radio.audio);
      if (!el) return;
      const station = RADIO_DEFS[this.radio.index] || {};
      el.volume = U.clamp(this.volumes.master * this.volumes.music * (station.volume || 1), 0, 1);
    },

    setVehicle(spec) {
      const wasPedestrian = !!(this.spec && this.spec.pedestrian);
      this.spec = spec;
      if (!this.ready) return;
      const now = this.ctx.currentTime;
      if (spec.pedestrian) {
        // On foot the engine and any chiptune radio tail must stop at once;
        // footsteps are the only locomotion sound while walking.
        this.targetGain = 0;
        this.engineGain.gain.cancelScheduledValues(now);
        this.engineGain.gain.setValueAtTime(0, now);
        this.roughGain.gain.cancelScheduledValues(now);
        this.roughGain.gain.setValueAtTime(0, now);
        // Keep one-shot SFX (weapon fire, impacts, sirens) audible on foot;
        // only engine, radio and ambience are silenced in pedestrian mode.
        this.sfxGain.gain.cancelScheduledValues(now);
        this.sfxGain.gain.setValueAtTime(this.volumes.sfx, now);
        this.musicGain.gain.cancelScheduledValues(now);
        this.musicGain.gain.setValueAtTime(0, now);
        this.rainGain.gain.cancelScheduledValues(now);
        this.rainGain.gain.setValueAtTime(0, now);
        this.windGain.gain.cancelScheduledValues(now);
        this.windGain.gain.setValueAtTime(0, now);
        this._lastWalkPhase = null;
        this._footSide = false;
        if (this.musicOn && !this.radio.suspendedForPedestrian) {
          this.radio.suspendedForPedestrian = true;
          this.pauseProcedural();
          this.stopRadioAudio();
          updateAudioUI();
        }
        return;
      }
      if (wasPedestrian && this.radio.suspendedForPedestrian) {
        this.radio.suspendedForPedestrian = false;
        if (this.musicOn) this.tryRadioStation(this.radio.index, false);
      }
      if (wasPedestrian) {
        this.sfxGain.gain.cancelScheduledValues(now);
        this.sfxGain.gain.setValueAtTime(this.volumes.sfx, now);
      }
      const a = spec.audio;
      this.osc.type = a.wave;
      this.base = a.base;
      this.mult = a.mult;
      this.targetGain = a.gain;
      this.filter.frequency.setTargetAtTime(a.filter, now, 0.1);
    },
    update(speed, throttle, boost, surface) {
      if (!this.ready) return;
      const now = this.ctx.currentTime;
      if (this.spec && this.spec.pedestrian) {
        this.engineGain.gain.cancelScheduledValues(now);
        this.engineGain.gain.setValueAtTime(0, now);
        this.roughGain.gain.cancelScheduledValues(now);
        this.roughGain.gain.setValueAtTime(0, now);
        this.sfxGain.gain.setTargetAtTime(this.volumes.sfx, now, 0.05);
        return;
      }
      const abs = Math.abs(speed);
      const freq = this.base + abs * this.mult + (boost && !(this.spec && this.spec.water) ? 18 : 0);
      this.osc.frequency.setTargetAtTime(freq, now, 0.06);
      this.sub.frequency.setTargetAtTime(freq * 0.5, now, 0.06);
      const load = throttle > 0 ? 1 : throttle < 0 ? 0.35 : 0.55;
      const g = this.targetGain * (0.35 + load * 0.65) * U.clamp(0.35 + abs / 18, 0, 1.25);
      this.engineGain.gain.setTargetAtTime(g, now, 0.07);
      const rough = (surface === 'sand' || surface === 'grass' || surface === 'gravel' || surface === 'dirt') ?
        U.clamp(abs / 40, 0, 1) * 0.085 : 0;
      this.roughGain.gain.setTargetAtTime(rough, now, 0.1);
    },

    // A short filtered noise burst: soft thump on paving, scuffier on sand or
    // grass, brighter on boardwalk. Alternating the filter slightly gives the
    // two feet distinct sounds without needing any audio files.
    footstep(surface, strength) {
      if (!this.ready || !this.noiseBuffer || !this.spec || !this.spec.pedestrian) return;
      const ctx = this.ctx, now = ctx.currentTime;
      const s = String(surface || 'paved');
      let freq = 1500;
      if (s === 'sand') freq = 760;
      else if (s === 'grass' || s === 'marsh') freq = 620;
      else if (s === 'gravel' || s === 'dirt') freq = 1050;
      else if (s === 'boardwalk') freq = 1900;
      else if (s === 'water') freq = 2400;
      this._footSide = !this._footSide;
      freq *= this._footSide ? 1.06 : 0.95;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass'; band.frequency.value = freq; band.Q.value = 0.8;
      const g = ctx.createGain();
      const peak = 0.045 * U.clamp(strength, 0.15, 1.2) *
        (s === 'sand' || s === 'grass' || s === 'marsh' ? 0.7 : 1);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
      src.connect(band); band.connect(g); g.connect(this.sfxGain);
      src.start(now); src.stop(now + 0.1);
    },

    // Called once per simulated frame. The walker's own walkPhase drives the
    // cadence, so steps line up with the leg animation and stop immediately
    // when the pedestrian stops, swims, or enters a vehicle.
    updateFootsteps(dt, walker, surface) {
      if (!this.ready || !this.spec || !this.spec.pedestrian) return;
      // Pedestrian mode is intentionally silent; no footsteps or locomotion noise.
      return;
      if (!walker || !walker.isPedestrian || walker.isSwimming ||
          surface === 'swimming' || surface === 'diving') return;
      const speed = Math.abs(walker.speed || 0);
      if (speed < 0.75) { this._lastWalkPhase = walker.walkPhase || 0; return; }
      const phase = walker.walkPhase || 0;
      const prev = this._lastWalkPhase == null ? phase : this._lastWalkPhase;
      this._lastWalkPhase = phase;
      if (Math.floor(phase / Math.PI) <= Math.floor(prev / Math.PI)) return;
      const top = this.spec.maxSpeed * (this.spec.boost || 1);
      this.footstep(surface, 0.5 + 0.5 * U.clamp(speed / top, 0, 1));
    },
    setRain(amount) {
      if (!this.ready || !this.rainGain) return;
      this.rainGain.gain.setTargetAtTime(U.clamp(Number(amount) || 0, 0, 1) * 0.075, this.ctx.currentTime, 0.2);
    },
    setWind(amount) {
      if (!this.ready || !this.windGain) return;
      this.windGain.gain.setTargetAtTime(U.clamp(Number(amount) || 0, 0, 1) * 0.08, this.ctx.currentTime, 0.35);
    },
    siren() {
      if (!this.ready || !this.noiseBuffer) return;
      const ctx = this.ctx, now = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(620, now);
      o.frequency.linearRampToValueAtTime(880, now + 0.35);
      o.frequency.linearRampToValueAtTime(620, now + 0.7);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass'; filter.frequency.value = 900; filter.Q.value = 3;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.055, now + 0.08);
      g.gain.setValueAtTime(0.055, now + 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);
      o.connect(filter); filter.connect(g); g.connect(this.sfxGain);
      o.start(now); o.stop(now + 0.8);
    },
    gunshot() {
      if (!this.ready || !this.noiseBuffer) return;
      const ctx = this.ctx, now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const high = ctx.createBiquadFilter();
      high.type = 'highpass'; high.frequency.value = 900;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.075, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
      src.connect(high); high.connect(g); g.connect(this.sfxGain);
      src.start(now); src.stop(now + 0.15);
    },
    explosion() {
      if (!this.ready || !this.noiseBuffer) return;
      const ctx = this.ctx, now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer; src.loop = true;
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass'; low.frequency.setValueAtTime(1400, now);
      low.frequency.exponentialRampToValueAtTime(120, now + 0.9);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.34, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
      src.connect(low); low.connect(g); g.connect(this.sfxGain);
      src.start(now); src.stop(now + 1.15);
      const boom = ctx.createOscillator();
      boom.type = 'sine';
      boom.frequency.setValueAtTime(95, now);
      boom.frequency.exponentialRampToValueAtTime(32, now + 0.55);
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.0001, now);
      bg.gain.exponentialRampToValueAtTime(0.22, now + 0.02);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
      boom.connect(bg); bg.connect(this.sfxGain);
      boom.start(now); boom.stop(now + 0.65);
    },
    thunder() {
      if (!this.ready || !this.noiseBuffer) return;
      const ctx = this.ctx, now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer; src.loop = true;
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass'; low.frequency.value = 180;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.2, now + 0.07);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
      src.connect(low); low.connect(g); g.connect(this.sfxGain);
      src.start(now); src.stop(now + 1.55);
    },
    /** Crackling electrical arc at the power station; volume 0..1 from distance. */
    powerArc(volume) {
      if (!this.ready || !this.noiseBuffer) return;
      const level = U.clamp(Number(volume) || 0, 0, 1) * 0.32;
      if (level < 0.002) return;
      const ctx = this.ctx, now = ctx.currentTime;
      const dur = 0.16 + Math.random() * 0.2;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer; src.loop = true;
      src.playbackRate.value = 0.85 + Math.random() * 0.55;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 700 + Math.random() * 500;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 2200 + Math.random() * 1600; bp.Q.value = 0.75;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      const pops = 5 + Math.floor(Math.random() * 4);
      for (let i = 0; i < pops; i++) {
        const t = now + (i / pops) * dur * 0.9 + Math.random() * 0.012;
        const p = level * (0.4 + Math.random() * 0.6);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(Math.max(0.001, p), t + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.012 + Math.random() * 0.024);
      }
      g.gain.setValueAtTime(0.0001, now + dur + 0.02);
      src.connect(hp); hp.connect(bp); bp.connect(g); g.connect(this.sfxGain);
      src.start(now); src.stop(now + dur + 0.05);
      // Low buzzing hum under the crackle.
      const buzz = ctx.createOscillator();
      buzz.type = 'sawtooth';
      buzz.frequency.setValueAtTime(90 + Math.random() * 55, now);
      buzz.frequency.exponentialRampToValueAtTime(45 + Math.random() * 25, now + dur);
      const bf = ctx.createBiquadFilter();
      bf.type = 'bandpass'; bf.frequency.value = 420; bf.Q.value = 1.5;
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.0001, now);
      bg.gain.exponentialRampToValueAtTime(Math.max(0.001, level * 0.32), now + 0.012);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.95);
      buzz.connect(bf); bf.connect(bg); bg.connect(this.sfxGain);
      buzz.start(now); buzz.stop(now + dur + 0.02);
    },
    honk(vol) {
      if (!this.ready || !this.ctx || !this.sfxGain) return;
      const ctx = this.ctx, now = ctx.currentTime;
      const level = 0.085 * U.clamp(Number(vol) || 1, 0, 1) * (this.volumes && this.volumes.sfx != null ? this.volumes.sfx : 1);
      if (level <= 0.0005) return;
      const out = ctx.createGain();
      out.gain.setValueAtTime(0.0001, now);
      out.gain.exponentialRampToValueAtTime(level, now + 0.012);
      out.gain.setValueAtTime(level, now + 0.24);
      out.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 620;
      band.Q.value = 0.85;
      // Two slightly detuned square/saw voices give a cheap PSX car horn.
      [0, 1].forEach(function (i) {
        const o = ctx.createOscillator();
        o.type = i ? 'square' : 'sawtooth';
        o.frequency.setValueAtTime(i ? 523.25 : 392.0, now);
        const g = ctx.createGain();
        g.gain.value = i ? 0.38 : 0.62;
        o.connect(g); g.connect(band);
        o.start(now); o.stop(now + 0.38);
      });
      band.connect(out); out.connect(this.sfxGain);
    },
    radioStatic(duration) {
      if (!this.ready || !this.noiseBuffer) return;
      if (this.spec && this.spec.pedestrian) return;
      const ctx = this.ctx, now = ctx.currentTime;
      // Short tuning burst on station changes only. It rides the music volume,
      // not the SFX bus, so lowering effects cannot erase the radio handoff.
      const dur = Math.max(0.18, Number(duration) || 0.34);
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer; src.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass'; band.frequency.value = 1900; band.Q.value = 0.6;
      const high = ctx.createBiquadFilter();
      high.type = 'highpass'; high.frequency.value = 450;
      const g = ctx.createGain();
      const level = 0.1 * (this.volumes.music || 1);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(level, now + 0.025);
      g.gain.setValueAtTime(level * 0.72, now + dur * 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(high); high.connect(band); band.connect(g); g.connect(this.master);
      src.start(now); src.stop(now + dur + 0.05);
    },

    /* ---------- radio ---------- */
    radioAllowed() { return !(this.spec && this.spec.pedestrian); },
    station() { return RADIO_DEFS[this.radio.index] || { name: 'RADIO', fallback: 'chill' }; },
    stationName() { return this.station().name; },
    stationIsOff() { return !!this.station().off; },
    radioOffIndex() {
      for (let i = 0; i < RADIO_DEFS.length; i++) {
        if (RADIO_DEFS[i].off) return i;
      }
      return -1;
    },
    currentStyle() { return MUSIC_STYLES[this.station().fallback] || MUSIC_STYLES.chill; },

    stopRadioAudio(invalidate) {
      if (this.radio.audio) {
        const el = this.radio.audio;
        el.pause();
        try { el.currentTime = 0; } catch (e) {}
        el.src = '';
        this.radio.audio = null;
      }
      if (this.radio.pending) {
        this.radio.pending.pause();
        this.radio.pending.src = '';
        this.radio.pending = null;
      }
      if (invalidate !== false) this.radio.token++;
    },
    pauseProcedural() {
      if (this.musicTimer) { window.clearInterval(this.musicTimer); this.musicTimer = null; }
      if (this.ready) this.musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    },
    startProcedural() {
      // Silent compatibility shim: gameplay radio comes only from audio files.
      this.pauseProcedural();
      this.stopRadioAudio(false);
      this.radio.source = 'silent';
      updateAudioUI();
    },
    note(freq, when, dur, vol, type) {
      if (!SYNTH_RADIO_ENABLED || !this.radioAllowed()) return;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), when + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      o.connect(g); g.connect(this.musicGain);
      o.start(when); o.stop(when + dur + 0.05);
    },
    scheduleMusic() {
      if (!SYNTH_RADIO_ENABLED || !this.ready || !this.musicOn ||
          !this.radioAllowed() || this.radio.source !== 'procedural') return;
      const style = this.currentStyle();
      const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
      while (this.musicNext < this.ctx.currentTime + 0.35) {
        const chord = style.chords[Math.floor(this.musicStep / 8) % style.chords.length];
        const step = this.musicStep % 8;
        const when = this.musicNext;
        if (step % 4 === 0) {
          this.note(mtof(chord[0] + style.bass), when, style.tempo * 4, style.bassVol, style.bassWave);
        }
        this.note(mtof(chord[style.arp[step]] + style.lead), when, style.tempo * 1.6, style.leadVol, style.leadWave);
        if (step === 6) this.note(mtof(chord[4] + style.lead), when, style.tempo * 2.6, style.harmonyVol, 'triangle');
        this.musicStep++;
        this.musicNext += style.tempo;
      }
    },
    loadStationAudio(station, token, immediatePlay) {
      const holder = this.radio;
      return new Promise(function (resolve, reject) {
        let i = 0;
        function attempt() {
          if (token !== Audio.radio.token || i >= station.files.length) {
            reject(new Error('unavailable'));
            return;
          }
          const src = station.files[i++];
          if (!src) { attempt(); return; }
          const el = new window.Audio();
          el.preload = 'auto';
          el.loop = true;
          holder.pending = el; // keep a live reference while the file loads
          let settled = false;
          const cleanup = function () {
            el.removeEventListener('canplay', ok);
            el.removeEventListener('loadedmetadata', ok);
            el.removeEventListener('error', bad);
            window.clearTimeout(timer);
            if (holder.pending === el) holder.pending = null;
          };
          const ok = function () {
            if (settled) return;
            settled = true; cleanup(); resolve(el);
          };
          const bad = function () {
            if (settled) return;
            settled = true; cleanup(); el.src = ''; attempt();
          };
          const timer = window.setTimeout(bad, 3500);
          el.addEventListener('canplay', ok);
          el.addEventListener('loadedmetadata', ok);
          el.addEventListener('error', bad);
          el.src = src;
          el.load();
          // Firefox ties autoplay permission to the synchronous gesture call
          // stack; start play() right here when retrying from a key/click.
          if (immediatePlay) {
            try {
              const p = el.play();
              if (p && p.catch) p.catch(function () {});
            } catch (err) {}
          }
        }
        attempt();
      });
    },
    tryRadioStation(index, announce, fromGesture) {
      this.init();
      if (!this.ready || !RADIO_DEFS.length) return;
      if (!this.radioAllowed()) {
        // Keep the chosen station and the music-on preference, but stay silent
        // until the player gets back into a vehicle.
        if (this.musicOn) this.radio.suspendedForPedestrian = true;
        this.pauseProcedural();
        this.stopRadioAudio();
        updateAudioUI();
        return;
      }
      const next = ((index % RADIO_DEFS.length) + RADIO_DEFS.length) % RADIO_DEFS.length;
      this.radio.index = next;
      this.radio.needsGesture = false;
      this.radio.pendingIndex = null;
      const station = RADIO_DEFS[next];
      const token = ++this.radio.token;
      this.pauseProcedural();
      this.stopRadioAudio(false);

      const fallback = () => {
        if (token !== this.radio.token || !this.musicOn || !this.radioAllowed()) return;
        this.stopRadioAudio(false);
        this.pauseProcedural();
        this.radio.source = 'silent';
        if (announce) showStationBanner(station.name, 'audio unavailable');
        else toast(station.name + ' — audio unavailable', 2.4);
        updateAudioUI();
      };

      if (!station.files || !station.files.length) { fallback(); return; }
      this.loadStationAudio(station, token, !!fromGesture).then((el) => {
        if (token !== this.radio.token || !this.musicOn) { el.pause(); return; }
        this.applyRadioVolume(el);
        return Promise.resolve(el.play()).then(() => {
          if (token !== this.radio.token || !this.musicOn) { el.pause(); return; }
          el.loop = true;
          el.addEventListener('error', () => {
            if (this.radio.audio === el) fallback('playback error');
          });
          this.radio.audio = el;
          this.radio.source = 'file';
          this.radio.needsGesture = false;
          this.radio.pendingIndex = null;
          if (announce) showStationBanner(station.name, 'now playing');
          else toast(station.name, 2.2);
          updateAudioUI();
        }).catch((err) => {
          if (token !== this.radio.token || !this.musicOn) return;
          if (err && err.name === 'NotAllowedError') {
            // Firefox autoplay policy: retry synchronously inside the next
            // real key/click gesture via Audio.unlock().
            this.radio.needsGesture = true;
            this.radio.pendingIndex = next;
            this.radio.source = 'silent';
            el.pause();
            toast('Press a key or click to enable radio audio', 2.6);
            updateAudioUI();
            return;
          }
          fallback('audio blocked');
        });
      }).catch(() => fallback());
    },
    startMusic() {
      this.init();
      if (!this.ready || this.musicOn) return;
      // Starting while Radio Off is tuned means a station was chosen, so pick
      // a real one before switching the radio back on.
      if (this.stationIsOff()) {
        const firstStation = RADIO_DEFS.findIndex(function (s) { return !s.off; });
        if (firstStation >= 0) this.radio.index = firstStation;
      }
      this.musicOn = true;
      this.radio.lastOnIndex = this.radio.index;
      if (!this.radioAllowed()) {
        this.radio.suspendedForPedestrian = true;
        this.pauseProcedural();
        this.stopRadioAudio();
        updateAudioUI();
        return;
      }
      const station = this.station();
      if (station.files && station.files.length) this.tryRadioStation(this.radio.index, false);
      else {
        this.pauseProcedural();
        this.radio.source = 'silent';
      }
      updateAudioUI();
    },
    stopMusic() {
      this.musicOn = false;
      this.radio.suspendedForPedestrian = false;
      this.pauseProcedural();
      this.stopRadioAudio();
      updateAudioUI();
    },
    toggleMusic() {
      // Keyboard/gamepad shortcuts land on the same Radio Off station that the
      // boombox reaches, so there is only one silent state to reason about.
      const off = this.radioOffIndex();
      if (this.musicOn) {
        if (off >= 0) this.setStation(off, false);
        else this.stopMusic();
        return;
      }
      const last = this.radio.lastOnIndex;
      if (last >= 0 && !RADIO_DEFS[last].off) this.setStation(last, false);
      else this.startMusic();
    },
    setStation(index, announce) {
      this.init();
      if (!RADIO_DEFS.length) return;
      const next = ((index % RADIO_DEFS.length) + RADIO_DEFS.length) % RADIO_DEFS.length;
      const station = RADIO_DEFS[next];
      const announced = announce !== false;
      this.radio.index = next;
      if (station.off) {
        this.stopMusic();
        if (announced) showStationBanner(station.name, 'radio off');
        else toast(station.name + ' — radio off', 2.2);
        return;
      }
      // Choosing any real station turns the radio back on, including right
      // after Radio Off; it no longer needs a separate play button.
      this.radio.lastOnIndex = next;
      this.musicOn = true;
      if (announced) {
        showStationBanner(station.name, this.radioAllowed()
          ? 'now playing' : 'selected · on foot');
      }
      this.radioStatic(0.32);
      this.tryRadioStation(next, announced);
      updateAudioUI();
    },
    cycleStation(delta) { this.setStation(this.radio.index + (delta || 1), true); },

    chime(up) { /* beeps removed per request */ }
  });

  /* ---------- game ---------- */
  const Game = {
    keys: {},
    vehicles: {},
    activeKey: 'coupe',
    lastVehicle: 'pedestrian',
    // The playable on-foot body is the supplied Major Sergey Nechaev (P-3)
    // demake character; PlayerPed falls back to the procedural rig if it fails.
    pedSkin: 'nechaev',
    started: false,
    bootMessage: '',
    freeRoam: false,
    camMode: 0,
    camModes: ['Chase', 'Hood', 'Cinematic'],
    camTarget: new THREE.Vector3(),
    // Right-stick free look offsets for non-FPV cameras (radians).
    lookYaw: 0,
    lookPitch: 0,
    lookSensitivity: 2.4,
    lookMaxYaw: 1.65,
    lookMaxPitch: 0.78,
    fpvActive: false,
    // Remote pilot reference captured when FPV is chosen. The pilot stays
    // behind while the quad launches from / respawns at the airbase FPV pad.
    fpvPilot: null,
    // Last non-airbase street pose for ground vehicles and the boot fallback.
    groundSpawn: null,
    lastGroundPose: null,
    ride: null,
    rideStats: { boardings: 0, revenue: 0, coaster: 0, goKart: 0, parachute: 0, tiltAWhirl: 0, ferrisWheel: 0, merryGoRound: 0 },
    fpvMessageTimer: 0,
    lastFpvHudDraw: -1,
    hudCanvasTimer: 0,
    hudTextTimer: 0,
    time: 0,
    // Adaptive detail tier. Only drops on sustained slow frames, so fast GPUs
    // keep the full town while weak/software renderers stay playable.
    detailQuality: 1,
    qualityTimer: 4,
    activeChallenge: null,
    challengeElapsed: 0,
    gateIndex: 0,
    gateCooldown: 1.2,
    activeAircraftSpawn: null,
    activeStolenCar: null,
    hitMessageCooldown: 0,
    toastTimer: 0,
    bigMessageTimer: 0,
    privateMoment: null,
    safeHouse: null,
    mapOpen: false,
    mapCursor: null,
    mapDirty: true,
    mapDrawTimer: 0,
    mapRenderTimer: 0,
    mapZoom: 1,
    mapPanX: 0,
    mapPanZ: 0,
    mapFocus: 0,
    // Gamepad UI focus for the HUD quick-control dock, settings and vehicles.
    hudDockFocus: false,
    hudDockIndex: 0,
    settingsFocus: 0,
    vehPanelFocus: 0,
    _padRepeat: {},
    _dockChordPrev: false,
    waypoint: null,
    waypointMode: 'roads',
    route: [],
    routeDistance: 0,
    routeTimer: 0,
    pendingFreeRoam: false, // legacy field; game always starts in free roam
    paused: false,          // GTA III pause menu freezes the simulation
    outcomeFx: null,        // WASTED slow-motion / camera-tilt state
  };
  CC.Game = Game;

  function $(id) { return document.getElementById(id); }

  // HUD text runs at 5-10 Hz; avoid style/layout invalidation when unchanged.
  const hudTextCache = Object.create(null);
  function setText(id, value) {
    if (hudTextCache[id] === value) return;
    hudTextCache[id] = value;
    const el = $(id);
    if (el) el.textContent = value;
  }

  function toast(msg, duration) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    Game.toastTimer = duration || 2.6;
  }

  // Dedicated center-top card for radio station changes. It replaces the
  // generic toast when the boombox or a station hotkey is used, and clears any
  // toast already on screen so the station name reads cleanly.
  function showStationBanner(name, detail) {
    const el = $('stationBanner');
    if (!el) return;
    const toastEl = $('toast');
    if (toastEl) toastEl.classList.remove('show');
    el.textContent = '';
    const title = document.createElement('span');
    title.className = 'stationBannerTitle';
    title.textContent = name;
    el.appendChild(title);
    if (detail) {
      const sub = document.createElement('span');
      sub.className = 'stationBannerDetail';
      sub.textContent = detail;
      el.appendChild(sub);
    }
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    window.clearTimeout(Game.stationBannerTimer);
    Game.stationBannerTimer = window.setTimeout(function () {
      el.classList.remove('show');
    }, 2650);
  }
  Game.showStationBanner = showStationBanner;

  // Vehicle specs keep descriptive asset notes for menus, but the short
  // selection toast should read "Name — useful description", not repeat the
  // baked asset prefix between two dashes.
  function cleanVehicleToast(msg) {
    const parts = String(msg).split(/\s+[—–-]\s+/);
    if (parts.length < 3 || !/^baked\b/i.test(parts[1])) return msg;
    return parts[0] + ' — ' + parts.slice(2).join(' — ');
  }

  function bigMessage(text, kind, duration) {
    const el = $('bigMessage');
    if (!el) return;
    const UI = CC.GTA3UI;
    // WASTED / BUSTED are classic GTA III typography banners, not image cards.
    if (kind === 'wasted' && UI && UI.showWastedBanner) { UI.showWastedBanner(); return; }
    if (kind === 'busted' && UI && UI.showBustedBanner) { UI.showBustedBanner(); return; }
    if (UI && UI.clearVignette) UI.clearVignette();
    el.textContent = text;
    el.className = 'bigMessage show ' + (kind || '');
    Game.bigMessageTimer = duration || 3.2;
  }

  function updateArrestUI(active, escape, time, duration) {
    const el = $('arrestOverlay');
    if (!el) return;
    el.classList.toggle('show', !!active);
    if (!active) return;
    const bar = $('arrestProgressBar');
    if (bar) bar.style.width = Math.round(U.clamp(escape || 0, 0, 1) * 100) + '%';
    const left = $('arrestTimeLeft');
    if (left) left.textContent = Math.max(0, (duration || 0) - (time || 0)).toFixed(1) + 's';
  }

  Game.showMessage = toast;
  // Hooks shared with GTA3UI (pause menu sub-panes, popups, helpers).
  Game.cycleWeather = cycleWeather;
  Game.toggleSettings = toggleSettings;
  Game.returnToMenu = returnToMenu;
  Game.refreshWorldUI = updateWorldUI;
  Game.refreshAudioUI = updateAudioUI;
  Game.toggleFullMap = toggleFullMap;

  Game.resetCameraLook = function () {
    Game.lookYaw = 0;
    Game.lookPitch = 0;
  };

  Game.bigMessage = bigMessage;
  Game.updateArrestUI = updateArrestUI;
  Game.applySplashMedia = applySplashMedia;

  Game.fpvMessage = function (msg, duration) {
    const el = $('fpvMessage');
    if (!el) { toast(msg, duration); return; }
    el.textContent = msg;
    el.classList.add('show');
    Game.fpvMessageTimer = duration || 2.6;
  };

  // The playable pedestrian is always third-person. Keep this check shared by
  // spawning, camera cycling and the per-frame camera so no path can start the
  // on-foot body in first person; FPV belongs to the drone only.
  function isThirdPersonOnlyPed() {
    const ped = Game.vehicles && Game.vehicles.pedestrian;
    return Game.activeKey === 'pedestrian' && !!ped && !!ped.isPedestrian;
  }

  function forceThirdPersonCamera() {
    if (Game.camMode === 0) return false;
    Game.camMode = 0;
    const camEl = $('camMode');
    if (camEl) camEl.textContent = Game.camModes[0];
    return true;
  }

  // `fpvActive` now means the goggles are on (first-person camera), not merely
  // that the quad is equipped. In chase/orbit the airframe stays visible and
  // the normal HUD returns; in first person the telemetry overlay takes over.
  function setFpvMode(on, drone) {
    Game.fpvActive = !!on;
    if (Game.fpvActive) Game.lastFpvHudDraw = -1;
    const hud = $('hud');
    const overlay = $('fpvOverlay');
    if (hud) hud.classList.toggle('fpvActive', Game.fpvActive);
    if (overlay) overlay.classList.toggle('hidden', !Game.fpvActive);
    if (drone && drone.isFpv) {
      if (Game.fpvActive) {
        // The quad is visible for a fraction of a second after switching to
        // goggles, then FpvDrone.endSpawnFlash() hides it from the camera.
        if (!drone.spawnFlash) drone.setVisible(false);
      } else if (Game.activeKey === drone.key) {
        // Third-person view needs the airframe on screen again.
        drone.setVisible(true);
      } else {
        // Goggles off while another vehicle is equipped: keep the parked quad
        // out of the scene (the pilot is back at the launch point).
        drone.setVisible(false);
      }
    }
    if (!Game.fpvActive) {
      const msg = $('fpvMessage');
      if (msg) msg.classList.remove('show');
      const alert = $('fpvBatteryAlert');
      if (alert) alert.classList.add('hidden');
      Game.fpvMessageTimer = 0;
    }
  }

  // Leaving the goggles puts the player back in whatever they were driving or
  // walking when FPV was chosen, at the exact same coordinates.
  function exitFpv() {
    const drone = Game.vehicles.fpv;
    if (Game.activeKey !== 'fpv' || !drone) return;
    setFpvMode(false, drone);
    drone.spawnFlash = 0;
    drone.setVisible(false);
    const pilot = Game.fpvPilot;
    const key = pilot && Game.vehicles[pilot.key] ? pilot.key : 'pedestrian';
    const pose = pilot
      ? { x: pilot.x, z: pilot.z, h: pilot.h, s: 0, altitude: pilot.altitude }
      : null;
    const changed = selectVehicle(key, pose || undefined);
    if (!changed) setFpvMode(false, null);
    Game.fpvPilot = null;
    toast('FPV goggles off — back at the pilot', 2.2);
  }

  function setFreeRoam(on) {
    Game.freeRoam = true;

    const gates = CC.World && CC.World.challengeGates ? CC.World.challengeGates : [];
    for (let i = 0; i < gates.length; i++) gates[i].group.visible = false;
    Game.activeChallenge = null;
    Game.gateIndex = 0;
  }

  let loadingMediaUrl = null;
  let splashVideoEnded = false;
  function loadingVolume() { return U.clamp(Audio.volumes.master * 0.9, 0, 1); }

  function stopLoadingMedia() {
    ['loadingVideo', 'loadingAudio'].forEach(function (id) {
      const el = $(id);
      if (!el) return;
      el.pause();
      try { el.currentTime = 0; } catch (err) { /* not seekable */ }
      el.removeAttribute('src');
      if (el.load) el.load();
    });
    const video = $('loadingVideo'), splash = $('splash');
    if (video) video.classList.add('hidden');
    if (splash) splash.classList.remove('splashVideoOn');
    splashVideoEnded = true;
    if (splash) splash.classList.add('splashVideoEnded');
    updateSplashStartControls();
    if (loadingMediaUrl && loadingMediaUrl.indexOf('blob:') === 0) {
      URL.revokeObjectURL(loadingMediaUrl);
    }
    loadingMediaUrl = null;
    Game.loadingMedia = null;
  }

  // audio/neon-pulse.mp3 used as intro music.
  function startIntroMusic() {
    const el = $('introMusic');
    if (!el) return;
    try {
      if (el.paused) {
        el.volume = Audio.volumes.master || 0.4;
        el.play().catch(function () { /* autoplay blocked */ });
      }
    } catch (err) { /* ignore */ }
  }

  // Automatic fullscreen on first gesture removed; use the FULL SCREEN button.

  function primeIntroMusicOnLoad() {
    // Start looping background music from the first loading spinner.
    const el = $('introMusic');
    if (el) {
      try {
        // Use the intro music track
        el.src = 'audio/neon-pulse.mp3';
        el.volume = 0.3;
        el.loop = true;
      } catch (err) { /* ignore */ }
    }
  }

  function stopIntroMusic() {
    const el = $('introMusic');
    if (!el) return;
    try { el.pause(); if (el.load) el.load(); } catch (err) { /* ignore */ }
  }

  // file:// safe: the chosen file becomes an in-memory object URL and is never
  // uploaded. A string URL is also accepted so tests can pass a data URI.
  function playLoadingMedia(kind, file) {
    if (!file) return;
    stopLoadingMedia();
    // Don't stop intro music - it's managed separately
    const isVideo = kind === 'video';
    const url = typeof file === 'string' ? file : URL.createObjectURL(file);
    loadingMediaUrl = url;
    Game.loadingMedia = {
      kind: kind,
      name: typeof file === 'string' ? 'custom media' : file.name
    };
    const el = $(isVideo ? 'loadingVideo' : 'loadingAudio');
    const other = $(isVideo ? 'loadingAudio' : 'loadingVideo');
    if (other) other.pause();
    if (!el) { markSplashVideoEnded(); return; }
    splashVideoEnded = false;
    const splash = $('splash');
    if (splash) splash.classList.remove('splashVideoEnded');
    updateSplashStartControls();
    el.src = url;
    el.loop = false;
    el.volume = isVideo ? 0 : loadingVolume();
    el.muted = isVideo; // browsers require muted autoplay for a startup video
    if (isVideo) {
      el.classList.remove('hidden');
      if (splash) splash.classList.add('splashVideoOn');
    }
    const label = $('loadingMediaName');
    if (label) label.textContent = 'Playing: ' + Game.loadingMedia.name + ' — stops when the game starts';
    el.removeEventListener('ended', markSplashVideoEnded);
    el.removeEventListener('error', markSplashVideoEnded);
    el.addEventListener('ended', markSplashVideoEnded);
    el.addEventListener('error', markSplashVideoEnded);
    el.play().then(function () {
      // Video autoplay succeeded, ensure intro music is playing
      const musicEl = $('introMusic');
      if (musicEl) {
        musicEl.play().catch(function () { /* autoplay blocked, music stays silent */ });
      }
    }).catch(function () {
      if (isVideo) {
        el.muted = true;
        el.play().then(function () {
          // Video retry succeeded (muted autoplay worked)
          // Now try to start intro music
          const musicEl = $('introMusic');
          if (musicEl) {
            musicEl.play().catch(function () { /* autoplay blocked, music stays silent */ });
          }
        }).catch(function () {
          markSplashVideoEnded();
          const hint = $('loadingMediaName');
          if (hint) hint.textContent = 'Tap the splash card to allow playback';
        });
      } else {
        markSplashVideoEnded();
      }
    });
  }
  Game.playLoadingMedia = playLoadingMedia;
  Game.stopLoadingMedia = stopLoadingMedia;

  // Optional presentation media. Every path is local, so this still works from
  // file://. Missing images/videos quietly fall back to the built-in splash.
  // If no loading video is provided, just show the loading spinner with music.
  function applySplashMedia() {
    const splash = $('splash');
    const splashImg = CC.mediaDef && CC.mediaDef.splashImage;
    const bgImg = $('splashBg');
    if (bgImg && splashImg) bgImg.src = splashImg;
    if (splash && splashImg && !bgImg) {
      splash.style.background = "url('" + splashImg + "') center/cover no-repeat";
    }
    splashVideoEnded = false;
    if (splash) splash.classList.remove('splashVideoEnded');
    updateSplashStartControls();
    primeIntroMusicOnLoad();

    // Start the loading music immediately
    const musicEl = $('introMusic');
    if (musicEl) {
      musicEl.loop = true;
      musicEl.volume = 0.3;
      musicEl.play().catch(function () {
        // Autoplay blocked - will play on user interaction
      });
    }

    if (splash) splash.addEventListener('pointerdown', function () {
      startIntroMusic();
    });
  }

  function setSplashReady(on) {
    const ready = !!on;
    const splash = $('splash');
    if (splash) {
      splash.classList.toggle('splashReady', ready);
      splash.classList.toggle('townReady', ready);
    }
    const spinner = $('splashSpinner');
    if (spinner) {
      spinner.hidden = ready;
      spinner.classList.toggle('hidden', ready);
      spinner.style.display = ready ? 'none' : '';
    }
    const status = $('splashStatus');
    if (status) {
      status.hidden = false;
      status.classList.remove('hidden');
      status.style.display = '';
    }
    const statusText = $('splashStatusText');
    if (statusText && !Game.started) statusText.textContent = ready ? '' : 'loading';
    Game.splashReady = ready;
    updateSplashStartControls();
  }

  function updateSplashStartControls() {
    const splash = $('splash');
    const ready = !!(Game.splashReady && splash && splash.classList.contains('townReady'));
    const show = ready && splashVideoEnded && !Game.started;
    const startBtn = $('startBtn');
    if (startBtn) {
      startBtn.disabled = !show;
      startBtn.hidden = !show;
      startBtn.classList.toggle('hidden', !show);
      startBtn.style.display = show ? '' : 'none';
    }
    const startArea = $('splashStartArea');
    if (startArea) {
      startArea.hidden = !show;
      startArea.classList.toggle('hidden', !show);
      startArea.style.display = show ? 'flex' : 'none';
    }
  }

  function markSplashVideoEnded() {
    if (splashVideoEnded) return;
    splashVideoEnded = true;
    const splash = $('splash');
    if (splash) splash.classList.add('splashVideoEnded');
    updateSplashStartControls();
  }

  let autoStartTimer = null;
  function clearAutoStart() {
    if (autoStartTimer) { clearTimeout(autoStartTimer); autoStartTimer = null; }
  }

  function startOrSkip() {
    const splash = $('splash');
    if (Game.started || Game.townReadyScreen || !splash || !splash.classList.contains('townReady') || !splashVideoEnded) return;
    startIntroMusic();
    startGame();
  }

  function startGame() {
    if (Game.started || Game.townReadyScreen) return;
    const splash = $('splash');
    if (!splash || !splash.classList.contains('townReady') || !splashVideoEnded) return;
    Game.townReadyScreen = true;
    Game.pendingFreeRoam = true;
    Game.activeKey = 'coupe';
    // Keep the ready controls visible during the brief loaded-town beat.
    setSplashReady(true);
    clearAutoStart();
    autoStartTimer = setTimeout(function () { finishStart(); }, 1500);
  }

  function finishStart() {
    if (Game.started) return;
    clearAutoStart();
    Game.started = true;
    Game.keys = {};
    setFreeRoam(true);
    const splash = $('splash');
    const startArea = $('splashStartArea');
    const startBtn = $('startBtn');
    // Immediately hide X-Enter to prevent any flash before splash fades out
    if (startArea) startArea.style.display = 'none';
    if (startBtn) startBtn.style.display = 'none';
    // Then fade out splash
    if (splash) splash.classList.add('splashGone');
    stopLoadingMedia();
    stopIntroMusic();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    Audio.init();
    // Start on Neon Pulse.
    Audio.stopMusic();
    const neonIdx = (CC.radioStationDefs || []).findIndex(function (s) { return /neon pulse/i.test(s.name); });
    if (neonIdx >= 0) Audio.radio.index = neonIdx;
    if (Audio.radioAllowed()) Audio.startMusic();
    updateAudioUI();
    updateWorldUI();
    updateFullscreenUI();
    updateResolutionUI();
    toast(Game.bootMessage || 'Welcome to Coastal Cruise', 5);
  }

  function nearestAircraftSpawn(pos) {
    let best = null, bestD = 11;
    (CC.aircraftSpawns || []).forEach(function (s) {
      if (s.disabled || s.stolen || s.abducted) return;
      if (Game.activeAircraftSpawn === s) return;
      if (!s.model || !s.model.visible) return;
      const d = U.distance2D(pos.x, pos.z, s.x, s.z);
      if (d < bestD) { bestD = d; best = s; }
    });
    return best;
  }

  function nearestSafeHouse(pos) {
    const list = CC.Details && CC.Details.safeHouses || [];
    let best = null, bestD = 4.2;
    for (let i = 0; i < list.length; i++) {
      const d = U.distance2D(pos.x, pos.z, list[i].entryX, list[i].entryZ);
      if (d < bestD) { bestD = d; best = list[i]; }
    }
    return best;
  }

  function enterSafeHouse(house) {
    if (!house || Game.safeHouse) return;
    Game.safeHouse = house;
    Game.privateMoment = null;
    const fade = $('privateFade');
    if (fade) fade.classList.remove('show');
    selectVehicle('pedestrian', {
      x: house.x, z: house.z, h: house.heading, s: 0
    });
    const ped = Game.vehicles.pedestrian;
    if (ped) {
      ped.inSafeHouse = true;
      ped.group.visible = false;
    }
    if (CC.NPCSystem && CC.NPCSystem.clearWanted) CC.NPCSystem.clearWanted();
    const overlay = $('safeHouseOverlay');
    if (overlay) {
      const name = $('safeHouseName');
      if (name) name.textContent = house.name;
      overlay.classList.add('show');
    }
    bigMessage('Safe house', 'safe', 2.8);
    toast('You lie low inside. The police lose your trail.', 4);
  }

  function exitSafeHouse() {
    const house = Game.safeHouse;
    if (!house) return;
    Game.safeHouse = null;
    selectVehicle('pedestrian', {
      x: house.entryX, z: house.entryZ, h: house.heading, s: 0
    });
    const ped = Game.vehicles.pedestrian;
    if (ped) {
      ped.inSafeHouse = false;
      ped.group.visible = true;
    }
    const overlay = $('safeHouseOverlay');
    if (overlay) overlay.classList.remove('show');
    toast('Back on the street', 1.8);
  }
  Game.enterSafeHouse = enterSafeHouse;
  Game.exitSafeHouse = exitSafeHouse;
  Game.nearestSafeHouse = nearestSafeHouse;

  /* ---------- paid amusement-park rides ----------
     Rides are real moving platforms: the guest figure is parented to a car,
     gondola or horse, and the pedestrian camera follows that seat until the
     circuit finishes. All three stations use the same cash path. */
  const rideWorld = new THREE.Vector3();
  const rideQuat = new THREE.Quaternion();
  const rideFwd = new THREE.Vector3();
  function ridePrice(price) { return '$' + Number(price || 0).toFixed(2); }

  function nearestAmusementRide(pos, radius) {
    if (!pos || !CC.Details || !CC.Details.rideStations) return null;
    let best = null, bestD = radius || 5.5;
    for (let i = 0; i < CC.Details.rideStations.length; i++) {
      const station = CC.Details.rideStations[i];
      const d = U.distance2D(pos.x, pos.z, station.x, station.z);
      if (d < bestD) { bestD = d; best = station; }
    }
    return best;
  }

  function currentRideHint(pos) {
    if (Game.ride) return 'E / R3 &nbsp;•&nbsp; RIDE IN PROGRESS';
    const station = nearestAmusementRide(pos);
    if (!station) return '';
    return 'E / R3 &nbsp;•&nbsp; RIDE ' + station.name + ' ' + ridePrice(station.price);
  }

  function boardAmusementRide(station) {
    const ped = Game.vehicles.pedestrian;
    if (!station || !ped || !ped.isPedestrian || Game.activeKey !== 'pedestrian' || Game.ride) {
      return false;
    }
    const crime = CC.CrimeSystem;
    if (!crime || !crime.spendMoney(station.price)) {
      Game.showMessage('Not enough cash for ' + station.name + ' (' + ridePrice(station.price) + ')', 2.8);
      return false;
    }
    const seats = (CC.Details.rideSeats && CC.Details.rideSeats[station.key]) || [];
    if (!seats.length) {
      crime.addMoney(station.price);
      Game.showMessage(station.name + ' is not ready yet', 2.4);
      return false;
    }
    const slot = seats[Game.rideStats[station.key] % seats.length];
    let rider = null;
    const rideScale = station.key === 'coaster' || station.key === 'ferrisWheel' ? 0.42 : 0.52;
    if (CC.NpcCasting && typeof CC.NpcCasting.makeFigure === 'function') {
      rider = CC.NpcCasting.makeFigure({
        parent: slot.host, x: slot.offset.x, y: slot.offset.y, z: slot.offset.z,
        worldX: ped.pos.x, worldZ: ped.pos.z,
        rotationY: 0, scale: rideScale, role: 'patron', adultOnly: true,
        name: 'RideRider'
      });
    } else if (CC.CharacterFactory) {
      rider = CC.CharacterFactory.build({
        skin: 0xe8bd96, shirt: 0xf2b84b, pants: 0x405466,
        hair: 0x35291f, hat: 0x2f7d88, bag: 0x8f5b45
      }).group;
      rider.scale.setScalar(rideScale);
      rider.position.set(slot.offset.x, slot.offset.y, slot.offset.z);
    }
    if (!rider) rider = new THREE.Group();
    slot.host.add(rider);

    Game.ride = {
      key: station.key,
      station: station,
      slot: slot,
      rider: rider,
      returnPos: ped.pos.clone(),
      returnHeading: ped.heading,
      duration: { coaster: 20, goKart: 24, parachute: 16, tiltAWhirl: 14, ferrisWheel: 18, merryGoRound: 14 }[station.key] || 16,
      remaining: 0,
      elapsed: 0
    };
    Game.ride.remaining = Game.ride.duration;
    Game.rideStats.boardings++;
    Game.rideStats[station.key] = (Game.rideStats[station.key] || 0) + 1;
    Game.rideStats.revenue += station.price;
    ped.speed = 0;
    ped.setVisible(false);
    Game.showMessage('Paid ' + ridePrice(station.price) + ' — ' + station.name + ' ride started', 3);
    return true;
  }

  function finishAmusementRide(ped) {
    const ride = Game.ride;
    if (!ride) return false;
    if (ride.rider && ride.slot && ride.slot.host) ride.slot.host.remove(ride.rider);
    Game.ride = null;
    const walker = ped || Game.vehicles.pedestrian;
    if (walker && walker.isPedestrian) {
      walker.setPose(ride.returnPos.x, ride.returnPos.z, ride.returnHeading, 0);
      walker.setVisible(Game.activeKey === 'pedestrian');
    }
    Game.showMessage(ride.station.name + ' ride complete', 2.4);
    return true;
  }

  function updateAmusementRide(dt, ped) {
    const ride = Game.ride;
    if (!ride || !ped || !ped.isPedestrian) return false;
    ride.remaining -= dt;
    ride.elapsed += dt;
    const host = ride.slot && ride.slot.host;
    if (host && Game.scene) {
      Game.scene.updateMatrixWorld(true);
      rideWorld.set(ride.slot.offset.x, ride.slot.offset.y, ride.slot.offset.z);
      host.localToWorld(rideWorld);
      ped.pos.copy(rideWorld);
      host.getWorldQuaternion(rideQuat);
      rideFwd.set(0, 0, 1).applyQuaternion(rideQuat);
      if (rideFwd.lengthSq() > 0.001) ped.heading = Math.atan2(rideFwd.x, rideFwd.z);
    }
    if (ride.remaining <= 0) return finishAmusementRide(ped);
    return true;
  }

  Game.nearestAmusementRide = nearestAmusementRide;
  Game.currentRideHint = currentRideHint;
  Game.boardAmusementRide = boardAmusementRide;
  Game.updateAmusementRide = updateAmusementRide;
  Game.finishAmusementRide = finishAmusementRide;

  /* ---------- door-entry animation (steal / enter vehicles on foot) ---------- */
  function easeEntry(t) {
    t = U.clamp(Number(t) || 0, 0, 1);
    return t * t * (3 - 2 * t);
  }
  function cancelVehicleEntry(hideTarget) {
    const E = Game.entryAnim;
    if (!E) return;
    try { if (E.vehicle && E.vehicle.setDriverDoor) E.vehicle.setDriverDoor(0); } catch (e) {}
    if (hideTarget !== false && E.vehicle && E.vehicle !== Game.vehicles[Game.activeKey]) {
      E.vehicle.setVisible(false);
    }
    const ped = Game.vehicles.pedestrian;
    if (ped) {
      ped.entryArmAmount = 0;
      ped.setVisible(Game.activeKey === 'pedestrian');
    }
    Game.entryAnim = null;
  }
  function canAnimateVehicleEntry(v) {
    return !!(v && v.visual && v.visual.door && !v.isAircraft &&
      v.spec && !v.spec.flying && !v.spec.fpv && !v.spec.jetpack &&
      !v.spec.water && !v.spec.submarine);
  }
  function beginVehicleEntry(key, pose, aircraftSpawn, appearance) {
    if (Game.entryAnim) cancelVehicleEntry();
    const old = Game.vehicles[Game.activeKey];
    const next = Game.vehicles[key];
    if (!old || !old.isPedestrian || !pose || !canAnimateVehicleEntry(next)) return false;
    if (next.applyStolenAppearance) next.applyStolenAppearance(appearance || null);
    next.setPose(pose.x, pose.z, pose.h || 0, 0);
    next.setDriverDoor(0);
    next.setVisible(true);
    const d = next.visual.door;
    const h = pose.h || 0;
    const cosH = Math.cos(h), sinH = Math.sin(h);
    const vx = pose.x, vz = pose.z;
    function localToWorld(lx, lz) {
      return { x: vx + lx * cosH + lz * sinH, z: vz - lx * sinH + lz * cosH };
    }
    const standLocal = { x: d.sideX - 1.12, z: d.hingeZ - d.length * 0.68 };
    const handleLocal = { x: d.sideX - 0.10, z: d.hingeZ - d.length * 0.80 };
    const standWorld = localToWorld(standLocal.x, standLocal.z);
    const handleWorld = localToWorld(handleLocal.x, handleLocal.z);
    const standHeading = Math.atan2(handleWorld.x - standWorld.x, handleWorld.z - standWorld.z);
    Game.entryAnim = {
      key: key,
      pose: { x: pose.x, z: pose.z, h: h, s: 0 },
      aircraftSpawn: aircraftSpawn || null,
      appearance: appearance || null,
      vehicle: next,
      door: d,
      t: 0,
      localToWorld: localToWorld,
      standLocal: standLocal,
      seatLocal: { x: (d.seatX != null ? d.seatX : 0.10), z: d.hingeZ - d.length * 0.45 },
      standHeading: standHeading,
      start: { x: old.pos.x, z: old.pos.z, heading: old.heading }
    };
    old.speed = 0;
    old.isSwimming = false;
    old.swimDepth = 0;
    old.setVisible(true);
    return true;
  }
  function finishVehicleEntry() {
    const E = Game.entryAnim;
    if (!E) return;
    const ped = Game.vehicles.pedestrian;
    if (ped) ped.entryArmAmount = 0;
    try { E.vehicle.setDriverDoor(0); } catch (e) {}
    Game.entryAnim = null;
    selectVehicle(E.key, E.pose, E.aircraftSpawn || null, E.appearance || null);
  }
  function updateVehicleEntry(dt) {
    const E = Game.entryAnim;
    if (!E) return;
    const ped = Game.vehicles.pedestrian;
    const V = E.vehicle;
    if (!ped || !V || !V.visual || !V.visual.door) { finishVehicleEntry(); return; }
    E.t += dt;
    const t = E.t;
    const duration = 1.48;
    if (t >= duration) { finishVehicleEntry(); return; }
    let wx = ped.pos.x, wz = ped.pos.z, heading = E.standHeading;
    let arm = 0, doorOpen = 0, visible = true;
    if (t < 0.30) {
      const u = easeEntry(t / 0.30);
      const sw = E.localToWorld(E.standLocal.x, E.standLocal.z);
      wx = U.lerp(E.start.x, sw.x, u);
      wz = U.lerp(E.start.z, sw.z, u);
      const dx = sw.x - E.start.x, dz = sw.z - E.start.z;
      const moveHeading = Math.hypot(dx, dz) > 0.25 ? Math.atan2(dx, dz) : E.standHeading;
      heading = U.angleLerp(E.start.heading, moveHeading, u);
    } else if (t < 0.46) {
      arm = easeEntry((t - 0.30) / 0.16);
      const q = E.localToWorld(E.standLocal.x, E.standLocal.z);
      wx = q.x; wz = q.z;
    } else if (t < 0.78) {
      const u = easeEntry((t - 0.46) / 0.32);
      arm = 1;
      doorOpen = u;
      const q = E.localToWorld(E.standLocal.x - 0.40 * u, E.standLocal.z + 0.08 * u);
      wx = q.x; wz = q.z;
    } else if (t < 1.14) {
      const u = easeEntry((t - 0.78) / 0.36);
      doorOpen = 1;
      arm = 1 - u * 0.8;
      const lx = U.lerp(E.standLocal.x - 0.40, E.seatLocal.x, u);
      const lz = U.lerp(E.standLocal.z + 0.08, E.seatLocal.z, u);
      const q = E.localToWorld(lx, lz);
      wx = q.x; wz = q.z;
      visible = t < 1.07;
    } else {
      const u = easeEntry((t - 1.14) / 0.26);
      doorOpen = 1 - Math.min(1, u);
      arm = 0;
      visible = false;
    }
    V.setDriverDoor(doorOpen);
    ped.heading = heading;
    ped.speed = 0;
    ped.isSwimming = false;
    ped.swimDepth = 0;
    if (visible) {
      const surface = CC.surfaceAt ? CC.surfaceAt(wx, wz) : 'paved';
      const gy = CC.getSurfaceHeight
        ? CC.getSurfaceHeight(wx, wz, { surface: surface, mode: 'pedestrian' })
        : (CC.heightAt ? CC.heightAt(wx, wz) : 0);
      ped.pos.set(wx, gy + (ped.footOffset || 0), wz);
      ped.setVisible(true);
      ped.syncMesh(dt, false);
      ped.applyVehicleEntryReach(arm);
    } else {
      ped.pos.x = wx;
      ped.pos.z = wz;
      ped.setVisible(false);
    }
  }

  function toggleOnFoot() {
    if (Game.entryAnim) return;
    if (CC.MissileComplex && CC.MissileComplex.isDriving && CC.MissileComplex.isDriving()) {
      CC.MissileComplex.exitTruck(Game);
      return;
    }
    if (Game.ride) { Game.showMessage('Enjoy the ride — you get off at the station', 1.8); return; }
    if (CC.MissionManager && CC.MissionManager.tryBoardVehicle && CC.MissionManager.tryBoardVehicle()) return;
    if (CC.MissionManager && CC.MissionManager.shouldBlockExit && CC.MissionManager.shouldBlockExit()) return;
    if (Game.activeKey === 'fpv') { exitFpv(); return; }
    if (CC.InteriorSystem && CC.InteriorSystem.current) {
      CC.InteriorSystem.exit(Game.vehicles.pedestrian);
      return;
    }
    if (Game.safeHouse) { exitSafeHouse(); return; }
    if (Game.activeKey === 'pedestrian') {
      const ped = Game.vehicles.pedestrian;
      const N = CC.NPCSystem;
      const door = CC.InteriorSystem && CC.InteriorSystem.nearestDoor(ped.pos);
      if (door) { CC.InteriorSystem.enter(door, ped); return; }
      if (CC.CrimeSystem && CC.CrimeSystem.canRob(ped.pos)) {
        CC.CrimeSystem.rob(ped.pos);
        return;
      }
      const safe = nearestSafeHouse(ped.pos);
      if (safe) { enterSafeHouse(safe); return; }
      if (CC.BoardwalkStores && CC.BoardwalkStores.tryInteract &&
          CC.BoardwalkStores.tryInteract(ped.pos)) return;
      const ride = nearestAmusementRide(ped.pos);
      if (ride) { boardAmusementRide(ride); return; }
      // Any nearby drivable vehicle can be hot-wired with E or R3: road cars,
      // buses, cruisers, gang cars, NPC boats and parked aircraft.
      if (N && N.nearestStealableCar && N.stealVehicle) {
        const target = N.nearestStealableCar(ped.pos);
        if (target) {
          const stolen = N.stealVehicle(target);
          if (stolen) {
            Game.activeStolenCar = stolen;
            // Aircraft keep their exact spawn so the right parked craft is
            // hidden and its altitude is applied when the player boards it.
            // Land vehicles with doors play the brief door-pull entry first.
            if (beginVehicleEntry(stolen.key, stolen.pose, null, stolen.appearance)) return;
            const entered = target.type === 'aircraft'
              ? selectVehicle(stolen.key, stolen.pose, target.source)
              : selectVehicle(stolen.key, stolen.pose, null, stolen.appearance);
            if (entered) return;
            // Roll back if the vehicle refused the switch (safe house, ride,
            // interior) so the parked craft is not left hidden/stolen.
            Game.activeStolenCar = null;
            if (N.releaseStolenCar) N.releaseStolenCar(stolen.pose);
          }
        }
      }
      // Legacy fallback for a parked car when the generic lookup is missing.
      if (N && N.stealNearest && N.nearestParkedCar(ped.pos)) {
        const car = N.stealNearest(ped.pos);
        if (car) {
          Game.activeStolenCar = car;
          if (beginVehicleEntry(car.kind, {
            x: car.pose.x, z: car.pose.z, h: car.pose.h, s: 0
          }, null, car.appearance)) return;
          selectVehicle(car.kind, {
            x: car.pose.x, z: car.pose.z, h: car.pose.h, s: 0
          }, null, car.appearance);
          return;
        }
      }
      const target = Game.lastVehicle;
      if (target && Game.vehicles[target]) {
        if (beginVehicleEntry(target, {
          x: ped.pos.x, z: ped.pos.z, h: ped.heading, s: 0
        }, null, null)) return;
        selectVehicle(target);
      }
      return;
    }
    if (Game.vehicles.pedestrian) selectVehicle('pedestrian');
  }
  Game.toggleOnFoot = toggleOnFoot;

  // Camera cycling for keyboard and gamepad. The playable pedestrian is always
  // third person; the drone keeps the first-person slot for its goggles.
  function cycleCamera() {
    const active = Game.vehicles[Game.activeKey];
    if (isThirdPersonOnlyPed()) {
      forceThirdPersonCamera();
      toast('Camera: Chase (on foot)', 1.4);
      return;
    }
    let nextMode = (Game.camMode + 1) % Game.camModes.length;
    Game.camMode = nextMode;
    if (Game.resetCameraLook) Game.resetCameraLook();
    if (active && active.isFpv) setFpvMode(nextMode === 1, active);
    const label = active && active.isFpv && nextMode === 1
      ? 'FPV' : Game.camModes[nextMode];
    const camEl = $('camMode');
    if (camEl) camEl.textContent = label;
    if (nextMode === 1 && active && !active.isFpv && !active.isPedestrian && !active.isAircraft) {
      toast('Camera: Hood — hold , / . or right stick to look out the sides', 2.6);
    } else {
      toast('Camera: ' + label, 1.4);
    }
  }

  function updateMusicButton() {
    const btn = $('musicBtn');
    if (!btn || !Audio) return;
    const pct = Math.round((Audio.volumes.music || 0) * 100);
    btn.classList.toggle('off', pct <= 0 || !Audio.musicOn);
    const label = 'Music volume · ' + pct + '%';
    btn.dataset.label = label;
    btn.setAttribute('aria-label', label);
  }

  function updateRadioButton() {
    if (!Audio) return;
    const onFoot = !Audio.radioAllowed();
    const off = Audio.stationIsOff();
    const stationBtn = $('stationBtn');
    if (stationBtn) {
      stationBtn.textContent = off
        ? '📻 RADIO OFF'
        : '📻 ' + Audio.stationName() + (onFoot ? ' · ON FOOT' : '');
      stationBtn.classList.toggle('file', !off && !onFoot && Audio.radio.source === 'file');
      stationBtn.classList.toggle('off', off || onFoot);
    }
    const boombox = $('radioBtn');
    if (boombox) {
      const label = off
        ? 'Radio off · next station'
        : 'Next station · ' + Audio.stationName() + (onFoot ? ' · on foot' : '');
      boombox.dataset.label = label;
      boombox.setAttribute('aria-label', label);
      boombox.classList.toggle('off', off || onFoot);
    }
  }

  /* ---------- full-screen display option ---------- */
  function isFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement ||
      document.msFullscreenElement);
  }
  function requestFullscreen() {
    const el = document.documentElement || document.body;
    try {
      if (el.requestFullscreen) return el.requestFullscreen();
      if (el.webkitRequestFullscreen) return el.webkitRequestFullscreen();
      if (el.msRequestFullscreen) return el.msRequestFullscreen();
    } catch (err) { /* browser refused */ }
    return null;
  }
  function exitFullscreen() {
    try {
      if (document.exitFullscreen) return document.exitFullscreen();
      if (document.webkitExitFullscreen) return document.webkitExitFullscreen();
      if (document.msExitFullscreen) return document.msExitFullscreen();
    } catch (err) { /* browser refused */ }
    return null;
  }
  function updateFullscreenUI() {
    const btn = $('fullscreenBtn');
    if (btn) btn.textContent = isFullscreen() ? '⛶ EXIT FULL SCREEN' : '⛶ FULL SCREEN';
  }
  function toggleFullscreen(force) {
    const want = force == null ? !isFullscreen() : !!force;
    if (want) {
      const p = requestFullscreen();
      if (p && p.catch) p.catch(function () {
        toast('Full screen was blocked — click the FULL SCREEN button again', 3);
      });
    } else {
      exitFullscreen();
    }
    updateFullscreenUI();
  }
  Game.toggleFullscreen = toggleFullscreen;
  Game.isFullscreen = isFullscreen;
  Game.requestFullscreen = requestFullscreen;

  function updateVolumeUI() {
    if (!Audio || !Audio.volumes) return;
    const rows = [
      ['masterVol', 'masterVal', Audio.volumes.master],
      ['musicVol', 'musicVal', Audio.volumes.music],
      ['sfxVol', 'sfxVal', Audio.volumes.sfx]
    ];
    rows.forEach(function (row) {
      const slider = $(row[0]), label = $(row[1]);
      const pct = Math.round(row[2] * 100);
      if (slider && document.activeElement !== slider) slider.value = pct;
      if (label) label.textContent = pct + '%';
    });
    const musicPct = Math.round((Audio.volumes.music || 0) * 100);
    const quick = $('quickMusicVol'), quickVal = $('quickMusicVal');
    if (quick && document.activeElement !== quick) quick.value = musicPct;
    if (quickVal) quickVal.textContent = String(musicPct);
    updateMusicButton();
    const loadVol = loadingVolume();
    ['loadingAudio', 'loadingVideo'].forEach(function (id) {
      const el = $(id);
      if (el) el.volume = loadVol;
    });
  }

  function updateAudioUI() {
    updateMusicButton();
    updateRadioButton();
    updateVolumeUI();
  }

  function clockText(timeOfDay) {
    const total = Math.floor(((timeOfDay % 1) + 1) % 1 * 24 * 60);
    const hh = Math.floor(total / 60), mm = total % 60;
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }

  function updateResolutionUI() {
    const P = CC.PS2Pipeline;
    const cur = P && P.mode ? P.mode().id : '';
    document.querySelectorAll('.resBtn[data-res]').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.res === cur);
    });
  }
  function setRenderMode(id) {
    const P = CC.PS2Pipeline;
    if (!P || typeof P.setMode !== 'function' || !P.setMode(id)) return false;
    try { localStorage.setItem('cc.renderMode', id); } catch (e) {}
    updateResolutionUI();
    if (Game.paused && Game.refreshWeatherPreview) Game.refreshWeatherPreview();
    const label = P.mode ? P.mode().label : String(id).toUpperCase();
    if (Game.showMessage) Game.showMessage('Resolution: ' + label, 1.6);
    return true;
  }
  Game.setRenderMode = setRenderMode;
  Game.updateResolutionUI = updateResolutionUI;

  function updateWorldUI() {
    const w = CC.Weather;
    if (!w) return;
    const clock = clockText(w.timeOfDay);
    const storm = CC.StormSystem && CC.StormSystem.ready ? CC.StormSystem : null;
    const icon = w.night > 0.45 ? '☾' : w.rain > 0.35 ? '☂' : '☀';
    const weatherName = storm ? storm.stateLabel : w.weather.toUpperCase();
    const intensity = storm ? ' ' + Math.round(storm.intensity * 100) + '%' : '';
    setText('worldStatus', icon + ' ' + clock + ' • ' + weatherName + intensity);
    setText('gameClock', clock);
    setText('weatherBtn', weatherName);

    const timeSlider = $('timeSlider');
    const pct = Math.round(w.timeOfDay * 100);
    if (timeSlider && document.activeElement !== timeSlider && Number(timeSlider.value) !== pct) {
      timeSlider.value = pct;
    }
    setText('timeVal', clock);
    const activeVehicle = Game.vehicles && Game.vehicles[Game.activeKey];
    if (activeVehicle && activeVehicle.spec && activeVehicle.spec.submarine) {
      setText('vehicleDesc', 'DEPTH ' + (activeVehicle.subDepth || 0).toFixed(1) + 'm · SPACE/A DIVE · SHIFT/B SURFACE');
    }
  }

  function updateWantedHud() {
    const el = $('wantedBadge');
    if (!el) return;
    const N = CC.NPCSystem;
    const stars = Math.max(0, Math.min(6, N ? N.wantedStars || 0 : 0));
    if (updateWantedHud._stars === stars) return;
    updateWantedHud._stars = stars;
    // GTA III keeps a 6-star row on screen: active stars glow amber-orange,
    // inactive ones sit dark and translucent.
    let html = '<span class="wantedStars" aria-label="Wanted level ' + stars + ' of 6">';
    for (let i = 0; i < 6; i++) {
      html += '<span class="wantedStar' + (i < stars ? ' filled' : '') + '">★</span>';
    }
    html += '</span>';
    if (el.innerHTML !== html) el.innerHTML = html;
    el.classList.add('show');
  }
  Game.updateWantedHud = updateWantedHud;

  function cycleWeather() {
    if (CC.StormSystem && CC.StormSystem.ready) {
      const label = CC.StormSystem.cycle(false);
      toast('Weather: ' + label, 1.6);
      updateWorldUI();
      return;
    }
    if (!CC.Weather) return;
    const order = ['clear', 'cloudy', 'rain'];
    const next = order[(order.indexOf(CC.Weather.weather) + 1) % order.length];
    CC.Weather.setWeather(next);
    toast('Weather: ' + next, 1.6);
    updateWorldUI();
  }

  function isPanelOpen(id) {
    const el = $(id);
    return !!(el && !el.classList.contains('hidden'));
  }

  function stepRepeat(key, now, dir, firstDelay, repeatDelay) {
    if (!Game._padRepeat) Game._padRepeat = {};
    let st = Game._padRepeat[key];
    if (!st) st = Game._padRepeat[key] = { dir: 0, next: 0 };
    if (!dir) { st.dir = 0; return 0; }
    if (st.dir !== dir) {
      st.dir = dir;
      st.next = now + (firstDelay == null ? 200 : firstDelay);
      return dir;
    }
    if (now >= st.next) {
      st.next = now + (repeatDelay == null ? 95 : repeatDelay);
      return dir;
    }
    return 0;
  }

  function clearPadFocus(container) {
    if (!container) return;
    container.querySelectorAll('.padFocus').forEach(function (el) { el.classList.remove('padFocus'); });
    container.querySelectorAll('.padFocusRow').forEach(function (el) { el.classList.remove('padFocusRow'); });
  }

  function applyPadFocus(container, elements, index, rowSelector, scroll) {
    if (container) clearPadFocus(container);
    if (!elements || !elements.length) return null;
    const i = ((index % elements.length) + elements.length) % elements.length;
    const el = elements[i];
    if (!el) return null;
    el.classList.add('padFocus');
    if (rowSelector && el.closest) {
      const row = el.closest(rowSelector);
      if (row) row.classList.add('padFocusRow');
    }
    if (scroll && el.scrollIntoView) {
      try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {}
    }
    return el;
  }

  function adjustRangeValue(input, dir, stepOverride) {
    if (!input) return false;
    const min = isFinite(Number(input.min)) ? Number(input.min) : 0;
    const max = isFinite(Number(input.max)) ? Number(input.max) : 100;
    let step = Number(stepOverride);
    if (!isFinite(step) || step <= 0) {
      step = Number(input.dataset && input.dataset.padStep) || 5;
    }
    const old = Number(input.value) || 0;
    const next = U.clamp(old + dir * step, min, max);
    if (next === old) return false;
    input.value = next;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }

  function closeVolumePopup() {
    const pop = $('volumePopup'), btn = $('musicBtn');
    if (pop) pop.classList.add('hidden');
    if (btn) {
      btn.classList.remove('active');
      btn.setAttribute('aria-expanded', 'false');
    }
  }

  function toggleSettings(force) {
    const panel = $('settings');
    if (!panel) return;
    const show = force == null ? panel.classList.contains('hidden') : !!force;
    panel.classList.toggle('hidden', !show);
    if (show) {
      Game.settingsFocus = 0;
      Game._padRepeat = {};
      updateAudioUI();
      updateWorldUI();
      applySettingsFocus(false);
    } else {
      clearPadFocus(panel);
    }
  }

  /* ---------- Gamepad focus for Settings, Vehicle panel, HUD dock ---------- */
  function settingsPanelControls() {
    const panel = $('settings');
    if (!panel) return [];
    return Array.prototype.slice.call(
      panel.querySelectorAll('input[type="range"], button')
    ).filter(function (el) { return !el.disabled && !el.classList.contains('hidden'); });
  }

  function applySettingsFocus(scroll) {
    const panel = $('settings');
    const controls = settingsPanelControls();
    if (!panel || !controls.length) return null;
    Game.settingsFocus = ((Game.settingsFocus || 0) % controls.length + controls.length) % controls.length;
    return applyPadFocus(panel, controls, Game.settingsFocus, '.settingRow', scroll !== false);
  }

  function handleSettingsGamepad(pad) {
    const panel = $('settings');
    const controls = settingsPanelControls();
    if (!panel || !controls.length) { toggleSettings(false); return; }
    if (pad.cancel || pad.map || pad.pause) { toggleSettings(false); return; }
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (pad.confirm) {
      const cur = controls[Math.max(0, Math.min(Game.settingsFocus || 0, controls.length - 1))];
      if (cur && cur.tagName === 'BUTTON' && !cur.disabled) cur.click();
      if (!isPanelOpen('settings')) { clearPadFocus(panel); return; }
      applySettingsFocus();
    }
    const vdir = stepRepeat('settingsV', now, pad.menuUp ? -1 : (pad.menuDown ? 1 : 0), 200, 95);
    if (vdir) {
      Game.settingsFocus = ((Game.settingsFocus || 0) + vdir + controls.length) % controls.length;
      applySettingsFocus();
    }
    const hdir = stepRepeat('settingsH', now, pad.menuLeft ? -1 : (pad.menuRight ? 1 : 0), 200, 80);
    if (hdir) {
      const cur = controls[Math.max(0, Math.min(Game.settingsFocus || 0, controls.length - 1))];
      if (cur && cur.tagName === 'INPUT' && cur.type === 'range') {
        adjustRangeValue(cur, hdir);
        applySettingsFocus();
      } else {
        Game.settingsFocus = ((Game.settingsFocus || 0) + hdir + controls.length) % controls.length;
        applySettingsFocus();
      }
    }
  }

  function vehiclePanelControls() {
    const panel = $('vehiclePanel');
    if (!panel) return [];
    return Array.prototype.slice.call(panel.querySelectorAll('.vehBtn'));
  }

  function applyVehiclePanelFocus(scroll) {
    const panel = $('vehiclePanel');
    const controls = vehiclePanelControls();
    if (!panel || !controls.length) return null;
    Game.vehPanelFocus = Math.max(0, Math.min(controls.length - 1, Game.vehPanelFocus || 0));
    return applyPadFocus(panel, controls, Game.vehPanelFocus, null, scroll !== false);
  }

  function resetVehiclePanelFocus() {
    const controls = vehiclePanelControls();
    if (!controls.length) return;
    let idx = 0;
    for (let i = 0; i < controls.length; i++) {
      if (controls[i].dataset.key === Game.activeKey) { idx = i; break; }
    }
    Game.vehPanelFocus = idx;
    Game._padRepeat = {};
    applyVehiclePanelFocus(false);
  }

  function vehiclePanelColumns(panel) {
    const list = panel && panel.querySelector ? panel.querySelector('.vehList') : null;
    if (list && typeof window !== 'undefined' && window.getComputedStyle) {
      try {
        const cols = window.getComputedStyle(list).gridTemplateColumns;
        if (cols && cols !== 'none') {
          const n = cols.trim().split(/\s+/).length;
          if (n > 0) return n;
        }
      } catch (e) {}
    }
    return (typeof window !== 'undefined' && window.innerWidth <= 760) ? 3 : 4;
  }

  function handleVehiclePanelGamepad(pad) {
    const panel = $('vehiclePanel');
    const controls = vehiclePanelControls();
    if (!panel || !controls.length) { if (panel) panel.classList.add('hidden'); return; }
    if (pad.cancel || pad.map) {
      panel.classList.add('hidden');
      clearPadFocus(panel);
      return;
    }
    if (pad.pause) {
      panel.classList.add('hidden');
      clearPadFocus(panel);
      if (CC.GTA3UI && CC.GTA3UI.togglePause) CC.GTA3UI.togglePause();
      return;
    }
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const cols = vehiclePanelColumns(panel);
    if (pad.confirm) {
      const cur = controls[Math.max(0, Math.min(controls.length - 1, Game.vehPanelFocus || 0))];
      if (cur) cur.click();
      if (!isPanelOpen('vehiclePanel')) { clearPadFocus(panel); return; }
      applyVehiclePanelFocus();
    }
    const vdir = stepRepeat('vehV', now, pad.menuUp ? -1 : (pad.menuDown ? 1 : 0), 200, 95);
    if (vdir) {
      Game.vehPanelFocus = Math.max(0, Math.min(controls.length - 1, (Game.vehPanelFocus || 0) + vdir * cols));
      applyVehiclePanelFocus();
    }
    const hdir = stepRepeat('vehH', now, pad.menuLeft ? -1 : (pad.menuRight ? 1 : 0), 200, 95);
    if (hdir) {
      Game.vehPanelFocus = Math.max(0, Math.min(controls.length - 1, (Game.vehPanelFocus || 0) + hdir));
      applyVehiclePanelFocus();
    }
  }

  const HUD_DOCK_IDS = ['missionsBtn', 'musicBtn', 'radioBtn', 'settingsBtn', 'vehiclesBtn'];
  function hudDockButtons() {
    return HUD_DOCK_IDS.map(function (id) { return $(id); }).filter(Boolean);
  }

  function applyHudDockFocus() {
    const bar = $('audioBar');
    if (!bar) return;
    if (!Game.hudDockFocus) { clearPadFocus(bar); return; }
    const btns = hudDockButtons();
    if (!btns.length) return;
    Game.hudDockIndex = ((Game.hudDockIndex || 0) % btns.length + btns.length) % btns.length;
    applyPadFocus(bar, btns, Game.hudDockIndex, null, false);
    const btn = btns[Game.hudDockIndex];
    const pop = $('volumePopup'), quick = $('quickMusicVol');
    if (quick) {
      if (btn && btn.id === 'musicBtn' && pop && !pop.classList.contains('hidden')) quick.classList.add('padFocus');
      else quick.classList.remove('padFocus');
    }
  }

  function setHudDockFocus(on) {
    const bar = $('audioBar');
    Game.hudDockFocus = !!on;
    Game._padRepeat = {};
    if (on) {
      if (CC.WeaponWheel && CC.WeaponWheel.forceClose) CC.WeaponWheel.forceClose();
      Game.hudDockIndex = Math.max(0, Math.min(HUD_DOCK_IDS.length - 1, Game.hudDockIndex || 0));
      applyHudDockFocus();
      toast('HUD buttons — D-pad choose · A activate · B back', 2.2);
    } else {
      clearPadFocus(bar);
      closeVolumePopup();
    }
  }

  function handleHudDockGamepad(pad) {
    const btns = hudDockButtons();
    if (!btns.length) { setHudDockFocus(false); return; }
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const cur = btns[Game.hudDockIndex] || btns[0];
    const pop = $('volumePopup');
    const popOpen = !!(pop && !pop.classList.contains('hidden'));
    if (pad.cancel) {
      if (popOpen) { closeVolumePopup(); applyHudDockFocus(); }
      else setHudDockFocus(false);
      return;
    }
    if (pad.map) { setHudDockFocus(false); toggleFullMap(true); return; }
    if (pad.pause) {
      setHudDockFocus(false);
      if (CC.GTA3UI && CC.GTA3UI.togglePause) CC.GTA3UI.togglePause();
      return;
    }
    // The music popup's vertical slider is adjusted directly while it is open.
    if (cur && cur.id === 'musicBtn' && popOpen) {
      const dir = (pad.menuRight || pad.menuUp) ? 1 : ((pad.menuLeft || pad.menuDown) ? -1 : 0);
      const d = stepRepeat('dockAdjust', now, dir, 160, 75);
      if (d) {
        const quick = $('quickMusicVol');
        if (quick) {
          adjustRangeValue(quick, d, 5);
          updateVolumeUI();
        }
      }
      if (pad.confirm) { closeVolumePopup(); applyHudDockFocus(); }
      return;
    }
    stepRepeat('dockAdjust', now, 0, 0, 0);
    const hdir = pad.menuLeft ? -1 : (pad.menuRight ? 1 : 0);
    const vdir = pad.menuUp ? -1 : (pad.menuDown ? 1 : 0);
    let move = 0;
    if (hdir) { const d = stepRepeat('dockH', now, hdir, 200, 95); if (d) move = d; }
    else stepRepeat('dockH', now, 0, 0, 0);
    if (vdir) { const d = stepRepeat('dockV', now, vdir, 200, 95); if (d) move = d; }
    else stepRepeat('dockV', now, 0, 0, 0);
    if (move) {
      const oldId = cur ? cur.id : '';
      Game.hudDockIndex = ((Game.hudDockIndex + move) % btns.length + btns.length) % btns.length;
      const newBtn = btns[Game.hudDockIndex];
      if (oldId === 'musicBtn' && newBtn && newBtn.id !== 'musicBtn') closeVolumePopup();
      applyHudDockFocus();
    }
    if (pad.confirm && cur) {
      if (cur.id === 'missionsBtn' || cur.id === 'settingsBtn' || cur.id === 'vehiclesBtn') {
        setHudDockFocus(false);
        cur.click();
        return;
      }
      if (cur.id === 'musicBtn') {
        cur.click();
        applyHudDockFocus();
        return;
      }
      if (cur.id === 'radioBtn') {
        cur.click();
        applyHudDockFocus();
        return;
      }
    }
  }

  function handleMapGamepad(pad) {
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const last = Game._mapPadAt || now;
    Game._mapPadAt = now;
    const dt = U.clamp((now - last) / 1000, 0, 0.05) || 0.016;
    if (pad.map || pad.cancel) { toggleFullMap(false); return; }
    if (pad.pause || pad.help || pad.spawn) { spawnAtWaypoint(mapCursor()); return; }
    // RT / LT or right stick up/down smoothly enlarge the map around the crosshair.
    const zoomAxis = (pad.rightTrigger || 0) - (pad.leftTrigger || 0) - (Number(pad.rightY) || 0) * 0.75;
    if (Math.abs(zoomAxis) > 0.12) {
      const mag = U.clamp(Math.abs(zoomAxis), 0, 1);
      const cur = U.clamp(Game.mapZoom || 1, 1, 5);
      const factor = Math.pow(1 + 1.9 * mag, dt);
      const next = U.clamp(zoomAxis > 0 ? cur * factor : cur / factor, 1, 5);
      if (Math.abs(next - cur) > 0.0005) setMapZoom(next, mapCursor());
    }
    // Left stick / D-pad pans the enlarged map and carries the crosshair with it.
    const lx = Number(pad.leftX) || 0;
    const ly = Number(pad.leftY) || 0;
    let vx = Math.abs(lx) >= 0.18 ? U.clamp(lx / 0.85, -1, 1) : 0;
    let vy = Math.abs(ly) >= 0.18 ? U.clamp(ly / 0.85, -1, 1) : 0;
    if (pad.menuLeft) vx = -1;
    else if (pad.menuRight) vx = 1;
    if (pad.menuUp) vy = -1;
    else if (pad.menuDown) vy = 1;
    if (vx || vy) {
      const world = C.WORLD;
      const zoom = U.clamp(Game.mapZoom || 1, 1, 5);
      const spanX = (world.maxX - world.minX) / zoom;
      const spanZ = (world.maxZ - world.minZ) / zoom;
      panMapView(vx * spanX * 0.55 * dt, vy * spanZ * 0.55 * dt);
    }
    // Right stick left/right cycles the map action buttons; A activates one.
    const rx = pad.rightX != null ? pad.rightX : (pad.flightRoll || pad.lookX || 0);
    if (Math.abs(rx) > 0.55 && (!Game._mapUiAt || now - Game._mapUiAt > 220)) {
      Game.mapFocus = (Game.mapFocus || 0) + (rx > 0 ? 1 : -1);
      updateMapFocus();
      Game._mapUiAt = now;
    }
    if (pad.confirm) {
      const btns = mapActionButtons();
      const btn = btns[Game.mapFocus || 0];
      if (btn) runMapAction(btn.dataset.mapAction);
    }
  }

  function handleGamepadActions(pad) {
    if (!Game.started) {
      // Any button / trigger / stick press starts from the splash, so even
      // controllers with unusual face-button numbering can begin the game.
      if (pad.start || pad.pause || pad.confirm || pad.cancel || pad.camera ||
          pad.menuOpen || pad.reset || pad.map || pad.radio || pad.horn || pad.music || pad.exit ||
          Math.abs(pad.throttle || 0) > 0.4 || Math.abs(pad.steer || 0) > 0.6 || Math.abs(pad.lift || 0) > 0.6) {
        startOrSkip();
      }
      return;
    }
    if (CC.CutsceneManager && CC.CutsceneManager.isPlaying && CC.CutsceneManager.isPlaying()) {
      if (pad.cancel || pad.confirm || pad.menuOpen || pad.pause) CC.CutsceneManager.skip();
      return;
    }
    // Full-screen map is modal: zoom/pan/waypoint controls consume everything.
    if (Game.mapOpen) { handleMapGamepad(pad); return; }
    if (isPanelOpen('settings')) { handleSettingsGamepad(pad); return; }
    if (isPanelOpen('vehiclePanel')) { handleVehiclePanelGamepad(pad); return; }

    // LB + RB together toggles HUD quick-control dock focus (missions, music,
    // radio, settings, vehicles). Holding the chord cannot re-toggle.
    const both = !!pad.bothBumpers;
    if (both !== Game._dockChordPrev) {
      Game._dockChordPrev = both;
      if (both) setHudDockFocus(!Game.hudDockFocus);
    }
    if (both) return;
    if (Game.hudDockFocus) { handleHudDockGamepad(pad); return; }

    // LB opens the radial weapon wheel. While it is open its tick consumes
    // navigation/confirm/cancel, so vehicle cycling and other actions stop.
    if (CC.WeaponWheel) {
      if (CC.WeaponWheel.isOpen && CC.WeaponWheel.isOpen()) {
        // Start / Options closes the wheel and opens pause in one press.
        if (pad.pause && CC.GTA3UI && CC.GTA3UI.togglePause) CC.GTA3UI.togglePause();
        return;
      }
      if (pad.weaponWheel && CC.WeaponSystem && CC.WeaponSystem.canOpenWheel &&
          CC.WeaponSystem.canOpenWheel()) return;
    }
    // Y / Triangle opens the Mission Menu anywhere in free roam.
    if (pad.menuOpen && CC.MissionMenu && CC.MissionMenu.canOpen) {
      if (!CC.MissionMenu.canOpen() && Game.mapOpen) toggleFullMap(false);
      if (CC.MissionMenu.canOpen() && CC.MissionMenu.open()) return;
    }
    const missionActive = !!(CC.MissionManager && CC.MissionManager.hasActive && CC.MissionManager.hasActive());
    const missionFpv = !!(CC.MissionManager && CC.MissionManager.isFpvControlActive && CC.MissionManager.isFpvControlActive());
    const missionOwnsCamera = !!(CC.MissionManager && CC.MissionManager.ownsGamepadCameraAction && CC.MissionManager.ownsGamepadCameraAction());
    // A gamepad button counts as a user gesture on browsers that allow it.
    if (pad.camera || pad.reset || pad.prevVehicle || pad.nextVehicle || pad.help || pad.spawn || pad.map || pad.music || pad.radio || pad.horn || pad.exit || pad.menuOpen || pad.pause) {
      if (Audio && Audio.unlock) Audio.unlock(); else Audio.init();
      if (CC.GoldenDragonGarden && CC.GoldenDragonGarden.unlockAudio) CC.GoldenDragonGarden.unlockAudio();
    }
    // While a hooker waits at the passenger door, D-pad Right lets her in for
    // the date without stealing the press from the next-vehicle binding or
    // from Start / Options, which always opens the pause menu.
    const hookerAccepted = !!(pad.dpadRight && CC.NPCSystem && CC.NPCSystem.acceptHookerStart &&
      CC.NPCSystem.acceptHookerStart(Game.vehicles[Game.activeKey]));
    // Start / Options opens the pause menu in gameplay.
    if (pad.pause) {
      if (CC.GTA3UI && CC.GTA3UI.togglePause) {
        if (CC.GTA3UI.togglePause()) return;
      }
      // Pause cannot open (e.g. FPV goggles): fall back to settings so Start
      // still gives the player a usable menu.
      toggleSettings();
      return;
    }
    if (pad.music) Audio.toggleMusic();
    if (pad.radio) Audio.cycleStation(1);
    if (pad.horn && !missionFpv) Game.horn();
    if (pad.exit && !missionFpv) {
      if (!(CC.CartelWhiteHouse && CC.CartelWhiteHouse.interact &&
            CC.CartelWhiteHouse.interact(Game.vehicles[Game.activeKey]))) toggleOnFoot();
    }
    if (pad.camera && CC.RocketTelSite && CC.RocketTelSite.activate && CC.RocketTelSite.activate()) return;
    if (pad.camera && !missionOwnsCamera) cycleCamera();
    if (pad.reset) {
      if (!missionActive && !missionFpv) {
        Game.vehicles[Game.activeKey].reset(CC.World);
        toast('Vehicle reset', 1.2);
      }
    }
    if (pad.prevVehicle && !missionActive && !missionFpv) selectVehicleByDelta(-1);
    if (pad.nextVehicle && !hookerAccepted && !missionActive && !missionFpv) selectVehicleByDelta(1);
    if (pad.map) {
      if (missionFpv) return;
      if (isPanelOpen('settings')) toggleSettings(false);
      else toggleFullMap();
    }
  }

  function returnToMenu() {
    if (!Game.started) return;

    if (CC.CutsceneManager && CC.CutsceneManager.isPlaying && CC.CutsceneManager.isPlaying()) {
      CC.CutsceneManager.stop();
    }
    if (CC.MissionManager && CC.MissionManager.resetForTitle) CC.MissionManager.resetForTitle();
    if (CC.WeaponSystem && CC.WeaponSystem.resetForTitle) CC.WeaponSystem.resetForTitle();
    if (CC.InteriorSystem && CC.InteriorSystem.current) CC.InteriorSystem.leave();
    if (Game.activeKey === 'fpv') exitFpv();
    if (CC.MissileComplex && CC.MissileComplex.reset) CC.MissileComplex.reset();
    if (Game.mapOpen) toggleFullMap(false);
    if (Game.safeHouse) {
      Game.safeHouse = null;
      const ped = Game.vehicles.pedestrian;
      if (ped) { ped.inSafeHouse = false; ped.group.visible = true; }
    }
    if (Game.privateMoment) {
      Game.privateMoment = null;
      const fade = $('privateFade');
      if (fade) fade.classList.remove('show');
    }
    if (Game.ride) { try { Game.ride.finish(); } catch (e) {} Game.ride = null; }
    if (Game.outcomeFx) Game.outcomeFx = null;
    if (CC.GTA3UI && CC.GTA3UI.reset) CC.GTA3UI.reset();
    toggleSettings(false);
    const helpPanel = $('help');
    if (helpPanel) helpPanel.classList.add('hidden');
    stopLoadingMedia();
    Game.started = false;
    Game.keys = {};
    Game.pendingFreeRoam = false;
    if (Audio && Audio.stopMusic) Audio.stopMusic();
    stopIntroMusic();
    startIntroMusic();
    Game.townReadyScreen = false;
    Game.activeKey = 'coupe';
    const splash = $('splash');
    if (splash) splash.classList.remove('splashGone');
    setSplashReady(true);
    updateSplashFocus();
    toast('Returned to menu', 1.6);
  }

  /* ---------- input ---------- */
  function bindInput() {
    window.addEventListener('keydown', function (e) {
      const k = e.key.toLowerCase();
      if (!e.repeat && Audio && Audio.unlock) Audio.unlock();
      if (!e.repeat && CC.GoldenDragonGarden && CC.GoldenDragonGarden.unlockAudio) CC.GoldenDragonGarden.unlockAudio();
      // In-engine cutscenes are modal: skip on Space/Enter/Esc/E/X, swallow
      // every other control so the player cannot wander or open menus mid-shot.
      if (CC.CutsceneManager && CC.CutsceneManager.isPlaying && CC.CutsceneManager.isPlaying()) {
        if (!e.repeat && (k === ' ' || k === 'enter' || k === 'escape' || k === 'e' || k === 'x')) {
          e.preventDefault();
          CC.CutsceneManager.skip();
        } else if (k === ' ' || k.indexOf('arrow') === 0) {
          e.preventDefault();
        }
        return;
      }
      // Mission Menu is a modal overlay: it consumes every key while open.
      if (CC.MissionMenu && CC.MissionMenu.isOpen && CC.MissionMenu.isOpen()) {
        if (k === 'enter' || k === ' ' || k === 'escape' || k.indexOf('arrow') === 0 || k === 'tab') e.preventDefault();
        CC.MissionMenu.handleKey(k, e);
        return;
      }
      // The weapon wheel is modal without pausing the world. It consumes every
      // key while open, then Tab opens it only in valid on-foot free gameplay.
      if (CC.WeaponWheel && CC.WeaponWheel.isOpen && CC.WeaponWheel.isOpen()) {
        if (k === 'tab' || k === 'escape' || k === 'enter' || k === ' ' || k.indexOf('arrow') === 0) e.preventDefault();
        CC.WeaponWheel.handleKey(k, e);
        return;
      }
      if (k === 'tab' && CC.WeaponWheel && Game.started && !Game.paused && !Game.mapOpen) {
        e.preventDefault();
        if (CC.WeaponWheel.toggle && CC.WeaponWheel.toggle()) return;
      }
      // M opens the Mission Menu anywhere in free roam (closing the map first).
      if (k === 'm' && CC.MissionMenu && Game.started && !Game.paused &&
          !(CC.GTA3UI && CC.GTA3UI.pause && CC.GTA3UI.pause.open) &&
          !(CC.InteriorSystem && CC.InteriorSystem.current)) {
        if (Game.mapOpen) toggleFullMap(false);
        if (CC.MissionMenu.canOpen && CC.MissionMenu.canOpen()) {
          e.preventDefault();
          Audio.init();
          if (CC.MissionMenu.open()) return;
        }
      }
      // During an active mission, block vehicle-switch/exit keys the mission owns.
      if (CC.MissionManager && CC.MissionManager.handleKey && CC.MissionManager.handleKey(e)) {
        e.preventDefault();
        return;
      }
      if (k === 'escape') {
        if (Game.mapOpen) { toggleFullMap(false); return; }
        if (Game.activeKey === 'fpv') { exitFpv(); return; }
        if (CC.InteriorSystem && CC.InteriorSystem.current) { CC.InteriorSystem.leave(); return; }
        const settings = $('settings');
        if (settings && !settings.classList.contains('hidden')) { toggleSettings(false); return; }
        const helpPanel = $('help');
        if (helpPanel && !helpPanel.classList.contains('hidden')) { helpPanel.classList.add('hidden'); return; }
        if (CC.GTA3UI && CC.GTA3UI.togglePause) { CC.GTA3UI.togglePause(); return; }
        returnToMenu();
        return;
      }
      // GTA III pause menu: simulation is frozen, keys drive the menu instead.
      if (Game.paused) {
        if (k === 'p') { if (CC.GTA3UI) CC.GTA3UI.togglePause(); return; }
        if (!CC.GTA3UI || !CC.GTA3UI.pauseKey) return;
        if (k === 'arrowup' || k === 'w') { e.preventDefault(); CC.GTA3UI.pauseKey('up'); }
        else if (k === 'arrowdown' || k === 's') { e.preventDefault(); CC.GTA3UI.pauseKey('down'); }
        else if (k === 'enter' || k === ' ') { e.preventDefault(); CC.GTA3UI.pauseKey('enter'); }
        return;
      }
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && k !== 'p') return;
      if (!Game.started) {
        if (k === 'arrowleft' || k === 'arrowright') {
          e.preventDefault();
          // single start button
          updateSplashFocus();
          return;
        }
        if (k === 'enter' || k === ' ') { e.preventDefault(); startOrSkip(); }
        return;
      }
      Audio.init();
      Game.keys[k] = true;
      // Missile City TEL / elevator / radar input hook (consumes handled keys).
      if (CC.MissileComplex && CC.MissileComplex.onKeyDown && CC.MissileComplex.onKeyDown(e, Game)) return;
      // PS2 pipeline hotkeys: Shift+F2 render mode, Shift+F3 dither pass,
      // Shift+F4 atmosphere. macOS maps bare F2/F3/F4 to Mission Control /
      // media keys, so the working binding adds Shift; bare F-keys still work
      // wherever the OS passes them through (PC, Fn-lock, standard function keys).
      if (k === 'f2' || k === 'f3' || k === 'f4') {
        e.preventDefault();
        if (e.repeat) return;
        if (CC.PS2Pipeline && CC.PS2Pipeline.ready) {
          let label = '';
          if (k === 'f2') {
            label = CC.PS2Pipeline.cycleMode();
            try { if (CC.PS2Pipeline.mode) localStorage.setItem('cc.renderMode', CC.PS2Pipeline.mode().id); } catch (err) {}
            updateResolutionUI();
          } else if (k === 'f3') label = CC.PS2Pipeline.toggleDither();
          else label = CC.PS2Pipeline.cycleAtmosphere();
          if (label) toast(label, 1.8);
          if (CC.GTA3UI && CC.GTA3UI.refreshPauseLive) CC.GTA3UI.refreshPauseLive();
        }
        return;
      }
      if (Game.mapOpen) {
        const step = e.shiftKey ? 30 : 10;
        if (k === 'arrowleft' || k === 'a') { moveMapCursor(-step, 0); return; }
        if (k === 'arrowright' || k === 'd') { moveMapCursor(step, 0); return; }
        if (k === 'arrowup' || k === 'w') { moveMapCursor(0, -step); return; }
        if (k === 'arrowdown' || k === 's') { moveMapCursor(0, step); return; }
        if (k === '=' || k === '+' ) { setMapZoom((Game.mapZoom || 1) * 1.2, mapCursor()); return; }
        if (k === '-' || k === '_' ) { setMapZoom((Game.mapZoom || 1) / 1.2, mapCursor()); return; }
        if (k === 'tab') { e.preventDefault(); Game.mapFocus = (Game.mapFocus || 0) + (e.shiftKey ? -1 : 1); updateMapFocus(); return; }
        if (k === 'enter' || k === ' ') {
          e.preventDefault();
          const btns = mapActionButtons(); const btn = btns[Game.mapFocus || 0];
          if (btn) runMapAction(btn.dataset.mapAction);
          return;
        }
        if (k === 'n') { runMapAction('navigate'); return; }
        if (k === 'g' || k === 't') { spawnAtWaypoint(mapCursor()); return; }
        if (k === 'm') { toggleFullMap(false); return; }
        if (k === 'q' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); returnToMenu(); return; }
        return;
      }
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'shift', 'q', 'z'].includes(k)) e.preventDefault();
      if (k === '0') {
        if (Game.activeKey === 'fpv') exitFpv();
        else selectVehicle('fpv');
      }
      if (k === 'j') selectVehicle('jetpack');
      if (k === 'i') selectVehicle('submarine');
      if (k === 'k') selectVehicle('c10');
      if (k === 't' && CC.RocketTelSite && CC.RocketTelSite.activate && CC.RocketTelSite.activate()) return;
      if (k >= '1' && k <= '9') {
        const key = CC.vehicleOrder[Number(k) - 1];
        if (key && key !== Game.activeKey) selectVehicle(key);
      }
      if (k === 'e') {
        if (CC.CartelWhiteHouse && CC.CartelWhiteHouse.interact &&
            CC.CartelWhiteHouse.interact(Game.vehicles[Game.activeKey])) {
          e.preventDefault();
          return;
        }
        const activeBoat = Game.vehicles[Game.activeKey];
        const fuelSys = CC.Details && CC.Details.marinaFuelSystem;
        if (fuelSys && activeBoat && fuelSys.isInZone && fuelSys.isInZone(activeBoat) &&
            activeBoat.fuel < activeBoat.maxFuel) {
          // Hold E in the fuel zone instead of bailing out of the boat.
        } else {
          toggleOnFoot();
        }
      }
      if (k === 'u') selectVehicle('bus');
      if (k === 'enter' && CC.NPCSystem && CC.NPCSystem.acceptHookerStart &&
          CC.NPCSystem.acceptHookerStart(Game.vehicles[Game.activeKey])) {
        e.preventDefault();
        return;
      }
      if (k === 'x' && !e.repeat) Game.horn();
      if (k === 'n') Audio.toggleMusic();
      if (k === 'b') Audio.cycleStation(1);
      if (k === 'p') {
        if (CC.GTA3UI && CC.GTA3UI.togglePause) CC.GTA3UI.togglePause();
        else toggleSettings();
      }
      if (k === 'q' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); returnToMenu(); }
      if (k === 'v') cycleWeather();
      if (k === 'c') cycleCamera();
      if (k === 'r') {
        Game.vehicles[Game.activeKey].reset(CC.World);
        toast('Vehicle reset', 1.2);
      }
      if (k === 'h') $('help').classList.toggle('hidden');
      if (k === 'm') toggleFullMap();
      if (k === 'g') spawnAtWaypoint();
    });
    window.addEventListener('keyup', function (e) { Game.keys[e.key.toLowerCase()] = false; });
    window.addEventListener('pointerdown', function (e) {
      if (Audio && Audio.unlock) Audio.unlock(); else Audio.init();
      if (Game.hudDockFocus && !(e.target && e.target.closest && e.target.closest('#audioBar'))) {
        setHudDockFocus(false);
      }
      if (e.button === 0 && Game.renderer && e.target === Game.renderer.domElement &&
          !(CC.MissileComplex && CC.MissileComplex.isDriving && CC.MissileComplex.isDriving()) &&
          CC.WeaponSystem && CC.WeaponSystem.canUseWeapons && CC.WeaponSystem.canUseWeapons() &&
          !(CC.WeaponWheel && CC.WeaponWheel.isOpen && CC.WeaponWheel.isOpen())) {
        CC.WeaponSystem.mouseHeld = true;
        CC.WeaponSystem.fire();
        e.preventDefault();
      } else if (e.button === 2 && Game.renderer && e.target === Game.renderer.domElement &&
          !(CC.MissileComplex && CC.MissileComplex.isDriving && CC.MissileComplex.isDriving()) &&
          CC.WeaponSystem && CC.WeaponSystem.beginAim && CC.WeaponSystem.beginAim()) {
        e.preventDefault();
        try {
          if (Game.renderer.domElement.requestPointerLock) Game.renderer.domElement.requestPointerLock();
        } catch (err) {}
      }
    });
    window.addEventListener('pointerup', function (e) {
      if (!CC.WeaponSystem) return;
      if (e.button === 0) CC.WeaponSystem.mouseHeld = false;
      if (e.button === 2 && CC.WeaponSystem.endAim) CC.WeaponSystem.endAim();
    });
    window.addEventListener('pointercancel', function () {
      if (CC.WeaponSystem) {
        CC.WeaponSystem.mouseHeld = false;
        if (CC.WeaponSystem.endAim) CC.WeaponSystem.endAim();
      }
    });
    window.addEventListener('contextmenu', function (e) {
      if (Game.renderer && e.target === Game.renderer.domElement && CC.WeaponSystem) e.preventDefault();
    });
    window.addEventListener('mousemove', function (e) {
      const S = CC.WeaponSystem;
      if (!S || !S.aiming || !Game.renderer || document.pointerLockElement !== Game.renderer.domElement) return;
      S._aimYaw += (e.movementX || 0) * 0.0022;
      S._aimPitch = Math.max(-0.78, Math.min(0.72, S._aimPitch - (e.movementY || 0) * 0.0018));
    });
    document.addEventListener('pointerlockchange', function () {
      const S = CC.WeaponSystem;
      if (S && S.mouseAim && (!document.pointerLockElement || document.pointerLockElement !== Game.renderer.domElement) && S.endAim) {
        S.endAim();
      }
    });
    window.addEventListener('blur', function () {
      Game.keys = {};
      if (CC.WeaponSystem) CC.WeaponSystem.mouseHeld = false;
    });
    document.querySelectorAll('.vehBtn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        Audio.init();
        if (btn.dataset.key !== Game.activeKey) selectVehicle(btn.dataset.key);
        const panel = $('vehiclePanel');
        if (panel) {
          panel.classList.add('hidden');
          clearPadFocus(panel);
        }
        btn.blur();
      });
    });
    function closeVolumePopup() {
      const pop = $('volumePopup'), btn = $('musicBtn');
      if (pop) pop.classList.add('hidden');
      if (btn) {
        btn.classList.remove('active');
        btn.setAttribute('aria-expanded', 'false');
      }
    }

    const startBtn = $('startBtn');
    if (startBtn) startBtn.addEventListener('click', function () { startOrSkip(); });
    const musicBtn = $('musicBtn');
    if (musicBtn) musicBtn.addEventListener('click', function () {
      Audio.init();
      const pop = $('volumePopup');
      if (pop) {
        const open = !pop.classList.toggle('hidden');
        musicBtn.classList.toggle('active', open);
        musicBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (open) {
          const quick = $('quickMusicVol');
          if (quick) quick.value = Math.round((Audio.volumes.music || 0) * 100);
          updateVolumeUI();
        }
      }
      musicBtn.blur();
    });
    const quickMusicVol = $('quickMusicVol');
    if (quickMusicVol) {
      quickMusicVol.addEventListener('input', function () {
        Audio.init();
        Audio.setMusicVolume(Number(quickMusicVol.value) / 100);
      });
      quickMusicVol.addEventListener('change', function () { quickMusicVol.blur(); });
    }
    const radioBtn = $('radioBtn');
    if (radioBtn) radioBtn.addEventListener('click', function () {
      Audio.init();
      closeVolumePopup();
      Audio.cycleStation(1);
      radioBtn.blur();
    });
    const vehiclesBtn = $('vehiclesBtn');
    if (vehiclesBtn) vehiclesBtn.addEventListener('click', function () {
      closeVolumePopup();
      const panel = $('vehiclePanel');
      if (panel) {
        const willOpen = panel.classList.contains('hidden');
        panel.classList.toggle('hidden');
        if (willOpen) resetVehiclePanelFocus();
        else clearPadFocus(panel);
      }
      vehiclesBtn.blur();
    });
    const settingsBtn = $('settingsBtn');
    if (settingsBtn) settingsBtn.addEventListener('click', function () {
      closeVolumePopup();
      const vp = $('vehiclePanel');
      if (vp && !vp.classList.contains('hidden')) { vp.classList.add('hidden'); clearPadFocus(vp); }
      toggleSettings();
      settingsBtn.blur();
    });
    const missionsBtn = $('missionsBtn');
    if (missionsBtn) missionsBtn.addEventListener('click', function () {
      Audio.init();
      closeVolumePopup();
      const help = $('help');
      if (help) help.classList.add('hidden');
      const settings = $('settings');
      if (settings) { settings.classList.add('hidden'); clearPadFocus(settings); }
      const vehiclePanel = $('vehiclePanel');
      if (vehiclePanel) { vehiclePanel.classList.add('hidden'); clearPadFocus(vehiclePanel); }
      if (Game.hudDockFocus) setHudDockFocus(false);
      if (Game.mapOpen) toggleFullMap(false);
      if (CC.GTA3UI && CC.GTA3UI.pause && CC.GTA3UI.pause.open) CC.GTA3UI.closePause();
      if (CC.MissionMenu) {
        if (CC.MissionMenu.isOpen && CC.MissionMenu.isOpen()) CC.MissionMenu.close();
        else if (CC.MissionMenu.open && !CC.MissionMenu.open() && Game.showMessage) {
          Game.showMessage('Mission Menu unavailable right now', 1.8);
        }
      }
      missionsBtn.blur();
    });
    const settingsClose = $('settingsClose');
    if (settingsClose) settingsClose.addEventListener('click', function () { toggleSettings(false); });
    const menuBtn = $('menuBtn');
    if (menuBtn) menuBtn.addEventListener('click', function () { returnToMenu(); menuBtn.blur(); });
    const weatherBtn = $('weatherBtn');
    if (weatherBtn) weatherBtn.addEventListener('click', function () { cycleWeather(); weatherBtn.blur(); });

    const fullscreenBtn = $('fullscreenBtn');
    if (fullscreenBtn) fullscreenBtn.addEventListener('click', function () {
      toggleFullscreen();
      fullscreenBtn.blur();
    });
    document.querySelectorAll('.resBtn[data-res]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setRenderMode(btn.dataset.res);
        if (btn.blur) btn.blur();
      });
    });
    // Full screen is manual via the FULL SCREEN button.
    if (document.addEventListener) {
      document.addEventListener('fullscreenchange', updateFullscreenUI);
      document.addEventListener('webkitfullscreenchange', updateFullscreenUI);
    }
    updateFullscreenUI();

    [['masterVol', 'setMasterVolume'], ['musicVol', 'setMusicVolume'], ['sfxVol', 'setSfxVolume']].forEach(function (row) {
      const slider = $(row[0]);
      if (!slider) return;
      slider.addEventListener('input', function () {
        Audio.init();
        Audio[row[1]](Number(slider.value) / 100);
      });
    });
    const timeSlider = $('timeSlider');
    if (timeSlider && CC.Weather) {
      timeSlider.addEventListener('input', function () {
        CC.Weather.timeOfDay = Number(timeSlider.value) / 100;
        updateWorldUI();
      });
      timeSlider.addEventListener('change', function () { timeSlider.blur(); });
    }
    bindFullMapUI();
    updateAudioUI();
  }

  function readInput(pad, v) {
    if (!Game.started) {
      // Only the pre-start splash needs this object; do not allocate it on
      // every gameplay frame.
      return {
        throttle: 0, steer: 0, yaw: 0, lift: 0, pitch: 0, roll: 0,
        handbrake: false, boost: false, dive: false, climb: false, descend: false,
        fpvPitch: 0, fpvRoll: 0, fpvYaw: 0
      };
    }
    const k = Game.keys || {};
    const uiFocus = !!(Game.hudDockFocus || isPanelOpen('settings') || isPanelOpen('vehiclePanel'));
    const p = uiFocus ? {} : (pad || {});
    const isAircraft = !!(v && v.isAircraft);
    const isHover = isAircraft && (v.key === 'fpv' || !!v.spec.hover);
    const keyThrottle = (k['w'] || k['arrowup'] ? 1 : 0) - (k['s'] || k['arrowdown'] ? 1 : 0);
    const keySteer = (k['d'] || k['arrowright'] ? 1 : 0) - (k['a'] || k['arrowleft'] ? 1 : 0);
    const keyYaw = (k['z'] ? 1 : 0) - (k['q'] ? 1 : 0);
    const keyLift = (k['shift'] ? 1 : 0) - (k[' '] ? 1 : 0);
    // Dedicated analog flight axes from Gamepad.read(); the generic aliases are
    // kept for keyboard-driven tests and older callers.
    const padYaw = p.flightYaw != null ? p.flightYaw : (p.yaw || 0);
    const padPitch = p.flightPitch != null ? p.flightPitch : (p.pitch || 0);
    const padRoll = p.flightRoll != null ? p.flightRoll : (p.roll || 0);

    let throttle = keyThrottle + (p.throttle || 0);
    let steer = -(keySteer + (p.steer || 0)); // ground steering is visually inverted
    let pitch = padPitch;
    let roll = padRoll;
    let yaw = keyYaw + padYaw;
    let lift = keyLift + (p.lift || 0);

    if (isHover) {
      // Helicopters and the quad use Mode 2: left stick up/down is collective
      // lift with a centred hold, left X is yaw, right X/Y is roll and pitch.
      // The keyboard mirrors that with W/S, A/D, Q/Z and Shift/Space.
      pitch = keyThrottle + padPitch;
      // Flight models use the visual-left lateral axis internally, so negate
      // the raw stick/keyboard roll here: pressing right / pushing the right
      // stick right must roll and strafe to the right for every aircraft
      // (the old code only negated the drone/jetpack and left the helicopter
      // and plane reversed).
      roll = -(keySteer + padRoll);
      throttle = p.throttle || 0;
      steer = 0;
    } else if (isAircraft) {
      // A plane's left stick is airspeed; right-stick pitch climbs or dives and
      // right-stick roll banks into a turn. Left X adds rudder yaw. Keyboard
      // Shift/Space stay as a climb/dive fallback when the stick is centred.
      roll = -(keySteer + padRoll);
      if (Math.abs(pitch) < 0.02 && keyLift) pitch = -keyLift;
    }

    return {
      throttle: U.clamp(throttle, -1, 1),
      steer: U.clamp(steer, -1, 1),
      yaw: U.clamp(yaw, -1, 1),
      lift: U.clamp(lift, -1, 1),
      pitch: U.clamp(pitch, -1, 1),
      roll: U.clamp(roll, -1, 1),
      handbrake: !!k[' '] || !!p.handbrake,
      // On land Space / A jumps; in water the same control keeps diving.
      jump: !!k[' '] || !!p.jump,
      // Space / A doubles as the pedestrian dive button and the aircraft descend button.
      dive: !!k[' '] || !!p.handbrake,
      boost: !!k['shift'] || !!p.boost,
      // Explicit aircraft vertical axes; boost/handbrake remain keyboard fallbacks.
      climb: !!k['shift'] || !!p.boost,
      descend: !!k[' '] || !!p.handbrake,
      // Legacy acro aliases kept for the drone and older callers.
      fpvPitch: U.clamp(pitch, -1, 1),
      fpvRoll: U.clamp(roll, -1, 1),
      fpvYaw: U.clamp(yaw, -1, 1)
    };
  }

  function selectVehicleByDelta(delta) {
    const i = CC.vehicleOrder.indexOf(Game.activeKey);
    const next = CC.vehicleOrder[(i + delta + CC.vehicleOrder.length) % CC.vehicleOrder.length];
    if (next && next !== Game.activeKey) selectVehicle(next);
  }

  // single start button; no splashFocus needed
  function updateSplashFocus() {
    const btn = $('startBtn');
    if (btn) { btn.classList.add('focused'); btn.focus({ preventScroll: true }); }
  }

  function showAirportDisplays(usedSpawn) {
    (CC.aircraftSpawns || []).forEach(function (s) {
      if (s.model) s.model.visible = !s.stolen && s !== usedSpawn;
    });
  }

  function nearestSubmarineSpawn(pos) {
    const list = CC.submarineSpawns || [];
    let best = null, bestD = Infinity;
    list.forEach(function (s) {
      if (!s) return;
      const d = Math.hypot(s.x - pos.x, s.z - pos.z);
      if (d < bestD) { bestD = d; best = s; }
    });
    return best;
  }

  function selectVehicle(key, poseOverride, aircraftSpawn, appearance) {
    if (CC.WeaponWheel && CC.WeaponWheel.forceClose) CC.WeaponWheel.forceClose();
    if (CC.WeaponSystem) {
      CC.WeaponSystem.mouseHeld = false;
      if (CC.WeaponSystem.endAim) CC.WeaponSystem.endAim();
    }
    const previousSubSpawn = Game.activeSubmarineSpawn;
    if (previousSubSpawn && key !== 'submarine') {
      if (previousSubSpawn.model) previousSubSpawn.model.visible = true;
      previousSubSpawn.disabled = false;
      previousSubSpawn.stolen = false;
      Game.activeSubmarineSpawn = null;
    }
    if (CC.InteriorSystem && CC.InteriorSystem.current) {
      toast('Leave the venue first', 1.8);
      return false;
    }
    if (Game.safeHouse && key !== 'pedestrian') {
      toast('Leave the safe house first', 1.8);
      return false;
    }
    if (Game.ride && key !== 'pedestrian') {
      toast('Finish the ride first', 1.8);
      return false;
    }
    const old = Game.vehicles[Game.activeKey];
    const next = Game.vehicles[key];
    if (!next) return false;
    if (Game.entryAnim) cancelVehicleEntry();
    // When the goggles come off, the pedestrian/car left at the launch point
    // must disappear unless it is the vehicle we are returning to. Otherwise
    // switching from FPV straight to another car leaves a duplicate bystander.
    const fpvPilotEntity = old && old.isFpv && Game.fpvPilot
      ? Game.vehicles[Game.fpvPilot.key] : null;
    let pose = { x: old.pos.x, z: old.pos.z, h: old.heading, s: old.speed * 0.7 };
    let usedSpawn = null;
    let fpvLaunch = null;
    const oldIsGround = old && !old.isAircraft && !old.isPedestrian &&
      !(old.spec && (old.spec.water || old.spec.submarine));
    if (oldIsGround && key !== Game.activeKey && old.pos &&
        !(CC.inAirbaseZone && CC.inAirbaseZone(old.pos.x, old.pos.z, 1))) {
      Game.lastGroundPose = { x: old.pos.x, z: old.pos.z, h: old.heading || 0 };
    }
    // FPV launches from the airbase launch pad; the remote pilot stays behind
    // at the current vehicle/pedestrian coordinates.
    if (key === 'fpv' && old !== next && !aircraftSpawn) {
      const matches = (CC.aircraftSpawns || []).filter(function (s) { return s.key === 'fpv'; });
      const padSpawn = matches.length
        ? matches[next.spawnIndex % matches.length]
        : CC.aircraftSpawn('fpv', 0);
      if (padSpawn) {
        usedSpawn = padSpawn;
        const idx = (CC.aircraftSpawns || []).indexOf(padSpawn);
        if (idx >= 0) next.spawnIndex = idx;
      }
      const spot = padSpawn || { x: -48, z: -318, heading: 0, altitude: next.spec.defaultAltitude || 2.2 };
      const ground = old.isAircraft ? CC.heightAt(old.pos.x, old.pos.z) : 0;
      const pilotAltitude = old.isAircraft
        ? Math.max(next.spec.minAltitude || 0.8, old.pos.y - ground)
        : undefined;
      fpvLaunch = {
        key: old.key, x: old.pos.x, z: old.pos.z, h: old.heading,
        s: old.speed * 0.7, altitude: pilotAltitude,
        aircraftSpawn: Game.activeAircraftSpawn || null
      };
      const launchAlt = spot.altitude == null
        ? (next.spec.defaultAltitude || 2.2) : spot.altitude;
      if (next.claimPilotPose) next.claimPilotPose(spot.x, spot.z, spot.heading || 0, launchAlt);
      else next.setPose(spot.x, spot.z, spot.heading || 0, 0, launchAlt);
      pose = { x: spot.x, z: spot.z, h: spot.heading || 0, s: 0, altitude: launchAlt };
    } else if (poseOverride) {
      pose = poseOverride;
      // Boarded aircraft arrive with both a pose override and their exact
      // spawn. Keep tracking that spawn even when the override branch wins,
      // otherwise smuggling/pausing and exit-on-foot lose the craft identity.
      if (next.isAircraft) {
        usedSpawn = aircraftSpawn || null;
        if (!usedSpawn) {
          const matches = (CC.aircraftSpawns || []).filter(function (s) { return s.key === key; });
          for (let i = 0; i < matches.length; i++) {
            if (Math.hypot(matches[i].x - pose.x, matches[i].z - pose.z) < 2) {
              usedSpawn = matches[i];
              break;
            }
          }
        }
        if (usedSpawn) {
          const idx = (CC.aircraftSpawns || []).indexOf(usedSpawn);
          if (idx >= 0) next.spawnIndex = idx;
        }
      }
    } else if (old.spec.submarine && key === 'pedestrian') {
      const sp = previousSubSpawn || nearestSubmarineSpawn(old.pos);
      if (sp && sp.pedPose) pose = { x: sp.pedPose.x, z: sp.pedPose.z, h: sp.pedPose.h || 0, s: 0 };
      else pose = { x: old.pos.x + 6, z: old.pos.z, h: old.heading, s: 0 };
    } else if (old.isAircraft && key === 'pedestrian') {
      // Stepping out of an aircraft in flight returns you to its airport spot;
      // otherwise step to one side of the landed craft, not through its mesh.
      // Use the deck-aware surface height so landing on the raised runway
      // counts as landed rather than airborne at the high west end.
      const exitGround = CC.getSurfaceHeight
        ? CC.getSurfaceHeight(old.pos.x, old.pos.z, { mode: 'pedestrian', y: old.pos.y })
        : CC.heightAt(old.pos.x, old.pos.z);
      const airborne = old.pos.y - exitGround > 5;
      const spawn = airborne
        ? (Game.activeAircraftSpawn || CC.aircraftSpawn(old.key, old.spawnIndex || 0))
        : null;
      pose = spawn
        ? { x: spawn.x + 7, z: spawn.z, h: spawn.heading, s: 0 }
        : {
          x: old.pos.x + Math.cos(old.heading) * 7,
          z: old.pos.z - Math.sin(old.heading) * 7,
          h: old.heading,
          s: 0
        };
    } else if ((key === 'boat' || key === 'submarine') && (!old.spec.water || old.isAircraft)) {
      // The boat starts from its marina slip; the submarine uses the oil-terminal berth.
      const waterSpawn = key === 'submarine' ? (CC.submarineSpawn || CC.marinaSpawn) : CC.marinaSpawn;
      pose = { x: waterSpawn.x, z: waterSpawn.z, h: waterSpawn.heading, s: 0 };
    } else if (old.spec.water && key !== 'boat' && !next.isAircraft && CC.launchSpawn) {
      // Stepping off a boat puts you on the launch ramp.
      pose = { x: CC.launchSpawn.x, z: CC.launchSpawn.z, h: CC.launchSpawn.heading, s: 0 };
    } else if (next.spec && next.spec.jetpack) {
      // Jetpack equips just east of the airbase FPV launch pad.
      const spawn = CC.aircraftSpawn
        ? CC.aircraftSpawn('jetpack', 0)
        : { x: -40, z: -318, heading: 0, altitude: next.spec.defaultAltitude || 2.2 };
      pose = {
        x: spawn.x, z: spawn.z, h: spawn.heading || 0, s: 0,
        altitude: spawn.altitude == null
          ? (next.spec.defaultAltitude || 2.2) : spawn.altitude
      };
    } else if (next.isAircraft) {
      const matches = (CC.aircraftSpawns || []).filter(function (s) { return s.key === key; });
      if (key === 'plane' && !aircraftSpawn) {
        // Choosing "Plane" as a vehicle always boards the Me-163 Komet.
        usedSpawn = matches.find(function (s) { return s.assetModel === 'me163_komet'; }) ||
          (matches.length ? matches[next.spawnIndex % matches.length] : CC.aircraftSpawn(key, 0));
      } else {
        usedSpawn = aircraftSpawn || (matches.length
          ? matches[next.spawnIndex % matches.length]
          : CC.aircraftSpawn(key, 0));
      }
      const idx = (CC.aircraftSpawns || []).indexOf(usedSpawn);
      if (idx >= 0) next.spawnIndex = idx;
      pose = {
        x: usedSpawn.x, z: usedSpawn.z, h: usedSpawn.heading, s: 0,
        altitude: usedSpawn.altitude
      };
    }
    // Civilian/ground vehicles never spawn inside the fenced airbase. When
    // cycling from an aircraft, FPV or jetpack there, return to the last
    // non-airbase street pose (or the boot ground spawn).
    if (!poseOverride && old !== next && next && !next.isAircraft && !next.isPedestrian &&
        !(next.spec && (next.spec.water || next.spec.submarine)) &&
        CC.inAirbaseZone && CC.inAirbaseZone(pose.x, pose.z, 1)) {
      const safe = Game.lastGroundPose || Game.groundSpawn || { x: -161.5, z: -198.3, h: 0 };
      pose = { x: safe.x, z: safe.z, h: safe.h || 0, s: 0 };
    }
    // Swap the player plane's baked model to match the boarded jet (F-16,
    // Su-27, F-15I, Me-163, Su-25). Selecting "Plane" defaults to the Me-163.
    if (key === 'plane' && next.setPlaneModel) {
      next.setPlaneModel((usedSpawn && usedSpawn.assetModel) || 'me163_komet');
    }
    // A stolen car stays where the player abandons it instead of vanishing.
    if (Game.activeStolenCar && old === Game.vehicles[Game.activeStolenCar.kind] &&
        key !== Game.activeKey && CC.NPCSystem && CC.NPCSystem.releaseStolenCar) {
      CC.NPCSystem.releaseStolenCar({ x: old.pos.x, z: old.pos.z, h: old.heading });
      Game.activeStolenCar = null;
      if (old && typeof old.applyStolenAppearance === 'function') old.applyStolenAppearance(null);
    }
    // Match the vehicle the player just stole instead of using the menu
    // vehicle's stock model/color; restore stock appearance otherwise.
    if (next && typeof next.applyStolenAppearance === 'function') {
      if (appearance) next.applyStolenAppearance(appearance);
      else next.applyStolenAppearance(null);
    }
    if (key === 'submarine') {
      const sp = nearestSubmarineSpawn(pose);
      Game.activeSubmarineSpawn = sp;
      if (sp && sp.model) sp.model.visible = false;
    }
    // Switching to FPV replaces the active body with the quad. The launch
    // vehicle/pedestrian is hidden while the drone is equipped so the airframe
    // never spawns inside its mesh; it returns when the goggles come off.
    if (old !== next) old.setVisible(false);
    Game.resetCameraLook();
    if (next.isAircraft && pose.altitude != null) {
      next.setPose(pose.x, pose.z, pose.h, pose.s, pose.altitude);
    } else {
      next.setPose(pose.x, pose.z, pose.h, pose.s,
        old && old.pos && isFinite(old.pos.y) ? old.pos.y : undefined);
    }
    if (key === 'pedestrian' && old.spec.submarine && previousSubSpawn && previousSubSpawn.pedY != null) {
      next.pos.y = previousSubSpawn.pedY;
      next.syncMesh(0, false);
    }
    next.setVisible(true);
    // Entering a ground vehicle or stepping back onto foot returns to the
    // chase view, so the car or pedestrian stays on screen instead of vanishing
    // behind a hood cam. On foot this is forced even when re-selecting the
    // pedestrian, so a stale Hood/FPV mode can never hide the character.
    if (next.isPedestrian || (!next.isAircraft && old !== next) || (next.isFpv && old !== next)) {
      Game.camMode = 0;
    }
    Game.activeKey = key;
    Game.activeAircraftSpawn = next.isAircraft ? usedSpawn : null;
    showAirportDisplays(Game.activeAircraftSpawn);
    if (next.isFpv && old !== next) {
      Game.fpvPilot = fpvLaunch || Game.fpvPilot;
      next.newSortie();
      next.beginSpawnFlash();
      // Equipping the quad starts in third person. Press C for the goggles;
      // the telemetry overlay only appears in that first-person view.
      setFpvMode(false, next);
      Game.fpvMessage('FPV READY — ' + next.name + ' · C FOR GOGGLES', 2.8);
    } else {
      if (old && old.isFpv) {
        old.spawnFlash = 0;
        old.setVisible(false);
        if (fpvPilotEntity && fpvPilotEntity !== next) fpvPilotEntity.setVisible(false);
      }
      if (!fpvLaunch) Game.fpvPilot = null;
      setFpvMode(false, null);
    }
    // Leaving the goggles snaps the camera back behind the pedestrian instead
    // of drifting from the drone's last position and looking past the model.
    if (next.isPedestrian) {
      setFpvMode(false, Game.vehicles.fpv);
      Game.fpvPilot = null;
      const camEl = $('camMode');
      if (camEl) camEl.textContent = Game.camModes[Game.camMode];
      updateCamera(0, next, {}, true);
    }
    // Keep the last *land* vehicle remembered so E returns to it after a trip.
    if (key !== 'pedestrian' && key !== 'boat' && !next.isAircraft) Game.lastVehicle = key;
    Audio.setVehicle(next.spec);
    if (!(CC.MissionManager && (CC.MissionManager.suppressVehicleToast || CC.MissionManager.hasActive() || CC.MissionManager._finishing))) {
      toast(cleanVehicleToast(next.spec.label + ' — ' + next.spec.desc), 2.4);
    }
    updateVehicleHud();
    if (CC.GTA3UI && CC.GTA3UI.notifyVehicle) CC.GTA3UI.notifyVehicle(next);
    return true;
  }

  function respawnPedestrian(spawn, title, kind, detail) {
    if (!spawn || !Game.vehicles.pedestrian) return;
    if (Game.ride) finishAmusementRide(Game.vehicles.pedestrian);
    selectVehicle('pedestrian', { x: spawn.x, z: spawn.z, h: spawn.heading, s: 0 });
    if (CC.NPCSystem && CC.NPCSystem.clearWanted) CC.NPCSystem.clearWanted();
    if (CC.GTA3UI && CC.GTA3UI.refillVitals) CC.GTA3UI.refillVitals();
    // Booking and hospital both cost the player $100 (or whatever cash is
    // on hand when the balance is lower).
    let fineNote = '';
    if ((kind === 'busted' || kind === 'wasted') && CC.CrimeSystem && CC.CrimeSystem.chargeFine) {
      const taken = CC.CrimeSystem.chargeFine(100);
      if (taken > 0) fineNote = ' $' + taken + ' deducted.';
    }
    bigMessage(title, kind, 3.4);
    toast(detail + fineNote, 4.2);
  }

  Game.busted = function () {
    // Final safety rail: booking can never yank someone out of a moving car.
    const active = Game.vehicles[Game.activeKey];
    if (active && !active.isPedestrian) return;
    respawnPedestrian(CC.policeSpawn, 'Busted', 'busted',
      'Busted — the cops caught you on foot and booked you outside the station.');
  };

  // Only a vehicle that actually catches fire and explodes may call this.
  // Ordinary crash damage just smokes, slows and eventually immobilizes it.
  Game.wasted = function (reason) {
    // Ordinary crashes only damage the car. Only an actual fire that reaches
    // the explosion sends the driver to the hospital.
    if (!/explosion/i.test(String(reason || ''))) return;
    respawnPedestrian(CC.hospitalSpawn, 'Wasted', 'wasted',
      'Wasted — your car caught fire and exploded. The medics patched you up at Coastal General.');
  };

  Game.selectVehicle = selectVehicle;
  Game.exitFpv = exitFpv;

  Game.horn = function () {
    if (!Game.started) return;
    Audio.init();
    const v = Game.vehicles[Game.activeKey];
    if (!v) return;
    if (v.isPedestrian) {
      if (CC.WeaponSystem && CC.WeaponSystem.canUseWeapons && CC.WeaponSystem.canUseWeapons()) {
        CC.WeaponSystem.punch();
        return;
      }
      if (v.downloaded && v.downloaded.trigger) v.downloaded.trigger('Attack');
      if (CC.CrimeSystem && CC.CrimeSystem.attack(v.pos)) return;
    }
    Audio.honk(1);
    if (v.isPedestrian || v.isAircraft || (v.spec && (v.spec.water || v.spec.submarine))) return;
    if (Game.privateMoment || Game.entryAnim) return;
    const npc = CC.NPCSystem;
    if (!npc || !npc.callHooker) return;
    if (npc.hookerState && npc.hookerState.phase === 'waiting' && npc.hookerState.vehicle === v) {
      npc.showHookerLine('do you want to go on a date?');
      return;
    }
    if (!npc.callHooker(v)) {
      toast('No one nearby — try outside the club, bar, massage parlor or motel', 3);
    }
  };
  Game.hookerStart = function () {
    const v = Game.vehicles[Game.activeKey];
    return !!(CC.NPCSystem && CC.NPCSystem.acceptHookerStart && CC.NPCSystem.acceptHookerStart(v));
  };

  function updatePrivateMoment(dt, v) {
    if (!Game.privateMoment) return;
    const npc = CC.NPCSystem;
    if (!npc.companion) {
      Game.privateMoment = null;
      const fade = $('privateFade');
      if (fade) fade.classList.remove('show');
      return;
    }
    Game.privateMoment.timer -= dt;
    if (Game.privateMoment.timer > 0) return;
    npc.completePrivateMoment(v.pos, v.heading);
    Game.privateMoment = null;
    const fade = $('privateFade');
    if (fade) fade.classList.remove('show');
    bigMessage('Private moment', 'private', 2.8);
  }

  Game.bulletHit = function () {
    if (CC.GTA3UI && CC.GTA3UI.damage) CC.GTA3UI.damage(4 + Math.random() * 3);
    if (Game.hitMessageCooldown > 0) return;
    Game.hitMessageCooldown = 1.2;
    toast('Police gunfire!', 1.1);
  };

  function updateVehicleHud() {
    const v = Game.vehicles[Game.activeKey];
    $('vehicleName').textContent = v.spec.label;
    $('vehicleDesc').textContent = v.spec.desc;
    document.querySelectorAll('.vehBtn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.key === Game.activeKey);
    });
  }

  /* ---------- scene ---------- */
  // Decorative sign / UFO / explosion / muzzle lights are a massive per-pixel
  // cost: each visible PointLight or SpotLight adds a shader loop iteration to
  // every lit material in the scene. Keep their emissive meshes, lens flares,
  // cones and glows, but turn the actual light objects into permanently hidden
  // placeholders so systems that toggle intensity/visibility never change the
  // shader light count (which would cause a multi-second recompile hitch).
  let _decorativeLightsSuppressed = false;
  function lockLightOff(light) {
    if (!light) return light;
    if (!light.userData) light.userData = {};
    if (light.userData.__perfLocked) return light;
    light.userData.__perfLocked = true;
    try {
      Object.defineProperty(light, 'visible', {
        configurable: true,
        enumerable: true,
        get: function () { return false; },
        set: function () {}
      });
    } catch (err) {
      light.visible = false;
    }
    return light;
  }
  function suppressDecorativePointSpotLights() {
    if (_decorativeLightsSuppressed || !window.THREE) return;
    _decorativeLightsSuppressed = true;
    CC._lockLightOff = lockLightOff;
    ['PointLight', 'SpotLight'].forEach(function (name) {
      const Orig = THREE[name];
      if (typeof Orig !== 'function' || Orig.__perfLockedCtor) return;
      const Wrapped = function () {
        const args = Array.prototype.slice.call(arguments);
        return lockLightOff(new (Function.prototype.bind.apply(Orig, [null].concat(args)))());
      };
      Wrapped.prototype = Orig.prototype;
      Wrapped.__perfLockedCtor = true;
      try { Object.defineProperty(Wrapped, 'name', { value: Orig.name || name }); } catch (err) {}
      THREE[name] = Wrapped;
    });
  }
  function enforceCoreLightBudget(coreLights) {
    if (!Game.scene) return;
    const keep = new Set(coreLights.filter(Boolean));
    Game.scene.traverse(function (o) {
      if (o && o.isLight && !keep.has(o)) lockLightOff(o);
    });
  }
  // Low-end material tier: PBR/Phong shaders are the single biggest fragment
  // cost after lighting. Mutating the existing material objects in place keeps
  // every external reference (night lighting, weather tint, emissive pulses)
  // working while switching the shader to the much cheaper Lambert path.
  function simplifyMaterialsForLowEnd(root) {
    if (!root) return 0;
    let count = 0;
    const cache = new Map();
    function basicFor(m) {
      if (!m) return m;
      if (cache.has(m)) return cache.get(m);
      // Keep shaders (water/neon/clouds), sprites, lines and existing unlit
      // materials untouched.
      if (m.isMeshBasicMaterial || m.isShaderMaterial || m.isSpriteMaterial ||
          m.isLineBasicMaterial || m.isLineDashedMaterial ||
          !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.isMeshPhongMaterial || m.isMeshLambertMaterial)) {
        cache.set(m, m);
        return m;
      }
      // Keep true transmissive glass/physical panes as-is (very few meshes).
      if (m.transmission != null && m.transmission > 0.05) {
        cache.set(m, m);
        return m;
      }
      const map = m.map || m.emissiveMap || null;
      const color = m.color ? m.color.clone() : new THREE.Color(0xffffff);
      try {
        if (m.emissive && m.color && m.color.getHex() === 0 && m.emissive.getHex() !== 0) {
          color.copy(m.emissive);
        }
      } catch (err) {}
      const b = new THREE.MeshBasicMaterial({
        name: m.name || '',
        color: color,
        map: map,
        alphaMap: m.alphaMap || null,
        vertexColors: !!m.vertexColors,
        transparent: !!m.transparent,
        opacity: m.opacity == null ? 1 : m.opacity,
        alphaTest: m.alphaTest || 0,
        side: m.side,
        depthWrite: m.depthWrite !== false,
        depthTest: m.depthTest !== false,
        blending: m.blending,
        fog: m.fog !== false,
        toneMapped: m.toneMapped !== false,
        polygonOffset: !!m.polygonOffset,
        polygonOffsetFactor: m.polygonOffsetFactor || 0,
        polygonOffsetUnits: m.polygonOffsetUnits || 0
      });
      // A light unlit tint keeps textured walls from blowing out compared with
      // the lit pipeline while preserving readable colours.
      if (map) b.color.multiplyScalar(0.86);
      b.needsUpdate = true;
      cache.set(m, b);
      count++;
      return b;
    }
    root.traverse(function (o) {
      if (!o.material) return;
      if (Array.isArray(o.material)) {
        for (let i = 0; i < o.material.length; i++) o.material[i] = basicFor(o.material[i]);
      } else {
        o.material = basicFor(o.material);
      }
    });
    return count;
  }
  Game.simplifyMaterialsForLowEnd = simplifyMaterialsForLowEnd;

  // Low-end distance culling is applied only while rendering and restored
  // immediately afterwards. That lets us cull dynamic/NPC groups and static
  // roots aggressively without ever fighting a system that owns `.visible`.
  function buildRenderCullList(scene, staticRoots) {
    const entries = [];
    if (!scene) return entries;
    const excluded = new Set();
    excluded.add(CC.World && CC.World.terrain);
    excluded.add(CC.World && CC.World.ocean);
    if (CC.World && CC.World.terrainExtension) {
      for (let i = 0; i < CC.World.terrainExtension.length; i++) excluded.add(CC.World.terrainExtension[i]);
    }
    scene.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    const sphere = new THREE.Sphere();
    for (let ci = 0; ci < scene.children.length; ci++) {
      const root = scene.children[ci];
      if (!root || excluded.has(root)) continue;
      if (root.isLight || root.isCamera) continue;
      if (root.userData && root.userData.alwaysVisible) continue;
      const rn = String(root.name || '');
      if (/^(PSXCloud|Storm|LineSegments|Scene|PSXWater)/.test(rn)) {
        // On the low-end tier keep the sky dome (it carries the day/night
        // gradient, sun/moon and stars) but hide the cirrus shell and cloud
        // instances, which are expensive full-screen alpha layers.
        if (CC.perfLowEnd && /^PSXCloudSystem/.test(rn)) {
          root.visible = true;
          root.traverse(function (o) {
            if (o !== root && /^(PSXCloudCirrusLayer|PSXCloud_(?!SkyDome))/.test(String(o.name || ''))) {
              o.visible = false;
            }
          });
        }
        continue;
      }
      // Low-end drops the whole-map grass layer (23 draw calls for tiny blades).
      if (CC.perfLowEnd && /^PSXGrass/.test(rn)) {
        root.visible = false;
        root.userData.__lowEndHidden = true;
        continue;
      }
      const box = new THREE.Box3();
      let meshes = 0, bad = false;
      root.traverse(function (o) {
        if (!o.isMesh && !o.isLine && !o.isPoints && !o.isSprite) return;
        const geo = o.geometry;
        if (!geo) return;
        meshes++;
        if (o.isInstancedMesh) {
          try {
            if (!o.boundingSphere && o.computeBoundingSphere) o.computeBoundingSphere();
            if (o.boundingSphere) {
              sphere.copy(o.boundingSphere).applyMatrix4(o.matrixWorld);
              box.expandByPoint(v.set(sphere.center.x - sphere.radius, sphere.center.y, sphere.center.z - sphere.radius));
              box.expandByPoint(v.set(sphere.center.x + sphere.radius, sphere.center.y, sphere.center.z + sphere.radius));
            }
          } catch (err) { bad = true; }
        } else {
          if (!geo.boundingBox) { try { geo.computeBoundingBox(); } catch (err) { bad = true; } }
          if (geo.boundingBox) {
            if (!isFinite(geo.boundingBox.min.x) || !isFinite(geo.boundingBox.max.x)) { bad = true; return; }
            box.union(geo.boundingBox.clone().applyMatrix4(o.matrixWorld));
          }
        }
      });
      if (bad || !meshes || box.isEmpty()) continue;
      if (staticRoots && staticRoots.has(root)) {
        const cx = (box.min.x + box.max.x) * 0.5;
        const cz = (box.min.z + box.max.z) * 0.5;
        if (!isFinite(cx) || !isFinite(cz)) continue;
        entries.push({
          obj: root, fixed: true, x: cx, z: cz,
          r: Math.hypot((box.max.x - box.min.x) * 0.5, (box.max.z - box.min.z) * 0.5)
        });
      } else {
        const px = root.position.x, pz = root.position.z;
        const maxDx = Math.max(Math.abs(box.min.x - px), Math.abs(box.max.x - px));
        const maxDz = Math.max(Math.abs(box.min.z - pz), Math.abs(box.max.z - pz));
        entries.push({ obj: root, fixed: false, r: Math.hypot(maxDx, maxDz) });
      }
    }
    return entries;
  }

  function hideFarRootsForLowEnd(restoreList) {
    const list = Game._renderCull;
    const v = Game.vehicles[Game.activeKey];
    const pos = v && v.pos;
    if (!list || !pos) return;
    const airK = CC.airViewFactor ? CC.airViewFactor(v) : 0;
    // Ground culling stays fairly tight for speed, but in flight the ring
    // expands to the whole town so landmarks and runways resolve from altitude.
    const radius = (Game.lowEndRadius != null ? Game.lowEndRadius : 105) + Math.round(airK * 900);
    const activeGroup = v.group || null;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      const obj = e.obj;
      if (!obj || !obj.parent || obj === activeGroup) continue;
      let dx, dz;
      if (e.fixed) { dx = e.x - pos.x; dz = e.z - pos.z; }
      else { dx = obj.position.x - pos.x; dz = obj.position.z - pos.z; }
      const rr = radius + e.r;
      if (dx * dx + dz * dz > rr * rr && obj.visible) {
        restoreList.push(obj);
        obj.visible = false;
      }
    }
  }

  function setLoadingProgress(percent, label) {
    const p = Math.max(0, Math.min(100, Number(percent) || 0));
    const fill = document.getElementById('splashProgressFill');
    if (fill) fill.style.width = p.toFixed(1) + '%';
    const bar = document.getElementById('splashProgress');
    if (bar && bar.setAttribute) bar.setAttribute('aria-valuenow', String(Math.round(p)));
    const status = document.getElementById('splashStatusText');
    if (status && !Game.started) {
      const splash = document.getElementById('splash');
      if (!(splash && splash.classList.contains('townReady'))) {
        status.textContent = label || ('loading ' + Math.round(p) + '%');
      }
    }
  }

  async function initScene() {
    const mark = function (name) {
      CC.bootStage = name;
      document.documentElement.setAttribute('data-boot-stage', name);
      if (CC.bootMark) CC.bootMark(name);
    };
    if (CC.bootMark) CC.bootMark('initScene:begin');
    mark('scene/renderer');
    // Decorative PointLight/SpotLight objects are created hidden from here on.
    suppressDecorativePointSpotLights();
    // MSAA is very expensive on software/low-end GPUs and this world is mostly
    // flat-shaded; a slightly lower pixel ratio is a much better trade.
    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    // Shader error-log reflection is a development diagnostic; skipping it
    // in normal play removes a large synchronous startup cost. Append
    // ?shaderdebug to re-enable Three's detailed shader logs when developing.
    if (!/[?&]shaderdebug/.test(location.search) && renderer.debug) {
      renderer.debug.checkShaderErrors = false;
    }
    // Software GPUs cannot push the baked 3k-triangle house meshes at a usable
    // frame rate. Detect them up front so World builds the cheap procedural
    // homes instead, and start the whole scene at the low detail tier.
    let glName = '';
    try {
      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      glName = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
    } catch (e) {}
    const softwareRenderer = /swiftshader|software|llvmpipe|softpipe|mesa offscreen/i.test(glName);
    // Full visual fidelity is the default on every GPU, including software
    // drivers. ?detail=low is an explicit opt-in performance profile only.
    const forceHighDetail = /[?&](?:detail|quality)=(?:high|full|1)\b/i.test(location.search || '');
    const forceLowDetail = /[?&](?:detail|quality)=(?:low|fast|perf|performance|0)\b/i.test(location.search || '');
    const lowEnd = forceLowDetail;
    Game.softwareRenderer = softwareRenderer;
    Game.forceHighDetail = forceHighDetail;
    Game.lowEnd = lowEnd;
    CC.perfLowEnd = lowEnd;
    CC.perfQuality = lowEnd ? 0.25 : 1;
    if (lowEnd) {
      Game.detailQuality = 0.5;
      if (document.documentElement) document.documentElement.classList.add('lowEndMode');
    }
    // Crisp PS2 pipeline: pixel ratio is locked to 1. The internal buffer size
    // (PS2 480p / PS1 240p / Native HD, F2) is owned by CC.PS2Pipeline.
    Game.basePixelRatio = 1;
    renderer.setPixelRatio(1);
    renderer.setSize(window.innerWidth, window.innerHeight);
    // Real shadow maps are intentionally off: the world uses cheap baked blob
    // shadows. Keeping this explicit avoids a 2048² shadow pass over 16k casters.
    renderer.shadowMap.enabled = false;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    document.getElementById('game').appendChild(renderer.domElement);
    Game.renderer = renderer;
    if (CC.bootMark) CC.bootMark('scene/renderer:created');

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(C.COLORS.skyTop);
    scene.fog = new THREE.Fog(C.COLORS.fog, 230, 720);
    Game.scene = scene;

    const hemi = new THREE.HemisphereLight(0xffe4bb, 0x5c7a4d, 0.85);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffd39a, 2.05);
    sun.castShadow = false;
    scene.add(sun);
    scene.add(sun.target);
    // Rose-violet bounce from the harbor cutscene keeps shadow sides warm but
    // not flat; no shadows, so this is nearly free on the PS2-style renderer.
    const fill = new THREE.DirectionalLight(0x8a6fb8, 0.28);
    fill.position.set(50, 28, 60);
    scene.add(fill);
    Game.sun = sun;
    Game.hemi = hemi;
    Game.fill = fill;
    mark('scene/lighting');
    CC.Weather.init(scene, sun, hemi);
    if (CC.StormSystem) CC.StormSystem.init(scene, { sun: sun, hemi: hemi, weather: CC.Weather });
    CC.EnvironmentManager.init(scene, renderer);
    CC.LightingSystem.init(scene, { sun: sun, hemi: hemi, renderer: renderer });

    const camera = new THREE.PerspectiveCamera(66, window.innerWidth / window.innerHeight, 0.1, 950);
    Game.camera = camera;
    // Crisp PS2 pipeline: 480p internal buffer, nearest textures, sunset haze.
    if (CC.PS2Pipeline) {
      CC.PS2Pipeline.init(renderer, scene, camera, Game);
      const modeMatch = (location.search || '').match(/[?&](?:render|mode)=(ps1|ps2|720|hd)\b/i);
      let savedMode = null;
      try { savedMode = localStorage.getItem('cc.renderMode'); } catch (err) {}
      if (modeMatch) CC.PS2Pipeline.setMode(modeMatch[1].toLowerCase());
      else if (!(savedMode && CC.PS2Pipeline.setMode(savedMode)) && lowEnd && CC.PS2Pipeline.ready) {
        CC.PS2Pipeline.setMode('ps2');
      }
      if (lowEnd && CC.PS2Pipeline.ready) CC.PS2Pipeline.dither = false;
      updateResolutionUI();
    }

    setLoadingProgress(13, 'loading models 13%');
    if (CC.ModelAdapter && CC.ModelAdapter.preload) {
      try {
        await CC.ModelAdapter.preload();
      } catch (err) {
        if (CC.ModelAdapter.recordError) CC.ModelAdapter.recordError(err);
      }
    }
    mark('scene/world');
    if (CC.Drawbridges) CC.Drawbridges.init();
    if (CC.World.initAsync) {
      await CC.World.initAsync(scene, {
        budget: 10,
        onProgress: function (done, total, stage) {
          const pct = 14 + (done / Math.max(1, total)) * 64;
          const name = (stage && stage.name) || '';
          let label = 'building world';
          if (name.indexOf('details:businesses') === 0 || name.indexOf('details:communityServices') === 0) label = 'building town';
          else if (name.indexOf('ne:') === 0) label = 'growing wilderness';
          else if (name.indexOf('grass') >= 0) label = 'growing grass';
          else if (name.indexOf('refinery') >= 0) label = 'building refinery';
          else if (name.indexOf('details:') === 0) label = 'dressing town';
          setLoadingProgress(pct, label + ' ' + Math.round(pct) + '%');
        }
      });
    } else {
      CC.World.init(scene);
    }
    if (CC.yieldToBrowser) await CC.yieldToBrowser();
    setLoadingProgress(79, 'building environment 79%');
    mark('scene/environment');
    if (CC.bootMark) CC.bootMark('environment:build:begin');
    CC.EnvironmentManager.build();
    if (CC.bootMark) CC.bootMark('environment:build:end');
    if (CC.PSXDetailPass && CC.PSXDetailPass.buildAsync) {
      if (CC.bootMark) CC.bootMark('scene/psxdetail:begin');
      setLoadingProgress(81, 'dressing streets 81%');
      await CC.PSXDetailPass.buildAsync(scene, {
        budgetMs: 9,
        getTerrainHeight: function (x, z) {
          return CC.meshAwareGround ? CC.meshAwareGround(x, z, CC.heightAt(x, z)) : CC.heightAt(x, z);
        },
        roads: CC.roadDefs,
        buildings: CC.World.imageBuildings,
        colliders: CC.World.obstacles,
        assetCache: CC.AssetLoader,
        onProgress: function (done, total, name) {
          const pct = 81 + Math.min(1, done / Math.max(1, total)) * 5;
          setLoadingProgress(pct, 'dressing streets ' + Math.round(pct) + '%');
        }
      });
      if (CC.bootMark) CC.bootMark('scene/psxdetail:end');
    }
    if (CC.yieldToBrowser) await CC.yieldToBrowser();
    setLoadingProgress(86, 'batching scenery 86%');
    mark('scene/batching');
    // Flush queued Sketchfab foliage / street-furniture / building-detail
    // instances now that every world, environment and detail stage has run.
    if (CC.clearGoldenDragonLoopInterior) {
      try { CC.clearGoldenDragonLoopInterior(scene); }
      catch (err) { if (window.console) console.warn('[GoldenDragonGarden] interior cleanup failed:', err); }
    }
    if (CC.ModelAdapter && CC.ModelAdapter.flushInstances) {
      try { CC.ModelAdapter.flushInstances(scene); }
      catch (err) { if (CC.ModelAdapter.recordError) CC.ModelAdapter.recordError(err); }
    }
    CC.StaticBatcher.run(scene);
    if (CC.installGoldenDragonGarden) {
      try { CC.installGoldenDragonGarden(scene, Game); }
      catch (err) { if (window.console) console.warn('[GoldenDragonGarden] install failed:', err); }
    }
    if (CC.initShellBeachBillboards) {
      Game.shellBeachBillboards = CC.initShellBeachBillboards(scene, {
        terrain: CC.World.terrain,
        welcomeTexture: 'textures/welcome_shell_beach.jpg',
        leavingTexture: 'textures/leaving_shell_beach.jpg',
        initialTime: (CC.Weather && typeof CC.Weather.timeOfDay === 'number') ? CC.Weather.timeOfDay : 12,
        obstacles: CC.World.obstacles
      });
    }
    if (CC.createLukoilBillboard) {
      Game.lukoilBillboard = CC.createLukoilBillboard(scene, CC.World.obstacles);
    }
    if (CC.createShadowFleetRefinerySign) {
      Game.shadowFleetRefinerySign = CC.createShadowFleetRefinerySign(scene, CC.World.obstacles);
    }
    // Safety net: if the world-stage lighthouse build was skipped (for example
    // a cached older world.js), build it here after batching so it still shows.
    if (!CC.LighthouseComplex && CC.buildLighthouseComplex) {
      try { CC.buildLighthouseComplex(scene); }
      catch (err) { if (window.console) console.warn('[Lighthouse] late build failed:', err); }
    }
    Game.lighthouseComplex = CC.LighthouseComplex || null;
    // Remember which scene roots belong to the static world before vehicles,
    // NPCs and effects attach their own objects. Low-end distance culling uses
    // fixed world bounds for these and moving root origins for the rest.
    Game._preVehicleRoots = new Set(scene.children);

    // Spawn on the main road (the longest one on a traced picture map).
    // Standalone blank maps have no roads, so fall back to the map centre.
    const road = CC.roadDefs[0];
    let sx = (C.WORLD.minX + C.WORLD.maxX) * 0.5;
    let sz = (C.WORLD.minZ + C.WORLD.maxZ) * 0.5;
    let heading = 0;
    if (road && road._length > 4) {
      const start = CC.sampleRoad(road, Math.min(52, road._length * 0.25));
      sx = start.x + start.dz * 3.0;
      sz = start.z - start.dx * 3.0;
      heading = Math.atan2(start.dx, start.dz);
    }
    Game.groundSpawn = { x: sx, z: sz, h: heading };

    if (CC.yieldToBrowser) await CC.yieldToBrowser();
    setLoadingProgress(86, 'spawning vehicles 86%');
    mark('scene/vehicles');
    CC.vehicleOrder.forEach(function (key, i) {
      let v;
      if (key === 'pedestrian') v = new CC.PlayerPed(key, scene);
      else if (CC.vehicleSpecs[key].fpv) v = new CC.FpvDrone(key, scene);
      else if (CC.vehicleSpecs[key].flying) v = new CC.FlyingVehicle(key, scene);
      else v = new CC.Vehicle(key, scene);
      if (key === 'pedestrian') {
        v.setPose(-285, -259, heading, 0);
      } else if (key === 'coupe') {
        const nr = CC.nearestRoad(-106, -35);
        const ch = nr ? Math.atan2(nr.dx, nr.dz) + Math.PI : heading;
        v.setPose(-106, -35, ch, 0);
      } else if (key === 'boat' && CC.marinaSpawn) {
        v.setPose(CC.marinaSpawn.x, CC.marinaSpawn.z, CC.marinaSpawn.heading, 0);
      } else if (key === 'submarine' && CC.submarineSpawn) {
        v.setPose(CC.submarineSpawn.x, CC.submarineSpawn.z, CC.submarineSpawn.heading, 0);
      } else if (v.isAircraft) {
        const spawn = CC.aircraftSpawn(key, 0);
        v.spawnIndex = (CC.aircraftSpawns || []).indexOf(spawn);
        v.setPose(spawn.x, spawn.z, spawn.heading, 0, spawn.altitude);
      } else {
        v.setPose(sx + i * 0.1, sz + i * 0.1, heading, 0);
      }
      Game.vehicles[key] = v;
    });
    Game.vehicles[Game.activeKey].setVisible(true);
    Audio.setVehicle(Game.vehicles[Game.activeKey].spec);
    if (CC.MissileComplex && CC.MissileComplex.initGameplay) {
      CC.MissileComplex.initGameplay(scene, Game);
    }
    // Cull far static batches before the one splash render. The gameplay loop
    // widens the radius again once START is pressed.
    if (CC.StaticBatcher && CC.StaticBatcher.update) {
      CC.StaticBatcher.update(Game.vehicles[Game.activeKey].pos, 1, lowEnd ? 185 : 420);
    }
    if (CC.AssetLoader && CC.AssetLoader.updateBatches) {
      CC.AssetLoader.updateBatches(Game.vehicles[Game.activeKey].pos, 1, lowEnd ? 140 : 420);
    }

    if (CC.yieldToBrowser) await CC.yieldToBrowser();
    setLoadingProgress(89, 'populating town 89%');
    mark('scene/npcs');
    CC.NPCSystem.init(scene);
    if (CC.CartelWhiteHouse && CC.CartelWhiteHouse.initExtras) {
      try { CC.CartelWhiteHouse.initExtras(scene); }
      catch (err) { if (window.console) console.warn('[CartelWhiteHouse] extras failed:', err); }
    }
    if (CC.SubmarineFleet && CC.SubmarineFleet.init) CC.SubmarineFleet.init(scene);
    if (CC.AnimalSystem) CC.AnimalSystem.init(scene);
    if (CC.FishSystem) CC.FishSystem.init(scene);
    if (CC.UFOSystem) CC.UFOSystem.init(scene);
    if (CC.TeenGangSystem) CC.TeenGangSystem.init(scene);
    if (CC.yieldToBrowser) await CC.yieldToBrowser();
    setLoadingProgress(91, 'opening interiors 91%');
    mark('scene/interior');
    CC.InteriorSystem.init();
    if (CC.yieldToBrowser) await CC.yieldToBrowser();
    setLoadingProgress(93, 'starting services 93%');
    mark('scene/crime');
    CC.CrimeSystem.init();
    if (CC.DeliverySystem) CC.DeliverySystem.init(scene);
    if (CC.WeaponSystem && CC.WeaponSystem.init) CC.WeaponSystem.init(scene);
    if (CC.RocketTelSite && CC.RocketTelSite.init) CC.RocketTelSite.init(scene);
    if (CC.MissionManager && CC.MissionManager.init) CC.MissionManager.init(scene);
    mark('scene/done');

    if (lowEnd) Game._renderCull = buildRenderCullList(scene, Game._preVehicleRoots);

    // Keep the core sky/ground lights plus the moon direction active so night
    // roads stay readable between street lamps. Everything else stays an off
    // placeholder so light count never changes at runtime.
    enforceCoreLightBudget([hemi, sun, fill, CC.Weather && CC.Weather.moonLight]);

    // PS2 pipeline: nearest textures + chained PS1 jitter hooks before warm-up
    // compiles, so the warmed programs already include the jitter branch.
    if (CC.PS2Pipeline && CC.PS2Pipeline.ready) CC.PS2Pipeline.finalize();

    // Pre-compile shader programs while the splash screen covers the cost.
    // Without this, first-time material variants (damage fire/smoke when a
    // car first burns, explosion cones, tracers, scenes lit by one extra
    // point light) compile mid-gameplay and read as periodic hitches.
    // The warm-up group sits far below the world and is removed right after.
    try {
      const warm = new THREE.Group();
      const warmGeo = new THREE.BoxGeometry(1, 1, 1);
      const warmMats = [
        new THREE.MeshBasicMaterial({ color: 0x3d4042, transparent: true, opacity: 0.5, depthWrite: false }),
        new THREE.MeshBasicMaterial({ color: 0xff5a1e, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
        new THREE.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false }),
        new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.95, depthWrite: false, fog: false })
      ];
      warmMats.forEach(function (m, i) {
        const mesh = new THREE.Mesh(warmGeo, m);
        mesh.position.set(i * 3, -400, 0);
        warm.add(mesh);
      });
      const warmLineGeo = new THREE.BufferGeometry().setFromPoints(
        [new THREE.Vector3(0, -400, 0), new THREE.Vector3(1, -399, 0)]);
      warm.add(new THREE.Line(warmLineGeo, new THREE.LineBasicMaterial({
        color: 0xffe9a8, transparent: true, opacity: 0.95, depthWrite: false, fog: false
      })));
      // One explosion-style point light, so the "+1 light" program variants
      // are compiled now instead of on the first blast.
      const warmLight = new THREE.PointLight(0xff7a2a, 0, 95, 2);
      warmLight.position.set(0, -398, 0);
      warm.add(warmLight);
      scene.add(warm);
      // Non-blocking compile: boot must not stall on ~180 shader programs.
      // compileAsync finishes chunked across splash frames; the warm group
      // is only removed/disposed once both passes have settled.
      const warmPromises = [];
      let warmPass = 0;
      const compileWarm = function () {
        warmPass++;
        if (CC.bootMark) CC.bootMark('scene/compile' + warmPass + ':start');
        if (renderer.compileAsync) {
          const pr = renderer.compileAsync(scene, camera).catch(function () {}).then(function () {
            if (CC.bootMark) CC.bootMark('scene/compile' + warmPass + ':end');
          });
          warmPromises.push(pr);
        } else if (renderer.compile) {
          renderer.compile(scene, camera);
          if (CC.bootMark) CC.bootMark('scene/compile' + warmPass + ':end');
        }
      };
      compileWarm();
      // Let the loading UI paint between the two compile passes.
      if (CC.yieldToBrowser) await CC.yieldToBrowser();
      setLoadingProgress(96, 'compiling shaders 96%');
      // Second pass with the distance-gated site lights hidden, so the
      // reduced point-light-count program variants are also compiled now
      // (Details gates Walmart/chapel lights by distance at runtime).
      const gatedLights = [];
      if (CC.Details) {
        (CC.Details.walmartLights || []).forEach(function (l) { gatedLights.push(l); });
        if (CC.Details.spiritualSign) {
          (CC.Details.spiritualSign.lights || []).forEach(function (l) { gatedLights.push(l); });
        }
      }
      gatedLights.forEach(function (l) { l.visible = false; });
      compileWarm();
      gatedLights.forEach(function (l) { l.visible = true; });
      const cleanupWarm = function () {
        scene.remove(warm);
        warmGeo.dispose();
        warmLineGeo.dispose();
        warmMats.forEach(function (m) { m.dispose(); });
        warm.traverse(function (o) { if (o.material && o.material.isLineBasicMaterial) o.material.dispose(); });
      };
      if (warmPromises.length && typeof Promise !== 'undefined' && Promise.allSettled) {
        await Promise.allSettled(warmPromises).then(cleanupWarm, cleanupWarm);
      } else {
        cleanupWarm();
      }
    } catch (e) { /* warm-up is best-effort; gameplay must not depend on it */ }
    // Final texture sweep + PS1 jitter state once every system has built.
    if (CC.PS2Pipeline && CC.PS2Pipeline.ready) CC.PS2Pipeline.finalize();
    mark('scene/compiled');

    window.addEventListener('resize', function () {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      if (CC.PS2Pipeline && CC.PS2Pipeline.ready) CC.PS2Pipeline.resize();
      else renderer.setSize(window.innerWidth, window.innerHeight);
      if (Game.invalidateSplashFrame) Game.invalidateSplashFrame();
    });
  }

  /* ---------- camera ---------- */
  // The follow camera runs every frame; reusing these two vectors avoids two
  // THREE.Vector3 allocations (and their GC pressure) per frame.
  const camDesired = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const camEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  function updateCamera(dt, v, pad, snap) {
    const f = v.forward();
    const speed = Math.abs(v.speed);
    const ped = !!v.isPedestrian;
    const flying = !!v.isAircraft;
    // Extend the far plane in flight so distant terrain/roads fade into haze
    // instead of getting clipped behind the ground camera's 950 m range.
    const airK = CC.airViewFactor ? CC.airViewFactor(v) : 0;
    const wantFar = 950 + airK * 1650;
    if (Math.abs(Game.camera.far - wantFar) > 1.5) {
      Game.camera.far = wantFar;
      Game.camera.updateProjectionMatrix();
    }
    // Defensive: an old Hood or FPV setting must never hide the on-foot
    // character. This also covers gamepad state or a direct camMode/fpvActive
    // change after switching skins.
    if (ped) {
      forceThirdPersonCamera();
      if (Game.fpvActive) {
        const drone = Game.vehicles.fpv;
        setFpvMode(false, drone);
        Game.fpvPilot = null;
      }
    }
    if (v.isFpv && Game.activeKey === v.key && Game.camMode === 1) {
      // First-person goggles: forward view with the telemetry overlay on top. The
      // camera sits just ahead of the quad and looks along its heading, with a
      // little nose pitch but no camera roll; drone roll lives on the HUD ball.
      const ahead = 0.9;
      camDesired.set(v.pos.x + f.x * ahead, v.pos.y + 0.28, v.pos.z + f.z * ahead);
      camLook.set(v.pos.x + f.x * 38,
        v.pos.y + 0.2 - (v.pitch || 0) * 14,
        v.pos.z + f.z * 38);
      Game.camera.position.lerp(camDesired, snap ? 1 : 1 - Math.exp(-14 * dt));
      Game.camTarget.lerp(camLook, snap ? 1 : 1 - Math.exp(-10 * dt));
      Game.camera.lookAt(Game.camTarget);
      const fov = U.clamp(66 + Math.abs(v.speed) * 0.16, 66, 82);
      if (Math.abs(Game.camera.fov - fov) > 0.05) {
        Game.camera.fov = fov;
        Game.camera.updateProjectionMatrix();
      }
      return;
    }
    // Right stick = free look on foot and in ground vehicles. Aircraft use it
    // for roll/pitch instead, so their look offsets ease back to centre.
    const gp = pad || {};
    const lookX = flying ? 0 : (gp.lookX || 0);
    const lookY = flying ? 0 : (gp.lookY || 0);
    // Hood view gets a fast shoulder-check: hold comma/period (or [ / ]) on
    // the keyboard, or push the right stick left/right on a controller, to
    // swing the view out over either side of the vehicle. Releasing eases the
    // view back ahead so normal driving is never left looking sideways.
    const hoodDrive = Game.camMode === 1 && !ped && !flying;
    const keys = Game.keys || {};
    let hoodKeyLook = 0;
    if (hoodDrive) {
      if (keys[','] || keys['[']) hoodKeyLook -= 1;
      if (keys['.'] || keys[']']) hoodKeyLook += 1;
    }
    // Positive lookYaw turns the view LEFT in the north=-Z world convention,
    // so physical left / negative right-stick X maps to positive yaw.
    const HOOD_SIDE_YAW = Math.min(Game.lookMaxYaw, 1.48); // ~85 degrees each way
    if (hoodDrive) {
      if (hoodKeyLook !== 0) {
        Game.lookYaw = U.damp(Game.lookYaw, -hoodKeyLook * HOOD_SIDE_YAW, 9, dt);
      } else if (Math.abs(lookX) > 0.4) {
        Game.lookYaw = U.damp(Game.lookYaw, -Math.sign(lookX) * HOOD_SIDE_YAW, 8.5, dt);
      } else if (Math.abs(lookX) > 0.02) {
        Game.lookYaw = U.clamp(
          Game.lookYaw - lookX * Game.lookSensitivity * 1.35 * dt,
          -HOOD_SIDE_YAW, HOOD_SIDE_YAW);
      } else {
        Game.lookYaw = U.damp(Game.lookYaw, 0, 5.5, dt);
      }
    } else if (Math.abs(lookX) > 0.02) {
      Game.lookYaw = U.clamp(Game.lookYaw - lookX * Game.lookSensitivity * dt,
        -Game.lookMaxYaw, Game.lookMaxYaw);
    } else {
      Game.lookYaw = U.damp(Game.lookYaw, 0, 2.4, dt);
    }
    if (Math.abs(lookY) > 0.02) {
      Game.lookPitch = U.clamp(Game.lookPitch - lookY * Game.lookSensitivity * 0.8 * dt,
        -Game.lookMaxPitch, Game.lookMaxPitch);
    } else {
      Game.lookPitch = U.damp(Game.lookPitch, 0, hoodDrive ? 4.0 : 2.4, dt);
    }
    const desired = camDesired, look = camLook;
    if (flying) {
      if (Game.camMode === 0) {
        const back = 18 + speed * 0.08;
        const up = 7.5 + speed * 0.02;
        desired.set(v.pos.x - f.x * back, v.pos.y + up, v.pos.z - f.z * back);
        look.set(v.pos.x + f.x * 18, v.pos.y + 2, v.pos.z + f.z * 18);
      } else if (Game.camMode === 1) {
        desired.set(v.pos.x + f.x * 2.2, v.pos.y + 1.6, v.pos.z + f.z * 2.2);
        look.set(v.pos.x + f.x * 45, v.pos.y + 1.2, v.pos.z + f.z * 45);
      } else {
        const a = Game.time * 0.22;
        desired.set(v.pos.x + Math.sin(a) * 28, v.pos.y + 10, v.pos.z + Math.cos(a) * 28);
        look.set(v.pos.x, v.pos.y + 1, v.pos.z);
      }
    } else if (Game.camMode === 0) {
      // Keep the chase camera close and responsive: a long, lagging trailer
      // makes the vehicle drift out of frame and read like a windshield view.
      const back = ped ? 4.8 : 9.5 + speed * 0.05;
      const up = ped ? 2.5 : 4.8 + speed * 0.008;
      desired.set(v.pos.x - f.x * back, v.pos.y + up, v.pos.z - f.z * back);
      look.set(v.pos.x + f.x * (ped ? 3.2 : 5.5), v.pos.y + (ped ? 1.45 : 1.55),
        v.pos.z + f.z * (ped ? 3.2 : 5.5));
    } else if (Game.camMode === 1) {
      const ahead = ped ? 0.6 : 1.25;
      desired.set(v.pos.x + f.x * ahead, v.pos.y + (ped ? 1.62 : 1.35), v.pos.z + f.z * ahead);
      look.set(v.pos.x + f.x * (ped ? 18 : 35), v.pos.y + (ped ? 1.55 : 1.5), v.pos.z + f.z * (ped ? 18 : 35));
    } else {
      const a = Game.time * 0.32;
      const r = ped ? 8 : 15 + speed * 0.05;
      desired.set(v.pos.x + Math.sin(a) * r, v.pos.y + (ped ? 3.4 : 6.8), v.pos.z + Math.cos(a) * r);
      look.set(v.pos.x, v.pos.y + (ped ? 1.3 : 1.2), v.pos.z);
    }
    const camLambda = flying ? (Game.camMode === 1 ? 10 : 4.5) : (Game.camMode === 1 ? 14 : 11);
    const lerp = snap ? 1 : 1 - Math.exp(-camLambda * dt);
    Game.camera.position.lerp(desired, lerp);
    // Rotate the focus point around the camera, not the vehicle: the stick
    // sweeps the view left/right and tilts it up/down without steering.
    if (Math.abs(Game.lookYaw) > 0.001 || Math.abs(Game.lookPitch) > 0.001) {
      const dx = look.x - Game.camera.position.x;
      const dz = look.z - Game.camera.position.z;
      const dy = look.y - Game.camera.position.y;
      const horizontal = Math.hypot(dx, dz) || 1;
      const c = Math.cos(Game.lookYaw), s = Math.sin(Game.lookYaw);
      look.x = Game.camera.position.x + dx * c + dz * s;
      look.z = Game.camera.position.z - dx * s + dz * c;
      look.y = Game.camera.position.y + dy + Game.lookPitch * Math.max(10, horizontal);
    }
    Game.camTarget.lerp(look, snap ? 1 : 1 - Math.exp(-8 * dt));
    Game.camera.lookAt(Game.camTarget);
    // WASTED: a brief queasy camera roll while the crimson banner fades in.
    if (Game.outcomeFx && Game.outcomeFx.kind === 'wasted') {
      const fx = Game.outcomeFx;
      const k = U.clamp(fx.time / Math.max(0.001, fx.duration), 0, 1);
      Game.camera.rotateZ(Math.sin(k * Math.PI) * 0.16);
    }
    const fov = flying ? U.clamp(66 + speed * 0.16, 66, 82)
      : ped ? U.clamp(62 + speed * 0.6 + (v.sprinting ? 3 : 0), 62, 76)
        : U.clamp(64 + speed * 0.22, 64, 80);
    if (snap) {
      if (Math.abs(Game.camera.fov - fov) > 0.05) Game.camera.fov = fov;
      Game.camera.updateProjectionMatrix();
    } else if (Math.abs(Game.camera.fov - fov) > 0.05) {
      Game.camera.fov = U.damp(Game.camera.fov, fov, 4, dt);
      Game.camera.updateProjectionMatrix();
    }
  }

  /* ---------- FPV kamikaze collision + interception ---------- */
  // Every confirmed drone, aircraft or hostile UFO intercepted by an FPV pilot
  // pays a flat bounty through the same cash HUD used by robberies and deliveries.
  const FPV_KILL_BONUS = 5000;
  function fpvPayKill() {
    if (CC.CrimeSystem && CC.CrimeSystem.addMoney) CC.CrimeSystem.addMoney(FPV_KILL_BONUS);
  }

  function fpvEntityPos(e) {
    if (!e) return null;
    if (e.pos && typeof e.pos.x === 'number') return e.pos;
    if (e.position && typeof e.position.x === 'number') return e.position;
    if (e.group && e.group.position) return e.group.position;
    return null;
  }

  function fpvEntityRadius(e) {
    if (!e) return 2;
    if (e.spec && typeof e.spec.radius === 'number') return e.spec.radius;
    // NPC aircraft/birds use `radius` for their circular flight path, not
    // their physical size, so use a compact hit box for those entities.
    if (e.kind === 'plane') return 5;
    if (e.kind === 'helicopter' || e.index != null && e.visual) return 4;
    if (e.kind === 'gull' || e.kind === 'song') return 1.4;
    if (typeof e.radius === 'number' && e.radius <= 12) return e.radius;
    return 2;
  }

  // Distance in XZ from a point to the drone's movement this frame. Returning
  // the segment hit ratio also gives us the interpolated altitude at impact.
  const fpvSweepScratch = { dist: 0, t: 0, x: 0, z: 0, dx: 0, dz: 0 };
  function fpvSweep(v, x, z, radius) {
    const hit = U.distanceToSegment(x, z, v.prevPos.x, v.prevPos.z, v.pos.x, v.pos.z, fpvSweepScratch);
    return hit.dist <= radius ? hit : null;
  }

  function fpvSweepEntity(v, e, radius) {
    const p = fpvEntityPos(e);
    if (!p) return false;
    const hit = fpvSweep(v, p.x, p.z, radius);
    if (!hit) return false;
    const y = U.lerp(v.prevPos.y, v.pos.y, hit.t);
    return Math.abs(y - p.y) <= radius + 1.4;
  }

  const FPV_GROUND_SAMPLES = [0, 0.5, 1];
  function fpvGroundHit(v) {
    if (v.groundImpact) return true;
    const r = (v.radius || 1.1) * 0.7;
    for (let s = 0; s < FPV_GROUND_SAMPLES.length; s++) {
      const t = FPV_GROUND_SAMPLES[s];
      const x = U.lerp(v.prevPos.x, v.pos.x, t);
      const z = U.lerp(v.prevPos.z, v.pos.z, t);
      const y = U.lerp(v.prevPos.y, v.pos.y, t);
      if (y - CC.heightAt(x, z) <= r) return true;
    }
    return false;
  }

  function fpvWorldHit(v, world) {
    const r = v.radius || 1.1;
    const agl = v.pos.y - CC.heightAt(v.pos.x, v.pos.z);
    const buildings = (world && world.imageBuildings) || CC.World.imageBuildings || [];
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      if (!b) continue;
      // Cheap XZ reject before the segment sweep; buildings can number in the
      // hundreds and this runs every frame at low altitude.
      if (Math.abs(b.x - v.pos.x) > 70 || Math.abs(b.z - v.pos.z) > 70) continue;
      const hit = fpvSweep(v, b.x, b.z, Math.max(b.w || 0, b.l || 0) * 0.72 + r);
      if (!hit) continue;
      const y = U.lerp(v.prevPos.y, v.pos.y, hit.t);
      const rot = b.rot || 0, cos = Math.cos(rot), sin = Math.sin(rot);
      const dx = hit.x - b.x, dz = hit.z - b.z;
      const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= (b.w || 0) * 0.5 + r &&
          Math.abs(lz) <= (b.l || 0) * 0.5 + r &&
          y <= CC.heightAt(b.x, b.z) + (b.h || 10) + r) return true;
    }

    const obstacles = (world && world.obstacles) || [];
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (!o || Math.abs(o.x - v.pos.x) > 40 || Math.abs(o.z - v.pos.z) > 40) continue;
      const height = o.type === 'tree' ? 12 :
        o.type === 'home' || o.type === 'landmark' ? 10 : 3;
      if (o.box && o.hx > 0 && o.hz > 0) {
        const ex = o.hx + r, ez = o.hz + r;
        for (let s = 0; s <= 4; s++) {
          const t = s / 4;
          const sx = U.lerp(v.prevPos.x, v.pos.x, t);
          const sz = U.lerp(v.prevPos.z, v.pos.z, t);
          if (Math.abs(sx - o.x) <= ex && Math.abs(sz - o.z) <= ez) {
            const y = U.lerp(v.prevPos.y, v.pos.y, t);
            if (y <= CC.heightAt(o.x, o.z) + height + r) return true;
          }
        }
        continue;
      }
      const hit = fpvSweep(v, o.x, o.z, (o.r || 1) + r);
      if (!hit) continue;
      const y = U.lerp(v.prevPos.y, v.pos.y, hit.t);
      if (y <= CC.heightAt(o.x, o.z) + height + r) return true;
    }

    if (agl < 6) {
      const props = (world && world.destructibles) || [];
      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        if (!p || !p.alive || Math.abs(p.x - v.pos.x) > 25 || Math.abs(p.z - v.pos.z) > 25) continue;
        fpvPropEntity.pos.set(p.x, CC.heightAt(p.x, p.z) + 1, p.z);
        if (fpvSweepEntity(v, fpvPropEntity, (p.r || 0.7) + r)) return true;
      }
    }
    return false;
  }
  const fpvPropEntity = { pos: new THREE.Vector3() };

  const FPV_AIR_GROUPS = ['birds', 'aircraft', 'policeHelicopters'];
  const FPV_GROUND_GROUPS = [
    'traffic', 'parkedCars', 'policeCars', 'buses', 'gangCars',
    'pedestrians', 'soldiers', 'ducks', 'watercraft', 'policeBoats'
  ];
  function fpvNpcHit(v, agl) {
    const N = CC.NPCSystem;
    if (!N) return null;
    const drones = N.drones || [];
    for (let i = 0; i < drones.length; i++) {
      const d = drones[i];
      if (!d || d.disabled || d.state === 'crashed' || !d.pos) continue;
      if (fpvSweepEntity(v, d, 4.2 + (v.radius || 1.1))) return { type: 'shahed', entity: d };
    }
    const ufos = CC.UFOSystem && CC.UFOSystem.ufos;
    if (ufos) for (let i = 0; i < ufos.length; i++) {
      const u = ufos[i];
      if (!u || u.disabled || u.state !== 'cruise' || !u.group || !u.group.visible || !u.pos) continue;
      if (fpvSweepEntity(v, u, fpvEntityRadius(u) + (v.radius || 1.1) + 0.4)) {
        return { type: 'ufo', entity: u };
      }
    }
    // Ground crowds only matter near the deck; birds, aircraft and missiles
    // are still checked up at Shahed-hunting altitude.
    for (let g = 0; g < FPV_AIR_GROUPS.length; g++) {
      const list = N[FPV_AIR_GROUPS[g]];
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (!e || e === v || e.disabled) continue;
        if (fpvSweepEntity(v, e, fpvEntityRadius(e) + (v.radius || 1.1) + 0.4)) {
          return { type: 'npc', entity: e };
        }
      }
    }
    const missiles = N.airDefense && N.airDefense.missiles;
    if (missiles) for (let i = 0; i < missiles.length; i++) {
      const m = missiles[i];
      if (m && !m.disabled && m.life > 0 &&
          fpvSweepEntity(v, m, fpvEntityRadius(m) + (v.radius || 1.1) + 0.4)) {
        return { type: 'npc', entity: m };
      }
    }
    if (agl < 12) for (let g = 0; g < FPV_GROUND_GROUPS.length; g++) {
      const key = FPV_GROUND_GROUPS[g];
      const list = N[key];
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (!e || e === v || e.disabled) continue;
        if (fpvSweepEntity(v, e, fpvEntityRadius(e) + (v.radius || 1.1) + 0.4)) {
          return { type: 'npc', entity: e };
        }
      }
    }
    return null;
  }

  function fpvPlayerHit(v, agl) {
    const all = Game.vehicles || {};
    const pilotKey = Game.fpvPilot && Game.fpvPilot.key;
    for (const key in all) {
      const other = all[key];
      if (!other || other === v || !other.group || !other.group.visible) continue;
      // The parked pedestrian/car is the remote pilot and shares the launch
      // coordinates. It must never count as an impact target on launch.
      if (key === pilotKey) continue;
      if (agl >= 20 && !other.isAircraft) continue;
      if (fpvSweepEntity(v, other, fpvEntityRadius(other) + (v.radius || 1.1) + 0.4)) return true;
    }
    return false;
  }

  // Remove an intercepted NPC from the world. Shahed drones and UFOs have their
  // own state machines; aircraft, birds, helicopters and missiles are disabled
  // and hidden so their update loops leave the wreck alone.
  function fpvDestroyEntity(e) {
    if (!e || e.disabled) return false;
    if (typeof e.shootDown === 'function') {
      return e.shootDown({ silentExplosion: true, silentMessage: true });
    }
    if (typeof e.vanish === 'function') {
      e.vanish();
      return true;
    }
    e.disabled = true;
    if (e.group) e.group.visible = false;
    if (e.mesh) e.mesh.visible = false;
    if (e.trail) e.trail.visible = false;
    if (e.active != null) e.active = false;
    if (e.life != null) e.life = 0;
    return true;
  }

  function updateFpvCombat(v, world) {
    if (!v || !v.isFpv || v.state === 'destroyed') return;
    // Give the brief launch/respawn animation a moment before impacts count.
    if (v.spawnFlash > 0) return;
    const agl = v.pos.y - CC.heightAt(v.pos.x, v.pos.z);
    const target = fpvNpcHit(v, agl);
    if (target && target.type === 'ufo') {
      fpvDestroyEntity(target.entity);
      v.kills++;
      fpvPayKill();
      v.explode(world, 'KAMIKAZE STRIKE — UFO DESTROYED', { kamikaze: true });
      Game.fpvMessage('CONFIRMED KILL — UFO — +$5,000 — ' + v.kills +
        (v.kills === 1 ? ' KILL' : ' KILLS'), 3.4);
      return;
    }
    if (target && target.type === 'shahed') {
      fpvDestroyEntity(target.entity);
      v.kills++;
      fpvPayKill();
      v.explode(world, 'KAMIKAZE STRIKE — SHAHED DESTROYED', { kamikaze: true });
      Game.fpvMessage('CONFIRMED KILL — SHAHED-136 — +$5,000 — ' + v.kills +
        (v.kills === 1 ? ' KILL' : ' KILLS'), 3.2);
      return;
    }
    if (target) {
      const label = String(target.entity.kind || target.entity.type || 'AIR TARGET').toUpperCase();
      fpvDestroyEntity(target.entity);
      v.kills++;
      fpvPayKill();
      v.explode(world, 'KAMIKAZE STRIKE — ' + label + ' DESTROYED', { kamikaze: true });
      Game.fpvMessage('CONFIRMED KILL — ' + label + ' — +$5,000 — ' + v.kills +
        (v.kills === 1 ? ' KILL' : ' KILLS'), 3.2);
      return;
    }
    // Any collision with the map — ground, buildings, obstacles, props or the
    // parked pilot vehicle — detonates the payload, at any altitude.
    if (fpvGroundHit(v) || fpvWorldHit(v, world) || fpvPlayerHit(v, agl)) {
      v.explode(world, 'IMPACT — ' + (v.name || 'FPV'), { kamikaze: true });
    }
  }

  /* ---------- challenges ---------- */
  // Gates are created once at startup. Index them lazily by challenge object
  // so lookups do not rescan the full gate list several times per frame.
  const gateLookup = new Map();
  let highlightedGate = null;
  function gateFor(ch, index) {
    let byIndex = gateLookup.get(ch);
    if (!byIndex) {
      byIndex = new Map();
      const gates = CC.World.challengeGates || [];
      for (let i = 0; i < gates.length; i++) {
        const g = gates[i];
        if (g.challenge === ch && !byIndex.has(g.index)) byIndex.set(g.index, g);
      }
      gateLookup.set(ch, byIndex);
    }
    return byIndex.get(index) || null;
  }

  function updateChallenges(dt, v) {
    if (Game.freeRoam) return;
    if (Game.activeChallenge) {
      Game.challengeElapsed += dt;
      const ch = Game.activeChallenge;
      const g = gateFor(ch, Game.gateIndex);
      if (g && U.distance2D(v.pos.x, v.pos.z, g.x, g.z) < 6.6) {
        Game.gateIndex++;
        Audio.chime(true);
        if (Game.gateIndex >= ch.gates.length) {
          const t = Game.challengeElapsed;
          const best = ch.best;
          if (best == null || t < best) {
            ch.best = t;
            try { localStorage.setItem('cc_best_' + ch.id, String(t)); } catch (e) { /* storage disabled */ }
          }
          toast(ch.name + ' complete — ' + U.formatTime(t) + (best == null || t < best ? '  NEW BEST!' : ''), 4);
          Game.activeChallenge = null;
          Game.gateIndex = 0;
          Game.gateCooldown = 2.5;
        } else {
          toast('Gate ' + Game.gateIndex + '/' + ch.gates.length, 1.1);
        }
      }
    } else {
      Game.gateCooldown -= dt;
      if (Game.gateCooldown <= 0) {
        for (let i = 0; i < CC.challengeDefs.length; i++) {
          const ch = CC.challengeDefs[i];
          const g = gateFor(ch, 0);
          if (g && U.distance2D(v.pos.x, v.pos.z, g.x, g.z) < 6.6) {
            Game.activeChallenge = ch;
            Game.challengeElapsed = 0;
            Game.gateIndex = 1;
            Audio.chime(true);
            toast(ch.name + ' started! Follow the glowing gates.', 2.8);
            break;
          }
        }
      }
    }
    // Only the outgoing and incoming gate need scale changes; previously this
    // wrote to every gate in the world on every frame.
    const nextGate = Game.activeChallenge ? gateFor(Game.activeChallenge, Game.gateIndex) : null;
    if (highlightedGate && highlightedGate !== nextGate) highlightedGate.group.scale.setScalar(1);
    if (nextGate) nextGate.group.scale.setScalar(1.14 + Math.sin(Game.time * 5) * 0.05);
    highlightedGate = nextGate;
    Game.challengeHudTimer = (Game.challengeHudTimer || 0) - dt;
    if (Game.challengeHudTimer <= 0) {
      Game.challengeHudTimer = 0.1;
      updateChallengeHud(v);
    }
  }

  const challengeColors = (CC.challengeDefs || []).map(function (ch) {
    return new THREE.Color(ch.color).getHexString();
  });
  function updateChallengeHud(v) { /* street racing/challenge UI removed */ }

  /* ---------- HUD canvases ---------- */
  function drawGauge(v) {
    const c = $('gauge'), g = c.getContext('2d');
    const w = c.width, h = c.height, cx = w / 2, cy = h / 2 + 8, r = 56;
    g.clearRect(0, 0, w, h);
    const a0 = Math.PI * 0.78, a1 = Math.PI * 2.22;
    g.lineWidth = 9; g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,255,255,0.16)';
    g.beginPath(); g.arc(cx, cy, r, a0, a1); g.stroke();
    const topSpeed = v.spec.maxSpeed * (v.isPedestrian ? (v.spec.boost || 1) : 1);
    const max = topSpeed * 2.237;
    const frac = U.clamp(Math.abs(v.speed) * 2.237 / max, 0, 1);
    const gradKey = w + 'x' + h;
    if (!c._ccGaugeGradient || c._ccGaugeKey !== gradKey) {
      const grad = g.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#62e0ff'); grad.addColorStop(0.6, '#ffd166'); grad.addColorStop(1, '#ff6b6b');
      c._ccGaugeGradient = grad;
      c._ccGaugeKey = gradKey;
    }
    g.strokeStyle = c._ccGaugeGradient;
    g.beginPath(); g.arc(cx, cy, r, a0, a0 + (a1 - a0) * frac); g.stroke();
    const a = a0 + (a1 - a0) * frac;
    g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12)); g.stroke();
    g.fillStyle = '#fff'; g.font = 'bold 25px Arial'; g.textAlign = 'center';
    g.fillText(Math.round(Math.abs(v.speed) * 2.237), cx, cy + 4);
    g.font = '10px Arial'; g.fillStyle = 'rgba(255,255,255,0.7)';
    g.fillText('MPH', cx, cy + 20);
    if (v.isPedestrian) {
      const stamina = U.clamp(v.stamina == null ? 1 : v.stamina, 0, 1);
      const bx = cx - 46, by = h - 15, bw = 92;
      g.fillStyle = 'rgba(3,12,17,0.72)';
      g.fillRect(bx - 2, by - 2, bw + 4, 10);
      g.fillStyle = v.exhausted ? '#ff6b6b' : v.sprinting ? '#ffd166' : '#7dffd0';
      g.fillRect(bx, by, bw * stamina, 6);
      g.font = '9px Arial'; g.fillStyle = 'rgba(255,255,255,0.75)';
      g.fillText(v.exhausted ? 'CATCH YOUR BREATH' : 'SPRINT', cx, by - 6);
    }
  }

  // Six-digit GPS-style readout using the game's own X/Z coordinates, padded
  // with leading zeroes. Negative map Z reads north, negative map X reads west.
  function fpvSixDigitCoord(value, positive, negative) {
    const n = String(Math.min(999999, Math.round(Math.abs(value)))).padStart(6, '0');
    return n + (value < 0 ? negative : positive);
  }

  // 4S LiPo pack: 16.8 V at full charge down to 14.0 V at empty. The same
  // percentage drives a green-to-red HSL ramp for the phone-style battery icon.
  function fpvBatteryColor(pct) {
    return 'hsl(' + Math.round(U.clamp(pct, 0, 100) * 1.2) + ', 92%, 55%)';
  }

  function drawFpvHud(v) {
    const c = $('fpvHud');
    const overlay = $('fpvOverlay');
    if (!c || !overlay || overlay.classList.contains('hidden')) return;
    const g = c.getContext('2d');
    if (!g) return;
    const w = c.width, h = c.height, cx = w / 2, cy = h / 2;
    g.clearRect(0, 0, w, h);

    // Artificial horizon linework only. No tinted sky/ground mask: the camera
    // image stays visible and the pitch ladder/roll scale sit cleanly on top.
    const pitch = U.clamp(v.pitch || 0, -1.4, 1.4);
    const roll = U.clamp(v.roll || 0, -1.4, 1.4);
    const horizonY = -pitch * h * 0.36;
    const far = Math.max(w, h) * 1.6;
    g.save();
    g.translate(cx, cy);
    g.rotate(-roll);

    g.strokeStyle = 'rgba(232, 255, 244, 0.98)';
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(-far, horizonY); g.lineTo(far, horizonY); g.stroke();

    g.font = 'bold 15px Arial';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let deg = -60; deg <= 60; deg += 10) {
      if (!deg) continue;
      const y = horizonY - (deg * Math.PI / 180) * (h * 0.66);
      if (Math.abs(y) > h * 0.78) continue;
      const half = deg % 20 === 0 ? 92 : 52;
      g.strokeStyle = 'rgba(232, 255, 244, 0.78)';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(-half, y); g.lineTo(half, y); g.stroke();
      const label = Math.abs(deg) + '';
      g.lineWidth = 3.5; g.strokeStyle = 'rgba(3, 12, 17, 0.92)';
      g.strokeText(label, -half - 28, y); g.strokeText(label, half + 28, y);
      g.fillStyle = 'rgba(238, 255, 246, 0.95)';
      g.fillText(label, -half - 28, y); g.fillText(label, half + 28, y);
    }
    // Roll scale rides with the ball; the fixed pointer below reads against it.
    g.strokeStyle = 'rgba(232, 255, 244, 0.62)'; g.lineWidth = 2;
    g.beginPath(); g.arc(0, 0, h * 0.3, -Math.PI * 0.78, -Math.PI * 0.22); g.stroke();
    g.restore();

    // Fixed aircraft symbol and roll pointer never rotate with the horizon.
    g.save();
    g.translate(cx, cy);
    g.strokeStyle = '#ffd166'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-58, 0); g.lineTo(-18, 0);
    g.moveTo(18, 0); g.lineTo(58, 0);
    g.moveTo(0, -12); g.lineTo(0, 12);
    g.stroke();
    g.fillStyle = '#ffd166';
    g.beginPath();
    g.moveTo(0, -h * 0.3 - 12);
    g.lineTo(-11, -h * 0.3 - 30);
    g.lineTo(11, -h * 0.3 - 30);
    g.closePath(); g.fill();
    g.restore();

    // Fixed crosshairs and center reticle (goggles reticle does not roll).
    g.save();
    g.strokeStyle = 'rgba(175, 255, 212, 0.92)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, cy); g.lineTo(cx - 52, cy);
    g.moveTo(cx + 52, cy); g.lineTo(w, cy);
    g.moveTo(cx, 0); g.lineTo(cx, cy - 52);
    g.moveTo(cx, cy + 52); g.lineTo(cx, h);
    g.stroke();
    g.strokeStyle = '#ffd166';
    g.lineWidth = 2.5;
    g.beginPath(); g.arc(cx, cy, 20, 0, Math.PI * 2); g.stroke();
    g.beginPath();
    g.moveTo(cx - 34, cy); g.lineTo(cx - 24, cy);
    g.moveTo(cx + 24, cy); g.lineTo(cx + 34, cy);
    g.moveTo(cx, cy - 34); g.lineTo(cx, cy - 24);
    g.moveTo(cx, cy + 24); g.lineTo(cx, cy + 34);
    g.stroke();
    g.restore();

    // Game-map coordinates, not real-world latitude/longitude. Each axis is
    // shown as exactly six digits with leading zeroes plus its map hemisphere.
    const coords = $('fpvCoords');
    if (coords) {
      coords.textContent = 'LAT ' + fpvSixDigitCoord(v.pos.z, 'S', 'N') +
        '   LON ' + fpvSixDigitCoord(v.pos.x, 'E', 'W');
    }

    const hx = v.home.x - v.pos.x, hz = v.home.z - v.pos.z;
    const homeDist = Math.hypot(hx, hz);
    const bearing = Math.atan2(hx, hz);
    let rel = bearing - v.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const arrow = $('fpvHomeArrow');
    if (arrow) arrow.style.transform = 'rotate(' + rel.toFixed(3) + 'rad)';
    const homeLabel = $('fpvHomeLabel');
    if (homeLabel) {
      const deg = Math.round(((bearing * 180 / Math.PI) + 360) % 360);
      homeLabel.textContent = 'HOME ' + String(deg).padStart(3, '0') + '°  ' + Math.round(homeDist) + ' m';
    }

    const agl = Math.max(0, v.pos.y - CC.heightAt(v.pos.x, v.pos.z));
    setText('fpvSats', (v.sats || 12) + ' SAT');
    setText('fpvAlt', agl.toFixed(0) + ' m');
    setText('fpvSpd', Math.round(v.speed * 3.6) + ' km/h');
    setText('fpvName', v.name || 'NIGHT WASP');
    const pct = U.clamp(v.battery, 0, 100);
    const battery = Math.ceil(pct);
    const secondsLeft = Math.max(0, Math.round((pct / 100) * (v.spec.batterySeconds || 900)));
    const mm = Math.floor(secondsLeft / 60);
    const ss = String(secondsLeft % 60).padStart(2, '0');
    const voltage = 14 + (pct / 100) * 2.8;
    const color = fpvBatteryColor(pct);
    const batteryGroup = $('fpvBatteryGroup');
    if (batteryGroup) batteryGroup.style.color = color;
    const batteryFill = $('fpvBatteryFill');
    if (batteryFill) {
      batteryFill.style.width = pct.toFixed(1) + '%';
      batteryFill.style.backgroundColor = color;
    }
    const batteryEl = $('fpvBattery');
    if (batteryEl) batteryEl.textContent = voltage.toFixed(1) + ' V · ' + mm + ':' + ss;

    const batteryAlert = $('fpvBatteryAlert');
    if (battery <= 20 && !v.lowBatteryWarned) {
      v.lowBatteryWarned = true;
      v.batteryAlertUntil = Game.time + 4;
      Game.fpvMessage('battery low', 3.4);
    } else if (battery > 25) {
      v.lowBatteryWarned = false;
      v.batteryAlertUntil = 0;
    }
    if (batteryAlert) {
      batteryAlert.classList.toggle('hidden',
        !(v.batteryAlertUntil && Game.time < v.batteryAlertUntil));
    }

    // The airframe is an acro quad. Its flight-mode readout never changes to
    // jetpack or power-loss prose; the battery alert carries those warnings.
    const modeEl = $('fpvMode');
    if (modeEl) {
      modeEl.textContent = 'ACRO';
      modeEl.style.color = color;
    }
  }

  function roadWeight(type) { return type === 'paved' ? 1 : (type === 'gravel' || type === 'dirt') ? 1.35 : 1.8; }

  // The baked road graph is static after map load, so building it every 0.5 s
  // (and again for each platoon leg) was the main source of periodic hitches.
  const routeCache = {
    segments: null, count: -1, graph: null, nearest: new Map(),
    invalidate() {
      const segs = CC.roadSegments || [];
      if (this.segments === segs && this.count === segs.length) return;
      this.segments = segs; this.count = segs.length;
      this.graph = null; this.nearest.clear();
    }
  };
  const dijkstraScratch = { dist: [], prev: [], used: [] };

  function nearestRoadPoint(x, z) {
    routeCache.invalidate();
    const key = Math.round(x * 2) + ',' + Math.round(z * 2);
    const cached = routeCache.nearest.get(key);
    if (cached) return cached;
    let best = null;
    const segs = CC.roadSegments || [];
    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      const r = U.distanceToSegment(x, z, seg.ax, seg.az, seg.bx, seg.bz);
      const cost = r.dist * roadWeight(seg.type);
      if (!best || cost < best.cost) {
        best = { x: r.x, z: r.z, t: r.t, dist: r.dist, seg: seg, cost: cost };
      }
    }
    if (best && routeCache.nearest.size < 4000) routeCache.nearest.set(key, best);
    return best;
  }

  // A tiny road graph makes the GPS route follow streets instead of drawing a
  // straight line through woods and buildings. Shared road endpoints are merged.
  function buildRoadGraph() {
    routeCache.invalidate();
    if (routeCache.graph) return routeCache.graph;
    const nodes = [];
    const mergeDistance = 9;
    function addNode(x, z) {
      for (let i = 0; i < nodes.length; i++) {
        if (U.distance2D(x, z, nodes[i].x, nodes[i].z) < mergeDistance) return i;
      }
      nodes.push({ x: x, z: z, edges: [] });
      return nodes.length - 1;
    }
    function addEdge(a, b, cost) {
      if (a === b || !isFinite(cost)) return;
      nodes[a].edges.push({ to: b, cost: cost });
      nodes[b].edges.push({ to: a, cost: cost });
    }
    const segs = CC.roadSegments || [];
    segs.forEach(function (seg) {
      const a = addNode(seg.ax, seg.az), b = addNode(seg.bx, seg.bz);
      addEdge(a, b, seg.len * roadWeight(seg.type));
    });
    // Link nodes that sit in the middle of another street (T junctions) and
    // short gaps between separate baked fragments.
    nodes.slice().forEach(function (node) {
      let best = null;
      segs.forEach(function (seg) {
        const r = U.distanceToSegment(node.x, node.z, seg.ax, seg.az, seg.bx, seg.bz);
        if (!best || r.dist < best.dist) best = { r: r, seg: seg };
      });
      if (!best || best.r.dist > 10) return;
      const a = addNode(best.seg.ax, best.seg.az), b = addNode(best.seg.bx, best.seg.bz);
      const w = roadWeight(best.seg.type);
      const self = nodes.indexOf(node);
      if (U.distance2D(node.x, node.z, best.seg.ax, best.seg.az) > 2) {
        addEdge(self, a, best.r.t * best.seg.len * w);
      }
      if (U.distance2D(node.x, node.z, best.seg.bx, best.seg.bz) > 2) {
        addEdge(self, b, (1 - best.r.t) * best.seg.len * w);
      }
    });
    // Bridge disconnected baked components over the shortest dry gap.
    const component = new Array(nodes.length).fill(-1);
    let componentCount = 0;
    for (let i = 0; i < nodes.length; i++) {
      if (component[i] >= 0) continue;
      const queue = [i];
      let head = 0;
      component[i] = componentCount;
      while (head < queue.length) {
        const u = queue[head++];
        nodes[u].edges.forEach(function (e) {
          if (component[e.to] < 0) { component[e.to] = componentCount; queue.push(e.to); }
        });
      }
      componentCount++;
    }
    const linked = new Set([0]);
    while (linked.size < componentCount) {
      let bridge = null;
      for (let i = 0; i < nodes.length; i++) {
        if (!linked.has(component[i])) continue;
        for (let j = 0; j < nodes.length; j++) {
          if (linked.has(component[j])) continue;
          const d = U.distance2D(nodes[i].x, nodes[i].z, nodes[j].x, nodes[j].z);
          if (d > 70 || (bridge && d >= bridge.d)) continue;
          let wet = false;
          for (let k = 1; k <= 3; k++) {
            const t = k * 0.25;
            const px = U.lerp(nodes[i].x, nodes[j].x, t);
            const pz = U.lerp(nodes[i].z, nodes[j].z, t);
            if (CC.coast.isWater(px, pz)) { wet = true; break; }
          }
          if (!wet) bridge = { i: i, j: j, d: d };
        }
      }
      if (!bridge) break;
      addEdge(bridge.i, bridge.j, bridge.d * 2.2);
      linked.add(component[bridge.j]);
    }
    routeCache.graph = { nodes: nodes };
    return routeCache.graph;
  }

  function computeRoute(from, to) {
    const direct = { distance: U.distance2D(from.x, from.z, to.x, to.z),
      points: [{ x: from.x, z: from.z }, { x: to.x, z: to.z }] };
    const a = nearestRoadPoint(from.x, from.z), b = nearestRoadPoint(to.x, to.z);
    if (!a || !b) return direct;
    const graph = buildRoadGraph();
    if (!graph.nodes.length) return direct;
    // Clone the small cached graph so temporary start/end nodes never mutate it.
    const nodes = graph.nodes.map(function (node) {
      return { x: node.x, z: node.z, edges: node.edges.slice() };
    });
    function addNode(x, z) {
      for (let i = 0; i < nodes.length; i++) {
        if (U.distance2D(x, z, nodes[i].x, nodes[i].z) < 9) return i;
      }
      nodes.push({ x: x, z: z, edges: [] });
      return nodes.length - 1;
    }
    function addEdge(i, j, cost) {
      if (i === j || !isFinite(cost)) return;
      nodes[i].edges.push({ to: j, cost: cost });
      nodes[j].edges.push({ to: i, cost: cost });
    }
    const start = addNode(a.x, a.z), end = addNode(b.x, b.z);
    const a0 = addNode(a.seg.ax, a.seg.az), a1 = addNode(a.seg.bx, a.seg.bz);
    const b0 = addNode(b.seg.ax, b.seg.az), b1 = addNode(b.seg.bx, b.seg.bz);
    const aw = roadWeight(a.seg.type), bw = roadWeight(b.seg.type);
    addEdge(start, a0, a.seg.len * a.t * aw);
    addEdge(start, a1, a.seg.len * (1 - a.t) * aw);
    addEdge(end, b0, b.seg.len * b.t * bw);
    addEdge(end, b1, b.seg.len * (1 - b.t) * bw);

    const n = nodes.length;
    if (dijkstraScratch.dist.length < n) {
      dijkstraScratch.dist = new Array(n);
      dijkstraScratch.prev = new Array(n);
      dijkstraScratch.used = new Array(n);
    }
    const dist = dijkstraScratch.dist, prev = dijkstraScratch.prev, used = dijkstraScratch.used;
    dist.fill(Infinity, 0, n); prev.fill(-1, 0, n); used.fill(false, 0, n);
    dist[start] = 0;
    for (let k = 0; k < n; k++) {
      let u = -1;
      for (let i = 0; i < n; i++) {
        if (!used[i] && (u < 0 || dist[i] < dist[u])) u = i;
      }
      if (u < 0 || u === end || dist[u] === Infinity) break;
      used[u] = true;
      nodes[u].edges.forEach(function (e) {
        const nd = dist[u] + e.cost;
        if (nd < dist[e.to]) { dist[e.to] = nd; prev[e.to] = u; }
      });
    }
    let points = [];
    if (dist[end] !== Infinity) {
      for (let at = end; at >= 0; at = prev[at]) {
        points.push({ x: nodes[at].x, z: nodes[at].z });
      }
      points.reverse();
    }
    if (points.length < 2) return direct;
    if (U.distance2D(from.x, from.z, points[0].x, points[0].z) > 1.5) {
      points.unshift({ x: from.x, z: from.z });
    }
    const last = points[points.length - 1];
    if (U.distance2D(to.x, to.z, last.x, last.z) > 1.5) {
      points.push({ x: to.x, z: to.z });
    }
    let distance = 0;
    for (let i = 1; i < points.length; i++) {
      distance += U.distance2D(points[i - 1].x, points[i - 1].z, points[i].x, points[i].z);
    }
    return { points: points, distance: distance };
  }
  // Shared with NPC patrols so marching platoons follow the same real streets
  // as the full-screen GPS route instead of cutting through buildings.
  CC.computeRoute = computeRoute;

  function rebuildRoute() {
    const v = Game.vehicles[Game.activeKey];
    if (!v || !Game.waypoint) {
      Game.route = []; Game.routeDistance = 0; Game.routeAnchor = null;
      updateNavInfo(v); return;
    }
    // Aircraft fly direct. Roads, bridges and street weights are irrelevant in
    // the air, and curving the guide around them sends pilots the wrong way.
    const useDirect = v.isAircraft || Game.waypointMode === 'straight';
    // A parked or slowly moving player does not need a new Dijkstra run every
    // half second. The route only changes meaningfully after a couple of metres
    // of movement, so reuse the last result until then (max one second).
    const anchor = Game.routeAnchor;
    if (anchor && Game.time - anchor.time < 1 &&
        U.distance2D(v.pos.x, v.pos.z, anchor.x, anchor.z) < 2 &&
        U.distance2D(Game.waypoint.x, Game.waypoint.z, anchor.wx, anchor.wz) < 1) {
      Game.routeTimer = 1;
      return;
    }
    const result = useDirect ? {
      distance: U.distance2D(v.pos.x, v.pos.z, Game.waypoint.x, Game.waypoint.z),
      points: [{ x: v.pos.x, z: v.pos.z }, { x: Game.waypoint.x, z: Game.waypoint.z }]
    } : computeRoute(v.pos, Game.waypoint);
    Game.route = result.points;
    Game.routeDistance = result.distance;
    Game.routeAnchor = {
      x: v.pos.x, z: v.pos.z,
      wx: Game.waypoint.x, wz: Game.waypoint.z,
      time: Game.time
    };
    Game.routeTimer = 1;
    updateNavInfo(v);
  }

  function directionTo(x, z, tx, tz) {
    const bearing = Math.atan2(tx - x, z - tz);
    const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return names[(Math.round(bearing / (Math.PI / 4)) + 8) % 8];
  }

  function updateNavInfo(v) {
    const el = $('navInfo');
    if (!el) return;
    if (!Game.waypoint) { el.classList.add('hidden'); return; }
    const route = Game.route || [];
    const next = route.length > 1 ? route[1] : Game.waypoint;
    const dir = directionTo(v.pos.x, v.pos.z, next.x, next.z);
    const metres = Math.round(Game.routeDistance);
    const eta = Math.max(1, Math.round(Game.routeDistance / 13.4));
    const dist = metres >= 1000 ? (metres / 1000).toFixed(1) + ' km' : metres + ' m';
    const html = '<b>◈ WAYPOINT</b> ' + dir + ' · ' + dist + ' · ' + eta + 's';
    if (el.innerHTML !== html) el.innerHTML = html;
    el.classList.remove('hidden');
  }

  // The map follows where the player is actually going, not just where the
  // model is pointing. That matters in reverse, while drifting, and for a
  // pedestrian backpedalling or strafing through water.
  let mapMotion = { key: null, heading: 0, time: -Infinity, x: 0, z: 0 };
  function angleDelta(to, from) {
    return Math.atan2(Math.sin(to - from), Math.cos(to - from));
  }

  function mapHeading(v) {
    if (!v) return 0;
    const facing = typeof v.heading === 'number' ? v.heading :
      (v.group && typeof v.group.rotation.y === 'number' ? v.group.rotation.y : 0);
    const now = Game.time || 0;
    let travel = null;

    // Cars and pedestrians expose speed and a forward vector. Multiplying by
    // signed speed makes reversing flip the map immediately; adding latVel
    // keeps a handbrake drift aligned with the sliding car.
    const speed = Number(v.speed) || 0;
    if (Math.abs(speed) > 0.35 && typeof v.forward === 'function') {
      const f = v.forward();
      const lat = Number(v.latVel) || 0;
      const rx = Math.cos(facing), rz = -Math.sin(facing);
      const mx = f.x * speed + rx * lat;
      const mz = f.z * speed + rz * lat;
      if (Math.hypot(mx, mz) > 0.35) travel = Math.atan2(mx, mz);
    }

    // Fallback for scripted craft that move without reporting a useful speed.
    if (travel === null && v.pos && now > mapMotion.time) {
      const dx = v.pos.x - mapMotion.x, dz = v.pos.z - mapMotion.z;
      if (Math.hypot(dx, dz) > 0.08 && now - mapMotion.time < 0.5) {
        travel = Math.atan2(dx, dz);
      }
    }
    if (v.pos) { mapMotion.x = v.pos.x; mapMotion.z = v.pos.z; }

    if (travel === null) travel = facing;
    if (mapMotion.key !== v.key || now - mapMotion.time > 0.75) {
      mapMotion.key = v.key;
      mapMotion.heading = travel;
      mapMotion.time = now;
      return travel;
    }
    const dt = U.clamp(now - mapMotion.time, 0, 0.25);
    mapMotion.heading += angleDelta(travel, mapMotion.heading) * (1 - Math.exp(-9 * dt));
    mapMotion.time = now;
    return mapMotion.heading;
  }

  // The round HUD is heading-up; the enlarged planner is a north-up view of
  // the same painted ground canvas the 3D world drives on. Both share one
  // projection object so marker drawing and click-to-waypoint stay in sync.
  function mapProjection(v, w, h, compact) {
    const heading = mapHeading(v);
    const facing = typeof v?.heading === 'number' ? v.heading :
      (v?.group && typeof v.group.rotation.y === 'number' ? v.group.rotation.y : heading);
    const world = C.WORLD;
    const theta = compact ? heading - Math.PI : 0;
    const zoom = compact ? 1 : U.clamp(Game.mapZoom || 1, 1, 5);
    const fullSpanX = (world.maxX - world.minX) / zoom;
    const fullSpanZ = (world.maxZ - world.minZ) / zoom;
    const pos = compact
      ? ((v && v.pos) || { x: 0, z: 0 })
      : {
        x: U.clamp((world.minX + world.maxX) * 0.5 + (Game.mapPanX || 0), world.minX + fullSpanX * 0.5, world.maxX - fullSpanX * 0.5),
        z: U.clamp((world.minZ + world.maxZ) * 0.5 + (Game.mapPanZ || 0), world.minZ + fullSpanZ * 0.5, world.maxZ - fullSpanZ * 0.5)
      };
    const flying = !!(v && (v.isAircraft || v.isFpv));
    const span = compact ? (flying ? 540 : 250) : fullSpanX;
    // Fill the viewport uniformly with the whole world (no distortion, no
    // decorative letterbox margin) from the map editor's exact formula.
    const fit = Math.min(w / fullSpanX, h / fullSpanZ);
    const scaleX = compact ? w / span : fit;
    const scaleY = scaleX;
    const scale = scaleX;
    const cx = w * 0.5, cy = h * 0.5;
    const cos = Math.cos(theta), sin = Math.sin(theta);

    function pt(x, z) {
      return { x: cx + (x - pos.x) * scaleX, y: cy + (z - pos.z) * scaleY };
    }
    function screen(x, z) {
      const q = pt(x, z);
      const dx = q.x - cx, dy = q.y - cy;
      return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
    }
    function apply(g) {
      g.save();
      g.translate(cx, cy);
      g.rotate(theta);
      g.translate(-cx, -cy);
    }
    function restore(g) { g.restore(); }
    function invert(px, py) {
      const dx = px - cx, dy = py - cy;
      const ux = dx * cos + dy * sin;
      const uy = -dx * sin + dy * cos;
      return { x: pos.x + ux / scaleX, z: pos.z + uy / scaleY };
    }
    return {
      heading: heading, facing: facing, theta: theta, pos: pos, scale: scale,
      scaleX: scaleX, scaleY: scaleY, zoom: zoom,
      span: span, cx: cx, cy: cy, compact: !!compact, pt: pt, screen: screen,
      apply: apply, restore: restore, invert: invert
    };
  }

  function drawRoute(g, w, h, proj, label) {
    const route = Game.route || [];
    if (!Game.waypoint || route.length < 2) return;
    const scale = w / 200, pulse = 0.5 + 0.5 * Math.sin(Game.time * 4);
    g.save();
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.beginPath();
    route.forEach(function (p, i) {
      const q = proj.pt(p.x, p.z);
      if (i === 0) g.moveTo(q.x, q.y); else g.lineTo(q.x, q.y);
    });
    g.strokeStyle = 'rgba(3,20,28,0.9)'; g.lineWidth = 7 * scale; g.stroke();
    g.strokeStyle = '#28d9ff'; g.lineWidth = 4 * scale; g.stroke();
    g.setLineDash([5 * scale, 5 * scale]);
    g.strokeStyle = 'rgba(255,255,255,0.92)'; g.lineWidth = 1.3 * scale; g.stroke();
    g.setLineDash([]);
    const q = proj.pt(Game.waypoint.x, Game.waypoint.z);
    g.beginPath(); g.arc(q.x, q.y, (4 + pulse * 3) * scale, 0, Math.PI * 2);
    g.strokeStyle = '#ffe066'; g.lineWidth = 2 * scale; g.stroke();
    g.beginPath(); g.arc(q.x, q.y, 2.4 * scale, 0, Math.PI * 2);
    g.fillStyle = '#ffe066'; g.fill();
    if (label) label('WAYPOINT', Game.waypoint.x, Game.waypoint.z, '#ffe9a8', -9 * scale);
    g.restore();
  }

  // Canvas label with an optional collision list. The round radar keeps the
  // original single-label behaviour; the planner uses `placed` so a dense
  // town centre does not turn into a pile of overlapping business names.
  function drawMapLabel(g, text, x, y, color, w, placed, fontSize) {
    const size = fontSize || (w > 400 ? 12 : 9);
    g.save();
    g.font = 'bold ' + size + 'px Arial';
    g.textAlign = 'left'; g.textBaseline = 'middle';
    const tw = g.measureText(text).width;
    const half = size * 0.75 + 3;
    const h = g.canvas.height;
    const maxX = Math.max(2, w - tw - 8);
    const candidates = [
      [x + 7, y - 6], [x - tw - 7, y - 6],
      [x + 7, y + 10], [x - tw - 7, y + 10],
      [x - tw * 0.5, y - size - 7], [x - tw * 0.5, y + size + 7]
    ];
    let px = 0, py = 0, rect = null;
    for (let i = 0; i < candidates.length; i++) {
      const cx = U.clamp(candidates[i][0], 2, maxX);
      const cy = U.clamp(candidates[i][1], half + 2, h - half - 2);
      const r = { x: cx - 3, y: cy - half, w: tw + 7, h: half * 2 };
      const clear = !placed || !placed.some(function (o) {
        return r.x < o.x + o.w + 3 && r.x + r.w + 3 > o.x &&
          r.y < o.y + o.h + 2 && r.y + r.h + 2 > o.y;
      });
      if (clear) { px = cx; py = cy; rect = r; break; }
    }
    if (!rect) { g.restore(); return false; }
    if (placed) placed.push(rect);
    g.fillStyle = 'rgba(3,12,17,0.82)';
    g.fillRect(rect.x, rect.y, rect.w, rect.h);
    g.fillStyle = color; g.fillText(text, px, py + 1);
    g.restore();
    return true;
  }

  function mapLabel(g, text, x, y, color, w) {
    drawMapLabel(g, text, x, y, color, w, null, w > 400 ? 12 : 9);
  }

  function drawPortalIslandMap(g, proj) {
    const island = CC.PortalIsland;
    if (!island || !island.ISLAND) return;
    const p = proj.pt(island.x, island.z);
    const rx = island.rx * proj.scaleX;
    const ry = island.rz * proj.scaleY;
    if (!isFinite(rx) || !isFinite(ry) || rx <= 0 || ry <= 0) return;
    g.save();
    // The 3D offshore island is procedural, so paint the same landmass onto
    // the 2D map instead of leaving only roads/assets floating over water/grid.
    g.beginPath();
    g.ellipse(p.x, p.y, rx * 1.08, ry * 1.08, 0, 0, Math.PI * 2);
    g.fillStyle = '#d7b978';
    g.fill();
    g.beginPath();
    g.ellipse(p.x, p.y, rx * 1.08, ry * 1.08, 0, 0, Math.PI * 2);
    g.strokeStyle = '#e8d4a2';
    g.lineWidth = Math.max(1, Math.min(rx, ry) * 0.04);
    g.stroke();
    g.beginPath();
    g.ellipse(p.x, p.y, rx * 0.985, ry * 0.985, 0, 0, Math.PI * 2);
    g.fillStyle = '#6f9f4e';
    g.fill();
    g.restore();
  }

  // Internal zone keys and baked uppercase sign text are both converted to
  // readable map names. The aliases keep the planner in step with the signs
  // the player actually sees in the 3D world.
  const mapLabelAliases = {
    neonCityIsland: 'Neon City Island',
    nightclub: 'The Coral Club', pawn: 'Harbor Pawn', liquor: 'Bay Liquor',
    postOffice: 'Coastal Post Office', police: 'Coastal Police',
    massage: 'Serenity Massage', gunStore: 'Shore Guns & Ammo',
    chinese: 'Golden Dragon', waterTower: 'Water Tower',
    treatment: 'Water Treatment', fuelStorage: 'Fuel Depot', airport: 'Airport',
    cemetery: 'Cemetery',
    hospital: 'Coastal General', boatyard: 'Harbor Boatyard', dogpark: 'Dog Park',
    powerStation: 'Power Station', satellite: 'Satellite Link',
    airDefense: 'Air Defense', walmart: 'Wallmart', nuclear: 'Nuclear Plant',
    walkingStream: 'Walking Stream', beaconSeafood: 'Deakon Seafood',
    port: 'River Container Port',
    motel: 'No Tell Motel', realty: 'Harbor Realty', park: 'Park', farm: 'Farm', boardwalk: 'Boardwalk',
    amusement: 'Harbor Amusement Park', pier: 'Fishing Pier',
    gas: 'Coastal Fuel', fastfood: 'Seaside Diner', trailhead: 'Trailhead',
    marina: 'Marina', beach: 'Beach', 'boat launch': 'Boat Launch'
  };

  function prettyMapName(raw) {
    let s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    if (/^[A-Z0-9 &'\-]+$/.test(s) && s.length > 3) {
      s = s.toLowerCase().replace(/(^|[\s&\-'])([a-z])/g, function (_, lead, ch) {
        return lead + ch.toUpperCase();
      });
    }
    s = s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, function (c) {
      return c.toUpperCase();
    });
    return s;
  }

  function mapLabelName(raw) {
    const key = String(raw == null ? '' : raw);
    return prettyMapName(mapLabelAliases[key] || key);
  }

  function drawNorthMarker(g, x, y, theta, radius, compact) {
    // Compact HUD radar gets the GTA III cyan/navy badge; the planner keeps gold.
    const ringCol = compact ? '#58b4e8' : 'rgba(159,230,255,0.75)';
    const fillCol = compact ? '#051220' : 'rgba(5,20,27,0.88)';
    const glyphCol = compact ? '#ffffff' : '#ffd166';
    const arrowCol = compact ? '#58b4e8' : '#ffd166';
    g.save();
    g.translate(x, y);
    g.beginPath(); g.arc(0, 0, radius, 0, Math.PI * 2);
    g.fillStyle = fillCol; g.fill();
    g.strokeStyle = ringCol; g.lineWidth = compact ? 2.4 : 1.5; g.stroke();
    g.rotate(theta);
    g.beginPath();
    g.moveTo(0, -radius * 0.62);
    g.lineTo(radius * 0.28, radius * 0.26);
    g.lineTo(0, radius * 0.06);
    g.lineTo(-radius * 0.28, radius * 0.26);
    g.closePath();
    g.fillStyle = arrowCol; g.fill();
    g.restore();

    // Keep the letter upright and put it on the compass circle's north edge.
    const nx = x + Math.sin(theta) * radius * 0.82;
    const ny = y - Math.cos(theta) * radius * 0.82;
    g.save();
    g.font = 'bold ' + Math.round(radius * (compact ? 0.92 : 0.78)) + 'px Arial';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 2.5; g.strokeStyle = 'rgba(3,12,17,0.9)';
    g.strokeText('N', nx, ny);
    g.fillStyle = glyphCol; g.fillText('N', nx, ny);
    g.restore();
  }

  function drawMapCanvas(g, w, h, v, compact) {
    const proj = mapProjection(v, w, h, compact);
    Game.mapDebug = {
      heading: proj.heading, facing: proj.facing, theta: proj.theta,
      north: proj.theta, compact: !!compact, span: proj.span,
      x: proj.pos.x, z: proj.pos.z
    };
    if (!compact) {
      Game.lastFullMapProjection = proj;
      Game.mapDebug.fullMapSource = null;
    }
    g.clearRect(0, 0, w, h);
    g.save();
    // Only the small HUD map is circular; the enlarged planner uses the full
    // rectangular canvas for waypoint picking.
    if (compact) {
      g.beginPath();
      g.arc(w * 0.5, h * 0.5, Math.min(w, h) * 0.5 - 1, 0, Math.PI * 2);
      g.clip();
    }
    const labels = [];
    const poiLabels = [];
    const addLabel = function (text, x, z, color, dy) {
      const p = proj.screen(x, z);
      labels.push({ text: text, x: p.x, y: p.y + (dy || 0), color: color });
    };
    const addPoi = function (raw, x, z, color, priority) {
      const text = mapLabelName(raw);
      if (!text || !isFinite(x) || !isFinite(z)) return;
      const p = proj.screen(x, z);
      poiLabels.push({ text: text, x: p.x, y: p.y, color: color, priority: priority || 50 });
    };
    const W = C.WORLD;

    proj.apply(g);
    const mapW = (W.maxX - W.minX) * proj.scaleX;
    const mapH = (W.maxZ - W.minZ) * proj.scaleY;
    const origin = proj.pt(W.minX, W.minZ);
    // Use the canvas that feeds the 3D terrain material, not the discarded
    // reference picture. It already includes runtime zones, ponds and roads.
    const ground = CC.ImageMap && CC.ImageMap.groundCanvas;
    let drewGround = !!(CC.World.imageMode && ground && ground.width && ground.height);
    if (drewGround) {
      g.drawImage(ground, origin.x, origin.y, mapW, mapH);
      if (!compact) Game.mapDebug.fullMapSource = 'ImageMap.groundCanvas';
    } else {
      g.fillStyle = '#7f9c62';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#2d8fb5';
      g.beginPath();
      let p = proj.pt(W.minX, W.minZ);
      g.moveTo(p.x, p.y);
      for (let z = W.minZ; z <= W.maxZ; z += 12) {
        p = proj.pt(CC.coast.westLine(z), z);
        g.lineTo(p.x, p.y);
      }
      const end = proj.pt(W.minX, W.maxZ);
      g.lineTo(end.x, end.y);
      g.closePath(); g.fill();
    }

    drawPortalIslandMap(g, proj);

    // Both maps trace the same road definitions that drive traffic and GPS.
    // The enlarged map keeps them visible over the painted ground texture.
    const roadScale = compact ? proj.scale : (proj.scaleX + proj.scaleY) * 0.5;
    CC.roadDefs.forEach(function (road) {
      g.beginPath();
      road.points.forEach(function (pt, i) {
        const q = proj.pt(pt[0], pt[1]);
        if (i === 0) g.moveTo(q.x, q.y); else g.lineTo(q.x, q.y);
      });
      g.strokeStyle = road.type === 'paved'
        ? 'rgba(10,10,10,0.92)' :
        (road.type === 'gravel' || road.type === 'dirt') ? 'rgba(205,190,155,0.8)' : 'rgba(170,120,70,0.9)';
      g.lineWidth = Math.max(1.2, road.width * roadScale);
      g.lineJoin = 'round';
      g.stroke();
      if (!compact && road.name) {
        const mid = CC.sampleRoad ? CC.sampleRoad(road, (road._length || 0) * 0.5) : null;
        if (mid) addPoi(road.name, mid.x, mid.z, road.type === 'paved' ? '#eef7ff' : '#f2dfb0', 45);
      }
    });

    // Cape No Fear Lighthouse landmark marker. The full planner keeps the
    // illustrated tower; the compact HUD radar uses a square GTA III blip.
    if (!compact && CC.LighthouseComplex && CC.LighthouseComplex.site) {
      const lh = CC.LighthouseComplex.site.lighthouse;
      const q = proj.pt(lh.x, lh.z);
      const r = compact ? 5.2 : Math.max(6, 10 * (w / 1200));
      g.save();
      g.translate(q.x, q.y);
      g.fillStyle = 'rgba(3,12,17,0.72)';
      g.beginPath(); g.arc(0, 0, r * 2.15, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#f6f1e4'; g.fillRect(-r * 0.34, -r * 1.05, r * 0.68, r * 1.65);
      g.fillStyle = '#c32b2d'; g.fillRect(-r * 0.36, -r * 0.63, r * 0.72, r * 0.34);
      g.fillRect(-r * 0.36, -r * 0.03, r * 0.72, r * 0.32);
      g.fillStyle = '#20262a'; g.fillRect(-r * 0.55, -r * 1.5, r * 1.1, r * 0.28);
      g.beginPath(); g.moveTo(-r * 0.62, -r * 1.5); g.lineTo(0, -r * 2.15);
      g.lineTo(r * 0.62, -r * 1.5); g.closePath(); g.fillStyle = '#b62c2d'; g.fill();
      g.restore();
    }

    // Gameplay POIs stay visible on the full map. These are live objects from
    // the same world, not labels baked into an unrelated picture.
    if (!compact) {
      (CC.World.imageBuildings || []).forEach(function (b) {
        const q = proj.pt(b.x, b.z);
        const bw = Math.max(2, (b.w || 6) * proj.scaleX);
        const bl = Math.max(2, (b.l || 6) * proj.scaleY);
        g.fillStyle = 'rgba(220,214,196,0.88)';
        g.strokeStyle = 'rgba(70,62,52,0.55)';
        g.lineWidth = 1;
        g.fillRect(q.x - bw * 0.5, q.y - bl * 0.5, bw, bl);
        g.strokeRect(q.x - bw * 0.5, q.y - bl * 0.5, bw, bl);
      });
      (CC.World.obstacles || []).forEach(function (o) {
        if (!o || !isFinite(o.x) || !isFinite(o.z)) return;
        if (o.type === 'tree') return;
        if (o.type === 'home' || o.type === 'building') {
          const q = proj.pt(o.x, o.z);
          const bw = Math.max(2, (o.w || o.width || 8) * proj.scaleX);
          const bl = Math.max(2, (o.l || o.length || o.depth || 8) * proj.scaleY);
          g.fillStyle = 'rgba(220,214,196,0.84)';
          g.strokeStyle = 'rgba(70,62,52,0.45)';
          g.lineWidth = 1;
          g.fillRect(q.x - bw * 0.5, q.y - bl * 0.5, bw, bl);
          g.strokeRect(q.x - bw * 0.5, q.y - bl * 0.5, bw, bl);
          return;
        }
        if ((Game.mapZoom || 1) >= 2.2 && o.name && o.type !== 'prop') {
          addPoi(o.name, o.x, o.z, '#d7e6c2', 18);
        }
      });
      if (!drewGround) {
        const zoneNames = (CC.serviceZoneNames ? CC.serviceZoneNames() : [])
          .concat(['park', 'farm', 'boardwalk', 'amusement', 'pier', 'gas', 'fastfood', 'trailhead']);
        zoneNames.forEach(function (name) {
          const q = CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones[name];
          if (!q) return;
          const p = proj.pt(q.x, q.z);
          const zw = q.w * proj.scaleX, zh = q.h * proj.scaleY;
          g.strokeStyle = 'rgba(120,220,255,0.55)'; g.lineWidth = 1.5;
          g.strokeRect(p.x - zw * 0.5, p.y - zh * 0.5, zw, zh);
        });
        (((CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.ponds) || [])).forEach(function (pond) {
          const p = proj.pt(pond.x, pond.z);
          g.fillStyle = 'rgba(80,205,235,0.9)';
          g.beginPath();
          g.arc(p.x, p.y, Math.max(3, pond.r * roadScale), 0, Math.PI * 2);
          g.fill();
        });
      }
      if (CC.Details && CC.Details.outpostPos) {
        const o = proj.pt(CC.Details.outpostPos.x, CC.Details.outpostPos.z);
        g.fillStyle = '#d4c66d';
        g.fillRect(o.x - 5, o.y - 5, 10, 10);
      }
      (CC.World.imageLandmarks || []).forEach(function (l) {
        const q = proj.pt(l.x, l.z);
        g.fillStyle = '#d7a4ff';
        g.beginPath(); g.moveTo(q.x, q.y - 6); g.lineTo(q.x + 6, q.y + 5);
        g.lineTo(q.x - 6, q.y + 5); g.closePath(); g.fill();
      });
      (CC.Details && CC.Details.businessSites || []).forEach(function (b) {
        const q = proj.pt(b.x, b.z);
        g.fillStyle = '#ffbd66'; g.fillRect(q.x - 5, q.y - 5, 10, 10);
      });
      (CC.Details && CC.Details.safeHouses || []).forEach(function (s) {
        const q = proj.pt(s.x, s.z);
        g.fillStyle = '#68ffd2'; g.fillRect(q.x - 4, q.y - 4, 8, 8);
      });
      (CC.Details && CC.Details.busStops || []).forEach(function (b) {
        const q = proj.pt(b.x, b.z);
        g.fillStyle = '#ff8ad2'; g.fillRect(q.x - 3, q.y - 3, 6, 6);
      });
      if (CC.PortalBridge) {
        const n = CC.PortalBridge.portal || CC.PortalBridge.position;
        const q = proj.pt(n.x, n.z);
        g.fillStyle = '#b46cff';
        g.beginPath(); g.arc(q.x, q.y, 5.5, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#2ce8ff'; g.lineWidth = 2;
        g.beginPath(); g.arc(q.x, q.y, 8, 0, Math.PI * 2); g.stroke();
      }

      // Named places for waypoint navigation. Everything comes from the live
      // world data, so renames and relocated sites show up here automatically.
      const zones = (CC.ImageMap && CC.ImageMap.zones) || {};
      const civics = (CC.serviceZoneNames ? CC.serviceZoneNames() : [])
        .concat(['park', 'farm', 'boardwalk', 'amusement', 'pier', 'gas', 'fastfood', 'trailhead']);
      civics.forEach(function (name) {
        const q = zones[name];
        // Keep the renamed Harbor Realty label visible at default zoom.
        if (q) addPoi(name, q.x, q.z, '#ffe0a0', name === 'realty' ? 103 : 100);
      });
      (CC.Details && CC.Details.businessSites || []).forEach(function (b) {
        addPoi(b.name, b.x, b.z, '#ffc47d', 96);
      });
      (CC.World && CC.World.imageLandmarks || []).forEach(function (l) {
        addPoi(l.name, l.x, l.z, '#c9b6ff', 88);
      });
      if (CC.LighthouseComplex && CC.LighthouseComplex.site) {
        const ls = CC.LighthouseComplex.site;
        addPoi('Cape No Fear Lighthouse', ls.lighthouse.x, ls.lighthouse.z, '#ffd9a0', 102);
        addPoi("Keeper's House", ls.keeper.x, ls.keeper.z, '#ffe7bc', 52);
      }
      (CC.Details && CC.Details.rideStations || []).forEach(function (r) {
        addPoi(r.name, r.x, r.z, '#9fe9ff', 84);
      });
      (CC.pondDefs ? CC.pondDefs() : []).forEach(function (p) {
        addPoi(p.name, p.x, p.z, '#a7e6ff', 62);
      });
      if (CC.Details && CC.Details.marina) {
        addPoi('Marina', CC.Details.marina.x, CC.Details.marina.z, '#9fe9ff', 78);
      }
      (CC.Details && CC.Details.safeHouses || []).forEach(function (s) {
        addPoi(s.name, s.x, s.z, '#7dffd0', 34);
      });
      (CC.Details && CC.Details.busStops || []).forEach(function (b) {
        addPoi(b.name, b.x, b.z, '#ff9ed8', 32);
      });
      if (CC.PortalBridge) {
        const n = CC.PortalBridge.portal || CC.PortalBridge.position;
        addPoi('Neon City Island', n.x, n.z, '#b46cff', 100);
      }
    }

    if (!Game.freeRoam) (CC.World.challengeGates || []).forEach(function (gate) {
      const q = proj.pt(gate.x, gate.z);
      const isNext = Game.activeChallenge === gate.challenge && gate.index === Game.gateIndex;
      g.fillStyle = '#' + gate.color.getHexString();
      g.globalAlpha = isNext ? 1 : 0.45;
      g.beginPath(); g.arc(q.x, q.y, (isNext ? 3.6 : 2.2) * w / 200, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1;
    });

    drawRoute(g, w, h, proj, addLabel);

    (CC.NPCSystem && CC.NPCSystem.traffic || []).forEach(function (t) {
      const q = proj.pt(t.group.position.x, t.group.position.z);
      const s = Math.max(2, 2.8 * w / 200);
      g.fillStyle = 'rgba(40,50,60,0.75)'; g.fillRect(q.x - s * 0.5, q.y - s * 0.5, s, s);
    });
    (CC.NPCSystem && CC.NPCSystem.policeCars || []).forEach(function (p) {
      const q = proj.pt(p.group.position.x, p.group.position.z);
      const s = 4 * w / 200;
      g.fillStyle = p.mode === 'chase' ? '#ff5b4d' : '#4d9bff';
      g.fillRect(q.x - s * 0.5, q.y - s * 0.5, s, s);
    });
    (CC.NPCSystem && CC.NPCSystem.aircraft || []).forEach(function (a) {
      const q = proj.pt(a.group.position.x, a.group.position.z);
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.beginPath(); g.arc(q.x, q.y, 1.9 * w / 200, 0, Math.PI * 2); g.fill();
    });
    (CC.UFOSystem && CC.UFOSystem.ufos || []).forEach(function (u) {
      if (!u.group || !u.group.visible || !u.pos) return;
      const q = proj.pt(u.pos.x, u.pos.z);
      const r = (compact ? 4 : 8) * (u.radius || 12) / 12;
      g.fillStyle = u.state === 'ascending' ? '#ffffff' : '#9fe9ff';
      g.beginPath();
      g.moveTo(q.x, q.y - r);
      g.lineTo(q.x + r * 0.9, q.y + r * 0.8);
      g.lineTo(q.x - r * 0.9, q.y + r * 0.8);
      g.closePath(); g.fill();
    });
    (CC.NPCSystem && CC.NPCSystem.watercraft || []).forEach(function (watercraft) {
      const q = proj.pt(watercraft.group.position.x, watercraft.group.position.z);
      const s = 3.2 * w / 200;
      g.fillStyle = watercraft.kind === 'ship' ? 'rgba(230,190,90,0.85)' : 'rgba(180,225,235,0.85)';
      g.fillRect(q.x - s * 0.5, q.y - s * 0.5, s, s);
    });
    (CC.TeenGangSystem && CC.TeenGangSystem.bikes || []).forEach(function (t) {
      if (!t.pos || (t.caught && !t.vehicle)) return;
      const q = proj.pt(t.pos.x, t.pos.z);
      const s = (t.wanted ? 4.4 : 3.2) * w / 200;
      g.fillStyle = t.wanted ? '#ff4fa3' : '#ff9de0';
      g.fillRect(q.x - s * 0.5, q.y - s * 0.5, s, s);
    });
    // The remote FPV pilot stays behind where the goggles were put on; the
    // drone itself launches from / respawns at the airbase FPV pad.
    const fpvDrone = Game.vehicles && Game.vehicles.fpv;
    const fpvPilot = Game.fpvPilot || (fpvDrone && fpvDrone.pilotLocked
      ? { x: fpvDrone.home.x, z: fpvDrone.home.z } : null);
    if (fpvPilot) {
      const q = proj.pt(fpvPilot.x, fpvPilot.z);
      const s = compact ? 5.5 : 10;
      g.save();
      g.translate(q.x, q.y);
      g.rotate(Math.PI / 4);
      g.fillStyle = '#ff8a3d';
      g.shadowColor = '#ffb35c';
      g.shadowBlur = compact ? 6 : 14;
      g.fillRect(-s * 0.5, -s * 0.5, s, s);
      g.restore();
      if (compact) addLabel('FPV PILOT', fpvPilot.x, fpvPilot.z, '#ffcf8a', -11);
    }

    if (compact) {
      // GTA III square radar blips: yellow delivery pickups / destinations,
      // the Cape No Fear lighthouse and the Lukoil refinery.
      const u = w / 200;
      const squareBlip = function (x, z, size, fill, pulse) {
        const q = proj.pt(x, z);
        const s = size * u * (pulse || 1);
        g.save();
        g.fillStyle = 'rgba(3, 12, 22, 0.92)';
        g.fillRect(q.x - s * 0.5 - 2 * u, q.y - s * 0.5 - 2 * u, s + 4 * u, s + 4 * u);
        g.fillStyle = fill;
        g.fillRect(q.x - s * 0.5, q.y - s * 0.5, s, s);
        g.restore();
      };
      const D = CC.DeliverySystem;
      const pulse = 1 + 0.14 * Math.sin(Game.time * 6.5);
      if (D && D.ready) {
        if (D.active && D.active.address) {
          const a = D.active.address;
          squareBlip(a.x, a.z, 8.5, '#ffd500', pulse);
        } else if (v && v.pos && D.nearestRestaurant) {
          const r = D.nearestRestaurant(v.pos, 160, true);
          if (r) squareBlip(r.x, r.z, 7.5, '#ffd500', pulse);
        }
      }
      if (CC.LighthouseComplex && CC.LighthouseComplex.site && CC.LighthouseComplex.site.lighthouse) {
        const lh = CC.LighthouseComplex.site.lighthouse;
        squareBlip(lh.x, lh.z, 6.5, '#ffe9b8');
      }
      if (CC.OilRefinerySite) {
        const o = CC.OilRefinerySite.ORIGIN || CC.OilRefinerySite.midpoint;
        if (o) squareBlip(o.x, o.z, 6.5, '#ff9a3d');
      }
      if (CC.MissionManager && CC.MissionManager.drawMinimapBlips) {
        CC.MissionManager.drawMinimapBlips(g, proj, w, h, squareBlip, pulse);
      }
    }

    proj.restore(g);

    if (!compact) {
      // Highest-priority places claim space first. The small collision list
      // keeps labels readable without hiding the painted map underneath.
      poiLabels.sort(function (a, b) {
        return b.priority - a.priority || a.text.localeCompare(b.text);
      });
      const seen = Object.create(null);
      const placed = [];
      const drawn = [];
      const fontSize = U.clamp(Math.round(Math.min(w, h) / 34), 10, 17);
      poiLabels.forEach(function (l) {
        const key = l.text.toLowerCase();
        const prev = seen[key];
        if (prev && Math.hypot(prev.x - l.x, prev.y - l.y) < 28) return;
        if (drawMapLabel(g, l.text, l.x, l.y, l.color, w, placed, fontSize)) {
          seen[key] = l;
          drawn.push(l.text);
        }
      });
      Game.mapDebug.fullMapLabels = drawn;
    }

    labels.forEach(function (l) { mapLabel(g, l.text, l.x, l.y, l.color, w); });

    // The radar keeps the player centered; the north-up planner shows the
    // actual map position and rotates the arrow to the player's heading.
    const markerScale = compact ? w / 200 : w / 500;
    const playerPos = v && v.pos ? v.pos : null;
    const playerPoint = compact
      ? { x: proj.cx, y: proj.cy }
      : (playerPos
        ? proj.screen(playerPos.x, playerPos.z)
        : { x: proj.cx, y: proj.cy });
    g.save();
    g.translate(playerPoint.x, playerPoint.y);
    g.scale(markerScale, markerScale);
    if (!compact) g.rotate(Math.PI - (proj.facing || 0));
    g.beginPath(); g.arc(0, 0, 9.5, 0, Math.PI * 2);
    g.fillStyle = 'rgba(3,20,28,0.55)'; g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1; g.stroke();
    g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 6); g.lineTo(0, 3); g.lineTo(-5, 6); g.closePath();
    g.fillStyle = '#ff5b4d'; g.fill();
    g.restore();

    // On the round minimap the gold N rides the rim. The large planner keeps
    // the same compass badge in its top-right corner.
    const compassR = compact ? 17 : 26;
    let compassX = w - compassR - 14;
    let compassY = compassR + 14;
    if (compact) {
      const rim = Math.min(w, h) * 0.5 - 1;
      const offset = Math.max(0, rim - compassR - 2);
      compassX = proj.cx + Math.sin(proj.theta) * offset;
      compassY = proj.cy - Math.cos(proj.theta) * offset;
    }
    drawNorthMarker(g, compassX, compassY, proj.theta, compassR, compact);
    Game.mapDebug.northMarker = {
      x: compassX, y: compassY, radius: compassR, label: 'N', bearing: proj.theta
    };

    if (!compact) {
      const cursor = Game.mapOpen ? mapCursor() : null;
      if (cursor) {
        const cpt = proj.screen(cursor.x, cursor.z);
        g.save();
        g.strokeStyle = 'rgba(255, 225, 120, 0.95)';
        g.lineWidth = Math.max(1.5, w * 0.0016);
        g.beginPath(); g.moveTo(cpt.x, 0); g.lineTo(cpt.x, h); g.stroke();
        g.beginPath(); g.moveTo(0, cpt.y); g.lineTo(w, cpt.y); g.stroke();
        g.fillStyle = '#ffe066';
        g.beginPath(); g.arc(cpt.x, cpt.y, Math.max(4, w * 0.004), 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(3,12,17,0.95)';
        g.lineWidth = Math.max(2, w * 0.0022);
        g.stroke();
        const coord = 'X ' + Math.round(cursor.x) + '  Z ' + Math.round(cursor.z);
        g.font = 'bold ' + Math.max(12, Math.round(w * 0.012)) + 'px Arial';
        g.textAlign = 'left'; g.textBaseline = 'bottom';
        const tw = g.measureText(coord).width;
        const bx = U.clamp(cpt.x + 12, 8, w - tw - 18);
        const by = U.clamp(cpt.y - 10, 28, h - 34);
        g.fillStyle = 'rgba(3,12,17,0.86)';
        g.fillRect(bx - 6, by - 22, tw + 12, 26);
        g.strokeStyle = 'rgba(255, 225, 120, 0.75)';
        g.strokeRect(bx - 6, by - 22, tw + 12, 26);
        g.fillStyle = '#ffe9a8';
        g.fillText(coord, bx, by);
        g.restore();
      }
      const capW = 560, capX = 12, capY = h - 28;
      g.fillStyle = 'rgba(3,12,17,0.78)';
      g.fillRect(capX, capY, capW, 20);
      g.font = 'bold 11px Arial'; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillStyle = '#cdefff';
      g.fillText('NORTH UP · D-PAD / LEFT STICK PAN · RT/LT OR R-STICK Y ZOOM · R-STICK X SELECTS BUTTON · MODE: ' + String(Game.waypointMode || 'roads').toUpperCase(), capX + 6, capY + 10);
    } else {
      g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 1;
      g.beginPath();
      g.arc(proj.cx, proj.cy, Math.min(w, h) * 0.5 - 1, 0, Math.PI * 2); g.stroke();
    }
    g.restore();
  }

  function drawMinimap(v) {
    const c = $('minimap');
    if (!c) return;
    drawMapCanvas(c.getContext('2d'), c.width, c.height, v, true);
    updateNavInfo(v);
  }

  function resizeFullMapCanvas() {
    const c = $('fullMap');
    if (!c) return;
    const rect = c.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // The planner canvas fills the map stage between the header and footer, so
    // its backing store follows the stage's actual width/height (no letterboxing).
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
  }

  function drawFullMap(v) {
    const c = $('fullMap');
    if (!c) return;
    Game.mapDirty = false;
    Game.mapDrawTimer = 1 / 30;
    resizeFullMapCanvas();
    drawMapCanvas(c.getContext('2d'), c.width, c.height, v, false);
  }

  function mapCursor() {
    if (Game.mapCursor) return Game.mapCursor;
    if (Game.waypoint) return { x: Game.waypoint.x, z: Game.waypoint.z };
    const v = Game.vehicles[Game.activeKey];
    const pos = v && v.pos ? v.pos : { x: 0, z: 0 };
    return { x: U.clamp(pos.x, C.WORLD.minX, C.WORLD.maxX), z: U.clamp(pos.z, C.WORLD.minZ, C.WORLD.maxZ) };
  }

  function setMapCursor(x, z) {
    Game.mapCursor = {
      x: U.clamp(x, C.WORLD.minX, C.WORLD.maxX),
      z: U.clamp(z, C.WORLD.minZ, C.WORLD.maxZ)
    };
    return Game.mapCursor;
  }

  function moveMapCursor(dx, dz) {
    const c = mapCursor();
    setMapCursor(c.x + dx, c.z + dz);
    // Pointer/key events can fire far faster than the 30 Hz map redraw budget.
    if (Game.mapOpen) Game.mapDirty = true;
  }

  function mapActionButtons() {
    return ['mapSetRoadBtn','mapSetStraightBtn','mapNavigateBtn','mapTeleportBtn','mapClearBtn']
      .map(function(id){ return $(id); }).filter(Boolean);
  }
  function updateMapFocus() {
    const btns = mapActionButtons();
    if (!btns.length) return;
    Game.mapFocus = ((Game.mapFocus || 0) % btns.length + btns.length) % btns.length;
    btns.forEach(function (b, i) {
      const on = i === Game.mapFocus;
      b.classList.toggle('focused', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function runMapAction(action) {
    const c = mapCursor();
    if (action === 'setRoad') {
      setWaypoint(c.x, c.z, { keepMapOpen: true, mode: 'roads' });
      toast('Road waypoint set at ' + Math.round(c.x) + ', ' + Math.round(c.z), 2.2);
    } else if (action === 'setStraight') {
      setWaypoint(c.x, c.z, { keepMapOpen: true, mode: 'straight' });
      toast('Straight waypoint set at ' + Math.round(c.x) + ', ' + Math.round(c.z), 2.2);
    } else if (action === 'navigate') {
      setWaypoint(c.x, c.z, { keepMapOpen: false, mode: Game.waypointMode || 'roads' });
    } else if (action === 'teleport') {
      spawnAtWaypoint(c);
    } else if (action === 'clear') {
      clearWaypoint();
    }
    updateMapFocus();
  }

  function clampMapPan() {
    const world = C.WORLD;
    const zoom = U.clamp(Game.mapZoom || 1, 1, 5);
    const spanX = (world.maxX - world.minX) / zoom;
    const spanZ = (world.maxZ - world.minZ) / zoom;
    const maxX = (world.maxX - world.minX - spanX) * 0.5;
    const maxZ = (world.maxZ - world.minZ - spanZ) * 0.5;
    Game.mapPanX = U.clamp(Game.mapPanX || 0, -maxX, maxX);
    Game.mapPanZ = U.clamp(Game.mapPanZ || 0, -maxZ, maxZ);
  }

  function panMapView(dx, dz) {
    Game.mapPanX = (Game.mapPanX || 0) + dx;
    Game.mapPanZ = (Game.mapPanZ || 0) + dz;
    clampMapPan();
    const c = mapCursor();
    setMapCursor(c.x + dx, c.z + dz);
    if (Game.mapOpen) Game.mapDirty = true;
  }

  function setMapZoom(next, center) {
    const prev = U.clamp(Game.mapZoom || 1, 1, 5);
    Game.mapZoom = U.clamp(next, 1, 5);
    if (center) {
      const world = C.WORLD;
      const cx = (world.minX + world.maxX) * 0.5;
      const cz = (world.minZ + world.maxZ) * 0.5;
      Game.mapPanX = (Game.mapPanX || 0) + (center.x - (cx + (Game.mapPanX || 0))) * (1 - prev / Game.mapZoom);
      Game.mapPanZ = (Game.mapPanZ || 0) + (center.z - (cz + (Game.mapPanZ || 0))) * (1 - prev / Game.mapZoom);
    }
    clampMapPan();
    if (Game.mapOpen) Game.mapDirty = true;
  }

  function toggleFullMap(force) {
    if (!Game.started) return;
    const show = force == null ? !Game.mapOpen : !!force;
    if (show && CC.WeaponWheel && CC.WeaponWheel.forceClose) CC.WeaponWheel.forceClose();
    if (show && CC.WeaponSystem && CC.WeaponSystem.endAim) CC.WeaponSystem.endAim();
    Game.mapOpen = show;
    Game.keys = {};
    if (show) {
      Game.mapDirty = true;
      Game.mapDrawTimer = 0;
      Game.mapRenderTimer = 0;
    }
    const overlay = $('mapOverlay');
    if (overlay) overlay.classList.toggle('hidden', !show);
    if (show) {
      // Update the footer hint before measuring the canvas so the map stage
      // settles at its final height on the very first draw.
      const hint = $('mapHint');
      if (hint) hint.textContent = 'D-pad / left stick pan · RT / LT or R-stick up/down zoom · R-stick left/right choose button · A/Enter activate · B/Back close · Start go on foot';
      setMapCursor((Game.waypoint || mapCursor()).x, (Game.waypoint || mapCursor()).z);
      clampMapPan();
      updateMapFocus();
      drawFullMap(Game.vehicles[Game.activeKey]);
    } else if (Game.waypoint) {
      rebuildRoute();
      toast('Route active — follow the blue line on the minimap', 2.6);
    }
  }

  function setWaypoint(x, z, opts) {
    opts = opts || {};
    if (opts.mode) Game.waypointMode = opts.mode;
    Game.waypoint = { x: U.clamp(x, C.WORLD.minX, C.WORLD.maxX),
      z: U.clamp(z, C.WORLD.minZ, C.WORLD.maxZ) };
    setMapCursor(Game.waypoint.x, Game.waypoint.z);
    rebuildRoute();
    if (!opts.keepMapOpen) toggleFullMap(false);
    if (opts.keepMapOpen && Game.mapOpen) drawFullMap(Game.vehicles[Game.activeKey]);
  }

  // Teleport pedestrian to a waypoint/crosshair target.
  function spawnAtWaypoint(target) {
    if (!Game.started) return false;
    const wp = target || Game.waypoint || (Game.mapOpen ? mapCursor() : null);
    if (!wp) {
      toast('No waypoint — press M and click the map first', 2.4);
      return false;
    }
    const old = Game.vehicles[Game.activeKey];
    const heading = old && old.heading != null ? old.heading : 0;
    const dest = { x: U.clamp(wp.x, C.WORLD.minX, C.WORLD.maxX), z: U.clamp(wp.z, C.WORLD.minZ, C.WORLD.maxZ) };
    if (!selectVehicle('pedestrian', { x: dest.x, z: dest.z, h: heading, s: 0 })) return false;
    // Teleport lands on TOP of the terrain anywhere (hilltops included),
    // never buried under a mesh/hill whose analytic height differs.
    const ped = Game.vehicles.pedestrian;
    if (ped) {
      const gy = CC.heightAt(dest.x, dest.z);
      const topY = CC.meshAwareGround ? CC.meshAwareGround(dest.x, dest.z, gy) : gy;
      ped.pos.y = Math.max(gy, topY);
      if (ped.group) ped.group.position.copy(ped.pos);
    }
    if (Game.mapOpen) toggleFullMap(false);
    clearWaypoint(true);
    Game.camMode = 0;
    toast('On foot at ' + Math.round(dest.x) + ', ' + Math.round(dest.z), 2.6);
    return true;
  }

  function clearWaypoint(silent) {
    Game.waypoint = null;
    Game.route = [];
    Game.routeDistance = 0;
    updateNavInfo(Game.vehicles[Game.activeKey]);
    if (Game.mapOpen) drawFullMap(Game.vehicles[Game.activeKey]);
    if (!silent) toast('Waypoint cleared', 1.6);
  }

  function bindFullMapUI() {
    const small = $('minimap');
    if (small) small.addEventListener('click', function () { toggleFullMap(true); });
    const c = $('fullMap');
    if (c) {
      let dragging = false, moved = false, lastX = 0, lastY = 0;
      c.addEventListener('pointerdown', function (e) {
        dragging = true; moved = false; lastX = e.clientX; lastY = e.clientY;
        try { c.setPointerCapture(e.pointerId); } catch (err) {}
      });
      c.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        const dx = e.clientX - lastX, dy = e.clientY - lastY;
        if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
        lastX = e.clientX; lastY = e.clientY;
        const proj = Game.lastFullMapProjection;
        if (!proj) return;
        Game.mapPanX -= dx / proj.scaleX;
        Game.mapPanZ -= dy / proj.scaleY;
        clampMapPan();
        Game.mapDirty = true;
      });
      c.addEventListener('pointerup', function (e) {
        dragging = false;
        if (moved) return;
        const r = c.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width * c.width;
        const py = (e.clientY - r.top) / r.height * c.height;
        const proj = Game.lastFullMapProjection;
        if (!proj) return;
        const world = proj.invert(px, py);
        setMapCursor(world.x, world.z);
        Game.mapDirty = true;
      });
      c.addEventListener('wheel', function (e) {
        if (!Game.mapOpen) return;
        e.preventDefault();
        const r = c.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width * c.width;
        const py = (e.clientY - r.top) / r.height * c.height;
        const proj = Game.lastFullMapProjection;
        const world = proj ? proj.invert(px, py) : mapCursor();
        setMapZoom((Game.mapZoom || 1) * (e.deltaY < 0 ? 1.18 : 0.85), world);
      }, { passive: false });
    }
    const close = $('mapCloseBtn');
    if (close) close.addEventListener('click', function () { toggleFullMap(false); });
    const actions = mapActionButtons();
    actions.forEach(function (btn, i) {
      btn.addEventListener('click', function () { runMapAction(btn.dataset.mapAction); });
      btn.addEventListener('focus', function () { Game.mapFocus = i; updateMapFocus(); });
    });
    updateMapFocus();
    window.addEventListener('resize', function () {
      if (Game.mapOpen) Game.mapDirty = true;
    });
  }
  Game.toggleFullMap = toggleFullMap;
  Game.setWaypoint = setWaypoint;
  Game.spawnAtWaypoint = spawnAtWaypoint;
  Game.clearWaypoint = clearWaypoint;
  Game.mapHeading = mapHeading;
  Game.mapProjection = mapProjection;
  Game.drawMinimap = drawMinimap;
  Game.drawFpvHud = drawFpvHud;
  Game.updateCamera = updateCamera;
  Game.handleGamepadActions = handleGamepadActions;
  Game.readInput = readInput;
  Game.startOrSkip = startOrSkip;
  Game.finishStart = finishStart;
  Game.cleanVehicleToast = cleanVehicleToast;

  /* ---------- main loop ---------- */
  let last = performance.now();
  Game.manualFrame = false;
  let splashFramePending = false;

  // The town is already built when the splash appears. Running the full
  // simulation and WebGL render loop behind it makes slow/software GL machines
  // look hung before START is even clickable, so draw one static follow-camera
  // frame and leave the splash responsive until the player begins.
  // All main-view rendering routes through here so the PS2 pipeline can drive
  // the 480p/240p/native buffer, the atmosphere update and the dither pass.
  const lowEndRestore = [];
  function renderGameFrame(dt) {
    if (Game.lowEnd && Game._renderCull) hideFarRootsForLowEnd(lowEndRestore);
    try {
      if (CC.StaticBatcher && CC.StaticBatcher.cullInstances && Game.camera) {
        CC.StaticBatcher.cullInstances(Game.camera);
      }
      if (CC.PS2Pipeline && CC.PS2Pipeline.ready) {
        CC.PS2Pipeline.update(dt || 0, Game);
        CC.PS2Pipeline.render();
      } else {
        Game.renderer.render(Game.scene, Game.camera);
      }
    } finally {
      for (let i = 0; i < lowEndRestore.length; i++) lowEndRestore[i].visible = true;
      lowEndRestore.length = 0;
    }
  }

  let _firstRenderTimed = false;
  function renderSplashFrame() {
    if (!Game.renderer || !Game.vehicles[Game.activeKey]) return;
    const first = !_firstRenderTimed;
    if (first && CC.bootMark) CC.bootMark('first-frame:start');
    Game.updateCamera(0, Game.vehicles[Game.activeKey], {}, true);
    renderGameFrame(0.016);
    splashFramePending = false;
    if (first) {
      _firstRenderTimed = true;
      if (CC.bootMark) CC.bootMark('first-frame:end');
      if (CC.bootTimingSummary) {
        const summary = CC.bootTimingSummary();
        if (window.console && window.console.info && /[?&](profile|bootprofile)/.test(location.search)) {
          console.info('[boot] total ' + summary.total + ' ms', summary.marks);
        }
      }
    }
  }
  // Pause-menu weather/time changes must update the frozen world immediately
  // (and repaint one frame behind the pause overlay) instead of waiting for
  // the simulation to resume.
  Game.refreshWeatherPreview = function () {
    const v = Game.vehicles && Game.vehicles[Game.activeKey];
    if (!v || !v.pos) return;
    if (CC.Weather && CC.Weather.update) CC.Weather.update(0, Game.time, v);
    if (CC.LightingSystem && CC.LightingSystem.update) {
      CC.LightingSystem.update(0, Game.time, v, CC.Weather);
    }
    if (Game.refreshWorldUI) Game.refreshWorldUI();
    if (Game.paused && !Game._weatherPreviewRaf && typeof requestAnimationFrame === 'function') {
      Game._weatherPreviewRaf = requestAnimationFrame(function () {
        Game._weatherPreviewRaf = 0;
        if (Game.paused && Game.renderer && Game.camera) renderGameFrame(0);
      });
    }
  };
  Game.invalidateSplashFrame = function () { splashFramePending = true; };
  Game._firstFrameRendered = false;
  Game.renderFirstFrame = function () {
    if (Game._firstFrameRendered) return;
    if (!Game.renderer || !Game.vehicles[Game.activeKey]) return;
    Game._firstFrameRendered = true;
    renderSplashFrame();
  };

  function frame(now) {
    requestAnimationFrame(frame);
    if (Game.manualFrame) { last = now; return; }
    if (!Game.started) {
      last = now;
      // Poll the controller on the splash screen too, so A / Start can begin
      // the game just like clicking the X-Enter button or pressing Enter.
      CC.Gamepad.beginFrame();
      try {
        handleGamepadActions(CC.Gamepad.read());
      } finally {
        CC.Gamepad.endFrame();
      }
      if (splashFramePending) renderSplashFrame();
      return;
    }
    tick(now);
  }
  // Wrap each simulation/render tick in a gamepad frame snapshot so the main
  // loop, pause menu and weapon wheel all share the same latched edges.
  function tick(now) {
    if (CC.Gamepad && CC.Gamepad.beginFrame) CC.Gamepad.beginFrame();
    try {
      tickInner(now);
    } finally {
      if (CC.Gamepad && CC.Gamepad.endFrame) CC.Gamepad.endFrame();
    }
  }
  function tickInner(now) {
    const rawDt = (now - last) / 1000;
    let dt = rawDt;
    last = now;
    dt = U.clamp(dt, 0, 0.05);
    // GTA III pause menu: freeze the simulation, keep the last rendered frame,
    // and let the UI process gamepad navigation + live pane values.
    if (Game.paused) {
      if (CC.MissionMenu && CC.MissionMenu.isOpen && CC.MissionMenu.isOpen()) {
        if (CC.MissionMenu.tick) CC.MissionMenu.tick(dt);
        return;
      }
      if (CC.GTA3UI && CC.GTA3UI.pauseTick) CC.GTA3UI.pauseTick(dt);
      return;
    }
    // WASTED slow-motion: the world drags for a beat under the banner, then
    // snaps back once the effect timer runs out.
    if (Game.outcomeFx) {
      const fx = Game.outcomeFx;
      fx.time += dt;
      if (fx.kind === 'wasted' && fx.time < fx.slowEnd) dt *= 0.35;
      if (fx.time >= fx.duration) Game.outcomeFx = null;
    }
    Game.time += dt;
    // The full-screen planner freezes gameplay, so its WebGL background and
    // full-map canvas only need occasional refreshes. Input marks the map
    // dirty; these budgets cap repaints when events arrive faster than 30 Hz.
    Game.mapDrawTimer = Math.max(0, Game.mapDrawTimer - dt);
    Game.mapRenderTimer = Math.max(0, Game.mapRenderTimer - dt);
    const renderWorld = !Game.mapOpen || Game.mapRenderTimer <= 0;
    if (renderWorld) Game.mapRenderTimer = Game.mapOpen ? 1 / 15 : 0;

    // Keep the frame rate smooth on slower GPUs by trading a little resolution
    // for time. The shift is gradual and hysteretic so it never oscillates.
    // Extreme frames must count too; the old <0.25s guard meant a 5-second
    // stall could never trigger the safety valve.
    if (!Game.mapOpen && rawDt > 0 && rawDt < 10) {
      Game.frameAvg = Game.frameAvg ? Game.frameAvg * 0.9 + rawDt * 0.1 : rawDt;
      const stepDt = Math.min(rawDt, 2);
      Game.resCooldown = (Game.resCooldown || 0) - stepDt;
      Game.resChangeTimer = Math.max(0, (Game.resChangeTimer || 0) - stepDt);
      Game.qualityTimer = (Game.qualityTimer || 0) - stepDt;
      if (Game.resCooldown <= 0) {
        Game.resCooldown = 1.5;
        // The PS2 pipeline locks pixelRatio at 1 and owns the internal buffer
        // size (F2: 480p / 240p / native), so adaptive ratio scaling stands down.
        if (Game.renderer && !(CC.PS2Pipeline && CC.PS2Pipeline.ready)) {
          const ratio = Game.renderer.getPixelRatio();
          let next = ratio;
          if (Game.frameAvg > 0.024 && ratio > 0.6) next = Math.max(0.6, ratio - 0.15);
          else if (Game.frameAvg < 0.0135 && ratio < Game.basePixelRatio) {
            next = Math.min(Game.basePixelRatio, ratio + 0.05);
          }
          // setPixelRatio already resizes the drawing buffer in Three r160.
          // Calling setSize again forces a second GPU allocation in the same
          // frame, which is a reliable source of short lockups. So does
          // oscillating the ratio: gate real changes behind a 5 s timer so
          // borderline frame rates settle instead of reallocating every
          // couple of seconds (a visible periodic hitch).
          if (next !== ratio && Game.resChangeTimer <= 0) {
            Game.renderer.setPixelRatio(next);
            Game.resChangeTimer = 5;
          }
        }
      }
      if (Game.qualityTimer <= 0) {
        Game.qualityTimer = 4;
        let q = Game.detailQuality || 1;
        if (Game.frameAvg > 0.045 && q > 0.5) q = q === 1 ? 0.75 : 0.5;
        else if (Game.frameAvg < 0.02 && q < 1) q = q === 0.5 ? 0.75 : 1;
        Game.detailQuality = q;
        CC.perfQuality = q;
      }
    }
    if (renderWorld && CC.Drawbridges) CC.Drawbridges.update(dt, Game.time);

    const v = Game.vehicles[Game.activeKey];
    const pad = CC.Gamepad.read();
    handleGamepadActions(pad);
    // Aircraft get the dedicated analog flight axes from readInput; the right
    // stick no longer drives camera free-look while flying.
    // Route through Game.readInput so scripted camera/trailer modes can supply
    // deterministic analog input without patching the game loop itself.
    const input = Game.readInput(pad, v);
    // Mission planner overrides the already-read analog axes in place. Keep
    // this immediately after Game.readInput(): scripted camera/trailer modes
    // patch that function and must still see the raw player input first.
    if (CC.MissionPlanner && CC.MissionPlanner.applyInput) {
      CC.MissionPlanner.applyInput(input, v, dt);
    }
    if (CC.MissionManager && CC.MissionManager.applyInput) {
      CC.MissionManager.applyInput(input, v, dt);
    }
    if (CC.WeaponSystem && CC.WeaponSystem.applyInput) {
      CC.WeaponSystem.applyInput(input, v, dt);
    }
    // In-engine cutscenes take over the actor and camera: zero player input
    // while the director stages the shot.
    if (CC.CutsceneManager && CC.CutsceneManager.isPlaying && CC.CutsceneManager.isPlaying()) {
      input.throttle = 0; input.steer = 0; input.boost = false; input.handbrake = true;
      input.dive = false; input.yaw = 0; input.lift = 0; input.pitch = 0; input.roll = 0;
      Game.keys = {};
    }
    // During a struggle the movement keys are used to fight the officer, not
    // to walk away; the raw keys/pad axes are read by NPCSystem separately.
    if (CC.NPCSystem && CC.NPCSystem.arrest && CC.NPCSystem.arrest.active && v.isPedestrian) {
      input.throttle = 0;
      input.steer = 0;
      input.boost = false;
      input.handbrake = false;
      input.dive = false;
    }
    if (Game.privateMoment || (CC.InteriorSystem && CC.InteriorSystem.current)) {
      input.throttle = 0;
      input.steer = 0;
      input.handbrake = true;
    }
    if (CC.NPCSystem && CC.NPCSystem.hookerLocksInput && CC.NPCSystem.hookerLocksInput()) {
      input.throttle = 0;
      input.steer = 0;
      input.boost = false;
      input.handbrake = true;
      input.dive = false;
      input.jump = false;
    }
    if (Game.ride && v.isPedestrian) {
      input.throttle = 0; input.steer = 0;
      input.boost = false; input.handbrake = false; input.dive = false;
    }
    if (Game.entryAnim) {
      input.throttle = 0; input.steer = 0; input.yaw = 0; input.pitch = 0; input.roll = 0;
      input.lift = 0; input.boost = false; input.handbrake = false;
      input.jump = false; input.dive = false; input.climb = false; input.descend = false;
    }
    let surface = 'paved';
    if (Game.mapOpen) {
      // The full-screen planner pauses the simulation so choosing a waypoint
      // does not let traffic, police or the player drift away from the map.
      input.throttle = 0; input.steer = 0; input.handbrake = true; input.boost = false;
      Audio.update(0, 0, false, surface);
    } else {
      const missileDriving = !!(CC.MissileComplex && CC.MissileComplex.isDriving && CC.MissileComplex.isDriving());
      if (Game.entryAnim) {
        updateVehicleEntry(dt);
        surface = 'paved';
      } else if (missileDriving) {
        surface = 'paved';
        CC.MissileComplex.updateDriving(dt, input, Game, Game.time);
      } else {
        surface = v.update(dt, input, CC.World, Game.time);
      }
      if (CC.AmusementParkPSX && CC.AmusementParkPSX.update) CC.AmusementParkPSX.update(dt, Game.time, v);
      if (Game.ride && v.isPedestrian) updateAmusementRide(dt, v);
      if (CC.Details && CC.Details.marinaDock && CC.Details.marinaDock.userData &&
          CC.Details.marinaDock.userData.update) {
        CC.Details.marinaDock.userData.update(Game.time, dt);
      }
      if (CC.Details && CC.Details.mcdonaldFarmSign &&
          CC.Details.mcdonaldFarmSign.update) {
        CC.Details.mcdonaldFarmSign.update(dt, Game.time);
      }
      if (CC.Details && CC.Details.marinaFuelSystem) {
        CC.Details.marinaFuelSystem.update(dt, v, {
          keys: Game.keys, holdE: !!(Game.keys && Game.keys.e)
        });
      }
      CC.World.update(dt, Game.time);
      if (CC.MissileComplex && CC.MissileComplex.update) CC.MissileComplex.update(dt, Game.time, Game);
      if (CC.GoldenDragonGarden && CC.GoldenDragonGarden.update) CC.GoldenDragonGarden.update(dt, v.pos);
      if (CC.updateMapEditAnimations) CC.updateMapEditAnimations(dt);
      CC.NPCSystem.update(dt, v, CC.World, Audio);
      if (CC.CartelWhiteHouse && CC.CartelWhiteHouse.update) CC.CartelWhiteHouse.update(dt, v);
      if (CC.ModelAdapter && CC.ModelAdapter.update) CC.ModelAdapter.update(dt);
      if (CC.NpcCasting && CC.NpcCasting.update) CC.NpcCasting.update(dt);
      if (CC.AnimalSystem) CC.AnimalSystem.update(dt, v.pos);
      if (CC.NPCSystem.resolveDynamicWalkers) CC.NPCSystem.resolveDynamicWalkers(v);
      if (CC.FishSystem) CC.FishSystem.update(dt, v.pos, CC.NPCSystem);
      if (CC.UFOSystem) CC.UFOSystem.update(dt, Game.time);
      if (CC.TeenGangSystem) CC.TeenGangSystem.update(dt, v);
      if (v.isFpv && Game.activeKey === v.key) {
        if (v.landAtHome(CC.World)) Audio.chime(true);
        updateFpvCombat(v, CC.World);
      }
      CC.EnvironmentManager.update(dt, Game.time, v);
      if (CC.NortheastExpansion) CC.NortheastExpansion.update(dt, Game.time, v);
      CC.InteriorSystem.update(dt, Game.time);
      CC.CrimeSystem.update(dt);
      if (CC.DeliverySystem) CC.DeliverySystem.update(dt, v);
      updatePrivateMoment(dt, v);
      if (!(CC.MissileComplex && CC.MissileComplex.isDriving && CC.MissileComplex.isDriving())) {
        updateCamera(dt, v, (Game.hudDockFocus || isPanelOpen('settings') || isPanelOpen('vehiclePanel')) ? null : pad);
      }
      if (CC.WeaponSystem && CC.WeaponSystem.update) CC.WeaponSystem.update(dt, pad);
      if (CC.RocketTelSite && CC.RocketTelSite.update) CC.RocketTelSite.update(dt, v);
      if (CC.MissionManager && CC.MissionManager.update) CC.MissionManager.update(dt, v);
      if (CC.CutsceneManager && CC.CutsceneManager.update) CC.CutsceneManager.update(dt, v);
      updateChallenges(dt, v);
      Audio.update(v.speed, input.throttle, input.boost, surface);
      // Pedestrian mode is intentionally silent.
      if (Game.waypoint) {
        Game.routeTimer -= dt;
        if (Game.routeTimer <= 0 || Game.route.length < 2) rebuildRoute();
      }
    }

    // Drifting clouds, rain and the moving sun/moon all follow the player.
    // While the map is open the scene is frozen, so update it only when the
    // throttled WebGL refresh actually renders a frame.
    if (renderWorld) {
      if (CC.StormSystem && CC.StormSystem.ready) CC.StormSystem.update(dt, Game.time, v, Game.camera);
      CC.Weather.update(dt, Game.time, v);
      CC.LightingSystem.update(dt, Game.time, v, CC.Weather);
      if (CC.BoardwalkStores && CC.BoardwalkStores.update) {
        CC.BoardwalkStores.update(dt, CC.Weather && CC.Weather.night > 0.45);
      }
      if (CC.PSXDetailPass && CC.PSXDetailPass.update) CC.PSXDetailPass.update(dt, Game.time, CC.Weather);
      if (Game.shellBeachBillboards && Game.shellBeachBillboards.update) {
        Game.shellBeachBillboards.update(CC.Weather.timeOfDay);
      }
      if (Game.lukoilBillboard && Game.lukoilBillboard.setNightMode) {
        Game.lukoilBillboard.setNightMode(CC.Weather.night > 0.45);
      }
      if (CC.LighthouseComplex) {
        CC.LighthouseComplex.setNightMode(CC.Weather.night > 0.45, true);
        CC.LighthouseComplex.update(dt);
      }
      const q = Game.detailQuality || 1;
      // Aircraft see further: widen the ground-scenery culling ring with
      // altitude so the mainland and town resolve from the air. Mission FPV
      // drones also carry the culling center out to their own position.
      const airK = CC.airViewFactor ? CC.airViewFactor(v) : 0;
      let viewPos = v.pos;
      if (CC.MissionManager && CC.MissionManager.isFpvControlActive && CC.MissionManager.isFpvControlActive() &&
          CC.MissionManager.getViewPosition) {
        const fpvPos = CC.MissionManager.getViewPosition(v);
        if (fpvPos) viewPos = fpvPos;
      }
      // Cutscenes can stage the camera anywhere on the map while the player
      // actor stays at its saved position. Cull static batches around the
      // active cutscene camera so docks, buildings and props in frame stay
      // visible instead of disappearing into the ocean.
      const cutsceneView = !!(CC.CutsceneManager && CC.CutsceneManager.isPlaying &&
        CC.CutsceneManager.isPlaying() && Game.camera && Game.camera.position);
      const cullPos = cutsceneView ? Game.camera.position : viewPos;
      const cullDt = cutsceneView ? 1 : dt;
      if (CC.StaticBatcher && CC.StaticBatcher.update) {
        if (!Game.lowEnd || cutsceneView) {
          const staticRadius = (q >= 1 ? 560 : q >= 0.75 ? 400 : 280) + Math.round(airK * 520) +
            (cutsceneView ? 260 : 0);
          CC.StaticBatcher.update(cullPos, cullDt, staticRadius);
        }
      }
      if (CC.AssetLoader && CC.AssetLoader.updateBatches) {
        if (!Game.lowEnd || cutsceneView) {
          const assetRadius = (q >= 1 ? 520 : q >= 0.75 ? 380 : 260) + Math.round(airK * 480) +
            (cutsceneView ? 220 : 0);
          CC.AssetLoader.updateBatches(cullPos, cullDt, assetRadius);
        }
      }

    }

    // The HUD canvases redraw the whole map and the DOM hints scan every NPC
    // array. 10 Hz / 5 Hz reduces DOM/canvas churn while staying responsive.
    Game.hudCanvasTimer -= dt;
    const refreshCanvas = Game.hudCanvasTimer <= 0;
    if (refreshCanvas) Game.hudCanvasTimer = Game.lowEnd ? 0.25 : 0.1;
    Game.hudTextTimer -= dt;
    const refreshText = Game.hudTextTimer <= 0;
    if (refreshText) Game.hudTextTimer = Game.lowEnd ? 0.5 : 0.2;

    Game.hitMessageCooldown = Math.max(0, Game.hitMessageCooldown - dt);

    // CSS hides the normal HUD while the goggles or full map are on, so skip
    // its DOM and NPC scans entirely; only the relevant overlay updates below.
    const hudActive = !Game.fpvActive && !Game.mapOpen;
    if (refreshText && hudActive) {
      updateWorldUI();
      updateWantedHud();
      const actionEl = $('actionHint');
      if (actionEl) {
        let action = '';
        if (CC.CartelWhiteHouse && CC.CartelWhiteHouse.currentHint && !CC.Game.mapOpen) {
          action = CC.CartelWhiteHouse.currentHint(v.pos) || '';
        }
        if (!action && v.isPedestrian && CC.BoardwalkStores &&
            CC.BoardwalkStores.getInteractionPrompt) {
          const storePrompt = CC.BoardwalkStores.getInteractionPrompt(v.pos);
          if (storePrompt) action = storePrompt;
        }
        if (!action && CC.InteriorSystem && CC.InteriorSystem.current) {
          action = CC.InteriorSystem.currentHint(v.pos);
        } else if (!action && Game.safeHouse) action = 'E / R3 &nbsp;•&nbsp; LEAVE SAFE HOUSE';
        else if (!action && CC.DeliverySystem && CC.DeliverySystem.active) {
          action = CC.DeliverySystem.currentHint(v.pos, v);
        } else if (!action && v.isPedestrian) {
          const car = CC.NPCSystem && CC.NPCSystem.nearestStealableCar &&
            CC.NPCSystem.nearestStealableCar(v.pos);
          const safe = nearestSafeHouse(v.pos);
          const door = CC.InteriorSystem && CC.InteriorSystem.nearestDoor(v.pos);
          const crime = CC.CrimeSystem && CC.CrimeSystem.currentHint(v.pos);
          const rideHint = currentRideHint(v.pos);
          if (rideHint) action = rideHint;
          else if (door) action = CC.InteriorSystem.currentHint(v.pos);
          else if (crime) action = crime;
          else if (safe) action = 'E / R3 &nbsp;•&nbsp; ENTER SAFE HOUSE';
          else if (car && car.type === 'aircraft') {
            action = 'E / R3 &nbsp;•&nbsp; ' + (car.key === 'fpv' ? 'LAUNCH ' : 'FLY ') +
              String(car.label || 'AIRCRAFT').toUpperCase();
          } else if (car) action = 'E / R3 &nbsp;•&nbsp; STEAL ' + car.label.toUpperCase();
          else if (Game.lastVehicle && Game.vehicles[Game.lastVehicle]) {
            action = 'E / R3 &nbsp;•&nbsp; ENTER ' + Game.vehicles[Game.lastVehicle].spec.label.toUpperCase();
          }
        } else if (!action && CC.NPCSystem && CC.NPCSystem.hookerHint) {
          const hookerAction = CC.NPCSystem.hookerHint(v);
          if (hookerAction) action = hookerAction;
        }
        if (!action && CC.DeliverySystem && CC.DeliverySystem.currentHint) {
          action = CC.DeliverySystem.currentHint(v.pos, v);
        }
        if (CC.MissionManager && CC.MissionManager.currentHint) {
          const missionHint = CC.MissionManager.currentHint(v);
          if (missionHint) action = missionHint;
        }
        if (!action && CC.RocketTelSite && CC.RocketTelSite.currentHint) {
          action = CC.RocketTelSite.currentHint(v);
        }
        // The sharp-cornered top-left help box is always populated: contextual
        // actions first, otherwise a quiet GTA III key reference.
        const idleHint = !action;
        if (!action) action = 'ESC &nbsp;•&nbsp; PAUSE &nbsp;·&nbsp; M &nbsp;•&nbsp; MISSIONS &nbsp;·&nbsp; H &nbsp;•&nbsp; CONTROLS';
        if (actionEl.innerHTML !== action) actionEl.innerHTML = action;
        actionEl.classList.toggle('idle', idleHint);
        actionEl.classList.add('show');
      }
    } // refreshText

    if (refreshCanvas && hudActive) {
      if (!Game.gta3Hud) drawGauge(v);
      drawMinimap(v);
    }
    if (refreshCanvas && v.isFpv && Game.fpvActive && !Game.mapOpen) {
      drawFpvHud(v);
      Game.lastFpvHudDraw = Game.time;
    }
    if (Game.mapOpen && Game.mapDirty && Game.mapDrawTimer <= 0) drawFullMap(v);
    if (refreshText && !Game.fpvActive) {
      $('surface').textContent = Game.mapOpen ? 'Paused' :
        surface.charAt(0).toUpperCase() + surface.slice(1);
      $('camMode').textContent = Game.camModes[Game.camMode];
      const padEl = $('padStatus');
      if (padEl) {
        const on = CC.Gamepad.connected;
        padEl.classList.toggle('on', on);
        const label = String(CC.Gamepad.name || '').split('(')[0].trim().slice(0, 24);
        const txt = on ? 'GAMEPAD: ' + (label || 'Connected') : 'GAMEPAD: not detected';
        if (padEl.textContent !== txt) padEl.textContent = txt;
      }
    } // refreshText

    if (Game.toastTimer > 0) {
      Game.toastTimer -= dt;
      if (Game.toastTimer <= 0) {
        const toastEl = $('toast');
        if (toastEl) toastEl.classList.remove('show');
      }
    }
    if (Game.bigMessageTimer > 0) {
      Game.bigMessageTimer -= dt;
      if (Game.bigMessageTimer <= 0) {
        const bigEl = $('bigMessage');
        if (bigEl) bigEl.className = 'bigMessage';
        if (CC.GTA3UI && CC.GTA3UI.clearVignette) CC.GTA3UI.clearVignette();
      }
    }
    if (Game.fpvMessageTimer > 0) {
      Game.fpvMessageTimer -= dt;
      if (Game.fpvMessageTimer <= 0) {
        const fpvMsg = $('fpvMessage');
        if (fpvMsg) fpvMsg.classList.remove('show');
      }
    }
    // GTA III HUD runtime: 2-decimal coordinates, mode-aware telemetry,
    // PULL UP warning, vehicle/zone popups, health & armor. Every frame.
    if (CC.GTA3UI && CC.GTA3UI.update) CC.GTA3UI.update(dt, Game.time, v, hudActive);
    if (renderWorld) renderGameFrame(dt);
  }

  // Deterministic stepping hook used by the trailer harness. While manualFrame
  // is set, the normal requestAnimationFrame loop skips simulation and render,
  // so a capture can advance both at a fixed rate regardless of browser
  // throttling.
  Game.stepFrame = function (dt) {
    if (!Game.manualFrame) return false;
    const seconds = Number(dt);
    if (!Number.isFinite(seconds) || seconds <= 0) return false;
    tick(last + seconds * 1000);
    return true;
  };

  /* ---------- boot ---------- */
  // Kick off the silent intro before DOMContentLoaded/map/scene work.
  applySplashMedia();
  window.addEventListener('DOMContentLoaded', async function () {
    const stage = function (name) {
      CC.bootStage = name;
      document.documentElement.setAttribute('data-boot-stage', name);
      if (CC.bootMark) CC.bootMark('boot:' + name);
      const status = $('splashStatusText');
      const splash = $('splash');
      if (status && !Game.started && !(splash && splash.classList.contains('townReady'))) status.textContent = 'loading';
    };
    const fail = function (err) {
      console.error('[Coastal Cruise] Startup failed at ' + (CC.bootStage || 'boot') + ':', err);
      document.documentElement.setAttribute('data-boot-error', String((err && err.stack) || err));
      const loading = $('loading');
      if (loading) loading.classList.add('hidden');
      setSplashReady(false);
      const spinner = $('splashSpinner');
      if (spinner) { spinner.hidden = true; spinner.classList.add('hidden'); spinner.style.display = 'none'; }
      const status = $('splashStatusText');
      if (status) status.textContent = 'Startup failed: ' + ((err && err.message) || err);
    };
    window.addEventListener('error', function (e) {
      if (!CC.Game || !CC.Game.started) fail(e.error || e.message || e);
    });
    window.addEventListener('unhandledrejection', function (e) {
      if (!CC.Game || !CC.Game.started) fail(e.reason || e);
    });
    try {
      setLoadingProgress(2, 'loading input 2%');
      stage('input');
      bindInput();
      CC.Gamepad.init();
      setLoadingProgress(5, 'loading map 5%');
      stage('map');
      if (CC.bootMark) CC.bootMark('map:load:start');
      let usingImage = await CC.ImageMap.load(CC.imageMapDef.src);
      if (CC.bootMark) CC.bootMark('map:load:end');
      setLoadingProgress(11, 'preparing map 11%');
      if (usingImage) {
        if (CC.bootMark) CC.bootMark('map:apply:start');
        usingImage = CC.ImageMap.apply();
        if (CC.bootMark) CC.bootMark('map:apply:end');
      }
      const loading = $('loading');
      if (loading) loading.classList.add('hidden');
      setLoadingProgress(14, 'building world 14%');
      stage('scene');
      if (CC.bootMark) CC.bootMark('initScene:call');
      await initScene();
      if (CC.bootMark) CC.bootMark('initScene:returned');
      stage('hud');
      updateVehicleHud();
      let bootMessage;
      if (usingImage) {
        bootMessage = 'Town map loaded — drive the streets, or press E to explore on foot';
      } else if (location.protocol === 'file:') {
        bootMessage = 'Offline map unavailable — run python3 -m http.server 8080';
      } else {
        bootMessage = 'Welcome to Coastal Cruise — press 6 to explore on foot, H for controls';
      }
      Game.bootMessage = bootMessage;

      // Draw the first rendered frame while the loading overlay is still
      // visible (this is where WebGL uniform/buffer initialization happens),
      // so the start button never appears before a frame is actually ready.
      setLoadingProgress(97, 'preparing first frame 97%');
      if (CC.yieldToBrowser) await CC.yieldToBrowser();
      Game.renderFirstFrame();
      // Wait for the browser to actually present that first WebGL frame
      // (software GL can still finish compositing after render() returns)
      // before revealing the start button / marking the game ready.
      if (typeof requestAnimationFrame === 'function') {
        await new Promise(function (resolve) {
          requestAnimationFrame(function () {
            requestAnimationFrame(function () { resolve(); });
          });
        });
      }
      setLoadingProgress(100, 'ready');
      splashFramePending = false;

      // Check for autostart from cutscene - show loading spinner, then start
      var urlParams = new URLSearchParams(window.location.search);
      if (urlParams.has('autostart')) {
        stage('autostart');
        requestAnimationFrame(frame);
        // Show loading spinner (skip X-Enter when coming from cutscene)
        const splash = $('splash');
        const startArea = $('splashStartArea');
        const startBtn = $('startBtn');
        const splashStatus = $('splashStatus');
        // Hide X-Enter button and area
        if (startArea) {
          startArea.hidden = true;
        }
        if (startBtn) {
          startBtn.hidden = true;
        }
        // Show loading spinner by adding splashLoading class and removing hidden
        if (splash) {
          splash.classList.add('splashLoading');
        }
        if (splashStatus) {
          splashStatus.classList.remove('hidden');
          // Clear inline style if set
          splashStatus.style.display = '';
        }
        // Brief delay before starting
        setTimeout(function() {
          startIntroMusic();
          finishStart();
          // The autostart flow skips the X-Enter beat, so declare ready here
          // too — tools and the cutscene handoff wait on bootStage === 'ready'.
          setLoadingProgress(100, 'ready');
          stage('ready');
        }, 500);
      } else {
        // Normal flow: set splash ready and show X-Enter
        // Mark video as ended so the start button can show (no loading video available)
        if (!splashVideoEnded) {
          markSplashVideoEnded();
        }
        setSplashReady(true);
        updateSplashFocus();
        // Let the browser paint the splash->ready transition (including the
        // backdrop filter over the WebGL frame) before declaring ready, so
        // the start button never appears before the page is responsive.
        if (typeof requestAnimationFrame === 'function') {
          await new Promise(function (resolve) {
            requestAnimationFrame(function () {
              requestAnimationFrame(function () { resolve(); });
            });
          });
        }
        setLoadingProgress(100, 'ready');
        stage('ready');
        if (CC.bootTimingSummary) CC.bootTimingSummary();
        splashFramePending = false;
        requestAnimationFrame(frame);
      }
    } catch (err) {
      fail(err);
    }
    // Signal that the game is loaded and ready
    const evt = new CustomEvent('gameLoaded');
    window.dispatchEvent(evt);
  });
})();
