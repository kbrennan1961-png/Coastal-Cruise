#!/usr/bin/env python3
"""Prepare the supplied WW2 German Wehrmacht Soldier glTF for rigging.

The Sketchfab archive carries four 2048px PBR material sets (baseColor,
normal, metallicRoughness, occlusion) for a 38k-triangle static A-pose mesh.
This script extracts the archive, downsizes the baseColor textures and writes
a lean glTF (baseColor-only materials, no extra PBR maps) for
tools/author-wehrmacht-rig.py to decimate and rig in Blender.

Usage:
  python3 tools/prep-wehrmacht-gltf.py <source.zip|source_dir> <out_dir>
"""
import io
import json
import os
import shutil
import sys
import zipfile

from PIL import Image

TEXTURE_SIZES = {
    'Wermarcht_baseColor.jpeg': 512,
    'Gear_baseColor.jpeg': 512,
    'Skin_baseColor.jpeg': 512,
    'material_baseColor.jpeg': 128,
}
# The source uniform/gear scans average only ~40-62/255; lift the midtones so
# the dark field-grey cloth still reads under the game's bright directional
# lighting instead of collapsing to a black silhouette.
TEXTURE_GAMMA = {
    'Wermarcht_baseColor.jpeg': 0.50,
    'Gear_baseColor.jpeg': 0.50,
    'Skin_baseColor.jpeg': 0.82,
    'material_baseColor.jpeg': 1.0,
}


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
        raise SystemExit('usage: prep-wehrmacht-gltf.py <source.zip|source_dir> <out_dir>')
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
        img_def = old_images[img_index]
        uri = img_def['uri']
        raw = src['images'](uri)
        im = Image.open(io.BytesIO(raw)).convert('RGB')
        name = os.path.basename(uri)
        cap = TEXTURE_SIZES.get(name, 256)
        if max(im.size) > cap:
            scale = cap / float(max(im.size))
            im = im.resize((max(1, round(im.size[0] * scale)),
                            max(1, round(im.size[1] * scale))), Image.LANCZOS)
        gamma = TEXTURE_GAMMA.get(name, 1.0)
        if gamma != 1.0:
            lut = [min(255, round(255.0 * ((i / 255.0) ** gamma))) for i in range(256)]
            im = im.point(lut * 3)
        out_path = os.path.join(out_dir, 'textures', name)
        im.save(out_path, 'JPEG', quality=84, optimize=True)
        served_uri = 'textures/' + name
        written[served_uri] = os.path.getsize(out_path)
        new_index = len(new_images)
        new_images.append({'uri': served_uri})
        image_map[img_index] = new_index
        return new_index

    def remap_texture(old_tex_index):
        if old_tex_index in texture_map:
            return texture_map[old_tex_index]
        tex = old_textures[old_tex_index]
        src_index = optimize_image(tex['source'])
        new_index = len(new_textures)
        entry = {'source': src_index}
        if 'sampler' in tex:
            entry['sampler'] = tex['sampler']
        new_textures.append(entry)
        texture_map[old_tex_index] = new_index
        return new_index

    materials = []
    for mat in gltf.get('materials', []):
        pbr = mat.get('pbrMetallicRoughness', {})
        base_tex = pbr.get('baseColorTexture')
        lean = {
            'name': mat.get('name', 'material'),
            'doubleSided': True,
            'pbrMetallicRoughness': {
                'baseColorFactor': [1.0, 1.0, 1.0, 1.0],
                'metallicFactor': 0.0,
                'roughnessFactor': 1.0,
            },
        }
        if base_tex is not None:
            lean['pbrMetallicRoughness']['baseColorTexture'] = {
                'index': remap_texture(base_tex['index'])
            }
        materials.append(lean)

    gltf['materials'] = materials
    gltf['textures'] = new_textures
    gltf['images'] = new_images
    gltf.pop('extensionsUsed', None)
    gltf.pop('extensionsRequired', None)
    # Keep the original mesh/node/accessor graph untouched; drop unused UV
    # binding metadata so only baseColor UVs survive Blender import.
    gltf['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]
    for tex in gltf['textures']:
        tex.setdefault('sampler', 0)

    with open(os.path.join(out_dir, 'scene.gltf'), 'w') as f:
        json.dump(gltf, f)
    print('prepared', len(materials), 'materials,', len(new_images), 'textures:',
          ', '.join('%s %dKB' % (k, v // 1024) for k, v in sorted(written.items())))


if __name__ == '__main__':
    main()
