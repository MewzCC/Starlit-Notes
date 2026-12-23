"""Loose objects, beach camp, sail loft and coastal wildlife."""

from math import pi, tau, sin, cos
from geometry import (
    Part,
    WHITE,
    IVORY,
    INK,
    STEEL,
    CEDAR,
    OAK,
    TEAK,
    HONEY,
    CORAL,
    BLUE,
    MINT,
    TEAL,
    LEAF,
    GLASS,
    PINK,
    ZERO,
    light,
    solid,
    post,
    link,
    count,
)
from terrain import DECOR, SHORE, blob, pick, rand, sand_height, depth
from rover import board

FACE = (pi / 2, 0, 0)
SIDE = (0, 0, pi / 2)
HARBOR = "07 • The flotilla"


def movable(s, name, index, coords, size, mass, parts=None):
    obj = s.emit("Loose" + str(index) + "-" + name, DECOR, coords, prop=name)
    collider = solid(*coords, *size, dynamic=True, mass=mass, node=obj.name)
    if parts:
        collider["parts"] = parts


def outdoor():
    for i, (x, z) in enumerate([(-6, 17), (6, -17), (17, 6), (-17, -6)]):
        p = Part()
        p.cyl((0, 0.06, 0), 0.45, 0.12, INK, n=12, bevel=0.023)
        p.loft(
            ZERO,
            [(0.102, 0.35), (0.474, 0.236), (0.68, 0.171), (0.858, 0.116), (0.967, 0.082), (1.2, 0.013)],
            [CORAL, IVORY, CORAL, IVORY, CORAL],
            n=12,
        )
        p.ring((0, 0.133, 0), 0.34, 0.024, CORAL, n=12, k=4)
        movable(p, "traffic-cone", i, (x, 0.14, z), (0.9, 1.2, 0.9), 0.06)
    for i, (x, z) in enumerate([(-8, 6), (8, -6)]):
        p = Part()
        for j in range(4):
            p.box((0, 0.65, 0.321 * (j - 1.5)), (2.7, 0.18, 0.301), OAK if j % 2 else CEDAR, 0.02)
            for dx in (-1, 1):
                p.cyl((dx, 0.742, 0.321 * (j - 1.5)), 0.038, 0.013, INK, n=8)
        parts = [dict(x=0, y=0.65, z=0, w=2.7, h=0.18, d=1.3)]
        for dx in (-1, 1):
            p.box((dx, 0.3, 0), (0.148, 0.6, 0.8), INK, 0.031)
            p.box((dx, 0.062, 0), (0.24, 0.115, 0.94), TEAL, 0.035)
            parts.append(dict(x=dx, y=0.3, z=0, w=0.18, h=0.6, d=0.88))
        movable(p, "bench", i, (x, 0.05, z), (2.7, 0.74, 1.3), 1.1, parts)
    for i, (x, z) in enumerate([(-12, 5), (12, -5), (-12, -5), (12, 5)]):
        p = Part()
        p.loft(
            ZERO,
            [
                (0, 0.465),
                (0.078, 0.502),
                (0.481, 0.614),
                (0.563, 0.692),
                (0.78, 0.69),
                (0.8, 0.604),
                (0.72, 0.599),
            ],
            [TEAK, "c6633b", OAK, IVORY, "cf713e", TEAK],
            n=14,
        )
        p.cyl((0, 0.718, 0), 0.6, 0.04, "73422e", n=14)
        for j in range(7):
            a = j * tau / 7
            dx = 0.357 * cos(a)
            dz = 0.357 * sin(a)
            h = rand(1, 1.42)
            p.rod((dx * 0.5, 0.679, dz * 0.5), (dx, h, dz), 0.028, LEAF, n=5)
            p.ball((dx, h, dz), 0.144, pick((HONEY, WHITE, CORAL, PINK)), n=7, steps=5)
            p.ball(
                (1.2 * dx, 0.906, 1.2 * dz),
                (0.093, 0.237, 0.111),
                LEAF,
                (-0.96, -a - 0.96, 0),
                n=7,
                steps=4,
            )
        movable(
            p,
            "flower-pot",
            i,
            (x, 0.05, z),
            (1.38, 0.8, 1.38),
            0.8,
            [dict(x=0, y=0.4, z=0, w=1.38, h=0.8, d=1.38, shape="cylinder")],
        )
    for i in range(7):
        p = Part()
        p.box(ZERO, (0.973, 0.972, 0.973), CEDAR, 0.042)
        for d in (-1, 1):
            p.box((d * 0.315, 0, 0), (0.094, 1, 1), IVORY, 0.013)
            p.box((0, d * 0.342, 0), (1, 0.078, 1), OAK, 0.012)
            p.box((0, 0, d * 0.489), (0.291, 0.268, 0.019), CORAL, 0.008)
            p.box((0, 0, d * 0.5), (0.183, 0.057, 0.013), IVORY)
        movable(p, "crate", i, (7 + (i % 3) * 1.1, 0.55, 23 + (i // 3) * 1.1), (1, 1, 1), 0.4)


def parasol(color):
    p = Part()
    p.cyl((0, 1.89, 0), 0.081, 4.54, OAK, 0.071, n=10)
    p.cyl((0, 0.48, 0), 0.106, 0.71, TEAK, n=10)
    p.ball((0, 4.212, 0), 0.151, HONEY)
    for i in range(12):
        a = i * tau / 12
        b = (i + 1) * tau / 12
        c = IVORY if i % 2 else color
        p.rod((0, 3.31, 0), (2.128 * cos(a), 3.497, 2.128 * sin(a)), 0.027, CEDAR, n=5)
        prev = None
        for r, y, bend in [
            (0.032, 4.15, 0),
            (1.1, 3.984, 0.042),
            (2.146, 3.527, 0.065),
            (2.18, 3.271, -0.121),
        ]:
            strip = [
                p.point((r * cos(a + (b - a) * t), y + bend * sin(t * pi), r * sin(a + (b - a) * t)))
                for t in (0, 0.5, 1)
            ]
            if prev:
                for j in range(2):
                    p.face((prev[j], prev[j + 1], strip[j + 1], strip[j]), c)
            prev = strip
    return p


def deckchair(color):
    p = Part()
    for d in (-1, 1):
        x = d * 0.602
        p.box((x, 0.076, 0.06), (0.085, 0.131, 2.66), TEAK, 0.025)
        p.box((x, 0.366, -0.921), (0.085, 0.116, 1.127), OAK, 0.021, (0.546, 0, 0))
    for j in range(9):
        x = (j - 4) * 0.127
        c = IVORY if j % 2 else color
        p.box((x, 0.123, 0.531), (0.126, 0.074, 1.938), c, 0.012)
        p.box((x, 0.382, -0.899), (0.126, 0.066, 1.12), c, 0.012, (0.546, 0, 0))
    p.box((0, 0.649, -1.155), (0.934, 0.184, 0.306), IVORY, 0.08, (0.547, 0, 0), steps=2)
    return p


def beach():
    s = Part()
    for i, (x, z, c) in enumerate([(-45, 31, CORAL), (46, 33, HONEY), (-46, -35, MINT)]):
        s.join(parasol(c), (x, 0, z))
        post(x, z, 0.086, 4.33)
        dx = -0.932 if x > 0 else 0.932
        movable(
            deckchair(c),
            "beach-chair",
            i,
            (x + dx, 0.08, z + 1),
            (1.3, 0.76, 3),
            0.35,
            [
                dict(x=0, y=0.079, z=0.023, w=1.28, h=0.158, d=2.933),
                dict(x=0, y=0.366, z=-0.966, w=1.28, h=0.567, d=0.98),
            ],
        )
    for i, (x, z, c, a) in enumerate(
        [
            (28, 54, CORAL, 0.39),
            (35, 52, TEAL, 0.48),
            (16, 49, HONEY, 0.135),
            (-40, 49, BLUE, -0.47),
            (53, 34, CORAL, 0.87),
            (51.36, -18, TEAL, 1.52),
            (-6, 49, MINT, 0.11),
        ]
    ):
        group = Part()
        group.join(parasol(c))
        for d in (-1, 1):
            group.join(deckchair(c if d == 1 else HONEY), (1.12 * d, 0.062, 1.16), (0, d * 0.091, 0))
        group.cyl((0, 0.206, 1), 0.075, 0.56, TEAK, n=9)
        group.cyl((0, 0.504, 1), 0.393, 0.094, IVORY, n=12)
        group.cyl((0.112, 0.686, 1), 0.115, 0.277, CORAL, 0.134, n=9)
        group.rod((0.112, 0.739, 1), (0.185, 1.006, 1), 0.018, WHITE)
        group.box((2.48, 0.337, 1.138), (1.136, 0.752, 0.764), TEAL, 0.061)
        group.box((2.48, 0.714, 1.138), (1.16, 0.115, 0.803), IVORY, 0.044)
        # Fit the loungers to the slope of this particular beach.
        y = sand_height(x, z)
        pitch = (sand_height(x, z - 1) - sand_height(x, z + 1)) * 0.5
        roll = (sand_height(x + 1, z) - sand_height(x - 1, z)) * 0.5
        s.join(
            group, (x, y + 0.014, z), (pitch * cos(a) - roll * sin(a), a, pitch * sin(a) + roll * cos(a))
        )
    for i, (x, z, a) in enumerate([(20, 48, -0.35), (31, 51, 0.29), (52, 19, 0.88), (-44, 47, -0.63)]):
        rack = Part()
        for d in (-1, 1):
            rack.cyl((d * 1.54, 1.079, 0), 0.081, 2.52, OAK, n=8)
        rack.box((0, 1.379, 0), (3.16, 0.151, 0.121), CEDAR, 0.035)
        for j in range(3):
            rack.join(
                board([MINT, HONEY, CORAL][j], WHITE),
                ((j - 1) * 0.969, 1.349, 0.274),
                (-1.762, 0, (j - 1) * 0.066),
                1.27,
            )
        s.join(rack, (x, sand_height(x, z), z), (0, a, 0))
    # A line of stepping stones and starfish collects along the low-tide mark.
    for j in range(14):
        a = rand(0, tau)
        x = rand(24, 41)
        z = rand(54, 57)
        y = sand_height(x, z)
        tint = ["fe8947", "f97547", "fd9948"][j % 3]
        s.ball((x, y + 0.057, z), (0.151, 0.109, 0.151), tint, n=9, steps=5)
        for k in range(5):
            v = a + k * tau / 5
            dx = 0.413 * cos(v)
            dz = 0.413 * sin(v)
            tip = sand_height(x + dx, z + dz)
            s.rod((x, y + 0.067, z), (x + dx, tip + 0.012, z + dz), 0.091, tint, 0.018, n=6)
            s.ball(
                (x + dx * 0.35, y + 0.153 + (tip - y) * 0.35, z + dz * 0.35),
                0.026,
                "ffd395",
                n=5,
                steps=3,
            )
    s.emit("Sun club", SHORE)
    wood = Part()
    for i, (x, z) in enumerate([(-7, 40), (18, 41), (34, 29)]):
        fire = Part()
        for j in range(11):
            a = j * tau / 11
            blob(
                wood,
                x + 1.015 * cos(a),
                0.176,
                z + 1.015 * sin(a),
                0.312,
                0.224,
                0.328,
                pick((STEEL, "8a8587", "988a82")),
                n=6,
            )
        post(x, z, 1.16, 0.375)
        for j in range(5):
            a = j * 1.267
            wood.rod(
                (x + 0.86 * cos(a), 0.193, z + 0.86 * sin(a)),
                (x - 0.469 * cos(a), 0.572, z - 0.469 * sin(a)),
                0.149,
                TEAK,
                n=9,
            )
            fire.loft(
                (0.33 * cos(a), 0.407, 0.33 * sin(a)),
                [
                    (0, 0.202),
                    (0.44, 0.217),
                    (0.736, 0.114, 0.134, 0.053, 0.053),
                    (rand(0.942, 1.41), 0.012, 0.011, 0.139, -0.053),
                ],
                ["ff752e", "ffba42", "ffdf78"],
                n=8,
            )
        fire.ball((0, 0.762, 0), (0.344, 0.44, 0.338), WHITE)
        fire.emit("Campfire" + str(i), DECOR, (x, 0, z), "flame")
        light(x, 0.951, z, 5.4, "ff8133")
    wood.emit("Fire pits", DECOR)


def lifering(p, c, rot, r):
    p.ring(c, r, 0.236 * r, CORAL, rot, n=24)
    from geometry import matrix
    from mathutils import Vector

    for i in range(4):
        a = tau * i / 4
        center = Vector(c)
        d = matrix(rot)
        p.rod(
            center + d @ Vector((r * cos(a - 0.201), 0, r * sin(a - 0.201))),
            center + d @ Vector((r * cos(a + 0.201), 0, r * sin(a + 0.201))),
            r * 0.251,
            WHITE,
            n=9,
        )


def hull(tint):
    p = Part()
    p.loft(
        ZERO,
        [
            (-0.68, 0.548, 2.67, 0, -0.23),
            (-0.163, 1.25, 3.447),
            (0.086, 1.435, 3.717),
            (0.214, 1.489, 3.844),
            (0.644, 1.622, 3.987),
            (0.822, 1.637, 4),
            (0.9, 1.56, 3.877),
        ],
        [INK, tint, IVORY, tint, IVORY, OAK],
        n=26,
    )
    p.loft(ZERO, [(0.91, 1.497, 3.83), (0.965, 1.481, 3.781)], OAK, n=26)
    for d in (-1, 1):
        for i in range(4):
            z = -2.11 + i * 1.243
            x = d * 1.536 * (1 - (z / 3.888) ** 2) ** 0.5
            p.cyl((x, 0.469, z), 0.158, 0.136, INK, rot=SIDE, n=12)
            p.ring((x + d * 0.083, 0.469, z), 0.129, 0.031, HONEY, SIDE, n=12)
        line = []
        for i in range(10):
            a = (i / 9 - 0.5) * pi
            x = d * 1.52 * cos(a)
            z = 3.84 * sin(a)
            h = 1.46 + 0.16 * sin(a)
            line.append((x, h, z))
            p.cyl((x, 0.779 + (h - 0.779) * 0.5, z), 0.036, h - 0.734, IVORY, n=7)
            if i in (3, 6):
                p.rod((x, h, z), (x + d * 0.296, 0.73, z), 0.025, IVORY)
                p.cyl((x + d * 0.303, 0.598, z), 0.136, 0.622, WHITE, bevel=0.048, n=10)
        p.line(line, 0.039, IVORY)
    lifering(p, (0, 1.22, -3.68), FACE, 0.43)
    return p


def sailboat(ink):
    p = hull(ink)
    p.box((0, 1.211, -0.449), (1.721, 0.57, 3.021), IVORY, 0.12, steps=2)
    p.box((0, 1.511, -0.445), (1.813, 0.133, 3.071), INK, 0.054, steps=2)
    for d in (-1, 1):
        for j in range(3):
            p.box((0.865 * d, 1.223, 0.272 - j * 0.813), (0.059, 0.24, 0.59), GLASS, 0.02)
    p.cyl((0, 5.014, 0.376), 0.087, 8.31, IVORY, 0.049, n=10)
    p.rod((0, 2.017, 0.376), (0, 2.017, -3.515), 0.088, TEAK)
    for z in (-3.71, 3.79):
        p.rod((0, 9, 0.376), (0, 1.333, z), 0.023, IVORY, n=5)
    # A curved double sail; both edges constrained at tack, head and clew.
    for d in (-1, 1):
        prev = None
        for k in range(13):
            v = k / 12
            row = []
            for j in range(9):
                u = j / 8
                h = 2.1 + v * (6.77 if d < 0 else 5.732)
                span = (3.684 if d < 0 else 2.838) * (1 - v * 0.969)
                bend = sin(pi * u) * sin(pi * v * 0.676 + 0.135)
                z = 0.376 + d * (0.131 + u * span)
                row.append(p.point((0.822 * bend, h, z), (bend * 0.722, 0.21)))
            if prev:
                c = ink if (k in (3, 4, 8) and d < 0) or (k in (7, 8) and d > 0) else WHITE
                for j in range(8):
                    p.face((prev[j], prev[j + 1], row[j + 1], row[j]), c, True)
            prev = row
    p.poly([(0, 9, 0.398), (0, 8.482, 0.398), (0, 8.681, -1.09)], CORAL)
    return p


def tug():
    p = hull(CORAL)
    p.box((0, 1.566, 0.08), (2.044, 1.681, 2.989), IVORY, 0.161)
    p.box((0, 2.128, 0.08), (2.179, 0.084, 3.069), INK, 0.034)
    p.box((0, 2.571, 0.644), (1.912, 1.066, 1.711), TEAL, 0.141)
    p.box((0, 2.653, 0.66), (1.968, 0.554, 1.799), GLASS, 0.081)
    p.box((0, 3.14, 0.699), (2.217, 0.157, 2.005), IVORY, 0.053)
    for d in (-1, 1):
        p.box((d * 0.86, 2.637, 1.516), (0.163, 0.782, 0.14), WHITE, 0.036)
        p.box((d, 0.2 + 2.435, 0.635), (0.12, 0.74, 0.09), IVORY)
        lifering(p, (d * 1.031, 1.58, -0.389), SIDE, 0.439)
    p.cyl((0, 3.901, 0.519), 0.061, 1.801, INK, n=8)
    p.rod((-0.69, 4.184, 0.519), (0.69, 4.184, 0.519), 0.051, IVORY, n=7)
    p.ball((0, 4.811, 0.519), 0.147, HONEY)
    p.cyl((0, 2.869, -0.831), 0.378, 1.316, CORAL, n=14)
    p.cyl((0, 3.558, -0.831), 0.407, 0.303, INK, n=14)
    p.cyl((0, 3.177, -0.831), 0.388, 0.166, IVORY, n=14)
    for i in (-1, 1):
        p.box((i * 0.447, 1.271, -2.27), (0.836, 0.699, 0.836), OAK, 0.06)
    return p


def pod():
    """Three Pacific white-sided dolphins. +Z follows the tangent of their swim."""
    p = Part()
    slate = "205279"
    indigo = "183354"
    silver = "82ced6"
    pearl = "f5fcdf"
    # A continuous, countershaded body from tail stock to the tip of the rostrum.
    profile = [
        (-1.68, 0.051, 0.062, -0.198),
        (-1.43, 0.089, 0.143, -0.131),
        (-1.03, 0.152, 0.226, -0.058),
        (-0.576, 0.304, 0.339, 0.046),
        (-0.04, 0.401, 0.412, 0.108),
        (0.408, 0.421, 0.432, 0.122),
        (0.844, 0.383, 0.389, 0.09),
        (1.094, 0.268, 0.237, 0.036),
        (1.178, 0.168, 0.098, -0.079),
        (1.43, 0.132, 0.084, -0.088),
        (1.566, 0.085, 0.064, -0.067),
        (1.596, 0.011, 0.013, -0.052),
    ]
    for j, (z, w, h, y) in enumerate(profile):
        row = []
        for i in range(24):
            a = tau * i / 24
            row.append(p.point((w * cos(a), y + h * sin(a), z)))
        if j:
            for i in range(24):
                u = (i + 1) % 24
                col = slate if i < 12 else silver if i in (12, 13, 22, 23) else pearl
                if i in (0, 11) and j in (3, 4, 5, 6):
                    col = "5090b6"
                if i in (1, 10) and j in (3, 4, 5):
                    col = silver
                p.face((prev[i], prev[u], row[u], row[i]), col, True)
        else:
            p.face(row[::-1], slate)
        prev = row
    p.face(prev, slate)
    # Swept dorsal fin and tapered paired flukes.
    p.loft(
        ZERO,
        [
            (0.363, 0.112, 0.452, 0, -0.18),
            (0.551, 0.079, 0.289, 0, -0.191),
            (0.717, 0.047, 0.154, 0, -0.281),
            (0.924, 0.014, 0.036, 0, -0.523),
        ],
        slate,
        n=13,
        smooth=True,
    )
    for d in (-1, 1):
        for cx, cy, cz, sections in [
            (
                0,
                -0.144,
                -1.478,
                [
                    (0, 0.073, 0.178, 0, 0),
                    (0.361, 0.064, 0.243, 0, -0.12),
                    (0.652, 0.037, 0.149, -0.034, -0.319),
                    (0.85, 0.009, 0.021, -0.12, -0.534),
                ],
            ),
            (
                0.279,
                0.003,
                0.271,
                [
                    (0, 0.094, 0.259, 0, 0),
                    (0.232, 0.074, 0.225, -0.119, -0.179),
                    (0.438, 0.041, 0.143, -0.302, -0.469),
                    (0.507, 0.013, 0.027, -0.385, -0.729),
                ],
            ),
        ]:
            p.loft(
                (cx * d, cy, cz),
                [(x, h, w, -d * y, z) for x, h, w, y, z in sections],
                slate,
                n=13,
                rot=(0, 0, -pi / 2 * d),
                smooth=True,
            )
        p.ball((0.365 * d, 0.133, 0.868), (0.039, 0.079, 0.094), indigo, n=12)
        p.ball((0.396 * d, 0.151, 0.897), 0.019, WHITE, n=8, steps=5)
        p.line(
            [
                (0.242 * d, -0.061, 1.079),
                (0.163 * d, -0.086, 1.195),
                (0.129 * d, -0.101, 1.463),
                (0.073 * d, -0.062, 1.574),
            ],
            0.011,
            indigo,
        )
    p.ball((0, 0.547, 0.432), (0.051, 0.016, 0.077), indigo, n=9, steps=4)
    for i, (x, y, z) in enumerate(p.points):
        p.weights[i] = (max(0, -z - 0.517) ** 2 * 0.297, 0)
    body = p.mesh("Pacific dolphins", "dolphin")
    for j, scale in enumerate((1.16, 1.041, 0.824)):
        link(
            "Dolphin" + str(j),
            body,
            HARBOR,
            (96 + 13 + 3 * j, 1.0, -21 - 3 * j),
            scale=scale,
            finish="dolphin",
            pod=j,
        )
        count("dolphins")


def ocean():
    for i, (x, z, a, size) in enumerate(
        [
            (-10, 76, -0.493, 1.21),
            (68, 8, 0.181, 1),
            (69, 18, -0.22, 0.858),
            (26, 78, 1.37, 1.11),
            (-83, 17, -0.021, 0.993),
            (15, -74, -1.88, 1.18),
        ]
    ):
        assert depth(x, z) > 6, "Boat too close to shore"
        is_tug = i in (2, 4)
        p = tug() if is_tug else sailboat((CORAL, TEAL, HONEY, BLUE, CORAL, HONEY)[i])
        p.emit(
            "Boat" + str(i),
            HARBOR,
            (x, -1.08, z),
            "sail" if not is_tug else "paint",
            angle=a,
            scale=size,
            afloat="boat",
        )
        count("boats")
    for i, (x, z) in enumerate(
        [
            (-30, 66),
            (-11, 62),
            (-50, 58),
            (-77, -14),
            (67, 34),
            (76, 3),
            (73, 22),
            (46, 74),
            (28, 71),
            (5, -66),
        ]
    ):
        assert depth(x, z) > 1.72, "Buoy too close to shore"
        p = Part()
        p.loft(
            ZERO,
            [(-0.6, 0.514), (0.22, 0.701), (0.357, 0.694), (1.042, 0.33), (1.47, 0.21)],
            [CORAL, IVORY, CORAL, IVORY],
            n=12,
        )
        p.ring((0, 0.032, 0), 0.719, 0.114, INK, n=12)
        p.cyl((0, 1.563, 0), 0.197, 0.334, HONEY, n=10)
        p.ball((0, 1.783, 0), 0.142, IVORY, n=9, steps=5)
        p.emit("Buoy" + str(i), HARBOR, (x, -1.08, z), afloat="buoy")
        count("buoys")
    p = Part()
    p.ball(ZERO, (0.201, 0.216, 0.592), IVORY)
    p.ball((0, 0.121, 0.456), 0.194, WHITE)
    p.rod((0, 0.12, 0.567), (0, 0.08, 0.847), 0.087, HONEY, 0.015)
    p.box((0, 0.052, -0.546), (0.391, 0.039, 0.432), IVORY, 0.011, rot=(0.121, 0, 0))
    for d in (-1, 1):
        p.ball((d * 0.153, 0.163, 0.526), 0.039, INK, n=8, steps=4)
        prev = None
        for length, h, breadth, z, c in [
            (0.133, 0.066, 0.22, 0, WHITE),
            (0.763, 0.296, 0.211, 0.112, WHITE),
            (1.312, 0.212, 0.156, 0.052, STEEL),
            (1.68, -0.014, 0.022, -0.126, INK),
        ]:
            row = [
                p.point((d * length, h + (1 - abs(t)) * 0.077, z + t * breadth), (length - 0.133, 0))
                for t in (-1, 0, 1)
            ]
            if prev:
                for j in range(2):
                    p.face((prev[j], prev[j + 1], row[j + 1], row[j]), c)
            prev = row
    geometry = p.mesh("Larus", "wing")
    for i in range(9):
        a = tau * i / 9
        link(
            "Gull" + str(i),
            geometry,
            HARBOR,
            (49 * cos(a), 12 + 3 * sin(i * 4), 52 * sin(a)),
            a,
            rand(0.69, 1.22),
            finish="wing",
            seabird=i,
        )
        count("gulls")


def build():
    outdoor()
    beach()
    ocean()
    pod()
