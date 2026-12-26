"""MEDIC: never shoots. Stands at the back and keeps the others alive with a beam."""

import math

import numpy as np

import kit as K
import parts as P
from kit import B, E, R, Field, L, Model, ball, block, cable, cloth, fbm, hull, mix, noise, ridges, sculpt
from parts import S2, bx, lat, pan, side, spike, tub

HEAL = 0x4dff9a


def _cross(size, depth, c, rot=(0, 0, 0)):
    a, b = size / 2, size / 6
    return pan([(-b, -a), (b, -a), (b, -b), (a, -b), (a, b), (b, b), (b, a), (-b, a), (-b, b), (-a, b), (-a, -b), (-b, -b)], depth, c, rot, 0.003)


# ------------------------------------------------------------------ A: pocket healer

def a():
    m = Model('medic-a', L.humanoid_bones(1.0) + [('swayL', 'chest', (-0.08, 0.10, -0.15)), ('swayR', 'chest', (0.08, 0.10, -0.15))])
    pink, card, white, gold, skin, mint = 0xf08cb0, 0xc79a62, 0xf2f0ea, 0xe8c04a, 0xd9a88a, 0x6fd6b0
    P.trunk(m, lambda p: mix(pink, 0xe06a96, (np.abs(np.abs(p[:, 0]) - (1.46 - p[:, 1]) * 0.55) < 0.012) * (p[:, 1] > 1.26) * (p[:, 2] > 0) * 0.8), 1.0, fold=0.006, seed=5, neck=False)
    for s in S2:      # short sleeves, bare arms
        x = s * 0.26
        f = Field(); f.limb([(x - s * 0.08, 1.40, 0), (x, 1.36, 0), (x + s * 0.01, 1.2, 0)], [0.075, 0.08, 0.077]); f.push(cloth(0.005, 12, 6)); f.cut(B, (x, 1.08, 0), (0.2, 0.1, 0.2), blend=0.006)
        m.put(sculpt(f, (x - 0.17, 1.15, -0.12), (x + 0.17, 1.5, 0.12), 0.0075, 800), pink, 'cloth', ['chest', f'upper{side(s)}'])
    P.arms(m, skin, (0.055, 0.05, 0.043, 0.047, 0.032), rough=0.0)
    P.trousers(m, pink, 1.0, (0.095, 0.09, 0.078, 0.078), bottom=0.12, seed=9)
    # Foam clogs, socks.
    for s, d in ((-1, 'L'), (1, 'R')):
        x = s * 0.13
        f = Field(); f.add(E, (x, 0.055, 0.04), (0.062, 0.06, 0.125)); f.add(E, (x, 0.06, 0.12), (0.066, 0.055, 0.07), blend=0.03); f.cut(B, (x, -0.1, 0), (0.2, 0.1, 0.4)); f.cut(E, (x, 0.13, -0.04), (0.045, 0.06, 0.07), blend=0.01)
        m.put(sculpt(f, (x - 0.1, -0.01, -0.12), (x + 0.1, 0.14, 0.22), 0.006, 900), mint, 'rubber', f'foot{d}')
        for i in range(7):
            t = (i - 3) * 0.42
            m.put(ball((x + math.sin(t) * 0.038, 0.108 - abs(t) * 0.008, 0.11 + math.cos(t) * 0.022), 0.0075, 6), 0x2a5a4a, 'rubber', f'foot{d}')
        m.put(L.ring('strap', (x, 0.075, -0.03), (0.057, 0.066), 0.018, 0.006, segments=20, rot=(-0.4, 0, 0)), mint, 'rubber', f'foot{d}')
        m.put(tub((x, 0.05, -0.012), (x, 0.15, -0.012), 0.043, 14), white, 'cloth', f'foot{d}')
    # Wings cut out of a removal box, on elastic.
    for s, d in ((-1, 'L'), (1, 'R')):
        out = [(0.0, 0.0), (0.14, 0.18), (0.32, 0.36), (0.50, 0.44), (0.56, 0.38), (0.50, 0.30), (0.52, 0.20), (0.44, 0.15), (0.45, 0.04), (0.36, 0.01), (0.36, -0.10), (0.26, -0.10), (0.24, -0.20), (0.12, -0.16), (0.02, -0.12)]
        for k, (col, dz, sc) in enumerate(((card, 0, 1.0), (white, 0.009, 0.86))):
            q = [(s * (0.02 + (u - 0.02) * sc), v * sc + 0.02 * k) for u, v in out]
            o = K.refine(pan(q if s > 0 else q[::-1], 0.008, (0, 0, dz), bev=0.002), 0.05)
            L.place(o, (s * 0.07, 1.30, -0.165), (0.05, s * 0.35, 0))
            m.put(o, (lambda p: mix(card, 0x8a6238, np.clip(fbm(p, 9, 2, 3) + 0.2, 0, 1) * 0.5)) if k == 0 else (lambda p: mix(white, 0xd8cdb8, np.clip(fbm(p, 14, 2, 5) + 0.1, 0, 1) * 0.6)), 'cloth', f'sway{d}')
        for u, v, r_ in ((0.30, 0.20, 0.03), (0.22, 0.03, 0.025)):
            o = pan([(u + 0.14 * s * 0, v), (u + 0.12, v + 0.03), (u + 0.12, v + 0.055), (u, v + 0.025)][::1], 0.006, (0, 0, 0.018), bev=0)
            if s < 0:
                o = L.mirror_x(o)
            L.place(o, (s * 0.07, 1.30, -0.165), (0.05, s * 0.35, 0))
            m.put(o, 0xb7bcc2, 'polymer', f'sway{d}')
        m.put(L.strap('elastic', [(s * 0.1, 1.42, -0.12), (s * 0.13, 1.475, -0.02), (s * 0.13, 1.42, 0.09), (s * 0.16, 1.26, 0.13), (s * 0.19, 1.2, 0.02), (s * 0.12, 1.2, -0.14)], 0.02, 0.006, None, (0, 0.3, 1)), white, 'cloth', 'chest')
    # Head: bun, mask with a drawn-on smile, halo on a coat hanger.
    P.head(m, skin, iris=0x2a6a4a)
    f = Field(); f.add(E, (0, 1.70, -0.022), (0.113, 0.113, 0.115)); f.add(E, (0, 1.82, -0.06), (0.062, 0.055, 0.062), blend=0.02); f.cut(E, (0, 1.645, 0.10), (0.092, 0.085, 0.085), blend=0.02); f.cut(B, (0, 1.52, 0), (0.2, 0.09, 0.2), blend=0.01)
    f.push(lambda p: -0.008 * np.abs(noise(p, (60, 20, 14), 3)))
    m.put(sculpt(f, (-0.15, 1.58, -0.17), (0.15, 1.9, 0.13), 0.0065, 2200), lambda p: mix(0x8a3f9a, 0xd06ab0, np.clip(noise(p, (60, 20, 14), 3) + 0.4, 0, 1)), 'fur', 'head')
    for s in S2:
        f = Field(); f.limb([(s * 0.10, 1.70, 0.04), (s * 0.125, 1.60, 0.05), (s * 0.115, 1.50, 0.065)], [0.02, 0.024, 0.004]); m.put(sculpt(f, (s * 0.11 - 0.05, 1.48, 0), (s * 0.11 + 0.05, 1.74, 0.11), 0.006, 260), 0xb458a8, 'fur', 'head')
    f = Field(); f.add(E, (0, 1.605, 0.055), (0.082, 0.056, 0.076)); f.cut(E, (0, 1.605, 0.03), (0.076, 0.052, 0.07)); f.cut(B, (0, 1.6, -0.03), (0.2, 0.2, 0.05)); f.push(lambda p: 0.002 * np.sin(p[..., 1] * 260))
    m.put(sculpt(f, (-0.1, 1.53, 0), (0.1, 1.67, 0.15), 0.0052, 700), 0x9fd8e8, 'cloth', 'head')
    m.put(cable([(-0.034, 1.612, 0.127), (-0.018, 1.597, 0.133), (0, 1.592, 0.1355), (0.018, 1.597, 0.133), (0.034, 1.612, 0.127)], 0.003, 6), 0x2a2c30, 'cloth', 'head')
    for s in S2:
        m.put(cable([(s * 0.075, 1.63, 0.08), (s * 0.1, 1.655, 0.03), (s * 0.112, 1.66, -0.01)], 0.003, 5), white, 'cloth', 'head')
    m.put(cable([(0, 1.76, -0.13), (0, 1.88, -0.16), (0, 1.985, -0.13)], 0.0045, 6), 0xb7bcc2, 'metal', 'head')
    m.put(cable([(math.sin(t) * 0.135, 1.985 + 0.02 * math.cos(t), math.cos(t) * 0.13) for t in np.linspace(0, math.tau, 26)], 0.0155, 9, 2), 0xffd94a, 'glow', 'head')
    # Name badge, bumbag of plasters, a green cross, stethoscope.
    m.put(L.ring('bag', (0, 0.975, 0), (0.172, 0.132), 0.03, 0.006, segments=30), 0x2a2c30, 'cloth', 'hips')
    m.put(bx((0.19, 0.1, 0.07), (0, 0.965, 0.15), bev=0.025, seg=3), mint, 'cloth', 'hips')
    m.put(_cross(0.055, 0.008, (0, 0.967, 0.187)), white, 'cloth', 'hips')
    m.put(_cross(0.075, 0.010, (-0.085, 1.30, 0.134), (-0.1, -0.2, 0)), HEAL, 'glow', 'chest')
    m.put(cable([(-0.10, 1.46, 0.02), (-0.06, 1.38, 0.115), (-0.02, 1.22, 0.142), (0.04, 1.17, 0.14), (0.07, 1.26, 0.142), (0.07, 1.38, 0.118), (0.10, 1.46, 0.02), (0.0, 1.50, -0.08), (-0.10, 1.46, 0.02)], 0.0065, 7), 0x3a6ea5, 'rubber', 'chest')
    m.put(lat([(0, 0.024), (0.012, 0.024), (0.014, 0.0)], (0.02, 1.165, 0.142), 'z', 18), 0xc8ccd0, 'metal', 'chest')
    for i, (x, y, rz) in enumerate(((0.13, 1.12, 0.5), (0.05, 1.05, -0.6), (-0.12, 1.08, 0.2))):
        m.put(bx((0.062, 0.02, 0.004), (x, y, 0.118 - abs(x) * 0.28 + 0.013), rot=(0, x * 2, rz), bev=0.002), 0xe8c79a, 'cloth', 'torso')
    # The hairdryer.
    g = P.hand(m)
    g(lat([(-0.08, 0.0), (-0.075, 0.035), (-0.05, 0.052), (0.0, 0.056), (0.05, 0.05), (0.10, 0.036), (0.22, 0.032), (0.225, 0.036), (0.24, 0.036), (0.24, 0.028)], (0, 0.075, 0), 'z', 24), 0xf2f0ea, 'polymer')
    g(lat([(0.22, 0.029), (0.236, 0.02), (0.238, 0.0)], (0, 0.075, 0), 'z', 20), HEAL, 'glow')
    g(lat([(0.0, 0.0575), (0.022, 0.0555)], (0, 0.075, 0), 'z', 24), pink, 'polymer')
    g(lat([(-0.082, 0.028), (-0.084, 0.0)], (0, 0.075, 0), 'z', 18), 0x2a2c30, 'rubber')
    g(bx((0.036, 0.16, 0.045), (0, -0.03, 0.0), rot=(-0.12, 0, 0), bev=0.014, seg=3), 0xf2f0ea, 'polymer')
    g(bx((0.012, 0.03, 0.01), (0, 0.01, 0.028)), P.HOSTILE, 'polymer')
    g(_cross(0.05, 0.004, (0.055, 0.075, 0.03), (0, math.pi / 2, 0)), HEAL, 'glow')
    g(_cross(0.05, 0.004, (-0.055, 0.075, 0.03), (0, math.pi / 2, 0)), HEAL, 'glow')
    m.put(cable([(0.26, 0.74, -0.09), (0.30, 0.62, -0.12), (0.27, 0.52, -0.1), (0.29, 0.46, -0.06)], 0.006, 6), 0x2a2c30, 'rubber', 'foreR')
    m.put(bx((0.026, 0.035, 0.02), (0.292, 0.445, -0.055)), 0x2a2c30, 'rubber', 'foreR')
    K.gloves(m, 0x7ab8e8, 'rubber', scale=0.94)
    K.armband(m, 1.13, r=0.057)
    return m


# ------------------------------------------------------------------ B: the field surgeon

def b():
    m = Model('medic-b', L.humanoid_bones(1.0) + [('swayB', 'chest', (0.0, 0.42, -0.24))])
    coat, rubber, steel, blood, dark = 0xdedbd0, 0x4a5a50, 0x8a9198, 0x7d1420, 0x2b2e32
    stain = lambda p: mix(P.grimy(coat, 0x6a5a48, 0.45, 0.75, 0.5)(p), blood, np.clip(fbm(p, (7, 5, 7), 3, 11) * 2.0 - 0.75, 0, 1) * (p[:, 2] > 0.0) * 0.8)
    f = Field()
    f.add(E, (0, 1.26, 0), (0.202, 0.185, 0.133)); f.add(E, (0, 1.04, 0), (0.165, 0.15, 0.12), blend=0.07)
    for s in S2: f.add(E, (s * 0.17, 1.39, 0), (0.09, 0.07, 0.078), blend=0.05)
    f.add(P.skirt(1.02, 0.46, 0.165, 0.265, (0.01, 0.13), 7, 0.015, thick=0.013, deep=1.12, seed=3), blend=0.02)
    f.push(cloth(0.0055, (8, 5, 8), 14))
    m.put(sculpt(f, (-0.4, 0.42, -0.34), (0.4, 1.52, 0.34), 0.0085, 6000), stain, 'cloth', K.TRUNK + ['thighL', 'thighR'])
    K.sleeves(m, coat, (0.078, 0.07, 0.07, 0.066), seed=14, wrist=0.98)
    m.put(L.ring('collar', (0, 1.465, -0.01), (0.078, 0.078), 0.045, 0.012, segments=24, rot=(0.12, 0, 0)), coat, 'cloth', 'chest')
    # Rubber apron, wet.
    ap = [(-0.075, 1.40), (0.075, 1.40), (0.10, 1.26), (0.165, 1.12), (0.18, 0.62), (0.15, 0.56), (-0.15, 0.56), (-0.18, 0.62), (-0.165, 1.12), (-0.10, 1.26)]
    o = K.refine(pan(ap[::-1], 0.010, (0, 0, 0.183), bulge=lambda u, v: -1.5 * u * u + 0.012 * math.sin(v * 9) - 0.10 * max(0, v - 1.28) + (0.05 * (1.0 - v) if v < 1.0 else 0)), 0.04)
    def apron(p):
        run = np.clip(noise(p * np.array((1, 0.12, 1)), 26, 4) * 1.5 + (p[:, 1] - 0.95) * 0.9 + 0.1, 0, 1)
        return mix(rubber, blood, run)
    m.put(o, apron, 'wet', ['chest', 'torso', 'hips'])
    m.put(L.ring('tie', (0, 1.06, 0), (0.168, 0.137), 0.02, 0.006, segments=30), 0xc9c2b0, 'cloth', 'torso')
    for i, x in enumerate((-0.09, -0.045, 0.0, 0.05, 0.095)):      # a roll of instruments
        z = 0.204 - 1.5 * x * x
        m.put(tub((x, 0.86, z + 0.012), (x, 1.02, z + 0.012), 0.0055, 7), 0xc8ccd0, 'metal', 'hips')
        tip = [(0.0, 1.02), (0.016, 1.06), (0.0, 1.09), (-0.006, 1.03)] if i % 2 else [(-0.012, 1.02), (0.012, 1.02), (0.012, 1.055), (-0.012, 1.055)]
        m.put(pan([(x + u, v) for u, v in tip], 0.005, (0, 0, z + 0.012), bev=0.001), 0xc8ccd0, 'metal', 'hips')
    m.put(K.refine(pan([(-0.125, 0.85), (0.125, 0.85), (0.125, 0.95), (-0.125, 0.95)], 0.014, (0, 0, 0.208), bulge=lambda u, v: -1.5 * u * u), 0.04), 0x5a4030, 'leather', 'hips')
    P.arms(m, 0xb98a74, (0.05, 0.046, 0.044, 0.05, 0.034), rough=0.0)
    P.trousers(m, 0x3a4048, 1.0)
    K.boots(m, 0x4a5a50, sole=0x20262a, finish='rubber', height=0.26, width=0.06)

    # The rack: a steel frame with six bags that light the coat from behind.
    k = lambda o, c, f_='metal', b_='torso': m.put(o, c, f_, b_)
    k(bx((0.26, 0.34, 0.09), (0, 1.22, -0.205), bev=0.02), dark, 'polymer')
    for s in S2:
        k(cable([(s * 0.11, 1.05, -0.26), (s * 0.13, 1.5, -0.27), (s * 0.16, 1.93, -0.26)], 0.011, 10), steel)
        k(cable([(s * 0.16, 1.93, -0.26), (s * 0.25, 1.96, -0.26), (s * 0.31, 1.92, -0.25)], 0.009, 8), steel)
    k(tub((-0.16, 1.93, -0.26), (0.16, 1.93, -0.26), 0.01, 10), steel)
    k(tub((-0.13, 1.5, -0.27), (0.13, 1.5, -0.27), 0.008, 8), steel)
    for i, (x, y, tall) in enumerate(((-0.30, 1.74, 0.24), (-0.10, 1.76, 0.24), (0.10, 1.76, 0.24), (0.30, 1.74, 0.24))):
        col = 0xff2a34 if i % 3 else HEAL
        f = Field(); f.add(B, (x, y, -0.25), (0.062, tall / 2 - 0.02, 0.018), 0.022); f.push(lambda p: 0.004 * noise(p, 18, 3))
        k(sculpt(f, (x - 0.1, y - 0.16, -0.31), (x + 0.1, y + 0.16, -0.19), 0.0068, 500), col, 'glow')
        k(bx((0.13, 0.018, 0.028), (x, y + tall / 2, -0.25)), 0xe8e6de, 'polymer')
        k(bx((0.07, 0.07, 0.004), (x, y + 0.02, -0.225)), 0xe8e6de, 'polymer')
        k(cable([(x, y - 0.12, -0.25), (x * 0.9, y - 0.25, -0.30), (x * 0.5, 1.34, -0.27)], 0.007, 7), col, 'wet')
    for x in (-0.07, 0.07):
        k(lat([(0, 0.032), (0.016, 0.034), (0.02, 0.028), (0.016, 0.0)], (x, 1.28, -0.25), 'z', 20, rot=(0, math.pi, 0)), 0xe8e6de, 'polymer')
    k(cable([(0.12, 1.14, -0.23), (0.30, 1.02, -0.22), (0.35, 0.86, -0.12), (0.30, 0.78, -0.045)], 0.015, 10), HEAL, 'wet', lambda p: {'torso': 1 - K.smooth01(1.12, 0.92, p[:, 1]), 'foreR': K.smooth01(1.12, 0.92, p[:, 1])})
    # Face: surgeon's cap, brass loupes, a mask that has seen things.
    P.head(m, 0xb98a74, eyes=False)
    f = Field(); f.add(E, (0, 1.725, -0.012), (0.116, 0.10, 0.124)); f.cut(B, (0, 1.58, 0), (0.2, 0.11, 0.2), blend=0.008); f.push(cloth(0.004, 18, 3))
    m.put(sculpt(f, (-0.15, 1.66, -0.16), (0.15, 1.86, 0.14), 0.0065, 1100), 0x5f8a7c, 'cloth', 'head')
    f = Field(); f.add(E, (0, 1.605, 0.045), (0.088, 0.066, 0.086)); f.push(lambda p: 0.0025 * np.sin(p[..., 1] * 230))
    m.put(sculpt(f, (-0.12, 1.52, -0.06), (0.12, 1.69, 0.16), 0.0058, 800), lambda p: mix(0x5f8a7c, blood, np.clip(fbm(p, 24, 2, 3) * 1.7 - 0.35, 0, 1)), 'cloth', 'head')
    m.put(L.ring('band', (0, 1.678, -0.002), (0.105, 0.116), 0.022, 0.006, segments=28), 0x3a271a, 'leather', 'head')
    for s, ln in ((-1, 0.055), (1, 0.085)):
        c = (s * 0.041, 1.677, 0.098)
        m.put(lat([(0, 0.033), (ln * 0.5, 0.033), (ln * 0.5, 0.027), (ln, 0.027), (ln, 0.02)], c, 'z', 22, rot=(0, s * 0.08, 0)), 0xb08a3e, 'metal', 'head')
        m.put(lat([(ln - 0.006, 0.021), (ln - 0.001, 0.0)], c, 'z', 20, rot=(0, s * 0.08, 0)), HEAL, 'glow', 'head')
    m.put(P.disc(0.045, 0.006, (0, 1.78, 0.115), (-0.35, 0, 0)), 0xc8ccd0, 'metal', 'head')
    m.put(P.disc(0.012, 0.008, (0, 1.78, 0.117), (-0.35, 0, 0), 14), dark, 'metal', 'head')
    # A syringe the size of a leg.
    g = P.hand(m)
    g(lat([(0.0, 0.0), (0.0, 0.05), (0.02, 0.05), (0.02, 0.043), (0.25, 0.043), (0.25, 0.05), (0.27, 0.05), (0.285, 0.018), (0.33, 0.012), (0.33, 0.0)], (0, 0.07, 0), 'z', 24), 0xbfe8d4, 'glass')
    g(lat([(0.02, 0.0), (0.022, 0.034), (0.20, 0.034), (0.202, 0.0)], (0, 0.07, 0), 'z', 20), HEAL, 'glow')
    for z in (0.0, 0.25):
        g(lat([(z, 0.044), (z, 0.052), (z + 0.022, 0.052), (z + 0.022, 0.044)], (0, 0.07, 0), 'z', 24, closed=True), steel, 'metal')
    g(tub((0, 0.07, -0.15), (0, 0.07, 0.02), 0.013, 10), steel, 'metal')
    g(P.disc(0.042, 0.014, (0, 0.07, -0.155)), steel, 'metal')
    g(tub((0, 0.07, 0.3), (0, 0.07, 0.48), 0.005, 8), 0xe6e8ea, 'metal')
    g(bx((0.03, 0.13, 0.045), (0, -0.02, 0.0), rot=(-0.12, 0, 0), bev=0.01), dark, 'polymer')
    for i in range(6):
        g(bx((0.02, 0.003, 0.004), (0.03, 0.10, 0.04 + 0.03 * i)), dark, 'polymer')
    K.gloves(m, 0x8a2430, 'rubber')
    K.armband(m, 1.2, r=0.093)
    return m


# ------------------------------------------------------------------ C: the plague doctor

def c():
    m = Model('medic-c', L.humanoid_bones(0.95) + [('swayH', 'foreR', (0.0, -0.36, 0.03))], sigma=0.03)
    black, brown, brass, bone = 0x24262a, 0x4a3424, 0xa8853c, 0xd9ceb4
    f = Field()
    f.add(E, (0, 1.26, 0), (0.18, 0.19, 0.125)); f.add(E, (0, 1.04, 0), (0.15, 0.15, 0.115), blend=0.07)
    for s in S2: f.add(E, (s * 0.15, 1.38, 0), (0.085, 0.07, 0.078), blend=0.05)
    f.add(P.skirt(1.02, 0.03, 0.15, 0.31, (0.0, 0.03), 8, 0.024, 0.010, 1.0, rag=0.03, seed=4), blend=0.03)
    f.push(cloth(0.008, (8, 4, 8), 21))
    legs = ['hips', 'torso', 'chest', 'thighL', 'thighR', 'shinL', 'shinR']
    m.put(sculpt(f, (-0.42, 0.0, -0.40), (0.42, 1.52, 0.40), 0.0095, 8500), P.grimy(black, 0x5a4a36, 0.02, 0.6, 0.8, 6), 'cloth', legs)
    # Capelet over the shoulders, ragged.
    f = Field()
    def cape(p):
        t = np.clip((1.50 - p[..., 1]) / 0.40, 0, 1)
        ang = np.arctan2(p[..., 0], p[..., 2])
        r = 0.09 + 0.27 * np.sqrt(t) + 0.012 * t * np.sin(ang * 9)
        d = np.abs(np.hypot(p[..., 0] * 0.90, p[..., 2] * 1.35) - r) - 0.010
        return np.maximum(np.maximum(d, p[..., 1] - 1.51), 1.10 + 0.035 * np.abs(np.sin(ang * 5.5)) - p[..., 1]) * 0.75
    f.add(cape); f.push(cloth(0.006, (9, 5, 9), 8))
    m.put(sculpt(f, (-0.45, 1.05, -0.34), (0.45, 1.54, 0.34), 0.0088, 4200), P.worn(0x33302e, 0x5a4a36, 0.5, 9), 'leather', ['chest', 'upperL', 'upperR'])
    K.sleeves(m, black, (0.074, 0.072, 0.085, 0.092), seed=22, fold=0.007, wrist=0.84)
    # The mask: a long waxed beak, brass-rimmed lenses, stitches.
    f = Field()
    f.add(E, (0, 1.65, 0.0), (0.108, 0.135, 0.12))
    f.limb([(0, 1.64, 0.07), (0, 1.62, 0.18), (0, 1.565, 0.29), (0, 1.48, 0.375)], [0.078, 0.055, 0.034, 0.007], blend=0.035)
    f.add(R, (0, 1.55, -0.01), (0, 1.44, -0.01), 0.075, 0.095, blend=0.03)
    f.push(lambda p: -0.004 * fbm(p, 22, 2, 5))
    wax = lambda p: mix(0xcbbd9a, 0x7a6644, np.clip(0.3 + fbm(p, 13, 3, 5) + K.smooth01(0.2, 0.36, p[:, 2]) * 0.7, 0, 1))
    m.put(sculpt(f, (-0.14, 1.38, -0.15), (0.14, 1.80, 0.41), 0.0066, 3000), wax, 'leather', ['head', 'chest'])
    for i in range(9):
        z = 0.10 + i * 0.028
        y = 1.64 + 0.075 - (z - 0.07) * 0.40 - max(0, z - 0.18) * 0.42
        m.put(bx((0.022 - i * 0.001, 0.005, 0.006), (0, y, z), rot=(0.5, 0, 0.2 * (-1) ** i), bev=0.001), 0x2a1c12, 'cloth', 'head')
    for s in S2:
        c = (s * 0.058, 1.685, 0.092)
        m.put(lat([(0, 0.041), (0.016, 0.041), (0.022, 0.035), (0.016, 0.029)], c, 'z', 24, rot=(-0.05, s * 0.5, 0)), brass, 'metal', 'head')
        m.put(lat([(0.01, 0.03), (0.02, 0.0)], c, 'z', 20, rot=(-0.05, s * 0.5, 0)), 0x5dffa6, 'glow', 'head')
        m.put(L.strap('strap', [(s * 0.085, 1.68, 0.075), (s * 0.115, 1.69, 0.0), (s * 0.08, 1.70, -0.10), (0, 1.70, -0.125)], 0.018, 0.006, None, (s, 0, 0.2)), brown, 'leather', 'head')
    # The hat: a brim like a table.
    o = lat([(0.0, 0.31), (0.012, 0.31), (0.018, 0.16), (0.035, 0.135), (0.12, 0.122), (0.17, 0.112), (0.185, 0.09), (0.18, 0.0)], (0, 0, 0), 'y', 44)
    q = L.game_coords(o); r_ = np.hypot(q[:, 0], q[:, 2]); q[:, 1] += np.where(r_ > 0.15, -0.35 * (r_ - 0.15) + 0.05 * np.cos(2 * np.arctan2(q[:, 0], q[:, 2])) * (r_ - 0.15) / 0.16, 0); L.set_game_coords(o, q)
    L.place(o, (0, 1.735, -0.01), (-0.06, 0, 0.05))
    m.put(K.refine(o, 0.05), P.worn(0x1c1d20, 0x4a4038, 0.6, 9), 'cloth', 'head')
    m.put(L.ring('hatband', (0.0, 1.785, -0.012), (0.137, 0.137), 0.028, 0.006, segments=30, rot=(-0.06, 0, 0.05)), P.HOSTILE, 'cloth', 'head')
    # Belts of vials, a book of names, bones on a string.
    m.put(L.ring('belt', (0, 1.0, 0), (0.168, 0.14), 0.05, 0.012, segments=32), brown, 'leather', 'hips')
    m.put(L.strap('bandolier', [(-0.17, 1.33, 0.14), (-0.06, 1.22, 0.165), (0.06, 1.10, 0.155), (0.15, 1.0, 0.11)], 0.05, 0.012, None, (0, 0, 1)), brown, 'leather', 'torso')
    for i in range(6):
        t = i / 5
        x, y, z = -0.14 + 0.26 * t, 1.31 - 0.27 * t, 0.168 + 0.012 * math.sin(t * 3)
        col = (HEAL, 0xffc24a, 0x7ad0ff)[i % 3]
        m.put(lat([(-0.03, 0.0), (-0.028, 0.012), (0.012, 0.012), (0.018, 0.006), (0.026, 0.006)], (x, y, z), 'y', 12, rot=(0, 0, 0.75)), col, 'glow', 'torso')
        m.put(tub((x - 0.018, y + 0.019, z), (x - 0.027, y + 0.028, z), 0.007, 8), 0x8a6a44, 'wood', 'torso')
    m.put(bx((0.05, 0.16, 0.12), (-0.2, 0.90, 0.03), rot=(0, 0, 0.12), bev=0.01), brown, 'leather', 'hips')
    m.put(bx((0.042, 0.145, 0.125), (-0.2, 0.90, 0.034), rot=(0, 0, 0.12), bev=0.004), 0xd8cba8, 'cloth', 'hips')
    # The hook and its lantern.
    x = 0.26 * 0.95
    m.put(cable([(x, 0.90, 0.07), (x, 0.70, 0.03), (x, 0.60, 0.03), (x, 0.50, 0.03)], 0.012, 9), 0x33302e, 'steel', 'foreR')
    m.put(cable([(x, 0.90, 0.07), (x, 0.94, 0.12), (x, 0.89, 0.165), (x, 0.84, 0.14)], [0.012, 0.012, 0.010, 0.004], 9), 0x33302e, 'steel', 'foreR')
    lan = lambda o, c, f_='metal': m.put(o, c, f_, 'swayH')
    y = 0.36
    lan(L.ring('loop', (x, y + 0.125, 0.03), (0.02, 0.02), 0.008, 0.006, axis='z', segments=16), brass)
    lan(lat([(0.05, 0.075), (0.06, 0.075), (0.095, 0.03), (0.11, 0.012), (0.112, 0.0)], (x, y, 0.03), 'y', 6), brass)
    lan(lat([(-0.10, 0.0), (-0.10, 0.06), (-0.085, 0.072), (-0.075, 0.07), (-0.07, 0.0)], (x, y, 0.03), 'y', 6), brass)
    lan(lat([(-0.07, 0.044), (-0.03, 0.054), (0.02, 0.05), (0.05, 0.036)], (x, y, 0.03), 'y', 14), HEAL, 'glow')
    for i in range(6):
        t = math.tau * i / 6
        lan(tub((x + math.cos(t) * 0.066, y - 0.075, 0.03 + math.sin(t) * 0.066), (x + math.cos(t) * 0.068, y + 0.055, 0.03 + math.sin(t) * 0.068), 0.005, 6), brass)
    K.gloves(m, 0x3a2a1f, 'leather')
    K.boots(m, 0x1f1b18, height=0.17)
    K.armband(m, 1.16, r=0.095)
    return m
