/* Coastal Cruise — PS2Pipeline.js
 *
 * Crisp PS2/PS1 render pipeline + PS2 coastal sunset haze preset.
 *
 *   Shift+F2  render mode:  PS2 480p (default) -> PS1 240p -> Native HD
 *   Shift+F3  16-bit RGB565 + 4x4 Bayer dither pass (NearestFilter render target)
 *   Shift+F4  atmosphere:   Dynamic Day/Night (default) -> PS2 Sunset Haze -> Clear Day
 *   (Shift is part of the binding so it works on macOS where bare F-keys are
 *    captured by Mission Control / media keys; bare F-keys still work too.
 *    Dynamic Day/Night leaves the sky, sun, fog and hemisphere light to
 *    Weather + LightingSystem, so the clock and time-of-day slider always work.)
 *
 *   - renderer.setPixelRatio(1); internal buffer height 480 / 240 / native with
 *     width aspect-matched to the window via renderer.setSize(w, h, false);
 *     the canvas is CSS-stretched 100vw x 100vh with pixelated rendering while
 *     the DOM/SVG HUD stays crisp.
 *   - every texture becomes NearestFilter + anisotropy 1; mipmaps
 *     (NearestMipmapLinearFilter) only on large road / ground / terrain / water
 *     surfaces.
 *   - PS1 screen-space vertex jitter is chained onto built-in materials via
 *     onBeforeCompile and only switched on in PS1 mode (uniform-driven, zero
 *     cost in PS2/HD).
 *   - sunset atmosphere: linear THREE.Fog (#f29a5e, 140..650) blended by the
 *     live storm intensity toward slate / navy storm haze with inward fog and
 *     additive unclamped #9ab4d6 lightning spikes; sky, cloud palette, sun,
 *     hemisphere light and PSXWater reflection uniforms are driven together.
 */
(function () {
  'use strict';

  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  const U = CC.util || {};
  const clamp = U.clamp || function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  const lerp = U.lerp || function (a, b, t) { return a + (b - a) * t; };
  const smooth01 = function (x) { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };

  function C(hex) { return new THREE.Color(hex); }
  function CL(r, g, b) { return new THREE.Color().setRGB(r, g, b); }   // raw working-space values

  const RENDER_MODES = [
    { id: 'ps2', label: 'PS2 MODE · 480p', height: 480 },
    { id: 'ps1', label: 'PS1 MODE · 240p', height: 240 },
    { id: '720', label: 'HD MODE · 720p', height: 720 },
    { id: 'hd', label: 'NATIVE HD', height: 0 }
  ];
  const ATMOS = [
    { id: 'dynamic', label: 'DYNAMIC DAY/NIGHT' },
    { id: 'sunset', label: 'PS2 SUNSET HAZE' },
    { id: 'day', label: 'CLEAR DAY' }
  ];

  // Storm targets shared by both presets (seen through the storm at t = 1).
  const STORM = {
    fog: C('#26303d'), fogNear: 35, fogFar: 210,
    zenith: C('#161c26'), skyMid: C('#232b38'), horizon: C('#39424f'), ground: C('#171f2b'),
    cloudTop: C('#2f3947'), cloudBottom: C('#1b222c'), cloudRim: C('#525d6e'), cirrus: C('#3d4756'),
    sun: C('#8a94a6'), sunDisc: C('#9aa3b0'),
    sunIntensity: 0.22, hemiSky: C('#5a6472'), hemiGround: C('#1c1c26'), hemiIntensity: 0.45
  };
  const FOG_MID = C('#4a485c');                       // sunset -> storm mid stop

  // Water storm endpoints mirror PSXWater.STORM_COLORS (raw linear values).
  const STORM_WATER_SKY = CL(0.30, 0.36, 0.43);
  const STORM_WATER_SUN = CL(0.68, 0.74, 0.80);

  // Lightning flash addend #9ab4d6 (kept unclamped so spikes can blow past 1).
  const FLASH_R = 0x9a / 255, FLASH_G = 0xb4 / 255, FLASH_B = 0xd6 / 255;

  const PRESETS = {
    sunset: {
      fog: C('#f29a5e'), fogNear: 140, fogFar: 650,
      zenith: C('#2d3561'), skyMid: C('#7b5278'), skyMidMix: 1.0, horizon: C('#f29a5e'), ground: C('#6a4668'),
      cloudTop: C('#a06684'), cloudBottom: C('#5c4366'), cloudRim: C('#ffd08a'), cirrus: C('#f0a173'),
      sun: C('#ffbe6b'), sunDisc: C('#ffe2a8'),
      golden: 0.8, sunPower: 1.0,
      sunDir: new THREE.Vector3(-0.88, 0.17, 0.30).normalize(),   // low western sun
      sunColor: C('#ffbe6b'), sunIntensity: 1.0,
      hemiSky: C('#ffaa73'), hemiGround: C('#3f314d'), hemiIntensity: 0.82,
      fillIntensity: 0.24,
      waterSky: C('#e79a6e'), waterSun: C('#ffbe6b')
    },
    day: {
      fog: C('#bfe0f2'), fogNear: 190, fogFar: 720,
      zenith: C('#2e6fc4'), skyMid: C('#6fb2e8'), skyMidMix: 0.85, horizon: C('#cfe9f7'), ground: C('#9cbfd6'),
      cloudTop: C('#ffffff'), cloudBottom: C('#8ea8c4'), cloudRim: C('#fff6d8'), cirrus: C('#ffffff'),
      sun: C('#fff6cf'), sunDisc: C('#fffbea'),
      golden: 0.12, sunPower: 1.0,
      sunDir: new THREE.Vector3(-0.35, 0.80, 0.45).normalize(),
      sunColor: C('#fff3d0'), sunIntensity: 1.35,
      hemiSky: C('#bfe3ff'), hemiGround: C('#6d8a5a'), hemiIntensity: 0.95,
      fillIntensity: 0.3,
      waterSky: C('#a9d6f0'), waterSun: C('#fff3d0')
    }
  };

  // 4x4 ordered Bayer matrix (row-major indices 0..15).
  const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  const POST_VERT = [
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = uv;',
    '  gl_Position = vec4(position.xy, 0.0, 1.0);',
    '}'
  ].join('\n');

  // Dither post pass. The scene render target already holds final display-space
  // sRGB pixels: built-in materials are tone-mapped + encoded by the chained
  // fragment block below (three skips both when drawing into a render target),
  // while the custom sky/cloud/water shaders already write sRGB. So this pass
  // only quantises to 16-bit RGB565 with a 4x4 ordered Bayer dither.
  const POST_FRAG = [
    'uniform sampler2D tDiffuse;',
    'uniform sampler2D uBayer;',
    'varying vec2 vUv;',
    'void main() {',
    '  vec3 col = clamp(texture2D(tDiffuse, vUv).rgb, 0.0, 1.0);',
    '  float threshold = texture2D(uBayer, gl_FragCoord.xy / 4.0).r;',
    '  vec3 levels = vec3(31.0, 63.0, 31.0);',
    '  vec3 q = floor(col * levels + threshold) / levels;',
    '  gl_FragColor = vec4(q, 1.0);',
    '}'
  ].join('\n');

  // Chained built-in fragment trailer: replicates the tone mapping + sRGB
  // output conversion that three switches off while rendering into an RT.
  const FRAG_ENCODE_GLSL = [
    'if (uPS2Encode > 0.5) {',
    '  if (uPS2Aces > 0.5) gl_FragColor.rgb = ps2AcesTone(gl_FragColor.rgb);',
    '  gl_FragColor.rgb = ps2Lin2Srgb(gl_FragColor.rgb);',
    '}'
  ].join('\n');

  const FRAG_ENCODE_PREFIX = [
    'uniform float uPS2Encode;',
    'uniform float uPS2Aces;',
    'uniform float uPS2Exposure;',
    'vec3 ps2RrtFit(vec3 v) {',
    '  vec3 a = v * (v + 0.0245786) - 0.000090537;',
    '  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;',
    '  return a / b;',
    '}',
    'vec3 ps2AcesTone(vec3 color) {',
    '  const mat3 inputMat = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));',
    '  const mat3 outputMat = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));',
    '  color *= uPS2Exposure / 0.6;',
    '  color = inputMat * color;',
    '  color = ps2RrtFit(color);',
    '  color = outputMat * color;',
    '  return clamp(color, 0.0, 1.0);',
    '}',
    'vec3 ps2Lin2Srgb(vec3 c) {',
    '  vec3 lo = c * 12.92;',
    '  vec3 hi = pow(max(c, vec3(0.0)), vec3(0.41666)) * 1.055 - vec3(0.055);',
    '  return mix(hi, lo, vec3(lessThanEqual(c, vec3(0.0031308))));',
    '}',
    ''
  ].join('\n');

  const Pipeline = CC.PS2Pipeline = {
    ready: false,
    modeIndex: 0,
    dither: true,
    atmoIndex: 0,
    bufferW: 0,
    bufferH: 0,
    stormBlend: 0,

    init(renderer, scene, camera, Game) {
      if (this.ready) return this;
      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;
      this.game = Game || CC.Game || null;

      // Uniforms driving the PS1 vertex jitter (off in PS2 / HD mode) and the
      // RT fragment encode block (on only while rendering into the dither RT).
      this.jitterUniform = { value: 0 };
      this.jitterGrid = { value: new THREE.Vector2(160, 120) };
      this.encodeUniform = { value: 0 };
      this.acesUniform = { value: 0 };
      this.exposureUniform = { value: 1 };

      // Remember the base lighting state so F4 presets / dynamic mode can
      // hand the sky and lights back to Weather + LightingSystem cleanly.
      this._origToneMapping = renderer.toneMapping;
      this._origExposure = renderer.toneMappingExposure;
      const g = this.game;
      this._origFillIntensity = g && g.fill ? g.fill.intensity : 0.28;
      this._fogExp2 = scene.fog || null;                 // LightingSystem's FogExp2
      this._fog = new THREE.Fog(0xf29a5e, PRESETS.sunset.fogNear, PRESETS.sunset.fogFar);
      this._toneAces = null;
      this._atmoApplied = null;
      this._stormK = 0;
      this._texTimer = 0.25;
      this._seenMat = new Set();
      this._seenTex = new Set();
      this._cloudOverride = {};

      // Track new scene additions so the periodic material/texture sweep only
      // visits dirty subtrees. Before this, the 1 Hz sweep walked all ~80k
      // scene nodes and caused a visible multi-hundred-ms hitch every second.
      if (THREE && THREE.Object3D && !Pipeline._addHookInstalled) {
        Pipeline._addHookInstalled = true;
        const origAdd = THREE.Object3D.prototype.add;
        THREE.Object3D.prototype.add = function () {
          const res = origAdd.apply(this, arguments);
          let p = this;
          while (p && !p.__ps2Dirty) {
            p.__ps2Dirty = true;
            p = p.parent;
          }
          return res;
        };
      }
      this.ready = true;
      this.applyMode();
      return this;
    },

    /* ------------------------------------------------------------------ */
    /* Render modes: PS2 480p / PS1 240p / Native HD                       */
    /* ------------------------------------------------------------------ */

    mode() { return RENDER_MODES[this.modeIndex] || RENDER_MODES[0]; },

    applyMode() {
      const renderer = this.renderer, Game = CC.Game || this.game;
      const mode = this.mode();
      if (Game) Game.renderMode = mode.id;
      renderer.setPixelRatio(1);
      const vw = Math.max(1, window.innerWidth || 1);
      const vh = Math.max(1, window.innerHeight || 1);
      let w, h;
      if (mode.height > 0) {
        h = mode.height;
        w = Math.max(1, Math.round(h * vw / vh));
      } else {
        w = vw; h = vh;
      }
      this.bufferW = w; this.bufferH = h;
      renderer.setSize(w, h, false);
      const c = renderer.domElement;
      if (c && c.style) {
        c.style.width = '100vw';
        c.style.height = '100vh';
        c.style.imageRendering = 'pixelated';
      }
      if (this.camera) {
        this.camera.aspect = vw / vh;
        this.camera.updateProjectionMatrix();
      }
      if (this.ditherRT) this.ditherRT.setSize(w, h);
      this._applyJitterState();
      if (Game && Game.invalidateSplashFrame) Game.invalidateSplashFrame();
      return mode.label;
    },

    resize() { if (this.ready) this.applyMode(); },

    /** PS1 vertex snapping: on only in PS1 mode (uniform-gated, chained). */
    _applyJitterState() {
      const lowEnd = !!(CC.perfLowEnd || (this.game && this.game.lowEnd));
      const ps1 = this.mode().id === 'ps1' && !lowEnd;
      const gw = Math.max(16, Math.round(this.bufferW / 2));
      const gh = Math.max(16, Math.round(this.bufferH / 2));
      this.jitterUniform.value = ps1 ? 1 : 0;
      this.jitterGrid.value.set(gw, gh);
      const psx = this._psxWater();
      if (psx && psx.uniforms) {
        if (psx.uniforms.uPSXSnap) psx.uniforms.uPSXSnap.value = ps1 ? 1 : 0;
        if (psx.uniforms.uPSXSnapResolution) psx.uniforms.uPSXSnapResolution.value.set(gw, gh);
      }
      if (CC.PSXGrass && CC.PSXGrass.setPSXJitter) {
        try { CC.PSXGrass.setPSXJitter(ps1, [gw, gh]); } catch (e) {}
      }
    },

    _psxWater() {
      const rw = CC.RetroWater;
      return rw && rw.state && rw.state.psx ? rw.state.psx : null;
    },

    cycleMode() {
      this.modeIndex = (this.modeIndex + 1) % RENDER_MODES.length;
      return this.applyMode();
    },

    setMode(id) {
      const i = RENDER_MODES.findIndex(function (m) { return m.id === id; });
      if (i < 0) return false;
      this.modeIndex = i;
      this.applyMode();
      return true;
    },

    /* ------------------------------------------------------------------ */
    /* F3: RGB565 + 4x4 Bayer dither pass                                  */
    /* ------------------------------------------------------------------ */

    toggleDither() {
      this.dither = !this.dither;
      return 'PS2 DITHER ' + (this.dither ? 'ON' : 'OFF');
    },

    _ensurePost() {
      if (this.ditherRT) return;
      const w = this.bufferW || 854, h = this.bufferH || 480;
      const rt = new THREE.WebGLRenderTarget(w, h, {
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthBuffer: true,
        stencilBuffer: false,
        generateMipmaps: false
      });
      rt.texture.minFilter = THREE.NearestFilter;
      rt.texture.magFilter = THREE.NearestFilter;
      rt.texture.generateMipmaps = false;
      if ('colorSpace' in rt.texture) rt.texture.colorSpace = THREE.NoColorSpace;
      this.ditherRT = rt;

      // 4x4 Bayer thresholds laid out so NearestFilter + RepeatWrapping
      // indexes gl_FragCoord.xy / 4. Values are (index + 0.5) / 16.
      const data = new Uint8Array(16 * 4);
      for (let i = 0; i < 16; i++) {
        const v = Math.round(((BAYER4[i] + 0.5) / 16) * 255);
        data[i * 4] = v; data[i * 4 + 1] = v; data[i * 4 + 2] = v; data[i * 4 + 3] = 255;
      }
      const bayer = new THREE.DataTexture(data, 4, 4, THREE.RGBAFormat);
      bayer.minFilter = THREE.NearestFilter;
      bayer.magFilter = THREE.NearestFilter;
      bayer.generateMipmaps = false;
      bayer.wrapS = bayer.wrapT = THREE.RepeatWrapping;
      bayer.needsUpdate = true;
      this.bayerTex = bayer;

      this.postMat = new THREE.ShaderMaterial({
        uniforms: {
          tDiffuse: { value: rt.texture },
          uBayer: { value: bayer }
        },
        vertexShader: POST_VERT,
        fragmentShader: POST_FRAG,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        fog: false
      });
      this.postScene = new THREE.Scene();
      this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMat);
      quad.frustumCulled = false;
      this.postScene.add(quad);
    },

    render() {
      const r = this.renderer, Game = CC.Game || this.game;
      if (!r || !Game || !Game.scene || !Game.camera) return;
      if (!this.dither) {
        this.encodeUniform.value = 0;
        r.setRenderTarget(null);
        r.render(Game.scene, Game.camera);
        return;
      }
      this._ensurePost();
      const w = this.bufferW, h = this.bufferH;
      const rt = this.ditherRT;
      if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
      // Built-in materials render linear/untone-mapped into RTs by default;
      // the chained fragment block restores tone mapping + sRGB while this is 1.
      this.encodeUniform.value = 1;
      this.acesUniform.value = (r.toneMapping === THREE.ACESFilmicToneMapping) ? 1 : 0;
      this.exposureUniform.value = Number(r.toneMappingExposure) || 1;
      r.setRenderTarget(rt);
      r.clear();
      r.render(Game.scene, Game.camera);
      r.setRenderTarget(null);
      this.encodeUniform.value = 0;
      this.postMat.uniforms.tDiffuse.value = rt.texture;
      r.render(this.postScene, this.postCam);
    },

    /* ------------------------------------------------------------------ */
    /* Nearest-neighbour textures + mipmap exceptions                      */
    /* ------------------------------------------------------------------ */

    _ownerTag(mesh) {
      let tag = '';
      let o = mesh, depth = 0;
      while (o && depth < 4) {
        if (o.name) tag += ' ' + o.name;
        o = o.parent; depth++;
      }
      return tag;
    },

    _wantsMipmaps(tex, hosts, w, h) {
      const max = Math.max(w, h), min = Math.min(w, h);
      let waterMip = false, heightMap = false;
      for (let i = 0; i < hosts.length; i++) {
        const slot = hosts[i].slot || '';
        if (slot === 'uNormalMap' || slot === 'uFoamMap' || slot === 'uCausticMap') waterMip = true;
        if (slot === 'uHeightMap') heightMap = true;
      }
      if (waterMip) return true;         // PSXWater surface maps (normal/foam/caustic)
      if (heightMap) return false;       // height field keeps bilinear filtering (handled in _nearestifyTexture)
      if (max < 256) return false;
      if (max / Math.max(1, min) > 2.5) return false;   // signs / strips / atlases
      let tag = String(tex.name || '');
      for (let i = 0; i < hosts.length; i++) {
        const hs = hosts[i];
        tag += ' ' + ((hs.mat && hs.mat.name) || '') + ' ' + this._ownerTag(hs.mesh);
      }
      if (/billboard|underground|backdrop|skyline|shellbeach|video|shadow|blob|psxdetail|signatlas|neonatlas|decal|atlas/i.test(tag)) return false;
      if (/water|ocean|deep_water/i.test(tag)) return true;
      if (/ground|terrain|road|asphalt|highway|runway|beach|sand|dirt|gravel|land|island|paint/i.test(tag)) return true;
      // World-scale sheets (ground / road / terrain chunks): huge meshes only,
      // never the small per-tile batches (<= ~150 m radius).
      for (let i = 0; i < hosts.length; i++) {
        const m = hosts[i].mesh;
        if (!m || !m.isMesh || !m.geometry) continue;
        let bs = m.geometry.boundingSphere;
        if (!bs && m.geometry.computeBoundingSphere) {
          m.geometry.computeBoundingSphere();
          bs = m.geometry.boundingSphere;
        }
        if (!bs) continue;
        const sc = m.scale ? Math.max(Math.abs(m.scale.x), Math.abs(m.scale.z)) : 1;
        if (bs.radius * sc >= 200) return true;
      }
      return false;
    },

    _nearestifyTexture(tex, hosts) {
      try {
        const data = tex.image;
        if (!data) return;
        const w = data.width || data.videoWidth || 0;
        const h = data.height || data.videoHeight || 0;
        if (!w || !h) return;
        // PSXWater's uHeightMap is a continuous depth/calm data field, not a
        // painted color texture. Nearest sampling it turns smooth river banks
        // and depth shading into huge hard-edged square blocks, so keep it
        // bilinear (no mipmaps, no pixel-art quantization).
        let heightField = false;
        for (let i = 0; i < hosts.length; i++) {
          if (hosts[i] && hosts[i].slot === 'uHeightMap') { heightField = true; break; }
        }
        if (heightField) {
          let changed = false;
          if (tex.magFilter !== THREE.LinearFilter) { tex.magFilter = THREE.LinearFilter; changed = true; }
          if (tex.minFilter !== THREE.LinearFilter) { tex.minFilter = THREE.LinearFilter; changed = true; }
          if (tex.anisotropy !== 1) { tex.anisotropy = 1; changed = true; }
          if (tex.generateMipmaps !== false) { tex.generateMipmaps = false; changed = true; }
          if (changed) tex.needsUpdate = true;
          return;
        }
        const mip = this._wantsMipmaps(tex, hosts, w, h);
        const minF = mip ? THREE.NearestMipmapLinearFilter : THREE.NearestFilter;
        let changed = false;
        if (tex.magFilter !== THREE.NearestFilter) { tex.magFilter = THREE.NearestFilter; changed = true; }
        if (tex.minFilter !== minF) { tex.minFilter = minF; changed = true; }
        if (tex.anisotropy !== 1) { tex.anisotropy = 1; changed = true; }
        if (tex.generateMipmaps !== mip) { tex.generateMipmaps = mip; changed = true; }
        if (changed) tex.needsUpdate = true;
      } catch (e) { /* keep booting on odd textures */ }
    },

    /** Sweep the scene: nearest-neighbour textures + chain PS1 jitter. */
    applyTextures() {
      const scene = this.scene;
      if (!scene) return;
      const seenMat = this._seenMat, seenTex = this._seenTex;
      const uses = new Map();
      const add = function (tex, host) {
        if (!tex || !tex.isTexture || seenTex.has(tex)) return;
        let arr = uses.get(tex);
        if (!arr) { arr = []; uses.set(tex, arr); }
        arr.push(host);
      };
      function visit(o) {
        // Skip already-processed, unmodified subtrees. New nodes are marked
        // dirty (with their ancestors) by the Object3D.add hook in init().
        if (o.__ps2Swept && !o.__ps2Dirty) return;
        const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : null;
        if (mats) {
          for (let i = 0; i < mats.length; i++) {
            const m = mats[i];
            if (!m) continue;
            if (!seenMat.has(m)) {
              seenMat.add(m);
              Pipeline._chainJitter(m);
            }
            for (const k in m) {
              const v = m[k];
              if (v && v.isTexture) add(v, { mesh: o, mat: m, slot: k });
            }
            if (m.uniforms) {
              for (const k in m.uniforms) {
                const u = m.uniforms[k];
                if (u && u.value && u.value.isTexture) add(u.value, { mesh: o, mat: m, slot: k });
              }
            }
          }
        }
        o.__ps2Dirty = false;
        o.__ps2Swept = true;
        const ch = o.children;
        for (let i = 0; i < ch.length; i++) visit(ch[i]);
      }
      visit(scene);
      const self = this;
      uses.forEach(function (hosts, tex) {
        seenTex.add(tex);
        self._nearestifyTexture(tex, hosts);
      });
    },

    /* ------------------------------------------------------------------ */
    /* PS1 vertex jitter — chained onBeforeCompile (uniform-gated)         */
    /* ------------------------------------------------------------------ */

    _chainJitter(material) {
      if (!material || material.userData.ps1Jitter) return material;
      const eligible = material.isMeshLambertMaterial || material.isMeshBasicMaterial ||
        material.isMeshStandardMaterial || material.isMeshPhongMaterial ||
        material.isMeshToonMaterial || material.isMeshMatcapMaterial ||
        material.isPointsMaterial || material.isLineBasicMaterial ||
        material.isLineDashedMaterial || material.isSpriteMaterial;
      if (!eligible) return material;
      material.userData.ps1Jitter = true;
      const origCompile = material.onBeforeCompile;
      const origKey = material.customProgramCacheKey;
      const toneMapped = material.toneMapped !== false;
      const fragBlock = toneMapped ? FRAG_ENCODE_GLSL : FRAG_ENCODE_GLSL.replace('uPS2Aces > 0.5', 'false');
      material.onBeforeCompile = function (shader, renderer) {
        if (typeof origCompile === 'function') origCompile.call(this, shader, renderer);
        // ---- vertex: PS1 screen-space snapping (uniform-gated) ----
        if (shader.vertexShader.indexOf('#include <project_vertex>') !== -1) {
          shader.uniforms.uPS1Jitter = Pipeline.jitterUniform;
          shader.uniforms.uPS1Grid = Pipeline.jitterGrid;
          shader.vertexShader = 'uniform float uPS1Jitter;\nuniform vec2 uPS1Grid;\n' +
            shader.vertexShader.replace(
              '#include <project_vertex>',
              ['#include <project_vertex>',
                'if (uPS1Jitter > 0.5 && gl_Position.w > 0.0) {',
                '  vec2 ps1Ndc = gl_Position.xy / gl_Position.w;',
                '  ps1Ndc = floor(ps1Ndc * uPS1Grid + 0.5) / uPS1Grid;',
                '  gl_Position.xy = ps1Ndc * gl_Position.w;',
                '}'].join('\n'));
        }
        // ---- fragment: RT tone-map + sRGB encode trailer (uniform-gated) ----
        const fs = shader.fragmentShader;
        if (fs.indexOf('#include <fog_fragment>') !== -1) {
          shader.uniforms.uPS2Encode = Pipeline.encodeUniform;
          shader.uniforms.uPS2Aces = Pipeline.acesUniform;
          shader.uniforms.uPS2Exposure = Pipeline.exposureUniform;
          shader.fragmentShader = FRAG_ENCODE_PREFIX +
            fs.replace('#include <fog_fragment>', '#include <fog_fragment>\n' + fragBlock);
        } else if (fs.indexOf('#include <colorspace_fragment>') !== -1) {
          shader.uniforms.uPS2Encode = Pipeline.encodeUniform;
          shader.uniforms.uPS2Aces = Pipeline.acesUniform;
          shader.uniforms.uPS2Exposure = Pipeline.exposureUniform;
          shader.fragmentShader = FRAG_ENCODE_PREFIX +
            fs.replace('#include <colorspace_fragment>', '#include <colorspace_fragment>\n' + fragBlock);
        }
      };
      material.customProgramCacheKey = function () {
        let base = '';
        try { base = (typeof origKey === 'function') ? (origKey.call(this) || '') : ''; } catch (e) { base = ''; }
        return (base ? base + '|' : '') + 'ps1j' + (toneMapped ? 't' : 'n');
      };
      material.needsUpdate = true;
      return material;
    },

    /* ------------------------------------------------------------------ */
    /* F4: dynamic day/night + PS2 sunset haze / clear day presets         */
    /* ------------------------------------------------------------------ */

    cycleAtmosphere() {
      this.atmoIndex = (this.atmoIndex + 1) % ATMOS.length;
      this._atmoApplied = null;
      return ATMOS[this.atmoIndex].label;
    },

    setAtmosphere(id) {
      if (id === 'original') id = 'dynamic'; // legacy id for manual-lighting mode
      const i = ATMOS.findIndex(function (a) { return a.id === id; });
      if (i < 0) return false;
      this.atmoIndex = i;
      this._atmoApplied = null;
      return true;
    },

    _ensureTone(aces) {
      const r = this.renderer;
      if (!r || this._toneAces === aces) return;
      this._toneAces = aces;
      r.toneMapping = aces ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
      r.toneMappingExposure = aces ? (this._origExposure || 1.08) : 1.0;
      // Tone mapping is baked into compiled programs: flag lit materials.
      const mats = new Set();
      if (this.scene) {
        this.scene.traverse(function (o) {
          const m = o.material;
          if (!m) return;
          (Array.isArray(m) ? m : [m]).forEach(function (mm) {
            if (mm && !mm.isShaderMaterial) mats.add(mm);
          });
        });
      }
      mats.forEach(function (m) { m.needsUpdate = true; });
    },

    _restoreDynamic(clouds) {
      if (this._atmoApplied === 'dynamic') return;
      this._atmoApplied = 'dynamic';
      const scene = this.scene, g = CC.Game || this.game;
      if (this._fogExp2 && scene.fog !== this._fogExp2) scene.fog = this._fogExp2;
      this._ensureTone(true);
      // Weather.update() and LightingSystem.update() run earlier in the same
      // frame and already apply the current time-of-day colours/intensities
      // to sun, hemisphere, fog and sky. Do not overwrite them with the
      // startup snapshot here or the clock would freeze at the boot hour.
      if (g && g.fill) g.fill.intensity = this._origFillIntensity;
      if (clouds && clouds.setPaletteOverride) clouds.setPaletteOverride(null);
      const psx = this._psxWater();
      if (psx && psx.applyStorm) {
        const S = CC.StormSystem && CC.StormSystem.ready ? CC.StormSystem : null;
        psx.applyStorm(S ? S.intensity : (psx.stormIntensity || 0),
          [S ? S.windDirX : (psx.stormWindX || 0.82), S ? S.windDirZ : (psx.stormWindZ || 0.57)]);
      }
    },

    _updateAtmosphere(dt, Game) {
      const scene = this.scene, r = this.renderer;
      if (!scene || !r) return;
      const S = CC.StormSystem && CC.StormSystem.ready ? CC.StormSystem : null;
      const stormRaw = S ? clamp(Number(S.intensity) || 0, 0, 1) : 0;
      // Storm intensity already eases over 20-40 s; a fast extra damper keeps
      // F4/first-frame pops and abrupt storm resets from snapping the haze.
      this._stormK = dt > 0
        ? lerp(this._stormK || 0, stormRaw, 1 - Math.exp(-7 * dt))
        : stormRaw;
      const s = clamp(this._stormK, 0, 1);
      this.stormBlend = s;
      const flash = S ? Math.max(0, Number(S.flash) || 0) : 0;
      const clouds = CC.Weather && CC.Weather.cloudSystem ? CC.Weather.cloudSystem : null;
      const atmo = ATMOS[this.atmoIndex].id;

      if (atmo === 'dynamic') {
        this._restoreDynamic(clouds);
        return;
      }
      const P = PRESETS[atmo];
      this._atmoApplied = atmo;
      this._ensureTone(false);

      // ---- linear fog: sunset -> slate mid -> storm navy, pulled inward ----
      if (scene.fog !== this._fog) scene.fog = this._fog;
      const fog = this._fog;
      if (s <= 0.5) fog.color.copy(P.fog).lerp(FOG_MID, s * 2);
      else fog.color.copy(FOG_MID).lerp(STORM.fog, (s - 0.5) * 2);
      const airV = Game && Game.vehicles ? Game.vehicles[Game.activeKey] : null;
      const airK = CC.airViewFactor ? CC.airViewFactor(airV) : 0;
      fog.near = lerp(P.fogNear, STORM.fogNear, s) + airK * 80;
      fog.far = lerp(P.fogFar, STORM.fogFar, s) + airK * 1750 * (1 - 0.35 * s);
      if (flash > 0) {
        // Storm lightning: additive #9ab4d6 fog spike, intentionally unclamped.
        fog.color.r += FLASH_R * flash;
        fog.color.g += FLASH_G * flash;
        fog.color.b += FLASH_B * flash;
      }

      // ---- sky background + sun / hemisphere / fill ----
      const zen = this._tmpZen || (this._tmpZen = new THREE.Color());
      zen.copy(P.zenith).lerp(STORM.zenith, s);
      if (scene.background && scene.background.isColor) scene.background.copy(zen);
      else scene.background = zen.clone();

      const v = Game && Game.vehicles ? Game.vehicles[Game.activeKey] : null;
      const pp = (v && v.pos) || (Game && Game.camera && Game.camera.position) || { x: 0, y: 0, z: 0 };
      const sunDir = P.sunDir;
      if (Game && Game.sun) {
        Game.sun.position.set(pp.x + sunDir.x * 260, pp.y + sunDir.y * 260, pp.z + sunDir.z * 260);
        Game.sun.target.position.set(pp.x, pp.y, pp.z);
        Game.sun.target.updateMatrixWorld();
        Game.sun.color.copy(P.sunColor).lerp(STORM.sun, s);
        Game.sun.intensity = lerp(P.sunIntensity, STORM.sunIntensity, s) + flash * 0.35;
      }
      if (Game && Game.hemi) {
        Game.hemi.color.copy(P.hemiSky).lerp(STORM.hemiSky, s);
        Game.hemi.groundColor.copy(P.hemiGround).lerp(STORM.hemiGround, s);
        Game.hemi.intensity = lerp(P.hemiIntensity, STORM.hemiIntensity, s) + flash * 0.25;
      }
      if (Game && Game.fill) Game.fill.intensity = lerp(P.fillIntensity, 0.10, s);

      // ---- PSXClouds palette: zenith/mid/horizon, rims, underbellies, sun ----
      if (clouds && clouds.setPaletteOverride) {
        if (clouds.sunDirection) clouds.sunDirection.copy(sunDir);
        if (clouds.moonDirection) clouds.moonDirection.copy(sunDir).negate();
        const ov = this._cloudOverride;
        const keys = ['zenith', 'horizon', 'skyMid', 'ground', 'cloudTop', 'cloudBottom', 'cloudRim', 'cirrus', 'sun', 'sunDisc'];
        for (let i = 0; i < keys.length; i++) {
          const k = keys[i];
          const c = ov[k] || (ov[k] = new THREE.Color());
          c.copy(P[k]).lerp(STORM[k], s);
        }
        if (flash > 0) {
          ov.horizon.r += FLASH_R * flash * 0.6; ov.horizon.g += FLASH_G * flash * 0.6; ov.horizon.b += FLASH_B * flash * 0.6;
          ov.zenith.r += FLASH_R * flash * 0.35; ov.zenith.g += FLASH_G * flash * 0.35; ov.zenith.b += FLASH_B * flash * 0.35;
          ov.cloudRim.r += FLASH_R * flash * 0.5; ov.cloudRim.g += FLASH_G * flash * 0.5; ov.cloudRim.b += FLASH_B * flash * 0.5;
        }
        ov.skyMidMix = P.skyMidMix;
        ov.golden = lerp(P.golden, 0.10, s);
        ov.night = 0;
        ov.star = 0;
        ov.sunPower = lerp(P.sunPower, 0.5, s);
        clouds.setPaletteOverride(ov);
      }

      // ---- PSXWater reflection / glint uniforms aligned to the same sun ----
      const psx = this._psxWater();
      if (psx && psx.uniforms) {
        const u = psx.uniforms;
        if (u.uSkyColor) {
          const c = u.uSkyColor.value;
          c.x = lerp(P.waterSky.r, STORM_WATER_SKY.r, s);
          c.y = lerp(P.waterSky.g, STORM_WATER_SKY.g, s);
          c.z = lerp(P.waterSky.b, STORM_WATER_SKY.b, s);
        }
        if (u.uSunColor) {
          const c = u.uSunColor.value;
          c.x = lerp(P.waterSun.r, STORM_WATER_SUN.r, s);
          c.y = lerp(P.waterSun.g, STORM_WATER_SUN.g, s);
          c.z = lerp(P.waterSun.b, STORM_WATER_SUN.b, s);
        }
        if (u.uSunDir) u.uSunDir.value.copy(sunDir);
      }
    },

    /* ------------------------------------------------------------------ */
    /* Per-frame update (call once before render)                          */
    /* ------------------------------------------------------------------ */
    update(dt, Game) {
      if (!this.ready) return;
      Game = Game || CC.Game || this.game;
      const step = Number(dt) || 0;
      this._updateAtmosphere(step, Game);
      // Catch textures / materials created after boot (NPC cars, markers...).
      // Low-end mode skips the periodic full-scene sweep (finalize() already
      // processed the boot scene); traversing 16k objects every second was a
      // visible periodic hitch in the software renderer.
      this._texTimer -= step;
      if (this._texTimer <= 0) {
        this._texTimer = 1.0;
        if (!(CC.perfLowEnd || (Game && Game.lowEnd))) this.applyTextures();
      }
    },

    /** Full sweep at the end of boot (after World/Details/PSXDetailPass). */
    finalize() {
      this.applyTextures();
      this._applyJitterState();
    }
  };

  /* Global helpers for the console / future menus. */
  CC.ps2CycleMode = function () { return Pipeline.cycleMode(); };
  CC.ps2ToggleDither = function () { return Pipeline.toggleDither(); };
  CC.ps2CycleAtmosphere = function () { return Pipeline.cycleAtmosphere(); };
})();
