"""The small facades of the town houses: whole fronts of several storeys, put together from the strips of city_sheet.py at a
quarter of their size, with roofs, streets and gardens.  python tools/blender/city_blocks_sheet.py
Writes web/assets/city/blocks.jpg (192 m wide, repeats sideways) and blocks_e.jpg (the lit windows at night, half size)."""
import os, sys
import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from city_sheet import STRIPS, TOP as T0, W as SW, H as SH          # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); DIR = os.path.join(ROOT, 'web', 'assets', 'city')
H0 = dict(STRIPS); WIDE = 192.0
# from the street up
FRONTS = [('eu5', ['shop', 'flat', 'flat', 'flat', 'flat', 'cornice']), ('eu4', ['arcade', 'palace', 'flat', 'flat', 'cornice']), ('eu3', ['shop', 'flat', 'flat', 'cornice']), ('bk4', ['brickwin'] * 4 + ['cornice']), ('pan', ['panel'] * 8), ('off', ['shop'] + ['office'] * 6), ('gls', ['glass'] * 8), ('low', ['flat', 'flat'])]
PLAIN = [('tile', 6), ('slate', 6), ('metal', 1.5), ('roof', 6), ('plaster', 3), ('brick', 3), ('ashlar', 4), ('white', 1)]
MADE = [('street', 14), ('pave', 3), ('grass', 6), ('leaf', 6)]
HT = [(k, sum(H0[s] for s in L)) for k, L in FRONTS] + PLAIN + MADE
HIGH = 224.0; TOP = {}; _y = HIGH - (HIGH - sum(h + 0.4 for _, h in HT))
for _k, _h in HT: TOP[_k] = (_y, _y - _h); _y -= _h + 0.4
assert abs(_y) < 1e-6 and sum(h + 0.4 for _, h in HT) <= HIGH, sum(h for _, h in HT)
BAY = {'eu5': 3, 'eu4': 4, 'eu3': 3, 'bk4': 3, 'pan': 3, 'off': 3, 'gls': 1.5, 'low': 3}


def main(N=2048):
    rs = np.random.RandomState(5); k = N / WIDE
    for name, out, scale, dark in (('sheet.jpg', 'blocks.jpg', 1, False), ('sheet_e.jpg', 'blocks_e.jpg', 2, True)):
        A = Image.open(os.path.join(DIR, name)).convert('RGB'); w, h = A.size; n = N // scale; q = n / WIDE; qy = n / HIGH; img = Image.new('RGB', (n, n), (0, 0, 0) if dark else (120, 116, 108))
        strip = lambda s: A.crop((0, round((SH - T0[s][0]) / SH * h), w, round((SH - T0[s][1]) / SH * h)))
        rows = lambda y0, y1: (round((HIGH - y1) * qy), round((HIGH - y0) * qy))          # (from the top of the picture)

        def put(s, y0, y1, seed):
            a, b = rows(y0, y1); one = strip(s).resize((round(48 * q), max(1, b - a)), Image.LANCZOS); W1 = one.size[0]; off = int(rs.randint(0, 16) * 3 * q) if not dark else OFF[(seed)]
            if not dark: OFF[seed] = off // 2
            line = np.concatenate([np.asarray(one)] * 5, 1)[:, off:off + n]
            if dark and s in ('flat', 'palace', 'brickwin', 'panel', 'office', 'glass'):          # fewer lit rooms, no pattern
                c = max(2, round((3 if s != 'glass' else 6) * q)); m = np.repeat(rs.uniform(0, 1, n // c + 2) < (0.62 if s in ('office', 'glass') else 0.7), c)[:n]; line = (line * np.where(m, rs.uniform(0.6, 1.0), 0.0)[None, :, None]).astype(np.uint8)
            img.paste(Image.fromarray(line), (0, a))
        i = 0
        for key, L in FRONTS:
            y = TOP[key][1]
            for s in L: put(s, y, y + H0[s], i); y += H0[s]; i += 1
        for key, hh in PLAIN:
            if not dark: put(key, TOP[key][1], TOP[key][0], i)
            i += 1
        if not dark:
            def noise(hh, amp, base, blur=1.2, big=0.4):
                a = rs.normal(0, 1, (hh, n)); b = np.asarray(Image.fromarray(rs.uniform(0, 255, (max(2, hh // 8), n // 8)).astype(np.uint8)).resize((n, hh), Image.BICUBIC), float) / 127 - 1; a = np.asarray(Image.fromarray(np.clip(a * 40 + 128, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(blur)), float) / 128 - 1; return np.clip(np.array(base)[None, None] * (1 + amp * (a * 1.6 + big * b))[..., None], 0, 255)
            a, b = rows(TOP['street'][1], TOP['street'][0]); hh = b - a; S = noise(hh, 0.16, (84, 84, 86)); y = np.linspace(14, 0, hh)          # pavement, asphalt, a dashed line, parked cars
            S[(y < 2.6) | (y > 11.4)] = noise(hh, 0.12, (150, 145, 136))[(y < 2.6) | (y > 11.4)]; x = np.arange(n) / q; mid = np.abs(y - 7) < 0.09; S[np.ix_(mid, (x % 6) < 3)] = (196, 194, 186)
            for side in (3.5, 10.5):
                p = 0
                while p < WIDE - 5:
                    if rs.uniform() < 0.7: c = [(190, 190, 192), (60, 62, 68), (118, 44, 40), (52, 64, 92), (120, 122, 126), (208, 206, 200), (30, 30, 32)][rs.choice(7, p=(.24, .2, .08, .1, .14, .14, .1))]; s = (np.abs(y - side) < 0.85); u = (x > p) & (x < p + 4.3); S[np.ix_(s, u)] = c; u2 = (x > p + 1.1) & (x < p + 1.6); S[np.ix_(np.abs(y - side) < 0.7, u2)] = (24, 28, 34); u3 = (x > p + 3.2) & (x < p + 3.7); S[np.ix_(np.abs(y - side) < 0.7, u3)] = (24, 28, 34)
                    p += 5.6
            img.paste(Image.fromarray(S.astype(np.uint8)), (0, a))
            for key, base, amp, blur, big in (('pave', (148, 142, 130), 0.14, 1.0, 0.5), ('grass', (88, 98, 58), 0.2, 1.0, 0.6), ('leaf', (62, 78, 42), 0.55, 0.9, 0.5)): a, b = rows(TOP[key][1], TOP[key][0]); img.paste(Image.fromarray(noise(b - a, amp, base, blur, big).astype(np.uint8)), (0, a))
        else:          # street lamps
            a, b = rows(TOP['street'][1], TOP['street'][0]); y = np.linspace(14, 0, b - a)[:, None]; x = (np.arange(n) / q)[None]; g = 0
            for side in (2.6, 11.4): g = g + np.exp(-(((x + 12) % 24 - 12) ** 2 + (y - side) ** 2) / 14)
            img.paste(Image.fromarray(np.clip(np.stack([g * 190, g * 128, g * 66], 2), 0, 255).astype(np.uint8)), (0, a))
        img.save(os.path.join(DIR, out), quality=88 if not dark else 80); print(out, img.size, os.path.getsize(os.path.join(DIR, out)) // 1024, 'KB')


OFF = {}
if __name__ == '__main__': main()
