import bpy, bmesh, sys, math
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
src, dst, mode, target_length, target_tris = argv[0], argv[1], argv[2], float(argv[3]), int(argv[4])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

def apply_world(o):
    mw = o.matrix_world.copy()
    o.data.transform(mw)
    o.parent = None
    o.matrix_world = Matrix.Identity(4)

def remove_loose(o):
    bm = bmesh.new(); bm.from_mesh(o.data)
    loose = [v for v in bm.verts if not v.link_faces]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context='VERTS')
    bm.to_mesh(o.data); bm.free()

def join_objects(objs, name):
    if not objs: return None
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    active = objs[0]
    bpy.context.view_layer.objects.active = active
    if len(objs) > 1:
        bpy.ops.object.join()
    active.name = name
    active.data.name = name + '_mesh'
    return active

def decimate_obj(obj, target_tris):
    me = obj.data
    tris = sum(max(0, len(p.vertices) - 2) for p in me.polygons)
    if target_tris > 0 and tris > target_tris:
        mod = obj.modifiers.new('Decimate', 'DECIMATE')
        mod.decimate_type = 'COLLAPSE'
        mod.ratio = target_tris / tris
        mod.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
    me = obj.data
    print('DECIMATE', obj.name, 'tris', sum(max(0, len(p.vertices) - 2) for p in me.polygons))

def bounds_of(objs):
    mn = Vector((1e18, 1e18, 1e18)); mx = Vector((-1e18, -1e18, -1e18))
    for o in objs:
        for v in o.data.vertices:
            p = o.matrix_world @ v.co
            for i in range(3):
                mn[i] = min(mn[i], p[i]); mx[i] = max(mx[i], p[i])
    return mn, mx

def normalize_objects(objs, special_info=None):
    mn, mx = bounds_of(objs)
    scale = target_length / max(0.001, mx.y - mn.y)
    cx = (mn.x + mx.x) * 0.5; cy = (mn.y + mx.y) * 0.5; z0 = mn.z
    def xf(p):
        return Vector(((p[0] - cx) * scale, (p[1] - cy) * scale, (p[2] - z0) * scale))
    for o in objs:
        for v in o.data.vertices:
            v.co = xf((o.matrix_world @ v.co))
        o.matrix_world = Matrix.Identity(4)
        o.data.update()
    return xf

def export(dst):
    bpy.ops.export_scene.gltf(
        filepath=dst, export_format='GLB', export_yup=True, export_apply=True,
        export_texcoords=True, export_normals=True, export_materials='EXPORT',
        export_animations=False, export_skins=False, export_morph=False,
        export_extras=True,
    )
    print('EXPORTED', dst)

if mode == 'standard':
    kept = [o for o in list(bpy.context.scene.objects) if o.type == 'MESH' and len(o.data.polygons) > 0]
    for o in kept:
        apply_world(o)
        remove_loose(o)
    for o in list(bpy.context.scene.objects):
        if o not in kept:
            bpy.data.objects.remove(o, do_unlink=True)
    obj = join_objects(kept, 'Aircraft_Body')
    decimate_obj(obj, target_tris)
    mn, mx = bounds_of([obj])
    print('SOURCE BOUNDS', [round(v,2) for v in mn], [round(v,2) for v in mx])
    normalize_objects([obj])
    mn, mx = bounds_of([obj])
    print('FINAL BOUNDS', [round(v,2) for v in mn], [round(v,2) for v in mx])
    export(dst)

elif mode == 'ps1':
    allowed = set(['Canopy Rear','Cockpit','Cockpit Seat','Cockpit Shape','F16 Fuselage','Nose Spike','Wing Mounts'])
    kept = []
    for o in list(bpy.context.scene.objects):
        if o.type == 'MESH' and len(o.data.polygons) > 0 and o.parent and o.parent.name in allowed:
            apply_world(o); remove_loose(o); kept.append(o)
    for o in list(bpy.context.scene.objects):
        if o not in kept:
            bpy.data.objects.remove(o, do_unlink=True)
    body = join_objects(kept, 'PS1_F16')
    # normalize body length first, ground body belly at z=0
    mn, mx = bounds_of([body])
    scale = target_length / max(0.001, mx.y - mn.y)
    cx = (mn.x + mx.x) * 0.5; cy = (mn.y + mx.y) * 0.5; z0 = mn.z
    for v in body.data.vertices:
        v.co = Vector(((v.co.x - cx) * scale, (v.co.y - cy) * scale, (v.co.z - z0) * scale))
    body.data.update()
    mn2, mx2 = bounds_of([body])
    print('PS1 BODY BOUNDS', [round(v,2) for v in mn2], [round(v,2) for v in mx2])
    # add simple tricycle landing gear (untextured dark material)
    mat = bpy.data.materials.new('GearDark')
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    if bsdf:
        bsdf.inputs['Base Color'].default_value = (0.06, 0.065, 0.07, 1.0)
        bsdf.inputs['Roughness'].default_value = 0.7
        bsdf.inputs['Metallic'].default_value = 0.2
    parts = []
    def add_cyl(name, radius, depth, loc, rot=(0,0,0)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=radius, depth=depth, location=loc, rotation=rot)
        ob = bpy.context.object; ob.name = name
        ob.data.materials.append(mat)
        parts.append(ob)
        return ob
    # fuselage length ~10.8, width ~6.3, nose y~-5.4, tail y~+5.4
    # wheels sit slightly below belly; final shift puts lowest wheel at z=0
    wrad = 0.42
    for sx in (-1.0, 1.0):
        # main strut
        add_cyl('MainStrut' + ('L' if sx < 0 else 'R'), 0.075, 1.15, (sx * 0.95, 0.72, 0.28), (0, 0, 0))
        # wheel (axis along X)
        add_cyl('MainWheel' + ('L' if sx < 0 else 'R'), wrad, 0.28, (sx * 1.05, 0.72, -0.38), (0, math.pi / 2, 0))
    add_cyl('NoseStrut', 0.065, 0.98, (0, -2.65, 0.17), (0, 0, 0))
    add_cyl('NoseWheel', 0.34, 0.22, (0, -2.65, -0.40), (0, math.pi / 2, 0))
    # apply transforms of gear & join into body
    for p in parts:
        apply_world(p)
    body = join_objects([body] + parts, 'PS1_F16')
    mn3, mx3 = bounds_of([body])
    zshift = mn3.z
    for v in body.data.vertices:
        v.co.z -= zshift
    body.data.update()
    mn4, mx4 = bounds_of([body])
    print('PS1 FINAL BOUNDS', [round(v,2) for v in mn4], [round(v,2) for v in mx4])
    export(dst)

elif mode == 'apache':
    meshes = [o for o in list(bpy.context.scene.objects) if o.type == 'MESH' and len(o.data.polygons) > 0]
    for o in meshes:
        apply_world(o); remove_loose(o)
    for o in list(bpy.context.scene.objects):
        if o not in meshes:
            bpy.data.objects.remove(o, do_unlink=True)
    # find Object_4 material PaletteMaterial001
    src_rotor = None
    for o in meshes:
        if o.data.materials and o.data.materials[0] and o.data.materials[0].name == 'PaletteMaterial001':
            src_rotor = o; break
    if src_rotor is None:
        raise RuntimeError('Apache rotor mesh not found')
    # compute connected components on src_rotor
    bm = bmesh.new(); bm.from_mesh(src_rotor.data); bm.faces.ensure_lookup_table()
    visited = set(); main_faces = set(); tail_faces = set(); body_faces = set()
    for f in bm.faces:
        if f.index in visited: continue
        stack = [f]; visited.add(f.index); faces = []
        while stack:
            cf = stack.pop(); faces.append(cf)
            for e in cf.edges:
                for nf in e.link_faces:
                    if nf.index not in visited:
                        visited.add(nf.index); stack.append(nf)
        pts = [v.co for cf in faces for v in cf.verts]
        mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
        mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
        ctr = (mn + mx) * 0.5
        ids = [cf.index for cf in faces]
        if ctr.x > 0.2 and ctr.y > 5.5 and ctr.z > 2.5:
            tail_faces.update(ids)
        elif ctr.y < 4.0 and ctr.z > 3.02:
            main_faces.update(ids)
        else:
            body_faces.update(ids)
    bm.free()
    print('APACHE SPLIT faces main', len(main_faces), 'tail', len(tail_faces), 'body', len(body_faces))
    def duplicate_filtered(src, name, keep_faces):
        cp = src.copy(); cp.data = src.data.copy(); cp.name = name
        bpy.context.scene.collection.objects.link(cp)
        b = bmesh.new(); b.from_mesh(cp.data); b.faces.ensure_lookup_table()
        dele = [f for f in b.faces if f.index not in keep_faces]
        if dele:
            bmesh.ops.delete(b, geom=dele, context='FACES')
        loose = [v for v in b.verts if not v.link_faces]
        if loose:
            bmesh.ops.delete(b, geom=loose, context='VERTS')
        b.to_mesh(cp.data); b.free()
        cp.matrix_world = Matrix.Identity(4)
        return cp
    rotor_main = duplicate_filtered(src_rotor, 'Apache_RotorMain', main_faces)
    rotor_tail = duplicate_filtered(src_rotor, 'Apache_RotorTail', tail_faces)
    src_rotor.name = 'Apache_BodyPart'
    # pivot points in original blender coords
    main_pivot_src = Vector((0.0, -2.40, 0.0))  # x,y matter; z arbitrary
    # compute tail rotor bbox center from original src mesh tail faces
    bm = bmesh.new(); bm.from_mesh(src_rotor.data); bm.faces.ensure_lookup_table()
    tpts = [v.co for f in bm.faces if f.index in tail_faces for v in f.verts]
    bm.free()
    tmn = Vector((min(p.x for p in tpts), min(p.y for p in tpts), min(p.z for p in tpts)))
    tmx = Vector((max(p.x for p in tpts), max(p.y for p in tpts), max(p.z for p in tpts)))
    tail_pivot_src = (tmn + tmx) * 0.5
    # join body objects (everything except rotor_main, rotor_tail)
    body_objs = [o for o in meshes if o not in (rotor_main, rotor_tail)]
    body = join_objects(body_objs, 'Apache_Body')
    print('APACHE BODY tris before', sum(max(0, len(p.vertices)-2) for p in body.data.polygons))
    decimate_obj(body, target_tris)
    decimate_obj(rotor_main, 3000)
    decimate_obj(rotor_tail, 800)
    mn, mx = bounds_of([body, rotor_main, rotor_tail])
    print('APACHE SOURCE BOUNDS', [round(v,2) for v in mn], [round(v,2) for v in mx])
    # capture normalization closure then remap pivots
    scale = target_length / max(0.001, mx.y - mn.y)
    cx = (mn.x + mx.x) * 0.5; cy = (mn.y + mx.y) * 0.5; z0 = mn.z
    def xf(p):
        return Vector(((p[0] - cx) * scale, (p[1] - cy) * scale, (p[2] - z0) * scale))
    main_pivot = xf(main_pivot_src)
    tail_pivot = xf(tail_pivot_src)
    allobjs = [body, rotor_main, rotor_tail]
    for o in allobjs:
        for v in o.data.vertices:
            v.co = xf(o.matrix_world @ v.co)
        o.matrix_world = Matrix.Identity(4)
        o.data.update()
    # set rotor pivots via origin: subtract pivot from mesh coords, set object.location
    for o, piv in ((rotor_main, main_pivot), (rotor_tail, tail_pivot)):
        for v in o.data.vertices:
            v.co -= piv
        o.data.update()
        o.location = piv
    mn, mx = bounds_of(allobjs)
    print('APACHE FINAL BOUNDS', [round(v,2) for v in mn], [round(v,2) for v in mx], 'pivots', [round(v,3) for v in main_pivot], [round(v,3) for v in tail_pivot])
    export(dst)
