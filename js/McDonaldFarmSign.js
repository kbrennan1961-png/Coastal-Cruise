/* McDonaldFarmSign.js
 * Standalone ES6 module: low-poly PSX hanging wooden farm entrance sign.
 * "MCDONALD FARM / EST. 2019" with chain swing, post colliders and night floods.
 * Standard "three" import only.
 */
import * as THREE from 'three';

const TEX_WOOD = 128;
const TEX_SIGN = 256;

const BOARD_PTS = [
  [0, 0.400], [0.240, 0.386], [0.480, 0.320], [0.640, 0.190],
  [0.675, 0.065], [0.620, -0.075], [0.520, -0.220], [0.290, -0.340],
  [0, -0.400], [-0.290, -0.340], [-0.520, -0.220], [-0.620, -0.075],
  [-0.675, 0.065], [-0.640, 0.190], [-0.480, 0.320], [-0.240, 0.386]
];

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function pixelTexture(canvas, repeat) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  else tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createWoodTexture() {
  const c = makeCanvas(TEX_WOOD, TEX_WOOD);
  const g = c.getContext('2d');
  g.fillStyle = '#484237';
  g.fillRect(0, 0, TEX_WOOD, TEX_WOOD);
  let seed = 6043;
  for (let i = 0; i < 1050; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed & 127;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed & 127;
    const k = (seed >>> 8) % 9;
    if (k < 3) g.fillStyle = 'rgba(28,25,20,0.46)';
    else if (k < 5) g.fillStyle = 'rgba(112,104,86,0.34)';
    else if (k === 5) g.fillStyle = 'rgba(84,94,82,0.28)';
    else g.fillStyle = 'rgba(63,57,46,0.34)';
    g.fillRect(x, y, 1, 1 + (k % 4));
  }
  // Wood grain lines.
  g.fillStyle = 'rgba(28,24,18,0.58)';
  [11, 37, 62, 91, 116].forEach(function (x) {
    g.fillRect(x, 0, 1, 128);
    g.fillRect(x + 2, 23, 1, 67);
  });
  g.fillStyle = 'rgba(112,104,84,0.30)';
  [22, 49, 77, 105].forEach(function (x) { g.fillRect(x, 0, 1, 128); });
  // Chipped/scuffed painted edges.
  g.fillStyle = 'rgba(126,120,103,0.40)';
  for (let i = 0; i < 70; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed & 127;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed & 127;
    if (x < 8 || x > 119 || y < 8 || y > 119) g.fillRect(x, y, 2 + (i % 3), 1);
  }
  return pixelTexture(c, true);
}

function createMetalTexture() {
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#4e555a';
  g.fillRect(0, 0, 64, 64);
  let seed = 9917;
  for (let i = 0; i < 380; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed & 63;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed & 63;
    const k = (seed >>> 8) % 7;
    if (k < 3) g.fillStyle = 'rgba(24,28,31,0.48)';
    else if (k < 5) g.fillStyle = 'rgba(135,143,146,0.30)';
    else g.fillStyle = 'rgba(104,70,45,0.26)';
    g.fillRect(x, y, 1, 1);
  }
  return pixelTexture(c, true);
}

function drawSilhouetteChicken(g, x, baseY) {
  g.fillStyle = '#0a0a0a';
  // Body, tail, head, comb, beak, wattle and legs.
  g.beginPath(); g.ellipse(x, baseY - 24, 18, 13, -0.08, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(x - 14, baseY - 30); g.lineTo(x - 27, baseY - 43);
  g.lineTo(x - 18, baseY - 34); g.lineTo(x - 24, baseY - 25); g.closePath(); g.fill();
  g.beginPath(); g.arc(x + 14, baseY - 38, 7.5, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(x + 19, baseY - 40); g.lineTo(x + 29, baseY - 36);
  g.lineTo(x + 19, baseY - 33); g.closePath(); g.fill();
  g.fillRect(x + 11, baseY - 48, 2, 6); g.fillRect(x + 15, baseY - 50, 2, 7);
  g.fillRect(x + 18, baseY - 46, 2, 5);
  g.beginPath(); g.arc(x + 18, baseY - 28, 3, 0, Math.PI * 2); g.fill();
  g.fillRect(x - 4, baseY - 13, 2.4, 13);
  g.fillRect(x + 4, baseY - 13, 2.4, 13);
  g.fillRect(x - 8, baseY - 2, 7, 2.2);
  g.fillRect(x + 2, baseY - 2, 7, 2.2);
}

function drawSilhouetteDuck(g, x, baseY) {
  g.fillStyle = '#0a0a0a';
  g.beginPath(); g.ellipse(x, baseY - 16, 18, 10, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(x - 14, baseY - 20); g.lineTo(x - 27, baseY - 27);
  g.lineTo(x - 16, baseY - 13); g.closePath(); g.fill();
  g.beginPath(); g.ellipse(x + 11, baseY - 29, 5.5, 8.5, -0.24, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(x + 14, baseY - 37, 6, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(x + 19, baseY - 39); g.lineTo(x + 29, baseY - 36);
  g.lineTo(x + 19, baseY - 33); g.closePath(); g.fill();
  g.fillRect(x - 4, baseY - 8, 2, 8);
  g.fillRect(x + 4, baseY - 8, 2, 8);
  g.fillRect(x - 8, baseY - 1, 7, 2);
  g.fillRect(x + 2, baseY - 1, 7, 2);
}

function drawSilhouetteDog(g, x, baseY) {
  g.fillStyle = '#0a0a0a';
  // Sitting haunch, chest, head, floppy ear and tail.
  g.beginPath(); g.ellipse(x - 3, baseY - 15, 17, 14, 0.15, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(x + 4, baseY - 30, 10, 18, 0.16, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(x + 8, baseY - 48, 10, 0, Math.PI * 2); g.fill();
  g.fillRect(x + 14, baseY - 46, 9, 6);
  g.beginPath(); g.ellipse(x - 1, baseY - 45, 5, 11, -0.25, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(x - 17, baseY - 8); g.quadraticCurveTo(x - 27, baseY - 22, x - 25, baseY - 35);
  g.lineTo(x - 21, baseY - 32); g.quadraticCurveTo(x - 22, baseY - 18, x - 12, baseY - 7);
  g.closePath(); g.fill();
  g.fillRect(x + 10, baseY - 16, 4, 16);
  g.fillRect(x + 17, baseY - 16, 4, 16);
  g.fillRect(x + 7, baseY - 2, 9, 2.5);
  g.fillRect(x + 14, baseY - 2, 9, 2.5);
}

function drawSilhouettePig(g, x, baseY) {
  g.fillStyle = '#0a0a0a';
  g.beginPath(); g.ellipse(x - 4, baseY - 18, 21, 13, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(x + 15, baseY - 22, 11, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(x + 25, baseY - 19, 6, 5, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(x + 8, baseY - 31); g.lineTo(x + 5, baseY - 42);
  g.lineTo(x + 14, baseY - 34); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(x + 18, baseY - 33); g.lineTo(x + 24, baseY - 42);
  g.lineTo(x + 25, baseY - 31); g.closePath(); g.fill();
  [-17, -8, 8, 16].forEach(function (dx) {
    g.fillRect(x + dx, baseY - 9, 4, 9);
    g.fillRect(x + dx - 1, baseY - 1, 6, 2);
  });
  g.beginPath(); g.moveTo(x - 24, baseY - 23); g.quadraticCurveTo(x - 30, baseY - 28, x - 27, baseY - 17);
  g.closePath(); g.fill();
}

function drawSilhouetteSheep(g, x, baseY) {
  g.fillStyle = '#0a0a0a';
  // Fluffy wool cloud.
  [[-12, -20, 11], [-1, -25, 12], [11, -21, 11], [16, -13, 9], [-17, -12, 9],
   [0, -14, 12], [-7, -30, 8], [7, -31, 8]].forEach(function (c) {
    g.beginPath(); g.arc(x + c[0], baseY + c[1], c[2], 0, Math.PI * 2); g.fill();
  });
  // Head facing left.
  g.beginPath(); g.ellipse(x - 23, baseY - 27, 8.5, 10, -0.2, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(x - 29, baseY - 24, 5, 4, 0, 0, Math.PI * 2); g.fill();
  g.fillRect(x - 25, baseY - 13, 3, 13);
  g.fillRect(x - 10, baseY - 9, 4, 9);
  g.fillRect(x + 10, baseY - 9, 4, 9);
  g.fillRect(x - 27, baseY - 1, 7, 2);
  g.fillRect(x - 13, baseY - 1, 8, 2);
  g.fillRect(x + 7, baseY - 1, 9, 2);
}

function drawSprig(g, x, y0, dirY) {
  g.save();
  g.strokeStyle = '#35472f';
  g.fillStyle = '#35472f';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(x, y0);
  g.quadraticCurveTo(x + dirY * 18, y0 - 35, x + dirY * 8, y0 - 76);
  g.stroke();
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const px = x + dirY * (14 * t + 2 * Math.sin(t * Math.PI));
    const py = y0 - t * 70;
    const side = i % 2 ? 1 : -1;
    g.beginPath();
    g.ellipse(px + side * 8 * dirY, py - 2, 9, 4, side * dirY * 0.6, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

function createSignTexture() {
  const c = makeCanvas(TEX_SIGN, TEX_SIGN);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;

  // Logical 432 x 256 drawing space flattened to 256 x 256 pixels (the UVs
  // stretch it back across the 1.35 x 0.80 m board so pixels stay square).
  const VW = 432, VH = 256;
  g.save();
  g.scale(256 / VW, 1);

  // Slightly weathered off-white painted board.
  g.fillStyle = '#eaece8';
  g.fillRect(0, 0, VW, VH);
  let seed = 7207;
  for (let i = 0; i < 520; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % VW;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed % VH;
    const k = (seed >>> 8) % 5;
    if (k === 0) g.fillStyle = 'rgba(162,158,144,0.28)';
    else if (k === 1) g.fillStyle = 'rgba(255,255,250,0.38)';
    else g.fillStyle = 'rgba(190,188,175,0.16)';
    g.fillRect(x, y, 1 + (k % 2), 1);
  }

  // Thin black inner border following the scalloped contour.
  g.strokeStyle = '#111111';
  g.lineWidth = 4;
  g.beginPath();
  BOARD_PTS.forEach(function (p, i) {
    const px = VW * 0.5 + (p[0] / 0.675) * (VW * 0.5) * 0.90;
    const py = VH * 0.5 - (p[1] / 0.400) * (VH * 0.5) * 0.90;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  });
  g.closePath();
  g.stroke();

  // Arched bold sans-serif header.
  g.fillStyle = '#0a0a0a';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const family = '"Arial Narrow", "DejaVu Sans Condensed", Arial, sans-serif';
  g.font = '900 35px ' + family;
  const header = 'MCDONALD FARM';
  const chars = header.split('');
  const widths = chars.map(function (ch) { return g.measureText(ch).width; });
  let total = widths.reduce(function (a, b) { return a + b; }, 0) + (chars.length - 1) * 1.2;
  let cursor = VW * 0.5 - total * 0.5;
  chars.forEach(function (ch, i) {
    const cx = cursor + widths[i] * 0.5;
    const t = (cx - VW * 0.5) / 176;
    const cy = 66 - (1 - t * t) * 14;
    g.save();
    g.translate(cx, cy);
    g.rotate(t * 0.13);
    g.fillText(ch, 0, 0);
    g.restore();
    cursor += widths[i] + 1.2;
  });

  function grassStrip(x0, x1, y) {
    g.fillStyle = '#6f8a52';
    g.fillRect(x0, y, x1 - x0, 7);
    g.fillStyle = '#4d6a3d';
    for (let x = x0 + 2; x < x1 - 2; x += 7) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 2, y - 4);
      g.lineTo(x + 4, y);
      g.closePath();
      g.fill();
    }
  }

  // Top silhouette row: chicken left, duck right.
  grassStrip(112, 320, 143);
  drawSilhouetteChicken(g, 166, 143);
  drawSilhouetteDuck(g, 272, 143);

  // Middle silhouette row: sitting dog, pig, sheep.
  grassStrip(96, 336, 207);
  drawSilhouetteDog(g, 145, 207);
  drawSilhouettePig(g, 215, 207);
  drawSilhouetteSheep(g, 286, 207);

  // Curved leafy botanical sprigs flanking the rows.
  drawSprig(g, 64, 204, 1);
  drawSprig(g, 368, 204, -1);

  // Bottom centered date line.
  g.fillStyle = '#0a0a0a';
  g.font = '900 23px ' + family;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('EST. 2019', VW * 0.5, 228);

  // Light scuffs over the artwork.
  seed = 1867;
  for (let i = 0; i < 90; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % VW;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed % VH;
    g.fillStyle = 'rgba(234,236,232,0.45)';
    g.fillRect(x, y, 2 + (i % 3), 1);
  }
  g.restore();
  return pixelTexture(c, false);
}

function makeBoardShape(sx, sy) {
  const s = new THREE.Shape();
  BOARD_PTS.forEach(function (p, i) {
    const x = p[0] * sx, y = p[1] * sy;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  });
  s.closePath();
  return s;
}

function faceGeometry(shape) {
  const geo = new THREE.ShapeGeometry(shape);
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const w = Math.max(0.001, bb.max.x - bb.min.x);
  const h = Math.max(0.001, bb.max.y - bb.min.y);
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) - bb.min.x) / w, (pos.getY(i) - bb.min.y) / h);
  }
  uv.needsUpdate = true;
  return geo;
}

function addVertexShade(geo, shadeFn) {
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const s = shadeFn(pos.getX(i), pos.getY(i), pos.getZ(i));
    colors[i * 3] = s;
    colors[i * 3 + 1] = s * 0.97;
    colors[i * 3 + 2] = s * 0.90;
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

function makeBox(w, h, d, mat, x, y, z, name, shadeFn) {
  const geo = new THREE.BoxGeometry(w, h, d);
  if (shadeFn) addVertexShade(geo, shadeFn);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (name) mesh.name = name;
  return mesh;
}

export function createMcDonaldFarmSign(options = {}) {
  const group = new THREE.Group();
  group.name = options.name || 'McDonaldFarmSign';

  const woodTex = createWoodTexture();
  const metalTex = createMetalTexture();
  const signTex = createSignTexture();

  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex, color: 0xffffff, roughness: 0.9, metalness: 0.05,
    flatShading: true, vertexColors: true
  });
  woodMat.name = 'mcdonaldFarmDarkPaintedWood';

  const metalMat = new THREE.MeshStandardMaterial({
    map: metalTex, color: 0x626b70, roughness: 0.62, metalness: 0.55,
    flatShading: true
  });
  metalMat.name = 'mcdonaldFarmBracketMetal';

  const chainMat = new THREE.MeshStandardMaterial({
    map: metalTex, color: 0x7a8388, roughness: 0.58, metalness: 0.72,
    flatShading: true
  });
  chainMat.name = 'mcdonaldFarmChainMetal';

  const rimMat = new THREE.MeshStandardMaterial({
    map: metalTex, color: 0x3c4247, roughness: 0.65, metalness: 0.5,
    flatShading: true
  });
  rimMat.name = 'mcdonaldFarmBoardRim';

  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissiveMap: signTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.05,
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true
  });
  signMat.name = 'mcdonaldFarmSignFace';

  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x25292c,
    emissive: new THREE.Color(0xffe6b8),
    emissiveIntensity: 0,
    roughness: 0.35,
    metalness: 0.15,
    flatShading: true
  });
  lensMat.name = 'mcdonaldFarmFloodLens';

  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xffe6b8,
    transparent: true,
    opacity: 0.12,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false
  });
  coneMat.name = 'mcdonaldFarmVolumetricCone';

  /* ---------- frame: two timber posts + top crossbar ---------- */
  const POST_X = 0.825;
  const POST_H = 2.4;
  const POST_W = 0.14;
  const postShade = function (x, y, z) {
    const t = Math.max(0, Math.min(1, (y + POST_H * 0.5) / POST_H));
    return 0.68 + 0.32 * t;
  };
  [-POST_X, POST_X].forEach(function (x, i) {
    const post = makeBox(POST_W, POST_H, POST_W, woodMat, x, POST_H * 0.5, 0,
      i ? 'McDonaldFarmPostRight' : 'McDonaldFarmPostLeft', postShade);
    group.add(post);
  });
  const crossbarShade = function (x, y, z) {
    return 0.84 + 0.16 * Math.cos((x / 0.925) * Math.PI * 0.5);
  };
  group.add(makeBox(1.85, 0.14, 0.14, woodMat, 0, 2.33, 0,
    'McDonaldFarmCrossbar', crossbarShade));

  // Dark L corner brackets + low-poly hex bolt heads on front and back.
  const boltGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.026, 6);
  [-1, 1].forEach(function (sideX) {
    [-1, 1].forEach(function (sideZ) {
      const z = sideZ * 0.088;
      const bx = sideX * 0.825;
      group.add(makeBox(0.22, 0.042, 0.042, metalMat,
        bx - sideX * 0.115, 2.255, z, 'McDonaldFarmBracketArm'));
      group.add(makeBox(0.042, 0.22, 0.042, metalMat,
        bx - sideX * 0.028, 2.125, z, 'McDonaldFarmBracketArm'));
      [[bx - sideX * 0.17, 2.255], [bx - sideX * 0.028, 2.07]].forEach(function (p) {
        const bolt = new THREE.Mesh(boltGeo, metalMat);
        bolt.position.set(p[0], p[1], z + sideZ * 0.022);
        bolt.rotation.x = Math.PI / 2;
        bolt.name = 'McDonaldFarmHexBolt';
        group.add(bolt);
      });
    });
  });

  /* ---------- hanging assembly pivot + chains ---------- */
  const signPivot = new THREE.Group();
  signPivot.name = 'McDonaldFarmSignPivot';
  signPivot.position.set(0, 2.26, 0);
  group.add(signPivot);

  const linkGeo = new THREE.TorusGeometry(0.032, 0.012, 4, 5);
  [-0.52, 0.52].forEach(function (cx) {
    for (let i = 0; i < 5; i++) {
      const link = new THREE.Mesh(linkGeo, chainMat);
      link.position.set(cx, -0.038 - i * 0.076, 0);
      link.rotation.y = (i % 2) ? Math.PI * 0.5 : 0;
      link.scale.set(1.0, 1.35, 1.0);
      link.castShadow = true;
      link.name = 'McDonaldFarmChainLink';
      signPivot.add(link);
    }
  });

  /* ---------- scalloped oval signboard ---------- */
  const boardGroup = new THREE.Group();
  boardGroup.name = 'McDonaldFarmSignboard';
  boardGroup.position.set(0, -0.78, 0);
  signPivot.add(boardGroup);

  const outerShape = makeBoardShape(1.0, 1.0);
  const rimGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: 0.04, bevelEnabled: false, steps: 1, curveSegments: 1
  });
  rimGeo.translate(0, 0, -0.02);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.castShadow = true;
  rim.receiveShadow = true;
  rim.name = 'McDonaldFarmBoardRim';
  boardGroup.add(rim);

  const innerShape = makeBoardShape(0.92, 0.90);
  const faceGeo = faceGeometry(innerShape);
  const faceFront = new THREE.Mesh(faceGeo, signMat);
  faceFront.position.z = 0.022;
  faceFront.name = 'McDonaldFarmSignFaceFront';
  boardGroup.add(faceFront);
  const faceBack = new THREE.Mesh(faceGeo, signMat);
  faceBack.position.z = -0.022;
  faceBack.rotation.y = Math.PI;
  faceBack.name = 'McDonaldFarmSignFaceBack';
  boardGroup.add(faceBack);

  /* ---------- ground floodlight fixtures, spotlights & cones ---------- */
  const stakeMat = new THREE.MeshStandardMaterial({
    color: 0x3b4348, roughness: 0.7, metalness: 0.45, flatShading: true
  });
  stakeMat.name = 'mcdonaldFarmStakeMetal';
  const spotLights = [];
  const cones = [];
  const fixtureTarget = new THREE.Vector3(0, 1.50, 0);
  const targetObj = new THREE.Object3D();
  targetObj.position.copy(fixtureTarget);
  group.add(targetObj);

  [-0.45, 0.45].forEach(function (fx, idx) {
    const fz = 0.85;
    const fy = 0.20;
    const stake = makeBox(0.035, 0.20, 0.035, stakeMat, fx, 0.10, fz,
      'McDonaldFarmFloodStake');
    group.add(stake);

    const fixture = new THREE.Group();
    fixture.name = 'McDonaldFarmFloodFixture';
    fixture.position.set(fx, fy, fz);
    const dir = new THREE.Vector3(0, 1.50, 0).sub(fixture.position).normalize();
    fixture.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    group.add(fixture);
    const housing = makeBox(0.14, 0.10, 0.16, stakeMat, 0, 0, 0,
      'McDonaldFarmFloodHousing');
    fixture.add(housing);
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.10, 0.06), lensMat);
    lens.position.set(0, 0, 0.0815);
    lens.name = 'McDonaldFarmFloodLens';
    fixture.add(lens);

    const spot = new THREE.SpotLight(0xffe6b8, 0, 6.0, 0.52, 0.65, 1.5);
    spot.name = 'McDonaldFarmSpotlight';
    spot.position.set(fx, fy + 0.025, fz);
    spot.target = targetObj;
    spot.castShadow = false;
    group.add(spot);
    spotLights.push(spot);

    // Low-poly additive translucent cone from fixture toward sign center.
    const len = new THREE.Vector3().copy(fixtureTarget).sub(new THREE.Vector3(fx, fy, fz)).length() * 0.86;
    const coneGeo = new THREE.CylinderGeometry(0.40, 0.045, len, 5, 1, true);
    const cone = new THREE.Mesh(coneGeo, coneMat);
    const from = new THREE.Vector3(fx, fy, fz);
    const to = fixtureTarget;
    const cdir = new THREE.Vector3().copy(to).sub(from).normalize();
    cone.position.copy(from).addScaledVector(cdir, len * 0.5);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), cdir);
    cone.name = 'McDonaldFarmLightCone' + (idx + 1);
    cone.visible = false;
    cone.renderOrder = 3;
    group.add(cone);
    cones.push(cone);
  });

  /* ---------- transform, colliders & controller API ---------- */
  const pos = options.position || { x: 0, y: 0, z: 0 };
  if (Array.isArray(pos)) {
    group.position.set(Number(pos[0]) || 0, Number(pos[1]) || 0, Number(pos[2]) || 0);
  } else {
    group.position.set(Number(pos.x) || 0, Number(pos.y) || 0, Number(pos.z) || 0);
  }
  group.rotation.y = Number(options.rotationY) || 0;

  const colliders = [new THREE.Box3(), new THREE.Box3()];
  const _c = new THREE.Vector3();
  function updateColliders() {
    group.updateWorldMatrix(true, true);
    [-POST_X, POST_X].forEach(function (px, i) {
      const box = colliders[i];
      box.makeEmpty();
      for (let dx = -0.08; dx <= 0.08; dx += 0.16) {
        for (let dy = 0; dy <= 2.4; dy += 2.4) {
          for (let dz = -0.08; dz <= 0.08; dz += 0.16) {
            _c.set(px + dx, dy, dz).applyMatrix4(group.matrixWorld);
            box.expandByPoint(_c);
          }
        }
      }
      box.size = new THREE.Vector3(0.16, 2.4, 0.16);
      box.position = box.getCenter(new THREE.Vector3());
    });
    return colliders;
  }
  updateColliders();

  let elapsedAccum = 0;
  function update(delta, elapsedTime) {
    const dt = Number(delta) || 0;
    let t;
    if (typeof elapsedTime === 'number' && isFinite(elapsedTime)) {
      t = elapsedTime;
    } else {
      elapsedAccum += dt;
      t = elapsedAccum;
    }
    signPivot.rotation.x =
      Math.sin(t * 1.6) * 0.035 + Math.sin(t * 2.7) * 0.012;
    signPivot.rotation.z = Math.cos(t * 1.1) * 0.008;
  }

  function setNightMode(isNight) {
    const n = !!isNight;
    for (let i = 0; i < spotLights.length; i++) spotLights[i].intensity = n ? 2.4 : 0;
    for (let i = 0; i < cones.length; i++) cones[i].visible = n;
    coneMat.opacity = n ? 0.12 : 0;
    lensMat.color.setHex(n ? 0xffe6b8 : 0x25292c);
    lensMat.emissiveIntensity = n ? 1.9 : 0;
    signMat.emissiveIntensity = n ? 0.34 : 0.04;
    group.userData.isNight = n;
    return n;
  }

  const textures = [woodTex, metalTex, signTex];
  function dispose() {
    const geos = new Set();
    const mats = new Set();
    const texs = new Set(textures);
    group.traverse(function (o) {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) {
        const list = Array.isArray(o.material) ? o.material : [o.material];
        list.forEach(function (m) { mats.add(m); });
      }
    });
    geos.forEach(function (g) { g.dispose(); });
    mats.forEach(function (m) {
      if (m.map) texs.add(m.map);
      if (m.emissiveMap) texs.add(m.emissiveMap);
      m.dispose();
    });
    texs.forEach(function (t) { if (t && t.dispose) t.dispose(); });
    if (group.parent) group.parent.remove(group);
  }

  const controller = {
    group: group,
    colliders: colliders,
    update: update,
    setNightMode: setNightMode,
    updateColliders: updateColliders,
    dispose: dispose
  };
  group.userData.batchableRoot = true;
  if (signPivot && signPivot.traverse) {
    signPivot.traverse(function (o) { o.userData = o.userData || {}; o.userData.dynamic = true; });
  }
  group.userData.colliders = colliders;
  group.userData.update = update;
  group.userData.setNightMode = setNightMode;
  group.userData.updateColliders = updateColliders;
  group.userData.dispose = dispose;

  setNightMode(options.isNight === true);
  update(0, 0);
  return controller;
}

export default createMcDonaldFarmSign;
