"""Open art/Drift-Island.blend with Blender in background mode before running this file."""

from pathlib import Path
import sys

import bpy
from mathutils import Vector


def verify(scene):
    objects = scene.objects
    assert scene.name == "Drift Island" and scene.camera.name == "Birdseye"
    assert (scene.frame_start, scene.frame_end, scene.render.fps) == (1, 1440, 24)
    assert len(scene.timeline_markers) == 4
    assert all(image.source != "FILE" or image.packed_file for image in bpy.data.images)
    assert len([item for item in objects if item.type == "CAMERA"]) == 9
    assert len([item for item in objects if "station" in item]) == 9
    assert len(objects["Van Saltwind"].children) == 7
    scene.frame_set(1)
    deps = bpy.context.evaluated_depsgraph_get()
    for camera in (o for o in objects if o.type == "CAMERA"):
        direction = camera.matrix_world.to_quaternion() @ Vector((0, 0, -1))
        hit, pos, _, _, obj, _ = scene.ray_cast(deps, camera.location, direction)
        assert hit and (pos - camera.location).length > 1.0, f"{camera.name} blocked by {obj}"
        subject = {
            "Postcard painter": "shio_",
            "Sailor": "kai_",
            "Saltwind": "Saltwind_",
            "Lighthouse": "Stop-about",
            "Books and flowers": "Stop-notes",
        }.get(camera.name)
        if subject:
            assert obj.name.startswith(subject), (camera.name, obj.name)
    for key in ("momo", "bolt", "puddle", "foxy", "miso", "capy", "bunny", "shio", "kai"):
        rig = objects["Resident " + key]
        assert len(rig.children) == 6 and objects[key + "_head"].parent == rig
        assert all(o.data.color_attributes.get("Paint") for o in rig.children)
    blink = objects["shio_head"].data.shape_keys.key_blocks["Blink"]
    scene.frame_set(1)
    assert blink.value < 0.01
    assert objects["Summer sun"].data.energy > 3 and objects["Autumn moon"].data.energy < 0.01
    assert objects["Lantern"].data.energy < 0.01
    leaf = next(o for o in objects if o.get("finish") == "canopy").data.shape_keys.key_blocks[
        "Sea breeze"
    ]
    sun = objects["Summer sun"].location.copy()
    wind = leaf.value
    boat = next(o for o in objects if "afloat" in o)
    dock = boat.location.copy()
    apex = objects["Dolphin0"].location.z
    scene.frame_set(73)
    assert abs(leaf.value - wind) > 0.001 and (boat.location - dock).length > 0.001
    assert abs(objects["Rotor"].rotation_euler.y) > 1
    assert apex > 1
    scene.frame_set(37)
    assert objects["Dolphin0"].location.z < -1
    assert max(blink_at(scene, blink, i) for i in range(28, 86)) > 0.95
    scene.frame_set(361)
    assert (objects["Summer sun"].location - sun).length > 70
    scene.frame_set(721)
    assert objects["Summer sun"].data.energy < 0.001 and objects["Autumn moon"].data.energy > 0.7
    assert objects["Lantern"].data.energy > 10
    scene.frame_set(1441)
    assert (objects["Summer sun"].location - sun).length < 0.01 and abs(leaf.value - wind) < 0.001
    assert (boat.location - dock).length < 0.001
    assert abs(objects["Dolphin0"].location.z - apex) < 0.001
    scene.frame_set(1)
    print(f"Master verified: {len(objects)} objects, 9 cameras, 9 rigs, 24 h at 24 fps.")


def blink_at(scene, blink, i):
    scene.frame_set(i)
    return blink.value


def samples(scene):
    out = Path(__file__).resolve().parents[4] / "output" / "playwright"
    out.mkdir(parents=True, exist_ok=True)
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.refresh_devices()
    if any(d.type == "OPTIX" for d in prefs.devices):
        prefs.compute_device_type = "OPTIX"
        for d in prefs.devices:
            d.use = d.type == "OPTIX"
        scene.cycles.device = "GPU"
    else:
        scene.cycles.device = "CPU"
    scene.cycles.samples = 20
    scene.render.resolution_x = 900
    scene.render.resolution_y = 620
    for i, (name, frame) in enumerate(
        [
            ("Postcard painter", 1),
            ("Sailor", 1),
            ("Saltwind", 1141),
            ("Lighthouse", 1),
            ("Books and flowers", 302),
            ("Port at blue hour", 435),
            ("North coast", 1),
            ("Dolphin bay", 1),
            ("Birdseye", 721),
        ]
    ):
        scene.frame_set(frame)
        scene.camera = scene.objects[name]
        scene.render.filepath = str(out / f"tide-master{i}.png")
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    verify(bpy.context.scene)
    if "--" in sys.argv and "--render" in sys.argv[sys.argv.index("--") + 1 :]:
        samples(bpy.context.scene)
