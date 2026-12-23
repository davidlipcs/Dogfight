"""Dubai: Burj Khalifa, Burj Al Arab, the Frame, the Emirates Towers, the Museum of the Future, the Cayan Tower."""
from city_lib import *

SIL = (1.2, 1.26, 1.32)


def burj():
    m = Mesh(); G = (1.4, 1.55, 1.66); m.prism(ngon(36, 88), -2, 3, 'ashlar', (0.95, 0.9, 0.8), 'ashlar', (0.9, 0.86, 0.78))
    # three wings; in every spiral turn one of them steps back
    LEN = [58, 52, 46, 40, 34, 28.5, 23.5, 19, 15]; Zt = lambda w, i: 72 + (i * 3 + w) * 20.6
    def wing(L, W): n = 5; return [(-0.01, -W / 2), (L - W * 0.42, -W / 2)] + [(L - W * 0.42 + W * 0.5 * math.cos(a), W * 0.5 * math.sin(a)) for a in [-PI / 2 + PI * (k + 1) / (n + 1) for k in range(n)]] + [(L - W * 0.42, W / 2), (-0.01, W / 2)]
    for w in range(3):
        an = w * 2 * PI / 3 + PI / 2; c, s = math.cos(an), math.sin(an); R = lambda P: [(x * c - y * s, x * s + y * c) for x, y in P]; z = 0
        for i, L in enumerate(LEN):
            W = 24 - i * 1.25; P = R(wing(L, W)); z1 = Zt(w, i); m.walls(P, z, z1, 'glass', G, skip=(len(P) - 1,)); m.walls(grow(P, 0.35), z1 - 7.5, z1 - 5.6, 'metal', SIL, 1); m.cap(P, z1, 'metal', SIL); m.walls(grow(P, 0.2), z1, z1 + 1.6, 'metal', SIL, 1)
            for k in range(2, len(P) - 2): m.beam((*P[k], z), (*P[k], z1 + 3), 0.8, 'metal', SIL)
            for t in (0.3, 0.55, 0.8): [m.beam((t * L * c - q * s, t * L * s + q * c, z), (t * L * c - q * s, t * L * s + q * c, z1 + 2), 0.7, 'metal', SIL) for q in (-W / 2 - 0.1, W / 2 + 0.1)]
            z = z1
    zc = 0
    for r, z in ((13.5, 610), (10, 640), (7.4, 672)): m.walls(ngon(12, r, a0=PI / 12), max(0, zc if zc else 420), z, 'glass', G); m.cap(ngon(12, r, a0=PI / 12), z, 'metal', SIL); zc = z
    for r0, r1, z0, z1 in ((5.4, 5.0, 672, 705), (3.8, 3.4, 705, 742), (2.4, 1.8, 742, 780), (1.2, 0.3, 780, 828)): m.cyl(0, 0, r0, z0, z1, 10, 'metal', SIL, r1); m.cyl(0, 0, r0 + 0.5, z0, z0 + 2, 10, 'metal', SIL)
    return m


def alarab():
    m = Mesh(); W = (1.35, 1.36, 1.36); G = (0.85, 1.05, 1.2); m.prism([(80 * math.cos(a) * (1 + 0.12 * math.cos(3 * a)), 80 * math.sin(a) * (1 + 0.12 * math.cos(3 * a))) for a in [2 * PI * i / 30 for i in range(30)]], -8, 3, 'ashlar', (1.0, 0.95, 0.85), 'ashlar', (0.95, 0.9, 0.8)); D = lambda z: 46 * math.sqrt(max(0.0, 1 - (z / 214) ** 2.3)) + 6; n = 27; ap = (0, -34)
    def Vp(z): d = D(z); w = d * 0.72; return (w, ap[1] + d * 1.25), (-w, ap[1] + d * 1.25)
    for i in range(n):
        z0, z1 = 3 + i * 7.4, 3 + (i + 1) * 7.4; (A, B), (C, E) = Vp(z0), Vp(z1)
        for a, b, o in ((ap, A, 0), (B, ap, 1)):
            c, d = ((ap, C) if not o else (E, ap)); m.loft([a, b, b, a][:2] + [b, a], z0, [c, d, d, c], z1, 'glass', G, 2) if False else [m.face([(*[a[q] + (c[q] - a[q]) * u for q in (0, 1)], z0 + 7.4 * u), (*[b[q] + (d[q] - b[q]) * u for q in (0, 1)], z0 + 7.4 * u), (*[b[q] + (d[q] - b[q]) * v for q in (0, 1)], z0 + 7.4 * v), (*[a[q] + (c[q] - a[q]) * v for q in (0, 1)], z0 + 7.4 * v)], 'glass', [(0, 0), (math.dist(a, b), 0), (math.dist(c, d), 1), (0, 1)], G) for u, v in ((0, 0.5), (0.5, 1))]; m.beam((*a, z0), (*b, z0), 0.7, 'white', W, 1.6)
        # the sail: a white skin bulging between the wing tips
        k = 8; g = lambda P, Q, t, d: (P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t + d * 0.34 * math.sin(PI * t))
        for j in range(k): t0, t1 = j / k, (j + 1) / k; m.face([(*g(A, B, t0, D(z0)), z0), (*g(A, B, t1, D(z0)), z0), (*g(C, E, t1, D(z1)), z1), (*g(C, E, t0, D(z1)), z1)], 'white', [(j * 6, 0.1), (j * 6 + 6, 0.1), (j * 6 + 6, 0.9), (j * 6, 0.9)], W)
        for P, Q in ((A, C), (B, E)): m.beam((*P, z0), (*Q, z1), 2.6, 'white', W, 2.2)
    for sx in (-1, 1):          # the crossed braces on both flanks
        for i in range(4): z0, z1 = 3 + i * 50, 3 + (i + 1) * 50; P, Q = Vp(z0)[0], Vp(z1)[0]; m.beam((sx * 0.8, ap[1], z0), (sx * Q[0] * 1.03, Q[1], z1), 1.8, 'white', W); m.beam((sx * P[0] * 1.03, P[1], z0), (sx * 0.8, ap[1], z1), 1.8, 'white', W)
    m.box(0, ap[1] - 2, 6.4, 5.4, 0, 262, 'white', W); m.lattice((-2.4, ap[1] - 2, 262), (2.4, ap[1] - 2, 262), (0.4, ap[1] - 2, 306), (-0.4, ap[1] - 2, 306), 7, 0.9, W, 0.5); m.cyl(0, ap[1] - 2, 0.7, 300, 321, 6, 'white', W, 0.2); [m.beam((0, ap[1] - 2, 262), (*Vp(200)[q], 203), 1.4, 'white', W) for q in (0, 1)]
    m.cyl(26, -20, 12, 208, 210.4, 24, 'white', W, None, 'white', (0.55, 0.75, 0.6)); m.beam((0, -30, 200), (24, -21, 208), 3, 'white', W); m.cyl(26, -20, 5, 210.45, 210.5, 20, 'white', W, None, 'white', (1.4, 1.4, 1.4)); m.box(0, ap[1] - 14, 30, 13, 196, 203, 'glass', G, 'white', ttint=W); m.box(0, ap[1] - 14, 31, 14, 194.6, 196, 'white', W); m.beam((0, 60, 2), (0, 220, 2), 11, 'road', WHITE, 1.0); return m


def frame():
    m = Mesh(); G = (1.45, 1.05, 0.42)
    for s in (-1, 1): m.box(0, s * 41, 22, 11, 0, 150, 'metal', G); m.box(0, s * 41, 18, 11.6, 6, 146, 'glass', (1.2, 1.0, 0.6)); [m.box(e * 11, s * 41 + q, 0.7, 0.7, 0, 150, 'metal', G) for e in (-1, 1) for q in (-4.4, -2.2, 0, 2.2, 4.4)]
    m.box(0, 0, 22, 93, 140, 150, 'metal', G, bottom=True); m.box(0, 0, 22.8, 74, 142, 147, 'glass', (1.2, 1.0, 0.6)); m.prism(rect(0, 0, 30, 96), 0, 9, 'metal', G, 'metal', G); [m.lathe([(2.0, -0.4), (2.0, 0.4)], 12, 'metal', G, 11.2, -28 + i * 8, 145) for i in range(8)]; return m


def emirates():
    m = Mesh(); C = (1.15, 1.2, 1.24)
    for x, y, h, a0 in ((-55, 0, 300, 0.2), (55, 20, 256, 0.2 + PI)):
        P = [(x + 32 * math.cos(a0 + k * 2 * PI / 3), y + 32 * math.sin(a0 + k * 2 * PI / 3)) for k in range(3)]; m.walls(P, 0, h, 'office', C); q = lambda k, z: (*P[k], z); m.face([q(0, h), q(1, h), q(2, h + 48)], 'metal', None, C); m.face([q(1, h), q(2, h), q(2, h + 48)], 'glass', [(0, 0), (55, 0), (55, 1)], C); m.face([q(2, h), q(0, h), q(2, h + 48)], 'glass', [(0, 0), (55, 0), (0, 1)], C)
        for k in range(3): m.cyl(*[P[k][i] * 0.97 + (x, y)[i] * 0.03 for i in (0, 1)], 4.6, 0, h + (48 if k == 2 else 6), 10, 'metal', C)
        m.cyl(*P[2], 0.9, h + 48, h + 74, 6, 'metal', C, 0.2)
    m.prism(rect(0, 10, 150, 90), 0, 14, 'glass', (0.9, 1, 1.05), 'roof'); return m


def museum():
    """the Museum of the Future: a steel ring standing on a green hill"""
    m = Mesh(); C = (1.3, 1.33, 1.36); m.lathe([(62, 0), (50, 8), (34, 15), (26, 17), (0, 17.4)], 28, 'white', (0.12, 0.17, 0.07)); n, k = 40, 14
    def P(i, j): t, p = 2 * PI * i / n, 2 * PI * j / k; r = 11 + 4 * math.cos(t); return (15 * math.cos(p) * (1.1 if math.cos(p) > 0 else 1), math.sin(t) * (33 + r * 0.72 * math.sin(p)) * 0.86 + 4 * math.cos(t), 49 - math.cos(t) * (29 + r * 0.8 * math.sin(p)) * 1.0)
    for i in range(n):
        for j in range(k): m.face([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], 'glass' if (i * 3 + j * 5) % 7 == 0 else 'metal', [(i * 4, j / k), (i * 4 + 4, j / k), (i * 4 + 4, (j + 1) / k), (i * 4, (j + 1) / k)], C)
    return m


def cayan():
    m = Mesh(); C = (1.2, 1.18, 1.12); n = 73
    for i in range(n): a, b = i / n * PI / 2, (i + 1) / n * PI / 2; m.loft(rect(0, 0, 34, 36, a), i * 4.2, rect(0, 0, 34, 36, b), i * 4.2 + 4.2, 'office', C, 1)
    m.cap(rect(0, 0, 34, 36, PI / 2), 306, 'roof'); return m


MODELS = dict(burj=burj, alarab=alarab, frame=frame, emirates=emirates, museum=museum, cayan=cayan)
