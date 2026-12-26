"""ATTACK DRONE: circles overhead, then comes straight down at you. Drawn half as big again."""

import math

import numpy as np

import kit as K
import parts as P
from kit import B, E, R, Field, L, Model, ball, block, cable, cloth, fbm, hull, mix, noise, ridges, sculpt
from parts import S2, bx, lat, pan, side, spike, tub

GIRTH = {'*': 0.05, 'torso': 0.14}
Y = 0.6


def blades(m, c, r, bone, n=3, colour=0x1b1c20, axis='y', w=0.035, hub=0.022):
    for k in range(n):
        t = math.tau * k / n
        o = bx((r * 0.94, 0.007, w), (r * 0.49, 0, 0), rot=(0.28, 0, 0), bev=0.002)
        L.place(o, (0, 0, 0), (0, t, 0))
        if axis == 'z': L.place(o, (0, 0, 0), (math.pi / 2, 0, 0))
        m.put(L.place(o, c), colour, 'polymer', bone)
    m.put(ball(c, hub, 12), 0x8a9198, 'metal', bone)


# ------------------------------------------------------------------ A: birds aren't real

def a():
    rig = [('torso', None, (0, Y, 0)), ('swayN', 'torso', (0, 0.11, 0.20)), ('wingL', 'torso', (-0.15, 0.05, 0)), ('wingR', 'torso', (0.15, 0.05, 0)), ('wingL-rotorF', 'wingL', (-0.22, 0.03, 0.01)), ('wingR-rotorF', 'wingR', (0.22, 0.03, 0.01)), ('tail', 'torso', (0, 0.0, -0.22))]
    m = Model('flyer-a', rig, girth=GIRTH, sigma=0.03)
    grey, dark, pale, green, plum = 0x8d97a3, 0x4a525c, 0xc8cdd2, 0x2f8a6a, 0x6a4a8a
    def plume(p):
        k = np.sin(p[:, 2] * 90 + np.sin(p[:, 0] * 70) * 1.2); c_ = mix(grey, dark, np.clip(k - 0.4, 0, 1) * 0.6); return mix(c_, pale, K.smooth01(Y - 0.02, Y - 0.10, p[:, 1]))
    f = Field(); f.add(E, (0, Y, 0.0), (0.15, 0.135, 0.24)); f.add(E, (0, Y + 0.02, 0.12), (0.125, 0.125, 0.13), blend=0.06); f.limb([(0, Y + 0.03, -0.16), (0, Y + 0.035, -0.30)], [0.09, 0.05], blend=0.04); f.push(lambda p: -0.004 * np.abs(noise(p, (30, 30, 14), 3)))
    f.cut(B, (0.12, Y + 0.02, -0.03), (0.06, 0.055, 0.075), blend=0.004); m.put(sculpt(f, (-0.2, Y - 0.18, -0.38), (0.2, Y + 0.18, 0.28), 0.0068, 5000), plume, 'fur', 'torso')
    # The panel that fell off.
    m.put(bx((0.02, 0.10, 0.14), (0.085, Y + 0.02, -0.03)), 0x17191c, 'polymer', 'torso'); [m.put(bx((0.012, 0.018, 0.028), (0.098, Y + 0.045 - 0.025 * (i // 3), -0.07 + 0.04 * (i % 3)), bev=0.002), (0x2f7f4a, 0xc99a34, 0x3a3f44)[i % 3], 'polymer', 'torso') for i in range(6)]; m.put(ball((0.104, Y + 0.0, 0.02), 0.008, 8), 0xff2a1c, 'glow', 'torso'); [m.put(cable([(0.10, Y + 0.04 - 0.02 * i, -0.06), (0.15, Y + 0.02, -0.03 + 0.02 * i), (0.10, Y - 0.01, 0.02)], 0.004, 5), (0xc4202c, 0x2f7fd8, 0xe8c04a)[i], 'rubber', 'torso') for i in range(3)]
    f = Field(); f.limb([(0, Y + 0.06, 0.17), (0, Y + 0.17, 0.22), (0, Y + 0.235, 0.255)], [0.09, 0.062, 0.066], blend=0.04); f.add(E, (0, Y + 0.24, 0.27), (0.066, 0.064, 0.078), blend=0.02); f.push(lambda p: -0.003 * np.abs(noise(p, 40, 3))); m.put(sculpt(f, (-0.12, Y - 0.03, 0.06), (0.12, Y + 0.33, 0.37), 0.0058, 2600), lambda p: mix(mix(green, plum, np.clip(0.5 + np.sin(p[:, 1] * 60) * 0.5, 0, 1)), dark, K.smooth01(Y + 0.19, Y + 0.24, p[:, 1])), 'mask', ['torso', 'swayN'])
    h = lambda o, c, f_='polymer': m.put(o, c, f_, 'swayN')
    h(hull([(-0.022, Y + 0.25, 0.33), (0.022, Y + 0.25, 0.33), (-0.02, Y + 0.215, 0.33), (0.02, Y + 0.215, 0.33), (0, Y + 0.222, 0.415), (0, Y + 0.205, 0.40)], 0.005), 0x3a3230, 'bone'); h(ball((0, Y + 0.258, 0.342), (0.02, 0.012, 0.016), 10), 0xe4dfd6, 'skin')
    h(ball((-0.06, Y + 0.262, 0.29), 0.021, 14), 0xff8a2a, 'glow'); h(ball((-0.078, Y + 0.263, 0.294), 0.009, 10), 0x0d0e10, 'mask')        # a real-looking eye on one side, the camera on the other
    h(lat([(-0.01, 0.034), (0.03, 0.034), (0.045, 0.03), (0.045, 0.022)], (0.052, Y + 0.262, 0.288), 'x', 22, rot=(0, -0.35, 0)), 0x2a2c31, 'metal'); h(lat([(0.03, 0.023), (0.042, 0.0)], (0.052, Y + 0.262, 0.288), 'x', 20, rot=(0, -0.35, 0)), 0xff2a1c, 'glow'); h(cable([(0.0, Y + 0.30, 0.25), (0.0, Y + 0.38, 0.22), (0.02, Y + 0.44, 0.19)], [0.005, 0.004, 0.003], 6), 0x2a2c31, 'metal'); h(ball((0.02, Y + 0.44, 0.19), 0.011, 8), 0xff2a1c, 'glow')
    # Wings: plywood and feathers, a ducted fan in each.
    for s, d in ((-1, 'L'), (1, 'R')):
        out = [(0.0, -0.13), (0.0, 0.13), (0.20, 0.175), (0.36, 0.15), (0.50, 0.04), (0.53, -0.07), (0.44, -0.10), (0.40, -0.16), (0.30, -0.155), (0.26, -0.21), (0.15, -0.18), (0.11, -0.22)]
        pts = [(s * (0.12 + u), v) for u, v in out]; o = pan([(u, -v) for u, v in pts][::s], 0.03, (0, 0, 0), (-math.pi / 2, 0, 0), bev=0.008); L.place(o, (0, Y + 0.05, 0.0)); L.W.cut(o, L.lathe('hole', [(-0.1, 0.118), (0.1, 0.118)], (s * 0.37, Y + 0.05, 0.01), 'y', 32)) ; m.put(K.refine(o, 0.04), lambda p: mix(plume(p), 0xf0f2f4, (np.abs(np.abs(p[:, 0]) - 0.21) < 0.016) * 0.9), 'cloth', f'wing{d}')
        m.put(lat([(-0.035, 0.112), (0.03, 0.112), (0.036, 0.122), (0.03, 0.13), (-0.035, 0.124)], (s * 0.37, Y + 0.05, 0.01), 'y', 36, closed=True), 0x2a2c31, 'polymer', f'wing{d}')
        for k in range(2): m.put(L.place(bx((0.23, 0.008, 0.012), (0, 0, 0), bev=0.002), (s * 0.37, Y + 0.022, 0.01), (0, math.pi / 2 * k + 0.5, 0)), 0x3a3f44, 'metal', f'wing{d}')
        blades(m, (s * 0.37, Y + 0.08 - 0.02, 0.01), 0.106, f'wing{d}-rotorF', 4)
        m.put(ball((s * 0.655, Y + 0.05, -0.04), 0.014, 10), 0xff2a1c if s < 0 else 0x3aff6a, 'glow', f'wing{d}')
        # Pink feet, tucked round the bomb.
        m.put(cable([(s * 0.05, Y - 0.11, -0.02), (s * 0.07, Y - 0.20, -0.03), (s * 0.055, Y - 0.24, 0.02)], [0.018, 0.012, 0.012], 8), 0xe07a7a, 'skin', 'torso'); [m.put(spike((s * 0.055, Y - 0.24, 0.02), (s * (0.055 + 0.02 * k), Y - 0.275, 0.075 - 0.012 * abs(k)), 0.0105), 0xe07a7a, 'skin', 'torso') for k in (-1, 0, 1)]
    for i in range(7): t = (i - 3) * 0.16; o = pan([(-0.022, 0), (0.022, 0), (0.03, 0.17), (0, 0.20), (-0.03, 0.17)], 0.008, (0, 0, 0), (-math.pi / 2, 0, 0), bev=0.002); L.place(o, (0, 0, 0), (0, -t, 0)); L.place(o, (0, Y + 0.035 + 0.003 * i, -0.24)); m.put(K.refine(o, 0.03), lambda p: mix(grey, 0x2a2f36, K.smooth01(-0.36, -0.41, p[:, 2])), 'cloth', 'tail')
    f_ = lambda o, c, fin='paint': m.put(o, c, fin, 'torso')
    f_(lat([(0.15, 0.0), (0.13, 0.035), (0.08, 0.06), (0.0, 0.066), (-0.08, 0.055), (-0.14, 0.026), (-0.15, 0.0)], (0, Y - 0.235, 0.02), 'z', 26), P.worn(0x33363c, 0x6a5a48, 0.4, 20)); f_(lat([(0.055, 0.0645), (0.085, 0.0585)], (0, Y - 0.235, 0.02), 'z', 26), P.HOSTILE); [f_(L.place(bx((0.005, 0.07, 0.07), (0, 0.055, -0.13), bev=0.002), (0, Y - 0.235, 0.02), (0, 0, math.pi / 2 * k + math.pi / 4)), 0x33363c, 'steel') for k in range(4)]; f_(K.text('BREAD', 0.036, 0.004, (0.067, Y - 0.235, 0.0), (0, math.pi / 2, 0)), 0xf0eee6)
    return m


# ------------------------------------------------------------------ B: the shark

def b():
    rig = [('torso', None, (0, Y, 0)), ('wingL', 'torso', (-0.12, -0.02, 0)), ('wingR', 'torso', (0.12, -0.02, 0)), ('spinZ', 'torso', (0, 0.0, 0.50)), ('spinZL', 'wingL', (-0.10, -0.17, 0.165)), ('spinZR', 'wingR', (0.10, -0.17, 0.165)), ('tail', 'torso', (0, 0.05, -0.45))]
    m = Model('flyer-b', rig, girth=GIRTH)
    top, belly, black, red, steel = 0x4f5a52, 0x9aa8b0, 0x17181b, 0xb3202a, 0x8a9198
    camo = lambda p: mix(top, 0x39423a, (fbm(p, 7, 2, 4) > 0.05) * 1.0)
    # Fuselage with the mouth painted on, sliced so the paint is sharp.
    prof = [(0.49, 0.045), (0.47, 0.085), (0.40, 0.115), (0.28, 0.128), (0.10, 0.125), (-0.10, 0.105), (-0.32, 0.066), (-0.52, 0.03), (-0.56, 0.0)]
    o = K.refine(lat(prof, (0, Y, 0), 'z', 40, scale=(0.92, 1.08)), 0.0135)
    def skin(p):
        y, z = p[:, 1] - Y, p[:, 2]; r_ = np.hypot(p[:, 0], y); a_ = np.arctan2(y, np.abs(p[:, 0]))
        c_ = np.where((y < -0.015)[:, None], K.rgb(belly)[None], camo(p))
        lip = -0.30 + (0.46 - z) * 2.2; open_ = 0.62 * np.clip((z - 0.20) / 0.2, 0, 1); up, lo = lip + open_ * 0.45, lip - open_ * 0.75; mouth = (z > 0.20) & (z < 0.475) & (a_ < up) & (a_ > lo)
        c_ = np.where(((z > 0.19) & (z < 0.48) & (a_ < up + 0.06) & (a_ > lo - 0.06))[:, None], K.rgb(black)[None], c_); c_ = np.where(mouth[:, None], K.rgb(red)[None], c_); return c_
    m.put(o, skin, 'paint', 'torso', wear=0, crisp=True)
    # Teeth and eyes stand on the paint.
    def on(z, a_, s, out=0.0): r_ = np.interp(z, [0.28, 0.40, 0.47, 0.49], [0.128, 0.115, 0.085, 0.045]) + out; return np.array((s * math.cos(a_) * r_ * 0.92, Y + math.sin(a_) * r_ * 1.08, z))
    for s in S2:
        for i in range(9):
            z = 0.225 + 0.0275 * i; lip = -0.30 + (0.46 - z) * 2.2; open_ = 0.62 * min(1, (z - 0.20) / 0.2)
            for a0, d in ((lip + open_ * 0.45, -1), (lip - open_ * 0.75, 1)):
                tip = a0 + d * min(0.42, open_ * 0.6 + 0.06); p0, p1, p2 = on(z - 0.0135, a0, s, 0.002), on(z + 0.0135, a0, s, 0.002), on(z, tip, s, 0.003); n = np.array((s * math.cos(a0), math.sin(a0), 0)) * 0.005
                m.put(hull([tuple(q + n * e) for q in (p0, p1, p2) for e in (-0.6, 0.6)], 0.0006, 1), 0xf4f1e6, 'paint', 'torso', wear=0)
        q = on(0.335, 0.62, s); m.put(L.place(ball((0, 0, 0), (0.010, 0.026, 0.030), 18), tuple(q), (0, 0, s * 0.62)), 0xf4f1e6, 'paint', 'torso'); q = on(0.344, 0.58, s, 0.007); m.put(L.place(ball((0, 0, 0), (0.006, 0.013, 0.014), 12), tuple(q), (0, 0, s * 0.6)), black, 'paint', 'torso'); m.put(cable([tuple(on(0.30, 0.92, s, 0.004)), tuple(on(0.335, 0.86, s, 0.010)), tuple(on(0.37, 0.70, s, 0.010))], 0.007, 6), black, 'paint', 'torso')
    m.put(lat([(0.485, 0.05), (0.50, 0.048), (0.54, 0.034), (0.575, 0.0)], (0, Y, 0), 'z', 22), red, 'paint', 'spinZ'); blades(m, (0, Y, 0.515), 0.20, 'spinZ', 3, black, 'z', 0.04, 0.02)
    [m.put(cable([(s * 0.105, Y + 0.045 - 0.022 * i, 0.38 - 0.02 * i), (s * 0.132, Y + 0.04 - 0.022 * i, 0.36 - 0.02 * i), (s * 0.14, Y + 0.03 - 0.022 * i, 0.32 - 0.02 * i)], 0.0095, 7), 0x5a3a28, 'steel', 'torso') for s in S2 for i in range(3)]
    # Cockpit: a skull at the stick, a gunner's pea-shooter behind.
    f = Field(); f.add(E, (0, Y + 0.115, 0.04), (0.062, 0.068, 0.17)); m.put(sculpt(f, (-0.09, Y + 0.05, -0.16), (0.09, Y + 0.2, 0.24), 0.0068, 700), 0xcfe8f0, 'glass', 'torso'); [m.put(cable([(math.sin(t) * 0.066, Y + 0.115 + math.cos(t) * 0.070 * k, z) for t in np.linspace(-1.5, 1.5, 9)], 0.0045, 5, 2), 0x39423a, 'steel', 'torso') for z, k in ((0.13, 0.86), (0.04, 1.02), (-0.05, 0.86))]
    m.put(ball((0, Y + 0.135, 0.07), (0.026, 0.03, 0.028), 14), 0xe6dfca, 'bone', 'torso'); [m.put(ball((s * 0.0105, Y + 0.138, 0.093), 0.0075, 8), 0xff3a14, 'glow', 'torso') for s in S2]; m.put(bx((0.05, 0.045, 0.06), (0, Y + 0.10, 0.06)), 0x4a3424, 'leather', 'torso'); m.put(P.dome((0, Y + 0.14, 0.066), 0.031, 0.028, 14), 0x4a3424, 'leather', 'torso'); m.put(tub((0, Y + 0.14, -0.10), (0, Y + 0.20, -0.27), 0.0085, 8), black, 'steel', 'torso')
    # Gull wings: down to the knee, then up. Legs in spats, a siren on each.
    for s, d in ((-1, 'L'), (1, 'R')):
        st = [(0.09, -0.02, 0.17, -0.11, 0.030), (0.22, -0.115, 0.165, -0.11, 0.028), (0.66, 0.045, 0.075, -0.075, 0.012)]
        for (x0, y0, f0, b0, t0), (x1, y1, f1, b1, t1) in zip(st, st[1:]):
            pts = [(s * x, Y + y + e * t * (1 if z not in (f_, b_) else 0.15), z) for x, y, f_, b_, t in ((x0, y0, f0, b0, t0), (x1, y1, f1, b1, t1)) for e in S2 for z in (f_, f_ * 0.55, b_)]
            m.put(K.refine(hull(pts, 0.004, 1), 0.035), lambda p: np.where((p[:, 1] < Y + (np.abs(p[:, 0]) - 0.22) * 0.36 - 0.118)[:, None], K.rgb(belly)[None], camo(p)) if False else camo(p), 'paint', f'wing{d}', wear=0.3)
        yy = lambda x: Y - 0.115 + (x - 0.22) * 0.364
        for r_, col, k in ((0.062, 0xe4dfd2, 0), (0.046, red, 1), (0.022, 0xe4dfd2, 2)): m.put(L.place(L.place(P.disc(r_, 0.004, (0, 0, 0), (-math.pi / 2, 0, 0), 28, 0), (0, 0, 0), (0, 0, s * 0.35)), (s * 0.45, yy(0.45) + 0.026 + 0.003 * k, 0.0)), col, 'paint', f'wing{d}')
        m.put(hull([(s * 0.22 + e * 0.022, Y - 0.12, z) for e in S2 for z in (0.10, -0.06)] + [(s * 0.22 + e * 0.034, Y - 0.235, z) for e in S2 for z in (0.125, -0.10)] + [(s * 0.22 + e * 0.02, Y - 0.27, z) for e in S2 for z in (0.09, -0.06)], 0.014, 3), camo, 'paint', f'wing{d}'); m.put(lat([(-0.018, 0), (-0.018, 0.045), (0.018, 0.045), (0.018, 0)], (s * 0.22, Y - 0.265, 0.03), 'x', 20), black, 'rubber', f'wing{d}')
        m.put(lat([(0.08, 0.026), (0.14, 0.026), (0.155, 0.02), (0.158, 0.0)], (s * 0.22, Y - 0.19, 0), 'z', 18), steel, 'metal', f'wing{d}'); blades(m, (s * 0.22, Y - 0.19, 0.165), 0.055, f'spinZ{d}', 2, 0xb0702a, 'z', 0.018, 0.012)
        m.put(lat([(0.10, 0.0), (0.085, 0.018), (0.02, 0.026), (-0.05, 0.02), (-0.09, 0.0)], (s * 0.40, yy(0.40) - 0.045, 0.02), 'z', 18), black, 'steel', f'wing{d}'); m.put(tub((s * 0.55, yy(0.55), 0.05), (s * 0.55, yy(0.55), 0.17), 0.0085, 8), black, 'steel', f'wing{d}'); m.put(ball((s * 0.655, Y + 0.043, 0.0), 0.011, 8), 0xff2a1c if s < 0 else 0x3aff6a, 'glow', f'wing{d}')
        m.put(hull([(s * 0.02, Y + 0.05, -0.40), (s * 0.02, Y + 0.05, -0.54), (s * 0.22, Y + 0.05, -0.45), (s * 0.22, Y + 0.05, -0.53), (s * 0.02, Y + 0.068, -0.45), (s * 0.2, Y + 0.058, -0.49)], 0.003, 1), camo, 'paint', 'tail')
    m.put(K.refine(pan([(-0.55, 0.0), (-0.38, 0.02), (-0.47, 0.18), (-0.52, 0.20), (-0.56, 0.17)], 0.014, (0, Y + 0.03, 0), plane='zy', bev=0.003), 0.03), lambda p: mix(camo(p), red, (p[:, 1] > Y + 0.15) * 1.0), 'paint', 'tail', crisp=True)
    m.put(lat([(0.14, 0.0), (0.12, 0.034), (0.05, 0.052), (-0.06, 0.05), (-0.13, 0.02), (-0.135, 0)], (0, Y - 0.185, 0.03), 'z', 22), 0x33363c, 'paint', 'torso'); m.put(lat([(0.06, 0.052), (0.08, 0.047)], (0, Y - 0.185, 0.03), 'z', 22), 0xe8b52a, 'paint', 'torso'); [m.put(L.place(bx((0.004, 0.05, 0.06), (0, 0.04, -0.115), bev=0.001), (0, Y - 0.185, 0.03), (0, 0, math.pi / 2 * k + math.pi / 4)), 0x33363c, 'steel', 'torso') for k in range(4)]; m.put(bx((0.02, 0.05, 0.10), (0, Y - 0.13, 0.03)), black, 'steel', 'torso')
    return m


# ------------------------------------------------------------------ C: the hornet

def c():
    rig = [('torso', None, (0, Y, 0)), ('head', 'torso', (0, 0.02, 0.19)), ('jaw', 'head', (0, -0.05, 0.09)), ('tail', 'torso', (0, -0.02, -0.14))] + [(f'flap{d}{i}', 'torso', (s * 0.07, 0.10, 0.06 - 0.09 * i)) for d, s in (('L', -1), ('R', 1)) for i in (1, 2)] + [(f'sway{i}', 'torso', ((-1 if i % 2 else 1) * 0.06, -0.09, 0.07 - 0.07 * (i // 2))) for i in range(6)]
    m = Model('flyer-c', rig, girth=GIRTH)
    amber, black, hot, red = 0xd87a1a, 0x1c1210, 0xff5a1a, 0x8a1a14
    def shell(p): return mix(mix(black, 0x4a1a10, np.clip(0.3 + fbm(p, 9, 3, 3), 0, 1)), amber, np.clip(ridges(p, 9, 6) - 0.4, 0, 1))
    f = Field(); f.add(E, (0, Y + 0.02, 0.05), (0.125, 0.125, 0.155)); f.add(E, (0, Y + 0.07, -0.02), (0.095, 0.075, 0.11), blend=0.04); f.limb([(0, Y, -0.07), (0, Y - 0.015, -0.17)], [0.06, 0.028], blend=0.03); f.push(lambda p: -0.004 * fbm(p, 18, 2, 3)); m.put(sculpt(f, (-0.17, Y - 0.15, -0.22), (0.17, Y + 0.19, 0.24), 0.0068, 2800), shell, 'wet', 'torso')
    for i in range(46): r_ = np.random.default_rng(i); t, e = r_.uniform(0, math.tau), r_.uniform(-0.2, 1.4); d = np.array((math.sin(t) * math.cos(e), math.sin(e), math.cos(t) * math.cos(e))); q = np.array((0, Y + 0.02, 0.05)) + d * np.array((0.12, 0.122, 0.15)); m.put(spike(tuple(q), tuple(q + d * r_.uniform(0.03, 0.055)), 0.004, sides=4, steps=1), amber, 'fur', 'torso')
    # The abdomen: striped, pulsing, ending in more sting than anything needs.
    f = Field(); f.limb([(0, Y - 0.02, -0.16), (0, Y - 0.005, -0.27), (0, Y - 0.035, -0.42), (0, Y - 0.115, -0.55), (0, Y - 0.19, -0.62)], [0.035, 0.122, 0.132, 0.085, 0.03], blend=0.04); axis_ = lambda p: (-p[..., 2] - 0.16) + 0.35 * (Y - p[..., 1]); f.push(lambda p: -0.009 * np.sin(axis_(p) * 72) ); 
    def bands(p): k = np.sin(axis_(p) * 72); return mix(mix(black, 0x4a1a10, np.clip(fbm(p, 12) + 0.3, 0, 1)), mix(amber, 0xffb02a, np.clip(fbm(p, 10) + 0.4, 0, 1)), K.smooth01(-0.1, 0.25, k))
    m.put(sculpt(f, (-0.18, Y - 0.27, -0.70), (0.18, Y + 0.16, -0.10), 0.0076, 4600), bands, 'wet', 'tail'); 
    for s in S2: [m.put(ball((s * 0.122 * (1 - 0.12 * i), Y - 0.03 - 0.018 * i, -0.28 - 0.075 * i), (0.014, 0.02, 0.026), 10), hot, 'glow', 'tail') for i in range(4)]
    m.put(cable([(0, Y - 0.175, -0.60), (0, Y - 0.25, -0.62), (0, Y - 0.33, -0.54), (0, Y - 0.375, -0.41)], [0.034, 0.026, 0.016, 0.001], 12, 7), lambda p: mix(black, hot, K.smooth01(-0.58, -0.45, p[:, 2])), 'glow', 'tail'); m.put(ball((0, Y - 0.185, -0.605), (0.045, 0.045, 0.04), 16), red, 'wet', 'tail')
    # Head: compound eyes wrapped round it, a mouth on hinges.
    f = Field(); f.add(E, (0, Y + 0.02, 0.27), (0.105, 0.105, 0.075)); f.add(E, (0, Y - 0.055, 0.29), (0.06, 0.05, 0.05), blend=0.03); f.add(R, (0, Y + 0.02, 0.2), (0, Y + 0.02, 0.15), 0.05, 0.05, blend=0.02); f.push(lambda p: -0.003 * fbm(p, 20, 2, 5)); m.put(sculpt(f, (-0.14, Y - 0.13, 0.12), (0.14, Y + 0.15, 0.38), 0.0062, 1700), lambda p: mix(shell(p), amber, (np.hypot(p[:, 0], p[:, 1] - Y - 0.03) < 0.035) * (p[:, 2] > 0.3) * 0.9), 'wet', 'head')
    for s in S2:
        m.put(L.place(ball((0, 0, 0), (0.044, 0.084, 0.052), 22), (s * 0.082, Y + 0.04, 0.29), (0, s * 0.4, -s * 0.2)), lambda p: mix(hot, 0x7a1408, np.clip(0.4 + 0.6 * np.sin(p[:, 1] * 240) * np.sin(p[:, 2] * 240) + 2.5 * (Y + 0.02 - p[:, 1]), 0, 1)), 'glow', 'head')
        m.put(cable([(s * 0.025, Y + 0.075, 0.325), (s * 0.06, Y + 0.18, 0.38), (s * 0.12, Y + 0.20, 0.46), (s * 0.15, Y + 0.13, 0.53)], [0.010, 0.009, 0.008, 0.003], 7), black, 'wet', 'head'); m.put(cable([(s * 0.035, Y - 0.07, 0.32), (s * 0.075, Y - 0.10, 0.37), (s * 0.055, Y - 0.125, 0.425), (s * 0.006, Y - 0.12, 0.43)], [0.024, 0.024, 0.016, 0.002], 9), lambda p: mix(amber, black, K.smooth01(0.34, 0.41, p[:, 2])), 'wet', 'jaw')
        # Wings of stained glass, tattered.
        d = side(s)
        for i, (n, w, sweep) in enumerate(((0.60, 0.115, -0.16), (0.42, 0.095, -0.38)), 1):
            out = [(0.0, 0.01), (0.25, 0.03), (0.7, 0.035), (0.95, 0.0), (1.0, -0.035), (0.93, -0.085), (0.82, -0.07), (0.72, -0.12), (0.55, -0.11), (0.35, -0.10), (0.12, -0.05), (0.0, -0.015)]; o = pan([(s * u * n, -v * w / 0.11) for u, v in out][::s], 0.004, (0, 0, 0), (-math.pi / 2, 0, 0), bev=0); o = K.refine(o, 0.025); L.place(o, (0, 0, 0), (0, -s * sweep * -1.0, s * 0.18)); L.place(o, (s * 0.07, Y + 0.10, 0.06 - 0.09 * i)); m.put(o, lambda p: mix(0xffc27a, 0x5a1a0c, np.clip(ridges(p, (17, 5, 26), 3 + i) * 1.6, 0, 1)), 'mask', f'flap{d}{i}')
    for i in range(6):      # legs trailing
        s, k = (-1 if i % 2 else 1), i // 2; a_ = np.array((s * 0.06, Y - 0.08, 0.10 - 0.07 * k)); b_ = a_ + (s * 0.11, 0.02 - 0.02 * k, 0.05 - 0.05 * k); c_ = b_ + (s * 0.03, -0.15 - 0.02 * k, -0.02 - 0.05 * k); e_ = c_ + (-s * 0.01, -0.06, -0.06); m.put(cable([tuple(a_), tuple((a_ + b_) / 2 + (0, 0.01, 0)), tuple(b_)], [0.022, 0.02, 0.016], 8, 3), shell, 'wet', f'sway{i}'); m.put(cable([tuple(b_), tuple((b_ + c_) / 2), tuple(c_), tuple(e_)], [0.016, 0.013, 0.01, 0.002], 7, 3), lambda p: mix(black, amber, (np.sin(p[:, 1] * 80) > 0.2) * 0.8), 'wet', f'sway{i}')
    return m
