"""Jet kit, the Blender side: turns a jet's pieces (<jet>_mesh.airframe()) into the game's objects, adds the
cockpit, the landing gear, the lights, the weapon stations and the reference points, paints it (3D painting: every
texel of the atlas knows its point on the aircraft, so camouflage, insignia and panel lines are drawn on the
aircraft itself, seamless across the UV islands) and exports the .glb.

The game's contract (web/js/render.js, tools/make_roblox_models.py, tools/gen_jetinfo_lua.mjs):
  objects: fuselage, canopy, cockpit, hud_glass, screen_ddi_l / screen_ddi_r / screen_ampcd / screen_ufcd, nozzle,
           moving surfaces (lef_*, flap_*, ail_*, stab_*, rudder_*: hinged, turning about their local X),
           gear_* legs (extras.retract) and door_* (extras.door), light_nav_L / _R, light_tail
  empties: ref_eye, ref_panel, ref_gear_nose, ref_gear_main_L / _R (wheel contact), ref_nozzle_L / _R (exit
           centres), ref_nav_L / _R, ref_tail, ref_strobe_L / _R, ref_vapor_L / _R, ref_wingtip_L / _R, ref_gun,
           store_1 .. store_8 (left outer .. right outer, as specs.js std())
"""

import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Vector

import aircraft_lib as L
import jk_paint as P
import jk_weather as W
from aircraft_lib import (C_BLACK, C_DARK, C_GREY, C_LIGHT, C_STEEL, C_WHITE, Part, box, build_object, empty,
                          prism, rotate_about, tube, unit, wheel)

C_DUCT = (0.06, 0.06, 0.065)
C_NOZZLE = (0.42, 0.40, 0.37)
C_SOOT = (0.16, 0.15, 0.14)          # deep in the nozzle: the turbine's tail cone, the flame holder
C_COCKPIT = (0.17, 0.18, 0.19)
C_COCKPIT_RU = (0.27, 0.42, 0.44)          # the turquoise of Russian cockpits


def no_uv(pos, nrm, mode, **_):
    return np.zeros((len(pos), 2))


# the canopy glass: (colour, opacity) - clear with a faint smoke by default; the gold tinted (indium tin oxide coated)
# canopies of the F-16 and the F-22, the F-35's smoky gold (a shape module's GLASS overrides)
GLASS = ((0.30, 0.33, 0.35), 0.26)


def begin(name, out_dir, glass=None):
    tex = os.path.join(out_dir, "textures")
    os.makedirs(tex, exist_ok=True)
    col, alpha = glass or GLASS
    root = L.begin(name, tex, no_uv, name.upper(), glass=col, glass_alpha=alpha)
    return root, tex


def stretch_length(k):
    """Every object scaled along the aircraft's length (y) by k, after the paint (the texture stays as painted): the
    vertices in world terms, each object's rotation (its hinge) kept, the reference points moved with them."""
    from mathutils import Matrix
    S = Matrix.Diagonal((1.0, k, 1.0, 1.0))
    objs = list(L.CTX["collection"].objects)
    world = {o.name: o.matrix_world.copy() for o in objs}
    for o in objs:
        W = world[o.name]
        R = W.to_3x3().to_4x4()
        if o.type == "MESH":
            o.data.transform(R.inverted() @ S @ R)
    depth = lambda o: 0 if o.parent is None else 1 + depth(o.parent)
    for o in sorted(objs, key=depth):                    # parents first: then each child is put where it belongs
        W = world[o.name]
        t = W.to_translation()
        o.matrix_world = Matrix.Translation((t.x, t.y * k, t.z)) @ W.to_3x3().to_4x4()


def part_of(piece, color=None):
    mat = {"paint": "paint", "glass": "glass", "dark": "matte", "metal": "metal", "soot": "matte"}[piece.mat]
    col = color or {"dark": C_DUCT, "metal": C_NOZZLE, "soot": C_SOOT}.get(piece.mat, (1.0, 1.0, 1.0))
    # the dark linings of the intake ducts and the nozzles are seen from inside: their faces point inwards (else the
    # game culls them and the intake or nozzle is see-through)
    p = Part(mat, "auto" if mat == "paint" else None, flip=piece.mat == "dark", color=col)
    p.add(piece.verts, piece.faces)
    return p


def obj(name, pieces, hinge=None, colors=None):
    parts = [part_of(p, (colors or {}).get(i)) for i, p in enumerate(pieces)]
    frame = None
    if hinge is not None:
        frame = (np.asarray(hinge[0], float), unit(hinge[1]))
    return build_object(name, parts, frame=frame)


# ------------------------------------------------------------------ cockpit
# Each jet's own instrument panel.  screens: (name, x, z from the panel's reference height, half width, half height);
# web/js/mfd.js LAYOUTS draws on the same names (with canvases of the same shape).  hud: (half width, height) of the
# combiner glass, None for the F-35 (its symbols are in the helmet).  stick: "centre" or "side" (the right console).
def _hornet_screens(w):
    sw = min(0.115, (w - 0.08) / 2.6)
    return [("screen_ddi_l", -1.25 * sw, -0.06, sw, sw), ("screen_ddi_r", 1.25 * sw, -0.06, sw, sw),
            ("screen_ampcd", 0.0, -0.26, 0.75 * sw, 0.6 * sw), ("screen_ufcd", 0.0, 0.03, 0.55 * sw, 0.35 * sw)]


COCKPIT_STYLES = {
    # F/A-18E: two DDIs, the AMPCD under them, the up front display
    "hornet": dict(screens=_hornet_screens, hud=(0.07, 0.15), stick="centre"),
    # F-16C: two small MFDs low on the panel, the DED under the HUD, the RWR scope, the analog ADI between the MFDs
    "viper": dict(screens=[("screen_mfd_l", -0.19, -0.14, 0.075, 0.075), ("screen_mfd_r", 0.19, -0.14, 0.075, 0.075),
                           ("screen_ded", 0.0, 0.035, 0.075, 0.03), ("screen_rwr", -0.165, 0.03, 0.035, 0.035),
                           ("screen_adi", 0.0, -0.12, 0.055, 0.055)], hud=(0.06, 0.19), stick="side"),
    # F-15EX: the one large area display (two halves) and the up front controller over it
    "eagle": dict(screens=[("screen_lad_l", -0.121, -0.13, 0.12, 0.12), ("screen_lad_r", 0.121, -0.13, 0.12, 0.12),
                           ("screen_ufc", 0.0, 0.055, 0.09, 0.036)], hud=(0.075, 0.15), stick="centre"),
    # F-15B (the ACTIVE): the 1970s panel, round dials, the radar's small scope, the TEWS scope
    "eagle_old": dict(screens=[("screen_vsd", -0.20, -0.04, 0.065, 0.065), ("screen_tews", 0.20, -0.02, 0.05, 0.05),
                               ("screen_dials", 0.0, -0.10, 0.12, 0.06), ("screen_dials_eng", 0.0, -0.245, 0.12, 0.06)],
                      hud=(0.075, 0.15), stick="centre"),
    # F-22A: the primary MFD in the middle, two MFDs beside it, one under it, the two up front displays
    "raptor": dict(screens=[("screen_pmfd", 0.0, -0.15, 0.10, 0.10), ("screen_mfd_l", -0.21, -0.12, 0.08, 0.08),
                            ("screen_mfd_r", 0.21, -0.12, 0.08, 0.08), ("screen_mfd_c", 0.0, -0.31, 0.065, 0.065),
                            ("screen_ufd_l", -0.16, 0.05, 0.09, 0.07), ("screen_ufd_r", 0.16, 0.05, 0.09, 0.07)],
                   hud=(0.07, 0.16), stick="side", pedestal=True),
    # F-35A: the panoramic display (one 20 x 8 inch screen, two halves), the small standby display, no HUD
    "panoramic": dict(screens=[("screen_pcd_l", -0.126, -0.12, 0.125, 0.10), ("screen_pcd_r", 0.126, -0.12, 0.125, 0.10),
                               ("screen_isfd", 0.0, 0.035, 0.04, 0.03)], hud=None, stick="side"),
    # Su-35S: two big MFI-35 displays side by side, the control panel's screen under them, a standby attitude dial
    "flanker": dict(screens=[("screen_mfi_l", -0.13, -0.12, 0.115, 0.09), ("screen_mfi_r", 0.13, -0.12, 0.115, 0.09),
                             ("screen_pui", 0.0, -0.28, 0.07, 0.04), ("screen_stby", -0.30, -0.10, 0.04, 0.04)],
                    hud=(0.08, 0.15), stick="centre"),
    # Su-57: two big displays, two small touch panels under them
    "felon": dict(screens=[("screen_mfi_l", -0.135, -0.11, 0.125, 0.10), ("screen_mfi_r", 0.135, -0.11, 0.125, 0.10),
                           ("screen_low_l", -0.10, -0.28, 0.07, 0.035), ("screen_low_r", 0.10, -0.28, 0.07, 0.035)],
                  hud=(0.08, 0.15), stick="centre"),
    # MiG-29 (9.12): round dials, the radar / IRST's small TV screen, the SPO-15 warning panel
    "fulcrum": dict(screens=[("screen_ipv", 0.19, -0.02, 0.055, 0.055), ("screen_spo", -0.19, 0.02, 0.06, 0.03),
                             ("screen_dials", -0.10, -0.13, 0.15, 0.075), ("screen_dials_eng", 0.17, -0.18, 0.11, 0.055)],
                    hud=(0.065, 0.14), stick="centre"),
    # MiG-31: the pilot's round dials and TV screen like the MiG-29's; the navigator's big round radar scope
    "foxhound": dict(screens=[("screen_ipv", 0.19, -0.02, 0.055, 0.055), ("screen_spo", -0.19, 0.02, 0.06, 0.03),
                              ("screen_dials", -0.10, -0.13, 0.15, 0.075), ("screen_dials_eng", 0.17, -0.18, 0.11, 0.055)],
                     rear=[("screen_rear_radar", 0.0, 0.0, 0.11, 0.11)], hud=(0.065, 0.14), stick="centre"),
    # Gripen C: three equal displays side by side
    "gripen": dict(screens=[("screen_mfd_l", -0.165, -0.13, 0.072, 0.095), ("screen_mfd_c", 0.0, -0.13, 0.072, 0.095),
                            ("screen_mfd_r", 0.165, -0.13, 0.072, 0.095)], hud=(0.085, 0.14), stick="centre"),
    # Typhoon: three multifunction head down displays in a row
    "typhoon": dict(screens=[("screen_mhdd_l", -0.185, -0.12, 0.08, 0.08), ("screen_mhdd_c", 0.0, -0.14, 0.08, 0.08),
                             ("screen_mhdd_r", 0.185, -0.12, 0.08, 0.08)], hud=(0.085, 0.15), stick="centre"),
    # Rafale: the head level display under the HUD, the two lateral touch screens
    "rafale": dict(screens=[("screen_hld", 0.0, -0.02, 0.09, 0.065), ("screen_lat_l", -0.20, -0.12, 0.065, 0.065),
                            ("screen_lat_r", 0.20, -0.12, 0.065, 0.065)], hud=(0.08, 0.13), stick="side"),
    # J-20: two big displays, a small one under them, the up front display
    "j20": dict(screens=[("screen_big_l", -0.13, -0.12, 0.12, 0.09), ("screen_big_r", 0.13, -0.12, 0.12, 0.09),
                         ("screen_low_c", 0.0, -0.28, 0.06, 0.04), ("screen_ufcp", 0.0, 0.04, 0.07, 0.03)],
                hud=(0.08, 0.15), stick="centre"),
    # T-38C / T-45C: two MFDs, the up front panel, the standby attitude dial
    "trainer": dict(screens=[("screen_mfd_l", -0.13, -0.12, 0.075, 0.075), ("screen_mfd_r", 0.13, -0.12, 0.075, 0.075),
                             ("screen_ufcp", 0.0, 0.03, 0.07, 0.03), ("screen_stby", 0.0, -0.13, 0.04, 0.04)],
                    hud=(0.06, 0.13), stick="centre"),
    # T-6A: the two EFIS screens on the left, round engine dials on the right
    "texan": dict(screens=[("screen_eadi", -0.12, -0.06, 0.06, 0.06), ("screen_ehsi", -0.12, -0.20, 0.06, 0.06),
                           ("screen_dials_eng", 0.13, -0.13, 0.10, 0.10)], hud=None, stick="centre"),
}


def ejection_seat(seat, cushion, strap, handle, sy, fz, tilt):
    """An ejection seat: the bucket with its side rails, the back and the head box (the parachute) tilted back, the
    pads, the harness and the yellow-black firing handles."""
    nb = tilt @ np.array([0.0, 1.0, 0.0])                    # the back's forward normal
    back = np.array([0.0, sy - 0.02, fz + 0.70])
    head = np.array([0.0, sy - 0.14, fz + 1.13])
    box(seat, (0, sy + 0.18, fz + 0.30), (0.24, 0.24, 0.06))                       # pan
    box(seat, back, (0.25, 0.06, 0.40), rot=tilt)                                   # back
    box(seat, head, (0.17, 0.09, 0.15), rot=tilt)                                   # head box
    for s in (-1, 1):
        box(seat, (s * 0.235, sy + 0.14, fz + 0.44), (0.018, 0.22, 0.09))          # the bucket's sides
        box(seat, back + s * np.array([0.245, 0.0, 0.0]) + 0.05 * nb, (0.012, 0.02, 0.36), rot=tilt)   # the rails
    box(cushion, (0, sy + 0.18, fz + 0.385), (0.20, 0.21, 0.028))                  # seat pad
    box(cushion, back + 0.075 * nb + np.array([0, 0, -0.03]), (0.19, 0.018, 0.30), rot=tilt)   # back pad
    box(cushion, head + 0.105 * nb, (0.11, 0.016, 0.08), rot=tilt)                 # head rest
    for s in (-1, 1):                                                                # the shoulder straps
        box(strap, back + 0.098 * nb + np.array([s * 0.075, 0, 0.05]), (0.021, 0.006, 0.26), rot=tilt)
    box(strap, (0, sy + 0.32, fz + 0.44), (0.17, 0.018, 0.016))                    # lap belt and its buckle
    box(handle, (0, sy + 0.33, fz + 0.45), (0.035, 0.022, 0.026))
    box(handle, (0, sy + 0.40, fz + 0.36), (0.06, 0.02, 0.025))                    # the firing handle at the front
    box(strap, (0, sy + 0.40, fz + 0.36), (0.02, 0.021, 0.026))                    # (its black stripe)
    for s in (-1, 1):
        box(handle, (s * 0.255, sy + 0.30, fz + 0.50), (0.012, 0.045, 0.018))      # the side handles


def consoles(part, w, sy, sz, rear=()):
    """Switch panels on the side consoles: plates with rows of knobs, beside every seat."""
    knob = lambda c: box(part, c, (0.008, 0.008, 0.011))
    for yy in (sy,) + tuple(rear):
        for s in (-1, 1):
            xc = s * (w - 0.12)
            if yy != sy:                                     # the back seat's consoles themselves
                box(part, (xc, yy + 0.25, sz - 0.12), (0.09, 0.35, 0.02))
            for k in range(4):
                y = yy + 0.03 + k * 0.15
                box(part, (xc, y, sz - 0.098), (0.075, 0.062, 0.004))
                for j in range(3):
                    knob((xc + (j - 1) * 0.045, y + 0.025 * (1 if k % 2 else -1), sz - 0.085))


def cockpit(c):
    """A fighter cockpit under the canopy.  c: seat_y (seat back foot), floor_z, sill_z, panel_y, panel_z, deck_y (the
    glare shield runs forward to it, under the windscreen), width (half), russian (colour), style (COCKPIT_STYLES),
    canopy_z(y, x) -> glass height (everything is kept 6 cm under it)."""
    st = COCKPIT_STYLES[c.get("style", "hornet")]
    room = Part("matte", None, color=C_COCKPIT_RU if c.get("russian") else C_COCKPIT)
    dark = Part("matte", None, color=C_DARK)
    w, y0, y1 = c["width"], min([c["seat_y"]] + list(c.get("rear_seats", ()))) - 0.55, c["panel_y"] + 0.15
    fz, sz = c["floor_z"], c["sill_z"]
    # tub: floor, side walls (up to the rim's ledges), rear bulkhead
    zw = max([sz] + [float(c["sill_z_fn"](y)) - 0.04 for y in np.linspace(y0, y1, 12)]) if c.get("sill_z_fn") else sz
    box(room, (0, 0.5 * (y0 + y1), fz), (w, 0.5 * (y1 - y0), 0.02))
    for s in (-1, 1):
        box(room, (s * (w - 0.03), 0.5 * (y0 + y1), 0.5 * (fz + zw)), (0.03, 0.5 * (y1 - y0), 0.5 * (zw - fz)))
        box(dark, (s * (w - 0.12), c["seat_y"] + 0.25, sz - 0.12), (0.09, 0.35, 0.02))           # side consoles
    box(room, (0, y0, 0.5 * (fz + sz + 0.1)), (w, 0.02, 0.5 * (sz + 0.1 - fz)))
    # the rim: ledges from the tub's walls out under the canopy's sills, the deck behind the seat, so nothing of the
    # fuselage's inside shows round the tub (front to back of the opening)
    # (one smooth strip a side following the sill's curve: with the canopy open on the ground it shows)
    if c.get("sill_x_fn"):
        ys = np.linspace(c["can1_y"] + 0.02, c["ws0_y"] - 0.02, max(4, int((c["ws0_y"] - c["can1_y"]) / 0.04)))
        xo = np.array([float(c["sill_x_fn"](y)) + 0.03 for y in ys])
        zs = np.array([float(c["sill_z_fn"](y)) - 0.05 for y in ys])
        xi = np.where((ys > y0) & (ys < y1), w - 0.06, 0.0)
        xi = np.minimum(xi, xo - 0.01)
        for s in (-1, 1):
            rings = [[(s * a, y, z - 0.01), (s * a, y, z + 0.01), (s * b, y, z + 0.01), (s * b, y, z - 0.01)]
                     for a, b, y, z in zip(xi, xo, ys, zs)]
            room.grid(rings if s > 0 else [r[::-1] for r in rings], close=True)       # (faces out on both sides)
    # instrument panel, glare shield and the deck under the windscreen in front of it
    pz, py = c["panel_z"], c["panel_y"]
    panel = Part("matte", None, color=(0.13, 0.14, 0.15))
    box(panel, (0, py, pz - 0.10), (w - 0.04, 0.03, 0.22))                           # the panel face
    if st.get("pedestal"):
        box(panel, (0, py - 0.01, pz - 0.36), (0.09, 0.03, 0.08))                   # the centre pedestal (F-22)
    box(dark, (0, py + 0.02, pz + 0.135), (w - 0.06, 0.10, 0.02))                    # glare shield over it
    yd = max(c.get("deck_y", py), py + 0.12)
    box(dark, (0, 0.5 * (py + yd) + 0.06, pz + 0.125), (w - 0.04, 0.5 * (yd - py), 0.02))
    # ejection seat (K-36 like: big head box, yellow-black handle)
    sy = c["seat_y"]
    seat = Part("matte", None, color=(0.20, 0.21, 0.22))
    cushion = Part("matte", None, color=(0.27, 0.28, 0.22))                          # olive drab pads
    strap = Part("matte", None, color=(0.33, 0.34, 0.26))
    handle = Part("matte", None, color=(0.85, 0.70, 0.10))
    tilt = np.array([[1, 0, 0], [0, math.cos(0.30), -math.sin(0.30)], [0, math.sin(0.30), math.cos(0.30)]])
    ejection_seat(seat, cushion, strap, handle, sy, fz, tilt)
    stick = Part("matte", None, color=C_BLACK)
    if st["stick"] == "side":                            # the side stick on the right console, an arm rest behind it
        xs = w - 0.12
        tube(stick, [(xs, sy + 0.42, sz - 0.10), (xs, sy + 0.45, sz + 0.02)], [0.016, 0.014], 8, C_BLACK)
        box(stick, (xs, sy + 0.455, sz + 0.06), (0.022, 0.028, 0.045))
        box(dark, (xs, sy + 0.18, sz - 0.05), (0.06, 0.16, 0.03))
    else:
        tube(stick, [(0, sy + 0.55, fz + 0.05), (0, sy + 0.62, fz + 0.50)], [0.02, 0.016], 8, C_BLACK)
        box(stick, (0, sy + 0.63, fz + 0.55), (0.025, 0.03, 0.05))
    box(stick, (-(w - 0.12), sy + 0.36, sz - 0.04), (0.025, 0.04, 0.06))           # the throttle on the left console
    for sy2 in c.get("rear_seats", ()):                  # the back seats of a two seater: seat, its panel, its stick
        ejection_seat(seat, cushion, strap, handle, sy2, fz + 0.06, tilt)
        box(panel, (0, sy2 + 0.95, fz + 0.62), (w - 0.06, 0.03, 0.17))
        if not st.get("rear"):
            box(dark, (0, sy2 + 0.95, fz + 0.62), (0.18, 0.035, 0.12))
        tube(stick, [(0, sy2 + 0.55, fz + 0.05), (0, sy2 + 0.62, fz + 0.50)], [0.02, 0.016], 8, C_BLACK)
        box(stick, (-(w - 0.12), sy2 + 0.36, sz - 0.02), (0.025, 0.04, 0.06))
    consoles(panel, w, c["seat_y"], sz, c.get("rear_seats", ()))
    parts = [room, dark, panel, seat, cushion, strap, handle, stick]
    # keep it all under the glass
    for p in parts:
        for i, v in enumerate(p.verts):
            lim = np.array([c["canopy_z"](yy, xx) - 0.06 for xx, yy, _z in v])
            v[:, 2] = np.minimum(v[:, 2], lim)
            p.verts[i] = v
            p.uvverts[i] = v
    build_object("cockpit", parts)
    # the screens (the game draws its pages on them)
    screens = st["screens"](w) if callable(st["screens"]) else st["screens"]
    bezel = Part("matte", None, color=(0.075, 0.08, 0.085))
    keys = Part("matte", None, color=(0.40, 0.41, 0.40))
    for name, x, z, hw, hh in screens:
        sp = Part("screen", None)
        box(sp, (x, py - 0.034, pz + z), (hw, 0.004, hh))
        build_object(name, [sp])
        box(bezel, (x, py - 0.0335, pz + z), (hw + 0.016, 0.0030, hh + 0.016))   # the frame round it, behind its face
        n = max(2, min(5, int(2 * hw / 0.028)))
        for k in range(n):                                                    # the option select buttons
            bx = x - hw + (k + 0.5) * 2 * hw / n
            for bz in (z - hh - 0.008, z + hh + 0.008):
                box(keys, (bx, py - 0.0375, pz + bz), (0.006, 0.0015, 0.004))
    if bezel.verts:
        build_object("panel_bezels", [bezel, keys])
    for name, x, z, hw, hh in st.get("rear", ()):        # the back seater's (MiG-31: the navigator's radar scope)
        sp = Part("screen", None)
        box(sp, (x, c["rear_seats"][0] + 0.95 - 0.034, fz + 0.62 + z), (hw, 0.004, hh))
        build_object(name, [sp])
    if st["hud"]:
        hud = Part("hud", None)
        hw, hh = st["hud"]
        prism(hud, (0, py + 0.02, pz + 0.16), (1, 0, 0), (0, -0.35, 1), [(-hw, 0), (hw, 0), (hw, hh), (-hw, hh)], 0.006)
        build_object("hud_glass", [hud])
    empty("ref_eye", (0.0, sy + 0.05, fz + 1.02))
    if c.get("rear_seats"):                              # the back seater's eye (the game seats a second crew there)
        empty("ref_eye_rear", (0.0, c["rear_seats"][0] + 0.05, fz + 1.08))
    empty("ref_panel", (0.0, py, pz))


# ------------------------------------------------------------------ landing gear
def gear_leg(name, hinge, axle, r, w, twin, retract_axis, retract_deg, ground_z, x_side=0.0, tandem=0.0, fork=False):
    """A leg from its hinge (in the bay) to the axle; wheels; retracts about ``retract_axis`` by ``retract_deg``.

    Three parts, one inside the other, so the game can move them: the leg (the painted outer cylinder, which
    folds), ``<name>_oleo`` (the chromed piston with the axle: it slides along the leg as the shock absorber
    works, and on the nose leg it also turns about it to steer) and ``<name>_wheel`` (the wheels: they spin
    about the axle; MiG-31 tandem wheels: ``_wheel`` and ``_wheel2``)."""
    hinge, axle = np.asarray(hinge, float), np.asarray(axle, float)
    along = unit(hinge - axle)
    length = float(np.linalg.norm(hinge - axle))
    strut = Part("metal", None, color=C_STEEL)
    paint = Part("matte", None, color=(0.55, 0.58, 0.60))
    tube(paint, [hinge, hinge + 0.55 * (axle - hinge)], 0.075, 12, (0.55, 0.58, 0.60))
    tube(strut, [hinge + 0.50 * (axle - hinge), axle + np.array([0, 0, r + 0.07 if fork else 0.12])], 0.05, 12, C_STEEL)
    wheels = []                                          # (centre, tire, hub)
    if twin:
        tire, hub = Part("matte", None), Part("matte", None)
        for s in (-1, 1):
            wheel(tire, hub, axle + np.array([s * (0.5 * w + 0.04), 0, 0]), r, w)
        wheels.append((axle, tire, hub))
        tube(strut, [axle - np.array([0.5 * w + 0.06, 0, 0]), axle + np.array([0.5 * w + 0.06, 0, 0])], 0.035, 8, C_STEEL)
    elif tandem:
        # two wheels one behind the other, staggered either side of the leg (MiG-25 / MiG-31): the front one inboard,
        # the rear one outboard (photos: from ahead the near pair shows as two wheels, the far pair as one)
        side = 1.0 if x_side >= 0 else -1.0
        for k, dy in ((-1, tandem), (1, -tandem)):
            c = axle + np.array([k * side * (0.5 * w + 0.05), dy, 0.0])
            tire, hub = Part("matte", None), Part("matte", None)
            wheel(tire, hub, c, r, w)
            wheels.append((c, tire, hub))
            tube(strut, [axle + np.array([0, dy, 0]), c + np.array([k * side * (0.5 * w + 0.03), 0, 0])], 0.04, 8, C_STEEL)
        tube(strut, [axle + np.array([0, tandem, 0]), axle - np.array([0, tandem, 0])], 0.05, 8, C_STEEL)
    elif fork:
        # one wheel on the centre line in a fork: a yoke over the tyre and a plate down each side to the axle (F-22)
        tire, hub = Part("matte", None), Part("matte", None)
        wheel(tire, hub, axle, r, w)
        wheels.append((axle, tire, hub))
        yoke = axle + np.array([0, 0, r + 0.07])
        for s in (-1, 1):
            side = np.array([s * (0.5 * w + 0.035), 0, 0])
            tube(strut, [yoke + side, axle + side], 0.03, 8, C_STEEL)
        tube(strut, [yoke - np.array([0.5 * w + 0.035, 0, 0]), yoke + np.array([0.5 * w + 0.035, 0, 0])], 0.035, 8, C_STEEL)
    else:
        side = 1.0 if x_side >= 0 else -1.0
        c = axle + np.array([side * (0.5 * w + 0.05), 0, 0])
        tire, hub = Part("matte", None), Part("matte", None)
        wheel(tire, hub, c, r, w)
        wheels.append((c, tire, hub))
        tube(strut, [axle, axle + np.array([side * (w + 0.08), 0, 0])], 0.04, 8, C_STEEL)
    o = build_object(name, [paint], frame=(hinge, unit(retract_axis)))
    o["retract"] = float(retract_deg)
    oleo = build_object(name + "_oleo", [strut], frame=(axle, along), parent=o)
    # how far the piston can slide in: the top of it must stay inside the outer cylinder
    oleo["travel"] = float(min(0.22, 0.12 * length))
    for k, (c, tire, hub) in enumerate(wheels):
        wh = build_object(name + "_wheel" + ("" if k == 0 else str(k + 1)), [tire, hub], frame=(c, (1.0, 0.0, 0.0)),
                          parent=oleo)
        wh["wheel_r"] = float(r)
    return o


def gear_door(name, hinge_a, hinge_b, far, closing_deg, thick=0.02):
    """A door drawn open: the hinge line a-b and the far edge point (open); it closes by ``closing_deg`` about the
    hinge axis (a -> b)."""
    a, b, f = (np.asarray(v, float) for v in (hinge_a, hinge_b, far))
    off = f - 0.5 * (a + b)
    quad = np.array([a, b, b + off, a + off])
    p = Part("paint", "auto")
    n = unit(np.cross(b - a, off))
    p.add(np.vstack([quad, quad + n * thick]), [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3),
                                                   (3, 7, 4, 0)])
    o = build_object(name, [p], frame=(a, unit(b - a)))
    o["door"] = float(closing_deg)
    return o


def bay_door(name, hinge_a, hinge_b, far, closing_deg, group, thick=0.018):
    """A weapons bay door, drawn open: it closes by ``closing_deg`` about the hinge a -> b (the game: extras.bay,
    extras.group)."""
    o = gear_door(name, hinge_a, hinge_b, far, closing_deg, thick)
    del o["door"]
    o["bay"] = float(closing_deg)
    o["group"] = group
    return o


def bay_well(x0, x1, y0, y1, z_skin, z_roof, mirror=False):
    """The dark box of a bay behind its cut-out (x0..x1 on the right; ``mirror`` adds the left copy)."""
    p = Part("matte", None, flip=True, color=(0.16, 0.17, 0.18))
    for s in ((1.0, -1.0) if mirror else (1.0,)):
        a, b = sorted((s * x0, s * x1))
        lo = [(a, y0, z_skin), (b, y0, z_skin), (b, y1, z_skin), (a, y1, z_skin)]
        hi = [(a, y0, z_roof), (b, y0, z_roof), (b, y1, z_roof), (a, y1, z_roof)]
        for k in range(4):
            p.add([lo[k], lo[(k + 1) % 4], hi[(k + 1) % 4], hi[k]], [(0, 1, 2, 3)])
        p.ngon(hi, (0.10, 0.10, 0.11))
    return p


def belly_z(S, x, y):
    """The underside of the fuselage at (x, y): the lower half of its cross-section there."""
    r = np.asarray(S.fuselage_ring(y), float)
    mid = 0.5 * (float(S.SPINE(y)) + float(S.KEEL(y)))
    lo = r[(r[:, 2] < mid) & (r[:, 0] >= -1e-9)]
    lo = lo[np.argsort(lo[:, 0])]
    return float(np.interp(abs(x), lo[:, 0], lo[:, 2]))


def _turn(p, a, axis, deg):
    """Points p turned about the line through a along the unit axis by deg (right hand)."""
    t = math.radians(deg)
    v = np.asarray(p, float) - a
    return a + v * math.cos(t) + np.cross(axis, v) * math.sin(t) + np.outer(v @ axis, axis) * (1.0 - math.cos(t))


def skin_door(name, S, xa, xb, y0, y1, hinge_x, deg, group, out=0.008, thick=0.016, nx=7, ny=12, zfn=None):
    """A weapons bay door that is the belly skin itself: the patch between x = xa .. xb and y = y0 .. y1 (curved
    like the skin, ``out`` proud of it); hinged along its edge at x = hinge_x; built open (swung down by ``deg``)
    and closed by the game (extras.bay = deg, extras.group).  ``zfn(x, y)``: the skin height (default: the belly)."""
    zfn = zfn or (lambda x, y: belly_z(S, x, y))
    xs = np.linspace(xa, xb, nx)
    ys = np.linspace(y0, y1, ny)
    outer = np.array([[(x, y, zfn(x, y) - out) for x in xs] for y in ys]).reshape(-1, 3)
    inner = outer + np.array([0.0, 0.0, thick])
    verts = np.vstack([outer, inner])
    m = ny * nx
    idx = lambda i, j: i * nx + j
    faces = []
    for i in range(ny - 1):
        for j in range(nx - 1):
            q = (idx(i, j), idx(i, j + 1), idx(i + 1, j + 1), idx(i + 1, j))
            faces.append(q)
            faces.append(tuple(v + m for v in reversed(q)))
    loop = [idx(0, j) for j in range(nx)] + [idx(i, nx - 1) for i in range(1, ny)] + \
           [idx(ny - 1, j) for j in range(nx - 2, -1, -1)] + [idx(i, 0) for i in range(ny - 2, 0, -1)]
    for k in range(len(loop)):
        a, b = loop[k], loop[(k + 1) % len(loop)]
        faces.append((b, a, a + m, b + m))
    # the hinge line and which way it turns: the far edge must swing down
    ha = np.array([hinge_x, y0, zfn(hinge_x, y0) - out])
    hb = np.array([hinge_x, y1, zfn(hinge_x, y1) - out])
    far = np.array([xb if abs(hinge_x - xa) < abs(hinge_x - xb) else xa, 0.5 * (y0 + y1), 0.0])
    far[2] = zfn(far[0], far[1]) - out
    for a, b in ((ha, hb), (hb, ha)):
        axis = (b - a) / np.linalg.norm(b - a)
        if _turn(far[None], a, axis, -deg)[0][2] < far[2]:
            break
    p = Part("paint", "auto")
    p.add(_turn(verts, a, axis, -deg), faces)
    o = build_object(name, [p], frame=(a, axis))
    o["bay"] = float(deg)
    o["group"] = group
    return o


def skin_well(S, x0, x1, y0, y1, roof, lip=0.012, n=10, zfn=None):
    """The dark box of a bay whose walls start just inside the (curved) skin: x0..x1 (any sign), y0..y1."""
    zfn = zfn or (lambda x, y: belly_z(S, x, y))
    p = Part("matte", None, flip=True, color=(0.16, 0.17, 0.18))
    corners = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    for k in range(4):
        (xa, ya), (xb, yb) = corners[k], corners[(k + 1) % 4]
        t = np.linspace(0.0, 1.0, n)
        bot = np.array([(xa + (xb - xa) * u, ya + (yb - ya) * u, 0.0) for u in t])
        bot[:, 2] = [zfn(q[0], q[1]) + lip for q in bot]
        top = bot.copy()
        top[:, 2] = roof
        p.grid(np.stack([bot, top], axis=1))
    p.ngon([(x0, y0, roof), (x1, y0, roof), (x1, y1, roof), (x0, y1, roof)], (0.10, 0.10, 0.11))
    return p


def ejector_rack(name, pos, drop, length=1.0, post=0.55):
    """A launcher on the bay roof that pushes its missile straight down (extras.slide_z): a beam with two posts."""
    pos = np.asarray(pos, float)
    part = Part("metal", None, color=(0.42, 0.43, 0.45))
    box(part, pos + (0.0, 0.0, 0.11), (0.03, 0.5 * length, 0.018))
    for dy in (-0.32 * length, 0.32 * length):
        box(part, pos + (0.0, dy, 0.11 + 0.5 * post), (0.022, 0.03, 0.5 * post))
    o = build_object(name, [part], frame=(pos + (0.0, 0.0, 0.11), np.array([1.0, 0.0, 0.0])))
    o["slide_x"], o["slide_y"], o["slide_z"] = 0.0, 0.0, float(-drop)
    return o


# ------------------------------------------------------------------ small things
def lamp(name, centre, mat, r=0.035):
    p = Part(mat, None)
    c = np.asarray(centre, float)
    tube(p, [c - np.array([0, 0.06, 0]), c + np.array([0, 0.03, 0])], [r * 0.6, r], 10, None)
    return build_object(name, [p])


def pylon(part, x, y_front, y_back, z_top, depth, rail=True):
    """A wing / fuselage pylon (a flat fairing) with a launch rail under it -> the store point."""
    prof = [(y_front, 0.0), (y_front - 0.25, depth), (y_back + 0.30, depth), (y_back, 0.0)]
    prism(part, (x, 0.0, z_top + 0.02), (0, 1, 0), (0, 0, -1), prof, 0.08)
    yc = 0.5 * (y_front + y_back)
    if rail:
        box(part, (x, yc - 0.1, z_top - depth - 0.03), (0.035, 0.95, 0.03))
    return (x, yc - 0.05, z_top - depth - 0.16)


# ------------------------------------------------------------------ painting
def smart_uv(objects, margin=0.006):
    """One shared UV atlas for the painted objects (Blender's Smart UV Project, all of them at once)."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60.0), island_margin=margin, area_weight=0.0,
                             correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.select_all(action="DESELECT")


def bake_positions(objects, size):
    """Rasterizes the painted triangles of ``objects`` into the atlas: per texel the point on the aircraft (model
    space, the moving parts at rest), its normal and which object it is on.  -> pos (H, W, 3), nrm, obj id, mask"""
    H = W = size
    pos = np.zeros((H, W, 3), np.float32)
    nrm = np.zeros((H, W, 3), np.float32)
    oid = np.full((H, W), -1, np.int16)
    zbuf = np.zeros((H, W), bool)
    for k, o in enumerate(objects):
        me = o.data
        mw = np.array(o.matrix_world)
        if "bay" in o.keys():                            # weapon bay doors are drawn open: paint them shut
            t = math.radians(float(o["bay"]))
            mw = mw @ np.array([[1, 0, 0, 0], [0, math.cos(t), -math.sin(t), 0], [0, math.sin(t), math.cos(t), 0],
                                [0, 0, 0, 1]])
        paint_slots = {i for i, m in enumerate(me.materials) if m and m.name.endswith("_paint")}
        uv = np.zeros(len(me.loops) * 2)
        me.uv_layers.active.data.foreach_get("uv", uv)
        uv = uv.reshape(-1, 2)
        co = np.zeros(len(me.vertices) * 3)
        me.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
        me.calc_loop_triangles()
        for tri in me.loop_triangles:
            if tri.material_index not in paint_slots:
                continue
            li = list(tri.loops)
            vi = list(tri.vertices)
            u = uv[li]
            P = co[vi]
            n = np.cross(P[1] - P[0], P[2] - P[0])
            ln = np.linalg.norm(n)
            if ln < 1e-12:
                continue
            n /= ln
            px = u[:, 0] * W - 0.5
            py = (1.0 - u[:, 1]) * H - 0.5
            x0, x1 = int(max(0, math.floor(px.min()) - 1)), int(min(W - 1, math.ceil(px.max()) + 1))
            y0, y1 = int(max(0, math.floor(py.min()) - 1)), int(min(H - 1, math.ceil(py.max()) + 1))
            if x1 < x0 or y1 < y0:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
            den = (py[1] - py[2]) * (px[0] - px[2]) + (px[2] - px[1]) * (py[0] - py[2])
            if abs(den) < 1e-12:
                continue
            l0 = ((py[1] - py[2]) * (gx - px[2]) + (px[2] - px[1]) * (gy - py[2])) / den
            l1 = ((py[2] - py[0]) * (gx - px[2]) + (px[0] - px[2]) * (gy - py[2])) / den
            l2 = 1.0 - l0 - l1
            e = -0.6 / max(abs(den), 1.0) ** 0.5            # a hair of overlap: no cracks between triangles
            m = (l0 >= e) & (l1 >= e) & (l2 >= e)
            if not m.any():
                continue
            ys, xs = np.where(m)
            p = l0[m][:, None] * P[0] + l1[m][:, None] * P[1] + l2[m][:, None] * P[2]
            pos[y0 + ys, x0 + xs] = p
            nrm[y0 + ys, x0 + xs] = n
            oid[y0 + ys, x0 + xs] = k
            zbuf[y0 + ys, x0 + xs] = True
    return pos, nrm, oid, zbuf


def dilate(img, mask, steps=24):
    """Spreads the painted texels into the empty margins round the islands (no seams in the mip maps)."""
    img = img.astype(np.float32).copy()
    filled = mask.copy()
    for _ in range(steps):
        acc = np.zeros_like(img)
        cnt = np.zeros(mask.shape, np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            f = np.roll(filled, (dy, dx), axis=(0, 1))
            acc += np.roll(img, (dy, dx), axis=(0, 1)) * f[..., None]
            cnt += f
        grow = (~filled) & (cnt > 0)
        if not grow.any():
            break
        img[grow] = acc[grow] / cnt[grow][:, None]
        filled |= grow
    return img


def save_png(arr, path):
    img = bpy.data.images.new(os.path.basename(path), arr.shape[1], arr.shape[0], alpha=True)
    rgba = np.ones((arr.shape[0], arr.shape[1], 4), np.float32)
    rgba[..., :3] = arr[::-1] / 255.0 if arr.dtype == np.uint8 else arr[::-1]
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def groove_normals(lines, mask, depth=1.6):
    """The painter's panel lines (0..1 per texel of the mask) as grooves: a tangent space normal map, the lines
    softened a texel or two into a rounded profile so they catch the light on one side and shade on the other."""
    h = np.zeros(mask.shape, np.float32)
    h[mask] = lines
    k = np.array([1, 4, 6, 4, 1], np.float32) / 16.0
    for ax in (0, 1):
        h = sum(np.roll(h, i - 2, axis=ax) * k[i] for i in range(5))
    gy, gx = np.gradient(-h)
    n = np.stack([-depth * gx, -depth * gy, np.ones_like(h)], axis=-1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    n[~mask] = (0.0, 0.0, 1.0)
    return ((n * 0.5 + 0.5) * 255 + 0.5).astype(np.uint8)


def paint(objects, painter, tex, prefix, size=2048, S=None):
    """UV atlas, 3D bake, ``painter(pos, nrm, oid, names) -> (rgb 0..1 sRGB, roughness, metallic)`` arrays,
    the textures, and the paint material refreshed with them."""
    smart_uv(objects)
    pos, nrm, oid, mask = bake_positions(objects, size)
    names = [o.name for o in objects]
    P.LINES = None
    rgb, rough, metal = painter(pos, nrm, oid, names, mask)
    W.weather(rgb, rough, metal, pos, nrm, oid, names, mask, S=S, lines=P.LINES, jet=prefix)   # wear, stencils
    rgb = dilate(np.clip(rgb, 0, 1), mask)
    orm = np.stack([np.ones_like(rough), rough, metal], axis=-1)
    orm = dilate(np.clip(orm, 0, 1), mask)
    save_png((rgb * 255 + 0.5).astype(np.uint8), os.path.join(tex, prefix + "_basecolor.png"))
    save_png((orm * 255 + 0.5).astype(np.uint8), os.path.join(tex, prefix + "_orm.png"))
    if P.LINES is not None:                              # the panel lines as grooves in the skin
        save_png(groove_normals(np.asarray(P.LINES, np.float32), mask), os.path.join(tex, prefix + "_normal.png"))
    else:
        flat = np.zeros((256, 256, 3), np.uint8)
        flat[...] = (128, 128, 255)
        save_png(flat, os.path.join(tex, prefix + "_normal.png"))
    # rebuild the paint material with the new textures (the old one renamed first: L.material() deletes a
    # material of the same name, which would empty the slots)
    old = L.CTX["mats"].pop("paint", None)
    if old is not None:
        old.name = prefix + "_paint_untextured"
    new = L.material("paint")
    L.CTX["mats"]["paint"] = new
    for o in bpy.data.objects:
        if o.type != "MESH":
            continue
        for i, m in enumerate(o.data.materials):
            if m is not None and m == old:
                o.data.materials[i] = new
    if old is not None and old.users == 0:
        bpy.data.materials.remove(old)
    return pos, mask


# ------------------------------------------------------------------ export
def finish(out_dir, web_dir, prefix):
    for o in L.CTX["collection"].objects:
        o["part"] = 1
    tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in L.CTX["collection"].objects if o.type == "MESH")
    print("objects: %d, triangles: %d" % (len(L.CTX["collection"].objects), tris))
    L.export(out_dir, web_dir, {prefix + "_basecolor.png": 2048, prefix + "_normal.png": 1024, prefix + "_orm.png": 1024})


# ================================================================== a whole jet, from its shape module
def canopy_z_fn(S):
    """Height of the glass at (x, y) (the cockpit is kept under it); the top of the skin elsewhere."""
    def canopy_z(y, x):
        if S.Y_CAN1 < y < S.Y_WS0:
            h = S.canopy_half(y)
            if abs(x) <= h[-1, 0]:
                return float(np.interp(abs(x), h[::-1, 0], h[::-1, 1]))
        return float(S.SPINE(y))
    return canopy_z


def canopy_frame(S, arches=None):
    """The canopy frame: the windscreen arch, the hood's rear bow, the sill rails (painted like the jet)."""
    p = Part("paint", "auto")
    for y, r in (arches or getattr(S, "CANOPY_ARCHES", None) or ((S.Y_WS1, 0.028), (S.Y_CAN1 + 0.05, 0.035))):
        h = S.canopy_half(y)
        pts = [(-hx, y, hz + 0.004) for hx, hz in h[::-1]] + [(hx, y, hz + 0.004) for hx, hz in h[1:]]
        tube(p, pts, r, 8, caps=True)
    for s in (-1, 1):
        ys = np.linspace(S.Y_WS0 - 0.02, S.Y_CAN1 + 0.02, 14)
        pts = [(s * float(S.CANOPY_SILL_X(y)), y, float(S.CANOPY_SILL_Z(y)) + 0.01) for y in ys]
        tube(p, pts, 0.022, 6, caps=True)
    # where the sill stands above the skin, a painted skirt from the sill rail down to the skin (no see-through slit
    # under the glass)
    ys = np.linspace(S.Y_WS0 - 0.01, S.Y_CAN1 + 0.01, 40)
    sx = np.array([float(S.CANOPY_SILL_X(y)) for y in ys])
    sz = np.array([float(S.CANOPY_SILL_Z(y)) for y in ys])
    kz = np.array([_skin_top(S, y, x) for y, x in zip(ys, sx)])
    kz = np.where(np.isnan(kz), sz, kz)
    bot = np.minimum(kz, sz) - 0.012
    for s in (-1, 1):
        for i in range(len(ys) - 1):
            if sz[i] - kz[i] < 0.01 and sz[i + 1] - kz[i + 1] < 0.01:
                continue
            q = [(s * sx[i], ys[i], sz[i] + 0.01), (s * sx[i + 1], ys[i + 1], sz[i + 1] + 0.01),
                 (s * sx[i + 1], ys[i + 1], bot[i + 1]), (s * sx[i], ys[i], bot[i])]
            p.add(q, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)])
    return build_object("canopy_frame", [p])


def _skin_top(S, y, x):
    """The top of the fuselage's skin at (x, y) (NaN if the ring does not reach x)."""
    r = np.asarray(S.fuselage_ring(y), float)
    best = np.nan
    for a, b in zip(r, np.roll(r, -1, axis=0)):
        if (a[0] - x) * (b[0] - x) <= 0 and abs(a[0] - b[0]) > 1e-9:
            z = a[2] + (x - a[0]) / (b[0] - a[0]) * (b[2] - a[2])
            best = z if np.isnan(best) else max(best, z)
    return best


def pitot(part, y0, y1, z, r=0.035, vanes=True):
    tube(part, [(0, y0, z), (0, y0 + 0.35 * (y1 - y0), z), (0, y1, z)], [r, r * 0.63, r * 0.34], 10)
    if vanes:
        for k in range(4):
            a = math.radians(45 + 90 * k)
            prism(part, (0, y0 + 0.55 * (y1 - y0), z), (0, 1, 0), (math.cos(a), 0, math.sin(a)),
                  [(0.0, 0.015), (-0.10, 0.015), (-0.10, 0.07), (-0.04, 0.07)], 0.004)


def ball(part, c, r=0.13, n=6, seg=16):
    """A half sphere (an IRST window) standing on c."""
    c = np.asarray(c, float)
    for i in range(n):
        a0, a1 = 0.5 * math.pi * i / n, 0.5 * math.pi * (i + 1) / n
        rings = []
        for a in (a0, a1):
            rr, zz = r * math.cos(a), r * math.sin(a)
            rings.append([c + np.array([rr * math.cos(t), rr * math.sin(t), zz]) for t in np.linspace(0, 2 * math.pi, seg, endpoint=False)])
        part.grid(rings, close=True)


def wing_stores(S, stations, fus=None, depth=0.30):
    """Pylons with launch rails under the wing at the given (station number on the right, x) and a fuselage
    station (x, y, z of the rail); store_N empties on both sides (left = 9 - N)."""
    part = Part("paint", "auto")
    pts = {}
    for stn, x in stations:
        le, te = float(S.wing_le(x)), float(S.wing_te(x))
        c = le - te
        zl = float(S.wing_z(x)) - float(S.WING.t(x)) * c * 0.55
        pts[stn] = pylon(part, x, le - 0.35 * c + 0.95, le - 0.35 * c - 1.15, zl, depth)
    if fus is not None:
        fx, fy, fz = fus
        box(part, (fx, fy, fz - 0.04), (0.04, 0.80, 0.04))
        pts[5] = (fx, fy - 0.05, fz - 0.20)
    build_object("pylons", [part])
    for stn, p in pts.items():
        empty("store_%d" % stn, p)
        empty("store_%d" % (9 - stn), (-p[0], p[1], p[2]))
    return pts


def landing_gear(S, nose_hinge_dy=0.30, nose_retract=((-1.0, 0.0, 0.0), 95.0), main_hinge=None,
                 main_retract=((1.0, 0.0, 0.0), 92.0), nose_doors=None, main_doors=None, mudguard=True):
    """Nose leg (in the bay, folding by nose_retract), two main legs (hinge (x, y, z) on the right side),
    their doors: [(hinge a, hinge b, far edge, closing degrees)] for the right side (mirrored for the left)."""
    zg = S.Z_GROUND
    gn, gm = S.GEAR_NOSE, S.GEAR_MAIN
    empty("gear", (0.0, 0.0, 0.0))
    hinge = (0.0, gn["y"] + nose_hinge_dy, float(S.KEEL(gn["y"])) + 0.05)
    axle = (0.0, gn["y"], zg + gn["r"])
    gear_leg("gear_nose", hinge, axle, gn["r"], gn["w"], gn.get("twin", True), nose_retract[0], nose_retract[1], zg,
             fork=gn.get("fork", False))
    if mudguard:
        guard = Part("matte", None, color=(0.55, 0.58, 0.60))
        box(guard, (0.0, gn["y"], zg + 2 * gn["r"] + 0.05), (0.26 if gn.get("twin", True) else 0.15, 0.20, 0.015))
        g = build_object("gear_nose_guard", [guard], frame=(np.array(hinge), unit(nose_retract[0])))
        g["retract"] = float(nose_retract[1])
    for k, (a, b, f, deg) in enumerate(nose_doors or []):
        for s, sfx in ((1, "R"), (-1, "L")):
            m = np.array([s, 1.0, 1.0])
            gear_door("door_nose_%s%s" % (sfx, "" if k == 0 else str(k + 1)), np.array(a) * m, np.array(b) * m,
                      np.array(f) * m, deg * -s)
    for s, sfx in ((1, "R"), (-1, "L")):
        m = np.array([s, 1.0, 1.0])
        h = np.array(main_hinge or (gm["x"] - 0.05, gm["y"] - 0.20, -0.18)) * m
        axle = (s * gm["x"], gm["y"], zg + gm["r"])
        gear_leg("gear_main_" + sfx, h, axle, gm["r"], gm["w"], gm.get("twin", False), main_retract[0],
                 main_retract[1], zg, x_side=s, tandem=gm.get("tandem", 0.0))
        for k, (a, b, f, deg) in enumerate(main_doors or []):
            gear_door("door_main_%s%s" % (sfx, "" if k == 0 else str(k + 1)), np.array(a) * m, np.array(b) * m,
                      np.array(f) * m, deg * -s)
    empty("ref_gear_nose", (0.0, gn["y"], zg))
    for s, sfx in ((1, "R"), (-1, "L")):
        empty("ref_gear_main_" + sfx, (s * gm["x"], gm["y"], zg))


def top_z(S, x, y):
    """The top of the fuselage at (x, y): the upper half of its cross-section there."""
    r = np.asarray(S.fuselage_ring(y), float)
    mid = 0.5 * (float(S.SPINE(y)) + float(S.KEEL(y)))
    hi = r[(r[:, 2] > mid) & (r[:, 0] >= -1e-9)]
    hi = hi[np.argsort(hi[:, 0])]
    return float(np.interp(abs(x), hi[:, 0], hi[:, 2]))


def _blade(part, foot, down, height, chord, sweep=0.55, thick=0.014):
    """A swept blade antenna standing on (or hanging from) the skin at foot (0, y, z)."""
    v = (0.0, 0.0, -1.0 if down else 1.0)
    poly = [(-0.5 * chord, -0.01), (0.5 * chord, -0.01), (0.5 * chord - 0.30 * chord + sweep * height, height),
            (0.5 * chord - 0.75 * chord + sweep * height, height)]
    prism(part, foot, (0.0, -1.0, 0.0), v, poly, thick)


STEALTH = ("f22", "f35", "j20", "su57")


def antennas(S, jet):
    """Blade antennas: one on the spine behind the canopy and one under the rear fuselage (the stealth jets keep
    theirs flush), moved off any door or bay below; the side pitot probes of the jets that have them."""
    part = Part("matte", None, color=(0.24, 0.25, 0.26))
    closed = [o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith(("door_", "bay_", "hood_", "pylon"))]

    def clear(y):
        for o in closed:
            ys = [(o.matrix_world @ Vector(c)).y for c in o.bound_box]
            if min(ys) - 0.25 < y < max(ys) + 0.25:
                return False
        return True
    if jet not in STEALTH:
        if jet != "t6":                                   # (the T-6 has its own raked aerial right behind the canopy)
            y = float(S.Y_CAN1) - 0.85
            _blade(part, (0.0, y, top_z(S, 0.0, y) - 0.012), False, 0.20, 0.26)
        y = float(S.GEAR_MAIN["y"]) - 1.30
        for _ in range(5):
            if clear(y):
                break
            y -= 0.40
        _blade(part, (0.0, y, belly_z(S, 0.0, y) + 0.012), True, 0.17, 0.22)
    side = {"f15": 0.42, "f15a": 0.42, "fa18": 0.30, "typhoon": 0.38}.get(jet)
    if side is not None:                                   # small L shaped probes on both sides of the nose
        y = float(S.Y_WS0) + side * (float(S.Y_NOSE) - float(S.Y_WS0))
        r = np.asarray(S.fuselage_ring(y), float)
        k = int(np.argmax(r[:, 0]))
        xs, zs = float(r[k, 0]), float(r[k, 2])
        for s in (-1, 1):
            tube(part, [(s * (xs - 0.02), y, zs), (s * (xs + 0.09), y + 0.02, zs)], [0.012, 0.010], 6, C_STEEL)
            tube(part, [(s * (xs + 0.09), y - 0.02, zs), (s * (xs + 0.09), y + 0.20, zs)], [0.011, 0.007], 6, C_STEEL)
    if jet == "t6":                                       # the T-6's pitot under the left wing
        xw = -0.72 * float(S.X_WTIP)
        yl = float(S.wing_le(abs(xw)))
        zw = float(S.wing_z(abs(xw))) - 0.03
        tube(part, [(xw, yl - 0.35, zw), (xw, yl - 0.25, zw - 0.10)], [0.015, 0.012], 6, C_STEEL)
        tube(part, [(xw, yl - 0.30, zw - 0.10), (xw, yl + 0.30, zw - 0.10)], [0.014, 0.008], 6, C_STEEL)
    if part.verts:
        build_object("antennas", [part])


def lights_and_refs(S, tail_light, vapor, gun, strobe_y=None, nozzles=None):
    xt = S.TIP_POD["x"] + S.TIP_POD["r"] if getattr(S, "TIP_POD", None) else S.X_WTIP
    zt = float(S.wing_z(S.X_WTIP))
    yl = float(S.wing_le(S.X_WTIP - 0.1)) - 0.45
    lamp("light_nav_L", (-xt + 0.02, yl, zt), "light_red")
    lamp("light_nav_R", (xt - 0.02, yl, zt), "light_green")
    lamp("light_tail", tail_light, "light_white", r=0.03)
    tipz = S.FIN_Z + S.FIN[-1][0] * math.cos(math.radians(S.FIN_CANT))
    tipx = S.FIN_X + S.FIN[-1][0] * math.sin(math.radians(S.FIN_CANT))
    sy = strobe_y if strobe_y is not None else S.FIN[-1][1] - 0.15
    for s, sfx in ((1, "R"), (-1, "L")):
        empty("ref_nav_" + sfx, (s * (xt - 0.02), yl, zt))
        empty("ref_wingtip_" + sfx, (s * xt, float(S.wing_te(S.X_WTIP)) + 0.4, zt))
        empty("ref_strobe_" + sfx, (s * tipx if tipx > 0.01 else s * 0.02, sy, tipz + 0.02))
        empty("ref_vapor_" + sfx, (s * vapor[0], vapor[1], vapor[2]))
    n = S.NOZZLE
    if n is None:
        pass                                               # (the caller places the exhaust points)
    elif abs(n["x"]) < 1e-6:
        empty("ref_nozzle", (0.0, n["y1"], n["z"]))
    else:
        for s, sfx in ((1, "R"), (-1, "L")):
            empty("ref_nozzle_" + sfx, (s * n["x"], n["y1"], n["z"]))
    empty("ref_tail", tail_light)
    empty("ref_gun", gun)


def build_jet(S, M, painter, name, out_dir, web_dir, details=None, stores=None, gear=None, refs=None, cockpit=None,
              texture=2048):
    """The standard twin engine jet: the airframe pieces as the game's objects, then the details, the stores,
    the gear, the cockpit, the lights and refs (callables), the paint, the export."""
    root, tex = begin(name, out_dir, getattr(S, "GLASS", None))
    parts = M.airframe()
    painted = []
    hot = []
    for k, pc in parts.items():
        base = k.split("_")[0]
        if base in ("nozzle", "duct"):
            hot.append(pc)
        elif k == "canopy":
            obj("canopy", [pc])
        elif base in ("lef", "flap", "ail", "stab", "rudder", "canard"):
            painted.append(obj(k, [pc], hinge=pc.hinge))
        else:
            painted.append(obj(k, [pc]))
    if hot:
        obj("nozzle", hot)
    canopy_frame(S)
    for fn in (details, stores, gear):
        if fn:
            fn()
    antennas(S, name)
    c = dict(seat_y=S.Y_CAN1 + 0.75, floor_z=float(S.CANOPY_SILL_Z(0.5 * (S.Y_WS1 + S.Y_CAN1))) - 0.62,
             sill_z=float(S.CANOPY_SILL_Z(0.5 * (S.Y_WS1 + S.Y_CAN1))), width=0.40, russian=False, canopy_z=canopy_z_fn(S),
             deck_y=S.Y_WS0 - 0.05, sill_x_fn=S.CANOPY_SILL_X, sill_z_fn=S.CANOPY_SILL_Z, can1_y=S.Y_CAN1, ws0_y=S.Y_WS0)
    c.update(cockpit or {})
    # the panel an arm's length in front of the pilot (about 80 cm from the eye), not wherever the windscreen is;
    # the glare shield's deck covers the rest up to the windscreen
    c.setdefault("panel_y", min(c["seat_y"] + 0.88, S.Y_WS0 - 0.15))
    c.setdefault("panel_z", float(S.CANOPY_SILL_Z(c["panel_y"])) - 0.01)     # its glare shield ~17 degrees under the eye
    globals()["cockpit"](c)
    if refs:
        refs()
    painted += [o for o in bpy.data.objects if o.type == "MESH" and (o.name.startswith(("door_", "hood_")) or "bay" in o.keys() or "paint" in o.keys() or
                                                                         o.name in ("canopy_frame", "pylons"))]
    paint(painted, painter, tex, name, size=texture, S=S)
    if getattr(S, "LENGTH_K", 1.0) != 1.0:              # the drawing's length off the real one (J-20)
        stretch_length(S.LENGTH_K)
    finish(out_dir, web_dir, name)
