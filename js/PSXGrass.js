/* PSXGrass.js — procedural low-poly PSX / PS2-style grass & coastal foliage
 * system (ES6 module).
 *
 * Three biome species, each an instanced low-poly tuft (crossed tapered quads,
 * 4–8 triangles) with a procedural pixel-art alpha-cutout texture, vertex
 * colours (root AO -> sun-bleached tips), per-instance colour patchiness,
 * GPU wind, entity trampling/bending, optional PSX vertex jitter and
 * chunked instancing with smooth distance fade:
 *
 *   MEADOW        inland meadows, clearings and roadside shoulders
 *   DUNE_SEA_OATS coastal dunes / beachfront ridges (arching blades + plumes)
 *   MARSH_REEDS   tidal marsh reeds / cordgrass on wet banks and shallows
 *
 * Public API
 *   const grass = new PSXGrassSystem({
 *     THREE, scene,
 *     bounds: { minX, maxX, minZ, maxZ },
 *     waterLevel: 0,
 *     getHeightAt(x, z),
 *     isBlocked(x, z),           // optional: roads/trails/buildings/water
 *     isSandy(x, z, h),          // optional: coastal dune/oats eligibility
 *     isMarsh(x, z, h),          // optional: river/pond/backwater marsh mask
 *     // tunables: attempts, maxTufts, chunkSize, maxRenderDistance, seed,
 *     // windStrength, windDirection, psxJitter, densityScale, marshRange,
 *     // coastalRange, maxSlope, marshMaxHeight
 *   });
 *   grass.init();
 *   grass.update(deltaTime, camera, entities);   // entities: [{x,z,vx,vz,radius,speed}]
 *   grass.setWind(strength, [dx, dz]);
 *   grass.dispose();
 *
 * Minimal usage snippet (heightmap terrain + moving vehicle/player):
 * ---------------------------------------------------------------------
 *   import * as THREE from 'three';
 *   import PSXGrassSystem from './PSXGrass.js';
 *
 *   const scene = new THREE.Scene();
 *   const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 2000);
 *   const heightAt = (x, z) => Math.sin(x * 0.05) * 1.5 + Math.cos(z * 0.04) * 1.2;
 *
 *   const grass = new PSXGrassSystem({
 *     THREE, scene,
 *     bounds: { minX: -120, maxX: 120, minZ: -120, maxZ: 120 },
 *     waterLevel: 0,
 *     getHeightAt: heightAt,
 *     isBlocked: (x, z) => Math.abs(x) < 3 && Math.abs(z) < 40, // a road strip
 *     isSandy: (x, z, h) => h > 0.8 && h < 2.0 && z > 30,
 *     attempts: 14000, maxTufts: 6000
 *   });
 *   grass.init();
 *
 *   const cars = [{ x: 0, z: 0, vx: 4, vz: 0, speed: 4, radius: 1.5 }];
 *   const clock = new THREE.Clock();
 *   (function frame() {
 *     const dt = Math.min(0.1, clock.getDelta());
 *     cars[0].x += cars[0].vx * dt;                     // move the vehicle
 *     grass.setWind(0.6 + Math.sin(performance.now() * 0.0004) * 0.25, [0.8, 0.6]);
 *     grass.update(dt, camera, cars);
 *     renderer.render(scene, camera);
 *     requestAnimationFrame(frame);
 *   })();
 * ---------------------------------------------------------------------
 */

const SPECIES = ['meadow', 'dune', 'marsh'];
// Internal render variants: wildflower meadow keeps the blossom texture for
// the retained 40% wildflower density while plain meadow keeps grass cover.
const ALL_SPECIES = ['meadow', 'wildflower', 'dune', 'marsh'];

// Deterministic 2D hash for per-chunk wildflower selection and dune-grass
// thinning without disturbing the main placement RNG stream.
function hash01(x, z, salt) {
  let h = Math.imul((x | 0) ^ 0x9e3779b9, 374761393) ^
          Math.imul((z | 0) + 0x85ebca6b, 668265263) ^
          Math.imul(((salt | 0) + 1) | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth 2D value noise (deterministic, for moisture / patch colours).
function makeNoise2(seed) {
  const rnd = mulberry(seed || 1337);
  const size = 64;
  const grid = new Float32Array(size * size);
  for (let i = 0; i < grid.length; i++) grid[i] = rnd();
  return function (x, z) {
    const x0 = Math.floor(x), z0 = Math.floor(z);
    const fx = x - x0, fz = z - z0;
    const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
    const i00 = ((z0 % size + size) % size) * size + ((x0 % size + size) % size);
    const i10 = ((z0 % size + size) % size) * size + (((x0 + 1) % size + size) % size);
    const i01 = (((z0 + 1) % size + size) % size) * size + ((x0 % size + size) % size);
    const i11 = (((z0 + 1) % size + size) % size) * size + (((x0 + 1) % size + size) % size);
    const a = grid[i00] + (grid[i10] - grid[i00]) * sx;
    const b = grid[i01] + (grid[i11] - grid[i01]) * sx;
    return a + (b - a) * sz;
  };
}

/* ------------------------------------------------------------------ */
/* Procedural pixel-art species textures (64×64, nearest-neighbour)    */
/* ------------------------------------------------------------------ */

function makePixelTex(THREE, size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.clearRect(0, 0, size, size);
  draw(g, size);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function px(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
}

function makeSpeciesTextures(THREE) {
  const S = 64;
  // --- MEADOW: dense medium blades + clover (plain) / wildflower variant ---
  function drawMeadow(g, n, withFlowers) {
    const rnd = mulberry(4211);
    const greens = ['#5c9437', '#6ca642', '#7db84c', '#8fc957', '#a2d765', '#b6e275'];
    const dry = ['#e0d27e', '#efe18f'];
    // Back row: thick sunlit blades fanning out from the clump base.
    for (let b = 0; b < 18; b++) {
      const bx = 5 + rnd() * (n - 10);
      const h = 28 + rnd() * 34;
      const lean = (rnd() - 0.5) * 24;
      const wBase = rnd() < 0.45 ? 4 : 3;
      for (let t = 0; t < h; t += 2) {
        const y = n - 2 - t;
        const f = t / h;
        const x = bx + lean * f * f;
        let col;
        if (f > 0.82) col = rnd() < 0.55 ? dry[Math.floor(rnd() * dry.length)] : greens[5];
        else col = greens[Math.min(greens.length - 1, Math.floor(f * 4.6 + rnd() * 1.4))];
        const w = f > 0.78 ? (rnd() < 0.5 ? 2 : 1) : (f > 0.4 ? Math.max(2, wBase - 1) : wBase);
        px(g, x, y, w, 2, col);
      }
    }
    // Dense lower clump: short fat blades fill the root zone.
    for (let b = 0; b < 14; b++) {
      const bx = 4 + rnd() * (n - 8);
      const h = 9 + rnd() * 15;
      const col = greens[Math.floor(rnd() * 3)];
      px(g, bx, n - 2 - h, 4, h, col);
      px(g, bx + 1, n - 4 - h, 2, 4, greens[3]);
    }
    // Clover leaves: three-lobed bright green clusters.
    for (let i = 0; i < 6; i++) {
      const cx = 6 + rnd() * (n - 16), cy = n - 10 - rnd() * 26;
      px(g, cx, cy, 5, 4, '#4f8c3c');
      px(g, cx + 2, cy - 2, 3, 3, '#64a84c');
      px(g, cx + 4, cy, 2, 3, '#74b858');
    }
    // Wildflower accents: visible 5px blossoms on stems (wildflower variant only).
    if (withFlowers) {
      for (let i = 0; i < 6; i++) {
        const fx = 7 + rnd() * (n - 16), fy = n - 22 - rnd() * 24;
        const fc = ['#ffe066', '#fff6e0', '#f29bb8', '#c9a6ff'][Math.floor(rnd() * 4)];
        px(g, fx + 2, fy + 4, 2, 10, '#4f7f36');
        px(g, fx, fy + 1, 5, 3, fc);
        px(g, fx + 1, fy, 3, 5, fc);
        px(g, fx + 2, fy + 2, 1, 1, '#e08a2c');
      }
    }
  }
  const meadow = makePixelTex(THREE, S, function (g, n) { drawMeadow(g, n, false); });
  const wildflower = makePixelTex(THREE, S, function (g, n) { drawMeadow(g, n, true); });

  // --- DUNE SEA OATS: tall slender arching blades + golden seed plumes ---
  const dune = makePixelTex(THREE, S, function (g, n) {
    const rnd = mulberry(9137);
    const stalks = ['#a2b05a', '#b4bd66', '#c4c674', '#d2cc80', '#dfd48a'];
    const plumes = ['#e6bc50', '#f1cd64', '#f8dc80', '#fde9a0'];
    // Arching blades leaning out to both sides.
    for (let b = 0; b < 14; b++) {
      const bx = 10 + rnd() * (n - 20);
      const h = 36 + rnd() * 26;
      const lean = (rnd() - 0.5) * 34;
      const arch = (rnd() - 0.5) * 12;
      const wBase = rnd() < 0.5 ? 4 : 3;
      for (let t = 0; t < h; t += 2) {
        const y = n - 2 - t;
        const f = t / h;
        const x = bx + lean * f + arch * f * f;
        const col = f > 0.82 ? '#d8ca80' : stalks[Math.floor(f * 3.4 + rnd() * 1.6)];
        const w = f > 0.72 ? (rnd() < 0.55 ? 2 : 1) : (f > 0.32 ? Math.max(2, wBase - 1) : wBase);
        px(g, x, y, w, 2, col);
      }
      if (rnd() < 0.8) {
        // Chunky golden seed plume at the blade tip.
        const tx = bx + lean + arch;
        const ty = n - 2 - h;
        px(g, tx - 1, ty - 2, 2, 4, plumes[0]);
        for (let k = 0; k < 7; k++) {
          const py2 = ty - 2 + k * 2.4;
          const hw = k < 4 ? 4 : 3;
          px(g, tx - hw * 0.5 + (rnd() - 0.5) * 2, py2, hw, 3, plumes[Math.floor(rnd() * plumes.length)]);
          if (rnd() < 0.55) px(g, tx + (rnd() - 0.5) * 8, py2 + 1, 2, 2, plumes[2]);
        }
      }
    }
    // Dry straw clump at the base.
    for (let i = 0; i < 20; i++) {
      px(g, 4 + rnd() * (n - 10), n - 3 - rnd() * 9, 4, 4, i % 2 ? '#a89e60' : '#c2b472');
    }
  });

  // --- TIDAL MARSH REEDS / CORDGRASS: tall upright clustered stalks ---
  const marsh = makePixelTex(THREE, S, function (g, n) {
    const rnd = mulberry(5521);
    const reeds = ['#3f7c3c', '#498c42', '#569c4a', '#64aa52', '#74b75c', '#88c268'];
    for (let b = 0; b < 17; b++) {
      const bx = 5 + rnd() * (n - 10);
      const h = 40 + rnd() * 22;
      const sway = (rnd() - 0.5) * 10;
      const wBase = rnd() < 0.5 ? 4 : 3;
      for (let t = 0; t < h; t += 2) {
        const y = n - 2 - t;
        const f = t / h;
        const x = bx + sway * f * f;
        const col = f < 0.16 ? '#4a4a30' : reeds[Math.min(reeds.length - 1, Math.floor(f * 4.6 + rnd() * 1.2))];
        const w = f > 0.82 ? (rnd() < 0.5 ? 2 : 1) : (f > 0.35 ? Math.max(2, wBase - 1) : wBase);
        px(g, x, y, w, 2, col);
      }
      // Cattail / seed spike on some stalks.
      if (rnd() < 0.42) {
        const tx = bx + sway;
        px(g, tx - 1, n - 2 - h, 4, 10, '#6a4a2c');
        px(g, tx, n - 3 - h, 2, 10, '#8a6a3e');
        px(g, tx + 1, n - 4 - h, 1, 5, '#b09060');
      }
    }
    // Wet-silt root clump.
    for (let i = 0; i < 16; i++) {
      px(g, 4 + rnd() * (n - 10), n - 4 - rnd() * 5, 4, 4, i % 3 ? '#3c3f2c' : '#4a4c34');
    }
  });

  return { meadow: meadow, wildflower: wildflower, dune: dune, marsh: marsh };
}

/* ------------------------------------------------------------------ */
/* Low-poly tuft geometries                                            */
/* ------------------------------------------------------------------ */

// Crossed tapered blade quads: `planes` quads rotated around Y, each a
// trapezoid (wide root -> narrow tip) with an optional arch bend, vertex
// colours from root (dark earthy) to tip (sun-bleached), upward-biased
// normals, and uv.y = 0 at root / 1 at tip (wind weight + alpha texture).
function buildTuftGeometry(THREE, opts) {
  const planes = opts.planes || 3;
  const height = opts.height || 0.5;
  const width = opts.width || 0.5;
  const bend = opts.bend || 0.12;
  const tipScale = opts.tipScale == null ? 0.4 : opts.tipScale;
  const mkCol = function (c) {
    if (Array.isArray(c)) return new THREE.Color().setRGB(c[0], c[1], c[2]);
    return new THREE.Color(c);
  };
  const rootCol = mkCol(opts.rootColor);
  const tipCol = mkCol(opts.tipColor);
  const positions = [], normals = [], uvs = [], colors = [], indices = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let p = 0; p < planes; p++) {
    const a = (p / planes) * Math.PI;
    const cx = Math.cos(a), sz = Math.sin(a);
    const hw0 = width * 0.5, hw1 = width * 0.5 * tipScale;
    // plane-local basis: X across (cx, 0, sz), bend offset along normal (-sz, 0, cx)
    const nx = -sz, nz = cx;
    const base = positions.length / 3;
    const P = [
      [-hw0, 0, 0, 0, 1, rootCol],
      [hw0, 0, 0, 0, 1, rootCol],
      [hw1 + nx * bend, height, nz * bend, 1, 0, tipCol],
      [-hw1 + nx * bend, height, nz * bend, 1, 0, tipCol]
    ];
    // face normal of the plane
    const fnx = nx, fnz = nz;
    for (let i = 0; i < 4; i++) {
      const v = P[i];
      positions.push(v[0] * cx + v[2] * nx, v[1], v[0] * sz + v[2] * nz);
      // upward-blended normal so sunlight sweeps smoothly across hills
      let nX = fnx * 0.32, nY = 1.0, nZ = fnz * 0.32;
      const len = Math.hypot(nX, nY, nZ) || 1;
      normals.push(nX / len, nY / len, nZ / len);
      uvs.push((i === 1 || i === 2) ? 1 : 0, v[3]);
      colors.push(v[5].r, v[5].g, v[5].b);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  return g;
}

/* ------------------------------------------------------------------ */
/* Wind / trample / distance-fade shader injection                     */
/* ------------------------------------------------------------------ */

const WIND_VERT_PARS = /* glsl */`
  uniform float uTime;
  uniform vec2 uWindDirection;
  uniform float uWindStrength;
  uniform vec4 uTramplers[8];
  uniform int uTramplerCount;
  uniform float uMaxRenderDistance;
  uniform float uPSXJitter;
  uniform vec2 uJitterRes;
`;

const BEGIN_VERTEX = /* glsl */`
  vec3 transformed = vec3(position);
  #ifdef USE_INSTANCING
    vec3 psxRootW = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  #else
    vec3 psxRootW = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  #endif
  float psxCamDist = distance(psxRootW.xz, cameraPosition.xz);
  float psxFade = 1.0 - smoothstep(uMaxRenderDistance * 0.72, uMaxRenderDistance, psxCamDist);
  // Smooth scale-down toward the root so distant tufts melt into the terrain.
  transformed.y *= psxFade;
  transformed.xz *= mix(0.2, 1.0, psxFade);
`;

const PROJECT_VERTEX = /* glsl */`
  vec4 psxWorld = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    psxWorld = instanceMatrix * psxWorld;
  #endif
  psxWorld = modelMatrix * psxWorld;
  float psxTip = uv.y * uv.y;
  // Layered sine gusts in world XZ weighted by uv.y^2 (roots anchored).
  float psxGust = 0.5 + 0.5 * (
      sin(uTime * 1.35 + dot(psxWorld.xz, vec2(0.21, 0.17))) * 0.55 +
      sin(uTime * 2.60 + psxWorld.x * 0.31 + psxWorld.z * 0.23) * 0.30 +
      sin(uTime * 0.55 + psxWorld.x * 0.05 - psxWorld.z * 0.06) * 0.45);
  vec2 psxWdir = normalize(uWindDirection + vec2(0.0001, 0.0));
  vec2 psxWind = psxWdir * (uWindStrength * psxTip * (0.25 + 0.55 * psxGust));
  psxWorld.xz += psxWind;
  psxWorld.y -= length(psxWind) * 0.4 * psxTip;
  // Entity trampling: bend upper vertices radially outward + down.
  for (int i = 0; i < 8; i++) {
    if (i >= uTramplerCount) break;
    vec4 tr = uTramplers[i];
    vec2 dv = psxWorld.xz - tr.xy;
    float dist = length(dv);
    if (dist < tr.z && dist > 0.001) {
      float f = 1.0 - dist / tr.z;
      f = f * f * tr.w * psxTip;
      psxWorld.xz += (dv / dist) * f * tr.z * 0.5;
      psxWorld.y -= f * 0.3;
    }
  }
  vec4 mvPosition = viewMatrix * psxWorld;
  gl_Position = projectionMatrix * mvPosition;
  if (uPSXJitter > 0.5) {
    vec2 psxNdc = gl_Position.xy / gl_Position.w;
    psxNdc = floor(psxNdc * uJitterRes + 0.5) / uJitterRes;
    gl_Position.xy = psxNdc * gl_Position.w;
  }
`;

/* ------------------------------------------------------------------ */
/* PSXGrassSystem                                                      */
/* ------------------------------------------------------------------ */

export class PSXGrassSystem {
  constructor(options = {}) {
    const THREE = options.THREE ||
      (typeof window !== 'undefined' && window.THREE) ||
      (typeof globalThis !== 'undefined' && globalThis.THREE) || null;
    if (!THREE) throw new Error('PSXGrassSystem: THREE is required (pass options.THREE or load three.js globally)');
    this.THREE = THREE;
    this.scene = options.scene || null;
    this.bounds = Object.assign({ minX: -200, maxX: 200, minZ: -200, maxZ: 200 }, options.bounds || {});
    this.waterLevel = Number(options.waterLevel) || 0;
    this.getHeightAt = typeof options.getHeightAt === 'function' ? options.getHeightAt : function () { return 0; };
    this.isBlocked = typeof options.isBlocked === 'function' ? options.isBlocked : function () { return false; };
    this.isSandy = typeof options.isSandy === 'function' ? options.isSandy : null;
    this.isMarsh = typeof options.isMarsh === 'function' ? options.isMarsh : null;
    // Strict sand biome mask for wildflower exclusion (beaches, sandbars,
    // sandy roadsides and sand-covered hills).
    this.isSand = typeof options.isSand === 'function' ? options.isSand : null;
    // Retain 40% of wildflowers and 12% of dune / sand-hill grass.
    this.wildflowerChance = options.wildflowerChance == null ? 0.4 : Math.max(0, Math.min(1, Number(options.wildflowerChance)));
    this.duneDensityScale = options.duneDensityScale == null ? 0.12 : Math.max(0, Math.min(1, Number(options.duneDensityScale)));

    this.chunkSize = Math.max(16, Number(options.chunkSize) || 56);
    this.maxRenderDistance = Math.max(40, Number(options.maxRenderDistance) || 170);
    this.attempts = Math.max(1000, Math.round(options.attempts || 60000));
    this.maxTufts = Math.max(100, Math.round(options.maxTufts || 28000));
    this.densityScale = options.densityScale == null ? 1 : Number(options.densityScale);
    this.coastalRange = Number(options.coastalRange) || 30;
    this.marshRange = options.marshRange == null ? 18 : Number(options.marshRange);
    this.marshMaxHeight = options.marshMaxHeight == null ? 2.4 : Number(options.marshMaxHeight);
    this.maxSlope = options.maxSlope == null ? 1.05 : Number(options.maxSlope);
    // Meadow / wildflower tuft size controls (tall-grass fields use a larger
    // scale range and vertical boost while default systems stay unchanged).
    this.scaleMin = options.scaleMin == null ? 0.75 : Math.max(0.1, Number(options.scaleMin));
    this.scaleMax = options.scaleMax == null ? 1.4 : Math.max(this.scaleMin, Number(options.scaleMax));
    this.heightScale = options.heightScale == null ? 1 : Math.max(0.1, Number(options.heightScale));
    this.seed = (Number(options.seed) || 20260117) >>> 0;
    this.root = null;

    this.psxJitter = options.psxJitter ? 1 : 0;
    this.jitterRes = options.jitterRes || [320, 240];
    this.wind = {
      strength: options.windStrength == null ? 0.55 : Number(options.windStrength),
      dir: options.windDirection || [0.8, 0.6]
    };
    this.time = 0;
    this.initialized = false;
    this.chunks = [];          // { cx, cz, cxw, czw, radius, meshes: {species: mesh} }
    this.meshes = [];
    this.stats = { placed: {}, attempts: 0 };

    // Shared uniforms (all species materials reference the same objects).
    this.uniforms = {
      uTime: { value: 0 },
      uWindDirection: { value: new THREE.Vector2(this.wind.dir[0], this.wind.dir[1]) },
      uWindStrength: { value: this.wind.strength },
      uTramplers: { value: [0, 1, 2, 3, 4, 5, 6, 7].map(function () { return new THREE.Vector4(0, 0, 0, 0); }) },
      uTramplerCount: { value: 0 },
      uMaxRenderDistance: { value: this.maxRenderDistance },
      uPSXJitter: { value: this.psxJitter },
      uJitterRes: { value: new THREE.Vector2(this.jitterRes[0], this.jitterRes[1]) }
    };

    this.textures = makeSpeciesTextures(THREE);

    // Species geometries: 4–8 triangles per tuft, root->tip vertex colours.
    this.geometries = {
      meadow: buildTuftGeometry(THREE, {
        planes: 3, height: 0.72, width: 0.98, bend: 0.16, tipScale: 0.5,
        rootColor: [0.55, 0.62, 0.44], tipColor: [1.05, 1.04, 0.82]
      }),
      wildflower: buildTuftGeometry(THREE, {
        planes: 3, height: 0.72, width: 0.98, bend: 0.16, tipScale: 0.5,
        rootColor: [0.55, 0.62, 0.44], tipColor: [1.05, 1.04, 0.82]
      }),
      dune: buildTuftGeometry(THREE, {
        planes: 2, height: 1.45, width: 0.94, bend: 0.55, tipScale: 0.22,
        rootColor: [0.6, 0.6, 0.4], tipColor: [1.06, 1.03, 0.82]
      }),
      marsh: buildTuftGeometry(THREE, {
        planes: 3, height: 1.35, width: 0.9, bend: 0.1, tipScale: 0.4,
        rootColor: [0.44, 0.54, 0.4], tipColor: [0.98, 1.0, 0.78]
      })
    };
    this.materials = {};
    const self = this;
    ALL_SPECIES.forEach(function (sp) {
      const mat = new THREE.MeshLambertMaterial({
        map: self.textures[sp],
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        vertexColors: true,
        flatShading: false
      });
      mat.onBeforeCompile = function (shader) {
        shader.uniforms.uTime = self.uniforms.uTime;
        shader.uniforms.uWindDirection = self.uniforms.uWindDirection;
        shader.uniforms.uWindStrength = self.uniforms.uWindStrength;
        shader.uniforms.uTramplers = self.uniforms.uTramplers;
        shader.uniforms.uTramplerCount = self.uniforms.uTramplerCount;
        shader.uniforms.uMaxRenderDistance = self.uniforms.uMaxRenderDistance;
        shader.uniforms.uPSXJitter = self.uniforms.uPSXJitter;
        shader.uniforms.uJitterRes = self.uniforms.uJitterRes;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\n' + WIND_VERT_PARS)
          .replace('#include <begin_vertex>', BEGIN_VERTEX)
          .replace('#include <project_vertex>', PROJECT_VERTEX);
      };
      mat.customProgramCacheKey = function () { return 'psx-grass-wind'; };
      self.materials[sp] = mat;
    });
  }

  /* ------------------------- placement ------------------------- */

  init() {
    if (this.initialized) return this;
    const THREE = this.THREE;
    const b = this.bounds;
    const rnd = mulberry(this.seed);
    const noise = makeNoise2(this.seed ^ 0x5bd1e995);
    const waterLevel = this.waterLevel;
    const self = this;

    // Coarse elevation + water-distance grid (8 m cells) for biome masks.
    const cell = 8;
    const nx = Math.max(2, Math.ceil((b.maxX - b.minX) / cell));
    const nz = Math.max(2, Math.ceil((b.maxZ - b.minZ) / cell));
    const heights = new Float32Array(nx * nz);
    const wet = new Uint8Array(nx * nz);
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const h = this.getHeightAt(b.minX + (i + 0.5) * cell, b.minZ + (j + 0.5) * cell);
        const idx = j * nx + i;
        heights[idx] = h;
        if (h <= waterLevel + 0.35) wet[idx] = 1;
      }
    }
    // Two-pass chamfer distance to water (in metres) for coastal bands.
    const dist = new Float32Array(nx * nz);
    const INF = 1e9;
    for (let k = 0; k < dist.length; k++) dist[k] = wet[k] ? 0 : INF;
    const D = cell, D2 = cell * 1.4142;
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        let d = dist[k];
        if (i > 0) d = Math.min(d, dist[k - 1] + D);
        if (j > 0) d = Math.min(d, dist[k - nx] + D);
        if (i > 0 && j > 0) d = Math.min(d, dist[k - nx - 1] + D2);
        if (i < nx - 1 && j > 0) d = Math.min(d, dist[k - nx + 1] + D2);
        dist[k] = d;
      }
    }
    for (let j = nz - 1; j >= 0; j--) {
      for (let i = nx - 1; i >= 0; i--) {
        const k = j * nx + i;
        let d = dist[k];
        if (i < nx - 1) d = Math.min(d, dist[k + 1] + D);
        if (j < nz - 1) d = Math.min(d, dist[k + nx] + D);
        if (i < nx - 1 && j < nz - 1) d = Math.min(d, dist[k + nx + 1] + D2);
        if (i > 0 && j < nz - 1) d = Math.min(d, dist[k + nx - 1] + D2);
        dist[k] = d;
      }
    }
    // Coarse slope grid from the 8 m elevation samples (rejects sheer cliffs).
    const slope = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const i0 = Math.max(0, i - 1), i1 = Math.min(nx - 1, i + 1);
        const j0 = Math.max(0, j - 1), j1 = Math.min(nz - 1, j + 1);
        const dx = Math.max(1, i1 - i0) * cell, dz = Math.max(1, j1 - j0) * cell;
        const gx = (heights[j * nx + i1] - heights[j * nx + i0]) / dx;
        const gz = (heights[j1 * nx + i] - heights[j0 * nx + i]) / dz;
        slope[j * nx + i] = Math.hypot(gx, gz);
      }
    }

    const isSandyFn = this.isSandy;
    const isMarshFn = this.isMarsh;
    const isSandFn = this.isSand;
    const density = this.densityScale;
    const marshRange = this.marshRange;
    const coastalRange = this.coastalRange;
    const marshMaxH = waterLevel + this.marshMaxHeight;
    const pick = { sp: 'meadow', p: 0 };
    // Strict sand mask: includes beach ribbons, sandbars, sandy roadsides and
    // sand-covered hills regardless of elevation.
    const isSandTerrain = function (x, z, h) {
      if (isSandFn && isSandFn(x, z, h)) return true;
      if (isSandyFn && isSandyFn(x, z, h)) return true;
      return false;
    };
    // Species + placement probability from elevation, water distance,
    // moisture noise and optional game biome hooks.
    const chooseSpecies = function (x, z, h, wd, moist) {
      const marshHook = (isMarshFn && h <= marshMaxH) ? !!isMarshFn(x, z, h) : false;
      if (marshHook) {
        // Tidal marsh reeds / cordgrass on mapped river, pond and backwater banks
        pick.sp = 'marsh';
        pick.p = (0.56 + 0.16 * moist) * density;
        return;
      }
      if (h <= waterLevel + 0.8) {
        // Shallow water edges and low-lying wet banks near open water
        if (h >= waterLevel - 0.3 && (wd <= marshRange || (moist > 0.6 && h <= waterLevel + 0.45))) {
          pick.sp = 'marsh';
          pick.p = (0.5 + 0.18 * moist) * density;
          return;
        }
      }
      const band = h > waterLevel + 0.75 && h <= waterLevel + 4.6;
      const sandy = isSandTerrain(x, z, h);
      if (sandy && h > waterLevel + 0.75) {
        // Dune sea oats on sandy beachfront, sandbars and sand-covered hills.
        // Density is thinned after acceptance (88% removal) below.
        pick.sp = 'dune';
        pick.p = (0.56 + 0.14 * moist) * density;
        return;
      }
      if (band && wd <= Math.min(14, coastalRange)) {
        pick.sp = 'dune';
        pick.p = (0.32 + 0.24 * (1 - Math.min(1, wd / 24))) * density;
        return;
      }
      // Inland meadow grass (also upper beach grass just above the sand line).
      // Meadow instances are rendered as plain grass or wildflower variant per
      // chunk; wildflower chunks never include sand terrain (enforced below).
      pick.sp = 'meadow';
      pick.p = (0.34 + 0.34 * moist) * density;
    };

    // Collect instances per chunk / species.
    const chunkMap = new Map();
    const counts = { meadow: 0, wildflower: 0, dune: 0, marsh: 0 };
    let placedTotal = 0;
    let accepted = 0;
    const spanX = b.maxX - b.minX, spanZ = b.maxZ - b.minZ;
    const maxSlope = this.maxSlope;
    const coarseH = heights;

    for (let a = 0; a < this.attempts && accepted < this.maxTufts; a++) {
      this.stats.attempts = a + 1;
      const x = b.minX + 4 + rnd() * (spanX - 8);
      const z = b.minZ + 4 + rnd() * (spanZ - 8);
      const gi = Math.max(0, Math.min(nx - 1, Math.floor((x - b.minX) / cell)));
      const gj = Math.max(0, Math.min(nz - 1, Math.floor((z - b.minZ) / cell)));
      const gk = gj * nx + gi;
      const hc = coarseH[gk];
      if (!isFinite(hc) || hc < waterLevel - 0.55) continue; // deep water / below shelf
      if (slope[gk] > maxSlope) continue;                    // sheer cliff / sea wall
      const wd = dist[gk];
      const moist = noise(x * 0.012 + 3.1, z * 0.012 - 1.7);
      chooseSpecies(x, z, hc, wd, moist);
      if (rnd() > pick.p) continue;

      // Exact ground height only for candidates that passed the coarse masks.
      const h = this.getHeightAt(x, z);
      if (!isFinite(h)) continue;
      if (h < waterLevel - 0.3) continue;
      if (this.isBlocked(x, z)) continue;
      // Final species from the exact height (sharpens biome boundary edges).
      chooseSpecies(x, z, h, wd, moist);
      let sp = pick.sp;
      // Hard sand guard: no meadow/wildflower ever occupies sand terrain.
      if (sp === 'meadow' && isSandTerrain(x, z, h)) sp = 'dune';
      accepted++;
      // Sand hill / coastal dune grass reduction: retain 12% (remove 88%).
      // Accepted slots stay counted so the original grass budget and meadow
      // density are preserved rather than reallocated to other species.
      if (sp === 'dune') {
        const thin = hash01(Math.floor(x * 4), Math.floor(z * 4), this.seed ^ 0x1b873593);
        if (thin >= this.duneDensityScale) continue;
      }
      let scale;
      if (sp === 'marsh') scale = 0.85 + rnd() * 0.55;
      else if (sp === 'dune') scale = 0.8 + rnd() * 0.6;
      else scale = this.scaleMin + rnd() * (this.scaleMax - this.scaleMin);

      // Per-instance colour patchiness from low-frequency noise: lush greens
      // vs dry coastal straw vs shaded foliage.
      const patch = noise(x * 0.02 + 11.3, z * 0.02 + 7.7);
      const patch2 = noise(x * 0.055 - 4.1, z * 0.055 + 2.9);
      let cr = 0.86 + patch * 0.24, cg = 1.0 + patch2 * 0.1 - (patch - 0.5) * 0.12, cb = 0.8 + (1 - patch) * 0.16;
      if (sp === 'dune') { cr = 0.98 + patch * 0.16; cg = 0.94 + patch2 * 0.12; cb = 0.72 + patch * 0.1; }
      else if (sp === 'marsh') { cr = 0.8 + patch * 0.14; cg = 0.94 + patch2 * 0.12; cb = 0.78 + patch * 0.1; }
      const cs = this.chunkSize;
      const cx = Math.floor(x / cs), cz = Math.floor(z / cs);
      // Wildflower thinning: 40% of meadow chunks use the blossom texture,
      // 60% use plain grass (removes 60% of wildflowers across the map).
      if (sp === 'meadow') {
        const flowerVariant = hash01(cx, cz, this.seed ^ 0x5f3759df) < this.wildflowerChance;
        if (flowerVariant) sp = 'wildflower';
      }
      const inst = {
        x: x, y: h, z: z, sp: sp,
        scale: scale, yaw: rnd() * Math.PI * 2, tilt: (rnd() - 0.5) * 0.16,
        cr: cr, cg: cg, cb: cb
      };
      const key = cx + ',' + cz;
      let chunk = chunkMap.get(key);
      if (!chunk) {
        chunk = { cx: cx, cz: cz, cxw: (cx + 0.5) * cs, czw: (cz + 0.5) * cs,
          list: { meadow: [], wildflower: [], dune: [], marsh: [] } };
        chunkMap.set(key, chunk);
      }
      chunk.list[sp].push(inst);
      counts[sp]++;
      placedTotal++;
    }
    this.stats.placed = counts;
    this.stats.total = placedTotal;
    this.stats.accepted = accepted;
    this.stats.wildflower = counts.wildflower;
    this.stats.sandHillGrass = counts.dune;

    // Build instanced meshes per chunk per species (frustum-cullable chunks).
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const root = new THREE.Group();
    root.name = 'PSXGrass';
    if (this.scene) this.scene.add(root);
    this.root = root;
    chunkMap.forEach(function (chunk) {
      const meshes = {};
      let chunkMinY = Infinity, chunkMaxY = -Infinity;
      ALL_SPECIES.forEach(function (sp) {
        const list = chunk.list[sp];
        if (!list.length) return;
        const geo = self.geometries[sp];
        const mesh = new THREE.InstancedMesh(geo, self.materials[sp], list.length);
        for (let i = 0; i < list.length; i++) {
          const it = list[i];
          dummy.position.set(it.x, it.y, it.z);
          dummy.rotation.set(it.tilt, it.yaw, it.tilt * 0.6);
          dummy.scale.set(it.scale, it.scale * self.heightScale, it.scale);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          col.setRGB(it.cr, it.cg, it.cb);
          mesh.setColorAt(i, col);
          if (it.y < chunkMinY) chunkMinY = it.y;
          if (it.y > chunkMaxY) chunkMaxY = it.y;
        }
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.frustumCulled = true;
        mesh.name = 'PSXGrass_' + sp;
        meshes[sp] = mesh;
        root.add(mesh);
        self.meshes.push(mesh);
      });
      if (!Object.keys(meshes).length) return;
      const cs = self.chunkSize;
      const rad = cs * 0.72 + 4;
      // Provide a bounding sphere for InstancedMesh frustum culling (used by
      // newer three builds; older builds fall back to distance culling).
      ALL_SPECIES.forEach(function (sp) {
        const mesh = meshes[sp];
        if (!mesh) return;
        if ('boundingSphere' in mesh) {
          const sph = new THREE.Sphere(new THREE.Vector3(chunk.cxw, (chunkMinY + chunkMaxY) * 0.5, chunk.czw), rad + 2);
          mesh.boundingSphere = sph;
        }
      });
      self.chunks.push({ cxw: chunk.cxw, czw: chunk.czw, radius: rad, meshes: meshes });
    });

    this.uniforms.uMaxRenderDistance.value = this.maxRenderDistance;
    this.uniforms.uWindStrength.value = this.wind.strength;
    this.uniforms.uWindDirection.value.set(this.wind.dir[0], this.wind.dir[1]);
    this.initialized = true;
    return this;
  }

  /* ------------------------- per-frame ------------------------- */

  update(dt, camera, entities) {
    const d = Math.min(0.25, Math.max(0, Number(dt) || 0));
    this.time += d;
    this.uniforms.uTime.value = this.time;

    // Tramplers: nearest entities to the camera (player, pedestrians, cars…)
    const U = this.uniforms;
    let count = 0;
    if (camera && entities && entities.length) {
      const cx = camera.position.x, cz = camera.position.z;
      const near = [];
      for (let i = 0; i < entities.length; i++) {
        const e = entities[i];
        if (!e) continue;
        const ex = e.x != null ? e.x : (e.pos ? e.pos.x : (e.position ? e.position.x : null));
        const ez = e.z != null ? e.z : (e.pos ? e.pos.z : (e.position ? e.position.z : null));
        if (ex == null || ez == null) continue;
        const dd = (ex - cx) * (ex - cx) + (ez - cz) * (ez - cz);
        if (dd > 90 * 90) continue;
        let speed = Number(e.speed);
        if (!isFinite(speed)) {
          const vx = e.vx != null ? e.vx : (e.velocity ? e.velocity.x : 0);
          const vz = e.vz != null ? e.vz : (e.velocity ? e.velocity.z : 0);
          speed = Math.hypot(vx || 0, vz || 0);
        }
        const er = Number(e.radius) || (e.spec && Number(e.spec.radius)) || 1.15;
        near.push({ x: ex, z: ez, d: dd, speed: speed || 0, r: er });
      }
      near.sort(function (a, b) { return a.d - b.d; });
      for (let i = 0; i < near.length && count < 8; i++) {
        const n = near[i];
        const push = Math.min(1, 0.4 + Math.max(0, n.speed) * 0.08);
        U.uTramplers.value[count].set(n.x, n.z, n.r + 0.35, push);
        count++;
      }
    }
    U.uTramplerCount.value = count;

    // Chunk-level distance culling (in addition to frustum culling).
    if (camera) {
      const cx = camera.position.x, cz = camera.position.z;
      const lim = this.maxRenderDistance + this.chunkSize * 0.6;
      for (let i = 0; i < this.chunks.length; i++) {
        const ch = this.chunks[i];
        const vis = Math.hypot(ch.cxw - cx, ch.czw - cz) < lim;
        if (vis) {
          if (ch.meshes.meadow) ch.meshes.meadow.visible = true;
          if (ch.meshes.wildflower) ch.meshes.wildflower.visible = true;
          if (ch.meshes.dune) ch.meshes.dune.visible = true;
          if (ch.meshes.marsh) ch.meshes.marsh.visible = true;
        } else {
          if (ch.meshes.meadow) ch.meshes.meadow.visible = false;
          if (ch.meshes.wildflower) ch.meshes.wildflower.visible = false;
          if (ch.meshes.dune) ch.meshes.dune.visible = false;
          if (ch.meshes.marsh) ch.meshes.marsh.visible = false;
        }
      }
    }
    return this;
  }

  setWind(strength, direction) {
    this.wind.strength = Math.max(0, Number(strength) || 0);
    if (direction) {
      const l = Math.hypot(direction[0], direction[1]) || 1;
      this.wind.dir = [direction[0] / l, direction[1] / l];
    }
    this.uniforms.uWindStrength.value = this.wind.strength;
    this.uniforms.uWindDirection.value.set(this.wind.dir[0], this.wind.dir[1]);
    return this;
  }

  setPSXJitter(on, resolution) {
    this.psxJitter = on ? 1 : 0;
    this.uniforms.uPSXJitter.value = this.psxJitter;
    if (resolution) {
      this.jitterRes = resolution;
      this.uniforms.uJitterRes.value.set(resolution[0], resolution[1]);
    }
    return this;
  }

  dispose() {
    for (let i = 0; i < this.meshes.length; i++) {
      const m = this.meshes[i];
      if (m.parent) m.parent.remove(m);
      if (m.dispose) m.dispose();
    }
    this.meshes.length = 0;
    this.chunks.length = 0;
    if (this.root) {
      if (this.root.parent) this.root.parent.remove(this.root);
      this.root = null;
    }
    ALL_SPECIES.forEach(function (sp) {
      if (this.geometries[sp]) this.geometries[sp].dispose();
      if (this.materials[sp]) this.materials[sp].dispose();
      if (this.textures[sp]) this.textures[sp].dispose();
    }, this);
    this.initialized = false;
  }
}

export { SPECIES as GRASS_SPECIES };
export default PSXGrassSystem;
