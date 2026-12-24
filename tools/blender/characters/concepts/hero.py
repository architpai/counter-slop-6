"""
THE FIVE HEROES the user picked, second round: each refined (`...A`) and in three variations (`B`, `C`, `D`) that change
the outline, not just the paint. Built with forge.py; the first versions are in player.py.
"""

import math

import numpy as np

import kit as K
import parts as P
from forge import *  # noqa: F401,F403

GOLD, BRASS = 0xc99a3c, 0xa8803c
XY = lambda s: (s * 0.26, s * 0.13, side(s))


# ================================================================== THE RESPAWNED: what is left after too many respawns

def respawnedA():
    """Refined: the hooded skeleton in what remains of a knight's armour."""
    m = model('respawnedA', CAPE, ('jaw', 'head', (0, 0.055, 0.015)), ('swayF', 'chest', (0, -0.02, 0)))
    c, iron, trim, rag = osso(), P.worn(0x4c525b, 0x6e4630, 0.6, 11, 5), 0x8a7446, 0x24242a
    skeleton(m, c); fire(m, (0, 1.235, 0.012), 0.070, 0.230, 'swayF', 12, 3, (0, 0.0), 0.72)
    # Half a breastplate, torn off across the chest; the other side is his own ribs.
    fn = guard(m, (0, 0.0), [(1.430, 0.150), (1.36, 0.186), (1.25, 0.186), (1.130, 0.150)], -2.1, -0.12, iron, 'steel', 'chest', trim, 0.0, 0.03, 0.0, 0.80, 18)
    m.put(L.strap('strap', [(-0.05, 1.43, 0.105), (0.06, 1.36, 0.140), (0.150, 1.27, 0.095), (0.178, 1.20, 0.0), (0.10, 1.18, -0.125)], 0.030, 0.008, None, (0, 0, 1)), 0x4a3424, 'leather', 'chest')
    shoulder(m, -1, iron, trim, r=0.128, n=5, drop=0.044, sweep=1.7); shoulder(m, 1, iron, trim, r=0.100, n=2, drop=0.044)
    for k in range(4): m.put(spike((-0.292 - 0.018 * k, 1.462 - 0.026 * k, -0.055 + 0.036 * k), (-0.345 - 0.030 * k, 1.565 - 0.040 * k, -0.085 + 0.046 * k), 0.019, (-0.012, 0, 0), sides=9, steps=6), c, 'bone', 'upperL')
    wrap(m, 1.195, 0.040, 0.070); arm_plates(m, iron, trim, ridge=0.006); leg_plates(m, iron, trim, knee=c, thigh=False, wing=False)
    guard(m, (-0.13, 0.012), [(0.790, 0.080), (0.70, 0.086), (0.560, 0.066)], -1.6, 0.9, iron, 'steel', 'thighL', trim, 0.006, 0.05)
    footwear(m, 0x2a211b, 0x17181c, 'leather', iron, cap=iron)
    # Hood, cowl and cloak: one torn cloth.
    f = Field(); f.add(E, (0, 1.692, -0.030), (0.142, 0.150, 0.150)); f.limb([(0, 1.800, 0.030), (0, 1.822, -0.05), (0, 1.775, -0.205)], [0.070, 0.060, 0.012], blend=0.05); f.add(R, (0, 1.60, -0.03), (0, 1.500, -0.02), 0.112, 0.140, blend=0.05)
    f.cut(E, (0, 1.668, 0.130), (0.108, 0.150, 0.135), blend=0.014); f.cut(E, (0, 1.680, -0.012), (0.120, 0.128, 0.128), blend=0.006); f.cut(B, (0, 1.40, 0), (0.4, 0.085, 0.4), blend=0.006); f.push(cloth(0.0045, (10, 7, 10), 4))
    m.put(sculpt(f, (-0.20, 1.46, -0.26), (0.20, 1.92, 0.17), 0.0064, 5600), TEAM, 'team', ['head', 'chest'])
    hang(m, skirt_fn(-math.pi, math.pi - 1e-3, 1.530, 1.330, 0.120, 0.262, 9, 0.012, 0.74, ragged(0.35, 5, 1), flare=0.62), TEAM, rag, ['chest', 'upperL', 'upperR'], 64, 9, 'team')
    hang(m, cape_fn(1.44, 0.34, 0.150, 0.285, -0.125, -0.265, 4.5, 0.020, rag=ragged(0.30, 4.5, 0.6)), TEAM, rag, 'swayC', 44, 22, 'team')
    # Loincloth, belt, chain, a key that opens nothing.
    belt(m, 0x4a3424, 0.965, (0.142, 0.108), 0.044, trim)
    for z0, k in ((0.112, 1), (-0.100, -1)): hang(m, lambda u, v, z0=z0, k=k: ((u - 0.5) * (0.150 + 0.050 * v), 0.950 - 0.44 * v * ragged(0.28, 3, k)(u), z0 + k * (0.055 * v + 0.010 * v * math.sin(u * 14))), TEAM, rag, legs_weight(), 16, 12, 'team')
    P.chainlinks(m, [(-0.140, 0.950, 0.050), (-0.095, 0.865, 0.110), (0.0, 0.850, 0.135), (0.095, 0.865, 0.110), (0.140, 0.950, 0.050)], 0x8a9096, 'hips', 0.016, 'steel')
    skull(m, c); K.gloves(m, 0xe6dec6, 'bone', 0.90); return m


def respawnedB():
    """The Lost King: a crown, a mantle of fur, a sword-day's worth of gold gone green."""
    m = model('respawnedB', CAPE, ('jaw', 'head', (0, 0.055, 0.015)), ('swayF', 'head', (0, 0.17, -0.01)))
    c, gold, plate, fur = osso(0xddd2b4, 0x7a6a44), P.worn(0xb8913c, 0x3f6a58, 0.55, 12, 4), P.worn(0x5a5244, 0x3f6a58, 0.5, 10, 7), 0xe8e2d2
    skeleton(m, c, heart=True)
    # Royal armour: a gilt cuirass opened by whatever killed him.
    for s in S2:
        guard(m, (0, 0), [(1.430, 0.150), (1.36, 0.190), (1.25, 0.192), (1.110, 0.152)], s * 0.32, s * 2.6, plate, 'steel', 'chest', gold, 0.0, 0.0, 0.0, 0.82, 18)
        for i in range(4): m.put(cable([(s * (0.066 + 0.004 * i), 1.395 - 0.066 * i, 0.146), (s * (0.110 + 0.006 * i), 1.405 - 0.066 * i, 0.140), (s * (0.140 + 0.004 * i), 1.385 - 0.066 * i, 0.116)], [0.004, 0.0065, 0.003], 7), gold, 'metal', 'chest')
    waist(m, each(plate, gold), None, n=3, y=1.055, r=0.146); belt(m, 0x3a2a1c, 0.965, (0.160, 0.124), 0.040, gold)
    for s in S2: shoulder(m, s, each(plate, gold, plate), gold, r=0.126, n=4, drop=0.048, point=0.03)
    arm_plates(m, plate, gold, ridge=0.006, wing=0.05); leg_plates(m, plate, gold, knee=gold); footwear(m, 0x2a211b, 0x17181c, 'leather', each(plate, gold), cap=gold)
    for s in S2:
        for k in range(6): a = s * (0.30 + 0.42 * k); fn = guard(m, (0, 0), [(0.945, 0.172), (0.80, 0.198)], a - 0.19, a + 0.19, plate if k % 2 else TEAM, 'steel' if k % 2 else 'team', 'hips' if k in (0, 5) else f'thigh{side(s)}', gold, 0.0, 0.05, 0.0, 0.84, 6)
    # Ermine and a train: the team's velvet, moth-eaten at the hem.
    f = Field(); f.add(K.torus, (0, 1.470, -0.020), (0, 1, 0.16), 0.150, 0.052); [f.limb([(s * 0.13, 1.455, 0.055), (s * 0.105, 1.36, 0.135)], [0.050, 0.030], blend=0.03) for s in S2]; f.push(lambda p: -0.012 * np.abs(noise(p, 30, 3)) - 0.006 * np.abs(noise(p, 64, 5)))
    m.put(sculpt(f, (-0.25, 1.30, -0.24), (0.25, 1.56, 0.20), 0.0074, 5200, 1), lambda p: mix(fur, 0x1c1a1e, (np.sin(p[:, 0] * 62) * np.sin(p[:, 1] * 58 + 1) * np.sin(p[:, 2] * 60) > 0.62) * 1.0), 'fur', 'chest')
    hang(m, cape_fn(1.46, 0.15, 0.175, 0.330, -0.150, -0.330, 5, 0.022, rag=ragged(0.10, 6, 0.3), wrap=1.3), TEAM, 0x3a1f26, 'swayC', 48, 26, 'team', trim=gold, trim_r=0.006)
    wrap(m, 1.150, 0.046, 0.060, tail=False); skull(m, c)
    # The crown is hammered on: a ring of iron-and-gold points with a fire inside it.
    m.put(tidy(lat([(-0.018, 0.106), (-0.022, 0.114), (0.024, 0.118), (0.026, 0.108)], (0, 1.768, -0.008), 'y', 40, scale=(1, 1.10), rot=(-0.10, 0, 0.05))), gold, 'metal', 'head')
    for i in range(9):
        t = math.tau * i / 9; tall = 0.105 if i % 2 == 0 else 0.062; broken = i in (4, 7); q = np.array((math.sin(t) * 0.113, 1.782 + 0.010 * math.cos(t), -0.008 + math.cos(t) * 0.124))
        m.put(hull([tuple(q + np.array((math.cos(t) * e * 0.024, 0, -math.sin(t) * e * 0.026)) + d * np.array((math.sin(t), 0, math.cos(t))) * 0.006) for e in S2 for d in S2] + [tuple(q + np.array((math.sin(t) * 0.022, tall * (0.45 if broken else 1), math.cos(t) * 0.022)) + e * 0.004 * np.array((math.cos(t), 0, 0))) for e in S2], 0.002), gold, 'metal', 'head')
        if i % 2 == 0: glow(m, ball(tuple(q + (math.sin(t) * 0.008, 0.006, math.cos(t) * 0.008)), (0.011, 0.014, 0.011), 10), 'head')
    fire(m, (0, 1.795, -0.012), 0.066, 0.165, 'swayF', 11, 5, (0, -0.05)); K.gloves(m, 0xddd2b4, 'bone', 0.90); return m


def respawnedC():
    """Dead Shot: a gunslinger who kept the hat."""
    m = model('respawnedC', ('jaw', 'head', (0, 0.055, 0.015)), ('swayC', 'chest', (0, 0.12, 0)), ('swayF', 'chest', (0, -0.02, 0)))
    c, hide, dark, brass, felt = osso(0xe2d8ba, 0x86744c), 0x5c3b25, 0x2c2320, BRASS, P.worn(0x33291f, 0x6a5236, 0.6, 10, 3)
    skeleton(m, c, legs=False); fire(m, (0, 1.235, 0.012), 0.062, 0.18, 'swayF', 10, 3, (0, 0), 0.72)
    # A long duster open on the ribs, trousers, two belts of brass.
    leather = lambda p: mix(hide, 0x8a6240, np.clip(fbm(p, 11, 3, 6) * 1.2 + 0.05, 0, 1) * 0.6)
    for s in S2:
        fn = lambda u, v, s=s: (s * math.sin(0.50 + 2.64 * u) * (np.interp(v, (0, 0.25, 0.6, 1), (0.148, 0.190, 0.176, 0.160))), 1.445 - 0.46 * v, math.cos(0.50 + 2.64 * u) * np.interp(v, (0, 0.25, 0.6, 1), (0.148, 0.190, 0.176, 0.160)) * 0.80 + 0.006 * math.sin(u * 11) * v)
        hang(m, fn, leather, dark, K.TRUNK, 26, 14, 'leather')
        hang(m, skirt_fn(s * 0.55, s * 3.10, 0.995, 0.20, 0.162, 0.275, 6, 0.016, 0.84, ragged(0.07, 4, s)), leather, dark, legs_weight(0.95, 0.60, 0.8), 34, 22, 'leather')
        x, hx, d = XY(s); f = Field(); f.limb([(x - s * 0.08, 1.392, 0), (x, 1.350, 0), (x + s * 0.004, 1.20, 0), (x, 1.06, 0), (x, 0.875, 0.008)], [0.064, 0.074, 0.064, 0.058, 0.068], inner=0.05); f.push(cloth(0.005, (11, 8, 11), 5)); f.cut(B, (x, 0.775, 0), (0.2, 0.10, 0.2), blend=0.004); m.put(sculpt(f, (x - 0.16, 0.86, -0.11), (x + 0.16, 1.48, 0.11), 0.0070, 1500), leather, 'leather', ['chest', f'upper{d}', f'fore{d}'])
        for y in (0.895, 0.915): m.put(L.ring('cuff', (x, y, 0.008), (0.0735, 0.0735), 0.008, 0.005, segments=26), brass, 'metal', f'fore{d}')
        for i in range(3): m.put(ball((s * 0.120, 1.375 - 0.10 * i, 0.150 - 0.004 * i), (0.011, 0.011, 0.006), 12), brass, 'metal', 'chest')
    P.trousers(m, 0x2e3036, 1.0, (0.092, 0.080, 0.066, 0.060), bottom=0.14, fold=0.006, seed=16)
    for i, (rot, y) in enumerate(((0.13, 0.930), (-0.13, 0.940))):
        belt(m, hide, y, (0.164, 0.130), 0.046, brass if i == 0 else None, rot=rot)
        for k in range(16): t = -2.4 + 0.32 * k; m.put(tub((math.sin(t) * 0.178, y - math.sin(rot) * math.sin(t) * 0.17 - 0.020, math.cos(t) * 0.143), (math.sin(t) * 0.178, y - math.sin(rot) * math.sin(t) * 0.17 + 0.024, math.cos(t) * 0.143), 0.0062, 8), brass, 'metal', 'hips') if abs(t) > 0.35 else None
    for s in S2: x, hx, d = XY(s); guard(m, (hx, 0), [(0.840, 0.108), (0.70, 0.104), (0.610, 0.094)], s * 1.0, s * 2.1, hide, 'leather', f'thigh{d}', None); m.put(cable([(hx + s * 0.112, 0.80, 0.0), (hx + s * 0.118, 0.880, -0.012), (hx + s * 0.120, 0.915, -0.042)], [0.014, 0.016, 0.014], 9, flat=0.6), 0xe0d2ae, 'bone', f'thigh{d}')
    footwear(m, 0x3a2618, 0x1a1310, 'leather', height=0.19, width=0.053)
    for s in S2: x, hx, d = XY(s); m.put(lat([(0.13, 0.057), (0.26, 0.066), (0.36, 0.075), (0.385, 0.080), (0.390, 0.070)], (hx, 0, -0.004), 'y', 26), 0x3a2618, 'leather', f'shin{d}'); m.put(tidy(P.pan(star(0.024, 0.5, 6), 0.004, (0, 0, 0), bev=0)), brass, 'metal', f'foot{d}') if False else None; m.put(L.place(tidy(P.pan(star(0.024, 0.5, 6), 0.004, bev=0)), (hx, 0.075, -0.105), (0, math.pi / 2, 0)), brass, 'metal', f'foot{d}'); m.put(L.ring('spur', (hx, 0.075, -0.030), (0.060, 0.066), 0.012, 0.004, segments=24), brass, 'metal', f'foot{d}')
    # The poncho is the team's: woven, banded, thrown over one shoulder.
    def poncho(u, v):
        a = -math.pi + math.tau * u; r = 0.100 + 0.235 * v ** 0.72 + 0.012 * v * math.sin(a * 8 + 1); drop = 0.30 + 0.115 * math.sin(a - 0.5)
        return (math.sin(a) * r, 1.505 - drop * v ** 1.35, math.cos(a) * r * 0.74 + 0.004)
    for v0, c_, r_ in ((0.62, dark, 0.0045), (0.70, 0xe8dfc8, 0.0030), (0.78, dark, 0.0045)): m.put(cable([tuple(np.array(poncho(u, v0)) * (1.012, 1, 1.016)) for u in np.linspace(0, 1, 60)], r_, 6, 1), c_, 'cloth', ['chest', 'upperL', 'upperR'])
    hang(m, poncho, TEAM, 0x3a332c, ['chest', 'upperL', 'upperR'], 64, 14, 'team')
    for i in range(48): u = (i + 0.5) / 48; q = np.array(poncho(u, 1.0)); m.put(cable([tuple(q), tuple(q + (0.004 * math.sin(i * 3), -0.032, 0))], 0.0032, 4, 1), TEAM, 'team', ['chest', 'upperL', 'upperR'])
    f = Field(); f.add(K.torus, (0, 1.500, 0.004), (0, 1, 0.10), 0.072, 0.030); f.push(cloth(0.005, 14, 6)); m.put(sculpt(f, (-0.13, 1.45, -0.12), (0.13, 1.56, 0.13), 0.0064, 1300), dark, 'cloth', 'chest')
    wrap(m, 1.13, 0.069, 0.050, tail=False); skull(m, c, burn=False)
    glow(m, cable([(0.012, 1.586, 0.110), (0.030, 1.574, 0.165), (0.032, 1.572, 0.180)], [0.006, 0.0065, 0.007], 8), 'jaw') if False else m.put(cable([(0.012, 1.594, 0.100), (0.034, 1.580, 0.170)], [0.0065, 0.0075], 9), 0x5a3a22, 'wood', 'jaw'); hot(m, ball((0.0355, 1.579, 0.175), 0.0085, 10), 'jaw')
    # The hat: a brim that has seen weather, a hole through the crown with light in it.
    o = lat([(0.0, 0.232), (0.006, 0.236), (0.012, 0.228), (0.010, 0.128), (0.050, 0.120), (0.120, 0.106), (0.146, 0.080), (0.150, 0.0)], (0, 0, 0), 'y', 60, scale=(1, 1.04)); q = L.game_coords(o); r_ = np.hypot(q[:, 0], q[:, 2]); a = np.arctan2(q[:, 0], q[:, 2]); w = np.clip((r_ - 0.130) / 0.10, 0, 1) * (q[:, 1] < 0.03)
    q[:, 1] += w ** 1.4 * (0.075 * np.sin(a) ** 2 - 0.040 * np.cos(a) * (np.cos(a) > 0) + 0.008 * np.sin(a * 5)); top = np.clip((q[:, 1] - 0.06) / 0.08, 0, 1) * (r_ < 0.13); q[:, 1] -= top * 0.036 * np.exp(-(q[:, 0] / 0.030) ** 2); q[:, 0] *= 1 - 0.26 * top * np.clip(q[:, 2] / 0.09, 0, 1); L.set_game_coords(o, q); L.place(o, (0, 1.752, -0.010), (0.06, 0, 0.05)); m.put(outward(K.refine(o, 0.035)), felt, 'cloth', 'head')
    m.put(L.place(L.ring('band', (0, 0.030, 0), (0.126, 0.131), 0.026, 0.005, segments=40), (0, 1.752, -0.010), (0.06, 0, 0.05)), TEAM, 'team', 'head'); m.put(L.place(tidy(P.pan(star(0.022, 0.4, 5), 0.005, bev=0.001)), (0.004, 1.784, 0.126), (-0.1, 0, 0)), brass, 'metal', 'head'); hot(m, lat([(0, 0.012), (0.004, 0)], (0.052, 1.842, 0.084), 'z', 12, rot=(-0.3, 0.5, 0)), 'head')
    K.gloves(m, 0xe2d8ba, 'bone', 0.90); return m


def respawnedD():
    """The Old Stag: something the forest put back together."""
    m = model('respawnedD', CAPE, ('jaw', 'head', (0, 0.02, 0.06)), ('swayF', 'chest', (0, -0.02, 0)))
    c, moss, bark_, pelt = osso(0xdad0b2, 0x6a6238, 0.95), 0x5c6a34, 0x4a3626, 0x4c3a2a
    skeleton(m, c); fire(m, (0, 1.235, 0.012), 0.070, 0.20, 'swayF', 11, 3, (0, 0), 0.72)
    # Roots for sinew: wound round every bone, moss where they meet.
    root = lambda pts, r, b: m.put(cable(pts, r, 7, 5), lambda p: mix(bark_, moss, np.clip(noise(p, 26, 4) * 1.4, 0, 1) * 0.8), 'bark', b)
    for s, d in ((-1, 'L'), (1, 'R')):
        x, hx = s * 0.26, s * 0.13
        for k in range(2):
            ph = k * math.pi; wind = lambda y0, y1, cx, r, n, ph=ph: [(cx + math.cos(ph + t * n) * r * (1 - 0.2 * t / 1), y0 + (y1 - y0) * t, math.sin(ph + t * n) * r) for t in np.linspace(0, 1, 9)]
            root(wind(1.40, 1.05, x, 0.038, 7), [0.012, 0.014, 0.012, 0.010], f'upper{d}'); root(wind(1.05, 0.83, x, 0.036, 6), [0.012, 0.011, 0.007], f'fore{d}'); root(wind(0.88, 0.44, hx, 0.048, 8), [0.018, 0.020, 0.017, 0.013], f'thigh{d}'); root(wind(0.44, 0.10, hx, 0.044, 7), [0.015, 0.016, 0.013, 0.012], f'shin{d}')
        guard(m, (hx, -0.004), [(0.395, 0.066), (0.30, 0.074), (0.130, 0.062)], -1.3, 1.3, P.worn(0x6a4e34, 0x3a2a1c, 0.8, 9), 'bark', f'shin{d}', None, 0.012, 0.02, 0.04); guard(m, (x, 0.006), [(1.0, 0.056), (0.90, 0.058), (0.845, 0.048)], s * 1.57 - 1.4, s * 1.57 + 1.4, P.worn(0x6a4e34, 0x3a2a1c, 0.8, 9), 'bark', f'fore{d}', None, 0.008, 0.0, 0.04)
        for k in range(3): m.put(spike((x + s * 0.056, 0.975 - 0.045 * k, 0), (x + s * 0.105, 1.020 - 0.045 * k, -0.018), 0.012, sides=7), c, 'bone', f'fore{d}')
        for i, (dx, z, y, r) in enumerate(((0.02, 0.05, 1.455, 0.026), (0.055, 0.0, 1.450, 0.034), (0.045, -0.055, 1.445, 0.022))): m.put(lat([(-0.040, 0.010), (0.0, 0.009), (0.004, r), (0.012, r * 0.92), (0.022, r * 0.45), (0.025, 0)], (x + s * dx, y + 0.02, z), 'y', 18, rot=(0.2, 0, -s * 0.35)), lambda p: mix(0xffffff, 0x777777, np.clip(noise(p, 60, 3), 0, 1)), 'teamglow', f'upper{d}')
    for i in range(6): t = i / 5 * math.tau; root([(math.cos(t) * 0.10, 1.12, math.sin(t) * 0.07), (math.cos(t + 0.8) * 0.115, 1.03, math.sin(t + 0.8) * 0.085), (math.cos(t + 1.6) * 0.12, 0.93, math.sin(t + 1.6) * 0.085)], [0.014, 0.018, 0.012], ['torso', 'hips'])
    footwear(m, 0x3e2e20, 0x221a13, 'bark', height=0.15, width=0.058)
    # A mantle of pelts, moss on it; the team's cloth hangs in strips from the shoulders and hips.
    f = Field(); f.add(K.torus, (0, 1.460, -0.020), (0, 1, 0.14), 0.150, 0.060)
    for s in S2: f.add(E, (s * 0.225, 1.420, -0.010), (0.115, 0.070, 0.105), blend=0.05); f.limb([(s * 0.13, 1.44, 0.06), (s * 0.10, 1.32, 0.135)], [0.050, 0.022], blend=0.03)
    f.push(lambda p: -0.020 * np.abs(noise(p, (26, 15, 26), 3)) - 0.008 * np.abs(noise(p, 56, 5))); m.put(sculpt(f, (-0.38, 1.24, -0.24), (0.38, 1.58, 0.21), 0.0082, 6400, 1), lambda p: mix(mix(pelt, 0x7a6248, np.clip(noise(p, 24, 8), 0, 1)), moss, np.clip(fbm(p, 9, 3, 2) * 1.6 - 0.1, 0, 1) * K.smooth01(1.40, 1.50, p[:, 1])), 'fur', ['chest', 'upperL', 'upperR'])
    hang(m, cape_fn(1.42, 0.42, 0.165, 0.265, -0.150, -0.275, 6, 0.018, rag=ragged(0.45, 7, 1.0)), TEAM, 0x2a261e, 'swayC', 56, 20, 'team')
    belt(m, 0x4a3626, 0.965, (0.150, 0.116), 0.040)
    for k in range(9): a = -math.pi + math.tau * k / 9 + 0.35; hang(m, lambda u, v, a=a, k=k: (math.sin(a + (u - 0.5) * 0.52) * (0.155 + 0.050 * v), 0.960 - (0.30 + 0.12 * ((k * 5) % 3) / 2) * v * (1 - 0.16 * abs(2 * u - 1)), math.cos(a + (u - 0.5) * 0.52) * (0.125 + 0.050 * v) + 0.008 * v * math.sin(u * 9 + k)), TEAM if k % 2 == 0 else 0x4a4030, 0x2a261e, legs_weight(), 6, 9, 'team' if k % 2 == 0 else 'cloth')
    for s in S2:
        for i in range(3): m.put(cable([(s * (0.05 + 0.03 * i), 1.35 - 0.02 * i, 0.150), (s * (0.045 + 0.03 * i), 1.26 - 0.03 * i, 0.158)], 0.0022, 5), 0x3a2c1e, 'leather', 'chest'); m.put(spike((s * (0.045 + 0.03 * i), 1.262 - 0.03 * i, 0.158), (s * (0.043 + 0.03 * i), 1.205 - 0.03 * i, 0.162), 0.009, sides=7), c, 'bone', 'chest')
    wrap(m, 1.150, 0.056, 0.056)
    # The head of a stag, antlers that glow where they have split.
    under(m, 0x1a1712, 'bark', (0.080, 0.105, 0.095)); f = Field(); f.add(E, (0, 1.720, -0.010), (0.082, 0.078, 0.095)); f.limb([(0, 1.700, 0.050), (0, 1.655, 0.140), (0, 1.605, 0.215)], [0.062, 0.043, 0.030], blend=0.035)
    for s in S2: f.add(E, (s * 0.056, 1.722, 0.052), (0.030, 0.020, 0.034), blend=0.016); f.cut(E, (s * 0.062, 1.696, 0.074), (0.024, 0.024, 0.030), blend=0.006); f.cut(R, (s * 0.016, 1.625, 0.215), (s * 0.014, 1.650, 0.180), 0.009, 0.006, blend=0.006); f.cut(R, (s * 0.044, 1.630, 0.135), (s * 0.034, 1.615, 0.180), 0.010, 0.006, blend=0.010)
    f.push(lambda p: 0.004 * ridges(p, 12, 6) - 0.003 * fbm(p, 22, 2, 5)); m.put(sculpt(f, (-0.13, 1.54, -0.13), (0.13, 1.83, 0.26), 0.0052, 5600, 1), c, 'bone', 'head')
    f = Field(); [f.limb([(s * 0.052, 1.660, 0.030), (s * 0.036, 1.612, 0.110), (s * 0.012, 1.580, 0.200)], [0.014, 0.012, 0.011], blend=0.01) for s in S2]; m.put(sculpt(f, (-0.09, 1.55, 0.0), (0.09, 1.69, 0.23), 0.0056, 900), c, 'bone', 'jaw'); [m.put(bx((0.006, 0.012, 0.010), (s * (0.030 - 0.003 * i), 1.612 - 0.008 * i, 0.135 + 0.016 * i), bev=0.002), 0xe6dcc0, 'bone', 'head') for s in S2 for i in range(4)]
    antler = lambda p: mix(0x5a4630, 0xd8caa4, K.smooth01(1.80, 2.02, p[:, 1]))
    for s in S2:
        hot(m, ball((s * 0.056, 1.696, 0.066), (0.0135, 0.013, 0.012), 12), 'head')
        beam = [(s * 0.044, 1.778, -0.010), (s * 0.095, 1.850, -0.050), (s * 0.185, 1.925, -0.060), (s * 0.215, 2.030, -0.020), (s * 0.180, 2.115, 0.030)]; m.put(cable(beam, [0.024, 0.021, 0.018, 0.014, 0.002], 10, 7), antler, 'bone', 'head')
        for a, b in (((0.070, 1.815, -0.032), (0.082, 1.880, 0.075)), ((0.140, 1.890, -0.057), (0.120, 1.985, -0.020)), ((0.190, 1.940, -0.058), (0.285, 2.010, -0.075)), ((0.212, 2.010, -0.030), (0.262, 2.095, 0.010))): m.put(spike((s * a[0], a[1], a[2]), (s * b[0], b[1], b[2]), 0.014, (s * 0.012, 0.010, 0.0), sides=8, steps=6), antler, 'bone', 'head')
        glow(m, cable([(s * 0.050, 1.792, 0.004), (s * 0.098, 1.856, -0.030), (s * 0.182, 1.930, -0.042), (s * 0.206, 1.99, -0.022)], [0.002, 0.0045, 0.004, 0.0015], 6, 6), 'head'); hang(m, lambda u, v, s=s: (s * (0.200 + 0.010 * v) + (u - 0.5) * 0.030, 1.955 - 0.17 * v * (1 - 0.2 * abs(2 * u - 1)), -0.050 + 0.012 * v * math.sin(u * 6)), TEAM, TEAM, 'head', 4, 9, 'team', 'team')
    K.gloves(m, 0x5a4430, 'bark', 0.96); return m


# ================================================================== THE PROTAGONIST: it is his show

def _mask(m, tone, trimc, eyes=True, band=None, lower=0x24262e):
    """Half a mask over a dark face: cheeks, a nose, two lit eyes under a brow."""
    f = Field(); f.add(E, (0, 1.690, -0.004), (0.094, 0.112, 0.104)); f.add(E, (0, 1.612, 0.030), (0.066, 0.058, 0.064), blend=0.035); f.add(E, (0, 1.560, 0.066), (0.030, 0.018, 0.022), blend=0.025); f.limb([(0, 1.690, 0.094), (0, 1.645, 0.112)], [0.007, 0.011], blend=0.014); f.add(R, (0, 1.60, -0.018), (0, 1.44, -0.020), 0.054, 0.064, blend=0.03)
    for s in S2: f.add(E, (s * 0.034, 1.708, 0.082), (0.032, 0.010, 0.014), blend=0.014); f.cut(E, (s * 0.036, 1.676, 0.104), (0.026, 0.015, 0.022), blend=0.009)
    m.put(sculpt(f, (-0.13, 1.42, -0.13), (0.13, 1.82, 0.15), 0.0050, 4200, 1), lower, 'leather', ['head', 'chest'])
    f = Field(); f.add(E, (0, 1.612, 0.034), (0.074, 0.062, 0.070)); f.add(E, (0, 1.562, 0.068), (0.036, 0.022, 0.026), blend=0.025); f.limb([(0, 1.660, 0.096), (0, 1.625, 0.1035), (0, 1.585, 0.099)], [0.007, 0.010, 0.012], blend=0.034); [f.add(E, (s * 0.074, 1.645, 0.030), (0.020, 0.036, 0.042), blend=0.02) for s in S2]
    f.cut(lambda p: (1.655 + 0.022 * np.clip(np.abs(p[..., 0]) / 0.09, 0, 1) - 0.012 * np.exp(-(p[..., 0] / 0.016) ** 2) * -1) - p[..., 1], blend=0.003); m.put(sculpt(f, (-0.12, 1.52, -0.04), (0.12, 1.71, 0.16), 0.0048, 3000), tone, 'polymer', 'head')
    z = H.on(m.parts[-1]['o'], 0.001)
    for s in S2:
        for i in range(2): m.put(cable([(s * (0.030 + 0.012 * i), 1.612 - 0.006 * i, z(s * (0.030 + 0.012 * i), 1.612 - 0.006 * i)), (s * (0.036 + 0.012 * i), 1.582 - 0.002 * i, z(s * (0.036 + 0.012 * i), 1.582 - 0.002 * i))], 0.0030, 6, 3, flat=0.5), 0x0c0d10, 'rubber', 'head')
        if eyes:
            m.put(ball((s * 0.036, 1.677, 0.080), (0.0190, 0.0130, 0.0120), 14), 0x08080b, 'eye', 'head'); hot(m, cable([(s * 0.020, 1.672, 0.0915), (s * 0.036, 1.6800, 0.0935), (s * 0.055, 1.6865, 0.0835)], [0.0022, 0.0068, 0.0020], 8, 5, flat=0.7), 'head'); m.put(cable([(s * 0.012, 1.690, 0.1000), (s * 0.036, 1.7010, 0.1000), (s * 0.066, 1.7120, 0.0830)], [0.0030, 0.0062, 0.0015], 7, 5, flat=0.6), 0x14151a, 'hair', 'head')


def _coat(m, colour, lining, trim, open_=0.30, low=0.20, sleeves=True, finish='leather', seam=None, cut=0.0, tails=2, rag=None, r1=0.285):
    """A long coat: a fitted top as one sheet round the chest, tails split behind, sleeves with turned cuffs."""
    prof = ((0, 0.20, 0.45, 0.80, 1), (0.150, 0.196, 0.194, 0.158, 0.156))
    def top(u, v): a = open_ + (math.tau - 2 * open_) * u; k = abs(2 * u - 1); a = a + (1 if u < 0.5 else -1) * 0.34 * max(0, k - 0.8) / 0.2 * max(0, 0.5 - v); r = np.interp(v, *prof); return (math.sin(a) * r, 1.452 - 0.470 * v, math.cos(a) * r * 0.80 + 0.004 * math.sin(a * 9) * v + 0.018 * max(0, math.cos(a)) * math.exp(-((v - 0.24) / 0.2) ** 2))
    hang(m, top, colour, lining, K.TRUNK, 60, 20, finish, 'team' if lining == TEAM else 'cloth', trim, 0.0046, ('left', 'right'))
    for s in S2:
        a0, a1 = (s * (open_ + 0.28), s * (math.pi - 0.05)) if tails == 2 else (s * (open_ + 0.28), s * math.pi)
        hang(m, skirt_fn(a0, a1, 0.990, low, 0.158, r1, 6, 0.018, 0.84, rag, phase=0.6 * s, back=0.03), colour, lining, legs_weight(0.95, 0.60, 0.8), 36, 24, finish, 'team' if lining == TEAM else 'cloth', trim, 0.0046)
        if not sleeves: continue
        x, hx, d = XY(s); f = Field(); f.limb([(x - s * 0.08, 1.392, 0), (x, 1.350, 0), (x + s * 0.004, 1.20, 0), (x, 1.06, 0), (x, 0.90, 0.008)], [0.066, 0.076, 0.066, 0.058, 0.062], inner=0.05); f.push(cloth(0.0040, (11, 8, 11), 5)); f.cut(B, (x, 0.79, 0), (0.2, 0.10, 0.2), blend=0.004); m.put(sculpt(f, (x - 0.16, 0.86, -0.11), (x + 0.16, 1.48, 0.11), 0.0068, 1700), colour, finish, ['chest', f'upper{d}', f'fore{d}'])
        guard(m, (x, 0.008), [(0.980, 0.070), (0.875, 0.080)], -math.pi, math.pi - 1e-3, TEAM, 'team', f'fore{d}', None, thick=0.010, nu=26); [m.put(L.ring('edge', (x, y, 0.008), (r_, r_), 0.010, 0.006, segments=30), trim, 'metal', f'fore{d}') for y, r_ in ((0.980, 0.0745), (0.876, 0.0845))]


def _spikes(rng_seed, n, back=0.6, up=1.0, long=(0.10, 0.17), c=(0, 1.712, -0.016), r=(0.090, 0.090, 0.098), skip_front=0.35, thick=0.030, wild=0.35):
    rng, out = np.random.default_rng(rng_seed), []
    for i in range(n):
        a = math.tau * (i * 0.618034); e = 0.02 + 1.30 * ((i + 0.5) / n) ** 0.8
        d = np.array((math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e)))
        if d[2] > skip_front and d[1] < 0.75: continue
        q = np.array(c) + d * r; L_ = rng.uniform(*long); go = d + np.array((rng.uniform(-wild, wild), 0.55 * up + rng.uniform(-wild, wild) * 0.6, -back + rng.uniform(-wild, wild))); go /= np.linalg.norm(go); L_ *= 0.60 if i % 3 == 1 else 1.0
        out.append(([q - d * 0.012, q + (d * 0.55 + go * 0.45) * L_ * 0.42, q + (d * 0.25 + go * 0.75) * L_ * 0.80, q + go * L_ * 1.12], thick * rng.uniform(0.8, 1.1)))
    return out


def protagonistA():
    """Refined: the white coat, the scarf, the hair."""
    m = model('protagonistA', SCARF)
    white, black, gold = lambda p: mix(0xece9e1, 0xcfc9bb, np.clip(fbm(p, 9, 2, 5), 0, 1) * 0.35), 0x1f2027, GOLD
    suit(m, black, 'leather', rib=0.0); _coat(m, white, TEAM, gold, 0.34, 0.24)
    front = lambda x, y, e=0: 0.128 + e
    # What the coat opens on: a harness, a pendant that lights when he means it.
    for s in S2:
        m.put(L.strap('strap', [(s * 0.035, 1.44, 0.100), (s * 0.050, 1.36, 0.138), (s * 0.034, 1.25, 0.140), (s * 0.075, 1.12, 0.112)], 0.022, 0.007, None, (0, 0, 1)), 0x3a3d47, 'leather', K.TRUNK)
        x, hx, d = XY(s)
        shoulder(m, s, white, gold, 'leather', r=0.094, n=1, tilt=0.42); hot(m, L.place(tidy(P.pan(star(0.030, 0.36, 4, 1.4), 0.008, bev=0.001)), (x + s * 0.092, 1.405, 0), (0, s * math.pi / 2, 0)), f'upper{d}')
        for i in range(3): m.put(cable([(s * (0.082 + 0.008 * i), 1.300 - 0.062 * i, 0.150 - 0.012 * i), (s * (0.110 + 0.006 * i), 1.300 - 0.062 * i, 0.138 - 0.010 * i)], 0.0062, 8), gold, 'metal', K.TRUNK)
    m.put(tidy(P.pan([(0, -0.040), (0.026, 0), (0, 0.024), (-0.026, 0)], 0.012, (0, 1.265, 0.146), bev=0.003)), gold, 'metal', 'chest'); hot(m, tidy(P.pan([(0, -0.024), (0.014, 0), (0, 0.013), (-0.014, 0)], 0.010, (0, 1.263, 0.152), bev=0.002)), 'chest')
    wrap(m, 1.200, 0.074, 0.058); belt(m, 0x2a2b33, 0.985, (0.168, 0.138), 0.050, gold); belt(m, 0x3a3d47, 0.945, (0.176, 0.146), 0.026, rot=0.13)
    leg_plates(m, white, gold, 'leather', knee=white, thigh=False, calf=False, wing=False, ridge=0.010); footwear(m, black, 0x111216, 'leather', height=0.18, cap=None)
    for s in S2: x, hx, d = XY(s); [m.put(L.ring('strap', (hx, y, -0.004), (r_, r_), 0.018, 0.006, segments=26), 0x3a3d47, 'leather', f'shin{d}') for y, r_ in ((0.165, 0.076), (0.300, 0.092))]; m.put(L.ring('garter', (hx, 0.700, 0.012), (0.092, 0.092), 0.024, 0.006, segments=28), 0x3a3d47, 'leather', f'thigh{d}')
    # Collar, scarf, tails of scarf that ignore the wind's opinion.
    hang(m, lambda u, v: (math.sin(0.55 + (math.tau - 1.10) * u) * (0.150 - 0.034 * v), 1.625 - 0.185 * v - 0.050 * max(0, 1 - min(u, 1 - u) * 7), -0.010 + math.cos(0.55 + (math.tau - 1.10) * u) * (0.146 - 0.034 * v)), white, TEAM, 'chest', 40, 7, 'leather', 'team', gold, 0.0042, ('top', 'left', 'right'))
    f = Field(); f.add(K.torus, (0, 1.505, 0.004), (0, 1, 0.16), 0.070, 0.027); f.add(K.torus, (0, 1.480, 0.008), (0.08, 1, 0.26), 0.078, 0.022, blend=0.008); f.push(cloth(0.0045, 13, 6)); m.put(sculpt(f, (-0.13, 1.43, -0.13), (0.13, 1.56, 0.14), 0.0062, 1700), TEAM, 'team', 'chest')
    for k in range(2): hang(m, lambda u, v, k=k: (0.045 + 0.075 * v + 0.05 * k * v + 0.030 * math.sin(v * 5 + k * 2), 1.500 - 0.11 * v - 0.10 * k * v + (u - 0.5) * (0.055 + 0.055 * v) + 0.018 * math.sin(v * 6 + k), -0.120 - 0.46 * v), TEAM, TEAM, 'swayS', 6, 20, 'team', 'team', centre=(-0.3, None, -0.3))
    _mask(m, 0xdfe2e8, gold); dark = lambda p: mix(0x1d1e25, 0x5a6072, np.clip(noise(p, (70, 12, 70), 5) * 0.9 + 0.1, 0, 1) * K.smooth01(1.70, 1.95, p[:, 1])); pale = lambda p: mix(0xd8dae4, 0xffffff, np.clip(noise(p, (60, 14, 60), 5) + 0.3, 0, 1))
    scalp(m, dark); locks(m, _spikes(4, 60, 0.80, 0.9, (0.11, 0.20), thick=0.021), dark)
    fringe = [([(x * 0.75, 1.800, 0.050), (x * 1.05, 1.772, 0.108), (x * 1.18, 1.728, 0.122 - abs(x) * 0.38), (x * 1.22 + 0.006, y, 0.117 - abs(x) * 0.45)], 0.017) for x, y in ((-0.090, 1.640), (-0.062, 1.676), (-0.036, 1.690), (0.044, 1.688), (0.070, 1.672), (0.094, 1.636))]; locks(m, fringe, dark); locks(m, [([(0.004, 1.812, 0.040), (0.010, 1.785, 0.112), (0.016, 1.725, 0.132), (0.006, 1.655, 0.122)], 0.017), ([(-0.02, 1.815, 0.03), (-0.035, 1.92, 0.01), (-0.045, 1.985, -0.07)], 0.022)], pale)
    K.gloves(m, black, 'leather', 0.98); return m


def protagonistB():
    """The Edgelord: black coat, silver hair, one eye he does not talk about."""
    m = model('protagonistB', ('swayH', 'head', (0, 0.02, -0.11)))
    black, steel, silver, ink_ = lambda p: mix(0x24252d, 0x3e404c, np.clip(fbm(p, 10, 3, 5), 0, 1) * 0.6), 0x8c94a0, 0xc4ccd6, 0x15161b
    suit(m, 0x2c2d36, 'cloth'); _coat(m, black, TEAM, silver, 0.42, 0.08, rag=ragged(0.10, 5, 0.4), r1=0.330)
    # Buckles down the front, a chain across, one shoulder in steel.
    for s in S2:
        x, hx, d = XY(s)
        for i in range(4): m.put(L.strap('buckle', [(s * 0.018, 1.380 - 0.075 * i, 0.150 - 0.008 * i), (s * 0.075, 1.385 - 0.075 * i, 0.152 - 0.010 * i), (s * 0.120, 1.380 - 0.075 * i, 0.128 - 0.008 * i)], 0.018, 0.006, None, (0, 0, 1)), ink_, 'leather', K.TRUNK); m.put(L.ring('ring', (s * 0.062, 1.383 - 0.075 * i, 0.160 - 0.009 * i), (0.012, 0.014), 0.005, 0.004, axis='z', segments=18), silver, 'metal', K.TRUNK)
        for i in range(5): m.put(L.ring('wind', (x, 0.862 - 0.012 * i, 0.012), (0.043 - 0.001 * i, 0.041), 0.014, 0.004, segments=20, rot=(0.12 * (-1) ** i, 0, 0.1)), 0xd8d4ca, 'cloth', f'fore{d}')
    P.chainlinks(m, [(-0.115, 1.385, 0.142), (-0.055, 1.300, 0.166), (0.030, 1.275, 0.166), (0.115, 1.345, 0.142)], silver, 'chest', 0.013, 'metal')
    plate = P.worn(steel, 0x3a3e48, 0.6, 9); shoulder(m, -1, plate, silver, r=0.126, n=5, drop=0.042, flare=0.008, point=0.035); [m.put(fin([(0.050 - 0.030 * k, 1.455), (0.020 - 0.030 * k, 1.500), (-0.075 - 0.030 * k, 1.610 - 0.030 * k), (-0.050 - 0.030 * k, 1.520), (-0.020 - 0.030 * k, 1.450)], 0.009, -0.262 - 0.040 * k, 0.30 + 0.12 * k), plate, 'steel', 'upperL') for k in range(3)]
    for k in range(3): glow(m, L.place(bx((0.004, 0.012, 0.075 - 0.012 * k), (0, 0, 0), bev=0.001), (-0.384 - 0.003 * k, 1.372 - 0.043 * k, 0)), 'upperL')
    arm_plates(m, plate, silver, sides=(-1,), wing=0.06); wrap(m, 1.200, 0.074, 0.060, sides=(1,)); wrap(m, 1.110, 0.062, 0.040, sides=(-1,), tail=False)
    belt(m, ink_, 0.985, (0.168, 0.138), 0.050, silver); belt(m, 0x3a3b46, 0.940, (0.177, 0.147), 0.028, rot=-0.14); leg_plates(m, black, silver, 'leather', knee=plate, thigh=False, calf=False, wing=False); footwear(m, 0x1a1b20, 0x101114, 'leather', height=0.18, cap=plate)
    # A collar like a wall.
    hang(m, lambda u, v: (math.sin(0.62 + (math.tau - 1.24) * u) * (0.172 - 0.056 * v), 1.665 - 0.230 * v - 0.060 * max(0, 1 - min(u, 1 - u) * 6), -0.014 + math.cos(0.62 + (math.tau - 1.24) * u) * (0.160 - 0.046 * v)), black, TEAM, 'chest', 40, 8, 'leather', 'team', silver, 0.0042, ('top', 'left', 'right'))
    f = Field(); f.add(K.torus, (0, 1.500, 0.004), (0, 1, 0.12), 0.070, 0.024); f.push(cloth(0.004, 13, 6)); m.put(sculpt(f, (-0.13, 1.44, -0.12), (0.13, 1.55, 0.13), 0.0064, 900), ink_, 'cloth', 'chest')
    _mask(m, 0x2b2d37, silver); white = lambda p: mix(0xb8bdcc, 0xffffff, np.clip(noise(p, (70, 10, 70), 5) * 0.9 + 0.35, 0, 1))
    # The patch, and the light that leaks round it.
    m.put(ball((0.037, 1.680, 0.084), (0.027, 0.024, 0.018), 18), ink_, 'leather', 'head'); m.put(L.place(tidy(P.pan(star(0.013, 0.4, 4), 0.004, bev=0)), (0.037, 1.681, 0.1025), (0, 0.15, 0)), silver, 'metal', 'head'); m.put(L.strap('patchband', [(0.060, 1.690, 0.082), (0.098, 1.715, 0.010), (0.06, 1.745, -0.085), (-0.04, 1.755, -0.10), (-0.095, 1.745, -0.01), (-0.055, 1.725, 0.088), (0.015, 1.695, 0.100)], 0.012, 0.005, None, (0, 0.2, 1)), ink_, 'leather', 'head'); [glow(m, cable([(0.050 + 0.012 * i, 1.698 + 0.004 * i, 0.094 - 0.01 * i), (0.078 + 0.022 * i, 1.735 + 0.022 * i, 0.066 - 0.018 * i), (0.095 + 0.030 * i, 1.79 + 0.02 * i, 0.03 - 0.03 * i)], [0.006, 0.0055, 0.001], 6, 5, flat=0.6), 'head') for i in range(2)]
    scalp(m, white, low=1.590)
    long = [([(math.sin(a) * 0.070, 1.790, -0.030 + math.cos(a) * 0.060), (math.sin(a) * 0.112, 1.690, -0.030 + math.cos(a) * 0.110), (math.sin(a) * 0.105, 1.520, -0.080 + math.cos(a) * 0.085), (math.sin(a) * 0.120 + 0.01 * math.sin(i * 3), 1.330 - 0.05 * ((i * 7) % 4), -0.165 + math.cos(a) * 0.030), (math.sin(a) * 0.100, 1.200 - 0.06 * ((i * 5) % 4), -0.205)], 0.027) for i, a in enumerate(np.linspace(1.75, math.tau - 1.75, 13))]; locks(m, long, white, bone=['head', 'swayH'])
    locks(m, [([(x * 0.6, 1.812, 0.030), (x * 1.1, 1.785, 0.105), (x * 1.32, 1.700, 0.116 - abs(x) * 0.40), (x * 1.20, y, 0.105 - abs(x) * 0.42)], 0.020) for x, y in ((-0.092, 1.560), (-0.070, 1.600), (-0.046, 1.655), (0.022, 1.700), (0.074, 1.690), (0.096, 1.570))], white)
    K.gloves(m, ink_, 'leather', 0.98); return m


def protagonistC():
    """Season One: rolled sleeves, bandages, a headband, far too much hair."""
    m = model('protagonistC', ('swayS', 'head', (0, 0.18, -0.11)), ('swayC', 'hips', (0, 0.06, -0.12)))
    navy, cream, tan, rope = 0x2b3450, 0xf0ead8, 0xc8976e, 0xd8c49a
    suit(m, 0x23262f, 'cloth', bulk=1.03, arms=False, legs=False); P.arms(m, 0x2a2d36, (0.074, 0.068, 0.054, 0.060, 0.038), 'leather', rough=0.0)
    # Open sleeveless jacket, collar popped, his crest on the back.
    def vest(u, v): a = 0.46 + (math.tau - 0.92) * u; r = np.interp(v, (0, 0.2, 0.5, 1), (0.150, 0.194, 0.190, 0.176)); return (math.sin(a) * r, 1.455 - 0.36 * v + 0.02 * v * math.cos(a), math.cos(a) * r * 0.82 + 0.010 * v * math.sin(a * 7))
    hang(m, vest, cream, TEAM, K.TRUNK, 56, 16, 'cloth', 'team', navy, 0.0075)
    m.put(L.place(tidy(P.pan(P.circle(36, 0.078), 0.006, bev=0.001)), (0, 1.300, -0.172), (0.03, 0, 0)), TEAM, 'team', 'chest'); m.put(L.place(tidy(P.pan(star(0.066, 0.34, 4, 1.0), 0.008, bev=0.001)), (0, 1.300, -0.175), (0.03, 0, 0)), cream, 'cloth', 'chest')
    hang(m, lambda u, v: (math.sin(0.60 + (math.tau - 1.20) * u) * (0.158 - 0.030 * v), 1.560 - 0.115 * v - 0.030 * max(0, 1 - min(u, 1 - u) * 6), -0.012 + math.cos(0.60 + (math.tau - 1.20) * u) * (0.146 - 0.026 * v)), cream, TEAM, 'chest', 36, 6, 'cloth', 'team', navy, 0.006, ('top', 'left', 'right'))
    for s in S2:
        x, hx, d = XY(s)
        guard(m, (x, 0), [(1.425, 0.088), (1.36, 0.098), (1.300, 0.100)], s * 1.57 - 1.75, s * 1.57 + 1.75, cream, 'cloth', f'upper{d}', navy, trim_r=0.0065); m.put(dome((x, 1.402, 0), 0.086, 0.052, 24, (0.95, 1.02), (0, 0, -s * 0.2)), cream, 'cloth', f'upper{d}')
        for i in range(9): m.put(L.ring('wind', (x, 1.005 - 0.021 * i, 0.006), (0.060 - 0.0024 * i, 0.059 - 0.0024 * i), 0.026, 0.005, segments=24, rot=(0.14 * (-1) ** i, 0, 0.10 * (-1) ** (i // 2))), lambda p: mix(0xefe8d6, 0xc8bda2, np.clip(noise(p, 40, 3), 0, 1) * 0.6), 'cloth', f'fore{d}')
        for k in range(2): hang(m, lambda u, v, k=k, s=s, x=x: (x + s * (0.058 + 0.012 * v), 0.965 - 0.02 * k - 0.12 * v, -0.010 - 0.02 * k + (u - 0.5) * 0.018 - 0.03 * v), cream, cream, f'fore{d}', 2, 6, centre=(x, None, 0))
    wrap(m, 1.195, 0.076, 0.062)
    m.put(L.ring('sarashi', (0, 1.075, 0), (0.140, 0.108), 0.13, 0.008, segments=36), lambda p: mix(0xefe8d6, 0xb8ab8c, (np.mod(p[:, 1] + 0.02 * np.sin(np.arctan2(p[:, 0], p[:, 2]) * 2), 0.028) < 0.004) * 1.0), 'cloth', 'torso')
    # Loose trousers bloused into boots, a rope for a belt, a jacket sleeve's worth of sash.
    P.trousers(m, navy, 1.0, (0.118, 0.122, 0.112, 0.070), bottom=0.21, fold=0.013, seed=29, tris=3600)
    m.put(L.ring('sash', (0, 0.965, 0), (0.168, 0.132), 0.075, 0.014, segments=40), TEAM, 'team', 'hips'); m.put(ball((0.105, 0.965, 0.122), (0.030, 0.030, 0.024), 14), TEAM, 'team', 'hips'); [hang(m, lambda u, v, k=k: (0.105 + 0.030 * k + (u - 0.5) * (0.050 + 0.020 * v) + 0.02 * v, 0.955 - (0.40 - 0.07 * k) * v, 0.135 + 0.040 * v + 0.012 * math.sin(u * 5 + v * 5)), TEAM, TEAM, legs_weight(), 6, 14, 'team', 'team') for k in range(2)]
    m.put(cable([(math.sin(t) * 0.182, 0.990 + 0.010 * math.sin(t * 2), math.cos(t) * 0.146) for t in np.linspace(0, math.tau, 28)], 0.011, 8, 2), rope, 'cloth', 'hips')
    footwear(m, 0x33363f, 0xe8e2d2, 'leather', height=0.19, width=0.058)
    for s in S2: x, hx, d = XY(s); m.put(lat([(0.12, 0.060), (0.20, 0.066), (0.245, 0.078), (0.262, 0.076), (0.264, 0.066)], (hx, 0, -0.004), 'y', 26), 0x33363f, 'leather', f'shin{d}'); [m.put(L.ring('strap', (hx, y, -0.002), (r_, r_), 0.018, 0.006, segments=26), TEAM, 'team', f'shin{d}') for y, r_ in ((0.150, 0.068), (0.200, 0.073))]; [m.put(L.strap('lace', [(hx - 0.05, 0.070, z), (hx, 0.140 - 0.35 * (z - 0.05), z + 0.01), (hx + 0.05, 0.070, z)], 0.020, 0.006, None, (0, 1, 0)), cream, 'cloth', f'foot{d}') for z in (0.045, 0.095)]
    f = Field(); f.add(K.torus, (0, 1.490, 0.004), (0, 1, 0.12), 0.074, 0.022); f.push(cloth(0.004, 13, 6)); m.put(sculpt(f, (-0.13, 1.44, -0.12), (0.13, 1.54, 0.13), 0.0064, 900), 0x23262f, 'cloth', 'chest')
    _mask(m, 0xe6e8ee, 0x2b3450); gold_hair = lambda p: mix(mix(0xb8742a, 0xf4c65a, np.clip(noise(p, (60, 10, 60), 5) * 0.9 + 0.45, 0, 1)), 0xffe9a8, K.smooth01(1.86, 2.04, p[:, 1]) * 0.6)
    scalp(m, gold_hair); locks(m, _spikes(11, 72, 0.35, 1.2, (0.13, 0.27), thick=0.025, wild=0.55), gold_hair)
    # The headband: a plate with his star on it, tails as long as his backstory.
    m.put(L.ring('band', (0, 1.738, -0.006), (0.106, 0.116), 0.036, 0.007, segments=40, rot=(-0.16, 0, 0)), TEAM, 'team', 'head'); m.put(L.place(L.curved_panel('plate', 0.105, 0.040, 0.007, 0.105, bevel=0.003), (0, 1.755, 0.1215), (-0.16, 0, 0)), 0x9aa3ae, 'metal', 'head'); hot(m, L.place(tidy(P.pan(star(0.015, 0.36), 0.004, bev=0)), (0, 1.755, 0.1235), (-0.16, 0, 0)), 'head')
    for k in range(2): hang(m, lambda u, v, k=k: (0.02 * (2 * k - 1) + (0.10 * (2 * k - 1)) * v + 0.02 * math.sin(v * 5 + k), 1.715 - 0.12 * v - 0.08 * k * v + (u - 0.5) * (0.034 + 0.026 * v) + 0.02 * math.sin(v * 6 + 2 * k), -0.122 - 0.40 * v), TEAM, TEAM, 'swayS', 4, 18, 'team', 'team', centre=(0.4, None, -0.3))
    locks(m, [([(x * 0.7, 1.805, 0.050), (x * 1.05, 1.815, 0.115), (x * 1.35, 1.760, 0.150), (x * 1.45, y, 0.128 - abs(x) * 0.2)], 0.0155) for x, y in ((-0.098, 1.650), (-0.078, 1.690), (-0.054, 1.672), (-0.032, 1.712), (-0.008, 1.690), (0.018, 1.716), (0.040, 1.684), (0.062, 1.708), (0.084, 1.668), (0.100, 1.640))], gold_hair); K.gloves(m, 0x33363f, 'leather', 0.98); return m


def protagonistD():
    """Final Form: the budget went into this one."""
    m = model('protagonistD', ('swayF', 'head', (0, 0.18, 0)), ('spinZ', 'chest', (0, 0.14, -0.260)), ('swayC', 'hips', (0, 0.05, -0.1)))
    white, dark, gold = 0xf2f1ee, 0x191a22, 0xd8b25a
    suit(m, dark, 'leather', bulk=1.02)
    # Light under the skin: seams that run from the chest out to the hands and feet.
    vein = lambda pts, b, r=0.0055: glow(m, cable(pts, r, 7, 5), b)
    fr = H.on(m.parts[0]['o'], 0.0015)
    for s in S2:
        x, hx, d = XY(s); on_ = lambda pts: [(s * a, b, fr(s * a, b)) for a, b in pts]
        vein(on_([(0.020, 1.290), (0.070, 1.325), (0.120, 1.390), (0.150, 1.420)]), 'chest'); vein(on_([(0.018, 1.265), (0.055, 1.245), (0.100, 1.255), (0.135, 1.290)]), 'chest'); vein(on_([(0.012, 1.240), (0.040, 1.150), (0.050, 1.060), (0.075, 0.965)]), K.TRUNK)
        vein([(x + s * 0.070, 1.36, 0.022), (x + s * 0.068, 1.24, 0.030), (x + s * 0.050, 1.10, 0.026)], f'upper{d}'); vein([(x + s * 0.052, 1.03, 0.026), (x + s * 0.060, 0.955, 0.024), (x + s * 0.040, 0.85, 0.022)], f'fore{d}'); vein([(hx + s * 0.070, 0.84, 0.040), (hx + s * 0.050, 0.70, 0.072), (hx + s * 0.040, 0.52, 0.060)], f'thigh{d}'); vein([(hx + s * 0.030, 0.40, 0.056), (hx + s * 0.036, 0.28, 0.044), (hx + s * 0.026, 0.13, 0.044)], f'shin{d}')
    hot(m, L.place(tidy(P.pan(star(0.046, 0.30, 4, 1.35), 0.014, bev=0.003)), (0, 1.275, fr(0, 1.275) + 0.004)), 'chest'); m.put(L.ring('mount', (0, 1.275, fr(0, 1.275) + 0.001), (0.050, 0.056), 0.008, 0.006, axis='z', segments=34), gold, 'metal', 'chest')
    # White-and-gold plates that hover a finger off the body.
    for s in S2:
        x, hx, d = XY(s)
        guard(m, (0, 0), [(1.440, 0.150), (1.38, 0.196), (1.300, 0.200), (1.205, 0.176)], s * 0.62, s * 2.75, white, 'paint', 'chest', gold, 0.0, 0.03, 0.0, 0.84, 18)
        for i, (r_, y, pt) in enumerate(((0.122, 1.430, 0.02), (0.134, 1.375, 0.04))): guard(m, (x + s * 0.012, 0), [(y + 0.045, r_ * 0.72), (y + 0.012, r_ * 0.95), (y - 0.040, r_)], s * 1.57 - 1.35, s * 1.57 + 1.35, white, 'paint', f'upper{d}', gold, 0.010, pt, 0.02 if i == 0 else 0.0, 1.05, 16)
        m.put(fin([(0.05, 1.47), (0.01, 1.50), (-0.13, 1.62), (-0.10, 1.54), (-0.17, 1.55), (-0.08, 1.46)], 0.010, x + s * 0.060, -s * 0.30), gold, 'metal', f'upper{d}')
        guard(m, (x, 0.006), [(1.005, 0.074), (0.97, 0.082), (0.850, 0.062)], s * 1.57 - 1.5, s * 1.57 + 1.5, white, 'paint', f'fore{d}', gold, 0.010, 0.0, 0.05); guard(m, (hx, 0.012), [(0.80, 0.112), (0.72, 0.114), (0.560, 0.090)], s * 0.55 - 1.0, s * 0.55 + 1.0, white, 'paint', f'thigh{d}', gold, 0.010, 0.05, 0.02)
        guard(m, (hx, -0.004), [(0.440, 0.074), (0.36, 0.088), (0.24, 0.084), (0.115, 0.066)], -1.25, 1.25, white, 'paint', f'shin{d}', gold, 0.018, 0.0, 0.085)
        H_ = [(0.0, 0.16), (0.0, 0.33), (-0.17, 0.44), (-0.10, 0.31), (-0.15, 0.26), (-0.06, 0.20)]; m.put(fin([(z - 0.075, y) for z, y in H_], 0.009, hx), gold, 'metal', f'shin{d}')
        wrap(m, 1.170, 0.068, 0.050, tail=False, sides=(s,))
    footwear(m, dark, 0x101116, 'leather', white, cap=gold); belt(m, white, 0.975, (0.156, 0.122), 0.040, gold, 'paint')
    hang(m, skirt_fn(1.15, math.tau - 1.15, 0.970, 0.18, 0.162, 0.330, 9, 0.022, 0.86, ragged(0.30, 6, 0.8), back=0.05), lambda p: mix(0xffffff, 0xffffff, p[:, 1] * 0), TEAM, 'swayC', 60, 24, 'cloth', 'team', gold, 0.0045); hang(m, lambda u, v: ((u - 0.5) * (0.13 + 0.05 * v), 0.965 - 0.42 * v * (1 - 0.22 * abs(2 * u - 1)), 0.130 + 0.05 * v + 0.008 * math.sin(u * 9) * v), TEAM, TEAM, legs_weight(), 14, 14, 'team', 'team', gold, 0.004)
    # A halo that turns, blades of light orbiting it.
    c0 = np.array((0, 1.380, -0.260)); m.put(lat([(0.007 * math.sin(q), 0.235 + 0.007 * math.cos(q)) for q in np.linspace(0, math.tau, 9)[:-1]], tuple(c0), 'z', 64, closed=True), gold, 'metal', 'spinZ'); glow(m, lat([(0.0045 * math.sin(q), 0.215 + 0.0045 * math.cos(q)) for q in np.linspace(0, math.tau, 9)[:-1]], tuple(c0), 'z', 64, closed=True), 'spinZ')
    for i in range(8): t = math.tau * i / 8; d_ = np.array((math.sin(t), math.cos(t), 0)); k = 1.0 if i % 2 == 0 else 0.62; o = pan([(-0.020 * k, 0.0), (0, -0.030 * k), (0.020 * k, 0.0), (0, 0.120 * k)], 0.008, bev=0.002); L.place(o, tuple(c0 + d_ * 0.262), (0, 0, -t)); (hot if i % 2 == 0 else glow)(m, o, 'spinZ')
    neckpiece(m, white, 'paint', 1.435, 1.560, 0.122, 0.088, gold, 2); _mask(m, white, gold, lower=0x1f202a)
    # Hair that has caught fire and does not mind.
    flamy = lambda p: mix(0xffffff, 0x5a5a5a, K.smooth01(1.80, 2.05, p[:, 1])); scalp(m, white, finish='hair'); sp = _spikes(7, 78, 0.15, 2.0, (0.13, 0.28), thick=0.023, wild=0.45); locks(m, sp[::3], white); locks(m, sp[1::3], flamy, 'teamglow', 'swayF'); locks(m, sp[2::3], white, bone='head')
    locks(m, [([(x * 0.7, 1.805, 0.050), (x * 1.05, 1.83, 0.110), (x * 1.35, 1.790, 0.150), (x * 1.4, y, 0.132 - abs(x) * 0.2)], 0.019) for x, y in ((-0.085, 1.690), (-0.045, 1.715), (0.010, 1.708), (0.052, 1.718), (0.088, 1.688))], white); K.gloves(m, dark, 'leather', 0.98); return m


# ================================================================== THE VANGUARD: first through the door

def _helm(m, tone, finish='steel', r=(0.118, 0.126, 0.134), chin=(0.066, 0.048), keel=0.010, cuts=(), low=1.565, adds=None, light=True, ztop=-0.006):
    """A closed helm sculpted in one, its slits cut through to light behind."""
    def base(g): f = Field(); f.add(E, (0, 1.692, ztop), tuple(np.array(r) - g)); f.add(R, (0, 1.695, 0.070), (0, 1.592, 0.092), chin[0] - g, chin[1] - g, blend=0.04); return f
    f = base(0)
    if adds: adds(f)
    if keel: f.push(lambda p: -keel * np.exp(-(p[..., 0] / 0.014) ** 2) * (p[..., 2] > -0.12))
    f.cut(B, (0, low - 0.095, 0), (0.3, 0.095, 0.3), blend=0.006)
    for pts, w, z in cuts:
        f.cut(slot, pts, w, z, blend=0.003)
    m.put(sculpt(f, (-0.17, low - 0.03, -0.18), (0.17, 1.87, 0.27), 0.0054, 6600), tone, finish, 'head'); z = H.on(m.parts[-1]['o'], 0.001)
    if light:
        f = base(0.010); f.cut(lambda p: p[..., 2] - 0.02, blend=0.002); m.put(sculpt(f, (-0.14, 1.55, 0.01), (0.14, 1.81, 0.17), 0.0072, 1200), GLOW, 'teamglow', 'head')
    return z


def _mirror(pts): return [(-x, y) for x, y in pts[::-1]] + list(pts)


def _wing(m, s, x, y, z, k, tone, bone='head', n=5, tilt=0.24, back=1.0):
    """A wing of separate feathers, swept back."""
    for i in range(n):
        a = 0.42 + 0.24 * i; ln = (0.175 - 0.022 * i) * k; w = 0.020 * k; d_ = np.array((-math.sin(a) * back, math.cos(a))); q = np.array((z - 0.006 * i * k, y + 0.006 * i * k)); nrm = np.array((d_[1], -d_[0]))
        pts = [q - nrm * w * 0.6, q + d_ * ln * 0.55 - nrm * w, q + d_ * ln, q + d_ * ln * 0.80 + nrm * w * 0.9, q + nrm * w * 0.6]; m.put(fin([tuple(p) for p in pts], 0.007, x + s * 0.004 * i, -s * tilt), tone, 'metal', bone)


def vanguardA():
    """Refined: full plate that fits, a crest, a cape."""
    m = model('vanguardA', CAPE)
    steel, edge, dark, gold = P.worn(0x868f9a, 0x5a626c, 0.55, 9, 4), P.worn(0xb6bec7, 0x7a828c, 0.5, 9, 6), 0x24272d, GOLD
    suit(m, dark, 'steel', rib=0.0025); front = cuirass(m, steel, keel=0.015)
    line(m, front, ((0.010, 1.110), (0.060, 1.160), (0.120, 1.235), (0.146, 1.330)), 0.0062, gold); line(m, front, ((0.010, 1.430), (0.062, 1.436), (0.112, 1.424)), 0.0055, gold); line(m, front, ((0.012, 1.180), (0.052, 1.225), (0.086, 1.300), (0.080, 1.385)), 0.0036, gold)
    hot(m, tidy(P.pan(star(0.046, 0.30, 4, 1.45), 0.012, (0, 1.318, front(0, 1.318) + 0.003), (-0.05, 0, 0), 0.002)), 'chest'); waist(m, each(edge, steel), gold, n=4, r=0.146)
    for s in S2:
        x, hx, d = XY(s); shoulder(m, s, each(steel, edge), gold, r=0.130, n=5, drop=0.043, ridge=0.010, point=0.018);
        for i in range(3): guard(m, (hx * 0.9, 0.0), [(0.930 - 0.050 * i, 0.108 + 0.006 * i), (0.872 - 0.050 * i, 0.118 + 0.006 * i)], s * 0.75 - 0.72, s * 0.75 + 0.95, each(edge, steel)(i), 'steel', 'hips' if i == 0 else f'thigh{d}', gold, 0.004, 0.012)
    arm_plates(m, steel, gold, elbow=edge, wing=0.03); leg_plates(m, steel, gold, knee=edge); footwear(m, dark, 0x17181c, 'steel', each(steel, edge), cap=edge); wrap(m, 1.140, 0.069, 0.044, tail=False); belt(m, 0x3a271a, 0.958, (0.176, 0.142), 0.038, gold)
    for z0, k in ((0.158, 1), (-0.150, -1)): hang(m, lambda u, v, z0=z0, k=k: ((u - 0.5) * (0.140 + 0.050 * v), 0.950 - 0.45 * v * (1 - 0.16 * abs(2 * u - 1) ** 1.2 + 0.0), z0 + k * (0.030 * v + 0.007 * math.sin(u * 12) * v)), TEAM, 0x2a2c34, legs_weight(), 18, 16, 'team', trim=gold, trim_r=0.0042)
    hang(m, cape_fn(1.455, 0.26, 0.165, 0.285, -0.165, -0.300, 4.5, 0.020), TEAM, 0x2a2c34, 'swayC', 44, 24, 'team', trim=gold, trim_r=0.0042); [m.put(ball((s * 0.128, 1.452, 0.092), (0.022, 0.022, 0.013), 16), gold, 'metal', 'chest') for s in S2]; P.chainlinks(m, [(-0.115, 1.446, 0.106), (0.0, 1.405, 0.150), (0.115, 1.446, 0.106)], gold, 'chest', 0.011, 'metal')
    neckpiece(m, each(steel, edge), 'steel', 1.440, 1.570, 0.126, 0.090, gold); under(m, dark, 'steel')
    z = _helm(m, steel, cuts=((_mirror([(0.012, 1.690), (0.108, 1.710)]), 0.0095, 0.02), ([(0, 1.688), (0, 1.604)], 0.0070, 0.06)))
    for s in S2:
        for i in range(4):
            for j in range(3): xx, yy = s * (0.026 + 0.012 * i), 1.634 - 0.014 * j - 0.003 * i; m.put(ball((xx, yy, z(xx, yy) - 0.002), 0.0042, 6), 0x0d0e10, 'rubber', 'head')
        line(m, z, ((0.014, 1.712), (0.060, 1.722), (0.108, 1.734)), 0.0048, gold, bone='head') if s > 0 else None; m.put(lat([(-0.004, 0), (-0.004, 0.028), (0.010, 0.026), (0.016, 0.012), (0.016, 0)], (s * 0.116, 1.694, 0.006), 'x', 20, rot=(0, 0 if s > 0 else math.pi, 0)), gold, 'metal', 'head'); _wing(m, s, s * 0.126, 1.700, -0.005, 1.0, gold)
    # A crest of horsehair, in the team's colour.
    for i in range(15): t = -0.15 + 1.75 * i / 14; q = np.array((0, 1.692 + math.cos(t) * 0.128, -0.006 - math.sin(t) * 0.134)); d_ = np.array((0, math.cos(t), -math.sin(t))); m.put(cable([tuple(q), tuple(q + d_ * 0.045 + (0.004 * (-1) ** i, 0, -0.004)), tuple(q + d_ * (0.070 + 0.020 * math.sin(i * 0.23)) + (0, -0.004, -0.030))], [0.014, 0.019, 0.004], 8, 4, flat=0.8), TEAM, 'team', 'head')
    m.put(cable([(0, 1.692 + math.cos(t) * 0.132, -0.006 - math.sin(t) * 0.138) for t in np.linspace(-0.25, 1.70, 14)], 0.0085, 8, 2), gold, 'metal', 'head'); K.gloves(m, 0x868f9a, 'steel', 1.06); return m


def vanguardB():
    """The Paladin: white and gold, a sun behind the helm."""
    m = model('vanguardB', CAPE, ('spinZ', 'head', (0, 0.18, -0.150)))
    white, pearl, gold, dark = 0xeceae4, 0xd2d0ca, P.worn(0xd0a546, 0x8a6a2a, 0.4, 10), 0x3a3a42
    suit(m, dark, 'steel', rib=0.0025); front = cuirass(m, white, 'paint', keel=0.010, w=1.04)
    # Gilded: a sun on the chest, laurels under it, scales at the waist.
    for i in range(16): t = math.tau * i / 16; k = 0.074 if i % 2 == 0 else 0.054; xx, yy = math.sin(t) * k, 1.315 + math.cos(t) * k; m.put(cable([(math.sin(t) * 0.030, 1.315 + math.cos(t) * 0.030, front(math.sin(t) * 0.030, 1.315 + math.cos(t) * 0.030, 0.003)), (xx, yy, front(xx, yy, 0.002))], [0.0085, 0.0015], 6, 3, flat=0.6), gold, 'metal', 'chest')
    hot(m, ball((0, 1.315, front(0, 1.315)), (0.028, 0.028, 0.014), 22), 'chest'); m.put(L.ring('sun', (0, 1.315, front(0, 1.315) + 0.002), (0.030, 0.030), 0.012, 0.005, axis='z', segments=34), gold, 'metal', 'chest')
    line(m, front, ((0.012, 1.098), (0.070, 1.130), (0.128, 1.190), (0.152, 1.300)), 0.0078, gold); line(m, front, ((0.010, 1.434), (0.062, 1.440), (0.116, 1.426)), 0.0075, gold)
    for s in S2:
        for i in range(5): a = 0.5 + 0.20 * i; xx, yy = s * (0.030 + 0.020 * i), 1.150 + 0.016 * i; m.put(L.place(ball((0, 0, 0), (0.0065, 0.015, 0.004), 10), (xx, yy + 0.014, front(xx, yy + 0.014, 0.002)), (0, 0, -s * a)), gold, 'metal', 'chest')
    for j in range(4):
        for i in range(22): t = math.tau * (i + 0.5 * (j % 2)) / 22; r_ = 0.150 + 0.008 * j; m.put(L.place(L.place(pan([(-0.021, 0.018), (-0.021, -0.008), (0, -0.030), (0.021, -0.008), (0.021, 0.018)], 0.005, bev=0.001), (0, 0, 0), (0.12, 0, 0)), (math.sin(t) * r_, 1.050 - 0.034 * j, math.cos(t) * r_ * 0.82), (0, t, 0)), gold if (i + j) % 2 else white, 'metal' if (i + j) % 2 else 'paint', 'torso' if j < 2 else 'hips')
    for s in S2:
        x, hx, d = XY(s); shoulder(m, s, each(white, gold), gold, 'paint', r=0.150, n=3, drop=0.058, ridge=0.0, sweep=1.7, x_out=0.014, cap=white); m.put(L.place(L.ring('boss', (0, 0.0, 0), (0.040, 0.040), 0.010, 0.007, segments=26), (x + s * 0.072, 1.470, 0), (0, 0, -s * 0.72)), gold, 'metal', f'upper{d}'); glow(m, L.place(dome((0, 0, 0), 0.034, 0.014, 22), (x + s * 0.073, 1.471, 0), (0, 0, -s * 0.72)), f'upper{d}')
    arm_plates(m, white, gold, 'paint', elbow=gold, wing=0.02, cuff=0.010); leg_plates(m, white, gold, 'paint', knee=gold); footwear(m, dark, 0x2a2a30, 'steel', each(white, gold), cap=gold); wrap(m, 1.110, 0.066, 0.040, tail=False); belt(m, 0x6a4a2a, 0.935, (0.176, 0.142), 0.036, gold)
    # The surcoat to the shins, split at the sides, sunburst on it; a mantle over one shoulder.
    for k in (1, -1): hang(m, lambda u, v, k=k: (math.sin((u - 0.5) * 1.75) * (0.172 + 0.040 * v), 0.930 - 0.66 * v, k * (math.cos((u - 0.5) * 1.75) * (0.142 + 0.060 * v) + 0.009 * v * math.sin(u * 16))), TEAM, white, legs_weight(0.93, 0.60, 0.75), 28, 22, 'team', trim=gold, trim_r=0.0055)
    m.put(L.place(pan(star(0.060, 0.34, 6, 1.0), 0.004, bev=0), (0, 0.610, 0.178), (-0.09, 0, 0)), gold, 'metal', legs_weight(0.93, 0.60, 0.75))
    hang(m, cape_fn(1.46, 0.20, 0.175, 0.320, -0.170, -0.320, 5, 0.022), white, TEAM, 'swayC', 46, 24, 'cloth', 'team', gold, 0.0055); neckpiece(m, each(white, gold, white), 'paint', 1.440, 1.572, 0.130, 0.092, gold); under(m, dark, 'steel')
    z = _helm(m, white, 'paint', keel=0.006, cuts=((_mirror([(0.016, 1.682), (0.060, 1.692), (0.104, 1.722)]), 0.0085, 0.02), ([(0, 1.655), (0, 1.590)], 0.0050, 0.06), ([(0.022, 1.650), (0.020, 1.600)], 0.0042, 0.06), ([(-0.022, 1.650), (-0.020, 1.600)], 0.0042, 0.06)))
    line(m, z, ((0.004, 1.700), (0.060, 1.712), (0.110, 1.744)), 0.0068, gold, bone='head'); line(m, z, ((0.006, 1.700), (0.010, 1.760), (0.006, 1.812)), 0.0058, gold, bone='head'); m.put(cable([(0, 1.702, z(0, 1.702)), (0, 1.660, z(0, 1.660) + 0.004), (0, 1.640, z(0, 1.640) + 0.002)], [0.010, 0.008, 0.002], 8), gold, 'metal', 'head')
    for s in S2: _wing(m, s, s * 0.122, 1.705, 0.010, 1.55, gold if s else gold, n=7, tilt=0.30); m.put(lat([(-0.004, 0), (-0.004, 0.030), (0.012, 0.028), (0.020, 0.012), (0.020, 0)], (s * 0.114, 1.700, 0.012), 'x', 22, rot=(0, 0 if s > 0 else math.pi, 0)), white, 'paint', 'head')
    c0 = np.array((0, 1.700, -0.150)); glow(m, lat([(0.0055 * math.sin(q), 0.190 + 0.0055 * math.cos(q)) for q in np.linspace(0, math.tau, 9)[:-1]], tuple(c0), 'z', 64, closed=True), 'spinZ')
    for i in range(20): t = math.tau * i / 20; k = 0.070 if i % 2 == 0 else 0.036; d_ = np.array((math.sin(t), math.cos(t), 0)); o = pan([(-0.010, 0), (0.010, 0), (0, k)], 0.006, bev=0.001); L.place(o, tuple(c0 + d_ * 0.197), (0, 0, -t)); m.put(o, gold, 'metal', 'spinZ')
    K.gloves(m, 0xd8b25a, 'metal', 1.06); return m


def vanguardC():
    """The Dragoon: he killed it, he wears it."""
    m = model('vanguardC', CAPE, ('swayT', 'hips', (0, 0.06, -0.13)))
    green, bronze, horn, dark = 0x2f5a4c, P.worn(0x9a7038, 0x4a5a40, 0.5, 11), lambda p: mix(0x3a3228, 0xd8c8a0, K.smooth01(1.50, 1.62, p[:, 1])), 0x1e2422
    def scales(p): a = np.arctan2(p[:, 0], p[:, 2]); u, v = a * 7.5, p[:, 1] * 30; r = np.floor(v); e = np.abs(np.mod(u + 0.5 * np.mod(r, 2), 1) - 0.5) * 2; k = np.mod(v, 1); return mix(green, 0x7aa07a, np.clip((k - 0.55 + 0.4 * e) * 1.6, 0, 1) * 0.75) * (0.55 + 0.45 * np.clip(k * 3 - e * 0.5, 0, 1))[:, None]
    bump = lambda p: -0.0045 * np.mod(-p[..., 1] * 30, 1)
    suit(m, scales, 'steel', rib=0.0, tris=6200)
    front = cuirass(m, bronze, keel=0.026, abs_=True); line(m, front, ((0.012, 1.120), (0.080, 1.190), (0.140, 1.300)), 0.0060, 0xd8b25a); line(m, front, ((0.020, 1.425), (0.070, 1.400), (0.120, 1.420)), 0.0060, 0xd8b25a)
    hot(m, L.place(ball((0, 0, 0), (0.022, 0.034, 0.012), 18), (0, 1.335, front(0, 1.335) + 0.004)), 'chest'); m.put(L.place(ball((0, 0, 0), (0.0045, 0.028, 0.006), 10), (0, 1.335, front(0, 1.335) + 0.014)), 0x0c0d0c, 'eye', 'chest'); m.put(L.ring('socket', (0, 1.335, front(0, 1.335) + 0.003), (0.026, 0.038), 0.010, 0.006, axis='z', segments=30), bronze, 'metal', 'chest')
    waist(m, each(green, bronze), None, n=5, y=1.060, r=0.148, step=0.034)
    # Shoulders out of the wings' joints: overlapping scales that end in spines.
    for s in S2:
        x, hx, d = XY(s); shoulder(m, s, each(bronze, green, bronze, green, bronze), None, r=0.132, n=6, drop=0.036, point=0.045, flare=0.010, ridge=0.014)
        for k in range(4): m.put(spike((x + s * (0.010 + 0.030 * k), 1.480 - 0.022 * k, -0.010), (x + s * (0.045 + 0.062 * k), 1.640 - 0.055 * k, -0.105), 0.026 - 0.003 * k, (s * 0.010, 0.012, 0.012), sides=9, steps=7), horn, 'bone', f'upper{d}')
        for k in range(3): m.put(spike((x + s * 0.066, 0.985 - 0.045 * k, -0.012), (x + s * 0.112, 1.050 - 0.045 * k, -0.070), 0.014, (s * 0.01, 0, 0), sides=8, steps=5), lambda p: mix(0x3a3228, 0xd8c8a0, K.smooth01(0.98, 1.05, p[:, 1])), 'bone', f'fore{d}')
        for k in range(5): a = s * (0.35 + 0.42 * k); guard(m, (0, 0), [(0.950, 0.172), (0.86, 0.192), (0.780, 0.200)], a - 0.24, a + 0.24, bronze if k % 2 else green, 'steel', 'hips' if k in (0, 4) else f'thigh{d}', None, 0.012, 0.06, 0.0, 0.84, 8)
    arm_plates(m, bronze, None, elbow=green, ridge=0.014); leg_plates(m, bronze, None, knee=green, ridge=0.022, point=0.05); footwear(m, dark, 0x141816, 'leather', each(bronze, green), cap=bronze); wrap(m, 1.125, 0.071, 0.050); belt(m, 0x3a2a1c, 0.955, (0.180, 0.146), 0.036, 0xd8b25a)
    [m.put(spike((hx + e * 0.026, 0.045, 0.165), (hx + e * 0.034, 0.012, 0.215), 0.012, (0, 0.012, 0), sides=7), 0xd8c8a0, 'bone', f'foot{d}') for s in S2 for hx, d in ((s * 0.13, side(s)),) for e in (-1, 0, 1)]
    # A cloak cut from its wings: membrane in the team's colour between bone fingers.
    fn = cape_fn(1.455, 0.22, 0.175, 0.350, -0.165, -0.310, 0.0, 0.0, rag=lambda u: 1 - 0.20 * abs(math.sin(u * math.pi * 4)) ** 0.7, wrap=1.6)
    hang(m, fn, lambda p: mix(0xffffff, 0x8a8a8a, np.clip(ridges(p, 9, 4), 0, 1) * 0.6), dark, 'swayC', 56, 24, 'team', centre=(0, None, 0)); [m.put(cable([tuple(np.array(fn(i / 4, v)) + (0, 0, -0.010)) for v in np.linspace(0, 1, 9)], [0.017, 0.015, 0.012, 0.009, 0.003], 8, 3), 0x5a4a38, 'bone', 'swayC') for i in range(5)]
    for i in range(7): y = 1.40 - 0.062 * i; m.put(spike((0, y, -0.150 + 0.030 * K.smooth01(1.2, 1.0, y)), (0, y + 0.030, -0.215 + 0.030 * K.smooth01(1.2, 1.0, y)), 0.018, sides=7), horn if i < 1 else 0xb8a880, 'bone', 'chest' if i < 4 else 'torso') if False else None
    neckpiece(m, each(green, bronze, green), 'steel', 1.440, 1.575, 0.128, 0.092, None, 4); under(m, dark, 'steel')
    # The helm: the dragon's own head, jaws open round a dark visor.
    def add(f):
        f.limb([(0, 1.775, 0.050), (0, 1.758, 0.140), (0, 1.728, 0.205)], [0.070, 0.050, 0.030], blend=0.035)
        for s in S2: f.add(E, (s * 0.056, 1.768, 0.096), (0.030, 0.016, 0.044), blend=0.016); f.cut(E, (s * 0.018, 1.738, 0.226), (0.007, 0.006, 0.014), blend=0.004)
    _helm(m, lambda p: mix(green, 0x1c3a32, np.clip(fbm(p, 14, 3, 5) + 0.2, 0, 1) * 0.8), keel=0.008, adds=add, cuts=((_mirror([(0.0, 1.672), (0.100, 1.694)]), 0.0230, 0.03),), light=False)
    visor(m, 0.108, 1.676, 1.05, 0.062, 0x0a0c0b, 'eye', deep=1.12, slant=0.010); [hot(m, cable([(s * 0.018, 1.670, 0.1270), (s * 0.050, 1.684, 0.1165), (s * 0.084, 1.704, 0.0870)], [0.003, 0.0085, 0.002], 8, 5, flat=0.6), 'head') for s in S2]
    for s in S2:
        for i in range(6): t = 0.12 + 0.19 * i; m.put(spike((s * math.sin(t) * 0.090, 1.725 + 0.006 * i, 0.030 + math.cos(t) * (0.150 - 0.012 * i)), (s * math.sin(t) * 0.094, 1.690 + 0.007 * i, 0.034 + math.cos(t) * (0.150 - 0.012 * i)), 0.0085, sides=7), 0xf0e8d0, 'bone', 'head'); m.put(spike((s * math.sin(t) * 0.066, 1.618 + 0.005 * i, 0.055 + math.cos(t) * (0.072 - 0.006 * i)), (s * math.sin(t) * 0.070, 1.650 + 0.005 * i, 0.062 + math.cos(t) * (0.074 - 0.006 * i)), 0.0075, sides=7), 0xf0e8d0, 'bone', 'head')
        hot(m, ball((s * 0.066, 1.776, 0.124), (0.008, 0.007, 0.012), 10), 'head'); hh = lambda p: mix(0x3a3228, 0xd8c8a0, K.smooth01(-0.08, -0.26, p[:, 2])); m.put(cable([(s * 0.060, 1.790, -0.020), (s * 0.098, 1.835, -0.110), (s * 0.118, 1.850, -0.215), (s * 0.110, 1.905, -0.310)], [0.027, 0.024, 0.017, 0.002], 10, 7), hh, 'bone', 'head'); m.put(cable([(s * 0.098, 1.740, -0.020), (s * 0.138, 1.752, -0.090), (s * 0.150, 1.780, -0.165)], [0.018, 0.014, 0.002], 9, 6), hh, 'bone', 'head'); m.put(spike((s * 0.100, 1.640, 0.020), (s * 0.140, 1.625, -0.050), 0.014, sides=8), 0x8a7a5a, 'bone', 'head')
    for i in range(6): t = 0.10 + 0.30 * i; q = np.array((0, 1.692 + math.cos(t) * 0.124, -0.006 - math.sin(t) * 0.132)); m.put(pan([(-0.001, 0), (0.001, 0), (0.0, 0.01)], 0.001) if False else spike(tuple(q), tuple(q + (0, math.cos(t) * 0.060 + 0.012, -math.sin(t) * 0.06 - 0.030)), 0.016, sides=7), TEAM, 'team', 'head')
    K.gloves(m, 0x4a4a38, 'steel', 1.06); return m


def vanguardD():
    """Mark VII: the same job, a thousand years later."""
    m = model('vanguardD')
    sand, char, dark, hazard = P.worn(0xb8b09c, 0x7a7262, 0.5, 8, 4), P.worn(0x4c5058, 0x33363c, 0.5, 9), 0x1c1e22, 0xe0a52a
    suit(m, dark, 'rubber', rib=0.004, bulk=1.02)
    slab = lambda pts, c, b, f='paint', bev=0.010: m.put(K.refine(hull(pts, bev, 2), 0.07), c, f, b)
    # The chest: angled armour in three blocks with a reactor sunk between them.
    for s in S2:
        slab([(s * x, y, z) for x, y, z in ((0.030, 1.425, 0.110), (0.165, 1.440, 0.070), (0.190, 1.330, 0.080), (0.060, 1.245, 0.130), (0.030, 1.400, 0.168), (0.145, 1.410, 0.130), (0.165, 1.330, 0.138), (0.062, 1.270, 0.178))], sand, 'chest'); slab([(s * x, y, z) for x, y, z in ((0.075, 1.250, 0.110), (0.180, 1.305, 0.070), (0.150, 1.120, 0.070), (0.080, 1.110, 0.095), (0.080, 1.240, 0.150), (0.160, 1.290, 0.112), (0.135, 1.135, 0.105), (0.085, 1.130, 0.130))], char, 'chest', 'steel')
        glow(m, cable([(s * 0.052, 1.238, 0.156), (s * 0.110, 1.276, 0.152), (s * 0.168, 1.318, 0.118)], 0.0042, 6), 'chest'); m.put(bx((0.052, 0.014, 0.008), (s * 0.095, 1.392, 0.156), rot=(-0.1, s * 0.28, -s * 0.08), bev=0.002), hazard, 'paint', 'chest')
        for i in range(3): slab([(s * x, y - 0.052 * i, z) for x, y, z in ((0.012, 1.110, 0.095), (0.078, 1.110, 0.085), (0.074, 1.066, 0.085), (0.012, 1.066, 0.095), (0.014, 1.104, 0.118), (0.070, 1.104, 0.106), (0.066, 1.072, 0.106), (0.014, 1.072, 0.118))], char, 'torso', 'steel', 0.005)
        slab([(s * x, y, z) for x, y, z in ((0.02, 1.445, -0.09), (0.165, 1.435, -0.08), (0.17, 1.17, -0.08), (0.02, 1.13, -0.09), (0.03, 1.43, -0.165), (0.145, 1.42, -0.150), (0.14, 1.19, -0.150), (0.03, 1.16, -0.165))], sand, 'chest')
        # Thrusters, and what holds them on.
        cc = (s * 0.090, 1.290, -0.195); m.put(tidy(lat([(-0.115, 0.036), (-0.105, 0.052), (0.02, 0.052), (0.080, 0.044), (0.105, 0.028), (0.106, 0.0)], cc, 'y', 8, rot=(0.12, 0.39, s * 0.10))), char, 'steel', 'chest'); hot(m, lat([(-0.112, 0.034), (-0.095, 0)], cc, 'y', 20, rot=(0.12, 0, s * 0.10)), 'chest'); m.put(lat([(0.030, 0.0545), (0.008, 0.0545)], cc, 'y', 8, rot=(0.12, 0.39, s * 0.10)), TEAM, 'team', 'chest')
    hot(m, lat([(0, 0.030), (0.010, 0.026), (0.014, 0)], (0, 1.332, 0.142), 'z', 6), 'chest'); m.put(lat([(-0.02, 0.046), (0.012, 0.046), (0.016, 0.040), (0.010, 0.033), (-0.01, 0.033)], (0, 1.332, 0.142), 'z', 6), char, 'steel', 'chest')
    slab([(e * x, y, z) for e in S2 for x, y, z in ((0.060, 1.005, 0.100), (0.080, 0.950, 0.110), (0.030, 0.840, 0.090), (0.050, 0.995, 0.140), (0.066, 0.950, 0.145), (0.022, 0.860, 0.118))], sand, 'hips'); belt(m, char, 0.985, (0.152, 0.118), 0.040, finish='steel')
    for s in S2:
        x, hx, d = XY(s)
        # Shoulders like the front of a truck; a lit stripe in each.
        slab([(x + s * a, y, z) for a, y, z in ((-0.060, 1.500, -0.085), (-0.060, 1.500, 0.085), (0.060, 1.490, -0.105), (0.060, 1.490, 0.105), (0.120, 1.400, -0.100), (0.120, 1.400, 0.100), (0.105, 1.290, -0.080), (0.105, 1.290, 0.080), (0.050, 1.300, -0.095), (0.050, 1.300, 0.095))], sand, f'upper{d}', bev=0.014); slab([(x + s * a, y, z) for a, y, z in ((0.112, 1.390, -0.060), (0.112, 1.390, 0.060), (0.104, 1.310, -0.050), (0.104, 1.310, 0.050), (0.132, 1.380, -0.050), (0.132, 1.380, 0.050), (0.124, 1.320, -0.040), (0.124, 1.320, 0.040))], TEAM, f'upper{d}', 'team', 0.004); glow(m, L.place(bx((0.130, 0.006, 0.010), (0, 0, 0), bev=0.001), (x + s * 0.002, 1.500, 0.060), (0, 0, -s * 0.08)), f'upper{d}'); m.put(K.text('07', 0.050, 0.004, (x + s * 0.134, 1.350, 0), (0, s * math.pi / 2, 0)), 0x1c1e22, 'paint', f'upper{d}')
        m.put(L.ring('joint', (x, 1.215, 0), (0.074, 0.074), 0.060, 0.012, segments=8), char, 'steel', f'upper{d}'); m.put(L.ring('band', (x, 1.160, 0), (0.070, 0.070), 0.026, 0.010, segments=28), TEAM, 'team', f'upper{d}')
        slab([(x + a, y, z) for a, y, z in ((-0.056, 1.010, -0.050), (0.056, 1.010, -0.050), (-0.056, 1.010, 0.060), (0.056, 1.010, 0.060), (-0.066, 0.960, 0.066), (0.066, 0.960, 0.066), (-0.066, 0.960, -0.056), (0.066, 0.960, -0.056), (-0.046, 0.845, -0.040), (0.046, 0.845, -0.040), (-0.046, 0.845, 0.054), (0.046, 0.845, 0.054))], sand, f'fore{d}'); slab([(x + s * a, y, z) for a, y, z in ((0.062, 0.985, -0.030), (0.062, 0.985, 0.040), (0.050, 0.870, -0.024), (0.050, 0.870, 0.034), (0.082, 0.970, -0.018), (0.082, 0.970, 0.028), (0.070, 0.885, -0.014), (0.070, 0.885, 0.024))], char, f'fore{d}', 'steel', 0.004); glow(m, bx((0.004, 0.070, 0.008), (x + s * 0.0785, 0.928, 0.005), rot=(0, 0, s * 0.14), bev=0.001), f'fore{d}')
        slab([(hx + s * a, y, z) for a, y, z in ((-0.062, 0.805, 0.080), (0.090, 0.830, 0.050), (0.098, 0.830, -0.040), (0.084, 0.560, -0.040), (-0.050, 0.540, 0.076), (0.070, 0.550, 0.070), (-0.045, 0.790, 0.125), (0.070, 0.800, 0.110), (0.055, 0.570, 0.112), (-0.036, 0.565, 0.116))], sand, f'thigh{d}'); m.put(bx((0.050, 0.030, 0.006), (hx + s * 0.012, 0.740, 0.127), rot=(-0.03, 0, 0), bev=0.002), hazard, 'paint', f'thigh{d}')
        slab([(hx + e * a, y, z) for e in S2 for a, y, z in ((0.050, 0.400, 0.050), (0.058, 0.480, 0.060), (0.040, 0.390, 0.115), (0.044, 0.470, 0.128), (0.030, 0.500, 0.100))], char, f'shin{d}', 'steel', 0.007); slab([(hx + e * a, y, z) for e in S2 for a, y, z in ((0.066, 0.375, 0.030), (0.074, 0.300, -0.080), (0.060, 0.120, -0.060), (0.066, 0.120, 0.050), (0.040, 0.370, 0.105), (0.040, 0.140, 0.085), (0.060, 0.360, -0.075))], sand, f'shin{d}'); [glow(m, bx((0.036, 0.006, 0.004), (hx, 0.300 - 0.030 * i, 0.1025 - 0.0030 * i), rot=(0.09, 0, 0), bev=0), f'shin{d}') for i in range(3)]
        slab([(hx + e * a, y, z) for e in S2 for a, y, z in ((0.062, 0.0, -0.090), (0.068, 0.0, 0.110), (0.050, 0.0, 0.190), (0.060, 0.055, 0.110), (0.044, 0.050, 0.185), (0.056, 0.115, -0.070), (0.052, 0.125, 0.045))], char, f'foot{d}', 'steel', 0.008); slab([(hx + e * a, y, z) for e in S2 for a, y, z in ((0.048, 0.055, 0.105), (0.038, 0.052, 0.175), (0.040, 0.105, 0.060), (0.034, 0.080, 0.130))], sand, f'foot{d}', bev=0.006)
    neckpiece(m, char, 'steel', 1.435, 1.565, 0.130, 0.090, None, 4); slab([(e * x, y, z) for e in S2 for x, y, z in ((0.10, 1.445, -0.14), (0.13, 1.560, -0.135), (0.10, 1.575, -0.10), (0.11, 1.450, -0.09))], sand, 'chest')
    # The helmet: a wedge, a wide visor bent round it, an antenna, lamps.
    under(m, dark, 'rubber'); slab([(e * x, y, z) for e in S2 for x, y, z in ((0.075, 1.815, 0.040), (0.070, 1.825, -0.080), (0.112, 1.765, 0.070), (0.118, 1.760, -0.110), (0.120, 1.690, 0.040), (0.116, 1.600, -0.080), (0.096, 1.580, 0.000), (0.055, 1.775, 0.120), (0.070, 1.720, -0.140), (0.070, 1.620, -0.125))], sand, 'head', bev=0.016); slab([(e * x, y, z) for e in S2 for x, y, z in ((0.090, 1.655, 0.040), (0.050, 1.645, 0.128), (0.036, 1.568, 0.118), (0.076, 1.562, 0.030), (0.088, 1.610, 0.020))], char, 'head', 'steel', 0.008)
    visor(m, 0.121, 1.700, 1.32, 0.078, 0x0a0d12, 'eye', 0.014, deep=1.04, slant=0.012, taper=0.55); visor(m, 0.1300, 1.7030, 1.05, 0.0145, GLOW, 'teamhot', 0.004, deep=1.04, slant=0.014, taper=0.8)
    for s in S2: [m.put(bx((0.016, 0.034, 0.010), (s * (0.018 + 0.019 * i), 1.600, 0.126 - 0.010 * i), rot=(0.1, s * 0.4, 0), bev=0.003), 0x17181b, 'rubber', 'head') for i in range(2)]; m.put(lat([(-0.01, 0), (-0.01, 0.034), (0.012, 0.034), (0.018, 0.026), (0.018, 0)], (s * 0.120, 1.680, -0.030), 'x', 6, rot=(0, 0 if s > 0 else math.pi, 0)), char, 'steel', 'head'); hot(m, lat([(0, 0.010), (0.006, 0)], (s * 0.080, 1.790, 0.084), 'z', 14, rot=(-0.4, s * 0.3, 0)), 'head')
    slab([(e * 0.020, y, z) for e in S2 for y, z in ((1.815, 0.075), (1.850, 0.020), (1.850, -0.090), (1.800, -0.130))], TEAM, 'head', 'team', 0.006); m.put(tub((0.128, 1.700, -0.055), (0.138, 1.930, -0.085), 0.0048, 8), char, 'metal', 'head'); hot(m, ball((0.138, 1.935, -0.086), 0.0085, 10), 'head'); K.gloves(m, 0x33363c, 'rubber', 1.08); return m


# ================================================================== THE FINAL BOSS: you unlocked him

def _split(m, make, lo, hi, step, tris, bones_, tone, finish='steel', k=6.0, deep=0.022, where=None, seed=3, width=13.0):
    """Armour over light, cracked: thin branching lines, only `where` it was hit."""
    crack = lambda p: np.clip(1 - np.minimum(np.abs(noise(p + 0.03 * np.stack([noise(p, 14, 5), noise(p, 14, 6), noise(p, 14, 7)], -1), k, seed)) * width, np.abs(noise(p, k * 1.9, seed + 6)) * width * 1.5), 0, 1) ** 0.7 * (where(p) if where else 1.0)
    f = make(); f.push(lambda p: 0.011); m.put(sculpt(f, lo, hi, step * 1.25, int(tris * 0.30)), GLOW, 'teamglow', bones_)
    f = make(); f.push(lambda p: deep * crack(p) - 0.003 * fbm(p, 14, 3, 6)); m.put(sculpt(f, lo, hi, step, tris, smooth=1), lambda p: mix(tone(p) if callable(tone) else np.repeat(K.rgb(tone)[None], len(p), 0), 0x000000, np.clip(crack(p) * 1.2, 0, 1) * 0.6), finish, bones_)


def finalbossA():
    """Refined: black plate, lit from inside where it has cracked."""
    m = model('finalbossA', CAPE, FLAME)
    ob, ash, steel = 0x24222b, 0x5a5566, 0x7a7f8a
    stone = lambda p: mix(ob, ash, np.clip(0.15 + fbm(p, 9, 3, 4), 0, 1) * 0.75); sheen = P.worn(0x34323e, 0x5c5868, 0.6, 9)
    def body():
        f = Field(); f.add(E, (0, 1.290, 0.0), (0.206, 0.174, 0.144)); f.add(E, (0, 1.085, 0.0), (0.140, 0.14, 0.110), blend=0.07); f.add(E, (0, 0.935, 0), (0.152, 0.085, 0.114), blend=0.05); f.add(R, (0, 1.44, -0.01), (0, 1.56, 0.0), 0.088, 0.070, blend=0.04)
        for s in S2: f.add(E, (s * 0.170, 1.392, 0), (0.094, 0.072, 0.082), blend=0.05); f.add(E, (s * 0.076, 1.335, 0.092), (0.094, 0.068, 0.058), blend=0.024); [f.add(E, (s * 0.039, 1.172 - 0.062 * k, 0.092), (0.037, 0.030, 0.023), blend=0.010) for k in range(4)]
        return f
    near = lambda p: np.clip(1.25 - np.linalg.norm((p - np.array((0.0, 1.27, 0.10), np.float32)) * (1.0, 0.8, 0.8), axis=-1) / 0.26, 0.0, 1)
    _split(m, body, (-0.31, 0.82, -0.20), (0.31, 1.63, 0.21), 0.0068, 9800, K.TRUNK, stone, where=near)
    hot(m, L.place(hull([(e * a, b, z) for e in S2 for a, b, z in ((0.036, 0.0, 0), (0.018, 0.048, 0), (0.0, -0.075, 0), (0.020, 0.0, 0.024), (0.009, 0.028, 0.022), (0.0, -0.040, 0.020))], 0.003), (0, 1.320, 0.148)), 'chest')
    for s in S2:
        x, hx, d = XY(s); m.put(cable([(s * 0.060, 1.425, 0.132), (s * 0.066, 1.330, 0.166), (s * 0.012, 1.215, 0.156)], [0.007, 0.015, 0.006], 9), steel, 'metal', 'chest')
        def arm(): f = Field(); f.limb([(x - s * 0.05, 1.392, 0), (x, 1.350, 0), (x + s * 0.008, 1.20, 0), (x, 1.06, 0), (x, 0.95, 0.006), (x, 0.82, 0.012)], [0.072, 0.078, 0.070, 0.054, 0.064, 0.046], blend=0.03); return f
        _split(m, arm, (x - 0.13, 0.77, -0.11), (x + 0.13, 1.50, 0.11), 0.0070, 2600, ['chest', f'upper{d}', f'fore{d}'], stone, k=8, where=lambda p: K.smooth01(1.0, 1.15, p[..., 1]))
        def leg(): f = Field(); f.limb([(hx * 0.78, 0.865, 0), (hx, 0.63, 0.014), (hx, 0.43, 0.014), (hx, 0.12, -0.004)], [0.104, 0.092, 0.066, 0.052], blend=0.035); f.add(E, (hx, 0.30, -0.018), (0.064, 0.11, 0.064), blend=0.03); return f
        _split(m, leg, (hx - 0.13, 0.07, -0.13), (hx + 0.13, 0.98, 0.13), 0.0072, 3000, ['hips', f'thigh{d}', f'shin{d}'], stone, k=8, where=lambda p: K.smooth01(0.50, 0.75, p[..., 1]))
        shoulder(m, s, each(sheen, stone, sheen, stone), steel, r=0.138, n=4, drop=0.050, point=0.045, ridge=0.016, flare=0.008)
        for k in range(3): m.put(spike((x + s * (0.030 + 0.036 * k), 1.480 - 0.034 * k, -0.018), (x + s * (0.070 + 0.066 * k), 1.640 - 0.085 * k, -0.050), 0.031 - 0.005 * k, (s * 0.022, -0.006, 0), sides=10, steps=8), lambda p: mix(0x2c2a34, 0xc4baa8, K.smooth01(1.48, 1.62, p[:, 1] + 0.35 * (np.abs(p[:, 0]) - 0.29))), 'bone', f'upper{d}')
        [m.put(spike((x + s * 0.064, 0.985 - 0.042 * k, 0.004), (x + s * 0.118, 1.040 - 0.042 * k, -0.020), 0.0145, (s * 0.006, 0, 0), sides=8, steps=5), steel, 'metal', f'fore{d}') for k in range(3)]; [m.put(spike((hx + e * 0.026, 0.046, 0.165), (hx + e * 0.036, 0.008, 0.222), 0.0135, (0, 0.012, 0), sides=8), steel, 'metal', f'foot{d}') for e in (-1, 0, 1)]
        for k in range(4): a = s * (0.30 + 0.46 * k); guard(m, (0, 0), [(0.965, 0.166), (0.86, 0.186), (0.770, 0.196)], a - 0.25, a + 0.25, sheen if k % 2 == 0 else TEAM, 'steel' if k % 2 == 0 else 'team', 'hips' if k in (0, 3) else f'thigh{d}', steel, 0.010, 0.06, 0.0, 0.84, 8)
    arm_plates(m, sheen, steel, ridge=0.012); leg_plates(m, sheen, steel, ridge=0.022, point=0.05, thigh=False); footwear(m, ob, 0x121116, 'steel', each(sheen, stone), cap=steel); wrap(m, 1.135, 0.074, 0.044, tail=False); belt(m, 0x2a262e, 0.975, (0.166, 0.130), 0.040, steel); hot(m, ball((0, 0.975, 0.152), (0.016, 0.016, 0.010), 14), 'hips')
    hang(m, cape_fn(1.455, 0.22, 0.165, 0.300, -0.170, -0.310, 4.5, 0.021, rag=ragged(0.26, 5, 0.9)), 0x1a1820, TEAM, 'swayC', 48, 24, 'cloth', 'team'); neckpiece(m, each(stone, sheen), 'steel', 1.440, 1.560, 0.126, 0.086, steel, 3); under(m, ob, 'steel')
    def add(f):
        for s in S2: f.add(E, (s * 0.050, 1.732, 0.100), (0.052, 0.015, 0.028), blend=0.014); f.add(E, (s * 0.088, 1.640, 0.050), (0.026, 0.050, 0.048), blend=0.022)
        f.add(R, (0, 1.640, 0.105), (0, 1.560, 0.118), 0.030, 0.014, blend=0.03)
    _helm(m, stone, keel=0.013, adds=add, cuts=((((0.020, 1.678), (0.052, 1.697), (0.092, 1.728)), 0.0100, 0.03), (((-0.020, 1.678), (-0.052, 1.697), (-0.092, 1.728)), 0.0100, 0.03), (((0.026, 1.650), (0.018, 1.598)), 0.0044, 0.05), (((-0.026, 1.650), (-0.018, 1.598)), 0.0044, 0.05)))
    horn = lambda p: mix(0x2c2832, 0xd0c6b2, K.smooth01(0.11, 0.22, np.abs(p[:, 0])) * 0.95)
    for s in S2: m.put(cable([(s * 0.066, 1.772, 0.006), (s * 0.140, 1.802, 0.000), (s * 0.205, 1.868, 0.020), (s * 0.212, 1.955, 0.058), (s * 0.172, 2.030, 0.090)], [0.038, 0.036, 0.029, 0.018, 0.002], 13, 8), horn, 'bone', 'head'); [m.put(L.place(L.ring('rib', (0, 0, 0), (0.0385 - 0.003 * i, 0.0385 - 0.003 * i), 0.006, 0.003, axis='x', segments=20), (s * (0.085 + 0.022 * i), 1.779 + 0.010 * i, 0.004), (0, 0, s * (0.35 + 0.12 * i))), 0x3a3642, 'bone', 'head') for i in range(3)]; m.put(cable([(s * 0.092, 1.715, 0.020), (s * 0.146, 1.690, 0.050), (s * 0.160, 1.635, 0.105)], [0.024, 0.018, 0.002], 10, 6), horn, 'bone', 'head')
    for i in range(5): t = (i - 2) * 0.36; m.put(spike((math.sin(t) * 0.090, 1.785 - 0.02 * abs(i - 2) * 0.5, 0.055 * math.cos(t) + 0.02), (math.sin(t) * 0.112, 1.870 - 0.018 * abs(i - 2), 0.070 * math.cos(t) + 0.02), 0.013, sides=8), steel, 'metal', 'head')
    fire(m, (0, 1.790, -0.035), 0.050, 0.185, 'swayF', 11, 5, (0, -0.07)); K.gloves(m, 0x34323e, 'steel', 1.08); return m


def finalbossB():
    """Phase Two: half of him is still armour. The other half grew."""
    m = model('finalbossB', CAPE, FLAME)
    violet, bronze, ob = P.worn(0x4a3f66, 0x2c2640, 0.6, 9), P.worn(0xa8803c, 0x5a4428, 0.6, 10), 0x1c1a24
    suit(m, ob, 'leather', bulk=1.03); front = cuirass(m, violet, keel=0.016, w=1.03)
    # On his right, everything still in order: bronze-edged plate.
    line(m, front, ((0.012, 1.108), (0.070, 1.160), (0.130, 1.240), (0.150, 1.330)), 0.0065, bronze, both=False); line(m, front, ((0.010, 1.432), (0.062, 1.438), (0.114, 1.424)), 0.0060, bronze, both=False); waist(m, each(violet, bronze), None, n=4, r=0.148)
    shoulder(m, 1, each(violet, bronze, violet, violet), bronze, r=0.136, n=5, drop=0.044, point=0.03, ridge=0.012); m.put(spike((0.300, 1.480, 0), (0.380, 1.615, -0.02), 0.034, (0.02, 0, 0), sides=10, steps=7), bronze, 'metal', 'upperR'); arm_plates(m, violet, bronze, sides=(1,), ridge=0.010, wing=0.05)
    # On his left, crystal: it came up through the armour and kept going.
    rng = np.random.default_rng(9); shard_ = lambda p: mix(0xffffff, 0x4c4c4c, np.clip(0.3 + 0.8 * noise(p, 16, 3), 0, 1))
    def shard(q, d_, ln, r_, b, h=False):
        d_ = np.array(d_, float); d_ /= np.linalg.norm(d_); u = np.cross(d_, (0.3, 0.5, 0.8)); u /= np.linalg.norm(u); w = np.cross(d_, u); n = 5; ring = [np.array(q) + (u * math.cos(math.tau * i / n) + w * math.sin(math.tau * i / n)) * r_ for i in range(n)]
        o = hull([tuple(p) for p in ring] + [tuple(p + d_ * ln * 0.66 + (np.array(q) - p) * -0.12) for p in ring] + [tuple(np.array(q) + d_ * ln)], 0.0012, 1); m.put(o, GLOW if h else shard_, 'teamhot' if h else 'teamglow', b)
    for i in range(26): a, e = rng.uniform(0.2, math.pi - 0.2), rng.uniform(-0.2, 1.2); d_ = (-math.sin(a) * math.cos(e), math.sin(e) + 0.35, math.cos(a) * math.cos(e)); shard((-0.255 + d_[0] * 0.045, 1.385 + d_[1] * 0.030, d_[2] * 0.055), d_, rng.uniform(0.07, 0.21), rng.uniform(0.014, 0.028), 'upperL', i % 6 == 0)
    for i in range(20): y = 1.30 - 0.024 * i; a = i * 2.4; b = 'upperL' if y > 1.06 else 'foreL'; shard((-0.260 + math.sin(a) * 0.040, y, math.cos(a) * 0.040), (math.sin(a) - 0.4, 0.75, math.cos(a)), rng.uniform(0.05, 0.10), rng.uniform(0.012, 0.020), b, i % 7 == 0)
    for i in range(12): t = i / 11; xx, yy = -0.040 - 0.100 * t + 0.02 * math.sin(i * 3), 1.400 - 0.21 * abs(math.sin(i * 1.7)); shard((xx, yy, front(xx, yy, -0.006)), (-0.5, 0.35, 1.0), rng.uniform(0.03, 0.085), rng.uniform(0.010, 0.019), 'chest', i % 5 == 0)
    for i in range(5): glow(m, cable([(-0.045 + 0.012 * i, 1.300 - 0.022 * i, front(-0.045 + 0.012 * i, 1.300 - 0.022 * i, -0.001)), (0.010 + 0.016 * i, 1.285 - 0.036 * i, front(0.010 + 0.016 * i, 1.285 - 0.036 * i, 0)), (0.050 + 0.014 * i, 1.300 - 0.045 * i, front(0.050 + 0.014 * i, 1.300 - 0.045 * i, 0))], [0.005, 0.0035, 0.001], 6, 5), 'chest')
    hot(m, L.place(ball((0, 0, 0), (0.030, 0.034, 0.018), 7), (0, 1.300, front(0, 1.300))), 'chest'); m.put(L.ring('socket', (0, 1.300, front(0, 1.300) + 0.001), (0.036, 0.040), 0.012, 0.007, axis='z', segments=8), bronze, 'metal', 'chest')
    leg_plates(m, violet, bronze, knee=bronze); footwear(m, ob, 0x121116, 'steel', each(violet, bronze), cap=bronze); belt(m, 0x33281c, 0.955, (0.176, 0.142), 0.040, bronze); [shard((-0.13 + 0.05 * math.sin(i * 2.1), 0.66 - 0.05 * i, 0.075 + 0.012 * (i % 2)), (-0.5 + 0.3 * (i % 3), 0.4, 1), 0.055, 0.013, 'thighL') for i in range(4)]
    wrap(m, 1.135, 0.070, 0.046, sides=(1,)); wrap(m, 1.060, 0.060, 0.030, sides=(-1,), tail=False)
    for s in S2:
        for k in range(4): a = s * (0.32 + 0.46 * k); guard(m, (0, 0), [(0.945, 0.178), (0.80, 0.204)], a - 0.23, a + 0.23, violet if k % 2 else TEAM, 'steel' if k % 2 else 'team', 'hips' if k in (0, 3) else f'thigh{side(s)}', bronze, 0.006, 0.05, 0.0, 0.84, 8)
    hang(m, cape_fn(1.455, 0.18, 0.165, 0.310, -0.170, -0.320, 5, 0.022, rag=ragged(0.20, 5, 1.4)), TEAM, 0x241c2e, 'swayC', 48, 24, 'team', trim=None); f = Field(); f.add(K.torus, (0, 1.470, -0.030), (0, 1, 0.18), 0.142, 0.042); f.cut(lambda p: p[..., 0] + 0.20 * 0 + (-p[..., 0] - 0.06) * 0 - 9, blend=0.001) if False else None; f.push(lambda p: -0.014 * np.abs(noise(p, 28, 3)) - 0.006 * np.abs(noise(p, 60, 5))); m.put(sculpt(f, (-0.22, 1.39, -0.24), (0.22, 1.56, 0.17), 0.0078, 3000, 1), lambda p: mix(0x2c2634, 0x6a5f78, np.clip(noise(p, 34, 8), 0, 1)), 'fur', 'chest')
    neckpiece(m, each(violet, bronze), 'steel', 1.450, 1.565, 0.118, 0.088, None, 3); under(m, ob, 'steel')
    # The helm is broken open on that side, and what looks out of it is not a face.
    def add(f):
        f.add(R, (0, 1.640, 0.100), (0, 1.565, 0.116), 0.032, 0.016, blend=0.03); f.cut(E, (-0.075, 1.735, 0.085), (0.066, 0.070, 0.070), blend=0.002)
    _helm(m, violet, keel=0.010, adds=add, light=False, cuts=((((0.018, 1.684), (0.055, 1.698), (0.098, 1.722)), 0.0110, 0.03), (((0.022, 1.650), (0.016, 1.598)), 0.0045, 0.05), (((0.038, 1.650), (0.030, 1.602)), 0.0045, 0.05)))
    f = Field(); f.add(E, (0, 1.692, -0.004), (0.106, 0.113, 0.120)); f.add(R, (0, 1.690, 0.070), (0, 1.600, 0.085), 0.052, 0.034, blend=0.04); m.put(sculpt(f, (-0.13, 1.55, -0.13), (0.13, 1.82, 0.16), 0.0078, 1200), lambda p: mix(0xffffff, 0x3a3a3a, np.clip(0.55 + noise(p, 20, 3), 0, 1)), 'teamglow', 'head'); hot(m, ball((-0.042, 1.700, 0.098), (0.018, 0.012, 0.014), 14), 'head')
    [shard((-0.075 + 0.020 * math.sin(i * 2), 1.755 + 0.010 * i, 0.055 - 0.028 * i), (-0.75, 0.9 + 0.1 * i, 0.35 - 0.25 * i), 0.085 + 0.030 * (i % 3), 0.017, 'head', i == 2) for i in range(6)]; horn = lambda p: mix(0x3a2f4a, 0xd0c2a4, K.smooth01(0.12, 0.24, p[:, 0]))
    m.put(cable([(0.070, 1.772, 0.0), (0.150, 1.800, -0.010), (0.222, 1.870, 0.005), (0.232, 1.970, 0.050), (0.180, 2.045, 0.085)], [0.040, 0.037, 0.029, 0.018, 0.002], 13, 8), horn, 'bone', 'head'); m.put(cable([(0, 1.812, 0.080), (0.004, 1.830, 0.0), (0, 1.790, -0.105)], [0.004, 0.014, 0.004], 8, 6), bronze, 'metal', 'head'); K.gloves(m, 0x4a3f66, 'steel', 1.08); return m


def finalbossC():
    """The Fallen: one good wing, one that isn't, a halo with a bite out of it."""
    m = model('finalbossC', ('swayC', 'chest', (0, 0.10, -0.12)), ('swayL', 'chest', (-0.06, 0.06, -0.13)), ('swayR', 'chest', (0.06, 0.06, -0.13)), ('spinYB', 'head', (0, 0.345, -0.02)))
    black, silver, bone_ = P.worn(0x2a2b34, 0x4c4e5c, 0.6, 9), P.worn(0xaab2be, 0x5c626e, 0.5, 10), 0xe8e4dc
    suit(m, 0x18191f, 'leather', bulk=0.98); front = cuirass(m, black, keel=0.018, w=0.98, abs_=True, low=1.020)
    for k in range(3): line(m, front, ((0.012 + 0.004 * k, 1.200 - 0.045 * k), (0.060 + 0.006 * k, 1.245 - 0.040 * k), (0.110 + 0.006 * k, 1.320 - 0.040 * k)), 0.0045, silver)
    line(m, front, ((0.010, 1.434), (0.062, 1.440), (0.112, 1.426)), 0.0055, silver); hot(m, tidy(P.pan([(0, -0.085), (0.013, -0.010), (0.034, 0.018), (0.012, 0.026), (0, 0.060), (-0.012, 0.026), (-0.034, 0.018), (-0.013, -0.010)], 0.012, (0, 1.325, front(0, 1.325) + 0.004), (-0.05, 0, 0), 0.002)), 'chest')
    for s in S2:
        x, hx, d = XY(s); shoulder(m, s, each(black, silver, black, silver), silver, r=0.118, n=4, drop=0.048, point=0.055, ridge=0.016, flare=0.012); m.put(fin([(0.05, 1.45), (0.02, 1.50), (-0.10, 1.60), (-0.07, 1.52), (-0.13, 1.50), (-0.05, 1.43)], 0.009, x + s * 0.080, -s * 0.35), silver, 'metal', f'upper{d}')
        for k in range(5): a = s * (0.40 + 0.50 * k); hang(m, lambda u, v, a=a, k=k: (math.sin(a + (u - 0.5) * 0.50) * (0.158 + 0.070 * v), 0.960 - (0.62 - 0.05 * (k % 2)) * v * (1 - 0.30 * abs(2 * u - 1)), math.cos(a + (u - 0.5) * 0.50) * (0.128 + 0.070 * v)), black if k % 2 == 0 else TEAM, 0x15161b, legs_weight(0.95, 0.60, 0.8), 8, 16, 'leather' if k % 2 == 0 else 'team', trim=silver, trim_r=0.0036)
    arm_plates(m, black, silver, ridge=0.012, wing=0.09); leg_plates(m, black, silver, ridge=0.020, point=0.045); footwear(m, 0x18191f, 0x101115, 'leather', each(black, silver), cap=silver); wrap(m, 1.130, 0.068, 0.046); belt(m, 0x24252c, 0.970, (0.160, 0.126), 0.036, silver)
    # Feathers: dark ones that end in the team's light on the good side; bones and what is left on the other.
    def feather(q, d_, ln, w, tone, b, nrm=(0, 0, 1), fi='cloth'):
        d_ = np.array(d_, float); d_ /= np.linalg.norm(d_); side_ = np.cross(d_, nrm); side_ /= np.linalg.norm(side_)
        fn = lambda u, v: tuple(np.array(q) + d_ * ln * v + side_ * (u - 0.5) * 2 * w * math.sin(math.pi * min(1, 0.16 + 0.84 * v) ** 0.8) ** 0.6 + np.array(nrm) * 0.010 * math.sin(math.pi * v)); o, i = sheet(fn, 4, 7, 0.004, (0, None, 0.3)); m.put(o, tone, fi, b); m.put(i, tone, fi, b)
    tip = lambda p0: (lambda p: mix(0x20212a, 0x5a5d70, np.clip(noise(p, 40, 3), 0, 1) * 0.7))
    for s, b in ((1, 'swayR'), (-1, 'swayL')):
        arm_ = [np.array((s * a, y, z)) for a, y, z in ((0.050, 1.360, -0.150), (0.190, 1.560, -0.215), (0.360, 1.720, -0.250), (0.520, 1.660, -0.265), (0.600, 1.520, -0.265))]; m.put(cable([tuple(p) for p in arm_], [0.024, 0.022, 0.018, 0.013, 0.006], 9, 6), bone_ if s < 0 else 0x24252e, 'bone', b); path = K.catmull([tuple(p) for p in arm_], 6); n = len(path)
        for j, (ln0, w, lift) in enumerate(((0.46, 0.030, 0.0), (0.27, 0.028, 0.008), (0.14, 0.024, 0.016))):
            cnt = (17, 15, 13)[j]
            for i in range(cnt):
                if s < 0 and (i * 7 + j * 3) % 5 not in (0, 3): continue
                t = i / (cnt - 1); q = np.array(path[int(t * (n - 1))]) + (0, 0, lift); a = 0.10 + 1.25 * t ** 1.5; ln = ln0 * (0.62 + 0.50 * math.sin(math.pi * min(1, t * 0.9 + 0.12))) * (0.7 if s < 0 else 1); feather(q, (s * math.sin(a), -math.cos(a), -0.05), ln, w, tip(0) if (j or i % 4) else (lambda p: np.ones((len(p), 3)) * 0.9), b, fi='cloth' if (j or i % 4) else 'team')
        if s < 0: [glow(m, cable([tuple(np.array(path[k]) + (0, 0, 0.014)), tuple(np.array(path[k]) + (0.010, -0.05, 0.010)), tuple(np.array(path[k]) + (-0.004, -0.10, 0.0))], [0.006, 0.004, 0.001], 6, 4), b) for k in range(4, n - 2, 4)]
        else: [glow(m, cable([tuple(np.array(path[k]) + (0, 0, 0.022)), tuple(np.array(path[min(n - 1, k + 3)]) + (0, 0, 0.018))], 0.0035, 6, 3), b) for k in range(1, n - 4, 5)]
    neckpiece(m, each(black, silver), 'steel', 1.440, 1.568, 0.120, 0.084, silver, 3); under(m, 0x18191f)
    # A mask like a statue's, tears of light, hair of ash; the halo hangs behind, cracked.
    z = _helm(m, bone_, 'paint', r=(0.100, 0.116, 0.112), chin=(0.058, 0.036), keel=0.0, light=True, ztop=0.0, cuts=((((0.016, 1.682), (0.040, 1.688), (0.066, 1.700)), 0.0080, 0.04), (((-0.016, 1.682), (-0.040, 1.688), (-0.066, 1.700)), 0.0080, 0.04)), adds=lambda f: (f.limb([(0, 1.700, 0.112), (0, 1.650, 0.142)], [0.007, 0.011], blend=0.016), [f.add(E, (s * 0.038, 1.712, 0.104), (0.034, 0.008, 0.014), blend=0.012) for s in S2], f.add(E, (0, 1.612, 0.134), (0.018, 0.006, 0.008), blend=0.008), f.cut(R, (-0.016, 1.606, 0.146), (0.016, 1.606, 0.146), 0.0018, 0.0018, blend=0.002)))
    for s in S2: glow(m, cable([(s * 0.042, 1.676, z(s * 0.042, 1.676, 0.001)), (s * 0.046, 1.640, z(s * 0.046, 1.640, 0.001)), (s * 0.040, 1.590, z(s * 0.040, 1.590, 0.001))], [0.0045, 0.0032, 0.0012], 6, 5), 'head')
    ash = lambda p: mix(0x9a9eac, 0xf4f5fa, np.clip(noise(p, (70, 10, 70), 5) * 0.9 + 0.4, 0, 1)); scalp(m, ash, r=(0.112, 0.114, 0.120), low=1.585); locks(m, [([(math.sin(a) * 0.070, 1.800, -0.02 + math.cos(a) * 0.06), (math.sin(a) * 0.118, 1.700, -0.02 + math.cos(a) * 0.112), (math.sin(a) * 0.122, 1.570, -0.050 + math.cos(a) * 0.085), (math.sin(a) * 0.140, 1.430 - 0.03 * (i % 3), -0.090 + math.cos(a) * 0.070)], 0.024) for i, a in enumerate(np.linspace(1.30, math.tau - 1.30, 15))], ash, bone=['head', 'chest']); locks(m, [([(x * 0.5, 1.815, 0.02), (x * 1.0, 1.790, 0.100), (x * 1.45, 1.700, 0.110 - abs(x) * 0.35), (x * 1.42, 1.600, 0.085 - abs(x) * 0.3)], 0.017) for x in (-0.085, -0.062, 0.062, 0.085)], ash)
    c0 = (0, 1.865, -0.02); [m.put(cable([(math.sin(t) * 0.150, 1.865 + (0.012 if k == 1 else 0), -0.02 + math.cos(t) * 0.150) for t in np.linspace(a0, a1, 18)], 0.0085, 8, 2), silver, 'metal', 'spinYB') for k, (a0, a1) in enumerate(((0.5, 3.4), (3.7, 5.6)))]; [glow(m, cable([(math.sin(t) * 0.138, 1.865 + (0.012 if k == 1 else 0), -0.02 + math.cos(t) * 0.138) for t in np.linspace(a0, a1, 18)], 0.0050, 7, 2), 'spinYB') for k, (a0, a1) in enumerate(((0.52, 3.38), (3.72, 5.58)))]
    [m.put(spike((math.sin(t) * 0.155, 1.865, -0.02 + math.cos(t) * 0.155), (math.sin(t) * 0.205, 1.872, -0.02 + math.cos(t) * 0.205), 0.008, sides=6), silver, 'metal', 'spinYB') for t in np.linspace(0.7, 5.4, 10) if not 3.4 < t < 3.7]; K.gloves(m, 0x24252c, 'steel', 1.02); return m


def finalbossD():
    """The Eclipse: robes, rings, and nothing at all where the head should be."""
    m = model('finalbossD', ('spinZ', 'head', (0, 0.165, -0.035)), ('swayC', 'chest', (0, 0.12, 0)), ('spinYB', 'hips', (0, 0.10, 0)))
    night, gold, indigo = lambda p: mix(0x14162c, 0x2e2a5a, np.clip(fbm(p, 5, 3, 4) + 0.2, 0, 1)), P.worn(0xc8a04a, 0x6a5020, 0.4, 10), 0x1a1c34
    suit(m, indigo, 'cloth'); front = cuirass(m, P.worn(0x2c2f52, 0x1a1c34, 0.6, 9), keel=0.0, w=1.0)
    # The moon's whole month across the chest, an orrery for a belt.
    for i in range(7): t = (i - 3) * 0.36; xx, yy = math.sin(t) * 0.135, 1.405 - math.cos(t) * 0.075; k = 1 - abs(i - 3) / 3.2; m.put(ball((xx, yy, front(xx, yy, 0.0)), (0.0145, 0.0145, 0.007), 16), 0x0e1020, 'paint', 'chest'); hot(m, ball((xx + (0.0145 * (1 - k)) * (1 if i > 3 else -1), yy, front(xx, yy, 0.004)), (0.0125 * max(0.25, k), 0.0125, 0.006), 14), 'chest')
    hot(m, ball((0, 1.235, front(0, 1.235) - 0.002), (0.030, 0.030, 0.014), 24), 'chest'); m.put(ball((0, 1.235, front(0, 1.235) + 0.004), (0.0245, 0.0245, 0.014), 24), 0x07070e, 'eye', 'chest'); [m.put(cable([(math.sin(t) * 0.040, 1.235 + math.cos(t) * 0.040, front(math.sin(t) * 0.040, 1.235 + math.cos(t) * 0.040, 0.003)), (math.sin(t) * k, 1.235 + math.cos(t) * k, front(math.sin(t) * k, 1.235 + math.cos(t) * k, 0.002))], [0.0055, 0.001], 6, 3), gold, 'metal', 'chest') for i in range(16) for t, k in ((math.tau * i / 16, 0.072 if i % 2 == 0 else 0.056),)]
    line(m, front, ((0.012, 1.100), (0.070, 1.135), (0.130, 1.200), (0.150, 1.310)), 0.0065, gold)
    # Robes that fall like the night: an inner one in the team's colour, an outer one split at the front, gold at the hem.
    hang(m, skirt_fn(-math.pi, math.pi - 1e-3, 1.010, 0.10, 0.158, 0.262, 10, 0.015, 0.90), TEAM, 0x1a1c34, legs_weight(0.95, 0.62, 0.72), 64, 24, 'team', trim=gold, trim_r=0.0055, edges=('bottom',))
    hang(m, skirt_fn(0.52, math.tau - 0.52, 1.030, 0.045, 0.172, 0.340, 9, 0.022, 0.92, phase=0.5), night, TEAM, legs_weight(0.95, 0.62, 0.70), 72, 26, 'cloth', 'team', gold, 0.0060)
    outer = skirt_fn(0.52, math.tau - 0.52, 1.030, 0.045, 0.172, 0.340, 9, 0.022, 0.92, phase=0.5); rs = np.random.default_rng(6)
    for _ in range(90): u, v = rs.uniform(0.02, 0.98), rs.uniform(0.05, 0.97) ** 0.7; q = np.array(outer(u, v)); q[[0, 2]] *= 1.016; hot(m, ball(tuple(q), rs.uniform(0.0016, 0.0042), 6), legs_weight(0.95, 0.62, 0.70))
    def mantle(u, v): a = 0.26 + (math.tau - 0.52) * u; r = 0.105 + 0.232 * v ** 0.62 + 0.010 * v * math.sin(a * 9); return (math.sin(a) * r, 1.500 - (0.245 + 0.05 * math.cos(a)) * v ** 1.25, math.cos(a) * r * 0.78)
    hang(m, mantle, night, TEAM, ['chest', 'upperL', 'upperR'], 68, 14, 'cloth', 'team', gold, 0.0060); [hot(m, ball((s * 0.045, 1.478, 0.092), (0.012, 0.012, 0.008), 12), 'chest') for s in S2]; [hot(m, ball(tuple(np.array(mantle(u, v)) * (1.014, 1, 1.016)), r_, 6), ['chest', 'upperL', 'upperR']) for u, v, r_ in zip(rs.uniform(0.02, 0.98, 34), rs.uniform(0.25, 0.95, 34), rs.uniform(0.0016, 0.0038, 34))]
    for s in S2:
        x, hx, d = XY(s); wide = lambda u, v, x=x, s=s: (x + math.sin(math.tau * u) * (0.066 + 0.056 * v ** 1.6), 1.180 - 0.36 * v - 0.050 * v * math.cos(math.tau * u + math.pi), 0.004 + math.cos(math.tau * u) * (0.064 + 0.062 * v ** 1.6)); hang(m, wide, night, TEAM, [f'upper{d}', f'fore{d}'], 30, 14, 'cloth', 'team', gold, 0.0050, ('bottom',), centre=(x, None, 0.004))
        shoulder(m, s, each(P.worn(0x2c2f52, 0x1a1c34, 0.6, 9), gold), gold, r=0.122, n=3, drop=0.046, point=0.02); [m.put(cable([(x + s * 0.030 + math.sin(t) * r_ * 0.35 * s, 1.500 + math.cos(t) * r_ * 0.75, math.sin(t * 1.0) * r_) for t in np.linspace(-2.2, 2.2, 16)], [0.002, 0.008, 0.010, 0.008, 0.002], 8, 2), gold, 'metal', f'upper{d}') for r_ in (0.090,)]
    wrap(m, 1.215, 0.080, 0.040, tail=False); belt(m, gold, 0.995, (0.176, 0.150), 0.030, None, 'metal'); footwear(m, 0x14162c, 0x0e0f1c, 'leather', gold)
    for i in range(2): r_ = 0.235 + 0.035 * i; m.put(L.place(L.ring('orbit', (0, 0, 0), (r_, r_ * 0.94), 0.007, 0.004, segments=60), (0, 0.985 - 0.02 * i, 0), (0.12 * (-1) ** i, 0, 0.10 - 0.18 * i)), gold, 'metal', 'spinYB'); [(hot if k == 0 else glow)(m, ball((math.sin(t) * r_, 0.985 - 0.02 * i + 0.10 * (0.10 - 0.18 * i) * 0, math.cos(t) * r_ * 0.94), 0.016 - 0.004 * k, 14), 'spinYB') for k, t in enumerate((0.8 + i, 3.0 + i))]
    neckpiece(m, each(P.worn(0x2c2f52, 0x1a1c34, 0.6, 9), gold), 'steel', 1.440, 1.545, 0.120, 0.078, gold, 3)
    # The head: a black sun, its corona, rings of gold that never quite line up.
    m.put(ball((0, 1.690, 0), (0.104, 0.104, 0.104), 40), 0x05050b, 'eye', 'head'); hot(m, lat([(0.0055 * math.sin(q), 0.1085 + 0.0055 * math.cos(q)) for q in np.linspace(0, math.tau, 9)[:-1]], (0, 1.690, 0.0), 'z', 64, closed=True), 'head')
    rng = np.random.default_rng(2)
    for i in range(44): t = math.tau * i / 44 + rng.uniform(-0.04, 0.04); k = rng.uniform(0.022, 0.060) * (1.7 if i % 11 == 0 else 1); q = np.array((math.sin(t), math.cos(t), 0)); m.put(cable([tuple(np.array((0, 1.690, -0.004)) + q * 0.106), tuple(np.array((0, 1.690, -0.010)) + q * (0.108 + k * 0.5) + (0.006 * math.sin(i), 0, 0)), tuple(np.array((0, 1.690, -0.018)) + q * (0.110 + k))], [0.0095, 0.0065, 0.001], 6, 4), lambda p: mix(0xffffff, 0x555555, K.smooth01(0.11, 0.18, np.hypot(p[:, 0], p[:, 1] - 1.690))), 'teamglow', 'head')
    for s in S2: hot(m, cable([(s * 0.022, 1.690, 0.1025), (s * 0.044, 1.698, 0.0955), (s * 0.066, 1.712, 0.0790)], [0.002, 0.0062, 0.0015], 8, 5, flat=0.6), 'head')
    m.put(cable([(math.sin(t) * 0.205, 1.690 + math.cos(t) * 0.205, -0.035) for t in np.linspace(0.6, math.tau - 0.6, 50)], [0.003] + [0.0095] * 6 + [0.003], 8, 1), gold, 'metal', 'spinZ'); [m.put(L.place(pan([(-0.011, 0), (0, -0.018), (0.011, 0), (0, 0.055 if i % 2 == 0 else 0.030)], 0.007, bev=0.001), (math.sin(t) * 0.212, 1.690 + math.cos(t) * 0.212, -0.035), (0, 0, -t)), gold, 'metal', 'spinZ') for i, t in enumerate(np.linspace(0.75, math.tau - 0.75, 13))]; [glow(m, ball((math.sin(t) * 0.205, 1.690 + math.cos(t) * 0.205, -0.024), 0.0085, 10), 'spinZ') for t in np.linspace(0.85, math.tau - 0.85, 7)]
    K.gloves(m, 0x2c2f52, 'leather', 0.98); return m


# ================================================================== PLAYER ONE: built, not born

def _fan(m, c, r, bone, spin, tone=0xd9dce1, frame=0x3b3f49, blades=7, rot=(0, 0, 0), depth=0.020, ring=True):
    put = lambda o, col, fi, b: m.put(L.place(o, c, rot), col, fi, b)
    put(lat([(-depth, r * 1.12), (depth * 0.6, r * 1.12), (depth * 0.7, r * 1.02), (depth * 0.5, r * 0.97), (-depth * 0.6, r * 0.97), (-depth * 0.6, 0)], (0, 0, 0), 'z', 36), frame, 'polymer', bone); put(lat([(0, r * 0.28), (depth * 0.4, r * 0.24), (depth * 0.5, 0)], (0, 0, 0), 'z', 18), tone, 'polymer', spin)
    for k in range(blades): o = bx((r * 0.34, r * 0.66, 0.004), (0, r * 0.60, 0), rot=(0, 0.6, 0.25), bev=0.001); L.place(o, (0, 0, 0), (0, 0, math.tau * k / blades)); put(o, tone, 'polymer', spin)
    if ring: o = lat([(depth * 0.75 + 0.0035 * math.sin(q), r * 1.045 + 0.0035 * math.cos(q)) for q in np.linspace(0, math.tau, 9)[:-1]], (0, 0, 0), 'z', 40, closed=True); L.place(o, c, rot); glow(m, o, bone)


def _screen(m, pts, r, z, bone='head', bright=True, flat=1.0):
    (hot if bright else glow)(m, cable([(x, y, z(x, y)) for x, y in pts], r, 7, 5, flat), bone)


def playeroneA():
    """Refined: a gaming PC you can wear, finished properly this time."""
    m = model('playeroneA', ('spinZ', 'chest', (0, 0.055, 0.155)))
    white, dark, mid, copper = 0xe6e8ec, P.worn(0x2a2d35, 0x3e424c, 0.5, 9), 0x4a4f5b, 0xb87340
    suit(m, 0x1a1c21, 'rubber', rib=0.0035); front = cuirass(m, white, 'paint', keel=0.0, w=1.0, low=1.100)
    # Case front: tempered-glass black, one big fan, vents, a power button.
    f = Field(); f.add(E, (0, 1.290, 0.010), (0.150, 0.150, 0.148)); f.add(E, (0, 1.330, 0.080), (0.110, 0.080, 0.064), blend=0.05); f.cut(lambda p: p[..., 2] - 0.045, blend=0.004); f.cut(lambda p: 0.088 + 0.25 * (p[..., 1] - 1.29) - np.abs(p[..., 0]), blend=0.006); f.cut(lambda p: np.minimum(1.400 - p[..., 1], p[..., 1] - 1.165), blend=0.006); m.put(sculpt(f, (-0.16, 1.14, 0.03), (0.16, 1.42, 0.19), 0.0056, 2200), dark, 'polymer', 'chest')
    _fan(m, (0, 1.292, 0.168), 0.064, 'chest', 'spinZ', white, 0x3b3f49)
    for s in S2:
        line(m, front, ((0.105, 1.160), (0.128, 1.270), (0.146, 1.370)), 0.0042, GLOW, 'teamglow') if s > 0 else None
        [m.put(L.place(bx((0.030, 0.006, 0.006), (0, 0, 0), bev=0.001), (s * 0.132, 1.330 - 0.016 * i, front(s * 0.132, 1.330 - 0.016 * i, 0.001)), (0, s * 0.8, s * 0.2)), 0x2a2d35, 'polymer', 'chest') for i in range(4)] if False else None
        m.put(cable([(s * 0.045, 1.125, 0.118), (s * 0.095, 1.070, 0.105), (s * 0.080, 1.000, 0.112), (s * 0.115, 0.945, 0.100)], 0.0092, 9), copper, 'rubber', K.TRUNK); m.put(cable([(s * 0.020, 1.125, 0.120), (s * 0.050, 1.065, 0.116), (s * 0.038, 0.995, 0.118)], 0.0078, 9), 0x2c2e35, 'rubber', K.TRUNK)
    waist(m, each(white, dark), None, 'paint', n=2, y=0.985, r=0.150, step=0.044); glow(m, bx((0.070, 0.007, 0.006), (0, 0.930, 0.140), bev=0.001), 'hips'); m.put(hull([(e * a, y, z) for e in S2 for a, y, z in ((0.060, 0.945, 0.115), (0.036, 0.850, 0.100), (0.050, 0.940, 0.142), (0.026, 0.860, 0.124))], 0.006), white, 'paint', 'hips')
    # The tower on the back: glass side, two coolers, memory lit up.
    m.put(K.refine(hull([(s * x, y, z) for s in S2 for x, y, z in ((0.125, 1.425, -0.125), (0.125, 1.110, -0.125), (0.105, 1.430, -0.225), (0.105, 1.105, -0.215))], 0.014), 0.06), white, 'paint', 'chest')
    for k in range(2): _fan(m, (0, 1.342 - 0.132 * k, -0.226), 0.050, 'chest', 'chest', white, 0x3b3f49, rot=(0, math.pi, 0), depth=0.012)
    [glow(m, bx((0.006, 0.050, 0.012), (e * 0.121, 1.37, -0.150 - 0.020 * j), bev=0.002), 'chest') for e in S2 for j in range(3)]; m.put(cable([(-0.08, 1.115, -0.17), (-0.10, 1.04, -0.15), (-0.06, 0.97, -0.125)], 0.010, 8), 0x2c2e35, 'rubber', K.TRUNK)
    for s in S2:
        x, hx, d = XY(s)
        # A graphics card on each shoulder: shroud, two fans, gold teeth.
        o = K.refine(hull([(a, b, z) for z in (-0.108, 0.108) for a, b in ((-0.086, -0.018), (-0.080, 0.022), (0.060, 0.030), (0.092, 0.006), (0.088, -0.020))] if s > 0 else [(-a, b, z) for z in (-0.108, 0.108) for a, b in ((-0.086, -0.018), (-0.080, 0.022), (0.060, 0.030), (0.092, 0.006), (0.088, -0.020))], 0.007), 0.05); L.place(o, (x + s * 0.022, 1.428, 0), (0, 0, -s * 0.36)); m.put(o, white, 'paint', f'upper{d}')
        for z in S2: _fan(m, (x + s * 0.026, 1.4545, z * 0.052), 0.038, f'upper{d}', f'upper{d}', 0xc8ccd4, 0x2a2d35, rot=(-math.pi / 2, 0, 0) if False else (0, 0, 0), depth=0.006, ring=False) if False else None
        for z in S2:
            c = np.array((x + s * 0.034, 1.4545, z * 0.052)); tilt = (0, 0, -s * 0.36); q = lambda o: L.place(o, tuple(c), tilt); m.put(q(lat([(-0.004, 0.044), (0.004, 0.044), (0.005, 0.039), (0.001, 0.038), (0.001, 0)], (0, 0, 0), 'y', 28)), dark, 'polymer', f'upper{d}'); glow(m, q(L.ring('halo', (0, 0.0055, 0), (0.0405, 0.0405), 0.003, 0.0025, segments=30)), f'upper{d}'); [m.put(q(L.place(bx((0.026, 0.003, 0.011), (0.021, 0.005, 0), rot=(0.5, 0, 0), bev=0), (0, 0, 0), (0, math.tau * k / 9, 0))), 0xc8ccd4, 'polymer', f'upper{d}') for k in range(9)]
        m.put(L.place(bx((0.150, 0.006, 0.190), (0, -0.024, 0), bev=0.001), (x + s * 0.022, 1.428, 0), (0, 0, -s * 0.36)), 0x14301f, 'polymer', f'upper{d}'); m.put(L.place(bx((0.012, 0.008, 0.120), (s * 0.080, -0.024, 0), bev=0), (x + s * 0.022, 1.428, 0), (0, 0, -s * 0.36)), GOLD, 'metal', f'upper{d}')
        guard(m, (x, 0), [(1.340, 0.082), (1.27, 0.082), (1.205, 0.074)], s * 1.57 - 1.3, s * 1.57 + 1.3, white, 'paint', f'upper{d}', None, 0.004); m.put(L.ring('band', (x, 1.175, 0), (0.070, 0.070), 0.042, 0.010, segments=28), TEAM, 'team', f'upper{d}'); m.put(ball((x + s * 0.044, 1.060, 0), (0.022, 0.034, 0.034), 16), dark, 'polymer', f'fore{d}')
        # Forearms: a keyboard on one, heat sinks and copper pipes on the other.
        guard(m, (x, 0.006), [(1.005, 0.066), (0.97, 0.072), (0.850, 0.058)], s * 1.57 - 1.75, s * 1.57 + 1.75, white, 'paint', f'fore{d}', None)
        if s < 0: m.put(bx((0.010, 0.150, 0.104), (x - 0.074, 0.922, 0.006), rot=(0, 0, 0.09), bev=0.004), dark, 'polymer', f'fore{d}'); [m.put(L.place(bx((0.009, 0.0170, 0.0170), (0, 0, 0), bev=0.0035), (x - 0.081 + 0.09 * (0.922 - y), y, z), (0, 0, 0.09)), TEAM if (i, j) in ((1, 1), (2, 0), (2, 1), (2, 2)) else (white, 0x9aa0ac)[(i + j) % 2], 'team' if (i, j) in ((1, 1), (2, 0), (2, 1), (2, 2)) else 'polymer', f'fore{d}') for i in range(6) for j in range(4) for y, z in ((0.978 - 0.0215 * i, -0.028 + 0.0215 * j),)]
        else: [m.put(bx((0.034, 0.005, 0.082), (x + 0.074 - 0.09 * (0.98 - y), y, 0.006), bev=0.001), 0xc8ccd4, 'metal', f'fore{d}') for y in np.linspace(0.985, 0.865, 11)]; [m.put(cable([(x + 0.076, 0.995, 0.006 + e * 0.024), (x + 0.066, 0.860, 0.006 + e * 0.022)], 0.0058, 8), copper, 'metal', f'fore{d}') for e in S2]
        # Legs: moulded panels, a mouse for each knee, light down the seam.
        guard(m, (hx, 0.012), [(0.810, 0.100), (0.75, 0.108), (0.555, 0.088)], s * 0.45 - 1.25, s * 0.45 + 1.25, white, 'paint', f'thigh{d}', None, 0.004, 0.02); guard(m, (hx, 0.012), [(0.740, 0.116), (0.640, 0.112)], s * 0.45 - 0.55, s * 0.45 + 0.55, dark, 'polymer', f'thigh{d}', None); glow(m, cable([(hx + s * 0.110, 0.79, -0.010), (hx + s * 0.106, 0.67, -0.008), (hx + s * 0.090, 0.565, 0.0)], 0.0042, 6), f'thigh{d}')
        f = Field(); f.add(E, (hx, 0.440, 0.070), (0.044, 0.064, 0.042)); m.put(sculpt(f, (hx - 0.06, 0.36, 0.0), (hx + 0.06, 0.52, 0.12), 0.0056, 700), white, 'polymer', f'shin{d}'); m.put(bx((0.004, 0.052, 0.012), (hx, 0.468, 0.104), rot=(-0.42, 0, 0), bev=0.001), dark, 'rubber', f'shin{d}'); hot(m, tub((hx - 0.005, 0.466, 0.110), (hx + 0.005, 0.466, 0.110), 0.010, 14), f'shin{d}')
        guard(m, (hx, -0.004), [(0.378, 0.078), (0.33, 0.084), (0.24, 0.080), (0.120, 0.064)], -1.75, 1.75, white, 'paint', f'shin{d}', None, 0.008); guard(m, (hx, -0.004), [(0.360, 0.084), (0.27, 0.090), (0.17, 0.068)], math.pi - 1.2, math.pi + 1.2, dark, 'polymer', f'shin{d}', None); [glow(m, bx((0.046 - 0.005 * i, 0.005, 0.005), (hx, 0.315 - 0.026 * i, 0.0895 - 0.0022 * i), rot=(0.08, 0, 0), bev=0), f'shin{d}') for i in range(5)]
    H.shoes(m, 0xe6e8ec, 0x2a2d35, 0x3b3f49, chunky=0.016, height=0.13); neckpiece(m, each(mid, dark, mid), 'polymer', 1.425, 1.560, 0.124, 0.090, None, 4); glow(m, L.ring('halo', (0, 1.561, -0.006), (0.096, 0.090), 0.005, 0.004, segments=38), 'chest')
    # The helmet: white shell, a wide wrap of black glass, a jaw, cat-high fins, a headset built in.
    under(m, 0x1a1c21, 'rubber'); f = Field(); f.add(E, (0, 1.698, -0.008), (0.124, 0.124, 0.136)); f.add(B, (0, 1.625, 0.030), (0.066, 0.046, 0.066), 0.040, blend=0.035); f.cut(lambda p: np.maximum(np.maximum(np.abs(p[..., 1] - 1.694) - 0.050 + 0.10 * np.clip(np.abs(p[..., 0]) - 0.05, 0, 1), 0.030 - p[..., 2]), np.abs(p[..., 0]) - 0.115), blend=0.006); f.cut(B, (0, 1.475, 0), (0.3, 0.095, 0.3), blend=0.010); f.push(lambda p: 0.004 * (np.abs(np.abs(p[..., 0]) - 0.030) < 0.003) * (p[..., 1] > 1.75)); m.put(sculpt(f, (-0.15, 1.55, -0.16), (0.15, 1.84, 0.15), 0.0054, 6400), white, 'paint', 'head')
    f = Field(); f.add(E, (0, 1.696, 0.0), (0.117, 0.100, 0.126)); f.cut(lambda p: p[..., 2] - 0.024, blend=0.003); m.put(sculpt(f, (-0.14, 1.60, 0.01), (0.14, 1.80, 0.15), 0.0056, 2200), 0x080a0e, 'eye', 'head'); z = H.on(m.parts[-1]['o'], 0.0014)
    for s in S2: _screen(m, [(s * x, y) for x, y in ((0.024, 1.692), (0.046, 1.716), (0.070, 1.700))], [0.0045, 0.0075, 0.0045], z)
    _screen(m, [(-0.024, 1.664), (0, 1.655), (0.024, 1.664)], 0.0045, z); [glow(m, bx((0.010, 0.010, 0.003), (e * 0.078, 1.676, z(e * 0.078, 1.676)), bev=0.001), 'head') for e in S2]; [m.put(bx((0.020, 0.0045, 0.008), (0, 1.612 - 0.011 * i, 0.109 - 0.002 * i), bev=0.001), 0x2a2d35, 'polymer', 'head') for i in range(3)]
    for s in S2:
        m.put(lat([(-0.02, 0), (-0.02, 0.050), (0.010, 0.054), (0.024, 0.044), (0.024, 0)], (s * 0.120, 1.688, -0.018), 'x', 30, rot=(0, 0 if s > 0 else math.pi, 0)), dark, 'polymer', 'head'); glow(m, L.ring('halo', (s * 0.146, 1.688, -0.018), (0.034, 0.034), 0.004, 0.005, axis='x', segments=30), 'head'); m.put(fin([(0.012, 1.715), (0.030, 1.750), (-0.020, 1.845), (-0.120, 1.905), (-0.080, 1.810), (-0.062, 1.720)], 0.012, s * 0.128, -s * 0.12, bev=0.004), white, 'paint', 'head'); m.put(fin([(0.000, 1.735), (0.008, 1.755), (-0.026, 1.828), (-0.085, 1.868), (-0.060, 1.800), (-0.046, 1.738)], 0.006, s * 0.137, -s * 0.12, bev=0.001), TEAM, 'team', 'head')
    m.put(cable([(-0.126, 1.660, 0.01), (-0.118, 1.605, 0.080), (-0.060, 1.582, 0.128)], 0.0046, 8), dark, 'polymer', 'head'); hot(m, ball((-0.050, 1.580, 0.131), (0.013, 0.010, 0.010), 12), 'head'); K.gloves(m, 0x3b3f49, 'rubber', 1.02); return m


def playeroneB():
    """Insert Coin: an arcade cabinet that got up and left."""
    m = model('playeroneB', ('swayS', 'head', (0, 0.29, 0)))
    purple, cream, black, yellow = 0x5a3f9a, 0xefe6d2, 0x1c1a24, 0xf0b93a
    suit(m, 0x24222e, 'cloth', rib=0.0, bulk=1.02); slab = lambda pts, c, b, f='paint', bev=0.008: m.put(K.refine(hull(pts, bev, 2), 0.07), c, f, b)
    # Body of the cabinet: a control deck across the chest, the coin door on the stomach.
    slab([(e * x, y, z) for e in S2 for x, y, z in ((0.170, 1.445, -0.10), (0.175, 1.160, -0.10), (0.170, 1.440, 0.075), (0.175, 1.300, 0.110), (0.150, 1.120, 0.080))], purple, 'chest', bev=0.012); slab([(e * x, y, z) for e in S2 for x, y, z in ((0.160, 1.350, 0.100), (0.160, 1.320, 0.095), (0.165, 1.275, 0.195), (0.165, 1.235, 0.180), (0.150, 1.215, 0.100))], black, 'chest', 'polymer', 0.007)
    deck = lambda x, t: (x, 1.351 - 0.075 * t, 0.112 + 0.084 * t); tilt = (0.84, 0, 0)
    m.put(L.place(lat([(0, 0.026), (0.006, 0.024), (0.008, 0)], (0, 0, 0), 'y', 24), deck(-0.085, 0.45), tilt), 0x3a3846, 'polymer', 'chest'); m.put(L.place(tub((0, 0, 0), (0, 0.052, 0), 0.0055, 10), deck(-0.085, 0.45), tilt), 0xc8ccd4, 'metal', 'chest'); hot(m, L.place(ball((0, 0.058, 0), 0.0165, 18), deck(-0.085, 0.45), tilt), 'chest')
    for i in range(6): xx, t = 0.012 + 0.046 * (i % 3), 0.26 + 0.44 * (i // 3) - 0.06 * (i % 3 == 1); m.put(L.place(lat([(0, 0.0175), (0.005, 0.0165), (0.006, 0.0135)], (0, 0, 0), 'y', 22), deck(xx, t), tilt), 0x3a3846, 'polymer', 'chest'); o = L.place(lat([(0.003, 0.0130), (0.011, 0.0125), (0.013, 0.010), (0.013, 0)], (0, 0, 0), 'y', 20), deck(xx, t), tilt); hot(m, o, 'chest') if i in (0, 4) else m.put(o, (0, yellow, cream, TEAM, 0, yellow)[i], 'team' if i == 3 else 'polymer', 'chest')
    slab([(e * x, y, z) for e in S2 for x, y, z in ((0.120, 1.205, 0.09), (0.110, 0.985, 0.09), (0.112, 1.195, 0.128), (0.100, 0.995, 0.128))], purple, 'torso'); slab([(e * x, y, z) for e in S2 for x, y, z in ((0.074, 1.165, 0.120), (0.074, 1.030, 0.120), (0.068, 1.160, 0.137), (0.068, 1.035, 0.137))], 0x5a5e68, 'torso', 'steel', 0.004)
    for e in S2: m.put(bx((0.030, 0.052, 0.006), (e * 0.034, 1.115, 0.139), bev=0.002), black, 'polymer', 'torso'); hot(m, bx((0.004, 0.030, 0.004), (e * 0.034, 1.118, 0.143), bev=0), 'torso'); m.put(bx((0.034, 0.022, 0.006), (e * 0.034, 1.060, 0.139), bev=0.002), black, 'polymer', 'torso')
    m.put(K.text('25c', 0.018, 0.003, (0, 1.148, 0.139)), yellow, 'paint', 'torso'); m.put(K.refine(bx((0.290, 0.052, 0.008), (0, 1.405, 0.088), rot=(-0.12, 0, 0), bev=0.003), 0.05), GLOW, 'teamglow', 'chest') if False else None; glow(m, K.text('INSERT COIN', 0.034, 0.004, (0, 1.402, 0.0905), (-0.24, 0, 0)), 'chest')
    slab([(e * x, y, z) for e in S2 for x, y, z in ((0.150, 1.42, -0.10), (0.150, 1.12, -0.10), (0.130, 1.41, -0.165), (0.130, 1.13, -0.165))], purple, 'chest'); m.put(K.refine(bx((0.230, 0.150, 0.006), (0, 1.285, -0.168), bev=0.002), 0.05), TEAM, 'team', 'chest')
    ship = ['...X...', '..XXX..', '.XX.XX.', 'XXXXXXX', 'X.XXX.X', '..X.X..']; [hot(m, bx((0.0125, 0.0125, 0.005), (-(c - 3) * 0.0140, 1.322 - r * 0.0140, -0.173), bev=0.001), 'chest') for r, row in enumerate(ship) for c, ch in enumerate(row) if ch == 'X']
    belt(m, black, 0.955, (0.160, 0.128), 0.044, yellow)
    pix = lambda a, b, n=36.0: (lambda p: np.where(((np.floor(p[:, 1] * n) + np.floor(np.arctan2(p[:, 0] - np.sign(p[:, 0]) * 0.13, p[:, 2]) * 2.6)) % 2 < 1)[:, None], K.rgb(a), K.rgb(b)))
    for s in S2:
        x, hx, d = XY(s)
        # Shoulders: dice-square speakers with a marquee light.
        slab([(x + s * a, y, z) for a, y, z in ((-0.055, 1.490, -0.085), (-0.055, 1.490, 0.085), (0.085, 1.485, -0.092), (0.085, 1.485, 0.092), (0.100, 1.335, -0.088), (0.100, 1.335, 0.088), (0.045, 1.330, -0.085), (0.045, 1.330, 0.085))], purple, f'upper{d}', bev=0.012); [m.put(L.place(L.ring('cone', (0, 0, 0), (r_, r_), 0.006, 0.005, axis='x', segments=26), (x + s * 0.099, 1.410, 0), (0, 0, -s * 0.10)), 0x2a2834, 'polymer', f'upper{d}') for r_ in (0.050, 0.034)]; m.put(L.place(lat([(0, 0.046), (0.004, 0.020), (0.010, 0.0)], (0, 0, 0), 'x', 26, rot=(0, 0 if s > 0 else math.pi, 0)), (x + s * 0.092, 1.410, 0), (0, 0, -s * 0.10)), black, 'rubber', f'upper{d}'); [m.put(ball((x - s * 0.045 + s * 0.030 * i, 1.496 - 0.001 * i, z), 0.0085, 10), GLOW if (i + (z > 0)) % 2 else yellow, 'teamhot' if (i + (z > 0)) % 2 else 'glow', f'upper{d}') for i in range(5) for z in (-0.074, 0.074)]
        m.put(L.ring('band', (x, 1.205, 0), (0.078, 0.078), 0.056, 0.010, segments=28), TEAM, 'team', f'upper{d}'); guard(m, (x, 0.006), [(1.010, 0.070), (0.850, 0.062)], -math.pi, math.pi - 1e-3, cream, 'paint', f'fore{d}', None, nu=24); [m.put(L.ring('trim', (x, y, 0.006), (0.0725 - 0.05 * (1.01 - y), 0.0725 - 0.05 * (1.01 - y)), 0.014, 0.006, segments=28), yellow, 'paint', f'fore{d}') for y in (1.005, 0.858)]; [m.put(L.place(lat([(0, 0.0125), (0.008, 0.0115), (0.010, 0)], (0, 0, 0), 'x', 18, rot=(0, 0 if s > 0 else math.pi, 0)), (x + s * 0.068, 0.970 - 0.034 * i, 0.006)), GLOW if i == 1 else (0xe05a4a if False else yellow), 'teamhot' if i == 1 else 'polymer', f'fore{d}') for i in range(3)]
        guard(m, (hx, 0.012), [(0.820, 0.110), (0.560, 0.094)], -1.9, 1.9, purple, 'paint', f'thigh{d}', None, 0, 0, 0, nu=20); [m.put(bx((0.022, 0.022, 0.006), (hx + s * 0.0 + (c - 1) * 0.024, 0.740 - r * 0.024, 0.012 + 0.111 - 0.003 * abs(c - 1) * 2 - 0.0007 * r * 4), bev=0.001), (yellow if (r + c) % 2 else TEAM), 'paint' if (r + c) % 2 else 'team', f'thigh{d}') for r in range(3) for c in range(3) if (r, c) != (1, 1)]
        slab([(hx + e * a, y, z) for e in S2 for a, y, z in ((0.050, 0.400, 0.040), (0.050, 0.490, 0.045), (0.044, 0.405, 0.112), (0.044, 0.484, 0.112))], yellow, f'shin{d}'); guard(m, (hx, -0.004), [(0.380, 0.084), (0.130, 0.070)], -math.pi, math.pi - 1e-3, cream, 'paint', f'shin{d}', None, nu=26); [m.put(L.ring('stripe', (hx, y, -0.004), (0.0865 - 0.056 * (0.38 - y), 0.0865 - 0.056 * (0.38 - y)), 0.020, 0.005, segments=28), c, 'paint' if c != TEAM else 'team', f'shin{d}') for y, c in ((0.300, purple), (0.272, yellow), (0.244, TEAM))]
    H.shoes(m, cream, 0xf4f0e6, purple, chunky=0.022, height=0.13); neckpiece(m, black, 'rubber', 1.440, 1.560, 0.100, 0.082, None, 5)
    # The head: a fat old CRT, tube glowing, a marquee on top and a coin about to drop.
    slab([(e * x, y, z) for e in S2 for x, y, z in ((0.152, 1.845, 0.090), (0.152, 1.570, 0.090), (0.140, 1.830, -0.040), (0.140, 1.585, -0.040), (0.085, 1.790, -0.165), (0.085, 1.620, -0.165))], cream, 'head', bev=0.016)
    slab([(e * x, y, z) for e in S2 for x, y, z in ((0.146, 1.838, 0.088), (0.146, 1.577, 0.088), (0.136, 1.828, 0.112), (0.136, 1.587, 0.112))], 0xcfc4ac, 'head', bev=0.006); f = Field(); f.add(B, (0, 1.718, 0.080), (0.118, 0.088, 0.028), 0.030); f.push(lambda p: -0.016 * np.clip(1 - (p[..., 0] / 0.13) ** 2 - ((p[..., 1] - 1.718) / 0.10) ** 2, 0, 1) * (p[..., 2] > 0.08)); m.put(sculpt(f, (-0.14, 1.60, 0.03), (0.14, 1.83, 0.14), 0.0056, 2200), 0x0a0c12, 'eye', 'head'); z = H.on(m.parts[-1]['o'], 0.001); px = 0.0118
    face = ['.XX.....XX.', '.XX.....XX.', '.XX.....XX.', '...........', 'X.........X', 'XX.......XX', '.XXXXXXXXX.', '...XXXXX...']; [hot(m, bx((px * 0.92, px * 0.92, 0.004), ((c - 5) * px * 1.35, 1.765 - r * px * 1.02, z((c - 5) * px * 1.35, 1.765 - r * px * 1.02)), bev=0.001), 'head') for r, row in enumerate(face) for c, ch in enumerate(row) if ch == 'X']
    [m.put(lat([(0, 0.0095), (0.008, 0.0085), (0.010, 0)], (0.100 - 0.028 * i, 1.598, 0.112), 'z', 16), 0x3a3846, 'polymer', 'head') for i in range(2)]; hot(m, ball((-0.112, 1.598, 0.113), 0.0055, 10), 'head'); [m.put(bx((0.004, 0.016, 0.004), (-0.075 + 0.010 * i, 1.598, 0.1125), bev=0), 0x3a3846, 'polymer', 'head') for i in range(6)]
    slab([(e * x, y, z) for e in S2 for x, y, z in ((0.160, 1.850, 0.110), (0.160, 1.915, 0.095), (0.155, 1.850, 0.020), (0.155, 1.905, 0.020))], purple, 'head', bev=0.006); glow(m, K.text('PLAYER 1', 0.052, 0.005, (0, 1.882, 0.1060), (-0.22, 0, 0)), 'head'); m.put(tidy(lat([(-0.006, 0.026), (-0.006, 0.030), (0.006, 0.030), (0.006, 0.026), (0.003, 0.024), (-0.003, 0.024)], (0, 1.955, 0.040), 'z', 28, closed=True)), 0xd8b25a, 'metal', 'swayS'); m.put(lat([(-0.003, 0.0), (-0.003, 0.025), (0.003, 0.025), (0.003, 0.0)], (0, 1.955, 0.040), 'z', 28), 0xd8b25a, 'metal', 'swayS'); hot(m, L.place(tidy(P.pan(star(0.014, 0.4, 5), 0.004, bev=0)), (0, 1.955, 0.046)), 'swayS')
    for s in S2: [m.put(bx((0.006, 0.008, 0.070), (s * 0.1475, 1.780 - 0.020 * i, 0.010), rot=(0, -s * 0.05, 0), bev=0.001), 0x8a806a, 'polymer', 'head') for i in range(5)]
    K.gloves(m, 0xefe6d2, 'leather', 1.06); return m


def playeroneC():
    """Handheld: soft plastic, big buttons, a cartridge in the back."""
    m = model('playeroneC')
    grey, lilac, plum, dark = 0xd6d5de, 0xa79fd0, 0x5e5596, 0x2c2b36
    suit(m, dark, 'rubber', rib=0.003, bulk=1.0); round_ = lambda c, h, r, col, b, lo=None, fi='polymer', cut=None, tris=2400, step=0.0062: (lambda f: (f.add(B, c, h, r), cut(f) if cut else None, m.put(sculpt(f, tuple(np.array(c) - np.array(h) - 0.03), tuple(np.array(c) + np.array(h) + 0.03), step, tris), col, fi, b))[-1])(Field())
    # The chest is the console: screen, stick, four buttons.
    round_((0, 1.292, 0.010), (0.176, 0.142, 0.128), 0.060, grey, 'chest', tris=4200); front = H.on(m.parts[-1]['o'], 0.001); round_((0, 1.335, 0.120), (0.078, 0.056, 0.026), 0.014, dark, 'chest', tris=900); round_((0, 1.337, 0.128), (0.066, 0.044, 0.022), 0.008, 0x0a0c12, 'chest', fi='eye', tris=700)
    bar = [0.9, 0.5, 0.75, 1.0, 0.35, 0.6]; [hot(m, bx((0.012, 0.050 * k, 0.003), (-0.042 + 0.0168 * i, 1.312 + 0.025 * k, 0.1515), bev=0.001), 'chest') for i, k in enumerate(bar)]
    for a, b in ((0.052, 0.018), (0.018, 0.052)): m.put(bx((a, b, 0.016), (-0.118, 1.292, front(-0.118, 1.292) + 0.001), rot=(0, -0.42, 0), bev=0.004), dark, 'polymer', 'chest')
    for i, (dx, dy) in enumerate(((0, 0.024), (0.022, 0), (0, -0.024), (-0.022, 0))): xx, yy = 0.118 + dx * 0.92, 1.292 + dy; o = L.place(lat([(0, 0.0125), (0.007, 0.0120), (0.010, 0.008), (0.0105, 0)], (0, 0, 0), 'z', 20), (xx, yy, front(xx, yy, 0.0)), (0, 0.42, 0)); hot(m, o, 'chest') if i == 0 else m.put(o, (0, plum, TEAM, lilac)[i], 'team' if i == 2 else 'polymer', 'chest')
    [m.put(L.place(ball((0, 0, 0), (0.014, 0.0055, 0.004), 12), (e * 0.020, 1.236, front(e * 0.020, 1.236)), (0, 0, 0.45)), plum, 'polymer', 'chest') for e in S2]; [m.put(L.place(tub((0, 0, 0), (0, 0, 0.003), 0.0032, 8), (0.075 + 0.010 * i, 1.212 + 0.006 * (i % 2), front(0.075 + 0.010 * i, 1.212, 0))), dark, 'rubber', 'chest') for i in range(6)]
    # The back: a cartridge half in its slot, a label nobody has peeled.
    round_((0, 1.310, -0.140), (0.128, 0.120, 0.040), 0.020, lilac, 'chest', tris=1800); round_((0, 1.400, -0.158), (0.092, 0.118, 0.016), 0.010, dark, 'chest', tris=1200); m.put(K.refine(bx((0.140, 0.120, 0.004), (0, 1.420, -0.1755), bev=0.002), 0.05), TEAM, 'team', 'chest'); hot(m, K.text('P1', 0.062, 0.004, (0, 1.420, -0.1785), (0, math.pi, 0)), 'chest'); [m.put(bx((0.150, 0.005, 0.004), (0, 1.500 - 0.010 * i, -0.1750), bev=0), 0x4a4858, 'polymer', 'chest') for i in range(2)]
    waist(m, each(lilac, plum, lilac), None, 'polymer', n=3, y=1.095, r=0.140, step=0.046, grow=0.006); round_((0, 0.930, 0.004), (0.142, 0.070, 0.108), 0.050, grey, 'hips', tris=2000, cut=lambda f: [f.cut(E, (s * 0.150, 0.835, 0), (0.085, 0.085, 0.14), blend=0.012) for s in S2]); hot(m, lat([(0, 0.014), (0.004, 0)], (0, 0.945, 0.112), 'z', 20), 'hips')
    for s in S2:
        x, hx, d = XY(s)
        # Shoulders are the bumpers and triggers.
        round_((x + s * 0.020, 1.418, 0), (0.092, 0.060, 0.100), 0.050, grey, f'upper{d}', tris=1800); round_((x + s * 0.050, 1.462, 0.010), (0.066, 0.022, 0.082), 0.018, plum if s < 0 else plum, f'upper{d}', tris=900); m.put(K.text('L' if s < 0 else 'R', 0.040, 0.004, (x + s * 0.050, 1.486, 0.010), (-math.pi / 2, 0, 0)), grey, 'polymer', f'upper{d}'); m.put(L.ring('band', (x, 1.225, 0), (0.077, 0.077), 0.060, 0.010, segments=28), TEAM, 'team', f'upper{d}')
        m.put(ball((x, 1.060, 0), (0.060, 0.050, 0.060), 22), plum, 'polymer', [f'upper{d}', f'fore{d}']); round_((x, 0.925, 0.006), (0.068, 0.088, 0.066), 0.045, grey, f'fore{d}', tris=1300); m.put(L.place(lat([(0, 0.032), (0.010, 0.030), (0.012, 0.018), (0.022, 0.018), (0.024, 0.026), (0.032, 0.026), (0.034, 0.020), (0.030, 0)], (0, 0, 0), 'x', 24, rot=(0, 0 if s > 0 else math.pi, 0)), (x + s * 0.060, 0.930, 0.006)), dark, 'rubber', f'fore{d}'); glow(m, L.ring('lit', (x + s * 0.0675, 0.930, 0.006), (0.036, 0.036), 0.004, 0.004, axis='x', segments=28), f'fore{d}')
        round_((hx, 0.685, 0.012), (0.094, 0.130, 0.094), 0.060, grey, f'thigh{d}', tris=1700); m.put(L.place(L.ring('seam', (0, 0, 0), (0.0945, 0.0945), 0.008, 0.004, segments=32), (hx, 0.745, 0.012), (0, 0, s * 0.14)), plum, 'polymer', f'thigh{d}'); m.put(ball((hx, 0.440, 0.030), (0.062, 0.054, 0.064), 22), plum, 'polymer', f'shin{d}'); hot(m, lat([(0, 0.015), (0.005, 0.013), (0.006, 0)], (hx, 0.442, 0.092), 'z', 18), f'shin{d}'); round_((hx, 0.250, -0.002), (0.082, 0.125, 0.084), 0.050, grey, f'shin{d}', tris=1700); [glow(m, bx((0.008, 0.028, 0.005), (hx + 0.018 * (i - 1), 0.275, 0.0830), bev=0.001), f'shin{d}') for i in range(3)]
        round_((hx, 0.062, 0.050), (0.074, 0.058, 0.150), 0.052, lilac, f'foot{d}', tris=1700, cut=lambda f: f.cut(B, (hx, -0.085, 0), (0.2, 0.10, 0.4), blend=0.003)); m.put(bx((0.146, 0.028, 0.288), (hx, 0.014, 0.050), bev=0.012, seg=3), plum, 'rubber', f'foot{d}')
    neckpiece(m, each(plum, dark), 'rubber', 1.425, 1.560, 0.098, 0.080, None, 5)
    # The head: a rounded screen with a pair of blinking eyes, bunny-ear antennas with buttons at the ends.
    round_((0, 1.700, -0.004), (0.142, 0.112, 0.114), 0.072, grey, 'head', tris=4200, cut=lambda f: f.cut(B, (0, 1.702, 0.122), (0.114, 0.082, 0.030), 0.034, blend=0.004)); round_((0, 1.702, 0.066), (0.112, 0.080, 0.040), 0.034, 0x0a0c12, 'head', fi='eye', tris=2000); z = H.on(m.parts[-1]['o'], 0.001)
    for s in S2:
        _screen(m, [(s * 0.046, 1.728), (s * 0.046, 1.686)], 0.0135, z, flat=0.6); m.put(ball((s * 0.076, 1.664, z(s * 0.076, 1.664) - 0.001), (0.012, 0.006, 0.003), 12), 0xe88ab0, 'glow', 'head'); m.put(lat([(-0.012, 0), (-0.012, 0.050), (0.010, 0.050), (0.018, 0.040), (0.018, 0)], (s * 0.140, 1.700, -0.008), 'x', 30, rot=(0, 0 if s > 0 else math.pi, 0)), plum, 'polymer', 'head'); glow(m, L.ring('lit', (s * 0.1585, 1.700, -0.008), (0.030, 0.030), 0.004, 0.005, axis='x', segments=28), 'head')
        m.put(cable([(s * 0.070, 1.800, -0.020), (s * 0.092, 1.885, -0.040), (s * 0.118, 1.945, -0.060)], [0.013, 0.010, 0.009], 10), dark, 'rubber', 'head'); (hot if s > 0 else hot)(m, ball((s * 0.122, 1.957, -0.063), 0.022, 18), 'head')
    _screen(m, [(-0.014, 1.672), (-0.007, 1.664), (0, 1.671), (0.007, 1.664), (0.014, 1.672)], 0.0036, z); m.put(bx((0.120, 0.014, 0.060), (0, 1.812, -0.010), bev=0.006), TEAM, 'team', 'head'); K.gloves(m, 0x5e5596, 'rubber', 1.06); return m


def playeroneD():
    """Overclocked: no panels, custom loop, runs hot."""
    m = model('playeroneD', ('spinZ', 'chest', (0, 0.03, -0.215)), ('swayF', 'head', (0, 0.19, -0.01)))
    metal_, dark, copper, brass = P.worn(0x9aa2ae, 0x5a606c, 0.4, 10), 0x1a1c21, P.worn(0xc07a40, 0x7a4424, 0.4, 12), 0xd0a24a
    suit(m, dark, 'rubber', rib=0.005, bulk=0.94)
    # A frame of machined struts over the body; the reservoir where a heart would be.
    strut = lambda pts, r, b, c=metal_: m.put(cable(pts, r, 8, 4, flat=0.7), c, 'metal', b); tube = lambda pts, b, r=0.0105, h=False: (hot if h else glow)(m, cable(pts, r, 10, 7), b)
    for s in S2:
        strut([(s * 0.050, 1.440, 0.090), (s * 0.120, 1.420, 0.105), (s * 0.165, 1.320, 0.105), (s * 0.130, 1.180, 0.115), (s * 0.070, 1.110, 0.110)], 0.012, 'chest'); strut([(s * 0.040, 1.445, -0.090), (s * 0.120, 1.425, -0.115), (s * 0.165, 1.310, -0.110), (s * 0.120, 1.150, -0.105)], 0.012, 'chest'); strut([(s * 0.165, 1.320, 0.105), (s * 0.196, 1.300, 0.0), (s * 0.165, 1.310, -0.110)], 0.010, 'chest'); strut([(s * 0.130, 1.180, 0.115), (s * 0.160, 1.160, 0.0), (s * 0.120, 1.150, -0.105)], 0.010, 'chest'); strut([(s * 0.070, 1.110, 0.110), (s * 0.095, 1.030, 0.105), (s * 0.120, 0.950, 0.095)], 0.011, K.TRUNK)
    m.put(lat([(-0.095, 0.040), (-0.085, 0.052), (-0.070, 0.052), (-0.066, 0.046)], (0, 1.295, 0.120), 'y', 30), metal_, 'metal', 'chest'); m.put(lat([(0.066, 0.046), (0.070, 0.052), (0.085, 0.052), (0.095, 0.040), (0.096, 0)], (0, 1.295, 0.120), 'y', 30), metal_, 'metal', 'chest'); glow(m, lat([(-0.070, 0.040), (0.040, 0.040)], (0, 1.295, 0.120), 'y', 26), 'chest'); hot(m, lat([(0.038, 0.0405), (0.044, 0.030), (0.045, 0)], (0, 1.295, 0.120), 'y', 26), 'chest'); [m.put(tub((math.cos(t) * 0.048, 1.225, 0.120 + math.sin(t) * 0.048), (math.cos(t) * 0.048, 1.365, 0.120 + math.sin(t) * 0.048), 0.0045, 8), brass, 'metal', 'chest') for t in np.linspace(0, math.tau, 7)[:-1]]
    for s in S2:
        x, hx, d = XY(s)
        # Coolant out to the hands and feet and back; brass at every joint.
        tube([(s * 0.045, 1.385, 0.130), (s * 0.110, 1.440, 0.110), (s * 0.190, 1.440, 0.050), (x, 1.400, 0.062)], 'chest'); tube([(x, 1.400, 0.062), (x + s * 0.050, 1.300, 0.058), (x + s * 0.040, 1.180, 0.054), (x + s * 0.020, 1.090, 0.050)], f'upper{d}'); tube([(x + s * 0.020, 1.040, 0.052), (x + s * 0.050, 0.960, 0.044), (x + s * 0.030, 0.860, 0.044)], f'fore{d}', 0.009)
        tube([(s * 0.040, 1.205, 0.125), (s * 0.090, 1.130, 0.125), (s * 0.075, 1.040, 0.120), (s * 0.120, 0.930, 0.105)], K.TRUNK); tube([(s * 0.120, 0.900, 0.100), (hx + s * 0.050, 0.780, 0.090), (hx + s * 0.040, 0.620, 0.088), (hx + s * 0.020, 0.500, 0.080)], f'thigh{d}'); tube([(hx + s * 0.030, 0.400, 0.070), (hx + s * 0.050, 0.300, 0.050), (hx + s * 0.030, 0.150, 0.050)], f'shin{d}', 0.009)
        for q, b in (((x, 1.400, 0.062), f'upper{d}'), ((x + s * 0.020, 1.090, 0.050), f'upper{d}'), ((x + s * 0.020, 1.040, 0.052), f'fore{d}'), ((s * 0.120, 0.915, 0.102), 'hips'), ((hx + s * 0.020, 0.500, 0.080), f'thigh{d}'), ((hx + s * 0.030, 0.400, 0.070), f'shin{d}')): m.put(L.place(lat([(-0.012, 0.0), (-0.012, 0.016), (0.012, 0.016), (0.012, 0.0)], (0, 0, 0), 'y', 6), q), brass, 'metal', b)
        # Shoulders: bare radiators, their fins flared out like a stegosaurus.
        for i in range(9): a = -0.35 + 0.23 * i; c_ = (x + s * 0.004, 1.395, 0); o = pan([(-0.105, 0.040), (0.105, 0.040), (0.088, 0.112 + 0.020 * math.sin(i * 0.4)), (-0.088, 0.112 + 0.020 * math.sin(i * 0.4))], 0.0045, bev=0.001); L.place(o, (0, 0, 0), (0, math.pi / 2, 0)); L.place(o, (0, 0, 0), (0, 0, -s * a)); L.place(o, c_); m.put(o, copper if i % 4 == 0 else metal_, 'metal', f'upper{d}')
        m.put(ball((x + s * 0.004, 1.395, 0), (0.056, 0.056, 0.110), 22), dark, 'polymer', f'upper{d}'); [m.put(cable([(x + s * 0.004 + s * math.sin(a) * 0.088, 1.395 + math.cos(a) * 0.088, z) for a in np.linspace(-0.4, 1.6, 9)], 0.0062, 8), copper, 'metal', f'upper{d}') for z in (-0.052, 0.0, 0.052)]
        m.put(L.ring('band', (x, 1.215, 0), (0.0690, 0.0690), 0.056, 0.010, segments=28), TEAM, 'team', f'upper{d}'); strut([(x + s * 0.062, 1.180, -0.010), (x + s * 0.062, 1.060, -0.012), (x + s * 0.064, 0.960, 0.0), (x + s * 0.048, 0.850, 0.008)], 0.010, [f'upper{d}', f'fore{d}']); [m.put(L.ring('collar', (x, y, 0.006), (r_, r_), 0.016, 0.008, segments=26), metal_, 'metal', f'fore{d}') for y, r_ in ((0.995, 0.062), (0.855, 0.048))]; [m.put(bx((0.006, 0.120, 0.030), (x + s * 0.0 + (j - 1.5) * 0.014, 0.925, -0.066), bev=0.001), metal_, 'metal', f'fore{d}') for j in range(4)]
        strut([(hx + s * 0.092, 0.840, -0.010), (hx + s * 0.098, 0.660, 0.0), (hx + s * 0.074, 0.470, 0.0)], 0.013, f'thigh{d}'); strut([(hx + s * 0.070, 0.420, 0.0), (hx + s * 0.076, 0.290, -0.020), (hx + s * 0.056, 0.110, -0.010)], 0.012, f'shin{d}'); [m.put(L.ring('collar', (hx, y, z_), (r_, r_), 0.020, 0.008, segments=28), metal_, 'metal', b) for y, z_, r_, b in ((0.800, 0.0, 0.100, f'thigh{d}'), (0.540, 0.010, 0.076, f'thigh{d}'), (0.350, -0.010, 0.072, f'shin{d}'), (0.130, -0.004, 0.056, f'shin{d}'))]
        m.put(lat([(-0.072, 0), (-0.072, 0.034), (-0.062, 0.042), (0.062, 0.042), (0.072, 0.034), (0.072, 0)], (hx, 0.440, 0.010), 'x', 26), metal_, 'metal', f'shin{d}'); hot(m, L.ring('hub', (hx + s * 0.0735, 0.440, 0.010), (0.022, 0.022), 0.004, 0.006, axis='x', segments=22), f'shin{d}'); [m.put(spike((hx, 0.340 - 0.05 * k, -0.075), (hx, 0.360 - 0.05 * k, -0.125), 0.010, sides=6), copper, 'metal', f'shin{d}') for k in range(3)]
        footwear(m, 0x2a2d35, 0x15161a, 'polymer', metal_, sides=(s,), cap=0x9aa2ae); glow(m, bx((0.110, 0.006, 0.20), (hx, 0.034, 0.045), bev=0.001), f'foot{d}')
    belt(m, metal_, 0.955, (0.156, 0.122), 0.034, brass, 'metal')
    # The radiator across his back, one great fan in it, exhaust stacks.
    m.put(K.refine(bx((0.330, 0.300, 0.034), (0, 1.300, -0.165), bev=0.006), 0.06), 0x24262d, 'polymer', 'chest'); [m.put(bx((0.306, 0.004, 0.044), (0, 1.170 + 0.0130 * i, -0.167), bev=0), metal_, 'metal', 'chest') for i in range(21)]; _fan(m, (0, 1.300, -0.215), 0.112, 'chest', 'spinZ', 0xc8ccd4, 0x24262d, 9, (0, math.pi, 0), 0.014)
    for s in S2:
        for k in range(2): m.put(cable([(s * (0.110 + 0.040 * k), 1.420, -0.150), (s * (0.125 + 0.050 * k), 1.540, -0.185), (s * (0.150 + 0.062 * k), 1.640 - 0.05 * k, -0.245)], [0.017, 0.018, 0.021], 12), copper, 'metal', 'chest'); hot(m, L.place(lat([(0, 0.0185), (0.003, 0)], (0, 0, 0), 'y', 16), (s * (0.151 + 0.062 * k), 1.643 - 0.05 * k, -0.247), (-0.55, 0, -s * 0.25)), 'chest')
        tube([(s * 0.10, 1.180, -0.150), (s * 0.170, 1.200, -0.080), (s * 0.186, 1.260, 0.030), (s * 0.120, 1.330, 0.112), (s * 0.045, 1.340, 0.130)], 'chest', 0.0090)
    neckpiece(m, each(metal_, 0x2a2d35), 'metal', 1.430, 1.560, 0.104, 0.080, None, 5)
    # The head: a bare chip-cooler skull. A brow of heat pipes, an eye that is one wide line, fins for hair.
    under(m, dark, 'rubber'); f = Field(); f.add(E, (0, 1.700, -0.004), (0.104, 0.110, 0.118)); f.add(R, (0, 1.660, 0.060), (0, 1.585, 0.082), 0.056, 0.036, blend=0.035); f.cut(lambda p: np.maximum(np.abs(p[..., 1] - 1.694) - 0.026, 0.055 - p[..., 2]), blend=0.005); f.cut(B, (0, 1.475, 0), (0.3, 0.090, 0.3), blend=0.006); [f.cut(slot, [(s * 0.030, 1.640), (s * 0.052, 1.600)], 0.006, 0.06, blend=0.003) for s in S2]; [f.cut(E, (s * 0.105, 1.640, 0.030), (0.022, 0.050, 0.050), blend=0.010) for s in S2]; m.put(sculpt(f, (-0.14, 1.55, -0.15), (0.14, 1.83, 0.15), 0.0054, 5200), metal_, 'metal', 'head')
    visor(m, 0.093, 1.694, 1.15, 0.050, 0x08090c, 'eye', 0.010, deep=1.16, taper=0.3); visor(m, 0.1000, 1.6945, 1.02, 0.0150, GLOW, 'teamhot', 0.004, deep=1.16, taper=0.7); [m.put(cable([(math.sin(t) * 0.112, 1.730 + 0.014 * i, -0.004 + math.cos(t) * 0.128) for t in np.linspace(-1.9, 1.9, 17)], 0.0068, 8, 2), copper, 'metal', 'head') for i in range(3)]
    for i in range(9): xx = (i - 4) * 0.0165; k = 1 - 0.13 * abs(i - 4); m.put(fin([(0.075, 1.770), (0.085, 1.800), (0.030, 1.812 + 0.085 * k), (-0.110, 1.806 + 0.130 * k), (-0.165, 1.780 + 0.090 * k), (-0.120, 1.745)], 0.0048, xx, 0.10 * (i - 4) * -0.35, bev=0.001), copper if i % 4 == 0 else metal_, 'metal', 'head'); glow(m, bx((0.0050, 0.0050, 0.150), (xx + 0.0082, 1.812, -0.030), rot=(0.10, 0, 0), bev=0), 'head') if i < 8 else None
    fire(m, (0, 1.850, -0.080), 0.050, 0.170, 'swayF', 9, 5, (0, -0.12)); [m.put(lat([(-0.010, 0), (-0.010, 0.036), (0.012, 0.036), (0.016, 0.028), (0.016, 0)], (s * 0.108, 1.690, -0.010), 'x', 6, rot=(0, 0 if s > 0 else math.pi, 0)), 0x2a2d35, 'polymer', 'head') for s in S2]; [hot(m, lat([(0, 0.016), (0.004, 0)], (s * 0.124, 1.690, -0.010), 'x', 16, rot=(0, 0 if s > 0 else math.pi, 0)), 'head') for s in S2]
    K.gloves(m, 0x5a606c, 'metal', 1.02); return m
