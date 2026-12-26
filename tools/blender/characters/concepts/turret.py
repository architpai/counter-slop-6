"""SENTRY: dropped on a perch, watches one long lane, fires a heavy shot every few seconds. Never walks."""

import math

import numpy as np

import kit as K
import parts as P
from kit import B, E, R, Field, L, Model, ball, block, cable, cloth, fbm, hull, mix, noise, ridges, sculpt
from parts import S2, bx, lat, pan, side, spike, tub

RIG = [('hips', None, (0, 0.0, 0)), ('torso', 'hips', (0, 0.86, 0)), ('head', 'torso', (0, 0.30, 0))]
# The picked one stands on the game's own pivots; its gun turns where it is mounted (render/figure.ts `RIGS`).
PLAYED = [('hips', None, (0, 0.86, 0)), ('torso', 'hips', (0, 0.04, 0)), ('head', 'torso', (0, 0.26, 0))]
GIRTH = {'*': 0.1}


def _tripod(m, top, spread, colour, foot, r=0.022, turn=0.0, finish='steel', knee=None):
    for i in range(3):
        t = math.tau * i / 3 + turn; d = np.array((math.sin(t), 0, math.cos(t)))
        a = np.array((0, top, 0)) + d * 0.07; b = d * spread + np.array((0, 0.02, 0))
        if knee is None:
            mid = (a + b) / 2
            m.put(tub(tuple(a), tuple(mid), r * 1.25, 14), colour, finish, 'hips'); m.put(tub(tuple(mid + (a - b) * 0.04), tuple(b), r * 0.85, 12), 0xb8bdc2, 'metal', 'hips'); m.put(lat([(-0.03, r * 1.55), (0.03, r * 1.55)], tuple(mid), 'y', 14, rot=(math.atan2(-(b - a)[2], a[1] - b[1]) * 1.0, 0, math.atan2((b - a)[0], a[1] - b[1]) * 1.0)), foot, 'polymer', 'hips')
        yield i, a, b, d


# ------------------------------------------------------------------ A: going live

def a():
    m = Model('turret-a', PLAYED, girth=GIRTH)
    black, grey, white, red, pink, cyan = 0x30343c, 0x5c636c, 0xf0f2f4, 0xff2a30, 0xff4fa8, 0x43d8ff
    for i, a_, b_, d in _tripod(m, 0.84, 0.52, black, red, 0.022): m.put(lat([(-0.02, 0.04), (0.01, 0.036), (0.02, 0.02), (0.02, 0)], tuple(b_), 'y', 14), 0x2a2c31, 'rubber', 'hips'); m.put(tub((0, 0.42, 0), tuple(a_ * 0.5 + b_ * 0.5), 0.0075, 8), grey, 'metal', 'hips')
    m.put(tub((0, 0.36, 0), (0, 0.88, 0), 0.02, 14), grey, 'metal', 'hips'); m.put(lat([(-0.05, 0.075), (0.03, 0.09), (0.045, 0.08), (0.045, 0)], (0, 0.84, 0), 'y', 24), black, 'polymer', 'hips')
    # Hung from the tripod: a tiny gaming PC and a can.
    m.put(bx((0.17, 0.25, 0.15), (0, 0.33, 0.0), bev=0.01), black, 'steel', 'hips'); m.put(bx((0.006, 0.21, 0.12), (0.088, 0.33, 0.0)), 0x2a1a3a, 'glow', 'hips')
    for i, y in enumerate((0.275, 0.385)): m.put(L.ring('fan', (0, y, 0.078), (0.036, 0.036), 0.008, 0.008, axis='z', segments=22), (pink, cyan)[i], 'glow', 'hips'); [m.put(L.place(bx((0.012, 0.03, 0.003), (0, 0.017, 0), bev=0), (0, y, 0.08), (0, 0, math.tau * k / 5)), grey, 'polymer', 'hips') for k in range(5)]
    # The body of the thing: camera cage, stream deck, a gun that does the talking.
    t_ = lambda o, c, f='polymer': m.put(o, c, f, 'torso'); h = lambda o, c, f='polymer': m.put(o, c, f, 'head')
    t_(bx((0.12, 0.10, 0.12), (0, 0.94, 0), bev=0.012), grey, 'steel')
    for s in S2: t_(hull([(s * 0.10, 0.93, -0.05), (s * 0.10, 0.93, 0.05), (s * 0.13, 1.22, -0.04), (s * 0.13, 1.22, 0.04), (s * 0.125, 0.93, -0.05), (s * 0.125, 0.93, 0.05), (s * 0.155, 1.22, -0.04), (s * 0.155, 1.22, 0.04)], 0.006), black, 'steel'); t_(lat([(-0.016, 0), (-0.016, 0.042), (0.016, 0.042), (0.016, 0)], (s * 0.15, 1.18, 0), 'x', 20), red, 'paint')
    h(bx((0.21, 0.19, 0.38), (0, 1.18, -0.04), bev=0.02, seg=3), black)
    h(bx((0.215, 0.03, 0.30), (0, 1.235, -0.04), bev=0.004), 0x2a2e35)
    h(lat([(0.14, 0.055), (0.2, 0.055), (0.21, 0.042), (0.55, 0.03), (0.56, 0.042), (0.67, 0.042), (0.675, 0.02), (0.60, 0.018)], (0, 1.15, 0), 'z', 22), grey, 'steel')
    for i in range(6): h(bx((0.09, 0.008, 0.02), (0, 1.15, 0.25 + 0.045 * i), bev=0.002), black, 'steel')
    for i in range(5): h(tub((0.0, 1.15, 0.575 + 0.02 * i - 0.0), (0.043, 1.15, 0.575 + 0.02 * i), 0.006, 6), 0x0d0e10, 'rubber')
    h(lat([(0.596, 0.019), (0.598, 0)], (0, 1.15, 0), 'z', 14), 0xff7a1a, 'glow')
    # Ring light round the barrel.
    h(lat([(0.012 * math.sin(q), 0.205 + 0.022 * math.cos(q)) for q in np.linspace(0, math.tau, 11)[:-1]], (0, 1.17, 0.26), 'z', 48, closed=True), 0xfff4e4, 'glow'); h(lat([(-0.022, 0.182), (-0.022, 0.228), (-0.004, 0.232), (-0.004, 0.178)], (0, 1.17, 0.26), 'z', 48, closed=True), black)
    for s in S2: h(tub((s * 0.10, 1.17, 0.12), (s * 0.19, 1.17, 0.245), 0.0085, 8), grey, 'metal')
    # Webcam: the face.
    h(bx((0.03, 0.05, 0.03), (0, 1.29, 0.06)), grey, 'steel'); h(bx((0.20, 0.10, 0.09), (0, 1.365, 0.06), bev=0.03, seg=4), white)
    h(lat([(0.03, 0.044), (0.055, 0.044), (0.06, 0.038), (0.05, 0.034)], (0, 1.365, 0.06), 'z', 26), black); h(lat([(0.046, 0.034), (0.057, 0.022), (0.062, 0)], (0, 1.365, 0.06), 'z', 24), 0x14202c, 'mask'); h(lat([(0.058, 0.016), (0.064, 0.0)], (0, 1.365, 0.06), 'z', 18), red, 'glow')
    h(ball((0.075, 1.395, 0.102), 0.007, 8), red, 'glow'); [h(bx((0.05, 0.010, 0.012), (s * 0.05, 1.437, 0.103), rot=(0, 0, s * 0.35), bev=0.003), black) for s in S2]
    # Headset worn by the camera, cat ears on it.
    h(cable([(-0.115, 1.36, 0.05), (-0.10, 1.45, 0.05), (0, 1.485, 0.05), (0.10, 1.45, 0.05), (0.115, 1.36, 0.05)], 0.012, 9), pink, 'polymer')
    for s in S2: h(lat([(-0.018, 0), (-0.018, 0.042), (0.014, 0.042), (0.02, 0.03), (0.02, 0)], (s * 0.118, 1.36, 0.05), 'x', 20, rot=(0, 0 if s > 0 else math.pi, 0)), pink); h(hull([(s * 0.035, 1.47, 0.04), (s * 0.035, 1.47, 0.065), (s * 0.095, 1.45, 0.04), (s * 0.095, 1.45, 0.065), (s * 0.085, 1.54, 0.05)], 0.005), pink); h(hull([(s * 0.05, 1.475, 0.066), (s * 0.085, 1.463, 0.066), (s * 0.08, 1.515, 0.058), (s * 0.065, 1.47, 0.06)], 0.002), cyan, 'glow')
    # ON AIR, the microphone, chat.
    h(tub((-0.07, 1.27, -0.15), (-0.07, 1.62, -0.15), 0.008, 8), grey, 'metal'); h(tub((0.07, 1.27, -0.15), (0.07, 1.62, -0.15), 0.008, 8), grey, 'metal'); h(bx((0.36, 0.13, 0.05), (0, 1.66, -0.15), bev=0.012), black); h(bx((0.33, 0.10, 0.006), (0, 1.66, -0.123), bev=0.004), 0x3a0a0e, 'polymer'); h(K.text('ON AIR', 0.085, 0.005, (0, 1.66, -0.118)), red, 'glow')
    boom = [(-0.12, 1.20, -0.12), (-0.33, 1.42, -0.06), (-0.31, 1.30, 0.26)]; h(cable(boom, 0.009, 8, 5), grey, 'metal'); h(lat([(-0.055, 0.0), (-0.05, 0.026), (0.02, 0.03), (0.055, 0.03), (0.075, 0.02), (0.08, 0)], (-0.31, 1.26, 0.28), 'y', 18, rot=(0.5, 0, 0)), black, 'steel'); h(lat([(0.018, 0.031), (0.026, 0.031)], (-0.31, 1.26, 0.28), 'y', 18, rot=(0.5, 0, 0)), pink, 'glow')
    h(bx((0.012, 0.24, 0.13), (0.24, 1.30, -0.06), rot=(0, 0.5, 0), bev=0.006), black); [h(L.place(bx((0.004, 0.018, 0.03 + 0.012 * (k % 3)), (0.008, 0.09 - 0.032 * k, 0.03 - 0.006 * (k % 3)), bev=0), (0.24, 1.30, -0.06), (0, 0.5, 0)), (cyan, pink, 0x8cff7a)[k % 3], 'glow') for k in range(6)]; h(tub((0.10, 1.24, -0.08), (0.235, 1.26, -0.06), 0.009, 8), grey, 'metal')
    for k, (x, z) in enumerate(((0.05, -0.27), (-0.05, -0.27))): h(cable([(x, 1.17, -0.22), (x * 1.6, 1.0, -0.30), (x, 0.70, -0.20), (0, 0.46, -0.06)], 0.009, 7), black, 'rubber') if k == 0 else t_(cable([(x, 0.96, -0.05), (x * 1.8, 0.8, -0.16), (0.03, 0.5, -0.08)], 0.008, 7), pink, 'rubber')
    h(bx((0.14, 0.06, 0.004), (-0.108, 1.13, 0.0), rot=(0, -math.pi / 2, 0), bev=0), 0xf2e25a, 'cloth'); h(K.text('NO SCOPE', 0.026, 0.002, (-0.111, 1.13, 0.0), (0, -math.pi / 2, 0)), black, 'cloth')
    m.put(L.ring('mark', (0, 0.70, 0), (0.026, 0.026), 0.06, 0.012, segments=18), P.HOSTILE, 'cloth', 'hips')
    return m


# ------------------------------------------------------------------ B: the pillbox

def b():
    m = Model('turret-b', RIG, girth=GIRTH)
    olive, dark, steel = 0x6a6e52, 0x2c3029, 0x7d858b
    paint = P.worn(olive, 0x5a3a26, 0.55, 8, 4)
    # Three legs that fold: thigh out, shin down, a spade in the ground.
    for i in range(3):
        t = math.tau * i / 3 + math.pi; d = np.array((math.sin(t), 0, math.cos(t))); q = np.array((d[2], 0, -d[0]))
        a_, k_, f_ = np.array((0, 0.68, 0)) + d * 0.15, np.array((0, 0.80, 0)) + d * 0.46, np.array((0, 0.05, 0)) + d * 0.64
        for u, v, w0, w1, h_ in ((a_, k_, 0.05, 0.042, 0.045), (k_, f_, 0.044, 0.03, 0.036)):
            n = (v - u) / np.linalg.norm(v - u); up = np.cross(q, n)
            m.put(hull([tuple(p + q * w * e + up * h_ * g * (1 if p is u else 0.75)) for p, w in ((u, w0), (v, w1)) for e in S2 for g in S2], 0.012), paint, 'paint', 'hips')
        rot = (0, t, 0)
        m.put(lat([(-0.06, 0), (-0.06, 0.06), (0.06, 0.06), (0.06, 0)], tuple(k_), 'x', 20, rot=rot), dark, 'steel', 'hips'); m.put(lat([(-0.068, 0), (-0.068, 0.028), (0.068, 0.028), (0.068, 0)], tuple(k_), 'x', 14, rot=rot), 0xb8bdc2, 'metal', 'hips')
        m.put(tub(tuple(np.array((0, 0.58, 0)) + d * 0.18), tuple(np.array((0, 0.56, 0)) + d * 0.50), 0.018, 10), 0xb8bdc2, 'metal', 'hips'); m.put(tub(tuple(np.array((0, 0.58, 0)) + d * 0.18), tuple(np.array((0, 0.57, 0)) + d * 0.36), 0.027, 12), dark, 'polymer', 'hips')
        m.put(hull([tuple(f_ + d * z + q * x + np.array((0, y, 0))) for x in (-0.1, 0.1) for z, y in ((-0.09, -0.05), (0.09, -0.05), (0.05, 0.0), (-0.05, 0.0))], 0.01), dark, 'steel', 'hips'); m.put(spike(tuple(f_ + d * 0.05), tuple(f_ + d * 0.13 + np.array((0, -0.045, 0))), 0.03), steel, 'metal', 'hips')
    m.put(lat([(0.50, 0.0), (0.50, 0.12), (0.56, 0.20), (0.72, 0.22), (0.78, 0.19), (0.80, 0.0)], (0, 0, 0), 'y', 24), paint, 'paint', 'hips'); m.put(lat([(0.79, 0.235), (0.84, 0.235)], (0, 0, 0), 'y', 32), dark, 'steel', 'hips'); [m.put(ball((math.sin(t) * 0.237, 0.815, math.cos(t) * 0.237), 0.012, 7), 0xb8bdc2, 'metal', 'hips') for t in np.linspace(0, math.tau, 19)[:-1]]
    # The dome, cast in one piece, with a slit cut through it.
    f = Field(); f.add(E, (0, 0.86, -0.02), (0.36, 0.42, 0.37)); f.cut(B, (0, 0.70, 0), (1, 0.14, 1), blend=0.02); f.cut(B, (0, 1.10, 0.36), (0.26, 0.030, 0.16), blend=0.01); f.cut(B, (0, 0.985, 0.42), (0.085, 0.085, 0.14), blend=0.014); f.push(lambda p: -0.0045 * fbm(p, 13, 3, 6))
    m.put(sculpt(f, (-0.42, 0.8, -0.46), (0.42, 1.34, 0.42), 0.0095, 5200), paint, 'paint', 'torso')
    t_ = lambda o, c, f='steel', b_='torso': m.put(o, c, f, b_)
    t_(L.ring('skirt', (0, 0.86, -0.02), (0.355, 0.365), 0.055, 0.02, segments=44), dark); [t_(ball((math.sin(t) * 0.378, 0.862, -0.02 + math.cos(t) * 0.388), 0.0145, 7), steel, 'metal') for t in np.linspace(0, math.tau, 25)[:-1]]
    t_(bx((0.5, 0.05, 0.03), (0, 1.10, 0.20), bev=0.004), 0x0b0c0d, 'rubber'); t_(lat([(0, 0.043), (0.03, 0.043), (0.04, 0.033), (0.025, 0.03)], (0.075, 1.10, 0.235), 'z', 22), dark); t_(lat([(0.022, 0.031), (0.032, 0.02), (0.035, 0)], (0.075, 1.10, 0.235), 'z', 20), 0xff2a1c, 'glow'); t_(bx((0.13, 0.012, 0.01), (-0.08, 1.10, 0.25), bev=0.003), 0xff2a1c, 'glow')
    # The gun and its armoured collar recoil together.
    h = lambda o, c, f='steel': m.put(o, c, f, 'head')
    h(lat([(0.20, 0.0), (0.20, 0.088), (0.36, 0.078), (0.42, 0.055), (0.42, 0.045), (0.80, 0.038), (1.02, 0.034), (1.03, 0.055), (1.15, 0.055), (1.155, 0.024), (1.08, 0.022)], (0, 0.985, 0), 'z', 26), P.worn(0x4c5246, 0x5a3a26, 0.5, 14)); h(lat([(1.076, 0.023), (1.078, 0)], (0, 0.985, 0), 'z', 14), 0xff7a1a, 'glow'); [h(bx((0.12, 0.018, 0.02), (0, 0.985, 1.065 + 0.035 * i), bev=0.004), 0x0d0e10, 'rubber') for i in range(2)]; h(L.ring('band', (0, 0.985, 0.62), (0.042, 0.042), 0.07, 0.006, axis='z', segments=22), P.HOSTILE, 'paint')
    # Hatch, aerial, ammunition drum, bricks, sandbags on the roof.
    t_(lat([(0, 0.13), (0.02, 0.13), (0.035, 0.115), (0.04, 0)], (0.0, 1.262, -0.05), 'y', 30), paint, 'paint'); t_(L.ring('handle', (0.0, 1.32, -0.05), (0.035, 0.035), 0.01, 0.01, axis='z', segments=16), dark)
    t_(cable([(-0.2, 1.17, -0.18), (-0.23, 1.45, -0.22), (-0.30, 1.72, -0.30)], [0.012, 0.007, 0.003], 7), 0x17181a, 'rubber'); t_(pan([(0, 0), (0.13, 0.03), (0, 0.07)], 0.004, (-0.285, 1.60, -0.285), (0, 0.6, 0), bev=0), P.HOSTILE, 'cloth')
    t_(lat([(-0.075, 0), (-0.075, 0.13), (0.075, 0.13), (0.075, 0)], (0.42, 0.98, 0.02), 'x', 28), dark); t_(lat([(-0.08, 0.05), (0.08, 0.05)], (0.42, 0.98, 0.02), 'x', 16), olive, 'paint'); P.chainlinks(m, [(0.42, 1.09, 0.10), (0.37, 1.06, 0.26), (0.24, 1.0, 0.36), (0.08, 0.985, 0.36)], 0xb8923e, 'torso', 0.036, 'metal')
    rng = np.random.default_rng(4)
    for i, (x, z, y, r_) in enumerate(((-0.16, 0.13, 1.23, 0.5), (0.02, 0.19, 1.225, -0.1), (0.18, 0.11, 1.225, -0.6), (-0.07, 0.15, 1.295, 0.25), (0.10, 0.15, 1.29, -0.3))): f = Field(); f.add(B, (0, 0, 0), (0.058, 0.014, 0.03), 0.03); f.push(cloth(0.005, 22, i)); o = sculpt(f, (-0.13, -0.07, -0.09), (0.13, 0.07, 0.09), 0.008, 420); L.place(o, (x, y, z), (0.25, r_, 0)); t_(o, lambda p: mix(0xa08f68, 0x6a5a3c, np.clip(fbm(p, 16) + 0.3, 0, 1)), 'cloth')
    t_(K.text('13', 0.12, 0.008, (-0.315, 1.02, 0.135), (-0.2, -1.12, 0)), 0xd9d6cb, 'paint')
    return m


# ------------------------------------------------------------------ C: the flytrap

def c():
    m = Model('turret-c', RIG + [('jaw', 'head', (0, 0.06, -0.10)), ('swayA', 'hips', (-0.1, 0.25, 0)), ('swayB', 'hips', (0.1, 0.25, 0)), ('swayC', 'torso', (0, 0.05, 0))], girth=GIRTH, sigma=0.06)
    green, dark, raw, bone, acid = 0x5f8a34, 0x263a18, 0xa8283a, 0xe8dcb4, 0xa8ff4a
    leaf = lambda p: mix(mix(green, dark, np.clip(0.4 + fbm(p, 7, 3, 3), 0, 1)), 0xa8b84a, np.clip(noise(p, (30, 6, 30), 5) - 0.3, 0, 1) * 0.6)
    # Roots clamped on the perch, a thorny stalk leaning back under the weight.
    f = Field(); f.limb([(0, 0.02, 0), (0.02, 0.25, -0.03), (-0.03, 0.55, -0.10), (0.0, 0.84, -0.12), (0, 1.02, -0.06)], [0.13, 0.085, 0.068, 0.062, 0.085], blend=0.03)
    for k in range(8):
        t = math.tau * k / 8 + 0.2; n = 0.42 + 0.12 * math.sin(k * 2.7); f.limb([(0, 0.12, 0), (math.sin(t) * n * 0.45, 0.075, math.cos(t) * n * 0.45), (math.sin(t + 0.25) * n * 0.8, 0.03, math.cos(t + 0.25) * n * 0.8), (math.sin(t + 0.1) * n, 0.008, math.cos(t + 0.1) * n)], [0.085, 0.052, 0.034, 0.008], blend=0.035)
    f.push(lambda p: -0.010 * np.abs(noise(p, (34, 6, 34), 3)) - 0.006 * fbm(p, 10, 2, 5)); f.cut(B, (0, -0.1, 0), (1, 0.1, 1)); m.put(sculpt(f, (-0.6, -0.01, -0.6), (0.6, 1.14, 0.6), 0.0098, 6500), lambda p: mix(leaf(p), 0x4a3524, K.smooth01(0.35, 0.05, p[:, 1])), 'bark', lambda p: {'hips': 1 - K.smooth01(0.55, 0.9, p[:, 1]), 'torso': K.smooth01(0.55, 0.9, p[:, 1])})
    path = K.catmull([(0, 0.15, 0), (0.02, 0.25, -0.03), (-0.03, 0.55, -0.10), (0.0, 0.84, -0.12), (0, 1.02, -0.06)], 8)
    for i in range(16): q = path[2 + int(i * 1.7)]; t = i * 2.4; d = np.array((math.sin(t), 0.25, math.cos(t))); m.put(spike(tuple(q + d * 0.05), tuple(q + d * 0.145), 0.017, (0, -0.008, 0)), lambda p: mix(0x3a2416, 0xc8b070, np.clip(noise(p, 20) + 0.4, 0, 1)), 'bone', 'hips' if q[1] < 0.6 else 'torso')
    # The trap: two lobes, long teeth that mesh, a red throat, a gun barrel of a tongue.
    c0 = np.array((0, 1.24, 0.10))
    def lobe(up):
        f = Field(); s = 1 if up else -1
        f.add(E, tuple(c0 + (0, 0, 0)), (0.285, 0.235, 0.34)); f.cut(E, tuple(c0 + (0, 0, 0.05)), (0.235, 0.18, 0.31), blend=0.015); f.cut(B, tuple(c0 - np.array((0, s * 0.235, 0))), (0.5, 0.25, 0.5), blend=0.01)
        f.push(lambda p: -0.009 * np.sin(np.arctan2(p[..., 0], p[..., 2] + 0.25) * 26) - 0.005 * fbm(p, 12, 2, 4)); return f
    def skin(p):
        r_ = np.sqrt(((p[:, 0] - c0[0]) / 0.26) ** 2 + ((p[:, 1] - c0[1]) / 0.208) ** 2 + ((p[:, 2] - c0[2] - 0.03) / 0.322) ** 2)
        inside = np.clip((1.0 - r_) / 0.05 + 0.5, 0, 1); return mix(mix(leaf(p), raw, np.clip(ridges(p, 12, 3) * 0.5, 0, 1)), mix(raw, 0x5a0f20, np.clip(fbm(p, 14) + 0.4, 0, 1)), inside)
    for up, bone_, tilt in ((True, 'head', -0.34), (False, 'jaw', 0.30)):
        s = 1 if up else -1; hinge = np.array((0, 1.22, -0.16))
        def turn(o): L.place(o, tuple(-hinge)); return L.place(o, tuple(hinge), (tilt, 0, 0))
        m.put(turn(sculpt(lobe(up), tuple(c0 - np.array((0.32, 0.27, 0.38))), tuple(c0 + np.array((0.32, 0.27, 0.38))), 0.0092, 5200)), skin, 'wet', bone_)
        for i in range(15):
            t = (i - 7) * 0.235; k = 1 - 0.35 * abs(i - 7) / 7; r_ = np.array((math.sin(t) * 0.262, s * 0.012, math.cos(t) * 0.318)); q = c0 + r_; out = np.array((math.sin(t) * 0.05, -s * 0.15 * k, math.cos(t) * 0.075))
            m.put(turn(cable([tuple(q), tuple(q + out * 0.5 + np.array((math.sin(t), 0, math.cos(t))) * 0.018), tuple(q + out)], [0.017, 0.012, 0.0015], 7, 3)), lambda p: mix(bone, 0xc05a3a, np.clip(noise(p, 30) - 0.1, 0, 1)), 'bone', bone_)
    h = lambda o, c, f='wet': m.put(o, c, f, 'head')
    h(K.sculpt(Field().add(E, (0, 1.2, -0.12), (0.15, 0.13, 0.13)).push(lambda p: -0.008 * fbm(p, 10, 3, 4)), (-0.2, 1.02, -0.3), (0.2, 1.38, 0.06), 0.0088, 1500), leaf)
    h(cable([(0, 1.19, -0.05), (0, 1.17, 0.18), (0, 1.17, 0.42), (0, 1.185, 0.60)], [0.075, 0.06, 0.05, 0.056], 16, 7), lambda p: mix(0xc84a5a, 0x7a1626, np.clip(0.4 + np.sin(p[:, 2] * 90) * 0.5, 0, 1))); h(lat([(0, 0.057), (0.015, 0.06), (0.024, 0.05), (0.008, 0.034)], (0, 1.186, 0.60), 'z', 20, rot=(-0.06, 0, 0)), 0x5a0f20); h(lat([(0.004, 0.036), (0.012, 0.0)], (0, 1.186, 0.60), 'z', 18, rot=(-0.06, 0, 0)), acid, 'glow'); h(ball((0, 1.2, 0.02), (0.11, 0.07, 0.10), 16), acid, 'glow')
    for s in S2:
        for k in range(3): a_ = (s * (0.09 + 0.065 * k), 1.46 - 0.035 * k, 0.02 - 0.05 * k); b_ = (a_[0] * 1.25, a_[1] + 0.10 - 0.02 * k, a_[2] + 0.06); m.put(cable([a_, tuple((np.array(a_) + b_) / 2 + (0, 0.01, -0.01)), b_], [0.02, 0.013, 0.012], 8), leaf, 'wet', 'head'); m.put(ball(b_, 0.030 - 0.004 * k, 14), acid, 'glow', 'head'); m.put(ball((b_[0], b_[1], b_[2] + 0.028 - 0.004 * k), (0.007, 0.018, 0.005), 8), 0x0b1406, 'wet', 'head')
    # Leaves, and two smaller mouths still growing.
    for i, (b_, x, tz) in enumerate((('swayA', -1, 0.35), ('swayB', 1, 0.2), ('swayA', -1, -0.55), ('swayB', 1, -0.6))):
        verts, faces = [], []; n = 10
        for k in range(n + 1):
            u = k / n; w = 0.105 * math.sin(math.pi * min(1, u * 0.93 + 0.06)) ** 0.7; q = np.array((x * (0.06 + 0.46 * u), max(0.02, 0.24 + 0.40 * u - 0.50 * u * u * (1 + 0.12 * i)), tz * u * 0.8))
            side_ = np.array((-tz * 0.8, 0, x * 0.46)); side_ /= np.linalg.norm(side_)
            for e in (-1, 0, 1): verts.append(tuple(q + side_ * w * e + np.array((0, -0.03 * (e == 0) + 0.012 * math.sin(k * 2.2 + e), 0))))
            for e in (-1, 0, 1): verts.append(tuple(np.array(verts[-3]) - (0, 0.010, 0)))
        for k in range(n):
            a0 = 6 * k; faces += [[a0, a0 + 1, a0 + 7, a0 + 6], [a0 + 1, a0 + 2, a0 + 8, a0 + 7], [a0 + 3, a0 + 9, a0 + 10, a0 + 4], [a0 + 4, a0 + 10, a0 + 11, a0 + 5], [a0, a0 + 6, a0 + 9, a0 + 3], [a0 + 2, a0 + 5, a0 + 11, a0 + 8]]
        m.put(K.refine(L.W.smooth(L.obj_from('leaf', verts, faces), 60), 0.05), lambda p: mix(leaf(p), 0xa8283a, np.clip(ridges(p, 11, 5), 0, 1) * 0.5), 'wet', b_)
    for s, y, z, k in ((-1, 0.62, 0.16, 1.0), (1, 0.46, 0.20, 0.8)):
        b_ = 'swayA' if s < 0 else 'swayB'; e = np.array((s * 0.27, y, z)); m.put(cable([(0, 0.32, -0.03), (s * 0.15, y - 0.14, z * 0.3), tuple(e - (0, 0.05, 0.02))], [0.032, 0.022, 0.026], 9), leaf, 'wet', b_)
        for up in S2:
            f = Field(); f.add(E, tuple(e), (0.085 * k, 0.075 * k, 0.10 * k)); f.cut(E, tuple(e + (0, 0, 0.02)), (0.066 * k, 0.055 * k, 0.09 * k), blend=0.006); f.cut(B, tuple(e - np.array((0, up * 0.1 * k, 0))), (0.2, 0.1 * k, 0.2), blend=0.004); o = sculpt(f, tuple(e - 0.13 * k), tuple(e + 0.13 * k), 0.0065, 700); piv = e - np.array((0, 0, 0.09 * k)); L.place(o, tuple(-piv)); L.place(o, tuple(piv), (-up * 0.3, 0, 0)); m.put(o, lambda p: mix(leaf(p), raw, np.clip(1 - np.abs(np.linalg.norm((p - e) / (np.array((0.075, 0.065, 0.092)) * k), axis=1) - 0.9) * 8, 0, 1)), 'wet', b_)
            for i in range(7): t = (i - 3) * 0.36; q = e + np.array((math.sin(t) * 0.076 * k, 0, math.cos(t) * 0.09 * k)); o = spike(tuple(q), tuple(q + np.array((math.sin(t) * 0.01, -up * 0.045 * k, 0.012))), 0.006 * k, sides=5); L.place(o, tuple(-piv)); L.place(o, tuple(piv), (-up * 0.3, 0, 0)); m.put(o, bone, 'bone', b_)
    # What it could not digest.
    m.put(P.dome((0.30, 0.03, 0.25), 0.11, 0.09, 24, rot=(0.5, 0.3, 0.4)), P.worn(0x4c5342, 0x5a3420, 0.8, 14), 'steel', 'hips'); m.put(cable([(-0.35, 0.02, 0.22), (-0.24, 0.03, 0.31), (-0.14, 0.02, 0.36)], [0.02, 0.013, 0.02], 8), 0xd9ceb4, 'bone', 'hips')
    m.put(L.ring('rag', (0.0, 0.70, -0.115), (0.066, 0.066), 0.06, 0.012, segments=18, rot=(0, 0, 0.2)), P.HOSTILE, 'cloth', 'torso')
    return m
