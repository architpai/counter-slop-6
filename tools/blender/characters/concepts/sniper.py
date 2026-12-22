"""CAMPER: finds one spot and never leaves it. One shot, from very far away."""

import math

import numpy as np

import kit as K
from kit import B, E, R, Field, L, Model, block, cable, cloth, fbm, hull, mix, noise, ridges, rgb, sculpt

W_ = 0.78
SX, HX = 0.26 * W_, 0.13 * W_


# ------------------------------------------------------------------ A: the actual camper

def a():
    m = Model('sniper-a', L.humanoid_bones(W_))
    orange, teal, black, pole = 0xe0701c, 0x2f6f73, 0x1b1c20, 0xb9bdc2
    tent = lambda o, c, fin='cloth', wear=None: m.put(o, c, fin, 'torso', wear=wear)
    TOP, LOW, HALF, Z0, Z1 = 2.10, 0.44, 0.77, -0.46, 0.33

    # Two sloping walls with a sag in them, a back, and a fly sheet over the ridge.
    def sheet(fn, nu, nv, thick):
        verts, faces = [], []
        for layer in (0, 1):
            for j in range(nv + 1):
                for i in range(nu + 1):
                    p, n = fn(i / nu, j / nv)
                    verts.append(tuple(np.array(p) + np.array(n) * thick * (layer - 0.5)))
        idx = lambda l, i, j: l * (nu + 1) * (nv + 1) + j * (nu + 1) + i
        for j in range(nv):
            for i in range(nu):
                faces.append([idx(1, i, j), idx(1, i + 1, j), idx(1, i + 1, j + 1), idx(1, i, j + 1)])
                faces.append([idx(0, i, j + 1), idx(0, i + 1, j + 1), idx(0, i + 1, j), idx(0, i, j)])
        for j in range(nv):
            for i in (0, nu):
                faces.append([idx(0, i, j), idx(1, i, j), idx(1, i, j + 1), idx(0, i, j + 1)])
        for i in range(nu):
            for j in (0, nv):
                faces.append([idx(0, i, j), idx(1, i, j), idx(1, i + 1, j), idx(0, i + 1, j)])
        return L.W.smooth(L.obj_from('sheet', verts, faces), 50)

    def shade(base):
        def fn(p):
            c = mix(base, 0x7a3a10, np.clip(fbm(p, 6, 3, 3) * 0.8, 0, 0.45))
            seam = (np.abs(np.abs(p[:, 2] + 0.055) - 0.19) < 0.007)
            c = mix(c, 0x8f4210, seam * 0.7)
            return mix(c, 0x4a3c2a, K.smooth01(0.72, 0.44, p[:, 1]) * (0.5 + 0.6 * np.clip(fbm(p, 12, 3, 8), 0, 1)))
        return fn
    slope = math.atan2(HALF, TOP - LOW)
    for s in (-1, 1):
        n = np.array((s * math.cos(slope), math.sin(slope), 0))
        def wall(u, v, s=s, n=n):
            z = Z0 + (Z1 - Z0) * u
            sag = 0.035 * math.sin(math.pi * v) * (0.55 + 0.45 * math.sin(math.pi * u)) - 0.010 * math.sin(u * math.tau * 2) * v
            y = TOP - (TOP - LOW) * v + (0.025 * math.cos(u * math.tau * 2) - 0.02) * v ** 3
            return np.array((s * HALF * v, y, z)) - n * sag, n * 1.0
        tent(sheet(wall, 26, 34, 0.012), shade(orange))
        def fly(u, v, s=s, n=n):
            z = Z0 - 0.05 + (Z1 - Z0 + 0.12) * u
            w = v * (0.42 + 0.035 * math.cos(u * math.tau * 3))
            sag = 0.035 * math.sin(math.pi * w) - 0.028
            return np.array((s * HALF * w, TOP - (TOP - LOW) * w, z)) - n * sag, n
        tent(sheet(fly, 26, 14, 0.010), shade(teal))
        # Flaps, rolled back and tied.
        roll = [(s * (0.05 + (HALF - 0.05) * t), TOP - 0.10 - (TOP - LOW - 0.14) * t, Z1 + 0.012) for t in (0.12, 0.35, 0.6, 0.8, 0.96)]
        tent(cable(roll, [0.02, 0.034, 0.04, 0.036, 0.022], 12, 6), shade(orange))
        for t in (0.38, 0.72):
            q = np.array((s * (0.05 + (HALF - 0.05) * t), TOP - 0.10 - (TOP - LOW - 0.14) * t, Z1 + 0.012))
            tent(L.lathe('tie', [(-0.012, 0.043), (0.012, 0.043)], tuple(q), 'y', 14, rot=(0, 0, s * slope)), black, 'rubber')
        # Poles cross at the peak; guy lines end in pegs that came with the ground.
        for z in (Z0 - 0.012, Z1 + 0.02):
            tent(cable([(s * (HALF + 0.012), LOW - 0.03, z), (s * 0.02, TOP - 0.03, z), (-s * 0.055, TOP + 0.10, z)], 0.0115, 8, 3), pole, 'metal')
        for z, dz in ((Z1, 0.10), (Z0, -0.12)):
            at = np.array((s * HALF * 0.86, LOW + 0.22, z))
            end = at + np.array((s * 0.10, -0.40, dz))
            tent(cable([tuple(at), tuple(at + np.array((s * 0.075, -0.17, dz * 0.7))), tuple(end)], 0.0045, 5), 0xe9e7df, 'cloth')
            tent(cable([tuple(end + np.array((0.012, 0.035, 0))), tuple(end), tuple(end - np.array((0, 0.12, 0)))], [0.007, 0.007, 0.002], 7, 3), pole, 'metal')
            f = Field(); f.add(E, tuple(end - np.array((0, 0.085, 0))), (0.032, 0.024, 0.03)); f.push(lambda p: -0.01 * noise(p, 45, 2))
            tent(K.sculpt(f, tuple(end - np.array((0.06, 0.14, 0.06))), tuple(end + np.array((0.06, -0.03, 0.06))), 0.006, 200), 0x4a3524, 'bark')
    back = lambda u, v: (np.array(((u - 0.5) * 2 * HALF * v, TOP - (TOP - LOW) * v, Z0 + 0.006 + 0.02 * math.sin(math.pi * u) * v)), np.array((0, 0, -1.0)))
    tent(sheet(back, 26, 30, 0.012), shade(0xc65f16))
    tent(K.refine(L.panel('vent', [(-0.13, 1.28), (0.13, 1.28), (0.0, 1.62)], 0.012, bevel=0.003, centre=(0, 0, Z0 - 0.014)), 0.05), 0x2a2c30, 'cloth')
    # Pine boughs: camouflage, technically.
    rng = np.random.default_rng(8)
    for s, y, z in ((-1, 1.55, 0.16), (1, 1.62, -0.10), (-1, 1.16, -0.16), (1, 1.12, 0.14), (-1, 0.83, 0.12), (1, 0.80, -0.22)):
        w = (TOP - y) / (TOP - LOW)
        base = np.array((s * HALF * w, y, z)) + 0.02 * np.array((s * math.cos(slope), math.sin(slope), 0))
        d = np.array((s * 0.10, -0.24, rng.uniform(-0.09, 0.09)))
        tent(cable([tuple(base), tuple(base + d * 0.5 + np.array((s * 0.018, 0, 0))), tuple(base + d)], [0.0065, 0.005, 0.002], 6), 0x4a3524, 'wood')
        for i in range(13):
            q = base + d * (0.08 + i / 13 * 0.95) + np.array((s * 0.014, 0, 0))
            for e in (-1, 1):
                tip = q + np.array((s * 0.03, -0.055, e * (0.085 - i * 0.0045)))
                tent(cable([tuple(q), tuple((q + tip) / 2 + np.array((s * 0.012, 0.008, 0))), tuple(tip)], [0.007, 0.008, 0.001], 4, 2, flat=0.4), 0x3f6b2c if (i + e) % 3 else 0x57853a, 'cloth')

    # Hung about it: a lit lantern, a pan, a mug, and the sign.
    tent(cable([(-0.455, 1.10, Z1 + 0.03), (-0.47, 1.06, Z1 + 0.07), (-0.47, 1.00, Z1 + 0.07)], 0.006, 6), black, 'metal')
    at = (-0.47, 0.86, Z1 + 0.07)
    tent(L.lathe('base', [(0, 0.048), (0.012, 0.052), (0.035, 0.046), (0.04, 0.03)], at, 'y', 20), 0xa3222e, 'paint')
    tent(L.lathe('flame', [(0.038, 0.03), (0.06, 0.037), (0.09, 0.034), (0.10, 0.026)], at, 'y', 20), 0xffc65a, 'glow')
    tent(L.lathe('cap', [(0.10, 0.044), (0.112, 0.044), (0.13, 0.026), (0.14, 0.012), (0.142, 0.0)], at, 'y', 20), 0xa3222e, 'paint')
    for i in range(4):
        t = math.tau * (i + 0.5) / 4
        tent(L.tube('wire', (at[0] + math.cos(t) * 0.041, at[1] + 0.035, at[2] + math.sin(t) * 0.041), (at[0] + math.cos(t) * 0.041, at[1] + 0.105, at[2] + math.sin(t) * 0.041), 0.003, 6), black, 'metal')
    sign = lambda o, c, fin: tent(L.place(o, (0.52, 0.76, Z1 + 0.05), (0, 0, -0.10)), c, fin)
    sign(L.box('board', (0.25, 0.15, 0.018), (0, 0, 0), bevel=0.006), 0xb08a58, 'wood')
    sign(K.text('AFK', 0.105, 0.008, (0, -0.002, 0.012)), 0x9a1f22, 'paint')
    for e in (-1, 1):
        sign(cable([(e * 0.10, 0.07, 0.0), (e * 0.055, 0.15, -0.015), (e * 0.01, 0.22, -0.03)], 0.0042, 5, 3), 0xe9e7df, 'cloth')
    pan = lambda o, c, fin='metal': tent(L.place(o, (0.55, 1.02, -0.27), (0, 0, 0.40)), c, fin)
    pan(L.lathe('pan', [(0.03, 0.105), (0.036, 0.112), (0.0, 0.098), (-0.004, 0.0)], (0, -0.12, 0), 'x', 30), 0x2a2c30)
    pan(L.lathe('inside', [(0.028, 0.10), (0.006, 0.09), (0.004, 0.0)], (0, -0.12, 0), 'x', 30), 0x3b3e43)
    pan(cable([(0.02, -0.01, 0), (0.025, 0.08, 0), (0.0, 0.17, 0)], [0.014, 0.012, 0.01], 8, 3, flat=0.6), 0x2a2c30)
    tent(L.lathe('mug', [(0, 0.032), (0.07, 0.036), (0.074, 0.038), (0.07, 0.033), (0.01, 0.028), (0.008, 0.0)], (0.50, 0.60, -0.10), 'y', 20, rot=(0, 0, 0.35)), 0xe9e7df, 'paint')
    f = Field(); f.add(R, (-0.27, 0.62, Z0 - 0.09), (0.27, 0.6201, Z0 - 0.09), 0.085, 0.085); f.keep(B, (0, 0.62, Z0 - 0.09), (0.27, 0.12, 0.12), blend=0.01)
    f.push(lambda p: 0.006 * np.sin(np.hypot(p[..., 1] - 0.62, p[..., 2] - Z0 + 0.09) * 240) * (np.abs(p[..., 0]) > 0.24))
    tent(sculpt(f, (-0.33, 0.51, Z0 - 0.2), (0.33, 0.73, Z0 + 0.01), 0.0085, 1100), 0x3a6ea5, 'rubber')
    for e in (-1, 1):
        tent(L.ring('mattie', (e * 0.16, 0.62, Z0 - 0.09), (0.088, 0.088), 0.022, 0.006, axis='x', segments=20), black, 'cloth')

    # The occupant: beanie, beard, headlamp, checked shirt, and no intention of coming out.
    skin = 0xb98a6c
    f = Field()
    f.add(E, (0, 1.655, 0.0), (0.098, 0.125, 0.108)); f.add(E, (0, 1.65, 0.10), (0.016, 0.026, 0.024), blend=0.018); f.add(R, (0, 1.6, -0.01), (0, 1.47, -0.01), 0.055, 0.062, blend=0.03)
    m.put(sculpt(f, (-0.13, 1.45, -0.13), (0.13, 1.79, 0.14), 0.007, 1100), skin, 'skin', ['head', 'chest'])
    f = Field(); f.add(E, (0, 1.585, 0.05), (0.088, 0.085, 0.075)); f.add(E, (0, 1.53, 0.075), (0.055, 0.07, 0.045), blend=0.03); f.cut(E, (0, 1.665, 0.11), (0.075, 0.045, 0.07), blend=0.01)
    f.push(lambda p: -0.010 * np.abs(noise(p, (60, 16, 60), 3)))
    m.put(sculpt(f, (-0.12, 1.44, -0.05), (0.12, 1.69, 0.16), 0.0062, 1300), lambda p: mix(0x7a4a26, 0x4a2a16, np.clip(0.4 + noise(p, (60, 14, 60), 3), 0, 1)), 'fur', 'head')
    for s in (-1, 1):
        m.put(K.ball((s * 0.036, 1.682, 0.089), (0.0165, 0.012, 0.012), 12), 0xf4f1e8, 'mask', 'head')
        m.put(K.ball((s * 0.036, 1.681, 0.099), 0.0062, 8), 0x14161a, 'mask', 'head')
    f = Field(); f.add(E, (0, 1.745, -0.012), (0.118, 0.105, 0.124)); f.add(K.torus, (0, 1.725, -0.005), (0, 1, 0.08), 0.104, 0.024, blend=0.01); f.cut(B, (0, 1.6, 0), (0.3, 0.1, 0.3), blend=0.006)
    f.push(lambda p: -0.0035 * np.abs(np.sin(np.arctan2(p[..., 0], p[..., 2]) * 26)))
    m.put(sculpt(f, (-0.16, 1.68, -0.16), (0.16, 1.87, 0.15), 0.006, 1800), 0x9a1f22, 'cloth', 'head')
    m.put(L.box('lampbox', (0.052, 0.036, 0.03), (0, 1.742, 0.125), bevel=0.008), black, 'polymer', 'head')
    m.put(L.lathe('lamp', [(0, 0.0165), (0.008, 0.012), (0.01, 0.0)], (0, 1.742, 0.139), 'z', 18), 0xfff6d8, 'glow', 'head')
    def check(p):
        a_ = (np.floor(p[:, 1] * 22) % 2 == 0).astype(float) + (np.floor((p[:, 0] + p[:, 2]) * 22) % 2 == 0).astype(float)
        return mix(0x8f1f22, 0x1d1c1f, a_ * 0.42)
    f = Field(); f.add(E, (0, 1.25, 0), (0.145, 0.19, 0.105)); f.add(E, (0, 1.0, 0), (0.135, 0.14, 0.105), blend=0.06)
    for s in (-1, 1): f.add(E, (s * 0.12, 1.385, 0), (0.075, 0.065, 0.07), blend=0.04)
    f.push(cloth(0.005, (9, 6, 9), 3))
    m.put(sculpt(f, (-0.24, 0.84, -0.16), (0.24, 1.5, 0.16), 0.0065, 3600), check, 'cloth', K.TRUNK)
    K.sleeves(m, check, (0.066, 0.056, 0.054, 0.045), seed=6, tris=1900)
    f = Field(); f.add(E, (0, 0.92, 0), (0.135, 0.09, 0.105))
    for s in (-1, 1): f.limb([(s * 0.075, 0.87, 0), (s * HX, 0.62, 0.01), (s * HX, 0.42, 0.012), (s * HX, 0.24, 0.0)], [0.08, 0.075, 0.066, 0.06], blend=0.03)
    f.push(cloth(0.006, (10, 6, 10), 9))
    m.put(sculpt(f, (-0.25, 0.17, -0.16), (0.25, 1.0, 0.16), 0.0075, 1900), 0x6b6244, 'cloth', K.LEGS)
    for s, side in ((-1, 'L'), (1, 'R')):
        m.put(L.lathe('sock', [(-0.06, 0.056), (0.0, 0.06), (0.03, 0.066), (0.042, 0.06), (0.03, 0.052)], (s * HX, 0.235, -0.008), 'y', 20), 0xd9d3c2, 'cloth', f'shin{side}')
        m.put(L.ring('stripe', (s * HX, 0.255, -0.008), (0.0635, 0.0635), 0.014, 0.002, segments=20), 0x9a1f22, 'cloth', f'shin{side}')
    K.boots(m, 0x6b4424, sole=0x2a2622, height=0.2, length=0.29, width=0.055)
    f = Field(); f.add(K.torus, (0, 1.475, 0.0), (0, 1, 0.18), 0.082, 0.036); f.add(E, (0.05, 1.42, 0.10), (0.04, 0.09, 0.026), blend=0.03); f.push(cloth(0.007, 15, 12))
    m.put(sculpt(f, (-0.15, 1.3, -0.15), (0.15, 1.56, 0.17), 0.0065, 1300), 0xd9b23a, 'cloth', 'chest')
    K.gloves(m, 0x3b3e43, 'cloth')
    m.put(L.ring('band', (-SX, 1.2, 0), (0.074, 0.074), 0.045, 0.006, segments=18), 0xa3222e, 'cloth', 'upperL')
    return m


# ------------------------------------------------------------------ B: the spotter

def b():
    bones = L.humanoid_bones(W_)
    for side, s in (('L', -1), ('R', 1)):
        bones += [(f'brace{side}', 'torso', (s * 0.13, 0.30, -0.19)), (f'braceFoot{side}', f'brace{side}', (s * 0.30, -0.48, -0.17))]
    m = Model('sniper-b', bones)
    snow, slate, black, steel, amber = 0xd5d8d6, 0x59636b, 0x1c1e22, 0x9aa1a8, 0xffa21f
    def camo(p):
        # Snow camouflage in small torn flecks, white kept in charge.
        k = fbm(p, (26, 38, 26), 2, 5) + 0.35 * fbm(p, 8, 2, 11)
        c = mix(snow, 0x98a3a8, (k > 0.20) * 1.0)
        return mix(c, slate, (k > 0.52) * 1.0)

    f = Field()
    f.add(E, (0, 1.27, 0), (0.138, 0.17, 0.105)); f.add(E, (0, 1.03, 0), (0.098, 0.15, 0.082), blend=0.06); f.add(E, (0, 0.92, 0), (0.12, 0.08, 0.098), blend=0.04)
    for s in (-1, 1): f.add(E, (s * 0.12, 1.385, 0), (0.068, 0.06, 0.064), blend=0.04)
    f.push(cloth(0.004, (10, 7, 10), 3))
    m.put(sculpt(f, (-0.24, 0.8, -0.15), (0.24, 1.48, 0.15), 0.0065, 6000), camo, 'cloth', K.TRUNK, crisp=True)
    K.sleeves(m, camo, (0.06, 0.049, 0.048, 0.04), seed=6, tris=2200, cuts=[((0, 0, 0), (0, 0, 1))])
    f = Field(); f.add(E, (0, 0.92, 0), (0.125, 0.085, 0.10))
    for s in (-1, 1): f.limb([(s * 0.07, 0.87, 0), (s * HX, 0.62, 0.01), (s * HX, 0.42, 0.012), (s * HX, 0.24, 0.0), (s * HX, 0.12, 0)], [0.075, 0.069, 0.058, 0.055, 0.044], blend=0.03)
    f.push(cloth(0.004, (10, 6, 10), 9))
    m.put(sculpt(f, (-0.23, 0.07, -0.15), (0.23, 1.0, 0.15), 0.007, 5200), camo, 'cloth', K.LEGS, crisp=True)
    K.boots(m, 0x2a2d32, height=0.2, length=0.28, width=0.05)
    for s, side in ((-1, 'L'), (1, 'R')):
        m.put(L.curved_panel('knee', 0.10, 0.13, 0.014, 0.075, centre=(s * HX, 0.43, 0.086), bevel=0.005), black, 'polymer', f'shin{side}')

    # One big lens where a face should be, in a hood of its own.
    f = Field(); f.add(E, (0, 1.665, -0.01), (0.118, 0.14, 0.125)); f.add(R, (0, 1.6, -0.02), (0, 1.46, -0.01), 0.085, 0.10, blend=0.04)
    f.add(E, (0, 1.80, -0.11), (0.05, 0.045, 0.09), blend=0.05)
    f.push(cloth(0.004, 11, 4)); f.cut(E, (0, 1.665, 0.13), (0.10, 0.105, 0.075), blend=0.012)
    m.put(sculpt(f, (-0.17, 1.42, -0.24), (0.17, 1.86, 0.14), 0.007, 3400), camo, 'cloth', ['head', 'chest'], crisp=True)
    lens = lambda pts, c, fin, at=(0, 1.667, 0.05), seg=40: m.put(L.lathe('lens', pts, at, 'z', seg), c, fin, 'head')
    lens([(0, 0.10), (0.05, 0.102), (0.06, 0.094)], black, 'polymer')
    lens([(0.05, 0.088), (0.10, 0.088), (0.108, 0.094), (0.15, 0.094), (0.158, 0.088), (0.158, 0.077), (0.12, 0.072)], slate, 'steel')
    for i in range(20):
        t = math.tau * i / 20
        m.put(L.box('knurl', (0.009, 0.012, 0.034), (math.cos(t) * 0.095, 1.667 + math.sin(t) * 0.095, 0.05 + 0.129), rot=(0, 0, t), bevel=0.002, segments=1), black, 'steel', 'head')
    lens([(0.118, 0.074), (0.134, 0.062), (0.143, 0.035), (0.146, 0.0)], amber, 'glow')
    lens([(0.146, 0.030), (0.150, 0.026), (0.151, 0.0)], 0x2a1204, 'mask', seg=28)
    m.put(L.box('glint', (0.020, 0.008, 0.004), (-0.028, 1.70, 0.194), rot=(0, 0, 0.7), bevel=0.002), 0xfff6e0, 'glow', 'head')
    for x, y, r in ((0.115, 1.735, 0.022), (0.128, 1.685, 0.015)):
        lens([(0, r * 1.15), (0.09, r * 1.15), (0.095, r * 0.95), (0.085, r * 0.9)], black, 'polymer', (x, y, 0.02), 18)
        lens([(0.086, r * 0.9), (0.092, 0.0)], 0xff3a20, 'glow', (x, y, 0.02), 16)
    m.put(L.box('ridge', (0.05, 0.03, 0.12), (0, 1.79, 0.06), rot=(0.12, 0, 0), bevel=0.009), slate, 'steel', 'head')

    # A short ragged mantle, a harness, a data slate on the forearm.
    f = Field()
    def mantle(p):
        ang = np.arctan2(p[..., 0], p[..., 2])
        t = np.clip((1.50 - p[..., 1]) / 0.32, 0, 1)
        rx, rz = 0.13 + 0.155 * t ** 0.7, 0.115 + 0.055 * t ** 0.7
        r = np.hypot(p[..., 0] / rx, p[..., 2] / rz)
        shell = (np.abs(r - 1) * 0.13) - 0.007
        hem = 1.19 + 0.035 * np.sin(ang * 6 + 0.5) + 0.02 * np.sin(ang * 15) + 0.10 * np.clip(np.cos(ang), 0, 1) ** 2
        return np.maximum(np.maximum(shell, p[..., 1] - 1.50), hem - p[..., 1]) * 0.8
    f.add(mantle); f.push(cloth(0.005, (11, 6, 11), 7))
    m.put(sculpt(f, (-0.34, 1.08, -0.24), (0.34, 1.54, 0.24), 0.0072, 4600), camo, 'cloth', ['chest', 'upperL', 'upperR'], crisp=True)
    m.put(L.ring('belt', (0, 0.975, 0), (0.118, 0.10), 0.05, 0.011, segments=28), black, 'cloth', 'hips')
    for an in (-0.8, -0.3, 0.35, 0.85):
        m.put(L.box('pouch', (0.055, 0.085, 0.045), (math.sin(an) * 0.145, 0.955, math.cos(an) * 0.128), rot=(0, an, 0), bevel=0.01), slate, 'cloth', 'hips')
    m.put(L.box('slate', (0.022, 0.13, 0.085), (-SX - 0.056, 0.97, 0.0), bevel=0.007), black, 'polymer', 'foreL')
    m.put(L.box('screen', (0.006, 0.105, 0.064), (-SX - 0.067, 0.97, 0.0), bevel=0.002), 0x3affc0, 'glow', 'foreL')

    # The pack: drums for the legs, a mast with a turning eye.
    m.put(hull(block(-0.13, 0.13, 1.06, 1.38, -0.21, -0.12) + [(-0.09, 1.42, -0.18), (0.09, 1.42, -0.18), (-0.10, 1.03, -0.17), (0.10, 1.03, -0.17)], 0.012), slate, 'paint', 'torso')
    m.put(L.box('cell', (0.10, 0.17, 0.03), (0, 1.22, -0.222), bevel=0.008), black, 'polymer', 'torso')
    for i in range(3):
        m.put(L.box('led', (0.06, 0.010, 0.006), (0, 1.17 + i * 0.045, -0.239), bevel=0.002), amber, 'glow', 'torso')
    mast = [(0.085, 1.38, -0.17), (0.085, 1.70, -0.18), (0.085, 1.98, -0.18)]
    m.put(L.tube('mast0', mast[0], mast[1], 0.016, 14), steel, 'metal', 'torso')
    m.put(L.tube('mast1', mast[1], mast[2], 0.0105, 12), 0xc9ced2, 'metal', 'torso')
    m.put(L.ring('collar', mast[1], (0.017, 0.017), 0.03, 0.007, segments=16), black, 'metal', 'torso')
    m.put(L.box('head', (0.085, 0.055, 0.075), (0.085, 2.0, -0.175), bevel=0.012), snow, 'paint', 'torso')
    m.put(L.lathe('eye', [(0, 0.02), (0.01, 0.019), (0.014, 0.0)], (0.07, 2.0, -0.137), 'z', 18), amber, 'glow', 'torso')
    m.put(L.lathe('eye2', [(0, 0.010), (0.008, 0.009), (0.01, 0.0)], (0.108, 2.0, -0.137), 'z', 14), 0xff3a20, 'glow', 'torso')
    m.put(cable([(0.05, 1.99, -0.21), (0.03, 2.10, -0.23), (0.028, 2.20, -0.24)], [0.004, 0.003, 0.002], 5), black, 'metal', 'torso')

    # Bracing legs, out behind like a gun carriage's trails.
    for s, side in ((-1, 'L'), (1, 'R')):
        hip, knee = np.array(m.at[f'brace{side}']), np.array(m.at[f'braceFoot{side}'])
        foot = np.array((knee[0] + s * 0.11, 0.0, knee[2] - 0.16))
        m.put(L.tube('drum', tuple(hip + np.array((-s * 0.02, 0, 0))), tuple(hip + np.array((s * 0.05, 0, 0))), 0.048, 24), black, 'steel', f'brace{side}')
        d = knee - hip
        for e in (-1, 1):
            o_ = np.array((0, 0, e * 0.026))
            m.put(L.tube('beam', tuple(hip + o_ + np.array((s * 0.03, 0, 0))), tuple(knee + o_), 0.016, 12), slate, 'paint', f'brace{side}')
        for t in (0.3, 0.6):
            m.put(L.box('web', (0.02, 0.02, 0.065), tuple(hip + d * t + np.array((s * 0.02, 0, 0))), bevel=0.004), slate, 'paint', f'brace{side}')
        m.put(L.tube('piston', tuple(hip + d * 0.2 + np.array((0, 0.045, 0))), tuple(hip + d * 0.8 + np.array((0, 0.045, 0))), 0.011, 10), 0xc9ced2, 'metal', f'brace{side}')
        m.put(L.tube('joint', tuple(knee - np.array((0, 0, 0.045))), tuple(knee + np.array((0, 0, 0.045))), 0.032, 18), amber if False else 0xd9a21c, 'paint', f'braceFoot{side}')
        shaft = foot - knee
        m.put(L.tube('outer', tuple(knee), tuple(knee + shaft * 0.62), 0.022, 14), slate, 'paint', f'braceFoot{side}')
        m.put(L.tube('inner', tuple(knee + shaft * 0.6), tuple(knee + shaft * 0.94), 0.014, 12), 0xc9ced2, 'metal', f'braceFoot{side}')
        m.put(L.lathe('pad', [(0.0, 0.062), (0.012, 0.064), (0.03, 0.04), (0.05, 0.022)], tuple(foot), 'y', 24), black, 'steel', f'braceFoot{side}')
        for i in range(3):
            t = math.tau * i / 3 + 0.4
            m.put(cable([tuple(foot + np.array((math.cos(t) * 0.05, 0.02, math.sin(t) * 0.05))), tuple(foot + np.array((math.cos(t) * 0.09, 0.012, math.sin(t) * 0.09))), tuple(foot + np.array((math.cos(t) * 0.105, 0.0, math.sin(t) * 0.105)))], [0.011, 0.009, 0.002], 7, 3), steel, 'metal', f'braceFoot{side}')
    K.gloves(m, black)
    m.put(L.ring('band', (-SX - 0.004, 1.13, 0), (0.06, 0.06), 0.045, 0.007, segments=18), 0xa3222e, 'cloth', 'upperL')
    return m


# ------------------------------------------------------------------ C: the rooted

def c():
    m = Model('sniper-c', L.humanoid_bones(W_), sigma=0.025)
    dark, light, moss, raw = 0x4a3a2c, 0x8a7458, 0x66802c, 0x7a1c20
    grain = lambda p, seed=4: np.abs(noise(p, (34, 5, 34), seed))

    def bark(p):
        g = np.clip(grain(p) * 1.8, 0, 1)
        c_ = mix(0x241a14, mix(dark, light, np.clip(0.5 + fbm(p, 6, 3, 2), 0, 1)), g)
        up = K.smooth01(0.9, 1.5, p[:, 1]) + K.smooth01(0.4, 0.05, p[:, 1])
        return mix(c_, moss, np.clip(fbm(p, 8, 3, 15) * 1.7 - 0.25, 0, 0.9) * np.clip(up + 0.25, 0, 1))
    rough = lambda p: -0.013 * grain(p) - 0.006 * fbm(p, 17, 2, 9)

    # A trunk that used to be a torso, twisted, hollow at the ribs.
    f = Field()
    f.limb([(0, 0.86, 0.0), (0.012, 1.02, 0.012), (-0.008, 1.2, 0.0), (0, 1.38, -0.02)], [0.115, 0.092, 0.115, 0.12], blend=0.04)
    for s in (-1, 1):
        f.limb([(s * 0.04, 1.40, -0.01), (s * 0.13, 1.425, 0), (s * SX, 1.37, 0)], [0.09, 0.075, 0.06], blend=0.05)
        f.limb([(s * 0.10, 0.93, 0.02), (s * 0.13, 1.12, 0.05), (s * 0.05, 1.33, 0.085), (-s * 0.02, 1.45, 0.06)], [0.032, 0.03, 0.03, 0.026], blend=0.025)
    f.limb([(0, 1.42, -0.02), (0.012, 1.50, 0.005), (0, 1.58, 0.02)], [0.085, 0.066, 0.075], blend=0.04)
    f.cut(E, (0.0, 1.2, 0.115), (0.055, 0.115, 0.06), blend=0.02)
    f.push(rough)
    m.put(sculpt(f, (-0.32, 0.72, -0.18), (0.32, 1.66, 0.2), 0.0068, 6500), bark, 'bark', K.TRUNK + ['head'])
    m.put(K.ball((0, 1.2, 0.055), (0.038, 0.085, 0.02), 14), 0xffa21f, 'glow', 'chest')
    for y in (1.13, 1.2, 1.27):
        m.put(cable([(-0.062, y + 0.012, 0.085), (0, y - 0.008, 0.10), (0.062, y + 0.008, 0.085)], [0.011, 0.007, 0.011], 7), bark, 'bark', 'chest')

    # The eye. Bark lids round it, never closing.
    c0 = np.array((0, 1.665, 0.035))
    f = Field()
    f.add(E, tuple(c0 + np.array((0, 0, -0.03))), (0.142, 0.145, 0.13))
    f.cut(E, tuple(c0 + np.array((0, 0.0, 0.085))), (0.115, 0.09, 0.10), blend=0.02)
    f.cut(E, tuple(c0), (0.112, 0.112, 0.112), blend=0.004)
    for i in range(11):
        t = math.pi * (0.06 + 0.088 * i)
        d = np.array((math.cos(t), math.sin(t), 0))
        q = c0 + d * np.array((0.118, 0.098, 0)) + np.array((0, 0, 0.075))
        f.limb([tuple(q - d * 0.012), tuple(q + d * 0.03 + np.array((0, 0, 0.03))), tuple(q + d * 0.055 + np.array((0, 0.0, 0.075)))], [0.018, 0.012, 0.003], blend=0.014)
    f.push(rough)
    m.put(sculpt(f, (-0.24, 1.46, -0.17), (0.24, 1.90, 0.24), 0.0062, 5600), bark, 'bark', 'head')
    def eye(p):
        d = p - c0
        r = np.hypot(d[:, 0], d[:, 1])
        ang = np.arctan2(d[:, 1], d[:, 0])
        c_ = mix(0xe9dfc6, 0xb0301f, np.clip(ridges(p, 30, 5) * 1.2, 0, 1) * K.smooth01(0.05, 0.10, r))
        return mix(c_, 0x9a2a1e, K.smooth01(0.082, 0.11, r) * 0.85)
    m.put(K.ball(tuple(c0), 0.108, 48), eye, 'wet', 'head', wear=0)
    iris = lambda pts, c_, fin: m.put(L.lathe('iris', pts, tuple(c0), 'z', 40), c_, fin, 'head')
    iris([(0.094, 0.057), (0.0995, 0.056), (0.1075, 0.036), (0.108, 0.0)], lambda p: mix(0xffb52a, 0xd8480f, np.clip(np.hypot(p[:, 0] - c0[0], p[:, 1] - c0[1]) / 0.056, 0, 1) ** 1.5), 'glow')
    m.put(K.ball(tuple(c0 + np.array((0, 0, 0.105))), (0.0125, 0.034, 0.007), 18), 0x0b0706, 'wet', 'head')
    m.put(K.ball(tuple(c0 + np.array((-0.026, 0.028, 0.105))), 0.006, 10), 0xffffff, 'glow', 'head')

    # Antlers of dead wood, moss hanging off them.
    rng = np.random.default_rng(3)
    def branch(root, d, r, depth, bone='head'):
        d = np.array(d, float)
        mid = root + d * 0.5 + rng.normal(0, 0.016, 3)
        tip = root + d + rng.normal(0, 0.012, 3)
        m.put(cable([tuple(root), tuple(mid), tuple(tip)], [r, r * 0.72, r * (0.42 if depth else 0.08)], 8 if depth > 1 else 6, 4), bark, 'bark', bone)
        if depth:
            for k in range(2):
                side = d[[2, 1, 0]] * np.array((rng.uniform(0.5, 1.1) * (1 if k else -1), 0.55, rng.uniform(-0.8, 0.8)))
                branch(mid + (tip - mid) * rng.uniform(0.35, 0.95), d * rng.uniform(0.45, 0.62) + side * 0.35, r * 0.52, depth - 1, bone)
        elif rng.random() < 0.5:
            m.put(K.ball(tuple(tip), (0.016, 0.006, 0.014), 6), 0x7d8f35, 'cloth', bone)
    branch(np.array((-0.075, 1.76, -0.02)), (-0.15, 0.17, -0.02), 0.028, 2)
    branch(np.array((0.08, 1.77, -0.03)), (0.12, 0.20, -0.05), 0.026, 2)
    branch(np.array((0.0, 1.79, -0.06)), (0.0, 0.16, -0.11), 0.02, 1)
    branch(np.array((-0.17, 1.43, -0.04)), (-0.12, 0.17, -0.08), 0.026, 2, 'chest')
    branch(np.array((0.14, 1.44, -0.05)), (0.05, 0.15, -0.13), 0.022, 1, 'chest')
    for x, y, z, n in ((-0.2, 1.87, -0.03, 0.17), (0.17, 1.9, -0.06, 0.15), (-0.26, 1.55, -0.09, 0.2), (-0.13, 1.38, 0.05, 0.13), (0.15, 1.37, 0.05, 0.16), (0.05, 1.34, -0.1, 0.22)):
        for k in range(4):
            q = np.array((x + (k - 1.5) * 0.016, y, z + 0.01 * (k % 2)))
            m.put(cable([tuple(q), tuple(q + np.array((0.006, -n * 0.5, 0.012))), tuple(q + np.array((-0.004, -n * (0.8 + 0.1 * k), 0.004)))], [0.008, 0.0065, 0.001], 5, 3), lambda p: mix(moss, 0x3f4a1e, np.clip(0.4 + noise(p, 30), 0, 1)), 'fur', 'chest' if y < 1.5 else 'head')
    # Shelf fungus and toadstools.
    for x, y, z, r, yaw in ((-0.10, 1.05, 0.03, 0.045, -0.9), (-0.115, 0.99, 0.0, 0.034, -1.2), (0.115, 1.27, -0.05, 0.05, 2.0), (0.10, 0.62, 0.05, 0.03, 0.8)):
        m.put(L.lathe('shelf', [(-0.012, 0.0), (-0.010, r * 0.9), (0.0, r), (0.010, r * 0.7), (0.014, 0.0)], (x, y, z), 'y', 18, scale=(1, 0.8)), lambda p, x=x, z=z, r=r: mix(0xc7702c, 0xf0dcae, np.clip(np.hypot(p[:, 0] - x, p[:, 2] - z) / r, 0, 1) ** 3), 'skin', 'torso' if y > 0.8 else 'thighR')
    for x, z, h in ((-0.17, 0.10, 0.07), (-0.205, 0.075, 0.05), (0.19, -0.05, 0.06)):
        side = 'L' if x < 0 else 'R'
        m.put(L.tube('stem', (x, 0.02, z), (x, h, z), 0.007, 8), 0xe6dcc4, 'skin', f'foot{side}')
        m.put(L.lathe('capm', [(-0.004, 0.026), (0.004, 0.025), (0.016, 0.014), (0.02, 0.0)], (x, h, z), 'y', 14), 0xa3222e, 'paint', f'foot{side}')

    # Legs: two stumps, split into roots that grip whatever they stand on.
    for s, side in ((-1, 'L'), (1, 'R')):
        x = s * HX
        f = Field()
        f.limb([(s * 0.05, 0.90, 0), (x, 0.66, 0.008), (x, 0.43, 0.014), (x, 0.2, 0.0), (x, 0.05, 0.0)], [0.092, 0.066, 0.05, 0.056, 0.082], blend=0.03)
        f.add(E, (x + s * 0.01, 0.43, 0.035), (0.05, 0.052, 0.046), blend=0.03)
        for i in range(8):
            t = math.tau * i / 8 + 0.3 * s
            n = 0.15 + 0.07 * ((i * 5) % 3) / 2
            if math.cos(t) * s < -0.35:
                n *= 0.55
            d = np.array((math.cos(t), 0, math.sin(t)))
            q = np.array((x, 0, 0))
            f.limb([tuple(q + d * 0.03 + np.array((0, 0.10, 0))), tuple(q + d * n * 0.55 + np.array((0, 0.04, 0))), tuple(q + d * n * 0.85 + np.array((d[2] * 0.03, 0.016, -d[0] * 0.03))), tuple(q + d * n * 1.15 + np.array((d[2] * 0.05, 0.004, -d[0] * 0.05)))], [0.036, 0.024, 0.015, 0.003], blend=0.022)
        f.push(rough)
        m.put(sculpt(f, (x - 0.29, -0.02, -0.29), (x + 0.29, 1.0, 0.29), 0.0072, 4600), bark, 'bark', ['hips', f'thigh{side}', f'shin{side}', f'foot{side}'])
    # Left arm: a long bough with twig fingers.
    f = Field()
    f.limb([(-SX + 0.04, 1.39, 0), (-SX, 1.36, 0), (-SX - 0.01, 1.2, 0), (-SX, 1.06, -0.005), (-SX, 0.90, 0.005), (-SX, 0.74, 0.02)], [0.06, 0.06, 0.042, 0.042, 0.036, 0.034], blend=0.025)
    f.push(rough)
    m.put(sculpt(f, (-SX - 0.11, 0.68, -0.1), (-SX + 0.13, 1.47, 0.1), 0.0062, 2000), bark, 'bark', ['chest', 'upperL', 'foreL'])
    for k in range(5):
        a_ = (k - 2) * 0.026
        q = np.array((-SX, 0.75, 0.02 + a_ * 0.5))
        m.put(cable([tuple(q), tuple(q + np.array((-0.02 + 0.01 * k, -0.09, a_))), tuple(q + np.array((0.0, -0.17, a_ * 1.6))), tuple(q + np.array((0.03, -0.25, a_ * 1.9)))], [0.015, 0.0115, 0.008, 0.001], 6, 4), bark, 'bark', 'foreL')
    # Right arm: grown into the rifle, a spine of thornwood as long as a man.
    fx, fz = SX, 0.02
    f = Field()
    f.limb([(SX - 0.04, 1.39, 0), (SX, 1.36, 0), (SX + 0.01, 1.2, 0), (SX, 1.06, 0.0), (SX, 0.93, 0.012), (SX, 0.78, 0.03), (SX, 0.62, 0.045)], [0.06, 0.06, 0.046, 0.05, 0.066, 0.055, 0.032], blend=0.025)
    f.push(rough)
    m.put(sculpt(f, (SX - 0.14, 0.56, -0.1), (SX + 0.12, 1.47, 0.14), 0.0064, 2600), bark, 'bark', ['chest', 'upperR', 'foreR'])
    axis = lambda y: np.array((fx, y, fz + 0.04))
    gun = lambda o, c_, fin: m.put(o, c_, fin, 'foreR')
    horn = lambda p: mix(0x2a1c14, 0xc9b088, K.smooth01(0.58, 0.08, p[:, 1]) * (0.7 + 0.5 * noise(p, (30, 9, 30), 3)))
    gun(cable([tuple(axis(0.78)), tuple(axis(0.52)), tuple(axis(0.28)), tuple(axis(0.05))], [0.034, 0.026, 0.019, 0.0145], 14, 6), horn, 'bone')
    gun(K.ball(tuple(axis(0.05)), (0.0095, 0.004, 0.0095), 12), 0xff7a1a, 'glow')
    for j, ph in enumerate((0.0, math.pi)):
        pts = [tuple(axis(0.72 - i * 0.042) + np.array((math.cos(ph + i * 0.95), 0, math.sin(ph + i * 0.95))) * (0.036 - i * 0.0013)) for i in range(15)]
        gun(cable(pts, [0.013, 0.010, 0.004], 7, 4), bark, 'bark')
    for i in range(13):
        t, y = i * 2.4, 0.62 - i * 0.040
        d = np.array((math.cos(t), -0.35, math.sin(t)))
        q = axis(y) + d * np.array((0.02, 0, 0.02))
        gun(cable([tuple(q), tuple(q + d * 0.032), tuple(q + d * 0.055 + np.array((0, 0.016, 0)))], [0.0085, 0.005, 0.0005], 6, 3), 0x8f2a20, 'bone')
    # Its sight is a second, smaller eye.
    q = np.array((fx, 0.70, fz + 0.115))
    gun(cable([tuple(axis(0.76)), tuple(q + np.array((0, 0.04, -0.01))), tuple(q)], [0.022, 0.018, 0.024], 9, 4), bark, 'bark')
    gun(K.ball(tuple(q), 0.030, 18), 0xe9dfc6, 'wet')
    gun(K.ball(tuple(q + np.array((0, -0.021, 0.0))), (0.0165, 0.0125, 0.0165), 14), 0xffa21f, 'glow')
    m.put(L.ring('band', (-SX - 0.01, 1.21, 0), (0.05, 0.05), 0.05, 0.007, segments=18), 0xa3222e, 'cloth', 'upperL')
    return m
