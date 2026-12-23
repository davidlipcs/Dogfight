"""New York: Liberty, Empire State, Chrysler, One WTC, Brooklyn Bridge, Rockefeller, 432 Park, the Flatiron, the UN."""
from city_lib import *

LIME = (1.02, 0.97, 0.88)


def shaft(m, P, z0, z1, strip, tint=WHITE, top=True, off=0, group=1):
    n = max(1, round((z1 - z0) / HT[strip])); m.walls(P, z0, z1, strip, tint, n, off=off)
    if top: m.parapet(P, z1, 1.4, 0.5, tint); m.cap(P, z1 + 0.1, 'roof', (0.8, 0.8, 0.8))
    return m


def liberty():
    m = Mesh(); G = (0.62, 0.86, 0.72); S = (1.0, 0.94, 0.82); st = []
    for i in range(22): a = PI * i / 11; r = 50 if i % 2 == 0 else 37; st.append((r * math.cos(a), r * math.sin(a)))
    m.walls(st, -4, 8, 'ashlar', (0.88, 0.82, 0.7)); c = [(0, 0)]; [m.face([(*st[i], 8), (*st[(i + 1) % 22], 8), (0, 0, 8)], 'ashlar', None, (0.36, 0.42, 0.26)) for i in range(22)]
    P = rect(0, 0, 30, 30); m.walls(P, 8, 17, 'ashlar', S); m.cornice(P, 16.6, 1.0, 0.8, S); m.cap(P, 17.4, 'ashlar', S)
    z = [(17, 21), (22, 19.4), (36, 15.6), (41, 15.4)]
    for (a, w), (b, v) in zip(z, z[1:]): A, B = rect(0, 0, w, w), rect(0, 0, v, v); [m.face([(*A[i], a), (*A[(i + 1) % 4], a), (*B[(i + 1) % 4], b), (*B[i], b)], 'ashlar', [(0, 0), (w, 0), (w, 1), (0, 1)], S) for i in range(4)]
    for i in range(4): c, s = math.cos(i * PI / 2), math.sin(i * PI / 2); [m.box(c * 8.6 - s * q, s * 8.6 + c * q, 1.6, 1.6, 26, 36, 'ashlar', S, a=i * PI / 2) for q in (-5, -2.4, 0, 2.4, 5)]; m.decal((c * 9.6, s * 9.6, 24), (-s, c, 0), (c, s, 0), 'dark', 5, 7, WHITE)
    Q = rect(0, 0, 16.4, 16.4); m.walls(Q, 41, 45, 'cornice', S, 1); m.cornice(Q, 44.6, 1.3, 1.0, S); m.cap(Q, 46, 'ashlar', S)
    # the statue, 46 m: robe with deep folds, tablet, torch, crown of seven rays
    z0 = 46; r = random.Random(5); folds = [((3.6 * math.cos(a) * (0.9 + 0.2 * r.random()), 3.2 * math.sin(a), z0), (2.2 * math.cos(a + 0.25), 2.0 * math.sin(a + 0.25), z0 + 17), 1.25, 0.8) for a in [2 * PI * i / 13 for i in range(13)]]; m.blob([((0, 0, z0), (0, 0, z0 + 18), 3.4, 2.7), *folds, ((0, 0, z0 + 17), (0, -0.2, z0 + 26), 2.7, 2.1), ((-2.4, 0.4, z0 + 8), (2.6, 0.8, z0 + 24), 1.2), ((2.2, 0, z0 + 25), (4.3, 0.6, z0 + 32), 1.15, 0.85), ((4.3, 0.6, z0 + 32), (4.7, 0.8, z0 + 39), 0.85, 0.65), ((-2.3, 0.2, z0 + 25), (-3.8, 1.6, z0 + 20), 1.05), ((-3.8, 1.6, z0 + 20), (-3.2, 3.2, z0 + 19.5), 0.8), ((0, 0, z0 + 26), (0, 0.2, z0 + 29), 1.0), (0, 0.4, z0 + 31, 1.75), (0, -0.5, z0 + 31.2, 1.6)], 0.75, G, strip='metal', faces=2600)
    o = Mesh(); o.box(0, 0, 4.2, 1.0, -3.6, 3.6, 'metal', G); m.add(o, (-4.0, 3.0, z0 + 20.6), -0.35)
    m.lathe([(0.6, 39), (1.9, 41), (2.1, 41.4), (2.1, 42.2)], 12, 'metal', G, 4.8, 0.9, z0); m.blob([(4.8, 0.9, z0 + 43.4, 1.1), (4.8, 0.9, z0 + 44.8, 0.8), (4.9, 0.9, z0 + 46, 0.45)], 0.4, (1.5, 1.1, 0.42), strip='metal', faces=200); m.lathe([(1.75, 31.6), (2.1, 32.6), (2.1, 33.4)], 14, 'metal', G, 0, 0.2, z0)
    for k in range(7): a = PI * (0.08 + 0.84 * k / 6); m.beam((2 * math.cos(a), 0.2 + 1.2 * math.sin(a), z0 + 33), (5.6 * math.cos(a), 0.2 + 1.9 * math.sin(a), z0 + 33.6 + 3.4 * math.sin(a)), 0.34, 'metal', G)
    return m


def empire():
    m = Mesh(); T = (0.98, 0.93, 0.84); D = (0.86, 0.82, 0.76); m.prism(rect(0, 0, 129, 57), 0, 6, 'shop', T, 'roof'); shaft(m, rect(0, 0, 129, 57), 6, 24, 'office', T); shaft(m, rect(0, 0, 98, 50), 24, 72, 'office', T); shaft(m, rect(0, 0, 84, 46), 72, 92, 'office', T)
    for w, l, a, b in ((60, 41, 92, 262), (48, 47, 92, 240), (54, 36, 262, 292), (44, 32, 292, 320)): shaft(m, rect(0, 0, w, l), a, b, 'office', T)
    for x in (-24, -14, -4.8, 4.8, 14, 24):          # the steel lines that run up the shaft
        for s in (-1, 1): m.box(x, s * (20.8 if abs(x) > 22 else 23.8), 0.8, 0.6, 92, 262 if abs(x) > 22 else 240, 'metal', (1.1, 1.1, 1.12))
    P = rect(0, 0, 24, 22); shaft(m, P, 320, 336, 'glass', (0.9, 0.9, 0.9)); m.parapet(P, 336, 2.4, 0.3, (1, 1, 1), 'metal'); O = ngon(12, 6.6, a0=PI / 12); m.walls(O, 337, 369, 'glass', (0.95, 0.95, 0.95), 5)
    for i in range(4): a = PI / 4 + i * PI / 2; m.prism(rect(6.4 * math.cos(a), 6.4 * math.sin(a), 2, 4.4, a), 337, 362, 'metal', (1.2, 1.2, 1.2), 'metal')
    m.lathe([(7.4, 369), (7.4, 373), (5.6, 375), (5.2, 379), (3.0, 381), (2.4, 387)], 16, 'metal', (1.2, 1.2, 1.2)); m.cyl(0, 0, 1.3, 386, 412, 8, 'metal', (0.95, 0.95, 0.95), 0.9); m.cyl(0, 0, 0.7, 412, 443, 6, 'metal', (0.95, 0.95, 0.95), 0.15); return m


def chrysler():
    m = Mesh(); T = (1.15, 1.12, 1.06); ST = (1.35, 1.38, 1.42); shaft(m, rect(0, 0, 61, 62), 0, 60, 'office', T); shaft(m, rect(0, 0, 48, 44), 60, 100, 'office', T); shaft(m, rect(0, 0, 34, 34), 100, 236, 'office', T); [m.box(sx * 17, sy * 17, 4, 4, 100, 214, 'office', (0.8, 0.8, 0.8), 'roof') for sx in (-1, 1) for sy in (-1, 1)]
    for sx in (-1, 1):
        for sy in (-1, 1): m.beam((sx * 17, sy * 17, 212), (sx * 22, sy * 22, 214), 1.4, 'metal', ST); m.beam((sx * 24, sy * 24, 116), (sx * 27, sy * 27, 118), 1.3, 'metal', ST)
    # the crown: seven tiers of arched steel on every side, triangular windows
    for k in range(7):
        r0 = 16.6 - k * 2.05; z = 234 + k * 6.3 + k * k * 0.35; h = 13.6 - k * 0.7; m.lathe([(r0 * 1.3, z), (r0 * 1.28, z + h * 0.5), (r0 * 1.02, z + h)], 4, 'metal', ST, 0, 0, 0, PI / 4, False)
        for a in range(4):
            c, s = math.cos(a * PI / 2), math.sin(a * PI / 2); d = r0 * 0.93; n = 8; f = lambda t, q=1.0: (c * d - s * r0 * 0.86 * q * math.cos(t), s * d + c * r0 * 0.86 * q * math.cos(t), z + 0.5 + h * 1.12 * q * math.sin(t))
            for i in range(n): p, q = PI * i / n, PI * (i + 1) / n; m.face([(c * d, s * d, z), f(p), f(q)], 'metal', [(0, 0.2), (4, 0.2), (2, 0.9)], ST); m.beam(f(p), f(q), 0.6, 'metal', (1.1, 1.12, 1.15))
            for i in range(1, 6): t = PI * i / 6; x, y, zz = f(t, 0.78); w = r0 * 0.11; m.face([(x - s * -w + c * 0.15, y + c * -w + s * 0.15, zz - w), (x - s * w + c * 0.15, y + c * w + s * 0.15, zz - w), (x + c * 0.15, y + s * 0.15, zz + w * 1.5)], 'white', None, (0.1, 0.1, 0.12))
    m.lathe([(4.0, 286), (1.5, 296), (0.5, 312), (0, 319)], 8, 'metal', ST, smooth=False); return m


def wtc():
    m = Mesh(); G = (1.6, 1.8, 1.98); b = 30.5; z0, z1 = 57, 417; m.prism(rect(0, 0, 61, 61), 0, 57, 'glass', (1.1, 1.15, 1.2), 'roof', rows=15); B = [(b, -b), (b, b), (-b, b), (-b, -b)]; T = [(b * 0.98, 0), (0, b * 0.98), (-b * 0.98, 0), (0, -b * 0.98)]; n = 60; L = lambda p, q, t: (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
    for i in range(4):
        P0, P1, t0, t1 = B[i], B[(i + 1) % 4], T[i], T[(i + 1) % 4]
        for k in range(n):
            u, v = k / n, (k + 1) / n; h = lambda t: z0 + (z1 - z0) * t; a, b2, c, d = P0, P1, t0, t0; A, C, D, E = L(P0, t0, u), L(P1, t0, u), L(P1, t0, v), L(P0, t0, v); w0, w1 = 61 * (1 - u), 61 * (1 - v); m.face([(*A, h(u)), (*C, h(u)), (*D, h(v)), (*E, h(v))] if k < n - 1 else [(*A, h(u)), (*C, h(u)), (*t0, h(v))], 'glass', [(k * 7.5 - w0 / 2, 0), (k * 7.5 + w0 / 2, 0), (k * 7.5 + w1 / 2, 1), (k * 7.5 - w1 / 2, 1)][:4 if k < n - 1 else 3], G)
            A, C, D, E = L(P1, t0, u), L(P1, t1, u), L(P1, t1, v), L(P1, t0, v); w0, w1 = 43 * u, 43 * v; m.face(([(*A, h(u)), (*C, h(u)), (*D, h(v)), (*E, h(v))] if k else [(*P1, h(u)), (*D, h(v)), (*E, h(v))]), 'glass', ([(k * 7.5 - w0 / 2, 0), (k * 7.5 + w0 / 2, 0), (k * 7.5 + w1 / 2, 1), (k * 7.5 - w1 / 2, 1)] if k else [(0, 0), (w1 / 2, 1), (-w1 / 2, 1)]), mul(G, (0.86, 0.88, 0.9)))
        m.beam((*P1, z0), (*t0, z1), 0.5, 'metal', (1.3, 1.3, 1.35)); m.beam((*P1, z0), (*t1, z1), 0.5, 'metal', (1.3, 1.3, 1.35))
    m.parapet([(x, y) for x, y in T], 417, 4, 0.5, (1.2, 1.2, 1.25), 'metal'); m.cap(T, 417, 'roof'); m.cyl(0, 0, 17, 419, 424, 24, 'metal', (1.1, 1.1, 1.15), None, 'metal'); m.cyl(0, 0, 2.2, 424, 470, 8, 'metal', (1.2, 1.2, 1.2), 1.4); m.cyl(0, 0, 1.4, 470, 541, 6, 'metal', (1.2, 1.2, 1.2), 0.2); [m.lathe([(2.6, z), (2.6, z + 2)], 8, 'metal', (1.2, 1.2, 1.2)) for z in range(436, 520, 14)]; return m


def brooklyn():
    m = Mesh(); T = (0.92, 0.84, 0.72); H = 43; S = (0.72, 0.68, 0.62); m.beam((0, -527, -0.4), (0, 527, -0.4), 25, 'road', WHITE, 0.8)
    for x in (-13, -4.4, 4.4, 13): m.lattice((x, -527, 0), (x, -527, 4.6), (x, 527, 4.6), (x, 527, 0), 130, 0.45, S, 0.22)
    m.beam((0, -527, 4.4), (0, 527, 4.4), 5, 'metal', (0.75, 0.6, 0.45), 0.3)
    for s in (-1, 1):
        y = s * 243; m.prism(rect(0, y, 44, 19), -41, -2, 'ashlar', (0.82, 0.75, 0.64), 'ashlar', T); [m.box(x, y, w, 15, -2, 24, 'ashlar', T) for x, w in ((-16.4, 9.4), (0, 7), (16.4, 9.4))]
        for cx in (-7.6, 7.6):          # two pointed arches
            r, n = 4.2, 8; rr = r * 2; Z = 20
            for i in range(2 * n):
                g = lambda t: ((-r + rr * (1 - math.cos(t * PI / 3 / n)) if t <= n else r - rr * (1 - math.cos((2 * n - t) * PI / 3 / n))), Z + rr * math.sin((t if t <= n else 2 * n - t) * PI / 3 / n)); (x0, z0), (x1, z1) = g(i), g(i + 1)
                for e in (-1, 1): Y = y + e * 7.5; Q = [(cx + x0, Y, z0), (cx + x1, Y, z1), (cx + x1, Y, 34), (cx + x0, Y, 34)]; m.face(Q if e < 0 else Q[::-1], 'ashlar', [(q[0], (q[2] - 18) / 17) for q in (Q if e < 0 else Q[::-1])], T)
                m.face([(cx + x0, y - 7.5, z0), (cx + x1, y - 7.5, z1), (cx + x1, y + 7.5, z1), (cx + x0, y + 7.5, z0)][::-1], 'ashlar', None, (0.62, 0.56, 0.48))
        for x, w in ((-16.4, 9.4), (0, 7), (16.4, 9.4)): m.box(x, y, w, 15, 24, 34, 'ashlar', T)
        P = rect(0, y, 42.2, 15); m.walls(P, 34, 40, 'ashlar', T); m.cornice(P, 39.6, 1.5, 1.1, T); m.prism(rect(0, y, 41, 14), 41, H + 1, 'ashlar', T, 'ashlar', T)
        m.prism(rect(0, s * 527, 38, 40), -38, -0.6, 'arcade', (0.9, 0.7, 0.55), 'road')
    f = lambda y: (4.2 + (H - 4.2) * (abs(y) / 243) ** 2) if abs(y) <= 243 else 0.4 + (H - 0.4) * ((527 - abs(y)) / 284) ** 1.25
    for x in (-12.8, -4.2, 4.2, 12.8):
        m.cable(lambda y: (x, y, f(y)), -527, 527, 84, 0.6, S)
        for i in range(1, 100): y = -527 + i * 10.54; m.beam((x, y, 0.4), (x, y, f(y)), 0.12, 'metal', S)
        for s in (-1, 1):
            for k in range(1, 13): [m.beam((x, s * 243, H - 1), (x, s * 243 + e * k * 10, 1), 0.1, 'metal', S) for e in (-1, 1)]
    return m


def rockefeller():
    m = Mesh(); T = (1.0, 0.95, 0.86); shaft(m, rect(0, 0, 100, 32), 0, 58, 'office', T)
    for w, l, h in ((88, 29, 120), (74, 27, 186), (60, 25, 222), (46, 23, 259)): shaft(m, rect((88 - w) * 0.14, 0, w, l), 58, h, 'office', T)
    [m.box(-44 + i * 4, s * 14.8, 0.9, 0.7, 58, 118 + (min(i, 22 - i) > 3) * 60 + (min(i, 22 - i) > 6) * 34, 'ashlar', T) for i in range(23) for s in (-1, 1)]; shaft(m, rect(70, 40, 40, 44), 0, 60, 'office', T); shaft(m, rect(-70, -40, 40, 44), 0, 48, 'office', T); return m


def park432():
    m = Mesh(); C = (1.3, 1.3, 1.28); s = 28.5; z = 0
    for k in range(7):
        P = rect(0, 0, s, s); n = 12
        for f in range(n):
            for i in range(4):
                a, b = P[i], P[(i + 1) % 4]; u = ((b[0] - a[0]) / s, (b[1] - a[1]) / s); o = (u[1], -u[0]); m.beam((a[0], a[1], z + f * 4.72 + 0.4), (b[0], b[1], z + f * 4.72 + 0.4), 0.9, 'white', C, 0.9)
                if f == 0: [m.beam((a[0] + u[0] * s * j / 6, a[1] + u[1] * s * j / 6, z), (a[0] + u[0] * s * j / 6, a[1] + u[1] * s * j / 6, z + n * 4.72), 1.1, 'white', C) for j in range(6)]
        Q = rect(0, 0, s - 1.6, s - 1.6); m.walls(Q, z, z + n * 4.72, 'glass', (0.75, 0.85, 0.95), n); z += n * 4.72; m.walls(rect(0, 0, s - 7, s - 7), z, z + 4.4, 'metal', (0.3, 0.3, 0.3)) if k < 6 else None; z += 4.4 if k < 6 else 0
    m.beam((-s / 2, -s / 2, z), (s / 2, -s / 2, z), 0.9, 'white', C); m.cap(rect(0, 0, s, s), z + 0.4, 'roof'); return m


def flatiron():
    m = Mesh(); T = (1.12, 1.02, 0.86); P = [(-26, -27), (26, -27), (27.4, -24.8), (3.0, 27), (0, 28.4), (-3.0, 27), (-27.4, -24.8)]; P = [(-26, -27), (26, -27), (2.2, 27.4), (-2.2, 27.4)]; m.walls(P, 0, 5, 'shop', T, 1); m.walls(P, 5, 15, 'palace', T, 2); m.cornice(P, 14.8, 0.9, 0.7, T); m.walls(P, 15.6, 66, 'flat', T, 14); m.cornice(P, 65.8, 1.0, 0.8, T); m.walls(P, 67, 81, 'arcade', T, 2); m.cornice(P, 80.6, 2.4, 2.0, T); m.parapet(P, 83, 2, 0.5, T); m.cap(P, 83, 'roof'); return m


def un():
    m = Mesh(); m.prism(rect(0, 0, 22, 87), 0, 154, 'glass', (0.85, 1.15, 1.05), 'roof', rows=41); [m.box(0, s * 44, 22.6, 1.4, 0, 155, 'ashlar', (1.3, 1.3, 1.28)) for s in (-1, 1)]; P = [(20, 30), (62, 40), (62, 118), (20, 108)]; m.walls(P, 0, 14, 'office', (1.2, 1.2, 1.2), 4); m.face([(20, 30, 14), (62, 40, 22), (62, 118, 22), (20, 108, 14)], 'metal', None, (1.1, 1.1, 1.1)); m.lathe([(9, 14), (8, 19), (4, 21), (0, 22)], 16, 'metal', (1.1, 1.1, 1.1), 42, 78); return m


MODELS = dict(liberty=liberty, empire=empire, chrysler=chrysler, wtc=wtc, brooklyn=brooklyn, rockefeller=rockefeller, park432=park432, flatiron=flatiron, un=un)
GROUND = dict(brooklyn=-40)
VIEWS = dict(liberty=[(0.4, 1.2, 0.2)], brooklyn=[(1, -0.7, 0.3)])
