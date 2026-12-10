"""White-out, clipping and flash check for game screenshots.

usage: python3 pixel_check.py IMG [IMG ...] [--white 0.02] [--flash 0.25] [--ignore-top 0.0]
  --white       max share of pure-white pixels (all channels >= 245) per image
  --flash       max jump of mean luminance (0..1) between consecutive images (sorted by name)
  --ignore-top  share of the image height at the top to skip (e.g. 0.3 to ignore the sky/sun)
Prints per image: mean luminance, white share, clipped-channel share. Exit code 1 if a limit is broken.
"""
import argparse
import sys

import numpy as np
from PIL import Image


def stats(path, ignore_top):
    a = np.asarray(Image.open(path).convert("RGB"), dtype=np.float32) / 255.0
    a = a[int(a.shape[0] * ignore_top):]
    lum = 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
    white = np.mean(np.all(a >= 245 / 255.0, axis=-1))
    clip = np.mean(np.any(a >= 254 / 255.0, axis=-1))
    return float(lum.mean()), float(white), float(clip)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("images", nargs="+")
    ap.add_argument("--white", type=float, default=0.02)
    ap.add_argument("--flash", type=float, default=0.25)
    ap.add_argument("--ignore-top", type=float, default=0.0)
    o = ap.parse_args()
    bad, prev = [], None
    for p in sorted(o.images):
        m, w, c = stats(p, o.ignore_top)
        jump = abs(m - prev) if prev is not None else 0.0
        flag = []
        if w > o.white:
            flag.append("WHITE-OUT")
        if jump > o.flash:
            flag.append("FLASH")
        print("%-50s mean %.3f  white %.4f  clipped %.4f  jump %.3f %s" % (p[-50:], m, w, c, jump, " ".join(flag)))
        if flag:
            bad.append(p)
        prev = m
    if bad:
        print("FAILED:", len(bad), "image(s)")
        sys.exit(1)
    print("ok")


if __name__ == "__main__":
    main()
