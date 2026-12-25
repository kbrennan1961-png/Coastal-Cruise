#!/usr/bin/env python3
"""Inventory the supplied weapon glTF and export centered per-weapon GLBs.

Run with Blender 4.5+ (tested with 5.3):
  blender --background --factory-startup --python tools/prepare-weapon-assets.py -- \
    tools/weapon-pack-spec.json

The source pack presents all weapons in one scene. This script ignores the
presentation-root translations, keeps the source metre scale, centers every
weapon on its bounding-box center, and exports glTF Y-up models whose barrel
axis is +X. Source geometry/materials are not decimated or retextured.
"""
import json
import math
import struct
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector


ROOT = Path(__file__).resolve().parent.parent


def log(message):
    print(f"[weapon-prep] {message}", flush=True)


def png_size(path):
    with path.open("rb") as handle:
        header = handle.read(24)
    if len(header) == 24 and header[:8] == b"\x89PNG\r\n\x1a\n" and header[12:16] == b"IHDR":
        return list(struct.unpack(">II", header[16:24]))
    return None


def material_info(document, primitive):
    index = primitive.get("material")
    if index is None:
        return None
    material = document["materials"][index]
    pbr = material.get("pbrMetallicRoughness", {})
    result = {
        "index": index,
        "name": material.get("name"),
        "doubleSided": bool(material.get("doubleSided", False)),
        "baseColorFactor": pbr.get("baseColorFactor", [1, 1, 1, 1]),
        "metallicFactor": pbr.get("metallicFactor", 1),
        "roughnessFactor": pbr.get("roughnessFactor", 1),
    }
    texture_ref = pbr.get("baseColorTexture")
    if texture_ref is not None:
        texture = document["textures"][texture_ref["index"]]
        source_index = texture["source"]
        image = document["images"][source_index]
        result["baseColorTexture"] = {
            "textureIndex": texture_ref["index"],
            "imageIndex": source_index,
            "uri": image.get("uri"),
        }
    return result


def build_inventory(document, source_path, spec):
    parents = {}
    for index, node in enumerate(document.get("nodes", [])):
        for child in node.get("children", []):
            parents[child] = index

    models = []
    for node_index, node in enumerate(document.get("nodes", [])):
        if "mesh" not in node:
            continue
        mesh = document["meshes"][node["mesh"]]
        parent_index = parents.get(node_index)
        parent = document["nodes"][parent_index] if parent_index is not None else {}
        primitives = []
        for primitive in mesh.get("primitives", []):
            position = document["accessors"][primitive["attributes"]["POSITION"]]
            indices = document["accessors"][primitive["indices"]] if "indices" in primitive else None
            size = [round(high - low, 6) for low, high in zip(position["min"], position["max"])]
            material = material_info(document, primitive)
            if material and material.get("baseColorTexture", {}).get("uri"):
                image_path = source_path.parent / material["baseColorTexture"]["uri"]
                material["baseColorTexture"]["pixels"] = png_size(image_path)
                material["baseColorTexture"]["bytes"] = image_path.stat().st_size
            primitives.append({
                "mode": primitive.get("mode", 4),
                "vertices": position["count"],
                "triangles": indices["count"] // 3 if indices else position["count"] // 3,
                "positionMin": position["min"],
                "positionMax": position["max"],
                "dimensionsSourceUnits": size,
                "dimensionsMeters": [round(value * 0.01, 6) for value in size],
                "material": material,
            })
        models.append({
            "nodeIndex": node_index,
            "nodeName": node.get("name"),
            "parentNodeIndex": parent_index,
            "parentNodeName": parent.get("name"),
            "meshIndex": node["mesh"],
            "meshName": mesh.get("name"),
            "primitives": primitives,
        })

    files = []
    for path in sorted(source_path.parent.rglob("*")):
        if path.is_file():
            files.append({
                "path": str(path.relative_to(ROOT)),
                "bytes": path.stat().st_size,
            })
    return {
        "title": spec["source"]["title"],
        "source": spec["source"],
        "format": {
            "container": "glTF 2.0 (.gltf + .bin + external PNG textures)",
            "generator": document.get("asset", {}).get("generator"),
            "version": document.get("asset", {}).get("version"),
            "sourceMeshUnits": "centimetre-like units; presentation ancestry applies 0.01 scale",
            "sourceMeshAxes": "+X length, +Y up, +Z thickness",
        },
        "counts": {
            "models": len(models),
            "meshes": len(document.get("meshes", [])),
            "materials": len(document.get("materials", [])),
            "textures": len(document.get("textures", [])),
            "animations": len(document.get("animations", [])),
            "skins": len(document.get("skins", [])),
        },
        "animationClips": [clip.get("name", f"clip_{i}") for i, clip in enumerate(document.get("animations", []))],
        "models": models,
        "retainedSourceFiles": files,
    }


def normalized_copy(source, forward_sign):
    """Copy one mesh into metre-scaled world coordinates, without pack layout."""
    points = [source.matrix_world @ vertex.co for vertex in source.data.vertices]
    if not points:
        raise RuntimeError(f"{source.name} has no vertices")
    minimum = [min(point[i] for point in points) for i in range(3)]
    maximum = [max(point[i] for point in points) for i in range(3)]
    center = Vector([(low + high) * 0.5 for low, high in zip(minimum, maximum)])

    mesh = source.data.copy()
    mesh.name = f"{source.name}_centered"
    if forward_sign < 0:
        transformed = [Vector((-(p.x - center.x), -(p.y - center.y), p.z - center.z)) for p in points]
    else:
        transformed = [p - center for p in points]
    for vertex, point in zip(mesh.vertices, transformed):
        vertex.co = point
    mesh.update()

    obj = bpy.data.objects.new(source.name, mesh)
    obj.matrix_world = Matrix.Identity(4)
    dimensions = [maximum[0] - minimum[0], maximum[2] - minimum[2], maximum[1] - minimum[1]]
    return obj, dimensions


def export_weapons(source_path, output_dir, spec):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source_path))
    bpy.context.view_layer.update()
    original_scene = bpy.context.scene
    # The importer selects every source object. Selection is global to the
    # exporter, not limited to the active scene, so explicitly clear it.
    for obj in original_scene.objects:
        obj.select_set(False)
    mesh_objects = {obj.name: obj for obj in original_scene.objects if obj.type == "MESH"}
    report = []

    for weapon in spec["weapons"]:
        source_name = weapon["sourceMeshNode"]
        source = mesh_objects.get(source_name)
        if source is None:
            raise RuntimeError(f"Missing source mesh {source_name}; available: {sorted(mesh_objects)}")
        obj, dimensions = normalized_copy(source, weapon.get("forwardSign", 1))
        scene = bpy.data.scenes.new(f"Export_{weapon['key']}")
        scene.collection.objects.link(obj)
        bpy.context.window.scene = scene
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)

        destination = ROOT / weapon["modelPath"]
        destination.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.export_scene.gltf(
            filepath=str(destination),
            export_format="GLB",
            use_selection=True,
            use_active_scene=True,
            export_yup=True,
            export_apply=True,
            export_animations=False,
            export_cameras=False,
            export_lights=False,
            export_extras=False,
        )
        muzzle = [
            round(dimensions[0] * 0.5, 5),
            round(dimensions[1] * weapon.get("muzzleYRatio", 0.25), 5),
            0,
        ]
        report.append({
            "key": weapon["key"],
            "modelPath": weapon["modelPath"],
            "sourceNode": weapon["sourceNode"],
            "sourceMeshNode": source_name,
            "dimensionsMeters": [round(value, 5) for value in dimensions],
            "muzzleOffsetApprox": muzzle,
            "bytes": destination.stat().st_size,
        })
        log(f"{weapon['key']}: {dimensions[0]:.3f} x {dimensions[1]:.3f} x {dimensions[2]:.3f} m -> {destination.relative_to(ROOT)}")

        bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.scenes.remove(scene)
        bpy.context.window.scene = original_scene

    (output_dir / "prepared-models.json").write_text(json.dumps(report, indent=2) + "\n")


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    spec_path = Path(argv[0]).resolve() if argv else ROOT / "tools/weapon-pack-spec.json"
    spec = json.loads(spec_path.read_text())
    source_path = ROOT / spec["source"]["gltf"]
    output_dir = ROOT / "assets/models/weapons"
    output_dir.mkdir(parents=True, exist_ok=True)
    if not source_path.is_file():
        raise FileNotFoundError(source_path)
    if not (ROOT / spec["source"]["licenseFile"]).is_file():
        raise FileNotFoundError("The source licence must be retained before preparing assets")

    document = json.loads(source_path.read_text())
    inventory = build_inventory(document, source_path, spec)
    (output_dir / "source-inventory.json").write_text(json.dumps(inventory, indent=2) + "\n")
    log(f"inventoried {inventory['counts']['models']} models, {inventory['counts']['materials']} materials, "
        f"{inventory['counts']['animations']} animation clips")
    export_weapons(source_path, output_dir, spec)
    log("done")


if __name__ == "__main__":
    main()
