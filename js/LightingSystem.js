/* Coastal Cruise - PS2-era atmosphere: exponential fog, gradient sky dome and
 * smoothly blended morning / golden-hour / dusk / night lighting.
 *
 * The existing Weather module still owns the clock, sun orbit and rain state.
 * This system runs immediately after Weather.update() and only adjusts the
 * colour/atmosphere side of that state, so the P/settings controls keep working.
 */
(function () {
  'use strict';

  const CC = window.CC;
  const C = CC.C;
  const U = CC.util;

  const SKY_VERT = [
    'varying vec3 vWorld;',
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = uv;',
    '  vec4 world = modelMatrix * vec4(position, 1.0);',
    '  vWorld = world.xyz;',
    '  gl_Position = projectionMatrix * viewMatrix * world;',
    '}'
  ].join('\n');

  // Three baked CraftPix backgrounds (day / golden / night) replace the flat
  // gradient. The original gradient is still mixed in at dusk and in rain so
  // the existing Weather palette keeps control of the mood.
  const SKY_FRAG = [
    'uniform sampler2D uDay;',
    'uniform sampler2D uGolden;',
    'uniform sampler2D uNight;',
    'uniform vec3 uWeights;',
    'uniform vec3 uTint;',
    'uniform float uArt;',
    'uniform vec3 uTop;',
    'uniform vec3 uHorizon;',
    'uniform vec3 uBottom;',
    'uniform vec3 uSunDir;',
    'uniform vec3 uSunTint;',
    'uniform float uSunAmt;',
    'uniform float uHaze;',
    'uniform float uNightAmt;',
    'uniform float uTime;',
    'varying vec3 vWorld;',
    'varying vec2 vUv;',
    'void main() {',
    '  vec3 art = texture2D(uDay, vUv).rgb * uWeights.x;',
    '  art += texture2D(uGolden, vUv).rgb * uWeights.y;',
    '  art += texture2D(uNight, vUv).rgb * uWeights.z;',
    '  art *= uTint;',
    '  vec3 dir = normalize(vWorld - cameraPosition);',
    '  float h = dir.y;',
    // Two-stage vertical gradient: a long fade out of the horizon haze into
    // the upper sky, then a slight cool lift at the zenith so the dome does
    // not read as one flat wash.
    '  float upper = smoothstep(-0.03, 0.66, h);',
    '  vec3 col = mix(uHorizon, uTop, pow(upper, 0.8));',
    '  float zenith = smoothstep(0.35, 1.0, h);',
    '  col = mix(col, uTop * 1.04, zenith * 0.35);',
    '  float lower = smoothstep(0.02, -0.32, h);',
    '  col = mix(col, uBottom, lower * 0.92);',
    '  col = mix(col, art, uArt);',
    // Tight haze line right on the horizon, then the wider sunset wash.
    '  float band = exp(-abs(h) * 16.0) * uHaze;',
    '  col = mix(col, uHorizon, band * 0.62);',
    '  vec2 flatDir = normalize(vec2(dir.x, dir.z) + vec2(1e-5));',
    '  vec2 flatSun = normalize(vec2(uSunDir.x, uSunDir.z) + vec2(1e-5));',
    '  float az = max(dot(flatDir, flatSun), 0.0);',
    '  float warm = exp(-max(h, 0.0) * 5.5) * (0.3 + az * az * 0.7);',
    '  float warmAmt = uSunAmt * (1.0 - uNightAmt * 0.55);',
    '  col = mix(col, uSunTint, clamp(warm * warmAmt * 0.6, 0.0, 1.0));',
    '  float sd = max(dot(dir, uSunDir), 0.0);',
    '  float sunUp = smoothstep(-0.06, 0.03, uSunDir.y);',
    '  float glow = pow(sd, 6.0) * 0.16 + pow(sd, 32.0) * 0.22 + pow(sd, 200.0) * 0.45;',
    '  col += uSunTint * glow * uSunAmt * sunUp * (1.0 - uNightAmt * 0.85);',
    '  col += uSunTint * smoothstep(0.9993, 0.9997, sd) * 1.05 * sunUp * (1.0 - uNightAmt);',
    '  if (dir.y > 0.02) {',
    '    vec2 cell = floor(dir.xz / max(dir.y, 0.02) * 55.0);',
    '    float hsh = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);',
    '    float tw = 0.55 + 0.45 * sin(uTime * 2.6 + hsh * 45.0);',
    '    col += vec3(0.82, 0.87, 1.0) * step(0.993, hsh) * tw * uNightAmt * 0.45;',
    '  }',
    '  vec3 moonDir = normalize(vec3(-0.35, 0.55, -0.45));',
    '  float md = dot(dir, moonDir);',
    '  col += vec3(0.95, 0.95, 0.86) * (smoothstep(0.9994, 0.9997, md) * 1.1 + pow(max(md, 0.0), 80.0) * 0.35) * uNightAmt;',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  // Warm pre-sunset palette sampled from the approved harbor intro. The light
  // is amber but not yet orange, with a rose-violet fill, so buildings keep the
  // video's warm windows without turning the whole town red.
  const sunBase = new THREE.Color(0xffd39a);
  const sunGolden = new THREE.Color(0xffc178);
  const sunDusk = new THREE.Color(0xff714d);
  const sunNight = new THREE.Color(0xa8c8ff);
  const hemiBase = new THREE.Color(0xffd9b6);
  const hemiGolden = new THREE.Color(0xffd0a0);
  const hemiDusk = new THREE.Color(0xc99ac1);
  const hemiNight = new THREE.Color(0x7897c2);
  const groundBase = new THREE.Color(0x5c7a4d);
  const groundNight = new THREE.Color(0x243a34);
  const accent = new THREE.Color(0xe8ad72);
  const tmpTop = new THREE.Color();
  const tmpHorizon = new THREE.Color();
  const tmpBottom = new THREE.Color();
  const tmpTint = new THREE.Color();
  const tmpSunTint = new THREE.Color();
  const tmpSunDir = new THREE.Vector3();
  const sunsetRose = new THREE.Color(0xff9d76);
  const rainTint = new THREE.Color(0x8296a0);

  function pulse(t, start, peak, end) {
    if (t <= start || t >= end) return 0;
    return t < peak ? (t - start) / (peak - start) : (end - t) / (end - peak);
  }

  function skyTexture(key, fallback) {
    const uri = CC.GeneratedAssets && CC.GeneratedAssets.textures &&
      CC.GeneratedAssets.textures[key];
    if (!uri) return fallback || null;
    const tex = new THREE.TextureLoader().load(uri);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 1;
    return tex;
  }

  const LightingSystem = (CC.LightingSystem = {
    ready: false,
    phase: 'Morning',
    dome: null,

    init(scene, opts) {
      if (this.ready || !scene) return this;
      opts = opts || {};
      const weather = CC.Weather;
      const renderer = opts.renderer || (CC.Game && CC.Game.renderer);

      // Blob shadows replace the 2048px cascaded sun map. Keeping those flags
      // on object meshes is harmless once the renderer pass is disabled.
      if (renderer && renderer.shadowMap) renderer.shadowMap.enabled = false;
      if (opts.sun) opts.sun.castShadow = false;

      const fogColor = (weather && weather.fog && weather.fog.color) ||
        new THREE.Color(C.COLORS.fog);
      const fog = new THREE.FogExp2(fogColor.clone(), 0.00125);
      scene.fog = fog;
      if (weather) weather.fog = fog; // Weather.update() writes fog.color here.

      // The PSXCloudSystem owns the procedural sky dome, cirrus layer and
      // low-poly clouds when present; the legacy baked-art dome is only a
      // fallback for standalone use without PSXClouds.global.js.
      const clouds = CC.PSXClouds || (weather && weather.cloudSystem) || null;
      const usePSXClouds = !!(clouds && clouds.ready);
      this.usePSXClouds = usePSXClouds;
      if (!usePSXClouds) {
        const fallbackSky = CC.TextureGenerator && CC.TextureGenerator.sky
          ? CC.TextureGenerator.sky() : null;
        const dayMap = skyTexture('craftSkyDay', fallbackSky);
        const goldenMap = skyTexture('craftSkyGolden', fallbackSky);
        const nightMap = skyTexture('craftSkyNight', fallbackSky);
        this.hasSkyArt = !!(dayMap && goldenMap && nightMap);

        const geometry = new THREE.SphereGeometry(680, 36, 20);
        const material = new THREE.ShaderMaterial({
          uniforms: {
            uDay: { value: dayMap },
            uGolden: { value: goldenMap },
            uNight: { value: nightMap },
            uWeights: { value: new THREE.Vector3(1, 0, 0) },
            uTint: { value: new THREE.Color(0xffffff) },
            uArt: { value: this.hasSkyArt ? 0.92 : 0 },
            uTop: { value: new THREE.Color(C.COLORS.skyTop) },
            uHorizon: { value: fogColor.clone() },
            uBottom: { value: fogColor.clone().multiplyScalar(0.7) },
            uSunDir: { value: new THREE.Vector3(0, 1, 0) },
            uSunTint: { value: sunGolden.clone() },
            uSunAmt: { value: 0.1 },
            uHaze: { value: 0.5 },
            uNightAmt: { value: 0 },
            uTime: { value: 0 }
          },
          vertexShader: SKY_VERT,
          fragmentShader: SKY_FRAG,
          side: THREE.BackSide,
          depthWrite: false,
          depthTest: true,
          fog: false
        });
        const dome = new THREE.Mesh(geometry, material);
        dome.renderOrder = -1000;
        dome.frustumCulled = false;
        scene.add(dome);
        this.dome = dome;
      } else {
        this.hasSkyArt = false;
        this.dome = null;
      }
      this.scene = scene;
      this.sun = opts.sun || null;
      this.hemi = opts.hemi || null;
      this.weather = weather || null;
      this.ready = true;
      this.update(0, 0, { pos: new THREE.Vector3() }, weather);
      return this;
    },

    update(dt, time, player, weather) {
      if (!this.ready) return;
      const w = weather || this.weather;
      if (!w) return;
      const tod = w.timeOfDay;
      const morning = pulse(tod, 0.17, 0.28, 0.44);
      const golden = pulse(tod, 0.61, 0.71, 0.80);
      const dusk = pulse(tod, 0.73, 0.81, 0.90);
      const night = U.clamp(w.night || 0, 0, 1);
      const rain = U.clamp(w.rain || 0, 0, 1);

      this.phase = night > 0.6 ? 'Night' : dusk > golden ? 'Dusk' :
        golden > morning ? 'Golden Hour' : morning > 0.15 ? 'Morning' : 'Day';

      // Exponential haze thickens at golden hour, dusk, night and during rain.
      // A nor'easter pulls the fog in hard; the squared term keeps a breeze
      // subtle while a severe storm closes the horizon down to a few hundred m.
      const stormAmt = CC.StormSystem && CC.StormSystem.ready
        ? U.clamp(CC.StormSystem.intensity, 0, 1) : 0;
      const fogTarget = 0.00098 + golden * 0.00032 + dusk * 0.00046 +
        night * 0.0005 + rain * 0.00045 +
        stormAmt * 0.0024 + stormAmt * stormAmt * 0.0026;
      this.scene.fog.density = dt > 0
        ? U.damp(this.scene.fog.density, fogTarget, 1.6, dt)
        : fogTarget;

      // Legacy baked-art dome updates (skipped when PSXCloudSystem owns the sky).
      if (this.dome) {
        tmpHorizon.copy(w.fog ? w.fog.color : new THREE.Color(C.COLORS.fog));
        accent.setHex(golden > dusk ? 0xffc178 : 0xd7788f);
        tmpHorizon.lerp(accent, Math.max(golden * 0.5, dusk * 0.36, 0.08));
        tmpTop.copy(w.sky || new THREE.Color(C.COLORS.skyTop));
        tmpBottom.copy(tmpHorizon).multiplyScalar(0.74);

        const uniforms = this.dome.material.uniforms;
        uniforms.uTop.value.copy(tmpTop);
        uniforms.uHorizon.value.copy(tmpHorizon);
        uniforms.uBottom.value.copy(tmpBottom);
        uniforms.uHaze.value = 0.36 + golden * 0.35 + dusk * 0.3 + rain * 0.18;
        uniforms.uNightAmt.value = night;
        uniforms.uTime.value = time || 0;

        // Same sun arc Weather uses, so the glow in the dome sits under the
        // actual sun light and travels with the time-of-day slider.
        const sunAngle = (tod - 0.25) * Math.PI * 2;
        tmpSunDir.set(Math.cos(sunAngle) * 190, Math.sin(sunAngle) * 220, 70).normalize();
        tmpSunTint.copy(sunGolden).lerp(sunDusk, Math.max(dusk, golden * 0.25))
          .lerp(sunsetRose, dusk * 0.45);
        uniforms.uSunDir.value.copy(tmpSunDir);
        uniforms.uSunTint.value.copy(tmpSunTint);
        uniforms.uSunAmt.value = U.clamp(0.18 + golden + dusk * 0.9 + morning * 0.35, 0, 1.2);

        // Blend the three baked sky paintings so the time-of-day sliders and the
        // automatic clock still cross-fade instead of hard-cutting at a phase.
        const goldenWeight = Math.max(golden, dusk * 0.82);
        const nightWeight = U.clamp(night + dusk * 0.3, 0, 1);
        const dayWeight = Math.max(0, 1 - goldenWeight - nightWeight);
        const weightSum = dayWeight + goldenWeight + nightWeight || 1;
        uniforms.uWeights.value.set(
          dayWeight / weightSum, goldenWeight / weightSum, nightWeight / weightSum
        );
        tmpTint.setHex(0xffffff)
          .lerp(sunGolden, goldenWeight * 0.16)
          .lerp(hemiNight, nightWeight * 0.38)
          .lerp(rainTint, rain * 0.42);
        uniforms.uTint.value.copy(tmpTint);
        uniforms.uArt.value = this.hasSkyArt
          ? U.clamp(0.93 - rain * 0.24 - night * 0.05, 0.58, 0.95) : 0;
        if (player && player.pos) this.dome.position.set(player.pos.x, 0, player.pos.z);
      }

      // Keep scene fog and directional sun colour synced to the PSX sky.
      if (CC.PSXClouds && CC.PSXClouds.ready) {
        if (this.scene && this.scene.fog) this.scene.fog.color.copy(CC.PSXClouds.horizonColor);
        if (this.sun) this.sun.color.copy(CC.PSXClouds.sunColor);
      }

      if (this.sun) {
        if (!(CC.PSXClouds && CC.PSXClouds.ready)) {
          this.sun.color.copy(sunBase)
            .lerp(sunGolden, golden * 0.8)
            .lerp(sunDusk, dusk * 0.85)
            .lerp(sunNight, night * 0.72);
        }
        this.sun.intensity *= 1 + golden * 0.12 - night * 0.12;
      }
      if (this.hemi) {
        this.hemi.color.copy(hemiBase)
          .lerp(hemiGolden, golden * 0.75)
          .lerp(hemiDusk, dusk * 0.7)
          .lerp(hemiNight, night * 0.85);
        this.hemi.groundColor.copy(groundBase).lerp(groundNight, night * 0.8);
        this.hemi.intensity *= 0.92 + golden * 0.14;
      }
      if (w.moonLight) w.moonLight.color.setHex(0xb9d3ff);

      if (CC.TextureGenerator) CC.TextureGenerator.setNight(night);
      if (CC.EnvironmentManager) CC.EnvironmentManager.setNight(night);
      if (CC.PSXBuildings) CC.PSXBuildings.updateLighting(tod, night);
    }
  });
})();
