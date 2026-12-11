"""Jet kit: the airframe meshes of a jet from its shape module (<jet>_shape.py), pure numpy.

``airframe(S)`` -> {name: Piece}: the skin pieces of the jet, the moving surfaces with their hinges, the glass, the
intake ducts and the nozzles.  build_<jet>.py turns them into Blender objects (adding the cockpit, the gear, the
lights, the paint); preview.py into a quick .glb for the checks against the drawing.

What a shape module provides: fuselage_ring(y), fuselage_stations(), the canopy (Y_WS0, Y_WS1, Y_CAN1, canopy_half(y),
canopy_stations(), CANOPY_SILL_X / _Z), WING + FLAP / AIL / LEF, STAB + STAB_PIVOT (+ STAB_Z), FIN + FIN_X / FIN_Z /
FIN_CANT + RUDDER, NACELLE lines + Y_FACE_BOT / Y_NAC1 + nacelle_rake(d), NOZZLE, BOOM; optional VENTRAL (fin like
FIN, hanging down) and TIP_POD (wing tip pod).
"""

import math

import numpy as np

import jk

S = None          # the shape module being built (set by airframe())


class Piece:
    """Vertices + polygons + what it is made of (paint, glass, dark, metal, nozzle) and, for a moving surface,
    its hinge (origin, axis)."""

    def __init__(self, verts, faces, mat="paint", hinge=None, uv="auto"):
        self.verts = np.asarray(verts, float).reshape(-1, 3)
        self.faces = [tuple(f) for f in faces]
        self.mat, self.hinge, self.uv = mat, hinge, uv

    def mirrored(self, same_sense=False):
        """The left-hand copy.  Its hinge axis is chosen so that a positive turn moves it the way the game wants
        for both sides: the mirror image of the motion (flaps, ailerons, stabilators, slats: ``same_sense``
        False) or the same motion (rudders: both trailing edges to the right)."""
        faces = [tuple(reversed(f)) for f in self.faces]
        hinge = None
        if self.hinge is not None:
            o, a = self.hinge
            ma = jk.mirror_x(a)
            hinge = (jk.mirror_x(o), ma if same_sense else -ma)
        return Piece(jk.mirror_x(self.verts), faces, self.mat, hinge, self.uv)

    def __add__(self, other):
        n = len(self.verts)
        return Piece(np.vstack([self.verts, other.verts]), self.faces + [tuple(i + n for i in f) for f in other.faces],
                     self.mat, self.hinge, self.uv)


def merge(pieces):
    out = pieces[0]
    for p in pieces[1:]:
        out = out + p
    return out


# ------------------------------------------------------------------ roots that reach the body
def body_triangles(pieces):
    """The triangles of the body pieces (fuselage, nacelles, booms) for root_skirt(): corners, outward normals
    (each piece turned by the sign of its volume, whatever the order of its faces) and the piece of each."""
    a, b, c, pid = [], [], [], []
    for k, p in enumerate(pieces):
        v = p.verts
        for f in p.faces:
            for i in range(1, len(f) - 1):
                a.append(v[f[0]]); b.append(v[f[i]]); c.append(v[f[i + 1]]); pid.append(k)
    a, b, c, pid = np.array(a), np.array(b), np.array(c), np.array(pid)
    n = np.cross(b - a, c - a)
    vol = (a * np.cross(b, c)).sum(axis=1)
    for k in range(len(pieces)):
        m = pid == k
        if vol[m].sum() < 0:
            n[m] *= -1.0
    return a, b, c, n, pid


def _ray_hits(o, d, tri):
    """Every crossing of the ray o + t d (t > 0) with the body, sorted: (t, entering?, piece)."""
    a, b, c, nrm, pid = tri
    e1, e2 = b - a, c - a
    h = np.cross(d, e2)
    det = (e1 * h).sum(axis=1)
    ok = np.abs(det) > 1e-12
    inv = np.where(ok, 1.0 / np.where(ok, det, 1.0), 0.0)
    s = o - a
    u = (s * h).sum(axis=1) * inv
    q = np.cross(s, e1)
    v = (q * d).sum(axis=1) * inv
    t = (e2 * q).sum(axis=1) * inv
    m = ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 1e-6)
    order = np.argsort(t[m])
    return t[m][order], ((nrm[m] @ d) < 0)[order], pid[m][order]


def _turn(v, hinge, deg):
    """Points v turned by deg degrees about hinge (origin, axis) - a moving surface at one of its deflections."""
    if hinge is None or not deg:
        return v
    o, a = np.asarray(hinge[0], float), np.asarray(hinge[1], float)
    a = a / np.linalg.norm(a)
    t = math.radians(deg)
    r = v - o
    return o + r * math.cos(t) + np.cross(a, r) * math.sin(t) + np.outer(r @ a, a) * (1.0 - math.cos(t))


def _cuts(p0, p1, tri):
    """For each segment p0[i] - p1[i]: does it pass through any of the triangles tri = (a, b, c)?"""
    a, b, c = tri[:3]
    e1, e2 = b - a, c - a
    lo = np.minimum(np.minimum(a, b), c) - 1e-3
    hi = np.maximum(np.maximum(a, b), c) + 1e-3
    out = np.zeros(len(p0), bool)
    for i, (s0, s1) in enumerate(zip(p0, p1)):
        m = ~(((s0 < lo) & (s1 < lo)).any(axis=1) | ((s0 > hi) & (s1 > hi)).any(axis=1))
        if not m.any():
            continue
        d = s1 - s0
        A, E1, E2 = a[m], e1[m], e2[m]
        h = np.cross(d, E2)
        det = (E1 * h).sum(axis=1)
        ok = np.abs(det) > 1e-14
        inv = np.where(ok, 1.0 / np.where(ok, det, 1.0), 0.0)
        s = s0 - A
        u = (s * h).sum(axis=1) * inv
        q = np.cross(s, E1)
        v = (q * d).sum(axis=1) * inv
        t = (E2 * q).sum(axis=1) * inv
        out[i] = (ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t >= 0) & (t <= 1)).any()
    return out


def _skirt_cuts(ring, bottom, block, block_edges):
    """Which points of a skirt (root ring -> bottom ring, closed) take part in a quad that cuts the nozzles."""
    n = len(ring)
    nxt = (np.arange(n) + 1) % n
    bad = _cuts(ring, bottom, block)                                     # the sides
    for p0, p1 in ((bottom, bottom[nxt]), (ring, bottom[nxt])):           # the bottom edge, the diagonals
        hit = _cuts(p0, p1, block)
        bad |= hit
        bad[nxt[hit]] = True
    # the nozzle's own edges through the skirt's triangles
    q0, q1 = block_edges
    for tri in ((ring, ring[nxt], bottom[nxt]), (ring, bottom[nxt], bottom)):
        for j in range(n):
            t = (tri[0][j:j + 1], tri[1][j:j + 1], tri[2][j:j + 1])
            if _cuts(q0, q1, t).any():
                bad[j] = bad[nxt[j]] = True
    return bad


def root_skirt(ring, into, tri, margin=0.07, keep=0.6, reach=2.5, block=None, hinge=None, swing=()):
    """The root of a tail surface carried on into the body, so that no gap shows between them: each point of the
    root section goes along ``into`` (down the fin's own plane, inwards for a tailplane, up for a ventral fin)
    until it is ``margin`` inside the skin - never further than ``keep`` of the way through that piece of the body,
    so it cannot come out of the other side.  Where nothing of the body is under the root (a fin overhanging the
    tail) it stays as it is.  ``block``: the nozzles (triangles and edges, see blocker()) - the skirt stops short of
    them, also with the surface turned to each of the ``swing`` deflections about its ``hinge``, so that no root
    reaches into a nozzle.  Returns the skirt (sides and a bottom cap) as a Piece, or None when the root already
    sits in the body."""
    ring = np.asarray(ring, float)
    into = np.asarray(into, float) / np.linalg.norm(into)
    n = len(ring)
    depth = np.full(n, 0.02)
    floor = np.full(n, 0.02)                             # how short a point may get: just under the skin
    need = False
    for i, p in enumerate(ring):
        t, enter, piece = _ray_hits(p, into, tri)
        if not len(t) or t[0] > reach:
            continue
        if not enter[0]:                                 # the first skin it meets is from inside: in already
            depth[i] = 0.03
            continue
        out = [tt for tt, e, k in zip(t[1:], enter[1:], piece[1:]) if k == piece[0] and not e]
        thick = (out[0] - t[0]) if out else 0.3
        depth[i] = min(t[0] + margin, t[0] + keep * thick)
        floor[i] = min(depth[i], t[0] + 0.01)
        if block is not None:                            # a nozzle on the way: stop just before it
            tn = _ray_hits(p, into, block[:5])[0]
            if len(tn) and tn[0] < depth[i] + 0.02:
                depth[i] = floor[i] = max(0.02, min(depth[i], tn[0] - 0.02))
        need = need or t[0] > 0.01
    if not need:
        return None
    if block is not None:
        # the quads between a deep point (in the body) and a short one (beside a nozzle) may still cut a nozzle:
        # pull such points back, first to just under the skin, then right out to the root
        for it in range(12):
            bad = np.zeros(n, bool)
            for deg in (0.0,) + tuple(swing):
                r = _turn(ring, hinge, deg)
                b = _turn(ring + into[None, :] * depth[:, None], hinge, deg)
                bad |= _skirt_cuts(r, b, block, block[5])
            if not bad.any():
                break
            lo = floor if it < 6 else np.full(n, 0.02)
            depth[bad] = lo[bad] + (depth[bad] - lo[bad]) * 0.4
            if it == 11:
                depth[bad] = 0.02
        if np.all(depth <= 0.0201):
            return None
    bottom = ring + into[None, :] * depth[:, None]
    verts = np.vstack([bottom, ring])
    faces = jk.grid_faces(2, n) + [tuple(range(n))[::-1]]
    return Piece(verts, faces)


def blocker(pieces):
    """The nozzles as root_skirt() wants them: body_triangles() and their edges (segment ends)."""
    a, b, c, nrm, pid = body_triangles(pieces)
    e = []
    for p in pieces:
        s = set()
        for f in p.faces:
            for i in range(len(f)):
                u, w = f[i], f[(i + 1) % len(f)]
                s.add((min(u, w), max(u, w)))
        s = np.array(sorted(s))
        e.append((p.verts[s[:, 0]], p.verts[s[:, 1]]))
    return a, b, c, nrm, pid, (np.vstack([x[0] for x in e]), np.vstack([x[1] for x in e]))


def _root_ring(srf, verts, span_a, span_b, step):
    """The first (root) section of a patch made by srf.patch(span_a, span_b, ..., step=step)."""
    n_st = len(srf.spans(span_a, span_b, step))
    return np.asarray(verts, float)[: len(verts) // n_st]


def with_skirt(piece, into, tri, reach=2.5, block=None, swing=()):
    """``piece`` with its root carried into the body (see root_skirt), hinge and material kept.  ``reach``: the
    furthest the body may be (a tailplane's root behind the end of the body would otherwise reach right across
    the nozzles to the far side).  ``block``, ``swing``: keep out of the nozzles, also at these deflections."""
    ring = getattr(piece, "root_ring", None)
    if ring is None or tri is None:
        return piece
    sk = root_skirt(ring, into, tri, reach=reach, block=block, hinge=piece.hinge, swing=swing)
    return piece if sk is None else piece + sk


def fan(ring, tip, reverse=False):
    ring = np.asarray(ring, float)
    n = len(ring)
    faces = [(j, (j + 1) % n, n) for j in range(n)]
    if reverse:
        faces = [tuple(reversed(f)) for f in faces]
    return np.vstack([ring, [tip]]), faces


# ------------------------------------------------------------------ fuselage
def in_hole(c):
    """Cut-outs in the skin (weapons bays): HOLES = [(x0, x1, y0, y1, z_max)] on the right side (mirrored)."""
    for x0, x1, y0, y1, zmax in getattr(S, "HOLES", ()):
        if x0 <= abs(c[0]) <= x1 and y0 <= c[1] <= y1 and c[2] < zmax:
            return True
    return False


def fuselage():
    ys = S.fuselage_stations()
    rings = np.array([S.fuselage_ring(y) for y in ys])
    nr, nc = rings.shape[:2]
    verts = rings.reshape(-1, 3)
    faces = []
    for i in range(nr - 1):
        for j in range(nc):
            a, b = i * nc + j, i * nc + (j + 1) % nc
            c = verts[[a, b, b + nc, a + nc]].mean(axis=0)
            if getattr(S, "Y_OPEN1", S.Y_CAN1) + 0.05 < c[1] < S.Y_WS0 - 0.05 and abs(c[0]) < float(S.CANOPY_SILL_X(c[1])) - 0.03:
                # the cockpit opening under the canopy (up to Y_OPEN1 if the hood runs on behind the seat): the skin over
                # the sill, and the top skin a little under it
                # (a flat topped body like the F-35's would otherwise cross the cockpit tub; its sides stay)
                q = verts[[a, b, b + nc, a + nc]]
                n = np.cross(q[2] - q[0], q[3] - q[1])
                dz = c[2] - float(S.CANOPY_SILL_Z(c[1]))
                if dz > -0.02 or (dz > -0.45 and abs(n[2]) > 0.5 * np.linalg.norm(n)):
                    continue
            if in_hole(c):
                continue
            faces.append((a, b, b + nc, a + nc))
    return Piece(verts, faces)


def canopy():
    ys = S.canopy_stations()
    rings = []
    for y in ys:
        h = S.canopy_half(y)
        right = np.stack([h[:, 0], np.full(len(h), y), h[:, 1]], axis=1)
        left = right[::-1][:-1] * np.array([-1.0, 1.0, 1.0])
        rings.append(np.vstack([left, right]))
    rings = np.array(rings)
    nr, nc = rings.shape[:2]
    return Piece(rings.reshape(-1, 3), jk.grid_faces(nr, nc, close=False), mat="glass")


# ------------------------------------------------------------------ lifting surfaces
def _surface_parts(srf, cuts, span_a, span_b, step=0.22):
    """Split a surface into the fixed part and its moving parts.  ``cuts``: [(name, span0, span1, edge, c0, c1)]
    with edge 'te' (trailing edge flap / aileron, chord c metres) or 'le' (leading edge flap)."""
    pieces = {}
    te_cuts = [c for c in cuts if c[3] == "te"]
    le_cuts = [c for c in cuts if c[3] == "le"]

    def chord_m(cut, sp):
        name, s0, s1, edge, c0, c1 = cut
        return c0 + (c1 - c0) * (sp - s0) / max(s1 - s0, 1e-9)

    def band(cuts_, mid, edge_of):
        """The edge of the fixed part along a spanwise band: it follows the cut of the moving part that covers the
        band all the way (a constant chord fraction would leave a wedge shaped gap where the cut tapers)."""
        for c in cuts_:
            if c[1] - 1e-6 <= mid <= c[2] + 1e-6:
                return lambda sp, c=c: edge_of(chord_m(c, sp) / float(srf.chord(sp)))
        return None

    # the fixed part in spanwise bands between all the cut ends
    ends = sorted(set([span_a, span_b] + [c[1] for c in cuts] + [c[2] for c in cuts]))
    ends = [e for e in ends if span_a - 1e-9 <= e <= span_b + 1e-9]
    fixed = []
    root = None
    for a, b in zip(ends, ends[1:]):
        mid = 0.5 * (a + b)
        front = band(le_cuts, mid, lambda k: k + 0.004) or (lambda sp: 0.0)
        back = band(te_cuts, mid, lambda k: 1.0 - k - 0.004) or (lambda sp: 1.0)
        v, f = srf.patch(a, b, front, back, step=step)
        if root is None:
            root = _root_ring(srf, v, a, b, step)
        fixed.append(Piece(v, f))
    tip_ring = srf.tip_cap(span_b)
    fixed.append(Piece(tip_ring, [tuple(range(len(tip_ring)))]))
    pieces["fixed"] = merge(fixed)
    pieces["fixed"].root_ring = root
    for cut in cuts:
        name, s0, s1, edge, c0, c1 = cut
        if edge == "te":
            v, f = srf.patch(s0, s1, lambda sp, cut=cut: 1.0 - chord_m(cut, sp) / float(srf.chord(sp)), 1.0,
                             nc=8, step=step, cap0=True, cap1=True)
            hs = lambda sp, cut=cut: 1.0 - chord_m(cut, sp) / float(srf.chord(sp))
        else:
            v, f = srf.patch(s0, s1, 0.0, lambda sp, cut=cut: chord_m(cut, sp) / float(srf.chord(sp)),
                             nc=8, step=step, cap0=True, cap1=True)
            hs = lambda sp, cut=cut: chord_m(cut, sp) / float(srf.chord(sp))
        p0 = 0.5 * (srf.point(s0, hs(s0), 1.0) + srf.point(s0, hs(s0), -1.0))
        p1 = 0.5 * (srf.point(s1, hs(s1), 1.0) + srf.point(s1, hs(s1), -1.0))
        axis = p1 - p0 if edge == "te" else p0 - p1         # + = trailing edge down / leading edge down
        pieces[name] = Piece(v, f, hinge=(p0, axis))
        if s0 <= span_a + 1e-6:                          # a moving part from the root (a rudder): its root too
            pieces[name].root_ring = _root_ring(srf, v, s0, s1, step)
    return pieces


def wing():
    cuts = [("flap", S.FLAP[0], S.FLAP[1], "te", S.FLAP[2], S.FLAP[3]),
            ("ail", S.AIL[0], S.AIL[1], "te", S.AIL[2], S.AIL[3])]
    if getattr(S, "LEF", None):                          # (the F-15 has no leading edge flaps)
        cuts.append(("lef", S.LEF[0], S.LEF[1], "le", S.LEF[2], S.LEF[3]))
    return _surface_parts(S.WING, cuts, S.WING.span0, S.WING.span1)


def stab():
    """The all-moving tailplane - or the canard (CANARD, CANARD_PIVOT, CANARD_Z), which the game moves as its
    "stab" too: its hinge axis is reversed, so the same command lifts its leading edge where a tailplane would lower
    its own."""
    canard = getattr(S, "CANARD", None) is not None
    srf = S.CANARD if canard else S.STAB
    v, f = srf.patch(srf.span0, srf.span1, 0.0, 1.0, step=0.2)
    root = _root_ring(srf, v, srf.span0, srf.span1, 0.2)
    ring = srf.tip_cap(srf.span1)
    p = Piece(v, f) + Piece(ring, [tuple(range(len(ring)))])
    if canard:
        pivot = np.array([srf.span0, S.CANARD_PIVOT, S.CANARD_Z])
        axis = np.array([-1.0, 0.0, 0.0])
    else:
        pivot = np.array([srf.span0, S.STAB_PIVOT, getattr(S, "STAB_Z", -0.12)])
        axis = np.array([1.0, 0.0, 0.0])
    out = Piece(p.verts, p.faces, hinge=(pivot, axis))
    out.root_ring = root
    return out


def fin():
    frame = jk.fin_frame(S.FIN_X, S.FIN_Z, S.FIN_CANT, outward=1.0)
    srf = jk.Surface(S.FIN, frame=frame, airfoil=jk.biconvex_t, nc=14)
    parts = _surface_parts(srf, [("rudder", S.RUDDER[0], S.RUDDER[1], "te", S.RUDDER[2], S.RUDDER[3])],
                           srf.span0, srf.span1, step=0.2)
    return parts


def ventral():
    """A ventral fin hanging under the boom (canted outwards by VENTRAL_CANT from straight down)."""
    v = S.VENTRAL
    c, s_ = math.cos(math.radians(v["cant"])), math.sin(math.radians(v["cant"]))

    def frame(span, y, h):
        span, y, h = np.broadcast_arrays(np.asarray(span, float), np.asarray(y, float), np.asarray(h, float))
        return np.stack([v["x"] + span * s_ + h * c, y, v["z"] - span * c + h * s_], axis=-1)
    srf = jk.Surface(v["sections"], frame=frame, airfoil=jk.biconvex_t, nc=10)
    pv, pf = srf.patch(srf.span0, srf.span1, 0.0, 1.0, step=0.2)
    ring = srf.tip_cap(srf.span1)
    out = Piece(pv, pf) + Piece(ring, [tuple(range(len(ring)))])
    out.root_ring = _root_ring(srf, pv, srf.span0, srf.span1, 0.2)
    return out


def tip_pod():
    """A wing tip pod / launch rail (TIP_POD: x, z, y0 (nose), y1 (tail), r)."""
    t = S.TIP_POD
    ys = jk.stations([(t["y0"], t["y0"] - 0.4, 0.05), (t["y0"] - 0.4, t["y1"] + 0.3, 0.3), (t["y1"] + 0.3, t["y1"], 0.1)])
    rings = []
    for y in ys:
        k = min(1.0, (t["y0"] - y) / 0.4) ** 0.6 if y > t["y0"] - 0.4 else 1.0
        k2 = min(1.0, (y - t["y1"]) / 0.3) ** 0.5 if y < t["y1"] + 0.3 else 1.0
        r = t["r"] * max(0.05, min(k, k2))
        rings.append(jk.rounded_ring(t["x"], t["z"], r, r, r, 2.0, 2.0, 16, y=y))
    rings = np.array(rings)
    p = Piece(rings.reshape(-1, 3), jk.grid_faces(len(rings), 16))
    return p + Piece(rings[0], [tuple(range(16))[::-1]]) + Piece(rings[-1], [tuple(range(16))])


# ------------------------------------------------------------------ nacelles, intakes, nozzles
def _nacelle_ring(y_bot, d, seg=40, inset=0.0):
    xi, xo, zt, zb, n = (float(c(y_bot)) for c in S.NACELLE)
    cx, hw = 0.5 * (xi + xo), 0.5 * (xo - xi) - inset
    if getattr(S, "NACELLE_CENTRE", False):            # one intake on the centre line (F-16): xo is its half width
        cx, hw = 0.0, xo - inset
    cz, hh = 0.5 * (zt + zb), 0.5 * (zt - zb) - inset
    r = jk.rounded_ring(cx, cz, hw, hh, hh, n, n, seg)
    if hasattr(S, "nacelle_skew"):                       # a trapezoid mouth with leaning walls (Su-57)
        sk = S.nacelle_skew(y_bot)
        sh, tp = sk[0], sk[1]
        v = (r[:, 2] - cz) / max(hh, 1e-6)
        u = (r[:, 0] - cx) / max(hw, 1e-6)
        r[:, 0] = cx + (r[:, 0] - cx) * (1.0 + tp * v) + sh * v
        if len(sk) > 2:                                  # (F-35) the top lip sloping down outwards by sk[2] a side
            r[:, 2] -= sk[2] * u * np.clip(v, 0.0, 1.0)
        if len(sk) > 3:                                  # (F-22) the bottom lip too: with sk[0] a leaning parallelogram
            r[:, 2] -= sk[3] * u * np.clip(-v, 0.0, 1.0)
    rake = S.nacelle_rake(d)
    r[:, 1] = y_bot + rake * (r[:, 2] - zb)
    return r


def nacelle():
    ys = S.nacelle_stations() if hasattr(S, "nacelle_stations") else \
        jk.stations([(S.Y_FACE_BOT, 1.0, 0.10), (1.0, -3.9, 0.30), (-3.9, S.Y_NAC1, 0.12)])
    outer = np.array([_nacelle_ring(y, S.Y_FACE_BOT - y) for y in ys])
    nr, nc = outer.shape[:2]
    verts = outer.reshape(-1, 3)
    faces = [f for f in jk.grid_faces(nr, nc) if not in_hole(verts[list(f)].mean(axis=0))]
    skin = Piece(verts, faces)
    # the lip and the dark duct inside: the face ring, a little inset, going back 1.6 m to a dark compressor face
    lip = []
    for k, ins in enumerate((0.0, 0.03, 0.05)):
        lip.append(_nacelle_ring(S.Y_FACE_BOT - 0.0 - 0.02 * k, 0.0, inset=ins))
    lip = np.array(lip)
    lip_piece = Piece(lip.reshape(-1, 3), [tuple(reversed(f)) for f in jk.grid_faces(3, nc)])
    duct = [_nacelle_ring(S.Y_FACE_BOT - d, d, inset=0.05 + 0.02 * d) for d in np.linspace(0.04, getattr(S, "DUCT_DEPTH", 1.6), 8)]
    duct = np.array(duct)
    duct_piece = Piece(duct.reshape(-1, 3), [tuple(reversed(f)) for f in jk.grid_faces(len(duct), nc)], mat="dark")
    back = duct[-1]
    cap = Piece(back, [tuple(range(len(back)))], mat="dark")
    return dict(skin=skin + lip_piece, duct=duct_piece + cap)


def _ring_at(ang, cx, cz, hw, hh, k, y):
    """jk.rounded_ring at the given angles (radians, 0 = right, counting towards the top)."""
    c, s_ = np.cos(ang), np.sin(ang)
    ex = 2.0 / k
    x = cx + hw * np.sign(c) * np.abs(c) ** ex
    z = cz + hh * np.sign(s_) * np.abs(s_) ** ex
    return np.stack([x, np.full(len(ang), float(y)), z], axis=1)


def nozzle():
    """The nozzles: round ones with the petals (flaps) of an afterburning nozzle, a sawtooth edged one (F-35), plain
    ones (no afterburner) - or flat two dimensional ones (NOZZLE with hw / hh / n: half width, half height,
    squareness).  NOZZLE keys: x, z, y0 (front), y1 (exit), r0, r1, petals (count), style ("petals", "saw", "plain"),
    tip (how far the petal tips / teeth reach back), ring (the actuator ring round the petals' roots: True / False).
    Returns the outer metal, the dark lining (seen from inside) and the sooty core (the turbine's tail cone and the
    flame holder ring deep inside)."""
    n = S.NOZZLE
    k = n.get("n", 2.0)
    flat = "hw" in n
    hw0, hh0 = n.get("hw", n["r0"]), n.get("hh", n["r0"])
    sh = n["r1"] / n["r0"]
    y0, y1 = n["y0"], n["y1"]
    cx, cz = n["x"], n["z"]
    npet = 0 if flat else int(n.get("petals", 0))
    style = n.get("style", "petals" if npet else "plain")
    if style == "plain":
        npet = 0
    # the angles: per petal m + 1 points, the last one at the same angle as the next petal's first, so that the
    # petals overlap with a little step (the edge of the plate on top)
    if style == "petals":
        m = 4
        per = np.linspace(0.0, 1.0, m + 1)
        phase = np.tile(per, npet)
        ang = 0.5 * np.pi + 2 * np.pi * (np.repeat(np.arange(npet), m + 1) + phase) / npet
    elif style == "saw":
        m = 6
        phase = np.tile(np.arange(m) / m, npet)
        ang = 0.5 * np.pi + 2 * np.pi * (np.repeat(np.arange(npet), m) + phase) / npet
    else:
        phase = np.zeros(32)
        ang = 0.5 * np.pi + 2 * np.pi * np.arange(32) / 32
    seg = len(ang)
    tip = n.get("tip", 0.05 if style == "petals" else 0.11)

    def ring(y, sc, inset=0.0, mod=None, yoff=None):
        r = _ring_at(ang, cx, cz, hw0 * sc - inset, hh0 * sc - inset, k, y)
        if mod is not None:
            r[:, 0] = cx + (r[:, 0] - cx) * mod
            r[:, 2] = cz + (r[:, 2] - cz) * mod
        if yoff is not None:
            r[:, 1] += yoff
        return r

    L = y0 - y1
    scale = lambda y: 0.99 + (sh - 0.99) * (y0 - 0.10 - y) / max(L - 0.10, 1e-6)     # the convergent taper
    rings = [ring(y0 + 0.02, 1.0), ring(y0 - 0.10, 0.99)]
    if style == "petals":
        yp = y1 + 0.55 * L                                  # where the petals start
        over = 1.0 + 0.016 * phase                          # each plate rises to its edge, then the next one starts
        if n.get("ring", True):
            rings += [ring(yp + 0.06, scale(yp + 0.06)), ring(yp + 0.05, scale(yp + 0.05) * 1.018),
                      ring(yp - 0.01, scale(yp - 0.01) * 1.018), ring(yp - 0.02, scale(yp - 0.02) * 0.998)]
        else:
            rings += [ring(yp, scale(yp))]
        for t in (0.35, 0.70):
            y = yp - 0.02 - t * (yp - 0.02 - y1)
            rings.append(ring(y, scale(y), mod=over))
        tips = -tip * (1.0 - (2.0 * phase - 1.0) ** 2)      # rounded petal tips reaching back
        rings.append(ring(y1, sh, mod=over, yoff=tips))
    elif style == "saw":
        tri = 1.0 - np.abs(2.0 * phase - 1.0)
        rings += [ring(y1 + 0.35 * L, scale(y1 + 0.35 * L)), ring(y1 + 0.05, sh * 1.005)]
        tips = -tip * tri                                   # the teeth
        rings.append(ring(y1, sh, yoff=tips))
    else:
        tips = None
        rings += [ring(y1 + 0.05, sh * 1.01), ring(y1, sh)]
    outer = np.array(rings)
    inner0 = ring(y1, sh, 0.03, mod=(1.0 + 0.016 * phase) if style == "petals" else None, yoff=tips)
    inner = np.array([inner0, ring(y1 + 0.25, sh, 0.06), ring(y1 + 0.75, sh, 0.10)])
    p = Piece(outer.reshape(-1, 3), jk.grid_faces(len(outer), seg), mat="metal")
    lipf = np.array([outer[-1], inner[0]])
    p = p + Piece(lipf.reshape(-1, 3), jk.grid_faces(2, seg), mat="metal")
    d = Piece(inner.reshape(-1, 3), [tuple(reversed(f)) for f in jk.grid_faces(len(inner), seg)], mat="dark")
    d = d + Piece(inner[-1], [tuple(range(seg))], mat="dark")
    # deep inside: the turbine's tail cone and the flame holder ring (sooty, seen from behind)
    rr = min(hw0, hh0) * sh
    yb = y1 + 0.73
    a24 = 0.5 * np.pi + 2 * np.pi * np.arange(24) / 24
    base = _ring_at(a24, cx, cz, 0.36 * rr, 0.36 * rr, 2.0, yb)
    cone = Piece(np.vstack([base, [[cx, yb - 0.38 * rr - 0.10, cz]]]),
                 [(j, (j + 1) % 24, 24) for j in range(24)] + [tuple(range(24))[::-1]], mat="soot")
    h0 = _ring_at(a24, cx, cz, 0.58 * rr, 0.58 * rr, 2.0, y1 + 0.44)     # (narrow end towards the exit: it faces
    h1 = _ring_at(a24, cx, cz, 0.74 * rr, 0.74 * rr, 2.0, y1 + 0.54)     # back, the way one looks in)
    holder = Piece(np.vstack([h0, h1]), jk.grid_faces(2, 24), mat="soot")
    return p, d, cone + holder


def boom():
    b = S.BOOM
    ys = jk.stations([(b["y0"], b["y0"] - 0.5, 0.1), (b["y0"] - 0.5, b["y1"] + 0.6, 0.4), (b["y1"] + 0.6, b["y1"], 0.1)])
    rings = []
    for y in ys:
        k = min(1.0, (b["y0"] - y) / 0.5) ** 0.5 if y > b["y0"] - 0.5 else 1.0
        k2 = min(1.0, (y - b["y1"]) / 0.6) ** 0.6 if y < b["y1"] + 0.6 else 1.0
        s = max(0.04, min(k, k2))
        rings.append(jk.rounded_ring(b["x"], b["z"], b["hw"] * s, b["hh_up"] * s, b["hh_lo"] * s, 2.4, 2.4, 20, y=y))
    rings = np.array(rings)
    v, f = rings.reshape(-1, 3), jk.grid_faces(len(rings), 20)
    p = Piece(v, f)
    p = p + Piece(rings[0], [tuple(range(20))[::-1]]) + Piece(rings[-1], [tuple(range(20))])
    return p


# ------------------------------------------------------------------ all of it
def airframe(shape):
    global S
    S = shape
    out = {"fuselage": fuselage(), "canopy": canopy()}
    # the body the tail surfaces stand on (their roots are carried into it: no gap shows under a fin or beside a
    # tailplane, see root_skirt)
    nac = nacelle() if getattr(S, "NACELLE", None) else None
    bm = boom() if getattr(S, "BOOM", None) else None
    body = [out["fuselage"]]
    if nac is not None:
        body += [nac["skin"]] if getattr(S, "NACELLE_CENTRE", False) else [nac["skin"], nac["skin"].mirrored()]
    if bm is not None:
        body += [bm, bm.mirrored()]
    tri = body_triangles(body) if getattr(S, "ROOT_SKIRTS", True) else None
    # ... but never into a nozzle (the skirts stop short of them, the tailplanes and rudders at every deflection
    # the game gives them too)
    nz, nd, nk = nozzle() if getattr(S, "NOZZLE", None) else (None, None, None)
    twin = nz is not None and abs(S.NOZZLE["x"]) > 1e-6
    block = None if nz is None or tri is None else blocker([nz, nz.mirrored()] if twin else [nz])
    w = wing()
    out["wing_R"] = w["fixed"]
    out["wing_L"] = w["fixed"].mirrored()
    for k in ("flap", "ail", "lef"):
        if k in w:
            out[k + "_R"] = w[k]
            out[k + "_L"] = w[k].mirrored()
    if getattr(S, "STAB", None) is not None or getattr(S, "CANARD", None) is not None:
        st = with_skirt(stab(), (-1.0, 0.0, 0.0), tri, reach=0.9, block=block, swing=(-22.0, -11.0, 11.0, 22.0))
        out["stab_R"], out["stab_L"] = st, st.mirrored()
    f = fin()
    up = np.array([math.sin(math.radians(S.FIN_CANT)), 0.0, math.cos(math.radians(S.FIN_CANT))])
    f["fixed"] = with_skirt(f["fixed"], -up, tri, reach=1.4, block=block)
    f["rudder"] = with_skirt(f["rudder"], -up, tri, reach=1.4, block=block, swing=(-45.0, -25.0, 25.0, 45.0))
    if abs(S.FIN_X) < 1e-6:                                # one fin on the centre line
        out["fin"], out["rudder"] = f["fixed"], f["rudder"]
    else:
        out["fin_R"], out["fin_L"] = f["fixed"], f["fixed"].mirrored()
        out["rudder_R"], out["rudder_L"] = f["rudder"], f["rudder"].mirrored(same_sense=True)
    if nac is None:
        pass                                               # (a propeller aircraft: no intakes)
    elif getattr(S, "NACELLE_CENTRE", False):
        out["nacelle_C"], out["duct_C"] = nac["skin"], nac["duct"]
    else:
        out["nacelle_R"], out["nacelle_L"] = nac["skin"], nac["skin"].mirrored()
        out["duct_R"], out["duct_L"] = nac["duct"], nac["duct"].mirrored()
    if nz is None:
        pass
    elif abs(S.NOZZLE["x"]) < 1e-6:                        # one engine
        out["nozzle_C"], out["nozzle_in_C"], out["nozzle_core_C"] = nz, nd, nk
    else:
        out["nozzle_R"], out["nozzle_L"] = nz, nz.mirrored()
        out["nozzle_in_R"], out["nozzle_in_L"] = nd, nd.mirrored()
        out["nozzle_core_R"], out["nozzle_core_L"] = nk, nk.mirrored()
    if bm is not None:
        out["boom_R"], out["boom_L"] = bm, bm.mirrored()
    if getattr(S, "VENTRAL", None):
        V = S.VENTRAL
        down = np.array([math.sin(math.radians(V["cant"])), 0.0, -math.cos(math.radians(V["cant"]))])
        vt = with_skirt(ventral(), -down, tri, reach=0.8, block=block)
        out["ventral_R"], out["ventral_L"] = vt, vt.mirrored()
    if getattr(S, "TIP_POD", None):
        tp = tip_pod()
        out["pod_R"], out["pod_L"] = tp, tp.mirrored()
    return out
