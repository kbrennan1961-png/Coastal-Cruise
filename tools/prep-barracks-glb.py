#!/usr/bin/env python3
"""Prepare the supplied Sketchfab Barracks model for Coastal Cruise.

The source uses centimetre-scale units (~19.3 m x 8.35 m x 4.66 m) and is
centered away from the origin. This script joins the mesh, drops the unused
normal-map image from the export, scales to metres, centers it on X/Z with its
floor at Y=0, and exports an offline GLB.

Usage:
  blender --background --factory-startup --python tools/prep-barracks-glb.py -- \
      <scene.gltf> <out.glb>
"""
import sys

import bpy
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if len(argv) < 2:
    raise SystemExit('usage: prep-barracks-glb.py <scene.gltf> <out.glb>')
src, dst = argv[0], argv[1]
GAME_SCALE = 0.01  # source centimetres -> metres (~19.3 m long)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

# Base colour alone is enough for the PSX-style game look; drop normal links
# so the offline baker does not duplicate the 700 KB normal texture.
for mat in bpy.data.materials:
    if not mat.use_nodes:
        continue
    for node in mat.node_tree.nodes:
        if node.type != 'BSDF_PRINCIPLED':
            continue
        for link in list(mat.node_tree.links):
            if link.to_socket == node.inputs.get('Normal'):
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
obj.name = 'Barracks'
me = obj.data
for other in list(bpy.context.scene.objects):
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
mat = Matrix.Scale(GAME_SCALE, 4) @ Matrix.Translation((-cx, -cy, -min_z))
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
print('PREP barracks verts', len(me.vertices), 'tris', tris,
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
