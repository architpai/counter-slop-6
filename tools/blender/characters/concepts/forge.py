"""
What the heroes' second round (hero.py) is made with: cloth and plates as clean two-sided sheets instead of sculpted
shells, so folds are crisp and nothing tears; flames in layers; fuller bodies, boots and gauntlets; hair in locks.
Sheets are functions of (u, v) from 0 to 1: across, then down.
"""

import math

import bmesh
import numpy as np

import kit as K
import parts as P
import people as H
from kit import B, E, R, Field, L, Model, ball, cable, cloth, fbm, hull, mix, noise, ridges, sculpt
from parts import S2, bx, dome, lat, side, spike, tub

TEAM, GLOW = H.TEAM, 0xffffff
INK = 0x15161a


def model(name, *extra):
    m = Model(f'hero-{name}', L.humanoid_bones(1.0) + list(extra), sigma=0.022)
    m.apart = True
    return m


CAPE = ('swayC', 'chest', (0, 0.14, -0.13))
SCARF = ('swayS', 'chest', (0.04, 0.13, -0.10))
FLAME = ('swayF', 'head', (0, 0.20, -0.02))


def tidy(o):
    """Faces turned outward, whatever order an outline was drawn in."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    return o


def pan(*a, **k):
    return tidy(P.pan(*a, **k))


def fin(outline, depth, x, tilt=0.0, turn=0.0, bev=0.003):
    """A flat plate seen from the side: outline in (z, y), standing at `x`."""
    z0, y0 = np.mean([p[0] for p in outline]), np.mean([p[1] for p in outline])
    return tidy(P.pan([(z - z0, y - y0) for z, y in outline], depth, (x, y0, z0), (0, turn, tilt), bev, plane='zy'))


# ------------------------------------------------------------------ sheets

def sheet(fn, nu, nv, thick=0.006, centre=(0, None, 0)):
    """(outside with its edges, inside) of a sheet; the outside is the one away from `centre`."""
    us, vs = np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1)
    G_ = np.array([[fn(u, v) for u in us] for v in vs], float)
    n = np.cross(np.gradient(G_, axis=1), np.gradient(G_, axis=0))
    n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9)
    c = np.array([centre[0], G_[..., 1].mean() if centre[1] is None else centre[1], centre[2]])
    flip = (n * (G_ - c)).sum() < 0
    if flip:
        n = -n
    A, C = (G_ + n * thick / 2).reshape(-1, 3), (G_ - n * thick / 2).reshape(-1, 3)
    W_ = nu + 1
    quads = [[j * W_ + i, j * W_ + i + 1, (j + 1) * W_ + i + 1, (j + 1) * W_ + i] for j in range(nv) for i in range(nu)]
    loop = [i for i in range(nu)] + [j * W_ + nu for j in range(nv)] + [nv * W_ + i for i in range(nu, 0, -1)] + [j * W_ for j in range(nv, 0, -1)]
    if flip:
        quads = [q[::-1] for q in quads]
        loop = loop[::-1]
    k = len(A)
    rim = {v: k + i for i, v in enumerate(loop)}
    faces = quads + [[a, rim[a], rim[b], b] for a, b in zip(loop, loop[1:] + loop[:1])]
    out = L.obj_from('sheet', [tuple(p) for p in A] + [tuple(C[v]) for v in loop], faces)
    inn = L.obj_from('lining', [tuple(p) for p in C], [q[::-1] for q in quads])
    # `obj_from` may turn an open sheet's faces to suit itself: turn them back, one side each.
    for o, q, pts in ((out, quads[0], A), (inn, quads[0][::-1], C)):
        a, b, c_ = (np.array(L.G(*pts[i])) for i in q[:3])
        if np.dot(np.cross(b - a, c_ - a), np.array(o.data.polygons[0].normal)) < 0: o.data.flip_normals()
    return K.W.smooth(out, 48), K.W.smooth(inn, 60)


def hem(fn, r, n=26, sides=('bottom',), sides_=6):
    """A cord along a sheet's edges."""
    t = np.linspace(0, 1, n)
    out = []
    if sides == 'all':
        pts = [fn(u, 0) for u in t] + [fn(1, v) for v in t[1:]] + [fn(u, 1) for u in t[::-1][1:]] + [fn(0, v) for v in t[::-1][1:]]
        return [cable([tuple(p) for p in pts], r, sides_, 1)]
    for s in sides:
        pts = {'bottom': [fn(u, 1) for u in t], 'top': [fn(u, 0) for u in t], 'left': [fn(0, v) for v in t], 'right': [fn(1, v) for v in t]}[s]
        out.append(cable([tuple(p) for p in pts], r, sides_, 1))
    return out


def hang(m, fn, colour, lining, bone, nu=28, nv=20, finish='cloth', inner='cloth', trim=None, trim_r=0.004, edges=('bottom', 'left', 'right'), thick=0.006, centre=(0, None, 0)):
    o, i = sheet(fn, nu, nv, thick, centre)
    m.put(o, colour, finish, bone)
    m.put(i, lining, inner, bone)
    if trim is not None:
        for c in hem(fn, trim_r, 2 * nu, edges):
            m.put(c, trim, 'metal', bone)


def ragged(depth, teeth, seed=0):
    """How far down a torn hem reaches at `u` (1 is whole)."""
    def f(u):
        a = abs(math.sin(u * math.pi * teeth + seed)) * 0.6 + abs(math.sin(u * math.pi * teeth * 2.3 + seed * 2.1)) * 0.4
        return 1 - depth * a
    return f


def cape_fn(top=1.445, hem_y=0.40, w0=0.155, w1=0.27, z0=-0.115, z1=-0.255, folds=4.5, amp=0.020, wrap=1.1, rag=None, phase=0.4, billow=0.0):
    def fn(u, v):
        k = 2 * u - 1
        x = k * (w0 + (w1 - w0) * v ** 0.8)
        down = (rag(u) if rag else 1.0)
        y = top - (top - hem_y) * v * down - 0.016 * (1 - v) * abs(k) ** 2
        fold = amp * (0.25 + v) * math.sin(u * folds * math.tau + phase) + amp * 0.4 * v * math.sin(u * folds * 2.3 * math.tau + 1.7)
        z = z0 + (z1 - z0) * v ** 0.75 + fold + wrap * k * k * 0.055 - billow * math.sin(math.pi * v)
        return (x, y, z)
    return fn


def skirt_fn(a0, a1, top=1.0, low=0.35, r0=0.155, r1=0.26, folds=5, amp=0.014, deep=0.84, rag=None, phase=0.0, flare=1.0, back=0.0):
    """Coat skirts and robes: angles from straight ahead, +x is positive."""
    def fn(u, v):
        a = a0 + (a1 - a0) * u
        down = rag(u) if rag else 1.0
        r = r0 + (r1 - r0) * v ** flare + amp * v * math.sin(a * folds + phase) + amp * 0.35 * v * math.sin(a * folds * 2.7 + 1.1)
        y = top - (top - low) * v * down
        return (math.sin(a) * r, y, math.cos(a) * r * deep - back * v)
    return fn


def legs_weight(top=0.93, full=0.62, most=0.85):
    """Cloth that hangs off the hips over both thighs."""
    def fn(p):
        t, r = K.smooth01(top, full, p[:, 1]) * most, K.smooth01(-0.08, 0.08, p[:, 0])
        return {'hips': 1 - t, 'thighL': t * (1 - r), 'thighR': t * r}
    return fn


def guard(m, c, prof, a0, a1, colour, finish, bone, trim=None, ridge=0.0, point=0.0, peak=0.0, deep=1.0, nu=14, thick=0.009, trim_r=0.0042, lean=(0, 0), wide=0.24, under=INK):
    """
    A plate wrapped round a limb: `prof` its (height, radius) from the top down, between two angles (0 is ahead, positive
    towards +x). `ridge` raises a keel down its middle, `point` and `peak` draw its lower and upper edges out to points.
    """
    ys, rs = np.array([p[0] for p in prof], float), np.array([p[1] for p in prof], float)
    t = np.linspace(0, 1, len(prof))

    def fn(u, v):
        a, k = a0 + (a1 - a0) * u, 1 - abs(2 * u - 1)
        y = np.interp(v, t, ys) - point * k * v + peak * k * (1 - v)
        r = np.interp(v, t, rs) + ridge * math.exp(-((2 * u - 1) / wide) ** 2)
        return (c[0] + math.sin(a) * r + lean[0] * v, y, c[1] + math.cos(a) * r * deep + lean[1] * v)
    o, i = sheet(fn, nu, max(3, 3 * (len(prof) - 1)), thick, (c[0], None, c[1]))
    m.put(o, colour, finish, bone)
    m.put(i, under, 'rubber', bone)
    if trim is not None:
        for e in hem(fn, trim_r, 14, 'all'):
            m.put(e, trim, 'metal', bone)
    return fn


# ------------------------------------------------------------------ fire and light

def glow(m, o, bone, dim=1.0):
    g = int(255 * dim)
    return m.put(o, (g << 16) | (g << 8) | g, 'teamglow', bone)


def hot(m, o, bone):
    return m.put(o, GLOW, 'teamhot', bone)


def fire(m, base, r, h, bone, n=11, seed=1, lean=(0, -0.05), deep=1.0, core=True):
    """Tongues of flame off a ring: bright at the root, darker towards the tips, a hotter heart inside."""
    rng = np.random.default_rng(seed)
    b = np.array(base, float)
    fade = lambda p: mix(0xffffff, 0x4a4a4a, K.smooth01(b[1] + h * 0.15, b[1] + h * 0.95, p[:, 1]))
    for i in range(n):
        t = math.tau * i / n + rng.uniform(-0.2, 0.2)
        q = b + (math.cos(t) * r, rng.uniform(-0.01, 0.01), math.sin(t) * r * deep)
        k = h * rng.uniform(0.62, 1.0)
        sway = rng.uniform(-0.3, 0.3) * r
        pts = [q, q + (math.cos(t) * r * 0.28, k * 0.30, math.sin(t) * r * 0.28 * deep), b + (math.cos(t) * r * 0.55 + sway + lean[0] * 0.5, k * 0.66, math.sin(t) * r * 0.5 * deep + lean[1] * 0.5),
               b + (math.cos(t) * r * 0.25 + sway * 1.5 + lean[0], k, math.sin(t) * r * 0.25 * deep + lean[1])]
        m.put(cable([tuple(p) for p in pts], [r * 0.42, r * 0.50, r * 0.26, 0.0012], 7, 5), fade, 'teamglow', bone)
    if core:
        for i in range(max(3, n // 3)):
            t = math.tau * i / max(3, n // 3) + 0.5
            q = b + (math.cos(t) * r * 0.45, 0, math.sin(t) * r * 0.45 * deep)
            hot(m, cable([tuple(q), tuple(q + (0, h * 0.25, 0)), tuple(b + (lean[0] * 0.4, h * 0.55, lean[1] * 0.4))], [r * 0.40, r * 0.36, 0.0015], 7, 4), bone)


# ------------------------------------------------------------------ bodies

def suit(m, colour, finish='leather', bulk=1.0, neck=True, torso=True, arms=True, legs=True, tris=4600, rib=0.0):
    """A strong build in something fitted: shoulders that slope into the neck, a chest, a waist, real thighs and calves."""
    if torso:
        f = Field()
        f.add(E, (0, 1.290, -0.002), (0.176 * bulk, 0.150, 0.122)); f.add(E, (0, 1.080, 0), (0.128 * bulk, 0.15, 0.096), blend=0.06); f.add(E, (0, 0.925, 0), (0.142 * bulk, 0.085, 0.108), blend=0.05)
        for s in S2:
            f.add(E, (s * 0.070, 1.335, 0.066), (0.084, 0.060, 0.054), blend=0.03); f.add(E, (s * 0.170, 1.385, 0), (0.082, 0.062, 0.070), blend=0.05); f.add(E, (s * 0.07, 0.90, -0.052), (0.076, 0.08, 0.07), blend=0.03)
            f.limb([(0, 1.510, -0.022), (s * 0.085, 1.450, -0.020), (s * 0.180, 1.415, -0.010)], [0.046, 0.050, 0.048], blend=0.045)
            for i in range(3): f.add(E, (s * 0.037, 1.178 - i * 0.062, 0.078), (0.033, 0.028, 0.020), blend=0.014)
        if neck: f.add(R, (0, 1.42, -0.010), (0, 1.56, 0.0), 0.076, 0.060, blend=0.035)
        if rib: f.push(lambda p: rib * np.sin(p[..., 1] * 190) * (np.abs(p[..., 1] - 1.06) < 0.12))
        m.put(sculpt(f, (-0.31, 0.78, -0.19), (0.31, 1.60, 0.19), 0.0068, tris), colour, finish, K.TRUNK)
    if arms:
        for s in S2:
            x, d = s * 0.26, side(s)
            f = Field(); f.limb([(x - s * 0.075, 1.385, 0), (x - s * 0.004, 1.345, 0), (x + s * 0.006, 1.215, 0.004), (x, 1.065, -0.002), (x + s * 0.004, 0.965, 0.006), (x, 0.80, 0.010)], [0.062, 0.071, 0.064, 0.050, 0.058, 0.036], blend=0.03)
            m.put(sculpt(f, (x - 0.16, 0.75, -0.11), (x + 0.16, 1.48, 0.11), 0.0070, 1300), colour, finish, ['chest', f'upper{d}', f'fore{d}'])
    if legs:
        f = Field(); f.add(E, (0, 0.915, 0), (0.142, 0.095, 0.108))
        for s in S2:
            f.limb([(s * 0.090, 0.865, -0.004), (s * 0.13, 0.63, 0.012), (s * 0.13, 0.43, 0.010), (s * 0.13, 0.12, -0.006)], [0.096, 0.082, 0.060, 0.046], blend=0.035)
            f.add(E, (s * 0.13, 0.68, 0.026), (0.072, 0.13, 0.062), blend=0.03); f.add(E, (s * 0.13, 0.31, -0.022), (0.058, 0.10, 0.060), blend=0.03)
        m.put(sculpt(f, (-0.25, 0.07, -0.16), (0.25, 1.03, 0.16), 0.0074, 2800), colour, finish, K.LEGS)


def footwear(m, tone, sole=0x1b1c20, finish='leather', lames=None, trim=None, height=0.17, width=0.056, length=0.285, cap=None, sides=S2):
    """Boots that fill their soles; `lames` lays plates over the foot, overlapping to the toe."""
    top = lambda z: 0.137 - 0.9 * max(0, z - 0.065) ** 1.4 * 2.2 - 1.6 * max(0, 0.02 - z) ** 1.5
    for s in sides:
        x, d = s * 0.13, side(s)
        up, under = K.boot(s, x, length=length, height=height, width=width, toe=0.052)
        m.put(up, tone if lames is None else lames(1) if getattr(lames, 'each', False) else lames, finish if lames is None else 'steel', [f'shin{d}', f'foot{d}']); m.put(under, sole, 'rubber', f'foot{d}')
        if lames is None: continue
        for i in range(6):
            z = 0.012 + 0.034 * i; h = top(z) + 0.012; w = (width + 0.009) * (1 - 0.018 * i * i * 0.8)
            c = lames(i) if getattr(lames, 'each', False) else lames
            m.put(L.strap('lame', [(x - w, 0.034, z - 0.012), (x - w * 0.93, h * 0.66, z - 0.004), (x - w * 0.45, h * 0.97, z + 0.004), (x, h * 1.03, z + 0.008), (x + w * 0.45, h * 0.97, z + 0.004), (x + w * 0.93, h * 0.66, z - 0.004), (x + w, 0.034, z - 0.012)], 0.046, 0.008, None, (0, 1, 0.3)), c, 'steel', f'foot{d}')
        if cap is not None: m.put(ball((x, 0.042, length * 0.5 + 0.018), (width * 0.96, 0.044, 0.062), 20), cap, 'steel', f'foot{d}')


def leg_plates(m, tone, trim, finish='steel', knee=None, ridge=0.012, point=0.03, thigh=True, shin=True, calf=True, wing=True, wide=1.0):
    """Cuisse, a winged knee with a plate above and below it, a keeled greave with a calf behind."""
    for s, d in ((-1, 'L'), (1, 'R')):
        x = s * 0.13
        if thigh:
            guard(m, (x, 0.012), [(0.800, 0.096), (0.77, 0.106), (0.64, 0.100), (0.530, 0.082)], -1.35 * wide + s * 0.35, 1.35 * wide + s * 0.35, tone, finish, f'thigh{d}', trim, ridge * 0.7, point * 0.4, 0.018)
        k = knee if knee is not None else tone
        guard(m, (x, 0.012), [(0.520, 0.080), (0.490, 0.086)], -1.15, 1.15, k, finish, f'thigh{d}', None, ridge)
        m.put(hull([(x + e * a, y, z) for e in S2 for a, y, z in ((0.054, 0.405, 0.040), (0.062, 0.438, 0.052), (0.046, 0.488, 0.050), (0.022, 0.388, 0.098), (0.010, 0.442, 0.126), (0.022, 0.500, 0.092))], 0.007), k, finish, f'shin{d}')
        if wing: m.put(L.place(pan([(0.0, 0.040), (0.050, 0.030), (0.074, 0.0), (0.044, -0.030), (0.0, -0.026)] if s > 0 else [(0.0, 0.040), (-0.050, 0.030), (-0.074, 0.0), (-0.044, -0.030), (0.0, -0.026)], 0.010, bev=0.003), (x + s * 0.052, 0.440, 0.030), (0, s * 0.75, 0)), trim if trim is not None else k, 'metal' if trim is not None else finish, f'shin{d}')
        if shin:
            guard(m, (x, -0.004), [(0.392, 0.074), (0.36, 0.083), (0.26, 0.080), (0.135, 0.062), (0.110, 0.066)], -1.5 * wide, 1.5 * wide, tone, finish, f'shin{d}', trim, ridge * 1.3, -0.012, 0.030)
            if calf: guard(m, (x, -0.004), [(0.372, 0.074), (0.29, 0.087), (0.16, 0.063)], math.pi - 1.35, math.pi + 1.35, tone, finish, f'shin{d}', None, 0.0, 0.0, 0.0)


def arm_plates(m, tone, trim, finish='steel', elbow=None, ridge=0.008, wing=0.0, sides=S2, cuff=0.0):
    for s in sides:
        x, d = s * 0.26, side(s)
        guard(m, (x, 0.006), [(1.000, 0.064), (0.975, 0.071), (0.90, 0.062), (0.842, 0.054 + cuff)], s * math.pi / 2 - 1.7, s * math.pi / 2 + 1.7, tone, finish, f'fore{d}', trim, ridge, 0.0, 0.035)
        e = elbow if elbow is not None else tone
        m.put(hull([(x + s * a, y, z) for a, y, z in ((0.020, 1.025, -0.052), (0.020, 1.030, 0.040), (0.058, 1.035, -0.030), (0.058, 1.035, 0.022), (0.030, 1.095, -0.046), (0.034, 1.095, 0.030), (0.078, 1.066, -0.006), (0.018, 1.060, -0.072))], 0.006), e, finish, f'fore{d}')
        if wing: m.put(fin([(0.0, 0.875), (0.012, 0.985), (-0.040 - wing * 0.4, 1.085 + wing * 0.3), (-0.026, 0.995), (-0.052 - wing * 0.5, 1.005), (-0.024, 0.930), (-0.044 - wing * 0.3, 0.925)], 0.008, x + s * 0.070), trim if trim is not None else e, 'metal', f'fore{d}')


def shoulder(m, s, tone, trim, finish='steel', r=0.120, n=4, drop=0.046, lift=0.0, sweep=1.55, point=0.02, flare=0.004, ridge=0.006, x_out=0.004, deep=1.05, tilt=0.18, cap=None):
    """Shoulder armour as lames: a domed cap, then plates that wrap the arm under it, each a little wider."""
    x, d = s * 0.26, side(s)
    for i in range(1, n):
        ri = r * (0.88 + flare * 6 * i); y = 1.410 + lift - drop * i
        c = tone(i) if getattr(tone, 'each', False) else tone
        guard(m, (x + s * (x_out + tilt * 0.02 * i), 0), [(y + 0.024, ri * 0.93), (y - drop * 0.62, ri + 0.006)], s * math.pi / 2 - sweep, s * math.pi / 2 + sweep, c, finish, f'upper{d}', trim, ridge, point, 0.0, deep, 16)
    c = cap if cap is not None else tone(0) if getattr(tone, 'each', False) else tone
    m.put(dome((x + s * x_out, 1.398 + lift, 0), r, r * 0.66, 30, (0.92, deep), (0, 0, -s * tilt)), c, finish, f'upper{d}')
    if trim is not None: m.put(L.place(L.ring('rim', (0, 0.002, 0), (r * 0.92, r * deep), 0.010, 0.005, segments=34), (x + s * x_out, 1.398 + lift, 0), (0, 0, -s * tilt)), trim, 'metal', f'upper{d}')


def each(*tones):
    f = lambda i: tones[i % len(tones)]
    f.each = True
    return f


def cuirass(m, colour, finish='steel', keel=0.014, w=1.0, low=1.070, neck=0.098, arm=0.090, abs_=False, tris=5200, crisp=None, push=None):
    """A breastplate and backplate in one; gives back how far out its front is at (x, y)."""
    f = Field(); f.add(E, (0, 1.290, 0.004), (0.194 * w, 0.170, 0.146)); f.add(E, (0, 1.120, 0.004), (0.150 * w, 0.10, 0.116), blend=0.06)
    for s in S2: f.add(E, (s * 0.074, 1.338, 0.082), (0.092, 0.068, 0.060), blend=0.03); f.add(E, (s * 0.075, 1.36, -0.085), (0.085, 0.075, 0.050), blend=0.03); f.cut(E, (s * 0.276, 1.345, 0), (arm, 0.112, 0.13), blend=0.008)
    if abs_:
        for s in S2:
            for i in range(3): f.add(E, (s * 0.040, 1.185 - i * 0.055, 0.102), (0.036, 0.026, 0.020), blend=0.012)
    if keel: f.push(lambda p: -keel * np.exp(-(p[..., 0] / 0.020) ** 2) * (p[..., 2] > 0))
    if push: f.push(push)
    f.cut(E, (0, 1.545, 0), (neck, 0.10, neck * 0.98), blend=0.008); f.cut(B, (0, low - 0.105, 0), (0.4, 0.105, 0.4), blend=0.004)
    o = sculpt(f, (-0.23, low - 0.02, -0.18), (0.23, 1.48, 0.19), 0.0062, tris)
    m.put(o, colour, finish, 'chest')
    return H.on(o, 0.001)


def line(m, front, pts, r, colour, finish='metal', bone='chest', both=True, off=0.002):
    """A bead or a seam laid on a breastplate through (x, y) points, mirrored."""
    for s in (S2 if both else (1,)):
        o = cable([(s * x, y, front(s * x, y, off)) for x, y in pts], r, 7, 5)
        m.put(o, colour, finish, bone)


def waist(m, tone, trim=None, finish='steel', n=4, y=1.060, r=0.142, step=0.040, grow=0.010, deep=0.82):
    for i in range(n):
        c = tone(i) if getattr(tone, 'each', False) else tone
        yy, rr = y - step * i, r + grow * i
        guard(m, (0, 0), [(yy + 0.026, rr - 0.004), (yy - step * 0.66, rr + 0.006)], -math.pi, math.pi - 1e-3, c, finish, 'torso' if i < n / 2 else 'hips', None, 0.0, 0.0, 0.0, deep, 40)
        if trim is not None: m.put(L.ring('rim', (0, yy - step * 0.62, 0), (rr + 0.008, (rr + 0.008) * deep), 0.007, 0.004, segments=44), trim, 'metal', 'torso' if i < n / 2 else 'hips')


def belt(m, colour, y=0.955, r=(0.156, 0.122), tall=0.044, buckle=None, finish='leather', rot=0.0):
    m.put(L.ring('belt', (0, y, 0), r, tall, 0.011, segments=40, rot=(0, 0, rot)), colour, finish, 'hips')
    if buckle is not None: m.put(hull([(e * a, y + b, r[1] + 0.012 + z) for e in S2 for a, b, z in ((0.036, 0, 0), (0.022, 0.026, 0), (0.022, -0.026, 0), (0.017, 0.012, 0.011), (0.017, -0.012, 0.011))], 0.004), buckle, 'metal', 'hips')


def wrap(m, y=1.215, r=0.074, tall=0.060, tail=True, sides=S2, colour=TEAM, finish='team', turns=3):
    """The team's colour on the arms: a strip of cloth wound round and tied, its ends loose."""
    for s in sides:
        x, d = s * 0.263, side(s)
        for i in range(turns):
            m.put(L.ring('wind', (x, y + tall * (0.5 - (i + 0.5) / turns), 0), (r + 0.002 * (i % 2), r + 0.002 * (i % 2)), tall / turns * 1.35, 0.008, segments=26, rot=(0.07 * (-1) ** i, 0, 0.09 * (-1) ** i)), colour, finish, f'upper{d}')
        if tail:
            m.put(ball((x + s * (r + 0.012), y, -0.010), (0.014, 0.018, 0.016), 10), colour, finish, f'upper{d}')
            for k in range(2):
                fn = lambda u, v, k=k: (x + s * (r + 0.014 + 0.020 * v), y - 0.010 - (0.110 + 0.035 * k) * v, -0.012 - 0.030 * k + (u - 0.5) * (0.020 + 0.014 * v) - 0.022 * v)
                hang(m, fn, colour, colour, f'upper{d}', 3, 8, finish, finish, centre=(x, None, 0))


def locks(m, spec, colour, finish='hair', bone='head', sides=8, flat=0.55):
    """Hair as locks: each a list of points and its thickest radius."""
    for pts, r in spec:
        n = len(pts)
        rr = [r * (0.75 + 0.45 * math.sin(math.pi * min(1, (i / (n - 1)) * 1.5))) for i in range(n - 1)] + [0.0016]
        m.put(cable([tuple(p) for p in pts], rr, sides, 5, flat), colour, finish, bone)


def scalp(m, colour, c=(0, 1.712, -0.016), r=(0.108, 0.108, 0.116), face=(0.092, 0.105, 0.085), low=1.605, finish='hair'):
    f = Field(); f.add(E, c, r); f.cut(E, (0, 1.632, 0.10), face, blend=0.010); f.cut(B, (0, low - 0.105, 0), (0.2, 0.105, 0.2), blend=0.012); f.push(lambda p: -0.006 * np.abs(noise(p, (44, 12, 44), 3)))
    m.put(sculpt(f, (-0.14, low - 0.03, -0.15), (0.14, 1.84, 0.12), 0.0058, 2200, 1), colour, finish, 'head')


def slot(p, pts, r, front):
    """A slit through the front of a helmet: a line of `r` across it (x, y), all the way in to `front` (z)."""
    d = None
    for (ax, ay), (bx_, by) in zip(pts, pts[1:]):
        vx, vy = bx_ - ax, by - ay; t = np.clip(((p[..., 0] - ax) * vx + (p[..., 1] - ay) * vy) / (vx * vx + vy * vy + 1e-12), 0, 1); e = np.hypot(p[..., 0] - ax - vx * t, p[..., 1] - ay - vy * t) - r
        d = e if d is None else np.minimum(d, e)
    return np.maximum(d, front - p[..., 2])


def neckpiece(m, colour, finish='steel', y0=1.425, y1=1.565, r0=0.128, r1=0.086, trim=None, n=3, deep=0.94):
    """Throat armour in overlapping rings, so no head sits on a pole."""
    for i in range(n):
        a, b = y0 + (y1 - y0) * i / n, y0 + (y1 - y0) * (i + 1) / n; ra, rb = r0 + (r1 - r0) * i / n, r0 + (r1 - r0) * (i + 1) / n
        c = colour(i) if getattr(colour, 'each', False) else colour
        m.put(tidy(lat([(a, ra - 0.012), (a - 0.003, ra + 0.004), (b, rb + 0.006), (b + 0.003, rb - 0.006)], (0, 0, -0.006), 'y', 36, scale=(1, deep))), c, finish, 'chest')
    if trim is not None: m.put(L.ring('rim', (0, y1 + 0.001, -0.006), (r1 + 0.007, (r1 + 0.007) * deep), 0.009, 0.005, segments=36), trim, 'metal', 'chest')


def under(m, colour=INK, finish='leather', r=(0.092, 0.120, 0.104)):
    f = Field(); f.add(E, (0, 1.672, 0), r); f.add(R, (0, 1.60, -0.01), (0, 1.46, -0.012), 0.060, 0.070, blend=0.03); m.put(sculpt(f, (-0.12, 1.43, -0.13), (0.12, 1.81, 0.13), 0.0078, 900), colour, finish, ['head', 'chest'])


def arc_fn(r, y, half, tall, z0=0.0, deep=1.06, slant=0.0, taper=0.5, notch=0.0):
    def fn(u, v):
        k = 2 * u - 1; t = k * half; h = tall * (1 - taper * abs(k) ** 3)
        return (math.sin(t) * r, y + slant * abs(k) - notch * max(0, 1 - abs(k) * 4) + h * (0.5 - v), z0 + math.cos(t) * r * deep)
    return fn


def visor(m, r, y, half, tall, colour, finish='eye', thick=0.008, **k):
    o, i = sheet(arc_fn(r, y, half, tall, **k), 20, 3, thick)
    m.put(o, colour, finish, 'head')


def outward(o):
    top = max(o.data.polygons, key=lambda f: f.center.z)
    if top.normal.z < 0: o.data.flip_normals()
    return o


# ------------------------------------------------------------------ bones

def osso(bone=0xe6dec6, old=0x8a7852, amount=0.8):
    return lambda p: mix(bone, old, np.clip(0.10 + fbm(p, 15, 3, 4) * 1.15, 0, 1) * amount)


def skeleton(m, c, ribs=True, pelvis=True, arms=True, legs=True, heart=True):
    if ribs:
        for i in range(8):
            y = 1.408 - 0.037 * i; w = (0.112, 0.146, 0.166, 0.174, 0.172, 0.162, 0.144, 0.120)[i]; dp = (0.080, 0.104, 0.118, 0.124, 0.122, 0.112, 0.098, 0.078)[i]
            for s in S2:
                end = 0.12 if i < 6 else 0.62; m.put(cable([(s * math.sin(t) * w, y - 0.026 * math.cos(t) - 0.014 * math.sin(t), math.cos(t) * dp - 0.004) for t in np.linspace(math.pi * 0.97, end, 11)], [0.008, 0.0115, 0.013, 0.0135, 0.0135, 0.013, 0.0125, 0.0115, 0.0105, 0.0095, 0.0080], 8, 3, flat=0.72), c, 'bone', 'chest')
        f = Field(); f.limb([(0, 1.415, 0.090), (0, 1.33, 0.114), (0, 1.215, 0.122), (0, 1.175, 0.118)], [0.026, 0.017, 0.015, 0.008]); m.put(sculpt(f, (-0.05, 1.15, 0.05), (0.05, 1.46, 0.16), 0.0058, 700), c, 'bone', 'chest')
        for s in S2:
            m.put(cable([(s * 0.018, 1.432, 0.084), (s * 0.095, 1.452, 0.066), (s * 0.165, 1.440, 0.024), (s * 0.232, 1.405, 0.0)], [0.012, 0.011, 0.012, 0.017], 9), c, 'bone', 'chest')
            m.put(K.refine(hull([(s * x, y, z) for x, y, z in ((0.055, 1.395, -0.108), (0.165, 1.415, -0.078), (0.085, 1.250, -0.128), (0.060, 1.39, -0.120), (0.165, 1.41, -0.092), (0.090, 1.258, -0.140))], 0.006), 0.04), c, 'bone', 'chest')
    for i in range(13): y = 1.50 - 0.043 * i; m.put(L.place(hull([(e * a, b, z) for e in S2 for a, b, z in ((0.022, 0.015, 0.014), (0.022, -0.015, 0.014), (0.034, 0.006, -0.012), (0.010, -0.012, -0.040))], 0.005), (0, y, -0.080 + 0.050 * K.smooth01(1.22, 1.0, y) + 0.02 * K.smooth01(1.44, 1.5, y))), c, 'bone', 'chest' if i < 8 else 'torso' if i < 11 else 'hips')
    if pelvis:
        f = Field()
        for s in S2: f.add(E, (s * 0.088, 0.930, -0.012), (0.070, 0.074, 0.052), blend=0.02); f.cut(E, (s * 0.068, 0.915, 0.055), (0.044, 0.048, 0.056), blend=0.012); f.limb([(s * 0.032, 0.862, 0.042), (s * 0.088, 0.850, 0.010)], [0.018, 0.024], blend=0.015)
        f.add(E, (0, 0.945, -0.060), (0.044, 0.058, 0.026), blend=0.02); m.put(sculpt(f, (-0.18, 0.80, -0.12), (0.18, 1.03, 0.09), 0.0064, 1900), c, 'bone', 'hips')
    for s, d in ((-1, 'L'), (1, 'R')):
        x, hx = s * 0.26, s * 0.13; spec = []
        if arms: spec.append((f'upper{d}', [(x - s * 0.026, 1.372, 0), (x - s * 0.002, 1.335, 0), (x, 1.22, 0), (x, 1.10, 0), (x, 1.068, 0)], [0.036, 0.024, 0.019, 0.022, 0.033]))
        if legs: spec += [(f'thigh{d}', [(hx - s * 0.034, 0.862, 0), (hx + s * 0.004, 0.82, 0), (hx, 0.65, 0.012), (hx, 0.50, 0.010), (hx, 0.458, 0.008)], [0.042, 0.030, 0.024, 0.029, 0.042]), (f'shin{d}', [(hx, 0.418, 0.008), (hx, 0.37, 0.006), (hx, 0.24, 0.0), (hx, 0.10, -0.004)], [0.040, 0.026, 0.021, 0.027])]
        for b_, pts, rr in spec:
            f = Field(); f.limb(pts, rr, inner=0.02); lo, hi = np.min(pts, 0) - 0.07, np.max(pts, 0) + 0.07; m.put(sculpt(f, tuple(lo), tuple(hi), 0.0062, 700), c, 'bone', b_)
        if arms: [m.put(cable([(x + e * 0.014, 1.050, e * 0.010), (x + e * 0.024, 0.93, 0.004 + e * 0.012), (x + e * 0.013, 0.812, 0.010)], [0.018, 0.0125, 0.016], 9), c, 'bone', f'fore{d}') for e in S2]
        if legs: m.put(cable([(hx + s * 0.030, 0.400, -0.012), (hx + s * 0.036, 0.25, -0.014), (hx + s * 0.028, 0.095, -0.010)], [0.014, 0.010, 0.014], 8), c, 'bone', f'shin{d}'); m.put(ball((hx, 0.440, 0.052), (0.026, 0.030, 0.016), 14), c, 'bone', f'shin{d}')
    if heart:
        f = Field(); f.add(E, (0, 1.275, 0.010), (0.086, 0.100, 0.062)); f.push(lambda p: -0.016 * fbm(p, 16, 3, 5)); m.put(sculpt(f, (-0.13, 1.14, -0.09), (0.13, 1.41, 0.11), 0.0085, 900), GLOW, 'teamhot', 'chest')


def skull(m, c, jaw=True, eyes=True, teeth=0xeae2cc, burn=True):
    f = Field(); f.add(E, (0, 1.712, -0.008), (0.098, 0.102, 0.112)); f.add(E, (0, 1.640, 0.060), (0.053, 0.042, 0.047), blend=0.03)
    for s in S2:
        f.add(E, (s * 0.062, 1.662, 0.064), (0.031, 0.017, 0.027), blend=0.018); f.limb([(s * 0.062, 1.662, 0.070), (s * 0.094, 1.672, 0.018)], [0.012, 0.009], blend=0.012); f.limb([(s * 0.012, 1.712, 0.104), (s * 0.045, 1.724, 0.096), (s * 0.078, 1.708, 0.070)], [0.011, 0.013, 0.010], blend=0.012)
        f.cut(E, (s * 0.036, 1.686, 0.106), (0.028, 0.022, 0.040), blend=0.006); f.cut(E, (s * 0.096, 1.700, 0.044), (0.016, 0.030, 0.030), blend=0.014); f.cut(R, (s * 0.004, 1.660, 0.124), (s * 0.011, 1.638, 0.120), 0.0065, 0.0085, blend=0.004); f.cut(E, (s * 0.056, 1.628, 0.070), (0.018, 0.018, 0.022), blend=0.012)
    f.push(lambda p: 0.0030 * ridges(p, 13, 6) - 0.002 * fbm(p, 24, 2, 5)); m.put(sculpt(f, (-0.13, 1.58, -0.14), (0.13, 1.83, 0.14), 0.0048, 5600, 1), c, 'bone', 'head')
    for i in range(10): t = (i - 4.5) * 0.24; m.put(L.place(bx((0.0098, 0.018, 0.0085), (0, 0, 0), bev=0.003), (math.sin(t) * 0.050, 1.605, 0.054 + math.cos(t) * 0.049), (0.08, t, 0)), teeth, 'bone', 'head')
    if jaw:
        f = Field(); [f.limb([(s * 0.070, 1.655, 0.008), (s * 0.066, 1.592, 0.026), (s * 0.040, 1.560, 0.074), (0, 1.555, 0.096)], [0.014, 0.019, 0.018, 0.021], blend=0.012) for s in S2]; m.put(sculpt(f, (-0.11, 1.51, -0.03), (0.11, 1.69, 0.13), 0.0050, 1500), c, 'bone', 'jaw')
        for i in range(9): t = (i - 4) * 0.25; m.put(L.place(bx((0.0092, 0.016, 0.008), (0, 0, 0), bev=0.003), (math.sin(t) * 0.047, 1.581, 0.052 + math.cos(t) * 0.047), (-0.08, t, 0)), teeth, 'bone', 'jaw')
    m.put(cable([(0, 1.62, -0.05), (0, 1.48, -0.058)], 0.030, 10), c, 'bone', ['head', 'chest'])
    if eyes:
        for s in S2:
            hot(m, ball((s * 0.036, 1.686, 0.074), (0.0125, 0.0115, 0.010), 14), 'head')
            if burn: m.put(cable([(s * 0.040, 1.690, 0.088), (s * 0.066, 1.712, 0.090), (s * 0.092, 1.748, 0.060), (s * 0.104, 1.782, 0.020)], [0.007, 0.0085, 0.005, 0.001], 7, 5, flat=0.6), lambda p: mix(0xffffff, 0x555555, K.smooth01(1.70, 1.78, p[:, 1])), 'teamglow', 'head')


def star(r, k=0.36, n=4, tall=1.0):
    return [(math.sin(math.pi * i / n) * r * (1 if i % 2 == 0 else k), math.cos(math.pi * i / n) * r * (1 if i % 2 == 0 else k) * (tall if i % (2 * n) in (0, n) else 1)) for i in range(2 * n)]
