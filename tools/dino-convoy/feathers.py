"""Draws the feather atlas (left: soft body feather, right: long vane) and the tiling scale-relief texture."""
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/dino-convoy/assets')
S = 4
rng = np.random.RandomState(3)
W, H = 512 * S, 512 * S
img = Image.new('L', (W, H), 0); al = Image.new('L', (W, H), 0)
di, da = ImageDraw.Draw(img), ImageDraw.Draw(al)

def feather(cx, half, soft, n, gap):
    base, tip = H * .985, H * .015
    ln = base - tip
    splits = [(rng.uniform(.25, .9), rng.choice([-1, 1]), rng.uniform(.010, .028)) for _ in range(gap)]
    order = rng.permutation(n)
    for i in order:
        t = i / n                       # 0 root, 1 tip
        y = base - ln * (.04 + .93 * t)
        prof = math.sin(math.pi * min(1, (t * .93 + .07)) ** (.62 if soft else .50)) ** (.8 if soft else .55)
        if not soft: prof = min(1, t / .16) ** .7 * (1 if t < .72 else max(0, 1 - ((t - .72) / .28) ** 2.2))
        for sd in (-1, 1):
            if any(sd == s and abs(t - q) < w for q, s, w in splits): continue
            w = half * prof * rng.uniform(.80 if soft else .95, 1.03)
            ang = .95 - .45 * t + rng.normal(0, .10 if soft else .025)
            x, yy = cx, y
            pts = [(x, yy)]
            for k in range(1, 7):
                u = k / 6
                a = ang * (1 - .45 * u)
                x += sd * math.sin(a) * w / 6 * 1.12; yy -= math.cos(a) * w / 6 * (1.0 if soft else .85)
                pts.append((x, yy))
            g = 150 + rng.randint(-26, 34) - (40 if t < .22 else 0)
            for k in range(6):
                wd = max(1, int((2.6 if soft else 3.4) * S * (1 - k / 9)))
                di.line(pts[k:k + 2], fill=int(g * (.86 + .22 * k / 6)), width=wd + S)
                da.line(pts[k:k + 2], fill=255, width=max(1, wd - (S if soft and k > 3 else 0)))
    for k in range(60):                 # shaft
        t0, t1 = k / 60, (k + 1) / 60
        wd = int((7 if not soft else 4.5) * S * (1 - t0) ** .8) + 1
        di.line([(cx, base - ln * t0), (cx, base - ln * t1)], fill=214 if not soft else 190, width=wd)
        da.line([(cx, base - ln * t0 * .96), (cx, base - ln * t1 * .96)], fill=255, width=wd)

feather(W * .25, W * .215, True, 330, 3)
feather(W * .75, W * .215, False, 420, 5)
g = np.asarray(img.resize((512, 512), Image.LANCZOS)).astype(float); a = np.asarray(al.resize((512, 512), Image.LANCZOS)).astype(float)
g = np.where(a > 8, g, 150)
from PIL import ImageFilter
Image.merge('RGBA', [Image.fromarray(g.astype('uint8'))] * 3 + [Image.fromarray(a.astype('uint8'))]).save(out + '/feather.webp', quality=86, method=6)

# tiling pebbly scale height
N = 256
pts = []
c = 15
for i in range(c):
    for j in range(c): pts.append(((i + .5 + rng.uniform(-.38, .38)) / c, (j + .5 + rng.uniform(-.38, .38)) / c))
pts = np.array(pts); yy, xx = np.mgrid[0:N, 0:N] / N
f1, f2 = np.full((N, N), 9.), np.full((N, N), 9.)
for p in pts:
    dx = np.abs(xx - p[0]); dx = np.minimum(dx, 1 - dx); dy = np.abs(yy - p[1]); dy = np.minimum(dy, 1 - dy)
    d = np.hypot(dx, dy) * c
    f2 = np.where(d < f1, f1, np.minimum(f2, d)); f1 = np.minimum(f1, d)
b = np.clip((f2 - f1) * 1.7, 0, 1); b = b * (2 - b)
Image.fromarray((b * 255).astype('uint8')).save(out + '/scales.webp', quality=80)
print({f: os.path.getsize(out + '/' + f) // 1024 for f in ('feather.webp', 'scales.webp')})
