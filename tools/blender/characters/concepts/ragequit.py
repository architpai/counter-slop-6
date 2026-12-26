"""THE RAGEQUIT: boss. Faster every three seconds, then a charge with a cleaver. A parry cools it off. Drawn at twice the size."""

import math

import numpy as np

import kit as K
import parts as P
from kit import B, E, R, Field, L, Model, ball, block, cable, cloth, fbm, hull, mix, noise, ridges, sculpt
from parts import S2, bx, lat, pan, side, spike, tub

GIRTH = {'hips': 0.15, 'torso': 0.17, 'chest': 0.19, 'head': 0.1, 'shoulder': 0.06, '*': 0.055}
HOT = 0xff6a1a


# ------------------------------------------------------------------ A: head through the monitor

def a():
    m = Model('ragequit-a', L.humanoid_bones(1.25) + [('jaw', 'head', (0, 0.10, 0.02))], girth=GIRTH); X_, H_ = 0.325, 0.1625
    red, black, skin, flush, key = 0xb8242a, 0x1b1d22, 0xd89a7c, 0xc8402e, 0xd8dade
    hide = lambda p: mix(mix(skin, flush, np.clip(0.35 + fbm(p, 7, 2, 3) + 1.4 * (p[:, 1] - 1.35), 0, 1)), 0x8a1a1a, ridges(p, 9, 5) * 0.55)
    # A vest that gave up, arms like legs.
    f = Field(); f.add(E, (0, 1.28, 0.0), (0.26, 0.20, 0.17)); f.add(E, (0, 1.05, 0.02), (0.20, 0.17, 0.16), blend=0.08); f.add(E, (0, 0.92, 0), (0.19, 0.09, 0.145), blend=0.05); f.add(E, (0, 1.43, -0.06), (0.17, 0.09, 0.12), blend=0.07)
    for s in S2: f.add(E, (s * 0.24, 1.39, 0), (0.12, 0.10, 0.11), blend=0.05); f.add(E, (s * 0.09, 1.32, 0.12), (0.105, 0.075, 0.06), blend=0.03)
    f.push(lambda p: -0.005 * fbm(p, 12, 2, 4) - 0.005 * ridges(p, 9, 5)); 
    vest = lambda p: (np.abs(p[:, 0]) < 0.10 + 0.13 * np.clip((1.42 - p[:, 1]) / 0.14, 0, 1)) & (p[:, 1] < 1.44 - 0.0) & ~((p[:, 2] > 0) & (np.hypot(p[:, 0] / 0.085, (p[:, 1] - 1.45) / 0.11) < 1))
    m.put(sculpt(f, (-0.42, 0.80, -0.26), (0.42, 1.56, 0.26), 0.0085, 6000), lambda p: mix(hide(p), mix(0xe4e2dc, 0xb0a890, np.clip(fbm(p, 8) + 0.2, 0, 1)), vest(p) * 1.0), 'cloth', K.TRUNK); m.put(K.text('GG', 0.17, 0.006, (0, 1.20, 0.186), (-0.02, 0, 0)), red, 'cloth', 'chest'); m.put(cable([(-0.13, 1.205, 0.183), (0, 1.195, 0.20), (0.13, 1.21, 0.183)], 0.008, 6, flat=0.5), black, 'cloth', 'chest')
    P.arms(m, hide, (0.105, 0.098, 0.072, 0.082, 0.052), w=1.25, tris=1500, rough=0.007); P.trousers(m, 0x33383f, 1.25, (0.125, 0.118, 0.095, 0.085), seat=(0.20, 0.115, 0.155), fold=0.009, seed=35)
    for s, d in ((-1, 'L'), (1, 'R')):      # one slipper
        x = s * H_
        if s < 0: P.K.boots if False else None; f = Field(); f.add(E, (x, 0.05, 0.05), (0.06, 0.055, 0.12)); [f.add(E, (x + k * 0.024 - 0.02, 0.03, 0.165 - 0.012 * abs(k)), (0.014, 0.02, 0.022), blend=0.012) for k in (-1, 0, 1, 2)]; f.add(R, (x, 0.06, -0.01), (x, 0.18, -0.005), 0.05, 0.05, blend=0.03); f.cut(B, (x, -0.1, 0), (0.2, 0.1, 0.4)); m.put(sculpt(f, (x - 0.1, -0.01, -0.1), (x + 0.1, 0.22, 0.22), 0.0068, 900), hide, 'skin', f'foot{d}')
        else: f = Field(); f.add(E, (x, 0.07, 0.06), (0.085, 0.075, 0.15)); f.push(lambda p: -0.010 * np.abs(noise(p, 44, 3))); f.cut(B, (x, -0.1, 0), (0.2, 0.1, 0.4)); m.put(sculpt(f, (x - 0.12, -0.01, -0.12), (x + 0.12, 0.17, 0.26), 0.0075, 900), red, 'fur', f'foot{d}'); m.put(tub((x, 0.06, -0.01), (x, 0.2, -0.01), 0.052, 14), hide, 'skin', f'foot{d}'); [m.put(spike((x + e * 0.04, 0.12, 0.12), (x + e * 0.055, 0.20, 0.10), 0.022), red, 'fur', f'foot{d}') for e in S2]; [m.put(ball((x + e * 0.03, 0.125, 0.165), 0.012, 8), 0xf4f1e8, 'mask', f'foot{d}') for e in S2]
    # The monitor he wears, the glass out of it, his head in.
    h = lambda o, c, f='polymer', b_='head': m.put(o, c, f, b_); cy, W2, H2 = 1.68, 0.36, 0.225
    for lo, hi in (((-W2, cy + H2 - 0.035, 0.0), (W2, cy + H2, 0.05)), ((-W2, cy - H2, 0.0), (W2, cy - H2 + 0.05, 0.05)), ((-W2, cy - H2, 0), (-W2 + 0.03, cy + H2, 0.05)), ((W2 - 0.03, cy - H2, 0), (W2, cy + H2, 0.05))): h(L.place(bx(tuple(np.subtract(hi, lo)), tuple(np.add(hi, lo) / 2 - np.array((0, cy, 0))), bev=0.007), (0, cy, 0), (0, 0, 0.07)), black)
    rng = np.random.default_rng(12)
    for i in range(17):      # jagged glass left round the hole, still showing the game
        t = math.tau * i / 17; t1 = math.tau * (i + 1) / 17; edge = lambda t: np.array((np.clip(math.cos(t) * 0.55, -W2 + 0.02, W2 - 0.02), np.clip(math.sin(t) * 0.40, -H2 + 0.02, H2 - 0.02))); p0, p1 = edge(t), edge(t1); tip = (p0 + p1) / 2; tip = tip / np.linalg.norm(tip) * rng.uniform(0.15, 0.20); o = hull([(p0[0], p0[1], z) for z in (0.018, 0.030)] + [(p1[0], p1[1], z) for z in (0.018, 0.030)] + [(tip[0], tip[1], z + 0.012) for z in (0.018, 0.030)], 0.0008, 1); h(L.place(o, (0, cy, 0), (0, 0, 0.07)), (0x2a5ad8, 0x1a3a9a, 0x3a7aff)[i % 3], 'glow')
    [h(L.place(K.text(w_, 0.082, 0.004, (x_, 0.12, 0.046)), (0, cy, 0), (0, 0, 0.07)), 0xff2a2a, 'glow') for w_, x_ in (('YOU', -0.235), ('DIED', 0.235))]; h(L.place(bx((0.06, 0.016, 0.004), (0, -H2 + 0.022, 0.052)), (0, cy, 0), (0, 0, 0.07)), 0xb7bcc2, 'metal'); h(L.place(bx((0.008, 0.008, 0.004), (W2 - 0.04, -H2 + 0.022, 0.052)), (0, cy, 0), (0, 0, 0.07)), 0x4dff6a, 'glow'); h(bx((0.12, 0.10, 0.03), (0, cy - 0.12, -0.14), rot=(0.3, 0, 0.07)), black); [h(cable([(s * 0.12, cy - 0.18, 0.0), (s * 0.18, 1.42, -0.16), (s * 0.08, 1.22, -0.21)], 0.011, 7), black, 'rubber', ['head', 'chest']) for s in S2]
    f = Field(); f.add(E, (0, 1.70, 0.02), (0.115, 0.135, 0.125)); f.add(E, (0, 1.615, 0.055), (0.10, 0.065, 0.085), blend=0.04); f.add(E, (0, 1.665, 0.145), (0.024, 0.032, 0.028), blend=0.02); f.add(R, (0, 1.62, 0), (0, 1.46, -0.01), 0.095, 0.13, blend=0.04)
    for s in S2: f.add(E, (s * 0.048, 1.735, 0.118), (0.045, 0.02, 0.028), blend=0.018); f.cut(E, (s * 0.046, 1.70, 0.142), (0.032, 0.017, 0.03), blend=0.008); f.add(E, (s * 0.115, 1.68, 0.01), (0.018, 0.036, 0.026), blend=0.012)
    f.cut(E, (0, 1.592, 0.135), (0.068, 0.042, 0.06), blend=0.012); f.push(lambda p: -0.004 * fbm(p, 15, 2, 5) - 0.005 * ridges(p, 11, 3)); m.put(sculpt(f, (-0.18, 1.42, -0.15), (0.18, 1.86, 0.2), 0.0068, 3000), lambda p: mix(hide(p), 0x5a0c10, (np.hypot(p[:, 0] / 0.066, (p[:, 1] - 1.592) / 0.042) < 0.95) * (p[:, 2] > 0.05) * 1.0), 'skin', ['head', 'chest'])
    for s in S2: h(ball((s * 0.046, 1.70, 0.124), (0.021, 0.018, 0.014), 14), 0xfff4ec, 'mask'); h(ball((s * 0.043, 1.699, 0.1375), 0.0062, 8), 0x14080a, 'mask'); h(L.place(bx((0.085, 0.022, 0.026), (0, 0, 0), bev=0.008), (s * 0.052, 1.737, 0.150), (0, s * 0.3, s * 0.45)), 0x3a1a12, 'fur'); h(cable([(s * 0.095, 1.80, 0.07), (s * 0.108, 1.76, 0.075), (s * 0.095, 1.72, 0.09)], [0.004, 0.0075, 0.004], 6), 0xa82a2a, 'skin')
    [h(bx((0.0155, 0.019, 0.012), ((i - 3) * 0.0165, 1.592 + e * (0.031 - 0.0012 * (i - 3) ** 2), 0.121 - 0.0018 * (i - 3) ** 2), bev=0.003), 0xf0ead8, 'mask') for i in range(7) for e in S2]
    for i in range(9): t = (i - 4) * 0.33; h(cable([(math.sin(t) * 0.09, 1.80, math.cos(t) * 0.02), (math.sin(t) * 0.13, 1.88, -0.02), (math.sin(t) * 0.17, 1.93 + 0.02 * (i % 2), -0.05)], [0.036, 0.024, 0.002], 6, 4), 0x3a1a12, 'fur')
    # The cleaver: half a keyboard, bolted to a chair leg. The other half is round his neck.
    x = X_; g = P.hand(m, 1, 1.25, y=0.755); g(tub((0, 0, -0.14), (0, 0, 0.22), 0.021, 14), 0x5a626c, 'metal'); [g(L.ring('tape', (0, 0, -0.08 + 0.035 * i), (0.022, 0.022), 0.028, 0.003, axis='z', segments=14), red if i % 2 else black, 'cloth') for i in range(5)]
    g(hull([(e * 0.017, y, z) for e in S2 for y, z in ((-0.075, 0.18), (0.155, 0.18), (-0.075, 0.70), (0.155, 0.62))], 0.006), 0x2a2d34, 'polymer')
    for i in range(4):
        for j in range(9): 
            if (i, j) in ((3, 8), (0, 8), (1, 5)): continue
            [g(bx((0.014, 0.044, 0.044), (e * 0.022, -0.048 + 0.054 * i, 0.215 + 0.051 * j), bev=0.006), red if (i, j) in ((1, 3), (2, 2), (2, 3), (2, 4), (0, 0)) else key, 'polymer') for e in S2]
    [g(hull([(-0.012, y0, z0), (0.012, y0, z0), (-0.012, y1, z1), (0.012, y1, z1), (0, yt, zt)], 0.002, 1), 0x6f8a5a, 'polymer') for y0, z0, y1, z1, yt, zt in ((-0.07, 0.70, -0.01, 0.685, -0.055, 0.80), (0.0, 0.68, 0.06, 0.66, 0.02, 0.755), (0.07, 0.655, 0.15, 0.625, 0.12, 0.735))]; g(hull([(e * 0.006, y, z) for e in S2 for y, z in ((-0.08, 0.17), (-0.115, 0.22), (-0.115, 0.68), (-0.08, 0.72))], 0.002), 0xc8ccd0, 'metal'); g(cable([(0, 0.10, 0.19), (0.03, 0.14, 0.05), (0.0, 0.08, -0.10), (0.05, -0.02, -0.22)], 0.008, 6), black, 'rubber')
    P.claws(m, hide, 0xe8d8c4, -1, x=-X_, size=1.35); K.gloves(m, hide, 'skin', scale=1.35) if False else m.put(sculpt(Field().add(E, (X_, 0.755, 0.02), (0.052, 0.055, 0.06)).push(lambda p: 0.008 * np.sin(p[..., 1] * 150) * (p[..., 0] > X_)), (X_ - 0.08, 0.68, -0.07), (X_ + 0.08, 0.83, 0.11), 0.0068, 600), hide, 'skin', 'foreR')
    m.put(cable([(math.sin(t) * 0.155, 1.465 - 0.06 * max(0, math.cos(t)), 0.0 + math.cos(t) * 0.165) for t in np.linspace(0, math.tau, 26)], 0.0115, 7, 2), black, 'rubber', 'chest'); K.armband(m, 1.2, r=0.112); m.put(L.ring('waist', (0, 0.965, 0.005), (0.20, 0.158), 0.05, 0.012, segments=32), black, 'cloth', 'hips'); return m


# ------------------------------------------------------------------ B: the furnace

def b():
    m = Model('ragequit-b', L.humanoid_bones(1.3) + [('spinXB', 'foreR', (0, -0.95, 0.02))], girth=GIRTH); X_, H_ = 0.338, 0.169
    red, iron, brass, yellow = 0x9a2418, 0x2a2c30, 0xb98a3a, 0xffc23a
    paint = P.worn(red, 0x2a1a16, 0.75, 8, 3); t_ = lambda o, c, f='paint', b_='chest', **k: m.put(o, c, f, b_, **k)
    # A firebox with shoulders: plates apart, the heat showing in every gap.
    t_(ball((0, 1.24, 0), (0.235, 0.225, 0.17), 30), lambda p: mix(HOT, yellow, np.clip(0.4 + fbm(p, 7), 0, 1)), 'glow', 'torso'); t_(ball((0, 0.95, 0), (0.17, 0.11, 0.13), 20), HOT, 'glow', 'hips')
    for i in range(5):
        y = 1.40 - 0.077 * i; w = (0.255, 0.275, 0.268, 0.245, 0.215)[i]
        for s in S2: o = L.curved_panel('plate', w * 1.28, 0.064, 0.03, 0.235, centre=(0, 0, 0), cols=12, rows=2, bevel=0.007); L.place(o, (0, 0, 0), (-0.12, 0, 0)); L.place(o, (s * w * 0.50, y, 0.165 - 0.0 * i), (0, s * 0.48, 0)); t_(K.refine(o, 0.05), paint, b_='chest' if i < 3 else 'torso'); o = L.curved_panel('back', w * 1.28, 0.064, 0.03, 0.235, cols=10, rows=2, bevel=0.007); L.place(o, (s * w * 0.50, y, -0.165), (0, math.pi - s * 0.48, 0)); t_(K.refine(o, 0.05), paint, b_='chest' if i < 3 else 'torso')
    t_(hull([(s * x, y, z) for s in S2 for x, y, z in ((0.14, 1.52, 0.07), (0.14, 1.52, -0.13), (0.27, 1.45, 0.10), (0.27, 1.45, -0.15), (0.10, 1.44, 0.17))], 0.014), iron, 'steel'); t_(L.ring('belt', (0, 0.99, 0), (0.205, 0.165), 0.06, 0.022, segments=34), iron, 'steel', 'hips'); t_(P.disc(0.06, 0.03, (0, 0.99, 0.19)), brass, 'metal', 'hips'); t_(P.disc(0.035, 0.008, (0, 0.99, 0.208), n=20), HOT, 'glow', 'hips')
    [t_(hull([(s * (0.06 + a_), 0.95, z) for a_ in (0, 0.10) for z in (0.13, 0.155)] + [(s * (0.07 + a_), 0.68, z) for a_ in (0, 0.085) for z in (0.15, 0.17)], 0.008), paint, b_=f'thigh{side(s)}') for s in S2]
    # Exhausts for shoulders, open mouths, fire in them.
    for s, d in ((-1, 'L'), (1, 'R')):
        for k, (dx, h_, z) in enumerate(((0.10, 0.36, -0.10), (0.185, 0.30, -0.10), (0.265, 0.22, -0.10))): p0 = np.array((s * dx, 1.45, z)); p2 = p0 + np.array((s * (0.05 + 0.05 * k), h_, -0.07)); t_(cable([tuple(p0), tuple((p0 + p2) / 2 + (0, 0.01, 0.01)), tuple(p2)], [0.038, 0.036, 0.040], 14, 5), P.worn(0x6a6e74, 0x5a2a16, 0.9, 14), 'steel'); rot = (-0.2, 0, -s * (0.14 + 0.16 * k)); t_(lat([(-0.02, 0.041), (0.012, 0.050), (0.014, 0.036), (0.0, 0.034)], tuple(p2), 'y', 16, rot=rot), iron, 'steel'); t_(lat([(0.002, 0.036), (0.006, 0)], tuple(p2), 'y', 14, rot=rot), yellow, 'glow'); e = p2 + np.array((s * 0.03, 0.11 + 0.02 * (k == 0), -0.03)); t_(cable([tuple(p2), tuple(p2 * 0.5 + e * 0.5 + (s * 0.012, 0, 0.012)), tuple(e)], [0.030, 0.024, 0.002], 8, 4), HOT, 'glow')
        x = s * X_; [m.put(K.refine(P.dome((x + s * 0.01 * k, 1.40 - 0.05 * k, 0), 0.145 - 0.012 * k, 0.09, 22, (0.95, 1.05), (0, 0, -s * (0.35 + 0.1 * k))), 0.05), paint, 'paint', f'upper{d}') for k in range(3)]; m.put(tub((x, 1.32, 0), (x, 1.07, 0), 0.056, 16), HOT, 'glow', f'upper{d}'); [m.put(L.ring('rib', (x, 1.24 - 0.05 * k, 0), (0.060, 0.060), 0.03, 0.014, segments=18), iron, 'steel', f'upper{d}') for k in range(4)]; m.put(lat([(-0.07, 0), (-0.07, 0.062), (0.07, 0.062), (0.07, 0)], (x, 1.06, 0), 'x', 20), brass, 'metal', f'fore{d}'); m.put(lat([(1.03, 0.07), (0.97, 0.092), (0.84, 0.076), (0.83, 0.06)], (x, 0, 0.004), 'y', 8), paint, 'paint', f'fore{d}'); [m.put(spike((x + s * 0.07, 0.98 - 0.05 * k, -0.02), (x + s * 0.15, 1.02 - 0.05 * k, -0.05), 0.020, sides=6), iron, 'steel', f'fore{d}') for k in range(2)]
        hx = s * H_; m.put(tub((hx, 0.84, 0), (hx, 0.46, 0), 0.07, 16), iron, 'steel', f'thigh{d}'); m.put(hull([(hx + s * u, y, z) for u in (-0.06, 0.10) for y, z in ((0.80, 0.10), (0.80, -0.09), (0.52, 0.095), (0.52, -0.075))], 0.014), paint, 'paint', f'thigh{d}'); m.put(hull([(hx + u, y, z) for u in (-0.05, 0.05) for y, z in ((0.50, 0.08), (0.42, 0.14), (0.35, 0.09), (0.46, 0.03))], 0.012), brass, 'metal', f'shin{d}'); m.put(tub((hx, 0.42, 0), (hx, 0.10, 0), 0.062, 16), HOT, 'glow', f'shin{d}'); [m.put(hull([(hx + math.sin(t + e) * r_, y, math.cos(t + e) * r_) for e in (-0.42, 0.42) for y, r_ in ((0.36, 0.085), (0.36, 0.11), (0.12, 0.09), (0.12, 0.13))], 0.008), paint if k % 2 == 0 else iron, 'paint' if k % 2 == 0 else 'steel', f'shin{d}') for k, t in enumerate(np.linspace(0, math.tau, 6)[:-1])]; m.put(hull([(hx + u, 0, z) for u in (-0.115, 0.115) for z in (-0.14, 0.21)] + [(hx + u, 0.10, z) for u in (-0.085, 0.085) for z in (-0.10, 0.09)] + [(hx + u, 0.055, 0.20) for u in (-0.09, 0.09)], 0.016), iron, 'steel', f'foot{d}')
    # The head: a boiler door with a scowl cut in it.
    h = lambda o, c, f='steel': m.put(o, c, f, 'head'); h(ball((0, 1.66, 0), (0.105, 0.125, 0.105), 22), lambda p: mix(HOT, yellow, np.clip(0.5 + noise(p, 14, 3), 0, 1)), 'glow')
    f = Field(); f.add(E, (0, 1.68, -0.005), (0.145, 0.165, 0.15)); f.add(B, (0, 1.58, 0.05), (0.095, 0.06, 0.075), 0.03, blend=0.03); f.cut(E, (0, 1.66, 0), (0.118, 0.138, 0.118), blend=0.004)
    for s in S2: f.cut(lambda p, s=s: S_box(p, s), blend=0.004)
    [f.cut(B, (x, 1.575, 0.12), (0.0085, 0.045, 0.06), blend=0.003) for x in (-0.066, -0.040, -0.0135, 0.0135, 0.040, 0.066)]; f.push(lambda p: -0.003 * fbm(p, 16, 2, 5)); m.put(sculpt(f, (-0.18, 1.48, -0.19), (0.18, 1.88, 0.18), 0.0062, 5200), paint, 'paint', 'head')
    h(cable([(0, 1.73, 0.15), (0, 1.84, 0.075), (0, 1.86, -0.03), (0, 1.80, -0.13)], [0.016, 0.02, 0.02, 0.014], 9), brass, 'metal'); [h(cable([(s * 0.11, 1.76, 0.02), (s * 0.20, 1.82, 0.03), (s * 0.235, 1.95, 0.07)], [0.042, 0.032, 0.004], 10, 7), iron) for s in S2]; [h(ball((s * 0.10, 1.60 + 0.035 * k, 0.112 - 0.01 * k), 0.010, 7), brass, 'metal') for s in S2 for k in range(2)]; m.put(L.ring('neck', (0, 1.51, 0), (0.095, 0.095), 0.05, 0.02, segments=24), iron, 'steel', 'chest')
    # A gauge on the chest, past the red.
    t_(lat([(0, 0.07), (0.03, 0.07), (0.036, 0.06), (0.028, 0.056)], (0, 1.33, 0.225), 'z', 28), brass, 'metal'); t_(lat([(0.026, 0.057), (0.028, 0)], (0, 1.33, 0.225), 'z', 24), 0xfff0cc, 'glow'); t_(bx((0.007, 0.05, 0.004), (0.02, 1.335, 0.256), rot=(0, 0, -1.35), bev=0), P.HOSTILE, 'paint'); [t_(L.place(bx((0.005, 0.012, 0.003), (0, 0.045, 0), bev=0), (0, 1.33, 0.255), (0, 0, 1.6 - 0.45 * i)), P.HOSTILE if i > 5 else 0x17181b, 'paint') for i in range(8)]
    # A chainsaw the length of a leg, its chain red hot.
    g = P.hand(m, 1, 1.3, y=0.755); g(K.refine(bx((0.13, 0.17, 0.26), (0, 0.02, 0.10), bev=0.022, seg=3), 0.07), paint, 'paint'); g(cable([(0, 0.10, 0.0), (0, 0.16, 0.05), (0, 0.16, 0.18), (0, 0.10, 0.22)], 0.014, 9), iron, 'rubber'); g(lat([(-0.02, 0.06), (0.012, 0.06), (0.02, 0.045), (0.02, 0)], (0.065, 0.02, 0.10), 'x', 24), iron, 'steel'); g(L.ring('glow', (0.085, 0.02, 0.10), (0.036, 0.036), 0.006, 0.008, axis='x', segments=20), HOT, 'glow'); bar = [(-0.045, 0.20), (0.075, 0.20), (0.080, 0.74), (0.062, 0.80), (0.015, 0.825), (-0.032, 0.80), (-0.05, 0.74)]; g(pan([(z, y) for y, z in bar], 0.018, plane='zy', bev=0.004), P.worn(0x7a8088, 0x3a2018, 0.7, 12), 'steel')
    per = [np.array(q) for q in ((-0.056, 0.24), (-0.060, 0.74), (-0.038, 0.808), (0.015, 0.836), (0.068, 0.808), (0.090, 0.74), (0.085, 0.24))]; walk = [(per[i] * (1 - t) + per[i + 1] * t, per[i + 1] - per[i]) for i in range(6) for t in np.arange(0, 1, 0.03 / np.linalg.norm(per[i + 1] - per[i]))]
    for i, (q, d_) in enumerate(walk): d_ = d_ / np.linalg.norm(d_); n = np.array((-d_[1], d_[0])) * 1.0; n = n if n @ (q - np.array((0.015, 0.5))) > 0 or abs(q[1] - 0.5) < 0.3 and n[0] * (q[0] - 0.015) > 0 else -n; tip = q + n * 0.024 + d_ * 0.010; g(hull([(e * 0.012, *(q + d_ * k)) for e in S2 for k in (-0.013, 0.013)] + [(e * 0.008, *tip) for e in S2], 0.002, 1), HOT if i % 2 == 0 else yellow, 'glow')
    m.put(sculpt(Field().add(B, (X_, 0.755, 0.02), (0.045, 0.045, 0.05), 0.025), (X_ - 0.09, 0.67, -0.07), (X_ + 0.09, 0.84, 0.11), 0.0075, 400), iron, 'steel', 'foreR'); P.claws(m, iron, HOT, -1, x=-X_, size=1.5, finish='steel'); return m


def S_box(p, s):
    """The slanted eye slot of the furnace's helmet."""
    q = p - np.array((s * 0.056, 1.70, 0.13), np.float32); a_ = s * 0.36; x, y = q[..., 0] * math.cos(a_) + q[..., 1] * math.sin(a_), -q[..., 0] * math.sin(a_) + q[..., 1] * math.cos(a_)
    return np.maximum(np.maximum(np.abs(x) - 0.046, np.abs(y) - 0.0135), np.abs(q[..., 2]) - 0.07)


# ------------------------------------------------------------------ C: the boiling point

def c():
    m = Model('ragequit-c', L.humanoid_bones(1.3) + [('jaw', 'head', (0, 0.08, 0.04)), ('heavy-melee', 'foreR', (0, 0, 0))], girth=GIRTH, sigma=0.03); X_, H_ = 0.338, 0.169
    crust, ash, lava, white = 0x241c1c, 0x5a4a46, 0xff5a14, 0xffd060
    crack = lambda p, k=6.5: np.clip(1 - np.minimum(np.abs(noise(p, k, 3)) * 7.5, np.abs(noise(p, k * 1.7, 9)) * 9), 0, 1)
    # Two layers: the light inside, and a crust that no longer covers it.
    rock = lambda p: mix(mix(crust, ash, np.clip(0.3 + fbm(p, 9, 3, 4), 0, 1)), 0x9a3414, np.clip(crack(p) * 1.5, 0, 1)); melt = lambda p: mix(lava, white, np.clip(0.3 + fbm(p, 6, 2, 5), 0, 1))
    def skin(make, lo, hi, step, tris, bones_, k=6.5):
        f = make(); f.push(lambda p: 0.018); m.put(sculpt(f, lo, hi, step * 1.15, int(tris * 0.35)), melt, 'glow', bones_)
        f = make(); f.push(lambda p: 0.032 * crack(p, k) - 0.010 * fbm(p, 12, 3, 6)); m.put(sculpt(f, lo, hi, step, tris, smooth=1), rock, 'bark', bones_)
    def body():
        f = Field(); f.add(E, (0, 1.29, 0.0), (0.285, 0.22, 0.19)); f.add(E, (0, 1.45, -0.09), (0.21, 0.13, 0.155), blend=0.08); f.add(E, (0, 1.05, 0.0), (0.185, 0.16, 0.145), blend=0.07); f.add(E, (0, 0.92, 0), (0.18, 0.09, 0.14), blend=0.05)
        for s in S2: f.add(E, (s * 0.255, 1.40, 0), (0.13, 0.11, 0.12), blend=0.05); f.add(E, (s * 0.095, 1.33, 0.135), (0.11, 0.08, 0.06), blend=0.03); [f.add(E, (s * 0.044, 1.15 - 0.075 * k, 0.13), (0.042, 0.035, 0.026), blend=0.016) for k in range(3)]
        f.add(R, (0, 1.45, -0.02), (0, 1.60, 0.03), 0.13, 0.095, blend=0.05); return f
    skin(body, (-0.44, 0.80, -0.30), (0.44, 1.66, 0.26), 0.0088, 9500, K.TRUNK)
    for s, d in ((-1, 'L'), (1, 'R')):
        x, hx = s * X_, s * H_
        def arm(): f = Field(); f.limb([(x - s * 0.05, 1.41, 0), (x, 1.36, 0), (x + s * 0.02, 1.2, 0), (x, 1.06, 0), (x + s * 0.008, 0.95, 0.01), (x, 0.81, 0.02)], [0.12, 0.118, 0.105, 0.078, 0.095, 0.066], blend=0.03); return f
        skin(arm, (x - 0.19, 0.74, -0.16), (x + 0.19, 1.55, 0.16), 0.0085, 2600, ['chest', f'upper{d}', f'fore{d}'], 8)
        def leg():
            f = Field(); f.limb([(hx * 0.75, 0.87, 0), (hx * 1.08, 0.64, 0.04), (hx, 0.44, 0.04), (hx, 0.24, -0.055), (hx, 0.09, 0.0)], [0.145, 0.132, 0.085, 0.078, 0.07], blend=0.04); [f.limb([(hx, 0.06, 0.0), (hx + k * 0.065, 0.045, 0.12), (hx + k * 0.08, 0.026, 0.19)], [0.07, 0.048, 0.030], blend=0.025) for k in (-1, 0, 1)]; f.cut(B, (0, -0.1, 0), (1, 0.1, 1)); return f
        skin(leg, (hx - 0.2, -0.01, -0.2), (hx + 0.2, 1.05, 0.26), 0.009, 3000, ['hips', f'thigh{d}', f'shin{d}', f'foot{d}'], 8); [m.put(spike((hx + k * 0.08, 0.034, 0.20), (hx + k * 0.092, 0.004, 0.28), 0.024, (0, 0.012, 0)), 0x120c0c, 'bone', f'foot{d}') for k in (-1, 0, 1)]
        # Slag spines on the shoulders and down the arm.
        for i in range(6): t = i / 5; q = np.array((x + s * (0.02 + 0.09 * t), 1.49 - 0.16 * t, -0.07 + 0.03 * (i % 3))); e = q + np.array((s * (0.05 + 0.10 * t), 0.17 - 0.12 * t, -0.05)); m.put(spike(tuple(q), tuple(e), 0.036 - 0.008 * t, sides=6), lambda p, q=q: mix(lava, crust, np.clip(np.linalg.norm(p - q, axis=1) / 0.07, 0, 1)), 'bark', f'upper{d}')
        [m.put(spike((x + s * 0.06, 1.0 - 0.06 * k, -0.04), (x + s * 0.12, 1.03 - 0.06 * k, -0.12), 0.022, sides=6), crust, 'bark', f'fore{d}') for k in range(3)]
    [m.put(spike((0, 1.55 - 0.10 * k, -0.20 - 0.02 * math.sin(k)), (0, 1.64 - 0.11 * k, -0.35 + 0.02 * k), 0.040 - 0.004 * k, sides=6), lambda p: mix(lava, crust, np.clip((-0.20 - p[:, 2]) / 0.06, 0, 1)), 'bark', 'chest' if k < 3 else 'torso') for k in range(5)]
    # The skull: all brow and jaw, a furnace behind the teeth.
    def skull():
        f = Field(); f.add(E, (0, 1.70, 0.04), (0.135, 0.125, 0.14)); f.add(E, (0, 1.635, 0.12), (0.095, 0.06, 0.08), blend=0.04)
        for s in S2: f.add(E, (s * 0.06, 1.735, 0.145), (0.06, 0.028, 0.04), blend=0.02); f.cut(E, (s * 0.062, 1.692, 0.175), (0.042, 0.022, 0.04), blend=0.01); f.add(E, (s * 0.105, 1.65, 0.10), (0.032, 0.034, 0.05), blend=0.02); f.cut(E, (s * 0.018, 1.655, 0.205), (0.010, 0.018, 0.02), blend=0.006)
        return f
    f = skull(); f.push(lambda p: 0.026 * crack(p, 8) - 0.008 * fbm(p, 14, 3, 6)); m.put(sculpt(f, (-0.19, 1.54, -0.13), (0.19, 1.86, 0.24), 0.0068, 4600, smooth=1), rock, 'bark', 'head'); f = skull(); f.push(lambda p: 0.016); m.put(sculpt(f, (-0.19, 1.54, -0.13), (0.19, 1.86, 0.24), 0.009, 1200), melt, 'glow', 'head')
    f = Field()
    for s in S2: f.limb([(s * 0.10, 1.63, 0.04), (s * 0.10, 1.565, 0.09), (s * 0.055, 1.54, 0.175), (0, 1.535, 0.195)], [0.034, 0.042, 0.038, 0.038], blend=0.025); f.limb([(s * 0.055, 1.53, 0.18), (s * 0.065, 1.49, 0.21)], [0.028, 0.008], blend=0.02)
    f.push(lambda p: -0.008 * fbm(p, 14, 3, 6) + 0.012 * crack(p, 9)); m.put(sculpt(f, (-0.17, 1.46, -0.02), (0.17, 1.69, 0.26), 0.0068, 2000), rock, 'bark', 'jaw'); m.put(ball((0, 1.60, 0.10), (0.078, 0.045, 0.085), 18), white, 'glow', 'head')
    for i in range(9): x = (i - 4) * 0.0195; z = 0.192 - 7 * x * x; m.put(spike((x, 1.618, z), (x, 1.575 - 0.014 * (i in (2, 6)), z + 0.006), 0.0115, sides=6), 0x2a1c18, 'bone', 'head'); m.put(spike((x + 0.009, 1.560, z - 0.004), (x + 0.009, 1.605 + 0.018 * (i in (1, 6)), z + 0.004), 0.0115, sides=6), 0x2a1c18, 'bone', 'jaw') if i < 8 else None
    for s in S2:
        m.put(ball((s * 0.062, 1.692, 0.145), (0.026, 0.015, 0.018), 14), white, 'glow', 'head'); horn = lambda p: mix(mix(0x3a2a26, 0x120c0c, np.clip(noise(p, (20, 20, 20), 3) + 0.4, 0, 1)), lava, np.clip(K.smooth01(1.95, 2.10, p[:, 1]), 0, 1))
        m.put(cable([(s * 0.09, 1.78, 0.05), (s * 0.20, 1.84, 0.02), (s * 0.29, 1.94, 0.04), (s * 0.28, 2.06, 0.12), (s * 0.23, 2.13, 0.19)], [0.060, 0.056, 0.044, 0.026, 0.003], 14, 8), horn, 'bark', 'head'); m.put(cable([(s * 0.115, 1.74, 0.0), (s * 0.19, 1.735, -0.05), (s * 0.23, 1.80, -0.11)], [0.034, 0.026, 0.003], 9, 6), 0x241818, 'bark', 'head')
    # Flames off the back of the head.
    for i in range(13): t = (i - 6) * 0.26; q = np.array((math.sin(t) * 0.09, 1.80 - 0.02 * abs(i - 6) * 0.4, -0.02 - 0.02 * math.cos(t))); n = 0.17 + 0.09 * math.cos(t) + 0.03 * (i % 2); m.put(cable([tuple(q), tuple(q + (math.sin(t) * 0.04, n * 0.5, -0.02)), tuple(q + (math.sin(t) * 0.05 + 0.012 * (-1) ** i, n, -0.08))], [0.034, 0.026, 0.002], 7, 5), lambda p, q=q: mix(white, lava, np.clip((p[:, 1] - q[1]) / 0.13, 0, 1)), 'glow', 'head')
    # The cleaver: a slab of cooled slag with a molten edge, the handle fused to its fist.
    g = P.hand(m, 1, 1.3, y=0.755, bone='heavy-melee'); g(cable([(0, 0.0, -0.17), (0, 0.005, 0.02), (0, 0, 0.18)], [0.024, 0.028, 0.034], 10), crust, 'bark'); f = Field(); out = np.array(((-0.07, 0.15), (0.17, 0.17), (0.20, 0.46), (0.15, 0.80), (-0.05, 0.72), (-0.09, 0.40)))
    def slab(p):
        d = np.full(p.shape[:-1], -9.0)
        for (y0, z0), (y1, z1) in zip(out, np.roll(out, -1, 0)): n = np.array((z1 - z0, -(y1 - y0))); n = n / np.linalg.norm(n); d = np.maximum(d, -((p[..., 1] - y0) * n[0] + (p[..., 2] - z0) * n[1])) if False else np.maximum(d, (p[..., 1] - y0) * n[0] + (p[..., 2] - z0) * n[1])
        edge = np.clip((p[..., 1] - 0.05) / 0.14, 0, 1); return np.maximum(d, np.abs(p[..., 0]) - (0.036 - 0.028 * edge))
    f.add(slab); f.push(lambda p: 0.014 * crack(p, 8) - 0.007 * fbm(p, 13, 3, 4)); [f.cut(E, (0, 0.20, z), (0.1, 0.03, 0.035), blend=0.01) for z in (0.30, 0.55)]; g(sculpt(f, (-0.07, -0.13, 0.1), (0.07, 0.25, 0.86), 0.0088, 3600), lambda p: mix(rock(p), melt(p), np.clip((p[:, 1] - 0.115) / 0.035, 0, 1)), 'bark'); f = Field(); f.add(slab); f.keep(lambda p: 0.105 - p[..., 1]); f.push(lambda p: -0.003 + 0.004 * noise(p, 30, 3)); [f.cut(E, (0, 0.20, z), (0.1, 0.03, 0.035), blend=0.01) for z in (0.30, 0.55)]; g(sculpt(f, (-0.05, 0.08, 0.1), (0.05, 0.25, 0.86), 0.0085, 1500), melt, 'glow')
    m.put(sculpt(Field().add(E, (X_, 0.755, 0.02), (0.066, 0.066, 0.072)).push(lambda p: 0.018 * crack(p, 10) - 0.008 * fbm(p, 16, 2, 3)), (X_ - 0.1, 0.66, -0.09), (X_ + 0.1, 0.85, 0.13), 0.0075, 800), rock, 'bark', 'foreR'); P.claws(m, rock, 0x120c0c, -1, x=-X_, size=1.7, finish='bark'); K.armband(m, 1.18, r=0.119); return m
