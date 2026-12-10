"""Builds the F-35A Lightning II in Blender and exports it (models/f35/f35.glb, web/assets/f35.glb).

    python tools/blender/build_f35.py            (with the bpy module)

The shape: f35_shape.py (measured off the three-view), the meshes: f35_mesh.py (jk_mesh), the paint: f35_paint.py,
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
import f35_mesh as M  # noqa: E402
import f35_paint  # noqa: E402
import f35_shape as S  # noqa: E402

for mod in (L, jk, jk_paint, jk_mesh, B, S, M, f35_paint):
    importlib.reload(mod)
from aircraft_lib import C_BLACK, C_DARK, C_STEEL, Part, box, build_object, empty, prism, tube  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "models", "f35")
WEB = os.path.join(ROOT, "web", "assets")


def skin_z(x, y):
    """The top of the skin at (x, y) (from the fuselage section)."""
    r = S.fuselage_ring(y)
    r = r[r[:, 2] > 0.0]
    r = r[np.argsort(r[:, 0])]
    return float(np.interp(x, r[:, 0], r[:, 2]))


GUN_X = 0.72
GUN_Z = skin_z(GUN_X, 2.40) - 0.01                # the muzzle port at the front of the fairing


def details():
    metal, grey, dark = Part("metal", None, color=C_STEEL), Part("matte", None, color=(0.45, 0.46, 0.46)), \
        Part("matte", None, color=C_DARK)
    # the EOTS window under the nose (the faceted sapphire)
    box(dark, (0.0, 5.95, float(S.KEEL(5.95)) - 0.02), (0.13, 0.26, 0.05), color=(0.15, 0.13, 0.10))
    prism(grey, (0, -1.00, float(S.SPINE(-1.00))), (0, 1, 0), (0, 0, 1), [(0.0, 0.0), (-0.30, 0.0), (-0.34, 0.12), (-0.20, 0.12)], 0.012)
    # the GAU-22 gun fairing on the left shoulder: a long low bulge following the skin (painted like the jet)
    paint = Part("paint", "auto")
    ys = np.linspace(2.40, 0.60, 7)
    tube(paint, [(-GUN_X, y, skin_z(GUN_X, y) - 0.025) for y in ys], np.linspace(0.07, 0.09, len(ys)), 10, squash=0.6)
    tube(dark, [(-GUN_X, 2.42, GUN_Z), (-GUN_X, 2.36, GUN_Z)], 0.03, 8, C_BLACK)
    build_object("details", [metal, grey, dark])
    build_object("gun_fairing", [paint])


# the weapon bays: one each side of the keel between the intake ducts, 3.8 m long; each has a narrow inboard door
# (hinged at the keel) and a wide outboard one (hinged at the outer edge); three missiles a side on ejector racks
# that push them straight down: an AIM-9 inboard, two AIM-120s (the "Sidekick" layout)
BAY = (0.14, 0.70, -1.20, 2.60)                   # x0, x1, y0, y1 (right side)
BAY_ROOF = -0.30
BAY_STATIONS = {6: (0.27, 0.85, -0.46), 4: (0.45, 0.70, -0.57), 2: (0.62, 0.70, -0.46)}   # right side; left = n - 1


def stores():
    x0, x1, y0, y1 = BAY
    build_object("bay_wells", [B.skin_well(S, x0, x1, y0, y1, BAY_ROOF), B.skin_well(S, -x1, -x0, y0, y1, BAY_ROOF)])
    xm = 0.40
    for s, sfx in ((1.0, "R"), (-1.0, "L")):
        B.skin_door("bay_in_" + sfx, S, s * x0 - s * 0.01, s * xm, y0 - 0.03, y1 + 0.03, s * x0 - s * 0.01, 110.0, sfx)
        B.skin_door("bay_out_" + sfx, S, s * xm, s * x1 + s * 0.03, y0 - 0.03, y1 + 0.03, s * x1 + s * 0.03, 100.0, sfx)
    for stn, (x, yc, z) in BAY_STATIONS.items():
        for s, n in ((1.0, stn), (-1.0, stn - 1)):
            B.ejector_rack("rack_%d" % n, (s * x, yc, z), z + 1.08)       # (down until clear of the belly)
            empty("store_%d" % n, (s * x, yc, z))


def gear():
    gn, gm = S.GEAR_NOSE, S.GEAR_MAIN
    zk = float(S.KEEL(gn["y"]))
    B.landing_gear(S, nose_hinge_dy=0.30,
                   nose_doors=[((0.18, gn["y"] + 0.80, zk - 0.02), (0.18, gn["y"] - 0.40, zk - 0.02),
                                (0.20, gn["y"] + 0.20, zk - 0.40), 86.0)],
                   main_hinge=(gm["x"] - 0.35, gm["y"] + 0.20, -0.45),
                   main_doors=[((0.95, gm["y"] + 0.75, -0.75), (0.95, gm["y"] - 0.65, -0.75), (1.08, gm["y"] + 0.05, -1.30), 80.0)])


def refs():
    B.lights_and_refs(S, tail_light=(0.0, -7.50, 0.55), vapor=(1.80, 0.20, 0.30), gun=(-GUN_X, 2.42, GUN_Z))


B.build_jet(S, M, f35_paint.painter, "f35", OUT, WEB, details=details, stores=stores, gear=gear, refs=refs,
            cockpit=dict(style="panoramic", width=0.40))
