#!/usr/bin/env python3
"""Pack the Fast Assault Boat Sketchfab glTF into a self-contained GLB.

The supplied `fast_assault_boat_low_poly.zip` contains scene.gltf + scene.bin
and untextured PBR material colours (no images). This packs the existing JSON
and binary buffer into a single .glb with no geometry or material changes, for
use as the Marina Boat vehicle visual.

Usage:
  python3 tools/pack-fast-assault-boat.py
"""
import json
import os
import struct

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SRC_DIR = os.path.join(ROOT, 'assets/downloaded_src/fast_assault_boat')
SRC_GLTF = os.path.join(SRC_DIR, 'scene.gltf')
OUT = os.path.join(ROOT, 'assets/models/vehicles/fast_assault_boat.glb')


def main():
    with open(SRC_GLTF, encoding='utf-8') as f:
        doc = json.load(f)
    buffers = doc.get('buffers', [])
    if len(buffers) != 1:
        raise RuntimeError('expected a single buffer')
    uri = buffers[0].get('uri', 'scene.bin')
    with open(os.path.join(SRC_DIR, uri), 'rb') as f:
        binary = f.read()
    if len(binary) != buffers[0]['byteLength']:
        raise RuntimeError('scene.bin length mismatch')
    del buffers[0]['uri']

    # Ensure every mesh primitive is triangles and count them for the manifest.
    tris = 0
    for mesh in doc.get('meshes', []):
        for prim in mesh.get('primitives', []):
            mode = prim.get('mode', 4)
            if mode != 4:
                raise RuntimeError('unexpected primitive mode %r' % mode)
            if 'indices' in prim:
                tris += doc['accessors'][prim['indices']]['count'] // 3
            else:
                tris += doc['accessors'][prim['attributes']['POSITION']]['count'] // 3
    print('triangles', tris, 'vertices', sum(
        doc['accessors'][p['attributes']['POSITION']]['count']
        for m in doc.get('meshes', []) for p in m.get('primitives', [])))

    json_bytes = json.dumps(doc, separators=(',', ':')).encode('utf-8')
    json_bytes += b' ' * ((-len(json_bytes)) % 4)
    bin_bytes = binary + b'\x00' * ((-len(binary)) % 4)
    total = 12 + 8 + len(json_bytes) + 8 + len(bin_bytes)
    out = bytearray()
    out += struct.pack('<4sII', b'glTF', 2, total)
    out += struct.pack('<II', len(json_bytes), 0x4E4F534A) + json_bytes
    out += struct.pack('<II', len(bin_bytes), 0x004E4942) + bin_bytes
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'wb') as f:
        f.write(out)
    print('wrote', OUT, len(out) // 1024, 'KB')


if __name__ == '__main__':
    main()
