/* MissileAudioPSX.js
 * Standalone procedural Web Audio module for the PSX Missile City complex.
 * Zero external audio files: diesel engine, hydraulics, radar chirps, klaxon,
 * rocket ignition and speed-of-sound delayed warhead booms are synthesized.
 */
(function (global) {
  'use strict';

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function createMissileAudioPSX(options) {
    var opts = options || {};
    var AC = global.AudioContext || global.webkitAudioContext || null;
    var ctx = null;
    var unlocked = false;
    var disposed = false;

    var masterGain = null;
    var compressor = null;
    var inputBus = null;
    var tunnelFilter = null;
    var dryGain = null;
    var delayNode = null;
    var delayFeedback = null;
    var delayWet = null;
    var noiseBuffer = null;
    var distCurve = null;

    var engine = null;
    var hydraulic = null;
    var activeSources = new Set();
    var timers = [];
    var masterVolume = typeof opts.volume === 'number' ? clamp(opts.volume, 0, 1) : 0.8;
    var muted = !!opts.muted;
    var underground = !!opts.isUnderground;
    var hydActive = false;
    var engineParams = {
      speed: 0, throttle: 0, rpmRatio: 0, isRunning: false, isUnderground: false
    };
    var lastAirBrakeTime = -100;
    var lastEngineSpeed = 0;

    function now() { return ctx ? ctx.currentTime : 0; }

    function setParam(param, value, timeConstant) {
      if (!param || !ctx) return;
      var v = Number(value);
      if (!isFinite(v)) return;
      try {
        param.cancelScheduledValues(ctx.currentTime);
        param.setTargetAtTime(v, ctx.currentTime, timeConstant == null ? 0.05 : Math.max(0.005, timeConstant));
      } catch (err) {
        try { param.value = v; } catch (e) {}
      }
    }

    function makeNoiseBuffer() {
      if (!ctx) return null;
      var len = Math.max(1, Math.floor(ctx.sampleRate * 2.0));
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0);
      var b0 = 0, b1 = 0, b2 = 0;
      for (var i = 0; i < len; i++) {
        var white = Math.random() * 2 - 1;
        // Slight pink tilt plus white for a gritty diesel/noise bed.
        b0 = 0.99765 * b0 + white * 0.0990460;
        b1 = 0.96300 * b1 + white * 0.2965164;
        b2 = 0.57000 * b2 + white * 1.0526913;
        var pink = (b0 + b1 + b2 + white * 0.1848) * 0.25;
        d[i] = clamp(white * 0.55 + pink * 0.75, -1, 1);
      }
      return buf;
    }

    function makeDistortionCurve(amount) {
      var n = 8192;
      var curve = new Float32Array(n);
      for (var i = 0; i < n; i++) {
        var x = (i * 2) / n - 1;
        curve[i] = ((3 + amount) * x * 20 * Math.PI / 180) / (Math.PI + amount * Math.abs(x));
      }
      return curve;
    }

    function noiseSource(loop) {
      if (!ctx || !noiseBuffer) return null;
      var src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = loop !== false;
      return src;
    }

    function trackSource(src) {
      if (!src) return src;
      activeSources.add(src);
      src.onended = function () { activeSources.delete(src); };
      return src;
    }

    function makeGain(value) {
      var g = ctx.createGain();
      g.gain.value = value == null ? 1 : value;
      return g;
    }

    function makeOsc(type, freq) {
      var o = ctx.createOscillator();
      o.type = type || 'sine';
      o.frequency.value = freq || 440;
      return o;
    }

    function startStop(src, start, stop) {
      try { src.start(start); } catch (err) {}
      if (stop != null) {
        try { src.stop(stop); } catch (err) {}
      }
    }

    function buildGraph() {
      masterGain = makeGain(muted ? 0 : masterVolume);
      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 5;
      compressor.attack.value = 0.006;
      compressor.release.value = 0.22;

      inputBus = makeGain(1);
      tunnelFilter = ctx.createBiquadFilter();
      tunnelFilter.type = 'lowpass';
      tunnelFilter.frequency.value = underground ? 1250 : 18000;
      tunnelFilter.Q.value = underground ? 2.2 : 0.7;

      dryGain = makeGain(underground ? 0.9 : 1.0);
      delayNode = ctx.createDelay(1.0);
      delayNode.delayTime.value = 0.085;
      delayFeedback = makeGain(0.32);
      delayWet = makeGain(underground ? 0.34 : 0.0);

      inputBus.connect(tunnelFilter);
      tunnelFilter.connect(dryGain);
      dryGain.connect(compressor);
      tunnelFilter.connect(delayNode);
      delayNode.connect(delayFeedback);
      delayFeedback.connect(delayNode);
      delayNode.connect(delayWet);
      delayWet.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      noiseBuffer = makeNoiseBuffer();
      distCurve = makeDistortionCurve(30);
      buildEngine();
      buildHydraulic();
      applyUndergroundImmediate();
      applyEngineParams(true);
    }

    function buildEngine() {
      if (!ctx || engine) return;
      var osc1 = makeOsc('sawtooth', 42);
      var osc2 = makeOsc('triangle', 44);
      var filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 180;
      filter.Q.value = 2.4;
      var gain = makeGain(0.0);
      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(inputBus);
      startStop(osc1, now());
      startStop(osc2, now());

      var chug = noiseSource(true);
      var chugFilter = ctx.createBiquadFilter();
      chugFilter.type = 'bandpass';
      chugFilter.frequency.value = 170;
      chugFilter.Q.value = 1.1;
      var chugGain = makeGain(0.0);
      chug.connect(chugFilter);
      chugFilter.connect(chugGain);
      chugGain.connect(inputBus);
      trackSource(chug);
      startStop(chug, now());

      var turbo = makeOsc('sine', 1850);
      var turboFilter = ctx.createBiquadFilter();
      turboFilter.type = 'bandpass';
      turboFilter.frequency.value = 2100;
      turboFilter.Q.value = 5.5;
      var turboGain = makeGain(0.0);
      turbo.connect(turboFilter);
      turboFilter.connect(turboGain);
      turboGain.connect(inputBus);
      startStop(turbo, now());

      engine = {
        osc1: osc1, osc2: osc2, filter: filter, gain: gain,
        chug: chug, chugFilter: chugFilter, chugGain: chugGain,
        turbo: turbo, turboFilter: turboFilter, turboGain: turboGain
      };
    }

    function buildHydraulic() {
      if (!ctx || hydraulic) return;
      var osc = makeOsc('triangle', 120);
      var oscGain = makeGain(0.0);
      osc.connect(oscGain);
      oscGain.connect(inputBus);
      startStop(osc, now());

      var n = noiseSource(true);
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 950;
      bp.Q.value = 11;
      var nGain = makeGain(0.0);
      n.connect(bp);
      bp.connect(nGain);
      nGain.connect(inputBus);
      trackSource(n);
      startStop(n, now());

      hydraulic = { osc: osc, oscGain: oscGain, noise: n, noiseFilter: bp, noiseGain: nGain };
      applyHydraulic(0.05);
    }

    function applyUndergroundImmediate() {
      if (!ctx || !tunnelFilter) return;
      tunnelFilter.frequency.value = underground ? 1250 : 18000;
      tunnelFilter.Q.value = underground ? 2.2 : 0.7;
      dryGain.gain.value = underground ? 0.9 : 1.0;
      delayWet.gain.value = underground ? 0.34 : 0.0;
      delayNode.delayTime.value = 0.085;
      delayFeedback.gain.value = 0.32;
    }

    function applyHydraulic(tc) {
      if (!ctx || !hydraulic) return;
      var t = tc == null ? 0.12 : tc;
      setParam(hydraulic.oscGain.gain, hydActive ? 0.11 : 0.0, t);
      setParam(hydraulic.noiseGain.gain, hydActive ? 0.075 : 0.0, t);
    }

    function applyEngineParams(immediate) {
      if (!ctx || !engine) return;
      var p = engineParams;
      var speed = Math.abs(Number(p.speed) || 0);
      var throttle = clamp(Number(p.throttle) || 0, -1, 1);
      var absThrottle = Math.max(0, throttle);
      var running = p.isRunning !== false;
      var rpm = isFinite(Number(p.rpmRatio)) ? clamp(Number(p.rpmRatio), 0, 1) : clamp(speed / 22, 0, 1);
      if (running && absThrottle > 0) rpm = clamp(rpm + absThrottle * 0.16, 0, 1);
      var baseFreq = 38 + 77 * rpm;
      var filterFreq = 140 + 340 * clamp(absThrottle * 0.78 + rpm * 0.22 + (absThrottle > 0.05 ? 0.08 : 0), 0, 1);
      var gainTarget = running ? (0.16 + 0.09 * absThrottle + 0.045 * rpm) : 0;
      if (immediate) {
        engine.osc1.frequency.value = baseFreq;
        engine.osc2.frequency.value = baseFreq * 1.015;
        engine.filter.frequency.value = filterFreq;
        engine.gain.gain.value = gainTarget;
        engine.chugGain.gain.value = running ? (0.05 + 0.07 * absThrottle + 0.02 * rpm) : 0.0;
      } else {
        setParam(engine.osc1.frequency, baseFreq, 0.045);
        setParam(engine.osc2.frequency, baseFreq * 1.015, 0.045);
        setParam(engine.filter.frequency, filterFreq, 0.06);
        setParam(engine.gain.gain, gainTarget, 0.08);
        setParam(engine.chugGain.gain, running ? (0.05 + 0.07 * absThrottle + 0.02 * rpm) : 0.0, 0.08);
        setParam(engine.chugFilter.frequency, 145 + 130 * rpm, 0.09);
      }

      var turboRatio = clamp((throttle - 0.6) / 0.4, 0, 1);
      var turboFreq = 1800 + 1800 * turboRatio;
      var turboGainTarget = running ? turboRatio * 0.032 * (0.45 + 0.55 * rpm) : 0;
      if (immediate) {
        engine.turbo.frequency.value = turboFreq;
        engine.turboFilter.frequency.value = turboFreq;
        engine.turboGain.gain.value = turboGainTarget;
      } else {
        setParam(engine.turbo.frequency, turboFreq, 0.07);
        setParam(engine.turboFilter.frequency, turboFreq, 0.07);
        setParam(engine.turboGain.gain, turboGainTarget, 0.08);
      }
    }

    function unlock() {
      if (disposed) return false;
      if (!ctx) {
        if (!AC) return false;
        try { ctx = new AC(); } catch (err) { ctx = null; return false; }
        try { buildGraph(); } catch (err) { ctx = null; return false; }
      }
      try {
        var p = ctx.resume && ctx.resume();
        if (p && p.catch) p.catch(function () {});
      } catch (err) {}
      unlocked = true;
      applyEngineParams(false);
      applyHydraulic(0.08);
      return true;
    }

    function updateEngine(dt, params) {
      var p = params || {};
      engineParams.speed = Number(p.speed) || 0;
      engineParams.throttle = Number(p.throttle) || 0;
      if (isFinite(Number(p.rpmRatio))) engineParams.rpmRatio = clamp(Number(p.rpmRatio), 0, 1);
      if (p.isRunning != null) engineParams.isRunning = !!p.isRunning;
      if (typeof p.isUnderground === 'boolean') {
        if (p.isUnderground !== underground) setUnderground(p.isUnderground);
      }
      if (!ctx || !unlocked) return;
      applyEngineParams(false);

      // Automatic air-brake hiss when rolling to a stop from speed.
      var speed = Math.abs(engineParams.speed);
      var t = now();
      if (lastEngineSpeed > 1.2 && speed < 0.12 && t - lastAirBrakeTime > 1.1) {
        lastAirBrakeTime = t;
        playAirBrake();
      }
      lastEngineSpeed = speed;
    }

    function setUnderground(isUnderground) {
      underground = !!isUnderground;
      if (!ctx || !tunnelFilter) return;
      var tc = 0.28;
      setParam(tunnelFilter.frequency, underground ? 1250 : 18000, tc);
      setParam(tunnelFilter.Q, underground ? 2.2 : 0.7, tc);
      setParam(dryGain.gain, underground ? 0.9 : 1.0, tc);
      setParam(delayWet.gain, underground ? 0.34 : 0.0, tc);
      setParam(delayNode.delayTime, 0.085, tc);
      setParam(delayFeedback.gain, 0.32, tc);
    }

    function setHydraulicActive(active) {
      var next = !!active;
      if (next === hydActive) return;
      hydActive = next;
      if (!ctx || !unlocked) return;
      applyHydraulic(0.16);
      if (!hydActive) {
        // Heavy hydraulic lock clunk when the pump winds down.
        var id = global.setTimeout(function () {
          if (!disposed) playLatchClunk();
        }, 130);
        timers.push(id);
      }
    }

    function playLatchClunk() {
      if (!ctx || !unlocked) return;
      var t = now();
      var osc = makeOsc('sine', 150);
      osc.frequency.setValueAtTime(150, t);
      osc.frequency.exponentialRampToValueAtTime(52, t + 0.16);
      var g = makeGain(0.0001);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.34, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(g);
      g.connect(inputBus);
      startStop(osc, t, t + 0.28);

      var click = noiseSource(false);
      if (click) {
        var bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 820;
        bp.Q.value = 2.1;
        var cg = makeGain(0.0001);
        cg.gain.setValueAtTime(0.0001, t);
        cg.gain.exponentialRampToValueAtTime(0.18, t + 0.004);
        cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
        click.connect(bp);
        bp.connect(cg);
        cg.connect(inputBus);
        trackSource(click);
        startStop(click, t, t + 0.14);
      }
    }

    function playAirBrake() {
      if (!ctx || !unlocked) return;
      var t = now();
      var n = noiseSource(false);
      if (!n) return;
      var hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 3100;
      hp.Q.value = 1.2;
      var g = makeGain(0.0001);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.14, t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.46);
      n.connect(hp);
      hp.connect(g);
      g.connect(inputBus);
      trackSource(n);
      startStop(n, t, t + 0.5);
    }

    function playTargetLock() {
      if (!ctx || !unlocked) return;
      var t = now();
      var osc = makeOsc('square', 1320);
      osc.frequency.setValueAtTime(1320, t);
      osc.frequency.setValueAtTime(1760, t + 0.035);
      var g = makeGain(0.0001);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.11, t + 0.004);
      g.gain.setValueAtTime(0.09, t + 0.07);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.105);
      osc.connect(g);
      g.connect(inputBus);
      startStop(osc, t, t + 0.12);
    }

    function playLaunchKlaxon(durationSec) {
      if (!ctx || !unlocked) return;
      var dur = durationSec == null ? 2.8 : clamp(Number(durationSec) || 0, 0.2, 12);
      var t = now();
      var osc1 = makeOsc('square', 520);
      var osc2 = makeOsc('sawtooth', 0.5);
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1900;
      var g = makeGain(0.0001);
      var pulse = 0.18; // alternate 520 / 680 Hz after the first pulse
      g.gain.setValueAtTime(0.0001, t);
      var end = t + dur;
      var step = 0;
      for (var time = t; time < end; time += pulse, step++) {
        var on = (step % 2) === 0;
        var f = on ? 520 : 680;
        osc1.frequency.setValueAtTime(f, time);
        g.gain.setValueAtTime(0.0001, time);
        g.gain.exponentialRampToValueAtTime(0.095, time + 0.015);
        g.gain.setValueAtTime(0.085, time + pulse * 0.72);
        g.gain.exponentialRampToValueAtTime(0.0001, time + pulse * 0.95);
      }
      osc1.connect(lp);
      lp.connect(g);
      g.connect(inputBus);
      startStop(osc1, t, end + 0.05);

      // Faint lower warble layer for the two-tone klaxon.
      var g2 = makeGain(0.0001);
      osc2.frequency.setValueAtTime(520, t);
      osc2.frequency.setValueAtTime(680, t + pulse);
      g2.gain.setValueAtTime(0.0001, t);
      g2.gain.exponentialRampToValueAtTime(0.035, t + 0.03);
      g2.gain.setValueAtTime(0.03, end - 0.05);
      g2.gain.exponentialRampToValueAtTime(0.0001, end);
      osc2.connect(g2);
      g2.connect(lp);
      startStop(osc2, t, end + 0.05);
    }

    function triggerRocketIgnition(durationSec) {
      if (!ctx || !unlocked) return;
      var dur = durationSec == null ? 4.0 : clamp(Number(durationSec) || 0, 0.4, 12);
      var t = now();
      var end = t + dur;

      // Full-spectrum noise roaring through a sweeping low-pass filter.
      var noise = noiseSource(true);
      if (!noise) return;
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(180, t);
      lp.frequency.exponentialRampToValueAtTime(1400, t + Math.min(0.85, dur * 0.45));
      lp.frequency.exponentialRampToValueAtTime(520, end);
      lp.Q.value = 1.1;
      var ng = makeGain(0.0001);
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.exponentialRampToValueAtTime(0.5, t + 0.1);
      ng.gain.setValueAtTime(0.42, t + Math.min(1.2, dur * 0.35));
      ng.gain.linearRampToValueAtTime(0.16, end - 0.35);
      ng.gain.exponentialRampToValueAtTime(0.0001, end + 0.3);
      noise.connect(lp);
      lp.connect(ng);

      // Deep sub-bass rumble oscillator sweeping 45 -> 30 Hz.
      var sub = makeOsc('sine', 45);
      var sub2 = makeOsc('triangle', 45);
      sub.frequency.setValueAtTime(45, t);
      sub.frequency.exponentialRampToValueAtTime(30, end);
      sub2.frequency.setValueAtTime(46, t);
      sub2.frequency.exponentialRampToValueAtTime(30.5, end);
      var subG = makeGain(0.0001);
      subG.gain.setValueAtTime(0.0001, t);
      subG.gain.exponentialRampToValueAtTime(0.34, t + 0.12);
      subG.gain.setValueAtTime(0.28, t + Math.min(1.3, dur * 0.4));
      subG.gain.linearRampToValueAtTime(0.10, end - 0.25);
      subG.gain.exponentialRampToValueAtTime(0.0001, end + 0.25);
      sub.connect(subG);
      sub2.connect(subG);

      // Crackling high-band distortion layer.
      var crackle = noiseSource(true);
      var hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 2400;
      hp.Q.value = 0.8;
      var shaper = ctx.createWaveShaper();
      shaper.curve = distCurve;
      shaper.oversample = '2x';
      var cg = makeGain(0.0001);
      cg.gain.setValueAtTime(0.0001, t);
      cg.gain.exponentialRampToValueAtTime(0.085, t + 0.08);
      cg.gain.linearRampToValueAtTime(0.04, end - 0.2);
      cg.gain.exponentialRampToValueAtTime(0.0001, end + 0.2);
      crackle.connect(hp);
      hp.connect(shaper);
      shaper.connect(cg);

      // Stereo panning / distance attenuation as the missile climbs away.
      var out = makeGain(1.0);
      var panner = null;
      if (ctx.createStereoPanner) {
        panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(-0.18, t);
        panner.pan.linearRampToValueAtTime(0.12, end);
        out.connect(panner);
        panner.connect(inputBus);
      } else {
        out.connect(inputBus);
      }
      ng.connect(out);
      subG.connect(out);
      cg.connect(out);
      // Distance attenuation toward the end of the burn.
      out.gain.setValueAtTime(1.0, t);
      out.gain.linearRampToValueAtTime(0.35, end);

      trackSource(noise);
      trackSource(crackle);
      startStop(noise, t, end + 0.4);
      startStop(crackle, t, end + 0.4);
      startStop(sub, t, end + 0.35);
      startStop(sub2, t, end + 0.35);
    }

    function triggerImpactExplosion(distanceMeters) {
      if (!ctx || !unlocked) return;
      var dist = Math.max(0, Number(distanceMeters) || 0);
      var delay = Math.min(4.5, dist / 343);
      var t = now() + delay;

      // Punchy sub-bass shockwave thump: 95 Hz -> 22 Hz over 0.6 s.
      var sub = makeOsc('sine', 95);
      sub.frequency.setValueAtTime(95, t);
      sub.frequency.exponentialRampToValueAtTime(22, t + 0.6);
      var sg = makeGain(0.0001);
      sg.gain.setValueAtTime(0.0001, t);
      sg.gain.exponentialRampToValueAtTime(0.62, t + 0.012);
      sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
      sub.connect(sg);
      sg.connect(inputBus);
      startStop(sub, t, t + 1.05);

      // Rolling thunder / debris noise tail, low-passed further at range.
      var noise = noiseSource(true);
      if (!noise) return;
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = clamp(2600 / (1 + dist / 480), 360, 2600);
      lp.Q.value = 0.8;
      var ng = makeGain(0.0001);
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.exponentialRampToValueAtTime(0.42, t + 0.02);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 2.4);
      noise.connect(lp);
      lp.connect(ng);
      ng.connect(inputBus);
      trackSource(noise);
      startStop(noise, t, t + 2.5);

      // Short high crack at short/medium range.
      if (dist < 900) {
        var crack = noiseSource(false);
        if (crack) {
          var hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 1400;
          var cg = makeGain(0.0001);
          cg.gain.setValueAtTime(0.0001, t);
          cg.gain.exponentialRampToValueAtTime(0.16 * (1 - dist / 1200), t + 0.006);
          cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
          crack.connect(hp);
          hp.connect(cg);
          cg.connect(inputBus);
          trackSource(crack);
          startStop(crack, t, t + 0.25);
        }
      }
    }

    function setMasterVolume(vol) {
      masterVolume = clamp(Number(vol) || 0, 0, 1);
      if (masterGain && ctx) {
        setParam(masterGain.gain, muted ? 0 : masterVolume, 0.03);
      }
    }

    function setMuted(isMuted) {
      muted = !!isMuted;
      if (masterGain && ctx) {
        setParam(masterGain.gain, muted ? 0 : masterVolume, 0.03);
      }
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      for (var i = 0; i < timers.length; i++) {
        try { global.clearTimeout(timers[i]); } catch (err) {}
      }
      timers.length = 0;
      activeSources.forEach(function (src) {
        try { src.onended = null; } catch (err) {}
        try { src.stop(); } catch (err) {}
        try { src.disconnect(); } catch (err) {}
      });
      activeSources.clear();
      if (engine) {
        [engine.osc1, engine.osc2, engine.chug, engine.turbo].forEach(function (n) {
          try { n.stop(); } catch (err) {}
          try { n.disconnect(); } catch (err) {}
        });
        engine = null;
      }
      if (hydraulic) {
        [hydraulic.osc, hydraulic.noise].forEach(function (n) {
          try { n.stop(); } catch (err) {}
          try { n.disconnect(); } catch (err) {}
        });
        hydraulic = null;
      }
      if (ctx) {
        try { if (ctx.close) ctx.close(); } catch (err) {}
        ctx = null;
      }
      unlocked = false;
    }

    return {
      unlock: unlock,
      updateEngine: updateEngine,
      setHydraulicActive: setHydraulicActive,
      playLatchClunk: playLatchClunk,
      playAirBrake: playAirBrake,
      playTargetLock: playTargetLock,
      playLaunchKlaxon: playLaunchKlaxon,
      triggerRocketIgnition: triggerRocketIgnition,
      triggerImpactExplosion: triggerImpactExplosion,
      setMasterVolume: setMasterVolume,
      setMuted: setMuted,
      setUnderground: setUnderground,
      dispose: dispose,
      get isUnlocked() { return unlocked; }
    };
  }

  global.createMissileAudioPSX = createMissileAudioPSX;
  if (typeof module !== 'undefined' && module.exports) module.exports = { createMissileAudioPSX: createMissileAudioPSX };
})(typeof window !== 'undefined' ? window : globalThis);

const createMissileAudioPSX = (typeof globalThis !== 'undefined' ? globalThis : window).createMissileAudioPSX;
export { createMissileAudioPSX };
export default createMissileAudioPSX;
