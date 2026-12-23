#!/usr/bin/env python3
"""Build js/NpcModelAssets.js: an offline data-URI pack for the downloaded NPC
models in assets/models/manifest.json.

The game runs from file://, where fetch() of assets/models/manifest.json and
the GLBs is blocked. This pack embeds every type:'npc' entry and its GLB as a
data URI so CC.ModelAdapter can load the same Sketchfab / itch.io NPC models
offline (and online) without a network request. Large embedded PNG textures
(the two PSX character atlases are 2048px / ~2.2 MB each) are downsized and
re-encoded as JPEG to keep the pack compact.

Usage:
  python3 tools/build-npc-model-pack.py
"""
import base64
import io
import json
import os
import struct
import sys

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
MANIFEST = os.path.join(ROOT, 'assets/models/manifest.json')
OUTPUT = os.path.join(ROOT, 'js/NpcModelAssets.js')
MAX_IMAGE_BYTES = 300 * 1024
TEXTURE_SIZE = 512
JPEG_QUALITY = 86


def parse_glb(buf):
    if buf[:4] != b'glTF':
        raise ValueError('not a GLB')
    off = 12
    chunks = []
    while off + 8 <= len(buf):
        ln, ty = struct.unpack_from('<II', buf, off)
        data = buf[off + 8:off + 8 + ln]
        chunks.append((ty, data))
        off += 8 + ln
    json_chunk = next(data for ty, data in chunks if ty == 0x4E4F534A)
    bin_chunk = next((data for ty, data in chunks if ty == 0x004E4942), b'')
    return json.loads(json_chunk.decode('utf-8')), bytearray(bin_chunk)


def write_glb(doc, binary):
    json_bytes = json.dumps(doc, separators=(',', ':')).encode('utf-8')
    json_bytes += b' ' * ((-len(json_bytes)) % 4)
    bin_bytes = bytes(binary)
    bin_bytes += b'\x00' * ((-len(bin_bytes)) % 4)
    doc['buffers'][0]['byteLength'] = len(bin_bytes)
    # Re-serialize after updating byteLength.
    json_bytes = json.dumps(doc, separators=(',', ':')).encode('utf-8')
    json_bytes += b' ' * ((-len(json_bytes)) % 4)
    total = 12 + 8 + len(json_bytes) + (8 + len(bin_bytes) if bin_bytes else 0)
    out = bytearray()
    out += struct.pack('<4sII', b'glTF', 2, total)
    out += struct.pack('<II', len(json_bytes), 0x4E4F534A) + json_bytes
    if bin_bytes:
        out += struct.pack('<II', len(bin_bytes), 0x004E4942) + bin_bytes
    return bytes(out)


def optimize_glb(raw):
    doc, binary = parse_glb(raw)
    images = doc.get('images', [])
    views = doc.get('bufferViews', [])
    if not images or not views:
        return raw
    image_views = {}
    for image in images:
        if 'bufferView' not in image:
            continue
        bv_index = image['bufferView']
        bv = views[bv_index]
        start = bv.get('byteOffset', 0)
        length = bv['byteLength']
        data = binary[start:start + length]
        if len(data) < MAX_IMAGE_BYTES:
            continue
        if image.get('mimeType') != 'image/png':
            continue
        try:
            im = Image.open(io.BytesIO(bytes(data)))
        except Exception:
            continue
        if im.mode in ('RGBA', 'LA', 'P'):
            im = im.convert('RGBA')
            # Fall back to a resized PNG when the source uses real alpha.
            alpha = im.getchannel('A')
            if alpha.getextrema()[0] < 250:
                if max(im.size) > TEXTURE_SIZE:
                    scale = TEXTURE_SIZE / float(max(im.size))
                    im = im.resize((max(1, round(im.size[0] * scale)),
                                    max(1, round(im.size[1] * scale))), Image.LANCZOS)
                out = io.BytesIO()
                im.save(out, 'PNG', optimize=True)
                image_views[bv_index] = (out.getvalue(), 'image/png')
                continue
            im = im.convert('RGB')
        else:
            im = im.convert('RGB')
        if max(im.size) > TEXTURE_SIZE:
            scale = TEXTURE_SIZE / float(max(im.size))
            im = im.resize((max(1, round(im.size[0] * scale)),
                            max(1, round(im.size[1] * scale))), Image.LANCZOS)
        out = io.BytesIO()
        im.save(out, 'JPEG', quality=JPEG_QUALITY, optimize=True)
        image_views[bv_index] = (out.getvalue(), 'image/jpeg')
        image['mimeType'] = 'image/jpeg'
    if not image_views:
        return raw
    new_bin = bytearray()
    for idx, bv in enumerate(views):
        start = bv.get('byteOffset', 0)
        length = bv['byteLength']
        if idx in image_views:
            data = image_views[idx][0]
        else:
            data = bytes(binary[start:start + length])
        pad = (-len(new_bin)) % 4
        if pad:
            new_bin.extend(b'\x00' * pad)
        bv['byteOffset'] = len(new_bin)
        bv['byteLength'] = len(data)
        new_bin.extend(data)
    return write_glb(doc, new_bin)


def main():
    manifest = json.load(open(MANIFEST))
    entries = []
    models = {}
    total_raw = 0
    total_packed = 0
    for entry in manifest.get('models', []):
        if entry.get('type') != 'npc':
            continue
        path = os.path.join(ROOT, entry['path'])
        raw = open(path, 'rb').read()
        packed = optimize_glb(raw)
        total_raw += len(raw)
        total_packed += len(packed)
        entries.append(entry)
        models[entry['id']] = ('data:model/gltf-binary;base64,' +
                               base64.b64encode(packed).decode('ascii'))
        print('%-26s %6d KB -> %6d KB' % (entry['id'], len(raw) // 1024, len(packed) // 1024))
    pack = {'version': 1, 'entries': entries, 'models': models}
    body = ('/* Generated by tools/build-npc-model-pack.py - do not edit by hand. */\n'
            '(function () {\n'
            "  'use strict';\n"
            '  const CC = window.CC = window.CC || {};\n'
            '  CC.NpcModelPack = ' + json.dumps(pack, separators=(',', ':')) + ';\n'
            '})();\n')
    with open(OUTPUT, 'w') as f:
        f.write(body)
    print('entries', len(entries), 'raw', total_raw // 1024, 'KB -> packed',
          total_packed // 1024, 'KB; JS', len(body) // 1024, 'KB')


if __name__ == '__main__':
    main()
