"""Sculpt -> game mesh. Writes public/dino-convoy/assets/<name>.bin plus baked colour, normal and AO/roughness maps.

    python3 build.py raptor [out_dir]
Needs: numpy numba scikit-image fast-simplification xatlas pillow
"""
import json, math, os, struct, sys, time
import numpy as np
from numba import njit, prange
from skimage.measure import marching_cubes
import fast_simplification, xatlas
from PIL import Image
import sdf, species
from sdf import field, bone_dist, vnoise, fbm, voro, SKIN, MOUTH, TOOTH, CLAW, TONGUE, HORN, BEAK, LID, PAD

T0 = time.time()
log = lambda *a: print('%5.1fs' % (time.time() - T0), *a, flush=True)


def F(pk, pts):
    q = np.array(pts, float)
    q[:, 0] = np.abs(q[:, 0])
    return field(*pk, q)


def grad(pk, pts, e):
    g = np.empty((len(pts), 3))
    for i in range(3):
        o = np.zeros(3); o[i] = e
        g[:, i] = F(pk, pts + o)[0] - F(pk, pts - o)[0]
    return g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-12)


def sparse_grid(pk, lo, hi, h, B=8):
    n = np.ceil((hi - lo) / h / B).astype(int)
    xs = [lo[i] + h * np.arange(n[i] * B + 1) for i in range(3)]
    c = [lo[i] + h * B * (np.arange(n[i]) + 0.5) for i in range(3)]
    C = np.stack(np.meshgrid(*c, indexing='ij'), -1).reshape(-1, 3)
    d = F(pk, C)[0]
    out = np.repeat(np.repeat(np.repeat(d.reshape(n), B, 0), B, 1), B, 2)
    out = np.pad(out, ((0, 1),) * 3, mode='edge').astype(np.float32)
    act = np.nonzero(np.abs(d) < h * B * 1.35)[0]
    off = np.stack(np.meshgrid(*[np.arange(B + 1)] * 3, indexing='ij'), -1).reshape(-1, 3)
    base = np.stack(np.unravel_index(act, n), 1) * B
    for s in range(0, len(act), 4000):
        idx = (base[s:s + 4000, None] + off[None]).reshape(-1, 3)
        out[idx[:, 0], idx[:, 1], idx[:, 2]] = F(pk, lo + idx * h)[0]
    return out


class Warp:
    """Radially magnifies chosen spots so the simplifier and the UV packer spend more there."""
    def __init__(self, spots): self.s = spots
    def fwd(self, p):
        p = p.copy()
        for c, R, a in self.s:
            d = p - c; r2 = (d * d).sum(1) / (R * R)
            p = c + d * (1 + a * np.exp(-r2))[:, None]
        return p
    def inv(self, p):
        p = p.copy()
        for c, R, a in reversed(self.s):
            d = p - c; rr = np.linalg.norm(d, axis=1) / R + 1e-12
            r = rr.copy()
            for _ in range(40):
                e = np.exp(-r * r); f = r * (1 + a * e) - rr; df = 1 + a * e - 2 * a * r * r * e
                r = np.maximum(r - f / np.maximum(df, 0.15), 1e-9)
            p = c + d * (r / rr)[:, None]
        return p


def clip_half(v, f):
    """Keep x >= 0, cutting triangles exactly at the mid-plane."""
    v, out, cache = [list(q) for q in v], [], {}
    def cut(a, b):
        k = (min(a, b), max(a, b))
        if k not in cache:
            A, B = np.array(v[a]), np.array(v[b]); t = A[0] / (A[0] - B[0]); q = A + (B - A) * t; q[0] = 0.0
            cache[k] = len(v); v.append(list(q))
        return cache[k]
    for t in f:
        s = [v[i][0] >= -1e-9 for i in t]
        if all(s): out.append(list(t)); continue
        if not any(s): continue
        poly = []
        for i in range(3):
            a, b = t[i], t[(i + 1) % 3]
            if s[i]: poly.append(a)
            if s[i] != s[(i + 1) % 3]: poly.append(cut(a, b))
        for i in range(1, len(poly) - 1): out.append([poly[0], poly[i], poly[i + 1]])
    v, out = np.array(v), np.array(out)
    ar = np.linalg.norm(np.cross(v[out[:, 1]] - v[out[:, 0]], v[out[:, 2]] - v[out[:, 0]]), axis=1)
    out = out[ar > 1e-12]
    u, inv = np.unique(out, return_inverse=True)
    return v[u], inv.reshape(out.shape)


def cone_mesh(chain, seg):
    """Low-poly lofted spike through (point, radius) stations -> verts, normals, v-coordinate, faces."""
    P = np.array([c[0] for c in chain]); R = [c[1] for c in chain]
    vs, ns, w, fs = [], [], [], []
    ref = np.array([1.0, 0.13, 0.05])
    for i in range(len(P)):
        t = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]; t /= np.linalg.norm(t)
        a = np.cross(t, ref); a /= np.linalg.norm(a); b = np.cross(t, a)
        for j in range(seg):
            q = 2 * math.pi * j / seg; d = a * math.cos(q) + b * math.sin(q)
            vs.append(P[i] + d * R[i]); ns.append(d); w.append(i / (len(P) - 1))
    for i in range(len(P) - 1):
        for j in range(seg):
            a, b, c, d = i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j
            fs += [[a, b, c], [a, c, d]]
    vs, fs = np.array(vs), np.array(fs)
    q = fs[0]; n = np.cross(vs[q[1]] - vs[q[0]], vs[q[2]] - vs[q[0]])
    if n @ ns[q[0]] < 0: fs = fs[:, ::-1]
    return vs, np.array(ns), np.array(w), fs


# ------------------------------------------------------------------ skin
@njit(parallel=True, fastmath=True, cache=True)
def disp(p, arc, v, H, sc, amp, wr, lump, feat, plume):
    """Skin relief in metres: scales, wrinkles, sagging lumps, big bony scales, short plumage."""
    n = p.shape[0]
    out = np.empty(n)
    for i in prange(n):
        x, y, z = abs(p[i, 0]), p[i, 1], p[i, 2]
        s = sc[i]
        d = 0.0
        q = 1.0 / s
        wx, wy, wz = fbm(x / (.09 * H), y / (.09 * H), z / (.09 * H), 3, 2), fbm(x / (.09 * H), y / (.09 * H), z / (.09 * H), 13, 2), fbm(x / (.09 * H), y / (.09 * H), z / (.09 * H), 23, 2)
        if amp[i] > 0.001:
            f1, f2, c = voro((x + wx * s) * q, (y + wy * s) * q, (z + wz * s) * q, 7)
            b = min(1.0, (f2 - f1) * 2.6)
            d += amp[i] * s * (0.115 * b * (2 - b) + 0.035 * c)
            f1, f2, c = voro(x * q * 2.7, y * q * 2.7, z * q * 2.7, 17)
            d += amp[i] * s * 0.030 * min(1.0, (f2 - f1) * 2.5)
        if wr[i] > 0.001:  # folds running across the limb / neck
            a = arc[i] / H
            g = vnoise(a * 34 + wx * 2.2, v[i] * 2.0 + wy, x / (.12 * H), 31)
            g2 = vnoise(a * 78 + wy * 2.5, v[i] * 3.5 + wx, x / (.08 * H), 37)
            d += wr[i] * H * (0.0050 * (1 - abs(g)) ** 3 * -1 + 0.0010 * (1 - abs(g2)) ** 3 * -1)
            c1 = abs(vnoise(x / (.05 * H) + wx, y / (.05 * H), z / (.05 * H) + wy, 41))
            d -= wr[i] * H * 0.0013 * (1 - c1) ** 4
        d += lump[i] * H * 0.007 * fbm(x / (.10 * H), y / (.10 * H), z / (.10 * H), 51, 3)
        if feat[i] > 0.001:
            f1, f2, c = voro(x / (.052 * H), y / (.052 * H), z / (.052 * H), 61)
            if c > 0.45:
                b = max(0.0, 1 - f1 / 0.34)
                d += feat[i] * H * 0.0085 * b * b * (3 - 2 * b)
        if plume[i] > 0.001:  # overlapping short plumage: long cells along the body, plus barbs
            a = arc[i] / H
            ang = v[i]
            f1, f2, c = voro(a * 17 + wx * .5, ang * 7.5 + wy * .5, x / (.055 * H), 71)
            d += plume[i] * H * (0.0050 * (1 - f1) + 0.0016 * c)
            d += plume[i] * H * 0.0011 * vnoise(a * 22 + wx * 3, ang * 85 + wx * 6, x / (.012 * H), 81)
            d += plume[i] * H * 0.0009 * vnoise(a * 45 + wx * 3, ang * 170 + wy * 8, x / (.006 * H), 91)
        out[i] = d
    return out


@njit(parallel=True, fastmath=True, cache=True)
def noise_arr(p, f, s, o):
    r = np.empty(p.shape[0])
    for i in prange(p.shape[0]):
        r[i] = fbm(abs(p[i, 0]) * f, p[i, 1] * f, p[i, 2] * f, s, o)
    return r


@njit(parallel=True, fastmath=True, cache=True)
def cell_arr(p, sc):
    r = np.empty((p.shape[0], 2))
    for i in prange(p.shape[0]):
        q = 1.0 / sc[i]
        f1, f2, c = voro(abs(p[i, 0]) * q, p[i, 1] * q, p[i, 2] * q, 7)
        r[i, 0], r[i, 1] = min(1.0, (f2 - f1) * 2.4), c
    return r


sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
hexc = lambda s: np.array([int(s[i:i + 2], 16) / 255 for i in (1, 3, 5)])
mix = lambda a, b, t: a + (b - a) * (t[:, None] if np.ndim(t) else t)

PAL = dict(
    raptor=dict(back='#33291f', side='#786650', belly='#b5a68e', bar='#1d1712', face='#45413a', leg='#5f5341', accent='#6d4630'),
    dilo=dict(back='#30332a', side='#62604a', belly='#a0977f', bar='#22241d', face='#4f4e3d', leg='#524e3f', accent='#7c4a36'),
    trike=dict(back='#453d35', side='#74675a', belly='#978a78', bar='#38312a', face='#6f6458', leg='#655a4d', accent='#7a5442'),
    carno=dict(back='#362722', side='#68493b', belly='#a08f79', bar='#261b16', face='#594036', leg='#54423a', accent='#8c7158'),
    trex=dict(back='#2a2621', side='#574c40', belly='#8c7f6d', bar='#1d1a16', face='#4a4137', leg='#494036', accent='#6b5342'),
)


def main(name, out):
    b = species.build(name)
    s, H, L = b['s'], b['H'], b['L']
    P, S, G = s.pack()
    hard = s.groups['hard']
    soft = P[P[:, 1] != hard]
    pk = (soft, S, G)
    names = [q[0] for q in s.bones]
    nb = len(names)
    st = S[int(P[0, 6]):int(P[0, 7])]  # trunk stations
    hc = b['HL']((0, .05, .45))
    foot = np.array(s.bones[s.bone_ix['toesL']][2]) + np.array([0, 0, .06 * H])
    spots = [(np.array([0.10 * L, hc[1], hc[2]]), .62 * L, 1.35 if name != 'trike' else .7), (foot, .16 * H, .8)]
    if name != 'trike':
        hd = np.array(s.bones[s.bone_ix['handL']][2]); spots.append((hd, .12 * H, .9 if name != 'trex' else .3))
    W = Warp(spots)

    # ---- mesh
    h = H * (.0046 if name != 'trike' else .0060)
    zz, yy, xx = S[:, 1], S[:, 0], S[:, 3]
    lo = np.array([-6 * h, -.02 * H, zz.min() - .03 * H])
    hi = np.array([(.75 if name == 'trike' else .36) * H, (yy + S[:, 2]).max() + .30 * L, zz.max() + .10 * H + .05 * L])
    d = sparse_grid(pk, lo, hi, h)
    v, f, _, _ = marching_cubes(d, 0.0)
    v = v * h + lo
    if np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])[0] @ grad(pk, v[f[:1, 0]], h)[0] < 0: f = f[:, ::-1]
    log(name, 'surface', len(v), len(f))
    target = dict(raptor=8200, dilo=8200, carno=8800, trex=10500, trike=9500)[name]
    w, f = fast_simplification.simplify(W.fwd(v).astype(np.float32), f.astype(np.int32), target_count=int(target * 1.03), agg=5)
    v = W.inv(w.astype(float))
    for _ in range(3): v = v - grad(pk, v, h * .6) * np.clip(F(pk, v)[0], -.01 * H, .01 * H)[:, None]
    v, f = clip_half(v, f)
    v[np.abs(v[:, 0]) < h * .3, 0] = 0
    log('simplified', len(v), len(f))

    # ---- UVs
    vm, idx, uv = atlas(W.fwd(v), f)
    v = v[vm]; f = idx.astype(int)
    TX = 1024
    uv = uv * np.array([1.0, 0.955])
    n0 = grad(pk, v, h * .7)
    arc = F(pk, v)[2]
    log('atlas', len(v))

    # ---- skin weights
    def weights(q, arc):
        q = q * [1.0, 1, 1]; q[:, 0] = np.abs(q[:, 0])
        D = bone_dist(soft, S, q, nb).astype(float)
        trunk = np.minimum(field(soft[:1], S, np.zeros(1) + 1e-5, q)[0], 1e3)
        free = soft[(soft[:, 5] < 0) & (soft[:, 2] == 0)]
        if len(free):
            fr = free.copy(); fr[:, 1] = 0
            trunk = np.minimum(trunk, field(fr, S, np.zeros(1) + 1e-5, q)[0] + .01 * H)
        spine = [n for n in names if n.startswith('tail')][::-1] + ['pelvis', 'chest', 'neck1'] + (['neck2'] if 'neck2' in names else [])
        a_of = lambda bone: arc_at(st, s.bones[s.bone_ix[bone]][2])
        joints = [a_of(n) for n in spine[:-1 if False else None]]
        # joint i separates segment i-1 / i; tails own the part behind their head
        nt = sum(n.startswith('tail') for n in spine)
        cuts = [a_of(n) for n in spine[:nt]] + [a_of(n) for n in spine[nt + 1:]]
        Wt = np.zeros((len(q), nb))
        M = np.ones(len(q))
        rem = np.ones(len(q))
        for i, n in enumerate(spine):
            if i < len(cuts):
                gap = min([abs(cuts[i] - c) for j, c in enumerate(cuts) if j != i])
                t = sm(cuts[i] - .42 * gap, cuts[i] + .42 * gap, arc)
            else: t = np.zeros(len(q))
            Wt[:, s.bone_ix[n]] = rem * (1 - t); rem = rem * t
        E = np.zeros((len(q), nb))
        limb = [i for i in range(nb) if names[i] not in spine]
        sig = np.array([(.040 if names[i].startswith(('femur', 'hum')) else .020) * H for i in range(nb)])
        if name == 'trike': sig = sig * 1.5
        Dm = np.minimum(D[:, limb].min(1), trunk)
        for i in limb: E[:, i] = np.exp(-(D[:, i] - Dm) / sig[i] * 1.6)
        # wrists and ankles bend crisply along the limb axis
        sp = np.exp(-(trunk - Dm) / (.030 * H) * 1.6)
        A = E + Wt * sp[:, None]
        A /= A.sum(1, keepdims=True)
        return A
    A = weights(v, arc)
    # smooth over the surface, welded by position
    key = np.unique(np.round(v / (h * .05)).astype(int), axis=0, return_inverse=True)[1].reshape(-1)
    nk = key.max() + 1
    e = np.unique(np.sort(np.concatenate([key[f[:, [0, 1]]], key[f[:, [1, 2]]], key[f[:, [2, 0]]]]), 1), axis=0)
    Ak = np.zeros((nk, nb)); Ak[key] = A
    for _ in range(4):
        N_ = Ak.copy(); c = np.ones(nk)
        np.add.at(N_, e[:, 0], Ak[e[:, 1]]); np.add.at(N_, e[:, 1], Ak[e[:, 0]])
        np.add.at(c, e[:, 0], 1); np.add.at(c, e[:, 1], 1)
        Ak = N_ / c[:, None]
    A = Ak[key]

    # ---- spikes (teeth, claws)
    hp = P[P[:, 1] == hard]
    chains, cur = [], None
    for r in hp:
        if r[0] == 1:
            chains.append((int(r[4]), int(r[5]), None, r)); cur = None; continue
        a, bb = r[6:9], r[9:12]
        if cur is not None and np.allclose(cur[2][-1][0], a) and cur[1] == int(r[5]): cur[2].append((bb, r[13]))
        else:
            cur = (int(r[4]), int(r[5]), [(a, r[12]), (bb, r[13])], None); chains.append(cur)
    Vs, Ns, Us, Fs, As, base = [v], [n0], [uv], [f], [A], len(v)
    for m, bone, ch, r in chains:
        if ch is None:
            th = np.linspace(0, math.pi, 5); q = []; seg = 7
            R = r[18:27].reshape(3, 3).T
            pts = np.array([[math.sin(t) * math.cos(2 * math.pi * j / seg), math.cos(t), math.sin(t) * math.sin(2 * math.pi * j / seg)] for t in th for j in range(seg)])
            cv = pts * r[9:12] @ R.T + r[6:9]; cn = (pts / r[9:12]) @ R.T; cn /= np.linalg.norm(cn, axis=1, keepdims=True)
            cw = np.repeat(np.linspace(0, 1, 5), seg)
            cf = np.array([t for i in range(4) for j in range(seg) for t in ([i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg], [i * seg + j, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j])])
        else:
            cv, cn, cw, cf = cone_mesh(ch, 5 if m == TOOTH else 7)
        u = np.stack([.02 + .96 * cw, np.full(len(cw), .975 if m == TOOTH else .990)], 1)
        a = np.zeros((len(cv), nb)); a[:, bone] = 1
        Vs.append(cv); Ns.append(cn); Us.append(u); Fs.append(cf + base); As.append(a); base += len(cv)
    nbody = len(v)
    V_, N_, U_, F_, A_ = [np.concatenate(q) for q in (Vs, Ns, Us, Fs, As)]
    log('with spikes', len(V_), len(F_))

    # ---- bake
    img = bake(name, b, pk, v, f, uv, n0, TX, H, L, st, s, nb, soft, S, h)
    os.makedirs(out, exist_ok=True)
    for k, (arr, q) in img.items(): Image.fromarray(arr).save('%s/%s_%s.webp' % (out, name, k), quality=q, method=6)

    ex = {}
    if name == 'raptor': ex['feathers'] = plumage(b, v, f, n0, A, arc, st, H, L, s, names, pk)
    write(name, b, out, V_, N_, U_, F_, A_, nbody, ex)
    log('done', {k: os.path.getsize('%s/%s' % (out, k)) // 1024 for k in os.listdir(out) if k.startswith(name)})


def arc_at(st, p):
    d = np.hypot(st[:, 0] - p[1], st[:, 1] - p[2])
    return st[int(d.argmin()), 6]


def atlas(w, f):
    a = xatlas.Atlas()
    a.add_mesh(w.astype(np.float32), f.astype(np.uint32))
    co, po = xatlas.ChartOptions(), xatlas.PackOptions()
    co.max_iterations = 3; co.normal_deviation_weight = 1.4; co.max_cost = 3.2
    po.resolution = 1024; po.padding = 5; po.bruteForce = True
    a.generate(co, po)
    log('charts', a.chart_count, 'util', round(a.utilization, 2) if np.ndim(a.utilization) == 0 else a.utilization)
    return a[0]


@njit(cache=True)
def raster(uv, f, W):
    tri = np.full((W, W), -1, np.int32); bc = np.zeros((W, W, 3), np.float32)
    for pas in range(2):
        g = 1.6 if pas == 0 else 0.0
        for t in range(f.shape[0]):
            ax, ay = uv[f[t, 0], 0] * W - .5, uv[f[t, 0], 1] * W - .5
            bx, by = uv[f[t, 1], 0] * W - .5, uv[f[t, 1], 1] * W - .5
            cx, cy = uv[f[t, 2], 0] * W - .5, uv[f[t, 2], 1] * W - .5
            ar = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
            if abs(ar) < 1e-9: continue
            x0, x1 = int(max(0, math.floor(min(ax, bx, cx) - g))), int(min(W - 1, math.ceil(max(ax, bx, cx) + g)))
            y0, y1 = int(max(0, math.floor(min(ay, by, cy) - g))), int(min(W - 1, math.ceil(max(ay, by, cy) + g)))
            la, lb, lc = math.hypot(cx - bx, cy - by), math.hypot(ax - cx, ay - cy), math.hypot(bx - ax, by - ay)
            for y in range(y0, y1 + 1):
                for x in range(x0, x1 + 1):
                    u = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / ar
                    v = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / ar
                    w = 1 - u - v
                    if pas == 0:  # gutter: allow a margin of g pixels past each edge
                        if u * abs(ar) < -g * la or v * abs(ar) < -g * lb or w * abs(ar) < -g * lc: continue
                        if tri[y, x] >= 0: continue
                    elif u < -1e-4 or v < -1e-4 or w < -1e-4: continue
                    tri[y, x] = t; bc[y, x, 0] = u; bc[y, x, 1] = v; bc[y, x, 2] = w
    return tri, bc


def bake(name, b, pk, v, f, uv, n0, TX, H, L, st, s, nb, soft, S, h):
    tri, bc = raster(uv, f, TX)
    ys, xs = np.nonzero(tri >= 0)
    t, w = f[tri[ys, xs]], bc[ys, xs].astype(float)
    p = (v[t] * w[:, :, None]).sum(1)
    for _ in range(2): p = p - grad(pk, p, h * .5) * np.clip(F(pk, p)[0], -.012 * H, .012 * H)[:, None]
    d, mat, arc, vv = F(pk, p)
    n = grad(pk, p, h * .55)
    log('texels', len(p))
    D = bone_dist(soft, S, p, nb).astype(float)
    ix = s.bone_ix
    near = lambda *q: np.min([D[:, ix[k]] for k in q if k in ix], 0)
    # arms folded near the chest must not tint the chest itself
    trunk_d = field(soft[:1], S, np.zeros(1) + 1e-5, p)[0]
    off = lambda *q: near(*q) + .06 * H * (1 - sm(.004 * H, .03 * H, trunk_d))
    limb_lo = 1 - sm(.0, .05 * H, np.minimum(near('metaL', 'toesL', 'ftoesL'), off('handL')) - np.minimum(.0, d))
    limb_mid = 1 - sm(.0, .05 * H, np.minimum(near('tibiaL'), off('foreL')))
    headm = 1 - sm(0, .06 * L, near('head', 'jaw'))
    hz = (p[:, 2] - b['J'][2]) / L
    snout = headm * sm(.25, .55, hz)
    arcH = arc_at(st, b['J'])
    neck = sm(arcH - .55 * H, arcH - .25 * H, arc) * (1 - headm)
    limb = np.clip(limb_lo + limb_mid, 0, 1)
    # the front of the chest is a blunt end where the lofted 'up' direction means nothing: treat it as underside
    front = sm(.40, .66, n[:, 2]) * (1 - sm(.20, .50, n[:, 1]))
    vv = vv * (1 - front) - .85 * front
    dorsal = np.where(trunk_d < .06 * H, vv, (n[:, 1] * .3 - .15) * (1 - front) - .85 * front)
    outer = .10 + .30 * n[:, 1] - .55 * (1 - sm(-.6, .1, n[:, 0]))
    dorsal = mix(dorsal[:, None], outer[:, None], np.clip((1 - sm(-.01 * H, .035 * H, near('femurL', 'humL'))) * sm(-.05 * H, .03 * H, trunk_d) + limb_lo + limb_mid, 0, 1))[:, 0]
    dorsal = dorsal * (1 - headm) + headm * np.clip((p[:, 1] - b['J'][1]) / (.22 * L) + .55 * hz * b['pitch'] * 3, -1, 1)
    skin = (mat == SKIN) | (mat == LID) | (mat == PAD)
    jointd = np.min([np.linalg.norm(p - np.array(s.bones[ix[k]][2]), axis=1) for k in ('femurL', 'tibiaL', 'metaL', 'toesL', 'humL', 'foreL') if k in ix], 0)
    joint = 1 - sm(.05 * H, .16 * H, jointd)

    # relief fields
    base = dict(raptor=.0085, dilo=.0095, trike=.0170, carno=.0100, trex=.0082)[name]
    sc = H * base * (1 + .5 * noise_arr(p, 5 / H, 101, 2)) * (1 - .45 * headm) * (1 - .25 * limb_lo)
    amp = np.where(skin, 1.0, 0.0)
    plume = np.zeros(len(p))
    if name == 'raptor':
        plume = np.clip((1 - snout * 1.4) * (1 - limb_lo) * (1 - .9 * sm(.0, .3, limb_mid - .5)), 0, 1) * skin
        plume *= 1 - sm(.05, .30, hz) * headm
        amp = amp * (1 - plume)
    wr = (np.clip(neck * .9 + joint * .8 + .22, 0, 1.2) * (1 - plume) * (1 - .55 * headm)) * skin
    if name == 'trike': wr = wr * 1.5
    lump = (.7 + .5 * noise_arr(p, 2 / H, 111, 1)) * skin * (1 - .5 * headm)
    feat = np.zeros(len(p))
    if name in ('carno', 'trex', 'trike'): feat = np.clip(sm(-.45, .25, vv), 0, 1) * (1 - limb) * (1 - headm * (1.0 if name != 'trike' else .4)) * dict(carno=1.0, trex=.35, trike=.8)[name] * skin
    horn = (mat == HORN) | (mat == BEAK)
    P9 = [p]
    # normal from the relief, in the tangent plane
    a_ = np.where(np.abs(n[:, 1:2]) < .9, [[0, 1.0, 0]], [[1.0, 0, 0]])
    tu = np.cross(a_, n); tu /= np.linalg.norm(tu, axis=1, keepdims=True); tv = np.cross(n, tu)
    e = H * .0011
    # arc / dorsal coordinate change too, so evaluate them at the shifted points
    def dd(q):
        _, _, A2, V2 = F(pk, q)
        return disp(q, A2.astype(float), V2.astype(float), H, sc, amp, wr, lump, feat, plume)
    def grooves(q):  # growth ridges on horn and beak
        r = noise_arr(q * [2.2, 1, 1], 26 / L, 121, 3)
        return np.where(horn, .010 * L * r * .35, 0) + np.where(mat == MOUTH, .012 * L * noise_arr(q, 30 / L, 131, 2) * .4, 0) + np.where(mat == TONGUE, .01 * L * noise_arr(q, 40 / L, 141, 2) * .3, 0)
    full = lambda q: dd(q) + grooves(q)
    du = (full(p + tu * e) - full(p - tu * e)) / (2 * e)
    dv = (full(p + tv * e) - full(p - tv * e)) / (2 * e)
    lim = np.sqrt(du * du + dv * dv); k = np.minimum(1, 1.25 / np.maximum(lim, 1e-6)); du, dv = du * k, dv * k
    nn = n - tu * du[:, None] - tv * dv[:, None]
    nn /= np.linalg.norm(nn, axis=1, keepdims=True)
    log('relief')
    # cavity: height relative to a slightly blurred height, cheap via neighbours
    h0 = full(p)
    hav = np.mean([full(p + tu * c * H * .006 + tv * q * H * .006) for c, q in ((1, 0), (-1, 0), (0, 1), (0, -1))], 0)
    cav = np.clip((h0 - hav) / (H * .0022), -1, 1)

    # ambient occlusion on a coarser set
    ao = np.zeros(len(p)); tot = 0
    for dist, wgt in ((.012, .5), (.035, .8), (.09, 1.0), (.20, 1.0)):
        for a, c in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)):
            dr = n + .9 * (tu * a + tv * c); dr /= np.linalg.norm(dr, axis=1, keepdims=True)
            q = p + dr * dist * H
            ao += wgt * np.clip(F(pk, q)[0] / (dist * H * .85), 0, 1); tot += wgt
    ao = np.clip(ao / tot, 0, 1) ** 1.25
    log('ao')

    # ---- colour
    C = {k: hexc(c) for k, c in PAL[name].items()}
    big, med, fine = noise_arr(p, 2.6 / H, 201, 3), noise_arr(p, 9 / H, 211, 3), noise_arr(p, 40 / H, 221, 2)
    vb = dorsal + big * .34 + med * .12
    col = mix(np.repeat(C['belly'][None], len(p), 0), C['side'], sm(-.72, -.12, vb))
    col = mix(col, C['back'], sm(.10, .82, vb))
    ac = arc / H
    if name == 'raptor':
        bars = sm(.10, .55, np.sin(ac * 21 + big * 2.6 + vb * .8) + med * .7) * sm(-.35, .35, vb)
        col = mix(col, C['bar'], bars * .72 * (1 - headm))
        col = mix(col, C['accent'], neck * sm(-.3, .5, vb) * .55)
        col = mix(col, C['face'], snout * .8)
    elif name == 'dilo':
        blot = sm(.12, .34, med + .35 * big) * sm(-.6, .1, vb)
        col = mix(col, C['bar'], blot * .62)
        col = mix(col, C['accent'], (mat == HORN) * .85)
        col = mix(col, C['accent'], headm * sm(.05, .3, big + .1) * .25)
    elif name == 'carno':
        bars = sm(.05, .5, np.sin(ac * 15 + big * 3.4) + med * .9) * sm(-.2, .5, vb)
        col = mix(col, C['bar'], bars * .50 * (1 - headm))
        col = mix(col, C['accent'], sm(.18, .38, noise_arr(p, 16 / H, 231, 2)) * (1 - headm) * .35)
        col = mix(col, C['face'], headm * .5)
    elif name == 'trex':
        bars = sm(.0, .6, np.sin(ac * 13 + big * 3.0) + med * .8) * sm(-.25, .55, vb)
        col = mix(col, C['bar'], bars * .45 * (1 - headm))
        col = mix(col, C['accent'], headm * sm(.0, .35, big) * .35)
    else:
        col = mix(col, C['bar'], sm(.05, .35, med + big * .4) * sm(-.3, .4, vb) * .40)
        col = mix(col, C['face'], headm * .5)
        rr = np.linalg.norm((p - b['HL']((0, .06, 0)))[:, :2], axis=1) / L
        fr = headm * sm(.28, .38, rr) * (hz < .12)
        col = mix(col, C['accent'], fr * sm(-.15, .25, np.sin(np.arctan2(p[:, 0], p[:, 1] - b['HL']((0, .06, 0))[1]) * 9) + med) * .45)
    col = mix(col, C['leg'], np.clip(limb_lo * .75 + limb_mid * .3, 0, .8))
    cell = cell_arr(p, sc)
    col = col * (1 + (cell[:, 1:2] - .5) * .20 * amp[:, None] + fine[:, None] * .10 + med[:, None] * .10)
    col = col * (1 + .30 * cav[:, None] * np.where(plume > .3, .55, 1.0)[:, None])
    # keratin, mouth, lids
    kr = noise_arr(p * [3, 1, 1], 22 / L, 241, 3)
    hornc = mix(np.repeat(hexc('#4a4036')[None], len(p), 0), hexc('#a8987c'), np.clip(.45 + kr, 0, 1))
    if name != 'dilo': col = np.where((mat == HORN)[:, None], hornc, col)
    col = np.where((mat == BEAK)[:, None], hornc * .62, col)
    mo = mix(np.repeat(hexc('#7d443f')[None], len(p), 0), hexc('#3a1a1b'), sm(-.2, .5, med + fine * .5))
    col = np.where((mat == MOUTH)[:, None], mo, col)
    col = np.where((mat == TONGUE)[:, None], hexc('#96544f') * (1 + fine[:, None] * .15), col)
    col = np.where((mat == LID)[:, None], col * .55, col)
    eyed = np.linalg.norm(p - b['eye'][0], axis=1) / b['eye'][1]
    col = col * (1 - .45 * (1 - sm(1.1, 2.3, eyed)))[:, None]
    # faces: dark wet nostrils, a stripe through the eye, paler lips and throat, old scars, stained gums
    hx, hy = p[:, 0] / L, (p[:, 1] - b['J'][1]) / L + hz * math.tan(b['pitch'])
    if name != 'trike':
        no = np.linalg.norm((p - b['nost'][0]) / (b['nost'][1] * L), axis=1)
        col = col * (1 - .80 * (1 - sm(.7, 1.25, no)))[:, None]
        ey = (b['eye'][0] - b['J']) / L; ey1 = ey[1] + ey[2] * math.tan(b['pitch'])
        stripe = headm * np.exp(-((hy - ey1 + .10 * np.maximum(hz - ey[2], 0) + .28 * np.maximum(ey[2] - hz, 0) + .02 * med) / .034) ** 2) * sm(-.10, .12, hz) * (1 - sm(.50, .78, hz)) * sm(.02, .06, hx)
        col = mix(col, C['bar'], stripe * dict(raptor=.75, dilo=.7, carno=.55, trex=.6)[name] * skin)
        pale = headm * (1 - sm(-.02, .07, hy + .05 * med)) * skin
        col = mix(col, C['belly'], pale * dict(raptor=.35, dilo=.35, carno=.30, trex=.30)[name])
        crown = headm * sm(.12, .22, hy) * sm(.30, .55, hz) * skin
        if name in ('trex', 'carno'): col = mix(col, C['accent'], crown * sm(-.1, .35, med + big * .4) * .55)
        for (a, c1) in (((.10, .10, .60), (.12, -.01, .50)), ((.09, .13, .72), (.11, .05, .66)), ((.16, .02, .16), (.17, -.06, .30))):
            if name == 'raptor': break
            A0, B0 = np.array(a), np.array(c1); q = np.stack([hx, hy, hz], 1) - A0; ab = B0 - A0; tt = np.clip((q @ ab) / (ab @ ab), 0, 1)
            dl = np.linalg.norm((q - tt[:, None] * ab)[:, 1:], axis=1) + .004 * med
            col = mix(col, hexc('#a98e7c'), (1 - sm(.003, .010, dl)) * headm * skin * .55 * np.sin(np.pi * np.clip(tt, .02, .98)) ** .5)
    # dust and dried mud on the feet, belly shade
    hgt = p[:, 1] / H
    mud = (1 - sm(.03, .34, hgt + big * .12 + med * .08)) * skin
    col = mix(col, hexc('#75644c'), mud * .55)
    col = col * (1 - .42 * (1 - ao))[:, None]
    rough = np.full(len(p), .74) - .10 * headm + .10 * plume - .10 * np.clip(cav, 0, 1) + .08 * np.clip(-cav, 0, 1) + fine * .05 + .08 * mud
    rough = np.where((mat == MOUTH) | (mat == TONGUE), .34, rough)
    rough = np.where(mat == LID, .42, rough); rough = np.where(horn, .50 + kr * .1, rough)

    def tex(val, fill):
        im = np.empty((TX, TX, 3)); im[:] = fill
        im[ys, xs] = val
        return dilate(im, tri >= 0)
    R = {}
    ci = tex(np.clip(col, 0, 1), col.mean(0))
    y0, y1 = int(TX * .957), TX
    u = np.linspace(0, 1, TX)
    tooth = mix(np.repeat(hexc('#5f4a30')[None], TX, 0), hexc('#cfc09c'), sm(.0, .70, u)) * (1 - .10 * sm(.9, 1, u))[:, None]
    claw = mix(np.repeat(hexc('#3a332b')[None], TX, 0), hexc('#1b1815'), sm(.2, .9, u)) if name != 'trike' else mix(np.repeat(hexc('#6e6250')[None], TX, 0), hexc('#574c3e'), u)
    ci[y0:int(TX * .982)] = tooth[None]; ci[int(TX * .982):] = claw[None]
    R['col'] = ((ci * 255 + .5).astype('uint8'), 84)
    ni = tex(nn * .5 + .5, .5); ni[y0:] = .5
    R['nrm'] = ((np.clip(ni, 0, 1) * 255 + .5).astype('uint8'), 86)
    oi = tex(np.stack([ao, np.clip(rough, 0, 1), np.clip(amp * (1 - plume), 0, 1)], 1), .7)
    oi[y0:int(TX * .982)] = [1, .28, 0]; oi[int(TX * .982):] = [1, .40, 0]
    R['orm'] = (np.asarray(Image.fromarray((oi * 255 + .5).astype('uint8')).resize((512, 512), Image.LANCZOS)), 82)
    return R


def dilate(im, ok, it=6):
    im, ok = im.copy(), ok.copy()
    for _ in range(it):
        acc, cnt = np.zeros_like(im), np.zeros(ok.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            o2 = np.roll(ok, (dy, dx), (0, 1)); acc += np.roll(im, (dy, dx), (0, 1)) * o2[..., None]; cnt += o2
        new = ~ok & (cnt > 0)
        im[new] = acc[new] / cnt[new][:, None]; ok |= new
    return im


def plumage(b, v, f, n, A, arc, st, H, L, s, names, pk):
    """Feather cards lying along the body. Each: root, direction, normal, length, width, kind, tint, 4 bone weights."""
    rng = np.random.RandomState(11)
    ix = s.bone_ix
    tris = v[f]; ar = np.linalg.norm(np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0]), axis=1) / 2
    J = b['J']; arcJ = arc_at(st, J); arc0 = arc_at(st, (0, .95 * H, 0))
    cards = []
    def bezw(wt):
        o = np.argsort(-wt)[:4]; q = wt[o] / wt[o].sum(); return [int(i) for i in o], [float(i) for i in q]
    N = 5200
    pick = rng.choice(len(f), N, p=ar / ar.sum())
    w = rng.dirichlet((1, 1, 1), N)
    P_ = (tris[pick] * w[:, :, None]).sum(1); Nn = grad(pk, P_, H * .004); Aw = (A[f[pick]] * w[:, :, None]).sum(1); ac = (arc[f[pick]] * w).sum(1)
    d, mat, _, vv = F(pk, P_)
    taken = []
    for i in range(N):
        p, nn, wt, a = P_[i], Nn[i], Aw[i], (ac[i] - arc0) / H
        if mat[i] != 0: continue
        lo = wt[[ix[k] for k in ('metaL', 'toesL', 'handL', 'tibiaL', 'jaw')]].sum()
        hz = (p[2] - J[2]) / L
        hd = wt[ix['head']]
        if lo > .35 or (hd > .5 and (hz > .10)): continue
        k = int(np.argmin(np.abs(st[:, 6] - ac[i]))); k = min(max(k, 1), len(st) - 2)
        tdir = np.array([0, st[k - 1, 0] - st[k + 1, 0], st[k - 1, 1] - st[k + 1, 1]]); tdir /= np.linalg.norm(tdir)
        fem = wt[ix['femurL']]
        if fem > .4: tdir = tdir * .5 + np.array([0, -.9, -.35])
        arm = wt[ix['humL']] + wt[ix['foreL']]
        if arm > .4: tdir = np.array([.15, -.35, -1.0])
        t = tdir - nn * (tdir @ nn)
        if np.linalg.norm(t) < .2: continue
        t /= np.linalg.norm(t)
        neck = max(0, min(1, (ac[i] - (arcJ - .62 * H)) / (.3 * H)))
        tail = max(0, min(1, (-.25 - a) / .6))
        top = max(0, vv[i])
        ln = H * (.075 + .055 * neck + .050 * top * (1 - tail) + .02 * tail) * rng.uniform(.8, 1.2)
        if hd > .4: ln = H * (.055 + .06 * top) * rng.uniform(.85, 1.2)
        if fem > .4: ln *= 1.05
        if vv[i] < -.4: ln *= .8
        sp = ln * .27
        if any(np.dot(p - q, p - q) < sp * sp for q in taken): continue
        taken.append(p)
        lift = .16 + .20 * neck * top + .10 * rng.rand()
        dr = t + nn * lift; dr /= np.linalg.norm(dr)
        big = fbm(p[0] * 2.6 / H, p[1] * 2.6 / H, p[2] * 2.6 / H, 201, 3); med = fbm(p[0] * 9 / H, p[1] * 9 / H, p[2] * 9 / H, 211, 3)
        vb = vv[i] + big * .34 + med * .12
        C = {k: hexc(c) for k, c in PAL['raptor'].items()}
        s1 = lambda a, b, x: float(sm(a, b, np.array(x)))
        c = C['belly'] + (C['side'] - C['belly']) * s1(-.72, -.12, vb); c = c + (C['back'] - c) * s1(.1, .82, vb)
        bar = s1(.10, .55, math.sin(ac[i] / H * 21 + big * 2.6 + vb * .8) + med * .7) * s1(-.35, .35, vb)
        c = c + (C['bar'] - c) * bar * .72; c = c + (C['accent'] - c) * neck * s1(-.3, .5, vb) * .6
        c = c * rng.uniform(.82, 1.18)
        cards.append((p, dr, nn, ln, ln * rng.uniform(.30, .40), 0, c, *bezw(wt)))
    # long vanes: arms, crest, tail fan
    arm = [(ix['humL'], ix['foreL'], 7), (ix['foreL'], ix['handL'], 9)]
    for a, c, m in arm:
        p0, p1 = np.array(s.bones[a][2]), np.array(s.bones[c][2])
        for i in range(m):
            t = (i + .5) / m; p = p0 + (p1 - p0) * t
            fr = (i + (0 if a == arm[0][0] else 7)) / 16
            ln = H * (.17 + .15 * math.sin(math.pi * (.25 + .6 * fr)))
            dr = np.array([.35 + .25 * fr, -.42 + .1 * fr, -1.0]); dr /= np.linalg.norm(dr)
            nn = np.array([.80, .55, .15]); nn -= dr * (nn @ dr); nn /= np.linalg.norm(nn)
            wt = np.zeros(len(names)); wt[a] = 1
            cards.append((p, dr, nn, ln, H * .046, 1, hexc('#54402c') * rng.uniform(.85, 1.1), *bezw(wt)))
            cards.append((p + nn * .008 * H, dr + np.array([.06, .05, 0]), nn, ln * .58, H * .040, 1, hexc('#8a6b48') * rng.uniform(.85, 1.1), *bezw(wt)))
    for i in range(7):  # crest
        t = i / 6; p = b['HL']((.030 + .02 * (i % 2), .205 - .05 * t, .16 - .20 * t)); dr = np.array([.10 + .06 * (i % 3), .42 - .25 * t, -1.0]); dr /= np.linalg.norm(dr)
        nn = np.array([.35, .9, .35]); nn -= dr * (nn @ dr); nn /= np.linalg.norm(nn)
        wt = np.zeros(len(names)); wt[ix['head']] = 1
        cards.append((p, dr, nn, H * (.10 + .03 * (i % 3)), H * .026, 1, hexc('#4f3425') * rng.uniform(.8, 1.15), *bezw(wt)))
    for i in range(16):  # tail fan
        t = i / 15; z = (-1.50 - .52 * t) * H; y = float(np.interp(z, st[:, 1], st[:, 0])) if st[0, 1] < st[-1, 1] else float(np.interp(z, st[::-1, 1], st[::-1, 0]))
        dr = np.array([.62 - .50 * t, .04, -1.0]); dr /= np.linalg.norm(dr); nn = np.array([-.1, 1, 0]); nn -= dr * (nn @ dr); nn /= np.linalg.norm(nn)
        wt = np.zeros(len(names)); wt[ix['tail5'] if z < -1.72 * H else ix['tail4']] = 1
        cards.append((np.array([.006, y, z]), dr, nn, H * (.20 + .10 * t), H * .052, 1, hexc('#5b452f') * rng.uniform(.8, 1.15), *bezw(wt)))
    log('feathers', len(cards), '(one side)')
    return cards


def write(name, b, out, V_, N_, U_, F_, A_, nbody, ex):
    # the open edge down the middle must sit exactly on x = 0 or a slit shows once mirrored
    V_ = np.array(V_, float); F2 = np.asarray(F_); u, inv = np.unique(np.round(V_ / b['H'], 5), axis=0, return_inverse=True); W = inv.ravel()[F2]
    e, c = np.unique(np.sort(np.concatenate([W[:, [0, 1]], W[:, [1, 2]], W[:, [2, 0]]]), 1), axis=0, return_counts=True)
    rim = np.isin(inv.ravel(), np.unique(e[c == 1])) & (V_[:, 0] < .022 * b['H']) & (np.arange(len(V_)) < nbody); V_[rim, 0] = 0  # skin only: teeth have open roots
    s = b['s']
    lo, hi = V_.min(0), V_.max(0); ext = float((hi - lo).max())
    q = np.clip(np.round((V_ - lo) / ext * 65535), 0, 65535).astype('<u2')
    z = V_[:, 0] < 1e-9; q[z, 0] = int(round(-lo[0] / ext * 65535)) if lo[0] < 0 else 0
    o = np.argsort(-A_, 1)[:, :4]; w = np.take_along_axis(A_, o, 1); w /= w.sum(1, keepdims=True)
    wi = np.floor(w * 255 + .5).astype(int); wi[:, 0] += 255 - wi.sum(1)
    hdr = dict(name=name, nv=len(V_), nf=len(F_), lo=lo.tolist(), ext=ext, eye=b['eye'][0].tolist(), eyeR=float(b['eye'][1]), H=b['H'], L=b['L'], open=b['open'], pitch=b['pitch'],
               bones=[[n, p, [round(float(c), 5) for c in h]] for n, p, h in s.bones])
    buf = [q.tobytes(), (np.clip(U_, 0, 1) * 65535 + .5).astype('<u2').tobytes(), np.pad(np.round(N_ * 127).astype('i1'), ((0, 0), (0, 1))).tobytes(), o.astype('u1').tobytes(), wi.astype('u1').tobytes(), F_.astype('<u2').tobytes()]
    if 'feathers' in ex:
        c = ex['feathers']; hdr['nc'] = len(c)
        buf.append(np.array([[*p, *d, *n, l, w_, k, *np.clip(col, 0, 1), *wt] for p, d, n, l, w_, k, col, bi, wt in c], '<f4').tobytes())
        buf.append(np.array([bi for *_, bi, wt in c], 'u1').tobytes())
    j = json.dumps(hdr, separators=(',', ':')).encode(); j += b' ' * (-(len(j) + 4) % 4)
    raw = b''.join(x + b'\0' * (-len(x) % 4) for x in buf)
    open('%s/%s.bin' % (out, name), 'wb').write(struct.pack('<I', len(j)) + j + raw)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/dino-convoy/assets'))
