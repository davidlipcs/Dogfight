"""Portraits of the eight aces of the duels (web/js/duel.js): a pilot in his own painted helmet, visor down, lit like a film
poster.  python tools/blender/build_aces.py EMBLEM_DIR [id,id] [samples]
EMBLEM_DIR holds em_<id>.png (drawn by paint.js decalCanvas).  Writes web/assets/war/ace_<id>.jpg"""
import math, os, random, sys
import bpy
import numpy as np
from mathutils import Vector
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); EM = sys.argv[1] if len(sys.argv) > 1 else '.'; SPP = int(sys.argv[3]) if len(sys.argv) > 3 and sys.argv[3].isdigit() else 64; TMP = os.environ.get('ACE_TMP', EM); PI = math.pi
# base, second, third colour of the helmet; visor tint; light behind him; suit; how the helmet is painted; the way he looks
ACES = {
    'hammer': dict(c=((92, 98, 60), (232, 190, 40), (24, 24, 22)), visor=(0.05, 0.04, 0.02), rim=(1.0, 0.72, 0.22), suit=(0.10, 0.115, 0.06), art='hazard', turn=26),
    'wolf': dict(c=((88, 96, 104), (232, 236, 240), (26, 30, 34)), visor=(0.02, 0.03, 0.045), rim=(0.55, 0.78, 1.0), suit=(0.11, 0.125, 0.14), art='jaws', turn=-24),
    'baron': dict(c=((132, 16, 14), (240, 226, 184), (16, 14, 14)), visor=(0.10, 0.03, 0.01), rim=(1.0, 0.34, 0.2), suit=(0.055, 0.05, 0.05), art='band', turn=22),
    'tiger': dict(c=((222, 230, 236), (22, 27, 32), (120, 190, 225)), visor=(0.01, 0.05, 0.08), rim=(0.5, 0.9, 1.0), suit=(0.30, 0.33, 0.36), art='tiger', turn=-28),
    'dragon': dict(c=((158, 22, 16), (246, 186, 48), (40, 8, 6)), visor=(0.12, 0.06, 0.01), rim=(1.0, 0.55, 0.12), suit=(0.08, 0.10, 0.09), art='flames', turn=26),
    'ghost': dict(c=((26, 29, 33), (120, 136, 150), (12, 13, 15)), visor=(0.03, 0.08, 0.10), rim=(0.42, 0.75, 0.95), suit=(0.03, 0.034, 0.04), art='digital', turn=-14),
    'jade': dict(c=((32, 86, 72), (230, 200, 120), (10, 22, 18)), visor=(0.05, 0.05, 0.015), rim=(0.42, 1.0, 0.72), suit=(0.07, 0.11, 0.095), art='tiger', turn=28),
    'cobra': dict(c=((18, 19, 21), (206, 34, 22), (90, 12, 8)), visor=(0.12, 0.045, 0.005), rim=(1.0, 0.22, 0.12), suit=(0.022, 0.022, 0.025), art='hood', turn=-24),
}


ARTS = {}          # more ways to paint one (build_pilots.py): name -> f(g, X, Y, pts, d, r, W, H)
def helmet_art(k, d):
    """the helmet's paint on a map of longitude x latitude (its front in the middle)"""
    W, H = 2048, 1024; r = random.Random(k); A, B, C = d['c']; im = Image.new('RGB', (W, H), A); g = ImageDraw.Draw(im); X = lambda az: W / 2 + az / 360 * W; Y = lambda el: (90 - el) / 180 * H; pts = lambda P: [(X(a), Y(e)) for a, e in P]
    if d['art'] == 'hazard':
        g.rectangle((0, Y(34), W, Y(24)), fill=C)
        for a in range(-180, 180, 12): g.polygon(pts(((a, 34), (a + 6, 34), (a + 2, 24), (a - 4, 24))), fill=B)
        g.rectangle((X(-7), 0, X(7), Y(34)), fill=C); g.rectangle((X(-4.4), 0, X(4.4), Y(34)), fill=B)
    elif d['art'] == 'jaws':
        g.rectangle((0, Y(20), W, H), fill=C); g.polygon(pts(((-100, 30), (-60, 24), (0, 21), (60, 24), (100, 30), (100, 10), (-100, 10))), fill=(150, 26, 24))
        for i in range(-9, 10): a = i * 9.5; t = 24 + abs(a) * 0.055; g.polygon(pts(((a - 4.6, t + 1), (a + 4.6, t + 1), (a, t - 11))), fill=B)
        for s in (-1, 1): g.polygon(pts(((s * 26, 44), (s * 62, 54), (s * 54, 40), (s * 34, 37))), fill=(244, 206, 70)); g.ellipse((X(s * 47) - 16, Y(47) - 16, X(s * 47) + 16, Y(47) + 16), fill=C)
        for i in range(60): a, e = r.uniform(-180, 180), r.uniform(50, 88); g.line(pts(((a, e), (a + r.uniform(-4, 4), e - 10))), fill=(112, 120, 128), width=6)
    elif d['art'] == 'band':
        for a0, a1, c in ((-13, 13, C), (-9, 9, B), (-3, 3, C)): g.rectangle((X(a0), 0, X(a1), H), fill=c)
        g.rectangle((0, Y(22), W, Y(18)), fill=B)
    elif d['art'] == 'tiger':
        for s in (-1, 1):
            for i in range(9): a = s * (16 + i * 19 + r.uniform(-3, 3)); e0 = 84 - r.uniform(0, 8); e1 = r.uniform(16, 34); w = r.uniform(4.5, 7); b = s * r.uniform(4, 12); g.polygon(pts(((a - w, e0), (a + w, e0), (a + b + w * 0.7, (e0 + e1) / 2), (a + b * 0.4, e1), (a + b - w * 0.7, (e0 + e1) / 2))), fill=B)
            for i in range(5): e = -6 - i * 8; g.polygon(pts(((s * 180, e + 3), (s * 180, e - 3), (s * (96 + r.uniform(0, 14)), e))), fill=B)
        g.polygon(pts(((-5, 88), (5, 88), (0, 30))), fill=B)
    elif d['art'] == 'flames':
        for a in range(-180, 181, 9):
            h = r.uniform(20, 52); g.polygon(pts(((a - 9, -40), (a - 7, 6), (a - 1 + r.uniform(-3, 3), h), (a + 6, 4), (a + 9, -40))), fill=B); g.polygon(pts(((a - 5, -40), (a - 4, -4), (a, h - 20), (a + 4, -6), (a + 5, -40))), fill=(214, 88, 24))
    elif d['art'] == 'digital':
        for i in range(2600): x, y = r.randrange(0, W, 20), r.randrange(0, H, 20); g.rectangle((x, y, x + 20 * r.choice((1, 1, 2, 3)), y + 20), fill=r.choice(((34, 38, 43), (18, 20, 23), (46, 52, 58))))
    elif d['art'] == 'hood':
        for s in (-1, 1): g.polygon(pts(((s * 8, 86), (s * 40, 66), (s * 58, 36), (s * 46, 20), (s * 30, 34), (s * 20, 58))), fill=B); g.polygon(pts(((s * 70, 60), (s * 120, 40), (s * 150, -10), (s * 110, 10), (s * 84, 34))), fill=B)
        for i in range(8): e = 78 - i * 7; g.rounded_rectangle((X(-7 + i * 0.3), Y(e), X(7 - i * 0.3), Y(e - 3.4)), 8, fill=C if i % 2 else B)
    elif d['art'] in ARTS: ARTS[d['art']](g, X, Y, pts, d, r, W, H)
    # the emblem on both sides, the wear of the edges
    e = Image.open(os.path.join(EM, f'em_{k}.png')).convert('RGBA')
    for s in (-1, 1): q = e.resize((330, 300), Image.LANCZOS); im.paste(q, (int(X(s * 84)) - 165, int(Y(30)) - 150), q)
    n = np.asarray(im, float); rs = np.random.RandomState(3); m = np.asarray(Image.fromarray(rs.randint(0, 256, (128, 256)).astype(np.uint8)).resize((W, H), Image.BICUBIC), float) / 255; f = np.asarray(Image.fromarray(rs.randint(0, 256, (H, W)).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)), float) / 255; n *= (0.9 + 0.16 * m)[..., None]; n[f > 0.735] = n[f > 0.735] * 0.55 + 60; p = os.path.join(TMP, f'helmet_{k}.png'); Image.fromarray(np.clip(n, 0, 255).astype(np.uint8)).save(p); return p


def mat(name, color=(0.5, 0.5, 0.5), rough=0.5, metal=0.0, img=None, bump=0.0, scale=300, coat=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if coat: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = 0.06
    if img: t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(img); nt.links.new(t.outputs[0], b.inputs['Base Color'])
    if bump: n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; q = nt.nodes.new('ShaderNodeBump'); q.inputs['Strength'].default_value = bump; q.inputs['Distance'].default_value = 0.004; c = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(c.outputs['Object'], n.inputs['Vector']); nt.links.new(n.outputs[0], q.inputs['Height']); nt.links.new(q.outputs[0], b.inputs['Normal'])
    return m


def folds(m, scale=9.0, strength=0.55, dist=0.02):
    nt = m.node_tree; b = nt.nodes['Principled BSDF']; was = [l.from_socket for l in nt.links if l.to_socket == b.inputs['Normal']]; tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, 1, 0.42); n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 3; n.inputs['Distortion'].default_value = 1.4; q = nt.nodes.new('ShaderNodeBump'); q.inputs['Strength'].default_value = strength; q.inputs['Distance'].default_value = dist
    nt.links.new(tc.outputs['Object'], mp.inputs[0]); nt.links.new(mp.outputs[0], n.inputs['Vector']); nt.links.new(n.outputs[0], q.inputs['Height'])
    if was: nt.links.new(was[0], q.inputs['Normal'])
    nt.links.new(q.outputs[0], b.inputs['Normal']); return m


# the vest over the suit: pockets with flaps, a zip, a radio with its aerial, the name tape
def vest(d, strap, steel, black):
    if d.get('kind') == 'press': return
    v = mat('vest', tuple(c * 0.62 for c in d['suit']), 0.78, bump=0.6, scale=600)
    for s in (-1, 1): box((s * 0.165, -0.128, -0.475), (0.085, 0.040, 0.075), v, (0.10, 0, s * 0.42), 0.008); box((s * 0.166, -0.150, -0.447), (0.088, 0.012, 0.026), v, (0.10, 0, s * 0.42), 0.005); cyl((s * 0.176, -0.168, -0.452), (s * 0.178, -0.173, -0.452), 0.005, steel)
    box((0.0, -0.160, -0.40), (0.010, 0.010, 0.20), steel, (0.10, 0, 0), 0.002); box((-0.215, -0.085, -0.385), (0.034, 0.030, 0.070), black, (0.1, 0, -0.5), 0.005); tube([(-0.215, -0.085, -0.35), (-0.222, -0.075, -0.27), (-0.226, -0.06, -0.215)], 0.0035, black)


def mesh(name, V, F, m, uv=None, smooth=True, solid=0.0, sub=0, bevel=0.0):
    me = bpy.data.meshes.new(name); me.from_pydata(V, [], F); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(m)
    if uv: l = me.uv_layers.new(name='UV'); [setattr(l.data[i], 'uv', uv[me.loops[i].vertex_index]) for i in range(len(me.loops))]
    if smooth: [setattr(p, 'use_smooth', True) for p in me.polygons]
    if solid: s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = solid; s.offset = -1
    if bevel: s = o.modifiers.new('b', 'BEVEL'); s.width = bevel; s.segments = 3; s.limit_method = 'ANGLE'
    if sub: s = o.modifiers.new('u', 'SUBSURF'); s.levels = s.render_levels = sub
    return o


# a point of the helmet: longitude (0 to the front, -y), latitude, how far outside
A, B, C = 0.150, 0.176, 0.166
def pt(az, el, d=0.0): a, e = math.radians(az), math.radians(el); return ((A + d) * math.sin(a) * math.cos(e), -(B + d) * math.cos(a) * math.cos(e), (C + d) * math.sin(e))
def shell(name, m, keep, d=0.0, step=3, el0=-52, solid=0.008, sub=1):
    V, UV, F, ix = [], [], [], {}; N = 360 // step
    def v(i, e):
        i %= N + 1; k = (i, e)
        if k not in ix: ix[k] = len(V); V.append(pt(i * step - 180, e, d(i * step - 180, e) if callable(d) else d)); UV.append((i / N, (e + 90) / 180))
        return ix[k]
    for i in range(N):
        for e in range(el0, 90, step):
            a = i * step - 180 + step / 2
            if keep(a, e + step / 2): F.append((v(i, e), v(i + 1, e), v(i + 1, min(90, e + step)), v(i, min(90, e + step))))
    return mesh(name, V, F, m, UV, solid=solid, sub=sub)
def tube(P, r, m, closed=False, res=8):
    c = bpy.data.curves.new('t', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = res; s = c.splines.new('NURBS' if len(P) > 3 else 'POLY'); s.points.add(len(P) - 1); [setattr(s.points[i], 'co', (*p, 1)) for i, p in enumerate(P)]; s.use_cyclic_u = closed; s.use_endpoint_u = True; s.order_u = 4; o = bpy.data.objects.new('t', c); c.materials.append(m); bpy.context.scene.collection.objects.link(o); return o
def box(c, s, m, rot=(0, 0, 0), bevel=0.004): x, y, z = [q / 2 for q in s]; o = mesh('b', [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m, smooth=False, bevel=bevel); o.location = c; o.rotation_euler = rot; return o
def cyl(p, q, r, m, n=32, r2=None):
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r2 if r2 is not None else r, depth=(Vector(q) - Vector(p)).length, location=(Vector(p) + Vector(q)) / 2); o = bpy.context.object; o.rotation_euler = (Vector(q) - Vector(p)).to_track_quat('Z', 'Y').to_euler(); o.data.materials.append(m); [setattr(f, 'use_smooth', True) for f in o.data.polygons]; s = o.modifiers.new('b', 'BEVEL'); s.width = r * 0.12; s.segments = 2; s.limit_method = 'ANGLE'; return o
def blob(B_, m, res=0.012, name='b'):          # (every one its own name: Blender melts balls of one name together)
    mb = bpy.data.metaballs.new(name); mb.resolution = mb.render_resolution = res; ob = bpy.data.objects.new(name, mb); bpy.context.scene.collection.objects.link(ob); mb.materials.append(m)
    for x, y, z, r, *s in B_: e = mb.elements.new(); e.co = (x, y, z); e.radius = r * 1.4; e.stiffness = 2; e.type = 'ELLIPSOID'; e.size_x, e.size_y, e.size_z = s or (1, 1, 1)
    return ob


def build(k, d):
    global A, B, C; kind = d.get('kind', ''); press = kind == 'press'; A, B, C = (0.172, 0.190, 0.186) if press else (0.150, 0.176, 0.166)          # (press: the round helmet of a pressure suit)
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; paint = mat('paint', rough=0.28, img=helmet_art(k, d), coat=0.7); black = mat('rubber', (0.012, 0.012, 0.013), 0.55); grey = mat('grey', d.get('mask', (0.085, 0.09, 0.095)), 0.5, bump=0.12, scale=700); suit = folds(mat('suit', d['suit'], 0.82, bump=0.5, scale=420)); strap = mat('strap', d.get('strap') or tuple(c * 0.45 for c in d['suit']), 0.7, bump=0.6, scale=900); steel = mat('steel', (0.45, 0.46, 0.48), 0.3, 1.0)
    vis = mat('visor', d['visor'], 0.045, 0.85, coat=1.0)
    face = lambda a, e: abs(a) < 64 - max(0, -e - 14) * 0.35 and e < 24
    shell('helmet', paint, lambda a, e: not face(a, e) and e > -50 + 16 * (abs(a) > 70) * 0, sub=2)
    wide = {'zsh': (98, 17, 74, 0.0135), 'hmd': (88, 20, 66, 0.021)}.get(kind, (82, 22, 60, 0.0085)); low = -21 if kind == 'zsh' else -34 if press else -17
    if not press: shell('cover', mat('hmd', (0.02, 0.021, 0.023), 0.42, coat=0.2) if kind == 'hmd' else paint, lambda a, e: abs(a) < wide[0] and wide[1] < e < wide[2] - abs(a) * 0.12, d=lambda a, e: wide[3] * (1 if kind != 'hmd' else 0.55 + 0.45 * math.cos(math.radians(a))), solid=0.006, sub=2)
    if kind == 'hmd': [cyl(pt(s * 30, 44, 0.012), pt(s * 30, 44, 0.030), 0.010, black) for s in (-1, 1)]; box(pt(0, 58, 0.018), (0.05, 0.03, 0.02), black, (0.9, 0, 0), 0.005)
    shell('visor', vis, lambda a, e: abs(a) < 74 and low - 4 * math.cos(math.radians(a * 2.2)) < e < 27, d=0.0042, solid=0.003, sub=2)
    rim_ = [pt(a, 25, 0.004) for a in range(-72, 73, 6)] + [pt(74, e, 0.004) for e in range(18, low + 1, -6)] + [pt(a, low - 4 * math.cos(math.radians(a * 2.2)), 0.004) for a in range(72, -73, -6)] + [pt(-74, e, 0.004) for e in range(low + 5, 22, 6)]; tube(rim_, 0.0032, black, True)
    if not press: tube([pt(a, wide[2] - abs(a) * 0.12, wide[3] - 0.0005 if kind != 'hmd' else 0.008) for a in range(-82, 83, 6)], 0.0026, black)
    [cyl(pt(s * 82, 26, 0.004), pt(s * 82, 26, 0.022), 0.017, black) for s in (-1, 1)]; [cyl(pt(s * 82, 26, 0.02), pt(s * 82, 26, 0.026), 0.009, steel) for s in (-1, 1)]; cyl(pt(0, 57, 0.006), pt(0, 57, 0.022), 0.0085, black)
    tube([pt(a, -50, -0.002) for a in range(66, 295, 8)], 0.009, black)
    # the oxygen mask, its valve, the ribbed hose, the straps with their hooks
    if press:
        for z, r, m in ((-0.168, 0.150, steel), (-0.192, 0.156, black), (-0.212, 0.160, steel)): bpy.ops.mesh.primitive_torus_add(location=(0, 0.004, z), major_radius=r, minor_radius=0.013, major_segments=72, minor_segments=16); o = bpy.context.object; o.data.materials.append(m); [setattr(f, 'use_smooth', True) for f in o.data.polygons]
        for x in (-1, 1): cyl((x * 0.13, -0.14, -0.40), (x * 0.13, -0.17, -0.41), 0.03, steel); tube([(x * 0.13, -0.17, -0.41), (x * 0.15, -0.23, -0.46), (x * 0.2, -0.2, -0.56)], 0.016, black)
    else:
        blob([(0, -0.158, -0.078, 0.062, 1.0, 0.95, 1.12), (0, -0.196, -0.088, 0.042, 1, 1, 1), (0, -0.170, -0.034, 0.036, 0.9, 0.9, 1.1), (0.032, -0.148, -0.088, 0.045), (-0.032, -0.148, -0.088, 0.045)], grey, 0.006, 'mask'); cyl((0, -0.215, -0.09), (0, -0.246, -0.096), 0.029, black); cyl((0, -0.244, -0.0955), (0, -0.252, -0.097), 0.021, steel); [cyl((s * 0.036, -0.196, -0.104), (s * 0.052, -0.208, -0.112), 0.013, black) for s in (-1, 1)]
        P = [Vector((0, -0.214, -0.118)), Vector((0.004, -0.232, -0.165)), Vector((0.03, -0.232, -0.235)), Vector((0.075, -0.205, -0.33)), Vector((0.10, -0.19, -0.44))]
        def bez(t): Q = P[:]; n = len(Q); [Q.__setitem__(i, Q[i].lerp(Q[i + 1], t)) for q in range(1, n) for i in range(n - q)]; return Q[0]
        tube([bez(t / 12) for t in range(13)], 0.0155, black)
        for i in range(44):
            t = i / 43; p = bez(t); q = bez(min(1, t + 0.01)) - bez(max(0, t - 0.01)); bpy.ops.mesh.primitive_torus_add(location=p, rotation=q.to_track_quat('Z', 'Y').to_euler(), major_radius=0.0168, minor_radius=0.0027, major_segments=24, minor_segments=8); o = bpy.context.object; o.data.materials.append(black); [setattr(f, 'use_smooth', True) for f in o.data.polygons]
        for s in (-1, 1):
            for dz in (0, -0.045): tube([(s * 0.046, -0.176, -0.070 + dz), (s * 0.09, -0.142, -0.066 + dz * 0.9), pt(s * 66, -22 + dz * 260, 0.006)], 0.0052, strap)
            o = box(pt(s * 68, -26, 0.010), (0.012, 0.034, 0.062), steel); o.rotation_euler = (0, 0, s * math.radians(-22))
    # neck, shoulders, chest; the harness, the collar, a patch and a name tape
    blob([(0, 0.015, -0.16, 0.078), (0, 0.02, -0.215, 0.080)], black if d.get('kind') != 'press' else suit, 0.012, 'neck')
    blob([(0, 0.03, -0.27, 0.10, 1.2, 1, 0.8), (0, 0.03, -0.30, 0.13, 1.25, 0.95, 0.8), (0.15, 0.04, -0.36, 0.115, 1.1, 1, 0.9), (-0.15, 0.04, -0.36, 0.115, 1.1, 1, 0.9), (0.245, 0.05, -0.44, 0.10, 1, 1, 1.4), (-0.245, 0.05, -0.44, 0.10, 1, 1, 1.4), (0, 0.0, -0.46, 0.17, 1.45, 0.95, 1.2), (0.09, -0.03, -0.44, 0.12, 1, 1, 1.2), (-0.09, -0.03, -0.44, 0.12, 1, 1, 1.2)], suit, 0.010, 'body')
    vest(d, strap, steel, black)
    for z, r in ((-0.205, 0.108), (-0.232, 0.122)): bpy.ops.mesh.primitive_torus_add(location=(0, 0.012, z), major_radius=r, minor_radius=0.021, major_segments=64, minor_segments=16); o = bpy.context.object; o.scale = (1, 1.02, 0.9); o.data.materials.append(suit); [setattr(f, 'use_smooth', True) for f in o.data.polygons]
    for s in (-1, 1):
        Q = [(s * 0.115, 0.07, -0.245), (s * 0.118, -0.03, -0.262), (s * 0.108, -0.115, -0.33), (s * 0.088, -0.150, -0.43), (s * 0.07, -0.16, -0.56)]; V, F = [], []
        for i in range(25):
            t = i / 24 * 4; j = min(3, int(t)); f = t - j; p = Vector(Q[j]).lerp(Vector(Q[j + 1]), f); V += [(p.x - 0.021, p.y - 0.012, p.z), (p.x + 0.021, p.y - 0.012, p.z)]
        F = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(24)]; mesh('strap', V, F, strap, solid=0.006, sub=1); box((s * 0.1, -0.150, -0.385), (0.056, 0.014, 0.022), steel, (0.35, 0, 0), 0.003)
    box((0, -0.168, -0.475), (0.10, 0.02, 0.05), strap, (0.12, 0, 0), 0.006)
    pm = mat('patch', rough=0.7, img=os.path.join(EM, f'em_{k}.png')); nt = pm.node_tree; t = [n for n in nt.nodes if n.type == 'TEX_IMAGE'][0]; nt.links.new(t.outputs[1], nt.nodes['Principled BSDF'].inputs['Alpha'])
    for s in (-1, 1): o = mesh('p', [(-0.036, 0, -0.036), (0.036, 0, -0.036), (0.036, 0, 0.036), (-0.036, 0, 0.036)], [(0, 1, 2, 3)], pm, [(0, 0), (1, 0), (1, 1), (0, 1)], False); o.location = (s * 0.222, -0.098, -0.415); o.rotation_euler = (-0.12, 0, s * 0.62)
    # the wall behind him with his sign, faint
    w = mesh('wall', [(-3, 0, -2), (3, 0, -2), (3, 0, 2), (-3, 0, 2)], [(0, 1, 2, 3)], mat('wall', (0.022, 0.025, 0.03), 0.9), smooth=False); w.location = (0, 1.5, 0)
    em = mat('sign', rough=0.9, img=os.path.join(EM, f'em_{k}.png')); nt = em.node_tree; t = [n for n in nt.nodes if n.type == 'TEX_IMAGE'][0]; mm = nt.nodes.new('ShaderNodeMath'); mm.operation = 'MULTIPLY'; mm.inputs[1].default_value = 0.16; nt.links.new(t.outputs[1], mm.inputs[0]); nt.links.new(mm.outputs[0], nt.nodes['Principled BSDF'].inputs['Alpha']); S = mesh('sign', [(-1, 0, -1), (1, 0, -1), (1, 0, 1), (-1, 0, 1)], [(0, 1, 2, 3)], em, [(0, 0), (1, 0), (1, 1), (0, 1)], False); S.scale = (0.62, 1, 0.62); S.location = (0.0, 1.45, 0.03)
    # lights: a big soft key, a hard coloured rim from behind on both sides, a low fill; bright strips for the visor to mirror
    T = Vector((0, -0.02, -0.06)); an = math.radians(d['turn'])
    def area(p, e, s, c, s2=None): l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.color = c; l.shape = 'RECTANGLE'; l.size = s; l.size_y = s2 or s; o = bpy.data.objects.new('l', l); o.location = p; o.rotation_euler = (T - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
    rot = lambda x, y, z: (x * math.cos(an) - y * math.sin(an), x * math.sin(an) + y * math.cos(an), z); sg = 1 if d['turn'] > 0 else -1
    area(rot(-sg * 0.9, -1.1, 0.75), 15, 0.7, (1, 0.96, 0.9)); area(rot(sg * 0.95, 0.75, 0.35), 30, 0.28, d['rim'], 0.9); area(rot(-sg * 1.0, 0.8, 0.1), 13, 0.24, d['rim'], 0.9); area(rot(sg * 0.6, -1.3, -0.3), 2.2, 0.9, (0.7, 0.8, 1.0)); area((0, 1.0, -0.6), 5, 0.8, d['rim'])
    wo = bpy.data.worlds.new('w'); sc.world = wo; wo.use_nodes = True; nt = wo.node_tree; bg = nt.nodes['Background']; tc = nt.nodes.new('ShaderNodeTexCoord'); se = nt.nodes.new('ShaderNodeSeparateXYZ'); cr = nt.nodes.new('ShaderNodeValToRGB'); mp = nt.nodes.new('ShaderNodeMapRange'); mp.inputs[1].default_value = -0.5; mp.inputs[2].default_value = 0.7; nt.links.new(tc.outputs['Generated'], se.inputs[0]); nt.links.new(se.outputs[2], mp.inputs[0]); nt.links.new(mp.outputs[0], cr.inputs[0]); nt.links.new(cr.outputs[0], bg.inputs[0]); E = cr.color_ramp.elements; E[0].color = (0.010, 0.011, 0.012, 1); E[1].color = (0.10, 0.16, 0.26, 1); q = E.new(0.40); q.color = (0.016, 0.018, 0.02, 1); q = E.new(0.43); q.color = (*[0.5 * c + 0.12 for c in d['rim']], 1); q = E.new(0.52); q.color = (0.20, 0.24, 0.32, 1); bg.inputs[1].default_value = 0.42
    cam = bpy.data.cameras.new('c'); cam.lens = d.get('lens', 85); cam.sensor_width = 36; cam.dof.use_dof = True; cam.dof.focus_distance = 1.60; cam.dof.aperture_fstop = 2.8; co = bpy.data.objects.new('c', cam); co.location = rot(0, -1.78, 0.02); co.rotation_euler = (Vector((0, 0, d.get('look', -0.095))) - co.location).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(co); sc.camera = co; w.rotation_euler = S.rotation_euler = (0, 0, an); w.location = rot(0, 1.5, 0); S.location = rot(0.0, 1.45, 0.02)
    sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 5; sc.render.resolution_x, sc.render.resolution_y = d.get('res', (480, 600)); sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = 0.35; sc.render.image_settings.file_format = 'PNG'; p = os.path.join(TMP, f'ace_{k}.png'); sc.render.filepath = p; bpy.ops.render.render(write_still=True); Image.open(p).convert('RGB').save(d.get('out') or os.path.join(ROOT, 'web', 'assets', 'war', f'ace_{k}.jpg'), quality=88); print('ace', k, flush=True)


if __name__ == '__main__':
    for k in (sys.argv[2].split(',') if len(sys.argv) > 2 and sys.argv[2] != 'all' else ACES): build(k, ACES[k])
