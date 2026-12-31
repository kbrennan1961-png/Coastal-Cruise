#!/usr/bin/env python3
"""Prepare the Chevrolet C10 C/K pickup for Coastal Cruise.

The supplied Sketchfab scene is a lifted C10 pickup with separate front/rear
wheel hierarchies and four black billboard light-glow cards. This script:

  1. imports the source glTF in Blender,
  2. deletes the black light-glow cards (the game renders its own beams),
  3. keeps only base-colour textures (resized to 512 px JPEG; unused normal
     and clearcoat maps are dropped), and
  4. exports a self-contained GLB while preserving the wheel node names so
     ModelAdapter can spin/steer the four wheels.

Usage:
  blender --background --factory-startup --python tools/prep-chevrolet-c10-glb.py
"""
import importlib.util
import os

import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SOURCE = os.path.join(ROOT, 'assets/downloaded_src/chevrolet_c10_ck/scene.gltf')
OUT = os.path.join(ROOT, 'assets/models/cars/chevrolet_c10.glb')

spec = importlib.util.spec_from_file_location(
    'prep_women', os.path.join(ROOT, 'tools/prep-women-glbs.py'))
pw = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pw)


def is_glow_card(obj):
    cur = obj
    while cur:
        if cur.name.startswith('lights_'):
            return True
        cur = cur.parent
    if obj.type == 'MESH' and obj.data.materials:
        return any(m and m.name.startswith('Material.005') for m in obj.data.materials)
    return False


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SOURCE)
    for obj in list(bpy.context.scene.objects):
        if is_glow_card(obj):
            bpy.data.objects.remove(obj, do_unlink=True)
    for obj in bpy.context.scene.objects:
        if obj.type == 'MESH':
            pw.simplify_materials(obj, 512)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT,
        export_format='GLB',
        export_animations=False,
        export_apply=False,
        export_yup=True,
        export_image_format='JPEG',
        export_jpeg_quality=86,
        use_selection=False,
    )
    tris = 0
    for obj in bpy.context.scene.objects:
        if obj.type == 'MESH':
            tris += sum(max(0, len(p.vertices) - 2) for p in obj.data.polygons)
    wheels = [o.name for o in bpy.context.scene.objects
              if o.name in ('wheel_BL', 'wheel_BR', 'wheel_FL', 'wheel_FR')]
    print('WROTE', OUT, os.path.getsize(OUT) // 1024, 'KB; tris', tris,
          'wheelNodes', sorted(wheels))


if __name__ == '__main__':
    main()
