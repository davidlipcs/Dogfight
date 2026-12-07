"""F-15 ACTIVE: the airframe meshes (jk_mesh from f15a_shape.py) and its canards."""

import jk_mesh
import f15a_shape as S
from jk_mesh import Piece


def canard():
    """The right canard: its skin and tip, hinged through the pivot along its span - reversed like jk_mesh's canards,
    so the game's stabilator command lifts its leading edge where a tailplane would lower its own."""
    srf = S.CANARD2
    v, f = srf.patch(srf.span0, srf.span1, 0.0, 1.0, step=0.2)
    ring = srf.tip_cap(srf.span1)
    p = Piece(v, f) + Piece(ring, [tuple(range(len(ring)))])
    pivot = S.canard_frame(0.0, S.CANARD_PIVOT, 0.0)
    along = S.canard_frame(1.0, S.CANARD_PIVOT, 0.0) - pivot
    return Piece(p.verts, p.faces, hinge=(pivot, -along))


def airframe():
    out = jk_mesh.airframe(S)
    c = canard()
    out["canard_R"], out["canard_L"] = c, c.mirrored()
    return out
