/* PolizeiAudio.js
 * Zero-dependency Web Audio synthesizers for the Polizei helicopter and
 * harbor patrol boat. All channels run through a shared lo-fi PS1 master bus
 * (soft saturation + ~7.5 kHz low-pass) with distance attenuation.
 */
function makeSaturationCurve(amount) {
  const n = 1024;
  const curve = new Float32Array(n);
  const k = amount || 1.4;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * k) / Math.tanh(k);
  }
  return curve;
}

let sharedBus = null;

function ensureSharedBus() {
  const win = typeof window !== 'undefined' ? window : globalThis;
  const AC = win && (win.AudioContext || win.webkitAudioContext);
  if (!AC) return null;
  if (sharedBus) {
    if (sharedBus.ctx.state === 'suspended' && sharedBus.ctx.resume) {
      try { sharedBus.ctx.resume().catch(function () {}); } catch (e) {}
    }
    return sharedBus;
  }
  let ctx;
  let reused = false;
  try {
    if (win.CC && win.CC.Audio && win.CC.Audio.ctx) {
      ctx = win.CC.Audio.ctx;
      reused = true;
    }
  } catch (e) {}
  if (!ctx) ctx = new AC();
  const input = ctx.createGain();
  input.gain.value = 0.72;
  const sat = ctx.createWaveShaper();
  try {
    sat.curve = makeSaturationCurve(1.6);
    sat.oversample = '1x';
  } catch (e) {}
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 7500;
  let destination = ctx.destination;
  try {
    if (win.CC && win.CC.Audio && win.CC.Audio.sfxGain) destination = win.CC.Audio.sfxGain;
  } catch (e) {}
  input.connect(sat);
  sat.connect(lowpass);
  lowpass.connect(destination);

  // Shared 2-second pink/brown-ish noise buffer used by all controls.
  const len = Math.max(1024, Math.floor(ctx.sampleRate * 2));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.0990460;
    b1 = 0.96300 * b1 + white * 0.2965164;
    b2 = 0.57000 * b2 + white * 1.0526913;
    const pink = (b0 + b1 + b2 + white * 0.1848) * 0.19;
    last = last * 0.72 + pink * 0.28;
    data[i] = Math.max(-1, Math.min(1, last * 1.7));
  }
  sharedBus = {
    ctx: ctx, input: input, sat: sat, lowpass: lowpass,
    noiseBuffer: buf, reused: reused
  };
  return sharedBus;
}

function createTatutata(ctx, destination) {
  const osc = ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.value = 440;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 1050;
  band.Q.value = 0.72;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  osc.connect(band);
  band.connect(gain);
  gain.connect(destination);
  try { osc.start(); } catch (e) {}
  const state = {
    enabled: false,
    phase: 0,
    level: 0.075,
    dispose: function () {
      try { osc.stop(); } catch (e) {}
      try { osc.disconnect(); band.disconnect(); gain.disconnect(); } catch (e) {}
    },
    update: function (dt, doppler) {
      const now = ctx.currentTime;
      if (!state.enabled) {
        gain.gain.setTargetAtTime(0, now, 0.035);
        return;
      }
      state.phase = (state.phase + Math.max(0, dt || 0) * 1.95) % 2;
      const hi = state.phase >= 1;
      const base = hi ? 587.33 : 440;
      osc.frequency.setTargetAtTime(base * (doppler || 1), now, 0.025);
      gain.gain.setTargetAtTime(state.level, now, 0.025);
    }
  };
  return state;
}

export class PolizeiHelicopterAudio {
  constructor(options) {
    this.options = options || {};
    this.rpm = 0;
    this.phase = 0;
    this.sirenEnabled = false;
    this.spatial = 1;
    this.doppler = 1;
    this.listenerPos = null;
    this.lastDistance = null;
    this.lastSpatialTime = 0;
    this.disposed = false;
    this.nodes = null;
  }

  _ensure() {
    if (this.disposed) return false;
    if (this.nodes) return true;
    const bus = ensureSharedBus();
    if (!bus) return false;
    const ctx = bus.ctx;
    const spatialGain = ctx.createGain();
    spatialGain.gain.value = this.spatial;
    spatialGain.connect(bus.input);

    // Main rotor: looping filtered pink/brown noise + ~45 Hz sub punch.
    const rotorSrc = ctx.createBufferSource();
    rotorSrc.buffer = bus.noiseBuffer;
    rotorSrc.loop = true;
    const rotorFilter = ctx.createBiquadFilter();
    rotorFilter.type = 'lowpass';
    rotorFilter.frequency.value = 180;
    rotorFilter.Q.value = 0.75;
    const rotorGain = ctx.createGain();
    rotorGain.gain.value = 0;
    rotorSrc.connect(rotorFilter);
    rotorFilter.connect(rotorGain);
    rotorGain.connect(spatialGain);

    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.value = 45;
    const subGain = ctx.createGain();
    subGain.gain.value = 0;
    sub.connect(subGain);
    subGain.connect(spatialGain);

    // High turbine whine + tail-rotor buzz.
    const whine = ctx.createOscillator();
    whine.type = 'triangle';
    whine.frequency.value = 620;
    const whineGain = ctx.createGain();
    whineGain.gain.value = 0;
    whine.connect(whineGain);
    whineGain.connect(spatialGain);

    const tail = ctx.createOscillator();
    tail.type = 'sawtooth';
    tail.frequency.value = 48;
    const tailFilter = ctx.createBiquadFilter();
    tailFilter.type = 'lowpass';
    tailFilter.frequency.value = 260;
    const tailGain = ctx.createGain();
    tailGain.gain.value = 0;
    tail.connect(tailFilter);
    tailFilter.connect(tailGain);
    tailGain.connect(spatialGain);

    try { rotorSrc.start(); } catch (e) {}
    try { sub.start(); } catch (e) {}
    try { whine.start(); } catch (e) {}
    try { tail.start(); } catch (e) {}

    const siren = createTatutata(ctx, spatialGain);
    siren.enabled = this.sirenEnabled;

    this.nodes = {
      ctx: ctx, bus: bus, spatialGain: spatialGain,
      rotorSrc: rotorSrc, rotorFilter: rotorFilter, rotorGain: rotorGain,
      sub: sub, subGain: subGain, whine: whine, whineGain: whineGain,
      tail: tail, tailFilter: tailFilter, tailGain: tailGain, siren: siren
    };
    this.spatialGain = spatialGain;
    return true;
  }

  setRotorRPM(normalizedRpm) {
    this.rpm = Math.max(0, Math.min(1, Number(normalizedRpm) || 0));
    if (this.disposed) return;
    if (!this.nodes) this._ensure();
  }

  setSirenEnabled(enabled) {
    this.sirenEnabled = !!enabled;
    if (this.disposed) return;
    if (!this._ensure()) return;
    this.nodes.siren.enabled = this.sirenEnabled;
  }

  updateSpatial(listenerPos, sourcePos, maxDistance) {
    if (this.disposed) return;
    if (!this._ensure()) return;
    const maxD = Number(maxDistance) > 0 ? Number(maxDistance) : 140;
    if (listenerPos && sourcePos &&
        isFinite(listenerPos.x) && isFinite(sourcePos.x)) {
      this.listenerPos = {
        x: listenerPos.x, y: listenerPos.y || 0, z: listenerPos.z
      };
      const dx = sourcePos.x - listenerPos.x;
      const dy = (sourcePos.y || 0) - (listenerPos.y || 0);
      const dz = sourcePos.z - listenerPos.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const now = this.nodes.ctx.currentTime;
      const dtS = Math.max(0.016, now - (this.lastSpatialTime || now));
      if (this.lastDistance != null) {
        const radial = (this.lastDistance - dist) / dtS;
        const dop = 1 + Math.max(-0.22, Math.min(0.22, radial / 343));
        this.doppler = this.doppler * 0.7 + dop * 0.3;
      }
      this.lastDistance = dist;
      this.lastSpatialTime = now;
      const falloff = Math.max(0, Math.min(1, 1 - dist / maxD));
      this.spatial = falloff * falloff * 1.05;
    } else {
      this.spatial = 1;
    }
    const now = this.nodes.ctx.currentTime;
    this.nodes.spatialGain.gain.setTargetAtTime(this.spatial, now, 0.06);
  }

  update(dt) {
    if (this.disposed) return;
    if (!this._ensure()) return;
    const n = this.nodes, ctx = n.ctx, now = ctx.currentTime;
    const step = Math.max(0, Math.min(0.1, Number(dt) || 0));
    const bladeHz = 8 + this.rpm * 8;
    this.phase = (this.phase + step * bladeHz) % 1;
    // Asymmetric pulse envelope: sharp blade-pass chop, softer recovery.
    const raw = 0.5 + 0.5 * Math.sin(this.phase * Math.PI * 2);
    const pulse = raw * raw * raw;
    const rpm = this.rpm;
    n.rotorGain.gain.setTargetAtTime((0.03 + rpm * 0.21) * (0.22 + 0.78 * pulse), now, 0.015);
    n.rotorFilter.frequency.setTargetAtTime(95 + rpm * 65 + pulse * 105, now, 0.015);
    n.sub.frequency.setTargetAtTime(41 + rpm * 8, now, 0.05);
    n.subGain.gain.setTargetAtTime((0.025 + rpm * 0.095) * (0.35 + 0.65 * pulse), now, 0.015);
    n.whine.frequency.setTargetAtTime(620 + rpm * 320 + pulse * 25, now, 0.06);
    n.whineGain.gain.setTargetAtTime(rpm * 0.022, now, 0.06);
    n.tail.frequency.setTargetAtTime(42 + rpm * 28 + Math.sin(this.phase * Math.PI * 16) * 3, now, 0.03);
    n.tailGain.gain.setTargetAtTime(rpm * 0.032 * (0.55 + 0.45 * Math.sin(this.phase * Math.PI * 8)), now, 0.02);
    n.siren.update(step, this.doppler);
  }

  triggerMissileLaunch() {
    if (this.disposed) return;
    if (!this._ensure()) return;
    const ctx = this.nodes.ctx, now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.nodes.bus.noiseBuffer;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.35;
    bp.frequency.setValueAtTime(900, now);
    bp.frequency.exponentialRampToValueAtTime(2400, now + 0.16);
    bp.frequency.exponentialRampToValueAtTime(450, now + 0.62);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.22, now + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.66);
    src.connect(bp); bp.connect(g); g.connect(this.nodes.spatialGain);
    src.start(now); src.stop(now + 0.7);
    const thump = ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(110, now);
    thump.frequency.exponentialRampToValueAtTime(40, now + 0.22);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.0001, now);
    tg.gain.exponentialRampToValueAtTime(0.18, now + 0.012);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    thump.connect(tg); tg.connect(this.nodes.spatialGain);
    thump.start(now); thump.stop(now + 0.32);
  }

  triggerExplosion(intensity, impactPos) {
    if (this.disposed) return;
    if (!this._ensure()) return;
    const ctx = this.nodes.ctx, now = ctx.currentTime;
    const strength = Math.max(0.15, Math.min(2, Number(intensity) || 1));
    let spatialScale = 1;
    if (impactPos && this.listenerPos) {
      const dx = impactPos.x - this.listenerPos.x;
      const dz = impactPos.z - this.listenerPos.z;
      const dy = (impactPos.y || 0) - (this.listenerPos.y || 0);
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const att = Math.max(0, 1 - dist / 260);
      spatialScale = att * att;
    }
    if (spatialScale <= 0.001) return;
    const src = ctx.createBufferSource();
    src.buffer = this.nodes.bus.noiseBuffer;
    src.loop = true;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.setValueAtTime(1600, now);
    low.frequency.exponentialRampToValueAtTime(95, now + 1.05);
    low.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.42 * strength * spatialScale, now + 0.026);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.08);
    src.connect(low); low.connect(g); g.connect(this.nodes.spatialGain);
    src.start(now); src.stop(now + 1.12);

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(130, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.45);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.exponentialRampToValueAtTime(0.34 * strength * spatialScale, now + 0.018);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);
    sub.connect(sg); sg.connect(this.nodes.spatialGain);
    sub.start(now); sub.stop(now + 0.6);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const n = this.nodes;
    if (!n) return;
    try { n.rotorSrc.stop(); } catch (e) {}
    try { n.sub.stop(); } catch (e) {}
    try { n.whine.stop(); } catch (e) {}
    try { n.tail.stop(); } catch (e) {}
    try { n.siren.dispose(); } catch (e) {}
    try {
      n.rotorSrc.disconnect(); n.rotorFilter.disconnect(); n.rotorGain.disconnect();
      n.sub.disconnect(); n.subGain.disconnect();
      n.whine.disconnect(); n.whineGain.disconnect();
      n.tail.disconnect(); n.tailFilter.disconnect(); n.tailGain.disconnect();
      n.spatialGain.disconnect();
    } catch (e) {}
    this.nodes = null;
  }
}

// Small engine/siren controller for the harbor patrol boat (shares the same
// lo-fi master bus, spatial attenuation and Tatütata generator).
export class PolizeiBoatAudio {
  constructor() {
    this.nodes = null;
    this.disposed = false;
    this.enabled = true;
    this.sirenEnabled = false;
    this.speedNorm = 0;
    this.spatial = 1;
    this.doppler = 1;
    this.listenerPos = null;
    this.lastDistance = null;
    this.lastSpatialTime = 0;
  }
  _ensure() {
    if (this.disposed) return false;
    if (this.nodes) return true;
    const bus = ensureSharedBus();
    if (!bus) return false;
    const ctx = bus.ctx;
    const spatialGain = ctx.createGain();
    spatialGain.gain.value = this.spatial;
    spatialGain.connect(bus.input);
    const engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 62;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 260;
    const engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engine.connect(engineFilter); engineFilter.connect(engineGain); engineGain.connect(spatialGain);
    const washSrc = ctx.createBufferSource();
    washSrc.buffer = bus.noiseBuffer; washSrc.loop = true;
    const washFilter = ctx.createBiquadFilter();
    washFilter.type = 'bandpass'; washFilter.frequency.value = 480; washFilter.Q.value = 0.65;
    const washGain = ctx.createGain(); washGain.gain.value = 0;
    washSrc.connect(washFilter); washFilter.connect(washGain); washGain.connect(spatialGain);
    try { engine.start(); washSrc.start(); } catch (e) {}
    const siren = createTatutata(ctx, spatialGain);
    siren.enabled = this.sirenEnabled;
    this.nodes = { ctx, spatialGain, engine, engineFilter, engineGain, washSrc, washFilter, washGain, siren };
    this.spatialGain = spatialGain;
    return true;
  }
  setEngineLoad(speedNorm) { this.speedNorm = Math.max(0, Math.min(1, Number(speedNorm) || 0)); if (!this.disposed) this._ensure(); }
  setSirenEnabled(v) { this.sirenEnabled = !!v; if (!this.disposed && this._ensure()) this.nodes.siren.enabled = this.sirenEnabled; }
  setLightsEnabled(v) { this.enabled = !!v; }
  updateSpatial(listenerPos, sourcePos, maxDistance) {
    if (this.disposed || !this._ensure()) return;
    const maxD = Number(maxDistance) > 0 ? Number(maxDistance) : 160;
    if (listenerPos && sourcePos && isFinite(listenerPos.x) && isFinite(sourcePos.x)) {
      this.listenerPos = { x: listenerPos.x, y: listenerPos.y || 0, z: listenerPos.z };
      const dx = sourcePos.x - listenerPos.x, dy = (sourcePos.y || 0) - (listenerPos.y || 0), dz = sourcePos.z - listenerPos.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const now = this.nodes.ctx.currentTime;
      const dtS = Math.max(0.016, now - (this.lastSpatialTime || now));
      if (this.lastDistance != null) {
        const radial = (this.lastDistance - dist) / dtS;
        this.doppler = this.doppler * 0.7 + (1 + Math.max(-0.2, Math.min(0.2, radial / 343))) * 0.3;
      }
      this.lastDistance = dist; this.lastSpatialTime = now;
      const att = Math.max(0, Math.min(1, 1 - dist / maxD));
      this.spatial = att * att;
    } else this.spatial = 1;
    this.nodes.spatialGain.gain.setTargetAtTime(this.spatial, this.nodes.ctx.currentTime, 0.08);
  }
  update(dt, elapsed) {
    if (this.disposed || !this._ensure()) return;
    const n = this.nodes, now = n.ctx.currentTime, s = this.speedNorm;
    n.engine.frequency.setTargetAtTime(48 + s * 46 + Math.sin((elapsed || 0) * 3) * 1.5, now, 0.08);
    n.engineFilter.frequency.setTargetAtTime(220 + s * 380, now, 0.1);
    n.engineGain.gain.setTargetAtTime(0.03 + s * 0.085, now, 0.08);
    n.washGain.gain.setTargetAtTime(0.015 + s * 0.1, now, 0.12);
    n.siren.update(Math.max(0, Math.min(0.1, Number(dt) || 0)), this.doppler);
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const n = this.nodes; if (!n) return;
    try { n.engine.stop(); } catch (e) {}
    try { n.washSrc.stop(); } catch (e) {}
    try { n.siren.dispose(); } catch (e) {}
    try { n.engine.disconnect(); n.engineFilter.disconnect(); n.engineGain.disconnect(); n.washSrc.disconnect(); n.washFilter.disconnect(); n.washGain.disconnect(); n.spatialGain.disconnect(); } catch (e) {}
    this.nodes = null;
  }
}

export default PolizeiHelicopterAudio;
