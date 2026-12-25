#!/usr/bin/env node
'use strict';
/* Bake normalized weapon GLBs into js/WeaponAssets.js for offline file:// use.
 *
 * Usage:
 *   node tools/import-weapon-assets.js [spec.json] [output.js] [manifest.json] [temp-dir]
 *
 * Defaults match tools/weapon-pack-spec.json. Geometry is merged by baseColor
 * texture/material flags, indexed and base64 encoded. Embedded baseColor images
 * are compacted with the existing Pillow optimizer. CC.WeaponAssets is assigned
 * the complete data object and the same records are registered in
 * CC.GeneratedAssets for CC.AssetLoader.buildModel compatibility.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SPEC_PATH = path.resolve(process.argv[2] || path.join(__dirname, 'weapon-pack-spec.json'));
const OUTJS = path.resolve(process.argv[3] || path.join(ROOT, 'js/WeaponAssets.js'));
const MANIFEST = path.resolve(process.argv[4] || path.join(ROOT, 'assets/models/weapons/manifest.json'));
const TMP = path.resolve(process.argv[5] || '/tmp/opencode/weapon-assets-bake');
const SPEC = JSON.parse(fs.readFileSync(SPEC_PATH, 'utf8'));
const COMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

fs.mkdirSync(TMP, { recursive: true });
fs.mkdirSync(path.dirname(OUTJS), { recursive: true });
fs.mkdirSync(path.dirname(MANIFEST), { recursive: true });

function readGLB(file) {
  const data = fs.readFileSync(file);
  if (data.length < 20 || data.readUInt32LE(0) !== 0x46546c67) throw new Error('Not a GLB: ' + file);
  let offset = 12;
  let json = null;
  let binary = null;
  while (offset + 8 <= data.length) {
    const length = data.readUInt32LE(offset);
    const type = data.subarray(offset + 4, offset + 8).toString('ascii');
    const chunk = data.subarray(offset + 8, offset + 8 + length);
    if (type === 'JSON') json = JSON.parse(chunk.toString('utf8'));
    if (type === 'BIN\0') binary = chunk;
    offset += 8 + length;
  }
  if (!json || !binary) throw new Error('Incomplete GLB: ' + file);
  return { json, binary };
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

function transformPoint(matrix, point) {
  return [
    matrix[0] * point[0] + matrix[4] * point[1] + matrix[8] * point[2] + matrix[12],
    matrix[1] * point[0] + matrix[5] * point[1] + matrix[9] * point[2] + matrix[13],
    matrix[2] * point[0] + matrix[6] * point[1] + matrix[10] * point[2] + matrix[14]
  ];
}

function transformDirection(matrix, direction) {
  const x = matrix[0] * direction[0] + matrix[4] * direction[1] + matrix[8] * direction[2];
  const y = matrix[1] * direction[0] + matrix[5] * direction[1] + matrix[9] * direction[2];
  const z = matrix[2] * direction[0] + matrix[6] * direction[1] + matrix[10] * direction[2];
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

function readAccessor(glb, index) {
  const accessor = glb.json.accessors[index];
  const view = glb.json.bufferViews[accessor.bufferView];
  const components = COMP[accessor.type];
  const componentSize = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[accessor.componentType];
  if (!components || !componentSize || view == null) throw new Error('Unsupported accessor ' + index);
  const stride = view.byteStride || components * componentSize;
  const base = (view.byteOffset || 0) + (accessor.byteOffset || 0);
  const data = new DataView(glb.binary.buffer, glb.binary.byteOffset, glb.binary.byteLength);
  const out = new Float64Array(accessor.count * components);
  for (let i = 0; i < accessor.count; i++) {
    for (let component = 0; component < components; component++) {
      const offset = base + i * stride + component * componentSize;
      let value;
      if (accessor.componentType === 5126) value = data.getFloat32(offset, true);
      else if (accessor.componentType === 5125) value = data.getUint32(offset, true);
      else if (accessor.componentType === 5123) value = data.getUint16(offset, true);
      else if (accessor.componentType === 5122) value = data.getInt16(offset, true);
      else if (accessor.componentType === 5121) value = data.getUint8(offset);
      else value = data.getInt8(offset);
      if (accessor.normalized && accessor.componentType !== 5126) {
        const maximum = accessor.componentType === 5121 ? 255 : accessor.componentType === 5123 ? 65535 : 1;
        value = Math.max(-1, value / maximum);
      }
      out[i * components + component] = value;
    }
  }
  return out;
}

function base64(typed) {
  return Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength).toString('base64');
}

function rounded(value, places) {
  const scale = Math.pow(10, places == null ? 5 : places);
  return Math.round(value * scale) / scale;
}

function srgbToHex(rgb) {
  let hex = 0;
  for (let i = 0; i < 3; i++) {
    const c = Math.max(0, Math.min(1, Number(rgb[i]) || 0));
    const s = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
    hex = (hex << 8) | Math.round(Math.max(0, Math.min(1, s)) * 255);
  }
  return hex;
}

function sanitize(value) {
  return String(value || 'texture').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'texture';
}

const textures = {};
const models = {};
const imageJobs = [];

function extractImage(glb, imageIndex, modelKey) {
  const image = glb.json.images[imageIndex];
  const name = sanitize(image.name || 'image_' + imageIndex);
  const key = 'weapon_' + modelKey + '_' + name + '_' + imageIndex;
  if (imageJobs.some(job => job.key === key)) return key;
  let bytes;
  let mime = 'image/png';
  let extension = '.png';
  if (image.bufferView != null) {
    const view = glb.json.bufferViews[image.bufferView];
    const start = view.byteOffset || 0;
    bytes = glb.binary.subarray(start, start + view.byteLength);
    mime = image.mimeType || mime;
  } else if (image.uri && image.uri.startsWith('data:')) {
    const comma = image.uri.indexOf(',');
    mime = image.uri.slice(5, comma).split(';')[0] || mime;
    bytes = Buffer.from(image.uri.slice(comma + 1), 'base64');
  } else {
    throw new Error('Weapon GLB has a non-embedded image: ' + modelKey + ' image ' + imageIndex);
  }
  if (mime === 'image/jpeg') extension = '.jpg';
  const src = path.join(TMP, key + '_raw' + extension);
  const dst = path.join(TMP, key + '_opt' + extension);
  fs.writeFileSync(src, bytes);
  imageJobs.push({ key, src, dst });
  return key;
}

function bakeModel(spec) {
  const file = path.resolve(ROOT, spec.modelPath);
  const glb = readGLB(file);
  const json = glb.json;
  const nodes = json.nodes || [];
  const world = new Array(nodes.length).fill(null);
  const parents = new Array(nodes.length).fill(-1);
  nodes.forEach((node, index) => (node.children || []).forEach(child => { parents[child] = index; }));
  const scene = json.scenes && json.scenes[json.scene || 0];
  const roots = scene && scene.nodes || nodes.map((_, index) => index).filter(index => parents[index] < 0);
  function visit(index, parentMatrix) {
    world[index] = multiply(parentMatrix, nodeMatrix(nodes[index]));
    (nodes[index].children || []).forEach(child => visit(child, world[index]));
  }
  roots.forEach(root => visit(root, IDENTITY));

  const parts = new Map();
  const bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  let triangles = 0;
  nodes.forEach((node, nodeIndex) => {
    if (node.mesh == null || !world[nodeIndex]) return;
    const matrix = world[nodeIndex];
    const mesh = json.meshes[node.mesh];
    for (const primitive of mesh.primitives) {
      const mode = primitive.mode == null ? 4 : primitive.mode;
      if (mode !== 4) throw new Error(spec.key + ': only triangle primitives are supported');
      const material = primitive.material != null ? json.materials[primitive.material] : {};
      const pbr = material.pbrMetallicRoughness || {};
      const factor = pbr.baseColorFactor || [1, 1, 1, 1];
      let texture = null;
      if (pbr.baseColorTexture && pbr.baseColorTexture.index != null) {
        const textureDefinition = json.textures[pbr.baseColorTexture.index];
        if (textureDefinition && textureDefinition.source != null) {
          texture = extractImage(glb, textureDefinition.source, spec.modelKey);
        }
      }
      const transparent = material.alphaMode === 'BLEND' || factor[3] < 0.999;
      const opacity = factor[3] < 0.999 ? rounded(factor[3], 3) : null;
      const alphaTest = material.alphaMode === 'MASK'
        ? (material.alphaCutoff != null ? material.alphaCutoff : 0.5) : 0;
      const emissive = material.emissiveFactor && material.emissiveFactor.some(value => value > 0.001)
        ? srgbToHex(material.emissiveFactor) : null;
      const tint = texture && factor.slice(0, 3).some(value => value < 0.999)
        ? srgbToHex(factor) : null;
      const vertexColors = !texture;
      const groupKey = [texture || 'color', transparent, opacity, alphaTest, emissive, tint].join('|');
      let part = parts.get(groupKey);
      if (!part) {
        part = {
          texture, transparent, opacity, alphaTest, emissive, tint, vertexColors,
          position: [], normal: [], uv: [], color: [], index: [], vertices: new Map()
        };
        parts.set(groupKey, part);
      }

      const positions = readAccessor(glb, primitive.attributes.POSITION);
      const normals = primitive.attributes.NORMAL != null ? readAccessor(glb, primitive.attributes.NORMAL) : null;
      const uvs = primitive.attributes.TEXCOORD_0 != null ? readAccessor(glb, primitive.attributes.TEXCOORD_0) : null;
      const indices = primitive.indices != null
        ? readAccessor(glb, primitive.indices) : Array.from({ length: positions.length / 3 }, (_, i) => i);
      const rows = new Array(positions.length / 3);
      for (let i = 0; i < rows.length; i++) {
        const p = transformPoint(matrix, [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]]);
        const n = normals
          ? transformDirection(matrix, [normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]]) : [0, 1, 0];
        const u = uvs ? uvs[i * 2] : 0;
        const v = uvs ? uvs[i * 2 + 1] : 0;
        const color = vertexColors ? factor.slice(0, 3) : [1, 1, 1];
        // Preserve UV seams and split normals so the low-poly silhouette and
        // hard-surface shading survive vertex deduplication.
        const key = [p.map(value => rounded(value, 6)).join(','), n.map(value => rounded(value, 5)).join(','),
          rounded(u, 6), rounded(v, 6), color.map(value => rounded(value, 4)).join(',')].join('|');
        let row = part.vertices.get(key);
        if (row == null) {
          row = part.position.length / 3;
          part.vertices.set(key, row);
          part.position.push(...p);
          part.normal.push(...n);
          if (texture) part.uv.push(u, v);
          if (vertexColors) part.color.push(...color);
        }
        rows[i] = row;
        for (let axis = 0; axis < 3; axis++) {
          bounds.min[axis] = Math.min(bounds.min[axis], p[axis]);
          bounds.max[axis] = Math.max(bounds.max[axis], p[axis]);
        }
      }
      for (let i = 0; i + 2 < indices.length; i += 3) {
        const a = rows[indices[i]], b = rows[indices[i + 1]], c = rows[indices[i + 2]];
        if (a === b || b === c || a === c) continue;
        part.index.push(a, b, c);
        triangles++;
      }
    }
  });

  const outputParts = [];
  for (const part of parts.values()) {
    const count = part.position.length / 3;
    if (!count || !part.index.length) continue;
    const IndexArray = count > 65535 ? Uint32Array : Uint16Array;
    const indices = new IndexArray(part.index);
    const out = {
      role: 'body',
      position: base64(new Float32Array(part.position)),
      normal: base64(new Float32Array(part.normal)),
      indexType: IndexArray === Uint32Array ? 5125 : 5123,
      index: base64(indices)
    };
    if (part.texture) {
      out.texture = part.texture;
      out.uv = base64(new Float32Array(part.uv));
    } else {
      out.colors = base64(new Float32Array(part.color));
      out.vertexColors = true;
    }
    if (part.transparent) out.transparent = true;
    if (part.opacity != null) out.opacity = part.opacity;
    if (part.alphaTest) out.alphaTest = part.alphaTest;
    if (part.emissive != null) {
      out.emissive = part.emissive;
      out.emissiveIntensity = 1;
    }
    if (part.tint != null) out.tint = part.tint;
    outputParts.push(out);
  }
  if (!outputParts.length || !bounds.min.every(Number.isFinite)) throw new Error(spec.key + ': no mesh geometry baked');

  const cleanBounds = {
    min: bounds.min.map(value => rounded(value)),
    max: bounds.max.map(value => rounded(value))
  };
  const dimensions = cleanBounds.max.map((value, axis) => rounded(value - cleanBounds.min[axis]));
  const muzzleOffset = [
    rounded(cleanBounds.max[0]),
    rounded(dimensions[1] * (spec.muzzleYRatio == null ? 0.25 : spec.muzzleYRatio)),
    0
  ];
  const longestAxis = ['x', 'y', 'z'][dimensions.indexOf(Math.max(...dimensions))];
  const record = {
    source: SPEC.source.modelUrl,
    kind: 'weapon',
    scale: 1,
    displayName: spec.displayName,
    category: spec.category,
    triangles,
    parts: outputParts,
    bounds: cleanBounds,
    dimensionsMeters: dimensions,
    longestAxis,
    barrelSign: 1,
    sourceBarrelSign: spec.sourceBarrelSign,
    forwardAxis: [1, 0, 0],
    upAxis: [0, 1, 0],
    muzzleOffsetApprox: muzzleOffset,
    animationClips: [],
    provenance: {
      title: SPEC.source.title,
      author: SPEC.source.author,
      authorUrl: SPEC.source.authorUrl,
      modelUrl: SPEC.source.modelUrl,
      license: SPEC.source.license,
      licenseUrl: SPEC.source.licenseUrl,
      sourceNode: spec.sourceNode,
      sourceMeshNode: spec.sourceMeshNode
    }
  };
  models[spec.modelKey] = record;
  const manifestEntry = {
    key: spec.key,
    displayName: spec.displayName,
    category: spec.category,
    modelKey: spec.modelKey,
    modelPath: spec.modelPath,
    iconPath: spec.iconPath,
    dimensionsMeters: dimensions,
    longestAxis,
    barrelSign: 1,
    sourceBarrelSign: spec.sourceBarrelSign,
    bounds: cleanBounds,
    muzzle: {
      offsetApprox: muzzleOffset,
      axis: [1, 0, 0],
      upAxis: [0, 1, 0],
      note: 'Approximate visual barrel tip in centered model-local metres; tune to the combat rig if needed.'
    },
    triangles,
    animationClips: [],
    sourceNode: spec.sourceNode
  };
  console.log(spec.key + ': ' + triangles + ' triangles, ' + outputParts.length + ' part(s), ' +
    dimensions.join(' x ') + ' m');
  return manifestEntry;
}

const manifestWeapons = SPEC.weapons.map(bakeModel);

if (imageJobs.length) {
  const jobsPath = path.join(TMP, 'images.json');
  const resultsPath = path.join(TMP, 'images-out.json');
  fs.writeFileSync(jobsPath, JSON.stringify(imageJobs));
  execFileSync('python3', [path.join(__dirname, 'optimize-aircraft-textures.py'), jobsPath, resultsPath], { stdio: 'inherit' });
  const results = JSON.parse(fs.readFileSync(resultsPath, 'utf8'));
  for (const job of imageJobs) {
    const result = results[job.key];
    if (!result) throw new Error('No optimized texture for ' + job.key);
    const bytes = fs.readFileSync(result.path);
    textures[job.key] = 'data:' + result.mime + ';base64,' + bytes.toString('base64');
    console.log(job.key + ': ' + result.width + 'x' + result.height + ', ' + Math.round(bytes.length / 1024) + ' KiB');
  }
}

const source = Object.assign({}, SPEC.source, {
  retainedFiles: 'assets/downloaded_src/weapons_pack_lowpoly_pro/',
  changes: 'Separated seven meshes, removed presentation layout, centered bounds, preserved metre scale and baseColor textures; no geometry decimation or clip authoring.'
});
const manifest = {
  version: 1,
  generatedBy: 'tools/import-weapon-assets.js',
  coordinateSystem: SPEC.coordinateSystem,
  source,
  weapons: manifestWeapons
};
fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');

const byKey = {};
manifestWeapons.forEach(entry => { byKey[entry.key] = entry; });
const data = {
  version: 1,
  generatedBy: 'tools/import-weapon-assets.js',
  notes: 'Offline CC BY 4.0 weapon meshes. Centered glTF Y-up geometry in metres, barrels +X. Textures and geometry are embedded for file:// use. Muzzle offsets are approximate visual positions.',
  coordinateSystem: SPEC.coordinateSystem,
  source,
  weapons: byKey,
  textures,
  models
};
const body = '/* Generated by tools/import-weapon-assets.js - do not edit by hand. */\n' +
  '(function () {\n  \'use strict\';\n  const CC = window.CC = window.CC || {};\n' +
  '  const data = ' + JSON.stringify(data) + ';\n' +
  '  CC.GeneratedAssets = CC.GeneratedAssets || { textures: {}, models: {} };\n' +
  '  CC.GeneratedAssets.textures = CC.GeneratedAssets.textures || {};\n' +
  '  CC.GeneratedAssets.models = CC.GeneratedAssets.models || {};\n' +
  '  Object.assign(CC.GeneratedAssets.textures, data.textures);\n' +
  '  Object.assign(CC.GeneratedAssets.models, data.models);\n' +
  '  CC.WeaponAssets = data;\n' +
  '})();\n';
fs.writeFileSync(OUTJS, body);
console.log('Wrote ' + path.relative(ROOT, OUTJS) + ' (' + (body.length / 1024 / 1024).toFixed(2) + ' MiB)');
console.log('Wrote ' + path.relative(ROOT, MANIFEST));
