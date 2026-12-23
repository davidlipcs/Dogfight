"""San Francisco: the Golden Gate Bridge, the Transamerica Pyramid, Salesforce Tower, Coit Tower, the Ferry Building, City Hall."""
from city_lib import *

RED = (1.05, 0.3, 0.18)


def goldengate():
    m = Mesh(); M, S, H = 1280, 343, 152; L = M + 2 * S; m.beam((0, -L / 2 - 120, -0.3), (0, L / 2 + 120, -0.3), 19, 'road', WHITE, 0.8)
    for x in (-11.4, 11.4): m.beam((x, -L / 2 - 120, 0), (x, L / 2 + 120, 0), 3.4, 'ashlar', (0.85, 0.82, 0.78), 0.6); m.beam((x * 1.13, -L / 2 - 120, 0.9), (x * 1.13, L / 2 + 120, 0.9), 0.16, 'metal', RED, 1.3)
    for x in (-13.7, 13.7): m.lattice((x, -L / 2, -8.4), (x, -L / 2, -0.6), (x, L / 2, -0.6), (x, L / 2, -8.4), 128, 1.1, RED, 0.7, x=False)
    for i in range(80): y = -L / 2 + i * L / 79; m.beam((-13.7, y, -8.2), (13.7, y, -8.2), 0.7, 'metal', RED)
    f = lambda y: (3.0 + (H - 3.0) * (abs(y) / (M / 2)) ** 2) if abs(y) <= M / 2 else 1 + (H - 1) * ((L / 2 - abs(y)) / S) ** 1.12
    for s in (-1, 1):
        y = s * M / 2
        if s < 0: m.prism(ngon(16, 30, 0, y, PI / 16, 46), -74, -58, 'ashlar', (0.85, 0.83, 0.78), 'ashlar')
        m.prism(rect(0, y, 48, 24), -68, -52, 'ashlar', (0.85, 0.83, 0.78), 'ashlar')
        Q = [(-52, 9.8, 15.4), (0, 8.8, 13.6), (42, 7.8, 12.0), (82, 6.8, 10.6), (118, 5.8, 9.2), (H + 2, 5.0, 7.8)]
        for x in (-1, 1):
            for (z0, w0, l0), (z1, w1, l1) in zip(Q, Q[1:]):
                m.box(x * 13.7, y, w0, l0, z0, z1 + 0.01, 'metal', RED); m.box(x * 13.7, y, w0 * 0.55, l0 + 1.0, z0, z1 - 1.4, 'metal', RED); m.box(x * 13.7, y, w0 + 1.0, l0 * 0.5, z0, z1 - 1.4, 'metal', RED)          # the fluted steps
            m.box(x * 13.7, y, 6.4, 9, H + 2, H + 4.4, 'metal', RED); m.ball(x * 13.7, y, H + 5.4, 0.9, (1.6, 0.4, 0.2))
        for z, h in ((38, 9), (78, 8), (114, 7.4), (H - 8, 8.4)): m.box(0, y, 21, 5.4, z, z + h, 'metal', RED); [m.box(q, y, 1.0, 6.2, z + 0.8, z + h - 0.8, 'metal', RED) for q in (-7, -4.2, -1.4, 1.4, 4.2, 7)]; [m.face([(e * 9.4, y + g * 2.7, z), (e * 5.0, y + g * 2.7, z), (e * 9.4, y + g * 2.7, z - 4.4)], 'metal', None, RED) for e in (-1, 1) for g in (-1, 1)]
        m.box(0, y, 26, 6, -12, -8.6, 'metal', RED); m.beam((-13, y, -50), (13, y, -13), 2.4, 'metal', RED); m.beam((13, y, -50), (-13, y, -13), 2.4, 'metal', RED)
        # the concrete pylons, the arch over Fort Point (south), the viaduct
        for yy in (s * (L / 2 + 8), s * (L / 2 + 116)):
            for x in (-15, 15): m.box(x, yy, 8, 15, -62, 12, 'ashlar', (0.95, 0.9, 0.82)); m.box(x, yy, 6, 12, 12, 15, 'ashlar', (0.95, 0.9, 0.82)); m.box(x, yy, 4.4, 15.8, -50, 10, 'ashlar', (0.88, 0.83, 0.75))
        Y0, Y1 = s * (L / 2 + 16), s * (L / 2 + 108)
        for x in (-11, 11):
            for i in range(12): a, b = i / 12, (i + 1) / 12; g = lambda t: (x, Y0 + (Y1 - Y0) * t, -10 - 42 * (2 * t - 1) ** 2); m.beam(g(a), g(b), 1.3, 'metal', RED, 2.4); m.beam(g(a), (x, g(a)[1], -1), 0.6, 'metal', RED)
    for x in (-13.7, 13.7): m.cable(lambda y: (x, y, f(y)), -L / 2, L / 2, 96, 1.15, RED); [m.beam((x, -L / 2 + i * 15.24, 0), (x, -L / 2 + i * 15.24, f(-L / 2 + i * 15.24)), 0.32, 'metal', RED) for i in range(1, 129)]
    for i in range(40): [m.beam((x * 10.2, -L / 2 + i * 50, 0), (x * 10.2, -L / 2 + i * 50, 9), 0.3, 'metal', RED) for x in (-1, 1)]
    return m


def transamerica():
    m = Mesh(); T = (1.3, 1.28, 1.2); w = lambda z: 53 * (1 - z / 266); n = 14
    for i in range(n):          # the legs of the base
        for s in range(4):
            c, k = math.cos(s * PI / 2), math.sin(s * PI / 2); P = lambda u, v, z: (u * c - v * k, u * k + v * c, z); u = -26 + 52 * i / (n - 1); m.beam(P(u, 26, 0), P(min(24, max(-24, u + 3)), 25, 10), 1.0, 'ashlar', T); m.beam(P(u, 26, 0), P(min(24, max(-24, u - 3)), 25, 10), 1.0, 'ashlar', T)
    m.walls(rect(0, 0, 44, 44), 0, 10, 'glass', (0.5, 0.55, 0.6)); z = 10
    while z < 198: m.loft(rect(0, 0, w(z), w(z)), z, rect(0, 0, w(z + 3.76), w(z + 3.76)), z + 3.76, 'office', T, 1); z += 3.76
    for s in (-1, 1): m.loft(rect(s * (w(108) / 2 - 1.5), 0, 5, 9), 108, rect(s * (w(108) / 2 - 1.5), 0, 5, 5), 214, 'ashlar', T, 6); m.cap(rect(s * (w(108) / 2 - 1.5), 0, 5, 5), 214, 'ashlar', T)
    m.loft(rect(0, 0, w(z), w(z)), z, rect(0, 0, w(252), w(252)), 252, 'metal', (1.2, 1.2, 1.18), 9); m.loft(rect(0, 0, w(252), w(252)), 252, rect(0, 0, 0.02, 0.02), 262, 'glass', (1.3, 1.35, 1.4), 1); return m


def salesforce():
    m = Mesh(); G = (1.05, 1.15, 1.22); n = 28
    def P(w): r = w / 2; return [(r * abs(math.cos(a)) ** 0.42 * (1 if math.cos(a) >= 0 else -1), r * abs(math.sin(a)) ** 0.42 * (1 if math.sin(a) >= 0 else -1)) for a in [2 * PI * (i + 0.5) / n for i in range(n)]]
    w = lambda z: 51 if z < 90 else 51 - 24 * ((z - 90) / 236) ** 1.9; z = 0; m.walls(P(51), 0, 8, 'shop', G, 1); z = 8
    while z < 324: h = 7.5; a, b = P(w(z)), P(w(min(326, z + h))); m.loft(a, z, b, min(326, z + h), 'glass', G if z < 290 else (1.25, 1.32, 1.36), 2); m.walls(grow(a, 0.25), z, z + 0.5, 'metal', (1.25, 1.27, 1.3), 1); z += h
    m.cap(P(w(312)), 312, 'roof'); return m


def coit():
    m = Mesh(); T = (1.2, 1.16, 1.06); m.prism(rect(0, 0, 22, 22), 0, 6, 'ashlar', T, 'ashlar', T); m.cyl(0, 0, 6.2, 6, 52, 24, 'ashlar', T, 5.4); [m.box(6.1 * math.cos(i * PI / 12), 6.1 * math.sin(i * PI / 12), 0.9, 0.7, 6, 51, 'ashlar', T, a=i * PI / 12) for i in range(24)]; m.cyl(0, 0, 5.9, 51, 58, 24, 'arcade', T); m.cyl(0, 0, 5.4, 58, 64, 24, 'arcade', T); m.cap(ngon(24, 5.4, 0, 0, PI / 24), 62, 'ashlar', T); return m


def ferry():
    m = Mesh(); T = (1.15, 1.1, 1.0); P = rect(0, 0, 48, 200); m.walls(P, 0, 7, 'arcade', T, 1); m.walls(P, 7, 14, 'arcade', T, 1); m.cornice(P, 13.8, 1.1, 0.9, T); m.hip(0, 0, 46, 198, 14.8, 5, 'metal', (0.8, 0.85, 0.88), 0.94, over=0, kw=0.3); S = rect(-18, 0, 10, 10); m.walls(S, 14, 46, 'tower', T); m.cornice(S, 45.8, 1.0, 0.8, T); [m.decal((-18 + c * 5, s * 5, 41), (-s, c, 0), (c, s, 0), 'clock', 7, 7, WHITE, 0.12) for c, s in ((1, 0), (0, 1), (-1, 0), (0, -1))]; m.walls(rect(-18, 0, 8, 8), 47, 56, 'arcade', T, 1); m.cornice(rect(-18, 0, 8, 8), 55.8, 0.8, 0.6, T); m.walls(ngon(8, 3, -18, 0, PI / 8), 56.6, 64, 'arcade', T, 1); m.lathe([(3.4, 64), (2, 67), (0, 70)], 8, 'ashlar', T, -18, 0, smooth=False); m.cyl(-18, 0, 0.15, 69, 75, 4, 'metal'); return m


def cityhall():
    m = Mesh(); T = (1.12, 1.08, 1.0); G = (1.4, 1.02, 0.42); P = rect(0, 0, 84, 124); m.walls(P, 0, 6, 'arcade', T, 1); m.walls(P, 6, 20, 'palace', T, 3); m.cornice(P, 19.8, 1.4, 1.1, T); m.cap(P, 21, 'metal', (0.7, 0.75, 0.78)); m.parapet(P, 21, 1.4, 0.5, T)
    for s in (-1, 1): Q = rect(s * 42, 0, 7, 36); m.prism(Q, 0, 6, 'arcade', T, 'ashlar', T); [m.cyl(s * 44, -15 + i * 6, 0.9, 6, 19, 10, 'ashlar', T) for i in range(6)]; m.prism(Q, 19, 21, 'ashlar', T, 'ashlar', T); m.cornice(Q, 20.6, 1.0, 0.8, T); m.gable(s * 42, 0, 7, 36, 21.8, 5.6, 'ashlar', T, 'metal', (0.7, 0.75, 0.78), along='x')
    m.box(0, 0, 36, 36, 20, 30, 'ashlar', T); R = 14; m.cyl(0, 0, R + 2.4, 30, 33, 28, 'ashlar', T, None, 'ashlar', T); m.cyl(0, 0, R, 33, 47, 28, 'arcade', T); [m.cyl((R + 1.7) * math.cos(i * PI / 14), (R + 1.7) * math.sin(i * PI / 14), 0.62, 33, 45, 8, 'ashlar', T) for i in range(28)]; m.cornice(ngon(28, R + 1.9, 0, 0, PI / 28), 45, 1.5, 0.9, T); m.cap(ngon(28, R + 2, 0, 0), 46.6, 'ashlar', T); m.cyl(0, 0, R - 1, 46, 53, 28, 'palace', T); m.cornice(ngon(28, R - 1, 0, 0, PI / 28), 52.6, 1.0, 0.8, G); pr = [(13.4, 53.6), (13.0, 58), (11.4, 63), (8.6, 67.6), (5, 71)]; m.lathe(pr, 28, 'copper', (0.6, 0.72, 0.8))
    for i in range(14):
        a = i * PI / 7; c, s = math.cos(a), math.sin(a); [m.beam((c * r0, s * r0, z0), (c * r1, s * r1, z1), 0.7, 'metal', G, 0.4, up=(c, s, 0.2)) for (r0, z0), (r1, z1) in zip(pr, pr[1:])]
    m.cyl(0, 0, 3.8, 70.6, 80, 8, 'arcade', G, smooth=False); m.lathe([(4.2, 80), (2.2, 85), (1.0, 90), (0, 94)], 8, 'metal', G, smooth=False); return m


MODELS = dict(goldengate=goldengate, transamerica=transamerica, salesforce=salesforce, coit=coit, ferry=ferry, cityhall=cityhall)
GROUND = dict(goldengate=-67)
