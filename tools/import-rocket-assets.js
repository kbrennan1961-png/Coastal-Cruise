#!/usr/bin/env node
'use strict';

/* Bake the supplied V2 Rocket glTF into the game's offline AssetLoader format.
 *
 * Usage: node tools/import-rocket-assets.js [scene.gltf] [output.js] [manifest.json]
 *
 * The source archive is retained in assets/downloaded_src/v2_rocket/. No Blender
 * or network access is needed: this script reads scene.bin, applies every glTF
 * node transform, turns the nose from source +Y to runtime +Z, centres the bounds,
 * and embeds indexed geometry plus vertex colours in js/RocketAssets.js.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const INPUT = path.resolve(process.argv[2] || path.join(ROOT, 'assets/downloaded_src/v2_rocket/scene.gltf'));
const OUTPUT = path.resolve(process.argv[3] || path.join(ROOT, 'js/RocketAssets.js'));
const MANIFEST = path.resolve(process.argv[4] || path.join(ROOT, 'assets/models/v2_rocket.manifest.json'));
const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const SOURCE = {
  title: 'V2 Rocket',
  author: 'Diccbudd',
  authorUrl: 'https://sketchfab.com/Diccbudd',
  modelUrl: 'https://sketchfab.com/3d-models/v2-rocket-c12726a34e534e53af7134e22b1f9cca',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  attribution: 'This work is based on "V2 Rocket" (https://sketchfab.com/3d-models/v2-rocket-c12726a34e534e53af7134e22b1f9cca) by Diccbudd (https://sketchfab.com/Diccbudd) licensed under CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/).',
  gltf: 'assets/downloaded_src/v2_rocket/scene.gltf',
  binary: 'assets/downloaded_src/v2_rocket/scene.bin',
  licenseFile: 'assets/downloaded_src/v2_rocket/license.txt'
};

function multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      let value = 0;
      for (let k = 0; k < 4; k++) value += a[k * 4 + row] * b[column * 4 + k];
      out[column * 4 + row] = value;
    }
  }
  return out;
}

function nodeMatrix(node) {
  if (node.matrix) return node.matrix.slice();
  const t = node.translation || [0, 0, 0];
  const q = node.rotation || [0, 0, 0, 1];
  const s = node.scale || [1, 1, 1];
  const x = q[0], y = q[1], z = q[2], w = q[3];
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  return [
    (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
    (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
    (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1
  ];
}

function transformPoint(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[14],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]
  ];
}

function transformDirection(m, p) {
  const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2];
  const y = m[1] * p[1] + m[5] * p[1] + m[9] * p[2];
  const z = m[2] * p[0] + m[6] * p[1] + m[10] * p[2];
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

// Rotate source nose +Y to runtime +Z. Source -Z becomes runtime +Y.
function normalizePoint(p) { return [p[0], -p[2], p[1]]; }

function readAccessor(gltf, binary, index) {
  const accessor = gltf.accessors[index];
  const view = gltf.bufferViews[accessor.bufferView];
  const components = COMPONENTS[accessor.type];
  const sizes = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
  const size = sizes[accessor.componentType];
  if (!components || !size || view == null) throw new Error('Unsupported accessor ' + index);
  const stride = view.byteStride || components * size;
  const base = (view.byteOffset || 0) + (accessor.byteOffset || 0);
  const out = new Float64Array(accessor.count * components);
  for (let i = 0; i < accessor.count; i++) {
    for (let c = 0; c < components; c++) {
      const offset = base + i * stride + c * size;
      let value;
      if (accessor.componentType === 5126) value = binary.readFloatLE(offset);
      else if (accessor.componentType === 5125) value = binary.readUInt32LE(offset);
      else if (accessor.componentType === 5123) value = binary.readUInt16LE(offset);
      else if (accessor.componentType === 5122) value = binary.readInt16LE(offset);
      else if (accessor.componentType === 5121) value = binary.readUInt8(offset);
      else value = binary.readInt8(offset);
      if (accessor.normalized && accessor.componentType !== 5126) {
        const maximum = accessor.componentType === 5121 ? 255 : accessor.componentType === 5123 ? 65535 : 1;
        value = Math.max(-1, value / maximum);
      }
      out[i * components + c] = value;
    }
  }
  return out;
}

function base64(typed) {
  return Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength).toString('base64');
}

function rounded(value) {
  const result = Math.round(value * 100000) / 100000;
  return Object.is(result, -0) ? 0 : result;
}

function emptyBounds() {
  return { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
}

function include(bounds, point) {
  for (let axis = 0; axis < 3; axis++) {
    bounds.min[axis] = Math.min(bounds.min[axis], point[axis]);
    bounds.max[axis] = Math.max(bounds.max[axis], point[axis]);
  }
}

function cleanBounds(bounds) {
  return { min: bounds.min.map(rounded), max: bounds.max.map(rounded) };
}

const gltf = JSON.parse(fs.readFileSync(INPUT, 'utf8'));
if (!gltf.buffers || gltf.buffers.length !== 1 || !gltf.buffers[0].uri) {
  throw new Error('Expected the supplied glTF with one external scene.bin buffer');
}
const binaryPath = path.resolve(path.dirname(INPUT), gltf.buffers[0].uri);
const binary = fs.readFileSync(binaryPath);
const nodes = gltf.nodes || [];
const world = new Array(nodes.length).fill(null);
const parents = new Array(nodes.length).fill(-1);
nodes.forEach((node, index) => (node.children || []).forEach(child => { parents[child] = index; }));
const scene = gltf.scenes && gltf.scenes[gltf.scene || 0];
const roots = scene && scene.nodes || nodes.map((_, index) => index).filter(index => parents[index] < 0);
function visit(index, parentMatrix) {
  world[index] = multiply(parentMatrix, nodeMatrix(nodes[index]));
  (nodes[index].children || []).forEach(child => visit(child, world[index]));
}
roots.forEach(root => visit(root, IDENTITY));

const sourceBounds = emptyBounds();
const orientedBounds = emptyBounds();
const records = [];
let triangles = 0;

nodes.forEach((node, nodeIndex) => {
  if (node.mesh == null || !world[nodeIndex]) return;
  const matrix = world[nodeIndex];
  const mesh = gltf.meshes[node.mesh];
  mesh.primitives.forEach((primitive, primitiveIndex) => {
    if ((primitive.mode == null ? 4 : primitive.mode) !== 4) {
      throw new Error('Only triangle primitives are supported');
    }
    const positions = readAccessor(gltf, binary, primitive.attributes.POSITION);
    const normals = primitive.attributes.NORMAL == null ? null :
      readAccessor(gltf, binary, primitive.attributes.NORMAL);
    const indices = primitive.indices == null ?
      Array.from({ length: positions.length / 3 }, (_, index) => index) :
      Array.from(readAccessor(gltf, binary, primitive.indices));
    const material = primitive.material == null ? {} : gltf.materials[primitive.material];
    const pbr = material.pbrMetallicRoughness || {};
    if (pbr.baseColorTexture) throw new Error('This compact baker expects the supplied untextured V2 materials');
    const factor = pbr.baseColorFactor || [1, 1, 1, 1];
    const transformed = [];
    const transformedNormals = [];
    for (let i = 0; i < positions.length / 3; i++) {
      const sourcePoint = transformPoint(matrix, [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]]);
      const sourceNormal = normals ? transformDirection(matrix,
        [normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]]) : [0, 1, 0];
      include(sourceBounds, sourcePoint);
      const point = normalizePoint(sourcePoint);
      const normal = normalizePoint(sourceNormal);
      include(orientedBounds, point);
      transformed.push(...point);
      transformedNormals.push(...normal);
    }
    records.push({
      name: node.name + '_' + primitiveIndex,
      materialName: material.name || 'material_' + primitive.material,
      positions: transformed,
      normals: transformedNormals,
      indices,
      factor: factor.slice(0, 3)
    });
    triangles += Math.floor(indices.length / 3);
  });
});

if (!records.length || !orientedBounds.min.every(Number.isFinite)) throw new Error('No V2 geometry found');
const center = orientedBounds.min.map((value, axis) => (value + orientedBounds.max[axis]) * 0.5);
const centeredBounds = emptyBounds();
const parts = records.map(record => {
  const colors = [];
  for (let i = 0; i < record.positions.length / 3; i++) {
    for (let axis = 0; axis < 3; axis++) record.positions[i * 3 + axis] -= center[axis];
    const point = record.positions.slice(i * 3, i * 3 + 3);
    include(centeredBounds, point);
    colors.push(...record.factor);
  }
  const IndexArray = record.positions.length / 3 > 65535 ? Uint32Array : Uint16Array;
  return {
    role: 'body',
    sourceNode: record.name,
    materialName: record.materialName,
    position: base64(new Float32Array(record.positions)),
    normal: base64(new Float32Array(record.normals)),
    colors: base64(new Float32Array(colors)),
    vertexColors: true,
    indexType: IndexArray === Uint32Array ? 5125 : 5123,
    index: base64(new IndexArray(record.indices))
  };
});

const bounds = cleanBounds(centeredBounds);
const dimensions = bounds.max.map((value, axis) => rounded(value - bounds.min[axis]));
const model = {
  kind: 'rocket',
  scale: 1,
  displayName: 'V2 Rocket',
  source: SOURCE.modelUrl,
  bounds,
  dimensionsMeters: dimensions,
  triangles,
  forwardAxis: [0, 0, 1],
  noseSign: 1,
  upAxis: [0, 1, 0],
  origin: 'bounding-box centre',
  parts,
  animationClips: [],
  provenance: SOURCE
};
const data = {
  version: 1,
  generatedBy: 'tools/import-rocket-assets.js',
  coordinateSystem: {
    units: 'source units (metre-scale)', forwardAxis: [0, 0, 1], upAxis: [0, 1, 0],
    origin: 'bounding-box centre', sourceForwardAxis: [0, 1, 0], normalizationRotationX: Math.PI / 2
  },
  source: SOURCE,
  textures: {},
  models: { v2_rocket: model }
};
const wrapper = '/* Generated by tools/import-rocket-assets.js - do not edit by hand. */\n' +
  '(function () {\n  \'use strict\';\n  const CC = window.CC = window.CC || {};\n' +
  '  const data = ' + JSON.stringify(data) + ';\n' +
  '  CC.GeneratedAssets = CC.GeneratedAssets || { textures: {}, models: {} };\n' +
  '  CC.GeneratedAssets.textures = CC.GeneratedAssets.textures || {};\n' +
  '  CC.GeneratedAssets.models = CC.GeneratedAssets.models || {};\n' +
  '  Object.assign(CC.GeneratedAssets.textures, data.textures);\n' +
  '  Object.assign(CC.GeneratedAssets.models, data.models);\n' +
  '  CC.RocketAssets = data;\n' +
  '})();\n';
fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
fs.mkdirSync(path.dirname(MANIFEST), { recursive: true });
fs.writeFileSync(OUTPUT, wrapper);
fs.writeFileSync(MANIFEST, JSON.stringify({
  version: 1,
  generatedBy: data.generatedBy,
  modelKey: 'v2_rocket',
  source: SOURCE,
  sourceBounds: cleanBounds(sourceBounds),
  normalizedBounds: bounds,
  dimensions,
  forwardAxis: [0, 0, 1],
  upAxis: [0, 1, 0],
  origin: model.origin,
  triangles,
  parts: parts.length,
  notes: 'Source +Y nose rotated to runtime +Z; full source bounds centred. AssetLoader.buildModel applies its normal ground offset to group.position.y; RocketLauncherTEL.attachRocket removes that offset through Box3 normalization.'
}, null, 2) + '\n');
console.log('v2_rocket: ' + triangles + ' triangles, ' + parts.length + ' parts, ' + dimensions.join(' x '));
console.log('normalized bounds:', JSON.stringify(bounds));
console.log('wrote ' + path.relative(ROOT, OUTPUT) + ' (' + Math.round(wrapper.length / 1024) + ' KiB)');
console.log('wrote ' + path.relative(ROOT, MANIFEST));
