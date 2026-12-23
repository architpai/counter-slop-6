"""SMOKER: never fires a shot. Puts a wall of smoke between you and everybody else."""

import math

import numpy as np

import kit as K
import parts as P
from kit import B, E, R, Field, L, Model, ball, block, cable, cloth, fbm, hull, mix, noise, ridges, sculpt
from parts import S2, bx, lat, pan, side, spike, tub


def _puff(m, spots, bone, colour=0xe6ebee, shade=0xa8b4bc, seed=3, step=0.0095, tris=2600):
    """A billow of smoke: solid, soft, lit from outside."""
    f = Field()
    for c, r in spots:
        f.add(E, c, (r, r * 0.92, r), blend=0.03)
    f.push(lambda p: -0.018 * fbm(p, 11, 3, seed))
    a = np.array([c for c, _ in spots]); r = max(r for _, r in spots) + 0.06
    lo, hi = a.min(0) - r, a.max(0) + r
    m.put(sculpt(f, tuple(lo), tuple(hi), step, tris), lambda p: mix(colour, shade, np.clip(0.4 + fbm(p, 9, 3, seed + 2) + 0.9 * (a.mean(0)[1] - p[:, 1]), 0, 1)), 'fur', bone)


# ------------------------------------------------------------------ A: fat clouds

def a():
    m = Model('smoker-a', L.humanoid_bones(1.0) + [('swayC', 'chest', (0, 0.3, -0.2))])
    sky, mint, cream, black, mango = 0x7fb4dc, 0x9fe0c8, 0xf0ece0, 0x1b1c20, 0xffa62a
    def jacket(p):
        k = np.sin(p[:, 0] * 9 + 2.2 * noise(p, 5, 3)) + np.sin(p[:, 1] * 11 + 2 * noise(p, 4, 7))
        return mix(mix(sky, mint, (k > 0.35) * 1.0), 0xf08cb0, (k < -0.75) * 1.0)
    P.trunk(m, jacket, 1.0, (0.218, 0.185, 0.15), (0.195, 0.17, 0.145), fold=0.008, seed=17, tris=4600)
    K.sleeves(m, jacket, (0.09, 0.083, 0.084, 0.062), seed=17, fold=0.008, puff=0.02, tris=2000)
    P.trousers(m, sky, 1.0, (0.108, 0.104, 0.092, 0.075), fold=0.009, seed=19)
    for s, d in ((-1, 'L'), (1, 'R')):
        m.put(L.strap('stripe', [(s * 0.215, 0.92, 0), (s * 0.24, 0.62, 0.012), (s * 0.225, 0.42, 0.012), (s * 0.205, 0.2, 0)], 0.036, 0.006, None, (s, 0, 0)), cream, 'cloth', ['hips', f'thigh{d}', f'shin{d}'])
        x = s * 0.13
        f = Field(); f.add(E, (x, 0.075, 0.055), (0.07, 0.07, 0.13)); f.add(E, (x, 0.07, 0.15), (0.07, 0.055, 0.07), blend=0.04); f.add(R, (x, 0.08, -0.02), (x, 0.155, -0.02), 0.06, 0.055, blend=0.03); f.cut(B, (x, -0.06, 0), (0.2, 0.1, 0.4))
        m.put(sculpt(f, (x - 0.1, 0.02, -0.12), (x + 0.1, 0.22, 0.25), 0.0062, 1000), lambda p: mix(cream, 0xf08cb0, (np.abs(p[:, 1] - 0.10 - p[:, 2] * 0.1) < 0.018) * 1.0), 'leather', f'foot{d}')
        m.put(lat([(0, 0.078), (0.045, 0.08), (0.05, 0.07)], (x, 0, 0.055), 'y', 24, scale=(1, 1.95)), mint, 'rubber', f'foot{d}')
    m.put(L.box('zip', (0.012, 0.42, 0.012), (0, 1.19, 0.152), rot=(-0.02, 0, 0), bevel=0.003), cream, 'metal', 'chest')
    m.put(bx((0.17, 0.12, 0.055), (0.06, 1.13, 0.165), rot=(0, 0.1, -0.25), bev=0.022, seg=3), black, 'cloth', 'torso')
    m.put(L.strap('bag', [(-0.02, 1.19, 0.17), (-0.13, 1.33, 0.13), (-0.13, 1.46, 0.02), (0.02, 1.38, -0.14)], 0.032, 0.008, None, (0, 0.3, 1)), black, 'cloth', 'chest')
    # Face: mirror shades, soul patch, a chain, a bucket hat.
    P.head(m, 0xc79270, eyes=False)
    o = L.curved_panel('shades', 0.19, 0.058, 0.01, 0.095, centre=(0, 1.675, 0.122), cols=16, rows=3, bevel=0.004); m.put(K.refine(o, 0.02), lambda p: mix(0xff7a3a, 0x4a4aff, np.clip((p[:, 1] - 1.65) / 0.055 + 0.25 * np.sin(p[:, 0] * 60), 0, 1)), 'glass' if False else 'mask', 'head')
    m.put(L.curved_panel('frame', 0.2, 0.012, 0.012, 0.096, centre=(0, 1.706, 0.123), cols=14, rows=1, bevel=0.003), black, 'polymer', 'head')
    for i, x in enumerate((-0.018, 0, 0.018)): m.put(ball((x, 1.565, 0.095), (0.009, 0.016, 0.007), 7), 0x3a2416, 'fur', 'head')
    o = lat([(-0.035, 0.205), (-0.028, 0.208), (0.018, 0.125), (0.10, 0.108), (0.112, 0.098), (0.113, 0.0)], (0, 0, 0), 'y', 36, rot=(0, 0, 0)); L.place(o, (0, 1.735, -0.004), (0.06, 0, 0.03)); m.put(K.refine(o, 0.03), lambda p: jacket(p * 1.6), 'cloth', 'head')
    m.put(cable([(math.sin(t) * (0.10 + 0.02 * math.cos(t)), 1.44 - 0.085 * max(0, math.cos(t)), 0.03 + math.cos(t) * 0.115) for t in np.linspace(0, math.tau, 26)], 0.0085, 6, 2), 0xe0b83a, 'metal', 'chest')
    m.put(bx((0.05, 0.062, 0.012), (0, 1.325, 0.16), bev=0.004), 0xe0b83a, 'metal', 'chest')
    # The tank: a gas bottle of juice under glass, a coil glowing in it.
    t_ = lambda o, c, f_='metal': m.put(o, c, f_, 'torso')
    c = (0, 1.32, -0.27)
    t_(lat([(-0.26, 0.135), (0.24, 0.135)], c, 'y', 30), 0xdff4ff, 'glass')
    t_(lat([(-0.255, 0.0), (-0.255, 0.125), (0.13, 0.125), (0.135, 0.0)], c, 'y', 28), mango, 'glow')
    for y0, y1, r_ in ((-0.31, -0.25, 0.145), (0.235, 0.29, 0.145)): t_(lat([(y0, 0.0), (y0, r_ - 0.01), (y0 + 0.01, r_), (y1 - 0.01, r_), (y1, r_ - 0.01), (y1, 0.0)], c, 'y', 30), 0xb9bec4)
    for k in range(4):
        q = math.tau * (k + 0.5) / 4; t_(tub((c[0] + math.cos(q) * 0.142, 1.06, c[2] + math.sin(q) * 0.142), (c[0] + math.cos(q) * 0.142, 1.57, c[2] + math.sin(q) * 0.142), 0.009, 8), 0xb9bec4)
    t_(lat([(0.29, 0.06), (0.33, 0.055), (0.33, 0.042), (0.42, 0.038), (0.425, 0.03)], c, 'y', 22), black, 'polymer')
    t_(K.text('MANGO', 0.075, 0.004, (0, 1.42, -0.412), (0, math.pi, 0)), 0xfffdf4, 'cloth'); t_(K.text('0% REGRET', 0.04, 0.004, (0, 1.355, -0.412), (0, math.pi, 0)), 0xfffdf4, 'cloth')
    t_(bx((0.12, 0.16, 0.03), (0, 1.17, -0.415), bev=0.01), black, 'polymer'); t_(bx((0.085, 0.045, 0.006), (0, 1.205, -0.432)), 0x52e0ff, 'glow'); t_(bx((0.05, 0.03, 0.008), (0, 1.14, -0.432)), 0xf08cb0, 'glow')
    _puff(m, [((0, 1.80, -0.28), 0.075), ((-0.06, 1.88, -0.33), 0.10), ((0.08, 1.92, -0.34), 0.115), ((0.0, 2.02, -0.38), 0.12), ((-0.13, 1.98, -0.38), 0.075), ((0.16, 2.05, -0.40), 0.075)], 'swayC')
    # Hose to the mouthpiece in his fist.
    hose = [(0.12, 1.12, -0.24), (0.27, 1.00, -0.26), (0.36, 0.86, -0.14), (0.30, 0.80, -0.05), (0.26, 0.80, 0.0)]
    m.put(cable(hose, 0.016, 10), mint, 'rubber', lambda p: {'torso': 1 - K.smooth01(1.1, 0.92, p[:, 1]), 'foreR': K.smooth01(1.1, 0.92, p[:, 1])})
    g = P.hand(m); g(lat([(-0.05, 0.022), (0.06, 0.022), (0.075, 0.03), (0.13, 0.03), (0.145, 0.018), (0.21, 0.013), (0.215, 0.0)], (0, 0.02, 0), 'z', 18), black, 'polymer'); g(lat([(0.085, 0.031), (0.12, 0.031)], (0, 0.02, 0), 'z', 18), mango, 'glow')
    K.gloves(m, 0xc79270, 'skin'); K.armband(m, 1.2, r=0.107)
    return m


# ------------------------------------------------------------------ B: the chimney

def b():
    m = Model('smoker-b', L.humanoid_bones(1.12) + [('swayC', 'chest', (0, 0.35, -0.12))], girth={'hips': 0.14, 'torso': 0.17, 'chest': 0.2, 'head': 0.1, 'shoulder': 0.06})
    iron, dark, brass, coal, rag = 0x5f7486, 0x23272b, 0xb98a3a, 0x141416, 0x8aa0b2
    rust = P.worn(iron, 0x6b3a22, 0.7, 9, 3)
    X_ = 0.26 * 1.12
    # The boiler.
    o = lat([(0.86, 0.10), (0.89, 0.19), (0.93, 0.215), (1.0, 0.222), (1.34, 0.222), (1.40, 0.205), (1.45, 0.15), (1.475, 0.08)], (0, 0, 0.0), 'y', 36, scale=(1.08, 0.95)); m.put(K.refine(o, 0.045), rust, 'steel', 'torso', wear=0)
    for y in (0.96, 1.16, 1.36):
        m.put(L.ring('band', (0, y, 0), (0.241, 0.212), 0.036, 0.01, segments=40), dark, 'steel', 'torso')
        for i in range(18):
            t = math.tau * i / 18; m.put(ball((math.sin(t) * 0.252, y, math.cos(t) * 0.222), 0.0085, 6), 0x8a9198, 'metal', 'torso')
    # Furnace door, ajar, and what is behind it.
    t_ = lambda o, c, f_='steel': m.put(o, c, f_, 'torso')
    t_(lat([(-0.02, 0.128), (0.035, 0.128), (0.04, 0.118), (0.04, 0.095), (0.0, 0.095)], (0, 1.18, 0.195), 'z', 30), dark)
    t_(lat([(0.02, 0.096), (0.024, 0.0)], (0, 1.18, 0.195), 'z', 24), 0xff6a14, 'glow')
    rng = np.random.default_rng(3)
    for i in range(9):
        f = Field(); q = (rng.uniform(-0.065, 0.065), 1.115 + rng.uniform(-0.01, 0.03), 0.215); f.add(E, q, (0.026, 0.022, 0.018)); f.push(lambda p: -0.01 * noise(p, 60, i)); t_(sculpt(f, tuple(np.array(q) - 0.04), tuple(np.array(q) + 0.04), 0.006, 90), lambda p: mix(coal, 0xff5a10, np.clip(noise(p, 50, 3), 0, 0.6)), 'bark')
    for x in (-0.05, 0.0, 0.05): t_(tub((x, 1.09, 0.232), (x, 1.27, 0.232), 0.0085, 8), dark)
    t_(L.place(lat([(0, 0.0), (0.0, 0.112), (0.018, 0.112), (0.024, 0.10), (0.024, 0.0)], (0.112, 0, 0), 'z', 28), (-0.13, 1.18, 0.232), (0, -1.75, 0)), rust); t_(tub((-0.13, 1.10, 0.232), (-0.13, 1.26, 0.232), 0.014, 10), brass, 'metal')
    # Gauges and pipes.
    for x, y, r_ in ((0.135, 1.35, 0.036), (-0.125, 1.375, 0.028)):
        z = 0.168; t_(lat([(-0.01, r_), (0.02, r_), (0.024, r_ * 0.85), (0.018, r_ * 0.82)], (x, y, z), 'z', 22, rot=(-0.1, x * 2.4, 0)), brass, 'metal'); t_(lat([(0.018, r_ * 0.83), (0.019, 0.0)], (x, y, z), 'z', 20, rot=(-0.1, x * 2.4, 0)), 0xffe9b0, 'glow'); t_(bx((0.005, r_ * 0.8, 0.004), (x + x * 0.08, y + r_ * 0.25, z + 0.023), rot=(0, x * 2.4, 0.6), bev=0), P.HOSTILE, 'paint')
    for s in S2:
        t_(cable([(s * 0.215, 1.02, 0.09), (s * 0.275, 1.05, 0.10), (s * 0.285, 1.22, 0.07), (s * 0.24, 1.31, 0.05)], 0.0155, 10), brass, 'metal')
        # The stacks.
        p0, p1, p2 = (s * 0.14, 1.38, -0.10), (s * 0.165, 1.66, -0.14), (s * 0.185, 2.0, -0.17)
        m.put(cable([p0, p1, p2], [0.062, 0.058, 0.056], 18, 6), rust, 'steel', 'chest'); 
        for u in (0.35, 0.72): q = np.array(p0) * (1 - u) + np.array(p2) * u; m.put(L.ring('hoop', tuple(q), (0.0595, 0.0595), 0.026, 0.008, segments=22, rot=(-0.12, 0, -s * 0.07)), dark, 'steel', 'chest')
        m.put(lat([(-0.03, 0.057), (0.0, 0.08), (0.03, 0.083), (0.035, 0.07), (0.0, 0.055)], p2, 'y', 22, rot=(-0.1, 0, -s * 0.06)), dark, 'steel', 'chest'); m.put(lat([(0.0, 0.057), (0.006, 0.0)], p2, 'y', 18, rot=(-0.1, 0, -s * 0.06)), 0xff6a14, 'glow', 'chest')
        q = np.array(p2); _puff(m, [(tuple(q + (0, 0.08, -0.01)), 0.055), (tuple(q + (s * 0.04, 0.16, -0.05)), 0.075), (tuple(q + (s * 0.02, 0.25, -0.10)), 0.085), (tuple(q + (s * 0.10, 0.23, -0.10)), 0.055)], 'swayC', 0x8d959b, 0x3f464c, 4 + s, tris=1500)
    # Coal sack low on the back.
    f = Field(); f.add(E, (0, 1.08, -0.31), (0.17, 0.2, 0.12)); f.add(R, (0, 1.26, -0.30), (0, 1.34, -0.29), 0.11, 0.13, blend=0.03); f.cut(E, (0, 1.42, -0.29), (0.11, 0.09, 0.10), blend=0.01); f.push(cloth(0.008, 9, 4)); t_(sculpt(f, (-0.24, 0.84, -0.48), (0.24, 1.42, -0.14), 0.0088, 1700), rag, 'cloth')
    for i in range(12):
        q = np.array((rng.uniform(-0.08, 0.08), 1.36 + rng.uniform(-0.01, 0.035), -0.29 + rng.uniform(-0.07, 0.07))); f = Field(); f.add(E, tuple(q), (0.033, 0.028, 0.03)); f.push(lambda p: -0.012 * noise(p, 45, i)); t_(sculpt(f, tuple(q - 0.05), tuple(q + 0.05), 0.0075, 90), coal, 'bark')
    # The stoker inside: goggles, soot, stovepipe hat.
    P.head(m, lambda p: mix(0x9a7a66, coal, np.clip(0.35 + fbm(p, 12, 3, 3), 0, 0.85)), eyes=False)
    f = Field(); f.add(E, (0, 1.59, 0.045), (0.085, 0.062, 0.085)); f.add(K.torus, (0, 1.525, 0.0), (0, 1, 0.1), 0.082, 0.034, blend=0.03); f.push(cloth(0.006, 16, 3)); m.put(sculpt(f, (-0.14, 1.46, -0.14), (0.14, 1.67, 0.16), 0.0068, 1200), P.HOSTILE, 'cloth', 'head')
    for s in S2: m.put(lat([(0, 0.038), (0.026, 0.036), (0.03, 0.028), (0.02, 0.026)], (s * 0.044, 1.68, 0.088), 'z', 20, rot=(0, s * 0.25, 0)), brass, 'metal', 'head'); m.put(lat([(0.016, 0.027), (0.022, 0.0)], (s * 0.044, 1.68, 0.088), 'z', 18, rot=(0, s * 0.25, 0)), 0xffb030, 'glow', 'head')
    m.put(L.ring('strap', (0, 1.68, 0), (0.103, 0.112), 0.02, 0.006, segments=28), 0x3a271a, 'leather', 'head')
    hat = lambda o, c, f_='steel': m.put(L.place(o, (0, 1.735, -0.01), (0.05, 0, -0.06)), c, f_, 'head')
    hat(lat([(0, 0.155), (0.012, 0.155), (0.014, 0.105), (0.24, 0.098), (0.25, 0.115), (0.275, 0.115), (0.275, 0.09), (0.22, 0.085)], (0, 0, 0), 'y', 28), P.worn(0x2d3338, 0x6b3a22, 0.5, 13)); hat(L.ring('hb', (0, 0.05, 0), (0.106, 0.106), 0.03, 0.006, segments=26), brass, 'metal'); hat(lat([(0.225, 0.087), (0.23, 0.0)], (0, 0, 0), 'y', 18), 0xff6a14, 'glow')
    # Limbs of riveted pipe and leather.
    for s in S2:
        d = side(s); x = s * X_
        m.put(ball((x - s * 0.01, 1.36, 0), 0.098, 22), rust, 'steel', f'upper{d}'); m.put(lat([(1.31, 0.066), (1.10, 0.06)], (x, 0, 0), 'y', 18), dark, 'leather', f'upper{d}'); m.put(ball((x, 1.06, 0), 0.066, 18), brass, 'metal', f'fore{d}'); m.put(lat([(1.02, 0.07), (0.85, 0.06), (0.84, 0.07), (0.82, 0.07)], (x, 0, 0.008), 'y', 18), rust, 'steel', f'fore{d}')
        for i in range(4): m.put(L.ring('rib', (x, 1.27 - i * 0.045, 0), (0.064, 0.064), 0.018, 0.008, segments=18), 0x3a3f44, 'rubber', f'upper{d}')
    P.trousers(m, P.grimy(0x2f3a44, coal, 0.1, 0.9), 1.12, (0.115, 0.107, 0.088, 0.082), seat=(0.19, 0.11, 0.16)); K.boots(m, 0x241d18, length=0.31, width=0.064, height=0.22)
    for s in S2: m.put(lat([(-0.02, 0.058), (0.02, 0.064), (0.032, 0.05)], (s * 0.1456, 0.43, 0.075), 'z', 18), rust, 'steel', f'shin{side(s)}')
    g = P.hand(m, w=1.12); g(tub((0, 0.0, -0.25), (0, 0.0, 0.42), 0.0145, 10), 0x7a5a38, 'wood'); g(bx((0.10, 0.02, 0.02), (0, 0, -0.26)), 0x7a5a38, 'wood'); g(K.refine(pan([(-0.085, 0.0), (0.085, 0.0), (0.095, 0.20), (0.05, 0.25), (-0.05, 0.25), (-0.095, 0.20)], 0.012, (0, 0.0, 0.41), (math.pi / 2, 0, 0), bulge=lambda u, v: 2.2 * u * u - 0.02), 0.05), P.worn(0x5a6066, 0x6b3a22, 0.6, 14), 'steel')
    K.gloves(m, 0x3a271a, 'leather', scale=1.15); K.armband(m, 1.19, r=0.084)
    return m


# ------------------------------------------------------------------ C: the sporecap

def c():
    m = Model('smoker-c', L.humanoid_bones(0.92) + [('swayC', 'head', (0, 0.28, 0.0))], sigma=0.026)
    cap, spot, stalk, gill, glow = 0x5a86a8, 0xe4ead8, 0xd9d2be, 0xa89a86, 0x9fe8ff
    fibre = lambda p: mix(mix(stalk, 0x9a8f78, np.clip(np.abs(noise(p, (42, 4, 42), 3)) * 1.6, 0, 1)), 0x6a5a48, K.smooth01(0.5, 0.05, p[:, 1]) * 0.7)
    f = Field()
    f.limb([(0, 0.88, 0), (0.008, 1.05, 0.015), (-0.005, 1.25, 0.0), (0, 1.42, -0.01), (0, 1.62, 0.0), (0, 1.80, -0.01)], [0.135, 0.12, 0.145, 0.115, 0.095, 0.10], blend=0.03)
    for s in S2: f.limb([(s * 0.05, 1.38, 0), (s * 0.15, 1.40, 0), (s * 0.235, 1.35, 0)], [0.09, 0.075, 0.062], blend=0.04)
    for i in range(4): f.cut(E, (0.0, 1.30 - 0.05 * i, 0.14), (0.075 - 0.01 * i, 0.010, 0.05), blend=0.012)
    f.push(lambda p: -0.008 * np.abs(noise(p, (42, 4, 42), 3)) - 0.006 * fbm(p, 10, 2, 5))
    m.put(sculpt(f, (-0.33, 0.7, -0.2), (0.33, 1.9, 0.2), 0.0078, 5200), fibre, 'bark', K.TRUNK + ['head'])
    for i in range(4): m.put(ball((0, 1.30 - 0.05 * i, 0.098), (0.06 - 0.01 * i, 0.008, 0.014), 10), glow, 'glow', 'chest')
    # What is left of a face, pushed out of the stalk.
    f = Field(); f.add(E, (0, 1.625, 0.07), (0.078, 0.098, 0.055)); f.add(E, (0, 1.61, 0.12), (0.015, 0.025, 0.016), blend=0.016)
    for s in S2: f.cut(E, (s * 0.034, 1.645, 0.122), (0.022, 0.017, 0.022), blend=0.01)
    f.cut(E, (0, 1.562, 0.115), (0.024, 0.032, 0.03), blend=0.008); f.push(lambda p: -0.004 * np.abs(noise(p, (42, 6, 42), 3)))
    m.put(sculpt(f, (-0.11, 1.5, 0), (0.11, 1.75, 0.16), 0.0056, 1500), fibre, 'skin', 'head')
    for s in S2: m.put(ball((s * 0.034, 1.645, 0.103), 0.0135, 10), glow, 'glow', 'head')
    # The cap: over a metre and a half round, gills lit from inside.
    R_ = 0.50
    prof = [(-0.055, R_ - 0.03), (-0.045, R_), (0.0, R_ * 0.99), (0.07, R_ * 0.88), (0.13, R_ * 0.68), (0.175, R_ * 0.42), (0.195, R_ * 0.18), (0.20, 0.0)]
    o = K.refine(lat(prof, (0, 0, 0), 'y', 56), 0.035); q = L.game_coords(o); t = np.arctan2(q[:, 0], q[:, 2]); r_ = np.hypot(q[:, 0], q[:, 2]) / R_; q[:, 1] += (0.022 * np.sin(t * 5 + 1) + 0.014 * np.sin(t * 9)) * r_ ** 2 + 0.008 * fbm(q, 9, 2, 3); L.set_game_coords(o, q); L.place(o, (0, 1.83, 0.0), (0.09, 0, -0.07))
    warts = np.random.default_rng(12)
    m.put(o, lambda p: mix(mix(cap, 0x2f4a66, np.clip(0.35 + fbm(p, 6, 3, 5), 0, 1)), 0xbfd0d8, np.clip((np.hypot(p[:, 0], p[:, 2]) - 0.43) / 0.08, 0, 1) * 0.6), 'wet', 'swayC', wear=0)
    for i in range(34):
        r_, t = R_ * math.sqrt(warts.uniform(0.02, 0.82)), warts.uniform(0, math.tau); y = np.interp(r_, [R_ * 0.18, R_ * 0.42, R_ * 0.68, R_ * 0.88, R_ * 0.99], [0.195, 0.175, 0.13, 0.07, 0.0]); k = warts.uniform(0.014, 0.036)
        o = ball((math.sin(t) * r_, y, math.cos(t) * r_), (k * 1.3, k * 0.7, k * 1.3), 9); L.place(o, (0, 1.83, 0.0), (0.09, 0, -0.07)); m.put(o, spot, 'cloth', 'swayC')
    verts, faces = [], []; n = 84
    for i in range(n):
        t = math.tau * i / n; k = 1 if i % 2 else 0
        for rr, y in ((R_ - 0.035, -0.052), (R_ * 0.55, -0.012 - 0.035 * k), (0.085, -0.06 - 0.03 * k)): verts.append((math.sin(t) * rr, y, math.cos(t) * rr))
    for i in range(n):
        for j in range(2): u, v = 3 * i + j, 3 * ((i + 1) % n) + j; faces.append([u, u + 1, v + 1, v])
    o = L.obj_from('gills', verts, faces); L.place(o, (0, 1.83, 0.0), (0.09, 0, -0.07)); o.data.flip_normals() if sum(p.normal.z for p in o.data.polygons) > 0 else None
    m.put(o, lambda p: mix(0x6fd0f0, 0x1c3a52, np.clip((np.hypot(p[:, 0], p[:, 2]) - 0.12) / 0.34, 0, 1)), 'glow', 'swayC')
    # A torn veil under it, spores drifting out.
    f = Field(); f.add(P.skirt(1.60, 1.36, 0.10, 0.215, waves=8, wave=0.02, thick=0.008, rag=0.045, seed=3)); m.put(sculpt(f, (-0.3, 1.25, -0.3), (0.3, 1.64, 0.3), 0.0082, 3000), lambda p: mix(0xe8e4d4, 0x9ab0ba, np.clip(fbm(p, 12) + 0.3, 0, 1)), 'cloth', ['head', 'chest'])
    for i in range(26):
        t, r_ = warts.uniform(0, math.tau), warts.uniform(0.16, 0.46); m.put(ball((math.sin(t) * r_, warts.uniform(1.42, 1.74), math.cos(t) * r_), warts.uniform(0.005, 0.011), 6), glow, 'glow', 'swayC')
    # Limbs of root, small caps breaking out everywhere.
    P.arms(m, fibre, (0.064, 0.052, 0.046, 0.054, 0.038), 'bark', w=0.92, rough=0.008)
    for s in S2: P.claws(m, fibre, 0x6a5a48, s, x=s * 0.239, size=1.15, finish='bark')
    f = Field()
    for s in S2:
        x = s * 0.12; f.limb([(x * 0.7, 0.88, 0), (x * 1.1, 0.64, 0.015), (x, 0.42, 0.015), (x, 0.22, 0), (x, 0.06, 0)], [0.095, 0.082, 0.062, 0.066, 0.06], blend=0.03)
        for k in range(6):
            t = math.tau * k / 6 + 0.3; f.limb([(x, 0.10, 0), (x + math.cos(t) * 0.065, 0.045, math.sin(t) * 0.075 + 0.01), (x + math.cos(t) * 0.11, 0.012, math.sin(t) * 0.14 + 0.02)], [0.036, 0.024, 0.006], blend=0.02)
    f.push(lambda p: -0.008 * np.abs(noise(p, (38, 5, 38), 3)) - 0.005 * fbm(p, 12, 2, 5)); f.cut(B, (0, -0.1, 0), (1, 0.1, 1)); m.put(sculpt(f, (-0.3, -0.01, -0.2), (0.3, 1.02, 0.22), 0.0082, 3800), fibre, 'bark', K.LEGS + ['footL', 'footR'])
    for (x, y, z), k, bone, tilt in (((-0.25, 1.42, 0.03), 0.085, 'upperL', 0.5), ((-0.30, 1.35, -0.05), 0.055, 'upperL', 0.9), ((0.25, 1.42, -0.02), 0.07, 'upperR', -0.5), ((0.12, 1.12, 0.12), 0.06, 'torso', -0.4), ((0.07, 1.04, 0.135), 0.04, 'torso', -0.2), ((-0.13, 1.0, 0.09), 0.05, 'torso', 0.6), ((0.16, 0.72, 0.07), 0.05, 'thighR', -0.6), ((-0.15, 0.50, 0.08), 0.045, 'shinL', 0.4), ((0.27, 1.02, 0.05), 0.04, 'foreR', -0.8), ((-0.1, 1.26, -0.15), 0.07, 'torso', 0.3), ((0.06, 1.15, -0.16), 0.055, 'torso', -0.2)):
        fw = 0.5 if z > 0.06 else -0.5 if z < -0.1 else 0
        for o, col, fin in ((lat([(-k * 0.8, k * 0.28), (0, k * 0.24)], (0, 0, 0), 'y', 10), stalk, 'cloth'), (lat([(-k * 0.12, k * 0.9), (-k * 0.05, k), (k * 0.3, k * 0.75), (k * 0.52, k * 0.35), (k * 0.56, 0)], (0, 0, 0), 'y', 18), lambda p: mix(cap, 0x2f4a66, np.clip(0.3 + fbm(p, 14), 0, 1)), 'wet'), (lat([(-k * 0.11, k * 0.9), (0, k * 0.24)], (0, 0, 0), 'y', 18), glow, 'glow')):
            L.place(o, (0, 0, 0), (fw, 0, tilt)); L.place(o, (x, y, z)); m.put(o, col, fin, bone)
    f = Field(); f.add(P.skirt(0.98, 0.66, 0.135, 0.2, waves=7, wave=0.014, rag=0.07, seed=5)); f.push(cloth(0.006, 9, 3)); m.put(sculpt(f, (-0.27, 0.5, -0.27), (0.27, 1.02, 0.27), 0.0085, 2200), P.worn(0x4a5a68, 0x2a2c2a, 0.8, 8), 'cloth', ['hips', 'thighL', 'thighR'])
    K.armband(m, 1.18, r=0.067, x=-0.239)
    return m
