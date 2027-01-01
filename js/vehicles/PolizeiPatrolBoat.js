/* PolizeiPatrolBoat.js
 * Low-poly PSX German police harbor patrol boat with procedural textures,
 * buoyancy, wake foam, radar arch, strobes and bow searchlight.
 * Standard "three" import only.
 */
import * as THREE from 'three';
import { PolizeiBoatAudio } from '../audio/PolizeiAudio.js';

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

function cabinTexture() {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const rand = seeded(4421);
  g.fillStyle = '#e6ebee';
  g.fillRect(0, 0, 128, 128);
  // Subtle salt-spray weathering on white marine paint.
  for (let i = 0; i < 420; i++) {
    const x = (rand() * 128) | 0, y = (rand() * 128) | 0;
    g.fillStyle = rand() < 0.55 ? 'rgba(160,177,186,0.35)' : 'rgba(255,255,255,0.4)';
    g.fillRect(x, y, 1 + ((rand() * 2) | 0), 1);
  }
  g.fillStyle = 'rgba(74,94,108,0.55)';
  for (let y = 18; y < 128; y += 34) g.fillRect(0, y, 128, 1);
  for (let x = 12; x < 128; x += 42) g.fillRect(x, 0, 1, 128);
  g.fillStyle = 'rgba(50,64,74,0.75)';
  for (let y = 8; y < 128; y += 22) {
    for (let x = 6; x < 128; x += 19) g.fillRect(x, y, 2, 2);
  }
  // Bold blocky dark-blue POLIZEI on both sides.
  g.fillStyle = '#1e3a5f';
  g.font = '900 22px "Arial Black", "DejaVu Sans Condensed", Impact, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('POLIZEI', 64, 62);
  g.fillStyle = '#1e3a5f';
  g.fillRect(8, 84, 112, 4);
  g.fillRect(8, 40, 112, 3);
  return pixelTexture(c);
}

function hullTexture() {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const rand = seeded(7753);
  g.fillStyle = '#1e3a5f';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 620; i++) {
    const x = (rand() * 128) | 0, y = (rand() * 128) | 0;
    g.fillStyle = rand() < 0.5 ? 'rgba(12,26,43,0.55)' : 'rgba(56,88,124,0.35)';
    g.fillRect(x, y, 1 + ((rand() * 2) | 0), 1);
  }
  // Crisp white trim band + rivets + scuffed rubber fender stripe.
  g.fillStyle = '#eef3f5';
  g.fillRect(0, 30, 128, 10);
  g.fillStyle = '#b6c4cb';
  g.fillRect(0, 41, 128, 2);
  g.fillStyle = 'rgba(9,17,28,0.75)';
  for (let y = 10; y < 128; y += 21) {
    for (let x = 8; x < 128; x += 23) {
      g.fillRect(x, y, 2, 2);
      g.fillStyle = 'rgba(140,163,181,0.55)';
      g.fillRect(x, y, 1, 1);
      g.fillStyle = 'rgba(9,17,28,0.75)';
    }
  }
  // Black rubber fender bumper striping with scuffs.
  g.fillStyle = '#1b1d1f';
  g.fillRect(0, 78, 128, 23);
  for (let i = 0; i < 110; i++) {
    g.fillStyle = rand() < 0.5 ? 'rgba(64,68,70,0.55)' : 'rgba(7,8,9,0.7)';
    g.fillRect((rand() * 128) | 0, 78 + ((rand() * 23) | 0), 1 + ((rand() * 5) | 0), 1);
  }
  return pixelTexture(c);
}

function deckMotorTexture() {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const rand = seeded(5887);
  g.fillStyle = '#646b70';
  g.fillRect(0, 0, 128, 128);
  // Non-slip deck grid.
  g.fillStyle = 'rgba(42,47,51,0.55)';
  for (let y = 0; y < 128; y += 8) g.fillRect(0, y, 128, 1);
  for (let x = 0; x < 128; x += 8) g.fillRect(x, 0, 1, 128);
  for (let i = 0; i < 380; i++) {
    g.fillStyle = rand() < 0.5 ? 'rgba(125,134,139,0.4)' : 'rgba(41,45,48,0.45)';
    g.fillRect((rand() * 128) | 0, (rand() * 128) | 0, 1 + ((rand() * 2) | 0), 1);
  }
  // Gunmetal outboard cowling panel + warning decal.
  g.fillStyle = '#3c4347';
  g.fillRect(8, 84, 112, 34);
  g.fillStyle = '#1c2022';
  g.fillRect(14, 90, 14, 22);
  g.fillStyle = '#d9c23b';
  g.fillRect(66, 92, 22, 15);
  g.fillStyle = '#1e3a5f';
  g.fillRect(69, 95, 16, 9);
  g.fillStyle = 'rgba(15,18,20,0.85)';
  for (let x = 18; x < 120; x += 26) {
    g.fillRect(x, 116, 2, 2);
    g.fillRect(x, 88, 2, 2);
  }
  return pixelTexture(c);
}

let _tex = null;
function getTextures() {
  if (_tex) return _tex;
  _tex = {
    cabin: cabinTexture(),
    hull: hullTexture(),
    deck: deckMotorTexture()
  };
  return _tex;
}

let _mats = null;
function getMaterials() {
  if (_mats) return _mats;
  const T = getTextures();
  _mats = {
    hull: new THREE.MeshStandardMaterial({
      map: T.hull, color: 0xffffff, roughness: 0.85, metalness: 0.15,
      flatShading: true, name: 'PolizeiBoatHull'
    }),
    hullBlue: new THREE.MeshStandardMaterial({
      color: 0x1e3a5f, roughness: 0.85, metalness: 0.15, flatShading: true,
      name: 'PolizeiBoatDeepBlue'
    }),
    cabin: new THREE.MeshStandardMaterial({
      map: T.cabin, color: 0xffffff, roughness: 0.85, metalness: 0.1,
      flatShading: true, name: 'PolizeiBoatCabinLivery'
    }),
    cabinWhite: new THREE.MeshStandardMaterial({
      color: 0xe4e9ec, roughness: 0.85, metalness: 0.1, flatShading: true,
      name: 'PolizeiBoatCabinWhite'
    }),
    deck: new THREE.MeshStandardMaterial({
      map: T.deck, color: 0xffffff, roughness: 0.88, metalness: 0.12,
      flatShading: true, name: 'PolizeiBoatDeck'
    }),
    glass: new THREE.MeshStandardMaterial({
      color: 0x27323a, emissive: 0x0b1217, emissiveIntensity: 0.3,
      roughness: 0.3, metalness: 0.22, flatShading: true,
      name: 'PolizeiBoatGlass'
    }),
    rubber: new THREE.MeshLambertMaterial({ color: 0x1c1f21, flatShading: true }),
    metal: new THREE.MeshStandardMaterial({
      color: 0x9aa3a9, roughness: 0.72, metalness: 0.3, flatShading: true,
      name: 'PolizeiBoatMetal'
    }),
    darkMetal: new THREE.MeshStandardMaterial({
      color: 0x343a3e, roughness: 0.82, metalness: 0.25, flatShading: true,
      name: 'PolizeiBoatDarkMetal'
    }),
    motor: new THREE.MeshStandardMaterial({
      map: T.deck, color: 0xffffff, roughness: 0.85, metalness: 0.18,
      flatShading: true, name: 'PolizeiBoatOutboard'
    }),
    leftStrobeMat: new THREE.MeshStandardMaterial({
      color: 0x2e7fe8, emissive: 0x2a7ee8, emissiveIntensity: 0,
      transparent: true, opacity: 0.92, roughness: 0.25, flatShading: true
    }),
    rightStrobeMat: new THREE.MeshStandardMaterial({
      color: 0x2e7fe8, emissive: 0x2a7ee8, emissiveIntensity: 0,
      transparent: true, opacity: 0.92, roughness: 0.25, flatShading: true
    }),
    lens: new THREE.MeshStandardMaterial({
      color: 0xfff4d4, emissive: 0xfff0c0, emissiveIntensity: 1.5,
      roughness: 0.22, metalness: 0.05, flatShading: true
    }),
    cone: new THREE.MeshBasicMaterial({
      color: 0xe8f3ff, transparent: true, opacity: 0.08,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false
    }),
    foam: new THREE.MeshBasicMaterial({
      color: 0xf1f7fa, transparent: true, opacity: 0.68, depthWrite: false
    })
  };
  return _mats;
}

function addBox(parent, w, h, d, mat, x, y, z, rx, ry, rz, name) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x || 0, y || 0, z || 0);
  if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
  m.castShadow = true; m.receiveShadow = true;
  if (name) m.name = name;
  parent.add(m);
  return m;
}

function addCyl(parent, rt, rb, h, seg, mat, x, y, z, rx, ry, rz, name) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x || 0, y || 0, z || 0);
  if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
  m.castShadow = true; m.receiveShadow = true;
  if (name) m.name = name;
  parent.add(m);
  return m;
}

function addBeam(parent, a, b, radius, mat, sides, name) {
  const av = new THREE.Vector3(a[0], a[1], a[2]);
  const bv = new THREE.Vector3(b[0], b[1], b[2]);
  const dir = bv.clone().sub(av);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, sides || 6), mat);
  m.position.copy(av).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true; m.receiveShadow = true;
  if (name) m.name = name;
  parent.add(m);
  return m;
}

function bodyCollider(root, skipName) {
  const box = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse(function (o) {
    if (!o.isMesh || !o.geometry) return;
    if (o.name === skipName) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (!o.geometry.boundingBox) return;
    const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
    box.union(b);
  });
  return box;
}

function buildVHullGeometry() {
  // Cross-sections along Z: stern -3.1, mid 0, bow 3.6. Each has keel, chine
  // and gunwale points. Built as faceted PSX triangles.
  function section(z, wGun, wChine, yGun, yChine, yKeel) {
    return {
      z: z,
      keel: [0, yKeel, z],
      cL: [-wChine, yChine, z], cR: [wChine, yChine, z],
      gL: [-wGun, yGun, z], gR: [wGun, yGun, z]
    };
  }
  const secs = [
    section(-3.1, 1.02, 0.84, 0.42, -0.12, -0.58),
    section(0.0, 1.12, 0.92, 0.46, -0.12, -0.66),
    section(1.9, 1.0, 0.78, 0.46, -0.10, -0.62),
    section(3.55, 0.16, 0.10, 0.42, 0.05, 0.0)
  ];
  const pos = [], uv = [];
  function tri(a, b, c) {
    const pts = [a, b, c];
    for (let i = 0; i < 3; i++) {
      pos.push(pts[i][0], pts[i][1], pts[i][2]);
      uv.push(pts[i][2] / 3.2 + 0.5, (pts[i][1] + 0.7) * 0.7);
    }
  }
  for (let i = 0; i < secs.length - 1; i++) {
    const a = secs[i], b = secs[i + 1];
    // Port hull side.
    tri(a.keel, a.cL, b.cL);
    tri(a.keel, b.cL, b.keel);
    tri(a.cL, a.gL, b.gL);
    tri(a.cL, b.gL, b.cL);
    // Starboard hull side.
    tri(a.keel, b.cR, a.cR);
    tri(a.keel, b.keel, b.cR);
    tri(a.cR, b.cR, b.gR);
    tri(a.cR, b.gR, a.gR);
  }
  // Stern transom.
  const s = secs[0];
  tri(s.keel, s.cR, s.gR); tri(s.keel, s.gR, s.gL); tri(s.keel, s.gL, s.cL);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function createPropeller(M) {
  const g = new THREE.Group();
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.16, 6), M.darkMetal);
  hub.rotation.x = Math.PI / 2;
  g.add(hub);
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.34, 0.035), M.metal);
    blade.position.set(Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0);
    blade.rotation.z = a - Math.PI / 2;
    blade.castShadow = true;
    g.add(blade);
  }
  return g;
}

export function createPolizeiPatrolBoat(options = {}) {
  const M = getMaterials();
  const group = new THREE.Group();
  group.name = options.name || 'PolizeiPatrolBoat';
  const body = new THREE.Group();
  body.name = 'PolizeiPatrolBoatBody';
  group.add(body);

  const hull = new THREE.Mesh(buildVHullGeometry(), M.hull);
  hull.name = 'PolizeiPatrolBoatVHull';
  hull.castShadow = true; hull.receiveShadow = true;
  body.add(hull);
  // Deck plate with non-slip texture.
  addBox(body, 2.05, 0.08, 6.2, M.deck, 0, 0.40, 0.0, 0, 0, 0, 'PolizeiPatrolBoatDeck');
  // Crisp white sheer stripe along both gunwales.
  [-1, 1].forEach(function (side) {
    const stripe = addBox(body, 0.075, 0.08, 6.2, M.cabinWhite,
      side * 1.06, 0.45, 0.15, 0, 0, 0, 'PolizeiPatrolBoatSheerStripe');
    stripe.castShadow = false;
    // Black rubber fender bumpers running along both gunwales.
    for (let k = 0; k < 5; k++) {
      const z = -2.45 + k * 1.24;
      const x = side * (1.13 - Math.max(0, (z - 1.4)) * 0.14);
      const fender = addCyl(body, 0.095, 0.095, 1.05, 6, M.rubber,
        x, 0.34, z, Math.PI / 2, 0, 0, 'PolizeiPatrolBoatFender');
      fender.castShadow = true;
    }
  });
  // Low-poly bow railing tubes.
  [-1, 1].forEach(function (side) {
    addBeam(body, [side * 0.92, 0.46, 1.35], [side * 0.92, 0.88, 1.45], 0.028, M.metal, 6, 'PolizeiBowRailPost');
    addBeam(body, [side * 0.92, 0.88, 1.45], [side * 0.6, 0.88, 2.45], 0.028, M.metal, 6, 'PolizeiBowRail');
    addBeam(body, [side * 0.6, 0.88, 2.45], [side * 0.14, 0.88, 3.15], 0.028, M.metal, 6, 'PolizeiBowRailTip');
    addBeam(body, [side * 0.6, 0.46, 2.45], [side * 0.6, 0.88, 2.45], 0.026, M.metal, 6, 'PolizeiBowRailMidPost');
  });

  // Angular white wheelhouse cabin with side windows and sliding rear door.
  addBox(body, 1.62, 1.18, 2.55, M.cabinWhite, 0, 1.02, 0.2, 0, 0, 0, 'PolizeiBoatWheelhouse');
  // Livery side panels with POLIZEI lettering both sides.
  [-1, 1].forEach(function (side) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(2.28, 0.72), M.cabin);
    p.position.set(side * 0.815, 0.94, 0.18);
    p.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    p.name = 'PolizeiBoatCabinLiveryPanel';
    body.add(p);
    // Side cabin windows.
    addBox(body, 0.05, 0.34, 0.52, M.glass, side * 0.825, 1.30, 0.72, 0, 0, 0, 'PolizeiBoatSideWindow');
    addBox(body, 0.05, 0.32, 0.42, M.glass, side * 0.825, 1.29, -0.48, 0, 0, 0, 'PolizeiBoatRearWindow');
    addBox(body, 0.06, 0.36, 0.08, M.cabinWhite, side * 0.825, 1.29, 0.15, 0, 0, 0, 'PolizeiBoatWindowPillar');
  });
  // Forward sloped dark-gray windshield.
  addBox(body, 1.32, 0.48, 0.08, M.glass, 0, 1.32, 1.48, -0.34, 0, 0, 'PolizeiBoatWindshield');
  addBox(body, 1.46, 0.12, 0.16, M.cabinWhite, 0, 1.58, 1.36, 0, 0, 0, 'PolizeiBoatRoofBrow');
  // Rear sliding cabin door.
  addBox(body, 0.56, 0.86, 0.06, M.darkMetal, 0.12, 0.99, -1.10, 0, 0, 0, 'PolizeiBoatRearDoor');
  addBox(body, 0.18, 0.36, 0.065, M.glass, 0.12, 1.22, -1.11, 0, 0, 0, 'PolizeiBoatDoorWindow');
  addBox(body, 0.42, 0.06, 0.08, M.metal, 0.12, 1.49, -1.08, 0, 0, 0, 'PolizeiBoatDoorRail');
  addBox(body, 1.72, 0.11, 2.75, M.cabinWhite, 0, 1.63, 0.18, 0, 0, 0, 'PolizeiBoatCabinRoof');

  // Rooftop radar arch with rotating scanner bar, mast + dual blue strobes.
  [-1, 1].forEach(function (side) {
    addBeam(body, [side * 0.62, 1.66, 0.15], [side * 0.48, 2.17, -0.05], 0.045, M.cabinWhite, 6, 'PolizeiRadarArchLeg');
  });
  addBox(body, 1.1, 0.09, 0.12, M.cabinWhite, 0, 2.19, -0.05, 0, 0, 0, 'PolizeiRadarArchCrossbar');
  const radarBar = new THREE.Group();
  radarBar.name = 'PolizeiBoatRadarBar';
  radarBar.position.set(0, 2.30, -0.05);
  const scanner = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.11, 0.17), M.cabinWhite);
  scanner.castShadow = true;
  radarBar.add(scanner);
  const scannerHub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.14, 6), M.darkMetal);
  radarBar.add(scannerHub);
  body.add(radarBar);
  addCyl(body, 0.035, 0.045, 0.70, 6, M.metal, 0.36, 2.24, -0.38, 0, 0, 0, 'PolizeiBoatMastAntenna');
  addBox(body, 0.34, 0.04, 0.05, M.metal, 0.36, 2.35, -0.38, 0, 0, 0, 'PolizeiBoatAntennaCrossbar');
  const leftStrobeMat = M.leftStrobeMat.clone();
  const rightStrobeMat = M.rightStrobeMat.clone();
  const leftStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.62), leftStrobeMat);
  leftStrobe.position.set(-0.42, 2.23, -0.02);
  leftStrobe.name = 'PolizeiBoatLeftStrobe';
  body.add(leftStrobe);
  const rightStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.62), rightStrobeMat);
  rightStrobe.position.set(0.42, 2.23, -0.02);
  rightStrobe.name = 'PolizeiBoatRightStrobe';
  body.add(rightStrobe);
  const strobeLight = new THREE.PointLight(0x2a7ee8, 0, 20, 2);
  strobeLight.position.set(0, 2.32, 0);
  body.add(strobeLight);

  // Bow searchlight gimbal + SpotLight + additive cone.
  const searchlightGimbal = new THREE.Group();
  searchlightGimbal.name = 'PolizeiBoatSearchlightGimbal';
  searchlightGimbal.position.set(0, 0.86, 2.35);
  searchlightGimbal.rotation.x = 0.22;
  body.add(searchlightGimbal);
  addCyl(body, 0.10, 0.13, 0.28, 6, M.metal, 0, 0.64, 2.35, 0, 0, 0, 'PolizeiBoatSearchlightPedestal');
  addCyl(searchlightGimbal, 0.15, 0.17, 0.30, 8, M.darkMetal, 0, 0, 0.03, Math.PI / 2, 0, 0, 'PolizeiBoatSearchlightHousing');
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.035, 8), M.lens);
  lens.rotation.x = Math.PI / 2;
  lens.position.z = 0.20;
  lens.name = 'PolizeiBoatSearchlightLens';
  searchlightGimbal.add(lens);
  const searchlightSpot = new THREE.SpotLight(0xfff2cc, 0, 130, 0.46, 0.56, 1.2);
  searchlightSpot.position.set(0, 0, 0.22);
  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(0, 0, 12);
  searchlightGimbal.add(spotTarget);
  searchlightSpot.target = spotTarget;
  searchlightGimbal.add(searchlightSpot);
  const coneLength = 16;
  const searchlightCone = new THREE.Mesh(new THREE.ConeGeometry(3.1, coneLength, 9, 1, true), M.cone);
  searchlightCone.rotation.x = -Math.PI / 2;
  searchlightCone.position.z = coneLength * 0.5;
  searchlightCone.name = 'PolizeiBoatSearchlightCone';
  searchlightGimbal.add(searchlightCone);

  // Twin stern outboard motors with lower units and 3-blade propellers.
  let leftProp = null, rightProp = null;
  [-1, 1].forEach(function (side) {
    const mx = side * 0.50;
    addBox(body, 0.36, 0.52, 0.58, M.motor, mx, 0.68, -3.44, 0, 0, 0, 'PolizeiBoatOutboardCowling');
    addBox(body, 0.40, 0.09, 0.64, M.darkMetal, mx, 0.94, -3.44, 0, 0, 0, 'PolizeiBoatOutboardTop');
    addBox(body, 0.15, 0.62, 0.18, M.darkMetal, mx, 0.26, -3.48, 0, 0, 0, 'PolizeiBoatOutboardLeg');
    addBox(body, 0.09, 0.16, 0.46, M.darkMetal, mx, -0.05, -3.50, 0.18, 0, 0, 'PolizeiBoatOutboardLowerUnit');
    const prop = createPropeller(M);
    prop.position.set(mx, -0.05, -3.78);
    prop.name = side < 0 ? 'PolizeiBoatLeftProp' : 'PolizeiBoatRightProp';
    body.add(prop);
    if (side < 0) leftProp = prop; else rightProp = prop;
  });

  group.traverse(function (o) {
    if (o.isMesh) o.castShadow = true;
  });
  if (window.CC && CC.StaticBatcher && typeof CC.StaticBatcher.mergeRigid === 'function') {
    CC.StaticBatcher.mergeRigid(body, [radarBar, leftProp, rightProp, searchlightGimbal]);
  }
  group.userData.collider = bodyCollider(group, 'PolizeiBoatSearchlightCone');
  group.userData.castShadow = true;

  const audio = new PolizeiBoatAudio();
  const state = {
    radarBar: radarBar,
    leftProp: leftProp,
    rightProp: rightProp,
    leftStrobe: leftStrobe,
    rightStrobe: rightStrobe,
    leftStrobeMat: leftStrobeMat,
    rightStrobeMat: rightStrobeMat,
    strobeLight: strobeLight,
    searchlightGimbal: searchlightGimbal,
    searchlightCone: searchlightCone,
    searchlightSpot: searchlightSpot,
    searchlightLens: lens,
    lightsEnabled: true,
    sirenOverride: null,
    lockedTarget: null,
    searchYaw: 0,
    searchPitch: 0.22,
    wake: [],
    wakePool: [],
    wakeTimer: 0,
    phase: Math.random() * Math.PI * 2,
    waterlineBase: null,
    baseYaw: 0
  };
  group.userData.state = state;
  group.userData.audio = audio;

  const foamGeo = new THREE.BoxGeometry(0.22, 0.035, 0.46);
  function spawnWake(worldPos, heading, speed) {
    let piece = state.wakePool.find(function (w) { return !w.active; });
    if (!piece) {
      const mat = M.foam.clone();
      const mesh = new THREE.Mesh(foamGeo, mat);
      mesh.visible = false;
      mesh.userData.dynamic = true;
      const parent = group.parent || group;
      parent.add(mesh);
      piece = { mesh: mesh, mat: mat, active: false, life: 0, maxLife: 1, vx: 0, vz: 0 };
      state.wakePool.push(piece);
    }
    piece.active = true;
    piece.maxLife = piece.life = 0.75 + Math.random() * 0.45;
    piece.mesh.visible = true;
    piece.mesh.position.copy(worldPos);
    piece.mesh.rotation.y = heading + (Math.random() - 0.5) * 0.3;
    piece.mesh.scale.setScalar(0.7 + Math.random() * 0.5);
    piece.mat.opacity = 0.62;
    const back = -Math.sin(heading) * (0.3 + speed * 0.05);
    const backZ = -Math.cos(heading) * (0.3 + speed * 0.05);
    piece.vx = back + (Math.random() - 0.5) * 0.8;
    piece.vz = backZ + (Math.random() - 0.5) * 0.8;
    state.wake.push(piece);
  }

  function updateWake(dt) {
    for (let i = state.wake.length - 1; i >= 0; i--) {
      const w = state.wake[i];
      w.life -= dt;
      if (w.life <= 0) {
        w.active = false;
        w.mesh.visible = false;
        state.wake.splice(i, 1);
        continue;
      }
      w.mesh.position.x += w.vx * dt;
      w.mesh.position.z += w.vz * dt;
      const k = w.life / w.maxLife;
      w.mat.opacity = 0.62 * k;
      w.mesh.scale.setScalar(Math.max(0.2, (1.5 - k) * 0.85));
    }
  }

  function update(dt, elapsedTime, speed = 0, targetPos = null) {
    dt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    const elapsed = Number.isFinite(elapsedTime) ? elapsedTime : 0;
    const spd = Math.max(0, Number(speed) || 0);
    state.lockedTarget = targetPos && isFinite(targetPos.x) ? targetPos : null;
    const wx = group.position.x, wz = group.position.z;
    let waterY = Number(options.waterlineY);
    if (!isFinite(waterY)) {
      waterY = (window.CC && CC.RetroWater && CC.RetroWater.waterYFor)
        ? CC.RetroWater.waterYFor(wx, wz, elapsed, 0) : 0;
    }
    const bob = Math.sin(elapsed * 1.55 + state.phase) * 0.055 +
      Math.sin(elapsed * 2.3 + state.phase * 1.7) * 0.022;
    const planing = Math.min(1, spd / 16);
    group.position.y = waterY + bob + planing * 0.08;
    // Bow lifts and hull rocks as speed rises; heading rotation.y untouched.
    group.rotation.x = -planing * 0.11 + Math.sin(elapsed * 1.2 + state.phase) * 0.018;
    group.rotation.z = Math.sin(elapsed * 1.45 + state.phase * 0.7) * 0.035 +
      Math.sin(elapsed * 0.8) * planing * 0.02;

    state.radarBar.rotation.y = elapsed * (1.9 + planing * 1.4);
    const propSpin = (4.5 + planing * 20 + spd * 0.55) * dt;
    if (state.leftProp) state.leftProp.rotation.z += propSpin;
    if (state.rightProp) state.rightProp.rotation.z -= propSpin;

    const night = (window.CC && CC.Weather && CC.Weather.night > 0.4) ? 1.45 : 1.0;
    const beat = elapsed * 4.9;
    const beatIndex = Math.floor(beat);
    const frac = beat - beatIndex;
    const flashOn = (frac < 0.13 || (frac > 0.24 && frac < 0.37)) && state.lightsEnabled;
    const leftOn = flashOn && (beatIndex % 2 === 0);
    const rightOn = flashOn && (beatIndex % 2 === 1);
    state.leftStrobeMat.emissiveIntensity = leftOn ? 4.2 * night : 0.06;
    state.rightStrobeMat.emissiveIntensity = rightOn ? 4.2 * night : 0.06;
    state.leftStrobeMat.opacity = leftOn ? 1 : 0.58;
    state.rightStrobeMat.opacity = rightOn ? 1 : 0.58;
    state.strobeLight.intensity = flashOn ? 3.2 * night : 0;
    state.strobeLight.color.setHex(leftOn ? 0x3f9bff : 0x236fe0);

    let yawTarget, pitchTarget;
    if (state.lockedTarget) {
      const dx = state.lockedTarget.x - wx;
      const dz = state.lockedTarget.z - wz;
      const dy = (state.lockedTarget.y || 0.5) - (group.position.y + 0.9);
      const heading = group.rotation.y;
      const worldYaw = Math.atan2(dx, dz) - heading;
      yawTarget = Math.atan2(Math.sin(worldYaw), Math.cos(worldYaw));
      pitchTarget = Math.max(0.02, Math.min(0.95, Math.atan2(-dy, Math.max(1, Math.hypot(dx, dz)))));
    } else {
      yawTarget = Math.sin(elapsed * 0.62 + state.phase) * 0.58;
      pitchTarget = 0.18 + Math.sin(elapsed * 0.9 + state.phase) * 0.09;
    }
    const smoothK = 1 - Math.exp(-3.6 * Math.max(0.016, dt));
    state.searchYaw += (yawTarget - state.searchYaw) * smoothK;
    state.searchPitch += (pitchTarget - state.searchPitch) * smoothK;
    state.searchlightGimbal.rotation.y = state.searchYaw;
    state.searchlightGimbal.rotation.x = state.searchPitch;
    const lightsOn = state.lightsEnabled;
    state.searchlightCone.visible = lightsOn;
    state.searchlightCone.material.opacity = 0.065 + (night - 1) * 0.05;
    state.searchlightSpot.intensity = lightsOn ? (2.8 + (night - 1) * 3.2) : 0;
    state.searchlightLens.material.emissiveIntensity = lightsOn ? (1.4 + (night - 1) * 1.8) : 0.12;

    // Wake foam puffs behind the stern while under way.
    if (spd > 1.2) {
      state.wakeTimer -= dt;
      if (state.wakeTimer <= 0) {
        state.wakeTimer = Math.max(0.045, 0.15 - planing * 0.08);
        const h = group.rotation.y;
        const f = Math.sin(h), fz = Math.cos(h);
        const stern = new THREE.Vector3(wx - f * 3.55, group.position.y + 0.05, wz - fz * 3.55);
        spawnWake(stern, h, spd);
      }
    }
    updateWake(dt);

    // Audio.
    audio.setEngineLoad(Math.min(1, spd / 18));
    const listener = (window.CC && CC.Game && CC.Game.camera && CC.Game.camera.position) || null;
    if (listener) audio.updateSpatial(listener, group.position, 170);
    audio.update(dt, elapsed);
    if (state.sirenOverride != null) audio.setSirenEnabled(!!state.sirenOverride);
    else audio.setSirenEnabled(!!(state.lockedTarget && lightsOn));
  }

  function setLightsEnabled(enabled) {
    state.lightsEnabled = !!enabled;
    if (!state.lightsEnabled) {
      state.leftStrobeMat.emissiveIntensity = 0.04;
      state.rightStrobeMat.emissiveIntensity = 0.04;
      state.strobeLight.intensity = 0;
      state.searchlightCone.visible = false;
      state.searchlightSpot.intensity = 0;
      state.searchlightLens.material.emissiveIntensity = 0.1;
    }
  }

  function setSirenEnabled(enabled) {
    if (enabled == null) { state.sirenOverride = null; return; }
    state.sirenOverride = !!enabled;
    audio.setSirenEnabled(state.sirenOverride);
  }

  function dispose() {
    try { audio.dispose(); } catch (e) {}
    for (let i = 0; i < state.wakePool.length; i++) {
      const w = state.wakePool[i];
      if (w.mesh && w.mesh.parent) w.mesh.parent.remove(w.mesh);
    }
    state.wakePool.length = 0;
    state.wake.length = 0;
    if (group.parent) group.parent.remove(group);
  }

  group.userData.update = update;
  group.userData.setLightsEnabled = setLightsEnabled;
  group.userData.setSirenEnabled = setSirenEnabled;
  group.userData.dispose = dispose;
  group.update = update;
  group.setLightsEnabled = setLightsEnabled;
  group.setSirenEnabled = setSirenEnabled;
  group.dispose = dispose;
  return group;
}

export default createPolizeiPatrolBoat;
