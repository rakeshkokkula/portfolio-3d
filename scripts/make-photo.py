"""Turn a photo into public/img/me.webp for the ending reveal.

Usage:
  python scripts/make-photo.py path/to/photo.jpg            # auto square crop, face assumed in the upper part
  python scripts/make-photo.py photo.jpg CX CY SIZE          # manual crop: centre x, centre y, square side (pixels)
"""
import sys
from PIL import Image, ImageOps

src = sys.argv[1]
im = ImageOps.exif_transpose(Image.open(src)).convert('RGB')
W, H = im.size
if len(sys.argv) >= 5:
    cx, cy, side = (int(v) for v in sys.argv[2:5])
else:
    side = min(W, H)
    cx = W // 2
    # portraits: keep the face, which is usually in the upper part of the frame
    cy = side // 2 if H <= W else int(min(H - side / 2, max(side / 2, H * 0.38)))
half = side // 2
box = (max(0, cx - half), max(0, cy - half), min(W, cx + half), min(H, cy + half))
out = im.crop(box).resize((512, 512), Image.LANCZOS)
out.save('public/img/me.webp', quality=86)
print('saved public/img/me.webp from', src, 'crop', box)
