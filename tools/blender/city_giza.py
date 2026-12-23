"""Giza: the three pyramids in worn courses of stone, with their small neighbours; the Sphinx."""
from city_lib import *

SAND = (0.84, 0.68, 0.46)


def courses(m, W, H, n, x=0, y=0, casing=0.0, seed=1, z=0.0):
    """n steps; the top part may keep its smooth casing"""
    m.keep = 0.9999; r = random.Random(seed); top = 1 - casing; off = [[r.uniform(-0.5, 0.35) for _ in range(9)] for _ in range(4)]
    for i in range(int(n * top)):
        t0, t1 = i / n, (i + 1) / n; w, w1 = W * (1 - t0), W * (1 - t1); z0, z1 = z + H * t0, z + H * t1; k = max(2, int(9 * (1 - t0))); lay = r.uniform(0.94, 1.03)
        for s in range(4):
            c, q = math.cos(s * PI / 2), math.sin(s * PI / 2); P = lambda u, v, zz: (x + u * q + v * c, y - u * c + v * q, zz) if False else (x + v * c - u * q, y + v * q + u * c, zz)
            for j in range(k):
                a, b = -w / 2 + w * j / k, -w / 2 + w * (j + 1) / k; e = r.uniform(-0.55, 0.25) * W / 230; g = lay * r.uniform(0.955, 1.035); T = (SAND[0] * g, SAND[1] * g * r.uniform(0.98, 1.02), SAND[2] * g); d = w / 2 + e; a2, b2 = max(a, -d), min(b, d); m.face([P(a2, d, z0), P(b2, d, z0), P(b2, d, z1), P(a2, d, z1)], 'brick', [(a * 0.3, 0.02), (b * 0.3, 0.02), (b * 0.3, 0.42), (a * 0.3, 0.42)], mul(T, (1.75, 2.0, 2.0))); m.face([P(a2, d, z1), P(b2, d, z1), P(b2 * w1 / w, w1 / 2 - 1.2, z1), P(a2 * w1 / w, w1 / 2 - 1.2, z1)], 'ashlar', [(a, 0.5), (b, 0.5), (b, 0.9), (a, 0.9)], mul(T, (1.06, 1.06, 1.06)))
    if casing: t = int(n * top) / n; w = W * (1 - t) * 1.03; m.loft(rect(x, y, w, w), z + H * t - 1.0, rect(x, y, 0.02, 0.02), z + H, 'plaster', (0.92, 0.84, 0.68), 9)
    return m


def pyramid():
    m = courses(Mesh(), 230, 139, 74); [courses(m, 46, 29, 18, 152, -60 + i * 56, seed=5 + i) for i in range(3)]; r = random.Random(3)
    for i in range(8):
        for j in range(4): m.box(-190 - j * 26, -90 + i * 25, 17, 11, 0, r.uniform(3, 6), 'ashlar', mul(SAND, (0.92, 0.92, 0.92)))          # the nobles' tombs in rows
    return m


def pyramidcap():
    m = courses(Mesh(), 215, 136, 72, casing=0.2, seed=2); m.prism(rect(150, 0, 46, 60), 0, 7, 'ashlar', mul(SAND, (0.9, 0.9, 0.9)), 'ashlar', SAND); return m


def menkaure():
    m = courses(Mesh(), 104, 62, 44, seed=4); [courses(m, 38, 26, 14, -38 + i * 38 if False else -40 + i * 42, -92, seed=8 + i) for i in range(3)]; return m


def sphinx():
    """73 m long, 20 m high; it looks along +y"""
    m = Mesh(); T = (0.86, 0.7, 0.48); m.prism(rect(0, -2, 30, 84), -6, -2, 'ashlar', mul(T, (0.85, 0.85, 0.85)), 'ashlar', mul(T, (0.9, 0.9, 0.9)))
    m.blob([((0, -28, 3.5), (0, 8, 4.5), 5.2, 4.8), ((0, -28, 3), (0, -34, 2.5), 5.0, 4.0), ((-6, -28, 0), (-7, -14, -0.4), 3.4, 2.2), ((6, -28, 0), (7, -14, -0.4), 3.4, 2.2), ((-5, 8, 2), (-5, 34, 0), 2.6, 1.9), ((5, 8, 2), (5, 34, 0), 2.6, 1.9), (-5, 35, 0, 2.1), (5, 35, 0, 2.1), ((0, 7, 5), (0, 10, 10), 4.6, 3.4), ((0, 10.5, 11), (0, 11, 17), 2.7, 2.9), (0, 12.4, 14, 2.4), ((-3.6, 9.6, 9), (-3.0, 10, 17.4), 1.9, 1.6), ((3.6, 9.6, 9), (3.0, 10, 17.4), 1.9, 1.6), ((0, 9.4, 18), (0, 8.4, 10), 2.6)], 0.8, T, faces=2400)
    H = lambda w, y0, y1: [(-w * 0.5, y0), (w * 0.5, y0), (w * 0.62, (y0 + y1) / 2), (w * 0.4, y1), (-w * 0.4, y1), (-w * 0.62, (y0 + y1) / 2)]; m.loft(H(10.6, 6.6, 12.6), 8.4, H(9.4, 6.4, 12.4), 15, 'cornice', T, 2); m.loft(H(9.4, 6.4, 12.4), 15, H(6.0, 7.4, 12.2), 19.6, 'cornice', T, 1); m.cap(H(6.0, 7.4, 12.2), 19.6, 'ashlar', T)
    for x in (-1.0, 1.0): m.box(x, 14.9, 0.9, 0.6, 15.0, 15.5, 'ashlar', (0.4, 0.34, 0.26))
    m.prism(rect(0, 58, 46, 40), -6, 4, 'ashlar', mul(T, (0.95, 0.95, 0.95)), None); [m.box(-14 + i * 7, 50 + j * 8, 2, 2, -3, 6, 'ashlar', T) for i in range(5) for j in range(3)]; return m


def smooth(W, H, cap=0.0):
    """from far away the steps would only flicker"""
    m = Mesh(); m.keep = 1; q = lambda t: rect(0, 0, W * (1 - t) - 1, W * (1 - t) - 1); n = 10
    for i in range(n): t0, t1 = i / n, min(0.9999, (i + 1) / n); g = 0.96 if i % 2 else 1.02; m.loft(q(t0), H * t0, q(t1), H * t1, 'plaster' if cap and t0 > 0.79 else 'brick', (0.92, 0.84, 0.68) if cap and t0 > 0.79 else mul(SAND, (1.75 * g, 2.0 * g, 2.0 * g)), 1)
    return m


MODELS = dict(pyramid_f=lambda: smooth(230, 139), pyramidcap_f=lambda: smooth(215, 136, 1), menkaure_f=lambda: smooth(104, 62), pyramid=pyramid, pyramidcap=pyramidcap, menkaure=menkaure, sphinx=sphinx)
VIEWS = dict(sphinx=[(0.9, 1.0, 0.35)])
