"""Short forms and body parts shared by the concepts of the second round (shield.py onwards)."""

import math

import numpy as np

import kit as K
from kit import B, E, R, Field, L, cable, cloth, fbm, mix, noise, ridges, sculpt

HOSTILE = 0xa3222e
S2 = (-1, 1)


def side(s):
    return 'L' if s < 0 else 'R'


# ------------------------------------------------------------------ short forms

def bx(size, c, rot=(0, 0, 0), bev=0.006, seg=2):
    return L.box('b', size, c, rot=rot, bevel=bev, segments=seg)


def lat(pts, c=(0, 0, 0), ax='y', seg=20, **kw):
    return L.lathe('l', pts, c, ax, seg, **kw)


def tub(a, b, r, seg=10):
    return L.tube('t', a, b, r, seg)


def pan(outline, depth, c=(0, 0, 0), rot=(0, 0, 0), bev=0.004, plane='xy', bulge=None):
    return L.panel('p', outline, depth, bevel=bev, centre=c, rot=rot, plane=plane, bulge=bulge)


def dome(c, r, h, seg=28, scale=(1, 1), rot=(0, 0, 0)):
    """Half a ball, open below."""
    return lat([(h * math.sin(t), max(0.0, r * math.cos(t)) if t < 1.57 else 0.0) for t in np.linspace(0, math.pi / 2, 9)], c, 'y', seg, scale=scale, rot=rot)


def circle(n, r, r2=None, phase=0.0):
    return [(math.cos(math.tau * i / n + phase) * r, math.sin(math.tau * i / n + phase) * (r2 or r)) for i in range(n)]


def disc(r, depth, c, rot=(0, 0, 0), n=32, bev=0.003):
    """A flat round plate facing +z."""
    return pan(circle(n, r), depth, c, rot, bev)


def spike(a, b, r, bend=(0, 0, 0), sides=8, steps=4):
    """A tapering horn, tooth or thorn from `a` to its point `b`, bowed by `bend` at the middle."""
    a, b = np.array(a, float), np.array(b, float)
    return cable([tuple(a), tuple((a + b) / 2 + np.array(bend)), tuple(b)], [r, r * 0.66, r * 0.05], sides, steps)


def ink(o, m, colour, bone, fin='paint', **kw):
    return m.put(o, colour, fin, bone, **kw)


# ------------------------------------------------------------------ colours

def worn(base, under=0x6b3f28, amount=0.6, freq=14, seed=3):
    """Paint or metal with patches of rust, dirt or bare stuff showing."""
    return lambda p: mix(base, under, np.clip(fbm(p, freq, 3, seed) * 1.5 - 0.25, 0, 1) * amount)


def grimy(base, dirt=0x3a3024, low=0.1, high=0.7, amount=0.7, seed=4):
    """Muddy towards the ground."""
    return lambda p: mix(base, dirt, K.smooth01(high, low, p[:, 1]) * amount * (0.5 + 0.6 * np.clip(fbm(p, 12, 3, seed), 0, 1)))


def flesh(pale, livid, vein, freq=6, seed=2):
    def fn(p):
        c = mix(pale, livid, np.clip(0.4 + 0.9 * fbm(p, freq, 3, seed), 0, 1) * 0.85)
        return mix(c, vein, ridges(p, freq * 1.6, seed + 3) * 0.6)
    return fn


def stripes(a, b, n, freq, phase=0.0):
    """Hazard stripes across the direction `n`."""
    n = np.asarray(n, float)
    return lambda p: mix(a, b, (np.sin((p @ n) * freq + phase) > 0) * 1.0)


# ------------------------------------------------------------------ bodies on the humanoid pivots

def trunk(m, colour, w=1.0, chest=(0.2, 0.175, 0.13), waist=(0.162, 0.15, 0.118), fold=0.006, finish='cloth', tris=3000, seed=2, bottom=0.82, neck=True, extra=None):
    """A shirt or jacket body, shoulders to hips."""
    f = Field()
    f.add(E, (0, 1.27, 0), chest)
    f.add(E, (0, 1.04, 0), waist, blend=0.07)
    f.add(E, (0, 0.93, 0), (waist[0] * 1.03, 0.09, waist[2] * 1.03), blend=0.05)
    for s in S2:
        f.add(E, (s * (0.26 * w - 0.085), 1.385, 0), (0.09, 0.07, 0.078), blend=0.05)
    if neck:
        f.add(R, (0, 1.40, -0.01), (0, 1.5, -0.005), 0.085, 0.066, blend=0.04)
    if extra:
        extra(f)
    if fold:
        f.push(cloth(fold, (9, 6, 9), seed))
    f.cut(B, (0, bottom - 0.1, 0), (0.6, 0.1, 0.6), blend=0.01)
    r = 0.26 * w + 0.18
    m.put(sculpt(f, (-r, bottom - 0.03, -0.32), (r, 1.6, 0.34), 0.0082, tris), colour, finish, K.TRUNK)


def trousers(m, colour, w=1.0, r=(0.092, 0.086, 0.07, 0.066), bottom=0.13, fold=0.006, finish='cloth', tris=2300, seed=5, seat=(0.155, 0.105, 0.115), cuts=None):
    hx = 0.13 * w
    f = Field()
    f.add(E, (0, 0.915, 0), seat)
    for s in S2:
        f.limb([(s * hx * 0.75, 0.86, 0), (s * hx, 0.63, 0.012), (s * hx, 0.42, 0.012), (s * hx, bottom + 0.02, -0.004)], list(r), blend=0.035)
    if fold:
        f.push(cloth(fold, (10, 7, 10), seed))
    f.cut(B, (0, bottom - 0.1, 0), (0.6, 0.1, 0.6), blend=0.006)
    x = hx + max(r) + 0.06
    o = sculpt(f, (-x, bottom - 0.03, -0.24), (x, 1.05, 0.24), 0.0082, tris)
    m.put(K.slice_(o, cuts) if cuts else o, colour, finish, K.LEGS, crisp=bool(cuts))


def skirt(top, hem, r0, r1, gap=(0.0, 0.0), waves=9, wave=0.016, thick=0.009, deep=1.0, rag=0.0, back=False, seed=0):
    """A field: cloth hanging from `top` to `hem`, `r0` to `r1` wide, split down the front by `gap` (at the top, at the hem)."""
    def fn(p):
        t = np.clip((top - p[..., 1]) / (top - hem), 0, 1)
        ang = np.arctan2(p[..., 0], p[..., 2])
        r = r0 + (r1 - r0) * t + wave * t * np.sin(ang * waves + 1.3 + seed) + wave * 0.5 * t * np.sin(ang * (waves * 2 - 1))
        d = np.abs(np.hypot(p[..., 0], p[..., 2] * deep) - r) - thick
        d = np.maximum(d, p[..., 1] - top)
        low = hem + 0.02 * np.sin(ang * 5 + seed) + rag * (np.abs(np.sin(ang * 6.5 + seed)) - 0.4) + rag * 0.5 * np.sin(ang * 17)
        d = np.maximum(d, low - p[..., 1])
        g = gap[0] + (gap[1] - gap[0]) * t
        if gap[1] > 0:
            d = np.maximum(d, np.where(p[..., 2] > 0, g - np.abs(p[..., 0]), -1))
        if back:
            d = np.maximum(d, p[..., 2])
        return d * 0.8
    return fn


def lined(outside, lining, top, hem, r0, r1, waves=9, wave=0.016, deep=1.0, seed=0):
    """Colour for a `skirt` of the same shape: one colour out, the other in."""
    def fn(p):
        t = np.clip((top - p[:, 1]) / (top - hem), 0, 1)
        ang = np.arctan2(p[:, 0], p[:, 2])
        r = r0 + (r1 - r0) * t + wave * t * np.sin(ang * waves + 1.3 + seed) + wave * 0.5 * t * np.sin(ang * (waves * 2 - 1))
        return mix(outside, lining, (np.hypot(p[:, 0], p[:, 2] * deep) < r - 0.002) * 1.0)
    return fn


def head(m, colour=0xb98a6c, finish='skin', nose=True, tris=1300, jaw=0.0, eyes=True, neck=True, c=(0, 1.655, 0.0), bones=('head', 'chest'), iris=0x14161a):
    x, y, z = c
    f = Field()
    f.add(E, (x, y + 0.012, z), (0.096, 0.122, 0.108))
    f.add(E, (x, y - 0.062, z + 0.032), (0.068 + jaw, 0.06, 0.066), blend=0.04)
    if nose:
        f.add(E, (x, y - 0.006, z + 0.105), (0.016, 0.027, 0.022), blend=0.018)
    for s in S2:
        f.add(E, (x + s * 0.099, y, z - 0.005), (0.014, 0.03, 0.02), blend=0.01)
        f.cut(E, (x + s * 0.036, y + 0.018, z + 0.108), (0.023, 0.016, 0.018), blend=0.012)
    if neck:
        f.add(R, (x, y - 0.06, z - 0.012), (x, y - 0.2, z - 0.012), 0.056, 0.064, blend=0.03)
    m.put(sculpt(f, (x - 0.14, y - 0.24, z - 0.14), (x + 0.14, y + 0.15, z + 0.15), 0.0068, tris), colour, finish, list(bones))
    if eyes:
        for s in S2:
            m.put(K.ball((x + s * 0.036, y + 0.018, z + 0.088), (0.017, 0.013, 0.013), 12), 0xf4f1e8, 'mask', bones[0])
            m.put(K.ball((x + s * 0.036, y + 0.017, z + 0.0985), 0.0066, 8), iris, 'mask', bones[0])


def arms(m, colour, r=(0.066, 0.058, 0.05, 0.056, 0.036), finish='skin', seed=6, tris=1000, rough=0.005, sides=S2, w=1.0, wrist=0.8):
    """Bare arms: shoulder, biceps, elbow, forearm, wrist."""
    for s in sides:
        x = s * 0.26 * w
        f = Field()
        f.limb([(x - s * 0.06, 1.39, 0), (x, 1.35, 0), (x + s * 0.008, 1.2, 0.004), (x, 1.06, -0.002), (x, 0.97, 0.006), (x, wrist, 0.012)], [r[0] * 0.95, r[0], r[1], r[2], r[3], r[4]], blend=0.03)
        if rough:
            f.push(lambda p: -rough * fbm(p, 13, 2, seed) - rough * 0.8 * ridges(p, 9, seed))
        q = max(r) + 0.05
        m.put(sculpt(f, (x - q - 0.05, wrist - 0.05, -q), (x + q + 0.05, 1.5, q), 0.0075, tris), colour, finish, ['chest', f'upper{side(s)}', f'fore{side(s)}'])


def claws(m, colour, claw, s, x=None, y=0.79, size=1.0, finish='skin', bone=None, fingers=4):
    """An open hand with claws hanging from the wrist."""
    x = s * 0.26 if x is None else x
    f = Field()
    f.add(E, (x, y - 0.045 * size, 0.015), (0.032 * size, 0.05 * size, 0.045 * size))
    f.add(R, (x, y + 0.03, 0.012), (x, y - 0.03 * size, 0.014), 0.034 * size, 0.036 * size, blend=0.02)
    tips = []
    for i in range(fingers):
        z = (i - (fingers - 1) / 2) * 0.026 * size + 0.015
        a, b, c = (x, y - 0.08 * size, z), (x + s * 0.012 * size, y - 0.135 * size, z * 1.4), (x - s * 0.006 * size, y - 0.18 * size, z * 1.6 + 0.012)
        f.limb([a, b, c], [0.0155 * size, 0.0135 * size, 0.011 * size], blend=0.012)
        tips.append((c, (c[0] - s * 0.02 * size, c[1] - 0.06 * size, c[2] + 0.014 * size)))
    a, b = (x - s * 0.02 * size, y - 0.03 * size, 0.05 * size), (x - s * 0.036 * size, y - 0.085 * size, 0.085 * size)
    f.limb([a, b], [0.017 * size, 0.012 * size], blend=0.014)
    tips.append((b, (b[0] - s * 0.012 * size, b[1] - 0.05 * size, b[2] + 0.016 * size)))
    q = 0.12 * size
    bone = bone or f'fore{side(s)}'
    m.put(sculpt(f, (x - q, y - 0.24 * size, -q), (x + q, y + 0.07, q + 0.04 * size), 0.0062 * max(1, size * 0.8), 900), colour, finish, bone)
    for u, v in tips:
        m.put(spike(u, v, 0.0105 * size, sides=7), claw, 'bone', bone)


def beast_legs(m, colour, w=1.0, r=(0.105, 0.09, 0.052, 0.045), finish='fur', tris=3000, foot='paw', claw=0x2a2420, rough=0.008, size=1.0, seat=(0.15, 0.11, 0.115)):
    """Hind legs on the humanoid pivots: knees forward, the hock thrown back, up on paws or hooves."""
    hx = 0.13 * w
    f = Field()
    f.add(E, (0, 0.92, 0), seat)
    for s in S2:
        x = s * hx
        f.limb([(x * 0.75, 0.87, 0), (x, 0.62, 0.055), (x, 0.44, 0.045), (x, 0.24, -0.075), (x, 0.1, -0.012)], [r[0], r[1], r[2] * 1.15, r[2], r[3]], blend=0.035)
        f.add(E, (x, 0.70, 0.03), (r[1] * 0.95, 0.15, r[1]), blend=0.03)
        if foot == 'paw':
            f.add(E, (x, 0.055, 0.05 * size), (0.055 * size, 0.05, 0.095 * size), blend=0.03)
            for k in (-1, 0, 1):
                f.add(E, (x + k * 0.033 * size, 0.034, 0.125 * size), (0.02 * size, 0.026, 0.04 * size), blend=0.012)
    if rough:
        f.push(lambda p: -rough * np.abs(noise(p, (30, 9, 30), 3)) - rough * 0.6 * fbm(p, 10, 2, 5))
    f.cut(B, (0, -0.1 if foot == 'paw' else -0.02, 0), (1, 0.1, 1))
    x = hx + max(r) + 0.05
    m.put(sculpt(f, (-x, -0.01, -0.24), (x, 1.05, 0.26), 0.0085, tris), colour, finish, K.LEGS + ['footL', 'footR'])
    for s in S2:
        x = s * hx
        if foot == 'paw':
            for k in (-1, 0, 1):
                m.put(spike((x + k * 0.035 * size, 0.034, 0.15 * size), (x + k * 0.04 * size, 0.004, 0.205 * size), 0.012 * size, (0, 0.012, 0)), claw, 'bone', f'foot{side(s)}')
        else:
            for k in S2:
                m.put(K.hull([(x + k * 0.004, 0, -0.07), (x + k * 0.062, 0, -0.06), (x + k * 0.066, 0, 0.055), (x + k * 0.03, 0, 0.115), (x + k * 0.004, 0, 0.10), (x + k * 0.004, 0.105, -0.055), (x + k * 0.043, 0.105, -0.045), (x + k * 0.043, 0.105, 0.03), (x + k * 0.004, 0.105, 0.045)], 0.008), claw, 'bone', f'foot{side(s)}')


# ------------------------------------------------------------------ things in the hand

def hand(m, s=1, w=1.0, y=0.76, bone=None):
    """
    Puts pieces built like a gun (grip at the origin, barrel along +z, up +y)
    into a fist: `put(o, colour, finish)`. In the rest pose the arm hangs, so
    the barrel points at the floor.
    """
    x = s * 0.26 * w

    def put(o, colour, finish='paint', wear=None):
        L.place(o, (0, 0, 0), (math.pi / 2, 0, 0))
        L.place(o, (x, y, 0.02))
        return m.put(o, colour, finish, bone or f'fore{side(s)}', wear)
    return put


def fists(m, colour, finish='leather', w=1.0, scale=1.0):
    K.gloves(m, colour, finish, scale)


def chainlinks(m, pts, colour, bone, size=0.02, finish='steel'):
    """A chain along a line, its links turned one against the next."""
    path = K.catmull(pts, max(2, int(sum(np.linalg.norm(np.subtract(b, a)) for a, b in zip(pts, pts[1:])) / size / 1.6 / max(1, len(pts) - 1))))
    for i, (u, v) in enumerate(zip(path, path[1:])):
        d = v - u
        n = float(np.linalg.norm(d))
        o = bx((size * (0.35 if i % 2 else 1.0), size * (1.0 if i % 2 else 0.35), n * 1.25), (0, 0, 0), bev=size * 0.16, seg=1)
        pitch = math.atan2(-d[1], math.hypot(d[0], d[2]))
        L.place(o, (0, 0, 0), (pitch, 0, 0))
        L.place(o, tuple((u + v) / 2), (0, math.atan2(d[0], d[2]), 0))
        m.put(o, colour, finish, bone)
