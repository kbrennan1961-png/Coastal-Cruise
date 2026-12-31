/* Coastal Cruise - PSX Harbor Amusement Park.
 *
 * Replaces the old amusement park and boardwalk shopfronts with a compact
 * PSX-era park: go-kart circuit, wooden/steel coaster, parachute jump tower,
 * calliope wagon and a small fireworks show. All audio is generated with the
 * Web Audio API (zero external files) and spatialized with StereoPannerNode,
 * distance attenuation, and arcade-tuned Doppler pitch shifting.
 */
(function () {
  'use strict';

  const THREE = window.THREE;
  const CC = window.CC = window.CC || {};
  if (!THREE) return;

  const TAU = Math.PI * 2;
  const SPEED_OF_SOUND = 120; // arcade-tuned m/s for dramatic Doppler bends
  const MAX_AUDIO_DIST = 260;
  const PARK = {
    x0: -306, x1: -214, z0: -300, z1: -198,
    cx: -260, cz: -250,
    gateZ: -250,
    boardwalkX: -310
  };
  // Service opening opposite the roller coaster: the tire walls and the rear
  // park fence break here so a go-kart can drive between the track/infield and
  // the outside.
  const KART_GAP = { x: -262.5, z: -200, fenceHalf: 2.35 };
  const TRACK_HALF = 4.3;
  // Shared go-kart circuit control points. The south perimeter fence crosses
  // the southern arc of this loop; the fence builder queries the sampled
  // circuit so every post and rail that cuts through the track is omitted.
  const KART_TRACK_POINTS = [
    [-295, -240], [-292, -216], [-276, -202], [-252, -201],
    [-238, -211], [-237, -229], [-248, -241], [-276, -243]
  ];
  let _kartFenceSamples = null;
  function kartTrackSamples() {
    if (_kartFenceSamples) return _kartFenceSamples;
    const curve = new THREE.CatmullRomCurve3(
      KART_TRACK_POINTS.map(function (p) { return new THREE.Vector3(p[0], 0, p[1]); }),
      true, 'catmullrom', 0.5);
    const pts = [];
    for (let i = 0; i < 160; i++) pts.push(curve.getPointAt(i / 160));
    _kartFenceSamples = pts;
    return pts;
  }
  function kartTrackClearance(x, z) {
    const pts = kartTrackSamples();
    let best = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const vx = b.x - a.x, vz = b.z - a.z;
      const l2 = vx * vx + vz * vz || 1;
      let t = ((x - a.x) * vx + (z - a.z) * vz) / l2;
      t = Math.max(0, Math.min(1, t));
      const dx = x - (a.x + vx * t), dz = z - (a.z + vz * t);
      const d2 = dx * dx + dz * dz;
      if (d2 < best) best = d2;
    }
    return Math.sqrt(best);
  }
  const KART_FENCE_CLEARANCE = 6.5;
  const KART_MAX_SPEED = 21;
  const KART_LAPS = 2;
  const PARACHUTE_TOP_Y = 26.5;
  const PARACHUTE_BOTTOM_Y = 1.7;

  // Baked Sketchfab go-karts (js/GoKartAssets.js). All six variants are
  // normalized to the same 2.40 x 1.65 x 1.10 m footprint, forward +Z.
  const AI_KART_MODELS = [
    'gokart_fnaf_0', 'gokart_copy', 'gokart_poly', 'gokart_fnaf_2', 'gokart_fnaf_4'
  ];
  const PLAYER_KART_MODEL = 'gokart_modular';
  const kartTextureCache = {};
  const kartMaterialCache = {};

  function kartTexture(key) {
    if (!key) return null;
    if (kartTextureCache[key]) return kartTextureCache[key];
    const uri = CC.GeneratedAssets && CC.GeneratedAssets.textures &&
      CC.GeneratedAssets.textures[key];
    if (!uri) return null;
    const tex = new THREE.TextureLoader().load(uri);
    tex.flipY = false;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = CC.TextureGenerator && CC.TextureGenerator.anisotropy
      ? CC.TextureGenerator.anisotropy() : 1;
    kartTextureCache[key] = tex;
    return tex;
  }

  function kartPartMaterial(part) {
    const key = part.texture ? ('t:' + part.texture) :
      (part.vertexColors ? 'vc' : ('c:' + (part.color == null ? 0xffffff : part.color)));
    if (kartMaterialCache[key]) return kartMaterialCache[key];
    let mat;
    if (part.texture) {
      mat = new THREE.MeshLambertMaterial({
        map: kartTexture(part.texture), color: 0xffffff, side: THREE.DoubleSide
      });
    } else if (part.vertexColors) {
      mat = new THREE.MeshLambertMaterial({
        vertexColors: true, color: 0xffffff, side: THREE.DoubleSide
      });
    } else {
      mat = new THREE.MeshLambertMaterial({
        color: part.color == null ? 0xffffff : (Number(part.color) >>> 0),
        side: THREE.DoubleSide
      });
    }
    kartMaterialCache[key] = mat;
    return mat;
  }

  function buildKartVisual(modelKey) {
    const loader = CC.AssetLoader;
    const rec = loader && loader.models && loader.models[modelKey];
    if (!rec || !rec.parts || typeof loader.geometry !== 'function') return null;
    const root = new THREE.Group();
    root.name = 'GoKartVisual_' + modelKey;
    rec.parts.forEach(function (part, i) {
      const geo = loader.geometry(part);
      if (!geo) return;
      const mesh = new THREE.Mesh(geo, kartPartMaterial(part));
      mesh.name = modelKey + '_part' + i;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.userData.dynamic = true;
      root.add(mesh);
    });
    if (!root.children.length) return null;
    // Normalized wheels rest at local Y=0; the circuit ribbon top is 0.09 m
    // above groundAt() while karts are placed 0.14 m above it.
    root.position.y = -0.05;
    root.userData.kartModel = modelKey;
    return root;
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function groundAt(x, z) {
    return CC.heightAt ? CC.heightAt(x, z) : 0;
  }
  function local2World(px, pz) { return { x: px, z: pz }; }

  // True when (x, z) lies on the go-kart ribbon (plus optional margin).
  // Used by NPC and animal wander/spawn logic to keep them off the circuit.
  function nearGoKartTrack(x, z, margin) {
    const track = state.track;
    if (!track || !track.pts || !track.pts.length) return false;
    const m = margin == null ? 0 : margin;
    if (x < -310 - m || x > -224 + m || z < -256 - m || z > -190 + m) return false;
    const lim = TRACK_HALF + m;
    const lim2 = lim * lim;
    const pts = track.pts, n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const vx = b.x - a.x, vz = b.z - a.z;
      const l2 = vx * vx + vz * vz || 1e-6;
      let t = ((x - a.x) * vx + (z - a.z) * vz) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = x - (a.x + vx * t), dz = z - (a.z + vz * t);
      if (dx * dx + dz * dz <= lim2) return true;
    }
    return false;
  }
  CC.isOnGoKartTrack = function (x, z, margin) { return nearGoKartTrack(x, z, margin); };
  // True when a point lies inside the closed go-kart loop (the infield).
  function inGoKartInfield(x, z) {
    const track = state.track;
    if (!track || !track.pts || !track.pts.length) return false;
    let inside = false;
    const pts = track.pts;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i].x, zi = pts[i].z;
      const xj = pts[j].x, zj = pts[j].z;
      const hit = ((zi > z) !== (zj > z)) &&
        (x < (xj - xi) * (z - zi) / ((zj - zi) || 1e-9) + xi);
      if (hit) inside = !inside;
    }
    return inside;
  }
  CC.isInGoKartInfield = function (x, z) { return inGoKartInfield(x, z); };
  // NPCs/animals must stay off both the racing ribbon and its enclosed infield.
  CC.isOnGoKartReservedArea = function (x, z, margin) {
    return nearGoKartTrack(x, z, margin) || inGoKartInfield(x, z);
  };
  // Nearest point safely off the circuit and infield (used to bounce stray
  // NPCs/animals back onto the midway if they get pushed onto the track).
  CC.nearestOffGoKartPoint = function (x, z, margin) {
    const m = margin == null ? 0.9 : margin;
    if (!CC.isOnGoKartReservedArea(x, z, m)) return { x: x, z: z };
    for (let r = 0.8; r <= 48; r += 0.8) {
      for (let a = 0; a < 16; a++) {
        const ang = a * Math.PI / 8;
        const nx = x + Math.cos(ang) * r;
        const nz = z + Math.sin(ang) * r;
        if (CC.isOnGoKartReservedArea(nx, nz, m + 0.25)) continue;
        if (CC.coast && CC.coast.isWater && CC.coast.isWater(nx, nz)) continue;
        return { x: nx, z: nz };
      }
    }
    return { x: x, z: z };
  };

  /* ---------- canvas textures ---------- */
  function canvasTex(w, h, draw, opts) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    draw(g, w, h);
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.wrapS = t.wrapT = (opts && opts.clamp) ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  let _tex = null;
  function textures() {
    if (_tex) return _tex;
    const asphalt = canvasTex(128, 128, function (g, w, h) {
      const img = g.createImageData(w, h), d = img.data;
      let seed = 7731;
      function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
      for (let i = 0; i < w * h; i++) {
        const n = Math.floor((rnd() - 0.5) * 28);
        d[i * 4] = 58 + n; d[i * 4 + 1] = 60 + n; d[i * 4 + 2] = 64 + n; d[i * 4 + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      for (let i = 0; i < 110; i++) {
        g.fillStyle = rnd() < 0.5 ? 'rgba(180,184,188,0.25)' : 'rgba(20,22,25,0.35)';
        g.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 1 + (rnd() < 0.2 ? 1 : 0), 1);
      }
    });
    const concrete = canvasTex(128, 128, function (g, w, h) {
      const img = g.createImageData(w, h), d = img.data;
      let seed = 4419;
      function rnd() { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; }
      for (let i = 0; i < w * h; i++) {
        const n = Math.floor((rnd() - 0.5) * 22);
        d[i * 4] = 154 + n; d[i * 4 + 1] = 151 + n; d[i * 4 + 2] = 141 + n; d[i * 4 + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      g.strokeStyle = 'rgba(65,62,56,0.35)';
      g.lineWidth = 2;
      for (let y = 0; y <= h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      for (let x = 0; x <= w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    });
    const checker = canvasTex(128, 32, function (g, w, h) {
      const n = 8;
      for (let y = 0; y < 2; y++) {
        for (let x = 0; x < 16; x++) {
          g.fillStyle = (x + y) % 2 ? '#f4f1e6' : '#17191b';
          g.fillRect(x * 8, y * 16, 8, 16);
        }
      }
    }, { clamp: true });
    const stripes = canvasTex(128, 64, function (g, w, h) {
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? '#f2e5c2' : '#c9403b';
        g.fillRect(i * 16, 0, 16, h);
      }
    }, { clamp: true });
    const sign = canvasTex(512, 128, function (g, w, h) {
      g.fillStyle = '#111b24'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#ffd166'; g.lineWidth = 7; g.strokeRect(5, 5, w - 10, h - 10);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      let fs = 46;
      g.font = 'bold ' + fs + 'px Arial';
      while (g.measureText('HARBOR AMUSEMENT PARK').width > w - 34 && fs > 18) {
        fs -= 2; g.font = 'bold ' + fs + 'px Arial';
      }
      g.fillStyle = '#ffe9a8';
      g.fillText('HARBOR AMUSEMENT PARK', w * 0.5, h * 0.42);
      let fs2 = 20;
      g.font = 'bold ' + fs2 + 'px Arial';
      while (g.measureText('GO-KARTS  •  COASTER  •  PARACHUTE JUMP').width > w - 34 && fs2 > 10) {
        fs2 -= 1; g.font = 'bold ' + fs2 + 'px Arial';
      }
      g.fillStyle = '#ff9a5a';
      g.fillText('GO-KARTS  •  COASTER  •  PARACHUTE JUMP', w * 0.5, h * 0.76);
    }, { clamp: true });
    const signSmall = function (text, bg, fg, w, h) {
      return canvasTex(w || 256, h || 64, function (g, cw, ch) {
        g.fillStyle = bg || '#151f29'; g.fillRect(0, 0, cw, ch);
        g.strokeStyle = fg || '#ffd166'; g.lineWidth = 4; g.strokeRect(3, 3, cw - 6, ch - 6);
        g.textAlign = 'center'; g.textBaseline = 'middle';
        let fs = Math.floor(ch * 0.55);
        g.font = 'bold ' + fs + 'px Arial';
        while (g.measureText(text).width > cw - 22 && fs > 10) { fs -= 2; g.font = 'bold ' + fs + 'px Arial'; }
        g.fillStyle = fg || '#fff1c2';
        g.fillText(text, cw * 0.5, ch * 0.53);
      }, { clamp: true });
    };
    const floodGlow = canvasTex(64, 64, function (g, w, h) {
      const gr = g.createRadialGradient(w * 0.5, h * 0.5, 1, w * 0.5, h * 0.5, w * 0.5 - 1);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.32, 'rgba(255,255,255,0.64)');
      gr.addColorStop(0.68, 'rgba(255,255,255,0.24)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    }, { clamp: true });
    floodGlow.magFilter = THREE.LinearFilter;
    floodGlow.minFilter = THREE.LinearFilter;
    _tex = { asphalt: asphalt, concrete: concrete, checker: checker, stripes: stripes, sign: sign, signSmall: signSmall, floodGlow: floodGlow };
    return _tex;
  }

  function lam(color, opts) {
    opts = opts || {};
    return new THREE.MeshLambertMaterial({
      color: color == null ? 0xffffff : color,
      map: opts.map || null,
      flatShading: true,
      transparent: !!opts.transparent,
      opacity: opts.opacity == null ? 1 : opts.opacity,
      side: opts.side || THREE.FrontSide,
      alphaTest: opts.alphaTest || 0,
      emissive: opts.emissive == null ? 0x000000 : opts.emissive,
      emissiveIntensity: opts.emissiveIntensity == null ? 1 : opts.emissiveIntensity
    });
  }
  function basic(color, opts) {
    opts = opts || {};
    return new THREE.MeshBasicMaterial({
      color: color == null ? 0xffffff : color,
      map: opts.map || null,
      transparent: !!opts.transparent,
      opacity: opts.opacity == null ? 1 : opts.opacity,
      side: opts.side || THREE.FrontSide,
      depthWrite: opts.depthWrite !== false,
      blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      fog: opts.fog !== false
    });
  }
  function box(parent, w, h, d, mat, x, y, z) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = false; m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function cyl(parent, rt, rb, h, seg, mat, x, y, z) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 8), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = false; m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function beamBetween(parent, a, b, r, mat, segments) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz) || 0.01;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, segments || 5), mat);
    m.position.set((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(dx / len, dy / len, dz / len));
    parent.add(m);
    return m;
  }
  function conformPlane(w, d, segX, segZ, cx, cz, mat, yOff) {
    const geo = new THREE.PlaneGeometry(w, d, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const wx = cx + pos.getX(i), wz = cz + pos.getZ(i);
      pos.setY(i, groundAt(wx, wz) + (yOff || 0));
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, 0, cz);
    mesh.receiveShadow = true;
    return mesh;
  }

  /* ---------- Web Audio state ---------- */
  const AUDIO = {
    ctx: null,
    master: null,
    noiseWhite: null,
    noisePink: null,
    buses: null,
    builtFor: 0,
    gestureBound: false,
    disposed: false,
    sources: new Set(),
    oneShots: new Set(),
    listenerPos: new THREE.Vector3(),
    prevListenerPos: new THREE.Vector3(),
    listenerVel: new THREE.Vector3(),
    camRight: new THREE.Vector3(1, 0, 0),
    hasListener: false,
    spatial: { pan: 0, doppler: 1, atten: 1, dist: 0 }
  };

  const state = {
    built: false,
    buildId: 0,
    scene: null,
    group: null,
    time: 0,
    track: null,
    karts: [],
    playerKart: null,
    playerRiding: false,
    barriers: [],
    bumpCooldown: 0,
    bumpPos: new THREE.Vector3(),
    coaster: null,
    parachute: null,
    tiltAWhirl: null,
    ferrisWheel: null,
    merryGoRound: null,
    lastRide: null,
    calliope: null,
    fireworks: null,
    parkFloods: null,
    debug: { spatial: {} },
    missionKartActive: false,
    missionKartAggro: false,
    missionKartControl: null,
    disposed: false
  };

  function makeNoiseBuffer(ctx, pink) {
    const len = Math.floor(ctx.sampleRate * 2.0);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      if (!pink) { data[i] = white; continue; }
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buf;
  }

  function trackSource(node) {
    if (!node) return node;
    AUDIO.sources.add(node);
    const old = node.onended;
    node.onended = function () {
      try { if (old) old.call(node); } catch (e) {}
      AUDIO.sources.delete(node);
      AUDIO.oneShots.delete(node);
      try { node.disconnect(); } catch (e) {}
    };
    return node;
  }
  function trackOneShot(node) {
    trackSource(node);
    AUDIO.oneShots.add(node);
    return node;
  }

  function createBus(ctx) {
    const panner = ctx.createStereoPanner();
    panner.pan.value = 0;
    const input = ctx.createGain();
    input.gain.value = 1;
    input.connect(panner);
    panner.connect(AUDIO.master);
    return { panner: panner, input: input };
  }
  function setPan(panner, pan, now) {
    if (!panner) return;
    const v = clamp(pan, -0.92, 0.92);
    try {
      if (panner.pan.setTargetAtTime) panner.pan.setTargetAtTime(v, now, 0.03);
      else panner.pan.value = v;
    } catch (e) { try { panner.pan.value = v; } catch (e2) {} }
  }
  function setGain(node, value, now, tc) {
    if (!node) return;
    const v = Math.max(0, isFinite(value) ? value : 0);
    try {
      if (node.gain.setTargetAtTime) node.gain.setTargetAtTime(v, now, tc == null ? 0.05 : tc);
      else node.gain.value = v;
    } catch (e) { try { node.gain.value = v; } catch (e2) {} }
  }
  function setParam(node, value, now, tc) {
    if (!node) return;
    const v = isFinite(value) ? value : 0;
    try {
      if (node.setTargetAtTime) node.setTargetAtTime(v, now, tc == null ? 0.04 : tc);
      else node.value = v;
    } catch (e) { try { node.value = v; } catch (e2) {} }
  }
  function loopNoise(ctx, buffer, type, freq, q) {
    const src = ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq;
    if (q != null) f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f); f.connect(g);
    src.start();
    trackSource(src);
    return { src: src, filter: f, gain: g };
  }

  function createKartAudio(k) {
    const ctx = AUDIO.ctx;
    const bus = createBus(ctx);
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass'; engFilter.frequency.value = 260; engFilter.Q.value = 3.4;
    const engGain = ctx.createGain(); engGain.gain.value = 0;
    engFilter.connect(engGain); engGain.connect(bus.input);
    const osc1 = ctx.createOscillator(); osc1.type = 'sawtooth'; osc1.frequency.value = 45;
    const osc2 = ctx.createOscillator(); osc2.type = 'square'; osc2.frequency.value = 22.5;
    osc1.connect(engFilter); osc2.connect(engFilter);
    osc1.start(); osc2.start();
    trackSource(osc1); trackSource(osc2);
    const noise = ctx.createBufferSource();
    noise.buffer = AUDIO.noiseWhite; noise.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1250; bp.Q.value = 6.5;
    const scrGain = ctx.createGain(); scrGain.gain.value = 0;
    noise.connect(bp); bp.connect(scrGain); scrGain.connect(bus.input);
    noise.start(); trackSource(noise);
    k.audio = {
      bus: bus, panner: bus.panner, input: bus.input,
      osc1: osc1, osc2: osc2, engFilter: engFilter, engGain: engGain,
      noise: noise, bp: bp, scrGain: scrGain
    };
  }

  function createCoasterAudio() {
    const ctx = AUDIO.ctx;
    const bus = createBus(ctx);
    const clickNoise = loopNoise(ctx, AUDIO.noiseWhite, 'bandpass', 2000, 7.5);
    const ping = ctx.createOscillator(); ping.type = 'triangle'; ping.frequency.value = 140;
    const pingGain = ctx.createGain(); pingGain.gain.value = 0;
    ping.connect(pingGain); pingGain.connect(bus.input); ping.start(); trackSource(ping);
    const wind = loopNoise(ctx, AUDIO.noisePink, 'bandpass', 520, 1.1);
    const rumble = loopNoise(ctx, AUDIO.noisePink, 'lowpass', 65, 0.7);
    clickNoise.gain.connect(bus.input);
    wind.gain.connect(bus.input);
    rumble.gain.connect(bus.input);
    return {
      bus: bus, panner: bus.panner, input: bus.input,
      clickNoise: clickNoise, ping: ping, pingGain: pingGain,
      wind: wind, rumble: rumble, clickAcc: 0
    };
  }

  function createParachuteAudio() {
    const ctx = AUDIO.ctx;
    const bus = createBus(ctx);
    const hiss = loopNoise(ctx, AUDIO.noiseWhite, 'highpass', 3100, 0.7);
    hiss.gain.connect(bus.input);
    return { bus: bus, panner: bus.panner, input: bus.input, hiss: hiss };
  }

  function createCalliopeAudio() {
    const ctx = AUDIO.ctx;
    const bus = createBus(ctx);
    const toneGain = ctx.createGain(); toneGain.gain.value = 0;
    toneGain.connect(bus.input);
    const oscA = ctx.createOscillator(); oscA.type = 'square'; oscA.frequency.value = 523.25;
    const oscB = ctx.createOscillator(); oscB.type = 'triangle'; oscB.frequency.value = 1046.5;
    oscA.connect(toneGain); oscB.connect(toneGain);
    oscA.start(); oscB.start(); trackSource(oscA); trackSource(oscB);
    return {
      bus: bus, panner: bus.panner, input: bus.input,
      toneGain: toneGain, oscA: oscA, oscB: oscB,
      stepAcc: 0, stepIndex: 0, baseFreq: 523.25
    };
  }

  function createFireworksAudio() {
    const ctx = AUDIO.ctx;
    const bus = createBus(ctx);
    return { bus: bus, panner: bus.panner, input: bus.input };
  }

  function disposeAudioBuses() {
    if (!AUDIO.buses) return;
    try {
      if (AUDIO.buses.chimePanner) AUDIO.buses.chimePanner.disconnect();
      if (AUDIO.buses.coaster) {
        const c = AUDIO.buses.coaster;
        [c.clickNoise.gain, c.pingGain, c.wind.gain, c.rumble.gain].forEach(function (n) { try { n.disconnect(); } catch (e) {} });
        try { c.ping.disconnect(); } catch (e) {}
        try { c.panner.disconnect(); } catch (e) {}
        try { c.input.disconnect(); } catch (e) {}
      }
      if (AUDIO.buses.parachute) {
        try { AUDIO.buses.parachute.hiss.gain.disconnect(); } catch (e) {}
        try { AUDIO.buses.parachute.panner.disconnect(); } catch (e) {}
      }
      if (AUDIO.buses.calliope) {
        try { AUDIO.buses.calliope.toneGain.disconnect(); } catch (e) {}
        try { AUDIO.buses.calliope.oscA.disconnect(); } catch (e) {}
        try { AUDIO.buses.calliope.oscB.disconnect(); } catch (e) {}
        try { AUDIO.buses.calliope.panner.disconnect(); } catch (e) {}
      }
      if (AUDIO.buses.fireworks) {
        try { AUDIO.buses.fireworks.panner.disconnect(); } catch (e) {}
      }
      if (AUDIO.buses.bump) {
        try { AUDIO.buses.bump.panner.disconnect(); } catch (e) {}
      }
      if (AUDIO.buses.karts) {
        AUDIO.buses.karts.forEach(function (a) {
          if (!a) return;
          try { a.osc1.stop(); } catch (e) {}
          try { a.osc2.stop(); } catch (e) {}
          try { a.noise.stop(); } catch (e) {}
          [a.panner, a.input, a.osc1, a.osc2, a.noise, a.engFilter, a.engGain, a.bp, a.scrGain].forEach(function (n) {
            try { if (n && n.disconnect) n.disconnect(); } catch (e) {}
          });
        });
      }
    } catch (e) {}
    AUDIO.sources.forEach(function (s) { try { if (s.stop) s.stop(); } catch (e) {} try { s.disconnect(); } catch (e) {} });
    AUDIO.sources.clear();
    AUDIO.oneShots.clear();
    AUDIO.buses = null;
    AUDIO.builtFor = 0;
  }

  function ensureAudioBuses() {
    if (!AUDIO.ctx || !state.built) return;
    if (AUDIO.buses && AUDIO.builtFor === state.buildId) return;
    disposeAudioBuses();
    const buses = {
      karts: [],
      coaster: createCoasterAudio(),
      parachute: createParachuteAudio(),
      calliope: createCalliopeAudio(),
      fireworks: createFireworksAudio(),
      bump: createBus(AUDIO.ctx),
      chimePanner: AUDIO.ctx.createStereoPanner()
    };
    buses.chimePanner.pan.value = 0;
    buses.chimePanner.connect(AUDIO.master);
    for (let i = 0; i < state.karts.length; i++) {
      createKartAudio(state.karts[i]);
      buses.karts.push(state.karts[i].audio);
    }
    AUDIO.buses = buses;
    AUDIO.builtFor = state.buildId;
    applyAudioToNodes(true);
  }

  function ensureAudio() {
    if (state.disposed || AUDIO.disposed) return null;
    if (AUDIO.ctx) {
      if (AUDIO.ctx.state === 'suspended') {
        try { const p = AUDIO.ctx.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
      }
      return AUDIO.ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      const ctx = new AC();
      AUDIO.ctx = ctx;
      AUDIO.master = ctx.createGain();
      AUDIO.master.gain.value = 0.72;
      AUDIO.master.connect(ctx.destination);
      AUDIO.noiseWhite = makeNoiseBuffer(ctx, false);
      AUDIO.noisePink = makeNoiseBuffer(ctx, true);
      if (ctx.state === 'suspended') {
        try { const p = ctx.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
      }
      ensureAudioBuses();
      return ctx;
    } catch (e) {
      AUDIO.ctx = null;
      return null;
    }
  }
  function onUserGesture() { ensureAudio(); }
  function bindGestures() {
    if (AUDIO.gestureBound || typeof window === 'undefined') return;
    AUDIO.gestureBound = true;
    window.addEventListener('keydown', onUserGesture, { passive: true });
    window.addEventListener('pointerdown', onUserGesture, { passive: true });
  }
  function unbindGestures() {
    if (!AUDIO.gestureBound || typeof window === 'undefined') return;
    window.removeEventListener('keydown', onUserGesture);
    window.removeEventListener('pointerdown', onUserGesture);
    AUDIO.gestureBound = false;
  }
  function disposeAudio() {
    disposeAudioBuses();
    if (AUDIO.ctx) {
      try { if (AUDIO.master) AUDIO.master.disconnect(); } catch (e) {}
      try { const p = AUDIO.ctx.close(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
      AUDIO.ctx = null;
    }
    AUDIO.master = null;
    AUDIO.noiseWhite = null;
    AUDIO.noisePink = null;
    AUDIO.hasListener = false;
    AUDIO.disposed = true;
    if (state.ferrisWheel && state.ferrisWheel.disposeAudio) {
      try { state.ferrisWheel.disposeAudio(); } catch (e) {}
    }
    unbindGestures();
  }
  bindGestures();

  function applyAudioToNodes(initial) {
    if (!AUDIO.ctx || !AUDIO.buses) return;
    const now = AUDIO.ctx.currentTime;
    const tc = initial ? 0.01 : 0.05;
    const buses = AUDIO.buses;
    try {
      buses.coaster.bus.input.gain.setTargetAtTime(0, now, tc);
      buses.parachute.bus.input.gain.setTargetAtTime(0, now, tc);
      buses.calliope.bus.input.gain.setTargetAtTime(0, now, tc);
      buses.fireworks.bus.input.gain.setTargetAtTime(0, now, tc);
      buses.bump.input.gain.setTargetAtTime(0, now, tc);
      buses.karts.forEach(function (a) {
        if (!a) return;
        a.input.gain.setTargetAtTime(0, now, tc);
        a.engGain.gain.setTargetAtTime(0, now, tc);
        a.scrGain.gain.setTargetAtTime(0, now, tc);
      });
    } catch (e) {}
  }

  /* ---------- spatial audio math ---------- */
  function computeSpatial(srcPos, prevPos, dt, seated) {
    const out = AUDIO.spatial;
    if (seated) {
      out.pan = 0; out.doppler = 1; out.atten = 1; out.dist = 0;
      return out;
    }
    const lx = AUDIO.listenerPos.x, ly = AUDIO.listenerPos.y, lz = AUDIO.listenerPos.z;
    const dx = srcPos.x - lx, dy = srcPos.y - ly, dz = srcPos.z - lz;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    out.dist = dist;
    let svx = 0, svy = 0, svz = 0;
    if (dt > 1e-4 && prevPos) {
      svx = (srcPos.x - prevPos.x) / dt;
      svy = (srcPos.y - prevPos.y) / dt;
      svz = (srcPos.z - prevPos.z) / dt;
      const sp = Math.hypot(svx, svy, svz);
      if (sp > 70) { svx = 0; svy = 0; svz = 0; }
    }
    let nx = 0, ny = 0, nz = 0;
    if (dist > 1e-4) { nx = dx / dist; ny = dy / dist; nz = dz / dist; }
    const vRel = (AUDIO.listenerVel.x - svx) * nx +
      (AUDIO.listenerVel.y - svy) * ny +
      (AUDIO.listenerVel.z - svz) * nz;
    out.doppler = clamp(SPEED_OF_SOUND / (SPEED_OF_SOUND - vRel), 0.72, 1.38);
    const hd = Math.hypot(dx, dz);
    if (hd > 1e-4) {
      out.pan = clamp((dx / hd) * AUDIO.camRight.x + (dz / hd) * AUDIO.camRight.z, -0.92, 0.92);
    } else {
      out.pan = 0;
    }
    const a = clamp(1 - dist / MAX_AUDIO_DIST, 0, 1);
    out.atten = a * a;
    return out;
  }

  /* ---------- one-shot sounds ---------- */
  function playLapChime(finalLap) {
    if (!AUDIO.ctx || !AUDIO.buses) return;
    const ctx = AUDIO.ctx;
    const now = ctx.currentTime;
    const notes = finalLap
      ? [523.25, 659.25, 783.99, 1046.50, 1318.51]
      : [523.25, 659.25, 783.99, 1046.50];
    notes.forEach(function (freq, i) {
      const start = now + i * (finalLap ? 0.105 : 0.085);
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, start);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(finalLap ? 0.13 : 0.1, start + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, start + (finalLap ? 0.24 : 0.2));
      osc.connect(g); g.connect(AUDIO.buses.chimePanner);
      osc.start(start); osc.stop(start + 0.28);
      trackOneShot(osc);
    });
  }
  function playTireBump(x, z) {
    if (!AUDIO.ctx || !AUDIO.buses) return;
    const ctx = AUDIO.ctx;
    const now = ctx.currentTime;
    const inGain = AUDIO.buses.bump.input;
    // low-pass thump
    const thumpOsc = ctx.createOscillator();
    thumpOsc.type = 'sine';
    thumpOsc.frequency.setValueAtTime(86, now);
    thumpOsc.frequency.exponentialRampToValueAtTime(38, now + 0.16);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 240; lp.Q.value = 1.2;
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.0001, now);
    tg.gain.exponentialRampToValueAtTime(0.34, now + 0.008);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    thumpOsc.connect(lp); lp.connect(tg); tg.connect(inGain);
    thumpOsc.start(now); thumpOsc.stop(now + 0.22);
    trackOneShot(thumpOsc);
    // brief rubber squeak
    const squeak = ctx.createBufferSource();
    squeak.buffer = AUDIO.noiseWhite;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1750, now);
    bp.frequency.exponentialRampToValueAtTime(1080, now + 0.12);
    bp.Q.value = 4.6;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.exponentialRampToValueAtTime(0.16, now + 0.006);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    squeak.connect(bp); bp.connect(sg); sg.connect(inGain);
    squeak.start(now); squeak.stop(now + 0.16);
    trackOneShot(squeak);
    state.bumpPos.set(x, groundAt(x, z) + 0.6, z);
  }
  function playFireworkBoom(x, y, z) {
    state.fireworks.audioPos.set(x, y, z);
    if (!AUDIO.ctx || !AUDIO.buses) return;
    const ctx = AUDIO.ctx;
    const now = ctx.currentTime;
    const inGain = AUDIO.buses.fireworks.input;
    // boom
    const boom = ctx.createBufferSource();
    boom.buffer = AUDIO.noisePink;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(180, now);
    lp.frequency.exponentialRampToValueAtTime(65, now + 0.45);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.0001, now);
    bg.gain.exponentialRampToValueAtTime(0.5, now + 0.025);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
    boom.connect(lp); lp.connect(bg); bg.connect(inGain);
    boom.start(now); boom.stop(now + 0.7);
    trackOneShot(boom);
    // low sine punch
    const punch = ctx.createOscillator();
    punch.type = 'sine';
    punch.frequency.setValueAtTime(62, now);
    punch.frequency.exponentialRampToValueAtTime(32, now + 0.3);
    const pg = ctx.createGain();
    pg.gain.setValueAtTime(0.0001, now);
    pg.gain.exponentialRampToValueAtTime(0.3, now + 0.02);
    pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    punch.connect(pg); pg.connect(inGain);
    punch.start(now); punch.stop(now + 0.45);
    trackOneShot(punch);
    // high crackle
    const crack = ctx.createBufferSource();
    crack.buffer = AUDIO.noiseWhite;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 2600; hp.Q.value = 0.8;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.0001, now);
    cg.gain.exponentialRampToValueAtTime(0.12, now + 0.005);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    crack.connect(hp); hp.connect(cg); cg.connect(inGain);
    crack.start(now); crack.stop(now + 0.3);
    trackOneShot(crack);
  }
  function triggerCoasterClick(bus, doppler, liftVol) {
    const ctx = AUDIO.ctx;
    const now = ctx.currentTime;
    try {
      bus.clickNoise.gain.gain.cancelScheduledValues(now);
      bus.clickNoise.gain.gain.setValueAtTime(Math.max(0.0001, 0.45 * liftVol), now);
      bus.clickNoise.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.034);
      bus.pingGain.gain.cancelScheduledValues(now);
      bus.pingGain.gain.setValueAtTime(Math.max(0.0001, 0.2 * liftVol), now);
      bus.pingGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      setParam(bus.clickNoise.filter.frequency, clamp(2000 * doppler, 1200, 3200), now, 0.01);
      setParam(bus.ping.frequency, clamp(140 * doppler, 80, 240), now, 0.01);
    } catch (e) {}
  }

  /* ---------- geometry helpers ---------- */
  function sampleArrays(track, u, outPos, outTan) {
    const n = track.n;
    let uu = u % 1;
    if (uu < 0) uu += 1;
    const f = uu * n;
    const i = Math.floor(f) % n;
    const i1 = (i + 1) % n;
    const t = f - Math.floor(f);
    const a = track.pts[i], b = track.pts[i1];
    if (outPos) outPos.set(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
    if (outTan) {
      const ta = track.tan[i], tb = track.tan[i1];
      outTan.set(lerp(ta.x, tb.x, t), lerp(ta.y, tb.y, t), lerp(ta.z, tb.z, t));
      if (outTan.lengthSq() > 1e-8) outTan.normalize();
    }
  }
  function findLiftRange(pts, n) {
    let bestGain = 0, bestStart = 0, bestEnd = 0;
    for (let s = 0; s < n; s += 4) {
      const y0 = pts[s].y;
      let peak = y0, peakIdx = s;
      for (let k = 1; k < Math.floor(n * 0.34); k++) {
        const idx = (s + k) % n;
        const y = pts[idx].y;
        if (y > peak) { peak = y; peakIdx = idx; }
        else if (y < peak - 2.2) break;
      }
      const gain = peak - y0;
      if (gain > bestGain) { bestGain = gain; bestStart = s; bestEnd = peakIdx; }
    }
    if (bestGain < 1.0) return { t0: 0.05, t1: 0.25, climb: 1 };
    let t0 = bestStart / n, t1 = bestEnd / n;
    if (t1 < t0) t1 += 1;
    return { t0: t0, t1: t1, climb: bestGain };
  }
  function uInLift(u, lift) {
    let uu = u;
    if (lift.t1 > 1 && uu < lift.t0) uu += 1;
    return uu >= lift.t0 && uu <= lift.t1;
  }

  function makeSign(parent, text, w, h, x, y, z, yaw, opts) {
    opts = opts || {};
    const tex = textures().signSmall(text, opts.bg, opts.fg, opts.tw || 256, opts.th || 64);
    const mat = basic(0xffffff, { map: tex, side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z);
    m.rotation.y = yaw || 0;
    parent.add(m);
    if (opts.back !== false) {
      const back = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.16, h + 0.16),
        lam(opts.frame == null ? 0x231d1a : opts.frame));
      back.position.set(x, y, z);
      back.rotation.y = (yaw || 0) + Math.PI;
      parent.add(back);
    }
    return m;
  }

  /* ---------- building the park ---------- */
  function build(scene) {
    if (!scene) scene = CC.Game && CC.Game.scene;
    if (!scene) return null;
    if (state.ferrisWheel && state.ferrisWheel.disposeAudio) state.ferrisWheel.disposeAudio();
    if (state.group && state.group.parent) state.group.parent.remove(state.group);
    const D = CC.Details = CC.Details || {};
    state.buildId++;
    state.built = false;
    state.scene = scene;
    state.time = 0;
    state.karts.length = 0;
    state.playerKart = null;
    state.playerRiding = false;
    state.barriers.length = 0;
    state.bumpCooldown = 0;
    state.tiltAWhirl = null;
    state.ferrisWheel = null;
    state.merryGoRound = null;
    state.lastRide = null;
    state.parkFloods = null;
    state.debug = { spatial: {} };
    state.missionKartActive = false;
    state.missionKartAggro = false;
    state.missionKartControl = null;
    state.disposed = false;
    AUDIO.disposed = false;
    if (!AUDIO.gestureBound) bindGestures();

    const T = textures();
    // Shared materials (PSX flat shaded, nearest-filtered textures).
    const M = {
      ground: lam(0xffffff, { map: T.concrete }),
      asphalt: lam(0xffffff, { map: T.asphalt }),
      concrete: lam(0xffffff, { map: T.concrete }),
      steel: lam(0xb7c0c3),
      paleSteel: lam(0xe1e7e6),
      darkSteel: lam(0x3c4348),
      dark: lam(0x25292c),
      black: lam(0x121416),
      red: lam(0xc73d36),
      redDark: lam(0x7e2928),
      cream: lam(0xe8dcc0),
      gold: lam(0xd4a83a, { emissive: 0x2a1c05 }),
      wood: lam(0x7a5a3c),
      woodDark: lam(0x4c3728),
      olive: lam(0x52604a),
      tire: lam(0x1b1d1f),
      canvas: lam(0xffffff, { map: T.stripes }),
      checker: new THREE.MeshBasicMaterial({ map: T.checker }),
      signFace: null
    };
    const bulbMats = [0xff5a66, 0xffd166, 0x6be08e, 0x6ab8ff, 0xff8ad8].map(function (c) {
      return basic(c, { fog: false });
    });

    const g = new THREE.Group();
    g.name = 'AmusementParkPSX';
    scene.add(g);
    state.group = g;

    if (D) {
      D.amusementVendorNames = [];
      D.rideStations.length = 0;
      D.rideSeats = D.rideSeats || {};
      D.rideSeats.goKart = [];
      D.rideSeats.coaster = [];
      D.rideSeats.parachute = [];
      D.rideSeats.tiltAWhirl = [];
      D.rideSeats.ferrisWheel = [];
      D.rideSeats.merryGoRound = [];
      D.rideSeats.ferris = [];
      D.rideSeats.carousel = [];
      D.ferrisWheel = null;
      D.carousel = null;
      D.carouselHorses = [];
      D.coasterCurve = null;
      D.coasterCars = [];
      D.coasterPhase = 0;
      D.rideBulbMats = [];
      D.rideStations.length = 0;
    }

    /* ---- park ground, road approach path and gate arch ---- */
    const ground = conformPlane(PARK.x1 - PARK.x0 - 2, PARK.z1 - PARK.z0 - 2, 16, 18,
      (PARK.x0 + PARK.x1) * 0.5, (PARK.z0 + PARK.z1) * 0.5, M.ground, 0.055);
    ground.material.map.repeat.set(12, 13);
    g.add(ground);

    // The road connecting the gate to North Cross is a real road definition
    // (Amusement Park Road, injected in MapEditsRuntime) so the terrain
    // flattening, asphalt ribbon, lane paint, guardrails and junction signals
    // all line up with the main road.
    // Small concrete entry apron just inside the gate.
    const apron = conformPlane(18, 18, 4, 4, -226, PARK.gateZ, M.concrete, 0.075);
    g.add(apron);

    // Perimeter fence with a wide gate opening facing the road (east).
    function fenceRun(ax, az, bx, bz, gapOpts) {
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.5) return;
      const dx = (bx - ax) / len, dz = (bz - az) / len;
      const posts = Math.max(1, Math.round(len / 4.2));
      const gapCx = gapOpts && gapOpts.gapCx;
      const gapHalf = gapOpts && gapOpts.gapHalf;
      const kept = [];
      for (let i = 0; i <= posts; i++) {
        const t = i / posts, x = ax + dx * len * t, z = az + dz * len * t;
        if (gapCx != null && Math.abs(x - gapCx) < gapHalf) { kept[i] = null; continue; }
        if (kartTrackClearance(x, z) < KART_FENCE_CLEARANCE) { kept[i] = null; continue; }
        const y = groundAt(x, z);
        box(g, 0.22, 1.85, 0.22, M.darkSteel, x, y + 0.92, z);
        box(g, 0.32, 0.16, 0.32, M.gold, x, y + 1.88, z);
        if (CC.World && CC.World.obstacles) {
          CC.World.obstacles.push({ x: x, z: z, r: 0.34, type: 'park_fence' });
        }
        kept[i] = { x: x, z: z, y: y };
      }
      if (true) {
        for (let i = 0; i < posts; i++) {
          const a = kept[i], b = kept[i + 1];
          if (!a || !b) continue;
          // Drop any rail whose span still clips the circuit footprint.
          const mx = (a.x + b.x) * 0.5, mz = (a.z + b.z) * 0.5;
          if (kartTrackClearance(mx, mz) < KART_FENCE_CLEARANCE) continue;
          [0.68, 1.24].forEach(function (h) {
            beamBetween(g, new THREE.Vector3(a.x, a.y + h, a.z),
              new THREE.Vector3(b.x, b.y + h, b.z), 0.065, M.cream, 5);
          });
        }
      }
    }
    fenceRun(PARK.x0, PARK.z0, PARK.x1, PARK.z0);
    fenceRun(PARK.x0, PARK.z1, PARK.x1, PARK.z1,
      { gapCx: KART_GAP.x, gapHalf: KART_GAP.fenceHalf });
    fenceRun(PARK.x0, PARK.z0, PARK.x0, PARK.z1);
    fenceRun(PARK.x1, PARK.z0, PARK.x1, PARK.gateZ - 5.5);
    fenceRun(PARK.x1, PARK.gateZ + 5.5, PARK.x1, PARK.z1);

    // Gate arch — front faces the road (+X); the boardwalk is behind the park.
    const gateX = PARK.x1, gateZ = PARK.gateZ;
    [-5.5, 5.5].forEach(function (dz) {
      const z = gateZ + dz;
      const y = groundAt(gateX, z);
      box(g, 1.0, 8.2, 1.0, M.redDark, gateX, y + 4.1, z);
      box(g, 1.3, 0.35, 1.3, M.gold, gateX, y + 8.25, z);
      box(g, 0.55, 0.7, 0.55, bulbMats[1], gateX + 0.55, y + 7.5, z);
    });
    const gy = groundAt(gateX, gateZ);
    box(g, 0.95, 0.95, 12.2, M.red, gateX, gy + 8.0, gateZ);
    box(g, 1.15, 0.22, 12.8, M.gold, gateX, gy + 8.48, gateZ);
    const gateSign = new THREE.Mesh(new THREE.PlaneGeometry(9.8, 2.45),
      basic(0xffffff, { map: T.sign, side: THREE.DoubleSide }));
    gateSign.position.set(gateX + 0.56, gy + 9.35, gateZ);
    gateSign.rotation.y = Math.PI / 2;
    g.add(gateSign);
    for (let i = 0; i < 10; i++) {
      const z = gateZ - 5.2 + i * (10.4 / 9);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 4), bulbMats[i % bulbMats.length]);
      b.position.set(gateX + 0.65, gy + 8.52, z);
      g.add(b);
    }
    // low ticket sign inside the gate (no building)
    const shortSign = makeSign(g, 'GO-KARTS  •  COASTER  •  PARACHUTE JUMP', 7.2, 1.1,
      gateX - 2.2, gy + 3.3, gateZ + 7.4, Math.PI / 2, { frame: 0x3b2a1d });

    /* ---- connector roadside: guardrails and wildflower rows ---- */
    (function buildConnectorRoadside() {
      const railMat = lam(0xaeb7bb);
      const railPostMat = lam(0x6c757a);
      const x0 = -211.0, x1 = -181.0;
      const railLat = 6.72;
      const postCount = 11;
      for (const side of [-1, 1]) {
        const z = gateZ + side * railLat;
        const ys = [];
        for (let i = 0; i < postCount; i++) {
          const x = x0 + (x1 - x0) * (i / (postCount - 1));
          const y = groundAt(x, z);
          ys.push(y);
          cyl(g, 0.075, 0.095, 1.0, 6, railPostMat, x, y + 0.5, z);
          box(g, 0.16, 0.1, 0.16, railMat, x, y + 1.01, z);
        }
        for (let i = 0; i < postCount - 1; i++) {
          const xa = x0 + (x1 - x0) * (i / (postCount - 1));
          const xb = x0 + (x1 - x0) * ((i + 1) / (postCount - 1));
          const ya = ys[i], yb = ys[i + 1];
          [0.52, 0.84].forEach(function (h) {
            beamBetween(g, new THREE.Vector3(xa, ya + h, z),
              new THREE.Vector3(xb, yb + h, z), 0.065, railMat, 6);
          });
          const n = Math.max(1, Math.ceil((xb - xa) / 1.25));
          for (let k = 0; k <= n; k++) {
            const u = k / n;
            if (CC.World && CC.World.obstacles) {
              CC.World.obstacles.push({
                x: xa + (xb - xa) * u, z: z, r: 0.42, type: 'guardrail',
                y: ya + (yb - ya) * u
              });
            }
          }
        }
        // A dense row of colourful wildflowers just outside each guardrail.
        const flowerXf = [], flowerCols = [], stemXf = [];
        const palette = [0xff5d7a, 0xffd35c, 0xffffff, 0xd58cff, 0xff8a3d, 0x7fc8ff];
        let seed = 4247 + side * 97;
        function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
        for (let x = x0 - 0.6; x <= x1 + 0.6; x += 0.48) {
          const fx = x + (rnd() - 0.5) * 0.3;
          const lat = railLat + 0.55 + rnd() * 0.65;
          const fz = gateZ + side * lat;
          const y = groundAt(fx, fz);
          if (y < -0.2) continue;
          const hgt = 0.28 + rnd() * 0.22;
          stemXf.push({ x: fx, y: y + hgt * 0.5, z: fz, h: hgt });
          flowerXf.push({ x: fx, y: y + hgt + 0.08, z: fz,
            s: 0.15 + rnd() * 0.12, ry: rnd() * 6.28 });
          flowerCols.push(palette[Math.floor(rnd() * palette.length)]);
        }
        if (stemXf.length) {
          const dummy = new THREE.Object3D();
          const stemMesh = new THREE.InstancedMesh(
            new THREE.CylinderGeometry(0.025, 0.035, 1, 4), lam(0x3f7a3d), stemXf.length);
          stemXf.forEach(function (f, i) {
            dummy.position.set(f.x, f.y, f.z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, f.h, 1);
            dummy.updateMatrix();
            stemMesh.setMatrixAt(i, dummy.matrix);
          });
          stemMesh.instanceMatrix.needsUpdate = true;
          g.add(stemMesh);
          const bloomMesh = new THREE.InstancedMesh(
            new THREE.IcosahedronGeometry(1, 0),
            new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }),
            flowerXf.length);
          const col = new THREE.Color();
          flowerXf.forEach(function (f, i) {
            dummy.position.set(f.x, f.y, f.z);
            dummy.rotation.set(0, f.ry, 0);
            dummy.scale.setScalar(f.s);
            dummy.updateMatrix();
            bloomMesh.setMatrixAt(i, dummy.matrix);
            col.setHex(flowerCols[i]);
            bloomMesh.setColorAt(i, col);
          });
          bloomMesh.instanceMatrix.needsUpdate = true;
          if (bloomMesh.instanceColor) bloomMesh.instanceColor.needsUpdate = true;
          g.add(bloomMesh);
        }
      }
    })();

    /* ---- lighting / midway lamps ---- */
    const lampSpots = [[-232, -261], [-230, -238], [-263, -251], [-292, -248], [-278, -272], [-250, -286], [-225, -282]];
    lampSpots.forEach(function (sp) {
      const y = groundAt(sp[0], sp[1]);
      cyl(g, 0.09, 0.13, 4.7, 6, M.darkSteel, sp[0], y + 2.35, sp[1]);
      box(g, 0.55, 0.42, 0.55, M.darkSteel, sp[0], y + 4.75, sp[1]);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.23, 7, 5), bulbMats[(sp[0] * 3 + sp[1]) & 1 ? 1 : 3]);
      bulb.position.set(sp[0], y + 4.52, sp[1]);
      g.add(bulb);
    });

    /* ---- Go-Kart circuit ---- */
    function buildGoKarts() {
      const TRACK_PTS = KART_TRACK_POINTS.map(function (p) {
        return new THREE.Vector3(p[0], 0, p[1]);
      });
      const curve = new THREE.CatmullRomCurve3(TRACK_PTS, true, 'catmullrom', 0.5);
      const n = 240;
      const pts = [], tan = [], curv = [], rights = [];
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const p = curve.getPointAt(u);
        p.y = groundAt(p.x, p.z) + 0.11;
        pts.push(p);
        const t = curve.getTangentAt(u);
        tan.push(t);
        const rv = new THREE.Vector3(t.z, 0, -t.x).normalize();
        rights.push(rv);
      }
      for (let i = 0; i < n; i++) {
        const a = tan[i], b = tan[(i + 1) % n];
        const cross = a.x * b.z - a.z * b.x;
        curv.push(Math.asin(clamp(cross, -1, 1)));
      }
      const track = {
        curve: curve, n: n, pts: pts, tan: tan, rights: rights, curv: curv,
        length: curve.getLength(), half: TRACK_HALF
      };
      state.track = track;
      // asphalt ribbon
      const ribbonPos = [], ribbonUv = [], ribbonIdx = [];
      const nRib = 180;
      const seen = [];
      for (let i = 0; i < nRib; i++) {
        const u = i / nRib;
        const p = new THREE.Vector3(), t = new THREE.Vector3(), r = new THREE.Vector3();
        sampleArrays(track, u, p, t);
        r.set(t.z, 0, -t.x).normalize();
        const lx = p.x - r.x * TRACK_HALF, lz = p.z - r.z * TRACK_HALF;
        const rx = p.x + r.x * TRACK_HALF, rz = p.z + r.z * TRACK_HALF;
        ribbonPos.push(lx, groundAt(lx, lz) + 0.09, lz, rx, groundAt(rx, rz) + 0.09, rz);
        const vTile = u * (track.length / 8);
        ribbonUv.push(0, vTile, 1, vTile);
        const seenNow = [lx, lz, rx, rz];
        seen.push(seenNow);
      }
      for (let i = 0; i < nRib; i++) {
        const i1 = (i + 1) % nRib;
        const a = i * 2, b = i * 2 + 1, c = i1 * 2, d = i1 * 2 + 1;
        ribbonIdx.push(a, b, c, b, d, c);
      }
      const trackGeo = new THREE.BufferGeometry();
      trackGeo.setAttribute('position', new THREE.Float32BufferAttribute(ribbonPos, 3));
      trackGeo.setAttribute('uv', new THREE.Float32BufferAttribute(ribbonUv, 2));
      trackGeo.setIndex(ribbonIdx);
      trackGeo.computeVertexNormals();
      // Use the same worn aggregate asphalt as every street (plain variant so
      // the circuit gets its own crisp yellow edge lines instead of the
      // street's dashed centre line).
      const roadAsphalt = CC.TextureGenerator && CC.TextureGenerator.asphaltPlain
        ? CC.TextureGenerator.asphaltPlain() : T.asphalt;
      const trackMat = CC.TextureGenerator && CC.TextureGenerator.asphaltPlain
        ? new THREE.MeshStandardMaterial({
          color: 0xffffff, map: roadAsphalt, roughness: 0.96, metalness: 0,
          side: THREE.DoubleSide
        })
        : lam(0xffffff, { map: roadAsphalt, side: THREE.DoubleSide });
      const trackMesh = new THREE.Mesh(trackGeo, trackMat);
      trackMesh.receiveShadow = true;
      g.add(trackMesh);

      // Solid yellow edge lines on both sides of the go-kart ribbon.
      {
        const lineMat = new THREE.MeshLambertMaterial({
          color: 0xe8bd32, side: THREE.DoubleSide
        });
        const lineHalf = 0.12, lineOff = TRACK_HALF - 0.42;
        [-1, 1].forEach(function (side) {
          const lpos = [], lidx = [];
          const lp = new THREE.Vector3(), lt = new THREE.Vector3();
          for (let i = 0; i <= nRib; i++) {
            const u = (i % nRib) / nRib;
            sampleArrays(track, u, lp, lt);
            const rl = Math.hypot(lt.z, lt.x) || 1;
            const nx = lt.z / rl, nz = -lt.x / rl;
            const ix = lp.x + nx * side * (lineOff + lineHalf);
            const iz = lp.z + nz * side * (lineOff + lineHalf);
            const ox = lp.x + nx * side * (lineOff - lineHalf);
            const oz = lp.z + nz * side * (lineOff - lineHalf);
            lpos.push(ix, groundAt(ix, iz) + 0.125, iz,
              ox, groundAt(ox, oz) + 0.125, oz);
          }
          for (let i = 0; i < nRib; i++) {
            const a = i * 2, b = a + 1, c = (i + 1) * 2, d = c + 1;
            lidx.push(a, b, c, b, d, c);
          }
          const lgeo = new THREE.BufferGeometry();
          lgeo.setAttribute('position', new THREE.Float32BufferAttribute(lpos, 3));
          lgeo.setIndex(lidx);
          lgeo.computeVertexNormals();
          const lineMesh = new THREE.Mesh(lgeo, lineMat);
          lineMesh.receiveShadow = true;
          g.add(lineMesh);
        });
      }
      // start / finish checker line + mid checkpoint
      function lineMesh(u, w, len, mat) {
        const p = new THREE.Vector3(), t = new THREE.Vector3();
        sampleArrays(track, u, p, t);
        const l = new THREE.Mesh(new THREE.PlaneGeometry(w, len), mat);
        l.rotation.x = -Math.PI / 2;
        l.rotation.z = -Math.atan2(t.x, t.z);
        l.position.set(p.x, groundAt(p.x, p.z) + 0.115, p.z);
        g.add(l);
        return { mesh: l, p: p.clone(), t: t.clone() };
      }
      lineMesh(0, TRACK_HALF * 2 - 0.5, 1.15, M.checker);
      lineMesh(0.5, TRACK_HALF * 2 - 1.4, 0.55,
        basic(0xffd166, { transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
      // checkpoint arch
      {
        const p = new THREE.Vector3(), t = new THREE.Vector3();
        sampleArrays(track, 0.5, p, t);
        const r = new THREE.Vector3(t.z, 0, -t.x).normalize();
        [-1, 1].forEach(function (side) {
          const x = p.x + r.x * (TRACK_HALF + 0.7) * side;
          const z = p.z + r.z * (TRACK_HALF + 0.7) * side;
          const y = groundAt(x, z);
          box(g, 0.18, 3.6, 0.18, M.red, x, y + 1.8, z);
        });
        const arch = beamBetween(g,
          new THREE.Vector3(p.x - r.x * (TRACK_HALF + 0.7), groundAt(p.x, p.z) + 3.6, p.z - r.z * (TRACK_HALF + 0.7)),
          new THREE.Vector3(p.x + r.x * (TRACK_HALF + 0.7), groundAt(p.x, p.z) + 3.6, p.z + r.z * (TRACK_HALF + 0.7)),
          0.11, M.gold, 6);
        void arch;
      }
      // Continuous three-high tire wall along BOTH edges of the circuit.
      // Stacks are spaced just under one tire diameter apart so the tires
      // touch end-to-end and leave no gap to run off the ribbon.
      const tireGeo = new THREE.TorusGeometry(0.62, 0.2, 5, 10);
      tireGeo.rotateX(Math.PI / 2);
      const tirePositions = [];
      const tireLat = TRACK_HALF + 0.86;
      const sideWalls = { inner: [], outer: [] };
      [-1, 1].forEach(function (side) {
        const sideList = [];
        sideWalls[side === 1 ? 'inner' : 'outer'] = sideList;
        const poly = [];
        for (let i = 0; i < track.n; i++) {
          const p = track.pts[i], r = track.rights[i];
          poly.push([p.x + r.x * side * tireLat, p.z + r.z * side * tireLat]);
        }
        const cum = [0];
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i], b = poly[(i + 1) % poly.length];
          cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
        }
        const total = cum[poly.length];
        const count = Math.max(4, Math.round(total / 1.58));
        const step = total / count;
        let seg = 0;
        for (let k = 0; k < count; k++) {
          const s = k * step;
          while (seg < poly.length - 1 && cum[seg + 1] < s) seg++;
          const a = poly[seg], b = poly[(seg + 1) % poly.length];
          const segLen = (cum[seg + 1] - cum[seg]) || 1;
          const t = clamp((s - cum[seg]) / segLen, 0, 1);
          const x = a[0] + (b[0] - a[0]) * t;
          const z = a[1] + (b[1] - a[1]) * t;
          const y = groundAt(x, z);
          const stack = {
            x: x, z: z, y: y, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]),
            side: side, sideIndex: sideList.length
          };
          tirePositions.push(stack);
          sideList.push(stack);
        }
      });
      // One two-stack-wide opening on the south side (facing the park gate)
      // and a matching opening on the opposite/north side of the loop. Both
      // walls open together: two adjacent inner stacks and two outer stacks.
      let southIdx = 0, southZ = -Infinity, northIdx = 0, northZ = Infinity;
      for (let i = 0; i < track.n; i++) {
        if (track.pts[i].z > southZ) { southZ = track.pts[i].z; southIdx = i; }
        if (track.pts[i].z < northZ) { northZ = track.pts[i].z; northIdx = i; }
      }
      function bestGapAt(anchorIdx) {
        const gapP = track.pts[anchorIdx];
        const gapTan = track.tan[anchorIdx];
        const gapTl = Math.hypot(gapTan.x, gapTan.z) || 1;
        const gapTx = gapTan.x / gapTl, gapTz = gapTan.z / gapTl;
        const gapAlong = gapP.x * gapTx + gapP.z * gapTz;
        function gapCandidates(list) {
          const out = [];
          for (let i = 0; i < list.length; i++) {
            const a = list[i], b = list[(i + 1) % list.length];
            const mx = (a.x + b.x) * 0.5, mz = (a.z + b.z) * 0.5;
            const d = Math.hypot(mx - gapP.x, mz - gapP.z);
            if (d > 16) continue;
            out.push({
              i: i, j: (i + 1) % list.length,
              along: mx * gapTx + mz * gapTz, d: d
            });
          }
          return out;
        }
        const innerPairs = gapCandidates(sideWalls.inner);
        const outerPairs = gapCandidates(sideWalls.outer);
        let bestGap = null;
        for (let oi = 0; oi < outerPairs.length; oi++) {
          for (let ii = 0; ii < innerPairs.length; ii++) {
            const op = outerPairs[oi], ip = innerPairs[ii];
            const align = Math.abs(op.along - ip.along);
            const centre = Math.abs((op.along + ip.along) * 0.5 - gapAlong);
            const score = align * 3 + centre + (op.d + ip.d) * 0.12;
            if (!bestGap || score < bestGap.score) {
              bestGap = { op: op, ip: ip, score: score };
            }
          }
        }
        return bestGap ? { p: gapP, gap: bestGap } : null;
      }
      const removed = new Set();
      const gapList = [];
      [southIdx, northIdx].forEach(function (anchorIdx) {
        const found = bestGapAt(anchorIdx);
        if (!found) return;
        const op = found.gap.op, ip = found.gap.ip;
        removed.add('outer:' + op.i); removed.add('outer:' + op.j);
        removed.add('inner:' + ip.i); removed.add('inner:' + ip.j);
        gapList.push({ x: found.p.x, z: found.p.z });
      });
      const keptTires = tirePositions.filter(function (tp) {
        return !removed.has((tp.side === 1 ? 'inner:' : 'outer:') + tp.sideIndex);
      });
      for (let i = 0; i < keptTires.length; i++) {
        const tp = keptTires[i];
        state.barriers.push({ x: tp.x, z: tp.z, r: 0.86, side: tp.side });
        if (CC.World && CC.World.obstacles) {
          CC.World.obstacles.push({ x: tp.x, z: tp.z, r: 0.9, type: 'tire_barrier', y: tp.y });
        }
      }
      const southGap = gapList[0] || { x: track.pts[southIdx].x, z: track.pts[southIdx].z };
      state.kartGap = {
        x: southGap.x, z: southGap.z,
        gaps: gapList,
        removedOuter: gapList.length * 2,
        removedInner: gapList.length * 2
      };
      const tireMesh = new THREE.InstancedMesh(tireGeo, M.tire, keptTires.length * 3);
      const tireDummy = new THREE.Object3D();
      let ti = 0;
      for (let i = 0; i < keptTires.length; i++) {
        const tp = keptTires[i];
        for (let h = 0; h < 3; h++) {
          tireDummy.position.set(tp.x, tp.y + 0.24 + h * 0.42, tp.z);
          tireDummy.rotation.set(0, tp.yaw + h * 0.7, 0);
          tireDummy.updateMatrix();
          tireMesh.setMatrixAt(ti++, tireDummy.matrix);
        }
      }
      tireMesh.instanceMatrix.needsUpdate = true;
      tireMesh.castShadow = false;
      tireMesh.receiveShadow = true;
      g.add(tireMesh);
      // Karts
      function makeFallbackKart(color, isPlayer, index) {
        const k = new THREE.Group();
        const bodyMat = lam(color);
        const trim = lam(0xf4efdf);
        box(k, 1.35, 0.3, 2.5, bodyMat, 0, 0.48, 0);
        box(k, 1.05, 0.2, 1.25, trim, 0, 0.66, 0.5);
        box(k, 0.95, 0.35, 0.55, bodyMat, 0, 0.78, 0.95);
        box(k, 1.2, 0.45, 0.25, bodyMat, 0, 0.72, -0.85);
        box(k, 0.5, 0.22, 0.5, M.dark, 0, 0.83, -0.35);
        box(k, 0.62, 0.18, 0.12, M.black, 0, 1.08, -0.55);
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 5, 10), M.black);
        wheel.position.set(0, 1.02, 0.22); wheel.rotation.x = -0.55; k.add(wheel);
        [[-0.82, 1.0], [0.82, 1.0], [-0.86, -1.0], [0.86, -1.0]].forEach(function (w) {
          const wh = cyl(k, 0.32, 0.32, 0.26, 8, M.black, w[0], 0.34, w[1]);
          wh.rotation.z = Math.PI / 2;
          const hub = cyl(k, 0.13, 0.13, 0.28, 6, M.steel, w[0], 0.34, w[1]);
          hub.rotation.z = Math.PI / 2;
        });
        box(k, 0.42, 0.36, 0.42, M.darkSteel, 0, 0.62, -1.05);
        if (!isPlayer) {
          const suit = lam([0xd15b4a, 0x4f88c6, 0xd5a63d, 0x64a86d, 0x9a6bc2][index % 5]);
          box(k, 0.48, 0.5, 0.36, suit, 0, 1.08, -0.15);
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 6, 5), lam(0xd3a27e));
          head.position.set(0, 1.48, -0.15); k.add(head);
          const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.215, 6, 5), lam(color));
          helmet.position.set(0, 1.53, -0.17); k.add(helmet);
        }
        k.traverse(function (o) { if (o.isMesh) o.userData.dynamic = true; });
        return k;
      }
      function makeKart(color, isPlayer, index) {
        const k = new THREE.Group();
        const modelKey = isPlayer ? PLAYER_KART_MODEL :
          AI_KART_MODELS[index % AI_KART_MODELS.length];
        const visual = buildKartVisual(modelKey);
        if (visual) {
          k.add(visual);
          k.userData.kartModel = modelKey;
        } else {
          const fallback = makeFallbackKart(color, isPlayer, index);
          while (fallback.children.length) k.add(fallback.children[0]);
        }
        k.traverse(function (o) {
          o.userData = o.userData || {};
          if (o.isMesh) o.userData.dynamic = true;
        });
        g.add(k);
        return k;
      }
      const kartDefs = [
        { color: 0x2f8fb3, isPlayer: false, speed: 15.6, laneBase: -1.4, laneAmp: 1.5, phase: 0.2 },
        { color: 0xd7a72e, isPlayer: false, speed: 16.8, laneBase: 1.5, laneAmp: 1.2, phase: 1.4 },
        { color: 0x5a9d5e, isPlayer: false, speed: 14.9, laneBase: -0.7, laneAmp: 1.6, phase: 2.7 },
        { color: 0xc95a48, isPlayer: false, speed: 17.3, laneBase: 1.0, laneAmp: 1.1, phase: 4.0 },
        { color: 0x9b6bc7, isPlayer: false, speed: 15.2, laneBase: -1.8, laneAmp: 1.4, phase: 5.2 }
      ];
      for (let i = 0; i < kartDefs.length; i++) {
        const def = kartDefs[i];
        const group = makeKart(def.color, false, i);
        const k = {
          index: i, isPlayer: false, group: group,
          u: (i / kartDefs.length + 0.08) % 1,
          lane: def.laneBase, laneBase: def.laneBase, laneAmp: def.laneAmp, lanePhase: def.phase,
          speed: def.speed, baseSpeed: def.speed, slip: 0, bumpCooldown: 0,
          pos: new THREE.Vector3(), prevPos: new THREE.Vector3(),
          heading: 0, audio: null
        };
        state.karts.push(k);
      }
      // Player ride kart parked in the pit bay beside the start/finish line.
      const startP = new THREE.Vector3(), startT = new THREE.Vector3();
      sampleArrays(track, 0, startP, startT);
      const startR = new THREE.Vector3(startT.z, 0, -startT.x).normalize();
      const pitSide = startR.x >= 0 ? 1 : -1;
      const pitLat = (TRACK_HALF + 2.1) * pitSide;
      const pitX = startP.x + startR.x * pitLat;
      const pitZ = startP.z + startR.z * pitLat;
      const pgroup = makeKart(0xe54c3e, true, 5);
      const playerKart = {
        index: 5, isPlayer: true, group: pgroup,
        u: 0, lane: 0, laneBase: 0, laneAmp: 0, lanePhase: 0,
        speed: 0, baseSpeed: 16.8, slip: 0, bumpCooldown: 0,
        pos: new THREE.Vector3(pitX, groundAt(pitX, pitZ) + 0.14, pitZ),
        prevPos: new THREE.Vector3(pitX, groundAt(pitX, pitZ) + 0.14, pitZ),
        heading: Math.atan2(startT.x, startT.z), audio: null,
        pitX: pitX, pitZ: pitZ, pitHeading: Math.atan2(startT.x, startT.z),
        lap: 0, checkpoint: false, prevU: 0
      };
      pgroup.position.copy(playerKart.pos);
      pgroup.rotation.y = playerKart.heading;
      state.karts.push(playerKart);
      state.playerKart = playerKart;
      // Put AI karts on the circuit immediately.
      for (let i = 0; i < state.karts.length - 1; i++) {
        const k = state.karts[i];
        const p = new THREE.Vector3(), t = new THREE.Vector3();
        sampleArrays(track, k.u, p, t);
        const r = new THREE.Vector3(t.z, 0, -t.x).normalize();
        const x = p.x + r.x * k.lane, z = p.z + r.z * k.lane;
        k.pos.set(x, groundAt(x, z) + 0.14, z);
        k.prevPos.copy(k.pos);
        k.group.position.copy(k.pos);
        k.heading = Math.atan2(t.x, t.z);
        k.group.rotation.y = k.heading;
      }
      // Station at the pit bay; player clicks E next to the parked kart.
      const station = { x: pitX, z: pitZ, boardX: pitX, boardZ: pitZ };
      D.rideStations.push({
        key: 'goKart', name: 'GO-KARTS', price: 2.0,
        x: station.x, z: station.z, boardX: station.boardX, boardZ: station.boardZ
      });
      D.rideSeats.goKart.push({
        host: pgroup, offset: { x: 0, y: 0.55, z: -0.12 }
      });
      // checkered start pole sign
      makeSign(g, 'GO-KARTS  $2.00', 4.6, 0.95, pitX, groundAt(pitX, pitZ) + 2.8, pitZ - 2.2,
        Math.atan2(-startT.x, -startT.z), { frame: 0x7e2928, bg: '#16262e', fg: '#ffe3a3' });
    }
    buildGoKarts();

    /* ---- Roller Coaster ---- */
    function buildCoaster() {
      const defs = [
        [-292, -261, 3.0], [-300, -272, 5.2], [-298, -286, 10.0],
        [-285, -295, 16.2], [-263, -295, 14.0], [-245, -282, 5.2],
        [-238, -264, 9.0], [-248, -252, 4.0], [-270, -251, 2.75]
      ];
      const ctrl = defs.map(function (p) {
        return new THREE.Vector3(p[0], groundAt(p[0], p[1]) + p[2], p[1]);
      });
      const curve = new THREE.CatmullRomCurve3(ctrl, true, 'catmullrom', 0.5);
      const n = 300;
      const pts = [], tan = [], curv = [];
      for (let i = 0; i < n; i++) {
        const u = i / n;
        pts.push(curve.getPointAt(u));
        tan.push(curve.getTangentAt(u));
      }
      for (let i = 0; i < n; i++) {
        const a = tan[i], b = tan[(i + 1) % n];
        curv.push(1 - clamp(a.dot(b), -1, 1));
      }
      // The lift hill runs from the station (sample 0) up to control point 3.
      let crestIdx = 1, bestCrestD = Infinity;
      for (let i = 0; i < n; i++) {
        const d = pts[i].distanceToSquared(ctrl[3]);
        if (d < bestCrestD) { bestCrestD = d; crestIdx = i; }
      }
      const lift = { t0: 0, t1: crestIdx / n, climb: pts[crestIdx].y - pts[0].y };
      const coaster = {
        curve: curve, n: n, pts: pts, tan: tan, curv: curv,
        length: curve.getLength(), lift: lift,
        phase: 0, speed: 7.0,
        cars: [], offsets: [0, 0.031, 0.062, 0.093, 0.124],
        leadPos: new THREE.Vector3(), prevLeadPos: new THREE.Vector3(),
        leadU: 0, leadTan: new THREE.Vector3(0, 0, 1), leadCurv: 0
      };
      state.coaster = coaster;
      // rails
      [-0.82, 0.82].forEach(function (off) {
        const railPts = [];
        for (let i = 0; i < 150; i++) {
          const u = i / 150;
          const p = new THREE.Vector3(), t = new THREE.Vector3();
          sampleArrays(coaster, u, p, t);
          const r = new THREE.Vector3(t.z, 0, -t.x).normalize();
          p.x += r.x * off; p.z += r.z * off;
          railPts.push(p);
        }
        const railCurve = new THREE.CatmullRomCurve3(railPts, true, 'catmullrom', 0.5);
        const rail = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 150, 0.105, 5, true),
          lam(0xe4e9ea));
        g.add(rail);
      });
      // ties (instanced)
      const tieGeo = new THREE.BoxGeometry(2.25, 0.13, 0.3);
      const tieStep = 6;
      const tieCount = Math.floor(n / tieStep);
      const ties = new THREE.InstancedMesh(tieGeo, M.woodDark, tieCount);
      const dummy = new THREE.Object3D();
      let ti = 0;
      for (let i = 0; i < n && ti < tieCount; i += tieStep) {
        const p = pts[i], t = tan[i];
        dummy.position.set(p.x, p.y - 0.18, p.z);
        dummy.rotation.set(0, Math.atan2(t.x, t.z), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        ties.setMatrixAt(ti++, dummy.matrix);
      }
      ties.instanceMatrix.needsUpdate = true;
      g.add(ties);
      // supports
      for (let i = 0; i < n; i += 15) {
        const p = pts[i];
        const gy = groundAt(p.x, p.z);
        const h = p.y - 0.28 - gy;
        if (h < 0.7) continue;
        const col = cyl(g, 0.1, 0.16, h, 5, M.woodDark, p.x, gy + h * 0.5, p.z);
        col.castShadow = false;
      }
      // station platform on the outer side of the start point
      const sp = pts[0], st = tan[0];
      const sr = new THREE.Vector3(st.z, 0, -st.x).normalize();
      const side = sr.x > 0 ? 1 : -1;
      const stX = sp.x + sr.x * 3.2 * side;
      const stZ = sp.z + sr.z * 3.2 * side;
      const stY = groundAt(stX, stZ);
      const stGroup = new THREE.Group();
      stGroup.position.set(stX, stY, stZ);
      stGroup.rotation.y = Math.atan2(st.x, st.z);
      box(stGroup, 3.3, 0.42, 8.4, M.concrete, 0, 0.21, 0);
      box(stGroup, 0.16, 1.0, 8.4, M.gold, 1.55, 1.0, 0);
      g.add(stGroup);
      makeSign(g, 'COASTER  $2.50', 4.8, 1.0, stX, stY + 3.2, stZ,
        Math.atan2(st.x, st.z), { frame: 0x7e2928, bg: '#2b1515', fg: '#ffe0a0' });
      D.rideStations.push({
        key: 'coaster', name: 'ROLLER COASTER', price: 2.5,
        x: stX, z: stZ, boardX: stX, boardZ: stZ
      });
      // cars
      const carColors = [0xe15c55, 0xefc04a, 0x4fa3cf, 0x7d58b5, 0x54b589];
      for (let i = 0; i < 5; i++) {
        const car = new THREE.Group();
        box(car, 1.75, 0.8, 2.35, lam(carColors[i]), 0, 0.48, 0);
        box(car, 1.8, 0.46, 0.16, M.dark, 0, 0.98, -0.98);
        box(car, 1.55, 0.2, 0.55, M.black, 0, 0.9, 0.92);
        [-0.42, 0.42].forEach(function (hx) {
          box(car, 0.3, 0.42, 0.3, lam(0x3b3f45), hx, 0.92, 0.12);
        });
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 4), bulbMats[i % bulbMats.length]);
        lamp.position.set(0, 1.1, 1.15); car.add(lamp);
        car.traverse(function (o) { if (o.isMesh) o.userData.dynamic = true; });
        g.add(car);
        coaster.cars.push(car);
        [-0.42, 0.42].forEach(function (hx) {
          D.rideSeats.coaster.push({
            host: car, offset: { x: hx, y: 0.86, z: 0.12 }
          });
        });
      }
    }
    buildCoaster();

    /* ---- Parachute Jump ---- */
    function buildParachute() {
      const tx = -225, tz = -281;
      const ty = groundAt(tx, tz);
      const group = new THREE.Group();
      group.position.set(tx, ty, tz);
      g.add(group);
      box(group, 6.2, 0.42, 6.2, M.concrete, 0, 0.21, 0);
      // mast and lattice braces
      cyl(group, 0.3, 0.5, 29.0, 6, M.paleSteel, 0, 14.6, 0);
      for (let y = 3; y <= 27; y += 3) {
        box(group, 1.6, 0.12, 0.12, M.darkSteel, 0, y, 0);
        box(group, 0.12, 0.12, 1.6, M.darkSteel, 0, y, 0);
      }
      const topRing = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.24, 6, 18), M.gold);
      topRing.rotation.x = Math.PI / 2;
      topRing.position.y = 28.4;
      group.add(topRing);
      const neonRing = new THREE.Mesh(new THREE.TorusGeometry(3.25, 0.1, 5, 18), bulbMats[3]);
      neonRing.rotation.x = Math.PI / 2;
      neonRing.position.y = 28.4;
      group.add(neonRing);
      // guide cables from top ring to ground anchors
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (s, i) {
        beamBetween(group,
          new THREE.Vector3(s[0] * 2.8, 28.4, s[1] * 2.8),
          new THREE.Vector3(s[0] * 3.04, 0.45, s[1] * 3.04), 0.04, M.darkSteel, 4);
        box(group, 0.5, 0.35, 0.5, M.darkSteel, s[0] * 3.04, 0.42, s[1] * 3.04);
        void i;
      });
      // carriage (animated vertically)
      const carriage = new THREE.Group();
      carriage.position.set(tx, ty + PARACHUTE_BOTTOM_Y, tz);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.13, 5, 16), M.red);
      ring.rotation.x = Math.PI / 2;
      carriage.add(ring);
      const seatOffsets = [];
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * TAU + Math.PI / 4;
        const sx = Math.sin(a) * 2.12, sz = Math.cos(a) * 2.12;
        const seat = new THREE.Group();
        seat.position.set(sx, 0, sz);
        seat.rotation.y = a + Math.PI;
        box(seat, 0.86, 0.16, 0.72, M.cream, 0, 0.05, 0);
        box(seat, 0.86, 0.85, 0.13, M.red, 0, 0.52, 0.34);
        box(seat, 0.12, 0.55, 0.9, M.gold, -0.42, 0.4, 0);
        box(seat, 0.12, 0.55, 0.9, M.gold, 0.42, 0.4, 0);
        carriage.add(seat);
        seatOffsets.push({ x: sx, y: 0.14, z: sz });
      }
      // suspension rods + striped parachute canopy
      const canopyMat = lam(0xffffff, { map: T.stripes, side: THREE.DoubleSide });
      const canopy = new THREE.Mesh(
        new THREE.SphereGeometry(4.0, 12, 5, 0, TAU, 0, Math.PI * 0.48), canopyMat);
      canopy.scale.y = 0.62;
      canopy.position.y = 5.1;
      carriage.add(canopy);
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * TAU;
        beamBetween(carriage,
          new THREE.Vector3(Math.sin(a) * 2.0, 0.1, Math.cos(a) * 2.0),
          new THREE.Vector3(Math.sin(a) * 3.75, 4.65, Math.cos(a) * 3.75), 0.035, M.cream, 4);
      }
      carriage.traverse(function (o) { if (o.isMesh) o.userData.dynamic = true; });
      g.add(carriage);
      const platformX = tx + 5.4, platformZ = tz + 1.8;
      const py = groundAt(platformX, platformZ);
      const pGroup = new THREE.Group();
      pGroup.position.set(platformX, py, platformZ);
      box(pGroup, 3.6, 0.38, 4.4, M.concrete, 0, 0.19, 0);
      box(pGroup, 0.14, 1.0, 4.4, M.gold, -1.72, 0.95, 0);
      g.add(pGroup);
      makeSign(g, 'PARACHUTE JUMP  $2.00', 5.0, 1.0, platformX, py + 3.0, platformZ,
        Math.PI / 2, { frame: 0x2c3d5b, bg: '#162238', fg: '#d9efff' });
      state.parachute = {
        towerX: tx, towerY: ty, towerZ: tz,
        carriage: carriage, canopy: canopy,
        ringWorld: new THREE.Vector3(tx, ty + 28.4, tz),
        pos: new THREE.Vector3(tx, ty + PARACHUTE_BOTTOM_Y, tz),
        prevPos: new THREE.Vector3(tx, ty + PARACHUTE_BOTTOM_Y, tz),
        phase: 0, riding: false,
        stationX: platformX, stationZ: platformZ
      };
      D.rideStations.push({
        key: 'parachute', name: 'PARACHUTE JUMP', price: 2.0,
        x: platformX, z: platformZ, boardX: platformX, boardZ: platformZ
      });
      seatOffsets.forEach(function (off) {
        D.rideSeats.parachute.push({ host: carriage, offset: off });
      });
      if (CC.World && CC.World.obstacles) {
        CC.World.obstacles.push({ x: tx, z: tz, r: 2.3, type: 'park_tower' });
        CC.World.obstacles.push({ x: platformX, z: platformZ, r: 1.8, box: false, type: 'park_station' });
      }
    }
    buildParachute();

    /* ---- Tilt-A-Whirl (PSX 3-hill whip ride on the entry apron) ---- */
    function buildTiltAWhirl() {
      if (!CC.TiltAWhirlPSX) return;
      const tx = -226, tz = PARK.gateZ;
      const ty = groundAt(tx, tz) + 0.075;
      const ride = new CC.TiltAWhirlPSX({
        position: new THREE.Vector3(tx, ty, tz),
        rotationY: Math.PI * 0.5,
        platformRadius: 8.2,
        carCount: 7,
        isNight: true
      });
      g.add(ride.root);
      g.updateMatrixWorld(true);
      state.tiltAWhirl = ride;
      const gatePos = new THREE.Vector3();
      ride.interactPoint.getWorldPosition(gatePos);
      D.rideStations.push({
        key: 'tiltAWhirl', name: 'TILT-A-WHIRL', price: 2.0,
        x: gatePos.x, z: gatePos.z, boardX: gatePos.x, boardZ: gatePos.z
      });
      ride.getRideSeatAnchors().forEach(function (anchor) {
        D.rideSeats.tiltAWhirl.push({
          host: anchor, offset: { x: 0, y: 0, z: 0 }
        });
      });
      ride.getColliders().forEach(function (box) {
        if (!CC.World || !CC.World.obstacles) return;
        const cx = (box.min.x + box.max.x) * 0.5;
        const cz = (box.min.z + box.max.z) * 0.5;
        const r = Math.max((box.max.x - box.min.x) * 0.5, (box.max.z - box.min.z) * 0.5);
        CC.World.obstacles.push({ x: cx, z: cz, r: r, y: ty, type: 'park_tilt_hub' });
      });
    }
    buildTiltAWhirl();

    /* ---- Ferris Wheel + midway booths (inside the coaster loop) ---- */
    function buildFerrisWheel() {
      if (!CC.FerrisWheelPSX) return;
      const fx = -259, fz = -269;
      const fy = groundAt(fx, fz) + 0.075;
      const ride = new CC.FerrisWheelPSX({
        position: new THREE.Vector3(fx, fy, fz),
        rotationY: Math.PI * 0.5,
        wheelRadius: 9.0,
        gondolaCount: 14,
        rotationSpeed: 0.28,
        isNight: true
      });
      g.add(ride.root);
      g.updateMatrixWorld(true);
      state.ferrisWheel = ride;
      const stationPos = new THREE.Vector3();
      ride.interactPoint.getWorldPosition(stationPos);
      D.rideStations.push({
        key: 'ferrisWheel', name: 'FERRIS WHEEL', price: 2.5,
        x: stationPos.x, z: stationPos.z, boardX: stationPos.x, boardZ: stationPos.z
      });
      ride.getRideSeatAnchors().forEach(function (anchor) {
        D.rideSeats.ferrisWheel.push({ host: anchor, offset: { x: 0, y: 0, z: 0 } });
      });
      ride.getColliders().forEach(function (box) {
        if (!CC.World || !CC.World.obstacles) return;
        const cx = (box.min.x + box.max.x) * 0.5;
        const cz = (box.min.z + box.max.z) * 0.5;
        const r = Math.max((box.max.x - box.min.x) * 0.5, (box.max.z - box.min.z) * 0.5);
        CC.World.obstacles.push({ x: cx, z: cz, r: r, y: fy, type: 'park_ferris' });
      });
    }
    buildFerrisWheel();

    /* ---- Merry-Go-Round (south-east lawn beside the go-kart straight) ---- */
    function buildMerryGoRound() {
      if (!CC.MerryGoRoundPSX) return;
      const mx = -222.5, mz = -214;
      const my = groundAt(mx, mz) + 0.075;
      const ride = new CC.MerryGoRoundPSX({
        position: new THREE.Vector3(mx, my, mz),
        rotationY: Math.PI * 0.5,
        radius: 5.2,
        horseCount: 12,
        rotationSpeed: 0.62,
        isNight: true
      });
      g.add(ride.root);
      g.updateMatrixWorld(true);
      state.merryGoRound = ride;
      const stationPos = new THREE.Vector3();
      ride.interactPoint.getWorldPosition(stationPos);
      D.rideStations.push({
        key: 'merryGoRound', name: 'MERRY-GO-ROUND', price: 2.0,
        x: stationPos.x, z: stationPos.z, boardX: stationPos.x, boardZ: stationPos.z
      });
      ride.getRideSeatAnchors().forEach(function (anchor) {
        D.rideSeats.merryGoRound.push({ host: anchor, offset: { x: 0, y: 0, z: 0 } });
      });
      ride.getColliders().forEach(function (box) {
        if (!CC.World || !CC.World.obstacles) return;
        const cx = (box.min.x + box.max.x) * 0.5;
        const cz = (box.min.z + box.max.z) * 0.5;
        const r = Math.max((box.max.x - box.min.x) * 0.5, (box.max.z - box.min.z) * 0.5);
        CC.World.obstacles.push({ x: cx, z: cz, r: r, y: my, type: 'park_carousel' });
      });
    }
    buildMerryGoRound();

    /* ---- Calliope steam-organ wagon ---- */
    function buildCalliope() {
      const cx = -222, cz = -266;
      const cy = groundAt(cx, cz);
      const cg = new THREE.Group();
      cg.position.set(cx, cy, cz);
      cg.rotation.y = -Math.PI / 2;
      // wagon chassis and ornate painted body
      box(cg, 4.5, 0.35, 2.2, M.woodDark, 0, 0.9, 0);
      box(cg, 4.1, 1.55, 1.95, M.red, 0, 1.78, 0);
      box(cg, 4.25, 0.24, 2.1, M.gold, 0, 2.64, 0);
      box(cg, 4.3, 0.2, 2.15, M.gold, 0, 1.02, 0);
      box(cg, 3.1, 0.55, 0.12, M.cream, 0, 1.85, 1.0);
      // wheels
      [-1.45, 1.45].forEach(function (wx) {
        [-1.05, 1.05].forEach(function (wz) {
          const w = cyl(cg, 0.58, 0.58, 0.2, 10, M.darkSteel, wx, 0.58, wz);
          w.rotation.x = Math.PI / 2;
          const hub = cyl(cg, 0.2, 0.2, 0.23, 6, M.gold, wx, 0.58, wz);
          hub.rotation.x = Math.PI / 2;
        });
      });
      // brass calliope pipes in a fan
      const pipeMat = lam(0xd9b24a, { emissive: 0x2b1d04 });
      for (let i = 0; i < 13; i++) {
        const p = i / 12;
        const h = 2.0 + Math.sin(p * Math.PI) * 1.15;
        const x = -1.55 + i * (3.1 / 12);
        const pipe = cyl(cg, 0.085, 0.105, h, 6, pipeMat, x, 2.72 + h * 0.5, -0.3);
        pipe.position.y = 2.72 + h * 0.5;
      }
      box(cg, 3.45, 0.18, 0.55, M.gold, 0, 2.74, -0.3);
      // little roof
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 1.0, 4), M.redDark);
      roof.rotation.y = Math.PI / 4;
      roof.position.set(0, 5.55, -0.2);
      cg.add(roof);
      // corner lanterns
      [[-2.0, 1.15], [2.0, 1.15], [-2.0, -1.15], [2.0, -1.15]].forEach(function (p, i) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 4), bulbMats[(i + 1) % bulbMats.length]);
        b.position.set(p[0], 3.05, p[1]);
        cg.add(b);
      });
      g.add(cg);
      makeSign(g, 'STEAM CALLIOPE', 4.0, 0.8, cx - 2.25, cy + 3.4, cz, -Math.PI / 2,
        { frame: 0x7e2928, bg: '#21161a', fg: '#ffe6a8' });
      state.calliope = {
        pos: new THREE.Vector3(cx, cy + 2.6, cz),
        prevPos: new THREE.Vector3(cx, cy + 2.6, cz),
        stepAcc: 0, stepIndex: 0, baseFreq: 523.25,
        jammed: false, wagonX: cx, wagonZ: cz, wagonY: cy
      };
    }
    buildCalliope();

    /* ---- Tall perimeter floodlights with pink/green/blue pastel beams ---- */
    function buildPerimeterFloodlights() {
      const COLORS = [0xff6ec7, 0x5cff9d, 0x4fc8ff]; // pastel pink / green / blue
      const root = new THREE.Group();
      root.name = 'AmusementPark_PastelPerimeterFloodlights';
      g.add(root);
      const sharedPlane = new THREE.PlaneGeometry(1, 1);
      sharedPlane.rotateX(-Math.PI / 2);
      const postMat = M.darkSteel;
      const capMat = M.concrete;
      const lensGeo = new THREE.CircleGeometry(0.44, 12);
      const lensMats = COLORS.map(function (c) { return basic(c, { fog: false }); });
      const coneGeo = new THREE.ConeGeometry(1, 1, 12, 1, true);
      coneGeo.translate(0, -0.5, 0);
      coneGeo.rotateX(-Math.PI / 2);
      // Per-instance arrays: 18 cones and 18 ground pools share just two draw
      // calls while keeping their exact colours, shapes and positions.
      const coneMat = basic(0xffffff, {
        transparent: true, opacity: 0.105, additive: true,
        depthWrite: false, side: THREE.DoubleSide, fog: false
      });
      const poolMat = basic(0xffffff, {
        map: T.floodGlow, transparent: true, opacity: 0.24, additive: true,
        depthWrite: false, side: THREE.DoubleSide, fog: false
      });
      const sites = [
        [-303.5, -301.3], [-283, -301.3], [-263, -301.3], [-243, -301.3], [-222.5, -301.3],
        [-212.7, -287], [-212.7, -269], [-212.7, -231], [-212.7, -213],
        [-223.5, -196.7], [-243, -196.7], [-281, -196.7], [-297, -196.7],
        [-307.3, -283], [-307.3, -265], [-307.3, -247], [-307.3, -229], [-307.3, -211]
      ];
      const coneInst = new THREE.InstancedMesh(coneGeo, coneMat, sites.length);
      coneInst.name = 'ParkFloodBeamCones';
      coneInst.renderOrder = 2;
      const poolInst = new THREE.InstancedMesh(sharedPlane, poolMat, sites.length);
      poolInst.name = 'ParkFloodGroundPools';
      poolInst.renderOrder = 2;
      const instDummy = new THREE.Object3D();
      const instColor = new THREE.Color();
      const haloMats = COLORS.map(function (c) {
        return new THREE.SpriteMaterial({
          map: T.floodGlow, color: c, transparent: true, opacity: 0.72,
          blending: THREE.AdditiveBlending, depthWrite: false, fog: false
        });
      });
      const cx = PARK.cx, cz = PARK.cz;
      const headHeight = 12.6;
      sites.forEach(function (sp, index) {
        const px = sp[0], pz = sp[1];
        const py = groundAt(px, pz);
        const color = COLORS[index % COLORS.length];
        const dx = cx - px, dz = cz - pz;
        const dl = Math.hypot(dx, dz) || 1;
        const inx = dx / dl, inz = dz / dl;
        // Tall mast on a concrete plinth.
        box(root, 1.0, 0.38, 1.0, capMat, px, py + 0.19, pz);
        box(root, 0.72, 0.26, 0.72, postMat, px, py + 0.51, pz);
        cyl(root, 0.13, 0.24, headHeight, 8, postMat, px, py + headHeight * 0.5, pz);
        cyl(root, 0.19, 0.19, 0.28, 8, capMat, px, py + headHeight + 0.08, pz);
        // Short arm reaches inward over the fence with the flood head.
        const headX = px + inx * 1.05, headZ = pz + inz * 1.05;
        const headY = py + headHeight + 0.12;
        beamBetween(root, new THREE.Vector3(px, py + headHeight - 0.45, pz),
          new THREE.Vector3(headX, headY, headZ), 0.10, postMat, 5);
        // Aim down into the park, roughly 20 m inward from the perimeter.
        const reach = Math.min(22, dl * 0.85);
        const tx = px + inx * reach, tz = pz + inz * reach;
        const ty = groundAt(tx, tz) + 0.25;
        const headPos = new THREE.Vector3(headX, headY, headZ);
        const aimPos = new THREE.Vector3(tx, ty, tz);
        const aimDir = aimPos.clone().sub(headPos).normalize();
        const dist = headPos.distanceTo(aimPos);
        const head = new THREE.Group();
        head.name = 'ParkFloodHead_' + index;
        head.position.copy(headPos);
        head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), aimDir);
        root.add(head);
        box(head, 1.35, 0.78, 0.58, postMat, 0, 0, 0);
        box(head, 0.95, 0.16, 0.72, M.black, 0, 0.41, 0.02);
        const lens = new THREE.Mesh(lensGeo, lensMats[index % lensMats.length]);
        lens.position.set(0, 0, 0.295);
        head.add(lens);
        // Additive volumetric cone from the head down onto the park.
        instDummy.position.copy(headPos);
        instDummy.quaternion.copy(head.quaternion);
        instDummy.scale.set(7.2, 7.2, dist);
        instDummy.updateMatrix();
        coneInst.setMatrixAt(index, instDummy.matrix);
        coneInst.setColorAt(index, instColor.setHex(color));
        // Soft camera-facing halo at the lamp.
        const halo = new THREE.Sprite(haloMats[index % haloMats.length]);
        halo.position.copy(headPos).addScaledVector(aimDir, 0.18);
        halo.scale.set(3.1, 3.1, 1);
        root.add(halo);
        // Pastel pool on the ground under the beam.
        instDummy.position.set(tx, groundAt(tx, tz) + 0.125, tz);
        instDummy.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(inx, inz));
        instDummy.scale.set(10.5, 1, 15.5);
        instDummy.updateMatrix();
        poolInst.setMatrixAt(index, instDummy.matrix);
        poolInst.setColorAt(index, instColor.setHex(color));
        if (CC.World && CC.World.obstacles) {
          CC.World.obstacles.push({ x: px, z: pz, r: 0.42, type: 'park_lightpost' });
        }
      });
      coneInst.instanceMatrix.needsUpdate = true;
      if (coneInst.instanceColor) coneInst.instanceColor.needsUpdate = true;
      poolInst.instanceMatrix.needsUpdate = true;
      if (poolInst.instanceColor) poolInst.instanceColor.needsUpdate = true;
      coneInst.computeBoundingSphere();
      poolInst.computeBoundingSphere();
      root.add(coneInst, poolInst);
      state.parkFloods = root;
      if (D) D.parkFloodPosts = sites.length;
    }

    /* ---- Fireworks mortar rack (at the back / boardwalk edge) ---- */
    function buildFireworks() {
      const rx = PARK.x0 + 3.2, rz = PARK.gateZ + 1.5;
      const ry = groundAt(rx, rz);
      const fg = new THREE.Group();
      fg.position.set(rx, ry, rz);
      box(fg, 3.0, 0.25, 2.2, M.woodDark, 0, 0.13, 0);
      for (let i = 0; i < 3; i++) {
        const tube = cyl(fg, 0.18, 0.22, 1.5, 7, M.darkSteel, -0.85 + i * 0.85, 1.02, 0);
        tube.rotation.x = -0.12;
      }
      box(fg, 0.24, 1.2, 1.4, M.red, 1.55, 0.75, 0);
      g.add(fg);
      state.fireworks = {
        rack: new THREE.Vector3(rx, ry + 1.5, rz),
        audioPos: new THREE.Vector3(rx, ry + 1.5, rz),
        prevAudioPos: new THREE.Vector3(rx, ry + 1.5, rz),
        rockets: [], bursts: [], timer: 4.5,
        sphereGeo: new THREE.SphereGeometry(0.2, 6, 4),
        rocketMat: bulbMats[1]
      };
    }
    buildFireworks();
    buildPerimeterFloodlights();

    state.built = true;
    if (AUDIO.ctx) ensureAudioBuses();
    return g;
  }

  /* ---------- per-frame updates ---------- */
  function updateKarts(dt, activePlayer, now) {
    const track = state.track;
    if (!track) return;
    const ride = CC.Game && CC.Game.ride;
    const rideKart = !!(ride && ride.key === 'goKart');
    const missionRace = !!state.missionKartActive;
    const pk = state.playerKart;
    if (!missionRace) {
      if (rideKart && !state.playerRiding) {
        state.playerRiding = true;
        pk.u = 0; pk.lane = 0; pk.lap = 0; pk.checkpoint = false; pk.prevU = 0;
        pk.speed = 8;
      } else if (!rideKart && state.playerRiding) {
        state.playerRiding = false;
        pk.u = 0; pk.lane = 0; pk.speed = 0;
        pk.pos.set(pk.pitX, groundAt(pk.pitX, pk.pitZ) + 0.14, pk.pitZ);
        pk.prevPos.copy(pk.pos);
        pk.group.position.copy(pk.pos);
        pk.heading = pk.pitHeading;
        pk.group.rotation.set(0, pk.heading, 0);
      }
    }
    const tmpP = new THREE.Vector3(), tmpT = new THREE.Vector3(), tmpR = new THREE.Vector3();
    for (let ki = 0; ki < state.karts.length; ki++) {
      const k = state.karts[ki];
      if (k.isPlayer && !state.playerRiding) {
        // parked in the pit bay
        k.speed = 0; k.slip = 0;
        continue;
      }
      k.prevPos.copy(k.pos);
      // target speed follows curve; AI karts have a little throttle variation
      let target = k.baseSpeed;
      let nearPlayer = false;
      if (!k.isPlayer && missionRace && state.missionKartAggro) {
        let du = Math.abs(k.u - pk.u);
        du = Math.min(du, 1 - du);
        nearPlayer = du < 0.11;
      }
      if (k.isPlayer) {
        if (missionRace) {
          const ctrl = state.missionKartControl || {};
          const thr = Number(ctrl.throttle) || 0;
          const steer = Number(ctrl.steer) || 0;
          if (ctrl.brake || thr < -0.05) target = 0;
          else if (thr < 0.05) target = 8.5;
          else target = 16.5 + Math.min(1, thr) * 3.3;
          if (state.missionKartHealth != null && state.missionKartHealth <= 0) target = 0;
          const maxLane = TRACK_HALF - 0.95;
          const laneRate = 6.4 * (0.45 + Math.min(1, k.speed / 14));
          k.lane = clamp(k.lane + steer * laneRate * dt, -maxLane, maxLane);
        } else {
          target = 17.6;
        }
      } else {
        target = k.baseSpeed + Math.sin(state.time * 0.7 + k.lanePhase) * 1.15;
        if (nearPlayer) target += 2.0;
      }
      k.speed += (target - k.speed) * Math.min(1, dt * (k.isPlayer && missionRace ? 2.2 : 1.5));
      const du = k.speed * dt / track.length;
      const prevU = k.u;
      k.u = (k.u + du) % 1;
      const p = tmpP, t = tmpT;
      sampleArrays(track, k.u, p, t);
      const r = tmpR.set(t.z, 0, -t.x).normalize();
      if (k.isPlayer) {
        if (!missionRace) {
          // gentle racing line during the paid ride
          k.lane += (Math.sin(k.u * TAU * 2) * 1.15 - k.lane) * Math.min(1, dt * 1.2);
        }
      } else if (missionRace && state.missionKartAggro) {
        const normalLane = k.laneBase + Math.sin(k.u * TAU * 2 + k.lanePhase) * k.laneAmp;
        if (nearPlayer) {
          const maxLane = TRACK_HALF - 1.0;
          const huntLane = clamp(pk.lane + Math.sin(state.time * 2.1 + k.index) * 0.55, -maxLane, maxLane);
          k.lane += (huntLane - k.lane) * Math.min(1, dt * 2.1);
        } else {
          k.lane += (normalLane - k.lane) * Math.min(1, dt * 1.8);
        }
      } else {
        k.lane = k.laneBase + Math.sin(k.u * TAU * 2 + k.lanePhase) * k.laneAmp;
      }
      const x = p.x + r.x * k.lane, z = p.z + r.z * k.lane;
      k.pos.set(x, groundAt(x, z) + 0.14, z);
      k.group.position.copy(k.pos);
      // curvature-based drift/slip angle (rear steps out, heading differs from velocity)
      const idx = Math.floor((k.u % 1) * track.n) % track.n;
      const c = track.curv[idx];
      const slipTarget = clamp(-c * (k.speed / 17) * 2.4, -0.42, 0.42);
      k.slip += (slipTarget - k.slip) * Math.min(1, dt * 4);
      const yaw = Math.atan2(t.x, t.z);
      k.heading = yaw + k.slip;
      k.group.rotation.set(0, k.heading, clamp(-k.slip * 0.28, -0.13, 0.13));
      // AI bump cooldown
      if (k.bumpCooldown > 0) k.bumpCooldown = Math.max(0, k.bumpCooldown - dt);
      // player lap tracking + chime
      if (k.isPlayer) {
        if (prevU < 0.5 && k.u >= 0.5) k.checkpoint = true;
        if (k.u < prevU - 0.5) {
          if (k.checkpoint) {
            k.lap++;
            k.checkpoint = false;
            const finalLap = k.lap >= KART_LAPS;
            playLapChime(finalLap);
            if (CC.Game && CC.Game.showMessage) {
              CC.Game.showMessage(finalLap ? 'GO-KART FINAL LAP!' : 'GO-KART LAP ' + k.lap,
                finalLap ? 2.4 : 1.6);
            }
          }
        }
        k.prevU = k.u;
      }
      // AI barrier brush (rare, gives telltale tire-wall bumps)
      if (!k.isPlayer && state.barriers.length && k.bumpCooldown <= 0) {
        for (let bi = 0; bi < state.barriers.length; bi++) {
          const b = state.barriers[bi];
          const dx = k.pos.x - b.x, dz = k.pos.z - b.z;
          if (dx * dx + dz * dz < 1.55 * 1.55) {
            k.bumpCooldown = 0.8;
            k.speed *= 0.72;
            playTireBump(b.x, b.z);
            if (CC.World && CC.World.particles) {
              CC.World.particles.spawn(b.x, groundAt(b.x, b.z) + 0.6, b.z, 5, 0x2a2b2d, 0.7,
                { spread: 0.4, rise: 0.5, life: 0.5 });
            }
            break;
          }
        }
      }
    }
  }

  function updateCoaster(dt) {
    const c = state.coaster;
    if (!c) return;
    c.prevLeadPos.copy(c.leadPos);
    const p = new THREE.Vector3(), t = new THREE.Vector3();
    sampleArrays(c, c.phase, p, t);
    const idx = Math.floor(c.phase * c.n) % c.n;
    const curv = c.curv[idx] || 0;
    let targetSpeed;
    if (uInLift(c.phase, c.lift)) targetSpeed = 6.2;
    else targetSpeed = clamp(19.5 - t.y * 28 - curv * 9, 6.4, 27);
    c.speed += (targetSpeed - c.speed) * Math.min(1, dt * 1.8);
    c.phase = (c.phase + c.speed * dt / c.length) % 1;
    c.leadU = c.phase;
    c.leadCurv = curv;
    sampleArrays(c, c.phase, c.leadPos, c.leadTan);
    // move cars
    for (let i = 0; i < c.cars.length; i++) {
      const t0 = (c.phase + c.offsets[i]) % 1;
      const cp = new THREE.Vector3(), ct = new THREE.Vector3();
      sampleArrays(c, t0, cp, ct);
      const car = c.cars[i];
      car.position.copy(cp);
      car.rotation.order = 'YXZ';
      car.rotation.y = Math.atan2(ct.x, ct.z);
      car.rotation.x = -Math.asin(clamp(ct.y, -1, 1)) * 0.42;
      car.rotation.z = clamp((c.curv[Math.floor(t0 * c.n) % c.n] || 0) * 0.55, -0.2, 0.2);
    }
    void p; void t;
  }

  function parachuteHeight(phase) {
    const top = PARACHUTE_TOP_Y, bot = PARACHUTE_BOTTOM_Y;
    if (phase < 0.28) return lerp(bot, top, smooth(phase / 0.28));
    if (phase < 0.36) return top;
    if (phase < 0.64) {
      const u = (phase - 0.36) / 0.28;
      return lerp(top, bot + 1.1, smooth(u));
    }
    if (phase < 0.78) {
      const u = (phase - 0.64) / 0.14;
      return lerp(bot + 1.1, bot, smooth(u));
    }
    return bot;
  }
  function parachuteHissFactor(phase) {
    const top = 1 - clamp(Math.abs(phase - 0.31) / 0.075, 0, 1);
    const brake = 1 - clamp(Math.abs(phase - 0.72) / 0.085, 0, 1);
    return clamp(Math.max(top, brake), 0, 1);
  }

  function updateParachute(dt) {
    const p = state.parachute;
    if (!p) return;
    p.prevPos.copy(p.pos);
    const ride = CC.Game && CC.Game.ride;
    const riding = !!(ride && ride.key === 'parachute');
    if (riding && !p.riding) { p.riding = true; p.phase = 0; }
    else if (!riding && p.riding) { p.riding = false; }
    const dur = riding && ride && ride.duration ? Math.max(6, ride.duration) : 16;
    p.phase = (p.phase + dt / dur) % 1;
    const h = parachuteHeight(p.phase);
    p.pos.set(p.towerX, p.towerY + h, p.towerZ);
    p.carriage.position.set(p.pos.x, p.pos.y, p.pos.z);
    // canopy opens during the drop and folds near the ground
    const open = clamp((p.phase - 0.30) / 0.12, 0, 1);
    const close = 1 - clamp((p.phase - 0.76) / 0.12, 0, 1);
    const scaleY = 0.08 + 0.92 * clamp(open * close, 0, 1);
    p.canopy.scale.y = 0.62 * Math.max(0.08, scaleY);
    p.carriage.rotation.y = Math.sin(p.phase * TAU) * 0.08;
  }

  function updateFireworks(dt, activePlayer) {
    const f = state.fireworks;
    if (!f) return;
    const px = activePlayer && activePlayer.pos ? activePlayer.pos.x : AUDIO.listenerPos.x;
    const pz = activePlayer && activePlayer.pos ? activePlayer.pos.z : AUDIO.listenerPos.z;
    const near = Math.hypot(px - PARK.cx, pz - PARK.cz) < 340;
    f.timer -= dt;
    if (f.timer <= 0) {
      if (near) {
        // launch a tiny three-shell show
        for (let i = 0; i < 3; i++) {
          const tx = PARK.cx + (Math.random() - 0.35) * 62;
          const tz = PARK.cz + (Math.random() - 0.5) * 70;
          const ty = groundAt(tx, tz) + 30 + Math.random() * 17;
          const pos = f.rack.clone();
          const target = new THREE.Vector3(tx, ty, tz);
          const dur = 0.95 + i * 0.18 + Math.random() * 0.25;
          const mesh = new THREE.Mesh(f.sphereGeo, f.rocketMat);
          mesh.position.copy(pos);
          mesh.userData.dynamic = true;
          state.group.add(mesh);
          f.rockets.push({
            mesh: mesh, start: pos.clone(), target: target,
            t: -i * 0.16, dur: dur, exploded: false
          });
        }
        f.timer = 9.0 + Math.random() * 4.0;
      } else {
        f.timer = 1.2;
      }
    }
    // rockets
    for (let i = f.rockets.length - 1; i >= 0; i--) {
      const r = f.rockets[i];
      r.t += dt;
      if (r.t < 0) continue;
      const u = clamp(r.t / r.dur, 0, 1);
      const ease = 1 - Math.pow(1 - u, 2.2);
      r.mesh.position.lerpVectors(r.start, r.target, ease);
      if (u >= 1) {
        if (r.mesh.parent) r.mesh.parent.remove(r.mesh);
        spawnFireworkBurst(r.target);
        playFireworkBoom(r.target.x, r.target.y, r.target.z);
        f.rockets.splice(i, 1);
      }
    }
    // particle bursts
    for (let i = f.bursts.length - 1; i >= 0; i--) {
      const b = f.bursts[i];
      b.t += dt;
      const pos = b.geo.attributes.position.array;
      for (let j = 0; j < b.count; j++) {
        const k = j * 3;
        b.vel[k + 1] -= 5.5 * dt;
        b.vel[k] *= (1 - 0.45 * dt);
        b.vel[k + 2] *= (1 - 0.45 * dt);
        pos[k] += b.vel[k] * dt;
        pos[k + 1] += b.vel[k + 1] * dt;
        pos[k + 2] += b.vel[k + 2] * dt;
      }
      b.geo.attributes.position.needsUpdate = true;
      b.mat.opacity = clamp(1 - b.t / 1.7, 0, 1);
      if (b.t >= 1.7) {
        if (b.points.parent) b.points.parent.remove(b.points);
        b.geo.dispose(); b.mat.dispose();
        f.bursts.splice(i, 1);
      }
    }
  }
  function spawnFireworkBurst(center) {
    const f = state.fireworks;
    if (!f) return;
    const count = 46;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const palette = [[1.0, 0.42, 0.35], [1.0, 0.82, 0.35], [0.45, 0.85, 1.0], [0.65, 1.0, 0.5], [1.0, 0.5, 0.85]];
    const col = palette[Math.floor(Math.random() * palette.length)];
    for (let i = 0; i < count; i++) {
      const k = i * 3;
      positions[k] = center.x; positions[k + 1] = center.y; positions[k + 2] = center.z;
      const theta = Math.random() * TAU;
      const phi = Math.acos(2 * Math.random() - 1);
      const sp = 5.5 + Math.random() * 8;
      vel[k] = Math.sin(phi) * Math.cos(theta) * sp;
      vel[k + 1] = Math.cos(phi) * sp;
      vel[k + 2] = Math.sin(phi) * Math.sin(theta) * sp;
      colors[k] = col[0]; colors[k + 1] = col[1]; colors[k + 2] = col[2];
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 1.35, map: null, vertexColors: true, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, fog: false
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    state.group.add(points);
    f.bursts.push({ points: points, geo: geo, mat: mat, vel: vel, count: count, t: 0 });
  }

  function updateTireBumps(dt, activePlayer, now) {
    if (state.bumpCooldown > 0) state.bumpCooldown = Math.max(0, state.bumpCooldown - dt);
    if (state.bumpCooldown > 0 || !state.barriers.length) return;
    let probe = null, speed = 0;
    if (state.playerRiding && state.playerKart) {
      probe = state.playerKart.pos;
      speed = state.playerKart.speed;
    } else if (activePlayer && activePlayer.pos && !activePlayer.isPedestrian &&
      !activePlayer.isAircraft && !(activePlayer.spec && (activePlayer.spec.water || activePlayer.spec.submarine))) {
      probe = activePlayer.pos;
      speed = Math.abs(activePlayer.speed != null ? activePlayer.speed :
        (activePlayer.vel ? activePlayer.vel.length() : 0));
    }
    if (!probe || speed < 1.2) return;
    for (let i = 0; i < state.barriers.length; i++) {
      const b = state.barriers[i];
      const dx = probe.x - b.x, dz = probe.z - b.z;
      const limit = b.r + 0.95;
      if (dx * dx + dz * dz < limit * limit) {
        state.bumpCooldown = 0.38;
        playTireBump(b.x, b.z);
        if (CC.World && CC.World.particles) {
          CC.World.particles.spawn(b.x, groundAt(b.x, b.z) + 0.55, b.z, 6, 0x343638, 0.8,
            { spread: 0.45, rise: 0.55, life: 0.45 });
        }
        break;
      }
    }
  }

  function triggerCalliopeStep(dt) {
    const c = state.calliope;
    const bus = AUDIO.buses && AUDIO.buses.calliope;
    if (!c || !bus || c.jammed) return;
    c.stepAcc += dt;
    const stepDur = 0.235;
    if (c.stepAcc < stepDur) return;
    c.stepAcc -= stepDur;
    const melody = [
      523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880.00, 698.46,
      523.25, 659.25, 783.99, 1046.50, 880.00, 783.99, 659.25, 587.33
    ];
    const freq = melody[c.stepIndex % melody.length];
    c.stepIndex++;
    c.baseFreq = freq;
    const now = AUDIO.ctx.currentTime;
    try {
      bus.oscA.frequency.setValueAtTime(freq, now);
      bus.oscB.frequency.setValueAtTime(freq * 2, now);
      bus.toneGain.gain.cancelScheduledValues(now);
      bus.toneGain.gain.setValueAtTime(0.0001, now);
      bus.toneGain.gain.exponentialRampToValueAtTime(0.075, now + 0.012);
      bus.toneGain.gain.exponentialRampToValueAtTime(0.0001, now + stepDur * 0.88);
    } catch (e) {}
  }

  function updateAudio(dt, activePlayer) {
    if (!AUDIO.ctx || !AUDIO.buses) {
      if (AUDIO.ctx) ensureAudioBuses();
      if (!AUDIO.ctx || !AUDIO.buses) return;
    }
    ensureAudioBuses();
    const ctx = AUDIO.ctx, now = ctx.currentTime;
    // Listener = camera (falling back to the player/camera position).
    const cam = CC.Game && CC.Game.camera;
    let lx, ly, lz;
    if (cam && cam.position) {
      lx = cam.position.x; ly = cam.position.y; lz = cam.position.z;
    } else if (activePlayer && activePlayer.pos) {
      lx = activePlayer.pos.x; ly = activePlayer.pos.y + 1.2; lz = activePlayer.pos.z;
    } else {
      lx = 0; ly = 1.2; lz = 0;
    }
    if (!AUDIO.hasListener) {
      AUDIO.listenerPos.set(lx, ly, lz);
      AUDIO.prevListenerPos.copy(AUDIO.listenerPos);
      AUDIO.hasListener = true;
    } else {
      AUDIO.prevListenerPos.copy(AUDIO.listenerPos);
      AUDIO.listenerPos.set(lx, ly, lz);
      if (dt > 1e-4) {
        AUDIO.listenerVel.set(
          (AUDIO.listenerPos.x - AUDIO.prevListenerPos.x) / dt,
          (AUDIO.listenerPos.y - AUDIO.prevListenerPos.y) / dt,
          (AUDIO.listenerPos.z - AUDIO.prevListenerPos.z) / dt);
        if (AUDIO.listenerVel.length() > 55) AUDIO.listenerVel.set(0, 0, 0);
      } else AUDIO.listenerVel.set(0, 0, 0);
    }
    if (cam && cam.matrixWorld) {
      AUDIO.camRight.setFromMatrixColumn(cam.matrixWorld, 0);
      AUDIO.camRight.y = 0;
      if (AUDIO.camRight.lengthSq() < 1e-6) AUDIO.camRight.set(1, 0, 0);
      else AUDIO.camRight.normalize();
    }
    const buses = AUDIO.buses;
    const ride = CC.Game && CC.Game.ride;
    const rideKey = ride ? ride.key : null;
    const dbg = state.debug;
    dbg.spatial = dbg.spatial || {};

    // ---- AI / player karts ----
    let nearestAi = null, nearestAiDist = Infinity, nearestDoppler = 1;
    for (let i = 0; i < state.karts.length; i++) {
      const k = state.karts[i];
      const bus = k.audio;
      if (!bus) continue;
      const active = k.isPlayer ? state.playerRiding : true;
      const seated = !!(k.isPlayer && rideKey === 'goKart');
      const sp = computeSpatial(k.pos, k.prevPos, dt, seated);
      if (!k.isPlayer) {
        const d = sp.dist;
        if (d < nearestAiDist) { nearestAiDist = d; nearestAi = k; nearestDoppler = sp.doppler; }
      }
      setPan(bus.panner, seated ? 0 : sp.pan, now);
      setGain(bus.input, active ? sp.atten : 0, now, 0.06);
      const ratio = active ? clamp(k.speed / KART_MAX_SPEED, 0, 1) : 0;
      const jitter = Math.sin(now * 47 + k.index * 1.9) * 1.4 + Math.sin(now * 91 + k.index * 2.7) * 0.6;
      const engineBase = 45 + (185 - 45) * ratio;
      const doppler = seated ? 1 : sp.doppler;
      const engineFreq = clamp((engineBase + jitter) * doppler, 22, 420);
      setParam(bus.osc1.frequency, engineFreq, now, 0.025);
      setParam(bus.osc2.frequency, engineFreq * 0.5, now, 0.025);
      const cutoff = clamp((180 + (1400 - 180) * ratio) * doppler, 120, 2200);
      setParam(bus.engFilter.frequency, cutoff, now, 0.04);
      const engineVol = active ? (0.055 + 0.075 * ratio) : 0;
      setGain(bus.engGain, engineVol, now, 0.04);
      const slipAbs = Math.abs(k.slip);
      const slipNorm = active ? clamp((slipAbs - 0.10) / 0.30, 0, 1) : 0;
      const screechFreq = clamp((1100 + 500 * slipNorm) * doppler, 900, 2300);
      setParam(bus.bp.frequency, screechFreq, now, 0.035);
      const screechVol = slipNorm > 0 ? (0.035 + 0.15 * slipNorm) * (0.55 + 0.45 * ratio) : 0;
      setGain(bus.scrGain, screechVol, now, 0.035);
    }
    dbg.nearestAiDist = nearestAiDist;
    dbg.nearestAiDoppler = nearestDoppler;
    dbg.nearestAiIndex = nearestAi ? nearestAi.index : -1;

    // ---- Roller coaster ----
    const c = state.coaster;
    if (c) {
      const seated = rideKey === 'coaster';
      const sp = computeSpatial(c.leadPos, c.prevLeadPos, dt, seated);
      setPan(buses.coaster.panner, seated ? 0 : sp.pan, now);
      setGain(buses.coaster.input, sp.atten, now, 0.05);
      const doppler = seated ? 1 : sp.doppler;
      const lift = uInLift(c.leadU, c.lift) && c.speed > 1.2;
      const cb = buses.coaster;
      if (lift) {
        const interval = clamp(1.75 / (c.speed * 0.55 + 2.4), 0.055, 0.14);
        cb.clickAcc += dt;
        while (cb.clickAcc >= interval) {
          cb.clickAcc -= interval;
          triggerCoasterClick(cb, doppler, clamp(c.speed / 8, 0.4, 1.0));
        }
      } else {
        cb.clickAcc = 0;
        setGain(cb.clickNoise.gain, 0, now, 0.045);
        setGain(cb.pingGain, 0, now, 0.045);
      }
      const lead = c.leadTan;
      const descent = clamp(-lead.y * 1.9, 0, 1);
      const speedN = clamp((c.speed - 4) / 18, 0, 1);
      const turnN = clamp((c.leadCurv || 0) * 8, 0, 1);
      const rush = clamp((0.12 + descent * 0.9 + turnN * 0.45) * speedN, 0, 1);
      const windGain = rush * 0.44;
      const rumbleGain = rush * 0.58;
      setGain(cb.wind.gain, windGain, now, 0.07);
      setGain(cb.rumble.gain, rumbleGain, now, 0.07);
      const windFreq = clamp((350 + 550 * speedN) * doppler, 230, 1300);
      setParam(cb.wind.filter.frequency, windFreq, now, 0.06);
      const rumbleCut = clamp((65 + 30 * speedN) * Math.min(doppler, 1.25), 42, 160);
      setParam(cb.rumble.filter.frequency, rumbleCut, now, 0.06);
      dbg.coasterDoppler = doppler;
      dbg.coasterPan = seated ? 0 : sp.pan;
      dbg.coasterLift = lift;
      dbg.coasterRush = rush;
    }

    // ---- Parachute jump ----
    const p = state.parachute;
    if (p) {
      const seated = rideKey === 'parachute';
      const sp = computeSpatial(p.pos, p.prevPos, dt, seated);
      setPan(buses.parachute.panner, seated ? 0 : sp.pan, now);
      setGain(buses.parachute.input, sp.atten, now, 0.05);
      const hiss = parachuteHissFactor(p.phase);
      const doppler = seated ? 1 : sp.doppler;
      setGain(buses.parachute.hiss.gain, hiss * 0.34, now, 0.05);
      const hpFreq = clamp((2850 + 750 * hiss) * clamp(doppler, 0.8, 1.25), 2400, 4200);
      setParam(buses.parachute.hiss.filter.frequency, hpFreq, now, 0.05);
      dbg.parachuteDoppler = doppler;
      dbg.parachuteHiss = hiss;
    }

    // ---- Calliope ----
    const call = state.calliope;
    if (call) {
      const sp = computeSpatial(call.pos, call.prevPos, dt, false);
      setPan(buses.calliope.panner, sp.pan, now);
      if (call.jammed) {
        setGain(buses.calliope.input, 0, now, 0.04);
        try { buses.calliope.toneGain.gain.setTargetAtTime(0.0001, now, 0.03); } catch (e) {}
      } else {
        setGain(buses.calliope.input, sp.atten * 0.85, now, 0.06);
        if (sp.atten > 0.004) triggerCalliopeStep(dt);
        try {
          const d = clamp(sp.doppler, 0.72, 1.38);
          buses.calliope.oscA.frequency.setTargetAtTime(call.baseFreq * d, now, 0.02);
          buses.calliope.oscB.frequency.setTargetAtTime(call.baseFreq * 2 * d, now, 0.02);
        } catch (e) {}
      }
      dbg.calliopePan = sp.pan;
      dbg.calliopeDoppler = sp.doppler;
    }

    // ---- Fireworks ----
    const f = state.fireworks;
    if (f) {
      const sp = computeSpatial(f.audioPos, f.prevAudioPos, dt, false);
      f.prevAudioPos.copy(f.audioPos);
      setPan(buses.fireworks.panner, sp.pan, now);
      setGain(buses.fireworks.input, sp.atten, now, 0.05);
      dbg.fireworksPan = sp.pan;
    }
    // ---- Tire barrier bump bus (spatial) ----
    if (buses.bump) {
      const sp = computeSpatial(state.bumpPos, state.bumpPos, dt, false);
      setPan(buses.bump.panner, sp.pan, now);
      setGain(buses.bump.input, sp.atten, now, 0.05);
    }
  }

  function update(dt, time, player) {
    if (!state.built || state.disposed) return;
    dt = Math.min(0.05, Math.max(0, Number(dt) || 0));
    state.time += dt;
    const active = player || (CC.Game && CC.Game.vehicles && CC.Game.vehicles[CC.Game.activeKey]) || null;
    updateKarts(dt, active);
    updateCoaster(dt);
    updateParachute(dt);
    const night = !CC.Weather || CC.Weather.night == null ? true : CC.Weather.night > 0.25;
    if (state.tiltAWhirl) state.tiltAWhirl.update(dt, night);
    if (state.ferrisWheel) {
      state.ferrisWheel.update(dt, night, active && active.pos ? active.pos : null);
    }
    if (state.merryGoRound) state.merryGoRound.update(dt, night);
    const currentRide = CC.Game && CC.Game.ride ? CC.Game.ride : null;
    if (currentRide && currentRide.key === 'ferrisWheel' &&
        state.lastRide !== currentRide && state.ferrisWheel) {
      state.ferrisWheel.playTurnstileClick();
    }
    state.lastRide = currentRide;
    updateFireworks(dt, active);
    updateTireBumps(dt, active);
    updateAudio(dt, active);
  }

  function dispose() {
    disposeAudio();
    state.disposed = true;
    state.built = false;
    state.karts.length = 0;
    state.playerKart = null;
    state.barriers.length = 0;
    if (state.coaster) {
      state.coaster.cars.forEach(function (car) { if (car.parent) car.parent.remove(car); });
      state.coaster = null;
    }
    if (state.fireworks) {
      state.fireworks.rockets.forEach(function (r) { if (r.mesh.parent) r.mesh.parent.remove(r.mesh); });
      state.fireworks.bursts.forEach(function (b) {
        if (b.points.parent) b.points.parent.remove(b.points);
        b.geo.dispose(); b.mat.dispose();
      });
      state.fireworks = null;
    }
    if (state.group && state.group.parent) state.group.parent.remove(state.group);
    state.group = null;
    state.parachute = null;
    state.tiltAWhirl = null;
    if (state.ferrisWheel && state.ferrisWheel.disposeAudio) state.ferrisWheel.disposeAudio();
    state.ferrisWheel = null;
    state.merryGoRound = null;
    state.lastRide = null;
    state.calliope = null;
    state.parkFloods = null;
    state.track = null;
  }

  function beginMissionKartRace(opts) {
    opts = opts || {};
    const track = state.track, pk = state.playerKart;
    if (!track || !pk) return false;
    state.missionKartActive = true;
    state.missionKartAggro = opts.aggro !== false;
    state.missionKartControl = { throttle: 0, steer: 0, brake: false };
    state.missionKartHealth = 1;
    state.playerRiding = true;
    pk.u = 0; pk.lane = 0; pk.lap = 0; pk.checkpoint = false; pk.prevU = 0;
    pk.speed = 7; pk.slip = 0;
    let count = 0;
    for (let i = 0; i < state.karts.length; i++) {
      const k = state.karts[i];
      if (k.isPlayer) continue;
      k.u = 0.007 + count * 0.014;
      k.lane = -3.0 + count * 1.5;
      k.prevU = k.u;
      k.speed = 6;
      k.bumpCooldown = 0.6;
      k.aiLap = 0;
      count++;
    }
    return true;
  }
  function stopMissionKartRace() {
    state.missionKartActive = false;
    state.missionKartAggro = false;
    state.missionKartControl = null;
    state.missionKartHealth = 1;
    state.playerRiding = false;
    const pk = state.playerKart;
    if (pk && state.track) {
      pk.u = 0; pk.lane = 0; pk.lap = 0; pk.checkpoint = false; pk.prevU = 0;
      pk.speed = 0; pk.slip = 0;
      pk.pos.set(pk.pitX, groundAt(pk.pitX, pk.pitZ) + 0.14, pk.pitZ);
      pk.prevPos.copy(pk.pos);
      pk.group.position.copy(pk.pos);
      pk.heading = pk.pitHeading;
      pk.group.rotation.set(0, pk.heading, 0);
    }
    let count = 0;
    for (let i = 0; i < state.karts.length; i++) {
      const k = state.karts[i];
      if (k.isPlayer) continue;
      k.u = (count / 5 + 0.08) % 1;
      k.lane = k.laneBase;
      k.speed = k.baseSpeed;
      k.aiLap = 0;
      count++;
    }
  }
  function setCalliopeJammed(jammed) {
    const c = state.calliope;
    if (!c) return false;
    c.jammed = !!jammed;
    if (AUDIO.buses && AUDIO.buses.calliope && AUDIO.ctx) {
      try { setGain(AUDIO.buses.calliope.input, c.jammed ? 0 : 1, AUDIO.ctx.currentTime, 0.05); } catch (e) {}
    }
    return c.jammed;
  }
  function triggerFireworkBurst(x, z, opts) {
    opts = opts || {};
    const f = state.fireworks;
    if (!f) return null;
    const gy = groundAt(x, z);
    const y = opts.y != null ? opts.y : gy + (opts.height != null ? opts.height : 15 + Math.random() * 10);
    const center = new THREE.Vector3(x, y, z);
    if (f.audioPos) f.audioPos.set(x, y, z);
    spawnFireworkBurst(center);
    playFireworkBoom(center.x, center.y, center.z);
    return center;
  }
  function launchFireworksShow(count, opts) {
    opts = opts || {};
    const f = state.fireworks;
    if (!f) return 0;
    const n = clamp(Math.round(Number(count) || 8), 1, 30);
    const rack = f.rack;
    let launched = 0;
    for (let i = 0; i < n; i++) {
      const bx = opts.x != null ? opts.x : rack.x;
      const bz = opts.z != null ? opts.z : rack.z;
      const spread = opts.spread == null ? 52 : opts.spread;
      const tx = bx + (Math.random() - 0.5) * spread;
      const tz = bz + (Math.random() - 0.5) * spread;
      const ty = groundAt(tx, tz) + 24 + Math.random() * 18;
      const start = rack.clone();
      const target = new THREE.Vector3(tx, ty, tz);
      const dur = 0.95 + Math.random() * 0.45;
      const mesh = new THREE.Mesh(f.sphereGeo, f.rocketMat);
      mesh.position.copy(start);
      mesh.userData.dynamic = true;
      if (state.group) state.group.add(mesh);
      f.rockets.push({
        mesh: mesh, start: start, target: target, t: -i * 0.22, dur: dur, exploded: false
      });
      launched++;
    }
    return launched;
  }

  CC.AmusementParkPSX = {
    build: build,
    update: update,
    dispose: dispose,
    ensureAudio: ensureAudio,
    disposeAudio: disposeAudio,
    beginMissionKartRace: beginMissionKartRace,
    stopMissionKartRace: stopMissionKartRace,
    setCalliopeJammed: setCalliopeJammed,
    triggerFireworkBurst: triggerFireworkBurst,
    launchFireworksShow: launchFireworksShow,
    audioState: function () {
      return {
        ctx: AUDIO.ctx,
        state: AUDIO.ctx ? AUDIO.ctx.state : null,
        buses: !!AUDIO.buses,
        hasStereoPanner: !!(AUDIO.ctx && AUDIO.ctx.createStereoPanner),
        nodeCount: AUDIO.sources.size,
        debug: state.debug,
        karts: state.karts.map(function (k) {
          return {
            index: k.index, isPlayer: k.isPlayer,
            panner: !!(k.audio && k.audio.panner),
            pan: k.audio ? k.audio.panner.pan.value : null
          };
        })
      };
    },
    state: state,
    audio: AUDIO
  };
})();
