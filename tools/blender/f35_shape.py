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
GLASS = ((0.44, 0.38, 0.22), 0.40)          # the smoky gold canopy (jk_blend.GLASS)
Y_NOSE = 7.84
Y_PITOT = 7.84
Z_GROUND = -1.80

_T = [
    # y      spine  shoul x z     upper x z      edge x z       lower x z      keel
    (7.84,  0.000, 0.00, 0.000, 0.00, 0.000, 0.00, 0.000, 0.00, 0.000, 0.000),
    (7.50,  0.180, 0.10, 0.150, 0.14, 0.090, 0.16, 0.000, 0.11, -0.120, -0.160),
    (7.00,  0.360, 0.19, 0.300, 0.26, 0.190, 0.30, 0.020, 0.21, -0.210, -0.270),
    (6.50,  0.520, 0.27, 0.440, 0.38, 0.280, 0.45, 0.050, 0.31, -0.280, -0.350),
    (6.00,  0.620, 0.32, 0.540, 0.46, 0.340, 0.55, 0.080, 0.38, -0.340, -0.420),
    (5.00,  0.720, 0.38, 0.640, 0.55, 0.400, 0.66, 0.110, 0.46, -0.450, -0.550),
    (4.00,  0.800, 0.42, 0.700, 0.66, 0.460, 0.80, 0.180, 0.52, -0.560, -0.650),
    (3.40,  0.850, 0.45, 0.740, 0.75, 0.500, 0.95, 0.250, 0.56, -0.640, -0.720),
    (3.00,  1.220, 0.62, 1.150, 1.05, 0.850, 1.25, 0.280, 0.62, -0.700, -0.760),
    (2.00,  1.320, 0.80, 1.270, 1.25, 0.950, 1.55, 0.300, 0.75, -0.760, -0.800),
    (0.00,  1.250, 0.90, 1.200, 1.40, 0.900, 1.85, 0.250, 0.90, -0.800, -0.850),
    (-2.00, 1.200, 0.90, 1.150, 1.40, 0.880, 1.85, 0.250, 0.92, -0.800, -0.850),
    (-3.50, 1.180, 0.88, 1.130, 1.35, 0.860, 1.75, 0.270, 0.90, -0.730, -0.780),
    (-4.50, 1.050, 0.80, 1.000, 1.20, 0.800, 1.55, 0.300, 0.85, -0.650, -0.700),
    (-5.50, 0.900, 0.55, 0.850, 0.90, 0.600, 1.20, 0.300, 0.75, -0.530, -0.580),
    (-6.30, 0.750, 0.45, 0.720, 0.65, 0.500, 0.80, 0.250, 0.60, -0.420, -0.480),
    (-6.50, 0.730, 0.40, 0.700, 0.58, 0.450, 0.66, 0.150, 0.50, -0.380, -0.490),
]
fuselage_ring, SPINE, KEEL = jk_std.fuselage(_T, sharp=(-6.0, 7.6), sharp_top=(3.2, 7.0),
                                             fulls=(1.40, 1.22, 1.0, 1.10, 1.17))   # the flat, faceted top of the F-35


def fuselage_stations():
    return jk.stations([(Y_NOSE, 7.00, 0.05), (7.00, 3.40, 0.12), (3.40, 3.00, 0.05), (3.00, -6.50, 0.16)])


jk_std.Canopy(6.55, 5.60, 2.95,
              top=[(6.55, 0.55), (6.20, 0.86), (5.80, 1.15), (5.40, 1.35), (4.80, 1.46), (4.00, 1.46), (3.40, 1.38),
                   (2.95, 1.25)],
              sill_z=[(6.55, 0.54), (5.00, 0.72), (3.50, 0.82), (2.95, 0.86)],
              sill_x=[(6.55, 0.30), (6.10, 0.42), (5.20, 0.48), (3.60, 0.48), (3.10, 0.40), (2.95, 0.32)],
              bulge=[(6.55, 0.0), (6.0, 0.02), (5.0, 0.04), (3.6, 0.035), (2.95, 0.0)]).export(globals())

jk_std.wing(globals(), le=[(1.70, 0.55), (1.85, 0.42), (5.41, -2.52)], te=[(1.70, -4.26), (4.90, -3.98), (5.41, -3.35)],
            z=0.25, t=[(1.70, 0.050), (3.50, 0.042), (5.41, 0.035)], x_tip=5.41)
FLAP = (1.95, 3.60, 0.90, 0.75)
AIL = (3.60, 5.15, 0.75, 0.60)
LEF = (1.95, 5.20, 0.50, 0.32)

# the caret intakes (raked: the top lip forward), merging into the body
Y_FACE_TOP, Y_FACE_BOT = 3.90, 3.40
_N = [
    (3.40, 0.86, 1.45, 0.48, -0.42, 6.0),
    (2.40, 0.88, 1.55, 0.50, -0.50, 5.0),
    (1.00, 0.90, 1.62, 0.45, -0.55, 3.5),
    (0.00, 0.92, 1.62, 0.40, -0.55, 3.0),
]
NACELLE = [jk.Line([(r[0], r[i]) for r in _N]) for i in range(1, 6)]
Y_NAC1 = 0.00
DUCT_DEPTH = 1.6
NOZZLE = dict(x=0.0, z=0.12, y0=-6.40, y1=-7.50, r0=0.62, r1=0.55, petals=15, style="saw", tip=0.13)   # the F135's sawtooth edge


def nacelle_rake(d):
    return (Y_FACE_TOP - Y_FACE_BOT) / (0.48 + 0.42) * max(0.0, 1.0 - d / 1.2) ** 1.4


def nacelle_skew(y):
    """The caret mouth: the outer wall leans in at the top like the body's faceted side (a parallelogram, not a
    round pipe); it fades out going back into the body."""
    k = float(np.clip((y - 0.6) / (Y_FACE_BOT - 0.6), 0.0, 1.0))
    return -0.07 * k, -0.16 * k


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
