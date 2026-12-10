"""Labelled contact sheet / before-after strip.

usage: python3 sheet.py out.png [--cols 2] [--w 640] [--label TEXT] img [--label TEXT] img ...
A --label applies to the next image. Images are scaled to width --w, keeping the aspect ratio.
"""
import sys

from PIL import Image, ImageDraw, ImageFont


def main():
    args = sys.argv[1:]
    if not args or args[0] in ("-h", "--help"):
        print(__doc__.strip())
        sys.exit(0 if args else 2)
    out, cols, w, items, label = args.pop(0), 2, 640, [], None
    while args:
        a = args.pop(0)
        if a == "--cols":
            cols = int(args.pop(0))
        elif a == "--w":
            w = int(args.pop(0))
        elif a == "--label":
            label = args.pop(0)
        else:
            items.append((a, label))
            label = None
    ims = []
    for path, lab in items:
        im = Image.open(path).convert("RGB")
        im = im.resize((w, int(im.height * w / im.width)), Image.LANCZOS)
        if lab:
            d = ImageDraw.Draw(im)
            try:
                f = ImageFont.truetype("DejaVuSans-Bold.ttf", max(14, w // 28))
            except OSError:
                f = ImageFont.load_default()
            d.rectangle((0, 0, w, max(14, w // 28) + 12), fill=(0, 0, 0))
            d.text((8, 5), lab, fill=(255, 255, 255), font=f)
        ims.append(im)
    if not ims:
        sys.exit("sheet.py: no images given (see --help)")
    h = max(im.height for im in ims)
    rows = (len(ims) + cols - 1) // cols
    sheet = Image.new("RGB", (w * cols, h * rows), (20, 20, 20))
    for k, im in enumerate(ims):
        sheet.paste(im, ((k % cols) * w, (k // cols) * h))
    sheet.save(out)
    print(out, sheet.size)


if __name__ == "__main__":
    main()
