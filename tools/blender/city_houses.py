"""The ordinary houses of the towns: whole blocks of 112 x 90 m (streets, courtyards, gardens and trees included), each in a
near and a far (…_f) version, textured from blocks.jpg (city_blocks_sheet.py).  web/js/houses.js sets them out over a city.
    python tools/blender/build_city.py houses"""
import city_lib
import city_blocks_sheet as BS
city_lib.TOP, city_lib.HT, city_lib.BAY, city_lib.SW, city_lib.SH = BS.TOP, dict(BS.HT), BS.BAY, BS.WIDE, BS.HIGH; city_lib.LONG = {'metal': 9, 'white': 14, 'ashlar': 4, 'plaster': 6, 'brick': 6, 'slate': 1.6, 'tile': 1.6}; city_lib.SHEET, city_lib.EDGE = 'blocks.jpg', 0.13
from city_lib import *
HT = city_lib.HT

W, D = 112, 90          # the cell; the streets are 14 m wide, half of them belong to each neighbour
#        whole height, ground floor, one floor, number of floors, cornice
KIND = {'eu5': (20.1, 4.2, 3.6, 4, 1.5), 'eu4': (19.7, 11, 3.6, 2, 1.5), 'eu3': (12.9, 4.2, 3.6, 2, 1.5), 'bk4': (15.9, 0, 3.6, 4, 1.5), 'pan': (22.4, 0, 2.8, 8, 0), 'off': (25.8, 4.2, 3.6, 6, 0), 'gls': (30, 0, 3.75, 8, 0), 'low': (7.2, 0, 3.6, 2, 0)}
CREAM = [(1.12, 1.02, 0.78), (1.1, 0.98, 0.7), (1.15, 1.08, 0.94), (1.02, 0.98, 0.9), (1.08, 0.88, 0.68), (0.98, 0.92, 0.78), (1.1, 0.9, 0.78), (0.92, 0.95, 0.92), (1.16, 1.12, 1.02)]


def front(m, a, b, z0, z1, k, tint=WHITE, off=0):
    """a facade of any height: ground floor, as many floors as fit, cornice"""
    S, B, f, n, C = KIND[k]; H = z1 - z0; L = math.dist(a, b); bay = HT and BS.BAY[k]; u = max(1, round(L / bay)) * bay; u0 = off * bay; q = lambda za, zb, va, vb: m.face([(*a, za), (*b, za), (*b, zb), (*a, zb)], k, [(u0, va), (u0 + u, va), (u0 + u, vb), (u0, vb)], tint)
    if 0.78 < H / S < 1.28: q(z0, z1, 0, 1); return m
    if H <= S: nf = max(1, min(n, round((H - B) / f))); q(z0, z1, 0, (B + nf * f) / S); return m
    z = z0; q(z, z + S - C, 0, 1 - C / S); z += S - C; rest = z1 - z; M = f * n; r = max(1, round(rest / M))
    for i in range(r): q(z + rest * i / r, z + rest * (i + 1) / r, B / S, 1 if i == r - 1 else 1 - C / S)
    return m


def fronts(m, P, z0, z1, k, tint=WHITE, off=0, skip=()):
    for i in range(len(P)):
        if i not in skip: front(m, P[i], P[(i + 1) % len(P)], z0, z1, k, tint, off + i * 5)
    return m


def flat(m, P, z, tint=(1, 1, 1), strip='roof', par=0.0, ptint=None):
    """a roof without a slope: one face (the strip's 6 m are stretched), with a low wall round it when near"""
    L = math.dist(P[0], P[1]); m.face([(*p, z) for p in P], strip, [(0, 0), (L, 0), (L, 1), (0, 1)] if len(P) == 4 else None, tint)
    if par:
        for i in range(len(P)): a, b = P[i], P[(i + 1) % len(P)]; m.wall(a, b, z - 0.2, z + par, 'plaster', ptint or tint, 0, 1, 1)          # (the game draws both sides)
    return m


def tree(m, x, y, z, r, far, seed=0, tint=None):
    q = random.Random(seed * 7 + int(x * 3) + int(y * 5)); t = tint or (q.uniform(0.8, 1.15), q.uniform(0.85, 1.15), q.uniform(0.7, 1.1)); h = r * q.uniform(2.1, 2.7)
    if far: m.lathe([(r * 0.95, z), (0, z + h)], 4, 'leaf', t, x, y, 0, q.uniform(0, 1), True, False)
    else: m.lathe([(r * 0.35, z), (r, z + h * 0.42), (r * 0.72, z + h * 0.78), (0, z + h)], 6, 'leaf', t, x, y, 0, q.uniform(0, 1), True, False)
    return m


def pad(m, far, inner='pave', w=W, d=D, st=7.0, itint=WHITE, x=0, y=0):
    """the half streets round the block and the ground inside"""
    a, b = w / 2, d / 2
    if far == 2: m.face([(-a + x, -b + y, 0), (a + x, -b + y, 0), (a + x, b + y, 0), (-a + x, b + y, 0)], inner, [(0, 0.05), (w / 2.4, 0.05), (w / 2.4, 0.95), (0, 0.95)], mul(itint, (0.86, 0.86, 0.86) if inner == 'grass' else (0.72, 0.72, 0.74))); return m
    o = [(-a, -b), (a, -b), (a, b), (-a, b)]; i = [(-a + st, -b + st), (a - st, -b + st), (a - st, b - st), (-a + st, b - st)]; o = [(p[0] + x, p[1] + y) for p in o]; i = [(p[0] + x, p[1] + y) for p in i]; z = 0.0
    for k in range(4): n = (k + 1) % 4; L = math.dist(o[k], o[n]); m.face([(*o[k], z), (*o[n], z), (*i[n], z), (*i[k], z)], 'street', [(0, 0.5), (L, 0.5), (L - st, 1), (st, 1)], WHITE)
    n = max(1, round((d - 2 * st) / (18 if inner == 'grass' else 9)) // (2 if far else 1)); (x0, y0), (x1, y1) = i[0], i[2]; u = (x1 - x0) / (2.6 if inner == 'grass' else 2.2)
    for k in range(n): a, b = y0 + (y1 - y0) * k / n, y0 + (y1 - y0) * (k + 1) / n; v = (0.03, 0.97) if k % 2 else (0.97, 0.03); m.face([(x0, a, z), (x1, a, z), (x1, b, z), (x0, b, z)], inner, [(k * 17, v[0]), (k * 17 + u, v[0]), (k * 17 + u, v[1]), (k * 17, v[1])], itint)
    if not far: [m.wall(o[k], o[(k + 1) % 4], -5, 0, 'plaster', (0.55, 0.53, 0.5), 0, 1, 1) for k in range(4)]
    return m


def rowhouse(m, a, b, dp, h, k, tint, roof, rt, far, r, ends=(None, None), z=0.0, back=None):
    """one house in a street front from a to b, dp deep; ends: the facade of an open end ('f'), a bare wall ('w') or nothing"""
    L = math.dist(a, b); u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); n = (-u[1], u[0]); P = lambda s, t: (a[0] + u[0] * s + n[0] * t, a[1] + u[1] * s + n[1] * t); c, d = P(L, dp), P(0, dp); off = r.randrange(40); front(m, a, b, z, h, k, tint, off)
    if far == 2 and roof == 'gable': ends = (None, None); X = lambda s, t, zz: (*P(s, t), zz); rh = dp * 0.42; m.face([X(0, 0, h), X(L, 0, h), X(L, dp / 2, h + rh), X(0, dp / 2, h + rh)], rt[0], [(0, 0), (L, 0), (L, 0.9), (0, 0.9)], rt[1]); m.face([X(L, dp, h), X(0, dp, h), X(0, dp / 2, h + rh), X(L, dp / 2, h + rh)], rt[0], [(0, 0), (L, 0), (L, 0.9), (0, 0.9)], rt[1]); return m
    if far == 2 and roof == 'mansard': X = lambda s, t, zz: (*P(s, t), zz); m.face([X(0, 0, h), X(L, 0, h), X(L, 1.5, h + 3.7), X(0, 1.5, h + 3.7)], rt[0], [(0, 0), (L, 0), (L, 0.65), (0, 0.65)], rt[1]); m.face([X(0, 1.5, h + 3.7), X(L, 1.5, h + 3.7), X(L, dp, h + 3), X(0, dp, h + 3)], 'metal', [(0, 0), (L, 0), (L, 1), (0, 1)], mul(rt[1], (1.1, 1.1, 1.12))); return m
    front(m, c, d, z, h, back or k, mul(tint, (0.92, 0.9, 0.88)), off + 7)
    for i, (p, q) in enumerate(((d, a), (b, c))):
        if ends[i] == 'f': front(m, p, q, z, h, k, tint, off + 3)
        elif ends[i] == 'w' or not far: m.wall(p, q, z, h, 'plaster', mul(tint, (0.86, 0.85, 0.83)), 0, 1, 1)
    X = lambda s, t, zz: (*P(s, t), zz)
    if roof == 'gable':
        rh = dp * 0.42; e = 0.0 if far else 0.5; hip = [dp * 0.45 if ends[i] == 'f' else 0 for i in (0, 1)]; m.slope(X(0, -e, h - 0.2), X(L, -e, h - 0.2), X(L - hip[1], dp / 2, h + rh), X(hip[0], dp / 2, h + rh), rt[0], rt[1]); m.slope(X(L, dp + e, h - 0.2), X(0, dp + e, h - 0.2), X(hip[0], dp / 2, h + rh), X(L - hip[1], dp / 2, h + rh), rt[0], rt[1])
        for i, s in ((0, 0), (1, L)):
            A, B = (X(s, dp, h), X(s, 0, h)) if i == 0 else (X(s, 0, h), X(s, dp, h))
            if hip[i]: m.slope(A, B, X(hip[0] if i == 0 else L - hip[1], dp / 2, h + rh), X(hip[0] if i == 0 else L - hip[1], dp / 2, h + rh), rt[0], rt[1])
            elif not far or ends[i] == 'w': m.face([A, B, X(s, dp / 2, h + rh)], 'plaster', [(0, 0), (dp, 0), (dp / 2, 1)], mul(tint, (0.86, 0.85, 0.83)))
        if not far:
            for _ in range(r.choice((1, 2, 2))): s, t = r.uniform(2, L - 2), dp / 2 + r.uniform(-2, 2); x, y = P(s, t); m.box(x, y, 1.6, 0.8, h + rh * 0.4, h + rh + 1.6, 'plaster', r.choice(((0.9, 0.62, 0.5), (0.9, 0.86, 0.8))), a=math.atan2(u[1], u[0]))
            if r.random() < 0.6:
                for i in range(int(L / 5)): s = 2.6 + i * 5; m.face([X(s - 0.8, 1.6, h + 0.9), X(s + 0.8, 1.6, h + 0.9), X(s + 0.8, 1.6, h + 2.7), X(s - 0.8, 1.6, h + 2.7)], 'low', [(0.4, 0.56), (2.5, 0.56), (2.5, 0.92), (0.4, 0.92)], tint); m.face([X(s - 1, 1.4, h + 2.6), X(s + 1, 1.4, h + 2.6), X(s + 1, dp * 0.38, h + 3.2), X(s - 1, dp * 0.38, h + 3.2)], 'metal', None, (0.8, 0.8, 0.82))
    elif roof == 'mansard':
        i0, mh = 1.5, 3.7; m.face([X(0, 0, h), X(L, 0, h), X(L, i0, h + mh), X(0, i0, h + mh)], rt[0], [(0, 0), (L, 0), (L, 0.65), (0, 0.65)], rt[1]); m.face([X(L, dp, h), X(0, dp, h), X(0, dp - i0, h + mh), X(L, dp - i0, h + mh)], rt[0], [(0, 0), (L, 0), (L, 0.65), (0, 0.65)], rt[1]); t = mul(rt[1], (1.1, 1.1, 1.12)); m.face([X(0, i0, h + mh), X(L, i0, h + mh), X(L, dp / 2, h + mh + 1.4), X(0, dp / 2, h + mh + 1.4)], 'metal', [(0, 0), (L, 0), (L, 1), (0, 1)], t); m.face([X(L, dp - i0, h + mh), X(0, dp - i0, h + mh), X(0, dp / 2, h + mh + 1.4), X(L, dp / 2, h + mh + 1.4)], 'metal', [(0, 0), (L, 0), (L, 1), (0, 1)], t)
        for i, s in ((0, 0), (1, L)):
            if not far or ends[i]: Q = [X(s, dp, h), X(s, 0, h), X(s, i0, h + mh), X(s, dp - i0, h + mh)]; m.face(Q if i == 0 else [Q[1], Q[0], Q[3], Q[2]], rt[0] if ends[i] == 'f' else 'plaster', [(0, 0), (dp, 0), (dp - 1.5, 0.6), (1.5, 0.6)], rt[1] if ends[i] == 'f' else mul(tint, (0.9, 0.88, 0.85)))
        if not far:
            for i in range(int(L / 3.4)): s = 1.8 + i * 3.4; m.face([X(s - 0.65, 0.25, h + 0.5), X(s + 0.65, 0.25, h + 0.5), X(s + 0.65, 0.25, h + 2.7), X(s - 0.65, 0.25, h + 2.7)], 'low', [(0.6, 0.55), (2.3, 0.55), (2.3, 0.93), (0.6, 0.93)], (1.15, 1.1, 1)); m.face([X(s - 0.8, 0.1, h + 2.7), X(s + 0.8, 0.1, h + 2.7), X(s + 0.8, 1.4, h + 3.2), X(s - 0.8, 1.4, h + 3.2)], 'metal', None, rt[1])
            for s in (0.6, L - 0.6): x, y = P(s, dp * 0.5); m.box(x, y, 0.9, 5.5, h + mh - 0.5, h + mh + 3.4, 'plaster', (1.0, 0.86, 0.7), a=math.atan2(u[1], u[0]))
    else:
        Q = [a, b, c, d]; flat(m, Q, h - 0.4 if not far else h, rt[1], 'roof', 0 if far else 0.4, tint)
        if not far:
            s, t = r.uniform(0.25, 0.75) * L, dp * r.uniform(0.35, 0.65); x, y = P(s, t); m.box(x, y, min(5, L * 0.4), 4, h - 0.4, h + 2.6, 'plaster', tint, 'roof', math.atan2(u[1], u[0]))
            for _ in range(r.randrange(1, 4)): x, y = P(r.uniform(0.12, 0.88) * L, r.uniform(0.12, 0.88) * dp); m.box(x, y, 1.8, 1.4, h - 0.4, h + 1.1, 'metal', (0.9, 0.9, 0.92), a=math.atan2(u[1], u[0]))
    return m


def perimeter(st, seed, far):
    """a closed block: houses along all four streets, a court with wings and trees"""
    r = random.Random(seed); m = Mesh(); pad(m, far, st.get('court', 'pave'), itint=st.get('ctint', (0.9, 0.88, 0.84))); a, b = W / 2 - 7, D / 2 - 7; dp = st.get('dp', 13); C = [(-a, -b), (a, -b), (a, b), (-a, b)]; plan = random.Random(seed + 99)
    for k in range(4):
        p, q = C[k], C[(k + 1) % 4]; L = math.dist(p, q); u = ((q[0] - p[0]) / L, (q[1] - p[1]) / L); full = k % 2 == 0
        if not full: p, q = (p[0] + u[0] * dp, p[1] + u[1] * dp), (q[0] - u[0] * dp, q[1] - u[1] * dp); L -= 2 * dp
        x, lots = 0.0, []; lo, hi = st['w']
        while x < L - 0.1: w = plan.uniform(lo, hi); w = L - x if L - x - w < lo else w; lots.append((x, x + w, plan.uniform(*st['h']), plan.choice(st['tints']), plan.choice(st['roofs']), plan.random())); x += w
        if far: lots = [(lots[i][0], lots[min(i + 1, len(lots) - 1)][1], (lots[i][2] + lots[min(i + 1, len(lots) - 1)][2]) / 2, lots[i][3], lots[i][4], lots[i][5]) for i in range(0, len(lots), 2)] if far == 1 or len(lots) < 4 else [(0, L * 0.5, lots[0][2], *lots[0][3:]), (L * 0.5, L, lots[-1][2], *lots[-1][3:])]
        for i, (x0, x1, h, t, rf, v) in enumerate(lots):
            if v < st.get('gap', 0) and 0 < i < len(lots) - 1: continue
            K = st['strips'](h, v); e = ('f' if full and i == 0 else 'w' if far and i == 0 else None, 'f' if full and i == len(lots) - 1 else 'w' if far else None); rowhouse(m, (p[0] + u[0] * x0, p[1] + u[1] * x0), (p[0] + u[0] * x1, p[1] + u[1] * x1), dp, h, K, t, rf[0], rf[1:], far, r, e)
    if st.get('wings'):
        for s in range((st['wings'] + 1, st['wings'], 1)[far]):
            x = -a * 0.5 + (s + 0.5 if far == 2 else s) * a * (1.0 / max(1, st['wings'])) + plan.uniform(-4, 4); h = plan.uniform(*st['h']) * 0.8; t = plan.choice(st['tints']); y0, y1 = -b + dp, -b + dp + plan.uniform(*((34, 48) if st['wings'] > 1 else (16, 28))); y1 = min(y1, b - dp - 4); P = [(x - 5, y0), (x + 5, y0), (x + 5, y1), (x - 5, y1)]; fronts(m, P, 0, h, 'low' if h < 9 else 'bk4' if st.get('brick') else 'eu3', t, s, (0,)); rf = plan.choice(st['roofs']); m.slope((x + 5, y0, h), (x + 5, y1, h), (x - 5, y1, h + 3.4), (x - 5, y0, h + 3.4), rf[1], rf[2]); m.wall((x - 5, y1), (x - 5, y0), h, h + 3.4, 'plaster', t, 0, 1, 1)
    if far == 2: return m
    for i in range(st.get('trees', 5) if not far else 2): tree(m, r.uniform(-a + dp + 4, a - dp - 4), r.uniform(-b + dp + 26, b - dp - 3), 0, r.uniform(2.6, 4.2), far, seed)
    return m


def eu(h, v): return ('eu5' if v < 0.7 else 'eu4') if h > 16 else 'eu3'
TILE = [('gable', 'tile', (0.74, 0.7, 0.66)), ('gable', 'tile', (0.62, 0.6, 0.58)), ('gable', 'tile', (0.86, 0.84, 0.78)), ('gable', 'slate', (0.95, 0.8, 0.7)), ('gable', 'metal', (0.55, 0.53, 0.52)), ('gable', 'tile', (0.7, 0.62, 0.56))]
ZINC = [('mansard', 'slate', (0.62, 0.66, 0.72)), ('mansard', 'slate', (0.52, 0.55, 0.6)), ('mansard', 'metal', (0.42, 0.45, 0.49))]
SLATE = [('gable', 'slate', (0.85, 0.8, 0.8)), ('gable', 'slate', (0.7, 0.68, 0.7)), ('gable', 'tile', (0.72, 0.6, 0.55))]
FLAT = [('flat', 'roof', (0.62, 0.6, 0.58)), ('flat', 'roof', (0.44, 0.43, 0.43)), ('flat', 'roof', (0.78, 0.75, 0.7)), ('flat', 'roof', (0.52, 0.47, 0.42))]
BP = dict(w=(15, 25), h=(14.5, 21), tints=CREAM, roofs=TILE, strips=eu, wings=1, trees=5, dp=13)
PA = dict(w=(16, 26), h=(18.5, 21.5), tints=[(1.12, 1.04, 0.86), (1.16, 1.1, 0.96), (1.08, 0.98, 0.8), (1.1, 1.06, 0.95)], roofs=ZINC, strips=lambda h, v: 'eu5' if v < 0.75 else 'eu4', wings=2, trees=3, dp=14)
LO = dict(w=(7, 14), h=(9.5, 14), tints=[(0.95, 0.88, 0.8), (1.0, 0.98, 0.9), (0.82, 0.74, 0.62), (0.74, 0.7, 0.66)], roofs=SLATE, strips=lambda h, v: 'bk4', brick=1, trees=12, dp=10, court='grass', ctint=(0.74, 0.7, 0.7), gap=0.05)
LO2 = dict(w=(14, 28), h=(14, 24), tints=[(1.1, 1.06, 0.96), (0.92, 0.8, 0.7), (1.15, 1.12, 1.05), (0.85, 0.72, 0.62)], roofs=SLATE + FLAT, strips=lambda h, v: ('eu5' if v < 0.5 else 'bk4') if h < 20 else 'eu5', trees=2, dp=15, wings=1, brick=1)


def lots(seed, far, heights, widths, kinds, tints, roofs, tank=False, lane=4.0, garden=False):
    """two rows of single buildings back to back (New York, Tokyo, Taipei, Rio, Cairo)"""
    r = random.Random(seed); m = Mesh(); pad(m, far, 'pave', itint=(0.7, 0.69, 0.68)); a, b = W / 2 - 7, D / 2 - 7; plan = random.Random(seed + 7)
    if far == 2: widths = (max(24, widths[0] * 1.8), max(44, widths[1] * 1.8)); heights = (heights[0] * 1.1, heights[1] * 0.92)
    for s in (-1, 1):
        x = -a
        while x < a - 0.1:
            w = plan.uniform(*widths); w = a - x if a - x - w < widths[0] else w; h = plan.uniform(*heights) if plan.random() < 0.8 else heights[1] * plan.uniform(0.9, 1.25); dp = min(b - lane / 2, plan.uniform(0.75, 1.0) * (b - lane / 2)); k = plan.choice(kinds)(h); t = plan.choice(tints); rt = plan.choice(roofs); g = 0 if plan.random() < 0.75 else 0.6; P = [(x + g, s * b), (x + w - g, s * b), (x + w - g, s * (b - dp)), (x + g, s * (b - dp))]; P = P if s < 0 else P[::-1]
            if h > 42 and w > 17: h1 = h * plan.uniform(0.45, 0.7); fronts(m, P, 0, h1, k, t, plan.randrange(30)); flat(m, P, h1, rt[2]); cx, cy = x + w / 2, s * (b - dp / 2); Q = rect(cx, cy, w * 0.72, dp * 0.7); fronts(m, Q, h1, h, k, t, 3); top, th = Q, h
            else: fronts(m, P, 0, h, k, t, plan.randrange(30)); top, th = P, h
            flat(m, top, th, rt[2], 'roof', 0 if far else 1.0, t); cx, cy = sum(p[0] for p in top) / 4, sum(p[1] for p in top) / 4
            if not far:
                m.box(cx, cy, min(6, w * 0.4), 5, th, th + 3.4, 'plaster', mul(t, (0.9, 0.9, 0.9)), 'roof')
                if tank and plan.random() < 0.55: X, Y = cx + w * 0.22, cy + 4; [m.box(X + i * 1.2, Y + j * 1.2, 0.25, 0.25, th, th + 3.4, 'metal', (0.4, 0.3, 0.25)) for i in (-1, 1) for j in (-1, 1)]; m.cyl(X, Y, 1.9, th + 3.2, th + 6.6, 8, 'brick', (0.75, 0.62, 0.5)); m.lathe([(2.1, th + 6.6), (0, th + 8)], 8, 'metal', (0.4, 0.36, 0.34), X, Y)
                for _ in range(plan.randrange(1, 4)): m.box(cx + plan.uniform(-0.36, 0.36) * w, cy + plan.uniform(-0.36, 0.36) * dp, 2.2, 1.6, th, th + 1.6, 'metal', (0.95, 0.95, 0.96))
            x += w
    for i in range(6): tree(m, -a + 6 + i * (2 * a - 12) / 5, (-1 if i % 2 else 1) * (b + 1.6), 0, 1.9, far, seed) if not far else None
    return m


BRK, OFF, PAN, EU, GLS, LOW = (lambda h: 'bk4'), (lambda h: 'off'), (lambda h: 'pan'), (lambda h: 'eu5' if h > 16 else 'eu3'), (lambda h: 'gls'), (lambda h: 'low' if h < 9 else 'eu3' if h < 15 else 'pan')
STONE = [(1.05, 0.98, 0.85), (0.9, 0.84, 0.76), (1.12, 1.08, 1.0), (0.8, 0.72, 0.64), (0.95, 0.92, 0.88)]; ASIA = [(1.12, 1.12, 1.1), (0.95, 0.96, 0.97), (1.05, 1.0, 0.92), (0.8, 0.82, 0.84), (1.1, 1.02, 0.95), (0.9, 0.82, 0.74)]; SAND = [(1.2, 1.06, 0.82), (1.12, 0.96, 0.72), (1.25, 1.16, 0.98), (1.05, 0.9, 0.7), (1.2, 1.1, 0.9)]; RIO = [(1.25, 1.2, 1.1), (1.15, 1.0, 0.8), (1.05, 0.98, 0.9), (1.2, 0.95, 0.8), (0.95, 1.02, 1.05)]


def estate(seed, far):
    """long panel houses in the green"""
    r = random.Random(seed); m = Mesh(); pad(m, far, 'grass', itint=(0.8, 0.74, 0.76)); T = [(1.1, 1.08, 1.0), (0.98, 1.02, 1.05), (1.12, 1.0, 0.86), (1.0, 1.05, 0.95)]
    slabs = {0: [(-34, 0, 12, 66, 28), (0, 6, 12, 60, 28), (34, 0, 12, 66, 28)], 1: [(0, -26, 88, 12, 31), (-20, 18, 12, 40, 14), (24, 18, 12, 40, 14)], 2: [(-30, -8, 22, 22, 48), (6, 14, 22, 22, 48), (38, -14, 12, 40, 28)]}[seed % 3]
    for i, (x, y, w, l, h) in enumerate(slabs):
        P = rect(x, y, w, l); fronts(m, P, 0, h, 'pan', T[(seed + i) % 4], i * 4); flat(m, P, h, (0.52, 0.51, 0.5), 'roof', 0 if far else 0.8, T[(seed + i) % 4])
        if not far: [m.box(x + (0 if w < l else q * w * 0.3), y + (q * l * 0.3 if w < l else 0), 4, 5, h, h + 3, 'plaster', T[(seed + i) % 4], 'roof') for q in (-1, 0, 1)]
    for i in range((16, 6, 3)[far]):
        x, y = r.uniform(-46, 46), r.uniform(-35, 35)
        if not any(abs(x - s[0]) < s[2] / 2 + 4 and abs(y - s[1]) < s[3] / 2 + 4 for s in slabs): tree(m, x, y, 0, r.uniform(2.6, 4.4), far, seed)
    return m


def villas(seed, far, st='tile'):
    r = random.Random(seed); m = Mesh(); pad(m, far, 'grass', st=6, itint=(0.76, 0.72, 0.72)); n = 5; plan = random.Random(seed + 3)
    for s in (-1, 1):
        for i in range(n):
            x, y = -42 + i * 21 + plan.uniform(-2, 2), s * (24 + plan.uniform(-2, 3)); w, l, h = plan.uniform(9, 12.5), plan.uniform(10, 14), plan.choice((4.4, 6.6, 7.2)); t = plan.choice(CREAM); P = rect(x, y, w, l); fronts(m, P, 0, h, 'low', t, i * 3, (1, 2, 3) if far == 2 and s < 0 else (0, 1, 3) if far == 2 else ()); rt = plan.choice(TILE if st == 'tile' else SLATE); m.hip(x, y, w, l, h, 3.6, rt[1], rt[2], 0.35, over=0.0 if far else 0.6) if far < 2 else m.lathe([(w * 0.76, h), (0, h + 3.6)], 4, rt[1], rt[2], x, y, 0, PI / 4, False, False)
            if not far: m.box(x + 1.5, y + 1, 0.9, 0.7, h + 1, h + 4.4, 'brick', (0.9, 0.8, 0.75)); m.box(x + 7.6, y - s * 2, 3.6, 5.5, 0, 2.7, 'plaster', t, 'roof')
            for _ in range(3 if not far else 1): tree(m, x + plan.uniform(-9, 9), s * plan.uniform(4, 15), 0, plan.uniform(2.2, 4.0), far, seed + i)
    return m


def offices(seed, far):
    r = random.Random(seed); m = Mesh(); pad(m, far, 'pave', itint=(1.05, 1.05, 1.05)); G = [(1.15, 1.1, 1.02), (0.95, 1.02, 0.96), (1.2, 1.14, 1.08)][seed % 3]; O = [(1.12, 1.12, 1.1), (0.75, 0.78, 0.82), (1.05, 0.98, 0.9)][seed % 3]
    sets = [[(-26, 0, 30, 68, 30, 'gls'), (22, -18, 48, 28, 24, 'off'), (22, 20, 48, 26, 38, 'gls')], [(0, 0, 88, 24, 34, 'off'), (-32, -24, 22, 22, 22, 'gls'), (30, 24, 26, 22, 26, 'gls')], [(-22, 0, 42, 60, 22, 'off'), (26, 0, 30, 30, 58, 'gls')]][seed % 3]
    for i, (x, y, w, l, h, k) in enumerate(sets):
        P = rect(x, y, w, l); fronts(m, P, 0, h, k, G if k == 'gls' else O, i * 6); flat(m, P, h, (0.6, 0.6, 0.6), 'roof', 0 if far else 1.2, O)
        if not far: m.box(x, y, w * 0.4, l * 0.4, h, h + 3.6, 'metal', (0.8, 0.8, 0.82)); [m.box(x + r.uniform(-0.35, 0.35) * w, y + r.uniform(-0.35, 0.35) * l, 3, 2.4, h, h + 1.8, 'metal', (1, 1, 1)) for _ in range(5)]
    for i in range(8 if not far else 0): tree(m, -44 + i * 12.5, -36, 0, 2.2, far, seed)
    return m


def tower(seed, far):
    """a skyscraper on its podium"""
    m = Mesh(); pad(m, far, 'pave', itint=(1.05, 1.05, 1.05)); G = [(1.0, 1.12, 1.2), (0.82, 0.95, 1.0), (1.05, 1.15, 1.1), (0.9, 0.9, 0.95), (1.2, 1.25, 1.3)][seed % 5]; S = [(1.08, 1.04, 0.96), (0.85, 0.8, 0.74), (1.15, 1.15, 1.12)][seed % 3]; L = 0 if far else 1; par = 1.4 if L else 0

    def shaft(P, z0, z1, k, t, crown=True): fronts(m, P, z0, z1, k, t, seed * 3); flat(m, P, z1, (0.55, 0.55, 0.55), 'roof', par, t)
    if seed == 0: shaft(rect(0, 0, 80, 60), 0, 18, 'gls', G); shaft(rect(-8, 0, 40, 40), 18, 168, 'gls', G); L and m.box(-8, 0, 18, 18, 168, 176, 'metal', (0.9, 0.9, 0.92)); m.cyl(-8, 0, 0.8, 176, 205, 4 if far else 6, 'metal', (1.1, 1.1, 1.1), 0.2)
    elif seed == 1:          # steps of stone, New York 1930
        z = 0
        for w, l, h in ((84, 62, 24), (62, 48, 62), (46, 38, 112), (34, 28, 146), (22, 18, 162)): shaft(rect(0, 0, w, l), z, h, 'off', S); z = h
        m.lathe([(9, 162), (5, 172), (0, 188)], 4, 'metal', (0.55, 0.75, 0.65), 0, 0, 0, PI / 4, False, False)
    elif seed == 2:          # tapering glass
        a, b = rect(0, 0, 50, 46), rect(0, 0, 30, 26); shaft(rect(0, 0, 76, 64), 0, 14, 'off', S); n = 7
        for i in range(n):
            P, Q = [[(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) for p, q in zip(a, b)] for t in (i / n, (i + 1) / n)]; z0, z1 = 14 + 29 * i, 43 + 29 * i; [m.face([(*P[k], z0), (*P[(k + 1) % 4], z0), (*Q[(k + 1) % 4], z1), (*Q[k], z1)], 'gls', [(k * 50, 0), (k * 50 + 48, 0), (k * 50 + 47, 1), (k * 50 + 1, 1)], G) for k in range(4)]
        flat(m, b, 217, (0.8, 0.8, 0.8)); L and [m.beam((*a[k], 14), (*b[k], 226), 0.8, 'metal', (1.2, 1.2, 1.25)) for k in range(4)]
    elif seed == 3:          # round
        shaft(rect(0, 0, 70, 60), 0, 16, 'gls', G); n = 10 if far else 20; P = ngon(n, 21); z = 16
        for i in range(4): [m.face([(*P[k], z), (*P[(k + 1) % n], z), (*P[(k + 1) % n], z + 30), (*P[k], z + 30)], 'gls', [(k * 132 / n, 0), ((k + 1) * 132 / n, 0), ((k + 1) * 132 / n, 1), (k * 132 / n, 1)], G, [(p[0] / 21, p[1] / 21, 0) for p in (P[k], P[(k + 1) % n], P[(k + 1) % n], P[k])]) for k in range(n)]; z += 30
        m.cap(P, z, 'roof', (0.8, 0.8, 0.8)); m.cyl(0, 0, 13, z, z + 9, n, 'metal', (0.9, 0.92, 0.95), 11, 'roof')
    elif seed == 4:          # two slabs
        shaft(rect(0, 0, 86, 62), 0, 12, 'off', S); shaft(rect(-20, -6, 20, 46), 12, 142, 'gls', G); shaft(rect(18, 8, 20, 44), 12, 116, 'gls', mul(G, (0.86, 0.86, 0.9))); L and [m.box(-20, y, 21, 1.2, 12, 145, 'white', (1.2, 1.2, 1.2)) for y in (-29.4, 17.4)]
    elif seed == 5: shaft(rect(0, 0, 60, 54), 0, 88, 'off', S); shaft(rect(0, 0, 44, 40), 88, 128, 'off', S); L and [m.box(x, y, 6, 6, 128, 134, 'metal', (0.9, 0.9, 0.9)) for x in (-10, 10) for y in (-9, 9)]
    elif seed == 6:          # flats, Hong Kong and Dubai style
        shaft(rect(0, 0, 88, 66), 0, 15, 'off', S); [shaft(rect(x, y, 18, 34, a), 15, h, 'pan', (1.12, 1.08, 1.0)) for x, y, a, h in ((-28, 0, 0, 118), (0, 4, PI / 2, 132), (28, 0, 0, 108))]
    elif seed == 7:          # a sloping top
        P = rect(0, 0, 38, 44); shaft(rect(0, 0, 72, 66), 0, 20, 'gls', G); fronts(m, P, 20, 150, 'gls', G, 5); a, b, c, d = [(*p, 150) for p in P]; e, f = (P[2][0], P[2][1], 186), (P[3][0], P[3][1], 186); m.face([a, b, e, f], 'gls', [(0, 0), (38, 0), (38, 1), (0, 1)], (1.2, 1.3, 1.35)); m.face([b, c, e], 'gls', [(0, 0), (44, 0), (44, 1)], G); m.face([d, a, f], 'gls', [(0, 0), (44, 0), (0, 1)], G); m.face([c, d, f, e], 'gls', [(0, 0), (38, 0), (38, 1), (0, 1)], G)
    else:          # stone frame and glass, a lit crown
        shaft(rect(0, 0, 64, 60), 0, 26, 'off', S); P = rect(0, 0, 42, 42); shaft(P, 26, 192, 'off', S); shaft(rect(0, 0, 34, 34), 192, 212, 'gls', (1.3, 1.3, 1.2)); L and [m.box(*p, 4, 4, 26, 204, 'plaster', S) for p in P]
    if L: [tree(m, -44 + i * 12.5, s * 35.5, 0, 2.0, far, seed) for i in range(8) for s in (-1, 1)]
    return m


def park(seed, far):
    r = random.Random(seed); m = Mesh(); a, b = W / 2, D / 2; [m.face([(-a, -b + k * 18, 0), (a, -b + k * 18, 0), (a, -b + k * 18 + 18, 0), (-a, -b + k * 18 + 18, 0)], 'grass', [(k * 17, v), (k * 17 + 43, v), (k * 17 + 43, 1 - v), (k * 17, 1 - v)], (0.72, 0.7, 0.7)) for k, v in ((0, 0.03), (1, 0.97), (2, 0.03), (3, 0.97), (4, 0.03))]; m.beam((-a, -b + 20, 0.05), (a, b - 26, 0.05), 3, 'pave', (1.1, 1.05, 0.95), 0.1) if not far else None
    for i in range((34, 14, 8)[far]): tree(m, r.uniform(-a + 3, a - 3), r.uniform(-b + 3, b - 3), 0, r.uniform(3, 5.2) * (1.25 if far else 1), far, seed)
    return m


def church(far):
    m = Mesh(); pad(m, far, 'grass', itint=(0.76, 0.72, 0.72)); T = (1.18, 1.1, 0.9); P = rect(6, 0, 46, 20); fronts(m, P, 0, 13, 'low', T) if False else m.walls(P, 0, 13, 'plaster', T, 1); m.gable(6, 0, 46, 20, 13, 9, 'plaster', T, 'tile', (0.74, 0.7, 0.66), along='x', over=0.4 if not far else 0)
    if not far: [m.face([(6 - 18 + i * 9 - 1, s * 10.06, 4), (6 - 18 + i * 9 + 1, s * 10.06, 4), (6 - 18 + i * 9 + 1, s * 10.06, 10), (6 - 18 + i * 9 - 1, s * 10.06, 10)][::-s], 'gls', [(0, 0.1), (1, 0.1), (1, 0.3), (0, 0.3)], (0.4, 0.42, 0.5)) for i in range(5) for s in (-1, 1)]
    m.walls(rect(-22, 0, 10, 10), 0, 30, 'plaster', T, 1); m.lathe([(7.4, 30), (6.6, 33), (3, 37), (2.4, 40), (0.6, 45), (0, 56)] if not far else [(7.2, 30), (3, 38), (0, 56)], 8 if not far else 4, 'metal', (0.42, 0.72, 0.6), -22, 0, 0, None if not far else PI / 4, False, False); [tree(m, x, y, 0, 3.6, far, 3) for x, y in ((-40, 26), (-38, -28), (40, 28), (42, -24), (10, 30), (12, -30))]
    if not far: [m.decal((0, 0, 0), (1, 0, 0), (0, 0, 1), 'clock') for _ in ()]
    for s in (-1, 1): h = 14; P = rect(s * 0 + 38, s * 27, 18, 12); fronts(m, P, 0, 8, 'low', CREAM[1]); m.hip(38, s * 27, 18, 12, 8, 4, 'tile', (0.74, 0.7, 0.66), 0.4, over=0, along='x')
    return m


def small(seed, far):
    """fillers of 52 x 42 m for the leftover corners"""
    m = Mesh(); r = random.Random(seed); w, d = 52, 42; pad(m, far, 'pave' if seed not in (3, 4) else 'grass', w, d, 5, (0.95, 0.93, 0.9) if seed not in (3, 4) else (0.76, 0.72, 0.72)); a, b = w / 2 - 6, d / 2 - 6
    if seed == 0: rowhouse(m, (-a, -8), (0, -8), 14, 19, 'eu5', CREAM[0], 'gable', TILE[0][1:], far, r, ('f', None)); rowhouse(m, (0, -8), (a, -8), 14, 17, 'eu5', CREAM[3], 'gable', TILE[1][1:], far, r, (None, 'f'))
    elif seed == 1: P = rect(0, 0, 32, 20); fronts(m, P, 0, 16, 'off', (1.05, 1.02, 0.96)); flat(m, P, 16, (0.6, 0.59, 0.57), 'roof', 0 if far else 1, (1, 1, 1))
    elif seed == 2: P = rect(-6, 0, 22, 26); fronts(m, P, 0, 12.5, 'eu3', CREAM[4]); m.hip(-6, 0, 22, 26, 12.5, 6, 'tile', (0.74, 0.7, 0.66), 0.4, over=0); Q = rect(13, -4, 12, 16); fronts(m, Q, 0, 7, 'low', CREAM[2]); m.hip(13, -4, 12, 16, 7, 3.6, 'tile', (0.64, 0.6, 0.57), 0.4, over=0)
    elif seed == 3: [(fronts(m, rect(x, y, 10, 12), 0, 6.6, 'low', CREAM[i + 2]), m.hip(x, y, 10, 12, 6.6, 3.6, 'tile', TILE[i][2], 0.35, over=0)) for i, (x, y) in enumerate(((-13, 2), (10, -4)))]
    elif seed == 5: P, Q = rect(-9, 0, 18, 26), rect(10, 2, 16, 22); fronts(m, P, 0, 19, 'eu5', STONE[0]); flat(m, P, 19, FLAT[0][2], 'roof', 0 if far else 1, STONE[0]); fronts(m, Q, 0, 13, 'eu3', STONE[3]); flat(m, Q, 13, FLAT[3][2], 'roof', 0 if far else 1, STONE[3])
    elif seed == 6: rowhouse(m, (-a, -7), (a, -7), 14, 19, 'eu5', PA['tints'][1], 'mansard', ZINC[0][1:], far, r, ('f', 'f'))
    for i in range(3 + 5 * (2 < seed < 5) + 6 * (seed == 4) if not far else 2 + 3 * (seed == 4)): x, y = r.uniform(-a, a), (r.choice((-1, 1)) * r.uniform(12, 15) if seed != 4 else r.uniform(-b, b)); tree(m, x, y, 0, r.uniform(2.4, 3.8), far, seed)
    return m


def ruin(seed, far):
    """a block that bombs have hit: walls without roofs, heaps of rubble"""
    r = random.Random(seed); m = Mesh(); pad(m, far, 'pave', itint=(0.5, 0.46, 0.42)); a, b = W / 2 - 7, D / 2 - 7; C = [(-a, -b), (a, -b), (a, b), (-a, b)]; SO = [(0.5, 0.46, 0.4), (0.62, 0.55, 0.46), (0.38, 0.35, 0.33)]
    for k in range(4):
        p, q = C[k], C[(k + 1) % 4]; L = math.dist(p, q); n = int(L / 6); u = ((q[0] - p[0]) / L, (q[1] - p[1]) / L); nn = (-u[1] * 12, u[0] * 12); h = [max(1.5, r.uniform(-4, 17)) for _ in range(n + 1)]; t = r.choice(SO)
        for i in range(n):
            x0, x1 = L * i / n, L * (i + 1) / n; A, B = (p[0] + u[0] * x0, p[1] + u[1] * x0), (p[0] + u[0] * x1, p[1] + u[1] * x1); h0, h1 = h[i], h[i + 1]; m.face([(*A, 0), (*B, 0), (*B, h1), (*A, h0)], 'eu5', [(x0, 0), (x1, 0), (x1, h1 / 20.1), (x0, h0 / 20.1)], t)
            if r.random() < 0.7: A2, B2 = (A[0] + nn[0], A[1] + nn[1]), (B[0] + nn[0], B[1] + nn[1]); g0, g1 = h0 * r.uniform(0.3, 1.1), h1 * r.uniform(0.3, 1.1); m.face([(*B2, 0), (*A2, 0), (*A2, g0), (*B2, g1)], 'eu5', [(x0, 0), (x1, 0), (x1, g0 / 20.1), (x0, g1 / 20.1)], mul(t, (0.85, 0.85, 0.85)))
            if i % 3 == 0 and not far: A2 = (A[0] + nn[0], A[1] + nn[1]); m.face([(*A, 0), (*A2, 0), (*A2, h0 * 0.6), (*A, h0 * 0.95)], 'brick', [(0, 0), (12, 0), (12, 1), (0, 1)], (0.6, 0.5, 0.45))
    n = 9 if not far else 5; Z = [[(max(0, r.uniform(-1.5, 5.5)) if 0 < i < n and 0 < j < n else 0) for j in range(n + 1)] for i in range(n + 1)]; P = lambda i, j: (-a - 3 + (2 * a + 6) * i / n, -b - 3 + (2 * b + 6) * j / n, Z[i][j] + 0.1)
    for i in range(n):
        for j in range(n): m.face([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], r.choice(('brick', 'plaster', 'roof')), [(i * 9, 0), (i * 9 + 9, 0), (i * 9 + 9, 1), (i * 9, 1)], r.choice(((0.5, 0.44, 0.4), (0.42, 0.4, 0.38), (0.6, 0.5, 0.42))))
    if not far: [m.beam((r.uniform(-40, 40), r.uniform(-28, 28), 0.5), (r.uniform(-40, 40), r.uniform(-28, 28), r.uniform(2, 9)), 0.5, 'metal', (0.3, 0.26, 0.24)) for _ in range(14)]
    return m


LIST = {}
for i in range(5): LIST[f'bp{i}'] = (lambda f, i=i: perimeter({**BP, 'h': [(14.5, 21), (16, 21), (11, 18), (13, 20), (17, 21.5)][i]}, 11 + i, f))
for i in range(4): LIST[f'pa{i}'] = (lambda f, i=i: perimeter(PA, 31 + i, f))
for i in range(3): LIST[f'lo{i}'] = (lambda f, i=i: perimeter(LO, 41 + i, f))
for i in range(3): LIST[f'lc{i}'] = (lambda f, i=i: perimeter(LO2, 51 + i, f))
for i in range(5): LIST[f'ny{i}'] = (lambda f, i=i: lots(61 + i, f, [(18, 34), (22, 60), (30, 90), (16, 26), (40, 110)][i], (15, 32), [BRK, BRK, EU, OFF] if i in (0, 3) else [BRK, OFF, EU, GLS], STONE, FLAT, True))
for i in range(5): LIST[f'as{i}'] = (lambda f, i=i: lots(71 + i, f, [(9, 24), (12, 34), (7, 15), (18, 44), (8, 28)][i], (10, 19), [OFF, PAN, LOW, EU], ASIA, FLAT, False, 5))
for i in range(4): LIST[f'sa{i}'] = (lambda f, i=i: lots(81 + i, f, [(7, 18), (9, 24), (6, 13), (12, 34)][i], (11, 21), [LOW, PAN, EU], SAND if i != 3 else RIO, [('flat', 'roof', (0.86, 0.74, 0.56)), ('flat', 'roof', (0.7, 0.6, 0.47)), ('flat', 'roof', (0.95, 0.84, 0.66))], False, 5))
for i in range(3): LIST[f'pn{i}'] = (lambda f, i=i: estate(i, f))
for i in range(4): LIST[f'vl{i}'] = (lambda f, i=i: villas(91 + i, f, 'tile' if i < 3 else 'slate'))
for i in range(3): LIST[f'of{i}'] = (lambda f, i=i: offices(i, f))
for i in range(9): LIST[f'tw{i}'] = (lambda f, i=i: tower(i, f))
for i in range(2): LIST[f'pk{i}'] = (lambda f, i=i: park(5 + i, f))
LIST['ch0'] = church
for i in range(7): LIST[f'sm{i}'] = (lambda f, i=i: small(i, f))
for i in range(2): LIST[f'rn{i}'] = (lambda f, i=i: ruin(3 + i, f))
MODELS = {}
for k, f in LIST.items(): MODELS[k] = (lambda f=f: f(0)); MODELS[k + '_f'] = (lambda f=f: f(1)); MODELS[k + '_g'] = (lambda f=f: f(2))
GROUND = {k: -5.2 for k in MODELS}
VIEWS = {k: [(0.8, -1, 0.75)] for k in MODELS}
