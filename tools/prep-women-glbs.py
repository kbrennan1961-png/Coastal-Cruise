"""Rig and animate the three supplied Sketchfab women for Coastal Cruise.

All three source glTFs are static meshes with no skeleton or animation clips;
two are T-posed and one is in an A-pose. This script:

  1. joins/normalises each mesh to 1.75 m with feet at Z=0 (front -Y, which
     exports as +Z forward in glTF),
  2. decimates to a game-friendly triangle budget and bakes only the base-colour
     texture at a small resolution,
  3. assigns deterministic hand-authored vertex weights,
  4. lowers T-pose arms into a relaxed A-pose,
  5. builds a compact skeleton and Idle/Walk/Run clips, and
  6. exports one GLB per character.

Usage:
  blender --background --factory-startup --python tools/prep-women-glbs.py -- \
    <source.gltf> <out.glb> <preset:parkour_girl|sexy_dress_woman|sexy_woman_in_stockings> \
    [target_tris]
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Quaternion, Vector

FPS = 24
HEIGHT = 1.75

PRESETS = {
    'parkour_girl': {
        'pose': 't',
        'arm_angle': 72.0,
        'hipZ': 0.50, 'kneeZ': 0.27, 'ankleZ': 0.075,
        'shoulderZ': 0.79, 'neckZ': 0.845,
        'shoulderX': 0.10, 'elbowX': 0.285, 'wristX': 0.435, 'handX': 0.50,
        'armY': 0.0, 'armRadius': 0.085,
        'hipX': 0.050, 'kneeX': 0.047, 'ankleX': 0.045, 'footLen': 0.13,
        'forced': {'hair': 'head', 'eyewear': 'head', 'shoes': 'foot', 'glove': 'forearm'},
        'target_tris': 4200, 'tex_px': 256,
    },
    'sexy_woman_in_stockings': {
        'pose': 't',
        'arm_angle': 74.0,
        'hipZ': 0.50, 'kneeZ': 0.27, 'ankleZ': 0.065,
        'shoulderZ': 0.79, 'neckZ': 0.835,
        'shoulderX': 0.080, 'elbowX': 0.235, 'wristX': 0.365, 'handX': 0.405,
        'armY': 0.0, 'armRadius': 0.075,
        'hipX': 0.070, 'kneeX': 0.088, 'ankleX': 0.102, 'footLen': 0.13,
        'forced': {'hair': 'head'},
        'rotate_z': 180.0,
        'target_tris': 5000, 'tex_px': 256,
    },
    'sexy_dress_woman': {
        'pose': 'a',
        'arm_angle': 0.0,
        'hipZ': 0.50, 'kneeZ': 0.27, 'ankleZ': 0.06,
        'shoulderZ': 0.79, 'neckZ': 0.835,
        'shoulderX': 0.105, 'elbowX': 0.168, 'elbowZ': 0.66,
        'wristX': 0.220, 'wristZ': 0.535, 'handX': 0.240, 'handZ': 0.49,
        'armY': 0.0, 'armRadius': 0.070,
        'hipX': 0.060, 'kneeX': 0.052, 'ankleX': 0.045, 'footLen': 0.13,
        'legBlend': 0.040,
        'forced': {},
        'target_tris': 5500, 'tex_px': 256,
    },
}


def args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if len(argv) < 3:
        raise SystemExit('usage: prep-women-glbs.py -- <source.gltf> <out.glb> <preset> [target_tris]')
    source, output, preset = argv[0], argv[1], argv[2]
    target = int(argv[3]) if len(argv) > 3 else PRESETS[preset]['target_tris']
    return os.path.abspath(source), os.path.abspath(output), preset, target


def smoothstep(a, b, x):
    if a == b:
        return 0.0 if x < a else 1.0
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3.0 - 2.0 * t)


def tri_count(obj):
    return sum(max(0, len(p.vertices) - 2) for p in obj.data.polygons)


def import_and_prepare(source, preset, target_tris, tex_px, rotate_z=0.0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    bpy.ops.import_scene.gltf(filepath=source)
    meshes = [o for o in scene.objects if o.type == 'MESH' and len(o.data.polygons) > 0]
    if not meshes:
        raise RuntimeError('source has no mesh: ' + source)
    # Detach from Sketchfab/GLTF empties while preserving each mesh's world
    # transform, then drop every non-mesh node so the exported GLB contains
    # only the character + rig.
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
    for o in list(scene.objects):
        if o.type != 'MESH':
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = max(meshes, key=lambda o: len(o.data.polygons))
    if len(meshes) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = preset
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    try:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception:
        pass

    me = obj.data
    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    for v in me.vertices:
        for i in range(3):
            lo[i] = min(lo[i], v.co[i])
            hi[i] = max(hi[i], v.co[i])
    h = hi.z - lo.z
    if h <= 1e-6:
        raise RuntimeError('zero-height mesh: ' + source)
    scale = HEIGHT / h
    cx = (lo.x + hi.x) * 0.5
    cy = (lo.y + hi.y) * 0.5
    for v in me.vertices:
        v.co.x = (v.co.x - cx) * scale
        v.co.y = (v.co.y - cy) * scale
        v.co.z = (v.co.z - lo.z) * scale
    if rotate_z:
        ang = math.radians(rotate_z)
        ca, sa = math.cos(ang), math.sin(ang)
        for v in me.vertices:
            x, y = v.co.x, v.co.y
            v.co.x = x * ca - y * sa
            v.co.y = x * sa + y * ca
    me.update()

    # Weld coincident vertices so collapse decimation can simplify dense
    # imported meshes (the dress source repeats each vertex per face).
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(me)
    bm.free()
    me.update()

    current = tri_count(obj)
    if target_tris > 0 and current > target_tris:
        mod = obj.modifiers.new('Decimate', 'DECIMATE')
        mod.decimate_type = 'COLLAPSE'
        mod.ratio = max(0.002, min(1.0, target_tris / float(current)))
        mod.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
    for p in obj.data.polygons:
        p.use_smooth = True
    try:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception:
        pass

    simplify_materials(obj, tex_px)
    print('PREPARED', preset, 'verts', len(obj.data.vertices), 'tris', tri_count(obj),
          'materials', [m.name for m in obj.data.materials])
    return obj


def image_node_for_base(mat):
    nt = mat.node_tree
    if not nt:
        return None, None
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not bsdf:
        return None, None
    links = bsdf.inputs['Base Color'].links if 'Base Color' in bsdf.inputs else []
    if not links:
        return bsdf, None
    stack = [links[0].from_node]
    seen = set()
    while stack:
        n = stack.pop()
        if n in seen:
            continue
        seen.add(n)
        if n.type == 'TEX_IMAGE' and n.image:
            return bsdf, n.image
        for inp in n.inputs:
            for l in inp.links:
                stack.append(l.from_node)
    return bsdf, None


def simplify_materials(obj, tex_px):
    """Keep only base colour/texture nodes; drop normal/specular maps."""
    for mat in list(obj.data.materials):
        if not mat or not mat.use_nodes or not mat.node_tree:
            continue
        bsdf, image = image_node_for_base(mat)
        base = tuple(bsdf.inputs['Base Color'].default_value) if bsdf else (0.8, 0.8, 0.8, 1.0)
        nt = mat.node_tree
        nt.nodes.clear()
        out = nt.nodes.new('ShaderNodeOutputMaterial')
        new_bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
        new_bsdf.inputs['Roughness'].default_value = 0.85
        new_bsdf.inputs['Metallic'].default_value = 0.0
        if 'Specular IOR Level' in new_bsdf.inputs:
            new_bsdf.inputs['Specular IOR Level'].default_value = 0.25
        nt.links.new(new_bsdf.outputs['BSDF'], out.inputs['Surface'])
        if image is not None:
            img = image.copy()
            w, h = img.size
            largest = max(w, h)
            if largest > tex_px and largest > 0:
                scale = tex_px / float(largest)
                img.scale(max(1, int(round(w * scale))), max(1, int(round(h * scale))))
            try:
                img.pack()
            except Exception:
                pass
            tex = nt.nodes.new('ShaderNodeTexImage')
            tex.image = img
            tex.interpolation = 'Linear'
            nt.links.new(tex.outputs['Color'], new_bsdf.inputs['Base Color'])
        else:
            new_bsdf.inputs['Base Color'].default_value = base
        mat.use_backface_culling = False
        try:
            mat.surface_render_method = 'DITHERED'
        except Exception:
            pass


def material_names_by_vertex(obj):
    me = obj.data
    mats = list(me.materials)
    counts = [dict() for _ in me.vertices]
    for p in me.polygons:
        if p.material_index >= len(mats) or not mats[p.material_index]:
            continue
        name = mats[p.material_index].name.split('.')[0].strip().lower()
        for vi in p.vertices:
            d = counts[vi]
            d[name] = d.get(name, 0) + 1
    out = []
    for d in counts:
        out.append(max(d, key=d.get) if d else '')
    return out


def point_seg_dist(px, pz, ax, az, bx, bz):
    vx, vz = bx - ax, bz - az
    l2 = vx * vx + vz * vz
    if l2 <= 1e-12:
        return math.hypot(px - ax, pz - az), 0.0
    t = max(0.0, min(1.0, ((px - ax) * vx + (pz - az) * vz) / l2))
    qx, qz = ax + vx * t, az + vz * t
    return math.hypot(px - qx, pz - qz), t * math.sqrt(l2)


def arm_points_rest(cfg, side):
    """Arm chain points in the current (pre-lowering) mesh coordinates."""
    H = HEIGHT
    sx = -1.0 if side == 'L' else 1.0
    y = cfg['armY'] * H
    shoulder = Vector((sx * cfg['shoulderX'] * H, y, cfg['shoulderZ'] * H))
    if cfg['pose'] == 't':
        elbow = Vector((sx * cfg['elbowX'] * H, y, cfg['shoulderZ'] * H))
        wrist = Vector((sx * cfg['wristX'] * H, y, cfg['shoulderZ'] * H))
        hand = Vector((sx * cfg['handX'] * H, y, cfg['shoulderZ'] * H))
    else:
        elbow = Vector((sx * cfg['elbowX'] * H, y, cfg['elbowZ'] * H))
        wrist = Vector((sx * cfg['wristX'] * H, y, cfg['wristZ'] * H))
        hand = Vector((sx * cfg['handX'] * H, y, cfg['handZ'] * H))
    return shoulder, elbow, wrist, hand


def lower_arm_point(cfg, side, point):
    if cfg['pose'] != 't':
        return point
    H = HEIGHT
    sx = -1.0 if side == 'L' else 1.0
    pivot = Vector((sx * cfg['shoulderX'] * H, cfg['armY'] * H, cfg['shoulderZ'] * H))
    q = Quaternion((0.0, 1.0, 0.0), math.radians(sx * cfg['arm_angle']))
    return pivot + q @ (point - pivot)


def assign_weights(obj, cfg):
    me = obj.data
    H = HEIGHT
    names = [
        'hips', 'spine', 'head',
        'upper_arm_L', 'forearm_L', 'upper_arm_R', 'forearm_R',
        'thigh_L', 'calf_L', 'foot_L', 'thigh_R', 'calf_R', 'foot_R',
    ]
    groups = {n: obj.vertex_groups.new(name=n) for n in names}
    mat_names = material_names_by_vertex(obj)
    forced_map = cfg.get('forced', {})
    weights = []
    arm_cache = {}
    for side in ('L', 'R'):
        sh, el, wr, hd = arm_points_rest(cfg, side)
        ax_coords = [abs(sh.x), abs(el.x), abs(wr.x), abs(hd.x)]
        az_coords = [sh.z, el.z, wr.z, hd.z]
        arm_cache[side] = (ax_coords, az_coords, abs(el.x - sh.x))

    def add(d, name, w):
        if w > 1e-6:
            d[name] = d.get(name, 0.0) + w

    for i, v in enumerate(me.vertices):
        x, y, z = v.co.x, v.co.y, v.co.z
        ax = abs(x)
        side = 'L' if x < 0 else 'R'
        mat = mat_names[i]
        forced = forced_map.get(mat)

        if forced == 'head':
            weights.append({'head': 1.0})
            continue
        if forced == 'forearm':
            d = {}
            if abs(x) < 0.015:
                add(d, 'forearm_L', 0.5)
                add(d, 'forearm_R', 0.5)
            else:
                add(d, 'forearm_' + side, 1.0)
            weights.append(d)
            continue
        if forced == 'foot':
            d = {}
            if abs(x) < 0.015:
                add(d, 'foot_L', 0.5)
                add(d, 'foot_R', 0.5)
            else:
                add(d, 'foot_' + side, 1.0)
            weights.append(d)
            continue

        d = {}
        # ---- arms ----
        if cfg['pose'] == 't':
            arm_w = 0.0
            ax_coords, az_coords, _elbow_len = arm_cache[side]
            arm_z = az_coords[0]
            r = cfg['armRadius'] * H
            if abs(z - arm_z) < r * 1.45:
                dmin = 1e9
                for k in range(3):
                    dist, _t = point_seg_dist(ax, z,
                                              ax_coords[k], az_coords[k],
                                              ax_coords[k + 1], az_coords[k + 1])
                    dmin = min(dmin, dist)
                outside = smoothstep(cfg['shoulderX'] * 0.82 * H,
                                     cfg['shoulderX'] * 1.04 * H, ax)
                close = 1.0 - smoothstep(r * 0.72, r * 1.15, dmin)
                arm_w = outside * close
            if z > (cfg['neckZ'] - 0.02) * H and ax < cfg['shoulderX'] * 1.45 * H:
                arm_w *= 1.0 - smoothstep((cfg['neckZ'] - 0.02) * H,
                                          (cfg['neckZ'] + 0.025) * H, z)
        else:
            arm_w = 0.0
            if (cfg.get('armMinZ', 0.44) * H < z <
                    cfg.get('armMaxZ', 0.87) * H):
                # Approximate torso half-width at this height; anything clearly
                # outside it and close to the shoulder-elbow-wrist line is arm.
                pts = [(0.45, 0.100), (0.52, 0.110), (0.60, 0.128),
                       (0.70, 0.128), (0.80, 0.112), (0.84, 0.090)]
                zr = z / H
                torso_w = pts[0][1]
                for k in range(len(pts) - 1):
                    if pts[k][0] <= zr <= pts[k + 1][0]:
                        t = (zr - pts[k][0]) / (pts[k + 1][0] - pts[k][0])
                        torso_w = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * t
                        break
                if zr > pts[-1][0]:
                    torso_w = pts[-1][1]
                torso_w *= H
                ax_coords, az_coords, _ = arm_cache[side]
                dmin = 1e9
                for k in range(3):
                    dist, _ = point_seg_dist(ax, z, ax_coords[k], az_coords[k],
                                             ax_coords[k + 1], az_coords[k + 1])
                    dmin = min(dmin, dist)
                r = cfg['armRadius'] * H
                outside = smoothstep(torso_w * 0.94, torso_w * 1.10, ax)
                close = 1.0 - smoothstep(r * 0.72, r * 1.15, dmin)
                arm_w = outside * close
            # Keep the head/hair region out of the arms.
            if z > (cfg['neckZ'] - 0.015) * H and ax < cfg['shoulderX'] * 1.45 * H:
                arm_w *= 1.0 - smoothstep((cfg['neckZ'] - 0.015) * H,
                                          (cfg['neckZ'] + 0.025) * H, z)

        if arm_w > 1e-5:
            ax_coords, az_coords, elbow_len = arm_cache[side]
            best_s = 0.0
            best_d = 1e9
            cum = 0.0
            # Use the actual rest chain lengths for the along-arm parameter.
            for k in range(3):
                ax0, az0 = ax_coords[k], az_coords[k]
                ax1, az1 = ax_coords[k + 1], az_coords[k + 1]
                seg_len = math.hypot(ax1 - ax0, az1 - az0)
                dist, t = point_seg_dist(ax, z, ax0, az0, ax1, az1)
                if dist < best_d:
                    best_d = dist
                    best_s = cum + t * seg_len
                cum += seg_len
            elbow_s = math.hypot(ax_coords[1] - ax_coords[0],
                                 az_coords[1] - az_coords[0])
            fore = smoothstep(elbow_s - 0.040 * H, elbow_s + 0.040 * H, best_s)
            add(d, 'upper_arm_' + side, arm_w * (1.0 - fore))
            add(d, 'forearm_' + side, arm_w * fore)

        rem = 1.0 - arm_w
        if rem > 1e-5:
            # ---- head / neck ----
            head_w = 0.0
            if z > (cfg['neckZ'] - 0.055) * H:
                near_head = 1.0 - smoothstep(cfg['shoulderX'] * 1.25 * H,
                                             cfg['shoulderX'] * 1.55 * H, ax)
                head_w = smoothstep((cfg['neckZ'] - 0.050) * H,
                                    (cfg['neckZ'] + 0.018) * H, z) * near_head
            body = rem * (1.0 - head_w)
            add(d, 'head', rem * head_w)
            if body > 1e-5:
                if z >= cfg['hipZ'] * H:
                    sp = smoothstep(cfg['hipZ'] * H - 0.02 * H,
                                    cfg['hipZ'] * H + 0.10 * H, z)
                    add(d, 'hips', body * (1.0 - sp))
                    add(d, 'spine', body * sp)
                else:
                    hip_blend = smoothstep(cfg['hipZ'] * H - 0.13 * H,
                                           cfg['hipZ'] * H + 0.01 * H, z) * 0.72
                    add(d, 'hips', body * hip_blend)
                    leg_total = body * (1.0 - hip_blend)
                    foot_w = 1.0 - smoothstep(cfg['ankleZ'] * H - 0.015 * H,
                                              cfg['ankleZ'] * H + 0.032 * H, z)
                    thigh_w = smoothstep(cfg['kneeZ'] * H - 0.045 * H,
                                         cfg['kneeZ'] * H + 0.045 * H, z)
                    calf_w = max(0.0, 1.0 - foot_w - thigh_w)
                    # Soft left/right blend at the centre line. The dress model
                    # stands with crossed legs/feet straddling X=0, so a hard
                    # split would tear individual shoes between two leg bones.
                    blend = cfg.get('legBlend', 0.022) * H
                    side_r = smoothstep(-blend, blend, x)
                    side_l = 1.0 - side_r
                    for s2, sw in (('L', side_l), ('R', side_r)):
                        if sw <= 1e-5:
                            continue
                        add(d, 'foot_' + s2, leg_total * foot_w * sw)
                        add(d, 'calf_' + s2, leg_total * calf_w * sw)
                        add(d, 'thigh_' + s2, leg_total * thigh_w * sw)
        weights.append(d)

    counts = {}
    for i, d in enumerate(weights):
        total = sum(d.values()) or 1.0
        for name, val in d.items():
            groups[name].add([i], val / total, 'REPLACE')
            counts[name] = counts.get(name, 0) + 1
    print('WEIGHTS', {k: counts[k] for k in sorted(counts)})
    return weights


def lower_arms_to_apose(obj, cfg):
    if cfg['pose'] != 't':
        return
    H = HEIGHT
    arm_ids = {g.index for g in obj.vertex_groups
               if g.name in ('upper_arm_L', 'forearm_L', 'upper_arm_R', 'forearm_R')}
    me = obj.data
    for v in me.vertices:
        arm_w = sum(ge.weight for ge in v.groups if ge.group in arm_ids)
        if arm_w <= 1e-5:
            continue
        side = 'L' if v.co.x < 0 else 'R'
        sx = -1.0 if side == 'L' else 1.0
        pivot = Vector((sx * cfg['shoulderX'] * H, cfg['armY'] * H, cfg['shoulderZ'] * H))
        q = Quaternion((0.0, 1.0, 0.0), math.radians(sx * cfg['arm_angle'] * arm_w))
        v.co = pivot + q @ (v.co - pivot)
    me.update()
    try:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception:
        pass


def build_armature(obj, cfg):
    scene = bpy.context.scene
    H = HEIGHT
    arm_data = bpy.data.armatures.new('WomanArmature')
    arm_obj = bpy.data.objects.new('WomanArmature', arm_data)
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
        b.align_roll(Vector(roll))
        return b

    hip_z = cfg['hipZ'] * H
    neck_z = cfg['neckZ'] * H
    bone('hips', (0, 0, hip_z - 0.10), (0, 0, hip_z - 0.01), None, (0, -1, 0))
    bone('spine', (0, 0, hip_z - 0.01), (0, 0, neck_z - 0.05), 'hips', (0, -1, 0))
    bone('head', (0, 0, neck_z - 0.05), (0, 0, HEIGHT), 'spine', (0, -1, 0))
    for side, sx in (('L', -1.0), ('R', 1.0)):
        sh, el, wr, _hd = arm_points_rest(cfg, side)
        sh = lower_arm_point(cfg, side, sh)
        el = lower_arm_point(cfg, side, el)
        wr = lower_arm_point(cfg, side, wr)
        bone('upper_arm_' + side, sh, el, 'spine', (0, 1, 0))
        bone('forearm_' + side, el, wr, 'upper_arm_' + side, (0, 1, 0))
        hip = (sx * cfg['hipX'] * H, 0, hip_z)
        knee = (sx * cfg['kneeX'] * H, 0, cfg['kneeZ'] * H)
        ankle = (sx * cfg['ankleX'] * H, 0, cfg['ankleZ'] * H)
        toe = (sx * cfg['ankleX'] * H, -cfg['footLen'] * H, 0.035)
        bone('thigh_' + side, hip, knee, 'hips', (0, 1, 0))
        bone('calf_' + side, knee, ankle, 'thigh_' + side, (0, 1, 0))
        bone('foot_' + side, ankle, toe, 'calf_' + side, (0, 1, 0))
    bpy.ops.object.mode_set(mode='OBJECT')
    obj.parent = arm_obj
    mod = obj.modifiers.new('Armature', 'ARMATURE')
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


def lowest_vertex_z(obj):
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    evaluated = obj.evaluated_get(depsgraph)
    mesh = evaluated.to_mesh()
    low = 1e9
    for vert in mesh.vertices:
        z = (evaluated.matrix_world @ vert.co).z
        if z < low:
            low = z
    evaluated.to_mesh_clear()
    return low


def make_action(arm, body, name, frames, ground=False):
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
                hips.location.y -= lowest_vertex_z(body)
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
    def pose(phase):
        s = math.sin(phase)
        c = math.cos(phase)
        return {
            'hips': {'rot': (0, 1.4 * s, 0.8 * s)},
            'spine': {'rot': (0.7 + 0.5 * c, -1.0 * s, 0)},
            'head': {'rot': (-0.5, 2.6 * s, 0.6 * s)},
            'upper_arm_L': {'rot': (-2.0 + 1.5 * s, 0, 0)},
            'upper_arm_R': {'rot': (-2.0 - 1.5 * s, 0, 0)},
            'forearm_L': {'rot': (-5.0 - 1.2 * s, 0, 0)},
            'forearm_R': {'rot': (-5.0 + 1.2 * s, 0, 0)},
            'thigh_L': {'rot': (0.6 * s, 0, 0.5)},
            'thigh_R': {'rot': (-0.6 * s, 0, -0.5)},
        }
    return cycle(49, pose, 4)


def walk_frames(run=False):
    if run:
        count = 17
        swing = 42.0
        arm_swing = 36.0
        lean = 8.0
        base_knee = 8.0
        knee_amp = 74.0
        arm_base = 25.0
        arm_pump = 26.0
        twist = 3.5
    else:
        count = 25
        swing = 27.0
        arm_swing = 18.0
        lean = 2.0
        base_knee = 4.0
        knee_amp = 38.0
        arm_base = 9.0
        arm_pump = 11.0
        twist = 2.0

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
            'hips': {'rot': (0, twist * s, 1.8 * s)},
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
            'forearm_R': {'rot': (-(arm_base + max(0.0, s) * arm_pump), 0, 0)},
        }

    return cycle(count, pose, 1)


def main():
    source, output, preset, target_tris = args()
    cfg = PRESETS[preset]
    body = import_and_prepare(source, preset, target_tris, cfg['tex_px'],
                              cfg.get('rotate_z', 0.0))
    assign_weights(body, cfg)
    lower_arms_to_apose(body, cfg)
    arm = build_armature(body, cfg)
    reset_pose(arm)
    make_action(arm, body, 'Idle', idle_frames())
    make_action(arm, body, 'Walk', walk_frames(False), ground=True)
    make_action(arm, body, 'Run', walk_frames(True), ground=True)
    arm.animation_data.action = None
    bpy.context.scene.frame_set(1)

    os.makedirs(os.path.dirname(output), exist_ok=True)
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
        use_selection=False,
    )
    print('WROTE', output, 'clips:', [a.name for a in bpy.data.actions])


if __name__ == '__main__':
    main()
