"""Blender mesh tools. Artists work in island metres (+Y up, +Z towards the town beach)."""

from functools import lru_cache
from math import sin, cos, pi, tau
import json
import bpy
from mathutils import Vector, Matrix, Euler

WHITE = "fff7df"
IVORY = "ffedc5"
INK = "193345"
STEEL = "375569"
CEDAR = "aa5b34"
OAK = "d58b4e"
TEAK = "84432e"
HONEY = "ffb430"
CORAL = "fa5837"
BLUE = "3176c4"
MINT = "47ccac"
TEAL = "078b87"
LEAF = "479546"
SKY = "86def5"
GLASS = "236680"
PINK = "ff8e86"
X = (1, 0, 0)
Y = (0, 1, 0)
Z = (0, 0, 1)
ZERO = (0, 0, 0)
I = Matrix.Identity(3)
# Three.js to Blender. Both bases are right handed.
TO_BLENDER = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
batches = {}
shared = {}
lamps = []
colliders = []
objects = []
counts = {}


def layer(name):
    if name not in batches:
        batches[name] = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(batches[name])
    return batches[name]


@lru_cache(None)
def rgb(code):
    return tuple(int(code[i : i + 2], 16) / 255 for i in (0, 2, 4)) + (1.0,)


def mix(a, b, t):
    return "".join(f"{round((1-t)*x*255 + t*y*255):02x}" for x, y in zip(rgb(a)[:3], rgb(b)[:3]))


def light(x, y, z, size, code="ffbd5c"):
    lamps.append([x, y, z, size, code])


def solid(x, y, z, w, h, d, shape=None, **extras):
    item = dict(x=x, y=y, z=z, w=w, h=h, d=d, **extras)
    if shape:
        item["shape"] = shape
    colliders.append(item)
    return item


def post(x, z, r, h, base=0):
    return solid(x, base + h / 2, z, 2 * r, h, 2 * r, "cylinder")


def matrix(rot):
    return rot if isinstance(rot, Matrix) else Euler(rot, "XYZ").to_matrix() if rot else I


def material(kind):
    if kind in shared:
        return shared[kind]
    m = bpy.data.materials.new("Island / " + kind)
    if not m.node_tree:
        m.use_nodes = True
    shader = m.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = {"glass": 0.26, "paint": 0.34, "water": 0.22}.get(
        kind, 0.63
    )
    shader.inputs["Specular IOR Level"].default_value = 0.23
    paint = m.node_tree.nodes.new("ShaderNodeVertexColor")
    paint.layer_name = "Paint"
    paint.location = (-410, 160)
    m.node_tree.links.new(paint.outputs["Color"], shader.inputs["Base Color"])
    if kind in ("glass", "light", "flame"):
        m.node_tree.links.new(paint.outputs["Color"], shader.inputs["Emission Color"])
        shader.inputs["Emission Strength"].default_value = 0.14 if kind == "glass" else 0.7
    shared[kind] = m
    return m


def link(name, mesh, group, origin=ZERO, angle=0, scale=1, **meta):
    obj = bpy.data.objects.new(name, mesh)
    layer(group).objects.link(obj)
    obj.location = TO_BLENDER @ Vector(origin)
    obj.rotation_euler.z = angle
    obj.scale = (scale,) * 3
    for key, value in meta.items():
        obj[key] = value
    objects.append(obj)
    return obj


class Part:
    """A painted mesh. UV stores bending and flutter weights, or bathymetry on the ocean."""

    def __init__(self):
        self.points = []
        self.faces = []
        self.smooth = []
        self.paint = []
        self.weights = []
        self.flex = (0.0, 0.0)

    def point(self, p, flex=None):
        self.points.append(tuple(p))
        self.weights.append(self.flex if flex is None else flex)
        return len(self.points) - 1

    def face(self, vertices, color, smooth=False):
        if color is None:
            return
        self.faces.append(vertices)
        self.smooth.append(smooth)
        if isinstance(color, str):
            self.paint.extend([rgb(color)] * len(vertices))
        else:
            self.paint.extend(rgb(c) for c in color)

    def poly(self, points, c, reverse=False):
        indices = [self.point(p) for p in points]
        self.face(indices[::-1] if reverse else indices, c)

    def join(self, other, pos=ZERO, rot=None, scale=1):
        offset = len(self.points)
        m = matrix(rot)
        v = Vector(pos)
        self.points.extend(tuple(v + m @ (Vector(p) * scale)) for p in other.points)
        self.weights.extend(other.weights)
        self.faces.extend(tuple(i + offset for i in f) for f in other.faces)
        self.paint.extend(other.paint)
        self.smooth.extend(other.smooth)

    def loft(self, p, rings, c, n=16, rot=None, smooth=False, cap=True, theta=0):
        """Closed horizontal profiles (height, radius X, radius Z, X and Z offset)."""
        m = matrix(rot)
        center = Vector(p)
        cols = [c] * len(rings) if isinstance(c, str) else c
        prev = None
        for k, profile in enumerate(rings):
            y, rx = profile[:2]
            rz = profile[2] if len(profile) > 2 else rx
            ox, oz = profile[3:5] if len(profile) > 3 else (0, 0)
            ring = []
            for i in range(n):
                a = i * tau / n + theta
                pt = Vector((ox + rx * cos(a), y, oz + rz * sin(a)))
                ring.append(self.point(center + m @ pt))
            if prev is None:
                if cap:
                    self.face(ring, cols[0])
            else:
                for j in range(n):
                    t = (j + 1) % n
                    self.face((prev[j], ring[j], ring[t], prev[t]), cols[k - 1], smooth)
            prev = ring
        if cap:
            self.face(prev[::-1], cols[-1])

    def cyl(self, p, r, h, c, top=None, rot=None, n=14, bevel=0, smooth=False):
        end = top if top is not None else r
        if bevel:
            b = min(bevel, r * 0.4, end * 0.4, h * 0.35)
            rings = [(-h / 2, r - b), (-h / 2 + b, r), (h / 2 - b, end), (h / 2, end - b)]
        else:
            rings = [(-h / 2, r), (h / 2, end)]
        self.loft(p, rings, c, n, rot, smooth)

    def ball(self, p, size, c, rot=None, n=12, steps=8, soft=True):
        rx, ry, rz = (size,) * 3 if isinstance(size, (int, float)) else size
        rings = []
        for j in range(steps + 1):
            a = (j / steps - 0.5) * pi
            width = max(0.021, cos(a))
            rings.append((ry * sin(a), rx * width, rz * width))
        self.loft(p, rings, c, n, rot, soft, theta=0.15)

    def rod(self, a, b, r, c, top=None, n=8, bevel=0):
        start, end = Vector(a), Vector(b)
        d = end - start
        if d.length < 0.0001:
            return
        dir_y = d.normalized()
        side = dir_y.cross(Vector(Z if abs(dir_y.z) < 0.98 else X)).normalized()
        m = Matrix((side, dir_y, side.cross(dir_y))).transposed()
        self.cyl((start + end) * 0.5, r, d.length, c, top, m, n, bevel, smooth=n >= 12)

    def line(self, points, r, c, n=6):
        for a, b in zip(points, points[1:]):
            self.rod(a, b, r, c, n=n)

    def box(self, p, size, c, b=0, rot=None, steps=1):
        """Chamfered solids with planar faces and real edge highlights."""
        x, y, z = [s * 0.5 for s in size]
        m = matrix(rot)
        origin = Vector(p)
        b = min(b, x * 0.96, y * 0.96, z * 0.96)
        if not b:
            points = [
                self.point(origin + m @ Vector((sx * x, sy * y, sz * z)))
                for sy in (-1, 1)
                for sx, sz in ((1, 1), (-1, 1), (-1, -1), (1, -1))
            ]
            self.face(points[:4], c)
            self.face(points[4:][::-1], c)
            for i in range(4):
                j = (i + 1) % 4
                self.face((points[i], points[i + 4], points[j + 4], points[j]), c)
            return
        profiles = []
        for sy in (-1, 1):
            for i in range(steps + 1):
                a = (steps - i if sy < 0 else i) * pi * 0.5 / steps
                profiles.append((sy * (y - b + b * sin(a)), b * max(0.04, cos(a))))
        prev = None
        for h, r in profiles:
            ring = []
            for j, (sx, sz) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
                for i in range(steps + 1):
                    a = (j + i / steps) * pi * 0.5
                    vec = Vector((sx * (x - b) + cos(a) * r, h, sz * (z - b) + sin(a) * r))
                    ring.append(self.point(origin + m @ vec))
            if prev is None:
                self.face(ring, c)
            else:
                for i in range(len(ring)):
                    j = (i + 1) % len(ring)
                    self.face((prev[i], ring[i], ring[j], prev[j]), c, steps >= 2)
            prev = ring
        self.face(prev[::-1], c)

    def ring(self, p, r, t, c, rot=None, n=28, k=6):
        center = Vector(p)
        m = matrix(rot)
        last = None
        start = None
        for i in range(n + 1):
            a = tau * i / n
            nodes = []
            if i == n:
                nodes = start
            else:
                for j in range(k):
                    u = tau * j / k
                    q = r + t * cos(u)
                    nodes.append(self.point(center + m @ Vector((q * cos(a), t * sin(u), q * sin(a)))))
            if last:
                for j in range(k):
                    v = (j + 1) % k
                    self.face((last[j], last[v], nodes[v], nodes[j]), c, True)
            else:
                start = nodes
            last = nodes

    def label(self, word, p, size, c, rot=None):
        # Use Blender's built-in Bfont, no OS font or external texture needed.
        font = bpy.data.curves.new("Lettering", "FONT")
        font.body = word
        font.size = size
        font.align_x = font.align_y = "CENTER"
        font.extrude = 0.012
        font.resolution_u = 2
        font.space_character = 1.04
        text = bpy.data.objects.new("typeset", font)
        bpy.context.scene.collection.objects.link(text)
        graph = bpy.context.evaluated_depsgraph_get()
        data = text.evaluated_get(graph).to_mesh()
        m = matrix(rot)
        center = Vector(p)
        indices = [self.point(center + m @ v.co) for v in data.vertices]
        for f in data.polygons:
            self.face(tuple(indices[i] for i in f.vertices), c)
        text.evaluated_get(graph).to_mesh_clear()
        bpy.data.objects.remove(text, do_unlink=True)
        bpy.data.curves.remove(font)

    def mesh(self, name, kind="enamel"):
        data = bpy.data.meshes.new(name)
        data.from_pydata([(x, -z, y) for x, y, z in self.points], [], self.faces)
        data.update()
        data.polygons.foreach_set("use_smooth", self.smooth)
        col = data.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="CORNER")
        col.data.foreach_set("color_srgb", [x for rgba in self.paint for x in rgba])
        if any(a or b for a, b in self.weights):
            uv = data.uv_layers.new(name="Dynamics")
            values = []
            for loop in data.loops:
                u, v = self.weights[loop.vertex_index]
                values.extend((u, 1 - v))
            uv.data.foreach_set("uv", values)
        data.materials.append(material(kind))
        data["finish"] = kind
        return data

    def emit(self, name, group, origin=ZERO, kind="enamel", angle=0, scale=1, **meta):
        return link(name, self.mesh(name, kind), group, origin, angle, scale, finish=kind, **meta)


def count(name):
    counts[name] = counts.get(name, 0) + 1


def tag_data(obj):
    obj["fixtures"] = json.dumps(colliders, separators=(",", ":"))
    obj["lamps"] = json.dumps(lamps, separators=(",", ":"))
    obj["census"] = json.dumps(counts, separators=(",", ":"))
    obj["blender"] = bpy.app.version_string
