"""Rig and animate the Major Sergey Nechaev (P-3) Demake model for Coastal Cruise.

The supplied itch.io/Sketchfab glTF (Major Sergey Nechaev (P-3) Demake by
Jim Wing, CC BY 4.0) is a static T-pose mesh (884 verts). This script lowers
the arms into an A-pose, builds a compact game skeleton with hand-authored
vertex weights, authors Idle/Walk/Run/Attack/Hit/Death clips and exports a
single GLB with the embedded texture.

Usage:
  blender --background --factory-startup --python tools/author-nechaev-rig.py -- \
    assets/downloaded_src/nechaev_source/scene.gltf assets/downloaded_src/nechaev_animated.glb
"""
import math
import os
import sys

import bpy
from mathutils import Euler, Quaternion, Vector

BODY = None
FPS = 24


def args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    source = argv[0] if len(argv) > 0 else 'assets/downloaded_src/nechaev_source/scene.gltf'
    output = argv[1] if len(argv) > 1 else 'assets/downloaded_src/nechaev_animated.glb'
    return os.path.abspath(source), os.path.abspath(output)


def smoothstep(a, b, x):
    if a == b:
        return 0.0 if x < a else 1.0
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3.0 - 2.0 * t)


def import_and_prepare(source):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    bpy.ops.import_scene.gltf(filepath=source)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    if not meshes:
        raise RuntimeError('source has no mesh: ' + source)
    meshes.sort(key=lambda o: len(o.data.vertices), reverse=True)
    mesh_obj = meshes[0]
    # Apply the Sketchfab root transform so mesh vertices are in game-scale
    # Blender coordinates (Z up, front -Y, roughly 1.78 m tall).
    mw = mesh_obj.matrix_world.copy()
    mesh_obj.parent = None
    mesh_obj.matrix_world = mw
    bpy.context.view_layer.objects.active = mesh_obj
    mesh_obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in list(bpy.data.objects):
        if o != mesh_obj:
            bpy.data.objects.remove(o, do_unlink=True)
    # Imported glTF carries custom split normals; after bending the arms we
    # want Blender to recompute clean normals.
    try:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception:
        pass
    return mesh_obj


def connected_components(mesh):
    me = mesh.data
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


def assign_weights(mesh_obj):
    me = mesh_obj.data
    comps = connected_components(mesh_obj)
    comp_of = [-1] * len(me.vertices)
    comp_info = []
    for ci, comp in enumerate(comps):
        pts = [me.vertices[i].co for i in comp]
        mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
        mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
        for i in comp:
            comp_of[i] = ci
        comp_info.append((len(comp), mn, mx))

    names = [
        'hips', 'spine', 'head',
        'upper_arm_L', 'forearm_L', 'upper_arm_R', 'forearm_R',
        'thigh_L', 'calf_L', 'foot_L', 'thigh_R', 'calf_R', 'foot_R'
    ]
    groups = {n: mesh_obj.vertex_groups.new(name=n) for n in names}
    weights = [dict() for _ in me.vertices]

    def add(i, name, w):
        if w <= 1e-5:
            return
        weights[i][name] = weights[i].get(name, 0.0) + w

    # Classify components by their spatial footprint.
    comp_kind = []
    for ci, (count, mn, mx) in enumerate(comp_info):
        ctr = (mn + mx) * 0.5
        if mx.z < 0.16:
            kind = 'boot_L' if ctr.x < 0 else 'boot_R'
        elif mn.z > 1.45 and abs(ctr.x) < 0.14:
            kind = 'head'
        elif abs(ctr.x) > 0.55 and mn.z > 1.2:
            kind = 'glove_L' if ctr.x < 0 else 'glove_R'
        elif mn.x > 0.28 and mn.z > 1.2:
            kind = 'arm_R'
        elif count >= 35 and mn.z < 0.2 and mx.z > 0.7 and mx.z < 1.0:
            kind = 'leg_L' if ctr.x < 0 else 'leg_R'
        else:
            kind = 'body'
        comp_kind.append(kind)

    def arm_split(i, side, x):
        """Blend upper arm and forearm around the elbow at |x| = 0.48."""
        ax = abs(x)
        fore = smoothstep(0.44, 0.54, ax)
        add(i, 'upper_arm_' + side, 1.0 - fore)
        add(i, 'forearm_' + side, fore)

    for i, v in enumerate(me.vertices):
        x, y, z = v.co.x, v.co.y, v.co.z
        kind = comp_kind[comp_of[i]]
        if kind == 'head':
            add(i, 'head', 1.0)
            continue
        if kind.startswith('boot_'):
            add(i, 'foot_' + kind[-1], 1.0)
            continue
        if kind.startswith('glove_'):
            add(i, 'forearm_' + kind[-1], 1.0)
            continue
        if kind == 'arm_R':
            arm_split(i, 'R', x)
            continue
        if kind in ('leg_L', 'leg_R'):
            side = kind[-1]
            # Boots / ankle, calf, thigh with smooth joint blends.
            foot = 1.0 - smoothstep(0.08, 0.16, z)
            thigh = smoothstep(0.44, 0.54, z)
            calf = max(0.0, 1.0 - foot - thigh)
            add(i, 'foot_' + side, foot)
            add(i, 'calf_' + side, calf)
            add(i, 'thigh_' + side, thigh)
            continue
        # Body component (torso + left arm + right shoulder cap).
        arm_w = 0.0
        if z > 1.24:
            arm_w = smoothstep(0.16, 0.29, abs(x)) * smoothstep(1.24, 1.33, z)
        # Left side of the body component carries the full left arm.
        side = 'L' if x < 0 else 'R'
        if arm_w > 0.0:
            ax = abs(x)
            fore = smoothstep(0.44, 0.54, ax)
            add(i, 'upper_arm_' + side, arm_w * (1.0 - fore))
            add(i, 'forearm_' + side, arm_w * fore)
        torso_w = 1.0 - arm_w
        if torso_w > 0.0:
            spine_w = torso_w * smoothstep(0.93, 1.06, z)
            add(i, 'spine', spine_w)
            add(i, 'hips', torso_w - spine_w)

    # Normalize and sort into vertex groups.
    for i, w in enumerate(weights):
        total = sum(w.values()) or 1.0
        for name, val in w.items():
            groups[name].add([i], val / total, 'REPLACE')
    return comp_kind


def lower_arms_to_apose(mesh_obj):
    """Bend both T-pose arms down around their shoulders into an A-pose."""
    ARM_ANGLE = 72.0
    SHOULDER_X = 0.22
    SHOULDER_Y = 0.02
    SHOULDER_Z = 1.44
    me = mesh_obj.data
    arm_names = ['upper_arm_L', 'forearm_L', 'upper_arm_R', 'forearm_R']
    gidx = {g.name: g.index for g in mesh_obj.vertex_groups}
    arm_ids = [gidx[n] for n in arm_names]
    for v in me.vertices:
        arm_w = 0.0
        for ge in v.groups:
            if ge.group in arm_ids:
                arm_w += ge.weight
        if arm_w <= 1e-5:
            continue
        side = -1.0 if v.co.x < 0 else 1.0
        pivot = Vector((side * SHOULDER_X, SHOULDER_Y, SHOULDER_Z))
        q = Quaternion((0.0, 1.0, 0.0), math.radians(side * ARM_ANGLE * arm_w))
        v.co = pivot + q @ (v.co - pivot)
    me.update()
    # Recompute normals from the new geometry.
    try:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception:
        pass


def arm_point(side, x, y, z):
    pivot = Vector((side * 0.22, 0.02, 1.44))
    q = Quaternion((0.0, 1.0, 0.0), math.radians(side * 72.0))
    pt = Vector((side * x, y, z))
    return pivot + q @ (pt - pivot)


def build_armature(mesh_obj):
    scene = bpy.context.scene
    arm_data = bpy.data.armatures.new('NechaevArmature')
    arm_obj = bpy.data.objects.new('NechaevArmature', arm_data)
    scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    arm_obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')

    def bone(name, head, tail, parent=None, roll=(0, 1, 0), connect=False):
        b = arm_data.edit_bones.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        b.roll = 0.0
        if parent:
            b.parent = arm_data.edit_bones[parent]
            b.use_connect = connect
        b.align_roll(Vector(roll))
        return b

    bone('hips', (0, 0.02, 0.92), (0, 0.02, 1.02), None, (0, -1, 0))
    bone('spine', (0, 0.02, 1.02), (0, 0.02, 1.45), 'hips', (0, -1, 0))
    bone('head', (0, 0.02, 1.48), (0, 0.02, 1.78), 'spine', (0, -1, 0))
    for side, sx in (('L', -1.0), ('R', 1.0)):
        shoulder = arm_point(sx, 0.22, 0.02, 1.44)
        elbow = arm_point(sx, 0.49, 0.02, 1.42)
        wrist = arm_point(sx, 0.75, 0.02, 1.39)
        bone('upper_arm_' + side, shoulder, elbow, 'spine', (0, 1, 0))
        bone('forearm_' + side, elbow, wrist, 'upper_arm_' + side, (0, 1, 0))
        bone('thigh_' + side, (sx * 0.12, 0.02, 0.88), (sx * 0.12, 0.02, 0.49), 'hips', (0, 1, 0))
        bone('calf_' + side, (sx * 0.12, 0.02, 0.49), (sx * 0.12, 0.02, 0.10), 'thigh_' + side, (0, 1, 0))
        bone('foot_' + side, (sx * 0.12, 0.02, 0.10), (sx * 0.12, -0.15, 0.02), 'calf_' + side, (0, 1, 0))

    bpy.ops.object.mode_set(mode='OBJECT')

    # Parent mesh to the armature and deform with the vertex groups.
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
        swing = 52.0
        arm_swing = 48.0
        lean = 11.0
        base_knee = 8.0
        knee_amp = 86.0
        arm_base = 28.0
        arm_pump = 34.0
        twist = 4.0
    else:
        count = 25
        swing = 33.0
        arm_swing = 27.0
        lean = 2.5
        base_knee = 5.0
        knee_amp = 48.0
        arm_base = 10.0
        arm_pump = 16.0
        twist = 2.5

    def pose(phase):
        s = math.sin(phase)
        c = math.cos(phase)
        left = -swing * s
        right = swing * s
        knee_l = base_knee + knee_amp * (max(0.0, c) ** 1.4)
        knee_r = base_knee + knee_amp * (max(0.0, -c) ** 1.4)
        # Boots stay close to flat while the legs swing.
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


def patch_glb_material(output):
    """Use alpha-cutout rather than blended sorting for the unlit character."""
    import json
    import struct
    data = open(output, 'rb').read()
    magic, version, total = struct.unpack_from('<III', data, 0)
    if magic != 0x46546c67:
        raise RuntimeError('export did not produce a GLB: ' + output)
    chunks = []
    off = 12
    while off < len(data):
        length, ctype = struct.unpack_from('<II', data, off)
        chunks.append((ctype, data[off + 8:off + 8 + length]))
        off += 8 + length
    out_chunks = []
    for ctype, payload in chunks:
        if ctype == 0x4E4F534A:
            doc = json.loads(payload.decode('utf-8'))
            for mat in doc.get('materials', []):
                if mat.get('alphaMode') == 'BLEND':
                    mat['alphaMode'] = 'MASK'
                    mat['alphaCutoff'] = 0.5
            payload = json.dumps(doc, separators=(',', ':')).encode('utf-8')
            payload += b' ' * ((4 - len(payload) % 4) % 4)
        elif ctype == 0x004E4942:
            payload += b'\x00' * ((4 - len(payload) % 4) % 4)
        out_chunks.append((ctype, payload))
    total = 12 + sum(8 + len(p) for _, p in out_chunks)
    with open(output, 'wb') as f:
        f.write(struct.pack('<III', magic, version, total))
        for ctype, payload in out_chunks:
            f.write(struct.pack('<II', len(payload), ctype))
            f.write(payload)


def main():
    global BODY
    source, output = args()
    BODY = import_and_prepare(source)
    assign_weights(BODY)
    lower_arms_to_apose(BODY)
    arm = build_armature(BODY)
    reset_pose(arm)
    make_action(arm, 'Idle', idle_frames())
    make_action(arm, 'Walk', walk_frames(False), ground=True)
    make_action(arm, 'Run', walk_frames(True), ground=True)
    make_action(arm, 'Attack', attack_frames())
    make_action(arm, 'Hit', hit_frames())
    make_action(arm, 'Death', death_frames())
    arm.animation_data.action = None
    bpy.context.scene.frame_set(1)

    # Keep the original unlit textured look; use alpha cutout rather than
    # blended sorting for the player model.
    for mat in bpy.data.materials:
        try:
            mat.surface_render_method = 'DITHERED'
        except Exception:
            pass
        try:
            mat.blend_method = 'CLIP'
        except Exception:
            pass
        try:
            mat.alpha_threshold = 0.5
        except Exception:
            pass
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
    patch_glb_material(output)
    print('wrote', output, 'clips:', [a.name for a in bpy.data.actions])


if __name__ == '__main__':
    main()
