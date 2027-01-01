/* PSXWater.js — self-contained PSX / PS2-era water system (ES6 module).
 *
 * Inspired by GTA: San Andreas (PS2) coastlines and Wave Race / PS1 water:
 * low-poly undulating geometry with PS1 fixed-point vertex wobble, procedural
 * nearest-neighbour pixel textures, 15-bit colour quantisation with ordered
 * Bayer dithering, depth-based absorption, shoreline foam, Fresnel sky
 * reflection, crisp pixel specular glints and shallow-water caustics.
 *
 * Public surface
 *   const water = new PSXWater({ THREE, scene, width, height, cx, cz, preset });
 *   water.update(deltaTime);                  // advance time + scroll UVs
 *   water.setPreset('CALM_HARBOR');           // or 'OPEN_OCEAN' / 'RIVER_CURRENT'
 *   water.getWaterHeightAt(x, z, time);       // CPU mirror of the vertex shader
 *   water.getWaveHeightAt(x, z, time, storm); // same, explicit storm intensity
 *   water.getWaveNormalAt(x, z, time);        // CPU surface normal
 *   water.applyStorm(0.75, [0.8, 0.6]);       // morph swells + foam, shared by GPU/CPU
 *   water.bakeHeightMap(sampler, opts);       // terrain depth + wave-attenuation map
 *   water.setUniform(name, value);            // uWaveHeight, uFoamThreshold, ...
 *   water.dispose();
 *
 * Key uniforms (tune live or per zone):
 *   uWaveHeight (float)      uWaveSpeed (float)      uFlowDirection (vec2)
 *   uShallowColor (vec3)     uDeepColor (vec3)       uFoamThreshold (float)
 *   uPSXSnapResolution (vec2) uPSXSnap (float 0/1)
 *
 * Minimal demo scene (serve over http; three via import-map or bundler):
 * ---------------------------------------------------------------------
 *   import * as THREE from 'three';
 *   import PSXWater from './PSXWater.js';
 *
 *   const renderer = new THREE.WebGLRenderer({ antialias: false });
 *   renderer.setSize(innerWidth, innerHeight);
 *   document.body.appendChild(renderer.domElement);
 *   const scene = new THREE.Scene();
 *   scene.background = new THREE.Color(0x8fc4e6);
 *   const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 4000);
 *   camera.position.set(0, 9, 30);
 *   camera.lookAt(0, 0, 0);
 *   const sun = new THREE.DirectionalLight(0xfff2d0, 2.0);
 *   sun.position.set(60, 90, 40);
 *   scene.add(sun);
 *
 *   // Sloping sand shoreline that dips below the waterline.
 *   const shoreGeo = new THREE.PlaneGeometry(160, 90, 32, 18);
 *   shoreGeo.rotateX(-Math.PI / 2);
 *   const sp = shoreGeo.attributes.position;
 *   for (let i = 0; i < sp.count; i++) {
 *     sp.setY(i, Math.max(-4, (sp.getX(i) + 80) * 0.075));
 *   }
 *   shoreGeo.computeVertexNormals();
 *   scene.add(new THREE.Mesh(shoreGeo, new THREE.MeshLambertMaterial({ color: 0xd9c79a })));
 *
 *   const water = new PSXWater({
 *     THREE, scene, width: 160, height: 140, cx: 0, cz: 0,
 *     segmentsX: 128, segmentsZ: 112, preset: 'CALM_HARBOR',
 *     sunDirection: sun.position
 *   });
 *   // Give the shader the shoreline depth + wave-attenuation map:
 *   water.bakeHeightMap((x, z) => ({
 *     height: Math.max(-4, (x + 80) * 0.075),
 *     calm: 1
 *   }), { res: 128 });
 *
 *   const floater = new THREE.Mesh(
 *     new THREE.SphereGeometry(0.8, 10, 8),
 *     new THREE.MeshLambertMaterial({ color: 0xd05a3a }));
 *   floater.position.set(0, 0, 0);
 *   scene.add(floater);
 *
 *   const clock = new THREE.Clock();
 *   (function frame() {
 *     const dt = Math.min(0.1, clock.getDelta());
 *     water.update(dt);
 *     floater.position.y = water.getWaterHeightAt(floater.position.x, floater.position.z, water.time);
 *     renderer.render(scene, camera);
 *     requestAnimationFrame(frame);
 *   })();
 * ---------------------------------------------------------------------
 */

/* Wave layers: dir (x,z — normalised on setup), wavelength (m), amplitude (m),
   phase speed (m/s) and Gerstner steepness. Six overlapping layers give
   non-repeating ocean swells plus choppy harbor ripples. The vertex shader
   and the CPU getWaterHeightAt() both consume exactly this table. */
const DEFAULT_WAVES = [
  { dir: [0.92, 0.38], len: 72.0, amp: 0.40, spd: 7.0, steep: 0.42 },
  { dir: [0.52, 0.85], len: 46.0, amp: 0.28, spd: 5.4, steep: 0.40 },
  { dir: [-0.30, 0.95], len: 29.0, amp: 0.19, spd: 4.4, steep: 0.36 },
  { dir: [0.78, -0.63], len: 15.0, amp: 0.10, spd: 3.1, steep: 0.32 },
  { dir: [-0.60, 0.80], len: 8.5, amp: 0.055, spd: 2.3, steep: 0.28 },
  { dir: [0.99, 0.10], len: 4.6, amp: 0.03, spd: 1.8, steep: 0.22 }
];

/* Storm morphing. Every layer keeps its calm-weather base values; at full
   storm intensity the long swells stretch and align with the wind while the
   short chop gets faster and steeper. The same blend is written to the shader
   uniforms and used by the CPU height queries, so boats float on the exact
   surface that is drawn. */
const STORM_WAVE_LEN = [1.30, 1.22, 1.14, 1.02, 0.92, 0.85];
const STORM_WAVE_AMP = [0.70, 0.80, 1.00, 1.30, 1.60, 1.90];
const STORM_WAVE_SPD = [0.15, 0.22, 0.32, 0.50, 0.75, 1.00];
const STORM_WAVE_STEEP = [0.25, 0.32, 0.40, 0.55, 0.70, 0.85];
const STORM_WAVE_HEIGHT = 2.6;

// Bruised slate-grey / deep-navy storm palette, blended against the preset.
const STORM_COLORS = {
  uShallowColor: [0.12, 0.36, 0.40],
  uDeepColor: [0.02, 0.07, 0.13],
  uSkyColor: [0.30, 0.36, 0.43],
  uFoamColor: [0.86, 0.92, 0.96],
  uSunColor: [0.68, 0.74, 0.80]
};

function smooth01(x) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function clamp01(x) {
  return Math.max(0, Math.min(1, Number(x) || 0));
}

const WAVE_TMP = { dirX: 1, dirZ: 0, len: 1, amp: 0, spd: 1, steep: 0 };

/* Zone presets — pass a name to setPreset() or spread/override fields. */
export const WATER_PRESETS = {
  // Open ocean: large rolling swells, deep navy blue, heavy whitecaps.
  OPEN_OCEAN: {
    waveHeight: 1.0,
    waveSpeed: 1.0,
    waves: [
      { dir: [0.92, 0.38], len: 72.0, amp: 0.40, spd: 7.0, steep: 0.44 },
      { dir: [0.52, 0.85], len: 46.0, amp: 0.28, spd: 5.4, steep: 0.42 },
      { dir: [-0.30, 0.95], len: 29.0, amp: 0.19, spd: 4.4, steep: 0.38 },
      { dir: [0.78, -0.63], len: 15.0, amp: 0.10, spd: 3.1, steep: 0.32 },
      { dir: [-0.60, 0.80], len: 8.5, amp: 0.055, spd: 2.3, steep: 0.28 },
      { dir: [0.99, 0.10], len: 4.6, amp: 0.03, spd: 1.8, steep: 0.22 }
    ],
    shallowColor: '#2fae9a',
    deepColor: '#0a2a4e',
    skyColor: '#9fc9e8',
    foamColor: '#eef7ff',
    sunColor: '#fff6d8',
    foamThreshold: 0.55,
    reflectivity: 0.55,
    specular: 1.0,
    flowDirection: [0.65, 0.35],
    flowSpeed: 1.0,
    psxSnap: 1,
    psxSnapResolution: [320, 240]
  },
  // Calm harbor: tight gentle ripples, murky green-blue tint, high reflection.
  CALM_HARBOR: {
    waveHeight: 0.55,
    waveSpeed: 0.85,
    waves: [
      { dir: [0.85, 0.45], len: 38.0, amp: 0.22, spd: 4.6, steep: 0.32 },
      { dir: [0.35, 0.92], len: 22.0, amp: 0.14, spd: 3.4, steep: 0.30 },
      { dir: [-0.42, 0.90], len: 13.0, amp: 0.08, spd: 2.6, steep: 0.28 },
      { dir: [0.70, -0.70], len: 8.0, amp: 0.05, spd: 2.0, steep: 0.24 },
      { dir: [-0.55, 0.83], len: 5.2, amp: 0.03, spd: 1.6, steep: 0.20 },
      { dir: [0.98, 0.18], len: 3.4, amp: 0.018, spd: 1.3, steep: 0.16 }
    ],
    shallowColor: '#3f8f7a',
    deepColor: '#123c46',
    skyColor: '#a9cfe2',
    foamColor: '#e8f3f0',
    sunColor: '#fff3d2',
    foamThreshold: 0.78,
    reflectivity: 0.82,
    specular: 0.8,
    flowDirection: [0.16, 0.1],
    flowSpeed: 0.7,
    psxSnap: 1,
    psxSnapResolution: [320, 240]
  },
  // River current: directional UV flow, fast surface streaks, turbulent banks.
  RIVER_CURRENT: {
    waveHeight: 0.5,
    waveSpeed: 1.35,
    waves: [
      { dir: [0.9, 0.42], len: 30.0, amp: 0.20, spd: 5.2, steep: 0.38 },
      { dir: [0.8, 0.6], len: 17.0, amp: 0.12, spd: 3.9, steep: 0.34 },
      { dir: [0.95, 0.3], len: 9.0, amp: 0.07, spd: 2.9, steep: 0.30 },
      { dir: [0.7, 0.72], len: 5.6, amp: 0.045, spd: 2.3, steep: 0.26 },
      { dir: [0.88, 0.48], len: 3.6, amp: 0.028, spd: 1.9, steep: 0.22 },
      { dir: [0.6, 0.8], len: 2.6, amp: 0.016, spd: 1.5, steep: 0.18 }
    ],
    shallowColor: '#4a8f83',
    deepColor: '#123540',
    skyColor: '#a3c8d6',
    foamColor: '#e9f4f2',
    sunColor: '#fff0cc',
    foamThreshold: 0.48,
    reflectivity: 0.45,
    specular: 0.9,
    flowDirection: [0.85, 0.5],
    flowSpeed: 2.2,
    psxSnap: 1,
    psxSnapResolution: [320, 240]
  }
};

/* ------------------------------------------------------------------ */
/* Procedural pixel-art textures                                       */
/* ------------------------------------------------------------------ */

function makeCanvas(THREE, size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  if (draw) draw(ctx, size);
  return c;
}

function canvasTexture(THREE, canvas, opts) {
  opts = opts || {};
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = opts.linear ? THREE.LinearFilter : THREE.NearestFilter;
  tex.minFilter = opts.linear ? THREE.LinearFilter : THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (THREE.SRGBColorSpace && !opts.linear) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Tileable value-noise on an integer lattice with smooth interpolation.
function latticeNoise(size, cells, seed) {
  const rnd = (function (s) {
    let a = s >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  })(seed);
  const grid = new Float32Array(cells * cells);
  for (let i = 0; i < grid.length; i++) grid[i] = rnd();
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fx = x / size * cells, fy = y / size * cells;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const i00 = ((y0 % cells + cells) % cells) * cells + ((x0 % cells + cells) % cells);
      const i10 = ((y0 % cells + cells) % cells) * cells + (((x0 + 1) % cells + cells) % cells);
      const i01 = (((y0 + 1) % cells + cells) % cells) * cells + ((x0 % cells + cells) % cells);
      const i11 = (((y0 + 1) % cells + cells) % cells) * cells + (((x0 + 1) % cells + cells) % cells);
      const a = grid[i00] + (grid[i10] - grid[i00]) * sx;
      const b = grid[i01] + (grid[i11] - grid[i01]) * sx;
      out[y * size + x] = a + (b - a) * sy;
    }
  }
  return out;
}

// Tileable normal map: periodic height field -> finite-difference normals.
function makeNormalTexture(THREE) {
  const size = 128;
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const TAU = Math.PI * 2;
      h[y * size + x] =
        0.42 * Math.sin(TAU * (2 * u + 1 * v)) +
        0.30 * Math.sin(TAU * (3 * u - 2 * v) + 1.3) +
        0.22 * Math.sin(TAU * (5 * u + 3 * v) + 2.7) +
        0.16 * Math.sin(TAU * (1 * u - 4 * v) + 0.6) +
        0.12 * Math.sin(TAU * (7 * u + 6 * v) + 4.1) +
        0.10 * Math.sin(TAU * (11 * u - 8 * v) + 5.2);
    }
  }
  const canvas = makeCanvas(THREE, size);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const strength = 3.4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size, xp = (x + 1) % size;
      const ym = (y - 1 + size) % size, yp = (y + 1) % size;
      const dx = (h[y * size + xp] - h[y * size + xm]) * strength;
      const dy = (h[yp * size + x] - h[ym * size + x]) * strength;
      const nx = -dx, ny = -dy, nz = 1.0;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      const p = (y * size + x) * 4;
      img.data[p] = Math.round((nx / len * 0.5 + 0.5) * 255);
      img.data[p + 1] = Math.round((ny / len * 0.5 + 0.5) * 255);
      img.data[p + 2] = Math.round((nz / len * 0.5 + 0.5) * 255);
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvasTexture(THREE, canvas);
}

// Tileable foam / white-water blobs (value stored in RGB, grayscale).
function makeFoamTexture(THREE) {
  const size = 64;
  const n1 = latticeNoise(size, 6, 911);
  const n2 = latticeNoise(size, 12, 337);
  const canvas = makeCanvas(THREE, size);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    let v = n1[i] * 0.68 + n2[i] * 0.32;
    v = Math.max(0, Math.min(1, (v - 0.42) * 2.6));
    v = Math.round(v * 4) / 4; // chunky pixel-art steps
    const c = Math.round(120 + v * 135);
    const p = i * 4;
    img.data[p] = c; img.data[p + 1] = c; img.data[p + 2] = c; img.data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvasTexture(THREE, canvas);
}

// Tileable caustic web: bright thin diamond lines.
function makeCausticTexture(THREE) {
  const size = 64;
  const canvas = makeCanvas(THREE, size);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const TAU = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const a = Math.sin(TAU * (3 * u + 2 * v));
      const b = Math.sin(TAU * (2 * u - 3 * v) + 1.1);
      const c = Math.sin(TAU * (5 * u + 4 * v) + 2.4);
      let lines = Math.abs(a * b) + Math.abs(b * c) * 0.6;
      let web = 1.0 - Math.min(1, lines * 1.45);
      web = Math.pow(Math.max(0, web), 3.0);
      const g = Math.round(Math.max(0, Math.min(1, web)) * 255);
      const p = (y * size + x) * 4;
      img.data[p] = g; img.data[p + 1] = g; img.data[p + 2] = g; img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvasTexture(THREE, canvas);
}

/* ------------------------------------------------------------------ */
/* Shaders                                                             */
/* ------------------------------------------------------------------ */

const WAVE_COUNT = 6;

const VERTEX_SHADER = /* glsl */`
  precision highp float;
  #include <fog_pars_vertex>

  uniform float uTime;
  uniform float uWaveHeight;
  uniform float uWaveSpeed;
  uniform float uSeaLevel;
  uniform float uStorm;
  uniform vec4 uWaves[${WAVE_COUNT}];     // dirX, dirZ, wavelength, amplitude
  uniform vec2 uWaveMisc[${WAVE_COUNT}];  // phase speed (m/s), steepness
  uniform sampler2D uHeightMap;
  uniform vec4 uWorldRect;                // minX, minZ, maxX, maxZ
  uniform float uHasHeightMap;
  uniform float uHeightMin;
  uniform float uHeightMax;
  uniform float uPSXSnap;
  uniform vec2 uPSXSnapResolution;

  varying vec3 vWorldPos;
  varying float vWaveHeight;
  varying vec3 vNormal;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vec2 p = wp.xz;

    // Wave attenuation map (G channel: 0 = glassy river/shore, 1 = open sea)
    // plus the static seabed depth used for storm shoaling. As the seabed
    // rises near a beach the incoming swells steepen and lift, then break into
    // foam in the fragment shader.
    float att = 1.0;
    float shoal = 0.0;
    if (uHasHeightMap > 0.5) {
      vec2 huv = (p - uWorldRect.xy) / (uWorldRect.zw - uWorldRect.xy);
      vec4 hm = texture2D(uHeightMap, clamp(huv, 0.0, 1.0));
      att = hm.g;
      float terrain = mix(uHeightMin, uHeightMax, hm.r);
      float depth = max(0.0, uSeaLevel - terrain);
      shoal = (1.0 - smoothstep(0.25, 8.0, depth)) * uStorm;
    }

    float t = uTime * uWaveSpeed;
    float y = 0.0;
    vec2 disp = vec2(0.0);
    vec3 n = vec3(0.0, 1.0, 0.0);
    for (int i = 0; i < ${WAVE_COUNT}; i++) {
      vec2 d = normalize(uWaves[i].xy);
      float len = uWaves[i].z;
      float amp = uWaves[i].w * uWaveHeight * att * (1.0 + shoal * 0.85);
      float k = 6.2831853 / len;
      float spd = uWaveMisc[i].x;
      float steep = uWaveMisc[i].y * (1.0 + shoal * 0.80);
      float phase = k * dot(d, p) - k * spd * t + float(i) * 1.7;
      float s = sin(phase);
      float c = cos(phase);
      y += amp * s;
      // Gerstner horizontal displacement + analytic surface normal.
      disp += d * (steep * amp * c);
      n.x -= d.x * k * amp * c;
      n.z -= d.y * k * amp * c;
    }

    vec4 world = vec4(wp.x + disp.x, uSeaLevel + y, wp.z + disp.y, 1.0);
    vWorldPos = world.xyz;
    vWaveHeight = y;
    vNormal = normalize(n);

    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
    if (uPSXSnap > 0.5) {
      vec2 grid = max(uPSXSnapResolution, vec2(16.0));
      vec2 ndc = gl_Position.xy / gl_Position.w;
      ndc = floor(ndc * grid + 0.5) / grid;
      gl_Position.xy = ndc * gl_Position.w;
    }
  }
`;

const FRAGMENT_SHADER = /* glsl */`
  precision highp float;
  #include <fog_pars_fragment>

  uniform float uTime;
  uniform float uSeaLevel;
  uniform float uWaveHeight;
  uniform float uStorm;
  uniform float uSurf;
  uniform vec2 uFlowDirection;
  uniform float uFlowSpeed;
  uniform vec4 uShallowColor;
  uniform vec4 uDeepColor;
  uniform vec4 uSkyColor;
  uniform vec4 uFoamColor;
  uniform vec4 uSunColor;
  uniform vec3 uSunDir;
  uniform float uFoamThreshold;
  uniform float uReflectivity;
  uniform float uSpecular;
  uniform sampler2D uNormalMap;
  uniform sampler2D uFoamMap;
  uniform sampler2D uCausticMap;
  uniform sampler2D uHeightMap;
  uniform vec4 uWorldRect;
  uniform float uHasHeightMap;
  uniform float uHeightMin;
  uniform float uHeightMax;
  uniform float uPSXSnap;
  uniform float uSkirt;

  varying vec3 vWorldPos;
  varying float vWaveHeight;
  varying vec3 vNormal;

  // Ordered 4x4 Bayer threshold (screen-space dithering).
  float psxBayer2(vec2 a) {
    a = floor(a);
    return fract(a.x * 0.5 + a.y * a.y * 0.75);
  }
  float psxBayer4(vec2 a) {
    return psxBayer2(0.5 * a) * 0.25 + psxBayer2(a);
  }

  void main() {
    vec2 huv = (vWorldPos.xz - uWorldRect.xy) / (uWorldRect.zw - uWorldRect.xy);
    // The horizon skirt only fills the sea beyond the detailed sheet; never
    // let it show under the main plane (it used to peek through discarded
    // shoreline pixels as a dark navy strip).
    if (uSkirt > 0.5 && huv.x >= 0.0 && huv.y >= 0.0 && huv.x <= 1.0 && huv.y <= 1.0) discard;
    float depth = 999.0;
    float att = 1.0;
    if (uHasHeightMap > 0.5) {
      // The detailed sheet only covers the mapped world; outside its baked
      // rect there is dry gridded land, never water.
      if (huv.x < 0.0 || huv.y < 0.0 || huv.x > 1.0 || huv.y > 1.0) discard;
      vec4 hm = texture2D(uHeightMap, huv);
      float terrain = mix(uHeightMin, uHeightMax, hm.r);
      if (terrain > uSeaLevel + 0.35) discard;   // dry land: no water sheet
      depth = max(0.0, uSeaLevel + vWaveHeight - terrain);
      att = hm.g;                               // 0 = glassy river, 1 = open sea
    }

    float t = uTime;
    vec2 flow = uFlowDirection * uFlowSpeed;

    // Dual-layer scrolling procedural normal maps (opposing/angled).
    vec2 uvA = vWorldPos.xz * 0.045 + flow * t * 0.06;
    vec2 uvB = vWorldPos.xz * 0.085 + vec2(-flow.y, flow.x) * t * 0.09 + vec2(0.37, 0.11);
    vec3 nA = texture2D(uNormalMap, uvA).rgb * 2.0 - 1.0;
    vec3 nB = texture2D(uNormalMap, uvB).rgb * 2.0 - 1.0;
    vec3 N = normalize(vNormal + vec3(nA.x + nB.x, 0.0, nA.y + nB.y) * 0.55);

    vec3 V = normalize(cameraPosition - vWorldPos);

    // Grazing-angle Fresnel.
    float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0) * uReflectivity;

    // Depth absorption: shallow turquoise -> deep navy.
    float dMix = smoothstep(0.35, 6.0, depth);
    vec3 col = mix(uShallowColor.rgb, uDeepColor.rgb, dMix);

    // Shallow-water caustic web projected onto the seabed seen through water.
    float causMask = (1.0 - smoothstep(0.5, 4.5, depth)) * smoothstep(0.0, 0.4, depth);
    vec2 cuv = vWorldPos.xz * 0.07 + nA.xz * 0.12 + flow * t * 0.035;
    float caus = texture2D(uCausticMap, cuv).r * 0.65 + texture2D(uCausticMap, cuv * 1.7 - vec2(0.2, 0.4)).r * 0.35;
    col += uShallowColor.rgb * caus * causMask * 0.7;

    // Sky reflection at low view angles.
    col = mix(col, uSkyColor.rgb, clamp(fres, 0.0, 0.85));

    // Crisp pixelated sun glints across wave crests.
    vec3 sunV = normalize(uSunDir);
    vec3 H = normalize(sunV + V);
    float ndh = max(dot(N, H), 0.0);
    float tight = pow(ndh, 90.0);
    float wide = pow(ndh, 18.0) * 0.22;
    float glint = max(step(0.42, tight), wide * uSpecular);
    col += uSunColor.rgb * glint * uSpecular;

    // Shoreline foam rings + breaking crest whitecaps.
    vec2 fuvA = vWorldPos.xz * 0.11 + flow * t * 0.05;
    vec2 fuvB = vWorldPos.xz * 0.19 - flow * t * 0.08 + vec2(0.5, 0.25);
    float foamTex = texture2D(uFoamMap, fuvA).r * 0.6 + texture2D(uFoamMap, fuvB).r * 0.4;
    float shoreBand = 1.0 - smoothstep(0.0, 1.15 * uFoamThreshold + 0.45, depth);
    float shore = smoothstep(uFoamThreshold * 0.35, 0.92, shoreBand * (0.55 + foamTex * 0.95));
    float crest = smoothstep(uFoamThreshold + 0.12, uFoamThreshold + 0.44,
      vWaveHeight * 0.85 + foamTex * 0.55 - 0.28);

    // Storm whitecaps: wind-torn streaks over steep crests, plus a broad
    // breaker band that rolls through the shallow shelf and dies on the sand.
    // The calm channel mask keeps the river glassy while the ocean breaks.
    float calmMask = smoothstep(0.02, 0.35, att);
    float crestN = vWaveHeight / max(0.65, uWaveHeight);
    float slopeN = 1.0 - clamp(vNormal.y, 0.0, 1.0);
    float stormCaps = uStorm * calmMask * smoothstep(0.06, 0.55, crestN + foamTex * 0.22 + slopeN * 0.55 - 0.10);
    vec2 streakUv = vWorldPos.xz * vec2(0.035, 0.13) + vec2(flow.x, -flow.y) * t * 0.045;
    float streak = texture2D(uFoamMap, streakUv).r;
    float stormStreak = uStorm * calmMask * smoothstep(0.42, 0.86, streak) * smoothstep(0.02, 0.45, crestN);
    float shallow = 1.0 - smoothstep(0.15, 3.6, depth);
    float surfPhase = sin(depth * 1.9 + uTime * 1.55 + vWorldPos.x * 0.018 + vWorldPos.z * 0.022);
    float surfBand = uSurf * calmMask * smoothstep(0.18, 0.92,
      shallow * (0.62 + 0.38 * surfPhase) + foamTex * 0.26) * smoothstep(0.08, 0.9, depth);
    float foam = max(max(shore, crest * 0.85), max(stormCaps * 0.92, stormStreak * 0.72));
    foam = max(foam, surfBand);
    foam = floor(clamp(foam, 0.0, 1.0) * 4.0 + 0.5) / 4.0;
    col = mix(col, uFoamColor.rgb, clamp(foam, 0.0, 1.0));

    // Mostly opaque water (still slightly translucent at the shoreline) so
    // the old baked map/seabed never reads through the PSX water texture.
    float alpha = mix(0.86, 0.995, smoothstep(0.2, 3.5, depth));
    alpha = max(alpha, foam * 0.985);

    // 15-bit colour quantisation (32 levels/channel) + ordered Bayer dithering.
    col = floor(clamp(col, 0.0, 1.0) * 31.0 + psxBayer4(gl_FragCoord.xy)) / 31.0;

    gl_FragColor = vec4(col, alpha);
    #include <fog_fragment>
  }
`;

/* ------------------------------------------------------------------ */
/* PSXWater class                                                      */
/* ------------------------------------------------------------------ */

export class PSXWater {
  constructor(options = {}) {
    const THREE = options.THREE ||
      (typeof window !== 'undefined' && window.THREE) ||
      (typeof globalThis !== 'undefined' && globalThis.THREE) || null;
    if (!THREE) throw new Error('PSXWater: THREE is required (pass options.THREE or load three.js globally)');
    this.THREE = THREE;
    this.scene = options.scene || null;

    this.width = Math.max(1, Number(options.width) || 2000);
    this.height = Math.max(1, Number(options.height) || 2000);
    this.cx = Number(options.cx) || 0;
    this.cz = Number(options.cz) || 0;
    this.seaLevel = Number(options.seaLevel) || 0;
    this.segmentsX = Math.max(2, Math.round(options.segmentsX || options.segments || 128));
    this.segmentsZ = Math.max(2, Math.round(options.segmentsZ || options.segments || 128));
    this.time = 0;

    // ---- procedural pixel-art textures ----
    this.normalTex = makeNormalTexture(THREE);
    this.foamTex = makeFoamTexture(THREE);
    this.causticTex = makeCausticTexture(THREE);

    // Terrain depth / attenuation map (optional, filled by bakeHeightMap).
    this.heightData = null;
    this.heightTex = this._makeDataTexture(new Uint8Array([0, 255, 0, 255]), 1, 1);
    this.heightSampler = null;
    this.heightBakeOpts = null;

    // ---- uniforms ----
    const U = this.uniforms = {
      uTime: { value: 0 },
      uWaveHeight: { value: 1 },
      uWaveSpeed: { value: 1 },
      uStorm: { value: 0 },
      uSurf: { value: 0 },
      uFlowDirection: { value: new THREE.Vector2(0.5, 0.35) },
      uFlowSpeed: { value: 1 },
      uShallowColor: { value: new THREE.Vector4(0.2, 0.68, 0.6, 1) },
      uDeepColor: { value: new THREE.Vector4(0.04, 0.17, 0.31, 1) },
      uSkyColor: { value: new THREE.Vector4(0.62, 0.79, 0.91, 1) },
      uFoamColor: { value: new THREE.Vector4(0.93, 0.97, 1.0, 1) },
      uSunColor: { value: new THREE.Vector4(1.0, 0.96, 0.85, 1) },
      uSunDir: { value: new THREE.Vector3(0.4, 0.75, 0.5).normalize() },
      uFoamThreshold: { value: 0.55 },
      uReflectivity: { value: 0.55 },
      uSpecular: { value: 1.0 },
      uPSXSnap: { value: 1 },
      uPSXSnapResolution: { value: new THREE.Vector2(320, 240) },
      // Populated by WebGLRenderer when scene.fog is active.
      fogColor: { value: new THREE.Color(0xbfd7e6) },
      fogDensity: { value: 0.00125 },
      fogNear: { value: 1 },
      fogFar: { value: 2000 },
      uSeaLevel: { value: this.seaLevel },
      uNormalMap: { value: this.normalTex },
      uFoamMap: { value: this.foamTex },
      uCausticMap: { value: this.causticTex },
      uHeightMap: { value: this.heightTex },
      uWorldRect: { value: new THREE.Vector4(this.cx - this.width / 2, this.cz - this.height / 2, this.cx + this.width / 2, this.cz + this.height / 2) },
      uHasHeightMap: { value: 0 },
      uSkirt: { value: 0 },
      uHeightMin: { value: -6 },
      uHeightMax: { value: 30 },
      uWaves: { value: [] },
      uWaveMisc: { value: [] }
    };
    if (options.sunDirection) this.setSunDirection(options.sunDirection);

    // ---- storm state ----
    this.stormIntensity = 0;
    this.stormWindX = 0.82;
    this.stormWindZ = 0.57;
    this.baseWaves = null;
    this.baseWaveHeight = 1;
    this.baseWaveSpeed = 1;
    this.baseFlowSpeed = 1;
    this.baseFoamThreshold = 0.55;
    this.baseColors = null;

    // ---- waves / preset ----
    this.waves = DEFAULT_WAVES.map((w) => ({ dir: w.dir.slice(), len: w.len, amp: w.amp, spd: w.spd, steep: w.steep }));
    this._writeWaveUniforms();

    // ---- material + mesh ----
    this.vertexShader = VERTEX_SHADER;
    this.fragmentShader = FRAGMENT_SHADER;
    this.material = new THREE.ShaderMaterial({
      uniforms: U,
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true
    });
    const geo = new THREE.PlaneGeometry(this.width, this.height, this.segmentsX, this.segmentsZ);
    geo.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.position.set(this.cx, this.seaLevel, this.cz);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.name = 'PSXWater';
    // Split the full-world water sheet into frustum-cullable spatial chunks so
    // only the visible portion of the 180x264 grid is drawn. Vertices, UVs,
    // shader and material are unchanged; seams use the exact same grid points.
    if (this.segmentsX * this.segmentsZ > 24 * 24 * 2) {
      const chunks = this._splitWaterChunks(this.mesh, geo, 24);
      if (chunks) {
        this.mesh.frustumCulled = true;
        this.waterChunks = chunks;
      }
    }

    // ---- horizon skirt (unlit deep water far beyond the detailed sheet) ----
    this.skirt = null;
    const skirtSize = Number(options.skirtSize) || 0;
    if (skirtSize > 0) {
      const skirtMat = this.material.clone();
      skirtMat.uniforms = Object.assign({}, U, {
        uWaveHeight: { value: 0 },
        uHasHeightMap: { value: 0 },
        uPSXSnap: { value: 0 },
        uSkirt: { value: 1 }
      });
      const sgeo = new THREE.PlaneGeometry(skirtSize, skirtSize, 1, 1);
      sgeo.rotateX(-Math.PI / 2);
      this.skirt = new THREE.Mesh(sgeo, skirtMat);
      this.skirt.position.set(this.cx, this.seaLevel - 0.05, this.cz);
      this.skirt.frustumCulled = false;
      this.skirt.renderOrder = 0;
      this.skirt.name = 'PSXWaterSkirt';
    }

    // ---- preset ----
    this.presetName = null;
    this.setPreset(options.preset || 'OPEN_OCEAN', options.presetOverrides || null);
    // Individual overrides after the preset.
    const direct = ['waveHeight', 'waveSpeed', 'flowSpeed', 'foamThreshold', 'reflectivity', 'specular', 'psxSnap'];
    direct.forEach((k) => { if (options[k] != null) this.setUniform('u' + k[0].toUpperCase() + k.slice(1), options[k]); });
    if (options.flowDirection) this.setFlowDirection(options.flowDirection[0], options.flowDirection[1]);
    if (options.psxSnapResolution) U.uPSXSnapResolution.value.set(options.psxSnapResolution[0], options.psxSnapResolution[1]);
    ['shallowColor', 'deepColor', 'skyColor', 'foamColor', 'sunColor'].forEach((k) => {
      if (options[k] != null) this._setColor('u' + k[0].toUpperCase() + k.slice(1), options[k]);
    });
    if (options.heightMap) this.bakeHeightMap(options.heightMap.sampler, options.heightMap);
    // Remember the calm-weather baseline for storm morphing.
    this._captureBase();

    if (this.scene) {
      this.scene.add(this.mesh);
      if (this.skirt) this.scene.add(this.skirt);
    }
  }

  _makeDataTexture(data, nx, ny) {
    const THREE = this.THREE;
    const tex = new THREE.DataTexture(data, nx, ny, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  _setColor(uniform, value) {
    // Colours are authored in display (sRGB) space and the shader works in
    // that same space (PSX palette + 15-bit dithering), so hex strings and
    // component arrays are written straight through; THREE.Color instances
    // are converted back to sRGB components.
    const THREE = this.THREE;
    const dst = this.uniforms[uniform].value;
    if (typeof value === 'string') {
      const hex = parseInt(value.replace('#', ''), 16);
      dst.set(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255, 1);
    } else if (typeof value === 'number') {
      dst.set(((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1);
    } else if (Array.isArray(value)) {
      dst.set(value[0], value[1], value[2], 1);
    } else if (value && value.isColor) {
      const t = { r: 0, g: 0, b: 0 };
      if (value.getRGB) value.getRGB(t, THREE.SRGBColorSpace);
      else { t.r = value.r; t.g = value.g; t.b = value.b; }
      dst.set(t.r, t.g, t.b, 1);
    }
  }

  setSunDirection(dir) {
    const THREE = this.THREE;
    if (dir && dir.isVector3) this.uniforms.uSunDir.value.copy(dir).normalize();
    else if (Array.isArray(dir)) this.uniforms.uSunDir.value.set(dir[0], dir[1], dir[2]).normalize();
    else if (dir && dir.position) this.uniforms.uSunDir.value.copy(dir.position).normalize();
  }

  _writeWaveUniforms() {
    const THREE = this.THREE;
    const U = this.uniforms;
    let wv = U.uWaves.value, misc = U.uWaveMisc.value;
    if (!wv || !wv.length) wv = U.uWaves.value = [];
    if (!misc || !misc.length) misc = U.uWaveMisc.value = [];
    for (let i = 0; i < WAVE_COUNT; i++) {
      const w = this.waves[i] || DEFAULT_WAVES[i];
      const l = Math.hypot(w.dir[0], w.dir[1]) || 1;
      if (!wv[i]) wv[i] = new THREE.Vector4();
      if (!misc[i]) misc[i] = new THREE.Vector2();
      wv[i].set(w.dir[0] / l, w.dir[1] / l, Math.max(0.5, w.len), Math.max(0, w.amp));
      misc[i].set(Math.max(0, w.spd), Math.max(0, w.steep));
    }
    wv.length = WAVE_COUNT;
    misc.length = WAVE_COUNT;
  }

  /** Snapshot the calm-weather wave/colour baseline used by applyStorm(). */
  _captureBase() {
    const U = this.uniforms;
    this.baseWaves = (this.waves || DEFAULT_WAVES).map((w) => ({
      dir: w.dir.slice(), len: w.len, amp: w.amp, spd: w.spd, steep: w.steep
    }));
    this.baseWaveHeight = U.uWaveHeight.value;
    this.baseWaveSpeed = U.uWaveSpeed.value;
    this.baseFlowSpeed = U.uFlowSpeed.value;
    this.baseFlowX = U.uFlowDirection.value.x;
    this.baseFlowZ = U.uFlowDirection.value.y;
    this.baseFoamThreshold = U.uFoamThreshold.value;
    this.baseColors = {};
    ['uShallowColor', 'uDeepColor', 'uSkyColor', 'uFoamColor', 'uSunColor'].forEach((name) => {
      this.baseColors[name] = U[name].value.toArray().slice(0, 3);
    });
  }

  /** Blend one calm wave layer toward the storm-wind sea state. */
  _blendWave(i, s, windX, windZ, out) {
    const base = (this.baseWaves && this.baseWaves[i]) || this.waves[i] || DEFAULT_WAVES[i];
    let bx = base.dir[0], bz = base.dir[1];
    const bl = Math.hypot(bx, bz) || 1;
    bx /= bl; bz /= bl;
    const mix = s * (i < 3 ? 0.78 : 0.55);
    let dx = bx * (1 - mix) + windX * mix;
    let dz = bz * (1 - mix) + windZ * mix;
    const dl = Math.hypot(dx, dz) || 1;
    out.dirX = dx / dl;
    out.dirZ = dz / dl;
    out.len = Math.max(1.2, base.len * (1 + s * (STORM_WAVE_LEN[i] - 1)));
    out.amp = Math.max(0, base.amp * (1 + s * STORM_WAVE_AMP[i]));
    out.spd = Math.max(0, base.spd * (1 + s * STORM_WAVE_SPD[i]));
    out.steep = Math.min(0.82, base.steep * (1 + s * STORM_WAVE_STEEP[i]));
    return out;
  }

  _waveHeightForStorm(s) {
    const base = this.baseWaveHeight != null ? this.baseWaveHeight : this.uniforms.uWaveHeight.value;
    return base + (STORM_WAVE_HEIGHT - base) * smooth01(s);
  }

  _stormColor(uniform, k) {
    const base = this.baseColors && this.baseColors[uniform];
    if (!base) return;
    const target = STORM_COLORS[uniform];
    const dst = this.uniforms[uniform].value;
    dst.set(
      base[0] + (target[0] - base[0]) * k,
      base[1] + (target[1] - base[1]) * k,
      base[2] + (target[2] - base[2]) * k,
      1
    );
  }

  /**
   * Drive the whole water sheet from a 0..1 storm intensity and a wind
   * direction. The shader uniforms and the CPU getWave*() queries read the
   * same wave table, height scale and shoaling profile.
   */
  applyStorm(stormIntensity, windDirection, options) {
    const U = this.uniforms;
    const s = clamp01(stormIntensity);
    options = options || {};
    let wx = windDirection ? Number(windDirection[0]) : this.stormWindX;
    let wz = windDirection ? Number(windDirection[1]) : this.stormWindZ;
    if (!isFinite(wx) || !isFinite(wz) || (wx === 0 && wz === 0)) { wx = 0.82; wz = 0.57; }
    const wl = Math.hypot(wx, wz) || 1;
    wx /= wl; wz /= wl;
    this.stormIntensity = s;
    this.stormWindX = wx;
    this.stormWindZ = wz;
    if (!this.baseWaves) this._captureBase();
    if (!this.waves) this.waves = [];
    const tmp = { dirX: 0, dirZ: 0, len: 0, amp: 0, spd: 0, steep: 0 };
    for (let i = 0; i < WAVE_COUNT; i++) {
      this._blendWave(i, s, wx, wz, tmp);
      const w = this.waves[i] || (this.waves[i] = { dir: [1, 0], len: 1, amp: 0, spd: 1, steep: 0 });
      w.dir[0] = tmp.dirX; w.dir[1] = tmp.dirZ;
      w.len = tmp.len; w.amp = tmp.amp; w.spd = tmp.spd; w.steep = tmp.steep;
    }
    this._writeWaveUniforms();
    const eased = smooth01(s);
    U.uWaveHeight.value = this._waveHeightForStorm(s);
    U.uWaveSpeed.value = (this.baseWaveSpeed || 1) * (1 + s * 0.15);
    U.uFlowSpeed.value = (this.baseFlowSpeed || 1) * (1 + s * 1.2);
    const bx = this.baseFlowX == null ? wx : this.baseFlowX;
    const bz = this.baseFlowZ == null ? wz : this.baseFlowZ;
    const fm = smooth01(s * 1.3);
    U.uFlowDirection.value.set(bx + (wx - bx) * fm, bz + (wz - bz) * fm);
    U.uFoamThreshold.value = (this.baseFoamThreshold == null ? 0.55 : this.baseFoamThreshold) * (1 - eased) + 0.18 * eased;
    U.uStorm.value = s;
    U.uSurf.value = smooth01((s - 0.18) / 0.82);
    const colorMix = smooth01((s - 0.08) / 0.92) * 0.88;
    this._stormColor('uShallowColor', colorMix);
    this._stormColor('uDeepColor', colorMix);
    this._stormColor('uSkyColor', colorMix);
    this._stormColor('uFoamColor', colorMix * 0.75);
    this._stormColor('uSunColor', colorMix);
    return this;
  }

  /** Switch to a named preset ('OPEN_OCEAN' | 'CALM_HARBOR' | 'RIVER_CURRENT'). */
  setPreset(name, overrides) {
    const p = WATER_PRESETS[name];
    if (!p) throw new Error('PSXWater: unknown preset "' + name + '"');
    const src = overrides ? Object.assign({}, p, overrides) : p;
    this.waves = (src.waves || DEFAULT_WAVES).map((w) => ({ dir: w.dir.slice(), len: w.len, amp: w.amp, spd: w.spd, steep: w.steep }));
    this._writeWaveUniforms();
    const U = this.uniforms;
    U.uWaveHeight.value = src.waveHeight;
    U.uWaveSpeed.value = src.waveSpeed;
    U.uFlowDirection.value.set(src.flowDirection[0], src.flowDirection[1]);
    U.uFlowSpeed.value = src.flowSpeed;
    U.uFoamThreshold.value = src.foamThreshold;
    U.uReflectivity.value = src.reflectivity;
    U.uSpecular.value = src.specular;
    U.uPSXSnap.value = src.psxSnap;
    U.uPSXSnapResolution.value.set(src.psxSnapResolution[0], src.psxSnapResolution[1]);
    this._setColor('uShallowColor', src.shallowColor);
    this._setColor('uDeepColor', src.deepColor);
    this._setColor('uSkyColor', src.skyColor);
    this._setColor('uFoamColor', src.foamColor);
    this._setColor('uSunColor', src.sunColor);
    this.presetName = name;
    this._captureBase();
    if (this.stormIntensity > 0.001) this.applyStorm(this.stormIntensity, [this.stormWindX, this.stormWindZ]);
    return this;
  }

  /** Apply a partial preset object on top of the current state. */
  applyPreset(partial) {
    const merged = {
      waves: partial.waves || this.waves,
      waveHeight: partial.waveHeight != null ? partial.waveHeight : this.uniforms.uWaveHeight.value,
      waveSpeed: partial.waveSpeed != null ? partial.waveSpeed : this.uniforms.uWaveSpeed.value,
      flowDirection: partial.flowDirection || [this.uniforms.uFlowDirection.value.x, this.uniforms.uFlowDirection.value.y],
      flowSpeed: partial.flowSpeed != null ? partial.flowSpeed : this.uniforms.uFlowSpeed.value,
      foamThreshold: partial.foamThreshold != null ? partial.foamThreshold : this.uniforms.uFoamThreshold.value,
      reflectivity: partial.reflectivity != null ? partial.reflectivity : this.uniforms.uReflectivity.value,
      specular: partial.specular != null ? partial.specular : this.uniforms.uSpecular.value,
      psxSnap: partial.psxSnap != null ? partial.psxSnap : this.uniforms.uPSXSnap.value,
      psxSnapResolution: partial.psxSnapResolution || [this.uniforms.uPSXSnapResolution.value.x, this.uniforms.uPSXSnapResolution.value.y],
      shallowColor: partial.shallowColor || this.uniforms.uShallowColor.value.toArray().slice(0, 3),
      deepColor: partial.deepColor || this.uniforms.uDeepColor.value.toArray().slice(0, 3),
      skyColor: partial.skyColor || this.uniforms.uSkyColor.value.toArray().slice(0, 3),
      foamColor: partial.foamColor || this.uniforms.uFoamColor.value.toArray().slice(0, 3),
      sunColor: partial.sunColor || this.uniforms.uSunColor.value.toArray().slice(0, 3)
    };
    const keep = this.presetName;
    this.setPreset(this.presetName || 'OPEN_OCEAN', merged);
    this.presetName = partial.name || keep;
    return this;
  }

  /** Set any uniform by name (accepts plain numbers/arrays/colors). */
  setUniform(name, value) {
    const U = this.uniforms;
    if (!U[name]) return false;
    const u = U[name];
    if (typeof value === 'number') {
      if (u.value && u.value.isVector2) u.value.set(value, value);
      else if (u.value && u.value.isVector4) u.value.set(value, value, value, 1);
      else u.value = value;
    } else if (Array.isArray(value)) {
      if (u.value && u.value.isVector2) u.value.set(value[0], value[1]);
      else if (u.value && u.value.isVector3) u.value.set(value[0], value[1], value[2]);
      else if (u.value && u.value.isVector4) u.value.set(value[0], value[1], value[2], value[3] == null ? 1 : value[3]);
      else if (name === 'uShallowColor' || name === 'uDeepColor' || name === 'uSkyColor' || name === 'uFoamColor' || name === 'uSunColor') this._setColor(name, value);
      else u.value = value;
    } else if (name === 'uShallowColor' || name === 'uDeepColor' || name === 'uSkyColor' || name === 'uFoamColor' || name === 'uSunColor') {
      this._setColor(name, value);
    } else {
      u.value = value;
    }
    return true;
  }

  setFlowDirection(x, z) {
    this.uniforms.uFlowDirection.value.set(x, z);
    return this;
  }

  /** Advance the simulation; sets uTime from the accumulated clock. */
  update(deltaTime) {
    const dt = Math.min(0.25, Math.max(0, Number(deltaTime) || 0));
    this.time += dt;
    this.uniforms.uTime.value = this.time;
    return this;
  }

  /** Sync to an external clock (e.g. the host game's elapsed time). */
  setTime(t) {
    this.time = Number(t) || 0;
    this.uniforms.uTime.value = this.time;
    return this;
  }

  /* ---------------- height-map baking (depth + wave attenuation) -------- */

  /**
   * Bake a terrain height / wave-attenuation map from a sampler.
   * sampler(x, z) -> { height, calm } | number(height)
   * opts: { rect:{minX,minZ,maxX,maxZ}, res } (res = texels across X)
   */
  bakeHeightMap(sampler, opts = {}) {
    if (typeof sampler !== 'function') return this;
    this.heightSampler = sampler;
    this.heightBakeOpts = opts;
    const rect = Object.assign({
      minX: this.cx - this.width / 2, minZ: this.cz - this.height / 2,
      maxX: this.cx + this.width / 2, maxZ: this.cz + this.height / 2
    }, opts.rect || {});
    const res = Math.max(8, Math.round(opts.res || 256));
    const spanX = Math.max(1, rect.maxX - rect.minX);
    const spanZ = Math.max(1, rect.maxZ - rect.minZ);
    const nx = res;
    const ny = Math.max(8, Math.round(res * (spanZ / spanX)));
    const heights = new Float32Array(nx * ny);
    const calm = new Float32Array(nx * ny);
    let minH = Infinity, maxH = -Infinity;
    for (let j = 0; j < ny; j++) {
      const z = rect.minZ + (j + 0.5) / ny * spanZ;
      for (let i = 0; i < nx; i++) {
        const x = rect.minX + (i + 0.5) / nx * spanX;
        let h = 0, c = 1;
        const r = sampler(x, z);
        if (r && typeof r === 'object') {
          h = Number(r.height) || 0;
          c = r.calm == null ? 1 : Number(r.calm);
        } else {
          h = Number(r) || 0;
        }
        if (!isFinite(h)) h = 0;
        if (!isFinite(c)) c = 1;
        const idx = j * nx + i;
        heights[idx] = h;
        calm[idx] = Math.max(0, Math.min(1, c));
        if (h < minH) minH = h;
        if (h > maxH) maxH = h;
      }
    }
    if (!isFinite(minH)) { minH = -6; maxH = 30; }
    if (opts.minHeight != null) minH = Number(opts.minHeight);
    if (opts.maxHeight != null) maxH = Number(opts.maxHeight);
    if (maxH - minH < 0.01) maxH = minH + 0.01;
    const data = new Uint8Array(nx * ny * 4);
    const inv = 255 / (maxH - minH);
    for (let k = 0; k < nx * ny; k++) {
      data[k * 4] = Math.max(0, Math.min(255, Math.round((heights[k] - minH) * inv)));
      data[k * 4 + 1] = Math.round(calm[k] * 255);
      data[k * 4 + 2] = 0;
      data[k * 4 + 3] = 255;
    }
    if (this.heightTex) this.heightTex.dispose();
    this.heightTex = this._makeDataTexture(data, nx, ny);
    const U = this.uniforms;
    U.uHeightMap.value = this.heightTex;
    U.uWorldRect.value.set(rect.minX, rect.minZ, rect.maxX, rect.maxZ);
    U.uHasHeightMap.value = 1;
    U.uHeightMin.value = minH;
    U.uHeightMax.value = maxH;
    // Mirror the shaders (copy so shader clones keep their own uniforms).
    if (this.skirt && this.skirt.material.uniforms) this.skirt.material.uniforms.uHeightMap.value = this.heightTex;
    this.heightData = { rect: rect, nx: nx, ny: ny, heights: heights, calm: calm, minH: minH, maxH: maxH };
    return this;
  }

  /** Re-run the last bakeHeightMap (e.g. after terrain edits). */
  refreshHeightMap() {
    if (this.heightSampler) this.bakeHeightMap(this.heightSampler, this.heightBakeOpts || {});
    return this;
  }

  /** Bilinear sample of the baked height map; returns null outside it. */
  _sampleField(x, z) {
    const d = this.heightData;
    if (!d) return null;
    const r = d.rect;
    if (x < r.minX || x > r.maxX || z < r.minZ || z > r.maxZ) return null;
    const gx = (x - r.minX) / (r.maxX - r.minX) * d.nx - 0.5;
    const gz = (z - r.minZ) / (r.maxZ - r.minZ) * d.ny - 0.5;
    const ix = Math.max(0, Math.min(d.nx - 1, Math.floor(gx)));
    const iz = Math.max(0, Math.min(d.ny - 1, Math.floor(gz)));
    const fx = Math.max(0, Math.min(1, gx - ix));
    const fz = Math.max(0, Math.min(1, gz - iz));
    const ix1 = Math.min(d.nx - 1, ix + 1), iz1 = Math.min(d.ny - 1, iz + 1);
    const h00 = d.heights[iz * d.nx + ix], h10 = d.heights[iz * d.nx + ix1];
    const h01 = d.heights[iz1 * d.nx + ix], h11 = d.heights[iz1 * d.nx + ix1];
    const c00 = d.calm[iz * d.nx + ix], c10 = d.calm[iz * d.nx + ix1];
    const c01 = d.calm[iz1 * d.nx + ix], c11 = d.calm[iz1 * d.nx + ix1];
    const h = (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;
    const c = (c00 * (1 - fx) + c10 * fx) * (1 - fz) + (c01 * (1 - fx) + c11 * fx) * fz;
    return { height: h, calm: c };
  }

  /** CPU wave displacement (relative to sea level) at (x, z) and time t.
   *  Optionally evaluate an arbitrary storm intensity/wind direction using
   *  the exact same blend the shader uniforms receive. */
  getWaveOffsetAt(x, z, time, stormIntensity, windX, windZ) {
    const s = stormIntensity == null ? this.stormIntensity || 0 : clamp01(stormIntensity);
    let wx = windX, wz = windZ;
    if (wx == null || wz == null) { wx = this.stormWindX; wz = this.stormWindZ; }
    const wl = Math.hypot(wx, wz) || 1;
    wx /= wl; wz /= wl;
    const waveSpeed = (this.baseWaveSpeed || this.uniforms.uWaveSpeed.value) * (1 + s * 0.15);
    const t = (time == null ? this.time : Number(time) || 0) * waveSpeed;
    const f = this._sampleField(x, z);
    const att = f ? f.calm : 1;
    let shoal = 0;
    if (f) {
      const depth = Math.max(0, this.seaLevel - f.height);
      shoal = (1 - smoothstep(0.25, 8.0, depth)) * s;
    }
    const heightScale = this._waveHeightForStorm(s) * att;
    const tmp = WAVE_TMP;
    let y = 0;
    for (let i = 0; i < WAVE_COUNT; i++) {
      this._blendWave(i, s, wx, wz, tmp);
      const k = 6.2831853 / tmp.len;
      const phase = k * (tmp.dirX * x + tmp.dirZ * z) - k * tmp.spd * t + i * 1.7;
      y += tmp.amp * heightScale * (1 + shoal * 0.85) * Math.sin(phase);
    }
    return y;
  }

  /**
   * World-space water surface height at (x, z) and time t, matching the
   * vertex shader (including the baked calm/attenuation map and storm
   * shoaling when present).
   */
  getWaterHeightAt(x, z, time, stormIntensity, windX, windZ) {
    return this.seaLevel + this.getWaveOffsetAt(x, z, time, stormIntensity, windX, windZ);
  }

  /** Alias matching the public storm-system vocabulary. */
  getWaveHeightAt(x, z, time, stormIntensity, windX, windZ) {
    return this.getWaterHeightAt(x, z, time, stormIntensity, windX, windZ);
  }

  /** Surface normal from finite differences of the same height function. */
  getWaveNormalAt(x, z, time, stormIntensity, out) {
    const e = 0.75;
    const hL = this.getWaveOffsetAt(x - e, z, time, stormIntensity);
    const hR = this.getWaveOffsetAt(x + e, z, time, stormIntensity);
    const hD = this.getWaveOffsetAt(x, z - e, time, stormIntensity);
    const hU = this.getWaveOffsetAt(x, z + e, time, stormIntensity);
    const nx = -(hR - hL) / (2 * e);
    const nz = -(hU - hD) / (2 * e);
    const len = Math.sqrt(nx * nx + 1 + nz * nz) || 1;
    if (out && out.set) { out.set(nx / len, 1 / len, nz / len); return out; }
    return { x: nx / len, y: 1 / len, z: nz / len };
  }

  _splitWaterChunks(rootMesh, fullGeo, tileCells) {
    const pos = fullGeo.attributes.position;
    const nor = fullGeo.attributes.normal;
    const uv = fullGeo.attributes.uv;
    if (!pos || !fullGeo.index) return null;
    const idx = fullGeo.index.array;
    const triCount = idx.length / 3;
    const tileW = (this.width / this.segmentsX) * tileCells;
    const tileH = (this.height / this.segmentsZ) * tileCells;
    const buckets = new Map();
    for (let t = 0; t < triCount; t++) {
      const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
      const wx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
      const wz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
      const tx = Math.floor((wx + this.width * 0.5) / tileW);
      const tz = Math.floor((wz + this.height * 0.5) / tileH);
      const key = tx + '|' + tz;
      let bucket = buckets.get(key);
      if (!bucket) { bucket = []; buckets.set(key, bucket); }
      bucket.push(a, b, c);
    }
    if (buckets.size <= 1) return null;
    const chunks = [];
    let first = true;
    const self = this;
    buckets.forEach(function (tris) {
      const remap = new Map();
      const order = [];
      for (let i = 0; i < tris.length; i++) {
        const oi = tris[i];
        if (!remap.has(oi)) { remap.set(oi, order.length); order.push(oi); }
      }
      const vc = order.length;
      const cp = new Float32Array(vc * 3);
      const cn = nor ? new Float32Array(vc * 3) : null;
      const cu = uv ? new Float32Array(vc * 2) : null;
      for (let i = 0; i < vc; i++) {
        const oi = order[i];
        cp[i * 3] = pos.getX(oi); cp[i * 3 + 1] = pos.getY(oi); cp[i * 3 + 2] = pos.getZ(oi);
        if (cn) { cn[i * 3] = nor.getX(oi); cn[i * 3 + 1] = nor.getY(oi); cn[i * 3 + 2] = nor.getZ(oi); }
        if (cu) { cu[i * 2] = uv.getX(oi); cu[i * 2 + 1] = uv.getY(oi); }
      }
      const IndexArr = vc > 65535 ? Uint32Array : Uint16Array;
      const ci = new IndexArr(tris.length);
      for (let i = 0; i < tris.length; i++) ci[i] = remap.get(tris[i]);
      const cg = new THREE.BufferGeometry();
      cg.setAttribute('position', new THREE.BufferAttribute(cp, 3));
      if (cn) cg.setAttribute('normal', new THREE.BufferAttribute(cn, 3));
      if (cu) cg.setAttribute('uv', new THREE.BufferAttribute(cu, 2));
      cg.setIndex(new THREE.BufferAttribute(ci, 1));
      cg.computeBoundingBox();
      cg.computeBoundingSphere();
      if (first) {
        rootMesh.geometry = cg;
        first = false;
        chunks.push(rootMesh);
        return;
      }
      const m = new THREE.Mesh(cg, self.material);
      m.position.set(0, 0, 0);
      m.frustumCulled = true;
      m.renderOrder = 1;
      m.name = 'PSXWaterChunk';
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      rootMesh.add(m);
      chunks.push(m);
    });
    if (fullGeo !== rootMesh.geometry) fullGeo.dispose();
    return chunks;
  }

  dispose() {
    if (this.mesh) {
      if (this.waterChunks) {
        for (let i = 0; i < this.waterChunks.length; i++) {
          const c = this.waterChunks[i];
          if (c !== this.mesh && c.geometry) c.geometry.dispose();
        }
        this.waterChunks = null;
      }
      if (this.mesh.parent) this.mesh.parent.remove(this.mesh);
      if (this.mesh.geometry) this.mesh.geometry.dispose();
    }
    if (this.skirt) {
      if (this.skirt.parent) this.skirt.parent.remove(this.skirt);
      if (this.skirt.geometry) this.skirt.geometry.dispose();
      if (this.skirt.material) this.skirt.material.dispose();
    }
    if (this.material) this.material.dispose();
    ['normalTex', 'foamTex', 'causticTex', 'heightTex'].forEach((k) => { if (this[k]) this[k].dispose(); });
    this.heightData = null;
  }
}

export default PSXWater;
