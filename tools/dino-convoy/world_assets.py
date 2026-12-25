"""Prepares the photo textures and skies. Sources (see assets/CREDITS.md) must already be on disk:
    python3 world_assets.py <terrain3d repo> <hterrain demo repo> <ez-tree package> <folder of decoded .npy skies> <out>
"""
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
T3, HT, EZ, HDR, OUT = sys.argv[1:6]
t = T3 + '/project/demo/assets/textures/'; z = HT + '/addons/zylann.hterrain_demo/textures/ground/src/'; e = EZ + '/src/lib/assets/'
os.makedirs(OUT, exist_ok=True)
rng = np.random.RandomState(4)
op = lambda f, m='RGB': Image.open(f).convert(m)
sz = lambda im, n: im.resize((n, n), Image.LANCZOS)

def save(im, name, q): im.save('%s/%s.webp' % (OUT, name), quality=q, method=6); print(name, im.size, os.path.getsize('%s/%s.webp' % (OUT, name)) // 1024, 'KB')

def layer(name, col, nrm, hgt, q=62, flip=False):
    save(sz(col, 1024), 'g_%s' % name, q)
    n = np.asarray(sz(nrm.convert('RGB'), 512)).astype(float); h = np.asarray(sz(hgt.convert('L'), 512)).astype(float)
    if flip: n[..., 1] = 255 - n[..., 1]
    h = (h - np.percentile(h, 1)) / max(1, np.percentile(h, 99) - np.percentile(h, 1)) * 255
    save(Image.fromarray(np.dstack([n[..., 0], n[..., 1], np.clip(h, 0, 255)]).astype('uint8')), 'n_%s' % name, 82)

a = Image.open(t + 'ground037_alb_ht.png'); layer('moss', a.convert('RGB'), op(t + 'ground037_nrm_rgh.png'), a.getchannel('A'))
a = Image.open(t + 'rock023_alb_ht.png'); layer('cliff', a.convert('RGB'), op(t + 'rock023_nrm_rgh.png'), a.getchannel('A'))
layer('leaves', op(z + 'leaves/leaves_albedo.png'), op(z + 'leaves/leaves_normal.png'), op(z + 'leaves/leaves_depth.png', 'L'))
layer('dirt', op(z + 'sand/sand_albedo.png'), op(z + 'sand/sand_normal.png'), op(z + 'sand/sand_depth.png', 'L'))
layer('rocks', op(z + 'rocks07/Rocks07_col.png'), op(z + 'rocks07/Rocks07_nrm.jpg'), op(z + 'rocks07/Rocks07_disp.jpg', 'L'))
save(sz(op(e + 'bark/pine_color_1k.jpg'), 512), 'bark', 80)
save(sz(op(e + 'bark/pine_normal_1k.jpg'), 512), 'bark_n', 82)

# ---- a full fir bough built from the photographed sprig
tw = Image.open(e + 'leaves/pine_color.png').convert('RGBA')
A = np.asarray(tw).astype(float); lum = A[..., :3].mean(-1, keepdims=True)
A[..., :3] = (lum + (A[..., :3] - lum) * .62) * np.array([.80, .90, .92]); tw = Image.fromarray(np.clip(A, 0, 255).astype('uint8'))
N = 1024; S = 1
bough = Image.new('RGBA', (N, N), (0, 0, 0, 0))
def paste(cx, cy, ang, size, shade):
    im = tw.resize((int(size), int(size)), Image.LANCZOS)
    B = np.asarray(im).astype(float).copy(); B[..., :3] *= shade; im = Image.fromarray(np.clip(B, 0, 255).astype('uint8'))
    # the sprig's stem foot sits at (0.44, 0.99) of its picture
    pad = Image.new('RGBA', (im.width * 2, im.height * 2)); pad.paste(im, (int(im.width - .44 * im.width), int(im.height - .99 * im.height)))
    r = pad.rotate(-math.degrees(ang), Image.BICUBIC)
    bough.alpha_composite(r, (max(0, int(cx - r.width / 2)), max(0, int(cy - r.height / 2)))) if cx - r.width / 2 >= 0 and cy - r.height / 2 >= 0 and False else comp(r, int(cx - r.width / 2), int(cy - r.height / 2))
def comp(r, x, y):
    x0, y0 = max(0, x), max(0, y); x1, y1 = min(N, x + r.width), min(N, y + r.height)
    if x1 > x0 and y1 > y0: bough.alpha_composite(r.crop((x0 - x, y0 - y, x1 - x, y1 - y)), (x0, y0))
for lay, (sh0, sh1, cnt) in enumerate(((.40, .55, 9), (.60, .85, 11), (.85, 1.15, 12))):
    for i in range(cnt):
        k = i / (cnt - 1); y = N * (.985 - .64 * k); sd = 1 if (i + lay) % 2 else -1
        w = math.sin(math.pi * min(1, .20 + .80 * (1 - k))) ** .7
        size = N * (.17 + .25 * w) * rng.uniform(.75, 1.15)
        paste(N / 2 + sd * rng.uniform(0, 8), y, sd * rng.uniform(.78, 1.18) * (1 - .35 * k), size, rng.uniform(sh0, sh1))
paste(N / 2, N * .42, 0.02, N * .36, 1.05)
d = ImageDraw.Draw(bough)
st = Image.new('RGBA', (N, N)); ds = ImageDraw.Draw(st)
for i in range(60):
    k = i / 60; ds.line([(N / 2 + 4 * math.sin(k * 5), N * (1 - .6 * k)), (N / 2 + 4 * math.sin((k + .02) * 5), N * (1 - .6 * (k + .02)))], fill=(66, 50, 38, 255), width=int(13 * (1 - k)) + 3)
bough = Image.alpha_composite(st, bough)
def bleed(im):
    """Spread leaf colour into the transparent area so edges don't show a dark halo."""
    c, al = im.convert('RGB'), im.getchannel('A'); base = np.asarray(im).astype(float); acc, wt = np.zeros(base.shape[:2] + (3,)), np.zeros(base.shape[:2] + (1,))
    w = base[..., 3:] / 255
    for r in (2, 6, 16, 48):
        b = np.dstack([np.asarray(Image.fromarray((base[..., i] * w[..., 0]).astype('uint8')).filter(ImageFilter.GaussianBlur(r))) for i in range(3)]).astype(float)
        bw = np.asarray(Image.fromarray((w[..., 0] * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))).astype(float)[..., None] / 255
        m = (wt < .02); acc = np.where(m & (bw > .01), b / np.maximum(bw, .01), acc); wt = np.where(m, bw, wt)
    out = base[..., :3] * w + acc * (1 - w)
    return Image.fromarray(np.dstack([np.clip(out, 0, 255), base[..., 3]]).astype('uint8'))
save(bleed(bough), 'bough', 80)

# ---- fern frond and grass tuft, drawn leaf by leaf
K = 3; W = 512 * K
def leafpoly(dr, x, y, a, ln, wd, c):
    pts = []
    for s in (1, -1):
        seq = [i / 8 for i in range(9)]
        if s < 0: seq = seq[::-1]
        for q in seq:
            ww = wd * math.sin(math.pi * min(1, q * .92 + .08)) ** .8; aa = a + .25 * q * (1 if math.cos(a) > 0 else -1)
            pts.append((x + math.cos(aa) * ln * q - math.sin(aa) * ww * s, y + math.sin(aa) * ln * q + math.cos(aa) * ww * s))
    dr.polygon(pts, fill=c)
fern = Image.new('RGBA', (W // 2, W), (0, 0, 0, 0)); dr = ImageDraw.Draw(fern)
for i in range(46):
    k = i / 45; y = W * (.97 - .93 * k); pr = math.sin(math.pi * min(1, .13 + .87 * k)) ** .75 * (1 - k * .25)
    for sd in (-1, 1):
        ln = W * .235 * pr * rng.uniform(.92, 1.05); a = (-.42 if sd > 0 else math.pi + .42) + rng.normal(0, .05)
        for j in range(13):  # leaflets on each side arm
            q = (j + .5) / 13; px, py = W / 4 + math.cos(a) * ln * q, y + math.sin(a) * ln * q + 10 * K * q * q
            for s2 in (-1, 1):
                g = rng.uniform(.70, 1.08) * (.82 + .25 * q); c = (int(74 * g), int(104 * g), int(48 * g), 255)
                leafpoly(dr, px, py, a + s2 * (.95 - .35 * q), ln * .16 * (1 - q * .55) + 2 * K, 2.5 * K * (1 - q * .4), c)
        dr.line([(W / 4, y), (W / 4 + math.cos(a) * ln, y + math.sin(a) * ln + 10 * K)], fill=(92, 104, 58, 255), width=K)
    dr.line([(W / 4, y), (W / 4, y - W * .021)], fill=(98, 92, 56, 255), width=max(K, int(5 * K * (1 - k))))
save(bleed(fern.resize((256, 512), Image.LANCZOS)), 'fern', 80)
gr = Image.new('RGBA', (W, W), (0, 0, 0, 0)); dr = ImageDraw.Draw(gr)
for i in range(150):
    x = W * rng.normal(.5, .15); lean = (x / W - .5) * 1.5 + rng.normal(0, .22); h = W * rng.uniform(.45, .96) * (1 - .5 * abs(x / W - .5)); wd = rng.uniform(2.2, 4.4) * K
    g = rng.uniform(.62, 1.05) * (.7 + .3 * i / 150); dry = rng.rand() < .22
    base = np.array([146, 130, 84] if dry else [92, 108, 54]) * g
    L, R = [], []
    for j in range(15):
        k = j / 14; px = x + lean * h * k * k * .75; py = W - h * k; w_ = wd * (1 - k) ** .8
        L.append((px - w_, py)); R.append((px + w_, py))
    for j in range(14):
        c = tuple(int(v) for v in np.clip(base * (.45 + .70 * j / 14), 0, 255)) + (255,)
        dr.polygon([L[j], L[j + 1], R[j + 1], R[j]], fill=c)
save(bleed(gr.resize((512, 512), Image.LANCZOS)), 'grass', 78)

# ---- tiling cloud noise used for blending and mist (r,g,b = three independent fields)
def tile_noise(n, seed):
    r = np.random.RandomState(seed); out = np.zeros((n, n))
    for o in range(1, 7):
        c = 2 ** (o + 1); g = r.rand(c, c); im = np.tile(g, (3, 3)); im = np.asarray(Image.fromarray((im * 255).astype('uint8')).resize((n * 3, n * 3), Image.BICUBIC)).astype(float)[n:2 * n, n:2 * n] / 255
        out += im / 2 ** (o * .85)
    out -= out.min(); return out / out.max()
save(Image.fromarray((np.dstack([tile_noise(256, s) for s in (1, 2, 3)]) * 255).astype('uint8')), 'noise', 88)

# ---- smoke / dust puffs, 2 x 2
def puff(seed):
    r = np.random.RandomState(seed); n = 256; yy, xx = np.mgrid[0:n, 0:n] / n - .5; al = np.zeros((n, n)); sh = np.zeros((n, n))
    for i in range(46):
        a, d = r.uniform(0, 6.28), r.uniform(0, .24); cx, cy, rd = math.cos(a) * d, math.sin(a) * d, r.uniform(.07, .17)
        q = np.clip(1 - ((xx - cx) ** 2 + (yy - cy) ** 2) / rd ** 2, 0, 1) ** 1.5; al = al + q * .30 * (1 - al); sh = np.maximum(sh, q * (1.0 - .9 * (cy + .3)))
    nz = tile_noise(n, seed + 50); al = np.clip(al * (.45 + 1.0 * nz), 0, 1) * np.clip((.5 - np.hypot(xx, yy)) * 5, 0, 1)
    g = 150 + 95 * np.clip(sh * .8 + nz * .35, 0, 1)
    return np.dstack([g, g, g, al * 255]).astype('uint8')
save(Image.fromarray(np.vstack([np.hstack([puff(1), puff(2)]), np.hstack([puff(3), puff(4)])])), 'puff', 80)

# ---- skies
def tm(a): return np.clip(a * (2.51 * a + .03) / (a * (2.43 * a + .59) + .14), 0, 1)
def down(a, h):
    k = a.shape[0] // h; return a[:h * k, :2 * h * k].reshape(h, k, 2 * h, k, 3).mean((1, 3))
tab = np.load(HDR + '/table.npy'); forest = np.load(HDR + '/forest.npy')
def sky(name, a, ex, sat, tint, q=80):
    s = down(np.minimum(a, 40), 1024)[:512]; l = s.mean(-1, keepdims=True); s = (l + (s - l) * sat) * np.array(tint) * ex
    im = (np.clip(s / (1 + s * .55), 0, 1) ** (1 / 2.2) * 255).astype('uint8'); save(Image.fromarray(im), 'sky_' + name, q)
sky('day', tab, 3.2, .72, [1.06, 1.0, .95])
def env(name, a, ex, sat, tint, floor):
    s = down(a, 64); l = s.mean(-1, keepdims=True); s = (l + (s - l) * sat) * np.array(tint) * ex; s = np.minimum(s, 6.0)
    if floor is not None: s[33:] = s[33:] * .35 + np.array(floor) * .65
    m = np.maximum(s.max(-1), 1e-6); ex_ = np.ceil(np.log2(m)); sc = 2.0 ** -ex_ * 255
    b = np.dstack([np.clip(s * sc[..., None], 0, 255), ex_ + 128]).astype('uint8'); open('%s/env_%s.bin' % (OUT, name), 'wb').write(b.tobytes()); print('env', name, s[:32].mean((0, 1)).round(2), s[32:].mean((0, 1)).round(2))
env('forest', forest, 2.0, .7, [1, 1, 1], None)
env('canyon', tab, 3.4, .6, [1.10, 1.0, .90], [.42, .25, .16])
env('volcanic', tab, 1.5, .25, [1.12, .95, .85], [.07, .05, .05])
