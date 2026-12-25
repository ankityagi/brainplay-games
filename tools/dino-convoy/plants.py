"""Broadleaf sprigs for bushes and small trees, from the openly licensed EZ-Tree leaf photos (see assets/CREDITS.md).
    python3 plants.py <ez-tree package> <out>
"""
import os, sys
import numpy as np
from PIL import Image, ImageFilter
SRC, OUT = sys.argv[1] + '/src/lib/assets/leaves/', sys.argv[2]


def bleed(im):
    """Spread leaf colour into the transparent area so edges don't show a pale or dark halo."""
    a = np.asarray(im).astype(float); w = (a[..., 3] > 200).astype(float); acc = np.zeros(a.shape[:2] + (3,)); done = np.zeros(a.shape[:2])
    for r in (1.5, 4, 12, 40):
        bw = np.asarray(Image.fromarray((w * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))).astype(float) / 255
        b = np.dstack([np.asarray(Image.fromarray((a[..., i] * w).astype('uint8')).filter(ImageFilter.GaussianBlur(r))) for i in range(3)]).astype(float)
        m = (done < .5) & (bw > .02); acc[m] = (b / np.maximum(bw, .02)[..., None])[m]; done[m] = 1
    out = np.where((w > .5)[..., None], a[..., :3], acc)
    return Image.fromarray(np.dstack([np.clip(out, 0, 255), a[..., 3]]).astype('uint8'))


def sprig(name, x0, x1, sat, tint):
    im = Image.open(SRC + name + '_color.png').convert('RGBA'); n = im.width
    a = np.asarray(im.crop((int(n * x0), 0, int(n * x1), n)).resize((512, 1024), Image.LANCZOS)).astype(float)
    l = a[..., :3].mean(-1, keepdims=True); a[..., :3] = (l + (a[..., :3] - l) * sat) * np.array(tint)
    return bleed(Image.fromarray(np.clip(a, 0, 255).astype('uint8')))


# each half has its stem foot at the bottom, near the middle
at = Image.new('RGBA', (1024, 1024)); at.paste(sprig('oak', .16, .84, .60, (.86, .84, .80)), (0, 0)); at.paste(sprig('ash', .17, .83, .62, (.96, .92, .90)), (512, 0))
f = OUT + '/leafy.webp'; at.resize((1024, 1024)).save(f, quality=74, method=6); print(os.path.getsize(f) // 1024, 'KB')
