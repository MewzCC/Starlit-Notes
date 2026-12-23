"""The tidal shelf, bays and green spaces. Shared radial profiles drive breakers in Three."""

import random
from mathutils.bvhtree import BVHTree
from math import sin, cos, tau, pi, hypot, atan2, exp
from geometry import (
    Part,
    ZERO,
    INK,
    WHITE,
    IVORY,
    CEDAR,
    STEEL,
    OAK,
    TEAK,
    TEAL,
    LEAF,
    HONEY,
    CORAL,
    MINT,
    PINK,
)
from geometry import light, solid, post, count, mix, link

ISLETS = [(-141, -83, 23, 17), (129, 72, 18, 13), (-89, 117, 22, 18)]
NATURAL = "01 • Land and tidal shelf"
ROADS = "02 • Village roads"
SHORE = "03 • Harbor and cliffs"
WOODS = "04 • Botanical garden"
DECOR = "05 • Street furniture"
rng = random.Random(540)
rand = rng.uniform
pick = rng.choice


def coast(a):
    # Lobes leave room for the north headland, west falls and harbor to the east.
    dx, dz = cos(a), sin(a)
    r = ((abs(dx) / 53) ** 7 + (abs(dz) / 49) ** 7) ** (-1 / 7)
    r = max(r, min(51.8 / max(0.001, abs(dx)), 47.8 / max(0.001, abs(dz))))
    variation = (
        3.3 * sin(3 * a - 0.6)
        + 2.4 * sin(8 * a + 0.4)
        + 1.85 * cos(13 * a)
        + 1.2 * cos(21 * a + 1)
        + 0.62 * sin(33 * a)
    )
    bay = 6.2 + variation
    for b, h, s in [
        (-2.23, 17, 0.32),
        (2.79, 10, 0.21),
        (-0.14, -9, 0.25),
        (1.01, 11, 0.23),
        (-0.74, 8, 0.13),
        (-1.68, -7, 0.17),
        (1.5, -7, 0.16),
        (1.94, 7, 0.25),
    ]:
        bay += h * exp(-(((a - b) / s) ** 2))
    return r, r + max(1.4, bay)


def isle_width(a, i):
    w, d = ISLETS[i][2:]
    return 1 / hypot(cos(a) / w, sin(a) / d) + 0.85 * sin(6 * a + i) + 0.8 * cos(11 * a)


def depth(x, z):
    d = hypot(x, z) - coast(atan2(z, x))[1]
    for i, (cx, cz, w, h) in enumerate(ISLETS):
        if abs(x - cx) < w + 45 and abs(z - cz) < h + 45:
            d = min(d, hypot(x - cx, z - cz) - isle_width(atan2(z - cz, x - cx), i))
    return d


def sand_height(x, z):
    hit = sand_surface.ray_cast((x, 4, z), (0, -1, 0), 8)[0]
    return hit[1] if hit is not None else -1.08


def island_land():
    global sand_surface
    sand = Part()
    for index, (cx, cz, *_) in enumerate([(0, 0)] + ISLETS):
        main = index == 0
        n = 288 if main else 88
        if not main:
            count("islets")
        rings = []
        for k in range(8):
            ring = []
            for i in range(n):
                a = tau * i / n
                rough = sin(a * 23 + index) + 0.6 * sin(a * 14) + 0.46 * cos(a * 63)
                if main:
                    r, s = coast(a)
                    edge = r - 1.4
                    profiles = [
                        (edge - 0.5, 0.004),
                        (edge, 0.012),
                        (edge * 0.6 + s * 0.4, -0.07 + 0.07 * rough),
                        (max(edge + 0.4, s - 1.6), -0.54 + 0.095 * rough),
                        (s, -1.08),
                        (s + 1.75, -1.68),
                        (s + 6, -2.35),
                        (s + 14, -7.9),
                    ]
                else:
                    s = isle_width(a, index - 1)
                    profiles = [
                        (s * 0.05, 1.33),
                        (s * 0.3, 1.2),
                        (s * 0.6, 0.65 + rough * 0.23),
                        (s - 1.55, -0.52),
                        (s, -1.08),
                        (s + 1.5, -1.65),
                        (s + 5, -2.45),
                        (s + 10, -6),
                    ]
                radius, y = profiles[k]
                if main and k < 2:
                    radius = min(
                        radius,
                        min(51.3 / max(0.0001, abs(cos(a))), 47.3 / max(0.0001, abs(sin(a))))
                        - 1
                        + k * 0.5,
                    )
                if rings and k <= 3:
                    ox, oy, oz = sand.points[rings[-1][i]]
                    radius = max(radius, hypot(ox - cx, oz - cz) + 0.13)
                ring.append(sand.point((cx + radius * cos(a), y, cz + radius * sin(a))))
            rings.append(ring)
        # Planar inner bed extends below the lawn. No overlap with the road.
        center = sand.point((cx, 0.004 if main else 1.4, cz))
        hues = ["ffe4aa", "ffe5ab", "ffdb91", "f4c283", "d28f55", "ce9f6f", "729687", "326776"]
        for i in range(n):
            j = (i + 1) % n
            sand.face((center, rings[0][j], rings[0][i]), hues[0])
            for k in range(7):
                shade = mix(hues[k], WHITE, rand(0.0, 0.09))
                mid = mix(hues[k + 1], IVORY, rand(0, 0.09))
                v = rings[k]
                b = rings[k + 1]
                sand.face((v[i], v[j], b[j], b[i]), (shade, shade, mid, mid))
    sand_surface = BVHTree.FromPolygons(sand.points, sand.faces)
    shore = sand.emit("Beaches", NATURAL, kind="sand")
    ocean = Part()
    # Nonuniform grid near the island, with distant vertices extending beyond the fog plane.
    coords = list(range(-72, 73))
    outer = list(range(74, 186, 3)) + [192, 204, 218, 240, 276, 335, 440, 600, 890, 1250]
    coords = [-v for v in reversed(outer)] + coords + outer
    prev = None
    for z in coords:
        current = []
        for x in coords:
            d = depth(x, z)
            current.append(ocean.point((x, 0, z), (round(d, 3), 0)))
        if prev:
            for i in range(len(coords) - 1):
                if (
                    max(ocean.weights[j][0] for j in (prev[i], current[i], current[i + 1], prev[i + 1]))
                    > -6
                ):
                    ocean.face((prev[i], current[i], current[i + 1], prev[i + 1]), "23c5cb", True)
        prev = current
    ocean.emit("Tide", NATURAL, origin=(0, -1.08, 0), kind="water")
    lawn = Part()
    # Watercolour-like bands of foliage with a wavy transition into the dunes.
    cols = 112
    rows = 104
    prev = None
    for j in range(rows + 1):
        v = 2 * j / rows - 1
        row = []
        for i in range(cols + 1):
            u = 2 * i / cols - 1
            x = 47 * u
            z = 43 * v
            a = atan2(z, x)
            x += u**7 * (1.24 * sin(5 * v) + 1.55 * cos(10 * v) + 0.8 * sin(17 * v) - 1.9 * v**6)
            z += v**7 * (1.3 * cos(5 * u) + 1.0 * sin(8 * u) + 0.63 * cos(29 * u) - 2.6 * u**8)
            strand = max(abs(u) ** 10, abs(v) ** 10)
            h = 0.031 - 0.011 * strand
            green = (
                0.51
                + 0.18 * cos(0.173 * x - 0.19 * z)
                + 0.12 * sin(0.34 * x + 0.075 * z)
                + 0.10 * sin(0.25 * z)
                + rand(-0.05, 0.05)
            )
            low = "5daa61" if x < 0 else "75ba5a"
            tone = mix(low, "cde866", min(0.94, max(0.03, green * 0.82)))
            tint = mix(tone, "f5e6a2", strand**2.55)
            idx = lawn.point((x, h, z))
            row.append((idx, tint))
            if j and i:
                nodes = (prev[i - 1], row[i - 1], row[i], prev[i])
                lawn.face([n[0] for n in nodes], [n[1] for n in nodes], True)
        prev = row
    lawn.emit("Meadow", NATURAL, kind="grass")
    solid(0, -1, 0, 102, 2, 94)
    solid(0, -0.04, 0, 91, 0.14, 83)
    return shore


def patch(m, x, z, rx, rz, color, y=0.04, n=18, rough=0.1, angle=0):
    center = m.point((x, y, z))
    points = []
    for i in range(n):
        a = i * tau / n
        r = 1 + rough * sin(3 * a + 0.6) + rough * 0.47 * cos(5 * a)
        u, v = rx * r * cos(a), rz * r * sin(a)
        points.append(
            m.point((x + cos(angle) * u + sin(angle) * v, y, z + cos(angle) * v - sin(angle) * u))
        )
    for i in range(n):
        m.face((center, points[(i + 1) % n], points[i]), color)


def blob(m, x, y, z, rx, ry, rz, color, rough=0.1, n=9):
    base = m.point((x, y - ry, z))
    cap = m.point((x - rx * 0.1, y + ry, z + rz * 0.1))
    rings = []
    for k, dy in enumerate((-0.43, 0.24, 0.74)):
        row = []
        for i in range(n):
            a = (i + k * 0.38) * tau / n
            d = (0.92 if k < 2 else 0.69) * rand(1 - rough, 1 + rough)
            row.append(
                m.point((x + rx * d * cos(a), y + ry * (dy + rand(-0.08, 0.08)), z + rz * d * sin(a)))
            )
        rings.append(row)
    hues = [mix(color, "2b3b4f", 0.24), color, mix(color, IVORY, 0.07), mix(color, IVORY, 0.15)]
    for i in range(n):
        j = (i + 1) % n
        m.face((base, rings[0][i], rings[0][j]), hues[0])
        for k in (0, 1):
            low, high = rings[k : k + 2]
            m.face((low[i], high[i], high[j]), hues[k + 1])
            m.face((low[i], high[j], low[j]), mix(hues[k + 1], hues[k], 0.12))
        m.face((cap, rings[2][j], rings[2][i]), hues[3])


def road_grid():
    road = Part()
    strip = Part()
    edges = Part()
    grounds = Part()
    # Break the asphalt into runs at intersections: a single surface at every crossing.
    joints = [-40, -18, 0, 18, 40]
    bands = [-36, -18, 0, 18, 36]
    pitch = 2.70
    for dz in bands:
        for x in joints:
            if abs(dz) == 36 and abs(x) == 18:
                continue
            if abs(dz) == 18 and abs(x) == 40:
                continue
            road.box((x, 0.058, dz), (5.407, 0.104, 5.408), "566873")
            for sx in (-1, 1):
                for sz in (-1, 1):
                    if (abs(x) in (18, 40) and x * sx > 0 and dz) or (
                        abs(dz) in (18, 36) and dz * sz > 0 and x
                    ):
                        continue
                    if not dz or abs(x) == 18 and abs(dz) == 18 or x == 0:
                        # Triangular apron between perpendicular streets with a rounded inner kerb.
                        root = (x + 2.69 * sx, 0.113, dz + 2.69 * sz)
                        arc = [
                            (
                                root[0] + 1.54 * sx * (1 - cos(j * pi / 14)),
                                0.113,
                                root[2] + 1.54 * sz * (1 - sin(j * pi / 14)),
                            )
                            for j in range(8)
                        ]
                        for j in range(7):
                            road.poly([root, arc[j], arc[j + 1]], "556773", sx * sz < 0)
                        edges.line(arc, 0.098, "f5d9a7")

    def run(x, z, length, along):
        def paint(t, offset, w, d, y, h, color, batch):
            pos = (x + offset, y, z + t) if along else (x + t, y, z + offset)
            dims = (d, h, w) if along else (w, h, d)
            batch.box(pos, dims, color)

        paint(0, 0, length, 5.4, 0.058, 0.104, "52626c", road)
        paint(0, 0, length, 4.56, 0.111, 0.006, "586976", road)
        for side in (-1, 1):
            paint(0, side * 2.46, length, 0.085, 0.117, 0.01, "ffefc0", strip)
            length_edge = length - 2.1
            segments = max(1, round(length_edge / 1.45))
            for j in range(segments):
                t = -length_edge * 0.5 + length_edge * (j + 0.5) / segments
                col = pick(("f4d59e", "fee6b7", "ffdfa5", "ffe3ae"))
                paint(t, side * 2.87, length_edge / segments - 0.022, 0.33, 0.098, 0.14, col, edges)
            paint(0, side * 3.24, length - 0.4, 0.62, 0.033, 0.029, "d5bb85", grounds)
            paint(0, side * 3.28, length - 1.1, 0.42, 0.042, 0.032, "ffe5ae", grounds)
        lines = max(1, round(length / 3.9))
        for i in range(lines):
            paint((i + 0.5) * length / lines - length / 2, 0, 1.62, 0.12, 0.119, 0.01, "fff1c4", strip)

    for z in bands:
        ticks = joints if z == 0 else [-18, 0, 18] if abs(z) == 18 else [-40, 0, 40]
        solid(0, 0.06, z, ticks[-1] * 2 + 5.4, 0.1, 5.4, "road")
        for a, b in zip(ticks, ticks[1:]):
            run((a + b) * 0.5, z, b - a - 5.4, False)
    for x in joints:
        ticks = bands if x == 0 else [-18, 0, 18] if abs(x) == 18 else [-36, 0, 36]
        solid(x, 0.06, 0, 5.4, 0.1, ticks[-1] * 2 + 5.4, "road")
        for a, b in zip(ticks, ticks[1:]):
            run(x, (a + b) * 0.5, b - a - 5.4, True)
    for x, z, hor in [
        (5.6, 0, 1),
        (-5.6, 0, 1),
        (-18, 13, 0),
        (18, -13, 0),
        (35, 0, 1),
        (-35, 0, 1),
        (0, -31, 0),
    ]:
        for i in range(-3, 4):
            t = i * 0.59
            strip.box(
                (x + (0 if hor else t), 0.129, z + (t if hor else 0)),
                (1.65 if hor else 0.3, 0.014, 0.3 if hor else 1.65),
                "fff6d9",
            )
    for x, z in [(25, 23), (-25, 23), (24, -25), (-25, -23), (-9, -24), (29, 10), (31, -27)]:
        small = x in (-9, 29, 31)
        for i in range(-3 if small else -5, 4 if small else 6):
            for j in range(-3 if small else -4, 5 if small else 6):
                grounds.box(
                    (x + i * 0.965, 0.043, z + j * 0.882),
                    (0.949, 0.048, 0.868),
                    pick(("efcd95", "e8bc86", "ebc490", "f3d19c")),
                )
    for i in range(3):
        patch(grounds, [9, -8, 9][i], [-8, 9, 9][i], 4.75, 4.5, ["88c365", "9ccf63", "82c16a"][i], 0.049)
    for x, z in [(-32, 8), (-31, -13), (12, 28), (31, 29), (-25, 31), (-12, -30)]:
        patch(grounds, x, z, 4.8, 3.25, "a4ce62", 0.046)
    # Broad roundabout inlaid with a compass rose.
    for i, (r, c) in enumerate(((5.24, "f1d39c"), (5.07, "51636b"), (4.76, "5e6f77"), (3.22, "f9dd98"))):
        road.cyl((0, 0.071 + i * 0.004, 0), r, 0.09, c, n=64)
    for j in range(36):
        a = tau * j / 36
        strip.box(
            (3.6 * cos(a), 0.14, 3.6 * sin(a)),
            (0.12 if j % 3 else 0.29, 0.02, 0.075),
            "ffda88",
            rot=(0, -a, 0),
        )
    road.emit("Streets", ROADS, kind="street")
    strip.emit("Paint and crossings", ROADS, kind="street")
    edges.emit("Kerbstones", ROADS, kind="street")
    grounds.emit("Aprons and walks", ROADS, kind="street")
    # Northbound ramp, including alternating warning stripes.
    ramp = Part()
    ramp.box(ZERO, (4, 0.15, 5), CORAL, 0.036)
    for x in (-1.84, 1.84):
        ramp.box((x, 0.081, 0), (0.21, 0.014, 4.98), INK)
    for i in range(3):
        for s in (-1, 1):
            ramp.box((s * 0.66, 0.083, i * 1.08 - 1), (1.52, 0.025, 0.31), IVORY, rot=(0, 0.47 * s, 0))
    ramp.emit("Stunt ramp", ROADS, origin=(0, 0.45, 24)).rotation_euler.x = -0.23
    solid(0, 0.45, 24, 4, 0.15, 5, rotation=-0.23)


def cliffs():
    bank = Part()
    small = Part()
    levels = ["48596b", "677385", "838996", "a2a4a5", "c2baaa"]
    # Low plants cap the layered basalt on the northern headland.
    for i in range(172):
        a = i * tau / 172
        r, s = coast(a)
        outcrop = max(0, -sin(a) * 0.73 - cos(a) * 0.56 + 0.49 * sin(6 * a) + 0.41 * cos(11 * a))
        if outcrop < 0.18:
            continue
        cx = cos(a) * (r * 0.57 + s * 0.43)
        cz = sin(a) * (r * 0.57 + s * 0.43)
        if abs(cx) < 52 and abs(cz) < 48:
            continue
        width = rand(1.9, 4.8)
        length = rand(2.1, 4.2)
        h = rand(0.84, 3.7) * min(1.62, outcrop) + 0.45
        if cz < -39 and cx < 0:
            h *= 1.3
        if abs(cx) < 54 and abs(cz) < 51:
            width = min(width, 2.25)
            length = min(length, 2.5)
        blob(bank, cx, h * 0.28 - 1, cz, width, h * 0.77 + 1, length, levels[i % 3], 0.12, 7)
        if h > 2:
            blob(
                bank,
                cx - 0.3,
                h * 0.96 - 0.56,
                cz - 0.2,
                width * 0.79,
                h * 0.27,
                length * 0.78,
                pick(("63944e", "518c54", "4a9665")),
                n=8,
            )
        for j in range(2):
            d = s + rand(1.2, 7)
            blob(
                small,
                cos(a) * d,
                -1.12,
                sin(a) * d,
                rand(0.4, 2.2),
                rand(0.45, 2.2),
                rand(0.7, 1.7),
                pick(levels),
                n=6,
            )
    # Exposed sea stacks, tide pools and washed pebbles at the beach.
    for i in range(34):
        a = rand(-pi, pi)
        _, s = coast(a)
        x = cos(a) * (s + rand(4, 13))
        z = sin(a) * (s + rand(4, 13))
        if abs(x + 24) < 8 and z > 35 or x > 45 and -18 < z < 30:
            continue
        h = rand(0.38, 2.7)
        for j in range(4):
            blob(
                small,
                x + rand(-2, 2),
                -1.12,
                z + rand(-2, 2),
                h * rand(0.32, 1.5),
                h * rand(0.5, 1.3),
                h * 0.8,
                pick(levels[:4]),
                n=7,
            )
    for i, (x, z, w, d) in enumerate(ISLETS):
        for j in range(11):
            s = rand(1.6, 6.6)
            cx = x + rand(-0.53, 0.4) * w
            cz = z + rand(-0.48, 0.52) * d
            blob(bank, cx, 1, cz, s, s * rand(0.5, 1.8), s * 0.76, pick(levels[:4]))
            if j % 2:
                blob(bank, cx, 1 + s * 0.73, cz, s * 0.8, 1.4, s * 0.64, "67a550")
    for i in range(195):
        a = rand(-pi, pi)
        r, s = coast(a)
        d = rand(r - 0.1, max(r, s - 2.2))
        x = cos(a) * d
        z = sin(a) * d
        if abs(z - 14) < 5 and x > 43 or abs(x + 24) < 5 and z > 42:
            continue
        b = rand(0.1, 0.65)
        blob(
            small,
            x,
            sand_height(x, z) - b * 0.42,
            z,
            b,
            b * 0.79,
            b * 0.7,
            pick(("f1bb7c", "de9755", "e8b472", "f8e4ad")),
            n=5,
        )
    bank.emit("Headland basalt", SHORE, kind="rock")
    small.emit("Sea stacks", SHORE, kind="rock")


def village_fence():
    timber = Part()
    glass = Part()
    for axis in (0, 1):
        for side in (-1, 1):
            edge = 50 if axis == 0 else 46
            low, high = (-37, 38) if axis == 0 else (-35, 37)

            def location(t, h):
                return (edge * side, h, t) if axis == 0 else (t, h, side * edge)

            for i, t in enumerate(range(low, high + 1, 3)):
                timber.cyl(location(t, 0.67), 0.145, 1.43, TEAK, 0.124, n=8)
                timber.cyl(location(t, 1.38), 0.169, 0.14, IVORY, n=8)
                timber.cyl(location(t, 0.59), 0.155, 0.16, OAK, n=8)
                if i % 3 == 0:
                    timber.cyl(location(t, 1.5), 0.165, 0.12, STEEL, n=8)
                    glass.cyl(location(t, 1.68), 0.158, 0.27, "ffcc74", n=8)
                    timber.cyl(location(t, 1.85), 0.236, 0.16, INK, 0.085, n=8)
                    light(*location(t, 1.7), 2.38)
                if t < high:
                    timber.line(
                        [location(t, 1.09), location(t + 1.5, 0.88), location(t + 3, 1.09)], 0.054, IVORY
                    )
                    timber.line(
                        [location(t, 0.61), location(t + 1.5, 0.44), location(t + 3, 0.61)],
                        0.038,
                        "edc48a",
                    )
            x, y, z = location((low + high) * 0.5, 0.72)
            solid(x, y, z, 0.27 if not axis else high - low, 1.5, high - low if not axis else 0.27)
    # Match the visible corner barriers to the physical perimeter.
    for x in (-51, 51):
        solid(x, 0.5, 0, 0.5, 2, 95)
        for z in (-42.7, 43.3):
            for j in range(5):
                blob(timber, x, 0.14, z + 2.1 * (j - 2), 0.67, rand(0.8, 1.23), 1.5, "9c968a", n=6)
    for z in (-47, 47):
        solid(0, 0.5, z, 103, 2, 0.5)
        for x in (-43, 44):
            for j in range(6):
                blob(timber, x + 2.45 * (j - 2.5), 0.09, z, 1.65, rand(0.76, 1.24), 0.67, "b3a392", n=6)
    for x, z in [
        # Leave the four diagonal turning paths between the inner roads clear.
        (-5.4, -14.3),
        (5.4, -14.3),
        (-5.4, 14.3),
        (5.4, 14.3),
        (4, 5),
        (-4, -5),
        (34, 4),
        (-35, 4),
        (-34, -32),
        (4, -31),
        (-4, 32),
        (35, 32),
        (36, -31),
        (-36, 32),
    ]:
        post(x, z, 0.148, 4.65)
        timber.cyl((x, 0.24, z), 0.27, 0.48, STEEL, 0.21, n=10, bevel=0.034)
        timber.cyl((x, 2.24, z), 0.114, 4.25, INK, 0.076, n=9)
        timber.cyl((x, 0.7, z), 0.152, 0.11, HONEY, n=12)
        timber.rod((x, 3.58, z), (x + 0.68, 4.26, z), 0.057, INK)
        timber.rod((x, 4.26, z), (x + 0.9, 4.26, z), 0.094, STEEL)
        timber.cyl((x + 0.86, 4.04, z), 0.44, 0.38, TEAL, 0.115, n=12)
        timber.ring((x + 0.86, 3.85, z), 0.412, 0.05, HONEY, n=12)
        glass.ball((x + 0.86, 3.75, z), (0.245, 0.24, 0.245), "ffda90", n=10, steps=5)
        light(x + 0.86, 3.77, z, 4.4)
    for x, z, label in [
        (-9.35, -12.25, "PORTLIGHT"),
        (9.4, -12.25, "GARAGE"),
        (10.85, 12, "BOOKS"),
        (-10.85, 12, "POST"),
        (5.48, -29, "NORTH"),
        (35.65, -4.26, "PIER"),
        (-24.63, -4.19, "PINES"),
        (5.66, 30, "CAMP"),
    ]:
        # Keep the boards outside the lanes. Both approaches see a painted
        # sign, with a physical edge above the separate cylindrical support.
        post(x, z, 0.123, 2.96)
        solid(x, 2.44, z, 3.4, 0.88, 0.274)
        timber.cyl((x, 1.42, z), 0.112, 2.84, CEDAR, n=10)
        timber.cyl((x, 0.216, z), 0.264, 0.385, STEEL, 0.192, n=10, bevel=0.034)
        timber.cyl((x, 0.547, z), 0.137, 0.087, HONEY, n=10)
        timber.box((x, 2.44, z), (3.4, 0.88, 0.17), IVORY, 0.071)
        for side in (-1, 1):
            timber.box((x, 2.44, z + 0.097 * side), (3.22, 0.72, 0.064), TEAL, 0.028)
            timber.label(
                label, (x, 2.44, z + 0.14 * side), 0.39, WHITE, rot=(0, pi if side < 0 else 0, 0)
            )
            for corner in (-1, 1):
                timber.ball(
                    (x + corner * 1.458, 2.44, z + 0.136 * side),
                    (0.043, 0.043, 0.021),
                    HONEY,
                    n=7,
                    steps=4,
                )
        timber.cyl((x, 2.95, z), 0.18, 0.17, CORAL, n=10, bevel=0.028)
    timber.emit("Streetlamps and rope railing", DECOR)
    glass.emit("Lantern glass", DECOR, kind="light")


def pier():
    wood = Part()
    lights = Part()
    flag = Part()

    # A boardwalk and finger piers frame the harbor behind the market.
    def deck(x, z, w, d):
        for j in range(round(d / 0.56)):
            l = round(d / 0.56)
            wood.box(
                (x, 0.02, z + d * ((j + 0.5) / l - 0.5)),
                (w, 0.28, d / l - 0.021),
                pick((CEDAR, OAK, "be7744", "d98e51")),
                0.024,
            )
        for side in (-1, 1):
            for i in range(4):
                px = x + (w * 0.5 - 0.23) * side
                pz = z + (i / 3 - 0.5) * (d - 0.53)
                wood.cyl((px, -1, pz), 0.2, 3.8, TEAK, n=9)
                wood.cyl((px, 0.79, pz), 0.213, 0.28, IVORY, n=9)
                wood.cyl((px, 0.5, pz), 0.219, 0.13, TEAL, n=9)
                if i in (0, 3):
                    lights.ball((px, 1, pz), 0.18, HONEY, n=8, steps=4)
                    light(px, 1, pz, 2.7)

    deck(-24, 54.6, 4.3, 15.9)
    deck(57.2, 12, 12.9, 6.7)
    deck(62.6, 12, 3.6, 31.8)
    deck(68.5, 1.6, 10.4, 2.7)
    deck(68.5, 23.8, 10.4, 2.7)
    for i in range(8):
        x = 63.4 if i < 5 else -25.6
        z = 17 - i * 3 if i < 5 else 50 + (i - 5) * 3.8
        wood.ring((x, 0.38, z), 0.5, 0.141, INK, (0, 0, pi / 2), n=16)
    for x, z in [(59, 9), (60, 9), (59, 10), (62, 24), (62, 23), (-23, 60), (-23, 59), (-24, 59)]:
        wood.box((x, 0.67, z), (0.94, 0.98, 0.95), OAK, 0.055)
        for dx in (-0.28, 0.28):
            wood.box((x + dx, 0.67, z), (0.09, 1, 0.98), IVORY)
    for x, z in [(63, 26), (-25.5, 62), (-34, -28), (-15, 41), (28, 15), (37, -10), (-33, 14)]:
        if abs(x) < 48 and abs(z) < 45:
            post(x, z, 0.092, 5.2)
        wood.cyl((x, 2.58, z), 0.084, 5.16, CEDAR, 0.056, n=8)
        wood.ball((x, 5.22, z), 0.163, HONEY, n=8, steps=5)
        # Many segments let the free edge ripple while the seam remains pinned.
        for i in range(10):
            cols = []
            for k in [i, i + 1]:
                v = k / 10
                cols.append(
                    [
                        flag.point(
                            (
                                x + v * 2.16,
                                5.02 - t * 0.98 - 0.3 * v + 0.14 * t * v,
                                z + 0.11 * sin(5 * v),
                            ),
                            (v, 0.95),
                        )
                        for t in (0, 0.25, 0.75, 1)
                    ]
                )
            for j in range(3):
                flag.face(
                    (cols[0][j], cols[0][j + 1], cols[1][j + 1], cols[1][j]), CORAL if j == 1 else IVORY
                )
    # Catenary festival lights. The festoons sit above all vehicles.
    for a, b in [
        ((63, 26), (63, 1)),
        ((63, 1), (58, 10)),
        ((28, 15), (36, 16)),
        ((-15, 41), (-5, 43)),
        ((-33, 14), (-25, 19)),
    ]:
        x, z = a
        ex, ez = b
        wood.cyl((ex, 2.54, ez), 0.084, 5.08, CEDAR, 0.056, n=8)
        if abs(ex) < 48 and abs(ez) < 45:
            post(ex, ez, 0.09, 5.1)
        pts = []
        for i in range(12):
            t = i / 11
            loc = x + (ex - x) * t, 4.8 - 1.1 * sin(pi * t), z + (ez - z) * t
            pts.append(loc)
            if i in (0, 11):
                continue
            u, h, v = loc
            wood.cyl((u, h - 0.085, v), 0.072, 0.2, INK, n=6)
            hue = (HONEY, WHITE, CORAL, MINT)[i % 4]
            lights.ball((u, h - 0.24, v), (0.14, 0.18, 0.14), hue, n=8, steps=4)
            light(u, h - 0.24, v, 1.98, hue)
        wood.line(pts, 0.035, INK)
    wood.emit("Pier", SHORE, kind="deck")
    lights.emit("Festival lights", SHORE, kind="light")
    flag.emit("Signal flags", SHORE, kind="flag")


templates = {}


def grove():
    def template(species):
        crown = Part()
        trunk = Part()
        if species == "palm":
            prev = (0, 0, 0)
            for j in range(12):
                t = (j + 1) / 12
                pos = (0.5 * t * t, 5.6 * t, 0.17 * t)
                trunk.rod(prev, pos, 0.26 - 0.09 * t, "9e5d36" if j % 2 else OAK, 0.22 - 0.08 * t)
                prev = pos
            for i in range(4):
                a = i * pi * 0.5
                trunk.ball(
                    (0.5 + 0.3 * cos(a), 5.38 + 0.13 * cos(i), 0.17 + 0.3 * sin(a)),
                    (0.225, 0.31, 0.214),
                    CEDAR,
                    n=8,
                    steps=5,
                )
            for i in range(13):
                a = 2.4 * i
                length = rand(2.68, 3.78) if i < 9 else rand(1.75, 2.7)
                rise = rand(0.59, 1.08) + (i >= 8) * 1.1
                sag = rand(1.18, 2.9)
                hue = pick(("36a870", "60b449", "1c8955", "95cf51", "109269"))
                # Creased fronds, split tips and crescent profile.
                previous = None
                for j in range(10):
                    t = j / 9
                    dist = t * length
                    y = 5.64 + rise * sin(pi * t * 0.75) - sag * t * t
                    width = 0.048 + 0.58 * sin(t * pi) ** 0.68
                    nodes = []
                    for k in (-1, 0, 1):
                        u = width * k * (0.74 if j in (4, 7) else 1)
                        v = dist + 0.12 * abs(u)
                        nodes.append(
                            crown.point(
                                (
                                    0.5 + v * cos(a) - u * sin(a),
                                    y - 0.43 * abs(u),
                                    0.17 + v * sin(a) + u * cos(a),
                                ),
                                (0.35 + 0.81 * t * t, t),
                            )
                        )
                    if previous:
                        for k in (0, 1):
                            crown.face(
                                (previous[k], previous[k + 1], nodes[k + 1], nodes[k]),
                                hue if k == 1 else mix(hue, "ffd75f", 0.14),
                            )
                    previous = nodes
        elif species == "pine":
            trunk.cyl((0, 1.43, 0), 0.262, 2.86, TEAK, 0.148, n=9)
            for i in range(4):
                offset = i * 0.92
                width = 1.72 - i * 0.3
                bottom = 1.13 + offset
                for layer_index, (r, dy) in enumerate(
                    [(1, 0), (0.9, 0.22), (0.43, 1.32), (0.042, 2.22)]
                ):
                    nodes = []
                    for j in range(14):
                        a = tau * j / 14 + i * 1.62
                        length = r * width * (1 - 0.18 * (j % 2))
                        y = bottom + dy + 0.23 * (j % 2) * r
                        nodes.append(
                            crown.point((length * cos(a), y, length * sin(a)), (y * y * 0.021, 0.14 * r))
                        )
                    if layer_index == 0:
                        crown.face(nodes, "10644d")
                    else:
                        for j in range(14):
                            k = (j + 1) % 14
                            color = ["187357", "258857", "419954", "64ae50"][i]
                            if layer_index == 1:
                                color = mix(color, INK, 0.16)
                            crown.face(
                                (previous[j], nodes[j], nodes[k], previous[k]),
                                color if j % 2 else mix(color, IVORY, 0.09),
                            )
                    previous = nodes
                crown.face(nodes[::-1], LEAF)
        else:
            blossom = species == "sakura"
            trunk.cyl((0, 1.22, 0), 0.32, 2.55, TEAK, 0.19, n=9)
            for i in range(6):
                a = i * 2.39
                x, z = (1.2 * cos(a), 1.2 * sin(a)) if i else (0, 0)
                h = rand(2.88, 3.65) if i else 4.38
                trunk.rod((0, 1.34, 0), (x, h - 0.2, z), 0.152, TEAK, 0.08)
                col = (
                    pick(("fa9092", "ffb4aa", "fc9ba4", "fdd0ba"))
                    if blossom
                    else pick(("28885e", "6aaf44", "9ac346", "4a9f37"))
                )
                blob(crown, x, h, z, 1.64 if i else 2, 1.49, 1.5, col, n=8)
                if blossom:
                    for j in range(5):
                        v = a + rand(-1.1, 1.1)
                        blob(
                            crown,
                            x + 1.23 * cos(v),
                            h + rand(-0.52, 0.8),
                            z + 1.23 * sin(v),
                            0.43,
                            0.36,
                            0.43,
                            pick(("ffdfd0", "ff9da4", "ffbf9a")),
                            n=5,
                        )
                else:
                    for j in range(4):
                        v = a + rand(-1.1, 1.1)
                        crown.ball(
                            (x + 1.34 * cos(v), h + rand(-0.46, 0.42), z + 1.34 * sin(v)),
                            0.177,
                            pick((CORAL, HONEY)),
                            n=6,
                            steps=4,
                        )
            # Branch collars move less than exposed blossom and fruit. Weight by
            # position so shared points on a cluster always deform together.
            for k, (x, y, z) in enumerate(crown.points):
                reach = min(1.0, hypot(x, z) / 2.65)
                tip = min(1.0, max(0.0, (y - 1.71) / 4.2))
                crown.weights[k] = (0.06 + 0.423 * tip + 0.235 * reach**2, 0.054 + 0.237 * reach)
        return trunk.mesh(species + "Wood"), crown.mesh(species + "Leaves", "canopy")

    templates.update({k: template(k) for k in ("pine", "palm", "sakura", "orange")})
    pads = Part()

    def tree(kind, x, z, s=1, y=0.022, collide=True):
        angle = rand(-pi, pi)
        for mesh, k in zip(templates[kind], ("wood", "canopy")):
            link(kind + "-" + k, mesh, WOODS, (x, y, z), angle, s, finish=k, instance=mesh.name)
        count(kind)
        if not collide:
            return
        patch(pads, x, z, 1.57 * s, 1.32 * s, pick(("65a459", "5f9e4a", "77ae4e")), 0.05, n=13)
        post(x, z, (0.34 if kind != "palm" else 0.275) * s, (5 if kind == "palm" else 2.65) * s)
        if kind == "pine":
            for j in range(4):
                w = (1.79 - 0.29 * j) * s * 2
                solid(x, (2.24 + 0.92 * j) * s, z, w, 2.22 * s, w, "cone", topRadius=0.16 * s)
        elif kind == "palm":
            post(
                x + 0.35 * s * sin(angle + 0.95),
                z + 0.35 * s * cos(angle + 0.95),
                0.36 * s,
                2.6 * s,
                2.95 * s,
            )
        else:
            post(x, z, 1.74 * s, 1.85 * s, 2.03 * s)
            post(x, z, 2.27 * s, 1.74 * s, 3.47 * s)

    for x, z, s in [
        (-10, -8, 0.96),
        (-7, -10, 0.78),
        (-11.8, -10, 0.73),
        (10, -8, 0.86),
        (8, -11, 0.65),
        (12, -10, 0.94),
        (9, 9, 0.97),
        (11, 8, 0.73),
        (7.2, 12, 0.6),
        (-46, -20, 1.36),
        (-46, -28, 1.42),
        (-34, -12, 1.23),
        (-30, -16, 1.14),
        (-46, 14, 1.36),
        (-45, 22, 1.26),
        (-32, 28, 1.3),
        (-29, 30, 0.83),
        (-34, 22, 1.05),
        (-30, -21, 0.87),
        (-34, -19, 1.15),
        (-36, 9, 0.94),
        (-33, -8, 0.74),
        (-30, 9, 0.8),
        (-26, -31, 0.94),
        (-35, -30, 0.7),
        (-13, -25, 0.79),
        (-26, -11, 1.28),
        (-12, 29, 0.87),
        (-30.1, 31.1, 0.91),
        (12, 26, 0.8),
        (21.35, 31.32, 0.67),
        (33, 26, 1.06),
        (34.6, 27, 0.64),
        (32, 15, 0.78),
        (31.8, -19.5, 1.04),
        (12, -27, 0.69),
        (10, -29, 0.86),
    ]:
        tree("pine", x, z, s)
    for x, z, s in [
        (-10.2, 9, 0.84),
        (-7, 11, 0.63),
        (-28, 7, 0.89),
        (-33, 18, 1.28),
        (26, -9, 1.04),
        (-8, -30, 0.89),
        (-21, 30, 0.77),
        (34, -13, 1.13),
        (31, -11, 0.73),
        (-20, -29, 0.94),
    ]:
        tree("sakura", x, z, s)
    for x, z, s in [
        (-28, -7, 0.83),
        (-28, 13, 0.7),
        (29, 6, 0.82),
        (-6, 27, 0.94),
        (-9, 25, 0.76),
        (6, -24, 0.8),
        (8, -22, 0.69),
        (30, -5, 0.78),
        (-30, -6, 0.84),
        (-35, 13, 0.75),
    ]:
        tree("orange", x, z, s)
    for x, z, s in [
        (-44, 40, 1.15),
        (-36, 42, 1.02),
        (43, 41, 1.03),
        (46, -35, 1.1),
        (46, -25, 1.2),
        (-23, -43, 1.12),
        (5, -43, 1.24),
        (30, -42, 0.9),
        (26, 42, 1.15),
        (34, 43, 1.24),
        (46, 5, 1.04),
        (47, 23, 0.89),
        (27, 14, 0.78),
        (-26, 43, 0.77),
        (-21, 42, 0.97),
        (13, -43, 1.04),
        (45, -21, 0.94),
        (36, -19, 0.78),
        (35, 25, 0.76),
        (45, 29, 1.14),
    ]:
        tree("palm", x, z, s)
    for i in range(74):
        a = rand(-pi, pi)
        r, s = coast(a)
        x = cos(a) * (r + 1.1)
        z = sin(a) * (r + 1.1)
        if (
            s - r < 4.5
            or abs(x) < 52
            and abs(z) < 48
            or (x > 35 and -7 < z < 30)
            or (abs(x + 24) < 7 and z > 45)
            or abs(a + 2.2) < 0.22
        ):
            continue
        if x < -20 and z < 0:
            tree("pine", x, z, rand(1, 1.76), -0.17, False)
        elif z > 0 or x > 0:
            tree("palm", x, z, rand(0.82, 1.23), -0.22, False)
    for cx, cz, w, d in ISLETS:
        for i in range(5):
            tree(
                "palm" if i < 3 else "pine",
                cx + rand(-8, 9),
                cz + rand(-6, 5),
                rand(0.92, 1.45),
                0.77,
                False,
            )
    pads.emit("Tree wells", WOODS, kind="grass")


def herbs():
    # Each tuft has individual two-tone blades, moving from their roots.
    tuft = Part()
    for i in range(11):
        a = i * 2.4
        x = rand(0, 0.36) * cos(a)
        z = rand(0, 0.36) * sin(a)
        h = rand(0.21, 0.55)
        color = pick(("82c443", "44893d", "75b538", "93cf58", "c2d844"))
        right, left = cos(a) * 0.094, sin(a) * 0.094
        v = [
            tuft.point(p, f)
            for p, f in [
                ((x + right, 0, z + left), (0, 0)),
                ((x - right, 0, z - left), (0, 0)),
                ((x - right * 0.65 - left, 0.62 * h, z - left * 0.65 + right), (0.13, 0.28)),
                ((x - left * 2.4, h, z + right * 2.4), (0.42, 0.52)),
                ((x + right * 0.65 - left, 0.62 * h, z + left * 0.65 + right), (0.13, 0.28)),
            ]
        ]
        tuft.face([v[j] for j in (0, 1, 2, 4)], mix(color, "247744", 0.26))
        tuft.face([v[j] for j in (4, 2, 3)], color)
    meadow = tuft.mesh("Bentgrass", "herb")
    blooms = []
    for i, hue in enumerate(("ffae31", "fff3c4", "f67477", "bb99ee")):
        bouquet = Part()
        for k in range(5):
            a = 2.4 * k
            x = 0.42 * cos(a)
            z = 0.42 * sin(a)
            h = rand(0.32, 0.66)
            bouquet.flex = (0.14, 0.25)
            bouquet.rod((x, 0, z), (x, h, z), 0.023, "3e853c", n=4)
            bouquet.flex = (0.31, 0.36)
            for j in range(5):
                v = 0.4 + k + j * tau / 5
                b = x + 0.11 * cos(v)
                d = z + 0.11 * sin(v)
                bouquet.poly(
                    [
                        (x, h, z),
                        (b + 0.085 * sin(v), h + 0.05, d - 0.085 * cos(v)),
                        (b + 0.08 * cos(v), h + 0.08, d + 0.08 * sin(v)),
                        (b - 0.085 * sin(v), h + 0.05, d + 0.085 * cos(v)),
                    ],
                    hue,
                    True,
                )
            bouquet.cyl((x, h + 0.045, z), 0.077, 0.07, HONEY, n=5)
        for k, (x, y, z) in enumerate(bouquet.points):
            bouquet.weights[k] = (0.62 * y, 0.68 * y)
        blooms.append(bouquet.mesh("Buds" + str(i), "herb"))
    shrubs = []
    for j, hue in enumerate(("238651", "58a635", "34764b", "77b640")):
        hedge = Part()
        for a in range(5):
            hedge.flex = (0.17, 0.18)
            blob(
                hedge,
                0.46 * cos(a * 1.25),
                0.34,
                0.47 * sin(a * 1.25),
                0.68,
                rand(0.55, 0.93),
                0.69,
                hue,
                0.08,
                6,
            )
        for i, (x, y, z) in enumerate(hedge.points):
            hedge.weights[i] = (0.23 * max(y, 0), 0.16)
        shrubs.append(hedge.mesh("Hedge" + str(j), "herb"))

    def plant(mesh, x, z, scale=1):
        angle = rand(-pi, pi)
        # Leave a clear tread on steps and porches, including wind deflection.
        for cx, cz, w, d in [
            (-25, -22.3, 3.67, 4.67),
            (-25, 23.5, 5, 5.23),
            (25, 23.5, 5, 5.17),
            (-9, -24, 3.1, 3.16),
            (24, -24.33, 4.7, 4.4),
            (31, 31, 2.66, 2.76),
            (29, 10, 2.57, 2.34),
            (32, -27, 2.61, 2.38),
            (17.7, -29, 2.82, 2.82),
            (-8, 6, 1.71, 1.19),
            (8, -6, 1.71, 1.19),
            (-7, 40, 1.21, 1.21),
            (34, 29, 1.21, 1.21),
        ]:
            if abs(x - cx) < w and abs(z - cz) < d:
                return
        if abs(x + 30) < 5.6 and abs(z + 28) < 4.37:
            return
        count("grass" if mesh == meadow else "flowers" if mesh in blooms else "bushes")
        link(mesh.name, mesh, WOODS, (x, 0.04, z), angle, scale, instance=mesh.name, finish="herb")

    for i in range(1540):
        x = rand(-47.3, 47.3)
        z = rand(-44, 44)
        u, v = abs(x), abs(z)
        if min(u, abs(u - 40), v, abs(v - 36)) < 3.7:
            continue
        if abs(u - 18) < 3.63 and v < 22 or abs(v - 18) < 3.72 and u < 22:
            continue
        if x < -23 and z < -21:
            continue
        if abs(x - 24) < 5.3 and abs(z + 25) < 6.2 or abs(u - 25) < 5.2 and abs(z - 23) < 6:
            continue
        if abs(z - 40) < 3.2 and abs(u - 12) < 4:
            continue
        plant(meadow, x, z, rand(0.4, 1.17))
    for x, z in [
        (-33, 22),
        (-31, 30),
        (-34, 9),
        (-36, -17),
        (-44, -30),
        (-27, -8),
        (-26, 14),
        (-22, 28),
        (-13, 29),
        (-8, -27),
        (33, -13),
        (32, 28),
        (34, 10),
        (8, 29),
        (31, -18),
        (-27, -21),
        (8, 9),
        (10, -9),
        (-9, -8),
        (-8, 11),
        (30, 41),
        (8, -25),
        (-26, 43),
    ]:
        for i in range(9):
            px = x + rand(-2.7, 2.7)
            pz = z + rand(-2.5, 2.5)
            plant(pick(shrubs), px, pz, rand(0.49, 1.08))
        for i in range(5):
            plant(pick(blooms), x + rand(-3, 3), z + rand(-3, 3), rand(0.6, 1))
    for x, z in [(-12, -30), (6, -30), (23, -31), (-26, -42), (4, 41), (21, 42)]:
        for i in range(7):
            for j in range(3):
                plant(blooms[(i // 4 + j // 2) % 4], x + i * 1.07, z + j * 0.8, rand(0.62, 0.98))


def pond():
    edge = Part()
    pool = Part()
    patch(pool, -30, -28, 5.68, 4.25, "42c4ad", 0.092, 42, 0.09)
    for i in range(38):
        a = tau * i / 38
        r = 1 + 0.09 * sin(3 * a + 0.6) + 0.04 * cos(5 * a)
        x = -30 + r * 5.78 * cos(a)
        z = -28 + r * 4.3 * sin(a)
        s = rand(0.41, 0.72)
        blob(
            edge, x, 0.16, z, s, s * 0.64, s * 0.78, pick(("dfbd8c", "a5a394", "cbaf81", "f5d4a1")), n=6
        )
        if i % 3 == 0:
            post(x, z, s * 0.9, s * 0.98)
        if i % 4 == 0:
            for j in range(4):
                px = x + rand(-0.24, 0.24)
                pz = z + rand(-0.25, 0.25)
                h = rand(0.61, 1.4)
                edge.cyl((px, h / 2, pz), 0.03, h, "69a344", n=5)
                edge.cyl((px, h, pz), 0.07, 0.4, CEDAR, n=6)
    for i in range(15):
        x = -30 + rand(-3.8, 3.8)
        z = -28 + rand(-2.4, 2.4)
        patch(edge, x, z, 0.47, 0.43, "56a043", 0.14 + rand(0, 0.018), 12)
        if i % 3 == 0:
            for k in range(7):
                a = tau * k / 7
                edge.ball(
                    (x + 0.16 * cos(a), 0.22, z + 0.16 * sin(a)), (0.11, 0.17, 0.108), PINK, n=6, steps=4
                )
            edge.ball((x, 0.31, z), 0.105, HONEY, n=8, steps=5)
    pool.emit("Lagoon", NATURAL, kind="pond")
    edge.emit("Lilies and stepping stones", WOODS)


def falls():
    """Two basalt shelves hold a stream above the northwestern tide pools."""
    rim = Part()
    stream = Part()
    arch = Part()
    grove = Part()
    # Local downhill direction is +Z. The mouth reaches the sea beyond the dunes.
    shades = ["45586a", "586e76", "7b8884", "85918c", "a9acab"]
    for i in range(-5, 6):
        for j in range(4):
            x = i * 2.19 + rand(-0.3, 0.3)
            z = -6.3 + j * 3.568 + rand(-0.28, 0.28)
            height = 10.49 - abs(i) * 0.791 - max(j - 1, 0) * 2.93 + rand(-0.63, 0.43)
            if abs(i) <= 1 and j >= 2:
                height = 5.01 if j == 2 else 1.18
            if abs(i) <= 1 and j == 1:
                height = 8.48
            height = max(0.42, height)
            r = rand(1.86, 2.593)
            rim.loft(
                (x, 0, z),
                [
                    (-2, r * 1.287, r * 1.39),
                    (0.04, r * 1.19, r * 1.29),
                    (height * 0.68, r * 1.041, r * 1.21),
                    (height - 0.33, r * 0.965, r * 0.87),
                    (height, r * 0.734, r * 0.863),
                ],
                shades[i % 2 : i % 2 + 4],
                7,
                theta=rand(0, 0.3),
            )
            if abs(i) >= 2 or j == 0:
                blob(
                    grove,
                    x,
                    height,
                    z,
                    r * 0.883,
                    0.626,
                    r * 0.87,
                    pick(("438b50", "61a750", "79aa43")),
                    n=9,
                )
                if (i * 4 + j) % 3:
                    h = rand(1, 3.6)
                    a = rand(0.52, 0.991)
                    grove.cyl((x, height + h * 0.36, z), 0.167, h * 0.711, TEAK, n=7)
                    for k in range(3):
                        grove.cyl(
                            (x, height + h * (0.582 + 0.207 * k), z),
                            a * (1.241 - 0.18 * k),
                            h * 0.78,
                            ["176549", "278754", "63ab53"][k],
                            0.047,
                            n=9,
                        )
    for j in range(16):
        d = -1 if j % 2 else 1
        x = rand(2.9, 5.16) * d
        z = rand(2.58, 12.81)
        radius = rand(0.692, 2.26)
        if z < 6:
            radius *= 1.36
        blob(
            rim,
            x,
            0.28 + max(0, 4 - z),
            z,
            radius,
            radius * rand(0.78, 1.64),
            radius * 0.76,
            pick(shades),
            n=7,
        )
    for i in range(23):
        a = tau * i / 23
        blob(
            rim,
            6.462 * cos(a),
            -0.62,
            11.34 + 3.872 * sin(a),
            rand(0.51, 1.78),
            rand(0.48, 1.157),
            rand(0.7, 1.83),
            pick(shades),
            n=8,
        )
    for h, z, w, d in [
        (8.91, -2.676, 2.826, 2.22),
        (5.393, 1.41, 3.445, 2.177),
        (1.62, 5.161, 3.87, 2.345),
        (-0.166, 10.17, 4.69, 3.81),
    ]:
        # Exposed basalt lips, with a notch carved away where the water falls.
        rim.loft(
            (0, 0, z),
            [(-1.94, w * 1.17, d * 1.26), (h - 0.678, w * 1.09, d * 1.17), (h - 0.129, w, d)],
            ["516675", "708487", "9cb1b0"],
            n=13,
        )
        stream.loft(
            (0, 0, z),
            [(h - 0.156, w, d), (h - 0.053, w * 0.976, d * 0.962), (h, w * 0.947, d * 0.93)],
            ["108b9c", "1bafbe", "29bfc4"],
            n=24,
        )
        for k in range(17):
            a = k * tau / 17
            if sin(a) > 0.21 and abs(cos(a)) < 0.813:
                continue
            r = rand(0.376, 0.873)
            cx, cz = w * 0.992 * cos(a), z + d * 0.944 * sin(a)
            blob(rim, cx, h - 0.337, cz, r * 1.29, r * 1.164, r, pick(shades), n=7)
            if k % 2:
                blob(
                    grove,
                    cx,
                    h - 0.301 + r,
                    cz,
                    r * 0.913,
                    0.29 * r,
                    r * 0.839,
                    pick(("509440", "65ba43")),
                    n=7,
                )
        # A partial foam line around each pool.
        for j in range(16):
            a = j * 2.39
            stream.ball(
                (w * 0.821 * cos(a), h + 0.011, z + d * 0.796 * sin(a)),
                (0.243, 0.051, 0.257),
                "bcfff5",
                n=7,
                steps=4,
            )
    spray = []
    for j, (start, y, end, bottom, w) in enumerate(
        [
            (-1.805, 8.932, 1.574, 5.316, 2.372),
            (2.48, 5.415, 5.683, 1.58, 2.921),
            (6.551, 1.643, 10.317, -0.172, 3.17),
            (12.72, -0.128, 15.61, -1.27, 3.47),
        ]
    ):
        spray.append([0, bottom, end, w])
        for k in range(19):
            prev = None
            for h in range(13):
                v = h / 12
                row = []
                for m in (k, k + 1):
                    u = (m / 19 - 0.5) * w * 1.68
                    x = (
                        u * (0.938 + 0.261 * v)
                        + 0.24 * sin(j * 2.43)
                        + 0.091 * sin(4.91 * u + v * 5.34) * v
                    )
                    z = start + (end - start) * (1 - (1 - v) ** 1.5)
                    level = (
                        y + (bottom - y) * v**2.46 + 0.031 * cos(3 * u + v) + 0.087 * sin(4.81 * u) * v
                    )
                    row.append(stream.point((x, level, z), (v + j, u)))
                if prev:
                    hue = ("66e9eb", "48e0e9", "f8fff7", "2dcad8", "76e3ec", "45d4db", "dbfffe")[k % 7]
                    stream.face((prev[0], row[0], row[1], prev[1]), hue)
                prev = row
        for k in range(24):
            a = k * 2.44
            s = rand(0.098, 0.379)
            stream.ball(
                (w * 0.759 * cos(a), bottom + s * 0.38, end + sin(a) * 0.486),
                (s, s * rand(0.67, 1.18), s * 0.923),
                pick((WHITE, "eefffb", "aff4f1")),
                n=9,
                steps=5,
            )
    # Arch of columnar basalt and hanging strands at the mouth.
    for i in range(13):
        a = pi * i / 12
        x = 7.849 * cos(a) + 14
        z = 12 + 0.927 * cos(a)
        y = 7.631 * sin(a) - 0.35
        r = 2.144 + 1.447 * (1 - sin(a))
        blob(arch, x, y, z, r, r * 1.182, r * 0.991, shades[i % 3 + 1], 0.113, n=8)
        if i in range(2, 11):
            blob(grove, x, y + r * 0.916, z, r * 0.849, 0.677, r * 0.814, "5a9942", n=8)
            for j in range(3):
                leaf = rand(1.3, 2.963)
                xx = x + rand(-1.226, 1.255)
                grove.rod(
                    (xx, y + r * 0.869, z + r * 0.651),
                    (xx, y + r * 0.869 - leaf, z + r * 0.861),
                    0.185,
                    LEAF,
                    0.038,
                    n=6,
                )
    for i in range(18):
        x = 14 + pick((-1, 1)) * rand(6.31, 12.22)
        z = rand(11, 19)
        blob(rim, x, -1, z, rand(0.68, 2.279), rand(0.591, 3.471), rand(0.764, 1.935), pick(shades), n=7)
    for p, name, kind in [
        (arch, "Basalt sea arch", "rock"),
        (rim, "Cascade outcrop", "rock"),
        (grove, "Headland garden", "enamel"),
        (stream, "Cascade", "cascade"),
    ]:
        obj = p.emit(name, SHORE, (-40, 0, -57), kind=kind, angle=-2.575)
        if p is stream:
            obj["spray"] = [value for origin in spray for value in origin]
