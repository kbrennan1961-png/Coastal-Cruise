#!/usr/bin/env python3
"""Prepare the supplied PoliceMan glTF for rigging.

The Sketchfab model uses the legacy KHR_materials_pbrSpecularGlossiness
extension with diffuse/normal/specGloss maps for four materials. This script
extracts the archive, combines the four diffuse maps into a compact 1024x1024
atlas (2x2 tiles of 512px) with a mild gamma/brightness lift, strips the
unused normal/spec maps and animation, and writes a lean baseColor glTF for
tools/author-police-rig.py.

Usage:
  python3 tools/prep-police-gltf.py <source.zip|source_dir> <out_dir>
"""
import io
import json
import os
import sys
import zipfile

from PIL import Image

TILE = 512
ATLAS_W = 1024
ATLAS_H = 1024
PAD = 4
INNER = TILE - PAD * 2
GAMMA = 0.48
BRIGHT = 1.12

# (diffuse texture basename, tile column, tile row, material name)
TILES = [
    ('Bodymat_diffuse.png', 0, 0, 'Bodymat'),
    ('Topmat_diffuse.png', 1, 0, 'Topmat'),
    ('Bottommat_diffuse.png', 0, 1, 'Bottommat'),
    ('Shoesmat_diffuse.png', 1, 1, 'Shoesmat'),
]

LUT = [min(255, round(255.0 * BRIGHT * ((i / 255.0) ** GAMMA))) for i in range(256)]


def load_source(source):
    if os.path.isdir(source):
        return {
            'gltf': open(os.path.join(source, 'scene.gltf'), 'rb').read(),
            'bin': open(os.path.join(source, 'scene.bin'), 'rb').read(),
            'images': lambda uri: open(os.path.join(source, uri), 'rb').read(),
        }
    archive = zipfile.ZipFile(source)
    names = archive.namelist()
    gltf_name = next(n for n in names if os.path.basename(n) == 'scene.gltf')
    bin_name = next(n for n in names if os.path.basename(n) == 'scene.bin')
    base = os.path.dirname(gltf_name)

    def image_bytes(uri):
        return archive.read(base + '/' + uri if base else uri)

    return {'gltf': archive.read(gltf_name), 'bin': archive.read(bin_name),
            'images': image_bytes}


def make_tile(im):
    im = im.resize((INNER, INNER), Image.LANCZOS).point(LUT * 3)
    tile = Image.new('RGB', (TILE, TILE))
    tile.paste(im, (PAD, PAD))
    left = im.crop((0, 0, 1, INNER)).resize((PAD, INNER))
    right = im.crop((INNER - 1, 0, INNER, INNER)).resize((PAD, INNER))
    top = im.crop((0, 0, INNER, 1)).resize((INNER, PAD))
    bottom = im.crop((0, INNER - 1, INNER, INNER)).resize((INNER, PAD))
    tile.paste(left, (0, PAD))
    tile.paste(right, (TILE - PAD, PAD))
    tile.paste(top, (PAD, 0))
    tile.paste(bottom, (PAD, TILE - PAD))
    tile.putpixel((0, 0), im.getpixel((0, 0)))
    tile.putpixel((TILE - PAD, 0), im.getpixel((INNER - 1, 0)))
    tile.putpixel((0, TILE - PAD), im.getpixel((0, INNER - 1)))
    tile.putpixel((TILE - PAD, TILE - PAD), im.getpixel((INNER - 1, INNER - 1)))
    return tile


def main():
    if len(sys.argv) < 3:
        raise SystemExit('usage: prep-police-gltf.py <source.zip|source_dir> <out_dir>')
    source, out_dir = sys.argv[1], sys.argv[2]
    os.makedirs(out_dir, exist_ok=True)
    src = load_source(source)
    gltf = json.loads(src['gltf'].decode('utf-8'))
    with open(os.path.join(out_dir, 'scene.bin'), 'wb') as f:
        f.write(src['bin'])

    atlas = Image.new('RGB', (ATLAS_W, ATLAS_H), (48, 48, 52))
    for name, col, row, _ in TILES:
        raw = src['images']('textures/' + name)
        im = Image.open(io.BytesIO(raw)).convert('RGB')
        atlas.paste(make_tile(im), (col * TILE, row * TILE))
    atlas_path = os.path.join(out_dir, 'atlas.jpg')
    atlas.save(atlas_path, 'JPEG', quality=84, optimize=True)

    gltf['images'] = [{'uri': 'atlas.jpg'}]
    gltf['textures'] = [{'source': 0, 'sampler': 0}]
    gltf['samplers'] = [{'magFilter': 9729, 'minFilter': 9987,
                         'wrapS': 10497, 'wrapT': 10497}]
    for mat in gltf.get('materials', []):
        name = mat.get('name', 'police')
        mat.clear()
        mat['name'] = name
        mat['doubleSided'] = True
        mat['pbrMetallicRoughness'] = {
            'baseColorFactor': [1.0, 1.0, 1.0, 1.0],
            'baseColorTexture': {'index': 0},
            'metallicFactor': 0.0,
            'roughnessFactor': 0.85,
        }
    gltf.pop('animations', None)
    gltf.pop('extensionsUsed', None)
    gltf.pop('extensionsRequired', None)
    with open(os.path.join(out_dir, 'scene.gltf'), 'w') as f:
        json.dump(gltf, f)
    print('prepared atlas', atlas.size, os.path.getsize(atlas_path) // 1024, 'KB')


if __name__ == '__main__':
    main()
