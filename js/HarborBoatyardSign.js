/* HarborBoatyardSign.js
 * Standalone low-poly PSX roadside / rooftop sign prop:
 * "HARBOR BOATYARD & MARINA" on two timber posts with upward floodlights.
 */
import * as THREE from 'three';

function canvasTexture(canvas) {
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

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function fitFont(g, text, maxSize, maxWidth, weight, family) {
  let size = maxSize;
  while (size > 8) {
    g.font = (weight || '900') + ' ' + size + 'px ' + family;
    if (g.measureText(text).width <= maxWidth) break;
    size--;
  }
  g.font = (weight || '900') + ' ' + size + 'px ' + family;
  return size;
}

function createSignTexture() {
  const c = makeCanvas(256, 128);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;

  // Horizontal dark navy painted planks.
  g.fillStyle = '#162c46';
  g.fillRect(0, 0, 256, 128);
  let seed = 9271;
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const h = (seed >>> 9) & 15;
      if (h < 3) {
        g.fillStyle = h === 0 ? 'rgba(38,66,98,0.42)' : 'rgba(11,24,40,0.34)';
        g.fillRect(x, y, 2, 2);
      }
    }
  }
  // Plank seams: horizontal boards with staggered vertical butt joints.
  g.fillStyle = '#102035';
  [32, 64, 96].forEach(function (y) { g.fillRect(0, y, 256, 1); });
  g.fillRect(68, 0, 1, 32);
  g.fillRect(188, 0, 1, 32);
  g.fillRect(34, 32, 1, 32);
  g.fillRect(142, 32, 1, 32);
  g.fillRect(228, 32, 1, 32);
  g.fillRect(84, 64, 1, 32);
  g.fillRect(196, 64, 1, 32);
  g.fillRect(42, 96, 1, 32);
  g.fillRect(154, 96, 1, 32);
  // Subtle light weather scuffs.
  g.fillStyle = 'rgba(86,112,136,0.16)';
  for (let i = 0; i < 26; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % 242;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = 12 + (seed % 104);
    g.fillRect(x, y, 3 + (i % 8), 1);
  }

  // Crisp 3px off-white inner border inset 8px.
  g.fillStyle = '#e8e6df';
  g.fillRect(8, 8, 240, 3);
  g.fillRect(8, 117, 240, 3);
  g.fillRect(8, 8, 3, 112);
  g.fillRect(245, 8, 3, 112);

  // Top line: bold condensed yellow-gold block letters.
  const family = '"Arial Narrow", Impact, "DejaVu Sans Condensed", "Liberation Sans Narrow", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#0b1728';
  fitFont(g, 'HARBOR BOATYARD', 34, 222, '900', family);
  g.fillText('HARBOR BOATYARD', 129, 42);
  g.fillStyle = '#e5b53b';
  g.fillText('HARBOR BOATYARD', 128, 41);

  // Bottom line: white block lettering with anchor on the right.
  g.fillStyle = '#0b1728';
  fitFont(g, '& MARINA', 30, 130, '900', family);
  g.fillText('& MARINA', 88, 91);
  g.fillStyle = '#f2f0e8';
  g.fillText('& MARINA', 87, 90);

  // Crisp pixel-art anchor: white body + gold ring.
  g.strokeStyle = '#e5b53b';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(207, 74, 4, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = '#f2f0e8';
  g.lineWidth = 3;
  g.lineCap = 'butt';
  g.beginPath();
  g.moveTo(207, 79);
  g.lineTo(207, 108);
  g.moveTo(197, 86);
  g.lineTo(217, 86);
  g.stroke();
  g.beginPath();
  g.arc(207, 96, 13, Math.PI * 0.12, Math.PI * 0.88);
  g.stroke();
  g.beginPath();
  g.moveTo(194.5, 99);
  g.lineTo(189, 94);
  g.moveTo(219.5, 99);
  g.lineTo(225, 94);
  g.stroke();
  // Small gold accent band at the anchor's base.
  g.fillStyle = '#e5b53b';
  g.fillRect(201, 104, 12, 2);

  return canvasTexture(c);
}

function createWoodTexture() {
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#6f5033';
  g.fillRect(0, 0, 64, 64);
  let seed = 4813;
  for (let i = 0; i < 520; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed & 63;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed & 63;
    const kind = (seed >>> 8) % 7;
    if (kind === 0) g.fillStyle = 'rgba(43,29,18,0.48)';
    else if (kind === 1) g.fillStyle = 'rgba(145,111,73,0.44)';
    else if (kind === 2) g.fillStyle = 'rgba(102,101,94,0.32)';
    else g.fillStyle = 'rgba(80,56,35,0.36)';
    g.fillRect(x, y, 1, 1 + ((seed >>> 4) % 4));
  }
  // Long vertical weathered grain lines.
  g.fillStyle = 'rgba(45,31,20,0.55)';
  [7, 19, 31, 46, 57].forEach(function (x) { g.fillRect(x, 0, 1, 64); });
  g.fillStyle = 'rgba(157,124,84,0.38)';
  [11, 24, 39, 52].forEach(function (x) { g.fillRect(x, 0, 1, 64); });
  // Knots.
  g.strokeStyle = 'rgba(48,33,21,0.7)';
  g.lineWidth = 2;
  g.beginPath(); g.arc(33, 18, 4, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(17, 49, 3, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#5a3d26';
  g.fillRect(32, 17, 2, 2);
  return canvasTexture(c);
}

function createMetalTexture() {
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#4b5258';
  g.fillRect(0, 0, 64, 64);
  let seed = 6131;
  for (let i = 0; i < 420; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed & 63;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed & 63;
    const kind = (seed >>> 7) % 6;
    if (kind === 0) g.fillStyle = 'rgba(29,34,37,0.55)';
    else if (kind === 1) g.fillStyle = 'rgba(128,137,141,0.4)';
    else if (kind === 2) g.fillStyle = 'rgba(92,73,54,0.34)';
    else g.fillStyle = 'rgba(76,84,88,0.32)';
    g.fillRect(x, y, 1 + (kind === 0 ? 2 : 0), 1);
  }
  g.fillStyle = 'rgba(22,26,29,0.55)';
  g.fillRect(0, 21, 64, 1);
  g.fillRect(0, 43, 64, 1);
  g.fillStyle = 'rgba(144,152,156,0.3)';
  g.fillRect(0, 22, 64, 1);
  g.fillStyle = 'rgba(28,32,35,0.75)';
  [[8, 8], [54, 8], [8, 54], [54, 54]].forEach(function (p) {
    g.fillRect(p[0], p[1], 2, 2);
  });
  return canvasTexture(c);
}

function createConeTexture() {
  const c = makeCanvas(32, 64);
  const g = c.getContext('2d');
  g.clearRect(0, 0, 32, 64);
  const grad = g.createLinearGradient(0, 64, 0, 0);
  grad.addColorStop(0, 'rgba(255,234,180,0.92)');
  grad.addColorStop(0.4, 'rgba(255,211,135,0.48)');
  grad.addColorStop(1, 'rgba(255,190,105,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 64);
  return canvasTexture(c);
}

function createConeGeometry() {
  const geo = new THREE.BufferGeometry();
  const wBottom = 0.26, wTop = 1.18, h = 1.78;
  const pos = new Float32Array([
    -wBottom * 0.5, 0, 0,
     wBottom * 0.5, 0, 0,
     wTop * 0.5, h, 0,
    -wTop * 0.5, h, 0
  ]);
  const uv = new Float32Array([
    0, 0, 1, 0, 1, 1, 0, 1
  ]);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.computeVertexNormals();
  return geo;
}

function boxMesh(parent, w, h, d, mat, x, y, z, name) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (name) m.name = name;
  parent.add(m);
  return m;
}

export function createHarborBoatyardSign(options = {}) {
  const group = new THREE.Group();
  group.name = options.name || 'HarborBoatyardMarinaSign';

  const signTex = createSignTexture();
  const woodTex = createWoodTexture();
  const metalTex = createMetalTexture();
  const coneTex = createConeTexture();

  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true
  });
  woodMat.name = 'harborSignWeatheredWood';

  const metalMat = new THREE.MeshStandardMaterial({
    map: metalTex,
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true
  });
  metalMat.name = 'harborSignGalvanizedMetal';

  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissiveMap: signTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0,
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true
  });
  signMat.name = 'harborSignPaintedFace';

  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a3,
    emissive: new THREE.Color(0xffcc66),
    emissiveIntensity: 0,
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true,
    side: THREE.DoubleSide
  });
  lensMat.name = 'harborSignFloodLens';

  /* ---------- two timber posts + stepped caps ---------- */
  const postMatLocal = woodMat;
  const leftPost = boxMesh(group, 0.32, 3.6, 0.32, postMatLocal,
    -1.75, 1.8, 0, 'HarborBoatyardPostLeft');
  const rightPost = boxMesh(group, 0.32, 3.6, 0.32, postMatLocal,
    1.75, 1.8, 0, 'HarborBoatyardPostRight');
  boxMesh(group, 0.36, 0.14, 0.36, postMatLocal,
    -1.75, 3.62, 0, 'HarborBoatyardPostCapLeft');
  boxMesh(group, 0.36, 0.14, 0.36, postMatLocal,
    1.75, 3.62, 0, 'HarborBoatyardPostCapRight');

  /* ---------- outer wood frame + recessed sign face ---------- */
  boxMesh(group, 4.6, 2.1, 0.24, woodMat, 0, 2.35, 0.08,
    'HarborBoatyardOuterFrame');
  const facePanel = boxMesh(group, 4.28, 1.78, 0.04, signMat, 0, 2.35, 0.19,
    'HarborBoatyardSignFace');

  /* ---------- floodlight brackets, housings, lenses ---------- */
  function addFloodlight(side) {
    const x = side * 0.95;
    // Forward L-arm to z = 0.42 and vertical riser.
    boxMesh(group, 0.08, 0.08, 0.42, metalMat, x, 1.22, 0.21,
      'HarborBoatyardLampArm');
    boxMesh(group, 0.08, 0.18, 0.08, metalMat, x, 1.30, 0.42,
      'HarborBoatyardLampRiser');
    const head = new THREE.Group();
    head.name = 'HarborBoatyardFloodlightHead';
    head.position.set(x, 1.38, 0.44);
    head.rotation.x = -0.45;
    group.add(head);
    boxMesh(head, 0.36, 0.16, 0.24, metalMat, 0, 0, 0,
      'HarborBoatyardLampHousing');
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.10), lensMat);
    lens.position.set(0, 0, 0.123);
    lens.name = 'HarborBoatyardLampLens';
    head.add(lens);
    return lens;
  }
  const lenses = [addFloodlight(-1), addFloodlight(1)];

  /* ---------- two warm SpotLights aimed at the sign face ---------- */
  const spotLights = [];
  [-1, 1].forEach(function (side) {
    const light = new THREE.SpotLight(0xffd27d, 0, 5.5,
      Math.PI / 3.2, 0.65, 1.5);
    light.name = 'HarborBoatyardFloodlight';
    light.position.set(side * 0.95, 1.44, 0.48);
    light.castShadow = false;
    const target = new THREE.Object3D();
    target.name = 'HarborBoatyardFloodTarget';
    target.position.set(side * 0.85, 2.45, 0.21);
    group.add(target);
    light.target = target;
    group.add(light);
    spotLights.push(light);
  });

  /* ---------- additive upward light-cone wash planes ---------- */
  const coneGeo = createConeGeometry();
  const coneMat = new THREE.MeshBasicMaterial({
    map: coneTex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.22,
    side: THREE.DoubleSide,
    toneMapped: false
  });
  coneMat.name = 'harborSignLightCone';
  const conePlanes = [];
  [-1, 1].forEach(function (side) {
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.name = 'HarborBoatyardLightCone';
    cone.position.set(side * 0.95, 1.38, 0.225);
    cone.renderOrder = 4;
    cone.visible = false;
    group.add(cone);
    conePlanes.push(cone);
  });

  /* ---------- optional wireframe debug helpers ---------- */
  let debugEnabled = options.debugColliders === true;
  const debugGroup = new THREE.Group();
  debugGroup.name = 'HarborBoatyardDebugColliders';
  group.add(debugGroup);
  [leftPost, rightPost].forEach(function (post, i) {
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(0.36, 3.6, 0.36)),
      new THREE.LineBasicMaterial({ color: 0x39ff88 })
    );
    edges.position.copy(post.position);
    edges.name = 'HarborBoatyardDebugPost' + i;
    edges.visible = debugEnabled;
    debugGroup.add(edges);
  });

  /* ---------- world-space post colliders ---------- */
  const colliders = [new THREE.Box3(), new THREE.Box3()];
  const colliderPosts = [leftPost, rightPost];
  const _corner = new THREE.Vector3();
  function updateColliders() {
    group.updateWorldMatrix(true, true);
    for (let i = 0; i < colliderPosts.length; i++) {
      const post = colliderPosts[i];
      const box = new THREE.Box3();
      for (let dx = -0.18; dx <= 0.18; dx += 0.36) {
        for (let dy = -1.8; dy <= 1.8; dy += 3.6) {
          for (let dz = -0.18; dz <= 0.18; dz += 0.36) {
            _corner.set(dx, dy, dz).applyMatrix4(post.matrixWorld);
            box.expandByPoint(_corner);
          }
        }
      }
      colliders[i].copy(box);
    }
    return colliders;
  }

  /* ---------- day/night controller ---------- */
  function setNightMode(isNight, twilightFactor = 1.0) {
    const night = !!isNight;
    const tw = Math.max(0, Math.min(1, Number(twilightFactor)));
    const lit = night ? tw : 0;
    spotLights.forEach(function (l) { l.intensity = 6.5 * lit; });
    lenses.forEach(function (lens) { lens.material.emissiveIntensity = 1.8 * lit; });
    signMat.emissiveIntensity = 0.28 * lit;
    conePlanes.forEach(function (c) { c.visible = night; });
    coneMat.opacity = 0.22 * lit;
    group.userData.nightMode = night;
    group.userData.twilightFactor = tw;
  }

  /* ---------- placement transform ---------- */
  const pos = options.position || { x: 0, y: 0, z: 0 };
  if (Array.isArray(pos)) {
    group.position.set(Number(pos[0]) || 0, Number(pos[1]) || 0, Number(pos[2]) || 0);
  } else {
    group.position.set(Number(pos.x) || 0, Number(pos.y) || 0, Number(pos.z) || 0);
  }
  group.rotation.y = Number(options.rotationY) || 0;
  const scale = Number(options.scale);
  if (isFinite(scale) && scale > 0) group.scale.setScalar(scale);

  const textures = [signTex, woodTex, metalTex, coneTex];
  function dispose() {
    const geos = new Set();
    const mats = new Set();
    group.traverse(function (o) {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) {
        const list = Array.isArray(o.material) ? o.material : [o.material];
        list.forEach(function (m) { mats.add(m); });
      }
    });
    geos.forEach(function (g) { g.dispose(); });
    mats.forEach(function (m) { m.dispose(); });
    textures.forEach(function (t) { if (t && t.dispose) t.dispose(); });
    if (group.parent) group.parent.remove(group);
  }

  group.userData.colliders = colliders;
  group.userData.updateColliders = updateColliders;
  group.userData.setNightMode = setNightMode;
  group.userData.setDebugColliders = function (enabled) {
    debugEnabled = !!enabled;
    debugGroup.children.forEach(function (c) { c.visible = debugEnabled; });
  };
  group.userData.dispose = dispose;
  group.userData.posts = { left: leftPost, right: rightPost };
  group.userData.signMaterial = signMat;
  group.userData.lensMaterial = lensMat;
  group.userData.coneMaterial = coneMat;
  group.userData.conePlanes = conePlanes;
  group.userData.spotLights = spotLights;
  group.userData.facePanel = facePanel;
  group.userData.textures = { sign: signTex, wood: woodTex, metal: metalTex, cone: coneTex };

  updateColliders();
  setNightMode(options.isNight === true, 1);
  return group;
}

export default createHarborBoatyardSign;
