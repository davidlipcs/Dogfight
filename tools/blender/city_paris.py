"""Paris: Eiffel Tower, Arc de Triomphe, Notre-Dame, Montparnasse, and the Sacre-Coeur, the Louvre, the Invalides."""
from city_lib import *

LIME = (1.12, 1.05, 0.9)
EI = (0.36, 0.27, 0.19)


def eiffel():
    m = Mesh(); PR = [(0, 62.4), (20, 50.5), (40, 40.6), (57.6, 33.6), (80, 26.6), (100, 21.4), (115.7, 18.4), (150, 13.0), (190, 9.2), (230, 6.8), (276, 5.0)]
    def R(z):
        for (a, r), (b, q) in zip(PR, PR[1:]):
            if z <= b: return r + (q - r) * (z - a) / (b - a)
        return PR[-1][1]
    W = lambda z: 25.0 - 10.0 * z / 57.6 if z < 57.6 else 15.0 - 5.8 * (z - 57.6) / 58.1          # the width of one leg
    Z = [0, 10, 20, 30, 40, 49, 57.6, 66, 75, 84, 93, 104, 115.7]
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.box(sx * 50, sy * 50, 27, 27, -3, 3.6, 'ashlar', LIME); m.box(sx * 50, sy * 50, 24, 24, 3.6, 5, 'ashlar', LIME)
            for z0, z1 in zip(Z, Z[1:]):
                o0, o1 = R(z0), R(z1); i0, i1 = max(0.3, o0 - W(z0)), max(0.3, o1 - W(z1)); A = [(sx * o0, sy * o0, z0), (sx * i0, sy * o0, z0), (sx * i0, sy * i0, z0), (sx * o0, sy * i0, z0)]; B = [(sx * o1, sy * o1, z1), (sx * i1, sy * o1, z1), (sx * i1, sy * i1, z1), (sx * o1, sy * i1, z1)]
                for k in range(4):
                    n = (k + 1) % 4; m.beam(A[k], B[k], 2.0, 'metal', EI); m.beam(A[k], B[n], 0.75, 'metal', EI); m.beam(A[n], B[k], 0.75, 'metal', EI); m.beam(B[k], B[n], 1.0, 'metal', EI, 1.4)
                    M = lambda p, q, t: tuple(p[i] + (q[i] - p[i]) * t for i in range(3)); a, b, c, d = A[k], A[n], B[n], B[k]          # the fine second lattice
                    m.beam(M(a, d, 0.5), M(d, c, 0.5), 0.4, 'metal', EI); m.beam(M(d, c, 0.5), M(b, c, 0.5), 0.4, 'metal', EI); m.beam(M(b, c, 0.5), M(a, b, 0.5), 0.4, 'metal', EI); m.beam(M(a, b, 0.5), M(a, d, 0.5), 0.4, 'metal', EI)
    # the arches between the legs, with their fan of struts
    for s in range(4):
        c, k = math.cos(s * PI / 2), math.sin(s * PI / 2); P = lambda u, v, z: (u * c - v * k, u * k + v * c, z); n = 18; y = lambda z: R(z) - 0.6
        for i in range(n):
            a, b = PI * i / n, PI * (i + 1) / n; g = lambda t, r: (-r * 37 * math.cos(t), 14.5 + r * 37 * math.sin(t) * 0.98)
            (u0, z0), (u1, z1), (U0, Z0), (U1, Z1) = g(a, 1), g(b, 1), g(a, 1.09), g(b, 1.09); m.beam(P(u0, y(z0), z0), P(u1, y(z1), z1), 0.9, 'metal', EI, 1.5); m.beam(P(U0, y(Z0), Z0), P(U1, y(Z1), Z1), 0.7, 'metal', EI, 1.1); m.beam(P(u0, y(z0), z0), P(U1, y(Z1), Z1), 0.35, 'metal', EI); m.beam(P(u1, y(z1), z1), P(U0, y(Z0), Z0), 0.35, 'metal', EI)
            if 2 < i < n - 1: m.beam(P(U0, y(Z0), Z0), P(U0, y(52), 53), 0.4, 'metal', EI)
    # the platforms: trellised galleries
    for z, r, h in ((55.4, 36.4, 5.4), (113.6, 20.4, 4.2)):
        P = rect(0, 0, 2 * r, 2 * r); m.walls(P, z, z + h * 0.55, 'cornice', EI, 1); m.walls(P, z + h * 0.55, z + h, 'office', (0.62, 0.5, 0.4), 1); m.parapet(P, z + h, 1.2, 0.3, EI, 'metal'); m.cap(P, z + h, 'metal', (0.5, 0.42, 0.34)); m.cap(P, z, 'metal', EI, True)
        q = rect(0, 0, 2 * r - 12, 2 * r - 12); m.walls(q, z + h, z + h + 4.5, 'glass', (0.8, 0.7, 0.6), 1); m.cap(q, z + h + 4.5, 'metal', (0.55, 0.45, 0.36))
    for z in (121, 128, 135.5, 143.5, 152, 161, 170.5, 180.5, 191, 202, 213.5, 225.5, 238, 251, 264, 276):
        pass
    Z = [115.7, 124, 132.5, 141.5, 151, 161, 171.5, 182.5, 194, 206, 218.5, 231.5, 245, 260, 276]
    for z0, z1 in zip(Z, Z[1:]):
        a, b = R(z0), R(z1); A = [(a, a), (-a, a), (-a, -a), (a, -a)]; B = [(b, b), (-b, b), (-b, -b), (b, -b)]
        for k in range(4):
            n = (k + 1) % 4; m.beam((*A[k], z0), (*B[k], z1), 1.7 - (z0 - 115) * 0.004, 'metal', EI); m.beam((*A[k], z0), (*B[n], z1), 0.7, 'metal', EI); m.beam((*A[n], z0), (*B[k], z1), 0.7, 'metal', EI); m.beam((*B[k], z1), (*B[n], z1), 0.7, 'metal', EI); w = 0.42; q = lambda P, Q, t: (P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t); m.beam((*q(A[k], A[n], 0.5 - w / 2), z0), (*q(B[k], B[n], 0.5 - w / 2), z1), 0.6, 'metal', EI); m.beam((*q(A[k], A[n], 0.5 + w / 2), z0), (*q(B[k], B[n], 0.5 + w / 2), z1), 0.6, 'metal', EI)
    P = rect(0, 0, 16, 16); m.walls(P, 275, 277, 'metal', EI, 1); m.cap(P, 275, 'metal', EI, True); m.walls(P, 277, 281, 'glass', (0.8, 0.7, 0.6), 1); m.cap(P, 281, 'metal', EI); m.parapet(P, 281, 2.2, 0.2, EI, 'metal'); m.lathe([(5.4, 281), (5.0, 285), (3.2, 289), (2.4, 291), (2.2, 295), (1.4, 298), (1.2, 300)], 10, 'metal', EI); m.cyl(0, 0, 1.0, 300, 330, 6, 'metal', (0.8, 0.8, 0.8), 0.25)
    for z in (303, 308, 313): m.box(0, 0, 2.6, 2.6, z, z + 2.4, 'metal', (0.8, 0.8, 0.8))
    return m


def arc():
    m = Mesh(); T = LIME; H = 30.0; hw = 7.31; zs = 21.8          # the great vault: 14.6 wide, 29.2 high
    for x in (-1, 1): m.prism(rect(x * 14.9, 0, 15.2, 22.2), 0, H, 'ashlar', T, None); m.box(x * 14.9, 0, 16.2, 23.2, 0, 2.2, 'ashlar', T); m.cornice(rect(x * 14.9, 0, 15.2, 22.2), 20.8, 0.9, 0.6, T)
    n = 14
    for i in range(n):
        a, b = PI * i / n, PI * (i + 1) / n; A, B = (hw * math.cos(a), zs + hw * math.sin(a)), (hw * math.cos(b), zs + hw * math.sin(b))
        for e in (-1, 1): Y = e * 11.1; Q = [(A[0], Y, A[1]), (A[0], Y, H), (B[0], Y, H), (B[0], Y, B[1])]; m.face(Q if e > 0 else Q[::-1], 'ashlar', [(q[0], (q[2] - 20) / 11) for q in (Q if e > 0 else Q[::-1])], T); Z = [(A[0], Y + e * 0.3, A[1]), (A[0] * 1.13, Y + e * 0.3, zs + (A[1] - zs) * 1.13), (B[0] * 1.13, Y + e * 0.3, zs + (B[1] - zs) * 1.13), (B[0], Y + e * 0.3, B[1])]; m.face(Z if e > 0 else Z[::-1], 'ashlar', None, mul(T, (1.05, 1.05, 1.05)))
        m.face([(B[0], -11.1, B[1]), (A[0], -11.1, A[1]), (A[0], 11.1, A[1]), (B[0], 11.1, B[1])], 'ashlar', [(0, 0.1), (0, 0.5), (22, 0.5), (22, 0.1)], (0.8, 0.75, 0.66))
    # the small arches through the sides (deep shade), the four sculpture groups, reliefs, shields
    for x in (-1, 1): m.decal((x * 22.5, 0, 9.3), (0, x, 0), (x, 0, 0), 'niche', 13, 18.6, T, 0.05)
    r = random.Random(2)
    for x in (-1, 1):
        for e in (-1, 1):
            X, Y = x * 14.9, e * 12.0; m.box(X, Y, 9, 2.6, 2.2, 6.4, 'ashlar', T); B = [((X + dx, Y + e * 0.2, 6.4), (X + dx * 0.7, Y + e * 0.3, 10.6), 1.0) for dx in (-3, -1, 1, 3)] + [(X + dx, Y + e * 0.4, 12.2 + (abs(dx) < 1.5) * 1.0, 0.75) for dx in (-2.3, -0.8, 0.8, 2.3)] + [((X, Y, 13.4), (X, Y + e * 0.2, 16.6), 0.9), (X, Y + e * 0.3, 18, 0.62), ((X + 0.6, Y, 15.6), (X + 3.4, Y, 18.2), 0.42), ((X - 0.8, Y, 15.4), (X - 2.6, Y, 14), 0.42)]; m.blob(B, 0.5, T, faces=330)
            m.box(X, e * 11.3, 11, 0.5, 23, 28.4, 'cornice', T)
    P = rect(0, 0, 45, 22.4); m.walls(P, H, 32.8, 'cornice', mul(T, (0.95, 0.95, 0.95)), 1); m.cornice(P, 32.6, 2.2, 1.7, T); Q = rect(0, 0, 44, 21.6); m.walls(Q, 34.6, 43.5, 'ashlar', T)
    for i in range(12): [m.box(-20.2 + i * 3.67, e * 10.9, 2.2, 0.5, 36.2, 41.6, 'ashlar', mul(T, (0.92, 0.92, 0.92))) for e in (-1, 1)]
    m.cornice(Q, 43.2, 1.4, 1.0, T); m.walls(Q, 44.4, 49.5, 'ashlar', T); m.cornice(Q, 48.6, 0.9, 0.6, T); m.cap(Q, 49.4, 'ashlar', (0.9, 0.86, 0.76)); return m


def notredame():
    m = Mesh(); T = (1.1, 1.03, 0.9); LEAD = (1.0, 1.05, 1.1)
    # the west front: two towers of 69 m, three portals, the gallery of kings, the rose
    for x in (-14.2, 14.2):
        S = rect(x, -52, 14.6, 15); m.walls(S, 0, 19, 'ashlar', T); m.walls(S, 19, 34, 'tower', T, 2); m.walls(S, 34, 45, 'tower', T, 2); m.cornice(S, 44.6, 1.0, 0.8, T); S2 = rect(x, -52, 13.2, 13.4); m.walls(S2, 45.4, 63.5, 'ashlar', T)
        for a in range(4):
            c, s = math.cos(a * PI / 2), math.sin(a * PI / 2)
            for q in (-3, 3): m.decal((x + c * 6.65 - s * q, -52 + s * 6.75 + c * q, 54.4), (-s, c, 0), (c, s, 0), 'niche', 6.2, 17, T, 0.06)
        for px, py in S2: m.box(px, py, 2.4, 2.4, 45, 65.6, 'ashlar', T); m.pinnacle(px, py, 65.6, 5, 1.5, T)
        m.cornice(S2, 63.3, 1.2, 0.9, T); m.parapet(S2, 64.4, 1.8, 0.4, T, 'cornice'); m.cap(S2, 64.2, 'metal', LEAD)
        for q in (-6.6, 6.6): m.box(x + q, -60, 2.0, 2.2, 0, 44.6, 'ashlar', T)
        m.decal((x, -59.55, 7.6), (1, 0, 0), (0, -1, 0), 'portal', 11, 14, T, 0.1); m.decal((x, -59.55, 27), (1, 0, 0), (0, -1, 0), 'niche', 9, 13, T, 0.1)
    S = rect(0, -51.8, 14, 15); m.walls(S, 0, 45, 'ashlar', T); m.decal((0, -59.35, 8.6), (1, 0, 0), (0, -1, 0), 'portal', 12.6, 16.4, T, 0.12); m.decal((0, -59.35, 27.6), (1, 0, 0), (0, -1, 0), 'rose', 14.6, 14.6, T, 0.12); m.wall((-21.4, -59.9), (21.4, -59.9), 16.6, 20, 'tower', T, 0, 1); m.beam((-21.6, -60, 20.4), (21.6, -60, 20.4), 0.9, 'ashlar', T); m.beam((-21.6, -60, 16.4), (21.6, -60, 16.4), 0.8, 'ashlar', T); m.wall((-21.4, -59.9), (21.4, -59.9), 36, 44.4, 'tower', T, 0, 1); m.beam((-21.6, -60, 44.8), (21.6, -60, 44.8), 1.0, 'ashlar', T)
    # nave, aisles, transept, choir with its ring of flying buttresses
    for x in (-1, 1): a, b = ((x * 20.5, -44), (x * 20.5, 40)); a, b = (a, b) if x > 0 else (b, a); m.wall(a, b, 0, 12, 'gothic', T, 0, 1); a, b = ((x * 7.2, -44), (x * 7.2, 44)); a, b = (a, b) if x > 0 else (b, a); m.wall(a, b, 12, 34, 'gothic', T, 0, 2); m.beam((x * 7.3, -44, 33.7), (x * 7.3, 44, 33.7), 0.9, 'ashlar', T)
    m.cap(rect(0, -2, 41, 84), 12.2, 'metal', LEAD); m.gable(0, -2, 14.4, 92, 34, 10.4, 'ashlar', T, 'metal', LEAD, over=0.5)
    n = 11
    for i in range(n + 1):
        y = -40 + i * 7.6
        if abs(y - 9) < 7: continue
        for x in (-1, 1): m.box(x * 22, y, 3.6, 1.4, 0, 20, 'ashlar', T); m.pinnacle(x * 22.4, y, 20, 7, 1.6, T); m.beam((x * 20.6, y, 19), (x * 7.4, y, 29.5), 0.8, 'ashlar', T, 1.1); m.beam((x * 20.6, y, 15.4), (x * 7.4, y, 23), 0.7, 'ashlar', T, 0.9)
    for x in (-1, 1): a, b = ((x * 24, 2), (x * 24, 16)); a, b = (a, b) if x > 0 else (b, a); m.wall(a, b, 0, 34, 'ashlar', T); m.decal((x * 24.05, 9, 20.5), (0, x, 0), (x, 0, 0), 'rose', 14.2, 14.2, T, 0.1); m.decal((x * 24.05, 9, 5.6), (0, x, 0), (x, 0, 0), 'portal', 9, 11, T, 0.1); [m.pinnacle(x * 23.8, y, 33.6, 9, 2.0, T) for y in (1.6, 16.4)]
    for y, o in ((2, -1), (16, 1)): a, b = ((-24, y), (24, y)); a, b = (a, b) if o < 0 else (b, a); m.wall(a, b, 0, 34, 'gothic', T, 0, 4)
    m.gable(0, 9, 48, 14, 34, 10.4, 'ashlar', T, 'metal', LEAD, along='x', over=0.4)
    A = [(20.5, 40), (18.4, 52), (11, 61), (0, 64.5), (-11, 61), (-18.4, 52), (-20.5, 40)]
    for a, b in zip(A, A[1:]): m.wall(a, b, 0, 12, 'gothic', T, 0, 1)
    m.face([(*A[0], 12.2), (*A[1], 12.2), (*A[2], 12.2), (*A[3], 12.2)], 'metal', None, LEAD); m.face([(*A[3], 12.2), (*A[4], 12.2), (*A[5], 12.2), (*A[6], 12.2)], 'metal', None, LEAD); m.face([(*A[0], 12.2), (*A[3], 12.2), (*A[6], 12.2)], 'metal', None, LEAD)
    C = [(7.2, 43), (6.0, 49), (3, 53), (-3, 53), (-6.0, 49), (-7.2, 43)]
    for a, b in zip(C, C[1:]): m.wall(a, b, 12, 34, 'gothic', T, 0, 2); m.slope((*a, 34), (*b, 34), (0, 43.6, 44.4), (0, 43.6, 44.4), 'metal', LEAD)
    for i in range(9): a = PI * (i + 0.5) / 9; c, s = math.cos(a), math.sin(a); m.box(c * 21.5, 42 + s * 22, 3.2, 1.3, 0, 19, 'ashlar', T, a=a); m.pinnacle(c * 21.6, 42 + s * 22.2, 19, 6.4, 1.5, T, a); m.beam((c * 20, 42 + s * 20.5, 18.4), (c * 7.4, 43 + s * 9.6, 29), 0.7, 'ashlar', T, 1.0)
    # the spire of 96 m
    m.lathe([(3.4, 40), (3.4, 50)], 8, 'tower', LEAD, 0, 9, smooth=False); [m.pinnacle(3.6 * math.cos(PI / 8 + i * PI / 4), 9 + 3.6 * math.sin(PI / 8 + i * PI / 4), 50, 6, 1.0, (0.55, 0.6, 0.66)) for i in range(8)]; m.lathe([(3.0, 50), (1.5, 70), (0, 93)], 8, 'metal', (0.55, 0.6, 0.66), 0, 9, smooth=False)
    for i in range(8):
        a = PI / 8 + i * PI / 4
        for k in range(14): t = k / 15; r = 3.0 * (1 - t); m.box(r * math.cos(a) * 0.98, 9 + r * math.sin(a) * 0.98, 0.35, 0.35, 51 + 41 * t, 51.7 + 41 * t, 'metal', (0.55, 0.6, 0.66), a=a)
    m.beam((-1.2, 9, 94.6), (1.2, 9, 94.6), 0.2, 'metal', (1, 0.8, 0.42)); m.beam((0, 9, 92), (0, 9, 97), 0.2, 'metal', (1, 0.8, 0.42)); return m


def montparnasse():
    m = Mesh(); C = (0.34, 0.27, 0.22); P = [(-16, -25), (-8, -31), (8, -31), (16, -25), (16, 25), (8, 31), (-8, 31), (-16, 25)]; m.walls(P, 0, 8, 'shop', (0.5, 0.45, 0.4), 2)
    z = 8
    while z < 205: h = min(18.75, 205 - z); m.walls(P, z, z + h, 'glass', C, 5); z += h
    m.walls(P, 205, 210, 'metal', (0.3, 0.26, 0.22)); m.cap(P, 209, 'roof', (0.6, 0.6, 0.6)); m.box(0, 0, 14, 26, 209, 213, 'metal', (0.5, 0.5, 0.5), 'roof'); m.prism(rect(30, 0, 40, 120), 0, 16, 'office', (0.9, 0.9, 0.9)); return m


def sacrecoeur():
    m = Mesh(); T = (1.25, 1.22, 1.15)
    P = rect(0, 0, 34, 66); m.walls(P, 0, 9, 'ashlar', T); m.walls(P, 9, 20, 'arcade', T, 2); m.cornice(P, 19.8, 1.2, 0.9, T); m.cap(P, 20.6, 'ashlar', T); Q = rect(0, 2, 50, 26); m.walls(Q, 0, 9, 'ashlar', T); m.walls(Q, 9, 22, 'arcade', T, 2); m.cornice(Q, 21.8, 1.2, 0.9, T); m.cap(Q, 22.6, 'ashlar', T)
    def dome(x, y, r, z, h, s):
        m.cyl(x, y, r, z, z + h, 16, 'arcade', T); m.cornice(ngon(16, r, x, y, PI / 16), z + h - 0.2, 0.9, 0.7, T); q = z + h + 0.7; p = [(r * 1.02, q), (r * 1.0, q + s * 0.2), (r * 0.86, q + s * 0.45), (r * 0.6, q + s * 0.7), (r * 0.3, q + s * 0.9), (r * 0.2, q + s * 0.96)]; m.lathe(p, 20, 'tile', (2.0, 2.0, 2.0) if False else (1.9, 1.95, 2.0), x, y) if False else m.lathe(p, 20, 'ashlar', T, x, y); m.cyl(x, y, r * 0.2, q + s * 0.94, q + s * 1.2, 8, 'arcade', T); m.lathe([(r * 0.24, q + s * 1.2), (r * 0.1, q + s * 1.32), (0, q + s * 1.5)], 8, 'ashlar', T, x, y)
    m.box(0, 6, 22, 22, 20, 32, 'ashlar', T); dome(0, 6, 9.4, 32, 15, 24)
    for x in (-13.5, 13.5):
        for y in (-8, 20): m.box(x, y, 9.4, 9.4, 20, 27, 'ashlar', T); dome(x, y, 4.0, 27, 8, 10)
    m.box(0, 38, 11, 11, 0, 58, 'ashlar', T); S = rect(0, 38, 10, 10); m.walls(S, 58, 72, 'arcade', T, 1); m.cornice(S, 71.8, 1.0, 0.8, T); dome(0, 38, 3.9, 72.6, 4, 7)
    F = rect(0, -36, 24, 8); m.walls(F, 0, 9, 'arcade', T, 1); m.walls(F, 9, 15, 'arcade', T, 1); m.cornice(F, 14.8, 0.9, 0.7, T); m.cap(F, 15.4, 'ashlar', T); m.gable(0, -33, 14, 6, 20.6, 9, 'ashlar', T, 'ashlar', T, along='y'); m.decal((0, -36.1, 24), (1, 0, 0), (0, -1, 0), 'niche', 5, 7, T, 0.1)
    for x in (-8, 8): m.box(x, -38, 3, 4.4, 15.4, 17, 'ashlar', T); m.blob([((x, -39.4, 18.8), (x, -36.6, 18.8), 0.6), ((x, -39.6, 19), (x, -40.4, 20.6), 0.35), (x, -40.7, 20.4, 0.32), ((x, -38, 19), (x, -38, 21.4), 0.42), (x, -38, 22, 0.32), *[((x + a, y, 18.6), (x + a, y, 17), 0.2) for a in (-0.4, 0.4) for y in (-39.2, -36.8)]], 0.25, (0.5, 0.6, 0.5), strip='metal', faces=240)
    for i in range(12): m.box(0, -42 - i * 1.3, 26 + i * 1.6, 1.35, -6, -i * 0.45, 'ashlar', T)
    return m


def louvre():
    m = Mesh(); T = LIME; RF = (1.0, 1.0, 1.05); F = [('arcade', 6), ('palace', 6), ('palace', 5)]

    def wing(x, y, w, l, extra=0, k=0.86):
        P = rect(x, y, w, l); z = 0
        for st, h in F: m.walls(P, z, z + h, st, T, 1); z += h
        m.cornice(P, z - 0.1, 1.3, 1.0, T); al = 'y' if l > w else 'x'; m.hip(x, y, w - 1, l - 1, z + 1, 8 + extra, 'slate', RF, k, over=0, along=al, kw=0.35)
    def pavilion(x, y, w):
        P = rect(x, y, w, w); z = 0
        for st, h in F + [('palace', 6)]: m.walls(P, z, z + h, st, T, 1); z += h
        m.cornice(P, z - 0.1, 1.5, 1.2, T); m.hip(x, y, w - 1, w - 1, z + 1.2, 15, 'slate', RF, 0.35, over=0, kw=0.35); [m.box(x + s * w * 0.3, y, 1.4, 3, z + 10, z + 20, 'ashlar', T) for s in (-1, 1)]
    # the great court open to the west, the square court behind it; the glass pyramid
    for s in (-1, 1):
        wing(s * 74, -10, 22, 210); wing(s * 44, 60, 40, 20); [pavilion(s * 74, y, 27) for y in (-116, -48, 24, 92)]; wing(s * 74, 168, 20, 126)
    wing(0, 100, 126, 20); wing(0, 228, 126, 20); pavilion(0, 100, 28); pavilion(0, 228, 26); [pavilion(s * 74, 228, 25) for s in (-1, 1)]
    b = 17.7; h = 21.6; G = (0.9, 1.0, 1.05)
    for i in range(4):
        a = rect(0, -10, 2 * b, 2 * b); p, q = a[i], a[(i + 1) % 4]; m.slope((*p, 0.3), (*q, 0.3), (0, -10, h), (0, -10, h), 'glass', G); m.beam((*p, 0.3), (0, -10, h), 0.5, 'metal', (0.9, 0.9, 0.9))
        for t in (0.25, 0.5, 0.75): m.beam((p[0] * (1 - t), -10 + (p[1] + 10) * (1 - t), h * t), (q[0] * (1 - t), -10 + (q[1] + 10) * (1 - t), h * t), 0.18, 'metal', (0.9, 0.9, 0.9))
    for x, y in ((-30, -10), (30, -10), (0, -40)): m.lathe([(5.6, 0), (0, 5)], 4, 'glass', G, x, y, 0, PI / 4, False)
    m.cap(rect(0, -10, 126, 150), 0.15, 'ashlar', (0.9, 0.87, 0.8)); m.cap(rect(0, 164, 126, 108), 0.15, 'ashlar', (0.85, 0.83, 0.76)); return m


def invalides():
    m = Mesh(); T = LIME; RF = (1.0, 1.0, 1.05); F = [('arcade', 6), ('palace', 6), ('flat', 4)]

    def wing(x, y, w, l):
        P = rect(x, y, w, l); z = 0
        for st, h in F: m.walls(P, z, z + h, st, T, 1); z += h
        m.cornice(P, z - 0.1, 1.2, 0.9, T); m.hip(x, y, w - 1, l - 1, z + 1, 7, 'slate', RF, 0.9, over=0, along='y' if l > w else 'x')
    wing(0, -112, 196, 18); [wing(s * x, -50, 16, 110) for s in (-1, 1) for x in (28, 90)]; wing(0, 0, 196, 16); wing(0, 22, 26, 50)
    y = 66; P = rect(0, y, 56, 56); m.walls(P, 0, 12, 'ashlar', T); m.walls(P, 12, 24, 'palace', T, 2); m.cornice(P, 23.8, 1.6, 1.3, T); m.cap(P, 25, 'metal', RF); R = 14.6; m.cyl(0, y, R + 1.4, 25, 32, 24, 'ashlar', T); m.cyl(0, y, R, 32, 46, 24, 'arcade', T); m.cornice(ngon(24, R, 0, y, PI / 24), 45.8, 1.5, 1.4, T)
    for i in range(24): a = i * PI / 12; m.cyl((R + 1.2) * math.cos(a), y + (R + 1.2) * math.sin(a), 0.7, 32, 45.6, 8, 'ashlar', T, 0.6)
    m.cyl(0, y, R - 1.2, 47, 55, 24, 'palace', T); m.cornice(ngon(24, R - 1.2, 0, y, PI / 24), 54.8, 1.2, 1.0, T); pr = [(13.4, 56), (13.2, 60), (12.2, 65), (10.2, 70), (7.2, 74.4), (4.2, 77)]; m.lathe(pr, 24, 'metal', (0.42, 0.42, 0.44), 0, y); GOLD = (1.45, 1.02, 0.4)
    for i in range(12):
        a = i * PI / 6; c, s = math.cos(a), math.sin(a)
        for (r0, z0), (r1, z1) in zip(pr, pr[1:]): m.beam((c * r0, y + s * r0, z0), (c * r1, y + s * r1, z1), 1.5, 'metal', GOLD, 0.5, up=(c, s, 0.2))
        a += PI / 12; c, s = math.cos(a), math.sin(a)
        for (r0, z0), (r1, z1) in zip(pr[1:4], pr[2:5]): m.beam((c * r0, y + s * r0, z0), (c * r1, y + s * r1, z1), 2.2, 'metal', GOLD, 0.35, up=(c, s, 0.2))
    m.cyl(0, y, 3.8, 76.6, 86, 8, 'arcade', GOLD, smooth=False); m.lathe([(4.2, 86), (2.4, 89), (1.4, 93), (0, 105)], 8, 'metal', GOLD, 0, y, smooth=False); m.gable(0, 95, 22, 8, 25, 6, 'ashlar', T, 'metal', RF, along='y')
    for i in range(6): m.cyl(-9 + i * 3.6, 97.6, 0.8, 0, 24, 8, 'ashlar', T)
    return m


MODELS = dict(eiffel=eiffel, arc=arc, notredame=notredame, montparnasse=montparnasse, sacrecoeur=sacrecoeur, louvre=louvre, invalides=invalides)
GROUND = dict(sacrecoeur=-5)
VIEWS = dict(eiffel=[(1, -1.6, 0.35)], notredame=[(1, -1.3, 0.35), (1, 0.6, 0.4)])
