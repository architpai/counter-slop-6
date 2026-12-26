"""THE RUBBERBANDER: freezes, snaps six metres sideways, carries on shooting."""

import math

import numpy as np

import kit as K
import parts as P
from kit import B, E, R, Field, L, Model, ball, block, cable, cloth, fbm, hull, mix, noise, ridges, sculpt
from parts import S2, bx, lat, pan, side, spike, tub

CYAN, TEAL = 0x5ff0ff, 0x1f8490


# ------------------------------------------------------------------ A: one bar of wifi

def a():
    m = Model('rubberbander-a', L.humanoid_bones(1.0) + [('spinZ', 'head', (0, 0.15, 0.13)), ('swayT', 'hips', (0, 0.06, -0.12)), ('swayL', 'chest', (-0.12, 0.2, -0.24)), ('swayR', 'chest', (0.12, 0.2, -0.24))])
    white, grey, black, hood = 0xe9ecee, 0xa9b1b7, 0x15171a, 0x2a8f9c
    P.trunk(m, hood, 1.0, fold=0.007, seed=23)
    K.sleeves(m, hood, (0.08, 0.07, 0.068, 0.054), seed=23, puff=0.012)
    P.trousers(m, 0x2a2f36, 1.0, (0.097, 0.092, 0.08, 0.07)); K.boots(m, 0xe9ecee, sole=0x1fb4c4, length=0.29, width=0.057, height=0.15)
    # The router: a glossy shell strapped to the chest, its lights not looking good.
    o = hull([(-0.19, 1.37, 0.11), (0.19, 1.37, 0.11), (0.2, 1.10, 0.11), (-0.2, 1.10, 0.11), (-0.17, 1.355, 0.185), (0.17, 1.355, 0.185), (0.18, 1.12, 0.20), (-0.18, 1.12, 0.20)], 0.018, 3); m.put(o, white, 'polymer', 'chest')
    m.put(bx((0.33, 0.05, 0.012), (0, 1.155, 0.199), rot=(0.06, 0, 0), bev=0.005), black, 'polymer', 'chest')
    for i in range(6): m.put(bx((0.022, 0.012, 0.006), (-0.125 + i * 0.05, 1.157, 0.207), bev=0.003), CYAN if i < 1 else 0xff3a1c if i == 1 else 0x3a3f44, 'glow' if i < 2 else 'polymer', 'chest')
    for i in range(9):
        m.put(bx((0.15 - 0.012 * abs(i - 4) * 0, 0.006, 0.006), (-0.075 if i % 2 * 0 else -0.082, 1.225 + i * 0.013, 0.196 - i * 0.0006), bev=0.002), 0x9aa3a9, 'polymer', 'chest')
    for r_, col in ((0.026, CYAN), (0.05, 0x5a646b), (0.074, 0x5a646b)):    # one bar
        m.put(cable([(0.09 + math.sin(t) * r_, 1.235 + math.cos(t) * r_, 0.197) for t in np.linspace(-0.75, 0.75, 9)], 0.0075, 7, 2), col, 'glow' if col == CYAN else 'polymer', 'chest')
    m.put(ball((0.09, 1.232, 0.196), (0.010, 0.010, 0.006), 10), CYAN, 'glow', 'chest')
    for s in S2: m.put(L.strap('strap', [(s * 0.13, 1.37, 0.15), (s * 0.14, 1.47, 0.05), (s * 0.13, 1.46, -0.05), (s * 0.12, 1.3, -0.15), (s * 0.17, 1.12, -0.1), (s * 0.195, 1.12, 0.08)], 0.04, 0.009, None, (0, 0.3, 1)), black, 'cloth', 'chest')
    # Four aerials off the back plate.
    m.put(bx((0.34, 0.30, 0.07), (0, 1.27, -0.17), bev=0.02, seg=3), white, 'polymer', 'chest')
    for i in range(4): m.put(bx((0.045, 0.035, 0.012), (-0.095 + 0.063 * i, 1.16, -0.207), bev=0.004), 0xe8c04a if i else black, 'polymer', 'chest')
    for s, d in ((-1, 'L'), (1, 'R')):
        for k, (x, tilt, tall) in enumerate(((0.13, 0.24, 0.72), (0.06, 0.05, 0.80))):
            b = np.array((s * x, 1.40, -0.21)); u = np.array((s * math.sin(tilt), math.cos(tilt), -0.06))
            m.put(ball(tuple(b), 0.026, 12), grey, 'polymer', f'sway{d}')
            m.put(cable([tuple(b), tuple(b + u * tall * 0.5), tuple(b + u * tall)], [0.024, 0.021, 0.016], 10, flat=0.62), black, 'polymer', f'sway{d}')
            m.put(ball(tuple(b + u * tall), (0.017, 0.012, 0.012), 10), CYAN, 'glow', f'sway{d}')
    # The head: a black glass visor with the wheel still turning.
    f = Field(); f.add(E, (0, 1.665, 0.0), (0.132, 0.15, 0.135)); f.add(R, (0, 1.6, -0.01), (0, 1.46, -0.01), 0.085, 0.10, blend=0.05); f.cut(E, (0, 1.665, 0.13), (0.108, 0.118, 0.055), blend=0.012); f.push(cloth(0.006, (13, 9, 13), 4))
    m.put(sculpt(f, (-0.18, 1.4, -0.18), (0.18, 1.86, 0.18), 0.0072, 2600), hood, 'cloth', ['head', 'chest'])
    m.put(ball((0, 1.665, 0.062), (0.112, 0.122, 0.055), 30), black, 'mask', 'head')
    c = (0, 1.67, 0.121)
    for i in range(10):
        t = math.tau * i / 10; k = i / 9
        m.put(ball((c[0] + math.sin(t) * 0.058, c[1] + math.cos(t) * 0.058, c[2]), (0.006 + 0.0075 * k,) * 2 + (0.006,), 10), tuple(np.array(K.rgb(CYAN)) * (0.15 + 0.85 * k)), 'glow', 'spinZ')
    m.put(K.text('LAG', 0.034, 0.003, (0, 1.583, 0.112), (0.35, 0, 0)), CYAN, 'glow', 'head')
    for s in S2:
        m.put(lat([(-0.018, 0.0), (-0.018, 0.046), (0.012, 0.046), (0.02, 0.036), (0.02, 0.0)], (s * 0.142, 1.665, 0), 'x', 22, rot=(0, 0 if s > 0 else math.pi, 0)), white, 'polymer', 'head')
        m.put(cable([(s * 0.03, 1.47, 0.115), (s * 0.04, 1.40, 0.155), (s * 0.045, 1.33, 0.205)], 0.006, 6), white, 'cloth', 'chest')
    # The cable that came out.
    tail = [(0, 0.95, -0.12), (0.04, 0.80, -0.26), (-0.05, 0.62, -0.32), (0.05, 0.42, -0.36), (0.12, 0.26, -0.44), (0.05, 0.20, -0.54)]
    m.put(cable(tail, 0.014, 9), 0x2f7fd8, 'rubber', 'swayT')
    e = np.array(tail[-1]); m.put(bx((0.034, 0.026, 0.05), tuple(e + (-0.012, 0.0, -0.02)), rot=(0.1, 0.55, 0), bev=0.004), 0xdfe8ee, 'polymer', 'swayT'); m.put(bx((0.010, 0.012, 0.04), tuple(e + (-0.012, 0.018, -0.015)), rot=(0.3, 0.55, 0), bev=0.002), 0xdfe8ee, 'polymer', 'swayT')
    m.put(L.ring('belt', (0, 0.985, 0), (0.172, 0.13), 0.045, 0.01, segments=30), black, 'leather', 'hips')
    for i in range(3): m.put(cable([(-0.19 + 0.01 * math.cos(3 * t), 0.90 + math.cos(t) * (0.075 - 0.008 * i), 0.05 + math.sin(t) * (0.06 - 0.008 * i)) for t in np.linspace(0, math.tau, 15)], 0.008, 6, 2), (0x2f7fd8, 0xe8c04a, 0xe9ecee)[i], 'rubber', 'hips')
    K.gloves(m, black, 'leather'); K.armband(m, 1.2, r=0.091)
    return m


# ------------------------------------------------------------------ B: the slingshot

def b():
    m = Model('rubberbander-b', L.humanoid_bones(1.0), sigma=0.024)
    suit, steel, band, pad, black = 0x2c3f4a, 0x7d8890, 0x18b4c0, 0xd8dee2, 0x17191c
    P.trunk(m, suit, 1.0, (0.198, 0.18, 0.135), (0.158, 0.15, 0.12), fold=0.003, finish='leather', seed=25)
    K.sleeves(m, suit, (0.072, 0.06, 0.06, 0.048), finish='leather', fold=0.002, seed=25)
    P.trousers(m, suit, 1.0, (0.09, 0.084, 0.067, 0.06), fold=0.003, finish='leather')
    # The frame: a yoke round the shoulders and a great steel Y behind them.
    st = lambda o, c, f='steel', b_='chest', **k: m.put(o, c, f, b_, **k)
    st(hull([(-0.12, 1.42, -0.12), (0.12, 1.42, -0.12), (0.08, 1.05, -0.12), (-0.08, 1.05, -0.12), (-0.10, 1.40, -0.2), (0.10, 1.40, -0.2), (0.06, 1.07, -0.18), (-0.06, 1.07, -0.18)], 0.014), 0x3a4248)
    for s in S2:
        root, knee, tip = np.array((s * 0.07, 1.34, -0.18)), np.array((s * 0.36, 1.56, -0.24)), np.array((s * 0.50, 2.02, -0.16))
        for u, v, w0, w1 in ((root, knee, 0.042, 0.034), (knee, tip, 0.034, 0.022)):
            d = v - u; n = np.linalg.norm(d); side_ = np.array((d[1], -d[0], 0)) / math.hypot(d[0], d[1])
            pts = [tuple(p + side_ * w * e + np.array((0, 0, z))) for p, w in ((u, w0), (v, w1)) for e in S2 for z in (-0.022, 0.022)]
            st(hull(pts, 0.007), band if v is tip else steel, 'paint' if v is tip else 'steel')
        for q, r_ in ((root, 0.05), (knee, 0.046)):
            st(lat([(-0.036, 0.0), (-0.036, r_), (0.036, r_), (0.036, 0.0)], tuple(q), 'z', 20), 0x3a4248); st(lat([(0.036, r_ * 0.5), (0.044, r_ * 0.4), (0.046, 0.0)], tuple(q), 'z', 14), 0xb8bdc2, 'metal')
        st(cable([tuple(root + (s * 0.06, -0.02, 0.0)), tuple((root + knee) / 2 + (s * 0.03, -0.07, 0)), tuple(knee + (s * 0.02, -0.03, 0))], 0.012, 8), 0xb8bdc2, 'metal')
        st(lat([(-0.03, 0.028), (0.03, 0.028)], tuple(tip), 'x', 18), black, 'rubber')
        # The bands, stretched to a pouch at the small of the back and to hooks on the chest.
        for off in (-0.012, 0.012):
            st(cable([tuple(tip + (off, 0.02, 0)), (s * 0.34 + off, 1.60, -0.36), (s * 0.13 + off, 1.16, -0.38)], [0.013, 0.0095, 0.012], 8, flat=0.7), CYAN if off > 0 else band, 'glow' if off > 0 else 'rubber')
            st(cable([tuple(tip + (0, 0.0, off + 0.02)), (s * 0.36, 1.68, 0.06 + off), (s * 0.145, 1.33, 0.155 + off * 0.4)], [0.012, 0.0085, 0.011], 8, flat=0.7), band, 'rubber')
        st(lat([(0, 0.03), (0.02, 0.028), (0.026, 0.0)], (s * 0.145, 1.33, 0.135), 'z', 16), 0xb8bdc2, 'metal')
        st(L.strap('harness', [(s * 0.145, 1.33, 0.14), (s * 0.15, 1.45, 0.06), (s * 0.14, 1.45, -0.06), (s * 0.08, 1.35, -0.13)], 0.045, 0.012, None, (0, 0.3, 1)), black, 'leather')
        st(L.strap('harness', [(s * 0.145, 1.33, 0.143), (s * 0.06, 1.18, 0.15), (0, 1.12, 0.145)], 0.045, 0.012, None, (0, 0, 1)), black, 'leather')
        d_ = side(s); x = s * 0.26
        m.put(P.dome((x + s * 0.01, 1.355, 0), 0.105, 0.085, 20, rot=(0, 0, -s * 0.4)), pad, 'polymer', f'upper{d_}'); m.put(lat([(-0.05, 0.05), (0, 0.068), (0.05, 0.05)], (x, 1.06, -0.008), 'y', 14), pad, 'polymer', f'fore{d_}'); m.put(lat([(0.99, 0.072), (0.86, 0.063)], (x, 0, 0.008), 'y', 16), band, 'polymer', f'fore{d_}')
        m.put(L.curved_panel('cuisse', 0.14, 0.2, 0.018, 0.1, centre=(s * 0.13, 0.66, 0.112), bevel=0.006), pad, 'polymer', f'thigh{d_}'); m.put(L.curved_panel('greave', 0.12, 0.24, 0.018, 0.08, centre=(s * 0.13, 0.29, 0.086), bevel=0.006), pad, 'polymer', f'shin{d_}'); m.put(ball((s * 0.13, 0.43, 0.06), (0.062, 0.07, 0.045), 16), band, 'polymer', f'shin{d_}')
        for z, y in ((-0.045, -0.0), (0.06, 0.0), (0.16, 0.0)): m.put(lat([(-0.022, 0.0), (-0.022, 0.03), (0.022, 0.03), (0.022, 0.0)], (s * 0.13, 0.03, z), 'x', 16), CYAN if z > 0.1 else black, 'rubber', f'foot{d_}')
    f = Field(); f.add(B, (0, 1.13, -0.375), (0.13, 0.055, 0.02), 0.02); f.push(lambda p: -0.6 * p[..., 0] ** 2 * 0 + cloth(0.003, 14, 3)(p)); st(sculpt(f, (-0.18, 1.05, -0.42), (0.18, 1.21, -0.33), 0.0068, 600), 0x5a3a26, 'leather')
    m.put(P.disc(0.05, 0.02, (0, 1.12, 0.155)), steel, 'steel', 'torso'); m.put(P.disc(0.028, 0.008, (0, 1.12, 0.168)), CYAN, 'glow', 'torso')
    for s in S2:      # skates
        f = Field(); x = s * 0.13; f.add(E, (x, 0.105, 0.06), (0.056, 0.05, 0.12)); f.add(R, (x, 0.12, -0.02), (x, 0.24, -0.02), 0.056, 0.062, blend=0.03); f.cut(B, (x, -0.04, 0), (0.2, 0.1, 0.4)); m.put(sculpt(f, (x - 0.09, 0.05, -0.1), (x + 0.09, 0.3, 0.2), 0.0065, 800), pad, 'polymer', [f'shin{side(s)}', f'foot{side(s)}']); m.put(bx((0.05, 0.03, 0.26), (x, 0.052, 0.055)), steel, 'steel', f'foot{side(s)}')
    # Crash helmet: teardrop, one stripe, a wide glowing visor.
    f = Field(); f.add(E, (0, 1.68, 0.0), (0.137, 0.15, 0.15)); f.limb([(0, 1.71, -0.05), (0, 1.70, -0.17), (0, 1.665, -0.29)], [0.125, 0.085, 0.012], blend=0.05); f.add(E, (0, 1.60, 0.07), (0.10, 0.07, 0.09), blend=0.04); f.add(R, (0, 1.6, -0.01), (0, 1.47, -0.01), 0.075, 0.072, blend=0.02); f.cut(E, (0, 1.69, 0.15), (0.13, 0.048, 0.07), blend=0.008)
    planes = [((x, 0, 0), (1, 0, 0)) for x in (-0.032, 0.032)] + [((0, 1.535, 0), (0, 1, 0))]
    m.put(K.slice_(sculpt(f, (-0.18, 1.42, -0.32), (0.18, 1.86, 0.2), 0.0072, 3200), planes), lambda p: mix(mix(pad, band, (np.abs(p[:, 0]) < 0.032) * 1.0), suit, (p[:, 1] < 1.535) * 1.0), 'polymer', ['head', 'chest'], crisp=True)
    m.put(ball((0, 1.69, 0.055), (0.122, 0.05, 0.085), 28), CYAN, 'glow', 'head')
    for i in range(5): m.put(bx((0.008, 0.03, 0.01), ((i - 2) * 0.02, 1.585, 0.157 - 0.004 * abs(i - 2)), rot=(-0.2, 0, 0), bev=0.002), black, 'rubber', 'head')
    K.gloves(m, black, 'leather'); K.armband(m, 1.2, r=0.080)
    return m


# ------------------------------------------------------------------ C: out of sync

def c():
    m = Model('rubberbander-c', L.humanoid_bones(1.0), sigma=0.022)
    dark, mid, red = 0x27343d, 0x4f6670, 0xff3a5a
    # One body, cut into slices, each slice where the game last thought it was.
    def figure(grow=0.0):
        f = Field()
        f.add(E, (0, 1.27, 0), (0.198, 0.18, 0.13)); f.add(E, (0, 1.05, 0), (0.145, 0.16, 0.108), blend=0.07); f.add(E, (0, 0.91, 0), (0.152, 0.10, 0.115), blend=0.05)
        for s in S2:
            f.add(E, (s * 0.175, 1.385, 0), (0.09, 0.07, 0.078), blend=0.05); f.add(E, (s * 0.075, 1.31, 0.09), (0.08, 0.055, 0.045), blend=0.03)
            for k in range(3): f.add(E, (s * 0.036, 1.16 - 0.065 * k, 0.088), (0.034, 0.028, 0.02), blend=0.014)
        f.add(R, (0, 1.42, -0.01), (0, 1.56, 0.0), 0.075, 0.062, blend=0.04); f.add(E, (0, 1.68, 0.005), (0.098, 0.128, 0.112), blend=0.03); f.add(E, (0, 1.60, 0.05), (0.066, 0.06, 0.062), blend=0.03)
        f.add(E, (0, 1.665, 0.112), (0.016, 0.03, 0.02), blend=0.018)
        for s in S2: f.cut(E, (s * 0.038, 1.69, 0.115), (0.026, 0.016, 0.022), blend=0.01)
        f.cut(E, (0, 1.595, 0.12), (0.034, 0.022, 0.03), blend=0.008)
        return f
    def limbs(leg):
        f = Field()
        for s in S2:
            if leg:
                x = s * 0.13; f.limb([(x * 0.75, 0.86, 0), (x, 0.63, 0.012), (x, 0.42, 0.01), (x, 0.28, -0.012), (x, 0.09, 0)], [0.092, 0.085, 0.06, 0.063, 0.045], blend=0.03); f.add(E, (x, 0.05, 0.06), (0.05, 0.05, 0.12), blend=0.03)
            else:
                x = s * 0.26; f.limb([(x - s * 0.05, 1.385, 0), (x, 1.35, 0), (x + s * 0.006, 1.2, 0.003), (x, 1.06, 0), (x, 0.97, 0.006), (x, 0.82, 0.012)], [0.066, 0.07, 0.06, 0.05, 0.055, 0.036], blend=0.03)
        if leg: f.cut(B, (0, -0.1, 0), (1, 0.1, 1))
        return f
    rng = np.random.default_rng(19)
    seams = lambda p: mix(mix(dark, mid, np.clip(0.4 + fbm(p, 6, 2, 3), 0, 1)), 0x9fb8c2, (np.abs(((p[:, 0] + p[:, 2]) * 14) % 1 - 0.5) > 0.47) * 0.5)
    def sliced(make, lo, hi, cuts, bones_, sway, tris, seed):
        r_ = np.random.default_rng(seed)
        for i, (y0, y1) in enumerate(zip(cuts, cuts[1:])):
            f = make(); f.keep(B, (0, (y0 + y1) / 2, 0), (1, (y1 - y0) / 2 - 0.006, 1), blend=0.002)
            o = sculpt(f, (lo[0], y0 - 0.02, lo[1]), (hi[0], y1 + 0.02, hi[1]), 0.0075, tris, smooth=1)
            big = r_.random() < 0.34
            dx, dz = r_.normal(0, sway * (2.2 if big else 0.55)), r_.normal(0, sway * (1.3 if big else 0.4))
            weight_at = L.game_coords(o).copy(); w = dict(zip(bones_, m.skin(weight_at, bones_).T))
            if big:       # where it was a moment ago
                g = L.duplicate(o, 'ghost'); 
                for v in g.data.vertices: v.co += v.normal * 0.002
                L.place(g, (-dx * 0.9, 0, -dz * 0.9)); m.put(g, CYAN if dx > 0 else red, 'glow', lambda p, w=w: w)
                m.parts[-1]['ghost'] = True
            L.place(o, (dx, 0, dz)); m.put(o, seams, 'leather', lambda p, w=w: w)
    cuts = [0.80, 0.90, 0.965, 1.06, 1.11, 1.20, 1.27, 1.33, 1.42, 1.50, 1.56, 1.625, 1.665, 1.715, 1.76, 1.84]
    sliced(figure, (-0.32, -0.2), (0.32, 0.2), cuts, K.TRUNK + ['head'], 0.021, 1100, 5)
    sliced(lambda: limbs(False), (-0.38, -0.12), (0.38, 0.12), [0.79, 0.87, 0.94, 1.03, 1.10, 1.19, 1.27, 1.35, 1.47], ['chest', 'upperL', 'foreL', 'upperR', 'foreR'], 0.013, 700, 8)
    sliced(lambda: limbs(True), (-0.26, -0.14), (0.26, 0.24), [-0.01, 0.10, 0.17, 0.27, 0.36, 0.46, 0.55, 0.65, 0.73, 0.82], K.LEGS + ['footL', 'footR'], 0.016, 800, 12)
    # The light between the slices: a thinner body inside.
    for make, lo, hi, b_, y in ((figure, (-0.32, 0.8, -0.2), (0.32, 1.84, 0.2), K.TRUNK + ['head'], 1300), (lambda: limbs(False), (-0.38, 0.79, -0.12), (0.38, 1.47, 0.12), ['chest', 'upperL', 'foreL', 'upperR', 'foreR'], 700), (lambda: limbs(True), (-0.26, 0.0, -0.14), (0.26, 0.86, 0.24), K.LEGS + ['footL', 'footR'], 900)):
        f = make(); f.push(lambda p: 0.0145); m.put(sculpt(f, lo, hi, 0.009, y), CYAN, 'glow', b_)
    # Two pairs of eyes, a hand's width apart; a missing-texture patch.
    for s in S2:
        m.put(ball((s * 0.038, 1.692, 0.103), 0.014, 10), 0xffffff, 'glow', 'head'); m.put(ball((s * 0.038 + 0.05, 1.706, 0.12), (0.012, 0.012, 0.006), 10), red, 'glow', 'head')
    n = 6
    for i in range(n):
        for j in range(n):
            x, y = (i - 2.5) * 0.026 - 0.09, 1.27 + (j - 2.5) * 0.026
            z = 0.158 - 1.6 * (x) ** 2 - 0.6 * (y - 1.29) ** 2
            m.put(bx((0.026, 0.026, 0.008), (x, y, z), rot=(0, x * 2.6, 0), bev=0), 0xe020d0 if (i + j) % 2 else 0x101012, 'polymer', 'chest')
    # Pieces of him that have not arrived.
    for i in range(26):
        t = rng.uniform(0, math.tau); r_ = rng.uniform(0.24, 0.52); y = rng.uniform(0.25, 1.85); k = rng.uniform(0.012, 0.036)
        m.put(bx((k * rng.uniform(1, 3), k, k), (math.sin(t) * r_ * 0.95, y, math.cos(t) * r_ * 0.45), bev=0.002, seg=1), (CYAN, red, mid)[i % 3], 'glow' if i % 3 < 2 else 'polymer', 'chest' if y > 0.9 else 'hips')
    K.gloves(m, seams, 'leather'); K.armband(m, 1.23, r=0.076)
    return m
