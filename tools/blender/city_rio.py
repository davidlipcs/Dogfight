"""Rio de Janeiro: Christ the Redeemer, the Maracana, the cathedral, the Lapa arches."""
from city_lib import *

SOAP = (1.12, 1.12, 1.06)


def redeemer():
    """30 m on a pedestal of 8 m, the arms 28 m wide; he looks along +y"""
    m = Mesh(); m.prism(ngon(20, 17), -8, 0, 'ashlar', (0.9, 0.88, 0.84), 'ashlar', (0.85, 0.83, 0.8)); m.parapet(ngon(20, 17), 0, 1.2, 0.3, (0.95, 0.93, 0.9)); P = rect(0, 0, 9, 9); m.walls(P, 0, 7, 'ashlar', (0.5, 0.5, 0.52)); m.cornice(P, 6.8, 0.7, 0.5, (0.55, 0.55, 0.57)); m.cap(P, 7.4, 'ashlar', (0.6, 0.6, 0.6)); z = 7.5; r = random.Random(4)
    B = [((0, 0, z), (0, 0, z + 16), 2.15, 1.9), ((0, 0.1, z + 15), (0, 0.1, z + 24.2), 1.95, 2.0), ((-2.2, 0.1, z + 23.2), (2.2, 0.1, z + 23.2), 1.5), ((0, 0.2, z + 24.6), (0, 0.3, z + 26.2), 0.95), (0, 0.45, z + 27.5, 1.35), ((0, -0.2, z + 28), (0, -0.7, z + 25.6), 1.05), (0, 1.1, z + 26.8, 0.75)]
    B += [((1.9 * math.cos(a), 1.7 * math.sin(a), z), (1.4 * math.cos(a + 0.12), 1.3 * math.sin(a + 0.12), z + 18), 0.95, 0.6) for a in [2 * PI * i / 12 for i in range(12)]]
    for s in (-1, 1): B += [((s * 2.4, 0.1, z + 23.6), (s * 8.4, 0.2, z + 23.2), 1.35, 1.0), ((s * 8.2, 0.2, z + 23.2), (s * 11.4, 0.4, z + 23.3), 0.8, 0.6), ((s * 11.4, 0.4, z + 23.3), (s * 13.8, 0.6, z + 23.3), 0.55, 0.34), ((s * 3.2, 0, z + 22.4), (s * 8.0, 0, z + 21.0), 0.95, 0.7), ((s * 8.0, 0, z + 22.6), (s * 8.4, 0, z + 20.4), 0.7, 0.5)]
    m.blob(B, 0.5, SOAP, strip='ashlar', faces=2600); return m


def maracana():
    m = Mesh(); A, B, n = 118, 140, 60; W = (1.3, 1.3, 1.28); E = lambda k, d: ((A + d) * math.cos(2 * PI * k / n), (B + d) * math.sin(2 * PI * k / n))
    for k in range(n):
        m.wall(E(k, 0), E(k + 1, 0), -2, 6, 'shop', (1, 1, 1), k, 1); m.wall(E(k, -1), E(k + 1, -1), 6, 22, 'panel', (0.85, 0.85, 0.85), k, 4); [m.beam((*E(k, 1.4), z), (*E(k + 1, 1.4), z), 3.2, 'ashlar', W, 1.2) for z in (7, 15, 23)]; m.box(*E(k, 1.8), 1.3, 3.4, -2, 24, 'ashlar', W, a=math.atan2(*E(k, 0)[::-1]) + PI / 2)
        m.face([(*E(k, 6), 25.5), (*E(k + 1, 6), 25.5), (*E(k + 1, -62), 31), (*E(k, -62), 31)], 'white', [(k * 9, 0.1), (k * 9 + 9, 0.1), (k * 9 + 5, 0.9), (k * 9 + 4, 0.9)], W if k % 2 else mul(W, (0.93, 0.93, 0.94))); m.face([(*E(k + 1, 5), 24.6), (*E(k, 5), 24.6), (*E(k, -62), 30), (*E(k + 1, -62), 30)], 'white', None, (0.7, 0.7, 0.72)); m.face([(*E(k, 6), 24.6), (*E(k + 1, 6), 24.6), (*E(k + 1, 6), 25.6), (*E(k, 6), 25.6)], 'white', None, W)
        for r0, z0, r1, z1, c in ((-4, 22, -34, 11, (1.3, 1.1, 0.35)), (-35, 9, -62, 2, (0.5, 0.75, 1.3))): m.face([(*E(k, r1), z1), (*E(k + 1, r1), z1), (*E(k + 1, r0), z0), (*E(k, r0), z0)], 'metal', [(k * 7, 0.05), (k * 7 + 7, 0.05), (k * 7 + 7, 0.95), (k * 7, 0.95)], c)
        if k % 2 == 0: m.beam((*E(k, 5), 25.6), (*E(k, -62), 32), 0.5, 'metal', W, 0.8)
    m.face([(-40, -60, 1.4), (40, -60, 1.4), (40, 60, 1.4), (-40, 60, 1.4)], 'white', None, (0.36, 0.6, 0.27)); [m.face([(-34, -52.5 + i * 10.5 + 0.1, 1.46), (34, -52.5 + i * 10.5 + 0.1, 1.46), (34, -47.3 + i * 10.5, 1.46), (-34, -47.3 + i * 10.5, 1.46)], 'white', None, (0.42, 0.67, 0.31)) for i in range(10)]; return m


def cathedral():
    m = Mesh(); C = (0.8, 0.74, 0.66); n = 24; r = lambda z: 53 - 38 * (z / 75) ** 0.8
    for i in range(20): z0, z1 = i * 3.75, i * 3.75 + 3.75; m.loft(ngon(n, r(z0)), z0, ngon(n, r(z1)), z1, 'panel' if i % 4 else 'ashlar', C, 1)
    m.cap(ngon(n, 15), 75, 'glass'); [m.beam((c * r(0) * 1.0, s * r(0), 0), (c * 15, s * 15, 76), 5, 'glass', (1.3, 1.0, 0.7), 1.6, up=(c, s, 0.5)) for c, s in ((1, 0), (0, 1), (-1, 0), (0, -1))]; return m


def lapa():
    m = Mesh(); W = (1.4, 1.4, 1.36); n = 26; L = 270; w = L / n; a = 3.6
    for i in range(n):
        y = -L / 2 + (i + 0.5) * w
        for z, h in ((0, 8.6), (8.6, 9)):
            m.box(0, y - w / 2, 5, w - 2 * a, z, z + h, 'plaster', W, 'plaster', ttint=W); g = lambda t: (y - a * math.cos(t), z + h - 4.6 + a * math.sin(t))
            for k in range(6):
                (y0, z0), (y1, z1) = g(PI * k / 6), g(PI * (k + 1) / 6); [m.face([(e * 2.5, y0, z0), (e * 2.5, y1, z1), (e * 2.5, y1, z + h), (e * 2.5, y0, z + h)][::e], 'plaster', None, W) for e in (-1, 1)]; m.face([(-2.5, y0, z0), (2.5, y0, z0), (2.5, y1, z1), (-2.5, y1, z1)], 'plaster', None, mul(W, (0.8, 0.8, 0.8)))
    m.cap(rect(0, 0, 5, L), 17.6, 'road'); [m.wall((e * 2.5, -e * L / 2), (e * 2.5, e * L / 2), 17.6, 18.6, 'plaster', W, 0, 1) for e in (-1, 1)]; return m


MODELS = dict(redeemer=redeemer, arena=maracana, cathedral=cathedral, lapa=lapa)
VIEWS = dict(redeemer=[(0.5, 1.2, 0.25)])
