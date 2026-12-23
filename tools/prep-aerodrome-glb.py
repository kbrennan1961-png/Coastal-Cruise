#!/usr/bin/env python3
"""Prepare the supplied Sketchfab AERODROME model for Coastal Cruise.

The archive is a native-metre airfield layout (~460 m runway, two baked parked
showcase jets, one animated landing/flying plane, and an oversized ground
backdrop slab).
This script:
  * strips the animated flying plane (its landing animation cannot play in the
    baked static airport pack and its frame-0 node floats 50 m above ground);
  * strips the baked green and dark-navy showcase jets so every aircraft on the
    apron is a real, stealable/flyable game aircraft;
  * strips the 726 x 389 m flat grey backdrop plane so the airfield sits on the
    game's terrain;
  * joins the remaining runway, taxiway, apron and markings;
  * centers the airfield on the origin, drops the ground to y=0 and scales it
    to 0.5x (runway ~230 m, matching the game's aircraft).

Usage:
  blender --background --factory-startup --python tools/prep-aerodrome-glb.py -- \
      <scene.gltf> <out.glb>
"""
import sys

import bpy
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if len(argv) < 2:
    raise SystemExit('usage: prep-aerodrome-glb.py <scene.gltf> <out.glb>')
src, dst = argv[0], argv[1]
GAME_SCALE = 0.5

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
scene = bpy.context.scene
scene.frame_set(0)
deps = bpy.context.evaluated_depsgraph_get()

# Snapshot mesh world bounds before removing actions/animations.
remove = []
for obj in list(scene.objects):
    if obj.type != 'MESH':
        continue
    ev = obj.evaluated_get(deps)
    pts = [ev.matrix_world @ Vector(c) for c in ev.bound_box]
    if not pts:
        continue
    min_x = min(p.x for p in pts); max_x = max(p.x for p in pts)
    min_y = min(p.y for p in pts); max_y = max(p.y for p in pts)
    min_z = min(p.z for p in pts); max_z = max(p.z for p in pts)
    tris = sum(len(p.vertices) - 2 for p in ev.data.polygons)
    # Animated flying plane: parked at frame 0 far east and 50 m up.
    if max_x > 300.0 or min_z > 10.0:
        remove.append((obj, 'flying plane'))
        continue
    # Baked showcase jets: Material.004 (green) and Material.002 (dark navy).
    # The game parks its own flyable/stealable aircraft on the apron instead.
    mat_names = [ms.material.name for ms in obj.material_slots if ms.material]
    if any(name in ('Material.004', 'Material.002') for name in mat_names):
        remove.append((obj, 'baked parking jet'))
        continue
    # Giant flat ground backdrop slab.
    if (max_x - min_x) > 600.0 and (max_y - min_y) > 350.0 and tris <= 8:
        remove.append((obj, 'backdrop plane'))
        continue

for obj, why in remove:
    print('DROP', obj.name, why)
    bpy.data.objects.remove(obj, do_unlink=True)

# Remove the flying plane's empty parents and the static animation data.
for obj in list(scene.objects):
    if obj.type == 'MESH':
        continue
    has_mesh = any(c.type == 'MESH' for c in obj.children_recursive)
    if not has_mesh:
        bpy.data.objects.remove(obj, do_unlink=True)
for obj in list(scene.objects):
    if obj.animation_data:
        obj.animation_data_clear()
for action in list(bpy.data.actions):
    bpy.data.actions.remove(action)
scene.frame_set(0)

meshes = [o for o in scene.objects if o.type == 'MESH']
if not meshes:
    raise SystemExit('no meshes left in ' + src)
bpy.ops.object.select_all(action='DESELECT')
for obj in meshes:
    obj.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.join()
obj = bpy.context.view_layer.objects.active
obj.name = 'NeonAerodrome'
me = obj.data
# Drop source empties/helpers left behind.
for other in list(scene.objects):
    if other is not obj:
        bpy.data.objects.remove(other, do_unlink=True)

xs = [v.co.x for v in me.vertices]
ys = [v.co.y for v in me.vertices]
zs = [v.co.z for v in me.vertices]
min_x, max_x = min(xs), max(xs)
min_y, max_y = min(ys), max(ys)
min_z, max_z = min(zs), max(zs)
cx = (min_x + max_x) * 0.5
cy = (min_y + max_y) * 0.5
mat = (Matrix.Scale(GAME_SCALE, 4) @
       Matrix.Translation((-cx, -cy, -min_z)))
me.transform(mat)
me.update()
try:
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
except Exception:
    pass

xs = [v.co.x for v in me.vertices]
ys = [v.co.y for v in me.vertices]
zs = [v.co.z for v in me.vertices]
tris = sum(len(p.vertices) - 2 for p in me.polygons)
print('PREP aerodrome verts', len(me.vertices), 'tris', tris,
      'min', [round(min(xs), 2), round(min(ys), 2), round(min(zs), 2)],
      'max', [round(max(xs), 2), round(max(ys), 2), round(max(zs), 2)],
      'materials', len(me.materials))

bpy.ops.object.select_all(action='DESELECT')
obj.select_set(True)
bpy.context.view_layer.objects.active = obj
bpy.ops.export_scene.gltf(
    filepath=dst,
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_yup=True,
    export_texcoords=True,
    export_normals=True,
    export_materials='EXPORT',
    export_animations=False,
    export_cameras=False,
    export_lights=False,
)
print('PREP wrote', dst)
