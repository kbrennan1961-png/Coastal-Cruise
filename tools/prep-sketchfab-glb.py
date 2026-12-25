#!/usr/bin/env python3
"""Package a Sketchfab scene.gltf + scene.bin + textures as one local GLB.

Usage: python3 tools/prep-sketchfab-glb.py <source-directory> <output.glb>
The source directory must contain scene.gltf and scene.bin. Any images referenced
by the glTF are embedded as data URIs for offline file:// loading.
"""
import base64
import json
import os
import struct
import sys


def chunk(kind, payload):
    payload += (b' ' if kind == 0x4E4F534A else b'\0') * ((-len(payload)) % 4)
    return struct.pack('<II', len(payload), kind) + payload


def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    source = os.path.abspath(sys.argv[1])
    output = os.path.abspath(sys.argv[2])
    with open(os.path.join(source, 'scene.gltf'), 'r', encoding='utf-8') as f:
        doc = json.load(f)
    with open(os.path.join(source, 'scene.bin'), 'rb') as f:
        binary = f.read()
    doc['buffers'][0].pop('uri', None)
    doc['buffers'][0]['byteLength'] = len(binary)
    for image in doc.get('images', []):
        uri = image.get('uri')
        if not uri or uri.startswith('data:'):
            continue
        path = os.path.join(source, uri)
        with open(path, 'rb') as f:
            payload = f.read()
        mime = 'image/png' if path.lower().endswith('.png') else 'image/jpeg'
        image['uri'] = 'data:' + mime + ';base64,' + base64.b64encode(payload).decode('ascii')
    doc['asset']['generator'] = 'Coastal Cruise tools/prep-sketchfab-glb.py'
    raw_json = json.dumps(doc, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    body = chunk(0x4E4F534A, raw_json) + chunk(0x004E4942, binary)
    out = b'glTF' + struct.pack('<II', 2, 12 + len(body)) + body
    os.makedirs(os.path.dirname(output), exist_ok=True)
    with open(output, 'wb') as f:
        f.write(out)
    print('wrote', output, len(out), 'bytes')


if __name__ == '__main__':
    main()
