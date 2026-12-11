"""Builds the Su-57 Felon in Blender and exports it (models/su57/su57.glb, web/assets/su57.glb).

    python tools/blender/build_su57.py            (with the bpy module)

The shape: su57_shape.py (measured off the three-view), the meshes: su57_mesh.py (jk_mesh), the paint: su57_paint.py,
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
import su57_mesh as M  # noqa: E402
import su57_paint  # noqa: E402
import su57_shape as S  # noqa: E402

for mod in (L, jk, jk_paint, jk_mesh, B, S, M, su57_paint):
    importlib.reload(mod)
from aircraft_lib import C_BLACK, C_DARK, C_STEEL, Part, build_object, empty, prism, tube  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "models", "su57")
WEB = os.path.join(ROOT, "web", "assets")


def details():
    metal, grey, dark = Part("metal", None, color=C_STEEL), Part("matte", None, color=(0.45, 0.52, 0.60)), \
        Part("matte", None, color=C_DARK)
    ball = Part("glass", None)
    B.ball(ball, (0.0, 7.82, float(S.SPINE(7.82)) + 0.02), 0.10)          # 101KS-V IRST on the centre line at the windscreen
    for s in (-1, 1):                                                       # air data probes on the nose sides
        tube(metal, [(s * 0.36, 8.80, 0.27), (s * 0.36, 9.10, 0.27)], [0.016, 0.010], 8)
    prism(grey, (0, 2.00, float(S.SPINE(2.00))), (0, 1, 0), (0, 0, 1), [(0.0, 0.0), (-0.30, 0.0), (-0.34, 0.14), (-0.20, 0.14)], 0.012)
    tube(dark, [(0.85, 3.30, 0.75), (0.85, 3.00, 0.75)], 0.045, 10, C_BLACK)      # GSh-30-1 port, right of the canopy
    build_object("details", [metal, grey, dark, ball])


# the weapon bays: two in tandem in the tunnel between the engine nacelles, each with two doors hinged at its outer
# edges; three missiles a bay on ejector racks (an R-77 each side, an R-73 in the middle, a little higher)
BAYS = {"front": (-1.85, 1.95), "rear": (-6.00, -2.20)}           # y0, y1
BAY_X, BAY_ROOF = 0.45, 0.12
BAY_STATIONS = {"front": {1: (-0.29, -0.14), 2: (0.29, -0.14), 5: (0.0, -0.06)},
                "rear": {3: (-0.29, -0.14), 4: (0.29, -0.14), 6: (0.0, -0.06)}}     # station: (x, z)


def stores():
    wells = []
    for group, (y0, y1) in BAYS.items():
        wells.append(B.skin_well(S, -BAY_X, BAY_X, y0, y1, BAY_ROOF))
        for s, sfx in ((1.0, "R"), (-1.0, "L")):
            B.skin_door("bay_%s_%s" % (group, sfx), S, 0.0, s * (BAY_X + 0.03), y0 - 0.03, y1 + 0.03,
                        s * (BAY_X + 0.03), 95.0, group)
        yc = 0.5 * (y0 + y1)
        for stn, (x, z) in BAY_STATIONS[group].items():
            drop = z - (B.belly_z(S, x, yc) - 0.24)                # down until clear of the belly
            B.ejector_rack("rack_%d" % stn, (x, yc, z), drop, post=0.45)
            empty("store_%d" % stn, (x, yc, z))
    build_object("bay_wells", wells)


def gear():
    gn, gm = S.GEAR_NOSE, S.GEAR_MAIN
    zk = float(S.KEEL(gn["y"]))
    B.landing_gear(S, nose_hinge_dy=0.35,
                   nose_doors=[((0.24, gn["y"] + 0.95, zk - 0.02), (0.24, gn["y"] - 0.45, zk - 0.02),
                                (0.27, gn["y"] + 0.25, zk - 0.45), 86.0)],
                   main_hinge=(gm["x"] - 0.06, gm["y"] - 0.25, 0.30),
                   main_doors=[((2.04, gm["y"] + 0.85, 0.30), (2.04, gm["y"] - 0.75, 0.30), (2.08, gm["y"] + 0.05, -0.45), 80.0)])


def refs():
    B.lights_and_refs(S, tail_light=(0.0, -10.02, 0.62), vapor=(2.30, 1.50, 0.44), gun=(0.85, 3.00, 0.75))


B.build_jet(S, M, su57_paint.painter, "su57", OUT, WEB, details=details, stores=stores, gear=gear, refs=refs,
            cockpit=dict(style="felon", width=0.44))
