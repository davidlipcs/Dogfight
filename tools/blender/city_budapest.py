"""Budapest's landmarks, built from the kit (city_lib.py).  The river runs along y; heights from the street."""
from city_lib import *

LIME, WARM = (1.12, 1.08, 1.0), (1.1, 1.0, 0.84)
BROWN = (0.92, 0.5, 0.34)          # the Parliament's roofs
IRON = (0.42, 0.47, 0.46)


def turret(m, x, y, w, z0, z1, h, roof=BROWN, tint=LIME, n=4, bands=()):
    """a gothic corner tower: shaft, traceried top storey, gablets, pinnacles, a steep spire"""
    if n == 4:
        p = rect(x, y, w, w); zm = z0 + 9; m.walls(p, z0, zm, 'ashlar', tint); m.walls(p, zm, z1 - 9, 'tower', tint); m.walls(p, z1 - 9, z1, 'gothic', tint, 1); m.cornice(p, zm - 0.2, 0.7, 0.4, tint)
        for z in (z1 - 9.2, z1 - 0.2): m.cornice(p, z, 0.7, 0.45, tint)
        for dx in (-1, 1):
            for dy in (-1, 1): m.pinnacle(x + dx * w * 0.5, y + dy * w * 0.5, z1 + 0.3, 5.6, 1.15, tint)
        for i in range(4):
            a = i * PI / 2; c, s = math.cos(a), math.sin(a); P = lambda px, py, pz: (x + px * c - py * s, y + px * s + py * c, z1 + 0.5 + pz); m.face([P(w * 0.5, -w * 0.33, 0), P(w * 0.5, w * 0.33, 0), P(w * 0.5, 0, w * 0.62)], 'tower', [(0, 0.1), (w * 0.6, 0.1), (w * 0.3, 0.9)], tint); m.slope(P(w * 0.5, w * 0.33, 0), P(0, w * 0.33, 0), P(0, 0, w * 0.62), P(w * 0.5, 0, w * 0.62), 'slate', roof); m.slope(P(0, -w * 0.33, 0), P(w * 0.5, -w * 0.33, 0), P(w * 0.5, 0, w * 0.62), P(0, 0, w * 0.62), 'slate', roof)
        m.lathe([(w * 0.6, z1 + 0.6), (w * 0.4, z1 + 0.6 + h * 0.3), (0, z1 + h)], 4, 'slate', roof, x, y, 0, PI / 4, False)
    else:
        m.cyl(x, y, w * 0.56, z0, z0 + 9, 8, 'ashlar', tint, smooth=False); m.cyl(x, y, w * 0.56, z0 + 9, z1 - 6, 8, 'tower', tint, smooth=False); m.cyl(x, y, w * 0.56, z1 - 6, z1, 8, 'tower', tint); m.cornice(ngon(8, w * 0.56, x, y, PI / 8), z1 - 0.2, 0.6, 0.4, tint)
        for i in range(8): a = PI / 8 + i * PI / 4; m.pinnacle(x + w * 0.56 * math.cos(a), y + w * 0.56 * math.sin(a), z1 + 0.2, 3.6, 0.7, tint, a, False)
        m.lathe([(w * 0.58, z1 + 0.5), (w * 0.34, z1 + 0.5 + h * 0.34), (0, z1 + h)], 8, 'slate', roof, x, y, 0, None, False)
    m.cyl(x, y, 0.22, z1 + h - 0.6, z1 + h + 3.2, 4, 'metal', (0.95, 0.75, 0.4), 0.03); m.ball(x, y, z1 + h + 0.4, 0.42, (0.95, 0.75, 0.4))


def gothic_front(m, a, b, z, floors, tint=LIME, pin=6.0, every=6.0, out=0.9, skip_pin=False):
    """storeys between a and b, with stepped buttresses and a pinnacle on each"""
    zz = z
    for st, h in floors: m.wall(a, b, zz, zz + h, st, tint, 0, 1); zz += h
    L = math.dist(a, b); n = max(1, round(L / every)); d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); o = (d[1], -d[0]); an = math.atan2(d[1], d[0])
    m.beam((a[0] + o[0] * 0.25, a[1] + o[1] * 0.25, zz - 0.2), (b[0] + o[0] * 0.25, b[1] + o[1] * 0.25, zz - 0.2), 0.7, 'ashlar', tint, 0.6)
    for i in range(n + 1):
        t = i / n; x, y = a[0] + (b[0] - a[0]) * t + o[0] * out * 0.5, a[1] + (b[1] - a[1]) * t + o[1] * out * 0.5; hh = zz - z; m.box(x, y, 1.05, out, z, z + hh * 0.55, 'ashlar', tint, a=an); m.box(x - o[0] * 0.15, y - o[1] * 0.15, 0.85, out * 0.7, z + hh * 0.55, zz + 0.6, 'ashlar', tint, a=an)
        if not skip_pin: m.pinnacle(x - o[0] * 0.15, y - o[1] * 0.15, zz + 0.5, pin, 0.95, tint, an)
    # the pierced parapet between the pinnacles
    m.wall((a[0] + o[0] * 0.2, a[1] + o[1] * 0.2), (b[0] + o[0] * 0.2, b[1] + o[1] * 0.2), zz, zz + 1.3, 'cornice', tint, 0, 1); m.wall((b[0] - o[0] * 0.2, b[1] - o[1] * 0.2), (a[0] - o[0] * 0.2, a[1] - o[1] * 0.2), zz, zz + 1.3, 'ashlar', tint, 0, 1); return zz


def dormers(m, x0, y0, y1, n, z, side, w=1.9, h=2.6, tint=LIME, roof=BROWN):
    """little gabled windows on a roof whose eaves run along y"""
    for i in range(n):
        y = y0 + (y1 - y0) * (i + 0.5) / n; X = lambda q: x0 - side * q
        m.face([(X(0), y - side * w / 2 * -1 if False else y - w / 2 * side, z), (X(0), y + w / 2 * side, z), (X(0), y + w / 2 * side, z + h * 0.6), (X(0), y - w / 2 * side, z + h * 0.6)], 'tower', [(0.2, 0.15), (1.4, 0.15), (1.4, 0.85), (0.2, 0.85)], tint)
        m.face([(X(0), y - w / 2 * side, z + h * 0.6), (X(0), y + w / 2 * side, z + h * 0.6), (X(0), y, z + h * 1.15)], 'ashlar', None, tint)
        d = h * 1.1
        for s in (-1, 1):
            e = y + s * side * w * 0.56; m.face([(X(-0.15), e, z + h * 0.56), (X(d), e, z + h * 0.56), (X(d), y, z + h * 1.2), (X(-0.15), y, z + h * 1.2)][::1 if s > 0 else -1], 'slate', [(0, 0), (d, 0), (d, 0.3), (0, 0.3)][::1 if s > 0 else -1], roof); m.face([(X(0), y + s * side * w / 2, z), (X(d), y + s * side * w / 2, z), (X(d), y + s * side * w / 2, z + h * 0.6), (X(0), y + s * side * w / 2, z + h * 0.6)][::1 if s > 0 else -1], 'ashlar', None, tint)


def parliament():
    m = Mesh(); F3 = [('arcade', 5.5), ('gothic', 9.5), ('tower', 6)]
    # the terrace over the river and the rusticated base
    m.prism(rect(0, 0, 76, 274), -12, 0.0, 'ashlar', (0.92, 0.88, 0.8), 'ashlar'); m.prism(rect(0, 0, 58, 266), 0, 4, 'ashlar', LIME, None)
    for s in (-1, 1):
        # the long wings: the aisle outside, the hall inside, brown roofs with dormers
        for y0, y1 in ((25, 38), (82, 104)):
            for x in (-1, 1):
                a, b = ((x * 25, s * y0), (x * 25, s * y1)); a, b = (a, b) if x * s > 0 else (b, a); z = gothic_front(m, a, b, 4, [('arcade', 5.5), ('gothic', 9.5)], LIME, 5.5)
            m.cap(rect(0, s * (y0 + y1) / 2, 50, y1 - y0), 19.2, 'copper', (0.6, 0.62, 0.6)); yc, L = s * (y0 + y1) / 2, y1 - y0
            for x in (-1, 1): a, b = ((x * 16, s * y0), (x * 16, s * y1)); a, b = (a, b) if x * s > 0 else (b, a); m.wall(a, b, 19, 25, 'tower', LIME, 0, 1)
            m.hip(0, yc, 32, L + 2, 25, 14, 'slate', BROWN, 1.0, over=0.7)
            for x in (-1, 1): dormers(m, x * 14.2, min(s * y0, s * y1), max(s * y0, s * y1), max(2, round(L / 7)), 26.8, x)
            for i in range(int(L / 1.6)): m.box(0, min(s * y0, s * y1) + 0.8 + i * 1.6, 0.16, 0.7, 38.9, 40.2, 'metal', (0.7, 0.58, 0.32))
        # the two chambers, higher, with a tower at each corner
        y = s * 60
        for x in (-1, 1): a, b = ((x * 28, y - 21), (x * 28, y + 21)); a, b = (a, b) if x > 0 else (b, a); gothic_front(m, a, b, 4, F3 + [('gothic', 10)], LIME, 6.5)
        for e in (-1, 1): a, b = ((-26, y + e * 21), (26, y + e * 21)); a, b = (a, b) if e < 0 else (b, a); m.wall(a, b, 4, 35, 'gothic', LIME, 0, 3)
        m.hip(0, y, 54, 41, 35, 22, 'slate', BROWN, 0.55, over=0.6, kw=0.0, along='x')
        for x in (-1, 1): dormers(m, x * 24.5, y - 12, y + 12, 3, 37.5, x, 2.6, 3.4)
        for x in (-27.5, 27.5):
            for yy in (-21, 21): turret(m, x, y + yy, 6.4, 0, 46, 21)
        # the end pavilions
        y = s * 119; P = rect(0, y, 62, 30)
        for i in range(4): gothic_front(m, P[i], P[(i + 1) % 4], 4, F3, LIME, 5.6)
        m.hip(0, y, 58, 27, 25, 17, 'slate', BROWN, 0.6, over=0.6, along='x')
        for x in (-31, 31):
            for yy in (-15, 15): turret(m, x, y + yy, 6.2, 0, 34, 15, n=8)
        for x in (-10, 10): turret(m, x, y + s * 15.6, 4.6, 0, 31, 13)
        # the portal of the end
        m.decal((0, y + s * 16.1, 9.5), (-s, 0, 0), (0, s, 0), 'portal', 11, 11, LIME)
    # the middle: the great stair on one side, the river front on the other
    for x in (-1, 1):
        a, b = ((x * 36, -24), (x * 36, 24)); a, b = (a, b) if x > 0 else (b, a); gothic_front(m, a, b, 4, F3 + [('tower', 6)], LIME, 6.5)
        for y in (-24, 24): turret(m, x * 36, y, 6.8, 0, 47, 22); turret(m, x * 36.5, y * 0.36, 4.6, 0, 40, 17)
        # the gable with the rose window
        g = 8.4; X = x * 36.9; Q = [(X, -g * x, 31), (X, g * x, 31), (X, 0, 47)]; m.face(Q, 'ashlar', [(0, 0), (8, 0), (4, 1)], LIME); m.decal((X, 0, 35.8), (0, x, 0), (x, 0, 0), 'rose', 8.6, 8.6, LIME, 0.12); m.decal((X + x * 0.4, 0, 10.4), (0, x, 0), (x, 0, 0), 'portal', 12, 12.6, LIME, 0.2); m.beam((X, -g, 31), (X, 0, 47.4), 0.9, 'ashlar', LIME); m.beam((X, g, 31), (X, 0, 47.4), 0.9, 'ashlar', LIME); m.pinnacle(X, 0, 47, 5, 1.2, LIME)
        m.slope((X, -g * x, 31) if x > 0 else (0, g, 31), (0, -g, 31) if x > 0 else (X, g, 31), (0, 0, 46.6) if x > 0 else (X, 0, 46.6), (X, 0, 46.6) if x > 0 else (0, 0, 46.6), 'slate', BROWN); m.slope((0, g, 31) if x > 0 else (X, -g, 31), (X, g, 31) if x > 0 else (0, -g, 31), (X, 0, 46.6) if x > 0 else (0, 0, 46.6), (0, 0, 46.6) if x > 0 else (X, 0, 46.6), 'slate', BROWN)
        for i in range(9): m.box(x * (39 + i * 0.9), 0, 0.92, 26 + i * 0.6, 0, 4 - i * 0.42, 'ashlar', LIME)
    for e in (-1, 1): a, b = ((-36, e * 24), (36, e * 24)); a, b = (a, b) if e < 0 else (b, a); m.wall(a, b, 4, 31, 'gothic', LIME, 0, 3)
    m.hip(0, 0, 70, 47, 31, 13, 'slate', BROWN, 0.5, over=0.6, along='x', kw=0.25)
    # the dome: a sixteen sided drum in a ring of piers, ribs, a lantern
    R = 19.5; D = ngon(16, R, a0=PI / 16); m.walls(D, 34, 41, 'ashlar', LIME); m.walls(D, 41, 53, 'gothic', LIME, 1); m.cornice(D, 53, 1.3, 1.0, LIME)
    for i in range(16):
        a = PI / 16 + i * PI / 8; c, s = math.cos(a), math.sin(a); m.box(c * (R + 1.0), s * (R + 1.0), 2.4, 1.5, 34, 51, 'ashlar', LIME, a=a); m.box(c * (R + 1.5), s * (R + 1.5), 1.6, 1.5, 51, 55.5, 'tower', LIME, 'ashlar', a=a); m.pinnacle(c * (R + 1.5), s * (R + 1.5), 55.4, 8.5, 1.5, LIME, a); m.beam((c * (R + 1.2), s * (R + 1.2), 56), (c * (R - 1.2), s * (R - 1.2), 59.5), 0.5, 'ashlar', LIME)
    prof = [(19.4, 54.6), (19.3, 58.5), (18.6, 63), (17.1, 67.5), (14.8, 71.8), (11.8, 75.4), (8.4, 78.2), (5.2, 80.2), (4.4, 81)]; m.lathe(prof, 16, 'slate', (1.05, 0.46, 0.3), smooth=False)
    for i in range(16):
        a = PI / 16 + i * PI / 8; c, s = math.cos(a), math.sin(a)
        for (r0, z0), (r1, z1) in zip(prof, prof[1:]): m.beam((c * (r0 + 0.12), s * (r0 + 0.12), z0), (c * (r1 + 0.12), s * (r1 + 0.12), z1), 0.75, 'ashlar', (1.2, 1.12, 0.98), 0.55, up=(c, s, 0.2))
        b = a + PI / 16; c, s = math.cos(b), math.sin(b)
        for r, z, w in ((19.0, 57.6, 2.6), (17.2, 65.6, 1.9)): m.face([(c * r + s * w / 2, s * r - c * w / 2, z), (c * r - s * w / 2, s * r + c * w / 2, z), (c * (r - 0.3), s * (r - 0.3), z + w * 1.8)], 'tower', [(0.2, 0.1), (1.6, 0.1), (0.9, 0.95)], LIME)
    L = ngon(8, 4.1, a0=PI / 8); m.walls(L, 80.4, 87, 'tower', LIME, 1); m.cornice(L, 86.6, 0.7, 0.5, LIME)
    for i in range(8): a = PI / 8 + i * PI / 4; m.pinnacle(4.4 * math.cos(a), 4.4 * math.sin(a), 87, 3.4, 0.7, LIME, a, False)
    m.lathe([(4.2, 87.2), (2.0, 90.6), (0, 96)], 8, 'slate', (1.05, 0.46, 0.3), smooth=False); m.cyl(0, 0, 0.3, 95, 99.5, 4, 'metal', (1, 0.8, 0.42), 0.04); m.ball(0, 0, 96.6, 0.7, (1, 0.8, 0.42)); return m


def lion(m, x, y, z, a, s=1.0, tint=(0.95, 0.92, 0.85)):
    """a lying lion, its head along +y"""
    m.blob([((0, -1.5, 0.75), (0, 1.0, 0.9), 0.72), (0, 1.55, 1.55, 0.85), (0, 2.1, 1.75, 0.5), (0, 2.5, 1.6, 0.3), (0, 1.3, 1.2, 0.95), ((-0.5, 1.4, 0.3), (-0.5, 2.9, 0.22), 0.24), ((0.5, 1.4, 0.3), (0.5, 2.9, 0.22), 0.24), ((-0.75, -1.4, 0.5), (-0.8, -0.2, 0.25), 0.42), ((0.75, -1.4, 0.5), (0.8, -0.2, 0.25), 0.42), ((0, -2.0, 0.6), (0.7, -2.6, 0.3), 0.18)], 0.2, tint, (x, y, z), a, s, faces=420)


def chain():
    """the Chain Bridge: 375 m, river piers with triumphal arches, two rows of iron chains"""
    m = Mesh(); ST = (1.08, 1.03, 0.92); H = 22.0
    m.beam((0, -190, -0.35), (0, 190, -0.35), 9.4, 'road', WHITE, 0.7)
    for x in (-6.6, 6.6): m.beam((x, -190, -0.1), (x, 190, -0.1), 2.6, 'ashlar', (0.8, 0.8, 0.8), 0.6)
    # the stiffening trusses beside the road
    for x in (-5.3, 5.3): m.lattice((x, -188, 0.1), (x, -188, 2.6), (x, 188, 2.6), (x, 188, 0.1), 94, 0.28, IRON, 0.16)
    for x in (-8, 8): m.lattice((x, -188, 0.2), (x, -188, 1.3), (x, 188, 1.3), (x, 188, 0.2), 80, 0.14, IRON, 0.07)
    for i in range(48): m.beam((-7.6, -186 + i * 7.9, -1.0), (7.6, -186 + i * 7.9, -1.0), 0.5, 'metal', IRON, 0.9)
    for s in (-1, 1):
        y = s * 101
        # the pier: a long base with rounded cutwaters
        p = [(-15, y - 5.6), (-9, y - 7.4), (9, y - 7.4), (15, y - 5.6), (18.5, y), (15, y + 5.6), (9, y + 7.4), (-9, y + 7.4), (-15, y + 5.6), (-18.5, y)]; m.prism(p, -26, -3, 'ashlar', (0.9, 0.86, 0.78), 'ashlar', (0.9, 0.86, 0.78)); m.cornice(p, -3.6, 0.9, 0.6, ST); q = grow(p, -1.0); m.prism(q, -3, 0, 'ashlar', ST, 'ashlar', ST)
        # the gate: legs, the arch between them, attic, cornice
        for x in (-1, 1):
            m.box(x * 6.9, y, 5.0, 8.2, 0, 15.6, 'ashlar', ST); m.box(x * 6.9, y, 5.6, 8.8, 0, 1.6, 'ashlar', ST); m.box(x * 6.9, y, 5.5, 8.7, 13.2, 14.2, 'ashlar', ST)
            for e in (-1, 1):
                m.box(x * 6.9, y + e * 4.2, 3.0, 0.5, 2.2, 12.6, 'ashlar', mul(ST, (0.93, 0.93, 0.93)))
        n = 12; r = 4.4
        for i in range(n):
            a, b = PI * i / n, PI * (i + 1) / n; A, B = (r * math.cos(a), 14.6 + r * math.sin(a)), (r * math.cos(b), 14.6 + r * math.sin(b))
            for e in (-1, 1):
                Y = y + e * 4.1; Q = [(A[0], Y, A[1]), (A[0], Y, 20.6), (B[0], Y, 20.6), (B[0], Y, B[1])]; m.face(Q if e > 0 else Q[::-1], 'ashlar', [(q[0], (q[2] - 14) / 7) for q in (Q if e > 0 else Q[::-1])], ST); Z = [(A[0] * 1.0, Y + e * 0.25, A[1]), (A[0] * 1.14, Y + e * 0.25, 14.6 + (A[1] - 14.6) * 1.14), (B[0] * 1.14, Y + e * 0.25, 14.6 + (B[1] - 14.6) * 1.14), (B[0], Y + e * 0.25, B[1])]; m.face(Z if e > 0 else Z[::-1], 'ashlar', None, mul(ST, (1.06, 1.06, 1.06)))
            m.face([(A[0], y - 4.1, A[1]), (B[0], y - 4.1, B[1]), (B[0], y + 4.1, B[1]), (A[0], y + 4.1, A[1])][::-1], 'ashlar', [(0, 0.1), (0, 0.4), (8, 0.4), (8, 0.1)][::-1], (0.75, 0.72, 0.66))
        for x in (-1, 1): m.box(x * 6.9, y, 5.0, 8.2, 15.6, 20.6, 'ashlar', ST)
        P = rect(0, y, 19, 8.6); m.walls(P, 20.6, 23.4, 'ashlar', ST); m.cornice(P, 23.2, 1.7, 1.3, ST); P2 = rect(0, y, 18, 7.6); m.prism(P2, 24.9, 26.6, 'ashlar', ST, 'ashlar', ST); m.cap(P, 24.9, 'ashlar', ST)
        for e in (-1, 1): m.decal((0, y + e * 4.35, 22), (-e, 0, 0), (0, e, 0), 'niche', 2.6, 2.6, ST)
        # the anchor blocks with the lions
        P = rect(0, s * 192, 21, 20); m.prism(P, -16, 0, 'ashlar', (0.92, 0.88, 0.8), 'ashlar', (0.8, 0.8, 0.8))
        for x in (-8.6, 8.6): m.box(x, s * 186, 3.2, 8.4, 0, 3.8, 'ashlar', ST); m.box(x, s * 186, 3.8, 9, 3.4, 4.1, 'ashlar', ST); lion(m, x, s * 186, 4.1, 0 if s > 0 else PI, 1.35)
    # the chains: flat eyebars in two layers, hangers to the deck
    def sag(y): a = abs(y); return 2.6 + (H - 2.6) * (a / 101) ** 2 if a <= 101 else 2.0 + (H - 2.0) * ((187 - a) / 86) ** 1.55
    for x in (-6.9, 6.9):
        for dz in (0, 1.5):
            Y = [-187 + i * 374 / 78 for i in range(79)]
            for a, b in zip(Y, Y[1:]): m.beam((x, a, sag(a) + dz), (x, b, sag(b) + dz), 0.42, 'metal', IRON, 0.85); m.box(x, a, 0.8, 0.55, sag(a) + dz - 0.5, sag(a) + dz + 0.5, 'metal', IRON)
        for i in range(1, 95): y = -187 + i * 374 / 95; m.beam((x, y, 0.4), (x, y, sag(y) + 0.2), 0.13, 'metal', IRON)
    for i in range(16):
        y = -180 + i * 24
        for x in (-8.3, 8.3): m.cyl(x, y, 0.12, 0, 4.6, 5, 'metal', IRON); m.ball(x, y, 4.9, 0.42, (1.5, 1.4, 1.1), 'white', 6)
    return m


def palace():
    """Buda Castle: 300 m along the edge of the hill, the dome in the middle, bastions below"""
    m = Mesh(); T = (1.12, 1.03, 0.88); RF = (0.98, 0.84, 0.8); G = (1.1, 1.15, 1.1)
    base = [(-46, -160), (30, -164), (56, -150), (58, -60), (64, -30), (64, 30), (58, 60), (56, 150), (30, 164), (-46, 160)]; m.prism(base, -34, -0.5, 'ashlar', (0.86, 0.8, 0.68), 'ashlar', (0.5, 0.5, 0.4)); m.parapet(base, -0.5, 1.4, 0.6, (0.92, 0.86, 0.74)); m.prism([(56, -120), (74, -112), (76, 112), (56, 120)], -34, -14, 'ashlar', (0.84, 0.78, 0.66), 'ashlar', (0.5, 0.58, 0.36))
    for y in (-150, -75, 75, 150): m.cyl(60, y, 8.5, -34, -4, 16, 'ashlar', (0.86, 0.8, 0.68), 7.4, 'ashlar', (0.8, 0.74, 0.62)); m.cornice(ngon(16, 7.4, 60, y, PI / 16), -4.6, 1.0, 0.7, T)

    def block(x, y, w, l, fl, roof, k=0.86, z=0, along='y', dorm=True, kw=0.35):
        P = rect(x, y, w, l); zz = z
        for st, h in fl: m.walls(P, zz, zz + h, st, T, 1); zz += h
        m.cornice(P, zz - 0.1, 1.3, 1.0, T); m.parapet(grow(P, -0.3), zz + 1.1, 1.1, 0.4, T); m.hip(x, y, w - 2.4, l - 2.4, zz + 1.2, roof, 'copper', RF, k, over=0, along=along, kw=kw); return zz
    F = [('arcade', 5.6), ('palace', 6.4), ('palace', 5.6)]
    for s in (-1, 1):
        block(18, s * 62, 26, 74, F, 8.5, 0.92); block(24, s * 122, 30, 46, F + [('flat', 3.6)], 9.5, 0.7); block(-14, s * 134, 46, 24, F, 8, 0.75, along='x'); block(-26, s * 84, 22, 76, F, 8, 0.88)
        # the colonnaded risalits towards the river
        for i in range(8): y = s * 122 - 14 + i * 4; m.cyl(41.4, y, 0.75, 5.8, 17.4, 10, 'ashlar', T, 0.62)
        P = rect(40.6, s * 122, 5.6, 33); m.prism(P, 0, 5.8, 'arcade', T, 'ashlar', T); m.prism(P, 17.4, 19, 'ashlar', T, 'ashlar', T); m.cornice(P, 18.6, 1.2, 0.9, T); m.gable(40.6, s * 122, 5.6, 33, 19.9, 5.2, 'ashlar', T, 'copper', RF, along='x', over=0.3)
        for y in (s * 24, s * 100): m.cyl(31, y, 0.01, 0, 0.1, 4)
    # the middle block with the great dome
    P = rect(18, 0, 40, 50); zz = 0
    for st, h in F + [('palace', 5)]: m.walls(P, zz, zz + h, st, T, 1); zz += h
    m.cornice(P, zz - 0.1, 1.6, 1.2, T); m.parapet(grow(P, -0.3), zz + 1.4, 1.3, 0.5, T); m.cap(P, zz + 0.4, 'copper', RF)
    for i in range(8): y = -14 + i * 4; m.cyl(41.6, y, 0.85, 6.4, 20.4, 12, 'ashlar', T, 0.7)
    Q = rect(40.4, 0, 6.4, 34); m.prism(Q, 0, 6.4, 'arcade', T, 'ashlar', T); m.prism(Q, 20.4, 22.4, 'ashlar', T, 'ashlar', T); m.cornice(Q, 22, 1.4, 1.0, T); m.gable(40.4, 0, 6.4, 34, 23.4, 6.4, 'ashlar', T, 'copper', RF, along='x', over=0.3)
    for x in (2, 34):
        for y in (-21, 21): S = rect(x, y, 7, 7); m.walls(S, zz, zz + 7, 'palace', T, 1); m.cornice(S, zz + 6.8, 0.9, 0.7, T); m.lathe([(4.6, zz + 7.6), (4.2, zz + 9.6), (2.6, zz + 11.8), (1.0, zz + 13), (0.9, zz + 14.4), (0, zz + 16.4)], 8, 'copper', RF, x, y, smooth=False)
    R = 13.5; cx = 18; D = ngon(16, R, cx, 0, PI / 16); m.walls(D, zz, zz + 4, 'ashlar', T); m.walls(D, zz + 4, zz + 13, 'palace', T, 1); m.cornice(D, zz + 12.8, 1.5, 1.2, T); d = zz + 14.2
    for i in range(16): a = i * PI / 8 + PI / 16; m.cyl(cx + (R + 1.1) * math.cos(a), (R + 1.1) * math.sin(a), 0.62, zz + 3.6, zz + 12.6, 8, 'ashlar', T)
    pr = [(13.6, d), (13.3, d + 3), (12.0, d + 6.6), (9.6, d + 9.6), (6.6, d + 11.8), (4.0, d + 13)]; m.lathe(pr, 32, 'copper', RF, cx, 0)
    for i in range(16):
        a = i * PI / 8 + PI / 16; c, s = math.cos(a), math.sin(a)
        for (r0, z0), (r1, z1) in zip(pr, pr[1:]): m.beam((cx + c * r0, s * r0, z0), (cx + c * r1, s * r1, z1), 0.6, 'copper', (0.85, 0.74, 0.7), 0.5, up=(c, s, 0.2))
        a += PI / 16; c, s = math.cos(a), math.sin(a); m.cyl(cx + c * 12.9, s * 12.9, 1.0, d + 1.2, d + 3.6, 8, 'ashlar', T, 0.9)
    m.cyl(cx, 0, 3.4, d + 12.6, d + 17.6, 8, 'arcade', T, None, None, smooth=False); m.cornice(ngon(8, 3.4, cx, 0, PI / 8), d + 17.4, 0.7, 0.5, T); m.lathe([(3.6, d + 18), (2.6, d + 20), (0.8, d + 21.6), (0.6, d + 23), (0, d + 26)], 12, 'copper', RF, cx, 0); m.cyl(cx, 0, 0.12, d + 25, d + 29, 4, 'metal', (1, 0.8, 0.42))
    # trees of the garden terrace
    r = random.Random(3)
    for i in range(46): y = -118 + i * 5.2; m.ball(66 + r.uniform(-4, 4), y, -11.4 + r.uniform(0, 1), r.uniform(2.0, 3.2), (0.32, 0.46, 0.2), 'white', 6)
    return m


def matthias():
    """Matthias Church with its stone lace tower and coloured roof, the Fisherman's Bastion in front"""
    m = Mesh(); T = (1.14, 1.08, 0.97)
    # nave, aisles, choir
    for x in (-1, 1): a, b = ((x * 15, -24), (x * 15, 24)); a, b = (a, b) if x > 0 else (b, a); gothic_front(m, a, b, 0, [('gothic', 11)], T, 5.4, 6)
    for x in (-1, 1): a, b = ((x * 8.4, -26), (x * 8.4, 26)); a, b = (a, b) if x > 0 else (b, a); m.wall(a, b, 11, 19, 'gothic', T, 0, 1)
    for x in (-1, 1): m.slope(*([(15, -24, 11.6), (15, 24, 11.6), (8.4, 24, 15), (8.4, -24, 15)] if x > 0 else [(-15, 24, 11.6), (-15, -24, 11.6), (-8.4, -24, 15), (-8.4, 24, 15)]), 'tile', (1.1, 0.95, 0.7))
    P = [(-8.4, 26), (8.4, 26)]; Q = [(8.4, 26), (6.4, 33), (0, 36.5), (-6.4, 33), (-8.4, 26)]
    for a, b in zip(Q, Q[1:]): gothic_front(m, a, b, 0, [('gothic', 17)], T, 5, 7)
    # the Zsolnay roof: bands of colour
    for x in (-1, 1):
        n = 6
        for k in range(n):
            t0, t1 = k / n, (k + 1) / n; c = [(1.25, 0.9, 0.55), (0.7, 1.5, 1.1), (1.9, 1.5, 0.8), (0.8, 0.8, 0.9), (1.7, 1.0, 0.6), (0.7, 1.4, 1.0)][k]; A = lambda t: (x * 9.0 * (1 - t), 19 + 17 * t); (x0, z0), (x1, z1) = A(t0), A(t1); y0, y1 = (-26.4, 26) if x > 0 else (26, -26.4); m.slope((x0, y0, z0), (x0, y1, z0), (x1, y1, z1), (x1, y0, z1), 'tile', c)
    m.lathe([(9.0, 19), (0, 36)], 10, 'tile', (1.2, 1.0, 0.65), 0, 26, smooth=False)
    m.face([(-8.4, -26, 19), (8.4, -26, 19), (0, -26, 36)], 'ashlar', [(0, 0), (17, 0), (8, 1)], T); m.wall((-8.4, -26), (8.4, -26), 0, 19, 'ashlar', T); m.decal((0, -26, 15.5), (1, 0, 0), (0, -1, 0), 'rose', 9, 9, T, 0.1); m.decal((0, -26, 5.5), (1, 0, 0), (0, -1, 0), 'portal', 10, 10.5, T, 0.15); m.pinnacle(0, -26, 36, 5, 1, T)
    # the Matthias tower: square, then eight sided, the open stone spire
    x, y = 12, -30; S = rect(x, y, 11, 11); m.walls(S, 0, 10, 'ashlar', T); m.walls(S, 10, 21, 'gothic', T, 1); m.walls(S, 21, 33, 'gothic', T, 1); m.cornice(S, 20.8, 0.8, 0.5, T); m.cornice(S, 32.8, 1.0, 0.7, T)
    for i in range(4):
        px, py = S[i]; m.box(px, py, 2.6, 2.6, 0, 33, 'ashlar', T, a=0); m.pinnacle(px, py, 33.4, 9.5, 2.1, T)
    O = ngon(8, 5.2, x, y, PI / 8); m.walls(O, 33, 47, 'gothic', T, 1); m.cornice(O, 46.8, 0.9, 0.7, T)
    for i in range(8): a = PI / 8 + i * PI / 4; m.pinnacle(x + 5.4 * math.cos(a), y + 5.4 * math.sin(a), 47.4, 6.4, 1.1, T, a); m.face([(x + 5.0 * math.cos(a), y + 5.0 * math.sin(a), 47.4), (x + 5.0 * math.cos(a + PI / 4), y + 5.0 * math.sin(a + PI / 4), 47.4), (x + 4.6 * math.cos(a + PI / 8), y + 4.6 * math.sin(a + PI / 8), 52.6)], 'tower', [(0, 0.1), (3, 0.1), (1.5, 0.9)], T)
    m.lathe([(4.8, 47.6), (2.7, 60), (0, 78)], 8, 'tower', (1.05, 1.0, 0.9), x, y, smooth=False)
    for i in range(8):
        a = PI / 8 + i * PI / 4
        for k in range(11): t = k / 11; r = 4.8 * (1 - t) * (0.94 if t < 0.5 else 0.98); m.box(x + (r + 0.15) * math.cos(a), y + (r + 0.15) * math.sin(a), 0.42, 0.42, 48.6 + 29 * t, 49.2 + 29 * t, 'ashlar', T, a=a)
    m.pinnacle(x, y, 77, 3, 0.9, T, crockets=False)
    # the Bela tower with its tiled cap
    x, y = -11.5, -29; S = rect(x, y, 9, 9); m.walls(S, 0, 9, 'ashlar', T); m.walls(S, 9, 25, 'gothic', T, 2); m.cornice(S, 24.8, 1.0, 0.7, T); [m.pinnacle(px, py, 25.6, 5, 1.2, T) for px, py in S]; m.lathe([(6.4, 25.8), (4.2, 32), (0, 44)], 4, 'tile', (1.3, 1.0, 0.6), x, y, 0, PI / 4, False)
    # the Fisherman's Bastion: arcaded wall, seven round towers with stone caps, the stair
    W = 48; pts = [(-10, 58), (30, 52), (W, 40), (W, -40), (30, -56), (-6, -62)]
    for a, b in zip(pts, pts[1:]):
        a, b = b, a; m.wall(a, b, -12, 0, 'ashlar', (1.0, 0.95, 0.84)); m.wall(a, b, 0, 5.4, 'arcade', T, 0, 1); L = math.dist(a, b); d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); o = (-d[1] * 4.2, d[0] * 4.2); a2, b2 = (a[0] + o[0], a[1] + o[1]), (b[0] + o[0], b[1] + o[1]); m.wall(b2, a2, 0, 5.4, 'arcade', T, 0, 1); m.face([(*a, 5.4), (*b, 5.4), (*b2, 5.4), (*a2, 5.4)], 'ashlar', None, T); m.wall(a, b, 5.4, 6.6, 'cornice', T, 0, 1); m.wall(b2, a2, 5.4, 6.6, 'cornice', T, 0, 1)
    for i, (px, py, r, h) in enumerate([(-10, 58, 3.6, 13), (30, 52, 4.0, 15), (W, 40, 4.4, 17), (W, 14, 4.2, 16), (W, -14, 4.2, 16), (W, -40, 6.2, 22), (-6, -62, 3.8, 14)]):
        m.cyl(px, py, r, -13, h * 0.42, 14, 'ashlar', (1.05, 1.0, 0.89)); m.cyl(px, py, r, h * 0.42, h * 0.42 + 5.6, 14, 'arcade', T); m.cornice(ngon(14, r, px, py, PI / 14), h * 0.42 + 5.4, 0.8, 0.6, T); z = h * 0.42 + 6.2
        if i == 5: m.cyl(px, py, r * 0.72, z, z + 5.4, 12, 'arcade', T); m.cornice(ngon(12, r * 0.72, px, py, PI / 12), z + 5.2, 0.7, 0.5, T); z += 6; r *= 0.76
        m.lathe([(r * 1.06, z), (r * 0.6, z + r * 1.0), (0, z + r * 2.5)], 14, 'ashlar', (1.0, 0.96, 0.86), px, py); m.cyl(px, py, 0.2, z + r * 2.4, z + r * 2.4 + 1.8, 5, 'ashlar', T)
    # the king on his horse
    m.box(30, -8, 6, 8, 0, 3.4, 'ashlar', T); m.blob([((30, -10.2, 6.3), (30, -6.6, 6.4), 0.72), ((30, -6.4, 6.6), (30, -5.0, 8.2), 0.42), ((30, -4.9, 8.2), (30, -4.1, 7.7), 0.3), *[((30 + a, y, 6), (30 + a * 1.1, y + b, 3.7), 0.2) for a, y, b in ((-0.4, -6.8, 0.3), (0.4, -6.8, 0.9), (-0.4, -10, -0.2), (0.4, -10, 0.3))], ((30, -8.4, 7), (30, -8.2, 8.8), 0.42), (30, -8.1, 9.6, 0.34)], 0.24, (0.5, 0.56, 0.48), strip='metal', faces=500); return m


def basilica():
    """Saint Stephen's: a Greek cross, the 96 m dome, two bell towers beside the porch"""
    m = Mesh(); T = (1.12, 1.06, 0.95); RF = (0.92, 0.8, 0.76)

    def body(P, z1, rows): m.walls(P, 0, 5.4, 'ashlar', T); m.walls(P, 5.4, z1, 'palace', T, rows); m.cornice(P, z1 - 0.1, 1.6, 1.2, T)
    body(rect(0, 2, 55, 78), 20, 2); m.cap(rect(0, 2, 55, 78), 21.4, 'copper', RF); m.parapet(rect(0, 2, 54.4, 77.4), 21.4, 1.3, 0.5, T)
    for (x, y, w, l, al) in ((0, 2, 24, 80, 'y'), (0, 8, 24, 58, 'x')):
        P = rect(x, y, w, l) if al == 'y' else rect(x, y, l, w); m.walls(P, 20, 27.5, 'palace', T, 1); m.cornice(P, 27.3, 1.3, 1.0, T); m.gable(x, y, w if al == 'y' else l, l if al == 'y' else w, 28.6, 7, 'ashlar', T, 'copper', RF, over=0.7, along=al)
    m.cyl(0, 41, 11.5, 0, 22, 18, 'palace', T); m.lathe([(12, 22), (10.5, 25.4), (7, 28), (0, 29.6)], 18, 'copper', RF, 0, 41)
    # the drum in a ring of columns
    c = 8; S = rect(0, c, 36, 36); m.walls(S, 27, 36, 'ashlar', T); m.cornice(S, 35.8, 1.4, 1.1, T); m.cap(S, 37, 'copper', RF); R = 14.4; m.cyl(0, c, R, 36, 40, 32, 'ashlar', T); m.cyl(0, c, R, 40, 52.6, 32, 'arcade', T); m.cyl(0, c, R + 2.0, 36, 39.4, 32, 'ashlar', T, None, 'ashlar', T)
    for i in range(24): a = i * PI / 12; m.cyl((R + 1.3) * math.cos(a), c + (R + 1.3) * math.sin(a), 0.62, 39.4, 51.6, 8, 'ashlar', T, 0.52)
    D = ngon(32, R + 1.6, 0, c); m.cornice(D, 51.6, 1.7, 1.0, T); m.cap(D, 53.4, 'ashlar', T); m.cyl(0, c, R - 0.4, 53, 57, 32, 'palace', T); m.cornice(ngon(32, R - 0.4, 0, c), 56.8, 1.0, 0.8, T); d = 57.8
    pr = [(14.0, d), (13.6, d + 3.6), (12.2, d + 7.6), (9.8, d + 11.2), (6.6, d + 14), (3.4, d + 15.6)]; m.lathe(pr, 32, 'copper', RF, 0, c)
    for i in range(16):
        a = i * PI / 8; cc, s = math.cos(a), math.sin(a)
        for (r0, z0), (r1, z1) in zip(pr, pr[1:]): m.beam((cc * r0, c + s * r0, z0), (cc * r1, c + s * r1, z1), 0.7, 'copper', (1.0, 0.88, 0.84), 0.5, up=(cc, s, 0.2))
        a += PI / 16; cc, s = math.cos(a), math.sin(a)
        if i % 2: m.cyl(cc * 13.2, c + s * 13.2, 1.1, d + 1.4, d + 4.2, 8, 'ashlar', T, 0.95)
    m.cyl(0, c, 3.3, d + 15.2, d + 22, 8, 'arcade', T, smooth=False); m.cornice(ngon(8, 3.3, 0, c, PI / 8), d + 21.8, 0.8, 0.6, T); m.lathe([(3.5, d + 22.6), (2.4, d + 25), (0.7, d + 27), (0, d + 29.4)], 12, 'copper', RF, 0, c); m.cyl(0, c, 0.14, d + 29, d + 34.5, 4, 'metal', (1, 0.8, 0.42)); m.beam((-1.1, c, d + 33), (1.1, c, d + 33), 0.2, 'metal', (1, 0.8, 0.42)); m.ball(0, c, d + 29.8, 0.7, (1, 0.8, 0.42))
    # the towers
    for x in (-20.6, 20.6):
        y = -34; S = rect(x, y, 13.6, 13.6); body(S, 26, 3); S2 = rect(x, y, 12.2, 12.2); m.walls(S2, 27, 32, 'ashlar', T); m.walls(S2, 32, 44, 'arcade', T, 1); m.cornice(S2, 43.8, 1.5, 1.1, T); [m.cyl(px * 0.985 + x * 0.015, py, 0.8, 27.4, 44, 8, 'ashlar', T) for px, py in S2]; O = ngon(8, 5.6, x, y, PI / 8); m.walls(O, 45, 50.6, 'arcade', T, 1); m.cornice(O, 50.4, 0.9, 0.7, T); [m.ball(px, py, 46.4, 0.7, T, 'ashlar') for px, py in grow(S2, -0.8)]
        m.lathe([(5.8, 51.4), (5.4, 53.6), (3.8, 57), (1.6, 59), (1.4, 62.4), (1.7, 62.8), (0.9, 64.6), (0, 67.4)], 16, 'copper', RF, x, y); m.cyl(x, y, 0.12, 67, 71, 4, 'metal', (1, 0.8, 0.42)); m.decal((x, y - 6.15, 29.4), (1, 0, 0), (0, -1, 0), 'clock', 4, 4)
    # the porch: columns, pediment, steps, the great arch behind
    m.wall((-13.8, -38), (13.8, -38), 0, 32, 'ashlar', T); P = rect(0, -41.4, 27, 7); m.prism(P, 17.6, 20, 'ashlar', T, 'ashlar', T); m.cornice(P, 19.6, 1.5, 1.1, T)
    for i in range(8): x = -11.9 + i * 3.4; m.cyl(x, -43.8, 0.95, 2.6, 17.6, 12, 'ashlar', T, 0.8); m.box(x, -43.8, 2.3, 2.3, 16.9, 17.7, 'ashlar', T); m.box(x, -43.8, 2.3, 2.3, 2.0, 2.8, 'ashlar', T)
    m.gable(0, -41.4, 27, 7, 21.1, 6, 'ashlar', T, 'copper', RF, along='y', over=0.6); m.decal((0, -38.1, 8.6), (1, 0, 0), (0, -1, 0), 'portal', 8, 10, T, 0.1)
    for i in range(8): m.box(0, -46 - i * 0.7, 32 + i, 0.75, 0, 2.2 - i * 0.27, 'ashlar', T)
    m.walls(rect(0, -34, 25, 9), 20, 27, 'ashlar', T); m.walls(rect(0, -34, 25, 9), 27, 33, 'palace', T, 1); m.cornice(rect(0, -34, 25, 9), 32.6, 1.0, 0.8, T); m.gable(0, -34, 25, 9, 33, 6, 'ashlar', T, 'copper', RF, along='y', over=0.5); return m


def erzsebet():
    """Elisabeth Bridge: one white leap of 290 m"""
    m = Mesh(); C = (1.12, 1.12, 1.1); H = 41
    m.beam((0, -191, -0.2), (0, 191, -0.2), 18, 'road', WHITE, 0.4)
    for x in (-11.3, 11.3): m.beam((x, -191, 0), (x, 191, 0), 4.2, 'ashlar', (0.8, 0.8, 0.8), 0.5)
    for x in (-13.5, 13.5): m.beam((x, -191, -1.0), (x, 191, -1.0), 0.5, 'metal', C, 2.4)
    m.face([(-13.4, -191, -2.2), (-13.4, 191, -2.2), (13.4, 191, -2.2), (13.4, -191, -2.2)], 'metal', None, (0.8, 0.8, 0.8))
    for x in (-13.4, 13.4): m.lattice((x, -190, 0.2), (x, -190, 1.3), (x, 190, 1.3), (x, 190, 0.2), 95, 0.12, C, 0.06)
    for s in (-1, 1):
        y = s * 145; p = [(-18, y - 6), (18, y - 6), (22, y), (18, y + 6), (-18, y + 6), (-22, y)]; m.prism(p, -26, -4.5, 'ashlar', (0.86, 0.84, 0.78), 'ashlar', (0.86, 0.84, 0.78))
        for x in (-1, 1):
            Q = [((x * 14.2, -5), (3.2, 4.6)), ((x * 13.4, 14), (2.9, 4.0)), ((x * 12.4, H - 2), (2.5, 3.4))]
            for ((x0, z0), (w0, l0)), ((x1, z1), (w1, l1)) in zip(Q, Q[1:]): a, b = rect(x0, y, w0, l0), rect(x1, y, w1, l1); [m.face([(*a[i], z0), (*a[(i + 1) % 4], z0), (*b[(i + 1) % 4], z1), (*b[i], z1)], 'metal', [(0, 0.1), (3, 0.1), (3, 0.9), (0, 0.9)], C) for i in range(4)]
            m.box(x * 12.4, y, 3.4, 4.8, H - 2, H + 1.6, 'metal', C)
        m.box(0, y, 23, 2.6, H - 3.4, H - 0.4, 'metal', C); m.box(0, y, 25, 3.0, -3.8, -1.6, 'metal', C)
        P = rect(0, s * 193, 34, 26); m.prism(P, -16, -0.4, 'arcade', (0.95, 0.92, 0.85), 'road'); m.box(0, s * 176, 26, 4, -20, -2.4, 'ashlar', (0.85, 0.83, 0.77))
    f = lambda y: (3.2 + (H + 0.6 - 3.2) * (abs(y) / 145) ** 2) if abs(y) <= 145 else 0.6 + H * (191 - abs(y)) / 46
    for x in (-12.4, 12.4):
        m.cable(lambda y: (x, y, f(y)), -191, 191, 64, 0.62, C)
        for i in range(1, 38): y = -145 + i * 290 / 38; m.beam((x, y, 0.2), (x, y, f(y)), 0.12, 'metal', C)
    for i in range(20):
        for x in (-9.6, 9.6): y = -180 + i * 19; m.cyl(x, y, 0.1, 0, 7, 5, 'metal', (0.7, 0.7, 0.7)); m.ball(x, y, 7.1, 0.35, (1.5, 1.4, 1.1), 'white', 6)
    return m


def szabadsag():
    """Liberty Bridge: the green cantilever, the falcons on their golden balls"""
    m = Mesh(); G = (0.36, 0.62, 0.44); ST = (1.0, 0.95, 0.86); top = lambda y: 4.6 + 18 * max(0, 1 - abs(abs(y) - 87.5) / 84) ** 1.75
    m.beam((0, -166, -0.3), (0, 166, -0.3), 12.4, 'road', WHITE, 0.6)
    for x in (-8.9, 8.9): m.beam((x, -166, -0.2), (x, 166, -0.2), 2.6, 'ashlar', (0.78, 0.78, 0.76), 0.5)
    n = 48; Y = [-166 + i * 332 / n for i in range(n + 1)]
    for x in (-6.8, 6.8):
        for i, (a, b) in enumerate(zip(Y, Y[1:])):
            m.beam((x, a, top(a)), (x, b, top(b)), 0.85, 'metal', G, 0.9); m.beam((x, a, -0.9), (x, b, -0.9), 0.8, 'metal', G, 1.3); m.beam((x, a, -0.4), (x, a, top(a)), 0.5, 'metal', G); k = (abs(a + b) / 2 < 87.5) == ((a + b) > 0); p, q = ((x, a, 0), (x, b, top(b))) if k else ((x, a, top(a)), (x, b, 0)); m.beam(p, q, 0.42, 'metal', G)
            if top(a) > 9: m.beam((x, a, top(a) * 0.5), (x, b, top(b) * 0.5), 0.3, 'metal', G)
        m.lattice((x * 1.48, -166, 0.1), (x * 1.48, -166, 1.2), (x * 1.48, 166, 1.2), (x * 1.48, 166, 0.1), 84, 0.13, G, 0.06)
    for a in Y[::1]:
        m.beam((-10, a, -1.2), (10, a, -1.2), 0.5, 'metal', G, 0.9)
        if top(a) > 9.5: m.beam((-6.8, a, top(a) - 0.3), (6.8, a, top(a) - 0.3), 0.4, 'metal', G)
    for s in (-1, 1):
        y = s * 87.5; p = [(-14, y - 5), (14, y - 5), (18, y), (14, y + 5), (-14, y + 5), (-18, y)]; m.prism(p, -24, -2.6, 'ashlar', (0.86, 0.82, 0.74), 'ashlar', ST); m.cornice(p, -3.2, 0.8, 0.6, ST)
        for x in (-1, 1):
            X = x * 7.2; m.lattice((X - 1.1, y, 0), (X + 1.1, y, 0), (X + 0.7, y, 27), (X - 0.7, y, 27), 9, 0.5, G, 0.3); m.box(X, y, 2.6, 3.0, 0, 24, 'metal', G); m.box(X, y, 3.2, 3.6, 23.6, 25, 'metal', G); m.lathe([(1.5, 25), (1.2, 27), (0.6, 29.5), (0.5, 30.4)], 8, 'metal', G, X, y); m.ball(X, y, 31.5, 1.35, (1.35, 1.0, 0.42)); m.blob([((X, y, 32.6), (X, y, 34.2), 0.4), (X, y + 0.2, 34.8, 0.32), ((X - 0.3, y, 34), (X - 2.6, y - 0.4, 35.6), 0.24), ((X + 0.3, y, 34), (X + 2.6, y - 0.4, 35.6), 0.24)], 0.22, (0.45, 0.55, 0.45), strip='metal', faces=220)
        n = 10
        for i in range(n):
            a, b = PI * i / n, PI * (i + 1) / n; g = lambda t: (6.0 * math.cos(t), y, 12.4 + 5.4 * math.sin(t)); m.beam(g(a), g(b), 0.7, 'metal', G, 2.0)
        m.box(0, y, 13.6, 2.2, 18, 20.6, 'metal', G); m.box(0, y, 13.6, 1.8, 23.0, 24.2, 'metal', G); m.lattice((-6, y, 20.6), (-6, y, 23), (6, y, 23), (6, y, 20.6), 6, 0.3, G); m.decal((0, y - 1.15, 21.8), (1, 0, 0), (0, -1, 0), 'niche', 3, 3, (1.4, 1.1, 0.6)); m.decal((0, y + 1.15, 21.8), (-1, 0, 0), (0, 1, 0), 'niche', 3, 3, (1.4, 1.1, 0.6))
        P = rect(0, s * 173, 30, 16); m.prism(P, -14, -0.4, 'ashlar', (0.88, 0.84, 0.76), 'road')
        for x in (-12, 12): S = rect(x, s * 172, 5, 6); m.walls(S, 0, 7, 'arcade', (1.1, 0.9, 0.7), 1); m.cornice(S, 6.8, 0.8, 0.6, ST); m.lathe([(4.2, 7.6), (2.6, 9.8), (0.6, 11), (0, 12.6)], 4, 'copper', WHITE, x, s * 172, 0, PI / 4, False)
    return m


def margit():
    """one arm of Margaret Bridge: three flat iron arches between stone piers with winged figures"""
    m = Mesh(); C = (1.25, 1.1, 0.7); ST = (1.05, 1.0, 0.9); m.beam((0, -152, -0.3), (0, 152, -0.3), 17, 'road', WHITE, 0.6)
    for x in (-10.8, 10.8): m.beam((x, -152, -0.2), (x, 152, -0.2), 3.6, 'ashlar', (0.8, 0.8, 0.78), 0.5)
    for x in (-12.6, 12.6): m.beam((x, -152, -0.9), (x, 152, -0.9), 0.4, 'metal', C, 1.3); m.lattice((x, -151, 0), (x, -151, 1.2), (x, 151, 1.2), (x, 151, 0), 90, 0.14, (0.5, 0.6, 0.5), 0.07)
    for i in range(3):
        c = -100 + i * 100; f = lambda t: -2.4 - 9.0 * (t / 44) ** 2
        for x in (-11.4, -5.7, 0, 5.7, 11.4):
            for k in range(16):
                a, b = -44 + k * 5.5, -38.5 + k * 5.5; m.beam((x, c + a, f(a)), (x, c + b, f(b)), 0.55, 'metal', C, 1.25)
                if x in (-11.4, 11.4) and f(a) < -3.2: m.beam((x, c + a, f(a)), (x, c + a, -1.4), 0.32, 'metal', C)
        for k in range(17): a = -44 + k * 5.5; m.beam((-11.4, c + a, f(a)), (11.4, c + a, f(a)), 0.35, 'metal', C)
    for i in range(4):
        y = -150 + i * 100; p = [(-15, y - 4.4), (15, y - 4.4), (20, y), (15, y + 4.4), (-15, y + 4.4), (-20, y)]; m.prism(p, -24, -10, 'ashlar', (0.86, 0.82, 0.74), 'ashlar', ST); m.cornice(p, -10.6, 0.9, 0.6, ST); m.prism(rect(0, y, 29, 7), -10, -0.5, 'ashlar', ST, None)
        for x in (-14.4, 14.4): m.box(x, y, 3.4, 6.4, -10, 1.6, 'ashlar', ST); m.box(x, y, 4, 7, 1.2, 1.9, 'ashlar', ST); m.lathe([(0.7, 1.9), (0.45, 3.2), (0.3, 7)], 8, 'metal', (0.5, 0.6, 0.5), x, y); m.ball(x, y, 7.4, 0.5, (1.5, 1.4, 1.1), 'white', 6)
        for x in (-1, 1): m.blob([((x * 17, y, -9), (x * 17, y, -4.6), 0.8), (x * 17, y, -3.4, 0.55), ((x * 17, y - 0.6, -5), (x * 16.4, y - 3.4, -2.8), 0.4), ((x * 17, y + 0.6, -5), (x * 16.4, y + 3.4, -2.8), 0.4)], 0.35, ST, faces=260)
    return m


def citadel():
    """the Citadel on Gellert Hill and the Liberty Statue with her palm leaf"""
    m = Mesh(); T = (0.98, 0.9, 0.74); D = (0.9, 0.82, 0.68)
    p = [(-20, -104), (14, -108), (29, -84), (30, 84), (14, 108), (-20, 104), (-31, 80), (-31, -80)]; m.walls(p, -14, 9, 'ashlar', T); m.cornice(p, 8.6, 1.0, 0.7, T); m.parapet(p, 9.4, 1.6, 2.2, T); Q = [(-17, -76), (16, -76), (16, 76), (-17, 76)]; ring = [(p[0], p[1], Q[1], Q[0]), (p[1], p[2], Q[1], Q[1]), (p[2], p[3], Q[2], Q[1]), (p[3], p[4], Q[2], Q[2]), (p[4], p[5], Q[3], Q[2]), (p[5], p[6], Q[3], Q[3]), (p[6], p[7], Q[0], Q[3]), (p[7], p[0], Q[0], Q[0])]
    for a, b, c, d in ring: m.face([(*a, 9.4), (*b, 9.4), (*c, 9.4)] + ([] if c == d else [(*d, 9.4)]), 'ashlar', None, D)
    m.walls(Q[::-1], 1.0, 9.4, 'arcade', D, 1); m.cap(Q, 1.0, 'ashlar', (0.8, 0.78, 0.66))
    for y in (-96, 96):
        P = ngon(18, 23, -1, y, PI / 18); m.walls(P, -14, 3, 'ashlar', T); m.walls(P, 3, 11, 'arcade', T, 1); m.cornice(P, 10.8, 1.1, 0.8, T); m.parapet(P, 11.8, 1.6, 1.4, T); m.cap(P, 11.6, 'ashlar', (0.85, 0.82, 0.7))
    for i in range(20):
        for x in (-31.1, 30.1): y = -76 + i * 8; m.box(x, y, 0.5, 1.6, 2.2, 4.2, 'metal', (0.12, 0.12, 0.12))
    # the terrace, the pedestal, the woman (14 m) and the two bronze figures
    y = -150; m.cyl(0, y, 17, -8, 0, 28, 'ashlar', D, 16, 'ashlar', (0.9, 0.86, 0.76)); m.cyl(0, y, 11, 0, 1.4, 28, 'ashlar', T, None, 'ashlar', T); S = rect(0, y, 8, 8); m.walls(S, 1.4, 5, 'ashlar', T); m.cornice(S, 4.8, 0.7, 0.5, T); S = rect(0, y, 6, 6); m.walls(S, 5, 25, 'ashlar', (1.1, 1.05, 0.95)); m.cornice(S, 24.8, 1.0, 0.8, (1.1, 1.05, 0.95)); m.cap(grow(S, 0.7), 25.9, 'ashlar', T)
    B = (0.55, 0.66, 0.5); z = 26; m.blob([((0, y, z), (0, y, z + 4), 1.25, 1.0), ((0, y, z + 4), (0, y, z + 7.4), 1.0, 0.7), ((0, y, z + 7.4), (0, y, z + 9), 0.8, 0.72), (0, y, z + 10.5, 0.52), ((0.7, y, z + 9), (1.5, y - 0.2, z + 11.6), 0.26), ((-0.7, y, z + 9), (-1.5, y - 0.2, z + 11.6), 0.26), ((1.5, y - 0.2, z + 11.6), (0.9, y - 0.2, z + 13.8), 0.22), ((-1.5, y - 0.2, z + 11.6), (-0.9, y - 0.2, z + 13.8), 0.22), ((-3.2, y - 0.2, z + 13.7), (3.4, y - 0.2, z + 14.5), 0.24, 0.12), ((0, y + 0.8, z + 6), (0.6, y + 2.6, z + 5.0), 0.5, 0.2)], 0.3, B, strip='metal', faces=1100)
    for x in (-8, 8): m.box(x, y - 4, 3.4, 3.4, 1.4, 5, 'ashlar', T); m.blob([((x - 0.5, y - 4, 5), (x - 0.2, y - 4, 7.4), 0.42), ((x + 0.7, y - 4.6, 5), (x + 0.2, y - 4, 7.4), 0.42), ((x, y - 4, 7.4), (x, y - 4.2, 9.6), 0.72), (x, y - 4.3, 10.6, 0.42), ((x + 0.6, y - 4.2, 9.4), (x + 1.9, y - 5, 11), 0.27), ((x - 0.6, y - 4.2, 9.4), (x - 1.7, y - 3.4, 8), 0.27)], 0.28, B, strip='metal', faces=420)
    return m


def arena():
    """Puskas Arena: the oval bowl behind its white concrete ribs"""
    m = Mesh(); C = (1.15, 1.15, 1.13); A, B, n = 104, 128, 76; E = lambda k, d, nn=n: ((A + d) * math.cos(2 * PI * k / nn), (B + d) * math.sin(2 * PI * k / nn))
    for k in range(n):
        a, b = E(k, 0), E(k + 1, 0); m.wall(a, b, -2, 5, 'shop', (1.1, 1.1, 1.1), k, 1)
        for i, z in enumerate((5, 12, 19, 26)): c, d = E(k, 1.6 * i), E(k + 1, 1.6 * i); m.face([(*c, z), (*d, z), (*E(k + 1, 1.6 * i + 1.6), z + 7), (*E(k, 1.6 * i + 1.6), z + 7)], 'glass', [(k * 9, 0), (k * 9 + 9, 0), (k * 9 + 9, 1), (k * 9, 1)], (0.95, 0.95, 0.95)); m.beam((*E(k, 1.6 * i + 0.6), z), (*E(k + 1, 1.6 * i + 0.6), z), 0.9, 'white', C, 0.7)
        m.face([(*E(k, 6.4), 33), (*E(k + 1, 6.4), 33), (*E(k + 1, 9), 40), (*E(k, 9), 40)], 'white', None, C)
        # the roof ring, its underside, and the seats
        m.face([(*E(k, 9), 40), (*E(k + 1, 9), 40), (*E(k + 1, -36), 46), (*E(k, -36), 46)], 'metal', [(k * 9, 0.1), (k * 9 + 9, 0.1), (k * 9 + 6, 0.9), (k * 9 + 3, 0.9)], (1.25, 1.25, 1.25)); m.face([(*E(k + 1, 8), 39), (*E(k, 8), 39), (*E(k, -36), 43.5), (*E(k + 1, -36), 43.5)], 'metal', None, (0.7, 0.7, 0.72)); m.face([(*E(k + 1, -36), 43.5), (*E(k, -36), 43.5), (*E(k, -36), 46), (*E(k + 1, -36), 46)][::-1], 'white', None, C)
        if k % 2 == 0: m.beam((*E(k, 3), 40.5), (*E(k, -34), 48.5), 0.8, 'metal', C, 1.4)
        for r0, z0, r1, z1, c in ((-8, 36, -30, 22, (1.3, 0.36, 0.3)), (-31, 19, -52, 5, (1.35, 0.38, 0.32))): m.face([(*E(k + 1, r0), z0), (*E(k, r0), z0), (*E(k, r1), z1), (*E(k + 1, r1), z1)][::-1], 'metal', [(k * 7, 0.95), (k * 7 + 7, 0.95), (k * 7 + 7, 0.05), (k * 7, 0.05)][::-1], c)
    for k in range(38):
        a = 2 * PI * k / 38; p = lambda d, z: ((A + d) * math.cos(a), (B + d) * math.sin(a), z); m.beam(p(1.5, -3), p(11.5, 41), 2.0, 'white', C, 3.2, up=(math.cos(a), math.sin(a), 0.1)); m.beam(p(11.5, 41), p(6, 42.5), 2.0, 'white', C, 2.0)
    m.face([(-46, -66, 1.4), (46, -66, 1.4), (46, 66, 1.4), (-46, 66, 1.4)], 'white', None, (0.34, 0.56, 0.26))
    for i in range(10): y = -52.5 + i * 10.5 + 5.25; m.face([(-34, y - 2.6, 1.46), (34, y - 2.6, 1.46), (34, y + 2.6, 1.46), (-34, y + 2.6, 1.46)], 'white', None, (0.4, 0.64, 0.3))
    for (a, b) in (((-34, -52.5), (34, -52.5)), ((34, -52.5), (34, 52.5)), ((34, 52.5), (-34, 52.5)), ((-34, 52.5), (-34, -52.5)), ((-34, 0), (34, 0))): m.beam((*a, 1.5), (*b, 1.5), 0.35, 'white', (1.3, 1.3, 1.3), 0.06)
    return m


def heroes():
    """Heroes' Square: the column with Gabriel, the chieftains round it, two colonnades; the avenue comes from -y"""
    m = Mesh(); T = (1.12, 1.07, 0.97); B = (0.5, 0.58, 0.48); m.cap(rect(0, -20, 150, 130), 0.1, 'ashlar', (0.78, 0.76, 0.72)); m.cyl(0, 0, 17, 0, 0.9, 32, 'ashlar', T, None, 'ashlar', T); P = rect(0, 0, 9, 9); m.walls(P, 0.9, 6, 'ashlar', T); m.cornice(P, 5.8, 0.7, 0.5, T); m.cap(P, 6.4, 'ashlar', T); m.cyl(0, 0, 1.5, 6.4, 29, 16, 'ashlar', T, 1.25); m.lathe([(1.3, 29), (2.0, 30.6), (2.0, 31.4)], 12, 'ashlar', T); m.ball(0, 0, 32.2, 0.9, B); m.blob([((0, 0, 33), (0, 0, 35.6), 0.5), (0, 0, 36.6, 0.34), ((-0.4, 0.2, 35.4), (-2.0, 1.2, 37), 0.32, 0.14), ((0.4, 0.2, 35.4), (2.0, 1.2, 37), 0.32, 0.14), ((0.3, -0.2, 35.4), (1.0, -0.8, 36.8), 0.16)], 0.22, B, strip='metal', faces=300)
    for i in range(7): a = -PI / 2 + (i - 3) * 0.62; x, y = 7.4 * math.cos(a), 7.4 * math.sin(a); o = Mesh(); o.blob([((0, -0.9, 2.2), (0, 0.9, 2.3), 0.55), ((0, 0.9, 2.4), (0, 1.7, 3.6), 0.34), ((0, 1.7, 3.6), (0, 2.3, 3.2), 0.24), *[((q, y1, 2), (q, y1, 0.2), 0.16) for q in (-0.3, 0.3) for y1 in (-0.8, 0.8)], ((0, 0, 2.8), (0, 0.1, 4.0), 0.34), (0, 0.1, 4.6, 0.26)], 0.24, B, strip='metal', faces=190); m.add(o, (x, y, 0.9), a - PI / 2)
    for s in (-1, 1):          # a quarter ring of columns with kings between them
        n = 8; C = (s * 16, -6); R = 56; ang = lambda t: PI / 2 - s * (0.1 + t * 1.12); pt = lambda t, r: (C[0] * 0 + r * math.cos(ang(t)), -30 + r * math.sin(ang(t)))
        for i in range(n):
            x, y = pt(i / (n - 1), R); x2, y2 = pt(i / (n - 1), R + 5); m.cyl(x, y, 0.8, 3.4, 13, 10, 'ashlar', T, 0.68); m.cyl(x2, y2, 0.8, 3.4, 13, 10, 'ashlar', T, 0.68)
            if i < n - 1: xm, ym = pt((i + 0.5) / (n - 1), R + 2); m.box(xm, ym, 1.8, 1.8, 3.4, 5.4, 'ashlar', T); m.blob([((xm, ym, 5.4), (xm, ym, 8), 0.6), (xm, ym, 9, 0.38), ((xm + 0.5, ym, 7.6), (xm + 0.9, ym - 0.4, 6.4), 0.2)], 0.3, B, strip='metal', faces=110)
        for i in range(2 * n - 2):
            t0, t1 = i / (2 * n - 2) * 1.04 - 0.02, (i + 1) / (2 * n - 2) * 1.04 - 0.02; a, b, c, d = pt(t0, R - 1.4), pt(t1, R - 1.4), pt(t1, R + 6.4), pt(t0, R + 6.4); q = [a, b, c, d] if s < 0 else [b, a, d, c]; q = q if (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]) > 0 else q[::-1]; m.prism(q, 0, 3.4, 'ashlar', T, 'ashlar', T); m.prism(q, 13, 15.2, 'ashlar', T, 'ashlar', T); m.cap(q, 13, 'ashlar', (0.7, 0.68, 0.62), True)
        for t in (0, 1): x, y = pt(t, R + 2.4); m.box(x, y, 5.4, 6.4, 15.2, 16.4, 'ashlar', T); m.blob([((x - 1.4, y, 18), (x + 1.4, y, 18), 0.6), ((x, y, 18), (x, y, 20), 0.5), (x, y, 20.8, 0.34), ((x + 1.4, y, 18.2), (x + 2.4, y, 19.6), 0.34)], 0.3, B, strip='metal', faces=160)
    return m


def keleti():
    """Keleti station: the great glass fan between two pavilions, the hall behind it (front along -y)"""
    m = Mesh(); T = (1.12, 1.03, 0.88); RF = (0.8, 0.85, 0.88); n = 14; r = 21; zc = 13
    for i in range(n):
        a, b = PI * i / n, PI * (i + 1) / n; A, B = (r * math.cos(a), zc + r * math.sin(a)), (r * math.cos(b), zc + r * math.sin(b)); m.face([(A[0], -8, A[1]), (B[0], -8, B[1]), (0, -8, zc)][::-1], 'glass', [(i * 3, 1), (i * 3 + 3, 1), (i * 3 + 1.5, 0)][::-1], (0.95, 1.05, 1.1)); m.beam((0, -8.2, zc), (A[0], -8.2, A[1]), 0.5, 'metal', (0.4, 0.45, 0.42)); m.face([(A[0], -8, A[1]), (A[0], -8, 42), (B[0], -8, 42), (B[0], -8, B[1])][::-1] if False else [(B[0], -8, B[1]), (B[0], -8, 42), (A[0], -8, 42), (A[0], -8, A[1])][::-1], 'ashlar', None, T); m.beam((A[0] * 1.03, -8.4, zc + (A[1] - zc) * 1.03), (B[0] * 1.03, -8.4, zc + (B[1] - zc) * 1.03), 1.4, 'ashlar', T, 1.4)
        m.slope((A[0] * 1.06, -8, A[1] + 1.2), (A[0] * 1.06, 178, A[1] + 1.2), (B[0] * 1.06, 178, B[1] + 1.2), (B[0] * 1.06, -8, B[1] + 1.2), 'metal' if i % 3 else 'glass', RF)
    m.wall((-21, -8), (21, -8), 0, 13, 'arcade', T, 0, 2)
    for s in (-1, 1): P = rect(s * 25.5, -8, 9, 14); m.walls(P, 0, 13, 'arcade', T, 2); m.walls(P, 13, 38, 'palace', T, 4); m.cornice(P, 37.8, 1.3, 1.0, T); m.lathe([(5.4, 39), (4.8, 42), (2.0, 45), (0, 47)], 4, 'copper', (0.9, 0.8, 0.76), s * 25.5, -8, 0, PI / 4, False); Q = rect(s * 40, 82, 20, 190); m.walls(Q, 0, 6, 'arcade', T, 1); m.walls(Q, 6, 17, 'palace', T, 2); m.cornice(Q, 16.8, 1.2, 0.9, T); m.hip(s * 40, 82, 19, 189, 18, 5, 'copper', (0.9, 0.8, 0.76), 0.95, over=0, kw=0.3); K = rect(s * 41, -10, 24, 26); m.walls(K, 0, 6, 'arcade', T, 1); m.walls(K, 6, 21, 'palace', T, 3); m.cornice(K, 20.8, 1.3, 1.0, T); m.hip(s * 41, -10, 23, 25, 22, 8, 'copper', (0.9, 0.8, 0.76), 0.3, over=0, kw=0.3)
    m.box(0, -9.4, 34, 3, 42, 45, 'ashlar', T); m.face([(-14, -10.9, 45), (14, -10.9, 45), (0, -10.9, 51)], 'ashlar', [(0, 0), (28, 0), (14, 1)], T); m.blob([((-1.6, -9.6, 53), (1.6, -9.6, 53), 0.7), ((0, -9.6, 53), (0, -9.6, 56), 0.7), (0, -9.6, 57, 0.5), ((0.8, -9.6, 55.4), (2.2, -9.6, 57), 0.3)], 0.35, T, faces=220); m.box(0, -9.4, 6, 3, 47, 52, 'ashlar', T); return m


def market():
    """the Great Market Hall: brick, coloured tiles, two gate towers (front along -y)"""
    m = Mesh(); T = (1.25, 0.82, 0.6); W = (1.2, 1.12, 0.95); R = (1.05, 0.95, 0.6)
    for s in (-1, 1): a, b = ((s * 30, -75), (s * 30, 75)); a, b = (a, b) if s > 0 else (b, a); m.wall(a, b, 0, 5, 'arcade', T, 0, 1); m.wall(a, b, 5, 12, 'brickwin', T, 0, 2); m.wall(a, b, 12, 13, 'ashlar', W, 0, 1); m.slope(*([(31, -75, 13), (31, 75, 13), (12, 75, 20), (12, -75, 20)] if s > 0 else [(-31, 75, 13), (-31, -75, 13), (-12, -75, 20), (-12, 75, 20)]), 'tile', R); a, b = ((s * 12, -75), (s * 12, 75)); a, b = (a, b) if s > 0 else (b, a); m.wall(a, b, 20, 24, 'glass', (1.1, 1.1, 1.0), 0, 1)
    n = 5
    for s in (-1, 1):
        for k in range(n): c = [(0.8, 1.35, 0.7), (1.5, 1.15, 0.5), (1.2, 0.8, 0.6), (0.75, 1.2, 0.7), (1.5, 1.15, 0.5)][k]; A = lambda t: (s * 13 * (1 - t), 24 + 11 * t); (x0, z0), (x1, z1) = A(k / n), A((k + 1) / n); y0, y1 = (-76, 76) if s > 0 else (76, -76); m.slope((x0, y0, z0), (x0, y1, z0), (x1, y1, z1), (x1, y0, z1), 'tile', c)
    for e in (-1, 1): f = [(-30, e * 75), (30, e * 75)][::1 if e < 0 else -1]; m.wall(*f, 0, 14, 'brick', T); m.wall(*[(q[0] * 0.44, q[1]) for q in f], 14, 24, 'brick', T); m.face([(*[f[0][0] * 0.44, f[0][1]], 24), (*[f[1][0] * 0.44, f[1][1]], 24), (0, e * 75, 35.4)], 'brick', [(0, 0), (26, 0), (13, 1)], T); m.decal((0, e * 75, 23), (-e, 0, 0), (0, e, 0), 'rose', 12, 12, W, 0.12); m.decal((0, e * 75, 6), (-e, 0, 0), (0, e, 0), 'portal', 10, 11.6, W, 0.12); [m.box(q, e * 75.3, 2, 1.6, 0, 14, 'ashlar', W) for q in (-29, -20, 20, 29)]
    for x in (-15, 15): S = rect(x, -75, 7, 7); m.walls(S, 0, 26, 'brickwin', T, 6); [m.box(px, py, 1.2, 1.2, 0, 27, 'ashlar', W) for px, py in S]; m.cornice(S, 25.8, 0.9, 0.7, W); m.lathe([(4.6, 26.8), (2.6, 32), (0, 41)], 4, 'tile', (1.4, 1.2, 0.6), x, -75, 0, PI / 4, False)
    return m


def mol():
    """the MOL Campus: 143 m, a slab that grows out of its base in one curve"""
    m = Mesh(); G = (1.0, 1.1, 1.16); W = (1.25, 1.26, 1.26); n = 38
    def P(z): t = z / 143; w = 26 + 34 * math.exp(-t * 7.5); c = 14 * math.exp(-t * 7.5); return [(-15 + q * 0, c - w * 1.2) if False else p for q, p in enumerate([(-15, c - w), (-11, c - w - 5), (11, c - w - 5), (15, c - w), (15, c + w), (11, c + w + 5), (-11, c + w + 5), (-15, c + w)])]
    for i in range(n): m.loft(P(i * 3.75), i * 3.75, P((i + 1) * 3.75), (i + 1) * 3.75, 'glass', G, 1); m.walls(grow(P(i * 3.75), 0.35), i * 3.75, i * 3.75 + 0.55, 'white', W, 1)
    m.cap(P(142.5), 141, 'white', (0.22, 0.3, 0.16)); m.walls(grow(P(142.5), 0.3), 142, 146, 'glass', G, 1); m.prism([(-22, -90), (22, -90), (22, 90), (-22, 90)], 0, 18, 'glass', G, 'white', (0.22, 0.3, 0.16)); return m


MODELS = dict(parliament=parliament, chain=chain, palace=palace, matthias=matthias, basilica=basilica, erzsebet=erzsebet, szabadsag=szabadsag, margit=margit, citadel=citadel, arena=arena, heroes=heroes, keleti=keleti, market=market, mol=mol)
GROUND = dict(chain=-24, erzsebet=-24, szabadsag=-22, margit=-22, palace=-34, matthias=-12, citadel=-12)
VIEWS = dict(heroes=[(0.6, -1.2, 0.5)], keleti=[(0.7, -1.2, 0.45)], market=[(0.7, -1.2, 0.45)])
