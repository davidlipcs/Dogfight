"""F-35A Lightning II: the shape (pure numpy), measured off I. Mikhelevich's three-view (2019) with its sections A-H
(30.6 px per metre: the 15.67 m length and the 10.7 m span both fit).

Drawing pixels -> metres:  top view (nose to the left) y = (815 - X) / 30.6, x = |Y - 857.5| / 30.6;
side view y = (536.5 - X) / 30.8, z = (1365 - Y) / 30.8 (z = 0: the nose tip).  Ground for the real 4.38 m height.

The F-35: a pointed chined nose, the long bubble canopy, the caret (DSI) intakes, a broad flat body blended into the
wing (35 degree leading edge, the trailing edge swept forward), stabilators, two fins canted 25 degrees, one big F135
nozzle.
"""

import numpy as np

import jk
import jk_std

NAME = "f35"
GLASS = ((0.16, 0.12, 0.08), 0.68)          # the dark smoky gold canopy (jk_blend.GLASS)
Y_NOSE = 7.84
Y_PITOT = 7.84
Z_GROUND = -1.80

# Checked against a head-on photo (camera fitted to the nose tip, the stabilator tips and the canopy): the body is
# faceted, not round - behind the canopy a rounded hump with steep sides, at its foot flat shoulders sloping down
# to the wing root; ahead of the intakes flat facets run from the canopy sill down and out to the intakes' top lips.  Under the canopy the
# shoulder line is the sill, so the glass sits on the skin.
_T = [
    # y      spine  shoul x z     upper x z      edge x z       lower x z      keel
    (7.84,  0.000, 0.00, 0.000, 0.00, 0.000, 0.00, 0.000, 0.00, 0.000, 0.000),
    (7.50,  0.200, 0.10, 0.170, 0.14, 0.100, 0.16, 0.020, 0.11, -0.110, -0.150),
    (7.00,  0.400, 0.19, 0.360, 0.27, 0.220, 0.31, 0.060, 0.21, -0.200, -0.270),
    (6.50,  0.570, 0.25, 0.530, 0.39, 0.330, 0.46, 0.110, 0.31, -0.280, -0.360),
    (6.20,  0.670, 0.29, 0.655, 0.44, 0.420, 0.52, 0.140, 0.35, -0.320, -0.400),
    (5.50,  0.800, 0.48, 0.725, 0.62, 0.500, 0.70, 0.210, 0.42, -0.420, -0.490),
    (5.00,  0.850, 0.51, 0.765, 0.70, 0.540, 0.79, 0.250, 0.47, -0.470, -0.550),
    (4.40,  0.880, 0.51, 0.790, 0.82, 0.600, 0.90, 0.320, 0.51, -0.550, -0.620),
    # (at the intakes the upper line is the top lips' inner end; the side below leans in under the lip like the
    # intake's inner wall, inside it)
    (3.90,  0.900, 0.51, 0.810, 0.98, 0.630, 0.87, 0.360, 0.53, -0.620, -0.680),
    (3.40,  0.920, 0.51, 0.835, 1.03, 0.650, 0.86, 0.380, 0.52, -0.660, -0.720),
    (3.00,  1.240, 0.52, 1.120, 0.90, 0.860, 1.05, 0.550, 0.58, -0.700, -0.760),
    (2.00,  1.260, 0.56, 1.180, 0.95, 0.880, 1.55, 0.420, 0.75, -0.760, -0.800),
    (0.00,  1.200, 0.58, 1.120, 0.96, 0.840, 1.85, 0.270, 0.90, -0.800, -0.850),
    (-2.00, 1.170, 0.58, 1.090, 0.96, 0.840, 1.85, 0.270, 0.92, -0.800, -0.850),
    (-3.50, 1.130, 0.57, 1.060, 0.96, 0.860, 1.75, 0.300, 0.90, -0.730, -0.780),
    (-4.50, 1.020, 0.53, 0.970, 0.92, 0.840, 1.55, 0.360, 0.85, -0.650, -0.700),
    (-5.50, 0.880, 0.48, 0.840, 0.85, 0.700, 1.20, 0.330, 0.75, -0.530, -0.580),
    (-6.30, 0.740, 0.40, 0.710, 0.66, 0.520, 0.80, 0.260, 0.60, -0.420, -0.480),
    (-6.50, 0.720, 0.38, 0.680, 0.60, 0.460, 0.66, 0.170, 0.50, -0.380, -0.490),
]
# behind the canopy: the hump over the engine (a rounded top, steep sides) and at its foot a crease, then the flat
# shoulders the fins stand on, sloping down to the chine at the wing root
fuselage_ring, SPINE, KEEL = jk_std.fuselage(_T, sharp=(-6.0, 7.6), sharp_top=(3.2, 7.4), sharp_upper=(-6.2, 2.6),
                                             fulls=(1.17, 1.0, 1.0, 1.05, 1.12))


def fuselage_stations():
    return jk.stations([(Y_NOSE, 7.00, 0.05), (7.00, 3.40, 0.12), (3.40, 3.00, 0.05), (3.00, -6.50, 0.16)])


jk_std.Canopy(6.20, 5.40, 2.95,
              top=[(6.20, 0.67), (5.90, 0.92), (5.50, 1.17), (5.00, 1.36), (4.50, 1.46), (4.00, 1.48), (3.40, 1.40),
                   (2.95, 1.25)],
              sill_z=[(6.20, 0.66), (5.50, 0.73), (5.00, 0.77), (4.00, 0.81), (3.50, 0.84), (2.95, 0.87)],
              sill_x=[(6.20, 0.28), (5.80, 0.42), (5.20, 0.50), (3.60, 0.50), (3.10, 0.42), (2.95, 0.34)],
              bulge=[(6.20, 0.0), (5.60, 0.02), (4.80, 0.045), (3.60, 0.035), (2.95, 0.0)]).export(globals())
CANOPY_ARCHES = ((Y_CAN1 + 0.05, 0.035),)   # one piece: no windscreen bow, only the frame's rear bow

jk_std.wing(globals(), le=[(1.70, 0.55), (1.85, 0.42), (5.41, -2.52)], te=[(1.70, -4.26), (4.90, -3.98), (5.41, -3.35)],
            z=0.25, t=[(1.70, 0.050), (3.50, 0.042), (5.41, 0.035)], x_tip=5.41)
FLAP = (1.95, 3.60, 0.90, 0.75)
AIL = (3.60, 5.15, 0.75, 0.60)
LEF = (1.95, 5.20, 0.50, 0.32)

# the caret intakes: in the head-on photo the mouths are parallelograms leaning out at the top (the outer wall
# parallel to the body's side), the top lip sloping down outwards from the body; raked (the top lip forward)
Y_FACE_TOP, Y_FACE_BOT = 3.90, 3.40
_N = [
    (3.40, 0.82, 1.48, 0.51, -0.40, 6.0),
    (2.40, 0.86, 1.55, 0.52, -0.48, 5.0),
    (1.00, 0.90, 1.62, 0.45, -0.55, 3.5),
    (0.00, 0.92, 1.62, 0.40, -0.55, 3.0),
]
NACELLE = [jk.Line([(r[0], r[i]) for r in _N]) for i in range(1, 6)]
Y_NAC1 = 0.00
DUCT_DEPTH = 1.6
NOZZLE = dict(x=0.0, z=0.12, y0=-6.40, y1=-7.50, r0=0.62, r1=0.55, petals=15, style="saw", tip=0.13)   # the F135's sawtooth edge


def nacelle_rake(d):
    return (Y_FACE_TOP - Y_FACE_BOT) / (0.51 + 0.40) * max(0.0, 1.0 - d / 1.2) ** 1.4


def nacelle_skew(y):
    """The mouth's lean: the top edge 0.19 m out, the bottom 0.19 m in (both walls parallel to the body side), the
    top lip 0.11 m higher at its inner end than at its outer; it fades out going back into the body."""
    k = float(np.clip((y - 0.6) / (Y_FACE_BOT - 0.6), 0.0, 1.0))
    return 0.19 * k, 0.0, 0.11 * k


def nacelle_stations():
    return jk.stations([(Y_FACE_BOT, 0.00, 0.18)])


BOOM = None
FIN_X, FIN_Z, FIN_CANT = 1.20, 0.95, 25.0
FIN = [(0.00, -3.95, -6.75, 0.0, 0.040), (1.78, -5.90, -7.12, 0.0, 0.030)]
RUDDER = (0.20, 1.65, 0.55, 0.45)
STAB_Z = 0.35
STAB = jk.Surface([(1.40, -3.85, -7.95, STAB_Z, 0.040), (3.50, -5.98, -7.15, STAB_Z, 0.032)], airfoil=jk.biconvex_t, nc=14)
STAB_PIVOT = -6.40

# the weapon bays' cut-outs (build_f35.BAY, a little inside it: the skin goes in whole faces): (x0, x1, y0, y1, z_max)
HOLES = [(0.22, 0.62, -1.12, 2.52, -0.50)]

GEAR_NOSE = dict(y=4.50, x=0.0, r=0.25, w=0.16, twin=False)
GEAR_MAIN = dict(y=-1.60, x=1.32, r=0.38, w=0.26)
