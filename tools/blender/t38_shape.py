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
    (-4.00, 0.560, 0.32, 0.520, 0.47, 0.320, 0.54, 0.030, 0.40, -0.280, -0.380),
    (-6.00, 0.660, 0.34, 0.640, 0.50, 0.400, 0.56, 0.050, 0.42, -0.300, -0.400),
    (-6.50, 0.700, 0.36, 0.680, 0.51, 0.420, 0.57, 0.080, 0.44, -0.300, -0.400),
    # (photo fit: the dorsal deck behind the raised rear canopy is high, z 1.22 / 1.14 / 1.04 / 0.94 at y_drw
    # -7.4 / -8.3 / -9.2 / -10.4, and slopes down to the fin; it was 0.92 - 0.82)
    (-6.72, 1.215, 0.24, 1.040, 0.50, 0.560, 0.60, 0.100, 0.47, -0.305, -0.402),
    (-7.50, 1.195, 0.30, 1.010, 0.60, 0.540, 0.86, 0.120, 0.55, -0.320, -0.410),
    (-8.50, 1.115, 0.32, 0.950, 0.58, 0.500, 0.78, 0.100, 0.52, -0.320, -0.410),
    (-9.50, 1.020, 0.33, 0.880, 0.55, 0.460, 0.72, 0.100, 0.50, -0.320, -0.400),
    (-10.50, 0.925, 0.36, 0.820, 0.57, 0.440, 0.74, 0.100, 0.52, -0.300, -0.380),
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


# (photo fit: the canopy line keeps rising over the raised rear seat to z 1.31 and ends high at y_drw -6.65; the
# windscreen frame is at -4.10 and the rear canopy's front frame at -5.55; the rail rises more to the rear)
jk_std.Canopy(Y0 - 2.75, Y0 - 4.10, Y0 - 6.65,
              top=[(Y0 - 2.75, 0.47), (Y0 - 3.10, 0.72), (Y0 - 3.45, 0.88), (Y0 - 4.00, 1.04), (Y0 - 4.60, 1.16),
                   (Y0 - 5.20, 1.26), (Y0 - 5.60, 1.30), (Y0 - 6.00, 1.31), (Y0 - 6.35, 1.30), (Y0 - 6.65, 1.25)],
              sill_z=[(Y0 - 2.75, 0.46), (Y0 - 4.50, 0.62), (Y0 - 6.65, 0.76)],
              sill_x=[(Y0 - 2.75, 0.22), (Y0 - 3.20, 0.34), (Y0 - 4.00, 0.38), (Y0 - 6.20, 0.38), (Y0 - 6.50, 0.32),
                      (Y0 - 6.65, 0.26)],
              bulge=[(Y0 - 2.75, 0.0), (Y0 - 3.4, 0.02), (Y0 - 4.8, 0.03), (Y0 - 6.2, 0.02), (Y0 - 6.65, 0.0)]).export(globals())
CANOPY_ARCHES = ((Y0 - 4.10, 0.025), (Y0 - 5.55, 0.025), (Y0 - 6.60, 0.030))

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
