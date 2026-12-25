"""Worn paint and scuffed bed-steel textures (colour, and normal.xy + roughness), made from noise. No source images."""
import os, sys, numpy as np
from PIL import Image, ImageFilter
out = sys.argv[1]; N = 512
def fbm(seed, lo, octs, ax=1, ay=1, pers=.55):
    r = np.random.RandomState(seed); o = np.zeros((N, N)); a = 1; s = 0
    for k in range(octs):
        cx, cy = max(2, int(lo * ax * 2 ** k)), max(2, int(lo * ay * 2 ** k))
        if max(cx, cy) > N: break
        g = np.tile(r.rand(cy, cx), (3, 3)).astype('f4')
        o += a * np.asarray(Image.fromarray(g, 'F').resize((N * 3, N * 3), Image.BICUBIC))[N:2 * N, N:2 * N]; s += a; a *= pers
    return o / s
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def scratches(seed, n, lmin, lmax):
    r = np.random.RandomState(seed); im = Image.new('L', (N * 3, N * 3), 0)
    from PIL import ImageDraw
    d = ImageDraw.Draw(im)
    for i in range(n):
        x, y, a, l = r.rand() * N, r.rand() * N, r.normal(0, .55) + (1.57 if r.rand() < .25 else 0), r.uniform(lmin, lmax)
        for ox in (0, N, 2 * N):
            for oy in (0, N, 2 * N): d.line([(x + ox, y + oy), (x + ox + np.cos(a) * l, y + oy + np.sin(a) * l)], fill=int(r.uniform(70, 255)), width=1 if r.rand() < .85 else 2)
    return np.asarray(im).astype(float)[N:2 * N, N:2 * N] / 255
def nrm(h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; l = np.sqrt(dx * dx + dy * dy + 1)
    return np.clip(-dx / l * .5 + .5, 0, 1), np.clip(dy / l * .5 + .5, 0, 1)
def save(n, a, q): Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).save('%s/%s.webp' % (out, n), quality=q, method=6); print(n, os.path.getsize('%s/%s.webp' % (out, n)) // 1024, 'KB')
c = lambda *v: np.array(v, float) / 255
# paint: near-white so a material colour can tint it; chips down to primer and rust, dusty film
big, med, fin = fbm(1, 3, 6), fbm(2, 9, 5), fbm(3, 60, 3)
sc = scratches(4, 170, 10, 120)
chip = sm(.60, .635, med * .7 + big * .3 + fin * .12 - .04); halo = sm(.55, .62, med * .7 + big * .3 + fin * .10)
col = np.ones((N, N, 3)) * (.86 + .16 * (big[..., None] - .5) + .05 * (fin[..., None] - .5))
col = col * (1 - .12 * halo[..., None]) ; rust = c(104, 62, 38) * (.7 + .8 * fbm(5, 30, 4)[..., None]); dust = sm(.45, .75, big * .6 + fbm(6, 14, 4) * .4)[..., None]
col = col * (1 - .22 * dust) + c(176, 156, 126) * .22 * dust
col = col * (1 - .5 * sc[..., None]) + .5 * sc[..., None] * c(205, 204, 200); col = col * (1 - chip[..., None]) + rust * chip[..., None]
rough = np.clip(.38 + .26 * dust[..., 0] + .45 * chip + .12 * (fin - .5) + .12 * sc, .2, 1)
hx, hy = nrm((1 - chip) * .7 + fin * .10 - sc * .25, 1.1)
save('paint', col, 80); save('paint_n', np.dstack([hx, hy, rough]), 84)
# bed: dark sprayed liner, worn through to bright steel, mud and rust in the lows
grain, big, med = fbm(11, 128, 2), fbm(12, 3, 6), fbm(13, 11, 5); sc = scratches(14, 90, 14, 150) * .7
wear = sm(.60, .74, med * .6 + big * .4 + .10 * grain + .16 * sc)
col = c(38, 39, 41) * (.75 + .6 * grain[..., None]); steel = c(96, 96, 94) * (.75 + .5 * fbm(15, 40, 3)[..., None]); rust = c(98, 62, 42) * (.6 + .8 * fbm(16, 24, 4)[..., None])
col = col * (1 - wear[..., None]) + steel * wear[..., None]; rm = (sm(.55, .7, fbm(17, 7, 5)) * wear)[..., None]; col = col * (1 - rm) + rust * rm
mud = sm(.50, .82, fbm(18, 4, 6) * .7 + grain * .3)[..., None]; col = col * (1 - .45 * mud) + c(84, 72, 57) * (.8 + .4 * grain[..., None]) * .45 * mud
col = col * (1 - .4 * sc[..., None]) + c(160, 160, 158) * .4 * sc[..., None]
rough = np.clip(.82 - .40 * wear + .3 * rm[..., 0] + .25 * mud[..., 0], .3, 1)
hx, hy = nrm(grain * .55 * (1 - .7 * wear) - sc * .2 + mud[..., 0] * .3, 1.8)
save('bed', col, 80); save('bed_n', np.dstack([hx, hy, rough]), 82)
