"""BREACHER: locks on, then charges in a straight line behind whatever it carries."""

import math

import numpy as np

import kit as K
import parts as P
from kit import B, E, R, Field, L, Model, ball, block, cable, cloth, fbm, hull, mix, noise, ridges, sculpt
from parts import S2, bx, lat, pan, side, spike, tub

CX, CY, CZ = -0.17, 1.24, 0.46
bones = lambda: L.humanoid_bones(1.0, shield=True)


# ------------------------------------------------------------------ A: trolley dash

def a():
    m = Model('breacher-a', bones())
    vis, band, orange, chrome, navy = 0xd2e02a, 0xd8dcdc, 0xf0641e, 0xaab1b8, 0x2b3550
    t = lambda o, c, f='metal', **k: m.put(o, c, f, 'shield', **k)

    # The trolley, held off the floor nose up: a tapering wire basket.
    X = -0.10
    def P_(u, v, s):       # u along (0 back, 1 front), v height, s side
        half = 0.27 - 0.045 * u
        y0, y1 = 0.80 + 0.06 * u, 1.34 + 0.02 * u
        return (X + s * half * (0.86 + 0.14 * v), y0 + (y1 - y0) * v, 0.36 + 0.74 * u - 0.03 * (1 - v))
    for v in (0.0, 0.2, 0.4, 0.6, 0.8, 1.0):
        r = 0.011 if v in (0.0, 1.0) else 0.0045
        t(cable([P_(0, v, -1), P_(1, v, -1), P_(1, v, 1), P_(0, v, 1), P_(0, v, -1)], r, 6, 1), chrome)
    for u in np.linspace(0, 1, 13):
        for s in S2:
            t(tub(P_(u, 0, s), P_(u, 1, s), 0.0042, 5), chrome)
        t(tub(P_(u, 0, -1), P_(u, 0, 1), 0.0042, 5), chrome)
    for i in range(1, 10):
        k = i / 5 - 1
        lerp = lambda v: tuple(np.array(P_(1, v, -1)) * (0.5 - k / 2) + np.array(P_(1, v, 1)) * (0.5 + k / 2))
        t(tub(lerp(0), lerp(1), 0.0042, 5), chrome)
        t(tub(tuple(np.array(lerp(0)) * (1, 1, 1)), (lerp(0)[0] * 1.0 - X * 0 + (lerp(0)[0] - X) * 0.18, 0.80, 0.33), 0.0042, 5), chrome)
    t(tub((X - 0.30, 1.38, 0.31), (X + 0.30, 1.38, 0.31), 0.019, 12), 0xc4202c, 'rubber')
    for s in S2:
        t(cable([(X + s * 0.28, 1.38, 0.31), (X + s * 0.27, 1.30, 0.33), P_(0, 0.8, s)], 0.011, 8), chrome)
        # Chassis and castors.
        t(cable([P_(0, 0, s), (X + s * 0.24, 0.62, 0.42), (X + s * 0.22, 0.56, 0.78), (X + s * 0.2, 0.60, 1.06), P_(1, 0, s)], 0.0125, 8), chrome)
        for z, y in ((0.44, 0.60), (1.02, 0.58)):
            for e in S2:
                t(bx((0.004, 0.075, 0.035), (X + s * 0.215 + e * 0.018, y - 0.035, z), bev=0.001), chrome)
            t(lat([(-0.013, 0.0), (-0.013, 0.045), (0.013, 0.045), (0.013, 0.0)], (X + s * 0.215, y - 0.075, z), 'x', 20), 0x1b1c20, 'rubber')
            t(lat([(-0.015, 0.0), (-0.015, 0.014), (0.015, 0.014), (0.015, 0.0)], (X + s * 0.215, y - 0.075, z), 'x', 12), chrome)
    # What makes it a ram: a tyre and a road sign on the nose.
    t(lat([(0.05 * math.sin(q), 0.135 + 0.055 * math.cos(q)) for q in np.linspace(0, math.tau, 13)[:-1]], (X, 1.04, 1.15), 'z', 30, closed=True), 0x202124, 'rubber')
    for i in range(22):
        q = math.tau * i / 22
        t(bx((0.016, 0.02, 0.085), (X + math.cos(q) * 0.19, 1.04 + math.sin(q) * 0.19, 1.15), rot=(0, 0, q), bev=0.003), 0x17181a, 'rubber')
    octagon = P.circle(8, 0.21, phase=math.pi / 8)
    t(pan(P.circle(8, 0.222, phase=math.pi / 8), 0.008, (X, 1.04, 1.212), (0, 0, 0.12)), 0xe8e6de, 'paint')
    t(pan(octagon, 0.010, (X, 1.04, 1.214), (0, 0, 0.12)), P.worn(0xb81a24, 0x6d747b, 0.5, 16), 'paint')
    t(K.text('STOP', 0.135, 0.005, (X, 1.04, 1.222), (0, 0, 0.12)), 0xf0eee6, 'paint')
    # The shopping.
    rng = np.random.default_rng(3)
    t(ball((X - 0.09, 1.02, 0.60), (0.15, 0.13, 0.13), 26), lambda p: mix(0x2f6b2a, 0x9cc46a, (np.sin(np.arctan2(p[:, 0] - X + 0.09, p[:, 2] - 0.6) * 9 + 2 * noise(p, 20, 2)) > 0.35) * 0.8), 'polymer')
    t(bx((0.19, 0.30, 0.1), (X + 0.11, 1.08, 0.55), rot=(0.1, 0.3, 0.08)), 0xe2a01c, 'cloth')
    t(K.text('OATS', 0.062, 0.004, (X + 0.126, 1.13, 0.60), (0.1, 0.3, 0.08)), 0x8f1f22, 'cloth')
    for i in range(10):
        x, z, y = X + rng.uniform(-0.17, 0.17), rng.uniform(0.76, 0.99), 0.92 + 0.11 * (i % 3)
        col = (0xc4202c, 0x2f7fb8, 0x58a03a, 0xe8e6de)[i % 4]
        t(lat([(-0.05, 0.036), (0.05, 0.036), (0.052, 0.03), (0.052, 0.0)], (x, y, z), 'y', 16, rot=(rng.uniform(-0.5, 0.5), 0, rng.uniform(-0.5, 0.5))), col, 'metal' if i % 4 == 3 else 'paint')
    for i in range(7):       # loo roll, the first thing anyone grabs
        t(lat([(-0.05, 0.02), (-0.05, 0.055), (0.05, 0.055), (0.05, 0.02)], (X - 0.18 + 0.125 * (i % 4), 1.22 + 0.1 * (i // 4), 0.50 + 0.12 * (i % 2)), 'y', 18, closed=True), 0xf2f0ea, 'cloth')
    f = Field(); f.add(E, (X + 0.05, 1.32, 0.78), (0.03, 0.15, 0.03)); f.push(lambda p: 0.0 * p[..., 0])
    t(sculpt(f, (X, 1.15, 0.72), (X + 0.1, 1.49, 0.84), 0.006, 300), 0xd9a45a, 'cloth')

    # The man: hi-vis, moustache, cone.
    P.trunk(m, navy, 1.0, seed=6)
    K.sleeves(m, navy, seed=6)
    P.trousers(m, 0x31343c, 1.0)
    K.boots(m, 0x8a5a2c, sole=0x26211c)
    f = Field()
    f.add(E, (0, 1.27, 0), (0.212, 0.185, 0.143)); f.add(E, (0, 1.05, 0), (0.18, 0.17, 0.135), blend=0.07)
    for s in S2:
        f.add(E, (s * 0.15, 1.40, 0), (0.07, 0.06, 0.08), blend=0.04)
    f.push(cloth(0.006, (8, 6, 8), 9))
    f.cut(B, (0, 0.8, 0), (0.4, 0.13, 0.4), blend=0.005); f.cut(E, (0, 1.50, 0.06), (0.085, 0.17, 0.2), blend=0.01)
    for s in S2:
        f.cut(E, (s * 0.265, 1.33, 0), (0.075, 0.12, 0.11), blend=0.01)
    def hivis(p):
        k = ((np.abs(p[:, 1] - 1.16) < 0.022) | (np.abs(p[:, 1] - 1.03) < 0.022) | (np.abs(np.abs(p[:, 0]) - 0.115) < 0.02) & (p[:, 1] > 1.16))
        return mix(vis, band, k * 1.0)
    planes = [((0, y, 0), (0, 1, 0)) for y in (1.182, 1.138, 1.052, 1.008)] + [((x, 0, 0), (1, 0, 0)) for x in (-0.135, -0.095, 0.095, 0.135)]
    m.put(K.slice_(sculpt(f, (-0.3, 0.9, -0.2), (0.3, 1.5, 0.2), 0.0078, 3000), planes), hivis, 'cloth', K.TRUNK, crisp=True)
    P.head(m, 0xb67d5c, jaw=0.008)
    f = Field()
    for s in S2:
        f.limb([(s * 0.006, 1.622, 0.112), (s * 0.05, 1.615, 0.103), (s * 0.085, 1.585, 0.08)], [0.02, 0.019, 0.006], blend=0.01)
    f.push(lambda p: -0.005 * np.abs(noise(p, (80, 30, 30), 3)))
    m.put(sculpt(f, (-0.11, 1.56, 0.05), (0.11, 1.66, 0.15), 0.0052, 600), 0x4a2a16, 'fur', 'head')
    m.put(L.curved_panel('specs', 0.17, 0.04, 0.006, 0.1, centre=(0, 1.677, 0.122), cols=10, rows=2, bevel=0.002), 0xf0a21e, 'mask', 'head')
    o = lat([(1.72, 0.155), (1.735, 0.155), (1.74, 0.125), (2.10, 0.034), (2.105, 0.02), (2.1, 0.0)], (0, 0, -0.01), 'y', 30, rot=(0, 0, 0))
    for y in (1.84, 1.93, 1.98, 2.05):
        o = K.slice_(o, [((0, y, 0), (0, 1, 0))])
    L.place(o, (0, -1.72, 0)); L.place(o, (0, 1.72, 0), (-0.08, 0, 0.07))
    m.put(o, lambda p: mix(orange, 0xf0eee6, (((p[:, 1] > 1.84) & (p[:, 1] < 1.93)) | ((p[:, 1] > 1.98) & (p[:, 1] < 2.05))) * 1.0), 'rubber', 'head', crisp=True)
    m.put(bx((0.31, 0.02, 0.31), (0, 1.728, -0.01), rot=(-0.08, 0.3, 0.07), bev=0.008), orange, 'rubber', 'head')
    K.gloves(m, 0xd98a1a, 'leather')
    K.armband(m, 1.2, r=0.090)
    return m


# ------------------------------------------------------------------ B: the snow plough

def b():
    m = Model('breacher-b', bones())
    yellow, black, steel, olive = 0xd8921c, 0x1b1c1e, 0x747d85, 0x4a4b3c
    g = lambda o, c, f='steel', **k: m.put(o, c, f, 'shield', **k)
    X = -0.10
    # Two curved blades meeting at a prow, flaring at the foot like a cowcatcher.
    for s in S2:
        nu, nv = 14, 16
        verts, faces = [], []
        for layer in (0, 1):
            for j in range(nv + 1):
                v = j / nv
                y = 0.42 + 1.16 * v
                curl = 0.20 * (2 * v - 0.9) ** 2
                for i in range(nu + 1):
                    u = i / nu
                    half = 0.46 + 0.05 * (1 - v)
                    top = 1.0 - 0.10 * u * u * (v > 0.99)
                    z = 0.86 - 0.40 * u + curl * (0.55 + 0.45 * u) - 0.10 * (1 - v) * 0
                    verts.append((X + s * (0.004 + half * u), y * top + (0.10 * (1 - u) if v > 0.99 else 0), z - layer * 0.022))
        idx = lambda l, i, j: l * (nv + 1) * (nu + 1) + j * (nu + 1) + i
        for j in range(nv):
            for i in range(nu):
                for l in (0, 1):
                    faces.append([idx(l, i, j), idx(l, i + 1, j), idx(l, i + 1, j + 1), idx(l, i, j + 1)])
        for j in range(nv):
            for i in (0, nu):
                faces.append([idx(0, i, j), idx(1, i, j), idx(1, i, j + 1), idx(0, i, j + 1)])
        for i in range(nu):
            for j in (0, nv):
                faces.append([idx(0, i, j), idx(1, i, j), idx(1, i + 1, j), idx(0, i + 1, j)])
        o = L.W.smooth(L.obj_from('blade', verts, faces), 50)
        o = K.slice_(o, [((0, 0.69, 0), (0, 1, 0))] + [((X, 0.42 + k * 0.12, 0), (s * 0.75, 1, 0)) for k in range(-4, 6)])
        def paint(p, s=s):
            k = (np.abs(p[:, 0] - X) * 0.75 + p[:, 1] - 0.42) / 0.12
            haz = mix(0xe0a51e, black, (np.floor(k) % 2 == 0) * 1.0)
            body = mix(yellow, 0x7a7f84, np.clip(fbm(p, 9, 3, 6) * 1.7 - 0.35, 0, 1) * 0.8)
            return np.where((p[:, 1] < 0.69)[:, None], haz, body)
        g(o, paint, 'paint', crisp=True)
        # Ribs behind, a lamp above, a wear strip below.
        for x in (0.12, 0.34):
            back = lambda v, x=x: 0.86 - 0.40 * x / 0.48 + 0.20 * (2 * v - 0.9) ** 2 * (0.55 + 0.45 * x / 0.48) - 0.042
            g(cable([(X + s * x, 0.42 + 1.16 * v, back(v)) for v in (0.03, 0.25, 0.5, 0.75, 0.93)], 0.016, 8, 3), black)
        g(tub((X + s * 0.12, 0.98, 0.68), (X + s * 0.05, 1.15, 0.40), 0.026, 12), 0xb8bdc2, 'metal')
        g(tub((X + s * 0.105, 1.02, 0.62), (X + s * 0.04, 1.16, 0.36), 0.038, 12), black, 'polymer')
        c = (X + s * 0.25, 1.70, 0.80)
        g(bx((0.03, 0.14, 0.03), (c[0], 1.60, 0.78)), black)
        g(lat([(-0.09, 0.03), (-0.06, 0.07), (0.03, 0.085), (0.045, 0.088), (0.045, 0.076)], c, 'z', 26), black, 'polymer')
        g(lat([(0.03, 0.077), (0.045, 0.05), (0.05, 0.0)], c, 'z', 26), 0xffe9b0, 'glow')
        for q in (-1, 0, 1):
            g(tub((c[0] + q * 0.035, c[1] - 0.07, c[2] + 0.056), (c[0] + q * 0.035, c[1] + 0.07, c[2] + 0.056), 0.004, 6), steel, 'metal')
    g(cable([(X, 0.42, 1.03), (X, 0.7, 0.90), (X, 1.0, 0.865), (X, 1.3, 0.91), (X, 1.66, 1.02)], [0.03, 0.026, 0.024, 0.024, 0.02], 8), steel)
    g(K.text('MOVE', 0.13, 0.006, (X + 0.235, 1.18, 0.722), (0.0, 0.715, 0)), black, 'paint')
    g(K.text('MOVE', 0.13, 0.006, (X - 0.235, 1.18, 0.722), (0.0, -0.715, 0)), black, 'paint')

    # The driver: padded suit, steel frame, engine on the back.
    P.trunk(m, olive, 1.0, (0.215, 0.18, 0.145), (0.18, 0.16, 0.135), seed=8, fold=0.008)
    K.sleeves(m, olive, (0.085, 0.074, 0.07, 0.058), seed=8, fold=0.006)
    P.trousers(m, olive, 1.0, (0.10, 0.092, 0.076, 0.07))
    K.boots(m, 0x2b2622, length=0.3, width=0.06)
    m.put(hull([(-0.17, 1.42, 0.09), (0.17, 1.42, 0.09), (0.19, 1.12, 0.1), (-0.19, 1.12, 0.1), (-0.12, 1.39, 0.17), (0.12, 1.39, 0.17), (0.14, 1.14, 0.185), (-0.14, 1.14, 0.185)], 0.016), yellow, 'paint', 'chest')
    for i in range(4):
        m.put(bx((0.2, 0.014, 0.012), (0, 1.33 - i * 0.045, 0.186), bev=0.003), black, 'rubber', 'chest')
    m.put(L.ring('belt', (0, 1.0, 0), (0.178, 0.137), 0.08, 0.016, segments=32), black, 'leather', 'torso')
    for s in S2:
        d, x = side(s), s * 0.26
        m.put(P.dome((x + s * 0.012, 1.36, 0), 0.115, 0.09, 20, rot=(0, 0, -s * 0.4)), yellow, 'paint', f'upper{d}')
        for y0, y1, bone in ((1.30, 1.10, 'upper'), (1.03, 0.86, 'fore')):
            m.put(tub((x + s * 0.09, y0, -0.01), (x + s * 0.08, y1, -0.01), 0.013, 8), 0xb8bdc2, 'metal', f'{bone}{d}')
        m.put(lat([(-0.03, 0.045), (0.03, 0.045)], (x + s * 0.075, 1.06, 0), 'x', 14), black, 'steel', f'fore{d}')
        hx = s * 0.13
        m.put(lat([(-0.028, 0.055), (0.028, 0.055)], (hx + s * 0.095, 0.42, 0.01), 'x', 16), yellow, 'paint', f'shin{d}')
        m.put(bx((0.026, 0.36, 0.045), (hx + s * 0.105, 0.63, 0.0), bev=0.008), black, 'steel', f'thigh{d}')
        m.put(bx((0.026, 0.3, 0.045), (hx + s * 0.09, 0.25, 0.0), bev=0.008), black, 'steel', f'shin{d}')
    m.put(bx((0.34, 0.36, 0.2), (0, 1.24, -0.22), bev=0.03, seg=3), black, 'steel', 'torso')
    for i in range(5):
        m.put(bx((0.36, 0.022, 0.21), (0, 1.12 + i * 0.05, -0.225), bev=0.006), steel, 'steel', 'torso')
    for s in S2:
        c = [(s * 0.11, 1.40, -0.25), (s * 0.13, 1.56, -0.28), (s * 0.18, 1.80, -0.31)]
        m.put(cable(c, [0.04, 0.042, 0.046], 14), P.worn(0x8a8f95, 0x5a3420, 0.8, 18), 'steel', 'torso')
        m.put(lat([(0, 0.047), (0.01, 0.036), (0.004, 0.0)], (s * 0.182, 1.80, -0.311), 'y', 16, rot=(-0.12, 0, -s * 0.2)), 0xff7a1a, 'glow', 'torso')
    # Helmet: a welder's face with two round windows.
    P.head(m, 0x8a6a54, eyes=False, nose=False)
    m.put(P.dome((0, 1.655, -0.005), 0.142, 0.155, 30, (1, 1.08)), yellow, 'paint', 'head')
    m.put(L.ring('peak', (0, 1.665, -0.005), (0.142, 0.153), 0.03, 0.018, segments=32), black, 'rubber', 'head')
    m.put(hull([(-0.11, 1.72, 0.11), (0.11, 1.72, 0.11), (0.115, 1.6, 0.10), (-0.115, 1.6, 0.10), (-0.07, 1.7, 0.165), (0.07, 1.7, 0.165), (0.05, 1.52, 0.15), (-0.05, 1.52, 0.15), (-0.08, 1.53, 0.07), (0.08, 1.53, 0.07)], 0.014), 0x33363a, 'steel', 'head')
    for s in S2:
        m.put(lat([(0, 0.038), (0.022, 0.036), (0.022, 0.028), (0.01, 0.028)], (s * 0.05, 1.668, 0.153), 'z', 20, rot=(0, s * 0.2, 0)), steel, 'metal', 'head')
        m.put(lat([(0.012, 0.028), (0.018, 0.0)], (s * 0.05, 1.668, 0.153), 'z', 20, rot=(0, s * 0.2, 0)), 0xffa21f, 'glow', 'head')
        m.put(lat([(0, 0.03), (0.035, 0.03), (0.04, 0.02), (0.04, 0.0)], (s * 0.06, 1.56, 0.12), 'z', 18, rot=(0.2, s * 0.6, 0)), black, 'rubber', 'head')
    K.gloves(m, 0x3a2c20, 'leather', scale=1.08)
    K.armband(m, 1.19, r=0.095)
    return m


# ------------------------------------------------------------------ C: the bull

def c():
    m = Model('breacher-c', L.humanoid_bones(1.15, shield=True), sigma=0.028)
    hide, dark, horn, bone, raw = 0x5a3826, 0x20140f, 0xd8c8a4, 0xd9ceb4, 0x8a2a22
    pelt = lambda p: mix(mix(hide, dark, np.clip(0.45 + fbm(p, (9, 5, 9), 3, 3), 0, 1)), 0x9a6a42, np.clip(noise(p, (40, 9, 40), 5) - 0.35, 0, 1) * 0.7)
    shag = lambda k=0.012: (lambda p: -k * np.abs(noise(p, (32, 9, 32), 3)) - k * 0.6 * fbm(p, 8, 2, 5))

    # A shield of fused bone: some huge thing's hips and shoulder blades.
    f = Field()
    f.add(E, (CX, CY + 0.12, CZ + 0.02), (0.40, 0.36, 0.055)); f.add(E, (CX, CY - 0.32, CZ + 0.02), (0.30, 0.36, 0.055), blend=0.12)
    f.add(R, (CX, CY + 0.42, CZ + 0.05), (CX, CY - 0.62, CZ + 0.05), 0.055, 0.03, blend=0.04)
    for s in S2:
        f.limb([(CX + s * 0.18, CY + 0.38, CZ + 0.02), (CX + s * 0.40, CY + 0.46, CZ + 0.05), (CX + s * 0.50, CY + 0.62, CZ + 0.09)], [0.07, 0.05, 0.012], blend=0.05)
        for k in range(4):
            f.limb([(CX, CY + 0.24 - 0.17 * k, CZ + 0.07), (CX + s * 0.2, CY + 0.28 - 0.17 * k, CZ + 0.075), (CX + s * (0.40 - 0.045 * k), CY + 0.16 - 0.17 * k, CZ + 0.03)], [0.035, 0.03, 0.022], blend=0.02)
        f.cut(E, (CX + s * 0.14, CY + 0.02, CZ + 0.02), (0.045, 0.05, 0.2), blend=0.02)
        f.cut(E, (CX + s * 0.11, CY - 0.34, CZ + 0.02), (0.035, 0.07, 0.2), blend=0.02)
    f.push(lambda p: -0.009 * fbm(p, 11, 3, 5) - 0.006 * np.abs(noise(p, (40, 8, 40), 6)))
    old = lambda p: mix(mix(bone, 0x8a6f48, np.clip(0.3 + fbm(p, 9, 3, 7), 0, 1)), 0x3a2417, np.clip(ridges(p, 13, 4) * 0.7 + 0.4 * (fbm(p, 5, 2, 2) > 0.45), 0, 1))
    m.put(sculpt(f, (CX - 0.58, CY - 0.76, CZ - 0.09), (CX + 0.58, CY + 0.72, CZ + 0.2), 0.0098, 7500), old, 'bone', 'shield')
    for y in (CY + 0.1, CY - 0.28):
        m.put(cable([(CX - 0.3, y, CZ - 0.01), (CX, y + 0.02, CZ - 0.07), (CX + 0.3, y, CZ - 0.01)], 0.022, 8, flat=0.5), 0x3a271a, 'leather', 'shield')
    # Ears of the ones that stood in the way: iron tags and nails.
    for x, y in ((-0.05, 0.30), (0.24, 0.10), (-0.26, -0.02), (0.06, -0.52)):
        m.put(spike((CX + x, CY + y, CZ + 0.05), (CX + x * 1.1, CY + y - 0.01, CZ + 0.19), 0.02), 0x5a5550, 'steel', 'shield')

    # Barrel chest and hump, shaggy to the waist.
    f = Field()
    f.add(E, (0, 1.27, 0.0), (0.27, 0.21, 0.185)); f.add(E, (0, 1.43, -0.08), (0.20, 0.13, 0.15), blend=0.08)
    f.add(E, (0, 1.03, 0.0), (0.175, 0.15, 0.14), blend=0.07); f.add(E, (0, 0.92, 0), (0.17, 0.09, 0.135), blend=0.05)
    for s in S2:
        f.add(E, (s * 0.24, 1.38, 0), (0.115, 0.10, 0.11), blend=0.05); f.add(E, (s * 0.09, 1.31, 0.13), (0.10, 0.075, 0.06), blend=0.03)
        for k in range(3):
            f.add(E, (s * 0.042, 1.14 - 0.075 * k, 0.125), (0.04, 0.034, 0.025), blend=0.016)
    def skin(p):
        furry = np.clip(K.smooth01(0.02, -0.04, p[:, 2]) + K.smooth01(1.36, 1.44, p[:, 1]) + K.smooth01(0.98, 0.9, p[:, 1]), 0, 1)
        return mix(mix(0x8a5a44, 0x5e382c, np.clip(0.4 + fbm(p, 8, 3, 3), 0, 1)), pelt(p), furry)
    f.push(lambda p: (-0.016 * np.abs(noise(p, (32, 9, 32), 3))) * np.clip((0.04 - p[..., 2]) / 0.06 + (p[..., 1] > 1.42), 0, 1) - 0.004 * fbm(p, 14, 2, 4))
    m.put(sculpt(f, (-0.42, 0.8, -0.32), (0.42, 1.62, 0.28), 0.0088, 6000), skin, 'skin', K.TRUNK)
    P.arms(m, skin, (0.108, 0.098, 0.074, 0.082, 0.052), 'skin', w=1.15, tris=1500)
    P.beast_legs(m, pelt, 1.15, (0.135, 0.115, 0.062, 0.052), foot='hoof', claw=0x1b1512, tris=4200, rough=0.014, seat=(0.18, 0.12, 0.14))
    # The head: low, wide, all horn.
    f = Field()
    f.add(E, (0, 1.68, 0.03), (0.125, 0.12, 0.13)); f.add(R, (0, 1.66, 0.1), (0, 1.57, 0.235), 0.085, 0.062, blend=0.05); f.add(E, (0, 1.565, 0.25), (0.078, 0.052, 0.05), blend=0.03)
    f.add(R, (0, 1.6, -0.02), (0, 1.45, -0.09), 0.125, 0.17, blend=0.06)
    for s in S2:
        f.add(E, (s * 0.068, 1.715, 0.115), (0.045, 0.024, 0.04), blend=0.02)
        f.cut(E, (s * 0.074, 1.685, 0.142), (0.028, 0.018, 0.03), blend=0.01)
        f.cut(E, (s * 0.034, 1.578, 0.298), (0.016, 0.013, 0.022), blend=0.008)
        f.limb([(s * 0.11, 1.68, -0.01), (s * 0.20, 1.645, -0.02), (s * 0.26, 1.60, -0.02)], [0.035, 0.032, 0.008], blend=0.02)
    f.push(lambda p: (-0.014 * np.abs(noise(p, (34, 12, 34), 6))) * np.clip((0.12 - p[..., 2]) / 0.08, 0.1, 1))
    m.put(sculpt(f, (-0.3, 1.4, -0.28), (0.3, 1.84, 0.33), 0.0078, 5200), lambda p: mix(pelt(p), 0x2a1a18, K.smooth01(0.2, 0.27, p[:, 2]) * 0.8), 'fur', ['head', 'chest'])
    for s in S2:
        m.put(ball((s * 0.076, 1.686, 0.132), 0.0165, 12), 0xff3a14, 'glow', 'head')
        path = [(s * 0.09, 1.75, 0.02), (s * 0.24, 1.79, 0.0), (s * 0.40, 1.80, 0.06), (s * 0.47, 1.90, 0.17), (s * 0.43, 2.02, 0.26)]
        m.put(cable(path, [0.062, 0.062, 0.052, 0.034, 0.004], 14, 7), lambda p: mix(horn, 0x1b1410, np.clip(K.smooth01(0.36, 0.5, np.hypot(p[:, 0], (p[:, 1] - 1.75))) + 0.25 * (np.sin(np.abs(p[:, 0]) * 130) > 0.5) * (np.abs(p[:, 0]) < 0.3), 0, 1)), 'bone', 'head')
        m.put(L.ring('cap', (s * 0.155, 1.768, 0.008), (0.064, 0.064), 0.035, 0.008, axis='x', segments=18, rot=(0, 0, s * 0.2)), 0x8a6a34, 'metal', 'head')
    m.put(cable([(math.sin(t_) * 0.04, 1.545 - math.cos(t_) * 0.036 - 0.01, 0.285 + 0.012 * math.cos(t_)) for t_ in np.linspace(-2.6, 2.6, 14)], 0.0085, 8, 2), 0xc29a45, 'metal', 'head')
    f = Field(); f.add(E, (0, 1.79, 0.06), (0.06, 0.05, 0.06)); f.add(E, (0, 1.74, 0.13), (0.04, 0.05, 0.03), blend=0.03); f.push(shag(0.02))
    m.put(sculpt(f, (-0.1, 1.68, -0.02), (0.1, 1.86, 0.19), 0.007, 700), 0x1b110d, 'fur', 'head')
    # Harness: a broken yoke, chains, a loincloth.
    m.put(L.ring('girdle', (0, 0.98, 0), (0.178, 0.145), 0.09, 0.014, segments=36), 0x3a271a, 'leather', 'hips')
    m.put(P.disc(0.055, 0.02, (0, 0.98, 0.168)), 0x8a6a34, 'metal', 'hips')
    for s in S2:
        P.chainlinks(m, [(s * 0.2, 1.42, 0.10), (s * 0.12, 1.24, 0.2), (0.0, 1.13, 0.19)], 0x6a655e, 'chest', 0.026)
        x = s * 0.299
        m.put(L.ring('cuff', (x, 0.86, 0.01), (0.056, 0.056), 0.07, 0.012, segments=18), 0x5a5550, 'steel', f'fore{side(s)}')
        P.chainlinks(m, [(x + s * 0.05, 0.86, -0.04), (x + s * 0.08, 0.74, -0.06), (x + s * 0.06, 0.62, -0.05)], 0x6a655e, f'fore{side(s)}', 0.024)
    f = Field(); f.add(P.skirt(0.97, 0.52, 0.155, 0.19, waves=8, wave=0.012, rag=0.07, deep=1.15)); f.keep(lambda p: np.abs(p[..., 0]) - 0.105); f.push(cloth(0.006, 9, 3))
    m.put(sculpt(f, (-0.14, 0.44, -0.26), (0.14, 1.0, 0.26), 0.0085, 1500), 0x6e1d20, 'cloth', ['hips', 'thighL', 'thighR'])
    K.gloves(m, lambda p: mix(0x6a4234, 0x33201a, np.clip(0.4 + fbm(p, 14), 0, 1)), 'skin', scale=1.35)
    K.armband(m, 1.2, r=0.112)
    return m
