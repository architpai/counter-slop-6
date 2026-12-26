"""SAPPER: runs to the crate you hide behind, puts a charge on it and leaves."""

import math

import numpy as np

import kit as K
import parts as P
from kit import B, E, R, Field, L, Model, ball, block, cable, cloth, fbm, hull, mix, noise, ridges, sculpt
from parts import S2, bx, lat, pan, side, spike, tub


def _sticks(m, c, n, bone, rot=(0, 0, 0), size=0.022, tall=0.2, fuse=True, colour=0xb3202a):
    """A bundle of dynamite about `c`."""
    spots = [(0, 0)] + [(math.cos(t) * size * 2.05, math.sin(t) * size * 2.05) for t in np.linspace(0, math.tau, 7)[:-1]]
    for i, (u, v) in enumerate(spots[:n]):
        for o, col, fin in ((lat([(-tall / 2, 0.0), (-tall / 2, size), (tall / 2, size), (tall / 2, 0.0)], (u, 0, v), 'y', 14), lambda p: mix(colour, 0x7d141c, np.clip(fbm(p, 20), 0, 1)), 'cloth'), (lat([(tall / 2 - 0.004, size * 0.8), (tall / 2 + 0.003, size * 0.8), (tall / 2 + 0.003, 0.0)], (u, 0, v), 'y', 12), 0xe0d3b0, 'cloth')):
            L.place(o, (0, 0, 0), rot); L.place(o, c); m.put(o, col, fin, bone)
        if fuse:
            o = cable([(u, tall / 2, v), (u * 1.2, tall / 2 + 0.035, v * 1.2), (u * 0.4, tall / 2 + 0.07, v * 0.4)], 0.004, 5, 3)
            L.place(o, (0, 0, 0), rot); L.place(o, c); m.put(o, 0xd9cfb6, 'cloth', bone)
    for y in S2:
        r_ = size * (3.1 if n > 1 else 1.05)
        o = L.ring('band', (0, y * tall * 0.28, 0), (r_, r_), 0.022, 0.004, segments=20); L.place(o, (0, 0, 0), rot); L.place(o, c); m.put(o, 0x1b1c1e, 'rubber', bone)


# ------------------------------------------------------------------ A: the bomb has been planted

def a():
    m = Model('sapper-a', L.humanoid_bones(1.0))
    orange, dark, clay, black, chrome = 0xd9701c, 0x3a3630, 0xd8c79a, 0x1a1b1e, 0xc8ccd0
    P.trunk(m, orange, 1.0, seed=11)
    K.sleeves(m, orange, (0.079, 0.068, 0.066, 0.056), seed=11)
    P.trousers(m, 0x3f3a33, 1.0, (0.098, 0.092, 0.078, 0.072))
    K.boots(m, 0x2a211a, length=0.29, width=0.057)
    m.put(L.ring('belt', (0, 0.985, 0), (0.172, 0.13), 0.05, 0.012, segments=32), black, 'leather', 'hips')
    # The charge on the chest: clay blocks, a keypad and a readout.
    for i in range(3):
        m.put(bx((0.092, 0.25, 0.055), ((i - 1) * 0.097, 1.245, 0.155 - 0.02 * abs(i - 1)), rot=(-0.03, (i - 1) * 0.22, 0), bev=0.012, seg=3), lambda p: mix(clay, 0xa8925c, np.clip(fbm(p, 16), 0, 1)), 'cloth', 'chest')
        m.put(K.text('C4', 0.045, 0.003, ((i - 1) * 0.099, 1.335, 0.185 - 0.02 * abs(i - 1)), (-0.03, (i - 1) * 0.22, 0)), 0x6a5a34, 'cloth', 'chest')
    for y in (1.165, 1.30):
        m.put(L.strap('tape', [(-0.2, y, 0.02), (-0.155, y, 0.145), (-0.05, y, 0.188), (0.05, y, 0.188), (0.155, y, 0.145), (0.2, y, 0.02)], 0.026, 0.006, None, (0, 0, 1)), black, 'rubber', 'chest')
    m.put(bx((0.15, 0.17, 0.035), (0, 1.215, 0.205), bev=0.01), 0x2b2e33, 'polymer', 'chest')
    m.put(bx((0.12, 0.036, 0.006), (0, 1.27, 0.223), bev=0.002), 0x10180f, 'polymer', 'chest')
    m.put(K.text('*******', 0.04, 0.002, (0, 1.258, 0.227)), 0xff4a2a, 'glow', 'chest')
    for i in range(12):
        m.put(bx((0.026, 0.02, 0.012), ((i % 3 - 1) * 0.036, 1.228 - (i // 3) * 0.026, 0.225), bev=0.003), 0xd8dcdc if i != 11 else 0xb3202a, 'polymer', 'chest')
    m.put(bx((0.11, 0.055, 0.003), (0.015, 1.105, 0.205), rot=(-0.06, 0, 0.09), bev=0), 0xf2e25a, 'cloth', 'chest')
    m.put(K.text('7355608', 0.028, 0.002, (0.015, 1.105, 0.2075), (-0.06, 0, 0.09)), 0x1b1c20, 'cloth', 'chest')
    for i, col in enumerate((0xc4202c, 0x2f7fd8, 0xe8c04a, 0x3aa04a)):
        s = -1 if i % 2 else 1
        m.put(cable([(s * 0.06, 1.28 + 0.01 * i, 0.215), (s * (0.13 + 0.015 * i), 1.38, 0.20), (s * 0.11, 1.475, 0.10), (s * (0.05 + 0.01 * i), 1.545, 0.05)], 0.0055, 6), col, 'rubber', 'chest')

    # An alarm clock where the head was.
    m.put(tub((0, 1.45, 0), (0, 1.55, 0), 0.045, 14), chrome, 'metal', ['head', 'chest'])
    f = Field(); f.add(K.torus, (0, 1.475, 0.0), (0, 1, 0.12), 0.082, 0.032); f.push(cloth(0.006, 15, 12))
    m.put(sculpt(f, (-0.14, 1.42, -0.14), (0.14, 1.54, 0.14), 0.0068, 800), P.HOSTILE, 'cloth', 'chest')
    c = (0, 1.70, 0.0)
    h = lambda o, col, fin='metal': m.put(o, col, fin, 'head')
    h(lat([(-0.065, 0.0), (-0.065, 0.135), (-0.05, 0.152), (0.055, 0.152), (0.07, 0.158), (0.078, 0.15), (0.066, 0.138)], c, 'z', 44), P.worn(0xc4342c, 0xc8ccd0, 0.35, 18), 'paint')
    h(lat([(0.066, 0.139), (0.07, 0.10), (0.071, 0.0)], c, 'z', 40), 0xf2ecd8, 'polymer')
    for i in range(12):
        t = math.tau * i / 12
        h(bx((0.008 if i % 3 else 0.013, 0.02 if i % 3 else 0.03, 0.003), (math.sin(t) * 0.12, c[1] + math.cos(t) * 0.12, 0.074), rot=(0, 0, -t), bev=0), black, 'polymer')
    # The digital face over the old one: 00:40, and two eyes made of hands.
    h(bx((0.19, 0.078, 0.02), (0, 1.655, 0.075), bev=0.007), black, 'polymer')
    h(K.text('0:40', 0.085, 0.003, (0, 1.653, 0.087)), 0xff3a1c, 'glow')
    for s in S2:
        h(ball((s * 0.052, 1.752, 0.07), (0.034, 0.036, 0.014), 18), 0xfffdf4, 'mask')
        h(ball((s * 0.046, 1.750, 0.084), (0.012, 0.013, 0.005), 12), black, 'mask')
        h(bx((0.07, 0.011, 0.006), (s * 0.056, 1.797, 0.08), rot=(0, 0, s * 0.38), bev=0.003), black, 'polymer')
        h(P.dome((s * 0.105, 1.845, 0), 0.07, 0.055, 24, rot=(0, 0, -s * 0.62)), 0xd9b04a, 'metal')
        h(tub((s * 0.075, 1.815, 0), (s * 0.105, 1.86, 0), 0.012, 8), chrome)
        h(tub((s * 0.08, 1.58, -0.02), (s * 0.12, 1.53, -0.02), 0.012, 8), chrome)
        h(ball((s * 0.045, 1.905, 0), (0.021, 0.018, 0.018), 10), chrome)
    h(cable([(-0.045, 1.905, 0), (0, 1.88, 0), (0.045, 1.905, 0)], 0.007, 7), chrome)
    h(tub((0, 1.85, 0), (0, 1.89, 0), 0.009, 8), chrome)
    h(cable([(-0.105, 1.905, -0.01), (-0.08, 1.985, -0.01), (0, 2.01, -0.01), (0.08, 1.985, -0.01), (0.105, 1.905, -0.01)], 0.009, 8), chrome)
    h(lat([(0, 0.035), (0.016, 0.035), (0.02, 0.0)], (0.045, 1.70, -0.066), 'z', 16, rot=(0, math.pi, 0)), chrome)
    h(bx((0.05, 0.03, 0.02), (-0.045, 1.70, -0.075)), 0x2b2e33, 'polymer')
    # Pack of spares, dynamite on the belt.
    m.put(bx((0.29, 0.34, 0.14), (0, 1.2, -0.2), bev=0.035, seg=3), 0x4a4436, 'cloth', 'torso')
    m.put(bx((0.31, 0.12, 0.155), (0, 1.32, -0.2), bev=0.03, seg=3), 0x5a5342, 'cloth', 'torso')
    for x in (-0.085, 0.0, 0.085):
        _sticks(m, (x, 1.44, -0.2), 1, 'torso', (0.0, 0, x * 1.5), 0.026, 0.2)
    m.put(lat([(-0.02, 0.05), (0.02, 0.05)], (0.0, 1.17, -0.275), 'z', 20), 0x2b2e33, 'polymer', 'torso')
    m.put(lat([(-0.022, 0.03), (-0.024, 0.0)], (0.0, 1.17, -0.275), 'z', 18), 0xff3a1c, 'glow', 'torso')
    for s in S2:
        m.put(L.strap('strap', [(s * 0.11, 1.42, -0.14), (s * 0.13, 1.475, -0.03), (s * 0.135, 1.44, 0.09), (s * 0.15, 1.3, 0.13), (s * 0.18, 1.12, 0.06), (s * 0.13, 1.05, -0.13)], 0.04, 0.009, None, (0, 0.3, 1)), 0x33302a, 'cloth', 'chest')
        _sticks(m, (s * 0.185, 0.93, 0.055), 3, 'hips', (0, 0, s * 0.1), 0.019, 0.15)
        m.put(bx((0.11, 0.14, 0.03), (s * 0.13, 0.42, 0.075), bev=0.014, seg=3), black, 'rubber', f'shin{side(s)}')
    K.gloves(m, 0x23252a, 'leather')
    K.armband(m, 1.2, r=0.090)
    return m


# ------------------------------------------------------------------ B: the miner

def b():
    m = Model('sapper-b', L.humanoid_bones(1.05))
    denim, shirt, hat, brass, soot = 0x3f5474, 0xb0622a, 0xe09a1c, 0xb08a3e, 0x1c1a18
    X_ = 0.26 * 1.05
    P.trunk(m, P.worn(shirt, 0x4a2a18, 0.6, 8), 1.05, (0.212, 0.18, 0.145), (0.185, 0.165, 0.15), seed=13)
    K.sleeves(m, P.worn(shirt, 0x4a2a18, 0.5, 8), (0.085, 0.077, 0.076, 0.07), seed=13, wrist=0.98, fold=0.006)
    P.arms(m, lambda p: mix(0xa8775c, soot, np.clip(fbm(p, 13, 3, 3) + 0.15, 0, 0.75)), (0.055, 0.052, 0.05, 0.057, 0.038), w=1.05, rough=0.002)
    dirty = P.grimy(denim, 0x2f2a26, 0.1, 0.9, 0.9, 5)
    P.trousers(m, dirty, 1.05, (0.105, 0.1, 0.083, 0.078), seed=15, seat=(0.178, 0.115, 0.14))
    m.put(K.refine(pan([(-0.115, 1.0), (0.115, 1.0), (0.10, 1.33), (-0.10, 1.33)], 0.014, (0, 0, 0.158), bulge=lambda u, v: -1.6 * u * u + 0.012 * math.sin((v - 1.0) * 8)), 0.04), dirty, 'cloth', ['chest', 'torso'])
    m.put(L.ring('waist', (0, 0.995, 0), (0.19, 0.155), 0.06, 0.008, segments=32), dirty, 'cloth', 'hips')
    m.put(K.refine(pan([(-0.055, 1.14), (0.055, 1.14), (0.055, 1.24), (-0.055, 1.24)], 0.012, (0, 0, 0.178), bulge=lambda u, v: -1.4 * u * u), 0.03), 0x374a68, 'cloth', 'chest')
    for s in S2:
        m.put(L.strap('brace', [(s * 0.085, 1.31, 0.158), (s * 0.105, 1.40, 0.13), (s * 0.12, 1.475, 0.02), (s * 0.11, 1.42, -0.11), (s * 0.05, 1.2, -0.15), (0, 1.03, -0.15)], 0.036, 0.008, None, (0, 0.3, 1)), dirty, 'cloth', 'chest')
        m.put(P.disc(0.017, 0.01, (s * 0.085, 1.31, 0.17), n=16), brass, 'metal', 'chest')
        m.put(bx((0.12, 0.15, 0.028), (s * 0.137, 0.43, 0.082), bev=0.013, seg=3), 0x3a271a, 'leather', f'shin{side(s)}')
    K.boots(m, 0x4a3220, sole=0x1b1815, length=0.31, width=0.062, height=0.22)
    # Bearded, sooty, hard-hatted.
    P.head(m, lambda p: mix(0xb07a5c, soot, np.clip(fbm(p, 15, 3, 7) + 0.25 + 0.3 * (p[:, 1] < 1.64), 0, 0.8)), jaw=0.01)
    f = Field()
    f.add(E, (0, 1.565, 0.055), (0.095, 0.085, 0.082)); f.add(E, (0, 1.46, 0.105), (0.082, 0.12, 0.048), blend=0.05); f.add(E, (0, 1.35, 0.135), (0.045, 0.07, 0.03), blend=0.05)
    f.cut(E, (0, 1.665, 0.11), (0.08, 0.052, 0.08), blend=0.012)
    f.push(lambda p: -0.016 * np.abs(noise(p, (46, 11, 46), 3)))
    m.put(sculpt(f, (-0.14, 1.24, -0.05), (0.14, 1.69, 0.2), 0.0068, 2600), lambda p: mix(0xb5502a, 0x6a2a14, np.clip(0.4 + noise(p, (46, 11, 46), 3), 0, 1)), 'fur', 'head')
    for s in S2:
        f = Field(); f.limb([(s * 0.004, 1.618, 0.118), (s * 0.05, 1.612, 0.115), (s * 0.095, 1.635, 0.09)], [0.018, 0.018, 0.005]); m.put(sculpt(f, (min(0, s * 0.12) - 0.02, 1.57, 0.06), (max(0, s * 0.12) + 0.02, 1.67, 0.15), 0.0055, 300), 0xc25a30, 'fur', 'head')
    m.put(P.dome((0, 1.70, -0.01), 0.132, 0.125, 32, (1, 1.12)), P.worn(hat, 0x6d6a60, 0.55, 15), 'paint', 'head')
    o = lat([(0, 0.128), (0.012, 0.128), (0.006, 0.175), (-0.006, 0.175)], (0, 1.695, -0.0), 'y', 36, scale=(1, 1.22), closed=True); m.put(o, P.worn(hat, 0x6d6a60, 0.55, 15), 'paint', 'head')
    m.put(cable([(0, 1.71, 0.142), (0, 1.80, 0.09), (0, 1.832, -0.01), (0, 1.80, -0.11), (0, 1.71, -0.155)], 0.013, 8), hat, 'paint', 'head')
    m.put(lat([(-0.02, 0.034), (0.02, 0.042), (0.03, 0.045), (0.03, 0.036)], (0, 1.765, 0.135), 'z', 24), brass, 'metal', 'head')
    m.put(lat([(0.02, 0.037), (0.032, 0.0)], (0, 1.765, 0.135), 'z', 22), 0xfff0c0, 'glow', 'head')
    m.put(cable([(0.03, 1.77, 0.12), (0.12, 1.72, 0.03), (0.10, 1.62, -0.11), (0.06, 1.45, -0.15)], 0.006, 6), soot, 'rubber', ['head', 'chest'])
    # The barrel of dynamite.
    bar = lambda p: mix(0x7a5030, 0x3a2416, np.clip(np.abs(noise(p, (30, 4, 30), 3)) + (np.abs((np.arctan2(p[:, 0], p[:, 2] + 0.31) * 14 / math.tau) % 1 - 0.5) > 0.44) * 1.0, 0, 1))
    m.put(K.refine(lat([(-0.24, 0.0), (-0.24, 0.135), (-0.12, 0.163), (0.0, 0.17), (0.12, 0.163), (0.24, 0.135), (0.24, 0.12), (0.20, 0.118), (0.20, 0.0)], (0, 1.25, -0.31), 'y', 32), 0.04), bar, 'wood', 'torso', wear=0)
    for y, r_ in ((-0.19, 0.149), (-0.07, 0.169), (0.07, 0.169), (0.19, 0.149)):
        m.put(L.ring('hoop', (0, 1.25 + y, -0.31), (r_, r_), 0.03, 0.005, segments=32), 0x5a5550, 'steel', 'torso')
    rng = np.random.default_rng(2)
    for i in range(9):
        t = math.tau * i / 8 if i else 0
        r_ = 0.078 if i else 0
        _sticks(m, (math.cos(t) * r_, 1.52 + rng.uniform(-0.02, 0.03), -0.31 + math.sin(t) * r_), 1, 'torso', (rng.uniform(-0.15, 0.15), 0, rng.uniform(-0.15, 0.15)), 0.024, 0.24)
    m.put(K.text('TNT', 0.12, 0.005, (0, 1.25, -0.485), (0, math.pi, 0)), 0xb3202a, 'paint', 'torso')
    # A rock drill across the right shoulder.
    d = np.array((0.10, 0.42, 0.55)); d = d / np.linalg.norm(d)
    base = np.array((0.215, 1.50, -0.06))
    at = lambda t, off=(0, 0, 0): tuple(base + d * t + np.array(off))
    st = lambda o, col, fin='steel': m.put(o, col, fin, 'chest')
    st(tub(at(-0.30), at(0.14), 0.045, 16), 0x6d747b); st(tub(at(-0.22), at(0.05), 0.058, 16), hat, 'paint'); st(tub(at(0.14), at(0.22), 0.032, 14), 0x4a4f54)
    bit = [at(0.22 + 0.34 * i / 40, tuple(0.0 * np.ones(3))) for i in range(2)]
    st(tub(at(0.2), at(0.60), 0.013, 10), 0x9aa1a8, 'metal')
    u = np.cross(d, (1, 0, 0)); u /= np.linalg.norm(u); v = np.cross(d, u)
    st(cable([at(0.24 + 0.30 * i / 36, tuple(0.021 * (math.cos(i * 0.9) * u + math.sin(i * 0.9) * v))) for i in range(37)], 0.007, 6, 2), 0x9aa1a8, 'metal')
    st(spike(at(0.58), at(0.68), 0.028, sides=6), 0xc8ccd0, 'metal')
    for s in S2:
        st(tub(at(-0.28), at(-0.30, tuple(0.13 * s * v)), 0.013, 10), soot, 'rubber')
    st(cable([at(-0.24, tuple(0.05 * u)), (0.24, 1.30, -0.26), (0.13, 1.15, -0.30)], 0.013, 8), soot, 'rubber')
    # A coil of rope, a canary that has seen enough.
    for i in range(4):
        m.put(cable([(-0.215 + 0.012 * math.cos(t * 3 + i), 0.88 + math.cos(t) * 0.085, 0.03 + math.sin(t) * 0.07 + 0.012 * i) for t in np.linspace(0, math.tau, 16)], 0.009, 6, 2), 0xb89a64, 'cloth', 'hips')
    m.put(L.ring('belt', (0, 1.0, 0), (0.197, 0.163), 0.035, 0.008, segments=32), 0x3a271a, 'leather', 'hips')
    f = Field(); f.add(E, (-X_ + 0.03, 1.475, 0.02), (0.03, 0.038, 0.04)); f.add(E, (-X_ + 0.035, 1.52, 0.035), (0.024, 0.024, 0.024), blend=0.012); f.limb([(-X_ + 0.03, 1.47, 0.0), (-X_ + 0.025, 1.45, -0.07)], [0.018, 0.006], blend=0.01)
    m.put(sculpt(f, (-X_ - 0.05, 1.4, -0.1), (-X_ + 0.1, 1.57, 0.1), 0.005, 500), 0xf2d03a, 'cloth', 'chest')
    m.put(spike((-X_ + 0.038, 1.52, 0.055), (-X_ + 0.042, 1.515, 0.075), 0.008), 0xe0701c, 'bone', 'chest')
    m.put(ball((-X_ + 0.056, 1.526, 0.045), 0.005, 6), 0x101113, 'mask', 'chest')
    K.gloves(m, 0x5a4030, 'leather', scale=1.08)
    K.armband(m, 1.2, r=0.097)
    return m


# ------------------------------------------------------------------ C: the termite

def c():
    m = Model('sapper-c', L.humanoid_bones(0.95) + [('jaw', 'head', (0, 0.10, 0.10)), ('swayA', 'torso', (0, 0.12, -0.10))], sigma=0.022)
    amber, dark, pale, hot = 0xb8641e, 0x4a2410, 0xe0c090, 0xff7a1e
    chit = lambda p: mix(mix(amber, dark, np.clip(0.35 + fbm(p, 7, 3, 3), 0, 1)), 0xe0a04a, np.clip(fbm(p, 24, 2, 8) * 1.5 - 0.6, 0, 0.7))
    # Thorax, waist, and a belly it can barely carry: skin stretched over light.
    f = Field(); f.add(E, (0, 1.32, -0.01), (0.17, 0.155, 0.13)); f.add(E, (0, 1.13, -0.02), (0.075, 0.12, 0.075), blend=0.05); f.add(E, (0, 0.93, 0), (0.12, 0.09, 0.10), blend=0.04)
    for s in S2: f.add(E, (s * 0.16, 1.36, 0), (0.09, 0.075, 0.08), blend=0.04)
    f.add(R, (0, 1.42, 0.0), (0, 1.55, 0.02), 0.07, 0.055, blend=0.04)
    f.push(lambda p: -0.005 * fbm(p, 14, 3, 4) - 0.005 * np.sin(p[..., 1] * 90) * (p[..., 1] < 1.2))
    m.put(sculpt(f, (-0.3, 0.8, -0.18), (0.3, 1.62, 0.18), 0.0078, 3400), chit, 'wet', K.TRUNK)
    f = Field(); f.add(E, (0, 1.05, 0.13), (0.19, 0.20, 0.165)); f.add(E, (0, 0.95, 0.17), (0.17, 0.16, 0.14), blend=0.06)
    f.push(lambda p: -0.006 * np.sin((p[..., 1] - 0.3 * p[..., 2]) * 62) - 0.004 * fbm(p, 9, 2, 4))
    def gut(p):
        seam = np.clip(np.sin((p[:, 1] - 0.3 * p[:, 2]) * 62) * 1.4 - 0.2, 0, 1)
        c_ = mix(0xff9a30, 0xff5a10, np.clip(0.5 + fbm(p, 8, 2, 4), 0, 1))
        c_ = mix(c_, 0x7a2608, seam * 0.85)
        return mix(c_, 0x3a1206, ridges(p, 9, 6) * 0.8)
    m.put(sculpt(f, (-0.26, 0.72, -0.08), (0.26, 1.32, 0.36), 0.0082, 4200), gut, 'glow', 'torso')
    for i in range(5):          # plates that no longer meet
        y = 1.21 - 0.085 * i
        for s in S2:
            o = L.curved_panel('plate', 0.13, 0.075, 0.014, 0.16, centre=(s * 0.155, y, 0.155 - 0.0 * i), rot=(-0.1, s * 1.05, 0), cols=7, rows=2, bevel=0.005)
            m.put(o, chit, 'wet', 'torso')
    # Abdomen trailing behind.
    f = Field(); f.limb([(0, 1.12, -0.10), (0, 1.06, -0.24), (0, 0.90, -0.38), (0, 0.70, -0.44)], [0.08, 0.13, 0.14, 0.05], blend=0.05)
    f.push(lambda p: -0.009 * np.sin((p[..., 1] * 0.75 - p[..., 2] * 0.65) * 66) - 0.004 * fbm(p, 14, 2, 3))
    m.put(sculpt(f, (-0.2, 0.6, -0.58), (0.2, 1.26, -0.02), 0.0085, 3200), lambda p: mix(chit(p), pale, np.clip(-np.sin((p[:, 1] * 0.75 - p[:, 2] * 0.65) * 66), 0, 1) * 0.55), 'wet', 'swayA')
    for s in S2:
        for i in range(2):
            m.put(ball((s * (0.128 - 0.004 * i), 1.03 - 0.13 * i, -0.27 - 0.09 * i), 0.024, 10), hot, 'glow', 'swayA')
    # The head: a brown wedge that is mostly jaw.
    f = Field(); f.add(E, (0, 1.70, 0.02), (0.135, 0.13, 0.145)); f.add(E, (0, 1.64, 0.10), (0.115, 0.075, 0.085), blend=0.05); f.add(E, (0, 1.80, -0.03), (0.09, 0.06, 0.10), blend=0.05)
    f.cut(E, (0, 1.60, 0.185), (0.06, 0.04, 0.05), blend=0.02); f.push(lambda p: -0.005 * fbm(p, 15, 3, 9) - 0.006 * ridges(p, 9, 3))
    m.put(sculpt(f, (-0.17, 1.52, -0.17), (0.17, 1.89, 0.22), 0.0072, 3000), chit, 'wet', 'head')
    for s in S2:
        m.put(ball((s * 0.105, 1.72, 0.085), (0.033, 0.042, 0.036), 18), 0xffb030, 'glow', 'head')
        for k, (y, z) in enumerate(((1.785, 0.10), (1.80, 0.06))):
            m.put(ball((s * (0.07 + 0.012 * k), y, z + 0.015), 0.014, 10), 0xffb030, 'glow', 'head')
        path = [(s * 0.075, 1.625, 0.13), (s * 0.165, 1.60, 0.21), (s * 0.155, 1.565, 0.32), (s * 0.03, 1.545, 0.385)]
        m.put(cable(path, [0.036, 0.04, 0.03, 0.004], 12, 7), lambda p: mix(dark, 0x160a06, K.smooth01(0.2, 0.34, p[:, 2])), 'wet', 'jaw')
        for t in (0.42, 0.58, 0.74):
            q = np.array(K.catmull(path, 10)[int(t * 30)])
            m.put(spike(q, q + np.array((-s * 0.05, -0.004, 0.005)), 0.016), 0x1c0e08, 'bone', 'jaw')
        m.put(cable([(s * 0.05, 1.80, 0.09), (s * 0.10, 1.93, 0.17), (s * 0.20, 2.0, 0.15), (s * 0.30, 1.95, 0.08)], [0.012, 0.010, 0.009, 0.003], 7), dark, 'wet', 'head')
        m.put(cable([(s * 0.03, 1.59, 0.17), (s * 0.045, 1.545, 0.21), (s * 0.03, 1.50, 0.205)], [0.012, 0.01, 0.003], 6), pale, 'wet', 'jaw')
    # Armoured limbs, and a spare pair of arms holding charges against its chest.
    P.arms(m, chit, (0.06, 0.047, 0.036, 0.05, 0.032), 'wet', w=0.95)
    for s in S2:
        x, d = s * 0.26 * 0.95, side(s)
        m.put(K.refine(P.dome((x + s * 0.01, 1.355, 0), 0.098, 0.08, 18, rot=(0, 0, -s * 0.5)), 0.04), chit, 'wet', f'upper{d}')
        for y in (0.98, 0.93, 0.88):
            m.put(spike((x + s * 0.03, y, -0.03), (x + s * 0.06, y - 0.03, -0.085), 0.013), dark, 'bone', f'fore{d}')
        m.put(cable([(s * 0.13, 1.25, 0.06), (s * 0.235, 1.18, 0.16), (s * 0.20, 1.23, 0.27)], [0.028, 0.022, 0.02], 9), chit, 'wet', 'torso')
        m.put(cable([(s * 0.20, 1.23, 0.27), (s * 0.13, 1.27, 0.30), (s * 0.075, 1.30, 0.285)], [0.02, 0.014, 0.006], 8), dark, 'wet', 'torso')
    _sticks(m, (0, 1.30, 0.245), 3, 'torso', (0, 0, math.pi / 2), 0.022, 0.2, fuse=False)
    m.put(bx((0.07, 0.045, 0.02), (0, 1.30, 0.30)), 0x1b1c1e, 'polymer', 'torso'); m.put(K.text('0:03', 0.028, 0.002, (0, 1.30, 0.311)), 0xff3a1c, 'glow', 'torso')
    f = Field()
    for s in S2:
        x = s * 0.13 * 0.95
        f.limb([(x * 0.7, 0.90, 0), (x * 1.25, 0.66, 0.05), (x * 1.1, 0.44, 0.06), (x, 0.24, -0.05), (x, 0.06, 0.0)], [0.075, 0.066, 0.038, 0.044, 0.024], blend=0.02)
        for k in (-1, 0, 1):
            f.limb([(x, 0.07, 0.0), (x + k * 0.05, 0.05, 0.075), (x + k * 0.065, 0.006, 0.13)], [0.028, 0.018, 0.005], blend=0.015)
    f.push(lambda p: -0.005 * fbm(p, 15, 2, 4)); f.cut(B, (0, -0.1, 0), (1, 0.1, 1))
    m.put(sculpt(f, (-0.28, -0.01, -0.14), (0.28, 1.0, 0.19), 0.0078, 3000), chit, 'wet', K.LEGS + ['footL', 'footR'])
    for s in S2:
        for y, z in ((0.74, 0.115), (0.62, 0.11), (0.30, 0.01)):
            m.put(spike((s * 0.15, y, z - 0.02), (s * 0.18, y - 0.03, z + 0.045), 0.014), dark, 'bone', f'thigh{side(s)}' if y > 0.44 else f'shin{side(s)}')
    K.gloves(m, chit, 'wet')
    K.armband(m, 1.22, r=0.069, x=-0.247)
    return m
