"""Rig and animate the Robo-soldier for Coastal Cruise (Neon City Island).

The supplied Sketchfab glTF (Robo-soldier by efforya, CC BY 4.0) is a static
21k-triangle A/gesture-pose robot built from 55 rigid named part meshes with a
single baseColor material and no skeleton. This script assigns every rigid
part to a bone, joins and decimates to a low-poly game mesh, lowers the arms
into a neutral carry pose, builds a 15-bone humanoid rig and authors
Idle/Walk/Run/Aim/Attack/Hit/Death clips.

Usage:
  blender --background --factory-startup --python tools/author-robo-rig.py -- \
    /tmp/robo_prep/scene.gltf /tmp/robo_animated.glb [target_triangles]
"""
import math
import os
import sys

import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

BODY = None
FPS = 24
TARGET_TRIS = 1300
TARGET_HEIGHT = 2.25


def args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    source = argv[0] if len(argv) > 0 else '/tmp/robo_prep/scene.gltf'
    output = argv[1] if len(argv) > 1 else '/tmp/robo_animated.glb'
    tris = int(argv[2]) if len(argv) > 2 else TARGET_TRIS
    return os.path.abspath(source), os.path.abspath(output), tris


def smoothstep(a, b, x):
    if a == b:
        return 0.0 if x < a else 1.0
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3.0 - 2.0 * t)


def part_bone(name, ctr):
    low = name.lower()
    if 'head' in low:
        return 'head'
    if 'porshni' in low:
        return 'spine'
    if 'taz_low' in low:
        return 'hips'
    side = 'L' if ctr.x < 0 else 'R'
    if any(k in low for k in ('bedro', 'nakolennikiniz', 'shtuka', 'golen', 'stopa', 'tazsustav')):
        if 'stopa' in low:
            return 'foot_' + side
        if 'bedro' in low or 'tazsustav' in low:
            return 'thigh_' + side
        return 'calf_' + side
    if any(k in low for k in ('plecho', 'predplechie', 'lokot', 'predkist', 'kistsustav', 'palec')):
        if 'plecho' in low or 'predplechie' in low:
            return 'upper_arm_' + side
        if 'lokot' in low or 'predkist' in low:
            return 'forearm_' + side
        return 'hand_' + side
    return 'spine'


def import_and_prepare(source, target_tris):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    bpy.ops.import_scene.gltf(filepath=source)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    if not meshes:
        raise RuntimeError('source has no mesh: ' + source)

    # Record each rigid part's centroid, bounds and target bone before joining.
    parts = []
    for obj in meshes:
        mw = obj.matrix_world
        pts = [mw @ v.co for v in obj.data.vertices]
        if not pts:
            continue
        mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
        mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
        ctr = (mn + mx) * 0.5
        pname = (obj.parent.name if obj.parent else '') + '|' + obj.name
        bone = part_bone(pname, ctr)
        parts.append({'obj': obj, 'name': obj.name, 'parent': obj.parent.name if obj.parent else '',
                      'mn': mn, 'mx': mx, 'ctr': ctr, 'bone': bone})
        vg = obj.vertex_groups.new(name=bone)
        vg.add(list(range(len(obj.data.vertices))), 1.0, 'REPLACE')

    def find_part(keyword, side=None):
        side_sign = 1.0 if side == 'R' else (-1.0 if side == 'L' else None)
        for p in parts:
            label = (p['parent'] + '|' + p['name']).lower()
            if keyword in label:
                if side_sign is not None:
                    # Use x sign in original orientation: R = +X, L = -X.
                    if (p['ctr'].x > 0) != (side_sign > 0):
                        continue
                return p
        return None

    # Capture arm/leg joint pivots in original coordinates.
    joints = {}
    for side in ('L', 'R'):
        sh = find_part('plecho', side)
        el = find_part('lokot', side)
        wr = find_part('kistsustav', side)
        fingers = [p for p in parts if 'palec' in (p['parent'] + '|' + p['name']).lower()
                   and (p['ctr'].x > 0) == (side == 'R')]
        tip = Vector((0, 0, 0))
        if fingers:
            for p in fingers:
                tip += p['ctr']
            tip /= len(fingers)
        else:
            tip = wr['ctr'] + (wr['ctr'] - el['ctr']) * 0.45
        hip = find_part('tazsustav', side)
        knee = find_part('nakolennikiniz', side)
        foot = find_part('stopa', side)
        ankle = Vector((foot['ctr'].x, -0.03, 0.48)) if foot else Vector((hip['ctr'].x, 0, 0.45))
        toe = Vector((foot['ctr'].x, foot['mx'].y - 0.05, 0.23)) if foot else Vector((hip['ctr'].x, 0.2, 0.2))
        joints[side] = {
            'shoulder': sh['ctr'].copy() if sh else Vector((0.48 if side == 'R' else -0.48, -0.1, 2.55)),
            'elbow': el['ctr'].copy() if el else Vector((0.55 if side == 'R' else -0.5, 0.02, 2.1)),
            'wrist': wr['ctr'].copy() if wr else Vector((0.42 if side == 'R' else -0.75, 0.43, 2.25)),
            'tip': tip.copy(),
            'hip': hip['ctr'].copy() if hip else Vector((0.26 if side == 'R' else -0.26, -0.01, 1.61)),
            'knee': knee['ctr'].copy() if knee else Vector((0.26 if side == 'R' else -0.26, -0.01, 1.01)),
            'ankle': ankle,
            'toe': toe,
        }

    bpy.ops.object.select_all(action='DESELECT')
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.join()
    mesh_obj = bpy.context.view_layer.objects.active
    mesh_obj.name = 'RoboSoldier'
    mesh_obj.data.name = 'RoboSoldierMesh'
    print('GROUPS', [g.name for g in mesh_obj.vertex_groups])

    me = mesh_obj.data
    tri_before = sum(len(p.vertices) - 2 for p in me.polygons)
    ratio = min(1.0, float(target_tris) / max(1, tri_before))
    dec = mesh_obj.modifiers.new('Decimate', 'DECIMATE')
    dec.decimate_type = 'COLLAPSE'
    dec.ratio = ratio
    dec.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=dec.name)
    try:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception:
        pass
    print('DECIMATE', tri_before, '->', sum(len(p.vertices) - 2 for p in mesh_obj.data.polygons),
          'verts', len(mesh_obj.data.vertices))

    me = mesh_obj.data
    zs = [v.co.z for v in me.vertices]
    min_z, max_z = min(zs), max(zs)
    scale = TARGET_HEIGHT / (max_z - min_z)
    # Front is +Y in the source; rotate 180 degrees around Z, then normalize
    # height and put the feet on Z=0. Keep the torso centered on the origin.
    norm = Matrix.Diagonal((scale, scale, scale, 1.0)) @ \
        Matrix.Translation((0.0, 0.0, -min_z)) @ Matrix.Rotation(math.pi, 4, 'Z')
    return mesh_obj, joints, norm, parts


def group_weight_map(mesh_obj):
    gnames = [g.name for g in mesh_obj.vertex_groups]
    gidx = {g.index: g.name for g in mesh_obj.vertex_groups}
    wmap = [dict() for _ in mesh_obj.data.vertices]
    for v in mesh_obj.data.vertices:
        for ge in v.groups:
            name = gidx.get(ge.group)
            if name:
                wmap[v.index][name] = wmap[v.index].get(name, 0.0) + ge.weight
    return wmap, gnames


def rotate_weighted(mesh_obj, wmap, bone_names, pivot, quat):
    for v in mesh_obj.data.vertices:
        w = 0.0
        for name in bone_names:
            w += wmap[v.index].get(name, 0.0)
        if w <= 1e-5:
            continue
        q = Quaternion((1, 0, 0, 0)).slerp(quat, min(1.0, w))
        v.co = pivot + q @ (v.co - pivot)
    mesh_obj.data.update()


def lower_arms(mesh_obj, joints):
    wmap, _ = group_weight_map(mesh_obj)
    lowered = {}
    for side in ('L', 'R'):
        j = joints[side]
        side_sign = 1.0 if side == 'R' else -1.0
        elbow = j['elbow'].copy()
        wrist = j['wrist'].copy()
        shoulder = j['shoulder'].copy()
        tip = j['tip'].copy()

        # 1) Straighten the bent forearm down from the elbow.
        fore_dir = (wrist - elbow).normalized()
        target_fore = Vector((0.0, 0.10, -1.0)).normalized()
        q_fore = fore_dir.rotation_difference(target_fore)
        rotate_weighted(mesh_obj, wmap, ['forearm_' + side, 'hand_' + side], elbow, q_fore)
        wrist2 = elbow + q_fore @ (wrist - elbow)
        tip2 = elbow + q_fore @ (tip - elbow)

        # 2) Swing the whole arm down alongside the torso.
        upper_dir = (elbow - shoulder).normalized()
        target_upper = Vector((side_sign * 0.12, 0.05, -1.0)).normalized()
        q_arm = upper_dir.rotation_difference(target_upper)
        rotate_weighted(mesh_obj, wmap, ['upper_arm_' + side, 'forearm_' + side, 'hand_' + side],
                        shoulder, q_arm)
        joint_out = {
            'shoulder': shoulder,
            'elbow': shoulder + q_arm @ (elbow - shoulder),
            'wrist': shoulder + q_arm @ (wrist2 - shoulder),
            'tip': shoulder + q_arm @ (tip2 - shoulder),
        }
        for k in ('hip', 'knee', 'ankle', 'toe'):
            joint_out[k] = j[k].copy()
        lowered[side] = joint_out
    return lowered


def build_armature(mesh_obj, lowered, norm):
    def T(p):
        return norm @ p

    scene = bpy.context.scene
    arm_data = bpy.data.armatures.new('RoboArmature')
    arm_obj = bpy.data.objects.new('RoboArmature', arm_data)
    scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    arm_obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')

    def bone(name, head, tail, parent=None, roll=(0, 1, 0)):
        b = arm_data.edit_bones.new(name)
        b.head = head
        b.tail = tail
        b.roll = 0.0
        if parent:
            b.parent = arm_data.edit_bones[parent]
            b.use_connect = False
        b.align_roll(Vector(roll))
        return b

    hips_a, hips_b = T(Vector((0, 0.05, 1.46))), T(Vector((0, 0.05, 1.62)))
    spine_a, spine_b = hips_b, T(Vector((0, 0.05, 2.18)))
    head_a, head_b = T(Vector((0, 0.05, 2.21))), T(Vector((0, 0.05, 2.68)))
    bone('hips', hips_a, hips_b, None, (0, -1, 0))
    bone('spine', spine_a, spine_b, 'hips', (0, -1, 0))
    bone('head', head_a, head_b, 'spine', (0, -1, 0))
    for side in ('L', 'R'):
        j = lowered[side]
        shoulder = T(j['shoulder'])
        elbow = T(j['elbow'])
        wrist = T(j['wrist'])
        tip = T(j['tip'])
        hip = T(j['hip'])
        knee = T(j['knee'])
        ankle = T(j['ankle'])
        toe = T(j['toe'])
        bone('upper_arm_' + side, shoulder, elbow, 'spine', (0, 1, 0))
        bone('forearm_' + side, elbow, wrist, 'upper_arm_' + side, (0, 1, 0))
        bone('hand_' + side, wrist, tip, 'forearm_' + side, (0, 1, 0))
        bone('thigh_' + side, hip, knee, 'hips', (0, 1, 0))
        bone('calf_' + side, knee, ankle, 'thigh_' + side, (0, 1, 0))
        bone('foot_' + side, ankle, toe, 'calf_' + side, (0, 1, 0))

    bpy.ops.object.mode_set(mode='OBJECT')
    mesh_obj.parent = arm_obj
    mod = mesh_obj.modifiers.new('Armature', 'ARMATURE')
    mod.object = arm_obj
    mod.use_vertex_groups = True
    return arm_obj


def reset_pose(arm):
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)


def apply_pose(arm, pose):
    for name, values in pose.items():
        pb = arm.pose.bones.get(name)
        if not pb:
            raise RuntimeError('missing bone ' + name)
        rot = values.get('rot', (0.0, 0.0, 0.0))
        pb.rotation_quaternion = Euler(tuple(math.radians(v) for v in rot), 'XYZ').to_quaternion()
        if 'loc' in values:
            pb.location = values['loc']
        if 'scale' in values:
            pb.scale = values['scale']


def lowest_vertex_z():
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    evaluated = BODY.evaluated_get(depsgraph)
    mesh = evaluated.to_mesh()
    low = 1e9
    for vert in mesh.vertices:
        z = (evaluated.matrix_world @ vert.co).z
        if z < low:
            low = z
    evaluated.to_mesh_clear()
    return low


def make_action(arm, name, frames, ground=False):
    action = bpy.data.actions.new(name)
    arm.animation_data_create()
    arm.animation_data.action = action
    scene = bpy.context.scene
    for frame, pose in frames:
        scene.frame_set(frame)
        reset_pose(arm)
        apply_pose(arm, pose)
        if ground:
            hips = arm.pose.bones.get('hips')
            if hips is not None:
                hips.location.y -= lowest_vertex_z()
        for bone_name in pose:
            pb = arm.pose.bones[bone_name]
            pb.keyframe_insert(data_path='rotation_quaternion', frame=frame, group=bone_name)
            if 'loc' in pose[bone_name] or (ground and bone_name == 'hips'):
                pb.keyframe_insert(data_path='location', frame=frame, group=bone_name)
            if 'scale' in pose[bone_name]:
                pb.keyframe_insert(data_path='scale', frame=frame, group=bone_name)
    action.name = name
    return action


def cycle(count, fn, step=1):
    frames = []
    for frame in range(1, count + 1, step):
        frames.append((frame, fn((frame - 1) / (count - 1) * math.pi * 2)))
    if frames[-1][0] != count:
        frames.append((count, fn(math.pi * 2)))
    return frames


def idle_frames():
    return [
        (1, {'spine': {'rot': (0.6, 0, 0)}, 'head': {'rot': (-0.4, 0, 0)},
             'upper_arm_L': {'rot': (-1.5, 0, 0)}, 'upper_arm_R': {'rot': (-1.5, 0, 0)},
             'forearm_L': {'rot': (-3.0, 0, 0)}, 'forearm_R': {'rot': (-3.0, 0, 0)}}),
        (13, {'hips': {'rot': (0, 1.0, 0)}, 'spine': {'rot': (1.8, -0.4, 0)},
              'head': {'rot': (-1.4, 3.0, 0)},
              'upper_arm_L': {'rot': (-0.6, 0, 0)}, 'upper_arm_R': {'rot': (-2.2, 0, 0)},
              'forearm_L': {'rot': (-3.5, 0, 0)}, 'forearm_R': {'rot': (-2.2, 0, 0)}}),
        (25, {'spine': {'rot': (0.6, 0, 0)}, 'head': {'rot': (-0.4, 0, 0)},
              'upper_arm_L': {'rot': (-1.5, 0, 0)}, 'upper_arm_R': {'rot': (-1.5, 0, 0)},
              'forearm_L': {'rot': (-3.0, 0, 0)}, 'forearm_R': {'rot': (-3.0, 0, 0)}}),
        (37, {'hips': {'rot': (0, -1.0, 0)}, 'spine': {'rot': (1.4, 0.4, 0)},
              'head': {'rot': (-1.0, -3.0, 0)},
              'upper_arm_L': {'rot': (-2.2, 0, 0)}, 'upper_arm_R': {'rot': (-0.6, 0, 0)},
              'forearm_L': {'rot': (-2.2, 0, 0)}, 'forearm_R': {'rot': (-3.5, 0, 0)}}),
        (49, {'spine': {'rot': (0.6, 0, 0)}, 'head': {'rot': (-0.4, 0, 0)},
              'upper_arm_L': {'rot': (-1.5, 0, 0)}, 'upper_arm_R': {'rot': (-1.5, 0, 0)},
              'forearm_L': {'rot': (-3.0, 0, 0)}, 'forearm_R': {'rot': (-3.0, 0, 0)}})
    ]


def walk_frames(run=False):
    if run:
        count = 15; swing = 40.0; arm_swing = 28.0; lean = 6.0
        base_knee = 8.0; knee_amp = 66.0; arm_base = 18.0; arm_pump = 24.0; twist = 3.0
    else:
        count = 25; swing = 27.0; arm_swing = 18.0; lean = 2.0
        base_knee = 5.0; knee_amp = 38.0; arm_base = 8.0; arm_pump = 12.0; twist = 2.0

    def pose(phase):
        s = math.sin(phase); c = math.cos(phase)
        left = -swing * s; right = swing * s
        knee_l = base_knee + knee_amp * (max(0.0, c) ** 1.4)
        knee_r = base_knee + knee_amp * (max(0.0, -c) ** 1.4)
        foot_l = -(left + knee_l) * 0.55
        foot_r = -(right + knee_r) * 0.55
        return {
            'hips': {'rot': (0, twist * s, 1.6 * s)},
            'spine': {'rot': (lean, -twist * 0.6 * s, 0)},
            'head': {'rot': (-lean * 0.35, 1.0 * s, 0)},
            'thigh_L': {'rot': (left, 0, 0)}, 'thigh_R': {'rot': (right, 0, 0)},
            'calf_L': {'rot': (knee_l, 0, 0)}, 'calf_R': {'rot': (knee_r, 0, 0)},
            'foot_L': {'rot': (foot_l, 0, 0)}, 'foot_R': {'rot': (foot_r, 0, 0)},
            'upper_arm_L': {'rot': (arm_swing * s, 0, 0)},
            'upper_arm_R': {'rot': (-arm_swing * s, 0, 0)},
            'forearm_L': {'rot': (-(arm_base + max(0.0, -s) * arm_pump), 0, 0)},
            'forearm_R': {'rot': (-(arm_base + max(0.0, s) * arm_pump), 0, 0)}
        }
    return cycle(count, pose, 1)


def aim_frames():
    ready = {
        'spine': {'rot': (2.5, 0, 0)}, 'head': {'rot': (-1.5, 0, 0)},
        'upper_arm_R': {'rot': (-76.0, 0, 0)}, 'forearm_R': {'rot': (-8.0, 0, 0)},
        'upper_arm_L': {'rot': (-60.0, 0, -22.0)}, 'forearm_L': {'rot': (-38.0, 0, 0)}
    }
    recoil = {
        'spine': {'rot': (1.0, 0, 0)}, 'head': {'rot': (-0.8, 0, 0)},
        'upper_arm_R': {'rot': (-78.0, 0, 0)}, 'forearm_R': {'rot': (-10.0, 0, 0)},
        'upper_arm_L': {'rot': (-60.0, 0, -22.0)}, 'forearm_L': {'rot': (-38.0, 0, 0)}
    }
    return [(1, ready), (7, recoil), (13, ready), (25, ready)]


def attack_frames():
    return [
        (1, {'forearm_L': {'rot': (-8, 0, 0)}, 'forearm_R': {'rot': (-8, 0, 0)}}),
        (5, {'spine': {'rot': (4, -14, 0)}, 'head': {'rot': (0, 8, 0)},
             'upper_arm_R': {'rot': (-48, 0, 0)}, 'forearm_R': {'rot': (-62, 0, 0)},
             'upper_arm_L': {'rot': (18, 0, 0)}, 'forearm_L': {'rot': (-30, 0, 0)}}),
        (10, {'hips': {'rot': (0, 6, 0)}, 'spine': {'rot': (8, 14, 0)},
              'head': {'rot': (-2, -6, 0)},
              'upper_arm_R': {'rot': (-84, 0, 0)}, 'forearm_R': {'rot': (-8, 0, 0)},
              'upper_arm_L': {'rot': (12, 0, 0)}, 'forearm_L': {'rot': (-38, 0, 0)}}),
        (20, {'spine': {'rot': (3, 4, 0)}, 'upper_arm_R': {'rot': (-28, 0, 0)},
              'forearm_R': {'rot': (-24, 0, 0)}, 'forearm_L': {'rot': (-12, 0, 0)}}),
        (26, {'forearm_L': {'rot': (-8, 0, 0)}, 'forearm_R': {'rot': (-8, 0, 0)}})
    ]


def hit_frames():
    return [
        (1, {'forearm_L': {'rot': (-8, 0, 0)}, 'forearm_R': {'rot': (-8, 0, 0)}}),
        (4, {'hips': {'rot': (-5, 0, 0)}, 'spine': {'rot': (-14, 0, 0)},
             'head': {'rot': (-12, 0, 0)},
             'upper_arm_L': {'rot': (28, 0, 0)}, 'upper_arm_R': {'rot': (24, 0, 0)},
             'forearm_L': {'rot': (-42, 0, 0)}, 'forearm_R': {'rot': (-36, 0, 0)}}),
        (16, {'forearm_L': {'rot': (-8, 0, 0)}, 'forearm_R': {'rot': (-8, 0, 0)}})
    ]


def death_frames():
    return [
        (1, {'forearm_L': {'rot': (-8, 0, 0)}, 'forearm_R': {'rot': (-8, 0, 0)}}),
        (10, {'hips': {'rot': (-40, 0, 0), 'loc': (0, -0.1, 0)},
              'spine': {'rot': (-10, 0, 0)},
              'upper_arm_L': {'rot': (40, 0, 0)}, 'upper_arm_R': {'rot': (36, 0, 0)},
              'thigh_L': {'rot': (-20, 0, 0)}, 'thigh_R': {'rot': (16, 0, 0)}}),
        (26, {'hips': {'rot': (-84, 0, 0), 'loc': (0, -0.45, 0)},
              'upper_arm_L': {'rot': (60, 0, 0)}, 'upper_arm_R': {'rot': (56, 0, 0)},
              'thigh_L': {'rot': (-35, 0, 0)}, 'thigh_R': {'rot': (25, 0, 0)}})
    ]


def main():
    global BODY
    source, output, target_tris = args()
    BODY, joints, norm, parts = import_and_prepare(source, target_tris)
    lowered = lower_arms(BODY, joints)
    BODY.data.transform(norm)
    BODY.data.update()
    arm = build_armature(BODY, lowered, norm)
    reset_pose(arm)
    make_action(arm, 'Idle', idle_frames())
    make_action(arm, 'Walk', walk_frames(False), ground=True)
    make_action(arm, 'Run', walk_frames(True), ground=True)
    make_action(arm, 'Aim', aim_frames())
    make_action(arm, 'Attack', attack_frames())
    make_action(arm, 'Hit', hit_frames())
    make_action(arm, 'Death', death_frames())
    arm.animation_data.action = None
    bpy.context.scene.frame_set(1)
    reset_pose(arm)
    for mat in bpy.data.materials:
        mat.use_backface_culling = False
    bpy.ops.export_scene.gltf(
        filepath=output,
        export_format='GLB',
        export_animations=True,
        export_animation_mode='ACTIONS',
        export_frame_range=True,
        export_frame_step=1,
        export_force_sampling=True,
        export_anim_slide_to_zero=True,
        export_apply=False,
        export_yup=True,
        use_selection=False
    )
    print('wrote', output, 'clips:', [a.name for a in bpy.data.actions])


if __name__ == '__main__':
    main()
