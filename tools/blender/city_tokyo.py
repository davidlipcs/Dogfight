"""Tokyo: Tokyo Tower, Skytree, the Rainbow Bridge, Tokyo Station, the Diet, the Metropolitan Government towers, Senso-ji."""
from city_lib import *
from city_taipei import curved

OR, WH = (1.45, 0.46, 0.2), (1.3, 1.3, 1.28)


def tokyotower():
    m = Mesh(); R = lambda z: 40 * max(0.0, 1 - min(z, 250) / 262) ** 1.75 + 2.3; W = lambda z: max(3.0, 13 - z * 0.075); Z = [0, 13, 26, 39, 52, 65, 78, 91, 104, 117, 130, 145]; col = lambda z: OR if z < 78 or int((z - 78) / 26) % 2 else WH
    P = rect(0, 0, 74, 52); m.walls(P, 0, 5, 'shop', WHITE, 1); m.walls(P, 5, 19, 'office', (1.0, 0.8, 0.7), 4); m.cap(P, 19, 'roof')
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.box(sx * 41, sy * 41, 11, 11, -2, 3, 'ashlar')
            for z0, z1 in zip(Z, Z[1:]):
                o0, o1 = R(z0) + 1, R(z1) + 1; i0, i1 = max(0.2, o0 - W(z0)), max(0.2, o1 - W(z1)); A = [(sx * o0, sy * o0, z0), (sx * i0, sy * o0, z0), (sx * i0, sy * i0, z0), (sx * o0, sy * i0, z0)]; B = [(sx * o1, sy * o1, z1), (sx * i1, sy * o1, z1), (sx * i1, sy * i1, z1), (sx * o1, sy * i1, z1)]; c = col(z0)
                for k in range(4): n = (k + 1) % 4; m.beam(A[k], B[k], 1.3, 'metal', c); m.beam(A[k], B[n], 0.55, 'metal', c); m.beam(A[n], B[k], 0.55, 'metal', c); m.beam(B[k], B[n], 0.7, 'metal', c, 1.0)
    for z in (39, 65, 91): r = R(z); [m.beam((c * r - s * -r, s * r + c * -r, z), (c * r - s * r, s * r + c * r, z), 1.0, 'metal', col(z), 1.8) for c, s in ((1, 0), (0, 1), (-1, 0), (0, -1))]
    for i in range(10): a, b = PI * i / 10, PI * (i + 1) / 10; [m.beam((c * R(12) - s * -27 * math.cos(a), s * R(12) + c * -27 * math.cos(a), 19 + 17 * math.sin(a)), (c * R(12) - s * -27 * math.cos(b), s * R(12) + c * -27 * math.cos(b), 19 + 17 * math.sin(b)), 0.8, 'metal', OR, 1.2) for c, s in ((1, 0), (0, 1), (-1, 0), (0, -1))]
    P = rect(0, 0, 27, 27); m.walls(grow(P, -1.6), 143, 146, 'metal', WH, 1); m.walls(P, 146, 154, 'glass', (1.1, 1.15, 1.2), 2); m.walls(grow(P, 0.4), 154, 156, 'metal', WH, 1); m.cap(P, 146, 'metal', WH, True); m.cap(P, 156, 'metal', (0.9, 0.9, 0.9)); Z = [156, 168, 180, 192, 204, 216, 228, 240, 250]
    for z0, z1 in zip(Z, Z[1:]):
        a, b = R(z0), R(z1); c = OR if int((z0 - 156) / 24) % 2 == 0 else WH; A, B = rect(0, 0, 2 * a, 2 * a), rect(0, 0, 2 * b, 2 * b); [(m.beam((*A[k], z0), (*B[k], z1), 0.95, 'metal', c), m.beam((*A[k], z0), (*B[(k + 1) % 4], z1), 0.4, 'metal', c), m.beam((*A[(k + 1) % 4], z0), (*B[k], z1), 0.4, 'metal', c), m.beam((*B[k], z1), (*B[(k + 1) % 4], z1), 0.5, 'metal', c)) for k in range(4)]; m.box(0, 0, 1.8, 1.8, z0, z1, 'metal', c)
    m.lathe([(4.2, 247), (6.4, 249.4), (6.4, 253), (5.0, 254.6)], 12, 'glass', WH, smooth=False); m.cap(ngon(12, 5, 0, 0, PI / 12), 254.6, 'metal', WH); z = 254.6
    for i, (r, h) in enumerate(((2.0, 16), (1.6, 16), (1.2, 16), (0.8, 16), (0.4, 14.4))): m.cyl(0, 0, r, z, z + h, 8, 'metal', OR if i % 2 == 0 else WH, r * 0.86); z += h
    return m


def skytree():
    m = Mesh(); C = (1.12, 1.2, 1.26); n = 12
    def P(z, k, w=1.0):
        t = min(1, z / 300); a = 2 * PI * k / n + PI / 2; tri = 1 / max(math.cos(((a - PI / 2 + PI / 3) % (2 * PI / 3)) - PI / 3) * 0.0 + math.cos(((a - PI / 2) % (2 * PI / 3)) - PI / 3), 0.5); r = 27.0 * (1 - z / 640) ** 1.1 * 1.0 + 3.0; q = 1 + (tri * 0.68 - 1) * (1 - t) ** 1.5 * 0.9; return (r * q * w * math.cos(a), r * q * w * math.sin(a), z)
    Z = [0, 12, 25, 38, 51, 64, 77, 90, 103, 116, 129, 142, 155, 168, 181, 194, 207, 220, 233, 246, 259, 272, 285, 298, 311, 324, 340]
    m.prism(ngon(24, 46), -1, 14, 'shop', (0.9, 0.95, 1), 'roof', rows=3)
    for i, (a, b) in enumerate(zip(Z, Z[1:])):
        for k in range(n): m.beam(P(a, k), P(b, k), 1.5, 'metal', C); m.beam(P(a, k), P(b, k + 1), 0.75, 'metal', C); m.beam(P(a, k + 1), P(b, k), 0.75, 'metal', C); m.beam(P(b, k), P(b, k + 1), 0.8, 'metal', C)
    m.cyl(0, 0, 5.6, 0, 440, 12, 'metal', (0.8, 0.88, 0.94)); m.lathe([(13, 336), (23, 345), (24.4, 350), (24.4, 356), (23, 358), (21.6, 364), (14, 366)], 32, 'glass', (1.1, 1.2, 1.3), bay=True); m.cap(ngon(32, 14, 0, 0, PI / 32), 366, 'metal', C); Z = [366, 380, 394, 408, 422, 436]; r = 9.6
    for a, b in zip(Z, Z[1:]):
        for k in range(8): f = lambda z, q: (r * math.cos(q * PI / 4), r * math.sin(q * PI / 4), z); m.beam(f(a, k), f(b, k), 1.1, 'metal', C); m.beam(f(a, k), f(b, k + 1), 0.6, 'metal', C); m.beam(f(a, k + 1), f(b, k), 0.6, 'metal', C); m.beam(f(b, k), f(b, k + 1), 0.6, 'metal', C)
    m.lathe([(9.6, 434), (15.4, 442), (16, 447), (15.4, 454), (10, 460), (6, 463)], 24, 'glass', (1.1, 1.2, 1.3)); m.cyl(0, 0, 5.2, 460, 497, 12, 'metal', WH); [m.lathe([(5.2, z), (6.3, z + 0.8), (5.2, z + 1.6)], 12, 'metal', C) for z in range(466, 497, 6)]; m.cyl(0, 0, 3.9, 497, 570, 10, 'metal', C, 2.6); m.cyl(0, 0, 2.2, 570, 634, 8, 'metal', WH, 0.8); return m


def rainbow():
    m = Mesh(); C = (1.25, 1.26, 1.26); M, S, H = 570, 114, 74; L = M + 2 * S
    m.beam((0, -L / 2 - 90, 0), (0, L / 2 + 90, 0), 22, 'road', WHITE, 0.7); m.beam((0, -L / 2 - 90, -8.4), (0, L / 2 + 90, -8.4), 20, 'road', (0.8, 0.8, 0.8), 0.7)
    for x in (-13, 13): m.lattice((x, -L / 2 - 90, -9), (x, -L / 2 - 90, 0), (x, L / 2 + 90, 0), (x, L / 2 + 90, -9), 70, 1.3, C, 0.7, x=False); m.beam((x, -L / 2 - 90, 1), (x, L / 2 + 90, 1), 0.2, 'metal', C, 1.2)
    f = lambda y: (4 + (H - 4) * (abs(y) / (M / 2)) ** 2) if abs(y) <= M / 2 else 1 + (H - 1) * (L / 2 - abs(y)) / S
    for s in (-1, 1):
        y = s * M / 2; m.prism(rect(0, y, 56, 34), -54, -46, 'ashlar', (0.86, 0.86, 0.84), 'ashlar')
        for x in (-1, 1):
            Q = [(-47, 17.4, 9), (-9, 16.4, 8), (0, 15.6, 7.4), (40, 14.6, 6.4), (H + 2, 14.0, 5.6)]
            for (z0, x0, w0), (z1, x1, w1) in zip(Q, Q[1:]): m.loft(rect(x * x0, y, w0 * 0.72, w0), z0, rect(x * x1, y, w1 * 0.72, w1), z1, 'metal', C)
            m.box(x * 14, y, 6, 7.6, H + 1, H + 5, 'metal', C)
        m.box(0, y, 26, 5, H - 9, H - 2, 'metal', C); m.box(0, y, 30, 6, -15, -10, 'metal', C); m.box(0, y, 27, 4.4, 30, 34, 'metal', C) if False else None; Y = s * (L / 2 + 14); m.prism(rect(0, Y, 40, 44), -54, -10, 'ashlar', (0.9, 0.9, 0.88), 'ashlar'); [m.box(x, s * (L / 2 + 76), 5, 6, -54, -9, 'ashlar', (0.9, 0.9, 0.88)) for x in (-9, 9)]
    for x in (-13.6, 13.6): m.cable(lambda y: (x, y, f(y)), -L / 2, L / 2, 74, 1.2, C); [m.beam((x, -L / 2 + i * 10.4, 0), (x, -L / 2 + i * 10.4, f(-L / 2 + i * 10.4)), 0.22, 'metal', C) for i in range(1, 77)]
    return m


def station():
    m = Mesh(); T = (1.3, 0.72, 0.56); W = (1.2, 1.16, 1.08); S = (0.95, 1.0, 1.08)
    def body(P, n, z=0.0):
        for i in range(n): m.walls(P, z + i * 5, z + i * 5 + 4.4, 'brickwin', T, 1); m.walls(grow(P, 0.14), z + i * 5 + 4.4, z + i * 5 + 5, 'ashlar', W, 1)
        m.cornice(P, z + n * 5, 1.0, 0.8, W); return z + n * 5 + 1
    z = body(rect(0, 0, 20, 320), 3); m.hip(0, 0, 20, 320, z, 7.5, 'slate', S, 0.98, over=0.2, kw=0.3)
    for i in range(24): y = -138 + i * 12; [(m.box(s * 8.6, y, 3.4, 3.2, z, z + 3.2, 'brickwin', T), m.lathe([(2.6, z + 3.2), (0, z + 6.4)], 4, 'slate', S, s * 8.6, y, 0, PI / 4, False)) for s in (-1, 1)]
    for s in (-1, 1):
        y = s * 128; O = ngon(8, 21, 0, y, PI / 8); zz = body(O, 4); m.walls(ngon(8, 17, 0, y, PI / 8), zz, zz + 4, 'tower', W, 1); m.lathe([(18, zz + 3), (17.4, zz + 7), (14.4, zz + 12), (9, zz + 16), (4, zz + 18)], 8, 'slate', S, 0, y, smooth=False); m.cyl(0, y, 3.4, zz + 17.6, zz + 22, 8, 'arcade', W, smooth=False); m.lathe([(3.8, zz + 22), (2.4, zz + 24.4), (0.4, zz + 26), (0, zz + 30)], 8, 'copper', WHITE, 0, y, smooth=False)
        for k in range(8): a = PI / 8 + k * PI / 4; x1, y1 = 21 * math.cos(a), y + 21 * math.sin(a); m.box(x1, y1, 4.4, 4.4, 0, 24, 'brickwin', T, a=a); m.lathe([(3.2, 24), (2.4, 26), (1.0, 28), (0, 31)], 8, 'copper', WHITE, x1, y1, smooth=False)
    P = rect(-2, 0, 28, 44); z = body(P, 4); m.hip(-2, 0, 28, 44, z, 10, 'slate', S, 0.4, over=0.2, kw=0.3); [(m.box(-14, y, 6, 6, 0, 26, 'brickwin', T), m.lathe([(4.6, 26), (3.4, 29), (0.8, 32), (0, 36)], 8, 'copper', WHITE, -14, y, smooth=False)) for y in (-19, 19)]; m.decal((-16.2, 0, 6), (0, -1, 0), (-1, 0, 0), 'portal', 9, 11, W); m.cap(rect(48, 0, 74, 330), 7, 'metal', (0.8, 0.8, 0.82)); [m.box(16 + i * 10.6, 0, 7.6, 320, 5.6, 6.6, 'metal', (0.9, 0.9, 0.92)) for i in range(7)]; return m


def diet():
    m = Mesh(); T = (1.1, 1.04, 0.94); P = rect(0, 0, 54, 206); m.walls(P, 0, 5, 'ashlar', T); m.walls(P, 5, 17, 'palace', T, 2); m.cornice(P, 16.8, 1.4, 1.1, T); m.parapet(P, 18.2, 1.6, 0.5, T); m.cap(P, 18, 'ashlar', (0.85, 0.82, 0.76))
    for s in (-1, 1): Q = rect(0, s * 78, 66, 46); m.walls(Q, 0, 5, 'ashlar', T); m.walls(Q, 5, 20, 'palace', T, 3); m.cornice(Q, 19.8, 1.4, 1.1, T); m.cap(Q, 21, 'ashlar', (0.85, 0.82, 0.76)); m.hip(0, s * 78, 34, 24, 21, 4, 'copper', (0.9, 0.85, 0.82), 0.6, over=0)
    P = rect(0, 0, 40, 40); m.walls(P, 17, 32, 'palace', T, 3); m.cornice(P, 31.8, 1.4, 1.1, T); P = rect(0, 0, 30, 30); m.walls(P, 33, 44, 'arcade', T, 1); [m.cyl(c * 15.6 - s * q, s * 15.6 + c * q, 0.9, 33, 43.6, 8, 'ashlar', T) for c, s in ((1, 0), (0, 1), (-1, 0), (0, -1)) for q in (-11, -6.6, -2.2, 2.2, 6.6, 11)]; m.cornice(P, 43.8, 1.3, 1.0, T)
    for i in range(9): w = 27 - i * 2.6; m.box(0, 0, w, w, 45 + i * 1.7, 46.8 + i * 1.7, 'ashlar', T)
    m.walls(rect(0, 0, 5, 5), 60, 63.4, 'arcade', T, 1); m.lathe([(3.6, 63.4), (0, 67)], 4, 'ashlar', T, 0, 0, 0, PI / 4, False); [m.cyl(-31, -15 + i * 6, 1.1, 0, 19, 10, 'ashlar', T) for i in range(6)]; m.prism(rect(-29.6, 0, 6, 38), 19, 22, 'ashlar', T, 'ashlar', T); return m


def metro():
    m = Mesh(); T = (0.92, 0.92, 0.95); P = rect(0, 0, 44, 108); m.walls(P, 0, 8, 'shop', T, 2); m.walls(P, 8, 132, 'office', T); m.cap(P, 132, 'roof'); m.prism(rect(-30, 0, 24, 128), 0, 34, 'office', T, 'roof')
    for s in (-1, 1):
        x, y = 0, s * 33; P = rect(x, y, 32, 32); m.walls(P, 132, 200, 'office', T); m.cap(P, 200, 'roof'); O = rect(x, y, 32, 32, PI / 4); m.walls(O, 192, 236, 'office', (0.98, 0.98, 1.0)); m.cap(O, 236, 'roof'); m.parapet(O, 236, 3, 0.8, T); [m.box(px, py, 7, 7, 132, 226, 'office', T) for px, py in P]; m.lathe([(7, 236), (7, 241), (3, 243)], 12, 'metal', T, x, y); m.cyl(x, y, 0.5, 243, 262, 6, 'metal', WH, 0.15); [m.beam((c * 23 + x, d * 23 + y, 218), (c * 24.5 + x, d * 24.5 + y, 218), 6, 'metal', WH, 6) for c, d in ((1, 0), (0, 1), (-1, 0), (0, -1))]
    m.box(-22.4, 0, 1.4, 24, 20, 128, 'glass', (0.7, 0.8, 0.95)); m.box(22.4, 0, 1.4, 24, 20, 128, 'glass', (0.7, 0.8, 0.95)); return m


def sensoji():
    m = Mesh(); R = (1.3, 0.36, 0.24); G = (0.85, 0.95, 1.0); m.prism(rect(0, 40, 44, 42), 0, 2.4, 'ashlar', WHITE, 'ashlar'); P = rect(0, 40, 34, 32); m.walls(P, 2.4, 10.5, 'shop', R, 1); [m.cyl(-17 + i * 4.86, 40 + s * 17.6, 0.45, 2.4, 10.5, 6, 'metal', R) for i in range(8) for s in (-1, 1)]; curved(m, 0, 40, 36, 34, 10.8, 18, G, 'metal', 0.5, 4.4, 'x', 2.2, ridge=(0.9, 0.9, 0.95))
    x, y = -46, 6          # the five storied pagoda, 53 m
    for i in range(5): w = 12 - i * 0.9; z = 5 + i * 7; m.walls(rect(x, y, w, w), z, z + 4.6, 'shop', R, 1); curved(m, x, y, w, w, z + 4.6, 2.6 if i < 4 else 5, G, 'metal', 0.0, 3.4, 'y', 1.2, 0.36 if i < 4 else 0.0, ridge=(0.9, 0.9, 0.95))
    m.prism(rect(x, y, 26, 26), 0, 5, 'arcade', (1.1, 0.9, 0.8), 'ashlar'); m.cyl(x, y, 0.4, 41, 53, 6, 'metal', (1.3, 1.0, 0.5), 0.1); [m.lathe([(1.4, 44 + k * 0.9), (1.5, 44.2 + k * 0.9), (1.4, 44.4 + k * 0.9)], 8, 'metal', (1.3, 1.0, 0.5), x, y) for k in range(8)]
    P = rect(0, -62, 21, 8); m.walls(P, 0, 9, 'shop', R, 1); [m.cyl(-10 + i * 5, -62 + s * 4.4, 0.6, 0, 9, 8, 'metal', R) for i in range(5) for s in (-1, 1)]; curved(m, 0, -62, 9, 22, 9, 2.4, G, 'metal', 0.8, 2.2, 'x', 1.0, 0.5); m.walls(rect(0, -62, 18, 6), 11, 14.4, 'shop', R, 1); curved(m, 0, -62, 8, 20, 14.4, 7, G, 'metal', 0.6, 3, 'x', 1.4); [m.box(s * 8, 26 - 70 + i * 8, 5, 7, 0, 4, 'shop', (1.2, 0.7, 0.5)) for s in (-1, 1) for i in range(6)]; return m


MODELS = dict(tokyotower=tokyotower, skytree=skytree, rainbow=rainbow, station=station, diet=diet, metro=metro, sensoji=sensoji)
GROUND = dict(rainbow=-52)
VIEWS = dict(station=[(-1, -0.8, 0.4)], diet=[(-1, -0.8, 0.4)], sensoji=[(0.8, -1.1, 0.45)])
