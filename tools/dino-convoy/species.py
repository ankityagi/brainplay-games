"""Anatomy of the five animals. Original designs based on general palaeontology, not on any film or game."""
import math
import numpy as np
from sdf import field, Sculpt, SKIN, MOUTH, TOOTH, CLAW, TONGUE, HORN, BEAK, LID, PAD, CUT, UNION

V = lambda *a: np.array(a, float)


def surface_x(s, y, z):
    """Outermost skin point at this height/depth, so eyes sit on the face and not inside it."""
    x = np.linspace(0.0, 0.8, 1600)
    d = field(*s.pack(), np.stack([x, np.full_like(x, y), np.full_like(x, z)], 1))[0]
    i = np.nonzero(d < 0)[0]
    return float(x[i[-1]]) if len(i) else 0.1


def rot_x(p, a):
    c, s = math.cos(a), math.sin(a)
    return V(p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c)


def sp_at(sp, u):
    n = len(sp); u = max(0, min(n - 1.001, u + n - 1 if u < 0 else u)); i = int(u); t = u - i
    a = sp[i] * (1 - t) + sp[i + 1] * t; d = sp[i + 1][:2] - sp[i][:2]; return a, d / np.linalg.norm(d)


def sp_y(sp, u, v):
    """Height of a point v of the way from the neck's middle (-1 throat, 1 nape) at station u counted back from the skull."""
    a, d = sp_at(sp, u); return a[1] + d[0] * a[2] * v


def sp_z(sp, u, v):
    a, d = sp_at(sp, u); return a[0] - d[1] * a[2] * v


def outline(rows):
    """(z, top, bottom, halfwidth[, egg, power]) -> tube stations (z, yc, ry, rx, egg, power)."""
    out = []
    for r in rows:
        z, t, b, w = r[:4]
        out.append([z, (t + b) / 2, (t - b) / 2, w, r[4] if len(r) > 4 else 0.0, r[5] if len(r) > 5 else 2.4])
    return out


def curved_claw(s, grp, bone, base, d, down, length, r, mat=CLAW, k=0.004, seg=3, curl=0.55):
    d, down = d / np.linalg.norm(d), down / np.linalg.norm(down)
    p = np.array(base, float)
    for i in range(seg):
        a = curl * (i + 0.4)
        dd = d * math.cos(a) + down * math.sin(a)
        q = p + dd * length / seg
        r0, r1 = r * (1 - i / seg) ** 0.8, r * max(0.06, (1 - (i + 1) / seg)) ** 0.8
        s.cone(grp, bone, p, q, r0, r1, k=k if i == 0 else 0.6 * r1 + 1e-4, mat=mat)
        p = q


def snout(rows, egg, power=2.05):
    """Skull rows whose muzzle is narrower along the top than at the lips, as in real skulls."""
    return [tuple(r) + (egg * min(1, max(0, (r[0] - .22) / .22)), 2.3 + (power - 2.3) * min(1, max(0, (r[0] - .15) / .25))) for r in rows]


def theropod(p):
    H = p['H']
    s = Sculpt()
    s.group('body')
    s.group('head', 0.05 * H * p.get('neckk', 1))
    s.group('jaw', 0.004 * H)
    s.group('leg', 0.055 * H)
    s.group('arm', 0.03 * H)
    s.group('hard', 0.003 * H)
    sp = np.array([list(r) + [0.0, 2.0][len(r) - 4:] for r in p['spine']], float)
    sp[:, 0:4] *= H
    lt, L = p['lt'], p['L'] * H
    zs, ys = sp[:, 0], sp[:, 1]
    yat = lambda z: float(np.interp(z, zs[: p['nneck'] + 1], ys[: p['nneck'] + 1]))
    rat = lambda z, c: float(np.interp(z, zs[: p['nneck'] + 1], sp[: p['nneck'] + 1, c]))

    # ---- bones
    hip, knee, ank, mtp = [V(*q) * H for q in p['leg']]
    s.bone('pelvis', None, (0, yat(0), 0))
    cz = p['chestz'] * H
    s.bone('chest', 'pelvis', (0, yat(cz) + 0.02 * H, cz))
    nk = sp[p['nneck']:]
    nb = [sp[p['nneck']], sp[p['nneck'] + 2], sp[-2]]
    s.bone('neck1', 'chest', (0, nb[0][1], nb[0][0]))
    s.bone('neck2', 'neck1', (0, nb[1][1], nb[1][0]))
    J = V(0, sp[-1][1], sp[-1][0])
    s.bone('head', 'neck2', J)
    pitch = p['pitch']
    HL = lambda q: J + rot_x(V(q[0], q[1], q[2]) * L, pitch)  # head-local -> world
    hinge = V(0, -0.05, 0.10)
    op = p['open']
    JL = lambda q: HL(hinge + rot_x(V(*q) - hinge, op))
    s.bone('jaw', 'head', HL(hinge))
    tz = [z * H for z in p['tail']]
    prev = 'pelvis'
    for i, z in enumerate(tz):
        s.bone('tail%d' % (i + 1), prev, (0, yat(z), z))
        prev = 'tail%d' % (i + 1)
    for sd, nm in ((1, 'L'), (-1, 'R')):
        m = V(sd, 1, 1)
        s.bone('femur' + nm, 'pelvis', hip * m)
        s.bone('tibia' + nm, 'femur' + nm, knee * m)
        s.bone('meta' + nm, 'tibia' + nm, ank * m)
        s.bone('toes' + nm, 'meta' + nm, mtp * m)
    a = p['arm']
    sho = V(a['x'], a['y'], a['z']) * H
    elb = sho + V(0.045, -0.75, -0.62) / 0.975 * a['hum'] * H
    wri = elb + V(0.02, -0.30, 0.95) * a['fore'] * H
    for sd, nm in ((1, 'L'), (-1, 'R')):
        m = V(sd, 1, 1)
        s.bone('hum' + nm, 'chest', sho * m)
        s.bone('fore' + nm, 'hum' + nm, elb * m)
        s.bone('hand' + nm, 'fore' + nm, wri * m)

    # ---- trunk, neck, tail (must be first primitive)
    s.tube('body', None, sp, k=0.03 * H)

    # ---- skull
    s.tube('head', 'head', [[q[2], q[1], r[2] * L, r[3] * L, r[4], r[5]] for r in outline(p['skull']) for q in [HL((0, r[1], r[0]))]], k=0.02 * L)
    bz, by, bx, br = p['brow']
    for sd in (1,):
        s.cone('head', 'head', HL((bx * 0.92, by, bz - 0.08)), HL((bx * 0.78, by * 0.96, bz + 0.16)), br * L, br * 0.6 * L, k=0.05 * L)
        s.ell('head', 'head', HL((bx * 0.86, -0.02, bz - 0.16)), V(0.05, 0.075, 0.11) * L * p.get('jowl', 1), k=0.07 * L, rx=pitch)  # jaw muscle
        s.cone('head', 'head', HL((bx * 0.92, 0.0, bz - 0.05)), HL((bx * 0.62, -0.005, bz + 0.22)), 0.028 * L, 0.02 * L, k=0.05 * L)  # cheek bone
    for q, r, rr in p.get('bumps', []):
        s.ell('head', 'head', HL(q), V(*r) * L, k=rr * L, rx=pitch)
    if 'extra' in p:
        p['extra'](s, HL, JL, L, H)
    # ridge along the edge of the muzzle, from the brow to above the nostril, and a full upper lip over the tooth roots
    n = p['nostril']; rg = p.get('ridge', 1); nk = p.get('nosk', 1)
    s.cone('head', 'head', HL((bx * 0.72, by * .93, bz + .13)), HL((n[0] * .80, n[1] + .036, n[2] - .10)), .024 * rg * L, .017 * rg * L, k=.035 * L * (2 - rg))
    for q in p.get('muzzle', []):
        s.ell('head', 'head', HL(q[0]), V(*q[1]) * L, k=.06 * L, rx=pitch)
    # hollows in front of the eye, nostril, eye socket
    e = p['eye']
    ec, er = HL(e[:3]), e[3] * L
    ec[0] = surface_x(s, ec[1], ec[2]) - er * 0.62
    s.ell('head', None, HL(p['fossa'][0]), V(*p['fossa'][1]) * L, k=0.06 * L, op=CUT, rx=pitch)
    s.ell('head', None, ec + V(0.35 * er, 0, 0), V(1.02, 1.0, 1.05) * er, k=0.02 * L, op=CUT)
    s.ell('body', None, ec + V(0.35 * er, 0, 0), V(1.12, 1.1, 1.15) * er, k=0.02 * L, op=CUT)  # a thick neck must not cover the eye
    s.ell('head', 'head', HL((n[0] * .92, n[1] + .004, n[2] - .012)), V(.026, .026, .040) * L * nk, k=.030 * L * (2 - nk), rx=pitch - .4)  # fleshy rim
    s.ell('head', None, HL((n[0] * 1.32, n[1], n[2])), V(.022, .013, .024) * L * nk, k=.010 * L, op=CUT, rx=pitch - .5)
    # eyelids
    for i in range(6):
        for lo, th in ((1, 0.30), (-1, 0.22)):
            a0, a1 = -1.25 + i * 0.42, -1.25 + (i + 1) * 0.42
            f = lambda t: ec + rot_x(V(er * (0.42 - 0.38 * abs(math.sin(t))), lo * er * 0.86 * math.cos(t) * (0.80 if lo > 0 else 0.92), er * 1.12 * math.sin(t)), pitch)
            s.cone('head', 'head', f(a0), f(a1), th * er, th * er, k=0.35 * er, mat=LID)
    # mouth roof
    mw = p['mouthw']
    s.cone('head', None, HL((0, -0.075, 0.24)), HL((0, -0.065, 0.90)), mw * 0.86 * L, mw * 0.42 * L, k=0.012 * L, mat=MOUTH, op=CUT, flat=rot_x(V(0, 1, 0), pitch), s=0.62)
    # lower jaw
    s.tube('jaw', 'jaw', [[q[2], q[1], r[2] * L, r[3] * L, r[4], r[5]] for r in outline(p['jaw']) for q in [JL((0, r[1], r[0]))]], k=0.01 * L)
    s.cone('jaw', None, JL((0, 0.0, 0.26)), JL((0, -0.012, 0.93)), mw * 0.82 * L, mw * 0.40 * L, k=0.012 * L, mat=MOUTH, op=CUT, flat=rot_x(V(0, 1, 0), pitch + op), s=0.62)
    for i, (z, y, r) in enumerate(((0.26, -0.055, 0.050), (0.42, -0.05, 0.052), (0.60, -0.052, 0.044), (0.74, -0.050, 0.028))):
        if i:
            s.cone('jaw', 'jaw', JL((0, py, pz)), JL((0, y, z)), pr * L, r * L, k=0.012 * L, mat=TONGUE, flat=rot_x(V(0, 1, 0), pitch + op), s=0.45)
        py, pz, pr = y, z, r
    # cheek skin stretched across the corner of the mouth
    s.cone('head', 'jaw', HL((bx * 0.72, -0.055, 0.20)), JL((bx * 0.70, -0.085, 0.24)), 0.026 * L, 0.026 * L, k=0.05 * L)
    for t in (.25, .6):
        s.cone('head', 'jaw' if t > .5 else 'head', HL((bx * .70, -.058, .20 + .05 * t)), JL((bx * .68, -.082, .25 + .05 * t)), .016 * L, .016 * L, k=.035 * L)
    sk = np.array([[r[0], r[2], r[3]] for r in p['skull']], float)
    jw = np.array([[r[0], r[1], r[3]] for r in p['jaw']], float)
    T = p['teeth']
    # lips, wavering a little; wet pink gums inside them, and a floor to the mouth
    lz = np.linspace(0.24, 0.965, 11)
    wob = lambda z: .0045 * math.sin(z * 31) + .003 * math.sin(z * 57 + 1)
    for z0, z1 in zip(lz, lz[1:]):
        q = [(float(np.interp(z, sk[:, 0], sk[:, 2])) * .95, float(np.interp(z, sk[:, 0], sk[:, 1])) + .008 + wob(z), z) for z in (z0, z1)]
        s.cone('head', 'head', HL(q[0]), HL(q[1]), .0165 * L, .0165 * L, k=.040 * L)
        q = [(float(np.interp(z, jw[:, 0], jw[:, 2])) * .93, float(np.interp(z, jw[:, 0], jw[:, 1])) - .004 - wob(z + .1), z) for z in (z0, min(z1, .95))]
        s.cone('jaw', 'jaw', JL(q[0]), JL(q[1]), .0165 * L, .0165 * L, k=.022 * L)
        if z0 < .37:
            continue
        q = [(float(np.interp(z, jw[:, 0], jw[:, 2])) * (T['in'] - .13), float(np.interp(z, jw[:, 0], jw[:, 1])) - .008, z) for z in (z0, min(z1, .93))]
        s.cone('jaw', 'jaw', JL(q[0]), JL(q[1]), .0135 * L, .0135 * L, k=.010 * L, mat=MOUTH)
        q = [(float(np.interp(z, sk[:, 0], sk[:, 2])) * (T['in'] - .10), float(np.interp(z, sk[:, 0], sk[:, 1])) + .016, z) for z in (z0, min(z1, .94))]
        s.cone('head', 'head', HL(q[0]), HL(q[1]), .0145 * L, .0145 * L, k=.010 * L, mat=MOUTH)
    fy = lambda z: float(np.interp(z, jw[:, 0], jw[:, 1])) - .038
    s.cone('jaw', 'jaw', JL((0, fy(.45), .45)), JL((0, fy(.88) + .010, .88)), mw * .62 * L, mw * .36 * L, k=.010 * L, mat=MOUTH, flat=rot_x(V(0, 1, 0), pitch + op), s=.30)
    # teeth: grown, half grown and missing ones side by side, as they were replaced through life
    zt = np.linspace(T['z0'], T['z1'], T['n'])
    rng = np.random.RandomState(T.get('seed', 5))
    age = [1.0, .62, .92, .40, 1.05, .78, .30, 1.0, .70, .95, .45, 1.0, .82, .58, .9, .5]
    for i, z in enumerate(zt):
        z = z + (rng.rand() - .5) * .35 * (zt[1] - zt[0])
        big = (.60 + .62 * math.exp(-((z - T['peak']) / .18) ** 2)) * age[i % len(age)] * (.92 + .16 * rng.rand())
        w = np.interp(z, sk[:, 0], sk[:, 2]) * T['in']
        yb = np.interp(z, sk[:, 0], sk[:, 1]) + .014
        ln, r = T['len'] * big, T['r'] * (.62 + .40 * big)
        lean, tw = (rng.rand() - .35) * .10, (rng.rand() - .5) * .30
        a0, a1 = HL((w * .93, yb + .022, z)), HL((w * .955 + lean * ln * .4, yb - ln * .52, z - ln * (.08 + tw * .3)))
        a2 = HL((w * .94 + lean * ln * .5, yb - ln, z - ln * (.34 + tw)))
        s.cone('hard', 'head', a0, a1, r * L, r * .74 * L, k=1e-4, mat=TOOTH)
        s.cone('hard', 'head', a1, a2, r * .74 * L, r * .10 * L, k=1e-4, mat=TOOTH)
        if i < T['n'] - 1:
            z2 = z + .5 * (zt[1] - zt[0]); g2 = age[(i * 5 + 3) % len(age)]
            w2 = np.interp(z2, jw[:, 0], jw[:, 2]) * (T['in'] - .06); y2 = np.interp(z2, jw[:, 0], jw[:, 1])
            ln2 = T['len'] * .66 * g2 * (.75 + .35 * math.exp(-((z2 - .72) / .25) ** 2)); r2 = T['r'] * .80 * (.65 + .35 * g2)
            b0, b1 = JL((w2, y2 - .03, z2)), JL((w2 * 1.0, y2 + ln2 * .5, z2 - ln2 * .05))
            b2 = JL((w2 * .99, y2 + ln2, z2 - ln2 * (.26 + tw * .6)))
            s.cone('hard', 'jaw', b0, b1, r2 * L, r2 * .72 * L, k=1e-4, mat=TOOTH)
            s.cone('hard', 'jaw', b1, b2, r2 * .72 * L, r2 * .10 * L, k=1e-4, mat=TOOTH)
    # throat: a loose pouch under the jaw with a few hanging folds running down the neck
    if 'pouch' in p:
        pw_, pd = p['pouch']
        s.ell('head', 'jaw', JL((0, -.13 * pd, .10)), V(.62 * bx * pw_, .085 * pd, .20) * L, k=.07 * L, rx=pitch + op)
        s.ell('body', 'neck2', V(0, sp_y(sp, -2, -.80), sp_z(sp, -2, -.80)), V(sp[-2][3] * .50, sp[-2][2] * .20, sp[-2][2] * .95), k=.08 * H, rx=.9)
        for i in range(5):
            u = -2 - i * .75; ww = 1 - .13 * i
            s.ell('body', None, V(0, sp_y(sp, u, -.98), sp_z(sp, u, -.98)), V(sp[-2][3] * .52 * ww * pw_, sp[-2][2] * .16 * pd, .016 * H), k=.022 * H, rx=.62)
        for sd in ((.62, -.35), (.50, .30)):  # long neck muscles show under the skin
            a_, b_ = -1.6, -5.2
            s.cone('body', None, V(sp[-2][3] * sd[0], sp_y(sp, a_, sd[1]), sp_z(sp, a_, sd[1])), V(sp[-5][3] * sd[0] * 1.1, sp_y(sp, b_, sd[1]), sp_z(sp, b_, sd[1])), sp[-2][2] * .36, sp[-5][2] * .36, k=.04 * H)

    # ---- hind leg
    fl = V(1, 0, 0)
    up = lambda A, B, t: A + (B - A) * t
    s.cone('body', 'femurL', hip + V(-0.01, 0.03, -0.02) * H, up(hip, knee, 0.55) + V(0.01, -0.02, -0.03) * H, 0.150 * lt * H, 0.098 * lt * H, k=0.10 * H, flat=fl, s=0.62)
    s.cone('leg', 'femurL', up(hip, knee, 0.15) + V(0.012, 0, 0.01) * H, knee + V(0, 0.0, -0.005) * H, 0.118 * lt * H, 0.062 * lt * H, k=0.05 * H, flat=fl, s=0.72)
    s.cone('leg', 'femurL', up(hip, knee, 0.25) + V(0.02, 0.0, 0.06) * H, knee + V(0.005, 0.015, 0.018) * H, 0.075 * lt * H, 0.045 * lt * H, k=0.05 * H, flat=fl, s=0.8)  # quad
    s.cone('leg', 'femurL', hip + V(0.0, 0.0, -0.13) * H, up(knee, ank, 0.22) + V(0, 0, -0.035) * H, 0.070 * lt * H, 0.036 * lt * H, k=0.07 * H, flat=fl, s=0.7)  # hamstring
    s.ell('leg', 'tibiaL', knee + V(0.0, -0.005, 0.012) * H, V(0.046, 0.05, 0.05) * lt * H, k=0.03 * H)
    s.cone('leg', 'tibiaL', up(knee, ank, 0.12) + V(0.004, 0, -0.022) * H, up(knee, ank, 0.62) + V(0, 0, -0.012) * H, 0.074 * lt * H, 0.032 * lt * H, k=0.04 * H, flat=fl, s=0.78)  # calf
    s.cone('leg', 'tibiaL', knee, ank, 0.048 * lt * H, 0.028 * lt * H, k=0.03 * H)
    s.cone('leg', 'tibiaL', up(knee, ank, 0.55) + V(0, 0, -0.03) * H, ank + V(0, 0.012, -0.030) * H, 0.018 * lt * H, 0.014 * lt * H, k=0.02 * H)  # tendon
    s.ell('leg', 'metaL', ank, V(0.030, 0.034, 0.036) * lt * H, k=0.025 * H)
    s.cone('leg', 'metaL', ank, mtp, 0.026 * lt * H, 0.034 * lt * H, k=0.02 * H, flat=V(0, 0, 1), s=0.85)
    s.cone('leg', 'metaL', ank + V(0, 0, -0.014) * H, mtp + V(0, 0.02, -0.022) * H, 0.018 * lt * H, 0.018 * lt * H, k=0.02 * H)
    s.ell('leg', 'toesL', mtp + V(0, -0.012, 0.0) * H, V(0.043, 0.036, 0.046) * lt * H, k=0.03 * H)
    tl, tr = p['toe'] * H, 0.0235 * lt * H
    for ang, ln, nm in ((0.02, 1.0, 'mid'), (0.42, 0.78, 'out'), (-0.36, 0.74, 'in')):
        d = V(math.sin(ang), 0, math.cos(ang))
        base = V(mtp[0], 0, mtp[2]) + d * 0.02 * H
        if nm == 'in' and p.get('sickle'):
            q0 = mtp + V(-0.02, 0.0, 0.02) * H
            q1 = q0 + V(-0.012, 0.028, 0.050) * H
            q2 = q1 + V(-0.004, 0.035, 0.022) * H
            s.cone('leg', 'toesL', q0, q1, tr * 0.95, tr * 0.8, k=0.012 * H)
            s.cone('leg', 'toesL', q1, q2, tr * 0.85, tr * 0.7, k=0.010 * H)
            curved_claw(s, 'hard', 'toesL', q2, V(0, 0.35, 1), V(0, -1, 0.05), 0.105 * H, tr * 0.66, curl=0.78, seg=4)
            continue
        for i in range(3):
            t0, t1 = i / 3, (i + 1) / 3
            r0, r1 = tr * (1.12 - 0.28 * t0), tr * (1.12 - 0.28 * t1)
            A, B = base + d * ln * tl * t0, base + d * ln * tl * t1
            A[1], B[1] = r0 * 0.95 + (0.012 * H if i == 0 else 0.0) + (0.006 * H if i == 1 else 0), r1 * 0.90
            s.cone('leg', 'toesL', A, B, r0, r1, k=0.012 * H)
            s.ell('leg', 'toesL', up(A, B, 0.6) + V(0, -r1 * 0.30, 0), V(r1 * 1.02, r1 * 0.66, r1 * 1.35), k=0.006 * H, ry=ang, mat=PAD)
        curved_claw(s, 'hard', 'toesL', B + d * r1 * 0.35 + V(0, r1 * 0.15, 0), d + V(0, 0.12, 0), V(0, -1, 0), p['claw'] * H * (1 if nm == 'mid' else 0.85), r1 * 0.72, curl=0.42)
    # dewclaw
    dq = up(ank, mtp, 0.72) + V(-0.03 * lt, 0, -0.012) * H
    s.cone('leg', 'metaL', dq, dq + V(-0.006, -0.03, 0.012) * H, tr * 0.5, tr * 0.42, k=0.012 * H)
    curved_claw(s, 'hard', 'metaL', dq + V(-0.006, -0.03, 0.012) * H, V(0, -0.6, 0.8), V(0, -1, 0), 0.028 * H, tr * 0.36)

    # hip crest, back muscles, shoulder and chest muscles
    s.ell('body', None, V(0.055 * lt, 1.015 + p.get('hipup', 0), -0.02) * H, V(0.05, 0.05, 0.20) * H, k=0.09 * H, rx=0.05)
    s.ell('body', None, V(a['x'] * 0.72, a['y'] + 0.055, a['z'] - 0.09) * H, V(0.045, 0.06, 0.17) * H * p.get('sh', 1), k=0.08 * H, rx=-0.35)  # shoulder blade
    s.ell('body', None, V(a['x'] * 0.55, a['y'] - 0.06, a['z'] + 0.02) * H, V(0.07, 0.07, 0.10) * H * p.get('sh', 1), k=0.09 * H)  # breast
    ar = a['r'] * H
    s.cone('body', 'humL', sho, up(sho, elb, 0.5), ar * 1.35, ar * 1.1, k=0.05 * H, flat=fl, s=0.8)
    s.cone('arm', 'humL', sho, elb, ar * 1.15, ar * 0.82, k=0.02 * H)
    s.cone('arm', 'foreL', elb + V(0, 0, -0.003) * H, up(elb, wri, 0.45), ar * 0.86, ar * 0.74, k=0.02 * H)
    s.cone('arm', 'foreL', up(elb, wri, 0.4), wri, ar * 0.74, ar * 0.50, k=0.02 * H)
    hd = a['hand'] * H
    s.ell('arm', 'handL', wri + V(0, -0.10, 0.22) * hd, V(0.12, 0.09, 0.20) * hd + ar * 0.14, k=0.015 * H, rx=0.4)
    for j, off in enumerate(np.linspace(-1, 1, a['fingers'])):
        d = V(off * 0.24 - 0.04, -0.42, 0.86)
        d = d / np.linalg.norm(d)
        f0 = wri + V(off * 0.10, -0.12, 0.30) * hd
        f1 = f0 + d * hd * 0.34
        d2 = V(off * 0.20 - 0.04, -0.78, 0.60)
        f2 = f1 + d2 / np.linalg.norm(d2) * hd * 0.28
        fr = ar * 0.40
        s.cone('arm', 'handL', f0, f1, fr, fr * 0.86, k=0.008 * H)
        s.cone('arm', 'handL', f1, f2, fr * 0.90, fr * 0.74, k=0.005 * H)
        curved_claw(s, 'hard', 'handL', f2, V(off * 0.1, -0.72, 0.62), V(0, -0.35, -1), hd * 0.36, fr * 0.66, curl=0.45)
    for q, r, k in p.get('body_bumps', []):
        s.ell('body', None, V(*q) * H, V(*r) * H, k=k * H)
    return dict(s=s, nost=(HL(n), V(.040, .026, .036) * nk ** 1.5), eye=(ec, er), H=H, L=L, J=J, HL=HL, pitch=pitch, hip=hip, open=op)


RAPTOR = dict(
    H=1.30, lt=0.98, L=0.385, pitch=0.12, open=0.34, neckk=0.9, sickle=True, toe=0.17, claw=0.045, nneck=9, chestz=0.40,
    spine=[(-2.05, 1.075, .010, .010), (-1.62, 1.05, .024, .023), (-1.15, 1.015, .043, .040), (-.75, .985, .072, .062), (-.40, .968, .112, .092),
           (-.12, .960, .158, .124), (.12, .945, .186, .146, -.05), (.36, .950, .186, .148, -.05), (.56, .990, .162, .132), (.71, 1.055, .124, .102),
           (.825, 1.150, .094, .076), (.905, 1.265, .078, .062), (.975, 1.365, .070, .058), (1.045, 1.425, .064, .056)],
    tail=[-.28, -.62, -1.0, -1.38, -1.72],
    leg=[(.085, .93, -.02), (.112, .655, .195), (.104, .335, -.075), (.104, .070, .025)],
    skull=snout([(-.03, .13, -.02, .085), (.07, .185, -.045, .135), (.20, .205, -.06, .155, -.05), (.34, .185, -.062, .130), (.48, .150, -.062, .098), (.64, .128, -.060, .080),
           (.80, .105, -.054, .066), (.93, .080, -.040, .048), (1.0, .035, -.012, .022)], -0.30),
    jaw=[(.02, -.050, -.15, .115), (.16, -.066, -.182, .125), (.34, -.068, -.165, .104), (.55, -.066, -.145, .082), (.76, -.062, -.134, .066), (.90, -.056, -.118, .048), (.965, -.060, -.100, .022)],
    brow=(.24, .150, .125, .028), eye=(.118, .092, .262, .046), fossa=((.115, .040, .46), (.028, .040, .10)), nostril=(.050, .060, .89), mouthw=.088,
    teeth=dict(n=15, z0=.30, z1=.95, len=.068, r=.0118, peak=.55, **{'in': .83}),
    arm=dict(x=.108, y=.925, z=.60, hum=.20, fore=.17, hand=.20, r=.037, fingers=3),
)

DILO = dict(
    H=1.55, lt=0.86, L=0.36, pitch=0.10, open=0.36, neckk=0.8, toe=0.165, claw=0.036, nneck=9, chestz=0.40,
    spine=[(-2.05, 1.05, .009, .009), (-1.62, 1.035, .024, .022), (-1.15, 1.010, .044, .040), (-.75, .985, .072, .060), (-.40, .968, .112, .088),
           (-.12, .960, .155, .116), (.12, .942, .184, .136, -.06), (.36, .945, .184, .138, -.06), (.56, .985, .158, .122), (.71, 1.050, .118, .094),
           (.835, 1.155, .088, .068), (.915, 1.290, .069, .053), (.985, 1.410, .061, .049), (1.055, 1.480, .056, .047)],
    tail=[-.28, -.62, -1.0, -1.38, -1.72],
    leg=[(.080, .93, -.02), (.105, .640, .190), (.098, .325, -.070), (.098, .066, .020)],
    skull=snout([(-.03, .12, -.02, .075), (.07, .170, -.040, .118), (.20, .185, -.055, .138), (.34, .170, -.058, .115), (.50, .140, -.058, .084), (.68, .118, -.056, .068),
           (.79, .102, -.036, .054), (.89, .096, -.052, .054), (.97, .060, -.034, .032), (1.0, .03, -.010, .016)], -0.25),
    jaw=[(.02, -.048, -.12, .100), (.16, -.062, -.140, .108), (.34, -.064, -.120, .088), (.55, -.062, -.104, .068), (.76, -.056, -.098, .054), (.90, -.054, -.094, .044), (.965, -.058, -.084, .020)],
    pouch=(.9, .8), brow=(.24, .134, .108, .022), eye=(.102, .080, .262, .042), fossa=((.098, .036, .47), (.024, .036, .11)), nostril=(.044, .056, .90), mouthw=.076,
    teeth=dict(n=15, z0=.30, z1=.95, len=.066, r=.0105, seed=8, peak=.62, **{'in': .83}),
    arm=dict(x=.098, y=.915, z=.60, hum=.15, fore=.13, hand=.17, r=.031, fingers=3),
)


def dilo_extra(s, HL, JL, L, H):
    # paired thin crests along the snout: two shallow plates leaning slightly outwards
    s.ell('head', 'head', HL((.062, .185, .52)), V(.014, .070, .22) * L, k=0.045 * L, mat=HORN, rx=.10 + .10, rz=-.16)
    s.ell('head', 'head', HL((.056, .165, .36)), V(.013, .056, .13) * L, k=0.045 * L, mat=HORN, rx=.10 - .35, rz=-.14)


DILO['extra'] = dilo_extra

CARNO = dict(
    H=2.05, nosk=.85, lt=1.22, L=0.33, pitch=0.16, open=0.34, neckk=1.2, toe=0.155, claw=0.036, nneck=9, chestz=0.40,
    spine=[(-2.0, 1.03, .012, .012), (-1.58, 1.02, .040, .038), (-1.12, 1.005, .078, .074), (-.74, .985, .118, .106), (-.40, .970, .156, .132),
           (-.12, .958, .194, .152), (.12, .938, .222, .170, -.04), (.36, .940, .226, .176, -.04), (.56, .985, .205, .162), (.71, 1.055, .172, .136),
           (.825, 1.145, .146, .112), (.905, 1.245, .128, .098), (.975, 1.325, .114, .088), (1.035, 1.365, .098, .072)],
    tail=[-.28, -.62, -1.0, -1.38, -1.72],
    leg=[(.105, .92, -.02), (.135, .645, .190), (.124, .325, -.065), (.124, .072, .022)],
    skull=snout([(-.03, .22, -.05, .13), (.07, .285, -.085, .185), (.20, .325, -.110, .205), (.34, .325, -.115, .175), (.50, .300, -.115, .135), (.66, .270, -.110, .118),
           (.82, .228, -.100, .104), (.94, .165, -.074, .078), (1.0, .080, -.020, .040)], -0.22),
    jaw=[(.02, -.090, -.20, .150), (.16, -.115, -.235, .160), (.34, -.120, -.215, .135), (.55, -.118, -.195, .108), (.76, -.112, -.182, .090), (.90, -.100, -.165, .068), (.965, -.10, -.145, .034)],
    pouch=(1.0, 1.0), brow=(.22, .255, .165, .038), eye=(.158, .175, .262, .036), fossa=((.150, .085, .46), (.035, .070, .10)), nostril=(.082, .150, .88), mouthw=.115, jowl=1.25,
    teeth=dict(n=14, z0=.30, z1=.95, len=.072, r=.0135, seed=11, peak=.55, **{'in': .84}),
    bumps=[((.0, .305, .50), (.030, .020, .05), .03), ((.0, .280, .62), (.030, .020, .05), .03), ((.0, .245, .75), (.028, .020, .05), .03)],
    muzzle=[((.080, .0, .62), (.040, .055, .18))],
    arm=dict(x=.128, y=.900, z=.60, hum=.105, fore=.045, hand=.075, r=.030, fingers=3), sh=1.15,
    body_bumps=[((0, 1.02, .82), (.07, .10, .16), .10)],
)


def carno_extra(s, HL, JL, L, H):
    # brow horns
    pts = [(.115, .285, .255, .062), (.175, .375, .235, .052), (.240, .440, .225, .036), (.300, .480, .225, .012)]
    for a, b in zip(pts, pts[1:]):
        s.cone('head', 'head', HL(a[:3]), HL(b[:3]), a[3] * L, b[3] * L, k=(0.05 if a is pts[0] else 0.01) * L, mat=HORN if a is not pts[0] else SKIN)


CARNO['extra'] = carno_extra

TREX = dict(
    H=2.75, ridge=.50, nosk=.66, lt=1.34, L=0.505, pitch=0.10, open=0.36, neckk=1.3, toe=0.165, claw=0.040, nneck=9, chestz=0.40,
    spine=[(-1.95, 1.04, .012, .012), (-1.55, 1.025, .038, .036), (-1.10, 1.005, .078, .074), (-.74, .985, .122, .110), (-.40, .970, .168, .142),
           (-.12, .955, .214, .168), (.12, .925, .252, .196, -.04), (.36, .925, .258, .206, -.04), (.56, .975, .232, .190), (.71, 1.055, .194, .162),
           (.810, 1.140, .168, .138), (.880, 1.230, .152, .124), (.945, 1.305, .140, .118), (1.005, 1.345, .130, .114)],
    tail=[-.28, -.62, -1.0, -1.38, -1.72],
    leg=[(.115, .92, -.02), (.148, .640, .185), (.136, .315, -.055), (.136, .076, .020)],
    skull=snout([(-.03, .19, -.05, .15), (.07, .250, -.080, .205), (.19, .285, -.100, .222, -.05), (.31, .280, -.105, .190, -.08), (.44, .250, -.100, .134), (.60, .228, -.098, .112),
           (.77, .198, -.094, .100), (.90, .158, -.080, .082), (.975, .092, -.046, .050), (1.0, .04, -.010, .022)], -0.30),
    jaw=[(.02, -.080, -.19, .165), (.16, -.102, -.245, .172), (.34, -.106, -.228, .140), (.55, -.102, -.200, .106), (.76, -.096, -.188, .092), (.90, -.086, -.152, .070), (.965, -.09, -.130, .034)],
    pouch=(1.0, 1.15), brow=(.25, .248, .165, .044), eye=(.152, .165, .292, .032), fossa=((.142, .080, .50), (.036, .062, .115)), nostril=(.074, .142, .89), mouthw=.112, jowl=1.25,
    teeth=dict(n=13, z0=.30, z1=.95, len=.088, r=.0150, seed=3, peak=.62, **{'in': .85}),
    arm=dict(x=.150, y=.885, z=.60, hum=.135, fore=.095, hand=.110, r=.031, fingers=2), sh=1.2,
    bumps=[((.105, .245, .36), (.030, .030, .055), .04), ((.0, .232, .54), (.024, .024, .05), .03), ((.0, .222, .64), (.024, .022, .045), .03), ((.0, .208, .74), (.022, .020, .045), .03)],
    muzzle=[((.072, -.005, .62), (.040, .050, .20)), ((.050, .02, .90), (.032, .055, .05))],
    body_bumps=[((0, .97, .80), (.08, .12, .14), .12)],
)


def trike():
    H = 1.75
    s = Sculpt()
    s.group('body')
    s.group('head', 0.10 * H)
    s.group('jaw', 0.004 * H)
    s.group('leg', 0.09 * H)
    s.group('arm', 0.08 * H)
    s.group('hard', 0.012 * H)
    spine = [(-1.55, .70, .012, .012), (-1.22, .80, .045, .044), (-.92, .90, .090, .085), (-.62, .96, .160, .140), (-.36, .985, .255, .220),
             (-.08, .985, .335, .300, -.06), (.22, .965, .372, .345, -.10), (.52, .930, .358, .330, -.08), (.78, .885, .300, .270), (.98, .845, .235, .205), (1.14, .82, .19, .17)]
    s.bone('pelvis', None, V(0, .98, -.30) * H)
    s.bone('chest', 'pelvis', V(0, .97, .30) * H)
    s.bone('neck1', 'chest', V(0, .86, .84) * H)
    s.bone('head', 'neck1', V(0, .83, 1.02) * H)
    L, pitch, op = 0.88 * H, 0.42, 0.04
    J = V(0, .83, 1.02) * H
    HL = lambda q: J + rot_x(V(*q) * L, pitch)
    hinge = V(0, -.13, .10)
    JL = lambda q: HL(hinge + rot_x(V(*q) - hinge, op))
    s.bone('jaw', 'head', HL(hinge))
    prev = 'pelvis'
    for i, (z, y) in enumerate(((-.60, .96), (-.86, .915), (-1.10, .845), (-1.32, .77))):
        s.bone('tail%d' % (i + 1), prev, V(0, y, z) * H)
        prev = 'tail%d' % (i + 1)
    hip, knee, ank, mtp = [V(*q) * H for q in ((.17, .88, -.36), (.205, .52, -.20), (.195, .22, -.38), (.195, .075, -.33))]
    sho, elb, wri, mcp = [V(*q) * H for q in ((.22, .74, .66), (.285, .46, .50), (.245, .19, .60), (.245, .065, .63))]
    for sd, nm in ((1, 'L'), (-1, 'R')):
        m = V(sd, 1, 1)
        for n, q, par in (('femur', hip, 'pelvis'), ('tibia', knee, 'femur' + nm), ('meta', ank, 'tibia' + nm), ('toes', mtp, 'meta' + nm),
                          ('hum', sho, 'chest'), ('fore', elb, 'hum' + nm), ('hand', wri, 'fore' + nm), ('ftoes', mcp, 'hand' + nm)):
            s.bone(n + nm, par, q * m)
    s.tube('body', None, [[a * H if i < 4 else a for i, a in enumerate(r)] for r in spine], k=.04 * H)
    fl = V(1, 0, 0)
    up = lambda A, B, t: A + (B - A) * t
    # hips, shoulders, belly mass
    s.ell('body', None, V(.10, 1.10, -.32) * H, V(.12, .16, .26) * H, k=.16 * H)
    s.ell('body', None, V(.17, .84, .58) * H, V(.11, .20, .18) * H, k=.16 * H, rx=-.3)
    s.ell('body', None, V(.0, .70, .16) * H, V(.24, .12, .40) * H, k=.16 * H)
    s.cone('body', None, V(.05, 1.10, .78) * H, V(.10, .92, 1.0) * H, .12 * H, .12 * H, k=.16 * H)
    # hind leg
    s.cone('body', 'femurL', hip + V(0, .02, .02) * H, up(hip, knee, .7), .215 * H, .135 * H, k=.14 * H, flat=fl, s=.62)
    s.cone('leg', 'femurL', up(hip, knee, .2) + V(.02, 0, .03) * H, knee, .165 * H, .098 * H, k=.08 * H, flat=fl, s=.75)
    s.cone('leg', 'femurL', hip + V(0, -.02, -.13) * H, up(knee, ank, .25) + V(0, 0, -.04) * H, .10 * H, .06 * H, k=.09 * H, flat=fl, s=.75)
    s.cone('leg', 'tibiaL', knee, up(knee, ank, .55), .100 * H, .078 * H, k=.05 * H, flat=fl, s=.88)
    s.cone('leg', 'tibiaL', up(knee, ank, .4), ank, .082 * H, .066 * H, k=.05 * H)
    s.cone('leg', 'metaL', ank, mtp, .070 * H, .080 * H, k=.04 * H)
    s.ell('leg', 'toesL', V(mtp[0], .060 * H, mtp[2] + .02 * H), V(.098, .058, .112) * H, k=.04 * H)
    for ang in (-.75, -.25, .25, .75):
        d = V(math.sin(ang), 0, math.cos(ang))
        q = V(mtp[0], .036 * H, mtp[2] + .015 * H) + d * .085 * H
        s.ell('leg', 'toesL', q, V(.032, .036, .042) * H, k=.022 * H, ry=ang)
        s.ell('hard', 'toesL', q + d * .030 * H + V(0, -.002 * H, 0), V(.026, .030, .026) * H, k=.006 * H, ry=ang, mat=CLAW)
    # front leg
    s.cone('body', 'humL', sho + V(-.01, .02, 0) * H, up(sho, elb, .6), .160 * H, .115 * H, k=.13 * H, flat=fl, s=.75)
    s.cone('arm', 'humL', up(sho, elb, .3), elb + V(0, .01, -.01) * H, .118 * H, .080 * H, k=.06 * H)
    s.cone('arm', 'foreL', elb + V(0, .02, -.015) * H, up(elb, wri, .5), .085 * H, .070 * H, k=.05 * H)
    s.cone('arm', 'foreL', up(elb, wri, .4), wri, .072 * H, .056 * H, k=.04 * H)
    s.cone('arm', 'handL', wri, mcp, .058 * H, .068 * H, k=.04 * H)
    s.ell('arm', 'ftoesL', V(mcp[0], .050 * H, mcp[2] + .015 * H), V(.084, .050, .088) * H, k=.035 * H)
    for ang in (-.8, 0, .8):
        d = V(math.sin(ang), 0, math.cos(ang))
        q = V(mcp[0], .032 * H, mcp[2] + .01 * H) + d * .070 * H
        s.ell('arm', 'ftoesL', q, V(.030, .032, .034) * H, k=.02 * H, ry=ang)
        s.ell('hard', 'ftoesL', q + d * .024 * H, V(.024, .027, .022) * H, k=.006 * H, ry=ang, mat=CLAW)
    # skull
    sk = outline([(-.10, .11, -.10, .15), (.04, .155, -.15, .205), (.18, .165, -.165, .195), (.32, .15, -.165, .160), (.46, .125, -.16, .125), (.60, .105, -.15, .098),
                  (.72, .082, -.135, .072), (.83, .045, -.13, .048), (.91, -.02, -.135, .026), (.945, -.07, -.15, .012)])
    s.tube('head', 'head', [[q[2], q[1], r[2] * L, r[3] * L, r[4], r[5]] for r in sk for q in [HL((0, r[1], r[0]))]], k=.03 * L)
    s.ell('head', 'head', HL((.17, -.03, .16)), V(.07, .06, .13) * L, k=.08 * L, rx=pitch)  # cheek flare
    s.cone('head', 'head', HL((.20, -.055, .12)), HL((.265, -.115, .10)), .040 * L, .012 * L, k=.03 * L)  # cheek spike
    s.cone('head', 'head', HL((.135, .115, .10)), HL((.11, .105, .34)), .040 * L, .03 * L, k=.06 * L)  # brow
    # frill: a curved shield
    for i in range(9):
        t = i / 8 * 1.62
        for r0, r1, th in ((.12, .30, .055), (.30, .44, .040), (.44, .545, .032)):
            f = lambda r: HL((math.sin(t) * r * 1.0, .06 + math.cos(t) * r * .86, -.02 - r * .50 - .10 * (r / .5) ** 2 * abs(math.sin(t))))
            s.cone('head', 'head', f(r0), f(r1), th * L, th * .92 * L, k=.075 * L)
    for i in range(8):  # small studs around the frill edge
        t = .10 + i / 7 * 1.52
        r = .555
        q = HL((math.sin(t) * r, .06 + math.cos(t) * r * .86, -.02 - r * .50 - .10 * (r / .5) ** 2 * abs(math.sin(t))))
        d = rot_x(V(math.sin(t), math.cos(t) * .86, -.45), pitch)
        s.cone('head', 'head', q - d * .02 * L, q + d * .040 * L, .034 * L, .012 * L, k=.02 * L, mat=HORN)
    # horns
    pts = [(.105, .13, .165, .066), (.135, .245, .245, .058), (.160, .335, .36, .046), (.172, .385, .495, .031), (.170, .405, .62, .009)]
    for a, b in zip(pts, pts[1:]):
        first = a is pts[0]
        s.cone('head', 'head', HL(a[:3]), HL(b[:3]), a[3] * L, b[3] * L, k=(.06 if first else .012) * L, mat=SKIN if first else HORN)
    pts = [(0, .085, .60, .062), (0, .165, .665, .046), (0, .225, .72, .012)]
    for a, b in zip(pts, pts[1:]):
        s.cone('head', 'head', HL(a[:3]), HL(b[:3]), a[3] * L, b[3] * L, k=.03 * L, mat=HORN)
    # beak
    s.cone('head', 'head', HL((0, -.01, .74)), HL((0, -.075, .90)), .072 * L, .040 * L, k=.02 * L, mat=BEAK, flat=fl, s=.72)
    s.cone('head', 'head', HL((0, -.075, .90)), HL((0, -.17, .945)), .040 * L, .012 * L, k=.02 * L, mat=BEAK, flat=fl, s=.72)
    ec, er = HL((.158, .055, .235)), .024 * L
    ec[0] = surface_x(s, ec[1], ec[2]) - er * 0.62
    s.ell('head', None, ec + V(.35 * er, 0, 0), V(1.02, 1, 1.05) * er, k=.02 * L, op=CUT)
    s.ell('body', None, ec + V(.35 * er, 0, 0), V(1.6, 1.6, 1.6) * er, k=.02 * L, op=CUT)  # the thick neck must not cover the eye
    s.ell('head', None, HL((.078, .0, .64)), V(.022, .038, .052) * L, k=.03 * L, op=CUT, rx=pitch)  # big nostril
    for i in range(6):
        for lo, th in ((1, .32), (-1, .24)):
            a0, a1 = -1.25 + i * .42, -1.25 + (i + 1) * .42
            f = lambda t: ec + rot_x(V(er * (.42 - .38 * abs(math.sin(t))), lo * er * .86 * math.cos(t) * (.78 if lo > 0 else .92), er * 1.12 * math.sin(t)), pitch)
            s.cone('head', 'head', f(a0), f(a1), th * er, th * er, k=.35 * er, mat=LID)
    s.cone('head', None, HL((0, -.185, .30)), HL((0, -.165, .82)), .085 * L, .035 * L, k=.012 * L, mat=MOUTH, op=CUT, flat=rot_x(V(0, 1, 0), pitch), s=.4)
    jw = outline([(.02, -.14, -.23, .14), (.18, -.158, -.300, .130), (.38, -.160, -.300, .100), (.58, -.152, -.28, .074), (.74, -.140, -.262, .052), (.84, -.135, -.225, .030), (.87, -.15, -.18, .012)])
    s.tube('jaw', 'jaw', [[q[2], q[1], r[2] * L, r[3] * L, r[4], r[5]] for r in jw for q in [JL((0, r[1], r[0]))]], k=.01 * L)
    s.cone('jaw', 'jaw', JL((0, -.19, .70)), JL((0, -.155, .86)), .046 * L, .018 * L, k=.02 * L, mat=BEAK, flat=fl, s=.7)
    return dict(s=s, eye=(ec + V(.40 * er, 0, 0), er), H=H, L=L, J=J, HL=HL, pitch=pitch, hip=hip, open=op)


def build(name):
    if name == 'trike':
        return trike()
    return theropod(dict(raptor=RAPTOR, dilo=DILO, carno=CARNO, trex=TREX)[name])
