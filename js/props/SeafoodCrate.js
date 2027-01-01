/* SeafoodCrate.js
 * Reusable low-poly PSX harbor seafood shipping crate.
 * Standard "three" import only.
 */
import * as THREE from 'three';

const DEFAULTS = { width: 1.2, height: 0.75, depth: 0.85, frame: 0.08 };

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function pixelTexture(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function drawWoodBase(g, w, h, slats, seedStart) {
  const tones = ['#8f6338', '#9b6f42', '#855b33', '#a07446'];
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#8b6037';
  g.fillRect(0, 0, w, h);
  const band = h / slats;
  let seed = seedStart || 7811;
  function rnd() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let s = 0; s < slats; s++) {
    const y0 = Math.floor(s * band), y1 = Math.floor((s + 1) * band);
    g.fillStyle = tones[(s + (seedStart || 0)) % tones.length];
    g.fillRect(0, y0, w, y1 - y0);
    // Horizontal pixel grain streaks.
    for (let i = 0; i < 90; i++) {
      const gx = (rnd() * w) | 0;
      const gy = y0 + ((rnd() * Math.max(1, y1 - y0)) | 0);
      const len = 2 + ((rnd() * 16) | 0);
      const dark = rnd() < 0.55;
      g.fillStyle = dark ? 'rgba(63,40,21,0.34)' : 'rgba(203,164,111,0.24)';
      g.fillRect(gx, gy, len, 1);
    }
    // Knot / darker pixel cluster.
    if (rnd() < 0.45) {
      const kx = 12 + ((rnd() * (w - 24)) | 0);
      const ky = y0 + 4 + ((rnd() * Math.max(2, y1 - y0 - 8)) | 0);
      g.fillStyle = 'rgba(76,48,25,0.55)';
      g.fillRect(kx, ky, 4, 2);
      g.fillRect(kx + 1, ky - 1, 2, 4);
    }
    // Dark groove seam under each slat.
    if (s > 0) {
      g.fillStyle = 'rgba(43,27,14,0.82)';
      g.fillRect(0, y0, w, 2);
      g.fillStyle = 'rgba(205,170,118,0.25)';
      g.fillRect(0, y0 + 2, w, 1);
    }
  }
  g.fillStyle = 'rgba(44,27,14,0.85)';
  g.fillRect(0, 0, w, 2);
  g.fillRect(0, h - 2, w, 2);
  g.fillRect(0, 0, 2, h);
  g.fillRect(w - 2, 0, 2, h);
}

function drawCornerNails(g, w, h) {
  const spots = [
    [8, 8], [w - 11, 8], [8, h - 11], [w - 11, h - 11],
    [8, 23], [w - 11, 23], [8, h - 26], [w - 11, h - 26]
  ];
  for (const p of spots) {
    g.fillStyle = 'rgba(35,32,28,0.95)';
    g.fillRect(p[0], p[1], 3, 3);
    g.fillStyle = 'rgba(154,124,86,0.55)';
    g.fillRect(p[0], p[1], 1, 1);
  }
}

function stenciledPanelTexture() {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  drawWoodBase(g, 128, 128, 4, 2141);
  drawCornerNails(g, 128, 128);

  // Distressed stencil block lettering painted over the middle planks.
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(26,42,48,0.82)';
  g.font = '900 13px "Arial Narrow", "DejaVu Sans Condensed", Impact, sans-serif';
  g.fillText('FRESH SEAFOOD', 64, 53);
  g.font = '900 10px "Arial Narrow", "DejaVu Sans Condensed", Impact, sans-serif';
  g.fillText('REFRIGERATE', 64, 74);
  // Stencil bridges / worn patches break the ink like a real stencil.
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = 'rgba(155,111,66,0.72)';
  for (let x = 14; x < 116; x += 20) g.fillRect(x, 44, 2, 36);
  let seed = 9973;
  for (let i = 0; i < 120; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = (seed >>> 8) % 128;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = 44 + ((seed >>> 8) % 36);
    if (x > 13 && x < 115) {
      g.fillStyle = (i % 3 === 0) ? 'rgba(144,99,56,0.75)' : 'rgba(50,31,17,0.32)';
      g.fillRect(x, y, 1 + (i % 2), 1);
    }
  }
  g.restore();
  return pixelTexture(c);
}

function plainSlatTexture() {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  drawWoodBase(g, 128, 128, 4, 3187);
  drawCornerNails(g, 128, 128);
  return pixelTexture(c);
}

let _stencilTex = null, _plainTex = null;
let _stencilMat = null, _plainMat = null, _grooveMat = null;

function materials() {
  if (_plainMat) return { front: _stencilMat, plain: _plainMat, groove: _grooveMat };
  _stencilTex = stenciledPanelTexture();
  _plainTex = plainSlatTexture();
  _stencilMat = new THREE.MeshStandardMaterial({
    map: _stencilTex, color: 0xffffff, roughness: 0.95, metalness: 0.0,
    flatShading: true, name: 'SeafoodCrateStencil'
  });
  _plainMat = new THREE.MeshStandardMaterial({
    map: _plainTex, color: 0xffffff, roughness: 0.95, metalness: 0.0,
    flatShading: true, name: 'SeafoodCrateSlats'
  });
  _grooveMat = new THREE.MeshLambertMaterial({
    color: 0x3d2918, flatShading: true, name: 'SeafoodCrateGroove'
  });
  return { front: _stencilMat, plain: _plainMat, groove: _grooveMat };
}

function addBox(parent, w, h, d, mat, x, y, z, name) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (name) mesh.name = name;
  parent.add(mesh);
  return mesh;
}

export function createSeafoodCrate(options = {}) {
  const w = Number(options.width) > 0.4 ? Number(options.width) : DEFAULTS.width;
  const h = Number(options.height) > 0.3 ? Number(options.height) : DEFAULTS.height;
  const d = Number(options.depth) > 0.3 ? Number(options.depth) : DEFAULTS.depth;
  const fr = Math.min(DEFAULTS.frame, w * 0.1, h * 0.14, d * 0.12);
  const group = new THREE.Group();
  group.name = options.name || 'SeafoodCrate';
  const M = materials();

  const coreW = Math.max(0.2, w - fr * 2.3), coreH = Math.max(0.15, h - fr * 2.3), coreD = Math.max(0.2, d - fr * 2.3);
  const core = addBox(group, coreW, coreH, coreD, M.plain, 0, h * 0.5, 0, 'CrateRecessedCore');
  core.castShadow = true;

  // Front and back stenciled marine panels sit slightly outside the recessed
  // wood core so the raised perimeter frame reads clearly in 3D.
  const faceY = h * 0.5;
  const front = new THREE.Mesh(new THREE.PlaneGeometry(coreW, coreH), M.front);
  front.position.set(0, faceY, coreD * 0.5 + 0.006);
  front.castShadow = true; front.receiveShadow = true;
  front.name = 'CrateStenciledFront';
  group.add(front);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(coreW, coreH), M.front);
  back.position.set(0, faceY, -coreD * 0.5 - 0.006);
  back.rotation.y = Math.PI;
  back.castShadow = true; back.receiveShadow = true;
  back.name = 'CrateStenciledBack';
  group.add(back);

  // Raised perimeter frame trim: top/bottom rails along X and Z, plus chunky
  // vertical corner posts. Every rail is exact fr thickness and flush with
  // the outer bounding dimensions.
  const zFrame = d * 0.5 - fr * 0.5;
  const xFrame = w * 0.5 - fr * 0.5;
  const yTop = h - fr * 0.5, yBot = fr * 0.5;
  [yTop, yBot].forEach(function (y) {
    [zFrame, -zFrame].forEach(function (z) {
      addBox(group, w, fr, fr, M.plain, 0, y, z, 'CrateFrameRailX');
    });
    [xFrame, -xFrame].forEach(function (x) {
      addBox(group, fr, fr, Math.max(0.1, d - fr * 2), M.plain, x, y, 0, 'CrateFrameRailZ');
    });
  });
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) {
    addBox(group, fr, Math.max(0.1, h - fr * 2), fr, M.plain,
      s[0] * xFrame, h * 0.5, s[1] * zFrame, 'CrateCornerPost');
  });

  // Subtle physical groove seams: 4 horizontal slats on front/back/sides and
  // 3 planks across the top lid.
  const grooveT = 0.012;
  for (let i = 1; i < 4; i++) {
    const y = h * (i / 4);
    [coreD * 0.5 + 0.012, -coreD * 0.5 - 0.012].forEach(function (z) {
      addBox(group, coreW, grooveT, 0.012, M.groove, 0, y, z, 'CratePanelGroove');
    });
    [coreW * 0.5 + 0.012, -coreW * 0.5 - 0.012].forEach(function (x) {
      addBox(group, grooveT, grooveT, coreD, M.groove, x, y, 0, 'CrateSideGroove');
    });
  }
  [-0.4, 0.4].forEach(function (f) {
    addBox(group, grooveT, 0.012, coreD, M.groove, w * f, h - fr * 1.15 + 0.004, 0, 'CrateLidPlankSeam');
  });

  // A couple of iron handle/strap plates on the side for silhouette detail,
  // inset so the default outer bounding dimensions stay 1.2 x 0.75 x 0.85 m.
  const strapMat = new THREE.MeshLambertMaterial({ color: 0x3b3e40, flatShading: true });
  [-1, 1].forEach(function (side) {
    const strap = addBox(group, 0.028, 0.11, 0.26, strapMat,
      side * (w * 0.5 - 0.02), h * 0.62, 0, 'CrateSideStrap');
    strap.castShadow = true;
  });

  // Crates are static dock dressing; leave their meshes batchable by the
  // StaticBatcher instead of forcing one draw call per plank/strap.
  group.userData.width = w;
  group.userData.height = h;
  group.userData.depth = d;
  group.userData.collider = new THREE.Box3(
    new THREE.Vector3(-w * 0.5, 0, -d * 0.5),
    new THREE.Vector3(w * 0.5, h, d * 0.5)
  );
  group.userData.getWorldCollider = function () {
    group.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(group);
  };
  group.userData.dynamicProp = true;
  group.userData.batchableRoot = true;
  return group;
}

function seededJitter(seed) {
  let s = (seed >>> 0) || 12345;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createSeafoodCrateCluster(options = {}) {
  const count = Math.max(1, Math.min(4, Math.round(Number(options.count) || 3)));
  const stacked = options.stacked !== false;
  const w = Number(options.width) > 0.4 ? Number(options.width) : DEFAULTS.width;
  const h = Number(options.height) > 0.3 ? Number(options.height) : DEFAULTS.height;
  const d = Number(options.depth) > 0.3 ? Number(options.depth) : DEFAULTS.depth;
  const rand = seededJitter(options.seed || 7331);
  const group = new THREE.Group();
  group.name = options.name || 'SeafoodCrateCluster';
  const crates = [];
  const layout = [
    [-w * 0.52, 0, 0.02],
    [w * 0.52, 0, -0.04],
    [0.02, 0, d * 0.78],
    [0.0, 0, -d * 0.76]
  ];
  for (let i = 0; i < count; i++) {
    const p = layout[i];
    const crate = createSeafoodCrate({ width: w, height: h, depth: d });
    crate.position.set(
      p[0] + (rand() - 0.5) * 0.08,
      0,
      p[2] + (rand() - 0.5) * 0.08
    );
    crate.rotation.y = (rand() - 0.5) * 0.30;
    group.add(crate);
    crates.push(crate);
  }
  if (stacked && count >= 2 && options.stack !== false) {
    const top = createSeafoodCrate({ width: w, height: h, depth: d });
    top.position.set((rand() - 0.5) * 0.10, h * 0.985, (rand() - 0.5) * 0.08);
    top.rotation.y = (rand() - 0.5) * 0.42 + 0.08;
    group.add(top);
    crates.push(top);
  }
  group.userData.crates = crates;
  group.userData.colliders = crates.map(function (c) { return c.userData.collider; });

  if (options.position) {
    if (Array.isArray(options.position)) group.position.fromArray(options.position);
    else group.position.set(Number(options.position.x) || 0, Number(options.position.y) || 0, Number(options.position.z) || 0);
  } else if (options.x != null || options.z != null) {
    group.position.set(Number(options.x) || 0, Number(options.y) || 0, Number(options.z) || 0);
  }
  if (options.rotationY != null) group.rotation.y = Number(options.rotationY) || 0;
  group.updateMatrixWorld(true);

  if (options.register !== false && typeof window !== 'undefined') {
    const CC = window.CC = window.CC || {};
    CC.World = CC.World || {};
    const obstacles = CC.World.obstacles || (CC.World.obstacles = []);
    crates.forEach(function (crate) {
      const worldBox = new THREE.Box3().setFromObject(crate);
      const center = worldBox.getCenter(new THREE.Vector3());
      const size = worldBox.getSize(new THREE.Vector3());
      const radius = Math.max(size.x, size.z) * 0.44;
      let exists = false;
      for (let i = 0; i < obstacles.length; i++) {
        const o = obstacles[i];
        if (o && o.type === 'seafood_crate' && Math.hypot(o.x - center.x, o.z - center.z) < 0.15) {
          exists = true; break;
        }
      }
      if (!exists) {
        obstacles.push({
          x: center.x, z: center.z, r: radius, y0: worldBox.min.y, y1: worldBox.max.y,
          type: 'seafood_crate', crate: true
        });
      }
    });
  }
  group.userData.dynamicProp = true;
  group.userData.batchableRoot = true;
  return group;
}

export default createSeafoodCrate;
