#!/usr/bin/env python3
"""Prepare the supplied RE7 Umbrella Soldier glTF for rigging.

The source model is a dense 101k-triangle skinned SFM rip with six very dark
baseColor textures. This script extracts the glTF/bin and builds a single
1536x1024 atlas (3x2 tiles of 512px) from the six textures, resized and
gamma-lifted so the black uniform reads in the game's daylight lighting.
tools/author-umbrella-rig.py remaps the source UVs onto this atlas while
baking the soldier to a single low-poly material.

Usage:
  python3 tools/prep-umbrella-gltf.py <source.zip|source_dir> <out_dir>
"""
import io
import json
import os
import sys
import zipfile

from PIL import Image

TILE = 512
ATLAS_W = TILE * 3
ATLAS_H = TILE * 2
PAD = 4
INNER = TILE - PAD * 2
GAMMA = 0.36
BRIGHT = 1.10

# (source texture basename, tile column, tile row)
TILES = [
    ('umbrella_soldier_body_1_baseColor.png', 0, 0),
    ('umbrella_soldier_accessories_baseColor.png', 1, 0),
    ('umbrella_soldier_helmet_baseColor.png', 2, 0),
    ('Equip_bm_baseColor.png', 0, 1),
    ('Pad_BM_baseColor.png', 1, 1),
    ('umbrella_soldier_gasmask_filter_baseColor.png', 2, 1),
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
    im = im.resize((INNER, INNER), Image.LANCZOS)
    # Gamma lift so the nearly black uniform and gear stay readable on screen.
    im = im.point(LUT * 3)
    tile = Image.new('RGB', (TILE, TILE))
    tile.paste(im, (PAD, PAD))
    # Replicate edge pixels into the padding so mipmaps do not bleed across
    # neighbouring atlas tiles.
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
        raise SystemExit('usage: prep-umbrella-gltf.py <source.zip|source_dir> <out_dir>')
    source, out_dir = sys.argv[1], sys.argv[2]
    os.makedirs(out_dir, exist_ok=True)
    src = load_source(source)
    gltf = json.loads(src['gltf'].decode('utf-8'))
    with open(os.path.join(out_dir, 'scene.bin'), 'wb') as f:
        f.write(src['bin'])

    atlas = Image.new('RGB', (ATLAS_W, ATLAS_H), (36, 36, 40))
    for name, col, row in TILES:
        raw = src['images']('textures/' + name)
        im = Image.open(io.BytesIO(raw)).convert('RGB')
        atlas.paste(make_tile(im), (col * TILE, row * TILE))
    atlas_path = os.path.join(out_dir, 'atlas.jpg')
    atlas.save(atlas_path, 'JPEG', quality=84, optimize=True)

    # The authoring script only needs material names + geometry; point every
    # material at the atlas and drop unused PBR data so the import stays lean.
    gltf['images'] = [{'uri': 'atlas.jpg'}]
    gltf['textures'] = [{'source': 0, 'sampler': 0}]
    gltf['samplers'] = [{'magFilter': 9729, 'minFilter': 9987,
                         'wrapS': 10497, 'wrapT': 10497}]
    for mat in gltf.get('materials', []):
        name = mat.get('name', 'umbrella')
        mat.clear()
        mat['name'] = name
        mat['doubleSided'] = True
        mat['pbrMetallicRoughness'] = {
            'baseColorFactor': [1.0, 1.0, 1.0, 1.0],
            'baseColorTexture': {'index': 0},
            'metallicFactor': 0.0,
            'roughnessFactor': 0.85,
        }
    gltf.pop('extensionsUsed', None)
    gltf.pop('extensionsRequired', None)
    with open(os.path.join(out_dir, 'scene.gltf'), 'w') as f:
        json.dump(gltf, f)
    print('prepared atlas', atlas.size, os.path.getsize(atlas_path) // 1024, 'KB')


if __name__ == '__main__':
    main()
