"""F-15 ACTIVE (NASA 837, the F-15B 71-0290): the shape.  The Eagle of f15_shape.py (the same drawing, two seats) as
the ACTIVE flew it in 1993-99 and later as NASA's IFCS test jet:

* no conformal fuel tanks: the engine bays behind the intakes without their bulges (the wing root reaches a little
  further in, under the skin, so the slimmer bays still carry it);
* the Pratt & Whitney pitch / yaw balance beam nozzles (P/YBBN): longer than the Eagle's, twelve big outer petals
  round a wide exit, the actuator ring at their roots (the thrust vectoring nozzles the programme flew);
* the canards of the S/MTD programme (F/A-18 stabilators) on the outer sides of the intakes, just behind the intake
  faces, 20 degrees of dihedral; all moving, the game turns them with the pitch stick (``canard_L`` / ``canard_R``,
  hinge reversed like jk_mesh's canards: the command that lowers a tailplane's leading edge lifts theirs).
"""

import math

import numpy as np

import jk
import jk_std
from f15_shape import *  # noqa: F401,F403   (the Eagle)
from f15_shape import NOZZLE as _EAGLE_NOZZLE
from f15_shape import Y0

NAME = "f15a"

NOZZLE = dict(_EAGLE_NOZZLE, y1=Y0 - 18.45, r1=0.60, petals=12, tip=0.10, ring=True)

# the wing: the same planform, its root carried on in to x 1.25 (inside the slimmer engine bays)
jk_std.wing(globals(), le=[(1.25, Y0 - 8.37), (1.45, Y0 - 8.57), (6.55, Y0 - 13.67)],
            te=[(1.25, Y0 - 14.99), (1.45, Y0 - 15.00), (6.55, Y0 - 15.25)],
            z=lambda x: 0.62 - 0.0175 * np.maximum(np.asarray(x, float) - 1.45, 0.0),
            t=[(1.25, 0.066), (1.45, 0.066), (6.55, 0.030)], x_tip=6.55)

# the intakes and the engine bays without the conformal tanks: (y, inner x, outer x, top z, bottom z, squareness)
_N = [
    (Y0 - 5.50, 0.60, 1.42, 0.80, 0.10, 6.0),
    (Y0 - 6.30, 0.59, 1.44, 0.73, -0.18, 5.5),
    (Y0 - 7.00, 0.58, 1.46, 0.66, -0.40, 5.0),
    (Y0 - 8.50, 0.57, 1.49, 0.64, -0.66, 4.8),
    (Y0 - 9.60, 0.57, 1.52, 0.63, -0.70, 4.8),
    (Y0 - 12.00, 0.56, 1.54, 0.62, -0.70, 4.5),
    (Y0 - 14.50, 0.50, 1.55, 0.62, -0.60, 3.5),
    (Y0 - 16.50, 0.38, 1.55, 0.68, -0.48, 2.4),
    (Y0 - 17.00, 0.35, 1.55, 0.72, -0.48, 2.2),
]
NACELLE = [jk.Line([(r[0], r[i]) for r in _N]) for i in range(1, 6)]

# the canards: the root on the intake's side (inside its skin), the span along the 20 degree dihedral;
# (span from the root, leading edge y, trailing edge y, chord height, thickness)
CANARD_ROOT = (1.40, 0.38)                      # x, z of the root chord
CANARD_DIHEDRAL = 20.0
CANARD_PIVOT = Y0 - 7.20
CANARD_SECTIONS = [(0.0, Y0 - 5.95, Y0 - 8.15, 0.0, 0.045), (2.25, Y0 - 7.95, Y0 - 8.70, 0.0, 0.035)]


def canard_frame(span, y, h):
    """(span along the canard, y, height above its chord plane) -> model space: the plane tilted up by the dihedral."""
    c, s = math.cos(math.radians(CANARD_DIHEDRAL)), math.sin(math.radians(CANARD_DIHEDRAL))
    span, y, h = np.broadcast_arrays(np.asarray(span, float), np.asarray(y, float), np.asarray(h, float))
    x0, z0 = CANARD_ROOT
    return np.stack([x0 + span * c - h * s, y, z0 + span * s + h * c], axis=-1)


CANARD2 = jk.Surface(CANARD_SECTIONS, frame=canard_frame, airfoil=jk.biconvex_t, nc=12)
