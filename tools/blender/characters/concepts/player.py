"""
THE PLAYER: ten people to be. Same skeleton, height and hit area for all, so
who you are never changes how easy you are to hit; every one has two plain
hands for any of the guns and the sword, and pieces in the team's colour
(`people.TEAM`) front, back and on both arms.
"""

import math

import numpy as np

import kit as K
import parts as P
import people as H
from kit import B, E, R, Field, L, Model, ball, block, cable, cloth, fbm, hull, mix, noise, ridges, sculpt
from parts import S2, bx, lat, pan, side, spike, tub
from people import TEAM, Face, strands


def model(name):
    m = Model(f'player-{name}', L.humanoid_bones(1.0), sigma=0.022)
    m.apart = True
    return m


def hang(top, full):
    """Weights for cloth hanging off the hips over both legs: hips at `top`, the thighs' by `full`, each side melting into the other."""
    def fn(p):
        t, r = K.smooth01(top, full, p[:, 1]), K.smooth01(-0.075, 0.075, p[:, 0])
        return {'hips': 1 - t, 'thighL': t * (1 - r), 'thighR': t * r}
    return fn


# ------------------------------------------------------------------ the Operator

def operator():
    m = model('operator')
    sand, olive, trouser, dark, web = 0xb39a72, 0x5d6450, 0x6b6656, 0x2b2d2e, 0x8f7b58
    P.trunk(m, olive, 1.0, (0.182, 0.17, 0.118), (0.152, 0.15, 0.110), fold=0.004, seed=3)
    arm = dict(r=(0.067, 0.059, 0.055, 0.044), seed=4, wrist=0.85); K.sleeves(m, olive, **arm); H.bands(m, 1.20, 1.265, TEAM, 'team', **arm)
    P.trousers(m, trouser, 1.0, (0.090, 0.081, 0.066, 0.064), bottom=0.14, fold=0.006, seed=6)
    K.boots(m, 0x5c4630, height=0.18)
    # Plate carrier: two plates, a cummerbund, three magazines, straps over the shoulders.
    for z, r in ((0.150, 0.06), (-0.150, -0.06)):
        m.put(K.refine(hull([(s * x, y, z + dz) for s in S2 for x, y in ((0.135, 1.08), (0.135, 1.34), (0.085, 1.42)) for dz in (-0.018, 0.018)], 0.014), 0.06), TEAM, 'teamlight', 'chest')
    for s in S2:
        m.put(L.strap('shoulder', [(s * 0.10, 1.40, 0.155), (s * 0.108, 1.468, 0.075), (s * 0.110, 1.482, 0.0), (s * 0.108, 1.468, -0.080), (s * 0.10, 1.40, -0.155)], 0.058, 0.016, None, (0, 1, 0)), sand, 'cloth', 'chest')
        m.put(L.strap('side', [(s * 0.13, 1.13, 0.158), (s * 0.182, 1.13, 0.07), (s * 0.188, 1.13, -0.03), (s * 0.13, 1.13, -0.158)], 0.095, 0.014, None, (s, 0, 0)), web, 'cloth', ['torso', 'chest'])
    for i in range(3):
        x = (i - 1) * 0.082
        m.put(bx((0.074, 0.13, 0.036), (x, 1.135, 0.188), bev=0.010, seg=3), sand, 'cloth', 'chest')
        m.put(bx((0.056, 0.035, 0.024), (x, 1.21, 0.188), bev=0.005), dark, 'polymer', 'chest')
        m.put(bx((0.022, 0.07, 0.006), (x, 1.17, 0.208), bev=0.002), web, 'cloth', 'chest')
    for y in (1.385,): m.put(bx((0.15, 0.024, 0.006), (0, y, 0.166), rot=(-0.06, 0, 0), bev=0.002), web, 'cloth', 'chest')
    m.put(bx((0.17, 0.062, 0.010), (0, 1.325, 0.171), bev=0.004), TEAM, 'team', 'chest')
    m.put(K.text('OPERATOR', 0.026, 0.004, (0, 1.325, 0.1775)), 0x24282c, 'cloth', 'chest')
    H.back_patch(m, '', (0.19, 0.075), 1.355, -0.172)
    m.put(bx((0.15, 0.13, 0.045), (0, 1.18, -0.188), bev=0.018, seg=3), sand, 'cloth', 'chest')
    m.put(bx((0.13, 0.010, 0.012), (0, 1.215, -0.210), bev=0.002), web, 'cloth', 'chest')
    m.put(bx((0.045, 0.10, 0.035), (-0.150, 1.33, 0.150), rot=(0, -0.35, 0), bev=0.007), dark, 'polymer', 'chest')
    m.put(tub((-0.165, 1.38, 0.145), (-0.172, 1.50, 0.110), 0.005, 7), dark, 'rubber', 'chest')
    # Belt, holster, pads, watch.
    m.put(L.ring('belt', (0, 0.945, 0), (0.158, 0.118), 0.045, 0.011, segments=36), dark, 'cloth', 'hips'); m.put(bx((0.05, 0.036, 0.014), (0, 0.945, 0.126), bev=0.005), 0x8a8f94, 'metal', 'hips')
    m.put(bx((0.04, 0.17, 0.075), (0.205, 0.80, 0.01), rot=(0, 0, 0.04), bev=0.012), dark, 'polymer', 'thighR'); m.put(bx((0.026, 0.06, 0.035), (0.21, 0.905, 0.0), rot=(0.25, 0, 0), bev=0.006), dark, 'polymer', 'thighR')
    for s, d in ((-1, 'L'), (1, 'R')):
        x = s * 0.13
        m.put(L.ring('thigh', (x, 0.77 if s > 0 else 0.70, 0.01), (0.086, 0.084), 0.022, 0.006, segments=24), dark, 'cloth', f'thigh{d}')
        m.put(K.refine(hull([(x + k * a, y, z) for k in S2 for a, y, z in ((0.040, 0.36, 0.070), (0.048, 0.43, 0.085), (0.036, 0.49, 0.075), (0.026, 0.42, 0.112), (0.022, 0.38, 0.098))], 0.012), 0.05), dark, 'polymer', f'shin{d}')
        m.put(L.ring('kneestrap', (x, 0.385, 0.005), (0.074, 0.072), 0.02, 0.005, segments=22), dark, 'cloth', f'shin{d}')
    m.put(bx((0.05, 0.13, 0.03), (-0.212, 0.68, 0.0), rot=(0, 1.57, 0), bev=0.010), trouser, 'cloth', 'thighL')
    K.gloves(m, 0x4a4133, 'leather'); H.cuff(m, 0.862, 0.045, dark, 0.026)
    # The face: forties, sun-lined, a short beard; a ball cap and a headset.
    f = Face(m, 0xc89672, lips=0xa86a58, blush=0xb8705a, iris=0x5a6a5a, brows=0x3a2718, jaw=0.006, nose=(1.1, 1.08), brow=0.004, lid=0.42, smile=0.002, age=0.5, brow_w=0.0072, brow_tilt=0.03, neck=0.055)
    f.beard(0x3e2a1c, 0.008, grey=0x8a7a6a)
    h = Field(); h.add(E, (0, 1.685, -0.022), (0.099, 0.104, 0.107)); h.cut(E, (0, 1.655, 0.09), (0.084, 0.12, 0.10), blend=0.012); h.cut(B, (0, 1.50, 0), (0.2, 0.085, 0.2), blend=0.01); h.push(lambda p: -0.003 * np.abs(noise(p, (90, 26, 40), 4)))
    m.put(sculpt(h, (-0.13, 1.56, -0.15), (0.13, 1.81, 0.1), 0.006, 1500), 0x3a281b, 'hair', 'head')
    c = Field(); c.add(E, (0, 1.722, -0.012), (0.109, 0.106, 0.121)); c.cut(B, (0, 1.60, 0), (0.3, 0.122, 0.3), blend=0.003); m.put(sculpt(c, (-0.14, 1.70, -0.16), (0.14, 1.85, 0.14), 0.0058, 1500), olive, 'cloth', 'head')
    brim = [(math.sin(a) * 0.092, 0.085 + math.cos(a) * 0.088) for a in np.linspace(-1.5, 1.5, 15)] + [(0.05, 0.06), (0, 0.062), (-0.05, 0.06)]
    v = [(x, 1.735 - 4.2 * x * x - 0.10 * (z - 0.07) + dy, z + 0.012) for dy in (0, 0.007) for x, z in brim]; n = len(brim)
    o = L.obj_from('brim', v, [list(range(n))[::-1], list(range(n, 2 * n))] + [[k, (k + 1) % n, n + (k + 1) % n, n + k] for k in range(n)]); m.put(K.W.apply_all(K.refine(o, 0.03)), 0x4c5242, 'cloth', 'head')
    m.put(ball((0, 1.829, -0.012), (0.008, 0.005, 0.008), 10), olive, 'cloth', 'head')
    m.put(bx((0.062, 0.034, 0.006), (0, 1.772, 0.101), rot=(-0.42, 0, 0), bev=0.002), TEAM, 'team', 'head')
    m.put(cable([(s * x, y, -0.012) for s, x, y in ((-1, 0.108, 1.68), (-1, 0.112, 1.77), (-1, 0.070, 1.826), (0, 0, 1.842), (1, 0.070, 1.826), (1, 0.112, 1.77), (1, 0.108, 1.68))], 0.0085, 8, flat=1.4), dark, 'polymer', 'head')
    for s in S2:
        m.put(lat([(-0.018, 0), (-0.018, 0.036), (0.006, 0.040), (0.018, 0.034), (0.020, 0)], (s * 0.112, 1.662, -0.006), 'x', 22, scale=(1, 1.15), rot=(0, 0 if s > 0 else math.pi, 0)), 0x50553f, 'polymer', 'head')
    m.put(cable([(-0.118, 1.645, 0.02), (-0.108, 1.60, 0.075), (-0.045, 1.588, 0.122)], 0.0032, 6), dark, 'polymer', 'head'); m.put(ball((-0.034, 1.589, 0.123), (0.012, 0.008, 0.008), 10), dark, 'rubber', 'head')
    return m


# ------------------------------------------------------------------ the Streamer

def streamer():
    m = model('streamer')
    lilac, cream, pink, black, mint = 0xb9a4e0, 0xf1ebe0, 0xf07fb0, 0x26262e, 0x8fe0cc
    # A hoodie two sizes up: cream over lilac, split by a band of the team's colour.
    f = Field(); f.add(E, (0, 1.24, 0), (0.192, 0.19, 0.132)); f.add(E, (0, 1.02, 0.004), (0.186, 0.16, 0.136), blend=0.07); f.add(E, (0, 0.90, 0), (0.180, 0.08, 0.130), blend=0.04)
    for s in S2: f.add(E, (s * 0.160, 1.375, 0), (0.084, 0.066, 0.072), blend=0.05)
    f.push(cloth(0.0065, (8, 6, 8), 31)); f.cut(B, (0, 0.72, 0), (0.5, 0.11, 0.5), blend=0.01)
    body = sculpt(f, (-0.32, 0.80, -0.22), (0.32, 1.50, 0.22), 0.0082, 4200); K.slice_(body, [((0, 1.27, 0), (0, 1, 0)), ((0, 1.17, 0), (0, 1, 0))])
    m.put(body, lambda p: np.where((p[:, 1] > 1.27)[:, None], K.rgb(lilac), K.rgb(cream)), 'cloth', K.TRUNK, crisp=True)
    f2 = Field(); f2.add(E, (0, 1.24, 0), (0.1945, 0.1925, 0.1345)); f2.add(E, (0, 1.02, 0.004), (0.1885, 0.1625, 0.1385), blend=0.07); f2.push(cloth(0.0065, (8, 6, 8), 31)); f2.cut(B, (0, 1.37, 0), (0.5, 0.10, 0.5)); f2.cut(B, (0, 1.07, 0), (0.5, 0.10, 0.5))
    m.put(sculpt(f2, (-0.24, 1.15, -0.2), (0.24, 1.29, 0.2), 0.0075, 1500), TEAM, 'team', K.TRUNK)
    m.put(L.ring('hem', (0, 0.838, 0), (0.172, 0.124), 0.035, 0.012, segments=40), lilac, 'cloth', 'hips')
    arm = dict(r=(0.069, 0.065, 0.065, 0.050), seed=31, puff=0.010, wrist=0.865); K.sleeves(m, lilac, **arm); H.bands(m, 1.165, 1.265, TEAM, 'team', **arm); H.cuff(m, 0.862, 0.050, cream, 0.030, 0.008)
    p_ = Field(); p_.add(B, (0, 0.985, 0.128), (0.090, 0.052, 0.012), 0.018); p_.push(cloth(0.003, 12, 4)); m.put(sculpt(p_, (-0.13, 0.90, 0.09), (0.13, 1.06, 0.17), 0.007, 700), cream, 'cloth', 'torso')
    # Hood down at the back, drawstrings.
    h = Field(); h.add(K.torus, (0, 1.468, -0.028), (0, 1, 0.28), 0.092, 0.034); h.add(E, (0, 1.41, -0.115), (0.105, 0.085, 0.046), blend=0.03); h.push(cloth(0.005, 11, 9)); m.put(sculpt(h, (-0.17, 1.30, -0.19), (0.17, 1.55, 0.14), 0.0075, 1800), lilac, 'cloth', 'chest')
    for s in S2:
        m.put(cable([(s * 0.040, 1.462, 0.098), (s * 0.046, 1.40, 0.142), (s * 0.044, 1.32, 0.148), (s * 0.047, 1.255, 0.152)], 0.0048, 6), 0xffffff, 'cloth', 'chest'); m.put(tub((s * 0.047, 1.262, 0.152), (s * 0.0475, 1.232, 0.152), 0.0062, 8), pink, 'polymer', 'chest')
    # A paw print on the front pocket, a cat on the back.
    m.put(P.disc(0.017, 0.005, (0.045, 0.972, 0.146), n=20), pink, 'cloth', 'torso')
    for k in range(4): m.put(P.disc(0.0072, 0.005, (0.045 + 0.022 * math.sin((k - 1.5) * 0.62), 0.972 + 0.026 * math.cos((k - 1.5) * 0.62), 0.146), n=14), pink, 'cloth', 'torso')
    H.back_patch(m, 'LIVE', (0.17, 0.075), 1.225, -0.140, tilt=0.05)
    # Shorts over tights, chunky trainers.
    P.trousers(m, black, 1.0, (0.078, 0.064, 0.050, 0.043), bottom=0.10, fold=0.0, seat=(0.140, 0.10, 0.108), tris=2200)
    f = Field(); f.add(E, (0, 0.89, 0), (0.158, 0.09, 0.122))
    for s in S2: f.limb([(s * 0.09, 0.86, 0), (s * 0.128, 0.74, 0.004)], [0.094, 0.098], blend=0.03)
    f.cut(B, (0, 0.62, 0), (0.5, 0.10, 0.5), blend=0.006); f.push(cloth(0.004, 12, 5)); m.put(sculpt(f, (-0.27, 0.70, -0.16), (0.27, 0.99, 0.16), 0.0078, 1700), 0x6a7fae, 'cloth', ['hips', 'thighL', 'thighR'])
    for s, d in ((-1, 'L'), (1, 'R')): m.put(lat([(0.13, 0.046), (0.20, 0.050), (0.255, 0.053), (0.26, 0.047)], (s * 0.13, 0, -0.002), 'y', 22), cream, 'cloth', f'shin{d}'); m.put(L.ring('stripe', (s * 0.13, 0.238, -0.002), (0.054, 0.054), 0.012, 0.004, segments=22), pink, 'cloth', f'shin{d}')
    H.shoes(m, cream, 0xffffff, pink, chunky=0.018)
    m.put(L.strap('sling', [(-0.115, 1.455, 0.06), (-0.02, 1.30, 0.150), (0.10, 1.12, 0.148), (0.175, 0.98, 0.06)], 0.026, 0.007, None, (0, 0, 1)), black, 'cloth', ['torso', 'chest']); m.put(bx((0.085, 0.062, 0.030), (0.105, 1.06, 0.158), rot=(0, 0.25, -0.6), bev=0.010), black, 'polymer', 'torso'); m.put(lat([(0, 0.0), (0, 0.022), (0.018, 0.022), (0.018, 0.0)], (0.108, 1.06, 0.170), 'z', 20), 0x15161a, 'polymer', 'torso'); m.put(P.disc(0.013, 0.004, (0.108, 1.06, 0.190), n=18), 0x6fb8ff, 'eye', 'torso')
    K.gloves(m, 0xe8b89c, 'face', 0.94); 
    # Face: soft, wide-eyed, winged liner, a plaster over the nose.
    f = Face(m, 0xf0c4a8, lips=0xd0687a, blush=0xee8c8c, iris=0x5a7ad0, brows=0x9a5a8a, jaw=-0.007, chin=-0.003, nose=(0.82, 0.82), brow=-0.003, lid=0.10, smile=0.007, full=1.1, brow_w=0.0044, liner=0x1c1218, neck=0.042)
    [m.put(pan([(math.sin(math.pi * k / 5) * (q if k % 2 == 0 else q * 0.45), math.cos(math.pi * k / 5) * (q if k % 2 == 0 else q * 0.45)) for k in range(10)][::-1], 0.0016, (x, y, f.on(x, y, 0.0006)), (0, 0.42, 0), bev=0), c, 'polymer', 'head') for x, y, q, c in ((0.050, 1.640, 0.0072, 0xff5fa8), (0.060, 1.630, 0.0050, 0x7c8cf0))]
    # A pink bob with a fringe, parted off centre, ends dipped blue.
    hair = lambda p: mix(strands(0xe86aa6, 0xffb3d4, (70, 10, 26), 5, 0.7)(p), 0x7c8cf0, K.smooth01(1.60, 1.50, p[:, 1]) * 0.9)
    h = Field(); h.add(E, (0, 1.695, -0.018), (0.112, 0.118, 0.120))
    for s in S2: h.limb([(s * 0.098, 1.70, 0.008), (s * 0.112, 1.60, 0.012), (s * 0.098, 1.505, 0.028)], [0.036, 0.034, 0.012], blend=0.03)
    h.add(E, (0, 1.60, -0.075), (0.100, 0.105, 0.052), blend=0.03)
    h.cut(E, (0, 1.625, 0.105), (0.074, 0.076, 0.085), blend=0.008); h.cut(B, (0, 1.40, 0), (0.3, 0.095, 0.3), blend=0.01)
    h.push(lambda p: -0.0075 * np.abs(noise(p, (58, 9, 24), 3))); m.put(sculpt(h, (-0.17, 1.47, -0.17), (0.17, 1.84, 0.13), 0.0058, 5200, 1), hair, 'hair', 'head')
    for i, x in enumerate(np.linspace(-0.066, 0.066, 9)):   # the fringe
        z = f.on(x * 0.92, 1.715, 0.012); m.put(cable([(x * 0.62 + 0.008, 1.786, 0.058), (x * 0.9 + 0.004, 1.752, min(z - 0.001, 0.094)), (x, 1.705 - 0.006 * ((i * 5) % 3) - 0.10 * abs(x) * 0.6, z + 0.001)], [0.013, 0.0145, 0.003], 8, 5, flat=0.5), hair, 'hair', 'head')
    # The headset with ears that light up.
    m.put(cable([(s * x, y, 0.0) for s, x, y in ((-1, 0.128, 1.67), (-1, 0.130, 1.755), (-1, 0.080, 1.818), (0, 0, 1.834), (1, 0.080, 1.818), (1, 0.130, 1.755), (1, 0.128, 1.67))], 0.0115, 9, flat=1.5), 0xffffff, 'polymer', 'head')
    for s in S2:
        m.put(lat([(-0.018, 0), (-0.018, 0.038), (0.010, 0.042), (0.022, 0.034), (0.022, 0)], (s * 0.130, 1.662, 0.0), 'x', 24, scale=(1, 1.12), rot=(0, 0 if s > 0 else math.pi, 0)), 0xffffff, 'polymer', 'head')
        m.put(L.ring('led', (s * 0.153, 1.662, 0.0), (0.025, 0.028), 0.004, 0.005, axis='x', segments=24), 0xff6fb8, 'glow', 'head')
        for grow, z, col, fin in ((1.0, 0, 0xffffff, 'polymer'), (0.58, 0.009, 0xff6fb8, 'glow')):
            o = pan([(-0.030 * grow, 0.004), (0.030 * grow, 0.004), (0.004 * grow, 0.058 * grow + 0.004), (-0.004 * grow, 0.058 * grow + 0.004)], 0.014, (0, 0, 0), bev=0.004); L.place(o, (s * 0.074, 1.818, z), (0, 0, -s * 0.42)); m.put(o, col, fin, 'head')
    m.put(cable([(-0.140, 1.645, 0.02), (-0.125, 1.60, 0.085), (-0.058, 1.585, 0.128)], 0.0034, 6), 0xffffff, 'polymer', 'head'); m.put(ball((-0.048, 1.586, 0.129), (0.013, 0.009, 0.009), 10), black, 'rubber', 'head')
    return m


# ------------------------------------------------------------------ the Nan

def nan():
    m = model('nan')
    sage, cream, tweed, plum, silver, wool = 0x7f9a80, 0xf0e8da, 0x7a6a5c, 0x6b3f56, 0xd9dadd, 0xe39ab0
    flower = lambda p: mix(cream, 0xd0708c, np.clip(noise(p, 46, 3) * 3 - 1.25, 0, 1))
    P.trunk(m, flower, 1.0, (0.176, 0.168, 0.122), (0.156, 0.15, 0.120), fold=0.003, seed=3, tris=4200, neck=False)
    # The cardigan: ribbed, open down the front, buttoned nowhere.
    f = Field(); f.add(E, (0, 1.265, -0.002), (0.194, 0.182, 0.138)); f.add(E, (0, 1.03, 0), (0.176, 0.16, 0.136), blend=0.07); f.add(E, (0, 0.92, 0), (0.180, 0.08, 0.136), blend=0.05)
    for s in S2: f.add(E, (s * 0.172, 1.388, 0), (0.098, 0.078, 0.087), blend=0.05)
    f.push(lambda p: 0.0026 * np.sin(np.arctan2(p[..., 0], p[..., 2]) * 44)); f.push(cloth(0.004, (8, 5, 8), 5))
    f.cut(lambda p: np.where(p[..., 2] > 0, np.abs(p[..., 0]) - (0.050 + 0.030 * np.clip((1.44 - p[..., 1]) / 0.2, 0, 1)), 1.0), blend=0.006); f.cut(B, (0, 0.80, 0), (0.5, 0.10, 0.5), blend=0.006)
    m.put(sculpt(f, (-0.31, 0.88, -0.2), (0.31, 1.50, 0.2), 0.0072, 6000), sage, 'cloth', K.TRUNK)
    for s in S2:
        m.put(L.strap('band', [(s * 0.052, 1.455, 0.085), (s * 0.066, 1.38, 0.128), (s * 0.082, 1.24, 0.137), (s * 0.082, 1.05, 0.131), (s * 0.082, 0.905, 0.128)], 0.026, 0.012, None, (0, 0, 1)), TEAM, 'team', K.TRUNK)
        for i in range(4): m.put(P.disc(0.0095, 0.006, (s * 0.083, 1.30 - 0.10 * i, 0.146 - 0.002 * i), n=16), 0x6a4630, 'wood', K.TRUNK)
    arm = dict(r=(0.069, 0.063, 0.062, 0.052), seed=8, puff=0.008, wrist=0.862); K.sleeves(m, sage, **arm); H.bands(m, 1.185, 1.265, TEAM, 'team', **arm); H.cuff(m, 0.862, 0.051, TEAM, 0.034, 0.009, 'team');
    f = Field(); f.add(K.torus, (0, 1.496, -0.004), (0, 1, 0.14), 0.070, 0.030); f.add(K.torus, (0, 1.470, 0.0), (0, 1, 0.20), 0.082, 0.028, blend=0.008); f.push(lambda p: 0.0022 * np.sin(np.arctan2(p[..., 0], p[..., 2]) * 40)); f.push(cloth(0.004, 13, 6)); m.put(sculpt(f, (-0.13, 1.41, -0.13), (0.13, 1.55, 0.14), 0.0066, 2400), TEAM, 'team', 'chest')
    H.back_patch(m, 'NAN', (0.20, 0.105), 1.265, -0.152)
    for i in range(3):   # the pearls
        r_ = 0.074 + 0.011 * i
        for t in np.linspace(-1.35, 1.35, 15 + 2 * i): m.put(ball((r_ * math.sin(t), 1.452 - 0.050 * math.cos(t) - 0.012 * i * math.cos(t), 0.034 + 0.096 * math.cos(t) + 0.004 * i), 0.0062, 8), 0xf6f0e4, 'eye', 'chest')
    # Tweed skirt, tan stockings, sensible shoes.
    P.trousers(m, 0xb58f74, 1.0, (0.074, 0.060, 0.048, 0.040), bottom=0.085, fold=0.0028, seat=(0.13, 0.09, 0.10), tris=1900, seed=3)
    f = Field(); f.add(P.skirt(1.0, 0.50, 0.160, 0.200, waves=8, wave=0.009, thick=0.010, deep=1.36, seed=2)); m.put(sculpt(f, (-0.27, 0.46, -0.23), (0.27, 1.02, 0.23), 0.0082, 4600), lambda p: mix(mix(tweed, 0x5a4c42, (np.sin(p[:, 0] * 95) * np.sin(p[:, 1] * 95) > 0.25) * 0.8), 0xb98a5a, ((np.abs(np.mod(p[:, 1], 0.085) - 0.042) < 0.004) | (np.abs(np.mod(p[:, 0] + 0.02, 0.085) - 0.042) < 0.004)) * 0.6), 'cloth', hang(0.92, 0.70))
    H.shoes(m, plum, 0x3a2f2c, None, length=0.275, height=0.095)
    # The wool bag on her hip: two balls, two needles, one that ticks.
    m.put(L.strap('sling', [(0.12, 1.45, 0.055), (0.02, 1.28, 0.152), (-0.12, 1.06, 0.146), (-0.20, 0.93, 0.05)], 0.028, 0.008, None, (0, 0, 1)), 0x8a5a3a, 'leather', ['torso', 'chest'])
    f = Field(); f.add(B, (-0.218, 0.83, 0.03), (0.030, 0.075, 0.085), 0.03); f.push(cloth(0.005, 12, 7)); f.cut(B, (-0.218, 0.93, 0.03), (0.018, 0.05, 0.065)); m.put(sculpt(f, (-0.30, 0.71, -0.09), (-0.14, 0.94, 0.15), 0.0075, 1000), lambda p: mix(0xc99a5a, 0x8a5a3a, (np.sin(p[:, 1] * 120) > 0.5) * 1.0), 'cloth', 'hips')
    for q, c, r_ in (((-0.218, 0.905, 0.065), wool, 0.034), ((-0.218, 0.90, 0.005), 0x7fb0d8, 0.032)):
        o = ball(q, r_, 18); p = L.game_coords(o); d = p - q; p = q + d * (1 + 0.05 * np.sin(d @ np.array((160, 90, 60))))[:, None]; L.set_game_coords(o, p); m.put(o, c, 'cloth', 'hips')
    m.put(lat([(0, 0.0), (0, 0.020), (0.045, 0.022), (0.052, 0.010), (0.066, 0.010), (0.066, 0)], (-0.218, 0.885, -0.040), 'y', 14, rot=(-0.3, 0, 0)), 0x4a5a3a, 'steel', 'hips')
    for z in (0.045, 0.075): m.put(tub((-0.218, 0.90, z), (-0.235 + z * 0.1, 1.035, z + 0.03), 0.0032, 7), 0xc7ccd2, 'metal', 'hips'); m.put(ball((-0.235 + z * 0.1, 1.037, z + 0.03), 0.0075, 8), 0xb8455a, 'polymer', 'hips')
    K.gloves(m, 0xe2b49a, 'face', 0.96); m.put(L.ring('watch', (-0.26, 0.838, 0.012), (0.041, 0.036), 0.010, 0.004, segments=20), 0xd8b04a, 'metal', 'foreL')
    # Seventy-something and in no hurry.
    f = Face(m, 0xecc3aa, lips=0xc05a64, blush=0xe2867c, iris=0x6a94b4, brows=0xb4b2b0, jaw=-0.004, chin=-0.002, cheek=0.004, nose=(1.05, 0.98), lid=0.32, smile=0.0085, age=1.0, brow_w=0.0044, neck=0.044)
    hair = strands(0xc2c4c8, 0xf4f4f6, (60, 16, 60), 5, 0.9)
    h = Field(); h.add(E, (0, 1.708, -0.022), (0.106, 0.107, 0.112)); h.add(E, (0, 1.815, -0.055), (0.052, 0.045, 0.050), blend=0.012)
    for s in S2: h.add(E, (s * 0.085, 1.705, 0.022), (0.030, 0.050, 0.040), blend=0.02)
    h.cut(E, (0, 1.630, 0.090), (0.082, 0.112, 0.090), blend=0.010); h.cut(B, (0, 1.50, 0), (0.2, 0.105, 0.2), blend=0.012); h.push(lambda p: -0.0040 * np.abs(np.sin(np.arctan2(p[..., 0], p[..., 1] - 1.80) * 13 + 4 * noise(p, 7, 3))) * K.smooth01(0.02, 0.06, np.hypot(p[..., 0], p[..., 1] - 1.80))); m.put(sculpt(h, (-0.15, 1.57, -0.16), (0.15, 1.88, 0.12), 0.0056, 4200, 1), hair, 'hair', 'head')
    for s in S2: m.put(tub((s * 0.080, 1.875, -0.030), (-s * 0.074, 1.782, -0.075), 0.0036, 7), 0x9ac0a8 if s > 0 else 0xe0a070, 'polymer', 'head'); m.put(ball((s * 0.082, 1.877, -0.029), 0.0085, 10), 0x9ac0a8 if s > 0 else 0xe0a070, 'polymer', 'head')
    for s in S2:
        c = (s * 0.0365, 1.668, 0.113); m.put(cable([(c[0] + 0.0265 * math.cos(t), c[1] + 0.0250 * math.sin(t), c[2] - abs(c[0] + 0.0265 * math.cos(t)) ** 2 * 3.2) for t in np.linspace(0, math.tau, 21)], 0.0026, 7, 2), 0x8a3a4a, 'polymer', 'head')
        m.put(cable([(s * 0.062, 1.672, 0.100), (s * 0.090, 1.676, 0.050), (s * 0.100, 1.672, 0.0)], 0.0022, 6), 0x8a3a4a, 'polymer', 'head'); m.put(cable([(s * 0.098, 1.668, 0.01), (s * 0.112, 1.58, 0.0), (s * 0.085, 1.50, -0.055)], 0.0018, 5), 0xd8b04a, 'metal', ['head', 'chest']); m.put(ball((s * 0.107, 1.625, 0.004), 0.0062, 9), 0xf6f0e4, 'eye', 'head')
    m.put(cable([(-0.011, 1.672, 0.1135), (0, 1.677, 0.118), (0.011, 1.672, 0.1135)], 0.0024, 6), 0x8a3a4a, 'polymer', 'head')
    return m


# ------------------------------------------------------------------ the Nine-to-Five

def office():
    m = model('office')
    shirt, char, brown, skin = 0xc4d6ea, 0x3a3f49, 0x5a3a26, 0x9a6644
    pin = lambda p: mix(shirt, 0x9ab4d4, (np.sin(np.arctan2(p[:, 0], p[:, 2]) * 60) > 0.75) * 0.6)
    P.trunk(m, pin, 1.0, (0.180, 0.172, 0.122), (0.163, 0.152, 0.120), fold=0.0055, seed=12, tris=4200, neck=False, bottom=0.945)
    f = Field(); f.add(E, (0, 1.265, 0), (0.189, 0.180, 0.1315)); f.add(E, (0, 1.04, 0), (0.1745, 0.152, 0.1315), blend=0.07)
    for s in S2: f.add(E, (s * 0.135, 1.395, 0), (0.070, 0.056, 0.074), blend=0.05)
    f.push(cloth(0.0055, (9, 6, 9), 12)); f.push(lambda p: 0.0012 * np.sin(np.arctan2(p[..., 0], p[..., 2]) * 60)); f.cut(lambda p: np.where(p[..., 2] > 0, np.abs(p[..., 0]) - 0.42 * np.clip(p[..., 1] - 1.275, -0.05, 1), 1.0), blend=0.004); f.cut(B, (0, 0.868, 0), (0.5, 0.10, 0.5), blend=0.004); m.put(sculpt(f, (-0.24, 0.95, -0.17), (0.24, 1.48, 0.17), 0.0072, 4200), TEAM, 'teamlight', K.TRUNK)
    f = Field(); f.add(E, (0, 1.04, 0), (0.181, 0.152, 0.1375)); f.add(E, (0, 0.95, 0), (0.181, 0.08, 0.1375), blend=0.03); f.cut(lambda p: 1.012 - p[..., 1], blend=0.003); f.cut(lambda p: p[..., 1] - 0.965, blend=0.003); m.put(sculpt(f, (-0.2, 0.95, -0.16), (0.2, 1.03, 0.16), 0.0065, 1200), TEAM, 'team', K.TRUNK)
    # Sleeves shoved past the elbow, forearms bare.
    P.arms(m, skin, (0.050, 0.046, 0.041, 0.043, 0.033), 'face', rough=0.0)
    arm = dict(r=(0.066, 0.062, 0.060, 0.056), seed=9, wrist=0.985); K.sleeves(m, pin, **arm); H.bands(m, 1.19, 1.26, TEAM, 'team', **arm); H.cuff(m, 0.995, 0.060, shirt, 0.034, 0.010, z=0.0)
    for s in S2:
        o = K.refine(hull([(s * 0.010, 1.478, 0.092), (s * 0.052, 1.492, 0.086), (s * 0.060, 1.428, 0.112), (s * 0.078, 1.470, 0.075), (s * 0.010, 1.478, 0.100), (s * 0.052, 1.492, 0.094), (s * 0.060, 1.428, 0.120)], 0.003), 0.05); m.put(o, 0xdfe9f4, 'cloth', 'chest')
        m.put(L.strap('collar', [(s * 0.046, 1.480, 0.080), (s * 0.070, 1.486, 0.02), (s * 0.056, 1.490, -0.050), (0, 1.492, -0.074)], 0.036, 0.007, None, (s, 0, 0)), 0xdfe9f4, 'cloth', 'chest')
    # The tie, at half past five.
    m.put(hull([(-0.020, 1.445, 0.112), (0.020, 1.445, 0.112), (-0.013, 1.408, 0.122), (0.013, 1.408, 0.122), (-0.018, 1.445, 0.128), (0.018, 1.445, 0.128), (-0.012, 1.408, 0.138), (0.012, 1.408, 0.138)], 0.004), 0xc8922c, 'cloth', 'chest')
    out = [(-0.013, 1.412), (0.013, 1.412), (0.024, 1.28), (0.036, 1.02), (0.002, 0.965), (-0.034, 1.02), (-0.022, 1.28)]; o = K.refine(pan(out[::-1], 0.008, (0, 0, 0.143), bev=0.002), 0.03); p = L.game_coords(o); p[:, 0] += 0.018 * np.sin((1.41 - p[:, 1]) * 6); p[:, 2] += 0.004 * np.sin(p[:, 1] * 30); L.set_game_coords(o, p); m.put(o, lambda p: mix(0xc8922c, 0x6a4a1c, (np.sin((p[:, 1] + p[:, 0]) * 150) > 0.4) * 1.0), 'cloth', ['torso', 'chest'])
    # Lanyard and badge, a pocket with two pens, a sticky note nobody told him about.
    for s in S2: m.put(L.strap('lanyard', [(s * 0.070, 1.472, 0.045), (s * 0.072, 1.40, 0.128), (s * 0.045, 1.26, 0.146), (s * 0.006, 1.145, 0.147)], 0.011, 0.003, None, (0, 0, 1)), 0x22262c, 'cloth', ['torso', 'chest'])
    m.put(bx((0.066, 0.090, 0.004), (0.0, 1.092, 0.156), rot=(0, 0, 0.07), bev=0.002), 0xf6f6f2, 'polymer', 'torso'); m.put(bx((0.066, 0.022, 0.005), (-0.002, 1.126, 0.1565), rot=(0, 0, 0.07), bev=0.001), 0xe0a030, 'polymer', 'torso'); m.put(K.text('VISITOR', 0.0135, 0.002, (0.001, 1.067, 0.1585), (0, 0, 0.07)), 0x22262c, 'cloth', 'torso'); m.put(P.disc(0.013, 0.002, (0.001, 1.095, 0.1585), n=16), skin, 'cloth', 'torso')
    P.trousers(m, char, 1.0, (0.088, 0.080, 0.066, 0.064), bottom=0.075, fold=0.005, seed=16); m.put(L.ring('belt', (0, 0.955, 0), (0.160, 0.120), 0.034, 0.008, segments=36), brown, 'leather', 'hips'); m.put(bx((0.044, 0.034, 0.008), (0, 0.955, 0.128), bev=0.004), 0xc8a85a, 'metal', 'hips')
    K.boots(m, brown, sole=0x1a1614, height=0.11, length=0.292, width=0.050, toe=0.040)
    # The laptop, worn as a back plate, stickers and all.
    m.put(bx((0.30, 0.225, 0.022), (0, 1.245, -0.168), rot=(0.05, 0, 0), bev=0.009, seg=3), 0xaab0b6, 'paint', 'chest'); m.put(bx((0.31, 0.030, 0.026), (0, 1.13, -0.166), rot=(0.05, 0, 0), bev=0.008), 0x2b2d31, 'polymer', 'chest')
    m.put(K.refine(bx((0.20, 0.105, 0.004), (0, 1.262, -0.182), rot=(0.05, 0, 0), bev=0.002), 0.05), TEAM, 'team', 'chest'); m.put(K.text('PER MY LAST', 0.024, 0.003, (0, 1.281, -0.1855), (-0.05, math.pi, 0)), 0x22262c, 'cloth', 'chest'); m.put(K.text('EMAIL', 0.034, 0.003, (0, 1.245, -0.184), (-0.05, math.pi, 0)), 0x22262c, 'cloth', 'chest'); m.put(bx((0.052, 0.052, 0.003), (-0.112, 1.325, -0.183), rot=(0.05, 0, 0.12), bev=0), 0xf6e25a, 'cloth', 'chest')
    for s in S2: m.put(L.strap('strap', [(s * 0.115, 1.35, -0.160), (s * 0.115, 1.455, -0.095), (s * 0.118, 1.475, -0.01), (s * 0.122, 1.43, 0.085), (s * 0.142, 1.26, 0.120), (s * 0.182, 1.12, 0.03), (s * 0.125, 1.12, -0.155)], 0.036, 0.010, None, (0, 0.3, 1)), 0x2b2d31, 'cloth', 'chest')
    K.gloves(m, skin, 'face'); m.put(L.ring('watch', (-0.26, 0.850, 0.012), (0.043, 0.038), 0.020, 0.004, segments=22), 0x22252a, 'rubber', 'foreL'); m.put(bx((0.008, 0.034, 0.030), (-0.305, 0.850, 0.012), bev=0.004), 0x15161a, 'eye', 'foreL')
    f = Face(m, skin, lips=0x8a4c44, blush=0x9a5040, iris=0x2a1a10, brows=0x17120f, jaw=0.003, nose=(1.18, 1.10), brow=0.002, lid=0.40, smile=-0.001, age=0.25, brow_w=0.0080, shadow=0x6a4434)
    f.beard(0x1c1613, 0.011, 0.012)
    h = Field(); h.add(E, (0, 1.708, -0.018), (0.103, 0.104, 0.113)); h.limb([(0.055, 1.768, 0.055), (0.0, 1.800, 0.072), (-0.062, 1.778, 0.050)], [0.022, 0.034, 0.026], blend=0.03)
    h.cut(E, (0, 1.622, 0.105), (0.080, 0.110, 0.090), blend=0.008); h.cut(B, (0, 1.50, 0), (0.2, 0.100, 0.2), blend=0.012); h.cut(R, (0.060, 1.83, 0.09), (0.052, 1.835, -0.05), 0.006, 0.005, blend=0.008); h.push(lambda p: -0.0070 * np.abs(noise(p, (26, 40, 62), 3))); m.put(sculpt(h, (-0.14, 1.57, -0.15), (0.14, 1.86, 0.13), 0.0056, 3600, 1), strands(0x15110f, 0x4a3c34, (30, 40, 80), 4, 0.6), 'hair', 'head')
    m.put(lat([(0, 0), (0, 0.010), (0.012, 0.011), (0.014, 0)], (0.104, 1.655, 0.006), 'x', 14), 0xf4f4f4, 'polymer', 'head'); m.put(tub((0.110, 1.650, 0.012), (0.110, 1.622, 0.022), 0.0036, 7), 0xf4f4f4, 'polymer', 'head')
    return m


# ------------------------------------------------------------------ the Free Runner

def runner():
    m = model('runner')
    teal, navy, coral, white, skin, carbon = 0x2aa79c, 0x1d2a3a, 0xf08a4a, 0xeef0ee, 0x6e432c, 0x24262a
    f = Field(); f.add(E, (0, 1.258, 0), (0.183, 0.175, 0.124)); f.add(E, (0, 1.05, 0), (0.158, 0.15, 0.116), blend=0.06); f.add(E, (0, 0.945, 0), (0.160, 0.06, 0.118), blend=0.04); f.add(R, (0, 1.43, -0.008), (0, 1.535, -0.004), 0.080, 0.070, blend=0.03)
    for s in S2: f.add(E, (s * 0.160, 1.385, 0), (0.084, 0.064, 0.070), blend=0.05)
    f.push(cloth(0.0062, (9, 7, 9), 41)); f.cut(E, (0, 1.565, 0.0), (0.060, 0.06, 0.060)); f.cut(B, (0, 0.80, 0), (0.5, 0.10, 0.5), blend=0.006)
    o = sculpt(f, (-0.30, 0.88, -0.2), (0.30, 1.56, 0.2), 0.0078, 4600); K.slice_(o, [((0, 1.33, 0), (0.35, 1, 0)), ((0, 1.33, 0), (-0.35, 1, 0)), ((0, 1.225, 0), (0.35, 1, 0)), ((0, 1.225, 0), (-0.35, 1, 0))])
    def jacket(p): y = p[:, 1] + 0.35 * np.abs(p[:, 0]); return np.where((y > 1.33)[:, None], K.rgb(teal), np.where((y > 1.225)[:, None], K.rgb(white), K.rgb(teal)))
    m.put(o, jacket, 'cloth', K.TRUNK, crisp=True)
    m.put(L.strap('zip', [(0, 1.515, 0.070), (0, 1.44, 0.098), (0, 1.30, 0.125), (0, 1.10, 0.121), (0, 0.92, 0.120)], 0.012, 0.006, None, (0, 0, 1)), navy, 'polymer', K.TRUNK)
    arm = dict(r=(0.065, 0.058, 0.056, 0.044), seed=42, puff=0.007, wrist=0.865); K.sleeves(m, teal, **arm); H.bands(m, 1.18, 1.27, TEAM, 'team', **arm); H.bands(m, 1.150, 1.172, white, **arm); H.bands(m, 0.925, 0.947, coral, **arm); H.cuff(m, 0.862, 0.045, navy, 0.024, 0.006)
    # Chest rig and a flat pack: the team's colour where it is seen most.
    m.put(K.refine(hull([(s * x, y, z) for s in S2 for x, y, z in ((0.075, 1.36, 0.120), (0.085, 1.21, 0.128), (0.070, 1.36, 0.140), (0.080, 1.21, 0.150))], 0.010), 0.05), TEAM, 'team', 'chest'); m.put(bx((0.11, 0.05, 0.016), (0, 1.245, 0.154), bev=0.007), navy, 'cloth', 'chest')
    m.put(K.refine(hull([(s * x, y, z) for s in S2 for x, y, z in ((0.095, 1.40, -0.125), (0.115, 1.12, -0.125), (0.075, 1.37, -0.178), (0.095, 1.14, -0.190))], 0.018, 3), 0.05), TEAM, 'team', 'chest'); m.put(K.text('RUN', 0.056, 0.004, (0, 1.27, -0.188), (0.06, math.pi, 0)), 0x22262c, 'cloth', 'chest')
    for s in S2: m.put(L.strap('strap', [(s * 0.080, 1.40, -0.135), (s * 0.098, 1.462, -0.05), (s * 0.098, 1.458, 0.03), (s * 0.070, 1.36, 0.130)], 0.034, 0.010, None, (0, 1, 0)), navy, 'cloth', 'chest'); m.put(L.strap('side', [(s * 0.078, 1.24, 0.140), (s * 0.165, 1.22, 0.075), (s * 0.172, 1.20, -0.03), (s * 0.095, 1.18, -0.155)], 0.030, 0.008, None, (s, 0, 0)), navy, 'cloth', 'chest')
    # Tights, shorts over them; below the left knee a carbon blade.
    f = Field(); f.add(E, (0, 0.915, 0), (0.142, 0.10, 0.110)); f.limb([(0.098, 0.86, 0), (0.13, 0.63, 0.012), (0.13, 0.42, 0.012), (0.13, 0.12, -0.004)], [0.082, 0.068, 0.054, 0.042], blend=0.035); f.limb([(-0.098, 0.86, 0), (-0.13, 0.63, 0.012), (-0.13, 0.41, 0.012)], [0.082, 0.068, 0.056], blend=0.035); f.add(E, (0.13, 0.30, -0.022), (0.052, 0.09, 0.052), blend=0.03); f.cut(B, (0.13, 0.0, 0), (0.1, 0.10, 0.2)); f.cut(B, (-0.13, 0.27, 0), (0.1, 0.10, 0.2))
    m.put(sculpt(f, (-0.24, 0.08, -0.17), (0.24, 1.03, 0.17), 0.0075, 2800), lambda p: mix(navy, teal, (np.abs(np.abs(p[:, 0]) - 0.17 - 0.05 * (p[:, 1] - 0.5)) < 0.009) * (p[:, 1] < 0.72) * (np.abs(p[:, 2]) < 0.05) * 1.0), 'cloth', K.LEGS)
    f = Field(); f.add(E, (0, 0.90, 0), (0.156, 0.085, 0.120))
    for s in S2: f.limb([(s * 0.092, 0.86, 0), (s * 0.130, 0.72, 0.004)], [0.090, 0.095], blend=0.03)
    f.cut(B, (0, 0.61, 0), (0.5, 0.10, 0.5), blend=0.006); f.push(cloth(0.005, 12, 5)); m.put(sculpt(f, (-0.27, 0.69, -0.16), (0.27, 0.99, 0.16), 0.0078, 1700), lambda p: mix(0x2c3f56, coral, (np.abs(p[:, 0]) > 0.198) * 1.0), 'cloth', ['hips', 'thighL', 'thighR'])
    x = -0.13; m.put(lat([(0.215, 0.0), (0.215, 0.030), (0.25, 0.044), (0.34, 0.058), (0.43, 0.066), (0.445, 0.062)], (x, 0, 0.004), 'y', 26), lambda p: mix(carbon, coral, (np.abs(p[:, 1] - 0.405) < 0.013) * 1.0), 'polymer', 'shinL'); m.put(tub((x, 0.17, -0.012), (x, 0.235, -0.004), 0.017, 12), 0xb8bec6, 'metal', 'shinL')
    path = K.catmull([(x, 0.255, -0.046), (x, 0.185, -0.055), (x, 0.105, -0.068), (x, 0.045, -0.040), (x, 0.013, 0.030), (x, 0.010, 0.110), (x, 0.028, 0.150)], 5); n = len(path); verts, faces = [], []
    for i, q in enumerate(path):
        t = path[min(i + 1, n - 1)] - path[max(i - 1, 0)]; t /= np.linalg.norm(t); up = np.array((0, -t[2], t[1])) * 0.0068; w = 0.030 + 0.010 * i / n
        for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)): verts.append(tuple(q + (a * w, 0, 0) + b * up))
    for i in range(n - 1):
        for k in range(4): a, b = 4 * i + k, 4 * i + (k + 1) % 4; faces.append([a, b, b + 4, a + 4])
    faces += [[3, 2, 1, 0], [4 * n - 4, 4 * n - 3, 4 * n - 2, 4 * n - 1]]; o = L.obj_from('blade', verts, faces); K.bmesh_fix(o) if hasattr(K, 'bmesh_fix') else None; m.put(o, carbon, 'polymer', 'shinL'); m.put(bx((0.064, 0.012, 0.14), (x, 0.002, 0.075), bev=0.003), coral, 'rubber', 'shinL')
    m.put(L.ring('blade-tape', (x, 0.225, -0.030), (0.040, 0.036), 0.018, 0.005, segments=22), coral, 'cloth', 'shinL')
    H.shoes(m, coral, white, white, sides=(1,), chunky=0.008); m.put(tub((0.13, 0.07, -0.014), (0.13, 0.165, -0.010), 0.044, 16), white, 'cloth', 'footR')
    K.gloves(m, skin, 'face', 0.96)
    for s in S2: m.put(L.ring('wrap', (s * 0.26, 0.800, 0.018), (0.041, 0.034), 0.052, 0.006, segments=22), navy, 'cloth', f'fore{side(s)}')
    f = Face(m, skin, lips=0x8a3e40, blush=0x8a4430, iris=0x24140c, brows=0x120c0a, jaw=-0.004, chin=-0.002, nose=(0.92, 1.22), brow=-0.002, lid=0.16, smile=0.010, full=1.45, brow_w=0.0052, liner=0x120c0a, neck=0.042)
    # Curls: up through the headband, a halo of small ones at the edges.
    tight = lambda p: -0.013 * np.abs(noise(p, 42, 3)) - 0.007 * np.abs(noise(p, 90, 5)); hair = lambda p: mix(0x17100d, 0x5a3420, np.clip(noise(p, 40, 8), 0, 1) * 0.6)
    h = Field(); h.add(E, (0, 1.700, -0.020), (0.099, 0.102, 0.108)); h.cut(E, (0, 1.635, 0.095), (0.086, 0.120, 0.092), blend=0.008); h.cut(B, (0, 1.50, 0), (0.2, 0.110, 0.2), blend=0.012); h.push(lambda p: -0.004 * np.abs(noise(p, (60, 60, 60), 3))); m.put(sculpt(h, (-0.13, 1.59, -0.15), (0.13, 1.83, 0.1), 0.0056, 1800, 1), hair, 'hair', 'head')
    h = Field(); h.add(E, (0, 1.836, -0.045), (0.112, 0.088, 0.105)); h.add(E, (0, 1.775, -0.095), (0.088, 0.070, 0.070), blend=0.03); h.push(tight); m.put(sculpt(h, (-0.15, 1.68, -0.20), (0.15, 1.95, 0.09), 0.0066, 5200, 1), hair, 'fur', 'head')
    m.put(L.ring('headband', (0, 1.752, -0.014), (0.093, 0.103), 0.036, 0.007, segments=36, rot=(-0.24, 0, 0)), TEAM, 'team', 'head')
    for s in S2: m.put(cable([(s * 0.104 + 0.012 * math.cos(t), 1.618 + 0.012 * math.sin(t), 0.004) for t in np.linspace(0, math.tau, 13)], 0.0022, 6, 2), 0xe0b84a, 'metal', 'head')
    return m


# ------------------------------------------------------------------ the Punk

def punk():
    m = model('punk')
    denim, black, green, yellow, bone_, skin = 0x3a4452, 0x1c1c20, 0x62d84a, 0xd8b22c, 0xe6e2d6, 0xe9c2a6
    P.trunk(m, 0x2a2a2e, 1.0, (0.174, 0.168, 0.114), (0.146, 0.15, 0.106), fold=0.004, seed=21, neck=False)
    m.put(L.ring('neckline', (0, 1.452, -0.004), (0.078, 0.074), 0.016, 0.007, segments=28), black, 'cloth', 'chest')
    band = lambda p: np.where((np.mod(p[:, 1], 0.076) < 0.038)[:, None], K.rgb(TEAM), K.rgb(0x101012))
    K.sleeves(m, band, (0.062, 0.054, 0.050, 0.041), finish='teamlight', seed=22, wrist=0.858, tris=2600, cuts=[((0, 0.038 * i, 0), (0, 1, 0)) for i in range(22, 40)])
    # The vest: sleeveless, collar up, more metal than cloth.
    f = Field(); f.add(E, (0, 1.262, -0.002), (0.188, 0.180, 0.132)); f.add(E, (0, 1.05, 0), (0.166, 0.14, 0.124), blend=0.06)
    for s in S2: f.add(E, (s * 0.150, 1.392, 0), (0.078, 0.058, 0.072), blend=0.05)
    f.push(cloth(0.004, (8, 6, 8), 25)); f.cut(lambda p: np.where(p[..., 2] > 0, np.abs(p[..., 0]) - (0.034 + 0.05 * np.clip((p[..., 1] - 1.22) / 0.2, 0, 1)), 1.0), blend=0.004); f.cut(B, (0, 0.86, 0), (0.5, 0.10, 0.5), blend=0.003); m.put(sculpt(f, (-0.25, 0.94, -0.18), (0.25, 1.49, 0.18), 0.0074, 4000), lambda p: mix(denim, 0x6a7888, np.clip(fbm(p, 16, 3, 5) * 1.2, 0, 1) * 0.7), 'cloth', K.TRUNK)
    for s in S2:
        d = side(s); m.put(K.refine(hull([(s * 0.040, 1.40, 0.128), (s * 0.095, 1.475, 0.070), (s * 0.140, 1.420, 0.092), (s * 0.110, 1.345, 0.132), (s * 0.040, 1.40, 0.140), (s * 0.095, 1.490, 0.076), (s * 0.140, 1.428, 0.104), (s * 0.110, 1.345, 0.144)], 0.004), 0.05), denim, 'cloth', 'chest')
        for i in range(4):
            for k in range(2): a = (s * (0.110 + 0.030 * i), 1.462 - 0.006 * i * i + 0.0 * k, -0.030 + 0.045 * k); m.put(P.spike(a, (a[0] + s * 0.004 * i, a[1] + 0.034, a[2]), 0.0095, sides=8), 0xd2d6da, 'metal', 'chest')
        for i in range(6): m.put(ball((s * (0.043 + 0.0), 1.14 + 0.030 * i, 0.129), (0.0062, 0.0062, 0.0045), 8), 0xd2d6da, 'metal', K.TRUNK)
        m.put(L.ring('stud-cuff', (s * 0.26, 0.872, 0.010), (0.047, 0.045), 0.034, 0.006, segments=22), black, 'leather', f'fore{d}'); [m.put(P.spike((s * 0.26 + 0.050 * math.cos(t), 0.872, 0.010 + 0.049 * math.sin(t)), (s * 0.26 + 0.068 * math.cos(t), 0.872, 0.010 + 0.067 * math.sin(t)), 0.0065, sides=6), 0xd2d6da, 'metal', f'fore{d}') for t in np.linspace(0, math.tau, 9)[:-1]]
    m.put(K.refine(bx((0.27, 0.165, 0.010), (0, 1.262, -0.146), rot=(0.05, 0, 0), bev=0.003), 0.05), TEAM, 'team', 'chest'); m.put(K.text('GG EZ', 0.082, 0.005, (0, 1.262, -0.1525), (-0.05, math.pi, 0.06)), 0x17181b, 'cloth', 'chest')
    m.put(K.refine(bx((0.080, 0.075, 0.008), (0.112, 1.272, 0.128), rot=(-0.05, 0.42, 0.08), bev=0.002), 0.04), TEAM, 'team', 'chest'); m.put(K.text('NO', 0.040, 0.004, (0.114, 1.272, 0.1335), (-0.05, 0.42, 0.08)), 0x17181b, 'cloth', 'chest')
    for q, c in (((-0.092, 1.30, 0.137), 0xf0d030), ((-0.118, 1.262, 0.124), 0xf4f4f0), ((-0.082, 1.238, 0.137), 0x46c8e0)): m.put(P.disc(0.0155, 0.006, q, (0, -0.35, 0), n=20), c, 'polymer', 'chest')
    # Yellow tartan with zips, a chain, a bandana round the thigh.
    def tartan(p):
        a, b = np.mod(p[:, 0] + 0.3 * p[:, 2] + 1, 0.070), np.mod(p[:, 1], 0.070); c = mix(yellow, 0x2a2620, (a < 0.024) * 0.52 + (b < 0.024) * 0.42); return mix(c, 0xf2ead0, ((np.abs(a - 0.047) < 0.0035) | (np.abs(b - 0.047) < 0.0035)) * 0.9)
    edges = (0.0, 0.024, 0.0435, 0.0505); cuts = [((0, 0.070 * i + e, 0), (0, 1, 0)) for i in range(3, 15) for e in edges] + [((0.070 * i + e - 1, 0, 0), (1, 0, 0.3)) for i in range(11, 18) for e in edges]
    P.trousers(m, tartan, 1.0, (0.084, 0.070, 0.054, 0.052), bottom=0.24, fold=0.0035, tris=2000, seed=26, cuts=cuts)
    m.put(L.ring('belt', (0, 0.960, 0), (0.150, 0.114), 0.040, 0.010, segments=36), black, 'leather', 'hips'); [m.put(bx((0.014, 0.014, 0.008), (0.156 * math.sin(t), 0.960, 0.120 * math.cos(t)), rot=(0, t, math.pi / 4), bev=0.004), 0xd2d6da, 'metal', 'hips') for t in np.linspace(0, math.tau, 25)[:-1]]
    P.chainlinks(m, [(0.110, 0.945, 0.110), (0.185, 0.80, 0.105), (0.215, 0.80, 0.0), (0.150, 0.945, -0.075)], 0xc6ccd2, 'hips', 0.013, 'metal'); m.put(L.ring('bandana', (-0.13, 0.690, 0.008), (0.083, 0.083), 0.050, 0.009, segments=26), TEAM, 'team', 'thighL'); m.put(K.refine(hull([(-0.215, 0.70, 0.01), (-0.222, 0.70, 0.02), (-0.232, 0.60, 0.035), (-0.226, 0.60, -0.005), (-0.220, 0.69, -0.005)], 0.003), 0.04), TEAM, 'team', 'thighL')
    for s, d in ((-1, 'L'), (1, 'R')):
        x = s * 0.13; m.put(lat([(0.09, 0.054), (0.18, 0.056), (0.28, 0.063), (0.335, 0.066), (0.345, 0.060)], (x, 0, -0.006), 'y', 24), black, 'leather', f'shin{d}')
        for i in range(6): y = 0.13 + 0.032 * i; m.put(cable([(x - 0.022, y, 0.050), (x, y + 0.006, 0.0585 + 0.001 * i), (x + 0.022, y, 0.050)], 0.0036, 5, 3), yellow, 'cloth', f'shin{d}')
    K.boots(m, black, sole=0x2a2a2c, height=0.14, length=0.30, width=0.058, toe=0.060); [m.put(L.ring('welt', (s * 0.13, 0.036, 0.052), (0.066, 0.158), 0.006, 0.004, segments=30), yellow, 'cloth', f'foot{side(s)}') for s in S2]
    K.gloves(m, skin, 'face', 0.97)
    for s in S2: m.put(L.ring('mitt', (s * 0.26, 0.800, 0.018), (0.042, 0.035), 0.055, 0.006, segments=22), black, 'leather', f'fore{side(s)}')
    f = Face(m, skin, lips=0x3a2430, blush=0xd89080, iris=0x4aa07a, brows=0x2c2420, jaw=0.001, nose=(0.98, 0.92), brow=0.0, lid=0.34, smile=0.004, full=1.1, brow_w=0.0062, brow_tilt=0.14, liner=0x0c0a0c, shadow=0x5a4450, scalp=0x3e342e, neck=0.045)
    # The mohawk: fourteen blades from the brow to the nape.
    fin = lambda p: mix(mix(green, 0xd8f05a, np.clip(noise(p, (60, 12, 60), 5), 0, 1) * 0.7), 0x1c3a1c, K.smooth01(0.045, 0.0, np.hypot(p[:, 1] - 1.692, p[:, 2] + 0.012) - 0.100) * 0.85)
    for i, t in enumerate(np.linspace(-0.62, 2.05, 17)):
        d = np.array((0, math.cos(t), -math.sin(t))); base = np.array((0, 1.692, -0.012)) + d * (0.100, 0.100, 0.096); tall = 0.128 * (0.55 + 0.45 * math.sin(math.pi * np.clip((t + 1.1) / 3.4, 0, 1))) * (1.0 if i % 2 else 0.88); tip = base + d * tall + (0, 0.010, -0.022)
        o = cable([tuple(base - d * 0.012), tuple(base + d * tall * 0.45 + (0.003 * (-1) ** i, 0, 0)), tuple(tip)], [0.020, 0.020, 0.003], 10, 5); p = L.game_coords(o); p[:, 0] *= 0.62; L.set_game_coords(o, p); m.put(o, fin, 'hair', 'head')
    m.put(cable([(0.0075 * math.cos(t), 1.6315 + 0.0075 * math.sin(t), 0.1185) for t in np.linspace(-3.9, 0.76, 11)], 0.0016, 6, 2), 0xe4e8ec, 'metal', 'head'); m.put(ball((0.052, 1.7125, f.on(0.052, 1.7125, 0.002)), 0.0032, 8), 0xe4e8ec, 'metal', 'head'); m.put(ball((0.050, 1.7005, f.on(0.050, 1.7005, 0.002)), 0.0032, 8), 0xe4e8ec, 'metal', 'head')
    for s in S2: [m.put(ball((s * 0.108, 1.625 + 0.014 * k, 0.004 - 0.003 * k), 0.0036, 8), 0xe4e8ec, 'metal', 'head') for k in range(3)]
    m.put(L.ring('choker', (0, 1.520, -0.018), (0.050, 0.052), 0.018, 0.004, segments=26), black, 'leather', ['head', 'chest']); m.put(cable([(0.008 * math.cos(t), 1.508 + 0.008 * math.sin(t), 0.041) for t in np.linspace(0, math.tau, 11)], 0.0018, 6, 2), 0xe4e8ec, 'metal', 'chest')
    return m


# ------------------------------------------------------------------ the Cowboy

def cowboy():
    m = model('cowboy')
    shirt, hide, chap, jean, felt, brass, skin = 0x7f9ab8, 0x6a4026, 0x8a5a34, 0x33486a, 0x7a5638, 0xd0a040, 0xc48c68
    P.trunk(m, TEAM, 1.0, (0.182, 0.172, 0.120), (0.160, 0.152, 0.116), fold=0.005, seed=52, neck=False, finish='teamlight'); arm = dict(r=(0.066, 0.059, 0.055, 0.046), seed=53, wrist=0.858); K.sleeves(m, TEAM, finish='teamlight', **arm); H.bands(m, 1.19, 1.265, TEAM, 'team', **arm); H.cuff(m, 0.865, 0.048, TEAM, 0.040, 0.006, 'team')
    f = Field(); f.add(E, (0, 1.260, -0.002), (0.195, 0.182, 0.136)); f.add(E, (0, 1.04, 0), (0.176, 0.14, 0.130), blend=0.06)
    for s in S2: f.add(E, (s * 0.145, 1.398, 0), (0.076, 0.056, 0.074), blend=0.05)
    f.push(cloth(0.003, (8, 6, 8), 55)); f.cut(lambda p: np.where(p[..., 2] > 0, np.abs(p[..., 0]) - (0.040 + 0.048 * np.clip((p[..., 1] - 1.16) / 0.24, 0, 1) + 0.05 * np.clip((1.02 - p[..., 1]) / 0.08, 0, 1)), 1.0), blend=0.004); f.cut(B, (0, 0.85, 0), (0.5, 0.10, 0.5), blend=0.004); m.put(sculpt(f, (-0.25, 0.93, -0.18), (0.25, 1.49, 0.18), 0.0074, 4200), lambda p: mix(hide, 0x8f6040, np.clip(fbm(p, 11, 3, 6) * 1.3, 0, 1) * 0.8), 'leather', K.TRUNK)
    H.back_patch(m, '', (0.23, 0.125), 1.265, -0.155); star = [(math.sin(math.pi * k / 5) * (0.050 if k % 2 == 0 else 0.021), math.cos(math.pi * k / 5) * (0.050 if k % 2 == 0 else 0.021)) for k in range(10)]
    m.put(pan(star[::-1], 0.006, (0, 1.265, -0.163), (0.06, 0, 0), bev=0.001), 0xf0ead8, 'cloth', 'chest'); m.put(pan([(x * 0.62, y * 0.62) for x, y in star[::-1]], 0.007, (0.112, 1.285, 0.135), (0, 0.42, 0), bev=0.001), brass, 'metal', 'chest'); m.put(cable([(0.112 + 0.034 * math.cos(t) * 0.92, 1.285 + 0.034 * math.sin(t), 0.1345 - 0.034 * math.cos(t) * 0.40) for t in np.linspace(0, math.tau, 19)], 0.0028, 6, 2), brass, 'metal', 'chest')
    for s in S2: m.put(K.refine(bx((0.070, 0.012, 0.010), (s * 0.105, 1.115, 0.118), rot=(0, s * 0.42, 0), bev=0.003), 0.04), 0x4a2c1a, 'leather', 'torso')
    m.put(cable([(0.042, 1.13, 0.134), (0.075, 1.075, 0.142), (0.115, 1.105, 0.128)], 0.0026, 6), brass, 'metal', 'torso')
    # The neckerchief and sleeve bands carry the team.
    f = Field(); f.add(K.torus, (0, 1.478, 0.0), (0, 1, 0.16), 0.074, 0.024); f.add(lambda p: np.maximum.reduce([np.abs(p[..., 2] - 0.128 - 0.22 * (1.42 - p[..., 1])) - 0.008, p[..., 1] - 1.47, 1.315 - p[..., 1] + 1.25 * np.abs(p[..., 0])]) * 0.65, blend=0.014); f.push(cloth(0.0045, 13, 6)); m.put(sculpt(f, (-0.16, 1.29, -0.12), (0.16, 1.53, 0.19), 0.0068, 2200), TEAM, 'team', 'chest');
    # Jeans, chaps over them, gun belt.
    P.trousers(m, lambda p: mix(jean, 0x6f88ac, np.clip(fbm(p, 12, 3, 8) + 0.15, 0, 1) * 0.7), 1.0, (0.086, 0.076, 0.064, 0.066), bottom=0.10, fold=0.005, seed=56)
    for s, d in ((-1, 'L'), (1, 'R')):
        x = s * 0.13; f = Field(); f.limb([(s * 0.105, 0.83, 0), (x, 0.63, 0.012), (x, 0.42, 0.012), (x + s * 0.004, 0.14, 0.0)], [0.099, 0.089, 0.078, 0.086], blend=0.03); f.limb([(s * 0.105, 0.83, 0), (x, 0.63, 0.012), (x, 0.42, 0.012), (x, 0.10, 0.0)], [0.099, 0.089, 0.078, 0.086], blend=0.03) if False else None
        f.push(cloth(0.004, (9, 6, 9), 57 + s)); f.cut(lambda p, s=s: s * p[..., 0] - 0.075 + 0.0 * p[..., 1], blend=0.004); f.cut(B, (0, 0.04, 0), (0.5, 0.10, 0.5), blend=0.004); f.cut(lambda p: 0.80 - p[..., 1] + 0.5 * (np.abs(p[..., 0]) - 0.15), blend=0.004); m.put(sculpt(f, (min(x - s * 0.08, x + s * 0.13), 0.12, -0.12), (max(x - s * 0.08, x + s * 0.13), 0.90, 0.13), 0.0076, 1900), lambda p: mix(chap, 0x5e3a20, np.clip(fbm(p, 10, 3, 9) + 0.1, 0, 1) * 0.8), 'leather', ['hips', f'thigh{d}', f'shin{d}'])
        for i in range(17):
            y = 0.78 - 0.037 * i; e = x + s * (0.086 if y > 0.5 else 0.078 + 0.006 * (y < 0.25)); m.put(pan([(0, 0.012), (s * 0.030, -0.030), (s * 0.026, -0.042), (0, -0.012)][::-s], 0.005, (e, y, 0.004), bev=0), 0x74482a, 'leather', f'thigh{d}' if y > 0.44 else f'shin{d}')
    K.boots(m, 0x4a2a18, sole=0x2a1a10, height=0.15, length=0.30, width=0.047, toe=0.040)
    for s, d in ((-1, 'L'), (1, 'R')): m.put(L.strap('spur', [(s * 0.13 - 0.05, 0.085, 0.01), (s * 0.13 - 0.04, 0.082, -0.05), (s * 0.13, 0.080, -0.078), (s * 0.13 + 0.04, 0.082, -0.05), (s * 0.13 + 0.05, 0.085, 0.01)], 0.012, 0.005, None, (0, 0, -1)), brass, 'metal', f'foot{d}'); m.put(tub((s * 0.13, 0.080, -0.078), (s * 0.13, 0.086, -0.108), 0.005, 8), brass, 'metal', f'foot{d}'); m.put(pan([(math.cos(math.pi * k / 8) * (0.019 if k % 2 else 0.009), math.sin(math.pi * k / 8) * (0.019 if k % 2 else 0.009)) for k in range(16)], 0.004, (s * 0.13, 0.088, -0.118), (0, math.pi / 2, 0), bev=0), brass, 'metal', f'foot{d}')
    m.put(L.ring('gunbelt', (0, 0.935, 0), (0.168, 0.126), 0.050, 0.011, segments=36, rot=(0, 0, -0.05)), 0x4a2c1a, 'leather', 'hips'); m.put(lat([(-0.006, 0), (-0.006, 0.034), (0.002, 0.036), (0.006, 0.030), (0.008, 0.012), (0.008, 0)], (0, 0.937, 0.140), 'z', 26, scale=(1.35, 1)), brass, 'metal', 'hips'); [m.put(tub((0.176 * math.sin(t), 0.952, 0.134 * math.cos(t)), (0.176 * math.sin(t), 0.915, 0.134 * math.cos(t)), 0.0058, 8), brass, 'metal', 'hips') for t in (list(np.linspace(0.55, 1.1, 5)) + list(np.linspace(-1.5, -0.5, 9)))]
    m.put(K.refine(hull([(0.212 + a, y, z) for a in (-0.016, 0.016) for y, z in ((0.90, -0.045), (0.90, 0.045), (0.70, 0.045), (0.69, 0.005), (0.80, -0.04))], 0.008), 0.05), hide, 'leather', 'thighR'); m.put(hull([(0.212 + a, y, z) for a in (-0.011, 0.011) for y, z in ((0.905, -0.010), (0.905, -0.045), (0.965, -0.065), (0.975, -0.035), (0.945, -0.012))], 0.006), 0xe8dcc0, 'bone', 'thighR')
    K.gloves(m, 0xa87a4a, 'leather')
    f = Face(m, skin, lips=0x9a5a48, blush=0xb8684c, iris=0x7a98b0, brows=0x8a847e, jaw=0.006, chin=0.002, nose=(1.22, 1.12), brow=0.005, lid=0.50, smile=0.001, age=1.0, brow_w=0.0085, brow_tilt=-0.05, stubble=0x8a7468, neck=0.052)
    g = lambda p: mix(0x9a948c, 0xe2ded6, np.clip(noise(p, (80, 16, 60), 4) * 0.9 + 0.4, 0, 1))
    for s in S2: m.put(cable([(s * 0.002, 1.6215, 0.1095), (s * 0.022, 1.6195, 0.1080), (s * 0.040, 1.604, 0.0965), (s * 0.044, 1.575, 0.0875), (s * 0.040, 1.540, 0.080)], [0.0080, 0.0105, 0.0105, 0.0090, 0.0035], 9), g, 'hair', 'head')
    h = Field(); h.add(E, (0, 1.695, -0.022), (0.102, 0.104, 0.110)); h.cut(E, (0, 1.655, 0.085), (0.088, 0.13, 0.095), blend=0.010); h.cut(B, (0, 1.49, 0), (0.2, 0.095, 0.2), blend=0.012); h.push(lambda p: -0.005 * np.abs(noise(p, (70, 24, 50), 3))); m.put(sculpt(h, (-0.13, 1.56, -0.15), (0.13, 1.82, 0.09), 0.0058, 1700, 1), g, 'hair', 'head')
    t = (0.05, 0, 0.03); hat = lambda o, c, fi='cloth': m.put(L.place(o, (0, 1.738, -0.010), t), c, fi, 'head')
    o = lat([(0.0, 0.176), (0.007, 0.178), (0.014, 0.172), (0.012, 0.114), (0.05, 0.110), (0.105, 0.098), (0.128, 0.080), (0.134, 0.05), (0.130, 0.0)], (0, 0, 0), 'y', 44); q = L.game_coords(o); r_ = np.hypot(q[:, 0], q[:, 2]); low = np.where(q[:, 1] < 0.03, np.clip((r_ - 0.112) / 0.066, 0, 1), 0); q[:, 1] += low * 0.052 * (np.abs(q[:, 0]) / 0.178) ** 1.5 - low * 0.018 * (np.abs(q[:, 2]) / 0.178) ** 2; top = np.clip((q[:, 1] - 0.05) / 0.08, 0, 1); q[:, 1] -= top * 0.020 * np.exp(-(q[:, 0] / 0.026) ** 2); q[:, 0] *= 1 - 0.28 * top * np.clip(q[:, 2] / 0.09, 0, 1); q[:, 2] *= 1 + 0.10 * (r_ < 0.115); L.set_game_coords(o, q); hat(o, lambda p: mix(felt, 0x9a7450, np.clip(fbm(p, 13, 3, 4), 0, 1) * 0.6)); hat(L.ring('hatband', (0, 0.024, 0.0), (0.1145, 0.123), 0.020, 0.004, segments=36), 0x3a2416, 'leather'); [hat(ball((0.1165 * math.sin(a), 0.024, 0.126 * math.cos(a)), 0.0048, 8), brass, 'metal') for a in np.linspace(-1.2, 1.2, 7)]
    return m


# ------------------------------------------------------------------ the Engineer

def engineer():
    m = model('engineer')
    navy, lime, silver, mustard, tan, dark, skin = 0x7b8288, 0xd2e03a, 0xd4d9dc, 0xd49a2a, 0xa9773e, 0x24272b, 0xd2a07a
    P.trunk(m, navy, 1.0, (0.180, 0.170, 0.120), (0.162, 0.152, 0.120), fold=0.0055, seed=61, neck=False); arm = dict(r=(0.066, 0.060, 0.057, 0.047), seed=62, wrist=0.858); K.sleeves(m, navy, **arm); H.bands(m, 1.18, 1.265, TEAM, 'team', **arm); H.bands(m, 0.950, 0.985, silver, **arm); H.leg_bands(m, 0.275, 0.310, silver, r=(0.089, 0.080, 0.067, 0.067), seed=63); P.trousers(m, navy, 1.0, (0.089, 0.080, 0.067, 0.067), bottom=0.13, fold=0.006, seed=63)
    # Hi-vis: two bands of silver round it, the team across the shoulders.
    f = Field(); f.add(E, (0, 1.250, 0), (0.197, 0.185, 0.139)); f.add(E, (0, 1.02, 0), (0.182, 0.15, 0.139), blend=0.07)
    for s in S2: f.add(E, (s * 0.140, 1.398, 0), (0.074, 0.056, 0.078), blend=0.05)
    f.push(cloth(0.004, (8, 5, 8), 65)); f.cut(lambda p: np.where(p[..., 2] > 0, np.abs(p[..., 0]) - (0.004 + 0.062 * np.clip((p[..., 1] - 1.28) / 0.16, 0, 1)), 1.0), blend=0.003); f.cut(B, (0, 0.80, 0), (0.5, 0.10, 0.5), blend=0.004); o = sculpt(f, (-0.25, 0.88, -0.19), (0.25, 1.49, 0.19), 0.0074, 5000); K.slice_(o, [((0, y, 0), (0, 1, 0)) for y in (1.345, 1.205, 1.155, 1.055, 1.005)])
    m.put(o, lambda p: np.where((((p[:, 1] < 1.205) & (p[:, 1] > 1.155)) | ((p[:, 1] < 1.055) & (p[:, 1] > 1.005)))[:, None], K.rgb(0xffffff), K.rgb(TEAM)), 'teamlight', K.TRUNK, crisp=True)
    for y0, y1 in ((1.155, 1.205), (1.005, 1.055)):   # the reflective bands are silver in both teams
        f = Field(); f.add(E, (0, 1.250, 0), (0.199, 0.187, 0.141)); f.add(E, (0, 1.02, 0), (0.184, 0.152, 0.141), blend=0.07); f.push(cloth(0.004, (8, 5, 8), 65)); f.cut(lambda p, y1=y1: y1 - p[..., 1], blend=0.002); f.cut(lambda p, y0=y0: p[..., 1] - y0, blend=0.002); f.cut(lambda p: np.where(p[..., 2] > 0, np.abs(p[..., 0]) - 0.010, 1.0), blend=0.002); m.put(sculpt(f, (-0.23, y0 - 0.02, -0.17), (0.23, y1 + 0.02, 0.17), 0.0062, 1300), silver, 'cloth', K.TRUNK)
    f = Field(); f.add(E, (0, 1.250, 0), (0.1985, 0.1865, 0.1405))
    for s in S2: f.add(E, (s * 0.140, 1.398, 0), (0.0755, 0.0575, 0.0795), blend=0.05)
    f.push(cloth(0.004, (8, 5, 8), 65)); f.cut(lambda p: np.where(p[..., 2] > 0, np.abs(p[..., 0]) - (0.004 + 0.062 * np.clip((p[..., 1] - 1.28) / 0.16, 0, 1)), 1.0), blend=0.003); f.cut(B, (0, 0.80, 0), (0.5, 0.43, 0.5), blend=0.002); f.cut(B, (0, 1.40, 0), (0.5, 0.042, 0.5)) if False else None; m.put(sculpt(f, (-0.25, 1.22, -0.19), (0.25, 1.49, 0.19), 0.0070, 2600), TEAM, 'team', 'chest')
    m.put(K.text('SITE LEAD', 0.040, 0.004, (0, 1.305, -0.1405), (-0.10, math.pi, 0)), 0x22262c, 'cloth', 'chest')
    m.put(bx((0.010, 0.44, 0.008), (0, 1.09, 0.142), bev=0.003), dark, 'polymer', K.TRUNK); m.put(bx((0.05, 0.10, 0.030), (-0.108, 1.105, 0.142), rot=(0, -0.35, 0), bev=0.007), dark, 'polymer', 'torso'); m.put(tub((-0.122, 1.15, 0.140), (-0.130, 1.27, 0.128), 0.005, 7), dark, 'rubber', ['torso', 'chest']); m.put(bx((0.075, 0.09, 0.016), (0.105, 1.105, 0.142), rot=(0, 0.35, 0), bev=0.005), mustard, 'cloth', 'torso')
    for x, c in ((0.090, 0xe85a2a), (0.105, 0xe8d04a), (0.120, 0xc0c6cc)): m.put(tub((x, 1.10, 0.150 - (x - 0.09) * 0.4), (x, 1.185, 0.146 - (x - 0.09) * 0.4), 0.0050, 7), c, 'polymer', 'torso')
    # Tool belt.
    m.put(L.ring('belt', (0, 0.935, 0), (0.172, 0.132), 0.050, 0.012, segments=36), tan, 'leather', 'hips'); m.put(bx((0.05, 0.042, 0.010), (0, 0.935, 0.146), bev=0.004), silver, 'metal', 'hips')
    for s in S2: m.put(K.refine(hull([(s * (0.187 + a), y, z) for a, y, z in ((0, 0.93, -0.065), (0, 0.93, 0.070), (0, 0.78, 0.055), (0, 0.78, -0.050), (0.048, 0.92, -0.055), (0.048, 0.92, 0.060), (0.038, 0.79, 0.045), (0.038, 0.79, -0.040))], 0.012), 0.05), tan, 'leather', 'hips')
    m.put(tub((0.212, 0.90, 0.035), (0.216, 1.030, 0.045), 0.0105, 10), 0xe85a2a, 'rubber', 'hips'); m.put(tub((0.212, 0.90, -0.005), (0.214, 1.015, -0.010), 0.0065, 8), silver, 'metal', 'hips'); m.put(pan([(-0.016, 0), (0.016, 0), (0.020, 0.024), (0.009, 0.034), (0.007, 0.016), (-0.007, 0.016), (-0.009, 0.034), (-0.020, 0.024)], 0.008, (0.214, 1.005, -0.010), (0, math.pi / 2, 0), bev=0.001), silver, 'metal', 'hips')
    m.put(tub((-0.212, 0.90, 0.020), (-0.214, 1.010, 0.020), 0.0095, 9), 0x8a5a34, 'wood', 'hips'); m.put(tub((-0.214, 1.012, -0.028), (-0.214, 1.012, 0.050), 0.0135, 10), 0x7a8086, 'metal', 'hips'); m.put(lat([(0, 0), (0, 0.030), (0.020, 0.032), (0.022, 0)], (-0.110, 0.905, 0.128), 'z', 22), 0xe8c02a, 'polymer', 'hips')
    for s, d in ((-1, 'L'), (1, 'R')): x = s * 0.13; m.put(K.refine(hull([(x + k * a, y, z) for k in S2 for a, y, z in ((0.042, 0.35, 0.072), (0.050, 0.43, 0.088), (0.040, 0.51, 0.078), (0.028, 0.43, 0.114), (0.024, 0.37, 0.102))], 0.014), 0.05), dark, 'rubber', f'shin{d}'); [m.put(L.ring('kneestrap', (x, y, 0.005), (0.076, 0.074), 0.018, 0.005, segments=22), dark, 'cloth', f'shin{d}') for y in (0.375, 0.465 - 0.03)]
    K.boots(m, tan, sole=0x2a2826, height=0.17, length=0.29, width=0.055, toe=0.056); K.gloves(m, 0x6a7078, 'leather'); H.cuff(m, 0.842, 0.048, 0xe88a2a, 0.034, 0.008)
    f = Face(m, skin, lips=0xb0645a, blush=0xc87a5a, iris=0x4a3018, brows=0x1e1512, jaw=-0.004, chin=-0.002, nose=(1.08, 0.96), brow=-0.001, lid=0.20, smile=0.007, full=1.2, brow_w=0.0066, brow_tilt=0.03, liner=0x140e0c, neck=0.044)
    # The hijab: close round the face, wrapped under the chin, tucked into the vest.
    must = lambda p: mix(mustard, 0xb07a1c, np.clip(fbm(p, 12, 3, 5), 0, 1) * 0.5)
    h = Field(); h.add(E, (0, 1.700, -0.024), (0.116, 0.120, 0.126)); h.add(E, (0, 1.625, -0.012), (0.106, 0.092, 0.104), blend=0.03); h.add(R, (0, 1.57, -0.016), (0, 1.47, -0.010), 0.072, 0.082, blend=0.03)
    h.push(lambda p: 0.0032 * np.sin(np.hypot(p[..., 0], (p[..., 1] - 1.66) * 0.8) * 230 + 5 * noise(p, 7, 3)) * K.smooth01(0.075, 0.10, np.hypot(p[..., 0], p[..., 1] - 1.66)) * (p[..., 2] > -0.05))
    h.cut(E, (0, 1.660, 0.130), (0.069, 0.093, 0.105), blend=0.006); h.cut(E, (0, 1.660, 0.055), (0.072, 0.094, 0.08), blend=0.006); m.put(sculpt(h, (-0.16, 1.40, -0.17), (0.16, 1.84, 0.16), 0.0058, 5200, 1), must, 'cloth', ['head', 'chest'])
    # Wrapped: three turns of cloth round the neck, the end thrown over a shoulder.
    h = Field(); h.add(K.torus, (0, 1.545, 0.004), (0.10, 1, 0.34), 0.076, 0.030); h.add(K.torus, (0.004, 1.500, 0.006), (-0.12, 1, 0.26), 0.090, 0.034, blend=0.010); h.add(K.torus, (0, 1.455, 0.004), (0.05, 1, 0.12), 0.104, 0.032, blend=0.010); h.add(E, (-0.075, 1.375, 0.118), (0.055, 0.105, 0.026), blend=0.03); h.push(lambda p: -0.0045 * np.abs(noise(p, (12, 40, 12), 9))); m.put(sculpt(h, (-0.19, 1.25, -0.17), (0.19, 1.62, 0.18), 0.0064, 4200, 1), must, 'cloth', 'chest')
    m.put(L.ring('strap', (0, 1.768, -0.022), (0.113, 0.124), 0.026, 0.007, segments=36, rot=(-0.20, 0, 0)), dark, 'cloth', 'head')
    for s in S2: c = (s * 0.036, 1.792, 0.098); a = (-0.36, s * 0.20, 0); m.put(lat([(-0.022, 0), (-0.022, 0.030), (-0.010, 0.034), (0.014, 0.034), (0.018, 0.031), (0.018, 0.0)], c, 'z', 26, rot=a), 0x4a4e54, 'polymer', 'head'); m.put(lat([(0.0, 0), (0.0, 0.0275), (0.0195, 0.0270), (0.0235, 0.015), (0.0248, 0)], c, 'z', 24, rot=a), 0xf0943a, 'eye', 'head')
    m.put(tub((-0.012, 1.795, 0.108), (0.012, 1.795, 0.108), 0.006, 8), 0x4a4e54, 'polymer', 'head')
    return m


# ------------------------------------------------------------------ the Chef

def chef():
    m = model('chef')
    white, navy, skin, inky = 0xf2efe8, 0x26344c, 0xdaa880, 0x2c3a4a
    f = Field(); f.add(E, (0, 1.265, 0.004), (0.196, 0.180, 0.142)); f.add(E, (0, 1.045, 0.024), (0.192, 0.168, 0.148), blend=0.07); f.add(E, (0, 0.92, 0.004), (0.184, 0.08, 0.134), blend=0.05)
    for s in S2: f.add(E, (s * 0.168, 1.385, 0), (0.090, 0.072, 0.080), blend=0.05)
    f.push(cloth(0.0048, (8, 6, 8), 71)); f.cut(B, (0, 0.73, 0), (0.5, 0.10, 0.5), blend=0.008); m.put(sculpt(f, (-0.33, 0.81, -0.2), (0.33, 1.52, 0.23), 0.0080, 4600), white, 'cloth', K.TRUNK)
    m.put(L.ring('collar', (0, 1.478, 0.004), (0.082, 0.080), 0.048, 0.010, segments=32, rot=(0.10, 0, 0)), white, 'cloth', 'chest'); m.put(cable([(0.020, 1.462, 0.090), (0.055, 1.40, 0.133), (0.075, 1.25, 0.150)], 0.0035, 5), 0xc8c2b4, 'cloth', 'chest')
    for s in S2: [m.put(ball((s * 0.052, 1.392 - 0.055 * i, 0.136 + 0.004 * i), (0.0095, 0.0095, 0.006), 10), 0x1c1e22, 'polymer', 'chest') for i in range(2)]
    # Sleeves rolled hard, forearms inked.
    ink_ = lambda p: mix(skin, inky, np.clip((ridges(p, 15, 7) * 1.4 + (np.abs(np.sin(p[:, 1] * 62 + 7 * noise(p, 9, 4))) > 0.90) * 0.9), 0, 1) * (p[:, 1] < 1.10) * (p[:, 1] > 0.855) * 0.72)
    P.arms(m, ink_, (0.062, 0.058, 0.050, 0.054, 0.037), 'face', rough=0.0, tris=2600); H.short_sleeves(m, white, (0.072, 0.076, 0.075), 1.115, 72); H.cuff(m, 1.125, 0.077, white, 0.040, 0.010, bone='upper', z=0.0); [m.put(L.ring('band', (s * 0.262, 1.215, 0.0), (0.087, 0.087), 0.062, 0.010, segments=28), TEAM, 'team', f'upper{side(s)}') for s in S2]
    # The apron: bib to knee, a pocket of things he will not explain.
    f = Field(); f.add(E, (0, 1.265, 0.004), (0.200, 0.184, 0.147)); f.add(E, (0, 1.045, 0.024), (0.197, 0.172, 0.153), blend=0.07); f.add(E, (0, 0.92, 0.004), (0.190, 0.08, 0.140), blend=0.05); f.push(cloth(0.0048, (8, 6, 8), 71)); f.cut(lambda p: p[..., 2] * 0 + np.where(p[..., 1] > 1.10, 0.105 + 0.16 * np.clip((1.18 - p[..., 1]) / 0.08, 0, 1), 0.26) - np.abs(p[..., 0]), blend=0.004); f.cut(lambda p: p[..., 2] + 0.02, blend=0.003); f.cut(lambda p: 1.335 - p[..., 1], blend=0.003); f.cut(B, (0, 0.78, 0), (0.5, 0.10, 0.5)); m.put(sculpt(f, (-0.23, 0.87, -0.04), (0.23, 1.35, 0.22), 0.0074, 2600), TEAM, 'team', K.TRUNK)
    f = Field(); f.add(P.skirt(0.905, 0.56, 0.186, 0.200, waves=6, wave=0.007, thick=0.007, deep=1.36, seed=1)); f.cut(lambda p: p[..., 2] - 0.015, blend=0.003); m.put(sculpt(f, (-0.26, 0.52, -0.02), (0.26, 0.92, 0.22), 0.0076, 2000), TEAM, 'team', hang(0.90, 0.72))
    m.put(L.ring('tie', (0, 0.955, 0.006), (0.194, 0.146), 0.022, 0.007, segments=40), navy, 'cloth', 'hips'); [m.put(cable([(s * 0.088, 1.332, 0.140), (s * 0.100, 1.44, 0.075), (s * 0.072, 1.500, -0.02), (s * 0.02, 1.498, -0.085)], 0.006, 6, flat=1.8), navy, 'cloth', 'chest') for s in S2]
    m.put(K.refine(bx((0.17, 0.10, 0.008), (0, 1.005, 0.180), rot=(0.05, 0, 0), bev=0.003), 0.05), navy, 'cloth', 'torso'); m.put(K.text('LET HIM COOK', 0.022, 0.003, (0, 1.225, 0.1615), (-0.02, 0, 0)), 0x22262c, 'cloth', 'chest')
    for x, tip in ((-0.055, 'whisk'), (0.0, 'spoon'), (0.052, 'knife')):
        m.put(tub((x, 1.00, 0.186), (x, 1.085, 0.184), 0.0062, 8), 0x8a5a34 if tip != 'whisk' else 0xb8bec4, 'wood' if tip != 'whisk' else 'metal', 'torso')
        if tip == 'spoon': m.put(ball((x, 1.105, 0.184), (0.017, 0.024, 0.007), 12), 0x8a5a34, 'wood', 'torso')
        elif tip == 'whisk': [m.put(cable([(x, 1.08, 0.184), (x + 0.016 * math.cos(a), 1.115, 0.184 + 0.016 * math.sin(a)), (x, 1.142, 0.184), (x - 0.016 * math.cos(a), 1.115, 0.184 - 0.016 * math.sin(a)), (x, 1.08, 0.184)], 0.0013, 4), 0xd2d6da, 'metal', 'torso') for a in np.linspace(0, math.pi, 5)[:-1]]
        else: m.put(bx((0.022, 0.014, 0.012), (x, 1.088, 0.184), bev=0.002), 0xd2d6da, 'metal', 'torso')
    f = Field(); f.add(lambda p: np.maximum.reduce([np.abs(np.abs(p[..., 2] + 0.004) - 0.080 + 0.55 * np.maximum(0, p[..., 1] - 1.40)) - 0.006, np.abs(p[..., 0] - 0.135) - 0.040, 1.24 - p[..., 1] - 0.10 * (p[..., 2] > 0), p[..., 1] - 1.485]) * 0.6) if False else None
    m.put(L.strap('towel', [(0.135, 1.24, 0.150), (0.135, 1.36, 0.140), (0.138, 1.452, 0.075), (0.140, 1.476, 0.0), (0.138, 1.452, -0.080), (0.135, 1.34, -0.140), (0.135, 1.16, -0.150)], 0.082, 0.014, None, (0, 1, 0)), lambda p: mix(0xf4f1ea, 0xb8d0e8, (np.mod(np.abs(p[:, 0] - 0.137), 0.022) < 0.007) * 1.0), 'cloth', 'chest'); H.back_patch(m, 'CHEF', (0.20, 0.11), 1.285, -0.166)
    q = 0.042; P.trousers(m, lambda p: np.where((((np.floor(p[:, 1] / q) + np.floor((p[:, 0] + 1) / q) + np.floor((p[:, 2] + 1) / q)) % 2) < 1)[:, None], K.rgb(0xdedcd6), K.rgb(0x3a3e46)), 1.0, (0.094, 0.086, 0.072, 0.070), bottom=0.085, fold=0.004, tris=1600, seed=74, seat=(0.168, 0.105, 0.125), cuts=[((0, q * i, 0), (0, 1, 0)) for i in range(2, 25)] + [((q * i - 1, 0, 0), (1, 0, 0)) for i in range(17, 31)] + [((0, 0, q * i - 1), (0, 0, 1)) for i in range(20, 28)])
    H.shoes(m, 0x1c1e22, 0x101114, None, length=0.29, height=0.085, width=0.054); K.gloves(m, skin, 'face', 1.03)
    f = Face(m, skin, lips=0xa8645a, blush=0xc8745a, iris=0x20140e, brows=0x17120f, jaw=0.012, chin=0.000, cheek=0.006, nose=(0.90, 1.22), brow=-0.003, lid=0.44, smile=0.005, age=0.4, full=1.1, brow_w=0.0078, brow_tilt=0.06, scalp=0x7a6456, stubble=0xa88a74, neck=0.060)
    f.beard(0x1a1513, 0.006, 0.010, chin_only=True)
    m.put(L.ring('headband', (0, 1.742, -0.014), (0.0885, 0.1035), 0.040, 0.007, segments=36, rot=(-0.20, 0, 0)), TEAM, 'team', 'head'); m.put(ball((0, 1.722, -0.122), (0.020, 0.017, 0.014), 12), TEAM, 'team', 'head'); [m.put(K.refine(hull([(s * 0.004, 1.722, -0.128), (s * 0.018, 1.728, -0.130), (s * 0.058, 1.640, -0.150), (s * 0.028, 1.628, -0.152), (s * 0.014, 1.722, -0.138)], 0.003), 0.04), TEAM, 'team', 'head') for s in S2]
    m.put(lat([(0, 0), (0, 0.0055), (0.0025, 0.006), (0.003, 0)], (-0.106, 1.634, 0.004), 'x', 12, rot=(0, math.pi, 0)), 0xe0b84a, 'metal', 'head')
    return m


# ------------------------------------------------------------------ the Bot

def bot():
    m = model('bot')
    shell, orange, dark, joint, cyan = 0xeceae4, 0xf0842a, 0x24272c, 0x4a4f56, 0x6af0ff
    t_ = lambda o, c, f='polymer', b_='chest', **k: m.put(o, c, f, b_, **k)
    f = Field(); f.add(E, (0, 1.265, 0), (0.190, 0.165, 0.142)); f.add(E, (0, 1.165, 0), (0.165, 0.110, 0.130), blend=0.06); f.cut(B, (0, 0.98, 0), (0.4, 0.105, 0.4), blend=0.012); f.cut(B, (0, 1.265, 0.165), (0.088, 0.062, 0.040), 0.012, blend=0.004); t_(sculpt(f, (-0.22, 1.07, -0.17), (0.22, 1.45, 0.17), 0.0068, 4200), shell)
    t_(bx((0.172, 0.120, 0.012), (0, 1.265, 0.128), bev=0.005), TEAM, 'team'); t_(K.text('100% HUMAN', 0.0215, 0.003, (0, 1.290, 0.1355)), 0x22262c, 'cloth'); [t_(bx((0.018, 0.012 + 0.010 * ((i * 7) % 4), 0.004), (-0.055 + 0.022 * i, 1.240 + 0.005 * ((i * 7) % 4), 0.1355), bev=0.001), 0x22262c, 'cloth') for i in range(6)]
    t_(lat([(1.045, 0.120), (1.055, 0.128), (1.075, 0.130), (1.085, 0.120)], (0, 0, 0), 'y', 34, scale=(1.1, 0.88)), orange, 'polymer', 'torso')
    for i in range(4): t_(lat([(0, 0.108), (0.010, 0.116), (0.020, 0.108)], (0, 0.965 + 0.021 * i, 0), 'y', 30, scale=(1.05, 0.86)), dark, 'rubber', 'torso')
    f = Field(); f.add(E, (0, 0.905, 0), (0.158, 0.080, 0.118)); f.cut(B, (0, 0.76, 0), (0.05, 0.10, 0.3), blend=0.02) if False else None; [f.cut(E, (s * 0.135, 0.815, 0), (0.078, 0.070, 0.12), blend=0.010) for s in S2]; t_(sculpt(f, (-0.19, 0.80, -0.15), (0.19, 1.0, 0.15), 0.0070, 1700), shell, 'polymer', 'hips'); t_(bx((0.07, 0.030, 0.010), (0, 0.925, 0.117), bev=0.004), orange, 'polymer', 'hips')
    H.back_patch(m, '', (0.20, 0.13), 1.275, -0.146, tilt=0.02); [t_(bx((0.15, 0.008, 0.005), (0, 1.310 - 0.024 * i, -0.1525), bev=0.001), 0x22262c, 'rubber') for i in range(4)]
    f = Field(); f.add(B, (0, 1.150, -0.150), (0.070, 0.045, 0.022), 0.016); t_(sculpt(f, (-0.1, 1.09, -0.19), (0.1, 1.21, -0.11), 0.0062, 600), orange)
    for s, d in ((-1, 'L'), (1, 'R')):
        x = s * 0.26; u, fo, th, sh, ft = (f'{n}{d}' for n in ('upper', 'fore', 'thigh', 'shin', 'foot'))
        t_(tub((s * 0.155, 1.365, 0), (x, 1.36, 0), 0.038, 18), joint, 'metal', ['chest', u]); t_(ball((x, 1.36, 0), 0.052, 22), joint, 'metal', u)
        f = Field(); f.add(E, (x + s * 0.004, 1.375, 0), (0.082, 0.072, 0.086)); f.cut(E, (x - s * 0.010, 1.335, 0), (0.074, 0.070, 0.074)); f.cut(B, (x - s * 0.085, 1.36, 0), (0.030, 0.2, 0.2), blend=0.004); t_(sculpt(f, (min(x - 0.1, x + 0.1), 1.28, -0.11), (x + 0.1, 1.47, 0.11), 0.0058, 1500), TEAM, 'team', u)
        t_(lat([(1.105, 0.034), (1.115, 0.046), (1.20, 0.056), (1.285, 0.052), (1.295, 0.040)], (x, 0, 0), 'y', 24), shell, 'polymer', u); t_(tub((x, 1.05, 0), (x, 1.12, 0), 0.028, 16), dark, 'rubber', u); t_(lat([(-0.046, 0), (-0.046, 0.034), (-0.040, 0.040), (0.040, 0.040), (0.046, 0.034), (0.046, 0)], (x, 1.055, 0), 'x', 24), orange, 'polymer', [u, fo])
        t_(lat([(0.845, 0.040), (0.855, 0.050), (0.93, 0.062), (0.995, 0.056), (1.010, 0.042)], (x, 0, 0.006), 'y', 26), shell, 'polymer', fo); t_(L.ring('glow', (x, 0.876, 0.007), (0.0535, 0.0535), 0.010, 0.004, segments=28), cyan, 'glow', fo)
        q = s * 0.13; t_(ball((q * 0.95, 0.845, 0), 0.066, 22), joint, 'metal', th); t_(lat([(0.505, 0.050), (0.520, 0.066), (0.65, 0.084), (0.765, 0.082), (0.785, 0.066)], (q, 0, 0.004), 'y', 28), shell, 'polymer', th); t_(L.ring('trim', (q, 0.735, 0.004), (0.0845, 0.0845), 0.018, 0.004, segments=30), orange, 'polymer', th)
        t_(tub((q, 0.44, 0.004), (q, 0.53, 0.004), 0.040, 16), dark, 'rubber', [th, sh]); t_(lat([(-0.060, 0), (-0.060, 0.044), (-0.052, 0.052), (0.052, 0.052), (0.060, 0.044), (0.060, 0)], (q, 0.430, 0.008), 'x', 26), orange, 'polymer', sh)
        t_(lat([(0.115, 0.046), (0.130, 0.058), (0.20, 0.064), (0.33, 0.074), (0.385, 0.066), (0.395, 0.050)], (q, 0, -0.004), 'y', 28), shell, 'polymer', sh); t_(tub((q, 0.07, -0.008), (q, 0.13, -0.006), 0.034, 14), dark, 'rubber', [sh, ft])
        f = Field(); f.add(E, (q, 0.042, 0.050), (0.066, 0.062, 0.140)); f.add(E, (q, 0.060, -0.030), (0.056, 0.052, 0.060), blend=0.03); f.cut(B, (0, -0.090, 0), (0.5, 0.110, 0.5), blend=0.003); t_(sculpt(f, (q - 0.09, 0.0, -0.12), (q + 0.09, 0.14, 0.22), 0.0062, 1000), shell, 'polymer', ft); f = Field(); f.add(E, (q, 0.040, 0.050), (0.070, 0.060, 0.146)); f.cut(B, (0, -0.1, 0), (0.5, 0.10, 0.5), blend=0.002); f.cut(B, (0, 0.124, 0), (0.5, 0.10, 0.5), blend=0.002); t_(sculpt(f, (q - 0.09, -0.01, -0.13), (q + 0.09, 0.04, 0.22), 0.0062, 600), dark, 'rubber', ft)
    K.gloves(m, dark, 'polymer')
    # The head: a soft box with a screen that is trying its best.
    h_ = lambda o, c, f='polymer', b_='head': m.put(o, c, f, b_)
    [h_(lat([(0, 0.044), (0.010, 0.052), (0.020, 0.044)], (0, 1.420 + 0.022 * i, -0.004), 'y', 24), dark, 'rubber', ['chest', 'head']) for i in range(8)]
    f = Field(); f.add(B, (0, 1.675, 0.0), (0.122, 0.098, 0.100), 0.066); f.cut(B, (0, 1.672, 0.115), (0.098, 0.072, 0.030), 0.030, blend=0.005); h_(sculpt(f, (-0.15, 1.55, -0.13), (0.15, 1.80, 0.14), 0.0060, 3600), shell)
    f = Field(); f.add(B, (0, 1.672, 0.055), (0.102, 0.076, 0.041), 0.034); h_(sculpt(f, (-0.13, 1.57, 0.0), (0.13, 1.77, 0.12), 0.0062, 1500), 0x0b0f14, 'eye')
    for s in S2: h_(cable([(s * 0.040 + 0.020 * math.cos(a), 1.678 + 0.024 * math.sin(a), 0.0985) for a in np.linspace(0.25, math.pi - 0.25, 7)], 0.0062, 8, 3), cyan, 'glow'); h_(lat([(-0.006, 0), (-0.006, 0.040), (0.014, 0.038), (0.022, 0.026), (0.022, 0)], (s * 0.124, 1.675, 0), 'x', 26, rot=(0, 0 if s > 0 else math.pi, 0)), orange); h_(P.disc(0.0085, 0.002, (s * 0.066, 1.655, 0.0975), n=14), 0xff8ab0, 'glow')
    h_(cable([(0.024 * math.sin(a), 1.652 - 0.018 * math.cos(a), 0.0985) for a in np.linspace(-1.25, 1.25, 9)], 0.0046, 8, 3), cyan, 'glow'); h_(cable([(0.075, 1.755, -0.02), (0.082, 1.82, -0.03), (0.078, 1.865, -0.035)], [0.006, 0.0042, 0.0036], 8), joint, 'metal'); h_(ball((0.078, 1.872, -0.035), 0.0135, 14), orange, 'glow'); h_(bx((0.075, 0.020, 0.010), (-0.030, 1.765, 0.055), rot=(-0.75, 0, 0), bev=0.004), TEAM, 'team')
    return m
