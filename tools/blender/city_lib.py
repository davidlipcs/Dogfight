"""The building kit of the cities: walls, roofs, domes, pinnacles, trusses, cables - all of them textured from the facade sheet
(city_sheet.py), so a whole town needs one material.  A model is a Mesh here (plain lists); Blender bakes the soft shadows
into its colours (bake) and renders previews; pack() writes them for the game (web/js/landmarks.js reads them).

x across, y along, z up, metres.  A wall runs from a to b with its outside on the right hand side of that direction, so a
footprint is listed counter-clockwise seen from above."""
import gzip, json, math, os, random, struct, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from city_sheet import STRIPS, TOP, DECALS, W as SW, H as SH          # noqa: E402

PI = math.pi
EDGE, SHEET = 0.035, 'sheet.jpg'
HT = dict(STRIPS)
BAY = {'gothic': 6, 'tower': 3, 'palace': 4, 'arcade': 4, 'flat': 3, 'shop': 4, 'panel': 3, 'office': 3, 'glass': 1.5, 'brickwin': 3}
WHITE = (1, 1, 1)
LONG = {'metal': 7, 'white': 14}          # plain strips may be stretched


def mul(a, b): return tuple(x * y for x, y in zip(a, b))
def sub(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def norm(a): l = math.sqrt(a[0] ** 2 + a[1] ** 2 + a[2] ** 2) or 1; return (a[0] / l, a[1] / l, a[2] / l)
def ngon(n, r, cx=0, cy=0, a0=0.0, ry=None): return [(cx + r * math.cos(a0 + 2 * PI * i / n), cy + (ry or r) * math.sin(a0 + 2 * PI * i / n)) for i in range(n)]
def rect(cx, cy, w, l, a=0.0):
    c, s = math.cos(a), math.sin(a); return [(cx + x * c - y * s, cy + x * s + y * c) for x, y in ((-w / 2, -l / 2), (w / 2, -l / 2), (w / 2, l / 2), (-w / 2, l / 2))]
def grow(poly, d):
    """a convex footprint moved outwards by d"""
    n = len(poly); out = []
    for i in range(n):
        (ax, ay), (bx, by), (cx, cy) = poly[i - 1], poly[i], poly[(i + 1) % n]; n1 = norm((by - ay, ax - bx, 0)); n2 = norm((cy - by, bx - cx, 0)); k = 1 + n1[0] * n2[0] + n1[1] * n2[1]
        out.append((bx + (n1[0] + n2[0]) * d / max(k, 0.2), by + (n1[1] + n2[1]) * d / max(k, 0.2)))
    return out


class Mesh:
    def __init__(self): self.q = []          # faces: (points, uvs, tint, smooth normals or None)

    # ------------------------------------------------------------ the raw face
    def face(self, P, strip='white', uv=None, tint=WHITE, N=None):
        """P: 3 or 4 points counter-clockwise from outside; uv: (u in metres, v 0..1 in the strip) for each"""
        a, b = TOP[strip]; e = EDGE; h = a - b - 2 * e
        if uv is None: uv = [(p[0] + p[1], 0.5) for p in P]
        self.q.append(([tuple(map(float, p)) for p in P], [(u / SW, (b + e + v * h) / SH) for u, v in uv], tint, N)); return self

    def add(self, o, at=(0, 0, 0), rot=0.0, s=1.0, tint=None, sx=None):
        """a copy of another mesh; sx = -1 mirrors it"""
        c, k = math.cos(rot), math.sin(rot); sx = sx or 1
        def f(p): x, y, z = p[0] * s * sx, p[1] * s, p[2] * s; return (x * c - y * k + at[0], x * k + y * c + at[1], z + at[2])
        def g(p): x, y = p[0] * sx, p[1]; return (x * c - y * k, x * k + y * c, p[2])
        for P, uv, t, N in o.q:
            P2, N2 = [f(p) for p in P], [g(n) for n in N] if N else None
            if sx < 0: P2, uv, N2 = P2[::-1], uv[::-1], N2[::-1] if N2 else None
            self.q.append((P2, list(uv), mul(t, tint) if tint else t, N2))
        return self

    # ------------------------------------------------------------ walls
    def wall(self, a, b, z0, z1, strip, tint=WHITE, off=0, rows=None, cols=None, z0b=None, z1b=None):
        """whole bays and whole storeys; z0b, z1b: other heights at the b end"""
        L = math.hypot(b[0] - a[0], b[1] - a[1]); h = HT[strip]; bay = BAY.get(strip); z0b = z0 if z0b is None else z0b; z1b = z1 if z1b is None else z1b
        if L < 0.02 or (z1 - z0 < 0.01 and z1b - z0b < 0.01): return self
        rows = rows or max(1, round((max(z1, z1b) - min(z0, z0b)) / h / LONG.get(strip, 1))); u1 = max(1, round(L / bay)) * bay if bay else L; u0 = off * (bay or 4.0); cols = cols or max(1, round(L / 16))
        if not bay and rows == 1: v1 = min(1.0, (z1 - z0) / h) if z1b == z1 and z0b == z0 else 1.0
        else: v1 = 1.0
        for i in range(cols):
            t0, t1 = i / cols, (i + 1) / cols; A = (a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0); B = (a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1); lo = lambda t: z0 + (z0b - z0) * t; hi = lambda t: z1 + (z1b - z1) * t
            for j in range(rows):
                k0, k1 = j / rows, (j + 1) / rows; za, zb, zc, zd = lo(t0) + (hi(t0) - lo(t0)) * k0, lo(t1) + (hi(t1) - lo(t1)) * k0, lo(t1) + (hi(t1) - lo(t1)) * k1, lo(t0) + (hi(t0) - lo(t0)) * k1
                self.face([(*A, za), (*B, zb), (*B, zc), (*A, zd)], strip, [(u0 + u1 * t0, 0), (u0 + u1 * t1, 0), (u0 + u1 * t1, v1), (u0 + u1 * t0, v1)], tint)
        return self

    def walls(self, poly, z0, z1, strip, tint=WHITE, rows=None, skip=(), off=0, cols=None):
        for i in range(len(poly)):
            if i not in skip: self.wall(poly[i], poly[(i + 1) % len(poly)], z0, z1, strip, tint, off + i * 2, rows, cols)
        return self

    def loft(self, P0, z0, P1, z1, strip, tint=WHITE, rows=None, off=0):
        """walls that lean or taper: from one footprint to another with the same number of corners"""
        n = len(P0); h = HT[strip]; bay = BAY.get(strip); rows = rows or max(1, round((z1 - z0) / h / LONG.get(strip, 1))); q = lambda i, t: (P0[i][0] + (P1[i][0] - P0[i][0]) * t, P0[i][1] + (P1[i][1] - P0[i][1]) * t)
        for i in range(n):
            j = (i + 1) % n; L0, L1 = math.dist(P0[i], P0[j]), math.dist(P1[i], P1[j]); L = max(L0, L1)
            if L < 0.05: continue
            u = max(1, round(L / bay)) * bay if bay else L
            for k in range(rows):
                a, b = k / rows, (k + 1) / rows; w0, w1 = u * (L0 + (L1 - L0) * a) / L, u * (L0 + (L1 - L0) * b) / L; c = off + i * 12 + u / 2; F = [(*q(i, a), z0 + (z1 - z0) * a), (*q(j, a), z0 + (z1 - z0) * a), (*q(j, b), z0 + (z1 - z0) * b), (*q(i, b), z0 + (z1 - z0) * b)]; uv = [(c - w0 / 2, 0), (c + w0 / 2, 0), (c + w1 / 2, 1), (c - w1 / 2, 1)]
                if w1 < 0.02: F, uv = F[:3], [uv[0], uv[1], (c, 1)]
                elif w0 < 0.02: F, uv = [F[0], F[2], F[3]], [(c, 0), uv[2], uv[3]]
                self.face(F, strip, uv, tint)
        return self

    def cap(self, poly, z, strip='roof', tint=WHITE, down=False):
        """a flat lid"""
        c = (sum(p[0] for p in poly) / len(poly), sum(p[1] for p in poly) / len(poly)); h = HT[strip]; f = lambda p: (p[0], ((p[1] % (2 * h)) / h if (p[1] % (2 * h)) < h else 2 - (p[1] % (2 * h)) / h) * 0.96 + 0.02)
        if len(poly) == 4 and not down:
            # rows of the strip, so that a big roof is not stretched
            (a, b, c4, d) = poly; n = max(1, round(math.hypot(c4[0] - b[0], c4[1] - b[1]) / h)); L = math.hypot(b[0] - a[0], b[1] - a[1])
            for i in range(n):
                t0, t1 = i / n, (i + 1) / n; q = lambda p, r, t: (p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t, z); self.face([q(a, d, t0), q(b, c4, t0), q(b, c4, t1), q(a, d, t1)], strip, [(i * 7, 0), (i * 7 + L, 0), (i * 7 + L, 1), (i * 7, 1)], tint)
            return self
        for i in range(len(poly)):
            a, b = poly[i], poly[(i + 1) % len(poly)]; P = [(*a, z), (*b, z), (*c, z)]; self.face(P[::-1] if down else P, strip, [f(p) for p in (P[::-1] if down else P)], tint)
        return self

    def prism(self, poly, z0, z1, strip='ashlar', tint=WHITE, top='roof', ttint=WHITE, rows=None, bottom=False):
        self.walls(poly, z0, z1, strip, tint, rows)
        if top: self.cap(poly, z1, top, ttint)
        if bottom: self.cap(poly, z0, strip if strip in ('ashlar', 'metal', 'white', 'plaster', 'brick') else 'ashlar', tint, True)
        return self

    def box(self, x, y, w, l, z0, z1, strip='ashlar', tint=WHITE, top=None, a=0.0, bottom=False, ttint=None):
        rows = max(1, round((z1 - z0) / (HT[strip] * 7))) if strip not in BAY and max(w, l) < 3 else None          # (a rib or a post may stretch its stones)
        return self.prism(rect(x, y, w, l, a), z0, z1, strip, tint, top or (strip if strip not in BAY else 'roof'), ttint or (tint if not top else WHITE), rows, bottom)

    def cornice(self, poly, z, h=1.1, d=0.8, tint=WHITE, top=True):
        """a moulding round the building"""
        o = grow(poly, d); n = len(poly)
        for i in range(n):
            a, b, c, e = poly[i], poly[(i + 1) % n], o[(i + 1) % n], o[i]; L = math.hypot(b[0] - a[0], b[1] - a[1]); k = max(1, round(L / 24))
            for j in range(k):
                q = lambda p, r, t: (p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t); t0, t1 = j / k, (j + 1) / k; self.face([(*q(a, b, t0), z), (*q(a, b, t1), z), (*q(e, c, t1), z + h), (*q(e, c, t0), z + h)], 'cornice', [(L * t0, 0), (L * t1, 0), (L * t1, 1), (L * t0, 1)], tint)
                if top: self.face([(*q(e, c, t0), z + h), (*q(e, c, t1), z + h), (*q(a, b, t1), z + h + 0.15), (*q(a, b, t0), z + h + 0.15)], 'ashlar', [(L * t0, 0.1), (L * t1, 0.1), (L * t1, 0.3), (L * t0, 0.3)], tint)
        return self

    def parapet(self, poly, z, h=1.2, t=0.4, tint=WHITE, strip='ashlar'):
        i = grow(poly, -t); self.walls(poly, z, z + h, strip, tint); n = len(poly)
        for k in range(n): a, b, c, d = poly[k], poly[(k + 1) % n], i[(k + 1) % n], i[k]; self.face([(*a, z + h), (*b, z + h), (*c, z + h), (*d, z + h)], strip, None, tint); self.wall(c, d, z, z + h, strip, tint)
        return self

    # ------------------------------------------------------------ roofs
    def slope(self, a, b, c, d, strip, tint=WHITE, off=0):
        """a, b along the eaves (outside below), c, d above b, a (c == d for a triangle)"""
        s = math.dist(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2]), ((c[0] + d[0]) / 2, (c[1] + d[1]) / 2, c[2])); n = max(1, round(s / HT[strip] / (4 if strip in LONG else 1))); L = math.dist(a, b); ux = [(b[i] - a[i]) / (L or 1) for i in range(3)]; U = lambda p: sum((p[i] - a[i]) * ux[i] for i in range(3)) + off; lerp = lambda p, q, t: tuple(p[i] + (q[i] - p[i]) * t for i in range(3))
        for j in range(n):
            t0, t1 = j / n, (j + 1) / n; p = [lerp(a, d, t0), lerp(b, c, t0), lerp(b, c, t1), lerp(a, d, t1)]; vs = [0, 0, 1, 1]
            if math.dist(p[2], p[3]) < 0.02: p, vs = p[:3], vs[:3]
            self.face(p, strip, [(U(x) + j * 11, v) for x, v in zip(p, vs)], tint)
        return self

    def hip(self, x, y, w, l, z, h, strip='slate', tint=WHITE, k=0.7, a=0.0, over=0.5, along='y', kw=0.0):
        """over a w x l plan; the ridge along the length is k of it (1: a gable roof with open ends); kw > 0: a flat top"""
        if along == 'x': return self.hip(x, y, l, w, z, h, strip, tint, k, a + PI / 2, over, 'y', kw)
        w2, l2, r, kx = w / 2 + over, l / 2 + over, (l / 2 + over) * k, (w / 2 + over) * kw; c, s = math.cos(a), math.sin(a); P = lambda px, py, pz: (x + px * c - py * s, y + px * s + py * c, z + pz)
        A, B, C, D, E, F, G, I = P(-w2, -l2, 0), P(w2, -l2, 0), P(w2, l2, 0), P(-w2, l2, 0), P(-kx, -r, h), P(kx, -r, h), P(kx, r, h), P(-kx, r, h)
        self.slope(B, C, G, F, strip, tint); self.slope(D, A, E, I, strip, tint, 5)
        if k < 0.999: self.slope(A, B, F, E, strip, tint, 9); self.slope(C, D, I, G, strip, tint, 3)
        if kw: self.face([E, F, G, I], 'roof', None, tint)
        if over: self.face([D, C, B, A], 'plaster', None, (0.5, 0.48, 0.45))
        return self

    def gable(self, x, y, w, l, z, h, wallstrip, tint=WHITE, roof='slate', rtint=WHITE, a=0.0, over=0.4, along='y'):
        """a gable roof and its end walls"""
        self.hip(x, y, w, l, z, h, roof, rtint, 1.0, a, over, along); an = a + (PI / 2 if along == 'x' else 0); c, s = math.cos(an), math.sin(an); w0, l0 = (l, w) if along == 'x' else (w, l); P = lambda px, py, pz: (x + px * c - py * s, y + px * s + py * c, z + pz)
        for e in (-1, 1): self.face([P(-e * -w0 / 2, e * l0 / 2, 0), P(-e * w0 / 2, e * l0 / 2, 0), P(0, e * l0 / 2, h)], wallstrip, [(0, 0), (w0, 0), (w0 / 2, 1)], tint)
        return self

    # ------------------------------------------------------------ round things
    def lathe(self, prof, n, strip='ashlar', tint=WHITE, x=0, y=0, z=0, a0=None, smooth=True, bay=True, closed=False):
        """prof: [(r, z)] from the bottom up"""
        a0 = PI / n if a0 is None else a0; pr = [(r, h + z) for r, h in prof]; big = max(r for r, _ in prof); per = 2 * PI * big; b = BAY.get(strip); per = max(1, round(per / b)) * b if b and bay else per
        for (r0, z0), (r1, z1) in zip(pr, pr[1:]):
            if abs(z1 - z0) + abs(r1 - r0) < 1e-4: continue
            s = math.hypot(z1 - z0, r1 - r0); m = max(1, round(s / HT[strip] / (6 if big < 1.4 and not b else LONG.get(strip, 1)))); nz = (r0 - r1) / s; nr = (z1 - z0) / s
            for j in range(m):
                ra, rb, za, zb = r0 + (r1 - r0) * j / m, r0 + (r1 - r0) * (j + 1) / m, z0 + (z1 - z0) * j / m, z0 + (z1 - z0) * (j + 1) / m; v1 = 1.0 if b or s > HT[strip] * 0.7 else s / HT[strip]
                for i in range(n):
                    p, q = a0 + 2 * PI * i / n, a0 + 2 * PI * (i + 1) / n; cp, sp, cq, sq = math.cos(p), math.sin(p), math.cos(q), math.sin(q); F = [(x + ra * cp, y + ra * sp, za), (x + ra * cq, y + ra * sq, za), (x + rb * cq, y + rb * sq, zb), (x + rb * cp, y + rb * sp, zb)]; uv = [(per * i / n, 0), (per * (i + 1) / n, 0), (per * (i + 1) / n, v1), (per * i / n, v1)]; N = [(cp * nr, sp * nr, nz), (cq * nr, sq * nr, nz), (cq * nr, sq * nr, nz), (cp * nr, sp * nr, nz)] if smooth else None
                    if rb < 0.01: F, uv, N = F[:3], [uv[0], uv[1], ((uv[2][0] + uv[3][0]) / 2, v1)], N[:3] if N else None
                    elif ra < 0.01: F, uv, N = [F[0], F[2], F[3]], [uv[0], uv[2], uv[3]], [N[0], N[2], N[3]] if N else None
                    self.face(F, strip, uv, tint, N)
        return self

    def cyl(self, x, y, r, z0, z1, n=12, strip='ashlar', tint=WHITE, r1=None, top=None, ttint=WHITE, smooth=True, a0=None):
        r1 = r if r1 is None else r1; self.lathe([(r, z0), (r1, z1)], n, strip, tint, x, y, 0, a0, smooth)
        if top: self.cap(ngon(n, r1, x, y, PI / n if a0 is None else a0), z1, top, ttint)
        return self

    def spire(self, x, y, r, z0, h, n=4, strip='slate', tint=WHITE, a0=None, ball=True, btint=(0.9, 0.72, 0.36)):
        self.lathe([(r, z0), (r * 0.52, z0 + h * 0.42), (0.0, z0 + h)], n, strip, tint, x, y, 0, a0 if a0 is not None else PI / 4 if n == 4 else None, n > 8)
        if ball: self.cyl(x, y, 0.09 + r * 0.02, z0 + h * 0.96, z0 + h * 1.12, 4, 'metal', btint, 0.02)
        return self

    def pinnacle(self, x, y, z, h=5.0, w=1.2, tint=WHITE, a=0.0, crockets=True):
        """gothic: a small shaft with four gables, a spirelet with crockets, a finial"""
        s = w * 1.0; h0 = h * 0.36; self.walls(rect(x, y, s, s, a), z, z + h0, 'ashlar', tint)
        for i in range(4):
            an = a + i * PI / 2; c, k = math.cos(an), math.sin(an); P = lambda px, py, pz: (x + px * c - py * k, y + px * k + py * c, z + pz); e = s * 0.62; self.face([P(e, -e, h0 * 0.72), P(e, e, h0 * 0.72), P(e, 0, h0 + s * 0.8)], 'ashlar', [(0, 0.1), (1, 0.1), (0.5, 0.4)], tint)
        self.lathe([(s * 0.6, z + h0), (0.0, z + h * 0.95)], 4, 'ashlar', mul(tint, (0.93, 0.92, 0.9)), x, y, 0, a + PI / 4, False)
        if crockets:
            for i in range(4):
                an = a + PI / 4 + i * PI / 2
                c, k = math.cos(an), math.sin(an)          # (thin leaves: the game draws both sides)
                for t in (0.22, 0.5): r = s * 0.6 * (1 - t); zz = z + h0 + (h * 0.95 - h0) * t; self.face([(x + r * 0.7 * c, y + r * 0.7 * k, zz - 0.2 * w), (x + (r + 0.3 * w) * c, y + (r + 0.3 * w) * k, zz + 0.02 * w), (x + (r + 0.26 * w) * c, y + (r + 0.26 * w) * k, zz + 0.24 * w), (x + r * 0.7 * c, y + r * 0.7 * k, zz + 0.12 * w)], 'ashlar', None, tint)
        self.box(x, y, 0.3 * w, 0.3 * w, z + h * 0.86, z + h * 0.92, 'ashlar', tint, a=a); return self

    def ball(self, x, y, z, r, tint=WHITE, strip='metal', n=8): return self.lathe([(0.0, z - r), (r * 0.72, z - r * 0.7), (r, z), (r * 0.72, z + r * 0.7), (0.0, z + r)], n, strip, tint, x, y)

    # ------------------------------------------------------------ straight members
    def beam(self, p, q, t, strip='metal', tint=WHITE, t2=None, up=(0, 0, 1), ends=False):
        t2 = t2 or t; d = norm(sub(q, p)); s = cross(d, up); s = norm(s) if abs(s[0]) + abs(s[1]) + abs(s[2]) > 1e-3 else (1, 0, 0); u = norm(cross(s, d)); L = math.dist(p, q)
        c = [tuple(s[i] * a * t / 2 + u[i] * b * t2 / 2 for i in range(3)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; A = [tuple(p[i] + k[i] for i in range(3)) for k in c]; B = [tuple(q[i] + k[i] for i in range(3)) for k in c]
        for i in range(4): j = (i + 1) % 4; self.face([A[i], B[i], B[j], A[j]][::-1], strip, [(0, 0.95), (0, 0.05), (L, 0.05), (L, 0.95)][::-1] if False else [(0, 0.05), (L, 0.05), (L, 0.95), (0, 0.95)], tint)
        if ends: self.face([A[3], A[2], A[1], A[0]][::-1], strip, None, tint); self.face([B[0], B[1], B[2], B[3]][::-1], strip, None, tint)
        return self

    def lattice(self, a, b, c, d, n, t, tint=WHITE, t2=None, x=True, edges=True):
        """a truss panel between two chords a->d and b->c in n fields"""
        t2 = t2 or t * 0.55; L = lambda p, q, k: tuple(p[i] + (q[i] - p[i]) * k for i in range(3))
        if edges: self.beam(a, d, t, 'metal', tint); self.beam(b, c, t, 'metal', tint)
        for i in range(n):
            p, q, r, s = L(a, d, i / n), L(b, c, i / n), L(b, c, (i + 1) / n), L(a, d, (i + 1) / n); self.beam(p, r, t2, 'metal', tint)
            if x: self.beam(q, s, t2, 'metal', tint)
            self.beam(s, r, t2, 'metal', tint)
        return self

    def cable(self, f, t0, t1, n, t, tint=WHITE, t2=None, strip='metal'):
        P = [f(t0 + (t1 - t0) * i / n) for i in range(n + 1)]
        for p, q in zip(P, P[1:]): self.beam(p, q, t, strip, tint, t2)
        return self

    def decal(self, c, r, n, name, w=8.0, h=None, tint=WHITE, lift=0.05):
        """a square of the last strip: c its middle, r the direction to its right, n outwards"""
        h = h or w; k = DECALS[name]; r = norm(r); u = norm(cross(n, r)); o = tuple(c[i] + n[i] * lift for i in range(3)); P = lambda a, b: tuple(o[i] + r[i] * a * w / 2 + u[i] * b * h / 2 for i in range(3))
        return self.face([P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], 'decal', [(k * 8 + 0.06, 0.004), (k * 8 + 7.94, 0.004), (k * 8 + 7.94, 0.955), (k * 8 + 0.06, 0.955)], tint)

    # ------------------------------------------------------------ out of Blender's own tools (statues)
    def blob(self, balls, res=0.35, tint=WHITE, at=(0, 0, 0), rot=0.0, s=1.0, strip='ashlar', faces=900, thr=0.6):
        """soft shapes melted together (metaballs): balls (x, y, z, r) or (p, q, r) for a limb"""
        import bpy
        mb = bpy.data.metaballs.new('b'); mb.resolution = mb.render_resolution = res; mb.threshold = thr; ob = bpy.data.objects.new('b', mb); bpy.context.scene.collection.objects.link(ob)
        for b in balls:
            L = [b] if not isinstance(b[0], tuple) else [(*[b[0][i] + (b[1][i] - b[0][i]) * k / m for i in range(3)], b[2] + ((b[3] if len(b) > 3 else b[2]) - b[2]) * k / m) for m in [max(1, int(math.dist(b[0], b[1]) / (b[2] * 0.55)))] for k in range(m + 1)]
            for x, y, z, r in L: e = mb.elements.new(); e.co = (x, y, z); e.radius = r * 1.45; e.stiffness = 2
        bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); o2 = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(o2); bpy.data.objects.remove(ob)
        if len(me.polygons) > faces: md = o2.modifiers.new('d', 'DECIMATE'); md.ratio = faces / (len(me.polygons) * 2); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o2.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        o = Mesh(); vn = [tuple(v.normal) for v in me.vertices]
        for p in me.polygons:
            I = list(p.vertices)
            for k in range(1, len(I) - 1, 2):
                J = [I[0], I[k], I[k + 1]] + ([I[k + 2]] if k + 2 < len(I) else []); P = [tuple(me.vertices[i].co) for i in J]; o.face(P, strip, [((q[0] + q[1]) * 0.7, (q[2] * 0.25) % 0.9 + 0.02) for q in P], WHITE, [vn[i] for i in J])
        bpy.data.objects.remove(o2); return self.add(o, at, rot, s, tint)

    # ------------------------------------------------------------ numbers
    @property
    def tris(self): return sum(len(f[0]) - 2 for f in self.q)


# ---------------------------------------------------------------------------- into Blender: shadows and pictures
def to_object(m, name='m'):
    import bpy
    V, F = [], []
    for P, *_ in m.q: F.append(tuple(range(len(V), len(V) + len(P)))); V.extend(P)
    me = bpy.data.meshes.new(name); me.from_pydata(V, [], F); uv = me.uv_layers.new(name='UV'); uv.data.foreach_set('uv', np.array([c for f in m.q for u in f[1] for c in u], np.float32)); ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob


def bake(m, samples=24, dist=None, ground=0.0, low=0.34):
    """soft shadows into the colours of the corners: open to the sky 1, deep corners low; ground: the height of the street"""
    import bpy
    sc = bpy.context.scene; ob = to_object(m); me = ob.data; at = me.color_attributes.new('AO', 'FLOAT_COLOR', 'CORNER'); me.color_attributes.active_color = at; mt = bpy.data.materials.new('x'); me.materials.append(mt); size = max(ob.dimensions)
    g = bpy.data.meshes.new('g'); r = size * 1.5; g.from_pydata([(-r, -r, ground), (r, -r, ground), (r, r, ground), (-r, r, ground)], [], [(0, 1, 2, 3)]); go = bpy.data.objects.new('g', g); sc.collection.objects.link(go)
    sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.render.bake.target = 'VERTEX_COLORS'; w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = dist or max(8, size * 0.12)
    for o in bpy.context.selected_objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.bake(type='AO'); n = len(me.loops); a = np.empty(n * 4, np.float32); at.data.foreach_get('color', a); a = a.reshape(-1, 4)[:, 0]
    bpy.data.objects.remove(ob); bpy.data.objects.remove(go); m.ao = low + (1 - low) * np.clip(a, 0, 1) ** 0.8; return m


def arrays(m):
    """triangles, the big faces first (a far building draws only the front part of the list)"""
    ao = getattr(m, 'ao', None); V, N, U, C, I, A = [], [], [], [], [], []; k = 0
    for P, uv, t, Ns in m.q:
        c = cross(sub(P[1], P[0]), sub(P[2], P[0])); c2 = cross(sub(P[2], P[0]), sub(P[3], P[0])) if len(P) == 4 else (0, 0, 0); s = tuple(c[i] + c2[i] for i in range(3)); ar = math.sqrt(sum(x * x for x in s)) / 2; n = norm(s); o = len(V)
        for i, p in enumerate(P): V.append(p); N.append(Ns[i] if Ns else n); U.append(uv[i]); q = ao[k] if ao is not None else 1; C.append((min(1, t[0] * q * 0.5), min(1, t[1] * q * 0.5), min(1, t[2] * q * 0.5))); k += 1          # (half: so that a tint may brighten up to 2)
        for i in range(1, len(P) - 1): I.append((o, o + i, o + i + 1)); A.append(ar)
    order = np.argsort(-np.array(A), kind='stable'); I = np.array(I, np.uint32)[order]; A = np.array(A)[order]; cum = np.cumsum(A) / A.sum(); far = int(np.searchsorted(cum, getattr(m, 'keep', 0.96))) + 1
    low = min(far, int(np.searchsorted(cum, min(0.84, getattr(m, 'keep', 1)))) + 1) if getattr(m, 'keep', 0) < 0.99 else far
    return dict(low=low, P=np.array(V, np.float32), N=np.array(N, np.float32), U=np.array(U, np.float32), C=np.array(C, np.float32), I=I, far=far)


def pack(path, items):
    """items: { name: Mesh }.  gzip( length, json, then for every item: positions i16x3+pad, normals i8x4, uv i16x2, colours u8x4, indices u32 )"""
    head, blob = [], b''
    for name, m in items.items():
        a = arrays(m); s = float(np.abs(a['P']).max()); n = len(a['P']); p = np.zeros((n, 4), np.int16); p[:, :3] = np.round(a['P'] / s * 32767); nn = np.zeros((n, 4), np.int8); nn[:, :3] = np.round(np.clip(a['N'], -1, 1) * 127); u = a['U'].copy(); u[:, 0] -= np.floor(u[:, 0].min()); us = max(1.0, float(np.abs(u[:, 0]).max())); uu = np.zeros((n, 2), np.int16); uu[:, 0] = np.round(u[:, 0] / us * 32767); uu[:, 1] = np.round(u[:, 1] * 32767); c = np.full((n, 4), 255, np.uint8); c[:, :3] = np.round(np.clip(a['C'], 0, 1) * 255)
        head.append(dict(k=name, n=n, i=int(a['I'].size), far=int(a['far']) * 3, low=int(a['low']) * 3, s=s, us=us)); blob += p.tobytes() + nn.tobytes() + uu.tobytes() + c.tobytes() + a['I'].astype(np.uint32).tobytes()
    j = json.dumps(head, separators=(',', ':')).encode(); j += b' ' * (-(len(j) + 4) % 4); os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f: f.write(gzip.compress(struct.pack('<I', len(j)) + j + blob, 9, mtime=0))
    return head, os.path.getsize(path)


def preview(m, path, view=(1, -1.4, 0.5), size=(900, 560), samples=20, look=None, night=False, dist=1.0, fov=38, ground=0.0):
    """a picture as the game shows it: sun, sky light, the sheet times the baked colours"""
    import bpy
    sc = bpy.context.scene
    for o in list(sc.objects): bpy.data.objects.remove(o)
    ob = to_object(m); me = ob.data; at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); a = arrays_colors(m); at.data.foreach_set('color', a.ravel())
    if any(f[3] for f in m.q): me.normals_split_custom_set([tuple(n) for P, uv, t, Ns in m.q for n in (Ns or [norm(cross(sub(P[1], P[0]), sub(P[2], P[0])))] * len(P))])
    mt = bpy.data.materials.new('s'); mt.use_nodes = True; nt = mt.node_tree; nt.nodes.clear(); N, L = nt.nodes, nt.links; o = N.new('ShaderNodeOutputMaterial'); d = N.new('ShaderNodeBsdfDiffuse'); tx = N.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(os.path.join(ROOT, 'web', 'assets', 'city', SHEET), check_existing=True); vc = N.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'; mx = N.new('ShaderNodeVectorMath'); mx.operation = 'MULTIPLY'; L.new(tx.outputs[0], mx.inputs[0]); L.new(vc.outputs[0], mx.inputs[1]); L.new(mx.outputs[0], d.inputs[0]); L.new(d.outputs[0], o.inputs[0]); me.materials.append(mt)
    g = bpy.data.meshes.new('g'); r = 3000; g.from_pydata([(-r, -r, ground), (r, -r, ground), (r, r, ground), (-r, r, ground)], [], [(0, 1, 2, 3)]); go = bpy.data.objects.new('g', g); gm = bpy.data.materials.new('gm'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (0.16, 0.17, 0.13, 1); g.materials.append(gm); sc.collection.objects.link(go)
    P = np.array([p for f in m.q for p in f[0]]); lo, hi = P.min(0), P.max(0); c = look or tuple((lo + hi) / 2); R = np.linalg.norm(hi - lo) / 2; cam = bpy.data.cameras.new('c'); cam.lens_unit = 'FOV'; cam.angle = math.radians(fov); cam.clip_end = 20000; co = bpy.data.objects.new('c', cam); v = norm(view); D = R / math.sin(cam.angle / 2) * 0.86 * dist; co.location = tuple(c[i] + v[i] * D for i in range(3))
    from mathutils import Vector
    co.rotation_euler = (Vector(c) - co.location).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(co); sc.camera = co; su = bpy.data.lights.new('s', 'SUN'); su.energy = 3.4; su.angle = 0.02; su.color = (1, 0.95, 0.86); so = bpy.data.objects.new('s', su); so.rotation_euler = (math.radians(48), 0, math.radians(38)); sc.collection.objects.link(so)
    w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.66, 0.9, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.75; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 2; sc.render.resolution_x, sc.render.resolution_y = size; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = path; bpy.ops.render.render(write_still=True)


def arrays_colors(m):
    ao = getattr(m, 'ao', None); C = []; k = 0
    for P, uv, t, Ns in m.q:
        for _ in P: q = ao[k] if ao is not None else 1; C.append((t[0] * q, t[1] * q, t[2] * q, 1)); k += 1
    return np.array(C, np.float32)


ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
