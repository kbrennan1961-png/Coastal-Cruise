#!/usr/bin/env python3
"""Blender prep for the four supplied Sketchfab go-karts.

Usage:
  blender --background --factory-startup --python tools/prep-go-kart-glbs.py -- \
      <source.gltf> <out.glb> <mode> [variant] [target_tris]

Modes:
  fnaf    - keep one of the six FNAF SB karts (variant 0..5), join + decimate
  modular - keep the modular kart, decimate each part, join
  copy    - keep Copy Of Go Kart, join + decimate, preserve vertex colours
  poly    - keep the Poly by Google kart unchanged (already low-poly)

Geometry orientation/normalization to the shared 2.4 x 1.65 x 1.1 m footprint
is performed later in tools/import-gokart-assets.py (Three.js/glTF axes).
"""
import bpy
import sys
from mathutils import Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
src, dst, mode = argv[0], argv[1], argv[2]
variant = int(argv[3]) if len(argv) > 3 else 0
target_tris = int(argv[4]) if len(argv) > 4 else 3500


def tri_count(obj):
    return sum(max(0, len(p.vertices) - 2) for p in obj.data.polygons)


def apply_world(obj):
    mw = obj.matrix_world.copy()
    obj.data.transform(mw)
    obj.parent = None
    obj.matrix_world = Matrix.Identity(4)


def join_objects(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    active = objs[0]
    bpy.context.view_layer.objects.active = active
    if len(objs) > 1:
        bpy.ops.object.join()
    active.name = name
    active.data.name = name + '_mesh'
    return active


def decimate(obj, tris_wanted):
    current = tri_count(obj)
    if tris_wanted <= 0 or current <= tris_wanted:
        return
    ratio = max(0.002, min(1.0, tris_wanted / max(1, current)))
    mod = obj.modifiers.new('Decimate', 'DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = ratio
    mod.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH' and len(o.data.polygons) > 0]
kept = []
if mode == 'fnaf':
    suffix = '' if variant == 0 else '.%03d' % variant
    wanted_parent = 'MOD_GoKart.mo' + suffix
    for o in meshes:
        if o.parent and o.parent.name == wanted_parent:
            kept.append(o)
    print('FNAF variant', variant, 'kept', [o.name for o in kept])
elif mode in ('modular', 'copy', 'poly'):
    kept = list(meshes)
else:
    raise SystemExit('unknown mode ' + mode)

for o in kept:
    apply_world(o)
for o in list(bpy.context.scene.objects):
    if o not in kept:
        bpy.data.objects.remove(o, do_unlink=True)

if mode == 'modular':
    # Allocate the triangle budget per part, preserving a floor for small
    # hardware pieces so the steering wheel / hubs / brackets survive.
    total = sum(tri_count(o) for o in kept)
    for o in kept:
        t = tri_count(o)
        if t > 200:
            want = max(140, int(round(t * target_tris / max(1, total))))
            decimate(o, want)
    obj = join_objects(kept, 'ModularGoKart')
    print('MODULAR tris', tri_count(obj))
elif mode == 'fnaf':
    for o in kept:
        # Fender 3032 + cage 11804; keep more cage detail than fender trim.
        want = max(300, int(round(target_tris * (tri_count(o) / 14836.0))))
        decimate(o, want)
    obj = join_objects(kept, 'FnafGoKart%d' % variant)
    print('FNAF tris', tri_count(obj))
elif mode == 'copy':
    obj = join_objects(kept, 'CopyGoKart')
    decimate(obj, target_tris)
    print('COPY tris', tri_count(obj), 'colors', [a.name for a in obj.data.color_attributes])
elif mode == 'poly':
    obj = join_objects(kept, 'PolyGoKart')
    # source is already low-poly (3828 tris)
    print('POLY tris', tri_count(obj))

# Prefer active colour attribute export when available (Copy Of Go Kart).
export_kwargs = dict(
    filepath=dst, export_format='GLB', export_yup=True, export_apply=True,
    export_texcoords=True, export_normals=True, export_materials='EXPORT',
    export_animations=False, export_skins=False, export_morph=False,
    export_extras=True,
)
try:
    bpy.ops.export_scene.gltf(export_vertex_color='ACTIVE', **export_kwargs)
except TypeError:
    bpy.ops.export_scene.gltf(**export_kwargs)
print('EXPORTED', dst)
