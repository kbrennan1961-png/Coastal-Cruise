#!/usr/bin/env python3
"""Prepare the supplied Rus soldier glTF for rigging.

Resizes/brightens the six baseColor images, strips unused PBR maps and merges
the eleven source materials down to one material per texture image.

Usage:
  python3 tools/prep-rus-gltf.py <source.zip|source_dir> <out_dir>
"""
import io
import json
import os
import sys
import zipfile

from PIL import Image

TEXTURE_SIZES = {
    'Default_OBJ_baseColor.png': 512,
    'Material.009_baseColor.png': 512,
    'Material.001_baseColor.png': 512,
    'Material.002_baseColor.png': 256,
    'Material.007_baseColor.png': 256,
    'Material.011_baseColor.png': 256,
}
TEXTURE_GAMMA = {
    'Default_OBJ_baseColor.png': 0.80,
    'Material.009_baseColor.png': 0.78,
    'Material.001_baseColor.png': 0.66,
    'Material.002_baseColor.png': 0.78,
    'Material.007_baseColor.png': 0.62,
    'Material.011_baseColor.png': 0.78,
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

    return {'gltf': archive.read(gltf_name), 'bin': archive.read(bin_name),
            'images': image_bytes}


def main():
    if len(sys.argv) < 3:
        raise SystemExit('usage: prep-rus-gltf.py <source.zip|source_dir> <out_dir>')
    source, out_dir = sys.argv[1], sys.argv[2]
    os.makedirs(os.path.join(out_dir, 'textures'), exist_ok=True)
    src = load_source(source)
    gltf = json.loads(src['gltf'].decode('utf-8'))
    with open(os.path.join(out_dir, 'scene.bin'), 'wb') as f:
        f.write(src['bin'])

    old_images = gltf.get('images', [])
    old_textures = gltf.get('textures', [])
    old_materials = gltf.get('materials', [])
    new_images = []
    new_textures = []
    new_materials = []
    image_map = {}
    written = {}

    def ensure_image(img_index):
        if img_index in image_map:
            return image_map[img_index]
        uri = old_images[img_index]['uri']
        raw = src['images'](uri)
        im = Image.open(io.BytesIO(raw)).convert('RGB')
        name = os.path.basename(uri)
        cap = TEXTURE_SIZES.get(name, 256)
        if max(im.size) > cap:
            scale = cap / float(max(im.size))
            im = im.resize((max(1, round(im.size[0] * scale)),
                            max(1, round(im.size[1] * scale))), Image.LANCZOS)
        gamma = TEXTURE_GAMMA.get(name, 0.72)
        if gamma != 1.0:
            lut = [min(255, round(255.0 * ((i / 255.0) ** gamma))) for i in range(256)]
            im = im.point(lut * 3)
        base = os.path.splitext(name)[0]
        out_name = base + '.jpg'
        out_path = os.path.join(out_dir, 'textures', out_name)
        im.save(out_path, 'JPEG', quality=85, optimize=True)
        served = 'textures/' + out_name
        written[served] = os.path.getsize(out_path)
        new_images.append({'uri': served})
        new_textures.append({'source': len(new_images) - 1, 'sampler': 0})
        image_map[img_index] = len(new_images) - 1
        return image_map[img_index]

    old_to_new_mat = {}
    for old_idx, mat in enumerate(old_materials):
        pbr = mat.get('pbrMetallicRoughness', {})
        base_tex = pbr.get('baseColorTexture')
        if base_tex is not None:
            old_tex = old_textures[base_tex['index']]
            img_index = ensure_image(old_tex['source'])
        else:
            img_index = None
        # Merge materials that share the same image.
        key = img_index if img_index is not None else ('mat', old_idx)
        found = None
        for new_idx, rec in enumerate(new_materials):
            if rec['key'] == key:
                found = new_idx
                break
        if found is None:
            lean = {
                'key': key,
                'name': mat.get('name', 'material'),
                'doubleSided': True,
                'pbrMetallicRoughness': {
                    'baseColorFactor': [1.0, 1.0, 1.0, 1.0],
                    'metallicFactor': 0.0,
                    'roughnessFactor': 0.9,
                },
            }
            if img_index is not None:
                lean['pbrMetallicRoughness']['baseColorTexture'] = {'index': img_index}
            new_materials.append(lean)
            found = len(new_materials) - 1
        old_to_new_mat[old_idx] = found

    for rec in new_materials:
        rec.pop('key', None)
    for mesh in gltf.get('meshes', []):
        for prim in mesh.get('primitives', []):
            if prim.get('material') in old_to_new_mat:
                prim['material'] = old_to_new_mat[prim['material']]
    gltf['materials'] = new_materials
    gltf['textures'] = new_textures
    gltf['images'] = new_images
    gltf.pop('extensionsUsed', None)
    gltf.pop('extensionsRequired', None)
    gltf['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]
    for tex in gltf['textures']:
        tex['sampler'] = 0

    with open(os.path.join(out_dir, 'scene.gltf'), 'w') as f:
        json.dump(gltf, f)
    print('prepared', len(new_materials), 'materials,', len(new_images), 'textures:',
          ', '.join('%s %dKB' % (k, v // 1024) for k, v in sorted(written.items())))


if __name__ == '__main__':
    main()
