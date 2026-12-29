/* PolizeiHelicopter.js
 * Low-poly PSX German police tactical helicopter with procedural textures,
 * searchlight, strobe beacons, rocket pods, guided missiles and audio API.
 * Standard "three" import only.
 */
import * as THREE from 'three';
import { PolizeiHelicopterAudio } from '../audio/PolizeiAudio.js';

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

function seeded(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function liveryTexture() {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const rand = seeded(6127);
  g.fillStyle = '#1e3a5f';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 720; i++) {
    const x = (rand() * 128) | 0, y = (rand() * 128) | 0;
    const k = rand();
    g.fillStyle = k < 0.35 ? 'rgba(14,30,50,0.5)'
      : k < 0.68 ? 'rgba(52,86,124,0.35)' : 'rgba(22,44,72,0.42)';
    g.fillRect(x, y, 1 + ((rand() * 2) | 0), 1);
  }
  // Panel seams and rivet rows.
  g.fillStyle = 'rgba(9,20,35,0.65)';
  for (let y = 16; y < 128; y += 32) g.fillRect(0, y, 128, 1);
  for (let x = 16; x < 128; x += 32) g.fillRect(x, 0, 1, 128);
  for (let y = 8; y < 128; y += 16) {
    for (let x = 7; x < 128; x += 15) {
      g.fillStyle = 'rgba(8,17,28,0.9)';
      g.fillRect(x, y, 2, 2);
      if (rand() < 0.4) {
        g.fillStyle = 'rgba(170,191,210,0.55)';
        g.fillRect(x, y, 1, 1);
      }
    }
  }
  // White side trim stripes.
  g.fillStyle = '#e8edf2';
  g.fillRect(0, 8, 128, 7);
  g.fillRect(0, 113, 128, 5);
  g.fillStyle = '#9bb3c8';
  g.fillRect(0, 16, 128, 2);
  g.fillRect(0, 109, 128, 2);
  // Crisp blocky white POLIZEI lettering on cabin doors.
  g.fillStyle = '#f4f7fa';
  g.font = '900 23px "Arial Black", "DejaVu Sans Condensed", Impact, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('POLIZEI', 64, 54);
  // Small darker stencil shadow gives the PSX pixel crispness.
  g.fillStyle = 'rgba(11,24,41,0.45)';
  g.font = '900 23px "Arial Black", "DejaVu Sans Condensed", Impact, sans-serif';
  g.fillText('POLIZEI', 65, 55);
  g.fillStyle = '#f4f7fa';
  g.fillText('POLIZEI', 64, 54);
  // Tail-boom smaller lettering band.
  g.fillStyle = '#e8edf2';
  g.fillRect(0, 84, 128, 18);
  g.fillStyle = '#1e3a5f';
  g.font = '900 13px "Arial Narrow", "DejaVu Sans Condensed", Impact, sans-serif';
  g.fillText('POLIZEI', 64, 94);
  return pixelTexture(c);
}

function tailFlagTexture() {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const rand = seeded(3391);
  g.fillStyle = '#d7d9d4';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#151515';
  g.fillRect(6, 6, 116, 38);
  g.fillStyle = '#c22a25';
  g.fillRect(6, 44, 116, 38);
  g.fillStyle = '#e2b33a';
  g.fillRect(6, 82, 116, 40);
  // Pixel weathering and black/red/gold flag border.
  for (let i = 0; i < 280; i++) {
    const x = (rand() * 128) | 0, y = (rand() * 128) | 0;
    g.fillStyle = rand() < 0.5 ? 'rgba(30,30,30,0.22)' : 'rgba(225,220,200,0.15)';
    g.fillRect(x, y, 1 + ((rand() * 2) | 0), 1);
  }
  g.strokeStyle = '#20242a';
  g.lineWidth = 6;
  g.strokeRect(3, 3, 122, 122);
  return pixelTexture(c);
}

function ordnanceTexture() {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const rand = seeded(9137);
  g.fillStyle = '#4c554b';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 640; i++) {
    const x = (rand() * 128) | 0, y = (rand() * 128) | 0;
    const k = rand();
    g.fillStyle = k < 0.35 ? 'rgba(29,35,31,0.55)'
      : k < 0.7 ? 'rgba(105,117,103,0.4)' : 'rgba(62,70,64,0.45)';
    g.fillRect(x, y, 1 + ((rand() * 2) | 0), 1);
  }
  // Red nose-cone banding + rivet dots.
  g.fillStyle = '#9d3029';
  g.fillRect(0, 96, 128, 16);
  g.fillStyle = '#ce4d3f';
  g.fillRect(0, 99, 128, 4);
  for (let y = 11; y < 128; y += 25) {
    for (let x = 9; x < 128; x += 27) {
      g.fillStyle = 'rgba(18,22,19,0.9)';
      g.fillRect(x, y, 3, 3);
      g.fillStyle = 'rgba(170,177,165,0.5)';
      g.fillRect(x, y, 1, 1);
    }
  }
  return pixelTexture(c);
}

let _tex = null;
function getTextures() {
  if (_tex) return _tex;
  _tex = {
    livery: liveryTexture(),
    flag: tailFlagTexture(),
    ordnance: ordnanceTexture()
  };
  return _tex;
}

let _mats = null;
function getMaterials() {
  if (_mats) return _mats;
  const T = getTextures();
  _mats = {
    bodyBlue: new THREE.MeshStandardMaterial({
      color: 0x1e3a5f, roughness: 0.85, metalness: 0.18, flatShading: true,
      name: 'PolizeiHeliBlueHull'
    }),
    livery: new THREE.MeshStandardMaterial({
      map: T.livery, color: 0xffffff, roughness: 0.85, metalness: 0.15,
      flatShading: true, name: 'PolizeiHeliLivery'
    }),
    flag: new THREE.MeshStandardMaterial({
      map: T.flag, color: 0xffffff, roughness: 0.86, metalness: 0.1,
      flatShading: true, name: 'PolizeiHeliTailFlag'
    }),
    canopy: new THREE.MeshStandardMaterial({
      color: 0x273038, emissive: 0x0c141a, emissiveIntensity: 0.35,
      roughness: 0.36, metalness: 0.28, flatShading: true,
      name: 'PolizeiHeliCanopy'
    }),
    darkMetal: new THREE.MeshStandardMaterial({
      color: 0x2b3135, roughness: 0.82, metalness: 0.25, flatShading: true,
      name: 'PolizeiHeliDarkMetal'
    }),
    ordnance: new THREE.MeshStandardMaterial({
      map: T.ordnance, color: 0xffffff, roughness: 0.85, metalness: 0.15,
      flatShading: true, name: 'PolizeiHeliOrdnance'
    }),
    gunmetal: new THREE.MeshStandardMaterial({
      color: 0x4b5257, roughness: 0.82, metalness: 0.28, flatShading: true,
      name: 'PolizeiHeliGunmetal'
    }),
    redWarhead: new THREE.MeshStandardMaterial({
      color: 0xb9372e, roughness: 0.78, metalness: 0.12, flatShading: true,
      name: 'PolizeiHeliRedWarhead'
    }),
    rotor: new THREE.MeshLambertMaterial({
      color: 0x1b2024, flatShading: true, name: 'PolizeiHeliRotor'
    }),
    rotorDisc: new THREE.MeshBasicMaterial({
      color: 0x9bb1bf, transparent: true, opacity: 0.07,
      side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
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
      color: 0xfff4d4, emissive: 0xfff0c0, emissiveIntensity: 1.6,
      roughness: 0.22, metalness: 0.05, flatShading: true
    }),
    cone: new THREE.MeshBasicMaterial({
      color: 0xe8f3ff, transparent: true, opacity: 0.075,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false
    }),
    tubeDark: new THREE.MeshLambertMaterial({ color: 0x181c1f, flatShading: true }),
    smoke: new THREE.MeshBasicMaterial({
      color: 0xb8c0c6, transparent: true, opacity: 0.55, depthWrite: false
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

function taperedPrism(zBack, zFront, wBack, wFront, hBack, hFront, yBack, yFront, mat) {
  const zb = zBack, zf = zFront;
  const wb = wBack * 0.5, wf = wFront * 0.5;
  const hb = hBack * 0.5, hf = hFront * 0.5;
  const yb = yBack, yf = yFront;
  const verts = [
    [-wb, yb - hb, zb], [wb, yb - hb, zb], [wb, yb + hb, zb], [-wb, yb + hb, zb],
    [-wf, yf - hf, zf], [wf, yf - hf, zf], [wf, yf + hf, zf], [-wf, yf + hf, zf]
  ];
  const idx = [
    0, 1, 2, 0, 2, 3, // back
    4, 6, 5, 4, 7, 6, // front
    0, 4, 5, 0, 5, 1, // bottom
    3, 2, 6, 3, 6, 7, // top
    0, 3, 7, 0, 7, 4, // left
    1, 5, 6, 1, 6, 2 // right
  ];
  const pos = [];
  for (let i = 0; i < idx.length; i++) {
    const v = verts[idx[i]];
    pos.push(v[0], v[1], v[2]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const uv = [];
  for (let i = 0; i < pos.length; i += 3) {
    uv.push((pos[i] + pos[i + 2] * 0.6) * 0.12 + 0.5, pos[i + 1] * 0.22 + 0.5);
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, mat);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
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

function createMissileMesh(M) {
  const g = new THREE.Group();
  g.name = 'PolizeiGuidedMissile';
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 1.02, 6), M.ordnance);
  body.rotation.x = Math.PI / 2;
  body.castShadow = true;
  g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.082, 0.27, 6), M.redWarhead);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 0.645;
  nose.castShadow = true;
  g.add(nose);
  // Four low-poly tail fins.
  [0, Math.PI / 2, Math.PI, Math.PI * 1.5].forEach(function (a) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.19, 0.24), M.gunmetal);
    fin.position.set(Math.cos(a) * 0.10, Math.sin(a) * 0.10, -0.43);
    fin.rotation.z = a;
    fin.castShadow = true;
    g.add(fin);
  });
  return g;
}

export function createPolizeiHelicopter(options = {}) {
  const M = getMaterials();
  const group = new THREE.Group();
  group.name = options.name || 'PolizeiHelicopter';
  const body = new THREE.Group();
  body.name = 'PolizeiHelicopterBody';
  group.add(body);

  // Main faceted cabin fuselage.
  const fuselage = taperedPrism(-1.85, 1.85, 1.42, 1.42, 1.18, 1.18, 1.58, 1.58, M.bodyBlue);
  fuselage.name = 'PolizeiFuselage';
  body.add(fuselage);
  // Sloped nose cone.
  const nose = taperedPrism(1.85, 2.86, 1.42, 0.55, 1.18, 0.58, 1.58, 1.44, M.bodyBlue);
  nose.name = 'PolizeiNose';
  body.add(nose);

  // Livery side panels (crisp white POLIZEI lettering on the cabin doors).
  [-1, 1].forEach(function (side) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.85, 1.0), M.livery);
    panel.position.set(side * 0.716, 1.64, 0.0);
    panel.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    panel.castShadow = false;
    panel.name = 'PolizeiCabinLiveryPanel';
    body.add(panel);
  });

  // Faceted dark-gray cockpit canopy on the sloped nose.
  addBox(body, 1.12, 0.50, 0.92, M.canopy, 0, 2.13, 1.55, -0.20, 0, 0, 'PolizeiCanopyTop');
  [-1, 1].forEach(function (side) {
    addBox(body, 0.055, 0.44, 1.02, M.canopy, side * 0.56, 2.02, 1.68, -0.26, side * -0.12, 0, 'PolizeiCanopySide');
    addBox(body, 0.055, 0.35, 0.64, M.canopy, side * 0.48, 1.78, 2.18, -0.44, side * -0.15, 0, 'PolizeiCanopyLower');
  });
  addBox(body, 1.02, 0.52, 0.07, M.canopy, 0, 2.10, 2.34, -0.52, 0, 0, 'PolizeiCanopyFront');
  addBox(body, 1.05, 0.08, 0.10, M.darkMetal, 0, 2.38, 1.25, -0.15, 0, 0, 'PolizeiCanopyFrame');

  // Upper twin-engine cowling + dark intake vents.
  addBox(body, 1.22, 0.44, 2.15, M.bodyBlue, 0, 2.55, -0.10, 0, 0, 0, 'PolizeiEngineCowling');
  addBox(body, 1.28, 0.12, 1.9, M.darkMetal, 0, 2.76, -0.10, 0, 0, 0, 'PolizeiEngineSpine');
  [-1, 1].forEach(function (side) {
    addBox(body, 0.38, 0.30, 0.12, M.tubeDark, side * 0.32, 2.58, 0.99, 0, 0, 0, 'PolizeiEngineIntake');
    addBox(body, 0.12, 0.22, 0.72, M.tubeDark, side * 0.62, 2.54, 0.12, 0, 0, 0, 'PolizeiEngineVent');
    addBox(body, 0.46, 0.18, 0.85, M.gunmetal, side * 0.72, 2.38, -0.72, 0, 0, side * 0.12, 'PolizeiEnginePod');
  });

  // Tapered rear tail boom, livery band and swept vertical stabilizer.
  const boom = taperedPrism(-5.35, -1.85, 0.36, 0.88, 0.42, 0.84, 1.82, 1.74, M.bodyBlue);
  boom.name = 'PolizeiTailBoom';
  body.add(boom);
  [-1, 1].forEach(function (side) {
    const band = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.34), M.livery);
    band.position.set(side * 0.39, 1.88, -3.35);
    band.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    band.name = 'PolizeiTailLiveryBand';
    body.add(band);
  });
  const fin = taperedPrism(-5.34, -4.42, 0.16, 0.16, 1.22, 0.78, 2.62, 2.42, M.bodyBlue);
  fin.name = 'PolizeiVerticalStabilizer';
  fin.rotation.x = -0.10;
  body.add(fin);
  [-1, 1].forEach(function (side) {
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.58), M.flag);
    flag.position.set(side * 0.087, 2.58, -4.84);
    flag.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    flag.name = 'PolizeiTailFlagBadge';
    body.add(flag);
  });
  // Ventral tail guard fin.
  addBox(body, 0.11, 0.62, 0.78, M.bodyBlue, 0, 1.31, -5.02, 0.24, 0, 0, 'PolizeiTailGuardFin');
  addBox(body, 0.12, 0.07, 0.95, M.darkMetal, 0, 1.22, -4.95, 0.24, 0, 0, 'PolizeiTailSkid');

  // Landing skids: two 6-sided tube runners, cross struts + upturned tips.
  const skidX = 0.86;
  [-1, 1].forEach(function (side) {
    const x = side * skidX;
    addCyl(body, 0.065, 0.065, 3.25, 6, M.darkMetal, x, 0.065, 0.0, Math.PI / 2, 0, 0, 'PolizeiLandingSkid');
    addBeam(body, [x, 0.065, 1.62], [x, 0.19, 2.04], 0.065, M.darkMetal, 6, 'PolizeiSkidTip');
    // Cross tubes to lower fuselage.
    [-1.02, 0.95].forEach(function (z) {
      addBeam(body, [side * 0.12, 0.065, z], [x, 1.02, z], 0.045, M.darkMetal, 6, 'PolizeiSkidStrut');
      addBeam(body, [side * 0.55, 0.90, z], [x, 0.065, z], 0.040, M.darkMetal, 6, 'PolizeiSkidBrace');
    });
  });

  // 4-blade main rotor + optional translucent rotor disc.
  const mainRotor = new THREE.Group();
  mainRotor.name = 'PolizeiMainRotor';
  mainRotor.position.set(0, 2.92, 0.08);
  for (let i = 0; i < 4; i++) {
    const bladeRoot = new THREE.Group();
    bladeRoot.rotation.y = i * Math.PI / 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.04, 0.14), M.rotor);
    blade.position.x = 0.64;
    blade.castShadow = true;
    blade.name = 'PolizeiMainRotorBlade';
    bladeRoot.add(blade);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.18), M.darkMetal);
    grip.position.x = 0.16;
    bladeRoot.add(grip);
    mainRotor.add(bladeRoot);
  }
  const rotorHub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.18, 6), M.darkMetal);
  rotorHub.castShadow = true;
  mainRotor.add(rotorHub);
  const rotorDisc = new THREE.Mesh(new THREE.CircleGeometry(1.26, 18), M.rotorDisc);
  rotorDisc.rotation.x = -Math.PI / 2;
  rotorDisc.position.y = 0.03;
  rotorDisc.name = 'PolizeiMainRotorDisc';
  mainRotor.add(rotorDisc);
  body.add(mainRotor);
  addCyl(body, 0.075, 0.09, 0.34, 6, M.darkMetal, 0, 2.80, 0.08, 0, 0, 0, 'PolizeiRotorMast');

  // 2-blade tail rotor on port side of vertical stabilizer.
  const tailRotor = new THREE.Group();
  tailRotor.name = 'PolizeiTailRotor';
  tailRotor.position.set(-0.27, 2.48, -5.05);
  const tr1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.96, 0.12), M.rotor);
  tr1.castShadow = true;
  tailRotor.add(tr1);
  const tr2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.96), M.rotor);
  tr2.castShadow = true;
  tailRotor.add(tr2);
  const trHub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 6), M.darkMetal);
  trHub.rotation.z = Math.PI / 2;
  tailRotor.add(trHub);
  body.add(tailRotor);

  // Roof blue strobe domes behind the mast + blue point-light flash.
  const leftStrobeMat = M.leftStrobeMat.clone();
  const rightStrobeMat = M.rightStrobeMat.clone();
  const leftStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.62), leftStrobeMat);
  leftStrobe.position.set(-0.34, 2.83, -0.62);
  leftStrobe.name = 'PolizeiLeftBlueStrobe';
  body.add(leftStrobe);
  const rightStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.62), rightStrobeMat);
  rightStrobe.position.set(0.34, 2.83, -0.62);
  rightStrobe.name = 'PolizeiRightBlueStrobe';
  body.add(rightStrobe);
  addBox(body, 0.86, 0.06, 0.14, M.darkMetal, 0, 2.80, -0.62, 0, 0, 0, 'PolizeiStrobeBar');
  const strobeLight = new THREE.PointLight(0x2a7ee8, 0, 22, 2);
  strobeLight.position.set(0, 2.92, -0.62);
  body.add(strobeLight);
  // Small roof antenna.
  addCyl(body, 0.015, 0.02, 0.38, 5, M.darkMetal, 0.28, 2.90, -1.0, 0, 0, 0, 'PolizeiAntenna');

  // Nose gimbal searchlight + downward SpotLight + additive low-poly cone.
  const searchlightGimbal = new THREE.Group();
  searchlightGimbal.name = 'PolizeiSearchlightGimbal';
  searchlightGimbal.position.set(0, 1.0, 2.05);
  searchlightGimbal.rotation.x = 0.55;
  body.add(searchlightGimbal);
  addCyl(searchlightGimbal, 0.16, 0.18, 0.34, 8, M.gunmetal, 0, 0, 0.04, Math.PI / 2, 0, 0, 'PolizeiSearchlightHousing');
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.035, 8), M.lens);
  lens.rotation.x = Math.PI / 2;
  lens.position.z = 0.22;
  lens.name = 'PolizeiSearchlightLens';
  searchlightGimbal.add(lens);
  const searchlightSpot = new THREE.SpotLight(0xfff2cc, 0, 150, 0.46, 0.58, 1.2);
  searchlightSpot.position.set(0, 0, 0.24);
  searchlightSpot.castShadow = false;
  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(0, 0, 12);
  searchlightGimbal.add(spotTarget);
  searchlightSpot.target = spotTarget;
  searchlightGimbal.add(searchlightSpot);
  const coneLength = 18;
  const searchlightCone = new THREE.Mesh(
    new THREE.ConeGeometry(3.6, coneLength, 9, 1, true),
    M.cone
  );
  searchlightCone.rotation.x = -Math.PI / 2;
  searchlightCone.position.z = coneLength * 0.5;
  searchlightCone.name = 'PolizeiSearchlightCone';
  searchlightGimbal.add(searchlightCone);

  // Side weapon pylons, 7-tube rocket pods and under-slung missiles.
  const pylonMissiles = [];
  const pylonRespawn = [0, 0];
  [-1, 1].forEach(function (side, idx) {
    const px = side * 1.13;
    addBox(body, 0.62, 0.10, 0.28, M.darkMetal, side * 0.92, 1.34, 0.34, 0, 0, 0, 'PolizeiWeaponPylon');
    addBox(body, 0.34, 0.34, 0.92, M.ordnance, px, 1.27, 0.38, 0, 0, 0, 'PolizeiRocketPod');
    // Seven dark launch tubes clustered on the pod front face.
    const tubeOffsets = [[0, 0]];
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      tubeOffsets.push([Math.cos(a) * 0.095, Math.sin(a) * 0.095]);
    }
    tubeOffsets.forEach(function (o) {
      addCyl(body, 0.048, 0.048, 0.22, 6, M.tubeDark,
        px + o[0], 1.27 + o[1], 0.85, Math.PI / 2, 0, 0, 'PolizeiRocketTube');
      addCyl(body, 0.032, 0.032, 0.025, 6, M.redWarhead,
        px + o[0], 1.27 + o[1], 0.965, Math.PI / 2, 0, 0, 'PolizeiRocketTip');
    });
    // Stubby under-slung missile on each wing.
    const hang = new THREE.Group();
    hang.position.set(px, 1.52, 0.55);
    hang.name = side < 0 ? 'PolizeiLeftPylonMissile' : 'PolizeiRightPylonMissile';
    const missile = createMissileMesh(M);
    missile.scale.setScalar(0.82);
    hang.add(missile);
    body.add(hang);
    addBox(body, 0.08, 0.34, 0.08, M.darkMetal, px, 1.48, 0.55, 0, 0, 0, 'PolizeiMissileHanger');
    pylonMissiles.push(hang);
  });

  group.traverse(function (o) {
    if (o.isMesh) o.castShadow = true;
  });
  group.userData.collider = bodyCollider(group, 'PolizeiSearchlightCone');
  group.userData.castShadow = true;

  const audio = new PolizeiHelicopterAudio();
  const state = {
    mainRotor: mainRotor,
    tailRotor: tailRotor,
    rotorDisc: rotorDisc,
    leftStrobe: leftStrobe,
    rightStrobe: rightStrobe,
    leftStrobeMat: leftStrobeMat,
    rightStrobeMat: rightStrobeMat,
    strobeLight: strobeLight,
    searchlightGimbal: searchlightGimbal,
    searchlightCone: searchlightCone,
    searchlightSpot: searchlightSpot,
    searchlightLens: lens,
    pylonMissiles: pylonMissiles,
    lightsEnabled: true,
    sirenOverride: null,
    lockedTarget: null,
    rpm: 0.35,
    rpmTarget: 0.78,
    pylonRespawn: [0, 0],
    lastFireSide: 1,
    activeMissiles: [],
    puffs: [],
    puffPool: [],
    searchYaw: 0,
    searchPitch: 0.55,
    elapsed: 0
  };
  group.userData.state = state;
  group.userData.audio = audio;

  const worldPosTmp = new THREE.Vector3();
  const localTargetTmp = new THREE.Vector3();
  const missileGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  let puffIndex = 0;

  function spawnPuff(pos, color, size, life, vel) {
    let puff = state.puffPool.find(function (p) { return !p.active; });
    if (!puff) {
      if (state.puffPool.length >= 28) {
        puff = state.puffPool[puffIndex++ % state.puffPool.length];
      } else {
        const mat = new THREE.MeshBasicMaterial({
          color: color || 0xc4cacd, transparent: true, opacity: 0.6,
          depthWrite: false
        });
        const mesh = new THREE.Mesh(missileGeo, mat);
        mesh.visible = false;
        mesh.userData.dynamic = true;
        puff = { mesh: mesh, material: mat, active: false, life: 0, maxLife: 1, vel: new THREE.Vector3() };
        (group.parent || group).add(mesh);
        state.puffPool.push(puff);
      }
      if (puff.active) {
        // recycle oldest slot
      }
    }
    puff.active = true;
    puff.life = life || 0.5;
    puff.maxLife = puff.life;
    puff.mesh.visible = true;
    puff.mesh.position.copy(pos);
    puff.mesh.scale.setScalar(size || 0.22);
    puff.material.color.setHex(color || 0xc4cacd);
    puff.material.opacity = 0.62;
    puff.vel.copy(vel || new THREE.Vector3());
    state.puffs.push(puff);
  }

  function updatePuffs(dt) {
    for (let i = state.puffs.length - 1; i >= 0; i--) {
      const p = state.puffs[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        state.puffs.splice(i, 1);
        continue;
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(Math.max(0, 1 - dt * 2.2));
      const k = p.life / p.maxLife;
      p.material.opacity = 0.55 * k;
      p.mesh.scale.setScalar(Math.max(0.05, (1.8 - k) * 0.4));
    }
  }

  function explodeAt(pos, intensity) {
    audio.triggerExplosion(intensity || 1, pos);
    // Burst of low-poly pixel smoke / flame puffs.
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 1.8;
      const col = i < 5 ? (i % 2 ? 0xffb24a : 0xff6d2c) : (i % 2 ? 0x6d7377 : 0x2f3336);
      const v = new THREE.Vector3(Math.cos(a) * (1.5 + Math.random() * 2.6), 0.8 + Math.random() * 2.2, Math.sin(a) * (1.5 + Math.random() * 2.6));
      const p = new THREE.Vector3(pos.x + Math.cos(a) * r, pos.y + Math.random() * 1.1, pos.z + Math.sin(a) * r);
      spawnPuff(p, col, 0.35 + Math.random() * 0.35, 0.45 + Math.random() * 0.5, v);
    }
    if (window.CC && CC.NPCSystem && typeof CC.NPCSystem.policeMissileImpact === 'function') {
      try {
        CC.NPCSystem.policeMissileImpact({ x: pos.x, y: pos.y, z: pos.z }, { radius: 8.5, damage: 1, source: 'polizei-helicopter' });
      } catch (e) {}
    }
  }

  function fireMissile(targetPos = null) {
    const parent = group.parent || group;
    let side = state.lastFireSide === 0 ? 1 : 0;
    let hang = state.pylonMissiles[side];
    if (!hang || !hang.visible) {
      side = 1 - side;
      hang = state.pylonMissiles[side];
      if (!hang || !hang.visible) return false;
    }
    hang.visible = false;
    state.pylonRespawn[side] = 2.2;
    state.lastFireSide = side;
    group.updateMatrixWorld(true);
    const start = hang.getWorldPosition(new THREE.Vector3());
    const mesh = createMissileMesh(M);
    mesh.scale.setScalar(0.95);
    parent.add(mesh);
    mesh.position.copy(start);
    let dir;
    if (targetPos && isFinite(targetPos.x)) {
      dir = new THREE.Vector3(targetPos.x - start.x, (targetPos.y || start.y) - start.y, targetPos.z - start.z);
      if (dir.lengthSq() < 0.01) dir.set(0, -1, 0); else dir.normalize();
    } else {
      const q = group.getWorldQuaternion(new THREE.Quaternion());
      dir = new THREE.Vector3(0, -0.12, 1).applyQuaternion(q).normalize();
    }
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    const missile = {
      mesh: mesh,
      pos: start.clone(),
      dir: dir.clone(),
      speed: 46,
      target: targetPos && isFinite(targetPos.x)
        ? new THREE.Vector3(targetPos.x, targetPos.y || start.y, targetPos.z) : null,
      life: 4.6,
      age: 0,
      smokeTimer: 0
    };
    state.activeMissiles.push(missile);
    audio.triggerMissileLaunch();
    return true;
  }

  function updateMissiles(dt) {
    for (let i = state.activeMissiles.length - 1; i >= 0; i--) {
      const m = state.activeMissiles[i];
      m.age += dt;
      m.life -= dt;
      if (m.target) {
        // Gentle homing toward the locked target.
        const want = m.target.clone().sub(m.pos);
        if (want.lengthSq() > 0.001) {
          want.normalize();
          m.dir.lerp(want, Math.min(1, dt * 1.35)).normalize();
        }
      } else {
        m.dir.y -= dt * 0.06;
        m.dir.normalize();
      }
      const step = m.speed * dt;
      m.pos.addScaledVector(m.dir, step);
      m.mesh.position.copy(m.pos);
      m.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), m.dir);
      m.smokeTimer -= dt;
      if (m.smokeTimer <= 0) {
        m.smokeTimer = 0.035;
        const back = m.pos.clone().addScaledVector(m.dir, -0.55);
        spawnPuff(back, 0xbfc6ca, 0.18, 0.35, new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.25, (Math.random() - 0.5) * 0.4));
      }
      let hit = false;
      if (m.target && m.pos.distanceTo(m.target) < 3.2) hit = true;
      if (!hit) {
        const ground = CC.heightAt ? CC.heightAt(m.pos.x, m.pos.z) : 0;
        if (m.pos.y <= ground + 0.35) { m.pos.y = ground + 0.35; hit = true; }
        if (CC.coast && CC.coast.isWater && CC.coast.isWater(m.pos.x, m.pos.z) && m.pos.y <= 0.25) {
          m.pos.y = 0.25; hit = true;
        }
      }
      if (hit || m.life <= 0 || m.age > 6) {
        const impact = m.pos.clone();
        if (m.mesh.parent) m.mesh.parent.remove(m.mesh);
        state.activeMissiles.splice(i, 1);
        if (hit) explodeAt(impact, 1.0);
      }
    }
  }

  function update(dt, elapsedTime, targetPos = null, listenerPos = null) {
    dt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    const elapsed = Number.isFinite(elapsedTime) ? elapsedTime : (state.elapsed + dt);
    state.elapsed = elapsed;
    state.lockedTarget = targetPos && isFinite(targetPos.x) ? targetPos : null;

    // Rotor RPM spool and spin.
    state.rpm += (state.rpmTarget - state.rpm) * Math.min(1, dt * 2.2 + 0.02);
    const rpm = state.rpm;
    const rotorSpeed = 10 + rpm * 44;
    state.mainRotor.rotation.y = (state.mainRotor.rotation.y + dt * rotorSpeed) % (Math.PI * 2);
    state.tailRotor.rotation.x = (state.tailRotor.rotation.x + dt * (18 + rpm * 72)) % (Math.PI * 2);
    M.rotorDisc.opacity = 0.045 + rpm * 0.095;
    if (state.rotorDisc.parent === state.mainRotor) state.rotorDisc.rotation.z = 0;

    // Alternating blue double-flash strobes at ~5 Hz, brighter at night.
    const night = (window.CC && CC.Weather && CC.Weather.night > 0.4) ? 1.45 : 1.0;
    const beat = elapsed * 4.8;
    const beatIndex = Math.floor(beat);
    const frac = beat - beatIndex;
    const flashOn = (frac < 0.13 || (frac > 0.24 && frac < 0.37)) && state.lightsEnabled;
    const leftOn = flashOn && (beatIndex % 2 === 0);
    const rightOn = flashOn && (beatIndex % 2 === 1);
    state.leftStrobeMat.emissiveIntensity = leftOn ? 4.2 * night : 0.06;
    state.rightStrobeMat.emissiveIntensity = rightOn ? 4.2 * night : 0.06;
    state.leftStrobeMat.opacity = leftOn ? 1 : 0.58;
    state.rightStrobeMat.opacity = rightOn ? 1 : 0.58;
    state.strobeLight.intensity = flashOn ? 3.4 * night : 0;
    state.strobeLight.color.setHex(leftOn ? 0x3f9bff : 0x236fe0);

    // Nose searchlight: track target when provided, otherwise slow sweep.
    let yawTarget, pitchTarget;
    if (state.lockedTarget) {
      localTargetTmp.set(state.lockedTarget.x, state.lockedTarget.y || 0, state.lockedTarget.z);
      group.worldToLocal(localTargetTmp);
      const dx = localTargetTmp.x, dy = localTargetTmp.y - 1.0, dz = localTargetTmp.z - 2.05;
      const horiz = Math.max(0.4, Math.hypot(dx, dz));
      yawTarget = Math.atan2(dx, dz);
      pitchTarget = Math.max(0.08, Math.min(1.28, Math.atan2(-dy, horiz)));
    } else {
      yawTarget = Math.sin(elapsed * 0.55) * 0.62;
      pitchTarget = 0.62 + Math.sin(elapsed * 0.83) * 0.12;
    }
    const smoothK = 1 - Math.exp(-4.2 * Math.max(0.016, dt));
    state.searchYaw += (yawTarget - state.searchYaw) * smoothK;
    state.searchPitch += (pitchTarget - state.searchPitch) * smoothK;
    state.searchlightGimbal.rotation.y = state.searchYaw;
    state.searchlightGimbal.rotation.x = state.searchPitch;
    const lightsOn = state.lightsEnabled;
    state.searchlightCone.visible = lightsOn;
    state.searchlightCone.material.opacity = (0.06 + (night - 1) * 0.045);
    state.searchlightSpot.intensity = lightsOn ? (3.2 + (night - 1) * 3.2) : 0;
    state.searchlightLens.material.emissiveIntensity = lightsOn ? (1.5 + (night - 1) * 1.8) : 0.12;

    // Pylon missile respawn timers.
    for (let i = 0; i < 2; i++) {
      if (state.pylonRespawn[i] > 0) {
        state.pylonRespawn[i] -= dt;
        if (state.pylonRespawn[i] <= 0) {
          state.pylonMissiles[i].visible = true;
          state.pylonRespawn[i] = 0;
        }
      }
    }

    updateMissiles(dt);
    updatePuffs(dt);

    // Audio: rotor spool, spatial falloff, two-tone siren on searchlight lock.
    audio.setRotorRPM(rpm);
    const closest = listenerPos || (window.CC && CC.Game && CC.Game.camera && CC.Game.camera.position);
    if (closest) audio.updateSpatial(closest, group.position, 160);
    audio.update(dt);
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

  function setRotorRPM(rpm) {
    state.rpmTarget = Math.max(0, Math.min(1, Number(rpm) || 0));
  }

  function dispose() {
    try { audio.dispose(); } catch (e) {}
    for (let i = 0; i < state.activeMissiles.length; i++) {
      const m = state.activeMissiles[i];
      if (m.mesh && m.mesh.parent) m.mesh.parent.remove(m.mesh);
    }
    state.activeMissiles.length = 0;
    for (let i = 0; i < state.puffPool.length; i++) {
      const p = state.puffPool[i];
      if (p.mesh && p.mesh.parent) p.mesh.parent.remove(p.mesh);
    }
    state.puffPool.length = 0;
    state.puffs.length = 0;
    if (group.parent) group.parent.remove(group);
  }

  group.userData.update = update;
  group.userData.fireMissile = fireMissile;
  group.userData.setLightsEnabled = setLightsEnabled;
  group.userData.setSirenEnabled = setSirenEnabled;
  group.userData.setRotorRPM = setRotorRPM;
  group.userData.dispose = dispose;
  group.update = update;
  group.fireMissile = fireMissile;
  group.setLightsEnabled = setLightsEnabled;
  group.setSirenEnabled = setSirenEnabled;
  group.setRotorRPM = setRotorRPM;
  group.dispose = dispose;
  return group;
}

export default createPolizeiHelicopter;
