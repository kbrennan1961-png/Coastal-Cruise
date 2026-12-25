#!/usr/bin/env python3
"""Package the supplied Small Oil Rig glTF as a local GLB.

The Sketchfab zip contains scene.gltf + scene.bin with material/vertex colours
and no external textures, so no Blender conversion is needed. The result is
used by tools/import-aircraft-assets.js to bake js/OilRigAssets.js for offline
file:// playback.

Usage: python3 tools/prep-oil-rig-glb.py
"""
import json
import os
import struct

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SOURCE = os.path.join(ROOT, 'assets', 'downloaded_src', 'small_oil_rig')
OUTPUT = os.path.join(ROOT, 'assets', 'models', 'props', 'small_oil_rig.glb')


def chunk(kind, payload):
    padding = (-len(payload)) % 4
    if kind == 0x4E4F534A:
        payload += b' ' * padding
    else:
        payload += b'\0' * padding
    return struct.pack('<II', len(payload), kind) + payload


def main():
    with open(os.path.join(SOURCE, 'scene.gltf'), 'r', encoding='utf-8') as f:
        doc = json.load(f)
    with open(os.path.join(SOURCE, 'scene.bin'), 'rb') as f:
        binary = f.read()
    if not doc.get('buffers'):
        raise ValueError('scene.gltf has no buffer')
    doc['buffers'][0].pop('uri', None)
    doc['buffers'][0]['byteLength'] = len(binary)
    doc['asset']['generator'] = 'Coastal Cruise tools/prep-oil-rig-glb.py'
    raw_json = json.dumps(doc, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    body = chunk(0x4E4F534A, raw_json) + chunk(0x004E4942, binary)
    out = b'glTF' + struct.pack('<II', 2, 12 + len(body)) + body
    os.makedirs(os.path.dirname(OUTPUT), exist_ok=True)
    with open(OUTPUT, 'wb') as f:
        f.write(out)
    print('wrote', OUTPUT, len(out), 'bytes')


if __name__ == '__main__':
    main()
