"""The facade sheet of the cities: a relief of 48 x 96 m built in Blender (real arches, mullions, sills, tiles) and
rendered straight from the front.  Every strip repeats sideways, so a wall of any length can use it (city_lib.py).
Writes web/assets/city/sheet.jpg (colour with the soft shadows of the relief) and sheet_e.jpg
(which windows are lit at night).

    python tools/blender/city_sheet.py [px per metre x 48 = width, default 2048] [samples]
"""
import math, os, random, sys
import bpy
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'web', 'assets', 'city')
W, H = 48.0, 96.0
# name, height in metres (from the top of the sheet down)
STRIPS = [('gothic', 9), ('tower', 6), ('palace', 5), ('arcade', 6), ('flat', 3.6), ('shop', 4.2), ('panel', 2.8), ('office', 3.6), ('glass', 3.75), ('brickwin', 3.6),
          ('ashlar', 4), ('brick', 3), ('plaster', 3), ('tile', 6), ('slate', 6), ('copper', 4), ('roof', 6), ('metal', 1.5), ('road', 4), ('white', 1), ('cornice', 1.5), ('decal', 8.45)]
TOP = {}
_z = H
for _n, _h in STRIPS:
    TOP[_n] = (_z, _z - _h); _z -= _h
DECALS = {'clock': 0, 'rose': 1, 'portal': 2, 'lattice': 3, 'niche': 4, 'dark': 5}


def strip_uv(name):
    """(v at the top, v at the bottom) of a strip, Blender's way up (0 below), a hair inside against bleeding"""
    a, b = TOP[name]; e = 0.03
    return (a - e) / H, (b + e) / H


if __name__ == '__main__':
    PX = int(sys.argv[1]) if len(sys.argv) > 1 else 2048
    SPP = int(sys.argv[2]) if len(sys.argv) > 2 else 24
    R = random.Random(4)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene

    # ---------------------------------------------------------------- materials (their colour only; the light is the AO)
    mats = {}

    def periodic(nt):
        """object coordinates bent round a cylinder: a noise read there repeats after 48 m without a seam"""
        N, L = nt.nodes, nt.links
        t = N.new('ShaderNodeTexCoord'); s = N.new('ShaderNodeSeparateXYZ'); L.new(t.outputs['Object'], s.inputs[0])
        k = N.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = 2 * math.pi / W; L.new(s.outputs[0], k.inputs[0])
        out = []
        for op in ('COSINE', 'SINE'):
            a = N.new('ShaderNodeMath'); a.operation = op; L.new(k.outputs[0], a.inputs[0])
            b = N.new('ShaderNodeMath'); b.operation = 'MULTIPLY'; b.inputs[1].default_value = W / (2 * math.pi); L.new(a.outputs[0], b.inputs[0]); out.append(b.outputs[0])
        y = N.new('ShaderNodeMath'); y.operation = 'ADD'; L.new(out[1], y.inputs[0]); L.new(s.outputs[1], y.inputs[1])
        c = N.new('ShaderNodeCombineXYZ'); L.new(out[0], c.inputs[0]); L.new(y.outputs[0], c.inputs[1]); L.new(s.outputs[2], c.inputs[2])
        return c.outputs[0], s

    def mat(name, col, var=0.12, scale=0.5, brick=None, streak=0.0, attr=False):
        """col: base; var: how much a noise moves it; brick: (w, h, mortar colour, mortar size, variation); streak: rain marks"""
        m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N, L = nt.nodes, nt.links; N.clear()
        o = N.new('ShaderNodeOutputMaterial'); d = N.new('ShaderNodeBsdfDiffuse'); L.new(d.outputs[0], o.inputs[0])
        co, sep = periodic(nt)
        if attr:
            a = N.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; cur = a.outputs[0]
        elif brick:
            bw, bh, mc, ms, bv = brick
            b = N.new('ShaderNodeTexBrick'); b.inputs['Scale'].default_value = 1; b.inputs['Brick Width'].default_value = bw; b.inputs['Row Height'].default_value = bh; b.inputs['Mortar Size'].default_value = ms
            b.inputs['Color1'].default_value = (*[min(1, c * (1 + bv)) for c in col], 1); b.inputs['Color2'].default_value = (*[c * (1 - bv) for c in col], 1); b.inputs['Mortar'].default_value = (*mc, 1); b.inputs['Mortar Smooth'].default_value = 0.2
            t = N.new('ShaderNodeCombineXYZ'); L.new(sep.outputs[0], t.inputs[0]); L.new(sep.outputs[2], t.inputs[1]); L.new(t.outputs[0], b.inputs['Vector']); cur = b.outputs[0]
        else:
            r = N.new('ShaderNodeRGB'); r.outputs[0].default_value = (*col, 1); cur = r.outputs[0]
        for sc_, amt in ((scale, var), (scale * 6, var * 0.6)):
            n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = sc_; n.inputs['Detail'].default_value = 5; L.new(co, n.inputs['Vector'])
            mr = N.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.3; mr.inputs['From Max'].default_value = 0.7; mr.inputs['To Min'].default_value = 1 - amt; mr.inputs['To Max'].default_value = 1 + amt * 0.6; L.new(n.outputs[0], mr.inputs[0])
            mx = N.new('ShaderNodeVectorMath'); mx.operation = 'SCALE'; L.new(cur, mx.inputs[0]); L.new(mr.outputs[0], mx.inputs['Scale']); cur = mx.outputs[0]
        if streak:
            v = N.new('ShaderNodeVectorMath'); v.operation = 'MULTIPLY'; v.inputs[1].default_value = (2.4, 2.4, 0.16); L.new(co, v.inputs[0])
            n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1; n.inputs['Detail'].default_value = 4; L.new(v.outputs[0], n.inputs['Vector'])
            mr = N.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.45; mr.inputs['From Max'].default_value = 0.72; mr.inputs['To Min'].default_value = 1; mr.inputs['To Max'].default_value = 1 - streak; L.new(n.outputs[0], mr.inputs[0])
            mx = N.new('ShaderNodeVectorMath'); mx.operation = 'SCALE'; L.new(cur, mx.inputs[0]); L.new(mr.outputs[0], mx.inputs['Scale']); cur = mx.outputs[0]
        L.new(cur, d.inputs[0]); mats[name] = m; return m

    STONE = (0.66, 0.63, 0.57)
    mat('stone', STONE, 0.1, 0.35, (1.2, 0.5, (0.42, 0.4, 0.36), 0.012, 0.05), 0.16)
    mat('trim', (0.72, 0.69, 0.63), 0.07, 0.5, None, 0.12)
    mat('plaster', (0.7, 0.68, 0.63), 0.07, 0.3, None, 0.14)
    mat('brick', (0.42, 0.22, 0.16), 0.13, 0.4, (0.25, 0.083, (0.47, 0.43, 0.38), 0.009, 0.2), 0.12)
    mat('concrete', (0.55, 0.55, 0.53), 0.1, 0.4, None, 0.2)
    mat('frame', (0.62, 0.6, 0.56), 0.04, 1)
    mat('darkframe', (0.09, 0.095, 0.1), 0.05, 1)
    mat('deep', (0.045, 0.045, 0.05), 0.2, 0.6)
    mat('tile', (0.43, 0.2, 0.125), 0.16, 0.45, (0.24, 0.4, (0.16, 0.08, 0.055), 0.012, 0.22), 0.1)
    mat('slate', (0.2, 0.205, 0.22), 0.14, 0.45, (0.4, 0.3, (0.085, 0.09, 0.1), 0.012, 0.2), 0.12)
    mat('copper', (0.27, 0.45, 0.37), 0.14, 0.35, None, 0.22)
    mat('gravel', (0.4, 0.39, 0.37), 0.22, 0.35)
    mat('metal', (0.6, 0.6, 0.6), 0.08, 0.7, None, 0.18)
    mat('road', (0.15, 0.15, 0.155), 0.16, 0.5)
    mat('white', (0.8, 0.8, 0.8), 0.02, 1)
    mat('gold', (0.62, 0.44, 0.16), 0.1, 1)
    mat('glass', (0, 0, 0), 0.05, 0.5, attr=True)
    mat('awning', (0, 0, 0), 0.08, 1, attr=True)

    # ---------------------------------------------------------------- mesh pieces, all gathered per material
    buf = {k: ([], [], []) for k in mats}          # verts, faces, face colours

    def add(m, vs, fs, col=(1, 1, 1)):
        V, F, C = buf[m]; o = len(V); V.extend(vs); F.extend([tuple(i + o for i in f) for f in fs]); C.extend([col] * len(fs))

    def box(m, x0, x1, z0, z1, y0, y1, col=(1, 1, 1)):
        """y0 is the front (towards the camera), y1 the back"""
        v = [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), (x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)]
        add(m, v, [(0, 1, 2, 3), (3, 2, 6, 7), (4, 5, 1, 0), (0, 3, 7, 4), (1, 5, 6, 2)], col)

    def wedge(m, x0, x1, z0, z1, y0, y1):
        """a sloping top: at z1 it is at y1 (back), at z0 at y0 (front)"""
        v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z1), (x0, y1, z1), (x0, y1, z0), (x1, y1, z0)]
        add(m, v, [(0, 1, 2, 3), (0, 3, 4), (1, 5, 2)])

    def holed(m, outer, holes, y, depth):
        """a wall with openings; the reveals go back by depth"""
        polys = [[Vector((x, z, 0)) for x, z in p] for p in [outer] + holes]
        tri = tessellate_polygon(polys); flat = [q for p in polys for q in p]; add(m, [(q[0], y, q[1]) for q in flat], [tuple(t) for t in tri])
        for p in holes:
            n = len(p); v = [(x, y, z) for x, z in p] + [(x, y + depth, z) for x, z in p]; add(m, v, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)])

    def ring(m, pts, w, y0, y1, closed=False):
        """a moulding along a line of points in the wall plane"""
        n = len(pts); L = []
        for i, (x, z) in enumerate(pts):
            a = pts[i - 1] if i or closed else pts[i]; b = pts[(i + 1) % n] if i < n - 1 or closed else pts[i]; dx, dz = b[0] - a[0], b[1] - a[1]; l = math.hypot(dx, dz) or 1; L.append((-dz / l * w / 2, dx / l * w / 2))
        v = []
        for (x, z), (nx, nz) in zip(pts, L): v += [(x + nx, y1, z + nz), (x + nx, y0, z + nz), (x - nx, y0, z - nz), (x - nx, y1, z - nz)]
        f = []
        for i in range(n if closed else n - 1):
            a, b = i * 4, ((i + 1) % n) * 4
            for k in range(3): f.append((a + k, a + k + 1, b + k + 1, b + k))
        add(m, v, f)

    def rect(cx, z0, w, h): return [(cx - w / 2, z0), (cx + w / 2, z0), (cx + w / 2, z0 + h), (cx - w / 2, z0 + h)]

    def round_arch(cx, z0, w, h, n=12):
        r = w / 2; return [(cx - r, z0), (cx + r, z0)] + [(cx + r * math.cos(math.pi * i / n), z0 + h - r + r * math.sin(math.pi * i / n)) for i in range(n + 1)]

    def pointed(cx, z0, w, h, n=8, k=1.0):
        """two arcs of radius k * w that meet at the top"""
        r = w * k; c = r - w / 2; rise = math.sqrt(max(0.01, r * r - c * c)); zs = z0 + h - rise; a = math.acos(c / r); p = [(cx - w / 2, z0), (cx + w / 2, z0)]
        p += [(cx - c + r * math.cos(a * i / n), zs + r * math.sin(a * i / n)) for i in range(n + 1)]; p += [(cx + c - r * math.cos(a * i / n), zs + r * math.sin(a * i / n)) for i in range(n - 1, -1, -1)]; return p

    lit = []                                        # (verts, colour) of the panes for the night picture

    def pane(x0, x1, z0, z1, y, p_lit=0.42, cool=0.12, tone=None):
        """glass: dark, a little of the sky, a curtain here and there; at night some are lit"""
        g = 0.055 + 0.05 * R.random(); c = tone or (g * 0.85, g * 1.0, g * 1.2)
        if R.random() < 0.22 and not tone: k = 0.25 + 0.2 * R.random(); c = (k, k * 0.96, k * 0.88)
        add('glass', [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], [(0, 1, 2, 3)], c)
        if R.random() < p_lit:
            b = 0.35 + 0.65 * R.random(); e = (b * 0.8, b * 0.9, b) if R.random() < cool else (b, b * (0.58 + 0.16 * R.random()), b * (0.22 + 0.2 * R.random())); lit.append(((x0, x1, z0, z1, y), e))

    def casement(cx, z0, w, h, y, m='frame', cols=2, rows=(0.7,), p=0.42, t=0.07):
        """frame, mullions and the panes"""
        x0, x1 = cx - w / 2, cx + w / 2; pane(x0, x1, z0, z0 + h, y + 0.05, p)
        for i in range(cols + 1): x = x0 + w * i / cols; box(m, x - t / 2, x + t / 2, z0, z0 + h, y, y + 0.06)
        for k in (0.0, *rows, 1.0): z = z0 + h * k; box(m, x0, x1, z - t / 2, z + t / 2, y, y + 0.06)

    # ================================================================ the strips
    def S(n): return TOP[n][1], TOP[n][0]           # bottom, top

    # gothic: tall traceried windows between buttresses
    b, t = S('gothic')
    for i in range(8):
        cx = 3 + i * 6; op = pointed(cx, b + 1.2, 3.3, 6.6); holed('stone', rect(cx, b, 6, t - b), [op], 0, 0.75); pane(cx - 1.7, cx + 1.7, b + 1.1, b + 7.9, 0.62, 0.5, 0.0, (0.05, 0.06, 0.085))
        ring('trim', op[1:-1] + [op[0]] if False else op[2:], 0.34, -0.14, 0.2); ring('trim', op[2:], 0.16, -0.26, 0.0)
        for dx in (-0.55, 0.55): box('trim', cx + dx - 0.07, cx + dx + 0.07, b + 1.2, b + 5.4, 0.34, 0.6)
        for dx in (-1.1, 0, 1.1):
            q = pointed(cx + dx, b + 1.2, 0.98, 4.6, 6); ring('trim', q[2:], 0.13, 0.32, 0.6)
        for (dx, dz, rr) in ((-0.62, 5.75, 0.42), (0.62, 5.75, 0.42), (0, 6.6, 0.45)): ring('trim', [(cx + dx + rr * math.cos(a * math.pi / 8), b + dz + 0.05 + rr * math.sin(a * math.pi / 8)) for a in range(16)], 0.12, 0.34, 0.6, True)
        box('trim', cx - 1.9, cx + 1.9, b + 0.9, b + 1.2, -0.2, 0.5)
        x = i * 6
        for xx in ((x, x + 48) if i == 0 else (x,)):
            box('stone', xx - 0.62, xx + 0.62, b, b + 4.2, -0.7, 0); wedge('trim', xx - 0.68, xx + 0.68, b + 4.2, b + 4.9, -0.76, -0.42); box('stone', xx - 0.5, xx + 0.5, b + 4.2, b + 7.4, -0.46, 0); wedge('trim', xx - 0.56, xx + 0.56, b + 7.4, b + 8.1, -0.52, -0.1)
            q = pointed(xx, b + 1.0, 0.62, 2.7, 5); ring('trim', q + [q[0]], 0.08, -0.78, -0.7)
    box('trim', 0, 48, b, b + 0.45, -0.3, 0); box('trim', 0, 48, t - 0.42, t - 0.14, -0.34, 0); box('trim', 0, 48, t - 0.62, t - 0.42, -0.2, 0)
    for i in range(96): ring('trim', [(0.25 + i * 0.5 + 0.17 * math.cos(math.pi * a / 6), t - 0.98 + 0.17 * math.sin(math.pi * a / 6)) for a in range(7)], 0.08, -0.12, 0)

    # tower: blind tracery and narrow lancets
    b, t = S('tower')
    for i in range(16):
        cx = 1.5 + i * 3; a, c = pointed(cx - 0.55, b + 0.9, 0.62, 3.9, 6), pointed(cx + 0.55, b + 0.9, 0.62, 3.9, 6); holed('stone', rect(cx, b, 3, t - b), [a, c], 0, 0.5)
        for dx in (-0.55, 0.55): pane(cx + dx - 0.32, cx + dx + 0.32, b + 0.85, b + 4.9, 0.42, 0.45, 0.0, (0.05, 0.06, 0.08)); q = pointed(cx + dx, b + 0.9, 0.62, 3.9, 6); ring('trim', q[2:], 0.13, -0.1, 0.1); box('trim', cx + dx - 0.03, cx + dx + 0.03, b + 0.9, b + 4.4, 0.3, 0.42)
        q = pointed(cx, b + 0.7, 2.1, 4.75, 7); ring('trim', q[2:], 0.2, -0.2, 0); ring('trim', [(cx + 0.24 * math.cos(a * math.pi / 6), b + 4.72 + 0.24 * math.sin(a * math.pi / 6)) for a in range(12)], 0.09, -0.12, 0, True)
        for xx in ((0, 48) if i == 0 else (i * 3,)): box('trim', xx - 0.17, xx + 0.17, b, t, -0.24, 0); box('trim', xx - 0.09, xx + 0.09, b, t, -0.36, -0.2)
    box('trim', 0, 48, b, b + 0.4, -0.28, 0); box('trim', 0, 48, t - 0.35, t, -0.3, 0)

    # palace: pilasters, pediments over the windows
    b, t = S('palace')
    for i in range(12):
        cx = 2 + i * 4; op = rect(cx, b + 1.05, 1.5, 2.75); holed('stone', rect(cx, b, 4, t - b), [op], 0, 0.4); casement(cx, b + 1.05, 1.5, 2.75, 0.3, 'frame', 2, (0.68,))
        for s in (-1, 1): box('trim', cx + s * 0.93 - 0.15, cx + s * 0.93 + 0.15, b + 1.0, b + 3.9, -0.12, 0.05)
        box('trim', cx - 1.2, cx + 1.2, b + 0.8, b + 1.03, -0.26, 0.05); box('trim', cx - 1.2, cx + 1.2, b + 3.88, b + 4.06, -0.24, 0)
        for s in (-0.8, 0.8): box('trim', cx + s - 0.12, cx + s + 0.12, b + 0.45, b + 0.8, -0.18, 0)
        if i % 2: q = [(cx - 1.2, b + 4.06), (cx, b + 4.68), (cx + 1.2, b + 4.06)]
        else: q = [(cx + 1.2 * math.cos(math.pi * a / 10), b + 4.06 + 0.52 * math.sin(math.pi * a / 10)) for a in range(11)]
        ring('trim', q, 0.15, -0.26, 0); v = [(x, -0.08, z) for x, z in q]; add('trim', v, [tuple(range(len(v)))[::-1] if not i % 2 else (0, 1, 2)])
        for xx in ((0, 48) if i == 0 else (i * 4,)): box('trim', xx - 0.3, xx + 0.3, b, t, -0.16, 0); box('trim', xx - 0.38, xx + 0.38, t - 0.55, t - 0.1, -0.26, 0); box('trim', xx - 0.36, xx + 0.36, b, b + 0.5, -0.24, 0)
    box('trim', 0, 48, b, b + 0.22, -0.2, 0); box('trim', 0, 48, t - 0.12, t, -0.24, 0)

    # arcade: round arches on columns, deep shade behind
    b, t = S('arcade')
    for i in range(12):
        cx = 2 + i * 4; op = round_arch(cx, b + 0.2, 2.7, 4.6); holed('stone', rect(cx, b, 4, t - b), [op], 0, 1.1); box('deep', cx - 1.5, cx + 1.5, b, b + 5, 1.0, 1.05); pane(cx - 0.9, cx + 0.9, b + 0.5, b + 3.3, 0.98, 0.5, 0.0, (0.05, 0.05, 0.06))
        ring('trim', op[2:], 0.36, -0.13, 0.1); box('trim', cx - 0.2, cx + 0.2, b + 4.55, b + 5.15, -0.24, 0)
        for xx in ((0, 48) if i == 0 else (i * 4,)):
            for s in (-0.34, 0.34): box('trim', xx + s - 0.17, xx + s + 0.17, b + 0.45, b + 3.2, -0.36, 0)
            box('trim', xx - 0.62, xx + 0.62, b + 3.2, b + 3.5, -0.46, 0); box('trim', xx - 0.62, xx + 0.62, b, b + 0.45, -0.46, 0)
    box('trim', 0, 48, t - 0.5, t - 0.1, -0.3, 0); box('trim', 0, 48, t - 0.7, t - 0.5, -0.16, 0)

    # flat: a town house of the 1890s
    b, t = S('flat')
    for i in range(16):
        cx = 1.5 + i * 3; op = rect(cx, b + 0.85, 1.15, 2.0); holed('plaster', rect(cx, b, 3, t - b), [op], 0, 0.3); casement(cx, b + 0.85, 1.15, 2.0, 0.22, 'frame', 2, (0.7,))
        ring('trim', op + [op[0]], 0.2, -0.08, 0.03); box('trim', cx - 0.85, cx + 0.85, b + 0.66, b + 0.82, -0.2, 0.05); box('trim', cx - 0.88, cx + 0.88, b + 2.98, b + 3.14, -0.22, 0); box('trim', cx - 0.13, cx + 0.13, b + 2.8, b + 3.05, -0.16, 0)
        if i % 4 == 1: box('trim', cx - 1.15, cx + 1.15, b + 0.3, b + 0.46, -0.75, 0); [box('darkframe', cx - 1.1 + k * 0.2 - 0.02, cx - 1.1 + k * 0.2 + 0.02, b + 0.46, b + 1.3, -0.74, -0.7) for k in range(12)]; box('darkframe', cx - 1.15, cx + 1.15, b + 1.28, b + 1.34, -0.76, -0.68)
    box('trim', 0, 48, b, b + 0.2, -0.13, 0)

    # shop: the ground floor
    b, t = S('shop')
    for i in range(12):
        cx = 2 + i * 4; door = i % 4 == 2; op = round_arch(cx, b + 0.05, 2.2, 3.5) if door else rect(cx, b + 0.55, 3.0, 2.6); holed('stone', rect(cx, b, 4, t - b), [op], 0, 0.45)
        if door: box('darkframe', cx - 1.1, cx + 1.1, b, b + 2.5, 0.36, 0.42); pane(cx - 1.1, cx + 1.1, b + 2.5, b + 3.55, 0.38, 0.8); [box('frame', cx + s - 0.35, cx + s + 0.35, b + 0.3, b + 2.2, 0.3, 0.36) for s in (-0.5, 0.5)]
        else:
            casement(cx, b + 0.55, 3.0, 2.6, 0.32, 'darkframe', 3, (0.78,), 0.7, 0.08)
            if R.random() < 0.55: c = R.choice([(0.3, 0.07, 0.06), (0.07, 0.17, 0.12), (0.5, 0.42, 0.3), (0.1, 0.13, 0.26)]); v = [(cx - 1.6, -0.06, b + 3.3), (cx + 1.6, -0.06, b + 3.3), (cx + 1.6, -0.95, b + 2.75), (cx - 1.6, -0.95, b + 2.75)]; add('awning', v, [(3, 2, 1, 0)], c)
        for xx in ((0, 48) if i == 0 else (i * 4,)): box('trim', xx - 0.3, xx + 0.3, b, t - 0.45, -0.14, 0)
    box('trim', 0, 48, t - 0.45, t - 0.05, -0.3, 0); box('trim', 0, 48, b, b + 0.4, -0.08, 0)

    # panel: a housing estate slab
    b, t = S('panel')
    for i in range(16):
        cx = 1.5 + i * 3; bal = i % 2; op = rect(cx, b + (0.1 if bal else 0.85), 1.9 if bal else 1.7, 2.2 if bal else 1.4); holed('concrete', rect(cx, b, 3, t - b), [op], 0, 0.9 if bal else 0.16); casement(cx, op[0][1], op[1][0] - op[0][0], op[2][1] - op[0][1], 0.8 if bal else 0.1, 'frame', 2, (), 0.45)
        if bal: c = R.choice([(0.5, 0.5, 0.48), (0.46, 0.36, 0.26), (0.3, 0.38, 0.44)]); v = [(cx - 1.2, -0.5, b + 0.05), (cx + 1.2, -0.5, b + 0.05), (cx + 1.2, -0.5, b + 1.05), (cx - 1.2, -0.5, b + 1.05)]; add('awning', v, [(0, 1, 2, 3)], c); box('concrete', cx - 1.2, cx + 1.2, b - 0.02, b + 0.12, -0.5, 0)
        for xx in ((0, 48) if i == 0 else (i * 3,)): box('darkframe', xx - 0.02, xx + 0.02, b, t, -0.01, 0.02)
    box('darkframe', 0, 48, t - 0.04, t, -0.01, 0.02)

    # office: concrete grid, ribbon glass
    b, t = S('office')
    for i in range(16):
        cx = 1.5 + i * 3; op = rect(cx, b + 0.9, 2.45, 2.15); holed('trim', rect(cx, b, 3, t - b), [op], 0, 0.42); casement(cx, b + 0.9, 2.45, 2.15, 0.3, 'darkframe', 2, (), 0.5, 0.06)
        for xx in ((0, 48) if i == 0 else (i * 3,)): box('trim', xx - 0.2, xx + 0.2, b, t, -0.22, 0)
    # glass: a curtain wall
    b, t = S('glass')
    for i in range(32):
        x = i * 1.5; g = 0.1 + 0.05 * R.random(); pane(x, x + 1.5, b + 1.05, t, 0.02, 0.4, 0.5, (g * 0.75, g * 1.0, g * 1.2)); g *= 0.7; add('glass', [(x, 0.0, b), (x + 1.5, 0.0, b), (x + 1.5, 0.0, b + 1.05), (x, 0.0, b + 1.05)], [(0, 1, 2, 3)], (g * 0.75, g * 0.95, g * 1.1))
        for xx in ((0, 48) if i == 0 else (x,)): box('metal', xx - 0.045, xx + 0.045, b, t, -0.13, 0.02)
    box('metal', 0, 48, b + 1.0, b + 1.1, -0.05, 0.02); box('metal', 0, 48, b, b + 0.07, -0.05, 0.02)
    # brickwin
    b, t = S('brickwin')
    for i in range(16):
        cx = 1.5 + i * 3; op = rect(cx, b + 0.85, 1.25, 1.95); holed('brick', rect(cx, b, 3, t - b), [op], 0, 0.22); casement(cx, b + 0.85, 1.25, 1.95, 0.14, 'frame', 2, (0.5,), 0.45); box('trim', cx - 0.8, cx + 0.8, b + 0.66, b + 0.85, -0.1, 0.05); box('trim', cx - 0.78, cx + 0.78, b + 2.8, b + 3.08, -0.05, 0)
    # plain walls
    for n, m in (('ashlar', 'stone'), ('brick', 'brick'), ('plaster', 'plaster'), ('white', 'white'), ('road', 'road'), ('metal', 'metal')): b, t = S(n); box(m, 0, 48, b, t, 0, 0.1)
    b, t = S('ashlar'); [box('trim', 0, 48, z - 0.012, z + 0.012, 0.0, 0.05) for z in ()]
    b, t = S('metal'); box('metal', 0, 48, b, b + 0.16, -0.08, 0); box('metal', 0, 48, t - 0.16, t, -0.08, 0)
    for i in range(96):
        for z in (b + 0.08, t - 0.08): box('metal', i * 0.5 + 0.2, i * 0.5 + 0.28, z - 0.04, z + 0.04, -0.12, -0.08)
    for i in range(12): box('metal', i * 4 - 0.12 if i else 0, i * 4 + 0.12, b, t, -0.07, 0)
    b, t = S('road')
    for i in range(12): box('white', i * 4 + 0.6, i * 4 + 2.6, (b + t) / 2 - 0.07, (b + t) / 2 + 0.07, -0.004, 0)
    for z in (b + 0.25, t - 0.25): box('white', 0, 48, z - 0.05, z + 0.05, -0.004, 0)
    # roofs: every tile row steps
    b, t = S('tile'); n = 15; h = (t - b) / n
    for j in range(n):
        z = b + j * h; add('tile', [(0, -0.07, z), (48, -0.07, z), (48, 0.03, z + h), (0, 0.03, z + h)], [(0, 1, 2, 3)]); add('tile', [(0, -0.07, z), (0, 0.03, z), (48, 0.03, z), (48, -0.07, z)], [(0, 1, 2, 3)])
        for i in range(200): x = i * 0.24; box('tile', x + 0.02, x + 0.12, z, z + h * 0.96, -0.1 + 0.0, 0.0) if (i + j) % 1 == 0 else None
    for i in range(5): x = 4 + i * 9.6; box('frame', x - 0.55, x + 0.55, b + 2.1, b + 3.6, -0.22, 0); pane(x - 0.42, x + 0.42, b + 2.25, b + 3.45, -0.23, 0.35)
    b, t = S('slate'); n = 20; h = (t - b) / n
    for j in range(n): z = b + j * h; add('slate', [(0, -0.045, z), (48, -0.045, z), (48, 0.0, z + h), (0, 0.0, z + h)], [(0, 1, 2, 3)]); add('slate', [(0, -0.045, z), (0, 0.02, z), (48, 0.02, z), (48, -0.045, z)], [(0, 1, 2, 3)])
    b, t = S('copper'); box('copper', 0, 48, b, t, 0, 0.1)
    for i in range(80): box('copper', i * 0.6 - 0.025 if i else 0, i * 0.6 + 0.025, b, t, -0.09, 0)
    for z in (b + 1.3, b + 2.7): box('copper', 0, 48, z - 0.02, z + 0.02, -0.04, 0)
    b, t = S('roof'); box('gravel', 0, 48, b, t, 0, 0.1)
    for i in range(16):
        x, z, w, d = R.uniform(1, 46), R.uniform(b + 0.8, t - 1.2), R.uniform(0.5, 1.7), R.uniform(0.5, 1.2); box('metal' if R.random() < 0.6 else 'concrete', max(0, x - w / 2), min(48, x + w / 2), z - d / 2, z + d / 2, -R.uniform(0.3, 1.1), 0)
    for i in range(5): z = b + 0.3 + i * 1.35; box('concrete', 0, 48, z - 0.02, z + 0.02, -0.03, 0)
    b, t = S('cornice'); prof = [(0, 0.0), (0.18, -0.1), (0.4, -0.12), (0.5, -0.34), (0.85, -0.42), (0.95, -0.7), (1.3, -0.78), (1.42, -0.6), (1.5, -0.5)]
    for (z0, y0), (z1, y1) in zip(prof, prof[1:]): add('trim', [(0, y0, b + z0), (48, y0, b + z0), (48, y1, b + z1), (0, y1, b + z1)], [(0, 1, 2, 3)])
    for i in range(80): box('trim', i * 0.6 + 0.12, i * 0.6 + 0.4, b + 0.52, b + 0.84, -0.62, -0.38)
    # decals: 8 m squares
    b, t = S('decal'); circ = lambda cx, cz, r, n=40: [(cx + r * math.cos(2 * math.pi * i / n), cz + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
    def disc(m, cx, cz, r, y): p = circ(cx, cz, r); add(m, [(x, y, z) for x, z in p], [tuple(range(len(p)))])
    cz = b + 4; cx = 4; box('trim', 0, 8, b, t, 0, 0.1); disc('gold', cx, cz, 3.75, -0.06); disc('white', cx, cz, 3.45, -0.1); lit.append((('disc', cx, cz, 3.45, -0.1), (1, 0.93, 0.72)))
    for i in range(12): a = i * math.pi / 6; ring('darkframe', [(cx + 2.75 * math.sin(a), cz + 2.75 * math.cos(a)), (cx + 3.2 * math.sin(a), cz + 3.2 * math.cos(a))], 0.16, -0.14, -0.1)
    ring('darkframe', circ(cx, cz, 2.6), 0.05, -0.13, -0.1, True)
    for a, l, w in ((-0.95, 1.9, 0.26), (1.05, 2.8, 0.17)): ring('darkframe', [(cx - 0.4 * math.sin(a), cz - 0.4 * math.cos(a)), (cx + l * math.sin(a), cz + l * math.cos(a))], w, -0.2, -0.12)
    cx = 12; hole = circ(cx, cz, 3.3); holed('stone', rect(cx, b, 8, t - b), [hole], 0, 0.7); pane(cx - 3.4, cx + 3.4, cz - 3.4, cz + 3.4, 0.6, 1.0, 0.0, (0.07, 0.06, 0.1))
    for rr, w in ((3.4, 0.4), (2.2, 0.14), (0.75, 0.2)): ring('trim', circ(cx, cz, rr), w, -0.1 if rr > 3 else 0.2, 0.5, True)
    for i in range(16): a = i * math.pi / 8; ring('trim', [(cx + 0.75 * math.cos(a), cz + 0.75 * math.sin(a)), (cx + 3.2 * math.cos(a), cz + 3.2 * math.sin(a))], 0.12, 0.2, 0.5); ring('trim', circ(cx + 2.7 * math.cos(a + math.pi / 16), cz + 2.7 * math.sin(a + math.pi / 16), 0.42, 12), 0.09, 0.24, 0.5, True)
    cx = 20; holed('stone', rect(cx, b, 8, t - b), [pointed(cx, b, 5.4, 7.6, 10)], 0, 1.5)
    for k in range(5): q = pointed(cx, b, 5.4 - k * 0.5, 7.6 - k * 0.42, 10); ring('trim', q[2:], 0.22, -0.12 + k * 0.28, 0.3 + k * 0.28)
    box('stone', cx - 3.4, cx + 3.4, b, t, 1.45, 1.5); box('darkframe', cx - 1.7, cx + 1.7, b, b + 4.3, 1.2, 1.3); box('trim', cx - 0.12, cx + 0.12, b, b + 4.3, 1.0, 1.2); box('trim', cx - 1.8, cx + 1.8, b + 4.3, b + 4.7, 0.95, 1.3); box('stone', cx - 2, cx + 2, b + 4.7, b + 7.4, 1.25, 1.35)
    cx = 28; box('deep', 24, 32, b, t, 0.3, 0.4); [box('white', 24 + i * 0.8 - 0.06 if i else 24, 24 + i * 0.8 + 0.06, b, t, 0, 0.12) for i in range(10)]; [box('white', 24, 32, b + j * 0.8 - 0.06, b + j * 0.8 + 0.06, 0, 0.12) for j in range(11)]
    cx = 36; holed('stone', rect(cx, b, 8, t - b), [round_arch(cx, b + 1.2, 2.6, 5.6)], 0, 0.9); box('deep', 34, 38, b + 1, b + 7, 0.9, 1.0); ring('trim', round_arch(cx, b + 1.2, 2.6, 5.6)[2:], 0.4, -0.14, 0.1)
    for (dz, r) in ((1.7, 0.75), (2.4, 0.62), (3.2, 0.55), (3.9, 0.6), (4.5, 0.42), (5.05, 0.3), (5.4, 0.28)): disc('trim', cx, b + dz, r, 0.4 - r * 0.3)
    box('deep', 40, 48, b, t, 0, 0.1)

    # ---------------------------------------------------------------- into the scene
    objs = []
    for k, (V, F, C) in buf.items():
        if not V: continue
        me = bpy.data.meshes.new(k); me.from_pydata(V, [], F); me.materials.append(mats[k]); at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        for p, c in zip(me.polygons, C):
            for li in p.loop_indices: at.data[li].color = (*c, 1)
        ob = bpy.data.objects.new(k, me); sc.collection.objects.link(ob); objs.append(ob)
    print('faces', sum(len(o.data.polygons) for o in objs), flush=True)
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = H; co = bpy.data.objects.new('c', cam); co.location = (W / 2, -40, H / 2); co.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(co); sc.camera = co
    sc.render.resolution_x, sc.render.resolution_y = PX, PX * 2; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 2; sc.render.threads_mode = 'AUTO'; sc.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'
    sc.view_settings.view_transform = 'Standard'; sc.render.film_transparent = False
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.0          # (a grey sky all round: only soft shadows)
    os.makedirs(OUT, exist_ok=True); tmp = os.environ.get('SHEET_TMP', '/tmp'); im = sc.render.image_settings; im.file_format = 'PNG'; im.color_mode = 'RGB'; im.color_depth = '8'; sc.render.dither_intensity = 0

    def shoot(name, spp, denoise):
        sc.cycles.samples = spp; sc.cycles.use_denoising = denoise; sc.render.filepath = os.path.join(tmp, name + '.png'); bpy.ops.render.render(write_still=True); print(name, 'done', flush=True)
    shoot('sheet_day', SPP, True)
    # the night: only the lit panes
    k = bpy.data.materials.new('k'); k.use_nodes = True; k.node_tree.nodes.clear(); k.node_tree.links.new(k.node_tree.nodes.new('ShaderNodeEmission').outputs[0], k.node_tree.nodes.new('ShaderNodeOutputMaterial').inputs[0]); k.node_tree.nodes['Emission'].inputs[1].default_value = 0          # (the frames stay black in front of them)
    for o in objs: o.data.materials.clear(); o.data.materials.append(k)
    em = {}
    for (g, c) in lit:
        key = tuple(round(x, 1) for x in c)
        if key not in em: m = bpy.data.materials.new('e%d' % len(em)); m.use_nodes = True; m.node_tree.nodes.clear(); o = m.node_tree.nodes.new('ShaderNodeOutputMaterial'); e = m.node_tree.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*key, 1); m.node_tree.links.new(e.outputs[0], o.inputs[0]); em[key] = ([], [], m)
        V, F, _ = em[key]; o = len(V)
        if g[0] == 'disc': p = circ(g[1], g[2], g[3]); V.extend((x, g[4] - 0.01, z) for x, z in p); F.append(tuple(range(o, o + len(p))))
        else: x0, x1, z0, z1, y = g; e = 0.04; y -= 0.012; V.extend([(x0 + e, y, z0 + e), (x1 - e, y, z0 + e), (x1 - e, y, z1 - e), (x0 + e, y, z1 - e)]); F.append((o, o + 1, o + 2, o + 3))
    for V, F, m in em.values(): me = bpy.data.meshes.new('l'); me.from_pydata(V, [], F); me.materials.append(m); sc.collection.objects.link(bpy.data.objects.new('l', me))
    w.node_tree.nodes['Background'].inputs[1].default_value = 0; shoot('sheet_night', 4, False)
    from PIL import Image, ImageFilter
    op = lambda n: Image.open(os.path.join(tmp, n + '.png')).convert('RGB'); a = op('sheet_day').filter(ImageFilter.UnsharpMask(1.1, 45, 0)); a.save(os.path.join(OUT, 'sheet.jpg'), quality=86, subsampling=0)
    n = op('sheet_night'); n.resize((n.width // 2, n.height // 2), Image.LANCZOS).save(os.path.join(OUT, 'sheet_e.jpg'), quality=82)
    print(a.size, [os.path.getsize(os.path.join(OUT, f)) // 1024 for f in ('sheet.jpg', 'sheet_e.jpg')], 'KB')
