"""B-RUSHER: fast, fragile, lunges with a blade. The one enemy that keeps the clown mask."""

import math

import numpy as np

import kit as K
import masks
from kit import B, E, R, Field, L, Model, cable, cloth, fbm, mix, noise, ridges, rgb, sculpt

W_ = 0.86


def mask(m, place=None, bone='head', grime=0.0, crack=False):
    """Today's clown mask, piece for piece, moved by `place`."""
    for o, colour, glow in masks.build('rusher'):
        L.W.bake_transform(o)
        if place is not None:
            o.data.transform(place)
        name = o.name
        tone = colour
        if grime and name.startswith('mask'):
            tone = lambda p: mix(0xe9e2d0, 0x6b5a45, np.clip(grime * (0.35 + 1.2 * fbm(p, 16, 3, 5)), 0, 1))
        m.put(o, tone, 'mask', bone, wear=0)


def _balaclava(m, colour, grow=1.0):
    f = Field()
    f.add(E, (0, 1.672, -0.012), (0.112 * grow, 0.135 * grow, 0.118 * grow))
    f.add(R, (0, 1.6, -0.01), (0, 1.47, -0.01), 0.075, 0.08, blend=0.03)
    m.put(sculpt(f, (-0.16, 1.42, -0.16), (0.16, 1.84, 0.14), 0.0075, 1200), colour, 'cloth', ['head', 'chest'])


# ------------------------------------------------------------------ A: rush B, no stop

def a():
    m = Model('rusher-a', L.humanoid_bones(W_))
    red, white, black, gold = 0xc01f2a, 0xf0eee8, 0x1b1c20, 0xe0b040
    sx, hx = 0.26 * W_, 0.13 * W_

    f = Field()
    f.add(E, (0, 1.26, 0.0), (0.165, 0.18, 0.115))
    f.add(E, (0, 1.04, 0.0), (0.148, 0.13, 0.112), blend=0.06)
    f.add(E, (0, 0.945, 0.0), (0.152, 0.05, 0.118), blend=0.03)
    for s in (-1, 1):
        f.add(E, (s * 0.14, 1.385, 0), (0.08, 0.07, 0.075), blend=0.05)
    f.add(K.torus, (0, 1.475, 0.0), (0, 1, 0.15), 0.088, 0.027, blend=0.02)
    f.cut(B, (0, 1.44, 0.12), (0.028, 0.09, 0.07), blend=0.02)
    f.push(cloth(0.005, (8, 5, 8), 3))
    f.cut(B, (0, 0.8, 0), (0.4, 0.105, 0.4), blend=0.01)

    def jacket(p):
        c = np.repeat(rgb(red)[None], len(p), 0)
        v = p[:, 1] + 0.35 * np.abs(p[:, 0])
        yoke = (np.abs(v - 1.345) < 0.012) | (np.abs(v - 1.305) < 0.012)
        c = mix(c, white, yoke * 1.0)
        return mix(c, 0xd7d9dc, ((np.abs(p[:, 0]) < 0.005) & (p[:, 2] > 0)) * 1.0)
    o = sculpt(f, (-0.3, 0.88, -0.18), (0.3, 1.55, 0.18), 0.0065, 3600)
    K.slice_(o, [((0, y, 0), (s * 0.35, 1, 0)) for y in (1.333, 1.357, 1.293, 1.317) for s in (-1, 1)] + [((x, 0, 0), (1, 0, 0)) for x in (-0.005, 0, 0.005)])
    m.put(o, jacket, 'cloth', K.TRUNK, crisp=True)

    def stripes(side_axis):
        def paint(p):
            c = np.repeat(rgb(red)[None], len(p), 0)
            out = np.abs(p[:, 0]) - side_axis(p)
            band = (out > 0) & ((np.abs(p[:, 2] - 0.022) < 0.0115) | (np.abs(p[:, 2] + 0.022) < 0.0115))
            return mix(c, white, band * 1.0)
        return paint
    cuts = [((0, 0, z), (0, 0, 1)) for z in (-0.0335, -0.0105, 0.0105, 0.0335)]
    K.sleeves(m, stripes(lambda p: sx + 0.01), (0.07, 0.06, 0.058, 0.046), puff=0.014, seed=5, tris=1300, cuts=cuts)
    f = Field()
    f.add(E, (0, 0.92, 0), (0.148, 0.1, 0.112))
    for s in (-1, 1):
        f.limb([(s * 0.085, 0.87, 0), (s * hx, 0.62, 0.01), (s * hx, 0.42, 0.012), (s * hx, 0.2, 0.0), (s * hx, 0.13, 0.0)], [0.09, 0.083, 0.072, 0.068, 0.05], blend=0.04)
    f.push(cloth(0.006, (9, 5, 9), 9))
    m.put(K.slice_(sculpt(f, (-0.28, 0.07, -0.18), (0.28, 1.0, 0.18), 0.0068, 3400), cuts), stripes(lambda p: hx + 0.012 + 0.03 * K.smooth01(0.7, 0.9, p[:, 1])), 'cloth', K.LEGS, crisp=True)

    # Ushanka: the fur band, its front turned up, both ear flaps loose.
    _balaclava(m, black)
    mask(m)
    fur = lambda f: f.push(lambda p: -0.011 * np.abs(noise(p, 42, 3)) - 0.008 * noise(p, 21, 4))
    f = Field()
    f.add(E, (0, 1.80, -0.01), (0.135, 0.085, 0.14))
    m.put(sculpt(f, (-0.18, 1.74, -0.18), (0.18, 1.92, 0.16), 0.008, 900), 0x2a2420, 'leather', 'head')
    f = Field()
    f.add(K.torus, (0, 1.79, -0.012), (0, 1, 0.06), 0.128, 0.034)
    f.add(B, (0, 1.835, 0.122), (0.095, 0.058, 0.02), 0.018, blend=0.03)
    fur(f)
    brown = lambda p: mix(0x6b4a30, 0x2f2017, np.clip(0.4 + noise(p, 40, 3) * 0.8, 0, 1))
    m.put(sculpt(f, (-0.2, 1.72, -0.2), (0.2, 1.94, 0.19), 0.0065, 3200), brown, 'fur', 'head', wear=0)
    for s in (-1, 1):
        f = Field()
        f.limb([(s * 0.145, 1.79, -0.015), (s * 0.165, 1.70, -0.02), (s * 0.185, 1.60, -0.025), (s * 0.195, 1.55, -0.03)], [0.034, 0.042, 0.044, 0.03], blend=0.02)
        f.cut(B, (s * 0.10, 1.65, 0), (0.028, 0.14, 0.2), blend=0.01)
        fur(f)
        m.put(sculpt(f, (min(s * 0.08, s * 0.27), 1.48, -0.12), (max(s * 0.08, s * 0.27), 1.85, 0.08), 0.0065, 1300), brown, 'fur', 'head')
        m.put(cable([(s * 0.195, 1.535, -0.03), (s * 0.205, 1.47, -0.02), (s * 0.2, 1.41, 0.0)], 0.004, 5), black, 'leather', 'head')
    m.put(L.lathe('badge', [(0, 0.03), (0.008, 0.028), (0.011, 0.0)], (0, 1.842, 0.146), 'z', 24), gold, 'metal', 'head')
    m.put(K.text('B', 0.052, 0.008, (0, 1.842, 0.158)), red, 'paint', 'head')

    # Gold chain with a big B, a bum bag, and the boombox that never stops.
    chain = [(-0.085, 1.46, 0.04), (-0.075, 1.37, 0.118), (0, 1.262, 0.142), (0.075, 1.37, 0.118), (0.085, 1.46, 0.04)]
    pts = K.catmull(chain, 9)
    for i, (q, r_) in enumerate(zip(pts, pts[1:])):
        d = r_ - q
        m.put(cable([tuple(q), tuple(q + d * 0.5), tuple(r_)], 0.0062 if i % 2 else 0.0085, 6, 2), gold, 'metal', 'chest')
    m.put(L.lathe('medal', [(-0.006, 0.05), (0.006, 0.05), (0.009, 0.045), (0.009, 0.0)], (0, 1.205, 0.138), 'z', 28), gold, 'metal', 'chest')
    m.put(K.text('B', 0.082, 0.012, (0, 1.205, 0.15)), 0x7a5410, 'metal', 'chest')
    f = Field()
    f.add(E, (0.03, 0.955, 0.135), (0.095, 0.048, 0.044))
    m.put(sculpt(f, (-0.1, 0.88, 0.05), (0.16, 1.03, 0.2), 0.007, 700), black, 'cloth', 'hips')
    m.put(L.ring('strap', (0, 0.955, 0), (0.158, 0.126), 0.03, 0.008, segments=28), black, 'cloth', 'hips')
    m.put(L.box('zip', (0.13, 0.006, 0.006), (0.03, 0.972, 0.178), bevel=0.002), gold, 'metal', 'hips')
    bx = lambda o, c, fin='polymer': m.put(L.place(o, (0, 1.215, -0.2), (0, 0, -0.12)), c, fin, 'torso')
    bx(L.box('box', (0.54, 0.27, 0.13), (0, 0, 0), bevel=0.024, segments=3), 0x26282d)
    bx(L.box('deck', (0.13, 0.085, 0.012), (0, -0.05, -0.067), bevel=0.005), 0x9da2a8, 'metal')
    bx(L.box('tape', (0.09, 0.045, 0.008), (0, -0.05, -0.075), bevel=0.003), 0x15161a)
    bx(L.box('dial', (0.19, 0.03, 0.01), (0, 0.075, -0.066), bevel=0.004), 0xffb52e, 'glow')
    for s in (-1, 1):
        at = (s * 0.172, -0.012, -0.066)
        bx(L.lathe('ring', [(0, 0.092), (-0.014, 0.092), (-0.018, 0.086), (-0.018, 0.076), (0, 0.074)], at, 'z', 28), 0xc3c7cc, 'metal')
        bx(L.lathe('cone', [(-0.012, 0.076), (-0.004, 0.06), (0.012, 0.028), (0.004, 0.024), (-0.006, 0.0)], at, 'z', 28), 0x34363c, 'rubber')
        bx(L.lathe('tweeter', [(0, 0.026), (-0.01, 0.024), (-0.014, 0.0)], (s * 0.235, 0.098, -0.064), 'z', 16), 0xc3c7cc, 'metal')
        m.put(L.strap('sling', [(s * 0.12, 1.36, -0.13), (s * 0.115, 1.44, -0.045), (s * 0.115, 1.42, 0.055), (s * 0.12, 1.30, 0.115), (s * 0.145, 1.12, 0.095), (s * 0.16, 1.04, 0.0), (s * 0.15, 1.07, -0.11)], 0.032, 0.007, None, (s * 0.3, 0.4, 1)), black, 'cloth', 'chest')
    bx(cable([(-0.21, 0.13, 0), (-0.2, 0.2, 0), (0, 0.212, 0), (0.2, 0.2, 0), (0.21, 0.13, 0)], 0.013, 8), 0xc3c7cc, 'metal')
    bx(cable([(0.2, 0.13, 0.03), (0.27, 0.34, 0.03), (0.33, 0.54, 0.03)], [0.005, 0.004, 0.0025], 6, 3), 0xc3c7cc, 'metal')

    # Absurd white trainers with a glowing wedge.
    for s, side in ((-1, 'L'), (1, 'R')):
        x = s * hx
        f = Field()
        f.add(E, (x, 0.098, 0.045), (0.062, 0.07, 0.115))
        f.add(E, (x, 0.09, 0.145), (0.064, 0.05, 0.078), blend=0.05)
        f.add(R, (x, 0.11, -0.03), (x, 0.17, -0.03), 0.06, 0.056, blend=0.03)
        f.add(E, (x, 0.185, 0.032), (0.04, 0.035, 0.022), blend=0.02)
        f.cut(B, (x, -0.04, 0), (0.3, 0.1, 0.4))
        swoosh = lambda p, x=x: mix(white, red, ((np.abs(p[:, 1] - 0.095 - 0.35 * (p[:, 2] - 0.04)) < 0.012) & (np.abs(p[:, 0] - x) > 0.035) & (p[:, 2] < 0.13)) * 1.0)
        m.put(sculpt(f, (x - 0.1, 0.03, -0.12), (x + 0.1, 0.24, 0.26), 0.0055, 1700), swoosh, 'leather', [f'shin{side}', f'foot{side}'])
        ring = [(math.cos(t) * (0.068 + 0.006 * math.sin(t)), 0.065 + math.sin(t) * 0.17) for t in np.linspace(0, math.tau, 24, endpoint=False)]
        def slab(y0, y1, grow):
            o = L.obj_from('slab', [(x + u * grow, y, 0.065 + (v - 0.065) * grow) for y in (y0, y1) for u, v in ring], [list(range(24)), list(range(24, 48)), *[[k, (k + 1) % 24, 24 + (k + 1) % 24, 24 + k] for k in range(24)]])
            L.W.bevel(o, 0.005, 2, 35); L.W.apply_all(o)
            return o
        m.put(slab(0.0, 0.014, 0.96), 0x2a2b2f, 'rubber', f'foot{side}')
        m.put(slab(0.014, 0.034, 0.985), 0xff3040, 'glow', f'foot{side}')
        m.put(slab(0.034, 0.062, 1.03), white, 'rubber', f'foot{side}')
        for i in range(4):
            z, y = 0.06 + i * 0.024, 0.168 - i * 0.011
            m.put(cable([(x - 0.032, y - 0.008, z), (x, y + 0.004, z + 0.004), (x + 0.032, y - 0.008, z)], 0.005, 5, 3), red, 'cloth', f'foot{side}')
    K.gloves(m, black)
    return m


# ------------------------------------------------------------------ B: the blade runner

def b():
    m = Model('rusher-b', L.humanoid_bones(W_))
    red, ivory, black, steel = 0xb01e28, 0xe4dfd2, 0x1c1d21, 0x9aa1a8
    sx, hx = 0.26 * W_, 0.13 * W_
    half = lambda p: mix(red, ivory, (p[:, 0] > 0) * 1.0)
    flip = lambda p: mix(ivory, red, (p[:, 0] > 0) * 1.0)

    # A pressure suit over an athlete: deep chest, wasp waist.
    f = Field()
    f.add(E, (0, 1.285, 0.0), (0.158, 0.155, 0.115))
    f.add(E, (0, 1.06, 0.0), (0.1, 0.15, 0.084), blend=0.06)
    f.add(E, (0, 0.92, 0.0), (0.128, 0.09, 0.105), blend=0.05)
    for s in (-1, 1):
        f.add(E, (s * 0.06, 1.33, 0.07), (0.075, 0.055, 0.05), blend=0.03)
        f.add(E, (s * 0.14, 1.38, 0), (0.07, 0.06, 0.065), blend=0.04)
        f.add(E, (s * 0.07, 0.89, -0.055), (0.075, 0.085, 0.075), blend=0.03)
        for i in range(3):
            f.add(E, (s * 0.034, 1.17 - i * 0.062, 0.074), (0.03, 0.026, 0.02), blend=0.014)
    f.push(lambda p: 0.0022 * np.sin(p[..., 1] * 210) * (np.abs(p[..., 1] - 1.05) < 0.1))
    m.put(sculpt(f, (-0.26, 0.78, -0.17), (0.26, 1.48, 0.17), 0.0065, 4600), black, 'leather', K.TRUNK)
    K.sleeves(m, black, (0.058, 0.044, 0.046, 0.034), finish='leather', fold=0.0025, seed=8)
    f = Field()
    for s in (-1, 1):
        f.limb([(s * 0.085, 0.87, -0.005), (s * hx, 0.62, 0.012), (s * hx, 0.455, 0.006), (s * hx, 0.385, 0.0)], [0.088, 0.078, 0.052, 0.05], blend=0.03)
        f.add(E, (s * hx, 0.68, 0.03), (0.066, 0.13, 0.056), blend=0.03)
    m.put(sculpt(f, (-0.24, 0.33, -0.15), (0.24, 0.98, 0.15), 0.007, 2600), black, 'leather', ['hips', 'thighL', 'thighR', 'shinL', 'shinR'])

    # Motley armour, split down the middle and swapped below the belt.
    for s in (-1, 1):
        o = L.panel('breast', [(0.006, 1.2), (0.075, 1.185), (0.142, 1.27), (0.135, 1.37), (0.085, 1.425), (0.006, 1.395)] if s > 0 else [(-0.006, 1.395), (-0.085, 1.425), (-0.135, 1.37), (-0.142, 1.27), (-0.075, 1.185), (-0.006, 1.2)], 0.018, bevel=0.006, centre=(0, 0, 0.128), bulge=lambda u, v: -2.0 * u * u - 0.6 * (v - 1.31) ** 2)
        m.put(o, half, 'paint', 'chest')
        o = L.panel('shoulderblade', [(0.012, 1.14), (0.1, 1.2), (0.14, 1.32), (0.1, 1.42), (0.012, 1.42)] if s > 0 else [(-0.012, 1.42), (-0.1, 1.42), (-0.14, 1.32), (-0.1, 1.2), (-0.012, 1.14)], 0.018, bevel=0.006, centre=(0, 0, -0.122), bulge=lambda u, v: 2.0 * u * u)
        m.put(o, flip, 'paint', 'chest')
        # Shoulder fins swept back.
        x = s * sx
        blade = [(-0.075, -0.075), (0.045, -0.06), (0.07, 0.01), (0.03, 0.062), (-0.05, 0.075), (-0.19, 0.125), (-0.12, 0.02)]
        o = L.panel('fin', blade if s > 0 else blade[::-1], 0.016, bevel=0.005, plane='zy', centre=(x + s * 0.066, 1.375, 0), rot=(0, 0, s * 0.18))
        m.put(o, half, 'paint', 'upperL' if s < 0 else 'upperR')
        for y0, y1, r0, r1, bone in ((1.0, 0.86, 0.056, 0.047, 'fore*'),):
            o = L.lathe('vambrace', [(y0, r0), (y1, r1), (y1, r1 - 0.007), (y0, r0 - 0.007)], (x, 0, 0.004), 'y', 14, closed=True)
            m.put(o, flip, 'paint', bone.replace('*', 'L' if s < 0 else 'R'))
        o = L.panel('spike', [(-0.012, 1.0), (0.012, 1.0), (0.016, 1.05), (0.0, 1.175), (-0.014, 1.06)], 0.012, bevel=0.004, plane='zy', centre=(x + s * 0.05, 0, -0.03), rot=(0, 0, 0))
        m.put(o, steel, 'steel', 'foreL' if s < 0 else 'foreR')
        # Thigh plates.
        o = L.curved_panel('cuisse', 0.125, 0.2, 0.014, 0.085, centre=(s * hx, 0.665, 0.103), taper=lambda v: 0.72 + 0.28 * v, bevel=0.005)
        m.put(o, flip, 'paint', 'thighL' if s < 0 else 'thighR')
    m.put(L.panel('codpiece', [(-0.075, 0.95), (-0.03, 0.80), (0.03, 0.80), (0.075, 0.95)], 0.016, bevel=0.005, centre=(0, 0, 0.108)), half, 'paint', 'hips')
    m.put(L.ring('belt', (0, 0.965, 0), (0.118, 0.1), 0.045, 0.012, segments=28), 0x3a3c42, 'leather', 'hips')
    m.put(L.box('buckle', (0.05, 0.05, 0.014), (0, 0.965, 0.118), rot=(0, 0, math.pi / 4), bevel=0.006), 0xd8a72c, 'metal', 'hips')

    # Running blades: a hinged knee, then a carbon hook down to the toes.
    for s, side in ((-1, 'L'), (1, 'R')):
        x = s * hx
        m.put(L.tube('hinge', (x - 0.062, 0.42, 0.0), (x + 0.062, 0.42, 0.0), 0.036, 20), steel, 'metal', f'shin{side}')
        for e in (-1, 1):
            m.put(L.lathe('bolt', [(0, 0.022), (e * 0.008, 0.02), (e * 0.01, 0.0)], (x + e * 0.062, 0.42, 0), 'x', 14), red if e * s > 0 else 0xd8a72c, 'paint', f'shin{side}')
        o = L.lathe('socket', [(0.42, 0.058), (0.36, 0.062), (0.30, 0.05), (0.285, 0.036)], (x, 0, -0.004), 'y', 18)
        m.put(o, black, 'polymer', f'shin{side}')
        curve = K.catmull([(0, 0.385, -0.055), (0, 0.30, -0.085), (0, 0.20, -0.125), (0, 0.115, -0.115), (0, 0.045, -0.03), (0, 0.012, 0.07), (0, 0.016, 0.15), (0, 0.035, 0.195)], 6)
        verts, faces = [], []
        n = len(curve)
        for i, q in enumerate(curve):
            t = curve[min(i + 1, n - 1)] - curve[max(i - 1, 0)]
            t = t / np.linalg.norm(t)
            nrm = np.array((0, -t[2], t[1]))
            u = i / (n - 1)
            wide, thick = 0.030 + 0.012 * u, 0.0095 - 0.004 * u
            for a_, b_ in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                verts.append((x + a_ * wide, q[1] + nrm[1] * thick * b_, q[2] + nrm[2] * thick * b_))
        for i in range(n - 1):
            for k in range(4):
                p0, p1 = 4 * i + k, 4 * i + (k + 1) % 4
                faces.append([p0, p1, p1 + 4, p0 + 4])
        faces += [[3, 2, 1, 0], [4 * n - 4, 4 * n - 3, 4 * n - 2, 4 * n - 1]]
        o = L.obj_from('blade', verts, faces)
        L.W.bevel(o, 0.003, 2, 40); L.W.apply_all(o)
        m.put(o, lambda p: mix(0x2a2c31, red, K.smooth01(0.06, 0.12, p[:, 2]) * 1.0), 'polymer', f'shin{side}')
        for y, z in ((0.36, -0.072), (0.315, -0.082)):
            m.put(L.box('clamp', (0.07, 0.02, 0.05), (x, y, z + 0.018), bevel=0.005), steel, 'metal', f'shin{side}')
        m.put(L.box('grip', (0.076, 0.012, 0.13), (x, 0.006, 0.1), bevel=0.004), 0x141416, 'rubber', f'shin{side}')

    # The mask under a cowl that sweeps back to a point.
    _balaclava(m, black)
    mask(m)
    f = Field()
    f.add(E, (0, 1.70, -0.02), (0.128, 0.145, 0.135))
    f.limb([(0, 1.80, -0.02), (0, 1.84, -0.14), (0, 1.86, -0.30)], [0.055, 0.045, 0.008], blend=0.06)
    f.cut(E, (0, 1.655, 0.115), (0.125, 0.165, 0.125), blend=0.012)
    f.cut(E, (0, 1.70, -0.02), (0.113, 0.13, 0.12), blend=0.004)
    f.cut(B, (0, 1.48, 0), (0.3, 0.1, 0.3), blend=0.008)
    m.put(K.slice_(sculpt(f, (-0.17, 1.54, -0.34), (0.17, 1.92, 0.16), 0.0068, 3000), [((0, 0, 0), (1, 0, 0))]), half, 'paint', 'head', crisp=True)
    for s in (-1, 1):
        m.put(cable([(s * 0.10, 1.77, -0.02), (s * 0.15, 1.86, -0.09), (s * 0.19, 1.90, -0.18), (s * 0.2, 1.87, -0.27)], [0.03, 0.026, 0.017, 0.007], 10), flip, 'paint', 'head')
        m.put(K.ball((s * 0.2, 1.862, -0.275), 0.02, 14), 0xd8a72c, 'metal', 'head')
    # Twin boosters for the lunge.
    m.put(L.box('pack', (0.13, 0.2, 0.07), (0, 1.27, -0.165), bevel=0.016), 0x33353b, 'polymer', 'torso')
    for s in (-1, 1):
        ang = (0.5, 0, s * 0.16)
        c = (s * 0.095, 1.255, -0.215)
        m.put(L.lathe('booster', [(0.13, 0.0), (0.12, 0.026), (0.07, 0.048), (-0.05, 0.052), (-0.075, 0.046), (-0.13, 0.062), (-0.135, 0.06), (-0.085, 0.038)], c, 'y', 22, rot=ang), half, 'paint', 'torso')
        m.put(L.lathe('burn', [(-0.092, 0.04), (-0.1, 0.0)], c, 'y', 20, rot=ang), 0xff8a2a, 'glow', 'torso')
        m.put(L.lathe('band', [(0.0, 0.055), (-0.022, 0.055)], c, 'y', 22, rot=ang), steel, 'metal', 'torso')
    K.gloves(m, black)
    K.armband(m, 1.2, r=0.056)
    return m


# ------------------------------------------------------------------ C: the crawler

CRAWL = [
    ('hips', None, (0, 0.70, -0.36)), ('torso', 'hips', (0, 0.02, 0.36)), ('head', 'torso', (0, 0.05, 0.36)),
    ('upperL', 'torso', (-0.17, 0.02, 0.24)), ('foreL', 'upperL', (-0.27, 0.27, 0.06)), ('handL', 'foreL', (-0.13, -0.90, 0.17)),
    ('upperR', 'torso', (0.17, 0.02, 0.24)), ('foreR', 'upperR', (0.27, 0.27, 0.06)), ('handR', 'foreR', (0.13, -0.90, 0.17)),
    ('thighL', 'hips', (-0.10, 0, 0)), ('shinL', 'thighL', (-0.29, 0.22, -0.16)), ('footL', 'shinL', (-0.08, -0.88, -0.14)),
    ('thighR', 'hips', (0.10, 0, 0)), ('shinR', 'thighR', (0.29, 0.22, -0.16)), ('footR', 'shinR', (0.08, -0.88, -0.14)),
]


def c():
    m = Model('rusher-c', CRAWL, girth={'*': 0.045, 'hips': 0.11, 'torso': 0.12, 'head': 0.06}, sigma=0.02)
    pale, raw, bone = 0xb9ab9d, 0x7a1c20, 0xd8ccb0
    red, cream = 0x8f1a22, 0xcfc3a6
    P = {n: np.array(m.at[n]) for n in m.at}

    def motley(p):
        # Filthy harlequin diamonds round the body.
        ang = np.arctan2(p[:, 0], p[:, 1] - 0.7)
        u, v = ang * 3.2 / math.pi * 2, p[:, 2] * 9
        c_ = mix(red, cream, ((np.floor(u + v) + np.floor(u - v)) % 2 == 0) * 1.0)
        return mix(c_, 0x2a1c18, np.clip(0.15 + 0.9 * fbm(p, 8, 3, 4), 0, 0.8))

    # The trunk: a rib cage slung low, spine up, belly sucked in.
    f = Field()
    f.add(E, (0, 0.72, 0.14), (0.155, 0.135, 0.2))
    f.add(E, (0, 0.735, -0.12), (0.095, 0.085, 0.17), blend=0.07)
    f.add(E, (0, 0.72, -0.36), (0.12, 0.1, 0.12), blend=0.06)
    for i in range(13):
        z = -0.42 + i * 0.062
        f.add(E, (0, 0.815 + 0.04 * math.sin((i + 1) / 13 * math.pi) + 0.012, z), (0.015, 0.032, 0.017), blend=0.016)
    for s in (-1, 1):
        for i in range(5):
            z = 0.27 - i * 0.055
            f.limb([(s * 0.03, 0.845, z), (s * 0.125, 0.80, z - 0.01), (s * 0.158, 0.70, z - 0.015), (s * 0.10, 0.61, z)], [0.011] * 4, blend=0.014)
    f.push(cloth(0.0045, (14, 14, 10), 4))
    m.put(sculpt(f, (-0.26, 0.5, -0.54), (0.26, 0.96, 0.42), 0.0068, 6400), motley, 'cloth', ['hips', 'torso', 'upperL', 'upperR', 'thighL', 'thighR'])

    def skin(p):
        c_ = mix(pale, 0x6a5058, np.clip(0.3 + 0.9 * fbm(p, 9, 3, 2), 0, 1) * 0.7)
        c_ = mix(c_, 0x3c2632, ridges(p, 18, 5) * 0.5)
        return mix(c_, 0x4a1a1c, K.smooth01(0.3, 0.05, p[:, 1]) * 0.75)
    for s, side in ((-1, 'L'), (1, 'R')):
        for root, mid, tip, radii in ((f'upper{side}', f'fore{side}', f'hand{side}', (0.052, 0.034, 0.036, 0.024)), (f'thigh{side}', f'shin{side}', f'foot{side}', (0.066, 0.038, 0.04, 0.024))):
            a_, b_, c_ = P[root], P[mid], P[tip]
            f = Field()
            f.limb([tuple(a_), tuple((a_ + b_) / 2 + np.array((0, 0.02, 0))), tuple(b_)], [radii[0], radii[1] * 1.15, radii[1]], blend=0.02)
            f.add(E, tuple(b_), (radii[1] * 1.22,) * 3, blend=0.02)
            f.limb([tuple(b_), tuple(b_ * 0.68 + c_ * 0.32 + np.array((s * 0.012, 0, 0))), tuple(c_ + np.array((0, 0.02, 0)))], [radii[1], radii[2], radii[3]], blend=0.02)
            # Cords of tendon down the length, not bumps along it.
            f.push(lambda p: -0.003 * np.abs(noise(p, (55, 5, 55), 6)) - 0.0015 * ridges(p, 18, 5))
            lo, hi = np.minimum(np.minimum(a_, b_), c_) - 0.09, np.maximum(np.maximum(a_, b_), c_) + 0.09
            m.put(sculpt(f, tuple(lo), tuple(hi), 0.0055, 2600), skin, 'skin', [root, mid, tip])
            # A torn, striped sleeve or trouser leg on the upper limb.
            f = Field()
            d = (b_ - a_) / np.linalg.norm(b_ - a_)
            f.limb([tuple(a_), tuple((a_ + b_) / 2 + np.array((0, 0.02, 0)))], [radii[0] + 0.02, radii[1] + 0.026], blend=0.02)
            f.push(cloth(0.008, 14, 9 + s))
            f.push(lambda p, a_=a_, d=d: np.maximum(0, ((p - a_.astype(np.float32)) @ d.astype(np.float32) - 0.17 - 0.03 * noise(p, 34, 3))) * 3)
            stripe = lambda p, a_=a_, d=d: mix(mix(red, cream, (np.floor(((p - a_) @ d) * 26) % 2 == 0) * 1.0), 0x2a1c18, np.clip(0.2 + 0.9 * fbm(p, 10, 3, 6), 0, 0.75))
            m.put(sculpt(f, tuple(np.minimum(a_, b_) - 0.12), tuple(np.maximum(a_, b_) + 0.12), 0.0065, 1500), stripe, 'cloth', ['torso' if 'upper' in root else 'hips', root])
        # Hands: knives where the fingers were.
        h = P[f'hand{side}']
        m.put(K.ball(tuple(h + np.array((0, 0.02, 0.01))), (0.034, 0.03, 0.045), 14), skin, 'skin', f'hand{side}')
        for k in range(4):
            q = h + np.array(((k - 1.5) * 0.018, 0.018, 0.035))
            spread = (k - 1.5) * 0.045
            knuckle = q + np.array((spread * 0.5, 0.035, 0.05))
            m.put(cable([tuple(q), tuple(knuckle)], [0.012, 0.010], 8, 2), skin, 'skin', f'hand{side}')
            length = 0.21 - 0.02 * abs(k - 1.5)
            pts = [knuckle, knuckle + np.array((spread * 0.5, 0.012, 0.06)), knuckle + np.array((spread * 1.0, -0.03, 0.13)), knuckle + np.array((spread * 1.3, -(knuckle[1]) + 0.004, length))]
            m.put(cable([tuple(v) for v in pts], [0.0145, 0.0135, 0.010, 0.0006], 6, 5, flat=0.3), lambda p: mix(0xaab0b6, 0x6a2a20, np.clip(0.25 + 0.9 * fbm(p, 30, 2, 3), 0, 1) * 0.7), 'steel', f'hand{side}')
        q = h + np.array((s * -0.03, 0.02, 0.0))
        m.put(cable([tuple(q), tuple(q + np.array((s * -0.035, 0.01, 0.04))), tuple(q + np.array((s * -0.05, -0.02, 0.09)))], [0.012, 0.010, 0.002], 7), skin, 'skin', f'hand{side}')
        ft = P[f'foot{side}']
        for k in (-1, 0, 1):
            m.put(cable([tuple(ft + np.array((0, 0.022, -0.02))), tuple(ft + np.array((k * 0.035, 0.03, 0.06))), tuple(ft + np.array((k * 0.055, -0.03 + 0.02, 0.13)))], [0.026, 0.017, 0.004], 8), skin, 'skin', f'foot{side}')

    # Neck and head: the mask is on upside down, and the head under it is turned to match.
    hd = P['head']
    f = Field()
    f.limb([(0, 0.78, 0.26), (0, 0.80, 0.36), (0, 0.80, 0.44)], [0.06, 0.046, 0.05], blend=0.02)
    f.add(E, (0, 0.79, 0.49), (0.10, 0.125, 0.11), blend=0.03)
    f.push(lambda p: -0.004 * fbm(p, 24, 2, 6))
    m.put(sculpt(f, (-0.15, 0.62, 0.2), (0.15, 0.95, 0.63), 0.007, 1500), skin, 'skin', ['torso', 'head'])
    centre = 1.665
    place = L.game_matrix((0, 0.79, 0.505), (0.06, 0, math.pi - 0.16)) @ L.game_matrix((0, -centre, 0.0))
    mask(m, place, grime=0.8)
    # Three mean tufts of red hair, hanging the wrong way too.
    for s in (-1, 1):
        for k in range(9):
            an = -0.9 + k * 0.22
            root = np.array((s * 0.095, 0.80 + 0.075 * math.sin(an * 1.2), 0.47 + 0.03 * math.cos(an)))
            out = np.array((s * (0.09 + 0.03 * math.cos(k * 2.1)), 0.05 * math.sin(an) - 0.03, -0.05 - 0.02 * math.sin(k)))
            m.put(cable([tuple(root), tuple(root + out * 0.6 + np.array((0, 0.015, 0))), tuple(root + out * 1.35 + np.array((0, -0.05, 0)))], [0.022, 0.017, 0.002], 6), lambda p: mix(0xb0202a, 0x4a0d12, np.clip(0.4 + noise(p, 30), 0, 1)), 'fur', 'head')
    # A pleated ruff, crusted at the edge.
    n, verts, faces = 96, [], []
    for layer, (r, lift) in enumerate(((0.062, 0.0), (0.125, 0.010), (0.195, 0.022))):
        for thick in (0, 1):
            for i in range(n):
                t = math.tau * i / n
                wave = math.sin(t * 14) * (0.004 + 0.022 * layer)
                verts.append((math.cos(t) * r, 0.79 + math.sin(t) * r * 0.95, 0.335 + wave + lift * 0.4 + thick * 0.005 - 0.02 * layer))
    ring = lambda layer, thick, i: (layer * 2 + thick) * n + i % n
    for i in range(n):
        for layer in range(2):
            faces.append([ring(layer, 1, i), ring(layer + 1, 1, i), ring(layer + 1, 1, i + 1), ring(layer, 1, i + 1)])
            faces.append([ring(layer, 0, i + 1), ring(layer + 1, 0, i + 1), ring(layer + 1, 0, i), ring(layer, 0, i)])
        faces.append([ring(2, 1, i), ring(2, 0, i), ring(2, 0, i + 1), ring(2, 1, i + 1)])
        faces.append([ring(0, 1, i + 1), ring(0, 0, i + 1), ring(0, 0, i), ring(0, 1, i)])
    o = L.W.smooth(L.obj_from('ruff', verts, faces), 70)
    def ruff(p):
        r = np.hypot(p[:, 0], (p[:, 1] - 0.79) / 0.95)
        c_ = mix(0xd8cdb4, 0x7d6a50, np.clip(0.2 + fbm(p, 15, 3, 7), 0, 1))
        return mix(c_, raw, K.smooth01(0.165, 0.195, r) * 0.9)
    m.put(o, ruff, 'cloth', 'torso')
    # Bells down the spine.
    for i, z in enumerate((0.2, 0.02, -0.17, -0.34)):
        m.put(K.ball((0.0, 0.90 - 0.012 * abs(i - 1.2), z), 0.021, 14), 0xb08a34, 'metal', 'torso' if z > -0.15 else 'hips')
    m.put(L.lathe('band', [(-0.024, 0.046), (0.024, 0.05), (0.024, 0.058), (-0.024, 0.054)], tuple((P['upperL'] + P['foreL']) / 2 + np.array((-0.03, 0.055, 0.005))), 'y', 16, rot=(0, 0, 0.8), closed=True), 0xa3222e, 'cloth', 'upperL')
    return m
