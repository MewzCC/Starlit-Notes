"""Rebuild the editable master, the compressed browser meshes and in-app art."""

import sys
import subprocess
import tempfile
from pathlib import Path

import bpy
from mathutils import Vector
from math import radians, pi, sin, cos

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import geometry as g
import terrain
import town
import people
import rover
import props
import master

FRONT = HERE.parents[2]
PUBLIC = FRONT / "public/assets"
OUT = FRONT.parent / "output/playwright"
ARGS = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
PREVIEW = "--draft" in ARGS
ASSET = OUT if PREVIEW else PUBLIC / "island"
ASSET.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"


def write_glb(path, items):
    bpy.ops.object.select_all(action="DESELECT")
    for item in items:
        item.select_set(True)
    bpy.context.view_layer.objects.active = items[0]
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        export_yup=True,
        use_selection=True,
        export_materials="NONE",
        export_extras=True,
        export_vertex_color="ACTIVE",
        export_texcoords=True,
        export_animations=False,
    )


def export(path, items):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as folder:
        raw = Path(folder) / "source.glb"
        write_glb(raw, items)
        subprocess.run(["node", str(HERE / "pack.mjs"), str(raw), str(path)], check=True)


def setup_camera():
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16
    scene.cycles.max_bounces = 4
    scene.cycles.use_denoising = True
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.refresh_devices()
    if any(d.type == "OPTIX" for d in prefs.devices):
        prefs.compute_device_type = "OPTIX"
        for d in prefs.devices:
            d.use = d.type == "OPTIX"
        scene.cycles.device = "GPU"
    world = bpy.data.worlds.new("Island daylight")
    scene.world = world
    if not world.node_tree:
        world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.72, 0.86, 1.0, 1.0)
    bg.inputs["Strength"].default_value = 0.77

    def lamp(name, kind, power, xyz, tint):
        data = bpy.data.lights.new(name, kind)
        data.energy = power
        data.color = tint
        lamp = bpy.data.objects.new(name, data)
        g.layer("Lighting").objects.link(lamp)
        lamp.location = xyz
        lamp.rotation_euler = (-Vector(xyz)).to_track_quat("-Z", "Y").to_euler()
        return lamp

    sun = lamp("Summer sun", "SUN", 3.6, (41, 27, 56), (1.0, 0.82, 0.61))
    sun.data.angle = radians(6)
    cam = bpy.data.objects.new("Birdseye", bpy.data.cameras.new("Birdseye"))
    g.layer("Lighting").objects.link(cam)
    cam.data.type = "ORTHO"
    cam.data.clip_end = 1300
    scene.camera = cam
    return cam, sun, lamp


def shot(path, cam, coords, center, width, dims):
    cam.location = coords
    cam.rotation_euler = (Vector(center) - Vector(coords)).to_track_quat("-Z", "Y").to_euler()
    cam.data.ortho_scale = width
    scene.render.resolution_x, scene.render.resolution_y = dims
    scene.render.filepath = str(path)


def turntable(target, items):
    # A small single-part copy for the optional inspector. It is never loaded
    # by the primary scene, which uses the articulated version above.
    members = []
    for key, p in items.items():
        members.append(p.emit(key, "Previews"))
        members[-1].hide_render = True
    export(target, members)
    return members


def postcards(cam, sun, lamp):
    folder = OUT / "landmarks" if PREVIEW else PUBLIC / "landmarks"
    folder.mkdir(parents=True, exist_ok=True)
    for item in g.objects:
        item.hide_render = True
    items = turntable(folder / "exhibits.glb", town.SHOWCASE)
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.quality = 94
    scene.cycles.samples = 12 if PREVIEW else 28
    sun.location = (-6, -7, 11)
    sun.rotation_euler = (-sun.location).to_track_quat("-Z", "Y").to_euler()
    sun.data.angle = radians(11)
    sun.data.energy = 3.34
    widths = {
        "home": 5,
        "about": 6,
        "category": 5.7,
        "work": 7.1,
        "guestbook": 6.98,
        "notes": 7.1,
        "archive": 4.1,
        "tag": 4.2,
        "search": 4.25,
    }
    for i, main in enumerate(items):
        key = main.name
        r = widths[key]
        backdrop = g.Part()
        backdrop.loft(
            g.ZERO,
            [
                (-r * 0.179, r * 1.18),
                (-r * 0.136, r * 1.22),
                (-r * 0.105, r * 1.22),
                (-r * 0.084, r * 1.2),
                (-r * 0.073, r * 1.15),
            ],
            ["156e83", "27b8c5", "79ece2", "23d4cc"],
            n=48,
        )
        backdrop.loft(
            g.ZERO,
            [
                (-r * 0.073, r * 1.061),
                (-r * 0.054, r * 1.041),
                (-r * 0.032, r * 1.009),
                (-0.027, r * 0.972),
                (-0.01, r * 0.91),
            ],
            ["f9f3d0", "f2b66d", "f9ce84", "a4cd5a"],
            n=38,
        )
        land = key in ("archive", "category", "guestbook", "search", "home")
        for j in range(23):
            a = j * 2.397
            x = r * 0.93 * cos(a)
            z = r * 0.93 * sin(a)
            s = terrain.rand(0.019, 0.071) * r
            if j % 4 == 1:
                backdrop.ball(
                    (1.17 * x, -0.076 * r, z * 1.17),
                    (r * 0.069, r * 0.007, r * 0.012),
                    g.WHITE,
                    (0, -a + pi * 0.5, 0),
                    n=8,
                    steps=4,
                )
            terrain.blob(
                backdrop,
                x,
                -0.029,
                z,
                s,
                s * 1.25,
                s * 0.897,
                terrain.pick(("9eb7ac", "b4bca5", "a0c545", "56964e", "f6c66e")),
                n=7,
            )
        if key == "archive":
            for j in range(3):
                backdrop.rod((-0.95 * j, 0.03, 2.84), (0.62 - j * 0.95, 0.026, 2.84), 0.163, g.OAK)
        elif key == "home":
            backdrop.cyl((0, 0.014, 0), 3.546, 0.04, "b3c9c9", n=36)
        else:
            for j in range(4):
                backdrop.box(
                    (0, 0.008, r * (0.611 + 0.072 * j)), (r * 0.345, 0.045, r * 0.064), "ebbe89", 0.022
                )
        visibles = [main, backdrop.emit("Castaway", "Previews")]
        for j, (dx, dz, scale) in enumerate(
            [(-0.801, -0.313, 0.131), (0.786, -0.443, 0.091), (-0.858, 0.18, 0.076)]
        ):
            if key == "archive" and dx > 0:
                continue
            species = ("pine" if land else "palm") if j != 2 else "orange"
            for mesh in terrain.templates[species]:
                visibles.append(
                    g.link("Tree", mesh, "Previews", (dx * r, 0, dz * r), 0.483 + j, r * scale)
                )
        for obj in visibles:
            obj.hide_render = False
        top = max(y for x, y, z in town.SHOWCASE[key].points)
        aim = top * 0.344
        dx = -0.56 if key in ("notes", "category", "guestbook", "archive") else 0.571
        shot(
            folder / (key + ".webp"),
            cam,
            (dx * 26, -26, aim + 14.87),
            (0, 0, aim),
            max(r * 2.72, top * 1.264),
            (680, 680),
        )
        bpy.ops.render.render(write_still=True)
        for obj in visibles:
            obj.hide_render = True


def portraits(cam, sun, lamp):
    target = ASSET / "people"
    target.mkdir(parents=True, exist_ok=True)
    for item in g.objects:
        item.hide_render = True
    sun.location = (-4, -4, 7)
    sun.rotation_euler = (-sun.location).to_track_quat("-Z", "Y").to_euler()
    sun.data.angle = radians(13)
    sun.data.energy = 2.05
    lamp("Softbox", "AREA", 226, (3.6, -4, 5), (0.92, 0.98, 1)).data.size = 5
    lamp("Rim", "AREA", 517, (0.9, 3, 4.6), (1.0, 0.84, 0.63)).data.size = 3
    scene.render.film_transparent = True
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.quality = 95
    scene.cycles.samples = 12 if PREVIEW else 28
    cast = {key: character.whole() for key, character in {**people.CAST, "van": rover}.items()}
    for obj in turntable(ASSET / "characters.glb", cast):
        obj.hide_render = False
        key = obj.name
        p = cast[key]
        height = max(y for _, y, _ in p.points)
        aim = height * 0.5
        side = 1 if key in ("shio", "puddle", "miso", "bolt") else -1
        shot(
            target / (key + ".webp"),
            cam,
            (side * 3.9, -10, aim + 2.77),
            (0, 0, aim),
            height * 1.135,
            (544, 544),
        )
        if key == "van":
            shot(target / "van.webp", cam, (7.41, -10, aim + 4.42), (0, 0, aim), 4.17, (640, 640))
        bpy.ops.render.render(write_still=True)
        obj.hide_render = True


def world():
    people.build()
    rover.build()
    if "--people" in ARGS:
        portraits(*setup_camera())
        return
    shore = terrain.island_land()
    terrain.road_grid()
    terrain.cliffs()
    terrain.village_fence()
    terrain.pier()
    terrain.pond()
    terrain.grove()
    terrain.herbs()
    town.build()
    props.build()
    terrain.falls()
    g.tag_data(shore)
    print("World", g.counts)
    export(ASSET / "archipelago.glb", g.objects)
    cam, sun, lamp = setup_camera()
    shot(OUT / "tide-sculpt.png", cam, (103, -160, 132), (0, 0, 0), 184, (1560, 1150))
    if "--master" in ARGS:
        master.save(scene, sun, cam, (OUT if PREVIEW else FRONT / "art") / "Drift-Island.blend")
    if "--render" in ARGS:
        OUT.mkdir(parents=True, exist_ok=True)
        scene.render.filepath = str(OUT / "tide-sculpt.png")
        bpy.ops.render.render(write_still=True)
    if "--art" in ARGS or "--postcards" in ARGS:
        if "--master" in ARGS:
            # Continue in memory with a clean studio light. Leave the saved
            # animation intact and independent from the postcard renders.
            for obj in bpy.data.objects:
                if obj.type == "LIGHT" and obj != sun:
                    obj.hide_render = True
            sun.animation_data_clear()
            sun.data.animation_data_clear()
            scene.world.node_tree.animation_data_clear()
            for name in ("light", "glass", "flame"):
                g.shared[name].node_tree.animation_data_clear()
        postcards(cam, sun, lamp)
    if "--art" in ARGS:
        portraits(cam, sun, lamp)


world()
