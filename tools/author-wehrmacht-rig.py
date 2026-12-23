"""Rig and animate the WW2 German Wehrmacht Soldier for Coastal Cruise.

The supplied Sketchfab glTF (WW2 German Wehrmacht Soldier by Tactical_Gamer,
CC BY 4.0) is a static 38k-triangle A-pose mesh with four 2048px PBR material
sets and no skeleton. This script joins the outer meshes (dropping the tiny
eye mesh), decimates to a low-poly game mesh, builds a compact 15-bone rig with
spatial vertex weights, lowers the arms to a relaxed pose, authors
Idle/Walk/Run/Aim/Attack/Hit/Death clips and exports a single GLB with the
three downscaled baseColor textures embedded.

Usage:
  blender --background --factory-startup --python tools/author-wehrmacht-rig.py -- \
    /tmp/wehrmacht_prep/scene.gltf /tmp/wehrmacht_animated.glb [target_triangles]
"""
import math
import os
import sys

import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

BODY = None
FPS = 24
TARGET_TRIS = 1600
ARM_ANGLE = 29.0
SHOULDER = (0.235, 0.05, 1.50)


def args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    source = argv[0] if len(argv) > 0 else '/tmp/wehrmacht_prep/scene.gltf'
    output = argv[1] if len(argv) > 1 else '/tmp/wehrmacht_animated.glb'
    tris = int(argv[2]) if len(argv) > 2 else TARGET_TRIS
    return os.path.abspath(source), os.path.abspath(output), tris


def smoothstep(a, b, x):
    if a == b:
        return 0.0 if x < a else 1.0
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3.0 - 2.0 * t)


def import_and_prepare(source, target_tris):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    bpy.ops.import_scene.gltf(filepath=source)

    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    if not meshes:
        raise RuntimeError('source has no mesh: ' + source)

    # The smallest mesh is just the eyeballs with their own material; the
    # painted head texture already reads fine at game distance.
    for obj in list(meshes):
        mats = [ms.material.name.lower() for ms in obj.material_slots if ms.material]
        if mats and all(m == 'material' for m in mats):
            meshes.remove(obj)
            bpy.data.objects.remove(obj, do_unlink=True)

    bpy.ops.object.select_all(action='DESELECT')
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    # Detach from Sketchfab's rotated/scaled empties before baking transforms.
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.join()
    mesh_obj = bpy.context.view_layer.objects.active
    mesh_obj.name = 'WehrmachtSoldier'
    mesh_obj.data.name = 'WehrmachtSoldierMesh'

    # Normalize to a 1.9 m character standing on Y=0 (Blender Z=0), facing -Y.
    me = mesh_obj.data
    xs = [v.co.x for v in me.vertices]
    ys = [v.co.y for v in me.vertices]
    zs = [v.co.z for v in me.vertices]
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    min_z, max_z = min(zs), max(zs)
    scale = 1.9 / (max_z - min_z)
    cx = (min_x + max_x) * 0.5
    cy = (min_y + max_y) * 0.5
    me.transform(Matrix.Scale(scale, 4) @ Matrix.Translation((-cx, -cy, -min_z)))
    me.update()

    # Only the first UV set feeds the baseColor textures. Extra Sketchfab
    # lightmap/AO UV sets would bloat the skinned vertex layout.
    if len(me.uv_layers) > 1:
        for layer in list(me.uv_layers)[1:]:
            me.uv_layers.remove(layer)
    if me.uv_layers:
        me.uv_layers[0].active_render = True

    # Decimate the joined shell before weighting/rigging so the animated
    # airport soldiers stay light enough to draw 20+ at once.
    tri_before = sum(len(p.vertices) - 2 for p in me.polygons)
    ratio = min(1.0, float(target_tris) / max(1, tri_before))
    bpy.context.view_layer.objects.active = mesh_obj
    mesh_obj.select_set(True)
    dec = mesh_obj.modifiers.new('Decimate', 'DECIMATE')
    dec.decimate_type = 'COLLAPSE'
    dec.ratio = ratio
    dec.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=dec.name)
    try:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception:
        pass
    me = mesh_obj.data
    me.update()
    print('DECIMATE', tri_before, '->', sum(len(p.vertices) - 2 for p in me.polygons),
          'verts', len(me.vertices), 'scale', round(scale, 4))
    return mesh_obj


def connected_components(mesh_obj):
    me = mesh_obj.data
    adj = [[] for _ in me.vertices]
    for e in me.edges:
        a, b = e.vertices
        adj[a].append(b)
        adj[b].append(a)
    seen = [False] * len(me.vertices)
    comps = []
    for i in range(len(me.vertices)):
        if seen[i]:
            continue
        stack = [i]
        seen[i] = True
        comp = []
        while stack:
            v = stack.pop()
            comp.append(v)
            for n in adj[v]:
                if not seen[n]:
                    seen[n] = True
                    stack.append(n)
        comps.append(comp)
    return comps


def arm_point(side, x, y, z):
    pivot = Vector((side * SHOULDER[0], SHOULDER[1], SHOULDER[2]))
    q = Quaternion((0.0, 1.0, 0.0), math.radians(side * ARM_ANGLE))
    return pivot + q @ (Vector((side * x, y, z)) - pivot)


def assign_weights(mesh_obj):
    me = mesh_obj.data
    comps = connected_components(mesh_obj)
    names = [
        'hips', 'spine', 'head',
        'upper_arm_L', 'forearm_L', 'hand_L',
        'upper_arm_R', 'forearm_R', 'hand_R',
        'thigh_L', 'calf_L', 'foot_L',
        'thigh_R', 'calf_R', 'foot_R'
    ]
    groups = {n: mesh_obj.vertex_groups.new(name=n) for n in names}
    weights = [dict() for _ in me.vertices]

    def add(i, name, w):
        if w <= 1e-5:
            return
        weights[i][name] = weights[i].get(name, 0.0) + w

    # Each clothing/skin shell stays a separate connected island after
    # decimation, so classifying islands cleanly separates limbs from torso,
    # belt gear, helmet and head.
    kinds = []
    for comp in comps:
        pts = [me.vertices[i].co for i in comp]
        mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
        mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
        ctr = (mn + mx) * 0.5
        if abs(ctr.x) > 0.27 and ctr.z > 0.85 and mx.z < 1.75:
            side = 'L' if ctr.x < 0 else 'R'
            part = 'hand' if abs(ctr.x) > 0.55 else 'arm'
            kinds.append((part, side))
        elif ctr.z < 0.90 and abs(ctr.x) > 0.04:
            side = 'L' if ctr.x < 0 else 'R'
            kinds.append(('leg', side))
        else:
            kinds.append(('body', ''))

    for comp, (kind, side) in zip(comps, kinds):
        for i in comp:
            x, y, z = me.vertices[i].co.x, me.vertices[i].co.y, me.vertices[i].co.z
            if kind == 'hand':
                add(i, 'hand_' + side, 1.0)
            elif kind == 'arm':
                ax = abs(x)
                fore = smoothstep(0.37, 0.47, ax)
                add(i, 'upper_arm_' + side, 1.0 - fore)
                add(i, 'forearm_' + side, fore)
            elif kind == 'leg':
                foot = 1.0 - smoothstep(0.10, 0.22, z)
                thigh = smoothstep(0.50, 0.62, z)
                calf = max(0.0, 1.0 - foot - thigh)
                add(i, 'foot_' + side, foot)
                add(i, 'calf_' + side, calf)
                add(i, 'thigh_' + side, thigh)
            else:
                head_w = smoothstep(1.61, 1.72, z)
                spine_w_total = smoothstep(1.04, 1.22, z)
                spine_w = spine_w_total * (1.0 - head_w)
                hips_w = max(0.0, 1.0 - spine_w - head_w)
                add(i, 'head', head_w)
                add(i, 'spine', spine_w)
                add(i, 'hips', hips_w)

    for i, w in enumerate(weights):
        total = sum(w.values()) or 1.0
        for name, val in w.items():
            groups[name].add([i], val / total, 'REPLACE')
    print('WEIGHTS', len(comps), 'islands',
          {k: sum(1 for c in kinds if c == k) for k in set(kinds)})
    return kinds


def lower_arms(mesh_obj):
    """Rotate the A-pose arms down to a relaxed carry pose before binding."""
    me = mesh_obj.data
    names = ['upper_arm_L', 'forearm_L', 'hand_L',
             'upper_arm_R', 'forearm_R', 'hand_R']
    gidx = {g.name: g.index for g in mesh_obj.vertex_groups}
    arm_ids = {gidx[n] for n in names}
    for v in me.vertices:
        arm_w = 0.0
        for ge in v.groups:
            if ge.group in arm_ids:
                arm_w += ge.weight
        if arm_w <= 1e-5:
            continue
        side = -1.0 if v.co.x < 0 else 1.0
        pivot = Vector((side * SHOULDER[0], SHOULDER[1], SHOULDER[2]))
        q = Quaternion((0.0, 1.0, 0.0), math.radians(side * ARM_ANGLE * arm_w))
        v.co = pivot + q @ (v.co - pivot)
    me.update()
    try:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception:
        pass


def build_armature(mesh_obj):
    scene = bpy.context.scene
    arm_data = bpy.data.armatures.new('WehrmachtArmature')
    arm_obj = bpy.data.objects.new('WehrmachtArmature', arm_data)
    scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    arm_obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')

    def bone(name, head, tail, parent=None, roll=(0, 1, 0)):
        b = arm_data.edit_bones.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        b.roll = 0.0
        if parent:
            b.parent = arm_data.edit_bones[parent]
            b.use_connect = False
        b.align_roll(Vector(roll))
        return b

    bone('hips', (0, 0.02, 0.94), (0, 0.02, 1.06), None, (0, -1, 0))
    bone('spine', (0, 0.02, 1.06), (0, 0.02, 1.52), 'hips', (0, -1, 0))
    bone('head', (0, 0.02, 1.56), (0, 0.02, 1.88), 'spine', (0, -1, 0))
    for side, sx in (('L', -1.0), ('R', 1.0)):
        shoulder = arm_point(sx, SHOULDER[0], SHOULDER[1], SHOULDER[2])
        elbow = arm_point(sx, 0.44, 0.085, 1.25)
        wrist = arm_point(sx, 0.59, -0.02, 1.10)
        fingertip = arm_point(sx, 0.70, -0.10, 0.93)
        bone('upper_arm_' + side, shoulder, elbow, 'spine', (0, 1, 0))
        bone('forearm_' + side, elbow, wrist, 'upper_arm_' + side, (0, 1, 0))
        bone('hand_' + side, wrist, fingertip, 'forearm_' + side, (0, 1, 0))
        bone('thigh_' + side, (sx * 0.125, 0.02, 0.94), (sx * 0.125, 0.02, 0.57),
             'hips', (0, 1, 0))
        bone('calf_' + side, (sx * 0.125, 0.02, 0.57), (sx * 0.125, 0.02, 0.16),
             'thigh_' + side, (0, 1, 0))
        bone('foot_' + side, (sx * 0.125, 0.02, 0.16), (sx * 0.125, -0.17, 0.03),
             'calf_' + side, (0, 1, 0))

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
        (1, {'spine': {'rot': (0.6, 0, 0)},
             'head': {'rot': (-0.4, 0, 0)},
             'upper_arm_L': {'rot': (-2.5, 0, 0)},
             'upper_arm_R': {'rot': (-2.0, 0, 0)},
             'forearm_L': {'rot': (-4.0, 0, 0)},
             'forearm_R': {'rot': (-4.0, 0, 0)}}),
        (13, {'hips': {'rot': (0, 1.0, 0)},
              'spine': {'rot': (1.8, -0.4, 0)},
              'head': {'rot': (-1.4, 3.0, 0)},
              'upper_arm_L': {'rot': (-1.0, 0, 0)},
              'upper_arm_R': {'rot': (-2.8, 0, 0)},
              'forearm_L': {'rot': (-5.0, 0, 0)},
              'forearm_R': {'rot': (-3.0, 0, 0)}}),
        (25, {'spine': {'rot': (0.6, 0, 0)},
              'head': {'rot': (-0.4, 0, 0)},
              'upper_arm_L': {'rot': (-2.5, 0, 0)},
              'upper_arm_R': {'rot': (-2.0, 0, 0)},
              'forearm_L': {'rot': (-4.0, 0, 0)},
              'forearm_R': {'rot': (-4.0, 0, 0)}}),
        (37, {'hips': {'rot': (0, -1.0, 0)},
              'spine': {'rot': (1.4, 0.4, 0)},
              'head': {'rot': (-1.0, -3.0, 0)},
              'upper_arm_L': {'rot': (-2.8, 0, 0)},
              'upper_arm_R': {'rot': (-1.0, 0, 0)},
              'forearm_L': {'rot': (-3.0, 0, 0)},
              'forearm_R': {'rot': (-5.0, 0, 0)}}),
        (49, {'spine': {'rot': (0.6, 0, 0)},
              'head': {'rot': (-0.4, 0, 0)},
              'upper_arm_L': {'rot': (-2.5, 0, 0)},
              'upper_arm_R': {'rot': (-2.0, 0, 0)},
              'forearm_L': {'rot': (-4.0, 0, 0)},
              'forearm_R': {'rot': (-4.0, 0, 0)}})
    ]


def walk_frames(run=False):
    if run:
        count = 15
        swing = 46.0
        arm_swing = 34.0
        lean = 8.0
        base_knee = 8.0
        knee_amp = 78.0
        arm_base = 22.0
        arm_pump = 30.0
        twist = 4.0
    else:
        count = 25
        swing = 31.0
        arm_swing = 22.0
        lean = 2.5
        base_knee = 5.0
        knee_amp = 44.0
        arm_base = 8.0
        arm_pump = 14.0
        twist = 2.5

    def pose(phase):
        s = math.sin(phase)
        c = math.cos(phase)
        left = -swing * s
        right = swing * s
        knee_l = base_knee + knee_amp * (max(0.0, c) ** 1.4)
        knee_r = base_knee + knee_amp * (max(0.0, -c) ** 1.4)
        foot_l = -(left + knee_l) * 0.55
        foot_r = -(right + knee_r) * 0.55
        return {
            'hips': {'rot': (0, twist * s, 2.0 * s)},
            'spine': {'rot': (lean, -twist * 0.6 * s, 0)},
            'head': {'rot': (-lean * 0.35, 1.2 * s, 0)},
            'thigh_L': {'rot': (left, 0, 0)},
            'thigh_R': {'rot': (right, 0, 0)},
            'calf_L': {'rot': (knee_l, 0, 0)},
            'calf_R': {'rot': (knee_r, 0, 0)},
            'foot_L': {'rot': (foot_l, 0, 0)},
            'foot_R': {'rot': (foot_r, 0, 0)},
            'upper_arm_L': {'rot': (arm_swing * s, 0, 0)},
            'upper_arm_R': {'rot': (-arm_swing * s, 0, 0)},
            'forearm_L': {'rot': (-(arm_base + max(0.0, -s) * arm_pump), 0, 0)},
            'forearm_R': {'rot': (-(arm_base + max(0.0, s) * arm_pump), 0, 0)}
        }

    return cycle(count, pose, 1)


def aim_frames():
    """Rifle stance: right arm shouldered, left hand supporting the fore-end."""
    ready = {
        'spine': {'rot': (3.0, 0, 0)},
        'head': {'rot': (-2.0, 0, 0)},
        'upper_arm_R': {'rot': (-78.0, 0, 0)},
        'forearm_R': {'rot': (-8.0, 0, 0)},
        'upper_arm_L': {'rot': (-64.0, 0, -24.0)},
        'forearm_L': {'rot': (-42.0, 0, 0)}
    }
    recoil = {
        'spine': {'rot': (1.5, 0, 0)},
        'head': {'rot': (-1.0, 0, 0)},
        'upper_arm_R': {'rot': (-80.0, 0, 0)},
        'forearm_R': {'rot': (-10.0, 0, 0)},
        'upper_arm_L': {'rot': (-64.0, 0, -24.0)},
        'forearm_L': {'rot': (-42.0, 0, 0)}
    }
    return [(1, ready), (7, recoil), (13, ready), (25, ready)]


def attack_frames():
    return [
        (1, {'forearm_L': {'rot': (-8, 0, 0)}, 'forearm_R': {'rot': (-8, 0, 0)}}),
        (5, {'spine': {'rot': (4, -16, 0)},
             'head': {'rot': (0, 10, 0)},
             'upper_arm_R': {'rot': (-48, 0, 0)},
             'forearm_R': {'rot': (-70, 0, 0)},
             'upper_arm_L': {'rot': (22, 0, 0)},
             'forearm_L': {'rot': (-34, 0, 0)}}),
        (10, {'hips': {'rot': (0, 8, 0)},
              'spine': {'rot': (9, 17, 0)},
              'head': {'rot': (-2, -8, 0)},
              'upper_arm_R': {'rot': (-86, 0, 0)},
              'forearm_R': {'rot': (-8, 0, 0)},
              'upper_arm_L': {'rot': (16, 0, 0)},
              'forearm_L': {'rot': (-42, 0, 0)}}),
        (14, {'spine': {'rot': (7, 12, 0)},
              'upper_arm_R': {'rot': (-74, 0, 0)},
              'forearm_R': {'rot': (-12, 0, 0)},
              'upper_arm_L': {'rot': (12, 0, 0)},
              'forearm_L': {'rot': (-36, 0, 0)}}),
        (20, {'spine': {'rot': (3, 4, 0)},
              'upper_arm_R': {'rot': (-28, 0, 0)},
              'forearm_R': {'rot': (-26, 0, 0)},
              'forearm_L': {'rot': (-12, 0, 0)}}),
        (26, {'forearm_L': {'rot': (-8, 0, 0)}, 'forearm_R': {'rot': (-8, 0, 0)}})
    ]


def hit_frames():
    return [
        (1, {'forearm_L': {'rot': (-8, 0, 0)}, 'forearm_R': {'rot': (-8, 0, 0)}}),
        (4, {'hips': {'rot': (-6, 0, 0)},
             'spine': {'rot': (-16, 0, 0)},
             'head': {'rot': (-14, 0, 0)},
             'upper_arm_L': {'rot': (32, 0, 0)},
             'upper_arm_R': {'rot': (28, 0, 0)},
             'forearm_L': {'rot': (-48, 0, 0)},
             'forearm_R': {'rot': (-42, 0, 0)}}),
        (9, {'spine': {'rot': (-7, 0, 0)},
             'head': {'rot': (-6, 0, 0)},
             'upper_arm_L': {'rot': (10, 0, 0)},
             'upper_arm_R': {'rot': (8, 0, 0)},
             'forearm_L': {'rot': (-20, 0, 0)},
             'forearm_R': {'rot': (-18, 0, 0)}}),
        (16, {'forearm_L': {'rot': (-8, 0, 0)}, 'forearm_R': {'rot': (-8, 0, 0)}})
    ]


def death_frames():
    return [
        (1, {'forearm_L': {'rot': (-8, 0, 0)}, 'forearm_R': {'rot': (-8, 0, 0)}}),
        (8, {'hips': {'rot': (-28, 0, 0), 'loc': (0, -0.02, 0)},
             'spine': {'rot': (-6, 0, 0)},
             'upper_arm_L': {'rot': (40, 0, 0)},
             'upper_arm_R': {'rot': (36, 0, 0)},
             'thigh_L': {'rot': (-20, 0, 0)},
             'thigh_R': {'rot': (16, 0, 0)}}),
        (18, {'hips': {'rot': (-68, 0, 0), 'loc': (0, -0.30, 0)},
              'head': {'rot': (-12, 0, 0)},
              'upper_arm_L': {'rot': (62, 0, 0)},
              'upper_arm_R': {'rot': (58, 0, 0)},
              'thigh_L': {'rot': (-38, 0, 0)},
              'thigh_R': {'rot': (24, 0, 0)},
              'calf_L': {'rot': (30, 0, 0)},
              'calf_R': {'rot': (20, 0, 0)}}),
        (30, {'hips': {'rot': (-84, 0, 0), 'loc': (0, -0.55, 0)},
              'upper_arm_L': {'rot': (70, 0, 0)},
              'upper_arm_R': {'rot': (64, 0, 0)},
              'thigh_L': {'rot': (-42, 0, 0)},
              'thigh_R': {'rot': (30, 0, 0)}})
    ]


def main():
    global BODY
    source, output, target_tris = args()
    BODY = import_and_prepare(source, target_tris)
    assign_weights(BODY)
    lower_arms(BODY)
    arm = build_armature(BODY)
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
