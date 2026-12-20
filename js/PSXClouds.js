/* PSXClouds.js — procedural low-poly PSX / PS2-era sky dome and cloud system
 * (ES6 module) for the coastal North Carolina setting.
 *
 * Features
 *   - Faceted 24x12 inverted sky dome: depthWrite:false, custom GLSL gradient
 *     with noon, golden-hour, coastal-sunset, dusk and starry-night shading.
 *   - High-altitude cirrus / stratus shell: curved upper-sky layer sampling a
 *     scrolling multi-octave 128x128 pixel-art noise texture.
 *   - Mid-altitude 3D cumulus: 5 merged low-poly archetypes (60-100 tris per
 *     cluster) rendered with THREE.InstancedMesh, flat bases, billowy tops,
 *     rim-lit top/underbelly shading, subtle vertex puff breathing, wind
 *     drift/wrap around the camera and horizon fog blending.
 *   - Retro finish: nearest-neighbour procedural textures (no mipmaps),
 *     ordered 4x4 Bayer dithering and optional 15-bit RGB555 quantisation.
 *
 * Public API
 *   const clouds = new PSXCloudSystem({ THREE, scene, ...options });
 *   clouds.init();
 *   clouds.setTimeOfDay(0.74);                 // 0 midnight .. 0.5 noon
 *   clouds.setWeather(0.42, 6.5);              // coverage 0..1, wind m/s
 *   clouds.update(dt, camera, sunDir?);        // call every frame
 *   clouds.setPSXQuantize(true, 5);            // optional retro banding/dither
 *   clouds.setDithering(true);
 *   clouds.dispose();
 *
 * Useful public state after each update:
 *   clouds.sunColor, clouds.sunDiscColor, clouds.horizonColor,
 *   clouds.zenithColor, clouds.cloudTopColor, clouds.cloudBottomColor,
 *   clouds.cloudRimColor, clouds.cirrusColor, clouds.sunDirection
 *
 * Minimal usage snippet (syncs sky with the scene's directional sun and fog):
 * ---------------------------------------------------------------------
 *   import * as THREE from 'three';
 *   import { PSXCloudSystem } from './PSXClouds.js';
 *
 *   const scene = new THREE.Scene();
 *   const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 2000);
 *   const sun = new THREE.DirectionalLight(0xfff1d0, 2.0);
 *   scene.add(sun, sun.target);
 *   scene.fog = new THREE.FogExp2(0xbfd7e6, 0.0012);
 *
 *   const clouds = new PSXCloudSystem({ THREE, scene });
 *   clouds.init();
 *   clouds.setTimeOfDay(0.74); // golden hour
 *   clouds.setWeather(0.42, 6.0);
 *
 *   const sunDir = new THREE.Vector3();
 *   function frame(dt, elapsed, dayLength) {
 *     clouds.setTimeOfDay((elapsed / dayLength) % 1);
 *     sunDir.copy(sun.position).sub(sun.target.position).normalize();
 *     clouds.update(dt, camera, sunDir);
 *     // Keep the scene lighting and fog matched to the cloud horizon/sun:
 *     sun.color.copy(clouds.sunColor);
 *     scene.fog.color.copy(clouds.horizonColor);
 *     renderer.render(scene, camera);
 *   }
 * ---------------------------------------------------------------------
 */

/* Palette keyframes. Colours are authored as sRGB hex strings and converted
 * to Three's working (linear) colour space at construction time. t is the
 * normalised time of day: 0 midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset. */
export const CLOUD_PALETTES = [
  {
    t: 0.00, zenith: '#050a17', horizon: '#0d1a31', ground: '#050a14',
    sun: '#a9c2f2', sunDisc: '#eaf2ff', cloudTop: '#1a2742', cloudBottom: '#071021',
    cloudRim: '#7e97c8', cirrus: '#1c2b4b', golden: 0.05, night: 1.00, star: 1.00, sunPower: 0.12
  },
  {
    t: 0.19, zenith: '#13264b', horizon: '#6e4d70', ground: '#151b30',
    sun: '#ffb88b', sunDisc: '#ffe2b8', cloudTop: '#5e5a80', cloudBottom: '#252746',
    cloudRim: '#d9a2a7', cirrus: '#5b557f', golden: 0.25, night: 0.78, star: 0.55, sunPower: 0.45
  },
  {
    t: 0.27, zenith: '#2d548b', horizon: '#f4a26b', ground: '#34364d',
    sun: '#ffd09b', sunDisc: '#ffebc0', cloudTop: '#ffc99a', cloudBottom: '#594a73',
    cloudRim: '#ffe2ae', cirrus: '#d89b88', golden: 0.72, night: 0.26, star: 0.10, sunPower: 0.95
  },
  {
    t: 0.35, zenith: '#3a82c8', horizon: '#b9dbea', ground: '#6c8790',
    sun: '#fff0cc', sunDisc: '#fff8e2', cloudTop: '#f7efe0', cloudBottom: '#7182a4',
    cloudRim: '#fff6d7', cirrus: '#d6e8f3', golden: 0.16, night: 0.04, star: 0.00, sunPower: 0.95
  },
  {
    t: 0.50, zenith: '#2e7cd0', horizon: '#a7d9ef', ground: '#7d9ca9',
    sun: '#fff6db', sunDisc: '#fffbe8', cloudTop: '#fffaf0', cloudBottom: '#7b8fb0',
    cloudRim: '#fff2ce', cirrus: '#e6f3fb', golden: 0.00, night: 0.00, star: 0.00, sunPower: 1.00
  },
  {
    t: 0.64, zenith: '#3b7fc3', horizon: '#d9e2d7', ground: '#7c8778',
    sun: '#ffe5ae', sunDisc: '#fff3d2', cloudTop: '#fff1dc', cloudBottom: '#7882a0',
    cloudRim: '#ffe8b7', cirrus: '#e4e0d7', golden: 0.18, night: 0.00, star: 0.00, sunPower: 0.95
  },
  {
    t: 0.73, zenith: '#3d67a5', horizon: '#f3b16e', ground: '#726878',
    sun: '#ffc981', sunDisc: '#ffe0a0', cloudTop: '#ffd49a', cloudBottom: '#695784',
    cloudRim: '#ffd69b', cirrus: '#efb58c', golden: 0.70, night: 0.02, star: 0.00, sunPower: 0.85
  },
  {
    t: 0.79, zenith: '#2b3a7b', horizon: '#ff8a5b', ground: '#49365b',
    sun: '#ff9b58', sunDisc: '#ffcf89', cloudTop: '#ffad6d', cloudBottom: '#47366b',
    cloudRim: '#ffd48a', cirrus: '#ff9b75', golden: 1.00, night: 0.20, star: 0.05, sunPower: 0.78
  },
  {
    t: 0.85, zenith: '#18214e', horizon: '#9d5574', ground: '#241f37',
    sun: '#d48a8c', sunDisc: '#eec7b6', cloudTop: '#745983', cloudBottom: '#222341',
    cloudRim: '#d494a1', cirrus: '#775478', golden: 0.28, night: 0.64, star: 0.45, sunPower: 0.35
  },
  {
    t: 0.92, zenith: '#081125', horizon: '#1a2a49', ground: '#080f1d',
    sun: '#adc5f4', sunDisc: '#e9f1ff', cloudTop: '#202c48', cloudBottom: '#091224',
    cloudRim: '#829bcc', cirrus: '#213252', golden: 0.08, night: 0.97, star: 0.95, sunPower: 0.15
  },
  {
    t: 1.00, zenith: '#050a17', horizon: '#0d1a31', ground: '#050a14',
    sun: '#a9c2f2', sunDisc: '#eaf2ff', cloudTop: '#1a2742', cloudBottom: '#071021',
    cloudRim: '#7e97c8', cirrus: '#1c2b4b', golden: 0.05, night: 1.00, star: 1.00, sunPower: 0.12
  }
];

const COLOR_KEYS = [
  'zenith', 'horizon', 'ground', 'sun', 'sunDisc',
  'cloudTop', 'cloudBottom', 'cloudRim', 'cirrus'
];
const SCALAR_KEYS = ['golden', 'night', 'star', 'sunPower'];

/* 5 low-poly cumulus archetypes. Each puff is a flattened icosahedron with
 * 20 triangles; clusters carry 60-100 triangles and sit on a flat y=0 base. */
const CLOUD_ARCHETYPES = [
  {
    name: 'cumulus-main',
    puffs: [
      { x: 0.00, y: 0.58, z: 0.00, rx: 1.15, ry: 0.62, rz: 0.95 },
      { x: -1.05, y: 0.45, z: 0.10, rx: 0.78, ry: 0.46, rz: 0.74, yaw: 0.35 },
      { x: 1.08, y: 0.42, z: -0.05, rx: 0.82, ry: 0.45, rz: 0.72, yaw: -0.25 },
      { x: 0.16, y: 0.93, z: 0.06, rx: 0.68, ry: 0.48, rz: 0.62, yaw: 0.5 },
      { x: 0.02, y: 0.36, z: 0.62, rx: 0.62, ry: 0.34, rz: 0.54, yaw: -0.4 }
    ]
  },
  {
    name: 'strato-long',
    puffs: [
      { x: -1.55, y: 0.40, z: 0.05, rx: 0.72, ry: 0.36, rz: 0.62, yaw: 0.2 },
      { x: -0.55, y: 0.55, z: -0.05, rx: 0.85, ry: 0.48, rz: 0.74, yaw: -0.3 },
      { x: 0.50, y: 0.52, z: 0.08, rx: 0.90, ry: 0.46, rz: 0.72, yaw: 0.25 },
      { x: 1.45, y: 0.36, z: -0.02, rx: 0.66, ry: 0.34, rz: 0.58, yaw: -0.2 }
    ]
  },
  {
    name: 'towering',
    puffs: [
      { x: 0.00, y: 0.58, z: 0.00, rx: 1.10, ry: 0.52, rz: 0.90 },
      { x: -0.85, y: 0.42, z: 0.05, rx: 0.72, ry: 0.38, rz: 0.68, yaw: 0.3 },
      { x: 0.90, y: 0.40, z: -0.05, rx: 0.75, ry: 0.38, rz: 0.65, yaw: -0.3 },
      { x: 0.12, y: 0.95, z: 0.02, rx: 0.70, ry: 0.58, rz: 0.62, yaw: 0.4 }
    ]
  },
  {
    name: 'trio-puff',
    puffs: [
      { x: -0.85, y: 0.44, z: 0.00, rx: 0.78, ry: 0.42, rz: 0.68, yaw: 0.2 },
      { x: 0.25, y: 0.58, z: 0.05, rx: 0.90, ry: 0.55, rz: 0.78, yaw: -0.25 },
      { x: 1.05, y: 0.38, z: -0.08, rx: 0.65, ry: 0.35, rz: 0.58, yaw: 0.35 }
    ]
  },
  {
    name: 'pancake-anvil',
    puffs: [
      { x: -1.25, y: 0.34, z: 0.05, rx: 0.75, ry: 0.30, rz: 0.60, yaw: 0.15 },
      { x: -0.35, y: 0.42, z: -0.02, rx: 0.95, ry: 0.38, rz: 0.70, yaw: -0.25 },
      { x: 0.55, y: 0.42, z: 0.02, rx: 0.95, ry: 0.38, rz: 0.68, yaw: 0.25 },
      { x: 1.35, y: 0.32, z: -0.05, rx: 0.68, ry: 0.29, rz: 0.56, yaw: -0.15 }
    ]
  }
];

/* ------------------------------------------------------------------ */
/* small deterministic helpers                                         */
/* ------------------------------------------------------------------ */

function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function randRange(rng, a, b) { return a + (b - a) * rng(); }
function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

/* 4x4 ordered Bayer matrix, values 0..15. */
const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5]
];

/* Tileable value noise helpers for the procedural pixel-art textures. */
function hashLattice(ix, iy, seed) {
  let h = (ix * 374761393 + iy * 668265263 + seed * 144665) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function tileNoise(u, v, periodX, periodY, seed) {
  const x = u * periodX, y = v * periodY;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const ix0 = ((x0 % periodX) + periodX) % periodX;
  const iy0 = ((y0 % periodY) + periodY) % periodY;
  const ix1 = (ix0 + 1) % periodX, iy1 = (iy0 + 1) % periodY;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hashLattice(ix0, iy0, seed), b = hashLattice(ix1, iy0, seed);
  const c = hashLattice(ix0, iy1, seed), d = hashLattice(ix1, iy1, seed);
  return lerp(lerp(a, b, sx), lerp(c, d, sx), sy);
}
function tileFbm(u, v, px, py, octaves, seed) {
  let amp = 0.5, sum = 0, norm = 0, cx = px, cy = py;
  for (let i = 0; i < octaves; i++) {
    sum += amp * tileNoise(u, v, cx, cy, seed + i * 37);
    norm += amp;
    amp *= 0.5;
    cx *= 2; cy *= 2;
  }
  return sum / norm;
}

function configurePixelTexture(THREE, tex) {
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if ('colorSpace' in tex && THREE.NoColorSpace) tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* 128x128 multi-octave cirrus / stratus density texture with anisotropic
 * streaks and a subtle ordered-Bayer quantised finish. */
function makeCirrusTexture(THREE) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      // Two warped, horizontally combed octave stacks give long wispy streaks.
      const warpA = tileFbm(u, v, 3, 4, 3, 71);
      const warpB = tileFbm(u, v, 5, 6, 3, 193);
      const streaks = tileFbm(u + warpA * 0.16, v + warpB * 0.07, 3, 11, 4, 311);
      const broad = tileFbm(u + warpB * 0.08, v * 1.0 + warpA * 0.06, 2, 4, 3, 541);
      const veils = tileFbm(u * 1.0 + v * 0.3, v * 1.3, 6, 14, 3, 887);
      let density = smoothstep(0.36, 0.79, streaks * 0.62 + broad * 0.25 + veils * 0.23);
      density = density * (0.48 + broad * 0.72);
      // Subtle baked Bayer dithering + 8-level pixel-art quantisation.
      const bayer = (BAYER4[y & 3][x & 3] + 0.5) / 16 - 0.5;
      density = clamp(density + bayer * 0.055, 0, 1);
      density = Math.round(density * 7) / 7;
      const c = Math.round(density * 255);
      const p = (y * size + x) * 4;
      img.data[p] = c;
      img.data[p + 1] = c;
      img.data[p + 2] = c;
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configurePixelTexture(THREE, new THREE.CanvasTexture(canvas));
}

/* 64x64 puffy detail / dither mask sampled across faceted cloud surfaces. */
function makeCloudDetailTexture(THREE) {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const warp = tileFbm(u, v, 4, 4, 2, 47);
      const puffs = tileFbm(u + warp * 0.18, v - warp * 0.12, 5, 5, 3, 101);
      const fine = tileFbm(u, v, 10, 10, 2, 211);
      let detail = smoothstep(0.25, 0.78, puffs * 0.7 + fine * 0.3);
      const bayer = (BAYER4[y & 3][x & 3] + 0.5) / 16 - 0.5;
      detail = clamp(0.18 + detail * 0.82 + bayer * 0.07, 0, 1);
      detail = Math.round(detail * 7) / 7;
      const c = Math.round(detail * 255);
      const p = (y * size + x) * 4;
      img.data[p] = c;
      img.data[p + 1] = c;
      img.data[p + 2] = c;
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configurePixelTexture(THREE, new THREE.CanvasTexture(canvas));
}

/* 64x64 ordered-Bayer lookup texture (4x4 pattern repeated) for the shader. */
function makeDitherTexture(THREE) {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const b = BAYER4[y & 3][x & 3];
      const c = Math.round(((b + 0.5) / 16) * 255);
      const p = (y * size + x) * 4;
      img.data[p] = c;
      img.data[p + 1] = c;
      img.data[p + 2] = c;
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configurePixelTexture(THREE, new THREE.CanvasTexture(canvas));
}

/* ------------------------------------------------------------------ */
/* Low-poly cumulus geometry builder                                   */
/* ------------------------------------------------------------------ */

/* Merge flattened icosahedron puffs into one flat-bottomed faceted geometry.
 * Puffs are cut at y=0 (flat grounded base); each triangle receives an
 * explicit face normal, with clamped base triangles facing down (0,-1,0)
 * so the underbelly takes the cool bounce-light shading path. */
function buildCloudGeometry(THREE, baseIco, puffs) {
  const src = baseIco.attributes.position;
  const positions = [], normals = [], uvs = [];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const raw = [];
  for (let pi = 0; pi < puffs.length; pi++) {
    const p = puffs[pi];
    const cy = Math.cos(p.yaw || 0), sy = Math.sin(p.yaw || 0);
    for (let i = 0; i < src.count; i += 3) {
      const tri = [];
      for (let k = 0; k < 3; k++) {
        const vx = src.getX(i + k), vy = src.getY(i + k), vz = src.getZ(i + k);
        const rx = vx * cy + vz * sy;
        const rz = -vx * sy + vz * cy;
        const x = p.x + rx * p.rx;
        let y = p.y + vy * p.ry;
        const z = p.z + rz * p.rz;
        if (y < 0) y = 0;
        tri.push([x, y, z]);
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }
      raw.push(tri);
    }
  }
  const w = Math.max(maxX - minX, 1e-5), h = Math.max(maxY - minY, 1e-5), d = Math.max(maxZ - minZ, 1e-5);
  for (let t = 0; t < raw.length; t++) {
    const tri = raw[t];
    const ax = tri[1][0] - tri[0][0], ay = tri[1][1] - tri[0][1], az = tri[1][2] - tri[0][2];
    const bx = tri[2][0] - tri[0][0], by = tri[2][1] - tri[0][1], bz = tri[2][2] - tri[0][2];
    let nx = ay * bz - az * by;
    let ny = az * bx - ax * bz;
    let nz = ax * by - ay * bx;
    const len = Math.hypot(nx, ny, nz);
    const flatBottom = tri[0][1] <= 1e-4 && tri[1][1] <= 1e-4 && tri[2][1] <= 1e-4;
    if (flatBottom || len < 1e-7) {
      nx = 0; ny = -1; nz = 0;
    } else {
      nx /= len; ny /= len; nz /= len;
    }
    for (let k = 0; k < 3; k++) {
      const v = tri[k];
      positions.push(v[0], v[1], v[2]);
      normals.push(nx, ny, nz);
      uvs.push((v[0] - minX) / w, (v[1] - minY) / h);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeBoundingSphere();
  geo.userData.cloudWidth = w;
  geo.userData.cloudHeight = h;
  geo.userData.cloudDepth = d;
  geo.userData.triangles = raw.length;
  return geo;
}

/* ------------------------------------------------------------------ */
/* GLSL                                                                */
/* ------------------------------------------------------------------ */

const PSX_FINISH_GLSL = /* glsl */`
  uniform sampler2D uDitherTex;
  uniform float uPSXQuantize;
  uniform float uPSXDither;
  uniform float uColorLevels;
  vec3 psxFinish(vec3 col) {
    col = clamp(col, 0.0, 1.0);
    // Working linear colour -> display sRGB (matches built-in materials).
    col = pow(col, vec3(1.0 / 2.2));
    if (uPSXDither > 0.5 || uPSXQuantize > 0.5) {
      float bayer = texture2D(uDitherTex, gl_FragCoord.xy / 64.0).r;
      if (uPSXQuantize > 0.5) {
        if (uPSXDither > 0.5) col = floor(clamp(col, 0.0, 1.0) * uColorLevels + bayer) / uColorLevels;
        else col = floor(clamp(col, 0.0, 1.0) * uColorLevels + 0.5) / uColorLevels;
      } else {
        col += (bayer - 0.5) / 255.0;
      }
    }
    return clamp(col, 0.0, 1.0);
  }
`;

const SKY_VERT = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uZenithColor;
  uniform vec3 uMidSkyColor;
  uniform float uMidSkyMix;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDiscColor;
  uniform vec3 uSunDirection;
  uniform vec3 uMoonDirection;
  uniform float uGolden;
  uniform float uNight;
  uniform float uStar;
  uniform float uSunPower;
  uniform float uTime;
  uniform float uCoverage;
  varying vec3 vDir;

  ${PSX_FINISH_GLSL}

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y;
    float up = clamp(h, 0.0, 1.0);

    // Wide two-stage horizon -> zenith gradient for coastal haze depth.
    float grad = pow(1.0 - up, 2.3);
    vec3 col = mix(uZenithColor, uHorizonColor, grad);
    // Optional mid-sky band (PS2 sunset haze): deep zenith -> mauve mid -> warm horizon.
    float midBand = clamp(4.0 * grad * (1.0 - grad) * 1.15, 0.0, 1.0);
    col = mix(col, uMidSkyColor, midBand * uMidSkyMix);
    float horizonBand = exp(-max(h, 0.0) * 12.0);
    col = mix(col, uHorizonColor, horizonBand * 0.32);

    // Warm sunset wash toward the sun azimuth + subtle rose-violet anti-solar belt.
    vec2 flatDir = normalize(vec2(dir.x, dir.z) + vec2(1e-5));
    vec2 flatSun = normalize(vec2(uSunDirection.x, uSunDirection.z) + vec2(1e-5));
    float az = max(dot(flatDir, flatSun), 0.0);
    float anti = max(dot(flatDir, -flatSun), 0.0);
    float warm = exp(-max(h, 0.0) * 4.6) * (0.18 + az * az * 0.82);
    col = mix(col, uSunColor, clamp(warm * uGolden * 0.55, 0.0, 0.65));
    col += uHorizonColor * anti * exp(-max(h, 0.0) * 8.0) * uGolden * 0.07;

    // Below the horizon: deep haze / sea tone.
    float below = 1.0 - smoothstep(-0.25, 0.02, h);
    col = mix(col, uGroundColor, below * 0.95);

    // Sun glow + crisp low-poly PSX sun disc.
    vec3 sdir = normalize(uSunDirection);
    float sd = max(dot(dir, sdir), 0.0);
    float sunUp = smoothstep(-0.09, 0.045, sdir.y);
    float dayVis = (1.0 - uNight * 0.82) * sunUp;
    float glow = pow(sd, 6.0) * 0.16 + pow(sd, 28.0) * 0.22 + pow(sd, 120.0) * 0.32;
    col += uSunColor * glow * dayVis * (0.6 + uSunPower * 0.4) * (1.0 - uCoverage * 0.35);
    float disc = smoothstep(0.99955, 0.99982, sd) * sunUp * (1.0 - uNight);
    col = mix(col, uSunDiscColor, disc * (1.0 - uCoverage * 0.45));

    // Moon (opposite the sun) for starry nights.
    vec3 mdir = normalize(uMoonDirection);
    float md = max(dot(dir, mdir), 0.0);
    float moonUp = smoothstep(-0.02, 0.12, mdir.y);
    float moonDisc = smoothstep(0.99962, 0.99986, md) * moonUp * uNight * (1.0 - uCoverage * 0.6);
    col = mix(col, vec3(0.83, 0.88, 0.98), moonDisc);
    col += vec3(0.30, 0.40, 0.62) * pow(md, 18.0) * moonUp * uNight * 0.14;

    // Two layers of crisp pixel stars, faded near the horizon and in cloud.
    if (uStar > 0.01 && h > 0.005) {
      float hfade = smoothstep(0.015, 0.18, h);
      vec3 p1 = dir * 190.0;
      vec3 c1 = floor(p1);
      vec3 f1 = fract(p1) - 0.5;
      float r1 = hash31(c1);
      float s1 = step(0.994, r1) * (1.0 - smoothstep(0.0, 0.38, length(f1)));
      vec3 p2 = dir * 330.0 + vec3(17.0, 5.0, 31.0);
      vec3 c2 = floor(p2);
      vec3 f2 = fract(p2) - 0.5;
      float r2 = hash31(c2 + 9.7);
      float s2 = step(0.996, r2) * (1.0 - smoothstep(0.0, 0.42, length(f2))) * 0.7;
      float twinkle = 0.72 + 0.28 * sin(uTime * 1.7 + r1 * 80.0);
      vec3 starCol = mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.93, 0.8), step(0.997, r1));
      col += starCol * (s1 + s2) * twinkle * uStar * hfade * 1.1;
    }

    gl_FragColor = vec4(psxFinish(col), 1.0);
  }
`;

const CIRRUS_FRAG = /* glsl */`
  precision highp float;
  uniform sampler2D uCirrusTex;
  uniform vec3 uCirrusColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDirection;
  uniform vec2 uWindDirection;
  uniform vec2 uFlowOffset;
  uniform float uCoverage;
  uniform float uGolden;
  uniform float uNight;
  uniform float uCirrusOpacity;
  varying vec3 vDir;

  ${PSX_FINISH_GLSL}

  void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y;
    if (h < -0.015) discard;

    // Spherical azimuth/elevation projection keeps streaks flowing around the
    // dome without the radial pinching of a planar projection. Integer azimuth
    // multipliers preserve a seamless wrap behind the camera.
    float az = atan(dir.x, dir.z) / 6.28318530718; // -0.5 .. 0.5
    float el = clamp(h, 0.0, 1.0);
    vec2 flow = uFlowOffset;
    vec2 uvA = vec2(az * 4.0 + flow.x * 1.6, el * 2.9 + flow.y * 1.6 + 0.13);
    vec2 uvB = vec2(az * 7.0 - flow.x * 1.1 + 0.31, el * 4.6 - flow.y * 2.0 + 0.57);
    float a = texture2D(uCirrusTex, uvA).r;
    float b = texture2D(uCirrusTex, uvB).r;
    float streak = a * 0.68 + b * 0.46;
    float wisp = smoothstep(0.33, 0.82, streak);

    // Distant stratus bank hugging the horizon (wide horizontal bands).
    vec2 bankUv = vec2(az * 2.0 + flow.x * 0.7 + 0.12, el * 1.25 + flow.y * 0.5 + 0.64);
    float bank = texture2D(uCirrusTex, bankUv).r;
    float horizonBank = exp(-max(h, 0.0) * 6.5) * smoothstep(-0.01, 0.045, h);
    float bankMask = smoothstep(0.40, 0.80, bank) * horizonBank;

    float density = clamp(max(wisp, bankMask * 0.95) * (0.28 + uCoverage * 1.05), 0.0, 1.0);
    density *= smoothstep(0.0, 0.055, h);
    // Soften the polar pinwheel directly overhead while keeping mid-sky wisps.
    density *= 1.0 - smoothstep(0.72, 0.98, h) * 0.72;
    if (density < 0.018) discard;

    vec3 sdir = normalize(uSunDirection);
    float towardSun = pow(max(dot(dir, sdir), 0.0), 2.0);
    float sunSide = pow(max(dot(dir, sdir), 0.0), 7.0);
    vec3 col = mix(uCirrusColor, uSunColor, clamp(uGolden * (0.25 + towardSun * 0.7), 0.0, 0.8));
    col += uSunColor * sunSide * (0.10 + uGolden * 0.18);
    col *= mix(0.76, 1.06, smoothstep(0.22, 0.88, a * 0.6 + b * 0.55));

    // Blend smoothly into the horizon haze colour.
    float haze = exp(-max(h, 0.0) * 6.0);
    col = mix(col, uHorizonColor, clamp(haze * 0.9, 0.0, 0.94));
    float alpha = density * uCirrusOpacity * (1.0 - clamp(haze * 0.55, 0.0, 0.55));
    alpha *= (1.0 - uNight * 0.18);
    gl_FragColor = vec4(psxFinish(col), clamp(alpha, 0.0, 0.85));
  }
`;

const CLOUD_VERT = /* glsl */`
  attribute float aSeed;
  attribute float aActive;
  uniform float uTime;
  uniform float uBreathAmplitude;
  uniform vec2 uWindDirection;
  uniform float uWindSpeed;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying float vHeight;
  varying float vSeed;
  varying float vActive;

  void main() {
    vec3 n = normalize(normal);

    // Subtle slow breathing: upper puffs billow outward, flat base stays put.
    float breath = sin(uTime * 0.62 + aSeed * 31.0 + position.x * 2.3 + position.y * 1.9) * 0.62 +
                   sin(uTime * 0.37 + aSeed * 17.0 + position.z * 2.7 - position.y * 1.1) * 0.38;
    float puffMask = smoothstep(0.0, 0.32, position.y);
    vec3 p = position + n * (breath * uBreathAmplitude * puffMask);

    // Light wind shear across the upper crest, tied to wind uniforms.
    float shear = sin(uTime * 0.40 + aSeed * 23.0 + position.y * 2.0) * (0.006 + uWindSpeed * 0.0005);
    p.xz += uWindDirection * (shear * smoothstep(0.10, 1.2, position.y));

    vec4 local = vec4(p, 1.0);
    vec4 world;
    vec3 worldN;
  #ifdef USE_INSTANCING
    world = modelMatrix * instanceMatrix * local;
    worldN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * n);
  #else
    world = modelMatrix * local;
    worldN = normalize(mat3(modelMatrix) * n);
  #endif

    vWorldPos = world.xyz;
    vWorldNormal = worldN;
    vUv = uv;
    vHeight = uv.y;
    vSeed = aSeed;
    vActive = aActive;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const CLOUD_FRAG = /* glsl */`
  precision highp float;
  uniform sampler2D uCloudDetail;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec3 uCloudTop;
  uniform vec3 uCloudBottom;
  uniform vec3 uCloudRim;
  uniform vec3 uHorizonColor;
  uniform float uGolden;
  uniform float uNight;
  uniform float uCoverage;
  uniform float uFadeStart;
  uniform float uFadeEnd;
  uniform float uCloudOpacity;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying float vHeight;
  varying float vSeed;
  varying float vActive;

  ${PSX_FINISH_GLSL}

  void main() {
    if (vActive < 0.01) discard;

    vec3 N = normalize(vWorldNormal);
    vec3 L = normalize(uSunDirection);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndl = dot(N, L);
    float topFace = smoothstep(-0.25, 0.85, N.y);
    float sunTop = clamp(ndl * 0.55 + topFace * 0.55, 0.0, 1.0);

    // Pixel-art puffed detail mask (nearest-filtered 64x64 texture).
    float detail = texture2D(uCloudDetail, vUv * vec2(2.7, 1.7) + vec2(vSeed * 0.63, vSeed * 1.27)).r;

    // Heavy grounded flat-bottom shading: downward normals + low local height.
    float under = clamp((1.0 - smoothstep(-0.55, 0.15, N.y)) * 0.70 +
                        (1.0 - smoothstep(0.0, 0.42, vHeight)) * 0.72, 0.0, 1.0);

    // Top-to-bottom billowy illumination.
    vec3 col = mix(uCloudBottom, uCloudTop, pow(sunTop, 0.72));
    col = mix(col, uCloudBottom, under * 0.86);

    // View-dependent Mie / silver-lining rim, strongest looking toward the sun.
    float towardSun = pow(max(dot(-V, L), 0.0), 2.0);
    col += uCloudBottom * under * towardSun * 0.08;
    col = mix(col, uCloudTop * 1.06 + uSunColor * 0.10, clamp(max(ndl, 0.0) * topFace * 0.55, 0.0, 0.6));
    float fres = pow(1.0 - max(dot(N, V), 0.0), 2.4);
    float rimLight = fres * (0.32 + towardSun * 0.68) * (0.55 + 0.45 * clamp(ndl + 0.35, 0.0, 1.0));
    col += uCloudRim * rimLight * (0.55 + uGolden * 0.45 + uNight * 0.15);
    float backRim = pow(max(dot(-V, L), 0.0), 3.0) * fres;
    col += uSunColor * backRim * (0.22 + uGolden * 0.35);

    // Tactile pixel mottling + slight storm darkening.
    col *= 0.93 + detail * 0.13;
    col *= mix(1.0, 0.86, clamp(uCoverage - 0.55, 0.0, 0.45) * 1.3);

    // Smooth horizon haze and far-distance fade into the sky's horizon colour.
    float dist = length(vWorldPos - cameraPosition);
    float distFade = 1.0 - smoothstep(uFadeStart, uFadeEnd, dist);
    vec3 viewDir = normalize(vWorldPos - cameraPosition);
    float horizon = 1.0 - smoothstep(-0.02, 0.36, viewDir.y);
    horizon = clamp(max(horizon * horizon * 0.85, smoothstep(uFadeStart * 0.78, uFadeEnd, dist)), 0.0, 1.0);
    col = mix(col, uHorizonColor, horizon);

    float alpha = distFade * uCloudOpacity * clamp(vActive, 0.0, 1.0);
    if (alpha < 0.012) discard;
    gl_FragColor = vec4(psxFinish(col), clamp(alpha, 0.0, 1.0));
  }
`;

/* ------------------------------------------------------------------ */
/* PSXCloudSystem                                                      */
/* ------------------------------------------------------------------ */

export class PSXCloudSystem {
  constructor(options = {}) {
    const THREE = options.THREE ||
      (typeof window !== 'undefined' && window.THREE) ||
      (typeof globalThis !== 'undefined' && globalThis.THREE) || null;
    if (!THREE) throw new Error('PSXCloudSystem: THREE is required (pass options.THREE or load three.js globally)');
    this.THREE = THREE;
    this.scene = options.scene || null;

    // ---- tuning ----
    this.skyRadius = Math.max(200, Number(options.skyRadius) || 680);
    this.skySegments = 24;
    this.skyRings = 12;
    this.cloudBoxRadius = Math.max(200, Number(options.cloudBoxRadius) || 760);
    this.cloudFadeStart = options.cloudFadeStart == null ? 500 : Number(options.cloudFadeStart);
    this.cloudFadeEnd = options.cloudFadeEnd == null ? 730 : Number(options.cloudFadeEnd);
    this.cloudAltitudeMin = options.cloudAltitudeMin == null ? 165 : Number(options.cloudAltitudeMin);
    this.cloudAltitudeMax = options.cloudAltitudeMax == null ? 295 : Number(options.cloudAltitudeMax);
    this.cloudsPerArchetype = Math.max(1, Math.round(Number(options.cloudsPerArchetype) || 14));
    this.breathingAmplitude = options.breathingAmplitude == null ? 0.028 : Number(options.breathingAmplitude);
    this.seed = (Number(options.seed) || 0x50535843) >>> 0;

    this.timeOfDay = 0.34;
    this.coverage = clamp(options.coverage == null ? 0.46 : Number(options.coverage), 0, 1);
    this.windSpeed = Math.max(0, options.windSpeed == null ? 5.5 : Number(options.windSpeed));

    const wd = options.windDirection || [0.86, 0.5];
    this.windDirection = new THREE.Vector2(Number(wd[0]) || 0.86, Number(wd[1]) || 0.5);
    if (this.windDirection.lengthSq() < 1e-6) this.windDirection.set(0.86, 0.5);
    this.windDirection.normalize();

    // Configurable retro finish.
    this.psxQuantize = options.psxQuantize !== false;
    this.psxDither = options.psxDither !== false;
    this.colorBits = options.colorBits == null ? 5 : Math.max(2, Math.min(8, Math.round(options.colorBits)));

    this.time = 0;
    this.ready = false;

    // ---- reusable state / public atmosphere colours (working linear space) ----
    this._camPos = new THREE.Vector3();
    this._sunDir = new THREE.Vector3(0.6, 0.65, 0.28).normalize();
    this._moonDir = new THREE.Vector3(-0.6, -0.65, -0.28).normalize();
    this.sunDirection = new THREE.Vector3().copy(this._sunDir);
    this.moonDirection = new THREE.Vector3().copy(this._moonDir);
    this._flowOffset = new THREE.Vector2();
    this._defaultSunDirection();

    this.zenithColor = new THREE.Color();
    this.midSkyColor = new THREE.Color(0, 0, 0);
    this.midSkyMix = 0;
    this.horizonColor = new THREE.Color();
    this.fogColor = this.horizonColor;
    this.groundColor = new THREE.Color();
    this.sunColor = new THREE.Color();
    this.sunDiscColor = new THREE.Color();
    this.cloudTopColor = new THREE.Color();
    this.cloudBottomColor = new THREE.Color();
    this.cloudRimColor = new THREE.Color();
    this.cirrusColor = new THREE.Color();
    // Optional externally driven palette (PS2Pipeline sunset / storm presets).
    // When set, _computeAtmosphereColors() applies it on top of the stock
    // time-of-day + coverage blend; null restores the original look.
    this.paletteOverride = null;

    this.golden = 0;
    this.night = 0;
    this.starAmount = 0;
    this.sunPower = 1;

    // Storm palette anchors (linear working colours): bruised slate-grey
    // cloud bases under a deep navy zenith.
    this._stormZenith = new THREE.Color('#0b1320');
    this._stormHorizon = new THREE.Color('#3d4654');
    this._stormGround = new THREE.Color('#171f2b');
    this._stormSun = new THREE.Color('#c8d0d9');
    this._stormCloudTop = new THREE.Color('#566273');
    this._stormCloudBottom = new THREE.Color('#101824');
    this._stormCirrus = new THREE.Color('#3c4756');

    // Prebuild palette keyframes with working-space colors.
    this._palette = CLOUD_PALETTES.map((key) => {
      const entry = { t: key.t, colors: {}, scalars: {} };
      COLOR_KEYS.forEach((name) => { entry.colors[name] = new THREE.Color(key[name]); });
      SCALAR_KEYS.forEach((name) => { entry.scalars[name] = Number(key[name]) || 0; });
      return entry;
    });
    this._base = { colors: {}, scalars: {} };
    COLOR_KEYS.forEach((name) => { this._base.colors[name] = new THREE.Color(); });
    SCALAR_KEYS.forEach((name) => { this._base.scalars[name] = 0; });
    this._tmpColor = new THREE.Color();

    // Internal resources populated by init().
    this.root = null;
    this.skyMesh = null;
    this.cirrusMesh = null;
    this.cloudBuckets = [];
    this.cloudArchetypes = [];
    this.cloudsTotal = 0;
    this.activeClouds = 0;
    this._materials = [];
    this._geometries = [];
    this._textures = [];
    this.cirrusTex = null;
    this.cloudDetailTex = null;
    this.ditherTex = null;
    this.uniforms = null;
    this._dummy = new THREE.Object3D();

    // Evaluate initial colour state even before init().
    this._setTimeInternal(clamp(Number(options.timeOfDay == null ? 0.34 : options.timeOfDay), 0, 1));
    this._computeAtmosphereColors();

    if (this.scene) this.init();
  }

  /* ------------------------- public API ------------------------- */

  init() {
    if (this.ready) return this;
    if (!this.scene) throw new Error('PSXCloudSystem.init(): pass `scene` in the constructor options');
    const THREE = this.THREE;
    const U = this.uniforms = {
      uTime: { value: 0 },
      uSunDirection: { value: new THREE.Vector3().copy(this.sunDirection) },
      uMoonDirection: { value: new THREE.Vector3().copy(this.moonDirection) },
      uZenithColor: { value: new THREE.Color() },
      uMidSkyColor: { value: new THREE.Color(0, 0, 0) },
      uMidSkyMix: { value: 0 },
      uHorizonColor: { value: new THREE.Color() },
      uGroundColor: { value: new THREE.Color() },
      uSunColor: { value: new THREE.Color() },
      uSunDiscColor: { value: new THREE.Color() },
      uCloudTop: { value: new THREE.Color() },
      uCloudBottom: { value: new THREE.Color() },
      uCloudRim: { value: new THREE.Color() },
      uCirrusColor: { value: new THREE.Color() },
      uGolden: { value: 0 },
      uNight: { value: 0 },
      uStar: { value: 0 },
      uSunPower: { value: 1 },
      uCoverage: { value: this.coverage },
      uWindDirection: { value: new THREE.Vector2().copy(this.windDirection) },
      uWindSpeed: { value: this.windSpeed },
      uFlowOffset: { value: new THREE.Vector2() },
      uBreathAmplitude: { value: this.breathingAmplitude },
      uFadeStart: { value: this.cloudFadeStart },
      uFadeEnd: { value: this.cloudFadeEnd },
      uCirrusOpacity: { value: 0.82 },
      uCloudOpacity: { value: 0.96 },
      uPSXQuantize: { value: this.psxQuantize ? 1 : 0 },
      uPSXDither: { value: this.psxDither ? 1 : 0 },
      uColorLevels: { value: (1 << this.colorBits) - 1 }
    };

    // Procedural pixel-art textures (128 / 64 / 64, nearest, no mipmaps).
    this.cirrusTex = makeCirrusTexture(THREE);
    this.cloudDetailTex = makeCloudDetailTexture(THREE);
    this.ditherTex = makeDitherTexture(THREE);
    this._textures.push(this.cirrusTex, this.cloudDetailTex, this.ditherTex);
    U.uCirrusTex = { value: this.cirrusTex };
    U.uCloudDetail = { value: this.cloudDetailTex };
    U.uDitherTex = { value: this.ditherTex };

    this.root = new THREE.Group();
    this.root.name = 'PSXCloudSystem';

    // ---- 1. Faceted low-poly inverted sky dome (24x12) ----
    const skyGeo = new THREE.SphereGeometry(this.skyRadius, this.skySegments, this.skyRings);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uZenithColor: U.uZenithColor,
        uMidSkyColor: U.uMidSkyColor,
        uMidSkyMix: U.uMidSkyMix,
        uHorizonColor: U.uHorizonColor,
        uGroundColor: U.uGroundColor,
        uSunColor: U.uSunColor,
        uSunDiscColor: U.uSunDiscColor,
        uSunDirection: U.uSunDirection,
        uMoonDirection: U.uMoonDirection,
        uGolden: U.uGolden,
        uNight: U.uNight,
        uStar: U.uStar,
        uSunPower: U.uSunPower,
        uTime: U.uTime,
        uCoverage: U.uCoverage,
        uDitherTex: U.uDitherTex,
        uPSXQuantize: U.uPSXQuantize,
        uPSXDither: U.uPSXDither,
        uColorLevels: U.uColorLevels
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    skyMesh.name = 'PSXCloudSkyDome';
    skyMesh.renderOrder = -1000;
    skyMesh.frustumCulled = false;
    this.root.add(skyMesh);
    this.skyMesh = skyMesh;
    this._geometries.push(skyGeo);
    this._materials.push(skyMat);

    // ---- 2. High-altitude cirrus / stratus curved shell ----
    const cirrusGeo = new THREE.SphereGeometry(
      this.skyRadius * 0.94, 24, 8, 0, Math.PI * 2, 0, Math.PI * 0.58
    );
    const cirrusMat = new THREE.ShaderMaterial({
      uniforms: {
        uCirrusTex: U.uCirrusTex,
        uDitherTex: U.uDitherTex,
        uPSXQuantize: U.uPSXQuantize,
        uPSXDither: U.uPSXDither,
        uColorLevels: U.uColorLevels,
        uCirrusColor: U.uCirrusColor,
        uHorizonColor: U.uHorizonColor,
        uSunColor: U.uSunColor,
        uSunDirection: U.uSunDirection,
        uWindDirection: U.uWindDirection,
        uFlowOffset: U.uFlowOffset,
        uCoverage: U.uCoverage,
        uGolden: U.uGolden,
        uNight: U.uNight,
        uCirrusOpacity: U.uCirrusOpacity
      },
      vertexShader: SKY_VERT,
      fragmentShader: CIRRUS_FRAG,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      fog: false
    });
    const cirrusMesh = new THREE.Mesh(cirrusGeo, cirrusMat);
    cirrusMesh.name = 'PSXCloudCirrusLayer';
    cirrusMesh.renderOrder = -900;
    cirrusMesh.frustumCulled = false;
    this.root.add(cirrusMesh);
    this.cirrusMesh = cirrusMesh;
    this._geometries.push(cirrusGeo);
    this._materials.push(cirrusMat);

    // ---- 3. Low-poly 3D cumulus archetypes (instanced) ----
    const baseIco = new THREE.IcosahedronGeometry(1, 0);
    const mergedIco = baseIco.index ? baseIco.toNonIndexed() : baseIco;
    const cloudMat = new THREE.ShaderMaterial({
      uniforms: {
        uCloudDetail: U.uCloudDetail,
        uDitherTex: U.uDitherTex,
        uPSXQuantize: U.uPSXQuantize,
        uPSXDither: U.uPSXDither,
        uColorLevels: U.uColorLevels,
        uTime: U.uTime,
        uBreathAmplitude: U.uBreathAmplitude,
        uWindDirection: U.uWindDirection,
        uWindSpeed: U.uWindSpeed,
        uSunDirection: U.uSunDirection,
        uSunColor: U.uSunColor,
        uCloudTop: U.uCloudTop,
        uCloudBottom: U.uCloudBottom,
        uCloudRim: U.uCloudRim,
        uHorizonColor: U.uHorizonColor,
        uGolden: U.uGolden,
        uNight: U.uNight,
        uCoverage: U.uCoverage,
        uFadeStart: U.uFadeStart,
        uFadeEnd: U.uFadeEnd,
        uCloudOpacity: U.uCloudOpacity
      },
      vertexShader: CLOUD_VERT,
      fragmentShader: CLOUD_FRAG,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      fog: false
    });
    this._materials.push(cloudMat);

    const rng = mulberry(this.seed);
    const capacity = this.cloudsPerArchetype;
    const box = this.cloudBoxRadius;
    let totalInstances = 0;
    for (let ai = 0; ai < CLOUD_ARCHETYPES.length; ai++) {
      const arch = CLOUD_ARCHETYPES[ai];
      const geo = buildCloudGeometry(THREE, mergedIco, arch.puffs);
      this._geometries.push(geo);
      const seeds = new Float32Array(capacity);
      const active = new Float32Array(capacity);
      const items = [];
      const mesh = new THREE.InstancedMesh(geo, cloudMat, capacity);
      mesh.name = 'PSXCloud_' + arch.name;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.renderOrder = -850;
      for (let i = 0; i < capacity; i++) {
        const rank = (i + 0.5) / capacity;
        const seed = rng();
        seeds[i] = seed;
        active[i] = rank < this.coverage ? 1 : 0;
        const worldWidth = randRange(rng, 68, 152);
        const scale = worldWidth / Math.max(0.001, geo.userData.cloudWidth || 3);
        items.push({
          index: i,
          rank: rank,
          seed: seed,
          x: randRange(rng, -box, box),
          z: randRange(rng, -box, box),
          altitude: randRange(rng, this.cloudAltitudeMin, this.cloudAltitudeMax),
          scale: scale,
          yaw: rng() * Math.PI * 2,
          spin: (rng() - 0.5) * 0.012,
          drift: randRange(rng, 0.72, 1.32),
          bob: randRange(rng, 0.7, 1.8),
          bobPhase: rng() * Math.PI * 2
        });
      }
      const seedAttr = new THREE.InstancedBufferAttribute(seeds, 1);
      const activeAttr = new THREE.InstancedBufferAttribute(active, 1);
      seedAttr.setUsage(THREE.StaticDrawUsage);
      activeAttr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aSeed', seedAttr);
      geo.setAttribute('aActive', activeAttr);
      this.root.add(mesh);
      this.cloudBuckets.push({
        arch: arch.name,
        mesh: mesh,
        items: items,
        activeAttr: activeAttr,
        capacity: capacity,
        activeCount: 0
      });
      this.cloudArchetypes.push({
        name: arch.name,
        triangles: geo.userData.triangles,
        width: geo.userData.cloudWidth,
        height: geo.userData.cloudHeight,
        depth: geo.userData.cloudDepth,
        instances: capacity
      });
      totalInstances += capacity;
    }
    if (mergedIco !== baseIco && mergedIco.dispose) mergedIco.dispose();
    if (baseIco.dispose) baseIco.dispose();
    this.cloudsTotal = totalInstances;

    this.scene.add(this.root);
    this.ready = true;

    // Initial uniform / instance state.
    this._computeAtmosphereColors();
    this._syncUniforms();
    this._updateCloudBuckets(0, true);
    return this;
  }

  update(dt, camera, sunDir) {
    if (!this.ready) return this;
    const step = clamp(Number(dt) || 0, 0, 0.25);
    this.time += step;

    if (camera && camera.position) this._camPos.copy(camera.position);
    if (sunDir) this.sunDirection.copy(sunDir).normalize();
    else this._defaultSunDirection();
    this._moonDir.set(-this.sunDirection.x, -this.sunDirection.y, -this.sunDirection.z).normalize();
    this.moonDirection.copy(this._moonDir);

    // Wind scroll for the high cirrus layer (accumulated so speed changes do not jump).
    const ws = this.windSpeed;
    this._flowOffset.x += this.windDirection.x * ws * step * 0.0014;
    this._flowOffset.y += this.windDirection.y * ws * step * 0.0014;
    if (this._flowOffset.lengthSq() > 100) this._flowOffset.multiplyScalar(0.01);

    this.root.position.copy(this._camPos);
    this._updateCloudBuckets(step, false);

    this._computeAtmosphereColors();
    this._syncUniforms();
    this.uniforms.uTime.value = this.time;
    return this;
  }

  setTimeOfDay(normalizedTime) {
    const n = Number(normalizedTime);
    if (!isFinite(n)) return this;
    this._setTimeInternal(((n % 1) + 1) % 1);
    this._computeAtmosphereColors();
    if (this.ready) this._syncUniforms();
    return this;
  }

  setWeather(coverage, windSpeed, windDirX, windDirZ) {
    if (coverage != null && isFinite(Number(coverage))) {
      this.coverage = clamp(Number(coverage), 0, 1);
    }
    if (windSpeed != null && isFinite(Number(windSpeed))) {
      this.windSpeed = Math.max(0, Number(windSpeed));
    }
    if (windDirX != null && windDirZ != null &&
        isFinite(Number(windDirX)) && isFinite(Number(windDirZ))) {
      this.windDirection.set(Number(windDirX), Number(windDirZ));
      if (this.windDirection.lengthSq() < 1e-6) this.windDirection.set(0.86, 0.5);
      this.windDirection.normalize();
    }
    this._computeAtmosphereColors();
    if (this.ready) this._syncUniforms();
    return this;
  }

  setPSXQuantize(enabled, bits) {
    this.psxQuantize = enabled !== false;
    if (bits != null && isFinite(Number(bits))) {
      this.colorBits = Math.max(2, Math.min(8, Math.round(Number(bits))));
    }
    if (this.ready) this._syncUniforms();
    return this;
  }

  /**
   * Install (or clear with null) an externally driven atmosphere palette.
   * Expected fields (any subset): zenith, horizon, skyMid, skyMidMix, ground,
   * sun, sunDisc, cloudTop, cloudBottom, cloudRim, cirrus (THREE.Color),
   * golden, night, star, sunPower (numbers). Recomputed + uploaded at once.
   */
  setPaletteOverride(palette) {
    this.paletteOverride = palette || null;
    this._computeAtmosphereColors();
    if (this.ready) this._syncUniforms();
    return this;
  }

  setDithering(enabled) {
    this.psxDither = enabled !== false;
    if (this.ready) this._syncUniforms();
    return this;
  }

  dispose() {
    if (this.root && this.root.parent) this.root.parent.remove(this.root);
    for (let i = 0; i < this._geometries.length; i++) {
      if (this._geometries[i] && this._geometries[i].dispose) this._geometries[i].dispose();
    }
    for (let i = 0; i < this._materials.length; i++) {
      if (this._materials[i] && this._materials[i].dispose) this._materials[i].dispose();
    }
    for (let i = 0; i < this._textures.length; i++) {
      if (this._textures[i] && this._textures[i].dispose) this._textures[i].dispose();
    }
    this._geometries.length = 0;
    this._materials.length = 0;
    this._textures.length = 0;
    this.cloudBuckets.length = 0;
    this.cloudArchetypes.length = 0;
    this.root = null;
    this.skyMesh = null;
    this.cirrusMesh = null;
    this.cirrusTex = null;
    this.cloudDetailTex = null;
    this.ditherTex = null;
    this.uniforms = null;
    this.ready = false;
    return this;
  }

  /* ------------------------- internals ------------------------- */

  _defaultSunDirection() {
    const angle = (this.timeOfDay - 0.25) * Math.PI * 2;
    this._sunDir.set(Math.cos(angle) * 190, Math.sin(angle) * 220, 70).normalize();
    this.sunDirection.copy(this._sunDir);
  }

  _setTimeInternal(t) {
    this.timeOfDay = t;
    const keys = this._palette;
    let k = 0;
    while (k < keys.length - 2 && keys[k + 1].t < t) k++;
    const a = keys[k], b = keys[k + 1] || keys[k];
    const span = (b.t - a.t) || 1;
    const f = clamp((t - a.t) / span, 0, 1);
    for (let i = 0; i < COLOR_KEYS.length; i++) {
      const name = COLOR_KEYS[i];
      this._base.colors[name].lerpColors(a.colors[name], b.colors[name], f);
    }
    for (let i = 0; i < SCALAR_KEYS.length; i++) {
      const name = SCALAR_KEYS[i];
      this._base.scalars[name] = lerp(a.scalars[name], b.scalars[name], f);
    }
  }

  _computeAtmosphereColors() {
    const base = this._base;
    const c = base.colors;
    const storm = smoothstep(0.55, 0.95, this.coverage);
    const s = storm;
    this._tmpColor.copy(c.zenith).lerp(this._stormZenith, s * 0.90);
    this.zenithColor.copy(this._tmpColor);
    this._tmpColor.copy(c.horizon).lerp(this._stormHorizon, s * 0.78);
    this.horizonColor.copy(this._tmpColor);
    this._tmpColor.copy(c.ground).lerp(this._stormGround, s * 0.70);
    this.groundColor.copy(this._tmpColor);
    this._tmpColor.copy(c.sun).lerp(this._stormSun, s * 0.55);
    this.sunColor.copy(this._tmpColor);
    this.sunDiscColor.copy(c.sunDisc).lerp(this._stormSun, s * 0.55);
    this._tmpColor.copy(c.cloudTop).lerp(this._stormCloudTop, s * 0.80);
    this.cloudTopColor.copy(this._tmpColor);
    this._tmpColor.copy(c.cloudBottom).lerp(this._stormCloudBottom, s * 0.78);
    this.cloudBottomColor.copy(this._tmpColor);
    this._tmpColor.copy(c.cloudRim).lerp(this._stormSun, s * 0.55);
    this.cloudRimColor.copy(this._tmpColor);
    this._tmpColor.copy(c.cirrus).lerp(this._stormCirrus, s * 0.86);
    this.cirrusColor.copy(this._tmpColor);

    this.golden = base.scalars.golden * (1 - s * 0.62);
    this.night = base.scalars.night;
    this.starAmount = base.scalars.star * (1 - s * 0.85);
    this.sunPower = base.scalars.sunPower * (1 - s * 0.35);

    // Externally driven palette (PS2 sunset haze + storm blend): when present
    // it replaces the whole atmosphere result above. skyMidMix stays 0 for the
    // stock look so the shader's mid-sky band is a no-op unless requested.
    let midMix = 0;
    const o = this.paletteOverride;
    if (o) {
      if (o.zenith) this.zenithColor.copy(o.zenith);
      if (o.horizon) this.horizonColor.copy(o.horizon);
      if (o.skyMid) this.midSkyColor.copy(o.skyMid);
      if (o.ground) this.groundColor.copy(o.ground);
      if (o.sun) this.sunColor.copy(o.sun);
      if (o.sunDisc) this.sunDiscColor.copy(o.sunDisc);
      if (o.cloudTop) this.cloudTopColor.copy(o.cloudTop);
      if (o.cloudBottom) this.cloudBottomColor.copy(o.cloudBottom);
      if (o.cloudRim) this.cloudRimColor.copy(o.cloudRim);
      if (o.cirrus) this.cirrusColor.copy(o.cirrus);
      if (o.golden != null) this.golden = o.golden;
      if (o.night != null) this.night = o.night;
      if (o.star != null) this.starAmount = o.star;
      if (o.sunPower != null) this.sunPower = o.sunPower;
      if (o.skyMidMix != null) midMix = o.skyMidMix;
    }
    this.midSkyMix = midMix;
  }

  _syncUniforms() {
    const U = this.uniforms;
    if (!U) return;
    U.uZenithColor.value.copy(this.zenithColor);
    U.uMidSkyColor.value.copy(this.midSkyColor);
    U.uMidSkyMix.value = this.midSkyMix || 0;
    U.uHorizonColor.value.copy(this.horizonColor);
    U.uGroundColor.value.copy(this.groundColor);
    U.uSunColor.value.copy(this.sunColor);
    U.uSunDiscColor.value.copy(this.sunDiscColor);
    U.uCloudTop.value.copy(this.cloudTopColor);
    U.uCloudBottom.value.copy(this.cloudBottomColor);
    U.uCloudRim.value.copy(this.cloudRimColor);
    U.uCirrusColor.value.copy(this.cirrusColor);
    U.uGolden.value = this.golden;
    U.uNight.value = this.night;
    U.uStar.value = this.starAmount;
    U.uSunPower.value = this.sunPower;
    U.uCoverage.value = this.coverage;
    U.uWindDirection.value.copy(this.windDirection);
    U.uWindSpeed.value = this.windSpeed;
    U.uFlowOffset.value.copy(this._flowOffset);
    U.uSunDirection.value.copy(this.sunDirection);
    U.uMoonDirection.value.copy(this.moonDirection);
    U.uBreathAmplitude.value = this.breathingAmplitude;
    U.uFadeStart.value = this.cloudFadeStart;
    U.uFadeEnd.value = this.cloudFadeEnd;
    U.uPSXQuantize.value = this.psxQuantize ? 1 : 0;
    U.uPSXDither.value = this.psxDither ? 1 : 0;
    U.uColorLevels.value = (1 << this.colorBits) - 1;
  }

  _updateCloudBuckets(dt, snapActive) {
    const r = this.cloudBoxRadius;
    const wind = this.windDirection;
    const driftSpeed = this.windSpeed;
    const dummy = this._dummy;
    const smooth = dt > 0 ? 1 - Math.exp(-2.4 * dt) : 1;
    let activeTotal = 0;
    for (let bi = 0; bi < this.cloudBuckets.length; bi++) {
      const bucket = this.cloudBuckets[bi];
      const mesh = bucket.mesh;
      const items = bucket.items;
      const activeArr = bucket.activeAttr.array;
      let bucketActive = 0;
      for (let i = 0; i < items.length; i++) {
        const c = items[i];
        const drift = wind.x * driftSpeed * dt * c.drift;
        const driftZ = wind.y * driftSpeed * dt * c.drift;
        c.x += drift;
        c.z += driftZ;
        if (c.x > r) c.x -= 2 * r; else if (c.x < -r) c.x += 2 * r;
        if (c.z > r) c.z -= 2 * r; else if (c.z < -r) c.z += 2 * r;
        const y = c.altitude + Math.sin(this.time * 0.08 + c.bobPhase) * c.bob;
        dummy.position.set(c.x, y, c.z);
        dummy.rotation.set(0, c.yaw + this.time * c.spin, 0);
        dummy.scale.setScalar(c.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(c.index, dummy.matrix);

        const want = c.rank < this.coverage ? 1 : 0;
        const cur = activeArr[c.index];
        const next = snapActive ? want : cur + (want - cur) * smooth;
        activeArr[c.index] = next;
        if (want) bucketActive++;
        if (next > 0.01) activeTotal++;
      }
      bucket.activeCount = bucketActive;
      mesh.instanceMatrix.needsUpdate = true;
      bucket.activeAttr.needsUpdate = true;
    }
    this.activeClouds = activeTotal;
  }
}

export default PSXCloudSystem;
