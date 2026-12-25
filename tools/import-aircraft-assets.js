#!/usr/bin/env node
'use strict';
/* Bake the supplied Sketchfab aircraft into js/AircraftAssets.js (offline, file:// safe).
 *
 * Pipeline:
 *   1. Extract each zip from /home/kb/games/assets/sketchfab (or the macOS
 *      /Volumes/games/assets/sketchfab path) into a temp directory.
 *   2. Run tools/prep-aircraft-glbs.py with Blender 3.6+ to normalize orientation,
 *      decimate (F-15I, Me 163B, Su-25, Su-27, Apache) and split Apache rotors:
 *        blender --background --factory-startup --python tools/prep-aircraft-glbs.py -- \
 *          <scene.gltf> <clean.glb> <standard|ps1|apache> <targetLength> <targetTris>
 *   3. Run this script with a JSON spec list (key, glb, source, provenance) and
 *      output path. It merges materials by texture/vertex colour, deduplicates
 *      vertices, embeds baseColor textures via tools/optimize-aircraft-textures.py,
 *      and writes js/AircraftAssets.js.
 *
 * Usage: node tools/import-aircraft-assets.js <specs.json> <temp-dir> <output.js> [aircraft|airport]
 *   The optional 5th argument selects the runtime namespace; "airport" writes
 *   CC.AirportAssets instead of CC.AircraftAssets (used for js/AirportAssets.js).
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const COMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function readGLB(file) {
  const data = fs.readFileSync(file);
  if (data.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB: ' + file);
  let off = 12, json = null, binary = null;
  while (off + 8 <= data.length) {
    const len = data.readUInt32LE(off);
    const type = data.slice(off + 4, off + 8).toString('ascii');
    const chunk = data.slice(off + 8, off + 8 + len);
    if (type === 'JSON') json = JSON.parse(chunk.toString('utf8'));
    if (type === 'BIN\0') binary = chunk;
    off += 8 + len;
  }
  if (!json || !binary) throw new Error('incomplete GLB: ' + file);
  return { json, binary };
}

function nodeMatrix(n) {
  if (n.matrix) return Array.from(n.matrix);
  const t = n.translation || [0, 0, 0], q = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1];
  const x = q[0], y = q[1], z = q[2], w = q[3];
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  return [
    (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
    (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
    (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1
  ];
}
function mul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let v = 0; for (let k = 0; k < 4; k++) v += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = v;
  }
  return o;
}
function transPoint(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]
  ];
}
function transDir(m, p) {
  const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2];
  const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2];
  const z = m[2] * p[0] + m[6] * p[1] + m[10] * p[2];
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}
function readAccessor(glb, index) {
  const a = glb.json.accessors[index];
  const view = glb.json.bufferViews[a.bufferView];
  const comps = COMP[a.type];
  const csize = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[a.componentType];
  const stride = view.byteStride || comps * csize;
  const base = (view.byteOffset || 0) + (a.byteOffset || 0) + (glb.binOffset || 0);
  const dv = new DataView(glb.binary.buffer, glb.binary.byteOffset, glb.binary.byteLength);
  const out = new Float64Array(a.count * comps);
  for (let i = 0; i < a.count; i++) {
    for (let c = 0; c < comps; c++) {
      const o = base + i * stride + c * csize;
      let v = 0;
      if (a.componentType === 5126) v = dv.getFloat32(o, true);
      else if (a.componentType === 5125) v = dv.getUint32(o, true);
      else if (a.componentType === 5123) v = dv.getUint16(o, true);
      else if (a.componentType === 5122) v = dv.getInt16(o, true);
      else if (a.componentType === 5121) v = dv.getUint8(o);
      else v = dv.getInt8(o);
      if (a.normalized && a.componentType !== 5126) {
        const max = a.componentType === 5121 ? 255 : a.componentType === 5123 ? 65535 : 1;
        v = Math.max(-1, v / max);
      }
      out[i * comps + c] = v;
    }
  }
  return out;
}
function b64(typed) {
  return Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength).toString('base64');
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
function sanitize(s) {
  return String(s || 'tex').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'tex';
}

const MODELS = require(process.argv[2]);
const OUTDIR = process.argv[3];
const OUTJS = process.argv[4];
// Optional 5th arg selects the runtime namespace; defaults to the aircraft pack.
const ASSET_GROUP = process.argv[5] || 'aircraft';
const NAMESPACE = ASSET_GROUP === 'airport' ? 'CC.AirportAssets' : 'CC.AircraftAssets';
const NOTES = ASSET_GROUP === 'airport'
  ? 'Offline baked airport buildings (hangars and control tower). Textures and geometry are embedded as data URIs/base64 so the game loads from file:// with no network access.'
  : 'Offline baked Sketchfab aircraft for the airport and map edits. Textures and geometry are embedded as data URIs/base64 so the game loads from file:// with no network access.';
const TMP = OUTDIR || path.join('/tmp', 'aircraft-bake-tmp');
fs.mkdirSync(TMP, { recursive: true });

const textures = {};
const models = {};
const imageJobs = [];
let jobSeq = 0;

function extractImage(glb, imgIndex, modelKey) {
  const img = glb.json.images[imgIndex];
  const name = sanitize(img.name || ('image_' + imgIndex));
  const key = 'air_' + modelKey + '_' + name + '_' + imgIndex;
  if (imageJobs.some(j => j.key === key)) return key;
  let bytes = null, ext = '.png', mime = 'image/png';
  if (img.bufferView != null) {
    const bv = glb.json.bufferViews[img.bufferView];
    const start = bv.byteOffset || 0;
    bytes = glb.binary.slice(start, start + bv.byteLength);
    mime = img.mimeType || mime;
    ext = mime === 'image/jpeg' ? '.jpg' : '.png';
  } else if (img.uri && img.uri.startsWith('data:')) {
    const comma = img.uri.indexOf(',');
    const meta = img.uri.slice(5, comma);
    mime = meta.split(';')[0] || 'image/png';
    bytes = Buffer.from(img.uri.slice(comma + 1), 'base64');
    ext = mime === 'image/jpeg' ? '.jpg' : '.png';
  } else {
    throw new Error('Unsupported image source in ' + modelKey + ' image ' + imgIndex);
  }
  const src = path.join(TMP, key + '_raw' + ext);
  const dst = path.join(TMP, key + '_opt' + ext);
  fs.writeFileSync(src, bytes);
  imageJobs.push({ key, src, dst });
  return key;
}

function bakeModel(spec, glbPath) {
  const glb = readGLB(glbPath);
  glb.binOffset = 0; // binary chunk is passed directly to DataView below
  // glTF buffer 0 refers to the GLB binary chunk. readAccessor uses glb.binary byteOffset directly, so no extra offset.
  glb.binOffset = 0;
  const json = glb.json;
  const nodes = json.nodes || [];
  const world = new Array(nodes.length).fill(null);
  const id = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const parent = new Array(nodes.length).fill(-1);
  nodes.forEach((n, i) => (n.children || []).forEach(c => { parent[c] = i; }));
  const roots = (json.scenes && json.scenes[json.scene || 0] && json.scenes[json.scene || 0].nodes) ||
    nodes.map((_, i) => i).filter(i => parent[i] < 0);
  function visit(i, pm) {
    world[i] = mul(pm, nodeMatrix(nodes[i]));
    (nodes[i].children || []).forEach(c => visit(c, world[i]));
  }
  roots.forEach(r => visit(r, id));

  const parts = new Map();
  let totalTris = 0;
  const bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };

  nodes.forEach((node, ni) => {
    if (node.mesh == null || !world[ni]) return;
    const name = String(node.name || '');
    let role = 'body';
    if (/RotorMain/i.test(name)) role = 'rotor';
    else if (/RotorTail/i.test(name)) role = 'tailRotor';
    const isRotor = role !== 'body';
    const W = world[ni];
    let M = W;
    let pivot = null;
    if (isRotor) {
      // Mesh vertices are already relative to the rotor pivot. Keep local
      // rotation/scale but drop the node translation; store the pivot.
      pivot = [W[12], W[13], W[14]];
      M = W.slice();
      M[12] = 0; M[13] = 0; M[14] = 0;
    }
    const mesh = json.meshes[node.mesh];
    for (const prim of mesh.primitives) {
      const mode = prim.mode == null ? 4 : prim.mode;
      if (mode !== 4) continue;
      const matDef = prim.material != null ? json.materials[prim.material] : {};
      const pbr = matDef.pbrMetallicRoughness || {};
      const specGloss = matDef.extensions && matDef.extensions.KHR_materials_pbrSpecularGlossiness || {};
      const factor = pbr.baseColorFactor || specGloss.diffuseFactor || [1, 1, 1, 1];
      const baseColorTexture = pbr.baseColorTexture || specGloss.diffuseTexture;
      let texKey = null;
      if (baseColorTexture && baseColorTexture.index != null) {
        const tex = json.textures[baseColorTexture.index];
        if (tex && tex.source != null) texKey = extractImage(glb, tex.source, spec.key);
      }
      const transparent = matDef.alphaMode === 'BLEND' || factor[3] < 0.999;
      const opacity = factor[3] < 0.999 ? Math.round(factor[3] * 1000) / 1000 : null;
      const alphaTest = matDef.alphaMode === 'MASK'
        ? (matDef.alphaCutoff != null ? matDef.alphaCutoff : 0.5) : 0;
      let emissive = null;
      if (matDef.emissiveFactor && matDef.emissiveFactor.some(v => v > 0.001)) {
        emissive = srgbToHex(matDef.emissiveFactor);
      }
      const tint = (() => {
        if (texKey && (factor[0] < 0.999 || factor[1] < 0.999 || factor[2] < 0.999)) {
          return srgbToHex([factor[0], factor[1], factor[2]]);
        }
        return null;
      })();
      const vc = !texKey;
      const keyParts = [role, texKey ? ('T:' + texKey) : 'C', transparent ? '1' : '0',
        opacity == null ? '' : opacity, alphaTest || '', emissive == null ? '' : emissive,
        tint == null ? '' : tint];
      const gkey = keyParts.join('|');
      let part = parts.get(gkey);
      if (!part) {
        part = {
          role, pivot, texKey, vertexColors: vc, transparent, opacity, alphaTest, emissive, tint,
          hasUV: !!texKey, hasColor: vc, pos: [], norm: [], uv: [], col: [], idx: [], vmap: new Map()
        };
        if (isRotor && pivot) part.pivot = pivot;
        parts.set(gkey, part);
      }
      if (isRotor && part.pivot == null && pivot) part.pivot = pivot;

      const srcPos = readAccessor(glb, prim.attributes.POSITION);
      const srcNorm = prim.attributes.NORMAL != null ? readAccessor(glb, prim.attributes.NORMAL) : null;
      const srcUv = prim.attributes.TEXCOORD_0 != null ? readAccessor(glb, prim.attributes.TEXCOORD_0) : null;
      const idxRaw = prim.indices != null ? readAccessor(glb, prim.indices) : null;
      const vcount = srcPos.length / 3;
      const vrows = new Array(vcount);
      for (let i = 0; i < vcount; i++) {
        const p = transPoint(M, [srcPos[i * 3], srcPos[i * 3 + 1], srcPos[i * 3 + 2]]);
        const n = srcNorm ? transDir(M, [srcNorm[i * 3], srcNorm[i * 3 + 1], srcNorm[i * 3 + 2]]) : [0, 1, 0];
        const u = srcUv ? srcUv[i * 2] : 0;
        const v = srcUv ? srcUv[i * 2 + 1] : 0;
        const r = vc ? factor[0] : 1, g = vc ? factor[1] : 1, b = vc ? factor[2] : 1;
        const px = +p[0].toFixed(4), py = +p[1].toFixed(4), pz = +p[2].toFixed(4);
        const key = texKey
          ? px + ',' + py + ',' + pz + '|' + (+u.toFixed(5)) + ',' + (+v.toFixed(5))
          : px + ',' + py + ',' + pz + '|' + (+r.toFixed(4)) + ',' + (+g.toFixed(4)) + ',' + (+b.toFixed(4));
        let vi = part.vmap.get(key);
        if (vi == null) {
          vi = part.pos.length / 3;
          part.vmap.set(key, vi);
          part.pos.push(p[0], p[1], p[2]);
          part.norm.push(n[0], n[1], n[2]);
          if (texKey) part.uv.push(u, v);
          if (vc) part.col.push(r, g, b);
        }
        vrows[i] = vi;
      }
      const indices = idxRaw || Array.from({ length: vcount }, (_, i) => i);
      for (let t = 0; t + 2 < indices.length; t += 3) {
        const a = vrows[indices[t]], b = vrows[indices[t + 1]], c = vrows[indices[t + 2]];
        if (a === b || b === c || a === c) continue;
        part.idx.push(a, b, c);
        totalTris++;
      }
    }
  });

  const outParts = [];
  for (const part of parts.values()) {
    const count = part.pos.length / 3;
    if (!count || !part.idx.length) continue;
    const pos = new Float32Array(part.pos);
    const norm = new Float32Array(part.norm);
    const uv = part.hasUV ? new Float32Array(part.uv) : null;
    const col = part.hasColor ? new Float32Array(part.col) : null;
    const use32 = count > 65535;
    const idx = use32 ? new Uint32Array(part.idx) : new Uint16Array(part.idx);
    const off = part.pivot || [0, 0, 0];
    for (let i = 0; i < count; i++) {
      const x = pos[i * 3] + off[0], y = pos[i * 3 + 1] + off[1], z = pos[i * 3 + 2] + off[2];
      bounds.min[0] = Math.min(bounds.min[0], x); bounds.max[0] = Math.max(bounds.max[0], x);
      bounds.min[1] = Math.min(bounds.min[1], y); bounds.max[1] = Math.max(bounds.max[1], y);
      bounds.min[2] = Math.min(bounds.min[2], z); bounds.max[2] = Math.max(bounds.max[2], z);
    }
    const out = {
      role: part.role,
      position: b64(pos),
      normal: b64(norm),
      indexType: idx.BYTES_PER_ELEMENT === 4 ? 5125 : 5123,
      index: b64(idx)
    };
    if (part.pivot) out.pivot = part.pivot.map(v => Math.round(v * 1000) / 1000);
    if (part.texKey) out.texture = part.texKey;
    if (uv) out.uv = b64(uv);
    if (col) { out.colors = b64(col); out.vertexColors = true; }
    if (part.transparent) out.transparent = true;
    if (part.opacity != null) out.opacity = part.opacity;
    if (part.alphaTest) out.alphaTest = part.alphaTest;
    if (part.emissive != null) { out.emissive = part.emissive; out.emissiveIntensity = 1.05; }
    if (part.tint != null) out.tint = part.tint;
    outParts.push(out);
  }
  const boundsRounded = {
    min: bounds.min.map(v => Math.round(v * 1000) / 1000),
    max: bounds.max.map(v => Math.round(v * 1000) / 1000)
  };
  const record = {
    source: spec.source,
    kind: 'aircraft',
    scale: 1,
    triangles: totalTris,
    parts: outParts,
    bounds: boundsRounded,
    provenance: spec.provenance || null
  };
  models[spec.key] = record;
  console.log(spec.key, 'tris', totalTris, 'parts', outParts.length,
    'verts', outParts.reduce((s, p) => s + (p.index ? 0 : 0), 0) || undefined,
    'bounds', boundsRounded.min, boundsRounded.max,
    'size', (JSON.stringify(record).length / 1024).toFixed(0) + 'KB (unencoded)');
  return record;
}

for (const spec of MODELS) bakeModel(spec, spec.glb);

// Optimize extracted baseColor images in one batch with Pillow.
const imgSpecPath = path.join(TMP, 'images.json');
const imgResPath = path.join(TMP, 'images_out.json');
fs.writeFileSync(imgSpecPath, JSON.stringify(imageJobs));
if (imageJobs.length) {
  execFileSync('python3', [path.join(__dirname, 'optimize-aircraft-textures.py'), imgSpecPath, imgResPath], { stdio: 'inherit' });
  const res = JSON.parse(fs.readFileSync(imgResPath, 'utf8'));
  for (const job of imageJobs) {
    const r = res[job.key];
    if (!r) throw new Error('no optimized image for ' + job.key);
    const bytes = fs.readFileSync(r.path);
    textures[job.key] = 'data:' + r.mime + ';base64,' + bytes.toString('base64');
    console.log('texture', job.key, r.width + 'x' + r.height, (bytes.length / 1024).toFixed(0) + 'KB');
  }
}

const data = {
  version: 1,
  generatedBy: 'tools/import-aircraft-assets.js',
  notes: NOTES,
  textures,
  models
};
const body = '/* Generated by tools/import-aircraft-assets.js - do not edit by hand. */\n' +
  '(function () {\n  \'use strict\';\n  const CC = window.CC = window.CC || {};\n' +
  '  const data = ' + JSON.stringify(data) + ';\n' +
  '  CC.GeneratedAssets = CC.GeneratedAssets || { textures: {}, models: {} };\n' +
  '  Object.assign(CC.GeneratedAssets.textures, data.textures);\n' +
  '  Object.assign(CC.GeneratedAssets.models, data.models);\n' +
  '  ' + NAMESPACE + ' = data;\n' +
  '})();\n';
fs.writeFileSync(OUTJS, body);
console.log('wrote', OUTJS, (body.length / 1024 / 1024).toFixed(2) + ' MB');
