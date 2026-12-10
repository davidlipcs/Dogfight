"""Photo (scaled by k) with the red edges of a same-size render on top.
usage: cam_overlay.py photo render k out [crop x0,y0,x1,y1 in photo px]"""
import sys
from PIL import Image, ImageFilter, ImageChops
photo, render, k, out = sys.argv[1], sys.argv[2], float(sys.argv[3]), sys.argv[4]
P = Image.open(photo).convert('RGB'); P = P.resize((int(P.width * k), int(P.height * k)), Image.LANCZOS)
R = Image.open(render).convert('RGBA').resize(P.size)
L = R.convert('L').filter(ImageFilter.FIND_EDGES).point(lambda v: 255 if v > 28 else 0)
A = R.split()[3].filter(ImageFilter.FIND_EDGES).point(lambda v: 255 if v > 60 else 0)
E = ImageChops.lighter(L, A)
P.paste(Image.new('RGB', P.size, (255, 30, 30)), (0, 0), E)
if len(sys.argv) > 5:
    x0, y0, x1, y1 = (int(float(v) * k) for v in sys.argv[5].split(','))
    P = P.crop((x0, y0, x1, y1))
P.save(out)
