"""Builds the Chengdu J-20 in Blender and exports it (models/j20/j20.glb, web/assets/j20.glb).

    python tools/blender/build_j20.py            (with the bpy module)

The shape: j20_shape.py (measured off the three-view), the meshes: j20_mesh.py (jk_mesh), the paint: j20_paint.py,
the game's objects and reference points: jk_blend.py.
"""

import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else os.path.join(os.getcwd(), "tools", "blender")
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import bpy  # noqa: E402,F401
import numpy as np  # noqa: E402

import aircraft_lib as L  # noqa: E402
import jk  # noqa: E402
import jk_blend as B  # noqa: E402
import jk_mesh  # noqa: E402
import jk_paint  # noqa: E402
import j20_mesh as M  # noqa: E402
import j20_paint  # noqa: E402
import j20_shape as S  # noqa: E402

for mod in (L, jk, jk_paint, jk_mesh, B, S, M, j20_paint):
    importlib.reload(mod)
from aircraft_lib import C_BLACK, C_DARK, Part, box, build_object, empty, prism, tube  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "models", "j20")
WEB = os.path.join(ROOT, "web", "assets")


def details():
    grey, dark = Part("matte", None, color=(0.48, 0.50, 0.53)), Part("matte", None, color=C_DARK)
    # (no nose probe: only the first two prototypes had one, the J-20s in service have none)
    prism(grey, (0, -2.00, float(S.SPINE(-2.00))), (0, 1, 0), (0, 0, 1), [(0.0, 0.0), (-0.30, 0.0), (-0.34, 0.14), (-0.20, 0.14)], 0.012)
    # the EOTS window under the nose
    box(dark, (0.0, 7.60, float(S.KEEL(7.60)) - 0.02), (0.14, 0.22, 0.03), color=(0.12, 0.13, 0.15))
    build_object("details", [grey, dark])


# the weapon bays: the big one on the belly between the intake trunks (two doors hinged at its outer edges, four
# PL-15s on ejectors, staggered), and one under each trunk for a PL-10 that slides out on its rail
MAIN_BAY = (0.62, -2.45, 1.70)                     # half width, y0, y1
MAIN_ROOF = -0.42
MAIN_STATIONS = {1: (-0.44, -0.75), 2: (0.44, -0.75), 3: (-0.17, -0.62), 4: (0.17, -0.62)}     # station: (x, z)
SIDE_BAY = (1.02, 1.56, -0.90, 2.10)               # x0, x1, y0, y1 (right side)
SIDE_ROOF = -0.48
SIDE_SLIDE = (0.20, -0.50)                         # out, down


def trunk_bottom(x, y):
    """The underside of the intake trunk (its rounded box section) at (x, y)."""
    xi, xo, zt, zb, n = (float(c(y)) for c in S.NACELLE)
    cx, hw, cz, hh = 0.5 * (xi + xo), 0.5 * (xo - xi), 0.5 * (zt + zb), 0.5 * (zt - zb)
    u = min(1.0, abs(abs(x) - cx) / hw)
    return cz - hh * (1.0 - u ** n) ** (1.0 / n)


def stores():
    hw, y0, y1 = MAIN_BAY
    x0, x1, sy0, sy1 = SIDE_BAY
    build_object("bay_wells", [B.skin_well(S, -hw, hw, y0, y1, MAIN_ROOF),
                               B.skin_well(S, x0, x1, sy0, sy1, SIDE_ROOF, zfn=trunk_bottom),
                               B.skin_well(S, -x1, -x0, sy0, sy1, SIDE_ROOF, zfn=trunk_bottom)])
    for s, sfx in ((1.0, "R"), (-1.0, "L")):
        B.skin_door("bay_main_" + sfx, S, 0.0, s * (hw + 0.03), y0 - 0.03, y1 + 0.03, s * (hw + 0.03), 95.0, "main")
        B.skin_door("bay_side_" + sfx, S, s * (x0 - 0.03), s * (x1 + 0.03), sy0 - 0.03, sy1 + 0.03, s * (x1 + 0.03), 100.0,
                    "side_" + sfx, zfn=trunk_bottom)
    yc = 0.5 * (y0 + y1)
    for stn, (x, z) in MAIN_STATIONS.items():
        B.ejector_rack("rack_%d" % stn, (x, yc, z), z - (B.belly_z(S, x, yc) - 0.24))
        empty("store_%d" % stn, (x, yc, z))
    # PL-10 rails in the trunk bays: they slide down and out (F-22 style)
    for stn, s in ((6, 1.0), (5, -1.0)):
        x, yc, z = s * 0.5 * (x0 + x1), 0.5 * (sy0 + sy1), SIDE_ROOF - 0.22
        part = Part("metal", None, color=(0.42, 0.43, 0.45))
        box(part, (x, yc, z + 0.085), (0.025, 0.95, 0.018))
        for dy in (-0.55, 0.55):
            box(part, (x, yc + dy, z + 0.20), (0.02, 0.03, 0.10))
        o = build_object("rack_%d" % stn, [part], frame=(np.array([x, yc, z + 0.085]), np.array([1.0, 0.0, 0.0])))
        o["slide_x"], o["slide_y"], o["slide_z"] = float(s * SIDE_SLIDE[0]), 0.0, float(SIDE_SLIDE[1])
        empty("store_%d" % stn, (x, yc, z))


def gear():
    gn, gm = S.GEAR_NOSE, S.GEAR_MAIN
    zk = float(S.KEEL(gn["y"]))
    B.landing_gear(S, nose_hinge_dy=0.35,
                   nose_doors=[((0.22, gn["y"] + 0.85, zk - 0.02), (0.22, gn["y"] - 0.45, zk - 0.02),
                                (0.25, gn["y"] + 0.20, zk - 0.42), 86.0)],
                   main_hinge=(gm["x"] - 0.40, gm["y"] + 0.20, -0.60),
                   main_doors=[((1.00, gm["y"] + 0.80, -1.00), (1.00, gm["y"] - 0.70, -1.00), (1.14, gm["y"] + 0.05, -1.55), 80.0)])


def refs():
    B.lights_and_refs(S, tail_light=(0.0, -9.95, 0.05), vapor=(2.20, -0.50, 0.15), gun=(0.0, 3.0, -0.90))


B.build_jet(S, M, j20_paint.painter, "j20", OUT, WEB, details=details, stores=stores, gear=gear, refs=refs,
            cockpit=dict(style="j20", width=0.40))
