#!/usr/bin/env python3
"""Rig and animate the Citizen NPC Pack 1 characters for Coastal Cruise.

The supplied Sketchfab scene contains 14 static low-poly citizen characters
(eight men and six women in smart-casual / office clothing) split into a body
mesh and a head/hands mesh per character, with no rigs or animation clips.
Each pair is joined, normalised to 1.75 m, oriented with +Z forward in glTF,
welded, given deterministic 13-bone weights, and exported with Idle/Walk/Run
clips. Textures are resized to 256 px and exported as JPEG to keep the offline
NPC pack compact.

Usage:
  blender --background --factory-startup --python tools/prep-citizen-pack-glbs.py
"""
import importlib.util
import os

import bmesh
import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SOURCE = os.path.join(ROOT, 'assets/downloaded_src/citizen_npc_pack_1/scene.gltf')
OUT_DIR = os.path.join(ROOT, 'assets/models/npcs')
HEIGHT = 1.75
FPS = 24

spec = importlib.util.spec_from_file_location(
    'prep_women', os.path.join(ROOT, 'tools/prep-women-glbs.py'))
pw = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pw)

# (source number, output id, readable name, female)
CHARS = [
    (1, 'citizen_001', 'Citizen 01 – olive suit', False),
    (2, 'citizen_002', 'Citizen 02 – white blouse & floral skirt', True),
    (3, 'citizen_003', 'Citizen 03 – dark cardigan', False),
    (4, 'citizen_004', 'Citizen 04 – black suit', False),
    (5, 'citizen_005', 'Citizen 05 – grey skirt suit', True),
    (6, 'citizen_006', 'Citizen 06 – red sweater', False),
    (7, 'citizen_007', 'Citizen 07 – white blouse & patterned skirt', True),
    (8, 'citizen_008', 'Citizen 08 – dark jacket & khaki trousers', False),
    (9, 'citizen_009', 'Citizen 09 – beige top & orange skirt', True),
    (10, 'citizen_010', 'Citizen 10 – green overshirt', False),
    (11, 'citizen_011', 'Citizen 11 – blue shirt', False),
    (12, 'citizen_012', 'Citizen 12 – navy jacket & cream trousers', False),
    (13, 'citizen_013', 'Citizen 13 – cream blouse & burgundy skirt', True),
    (14, 'citizen_014', 'Citizen 14 – cream shirt & white trousers', True),
]


def extract_character(number):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    bpy.ops.import_scene.gltf(filepath=SOURCE)
    prefix = 'Citizen 00amza_%03d_' % number
    parts = [o for o in scene.objects if o.type == 'MESH' and o.name.startswith(prefix)]
    if len(parts) < 2:
        raise RuntimeError('source character meshes missing: ' + prefix)
    # Detach the two body / head meshes from the Sketchfab empties, preserve
    # their world placement and drop every other object in the scene.
    for o in parts:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
    for o in list(scene.objects):
        if o not in parts:
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = max(parts, key=lambda o: len(o.data.polygons))
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(parts) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = 'citizen_%03d' % number
    try:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception:
        pass

    me = obj.data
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

    # Weld split UV/normal corners so decimation and weighting see a clean mesh.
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
    pw.simplify_materials(obj, 256)
    return obj


def measure_cfg(obj, female):
    """Measure the character's existing A-pose arms and build a rig config."""
    H = HEIGHT
    verts = obj.data.vertices

    def pct(vals, q):
        vals = sorted(vals)
        return vals[min(len(vals) - 1, int(len(vals) * q))] if vals else 0.0

    # Shoulder width from the upper torso band (arms are already sloping down
    # in this pack, so use the outer silhouette around shoulder height and put
    # the joint inside the sleeve).
    band = [abs(v.co.x) for v in verts
            if 0.77 * H < v.co.z < 0.82 * H and abs(v.co.x) > 0.025 * H]
    shoulder_outer = pct(band, 0.95)
    shoulderX = max(0.075, min(0.118, (shoulder_outer * 0.70) / H))
    shoulderZ = 0.795 if female else 0.800

    # Hand tip and height from the widest lateral vertices.
    max_x = max(abs(v.co.x) for v in verts)
    hand = [v for v in verts if abs(v.co.x) >= max_x - 0.02 * H]
    handX = max_x / H
    handZ = (sum(v.co.z for v in hand) / len(hand)) / H

    dx = handX - shoulderX
    dz = handZ - shoulderZ
    elbowX = shoulderX + dx * 0.44
    elbowZ = shoulderZ + dz * 0.44
    wristX = shoulderX + dx * 0.77
    wristZ = shoulderZ + dz * 0.77

    return {
        'pose': 'a', 'arm_angle': 0.0,
        'hipZ': 0.50, 'kneeZ': 0.27, 'ankleZ': 0.065,
        'shoulderZ': shoulderZ, 'neckZ': 0.845,
        'shoulderX': shoulderX, 'elbowX': elbowX, 'elbowZ': elbowZ,
        'wristX': wristX, 'wristZ': wristZ,
        'handX': handX, 'handZ': handZ,
        'armY': 0.0, 'armRadius': 0.078,
        'armMinZ': min(0.44, handZ - 0.065),
        'hipX': 0.058, 'kneeX': 0.050, 'ankleX': 0.047, 'footLen': 0.14,
        'legBlend': 0.032, 'forced': {},
        'target_tris': 0, 'tex_px': 256,
    }


def rig_and_export(number, out_id, label, female):
    obj = extract_character(number)
    cfg = measure_cfg(obj, female)
    pw.assign_weights(obj, cfg)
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
    tris = sum(max(0, len(p.vertices) - 2) for p in obj.data.polygons)
    print('WROTE %-14s %-42s tris=%d size=%dKB' % (
        out_id, label, tris, os.path.getsize(out) // 1024))


def main():
    for number, out_id, label, female in CHARS:
        rig_and_export(number, out_id, label, female)


if __name__ == '__main__':
    main()
