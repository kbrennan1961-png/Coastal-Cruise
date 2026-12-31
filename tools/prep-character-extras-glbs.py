#!/usr/bin/env python3
"""Rig and animate the Characters_Extras_01 collection for Coastal Cruise.

The supplied Sketchfab scene contains 24 separate static low-poly characters
(adult men and women in casual street / boardwalk clothing) with no rigs or
animation clips.  Each mesh is split out, normalised to 1.75 m, oriented with
+Z forward in glTF, welded for clean bone-heat weights, skinned to a compact
13-bone armature, given Idle/Walk/Run actions and exported as an individual
GLB.  Textures are resized to 256 px and exported as JPEG to keep the offline
NPC pack compact.

Usage:
  blender --background --factory-startup --python tools/prep-character-extras-glbs.py
"""
import importlib.util
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SOURCE = os.path.join(ROOT, 'assets/downloaded_src/characters_extras_01/scene.gltf')
OUT_DIR = os.path.join(ROOT, 'assets/models/npcs')

# Reuse the proven skeleton and animation-curve builders from the women pack.
spec = importlib.util.spec_from_file_location('prep_women', os.path.join(ROOT, 'tools/prep-women-glbs.py'))
pw = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pw)

# (source node prefix, output id, readable name, female, boardwalk eligible)
CHARS = [
    ('Character_47_Female', 'extras_woman_47', 'Woman 47 – black tank top', True, True),
    ('Character_Male_46', 'extras_man_46', 'Man 46 – olive tee', False, True),
    ('Character_Male_47', 'extras_man_47', 'Man 47 – dark suit', False, True),
    ('Character_Male_48', 'extras_man_48', 'Man 48 – blue tee', False, True),
    ('Character_Male_49', 'extras_man_49', 'Man 49 – beige tee & shorts', False, True),
    ('Character_Male_50', 'extras_man_50', 'Man 50 – green jacket', False, True),
    ('Character_Male_51', 'extras_man_51', 'Man 51 – dark cardigan', False, True),
    ('Character_48_Female', 'extras_woman_48', 'Woman 48 – green top', True, True),
    ('Character_49_Female', 'extras_woman_49', 'Woman 49 – leather jacket', True, True),
    ('Character_Male_52', 'extras_man_52', 'Man 52 – red tee', False, True),
    ('Character_Male_53', 'extras_man_53', 'Man 53 – white tee & shorts', False, True),
    ('Character_50_Female', 'extras_woman_50', 'Woman 50 – white tee', True, True),
    ('Character_51_Female', 'extras_woman_51', 'Woman 51 – floral blouse', True, True),
    ('Character_Male_54', 'extras_man_54', 'Man 54 – navy tee', False, True),
    ('Character_Male_55', 'extras_man_55', 'Man 55 – black tank top', False, True),
    ('Character_52_Female', 'extras_woman_52', 'Woman 52 – black crop top', True, True),
    ('Character_53_Female', 'extras_woman_53', 'Woman 53 – black long-sleeve', True, True),
    ('Character_54_Female', 'extras_woman_54', 'Woman 54 – pink tee', True, True),
    ('Character_55_Female', 'extras_woman_55', 'Woman 55 – black top & yellow shorts', True, True),
    ('Character_56_Female_Exotic_dancer', 'extras_dancer_56a', 'Exotic dancer 56A – yellow set', True, False),
    ('Character_56_Female_Exotic_dancer_01', 'extras_dancer_56b', 'Exotic dancer 56B – leopard set', True, False),
    ('Character_Male_56', 'extras_man_56', 'Man 56 – shirtless beachgoer', False, True),
    ('Character_57_Female', 'extras_woman_57', 'Woman 57 – swimwear', True, True),
    ('Character_Male_57', 'extras_man_57', 'Man 57 – tattered jacket', False, True),
]


def generic_cfg():
    cfg = dict(pw.PRESETS['sexy_dress_woman'])
    cfg.update({
        'pose': 'a', 'arm_angle': 0.0,
        'hipZ': 0.51, 'kneeZ': 0.275, 'ankleZ': 0.075,
        'shoulderZ': 0.81, 'neckZ': 0.86,
        'shoulderX': 0.105, 'elbowX': 0.175, 'elbowZ': 0.66,
        'wristX': 0.220, 'wristZ': 0.54, 'handX': 0.240, 'handZ': 0.49,
        'armY': 0.0, 'armRadius': 0.09,
        'hipX': 0.060, 'kneeX': 0.052, 'ankleX': 0.050, 'footLen': 0.14,
        'legBlend': 0.035, 'forced': {}, 'target_tris': 0, 'tex_px': 256,
    })
    return cfg


def extract_character(node_name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SOURCE)
    scene = bpy.context.scene
    target = None
    for o in list(scene.objects):
        if o.type == 'MESH' and o.name.startswith(node_name + '_'):
            target = o
            break
    if not target:
        raise RuntimeError('source character missing: ' + node_name)
    for o in list(scene.objects):
        if o != target:
            bpy.data.objects.remove(o, do_unlink=True)
    # Keep the mesh world placement while dropping Sketchfab empties.
    mw = target.matrix_world.copy()
    target.parent = None
    target.matrix_world = mw
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    target.select_set(True)
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    me = target.data
    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    for v in me.vertices:
        for k in range(3):
            lo[k] = min(lo[k], v.co[k])
            hi[k] = max(hi[k], v.co[k])
    height = hi.z - lo.z
    if height <= 1e-6:
        raise RuntimeError('zero height: ' + node_name)
    scale = 1.75 / height
    cx = (lo.x + hi.x) * 0.5
    cy = (lo.y + hi.y) * 0.5
    for v in me.vertices:
        v.co.x = (v.co.x - cx) * scale
        v.co.y = (v.co.y - cy) * scale
        v.co.z = (v.co.z - lo.z) * scale
    # Source characters face +X in Blender; rotate -90 deg so they face -Y
    # (which exports as +Z forward in glTF, matching the game's NPC rigs).
    ang = math.radians(-90.0)
    ca, sa = math.cos(ang), math.sin(ang)
    for v in me.vertices:
        x, y = v.co.x, v.co.y
        v.co.x = x * ca - y * sa
        v.co.y = x * sa + y * ca
    me.update()

    # Weld split UV/normal corners so bone-heat weighting succeeds on all models.
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(me)
    bm.free()
    me.update()
    try:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception:
        pass
    try:
        bpy.ops.object.shade_smooth()
    except Exception:
        pass
    pw.simplify_materials(target, 256)
    return target


def rig_and_export(node_name, out_id, label, cfg):
    obj = extract_character(node_name)
    arm = pw.build_armature(obj, cfg)
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    unweighted = 0
    for v in obj.data.vertices:
        if sum(g.weight for g in v.groups) < 1e-5:
            unweighted += 1
    if unweighted:
        raise RuntimeError('%s: %d unweighted vertices' % (node_name, unweighted))
    pw.reset_pose(arm)
    pw.make_action(arm, obj, 'Idle', pw.idle_frames())
    pw.make_action(arm, obj, 'Walk', pw.walk_frames(False), ground=True)
    pw.make_action(arm, obj, 'Run', pw.walk_frames(True), ground=True)
    arm.animation_data.action = None
    bpy.context.scene.frame_set(1)

    out = os.path.join(OUT_DIR, out_id + '.glb')
    os.makedirs(OUT_DIR, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out,
        export_format='GLB',
        export_animations=True,
        export_animation_mode='ACTIONS',
        export_frame_range=True,
        export_frame_step=1,
        export_force_sampling=True,
        export_anim_slide_to_zero=True,
        export_apply=False,
        export_yup=True,
        export_image_format='JPEG',
        export_jpeg_quality=86,
        use_selection=False,
    )
    tris = sum(max(0, len(p.vertices) - 2) for p in obj.data.polygons)
    print('WROTE %-18s %-24s tris=%d size=%dKB' % (out_id, label, tris, os.path.getsize(out) // 1024))


def main():
    cfg = generic_cfg()
    for node_name, out_id, label, female, boardwalk in CHARS:
        rig_and_export(node_name, out_id, label, cfg)


if __name__ == '__main__':
    main()
