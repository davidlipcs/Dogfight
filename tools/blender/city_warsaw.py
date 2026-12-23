"""Warsaw: the Palace of Culture and Science, the Royal Castle, the National Stadium, the Swietokrzyski bridge, Varso Tower, the opera."""
from city_lib import *

CREAM = (1.08, 0.99, 0.84)


def ribbed(m, P, z0, z1, strip, tint, every=4.5, d=0.9, w=1.1, top=1.2, rows=None):
    """a wall with stone ribs from the bottom to the top"""
    m.walls(P, z0, z1, strip, tint, rows); n = len(P)
    for i in range(n):
        a, b = P[i], P[(i + 1) % n]; L = math.dist(a, b); k = max(1, round(L / every)); u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
        for j in range(k + 1): t = L * j / k; m.box(a[0] + u[0] * t + u[1] * d * 0.3, a[1] + u[1] * t - u[0] * d * 0.3, w, d, z0, z1 + top, 'ashlar', tint, a=math.atan2(u[1], u[0]))
    return m


def attic(m, P, z, tint, h=2.6):
    """the Polish Renaissance crown: a parapet with small obelisks"""
    m.cornice(P, z, 1.2, 1.0, tint); m.parapet(P, z + 1.2, h, 0.6, tint, 'cornice'); n = len(P)
    for i in range(n):
        a, b = P[i], P[(i + 1) % n]; k = max(1, round(math.dist(a, b) / 6.5))
        for j in range(k): t = j / k; m.lathe([(0.75, z + 1.2 + h), (0.5, z + 2.0 + h), (0, z + 1.2 + h + 3.4)], 4, 'ashlar', tint, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0, PI / 4, False)
    return m


def culture():
    m = Mesh(); T = CREAM; m.prism(rect(0, 0, 190, 160), -3, 0.5, 'ashlar', (0.95, 0.88, 0.76), 'ashlar', (0.85, 0.8, 0.72))
    # the low halls round the tower: theatre, museum, congress hall (round)
    for s in (-1, 1):
        for x in (-1, 1):
            P = rect(x * 62, s * 46, 44, 46); m.walls(P, 0, 7, 'arcade', T, 1); ribbed(m, P, 7, 26, 'palace', T, 5.5, rows=3); attic(m, P, 26, T); m.cap(P, 27, 'roof'); Q = rect(x * 62, s * 46, 24, 26); ribbed(m, Q, 27, 42, 'palace', T, 5, rows=2); attic(m, Q, 42, T, 2); m.cap(Q, 43, 'roof'); O = ngon(8, 7, x * 62, s * 46, PI / 8); m.walls(O, 43, 50, 'arcade', T, 1); m.cornice(O, 49.8, 0.8, 0.6, T); m.lathe([(6.6, 51), (3, 55), (0.6, 58), (0, 64)], 8, 'copper', WHITE, x * 62, s * 46, smooth=False)
        P = rect(0, s * 44, 82, 34); m.walls(P, 0, 7, 'arcade', T, 1); ribbed(m, P, 7, 21, 'palace', T, 5.5, rows=2); attic(m, P, 21, T, 2); m.cap(P, 22, 'roof'); P = rect(s * 48, 0, 34, 56); m.walls(P, 0, 7, 'arcade', T, 1); ribbed(m, P, 7, 21, 'palace', T, 5.5, rows=2); attic(m, P, 21, T, 2); m.cap(P, 22, 'roof')
        for i in range(8): m.cyl(s * 67.5, -17.5 + i * 5, 1.2, 0.5, 18, 10, 'ashlar', T, 1.0)
        m.prism(rect(s * 67, 0, 6, 44), 18, 21, 'ashlar', T, 'ashlar', T)
    m.cyl(-92, 0, 30, 0, 20, 28, 'arcade', T); m.cornice(ngon(28, 30, -92, 0, PI / 28), 19.6, 1.2, 1, T); m.lathe([(29, 21), (24, 25), (14, 28), (0, 29.5)], 28, 'copper', WHITE, -92, 0)
    # the tower: three setbacks, buttressed corners, the clock storey, the crown and the spire
    for w, z0, z1, e in ((62, 0, 62, 4.8), (50, 62, 122, 4.6), (42, 122, 146, 4.4)):
        P = rect(0, 0, w, w); ribbed(m, P, z0, z1, 'office', T, e); attic(m, P, z1, T, 3); m.cap(P, z1 + 1, 'roof')
        for sx in (-1, 1):
            for sy in (-1, 1): x, y = sx * (w / 2 - 3.6), sy * (w / 2 - 3.6); R = rect(x, y, 9.6, 9.6); ribbed(m, R, z0, z1 + 5, 'office', T, 4.8); m.cornice(R, z1 + 5.6, 0.9, 0.7, T); m.cap(R, z1 + 5.6, 'ashlar', T); [m.pinnacle(px, py, z1 + 6.4, 4.4, 1.1, T, crockets=False) for px, py in R]; m.lathe([(3.4, z1 + 6.4), (2.6, z1 + 10), (0, z1 + 15)], 8, 'ashlar', T, x, y, smooth=False)
    P = rect(0, 0, 27, 27); ribbed(m, P, 146, 168, 'tower', T, 4.5, rows=3); m.cornice(P, 168, 1.3, 1.0, T); m.cap(P, 169, 'roof')
    for a in range(4): c, s = math.cos(a * PI / 2), math.sin(a * PI / 2); m.decal((c * 14.2, s * 14.2, 159.5), (-s, c, 0), (c, s, 0), 'clock', 8.4, 8.4, WHITE, 0.2)
    P = rect(0, 0, 21, 21); m.walls(P, 169, 180, 'arcade', T, 1); attic(m, P, 180, T, 2); [m.pinnacle(px, py, 183, 7, 1.6, T, crockets=False) for px, py in P]; O = ngon(8, 7.4, 0, 0, PI / 8); m.walls(O, 181, 190, 'tower', T, 1); m.cornice(O, 189.8, 0.8, 0.6, T); m.lathe([(7.2, 190.6), (4.6, 196), (2.6, 202), (1.4, 214), (0.6, 226), (0, 237)], 8, 'copper', (1.3, 1.1, 0.8), 0, 0, smooth=False); [m.lathe([(r, z), (r * 1.1, z + 0.7), (r, z + 1.4)], 8, 'metal', (1.2, 1.0, 0.6)) for r, z in ((3.4, 201), (2.0, 213))]; return m


def zamek():
    m = Mesh(); T = (1.05, 0.62, 0.5); S = (1.05, 0.98, 0.86); R = (1.0, 0.95, 0.95)
    def wing(x, y, w, l, al):
        P = rect(x, y, w, l); m.walls(P, 0, 5, 'palace', T, 1); m.walls(P, 5, 10, 'palace', T, 1); m.walls(P, 10, 14, 'flat', T, 1); m.cornice(P, 13.9, 0.9, 0.7, S); m.hip(x, y, w, l, 14.8, 7.5, 'tile', R, 0.92, over=0.2, along=al)
        for px, py in P: m.box(px, py, 1.4, 1.4, 0, 14, 'ashlar', S)
    wing(-38, 0, 14, 88, 'y'); wing(38, 0, 14, 88, 'y'); wing(0, 37, 90, 14, 'x'); wing(0, -37, 90, 14, 'x'); m.cap(rect(0, 0, 62, 60), 0.2, 'ashlar', (0.8, 0.75, 0.68))
    # Sigismund's clock tower, two corner towers, the terrace over the Vistula
    x = -45; P = rect(x, 0, 12, 12); m.walls(P, 0, 30, 'brick', (1.2, 0.9, 0.8)); [m.box(px, py, 1.5, 1.5, 0, 38, 'ashlar', S) for px, py in P]; m.walls(P, 30, 38, 'arcade', T, 1); m.cornice(P, 37.8, 1.0, 0.8, S); [m.decal((x + c * 6, s * 6, 28.4), (-s, c, 0), (c, s, 0), 'clock', 5, 5, WHITE, 0.1) for c, s in ((-1, 0), (1, 0), (0, 1), (0, -1))]; m.lathe([(7.6, 38.8), (6.4, 42), (3.0, 44), (2.6, 48), (3.4, 49), (1.4, 52), (0.5, 55), (0, 60)], 8, 'copper', (0.8, 0.95, 0.95), x, 0, smooth=False); [m.lathe([(1.1, 38.6), (0.8, 41), (0, 45)], 6, 'copper', (0.8, 0.95, 0.95), px, py, smooth=False) for px, py in P]
    for x, y in ((-40, 40), (-40, -40), (40, 40), (40, -40)): P = rect(x, y, 11, 11); m.walls(P, 0, 19, 'brickwin', (1.1, 0.8, 0.7), 5); m.cornice(P, 18.8, 0.8, 0.6, S); m.lathe([(7.2, 19.6), (5.8, 22), (2.4, 24), (2.0, 27), (0.8, 29.4), (0, 34)], 8, 'copper', (0.8, 0.95, 0.95), x, y, smooth=False)
    m.prism([(46, -60), (84, -52), (84, 52), (46, 60)], -16, -0.3, 'arcade', (1.0, 0.7, 0.58), 'ashlar', (0.6, 0.7, 0.45)); m.cyl(-86, 0, 2.8, 0, 2, 12, 'ashlar', S); m.cyl(-86, 0, 1.0, 2, 19, 12, 'ashlar', S, 0.85); m.blob([((-86, 0, 19.6), (-86, 0, 21.4), 0.5), (-86, 0, 22.1, 0.34), ((-86, 0.3, 21), (-86, 1.2, 22), 0.2)], 0.24, (0.5, 0.6, 0.5), strip='metal', faces=160); m.beam((-86, 1.2, 19.4), (-86, 1.2, 23.6), 0.12, 'metal', (1, 0.8, 0.4)); return m


def narodowy():
    m = Mesh(); A, B, n = 116, 138, 72; E = lambda k, d, nn=n: ((A + d) * math.cos(2 * PI * k / nn), (B + d) * math.sin(2 * PI * k / nn)); W = (1.2, 1.2, 1.18); RED = (1.05, 0.3, 0.26)
    for k in range(n):
        m.wall(E(k, 0), E(k + 1, 0), -2, 5, 'shop', (1, 1, 1), k, 1); m.wall(E(k, 1), E(k + 1, 1), 5, 12, 'office', (0.9, 0.9, 0.9), k, 2)
        # the basket: overlapping silver and red panels
        for i, (z, d) in enumerate(((10, 4), (17.5, 6.4), (25, 8.4), (32.5, 10))): c = RED if (k + i * 2) % 5 < 2 else W; m.face([(*E(k + 0.04, d), z), (*E(k + 0.96, d), z), (*E(k + 0.96, d + 2.0), z + 7.2), (*E(k + 0.04, d + 2.0), z + 7.2)], 'metal', [(k * 3, 0.05), (k * 3 + 8, 0.05), (k * 3 + 8, 0.95), (k * 3, 0.95)], c)
        m.face([(*E(k, 12), 40), (*E(k + 1, 12), 40), (*E(k + 1, -20), 44), (*E(k, -20), 44)], 'metal', [(k * 9, 0.1), (k * 9 + 9, 0.1), (k * 9 + 6, 0.9), (k * 9 + 3, 0.9)], W); m.face([(*E(k + 1, 10), 39), (*E(k, 10), 39), (*E(k, -20), 43), (*E(k + 1, -20), 43)], 'metal', None, (0.6, 0.6, 0.62)); m.face([(*E(k, -20), 44), (*E(k + 1, -20), 44), (*E(k + 1, -74), 40), (*E(k, -74), 40)], 'white', None, (0.95, 0.97, 1.0) if k % 2 else (0.88, 0.9, 0.94))
        for r0, z0, r1, z1, c in ((-10, 34, -34, 20, W), (-35, 17, -60, 4, RED)): m.face([(*E(k, r1), z1), (*E(k + 1, r1), z1), (*E(k + 1, r0), z0), (*E(k, r0), z0)], 'metal', [(k * 7, 0.05), (k * 7 + 7, 0.05), (k * 7 + 7, 0.95), (k * 7, 0.95)], c if k % 6 else W)
        if k % 2 == 0: m.beam((*E(k, 12), 40), (*E(k, 3), 54), 1.1, 'metal', W); m.beam((*E(k, 3), 54), (*E(k, -72), 41), 0.3, 'metal', W); m.beam((*E(k, 14), 38), (*E(k, 6), -2), 1.0, 'metal', W); m.beam((*E(k, 3), 54), (*E(k + 1, 12), 40), 0.35, 'metal', W)
        m.beam((*E(k, 12.4), 40), (*E(k + 1, 12.4), 40), 1.2, 'metal', W)
    m.lathe([(0.2, 32), (1.6, 40), (1.6, 48), (0.2, 80)], 8, 'metal', W); [m.beam((*E(k * 4, -74), 40), (0, 0, 70), 0.25, 'metal', W) for k in range(18)]; m.face([(-44, -64, 1.4), (44, -64, 1.4), (44, 64, 1.4), (-44, 64, 1.4)], 'white', None, (0.36, 0.58, 0.27)); return m


def swieto():
    m = Mesh(); C = (1.2, 1.2, 1.18); m.beam((0, -224, -0.3), (0, 224, -0.3), 22, 'road', WHITE, 0.6)
    for x in (-13.5, 13.5): m.beam((x, -224, -0.1), (x, 224, -0.1), 4, 'ashlar', (0.85, 0.85, 0.85), 0.5); m.lattice((x * 1.12, -223, 0), (x * 1.12, -223, 1.2), (x * 1.12, 223, 1.2), (x * 1.12, 223, 0), 90, 0.12, C, 0.06)
    for x in (-15, 15): m.beam((x, -224, -1.2), (x, 224, -1.2), 0.6, 'metal', C, 2.2)
    y = 60; m.prism([(-22, y - 8), (22, y - 8), (27, y), (22, y + 8), (-22, y + 8), (-27, y)], -20, -4, 'ashlar', (0.86, 0.84, 0.78), 'ashlar')
    for x in (-1, 1): m.beam((x * 17, y, -5), (x * 13, y, 24), 4.2, 'metal', C, 5.0); m.beam((x * 13, y, 23), (x * 1.6, y, 60), 3.6, 'metal', C, 4.6)
    m.box(0, y, 5.6, 4.4, 58, 86, 'metal', C); m.box(0, y, 26, 3.4, 20, 23, 'metal', C); m.box(0, y, 34, 4, -4.4, -2, 'metal', C)
    for x in (-13, 13):
        for i in range(1, 13): [m.beam((x * 0.12, y, 84 - i * 1.5), (x * 1.06, y + s * i * 12.6, 0.4), 0.28, 'metal', (1.25, 1.25, 1.2)) for s in (-1, 1) if y + s * i * 12.6 < 222]
    for yy in (-190, -120, -50, 150, 205): [m.lathe([(2.4, -20), (1.9, -2.6)], 10, 'ashlar', (0.85, 0.83, 0.78), x, yy) for x in (-9, 9)]
    return m


def varso():
    m = Mesh(); G = (0.95, 1.05, 1.12); P = rect(0, 0, 44, 44); m.prism(rect(-10, 24, 84, 100), 0, 24, 'glass', (0.9, 1, 1.05), 'roof'); m.walls(P, 24, 180, 'glass', G)
    for i in range(6): a = rect(0, 0, 44, 44)[i % 4]; m.box(a[0], a[1], 1.4, 1.4, 0, 180, 'metal', (0.4, 0.42, 0.46))
    m.cap(P, 180, 'roof'); P = rect(-5, 0, 32, 38); m.walls(P, 180, 214, 'glass', G); m.cap(P, 214, 'roof'); P = rect(-7, 0, 24, 30); m.walls(P, 214, 230, 'glass', G); m.cap(P, 230, 'roof'); m.lattice((-16, -9, 230), (-16, -9, 244), (2, -9, 244), (2, -9, 230), 4, 0.6, (0.8, 0.8, 0.85)); m.lattice((-16, 9, 230), (-16, 9, 244), (2, 9, 244), (2, 9, 230), 4, 0.6, (0.8, 0.8, 0.85)); m.cyl(-14, 0, 1.6, 230, 310, 6, 'metal', (1.1, 1.1, 1.12), 0.3)
    for s in (-1, 1): m.beam((-22.4, s * 22.4, 24), (22.4, s * 22.4, 180), 0.8, 'metal', (0.4, 0.42, 0.46)); m.beam((22.4, s * 22.4, 24), (-22.4, s * 22.4, 180), 0.8, 'metal', (0.4, 0.42, 0.46))
    return m


def opera():
    """the Grand Theatre: a long neoclassical front with columns and a quadriga"""
    m = Mesh(); T = (1.12, 1.06, 0.94); P = rect(0, 0, 60, 178); m.walls(P, 0, 7, 'arcade', T, 1); m.walls(P, 7, 19, 'palace', T, 2); m.cornice(P, 18.8, 1.3, 1.0, T); m.parapet(P, 20, 1.4, 0.5, T); m.hip(0, 0, 57, 174, 20, 5, 'copper', (0.95, 0.82, 0.78), 0.8, over=0, kw=0.4); P = rect(6, 0, 44, 66); m.walls(P, 19, 34, 'palace', T, 2); m.cornice(P, 33.8, 1.3, 1.0, T); m.gable(6, 0, 44, 66, 35, 8, 'ashlar', T, 'copper', (0.95, 0.82, 0.78), along='x', over=0.6)
    Q = rect(-33, 0, 9, 58); m.walls(Q, 0, 7, 'arcade', T, 1); m.prism(Q, 18, 20, 'ashlar', T, 'ashlar', T); m.cornice(Q, 19.6, 1.2, 0.9, T); [m.cyl(-36, -27 + i * 6, 1.0, 7, 18, 10, 'ashlar', T, 0.82) for i in range(10)]; m.gable(-33, 0, 9, 58, 21, 6.4, 'ashlar', T, 'copper', (0.95, 0.82, 0.78), along='x', over=0.4)
    for y in (-3, -1, 1, 3): m.blob([((-35, y, 28.8), (-33, y, 28.8), 0.42), ((-35, y, 29), (-36, y, 30.2), 0.26), *[((-35 + a, y, 28.6), (-35 + a, y, 27.4), 0.14) for a in (0, 2)]], 0.26, (0.55, 0.62, 0.52), strip='metal', faces=110)
    return m


MODELS = dict(culture=culture, zamek=zamek, narodowy=narodowy, swieto=swieto, varso=varso, opera=opera)
GROUND = dict(swieto=-20, zamek=-10)
VIEWS = dict(zamek=[(-1, -1.1, 0.5)], opera=[(-1, -0.8, 0.4)])
