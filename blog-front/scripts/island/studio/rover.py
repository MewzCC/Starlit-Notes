"""Little two-tone coastal rescue van with independent wheels, lamps and body roll."""

from math import pi, tau, cos, sin
from geometry import Part, WHITE, IVORY, INK, STEEL, CEDAR, OAK, TEAK, HONEY, MINT, TEAL, GLASS, ZERO

GARAGE = "09 • Saltwind van"
FACE = (pi / 2, 0, 0)
SIDE = (0, 0, pi / 2)
PAINT = "fb5b29"
SHADE = "ac3922"
BUTTER = "fff2cc"
RUBBER = "172331"
CHROME = "91a7a6"
PANE = "19425a"
ORIGIN = (0, 0.196, 8)
CAR = {}


def board(c, flash):
    b = Part()
    b.loft(
        ZERO,
        [
            (-1.155, 0.194, 0.025),
            (-1.09, 0.261, 0.041),
            (-0.686, 0.317, 0.058),
            (-0.11, 0.343, 0.062),
            (0.428, 0.314, 0.065),
            (0.833, 0.247, 0.055, 0, -0.024),
            (1.078, 0.123, 0.038, 0, -0.067),
            (1.179, 0.013, 0.018, 0, -0.106),
        ],
        c,
        n=20,
        rot=FACE,
        smooth=True,
    )
    for side in (-1, 1):
        b.box((side * 0.057, 0.065, -0.106), (0.056, 0.008, 1.75), flash, 0.003)
        b.rod((side * 0.057, 0.062, 0.724), (side * 0.057, 0.109, 1.062), 0.021, flash, 0.014)
    b.ball((0, 0.124, -0.884), (0.024, 0.127, 0.115), flash, (-0.44, 0, 0))
    b.cyl((0, 0.08, 0.542), 0.111, 0.014, flash, n=16)
    b.cyl((0, 0.09, 0.542), 0.073, 0.008, c, n=14)
    return b


def wheels(d):
    tire = Part()
    tire.cyl(ZERO, 0.372, 0.311, RUBBER, rot=SIDE, n=28, bevel=0.038, smooth=True)
    for j in range(22):
        a = tau * j / 22
        tire.box(
            (0, 0.371 * cos(a), 0.371 * sin(a)),
            (0.266, 0.025, 0.071),
            "253340",
            0.009,
            (a, 0, 0.048 * (-1) ** j),
        )
    tire.ring((d * 0.142, 0, 0), 0.291, 0.026, "344854", SIDE, n=24)
    tire.cyl((d * 0.161, 0, 0), 0.235, 0.041, IVORY, rot=SIDE, n=24, bevel=0.018)
    tire.cyl((d * 0.189, 0, 0), 0.15, 0.034, CHROME, rot=SIDE, n=20, bevel=0.015)
    tire.cyl((d * 0.21, 0, 0), 0.081, 0.054, PAINT, rot=SIDE, n=16, bevel=0.018)
    for j in range(5):
        a = tau * j / 5
        tire.cyl((d * 0.209, 0.118 * cos(a), 0.118 * sin(a)), 0.019, 0.022, INK, rot=SIDE, n=7)
    return tire


def make_part(p, name, anchor=ZERO):
    coord = tuple(q + c for q, c in zip(ORIGIN, anchor))
    obj = p.emit(
        "Saltwind_" + name, GARAGE, coord, kind="paint", vehicle=name, pivot=list(map(float, anchor))
    )
    CAR[name] = (obj, p, anchor)


def build():
    outer = Part()
    panes = Part()
    lamps = Part()
    # Lower pan, wrap-around belt and rounded roof cap.
    outer.box((0, 0.286, 0), (1.397, 0.201, 2.737), RUBBER, 0.092, steps=3)
    outer.box((0, 0.592, 0), (1.664, 0.622, 2.91), PAINT, 0.17, steps=4)
    outer.box((0, 0.814, 0), (1.655, 0.135, 2.911), HONEY, 0.065, steps=3)
    outer.box((0, 1.114, -0.065), (1.576, 0.686, 2.605), BUTTER, 0.193, steps=4)
    outer.box((0, 1.422, -0.062), (1.647, 0.1, 2.696), CHROME, 0.044, steps=3)
    outer.box((0, 1.479, -0.067), (1.636, 0.154, 2.68), BUTTER, 0.076, steps=3)
    outer.box((0, 0.869, 1.264), (1.599, 0.142, 0.358), BUTTER, 0.065, steps=3)
    for d in (-1, 1):
        # Compound split screen in an ivory frame with two windshield wipers.
        x = 0.346 * d
        outer.box(
            (x, 1.159, 1.27), (0.752, 0.583, 0.139), IVORY, 0.065, (-0.286, -0.044 * d, 0), steps=3
        )
        panes.box(
            (x, 1.168, 1.315), (0.657, 0.486, 0.091), PANE, 0.043, (-0.286, -0.044 * d, 0), steps=3
        )
        panes.box((x, 1.31, 1.323), (0.552, 0.038, 0.022), GLASS, 0.011, (-0.286, -0.044 * d, 0))
        outer.rod((x - 0.214, 0.95, 1.428), (x + 0.108, 1.076, 1.401), 0.014, RUBBER)
        outer.rod((x - 0.008, 1.037, 1.41), (x + 0.191, 1.12, 1.392), 0.019, STEEL)
        for z, w in [(-0.863, 0.656), (-0.08, 0.751), (0.729, 0.731)]:
            outer.box((d * 0.767, 1.135, z), (0.083, 0.518, w + 0.058), INK, 0.037, steps=3)
            panes.box((d * 0.786, 1.136, z), (0.067, 0.47, w), PANE, 0.032, steps=3)
            panes.box((d * 0.821, 1.27, z), (0.009, 0.037, w - 0.094), GLASS, 0.004)
        panes.box((d * 0.819, 1.156, 0.782), (0.027, 0.45, 0.039), IVORY, 0.012)
        # Sliding doors, handles, vents and mirrors.
        for z in (-0.482, 0.323):
            outer.box((d * 0.83, 0.589, z), (0.013, 0.416, 0.019), SHADE, 0.005)
        for z in (0.506, -0.225):
            outer.box((d * 0.857, 0.728, z), (0.049, 0.053, 0.186), INK, 0.018, steps=2)
        outer.box((d * 0.841, 0.453, -0.07), (0.034, 0.044, 0.684), IVORY, 0.012)
        outer.rod((d * 0.702, 0.915, 1.104), (d * 0.97, 1.049, 1.146), 0.028, RUBBER)
        outer.box((d * 0.978, 1.101, 1.125), (0.188, 0.228, 0.105), PAINT, 0.047, steps=3)
        panes.box((d * 0.979, 1.105, 1.073), (0.153, 0.183, 0.029), CHROME, 0.013, steps=2)
        for z in (-0.91, 0.91):
            for j in range(14):
                t1 = pi * j / 14
                t2 = pi * (j + 1) / 14
                outer.rod(
                    (d * 0.8, 0.314 + 0.412 * sin(t1), z + 0.412 * cos(t1)),
                    (d * 0.8, 0.314 + 0.412 * sin(t2), z + 0.412 * cos(t2)),
                    0.051,
                    SHADE,
                    n=7,
                )
        outer.box((d * 0.815, 0.28, 0), (0.218, 0.078, 0.92), INK, 0.035, steps=2)
        # Lamps with brass bezels, rear indicators and bumpers.
        outer.cyl((d * 0.53, 0.625, 1.455), 0.16, 0.109, CHROME, rot=FACE, n=22, bevel=0.031)
        lamps.cyl((d * 0.53, 0.625, 1.512), 0.125, 0.073, WHITE, rot=FACE, n=22, bevel=0.032)
        lamps.cyl((d * 0.724, 0.645, 1.442), 0.053, 0.051, HONEY, rot=FACE, n=14)
        outer.box((d * 0.565, 0.624, -1.457), (0.25, 0.276, 0.071), SHADE, 0.032, steps=3)
        for y, c in ((0.558, "ff241e"), (0.68, "ffc03d")):
            lamps.box((d * 0.565, y, -1.49), (0.187, 0.098, 0.053), c, 0.022, steps=2)
        outer.box((0, 0.342, d * 1.479), (1.663, 0.139, 0.172), INK, 0.067, steps=3)
        outer.box((0, 0.377, d * 1.529), (1.567, 0.079, 0.114), CHROME, 0.034, steps=2)
        for k in (-1, 1):
            outer.box((0.598 * k, 0.354, d * 1.542), (0.16, 0.184, 0.113), RUBBER, 0.044, steps=2)
        outer.box((0, 0.525, 1.452 * d), (0.45, 0.136, 0.043), BUTTER, 0.021, steps=2)
        outer.label("DRIFT", (0, 0.523, 1.478 * d), 0.093, INK, (0, 0 if d == 1 else pi, 0))
    outer.cyl((0, 0.784, 1.471), 0.115, 0.068, IVORY, rot=FACE, n=18, bevel=0.015)
    outer.cyl((0, 0.784, 1.509), 0.086, 0.025, TEAL, rot=FACE, n=16)
    outer.rod((0.043, 0.822, 1.527), (-0.039, 0.742, 1.527), 0.014, IVORY)
    panes.box((0, 1.143, -1.345), (1.298, 0.448, 0.117), PANE, 0.055, steps=3)
    panes.box((0, 1.287, -1.405), (1.181, 0.029, 0.009), GLASS)
    outer.box((0, 0.733, -1.456), (0.27, 0.067, 0.052), RUBBER, 0.02)
    panes.cyl((0.469, 1.06, -1.405), 0.083, 0.018, MINT, rot=FACE, n=16)
    panes.cyl((0.43, 1.12, -1.42), 0.041, 0.017, HONEY, rot=FACE, n=14)
    for x in (-0.56, 0.56):
        outer.box((x, 1.581, 0), (0.072, 0.089, 1.74), INK, 0.03, steps=2)
    for z in (-0.618, 0.57):
        outer.box((0, 1.637, z), (1.411, 0.063, 0.063), RUBBER, 0.022)
    outer.join(board(MINT, BUTTER), (0.357, 1.731, 0.036))
    outer.box((-0.349, 1.824, -0.24), (0.63, 0.326, 0.886), HONEY, 0.061, steps=3)
    outer.box((-0.349, 1.826, -0.24), (0.635, 0.038, 0.896), TEAK, 0.016)
    for z in (-0.526, 0.044):
        outer.box((-0.349, 1.83, z), (0.658, 0.345, 0.064), CEDAR, 0.022, steps=2)
    outer.box((-0.349, 1.828, -0.688), (0.212, 0.087, 0.069), TEAK, 0.029, steps=2)
    outer.cyl((-0.347, 1.783, 0.384), 0.124, 0.6, TEAL, rot=SIDE, n=18, bevel=0.025)
    for x in (-0.544, -0.161):
        outer.cyl((x, 1.783, 0.384), 0.128, 0.074, IVORY, rot=SIDE, n=18)
    for z in (-0.618, 0.57):
        outer.box((0.345, 1.731, z), (0.675, 0.178, 0.043), OAK, 0.016)
    make_part(outer, "body")
    make_part(panes, "windows")
    make_part(lamps, "lights")
    for i, z in enumerate((-0.91, 0.91)):
        for j, d in enumerate((-1, 1)):
            make_part(wheels(d), "tire" + str(i * 2 + j), (0.84 * d, 0.32, z))


def whole():
    car = Part()
    for obj, p, anchor in CAR.values():
        car.join(p, anchor)
    return car
