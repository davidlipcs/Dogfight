"""Jet kit, the life on the paint (pure numpy): what every painter's clean livery gets on top of it before it is
saved, so the jets look used rather than new.

- panels from other paint batches: some panels and most moving surfaces a shade lighter or darker, a hair warmer
  or cooler;
- grime that the airflow drew back in streaks, more of it on the belly, where the paint is also rougher;
- worn leading edges: the paint chipped lighter and smoother where the air and the rain hit it;
- fastener rows: dotted lines a texel or two beside the painter's panel lines;
- stencils: the rescue arrow and the seat warning under the canopy, NO STEP on the wings, small data blocks;
- formation light strips (the pale "slime lights") on the jets that have them.

Everything is kept faint: these show up close, in the hangar view and on the ground, and do not change the
jet's colour from a distance.
"""

import numpy as np

import jk_paint as P

LOW_VIS = {"f22", "f35", "j20", "su57"}                   # the stealth jets: every marking in a darker shade of the skin
SLIME = {"f15", "f15a", "f16", "f22", "f35", "fa18", "typhoon"}      # the jets with formation light strips
NO_STENCIL = set()


def _starts(name, *k):
    return np.logical_or.reduce([np.char.startswith(name, s) for s in k])


def _mix(c, col, a):
    a = np.clip(np.asarray(a, float), 0.0, 1.0)[:, None]
    return c * (1.0 - a) + np.asarray(col, float) * a


def _fasteners(lines, mask, p):
    """Dotted rows two texels beside the panel lines (image space: the atlas texels next to a line are next to it
    on the skin, the islands' few seams aside).  -> 0..1 per masked texel"""
    h = np.zeros(mask.shape, np.float32)
    h[mask] = lines
    on = h > 0.5

    def grow(m, r):
        out = m.copy()
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                if dy or dx:
                    out |= np.roll(m, (dy, dx), axis=(0, 1))
        return out
    band = grow(on, 2) & ~grow(on, 1)
    b = band[mask].astype(np.float32)
    # a fastener every 3 cm along the row (the phase runs along any direction the line takes)
    ph = np.modf(np.abs(p[:, 0] + 1.37 * p[:, 1] + 0.71 * p[:, 2]) / 0.03)[0]
    return b * (ph < 0.38)


def _arrow(u, v, base, length, shaft, head_w, head_l):
    """An arrow pointing +v from ``base`` (u, v).  -> bool"""
    du, dv = u - base[0], v - base[1]
    sh = (np.abs(du) < 0.5 * shaft) & (dv >= 0) & (dv < length - head_l)
    t = (dv - (length - head_l)) / head_l
    hd = (t >= 0) & (t <= 1) & (np.abs(du) < 0.5 * head_w * (1.0 - t))
    return sh | hd


def _triangle(u, v, centre, side):
    """An equilateral triangle pointing up, its outline and its core.  -> (outline, core) bool"""
    hgt = side * 0.866
    t = (v - (centre[1] - hgt / 3.0)) / hgt
    inside = (t >= 0) & (t <= 1) & (np.abs(u - centre[0]) < 0.5 * side * (1.0 - t))
    t2 = (v - (centre[1] - hgt / 3.0 + 0.012)) / (hgt - 0.036)
    core = (t2 >= 0) & (t2 <= 1) & (np.abs(u - centre[0]) < 0.5 * (side - 0.040) * (1.0 - t2))
    return inside & ~core, core


def _data_block(u, v, origin, rows=3, width=0.20, seed=1):
    """Little blocks of stencilled text seen from a step away: rows of letter-sized dashes.  -> 0..1"""
    du, dv = u - origin[0], origin[1] - v
    out = np.zeros(len(u), np.float32)
    for r in range(rows):
        lo = r * 0.024
        row = (dv >= lo) & (dv < lo + 0.013) & (du >= 0)
        length = width * (0.55 + 0.45 * ((seed * 7 + r * 13) % 10) / 10.0)
        word = np.floor(du / 0.05).astype(np.int64)
        gap = P._hash(word, np.full_like(word, r), np.full_like(word, seed), 77) < 0.18
        letter = np.modf(du / 0.0095)[0] < 0.72
        out = np.maximum(out, (row & (du < length) & ~gap & letter).astype(np.float32))
    return out


def weather(rgb, rough, metal, pos, nrm, oid, names, mask, S=None, lines=None, jet=""):
    """Adds the wear and the small markings to the painter's arrays (H, W, ...) in place."""
    p = pos[mask].astype(np.float64)
    n = nrm[mask].astype(np.float64)
    name = np.array(names)[oid[mask]]
    c = rgb[mask].astype(np.float64)
    r = rough[mask].astype(np.float64)
    m = metal[mask].astype(np.float64)
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    ax = np.abs(x)
    base = c.copy()                                          # the livery as painted (the markings take its shade)

    # 1. panels from other batches: blocks of skin, and the moving surfaces and doors each on their own
    cell = np.floor(p / np.array([0.80, 1.15, 0.55])).astype(np.int64)
    pick = P._hash(cell[:, 0], cell[:, 1], cell[:, 2], 101)
    shade = np.where(pick > 0.64, (P._hash(cell[:, 0], cell[:, 1], cell[:, 2], 202) - 0.5) * 0.060, 0.0)
    warm = np.where(pick > 0.64, (P._hash(cell[:, 0], cell[:, 1], cell[:, 2], 303) - 0.5) * 0.012, 0.0)
    moving = _starts(name, "flap", "ail", "rudder", "lef", "stab", "canard", "door_", "hood_", "bay_")
    if moving.any():
        ids = oid[mask].astype(np.int64)
        own = (P._hash(ids, ids * 3 + 1, ids * 7 + 2, 404) - 0.5) * 0.070
        shade = np.where(moving, own, shade)
    c = c * (1.0 + shade)[:, None]
    c[:, 0] += warm
    c[:, 2] -= warm

    # 2. grime the airflow streaked back (long along the flight direction), heavier underneath and in patches
    q = np.stack([x / 0.11, y / 2.2, z / 0.11], axis=-1)
    streak = 0.6 * P.value_noise(q, 1.0, 7) + 0.4 * P.value_noise(q * 2.3, 1.0, 8)
    belly = P.smooth(0.25, -0.65, n[:, 2])
    patch = P.fbm(p, 2.4, 2, seed=31)
    dirt = ((0.014 + 0.032 * belly) * P.smooth(0.45, 0.85, streak) + 0.016 * belly) * (0.55 + 0.9 * patch)
    c = _mix(c, (0.19, 0.18, 0.165), dirt)
    r = r + 0.9 * dirt

    # 3. worn leading edges: the paint chipped lighter and smoother where the air and the rain hit it
    lifting = _starts(name, "wing", "lef", "stab", "fin", "canard", "ventral", "ail")
    front = P.smooth(0.50, 0.90, n[:, 1])
    radome = (np.char.startswith(name, "fus") | (name == "nose")) * P.smooth(0.80, 0.97, n[:, 1]) * 0.6
    chips = P.smooth(0.52, 0.66, P.fbm(p, 0.07, 3, seed=41))
    wear = np.maximum(front * lifting, radome) * (0.30 + 0.70 * chips)
    c = c + (np.minimum(c * 1.16 + 0.035, 1.0) - c) * (0.55 * wear)[:, None]
    r = r - 0.14 * wear

    # 4. fastener rows beside the panel lines
    if lines is not None and len(lines) == len(p):
        f = _fasteners(np.asarray(lines, np.float32), mask, p)
        c = c * (1.0 - 0.085 * f)[:, None]
        r = r + 0.05 * f

    # 5. stencils and lights (from the shape module's numbers)
    if S is not None and jet not in NO_STENCIL:
        low = jet in LOW_VIS
        dark = base * 0.60
        side = np.abs(n[:, 0]) > 0.55
        frame = name == "canopy_frame"
        sx = np.sign(n[:, 0])
        u_side = y * sx                                       # reading direction on either side (forwards on the right)
        y_ws1, y_can1 = float(S.Y_WS1), float(S.Y_CAN1)
        z_sill = float(S.CANOPY_SILL_Z(y_ws1 - 0.30))

        def put(sel, col, a=0.92):
            nonlocal c
            sel = sel & ~frame
            if sel.any():
                colv = col[sel] if np.ndim(col) == 2 else np.broadcast_to(np.asarray(col, float), (sel.sum(), 3))
                c[sel] = c[sel] * (1 - a) + colv * a

        # the rescue arrow pointing up at the canopy release, RESCUE under it
        yr = y_ws1 - 0.32
        arr = side & _arrow(u_side, z, (yr * sx, z_sill - 0.30), 0.20, 0.030, 0.090, 0.065)
        rescue_col = dark if low else np.broadcast_to((0.78, 0.36, 0.08), c.shape)
        put(arr, rescue_col)
        txt = np.zeros(len(p))
        for s_ in (1.0, -1.0):
            ss = side & (sx == s_) & (np.abs(y - yr) < 0.25) & (np.abs(z - (z_sill - 0.36)) < 0.06)
            if ss.any():
                txt[ss] = P.text_mask("RESCUE", u_side[ss], z[ss], (yr * s_, z_sill - 0.36), 0.040)
        put(txt > 0.5, dark if low else np.broadcast_to((0.10, 0.10, 0.10), c.shape))
        # the ejection seat warning, a red triangle (dark grey on the stealth jets)
        yt = y_ws1 - 0.80
        ol, core = np.zeros(len(p), bool), np.zeros(len(p), bool)
        for s_ in (1.0, -1.0):
            ss = side & (sx == s_) & (np.abs(y - yt) < 0.10) & (np.abs(z - (z_sill - 0.20)) < 0.10)
            if ss.any():
                o_, c_ = _triangle(u_side[ss], z[ss], (yt * s_, z_sill - 0.20), 0.11)
                ol[ss], core[ss] = o_, c_
        put(ol, dark if low else np.broadcast_to((0.55, 0.10, 0.08), c.shape))
        put(core, dark * 1.25 if low else np.broadcast_to((0.80, 0.16, 0.10), c.shape), 0.85)

        # small data blocks: by the nose and on the rear fuselage
        for k, (yb, zb) in enumerate(((y_ws1 + 1.05, z_sill - 0.45), (y_can1 - 1.40, z_sill - 0.30))):
            for s_ in (1.0, -1.0):
                ss = side & (sx == s_) & (np.abs(y - yb) < 0.40) & (np.abs(z - zb) < 0.12)
                if ss.any():
                    blk = np.zeros(len(p))
                    blk[ss] = _data_block(u_side[ss], z[ss], (yb * s_ - 0.10, zb + 0.03), 3, 0.20, seed=k * 2 + int(s_ > 0))
                    put(blk > 0.5, dark, 0.80)

        # NO STEP on the wings, near the leading edge and out by the flaps
        top = (n[:, 2] > 0.6) & _starts(name, "wing", "lef", "flap", "ail")
        xt = float(S.X_WTIP)
        for fx, dy in ((0.42, -0.42), (0.68, -0.30)):
            xs = fx * xt
            yc = float(S.wing_le(xs)) + dy
            for s_ in (1.0, -1.0):
                ss = top & (np.sign(x) == s_) & (np.abs(ax - xs) < 0.35) & (np.abs(y - yc) < 0.08)
                if ss.any():
                    t = np.zeros(len(p))
                    t[ss] = P.text_mask("NO STEP", x[ss], y[ss], (s_ * xs, yc), 0.055)
                    put(t > 0.5, dark, 0.85)

        # formation light strips: the nose sides and the fins
        if jet in SLIME:
            pale = (0.80, 0.84, 0.58)
            yn = y_ws1 + 0.62
            put(side & (np.abs(y - yn) < 0.20) & (np.abs(z - (z_sill - 0.14)) < 0.028), pale, 0.85)
            fin = _starts(name, "fin") & (np.abs(n[:, 0]) > 0.4)
            if fin.any():
                hmax = float(S.FIN[-1][0])
                cant = np.radians(float(S.FIN_CANT))
                hm = 0.55 * hmax
                zs = float(S.FIN_Z) + hm * np.cos(cant)
                ss = [sec for sec in S.FIN]
                hs = np.array([sec[0] for sec in ss])
                yle = float(np.interp(hm, hs, [sec[1] for sec in ss]))
                yte = float(np.interp(hm, hs, [sec[2] for sec in ss]))
                ym = 0.5 * (yle + yte)
                put(fin & (np.abs(z - zs) < 0.030) & (np.abs(y - ym) < 0.22), pale, 0.85)

    rgb[mask] = np.clip(c, 0.0, 1.0)
    rough[mask] = np.clip(r, 0.05, 1.0)
    metal[mask] = m
