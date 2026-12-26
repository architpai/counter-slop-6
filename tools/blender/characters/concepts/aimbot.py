"""THE AIMBOT: boss. Stands dead still, locks a laser on and fires twice; the core on its back opens while it cools. 1.6 times over."""

import math

import numpy as np

import kit as K
import parts as P
from kit import B, E, R, Field, L, Model, ball, block, cable, cloth, fbm, hull, mix, noise, ridges, sculpt
from parts import S2, bx, lat, pan, side, spike, tub

VENT = ('aimbot-vent', 'torso', (0, 0.52, -0.30))
RED, CORE = 0xff2a2a, 0xffb040


# ------------------------------------------------------------------ A: totally legit

def a():
    m = Model('aimbot-a', L.humanoid_bones(1.0) + [VENT, ('spinZ', 'torso', (0, 0.34, -0.30))])
    black, grey, white, pink, cyan = 0x26282e, 0x4a4e56, 0xe8eaee, 0xff4fd8, 0x43d8ff
    f = Field(); f.add(E, (0, 1.24, 0), (0.215, 0.2, 0.15)); f.add(E, (0, 1.02, 0.01), (0.20, 0.17, 0.15), blend=0.07); f.add(E, (0, 0.91, 0), (0.19, 0.08, 0.14), blend=0.04); f.add(B, (0, 1.0, 0.14), (0.12, 0.065, 0.035), 0.03, blend=0.02)
    for s in S2: f.add(E, (s * 0.17, 1.38, 0), (0.095, 0.075, 0.085), blend=0.05)
    f.push(cloth(0.008, (8, 6, 8), 31)); f.cut(B, (0, 0.74, 0), (0.5, 0.11, 0.5), blend=0.008); m.put(sculpt(f, (-0.34, 0.82, -0.24), (0.34, 1.52, 0.26), 0.0085, 3600), black, 'cloth', K.TRUNK); K.sleeves(m, black, (0.085, 0.076, 0.074, 0.056), seed=31, puff=0.014); P.trousers(m, 0x3a3e46, 1.0, (0.10, 0.095, 0.082, 0.072), seed=33)
    for s, d in ((-1, 'L'), (1, 'R')): m.put(L.strap('stripe', [(s * 0.20, 0.90, 0), (s * 0.228, 0.62, 0.012), (s * 0.213, 0.42, 0.012), (s * 0.205, 0.17, 0)], 0.03, 0.006, None, (s, 0, 0)), RED, 'cloth', ['hips', f'thigh{d}', f'shin{d}'])
    K.boots(m, 0xe8eaee, sole=RED, length=0.3, width=0.058, height=0.15); m.put(K.text('NOT', 0.095, 0.006, (0, 1.30, 0.158), (-0.08, 0, 0)), white, 'cloth', 'chest'); m.put(K.text('CHEATING', 0.066, 0.006, (0, 1.225, 0.163), (-0.04, 0, 0)), white, 'cloth', 'chest')
    # Hood pulled up; where a face should be, a crosshair.
    f = Field(); f.add(E, (0, 1.68, -0.01), (0.145, 0.165, 0.15)); f.add(R, (0, 1.6, -0.02), (0, 1.46, -0.02), 0.10, 0.13, blend=0.05); f.limb([(0, 1.80, 0.02), (0, 1.79, 0.13)], [0.09, 0.05], blend=0.05); f.cut(E, (0, 1.665, 0.12), (0.105, 0.128, 0.12), blend=0.014); f.push(cloth(0.007, (12, 9, 12), 4)); m.put(sculpt(f, (-0.2, 1.38, -0.2), (0.2, 1.88, 0.2), 0.0075, 2800), black, 'cloth', ['head', 'chest']); m.put(ball((0, 1.665, 0.02), (0.10, 0.12, 0.085), 24), 0x08080a, 'rubber', 'head')
    h = lambda o, c, f='glow': m.put(o, c, f, 'head'); c_ = (0, 1.67, 0.125)
    h(lat([(0.008 * math.sin(q), 0.088 + 0.008 * math.cos(q)) for q in np.linspace(0, math.tau, 9)[:-1]], c_, 'z', 44, closed=True), RED); [h(L.place(bx((0.012, 0.062, 0.010), (0, 0.082, 0), bev=0.001), c_, (0, 0, math.pi / 2 * k)), RED) for k in range(4)]; h(ball(c_, (0.013, 0.013, 0.008), 14), RED); [h(L.place(bx((0.005, 0.02, 0.007), (0, 0.075, 0), bev=0), c_, (0, 0, math.pi / 4 + math.pi / 2 * k)), 0xffffff) for k in range(4)]
    # Headphones over the hood.
    h(cable([(-0.165, 1.66, 0), (-0.15, 1.80, 0), (0, 1.865, 0), (0.15, 1.80, 0), (0.165, 1.66, 0)], 0.017, 10), 0x15161a, 'polymer'); [(h(lat([(-0.025, 0), (-0.025, 0.062), (0.02, 0.062), (0.03, 0.045), (0.03, 0)], (s * 0.168, 1.66, 0), 'x', 24, rot=(0, 0 if s > 0 else math.pi, 0)), 0x15161a, 'polymer'), h(L.ring('led', (s * 0.194, 1.66, 0), (0.044, 0.044), 0.006, 0.007, axis='x', segments=24), pink)) for s in S2]
    # The PC: glass side, two fans, a graphics card longer than his forearm. Its back panel hinges open.
    p_ = lambda o, c, f='steel', b_='chest': m.put(o, c, f, b_); y, z = 1.22, -0.31
    for lo, hi in (((-0.19, 0.95, z - 0.115), (0.19, 0.98, z + 0.115)), ((-0.19, 1.46, z - 0.115), (0.19, 1.49, z + 0.115)), ((-0.19, 0.95, z + 0.09), (0.19, 1.49, z + 0.115)), ((-0.19, 0.95, z - 0.115), (-0.165, 1.49, z + 0.115))): p_(bx(tuple(np.subtract(hi, lo)), tuple(np.add(hi, lo) / 2), bev=0.006), 0x1b1d22)
    p_(bx((0.006, 0.48, 0.2), (0.186, y, z)), 0xdff4ff, 'glass'); p_(bx((0.32, 0.46, 0.012), (0, y, z + 0.082)), 0x14301e, 'polymer'); p_(bx((0.29, 0.06, 0.13), (0.01, 1.12, z + 0.01), bev=0.01), 0x33363d, 'polymer'); p_(bx((0.20, 0.012, 0.004), (0.02, 1.125, z - 0.058)), RED, 'glow'); [p_(bx((0.012, 0.13, 0.03), (0.08 + 0.022 * i, 1.33, z + 0.06)), (pink, cyan)[i % 2], 'glow') for i in range(4)]; p_(lat([(0, 0.05), (0.03, 0.05), (0.034, 0.04), (0.034, 0)], (-0.05, 1.32, z + 0.07), 'z', 24, rot=(0, math.pi, 0)), 0x33363d, 'polymer'); p_(L.ring('pump', (-0.05, 1.32, z + 0.036), (0.034, 0.034), 0.008, 0.007, axis='z', segments=24), cyan, 'glow'); [p_(cable([(-0.05 + 0.02 * k, 1.36, z + 0.04), (-0.08 + 0.03 * k, 1.44, z), (-0.03 + 0.06 * k, 1.45, z + 0.02)], 0.012, 8), 0x15161a, 'rubber') for k in range(2)]
    [p_(L.ring('fan', (x, 1.502, z), (0.075, 0.075), 0.022, 0.008, segments=28), c__, 'glow') for x, c__ in ((-0.092, pink), (0.092, cyan))]; [p_(L.place(bx((0.026, 0.006, 0.062), (0, 0, 0.038), rot=(0, 0, 0.5), bev=0.001), (x, 1.502, z), (0, math.tau * k / 7, 0)), 0x4a4e56, 'polymer') for x in (-0.092, 0.092) for k in range(7)]
    v_ = lambda o, c, f='steel': m.put(o, c, f, VENT[0]); v_(bx((0.37, 0.52, 0.014), (0, y, z - 0.125), bev=0.004), 0x24262c); [v_(bx((0.27, 0.012, 0.008), (0, 1.05 + 0.03 * i, z - 0.134)), 0x0c0d0f, 'rubber') for i in range(6)]; v_(bx((0.17, 0.12, 0.004), (0.06, 1.36, z - 0.134), rot=(0, 0, 0.08)), 0xf2e25a, 'cloth'); v_(K.text('100% SKILL', 0.028, 0.003, (0.06, 1.365, z - 0.137), (0, math.pi, -0.08)), 0x15161a, 'cloth'); p_(ball((0, 1.20, z - 0.04), (0.075, 0.075, 0.05), 20), CORE, 'glow')
    for s in S2: m.put(L.strap('strap', [(s * 0.12, 1.45, -0.17), (s * 0.135, 1.485, -0.04), (s * 0.14, 1.43, 0.11), (s * 0.155, 1.28, 0.15), (s * 0.2, 1.08, 0.08), (s * 0.15, 1.0, -0.17)], 0.045, 0.010, None, (0, 0.3, 1)), 0x15161a, 'cloth', 'chest')
    # The mouse, on its cable, hanging off the belt; a dongle he will not discuss.
    m.put(cable([(-0.17, 1.0, -0.2), (-0.25, 0.92, -0.06), (-0.225, 0.80, 0.08), (-0.215, 0.70, 0.10)], 0.007, 6), 0x15161a, 'rubber', 'hips'); f = Field(); f.add(E, (-0.215, 0.655, 0.10), (0.022, 0.055, 0.034)); m.put(sculpt(f, (-0.26, 0.58, 0.04), (-0.17, 0.73, 0.16), 0.0058, 400), 0x24262c, 'polymer', 'hips'); m.put(bx((0.004, 0.03, 0.008), (-0.238, 0.685, 0.10)), RED, 'glow', 'hips')
    K.gloves(m, 0xc79a80, 'skin'); K.armband(m, 1.2, r=0.097); return m


# ------------------------------------------------------------------ B: the fire control

def b():
    m = Model('aimbot-b', L.humanoid_bones(1.2) + [VENT, ('turnY', 'head', (0, 0.42, -0.03)), ('turnZ', 'head', (0, 0.14, 0.12))], girth={'*': 0.06, 'torso': 0.15, 'chest': 0.17}, sigma=0.02)
    grey, dark, orange, steel = 0x5f666c, 0x26292d, 0xc86a1c, 0x9aa1a8
    paint = P.worn(grey, 0x4a3a30, 0.5, 8, 5); X_, H_ = 0.312, 0.156; t_ = lambda o, c, f='paint', b_='torso', **k: m.put(o, c, f, b_, **k)
    # Slab-sided hull, sloped like a turret.
    t_(K.refine(hull([(s * x, y, z) for s in S2 for x, y, z in ((0.17, 1.47, 0.09), (0.17, 1.47, -0.16), (0.27, 1.36, 0.15), (0.27, 1.36, -0.2), (0.22, 1.06, 0.13), (0.22, 1.06, -0.17), (0.12, 1.33, 0.23), (0.10, 1.10, 0.19))], 0.014), 0.06), paint); t_(hull([(s * x, y, z) for s in S2 for x, y, z in ((0.13, 1.06, 0.10), (0.13, 1.06, -0.11), (0.18, 0.90, 0.10), (0.18, 0.90, -0.11), (0.10, 0.84, 0.08), (0.10, 0.84, -0.09))], 0.014), dark, 'steel', 'hips'); t_(lat([(1.02, 0.16), (1.08, 0.16)], (0, 0, 0), 'y', 28), steel, 'metal')
    [t_(L.place(bx((0.012, 0.10, 0.010), (0, 0, 0), bev=0.001), (x, 1.20, 0.214), (0.17, 0, 0.5)), 0xe0a51e if i % 2 == 0 else dark, 'paint') for i, x in enumerate(np.linspace(-0.09, 0.09, 8))]; t_(K.text('01', 0.12, 0.006, (0.253, 1.22, -0.02), (0, math.pi / 2, 0)), 0xd9d6cb, 'paint', 'torso'); t_(bx((0.09, 0.05, 0.012), (0, 1.395, 0.182), rot=(-0.75, 0, 0)), P.HOSTILE, 'paint')
    # Head: a wheel of three lenses under a radar.
    h = lambda o, c, f='steel', b_='head': m.put(o, c, f, b_); h(lat([(1.46, 0.075), (1.53, 0.065), (1.54, 0.09), (1.57, 0.09)], (0, 0, -0.02), 'y', 22), dark); h(hull([(s * x, y, z) for s in S2 for x, y, z in ((0.12, 1.57, 0.08), (0.12, 1.57, -0.14), (0.145, 1.66, 0.09), (0.145, 1.66, -0.16), (0.10, 1.76, 0.06), (0.10, 1.76, -0.13))], 0.014), paint, 'paint')
    c0 = np.array((0, 1.665, 0.09)); h(lat([(0, 0.125), (0.03, 0.125), (0.04, 0.115), (0.04, 0)], tuple(c0), 'z', 36), dark, 'steel', 'turnZ')
    for k, (r_, ln) in enumerate(((0.050, 0.10), (0.040, 0.07), (0.034, 0.055))): t = math.tau * k / 3 + math.pi / 2 - 0.0; q = c0 + (math.cos(t) * 0.062, math.sin(t) * 0.062, 0.035); h(lat([(0, r_), (ln, r_), (ln + 0.012, r_ * 1.08), (ln + 0.012, r_ * 0.86), (ln - 0.005, r_ * 0.8)], tuple(q), 'z', 26), paint, 'paint', 'turnZ'); h(lat([(ln - 0.008, r_ * 0.82), (ln + 0.002, r_ * 0.5), (ln + 0.005, 0)], tuple(q), 'z', 24), RED if k == 0 else 0xff8a1e, 'glow', 'turnZ'); h(ball(tuple(q + (0, 0, ln + 0.003)), (r_ * 0.28, r_ * 0.28, 0.005), 12), 0xffffff if k == 0 else 0x200804, 'glow' if k == 0 else 'mask', 'turnZ')
    h(tub((0, 1.75, -0.04), (0, 1.94, -0.04), 0.022, 14), steel, 'metal'); h(lat([(1.90, 0.05), (1.93, 0.05)], (0, 0, -0.04), 'y', 20), dark, 'steel', 'turnY')
    verts, faces = [], []; nu, nv = 14, 5
    for lay in (0, 1):
        for j in range(nv + 1):
            for i in range(nu + 1): u, v = (i / nu - 0.5) * 2, (j / nv - 0.5) * 2; verts.append((u * 0.34, 2.02 + v * 0.085 * (1 - 0.35 * u * u), -0.10 + 0.20 * u * u + 0.05 * v * v + 0.012 * lay))
    idx = lambda l, i, j: l * (nu + 1) * (nv + 1) + j * (nu + 1) + i
    faces = [[idx(l, i, j), idx(l, i + 1, j), idx(l, i + 1, j + 1), idx(l, i, j + 1)] for l in (0, 1) for j in range(nv) for i in range(nu)] + [[idx(0, i, j), idx(1, i, j), idx(1, i, j + 1), idx(0, i, j + 1)] for j in range(nv) for i in (0, nu)] + [[idx(0, i, j), idx(1, i, j), idx(1, i + 1, j), idx(0, i + 1, j)] for i in range(nu) for j in (0, nv)]
    h(L.W.smooth(L.obj_from('dish', verts, faces), 50), lambda p: mix(grey, dark, (np.abs((p[:, 0] / 0.05) % 1 - 0.5) > 0.42) * 0.8), 'paint', 'turnY'); h(cable([(0, 1.94, -0.04), (0, 1.95, 0.10), (0, 2.02, 0.16)], 0.011, 8), steel, 'metal', 'turnY'); h(bx((0.09, 0.035, 0.03), (0, 2.02, 0.165)), orange, 'paint', 'turnY')
    # Right arm is the railgun; the left is a brace that swings across to hold it.
    for s, d in ((-1, 'L'), (1, 'R')):
        x = s * X_; m.put(ball((x - s * 0.02, 1.36, 0), 0.105, 22), dark, 'steel', f'upper{d}'); m.put(hull([(x + s * u, y, z) for u, y, z in ((-0.07, 1.47, 0.10), (-0.07, 1.47, -0.12), (0.09, 1.43, 0.11), (0.09, 1.43, -0.13), (0.13, 1.27, 0.11), (0.13, 1.27, -0.13), (0.10, 1.27, 0.10), (0.10, 1.27, -0.12))], 0.012), paint, 'paint', f'upper{d}'); m.put(tub((x, 1.33, 0), (x, 1.08, 0), 0.05, 16), dark, 'steel', f'upper{d}'); m.put(tub((x + s * 0.055, 1.28, -0.04), (x + s * 0.05, 1.10, -0.04), 0.016, 10), steel, 'metal', f'upper{d}'); m.put(lat([(-0.075, 0), (-0.075, 0.062), (0.075, 0.062), (0.075, 0)], (x, 1.06, 0), 'x', 22), steel, 'metal', f'fore{d}')
    x = X_; g = P.hand(m, 1, 1.2, y=1.02); g(K.refine(bx((0.15, 0.17, 0.34), (0, 0.0, 0.10), bev=0.018), 0.07), paint, 'paint'); [g(bx((0.034, 0.05, 0.78), (0, sy * 0.052, 0.62), bev=0.007), dark, 'steel') for sy in S2]; [g(bx((0.095, 0.17, 0.028), (0, 0, 0.36 + 0.115 * i), bev=0.007), paint, 'paint') for i in range(6)]; g(bx((0.018, 0.030, 0.74), (0, 0, 0.62), bev=0.002), RED, 'glow'); g(bx((0.10, 0.18, 0.05), (0, 0, 1.0), bev=0.008), orange, 'paint'); [g(cable([(sx * 0.07, 0.05, 0.02), (sx * 0.115, 0.07, 0.14), (sx * 0.075, 0.07, 0.30)], 0.014, 8), 0x15161a, 'rubber') for sx in S2]; g(lat([(-0.06, 0), (-0.06, 0.055), (0.08, 0.055), (0.08, 0)], (0, 0.13, 0.12), 'z', 20), dark, 'steel'); g(lat([(0.081, 0.045), (0.085, 0)], (0, 0.13, 0.12), 'z', 18), RED, 'glow')
    x = -X_; m.put(hull([(x + u, y, z) for u in (-0.05, 0.05) for y, z in ((1.05, 0.055), (1.05, -0.055), (0.86, 0.045), (0.86, -0.045))], 0.012), paint, 'paint', 'foreL'); [m.put(hull([(x + u, y, z + 0.055 * k) for u in (-0.022, 0.022) for y, z in ((0.87, 0.018), (0.87, -0.018), (0.72, 0.03), (0.72, 0.0))], 0.006), dark, 'steel', 'foreL') for k in (-1, 0, 1)]
    # Legs: planted columns with stabilisers.
    for s, d in ((-1, 'L'), (1, 'R')):
        x = s * H_; m.put(hull([(x + u, y, z) for u in (-0.075, 0.075) for y, z in ((0.84, 0.09), (0.84, -0.09), (0.46, 0.075), (0.46, -0.075))], 0.014), paint, 'paint', f'thigh{d}'); m.put(lat([(-0.09, 0), (-0.09, 0.075), (0.09, 0.075), (0.09, 0)], (x, 0.42, 0.0), 'x', 22), steel, 'metal', f'shin{d}'); m.put(hull([(x + u, y, z) for u in (-0.08, 0.08) for y, z in ((0.40, 0.095), (0.40, -0.075), (0.12, 0.085), (0.12, -0.09))], 0.014), dark, 'steel', f'shin{d}'); m.put(hull([(x + u, y, z) for u in (-0.05, 0.05) for y, z in ((0.44, 0.085), (0.30, 0.13), (0.14, 0.10), (0.42, 0.115))], 0.01), orange, 'paint', f'shin{d}'); m.put(hull([(x + u * 1.0, 0.0, z) for u in (-0.12, 0.12) for z in (-0.17, 0.2)] + [(x + u, 0.09, z) for u in (-0.085, 0.085) for z in (-0.12, 0.12)], 0.014), paint, 'paint', f'foot{d}')
        for e in (0.7, -0.75): u = np.array((s * math.cos(e), 0, math.sin(e))); q = np.array((x, 0, 0)); m.put(tub(tuple(q + u * 0.09 + (0, 0.24, 0)), tuple(q + u * 0.27 + (0, 0.05, 0)), 0.018, 10), steel, 'metal', f'shin{d}'); m.put(lat([(0, 0.055), (0.018, 0.05), (0.03, 0.022)], tuple(q + u * 0.28), 'y', 14), dark, 'rubber', f'shin{d}')
    # On its back: capacitors, and the core behind a shutter that opens to cool.
    p_ = lambda o, c, f='steel': m.put(o, c, f, 'chest'); [p_(lat([(-0.18, 0), (-0.18, 0.05), (0.18, 0.05), (0.19, 0.035), (0.19, 0)], (s * 0.20, 1.30, -0.25), 'y', 20), orange, 'paint') for s in S2]; [p_(lat([(-0.012, 0.052), (0.012, 0.052)], (s * 0.20, 1.20 + 0.1 * k, -0.25), 'y', 20), dark, 'steel') for s in S2 for k in range(3)]; p_(bx((0.27, 0.34, 0.07), (0, 1.26, -0.215), bev=0.012), dark); p_(ball((0, 1.25, -0.24), (0.095, 0.115, 0.05), 24), CORE, 'glow')
    v_ = lambda o, c, f='paint': m.put(o, c, f, VENT[0]); [v_(bx((0.25, 0.034, 0.05), (0, 1.14 + 0.043 * i, -0.30), rot=(0.55, 0, 0), bev=0.005), paint) for i in range(6)]; [v_(bx((0.025, 0.30, 0.055), (s * 0.135, 1.25, -0.30), bev=0.006), dark, 'steel') for s in S2]; v_(bx((0.29, 0.03, 0.06), (0, 1.41, -0.30), bev=0.006), dark, 'steel')
    m.put(L.ring('band', (-X_, 1.17, 0), (0.054, 0.054), 0.05, 0.01, segments=20), P.HOSTILE, 'cloth', 'upperL'); return m


# ------------------------------------------------------------------ C: be not afraid

def c():
    m = Model('aimbot-c', L.humanoid_bones(1.0) + [VENT, ('turnY', 'head', (0, 0.18, 0)), ('turnX', 'head', (0, 0.18, 0)), ('turnZB', 'head', (0, 0.18, 0)), ('swayL', 'chest', (-0.08, 0.12, -0.12)), ('swayR', 'chest', (0.08, 0.12, -0.12))], sigma=0.03)
    gold, white, dusk, iris = 0xd8a838, 0xece6da, 0x6a5e78, 0xff2a2a
    # A robe with nobody in it: folds, a split of light down the front.
    f = Field(); f.add(E, (0, 1.29, 0), (0.17, 0.16, 0.11)); f.add(E, (0, 1.08, 0), (0.125, 0.18, 0.10), blend=0.07); f.add(P.skirt(1.08, 0.06, 0.12, 0.30, waves=11, wave=0.026, thick=0.012, deep=1.0, rag=0.05, seed=2), blend=0.04)
    for s in S2: f.add(E, (s * 0.17, 1.385, 0), (0.085, 0.065, 0.075), blend=0.05)
    f.push(cloth(0.007, (10, 3, 10), 6)); legs = ['hips', 'torso', 'chest', 'thighL', 'thighR', 'shinL', 'shinR']; m.put(sculpt(f, (-0.40, 0.0, -0.40), (0.40, 1.5, 0.40), 0.0095, 8500), lambda p: mix(mix(white, 0xb8a888, np.clip(fbm(p, 5, 3, 3), 0, 1) * 0.6), dusk, K.smooth01(0.75, 0.05, p[:, 1])), 'cloth', legs); K.sleeves(m, white, (0.072, 0.066, 0.085, 0.11), seed=8, fold=0.007, wrist=0.80)
    m.put(L.ring('sash', (0, 1.03, 0), (0.150, 0.132), 0.09, 0.012, segments=34), gold, 'cloth', 'torso'); m.put(L.ring('collar', (0, 1.43, 0), (0.115, 0.10), 0.05, 0.016, segments=34, rot=(0.12, 0, 0)), gold, 'metal', 'chest')
    # Eyes. Everywhere there was room.
    def eye(q, d, r, bone, col=iris, lids=gold):
        q, d = np.array(q, float), np.array(d, float); d /= np.linalg.norm(d); rot = (math.asin(-d[1]), math.atan2(d[0], d[2]), 0); pl = lambda o: L.place(o, tuple(q), rot)
        m.put(pl(ball((0, 0, 0), (r * 1.25, r * 0.86, r * 0.62), 20)), 0xf6efe2, 'wet', bone); m.put(pl(ball((0, 0, r * 0.38), (r * 0.52, r * 0.52, r * 0.32), 16)), col, 'glow', bone); m.put(pl(ball((0, 0, r * 0.64), (r * 0.15, r * 0.38, r * 0.10), 12)), 0x120408, 'wet', bone)
        if lids: [m.put(pl(cable([(-r * 1.32, 0, 0), (-r * 0.6, e * r * 0.80, r * 0.32), (r * 0.6, e * r * 0.80, r * 0.32), (r * 1.32, 0, 0)], r * 0.15, 7, 5)), lids, 'metal', bone) for e in S2]
    for q, r in (((0, 1.29, 0.115), 0.048), ((-0.075, 1.18, 0.105), 0.028), ((0.08, 1.21, 0.100), 0.024), ((0.0, 0.90, 0.165), 0.034), ((-0.09, 0.70, 0.19), 0.028), ((0.10, 0.58, 0.215), 0.032), ((-0.03, 0.42, 0.245), 0.024)): eye(q, (q[0] * 1.6, 0, 1), r, 'chest' if q[1] > 1.1 else 'hips')
    # The head: one great eye, hanging, and wheels within wheels.
    c0 = np.array((0, 1.70, 0)); m.put(ball(tuple(c0), 0.118, 44), lambda p: mix(0xf6efe2, 0xb03028, np.clip(ridges(p, 26, 5) * 1.3, 0, 1) * K.smooth01(0.04, 0.10, np.hypot(p[:, 0], p[:, 1] - 1.70))), 'wet', 'head', wear=0); m.put(lat([(0.100, 0.062), (0.107, 0.06), (0.1165, 0.034), (0.117, 0)], tuple(c0), 'z', 40), lambda p: mix(0xffc02a, iris, np.clip(np.hypot(p[:, 0], p[:, 1] - 1.70) / 0.055, 0, 1)), 'glow', 'head'); m.put(ball(tuple(c0 + (0, 0, 0.115)), (0.013, 0.036, 0.007), 18), 0x0b0406, 'wet', 'head')
    for bone, axis, R_, n in (('turnY', 'y', 0.215, 10), ('turnX', 'x', 0.262, 12), ('turnZB', 'z', 0.312, 14)):
        m.put(lat([(-0.019, R_ - 0.004), (-0.012, R_ + 0.007), (0.012, R_ + 0.007), (0.019, R_ - 0.004), (0.012, R_ - 0.010), (-0.012, R_ - 0.010)], tuple(c0), axis, 60, closed=True), P.worn(gold, 0x8a5a1c, 0.5, 15), 'metal', bone)
        for i in range(n): t = math.tau * i / n; d = {'y': (math.sin(t), 0, math.cos(t)), 'x': (0, math.sin(t), math.cos(t)), 'z': (math.sin(t), math.cos(t), 0)}[axis]; q = c0 + np.array(d) * (R_ + 0.012); (eye(q, d if axis != 'z' else (d[0] * 0.5, d[1] * 0.5, 1), 0.0175, bone, lids=None) if i % 2 == 0 else m.put(spike(tuple(q), tuple(q + np.array(d) * 0.035), 0.010, sides=6), gold, 'metal', bone))
    # Four wings, an eye on each.
    for s, d in ((-1, 'L'), (1, 'R')):
        for w, (tilt, n_, yaw) in enumerate(((0.95, 1.0, 0.55), (-0.30, 0.8, 0.30))):
            root = np.array((s * 0.08, 1.36 - 0.08 * w, -0.13)); pl = lambda o: L.place(L.place(o, (0, 0, 0), (0, s * yaw, 0)), tuple(root)); arm = [(0, 0, 0), (s * 0.20 * n_, 0.20 * n_ * math.sin(tilt) + 0.06, -0.02), (s * 0.40 * n_, 0.36 * n_ * math.sin(tilt), 0.0), (s * 0.56 * n_, 0.42 * n_ * math.sin(tilt) - 0.06, 0.02)]; m.put(pl(cable(arm, [0.036, 0.034, 0.026, 0.010], 9, 6)), white, 'fur', f'sway{d}'); path = K.catmull(arm, 8)
            for i in range(18):
                q = path[2 + int(i * (len(path) - 4) / 18)]; u = i / 17; a_ = -0.15 + 0.75 * u * (1 if tilt > 0 else 0.6); L_ = (0.30 + 0.20 * math.sin(math.pi * (0.25 + 0.75 * u))) * n_; e = q + np.array((s * math.sin(a_) * L_, -math.cos(a_) * L_, 0.006 * (i % 3))); m.put(pl(cable([tuple(q), tuple(q * 0.4 + e * 0.6 + np.array((0, 0, -0.012))), tuple(e)], [0.0042, 0.0062, 0.001], 6, 3, flat=5.0)), lambda p, i=i: mix(white, gold if i % 3 else dusk, np.clip((root[1] - p[:, 1]) * 0.9 + 0.1, 0, 0.75)), 'cloth', f'sway{d}')
                if i % 2: m.put(pl(cable([tuple(q), tuple(q + (e - q) * 0.25 + np.array((0, 0, 0.016))), tuple(q + (e - q) * 0.48)], [0.004, 0.0056, 0.001], 6, 3, flat=4.6)), white, 'cloth', f'sway{d}')
            q = pl(L.obj_from('q', [tuple(np.array(arm[2]) + (0, -0.07, 0.032)), (0, 0, 0), (0, 1, 0)], [[0, 1, 2]])); at = L.game_coords(q)[0]; import bpy; bpy.data.objects.remove(q); eye(at, (s * 0.25, 0, 1), 0.034, f'sway{d}')
    # Bare hands of gold; the right one ends in the thing it aims with.
    for s in S2: P.claws(m, gold, gold, s, y=0.80, size=1.15, finish='metal')
    g = P.hand(m); g(lat([(0.10, 0.0), (0.12, 0.020), (0.34, 0.014), (0.62, 0.003), (0.63, 0)], (0, 0, 0), 'z', 12), iris, 'glow'); [g(lat([(-0.007, r_), (0, r_ + 0.008), (0.007, r_), (0, r_ - 0.006)], (0, 0, z), 'z', 28, closed=True), gold, 'metal') for z, r_ in ((0.20, 0.075), (0.32, 0.055), (0.43, 0.036))]
    # The core: a sun behind its back, a shutter of feathers over it.
    m.put(ball((0, 1.24, -0.155), (0.072, 0.09, 0.05), 20), CORE, 'glow', 'chest'); [m.put(cable([((i - 2.5) * 0.034, 1.40, -0.185), ((i - 2.5) * 0.045, 1.26, -0.215), ((i - 2.5) * 0.038, 1.10, -0.195)], [0.020, 0.030, 0.005], 6, 4, flat=0.3), gold if i % 2 else white, 'cloth', VENT[0]) for i in range(6)]
    K.armband(m, 1.2, r=0.087); return m
