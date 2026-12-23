"""Original island residents, modelled around anatomical pivots in metres.

The same assemblies make the animated WebGL rigs, the in-game field guide
and the editable objects. All residents face +Z (Blender -Y) in their bind pose.
"""

from math import cos, sin, pi, tau, copysign
from geometry import (
    Part,
    WHITE,
    IVORY,
    INK,
    STEEL,
    OAK,
    TEAK,
    HONEY,
    CORAL,
    BLUE,
    MINT,
    TEAL,
    LEAF,
    SKY,
    PINK,
    ZERO,
    count,
)

CREW = "08 • Island residents"
FUR = "fff3d5"
DARK = "291e29"
EYE = "241e29"
MELON = "ff8572"
RUBY = "d63438"
DENIM = "346895"
JEAN = "203c60"
JADE = "17827f"
FACE = (pi / 2, 0, 0)
SIDE = (0, 0, pi / 2)
CAST = {}
SPAWNS = {
    "momo": (0, 16),
    "bolt": (40, -8),
    "puddle": (-18, 10),
    "foxy": (19.4, 4),
    "miso": (-10, -36),
    "capy": (-40, -15),
    "bunny": (32, 36),
    "shio": (-33, 1),
    "kai": (40, 22),
}


class Rig:
    def __init__(self, key):
        self.key = key
        self.meshes = {}
        self.joints = []
        self.torso = self.joint("torso", ZERO)

    def joint(self, name, origin):
        item = Part()
        self.joints.append((name, item, origin))
        return item

    def emit(self):
        x, z = SPAWNS[self.key]
        for name, part, pivot in self.joints:
            local = Part()
            local.join(part, tuple(-q for q in pivot))
            # Store eyelid axes relative to the joint. The turntable keeps the
            # same weights in the full-height coordinate space of its mesh.
            local.weights = [(u, v - pivot[1] if u > 0 else v) for u, v in local.weights]
            loc = x + pivot[0], pivot[1] + 0.14, z + pivot[2]
            obj = local.emit(
                self.key + "_" + name,
                CREW,
                loc,
                "resident",
                resident=self.key,
                joint=name,
                pivot=list(map(float, pivot)),
            )
            self.meshes[name] = obj
        CAST[self.key] = self
        count("residents")

    def whole(self):
        p = Part()
        for name, part, pivot in self.joints:
            p.join(part)
        return p


def pillow(p, cx, cy, cz, size, co, n=26, steps=16, power=0.82):
    """Soft squircle, flatter in the middle to seat the facial features."""

    def s(v):
        return copysign(abs(v) ** power, v)

    rx, ry, rz = size
    prev = None
    for j in range(steps + 1):
        t = (j / steps - 0.5) * pi
        f = max(0.012, s(cos(t)))
        ring = [
            p.point(
                (
                    cx + rx * f * s(cos(a * tau / n)),
                    cy + ry * s(sin(t)),
                    cz + rz * f * s(sin(a * tau / n)),
                )
            )
            for a in range(n)
        ]
        if prev is None:
            p.face(ring, co)
        else:
            for k in range(n):
                i = (k + 1) % n
                p.face((prev[k], ring[k], ring[i], prev[i]), co, True)
        prev = ring
    p.face(prev[::-1], co)


def eyes(p, x, y, z, r=0.075, blush=0, liner=False):
    for d in (-1, 1):
        a = x * d
        rot = (0, 0.22 * d, 0)
        p.flex = (1.0, y)
        p.ball((a, y, z), (r * 0.86, r * 1.15, r * 0.62), EYE, rot, n=16, steps=11)
        p.ball((a - 0.22 * r, y + 0.4 * r, z + 0.484 * r), r * 0.263, "ffffff", n=9, steps=6)
        p.ball((a + 0.23 * r, y - 0.44 * r, z + 0.49 * r), r * 0.137, SKY, n=7, steps=4)
        if liner:
            p.rod(
                (a + d * r * 0.44, y + r * 0.36, z),
                (a + d * r * 1.17, y + r * 0.91, z - 0.012),
                r * 0.21,
                DARK,
                0.005,
            )
        p.flex = (0.0, 0.0)
        if blush:
            p.ball(
                (a * 1.29, y - 1.3 * r, z - 0.039),
                (0.091 * blush, 0.043 * blush, 0.03),
                MELON,
                rot,
                n=12,
                steps=7,
            )


def mouth(p, x, y, z, s=0.09, c=DARK):
    points = [
        (x + (i / 4 - 1) * s, y + 0.033 * ((i / 4 - 1) ** 2), z - 0.011 * ((i / 4 - 1) ** 2))
        for i in range(9)
    ]
    p.line(points, 0.011, c)
    for v in (points[0], points[-1]):
        p.ball(v, 0.011, c, n=6, steps=4)


def flower(p, xyz, s):
    x, y, z = xyz
    for j in range(5):
        a = j * tau / 5
        p.ball((x + s * 0.6 * sin(a), y + s * 0.6 * cos(a), z), s * 0.41, WHITE, n=8, steps=5)
    p.ball((x, y, z + 0.1 * s), s * 0.44, HONEY, n=10, steps=6)


def pack(p, y, size, color, accent, bedroll=False):
    w, h, z = size
    p.box((0, y, -z), (w, h, 0.39), color, 0.118, steps=3)
    p.box((0, y + 0.108, -z - 0.17), (w * 0.96, h * 0.48, 0.094), accent, 0.035, steps=2)
    for d in (-1, 1):
        p.box((w * d * 0.32, y, -z - 0.222), (0.077, h * 0.77, 0.038), TEAK, 0.013)
        p.box((w * d * 0.32, y - 0.025, -z - 0.25), (0.097, 0.094, 0.028), HONEY, 0.013)
        p.box((w * d * 0.49, y - 0.105, -z), (0.145, h * 0.39, 0.31), color, 0.042)
    if bedroll:
        p.cyl((0, y + h * 0.53, -z), 0.131, w + 0.19, accent, rot=SIDE, n=16, bevel=0.028)
        for d in (-1, 1):
            p.cyl((w * d * 0.39, y + h * 0.53, -z), 0.138, 0.047, TEAK, rot=SIDE)
            p.ring(((w + 0.19) * d * 0.5, y + h * 0.53, -z), 0.086, 0.015, TEAK, SIDE, n=12)


def crew(key):
    """Sunhat-wearing travelling artist and the keeper of the light."""
    sailor = key == "kai"
    r = Rig(key)
    p = r.torso
    color = "c37a4b" if sailor else "ffbb83"
    accent = "df613e" if sailor else "58bfac"
    shirt = IVORY if sailor else "fff1dc"
    hair = "402b2c" if sailor else "6c3127"
    pants = JEAN if sailor else DENIM
    boot = "683729" if sailor else "af4438"
    # Fitted shirt, rib-knit stripe bands and short work trousers.
    p.loft(
        ZERO,
        [
            (0.86, 0.403, 0.299),
            (1.03, 0.414, 0.318),
            (1.31, 0.449, 0.326),
            (1.43, 0.407, 0.301),
            (1.5, 0.246, 0.248),
        ],
        shirt,
        n=24,
        smooth=True,
    )
    p.cyl((0, 1.556, 0), 0.183, 0.265, color, n=18, smooth=True)
    p.box((0, 0.824, 0), (0.817, 0.341, 0.601), pants, 0.146, steps=3)
    if sailor:
        for j in range(4):
            p.loft(
                ZERO,
                [(1 + j * 0.11, 0.416 + j * 0.012, 0.324), (1.05 + j * 0.11, 0.424 + j * 0.012, 0.331)],
                DENIM,
                n=24,
                cap=False,
                smooth=True,
            )
        p.loft(ZERO, [(0.91, 0.418, 0.32), (0.99, 0.425, 0.332)], TEAK, n=24, cap=False)
        p.box((0, 0.95, 0.334), (0.183, 0.104, 0.037), HONEY, 0.018)
        p.ring((0, 1.447, 0), 0.291, 0.083, CORAL, n=18)
        p.ball((0, 1.395, 0.353), 0.096, RUBY)
        for d in (-1, 1):
            p.ball((0.072 * d, 1.29, 0.348), (0.06, 0.168, 0.033), CORAL, (0, 0, 0.49 * d))
        # Brass telescope on a sling.
        p.rod((-0.377, 1.445, 0.249), (0.306, 0.91, 0.303), 0.029, TEAK)
        p.rod((0.34, 1.45, 0.244), (0.224, 0.928, 0.311), 0.03, TEAK)
        p.cyl((0.247, 0.92, 0.392), 0.078, 0.42, INK, rot=(0, 0, 1.24), n=12)
        for d in (-1, 1):
            p.cyl(
                (0.247 + d * 0.198, 0.92 + d * 0.067, 0.392), 0.093, 0.064, HONEY, rot=(0, 0, 1.24), n=12
            )
    else:
        p.box((0, 1.07, 0.272), (0.526, 0.465, 0.135), pants, 0.051, steps=2)
        p.box((0, 1.102, 0.354), (0.294, 0.215, 0.031), "5087aa", 0.014)
        p.box((0, 1.2, 0.37), (0.31, 0.038, 0.027), JEAN, 0.009)
        p.ball((0, 1.09, 0.385), (0.035, 0.035, 0.013), IVORY, n=8, steps=5)
        for d in (-1, 1):
            p.box(
                (0.244 * d, 1.353, 0.23), (0.118, 0.347, 0.085), pants, 0.02, rot=(-0.53, 0, -0.26 * d)
            )
            p.cyl((0.208 * d, 1.254, 0.349), 0.041, 0.037, HONEY, rot=FACE, n=12)
        p.ring((0, 1.465, 0), 0.236, 0.051, accent, n=20)
        pack(p, 1.102, (0.703, 0.793, 0.419), "d77a37", HONEY)
        for j in range(3):
            x = 0.31 + 0.09 * j
            p.rod((0.294, 0.98, -0.471), (x, 1.43, -0.454), 0.024, IVORY)
            p.ball((x, 1.467, -0.454), (0.042, 0.112, 0.042), [CORAL, BLUE, LEAF][j], (0, 0, -j * 0.14))
    for j, d in enumerate((-1, 1)):
        x = d * 0.211
        l = r.joint("leg-" + str(j), (x, 0.738, 0))
        # Support loops at the knee for the browser's two-bone walk cycle.
        l.loft(
            (x, 0, 0),
            [
                (0.273, 0.137),
                (0.306, 0.17),
                (0.384, 0.175),
                (0.433, 0.171),
                (0.468, 0.169),
                (0.509, 0.178),
                (0.594, 0.19),
                (0.71, 0.19),
                (0.743, 0.157),
            ],
            pants,
            n=16,
            smooth=True,
        )
        l.cyl((x, 0.333, 0), 0.183, 0.102, DENIM if sailor else "74a2bd", n=14, bevel=0.018)
        l.cyl((x, 0.245, 0), 0.135, 0.123, IVORY, n=14)
        l.box((x, 0.144, 0.053), (0.359, 0.244, 0.531), boot, 0.101, steps=3)
        l.box((x, 0.043, 0.06), (0.384, 0.086, 0.558), INK if sailor else IVORY, 0.04, steps=2)
        for k in range(2):
            l.rod(
                (x - 0.102, 0.249 - k * 0.013, 0.141 + k * 0.059),
                (x + 0.102, 0.249 - k * 0.013, 0.141 + k * 0.059),
                0.016,
                IVORY,
            )
        a = r.joint("arm-" + str(j), (0.445 * d, 1.351, 0))
        a.rod((0.444 * d, 1.374, 0), (0.579 * d, 1.085, 0.012), 0.157, shirt, 0.138, n=14, bevel=0.045)
        a.ball((0.45 * d, 1.365, 0), 0.151, shirt)
        a.rod(
            (0.542 * d, 1.16, 0.01),
            (0.576 * d, 1.075, 0.011),
            0.149,
            DENIM if sailor else accent,
            0.151,
            n=14,
        )
        a.rod((0.575 * d, 1.102, 0), (0.61 * d, 0.797, 0.054), 0.105, color, 0.093, n=14, bevel=0.032)
        a.ball((0.61 * d, 0.795, 0.065), (0.121, 0.149, 0.126), color)
        a.ball((0.571 * d, 0.845, 0.16), 0.064, color)
        if j == 1:
            a.cyl((0.604, 0.945, 0.024), 0.116, 0.062, INK, n=12)
            a.cyl((0.604, 0.946, 0.143), 0.061, 0.028, HONEY, rot=FACE, n=14)
            a.cyl((0.604, 0.946, 0.16), 0.048, 0.012, WHITE, rot=FACE, n=14)
    h = r.joint("head", (0, 1.585, 0))
    pillow(h, 0, 2.043, 0, (0.59, 0.539, 0.521), color)
    pillow(h, 0, 2.239, -0.091, (0.619, 0.469, 0.512), hair)
    if sailor:
        h.ball((0, 1.847, 0.033), (0.59, 0.35, 0.502), hair, n=24, steps=14)
        h.ball((0, 1.833, 0.493), (0.238, 0.133, 0.073), color)
        h.ball((0, 1.951, 0.527), (0.081, 0.052, 0.063), color)
        for d in (-1, 1):
            h.ball((0.107 * d, 1.887, 0.539), (0.14, 0.057, 0.04), hair, (0, 0, -0.181 * d))
        mouth(h, 0, 1.811, 0.563, 0.063)
    else:
        h.ball((0, 2.118, -0.374), (0.559, 0.594, 0.302), hair, n=20, steps=12)
        h.ball((0, 1.967, 0.512), (0.046, 0.033, 0.039), "f59265")
        mouth(h, 0, 1.852, 0.499, 0.1, "862e35")
    eyes(h, 0.244, 2.032, 0.49, 0.073 if sailor else 0.083, 0.88, not sailor)
    for d in (-1, 1):
        h.ball((0.589 * d, 2.006, -0.017), (0.111, 0.143, 0.088), color)
        h.ball((0.62 * d, 2.003, 0.043), (0.061, 0.083, 0.036), "d67b57")
        h.ball((0.245 * d, 2.195, 0.47), (0.1, 0.027, 0.036), hair, (0, 0.27 * d, -0.14 * d))
        h.ball((0.524 * d, 2.209, 0.173), (0.106, 0.244, 0.153), hair, (0, 0, 0.31 * d))
        if not sailor:
            h.ring((0.621 * d, 1.889, 0.079), 0.063, 0.017, HONEY, FACE, n=12)
            for k in range(5):
                h.flex = (-0.072 * k, 3.0)
                h.ball(
                    ((0.503 + 0.029 * (k % 2)) * d, 1.961 - k * 0.12, -0.15),
                    (0.161 - k * 0.012, 0.17, 0.158 - k * 0.01),
                    hair,
                    rot=(0, 0, d * (-1) ** k * 0.46),
                )
            h.flex = (-0.361, 3.0)
            h.ball((0.538 * d, 1.396, -0.151), (0.098, 0.063, 0.093), CORAL)
            h.ball((0.528 * d, 1.276, -0.166), (0.095, 0.113, 0.087), hair)
            h.flex = (0.0, 0.0)
            for k in range(3):
                h.ball(
                    ((0.242 + 0.048 * k) * d, 1.945 + 0.027 * (k % 2), 0.483 - 0.021 * k),
                    0.014,
                    "be6445",
                    n=7,
                    steps=4,
                )
    for j in range(-2, 3):
        h.ball(
            (j * 0.163, 2.429 + abs(j) * 0.011, 0.353 - 0.025 * abs(j)),
            (0.207, 0.132 + 0.033 * (j % 2), 0.122),
            hair,
            (0, 0.19 * j, -0.4),
            n=14,
            steps=9,
        )
    if sailor:
        h.loft(
            ZERO,
            [
                (2.392, 0.584, 0.567),
                (2.489, 0.655, 0.606),
                (2.612, 0.652, 0.617),
                (2.749, 0.495, 0.47),
                (2.78, 0.21, 0.216),
            ],
            [JEAN, WHITE, WHITE, "efe3cc"],
            n=28,
            smooth=True,
        )
        h.ball((0, 2.396, 0.439), (0.476, 0.043, 0.342), INK, n=20)
        h.cyl((0, 2.551, 0.608), 0.111, 0.039, JEAN, rot=FACE, n=16)
        h.rod((0, 2.61, 0.639), (0, 2.486, 0.639), 0.013, HONEY)
        h.ring((0, 2.607, 0.638), 0.023, 0.009, HONEY, FACE, n=10)
        h.line([(-0.067, 2.533, 0.64), (0, 2.478, 0.64), (0.067, 2.533, 0.64)], 0.012, HONEY)
    else:
        h.loft(
            ZERO,
            [
                (2.425, 0.964, 0.875),
                (2.471, 0.965, 0.883),
                (2.542, 0.636, 0.612),
                (2.734, 0.576, 0.521),
                (2.832, 0.452, 0.414),
                (2.851, 0.147, 0.131),
            ],
            ["db8c43", "ffd47b", "ffc365", "ffc773", "ffc773"],
            n=32,
            smooth=True,
        )
        h.loft(ZERO, [(2.535, 0.65, 0.625), (2.65, 0.615, 0.575)], CORAL, n=30, smooth=True, cap=False)
        for i in range(2):
            h.ring((0, 2.463 + i * 0.023, 0), 0.874 - i * 0.059, 0.012, "edac56", n=32)
        flower(h, (0.348, 2.62, 0.499), 0.128)
    r.emit()


def courier(key):
    dock = key == "bolt"
    r = Rig(key)
    p = r.torso
    hue = "447cda" if dock else "40c5ab"
    dark = JEAN if dock else JADE
    trim = HONEY if dock else CORAL
    screen = "132c40"
    led = "ffe181" if dock else "65ffdd"
    p.box((0, 1.055, 0), (0.948, 0.838, 0.74), hue, 0.152, steps=4)
    p.box((0, 1.032, 0.36), (0.734, 0.557, 0.111), IVORY, 0.053, steps=3)
    p.cyl((0, 1.52, 0), 0.24, 0.21, STEEL, n=18, bevel=0.041)
    p.ring((0, 1.51, 0), 0.239, 0.038, trim, n=18)
    p.box((0, 0.682, 0), (0.757, 0.167, 0.636), INK, 0.075, steps=3)
    # Brass postal lock, enamel letter plate or dockyard speaker.
    if dock:
        for j in range(3):
            p.box((-0.128, 1.11 - 0.082 * j, 0.413), (0.274, 0.044, 0.047), INK, 0.018, steps=2)
        p.cyl((0.181, 1.041, 0.424), 0.106, 0.057, trim, rot=FACE, bevel=0.02, n=16)
        p.cyl((0.181, 1.041, 0.456), 0.053, 0.022, CORAL, rot=FACE, n=12)
    else:
        p.box((0, 1.11, 0.43), (0.467, 0.24, 0.065), TEAL, 0.023)
        for d in (-1, 1):
            p.rod((d * 0.209, 1.212, 0.465), (0, 1.069, 0.465), 0.018, IVORY)
        p.cyl((0, 1.084, 0.469), 0.043, 0.02, RUBY, rot=FACE, n=10)
        p.label("POST", (0, 0.883, 0.419), 0.117, INK)
    pack(p, 1.104, (0.78, 0.695, 0.488), dark, trim)
    for j, d in enumerate((-1, 1)):
        x = 0.239 * d
        l = r.joint("leg-" + str(j), (x, 0.656, 0))
        l.loft(
            (x, 0, 0),
            [(h, 0.126) for h in (0.1865, 0.35, 0.39, 0.432, 0.464, 0.511, 0.6735)],
            INK,
            n=14,
            smooth=True,
        )
        for k in range(3):
            l.ring((x, 0.37 + k * 0.098, 0), 0.122, 0.026, STEEL, n=12, k=4)
        l.box((x, 0.226, 0.03), (0.393, 0.284, 0.471), hue, 0.093, steps=3)
        l.box((x, 0.128, 0.079), (0.43, 0.188, 0.575), IVORY, 0.079, steps=3)
        l.box((x, 0.051, 0.075), (0.438, 0.102, 0.581), INK, 0.042, steps=2)
        l.box((x, 0.151, 0.365), (0.217, 0.044, 0.025), trim, 0.009)
        x = 0.608 * d
        a = r.joint("arm-" + str(j), (d * 0.474, 1.303, 0))
        a.cyl((d * 0.53, 1.288, 0), 0.159, 0.201, INK, rot=SIDE, n=16, bevel=0.036)
        a.cyl((x, 1.103, 0), 0.098, 0.423, STEEL, n=14)
        a.ball((x, 1.271, 0), 0.174, IVORY, n=14)
        for k in range(3):
            a.ring((x, 1.187 - k * 0.099, 0), 0.105, 0.023, INK, n=12, k=4)
        a.cyl((x, 0.92, 0), 0.14, 0.224, hue, n=14, bevel=0.033)
        a.cyl((x, 0.851, 0), 0.143, 0.064, trim, n=14)
        a.ball((x, 0.717, 0.01), (0.134, 0.142, 0.162), INK)
        a.ball((x - d * 0.095, 0.767, 0.117), 0.072, STEEL)
    h = r.joint("head", (0, 1.593, 0))
    h.box((0, 2.038, 0), (1.364, 0.972, 1.02), IVORY, 0.251, steps=5)
    h.box((0, 2.031, 0.412), (1.242, 0.734, 0.298), dark, 0.139, steps=4)
    h.box((0, 2.037, 0.457), (1.188, 0.681, 0.293), screen, 0.14, steps=5)
    for d in (-1, 1):
        h.cyl((d * 0.692, 2.036, 0), 0.251, 0.157, INK, rot=SIDE, bevel=0.036, n=22)
        h.cyl((d * 0.756, 2.036, 0), 0.212, 0.121, hue, rot=SIDE, bevel=0.036, n=22)
        h.cyl((d * 0.819, 2.036, 0), 0.113, 0.051, trim, rot=SIDE, bevel=0.015, n=16)
        h.flex = (1.0, 2.064)
        h.box((d * 0.247, 2.064, 0.609), (0.119, 0.209, 0.065), led, 0.031, steps=3)
        h.flex = (0.0, 0.0)
        h.box((d * 0.352, 1.937, 0.604), (0.132, 0.04, 0.023), MELON, 0.01)
        h.box((d * 0.391, 2.227, 0.582), (0.094, 0.03, 0.028), "7096a5", 0.011, (0, 0, 0.6))
    mouth(h, 0, 1.937, 0.607, 0.095, led)
    if dock:
        h.loft(
            ZERO,
            [
                (2.384, 0.71, 0.558),
                (2.445, 0.724, 0.583),
                (2.509, 0.656, 0.52),
                (2.68, 0.548, 0.411),
                (2.794, 0.321, 0.228),
                (2.826, 0.122, 0.087),
            ],
            HONEY,
            n=24,
            smooth=True,
        )
        h.box((0, 2.673, 0), (0.154, 0.341, 0.998), HONEY, 0.073, steps=3)
        h.cyl((0, 2.576, 0.528), 0.137, 0.13, INK, rot=FACE, n=18, bevel=0.02)
        h.cyl((0, 2.576, 0.591), 0.11, 0.061, WHITE, rot=FACE, n=16, bevel=0.026)
    else:
        h.loft(
            ZERO,
            [
                (2.433, 0.536, 0.444),
                (2.48, 0.6, 0.492),
                (2.61, 0.539, 0.449),
                (2.721, 0.332, 0.257),
                (2.73, 0.179, 0.15),
            ],
            [dark, hue, hue, hue],
            n=24,
            smooth=True,
        )
        h.ball((0, 2.451, 0.399), (0.488, 0.053, 0.342), dark, n=20)
        h.box((0, 2.564, 0.463), (0.218, 0.109, 0.041), IVORY, 0.018)
        for d in (-1, 1):
            h.rod((d * 0.098, 2.605, 0.491), (0, 2.541, 0.491), 0.011, CORAL)
        start = len(h.points)
        h.rod((0.583, 2.29, -0.215), (0.731, 2.891, -0.22), 0.027, INK)
        h.ball((0.731, 2.891, -0.22), 0.094, trim, n=16, steps=9)
        for i in range(start, len(h.points)):
            h.weights[i] = (-max(0.0, h.points[i][1] - 2.32) * 0.747, 3.0)
    r.emit()


def animal(key):
    duck = key == "puddle"
    bunny = key == "bunny"
    fox = key == "foxy"
    cat = key == "miso"
    capy = key == "capy"
    four = not (duck or bunny)
    r = Rig(key)
    p = r.torso
    coat = {"puddle": "ffda51", "foxy": "f5742e", "capy": "bd7945", "miso": "ffad4b", "bunny": FUR}[key]
    paws = "603224" if fox or capy else FUR
    ink = "71362c"
    orange = "ff8a2e"
    if four:
        pillow(p, 0, 0.774, -0.087, (0.511 if capy else 0.461, 0.476, 0.784), coat, n=18, steps=12)
        if not capy:
            p.ball((0, 0.748, 0.465), (0.351, 0.338, 0.33), FUR, n=24, steps=15)
        p.cyl(
            (0, 1.082, 0.365), 0.368, 0.134, TEAL if fox else CORAL if cat else MINT, n=19, bevel=0.036
        )
        p.ball((0, 0.998, 0.789), 0.111, HONEY, n=14)
        p.box((0, 0.976, 0.893), (0.116, 0.022, 0.019), TEAK, 0.009)
        start = len(p.points)
        if fox:
            p.loft(
                ZERO,
                [
                    (0.572, 0.069, 0.075, 0, -0.58),
                    (0.746, 0.126, 0.146, 0.073, -0.809),
                    (1.052, 0.223, 0.22, 0.235, -1.028),
                    (1.330, 0.224, 0.219, 0.407, -1.136),
                    (1.575, 0.148, 0.148, 0.488, -1.118),
                    (1.818, 0.014, 0.014, 0.459, -1.081),
                ],
                [coat, coat, coat, FUR, FUR],
                n=16,
                smooth=True,
            )
        elif cat:
            pts = [
                (0.07, 0.77, -0.71),
                (0.21, 0.942, -0.957),
                (0.4, 1.139, -1.07),
                (0.427, 1.352, -1.077),
                (0.377, 1.516, -1.055),
                (0.249, 1.573, -0.991),
            ]
            for j, (a, b) in enumerate(zip(pts, pts[1:])):
                col = (coat, "e2782b", coat, "e2782b", FUR)[j]
                p.rod(a, b, 0.099, col, n=12)
                p.ball(b, 0.1, col, n=11, steps=6)
            for i in range(3):
                p.ball((0, 1.226, -0.47 + 0.215 * i), (0.208, 0.049, 0.058), "cc632a")
        else:
            p.ball((0, 0.804, -0.855), 0.107, "a86340")
        for i in range(start, len(p.points)):
            x, y, z = p.points[i]
            p.weights[i] = (
                -min(
                    1.0, max(0.0, -z - 0.715) * 1.29 + max(0.0, y - 0.94) * 0.325 if z < -0.679 else 0.0
                ),
                1.0,
            )
    else:
        pillow(p, 0, 0.826, 0, (0.531, 0.52, 0.461), coat, n=18, steps=12)
        p.ball((0, 0.782, 0.371), (0.348, 0.342, 0.162), FUR, n=24, steps=15)
        p.ball((0, 0.703, -0.433), (0.224, 0.206, 0.222), FUR if bunny else coat)
        p.ring((0, 1.152, 0), 0.363, 0.072, JADE if bunny else DENIM, n=18)
        if bunny:
            pack(p, 0.893, (0.636, 0.728, 0.5), JADE, "f4ac45", True)
            for d in (-1, 1):
                p.rod((0.274 * d, 1.173, 0.311), (0.324 * d, 0.659, 0.39), 0.054, OAK)
            p.ball((0, 1.115, 0.451), (0.155, 0.086, 0.053), JADE)
        else:
            for d in (-1, 1):
                p.ball((0.12 * d, 1.069, 0.436), (0.151, 0.097, 0.065), CORAL, (0, 0, 0.3 * d))
            p.ball((0, 1.057, 0.478), 0.077, RUBY)
        for j, d in enumerate((-1, 1)):
            a = r.joint("arm-" + str(j), (0.437 * d, 1.024, 0))
            a.ball(
                (0.506 * d, 0.893, -0.033 if duck else 0.102),
                (0.156, 0.319, 0.203),
                coat,
                (0.49 if duck else -0.39, 0, 0.242 * d),
                n=14,
                steps=10,
            )
            if duck:
                for k in range(3):
                    a.ball(
                        (0.606 * d, 0.807 - k * 0.041, 0.019 - 0.111 * k),
                        (0.052, 0.135, 0.074),
                        "ffb834",
                        (0.47, 0, 0.23 * d),
                        n=9,
                    )
    for i, d in enumerate((-1, 1)):
        for j, z in enumerate((-0.479, 0.325) if four else (0,)):
            x = (0.287 if four else 0.228) * d
            y = 0.494 if four else 0.432
            l = r.joint("leg-" + str(i * 2 + j if four else i), (x, y, z))
            width = 0.064 if duck else 0.142
            outer = 0.076 if duck else 0.182
            l.loft(
                (x, 0, z),
                [
                    (y * 0.205, width * 0.74),
                    (y * 0.284, width),
                    (y * 0.428, width),
                    (y * 0.531, width * 1.014),
                    (y * 0.61, width),
                    (y * 0.723, width * 1.1),
                    (y * 1.058, outer),
                    (y * 1.181, outer * 0.83),
                ],
                orange if duck else coat,
                n=15,
                smooth=True,
            )
            if fox:
                l.cyl((x, 0.235, z), 0.148, 0.151, paws, 0.163, n=14, bevel=0.023)
            l.ball(
                (x, 0.091 if duck else 0.134, z + 0.051),
                (0.194, 0.091 if duck else 0.134, 0.267 if duck else 0.224),
                orange if duck else paws,
                n=15,
            )
            if duck:
                for k in (-1, 0, 1):
                    l.ball(
                        (x + 0.113 * k, 0.074, z + 0.197),
                        (0.075, 0.058, 0.151),
                        orange,
                        (0, k * 0.24, 0),
                        n=10,
                        steps=6,
                    )
    h = r.joint("head", (0, 1.119, 0.361 if four else 0))
    z = 0.487 if four else 0
    y = 1.547 if four else 1.594
    pillow(h, 0, y, z, (0.609, 0.51, 0.539), coat)
    if capy:
        h.ball((0, y - 0.093, z + 0.463), (0.364, 0.258, 0.209), "92532d", n=20, steps=12)
        for d in (-1, 1):
            h.ball((0.411 * d, y + 0.397, z - 0.072), (0.138, 0.146, 0.106), ink)
            h.ball((0.096 * d, y - 0.07, z + 0.657), (0.046, 0.029, 0.021), DARK, (0, 0, 0.23 * d))
            h.line(
                [
                    (0.331 * d, y + 0.061, z + 0.462),
                    (0.27 * d, y + 0.08, z + 0.499),
                    (0.214 * d, y + 0.066, z + 0.511),
                ],
                0.021,
                DARK,
            )
        mouth(h, 0, y - 0.218, z + 0.644, 0.097)
        h.ball((0, y + 0.603, z), (0.234, 0.199, 0.22), orange, n=17, steps=12)
        # Sleepy crescent eyes stay closed. Only the mandarin leaf flutters.
        start = len(h.points)
        h.rod((0, y + 0.77, z), (0.018, y + 0.864, z), 0.027, TEAK)
        h.ball((0.122, y + 0.796, z), (0.143, 0.045, 0.06), LEAF, (0, 0, -0.27))
        for k in range(start, len(h.points)):
            h.weights[k] = (-max(0.0, h.points[k][0]), 2.0)
    elif duck:
        eyes(h, 0.258, y + 0.052, 0.505, 0.083, 1.1)
        h.ball((0, y - 0.123, 0.562), (0.246, 0.077, 0.203), "ec6522", n=20)
        h.ball((0, y - 0.068, 0.572), (0.26, 0.089, 0.231), orange, n=20)
        for d in (-1, 1):
            h.ball((d * 0.067, y - 0.001, 0.689), (0.017, 0.011, 0.027), "bc541f", n=8, steps=4)
        h.loft(
            ZERO,
            [(2.008, 0.37, 0.33), (2.127, 0.418, 0.368), (2.237, 0.374, 0.336), (2.277, 0.185, 0.152)],
            [DENIM, WHITE, WHITE],
            n=22,
            smooth=True,
        )
        h.ball((0, 2.28, 0), 0.074, CORAL)
        h.box((0.372, 2.119, -0.034), (0.124, 0.053, 0.175), DENIM, 0.021)
    else:
        eyes(h, 0.248, y + 0.017, z + 0.507, 0.075, 1 if bunny or cat else 0.72)
        for d in (-1, 1):
            h.ball((0.122 * d, y - 0.142, z + 0.49), (0.213, 0.143, 0.11), FUR, n=16, steps=9)
            if bunny:
                start = len(h.points)
                h.ball(
                    (0.26 * d, y + 0.676, 0),
                    (0.168, 0.471, 0.158),
                    FUR,
                    (0, 0, -0.27 * d),
                    n=18,
                    steps=13,
                )
                h.ball(
                    (0.26 * d, y + 0.679, 0.092),
                    (0.094, 0.351, 0.093),
                    PINK,
                    (0, 0, -0.27 * d),
                    n=14,
                    steps=10,
                )
                for i in range(start, len(h.points)):
                    h.weights[i] = (-max(0.0, h.points[i][1] - y - 0.4), 2.0)
            else:
                top = 0.934 if fox else 0.773
                h.loft(
                    (0, y, z),
                    [
                        (0.212, 0.216, 0.196, 0.361 * d, -0.013),
                        (0.506, 0.172, 0.124, 0.428 * d, -0.024),
                        (top - 0.137, 0.091, 0.066, 0.489 * d, -0.033),
                        (top, 0.026, 0.022, 0.511 * d, -0.041),
                    ],
                    [coat, coat, DARK if fox else coat],
                    n=14,
                    smooth=True,
                )
                h.ball(
                    (0.445 * d, y + 0.543, z + 0.068),
                    (0.103, 0.183 if fox else 0.123, 0.041),
                    ink if fox else PINK,
                    (-0.203, 0, -d * 0.321),
                )
            mouth(h, 0.048 * d, y - 0.179, z + 0.597, 0.048)
            if cat:
                for k in range(3):
                    a = (k - 1) * 0.14
                    h.rod(
                        (0.324 * d, y - 0.111 + a * 0.29, z + 0.493),
                        (0.738 * d, y - 0.135 + a * 0.73, z + 0.529),
                        0.011,
                        ink,
                        0.003,
                    )
                    h.ball(
                        (0.528 * d, y + 0.086 - k * 0.096, z + 0.253),
                        (0.041, 0.028, 0.131),
                        "bd5621",
                        (0, 0.876 * d, 0),
                        n=9,
                    )
        h.ball((0, y - 0.099, z + 0.598), (0.079, 0.053, 0.043), DARK if fox else "d77865", n=14)
        if bunny:
            flower(h, (0.365, y + 0.392, 0.287), 0.158)
        if cat:
            for j in (-1, 0, 1):
                h.ball(
                    (j * 0.137, y + 0.359, z + 0.361 - abs(j) * 0.017),
                    (0.038, 0.152 - 0.022 * abs(j), 0.057),
                    "ae5529",
                    (-0.721, 0, j * -0.128),
                    n=12,
                )
        if fox:
            for d in (-1, 1):
                h.ball(
                    (0.471 * d, y - 0.124, z + 0.201), (0.19, 0.119, 0.177), FUR, (0, 0.194 * d, 0.4 * d)
                )
                h.ball((0.27 * d, y + 0.163, z + 0.472), (0.078, 0.027, 0.035), FUR, (0, 0, 0.092 * d))
    r.emit()


def build():
    for key in SPAWNS:
        if key in ("momo", "bolt"):
            courier(key)
        elif key in ("shio", "kai"):
            crew(key)
        else:
            animal(key)
