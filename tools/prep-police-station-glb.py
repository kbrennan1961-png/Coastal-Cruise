#!/usr/bin/env python3
"""Package the supplied low-poly police station and texture as one GLB."""
import base64
import json
import os
import struct

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SOURCE = os.path.join(ROOT, 'assets', 'downloaded_src', 'low_poly_police_station')
OUTPUT = os.path.join(ROOT, 'assets', 'models', 'props', 'police_station.glb')


def chunk(kind, payload):
    payload += (b' ' if kind == 0x4E4F534A else b'\0') * ((-len(payload)) % 4)
    return struct.pack('<II', len(payload), kind) + payload


def main():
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
        with open(os.path.join(SOURCE, uri), 'rb') as f:
            payload = f.read()
        image['uri'] = 'data:image/png;base64,' + base64.b64encode(payload).decode('ascii')
    doc['asset']['generator'] = 'Coastal Cruise tools/prep-police-station-glb.py'
    raw_json = json.dumps(doc, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    body = chunk(0x4E4F534A, raw_json) + chunk(0x004E4942, binary)
    out = b'glTF' + struct.pack('<II', 2, 12 + len(body)) + body
    os.makedirs(os.path.dirname(OUTPUT), exist_ok=True)
    with open(OUTPUT, 'wb') as f:
        f.write(out)
    print('wrote', OUTPUT, len(out), 'bytes')


if __name__ == '__main__':
    main()
