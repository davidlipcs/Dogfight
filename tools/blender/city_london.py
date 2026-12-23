"""London: the Palace of Westminster with Big Ben, Tower Bridge, the Eye, the Shard, Saint Paul's, the Tower, the Gherkin."""
from city_lib import *
from city_budapest import gothic_front, turret, dormers

SAND = (1.1, 0.98, 0.76)
LEAD = (0.95, 1.0, 1.05)
ROOF = (0.95, 1.0, 1.1)
GOLD = (1.4, 1.05, 0.48)


def westminster():
    m = Mesh(); T = SAND; F = [('tower', 5), ('gothic', 9), ('tower', 5.5)]
    m.prism(rect(4, 0, 74, 272), -8, 0, 'ashlar', (0.85, 0.78, 0.64), 'ashlar', (0.8, 0.78, 0.7))
    # the river front and the parallel ranges, courts between them
    for x, w in ((24, 20), (-6, 16), (-30, 13)):
        L = 262 if x == 24 else 214; P = rect(x, 0 if x == 24 else -8, w, L)
        for i in range(4): gothic_front(m, P[i], P[(i + 1) % 4], 0, F if x == 24 else F[:2] + [('tower', 4)], T, 5.4, 7.6)
        m.hip(x, 0 if x == 24 else -8, w - 1.5, L - 1.5, 19.5 if x == 24 else 18, 9, 'slate', ROOF, 0.96, over=0.2)
    for y in (-108, -62, -20, 24, 66, 102): m.box(-4, y, 48, 11, 0, 17, 'gothic', T, 'slate', ttint=ROOF); m.gable(-4, y, 48, 11, 17, 7, 'ashlar', T, 'slate', ROOF, along='x', over=0.2)
    for y in (-131, -118, -40, -27, 27, 40, 118, 131): turret(m, 34.4, y, 5.0, 0, 27, 9, ROOF, T, 8)
    # Big Ben: 96 m, the clock with its gold, the iron spire
    x, y = 14, 146; S = rect(x, y, 12, 12); m.walls(S, 0, 6, 'ashlar', T); m.walls(S, 6, 48, 'tower', T, 7)
    for px, py in S: m.box(px, py, 2.0, 2.0, 0, 54, 'tower', T); m.pinnacle(px, py, 62.4, 5.6, 1.2, T)
    m.cornice(S, 47.6, 1.2, 0.8, T); C = rect(x, y, 13.4, 13.4); m.walls(C, 48.8, 60.4, 'ashlar', mul(T, (1.1, 1.05, 0.95))); m.cornice(C, 60.2, 1.4, 1.0, GOLD)
    for a in range(4): c, s = math.cos(a * PI / 2), math.sin(a * PI / 2); m.decal((x + c * 6.7, y + s * 6.7, 54.6), (-s, c, 0), (c, s, 0), 'clock', 9.6, 9.6, WHITE, 0.15); [m.beam((x + c * 6.9 - s * q, y + s * 6.9 + c * q, 49.4), (x + c * 6.9 - s * q, y + s * 6.9 + c * q, 60), 0.7, 'metal', GOLD) for q in (-5.6, 5.6)]
    B = rect(x, y, 11.6, 11.6); m.walls(B, 61.6, 66.6, 'arcade', T, 1); m.cornice(B, 66.4, 0.9, 0.7, GOLD); q = (0.36, 0.4, 0.42); m.lathe([(8.6, 67.2), (6.0, 73), (5.0, 76)], 4, 'slate', q, x, y, 0, PI / 4, False); L = rect(x, y, 6.8, 6.8); m.walls(L, 76, 80, 'arcade', (0.9, 0.75, 0.45), 1); m.cornice(L, 79.8, 0.7, 0.5, GOLD); m.lathe([(5.2, 80.5), (2.0, 87), (0, 95)], 4, 'slate', q, x, y, 0, PI / 4, False); m.cyl(x, y, 0.2, 94, 98.5, 4, 'metal', GOLD); [m.pinnacle(px, py, 80.4, 3.4, 0.7, GOLD, crockets=False) for px, py in L]
    for a in range(4):
        c, s = math.cos(a * PI / 2), math.sin(a * PI / 2)
        for zz, rr, w in ((69.2, 5.2, 1.6), (72, 4.4, 1.3)): [m.face([(x + c * rr - s * (u + w / 2), y + s * rr + c * (u + w / 2), zz), (x + c * rr - s * (u - w / 2), y + s * rr + c * (u - w / 2), zz), (x + c * (rr - 0.6) - s * u, y + s * (rr - 0.6) + c * u, zz + w * 1.6)][::-1], 'tower', [(0.2, 0.1), (1.4, 0.1), (0.8, 0.9)], GOLD) for u in (-2, 0, 2)]
    # the Victoria Tower, 98 m, and the central lantern
    x, y = -22, -134; S = rect(x, y, 23, 23); m.walls(S, 0, 20, 'ashlar', T); m.walls(S, 20, 38, 'tower', T, 3); m.walls(S, 38, 74, 'gothic', T, 3); m.cornice(S, 73.6, 1.4, 1.0, T); m.parapet(S, 75, 2.4, 0.5, T, 'cornice'); m.cap(S, 75, 'metal', LEAD); m.decal((x - 11.6, y, 9.5), (0, -1, 0), (-1, 0, 0), 'portal', 13, 17, T, 0.1); m.decal((x, y - 11.6, 9.5), (1, 0, 0), (0, -1, 0), 'portal', 13, 17, T, 0.1)
    for px, py in S: turret(m, px, py, 5.6, 0, 82, 14, ROOF, T, 8)
    m.lathe([(3.0, 75), (0.8, 80), (0.4, 98)], 6, 'metal', (0.4, 0.4, 0.4), x, y); m.face([(x, y, 92), (x + 6, y, 92), (x + 6, y, 96), (x, y, 96)], 'white', None, (0.5, 0.1, 0.12))
    O = ngon(8, 9, -4, 0, PI / 8); m.walls(O, 0, 34, 'gothic', T, 4); m.cornice(O, 33.6, 1.0, 0.8, T); [m.pinnacle(-4 + 9.2 * math.cos(PI / 8 + i * PI / 4), 9.2 * math.sin(PI / 8 + i * PI / 4), 34.4, 9, 1.6, T) for i in range(8)]; O = ngon(8, 6.2, -4, 0, PI / 8); m.walls(O, 34, 46, 'gothic', T, 1); m.lathe([(6.4, 46), (3.0, 60), (0, 82)], 8, 'tower', mul(T, (0.9, 0.9, 0.9)), -4, 0, smooth=False)
    for y in (-88, 48): turret(m, -4, y, 7, 0, 38, 20, ROOF, T, 8)
    # Westminster Hall
    m.box(-44, 86, 24, 74, 0, 12, 'ashlar', T); m.gable(-44, 86, 24, 74, 12, 17, 'ashlar', T, 'slate', ROOF, over=0.6); [m.box(-44 + s * 12.6, 54 + i * 9.2, 2.6, 2.0, 0, 12, 'ashlar', T) for s in (-1, 1) for i in range(8)]; m.decal((-44, 123.1, 13), (-1, 0, 0), (0, 1, 0), 'portal', 12, 16, T, 0.1); return m


def towerbridge():
    m = Mesh(); T = (1.08, 1.02, 0.9); BL = (0.42, 0.68, 0.9); H = 44
    m.beam((0, -134, -0.4), (0, 134, -0.4), 11, 'road', WHITE, 0.8)
    for x in (-7, 7): m.beam((x, -134, -0.2), (x, 134, -0.2), 3, 'ashlar', (0.8, 0.8, 0.8), 0.6); m.lattice((x * 1.24, -134, 0), (x * 1.24, -134, 1.4), (x * 1.24, 134, 1.4), (x * 1.24, 134, 0), 60, 0.16, BL, 0.09)
    m.beam((0, -30, -1.8), (0, 30, -1.8), 15, 'metal', BL, 2.2)
    for s in (-1, 1):
        y = s * 40; p = [(-18, y - 10), (18, y - 10), (26, y), (18, y + 10), (-18, y + 10), (-26, y)]; m.prism(p, -20, -1.2, 'ashlar', (0.85, 0.8, 0.7), 'ashlar', T); m.cornice(p, -2, 0.9, 0.7, T)
        # the tower: a gothic coat over steel; an arch for the road
        for x in (-1, 1): m.box(x * 8.2, y, 5.6, 17, 0, 10, 'ashlar', T)
        n = 10; r = 5.4
        for i in range(n):
            a, b = PI * i / n, PI * (i + 1) / n; A, B = (r * math.cos(a), 6 + r * math.sin(a) * 0.75), (r * math.cos(b), 6 + r * math.sin(b) * 0.75)
            for e in (-1, 1): Y = y + e * 8.5; Q = [(A[0], Y, A[1]), (A[0], Y, 12), (B[0], Y, 12), (B[0], Y, B[1])]; m.face(Q if e > 0 else Q[::-1], 'ashlar', [(q[0], (q[2] - 5) / 8) for q in (Q if e > 0 else Q[::-1])], T)
            m.face([(B[0], y - 8.5, B[1]), (A[0], y - 8.5, A[1]), (A[0], y + 8.5, A[1]), (B[0], y + 8.5, B[1])], 'ashlar', None, (0.7, 0.66, 0.58))
        S = rect(0, y, 21.6, 17); m.walls(S, 10, 12, 'ashlar', T); m.cornice(S, 11.6, 0.9, 0.6, T); m.walls(S, 12, 24, 'gothic', T, 1); m.cornice(S, 23.7, 0.8, 0.5, T); m.walls(S, 24, 33, 'gothic', T, 1); m.cornice(S, 32.7, 0.8, 0.5, T); m.walls(S, 33, 41, 'gothic', T, 1); m.cornice(S, 40.7, 1.1, 0.8, T); m.hip(0, y, 18, 13.4, 41.8, 15, 'slate', ROOF, 0.2, over=0, kw=0.12); m.cyl(0, y, 0.2, 56, 61, 4, 'metal', GOLD)
        for a in range(4):
            c, k = math.cos(a * PI / 2), math.sin(a * PI / 2); d = 10.8 if a % 2 == 0 else 8.5; P = lambda u, z, q=0.0: (c * (d - q) - k * u, y + k * (d - q) + c * u, z); m.face([P(-3.4, 41.6), P(3.4, 41.6), P(3.4, 46), P(-3.4, 46)], 'tower', [(0, 0), (6, 0), (6, 1), (0, 1)], T); m.face([P(-3.4, 46), P(3.4, 46), P(0, 52)], 'ashlar', [(0, 0), (6, 0), (3, 1)], T); m.pinnacle(*P(0, 51.6)[:2], 51.6, 3, 0.7, T, crockets=False); [m.slope(*([P(3.6, 45.7, -0.2), P(3.6, 45.7, 7), P(0, 52.2, 7), P(0, 52.2, -0.2)] if e > 0 else [P(-3.6, 45.7, 7), P(-3.6, 45.7, -0.2), P(0, 52.2, -0.2), P(0, 52.2, 7)]), 'slate', ROOF) for e in (-1, 1)]
        for px, py in S: turret(m, px, py, 5.4, 0, 47, 13, ROOF, T, 8)
        # the abutment towers and the hanging side spans
        y2 = s * 124; S2 = rect(0, y2, 21, 9)
        for x in (-1, 1): m.box(x * 8, y2, 5, 9, -8, 16, 'tower', T); [turret(m, x * 8 + e * 2.3, y2 + f * 4.2, 1.8, 0, 19, 5, ROOF, T, 8) for e in (-1, 1) for f in (-1, 1)]
        m.walls(S2, 11, 16, 'tower', T, 1); m.cornice(S2, 15.8, 0.8, 0.6, T); m.gable(0, y2, 21, 9, 16.6, 5, 'ashlar', T, 'slate', ROOF, along='x', over=0.3); m.prism(rect(0, s * 142, 24, 26), -10, -0.4, 'ashlar', (0.85, 0.8, 0.7), 'road')
        for x in (-8.2, 8.2):
            hi = lambda t: 38 * (1 - t) ** 2.0 + 5.0 + 7 * t * t; lo = lambda t: hi(t) - 5.2 * math.sin(PI * min(1, t * 1.05)) - 0.5
            for i in range(12): a, b = i / 12, (i + 1) / 12; Y = lambda t: s * (49 + 71 * t); m.beam((x, Y(a), hi(a)), (x, Y(b), hi(b)), 0.7, 'metal', BL, 0.9); m.beam((x, Y(a), lo(a)), (x, Y(b), lo(b)), 0.7, 'metal', BL, 0.9); m.beam((x, Y(a), lo(a)), (x, Y(b), hi(b)), 0.35, 'metal', BL); m.beam((x, Y(a), hi(a)), (x, Y(b), lo(b)), 0.35, 'metal', BL); m.beam((x, Y(a), 0), (x, Y(a), lo(a)), 0.18, 'metal', BL)
    for x in (-6, 6):          # the high walkways
        for z in (33.4, 37.6): m.beam((x - 1.7, -31.5, z), (x - 1.7, 31.5, z), 0.6, 'metal', BL, 0.9); m.beam((x + 1.7, -31.5, z), (x + 1.7, 31.5, z), 0.6, 'metal', BL, 0.9)
        for e in (-1.7, 1.7): m.lattice((x + e, -31.5, 33.4), (x + e, -31.5, 37.6), (x + e, 31.5, 37.6), (x + e, 31.5, 33.4), 14, 0.4, BL, 0.24, edges=False)
        m.beam((x, -31.5, 38.2), (x, 31.5, 38.2), 4, 'slate', ROOF, 0.3); m.beam((x, -31.5, 33.1), (x, 31.5, 33.1), 3.6, 'metal', BL, 0.3)
    return m


def londoneye():
    m = Mesh(); C = (1.25, 1.25, 1.25); R, hz, n = 60, 75, 64; p = lambda r, t, x=0.0: (x, math.cos(t) * r, hz + math.sin(t) * r)
    for i in range(n):
        a, b = 2 * PI * i / n, 2 * PI * (i + 1) / n; m.beam(p(R, a, -2.2), p(R, b, -2.2), 0.55, 'metal', C); m.beam(p(R, a, 2.2), p(R, b, 2.2), 0.55, 'metal', C); m.beam(p(R - 4.4, a), p(R - 4.4, b), 0.65, 'metal', C); m.beam(p(R, a, -2.2), p(R, a, 2.2), 0.25, 'metal', C); m.beam(p(R, a, -2.2), p(R - 4.4, b), 0.22, 'metal', C); m.beam(p(R, a, 2.2), p(R - 4.4, b), 0.22, 'metal', C); m.beam(p(R, b, -2.2), p(R - 4.4, b), 0.22, 'metal', C); m.beam(p(1.6, a, 3.6 if i % 2 else -3.6), p(R - 4.4, a), 0.1, 'metal', C)
    for i in range(32):
        a = 2 * PI * i / 32; x, y, z = p(R + 2.8, a); o = Mesh(); o.lathe([(0.0, -4), (1.3, -3.3), (1.95, -1.6), (1.95, 1.6), (1.3, 3.3), (0.0, 4)], 10, 'glass', (1.2, 1.3, 1.35)); q = Mesh()
        for P, uv, t, N in o.q: f = lambda v: (v[0], v[2], v[1]); q.q.append(([f(v) for v in P][::-1], uv[::-1], t, [f(v) for v in N][::-1] if N else None))
        m.add(q, (x, y, z)); m.beam((-2.4, y, z - 2.2), (2.4, y, z - 2.2), 0.4, 'metal', C)
    m.lathe([(1.7, -5), (2.4, -4.2), (2.4, 4.2), (1.7, 5)], 14, 'metal', C, 0, 0, 0) if False else m.beam((-6, 0, hz), (17, 0, hz), 3.4, 'metal', C)
    for y in (-26, 26): m.beam((26, y, -2), (15, 0, hz), 2.9, 'metal', C); m.beam((26, y, -2), (26, y, 3), 6, 'ashlar', (0.9, 0.9, 0.9))
    for y in (-10, 10): m.beam((58, y, 0), (16, 0, hz), 0.35, 'metal', C)
    m.prism(rect(-1, 0, 10, 74), -7, 1.6, 'metal', (0.8, 0.8, 0.8), 'ashlar'); return m


def shard():
    m = Mesh(); G = (1.5, 1.66, 1.76); H = 306; F = [((-34, -30), (4, -38)), ((8, -38), (36, -20)), ((37, -16), (34, 24)), ((32, 28), (2, 37)), ((-3, 37), (-32, 26)), ((-35, 22), (-37, -26))]; tip = [(1.0, 1.4), (1.6, 1.2), (1.5, 1.8), (1.2, 1.4), (1.6, 1.6), (1.3, 1.2)]
    m.prism(ngon(12, 33, 0, 0), 0, 6, 'shop', (0.7, 0.75, 0.8), 'roof')
    for i, (a, b) in enumerate(F):
        h = H - [4, 16, 8, 0, 20, 12][i]; n = 80; c = (0.0, 0.0); f = lambda p, t: (p[0] * (1 - t * 0.955), p[1] * (1 - t * 0.955))
        for k in range(n):
            t0, t1 = k / n * h / H, (k + 1) / n * h / H; p, q, r, s = f(a, t0), f(b, t0), f(b, t1), f(a, t1); L = math.dist(a, b); m.face([(*p, 4 + t0 * H), (*q, 4 + t0 * H), (*r, 4 + t1 * H), (*s, 4 + t1 * H)], 'glass', [(k * 7.5, 0), (k * 7.5 + L * (1 - t0), 0), (k * 7.5 + L * (1 - t1), 1), (k * 7.5, 1)], G)
        m.beam((*a, 4), (*f(a, h / H), 4 + h), 0.5, 'metal', (1.1, 1.15, 1.2)); m.beam((*b, 4), (*f(b, h / H), 4 + h), 0.5, 'metal', (1.1, 1.15, 1.2)); g = lambda p, t: (p[0] * 0.93 * (1 - t * 0.955), p[1] * 0.93 * (1 - t * 0.955)); a2 = F[(i + 1) % 6][0]; tt = 0.93; m.face([(*b, 4), (*a2, 4), (*f(a2, tt), 4 + tt * H), (*f(b, tt), 4 + tt * H)], 'metal', None, (0.4, 0.45, 0.5))
    return m


def stpauls():
    m = Mesh(); T = (1.12, 1.07, 0.97)
    def body(P, z=0): m.walls(P, z, z + 12, 'palace', T, 2); m.cornice(P, z + 11.8, 1.1, 0.9, T); m.walls(P, z + 13, z + 25, 'palace', T, 2); m.cornice(P, z + 24.8, 1.6, 1.3, T); m.parapet(P, z + 26.2, 1.6, 0.5, T)
    body(rect(0, 0, 37, 150)); body(rect(0, 8, 76, 38)); m.cap(rect(0, 0, 36, 149), 25.4, 'metal', LEAD); m.cap(rect(0, 8, 75, 37), 25.4, 'metal', LEAD); m.gable(0, 0, 15, 148, 26, 6, 'ashlar', T, 'metal', LEAD, over=0.2); m.gable(0, 8, 74, 15, 26, 6, 'ashlar', T, 'metal', LEAD, along='x', over=0.2); m.cyl(0, 75, 8.5, 0, 25, 14, 'palace', T); m.lathe([(8.8, 25), (6, 29), (0, 31)], 14, 'metal', LEAD, 0, 75)
    y = 8; m.box(0, y, 40, 40, 25, 31, 'ashlar', T); R = 17.5; m.cyl(0, y, R + 2.4, 31, 34, 32, 'ashlar', T, None, 'ashlar', T); m.cyl(0, y, R, 34, 51, 32, 'arcade', T)
    for i in range(32): a = i * PI / 16; m.cyl((R + 2.0) * math.cos(a), y + (R + 2.0) * math.sin(a), 0.72, 34, 48.4, 8, 'ashlar', T, 0.6)
    D = ngon(32, R + 2.6, 0, y); m.cornice(D, 48.4, 1.6, 0.8, T); m.cap(grow(D, 0.7), 50, 'ashlar', T); m.parapet(D, 50, 1.4, 0.4, T, 'cornice'); m.cyl(0, y, R - 1.6, 50, 57, 32, 'palace', T); m.cornice(ngon(32, R - 1.6, 0, y), 56.8, 1.2, 1.0, T); pr = [(16.2, 58), (15.9, 62), (14.6, 67), (12.2, 72), (8.8, 76.4), (5.0, 79.4)]; m.lathe(pr, 32, 'metal', (0.72, 0.8, 0.86), 0, y)
    for i in range(32):
        a = i * PI / 16; c, s = math.cos(a), math.sin(a)
        for (r0, z0), (r1, z1) in zip(pr, pr[1:]): m.beam((c * r0, y + s * r0, z0), (c * r1, y + s * r1, z1), 0.4, 'metal', (0.6, 0.68, 0.74), 0.4, up=(c, s, 0.2))
    m.cyl(0, y, 5.0, 79, 81, 16, 'ashlar', T); S = ngon(8, 3.4, 0, y, PI / 8); m.walls(S, 81, 93, 'arcade', T, 1); m.cornice(S, 92.8, 0.8, 0.6, T); m.lathe([(3.4, 93.6), (2.2, 97), (1.0, 100), (0.8, 102)], 12, 'metal', LEAD, 0, y); m.ball(0, y, 104, 1.8, GOLD); m.beam((0, y, 105), (0, y, 111), 0.35, 'metal', GOLD); m.beam((-1.6, y, 109), (1.6, y, 109), 0.35, 'metal', GOLD)
    # the west front
    P = rect(0, -78, 27, 8)
    for i in range(6): [m.cyl(-11.4 + i * 4.56 + e, -81, 0.85, 1.8 + z, 13 + z, 10, 'ashlar', T, 0.72) for e in (-0.95, 0.95) for z in (0, 13.2)]
    m.prism(P, 13, 14.6, 'ashlar', T); m.cornice(P, 13.8, 1.0, 0.8, T); m.prism(P, 26.2, 28, 'ashlar', T); m.cornice(P, 27, 1.4, 1.1, T); m.gable(0, -78, 27, 8, 28.4, 7, 'ashlar', T, 'metal', LEAD, over=0.7); [m.box(0, -83 - i * 0.8, 34 + i, 0.82, 0, 2 - i * 0.25, 'ashlar', T) for i in range(8)]; m.wall((-14, -75.2), (14, -75.2), 0, 27, 'ashlar', T); m.decal((0, -75.3, 7), (1, 0, 0), (0, -1, 0), 'portal', 8, 11, T)
    for x in (-19.6, 19.6):
        y = -73; S = rect(x, y, 13, 13); m.walls(S, 0, 25, 'palace', T, 4); m.cornice(S, 24.8, 1.5, 1.2, T); m.walls(rect(x, y, 11.4, 11.4), 26, 36, 'ashlar', T); m.cornice(rect(x, y, 11.4, 11.4), 35.8, 1.0, 0.8, T); O = ngon(8, 5.2, x, y, PI / 8); m.walls(O, 36, 48, 'arcade', T, 1); m.cornice(O, 47.8, 1.1, 0.9, T); [m.cyl(x + 6 * math.cos(i * PI / 4), y + 6 * math.sin(i * PI / 4), 0.6, 37, 47.8, 6, 'ashlar', T) for i in range(8)]; m.cyl(x, y, 3.8, 49, 56, 8, 'arcade', T, smooth=False); m.lathe([(4.0, 56), (3.4, 59), (1.8, 62), (1.0, 64), (0, 67)], 12, 'metal', LEAD, x, y)
        m.decal((x, -79.6, 31), (1, 0, 0), (0, -1, 0), 'clock' if x > 0 else 'niche', 5.4, 5.4, WHITE)
    return m


def tower():
    """the Tower of London"""
    m = Mesh(); T = (1.05, 1.0, 0.88); D = (0.92, 0.86, 0.74); P = rect(0, 0, 33, 36); m.walls(P, 0, 7, 'ashlar', T); m.walls(P, 7, 21, 'tower', T, 3); m.walls(P, 21, 27, 'ashlar', T)
    def cren(poly, z, t=T):
        m.parapet(poly, z, 1.0, 0.7, t); n = len(poly)
        for i in range(n):
            a, b = poly[i], poly[(i + 1) % n]; L = math.dist(a, b); k = int(L / 2.6)
            for j in range(k): q = (j + 0.5) / k; m.box(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, 1.3, 0.7, z + 1, z + 2, 'ashlar', t, a=math.atan2(b[1] - a[1], b[0] - a[0]))
    cren(P, 27); m.cap(P, 26.6, 'metal', LEAD)
    for px, py in P: m.box(px, py, 6, 6, 0, 30, 'ashlar', T); cren(rect(px, py, 6, 6), 30); m.lathe([(3.0, 31), (3.4, 32.4), (2.8, 34.6), (1.0, 36.6), (0, 39)], 10, 'metal', (0.7, 0.8, 0.86), px, py); m.cyl(px, py, 0.1, 38, 42, 4, 'metal', GOLD)
    for d, h, r, k in ((78, 9, 5.2, 10), (100, 6, 6.5, 8)):
        W = [(-d, -d * 0.8), (d * 0.9, -d * 0.84), (d, d * 0.7), (d * 0.3, d * 0.92), (-d * 0.8, d * 0.86)]
        for i in range(5):
            a, b = W[i], W[(i + 1) % 5]; L = math.dist(a, b); u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); q = [(a[0], a[1]), (b[0], b[1]), (b[0] - u[1] * 3, b[1] + u[0] * 3), (a[0] - u[1] * 3, a[1] + u[0] * 3)]; m.prism(q, 0, h, 'ashlar', D, 'ashlar', D); cren(q, h, D)
            for j in range(3): t = j / 3; x, y = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t; m.cyl(x, y, r, 0, h + 5, 12, 'ashlar', D, None, 'metal', LEAD, smooth=False); cren(ngon(12, r, x, y, PI / 12), h + 5, D)
    m.box(-34, 34, 62, 13, 0, 9, 'brickwin', WHITE); m.gable(-34, 34, 62, 13, 9, 7, 'brick', WHITE, 'slate', ROOF, along='x'); return m


def gherkin():
    m = Mesh(); H = 180; r = lambda t: 28.5 * (0.87 + 0.42 * t - 0.36 * t * t) if t < 0.36 else 28.5 * math.sqrt(max(0.0, 1 - ((t - 0.36) / 0.66) ** 2.25)); n, k = 24, 40
    for i in range(k):
        t0, t1 = i / k, (i + 1) / k
        for j in range(n):
            o = 0.5 * i; a, b, c, d = [2 * PI * (j + q + w) / n for q, w in ((0, o), (1, o), (1, o + 0.5), (0, o + 0.5))]; f = lambda t, an: (r(t) * math.cos(an), r(t) * math.sin(an), t * H); dark = (j - i) % 6 in (0, 1); m.face([f(t0, a), f(t0, b), f(t1, c), f(t1, d)] if r(t1) > 0.4 else [f(t0, a), f(t0, b), (0, 0, H)], 'glass', [(j * 7.5, 0), (j * 7.5 + 6, 0), (j * 7.5 + 6, 1), (j * 7.5, 1)][:4 if r(t1) > 0.4 else 3], (0.45, 0.55, 0.62) if dark else (1.05, 1.2, 1.25))
            m.beam(f(t0, a), f(t1, d), 0.45, 'metal', (1.1, 1.12, 1.15)); m.beam(f(t0, b), f(t1, d), 0.3, 'metal', (1.1, 1.12, 1.15)) if i % 2 == 0 else None
    return m


MODELS = dict(westminster=westminster, towerbridge=towerbridge, londoneye=londoneye, shard=shard, stpauls=stpauls, tower=tower, gherkin=gherkin)
GROUND = dict(towerbridge=-18, westminster=-6)
VIEWS = dict(westminster=[(1, 0.9, 0.36)])
