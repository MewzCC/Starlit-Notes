"""Lighting, tide material and animation for the self-contained, editable Blender master."""

from math import cos, sin, pi, tau, atan2
from pathlib import Path
import bpy
from mathutils import Vector
import geometry as g
import people
import rover

DAY = 1440


def sockets(tree, kind, x, y, inputs=None):
    n = tree.nodes.new("ShaderNode" + kind)
    n.location = (x, y)
    if inputs:
        for name, value in inputs.items():
            if isinstance(value, bpy.types.NodeSocket):
                tree.links.new(value, n.inputs[name])
            else:
                n.inputs[name].default_value = value
    return n


def ocean():
    tree = g.shared["water"].node_tree
    shader = tree.nodes.get("Principled BSDF")
    uv = sockets(tree, "UVMap", -1620, 140)
    uv.uv_map = "Dynamics"
    dist = sockets(tree, "SeparateXYZ", -1360, 140, {"Vector": uv.outputs["UV"]})
    coords = sockets(tree, "TexCoord", -1610, -85)
    noise = sockets(
        tree,
        "TexNoise",
        -1340,
        -95,
        {"Vector": coords.outputs["Object"], "Scale": 0.56, "Detail": 3.21, "Roughness": 0.615},
    )
    noise.noise_dimensions = "4D"
    w = noise.inputs["W"]
    for i in range(0, DAY + 1, 15):
        w.default_value = sin(tau * 6 * i / DAY) * 1.1
        w.keyframe_insert(data_path="default_value", frame=1 + i)
    chop = sockets(tree, "Math", -1082, -43)
    chop.operation = "MULTIPLY"
    chop.inputs[1].default_value = 2.4
    tree.links.new(noise.outputs["Fac"], chop.inputs[0])
    breakup = sockets(tree, "Math", -830, 130)
    breakup.operation = "ADD"
    tree.links.new(dist.outputs["X"], breakup.inputs[0])
    tree.links.new(chop.outputs[0], breakup.inputs[1])
    width = sockets(tree, "Math", -645, 130)
    width.operation = "DIVIDE"
    tree.links.new(breakup.outputs[0], width.inputs[0])
    width.inputs[1].default_value = 36
    tint = sockets(tree, "ValToRGB", -422, 164, {"Fac": width.outputs[0]})
    stops = [
        (0.022, (0.94, 1, 0.95, 1)),
        (0.063, (0.65, 0.981, 0.923, 1)),
        (0.097, (0.163, 0.859, 0.744, 1)),
        (0.158, (0.062, 0.732, 0.653, 1)),
        (0.246, (0.021, 0.549, 0.602, 1)),
        (0.486, (0.006, 0.316, 0.503, 1)),
        (1, (0.004, 0.151, 0.389, 1)),
    ]
    ramp = tint.color_ramp
    ramp.elements.remove(ramp.elements[1])
    for i, (scale, color) in enumerate(stops):
        point = ramp.elements.new(scale) if i else ramp.elements[0]
        point.position = scale
        point.color = color
    tree.links.new(tint.outputs[0], shader.inputs["Base Color"])
    bump = sockets(
        tree, "Bump", -409, -188, {"Height": noise.outputs["Fac"], "Strength": 0.33, "Distance": 0.186}
    )
    tree.links.new(bump.outputs[0], shader.inputs["Normal"])
    shader.inputs["Roughness"].default_value = 0.182
    shader.inputs["Specular IOR Level"].default_value = 0.41


def family(name, anchor, members, collection):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = "PLAIN_AXES"
    obj.empty_display_size = 0.38
    obj.location = g.TO_BLENDER @ Vector(anchor)
    g.layer(collection).objects.link(obj)
    for part in members:
        part.parent = obj
        part.location -= obj.location


def expressions():
    """Idle animation for the editable file. Interactive locomotion uses Rapier."""
    for j, rig in enumerate(people.CAST.values()):
        for part, obj in rig.meshes.items():
            mesh = obj.data
            if "Dynamics" in mesh.uv_layers:
                obj.shape_key_add(name="Rest")
                blink = sway = None
                uv = mesh.uv_layers["Dynamics"].data
                for loop in mesh.loops:
                    weight, axis = uv[loop.index].uv
                    if not weight:
                        continue
                    i = loop.vertex_index
                    x, y, z = mesh.vertices[i].co
                    if weight > 0.5:
                        if not blink:
                            blink = obj.shape_key_add(name="Blink")
                        blink.data[i].co.z = z * 0.075 + (1.0 - axis) * 0.925
                    else:
                        if not sway:
                            sway = obj.shape_key_add(name="Breeze")
                            sway.slider_min = -1.0
                        group = 1.0 - axis
                        if group < 1.5:
                            sway.data[i].co.x = x - weight * 0.32
                        elif group < 2.5:
                            sway.data[i].co.y = y + weight * 0.32
                        else:
                            sway.data[i].co.x = x + weight * 0.181
                            sway.data[i].co.y = y - weight * 0.206
                if blink:
                    for frame in range(28 + j * 6, DAY - 4, 86 + j):
                        for offset, value in ((-3, 0.0), (0, 1.0), (3, 0.0)):
                            blink.value = value
                            blink.keyframe_insert(data_path="value", frame=frame + offset)
                if sway:
                    for frame in range(0, DAY + 1, 8):
                        sway.value = 0.714 * sin(tau * 31 * frame / DAY + j)
                        sway.keyframe_insert(data_path="value", frame=1 + frame)
            if part == "head":
                start = obj.location.z
                for frame in range(0, DAY + 1, 12):
                    angle = frame * tau / DAY
                    obj.rotation_euler.x = 0.041 * sin(angle * 17 + j)
                    obj.rotation_euler.z = 0.189 * sin(angle * 9 + 1.66 * j)
                    obj.location.z = start + 0.022 * sin(angle * 21 + j)
                    obj.keyframe_insert(data_path="location", index=2, frame=1 + frame)
                    obj.keyframe_insert(data_path="rotation_euler", frame=1 + frame)
            elif part.startswith("arm"):
                side = 1 if part.endswith("0") else -1
                for frame in range(0, DAY + 1, 15):
                    obj.rotation_euler.x = side * 0.081 * sin(frame * tau * 15 / DAY + j)
                    obj.keyframe_insert(data_path="rotation_euler", index=0, frame=1 + frame)


def cameras():
    # Additional shots are kept off the timeline to leave the master view stable.
    for name, origin, target in [
        ("Port at blue hour", (94, 19, 38), (60, 4.68, 13)),
        ("Lighthouse", (-5, 14, 1), (-25, 7.28, -23)),
        ("Books and flowers", (15, 8.18, 42), (25, 4.28, 23)),
        ("North coast", (-61, 15, -100), (-48, 3.4, -62)),
        ("Saltwind", (-4.23, 3.27, 13.8), (0, 1.15, 8)),
        ("Sailor", (38, 2.42, 27.16), (40, 1.47, 22)),
        ("Postcard painter", (-31.75, 2.09, 6.06), (-33, 1.53, 1)),
    ]:
        eye = g.TO_BLENDER @ Vector(origin)
        aim = g.TO_BLENDER @ Vector(target)
        cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
        cam.location = eye
        cam.rotation_euler = (aim - eye).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = 38
        cam.data.clip_end = 1800
        cam.data.dof.focus_distance = (aim - eye).length
        cam.data.dof.use_dof = name in ("Postcard painter", "Sailor", "Saltwind")
        cam.data.dof.aperture_fstop = 1.4
        g.layer("Cameras").objects.link(cam)


def dolphin_track():
    camera = bpy.data.objects.new("Dolphin bay", bpy.data.cameras.new("Dolphin bay"))
    g.layer("Cameras").objects.link(camera)
    camera.data.lens = 39
    for i in range(0, DAY + 1, 3):
        sec = i / 24
        a = sec * tau / 15 - 0.263
        focus = Vector((96 + 16.312 * cos(a), 21 - 16.312 * sin(a), 0.041))
        camera.location = focus + Vector((17 * cos(a - 0.183), -17 * sin(a - 0.183), 3.41))
        direction = (focus - camera.location).to_track_quat("-Z", "Y").to_euler()
        if i:
            direction.make_compatible(camera.rotation_euler)
        camera.rotation_euler = direction
        camera.keyframe_insert(data_path="location", frame=i + 1)
        camera.keyframe_insert(data_path="rotation_euler", frame=i + 1)
        for j in range(3):
            obj = bpy.data.objects["Dolphin" + str(j)]
            obj.rotation_mode = "ZXY"
            t = (sec + 1.5 + j) % 3 - 1.5
            angle = sec * tau / 15 - j * 0.263
            r = 14 + 2.312 * j
            u = max(0, abs(t) - 0.691)
            h = 1.5 - 0.691
            y = -u * 10.4 * 0.691 * (1 - 0.5 * u / h) if u > 0 else (0.691**2 - t * t) * 5.2
            vy = -(1 if t >= 0 else -1) * 10.4 * 0.691 * (1 - u / h) if u > 0 else -10.4 * t
            obj.location = (96 + r * cos(angle), 21 - r * sin(angle), y - 1.08)
            obj.rotation_euler = (-atan2(vy, r * tau / 15), 0.126 - 0.071 * sin(angle * 3), -angle)
            obj.keyframe_insert(data_path="location", frame=i + 1)
            obj.keyframe_insert(data_path="rotation_euler", frame=i + 1)


def warm_windows():
    tree = g.shared["glass"].node_tree
    shader = tree.nodes.get("Principled BSDF")
    paint = shader.inputs["Emission Color"].links[0].from_socket
    tint = sockets(tree, "MixRGB", -238, -304, {"Color1": paint, "Color2": (1.0, 0.533, 0.156, 1.0)})
    tree.links.new(tint.outputs["Color"], shader.inputs["Emission Color"])
    return tint.inputs["Fac"]


def street_lights():
    """Share the intensity curve and data block of lamps of the same type."""
    fixtures = {}
    for x, y, z, size, hex_color in g.lamps:
        radius = round(size, 1)
        key = (radius, hex_color)
        if key not in fixtures:
            bulb = bpy.data.lights.new("Amber lantern", "POINT")
            red, green, blue, _ = g.rgb(hex_color)
            bulb.color = (red**2, green**2, blue**2)
            bulb.shadow_soft_size = radius * 0.117
            fixtures[key] = bulb
        light = bpy.data.objects.new("Pier light" if size < 2 else "Lantern", fixtures[key])
        light.location = (x, -z, y - min(0.562, 0.146 * size))
        g.layer("Practical lights").objects.link(light)
    return fixtures


def tracks(scene, sun):
    moon = bpy.data.objects.new("Autumn moon", bpy.data.lights.new("Autumn moon", "SUN"))
    g.layer("Lighting").objects.link(moon)
    moon.data.angle = 0.17
    moon.data.color = (0.467, 0.639, 1.0)
    # A gradient seen by the camera keeps the horizon distinct from the water
    # while indirect lighting retains the same colour temperature at the poles.
    bg = scene.world.node_tree.nodes.get("Background")
    sky_tree = scene.world.node_tree
    light_path = sockets(sky_tree, "LightPath", -1345, -187)
    coords = sockets(sky_tree, "TexCoord", -1345, 142)
    split = sockets(sky_tree, "SeparateXYZ", -1085, 142, {"Vector": coords.outputs["Generated"]})
    altitude = sockets(
        sky_tree,
        "MapRange",
        -852,
        142,
        {"Value": split.outputs["Z"], "From Min": 0.0, "From Max": -0.44},
    )
    gradient = sockets(sky_tree, "MixRGB", -592, 142, {"Fac": altitude.outputs["Result"]})
    sky_filter = sockets(
        sky_tree,
        "MixRGB",
        -304,
        142,
        {"Fac": light_path.outputs["Is Camera Ray"], "Color2": gradient.outputs["Color"]},
    )
    sky_tree.links.new(sky_filter.outputs["Color"], bg.inputs["Color"])
    fixtures = street_lights()
    tint = warm_windows()
    scene.frame_start = 1
    scene.frame_end = DAY
    scene.render.fps = 24
    for i in range(0, DAY + 1, 15):
        phase = i * tau / DAY + pi / 2
        h = sin(phase)
        u = cos(phase)
        t = max(0, min(1, (h + 0.14) / 0.39))
        day = t * t * (3 - 2 * t)
        dusk = max(0, 1 - abs(h - 0.05) / 0.27)
        for orb, direction in (
            (sun, (u - 0.49 * h, 0.48 + 0.22 * u, max(0.07, 0.97 * h))),
            (moon, (-u + 0.4 * h, 0.42 - 0.24 * u, max(0.12, -0.9 * h))),
        ):
            v = Vector(direction)
            orb.location = v.normalized() * 97
            rotation = (-v).to_track_quat("-Z", "Y").to_euler()
            if i:
                rotation.make_compatible(orb.rotation_euler)
            orb.rotation_euler = rotation
            for prop in ("location", "rotation_euler"):
                orb.keyframe_insert(data_path=prop, frame=i + 1)
        sun.data.color = (1.0, 0.854 - dusk * 0.421, 0.639 - dusk * 0.517)
        sun.data.energy = day * 3.676
        moon.data.energy = (1 - day) * 0.857
        sun.data.keyframe_insert(data_path="color", frame=i + 1)
        sun.data.keyframe_insert(data_path="energy", frame=i + 1)
        moon.data.keyframe_insert(data_path="energy", frame=i + 1)
        tint.default_value = (1 - day) * 0.987
        tint.keyframe_insert(data_path="default_value", frame=i + 1)
        for (radius, _), bulb in fixtures.items():
            bulb.energy = radius**2 * 20.68 * (1 - day)
            bulb.keyframe_insert(data_path="energy", frame=i + 1)
        sky = sky_filter.inputs["Color1"]
        sky.default_value = (
            0.19 + 0.53 * day + 0.217 * dusk,
            0.33 + 0.53 * day - 0.154 * dusk,
            0.99 - 0.416 * dusk,
            1,
        )
        strength = bg.inputs["Strength"]
        strength.default_value = 0.263 + 0.53 * day
        horizon = gradient.inputs["Color1"]
        zenith = gradient.inputs["Color2"]
        horizon.default_value = (
            0.105 + 1.24 * day + dusk * 0.86,
            0.246 + 1.257 * day + dusk * 0.161,
            0.739 + 1.019 * day - 0.367 * dusk,
            1,
        )
        zenith.default_value = (
            0.021 + 0.132 * day + dusk * 0.286,
            0.053 + 0.611 * day,
            0.224 + 1.187 * day,
            1,
        )
        for socket in (sky, strength, horizon, zenith):
            socket.keyframe_insert(data_path="default_value", frame=i + 1)
        for key in ("light", "glass", "flame"):
            shader = g.shared[key].node_tree.nodes.get("Principled BSDF")
            luminous = shader.inputs["Emission Strength"]
            luminous.default_value = (0.45 if key == "light" else 1.612 if key == "flame" else 0.082) + (
                1 - day
            ) * (2.32 if key == "glass" else 5.86)
            luminous.keyframe_insert(data_path="default_value", frame=i + 1)
    for name, axis, turns in [("Rotor", 1, 7), ("Orrery", 2, 3)]:
        item = bpy.data.objects[name]
        for i in range(0, DAY + 1, 30):
            item.rotation_euler[axis] = i * tau * turns / DAY
            item.keyframe_insert(data_path="rotation_euler", index=axis, frame=i + 1)
    for j, obj in enumerate(o for o in g.objects if "afloat" in o):
        anchor = obj.location.z
        for i in range(0, DAY + 1, 12):
            v = tau * i / DAY
            obj.location.z = anchor + 0.137 * sin(9 * v + j)
            obj.rotation_euler.y = 0.076 * sin(7 * v + j)
            obj.rotation_euler.x = 0.038 * cos(11 * v + j)
            obj.keyframe_insert(data_path="location", index=2, frame=1 + i)
            obj.keyframe_insert(data_path="rotation_euler", frame=1 + i)
    for i, (name, hour) in enumerate([("Noon", 12), ("Sunset", 18), ("Midnight", 0), ("Sunrise", 6)]):
        scene.timeline_markers.new(f"{hour:02d}:00  {name}", frame=1 + i * DAY // 4)
    for j, obj in enumerate(o for o in g.objects if "seabird" in o):
        for i in range(0, DAY + 1, 18):
            a = i * tau / DAY + j * 2.31
            r = 29 + j % 4 * 10
            obj.location = (r * cos(a), -r * sin(a), 12 + 3 * sin(j * 4) + 1.74 * cos(2 * a))
            obj.rotation_euler.z = -a
            obj.keyframe_insert(data_path="location", frame=i + 1)
            obj.keyframe_insert(data_path="rotation_euler", index=2, frame=i + 1)
    # One set of shape keys for each linked mesh. Roots, poles and rigging stay fixed.
    seen = set()
    for obj in g.objects:
        kind = obj.get("finish")
        if kind not in ("canopy", "wing", "sail", "herb", "flag", "dolphin") or obj.data in seen:
            continue
        seen.add(obj.data)
        obj.shape_key_add(name="Rest")
        bend = obj.shape_key_add(name="Fluke kick" if kind == "dolphin" else "Sea breeze")
        bend.slider_min = -1.0
        uv = obj.data.uv_layers["Dynamics"]
        for loop in obj.data.loops:
            idx = loop.vertex_index
            src = obj.data.vertices[idx].co
            amount = uv.data[loop.index].uv.x
            shift = (
                Vector((0, 0, 0.48)) if kind in ("wing", "dolphin") else Vector((0.215, -0.168, 0.024))
            )
            bend.data[idx].co = src + shift * amount
        rate = 42 if kind == "wing" else 17
        for i in range(0, DAY + 1, 6 if kind == "wing" else 15):
            bend.value = 0.1 + 0.73 * sin(rate * tau * i / DAY + 0.91 * len(seen))
            bend.keyframe_insert(data_path="value", frame=1 + i)
    scene.frame_set(1)


def save(scene, sun, cam, path):
    for key, rig in people.CAST.items():
        x, z = people.SPAWNS[key]
        family("Resident " + key, (x, 0.14, z), rig.meshes.values(), people.CREW)
    family("Van Saltwind", rover.ORIGIN, [o[0] for o in rover.CAR.values()], rover.GARAGE)
    ocean()
    cameras()
    expressions()
    dolphin_track()
    tracks(scene, sun)
    scene.name = "Drift Island"
    scene.render.filepath = "//Drift-Island.png"
    scene.camera = cam
    scene.cycles.samples = 48
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = None
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                view = area.spaces.active
                view.overlay.show_overlays = False
                view.shading.type = "SOLID"
                view.shading.color_type = "VERTEX"
                view.shading.show_cavity = True
                view.shading.cavity_type = "WORLD"
                view.camera = cam
                view.region_3d.view_rotation = cam.rotation_euler.to_quaternion()
                view.region_3d.view_distance = 140
                view.region_3d.view_perspective = "CAMERA"
                view.region_3d.view_camera_zoom = 9
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)
