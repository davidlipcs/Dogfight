"""Taipei: Taipei 101, the Grand Hotel, the Chiang Kai-shek memorial with its gate and two halls, the presidential office."""
from city_lib import *

RED = (1.3, 0.34, 0.24)
GOLD = (1.35, 0.95, 0.4)
YT = (0.86, 0.47, 0.13)          # yellow glazed tiles


def notched(w, c):
    a, b = w / 2, w / 2 - c; return [(-b, -a), (b, -a), (b, -b), (a, -b), (a, b), (b, b), (b, a), (-b, a), (-b, b), (-a, b), (-a, -b), (-b, -b)]


def taipei101():
    m = Mesh(); G = (0.72, 1.08, 0.95); E = (0.62, 0.85, 0.76); P = rect(-52, 0, 70, 110); m.walls(P, 0, 26, 'glass', (0.8, 1.05, 0.98)); m.cornice(P, 26, 1.0, 0.8, (0.9, 0.9, 0.9)); m.cap(P, 26.4, 'roof'); m.cyl(-52, 0, 15, 26, 31, 20, 'glass', G, None, 'glass', G); m.walls(rect(0, 0, 66, 66), 0, 6, 'shop', (0.9, 0.95, 0.9), 1)
    m.loft(notched(64, 6), 6, notched(46, 5), 113, 'glass', G); z = 113
    for k in range(4): c, s = math.cos(k * PI / 2), math.sin(k * PI / 2); m.lathe([(0.1, -0.7), (4.2, -0.7), (4.6, 0), (4.2, 0.7), (0.1, 0.7)], 16, 'metal', GOLD, 0, 0, 0) if False else m.face([(c * 25 - s * -4.6, s * 25 + c * -4.6, 108), (c * 25 - s * 4.6, s * 25 + c * 4.6, 108), (c * 24.4 - s * 4.6, s * 24.4 + c * 4.6, 117), (c * 24.4 - s * -4.6, s * 24.4 + c * -4.6, 117)], 'decal', [(8.06, 0.004), (15.94, 0.004), (15.94, 0.955), (8.06, 0.955)], GOLD)
    for i in range(8):
        a, b = notched(43, 5), notched(51, 6); m.cap(b, z, 'metal', E, True) if i else None; m.loft(a, z, b, z + 31.2, 'glass', G, 8, off=i * 7); m.walls(grow(b, 0.7), z + 31.2, z + 32.6, 'metal', (0.9, 1.1, 1.0), 1); m.cap(grow(b, 0.7), z + 32.6, 'metal', (0.7, 0.8, 0.76)); m.cap(grow(b, 0.7), z + 31.2, 'metal', (0.6, 0.7, 0.66), True); m.loft(notched(47, 5.5), z + 32.6, a, z + 33.6, 'metal', E, 1)
        for k in range(4):          # the ruyi clouds and corner dragons
            c, s = math.cos(k * PI / 2), math.sin(k * PI / 2); X = lambda u, v, w: (c * v - s * u, s * v + c * u, w); m.beam(X(-3.6, 26, z + 30), X(3.6, 26, z + 30), 1.0, 'metal', GOLD, 2.0); m.beam(X(-2.0, 26, z + 32.6), X(2.0, 26, z + 32.6), 0.9, 'metal', GOLD, 1.8); q = 24.6; m.beam((q * (c - s), q * (s + c), z + 29), (q * (c - s) * 1.1, q * (s + c) * 1.1, z + 33.6), 1.0, 'metal', (0.95, 1.1, 1.0), 1.6)
        for u in (-12, -4, 4, 12): [m.beam((c * 21.7 - s * u, s * 21.7 + c * u, z), (c * 25.7 - s * u, s * 25.7 + c * u, z + 31), 0.5, 'metal', (0.8, 1.0, 0.9)) for c, s in ((1, 0), (0, 1), (-1, 0), (0, -1))]
        z += 33.6
    m.loft(notched(34, 4), z, notched(38, 4), z + 20, 'glass', G); m.walls(grow(notched(38, 4), 0.6), z + 20, z + 21.4, 'metal', E, 1); m.cap(notched(39, 4), z + 21.4, 'metal', E); z += 21.4; m.loft(notched(22, 3), z, notched(26, 3), z + 16, 'glass', G); m.cap(notched(27, 3), z + 16.6, 'metal', E); m.walls(notched(27, 3), z + 15.6, z + 16.6, 'metal', E, 1); z += 16.6; m.lathe([(8, z), (6.4, z + 9), (5.8, z + 14), (4.2, z + 16), (3.6, z + 26), (2.4, z + 28), (1.6, z + 40), (1.0, z + 48), (0, 508)], 12, 'metal', (0.95, 1.05, 1.0)); [m.lathe([(r, z + d), (r * 1.18, z + d + 0.8), (r, z + d + 1.6)], 12, 'metal', (1.1, 1.15, 1.1)) for r, d in ((6.6, 8), (4.6, 15), (3.4, 26))]; return m


def curved(m, x, y, w, l, z, h, tint, strip='metal', k=0.62, over=2.6, along='y', lift=1.6, kw=0.0, ridge=GOLD):
    """a Chinese roof: the eaves curve up to the corners"""
    c, s = (1, 0) if along == 'y' else (0, 1); w2, l2 = w / 2 + over, l / 2 + over; r = l / 2 * k; P = lambda a, b, zz: (x + (a if along == 'y' else -b), y + (b if along == 'y' else a), zz); n = 6; prof = [(1.0, 0.0), (0.72, 0.22), (0.45, 0.5), (0.2, 0.8), (0.0, 1.0)]
    def ring(t, v):
        W, L = max(w2 * t, 0.02 + kw * w2), r + (l2 - r) * t; out = []
        for (ax, ay), (bx, by) in (((-W, -L), (W, -L)), ((W, -L), (W, L)), ((W, L), (-W, L)), ((-W, L), (-W, -L))):
            for i in range(n): q = i / n; e = abs(2 * q - 1) ** 4 * lift * t * t; out.append(P(ax + (bx - ax) * q, ay + (by - ay) * q, z + h * v + e))
        return out
    R = [ring(t, v) for t, v in prof]; N = 4 * n; U = 0
    for a, b in zip(R, R[1:]):
        for i in range(N):
            j = (i + 1) % N; F = [a[i], a[j], b[j], b[i]]; d = math.dist(a[i], a[j]); m.face(F, strip, [(i * d, 0), (i * d + d, 0), (i * d + d * 0.99, 1), (i * d, 1)], tint)
    for i in range(N): j = (i + 1) % N; a = R[0]; q = (x, y); f = lambda p: (x + (p[0] - x) * 0.82, y + (p[1] - y) * 0.82, z - 0.2); m.face([a[j], a[i], f(a[i]), f(a[j])], 'plaster', None, (1.1, 0.5, 0.32))
    for i in range(4): [m.beam(R[k][i * n], R[k + 1][i * n], 0.5, 'metal', ridge, 0.6) for k in range(4)]
    m.beam(P(0, -r, z + h + 0.3), P(0, r, z + h + 0.3), 0.7, 'metal', ridge, 1.2); [m.box(P(0, e * r, 0)[0], P(0, e * r, 0)[1], 0.9, 0.9, z + h, z + h + 2.2, 'metal', ridge) for e in (-1, 1)]; return m


def grandhotel():
    m = Mesh(); W, L = 46, 116; m.prism(rect(0, 0, 80, 150), -6, 5, 'arcade', (0.95, 0.78, 0.65), 'ashlar', (0.66, 0.63, 0.58)); z = 5
    for i in range(12):
        P = rect(0, 0, W - 6, L - 6); m.walls(P, z, z + 4.4, 'flat', (1.25, 0.78, 0.5), 1); Q = rect(0, 0, W, L); m.walls(Q, z + 3.6, z + 4.6, 'metal', RED, 1); m.cap(Q, z + 4.6, 'ashlar', (0.9, 0.5, 0.36)); m.cap(Q, z + 3.6, 'plaster', (1.0, 0.6, 0.35), True); m.walls(grow(Q, -0.2), z + 4.6, z + 5.4, 'metal', (1.3, 0.8, 0.45), 1) if i < 11 else None; z += 4.6
    for i in range(14): [m.cyl(s * (W / 2 - 1), -L / 2 + 2 + i * (L - 4) / 13, 0.75, 5, z - 1, 8, 'metal', RED) for s in (-1, 1)]
    for i in range(1, 5): [m.cyl(-W / 2 + i * W / 5, s * (L / 2 - 1), 0.75, 5, z - 1, 8, 'metal', RED) for s in (-1, 1)]
    curved(m, 0, 0, W, L, z, 8, YT, k=0.86, over=4, lift=3, kw=0.55); P = rect(0, 0, W * 0.56, L * 0.78); m.walls(P, z + 6, z + 12, 'flat', (1.2, 0.6, 0.4), 1); curved(m, 0, 0, W * 0.56, L * 0.78, z + 12, 11, YT, k=0.72, over=4.5, lift=3); m.prism(rect(34, 0, 18, 44), 5, 13, 'arcade', (1.2, 0.5, 0.35), None); curved(m, 34, 0, 18, 44, 13, 6, YT, k=0.7, over=2.4, lift=2); return m


def ckshall():
    m = Mesh(); WH = (1.32, 1.32, 1.32); B = (0.2, 0.36, 0.95)
    # the hall, 76 m: three terraces, white walls, the blue eight sided double roof; the front looks along -y
    for i, (w, h) in enumerate(((106, 4), (92, 8), (78, 12))): m.prism(rect(0, 60, w, w), 0 if not i else h - 4, h, 'ashlar', WH, 'ashlar', WH); m.parapet(rect(0, 60, w, w), h, 1.2, 0.4, WH)
    for i in range(24): m.box(0, 60 - 53 - 8 + i * 1.35 * 0.9, 18, 1.4, 0, 0.5 + i * 0.5, 'ashlar', WH)
    P = rect(0, 60, 52, 52); m.loft(P, 12, rect(0, 60, 47, 47), 40, 'ashlar', WH, 2); m.decal((0, 60 - 25.4, 24), (1, 0, 0), (0, -1, 0), 'dark', 15, 23, WHITE, 0.4); m.box(0, 60 - 25.4, 19, 1.4, 35.6, 38, 'ashlar', WH)
    def octo(r, z, h, over): n = 8; A, C = ngon(n, r + over, 0, 60, PI / 8), ngon(n, r * 0.5, 0, 60, PI / 8); D = ngon(n, r * 0.78, 0, 60, PI / 8); m.loft(A, z, D, z + h * 0.4, 'metal', B, 2); m.loft(D, z + h * 0.4, C, z + h, 'metal', B, 2); [m.beam((*A[i], z + 0.7), (*D[i], z + h * 0.4), 0.8, 'metal', B) for i in range(n)]; [m.beam((*D[i], z + h * 0.4), (*C[i], z + h), 0.7, 'metal', B) for i in range(n)]; m.loft(ngon(n, r - 1, 0, 60, PI / 8), z - 1.4, A, z, 'metal', (1.1, 0.75, 0.4), 1); return C
    m.walls(ngon(8, 27.5, 0, 60, PI / 8), 38, 43, 'metal', (1.2, 0.8, 0.4), 1); octo(27.5, 43, 9, 4.5); m.walls(ngon(8, 19.5, 0, 60, PI / 8), 50, 55, 'tower', WH, 1); C = octo(19.5, 56, 13, 4.0); m.lathe([(9.8, 69), (4, 72), (1.0, 73)], 8, 'metal', B, 0, 60, smooth=False); m.lathe([(1.2, 72.6), (1.8, 74), (0.8, 75.4), (0, 77.6)], 10, 'metal', GOLD, 0, 60)
    m.cap(rect(0, -110, 70, 210), 0.12, 'ashlar', (0.74, 0.73, 0.7)); m.cap(rect(-60, -40, 44, 100), 0.1, 'white', (0.2, 0.28, 0.12)); m.cap(rect(60, -40, 44, 100), 0.1, 'white', (0.2, 0.28, 0.12))
    # the Liberty Square gate: five arches, eleven blue roofs
    y = -218
    for x, h in ((-32, 15), (-19, 18), (-7.5, 22), (7.5, 22), (19, 18), (32, 15)): m.box(x, y, 2.6, 4.4, 0, h, 'ashlar', WH)
    for x, w, h in ((-25.5, 15, 13), (-13.2, 13, 16), (0, 17, 20), (13.2, 13, 16), (25.5, 15, 13)): m.box(x, y, w - 1, 3.4, h - 3.4, h, 'ashlar', WH); curved(m, x, y, 4.0, w - 1.5, h + 1.4, 3.4, B, k=0.72, over=1.7, along='x', lift=1.0, ridge=B)
    for x in (-32.6, -19, 19, 32.6): curved(m, x, y, 3.6, 5, 17 if abs(x) > 30 else 21, 2.6, B, k=0.5, over=1.4, along='x', lift=0.8, ridge=B)
    # the national theatre and the concert hall
    for s in (-1, 1): x = s * 92; m.prism(rect(x, -100, 66, 96), 0, 5, 'ashlar', WH, 'ashlar', WH); P = rect(x, -100, 44, 72); m.walls(P, 5, 21, 'shop', (1.3, 0.9, 0.7), 3); [m.cyl(x + a * 26, -100 - 40 + i * 8, 1.0, 5, 20, 8, 'metal', RED) for i in range(11) for a in (-1, 1)]; [m.cyl(x - 26 + i * 8.66, -100 + b * 40, 1.0, 5, 20, 8, 'metal', RED) for i in range(1, 6) for b in (-1, 1)]; curved(m, x, -100, 52, 80, 21, 8, YT, k=0.8, over=4, lift=2.6, kw=0.5); m.walls(rect(x, -100, 32, 58), 26, 32, 'flat', (1.3, 0.6, 0.4), 1); curved(m, x, -100, 32, 58, 32, 12, YT, k=0.62, over=4, lift=2.6)
    return m


def office():
    """the presidential office: red brick with white bands, a tower of 60 m"""
    m = Mesh(); T = (1.25, 0.72, 0.58); W = (1.2, 1.15, 1.08); P = rect(0, 0, 84, 140)
    for i in range(4): m.walls(P, i * 4.8, i * 4.8 + 4.2, 'brickwin', T, 1); m.walls(grow(P, 0.15), i * 4.8 + 4.2, i * 4.8 + 4.8, 'ashlar', W, 1)
    m.cornice(P, 19.2, 1.2, 0.9, W); m.parapet(P, 20.4, 1.2, 0.4, W); m.cap(P, 20, 'roof'); [(m.walls(rect(x, y, 14, 14), 19, 27, 'brickwin', T, 2), m.cornice(rect(x, y, 14, 14), 27, 0.9, 0.7, W), m.lathe([(8, 28), (6.6, 31), (3, 33.6), (0, 35)], 8, 'copper', WHITE, x, y, smooth=False)) for x in (-35, 35) for y in (-63, 63)]; S = rect(38, 0, 16, 16)
    for i in range(9): m.walls(S, i * 5.6, i * 5.6 + 4.8, 'brickwin', T, 1); m.walls(grow(S, 0.15), i * 5.6 + 4.8, i * 5.6 + 5.6, 'ashlar', W, 1)
    m.cornice(S, 50.4, 1.0, 0.8, W); m.walls(rect(38, 0, 12, 12), 51.4, 57, 'arcade', W, 1); m.cornice(rect(38, 0, 12, 12), 57, 0.9, 0.7, W); m.lathe([(7.4, 58), (4, 61), (0, 64)], 4, 'copper', WHITE, 38, 0, 0, PI / 4, False); [m.cyl(47.4, -10 + i * 4, 0.7, 0, 9, 8, 'ashlar', W) for i in range(6)]; m.prism(rect(46.4, 0, 5, 26), 9, 10.4, 'ashlar', W, 'ashlar', W); return m


MODELS = dict(taipei101=taipei101, grandhotel=grandhotel, ckshall=ckshall, office=office)
VIEWS = dict(ckshall=[(0.9, -1.2, 0.5)], grandhotel=[(1.2, -0.7, 0.35)])
