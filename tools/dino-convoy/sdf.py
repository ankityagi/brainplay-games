"""Tiny signed-distance sculpting kernel used to build the Dino Convoy animals.

Shapes are smooth-blended primitives; everything here is evaluated with numba.
Coordinates: x = left/right, y = up, z = forward, metres.
"""
import math
import numpy as np
from numba import njit, prange

CONE, ELL, TUBE = 0, 1, 2
UNION, CUT = 0, 1
SKIN, MOUTH, TOOTH, CLAW, TONGUE, HORN, BEAK, LID, PAD = range(9)
NP = 32  # floats per primitive


class Sculpt:
    def __init__(self):
        self.prims = []
        self.stations = []  # y, z, ry, rx, egg, power, arc
        self.groups = {}
        self.group_k = []
        self.bones = []  # name, parent, head(xyz)
        self.bone_ix = {}

    def group(self, name, k=0.0):
        self.groups[name] = len(self.group_k)
        self.group_k.append(k)
        return name

    def bone(self, name, parent, head):
        self.bone_ix[name] = len(self.bones)
        self.bones.append((name, self.bone_ix[parent] if parent else -1, tuple(map(float, head))))

    def _row(self, typ, grp, op, k, mat, bone):
        r = np.zeros(NP)
        r[0], r[1], r[2], r[3], r[4] = typ, self.groups[grp], op, max(k, 1e-5), mat
        r[5] = self.bone_ix[bone] if bone else -1
        return r

    def cone(self, grp, bone, a, b, ra, rb, k=0.02, mat=SKIN, op=UNION, flat=None, s=1.0):
        """Rounded cone a->b. flat = direction to squash, s = thickness ratio along it."""
        r = self._row(CONE, grp, op, k, mat, bone)
        r[6:9], r[9:12], r[12], r[13] = a, b, ra, rb
        r[14:17] = (flat / np.linalg.norm(flat)) if flat is not None else (0, 0, 0)
        r[17] = s if flat is not None else 1.0
        self.prims.append(r)

    def ell(self, grp, bone, c, rad, k=0.02, mat=SKIN, op=UNION, rx=0.0, ry=0.0, rz=0.0):
        r = self._row(ELL, grp, op, k, mat, bone)
        r[6:9], r[9:12] = c, rad
        cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
        Rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
        Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
        Rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
        r[18:27] = (Ry @ Rx @ Rz).T.reshape(-1)  # world -> local
        self.prims.append(r)

    def tube(self, grp, bone, st, k=0.02, mat=SKIN, op=UNION, sub=14):
        """Lofted body along the mid-plane. st rows: z, y, ry, rx, [egg], [power]."""
        st = np.array([list(s) + [0.0, 2.0][len(s) - 4:] if len(s) < 6 else list(s) for s in st], float)
        out = []
        n = len(st)
        for i in range(n - 1):
            p0, p1, p2, p3 = st[max(i - 1, 0)], st[i], st[i + 1], st[min(i + 2, n - 1)]
            for j in range(sub):
                t = j / sub
                out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
        out.append(st[-1])
        out = np.array(out)
        out[:, 2:4] = np.maximum(out[:, 2:4], 0.002)
        arc = np.concatenate([[0], np.cumsum(np.hypot(np.diff(out[:, 0]), np.diff(out[:, 1])))])
        r = self._row(TUBE, grp, op, k, mat, bone)
        r[6] = len(self.stations)
        for q, a in zip(out, arc):
            self.stations.append([q[1], q[0], q[2], q[3], q[4], q[5], a])
        r[7] = len(self.stations)
        self.prims.append(r)
        return out, arc

    def pack(self):
        return (np.array(self.prims), np.array(self.stations) if self.stations else np.zeros((1, 7)), np.array(self.group_k))


@njit(fastmath=True, cache=True)
def _cone(r, x, y, z):
    s = r[17]
    ax, ay, az = r[6], r[7], r[8]
    px, py, pz = x - ax, y - ay, z - az
    bx, by, bz = r[9] - ax, r[10] - ay, r[11] - az
    m = 1.0
    if s != 1.0:
        l2 = bx * bx + by * by + bz * bz + 1e-12
        h = min(max((px * bx + py * by + pz * bz) / l2, 0.0), 1.0)
        qx, qy, qz = px - h * bx, py - h * by, pz - h * bz
        dn = qx * r[14] + qy * r[15] + qz * r[16]
        g = dn * (1.0 / s - 1.0)
        px, py, pz = px + r[14] * g, py + r[15] * g, pz + r[16] * g
        m = min(s, 1.0)
    l2 = bx * bx + by * by + bz * bz + 1e-12
    rr = r[12] - r[13]
    a2 = l2 - rr * rr
    if a2 <= 1e-10:
        return (math.sqrt(px * px + py * py + pz * pz) - max(r[12], r[13])) * m
    il2 = 1.0 / l2
    yy = px * bx + py * by + pz * bz
    zz = yy - l2
    cx, cy, cz = px * l2 - bx * yy, py * l2 - by * yy, pz * l2 - bz * yy
    x2 = cx * cx + cy * cy + cz * cz
    y2 = yy * yy * l2
    z2 = zz * zz * l2
    kk = (1.0 if rr > 0 else (-1.0 if rr < 0 else 0.0)) * rr * rr * x2
    if (1.0 if zz > 0 else -1.0) * a2 * z2 > kk:
        return (math.sqrt(x2 + z2) * il2 - r[13]) * m
    if (1.0 if yy > 0 else -1.0) * a2 * y2 < kk:
        return (math.sqrt(x2 + y2) * il2 - r[12]) * m
    return ((math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - r[12]) * m


@njit(fastmath=True, cache=True)
def _ell(r, x, y, z):
    px, py, pz = x - r[6], y - r[7], z - r[8]
    lx = r[18] * px + r[19] * py + r[20] * pz
    ly = r[21] * px + r[22] * py + r[23] * pz
    lz = r[24] * px + r[25] * py + r[26] * pz
    a, b, c = r[9], r[10], r[11]
    k0 = math.sqrt((lx / a) ** 2 + (ly / b) ** 2 + (lz / c) ** 2)
    k1 = math.sqrt((lx / (a * a)) ** 2 + (ly / (b * b)) ** 2 + (lz / (c * c)) ** 2)
    if k1 < 1e-9:
        return -min(a, b, c)
    return k0 * (k0 - 1.0) / k1


@njit(fastmath=True, cache=True)
def _tube(st, i0, i1, x, y, z):
    bm, bi, btt = 1e18, i0, 0.0
    for i in range(i0, i1 - 1):
        ay, az = st[i, 0], st[i, 1]
        ty, tz = st[i + 1, 0] - ay, st[i + 1, 1] - az
        t = ((y - ay) * ty + (z - az) * tz) / (ty * ty + tz * tz + 1e-12)
        t = 0.0 if t < 0.0 else (1.0 if t > 1.0 else t)
        ry = st[i, 2] + (st[i + 1, 2] - st[i, 2]) * t
        dy, dz = y - (ay + ty * t), z - (az + tz * t)
        m = math.sqrt(dy * dy + dz * dz) - ry
        if m < bm:
            bm, bi, btt = m, i, t
    i, t = bi, btt
    ty, tz = st[i + 1, 0] - st[i, 0], st[i + 1, 1] - st[i, 1]
    ry = st[i, 2] + (st[i + 1, 2] - st[i, 2]) * t
    rx = st[i, 3] + (st[i + 1, 3] - st[i, 3]) * t
    egg = st[i, 4] + (st[i + 1, 4] - st[i, 4]) * t
    pw = st[i, 5] + (st[i + 1, 5] - st[i, 5]) * t
    dy, dz = y - (st[i, 0] + ty * t), z - (st[i, 1] + tz * t)
    L = math.sqrt(ty * ty + tz * tz) + 1e-9
    v = (dy * tz / L - dz * ty / L) / ry
    dn = math.sqrt(dy * dy + dz * dz)
    rxe = rx * max(0.25, 1.0 + egg * min(max(v, -1.0), 1.0))
    a, b = abs(x) / rxe, dn / ry
    if pw > 2.01:
        k0 = (a ** pw + b ** pw) ** (1.0 / pw)
        best = (k0 - 1.0) * min(rxe, ry)
    else:
        k0 = math.sqrt(a * a + b * b)
        k1 = math.sqrt((a / rxe) ** 2 + (b / ry) ** 2) + 1e-9
        best = k0 * (k0 - 1.0) / k1
    bt, bv = st[i, 6] + (st[i + 1, 6] - st[i, 6]) * t, v
    return best, bt, bv


@njit(fastmath=True, cache=True)
def _smin(a, b, k):
    h = max(k - abs(a - b), 0.0) / k
    return min(a, b) - h * h * k * 0.25


@njit(fastmath=True, cache=True)
def _point(P, S, G, x, y, z, gd):
    ng = G.shape[0]
    for g in range(ng):
        gd[g] = 1e6
    bestd, mat = 1e9, 0
    arc, v = 0.0, 0.0
    first = True
    cutm, cutd = -1, -1e9
    for i in range(P.shape[0]):
        r = P[i]
        t = r[0]
        if t == 0:
            d = _cone(r, x, y, z)
        elif t == 1:
            d = _ell(r, x, y, z)
        else:
            d, a, vv = _tube(S, int(r[6]), int(r[7]), x, y, z)
            if first:
                arc, v, first = a, vv, False
        g = int(r[1])
        if r[2] == 0:
            gd[g] = _smin(gd[g], d, r[3])
            if d < bestd:
                bestd, mat = d, int(r[4])
        else:
            nd = -_smin(-gd[g], d, r[3])
            if d < 0.35 * r[3] and nd > gd[g] and r[4] > 0 and -d > cutd - 1e8 and nd < 0.02 + r[3]:
                cutm = int(r[4])
            gd[g] = nd
    d = gd[0]
    for g in range(1, ng):
        d = _smin(d, gd[g], max(G[g], 1e-5))
    if cutm >= 0 and mat == 0:
        mat = cutm
    return d, mat, arc, v


@njit(parallel=True, fastmath=True, cache=True)
def field(P, S, G, pts):
    n = pts.shape[0]
    D = np.empty(n, np.float32)
    M = np.empty(n, np.int8)
    A = np.empty(n, np.float32)
    V = np.empty(n, np.float32)
    ng = G.shape[0]
    for c in prange(64):
        gd = np.empty(ng)
        for i in range(c * n // 64, (c + 1) * n // 64):
            D[i], M[i], A[i], V[i] = _point(P, S, G, pts[i, 0], pts[i, 1], pts[i, 2], gd)
    return D, M, A, V


@njit(parallel=True, fastmath=True, cache=True)
def grid(P, S, G, xs, ys, zs):
    out = np.empty((xs.shape[0], ys.shape[0], zs.shape[0]), np.float32)
    ng = G.shape[0]
    for i in prange(xs.shape[0]):
        gd = np.empty(ng)
        for j in range(ys.shape[0]):
            for k in range(zs.shape[0]):
                out[i, j, k] = _point(P, S, G, xs[i], ys[j], zs[k], gd)[0]
    return out


@njit(parallel=True, fastmath=True, cache=True)
def bone_dist(P, S, pts, nb):
    """Nearest primitive distance per bone (tubes excluded unless bone set)."""
    n = pts.shape[0]
    D = np.full((n, nb), 1e3, np.float32)
    for i in prange(n):
        for p in range(P.shape[0]):
            r = P[p]
            b = int(r[5])
            if b < 0 or r[2] != 0:
                continue
            x, y, z = pts[i, 0], pts[i, 1], pts[i, 2]
            if r[0] == 0:
                d = _cone(r, x, y, z)
            elif r[0] == 1:
                d = _ell(r, x, y, z)
            else:
                d = _tube(S, int(r[6]), int(r[7]), x, y, z)[0]
            if d < D[i, b]:
                D[i, b] = d
    return D


# ---------------------------------------------------------------- noise
@njit(fastmath=True, cache=True)
def _h(ix, iy, iz, s):
    n = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + s * 1274126177) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    n = (n ^ (n >> 16)) & 0xFFFFFFFF
    n = (n * 2654435761) & 0xFFFFFFFF
    return ((n >> 8) & 0xFFFFFF) / 16777215.0


@njit(fastmath=True, cache=True)
def vnoise(x, y, z, s):
    ix, iy, iz = math.floor(x), math.floor(y), math.floor(z)
    fx, fy, fz = x - ix, y - iy, z - iz
    ux, uy, uz = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy), fz * fz * (3 - 2 * fz)
    ix, iy, iz = int(ix), int(iy), int(iz)
    r = 0.0
    for a in range(2):
        wa = ux if a else 1 - ux
        for b in range(2):
            wb = uy if b else 1 - uy
            for c in range(2):
                wc = uz if c else 1 - uz
                r += wa * wb * wc * _h(ix + a, iy + b, iz + c, s)
    return r * 2 - 1


@njit(fastmath=True, cache=True)
def fbm(x, y, z, s, oct):
    a, f, r, n = 0.5, 1.0, 0.0, 0.0
    for o in range(oct):
        r += a * vnoise(x * f, y * f, z * f, s + o)
        n += a
        a *= 0.5
        f *= 2.03
    return r / n


@njit(fastmath=True, cache=True)
def voro(x, y, z, s):
    """F1, F2, cell id for a jittered 3D cell pattern (reptile scales)."""
    ix, iy, iz = math.floor(x), math.floor(y), math.floor(z)
    f1, f2, cid = 9.0, 9.0, 0.0
    for a in range(-1, 2):
        for b in range(-1, 2):
            for c in range(-1, 2):
                jx, jy, jz = int(ix) + a, int(iy) + b, int(iz) + c
                px = jx + 0.5 + 0.42 * (_h(jx, jy, jz, s) * 2 - 1) - x
                py = jy + 0.5 + 0.42 * (_h(jx, jy, jz, s + 1) * 2 - 1) - y
                pz = jz + 0.5 + 0.42 * (_h(jx, jy, jz, s + 2) * 2 - 1) - z
                d = px * px + py * py + pz * pz
                if d < f1:
                    f2, f1, cid = f1, d, _h(jx, jy, jz, s + 3)
                elif d < f2:
                    f2 = d
    return math.sqrt(f1), math.sqrt(f2), cid
