"""PACK LEADER: roars, and every B-Rusher in earshot gets faster. A blade of its own."""

import math

import numpy as np

import kit as K
import parts as P
from kit import B, E, R, Field, L, Model, ball, block, cable, cloth, fbm, hull, mix, noise, ridges, sculpt
from parts import S2, bx, lat, pan, side, spike, tub

GOLD = 0xe2b12a


# ------------------------------------------------------------------ A: team mascot

def a():
    m = Model('packleader-a', L.humanoid_bones(1.0) + [('swayT', 'hips', (0, 0.06, -0.12)), ('jaw', 'head', (0, 0.10, 0.02))], sigma=0.028)
    fur, pale, jersey, red = 0x7a828c, 0xd8dadc, GOLD, 0xb3202a
    fuzz = lambda amt=0.008: (lambda p: -amt * np.abs(noise(p, (55, 30, 55), 3)))
    pelt = lambda p: mix(fur, 0x5e666f, np.clip(0.4 + noise(p, (30, 14, 30), 4), 0, 1))
    # A pear of a suit under a football shirt.
    f = Field(); f.add(E, (0, 1.25, 0), (0.225, 0.2, 0.165)); f.add(E, (0, 1.02, 0.01), (0.235, 0.2, 0.195), blend=0.09); f.add(E, (0, 0.88, 0), (0.21, 0.12, 0.18), blend=0.06)
    for s in S2: f.add(E, (s * 0.18, 1.38, 0), (0.10, 0.08, 0.09), blend=0.05)
    f.push(fuzz()); m.put(sculpt(f, (-0.34, 0.72, -0.26), (0.34, 1.52, 0.26), 0.0088, 3600), pelt, 'fur', K.TRUNK)
    f = Field(); f.add(E, (0, 1.25, 0), (0.236, 0.21, 0.178)); f.add(E, (0, 1.04, 0.01), (0.246, 0.2, 0.207), blend=0.09)
    for s in S2: f.limb([(s * 0.15, 1.38, 0), (s * 0.27, 1.355, 0), (s * 0.30, 1.21, 0)], [0.10, 0.112, 0.118], blend=0.04)
    f.push(cloth(0.007, (8, 6, 8), 7)); f.cut(B, (0, 0.80, 0), (0.5, 0.115, 0.5), blend=0.006); f.cut(E, (0, 1.50, 0.02), (0.12, 0.08, 0.13), blend=0.01)
    for s in S2: f.cut(B, (s * 0.36, 1.05, 0), (0.13, 0.10, 0.2), blend=0.006)
    def shirt(p):
        k = (np.abs(p[:, 0]) > 0.20) & (p[:, 1] < 1.2)
        return mix(jersey, red, (k | (p[:, 1] < 0.945)) * 1.0)
    planes = [((x, 0, 0), (1, 0, 0)) for x in (-0.2, 0.2)] + [((0, 0.945, 0), (0, 1, 0))]
    m.put(K.slice_(sculpt(f, (-0.46, 0.88, -0.27), (0.46, 1.52, 0.27), 0.0088, 4200), planes), shirt, 'cloth', ['hips', 'torso', 'chest', 'upperL', 'upperR'], crisp=True)
    num = lambda t, h, c, r: m.put(K.text(t, h, 0.008, c, r), red, 'cloth', 'chest')
    num('01', 0.22, (0, 1.12, 0.213), (0.0, 0, 0)); num('01', 0.22, (0, 1.16, -0.2), (0, math.pi, 0)); num('ALPHA', 0.075, (0, 1.32, -0.178), (0.12, math.pi, 0))
    for s, d in ((-1, 'L'), (1, 'R')):
        x = s * 0.26
        f = Field(); f.limb([(x, 1.36, 0), (x + s * 0.015, 1.18, 0), (x, 1.06, 0), (x, 0.82, 0.01)], [0.085, 0.09, 0.086, 0.08]); f.push(fuzz(0.01))
        m.put(sculpt(f, (x - 0.14, 0.76, -0.14), (x + 0.14, 1.46, 0.14), 0.0085, 1300), pelt, 'fur', [f'upper{d}', f'fore{d}'])
    # Baggy legs, enormous foam feet.
    f = Field()
    for s in S2:
        x = s * 0.13
        f.limb([(x * 0.9, 0.84, 0), (x, 0.60, 0.01), (x, 0.42, 0.01), (x, 0.17, 0)], [0.125, 0.12, 0.112, 0.112], blend=0.03)
    f.push(lambda p: fuzz()(p) - 0.010 * np.sin(p[..., 1] * 42) * K.smooth01(0.5, 0.3, p[..., 1]))
    m.put(sculpt(f, (-0.3, 0.06, -0.17), (0.3, 0.98, 0.17), 0.0088, 2600), pelt, 'fur', K.LEGS)
    for s, d in ((-1, 'L'), (1, 'R')):
        x = s * 0.14
        f = Field(); f.add(E, (x, 0.07, 0.08), (0.105, 0.085, 0.17))
        for k in (-1, 0, 1): f.add(E, (x + k * 0.058, 0.06, 0.225), (0.038, 0.058, 0.045), blend=0.015)
        f.push(fuzz(0.006)); f.cut(B, (x, -0.1, 0), (0.3, 0.1, 0.5))
        m.put(sculpt(f, (x - 0.13, -0.01, -0.12), (x + 0.13, 0.18, 0.3), 0.0078, 1200), lambda p: mix(pelt(p), pale, K.smooth01(0.16, 0.22, p[:, 2])), 'fur', f'foot{d}')
    # The head: far too big, one eye loose, a tongue sewn on.
    f = Field()
    f.add(E, (0, 1.72, 0.0), (0.225, 0.205, 0.20)); f.add(E, (0, 1.665, 0.17), (0.125, 0.09, 0.14), blend=0.05)
    for s in S2:
        f.limb([(s * 0.13, 1.86, -0.02), (s * 0.165, 1.99, -0.03), (s * 0.185, 2.10, -0.035)], [0.065, 0.045, 0.012], blend=0.03)
        f.add(E, (s * 0.19, 1.65, 0.05), (0.07, 0.075, 0.07), blend=0.04)
        f.cut(E, (s * 0.158, 1.98, 0.02), (0.022, 0.075, 0.03), blend=0.01)
    f.push(fuzz(0.009))
    def face(p):
        light = np.clip(K.smooth01(1.70, 1.64, p[:, 1]) * (p[:, 2] > 0.0) + (np.hypot(p[:, 0], p[:, 1] - 1.665) < 0.09) * (p[:, 2] > 0.2), 0, 1)
        return mix(pelt(p), pale, light)
    m.put(sculpt(f, (-0.3, 1.48, -0.23), (0.3, 2.13, 0.34), 0.0092, 6000), face, 'fur', 'head')
    m.put(ball((0, 1.72, 0.305), (0.05, 0.036, 0.035), 16), 0x17181b, 'mask', 'head')
    for s, r_, px in ((-1, 0.062, 0.018), (1, 0.07, -0.012)):
        c = (s * 0.082, 1.80, 0.165)
        m.put(ball(c, (r_, r_ * 1.15, 0.04), 24), 0xfffdf4, 'mask', 'head')
        m.put(ball((c[0] + px, c[1] - 0.01, c[2] + 0.034), (0.022, 0.025, 0.012), 14), 0x111214, 'mask', 'head')
        m.put(bx((0.12, 0.03, 0.03), (s * 0.088, 1.885, 0.175), rot=(0, s * 0.3, s * 0.42), bev=0.012, seg=3), 0x33383f, 'fur', 'head')
    f = Field(); f.add(E, (0, 1.60, 0.16), (0.10, 0.035, 0.12)); m.put(sculpt(f, (-0.14, 1.54, 0.0), (0.14, 1.66, 0.3), 0.0075, 700), 0x7a1c26, 'cloth', 'head')
    f = Field(); f.add(E, (0, 1.575, 0.15), (0.105, 0.032, 0.125)); f.push(fuzz(0.006)); m.put(sculpt(f, (-0.14, 1.52, 0.0), (0.14, 1.63, 0.3), 0.0075, 800), pale, 'fur', 'jaw')
    m.put(cable([(0.02, 1.60, 0.24), (0.035, 1.585, 0.30), (0.045, 1.51, 0.315)], [0.038, 0.038, 0.024], 10, flat=0.3), 0xe06a7a, 'cloth', 'jaw')
    for i in range(6):
        x = (i - 2.5) * 0.034
        m.put(spike((x, 1.635, 0.255 - abs(x) * 0.7), (x, 1.595, 0.262 - abs(x) * 0.7), 0.016, sides=6), 0xfffdf4, 'cloth', 'head')
    m.put(L.ring('sweat', (0, 1.905, -0.01), (0.155, 0.143), 0.045, 0.012, segments=34, rot=(-0.1, 0, 0)), red, 'cloth', 'head')
    f = Field(); f.limb([(0, 0.92, -0.16), (0, 0.80, -0.30), (0, 0.92, -0.42), (0, 1.08, -0.44)], [0.05, 0.075, 0.075, 0.02], blend=0.04); f.push(lambda p: -0.016 * np.abs(noise(p, (30, 18, 30), 5)))
    m.put(sculpt(f, (-0.12, 0.7, -0.54), (0.12, 1.14, -0.1), 0.0088, 1200), lambda p: mix(pelt(p), pale, K.smooth01(1.0, 1.05, p[:, 1])), 'fur', 'swayT')
    # The foam finger.
    x = -0.26
    f = Field(); f.add(B, (x, 0.60, 0.02), (0.035, 0.115, 0.10), 0.035); f.add(R, (x, 0.68, 0.015), (x, 0.80, 0.012), 0.062, 0.07, blend=0.02); f.limb([(x, 0.52, 0.045), (x, 0.22, 0.06)], [0.05, 0.045], blend=0.02); f.limb([(x, 0.60, 0.10), (x, 0.52, 0.17)], [0.04, 0.036], blend=0.02)
    for k in (-1, 0): f.add(E, (x, 0.48, -0.015 + k * 0.055), (0.04, 0.045, 0.034), blend=0.012)
    m.put(sculpt(f, (x - 0.12, 0.14, -0.16), (x + 0.12, 0.90, 0.25), 0.0078, 1500), red, 'cloth', 'foreL')
    for e in S2: m.put(K.text('#1', 0.10, 0.006, (x + e * 0.038, 0.61, 0.02), (math.pi, e * math.pi / 2, 0)), 0xf4f1e8, 'cloth', 'foreL')
    f = Field(); f.add(E, (0.26, 0.775, 0.02), (0.062, 0.068, 0.07)); f.push(fuzz(0.006)); m.put(sculpt(f, (0.16, 0.68, -0.08), (0.36, 0.87, 0.12), 0.0075, 700), pale, 'fur', 'foreR')
    f = Field(); f.add(K.torus, (0, 1.50, 0.0), (0, 1, 0.05), 0.15, 0.04); f.add(E, (-0.12, 1.36, 0.16), (0.05, 0.15, 0.028), blend=0.03); f.push(cloth(0.007, 13, 12))
    m.put(sculpt(f, (-0.23, 1.18, -0.22), (0.23, 1.58, 0.24), 0.0085, 1300), lambda p: mix(red, jersey, (np.sin(np.arctan2(p[:, 0], p[:, 2]) * 11 + p[:, 1] * 40) > 0.2) * 1.0), 'cloth', 'chest')
    return m


# ------------------------------------------------------------------ B: the ringmaster

def b():
    m = Model('packleader-b', L.humanoid_bones(1.0) + [('swayB', 'hips', (0, 0.10, -0.12))], sigma=0.024)
    coat, black, cream, brass = 0x9a1820, 0x1a1b1f, 0xece4d0, 0xc99a34
    P.trunk(m, cream, 1.0, (0.188, 0.175, 0.125), (0.152, 0.15, 0.112), fold=0.003, seed=3)
    # The tailcoat: cut away in front, tails to the calves.
    f = Field()
    f.add(E, (0, 1.26, 0), (0.208, 0.19, 0.142)); f.add(E, (0, 1.06, 0), (0.172, 0.14, 0.13), blend=0.07)
    for s in S2: f.add(E, (s * 0.175, 1.395, 0), (0.095, 0.072, 0.082), blend=0.05)
    f.cut(lambda p: np.where(p[..., 2] > 0, np.abs(p[..., 0]) - (0.028 + 0.13 * np.clip((1.45 - p[..., 1]) / 0.35, 0, 1) * (p[..., 1] > 1.1) + 0.10 * np.clip((1.1 - p[..., 1]) / 0.1, 0, 1)), 1.0), blend=0.006)
    f.cut(B, (0, 0.86, 0), (0.4, 0.11, 0.4), blend=0.006)
    f.push(cloth(0.004, (8, 5, 8), 5))
    m.put(sculpt(f, (-0.32, 0.94, -0.2), (0.32, 1.52, 0.2), 0.008, 3800), coat, 'cloth', K.TRUNK)
    f = Field(); f.add(P.skirt(1.06, 0.26, 0.158, 0.27, waves=6, wave=0.016, thick=0.010, deep=1.1, back=True, seed=1)); f.cut(lambda p: np.abs(p[..., 0]) - 0.012 - 0.03 * np.clip((0.95 - p[..., 1]) / 0.6, 0, 1), blend=0.004)
    f.cut(lambda p: p[..., 2] + 0.02 + 0.16 * np.clip((1.0 - p[..., 1]) / 0.75, 0, 1) - 0.0, blend=0.01) if False else None
    m.put(sculpt(f, (-0.36, 0.2, -0.36), (0.36, 1.1, 0.03), 0.0085, 3200), lambda p: mix(coat, brass, (p[:, 1] < 0.305) * 0.9), 'cloth', 'swayB')
    for s in S2:
        lap = [(s * 0.025, 1.13), (s * 0.085, 1.16), (s * 0.155, 1.32), (s * 0.115, 1.355), (s * 0.12, 1.42), (s * 0.075, 1.46), (s * 0.06, 1.36)][::s]
        m.put(K.refine(pan(lap, 0.014, (0, 0, 0.162), (-0.04, s * 0.15, 0)), 0.05), black, 'cloth', 'chest')
        for i in range(4):      # gold frogging
            y = 1.315 - i * 0.055
            m.put(cable([(s * 0.10, y, 0.152 - 0.0), (s * 0.145, y + 0.006, 0.128), (s * 0.185, y + 0.012, 0.085)], 0.0068, 7), GOLD, 'metal', 'chest')
            m.put(ball((s * 0.098, y, 0.156), 0.0125, 10), brass, 'metal', 'chest')
        x, d = s * 0.26, side(s)
        o = lat([(0, 0.0), (0.0, 0.095), (0.012, 0.10), (0.022, 0.085), (0.03, 0.0)], (x - s * 0.012, 1.425, 0), 'y', 26, rot=(0, 0, -s * 0.25)); m.put(o, GOLD, 'metal', f'upper{d}')
        for i in range(16):
            t = math.tau * i / 16
            q = np.array((x - s * 0.012 + math.cos(t) * 0.097, 1.425 - s * math.cos(t) * 0.097 * 0.25, math.sin(t) * 0.097))
            m.put(tub(tuple(q), tuple(q + np.array((math.cos(t) * 0.008, -0.055, math.sin(t) * 0.008))), 0.006, 5), GOLD, 'metal', f'upper{d}')
        for y in (0.90, 0.925):
            m.put(L.ring('cuff', (x, y, 0.012), (0.066, 0.066), 0.01, 0.006, segments=20), GOLD, 'metal', f'fore{d}')
        m.put(L.ring('shirtcuff', (x, 0.845, 0.012), (0.052, 0.052), 0.03, 0.006, segments=20), cream, 'cloth', f'fore{d}')
        m.put(L.strap('seam', [(s * 0.205, 0.93, 0), (s * 0.215, 0.64, 0.012), (s * 0.195, 0.42, 0.012)], 0.02, 0.006, None, (s, 0, 0)), GOLD, 'cloth', ['hips', f'thigh{d}', f'shin{d}'])
    K.sleeves(m, coat, (0.079, 0.068, 0.066, 0.06), seed=5)
    P.trousers(m, black, 1.0, (0.09, 0.083, 0.064, 0.055), fold=0.004)
    for s, d in ((-1, 'L'), (1, 'R')):
        x = s * 0.13
        m.put(lat([(0.08, 0.06), (0.16, 0.058), (0.30, 0.076), (0.42, 0.078), (0.44, 0.084), (0.445, 0.074)], (x, 0, -0.002), 'y', 22), black, 'leather', f'shin{d}')
        m.put(lat([(0.40, 0.0795), (0.435, 0.0845)], (x, 0, -0.002), 'y', 22), brass, 'metal', f'shin{d}')
    K.boots(m, 0x121315, height=0.14, length=0.3, width=0.054)
    m.put(L.ring('sash', (0, 1.02, 0), (0.158, 0.118), 0.07, 0.01, segments=32), GOLD, 'cloth', 'torso')
    for i in range(3): m.put(ball((0.0, 1.31 - 0.07 * i, 0.128), 0.010, 10), brass, 'metal', 'chest')
    # White face, black smile lines, a moustache you could hang a coat on.
    P.head(m, 0xe6dccb, iris=0xb3202a)
    for s in S2:
        m.put(ball((s * 0.036, 1.673, 0.083), (0.03, 0.03, 0.014), 16), 0x201418, 'cloth', 'head')
        m.put(spike((s * 0.036, 1.65, 0.098), (s * 0.04, 1.595, 0.092), 0.011, sides=6), 0x201418, 'cloth', 'head')
        m.put(cable([(s * 0.004, 1.618, 0.116), (s * 0.045, 1.608, 0.118), (s * 0.095, 1.63, 0.10), (s * 0.115, 1.675, 0.085), (s * 0.095, 1.695, 0.088)], [0.013, 0.015, 0.011, 0.007, 0.002], 9), 0x17120f, 'fur', 'head')
    m.put(spike((0, 1.565, 0.098), (0, 1.50, 0.125), 0.014, sides=7), 0x17120f, 'fur', 'head')
    m.put(cable([(-0.03, 1.588, 0.103), (0, 1.582, 0.109), (0.03, 1.588, 0.103)], 0.0055, 6), 0x9a1820, 'wet', 'head')
    # The hat: forty centimetres of confidence.
    t = (-0.07, 0, 0.09)
    hat = lambda o, c, f_='cloth': m.put(L.place(o, (0, 1.735, -0.008), t), c, f_, 'head')
    o = lat([(0.0, 0.185), (0.01, 0.187), (0.018, 0.18), (0.012, 0.115), (0.06, 0.108), (0.25, 0.122), (0.40, 0.142), (0.405, 0.136), (0.40, 0.0)], (0, 0, 0), 'y', 36); q = L.game_coords(o); r_ = np.hypot(q[:, 0], q[:, 2]); q[:, 1] += np.where(r_ > 0.14, (np.abs(q[:, 0]) / 0.185) ** 2 * 0.03 * (q[:, 1] < 0.05), 0); L.set_game_coords(o, q)
    hat(o, black); hat(L.ring('band', (0, 0.055, 0), (0.1105, 0.1105), 0.06, 0.004, segments=32), P.HOSTILE)
    hat(P.disc(0.026, 0.01, (0.0, 0.058, 0.118)), GOLD, 'metal')
    for i, (dx, col) in enumerate(((-0.02, GOLD), (0.012, 0xb3202a), (0.04, cream))):
        hat(cable([(0.09 + dx * 0.3, 0.06, 0.07), (0.13 + dx, 0.28, 0.05 - 0.02 * i), (0.18 + dx, 0.46, -0.03 - 0.05 * i), (0.23 + dx, 0.47, -0.10 - 0.05 * i)], [0.007, 0.03, 0.034, 0.006], 8, flat=0.25), col, 'fur')
    # The loudhailer on its shoulder, a whip at the belt, the red scarf.
    c = np.array((-0.20, 1.60, 0.02))
    ax = (-0.18, -0.25, 0)
    horn = lambda o, col, f_='metal': m.put(L.place(o, tuple(c), ax), col, f_, 'chest')
    horn(lat([(-0.20, 0.0), (-0.20, 0.036), (-0.17, 0.045), (-0.08, 0.05), (0.02, 0.06), (0.12, 0.09), (0.20, 0.145), (0.205, 0.156), (0.195, 0.152), (0.10, 0.082), (0.0, 0.03)], (0, 0, 0), 'z', 32), GOLD)
    horn(lat([(0.19, 0.151), (0.208, 0.158), (0.212, 0.152)], (0, 0, 0), 'z', 32, closed=True), P.HOSTILE, 'paint'); horn(lat([(0.0, 0.034), (0.02, 0.0)], (0, 0, 0), 'z', 16), 0xff8a2a, 'glow')
    horn(bx((0.035, 0.10, 0.05), (0, -0.09, -0.06)), black, 'polymer'); horn(bx((0.05, 0.05, 0.06), (0.0, 0.055, -0.12)), black, 'polymer')
    for i in range(4):
        m.put(cable([(0.205 + 0.006 * i, 0.90 + math.cos(u) * (0.09 - 0.006 * i), 0.04 + math.sin(u) * (0.075 - 0.006 * i)) for u in np.linspace(0, math.tau, 16)], 0.0085, 6, 2), 0x3a2416, 'leather', 'hips')
    m.put(cable([(0.215, 0.99, 0.05), (0.225, 1.06, 0.10)], 0.014, 8), 0x3a2416, 'leather', 'hips')
    for s in S2: m.put(hull([(0, 1.475, 0.105), (s * 0.075, 1.51, 0.10), (s * 0.075, 1.445, 0.10), (0, 1.475, 0.135), (s * 0.07, 1.505, 0.125), (s * 0.07, 1.45, 0.125)], 0.007), P.HOSTILE, 'cloth', 'chest')
    m.put(ball((0, 1.476, 0.125), 0.02, 10), GOLD, 'cloth', 'chest')
    K.gloves(m, 0xf0ece0, 'cloth'); K.armband(m, 1.2, r=0.090, colour=0xf0ece0)
    return m


# ------------------------------------------------------------------ C: the alpha

def c():
    m = Model('packleader-c', L.humanoid_bones(1.1) + [('jaw', 'head', (0, 0.10, 0.06)), ('swayT', 'hips', (0, 0.05, -0.12))], sigma=0.026)
    fur, deep, gold, skin = 0x3a3230, 0x171415, 0xd8a02a, 0x6a5048
    lie = lambda p: np.abs(noise(p, (34, 10, 34), 3))
    pelt = lambda p: mix(mix(fur, deep, np.clip(0.4 + fbm(p, (9, 5, 9), 3, 3), 0, 1)), 0x6e5a4a, np.clip(noise(p, (48, 11, 48), 5) - 0.3, 0, 1) * 0.8)
    f = Field()
    f.add(E, (0, 1.27, 0.02), (0.225, 0.2, 0.18)); f.add(E, (0, 1.40, -0.07), (0.19, 0.12, 0.14), blend=0.07); f.add(E, (0, 1.05, 0.0), (0.135, 0.16, 0.115), blend=0.07); f.add(E, (0, 0.92, 0), (0.14, 0.09, 0.115), blend=0.05)
    for s in S2:
        f.add(E, (s * 0.215, 1.38, 0), (0.105, 0.09, 0.10), blend=0.05); f.add(E, (s * 0.075, 1.31, 0.145), (0.085, 0.065, 0.045), blend=0.03)
        for k in range(3): f.add(E, (s * 0.034, 1.15 - 0.07 * k, 0.105), (0.034, 0.03, 0.02), blend=0.014)
    bald = lambda p: np.clip((p[..., 2] - 0.06) / 0.05, 0, 1) * (p[..., 1] < 1.38) * (p[..., 1] > 0.94)
    f.push(lambda p: -0.018 * lie(p) * (1 - 0.8 * bald(p)))
    m.put(sculpt(f, (-0.4, 0.78, -0.28), (0.4, 1.56, 0.26), 0.0085, 6000), lambda p: mix(pelt(p), mix(skin, 0x4a3632, np.clip(fbm(p, 12) + 0.4, 0, 1)), bald(p) * 0.85), 'fur', K.TRUNK)
    # The mane: a gold ruff over the shoulders and down the spine.
    f = Field()
    f.add(E, (0, 1.50, -0.055), (0.23, 0.155, 0.17)); f.add(E, (0, 1.36, -0.16), (0.15, 0.2, 0.085), blend=0.06); f.add(E, (0, 1.42, 0.10), (0.14, 0.11, 0.08), blend=0.05); f.cut(E, (0, 1.64, 0.10), (0.10, 0.10, 0.14), blend=0.02)
    f.push(lambda p: -0.055 * np.abs(noise(p, (24, 7, 24), 9)) - 0.02 * np.abs(noise(p, (55, 14, 55), 4)))
    m.put(sculpt(f, (-0.36, 1.05, -0.35), (0.36, 1.76, 0.28), 0.0085, 7000), lambda p: mix(gold, 0x7a4a12, np.clip(0.9 - 1.6 * np.abs(noise(p, (24, 7, 24), 9)) + 0.2 * fbm(p, 9), 0, 1)), 'fur', ['chest', 'head'])
    P.arms(m, pelt, (0.095, 0.085, 0.066, 0.078, 0.052), 'fur', w=1.1, rough=0.016, tris=2000)
    for s in S2: P.claws(m, pelt, 0xd9cfb6, s, x=s * 0.286, size=1.5, finish='fur')
    P.beast_legs(m, pelt, 1.1, (0.12, 0.10, 0.056, 0.05), rough=0.018, claw=0xd9cfb6, size=1.15, tris=4200)
    # Shorts that lost the argument.
    f = Field(); f.add(E, (0, 0.91, 0), (0.168, 0.105, 0.135))
    for s in S2: f.limb([(s * 0.11, 0.86, 0), (s * 0.15, 0.62, 0.05)], [0.135, 0.128], blend=0.03)
    f.push(cloth(0.008, 9, 4)); f.cut(lambda p: p[..., 1] - 0.60 - 0.055 * np.abs(np.sin(np.arctan2(p[..., 0] - np.sign(p[..., 0]) * 0.145, p[..., 2]) * 3.5)), blend=0.004)
    m.put(sculpt(f, (-0.33, 0.55, -0.2), (0.33, 1.03, 0.23), 0.0088, 2200), P.worn(0x5a1a20, 0x241012, 0.8, 9), 'cloth', K.LEGS)
    # The head: long jaws, torn ear, gold eyes.
    f = Field()
    f.add(E, (0, 1.68, 0.03), (0.112, 0.10, 0.12)); f.limb([(0, 1.67, 0.10), (0, 1.645, 0.19), (0, 1.635, 0.275)], [0.066, 0.052, 0.040], blend=0.04)
    for s in S2:
        f.add(E, (s * 0.05, 1.715, 0.105), (0.04, 0.02, 0.045), blend=0.02); f.cut(E, (s * 0.054, 1.694, 0.137), (0.025, 0.014, 0.025), blend=0.008)
        tip = (s * 0.135, 1.93 if s < 0 else 1.88, -0.05)
        f.limb([(s * 0.075, 1.74, 0.0), (s * 0.11, 1.84, -0.02), tip], [0.048, 0.034, 0.008], blend=0.02); f.cut(E, (s * 0.108, 1.82, 0.025), (0.017, 0.06, 0.028), blend=0.008)
        for k in range(3): f.cut(E, (s * 0.03, 1.665 + 0.012 * k, 0.17 + 0.03 * k), (0.06, 0.004, 0.008), blend=0.006)
    f.push(lambda p: -0.013 * lie(p) * np.clip((0.2 - p[..., 2]) / 0.1, 0.25, 1))
    m.put(sculpt(f, (-0.2, 1.54, -0.13), (0.2, 1.97, 0.34), 0.0068, 5200), pelt, 'fur', 'head')
    f = Field(); f.limb([(0, 1.605, 0.06), (0, 1.575, 0.16), (0, 1.565, 0.245)], [0.052, 0.04, 0.03]); f.cut(E, (0, 1.625, 0.17), (0.034, 0.045, 0.12), blend=0.01); f.push(lambda p: -0.008 * lie(p))
    m.put(sculpt(f, (-0.09, 1.51, -0.02), (0.09, 1.67, 0.3), 0.0062, 1700), pelt, 'fur', 'jaw')
    m.put(cable([(0, 1.592, 0.09), (0, 1.592, 0.17), (0.008, 1.588, 0.25), (0.02, 1.555, 0.285)], [0.03, 0.03, 0.025, 0.008], 10, flat=0.35), 0xb84a55, 'wet', 'jaw')
    m.put(ball((0, 1.652, 0.312), (0.026, 0.02, 0.016), 14), 0x0e0d0e, 'wet', 'head')
    for s in S2:
        m.put(ball((s * 0.055, 1.695, 0.127), 0.0145, 12), 0xffb81e, 'glow', 'head')
        for i, z in enumerate((0.29, 0.25, 0.215, 0.18, 0.145)):
            w_ = 0.024 + 0.022 * i / 4
            m.put(spike((s * w_, 1.622, z), (s * w_ * 1.05, 1.622 - (0.05 if i == 0 else 0.026), z + 0.004), 0.0105 if i == 0 else 0.0085, sides=6), 0xe8dfc6, 'bone', 'head')
            if i < 4: m.put(spike((s * w_ * 0.85, 1.588, z - 0.02), (s * w_ * 0.9, 1.588 + (0.042 if i == 0 else 0.022), z - 0.016), 0.009, sides=6), 0xe8dfc6, 'bone', 'jaw')
    m.put(L.ring('collar', (0, 1.50, 0.03), (0.165, 0.15), 0.05, 0.016, segments=34, rot=(0.35, 0, 0)), P.HOSTILE, 'leather', 'chest')
    for i in range(9):
        t = (i - 4) * 0.36
        q = np.array((math.sin(t) * 0.18, 1.50 - math.cos(t) * 0.055, 0.03 + math.cos(t) * 0.155)); d = np.array((math.sin(t), -0.1, math.cos(t))) * 0.05
        m.put(spike(q, q + d, 0.015), 0xc8ccd0, 'metal', 'chest')
    P.chainlinks(m, [(0.05, 1.44, 0.19), (0.075, 1.30, 0.215), (0.06, 1.17, 0.17)], 0x8a8f95, 'chest', 0.026)
    f = Field(); f.limb([(0, 0.92, -0.10), (0, 0.80, -0.26), (0, 0.60, -0.34), (0, 0.42, -0.31)], [0.05, 0.07, 0.075, 0.012], blend=0.04); f.push(lambda p: -0.03 * np.abs(noise(p, (26, 9, 26), 5)))
    m.put(sculpt(f, (-0.14, 0.36, -0.47), (0.14, 1.0, -0.04), 0.0085, 1900), pelt, 'fur', 'swayT')
    K.armband(m, 1.2, r=0.109)
    return m
