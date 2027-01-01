/* HandTruck.js
 * Reusable low-poly PSX industrial hand truck / dolly, optionally loaded with
 * a SeafoodCrate. Standard "three" import only.
 */
import * as THREE from 'three';
import { createSeafoodCrate } from './SeafoodCrate.js';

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
  tex.needsUpdate = true;
  return tex;
}

function seeded(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function blueGrayMetalTexture() {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const rand = seeded(9143);
  g.fillStyle = '#617684';
  g.fillRect(0, 0, 128, 128);
  // Pixelated faded/chipped industrial slate-blue paint.
  for (let i = 0; i < 520; i++) {
    const x = (rand() * 128) | 0, y = (rand() * 128) | 0;
    const k = rand();
    g.fillStyle = k < 0.35 ? 'rgba(43,59,73,0.55)'
      : k < 0.7 ? 'rgba(132,154,168,0.34)' : 'rgba(78,86,92,0.46)';
    g.fillRect(x, y, 1 + ((rand() * 3) | 0), 1 + ((rand() * 2) | 0));
  }
  // Rust patches.
  for (let p = 0; p < 11; p++) {
    const cx = (rand() * 128) | 0, cy = (rand() * 128) | 0;
    const r = 2 + ((rand() * 5) | 0);
    for (let i = 0; i < 28; i++) {
      const x = cx + Math.round((rand() - 0.5) * r * 2);
      const y = cy + Math.round((rand() - 0.5) * r * 2);
      g.fillStyle = rand() < 0.5 ? 'rgba(126,62,32,0.75)' : 'rgba(164,86,43,0.62)';
      g.fillRect((x + 128) % 128, (y + 128) % 128, 1 + ((rand() * 2) | 0), 1);
    }
  }
  // Bare-metal edge scratches.
  for (let i = 0; i < 30; i++) {
    const x = (rand() * 128) | 0, y = (rand() * 128) | 0;
    const len = 3 + ((rand() * 13) | 0);
    g.fillStyle = 'rgba(185,196,201,0.55)';
    g.fillRect(x, y, len, 1);
  }
  // Rivet dots in two rows.
  for (let y = 14; y < 128; y += 46) {
    for (let x = 12; x < 128; x += 34) {
      g.fillStyle = 'rgba(27,35,43,0.85)';
      g.fillRect(x, y, 3, 3);
      g.fillStyle = 'rgba(170,184,194,0.55)';
      g.fillRect(x, y, 1, 1);
    }
  }
  return pixelTexture(c);
}

function darkSteelTexture() {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const rand = seeded(5189);
  g.fillStyle = '#43494e';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 600; i++) {
    const x = (rand() * 128) | 0, y = (rand() * 128) | 0;
    const k = rand();
    g.fillStyle = k < 0.4 ? 'rgba(30,34,37,0.5)'
      : k < 0.75 ? 'rgba(96,104,109,0.35)' : 'rgba(66,57,48,0.45)';
    g.fillRect(x, y, 1 + ((rand() * 2) | 0), 1);
  }
  // Grime bands and bright scrape marks.
  for (let i = 0; i < 24; i++) {
    g.fillStyle = 'rgba(150,158,161,0.46)';
    g.fillRect((rand() * 128) | 0, (rand() * 128) | 0, 7 + ((rand() * 16) | 0), 1);
  }
  // Bolt heads at corners and mid edges.
  [[10, 10], [116, 10], [10, 115], [116, 115], [64, 10], [64, 115], [10, 64], [116, 64]].forEach(function (p) {
    g.fillStyle = '#1e2326';
    g.fillRect(p[0], p[1], 6, 6);
    g.fillStyle = '#8e989d';
    g.fillRect(p[0] + 1, p[1] + 1, 3, 2);
  });
  return pixelTexture(c);
}

function wheelTexture() {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const rand = seeded(2771);
  g.fillStyle = '#202326';
  g.fillRect(0, 0, 128, 128);
  // Pixelated dark rubber tread blocks around the tire face.
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      g.fillStyle = ((x + y) / 8) % 2 ? '#2d3236' : '#181b1d';
      g.fillRect(x + 1, y + 1, 6, 6);
    }
  }
  for (let i = 0; i < 230; i++) {
    g.fillStyle = rand() < 0.5 ? 'rgba(83,89,92,0.45)' : 'rgba(9,11,12,0.55)';
    g.fillRect((rand() * 128) | 0, (rand() * 128) | 0, 1 + ((rand() * 2) | 0), 1);
  }
  // Painted gray octagonal inner rim + lug nut dots.
  g.fillStyle = '#aab0b3';
  g.fillRect(26, 26, 76, 76);
  g.clearRect(38, 38, 52, 52);
  g.fillStyle = '#8d9396';
  g.fillRect(38, 38, 52, 52);
  g.fillStyle = '#4c5358';
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    const x = 64 + Math.round(Math.cos(a) * 16) - 2;
    const y = 64 + Math.round(Math.sin(a) * 16) - 2;
    g.fillRect(x, y, 4, 4);
  }
  g.fillStyle = '#60686d';
  g.fillRect(59, 59, 10, 10);
  return pixelTexture(c);
}

let _mats = null;
function getMats() {
  if (_mats) return _mats;
  const blueTex = blueGrayMetalTexture();
  const steelTex = darkSteelTexture();
  const tireTex = wheelTexture();
  _mats = {
    frame: new THREE.MeshStandardMaterial({
      map: blueTex, color: 0xffffff, roughness: 0.9, metalness: 0.15,
      flatShading: true, name: 'HandTruckBlueGrayMetal'
    }),
    darkSteel: new THREE.MeshStandardMaterial({
      map: steelTex, color: 0xffffff, roughness: 0.9, metalness: 0.18,
      flatShading: true, name: 'HandTruckToePlateSteel'
    }),
    tire: new THREE.MeshStandardMaterial({
      map: tireTex, color: 0xffffff, roughness: 0.92, metalness: 0.05,
      flatShading: true, name: 'HandTruckTire'
    }),
    hub: new THREE.MeshStandardMaterial({
      map: tireTex, color: 0xdfe4e7, roughness: 0.72, metalness: 0.35,
      flatShading: true, name: 'HandTruckHub'
    }),
    rubber: new THREE.MeshLambertMaterial({ color: 0x24282b, flatShading: true }),
    chrome: new THREE.MeshLambertMaterial({ color: 0xbfc6ca, flatShading: true })
  };
  return _mats;
}

function addBox(parent, w, h, d, mat, x, y, z, rx, ry, rz, name) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x || 0, y || 0, z || 0);
  if (rx || ry || rz) mesh.rotation.set(rx || 0, ry || 0, rz || 0);
  mesh.castShadow = true; mesh.receiveShadow = true;
  if (name) mesh.name = name;
  parent.add(mesh);
  return mesh;
}

function addBeam(parent, a, b, radius, mat, sides, name) {
  const av = new THREE.Vector3(a[0], a[1], a[2]);
  const bv = new THREE.Vector3(b[0], b[1], b[2]);
  const dir = bv.clone().sub(av);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, sides || 6), mat);
  mesh.position.copy(av).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true; mesh.receiveShadow = true;
  if (name) mesh.name = name;
  parent.add(mesh);
  return mesh;
}

export function createHandTruck(options = {}) {
  const loaded = !!options.loaded;
  const tiltAngle = loaded
    ? (options.tiltAngle == null ? 0.42 : Math.max(0, Math.min(0.75, Number(options.tiltAngle) || 0)))
    : 0;
  const crateScale = options.crateScale != null ? Number(options.crateScale) : 0.55;
  const group = new THREE.Group();
  group.name = options.name || (loaded ? 'LoadedHandTruck' : 'HandTruck');
  const M = getMats();

  // Rear axle pivot: everything tilts around this axle for the loaded variant.
  const axleY = 0.16, axleZ = -0.08;
  const tilt = new THREE.Group();
  tilt.name = 'HandTruckTilt';
  tilt.position.set(0, axleY, axleZ);
  tilt.rotation.x = -tiltAngle;
  group.add(tilt);

  // Two chunky octagonal wheels on a steel axle.
  const wheelMat = M.tire;
  [-0.225, 0.225].forEach(function (x) {
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.085, 8), wheelMat);
    tire.rotation.z = Math.PI / 2;
    tire.position.set(x, 0, 0);
    tire.castShadow = true; tire.receiveShadow = true;
    tire.name = 'HandTruckTire';
    tilt.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.092, 8), M.hub);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(x, 0, 0);
    hub.castShadow = true;
    hub.name = 'HandTruckHub';
    tilt.add(hub);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.102, 6), M.chrome);
    cap.rotation.z = Math.PI / 2;
    cap.position.set(x, 0, 0);
    cap.name = 'HandTruckAxleCap';
    tilt.add(cap);
  });
  addBeam(tilt, [-0.26, 0, 0], [0.26, 0, 0], 0.032, M.darkSteel, 6, 'HandTruckAxle');

  // Low-poly side frame rails: straight lower uprights + angled top handles.
  const railX = 0.205;
  [-railX, railX].forEach(function (x) {
    addBeam(tilt, [x, -0.07, -0.02], [x, 0.72, -0.02], 0.030, M.frame, 6, 'HandTruckSideRail');
    addBeam(tilt, [x, 0.72, -0.02], [x, 0.98, -0.16], 0.030, M.frame, 6, 'HandTruckUpperRail');
    // Dark rubber push-grip sleeves on the angled upper handles.
    addBeam(tilt, [x, 0.985, -0.162], [x, 1.045, -0.195], 0.042, M.rubber, 6, 'HandTruckGrip');
  });

  // Horizontal flat steel crossbars + central spine.
  [0.03, 0.38, 0.68].forEach(function (y) {
    addBox(tilt, 0.43, 0.045, 0.035, M.darkSteel, 0, y, -0.058, 0, 0, 0, 'HandTruckCrossbar');
  });
  addBox(tilt, 0.042, 0.78, 0.032, M.darkSteel, 0, 0.35, -0.045, 0, 0, 0, 'HandTruckSpine');

  // Angled rear axle support struts.
  [-0.17, 0.17].forEach(function (x) {
    addBeam(tilt, [x, 0.20, -0.015], [x, 0.02, 0.02], 0.023, M.darkSteel, 6, 'HandTruckAxleStrut');
    addBeam(tilt, [x, 0.20, -0.06], [x, 0.0, -0.005], 0.022, M.darkSteel, 6, 'HandTruckAxleStrut');
  });

  // L-shaped dark steel toe plate projecting forward at the bottom.
  const toeY = 0.055 - axleY; // top surface ~0.055 m above ground when upright
  addBox(tilt, 0.46, 0.035, 0.33, M.darkSteel,
    0, toeY - 0.0175, 0.145, 0, 0, 0, 'HandTruckToePlate');
  addBox(tilt, 0.46, 0.105, 0.035, M.darkSteel,
    0, toeY + 0.035, -0.005, 0, 0, 0, 'HandTruckToeBackLip');
  [-0.195, 0.195].forEach(function (x) {
    addBox(tilt, 0.035, 0.07, 0.23, M.darkSteel,
      x, toeY + 0.025, 0.16, 0, 0, 0, 'HandTruckToeSideLip');
  });
  // Corner rivet / bolt details on the toe plate.
  [[-0.18, 0.035], [0.18, 0.035], [-0.18, 0.27], [0.18, 0.27]].forEach(function (p) {
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.045, 6), M.chrome);
    bolt.position.set(p[0], toeY + 0.006, p[1]);
    bolt.name = 'HandTruckToeBolt';
    bolt.castShadow = true;
    tilt.add(bolt);
  });

  if (loaded) {
    const crate = createSeafoodCrate();
    const cs = Math.max(0.25, Math.min(1.0, crateScale));
    crate.scale.setScalar(cs);
    // Scale-normalized crate dimensions are placed snugly on the toe plate,
    // leaning against the frame crossbars.
    const ch = crate.userData.height * cs;
    const cd = crate.userData.depth * cs;
    const cw = crate.userData.width * cs;
    crate.position.set(0, toeY + 0.004, 0.17 + cd * 0.02);
    crate.name = 'HandTruckLoadedSeafoodCrate';
    // If the scaled crate is wider than the frame, keep it centered; the
    // default 0.55 scale is intentionally snug against the rails.
    void cw;
    tilt.add(crate);
    group.userData.loadedCrate = crate;
    group.userData.crateHeight = ch;
  }

  // Dock hand trucks are static props; allow their meshes to be merged.
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  group.userData.collider = box.clone();
  group.userData.getWorldCollider = function () {
    group.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(group);
  };
  group.userData.tiltAngle = tiltAngle;
  group.userData.loaded = loaded;
  group.userData.dynamicProp = true;
  group.userData.batchableRoot = true;
  return group;
}

export default createHandTruck;
