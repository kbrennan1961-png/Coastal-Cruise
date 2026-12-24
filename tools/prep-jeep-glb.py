#!/usr/bin/env python3
"""Prepare the supplied Sketchfab Jeep Willys 1944 model for Coastal Cruise.

The source is already in metres (~3.36 m long). This script joins the meshes,
keeps only the base-colour/alpha texture links (dropping the unused normal and
specular-glossiness maps), rotates the model so local forward is +Z (matching
game vehicles), centers it on X/Z with wheels at Y=0, and exports an offline GLB.

Usage:
  blender --background --factory-startup --python tools/prep-jeep-glb.py -- \
      <scene.gltf> <out.glb>
"""
import math
import sys

import bpy
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if len(argv) < 2:
    raise SystemExit('usage: prep-jeep-glb.py <scene.gltf> <out.glb>')
src, dst = argv[0], argv[1]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

# Keep the diffuse/base colour and alpha only; strip heavy normal/spec maps.
for mat in bpy.data.materials:
    if not mat.use_nodes:
        continue
    for node in mat.node_tree.nodes:
        if node.type != 'BSDF_PRINCIPLED':
            continue
        for link in list(mat.node_tree.links):
            if link.to_socket.name in ('Normal', 'Specular Tint', 'Roughness'):
                mat.node_tree.links.remove(link)

meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
if not meshes:
    raise SystemExit('no meshes imported from ' + src)
bpy.ops.object.select_all(action='DESELECT')
for obj in meshes:
    obj.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.join()
obj = bpy.context.view_layer.objects.active
obj.name = 'JeepWillys1944'
me = obj.data
for other in list(bpy.context.scene.objects):
    if other is not obj:
        bpy.data.objects.remove(other, do_unlink=True)

# Source forward is +X; rotate so glTF forward becomes +Z.
me.transform(Matrix.Rotation(-math.pi / 2, 4, 'Z'))
me.update()
xs = [v.co.x for v in me.vertices]
ys = [v.co.y for v in me.vertices]
zs = [v.co.z for v in me.vertices]
min_x, max_x = min(xs), max(xs)
min_y, max_y = min(ys), max(ys)
min_z, max_z = min(zs), max(zs)
mat = Matrix.Translation((-(min_x + max_x) * 0.5, -(min_y + max_y) * 0.5, -min_z))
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
print('PREP jeep verts', len(me.vertices), 'tris', tris,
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
