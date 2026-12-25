#!/usr/bin/env python3
"""Render transparent weapon-wheel icons from the prepared GLBs with Blender.

Usage:
  blender --background --factory-startup --python tools/render-weapon-icons.py -- \
    [assets/models/weapons/manifest.json]

Each 320x160 RGBA icon uses the same orthographic three-quarter side camera.
The actual projected mesh bounds are centered and fitted with a small margin;
there are no floors, backplates, labels, or other opaque scene elements.
"""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parent.parent
WIDTH = 320
HEIGHT = 160
VIEW_DIRECTION = Vector((0.30, -1.0, 0.27)).normalized()


def log(message):
    print(f"[weapon-icons] {message}", flush=True)


def point_at(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


def add_area_light(scene, name, location, energy, size, target):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = energy
    data.shape = "DISK"
    data.size = size
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = location
    point_at(obj, target)
    return obj


def mesh_points(scene):
    points = []
    for obj in scene.objects:
        if obj.type != "MESH":
            continue
        points.extend(obj.matrix_world @ vertex.co for vertex in obj.data.vertices)
    if not points:
        raise RuntimeError("The GLB contains no mesh vertices")
    return points


def fit_orthographic_camera(camera, points):
    rotation = camera.rotation_euler.to_quaternion()
    right = rotation @ Vector((1, 0, 0))
    up = rotation @ Vector((0, 1, 0))
    horizontal = [point.dot(right) for point in points]
    vertical = [point.dot(up) for point in points]
    min_x, max_x = min(horizontal), max(horizontal)
    min_y, max_y = min(vertical), max(vertical)
    projected_width = max_x - min_x
    projected_height = max_y - min_y
    # Blender's ortho_scale is the horizontal span for a landscape frame.
    scale = max(projected_width / 0.90, projected_height * (WIDTH / HEIGHT) / 0.84)
    center = right * ((min_x + max_x) * 0.5) + up * ((min_y + max_y) * 0.5)
    camera.data.ortho_scale = scale
    camera.location += center
    return scale


def configure_scene(scene):
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 40
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.render.resolution_x = WIDTH
    scene.render.resolution_y = HEIGHT
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    scene.render.image_settings.compression = 30
    scene.render.pixel_aspect_x = 1
    scene.render.pixel_aspect_y = 1
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0
    scene.view_settings.gamma = 1
    scene.world = bpy.data.worlds.new("Weapon icon studio")
    scene.world.use_nodes = True
    background = scene.world.node_tree.nodes.get("Background")
    background.inputs["Color"].default_value = (0.80, 0.87, 1.0, 1.0)
    background.inputs["Strength"].default_value = 0.45


def render_icon(entry, destination):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    configure_scene(scene)
    model_path = ROOT / entry["modelPath"]
    bpy.ops.import_scene.gltf(filepath=str(model_path))
    bpy.context.view_layer.update()
    points = mesh_points(scene)
    size = max(entry["dimensionsMeters"])

    camera_data = bpy.data.cameras.new("Weapon wheel orthographic")
    camera_data.type = "ORTHO"
    camera_data.lens = 50
    camera_data.clip_start = 0.001
    camera_data.clip_end = max(10, size * 30)
    camera = bpy.data.objects.new("Weapon wheel orthographic", camera_data)
    scene.collection.objects.link(camera)
    camera.location = VIEW_DIRECTION * (size * 5)
    point_at(camera, (0, 0, 0))
    scene.camera = camera
    fit_orthographic_camera(camera, points)

    target = Vector((0, 0, 0))
    add_area_light(scene, "Large warm key", Vector((-3.5, -4.5, 6.0)) * size,
                   650 * size * size, 4.0 * size, target)
    add_area_light(scene, "Cool front fill", Vector((4.0, -2.0, 2.5)) * size,
                   360 * size * size, 3.0 * size, target)
    add_area_light(scene, "Upper rim", Vector((-1.0, 4.0, 4.5)) * size,
                   700 * size * size, 3.0 * size, target)

    scene.render.filepath = str(destination)
    bpy.ops.render.render(write_still=True)
    log(f"{entry['key']}: {destination.relative_to(ROOT)} ({destination.stat().st_size} bytes)")


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    manifest_path = Path(argv[0]).resolve() if argv else ROOT / "assets/models/weapons/manifest.json"
    manifest = json.loads(manifest_path.read_text())
    for entry in manifest["weapons"]:
        destination = ROOT / entry["iconPath"]
        destination.parent.mkdir(parents=True, exist_ok=True)
        render_icon(entry, destination)
    log(f"rendered {len(manifest['weapons'])} transparent {WIDTH}x{HEIGHT} icons")


if __name__ == "__main__":
    main()
