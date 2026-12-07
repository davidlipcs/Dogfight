"""Builds the air to air missiles in Blender and exports them (models/missiles/*.glb, web/assets/*.glb): the AIM-9M and
AIM-120C, the Russian R-73, R-77, R-27R and R-33, the European ASRAAM, MICA (IR and EM) and Meteor, the Chinese PL-10
and PL-15 - each with its own body, fins and colours (the R-77's lattice tail fins, the Meteor's ramjet intakes).

Run it inside Blender (or with the bpy module):

    python -c "import bpy; exec(open('tools/blender/build_missiles.py').read())"

Nose towards +Y, origin in the middle of the missile; the game hangs them on the store_N points of the jets.
"""

import importlib
import math
import os
import sys

import bpy  # noqa: F401  (Blender context)
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else os.path.join(os.getcwd(), "tools", "blender")
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import aircraft_lib as L  # noqa: E402

importlib.reload(L)
from aircraft_lib import Part, build_object, prism, tube  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "models", "missiles")
WEB = os.path.join(ROOT, "web", "assets")


def missile(body, fins, thick=0.012):
    """body: (y, radius, colour) stations nose first; fins: (outline in the (y, r) plane, colour), four of each."""
    part = Part("matte", None)
    for (ya, ra, col), (yb, rb, _c) in zip(body, body[1:]):
        tube(part, [(0, ya, 0), (0, yb, 0)], [ra, rb], 20, col, caps=False)
    part.ngon(tube(part, [(0, body[-1][0], 0), (0, body[-1][0] + 0.03, 0)], [body[-1][1], body[-1][1] * 0.7], 20,
                   (0.08, 0.08, 0.08), caps=False)[-1], (0.03, 0.03, 0.03))
    for outline, col in fins:
        for k in range(4):
            a = math.radians(45.0 + 90.0 * k)
            prism(part, (0, 0, 0), (0, 1, 0), (math.cos(a), 0.0, math.sin(a)), outline, thick, col)
    return part


def fins(part, outline, col, thick=0.010, roll=45.0, count=4):
    """``count`` flat fins round the body: outline in the (y, radius) plane."""
    for k in range(count):
        a = math.radians(roll + 360.0 / count * k)
        prism(part, (0, 0, 0), (0, 1, 0), (math.cos(a), 0.0, math.sin(a)), outline, thick, col)


def grid_fins(part, y_front, y_back, r0, r1, half_w, col, roll=45.0):
    """The R-77's lattice tail fins: a box frame of thin plates with a grid inside, seen through from behind."""
    for k in range(4):
        a = math.radians(roll + 90.0 * k)
        d = np.array([math.cos(a), 0.0, math.sin(a)])
        t = np.array([-math.sin(a), 0.0, math.cos(a)])
        for o in np.linspace(-half_w, half_w, 4):              # the plates running out from the body
            prism(part, t * o, (0, 1, 0), d, [(y_front, r0), (y_back, r0), (y_back, r1), (y_front, r1)], 0.005, col)
        for q in np.linspace(r0 + 0.02, r1, 4):                 # the cross plates
            prism(part, d * q, (0, 1, 0), t, [(y_front, -half_w), (y_back, -half_w), (y_back, half_w), (y_front, half_w)],
                  0.005, col)


def body(r, length, nose, nose_col, col, bands=()):
    """Body stations, nose first: a rounded ogive nose of ``nose`` (fraction of the length) in nose_col, then the body in
    col with coloured bands (y from, y to, colour).  (missile() paints each stretch in its first station's colour.)"""
    y0 = 0.5 * length
    yn = y0 - nose * length
    st = []
    for k in np.linspace(0.0, 1.0, 7)[:-1]:
        st.append((y0 - k * nose * length, max(r * (0.06 + 0.94 * (1.0 - (1.0 - k) ** 2) ** 0.5), 0.004), nose_col))
    ys = sorted({yn, -y0} | {b[0] for b in bands} | {b[1] for b in bands}, reverse=True)
    for a, b in zip(ys, ys[1:] + [ys[-1] - 1.0]):
        mid, c = 0.5 * (a + b), col
        for ya, yb, bc in bands:
            if ya >= mid >= yb:
                c = bc
        st.append((a, r, c))
    return st


def build_more():
    """The Russian, European and Chinese missiles."""
    lg, wh, dk, gl = (0.74, 0.75, 0.74), (0.86, 0.87, 0.86), (0.20, 0.21, 0.23), (0.12, 0.13, 0.16)
    olive, blue, grey = (0.40, 0.42, 0.33), (0.30, 0.42, 0.62), (0.56, 0.58, 0.60)
    out = {}
    # R-73 (AA-11 Archer): 2.90 m, 170 mm; tiny destabilisers and canards behind the glass dome, big tail wings
    r = 0.085
    p = missile(body(r, 2.90, 0.08, gl, lg, bands=((0.95, 0.85, olive),)), [])
    fins(p, [(1.27, r), (1.22, r), (1.22, r + 0.05), (1.25, r + 0.05)], dk, 0.006)
    fins(p, [(1.15, r), (0.93, r), (0.93, r + 0.11), (1.02, r + 0.13), (1.10, r + 0.13)], lg, 0.008)
    fins(p, [(-0.70, r), (-1.40, r), (-1.40, r + 0.17), (-1.18, r + 0.17)], lg, 0.010)
    out["R-73"] = p
    # R-77 (AA-12 Adder): 3.60 m, 200 mm; short narrow wings mid body, lattice tail fins
    r = 0.100
    p = missile(body(r, 3.60, 0.13, wh, lg), [])
    fins(p, [(0.30, r), (-0.12, r), (-0.06, r + 0.075), (0.20, r + 0.075)], lg, 0.008)
    grid_fins(p, -1.60, -1.72, r, r + 0.24, 0.11, grey)
    out["R-77"] = p
    # R-27R (AA-10 Alamo): 4.08 m, 230 mm; the butterfly canards up front, tail fins
    r = 0.115
    p = missile(body(r, 4.08, 0.12, wh, lg, bands=((1.10, 1.02, olive),)), [])
    fins(p, [(1.30, r), (0.70, r), (0.84, r + 0.20), (0.76, r + 0.36), (1.06, r + 0.36)], lg, 0.010)
    fins(p, [(-1.50, r), (-2.03, r), (-2.03, r + 0.25), (-1.82, r + 0.25)], lg, 0.010)
    out["R-27R"] = p
    # R-33 (AA-9 Amos): 4.15 m, 380 mm; small canards, four big cropped delta wings at the tail
    r = 0.190
    p = missile(body(r, 4.15, 0.16, wh, lg), [])
    fins(p, [(1.20, r), (0.98, r), (0.98, r + 0.10), (1.06, r + 0.10)], lg, 0.010)
    fins(p, [(-0.75, r), (-2.06, r), (-2.06, r + 0.40), (-1.72, r + 0.40)], lg, 0.014)
    out["R-33"] = p
    # ASRAAM: 2.90 m, 166 mm; no wings at all, only the small tail fins, the long dark seeker window
    r = 0.083
    p = missile(body(r, 2.90, 0.07, gl, grey, bands=((1.20, 1.12, (0.72, 0.58, 0.10)),)), [])
    fins(p, [(-1.20, r), (-1.45, r), (-1.45, r + 0.14), (-1.34, r + 0.14)], grey, 0.008)
    out["ASRAAM"] = p
    # MICA (IR: glass dome, EM: radome): 3.10 m, 160 mm; long low strakes and tail fins
    r = 0.080
    for name, nose in (("MICA-IR", gl), ("MICA-EM", wh)):
        p = missile(body(r, 3.10, 0.09, nose, grey), [])
        fins(p, [(0.62, r), (-1.00, r), (-1.00, r + 0.055), (0.42, r + 0.055)], grey, 0.008)
        fins(p, [(-1.22, r), (-1.55, r), (-1.55, r + 0.13), (-1.40, r + 0.13)], grey, 0.008)
        out[name] = p
    # Meteor: 3.65 m, 178 mm; the two ramjet intakes under the rear body, small tail fins
    r = 0.089
    p = missile(body(r, 3.65, 0.10, wh, grey), [])
    fins(p, [(-1.48, r), (-1.82, r), (-1.82, r + 0.12), (-1.64, r + 0.12)], grey, 0.008)
    for s_ in (-1, 1):
        a = math.radians(-90.0 + 42.0 * s_)
        d = np.array([math.cos(a), 0.0, math.sin(a)])
        prism(p, d * (r - 0.01), (0, 1, 0), d, [(-0.28, 0.0), (-1.36, 0.0), (-1.36, 0.075), (-0.40, 0.075)], 0.11, grey)
        prism(p, d * (r - 0.01) + np.array([0, 0.005, 0]), (0, 1, 0), d, [(-0.39, 0.012), (-0.40, 0.012), (-0.40, 0.068),
                                                                       (-0.39, 0.068)], 0.09, dk)
    out["Meteor"] = p
    # PL-10: 3.0 m, 160 mm; thin strakes, tail fins; PL-15: 4.0 m, 203 mm; clipped tail fins (for the bays)
    r = 0.080
    p = missile(body(r, 3.00, 0.08, gl, lg), [])
    fins(p, [(0.80, r), (-0.55, r), (-0.55, r + 0.035), (0.70, r + 0.035)], lg, 0.006)
    fins(p, [(-1.15, r), (-1.48, r), (-1.48, r + 0.13), (-1.32, r + 0.13)], lg, 0.008)
    out["PL-10"] = p
    r = 0.1015
    p = missile(body(r, 4.00, 0.12, wh, lg, bands=((0.70, 0.62, (0.72, 0.58, 0.10)),)), [])
    fins(p, [(0.10, r), (-0.70, r), (-0.70, r + 0.03), (0.00, r + 0.03)], lg, 0.006)
    fins(p, [(-1.66, r), (-1.98, r), (-1.98, r + 0.11), (-1.82, r + 0.11)], lg, 0.008)
    out["PL-15"] = p
    return out


def build_missiles():
    white, grey, dark = (0.80, 0.81, 0.80), (0.60, 0.62, 0.64), (0.22, 0.23, 0.25)
    amraam = missile(
        [(1.825, 0.004, white), (1.76, 0.030, white), (1.62, 0.058, white), (1.42, 0.080, white), (1.22, 0.089, grey),
         (0.98, 0.089, (0.72, 0.58, 0.10)), (0.93, 0.089, grey), (-0.52, 0.089, (0.42, 0.28, 0.14)), (-0.57, 0.089, grey),
         (-1.825, 0.089, grey)],
        [([(0.22, 0.08), (-0.12, 0.08), (-0.12, 0.225), (-0.02, 0.225)], grey),
         ([(-1.40, 0.08), (-1.80, 0.08), (-1.80, 0.225), (-1.66, 0.225)], grey)])
    sidewinder = missile(
        [(1.425, 0.012, (0.05, 0.05, 0.06)), (1.405, 0.034, (0.05, 0.05, 0.06)), (1.36, 0.052, dark), (1.28, 0.0635, dark),
         (1.02, 0.0635, white), (0.62, 0.0635, (0.72, 0.58, 0.10)), (0.58, 0.0635, white), (-1.425, 0.0635, white)],
        [([(1.27, 0.055), (1.03, 0.055), (1.03, 0.19), (1.09, 0.19)], dark),
         ([(-0.86, 0.055), (-1.41, 0.055), (-1.41, 0.315), (-1.13, 0.315)], white)], 0.010)
    return {"AIM-120C": amraam, "AIM-9M": sidewinder, **build_more()}


def main():
    L.begin("missiles", OUT, lambda pos, nrm, mode: np.zeros((len(pos), 2)), "MISSILES")
    for name, part in build_missiles().items():
        obj = build_object(name, [part])
        obj.parent = None
        obj["part"] = 2
    os.makedirs(OUT, exist_ok=True)
    for obj in list(bpy.context.scene.objects):
        obj.select_set(False)
    for obj in [o for o in bpy.context.scene.objects if o.get("part") == 2]:
        obj.location = (0.0, 0.0, 0.0)
        for folder in (OUT, WEB):
            for o in bpy.context.scene.objects:
                o.select_set(o == obj)
            path = os.path.join(folder, obj.name.lower().replace("-", "") + ".glb")
            bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True,
                                      export_extras=True, export_cameras=False, export_lights=False,
                                      export_animations=False, export_vertex_color="MATERIAL")
            print("exported", path)


main()
