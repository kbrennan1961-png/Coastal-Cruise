"""Rig and animate the RE7 Umbrella Soldier for Coastal Cruise platoons.

The supplied Sketchfab glTF (RE7 Umbrella Soldier SFM by Someone, CC BY 4.0)
is a dense 101k-triangle skinned SFM model with 21 skinned meshes, a broken
200-bone ValveBiped rig and six dark baseColor textures. This script:

  * bakes the evaluated A-pose meshes to world space,
  * decimates each part to a low-poly budget while keeping small gear pieces,
  * remaps each material's UVs into the 1536x1024 atlas from
    tools/prep-umbrella-gltf.py and merges everything to one material,
  * assigns clean spatial weights to a 15-bone game skeleton (+ grip_R),
  * lowers the arms into a relaxed carry pose,
  * authors Idle/Walk/Run/Aim/Attack/Hit/Death clips and exports a GLB.

Usage:
  blender --background --factory-startup --python tools/author-umbrella-rig.py -- \
    /tmp/umbrella_prep/scene.gltf /tmp/umbrella_prep/atlas.jpg \
    /tmp/umbrella_animated.glb [target_triangles]
"""
import math
import os
import sys

import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

BODY = None
FPS = 24
TARGET_TRIS = 3600
MIN_TRIS = 64
TARGET_HEIGHT = 1.9
PAD = 4
INNER = 504
ATLAS_W = 1536
ATLAS_H = 1024

TILE_POS = {
    'body': (0, 0),
    'accessories': (1, 0),
    'helmet': (2, 0),
    'equip': (0, 1),
    'pad': (1, 1),
    'filter': (2, 1),
}

# Source-space landmarks in the upright evaluated import coordinates
# (front is -Y, height ~0..73.85). They are normalized with the same transform
# as the mesh before the skeleton is built.
LANDMARKS = {
    'shoulder': (8.3, 1.5, 56.5),
    'elbow': (15.7, 2.4, 48.2),
    'wrist': (20.6, 2.0, 42.7),
    'tip': (25.0, 2.0, 37.8),
    'hip': (3.7, 0.0, 37.0),
    'knee': (4.0, 0.0, 20.7),
    'ankle': (4.15, 0.5, 4.3),
    'toe': (4.15, -4.0, 2.2),
}

BONE_NAMES = [
    'hips', 'spine', 'head',
    'upper_arm_L', 'forearm_L', 'hand_L',
    'upper_arm_R', 'forearm_R', 'hand_R',
    'thigh_L', 'calf_L', 'foot_L',
    'thigh_R', 'calf_R', 'foot_R',
]


def args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    source = argv[0] if len(argv) > 0 else '/tmp/umbrella_prep/scene.gltf'
    atlas = argv[1] if len(argv) > 1 else '/tmp/umbrella_prep/atlas.jpg'
    output = argv[2] if len(argv) > 2 else '/tmp/umbrella_animated.glb'
    tris = int(argv[3]) if len(argv) > 3 else TARGET_TRIS
    return os.path.abspath(source), os.path.abspath(atlas), os.path.abspath(output), tris


def smoothstep(a, b, x):
    if a == b:
        return 0.0 if x < a else 1.0
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3.0 - 2.0 * t)


def tile_for_material(name):
    low = (name or '').lower()
    if 'gasmask_filter' in low:
        return 'filter'
    if 'gasmask' in low or 'helmet' in low:
        return 'helmet'
    if 'equip' in low:
        return 'equip'
    if 'pad_bm' in low:
        return 'pad'
    if 'accessor' in low:
        return 'accessories'
    return 'body'


def tri_count(me):
    return sum(len(p.vertices) - 2 for p in me.polygons)


def bake_source_scene(source):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    bpy.ops.import_scene.gltf(filepath=source)
    deps = bpy.context.evaluated_depsgraph_get()

    originals = [o for o in scene.objects]
    baked = []
    for obj in originals:
        if obj.type != 'MESH':
            continue
        if obj.name == 'Icosphere':
            continue
        if not obj.material_slots or not any(ms.material for ms in obj.material_slots):
            continue
        ev = obj.evaluated_get(deps)
        me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True,
                                             depsgraph=deps)
        if len(me.materials) == 0:
            for m in obj.data.materials:
                me.materials.append(m)
        # Evaluate into world space so the bake ignores the source armature.
        me.transform(ev.matrix_world)
        new_obj = bpy.data.objects.new(obj.name + '_bake', me)
        scene.collection.objects.link(new_obj)
        new_obj['src_name'] = obj.name
        new_obj['src_mat'] = (me.materials[0].name if me.materials and me.materials[0] else '')
        baked.append(new_obj)

    for obj in originals:
        bpy.data.objects.remove(obj, do_unlink=True)
    for arm in list(bpy.data.armatures):
        if arm.users == 0:
            bpy.data.armatures.remove(arm)
    return baked


def global_bounds(objects):
    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    for obj in objects:
        for v in obj.data.vertices:
            p = obj.matrix_world @ v.co
            for i in range(3):
                lo[i] = min(lo[i], p[i])
                hi[i] = max(hi[i], p[i])
    return lo, hi


def decimate_objects(objects, target_tris):
    total = sum(tri_count(o.data) for o in objects)
    ratio = min(1.0, float(target_tris) / max(1, total))
    for obj in objects:
        me = obj.data
        tris = tri_count(me)
        if tris <= MIN_TRIS:
            continue
        target = max(MIN_TRIS, int(round(tris * ratio)))
        if target >= tris:
            continue
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        dec = obj.modifiers.new('Decimate', 'DECIMATE')
        dec.decimate_type = 'COLLAPSE'
        dec.ratio = float(target) / tris
        dec.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=dec.name)
    print('DECIMATE', total, '->', sum(tri_count(o.data) for o in objects))


def remap_uvs(obj):
    me = obj.data
    while len(me.uv_layers) > 1:
        me.uv_layers.remove(list(me.uv_layers)[-1])
    if not me.uv_layers:
        return
    uvl = me.uv_layers[0]
    uvl.active_render = True
    mats = [m.name if m else '' for m in me.materials]
    for poly in me.polygons:
        idx = poly.material_index
        mname = mats[idx] if idx < len(mats) else ''
        tile = tile_for_material(mname)
        col, row = TILE_POS[tile]
        base_u = col * 512.0 / ATLAS_W
        base_v = (1 - row) * 512.0 / ATLAS_H
        for li in poly.loop_indices:
            uv = uvl.data[li].uv
            u = min(1.0, max(0.0, uv.x))
            v = min(1.0, max(0.0, uv.y))
            uv.x = base_u + (PAD + u * INNER) / ATLAS_W
            uv.y = base_v + (PAD + v * INNER) / ATLAS_H


def weight_category(obj):
    mat = (obj['src_mat'] or '').lower()
    tile = tile_for_material(mat)
    if tile == 'helmet' or tile == 'filter':
        return {'allow_arms': False, 'head': 'only'}
    if tile == 'pad':
        return {'allow_arms': False, 'head': 'neck'}
    if tile == 'equip':
        return {'allow_arms': False, 'head': 'none'}
    if obj['src_name'] in ('Object_235', 'Object_236', 'Object_237'):
        return {'allow_arms': True,
                'head': 'body' if obj['src_name'] == 'Object_235' else 'none'}
    return {'allow_arms': False, 'head': 'none'}


def assign_weights(obj):
    me = obj.data
    groups = {n: obj.vertex_groups.new(name=n) for n in BONE_NAMES}
    cat = weight_category(obj)
    allow_arms = cat['allow_arms']
    head_mode = cat['head']
    for v in me.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        ax = abs(x)
        w = {}

        def add(name, val):
            if val > 1e-5:
                w[name] = w.get(name, 0.0) + val

        arm_w = 0.0
        if allow_arms:
            arm_w = smoothstep(0.245, 0.325, ax)
            if arm_w > 0.0:
                side = 'L' if x >= 0 else 'R'
                upper = 1.0 - smoothstep(0.378, 0.456, ax)
                hand = smoothstep(0.502, 0.584, ax)
                fore = max(0.0, 1.0 - upper - hand)
                add('upper_arm_' + side, arm_w * upper)
                add('forearm_' + side, arm_w * fore)
                add('hand_' + side, arm_w * hand)

        body_w = 1.0 - arm_w
        if body_w <= 0.0:
            kept = sorted(w.items(), key=lambda kv: -kv[1])[:4]
            total = sum(val for _, val in kept) or 1.0
            for name, val in kept:
                groups[name].add([v.index], val / total, 'REPLACE')
            continue

        # Legs below the belt/pelvis, fading into hips through the waist.
        leg_frac = 1.0 - smoothstep(0.77, 0.94, z)
        leg_w = body_w * leg_frac
        if leg_w > 0.0:
            foot_frac = 1.0 - smoothstep(0.075, 0.16, z)
            rem = 1.0 - foot_frac
            thigh_frac = smoothstep(0.46, 0.58, z)
            fw = leg_w * foot_frac
            rem_w = leg_w - fw
            tw = rem_w * thigh_frac
            cw = rem_w - tw
            sr = smoothstep(-0.08, 0.08, x)
            sl = 1.0 - sr
            if sl > 0.0:
                add('thigh_L', tw * sl)
                add('calf_L', cw * sl)
                add('foot_L', fw * sl)
            if sr > 0.0:
                add('thigh_R', tw * sr)
                add('calf_R', cw * sr)
                add('foot_R', fw * sr)

        torso_w = body_w - leg_w
        if torso_w > 0.0:
            if head_mode == 'only':
                head_frac = 1.0
            elif head_mode == 'neck':
                head_frac = 0.35
            elif head_mode == 'body':
                head_frac = smoothstep(1.48, 1.60, z)
            else:
                head_frac = 0.0
            head_w = torso_w * head_frac
            rem_t = torso_w - head_w
            spine_frac = smoothstep(0.98, 1.14, z)
            add('head', head_w)
            add('spine', rem_t * spine_frac)
            add('hips', rem_t * (1.0 - spine_frac))

        kept = sorted(w.items(), key=lambda kv: -kv[1])[:4]
        total = sum(val for _, val in kept) or 1.0
        for name, val in kept:
            groups[name].add([v.index], val / total, 'REPLACE')


def make_transform(lo, hi):
    scale = TARGET_HEIGHT / max(1e-6, hi.z - lo.z)
    cx = (lo.x + hi.x) * 0.5
    cy = (lo.y + hi.y) * 0.5
    return scale, cx, cy, lo.z


def normalize_mesh(obj, transform):
    scale, cx, cy, min_z = transform
    mat = (Matrix.Diagonal((scale, scale, scale, 1.0)) @
           Matrix.Translation((-cx, -cy, -min_z)))
    obj.data.transform(mat)
    obj.data.update()


def join_objects(objects):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = 'UmbrellaSoldier'
    obj.data.name = 'UmbrellaSoldierMesh'
    return obj


def atlas_material(atlas_path):
    mat = bpy.data.materials.new('UmbrellaAtlas')
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    if bsdf is None:
        for node in nt.nodes:
            if node.type == 'BSDF_PRINCIPLED':
                bsdf = node
                break
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(atlas_path)
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Metallic'].default_value = 0.0
    bsdf.inputs['Roughness'].default_value = 0.9
    for key in ('Specular IOR Level', 'Specular'):
        if key in bsdf.inputs:
            try:
                bsdf.inputs[key].default_value = 0.2
            except Exception:
                pass
    mat.use_backface_culling = False
    return mat


def apply_single_material(obj, mat):
    me = obj.data
    me.materials.clear()
    me.materials.append(mat)
    for poly in me.polygons:
        poly.material_index = 0
    while len(me.uv_layers) > 1:
        me.uv_layers.remove(list(me.uv_layers)[-1])


def landmark_points(transform):
    scale, cx, cy, min_z = transform

    def P(x, y, z):
        return Vector(((x - cx) * scale, (y - cy) * scale, (z - min_z) * scale))

    pts = {}
    for side, sx in (('L', 1.0), ('R', -1.0)):
        for key in ('shoulder', 'elbow', 'wrist', 'tip'):
            x, y, z = LANDMARKS[key]
            pts[key + '_' + side] = P(sx * x, y, z)
        for key in ('hip', 'knee', 'ankle', 'toe'):
            x, y, z = LANDMARKS[key]
            pts[key + '_' + side] = P(sx * x, y, z)
    return pts


def lower_arms(obj, pts):
    me = obj.data
    gidx = {g.name: g.index for g in obj.vertex_groups}
    lowered = {}
    for side in ('L', 'R'):
        sx = 1.0 if side == 'L' else -1.0
        S = pts['shoulder_' + side]
        E = pts['elbow_' + side]
        W = pts['wrist_' + side]
        T = pts['tip_' + side]
        cur = (E - S).normalized()
        target = Vector((sx * 0.13, 0.04, -1.0)).normalized()
        q = cur.rotation_difference(target)
        lowered['elbow_' + side] = S + q @ (E - S)
        lowered['wrist_' + side] = S + q @ (W - S)
        lowered['tip_' + side] = S + q @ (T - S)
        arm_groups = [gidx.get('upper_arm_' + side),
                      gidx.get('forearm_' + side),
                      gidx.get('hand_' + side)]
        for v in me.vertices:
            arm_w = 0.0
            for ge in v.groups:
                if ge.group in arm_groups:
                    arm_w += ge.weight
            if arm_w <= 1e-5:
                continue
            qs = Quaternion((1.0, 0.0, 0.0, 0.0)).slerp(q, min(1.0, arm_w))
            v.co = S + qs @ (v.co - S)
    me.update()
    return lowered


def build_armature(mesh_obj, pts, lowered):
    scene = bpy.context.scene
    arm_data = bpy.data.armatures.new('UmbrellaArmature')
    arm_obj = bpy.data.objects.new('UmbrellaArmature', arm_data)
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

    y0 = 0.02
    bone('hips', (0, y0, 0.88), (0, y0, 1.04), None, (0, -1, 0))
    bone('spine', (0, y0, 1.04), (0, y0, 1.50), 'hips', (0, -1, 0))
    bone('head', (0, y0, 1.53), (0, y0, 1.84), 'spine', (0, -1, 0))
    for side in ('L', 'R'):
        S = pts['shoulder_' + side]
        E = lowered['elbow_' + side]
        W = lowered['wrist_' + side]
        T = lowered['tip_' + side]
        hip = pts['hip_' + side]
        knee = pts['knee_' + side]
        ankle = pts['ankle_' + side]
        toe = pts['toe_' + side]
        bone('upper_arm_' + side, S, E, 'spine', (0, 1, 0))
        bone('forearm_' + side, E, W, 'upper_arm_' + side, (0, 1, 0))
        bone('hand_' + side, W, T, 'forearm_' + side, (0, 1, 0))
        if side == 'R':
            dirv = (T - W).normalized()
            grip = W + (T - W) * 0.38
            bone('grip_R', grip, grip + dirv * 0.18, 'hand_R', (0, 1, 0))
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
             'upper_arm_L': {'rot': (-2.5, 0, 0)}, 'upper_arm_R': {'rot': (-2.0, 0, 0)},
             'forearm_L': {'rot': (-4.0, 0, 0)}, 'forearm_R': {'rot': (-4.0, 0, 0)}}),
        (13, {'hips': {'rot': (0, 1.0, 0)}, 'spine': {'rot': (1.8, -0.4, 0)},
              'head': {'rot': (-1.4, 3.0, 0)},
              'upper_arm_L': {'rot': (-1.0, 0, 0)}, 'upper_arm_R': {'rot': (-2.8, 0, 0)},
              'forearm_L': {'rot': (-5.0, 0, 0)}, 'forearm_R': {'rot': (-3.0, 0, 0)}}),
        (25, {'spine': {'rot': (0.6, 0, 0)}, 'head': {'rot': (-0.4, 0, 0)},
              'upper_arm_L': {'rot': (-2.5, 0, 0)}, 'upper_arm_R': {'rot': (-2.0, 0, 0)},
              'forearm_L': {'rot': (-4.0, 0, 0)}, 'forearm_R': {'rot': (-4.0, 0, 0)}}),
        (37, {'hips': {'rot': (0, -1.0, 0)}, 'spine': {'rot': (1.4, 0.4, 0)},
              'head': {'rot': (-1.0, -3.0, 0)},
              'upper_arm_L': {'rot': (-2.8, 0, 0)}, 'upper_arm_R': {'rot': (-1.0, 0, 0)},
              'forearm_L': {'rot': (-3.0, 0, 0)}, 'forearm_R': {'rot': (-5.0, 0, 0)}}),
        (49, {'spine': {'rot': (0.6, 0, 0)}, 'head': {'rot': (-0.4, 0, 0)},
              'upper_arm_L': {'rot': (-2.5, 0, 0)}, 'upper_arm_R': {'rot': (-2.0, 0, 0)},
              'forearm_L': {'rot': (-4.0, 0, 0)}, 'forearm_R': {'rot': (-4.0, 0, 0)}})
    ]


def walk_frames(run=False):
    if run:
        count = 15; swing = 48.0; arm_swing = 38.0; lean = 9.0
        base_knee = 8.0; knee_amp = 80.0; arm_base = 24.0; arm_pump = 32.0; twist = 4.0
    else:
        count = 25; swing = 32.0; arm_swing = 24.0; lean = 2.5
        base_knee = 5.0; knee_amp = 46.0; arm_base = 9.0; arm_pump = 15.0; twist = 2.5

    def pose(phase):
        s = math.sin(phase); c = math.cos(phase)
        left = -swing * s; right = swing * s
        knee_l = base_knee + knee_amp * (max(0.0, c) ** 1.4)
        knee_r = base_knee + knee_amp * (max(0.0, -c) ** 1.4)
        foot_l = -(left + knee_l) * 0.55
        foot_r = -(right + knee_r) * 0.55
        return {
            'hips': {'rot': (0, twist * s, 2.0 * s)},
            'spine': {'rot': (lean, -twist * 0.6 * s, 0)},
            'head': {'rot': (-lean * 0.35, 1.2 * s, 0)},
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
        'spine': {'rot': (3.0, 0, 0)}, 'head': {'rot': (-2.0, 0, 0)},
        'upper_arm_R': {'rot': (-78.0, 0, 0)}, 'forearm_R': {'rot': (-8.0, 0, 0)},
        'upper_arm_L': {'rot': (-64.0, 0, -24.0)}, 'forearm_L': {'rot': (-42.0, 0, 0)}
    }
    recoil = {
        'spine': {'rot': (1.5, 0, 0)}, 'head': {'rot': (-1.0, 0, 0)},
        'upper_arm_R': {'rot': (-80.0, 0, 0)}, 'forearm_R': {'rot': (-10.0, 0, 0)},
        'upper_arm_L': {'rot': (-64.0, 0, -24.0)}, 'forearm_L': {'rot': (-42.0, 0, 0)}
    }
    return [(1, ready), (7, recoil), (13, ready), (25, ready)]


def attack_frames():
    return [
        (1, {'forearm_L': {'rot': (-8, 0, 0)}, 'forearm_R': {'rot': (-8, 0, 0)}}),
        (5, {'spine': {'rot': (4, -16, 0)}, 'head': {'rot': (0, 10, 0)},
             'upper_arm_R': {'rot': (-48, 0, 0)}, 'forearm_R': {'rot': (-70, 0, 0)},
             'upper_arm_L': {'rot': (22, 0, 0)}, 'forearm_L': {'rot': (-34, 0, 0)}}),
        (10, {'hips': {'rot': (0, 8, 0)}, 'spine': {'rot': (9, 17, 0)},
              'head': {'rot': (-2, -8, 0)},
              'upper_arm_R': {'rot': (-86, 0, 0)}, 'forearm_R': {'rot': (-8, 0, 0)},
              'upper_arm_L': {'rot': (16, 0, 0)}, 'forearm_L': {'rot': (-42, 0, 0)}}),
        (14, {'spine': {'rot': (7, 12, 0)},
              'upper_arm_R': {'rot': (-74, 0, 0)}, 'forearm_R': {'rot': (-12, 0, 0)},
              'upper_arm_L': {'rot': (12, 0, 0)}, 'forearm_L': {'rot': (-36, 0, 0)}}),
        (20, {'spine': {'rot': (3, 4, 0)},
              'upper_arm_R': {'rot': (-28, 0, 0)}, 'forearm_R': {'rot': (-26, 0, 0)},
              'forearm_L': {'rot': (-12, 0, 0)}}),
        (26, {'forearm_L': {'rot': (-8, 0, 0)}, 'forearm_R': {'rot': (-8, 0, 0)}})
    ]


def hit_frames():
    return [
        (1, {'forearm_L': {'rot': (-8, 0, 0)}, 'forearm_R': {'rot': (-8, 0, 0)}}),
        (4, {'hips': {'rot': (-6, 0, 0)}, 'spine': {'rot': (-16, 0, 0)},
             'head': {'rot': (-14, 0, 0)},
             'upper_arm_L': {'rot': (32, 0, 0)}, 'upper_arm_R': {'rot': (28, 0, 0)},
             'forearm_L': {'rot': (-48, 0, 0)}, 'forearm_R': {'rot': (-42, 0, 0)}}),
        (9, {'spine': {'rot': (-7, 0, 0)}, 'head': {'rot': (-6, 0, 0)},
             'upper_arm_L': {'rot': (10, 0, 0)}, 'upper_arm_R': {'rot': (8, 0, 0)},
             'forearm_L': {'rot': (-20, 0, 0)}, 'forearm_R': {'rot': (-18, 0, 0)}}),
        (16, {'forearm_L': {'rot': (-8, 0, 0)}, 'forearm_R': {'rot': (-8, 0, 0)}})
    ]


def death_frames():
    return [
        (1, {'forearm_L': {'rot': (-8, 0, 0)}, 'forearm_R': {'rot': (-8, 0, 0)}}),
        (8, {'hips': {'rot': (-28, 0, 0), 'loc': (0, -0.02, 0)},
             'spine': {'rot': (-6, 0, 0)},
             'upper_arm_L': {'rot': (40, 0, 0)}, 'upper_arm_R': {'rot': (36, 0, 0)},
             'thigh_L': {'rot': (-20, 0, 0)}, 'thigh_R': {'rot': (16, 0, 0)}}),
        (18, {'hips': {'rot': (-68, 0, 0), 'loc': (0, -0.30, 0)},
              'head': {'rot': (-12, 0, 0)},
              'upper_arm_L': {'rot': (62, 0, 0)}, 'upper_arm_R': {'rot': (58, 0, 0)},
              'thigh_L': {'rot': (-38, 0, 0)}, 'thigh_R': {'rot': (24, 0, 0)},
              'calf_L': {'rot': (30, 0, 0)}, 'calf_R': {'rot': (20, 0, 0)}}),
        (30, {'hips': {'rot': (-84, 0, 0), 'loc': (0, -0.55, 0)},
              'upper_arm_L': {'rot': (70, 0, 0)}, 'upper_arm_R': {'rot': (64, 0, 0)},
              'thigh_L': {'rot': (-42, 0, 0)}, 'thigh_R': {'rot': (30, 0, 0)}})
    ]


def main():
    global BODY
    source, atlas, output, target_tris = args()
    objects = bake_source_scene(source)
    if not objects:
        raise RuntimeError('source has no skinned meshes: ' + source)
    lo, hi = global_bounds(objects)
    transform = make_transform(lo, hi)
    print('BOUNDS', [round(v, 2) for v in lo], [round(v, 2) for v in hi],
          'scale', round(transform[0], 5))

    decimate_objects(objects, target_tris)
    for obj in objects:
        remap_uvs(obj)
        normalize_mesh(obj, transform)
        assign_weights(obj)
    mesh_obj = join_objects(objects)
    # Drop the source rig's unused ValveBiped groups that came along with the
    # evaluated meshes; only the game skeleton's groups belong on this mesh.
    keep = set(BONE_NAMES)
    for g in list(mesh_obj.vertex_groups):
        if g.name not in keep:
            mesh_obj.vertex_groups.remove(g)
    existing = {g.name: g for g in mesh_obj.vertex_groups}
    for name in BONE_NAMES:
        if name not in existing:
            mesh_obj.vertex_groups.new(name=name)

    pts = landmark_points(transform)
    lowered = lower_arms(mesh_obj, pts)
    arm = build_armature(mesh_obj, pts, lowered)
    mat = atlas_material(atlas)
    apply_single_material(mesh_obj, mat)
    for mat_old in list(bpy.data.materials):
        if mat_old != mat and mat_old.users == 0:
            bpy.data.materials.remove(mat_old)
    for img in list(bpy.data.images):
        if img.users == 0:
            bpy.data.images.remove(img)
    try:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception:
        pass
    BODY = mesh_obj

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
    for m in bpy.data.materials:
        m.use_backface_culling = False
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
    print('TRIS', tri_count(BODY.data), 'VERTS', len(BODY.data.vertices),
          'MATS', len(BODY.data.materials), 'GROUPS', len(BODY.vertex_groups))
    print('wrote', output, 'clips:', [a.name for a in bpy.data.actions])


if __name__ == '__main__':
    main()
