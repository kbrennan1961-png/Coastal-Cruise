#!/usr/bin/env python3
"""Package the supplied Water Tower glTF and textures as one local GLB.

Usage: python3 tools/prep-water-tower-glb.py
"""
import base64
import json
import os
import struct

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SOURCE = os.path.join(ROOT, 'assets', 'downloaded_src', 'water_tower')
OUTPUT = os.path.join(ROOT, 'assets', 'models', 'props', 'water_tower.glb')


def chunk(kind, payload):
    padding = (-len(payload)) % 4
    payload += (b' ' if kind == 0x4E4F534A else b'\0') * padding
    return struct.pack('<II', len(payload), kind) + payload


def main():
    os.makedirs(SOURCE, exist_ok=True)
    with open(os.path.join(SOURCE, 'scene.gltf'), 'r', encoding='utf-8') as f:
        doc = json.load(f)
    with open(os.path.join(SOURCE, 'scene.bin'), 'rb') as f:
        binary = f.read()
    doc['buffers'][0].pop('uri', None)
    doc['buffers'][0]['byteLength'] = len(binary)
    for image in doc.get('images', []):
        uri = image.get('uri')
        if not uri or uri.startswith('data:'):
            continue
        path = os.path.join(SOURCE, uri)
        with open(path, 'rb') as f:
            payload = f.read()
        mime = 'image/png' if path.lower().endswith('.png') else 'image/jpeg'
        image['uri'] = 'data:' + mime + ';base64,' + base64.b64encode(payload).decode('ascii')
    doc['asset']['generator'] = 'Coastal Cruise tools/prep-water-tower-glb.py'
    raw_json = json.dumps(doc, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    body = chunk(0x4E4F534A, raw_json) + chunk(0x004E4942, binary)
    out = b'glTF' + struct.pack('<II', 2, 12 + len(body)) + body
    os.makedirs(os.path.dirname(OUTPUT), exist_ok=True)
    with open(OUTPUT, 'wb') as f:
        f.write(out)
    print('wrote', OUTPUT, len(out), 'bytes')


if __name__ == '__main__':
    main()
