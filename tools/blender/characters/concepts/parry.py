"""PARRY MAIN: puts a blade up and sends the bullets back."""

import math

import numpy as np

import kit as K
import parts as P
from kit import B, E, R, Field, L, Model, ball, block, cable, cloth, fbm, hull, mix, noise, ridges, sculpt
from parts import S2, bx, lat, pan, side, spike, tub


# ------------------------------------------------------------------ A: the main character

def a():
    m = Model('parry-a', L.humanoid_bones(1.0) + [('swayS', 'chest', (0.06, 0.24, -0.10)), ('swayC', 'hips', (0, 0.12, -0.08))])
    black, violet, white, gold, skin = 0x1f1d29, 0x7a4ad0, 0xe9e6ee, 0xd8ae3a, 0xe0b093
    P.trunk(m, white, 1.0, (0.182, 0.17, 0.12), (0.14, 0.15, 0.105), fold=0.004, seed=3, neck=False)
    # A long coat worn open, for no reason but the wind.
    f = Field(); f.add(E, (0, 1.26, 0), (0.202, 0.19, 0.137)); f.add(E, (0, 1.05, 0), (0.158, 0.15, 0.122), blend=0.07)
    for s in S2: f.add(E, (s * 0.175, 1.39, 0), (0.09, 0.07, 0.08), blend=0.05)
    f.add(K.torus, (0, 1.485, -0.02), (0, 1, 0.35), 0.105, 0.028, blend=0.02); f.cut(lambda p: np.where(p[..., 2] > 0, np.abs(p[..., 0]) - 0.062, 1.0), blend=0.006); f.push(cloth(0.004, (8, 5, 8), 5)); f.cut(B, (0, 0.85, 0), (0.4, 0.12, 0.4), blend=0.006)
    m.put(sculpt(f, (-0.32, 0.94, -0.2), (0.32, 1.56, 0.2), 0.008, 3600), black, 'cloth', K.TRUNK)
    f = Field(); f.add(P.skirt(1.03, 0.34, 0.15, 0.34, (0.075, 0.2), 6, 0.026, 0.011, 1.0, rag=0.045, seed=6))
    m.put(sculpt(f, (-0.44, 0.24, -0.44), (0.44, 1.06, 0.40), 0.009, 5000), P.lined(black, violet, 1.03, 0.34, 0.15, 0.34, 6, 0.026, 1.0, 6), 'cloth', ['swayC', 'thighL', 'thighR'])
    K.sleeves(m, black, (0.074, 0.064, 0.063, 0.056), seed=7)
    for s in S2:
        d, x = side(s), s * 0.26
        for y in (0.90, 0.935): m.put(L.ring('cuff', (x, y, 0.012), (0.062, 0.062), 0.012, 0.005, segments=20), gold, 'metal', f'fore{d}')
        m.put(L.strap('edge', [(s * 0.066, 1.46, 0.105), (s * 0.068, 1.3, 0.137), (s * 0.068, 1.1, 0.13), (s * 0.072, 0.98, 0.128)], 0.016, 0.01, None, (0, 0, 1)), gold, 'metal', 'chest')
        for i in range(3): m.put(L.strap('leg', [(math.sin(t) * 0.093 + s * 0.13, 0.70 - 0.05 * i, math.cos(t) * 0.093 + 0.01) for t in np.linspace(0, math.tau, 13)], 0.016, 0.006, None, (0, 1, 0)), 0x4a3424, 'leather', f'thigh{d}') if s > 0 else None
    P.trousers(m, 0x2a2836, 1.0, (0.088, 0.08, 0.063, 0.056), fold=0.004)
    for s, d in ((-1, 'L'), (1, 'R')): m.put(lat([(0.08, 0.06), (0.16, 0.057), (0.29, 0.072), (0.36, 0.078), (0.365, 0.068)], (s * 0.13, 0, -0.002), 'y', 20), black, 'leather', f'shin{d}'); [m.put(L.ring('buckle', (s * 0.13, y, -0.001), (0.066 + (y - 0.15) * 0.05,) * 2, 0.02, 0.005, segments=18), violet, 'leather', f'shin{d}') for y in (0.17, 0.24, 0.31)]
    K.boots(m, black, height=0.14, length=0.3, width=0.052)
    for i in range(2): m.put(L.ring('belt', (0, 0.985 - 0.03 * i, 0), (0.152 + 0.01 * i, 0.12 + 0.01 * i), 0.034, 0.008, segments=30, rot=(0, 0, 0.13 * (-1) ** i)), 0x4a3424, 'leather', 'hips')
    m.put(bx((0.055, 0.05, 0.012), (0, 0.98, 0.133)), gold, 'metal', 'hips')
    # The face: serious. One eye on fire. The hair is doing its own thing.
    P.head(m, skin, eyes=False)
    for s in S2:
        m.put(ball((s * 0.038, 1.672, 0.093), (0.022, 0.024, 0.012), 14), 0xfffdf8, 'mask', 'head'); m.put(ball((s * 0.036, 1.67, 0.1025), (0.013, 0.019, 0.006), 12), 0xb06bff if s > 0 else 0x3a2a6a, 'glow' if s > 0 else 'mask', 'head')
        m.put(cable([(s * 0.013, 1.702, 0.112), (s * 0.04, 1.712, 0.108), (s * 0.068, 1.722, 0.086)], [0.0045, 0.0065, 0.002], 6, flat=0.6), 0x2a2236, 'fur', 'head')
    m.put(cable([(0.075, 1.72, 0.07), (0.072, 1.67, 0.088), (0.062, 1.61, 0.084)], [0.002, 0.004, 0.002], 5), 0xb05a4a, 'cloth', 'head')
    rng = np.random.default_rng(9); hair = lambda p: mix(0xece8f6, 0x9a86d8, np.clip(0.3 + noise(p, (46, 12, 46), 3) * 0.6 + 2.0 * (1.70 - p[:, 1]), 0, 1))
    m.put(ball((0, 1.725, -0.018), (0.115, 0.105, 0.12), 22), 0xb8a8e8, 'fur', 'head')
    for i in range(40):
        el, az = rng.uniform(-0.15, 1.45), rng.uniform(0, math.tau)
        d = np.array((math.sin(az) * math.cos(el), math.sin(el), math.cos(az) * math.cos(el)))
        if d[2] > 0.35 and el < 0.55: continue
        b0 = np.array((0, 1.715, -0.018)) + d * np.array((0.09, 0.082, 0.095)); n = rng.uniform(0.15, 0.25) * (0.75 + 0.45 * d[1]); tip = b0 + d * n + np.array((0.02, 0.05 * d[1], -0.07 if d[2] < 0.4 else 0.0))
        m.put(cable([tuple(b0), tuple(b0 + d * n * 0.5 + np.array((0, 0.018, 0))), tuple(tip)], [0.036, 0.029, 0.002], 6, 4, flat=0.6), hair, 'fur', 'head')
    for x0, x1, y1 in ((-0.055, -0.078, 1.655), (-0.02, -0.036, 1.67), (0.018, 0.004, 1.645), (0.055, 0.052, 1.685), (-0.085, -0.112, 1.60), (0.088, 0.112, 1.60)):
        m.put(cable([(x0, 1.785, 0.075), ((x0 + x1) / 2, 1.755, 0.132 - abs(x0) * 0.5), (x1, y1, 0.125 - abs(x1) * 0.55)], [0.03, 0.026, 0.002], 6, 4, flat=0.5), hair, 'fur', 'head')
    # The scarf.
    f = Field(); f.add(K.torus, (0, 1.485, 0.0), (0, 1, 0.12), 0.09, 0.036); f.push(cloth(0.007, 14, 12)); m.put(sculpt(f, (-0.16, 1.42, -0.16), (0.16, 1.56, 0.16), 0.0068, 1000), P.HOSTILE, 'cloth', 'chest')
    for k, (dx, dy, n) in enumerate(((0.12, 0.05, 1.0), (0.24, -0.10, 0.8))):
        pts = [np.array((0.06, 1.485, -0.10)) + np.array((dx * t + 0.03 * math.sin(t * 7 + k), dy * t + 0.055 * math.sin(t * 6 + k * 2) - 0.03 * t, -0.62 * n * t)) for t in np.linspace(0, 1, 9)]
        verts, faces = [], []
        for i, q in enumerate(pts):
            w = 0.05 + 0.035 * i / 8
            for e in (-1, 1):
                for z in (0.004, -0.004): verts.append(tuple(q + np.array((z, e * w * 0.95, e * 0.012 * math.sin(i)))))
        for i in range(8):
            a0 = 4 * i; faces += [[a0, a0 + 2, a0 + 6, a0 + 4], [a0 + 1, a0 + 5, a0 + 7, a0 + 3], [a0, a0 + 4, a0 + 5, a0 + 1], [a0 + 2, a0 + 3, a0 + 7, a0 + 6]]
        faces += [[0, 1, 3, 2], [32, 34, 35, 33]]
        m.put(K.refine(L.W.smooth(L.obj_from('tail', verts, faces), 60), 0.05), lambda p: mix(P.HOSTILE, 0x5a1018, K.smooth01(-0.5, -0.75, p[:, 2]) * 0.8), 'cloth', 'swayS')
    # The sword, trailing behind because it will not fit anywhere else.
    x = 0.26; grip = np.array((x, 0.755, 0.03)); a_ = 0.98      # its angle back from straight down
    sw = lambda o, c, f_='metal', **k: m.put(L.place(L.place(o, (0, 0, 0), (a_, 0, 0)), tuple(grip)), c, f_, 'foreR', **k)
    edge = [(-0.02, -0.15), (0.085, -0.15), (0.105, -0.30), (0.115, -1.08), (0.03, -1.32), (-0.055, -1.12), (-0.06, -0.3), (-0.045, -0.15)]
    sw(K.refine(pan(edge[::-1], 0.026, (0, 0, 0), plane='zy', bev=0.009), 0.09), lambda p: mix(0x8d95a4, 0x5a6070, np.clip(fbm(p, 7, 2, 3) + 0.3, 0, 1)), 'steel')
    for e in S2: sw(pan([(0.0, -0.22), (0.045, -0.22), (0.05, -1.0), (0.02, -1.08), (0.0, -1.0)][::-1], 0.003, (e * 0.0145, 0, 0), plane='zy', bev=0), 0xb06bff, 'glow')
    sw(hull([(e * 0.024, -0.125, z) for e in S2 for z in (-0.12, 0.17)] + [(e * 0.02, -0.17, z) for e in S2 for z in (-0.08, 0.12)] + [(0, -0.10, 0.21), (0, -0.09, -0.16)], 0.007), gold)
    sw(tub((0, -0.12, 0.01), (0, 0.24, 0.01), 0.0165, 12), 0x3a2a6a, 'leather'); [sw(L.ring('wrap', (0, -0.08 + 0.04 * i, 0.01), (0.017, 0.017), 0.016, 0.003, segments=12), white, 'cloth') for i in range(8)]; sw(ball((0, 0.265, 0.01), 0.03, 14), gold)
    sw(ball((0.025, -0.13, 0.02), 0.022, 14), 0xb06bff, 'glow'); sw(ball((-0.025, -0.13, 0.02), 0.022, 14), 0xb06bff, 'glow')
    K.gloves(m, lambda p: mix(black, skin, (p[:, 1] < 0.735) * 1.0), 'leather'); K.armband(m, 1.2, r=0.086)
    return m


# ------------------------------------------------------------------ B: the ronin

def b():
    m = Model('parry-b', L.humanoid_bones(1.05), sigma=0.024)
    lacq, deep, cord, gold, iron = 0x5a34a0, 0x241a3a, 0xd8b04a, 0xc99a34, 0x3a3c44
    X_ = 0.26 * 1.05
    def plates(o, bone, tone=lacq): m.put(o, lambda p: mix(tone, deep, np.clip(0.25 + fbm(p, 14, 2, 3), 0, 1) * 0.6), 'mask', bone)
    P.trunk(m, 0x2a2630, 1.05, (0.2, 0.18, 0.13), (0.165, 0.15, 0.12), seed=27); K.sleeves(m, 0x2a2630, (0.085, 0.08, 0.075, 0.05), seed=27, fold=0.008)
    # Cuirass of laced rows.
    for i in range(6):
        y = 1.37 - i * 0.064; w = (0.176, 0.192, 0.198, 0.192, 0.18, 0.172)[i]
        plates(L.ring('do', (0, y, 0), (w, w * 0.74), 0.062, 0.016, segments=44), 'chest' if i < 3 else 'torso')
        for k in range(26):
            t = math.tau * k / 26; m.put(bx((0.008, 0.05, 0.004), (math.sin(t) * (w + 0.0165), y - 0.026, math.cos(t) * (w * 0.74 + 0.0145)), rot=(0, math.atan2(math.sin(t) * 0.74, math.cos(t)), 0), bev=0), cord, 'cloth', 'chest' if i < 3 else 'torso')
    m.put(P.disc(0.062, 0.012, (0, 1.29, 0.163)), gold, 'metal', 'chest')
    for i in range(5): t = math.tau * i / 5; m.put(ball((math.sin(t) * 0.031, 1.29 + math.cos(t) * 0.031, 0.171), (0.017, 0.017, 0.006), 10), deep, 'mask', 'chest')
    m.put(L.ring('obi', (0, 0.975, 0), (0.172, 0.135), 0.075, 0.016, segments=36), P.HOSTILE, 'cloth', 'hips')
    m.put(cable([(-0.05, 0.97, 0.16), (0, 0.985, 0.18), (0.05, 0.97, 0.16)], 0.026, 8), P.HOSTILE, 'cloth', 'hips'); [m.put(cable([(s * 0.01, 0.97, 0.17), (s * 0.05, 0.86, 0.19), (s * 0.04, 0.74, 0.2)], [0.02, 0.026, 0.02], 8, flat=0.3), P.HOSTILE, 'cloth', 'hips') for s in S2]
    # Hip tassets, thigh guards, shin guards.
    for k in range(7):
        t = math.tau * (k + 0.5) / 7
        for j in range(4):
            y, r_ = 0.905 - j * 0.052, 0.182 + 0.016 * j
            o = L.curved_panel('kusa', 0.135 + 0.008 * j, 0.056, 0.012, 0.2, cols=6, rows=1, bevel=0.003); L.place(o, (0, 0, 0), (0.12, 0, 0)); L.place(o, (math.sin(t) * r_, y, math.cos(t) * r_ * 0.86), (0, t, 0))
            plates(o, 'thighL' if math.sin(t) < -0.35 and j > 1 else 'thighR' if math.sin(t) > 0.35 and j > 1 else 'hips')
            for q in (-0.04, 0.0, 0.04):
                o = bx((0.007, 0.044, 0.004), (q, 0, 0.012), bev=0); L.place(o, (0, 0, 0), (0.12, 0, 0)); L.place(o, (math.sin(t) * r_, y - 0.022, math.cos(t) * r_ * 0.86), (0, t, 0)); m.put(o, cord, 'cloth', 'thighL' if math.sin(t) < -0.35 and j > 1 else 'thighR' if math.sin(t) > 0.35 and j > 1 else 'hips')
    P.trousers(m, 0x33303c, 1.05, (0.115, 0.115, 0.10, 0.06), bottom=0.2, fold=0.011, seed=29)
    for s in S2:
        d, hx, x = side(s), s * 0.1365, s * X_
        for k in range(5): t = (k - 2) * 0.42; plates(L.place(bx((0.034, 0.26, 0.012), (0, 0, 0.075), bev=0.005), (hx, 0.255, -0.002), (0, t, 0)), f'shin{d}')
        for y in (0.17, 0.33): m.put(L.ring('tie', (hx, y, -0.002), (0.074, 0.076), 0.014, 0.012, segments=22), cord, 'cloth', f'shin{d}')
        f = Field(); f.add(E, (hx, 0.055, 0.05), (0.052, 0.045, 0.12)); f.add(R, (hx, 0.07, -0.02), (hx, 0.16, -0.015), 0.047, 0.05, blend=0.03); f.cut(B, (hx, -0.085, 0), (0.2, 0.1, 0.4)); m.put(sculpt(f, (hx - 0.08, 0.01, -0.1), (hx + 0.08, 0.2, 0.2), 0.0065, 700), 0xe4dfd2, 'cloth', f'foot{d}'); m.put(bx((0.115, 0.022, 0.29), (hx, 0.011, 0.05), bev=0.008), 0xb89a64, 'wood', f'foot{d}'); m.put(cable([(hx - 0.05, 0.03, 0.03), (hx, 0.098, 0.11), (hx + 0.05, 0.03, 0.03)], 0.009, 7), cord, 'cloth', f'foot{d}')
        # Shoulder boards as big as doors.
        for j in range(6):
            o = L.curved_panel('sode', 0.25, 0.062, 0.014, 0.32, cols=9, rows=1, bevel=0.004); L.place(o, (0, 0, 0), (0.1, s * math.pi / 2, 0)); q = (x + s * (0.085 + 0.012 * j), 1.42 - 0.056 * j, 0.0); L.place(o, q); plates(o, f'upper{d}')
            for z in (-0.09, -0.045, 0, 0.045, 0.09): m.put(bx((0.004, 0.05, 0.008), (q[0] + s * 0.012, q[1] - 0.024, z), bev=0), cord, 'cloth', f'upper{d}')
        m.put(tub((x + s * 0.075, 1.458, -0.13), (x + s * 0.075, 1.458, 0.13), 0.012, 10), gold, 'metal', f'upper{d}')
        for k in range(4): t = (k - 1.5) * 0.5; plates(L.place(bx((0.032, 0.18, 0.010), (0, 0, 0.062), bev=0.004), (x, 0.93, 0.005), (0, t + s * 0.9, 0)), f'fore{d}')
    # The mask: an iron demon with gold teeth and a moustache.
    P.head(m, 0x1c1a20, 'cloth', eyes=False, nose=False)
    f = Field(); f.add(E, (0, 1.615, 0.062), (0.092, 0.082, 0.072)); f.add(E, (0, 1.655, 0.128), (0.021, 0.036, 0.034), blend=0.02)
    for s in S2: f.add(E, (s * 0.055, 1.635, 0.105), (0.032, 0.02, 0.022), blend=0.02); f.cut(E, (s * 0.042, 1.688, 0.11), (0.036, 0.021, 0.05), blend=0.008); f.add(cable and E, (s * 0.04, 1.585, 0.112), (0.04, 0.009, 0.018), blend=0.014)
    f.cut(E, (0, 1.578, 0.135), (0.042, 0.018, 0.04), blend=0.008); f.cut(B, (0, 1.76, 0), (0.2, 0.06, 0.3), blend=0.01); f.cut(B, (0, 1.6, -0.12), (0.2, 0.2, 0.1))
    m.put(sculpt(f, (-0.12, 1.51, -0.04), (0.12, 1.73, 0.18), 0.0056, 2400), lambda p: mix(0x8a1a22, 0x3a0a10, np.clip(fbm(p, 18) + 0.3, 0, 1)), 'mask', 'head')
    for i in range(6): m.put(bx((0.0105, 0.017, 0.008), ((i - 2.5) * 0.0125, 1.587, 0.127 - 0.002 * abs(i - 2.5)), bev=0.002), gold, 'metal', 'head')
    for s in S2:
        m.put(spike((s * 0.034, 1.573, 0.128), (s * 0.036, 1.612, 0.142), 0.008, sides=6), 0xe8dfc6, 'bone', 'head'); m.put(ball((s * 0.042, 1.688, 0.094), (0.022, 0.0095, 0.012), 12), 0xb06bff, 'glow', 'head')
        m.put(cable([(s * 0.012, 1.622, 0.146), (s * 0.055, 1.612, 0.138), (s * 0.10, 1.575, 0.115), (s * 0.12, 1.53, 0.10)], [0.007, 0.01, 0.008, 0.002], 7), 0xd8d2c4, 'fur', 'head')
    # Helmet: ridged bowl, sweeping neck guard, a crescent of horns.
    o = lat([(0.0, 0.140), (0.05, 0.136), (0.095, 0.108), (0.125, 0.06), (0.135, 0.0)], (0, 1.725, -0.012), 'y', 48, scale=(1, 1.1)); q = L.game_coords(o); q[:, :3] += 0.0; t = np.arctan2(q[:, 0], q[:, 2] + 0.012); k = 1 + 0.035 * np.abs(np.sin(t * 12)); q[:, 0] *= k; q[:, 2] = -0.012 + (q[:, 2] + 0.012) * k; L.set_game_coords(o, q); m.put(o, iron, 'steel', 'head')
    m.put(lat([(0, 0.03), (0.012, 0.026), (0.022, 0.012), (0.022, 0)], (0, 1.855, -0.012), 'y', 16), gold, 'metal', 'head')
    for j in range(4):
        r_, y = 0.148 + 0.026 * j, 1.715 - 0.042 * j; verts, faces = [], []; n = 26
        for lay in (0, 1):
            for i in range(n + 1): t = 0.95 + (math.tau - 1.9) * i / n; verts += [(math.sin(t) * (r_ + 0.012 * lay), y + 0.022, -0.012 + math.cos(t) * (r_ + 0.012 * lay) * 1.05), (math.sin(t) * (r_ + 0.022 + 0.012 * lay), y - 0.026, -0.012 + math.cos(t) * (r_ + 0.022 + 0.012 * lay) * 1.05)]
        o_ = 2 * (n + 1)
        for i in range(n): faces += [[2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2], [o_ + 2 * i, o_ + 2 * i + 2, o_ + 2 * i + 3, o_ + 2 * i + 1], [2 * i + 1, o_ + 2 * i + 1, o_ + 2 * i + 3, 2 * i + 3], [2 * i, 2 * i + 2, o_ + 2 * i + 2, o_ + 2 * i]]
        plates(L.W.smooth(L.obj_from('shikoro', verts, faces), 50), 'head')
    m.put(L.curved_panel('peak', 0.24, 0.035, 0.012, 0.13, centre=(0, 1.742, 0.165), rot=(-0.9, 0, 0), bevel=0.004), lacq, 'mask', 'head')
    for s in S2: m.put(cable([(s * 0.03, 1.765, 0.150), (s * 0.13, 1.83, 0.165), (s * 0.22, 1.96, 0.15), (s * 0.21, 2.10, 0.12)], [0.028, 0.034, 0.024, 0.003], 10, 7, flat=0.35), gold, 'metal', 'head')
    m.put(P.disc(0.036, 0.014, (0, 1.79, 0.150), (-0.25, 0, 0)), gold, 'metal', 'head')
    # The scabbard and a second blade.
    for k, (y, n) in enumerate(((0.99, 0.62), (0.955, 0.42))): c_ = cable([(-0.19, y, 0.12), (-0.215, y - 0.02, -0.12), (-0.20, y - 0.10, -0.12 - n)], 0.017, 10, flat=0.7); m.put(c_, deep if k == 0 else 0x5a1018, 'mask', 'hips')
    m.put(tub((-0.187, 0.955, 0.12), (-0.165, 0.985, 0.30), 0.014, 10), cord, 'cloth', 'hips')
    K.gloves(m, 0x2a2630, 'leather'); K.armband(m, 1.13, r=0.095)
    return m


# ------------------------------------------------------------------ C: the mantis

def c():
    m = Model('parry-c', L.humanoid_bones(1.0) + [('swayW', 'chest', (0, 0.10, -0.12)), ('jaw', 'head', (0, 0.06, 0.06))], sigma=0.022)
    orchid, pale, deep, blade_ = 0xa86ad0, 0xf0dcf0, 0x3a1c5a, 0xe8ddf2
    chit = lambda p: mix(mix(orchid, pale, np.clip(0.35 + fbm(p, 5, 3, 3), 0, 1)), deep, np.clip(ridges(p, 9, 6) * 0.6, 0, 1))
    # A long thorax carried upright, a waist like a wrist.
    f = Field(); f.limb([(0, 0.90, -0.02), (0, 1.02, -0.01), (0, 1.20, 0.02), (0, 1.38, 0.0), (0, 1.52, 0.02)], [0.105, 0.062, 0.095, 0.105, 0.045], blend=0.04)
    for s in S2: f.limb([(s * 0.04, 1.38, 0.0), (s * 0.15, 1.40, 0), (s * 0.25, 1.36, 0)], [0.09, 0.075, 0.058], blend=0.04)
    f.push(lambda p: -0.007 * np.sin(p[..., 1] * 74) * (p[..., 1] < 1.3) - 0.003 * fbm(p, 14, 2, 4)); m.put(sculpt(f, (-0.33, 0.78, -0.16), (0.33, 1.6, 0.16), 0.0075, 4200), chit, 'wet', K.TRUNK)
    for i in range(3): m.put(L.curved_panel('plate', 0.15 - 0.012 * i, 0.066, 0.012, 0.1, centre=(0, 1.36 - 0.068 * i, 0.108 - 0.004 * i), rot=(-0.2, 0, 0), cols=8, rows=2, bevel=0.004), pale, 'wet', 'chest' if i < 3 else 'torso')
    m.put(ball((0, 1.27, 0.112), (0.022, 0.034, 0.014), 14), 0xd08bff, 'glow', 'chest')
    # Collar like a cobra's hood.
    f = Field(); f.add(E, (0, 1.42, -0.055), (0.20, 0.15, 0.028)); f.cut(E, (0, 1.60, -0.05), (0.075, 0.09, 0.1), blend=0.02); f.push(lambda p: -0.008 * np.sin(np.arctan2(p[..., 0], p[..., 1] - 1.25) * 22)); m.put(sculpt(f, (-0.24, 1.24, -0.11), (0.24, 1.60, 0.0), 0.0075, 1700), chit, 'wet', 'chest')
    # A wedge of a head, nearly all eye.
    f = Field(); f.add(E, (0, 1.665, 0.03), (0.075, 0.075, 0.07)); f.limb([(0, 1.65, 0.05), (0, 1.58, 0.095), (0, 1.535, 0.105)], [0.055, 0.032, 0.014], blend=0.03)
    for s in S2: f.limb([(s * 0.04, 1.69, 0.03), (s * 0.115, 1.755, 0.025)], [0.055, 0.05], blend=0.03)
    f.add(R, (0, 1.62, 0.01), (0, 1.5, 0.015), 0.035, 0.042, blend=0.03); f.push(lambda p: -0.003 * fbm(p, 20, 2, 9)); m.put(sculpt(f, (-0.2, 1.48, -0.08), (0.2, 1.84, 0.14), 0.0062, 2600), chit, 'wet', ['head', 'chest'])
    for s in S2:
        m.put(L.place(ball((0, 0, 0), (0.052, 0.078, 0.052), 24), (s * 0.128, 1.765, 0.045), (0.2, 0, -s * 0.62)), lambda p: mix(0xd08bff, 0x6a2ab8, np.clip(0.5 + noise(p, 70, 3) * 0.4 + 4 * (1.765 - p[:, 1]), 0, 1)), 'glow', 'head')
        m.put(ball((s * 0.132, 1.768, 0.096), (0.009, 0.014, 0.006), 8), 0x14081e, 'wet', 'head')
        m.put(cable([(s * 0.03, 1.74, 0.07), (s * 0.06, 1.90, 0.10), (s * 0.17, 2.02, 0.02), (s * 0.28, 2.0, -0.12)], [0.009, 0.007, 0.006, 0.002], 6), deep, 'wet', 'head')
        m.put(cable([(s * 0.022, 1.56, 0.10), (s * 0.042, 1.525, 0.125), (s * 0.008, 1.498, 0.13)], [0.013, 0.011, 0.003], 7), deep, 'wet', 'jaw')
        m.put(ball((s * 0.022, 1.735, 0.082), 0.0095, 8), 0xffd24a, 'glow', 'head')
    # The scythes. Forearm thick with spines, the blade folded up along it.
    for s, d in ((-1, 'L'), (1, 'R')):
        x = s * 0.26
        f = Field(); f.limb([(x - s * 0.04, 1.38, 0), (x, 1.35, 0), (x + s * 0.01, 1.2, 0.0), (x, 1.07, 0.0)], [0.06, 0.062, 0.044, 0.042], blend=0.02); m.put(sculpt(f, (x - 0.12, 1.0, -0.09), (x + 0.12, 1.45, 0.09), 0.007, 900), chit, 'wet', ['chest', f'upper{d}'])
        f = Field(); f.limb([(x, 1.07, 0.0), (x, 0.96, 0.022), (x, 0.80, 0.018), (x, 0.62, -0.012), (x, 0.55, -0.01)], [0.046, 0.062, 0.056, 0.036, 0.034], blend=0.02); f.push(lambda p: -0.003 * fbm(p, 16, 2, 4)); m.put(sculpt(f, (x - 0.1, 0.48, -0.1), (x + 0.1, 1.14, 0.12), 0.0068, 1500), chit, 'wet', f'fore{d}')
        for i in range(8):
            y = 1.00 - i * 0.052; n = 0.075 - 0.004 * i
            for e in S2: m.put(spike((x + e * 0.022, y, 0.06 - 0.004 * i), (x + e * 0.034, y + 0.022, 0.06 + n), 0.0105, sides=6), deep, 'bone', f'fore{d}')
        back = [(-0.022, 0.55), (0.03, 0.56), (0.11, 0.66), (0.165, 0.82), (0.17, 1.0), (0.135, 1.16), (0.07, 1.29), (0.105, 1.12), (0.115, 0.98), (0.10, 0.83), (0.06, 0.71), (-0.01, 0.62)]
        m.put(K.refine(pan([(u + 0.02, v) for u, v in back], 0.020, (x, 0, 0.0), plane='zy', bev=0.008), 0.06), lambda p: mix(blade_, orchid, np.clip(0.7 - (p[:, 2] - 0.05) * 7, 0, 1)), 'mask', f'fore{d}')
        for i in range(9):      # its cutting teeth
            u = K.catmull([(0, 0.62, 0.02), (0, 0.72, 0.082), (0, 0.84, 0.122), (0, 0.98, 0.136), (0, 1.12, 0.126), (0, 1.22, 0.105)], 6)[3 * i + 1]; m.put(spike((x, u[1], u[2]), (x, u[1] - 0.012, u[2] - 0.028), 0.008, sides=5), blade_, 'bone', f'fore{d}')
        m.put(ball((x, 0.555, 0.0), 0.04, 16), deep, 'wet', f'fore{d}')
        # Petals on the thighs.
        f = Field(); hx = s * 0.13; f.limb([(hx * 0.6, 0.90, 0), (hx * 1.35, 0.68, 0.05), (hx * 1.15, 0.45, 0.06), (hx, 0.24, -0.06), (hx, 0.06, 0.0)], [0.07, 0.058, 0.036, 0.034, 0.022], blend=0.02)
        for k in (-1, 0, 1): f.limb([(hx, 0.06, 0.0), (hx + k * 0.05, 0.035, 0.09), (hx + k * 0.065, 0.006, 0.15)], [0.024, 0.015, 0.004], blend=0.012)
        f.cut(B, (0, -0.1, 0), (1, 0.1, 1)); m.put(sculpt(f, (hx - 0.2, -0.01, -0.16), (hx + 0.2, 1.0, 0.2), 0.0075, 1700), chit, 'wet', ['hips', f'thigh{d}', f'shin{d}', f'foot{d}'])
        f = Field(); f.add(E, (hx * 1.75, 0.68, -0.005), (0.018, 0.17, 0.115)); f.push(lambda p: -0.006 * np.sin(p[..., 2] * 60 + p[..., 1] * 20)); m.put(sculpt(f, (min(hx * 1.75 - 0.05, hx * 1.75 + 0.05), 0.48, -0.15), (max(hx * 1.75 - 0.05, hx * 1.75 + 0.05), 0.88, 0.14), 0.007, 900), lambda p: mix(pale, orchid, K.smooth01(0.6, 0.86, p[:, 1])), 'wet', f'thigh{d}')
        for y, z in ((0.40, 0.045), (0.30, -0.02)): m.put(spike((hx, y, z), (hx, y + 0.03, z - 0.08), 0.011, sides=6), deep, 'bone', f'shin{d}')
        # Wings folded down the back, veined.
        out = [(0.0, 0.0), (0.05, 0.03), (0.13, -0.10), (0.17, -0.38), (0.13, -0.70), (0.05, -0.92), (0.0, -0.80)]; o = K.refine(pan([(s * u, v) for u, v in out][::-s], 0.007, (0, 0, 0), bev=0.002, bulge=lambda u, v: -0.9 * u * u), 0.04); L.place(o, (s * 0.02, 1.38, -0.12), (0.20, s * 0.32, s * 0.10)); m.put(o, lambda p: mix(mix(0xd8b4f0, 0x8a4ac0, np.clip((1.38 - p[:, 1]) / 0.9, 0, 1)), deep, np.clip(ridges(p, (26, 9, 20), 3) * 1.2, 0, 1)), 'mask', 'swayW')
    f = Field(); f.limb([(0, 0.92, -0.06), (0, 0.86, -0.20), (0, 0.72, -0.32), (0, 0.52, -0.38)], [0.075, 0.105, 0.10, 0.02], blend=0.04); f.push(lambda p: -0.009 * np.sin((p[..., 1] * 0.7 - p[..., 2] * 0.7) * 70)); m.put(sculpt(f, (-0.16, 0.45, -0.48), (0.16, 1.05, 0.02), 0.0082, 2200), chit, 'wet', 'hips')
    K.armband(m, 1.23, r=0.057)
    return m
