/* createPostOfficeBuildingSign.js
 * Self-contained ES6 module - standard "three" import only.
 * Low-poly 1998 PSX-style internally backlit UNITED STATES POST OFFICE wall sign.
 */
import * as THREE from 'three';

const FACE_W = 256, FACE_H = 64;

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

function finishTexture(canvas, repeat) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeFaceTexture() {
  const c = document.createElement('canvas');
  c.width = FACE_W;
  c.height = FACE_H;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;

  // Warm cream translucent acrylic with a baked central fluorescent hotspot.
  const grad = g.createRadialGradient(146, 30, 6, 146, 32, 142);
  grad.addColorStop(0, '#fff7dc');
  grad.addColorStop(0.48, '#f4ebd4');
  grad.addColorStop(1, '#d8ccb0');
  g.fillStyle = grad;
  g.fillRect(0, 0, FACE_W, FACE_H);

  // Subtle 15-bit-esque dither / grain in the acrylic background.
  for (let y = 0; y < FACE_H; y += 2) {
    for (let x = 72; x < FACE_W; x += 2) {
      const h = ((x * 5 + y * 11) ^ (x * y)) & 15;
      if (h < 2) {
        g.fillStyle = h === 0 ? 'rgba(164,148,112,0.12)' : 'rgba(255,252,235,0.16)';
        g.fillRect(x, y, 1, 1);
      }
    }
  }
  // Grime / wear near bottom edge.
  const grime = g.createLinearGradient(0, 51, 0, 64);
  grime.addColorStop(0, 'rgba(86,72,48,0)');
  grime.addColorStop(1, 'rgba(86,72,48,0.25)');
  g.fillStyle = grime;
  g.fillRect(0, 51, FACE_W, 13);

  // Left 28%: rectangular blue field with white angled speed lines and eagle.
  const fx = 2, fy = 4, fw = 70, fh = 56;
  g.fillStyle = '#2f4f93';
  g.fillRect(fx, fy, fw, fh);
  g.strokeStyle = '#162a59';
  g.lineWidth = 2;
  g.strokeRect(fx + 1, fy + 1, fw - 2, fh - 2);
  // Sharp white angled speed lines cutting across the blue field.
  g.fillStyle = '#f8f9f4';
  g.beginPath();
  g.moveTo(2, 49); g.lineTo(32, 49); g.lineTo(60, 15); g.lineTo(49, 15); g.closePath(); g.fill();
  g.beginPath();
  g.moveTo(2, 58); g.lineTo(43, 58); g.lineTo(70, 27); g.lineTo(61, 27); g.closePath(); g.fill();
  g.beginPath();
  g.moveTo(9, 8); g.lineTo(18, 8); g.lineTo(2, 27); g.lineTo(2, 19); g.closePath(); g.fill();
  g.fillStyle = 'rgba(248,249,244,0.72)';
  g.beginPath();
  g.moveTo(2, 38); g.lineTo(20, 38); g.lineTo(44, 8); g.lineTo(36, 8); g.closePath(); g.fill();

  // Blocky pixelated dark-navy eagle head facing right.
  g.fillStyle = '#16264f';
  g.beginPath();
  g.moveTo(17, 16); g.lineTo(31, 13); g.lineTo(45, 17); g.lineTo(53, 25);
  g.lineTo(61, 28); g.lineTo(51, 32); g.lineTo(57, 38); g.lineTo(47, 39);
  g.lineTo(42, 45); g.lineTo(44, 51); g.lineTo(31, 50); g.lineTo(21, 44);
  g.lineTo(25, 35); g.lineTo(18, 27); g.closePath();
  g.fill();
  // Blocky highlights / eye / feather steps.
  g.fillStyle = '#e9dfc5';
  g.fillRect(39, 23, 4, 4);
  g.fillRect(45, 23, 5, 3);
  g.fillStyle = '#7b93bd';
  g.fillRect(22, 17, 10, 3);
  g.fillRect(29, 39, 11, 3);
  g.fillStyle = '#0c1733';
  g.fillRect(44, 26, 2, 2);

  // Right typography: bold italic dark navy, left aligned.
  function textLine(text, x, cy, maxW, maxSize, color) {
    let size = maxSize;
    const family = '"Arial Narrow", Arial, "DejaVu Sans", sans-serif';
    do {
      g.font = `italic 900 ${size}px ${family}`;
      if (g.measureText(text).width <= maxW) break;
      size--;
    } while (size > 10);
    g.font = `italic 900 ${size}px ${family}`;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = color;
    g.fillText(text, x, cy, maxW);
  }
  textLine('UNITED STATES', 84, 20, 162, 22, '#1a2b5e');
  // Thin red/orange divider rule between the lines.
  g.fillStyle = '#a83226';
  g.fillRect(84, 31, 160, 2);
  textLine('POST OFFICE', 84, 45, 162, 23, '#1a2b5e');

  return finishTexture(c, false);
}

function makeHousingTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#6e1414';
  g.fillRect(0, 0, 64, 64);
  let seed = 9301;
  for (let i = 0; i < 360; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % 64;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed % 64;
    const kind = (seed >>> 8) % 8;
    if (kind === 0) g.fillStyle = 'rgba(38,10,10,0.5)';
    else if (kind === 1) g.fillStyle = 'rgba(128,42,32,0.35)';
    else if (kind === 2) g.fillStyle = 'rgba(154,142,122,0.26)';
    else g.fillStyle = 'rgba(92,22,20,0.38)';
    g.fillRect(x, y, 1, 1 + (kind === 0 ? 2 : 0));
  }
  // Sheet-metal panel seams and mounting rivets.
  g.fillStyle = 'rgba(34,8,8,0.55)';
  g.fillRect(0, 20, 64, 1);
  g.fillRect(0, 43, 64, 1);
  g.fillRect(21, 0, 1, 64);
  g.fillRect(52, 0, 1, 64);
  g.fillStyle = 'rgba(170,115,90,0.42)';
  g.fillRect(0, 21, 64, 1);
  g.fillStyle = 'rgba(42,10,10,0.78)';
  [[6, 6], [57, 6], [6, 57], [57, 57], [26, 32], [46, 32]].forEach(function (p) {
    g.fillRect(p[0], p[1], 2, 2);
  });
  g.fillStyle = 'rgba(190,135,105,0.3)';
  [[6, 8], [57, 8], [26, 34]].forEach(function (p) { g.fillRect(p[0], p[1], 1, 1); });
  return finishTexture(c, true);
}

function psxJitterHook(material) {
  material.onBeforeCompile = function (shader) {
    shader.uniforms.uPsxJitterRes = { value: new THREE.Vector2(240, 180) };
    shader.vertexShader = 'uniform vec2 uPsxJitterRes;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n' +
      '  vec2 psxNdc = gl_Position.xy / max(gl_Position.w, 0.0001);\n' +
      '  psxNdc = floor(psxNdc * uPsxJitterRes + 0.5) / uPsxJitterRes;\n' +
      '  gl_Position.xy = psxNdc * gl_Position.w;'
    );
  };
  material.customProgramCacheKey = function () { return 'postoffice_sign_psx_jitter'; };
  material.needsUpdate = true;
}

export function createPostOfficeBuildingSign(options = {}) {
  const scale = Number(options.scale) > 0 ? Number(options.scale) : 1;
  const psxJitter = options.psxJitter === true;
  const W = 5.2, H = 1.35, D = 0.28;

  const group = new THREE.Group();
  group.name = options.name || 'USPostOfficeWallSign';

  const faceTex = makeFaceTexture();
  const housingTex = makeHousingTexture();

  const cabinetMat = new THREE.MeshStandardMaterial({
    map: housingTex, color: 0xffffff, roughness: 0.56, metalness: 0.48,
    flatShading: true
  });
  cabinetMat.name = 'postOfficeRedSheetMetal';
  const trimMat = new THREE.MeshStandardMaterial({
    map: housingTex, color: 0xb0a2a2, roughness: 0.62, metalness: 0.42,
    flatShading: true
  });
  trimMat.name = 'postOfficeCrimsonTrim';
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex, emissiveMap: faceTex, emissive: new THREE.Color(0xffdfa0),
    emissiveIntensity: 0.15, roughness: 0.45, metalness: 0.03,
    flatShading: true
  });
  faceMat.name = 'postOfficeBacklitAcrylic';

  const mats = [cabinetMat, trimMat, faceMat];
  if (psxJitter) mats.forEach(psxJitterHook);

  // Local origin: center of the rear mounting plane (z=0) so mounting flush
  // against a wall is simply position.z = wall + zOffset.
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), cabinetMat);
  cabinet.position.set(0, 0, D * 0.5);
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;
  cabinet.name = 'PostOfficeSignCabinet';
  group.add(cabinet);

  // Outer dark crimson extruded frame strips.
  function trimBox(w, h, d, x, y, z) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), trimMat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.name = 'PostOfficeSignFrame';
    group.add(m);
    return m;
  }
  trimBox(W, 0.11, 0.12, 0, H * 0.5 - 0.055, D - 0.02);
  trimBox(W, 0.11, 0.12, 0, -H * 0.5 + 0.055, D - 0.02);
  trimBox(0.11, H, 0.12, -W * 0.5 + 0.055, 0, D - 0.02);
  trimBox(0.11, H, 0.12, W * 0.5 - 0.055, 0, D - 0.02);

  // Recessed inner lip (0.08 thick) framing the acrylic face.
  const faceW = 4.80, faceH = 1.20;
  const lipZ = D + 0.012;
  trimBox(faceW + 0.16, 0.08, 0.05, 0, faceH * 0.5 + 0.04, lipZ);
  trimBox(faceW + 0.16, 0.08, 0.05, 0, -faceH * 0.5 - 0.04, lipZ);
  trimBox(0.08, faceH + 0.16, 0.05, -faceW * 0.5 - 0.04, 0, lipZ);
  trimBox(0.08, faceH + 0.16, 0.05, faceW * 0.5 + 0.04, 0, lipZ);

  // Front acrylic face slightly recessed behind the lip.
  const face = new THREE.Mesh(new THREE.PlaneGeometry(faceW, faceH), faceMat);
  face.position.set(0, 0, D + 0.004);
  face.name = 'PostOfficeSignFace';
  group.add(face);

  // Top and bottom mounting flange brackets against the wall.
  const flangeZ = 0.025;
  [H * 0.5 + 0.045, -H * 0.5 - 0.045].forEach(function (y) {
    const flange = new THREE.Mesh(new THREE.BoxGeometry(W - 0.5, 0.09, 0.05), trimMat);
    flange.position.set(0, y, flangeZ);
    flange.castShadow = true;
    flange.name = 'PostOfficeMountingFlange';
    group.add(flange);
    [-W * 0.5 + 0.55, W * 0.5 - 0.55].forEach(function (x) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.035, 6), trimMat);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(x, y, flangeZ + 0.03);
      group.add(bolt);
    });
  });

  group.scale.setScalar(scale);
  group.traverse(function (o) {
    o.userData = o.userData || {};
    o.userData.dynamic = true;
  });

  const state = {
    nightFactor: 0,
    base: 0.15
  };

  function updateLighting(isNight, nightFactor) {
    const factor = (typeof nightFactor === 'number')
      ? clamp01(nightFactor)
      : (isNight ? 1 : 0);
    state.nightFactor = factor;
    state.base = 0.15 + (1.35 - 0.15) * factor;
    faceMat.emissiveIntensity = state.base;
    return state.base;
  }

  function update(elapsedTime) {
    const t = Number(elapsedTime) || 0;
    let dip = 0;
    if (state.nightFactor > 0.25) {
      // Rare subtle aged-fluorescent ballast dip, plus tiny ballast shimmer.
      const cycle = ((t % 11.3) + 11.3) % 11.3;
      if (cycle > 10.9) {
        const p = (cycle - 10.9) / 0.4;
        dip = Math.sin(p * Math.PI) * 0.24;
      }
      dip += (Math.sin(t * 63.0) * 0.006 + Math.sin(t * 121.0 + 1.2) * 0.004);
    }
    faceMat.emissiveIntensity = Math.max(0.05, state.base * (1 - dip));
    return faceMat.emissiveIntensity;
  }

  function dispose() {
    const geos = new Set();
    const matsToDispose = new Set();
    const texs = new Set([faceTex, housingTex]);
    group.traverse(function (o) {
      if (o.geometry) geos.add(o.geometry);
      const m = o.material;
      if (Array.isArray(m)) m.forEach(function (mm) { matsToDispose.add(mm); });
      else if (m) matsToDispose.add(m);
    });
    geos.forEach(function (g) { g.dispose(); });
    matsToDispose.forEach(function (m) {
      if (m.map) texs.add(m.map);
      if (m.emissiveMap) texs.add(m.emissiveMap);
      m.dispose();
    });
    texs.forEach(function (t) { if (t && t.dispose) t.dispose(); });
    if (group.parent) group.parent.remove(group);
  }

  group.userData.updateLighting = updateLighting;
  group.userData.update = update;
  group.userData.dispose = dispose;
  group.userData.faceMaterial = faceMat;
  group.userData.width = W;
  group.userData.height = H;
  group.userData.depth = D;
  group.userData.scaleValue = scale;
  updateLighting(false, 0);
  return group;
}

function localBoundingBox(obj) {
  if (obj.geometry) {
    obj.geometry.computeBoundingBox();
    if (obj.geometry.boundingBox) {
      const b = obj.geometry.boundingBox.clone();
      if (obj.scale) {
        b.min.multiply(obj.scale);
        b.max.multiply(obj.scale);
        if (b.min.x > b.max.x) { const t = b.min.x; b.min.x = b.max.x; b.max.x = t; }
        if (b.min.y > b.max.y) { const t = b.min.y; b.min.y = b.max.y; b.max.y = t; }
        if (b.min.z > b.max.z) { const t = b.min.z; b.min.z = b.max.z; b.max.z = t; }
      }
      return b;
    }
  }
  obj.updateWorldMatrix(true, true);
  const worldBox = new THREE.Box3().setFromObject(obj);
  const corners = [
    [worldBox.min.x, worldBox.min.y, worldBox.min.z],
    [worldBox.min.x, worldBox.min.y, worldBox.max.z],
    [worldBox.min.x, worldBox.max.y, worldBox.min.z],
    [worldBox.min.x, worldBox.max.y, worldBox.max.z],
    [worldBox.max.x, worldBox.min.y, worldBox.min.z],
    [worldBox.max.x, worldBox.min.y, worldBox.max.z],
    [worldBox.max.x, worldBox.max.y, worldBox.min.z],
    [worldBox.max.x, worldBox.max.y, worldBox.max.z]
  ];
  const local = new THREE.Box3();
  const v = new THREE.Vector3();
  corners.forEach(function (c) {
    v.set(c[0], c[1], c[2]);
    obj.worldToLocal(v);
    local.expandByPoint(v);
  });
  return local;
}

export function mountSignToFacade(buildingMesh, options = {}) {
  if (!buildingMesh || typeof buildingMesh.add !== 'function') return null;
  const sign = options.sign || createPostOfficeBuildingSign(options);
  if (sign.parent) sign.parent.remove(sign);

  const box = localBoundingBox(buildingMesh);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());

  let normal;
  if (options.wallNormal != null) {
    if (Array.isArray(options.wallNormal)) {
      normal = new THREE.Vector3(
        Number(options.wallNormal[0]) || 0,
        Number(options.wallNormal[1]) || 0,
        Number(options.wallNormal[2]) || 0
      );
    } else if (options.wallNormal.isVector3) {
      normal = options.wallNormal.clone();
    } else {
      normal = new THREE.Vector3(
        Number(options.wallNormal.x) || 0,
        Number(options.wallNormal.y) || 0,
        Number(options.wallNormal.z) || 0
      );
    }
  } else {
    normal = new THREE.Vector3(0, 0, 1);
  }
  if (normal.lengthSq() < 1e-6) normal.set(0, 0, 1);
  normal.normalize();

  const worldUp = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(worldUp, normal);
  if (right.lengthSq() < 1e-5) right.set(1, 0, 0);
  right.normalize();
  const up = new THREE.Vector3().crossVectors(normal, right).normalize();

  const hx = size.x * 0.5, hy = size.y * 0.5, hz = size.z * 0.5;
  const wallReach = Math.abs(normal.x) * hx + Math.abs(normal.y) * hy + Math.abs(normal.z) * hz;
  const wallPoint = center.clone().addScaledVector(normal, wallReach);
  const facadeWidth = Math.abs(right.x) * size.x + Math.abs(right.y) * size.y + Math.abs(right.z) * size.z;

  let signScale = (options.scale != null && isFinite(Number(options.scale)))
    ? Number(options.scale) : (sign.userData.scaleValue || sign.scale.x || 1);
  if (options.scale == null && options.fitToFacade !== false && facadeWidth > 0) {
    const maxW = facadeWidth * (options.maxFacadeFraction || 0.72);
    if (5.2 * signScale > maxW) signScale = Math.max(0.4, maxW / 5.2);
  }
  sign.scale.setScalar(signScale);

  const signH = 1.35 * signScale;
  const defaultHeightOffset = hy - signH * 0.5 - (options.topMargin == null ? 0.28 : Number(options.topMargin));
  const heightOffset = options.heightOffset != null
    ? Number(options.heightOffset) : defaultHeightOffset;
  const horizontalOffset = options.horizontalOffset != null ? Number(options.horizontalOffset) : 0;
  const zOffset = options.zOffset != null ? Number(options.zOffset) : 0.02;

  const anchor = wallPoint.clone()
    .addScaledVector(up, heightOffset)
    .addScaledVector(right, horizontalOffset)
    .addScaledVector(normal, zOffset);

  const basis = new THREE.Matrix4().makeBasis(right, up, normal);
  const quat = new THREE.Quaternion().setFromRotationMatrix(basis);

  sign.position.copy(anchor);
  sign.quaternion.copy(quat);
  buildingMesh.add(sign);

  sign.userData.mountedTo = buildingMesh;
  sign.userData.anchor = {
    wallNormal: normal.toArray(),
    heightOffset: heightOffset,
    horizontalOffset: horizontalOffset,
    zOffset: zOffset,
    scale: signScale
  };
  return sign;
}

export default createPostOfficeBuildingSign;
