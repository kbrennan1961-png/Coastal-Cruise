#!/usr/bin/env python3
"""Rig and animate the 20 NPC Characters Pack (lowpoly) for Coastal Cruise.

The supplied Sketchfab scene contains 20 static low-poly NPC characters with no
rigs or animation clips. Each mesh is split out, normalised to 1.75 m, oriented
with +Z forward in glTF, decimated to a compact game triangle budget, skinned
to a 13-bone armature with deterministic weights, lowered from its source
T-pose into a relaxed A-pose,
given Idle/Walk/Run actions and exported as an individual GLB. Textures are
resized to 256 px and exported as JPEG to keep the offline NPC pack compact.

Usage:
  blender --background --factory-startup --python tools/prep-npc20-glbs.py
"""
import importlib.util
import math
import os

import bmesh
import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SOURCE = os.path.join(ROOT, 'assets/downloaded_src/npc_characters_pack_20/scene.gltf')
OUT_DIR = os.path.join(ROOT, 'assets/models/npcs')
HEIGHT = 1.75
FPS = 24
ARM_LOWER_ANGLE = 70.0
TARGET_TRIS = 2600

spec = importlib.util.spec_from_file_location(
    'prep_women', os.path.join(ROOT, 'tools/prep-women-glbs.py'))
pw = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pw)

CHARS = [
    (1, 'npc20_01', 'NPC 20-01 – cap & grey shirt'),
    (2, 'npc20_02', 'NPC 20-02 – grey hoodie'),
    (3, 'npc20_03', 'NPC 20-03 – tan vest & green sweater'),
    (4, 'npc20_04', 'NPC 20-04 – dark jacket & khaki trousers'),
    (5, 'npc20_05', 'NPC 20-05 – tan blazer'),
    (6, 'npc20_06', 'NPC 20-06 – blonde woman, black cardigan'),
    (7, 'npc20_07', 'NPC 20-07 – redhead woman, navy tee'),
    (8, 'npc20_08', 'NPC 20-08 – blonde woman, pink top'),
    (9, 'npc20_09', 'NPC 20-09 – light blue suit'),
    (10, 'npc20_10', 'NPC 20-10 – white tee & shorts'),
    (11, 'npc20_11', 'NPC 20-11 – tank top & flag trousers'),
    (12, 'npc20_12', 'NPC 20-12 – navy tee & cargo shorts'),
    (13, 'npc20_13', 'NPC 20-13 – grey vest'),
    (14, 'npc20_14', 'NPC 20-14 – blonde woman, leopard jacket'),
    (15, 'npc20_15', 'NPC 20-15 – black hoodie & beanie'),
    (16, 'npc20_16', 'NPC 20-16 – camo vest & cap'),
    (17, 'npc20_17', 'NPC 20-17 – woman, leather vest'),
    (18, 'npc20_18', 'NPC 20-18 – police officer (male)'),
    (19, 'npc20_19', 'NPC 20-19 – police officer (male, bearded)'),
    (20, 'npc20_20', 'NPC 20-20 – police officer (female)'),
]


def tri_count(obj):
    return sum(max(0, len(p.vertices) - 2) for p in obj.data.polygons)


def extract_character(number):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    bpy.ops.import_scene.gltf(filepath=SOURCE)
    prefix = 'NPC %02d_' % number
    target = None
    for o in list(scene.objects):
        if o.type == 'MESH' and o.name.startswith(prefix):
            target = o
            break
    if not target:
        raise RuntimeError('source character missing: ' + prefix)
    for o in list(scene.objects):
        if o != target:
            bpy.data.objects.remove(o, do_unlink=True)
    mw = target.matrix_world.copy()
    target.parent = None
    target.matrix_world = mw
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    target.select_set(True)
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    target.name = 'npc20_%02d' % number

    me = target.data
    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    for v in me.vertices:
        for k in range(3):
            lo[k] = min(lo[k], v.co[k])
            hi[k] = max(hi[k], v.co[k])
    height = hi.z - lo.z
    if height <= 1e-6:
        raise RuntimeError('zero height: ' + prefix)
    scale = HEIGHT / height
    cx = (lo.x + hi.x) * 0.5
    cy = (lo.y + hi.y) * 0.5
    for v in me.vertices:
        v.co.x = (v.co.x - cx) * scale
        v.co.y = (v.co.y - cy) * scale
        v.co.z = (v.co.z - lo.z) * scale
    # Source already faces -Y in Blender (which exports as +Z forward in glTF).
    me.update()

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

    current = tri_count(target)
    if current > TARGET_TRIS:
        mod = target.modifiers.new('Decimate', 'DECIMATE')
        mod.decimate_type = 'COLLAPSE'
        mod.ratio = max(0.02, min(1.0, TARGET_TRIS / float(current)))
        mod.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = target
        bpy.ops.object.modifier_apply(modifier=mod.name)
    for p in target.data.polygons:
        p.use_smooth = True
    try:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception:
        pass
    pw.simplify_materials(target, 256)
    return target


def measure_tpose(obj):
    H = HEIGHT
    verts = obj.data.vertices
    arm = [v.co for v in verts if abs(v.co.x) > 0.25 * H]
    if not arm:
        arm = [v.co for v in verts if abs(v.co.x) > 0.18 * H]
    arm_z = sorted(v.z for v in arm)[len(arm) // 2]
    torso = sorted(abs(v.co.x) for v in verts
                   if 0.50 * H < v.co.z < 0.68 * H and abs(v.co.x) < 0.35 * H)
    torso_half = torso[int(len(torso) * 0.98)] if torso else 0.14 * H
    hand_x = max(abs(v.x) for v in arm)
    shoulder_x = max(0.085 * H, min(0.18 * H, torso_half * 1.02))
    elbow_x = shoulder_x + (hand_x - shoulder_x) * 0.46
    wrist_x = shoulder_x + (hand_x - shoulder_x) * 0.78
    return {
        'pose': 't', 'arm_angle': ARM_LOWER_ANGLE,
        'hipZ': 0.50, 'kneeZ': 0.27, 'ankleZ': 0.065,
        'shoulderZ': arm_z / H, 'neckZ': 0.845,
        'shoulderX': shoulder_x / H, 'elbowX': elbow_x / H,
        'elbowZ': arm_z / H, 'wristX': wrist_x / H, 'wristZ': arm_z / H,
        'handX': hand_x / H, 'handZ': arm_z / H,
        'armY': 0.0, 'armRadius': 0.080,
        'hipX': 0.058, 'kneeX': 0.050, 'ankleX': 0.047, 'footLen': 0.14,
        'legBlend': 0.030, 'forced': {},
        'target_tris': TARGET_TRIS, 'tex_px': 256,
    }


def rig_and_export(number, out_id, label):
    obj = extract_character(number)
    cfg = measure_tpose(obj)
    pw.assign_weights(obj, cfg)
    pw.lower_arms_to_apose(obj, cfg)
    arm = pw.build_armature(obj, cfg)
    bpy.ops.object.mode_set(mode='OBJECT')
    pw.reset_pose(arm)
    pw.make_action(arm, obj, 'Idle', pw.idle_frames())
    pw.make_action(arm, obj, 'Walk', pw.walk_frames(False), ground=True)
    pw.make_action(arm, obj, 'Run', pw.walk_frames(True), ground=True)
    arm.animation_data.action = None
    bpy.context.scene.frame_set(1)

    os.makedirs(OUT_DIR, exist_ok=True)
    out = os.path.join(OUT_DIR, out_id + '.glb')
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
    tris = tri_count(obj)
    print('WROTE %-10s %-40s tris=%d size=%dKB' % (
        out_id, label, tris, os.path.getsize(out) // 1024))


def main():
    for number, out_id, label in CHARS:
        rig_and_export(number, out_id, label)


if __name__ == '__main__':
    main()
