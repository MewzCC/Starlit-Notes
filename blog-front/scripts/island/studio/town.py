"""Drift Island's nine buildings. The shop windows, turbine and orrery are separate meshes."""

from math import cos, sin, pi, tau, atan2, hypot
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
    SKY,
    GLASS,
    PINK,
    ZERO,
    light,
    solid,
    post,
    mix,
)
from terrain import rand, pick

GROUP = "06 • Village houses"
front = (pi / 2, 0, 0)
right = (0, 0, -pi / 2)
LOCATIONS = {
    "about": (-25, -23),
    "work": (24, -25),
    "notes": (25, 23),
    "guestbook": (-25, 23),
    "category": (-9, -24),
    "archive": (-12, 40),
    "tag": (46, 13),
    "search": (17.7, -29),
    "home": (0, 0),
}
SHOWCASE = {}
INDIGO = "355897"
SEA = "0f828e"
RED = "cd412d"
CERAMIC = "f9e3b6"


def stairs(s, w, z):
    for i in range(3):
        s.box(
            (0, 0.12 + 0.145 * i, z - 0.36 * i),
            (w - 0.04 * i, 0.22 + 0.145 * i, 0.45),
            OAK if i % 2 else CEDAR,
            0.035,
        )


def pipe(s, x, z, h):
    s.box((x, h, z), (0.84, 2.6, 0.88), TEAK, 0.09)
    for k in range(4):
        s.box((x, h + 0.28 * k, z), (0.87, 0.064, 0.91), OAK)
    s.box((x, h + 1.22, z), (1.04, 0.29, 1.12), IVORY, 0.04)
    s.box((x, h + 1.38, z), (0.69, 0.06, 0.75), INK)
    s.cyl((x, h + 1.6, z), 0.24, 0.4, STEEL, n=10)
    s.cyl((x, h + 1.9, z), 0.48, 0.24, INK, 0.12, n=10)


def window(s, g, x, y, z, w, h, color, side=0, grille=True):
    rot = (0, side * pi / 2, 0)
    dx, dz = round(sin(rot[1])), round(cos(rot[1]))

    def plate(m, a, b, out, ww, hh, d, c):
        m.box((x + dz * a + dx * out, y + b, z - dx * a + dz * out), (ww, hh, d), c, 0.025, rot)

    plate(s, 0, 0, 0, w + 0.32, h + 0.32, 0.23, color)
    plate(s, 0, 0, 0.085, w + 0.13, h + 0.13, 0.15, INK)
    plate(g, 0, 0, 0.179, w, h, 0.045, GLASS)
    plate(s, 0, -h * 0.5 - 0.15, 0.12, w + 0.52, 0.16, 0.52, WHITE)
    if grille:
        plate(s, 0, 0.11, 0.24, w + 0.06, 0.084, 0.081, IVORY)
        plate(s, 0, 0, 0.24, 0.087, h, 0.081, IVORY)
    else:
        for k in (-0.3, 0, 0.3):
            plate(s, w * k, 0, 0.24, 0.074, h, 0.081, IVORY)
        plate(s, 0, h * 0.23, 0.24, w, 0.072, 0.081, IVORY)
    for k in [-0.32, 0.16]:
        plate(s, k * w, h * 0.34, 0.21, w * 0.26, 0.041, 0.026, "95d9ef")


def planter(s, x, y, z, length):
    s.box((x, y, z), (length, 0.42, 0.54), OAK, 0.045)
    s.box((x, y + 0.19, z), (length + 0.12, 0.085, 0.65), CEDAR, 0.022)
    n = max(1, round(length / 0.3))
    for i in range(n):
        cx = x - length * 0.46 + length * 0.92 * i / max(1, n - 1)
        s.ball((cx, y + 0.32, z), (0.23, 0.23, 0.28), pick((LEAF, "338858", "99bf42")), n=7, steps=4)
        s.ball((cx + 0.07, y + 0.51, z + 0.12), 0.132, pick((WHITE, CORAL, PINK, HONEY)), n=6, steps=4)


def pitched(s, y, rise, w, d, palette, ridge):
    a = atan2(rise, w / 2)
    length = hypot(w / 2, rise)
    for side in (-1, 1):
        s.box(
            (side * w / 4, y + 0.5 * rise, 0), (length + 0.32, 0.42, d), ridge, 0.065, (0, 0, -a * side)
        )
        # Courses overlap with a stagger; each pantile has a curved lip.
        for row in range(8):
            for i in range(13):
                t = (row + 0.58) / 8
                x = side * w * 0.5 * t
                z = -d * 0.5 + (i + 0.5) * d / 13
                s.box(
                    (x, y + rise * (1 - t) + 0.24, z),
                    (length * 0.144, 0.24, d / 13 + 0.002),
                    palette[(row * 3 + i * 2 + (row * i) % 3) % len(palette)],
                    0.067,
                    (0, 0, -a * side + 0.082 * side),
                )
        for end in (-1, 1):
            s.box(
                (side * w / 4, y + 0.5 * rise + 0.02, end * (d / 2 + 0.08)),
                (length + 0.66, 0.44, 0.24),
                IVORY,
                0.038,
                (0, 0, -a * side),
            )
        s.rod(
            (side * (w / 2 + 0.07), y - 0.19, -d / 2),
            (side * (w / 2 + 0.07), y - 0.19, d / 2),
            0.12,
            STEEL,
            n=10,
        )
    s.rod((0, y + rise + 0.27, -d / 2 - 0.26), (0, y + rise + 0.27, d / 2 + 0.26), 0.245, ridge, n=12)
    for end in (-1, 1):
        s.poly(
            [
                (-w / 2, y, end * (d / 2 - 0.69)),
                (w / 2, y, end * (d / 2 - 0.69)),
                (0, y + rise, end * (d / 2 - 0.69)),
            ],
            CERAMIC,
            end < 0,
        )
        s.box((0, y + 0.05, end * (d / 2 - 0.59)), (w - 0.7, 0.22, 0.16), ridge)
        s.cyl((0, y + rise * 0.46, end * (d / 2 - 0.585)), 0.67, 0.22, ridge, rot=front, n=22)
        s.cyl((0, y + rise * 0.46, end * (d / 2 - 0.44)), 0.53, 0.12, GLASS, rot=front, n=22)
        s.ring((0, y + rise * 0.46, end * (d / 2 - 0.37)), 0.49, 0.068, WHITE, front, n=24)
        for rot in [0, pi / 2]:
            s.box((0, y + rise * 0.46, end * (d / 2 - 0.36)), (0.063, 1, 0.09), IVORY, rot=(0, 0, rot))


def awning(s, x, y, z, w, d, col, other=IVORY):
    n = round(w / 0.52)
    for i in range(n):
        px = x + (i + 0.5) * w / n - w / 2
        hue = col if i % 2 == 0 else other
        s.box((px, y, z + d / 2), (w / n + 0.004, 0.139, d + 0.18), hue, 0.025, (0.37, 0, 0))
        s.box((px, y - d * 0.21 - 0.08, z + d), (w / n + 0.004, 0.3, 0.12), hue, 0.036)
        s.cyl((px, y - d * 0.21 - 0.194, z + d), w / n * 0.5, 0.115, hue, rot=front, n=12)
    s.rod((x - w / 2, y + 0.24, z), (x + w / 2, y + 0.24, z), 0.076, TEAK)


def shop(key, s, g, parts, x, z):
    bookstore = key == "notes"
    garage = key == "work"
    tag = "BOOKS" if bookstore else "GARAGE" if garage else "POST"
    paint = TEAL if garage else RED if bookstore else INDIGO
    door = "24887e" if bookstore else CORAL if not garage else "ec772f"
    frame = TEAK if bookstore else SEA if garage else INDIGO
    s.box((0, 0.27, 0), (8.34, 0.52, 6.6), "926348", 0.114)
    s.box((0, 0.61, 0), (8.27, 0.33, 6.47), IVORY, 0.082)
    s.box(
        (0, 3.02, 0),
        (7.55, 5.08, 5.86),
        ("f6cb76" if bookstore else "62bcb2" if garage else "f2e7be"),
        0.145,
    )
    for j in range(11):
        s.box(
            (0, 1.1 + j * 0.408, 0),
            (7.6, 0.048, 5.92),
            "dbab67" if bookstore else "459f9b" if garage else "d8b284",
        )
    for a in (-1, 1):
        for b in (-1, 1):
            s.box((a * 3.7, 3.08, b * 2.9), (0.36, 5.08, 0.36), frame, 0.062)
        for sidewin in (-1.32, 1.32):
            window(s, g, a * 3.805, 3.14, sidewin, 1.63, 1.98, IVORY, a)
            light(x + a * 4.1, 3.18, z + sidewin, 3.2)
        s.box((a * 3.85, 1.03, 0), (0.18, 0.45, 5.86), frame)
        s.box((a * 3.84, 4.81, 0), (0.24, 0.17, 6.14), frame)
    for a in (-2, 2):
        window(s, g, a, 3.13, -2.98, 1.88, 2.2, frame, side=2)
    s.box((0, 5.44, 0), (8.08, 0.38, 6.41), frame, 0.065)
    if garage:
        # Sawtooth workshop with rooftop solar cells, folding steel bay and a wrench.
        for side in (-1, 1):
            s.box((side * 2.13, 6, 0), (4.56, 0.47, 7.17), INK, 0.09, (0, 0, -0.23 * side))
            for k in range(12):
                s.box(
                    (side * 2.13, 6.27, (k - 5.5) * 0.59),
                    (4.56, 0.24, 0.58),
                    "208d88" if k % 2 else "109f96",
                    0.052,
                    (0, 0, -0.23 * side),
                )
            for i in range(3):
                for j in range(4):
                    xx = (i - 1) * 1.02
                    shade = "284d6f" if (i + j) % 2 else "325d7b"
                    s.box(
                        (side * (2.25 + xx), 6.61 - 0.23 * xx, (j - 1.5) * 0.96),
                        (0.996, 0.126, 0.918),
                        shade,
                        0.014,
                        (0, 0, -0.23 * side),
                    )
            s.box((side * 2.21, 6.12, 3.61), (4.78, 0.37, 0.25), IVORY, 0.04, (0, 0, -0.23 * side))
        s.box((0, 6.61, 0), (0.44, 0.42, 7.51), IVORY, 0.089)
        s.box((-0.97, 2.48, 3.05), (4.55, 3.74, 0.43), INK, 0.08)
        for k in range(7):
            s.box(
                (-0.97, 1.02 + k * 0.458, 3.301),
                (4.1, 0.425, 0.16),
                "516e7e" if k > 1 else "335264",
                0.021,
            )
        for k in range(3):
            g.box((-2.29 + 1.32 * k, 3.61, 3.43), (1.1, 0.29, 0.105), SKY, 0.023)
        for side in (-1, 1):
            s.box((-0.97 + side * 2.17, 2.39, 3.28), (0.21, 3.5, 0.36), HONEY)
            for k in range(6):
                s.box(
                    (-0.97 + side * 2.17, 0.93 + k * 0.56, 3.472),
                    (0.234, 0.21, 0.045),
                    INK,
                    rot=(0, 0, 0.3),
                )
        s.box((2.52, 2.38, 3.03), (1.48, 3.37, 0.285), door, 0.042)
        window(s, g, 2.52, 3.06, 3.2, 0.91, 1.12, IVORY)
        s.box((-0.74, 4.95, 3.3), (5.32, 1.14, 0.47), INK, 0.107)
        s.label(tag, (-0.74, 4.95, 3.57), 0.82, WHITE)
        s.ring((2.67, 4.91, 3.46), 0.59, 0.147, HONEY, front, n=18)
        s.rod((2.29, 4.55, 3.55), (3.02, 5.31, 3.55), 0.107, IVORY)
        for dx in (-0.5, 0.5):
            s.cyl((2.72 + dx, 0.77, 3.75), 0.41, 0.94, HONEY, n=14)
            for dh in (-0.19, 0.19):
                s.cyl((2.72 + dx, 0.77 + dh, 3.75), 0.419, 0.11, INK, n=14)
        solid(x + 2.72, 0.66, z + 3.75, 1.82, 1.28, 0.93)
        pipe(s, -2.56, -2.51, 6.6)
    else:
        pitched(
            s,
            5.52,
            3.05,
            8.94,
            7.17,
            (
                ("e85430", "ff653d", "ed4627", "f45a33", "e34a26")
                if bookstore
                else ("2b659e", "346ecc", "488bbc", "477db2", "427bbc")
            ),
            RED if bookstore else INDIGO,
        )
        pipe(s, -2.71 if bookstore else 2.6, -1.94, 6.84)
        stairs(s, 2.67, 4.09)
        s.box((0, 2.42, 3.02), (1.98, 3.72, 0.39), frame, 0.086)
        s.box((0, 2.38, 3.245), (1.64, 3.45, 0.16), door, 0.05)
        g.box((0, 2.93, 3.361), (1.29, 1.87, 0.11), GLASS, 0.063)
        s.box((0, 3.21, 3.42), (1.37, 0.09, 0.07), IVORY)
        s.box((0, 1.3, 3.332), (1.29, 0.78, 0.116), TEAL if bookstore else RED, 0.02)
        s.ball((0.57, 1.95, 3.47), 0.113, HONEY)
        for side in (-1, 1):
            window(s, g, side * 2.33, 2.79, 2.96, 1.87, 2.39, frame)
            planter(s, side * 2.33, 1.34, 3.41, 2.11)
            light(x + 2.33 * side, 2.71, z + 3.45, 4.26)
        s.box((0, 4.99, 3.15), (5.31, 1.09, 0.37), IVORY, 0.081)
        s.box((0, 4.98, 3.37), (5.04, 0.88, 0.146), frame, 0.044)
        s.label(tag, (0, 4.99, 3.462), 0.719, WHITE)
        if bookstore:
            awning(s, 0, 4.13, 3.15, 7.97, 1.28, CORAL)
            s.box((-2.59, 0.89, 4.12), (1.86, 1.76, 0.76), TEAK, 0.046)
            for j in range(2):
                for i in range(8):
                    hue = (MINT, IVORY, CORAL, HONEY, BLUE, TEAL)[(j * 3 + i) % 6]
                    s.box((-3.31 + i * 0.21, 0.5 + j * 0.77, 4.38), (0.17, rand(0.44, 0.66), 0.41), hue)
            s.box((-2.59, 0.87, 4.43), (1.86, 0.097, 0.38), OAK)
            # Oversized open book as a ridge ornament.
            for side in (-1, 1):
                for j, hue in enumerate((RED, WHITE, IVORY)):
                    s.box(
                        (side * 0.83, 9.17 + j * 0.12, 0.32),
                        (1.78, 0.15, 2.06 - 0.08 * j),
                        hue,
                        0.037,
                        (0, 0, side * (0.31 + 0.038 * j)),
                    )
            solid(x - 2.59, 0.9, z + 4.12, 1.86, 1.8, 0.97)
        else:
            awning(s, 0, 4.12, 3.15, 2.78, 1.34, INDIGO)
            s.box((-2.33, 0.91, 4.24), (1.84, 1.81, 1.01), BLUE, 0.133)
            s.cyl((-2.33, 1.85, 4.24), 0.92, 1.01, BLUE, rot=front, n=24)
            s.box((-2.33, 1.9, 4.781), (1.22, 0.184, 0.064), INK)
            s.box((-2.33, 1.25, 4.805), (0.91, 0.45, 0.05), IVORY)
            for a in (-1, 1):
                s.rod((-2.33, 1.19, 4.84), (-2.33 + a * 0.433, 1.45, 4.84), 0.029, CORAL)
            s.box((2.58, 0.63, 4.29), (1.64, 1.23, 1.19), OAK, 0.081)
            s.box((2.58, 1.3, 4.29), (0.24, 0.09, 1.25), IVORY)
            solid(x + 2.58, 0.63, z + 4.29, 1.72, 1.34, 1.3)
            solid(x - 2.33, 1.32, z + 4.24, 1.87, 2.74, 1.1)
            # Brass weather vane.
            s.cyl((0, 9.5, 0), 0.055, 1.76, TEAK)
            s.rod((-1.16, 10.04, 0), (1.17, 10.04, 0), 0.058, HONEY)
            s.poly([(0.78, 10.46, 0), (0.78, 9.66, 0), (1.66, 10.04, 0)], HONEY)
            s.box((-0.99, 10.04, 0), (0.56, 0.52, 0.08), HONEY)
        solid(x, 0.33, z + 3.62, 2.74, 0.67, 1.42)
    solid(x, 0.39, z, 8.34, 0.78, 6.6)
    solid(x, 3.12, z + 0.115, 7.94, 5.59, 6.17)
    solid(x, 5.62, z, 8.77, 0.43, 7.22)
    for sign in (-1, 1):
        if not garage:
            solid(x + sign * 2.33, 1.48, z + 3.38, 2.16, 0.85, 0.65)
        if garage:
            light(x + sign * 2.1, 3.6, z + 3.51, 3.3)


def tower(s, g, x, z):
    s.cyl((0, 0.39, 0), 3.41, 0.71, "997958", 3.21, n=32, bevel=0.09)
    s.cyl((0, 0.79, 0), 3.25, 0.25, IVORY, n=32, bevel=0.051)
    for i in range(7):
        r = 2.46 - i * 0.144
        h = 1.29
        y = 0.88 + h * (i + 0.5)
        hue = IVORY if i % 2 == 0 else CORAL
        s.cyl((0, y, 0), r, h + 0.012, hue, r - 0.144, n=32, smooth=True)
        s.cyl((0, y - h * 0.49, 0), r + 0.04, 0.087, WHITE if i % 2 == 0 else RED, r + 0.02, n=32)
    s.box((0, 2.18, 2.3), (1.73, 2.53, 0.46), TEAK, 0.14)
    s.box((0, 2.14, 2.54), (1.42, 2.37, 0.15), TEAL, 0.096)
    for j in range(-2, 3):
        s.box((0.247 * j, 1.623, 2.631), (0.214, 0.86, 0.043), "007977", 0.018)
    for d in (-1, 1):
        s.rod((d * 0.928, 0.68, 3.153), (d * 0.928, 1.615, 3.153), 0.062, TEAK)
        s.rod((d * 0.96, 0.184, 4.071), (d * 0.96, 1.039, 4.071), 0.061, TEAK)
        s.rod((d * 0.96, 1.039, 4.071), (d * 0.928, 1.615, 3.153), 0.067, OAK)
        s.ball((d * 0.96, 1.039, 4.071), 0.09, HONEY, n=9, steps=5)
        s.box((d * 0.783, 3.716, 2.262), (0.45, 0.854, 0.43), INK, 0.053)
        g.box((d * 0.783, 3.69, 2.419), (0.316, 0.473, 0.21), HONEY, 0.036)
        light(x + d * 0.78, 3.745, z + 2.56, 2.442)
    s.cyl((0, 2.61, 2.671), 0.411, 0.11, INK, rot=front, n=20)
    g.cyl((0, 2.61, 2.756), 0.306, 0.1, SKY, rot=front, n=20)
    s.ball((0.43, 1.99, 2.71), 0.093, HONEY)
    stairs(s, 2, 3.98)
    s.box((0, 0.84, 3.129), (1.861, 0.197, 0.468), OAK, 0.058)
    s.ring((0, 2.61, 2.824), 0.32, 0.03, HONEY, front, n=20)
    for rot in (0, pi / 2):
        s.box((0, 2.61, 2.824), (0.042, 0.641, 0.032), IVORY, rot=(0, 0, rot))
    for i in range(5):
        a = i * 2.36 - 0.7
        y = 3.83 + i * 1.17
        r = 2.56 - y * 0.111
        center = (r * sin(a), y, r * cos(a))
        s.cyl(center, 0.458, 0.27, INK, 0.446, (pi / 2, a, 0), n=17)
        s.ring(
            (center[0] + 0.137 * sin(a), y, center[2] + 0.137 * cos(a)),
            0.397,
            0.082,
            HONEY,
            (pi / 2, a, 0),
            n=17,
        )
        g.cyl(
            (center[0] + 0.16 * sin(a), y, center[2] + 0.16 * cos(a)),
            0.332,
            0.077,
            SKY,
            rot=(pi / 2, a, 0),
            n=17,
        )
    s.cyl((0, 9.74, 0), 1.51, 0.84, INK, 2.47, n=28)
    s.cyl((0, 10.22, 0), 2.73, 0.25, STEEL, n=32, bevel=0.052)
    s.ring((0, 10.31, 0), 2.64, 0.095, HONEY, n=32)
    for i in range(18):
        a = i * tau / 18
        s.cyl((2.49 * cos(a), 10.85, 2.49 * sin(a)), 0.051, 1.05, INK, n=7)
    for y in (10.86, 11.41):
        s.ring((0, y, 0), 2.49, 0.073, INK, n=36)
    s.cyl((0, 10.68, 0), 1.64, 0.69, RED, n=22)
    g.cyl((0, 12, 0), 1.46, 1.91, "ffcf63", n=12)
    for i in range(12):
        a = i * tau / 12
        s.cyl((1.5 * cos(a), 12, 1.5 * sin(a)), 0.075, 2.05, INK, n=8)
    for y in (11.13, 12.86, 13.14):
        s.cyl((0, y, 0), 1.73, 0.136, INK, n=24)
    s.cyl((0, 13.14, 0), 2.08, 0.19, HONEY, n=24)
    s.loft(
        ZERO,
        [(13.21, 2.21), (13.51, 1.95), (14.31, 0.86), (14.69, 0.24)],
        ["e6412a", CORAL, "fe7142"],
        n=20,
    )
    for i in range(8):
        a = i * tau / 8
        s.rod((2.21 * cos(a), 13.21, 2.21 * sin(a)), (0.32 * cos(a), 14.63, 0.32 * sin(a)), 0.055, RED)
    s.cyl((0, 15.06, 0), 0.085, 1.09, INK)
    s.ball((0, 15.69, 0), 0.212, HONEY)
    light(x, 12, z, 10.5)
    post(x, z, 3.36, 0.89)
    solid(x, 5.31, z, 4.93, 9.01, 4.93, "cone", topRadius=1.47)
    post(x, z, 2.73, 1.5, 9.81)
    post(x, z, 1.68, 2.33, 11)
    solid(x, 0.48, z + 3.49, 1.93, 0.96, 1.34)


def mill(s, g, p, x, z):
    s.cyl((0, 0.28, 0), 2.82, 0.53, "9c7250", 2.68, n=18, bevel=0.06)
    s.cyl((0, 3.47, -0.26), 2.51, 6.28, CERAMIC, 1.65, n=16)
    for j in range(9):
        radius = 2.47 - j * 0.089
        s.cyl((0, 0.914 + 0.648 * j, -0.26), radius, 0.047, "deb37d", n=16)
    for i in range(16):
        a = i * tau / 16
        s.rod(
            (2.51 * sin(a), 0.42, 2.51 * cos(a) - 0.26),
            (1.65 * sin(a), 6.61, 1.65 * cos(a) - 0.26),
            0.07,
            OAK,
            n=5,
        )
    for y, r in [(0.65, 2.52), (2.73, 2.22), (4.9, 1.96), (6.49, 1.8)]:
        s.ring((0, y, -0.26), r, 0.132, CEDAR, n=24)
    s.cyl((0, 6.69, -0.26), 2.34, 0.39, TEAK, n=20)
    s.loft(
        (0, 0, -0.26),
        [(6.86, 2.43), (7.76, 1.97), (8.64, 1.26), (9.6, 0.16)],
        [RED, CORAL, "fa8145"],
        n=16,
    )
    s.ball((0, 9.69, -0.26), 0.23, HONEY)
    s.box((0, 1.55, 2.09), (1.67, 2.39, 0.51), TEAK, 0.081)
    s.box((0, 1.54, 2.37), (1.33, 2.17, 0.13), TEAL, 0.06)
    g.cyl((0, 1.83, 2.49), 0.341, 0.14, HONEY, rot=front)
    s.ring((0, 1.83, 2.562), 0.329, 0.053, INK, front, n=17)
    for rot in (0, pi / 2):
        s.box((0, 1.83, 2.578), (0.038, 0.624, 0.045), IVORY, rot=(0, 0, rot))
    s.ball((0.431, 1.183, 2.49), 0.096, HONEY)
    s.cyl((0, 0.188, 2.661), 0.899, 0.347, TEAK, n=14, bevel=0.052)
    s.cyl((0, 0.38, 2.353), 0.852, 0.285, OAK, n=14, bevel=0.056)
    post(x, z + 2.67, 0.889, 0.37)
    for side in (-1, 1):
        window(s, g, side * 1.99, 3.65, -0.26, 1.03, 1.29, TEAK, side)
    s.rod((0, 5.93, 1.28), (0, 5.93, 2.74), 0.39, TEAK)
    hub = Part()
    hub.cyl((0, 0, 0.14), 0.51, 0.7, RED, rot=front, n=18)
    hub.cyl((0, 0, 0.51), 0.394, 0.16, HONEY, rot=front, n=18)
    hub.ball((0, 0, 0.64), 0.225, WHITE)
    for i in range(4):
        blade = Part()
        blade.box((0, 2, 0), (0.158, 4.37, 0.17), TEAK, 0.04)
        blade.box((0.51, 2.7, 0), (0.97, 2.98, 0.095), WHITE, 0.017)
        for j in (0, 1, 2, 3, 4, 5):
            blade.box((0.54, 1.28 + j * 0.57, 0.061), (1.08, 0.055, 0.104), OAK)
        blade.box((1.035, 2.7, 0.025), (0.096, 3.021, 0.13), CEDAR)
        blade.box((0.53, 3.89, 0.069), (0.94, 0.31, 0.039), CORAL)
        hub.join(blade, rot=(0, 0, pi * 0.195 + i * pi / 2))
    p["Rotor"] = (hub, (0, 5.93, 2.8))
    solid(x, 3.28, z - 0.26, 5.04, 6.6, 5.04, "cone", topRadius=1.66)
    post(x, z, 2.8, 0.53)
    solid(x, 1.48, z + 2.24, 1.65, 2.74, 0.51)
    light(x, 1.87, z + 2.65, 3.84)


def plaza(s, g, p):
    s.cyl((0, 0.252, 0), 3.23, 0.27, CEDAR, n=48, bevel=0.063)
    s.cyl((0, 0.46, 0), 3.19, 0.226, IVORY, n=48, bevel=0.064)
    s.cyl((0, 0.61, 0), 2.93, 0.19, MINT, n=48)
    for i in range(8):
        a = tau * i / 8
        s.cyl((2.67 * cos(a), 0.77, 2.67 * sin(a)), 0.19, 0.2, TEAL, n=10)
        g.ball((2.67 * cos(a), 0.86, 2.67 * sin(a)), 0.136, HONEY, n=8, steps=5)
        light(2.67 * cos(a), 0.92, 2.67 * sin(a), 1.84)
    s.cyl((0, 1.11, 0), 1.11, 1.12, INK, 0.74, n=20)
    s.ring((0, 1.49, 0), 0.88, 0.147, HONEY, n=24)
    center = Part()
    center.ball(ZERO, 1.26, HONEY, n=24, steps=14)
    center.ring(ZERO, 1.37, 0.052, CORAL, (0.28, 0, 0.35), n=32)
    center.ring(ZERO, 1.93, 0.132, TEAL, (0.39, 0, 0.67), n=48)
    center.ring(ZERO, 2.19, 0.083, IVORY, (1.15, 0, -0.36), n=48)
    center.ring(ZERO, 2.5, 0.085, CORAL, (1.59, 0.24, 0.23), n=48)
    center.ball((1.73, 1.01, -0.7), 0.366, MINT)
    center.ball((-2.34, 0.12, 0.63), 0.28, RED)
    p["Orrery"] = (center, (0, 3.64, 0))
    post(0, 0, 3.23, 0.61)
    post(0, 0, 0.99, 1.63)
    post(0, 0, 1.36, 2.7, 2.23)
    light(0, 3.64, 0, 5.1)


def market(s, g, x, z, paint=CORAL, word="MARKET", scale=1):
    s.box((0, 0.25, 0), (4.6, 0.46, 3.95), CEDAR, 0.075)
    s.box((0, 1.88, -0.46), (4.36, 3.27, 2.94), CERAMIC, 0.095)
    s.box((0, 2.31, 1.03), (3.94, 2.43, 0.26), TEAK)
    s.box((0, 1.02, 1.48), (4.77, 1.54, 1.28), TEAL, 0.051)
    for side in (-1, 1):
        s.box((side * 2.161, 2, 1.3), (0.19, 3.56, 0.22), TEAK)
        window(s, g, side * 2.21, 2.29, -0.41, 1.41, 1.1, paint, side)
        light(x + side * 2.33 * scale, 2.86 * scale, z + 1.21 * scale, 3)
    for i in range(9):
        s.box(((i - 4) * 0.51, 1, 2.133), (0.43, 1.1, 0.05), mix(TEAL, WHITE, 0.15 * (i % 2)), 0.011)
    for i in range(4):
        s.box(((i - 1.5) * 1.12, 1.87, 1.6), (1.07, 0.39, 1.18), OAK, 0.044)
        for j in range(9):
            px = (i - 1.5) * 1.12 + (j % 3 - 1) * 0.29
            pz = 1.59 + (j // 3 - 1) * 0.295
            s.ball(
                (px, 2.053 + rand(0, 0.12), pz),
                0.189,
                [HONEY, "db4141", "8dcb50", "fa9244"][i],
                n=7,
                steps=4,
            )
    s.box((0, 3.76, -0.28), (5.29, 0.34, 3.74), TEAL, 0.05)
    for i in range(9):
        s.box(((i - 4) * 0.59, 3.99, -0.32), (0.598, 0.18, 3.87), paint if i % 2 == 0 else IVORY, 0.042)
    awning(s, 0, 3.66, 1.13, 5.24, 1.34, paint)
    s.box((0, 4.57, 1.19), (3.71, 1.04, 0.29), INK, 0.071)
    s.box((0, 4.59, 1.36), (3.53, 0.88, 0.12), TEAL, 0.041)
    s.label(word, (0, 4.57, 1.47), 0.56 if len(word) < 8 else 0.45, WHITE)
    solid(x, 1.76 * scale, z - 0.42 * scale, 4.45 * scale, 3.54 * scale, 3.24 * scale)
    solid(x, 0.97 * scale, z + 1.52 * scale, 4.81 * scale, 1.95 * scale, 1.34 * scale)


def camp(s, g, x, z, color=CORAL):
    s.box((0, 0.13, 0), (4.36, 0.25, 3.95), TEAK, 0.065)
    s.box((0, 0.291, 0), (4.06, 0.105, 3.86), IVORY)
    for side in (-1, 1):
        s.box((side * 1.12, 1.91, 0), (4.12, 0.115, 4.29), color, 0.041, (0, 0, -side * 0.985))
        for end in (-1, 1):
            s.rod((side * 2.32, 0.21, end * 2.13), (-side * 0.23, 3.97, end * 2.13), 0.09, OAK)
            s.rod((0, 3.61, end * 2.17), (side * 2.72, 0.18, end * 2.57), 0.028, IVORY)
        s.box((side * 1.61, 1.189, 0), (0.23, 0.158, 4.32), IVORY, rot=(0, 0, -side * 0.985))
        s.poly(
            [(0, 3.56, 2.077), (side * 2.1, 0.32, 2.077), (side * 0.81, 0.32, 2.077)],
            mix(color, HONEY, 0.28),
            side < 0,
        )
        s.box((side * 0.5, 0.49, 1.04), (0.95, 0.27, 1.89), TEAL if side < 0 else INDIGO, 0.119)
        s.cyl((side * 0.52, 0.71, 0.39), 0.245, 0.94, IVORY, rot=right)
    s.poly([(-2.15, 0.33, -2.05), (0, 3.6, -2.05), (2.15, 0.33, -2.05)], mix(color, INK, 0.4))
    s.rod((0, 3.58, -2.34), (0, 3.58, 2.34), 0.102, TEAK)
    s.cyl((2.7, 2.18, 0.24), 0.078, 4.32, CEDAR)
    s.rod((2.7, 3.34, 0.24), (2.7, 3.34, 1.19), 0.071, TEAK)
    g.cyl((2.7, 2.81, 1), 0.249, 0.63, HONEY, n=10)
    s.cyl((2.7, 3.21, 1), 0.339, 0.19, INK, 0.17, n=10)
    s.cyl((2.7, 2.48, 1), 0.288, 0.12, INK, n=10)
    solid(x, 1.47, z, 4.33, 2.96, 4.26)
    post(x + 2.7, z + 0.24, 0.098, 4.36)
    light(x + 2.74, 2.86, z + 1, 3.49)


def telescope(s, g, x, z):
    s.cyl((0, 0.27, 0), 2.68, 0.48, TEAK, n=24, bevel=0.092)
    s.cyl((0, 0.58, 0), 2.56, 0.24, OAK, n=24, bevel=0.045)
    for i in range(12):
        a = i * pi / 6
        s.box((2.32 * cos(a), 0.71, 2.32 * sin(a)), (0.31, 0.038, 0.089), IVORY, rot=(0, -a, 0))
    for i in range(3):
        a = i * tau / 3
        s.rod((1.58 * cos(a), 0.73, 1.58 * sin(a)), (0, 3.62, 0), 0.221, CEDAR, 0.117)
        s.cyl((1.52 * cos(a), 0.79, 1.52 * sin(a)), 0.28, 0.24, INK)
        s.rod(
            (1.58 * cos(a), 0.73, 1.58 * sin(a)),
            (0.76 * cos(a), 2.31, 0.76 * sin(a)),
            0.233,
            STEEL,
            0.21,
        )
    s.ball((0, 3.44, 0), 0.62, BLUE)
    tube = Part()
    for dx, r, length, color in [
        (-2.12, 0.28, 0.91, INK),
        (-1.47, 0.48, 0.73, HONEY),
        (-0.43, 0.62, 1.69, IVORY),
        (1, 0.77, 1.39, "8bdadd"),
        (1.8, 0.87, 0.32, INDIGO),
        (0.3, 0.76, 0.22, HONEY),
        (-0.83, 0.67, 0.14, TEAL),
    ]:
        tube.cyl((dx, 0, 0), r, length, color, rot=right, n=18, bevel=0.043)
    tube.cyl((1.99, 0, 0), 0.717, 0.13, INK, rot=right, n=18)
    tube.cyl((2.08, 0, 0), 0.604, 0.12, SKY, rot=right, n=18)
    tube.ring((2.166, 0, 0), 0.51, 0.067, WHITE, right, n=20)
    tube.rod((-0.57, 0.82, 0), (0.81, 0.82, 0), 0.138, INDIGO)
    s.join(tube, (0, 4.03, 0), (0, 0, 0.43))
    post(x, z, 2.66, 0.73)
    solid(x, 2, z, 3.31, 2.63, 3.31, "cone", topRadius=0.58)
    solid(x, 4, z, 4.39, 1.74, 1.6)
    light(x + 2.01, 4.87, z, 3.47, SKY)


def build():
    for key, (x, z) in LOCATIONS.items():
        s = Part()
        g = Part()
        p = {}
        if key == "about":
            tower(s, g, x, z)
        if key in ("notes", "guestbook", "work"):
            shop(key, s, g, p, x, z)
        if key == "category":
            mill(s, g, p, x, z)
        if key == "archive":
            camp(s, g, x, z)
        if key == "tag":
            market(s, g, x, z)
        if key == "search":
            telescope(s, g, x, z)
        if key == "home":
            plaza(s, g, p)
        s.emit("Stop-" + key, GROUP, (x, 0, z), station=key)
        whole = Part()
        whole.join(s)
        if g.faces:
            g.emit("Glass-" + key, GROUP, (x, 0, z), kind="glass" if key != "archive" else "light")
            # Brighter blue panes read well in the small postcards.
            whole.join(g)
        for name, (part, (dx, h, dz)) in p.items():
            part.emit(name, GROUP, (x + dx, h, z + dz), kind="paint")
            whole.join(part, (dx, h, dz))
        SHOWCASE[key] = whole
    for x, z, paint, word in [(32, -27, HONEY, "CITRUS"), (29, 10, MINT, "ARCADE")]:
        s = Part()
        g = Part()
        market(s, g, x, z, paint, word, 0.82)
        s.emit(word, GROUP, (x, 0, z), scale=0.82)
        g.emit(word + "-windows", GROUP, (x, 0, z), kind="glass", scale=0.82)
    for x, z, color in [(13, 41, HONEY), (31, 31, TEAL)]:
        s = Part()
        g = Part()
        camp(s, g, x, z, color)
        s.emit("Pup tent", GROUP, (x, 0, z))
        g.emit("Camping lamps", GROUP, (x, 0, z), kind="light")
