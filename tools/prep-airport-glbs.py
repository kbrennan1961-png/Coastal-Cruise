#!/usr/bin/env python3
"""Normalize the supplied airport hangar and control tower models for baking.

Usage:
  blender --background --factory-startup --python tools/prep-airport-glbs.py -- \
      hangar <scene.gltf> <out.glb>
  blender --background --factory-startup --python tools/prep-airport-glbs.py -- \
      tower <scene.gltf> <out.glb>

Both models are joined into a single mesh so the offline baker can merge their
materials cleanly. The hangar is centered on X/Z with its open front facing
Three.js -Z and its floor at Y=0 (native metres). The tower drops the high-poly
office interior (chairs and monitors account for ~622k of its 625k triangles),
rotates the doorway to face -Z, and is scaled to a 29 m game height with the
shaft centered at the origin and the base at Y=0.
"""
import math
import sys

import bpy
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:]
if len(argv) < 3:
    raise SystemExit('usage: prep-airport-glbs.py <hangar|tower> <scene.gltf> <out.glb>')
mode, src, dst = argv[0], argv[1], argv[2]
if mode not in ('hangar', 'tower'):
    raise SystemExit('unknown mode: ' + mode)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

if mode == 'tower':
    # Remove the extremely dense office furniture inside the cab. Everything
    # exterior (shaft, cab glass, railings, antennas, base annex, doors) stays.
    for obj in list(bpy.context.scene.objects):
        if obj.type != 'MESH':
            continue
        low = obj.name.lower()
        if 'office_chair' in low or 'monitor' in low:
            bpy.data.objects.remove(obj, do_unlink=True)

meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
if not meshes:
    raise SystemExit('no meshes imported from ' + src)

# Capture the tower shaft center before joining so the model is anchored on the
# shaft (matching the old procedural control tower location), not on the wider
# base annex.
shaft_center = None
if mode == 'tower':
    shaft = next((o for o in meshes if o.name.startswith('Box002_')), None)
    if shaft is not None:
        corners = [shaft.matrix_world @ Vector(c) for c in shaft.bound_box]
        shaft_center = (
            (min(v.x for v in corners) + max(v.x for v in corners)) * 0.5,
            (min(v.y for v in corners) + max(v.y for v in corners)) * 0.5,
        )

bpy.ops.object.select_all(action='DESELECT')
for obj in meshes:
    obj.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
# The Sketchfab GLTF imports mesh nodes under scaled/rotated empties. Detach
# them while preserving world transforms before baking transforms into meshes.
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.join()
obj = bpy.context.view_layer.objects.active
obj.name = 'AircraftHangar' if mode == 'hangar' else 'AirportTower'
me = obj.data

if mode == 'tower':
    # Turn the entrance toward -Z (the runway side in Three.js).
    me.transform(Matrix.Rotation(math.pi, 4, 'Z'))

# Measure in Blender space (X right, Y depth, Z up).
xs = [v.co.x for v in me.vertices]
ys = [v.co.y for v in me.vertices]
zs = [v.co.z for v in me.vertices]
min_x, max_x = min(xs), max(xs)
min_y, max_y = min(ys), max(ys)
min_z, max_z = min(zs), max(zs)

if mode == 'tower':
    height = max_z - min_z
    scale = 29.0 / height if height > 0 else 1.0
    # After the 180 degree turn the old shaft center maps to (-cx, -cy);
    # shift that point to the origin, drop the base to Z=0, then scale.
    anchor_x = -shaft_center[0] if shaft_center else (min_x + max_x) * 0.5
    anchor_y = -shaft_center[1] if shaft_center else (min_y + max_y) * 0.5
    mat = Matrix.Scale(scale, 4) @ Matrix.Translation((-anchor_x, -anchor_y, -min_z))
else:
    cx = (min_x + max_x) * 0.5
    cy = (min_y + max_y) * 0.5
    mat = Matrix.Translation((-cx, -cy, -min_z))

me.transform(mat)
me.update()

xs = [v.co.x for v in me.vertices]
ys = [v.co.y for v in me.vertices]
zs = [v.co.z for v in me.vertices]
tris = sum(len(p.vertices) - 2 for p in me.polygons)
print('PREP', mode, 'verts', len(me.vertices), 'tris', tris,
      'min', [round(min(xs), 3), round(min(ys), 3), round(min(zs), 3)],
      'max', [round(max(xs), 3), round(max(ys), 3), round(max(zs), 3)])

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
