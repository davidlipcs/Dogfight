"""T-38C Talon: the shape (pure numpy), measured off its three-view (56.3 px per metre: the 14.14 m from the pitot tip
to the nozzles and the 7.70 m span both fit; the 3.92 m height too).

Drawing -> model:  top view (nose to the left, pitot tip X 253, centre line Y 1006.5): y_drawing = (253 - X) / 56.3;
side view (pitot tip X 255, axis Y 1470): y_drawing = (255 - X) / 56.3, z = (1470 - Y) / 56.3;
model y = 7.00 + y_drawing.

The Talon: the long needle nose, the tandem canopy with the raised rear seat, small side intakes, the waisted (area
ruled) body, the thin low wing, the big fin, the stabilators, two J85 nozzles side by side.
"""

import numpy as np

import jk
import jk_std

NAME = "t38"
Y0 = 7.00
Y_NOSE = Y0 - 0.69
Y_PITOT = Y0
Z_GROUND = -1.30                 # (the model stood 3.82 m tall on its wheels: 10 cm more gear for the real 3.92 m)

_D = [
    # y_drw  spine  shoul x z     upper x z      edge x z       lower x z      keel
    (-0.69, 0.000, 0.00, 0.000, 0.00, 0.000, 0.00, 0.000, 0.00, 0.000, 0.000),
    (-1.00, 0.090, 0.06, 0.075, 0.09, 0.040, 0.10, 0.000, 0.07, -0.050, -0.070),
    (-2.00, 0.300, 0.18, 0.250, 0.27, 0.150, 0.31, 0.000, 0.22, -0.160, -0.250),
    (-3.00, 0.470, 0.27, 0.400, 0.40, 0.250, 0.46, 0.020, 0.34, -0.250, -0.350),
    (-4.00, 0.540, 0.32, 0.460, 0.47, 0.290, 0.54, 0.030, 0.40, -0.280, -0.380),
    (-6.00, 0.600, 0.34, 0.520, 0.50, 0.330, 0.56, 0.050, 0.42, -0.300, -0.400),
    (-6.50, 0.940, 0.38, 0.820, 0.52, 0.450, 0.58, 0.100, 0.46, -0.300, -0.400),
    (-7.50, 0.920, 0.42, 0.800, 0.62, 0.450, 0.86, 0.120, 0.55, -0.320, -0.410),
    (-8.50, 0.860, 0.40, 0.760, 0.60, 0.420, 0.78, 0.100, 0.52, -0.320, -0.410),
    (-9.50, 0.820, 0.38, 0.740, 0.56, 0.400, 0.72, 0.100, 0.50, -0.320, -0.400),
    (-10.50, 0.860, 0.40, 0.760, 0.58, 0.420, 0.74, 0.100, 0.52, -0.300, -0.380),
    (-11.50, 0.870, 0.40, 0.780, 0.58, 0.430, 0.72, 0.100, 0.50, -0.250, -0.320),
    (-12.50, 0.800, 0.38, 0.740, 0.55, 0.420, 0.66, 0.080, 0.48, -0.200, -0.250),
    (-13.40, 0.600, 0.32, 0.560, 0.48, 0.380, 0.58, 0.050, 0.42, -0.200, -0.250),
    (-13.70, 0.350, 0.10, 0.330, 0.15, 0.250, 0.18, 0.100, 0.13, -0.050, -0.100),
    (-13.80, 0.100, 0.00, 0.100, 0.00, 0.100, 0.00, 0.100, 0.00, 0.100, 0.100),
]
_T = [(Y0 + r[0],) + tuple(r[1:]) for r in _D]
fuselage_ring, SPINE, KEEL = jk_std.fuselage(_T)


def fuselage_stations():
    return jk.stations([(Y_NOSE, Y0 - 1.5, 0.05), (Y0 - 1.5, Y0 - 13.4, 0.13), (Y0 - 13.4, Y0 - 13.8, 0.05)])


jk_std.Canopy(Y0 - 2.75, Y0 - 3.45, Y0 - 6.45,
              top=[(Y0 - 2.75, 0.46), (Y0 - 3.10, 0.72), (Y0 - 3.45, 0.88), (Y0 - 4.00, 1.02), (Y0 - 4.60, 1.12),
                   (Y0 - 5.20, 1.17), (Y0 - 5.80, 1.15), (Y0 - 6.20, 1.08), (Y0 - 6.45, 1.00)],
              sill_z=[(Y0 - 2.75, 0.45), (Y0 - 4.50, 0.55), (Y0 - 6.45, 0.63)],
              sill_x=[(Y0 - 2.75, 0.22), (Y0 - 3.20, 0.34), (Y0 - 4.00, 0.38), (Y0 - 6.00, 0.38), (Y0 - 6.30, 0.32),
                      (Y0 - 6.45, 0.26)],
              bulge=[(Y0 - 2.75, 0.0), (Y0 - 3.4, 0.02), (Y0 - 4.8, 0.03), (Y0 - 6.0, 0.02), (Y0 - 6.45, 0.0)]).export(globals())
CANOPY_ARCHES = ((Y0 - 3.45, 0.025), (Y0 - 5.10, 0.025), (Y0 - 6.40, 0.030))

jk_std.wing(globals(), le=[(0.80, Y0 - 7.35), (3.85, Y0 - 9.15)], te=[(0.80, Y0 - 10.25), (3.85, Y0 - 10.05)],
            z=-0.15, t=[(0.80, 0.048), (3.85, 0.048)], x_tip=3.85)
FLAP = (0.90, 2.20, 0.62, 0.55)
AIL = (2.20, 3.55, 0.55, 0.48)
LEF = None

Y_FACE_TOP, Y_FACE_BOT = Y0 - 6.20, Y0 - 6.25
_N = [
    (Y0 - 6.25, 0.50, 0.90, 0.38, -0.22, 3.0),
    (Y0 - 7.20, 0.48, 0.92, 0.38, -0.25, 3.0),
    (Y0 - 8.40, 0.48, 0.80, 0.34, -0.20, 3.0),
]
NACELLE = [jk.Line([(r[0], r[i]) for r in _N]) for i in range(1, 6)]
Y_NAC1 = Y0 - 8.40
DUCT_DEPTH = 1.0
NOZZLE = dict(x=0.30, z=0.10, y0=Y0 - 13.40, y1=Y0 - 14.14, r0=0.28, r1=0.25, petals=12)


def nacelle_rake(d):
    return 0.0


def nacelle_stations():
    return jk.stations([(Y_FACE_BOT, Y0 - 8.40, 0.15)])


BOOM = None
FIN_X, FIN_Z, FIN_CANT = 0.0, 0.85, 0.0
FIN = [(0.00, Y0 - 10.80, Y0 - 13.50, 0.0, 0.040), (0.30, Y0 - 11.10, Y0 - 13.45, 0.0, 0.040),
       (1.77, Y0 - 12.30, Y0 - 13.00, 0.0, 0.030)]
RUDDER = (0.20, 1.40, 0.55, 0.45)
STAB_Z = 0.05
STAB = jk.Surface([(0.62, Y0 - 11.70, Y0 - 13.40, STAB_Z, 0.040), (2.10, Y0 - 12.90, Y0 - 13.30, STAB_Z, 0.032)],
                  airfoil=jk.biconvex_t, nc=12)
STAB_PIVOT = Y0 - 12.80

GEAR_NOSE = dict(y=Y0 - 2.90, x=0.0, r=0.20, w=0.12, twin=False)
GEAR_MAIN = dict(y=Y0 - 8.95, x=1.65, r=0.28, w=0.18)
