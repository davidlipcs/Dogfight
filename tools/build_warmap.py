"""Builds the pictures and data of the war map (web/js/warmap.js) into web/assets/war/:

  world.jpg    the whole world, lon -180..180, lat 84..-60 (4096 x 1638)
  europe.jpg   Europe in detail, lon -26..62, lat 72..30
  asia.jpg     East Asia in detail, lon 100..150, lat 54..4
  height.png   elevation of the same area as world.jpg, 8 bit (0 = sea level; the curve is in HEIGHT below)
  countries.json   the countries (names, ISO numbers, outlines as shared arcs)

Sources (all free): the NASA "Blue Marble" satellite picture (public domain, from the npm package three-globe),
elevation and sea depth from the AWS Terrain Tiles (Mapzen terrarium), coastlines and countries from Natural Earth
(public domain, npm package world-atlas).

    python tools/build_warmap.py --marble earth-blue-marble.jpg --atlas <world-atlas package dir> --cache <dir>
"""
import argparse
import json
import math
import os
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

Image.MAX_IMAGE_PIXELS = None
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "web", "assets", "war")
TILE = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png"
WORLD = (-180.0, 180.0, 84.0, -60.0)
# height.png: value = 255 * (metres / 8000) ** 0.6
HEIGHT_MAX, HEIGHT_POW = 8000.0, 0.6


# ------------------------------------------------------------------ elevation
def lat_to_y(lat):
    s = np.sin(np.radians(lat))
    return 0.5 - np.log((1 + s) / (1 - s)) / (4 * math.pi)


class Elevation:
    """a mosaic of terrarium tiles at one zoom, sampled at lon / lat"""

    def __init__(self, z, region, cache):
        lon0, lon1, lat1, lat0 = region
        n = 2 ** z
        self.z = z
        self.x0 = max(0, int(math.floor((lon0 + 180) / 360 * n)))
        self.x1 = min(n - 1, int(math.floor((lon1 + 180) / 360 * n - 1e-9)))
        self.y0 = max(0, int(math.floor(float(lat_to_y(min(lat1, 85.05))) * n)))
        self.y1 = min(n - 1, int(math.floor(float(lat_to_y(max(lat0, -85.05))) * n)))
        w, h = self.x1 - self.x0 + 1, self.y1 - self.y0 + 1
        self.grid = np.zeros((h * 256, w * 256), np.float32)
        os.makedirs(cache, exist_ok=True)
        jobs = [(x, y) for y in range(self.y0, self.y1 + 1) for x in range(self.x0, self.x1 + 1)]
        print("zoom %d: %d tiles" % (z, len(jobs)))
        with ThreadPoolExecutor(16) as ex:
            list(ex.map(lambda j: self._tile(j[0], j[1], cache), jobs))

    def _tile(self, x, y, cache):
        path = os.path.join(cache, "%d_%d_%d.png" % (self.z, x, y))
        if not os.path.exists(path):
            for k in range(4):
                try:
                    data = urllib.request.urlopen(TILE % (self.z, x, y), timeout=40).read()
                    with open(path, "wb") as f:
                        f.write(data)
                    break
                except Exception as e:                      # noqa: BLE001 - try again, a missing tile stays 0
                    if k == 3:
                        print("tile", x, y, e)
                        return
        a = np.asarray(Image.open(path).convert("RGB"), np.float32)
        h = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
        r, c = (y - self.y0) * 256, (x - self.x0) * 256
        self.grid[r:r + 256, c:c + 256] = h

    def sample(self, lon, lat):
        n = 2 ** self.z * 256
        px = (lon + 180) / 360 * n - self.x0 * 256 - 0.5
        py = lat_to_y(np.clip(lat, -85.05, 85.05)) * n - self.y0 * 256 - 0.5
        return ndimage.map_coordinates(self.grid, [py, px], order=1, mode="nearest")


# ------------------------------------------------------------------ topojson
def decode_arcs(topo):
    (sx, sy), (tx, ty) = topo["transform"]["scale"], topo["transform"]["translate"]
    arcs = []
    for a in topo["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in a:
            x += dx
            y += dy
            pts.append((x * sx + tx, y * sy + ty))
        arcs.append(pts)
    return arcs


def ring_points(ring, arcs):
    pts = []
    for i in ring:
        a = arcs[i] if i >= 0 else arcs[~i][::-1]
        pts.extend(a[1:] if pts else a)
    return pts


def unwrap(pts):
    """a ring that crosses the date line runs on past 180 degrees instead of jumping to the other edge"""
    out, off = [], 0.0
    for i, (x, y) in enumerate(pts):
        if i and abs(x - pts[i - 1][0]) > 180:
            off += 360 if x < pts[i - 1][0] else -360
        out.append((x + off, y))
    return out


def polygons(topo, obj):
    arcs = decode_arcs(topo)
    out = []
    for g in obj["geometries"] if obj["type"] == "GeometryCollection" else [obj]:
        polys = [g["arcs"]] if g["type"] == "Polygon" else g["arcs"] if g["type"] == "MultiPolygon" else []
        for p in polys:
            rings = [unwrap(ring_points(r, arcs)) for r in p]
            lo, hi = min(x for x, _ in rings[0]), max(x for x, _ in rings[0])
            for k in range(1, len(rings)):                   # a hole follows its outline over the date line
                mid = sum(x for x, _ in rings[k]) / len(rings[k])
                off = next((o for o in (0, -360, 360) if lo <= mid + o <= hi), 0)
                rings[k] = [(x + off, y) for x, y in rings[k]]
            out.append(rings)
    return out


def land_mask(polys, region, size, ss=2):
    lon0, lon1, lat1, lat0 = region
    W, H = size[0] * ss, size[1] * ss
    im = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(im)
    fx = lambda p, off=0: [((x + off - lon0) / (lon1 - lon0) * W, (lat1 - y) / (lat1 - lat0) * H) for x, y in p]
    for rings in polys:
        for off in (-360, 0, 360):
            xs = [x + off for x, _ in rings[0]]
            if max(xs) < lon0 or min(xs) > lon1:
                continue
            if len(rings) == 1:
                d.polygon(fx(rings[0], off), fill=255)
            else:                                            # holes (the Caspian Sea)
                m = Image.new("L", (W, H), 0)
                dm = ImageDraw.Draw(m)
                dm.polygon(fx(rings[0], off), fill=255)
                for h in rings[1:]:
                    dm.polygon(fx(h, off), fill=0)
                im.paste(255, (0, 0), m)
                d = ImageDraw.Draw(im)
    return np.asarray(im.resize(size, Image.LANCZOS), np.float32) / 255


# ------------------------------------------------------------------ the picture
def fill_from(col, ok, r):
    """colours known only where ok = 1, spread outwards (normalised blur), kept where known"""
    out = col.copy()
    known = ok.copy()
    for s in (1.2, 2.5, 5, 10, 24):
        w = ndimage.gaussian_filter(known, s * r)
        for c in range(3):
            b = ndimage.gaussian_filter(col[..., c] * known, s * r) / np.maximum(w, 1e-4)
            out[..., c] = np.where((known < 0.5) & (w > 0.02), b, out[..., c])
        new = np.where(w > 0.02, 1.0, known)
        col, known = out.copy(), new
    return out


def marble_land(marble, polys):
    """the satellite's land colours without the blue of the coast water"""
    W, H = marble.size
    a = np.asarray(marble, np.float32) / 255
    m = land_mask(polys, (-180, 180, 90, -90), (W, H), ss=1)
    core = ndimage.minimum_filter(m, 3) > 0.9
    return fill_from(a, core.astype(np.float32), 1)


def resample(a, region_src, region, size, order=3):
    """equirectangular a (region_src) at the pixels of region / size"""
    lon0, lon1, lat1, lat0 = region
    W, H = size
    lon = lon0 + (np.arange(W) + 0.5) / W * (lon1 - lon0)
    lat = lat1 - (np.arange(H) + 0.5) / H * (lat1 - lat0)
    sl0, sl1, st, sb = region_src
    h, w = a.shape[:2]
    px = (lon - sl0) / (sl1 - sl0) * w - 0.5
    py = (st - lat) / (st - sb) * h - 0.5
    gy, gx = np.meshgrid(py, px, indexing="ij")
    if a.ndim == 2:
        return ndimage.map_coordinates(a, [gy, gx], order=order, mode="nearest")
    return np.stack([ndimage.map_coordinates(a[..., c], [gy, gx], order=order, mode="nearest") for c in range(a.shape[2])], -1)


def picture(region, size, elev, marble_a, polys, exag):
    lon0, lon1, lat1, lat0 = region
    W, H = size
    lon = lon0 + (np.arange(W) + 0.5) / W * (lon1 - lon0)
    lat = lat1 - (np.arange(H) + 0.5) / H * (lat1 - lat0)
    LA, LO = np.meshgrid(lat, lon, indexing="ij")
    z = elev.sample(LO, LA)
    land = land_mask(polys, region, size)
    col = np.clip(resample(marble_a, (-180, 180, 90, -90), region, size), 0, 1)
    # the satellite picture is dark: lift it, a little more colour, keep the snow from burning out
    g = np.power(col, 0.72)
    grey = g.mean(-1, keepdims=True)
    g = np.clip(grey + (g - grey) * 1.18, 0, 1)
    g = g * 1.06 + np.array([0.012, 0.016, 0.0])
    g = np.where(g > 0.78, 0.78 + (g - 0.78) * 0.45, g)
    # hill shading from the elevation (light from the north west), stronger on the detail maps
    mlat = 111320.0 * (lat1 - lat0) / H
    mlon = 111320.0 * (lon1 - lon0) / W * np.maximum(0.15, np.cos(np.radians(LA)))
    zs = ndimage.gaussian_filter(np.maximum(z, 0), 0.6)
    dzx = np.gradient(zs, axis=1) / mlon * exag
    dzy = -np.gradient(zs, axis=0) / mlat * exag
    nz = 1 / np.sqrt(1 + dzx ** 2 + dzy ** 2)
    sun = np.array([-0.55, 0.55, 0.63])
    shade = (-dzx * sun[0] - dzy * sun[1] + sun[2]) * nz / sun[2]
    shade = np.clip(shade, 0.35, 1.55)
    lc = g * (0.25 + 0.75 * shade)[..., None]
    # the sea: from the depth - light shelf, deep blue, a little relief of the sea floor
    d = np.clip(-z, 0, 7000)
    t = np.clip(1 - np.exp(-d / 900), 0, 1)[..., None]
    t2 = np.clip((d - 2500) / 4500, 0, 1)[..., None]
    shelf, mid, deep = np.array([0.150, 0.330, 0.430]), np.array([0.060, 0.165, 0.275]), np.array([0.032, 0.098, 0.190])
    sc = shelf * (1 - t) + mid * t
    sc = sc * (1 - t2) + deep * t2
    zf = ndimage.gaussian_filter(np.minimum(z, 0), 1.0)
    fx = np.gradient(zf, axis=1) / mlon * exag * 0.5
    fy = -np.gradient(zf, axis=0) / mlat * exag * 0.5
    fs = np.clip(1 + (-fx * sun[0] - fy * sun[1]) * 0.55, 0.72, 1.3)
    sc = sc * fs[..., None]
    # surf: a thin lighter line along the coast on the water side
    near = ndimage.gaussian_filter(land, max(1.0, W / 1500))
    sc = sc + (np.clip(near, 0, 0.5) * 0.16)[..., None] * np.array([0.6, 0.9, 1.0])
    out = sc * (1 - land[..., None]) + lc * land[..., None]
    # inland water in the satellite picture stays; a fine grain takes the plastic look away
    rng = np.random.default_rng(7)
    out = out + rng.normal(0, 0.008, (H, W, 1))
    return Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)), z, land


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--marble", required=True)
    ap.add_argument("--atlas", required=True)
    ap.add_argument("--cache", required=True)
    ap.add_argument("--quality", type=int, default=82)
    a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    topo = json.load(open(os.path.join(a.atlas, "land-10m.json")))
    polys = polygons(topo, topo["objects"]["land"])
    marble = marble_land(Image.open(a.marble).convert("RGB"), polys)
    jobs = [("world", WORLD, (4096, 1638), 4, 14), ("europe", (-26.0, 62.0, 72.0, 30.0), (3520, 1680), 6, 7),
            ("asia", (100.0, 150.0, 54.0, 4.0), (2000, 2000), 6, 7)]
    for name, region, size, zoom, exag in jobs:
        elev = Elevation(zoom, region, a.cache)
        im, z, land = picture(region, size, elev, marble, polys, exag)
        im = im.filter(ImageFilter.UnsharpMask(1.2, 60, 2))
        p = os.path.join(OUT, name + ".jpg")
        im.save(p, quality=a.quality, optimize=True, progressive=True)
        print(name, im.size, os.path.getsize(p) // 1024, "kB")
        if name == "world":
            h = np.where(land > 0.4, np.maximum(z, 8), 0)
            h = ndimage.gaussian_filter(h, 0.8)
            v = np.clip(h / HEIGHT_MAX, 0, 1) ** HEIGHT_POW
            hi = Image.fromarray((v * 255 + 0.5).astype(np.uint8)).resize((2048, 819), Image.LANCZOS)
            hi.save(os.path.join(OUT, "height.png"), optimize=True)
            print("height", os.path.getsize(os.path.join(OUT, "height.png")) // 1024, "kB")
    # the countries: names, ISO numbers, shared arcs (decoded in warmap.js)
    c = json.load(open(os.path.join(a.atlas, "countries-50m.json")))
    geoms = []
    for g in c["objects"]["countries"]["geometries"]:
        arcs = [g["arcs"]] if g["type"] == "Polygon" else g["arcs"]
        geoms.append({"id": g.get("id"), "name": g["properties"]["name"], "arcs": arcs})
    out = {"transform": c["transform"], "arcs": c["arcs"], "countries": geoms}
    p = os.path.join(OUT, "countries.json")
    with open(p, "w") as f:
        json.dump(out, f, separators=(",", ":"), ensure_ascii=False)
    print("countries", len(geoms), os.path.getsize(p) // 1024, "kB")


if __name__ == "__main__":
    main()
