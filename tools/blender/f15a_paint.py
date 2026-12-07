"""F-15 ACTIVE (NASA 837): the paint.

NASA's red, white and blue: gloss white all over, a dark blue and a red stripe running from behind the radome along the
fuselage sides to the tail, the fins' tops blue over a red band with NASA in white, 837 in blue below, a blue and a red
band behind the wings' leading edges, NASA on the intakes and the wings, a dark anti-glare panel in front of the
windscreen.  (The real jet's stripes in the photographs; their exact shapes simplified.)
"""

import numpy as np

import f15a_shape as S
import jk_paint as P

WHITE = (0.865, 0.870, 0.880)
BELLY = (0.840, 0.848, 0.858)
RADOME = (0.800, 0.810, 0.820)
BLUE = (0.085, 0.165, 0.420)
RED = (0.720, 0.085, 0.105)
GLARE = (0.120, 0.125, 0.135)


def painter(pos, nrm, oid, names, mask):
    H, W = mask.shape
    p, n = pos[mask].astype(np.float64), nrm[mask].astype(np.float64)
    name = np.array(names)[oid[mask]]
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    ax = np.abs(x)
    yd = y - S.Y0
    starts = lambda *k: np.logical_or.reduce([np.char.startswith(name, s) for s in k])
    is_fin = starts("fin", "rudder")
    is_wing = starts("wing", "ail", "flap")
    is_fus = name == "fuselage"
    is_nac = starts("nacelle", "boom")
    body = is_fus | is_nac

    t = P.smooth(-0.45, 0.15, n[:, 2])
    rgb = np.asarray(BELLY) * (1 - t)[:, None] + np.asarray(WHITE) * t[:, None]
    rgb = rgb * (0.985 + 0.03 * P.fbm(p, 1.4, 3, seed=3))[:, None]
    rgb[is_fus & (yd > -2.40)] = RADOME
    glare = is_fus & (yd < -2.40) & (yd > -3.15) & (n[:, 2] > 0.55) & (ax < 0.40)
    rgb[glare] = GLARE

    # the stripes along the sides: blue over red, rising gently from behind the radome to the tail
    side = body & (np.abs(n[:, 0]) > 0.55) & (yd < -2.60)
    zc = 0.00 + 0.035 * (-2.60 - yd)
    lead = P.smooth(-2.60, -3.10, yd)                       # the stripes start with a slanted cut
    blue = side & (np.abs(z - zc) < 0.20 * lead + 1e-6)
    red = side & (np.abs(z - (zc - 0.34)) < 0.085 * lead + 1e-6)
    rgb[blue] = BLUE
    rgb[red] = RED

    # the fins: a blue top over a red band
    fin_side = is_fin & (np.abs(n[:, 0]) > 0.3)
    rgb[is_fin & (z > 2.78)] = BLUE
    rgb[is_fin & (z > 2.52) & (z < 2.70)] = RED

    # the wings: a blue and a red band behind the leading edge (outboard of the engine bays)
    le = S.Y0 - 8.57 - (ax - 1.45)
    d = le - y
    wtop = is_wing & (n[:, 2] > 0.4) & (ax > 1.9)
    rgb[wtop & (d > 0.55) & (d < 1.05)] = BLUE
    rgb[wtop & (d > 1.15) & (d < 1.40)] = RED

    lines = np.zeros(len(p))
    for yy in (-2.40, -3.10, -7.70, -9.50, -11.40, -13.20, -15.10, -16.60):
        lines = np.maximum(lines, P.line_mask(yd - yy, 0.011) * body)
    for xx in (2.55, 3.60, 4.55):
        lines = np.maximum(lines, P.line_mask(ax - xx, 0.009) * is_wing * (np.abs(n[:, 2]) > 0.5))
    P.LINES = lines                       # the panel lines also go into the normal map (jk_blend.paint)
    rgb = rgb * (1.0 - 0.10 * lines)[:, None]
    near = np.hypot(ax - 0.95, z - 0.12)
    soot = body * P.smooth(-16.4, -17.0, yd) * P.smooth(0.80, 0.55, near)
    rgb = P.mix(rgb, (0.30, 0.29, 0.28), 0.5 * soot)

    # NASA and 837: white on the fins' blue tops, blue elsewhere
    sx = np.sign(n[:, 0])
    white_txt, blue_txt = np.zeros(len(p)), np.zeros(len(p))
    white_txt[fin_side] = P.text_mask("NASA", (yd[fin_side] + 17.25) * sx[fin_side], z[fin_side], (0.0, 3.22), 0.34)
    blue_txt[fin_side] = P.text_mask("837", (yd[fin_side] + 17.05) * sx[fin_side], z[fin_side], (0.0, 1.95), 0.44)
    intake = is_nac & (n[:, 0] * np.sign(x) > 0.6) & (yd > -8.6) & (yd < -5.8)
    blue_txt[intake] = np.maximum(blue_txt[intake], P.text_mask("NASA", (yd[intake] + 7.20) * sx[intake], z[intake],
                                                                (0.0, 0.47), 0.20))
    wr = is_wing & (n[:, 2] > 0.5) & (x > 0)                # NASA on the right wing's top, the left one's bottom
    blue_txt[wr] = np.maximum(blue_txt[wr], P.text_mask("NASA", x[wr], yd[wr], (4.30, -13.75), 0.55))
    wl = is_wing & (n[:, 2] < -0.5) & (x < 0)
    blue_txt[wl] = np.maximum(blue_txt[wl], P.text_mask("NASA", -x[wl], yd[wl], (4.30, -13.75), 0.55))
    rgb = P.mix(rgb, (0.95, 0.95, 0.96), 0.95 * white_txt)
    rgb = P.mix(rgb, BLUE, 0.95 * blue_txt)

    rough = np.full(len(p), 0.38) + 0.05 * (P.fbm(p, 0.7, 2, seed=21) - 0.5)     # gloss paint
    out_rgb = np.zeros((H, W, 3), np.float32)
    out_r = np.zeros((H, W), np.float32)
    out_rgb[mask] = rgb
    out_r[mask] = rough
    return out_rgb, out_r, np.zeros((H, W), np.float32)
