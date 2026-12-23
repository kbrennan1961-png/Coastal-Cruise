#!/usr/bin/env python3
"""Prepare the supplied Robo-soldier glTF for rigging.

Single 4096px baseColor material and 55 rigid body-part meshes. This script
extracts the archive, resizes/brightens the baseColor texture to 1024px and
writes a lean baseColor-only glTF for tools/author-robo-rig.py.

Usage:
  python3 tools/prep-robo-gltf.py <source.zip|source_dir> <out_dir>
"""
import io
import json
import os
import sys
import zipfile

from PIL import Image

TEXTURE_SIZE = 1024
TEXTURE_GAMMA = 0.62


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

    return {
        'gltf': archive.read(gltf_name),
        'bin': archive.read(bin_name),
        'images': image_bytes,
    }


def main():
    if len(sys.argv) < 3:
        raise SystemExit('usage: prep-robo-gltf.py <source.zip|source_dir> <out_dir>')
    source, out_dir = sys.argv[1], sys.argv[2]
    os.makedirs(os.path.join(out_dir, 'textures'), exist_ok=True)
    src = load_source(source)
    gltf = json.loads(src['gltf'].decode('utf-8'))
    with open(os.path.join(out_dir, 'scene.bin'), 'wb') as f:
        f.write(src['bin'])

    old_images = gltf.get('images', [])
    old_textures = gltf.get('textures', [])
    new_images = []
    new_textures = []
    image_map = {}
    texture_map = {}
    written = {}

    def optimize_image(img_index):
        if img_index in image_map:
            return image_map[img_index]
        uri = old_images[img_index]['uri']
        raw = src['images'](uri)
        im = Image.open(io.BytesIO(raw)).convert('RGB')
        if max(im.size) > TEXTURE_SIZE:
            scale = TEXTURE_SIZE / float(max(im.size))
            im = im.resize((max(1, round(im.size[0] * scale)),
                            max(1, round(im.size[1] * scale))), Image.LANCZOS)
        lut = [min(255, round(255.0 * ((i / 255.0) ** TEXTURE_GAMMA))) for i in range(256)]
        im = im.point(lut * 3)
        name = os.path.splitext(os.path.basename(uri))[0] + '.jpg'
        out_path = os.path.join(out_dir, 'textures', name)
        im.save(out_path, 'JPEG', quality=86, optimize=True)
        served = 'textures/' + name
        written[served] = os.path.getsize(out_path)
        new_images.append({'uri': served})
        image_map[img_index] = len(new_images) - 1
        return image_map[img_index]

    def remap_texture(old_tex_index):
        if old_tex_index in texture_map:
            return texture_map[old_tex_index]
        tex = old_textures[old_tex_index]
        src_index = optimize_image(tex['source'])
        new_textures.append({'source': src_index, 'sampler': 0})
        texture_map[old_tex_index] = len(new_textures) - 1
        return texture_map[old_tex_index]

    materials = []
    for mat in gltf.get('materials', []):
        pbr = mat.get('pbrMetallicRoughness', {})
        lean = {
            'name': mat.get('name', 'Material'),
            'doubleSided': True,
            'pbrMetallicRoughness': {
                'baseColorFactor': [1.0, 1.0, 1.0, 1.0],
                'metallicFactor': 0.35,
                'roughnessFactor': 0.65,
            },
        }
        if 'baseColorTexture' in pbr:
            lean['pbrMetallicRoughness']['baseColorTexture'] = {
                'index': remap_texture(pbr['baseColorTexture']['index'])
            }
        materials.append(lean)

    gltf['materials'] = materials
    gltf['textures'] = new_textures
    gltf['images'] = new_images
    gltf.pop('extensionsUsed', None)
    gltf.pop('extensionsRequired', None)
    gltf['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]
    for tex in gltf['textures']:
        tex['sampler'] = 0

    with open(os.path.join(out_dir, 'scene.gltf'), 'w') as f:
        json.dump(gltf, f)
    print('prepared', len(materials), 'materials,', len(new_images), 'textures:',
          ', '.join('%s %dKB' % (k, v // 1024) for k, v in sorted(written.items())))


if __name__ == '__main__':
    main()
