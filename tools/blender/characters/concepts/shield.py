"""SHIELD MAIN: walks in behind a shield that stops everything from the front, with a pistol round the side."""

import math

import numpy as np

import kit as K
import parts as P
from kit import B, E, R, Field, L, Model, ball, block, cable, cloth, fbm, hull, mix, noise, ridges, sculpt
from parts import S2, bx, lat, pan, side, spike, tub

W_ = 1.2
SX, HX = 0.26 * W_, 0.13 * W_
# The shield's own bone, and its middle.
CX, CY, CZ = -0.17, 1.24, 0.46
bones = lambda: L.humanoid_bones(W_, shield=True)


# ------------------------------------------------------------------ A: hiding behind the TV

def a():
    m = Model('shield-a', bones())
    card, dark, tape, navy, black = 0xb88a58, 0x8a6238, 0xd9c79a, 0x2c3a5e, 0x17181b
    kraft = lambda p: mix(mix(card, dark, np.clip(0.3 + fbm(p, 8, 3, 3), 0, 1) * 0.5), 0x5e4326, (np.abs(np.sin(p[:, 0] * 260)) < 0.12) * 0.25)

    # The television, on its side, still on.
    tv = lambda o, c, f='polymer', **k: m.put(o, c, f, 'shield', **k)
    w, h = 0.70, 1.18
    tv(bx((w, h, 0.035), (CX, CY, CZ + 0.02), bev=0.01), black)
    tv(bx((w * 0.72, h * 0.62, 0.05), (CX, CY - 0.08, CZ - 0.015), bev=0.02), 0x222428)
    tv(K.refine(bx((w - 0.035, h - 0.05, 0.004), (CX, CY + 0.006, CZ + 0.0385), bev=0), 0.03), lambda p: mix(0x0b2a6a, 0x123f8e, np.clip(1 - np.hypot(p[:, 0] - CX, p[:, 1] - CY) / 0.6, 0, 1)), 'glow', wear=0)
    z = CZ + 0.043
    tv(P.disc(0.25, 0.004, (CX, CY + 0.10, z), n=40, bev=0), 0xd9a514, 'glow')
    for s in S2:
        tv(cable([(CX + s * 0.17, CY + 0.13, z + 0.004), (CX + s * 0.115, CY + 0.205, z + 0.004), (CX + s * 0.06, CY + 0.13, z + 0.004)], 0.015, 8, 5, flat=0.3), 0x1a0f02, 'polymer')
        tv(P.disc(0.03, 0.004, (CX + s * 0.225, CY + 0.075, z + 0.005), n=16, bev=0), 0x3f9be0, 'glow')
    mouth = [(-0.165, 0.05), (0.165, 0.05), (0.14, -0.05), (0.075, -0.125), (0, -0.145), (-0.075, -0.125), (-0.14, -0.05)]
    tv(pan(mouth[::-1], 0.004, (CX, CY + 0.045, z + 0.003), bev=0), 0x4a1206, 'polymer')
    tv(bx((0.27, 0.032, 0.005), (CX, CY + 0.074, z + 0.006), bev=0.002), 0xe8e4d8, 'glow')
    tv(K.text('HA HA', 0.17, 0.004, (CX, CY - 0.27, z)), 0xd8dde6, 'glow')
    tv(K.text('SKILL ISSUE', 0.082, 0.004, (CX, CY - 0.40, z)), 0xb03030, 'glow')
    hit = np.array((CX + 0.19, CY - 0.16, z + 0.002))
    tv(P.disc(0.022, 0.006, tuple(hit), n=9, bev=0), 0x050608, 'rubber')
    rng = np.random.default_rng(5)
    for i in range(8):
        t = math.tau * i / 8 + rng.uniform(-0.2, 0.2)
        d = np.array((math.cos(t), math.sin(t), 0))
        e = rng.uniform(0.07, 0.13)
        q = hit + d * e
        q[0] = min(q[0], CX + w / 2 - 0.02)
        tv(cable([tuple(hit), tuple(hit + d * e * 0.5 + np.array((0.008, -0.008, 0))), tuple(q)], [0.004, 0.003, 0.001], 4, 2), 0xaec6e8, 'glow')
    tv(bx((0.05, 0.02, 0.006), (CX, CY - h / 2 + 0.013, CZ + 0.04), bev=0.002), 0xc8ccd0, 'metal')
    for s in S2:
        tv(bx((0.03, 0.5, 0.03), (CX + s * 0.14, CY, CZ - 0.05), bev=0.006), 0x6d747b, 'steel')
    tv(bx((0.3, 0.04, 0.03), (CX, CY + 0.0, CZ - 0.07), bev=0.008), 0x6d747b, 'steel')
    tv(cable([(CX - 0.2, CY - 0.35, CZ - 0.03), (CX - 0.24, 0.45, CZ - 0.06), (CX - 0.2, 0.2, CZ - 0.12), (CX - 0.28, 0.06, CZ - 0.2)], 0.009, 7), black, 'rubber')
    tv(bx((0.04, 0.05, 0.03), (CX - 0.285, 0.05, CZ - 0.21), rot=(0.4, 0.3, 0)), black, 'rubber')

    # Cardboard armour, taped together with real care.
    P.trunk(m, navy, W_, seed=4)
    K.sleeves(m, navy, (0.076, 0.066, 0.064, 0.052), puff=0.01, seed=4)
    P.trousers(m, 0x23304c, W_)
    K.boots(m, 0xe4e2dc, sole=0x9a1f22)
    m.put(K.refine(hull([(x, y, z_) for x, y, z_ in block(-0.235, 0.235, 0.98, 1.43, -0.17, 0.175)], 0.008), 0.06), kraft, 'cloth', 'torso')
    for s in S2:
        m.put(pan([(0, 0), (0.2, 0), (0.18, 0.12), (0.02, 0.12)], 0.008, (0.02 if s > 0 else -0.22, 0.985, 0.178), (2.5, 0, 0)), kraft, 'cloth', 'torso')
        o = K.refine(hull([(q[0] * s, q[1], q[2]) for q in [(0.2, 1.46, 0.12), (0.2, 1.46, -0.12), (0.41, 1.42, 0.12), (0.41, 1.42, -0.12), (0.43, 1.25, 0.13), (0.43, 1.25, -0.13), (0.39, 1.25, 0.13), (0.2, 1.41, 0.12)]], 0.006), 0.06)
        m.put(o, kraft, 'cloth', f'upper{side(s)}')
        x = s * HX
        m.put(lat([(0.13, 0.112), (0.37, 0.12), (0.37, 0.112), (0.13, 0.104)], (x, 0, 0.0), 'y', 4, rot=(0, math.pi / 4, 0), closed=True), kraft, 'cloth', f'shin{side(s)}')
        m.put(lat([(0.49, 0.142), (0.76, 0.152), (0.76, 0.144), (0.49, 0.134)], (x, 0, 0.012), 'y', 4, rot=(0, math.pi / 4, 0), closed=True), kraft, 'cloth', f'thigh{side(s)}')
    m.put(bx((0.06, 0.46, 0.36), (0, 1.205, 0.002), bev=0.004), tape, 'polymer', 'torso')
    for x in (0.12,):
        for dx in S2:
            m.put(pan([(-0.012, 0), (0.012, 0), (0.012, 0.06), (0.032, 0.06), (0, 0.1), (-0.032, 0.06), (-0.012, 0.06)], 0.004, (x + dx * 0.036, 1.10, 0.178), bev=0), 0x2a1a10, 'cloth', 'torso')
    m.put(K.text('FRAGILE', 0.066, 0.004, (0.0, 1.33, 0.186), (0, 0, 0.05)), 0xa3222e, 'cloth', 'torso')
    m.put(K.text('KNIGHT', 0.062, 0.004, (0.0, 1.27, 0.186), (0, 0, 0.05)), 0x2a1a10, 'cloth', 'torso')

    # Colander, swimming goggles, a scarf in the hostile red.
    P.head(m)
    m.put(P.dome((0, 1.70, -0.004), 0.142, 0.125, 32, rot=(-0.06, 0, 0)), 0xb9bec4, 'metal', 'head')
    m.put(L.ring('rim', (0, 1.70, -0.004), (0.14, 0.14), 0.012, 0.022, segments=32, rot=(-0.06, 0, 0)), 0xb9bec4, 'metal', 'head')
    for ring, el in ((14, 0.28), (12, 0.62), (8, 0.98), (4, 1.3)):
        for i in range(ring):
            t = math.tau * (i + 0.5 * (ring % 4 == 0)) / ring
            m.put(ball((math.sin(t) * math.cos(el) * 0.1405, 1.70 + math.sin(el) * 0.124, math.cos(t) * math.cos(el) * 0.1405 - 0.004), 0.0095, 8), 0x101113, 'rubber', 'head')
    for s in S2:
        m.put(L.ring('handle', (s * 0.175, 1.70, -0.004), (0.02, 0.03), 0.012, 0.008, segments=16), 0xb9bec4, 'metal', 'head')
        m.put(lat([(0, 0.032), (0.02, 0.03), (0.024, 0.024), (0.018, 0.022)], (s * 0.04, 1.672, 0.09), 'z', 20, rot=(0, s * 0.25, 0)), 0x1f6fb0, 'rubber', 'head')
        m.put(lat([(0.012, 0.024), (0.017, 0.0)], (s * 0.04, 1.672, 0.09), 'z', 20, rot=(0, s * 0.25, 0)), 0x7fd0ff, 'glow', 'head')
    m.put(L.ring('strap', (0, 1.672, 0), (0.101, 0.112), 0.018, 0.005, segments=28), 0x1f6fb0, 'rubber', 'head')
    f = Field(); f.add(K.torus, (0, 1.49, 0.0), (0, 1, 0.18), 0.09, 0.036); f.add(E, (0.09, 1.40, 0.13), (0.045, 0.1, 0.028), blend=0.03); f.push(cloth(0.007, 15, 12))
    m.put(sculpt(f, (-0.17, 1.28, -0.17), (0.17, 1.58, 0.2), 0.0068, 1300), P.HOSTILE, 'cloth', 'chest')
    K.gloves(m, 0xd9b23a, 'rubber')
    m.put(bx((0.05, 0.16, 0.025), (0.2, 0.93, 0.13), rot=(0.1, 0.4, 0.1), bev=0.006), black, 'polymer', 'hips')
    return m


# ------------------------------------------------------------------ B: the gatekeeper

def b():
    m = Model('shield-b', bones())
    iron, edge, navy, gold, mail = 0x4a525c, 0x828c96, 0x22335e, 0xc29a45, 0x5b6067
    rust = P.worn(iron, 0x6b3f28, 0.45, 11, 7)

    # The gate: planks behind iron bars, spiked at the foot, one lit slit.
    g = lambda o, c, f='steel', **k: m.put(o, c, f, 'shield', **k)
    w, y0, y1 = 0.40, 0.60, 1.62
    arch = [(-w, y0), (w, y0), (w, y1), *[(math.cos(t) * w, y1 + math.sin(t) * 0.24) for t in np.linspace(0.25, math.pi - 0.25, 11)], (-w, y1)]
    bend = lambda u, v: -0.55 * u * u
    planks = lambda p: mix(mix(0x4a3322, 0x2d1f16, np.clip(np.abs(noise(p, (40, 4, 40), 3)) * 1.4, 0, 1)), 0x14100c, (np.abs(((p[:, 0] - CX) / 0.1) % 1 - 0.5) > 0.45) * 0.9)
    o = K.refine(pan(arch, 0.035, (CX, 0, CZ + 0.02), bulge=bend, bev=0.004), 0.05)
    q = L.game_coords(o); q[:, 2] = np.where(q[:, 2] > CZ - 0.2, q[:, 2], q[:, 2]); L.set_game_coords(o, q)
    g(o, planks, 'wood')
    at = lambda x, y, dz=0.0: (CX + x, y, CZ + 0.045 + bend(x, y) + dz)
    rim = [(x * 0.985, y) for x, y in arch]
    g(cable([at(x, y) for x, y in rim + rim[:1]], 0.024, 8, 2), rust)
    for x in (-0.27, -0.135, 0.0, 0.135, 0.27):
        top = y1 + math.sqrt(max(0, 1 - (x / w) ** 2)) * 0.22
        g(cable([at(x, y0 - 0.06, 0.012), at(x, (y0 + top) / 2, 0.012), at(x, top, 0.012)], 0.0175, 8, 2), rust)
        g(spike(at(x, y0 - 0.05, 0.012), at(x, y0 - 0.17, 0.012), 0.026, sides=8), edge)
    for y in (0.72, 0.93, 1.14, 1.56, 1.72):
        half = w if y < y1 else w * 0.86
        g(cable([at(x, y, 0.026) for x in np.linspace(-half, half, 7)], 0.0165, 8, 2, flat=0.8), rust)
        for x in (-0.27, -0.135, 0.0, 0.135, 0.27):
            g(ball(at(x, y, 0.042), (0.021, 0.021, 0.014), 10), edge)
    for dy in S2:
        g(cable([at(x, 1.35 + dy * 0.052, 0.03) for x in np.linspace(-0.3, 0.3, 7)], 0.02, 8, 2), edge)
    g(cable([at(x, 1.35, 0.0) for x in np.linspace(-0.27, 0.27, 7)], 0.026, 8, 2, flat=0.35), 0xffa21f, 'glow')
    # A lion's head with the knocker in its mouth.
    f = Field()
    c = at(0, 1.03, 0.03)
    f.add(E, c, (0.075, 0.08, 0.05)); f.add(E, (c[0], c[1] - 0.025, c[2] + 0.035), (0.036, 0.032, 0.035), blend=0.02)
    for s in S2:
        f.cut(E, (c[0] + s * 0.03, c[1] + 0.018, c[2] + 0.045), (0.014, 0.01, 0.014), blend=0.006)
    f.push(lambda p: -0.012 * np.abs(np.sin(np.arctan2(p[..., 0] - c[0], p[..., 1] - c[1]) * 8)) * (np.hypot(p[..., 0] - c[0], p[..., 1] - c[1]) > 0.05))
    g(sculpt(f, (c[0] - 0.12, c[1] - 0.12, c[2] - 0.05), (c[0] + 0.12, c[1] + 0.12, c[2] + 0.1), 0.006, 1300), gold, 'metal')
    g(cable([(c[0] + math.sin(t) * 0.062, c[1] - 0.085 + math.cos(t) * 0.062, c[2] + 0.04) for t in np.linspace(0, math.tau, 18)], 0.011, 8, 2), gold, 'metal')

    # Mail and a navy tabard with the key on it, plate over the limbs.
    P.trunk(m, mail, W_, fold=0.002, finish='steel', seed=3)
    f = Field()
    f.add(P.skirt(1.38, 0.46, 0.19, 0.235, (0.0, 0.11), 7, 0.012, 0.008, 1.18, seed=2))
    f.cut(lambda p: 0.115 + 0.11 * np.clip((1.38 - p[..., 1]) / 0.35, 0, 1) - np.abs(p[..., 0]))
    f.keep(lambda p: np.abs(p[..., 0]) - 0.24)
    f2 = Field(); f2.add(P.skirt(1.06, 0.46, 0.182, 0.245, (0.0, 0.10), 7, 0.013, 0.008, 1.15, seed=2)); f2.push(cloth(0.004, (8, 5, 8), 5))
    m.put(sculpt(f2, (-0.32, 0.42, -0.32), (0.32, 1.1, 0.32), 0.0085, 3600), P.grimy(navy, low=0.45, high=0.7), 'cloth', ['hips', 'torso', 'thighL', 'thighR'])
    o = hull([(-0.15, 1.42, 0.10), (0.15, 1.42, 0.10), (0.21, 1.33, 0.09), (-0.21, 1.33, 0.09), (0.2, 1.08, 0.09), (-0.2, 1.08, 0.09), (0.07, 1.38, 0.165), (-0.07, 1.38, 0.165), (0.0, 1.24, 0.21), (0.13, 1.1, 0.145), (-0.13, 1.1, 0.145), (0, 1.05, 0.165)], 0.012)
    m.put(K.refine(o, 0.05), lambda p: mix(navy, 0x1a2748, np.clip(fbm(p, 10), 0, 1)), 'paint', 'chest')
    m.put(hull([(-0.19, 1.42, -0.09), (0.19, 1.42, -0.09), (0.2, 1.1, -0.09), (-0.2, 1.1, -0.09), (-0.1, 1.37, -0.165), (0.1, 1.37, -0.165), (0.1, 1.12, -0.155), (-0.1, 1.12, -0.155)], 0.012), iron, 'steel', 'chest')
    m.put(L.ring('key', (0.0, 1.32, 0.2), (0.026, 0.026), 0.01, 0.01, axis='z', segments=18), gold, 'metal', 'chest')
    m.put(bx((0.014, 0.12, 0.014), (0, 1.235, 0.212), bev=0.003), gold, 'metal', 'chest')
    for y in (1.19, 1.215):
        m.put(bx((0.036, 0.012, 0.012), (0.02, y, 0.213), bev=0.002), gold, 'metal', 'chest')
    m.put(L.ring('belt', (0, 1.03, 0), (0.185, 0.155), 0.05, 0.012, segments=32), 0x3a271a, 'leather', 'torso')
    K.sleeves(m, mail, (0.07, 0.06, 0.06, 0.05), finish='steel', fold=0.0015)
    P.trousers(m, mail, W_, finish='steel', fold=0.002)
    for s in S2:
        x, d = s * SX, side(s)
        for i, (y, r_, tilt) in enumerate(((1.40, 0.125, 0.5), (1.345, 0.118, 0.32), (1.29, 0.105, 0.2))):
            m.put(P.dome((x + s * 0.005, y - 0.035, 0), r_, r_ * 0.62, 22, (0.92, 1.0), (0, 0, -s * tilt)), iron if i % 2 else edge, 'steel', f'upper{d}')
        m.put(lat([(-0.05, 0.05), (0, 0.075), (0.05, 0.05)], (x, 1.06, 0.0), 'y', 14), edge, 'steel', f'fore{d}')
        m.put(lat([(1.0, 0.066), (0.86, 0.054), (0.84, 0.066), (0.825, 0.066)], (x, 0, 0.008), 'y', 16), iron, 'steel', f'fore{d}')
        hx = s * HX
        m.put(lat([(0.73, 0.098), (0.53, 0.088), (0.52, 0.08)], (hx, 0, 0.012), 'y', 18), iron, 'steel', f'thigh{d}')
        m.put(K.hull([(hx - 0.06, 0.40, 0.05), (hx + 0.06, 0.40, 0.05), (hx, 0.47, 0.1), (hx, 0.36, 0.11), (hx - 0.06, 0.46, 0.05), (hx + 0.06, 0.46, 0.05), (hx, 0.42, 0.135)], 0.008), edge, 'steel', f'shin{d}')
        m.put(lat([(0.37, 0.075), (0.27, 0.083), (0.14, 0.062), (0.12, 0.072)], (hx, 0, -0.002), 'y', 18), iron, 'steel', f'shin{d}')
    K.boots(m, 0x3b434c, sole=0x23272c, finish='steel', length=0.3, width=0.06)
    # The great helm.
    o = lat([(1.50, 0.10), (1.53, 0.122), (1.66, 0.135), (1.70, 0.137), (1.76, 0.128), (1.80, 0.10), (1.815, 0.05), (1.818, 0.0)], (0, 0, 0.0), 'y', 28, scale=(1, 1.12))
    m.put(K.refine(o, 0.04), rust, 'steel', 'head', wear=0)
    m.put(lat([(1.678, 0.139), (1.698, 0.139)], (0, 0, 0), 'y', 28, scale=(1, 1.12)), 0x0d0e10, 'rubber', 'head')
    m.put(K.refine(L.curved_panel('slit', 0.2, 0.012, 0.004, 0.14, centre=(0, 1.688, 0.158), bevel=0), 0.05), 0xffa21f, 'glow', 'head')
    m.put(bx((0.026, 0.27, 0.014), (0, 1.645, 0.151), rot=(-0.03, 0, 0), bev=0.005), gold, 'metal', 'head')
    m.put(L.curved_panel('brow', 0.27, 0.026, 0.01, 0.142, centre=(0, 1.718, 0.163), bevel=0.003), gold, 'metal', 'head')
    for s in S2:
        for i in range(8):
            m.put(ball((s * (0.035 + 0.018 * (i % 4)), 1.60 - 0.028 * (i // 4), 0.150 - 0.006 * (i % 4)), 0.006, 6), 0x0d0e10, 'rubber', 'head')
    f = Field(); f.limb([(0, 1.82, 0.06), (0, 1.92, 0.0), (0, 1.93, -0.1), (0, 1.84, -0.2), (0, 1.68, -0.24)], [0.02, 0.045, 0.055, 0.048, 0.012], blend=0.02); f.push(lambda p: -0.013 * np.abs(noise(p, (50, 12, 14), 4)))
    m.put(sculpt(f, (-0.1, 1.62, -0.33), (0.1, 2.02, 0.12), 0.0072, 1500), P.HOSTILE, 'fur', 'head')
    K.gloves(m, iron, 'steel', scale=1.12)
    K.armband(m, 1.2, r=0.085)
    return m


# ------------------------------------------------------------------ C: the shellback

def c():
    m = Model('shield-c', bones() + [(f'sway{i}', 'chest', (s * 0.13, 0.12 - 0.11 * (i % 2), -0.12)) for i, s in enumerate((-1, -1, 1, 1))], sigma=0.026)
    shell, deep, pale, bone, raw = 0x3f6f8c, 0x1d3550, 0xc9b9a4, 0xd9cfb6, 0x8a2f2c
    def crust(p):
        c_ = mix(shell, deep, np.clip(0.35 + fbm(p, 6, 3, 4), 0, 1))
        c_ = mix(c_, 0xb8643a, np.clip(ridges(p, 7, 9), 0, 1) * 0.55)
        return mix(c_, 0x9fb8b4, np.clip(fbm(p, 26, 2, 12) * 1.6 - 0.6, 0, 0.8))
    soft = P.flesh(pale, 0x8a8a96, 0x4a5a72)

    # The claw: a slab of shell taller than the body, a second finger closing on it.
    f = Field()
    f.add(E, (CX, CY - 0.10, CZ), (0.42, 0.56, 0.13))
    f.add(E, (CX - 0.02, CY + 0.16, CZ + 0.01), (0.40, 0.40, 0.13), blend=0.1)
    f.limb([(CX - 0.20, CY + 0.36, CZ + 0.02), (CX - 0.30, CY + 0.60, CZ + 0.03), (CX - 0.12, CY + 0.82, CZ + 0.05)], [0.16, 0.10, 0.012], blend=0.08)
    f.limb([(CX + 0.22, CY + 0.32, CZ + 0.02), (CX + 0.30, CY + 0.50, CZ + 0.03), (CX + 0.17, CY + 0.72, CZ + 0.05)], [0.13, 0.085, 0.01], blend=0.05)
    f.cut(E, (CX, CY - 0.05, CZ - 0.16), (0.36, 0.62, 0.14), blend=0.03)
    def lumps(p):
        r = np.hypot((p[..., 0] - CX), (p[..., 1] - CY + 0.62) * 0.85)
        return -0.016 * np.sin(r * 34) * (p[..., 2] > CZ) - 0.012 * fbm(p, 9, 3, 5) - 0.01 * ridges(p, 7, 9)
    f.push(lumps)
    m.put(sculpt(f, (CX - 0.52, CY - 0.72, CZ - 0.2), (CX + 0.52, CY + 0.88, CZ + 0.24), 0.0105, 8500), crust, 'wet', 'shield')
    rng = np.random.default_rng(6)
    for i in range(5):
        for s, (x0, y0, x1, y1) in ((-1, (-0.17, 0.44, -0.12, 0.76)), (1, (0.15, 0.42, 0.17, 0.66))):
            t = (i + 0.4) / 5
            q = np.array((CX + x0 + (x1 - x0) * t - s * 0.03 * math.sin(t * 3), CY + y0 + (y1 - y0) * t, CZ + 0.03))
            m.put(spike(q, q + np.array((-s * 0.055 * (1.1 - t * 0.6), 0.01, 0.0)), 0.026 * (1.1 - 0.5 * t)), bone, 'bone', 'shield')
    for i in range(24):
        t = math.tau * i / 24
        q = np.array((CX + math.cos(t) * 0.41, CY - 0.10 + math.sin(t) * 0.54, CZ + 0.02))
        if q[1] > CY + 0.25:
            continue
        d = np.array((math.cos(t) * 0.09, math.sin(t) * 0.09, 0.03))
        m.put(spike(q - d * 0.4, q + d * rng.uniform(0.7, 1.1), 0.026), lambda p: mix(0xb8643a, bone, np.clip(fbm(p, 20) + 0.5, 0, 1)), 'bone', 'shield')
    # Barnacles, and three eyes that opened between them.
    for x, y, r_ in ((-0.2, 0.1, 0.05), (-0.13, 0.19, 0.035), (-0.27, 0.0, 0.032), (0.16, -0.32, 0.055), (0.23, -0.24, 0.035), (0.08, -0.40, 0.032), (0.2, 0.18, 0.04), (-0.22, -0.40, 0.045), (-0.13, -0.47, 0.03), (0.27, 0.05, 0.028)):
        z_ = CZ + 0.13 * math.sqrt(max(0.1, 1 - (x / 0.42) ** 2 - ((y + 0.02) / 0.62) ** 2)) + 0.008
        rot = (0.2 - y * 0.5, x * 1.1, 0)
        m.put(lat([(-0.01, r_), (r_ * 0.6, r_ * 0.72), (r_ * 0.95, r_ * 0.5), (r_ * 0.8, r_ * 0.34), (r_ * 0.3, r_ * 0.2), (r_ * 0.25, 0.0)], (CX + x, CY + y, z_), 'z', 11, rot=rot), lambda p, z_=z_, r_=r_: mix(0x8f8a78, 0xe6dfca, np.clip((p[:, 2] - z_) / r_, 0, 1)), 'bone', 'shield')
    for x, y, r_ in ((0.02, 0.12, 0.052), (0.075, -0.09, 0.036), (-0.08, -0.17, 0.042)):
        z_ = CZ + 0.128
        m.put(lat([(-0.01, r_ * 1.5), (0.02, r_ * 1.25), (0.026, r_ * 0.95)], (CX + x, CY + y, z_), 'z', 20), raw, 'wet', 'shield')
        m.put(ball((CX + x, CY + y, z_ + 0.004), r_, 20), 0xffb43a, 'glow', 'shield')
        m.put(ball((CX + x, CY + y, z_ + r_ * 0.97), (r_ * 0.8, r_ * 0.2, r_ * 0.12), 14), 0x0b0706, 'wet', 'shield')

    # The body behind it: plates over the shoulders and belly, soft in between.
    P.trunk(m, soft, W_, (0.215, 0.18, 0.15), (0.15, 0.15, 0.115), fold=0, finish='wet', extra=lambda f: f.push(lambda p: -0.006 * fbm(p, 12, 3, 4)))
    for i in range(6):
        y = 1.36 - i * 0.082
        o = L.curved_panel('plate', 0.35 - 0.03 * i, 0.10, 0.016, 0.17, centre=(0, y, 0.175 - 0.012 * i), rot=(-0.22, 0, 0), cols=12, rows=3, bevel=0.005)
        m.put(K.refine(o, 0.04), crust, 'wet', 'chest' if i < 3 else 'torso', wear=0)
    f = Field()
    f.add(E, (0, 1.28, -0.10), (0.27, 0.27, 0.14)); f.cut(E, (0, 1.26, 0.03), (0.25, 0.3, 0.15), blend=0.02)
    f.push(lambda p: -0.014 * np.sin(p[..., 1] * 60) - 0.008 * fbm(p, 10, 3, 5))
    m.put(sculpt(f, (-0.33, 0.98, -0.29), (0.33, 1.60, 0.02), 0.009, 3000), crust, 'wet', 'chest')
    P.arms(m, soft, (0.075, 0.066, 0.056, 0.062, 0.042), 'wet', w=W_)
    for s in S2:
        x = s * SX
        o = P.dome((x + s * 0.01, 1.35, 0), 0.13, 0.115, 20, (0.95, 1.1), (0, 0, -s * 0.45))
        m.put(K.refine(o, 0.04), crust, 'wet', f'upper{side(s)}')
        for i in range(3):
            m.put(spike((x + s * (0.03 + 0.03 * i), 1.45 - 0.035 * i, -0.02), (x + s * (0.07 + 0.055 * i), 1.54 - 0.055 * i, -0.05), 0.02), bone, 'bone', f'upper{side(s)}')
        m.put(lat([(1.02, 0.06), (0.95, 0.077), (0.84, 0.055)], (x, 0, 0.01), 'y', 12), crust, 'wet', f'fore{side(s)}')
    # Four walking legs folded on its back.
    for i, s in enumerate((-1, -1, 1, 1)):
        y = 1.32 - 0.11 * (i % 2)
        a_ = (s * 0.13, y, -0.12)
        k_ = (s * (0.42 + 0.04 * (i % 2)), y + 0.30 - 0.22 * (i % 2), -0.30)
        e_ = (s * (0.62 - 0.02 * (i % 2)), y + 0.02 - 0.18 * (i % 2), -0.34)
        t_ = (s * (0.66 - 0.05 * (i % 2)), y - 0.26 - 0.12 * (i % 2), -0.26)
        for u, v, r0, r1 in ((a_, k_, 0.036, 0.034), (k_, e_, 0.036, 0.026), (e_, t_, 0.026, 0.003)):
            m.put(cable([u, tuple((np.array(u) + np.array(v)) / 2), v], [r0, (r0 + r1) * 0.56, r1], 8, 3), crust, 'wet', f'sway{i}')
    # Eyes on stalks over a mouth of feelers.
    f = Field()
    f.add(E, (0, 1.62, 0.01), (0.12, 0.10, 0.115)); f.add(R, (0, 1.58, -0.02), (0, 1.44, -0.03), 0.085, 0.1, blend=0.04)
    f.push(lambda p: -0.006 * fbm(p, 16, 2, 8))
    m.put(sculpt(f, (-0.16, 1.4, -0.16), (0.16, 1.75, 0.16), 0.0075, 1400), soft, 'wet', ['head', 'chest'])
    o = P.dome((0, 1.635, -0.005), 0.145, 0.105, 24, (1, 1.1), (0.12, 0, 0)); m.put(K.refine(o, 0.03), crust, 'wet', 'head')
    for s in S2:
        m.put(cable([(s * 0.05, 1.70, 0.07), (s * 0.075, 1.79, 0.10), (s * 0.085, 1.85, 0.10)], [0.02, 0.014, 0.016], 9), soft, 'wet', 'head')
        m.put(ball((s * 0.086, 1.875, 0.105), 0.034, 18), 0xffb43a, 'glow', 'head')
        m.put(ball((s * 0.086, 1.875, 0.1365), (0.024, 0.008, 0.005), 12), 0x0b0706, 'wet', 'head')
        m.put(cable([(s * 0.10, 1.68, 0.09), (s * 0.24, 1.82, 0.16), (s * 0.40, 1.78, 0.14)], [0.009, 0.006, 0.001], 6), 0xb8643a, 'wet', 'head')
    for i in range(9):
        x = (i - 4) * 0.022
        m.put(cable([(x, 1.59, 0.115 - abs(x) * 0.3), (x * 1.3, 1.53, 0.15), (x * 1.1 + 0.01 * math.sin(i), 1.44 + 0.02 * (i % 3), 0.14)], [0.017, 0.013, 0.002], 7), raw if i % 2 else pale, 'wet', 'head')
    P.trousers(m, 0x2d3444, W_, bottom=0.36, tris=2000)
    f = Field()
    for s in S2:
        x = s * HX
        f.limb([(x, 0.44, 0.01), (x, 0.24, -0.005), (x, 0.08, 0.0)], [0.062, 0.058, 0.044], blend=0.02)
        for k in (-1, 0, 1):
            f.limb([(x, 0.07, 0.02), (x + k * 0.05, 0.045, 0.11), (x + k * 0.06, 0.012, 0.17)], [0.042, 0.026, 0.008], blend=0.02)
    m.put(sculpt(f, (-0.3, 0, -0.1), (0.3, 0.5, 0.22), 0.0075, 1500), crust, 'wet', ['shinL', 'shinR', 'footL', 'footR'])
    K.gloves(m, soft, 'wet', scale=1.1)
    K.armband(m, 1.2, r=0.089)
    return m
