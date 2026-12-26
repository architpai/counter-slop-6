"""TURRET DROP: flies a sentry gun to a high ledge and lets go of it. Drawn half as big again."""

import math

import numpy as np

import kit as K
import parts as P
from flyer import GIRTH, Y, blades
from kit import B, E, R, Field, L, Model, ball, block, cable, cloth, fbm, hull, mix, noise, ridges, sculpt
from parts import S2, bx, lat, pan, side, spike, tub

LOAD = ('equipment-carrier', 'torso', (0, -0.16, 0))


# ------------------------------------------------------------------ A: same-day delivery

def a():
    rig = [('torso', None, (0, Y, 0)), ('wingL', 'torso', (-0.2, 0, 0)), ('wingR', 'torso', (0.2, 0, 0)), LOAD] + [(f'wing{d}-rotor{e}', f'wing{d}', (s * 0.20, 0.10, z)) for d, s in (('L', -1), ('R', 1)) for e, z in (('F', 0.26), ('B', -0.26))]
    m = Model('carrier-a', rig, girth=GIRTH)
    blue, white, yellow, card, black = 0x2f6fc4, 0xf0f2f4, 0xf2b21c, 0xb88a58, 0x1b1c20
    t_ = lambda o, c, f='polymer': m.put(o, c, f, 'torso')
    f = Field(); f.add(B, (0, Y, 0.0), (0.12, 0.05, 0.16), 0.06); f.add(E, (0, Y - 0.01, 0.15), (0.13, 0.08, 0.10), blend=0.05); m.put(K.slice_(sculpt(f, (-0.22, Y - 0.15, -0.26), (0.22, Y + 0.15, 0.3), 0.0072, 2200), [((0, Y - 0.02, 0), (0, 1, 0)), ((0, Y + 0.005, 0), (0, 1, 0))]), lambda p: mix(mix(white, blue, (p[:, 1] < Y - 0.02) * 1.0), yellow, ((p[:, 1] > Y - 0.02) & (p[:, 1] < Y + 0.005)) * 1.0), 'polymer', 'torso', crisp=True)
    # Big eager camera eyes, a parcel-tape smile.
    for s in S2: t_(lat([(-0.02, 0.055), (0.03, 0.055), (0.036, 0.047)], (s * 0.066, Y + 0.035, 0.215), 'z', 26, rot=(-0.1, s * 0.15, 0)), black); t_(ball((s * 0.068, Y + 0.036, 0.236), (0.047, 0.047, 0.018), 20), 0xfffdf6, 'mask'); t_(ball((s * 0.060, Y + 0.03, 0.253), (0.021, 0.023, 0.007), 14), 0x14161a, 'mask'); t_(ball((s * 0.060 + 0.008, Y + 0.04, 0.259), 0.006, 8), 0xffffff, 'glow')
    t_(cable([(-0.06, Y - 0.045, 0.238), (-0.03, Y - 0.066, 0.243), (0.0, Y - 0.072, 0.244), (0.03, Y - 0.066, 0.243), (0.06, Y - 0.045, 0.238)], 0.007, 7), black)
    # The cap.
    f = Field(); f.add(E, (0, Y + 0.09, 0.05), (0.115, 0.085, 0.12)); f.cut(B, (0, Y + 0.0, 0.05), (0.3, 0.075, 0.3), blend=0.006); f.push(cloth(0.003, 14, 3)); m.put(sculpt(f, (-0.15, Y + 0.05, -0.1), (0.15, Y + 0.2, 0.2), 0.0062, 1000), blue, 'cloth', 'torso'); o = lat([(0, 0.0), (0.008, 0.0), (0.008, 0.10), (0.0, 0.105)], (0, Y + 0.085, 0.145), 'y', 26, scale=(1, 0.85), rot=(0.16, 0, 0)); m.put(o, 0x255aa4, 'cloth', 'torso'); m.put(ball((0, Y + 0.176, 0.05), (0.013, 0.008, 0.013), 8), yellow, 'cloth', 'torso'); m.put(K.text('FAST', 0.05, 0.004, (0, Y + 0.118, 0.160), (-0.42, 0, 0)), yellow, 'cloth', 'torso')
    for s, d in ((-1, 'L'), (1, 'R')):
        for e, z in (('F', 0.26), ('B', -0.26)):
            q = (s * 0.40, Y + 0.05, z); w = f'wing{d}'
            m.put(cable([(s * 0.13, Y + 0.01, z * 0.35), (s * 0.28, Y + 0.03, z * 0.75), q], [0.03, 0.024, 0.024], 10), white, 'polymer', w); m.put(lat([(-0.04, 0.03), (0.035, 0.036), (0.05, 0.026), (0.05, 0)], q, 'y', 18), yellow, 'polymer', w); blades(m, (q[0], Y + 0.10, z), 0.155, f'{w}-rotor{e}', 2, 0x2a2c31, w=0.034)
            m.put(lat([(-0.014, 0.168), (0.014, 0.168), (0.014, 0.176), (-0.014, 0.176)], (q[0], Y + 0.10, z), 'y', 36, closed=True), blue, 'polymer', w); [m.put(L.place(bx((0.17, 0.007, 0.009), (0.085, 0, 0), bev=0.001), (q[0], Y + 0.075, z), (0, math.tau * k / 3 + 0.5, 0)), white, 'polymer', w) for k in range(3)]
        m.put(ball((s * 0.40, Y + 0.0, 0.26), 0.014, 8), 0xff2a1c if s < 0 else 0x3aff6a, 'glow', f'wing{d}'); t_(cable([(s * 0.12, Y - 0.05, 0.0), (s * 0.19, Y - 0.14, 0.0), (s * 0.182, Y - 0.24, 0.0), (s * 0.15, Y - 0.255, 0.0)], 0.013, 8), black, 'metal')
    # The parcel. It ticks.
    p_ = lambda o, c, f='cloth': m.put(o, c, f, LOAD[0]); cy = Y - 0.33; kraft = lambda p: mix(mix(card, 0x8a6238, np.clip(0.3 + fbm(p, 9, 3, 3), 0, 1) * 0.6), 0x5e4326, (np.abs(np.sin(p[:, 1] * 230)) < 0.1) * 0.2)
    p_(K.refine(bx((0.34, 0.27, 0.32), (0, cy, 0), bev=0.008), 0.05), kraft); p_(bx((0.06, 0.276, 0.326), (0, cy, 0), bev=0.003), 0xd9c79a, 'polymer'); p_(bx((0.346, 0.276, 0.05), (0, cy, -0.02), bev=0.003), 0xd9c79a, 'polymer')
    p_(K.text('FRAGILE', 0.055, 0.004, (-0.0, cy + 0.07, 0.166), (0, 0, 0.12)), P.HOSTILE); p_(bx((0.12, 0.085, 0.004), (-0.09, cy - 0.055, 0.162), rot=(0, 0, 0.06), bev=0), white); [p_(bx((0.004 + 0.003 * (i % 3), 0.035, 0.003), (-0.135 + 0.0135 * i, cy - 0.045, 0.165), rot=(0, 0, 0.06), bev=0), black) for i in range(7)]
    for dx in S2: p_(pan([(-0.010, 0), (0.010, 0), (0.010, 0.05), (0.026, 0.05), (0, 0.082), (-0.026, 0.05), (-0.010, 0.05)], 0.004, (0.115 + dx * 0.03, cy - 0.02, 0.163), (0, 0, math.pi), bev=0), black)
    # Something is poking out of it.
    p_(lat([(0.14, 0.03), (0.26, 0.026), (0.265, 0.038), (0.33, 0.038), (0.332, 0.015)], (0.055, cy - 0.095, 0.02), 'z', 18), 0x3a3f46, 'steel'); p_(lat([(0.158, 0.05), (0.166, 0.045), (0.168, 0.03)], (0.055, cy - 0.095, 0), 'z', 9, rot=(0, 0, 0.3)), 0x5e4326); p_(lat([(0.328, 0.014), (0.33, 0)], (0.055, cy - 0.095, 0.02), 'z', 12), 0xff7a1a, 'glow'); [p_(tub((s * 0.12, cy - 0.13, z), (s * 0.15, cy - 0.21, z * 1.25), 0.013, 9), 0x3a3f46, 'steel') for s in S2 for z in (-0.11, 0.11)]
    p_(bx((0.075, 0.075, 0.012), (0.172, cy + 0.02, 0.06), rot=(0, math.pi / 2, 0)), black, 'polymer'); p_(K.text('0:09', 0.032, 0.003, (0.181, cy + 0.02, 0.06), (0, math.pi / 2, 0)), 0xff3a1c, 'glow')
    return m


# ------------------------------------------------------------------ B: the skycrane

def b():
    rig = [('torso', None, (0, Y, 0)), LOAD, ('wingL', 'torso', (0, 0.1, 0.30)), ('wingR', 'torso', (0, 0.17, -0.34)), ('wingL-rotorF', 'wingL', (0, 0.11, 0.0)), ('wingR-rotorB', 'wingR', (0, 0.13, 0.0))]
    m = Model('carrier-b', rig, girth=GIRTH)
    orange, grey, black, steel, olive = 0xd8721a, 0x5a636a, 0x1b1d20, 0x8a9198, 0x7a7f5c
    paint = P.worn(orange, 0x5a4a3a, 0.45, 10, 5)
    t_ = lambda o, c, f='paint', **k: m.put(o, c, f, 'torso', **k)
    # A cab at one end, an engine at the other, a girder between.
    t_(hull([(-0.09, Y - 0.09, 0.22), (0.09, Y - 0.09, 0.22), (-0.10, Y + 0.07, 0.20), (0.10, Y + 0.07, 0.20), (-0.075, Y - 0.10, 0.42), (0.075, Y - 0.10, 0.42), (-0.055, Y - 0.045, 0.50), (0.055, Y - 0.045, 0.50), (-0.08, Y + 0.075, 0.36), (0.08, Y + 0.075, 0.36)], 0.014, 3), paint)
    for s in S2: t_(hull([(s * 0.02, Y + 0.063, 0.392), (s * 0.072, Y + 0.063, 0.386), (s * 0.012, Y - 0.03, 0.502), (s * 0.055, Y - 0.03, 0.492), (s * 0.02, Y + 0.055, 0.375), (s * 0.07, Y + 0.055, 0.37)], 0.003, 1), 0xffb030, 'glow'); t_(hull([(s * 0.095, Y + 0.05, 0.25), (s * 0.095, Y + 0.05, 0.35), (s * 0.096, Y - 0.03, 0.25), (s * 0.088, Y - 0.03, 0.40), (s * 0.085, Y + 0.05, 0.25), (s * 0.08, Y - 0.03, 0.40)], 0.003, 1), 0x14202a, 'mask')
    t_(lat([(0, 0.055), (0.02, 0.05), (0.04, 0.02), (0.042, 0)], (0, Y - 0.095, 0.43), 'z', 20), black, 'polymer'); t_(ball((0, Y - 0.095, 0.462), 0.018, 12), 0xff2a1c, 'glow')
    for y, x in ((Y + 0.06, 0.06), (Y - 0.0, 0.075)):
        for s in S2: t_(tub((s * x, y, 0.24), (s * x * 0.9, y + (0.03 if y > Y + 0.03 else 0), -0.42), 0.015, 9), grey, 'steel')
    for i in range(6): z0, z1 = 0.20 - 0.10 * i, 0.15 - 0.10 * i; [t_(tub((s * 0.073, Y, z0), (s * 0.057, Y + 0.065, z1), 0.008, 7), grey, 'steel') for s in S2]; t_(tub((-0.073, Y, z0), (0.073, Y, z0), 0.008, 7), grey, 'steel')
    t_(bx((0.19, 0.15, 0.24), (0, Y + 0.075, -0.34), bev=0.03, seg=3), paint); [t_(bx((0.195, 0.012, 0.14), (0, Y + 0.03 + 0.03 * i, -0.34), bev=0.003), black, 'steel') for i in range(4)]; [t_(cable([(s * 0.085, Y + 0.07, -0.42), (s * 0.13, Y + 0.075, -0.50), (s * 0.14, Y + 0.10, -0.56)], [0.03, 0.032, 0.036], 12), 0x4a3a30, 'steel') for s in S2]; [t_(lat([(0, 0.032), (0.004, 0)], (s * 0.14, Y + 0.10, -0.56), 'z', 14, rot=(0.3, math.pi - s * 0.2, 0)), 0xff7a1a, 'glow') for s in S2]
    # Two great rotors, one over each end.
    for w, e, z, y0, y1 in (('wingL', 'F', 0.30, Y + 0.06, Y + 0.21), ('wingR', 'B', -0.34, Y + 0.13, Y + 0.30)):
        m.put(lat([(y0, 0.05), (y0 + 0.05, 0.036), (y1 - 0.02, 0.026), (y1, 0.03)], (0, 0, z), 'y', 16), black, 'steel', w); blades(m, (0, y1, z), 0.40, f'{w}-rotor{e}', 4, 0x2a2c31, w=0.045, hub=0.036); [m.put(L.place(bx((0.05, 0.010, 0.047), (0.35, 0, 0), rot=(0.28, 0, 0), bev=0.002), (0, y1, z), (0, math.tau * k / 4, 0)), 0xf0b41c, 'paint', f'{w}-rotor{e}') for k in range(4)]
    # Winch, legs like a crane fly's.
    t_(lat([(-0.05, 0.0), (-0.05, 0.05), (-0.042, 0.05), (-0.042, 0.035), (0.042, 0.035), (0.042, 0.05), (0.05, 0.05), (0.05, 0)], (0, Y - 0.05, -0.02), 'x', 22), steel, 'metal'); [t_(L.ring('turn', (0.012 * i - 0.03, Y - 0.05, -0.02), (0.036, 0.036), 0.010, 0.004, axis='x', segments=18), black, 'rubber') for i in range(6)]
    for s in S2:
        for z in (0.16, -0.22): t_(cable([(s * 0.07, Y, z), (s * 0.24, Y - 0.06, z * 1.1), (s * 0.29, Y - 0.30, z * 1.2)], [0.018, 0.016, 0.014], 9, 4), grey, 'steel'); t_(lat([(-0.02, 0), (-0.02, 0.042), (0.02, 0.042), (0.02, 0)], (s * 0.29, Y - 0.315, z * 1.2), 'x', 18), black, 'rubber')
        t_(bx((0.004, 0.05, 0.10), (s * 0.098, Y + 0.0, 0.29)), black, 'paint')
    # The load: an armoured crate with the gun already looking out.
    p_ = lambda o, c, f='steel': m.put(o, c, f, LOAD[0]); cy = Y - 0.40; box = P.worn(olive, 0x5a3a26, 0.5, 9)
    for s in S2: [p_(tub((s * 0.02, Y - 0.09, -0.02), (s * 0.13, cy + 0.12, z), 0.005, 6), black, 'rubber') for z in (-0.14, 0.12)]
    p_(ball((0, Y - 0.105, -0.02), (0.024, 0.03, 0.024), 12), steel, 'metal'); p_(K.refine(bx((0.32, 0.23, 0.36), (0, cy, -0.01), bev=0.014), 0.04), box, 'paint')
    for sx in S2:
        for z in (-0.18, 0.16): p_(bx((0.035, 0.25, 0.035), (sx * 0.155, cy, z), bev=0.006), black)
    for y in S2: [p_(bx((0.035, 0.03, 0.37), (sx * 0.155, cy + y * 0.115, -0.01), bev=0.006), black) for sx in S2]; [p_(bx((0.33, 0.03, 0.035), (0, cy + y * 0.115, z), bev=0.006), black) for z in (-0.18, 0.16)]
    p_(bx((0.20, 0.07, 0.01), (0, cy + 0.02, 0.172)), 0x0d0e10, 'rubber'); p_(lat([(0.12, 0.034), (0.30, 0.028), (0.305, 0.04), (0.37, 0.04), (0.372, 0.016)], (0.03, cy + 0.02, 0), 'z', 18), 0x3a3f46); p_(ball((-0.055, cy + 0.02, 0.176), 0.017, 12), 0xff2a1c, 'glow'); p_(K.slice_(K.refine(bx((0.25, 0.05, 0.006), (0, cy - 0.06, 0.173), bev=0), 0.03), [((0.0357 * k, cy - 0.06, 0), (1, 0.8, 0)) for k in range(-5, 6)]), lambda p: mix(0xe0a51e, black, (np.floor((p[:, 0] + 0.8 * (p[:, 1] - cy + 0.06)) / 0.0357) % 2 == 0) * 1.0), 'paint') if False else p_(K.text('LIVE', 0.06, 0.005, (0, cy - 0.06, 0.172)), 0xe0a51e, 'paint')
    for sx in S2: p_(K.text('13', 0.11, 0.005, (sx * 0.163, cy, -0.01), (0, sx * math.pi / 2, 0)), 0xd9d6cb, 'paint')
    p_(L.ring('mark', (0, cy, -0.1), (0.162, 0.117), 0.03, 0.004, axis='z', segments=4), P.HOSTILE, 'paint') if False else None
    return m


# ------------------------------------------------------------------ C: the brood jelly

def c():
    rig = [('torso', None, (0, Y, 0)), LOAD] + [(f'sway{i}', 'torso', (math.sin(math.tau * i / 8) * 0.22, 0.02, math.cos(math.tau * i / 8) * 0.22)) for i in range(8)]
    m = Model('carrier-c', rig, girth=GIRTH)
    rose, violet, pale, hot, acid = 0xd86a9a, 0x5a2a7a, 0xf0c8dc, 0xff4a7a, 0xffb84a
    # The bell: thick jelly over glowing organs.
    prof = [(-0.06, 0.30), (-0.05, 0.335), (0.0, 0.35), (0.07, 0.335), (0.14, 0.285), (0.195, 0.20), (0.225, 0.10), (0.235, 0.0)]
    o = K.refine(lat(prof, (0, Y + 0.05, 0), 'y', 48), 0.03); q = L.game_coords(o); t = np.arctan2(q[:, 0], q[:, 2]); r_ = np.hypot(q[:, 0], q[:, 2]); k = 1 + 0.045 * np.cos(t * 8) * K.smooth01(0.1, 0.33, r_); q[:, 0] *= k; q[:, 2] *= k; q[:, 1] += 0.012 * np.cos(t * 16) * K.smooth01(0.25, 0.34, r_); L.set_game_coords(o, q)
    m.put(o, lambda p: mix(mix(rose, violet, np.clip(0.2 + fbm(p, 7, 3, 3) + 1.2 * np.clip(Y + 0.09 - p[:, 1], 0, 1) * 4, 0, 1)), 0xfff0f6, np.clip(np.cos(np.arctan2(p[:, 0], p[:, 2]) * 8) * 3 - 2.2, 0, 1) * 0.6), 'wet', 'torso', wear=0)
    m.put(lat([(-0.055, 0.31), (0.0, 0.29), (0.05, 0.22), (0.07, 0.0)], (0, Y + 0.05, 0), 'y', 40), lambda p: mix(0x7a1e4a, hot, np.clip(1 - np.hypot(p[:, 0], p[:, 2]) / 0.24, 0, 1)), 'glow', 'torso')
    for i in range(8): t = math.tau * (i + 0.5) / 8; m.put(ball((math.sin(t) * 0.285, Y + 0.15, math.cos(t) * 0.285), (0.024, 0.024, 0.024), 12), acid, 'glow', 'torso'); m.put(ball((math.sin(t) * 0.306, Y + 0.153, math.cos(t) * 0.306), (0.010, 0.014, 0.010), 8), 0x1a0614, 'wet', 'torso')
    for i in range(40): t = math.tau * i / 40; m.put(cable([(math.sin(t) * 0.325, Y + 0.0, math.cos(t) * 0.325), (math.sin(t + 0.05) * 0.335, Y - 0.07, math.cos(t + 0.05) * 0.335), (math.sin(t) * 0.315, Y - 0.12 - 0.03 * (i % 3), math.cos(t) * 0.315)], [0.008, 0.006, 0.002], 5, 3), pale if i % 2 else rose, 'wet', 'torso')
    # Four arms wound round the egg, four trailing free.
    cy = Y - 0.36
    for i in range(8):
        t = math.tau * i / 8
        if i % 2: pts = [(math.sin(t) * 0.20, Y + 0.04, math.cos(t) * 0.20), (math.sin(t + 0.3) * 0.33, Y - 0.20, math.cos(t + 0.3) * 0.33), (math.sin(t + 0.1) * 0.30, Y - 0.45, math.cos(t + 0.1) * 0.30), (math.sin(t + 0.5) * 0.38, Y - 0.70, math.cos(t + 0.5) * 0.38), (math.sin(t + 0.8) * 0.34, Y - 0.90, math.cos(t + 0.8) * 0.34)]; rr = [0.036, 0.028, 0.02, 0.013, 0.002]
        else: pts = [(math.sin(t) * 0.13, Y + 0.04, math.cos(t) * 0.13), (math.sin(t + 0.3) * 0.19, Y - 0.14, math.cos(t + 0.3) * 0.19)] + [(math.sin(t + 0.3 + a_) * r_, cy + y, math.cos(t + 0.3 + a_) * r_) for a_, r_, y in ((0.7, 0.187, 0.06), (1.5, 0.19, -0.04), (2.2, 0.155, -0.13), (2.8, 0.08, -0.21))]; rr = [0.04, 0.034, 0.028, 0.024, 0.017, 0.003]
        m.put(cable(pts, rr, 9, 6), lambda p: mix(rose, violet, np.clip(0.2 + (Y - p[:, 1]) * 1.1 + 0.4 * fbm(p, 14), 0, 1)), 'wet', f'sway{i}' if i % 2 else LOAD[0])
        path = K.catmull(pts, 6); c_ = np.array((0, 0, 0))
        for j in range(3, len(path) - 5, 3): q = path[j]; d = np.array((-q[0], 0, -q[2])); d /= max(1e-6, np.linalg.norm(d)); w = np.interp(j / len(path), np.linspace(0, 1, len(rr)), rr); m.put(lat([(-0.004, w * 0.5), (0.006, w * 0.55), (0.004, w * 0.3)], tuple(q + d * w * 0.9), 'z', 9, rot=(0, math.atan2(d[0], d[2]), 0)), pale, 'wet', f'sway{i}' if i % 2 else LOAD[0]) if i % 2 else None
    # The egg, lit from inside; the gun a dark shape in it, its barrel already through.
    e = lambda o, c, f='wet': m.put(o, c, f, LOAD[0])
    f = Field(); f.add(E, (0, cy, 0), (0.15, 0.185, 0.15)); f.push(lambda p: -0.005 * fbm(p, 14, 2, 3)); 
    def yolk(p):
        gun = np.minimum(np.abs(p[:, 1] - cy - 0.02) - 0.035, np.abs(p[:, 0]) - 0.03); gun = np.where(np.abs(p[:, 1] - cy - 0.02) < 0.04, 0, 1) * np.where((np.abs(p[:, 0]) < 0.022) & (p[:, 1] < cy) & (p[:, 1] > cy - 0.13), 0, 1); c_ = mix(acid, 0xff5a2a, np.clip(0.4 + fbm(p, 9, 3, 5) + 1.5 * np.abs(p[:, 1] - cy), 0, 1)); return mix(mix(c_, 0x5a1020, np.clip(ridges(p, 11, 3), 0, 1) * 0.85), 0x3a0c18, (1 - gun) * 0.8)
    e(sculpt(f, (-0.2, cy - 0.24, -0.2), (0.2, cy + 0.24, 0.2), 0.0068, 5200), yolk, 'glow'); e(lat([(0.11, 0.042), (0.15, 0.05), (0.165, 0.036), (0.17, 0.026)], (0, cy + 0.02, 0), 'z', 12), pale); e(lat([(0.10, 0.024), (0.29, 0.021), (0.295, 0.032), (0.34, 0.032), (0.342, 0.013)], (0, cy + 0.02, 0), 'z', 16), 0x2c2f34, 'steel'); e(ball((0.045, cy + 0.075, 0.133), 0.016, 10), 0xff1a1a, 'glow')
    [e(spike((math.sin(t) * 0.10, cy - 0.13, math.cos(t) * 0.10), (math.sin(t) * 0.19, cy - 0.25, math.cos(t) * 0.19), 0.018), 0x2c2f34, 'steel') for t in (0.5, 2.6, 4.7)]
    m.put(L.ring('mark', (0, Y + 0.045, 0), (0.352, 0.352), 0.02, 0.004, segments=40), P.HOSTILE, 'cloth', 'torso') if False else None
    return m
