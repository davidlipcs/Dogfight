"""Builds the landmarks of a city: python tools/blender/build_city.py budapest[,paris...] [--only name,name] [--preview dir] [--dry]
Writes web/assets/city/<city>.bin (city_lib.pack)."""
import importlib, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from city_lib import bake, pack, preview, ROOT

NOFOOT = {'chain', 'erzsebet', 'szabadsag', 'margit', 'towerbridge', 'brooklyn', 'goldengate', 'rainbow', 'swieto', 'redeemer', 'londoneye', 'alarab'}
def foot(m, d=9.0):
    """the walls that stand on the ground go on below it (a street is never quite level)"""
    q = []
    for P, uv, t, N in m.q:
        if len(P) == 4 and abs(P[0][2]) < 0.35 and abs(P[1][2]) < 0.35 and P[2][2] > 0.6 and P[3][2] > 0.6: q.append((P[0], P[1], t))
    for a, b, t in q: m.wall(a[:2], b[:2], min(a[2], b[2]) - d, min(a[2], b[2]), 'ashlar', tuple(c * 0.86 for c in t), 0, 1)
    return m


def tall(m): z = [p[2] for f in m.q for p in f[0]]; x = [abs(c) for f in m.q for p in f[0] for c in p[:2]]; return 1.42 if (max(z) - min(z)) > max(x) * 1.3 else 0.9


A = sys.argv[1:]; opt = lambda n: A[A.index(n) + 1] if n in A else None
only = (opt('--only') or '').split(',') if opt('--only') else None; pv = opt('--preview'); VIEWS = {}
for city in A[0].split(','):
    M = importlib.import_module('city_' + city); out = {}
    for k, f in M.MODELS.items():
        if only and k not in only: continue
        bpy.ops.wm.read_factory_settings(use_empty=True); t = time.time(); m = f(); m = m if k in NOFOOT or city == 'houses' else foot(m); g = getattr(M, 'GROUND', {}).get(k, 0); bake(m, 20, ground=g, dist=14 if city == 'houses' else None); out[k] = m; print(f'{k:12s} {m.tris:6d} tris {time.time() - t:5.1f} s', flush=True)
        if pv:
            os.makedirs(pv, exist_ok=True); V = getattr(M, 'VIEWS', {}).get(k, [(1, -1.1, 0.42), (1, 0.25, 0.16)])
            for i, v in enumerate(V[:int(opt('--views') or 1)]): preview(m, os.path.join(pv, f'{k}_{i}.png'), v, ground=g, samples=6, dist=tall(m), size=(720, 450))
    if '--dry' not in A and not only: head, size = pack(os.path.join(ROOT, 'web', 'assets', 'city', city + '.bin'), out); print(city, sum(h['i'] // 3 for h in head), 'tris', size // 1024, 'KB')
