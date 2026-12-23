"""THE HITBOX: boss. Charges, and wipes out everything standing close to it. Drawn 2.6 times over."""

import math

import numpy as np

import kit as K
import parts as P
from bomber import BLOB, _legs
from kit import B, E, R, Field, L, Model, ball, block, cable, cloth, fbm, hull, mix, noise, ridges, sculpt
from parts import S2, bx, lat, pan, side, spike, tub


# ------------------------------------------------------------------ A: debug mode

def a():
    m = Model('hitbox-a', L.blob_bones([('lid', 'torso', (0, 0.62, -0.02))]), girth={'*': 0.05, 'hips': 0.06, 'torso': 0.2})
    skin, joint, black, green, mag, cyan = 0xe8b04a, 0x3a3f46, 0x15171a, 0x4dff6a, 0xff3ad0, 0x4ae0ff
    quarter = lambda c, r, n, bone, k=1.0: [m.put(L.place(pan([(0, 0)] + [(math.cos(t) * r, math.sin(t) * r) for t in np.linspace(math.pi / 2 * i, math.pi / 2 * (i + 1), 8)], 0.005, bev=0), c, n), black if i % 2 else 0xf2e25a, 'polymer', bone) for i in range(4)]
    # The dummy: a big yellow doll with seams, bolts and targets.
    f = Field(); f.add(E, (0, 0.80, 0.0), (0.235, 0.25, 0.165)); f.add(E, (0, 0.62, 0), (0.20, 0.13, 0.15), blend=0.06); f.add(E, (0, 0.52, 0), (0.19, 0.09, 0.14), blend=0.03)
    for s in S2: f.add(E, (s * 0.24, 0.93, 0), (0.10, 0.085, 0.095), blend=0.05)
    f.push(lambda p: 0.006 * (np.abs(p[..., 1] - 0.66) < 0.008)); m.put(sculpt(f, (-0.4, 0.4, -0.22), (0.4, 1.12, 0.22), 0.0085, 4200), lambda p: mix(P.worn(skin, 0xb87a2a, 0.5, 8)(p), black, (np.abs(p[:, 1] - 0.66) < 0.012) * 1.0), 'polymer', 'torso')
    quarter((0, 0.86, 0.162), 0.07, (0, 0, 0), 'torso'); quarter((0, 0.86, -0.165), 0.07, (0, math.pi, 0), 'torso'); [quarter((s * 0.305, 0.955, 0.055), 0.036, (0, s * 0.9, 0), 'torso') for s in S2]
    m.put(K.text('NPC 001', 0.055, 0.004, (-0.02, 0.60, 0.157), (0.1, 0, 0)), black, 'polymer', 'torso'); m.put(L.strap('seatbelt', [(-0.22, 1.0, 0.07), (-0.10, 0.90, 0.155), (0.06, 0.74, 0.168), (0.18, 0.60, 0.11)], 0.05, 0.008, None, (0, 0, 1)), joint, 'cloth', 'torso')
    f = Field(); f.add(E, (0, 1.25, 0.0), (0.155, 0.17, 0.165)); f.add(E, (0, 1.17, 0.07), (0.10, 0.075, 0.09), blend=0.05); f.add(E, (0, 1.235, 0.155), (0.022, 0.04, 0.03), blend=0.03)
    for s in S2: f.cut(E, (s * 0.058, 1.275, 0.165), (0.045, 0.028, 0.04), blend=0.02)
    f.cut(E, (0, 1.155, 0.17), (0.065, 0.008, 0.03), blend=0.008); m.put(sculpt(f, (-0.2, 1.05, -0.2), (0.2, 1.46, 0.22), 0.0078, 2600), P.worn(skin, 0xb87a2a, 0.45, 9), 'polymer', 'lid'); m.put(lat([(1.0, 0.075), (1.03, 0.085), (1.06, 0.07), (1.09, 0.085), (1.12, 0.075)], (0, 0, 0), 'y', 22), joint, 'rubber', 'torso')
    [quarter((s * 0.153, 1.30, 0.0), 0.05, (0, s * math.pi / 2, 0), 'lid') for s in S2]; quarter((0, 1.37, 0.118), 0.036, (-0.85, 0, 0), 'lid')
    for s in S2: [m.put(L.place(bx((0.045, 0.011, 0.006), (0, 0, 0), bev=0.002), (s * 0.058, 1.275, 0.133), (0, 0, k * math.pi / 4)), black, 'polymer', 'lid') for k in (1, -1)]
    for s, d in ((-1, 'L'), (1, 'R')):
        x = s * 0.42; m.put(ball((x - s * 0.02, 0.92, 0), 0.074, 20), joint, 'steel', f'upper{d}'); m.put(lat([(0.88, 0.055), (0.80, 0.066), (0.70, 0.054)], (x, 0, 0), 'y', 18), skin, 'polymer', f'upper{d}'); m.put(ball((x, 0.665, 0), 0.054, 16), joint, 'steel', f'fore{d}'); m.put(lat([(0.63, 0.05), (0.56, 0.058), (0.47, 0.044)], (x, 0, 0), 'y', 18), skin, 'polymer', f'fore{d}')
        f = Field(); f.add(E, (x, 0.415, 0.01), (0.04, 0.055, 0.055)); [f.limb([(x, 0.40, 0.01 + 0.03 * k), (x - s * 0.01, 0.335, 0.015 + 0.036 * k)], [0.02, 0.017], blend=0.012) for k in (-1, 0, 1)]; f.limb([(x - s * 0.02, 0.43, 0.05), (x - s * 0.04, 0.385, 0.08)], [0.02, 0.016], blend=0.012); m.put(sculpt(f, (x - 0.09, 0.29, -0.09), (x + 0.09, 0.5, 0.13), 0.0072, 700), skin, 'polymer', f'fore{d}')
        lx = s * 0.16; m.put(ball((lx, 0.44, 0), 0.072, 18), joint, 'steel', f'thigh{d}'); m.put(lat([(0.41, 0.07), (0.33, 0.076), (0.22, 0.062)], (lx, 0, 0), 'y', 18), skin, 'polymer', f'thigh{d}'); m.put(ball((lx, 0.18, 0.005), 0.06, 16), joint, 'steel', f'shin{d}'); m.put(lat([(0.16, 0.055), (0.05, 0.062)], (lx, 0, 0), 'y', 18), skin, 'polymer', f'shin{d}'); m.put(hull([(lx + a_, y, z) for a_, y, z in ((-0.065, 0, -0.08), (0.065, 0, -0.08), (-0.07, 0, 0.16), (0.07, 0, 0.16), (-0.05, 0.09, -0.06), (0.05, 0.09, -0.06), (-0.055, 0.05, 0.14), (0.055, 0.05, 0.14))], 0.018, 3), black, 'rubber', f'shin{d}')
    # The box. Glowing edges, far too generous.
    def wire(lo, hi, col, r, bone, ticks=False):
        c_ = [np.array((x, y, z)) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]
        for i, p in enumerate(c_):
            for j in range(i + 1, 8):
                if sum(abs(p - c_[j]) > 1e-6) == 1: m.put(tub(tuple(p), tuple(c_[j]), r, 6), col, 'glow', bone)
            m.put(bx((r * 4.2,) * 3, tuple(p), bev=0), col, 'glow', bone)
    wire((-0.58, 0.05, -0.42), (0.58, 1.50, 0.42), green, 0.0095, 'torso'); wire((-0.21, 1.07, -0.23), (0.21, 1.47, 0.27), 0xff3a2a, 0.0075, 'lid'); wire((-0.31, 0.46, -0.21), (0.31, 1.04, 0.215), mag, 0.0065, 'torso')
    for s, d in ((-1, 'L'), (1, 'R')): wire((s * 0.42 - 0.085, 0.32, -0.09), (s * 0.42 + 0.085, 0.99, 0.12), cyan, 0.0055, f'upper{d}') if False else wire((s * 0.42 - 0.085, 0.32, -0.09), (s * 0.42 + 0.085, 0.64, 0.12), cyan, 0.0055, f'fore{d}'); wire((s * 0.16 - 0.09, 0.0, -0.10), (s * 0.16 + 0.09, 0.2, 0.18), cyan, 0.0055, f'shin{d}')
    for i in range(5): z = 0.42; m.put(tub((-0.58, 0.05 + 0.29 * i, z), (0.58, 0.05 + 0.29 * i, z), 0.0028, 5), green, 'glow', 'torso') if 0 < i < 5 else None; m.put(tub((-0.58 + 0.29 * i, 0.05, z), (-0.58 + 0.29 * i, 1.50, z), 0.0028, 5), green, 'glow', 'torso') if 0 < i < 4 else None
    m.put(K.text('HITBOX  350%', 0.085, 0.004, (0.0, 1.575, 0.42)), green, 'glow', 'torso'); [m.put(tub((-0.58, 0.05, 0.42), tuple(np.array((-0.58, 0.05, 0.42)) + np.array(d) * 0.17), 0.013, 8), c_, 'glow', 'torso') for d, c_ in (((-1, 0, 0), 0xff3a2a), ((0, 0, 1), 0x4a7aff))]
    m.put(L.ring('band', (-0.42, 0.79, 0), (0.066, 0.066), 0.05, 0.008, segments=22), P.HOSTILE, 'cloth', 'upperL')
    return m


# ------------------------------------------------------------------ B: the bunker

def b():
    m = Model('hitbox-b', L.blob_bones([('lid', 'torso', (0, 0.70, -0.24))]), girth=BLOB)
    con, stain, rebar, moss = 0x9a9890, 0x4c4a44, 0x7a4a2a, 0x5a6a34
    def concrete(p): c_ = mix(mix(con, 0x7d7b72, np.clip(0.4 + fbm(p, 6, 3, 3), 0, 1)), stain, np.clip(noise(p * np.array((1, 0.15, 1)), 13, 4) * 1.4 - 0.2, 0, 0.8) * 0.8); return mix(c_, moss, np.clip(fbm(p, 9, 3, 12) * 1.6 - 0.5, 0, 0.7) * K.smooth01(0.9, 0.5, p[:, 1]))
    t_ = lambda o, c, f='bone', b_='torso', **k: m.put(o, c, f, b_, **k)
    # Four walls, sloped, chipped, cast in planks.
    f = Field(); f.add(lambda p: np.maximum(np.maximum(np.abs(p[..., 0]) - (0.50 - 0.09 * (p[..., 1] - 0.4)), np.abs(p[..., 2]) - (0.40 - 0.09 * (p[..., 1] - 0.4))), np.abs(p[..., 1] - 0.82) - 0.40)); f.cut(B, (0, 0.99, 0.40), (0.31, 0.045, 0.20), blend=0.02); f.cut(B, (0, 0.99, 0.47), (0.36, 0.085, 0.10), blend=0.03); [f.cut(B, (s * 0.47, 0.99, 0), (0.14, 0.04, 0.2), blend=0.02) for s in S2]
    rng = np.random.default_rng(8)
    for i in range(22): t = rng.integers(0, 4); u, y = rng.uniform(-0.42, 0.42), rng.uniform(0.45, 1.2); q = ((u, y, 0.37 * (1 if t == 0 else -1)) if t < 2 else (0.46 * (1 if t == 2 else -1), y, u * 0.8)); r_ = rng.uniform(0.025, 0.06); f.cut(E, q, (r_, r_, r_), blend=0.016)
    for sx in S2:
        for sz in S2: f.cut(E, (sx * 0.46, 1.22 + 0.02 * sz, sz * 0.36), (0.085, 0.09, 0.08), blend=0.02) if (sx, sz) != (1, 1) else None
    f.push(lambda p: 0.006 * (np.abs(((p[..., 1]) / 0.085) % 1 - 0.5) > 0.46) - 0.006 * fbm(p, 11, 3, 5)); m.put(sculpt(f, (-0.6, 0.36, -0.5), (0.6, 1.28, 0.5), 0.0112, 9500), concrete, 'bone', 'torso')
    for x, z in ((-0.42, 0.31), (-0.39, 0.34), (0.42, -0.31), (0.44, -0.28), (-0.40, -0.31)): t_(cable([(x, 1.12, z), (x * 1.02, 1.25, z * 1.02), (x * 1.06 + 0.02, 1.33, z * 1.1)], 0.011, 7), rebar, 'steel')
    # The slit, and what looks out of it.
    t_(bx((0.62, 0.09, 0.02), (0, 0.99, 0.22), bev=0.002), 0x0a0a0b, 'rubber'); [t_(L.place(bx((0.105, 0.028, 0.012), (0, 0, 0)), (s * 0.12, 0.99, 0.236), (0, 0, -s * 0.24)), 0xff5a1a, 'glow') for s in S2]
    t_(lat([(0, 0.04), (0.2, 0.036), (0.21, 0.052), (0.29, 0.052), (0.30, 0.026)], (0.0, 0.985, 0.24), 'z', 22), 0x33363a, 'steel'); t_(lat([(0.296, 0.025), (0.298, 0)], (0.0, 0.985, 0.24), 'z', 14), 0xff7a1a, 'glow')
    for r_, col, k in ((0.20, 0xd9d6cb, 0), (0.155, P.HOSTILE, 1), (0.105, 0xd9d6cb, 2), (0.055, P.HOSTILE, 3)): o = K.refine(P.disc(r_, 0.006, (0, 0, 0), n=48, bev=0), 0.03); L.place(o, (0, 0.665, 0.392 + 0.0035 * k), (-0.09, 0, 0)); t_(o, P.worn(col, 0x8d8b82, 0.75, 17, 3 + k), 'bone')
    t_(K.text('06', 0.17, 0.008, (0.482, 0.72, 0.0), (0, math.pi / 2, 0)), 0xd9d6cb, 'paint'); t_(K.text('NO CAMPING', 0.075, 0.008, (0, 0.86, -0.372), (0.09, math.pi, 0)), 0xd9d6cb, 'paint'); t_(bx((0.26, 0.38, 0.03), (0, 0.60, -0.385), rot=(0.09, 0, 0), bev=0.008), P.worn(0x5a6046, 0x6b3a22, 0.8, 10), 'steel'); t_(L.ring('wheel', (0, 0.60, -0.42), (0.055, 0.055), 0.014, 0.012, axis='z', segments=22), 0x33363a, 'steel')
    # A roof that lifts: hatch, periscope, sandbags, wire.
    l_ = lambda o, c, f='bone': m.put(o, c, f, 'lid')
    f = Field(); f.add(B, (0, 1.265, 0.0), (0.45, 0.045, 0.37), 0.02); f.add(E, (0, 1.29, 0), (0.30, 0.13, 0.26), blend=0.05); f.push(lambda p: -0.007 * fbm(p, 11, 3, 5)); f.cut(E, (0.44, 1.31, 0.36), (0.12, 0.08, 0.12), blend=0.02); m.put(sculpt(f, (-0.52, 1.2, -0.44), (0.52, 1.46, 0.44), 0.0112, 3800), concrete, 'bone', 'lid'); l_(lat([(0, 0.13), (0.025, 0.13), (0.04, 0.115), (0.045, 0)], (0, 1.405, 0), 'y', 28), 0x4c5239, 'steel'); l_(L.ring('handle', (0, 1.465, 0), (0.035, 0.035), 0.012, 0.01, axis='z', segments=16), 0x33363a, 'steel')
    l_(cable([(0.22, 1.34, 0.10), (0.22, 1.55, 0.10), (0.22, 1.60, 0.13), (0.22, 1.60, 0.19)], 0.03, 14), 0x4c5239, 'steel'); l_(lat([(0, 0.026), (0.006, 0)], (0.22, 1.60, 0.19), 'z', 16), 0xff5a1a, 'glow')
    for i, (x, z, y, r_) in enumerate(((-0.33, 0.29, 1.335, 0.05), (-0.10, 0.31, 1.335, -0.04), (0.13, 0.30, 1.335, 0.06), (-0.38, 0.08, 1.335, 1.5), (-0.38, -0.15, 1.335, 1.62), (0.36, -0.13, 1.335, 1.5), (-0.22, 0.29, 1.395, -0.05), (0.02, 0.30, 1.395, 0.08), (-0.37, -0.03, 1.395, 1.57))): f = Field(); f.add(B, (0, 0, 0), (0.105, 0.036, 0.062), 0.034); f.push(cloth(0.006, 18, i)); o = sculpt(f, (-0.15, -0.08, -0.11), (0.15, 0.08, 0.11), 0.0092, 420); L.place(o, (x, y, z), (0.05, r_, 0)); l_(o, lambda p: mix(0xa89870, 0x6a5a3c, np.clip(fbm(p, 14) + 0.3, 0, 1)), 'cloth')
    w_ = [(0.30 * math.cos(t) * 1.45, 1.40 + 0.0 * t, -0.33 + 0.03 * math.sin(3 * t)) for t in np.linspace(0.3, math.pi - 0.3, 9)]; base = K.catmull(w_, 6); l_(cable([tuple(np.array(base[min(len(base) - 1, int(i / 6))]) + np.array((0, math.sin(i * 1.05) * 0.045, math.cos(i * 1.05) * 0.045))) for i in range(6 * len(base))], 0.0045, 4, 1), 0x7d8388, 'metal'); l_(cable([(-0.30, 1.30, -0.25), (-0.33, 1.65, -0.28), (-0.38, 1.98, -0.36)], [0.014, 0.009, 0.004], 7), 0x17181a, 'rubber'); l_(pan([(0, 0), (0.17, 0.035), (0, 0.09)], 0.005, (-0.375, 1.84, -0.345), (0, 0.4, 0), bev=0), P.HOSTILE, 'cloth')
    # Arms of girder and rubble, legs like bridge piers.
    for s, d in ((-1, 'L'), (1, 'R')):
        x = s * 0.60 * 0.95; m.put(lat([(-0.10, 0), (-0.10, 0.095), (0.05, 0.095), (0.05, 0)], (x - s * 0.02, 0.90, 0), 'x', 24), 0x33363a, 'steel', f'upper{d}'); m.put(bx((0.10, 0.28, 0.13), (x + s * 0.01, 0.77, 0), bev=0.014), P.worn(0x5a6046, 0x6b3a22, 0.7, 10), 'steel', f'upper{d}'); m.put(lat([(-0.065, 0), (-0.065, 0.07), (0.065, 0.07), (0.065, 0)], (x, 0.66, 0), 'x', 20), 0x33363a, 'steel', f'fore{d}')
        f = Field(); f.add(B, (x, 0.45, 0.02), (0.075, 0.125, 0.10), 0.03); f.push(lambda p: -0.012 * fbm(p, 12, 3, 4)); [f.cut(E, (x + s * 0.09, 0.40 + 0.1 * k, 0.1 - 0.12 * k), (0.045, 0.045, 0.045), blend=0.016) for k in range(2)]; m.put(sculpt(f, (x - 0.16, 0.25, -0.17), (x + 0.16, 0.66, 0.2), 0.0098, 1500), concrete, 'bone', f'fore{d}'); [m.put(cable([(x + dx, 0.36, z), (x + dx * 1.3, 0.24, z * 1.3), (x + dx * 0.8, 0.18, z * 1.5)], 0.0115, 7), rebar, 'steel', f'fore{d}') for dx, z in ((0.03, 0.06), (-0.03, 0.02), (0.02, -0.04))]
        lx = s * 0.20; m.put(hull([(lx + a_ * 0.10, 0.42, z * 0.12) for a_ in S2 for z in S2] + [(lx + a_ * 0.085, 0.20, z * 0.10) for a_ in S2 for z in S2], 0.014), concrete, 'bone', f'thigh{d}'); m.put(lat([(-0.10, 0), (-0.10, 0.065), (0.10, 0.065), (0.10, 0)], (lx, 0.19, 0.01), 'x', 20), 0x33363a, 'steel', f'shin{d}'); m.put(K.refine(hull([(lx + a_ * 0.09, 0.18, z) for a_ in S2 for z in (-0.09, 0.09)] + [(lx + a_ * 0.135, 0.0, z) for a_ in S2 for z in (-0.15, 0.22)] + [(lx + a_ * 0.13, 0.06, z) for a_ in S2 for z in (-0.14, 0.2)], 0.014), 0.06), concrete, 'bone', f'shin{d}')
    return m


# ------------------------------------------------------------------ C: the loot chest

def c():
    m = Model('hitbox-c', L.blob_bones([('lid', 'torso', (0, 0.44, -0.30)), ('jaw', 'torso', (0, 0.36, 0.1))]), girth=BLOB, sigma=0.03)
    wood, dark, gold, gum, hide, violet = 0x6b4226, 0x2e1a10, 0xd0a032, 0xa82a3a, 0x6a5a86, 0xb06bff
    plank = lambda p: mix(mix(wood, dark, np.clip(np.abs(noise(p, (5, 26, 26), 3)) * 1.5, 0, 1)), 0x150c08, (np.abs((p[:, 1] / 0.105) % 1 - 0.5) > 0.455) * 0.9); tarn = P.worn(gold, 0x6a4a1c, 0.6, 12); t_ = lambda o, c, f='metal', b_='torso', **k: m.put(o, c, f, b_, **k)
    X, Z, y0, y1 = 0.50, 0.34, 0.36, 0.92; th = 0.05
    for lo, hi in (((-X, y0, -Z), (X, y0 + th, Z)), ((-X, y0, Z - th), (X, y1, Z)), ((-X, y0, -Z), (X, y1 + 0.02, -Z + th)), ((-X, y0, -Z), (-X + th, y1, Z)), ((X - th, y0, -Z), (X, y1, Z))): t_(K.refine(bx(tuple(np.subtract(hi, lo)), tuple(np.add(hi, lo) / 2), bev=0.009), 0.05), plank, 'wood')
    for x in (-0.44, -0.16, 0.16, 0.44): t_(bx((0.062, y1 - y0 + 0.02, 0.022), (x, (y0 + y1) / 2, Z + 0.006), bev=0.006), tarn); t_(bx((0.062, y1 - y0, 0.022), (x, (y0 + y1) / 2, -Z - 0.006), bev=0.006), tarn); [t_(ball((x, y, Z + 0.02), (0.017, 0.017, 0.010), 10), gold) for y in (0.42, 0.56, 0.70, 0.84)]
    for s in S2: [t_(bx((0.022, y1 - y0, 0.07), (s * (X + 0.006), (y0 + y1) / 2, z), bev=0.006), tarn) for z in (-0.24, 0.24)]
    t_(bx((2 * X + 0.03, 0.05, 0.03), (0, y0 + 0.02, Z + 0.008), bev=0.007), tarn)
    # The lid, half a barrel, thrown back and lined with teeth.
    ang = -0.62; hinge = np.array((0, 0.94, -0.30)); l_ = lambda o, c, f='metal', b_='lid', **k: m.put(L.place(L.place(o, tuple(-hinge)), tuple(hinge), (ang, 0, 0)), c, f, b_, **k)
    arc = [(math.cos(t) * Z, math.sin(t) * 0.27) for t in np.linspace(0, math.pi, 17)]; inn = [(math.cos(t) * (Z - 0.05), math.sin(t) * 0.22) for t in np.linspace(math.pi, 0, 17)]
    o = pan([(u, v) for u, v in arc + inn], 2 * X, (0, 0.95, 0), plane='zy', bev=0.006); l_(K.refine(o, 0.05), lambda p: mix(mix(wood, dark, np.clip(np.abs(noise(p, (5, 26, 26), 3)) * 1.5, 0, 1)), 0x150c08, (np.abs((np.arctan2(p[:, 1] - 1.02, p[:, 2] + 0.14) / 0.30) % 1 - 0.5) > 0.45) * 0.8), 'wood')
    for s in S2: l_(K.refine(pan(arc, 0.045, (s * (X - 0.022), 0.95, 0), plane='zy', bev=0.006), 0.06), plank, 'wood')
    for x in (-0.44, -0.16, 0.16, 0.44): l_(pan([(math.cos(t) * (Z + 0.018), math.sin(t) * 0.288) for t in np.linspace(0, math.pi, 17)] + [(math.cos(t) * (Z - 0.005), math.sin(t) * 0.265) for t in np.linspace(math.pi, 0, 17)], 0.062, (x, 0.95, 0), plane='zy', bev=0.004), tarn)
    l_(bx((2 * X + 0.03, 0.045, 0.03), (0, 0.965, Z + 0.006), bev=0.007), tarn); l_(bx((0.13, 0.15, 0.035), (0, 0.985, Z + 0.024), bev=0.014), tarn); l_(P.disc(0.022, 0.04, (0, 1.0, Z + 0.028), n=16), 0x150c08, 'rubber'); l_(bx((0.018, 0.05, 0.04), (0, 0.97, Z + 0.028), bev=0.002), 0x150c08, 'rubber')
    # Gums and teeth, both rows.
    rng = np.random.default_rng(5)
    f = Field(); f.limb([(-X + 0.03, 0.915, -0.2), (-X + 0.035, 0.92, Z - 0.05), (0, 0.925, Z - 0.03), (X - 0.035, 0.92, Z - 0.05), (X - 0.03, 0.915, -0.2)], [0.042] * 5, blend=0.02); f.push(lambda p: -0.010 * fbm(p, 18, 2, 3)); t_(sculpt(f, (-X - 0.06, 0.84, -0.27), (X + 0.06, 1.0, Z + 0.06), 0.0092, 2200), gum, 'wet')
    f = Field(); f.limb([(-X + 0.04, 0.945, -0.15), (-X + 0.04, 0.945, Z - 0.05), (0, 0.94, Z - 0.03), (X - 0.04, 0.945, Z - 0.05), (X - 0.04, 0.945, -0.15)], [0.036] * 5, blend=0.02); f.push(lambda p: -0.010 * fbm(p, 18, 2, 5)); l_(sculpt(f, (-X - 0.04, 0.88, -0.22), (X + 0.04, 1.01, Z + 0.05), 0.0092, 1900), gum, 'wet')
    ivory = lambda p: mix(0xeee2c4, 0x9a7a44, np.clip(noise(p, 26, 3) + 0.2, 0, 1))
    for i in range(13): x = (i - 6) * 0.073; n = rng.uniform(0.10, 0.17) * (1.25 if i in (2, 10) else 1); t_(cable([(x, 0.91, Z - 0.03), (x + 0.005, 0.91 + n * 0.55, Z - 0.012), (x + rng.uniform(-0.012, 0.012), 0.91 + n, Z - 0.045)], [0.034, 0.024, 0.002], 8), ivory, 'bone'); n = rng.uniform(0.11, 0.19) * (1.3 if i in (3, 9) else 1); x += 0.036; l_(cable([(x, 0.95, Z - 0.03), (x, 0.95 - n * 0.55, Z - 0.005), (x + rng.uniform(-0.012, 0.012), 0.95 - n, Z - 0.04)], [0.034, 0.024, 0.002], 8), ivory, 'bone') if i < 12 else None
    for s in S2: [(t_(spike((s * (X - 0.035), 0.91, 0.18 - 0.09 * k), (s * (X - 0.055), 1.01, 0.18 - 0.09 * k), 0.027), ivory, 'bone'), l_(spike((s * (X - 0.04), 0.95, 0.14 - 0.09 * k), (s * (X - 0.055), 0.85, 0.14 - 0.09 * k), 0.026), ivory, 'bone')) for k in range(4)]
    # The dark inside: a glow, eyes at all heights, gold for bait.
    t_(bx((2 * X - 0.12, 0.02, 2 * Z - 0.12), (0, 0.70, -0.01), bev=0), 0x4a1a7a, 'glow'); f = Field(); f.add(E, (0, 0.72, -0.02), (0.42, 0.11, 0.25)); f.push(lambda p: 0.02 * noise(p, 24, 3) + 0.02 * noise(p, 45, 6)); t_(sculpt(f, (-0.46, 0.62, -0.29), (0.46, 0.88, 0.27), 0.0115, 2600), lambda p: mix(gold, 0x8a5a14, np.clip(noise(p, 45, 6) + 0.3, 0, 1)), 'metal')
    for i in range(46): x, z = rng.uniform(-0.40, 0.40), rng.uniform(-0.2, 0.26); y = 0.72 + 0.115 * math.sqrt(max(0.05, 1 - (x / 0.44) ** 2 - (z / 0.28) ** 2)); t_(L.place(lat([(-0.004, 0), (-0.004, 0.024), (0.004, 0.024), (0.004, 0)], (0, 0, 0), 'y', 12), (x, y, z), (rng.uniform(-0.8, 0.8), 0, rng.uniform(-0.8, 0.8))), gold)
    for x, y, z, r_, tl in ((-0.17, 1.10, -0.12, 0.072, -0.1), (0.13, 1.13, -0.14, 0.088, 0.15), (0.33, 1.02, -0.05, 0.045, 0.3), (-0.35, 1.0, -0.02, 0.040, -0.3), (-0.02, 1.0, -0.06, 0.038, 0)): t_(cable([(x * 0.7, 0.72, -0.12), (x * 0.95, (y + 0.72) / 2, -0.16), (x, y - r_ * 0.5, z - 0.02)], [r_ * 0.6, r_ * 0.42, r_ * 0.6], 10), 0x3a2050, 'wet', 'jaw'); t_(ball((x, y, z), r_, 22), 0xffc83a, 'glow', 'jaw'); t_(L.place(ball((0, 0, 0), (r_ * 0.16, r_ * 0.72, r_ * 0.1), 12), (x, y, z + r_ * 0.95), (0, 0, tl)), 0x0b0610, 'wet', 'jaw'); t_(L.place(P.dome((0, 0, 0), r_ * 1.12, r_ * 1.05, 18), (x, y + r_ * 0.12, z - r_ * 0.1), (-0.35, 0, tl)), 0x4a2a66, 'wet', 'jaw')
    tongue = [(0.03, 0.84, 0.0), (0.04, 0.93, 0.20), (0.05, 0.95, 0.38), (0.09, 0.80, 0.47), (0.14, 0.60, 0.44), (0.21, 0.44, 0.48), (0.22, 0.38, 0.55)]; t_(cable(tongue, [0.09, 0.092, 0.086, 0.076, 0.064, 0.05, 0.01], 14, 7, flat=0.38), lambda p: mix(0xc23a52, 0x7a1428, np.clip(0.45 + noise(p, 24, 3), 0, 1)), 'wet', 'jaw')
    # What it stands on, and what it grabs with.
    fl = P.flesh(hide, 0x3a2a50, 0x24143a, 7)
    for s, d in ((-1, 'L'), (1, 'R')):
        f = Field(); x = s * 0.20; f.limb([(x * 0.85, 0.46, 0), (x * 1.25, 0.36, 0.07), (x * 1.15, 0.20, 0.08), (x * 1.1, 0.10, -0.03), (x * 1.1, 0.05, 0.02)], [0.12, 0.105, 0.066, 0.055, 0.055], blend=0.04)
        for k in (-1, 0, 1): f.limb([(x * 1.1, 0.055, 0.02), (x * 1.1 + k * 0.065, 0.045, 0.13), (x * 1.1 + k * 0.08, 0.024, 0.19)], [0.052, 0.038, 0.026], blend=0.02); m.put(spike((x * 1.1 + k * 0.08, 0.032, 0.20), (x * 1.1 + k * 0.092, 0.004, 0.285), 0.022, (0, 0.012, 0)), 0x1c1016, 'bone', f'shin{d}')
        f.push(lambda p: -0.007 * fbm(p, 12, 3, 5)); f.cut(B, (0, -0.1, 0), (1, 0.1, 1)); m.put(sculpt(f, (min(x * 2.2, 0), -0.01, -0.16), (max(x * 2.2, 0), 0.60, 0.26), 0.0088, 2200), fl, 'skin', ['hips', f'thigh{d}', f'shin{d}'])
        f = Field(); x = s * 0.60; f.limb([(s * 0.47, 0.88, 0), (x, 0.90, 0.0), (x + s * 0.045, 0.78, 0.0), (x + s * 0.01, 0.65, 0.01), (x, 0.46, 0.03)], [0.085, 0.082, 0.062, 0.056, 0.05], blend=0.03); f.push(lambda p: -0.006 * fbm(p, 12, 3, 5)); m.put(sculpt(f, (min(s * 0.4, s * 0.78), 0.38, -0.13), (max(s * 0.4, s * 0.78), 1.02, 0.14), 0.0085, 1800), fl, 'skin', ['torso', f'upper{d}', f'fore{d}']); P.claws(m, fl, 0x1c1016, s, x=x, y=0.46, size=1.45); m.put(L.ring('cuff', (x, 0.53, 0.02), (0.06, 0.06), 0.06, 0.012, segments=20), tarn, 'metal', f'fore{d}'); P.chainlinks(m, [(x + s * 0.06, 0.52, 0.0), (x + s * 0.09, 0.40, -0.03), (x + s * 0.07, 0.27, -0.02)], 0x5a5550, f'fore{d}', 0.028)
    m.put(L.ring('band', (-0.625, 0.80, 0), (0.072, 0.072), 0.05, 0.009, segments=22, rot=(0, 0, -0.3)), P.HOSTILE, 'cloth', 'upperL')
    return m
