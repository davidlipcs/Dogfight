"""The pilots of the game in the look of build_aces.py: four helmets for every nation (web/assets/people/pilots/<nation>_<0-3>.jpg,
the career's choice and the faces of the squadrons) and the ten flight outfits of the hangar (web/assets/people/outfit_<id>.jpg).
python tools/blender/build_pilots.py TMP [all | nations | outfits | us_0,p_navy,...] [samples]"""
import math, os, re, sys
from PIL import Image, ImageDraw
import build_aces as A

TMP = sys.argv[1]; os.makedirs(TMP, exist_ok=True); A.EM = A.TMP = TMP; OUT = os.path.join(A.ROOT, 'web', 'assets', 'people'); W5 = (238, 234, 224)
RED, BLUE, GREEN, GOLD, BLACK = (176, 30, 38), (30, 62, 128), (44, 110, 62), (222, 176, 58), (24, 25, 28)


# ------------------------------------------------------------------ badges, 512 x 512
def star(g, x, y, r, c, turn=-90): g.polygon([(x + (r if i % 2 == 0 else r * 0.382) * math.cos(math.radians(turn + i * 36)), y + (r if i % 2 == 0 else r * 0.382) * math.sin(math.radians(turn + i * 36))) for i in range(10)], fill=c)
def badge(k, kind, a=GOLD):
    im = Image.new('RGBA', (512, 512), (0, 0, 0, 0)); g = ImageDraw.Draw(im); disc = lambda r, c: g.ellipse((256 - r, 256 - r, 256 + r, 256 + r), fill=c)
    if kind == 'us': g.rounded_rectangle((14, 196, 498, 316), 8, fill=BLUE); g.rectangle((26, 208, 486, 304), fill=W5); g.rectangle((26, 244, 486, 268), fill=RED); disc(150, BLUE); star(g, 256, 262, 140, W5)
    elif kind in ('uk', 'fr', 'it', 'in', 'tr'): [disc(r, c) for r, c in zip((226, 156, 86), {'uk': (BLUE, W5, RED), 'fr': (RED, W5, BLUE), 'it': (GREEN, W5, RED), 'in': ((226, 128, 40), W5, GREEN), 'tr': (RED, W5, RED)}[kind])]
    elif kind == 'jp': disc(222, W5); disc(196, RED)
    elif kind == 'de':
        for c, w, l in ((W5, 1.0, 1.0), (BLACK, 0.80, 0.93)):
            for q in range(4): t = q * math.pi / 2; R = lambda x, y: (256 + x * math.cos(t) - y * math.sin(t), 256 + x * math.sin(t) + y * math.cos(t)); g.polygon([R(-34 * w, 0), R(-112 * w, -222 * l), R(112 * w, -222 * l), R(34 * w, 0)], fill=c)
    elif kind == 'pl': g.rectangle((50, 50, 462, 462), fill=RED); [g.rectangle(b, fill=c) for b, c in (((72, 72, 256, 256), W5), ((256, 72, 440, 256), RED), ((72, 256, 256, 440), RED), ((256, 256, 440, 440), W5))]
    elif kind == 'se':
        disc(226, GOLD); disc(208, BLUE)
        for x, y in ((186, 190), (326, 190), (256, 316)): g.polygon([(x - 52, y + 36), (x - 60, y - 28), (x - 28, y + 2), (x, y - 44), (x + 28, y + 2), (x + 60, y - 28), (x + 52, y + 36)], fill=GOLD)
    elif kind == 'ru': star(g, 256, 276, 244, RED); star(g, 256, 276, 206, W5); star(g, 256, 276, 176, RED)
    elif kind == 'cn': g.rectangle((10, 208, 502, 304), fill=GOLD); g.rectangle((10, 222, 502, 290), fill=RED); star(g, 256, 272, 214, GOLD); star(g, 256, 272, 184, RED)
    elif kind in ('hu', 'flag-hu'):
        for w, c in ((1.0, RED), (0.70, W5), (0.38, GREEN)): g.polygon([(256 - 220 * w, 420), (256, 420 - 370 * w), (256 + 220 * w, 420)], fill=c)
    elif kind == 'anchor': disc(222, (22, 32, 58)); g.ellipse((214, 84, 298, 168), outline=a, width=20); g.rectangle((244, 160, 268, 400), fill=a); g.rectangle((180, 196, 332, 220), fill=a); g.arc((118, 200, 394, 420), 10, 170, fill=a, width=28)
    elif kind == 'skull': disc(222, (12, 12, 14)); g.ellipse((136, 104, 376, 336), fill=W5); g.rounded_rectangle((184, 290, 328, 400), 18, fill=W5); [g.ellipse((x - 36, 200, x + 36, 276), fill=(12, 12, 14)) for x in (204, 308)]; g.polygon([(256, 276), (238, 316), (274, 316)], fill=(12, 12, 14)); [g.rectangle((x, 340, x + 8, 400), fill=(12, 12, 14)) for x in (214, 252, 290)]
    elif kind == 'cross': disc(222, (24, 12, 12)); [g.polygon([(256, 256), (256 + 180 * math.cos(math.radians(q * 90 - 24)), 256 + 180 * math.sin(math.radians(q * 90 - 24))), (256 + 180 * math.cos(math.radians(q * 90 + 24)), 256 + 180 * math.sin(math.radians(q * 90 + 24)))], fill=a) for q in range(4)]
    elif kind == 'star': disc(222, (16, 22, 44)); star(g, 256, 268, 190, a)
    else: g.polygon([(256, 24), (462, 96), (446, 330), (256, 490), (66, 330), (50, 96)], fill=a); g.polygon([(256, 52), (436, 114), (422, 318), (256, 458), (90, 318), (76, 114)], fill=(22, 26, 30)); g.polygon([(256, 120), (420, 330), (256, 262), (92, 330)], fill=a)
    im.save(os.path.join(TMP, f'em_{k}.png'))


# ------------------------------------------------------------------ helmets
def band(g, X, Y, pts, d, r, W, H):
    _, B, C = d['c']; g.rectangle((X(-10), 0, X(10), H), fill=C); g.rectangle((X(-6.5), 0, X(6.5), H), fill=B); g.rectangle((0, Y(20), W, Y(15)), fill=B)
def chevron(g, X, Y, pts, d, r, W, H):
    _, B, C = d['c']
    for i, c in enumerate((B, C, B)): e = 82 - i * 15; g.polygon(pts(((0, e), (46, e - 34), (46, e - 43), (0, e - 9), (-46, e - 43), (-46, e - 34))), fill=c)
    for s in (-1, 1): g.polygon(pts(((s * 180, 16), (s * 96, 12), (s * 104, 6), (s * 180, 8))), fill=B); g.polygon(pts(((s * 180, 2), (s * 110, 1), (s * 118, -5), (s * 180, -6))), fill=C)
def flag(g, X, Y, pts, d, r, W, H):
    c3 = d['flag']; w = 7.5
    for i, c in enumerate(c3): a = (i - len(c3) / 2) * w; g.rectangle((X(a), 0, X(a + w), H), fill=c)
    for s in (-1, 1):
        for i, c in enumerate(c3): e = 20 - i * 5; g.polygon(pts(((s * 180, e), (s * 72, e), (s * 78, e - 5), (s * 180, e - 5))), fill=c)
def camo(g, X, Y, pts, d, r, W, H):
    _, B, C = d['c']
    for c, n in ((B, 44), (C, 30)):
        for _ in range(n):
            a, e = r.uniform(-180, 180), r.uniform(-50, 84); k = 1 / max(0.35, math.cos(math.radians(e))); P = []
            for q in range(9): t = q / 9 * 6.283; s = r.uniform(0.55, 1.25); P.append((a + math.cos(t) * 15 * s * k, e + math.sin(t) * 9 * s))
            for sh in (-360, 0, 360): g.polygon(pts([(x + sh, y) for x, y in P]), fill=c)
def circuit(g, X, Y, pts, d, r, W, H):
    B = d['c'][1]
    for s in (-1, 1):
        for i in range(8):
            a, e = s * (12 + i * 20), 80 - r.uniform(0, 14); P = [(a, e)]
            for q in range(5): a, e = (a + s * r.choice((8, 14)), e) if q % 2 else (a, e - r.uniform(10, 18)); P.append((a, e))
            g.line(pts(P), fill=B, width=9, joint='curve'); [g.ellipse((X(x) - 13, Y(y) - 13, X(x) + 13, Y(y) + 13), fill=B) for x, y in (P[0], P[-1])]
    g.rectangle((X(-2), 0, X(2), H), fill=B)
def wolf(g, X, Y, pts, d, r, W, H):
    _, B, C = d['c']
    for s in (-1, 1):
        for i in range(6): a = s * (14 + i * 22); g.polygon(pts(((a, 86), (a + s * 13, 70 - i * 3), (a + s * 4, 46 - i * 2), (a + s * 18, 24), (a - s * 2, 40), (a - s * 7, 66))), fill=B if i % 2 == 0 else C)
def trim(g, X, Y, pts, d, r, W, H):
    B = d['c'][1]; g.rectangle((0, Y(24), W, Y(19)), fill=B); g.rectangle((0, Y(-44), W, Y(-50)), fill=B); g.rectangle((X(-2.5), 0, X(2.5), Y(24)), fill=B); [star(g, X(s * 26), Y(46), 62, B) for s in (-1, 1)]; [g.line(pts(((s * 180, 8), (s * 96, 6))), fill=B, width=14) for s in (-1, 1)]
A.ARTS.update(band2=band, chevron=chevron, flag=flag, camo=camo, circuit=circuit, wolf=wolf, trim=trim)

# main colour, second colour, the flag's stripes, two tones of camouflage and its ground, flight suit, light behind
NATIONS = {
    'us': (RED, W5, (RED, W5, BLUE), ((112, 118, 112), (72, 80, 70), (150, 152, 142)), (0.085, 0.10, 0.062), (0.55, 0.75, 1.0)),
    'uk': (BLUE, W5, (BLUE, W5, RED), ((104, 112, 88), (62, 74, 52), (134, 128, 100)), (0.09, 0.105, 0.075), (0.55, 0.72, 1.0)),
    'fr': (BLUE, W5, (BLUE, W5, RED), ((118, 124, 126), (70, 84, 98), (156, 160, 158)), (0.10, 0.11, 0.075), (0.5, 0.72, 1.0)),
    'de': (GOLD, RED, (BLACK, RED, GOLD), ((92, 98, 82), (52, 60, 48), (122, 112, 88)), (0.095, 0.105, 0.085), (1.0, 0.8, 0.42)),
    'it': (GREEN, W5, (GREEN, W5, RED), ((110, 118, 100), (66, 84, 64), (140, 136, 112)), (0.10, 0.11, 0.08), (0.62, 1.0, 0.72)),
    'pl': (RED, W5, (W5, RED), ((112, 118, 120), (74, 82, 86), (146, 150, 150)), (0.095, 0.11, 0.08), (1.0, 0.5, 0.45)),
    'se': (BLUE, GOLD, (BLUE, GOLD, BLUE), ((86, 104, 76), (42, 58, 44), (122, 108, 78)), (0.075, 0.095, 0.07), (0.6, 0.8, 1.0)),
    'hu': (RED, GREEN, (RED, W5, GREEN), ((106, 114, 96), (62, 76, 58), (140, 134, 108)), (0.08, 0.10, 0.065), (0.7, 1.0, 0.75)),
    'ru': (RED, BLUE, (W5, BLUE, RED), ((116, 130, 140), (70, 92, 112), (150, 160, 164)), (0.07, 0.085, 0.11), (1.0, 0.42, 0.34)),
    'cn': (RED, GOLD, (RED, GOLD, RED), ((104, 116, 128), (62, 76, 94), (138, 148, 156)), (0.075, 0.09, 0.10), (1.0, 0.45, 0.25)),
    'in': ((226, 128, 40), GREEN, ((226, 128, 40), W5, GREEN), ((126, 120, 92), (86, 80, 56), (160, 148, 112)), (0.10, 0.11, 0.075), (1.0, 0.72, 0.4)),
    'jp': (RED, W5, (W5, RED, W5), ((96, 118, 140), (56, 78, 110), (132, 150, 164)), (0.09, 0.105, 0.075), (1.0, 0.62, 0.6)),
    'tr': (RED, W5, (RED, W5, RED), ((118, 116, 98), (80, 78, 62), (150, 142, 116)), (0.095, 0.105, 0.075), (1.0, 0.5, 0.42)),
}
lin = lambda c: tuple((v / 255) ** 2.2 for v in c)
def nation(key):
    n, v = key.split('_'); v = int(v); m, s2, fl, cam, suit, rim = NATIONS[n]; east = n in ('ru', 'cn', 'in'); q = dict(suit=suit, rim=rim, res=(384, 384), lens=112, look=-0.062, turn=(24, -22, 20, -26)[v], out=os.path.join(OUT, 'pilots', key + '.jpg'), mask=(0.12, 0.135, 0.12) if east else (0.085, 0.09, 0.095), flag=fl)
    q.update((dict(art='band2', c=((150, 155, 158), m, s2 if s2 != W5 else BLACK), visor=(0.03, 0.03, 0.032), kind='zsh' if east else ''), dict(art='chevron', c=((30, 32, 35), m, s2), visor=(0.10, 0.055, 0.012), kind='hmd'),
              dict(art='flag', c=((232, 230, 224), m, s2), visor=(0.02, 0.045, 0.085), kind='zsh' if east else ''), dict(art='camo', c=(cam[2], cam[0], cam[1]), visor=(0.075, 0.03, 0.008), kind=''))[v]); badge(key, n); return q
def outfits():
    s = open(os.path.join(A.ROOT, 'web', 'js', 'skins.js'), encoding='utf8').read(); s = s[s.index('PILOT_SKINS = ['):]; H = lambda t, k: (lambda n: ((n >> 16) & 255, (n >> 8) & 255, n & 255))(int(re.search(k + r': 0x([0-9a-f]{6})', t)[1], 16)); O = {}
    art = dict(stripes='band2', chevron='chevron', camo='camo', wolf='wolf', circuit='circuit', trim='trim', tricolor='flag'); dark = lambda c, f: tuple(int(v * f) for v in c)
    for t in s.split('\n')[1:11]:
        k = re.search(r'id: "(\w+)"', t)[1]; p = re.search(r'pattern: "(\w+)"', t)[1]; vis = lin(H(t, 'visor')); T = float(re.search(r'visorT: ([\d.]+)', t)[1]); mir = 'mirror: true' in t; press = 'pressure: true' in t; f = 0.75 if mir else 0.22 if T < 0.9 else 0.16; h2 = H(t, 'helmet2'); acc = lin(H(t, 'accent')); su = lin(H(t, 'suit'))
        O[k] = dict(art=art[p], c=(H(t, 'helmet'), h2, dark(h2, 0.5) if p != 'camo' else dark(h2, 0.62)), visor=tuple(v * f for v in vis), suit=tuple(v * 0.8 for v in su), strap=tuple(v * 0.7 for v in lin(H(t, 'suit2'))), rim=tuple(0.35 + 0.65 * v for v in acc), turn=24 if len(O) % 2 == 0 else -24, kind='press' if press else 'hmd' if k == 'p_cyber' else '', flag=(RED, W5, GREEN), res=(480, 560), look=-0.09, out=os.path.join(OUT, f'outfit_{k}.jpg'), patch=(re.search(r'patch: "([\w-]+)"', t)[1], H(t, 'accent')))
    return O


if __name__ == '__main__':
    what = sys.argv[2] if len(sys.argv) > 2 else 'all'; O = outfits(); N = [f'{n}_{v}' for n in NATIONS for v in range(4)]; L = N + list(O) if what == 'all' else N if what == 'nations' else list(O) if what == 'outfits' else what.split(',')
    for k in L:
        d = O[k] if k in O else nation(k)
        if k in O: badge(k, *d['patch'])
        A.build(k, d)
