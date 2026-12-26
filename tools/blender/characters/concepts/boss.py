"""THE ADMIN: boss. Stomps shockwaves out across the floor and throws things from range. Drawn 2.7 times over."""

import math

import numpy as np

import kit as K
import parts as P
from kit import B, E, R, Field, L, Model, ball, block, cable, cloth, fbm, hull, mix, noise, ridges, sculpt
from parts import S2, bx, lat, pan, side, spike, tub

W_ = 1.35
SX, HX = 0.26 * W_, 0.13 * W_
GIRTH = {'hips': 0.16, 'torso': 0.18, 'chest': 0.2, 'head': 0.1, 'shoulder': 0.06, '*': 0.06}
GOLD = 0xc99a34


# ------------------------------------------------------------------ A: the server room

def a():
    m = Model('boss-a', L.humanoid_bones(W_) + [('swayT', 'chest', (0, 0.1, 0.22)), ('spinZ', 'chest', (0, 0.0, -0.30))], girth=GIRTH)
    rack, dark, shirt, green, amber, blue = 0x3a4048, 0x15171b, 0xe4e6ea, 0x4dff7a, 0xffb02a, 0x3aa0ff
    X, y0, y1, z0, z1 = 0.27, 0.90, 1.56, -0.24, 0.20
    t_ = lambda o, c, f='steel', b_='torso', **k: m.put(o, c, f, b_, **k)
    # The rack, open in front, forty units of blinking.
    for lo, hi in (((-X, y0, z0), (X, y1, z0 + 0.02)), ((-X, y0, z0), (-X + 0.03, y1, z1)), ((X - 0.03, y0, z0), (X, y1, z1)), ((-X, y1 - 0.03, z0), (X, y1, z1)), ((-X, y0, z0), (X, y0 + 0.03, z1))): t_(K.refine(bx(tuple(np.subtract(hi, lo)), tuple((np.add(hi, lo)) / 2), bev=0.007), 0.08), P.worn(rack, 0x6d747b, 0.4, 9))
    rng = np.random.default_rng(7); y = y0 + 0.045; i = 0
    while y < y1 - 0.075:
        h_ = (0.042, 0.042, 0.075, 0.042, 0.06)[i % 5]; kind = (0, 1, 2, 3, 0, 2, 1)[i % 7]
        t_(bx((2 * X - 0.07, h_ - 0.006, 0.34), (0, y + h_ / 2, 0.0), bev=0.004), (0x23262c, 0x2c3038, 0x1c1f24, 0x343a44)[kind])
        z = 0.172
        if kind == 0: [t_(bx((0.009, 0.007, 0.004), (-0.20 + 0.017 * k, y + h_ * (0.35 + 0.3 * (k % 2)), z), bev=0), (green, green, amber, blue, 0xff3a2a)[int(rng.integers(0, 5))], 'glow') for k in range(16) if rng.random() < 0.8]; t_(bx((0.09, 0.02, 0.005), (0.16, y + h_ / 2, z)), dark, 'polymer')
        elif kind == 1: [t_(bx((0.021, 0.017, 0.006), (-0.205 + 0.0262 * k, y + h_ / 2, z), bev=0.001), dark, 'polymer') for k in range(16)]; [t_(bx((0.006, 0.004, 0.004), (-0.205 + 0.0262 * k, y + h_ - 0.008, z + 0.002), bev=0), green, 'glow') for k in range(16) if rng.random() < 0.7]
        elif kind == 2: [t_(bx((0.052, h_ - 0.018, 0.008), (-0.195 + 0.056 * k, y + h_ / 2, z), bev=0.003), 0x5a626c, 'polymer') for k in range(8)]; [t_(bx((0.004, 0.018, 0.004), (-0.175 + 0.056 * k, y + h_ / 2, z + 0.006), bev=0), blue if rng.random() < 0.8 else 0xff3a2a, 'glow') for k in range(8)]
        else: t_(bx((0.30, h_ - 0.016, 0.004), (0.02, y + h_ / 2, z), bev=0), 0x0a2a14, 'polymer'); [t_(bx((rng.uniform(0.01, 0.05), 0.004, 0.003), (-0.10 + 0.045 * k, y + h_ * (0.4 + 0.25 * (k % 2)), z + 0.003), bev=0), green, 'glow') for k in range(6)]
        y += h_; i += 1
    for k in range(11):      # patch cables, tidy as ever
        a_, b_ = rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2); u, v = rng.uniform(y0 + 0.1, y1 - 0.12, 2); t_(cable([(a_, u, 0.175), ((a_ + b_) / 2 + rng.uniform(-0.05, 0.05), min(u, v) - 0.06, 0.235), (b_, v, 0.175)], 0.006, 6), (0x2f7fd8, 0xe8c04a, 0xc4202c, 0xe4e6ea)[k % 4], 'rubber')
    for q in (1.08, 1.32): t_(L.ring('fan', (0, q, z0 - 0.012), (0.095, 0.095), 0.02, 0.012, axis='z', segments=30), dark, 'polymer'); [t_(L.place(bx((0.03, 0.08, 0.006), (0, 0.046, 0), rot=(0, 0.5, 0), bev=0.001), (0, q, z0 - 0.012), (0, 0, math.tau * k / 7)), 0x5a626c, 'polymer') for k in range(7)]
    # Shirt sleeves, a tie, a lanyard; the office end of him.
    K.sleeves(m, shirt, (0.105, 0.09, 0.086, 0.08), seed=5, wrist=0.96, fold=0.006, tris=1700); P.arms(m, 0xc79a80, (0.07, 0.066, 0.062, 0.074, 0.05), w=W_, rough=0.0)
    for s in S2: m.put(L.ring('roll', (s * SX, 0.965, 0.008), (0.078, 0.078), 0.045, 0.012, segments=24), shirt, 'cloth', f'fore{side(s)}'); t_(hull([(s * 0.06, 1.55, 0.16), (s * 0.06, 1.55, 0.21), (s * 0.29, 1.54, 0.12), (s * 0.29, 1.54, -0.14), (s * 0.27, 1.46, 0.21), (s * 0.05, 1.48, 0.215), (s * 0.05, 1.575, -0.12), (s * 0.28, 1.47, 0.20)], 0.012), shirt, 'cloth', 'chest')
    P.trousers(m, 0x2a3350, W_, (0.135, 0.128, 0.108, 0.10), seat=(0.24, 0.12, 0.19), fold=0.008, tris=3000); K.boots(m, 0x1b1714, length=0.33, width=0.066, height=0.17); m.put(L.ring('belt', (0, 0.93, -0.01), (0.262, 0.20), 0.05, 0.016, segments=36), 0x2a1c14, 'leather', 'hips'); m.put(bx((0.07, 0.055, 0.016), (0, 0.93, 0.212)), GOLD, 'metal', 'hips')
    m.put(K.refine(pan([(-0.03, 1.50), (0.03, 1.50), (0.055, 1.12), (0, 1.03), (-0.055, 1.12)][::-1], 0.012, (0, 0, 0.232), (0.0, 0, 0)), 0.04), lambda p: mix(P.HOSTILE, 0x5a1018, (np.sin((p[:, 0] + p[:, 1]) * 95) > 0.3) * 1.0), 'cloth', 'swayT'); m.put(hull([(-0.035, 1.53, 0.225), (0.035, 1.53, 0.225), (-0.022, 1.485, 0.225), (0.022, 1.485, 0.225), (-0.03, 1.525, 0.25), (0.03, 1.525, 0.25), (0, 1.485, 0.245)], 0.006), P.HOSTILE, 'cloth', 'swayT')
    for s in S2: m.put(L.strap('lanyard', [(s * 0.09, 1.575, 0.02), (s * 0.11, 1.53, 0.20), (s * 0.10, 1.38, 0.235), (s * 0.02 + 0.115, 1.22, 0.24)], 0.014, 0.004, None, (0, 0.2, 1)), 0x2f7fd8, 'cloth', 'swayT')
    m.put(bx((0.10, 0.135, 0.006), (0.115, 1.155, 0.243), bev=0.004), 0xf4f5f7, 'polymer', 'swayT'); m.put(K.text('ADMIN', 0.03, 0.002, (0.115, 1.195, 0.2475)), P.HOSTILE, 'cloth', 'swayT'); m.put(bx((0.05, 0.05, 0.002), (0.115, 1.145, 0.2475), bev=0), 0x5a626c, 'polymer', 'swayT')
    # The head: three blades high, two lit slots, a mouth of ports, cables for hair, a crown of aerials.
    h = lambda o, c, f='steel': m.put(o, c, f, 'head')
    m.put(tub((0, 1.54, -0.01), (0, 1.62, -0.01), 0.07, 18), dark, 'rubber', 'head')
    for k, (y, h_, w) in enumerate(((1.635, 0.08, 0.27), (1.715, 0.075, 0.28), (1.793, 0.07, 0.27))): h(bx((w, h_ - 0.006, 0.25), (0, y, 0.0), bev=0.008), (0x4a515b, 0x343a43, 0x4a515b)[k])
    for s in S2: h(bx((0.082, 0.034, 0.008), (s * 0.066, 1.722, 0.126), rot=(0, 0, -s * 0.16)), 0xffffff if False else 0xff3a2a, 'glow'); h(bx((0.10, 0.016, 0.02), (s * 0.068, 1.755, 0.128), rot=(0, 0, s * 0.24)), dark, 'polymer'); h(L.curved_panel('ear', 0.05, 0.17, 0.02, 0.2, centre=(s * 0.15, 1.71, 0.02), rot=(0, s * math.pi / 2, 0)), 0x6d747b)
    for k in range(9): h(bx((0.019, 0.032, 0.008), (-0.092 + 0.023 * k, 1.632, 0.127), bev=0.002), dark if k % 3 else green, 'polymer' if k % 3 else 'glow')
    for k in range(26):
        t = math.tau * k / 26; r_ = 0.10 + 0.03 * (k % 3) / 2; p0 = np.array((math.sin(t) * r_, 1.825, math.cos(t) * r_ * 0.8 - 0.02)); n = 0.16 + 0.10 * ((k * 7) % 5) / 5
        if math.cos(t) > 0.55: continue
        m.put(cable([tuple(p0), tuple(p0 + (math.sin(t) * 0.05, 0.05, math.cos(t) * 0.05)), tuple(p0 + (math.sin(t) * 0.10, -0.03, math.cos(t) * 0.10 - 0.02)), tuple(p0 + (math.sin(t) * 0.09, -0.05 - n, math.cos(t) * 0.09 - 0.03))], 0.010, 7), (0x2f7fd8, 0x1b1d22, 0xe8c04a, 0x1b1d22, 0x3aa04a)[k % 5], 'rubber', 'head')
    h(L.ring('crown', (0, 1.845, -0.005), (0.128, 0.115), 0.035, 0.014, segments=36), GOLD, 'metal')
    for k in range(7): t = math.tau * k / 7; q = (math.sin(t) * 0.137, 1.855, math.cos(t) * 0.124); e = (q[0] * 1.18, 2.02 + 0.03 * (k % 2), q[2] * 1.18); h(cable([q, tuple((np.array(q) + e) / 2), e], [0.018, 0.013, 0.010], 8), GOLD, 'metal'); h(ball(e, 0.017, 10), 0xff3a2a if k % 2 == 0 else amber, 'glow')
    # A mug in the hand that is not for throwing. The other holds what is next: a dead hard drive.
    K.gloves(m, 0xc79a80, 'skin', scale=1.3); g = P.hand(m, 1, W_); g(bx((0.05, 0.15, 0.22), (0.0, 0.0, 0.10), bev=0.008), 0x9aa1a8, 'metal'); g(bx((0.054, 0.10, 0.12), (0.0, 0.0, 0.10), bev=0.002), 0xe4e6ea, 'polymer'); g(lat([(-0.028, 0.045), (0.028, 0.045)], (0, 0, 0.12), 'x', 24), 0x5a626c, 'metal'); g(bx((0.058, 0.02, 0.05), (0, -0.05, 0.03), bev=0), P.HOSTILE, 'polymer')
    K.armband(m, 1.23, r=0.112, colour=P.HOSTILE)
    return m


# ------------------------------------------------------------------ B: the dictator

def b():
    m = Model('boss-b', L.humanoid_bones(W_) + [('swayC', 'chest', (0, 0.18, -0.18))], girth=GIRTH, sigma=0.03)
    navy, deep, red, cream, skin = 0x27375e, 0x141c33, 0x9a1820, 0xe8e2d2, 0xc08e72
    # A tunic with a great deal of man in it.
    f = Field(); f.add(E, (0, 1.28, 0.0), (0.275, 0.21, 0.19)); f.add(E, (0, 1.08, 0.04), (0.265, 0.21, 0.225), blend=0.09); f.add(E, (0, 0.92, 0.0), (0.25, 0.12, 0.20), blend=0.06)
    for s in S2: f.add(E, (s * 0.26, 1.40, 0), (0.115, 0.085, 0.105), blend=0.06)
    f.add(P.skirt(0.98, 0.66, 0.24, 0.30, (0.0, 0.06), 6, 0.012, 0.013, 1.12, seed=2), blend=0.03); f.push(cloth(0.006, (7, 5, 7), 5)); m.put(sculpt(f, (-0.46, 0.62, -0.34), (0.46, 1.56, 0.34), 0.0098, 6500), navy, 'cloth', K.TRUNK + ['thighL', 'thighR']); K.sleeves(m, navy, (0.112, 0.10, 0.095, 0.08), seed=5, fold=0.007, tris=1700)
    front = lambda x, y: 0.262 * math.sqrt(max(0.05, 1 - (x / 0.30) ** 2 - ((y - 1.12) / 0.42) ** 2))
    for s in S2:
        for i in range(5): y = 1.36 - i * 0.095; m.put(ball((s * 0.085, y, front(0.085, y) + 0.004), (0.019, 0.019, 0.013), 14), GOLD, 'metal', 'torso' if i > 1 else 'chest')
        m.put(hull([(s * 0.012, 1.455, 0.13), (s * 0.095, 1.44, 0.11), (s * 0.012, 1.535, 0.105), (s * 0.10, 1.53, 0.07), (s * 0.012, 1.46, 0.155), (s * 0.095, 1.445, 0.135), (s * 0.012, 1.53, 0.13)], 0.006), red, 'cloth', 'chest'); m.put(cable([(s * 0.03, 1.47, 0.158), (s * 0.055, 1.495, 0.145), (s * 0.08, 1.47, 0.145)], 0.007, 6), GOLD, 'metal', 'chest')
        x, d = s * SX, side(s)      # epaulettes like cake stands
        m.put(lat([(0, 0), (0.0, 0.125), (0.018, 0.135), (0.034, 0.115), (0.044, 0)], (x - s * 0.02, 1.462, 0), 'y', 30, rot=(0, 0, -s * 0.2)), GOLD, 'metal', f'upper{d}'); m.put(bx((0.17, 0.02, 0.09), (x - s * 0.11, 1.49, 0), rot=(0, 0, -s * 0.12)), GOLD, 'metal', 'chest'); m.put(lat([(0, 0.03), (0.012, 0.022), (0.014, 0)], (x - s * 0.02, 1.503, 0), 'y', 5, rot=(0, 0, -s * 0.2)), red, 'paint', f'upper{d}')
        for i in range(24): t = math.tau * i / 24; q = np.array((x - s * 0.02 + math.cos(t) * 0.13, 1.465 - s * math.cos(t) * 0.13 * 0.2, math.sin(t) * 0.13)); m.put(tub(tuple(q), tuple(q + (math.cos(t) * 0.012, -0.085, math.sin(t) * 0.012)), 0.0085, 6), GOLD, 'metal', f'upper{d}')
        for k in range(3): m.put(L.ring('cuff', (x, 0.90 + 0.024 * k, 0.012), (0.090, 0.090), 0.012, 0.007, segments=26), GOLD, 'metal', f'fore{d}')
        m.put(L.strap('stripe', [(s * (HX + 0.125), 0.80, 0), (s * (HX + 0.115), 0.6, 0.012), (s * (HX + 0.085), 0.42, 0.012)], 0.045, 0.008, None, (s, 0, 0)), red, 'cloth', [f'thigh{d}', f'shin{d}'])
        m.put(lat([(0.06, 0.078), (0.16, 0.076), (0.32, 0.105), (0.43, 0.112), (0.46, 0.12), (0.465, 0.104)], (s * HX, 0, -0.002), 'y', 26), 0x14151a, 'mask', f'shin{d}'); m.put(L.ring('spur', (s * HX, 0.10, -0.02), (0.08, 0.085), 0.018, 0.008, segments=22), GOLD, 'metal', f'foot{d}')
    # The medals. All of them.
    rng = np.random.default_rng(3)
    for r_ in range(5):
        for c_ in range(6 - (r_ > 3)):
            x, y = 0.055 + 0.034 * c_ - 0.0, 1.375 - 0.062 * r_; x = -x if False else x + 0.03; z = front(x, y) + 0.008; yaw = x * 2.6; col = (red, 0x2f7fd8, 0x3a8a4a, 0xe8c04a, 0xe8e2d2)[(c_ + 2 * r_) % 5]
            m.put(bx((0.03, 0.026, 0.006), (x, y, z), rot=(-0.1, yaw, 0), bev=0.001), col, 'cloth', 'chest'); m.put(bx((0.010, 0.027, 0.007), (x, y, z), rot=(-0.1, yaw, 0), bev=0.001), cream if col != cream else red, 'cloth', 'chest'); m.put(L.place(pan(P.circle(5, 0.0155, phase=math.pi / 2) if (c_ + r_) % 2 else P.circle(12, 0.0145), 0.005, bev=0.001), (x, y - 0.027, z + 0.003), (0, yaw, 0)), GOLD if rng.random() < 0.75 else 0xc8ccd0, 'metal', 'chest')
    m.put(L.strap('sash', [(-0.24, 1.475, 0.08), (-0.17, 1.38, front(0.17, 1.38) + 0.008), (-0.05, 1.22, front(0.05, 1.22) + 0.014), (0.08, 1.05, front(0.08, 1.05) + 0.014), (0.2, 0.93, front(0.2, 0.93) + 0.01), (0.26, 0.88, 0.03)], 0.095, 0.010, None, (0, 0, 1)), red, 'cloth', ['torso', 'chest']); m.put(L.place(pan([(math.sin(t) * r_, math.cos(t) * r_) for i in range(16) for t, r_ in ((math.tau * i / 16, 0.075 if i % 2 == 0 else 0.042),)][::-1], 0.014), (-0.115, 1.16, front(0.115, 1.16) + 0.022), (0, -0.35, 0)), GOLD, 'metal', 'torso'); m.put(ball((-0.12, 1.16, front(0.12, 1.16) + 0.032), (0.028, 0.028, 0.012), 14), 0xff3a2a, 'glow', 'torso')
    m.put(L.ring('belt', (0, 0.945, 0.01), (0.268, 0.225), 0.07, 0.014, segments=44), 0x17120f, 'leather', 'hips'); m.put(P.disc(0.052, 0.016, (0, 0.945, 0.248)), GOLD, 'metal', 'hips'); m.put(P.disc(0.034, 0.008, (0, 0.945, 0.258), n=5), 0x17120f, 'metal', 'hips')
    P.trousers(m, cream, W_, (0.155, 0.145, 0.105, 0.09), bottom=0.35, seat=(0.23, 0.12, 0.17), tris=2400); K.boots(m, 0x14151a, sole=0x0c0d0f, finish='mask', length=0.33, width=0.07, height=0.17)
    # The cape, lined in red.
    f = Field(); f.add(P.skirt(1.50, 0.12, 0.30, 0.46, waves=7, wave=0.034, thick=0.013, deep=1.35, back=True, seed=4)); m.put(sculpt(f, (-0.60, 0.06, -0.50), (0.60, 1.54, 0.04), 0.0115, 6500), P.lined(deep, red, 1.50, 0.12, 0.30, 0.46, 7, 0.034, 1.35, 4), 'cloth', 'swayC')
    for s in S2: m.put(ball((s * 0.20, 1.475, 0.115), (0.034, 0.034, 0.02), 18), GOLD, 'metal', 'chest')
    P.chainlinks(m, [(-0.20, 1.47, 0.13), (-0.08, 1.425, 0.19), (0.08, 1.425, 0.19), (0.20, 1.47, 0.13)], GOLD, 'chest', 0.024, 'metal')
    # The face: jowls, aviators, a scowl, a cigar.
    f = Field(); f.add(E, (0, 1.68, 0.0), (0.118, 0.13, 0.122)); f.add(E, (0, 1.60, 0.035), (0.125, 0.075, 0.095), blend=0.05); f.add(E, (0, 1.545, 0.05), (0.10, 0.045, 0.075), blend=0.03); f.add(E, (0, 1.655, 0.125), (0.026, 0.034, 0.03), blend=0.02); f.add(R, (0, 1.6, -0.02), (0, 1.48, -0.02), 0.095, 0.115, blend=0.04)
    for s in S2: f.add(E, (s * 0.118, 1.665, -0.01), (0.018, 0.038, 0.026), blend=0.012); f.add(E, (s * 0.06, 1.605, 0.10), (0.032, 0.028, 0.025), blend=0.02)
    f.cut(E, (0, 1.593, 0.142), (0.052, 0.007, 0.03), blend=0.01); f.push(lambda p: -0.003 * fbm(p, 16, 2, 5)); m.put(sculpt(f, (-0.18, 1.44, -0.16), (0.18, 1.83, 0.2), 0.0076, 2600), lambda p: mix(skin, 0xa8604e, np.clip(fbm(p, 9, 2, 3) + 0.25, 0, 1) * 0.6), 'skin', ['head', 'chest'])
    for s in S2: m.put(L.place(ball((0, 0, 0), (0.044, 0.036, 0.012), 22), (s * 0.05, 1.692, 0.115), (0, s * 0.3, -s * 0.12)), 0x101216, 'mask', 'head'); m.put(L.place(L.ring('rim', (0, 0, 0), (0.042, 0.034), 0.008, 0.005, axis='z', segments=24), (s * 0.05, 1.692, 0.119), (0, s * 0.3, -s * 0.12)), GOLD, 'metal', 'head'); m.put(cable([(s * 0.088, 1.70, 0.105), (s * 0.12, 1.695, 0.05), (s * 0.128, 1.685, 0.0)], 0.0045, 6), GOLD, 'metal', 'head'); m.put(cable([(s * 0.004, 1.622, 0.146), (s * 0.045, 1.616, 0.142), (s * 0.085, 1.60, 0.115)], [0.016, 0.017, 0.004], 9), 0x33302e, 'fur', 'head')
    m.put(cable([(-0.035, 1.594, 0.125), (-0.055, 1.588, 0.18), (-0.075, 1.59, 0.235)], [0.014, 0.0155, 0.0145], 10), 0x5a3420, 'wood', 'head'); m.put(ball((-0.077, 1.59, 0.24), 0.0145, 10), 0xff5a1a, 'glow', 'head'); m.put(L.ring('cband', (-0.05, 1.589, 0.166), (0.0155, 0.0155), 0.012, 0.002, axis='z', segments=12), GOLD, 'metal', 'head')
    # The hat. It needed planning permission.
    hat = lambda o, c, f_='cloth': m.put(L.place(o, (0, 1.765, 0.0), (-0.10, 0, 0)), c, f_, 'head')
    hat(lat([(0.0, 0.130), (0.055, 0.134), (0.075, 0.15), (0.15, 0.285), (0.17, 0.30), (0.185, 0.285), (0.19, 0.0)], (0, 0, -0.01), 'y', 44, scale=(1, 0.94)), navy); hat(L.ring('band', (0, 0.03, -0.01), (0.1345, 0.127), 0.052, 0.006, segments=40), red); [hat(L.ring('piping', (0, y, -0.01), (0.137, 0.129), 0.007, 0.006, segments=40), GOLD, 'metal') for y in (0.004, 0.057)]; hat(L.ring('piping', (0, 0.168, -0.01), (0.298, 0.281), 0.012, 0.007, segments=52), GOLD, 'metal')
    verts, faces = [], []; n = 18
    for lay in (0, 1):
        for i in range(n + 1): t = -1.15 + 2.3 * i / n; verts += [(math.sin(t) * 0.132, 0.008 - 0.012 * lay, -0.01 + math.cos(t) * 0.125), (math.sin(t) * 0.150, -0.045 * math.cos(t) - 0.012 * lay, -0.01 + math.cos(t) * 0.225)]
    k_ = 2 * (n + 1)
    for i in range(n): faces += [[2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2], [k_ + 2 * i, k_ + 2 * i + 2, k_ + 2 * i + 3, k_ + 2 * i + 1], [2 * i + 1, k_ + 2 * i + 1, k_ + 2 * i + 3, 2 * i + 3], [2 * i, 2 * i + 2, k_ + 2 * i + 2, k_ + 2 * i]]
    hat(L.W.smooth(L.obj_from('peak', verts, faces), 50), 0x101216, 'mask'); hat(cable([(math.sin(t) * 0.144, 0.004 - 0.022 * math.cos(t), -0.01 + math.cos(t) * 0.17) for t in np.linspace(-1.0, 1.0, 11)], 0.0105, 7, 2), GOLD, 'metal')
    # Badge: an eagle that looks a lot like him, with a crown on top.
    hat(ball((0, 0.125, 0.205), (0.026, 0.045, 0.018), 16), GOLD, 'metal'); hat(ball((0, 0.178, 0.245), (0.018, 0.02, 0.016), 12), GOLD, 'metal'); hat(spike((0.006, 0.178, 0.258), (0.036, 0.172, 0.262), 0.008), GOLD, 'metal')
    for s in S2: [hat(cable([(s * 0.012, 0.142 - 0.014 * k, 0.205), (s * (0.06 + 0.012 * (3 - k)), 0.165 - 0.018 * k, 0.215), (s * (0.115 - 0.014 * k), 0.158 - 0.036 * k, 0.21)], [0.012, 0.011, 0.003], 6, 3), GOLD, 'metal') for k in range(4)]
    [hat(spike(((i - 2) * 0.014, 0.20, 0.246), ((i - 2) * 0.02, 0.236, 0.250), 0.008, sides=5), 0xff3a2a if i == 2 else GOLD, 'glow' if i == 2 else 'metal') for i in range(5)]
    # A golden sceptre, for pointing at people.
    g = P.hand(m, 1, W_); g(tub((0, 0, -0.20), (0, 0, 0.42), 0.016, 14), GOLD, 'metal'); g(tub((0, 0, -0.06), (0, 0, 0.06), 0.021, 14), red, 'leather'); g(ball((0, 0, 0.45), 0.05, 20), GOLD, 'metal'); g(ball((0, 0, -0.21), 0.028, 14), GOLD, 'metal'); [g(spike((math.cos(t) * 0.04, math.sin(t) * 0.04, 0.46), (math.cos(t) * 0.075, math.sin(t) * 0.075, 0.53), 0.013), GOLD, 'metal') for t in np.linspace(0, math.tau, 7)[:-1]]; g(ball((0, 0, 0.495), 0.03, 14), 0xff3a2a, 'glow')
    K.gloves(m, 0xf0ece0, 'cloth', scale=1.35); K.armband(m, 1.21, r=0.123)
    return m


# ------------------------------------------------------------------ C: the rotten king

def c():
    m = Model('boss-c', L.humanoid_bones(W_) + [('jaw', 'head', (0, 0.08, 0.0)), ('swayC', 'chest', (0, 0.18, -0.16))], girth=GIRTH, sigma=0.026)
    bone, stain, black, hot, ermine = 0xcfc3a4, 0x6a5638, 0x1a1512, 0xff7a1e, 0xe2dccb
    old = lambda p: mix(mix(bone, stain, np.clip(0.35 + fbm(p, 8, 3, 3), 0, 1)), black, np.clip(ridges(p, 11, 5) * 0.6 + np.clip(fbm(p, 5, 2, 9) - 0.3, 0, 1), 0, 0.8)); rough = lambda p: -0.006 * fbm(p, 14, 3, 4) - 0.004 * np.abs(noise(p, (34, 9, 34), 3))
    # Spine, pelvis, and a cage of ribs with a fire in it.
    f = Field(); f.limb([(0, 0.92, -0.04), (0, 1.06, -0.05), (0, 1.25, -0.09), (0, 1.42, -0.07), (0, 1.55, -0.02)], [0.055, 0.048, 0.052, 0.055, 0.052], blend=0.02); f.push(lambda p: -0.012 * np.sin(p[..., 1] * 92)); f.add(E, (0, 0.92, -0.01), (0.19, 0.085, 0.13), blend=0.03); f.cut(E, (0, 0.95, 0.09), (0.10, 0.09, 0.12), blend=0.02)
    for s in S2: f.add(E, (s * 0.15, 0.96, -0.01), (0.075, 0.075, 0.10), blend=0.03); f.limb([(s * 0.02, 1.455, 0.13), (s * 0.18, 1.49, 0.075), (s * 0.33, 1.44, 0.0)], [0.028, 0.026, 0.034], blend=0.02); f.add(E, (s * 0.17, 1.36, -0.15), (0.115, 0.13, 0.025), blend=0.03)
    f.limb([(0, 1.46, 0.135), (0, 1.33, 0.175), (0, 1.18, 0.18)], [0.032, 0.03, 0.02], blend=0.02); f.push(rough); m.put(sculpt(f, (-0.42, 0.78, -0.24), (0.42, 1.64, 0.24), 0.0088, 6500), old, 'bone', K.TRUNK)
    for i in range(7):
        y = 1.42 - 0.062 * i; w = (0.19, 0.235, 0.26, 0.268, 0.258, 0.23, 0.18)[i]; dz = (0.13, 0.155, 0.172, 0.178, 0.17, 0.13, 0.08)[i]
        for s in S2:
            if (i, s) == (4, 1): pts = [(s * 0.03, y + 0.02, -0.10), (s * w * 0.8, y + 0.01, -0.13), (s * w, y - 0.03, 0.0), (s * w * 0.93, y - 0.055, 0.08)]
            else: pts = [(s * 0.03, y + 0.02, -0.10), (s * w * 0.8, y + 0.01, -0.13), (s * w, y - 0.03, 0.0), (s * w * 0.72, y - 0.06, dz * 0.82), (s * (0.02 if i < 5 else 0.09), y - 0.045 + 0.01 * i, dz)]
            m.put(cable(pts, [0.02, 0.0215, 0.02, 0.018, 0.014], 9, 6, flat=0.75), old, 'bone', 'chest' if i < 4 else 'torso')
    f = Field(); f.add(E, (0, 1.25, 0.01), (0.115, 0.13, 0.095)); f.limb([(0, 1.36, 0), (0.03, 1.45, 0.02)], [0.05, 0.03], blend=0.03); f.push(lambda p: -0.02 * fbm(p, 14, 3, 7)); m.put(sculpt(f, (-0.18, 1.08, -0.13), (0.18, 1.5, 0.15), 0.0078, 1800), lambda p: mix(hot, 0x6a1408, np.clip(0.3 + fbm(p, 13, 3, 4) * 1.3, 0, 1)), 'glow', 'chest')
    # Skull: long, cracked, the crown driven in until the bone closed over it.
    f = Field(); f.add(E, (0, 1.72, -0.015), (0.13, 0.135, 0.145)); f.add(E, (0, 1.645, 0.065), (0.09, 0.08, 0.075), blend=0.04)
    for s in S2: f.add(E, (s * 0.075, 1.668, 0.088), (0.042, 0.026, 0.035), blend=0.02); f.add(E, (s * 0.055, 1.745, 0.105), (0.05, 0.02, 0.03), blend=0.02); f.cut(E, (s * 0.056, 1.705, 0.128), (0.036, 0.032, 0.05), blend=0.01); f.cut(E, (s * 0.128, 1.655, 0.05), (0.035, 0.05, 0.04), blend=0.015)
    f.cut(E, (0, 1.648, 0.145), (0.017, 0.027, 0.03), blend=0.006); f.cut(B, (0, 1.545, 0.05), (0.2, 0.035, 0.2), blend=0.01); f.push(rough); m.put(sculpt(f, (-0.18, 1.54, -0.19), (0.18, 1.89, 0.18), 0.0068, 5200), old, 'bone', 'head')
    m.put(ball((0.056, 1.703, 0.098), 0.028, 18), hot, 'glow', 'head'); m.put(ball((0.056, 1.703, 0.121), (0.010, 0.012, 0.006), 10), 0xffffff, 'glow', 'head'); [m.put(spike((0.056 + dx, 1.725, 0.12), (0.056 + dx * 2.6, 1.725 + h_, 0.105), 0.013), hot, 'glow', 'head') for dx, h_ in ((-0.012, 0.055), (0.006, 0.09), (0.018, 0.05))]
    f = Field()
    for s in S2: f.limb([(s * 0.095, 1.64, 0.0), (s * 0.09, 1.575, 0.035), (s * 0.05, 1.55, 0.115), (0, 1.545, 0.135)], [0.022, 0.026, 0.024, 0.026], blend=0.02)
    f.push(rough); m.put(sculpt(f, (-0.15, 1.49, -0.04), (0.15, 1.68, 0.18), 0.0065, 1500), old, 'bone', 'jaw')
    for i in range(9): x = (i - 4) * 0.0165; z = 0.137 - 9 * x * x; m.put(bx((0.0135, 0.026, 0.012), (x, 1.594, z), rot=(0, x * 8, 0.03 * (i % 3 - 1)), bev=0.003), old, 'bone', 'head'); m.put(bx((0.0125, 0.024, 0.011), (x, 1.574, z - 0.004), rot=(0, x * 8, 0), bev=0.003), old, 'bone', 'jaw') if i != 6 else None
    crown = lambda o, c, f_='metal': m.put(L.place(o, (0, 1.80, -0.02), (-0.08, 0, 0.09)), c, f_, 'head'); tarn = P.worn(GOLD, 0x3a5a44, 0.7, 14)
    crown(L.ring('band', (0, 0.0, 0), (0.130, 0.143), 0.05, 0.014, segments=44), tarn)
    for i in range(9):
        t = math.tau * i / 9; q = np.array((math.sin(t) * 0.137, 0.02, math.cos(t) * 0.15)); n = 0.17 if i % 3 == 0 else 0.115
        if i == 5: n = 0.04
        u = np.array((math.sin(t), 0, math.cos(t))); v = np.array((math.cos(t), 0, -math.sin(t))); crown(hull([tuple(q + v * e * 0.036 + u * g * 0.007) for e in S2 for g in S2] + [tuple(q + u * (0.022 + g * 0.004) + v * e * 0.008 + np.array((0, n, 0))) for e in S2 for g in S2], 0.004), tarn); crown(ball(tuple(q + u * 0.013 + np.array((0, 0.0, 0))), 0.0125, 10), 0xff2a1c if i % 2 else 0x3aff9a, 'glow')
    for i in range(12): t = math.tau * i / 12 + 0.2; crown(cable([(math.sin(t) * 0.125, -0.05, math.cos(t) * 0.14), (math.sin(t + 0.1) * 0.158, -0.012, math.cos(t + 0.1) * 0.172), (math.sin(t + 0.05) * 0.15, 0.035, math.cos(t + 0.05) * 0.165), (math.sin(t) * 0.133, 0.05, math.cos(t) * 0.147)], [0.02, 0.016, 0.012, 0.004], 7), old, 'bone')
    for s in S2: [m.put(cable([(s * 0.12, 1.72 - 0.02 * k, -0.06 - 0.03 * k), (s * (0.16 + 0.012 * k), 1.58, -0.07 - 0.02 * k), (s * (0.15 + 0.03 * k), 1.38 - 0.03 * k, -0.05)], [0.012, 0.010, 0.002], 5), 0x8a8478, 'fur', ['head', 'chest']) for k in range(4)]
    # Ermine and rotten velvet.
    f = Field(); f.add(K.torus, (0, 1.47, -0.03), (0, 1, 0.12), 0.225, 0.062); f.limb([(-0.19, 1.45, 0.15), (-0.215, 1.25, 0.19), (-0.20, 1.02, 0.16)], [0.052, 0.046, 0.03], blend=0.04); f.limb([(0.19, 1.45, 0.15), (0.225, 1.30, 0.19)], [0.052, 0.038], blend=0.04); f.cut(E, (0, 1.53, 0.17), (0.11, 0.12, 0.12), blend=0.02); f.push(lambda p: -0.020 * np.abs(noise(p, (34, 14, 34), 3)))
    m.put(sculpt(f, (-0.36, 0.95, -0.36), (0.36, 1.60, 0.28), 0.0092, 4600), lambda p: mix(mix(ermine, 0x8a7a5a, np.clip(fbm(p, 7) + 0.25, 0, 1)), 0x17120f, (np.sin(p[:, 0] * 42) * np.sin(p[:, 1] * 31 + p[:, 2] * 30) > 0.72) * 1.0), 'fur', ['chest', 'torso'])
    f = Field(); f.add(P.skirt(1.46, 0.10, 0.29, 0.50, waves=7, wave=0.036, thick=0.012, deep=1.3, back=True, rag=0.12, seed=7)); f.push(cloth(0.008, (6, 3, 6), 9)); m.put(sculpt(f, (-0.62, -0.02, -0.55), (0.62, 1.52, 0.04), 0.0115, 6500), P.worn(0x5a1230, 0x1e0a12, 0.9, 6), 'cloth', 'swayC')
    m.put(L.ring('belt', (0, 0.925, -0.01), (0.205, 0.145), 0.075, 0.02, segments=36), tarn, 'metal', 'hips'); f = Field(); f.add(P.skirt(0.93, 0.30, 0.165, 0.24, waves=7, wave=0.02, thick=0.010, rag=0.09, seed=3)); f.keep(lambda p: np.abs(p[..., 0]) - 0.13); f.push(cloth(0.006, 9, 3)); m.put(sculpt(f, (-0.17, 0.16, -0.3), (0.17, 0.96, 0.3), 0.0092, 2200), P.worn(0x4a1028, 0x1e0a12, 0.9, 7), 'cloth', ['hips', 'thighL', 'thighR', 'shinL', 'shinR'])
    P.chainlinks(m, [(-0.18, 1.42, 0.2), (-0.10, 1.26, 0.225), (0.0, 1.20, 0.225), (0.10, 1.27, 0.225), (0.17, 1.42, 0.2)], tarn, 'chest', 0.032, 'metal'); m.put(P.disc(0.05, 0.016, (0, 1.165, 0.235)), tarn, 'metal', 'chest'); m.put(ball((0, 1.165, 0.244), (0.024, 0.024, 0.012), 14), 0x3aff9a, 'glow', 'chest')
    # Long bones, plates of rotten armour, a sword that is half a tree of rust.
    f = Field()
    for s in S2:
        x = s * SX; f.limb([(x, 1.38, 0), (x + s * 0.008, 1.22, 0), (x, 1.07, 0)], [0.052, 0.034, 0.05], blend=0.01); f.limb([(x + 0.016, 1.04, 0.0), (x + 0.02, 0.92, 0.012), (x + 0.012, 0.81, 0.012)], [0.03, 0.021, 0.026], blend=0.012); f.limb([(x - 0.02, 1.04, 0.0), (x - 0.022, 0.92, 0.0), (x - 0.012, 0.81, 0.012)], [0.028, 0.02, 0.024], blend=0.012)
    f.push(rough); m.put(sculpt(f, (-0.46, 0.76, -0.08), (0.46, 1.46, 0.08), 0.0075, 2600), old, 'bone', ['chest', 'upperL', 'foreL', 'upperR', 'foreR']); f = Field()
    for s in S2:
        x = s * HX; f.limb([(x * 0.85, 0.88, 0), (x * 1.1, 0.80, 0.0), (x, 0.62, 0.012), (x, 0.45, 0.01)], [0.055, 0.05, 0.04, 0.06], blend=0.02); f.limb([(x, 0.40, 0.012), (x, 0.24, 0.0), (x, 0.09, 0.0)], [0.055, 0.035, 0.042], blend=0.02)
        for k in (-1, 0, 1): f.limb([(x, 0.08, -0.01), (x + k * 0.034, 0.055, 0.08), (x + k * 0.05, 0.024, 0.17)], [0.04, 0.028, 0.017], blend=0.015)
    f.push(rough); f.cut(B, (0, -0.1, 0), (1, 0.1, 1)); m.put(sculpt(f, (-0.3, -0.01, -0.12), (0.3, 0.98, 0.22), 0.0082, 3600), old, 'bone', K.LEGS + ['footL', 'footR']); rust = P.worn(0x4a4f52, 0x6b3a22, 1.0, 9)
    for s in S2:
        x, d = s * SX, side(s); [m.put(K.refine(P.dome((x + s * 0.012, 1.40 - 0.045 * k, 0), 0.135 - 0.012 * k, 0.09, 22, (0.95, 1.05), (0, 0, -s * (0.2 + 0.12 * k))), 0.05), rust, 'steel', f'upper{d}', wear=0.3) for k in range(3)]; [m.put(spike((x + s * (0.02 + 0.045 * k), 1.485 - 0.02 * k, (k - 1) * 0.05), (x + s * (0.06 + 0.07 * k), 1.60 - 0.04 * k, (k - 1) * 0.07), 0.02), old, 'bone', f'upper{d}') for k in range(3)]; m.put(lat([(0.36, 0.082), (0.26, 0.078), (0.14, 0.062)], (s * HX, 0, 0.0), 'y', 16), rust, 'steel', f'shin{d}') if s < 0 else None; m.put(lat([(1.0, 0.07), (0.86, 0.06), (0.845, 0.075)], (x, 0, 0.006), 'y', 16), rust, 'steel', f'fore{d}')
        P.claws(m, old, black, s, x=x, y=0.80, size=1.55, finish='bone')
    K.armband(m, 1.18, r=0.057, x=-SX)
    return m
