"""Su-35S Flanker-E: the shape (pure numpy).

Measured off the Su-35UB three-view (top, side, front, rear views; a low resolution template: 28.27 px per metre
along the aircraft - the 21.9 m length from the pitot tip to the tail sting), with what the template gets wrong
or cannot show taken from the real aircraft:
  * the span (15.3 m over the wing tip ECM pods), the 42 degree wing leading edge, the 1.91 m tip chord;
  * the height (5.93 m: the gear legs are stretched to what front photos show, the fins to the height);
  * the height of the wing, LERX, tail booms and tailplanes on the body, the canopy width and the radome fullness
    (front and flight photos of the S: the template draws the wing too low on the fuselage);
  * no canards, one seat (the S has neither the canards nor the second cockpit of the UB in the drawing).

Template pixels -> metres:  y = (X - 330) / 28.27   x = |Y - 1130.5| / 28.27 (top)   z = (851 - Y) / 28.27 (side,
front: z = 0 is the axis of the radome base; the wing chord plane is 0.45 above it, raised from the template's 0.10).
"""

import math

import numpy as np

import jk
from jk import Body, Line, Longeron, Surface

NAME = "su35"
Y_NOSE = 10.20            # radome tip
Y_PITOT = 10.78
Z_GROUND = -2.32          # photos: the intake lips stand above the main wheels, the canopy top ~4 m up

# ------------------------------------------------------------------ fuselage
# y | spine z | shoulder (x, z) | wall foot (x, z) | edge: nose chine -> LERX -> (inside the wing) -> deck (x, z) |
# lower side (x, z) | keel z.  Photos of the S: the LERX and the wing sit high on the body (the LERX meets the fuselage
# just under the canopy, the intakes hang 0.5 m under the wing), the spine keeps a hump well behind the canopy.
# The radome: a head-on photo with a camera fitted to the wheels and the canopy puts its base axis at z = 0 (as the
# template has it) and its base 1.3 m wide, so it is not drooped below the template or made any wider.
_T = [
    (10.20, -0.300, 0.000, -0.300, 0.000, -0.300, 0.000, -0.300, 0.000, -0.300, -0.300),
    (10.05, -0.193, 0.068, -0.226, 0.089, -0.261, 0.096, -0.301, 0.068, -0.377, -0.409),
    (9.80, -0.098, 0.130, -0.158, 0.170, -0.228, 0.182, -0.303, 0.130, -0.449, -0.509),
    (9.55, -0.036, 0.182, -0.122, 0.240, -0.208, 0.260, -0.311, 0.182, -0.500, -0.586),
    (9.10, 0.123, 0.274, 0.004, 0.356, -0.115, 0.384, -0.255, 0.274, -0.515, -0.612),
    (8.67, 0.211, 0.322, 0.094, 0.423, -0.051, 0.455, -0.204, 0.322, -0.503, -0.616),
    (8.20, 0.380, 0.391, 0.237, 0.518, 0.063, 0.554, -0.121, 0.391, -0.478, -0.622),
    (7.78, 0.550, 0.463, 0.380, 0.605, 0.180, 0.650, -0.030, 0.463, -0.440, -0.610),
    (7.00, 0.643, 0.517, 0.523, 0.752, 0.217, 0.827, -0.014, 0.583, -0.477, -0.677),
    (6.00, 0.698, 0.580, 0.558, 0.820, 0.313, 1.010, 0.114, 0.660, -0.552, -0.762),
    (5.13, 0.800, 0.580, 0.660, 0.800, 0.441, 1.080, 0.264, 0.680, -0.550, -0.770),
    (4.90, 0.840, 0.580, 0.720, 0.780, 0.465, 1.100, 0.280, 0.700, -0.550, -0.770),
    (4.24, 0.880, 0.580, 0.800, 0.800, 0.505, 1.110, 0.300, 0.720, -0.540, -0.770),
    (3.36, 0.930, 0.580, 0.840, 0.850, 0.545, 1.330, 0.330, 0.800, -0.500, -0.750),
    (2.83, 0.970, 0.580, 0.880, 0.900, 0.575, 1.500, 0.350, 0.900, -0.450, -0.700),
    (2.40, 1.140, 0.640, 1.060, 0.950, 0.625, 1.680, 0.370, 1.000, -0.350, -0.550),
    (2.00, 1.170, 0.700, 1.090, 1.000, 0.645, 1.820, 0.380, 1.100, -0.250, -0.450),
    (1.20, 1.220, 0.720, 1.140, 1.050, 0.665, 2.100, 0.410, 1.200, -0.150, -0.450),
    (0.60, 1.205, 0.720, 1.125, 1.100, 0.665, 2.330, 0.430, 1.300, -0.100, -0.450),
    (0.10, 1.195, 0.710, 1.115, 1.150, 0.645, 2.450, 0.450, 1.400, -0.050, -0.450),
    (-0.50, 1.170, 0.700, 1.090, 1.200, 0.625, 2.300, 0.450, 1.500, 0.000, -0.450),
    (-1.50, 1.085, 0.680, 1.015, 1.250, 0.585, 2.300, 0.450, 1.500, 0.000, -0.450),
    (-2.50, 1.000, 0.650, 0.930, 1.300, 0.545, 2.300, 0.450, 1.500, 0.000, -0.450),
    (-3.50, 0.866, 0.530, 0.816, 1.350, 0.505, 2.300, 0.450, 1.500, 0.000, -0.450),
    (-4.60, 0.710, 0.500, 0.670, 1.400, 0.465, 2.300, 0.450, 1.500, 0.000, -0.450),
    (-5.60, 0.591, 0.480, 0.561, 1.450, 0.445, 2.350, 0.450, 1.500, 0.000, -0.430),
    (-6.40, 0.490, 0.450, 0.470, 1.400, 0.425, 2.300, 0.430, 1.400, -0.020, -0.400),
    (-7.20, 0.360, 0.400, 0.340, 1.200, 0.243, 2.200, 0.194, 1.200, -0.050, -0.360),
    (-7.78, 0.230, 0.350, 0.210, 0.800, 0.140, 1.000, 0.050, 0.700, -0.100, -0.320),
    (-8.10, 0.210, 0.300, 0.190, 0.420, 0.120, 0.450, 0.030, 0.380, -0.120, -0.280),
    (-8.60, 0.190, 0.220, 0.170, 0.300, 0.100, 0.320, 0.020, 0.250, -0.120, -0.240),
    (-9.55, 0.140, 0.190, 0.120, 0.260, 0.070, 0.280, 0.000, 0.200, -0.120, -0.180),
    (-10.50, 0.100, 0.140, 0.080, 0.190, 0.040, 0.200, 0.000, 0.140, -0.100, -0.120),
    (-11.00, 0.060, 0.070, 0.050, 0.100, 0.030, 0.100, 0.000, 0.070, -0.060, -0.070),
    (-11.12, 0.000, 0.000, 0.000, 0.000, 0.000, 0.000, 0.000, 0.000, 0.000, 0.000),
]


def _col(i):
    return [(r[0], r[i]) for r in _T]


SPINE = Line(_col(1))
KEEL = Line(_col(10))
FUSELAGE = Body([
    Longeron("spine", 0.0, _col(1), full=1.17, n=6),
    Longeron("shoulder", _col(2), _col(3), full=1.05, n=4),
    Longeron("wall_foot", _col(4), _col(5), full=1.0, n=4),
    Longeron("edge", _col(6), _col(7), full=1.05, n=5),
    Longeron("lower", _col(8), _col(9), full=1.17, n=5),
    Longeron("keel", 0.0, _col(10), n=1),
])


def fuselage_ring(y):
    FUSELAGE.L[3].sharp = -7.6 < y < 7.30
    return FUSELAGE.ring(y)


def fuselage_stations():
    return jk.stations([(Y_NOSE, 9.50, 0.04), (9.50, 7.50, 0.10), (7.50, 2.40, 0.13), (2.40, -0.2, 0.13),
                        (-0.2, -5.80, 0.18), (-5.80, -8.20, 0.12), (-8.20, -10.8, 0.25), (-10.8, -11.12, 0.04)])


# ------------------------------------------------------------------ canopy (one seat, the big Flanker bubble)
Y_WS0, Y_WS1, Y_CAN1 = 4.90, 4.25, 2.40
CANOPY_TOP = Line([(4.90, 0.845), (4.70, 1.09), (4.45, 1.31), (4.25, 1.44), (3.90, 1.57), (3.50, 1.63), (3.10, 1.62),
                   (2.80, 1.52), (2.60, 1.36), (2.40, 1.16)])
CANOPY_SILL_Z = Line([(4.90, 0.830), (4.25, 0.850), (3.40, 0.890), (2.40, 0.975)])
CANOPY_SILL_X = Line([(4.90, 0.34), (4.60, 0.43), (4.25, 0.46), (3.00, 0.46), (2.60, 0.41), (2.40, 0.31)])   # a narrow bubble
CANOPY_BULGE = Line([(4.90, 0.0), (4.50, 0.02), (4.0, 0.04), (3.2, 0.04), (2.7, 0.025), (2.40, 0.0)])


def canopy_half(y, n=14):
    zt, zs, xs = float(CANOPY_TOP(y)), float(CANOPY_SILL_Z(y)), float(CANOPY_SILL_X(y))
    bulge = float(CANOPY_BULGE(y))
    a = np.linspace(0.0, 0.5 * math.pi, n + 1)
    x = (xs + bulge) * np.sin(a) ** 0.85
    z = zs + (zt - zs) * np.cos(a) ** 1.10
    x[-1] = xs
    return np.stack([x, z], axis=1)


def canopy_stations():
    return jk.stations([(Y_WS0, Y_WS1, 0.05), (Y_WS1, Y_CAN1, 0.08)])


# ------------------------------------------------------------------ wing: 42 deg leading edge, straight trailing edge
Z_WING = 0.45
X_WTIP = 7.30
TAN_LE = math.tan(math.radians(42.0))


def wing_le(x):
    x = np.asarray(x, float)
    return np.where(x < 2.50, 0.10, 0.10 - (x - 2.50) * TAN_LE)


def wing_te(x):
    x = np.asarray(x, float)
    return -5.79 - (x - 2.50) * (6.13 - 5.79) / (X_WTIP - 2.50)


def wing_z(x):
    return Z_WING + 0.0 * np.asarray(x, float)


WING = Surface([
    (1.60, 0.10, -5.75, Z_WING, 0.050),
    (2.50, 0.10, -5.79, Z_WING, 0.050),
    (5.00, float(wing_le(5.0)), float(wing_te(5.0)), Z_WING, 0.042),
    (7.20, float(wing_le(7.2)), float(wing_te(7.2)), Z_WING, 0.035),
    (7.30, float(wing_le(7.3)), float(wing_te(7.3)), Z_WING, 0.035),
], nc=20)
FLAP = (2.60, 4.30, 0.95, 0.82)
AIL = (4.30, 5.95, 0.82, 0.62)
LEF = (2.55, 7.15, 0.80, 0.40)
TIP_POD = dict(x=7.42, z=Z_WING, y0=-3.00, y1=-6.40, r=0.12)

# ------------------------------------------------------------------ engine nacelles: widely spaced, under the LERX / wing
Y_FACE_TOP, Y_FACE_BOT = 2.15, 2.55        # the lower lip reaches further forward
_N = [
    (2.55, 0.46, 1.52, -0.12, -1.13, 5.0),
    (1.80, 0.47, 1.55, -0.10, -1.12, 4.2),
    (0.50, 0.49, 1.60, -0.04, -1.09, 3.5),
    (-1.50, 0.52, 1.68, 0.04, -1.06, 3.0),
    (-4.00, 0.55, 1.76, 0.06, -1.04, 2.6),
    (-6.00, 0.57, 1.79, 0.08, -1.04, 2.3),
    (-7.00, 0.58, 1.78, 0.10, -1.04, 2.1),
    (-7.78, 0.58, 1.78, 0.14, -1.06, 2.0),
]
NACELLE = [Line([(r[0], r[i]) for r in _N]) for i in range(1, 6)]
Y_NAC1 = -7.78
DUCT_DEPTH = 2.0
NOZZLE = dict(x=1.18, z=-0.46, y0=-7.78, y1=-9.55, r0=0.60, r1=0.56, petals=18)


def nacelle_rake(d):
    full = (Y_FACE_TOP - Y_FACE_BOT) / (1.13 - 0.12)
    return full * max(0.0, 1.0 - d / 1.5) ** 1.5


def nacelle_stations():
    return jk.stations([(Y_FACE_BOT, 1.2, 0.12), (1.2, -6.8, 0.40), (-6.8, Y_NAC1, 0.12)])


# ------------------------------------------------------------------ booms, fins, ventral fins, stabilators
BOOM = dict(x=2.20, z=0.25, hw=0.18, hh_up=0.30, hh_lo=0.32, y0=-3.60, y1=-9.45)
FIN_X, FIN_Z, FIN_CANT = 2.30, 0.60, 0.0          # front photos: the fins stand 4.6 m apart, on booms clear of the nozzles
FIN = [
    (0.00, -4.30, -7.75, 0.0, 0.040),
    (0.45, -5.03, -7.82, 0.0, 0.040),
    (3.01, -7.45, -8.38, 0.0, 0.032),
]
RUDDER = (0.45, 2.58, 0.72, 0.55)
VENTRAL = dict(x=2.20, z=-0.07, cant=12.0, sections=[(0.0, -5.90, -7.30, 0.0, 0.05), (0.85, -6.55, -7.20, 0.0, 0.05)])
STAB_Z = -0.03
STAB = Surface([
    (2.25, -6.19, -9.20, STAB_Z, 0.040),
    (4.80, -8.55, -9.39, STAB_Z, 0.035),
    (4.94, -8.80, -9.40, STAB_Z, 0.035),
], airfoil=jk.biconvex_t, nc=14)
STAB_PIVOT = -7.70

# ------------------------------------------------------------------ landing gear (wheelbase 5.88 m, track 4.34 m)
GEAR_NOSE = dict(y=3.18, x=0.0, r=0.33, w=0.18, twin=True)
GEAR_MAIN = dict(y=-2.70, x=2.17, r=0.52, w=0.35)
