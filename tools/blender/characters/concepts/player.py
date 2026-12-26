"""
THE PLAYER: ten main characters, from the same three worlds as the enemies
(gamer, military, horror) and each a rival to one of them. Nobody shows a
face: masks, visors and helms, as the enemies do. Same skeleton, height and
hit area for all; two plain hands for any gun and the sword; the team's colour
in cloth (`team`) and in light (`teamglow`: eyes, visors, flames).
"""

import math

import numpy as np

import kit as K
import parts as P
import people as H
from kit import B, E, R, Field, L, Model, ball, block, cable, cloth, fbm, hull, mix, noise, ridges, sculpt
from parts import S2, bx, dome, lat, pan, side, spike, tub
from people import TEAM

CAPE = ('swayC', 'chest', (0, 0.14, -0.13))
GLOW = 0xffffff          # `teamglow` takes the tone; white burns brightest
GOLD = 0xc99a3c


def model(name, *extra):
    m = Model(f'player-{name}', L.humanoid_bones(1.0) + list(extra), sigma=0.022)
    m.apart = True
    return m


def athlete(m, colour, finish='leather', waist=1.0, ribs=0.002, tris=4200, legs=True, arms=True):
    """A hero's build in a fitted suit: deep chest, narrow waist, shoulders that slope."""
    f = Field()
    f.add(E, (0, 1.285, 0), (0.168, 0.155, 0.118)); f.add(E, (0, 1.07, 0), (0.118 * waist, 0.15, 0.092 * waist), blend=0.06); f.add(E, (0, 0.93, 0), (0.138, 0.085, 0.105), blend=0.05)
    for s in S2:
        f.add(E, (s * 0.066, 1.335, 0.066), (0.082, 0.058, 0.052), blend=0.03); f.add(E, (s * 0.165, 1.385, 0), (0.078, 0.058, 0.066), blend=0.05); f.add(E, (s * 0.07, 0.90, -0.052), (0.075, 0.08, 0.07), blend=0.03)
        for i in range(3): f.add(E, (s * 0.036, 1.175 - i * 0.062, 0.076), (0.032, 0.027, 0.020), blend=0.014)
    f.add(R, (0, 1.42, -0.010), (0, 1.53, -0.006), 0.070, 0.056, blend=0.035)
    if ribs: f.push(lambda p: ribs * np.sin(p[..., 1] * 210) * (np.abs(p[..., 1] - 1.06) < 0.11))
    m.put(sculpt(f, (-0.29, 0.78, -0.19), (0.29, 1.58, 0.19), 0.0068, tris), colour, finish, K.TRUNK)
    if arms:
        for s in S2:
            x = s * 0.26; f = Field(); f.limb([(x - s * 0.075, 1.385, 0), (x - s * 0.006, 1.345, 0), (x + s * 0.004, 1.21, 0), (x, 1.065, -0.002), (x, 0.96, 0.004), (x, 0.80, 0.010)], [0.058, 0.064, 0.055, 0.045, 0.050, 0.034], blend=0.03)
            m.put(sculpt(f, (x - 0.15, 0.75, -0.10), (x + 0.15, 1.47, 0.10), 0.0070, 1200), colour, finish, ['chest', f'upper{side(s)}', f'fore{side(s)}'])
    if legs:
        f = Field(); f.add(E, (0, 0.915, 0), (0.138, 0.095, 0.105))
        for s in S2: f.limb([(s * 0.088, 0.865, -0.004), (s * 0.13, 0.63, 0.012), (s * 0.13, 0.43, 0.010), (s * 0.13, 0.12, -0.006)], [0.090, 0.075, 0.056, 0.042], blend=0.035); f.add(E, (s * 0.13, 0.68, 0.026), (0.066, 0.13, 0.058), blend=0.03); f.add(E, (s * 0.13, 0.31, -0.022), (0.052, 0.10, 0.054), blend=0.03)
        m.put(sculpt(f, (-0.24, 0.07, -0.16), (0.24, 1.03, 0.16), 0.0074, 2600), colour, finish, K.LEGS)


def tube_(m, pts, x, colour, finish, bone, seg=24, z=0.0, scale=(1, 1), rot=(0, 0, 0)):
    return m.put(lat(pts, (x, 0, z), 'y', seg, scale=scale, rot=rot), colour, finish, bone)


def pauldron(m, s, tones, finish='steel', r=0.108, n=3, drop=0.052, tilt=0.42, trim=None, y=1.392, flare=0.0):
    """Shoulder armour: plates like fish scales, each under the one above, an edge rolled along each."""
    x, d = s * 0.26, side(s)
    for i in reversed(range(n)):
        ri = r * (1 - 0.07 * i) + flare * i; c = (x + s * (0.004 + 0.006 * i), y - 0.022 - drop * i, 0); t = -s * tilt * (1 - 0.28 * i)
        m.put(dome(c, ri, ri * 0.60, 26, (0.90, 1.04), (0, 0, t)), tones[i % len(tones)], finish, f'upper{d}')
        if trim is not None: m.put(L.place(L.ring('edge', (0, 0.004, 0), (ri * 0.90, ri * 1.04), 0.011, 0.005, segments=28), c, (0, 0, t)), trim, 'metal', f'upper{d}')


def greaves(m, tone, trim, finish='steel', knee=None, boot_=None):
    """Leg armour: cuisse, a winged knee, a ridged shin, plated feet."""
    for s, d in ((-1, 'L'), (1, 'R')):
        x = s * 0.13
        o = lat([(0.785, 0.098), (0.765, 0.103), (0.60, 0.094), (0.525, 0.082), (0.52, 0.076)], (x, 0, 0.010), 'y', 26); m.put(o, tone, finish, f'thigh{d}'); m.put(L.ring('hem', (x, 0.772, 0.010), (0.103, 0.103), 0.014, 0.005, segments=26), trim, 'metal', f'thigh{d}')
        o = lat([(0.395, 0.066), (0.385, 0.075), (0.30, 0.079), (0.16, 0.058), (0.115, 0.062), (0.11, 0.054)], (x, 0, -0.004), 'y', 28); q = L.game_coords(o); a = np.arctan2(q[:, 0] - x, q[:, 2] + 0.004); q[:, 2] += 0.016 * np.exp(-(a / 0.32) ** 2); L.set_game_coords(o, q); m.put(o, tone, finish, f'shin{d}')
        for y, r_ in ((0.386, 0.077), (0.118, 0.063)): m.put(L.ring('hem', (x, y, -0.004), (r_, r_), 0.012, 0.005, segments=26), trim, 'metal', f'shin{d}')
        k = knee if knee is not None else tone
        m.put(hull([(x + e * a, y, z) for e in S2 for a, y, z in ((0.052, 0.395, 0.040), (0.062, 0.435, 0.050), (0.046, 0.492, 0.046), (0.020, 0.375, 0.094), (0.012, 0.448, 0.122), (0.020, 0.51, 0.082))], 0.008), k, finish, f'shin{d}')
        m.put(pan([(0.0, 0.040), (0.052, 0.020), (0.030, -0.034), (0.0, -0.020)][::s], 0.010, (x + s * 0.058, 0.440, 0.022), (0, s * 0.35, 0), bev=0.003), trim, 'metal', f'shin{d}')
        for i in range(4):   # sabatons: four plates down to the toe
            z = 0.005 + 0.044 * i; m.put(L.place(dome((0, 0, 0), 0.056 - 0.002 * i, 0.076 - 0.013 * i, 18, (1.0, 0.92)), (x, 0.014, z)), tone, finish, f'foot{d}')
        m.put(L.place(ball((0, 0, 0), (0.048, 0.034, 0.055), 16), (x, 0.030, 0.158)), tone, finish, f'foot{d}'); m.put(bx((0.112, 0.022, 0.30), (x, 0.011, 0.050), bev=0.009), boot_ or 0x1b1c20, 'rubber', f'foot{d}')


def vambrace(m, tone, trim, finish='steel', fin=False):
    for s, d in ((-1, 'L'), (1, 'R')):
        x = s * 0.26; tube_(m, [(1.005, 0.058), (0.99, 0.064), (0.90, 0.055), (0.848, 0.050), (0.844, 0.043)], x, tone, finish, f'fore{d}', 24, 0.006)
        for y, r_ in ((0.992, 0.0655), (0.852, 0.0525)): m.put(L.ring('hem', (x, y, 0.006), (r_, r_), 0.011, 0.005, segments=24), trim, 'metal', f'fore{d}')
        m.put(hull([(x + s * a, y, z) for a, y, z in ((0.034, 1.03, -0.034), (0.034, 1.03, 0.034), (0.056, 1.075, 0.0), (0.066, 1.045, -0.018), (0.066, 1.045, 0.018), (0.040, 1.095, -0.014), (0.040, 1.095, 0.014))], 0.006), tone, finish, f'fore{d}')
        if fin: m.put(pan([(0.0, 0.86), (0.0, 1.0), (-0.055, 1.085), (-0.022, 0.98), (-0.052, 0.985), (-0.018, 0.92)], 0.008, (x + s * 0.052, 0, -0.030), (0, 0, 0), bev=0.002, plane='zy'), trim, 'metal', f'fore{d}')


def cape(m, colour, lining, hem=0.62, r0=0.135, r1=0.24, top=1.435, waves=7, bone='swayC', rag=0.0, finish='cloth', inner='cloth', seed=3, tris=3000, deep=1.25, width=None):
    """Hangs behind from the shoulders, one colour out and another in; narrower than the body, so it hides nothing a shot would hit."""
    for k, (c, fin, dr) in enumerate(((colour, finish, 0.0), (lining, inner, -0.021))):
        f = Field(); f.add(P.skirt(top, hem, r0 + dr, r1 + dr, waves=waves, wave=0.013, thick=0.0092, deep=deep, rag=rag, back=True, seed=seed)); f.cut(lambda p: (width or 0.19) + 0.05 * np.clip((top - p[..., 1]) / (top - hem), 0, 1) - np.abs(p[..., 0]), blend=0.004); f.cut(lambda p: -0.045 - p[..., 2], blend=0.004)
        m.put(sculpt(f, (-0.34, hem - 0.06, -0.36), (0.34, top + 0.02, 0.02), 0.0078, tris if k == 0 else tris // 2), c, fin, bone)


def belt(m, colour, y=0.955, r=(0.150, 0.114), tall=0.045, buckle=None, finish='leather'):
    m.put(L.ring('belt', (0, y, 0), r, tall, 0.011, segments=36), colour, finish, 'hips')
    if buckle is not None: m.put(hull([(e * a, y + b, r[1] + 0.014 + z) for e in S2 for a, b, z in ((0.034, 0, 0), (0.020, 0.024, 0), (0.020, -0.024, 0), (0.016, 0.012, 0.010), (0.016, -0.012, 0.010))], 0.004), buckle, 'metal', 'hips')


def cowl(m, colour, finish='leather'):
    """What is under a helmet: a plain dark head and neck."""
    f = Field(); f.add(E, (0, 1.672, 0), (0.094, 0.122, 0.106)); f.add(R, (0, 1.60, -0.01), (0, 1.46, -0.012), 0.056, 0.064, blend=0.03); m.put(sculpt(f, (-0.12, 1.43, -0.13), (0.12, 1.81, 0.13), 0.0078, 900), colour, finish, ['head', 'chest'])


def outward(o):
    """A hat's bowl can come out of the lathe facing in: turn it over if its crown looks down."""
    top = max(o.data.polygons, key=lambda f: f.center.z)
    if top.normal.z < 0: o.data.flip_normals()
    return o


def slot(p, pts, r, front):
    """A slit through the front of a helmet: a line of `r` across it (x, y), all the way in to `front` (z)."""
    d = None
    for (ax, ay), (bx_, by) in zip(pts, pts[1:]):
        vx, vy = bx_ - ax, by - ay; t = np.clip(((p[..., 0] - ax) * vx + (p[..., 1] - ay) * vy) / (vx * vx + vy * vy), 0, 1); e = np.hypot(p[..., 0] - ax - vx * t, p[..., 1] - ay - vy * t) - r
        d = e if d is None else np.minimum(d, e)
    return np.maximum(d, front - p[..., 2])


def gorget(m, colour, finish='paint', y0=1.430, y1=1.560, r0=0.108, r1=0.080, trim=None, z=-0.006, plates=1):
    """Throat armour, so no head sits on a pole."""
    for i in range(plates):
        a, b = y0 + (y1 - y0) * i / plates, y0 + (y1 - y0) * (i + 1) / plates; ra, rb = r0 + (r1 - r0) * i / plates, r0 + (r1 - r0) * (i + 1) / plates
        m.put(lat([(a, ra - 0.010), (a, ra), (b, rb + 0.004), (b + 0.003, rb - 0.006)], (0, 0, z), 'y', 34, scale=(1, 0.98)), colour(i) if callable(colour) and getattr(colour, 'each', False) else colour, finish, 'chest')
    if trim is not None: m.put(L.ring('rim', (0, y1, z), (r1 + 0.004, (r1 + 0.004) * 0.98), 0.009, 0.005, segments=34), trim, 'metal', 'chest')


def collar(m, colour, finish, y0, y1, r0, r1, gap, z=-0.012, deep=1.0, bone='chest', thick=0.0055, wave=0.0):
    """A standing collar, open at the throat by `gap` (radians each side), its points falling forward."""
    def fn(p):
        t = np.clip((p[..., 1] - y0) / (y1 - y0), 0, 1); a = np.arctan2(p[..., 0], p[..., 2] - z); top = y1 - 0.045 * np.clip((0.9 - np.abs(a)) / 0.9, 0, 1) + wave * np.sin(a * 7)
        d = np.abs(np.hypot(p[..., 0], (p[..., 2] - z) * deep) - r0 - (r1 - r0) * t) - thick
        return np.maximum(np.maximum(d, y0 - p[..., 1]), np.maximum(p[..., 1] - top, (gap + 0.25 * t - np.abs(a)) * 0.09)) * 0.85
    f = Field(); f.add(fn); q = max(r0, r1) + 0.03; m.put(sculpt(f, (-q, y0 - 0.02, z - q), (q, y1 + 0.03, z + q), 0.0062, 2600), colour, finish, bone)


def arc(radius, y, half, tall, z0=0.0, n=14, depth=0.008, slant=0.0, deep=1.0, notch=0.0):
    """A visor: a band of a cylinder round the front of a head, `half` its half-angle; `slant` lifts its outer ends."""
    verts, faces = [], []
    for lay in (0, 1):
        for i in range(n + 1):
            u = 2 * i / n - 1; t = u * half; r_ = radius + depth * lay; h = tall / 2 * (1 - 0.55 * abs(u) ** 3); mid = y + slant * abs(u) - notch * max(0, 1 - abs(u) * 4)
            verts += [(math.sin(t) * r_, mid + h, z0 + math.cos(t) * r_ * deep), (math.sin(t) * r_, mid - h, z0 + math.cos(t) * r_ * deep)]
    o = 2 * (n + 1)
    for i in range(n): a = 2 * i; faces += [[o + a, o + a + 1, o + a + 3, o + a + 2], [a, a + 2, a + 3, a + 1], [a, o + a, o + a + 2, a + 2], [a + 1, a + 3, o + a + 3, o + a + 1]]
    faces += [[0, 1, o + 1, o], [2 * n, o + 2 * n, o + 2 * n + 1, 2 * n + 1]]
    return K.W.smooth(L.obj_from('visor', verts, faces), 40)


# ================================================================== GAMER

def protagonist():
    """Rival: the Parry Main."""
    m = model('protagonist', CAPE, ('swayS', 'chest', (0.05, 0.13, -0.10)))
    white, black, gold, grey = 0xe9e6de, 0x1d1e24, GOLD, 0x3a3d47
    athlete(m, black, ribs=0.0)
    # The coat: cropped in front, long behind, lined in the team's colour, edged in gold.
    f = Field(); f.add(E, (0, 1.275, 0), (0.190, 0.172, 0.136)); f.add(E, (0, 1.08, 0), (0.146, 0.13, 0.112), blend=0.07)
    for s in S2: f.add(E, (s * 0.165, 1.392, 0), (0.090, 0.066, 0.076), blend=0.05)
    f.cut(lambda p: np.where(p[..., 2] > 0, np.abs(p[..., 0]) - (0.040 + 0.055 * np.clip((p[..., 1] - 1.12) / 0.3, 0, 1) + 0.10 * np.clip((1.10 - p[..., 1]) / 0.09, 0, 1)), 1.0), blend=0.004); f.cut(B, (0, 0.90, 0), (0.5, 0.10, 0.5), blend=0.004); f.push(cloth(0.003, (8, 5, 8), 5))
    m.put(sculpt(f, (-0.30, 0.98, -0.19), (0.30, 1.50, 0.19), 0.0070, 5200), white, 'leather', K.TRUNK)
    for k, (c, fin, dr) in enumerate(((white, 'leather', 0.0), (TEAM, 'team', -0.021))):
        f = Field(); f.add(P.skirt(1.10, 0.30, 0.142 + dr, 0.245 + dr, waves=6, wave=0.014, thick=0.0090, deep=1.16, seed=1)); f.cut(lambda p: np.where(p[..., 2] < 0, np.abs(p[..., 0]) - 0.010 - 0.05 * np.clip((0.92 - p[..., 1]) / 0.6, 0, 1), 1.0), blend=0.003)
        f.cut(lambda p: 0.115 - 0.16 * np.clip((1.0 - p[..., 1]) / 0.7, 0, 1) ** 1.2 - p[..., 2], blend=0.004)
        m.put(sculpt(f, (-0.33, 0.25, -0.33), (0.33, 1.13, 0.15), 0.0080, 4200 if k == 0 else 2000), (lambda p: mix(white, gold, (p[:, 1] < 0.325) * 1.0)) if k == 0 else c, fin, ['hips', 'thighL', 'thighR'])
    for s, d in ((-1, 'L'), (1, 'R')):
        x = s * 0.26; f = Field(); f.limb([(x - s * 0.07, 1.392, 0), (x, 1.352, 0), (x + s * 0.004, 1.20, 0), (x, 1.06, 0), (x, 0.88, 0.008)], [0.062, 0.070, 0.062, 0.058, 0.066], inner=0.05); f.push(cloth(0.0035, (11, 8, 11), 5)); f.cut(B, (x, 0.78, 0), (0.2, 0.10, 0.2), blend=0.004); m.put(sculpt(f, (x - 0.15, 0.86, -0.11), (x + 0.15, 1.47, 0.11), 0.0070, 1300), white, 'leather', ['chest', f'upper{d}', f'fore{d}'])
        H.cuff(m, 0.915, 0.0665, TEAM, 0.060, 0.007, 'team', sides=(s,)); H.cuff(m, 0.950, 0.0655, gold, 0.010, 0.008, 'metal', sides=(s,)); m.put(L.ring('band', (x + s * 0.002, 1.225, 0), (0.0715, 0.0715), 0.052, 0.009, segments=26), TEAM, 'team', f'upper{d}')
        # A tall collar, open at the throat; gold down the lapels.
        m.put(L.strap('lapel', [(s * 0.098, 1.445, 0.106), (s * 0.090, 1.36, 0.134), (s * 0.066, 1.24, 0.138), (s * 0.052, 1.12, 0.118)], 0.017, 0.007, None, (0, 0, 1)), gold, 'metal', K.TRUNK)
        for i in range(3): m.put(tub((s * (0.050 + 0.012 * i), 1.18 + 0.058 * i, 0.128 + 0.004 * i), (s * (0.094 + 0.012 * i), 1.185 + 0.058 * i, 0.120), 0.0052, 8), gold, 'metal', K.TRUNK)
        m.put(dome((x + s * 0.004, 1.392, 0), 0.080, 0.036, 26, (0.95, 1.05), (0, 0, -s * 0.38)), gold, 'metal', f'upper{d}'); m.put(L.place(pan([(math.sin(math.pi * k / 4) * (0.034 if k % 2 == 0 else 0.013), math.cos(math.pi * k / 4) * (0.034 if k % 2 == 0 else 0.013)) for k in range(8)][::-1], 0.006, bev=0.001), (x + s * 0.070, 1.352, 0), (0, s * math.pi / 2, 0)), GLOW, 'teamglow', f'upper{d}')
        # Boots to the knee, three straps each.
        hx = s * 0.13; tube_(m, [(0.09, 0.052), (0.18, 0.054), (0.32, 0.066), (0.445, 0.072), (0.455, 0.064)], hx, black, 'leather', f'shin{d}', 24, -0.004); [m.put(L.ring('strap', (hx, y, -0.004), (r_, r_), 0.018, 0.006, segments=24), white, 'leather', f'shin{d}') for y, r_ in ((0.20, 0.058), (0.29, 0.066), (0.38, 0.071))]; m.put(bx((0.022, 0.024, 0.010), (hx, 0.38, 0.074), bev=0.003), gold, 'metal', f'shin{d}')
    K.boots(m, black, height=0.14, length=0.295, width=0.050, toe=0.042); belt(m, black, 0.975, (0.140, 0.112), 0.048, gold); m.put(L.ring('belt2', (0, 0.935, 0), (0.150, 0.116), 0.026, 0.009, segments=36, rot=(0, 0, 0.16)), grey, 'leather', 'hips')
    m.put(L.strap('sash', [(-0.115, 1.42, 0.085), (-0.04, 1.30, 0.128), (0.05, 1.14, 0.115), (0.12, 1.00, 0.080)], 0.034, 0.008, None, (0, 0, 1)), TEAM, 'team', K.TRUNK)
    collar(m, white, 'leather', 1.435, 1.610, 0.108, 0.142, 0.62, deep=1.08); collar(m, TEAM, 'team', 1.440, 1.602, 0.096, 0.130, 0.64, deep=1.08)
    # The scarf that never touches the ground.
    f = Field(); f.add(K.torus, (0, 1.500, 0.006), (0, 1, 0.16), 0.066, 0.026); f.push(cloth(0.004, 13, 6)); m.put(sculpt(f, (-0.13, 1.44, -0.12), (0.13, 1.56, 0.13), 0.0066, 1100), TEAM, 'team', 'chest')
    for k, (dx, dy) in enumerate(((0.0, 0.0), (0.05, -0.07))): m.put(cable([(0.05, 1.49, -0.09), (0.09 + dx, 1.44 + dy, -0.22), (0.07 + dx, 1.37 + dy, -0.34), (0.11 + dx, 1.31 + dy, -0.44)], [0.020, 0.048, 0.054, 0.040], 10, 6, flat=0.13), TEAM, 'team', 'swayS')
    # Half mask, a band of light for eyes, hair that needed a budget.
    cowl(m, black); f = Field(); f.add(E, (0, 1.600, 0.050), (0.076, 0.060, 0.068)); f.limb([(0, 1.660, 0.104), (0, 1.605, 0.118), (0, 1.560, 0.098)], [0.010, 0.016, 0.020], blend=0.03); f.cut(B, (0, 1.76, 0), (0.2, 0.095, 0.3), blend=0.006); [f.add(E, (s * 0.072, 1.635, 0.040), (0.018, 0.035, 0.040), blend=0.02) for s in S2]
    m.put(sculpt(f, (-0.12, 1.53, -0.03), (0.12, 1.69, 0.16), 0.0054, 1500), 0x2a2c34, 'polymer', 'head'); [m.put(bx((0.030, 0.0035, 0.006), (s * 0.034, 1.592 - 0.012 * i, 0.108 - 0.002 * i), rot=(0, s * 0.5, s * 0.10), bev=0.001), gold, 'metal', 'head') for s in S2 for i in range(3)]
    m.put(arc(0.104, 1.676, 1.12, 0.042, 0.0, slant=0.016, deep=1.04), 0x0b0c10, 'eye', 'head'); m.put(arc(0.111, 1.676, 0.98, 0.013, 0.0, slant=0.018, deep=1.04, depth=0.004), GLOW, 'teamglow', 'head')
    hair = H.strands(0x16171c, 0x4a4e5c, (60, 14, 60), 5, 0.6); pale = H.strands(0xe6e6ee, 0xffffff, (60, 14, 60), 5, 0.6)
    f = Field(); f.add(E, (0, 1.712, -0.016), (0.108, 0.108, 0.116)); f.cut(E, (0, 1.630, 0.10), (0.092, 0.105, 0.085), blend=0.010); f.cut(B, (0, 1.50, 0), (0.2, 0.105, 0.2), blend=0.012); f.push(lambda p: -0.007 * np.abs(noise(p, (40, 14, 40), 3))); m.put(sculpt(f, (-0.14, 1.58, -0.15), (0.14, 1.84, 0.12), 0.0060, 2000, 1), hair, 'hair', 'head')
    rng = np.random.default_rng(4)
    for i in range(34):
        a, e = rng.uniform(-math.pi, math.pi), rng.uniform(0.05, 1.25); d_ = np.array((math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e))); q = np.array((0, 1.712, -0.016)) + d_ * (0.092, 0.092, 0.100); front = d_[2] > 0.35
        n = 0.078 + 0.060 * rng.random(); tip = q + d_ * n * (0.62 if front else 1.0) + np.array((0.018 * math.sin(a), 0.028 + 0.025 * d_[1], -0.050)); m.put(cable([tuple(q), tuple((q + tip) / 2 + d_ * 0.016), tuple(tip)], [0.026, 0.021, 0.002], 7, 4, flat=0.62), pale if i % 9 == 4 else hair, 'hair', 'head')
    for x, y1, c in ((-0.062, 1.640, hair), (-0.028, 1.662, hair), (0.020, 1.650, pale), (0.052, 1.668, hair), (0.078, 1.630, hair)): m.put(cable([(x * 0.7, 1.800, 0.060), (x, 1.752, 0.112), (x * 1.16, y1, 0.120 - abs(x) * 0.45)], [0.020, 0.019, 0.002], 7, 5, flat=0.5), c, 'hair', 'head')
    K.gloves(m, black, 'leather', 0.98); m.put(cable([(-0.10, 1.20, -0.155), (0.12, 1.02, -0.165)], 0.0001, 4), black, 'leather', 'chest') if False else None
    return m


def playerone():
    """Rival: the Aimbot."""
    m = model('playerone', ('spinZ', 'chest', (0, 0.055, 0.155)), ('spinYB', 'upperL', (-0.045, 0.045, 0)), ('spinY', 'upperR', (0.045, 0.045, 0)))
    dark, mid, pale, copper, pcb = 0x202228, 0x3b3f49, 0xd9dce1, 0xb87340, 0x14301f
    athlete(m, 0x18191d, 'rubber', ribs=0.003)
    glow = lambda o, b_: m.put(o, GLOW, 'teamglow', b_)
    # Chest: a case with the side panel off. One fan for a heart.
    m.put(K.refine(hull([(s * x, y, z) for s in S2 for x, y, z in ((0.10, 1.435, 0.075), (0.175, 1.39, 0.050), (0.165, 1.20, 0.055), (0.085, 1.135, 0.090), (0.080, 1.395, 0.135), (0.130, 1.35, 0.118), (0.120, 1.22, 0.122), (0.060, 1.165, 0.128))], 0.010), 0.05), dark, 'polymer', 'chest')
    m.put(lat([(-0.02, 0.072), (0.022, 0.072), (0.026, 0.064), (0.020, 0.060), (-0.005, 0.060), (-0.005, 0)], (0, 1.295, 0.135), 'z', 40), mid, 'polymer', 'chest'); glow(lat([(0.004 * math.sin(q), 0.0655 + 0.004 * math.cos(q)) for q in np.linspace(0, math.tau, 9)[:-1]], (0, 1.295, 0.161), 'z', 40, closed=True), 'chest')
    m.put(lat([(0, 0.018), (0.012, 0.016), (0.016, 0)], (0, 1.295, 0.142), 'z', 18), pale, 'polymer', 'spinZ'); [m.put(L.place(bx((0.021, 0.042, 0.005), (0, 0.036, 0), rot=(0, 0.6, 0.25), bev=0.001), (0, 1.295, 0.149), (0, 0, math.tau * k / 7)), pale, 'polymer', 'spinZ') for k in range(7)]
    for s in S2:
        for i in range(4): m.put(bx((0.040, 0.007, 0.010), (s * 0.128, 1.355 - 0.020 * i, 0.108 - 0.002 * i), rot=(0, s * 0.45, s * 0.18), bev=0.002), pale if i == 0 else mid, 'metal', 'chest')
        glow(cable([(s * 0.095, 1.425, 0.098), (s * 0.158, 1.385, 0.078), (s * 0.150, 1.21, 0.088), (s * 0.075, 1.150, 0.121)], 0.0042, 6), 'chest')
        m.put(cable([(s * 0.05, 1.145, 0.10), (s * 0.095, 1.08, 0.088), (s * 0.085, 1.00, 0.092), (s * 0.115, 0.95, 0.085)], 0.0085, 8), copper, 'rubber', K.TRUNK); m.put(cable([(s * 0.03, 1.145, 0.105), (s * 0.055, 1.07, 0.100), (s * 0.05, 0.99, 0.100)], 0.0072, 8), 0x2a2c31, 'rubber', K.TRUNK)
    m.put(hull([(s * x, y, z) for s in S2 for x, y, z in ((0.050, 1.005, 0.095), (0.075, 0.955, 0.105), (0.022, 0.845, 0.100), (0.050, 1.0, 0.118), (0.070, 0.955, 0.126), (0.020, 0.855, 0.118))], 0.006), dark, 'polymer', 'hips'); glow(bx((0.060, 0.007, 0.005), (0, 0.955, 0.127), bev=0.001), 'hips'); belt(m, mid, 0.975, (0.140, 0.108), 0.038, finish='polymer')
    # The tower on the back: glass side, sticks of memory, a cooler.
    m.put(K.refine(hull([(s * x, y, z) for s in S2 for x, y, z in ((0.115, 1.41, -0.105), (0.115, 1.10, -0.105), (0.095, 1.42, -0.215), (0.095, 1.09, -0.205))], 0.012), 0.06), dark, 'steel', 'chest'); [m.put(lat([(0, 0.050), (0.008, 0.050), (0.010, 0.044), (0.004, 0.042), (0.004, 0)], (0, 1.325 - 0.125 * k, -0.212), 'z', 30, rot=(0, math.pi, 0)), mid, 'polymer', 'chest') for k in range(2)]; [glow(lat([(0.0035 * math.sin(q), 0.0465 + 0.0035 * math.cos(q)) for q in np.linspace(0, math.tau, 9)[:-1]], (0, 1.325 - 0.125 * k, -0.223), 'z', 32, closed=True), 'chest') for k in range(2)]
    [m.put(L.place(bx((0.012, 0.036, 0.004), (0, 0.024, 0), rot=(0, 0.6, 0), bev=0.001), (0, 1.325 - 0.125 * k, -0.219), (0, 0, math.tau * j / 7)), pale, 'polymer', 'chest') for k in range(2) for j in range(7)]; [glow(bx((0.010, 0.050, 0.014), (e * 0.108, 1.36 - 0.0 * e, -0.135 - 0.024 * j), bev=0.002), 'chest') for e in S2 for j in range(3)]
    for s, d in ((-1, 'L'), (1, 'R')):
        x, sp = s * 0.26, 'spinYB' if s < 0 else 'spinY'
        # A graphics card on each shoulder.
        o = K.refine(bx((0.150, 0.040, 0.185), (0, 0, 0), bev=0.010, seg=3), 0.05); L.place(o, (x + s * 0.030, 1.408, 0), (0, 0, -s * 0.34)); m.put(o, dark, 'polymer', f'upper{d}')
        for z in S2:
            c = np.array((x + s * 0.0365, 1.427, z * 0.046)); m.put(L.place(lat([(0, 0.040), (0.004, 0.040), (0.006, 0.036), (0.002, 0.034), (0.002, 0)], (0, 0, 0), 'y', 26), tuple(c), (0, 0, -s * 0.34)), mid, 'polymer', f'upper{d}'); m.put(L.place(L.ring('halo', (0, 0.006, 0), (0.038, 0.038), 0.003, 0.003, segments=28), tuple(c), (0, 0, -s * 0.34)), GLOW, 'teamglow', f'upper{d}'); [m.put(L.place(L.place(bx((0.024, 0.003, 0.011), (0.020, 0.006, 0), rot=(0.5, 0, 0), bev=0), (0, 0, 0), (0, math.tau * k / 7, 0)), tuple(c), (0, 0, -s * 0.34)), pale, 'polymer', f'upper{d}') for k in range(7)]
        m.put(L.place(bx((0.158, 0.006, 0.150), (0, -0.026, 0), bev=0.001), (x + s * 0.030, 1.408, 0), (0, 0, -s * 0.34)), pcb, 'polymer', f'upper{d}'); m.put(L.place(bx((0.010, 0.008, 0.10), (-s * 0.0 + s * 0.079, -0.026, 0), bev=0), (x + s * 0.030, 1.408, 0), (0, 0, -s * 0.34)), GOLD, 'metal', f'upper{d}')
        m.put(L.ring('band', (x, 1.225, 0), (0.0625, 0.0625), 0.060, 0.010, segments=26), TEAM, 'team', f'upper{d}')
        # Forearms: a keyboard on one, heat sinks on the other.
        tube_(m, [(1.0, 0.050), (0.99, 0.058), (0.90, 0.055), (0.845, 0.048), (0.840, 0.040)], x, dark, 'polymer', f'fore{d}', 20, 0.006)
        if s < 0: [m.put(bx((0.0085, 0.0165, 0.0165), (x - 0.060, 0.975 - 0.021 * i, -0.030 + 0.021 * j), rot=(0, 0, -0.03), bev=0.003), (pale, mid, pale, TEAM)[(i * 3 + j) % 4], 'polymer' if (i * 3 + j) % 4 != 3 else 'team', f'fore{d}') for i in range(6) for j in range(4)]
        else: [m.put(bx((0.030, 0.006, 0.072), (x + 0.058, 0.980 - 0.015 * i, 0.006), bev=0.001), pale, 'metal', f'fore{d}') for i in range(9)]; [m.put(tub((x + 0.062, 0.985, 0.006 + e * 0.022), (x + 0.062, 0.855, 0.006 + e * 0.022), 0.006, 8), copper, 'metal', f'fore{d}') for e in S2]
        # Legs: moulded plates, a mouse for a kneecap, light down the outside.
        hx = s * 0.13; m.put(L.curved_panel('cuisse', 0.155, 0.215, 0.016, 0.094, centre=(hx, 0.665, 0.108), taper=lambda v: 0.74 + 0.26 * v, bevel=0.006), dark, 'polymer', f'thigh{d}'); glow(cable([(hx + s * 0.078, 0.80, 0.02), (hx + s * 0.082, 0.66, 0.03), (hx + s * 0.066, 0.54, 0.03)], 0.0042, 6), f'thigh{d}')
        f = Field(); f.add(E, (hx, 0.435, 0.068), (0.042, 0.062, 0.040)); m.put(sculpt(f, (hx - 0.06, 0.36, 0.0), (hx + 0.06, 0.51, 0.12), 0.006, 500), pale, 'polymer', f'shin{d}'); m.put(bx((0.004, 0.050, 0.010), (hx, 0.462, 0.104), rot=(-0.35, 0, 0), bev=0.001), dark, 'rubber', f'shin{d}'); m.put(tub((hx - 0.004, 0.462, 0.107), (hx + 0.004, 0.462, 0.107), 0.009, 12), GLOW, 'teamglow', f'shin{d}')
        tube_(m, [(0.375, 0.058), (0.36, 0.070), (0.28, 0.072), (0.15, 0.055), (0.11, 0.060), (0.105, 0.05)], hx, dark, 'polymer', f'shin{d}', 22, -0.002); [glow(bx((0.044 - 0.005 * i, 0.005, 0.004), (hx, 0.31 - 0.030 * i, 0.0725 - 0.0035 * i), rot=(0.12, 0, 0), bev=0), f'shin{d}') for i in range(5)]
    H.shoes(m, dark, pale, mid, chunky=0.014, height=0.12)
    gorget(m, mid, 'polymer', 1.435, 1.552, 0.106, 0.082, z=-0.004, plates=3); m.put(L.ring('halo', (0, 1.556, -0.004), (0.084, 0.082), 0.004, 0.004, segments=36), GLOW, 'teamglow', 'chest')
    # The helmet: a soft black screen with a face on it, a boom, two fins.
    cowl(m, 0x18191d, 'rubber'); f = Field(); f.add(E, (0, 1.690, -0.004), (0.126, 0.128, 0.134)); f.add(B, (0, 1.640, 0.030), (0.078, 0.060, 0.070), 0.045, blend=0.03); f.cut(E, (0, 1.675, 0.140), (0.090, 0.078, 0.062), blend=0.006); f.cut(B, (0, 1.47, 0), (0.3, 0.095, 0.3), blend=0.010); m.put(sculpt(f, (-0.16, 1.54, -0.16), (0.16, 1.84, 0.16), 0.0062, 4400), pale, 'polymer', 'head')
    f = Field(); f.add(E, (0, 1.680, 0.030), (0.108, 0.094, 0.094)); f.cut(lambda p: p[..., 2] - 0.045, blend=0.003); m.put(sculpt(f, (-0.13, 1.57, 0.03), (0.13, 1.79, 0.14), 0.0056, 1500), 0x0a0c10, 'eye', 'head'); scr = H.on(m.parts[-1]['o'], 0.0012)
    for s in S2: m.put(cable([(s * x, y, scr(s * x, y)) for x, y in ((0.024, 1.683), (0.050, 1.706), (0.076, 1.690))], 0.0062, 7), GLOW, 'teamglow', 'head')
    m.put(cable([(x, 1.645 - 0.010 * (1 - (x / 0.030) ** 2), scr(x, 1.640)) for x in np.linspace(-0.030, 0.030, 5)], 0.0042, 7), GLOW, 'teamglow', 'head')
    for s in S2:
        m.put(lat([(-0.02, 0), (-0.02, 0.046), (0.010, 0.050), (0.022, 0.042), (0.022, 0)], (s * 0.122, 1.675, -0.004), 'x', 28, rot=(0, 0 if s > 0 else math.pi, 0)), dark, 'polymer', 'head'); m.put(L.ring('halo', (s * 0.146, 1.675, -0.004), (0.032, 0.032), 0.004, 0.005, axis='x', segments=28), GLOW, 'teamglow', 'head')
        m.put(pan([(0.02, 0.0), (0.045, 0.030), (-0.01, 0.120), (-0.105, 0.165), (-0.060, 0.085), (-0.050, 0.010)][::-1], 0.010, (s * 0.134, 1.690, -0.02), (0, 0, -s * 0.12), bev=0.003, plane='zy'), dark, 'polymer', 'head')
    m.put(cable([(-0.128, 1.655, 0.03), (-0.112, 1.600, 0.105), (-0.052, 1.580, 0.142)], 0.0042, 7), dark, 'polymer', 'head'); m.put(ball((-0.044, 1.579, 0.143), (0.013, 0.010, 0.010), 10), GLOW, 'teamglow', 'head')
    m.put(K.text('P1', 0.066, 0.006, (0, 1.468, -0.150), (0.30, math.pi, 0)), GLOW, 'teamglow', 'chest') if False else None
    K.gloves(m, mid, 'rubber', 1.02); return m


def speedrunner():
    """Rival: the Rubberbander."""
    m = model('speedrunner', ('swayS', 'head', (0, 0.10, -0.12)))
    white, black, steel, amber = 0xeceae5, 0x17181c, 0x9aa1a8, 0xf2a53a
    athlete(m, black, 'leather', waist=0.94, ribs=0.0025)
    glow = lambda o, b_: m.put(o, GLOW, 'teamglow', b_)
    # A racing shell over the ribs, cut away at the waist; the number on it is his time.
    f = Field(); f.add(E, (0, 1.295, 0.004), (0.180, 0.150, 0.134))
    for s in S2: f.add(E, (s * 0.068, 1.335, 0.076), (0.086, 0.062, 0.056), blend=0.03); f.cut(E, (s * 0.255, 1.345, 0), (0.090, 0.110, 0.12), blend=0.008)
    f.cut(lambda p: p[..., 1] - 1.175 - 0.42 * np.abs(p[..., 0]) * (p[..., 2] > -0.3), blend=0.005); f.cut(E, (0, 1.52, 0.0), (0.092, 0.10, 0.090), blend=0.010); m.put(sculpt(f, (-0.21, 1.14, -0.16), (0.21, 1.46, 0.17), 0.0062, 4200), white, 'paint', 'chest'); front = H.on(m.parts[-1]['o'], 0.001)
    for s in S2: m.put(cable([(s * x, y, front(s * x, y, 0.001)) for x, y in ((0.012, 1.215), (0.055, 1.248), (0.110, 1.300), (0.128, 1.375))], 0.0052, 7), GLOW, 'teamglow', 'chest')
    m.put(K.refine(pan([(-0.050, -0.022), (0.056, -0.022), (0.050, 0.022), (-0.056, 0.022)], 0.006, (0, 1.375, 0.148), (-0.42, 0, 0), bev=0.002), 0.04), TEAM, 'team', 'chest'); m.put(K.text('0:07', 0.034, 0.004, (0, 1.3745, 0.1525), (-0.42, 0, 0)), black, 'paint', 'chest')
    # Back: twin ducts and a spine that lights up as he goes.
    for s in S2: m.put(lat([(-0.15, 0.030), (-0.14, 0.036), (-0.02, 0.047), (0.09, 0.036), (0.13, 0.012), (0.135, 0)], (s * 0.070, 1.270, -0.150), 'y', 24, rot=(0.10, 0, s * 0.12)), white, 'paint', 'chest'); glow(lat([(-0.152, 0.029), (-0.140, 0)], (s * 0.070, 1.270, -0.150), 'y', 20, rot=(0.10, 0, s * 0.12)), 'chest'); m.put(lat([(0.0, 0.0475), (-0.018, 0.0475)], (s * 0.070, 1.270, -0.150), 'y', 24, rot=(0.10, 0, s * 0.12)), TEAM, 'team', 'chest')
    [glow(bx((0.022, 0.020, 0.010), (0, 1.41 - 0.036 * i, -0.128 + 0.0022 * i * i * 0.4), rot=(0.1, 0, 0), bev=0.003), 'chest' if i < 6 else 'torso') for i in range(9)]
    for s, d in ((-1, 'L'), (1, 'R')):
        x, hx = s * 0.26, s * 0.13
        # Fins: shoulder, elbow, calf. All of them swept back.
        blade = [(-0.080, -0.060), (0.045, -0.052), (0.072, 0.012), (0.022, 0.056), (-0.070, 0.052), (-0.185, 0.086), (-0.115, 0.0)]; m.put(pan(blade[::-1], 0.014, (x + s * 0.058, 1.372, 0), (0, 0, s * 0.20), bev=0.004, plane='zy'), white, 'paint', f'upper{d}'); m.put(pan([(a * 0.60 - 0.02, b * 0.42) for a, b in blade][::-1], 0.006, (x + s * 0.068, 1.375, 0), (0, 0, s * 0.20), bev=0.001, plane='zy'), TEAM, 'team', f'upper{d}')
        m.put(L.ring('band', (x, 1.215, 0), (0.0590, 0.0590), 0.062, 0.007, segments=26), TEAM, 'team', f'upper{d}')
        tube_(m, [(1.0, 0.056), (0.985, 0.063), (0.90, 0.058), (0.85, 0.051), (0.845, 0.043)], x, white, 'paint', f'fore{d}', 22, 0.004); m.put(pan([(0.0, 0.86), (0.0, 0.99), (-0.105, 1.110), (-0.045, 0.94)], 0.010, (x + s * 0.044, 0, -0.022), bev=0.003, plane='zy'), black, 'paint', f'fore{d}'); glow(cable([(x + s * 0.0640, 0.980, 0.004), (x + s * 0.0535, 0.862, 0.004)], 0.004, 6), f'fore{d}')
        m.put(L.curved_panel('cuisse', 0.150, 0.235, 0.012, 0.092, centre=(hx, 0.675, 0.110), taper=lambda v: 0.66 + 0.34 * v, bevel=0.005), white, 'paint', f'thigh{d}'); glow(cable([(hx + s * 0.080, 0.83, 0.0), (hx + s * 0.079, 0.68, 0.018), (hx + s * 0.060, 0.53, 0.020)], 0.0042, 6), f'thigh{d}')
        m.put(hull([(hx + e * a, y, z) for e in S2 for a, y, z in ((0.048, 0.375, 0.045), (0.054, 0.44, 0.052), (0.036, 0.515, 0.056), (0.012, 0.39, 0.100), (0.012, 0.47, 0.106))], 0.008), black, 'paint', f'shin{d}')
        tube_(m, [(0.375, 0.064), (0.36, 0.074), (0.28, 0.079), (0.15, 0.058), (0.095, 0.057), (0.09, 0.047)], hx, white, 'paint', f'shin{d}', 24, -0.006); m.put(pan([(-0.045, 0.17), (-0.050, 0.34), (-0.175, 0.435), (-0.105, 0.30), (-0.130, 0.250), (-0.085, 0.215)], 0.010, (hx, 0, -0.006), bev=0.003, plane='zy'), TEAM, 'team', f'shin{d}')
        # Shoes with a blade of light for a sole.
        f = Field(); f.add(E, (hx, 0.060, 0.045), (0.048, 0.044, 0.125)); f.add(E, (hx, 0.048, 0.125), (0.044, 0.030, 0.065), blend=0.03); f.add(R, (hx, 0.07, -0.020), (hx, 0.13, -0.014), 0.046, 0.047, blend=0.02); f.cut(B, (hx, -0.078, 0), (0.2, 0.10, 0.4), blend=0.003); m.put(sculpt(f, (hx - 0.07, 0.01, -0.11), (hx + 0.07, 0.18, 0.21), 0.0060, 900), black, 'leather', f'foot{d}'); m.put(bx((0.086, 0.012, 0.280), (hx, 0.017, 0.045), bev=0.004), GLOW, 'teamglow', f'foot{d}'); m.put(bx((0.092, 0.010, 0.290), (hx, 0.005, 0.045), bev=0.003), black, 'rubber', f'foot{d}')
    belt(m, white, 0.965, (0.134, 0.106), 0.030, finish='paint'); m.put(hull([(e * a, y, z) for e in S2 for a, y, z in ((0.055, 0.985, 0.090), (0.040, 0.90, 0.100), (0.010, 0.825, 0.090), (0.045, 0.98, 0.112), (0.034, 0.90, 0.118), (0.010, 0.835, 0.106))], 0.005), white, 'paint', 'hips')
    gorget(m, white, 'paint', 1.440, 1.545, 0.104, 0.076, z=-0.006); m.put(L.ring('halo', (0, 1.500, -0.006), (0.0935, 0.0915), 0.005, 0.004, segments=36), GLOW, 'teamglow', 'chest')
    # A helmet like a dropped knife, the clock running across the visor.
    cowl(m, black); f = Field(); f.add(E, (0, 1.685, -0.006), (0.112, 0.122, 0.128)); f.add(E, (0, 1.625, 0.055), (0.070, 0.056, 0.072), blend=0.04); f.limb([(0, 1.745, -0.04), (0, 1.750, -0.16), (0, 1.725, -0.285)], [0.090, 0.055, 0.008], blend=0.05); f.cut(E, (0, 1.690, 0.150), (0.094, 0.050, 0.070), blend=0.004); f.cut(B, (0, 1.475, 0), (0.3, 0.095, 0.3), blend=0.010)
    m.put(sculpt(f, (-0.15, 1.54, -0.32), (0.15, 1.83, 0.16), 0.0062, 4600), white, 'paint', 'head'); m.put(arc(0.106, 1.690, 1.20, 0.078, 0.004, slant=0.010, deep=1.08, depth=0.010), 0x08090c, 'eye', 'head')
    m.put(arc(0.1175, 1.725, 1.10, 0.0065, 0.004, slant=0.010, deep=1.08, depth=0.003), GLOW, 'teamglow', 'head')
    for i, ch in enumerate('00:07'): t = (i - 2) * 0.235; m.put(K.text(ch, 0.044, 0.003, (math.sin(t) * 0.1185, 1.688 + 0.010 * abs(t), 0.004 + math.cos(t) * 0.1185 * 1.08), (0, t, 0)), GLOW, 'teamglow', 'head')
    m.put(pan([(0.045, 1.800), (-0.05, 1.835), (-0.20, 1.830), (-0.300, 1.785), (-0.18, 1.770), (-0.04, 1.775)], 0.010, (0, 0, 0), bev=0.003, plane='zy'), black, 'paint', 'head'); [m.put(pan([(0.05, 1.665), (0.0, 1.690), (-0.16, 1.720), (-0.21, 1.705), (-0.10, 1.665), (0.0, 1.650)], 0.006, (s * 0.1115, 0, 0), (0, -s * 0.22, 0), bev=0.001, plane='zy'), TEAM, 'team', 'head') for s in S2]
    [m.put(bx((0.022, 0.005, 0.010), (0, 1.602 - 0.011 * i, 0.124 - 0.006 * i), bev=0.001), black, 'rubber', 'head') for i in range(3)]
    K.gloves(m, white, 'leather', 0.98); return m


# ================================================================== MILITARY

def vanguard():
    """Rival: the Admin."""
    m = model('vanguard', CAPE)
    steel, edge, dark, gold = 0x7f8993, 0xb4bcc4, 0x24272d, GOLD
    plate = P.worn(steel, 0x565d66, 0.55, 9, 4)
    athlete(m, dark, 'steel', ribs=0.003)
    # Breastplate with a keel, a gorget, a fauld of four lames.
    f = Field(); f.add(E, (0, 1.290, 0.004), (0.188, 0.168, 0.142)); f.add(E, (0, 1.130, 0.004), (0.142, 0.09, 0.112), blend=0.06)
    for s in S2: f.add(E, (s * 0.072, 1.335, 0.080), (0.088, 0.066, 0.058), blend=0.03); f.cut(E, (s * 0.268, 1.345, 0), (0.088, 0.115, 0.13), blend=0.008)
    f.push(lambda p: -0.014 * np.exp(-(p[..., 0] / 0.020) ** 2) * (p[..., 2] > 0)); f.cut(E, (0, 1.535, 0), (0.092, 0.10, 0.090), blend=0.008); f.cut(B, (0, 0.97, 0), (0.4, 0.105, 0.4), blend=0.004); m.put(sculpt(f, (-0.22, 1.06, -0.17), (0.22, 1.47, 0.18), 0.0064, 4800), plate, 'steel', 'chest'); front = H.on(m.parts[-1]['o'], 0.001)
    for s in S2: m.put(cable([(s * x, y, front(s * x, y, 0.002)) for x, y in ((0.010, 1.115), (0.060, 1.165), (0.118, 1.235), (0.140, 1.320))], 0.0065, 8), gold, 'metal', 'chest'); m.put(cable([(s * x, y, front(s * x, y, 0.002)) for x, y in ((0.012, 1.412), (0.060, 1.428), (0.100, 1.424))], 0.0055, 8), gold, 'metal', 'chest')
    star = [(math.sin(math.pi * k / 4) * (0.046 if k % 2 == 0 else 0.017), math.cos(math.pi * k / 4) * (0.060 if k % 4 == 0 else 0.040 if k % 2 == 0 else 0.017)) for k in range(8)]; m.put(pan(star[::-1], 0.010, (0, 1.315, front(0, 1.315) + 0.004), (-0.06, 0, 0), bev=0.002), GLOW, 'teamglow', 'chest')
    m.put(lat([(1.445, 0.108), (1.470, 0.094), (1.520, 0.082), (1.545, 0.086), (1.548, 0.078)], (0, 0, 0.0), 'y', 32, scale=(1, 0.98)), plate, 'steel', 'chest'); m.put(L.ring('hem', (0, 1.543, 0), (0.087, 0.085), 0.010, 0.005, segments=32), gold, 'metal', 'chest')
    for i in range(4): y, r_ = 1.055 - 0.040 * i, 0.138 + 0.010 * i; m.put(lat([(y + 0.028, r_ - 0.006), (y - 0.018, r_ + 0.007), (y - 0.022, r_ + 0.001)], (0, 0, 0), 'y', 40, scale=(1, 0.80)), steel if i % 2 else edge, 'steel', 'torso' if i < 2 else 'hips')
    # The team's tabard before and behind, tassets at the hips, a short cape.
    for z, rot, hem in ((0.128, -0.05, 0.50), (-0.122, 0.05, 0.52)):
        o = K.refine(pan([(-0.066, 0.965), (-0.088, hem + 0.06), (0.0, hem - 0.02), (0.088, hem + 0.06), (0.066, 0.965)][::1], 0.009, (0, 0, z), bev=0.002), 0.03); q = L.game_coords(o); t = np.clip((0.965 - q[:, 1]) / 0.45, 0, 1); q[:, 2] += (0.030 * t + 0.010 * np.sin(q[:, 0] * 38) * t) * (1 if z > 0 else -1); L.set_game_coords(o, q); m.put(o, TEAM, 'team', lambda p: (lambda t, r_: {'hips': 1 - t * 0.55, 'thighL': t * 0.55 * (1 - r_), 'thighR': t * 0.55 * r_})(K.smooth01(0.88, 0.60, p[:, 1]), K.smooth01(-0.07, 0.07, p[:, 0])))
        m.put(cable([(-0.088, hem + 0.06, z + (0.026 if z > 0 else -0.026)), (0, hem - 0.018, z + (0.032 if z > 0 else -0.032)), (0.088, hem + 0.06, z + (0.026 if z > 0 else -0.026))], 0.0055, 6, 1), gold, 'metal', 'hips') if False else None
    for s, d in ((-1, 'L'), (1, 'R')):
        for i in range(3): m.put(L.place(L.curved_panel('tasset', 0.150 - 0.008 * i, 0.070, 0.010, 0.12, cols=6, rows=1, bevel=0.004), (s * (0.152 + 0.010 * i), 0.895 - 0.052 * i, 0.030), (0.0, s * 1.05, 0)), steel if i % 2 else edge, 'steel', f'thigh{d}' if i else 'hips')
        pauldron(m, s, (plate, steel, edge), r=0.122, n=4, drop=0.045, trim=gold); m.put(L.ring('band', (s * 0.26, 1.165, 0), (0.0625, 0.0625), 0.050, 0.010, segments=26), TEAM, 'team', f'upper{d}')
    greaves(m, plate, gold); vambrace(m, plate, gold); belt(m, 0x3a271a, 0.965, (0.150, 0.120), 0.038, gold); cape(m, TEAM, 0x2a2c34, hem=0.56, finish='team', r1=0.225); [m.put(ball((s * 0.115, 1.435, 0.085), (0.020, 0.020, 0.012), 14), gold, 'metal', 'chest') for s in S2]
    # The helm: a wedge with a cross of light, a fin of steel over it.
    cowl(m, dark, 'steel'); f = Field(); f.add(E, (0, 1.690, -0.006), (0.116, 0.124, 0.132)); f.add(R, (0, 1.695, 0.070), (0, 1.590, 0.090), 0.066, 0.046, blend=0.04); f.push(lambda p: -0.010 * np.exp(-(p[..., 0] / 0.014) ** 2) * (p[..., 2] > -0.1)); f.cut(B, (0, 1.475, 0), (0.3, 0.090, 0.3), blend=0.006)
    f.cut(slot, [(-0.105, 1.708), (-0.012, 1.690), (0.012, 1.690), (0.105, 1.708)], 0.0098, 0.02, blend=0.003); f.cut(slot, [(0, 1.690), (0, 1.598)], 0.0072, 0.06, blend=0.003); m.put(sculpt(f, (-0.15, 1.54, -0.16), (0.15, 1.84, 0.18), 0.0058, 5600), plate, 'steel', 'head')
    f = Field(); f.add(E, (0, 1.690, -0.006), (0.108, 0.116, 0.124)); f.add(R, (0, 1.695, 0.070), (0, 1.590, 0.090), 0.058, 0.038, blend=0.04); f.cut(lambda p: p[..., 2] - 0.03, blend=0.002); m.put(sculpt(f, (-0.13, 1.55, 0.02), (0.13, 1.80, 0.16), 0.0075, 900), GLOW, 'teamglow', 'head')
    for s in S2:
        [m.put(ball((s * (0.030 + 0.012 * i), 1.622 - 0.013 * j, 0.126 - 0.010 * i - 0.002 * j), 0.0042, 6), 0x0d0e10, 'rubber', 'head') for i in range(3) for j in range(3)]; m.put(lat([(-0.004, 0), (-0.004, 0.024), (0.010, 0.022), (0.014, 0.010), (0.014, 0)], (s * 0.114, 1.692, 0.010), 'x', 18, rot=(0, 0 if s > 0 else math.pi, 0)), gold, 'metal', 'head')
        w = [(0.0, 0.0), (0.035, 0.030), (-0.03, 0.090), (-0.13, 0.150), (-0.10, 0.095), (-0.15, 0.090), (-0.09, 0.045), (-0.12, 0.030), (-0.05, -0.005)]; m.put(pan(w[::-1], 0.009, (s * 0.122, 1.700, -0.005), (0, 0, -s * 0.22), bev=0.002, plane='zy'), gold, 'metal', 'head')
    m.put(pan([(0.118, 1.760), (0.085, 1.832), (0.0, 1.868), (-0.11, 1.860), (-0.175, 1.800), (-0.135, 1.735), (-0.06, 1.795), (0.05, 1.795)], 0.013, (0, 0, 0), bev=0.004, plane='zy'), TEAM, 'team', 'head'); K.gloves(m, steel, 'steel', 1.06); return m


def ronin():
    """Rival: the B-Rusher."""
    m = model('ronin')
    lacq, black, cord, straw, iron, bone = 0xe6e0d2, 0x1c1c22, TEAM, 0xb8965a, 0x3a3c44, 0xf2eee4
    white = lambda p: mix(lacq, 0xbfb6a2, np.clip(0.2 + fbm(p, 13, 2, 3), 0, 1) * 0.6); dark = lambda p: mix(black, 0x34343e, np.clip(fbm(p, 12, 2, 5) + 0.2, 0, 1) * 0.7)
    P.trunk(m, 0x24242c, 1.0, (0.182, 0.170, 0.118), (0.150, 0.15, 0.108), seed=27, fold=0.005); arm = dict(r=(0.070, 0.066, 0.068, 0.046), seed=27, fold=0.007); K.sleeves(m, 0x24242c, **arm)
    # A cuirass of laced plates, white on the breast, black below; the cords are the team's.
    for i in range(6):
        y = 1.375 - i * 0.062; w = (0.166, 0.182, 0.186, 0.178, 0.166, 0.158)[i]; b_ = 'chest' if i < 3 else 'torso'
        m.put(L.ring('do', (0, y, 0), (w, w * 0.74), 0.060, 0.014, segments=44), white if i < 3 else dark, 'mask' if i < 3 else 'paint', b_)
        for k in range(26): t = math.tau * k / 26; m.put(bx((0.009, 0.050, 0.004), (math.sin(t) * (w + 0.0150), y - 0.026, math.cos(t) * (w * 0.74 + 0.0132)), rot=(0, math.atan2(math.sin(t) * 0.74, math.cos(t)), 0), bev=0), cord, 'team', b_)
    m.put(P.disc(0.056, 0.012, (0, 1.300, 0.152)), black, 'paint', 'chest'); m.put(lat([(0.005 * math.sin(q), 0.046 + 0.005 * math.cos(q)) for q in np.linspace(0, math.tau, 9)[:-1]], (0, 1.300, 0.160), 'z', 36, closed=True), GLOW, 'teamglow', 'chest'); [m.put(L.place(pan([(0, 0.006), (0.010, 0.020), (0, 0.036), (-0.010, 0.020)][::-1], 0.004, bev=0), (0, 1.300, 0.160), (0, 0, math.tau * k / 3)), GLOW, 'teamglow', 'chest') for k in range(3)]
    m.put(L.ring('obi', (0, 0.985, 0), (0.158, 0.124), 0.078, 0.014, segments=36), TEAM, 'team', 'hips'); m.put(cable([(-0.055, 0.98, 0.138), (0, 1.0, 0.158), (0.055, 0.98, 0.138)], 0.026, 9), TEAM, 'team', 'hips'); [m.put(cable([(s * 0.012, 0.98, 0.155), (s * 0.05, 0.88, 0.170), (s * 0.045, 0.74, 0.175)], [0.018, 0.028, 0.022], 9, flat=0.25), TEAM, 'team', 'hips') for s in S2]
    for k in range(7):
        t = math.tau * (k + 0.5) / 7
        for j in range(3):
            y, r_ = 0.905 - j * 0.052, 0.170 + 0.014 * j; b_ = 'thighL' if math.sin(t) < -0.35 and j > 0 else 'thighR' if math.sin(t) > 0.35 and j > 0 else 'hips'
            o = L.curved_panel('kusa', 0.128 + 0.008 * j, 0.056, 0.011, 0.19, cols=6, rows=1, bevel=0.003); L.place(o, (0, 0, 0), (0.12, 0, 0)); L.place(o, (math.sin(t) * r_, y, math.cos(t) * r_ * 0.84), (0, t, 0)); m.put(o, white if j == 0 else dark, 'mask' if j == 0 else 'paint', b_)
            for q in (-0.038, 0.0, 0.038): o = bx((0.008, 0.044, 0.004), (q, 0, 0.0115), bev=0); L.place(o, (0, 0, 0), (0.12, 0, 0)); L.place(o, (math.sin(t) * r_, y - 0.022, math.cos(t) * r_ * 0.84), (0, t, 0)); m.put(o, cord, 'team', b_)
    P.trousers(m, 0x2c2c36, 1.0, (0.104, 0.100, 0.086, 0.052), bottom=0.2, fold=0.010, seed=29)
    for s in S2:
        d, hx, x = side(s), s * 0.13, s * 0.26
        for k in range(5): t = (k - 2) * 0.42; m.put(L.place(bx((0.032, 0.255, 0.011), (0, 0, 0.070), bev=0.005), (hx, 0.255, -0.002), (0, t, 0)), white if k % 2 == 0 else dark, 'mask' if k % 2 == 0 else 'paint', f'shin{d}')
        for y in (0.17, 0.33): m.put(L.ring('tie', (hx, y, -0.002), (0.070, 0.072), 0.015, 0.011, segments=22), cord, 'team', f'shin{d}')
        f = Field(); f.add(E, (hx, 0.055, 0.05), (0.050, 0.045, 0.118)); f.add(R, (hx, 0.07, -0.02), (hx, 0.16, -0.015), 0.046, 0.049, blend=0.03); f.cut(B, (hx, -0.085, 0), (0.2, 0.1, 0.4)); m.put(sculpt(f, (hx - 0.08, 0.01, -0.1), (hx + 0.08, 0.2, 0.2), 0.0065, 700), black, 'cloth', f'foot{d}'); m.put(bx((0.110, 0.020, 0.285), (hx, 0.010, 0.05), bev=0.008), straw, 'wood', f'foot{d}'); m.put(cable([(hx - 0.05, 0.03, 0.03), (hx, 0.096, 0.11), (hx + 0.05, 0.03, 0.03)], 0.009, 7), cord, 'team', f'foot{d}')
        for j in range(5):
            o = L.curved_panel('sode', 0.205, 0.060, 0.013, 0.30, cols=8, rows=1, bevel=0.004); L.place(o, (0, 0, 0), (0.1, s * math.pi / 2, 0)); q = (x + s * (0.068 + 0.010 * j), 1.412 - 0.054 * j, 0.0); L.place(o, q); m.put(o, white if j < 2 else dark, 'mask' if j < 2 else 'paint', f'upper{d}'); [m.put(bx((0.004, 0.050, 0.009), (q[0] + s * 0.011, q[1] - 0.024, z), bev=0), cord, 'team', f'upper{d}') for z in (-0.070, -0.035, 0, 0.035, 0.070)]
        for k in range(4): t = (k - 1.5) * 0.5; m.put(L.place(bx((0.030, 0.17, 0.009), (0, 0, 0.056), bev=0.004), (x, 0.93, 0.005), (0, t + s * 0.9, 0)), dark, 'paint', f'fore{d}')
        H.cuff(m, 0.985, 0.063, cord, 0.014, 0.009, 'team', sides=(s,)); H.cuff(m, 0.872, 0.058, cord, 0.014, 0.009, 'team', sides=(s,))
    for i in range(3): m.put(lat([(1.445 + 0.036 * i, 0.112 - 0.011 * i), (1.447 + 0.036 * i, 0.121 - 0.011 * i), (1.483 + 0.036 * i, 0.107 - 0.011 * i), (1.484 + 0.036 * i, 0.098 - 0.011 * i)], (0, 0, 0), 'y', 32, scale=(1, 0.94)), dark if i % 2 else white, 'paint' if i % 2 else 'mask', 'chest'); [m.put(L.place(bx((0.007, 0.034, 0.004), (0, 0, 0), bev=0), (math.sin(t) * (0.117 - 0.011 * i), 1.464 + 0.036 * i, math.cos(t) * (0.117 - 0.011 * i) * 0.94), (0.0, t, 0)), cord, 'team', 'chest') for t in np.linspace(0, math.tau, 15)[:-1]]
    # The fox: a white mask, a long smile, eyes lit from behind.
    cowl(m, 0x1c1c22, 'cloth'); f = Field(); f.add(E, (0, 1.662, 0.050), (0.092, 0.100, 0.074)); f.limb([(0, 1.655, 0.090), (0, 1.622, 0.150), (0, 1.612, 0.172)], [0.052, 0.027, 0.018], blend=0.035)
    for s in S2: f.add(E, (s * 0.052, 1.640, 0.092), (0.034, 0.028, 0.030), blend=0.02); f.limb([(s * 0.052, 1.735, 0.060), (s * 0.072, 1.800, 0.048), (s * 0.080, 1.850, 0.035)], [0.034, 0.024, 0.005], blend=0.018); f.cut(slot, [(s * 0.024, 1.664), (s * 0.046, 1.678), (s * 0.072, 1.692)], 0.0088, 0.055, blend=0.003); f.cut(E, (s * 0.067, 1.795, 0.072), (0.012, 0.030, 0.016), blend=0.006)
    f.cut(B, (0, 1.66, -0.105), (0.2, 0.3, 0.10), blend=0.004); m.put(sculpt(f, (-0.13, 1.54, -0.02), (0.13, 1.87, 0.20), 0.0052, 5200), bone, 'mask', 'head'); fx = H.on(m.parts[-1]['o'], 0.0010)
    f = Field(); f.add(E, (0, 1.678, 0.044), (0.084, 0.034, 0.062)); m.put(sculpt(f, (-0.1, 1.62, -0.04), (0.1, 1.73, 0.12), 0.0075, 700), GLOW, 'teamglow', 'head')
    for s in S2:
        ln = lambda pts, r_, c=TEAM, fin='team': m.put(cable([(s * x, y, fx(s * x, y)) for x, y in pts], r_, 6, 4, flat=0.5), c, fin, 'head')
        ln(((0.030, 1.648), (0.052, 1.640), (0.074, 1.646)), [0.003, 0.0055, 0.002]); ln(((0.034, 1.632), (0.054, 1.622), (0.074, 1.628)), [0.003, 0.0050, 0.002]); ln(((0.020, 1.706), (0.045, 1.722), (0.066, 1.728)), [0.004, 0.0075, 0.002]); ln(((0.002, 1.598), (0.020, 1.594), (0.040, 1.604)), [0.0028, 0.0032, 0.001], black, 'paint'); m.put(cable([(s * 0.066, 1.775, 0.068), (s * 0.072, 1.812, 0.056)], [0.010, 0.004], 7, 3, flat=0.4), TEAM, 'team', 'head')
    m.put(ball((0, 1.620, 0.188), (0.0105, 0.0085, 0.0085), 12), black, 'polymer', 'head'); m.put(pan([(0, -0.020), (0.012, 0), (0, 0.026), (-0.012, 0)][::-1], 0.003, (0, 1.728, fx(0, 1.728) + 0.001), (-0.3, 0, 0), bev=0), TEAM, 'team', 'head')
    # A travelling hat pushed back, the weave showing, a cord under the chin; two swords' worth of scabbards.
    verts, faces, rings, seg = [], [], 9, 48
    for i in range(rings + 1):
        u = i / rings; r_, y = 0.012 + 0.262 * u, 0.112 * (1 - u) ** 1.12
        verts += [(math.sin(math.tau * j / seg) * r_, y + 0.004 * (j % 2) * u, math.cos(math.tau * j / seg) * r_) for j in range(seg)]
    n_ = len(verts); verts += [(x, y - 0.007, z) for x, y, z in verts]
    for i in range(rings):
        for j in range(seg): a, b = i * seg + j, i * seg + (j + 1) % seg; faces += [[a, a + seg, b + seg, b], [n_ + a, n_ + b, n_ + b + seg, n_ + a + seg]]
    for j in range(seg): a, b = rings * seg + j, rings * seg + (j + 1) % seg; faces.append([a, n_ + a, n_ + b, b])
    o = K.W.smooth(L.obj_from('kasa', verts, faces), 60); L.place(o, (0, 1.788, -0.050), (-0.30, 0, 0)); m.put(o, lambda p: mix(straw, 0x7a5c30, np.clip(np.abs(np.sin(np.arctan2(p[:, 0], p[:, 2] + 0.05) * 24)) * 0.7 + 0.3 * noise(p, 30, 3), 0, 1)), 'wood', 'head')
    m.put(L.place(L.ring('rim', (0, 0.0, 0), (0.2745, 0.2745), 0.010, 0.006, segments=52), (0, 1.788, -0.050), (-0.30, 0, 0)), black, 'paint', 'head'); [m.put(cable([(s * 0.10, 1.80, -0.03), (s * 0.103, 1.68, 0.030), (s * 0.070, 1.575, 0.062), (0, 1.555, 0.078)], 0.0055, 6), TEAM, 'team', 'head') for s in S2]; [m.put(cable([(s * 0.004, 1.555, 0.080), (s * 0.014, 1.515, 0.100), (s * 0.010, 1.475, 0.118)], [0.006, 0.008, 0.010], 7), TEAM, 'team', 'chest') for s in S2]
    for k, (y, n) in enumerate(((0.985, 0.50), (0.955, 0.34))): m.put(cable([(-0.178, y, 0.11), (-0.200, y - 0.02, -0.12), (-0.185, y - 0.10, -0.10 - n)], 0.016, 10, flat=0.7), black if k == 0 else iron, 'paint', 'hips'); m.put(L.ring('cap', (-0.198, y - 0.012, -0.05), (0.018, 0.018), 0.012, 0.006, axis='z', segments=16), GOLD, 'metal', 'hips')
    K.gloves(m, 0x24242c, 'leather'); return m


def lastrecruit():
    """Rival: the Recruit."""
    m = model('lastrecruit')
    drab, dark, brown, steel, rubber = 0x6b6a4e, 0x33342c, 0x5a402a, 0x6d747a, 0x24262a
    wool = P.grimy(drab, 0x4a3a28, 0.12, 0.7, 0.8, 6)
    P.trunk(m, drab, 1.0, (0.186, 0.172, 0.124), (0.164, 0.152, 0.120), fold=0.005, seed=9); arm = dict(r=(0.070, 0.064, 0.062, 0.050), seed=9); K.sleeves(m, drab, **arm); H.bands(m, 1.165, 1.255, TEAM, 'team', **arm); H.cuff(m, 0.875, 0.058, dark, 0.050, 0.008)
    # A greatcoat with its skirts buttoned back, armour bolted over it by hand.
    f = Field(); f.add(P.skirt(1.03, 0.40, 0.158, 0.212, (0.010, 0.085), 7, 0.014, 0.010, 1.24, rag=0.012, seed=4)); f.push(cloth(0.004, (8, 5, 8), 5)); m.put(sculpt(f, (-0.29, 0.35, -0.28), (0.29, 1.06, 0.28), 0.0082, 4800), wool, 'cloth', ['hips', 'thighL', 'thighR'])
    P.trousers(m, dark, 1.0, (0.086, 0.078, 0.066, 0.060), bottom=0.14, fold=0.006, seed=16)
    m.put(K.refine(hull([(s * x, y, z) for s in S2 for x, y, z in ((0.100, 1.425, 0.095), (0.150, 1.375, 0.090), (0.145, 1.165, 0.100), (0.090, 1.110, 0.112), (0.085, 1.395, 0.138), (0.115, 1.350, 0.138), (0.110, 1.180, 0.142), (0.070, 1.140, 0.142))], 0.010), 0.04), P.worn(steel, 0x5a3a26, 0.7, 11), 'steel', 'chest'); [m.put(ball((s * x, y, 0.143), (0.0085, 0.0085, 0.005), 8), 0x9aa1a6, 'metal', 'chest') for s in S2 for x, y in ((0.078, 1.375), (0.098, 1.270), (0.066, 1.155))]
    m.put(K.refine(pan([(-0.050, -0.060), (0.050, -0.060), (0.050, 0.060), (-0.050, 0.060)], 0.004, (0, 1.275, 0.147), bev=0.001), 0.03), TEAM, 'team', 'chest'); m.put(K.text('1', 0.105, 0.004, (0, 1.275, 0.151)), 0xeae6da, 'paint', 'chest')
    for i in range(3): y, r_ = 1.075 - 0.044 * i, 0.150 + 0.006 * i; m.put(L.curved_panel('lame', 0.225 + 0.012 * i, 0.050, 0.010, 0.17, centre=(0, y, 0.148 + 0.003 * i), rot=(0.05, 0, 0), bevel=0.004), P.worn(steel, 0x5a3a26, 0.7, 12, i), 'steel', 'torso')
    for s, d in ((-1, 'L'), (1, 'R')):
        pauldron(m, s, (P.worn(steel, 0x5a3a26, 0.7, 11), P.worn(0x5a6167, 0x5a3a26, 0.7, 12)), r=0.104, n=3, drop=0.044, y=1.398); [m.put(ball((s * 0.26 + s * 0.052, 1.425, z), (0.008, 0.008, 0.008), 8), 0x9aa1a6, 'metal', f'upper{d}') for z in (-0.05, 0.05)]
        hx = s * 0.13; tube_(m, [(0.115, 0.053), (0.20, 0.056), (0.33, 0.066), (0.41, 0.070), (0.42, 0.062)], hx, brown, 'leather', f'shin{d}', 22, -0.004); [m.put(L.ring('puttee', (hx, 0.15 + 0.040 * i, -0.004), (0.058 + 0.0022 * i, 0.058 + 0.0022 * i), 0.016, 0.005, segments=22, rot=(0.10, 0, 0.08)), dark, 'cloth', f'shin{d}') for i in range(6)]
    K.boots(m, 0x2c241d, height=0.15, length=0.30, width=0.056, toe=0.054); belt(m, brown, 0.985, (0.166, 0.130), 0.048, GOLD)
    for i in range(6): x = (-0.135, -0.095, -0.055, 0.055, 0.095, 0.135)[i]; m.put(bx((0.036, 0.060, 0.030), (x, 0.980, 0.140 - 0.9 * x * x * 1.6), rot=(0, x * 2.2, 0), bev=0.006), brown, 'leather', 'hips')
    m.put(L.strap('bandolier', [(0.125, 1.45, 0.050), (0.055, 1.36, 0.156), (-0.045, 1.22, 0.164), (-0.150, 1.06, 0.120)], 0.040, 0.010, None, (0, 0, 1)), brown, 'leather', ['chest', 'torso']); [m.put(tub((0.075 - 0.032 * i, 1.392 - 0.046 * i, 0.168), (0.060 - 0.032 * i, 1.366 - 0.046 * i, 0.171), 0.0072, 8), GOLD, 'metal', ['chest', 'torso']) for i in range(6)]
    # Pack, bedroll, a shovel that has seen things.
    m.put(bx((0.215, 0.190, 0.085), (0, 1.240, -0.165), bev=0.022, seg=3), P.grimy(0x5a583e, amount=0.4), 'cloth', 'chest'); m.put(cable([(-0.125, 1.375, -0.165), (0, 1.380, -0.172), (0.125, 1.375, -0.165)], 0.040, 14), 0x7a745a, 'cloth', 'chest'); [m.put(L.ring('strap', (s * 0.060, 1.377, -0.168), (0.044, 0.044), 0.016, 0.004, axis='x', segments=20), brown, 'leather', 'chest') for s in S2]; m.put(K.refine(bx((0.120, 0.075, 0.006), (0, 1.235, -0.210), bev=0.002), 0.04), TEAM, 'team', 'chest'); m.put(K.text('SURVIVES', 0.021, 0.003, (0, 1.235, -0.2142), (0, math.pi, 0)), 0xeae6da, 'paint', 'chest')
    m.put(tub((0.135, 1.03, -0.175), (0.105, 1.47, -0.178), 0.0125, 10), 0x7a5a38, 'wood', 'chest'); m.put(L.place(pan([(-0.045, 0.0), (0.045, 0.0), (0.050, 0.075), (0.030, 0.115), (0, 0.135), (-0.030, 0.115), (-0.050, 0.075)], 0.006, bev=0.002), (0.104, 1.462, -0.180), (0, 0, 0.07)), P.worn(steel, 0x5a3a26, 0.5, 12), 'steel', 'chest')
    # Collar up, the mask on: two lamps for eyes and a filter either side.
    m.put(lat([(1.435, 0.110), (1.475, 0.102), (1.545, 0.112), (1.550, 0.102)], (0, 0, -0.012), 'y', 30, scale=(1, 0.95)), drab, 'cloth', 'chest')
    f = Field(); f.add(E, (0, 1.660, 0.0), (0.100, 0.126, 0.112)); f.add(E, (0, 1.610, 0.072), (0.060, 0.056, 0.058), blend=0.03); f.add(R, (0, 1.56, -0.01), (0, 1.46, -0.012), 0.060, 0.070, blend=0.03); f.push(lambda p: 0.0022 * np.sin(p[..., 1] * 150) * (p[..., 2] < 0.02)); m.put(sculpt(f, (-0.13, 1.42, -0.14), (0.13, 1.80, 0.15), 0.0062, 2600), rubber, 'rubber', ['head', 'chest'])
    for s in S2:
        c, a = (s * 0.043, 1.682, 0.094), (-0.04, s * 0.36, 0); m.put(lat([(-0.010, 0.0), (-0.010, 0.040), (0.014, 0.041), (0.021, 0.036), (0.016, 0.030)], c, 'z', 30, rot=a), 0x8a7a50, 'metal', 'head'); m.put(lat([(0.008, 0.031), (0.016, 0.018), (0.018, 0)], c, 'z', 26, rot=a), GLOW, 'teamglow', 'head'); [m.put(L.place(L.place(ball((0, 0, 0), 0.0036, 6), (0.036 * math.cos(t), 0.036 * math.sin(t), 0.020)), c, a), 0xc0b48a, 'metal', 'head') for t in np.linspace(0, math.tau, 7)[:-1]]
        q, b = (s * 0.062, 1.592, 0.102), (0.30, s * 0.85, 0); m.put(lat([(-0.02, 0.022), (0.006, 0.024), (0.008, 0.034), (0.040, 0.034), (0.045, 0.029), (0.045, 0)], q, 'z', 26, rot=b), 0x4e5448, 'steel', 'head'); [m.put(L.place(L.place(bx((0.044, 0.004, 0.004), (0, 0.010 * (i - 1), 0.046), bev=0), (0, 0, 0)), q, b), 0x17181b, 'rubber', 'head') for i in range(3)]
        m.put(L.strap('strap', [(s * 0.080, 1.700, 0.070), (s * 0.106, 1.690, 0.0), (s * 0.074, 1.680, -0.090), (0, 1.678, -0.114)], 0.020, 0.005, None, (s, 0, 0.2)), brown, 'leather', 'head')
    m.put(lat([(0, 0.020), (0.016, 0.022), (0.022, 0.016), (0.022, 0)], (0, 1.600, 0.122), 'z', 20), 0x8a7a50, 'metal', 'head')
    o = lat([(0.010, 0.0), (0.004, 0.160), (0.0, 0.176), (-0.004, 0.172), (0.0, 0.168), (0.028, 0.138), (0.040, 0.128), (0.085, 0.120), (0.128, 0.090), (0.152, 0.045), (0.156, 0.0)], (0, 0, 0), 'y', 44, scale=(1, 1.10)); q = L.game_coords(o); w = np.clip((np.hypot(q[:, 0], q[:, 2]) - 0.128) / 0.05, 0, 1); q[:, 1] -= w * (0.030 * (q[:, 2] < 0) * np.abs(q[:, 2]) / 0.18 + 0.022 * np.abs(q[:, 0]) / 0.17); L.set_game_coords(o, q); L.place(o, (0, 1.712, -0.008), (-0.05, 0, 0.02)); m.put(outward(K.refine(o, 0.04)), P.worn(0x6a7060, 0x5a3a26, 0.6, 12), 'steel', 'head')
    m.put(L.place(L.ring('band', (0, 0.052, 0), (0.1295, 0.1420), 0.024, 0.004, segments=40), (0, 1.712, -0.008), (-0.05, 0, 0.02)), TEAM, 'team', 'head'); m.put(lat([(-0.022, 0.020), (0.012, 0.024), (0.018, 0.021), (0.014, 0.018)], (0, 1.775, 0.150), 'z', 22), 0x8a7a50, 'metal', 'head'); m.put(lat([(0.010, 0.0185), (0.016, 0)], (0, 1.775, 0.150), 'z', 20), 0xfff2c8, 'glow', 'head'); m.put(bx((0.070, 0.034, 0.006), (0.098, 1.775, 0.090), rot=(0, 0.85, 0), bev=0.001), 0xe8e2d0, 'cloth', 'head')
    K.gloves(m, brown, 'leather'); return m


def ace():
    """Rival: the Attack Drone."""
    m = model('ace')
    hide, fur, suit, orange, white, black, steel = 0x5a3a26, 0xd8c8a4, 0x5f6a58, 0xe07a2a, 0xeceae2, 0x1a1b1f, 0x8a9198
    P.trousers(m, suit, 1.0, (0.088, 0.080, 0.066, 0.062), bottom=0.13, fold=0.006, seed=33); P.trunk(m, suit, 1.0, (0.172, 0.166, 0.112), (0.150, 0.15, 0.108), fold=0.004, seed=33)
    # A flying jacket: shearling at the collar, cuffs and hem.
    f = Field(); f.add(E, (0, 1.262, 0), (0.196, 0.182, 0.142)); f.add(E, (0, 1.06, 0), (0.172, 0.13, 0.130), blend=0.07)
    for s in S2: f.add(E, (s * 0.165, 1.388, 0), (0.092, 0.068, 0.078), blend=0.05)
    f.push(cloth(0.0055, (9, 7, 9), 41)); f.cut(lambda p: np.where(p[..., 2] > 0, np.abs(p[..., 0]) - (0.022 + 0.060 * np.clip((p[..., 1] - 1.20) / 0.24, 0, 1)), 1.0), blend=0.004); f.cut(B, (0, 0.88, 0), (0.5, 0.10, 0.5), blend=0.008); m.put(sculpt(f, (-0.31, 0.96, -0.2), (0.31, 1.50, 0.2), 0.0072, 5400), lambda p: mix(hide, 0x7a5236, np.clip(fbm(p, 11, 3, 6) * 1.2, 0, 1) * 0.7), 'leather', K.TRUNK)
    arm = dict(r=(0.074, 0.068, 0.066, 0.056), seed=41, fold=0.005, wrist=0.875); K.sleeves(m, lambda p: mix(hide, 0x7a5236, np.clip(fbm(p, 11, 3, 6) * 1.2, 0, 1) * 0.7), finish='leather', **arm); H.bands(m, 1.165, 1.262, TEAM, 'team', **arm); fuzz = lambda p: -0.009 * np.abs(noise(p, 34, 3)) - 0.004 * np.abs(noise(p, 70, 5)); wool = lambda p: mix(fur, 0xa8946a, np.clip(noise(p, 30, 8), 0, 1) * 0.6)
    f = Field(); f.add(K.torus, (0, 1.480, -0.010), (0, 1, 0.24), 0.096, 0.036); [f.limb([(s * 0.082, 1.460, 0.060), (s * 0.090, 1.380, 0.118), (s * 0.058, 1.285, 0.140)], [0.030, 0.034, 0.012], blend=0.02) for s in S2]; f.push(fuzz); m.put(sculpt(f, (-0.17, 1.25, -0.16), (0.17, 1.55, 0.18), 0.0070, 3600, 1), wool, 'fur', 'chest')
    for s, d in ((-1, 'L'), (1, 'R')): f = Field(); f.add(K.torus, (s * 0.26, 0.882, 0.010), (0, 1, 0), 0.046, 0.022); f.push(fuzz); m.put(sculpt(f, (s * 0.26 - 0.085, 0.845, -0.075), (s * 0.26 + 0.085, 0.92, 0.095), 0.0066, 700, 1), wool, 'fur', f'fore{d}')
    m.put(L.ring('hem', (0, 0.990, 0), (0.166, 0.128), 0.036, 0.013, segments=40), wool, 'fur', 'torso')
    # Harness, a survival vest's worth of pull tabs, the patches.
    for s in S2:
        m.put(L.strap('harness', [(s * 0.105, 1.455, -0.080), (s * 0.120, 1.478, 0.0), (s * 0.118, 1.42, 0.110), (s * 0.090, 1.25, 0.158), (s * 0.075, 1.02, 0.142), (s * 0.095, 0.90, 0.110)], 0.034, 0.008, None, (0, 0, 1)), black, 'cloth', K.TRUNK); m.put(bx((0.044, 0.030, 0.014), (s * 0.094, 1.27, 0.165), rot=(-0.1, s * 0.3, 0), bev=0.004), steel, 'metal', 'chest'); d = side(s); hx = s * 0.13
        m.put(L.ring('leg', (hx, 0.79, 0.004), (0.096, 0.098), 0.028, 0.006, segments=26, rot=(0, 0, s * 0.22)), black, 'cloth', f'thigh{d}'); m.put(L.curved_panel('gsuit', 0.140, 0.205, 0.014, 0.090, centre=(hx, 0.655, 0.094), taper=lambda v: 0.76 + 0.24 * v, bevel=0.006), 0x4e5848, 'cloth', f'thigh{d}'); m.put(bx((0.095, 0.110, 0.005), (hx, 0.66, 0.106), bev=0.002), white, 'polymer', f'thigh{d}') if s < 0 else m.put(cable([(hx, 0.75, 0.105), (hx + 0.02, 0.66, 0.112), (hx, 0.57, 0.100)], 0.006, 7), orange, 'rubber', f'thigh{d}')
    m.put(bx((0.052, 0.042, 0.014), (0, 1.118, 0.156), bev=0.006), steel, 'metal', 'torso'); m.put(L.strap('cross', [(-0.085, 1.12, 0.150), (0, 1.118, 0.154), (0.085, 1.12, 0.150)], 0.030, 0.007, None, (0, 0, 1)), black, 'cloth', 'torso'); m.put(L.ring('tab', (-0.112, 1.150, 0.158), (0.016, 0.024), 0.006, 0.006, axis='z', segments=18), orange, 'polymer', 'chest'); m.put(P.disc(0.034, 0.005, (0.128, 1.325, 0.128), (0, 0.62, 0)), TEAM, 'team', 'chest'); m.put(L.place(pan([(-0.022, 0.010), (0, -0.018), (0.022, 0.010), (0, 0.002)][::1], 0.004, bev=0), (0.1305, 1.325, 0.131), (0, 0.62, 0)), white, 'cloth', 'chest')
    # Folded wings on the back, an engine under each.
    m.put(K.refine(hull([(s * x, y, z) for s in S2 for x, y, z in ((0.080, 1.41, -0.125), (0.100, 1.16, -0.125), (0.060, 1.40, -0.190), (0.075, 1.18, -0.195))], 0.012), 0.05), steel, 'steel', 'chest')
    for s in S2:
        w = [(0.03, 1.425), (0.105, 1.455), (0.170, 1.425), (0.205, 1.30), (0.200, 1.02), (0.165, 0.90), (0.135, 1.08), (0.085, 1.20), (0.03, 1.24)]; m.put(K.refine(pan([(s * a, b) for a, b in w][::-s], 0.012, (0, 0, -0.205), (0, s * 0.10, 0), bev=0.004), 0.05), lambda p: np.where((p[:, 1] < 1.10)[:, None], K.rgb(0xf2f2f2), K.rgb(0xd8d8d8)), 'teamlight', 'chest'); m.put(pan([(s * a, b) for a, b in ((0.168, 0.975), (0.198, 1.00), (0.200, 1.045), (0.150, 1.02))][::-s], 0.014, (0, 0, -0.205), (0, s * 0.10, 0), bev=0.002), black, 'paint', 'chest')
        c = (s * 0.075, 1.20, -0.235); m.put(lat([(-0.10, 0.030), (-0.09, 0.036), (0.02, 0.042), (0.09, 0.038), (0.10, 0.030), (0.06, 0.026)], c, 'y', 24), white, 'paint', 'chest'); m.put(lat([(-0.102, 0.029), (-0.090, 0)], c, 'y', 20), GLOW, 'teamglow', 'chest'); m.put(lat([(0.030, 0.0425), (0.012, 0.0425)], c, 'y', 24), TEAM, 'team', 'chest')
    K.boots(m, 0x2a211b, height=0.18, length=0.295, width=0.054); [m.put(L.ring('strap', (s * 0.13, y, -0.006), (0.060, 0.062), 0.016, 0.005, segments=22), black, 'leather', f'shin{side(s)}') for s in S2 for y in (0.13, 0.175)]; belt(m, black, 0.945, (0.156, 0.118), 0.034, steel, 'cloth')
    # The helmet: shark's teeth, a visor down, the oxygen mask and its hose.
    cowl(m, black, 'rubber'); f = Field(); f.add(E, (0, 1.692, -0.010), (0.128, 0.130, 0.140)); [f.add(E, (s * 0.098, 1.645, -0.010), (0.040, 0.062, 0.062), blend=0.03) for s in S2]; f.cut(E, (0, 1.640, 0.125), (0.088, 0.110, 0.080), blend=0.008); f.cut(B, (0, 1.480, 0), (0.3, 0.095, 0.3), blend=0.010); m.put(sculpt(f, (-0.17, 1.55, -0.17), (0.17, 1.84, 0.15), 0.0062, 4200), white, 'paint', 'head')
    f = Field(); f.add(E, (0, 1.705, 0.002), (0.132, 0.092, 0.142)); f.cut(lambda p: p[..., 2] - 0.012, blend=0.004); f.cut(lambda p: p[..., 1] - 1.655 - 0.10 * np.abs(p[..., 0]) , blend=0.004); f.cut(lambda p: 1.765 - p[..., 1], blend=0.004); m.put(sculpt(f, (-0.15, 1.64, 0.0), (0.15, 1.78, 0.16), 0.0056, 2200), 0x9a9a9a, 'teamglow', 'head'); m.put(arc(0.1325, 1.766, 1.42, 0.016, 0.004, deep=1.05, depth=0.008), black, 'polymer', 'head'); m.put(bx((0.026, 0.020, 0.020), (0, 1.786, 0.126), bev=0.005), black, 'polymer', 'head')
    f = Field(); f.add(E, (0, 1.608, 0.082), (0.054, 0.052, 0.058)); f.add(R, (0, 1.60, 0.12), (0, 1.580, 0.150), 0.026, 0.024, blend=0.02); m.put(sculpt(f, (-0.08, 1.54, 0.01), (0.08, 1.67, 0.19), 0.0058, 1200), 0x3a4038, 'rubber', 'head'); m.put(lat([(0, 0.024), (0.012, 0.024), (0.014, 0.018), (0.014, 0)], (0, 1.580, 0.166), 'z', 20, rot=(0.35, 0, 0)), steel, 'metal', 'head')
    hose = [(0, 1.560, 0.160), (-0.030, 1.480, 0.190), (-0.075, 1.38, 0.182), (-0.105, 1.26, 0.172)]; m.put(cable(hose, 0.0155, 10, 8), 0x2a2c30, 'rubber', ['head', 'chest']); path = K.catmull(hose, 8); [m.put(L.ring('rib', tuple(q), (0.0165, 0.0165), 0.005, 0.003, segments=14, rot=(0.25, 0, 0)), 0x4a4e54, 'rubber', ['head', 'chest']) for q in path[2:-1:2]]
    for s in S2:
        # Teeth along the jaw of the helmet, an eye above them.
        for i in range(6): t = 0.72 + 0.185 * i; r_ = 0.131; q = lambda dt, y: (s * math.sin(t + dt) * r_ * 1.03, y, -0.010 + math.cos(t + dt) * r_ * 1.10); y0 = 1.648 - 0.006 * i; m.put(hull([q(-0.085, y0 + 0.016), q(0.085, y0 + 0.016), q(0.0, y0 - 0.020), tuple(np.array(q(-0.085, y0 + 0.016)) * (0.955, 1, 0.955)), tuple(np.array(q(0.085, y0 + 0.016)) * (0.955, 1, 0.955)), tuple(np.array(q(0, y0 - 0.020)) * (0.955, 1, 0.955))], 0.0008, 1), black if False else 0xfaf8f0, 'mask', 'head')
        m.put(cable([(s * math.sin(t) * 0.1345, 1.668 - 0.012 * (t - 0.6), -0.010 + math.cos(t) * 0.1445) for t in np.linspace(0.62, 1.78, 8)], [0.004, 0.008, 0.009, 0.009, 0.009, 0.008, 0.006, 0.002], 7, 3), 0xb3202a, 'paint', 'head')
        m.put(lat([(-0.006, 0), (-0.006, 0.036), (0.010, 0.034), (0.016, 0.022), (0.016, 0)], (s * 0.132, 1.640, -0.014), 'x', 24, rot=(0, 0 if s > 0 else math.pi, 0)), 0x3a4038, 'polymer', 'head'); m.put(L.place(pan([(-0.030, -0.006), (0.026, -0.012), (0.030, 0.004), (-0.016, 0.014)][::-1], 0.003, bev=0), (s * 0.124, 1.742, 0.030), (0, s * 1.22, 0)), black, 'paint', 'head')
    m.put(pan([(0.10, 1.800), (0.03, 1.845), (-0.08, 1.842), (-0.13, 1.790), (-0.05, 1.810), (0.03, 1.810)], 0.050, (0, 0, 0), bev=0.006, plane='zy'), TEAM, 'team', 'head'); K.gloves(m, hide, 'leather'); return m


# ================================================================== HORROR

def hunter():
    """Rival: the Medic."""
    m = model('hunter', CAPE, ('swayH', 'hips', (-0.175, 0.06, 0.06)))
    black, coat_, brown, silver, bone = 0x1c1d22, 0x3a322c, 0x5a3c26, 0xaeb6be, 0xd8ccb0
    oil = lambda p: mix(coat_, 0x5e5044, np.clip(fbm(p, 10, 3, 6) * 1.2 + 0.1, 0, 1) * 0.6)
    athlete(m, black, ribs=0.0)
    f = Field(); f.add(E, (0, 1.270, 0), (0.186, 0.174, 0.134)); f.add(E, (0, 1.07, 0), (0.148, 0.14, 0.114), blend=0.07)
    for s in S2: f.add(E, (s * 0.155, 1.380, 0), (0.080, 0.056, 0.066), blend=0.05)
    f.push(cloth(0.004, (8, 6, 8), 21)); f.cut(lambda p: np.where(p[..., 2] > 0, np.abs(p[..., 0]) - (0.030 + 0.048 * np.clip((p[..., 1] - 1.16) / 0.26, 0, 1)), 1.0), blend=0.004); f.cut(B, (0, 0.88, 0), (0.5, 0.10, 0.5), blend=0.006); m.put(sculpt(f, (-0.30, 0.96, -0.19), (0.30, 1.50, 0.19), 0.0072, 4800), oil, 'leather', K.TRUNK)
    for k, (c, fin, dr) in enumerate(((oil, 'leather', 0.0), (TEAM, 'team', -0.021))): f = Field(); f.add(P.skirt(1.04, 0.24, 0.154 + dr, 0.236 + dr, (0.045, 0.150), 7, 0.015, 0.0092, 1.14, rag=0.020, seed=4)); f.cut(lambda p: np.where(p[..., 2] < 0, np.abs(p[..., 0]) - 0.006 - 0.045 * np.clip((0.85 - p[..., 1]) / 0.6, 0, 1), 1.0), blend=0.003); m.put(sculpt(f, (-0.31, 0.18, -0.30), (0.31, 1.07, 0.30), 0.0082, 4600 if k == 0 else 2200), c, fin, ['hips', 'thighL', 'thighR'])
    arm = dict(r=(0.063, 0.060, 0.061, 0.056), seed=21, fold=0.005); K.sleeves(m, oil, finish='leather', **arm); H.bands(m, 1.150, 1.215, TEAM, 'team', **arm)
    # A shoulder cape cut on the bias, a cravat, straps of stakes and silver.
    f = Field()
    def short(p): t = np.clip((1.485 - p[..., 1]) / 0.30, 0, 1); ang = np.arctan2(p[..., 0], p[..., 2]); r_ = 0.098 + 0.272 * np.sqrt(t) + 0.008 * t * np.sin(ang * 9); return np.maximum(np.maximum(np.abs(np.hypot(p[..., 0] * 0.90, p[..., 2] * 1.30) - r_) - 0.0095, p[..., 1] - 1.49), 1.215 + 0.045 * np.sin(ang * 1.0 + 0.7) + 0.015 * np.abs(np.sin(ang * 6)) - p[..., 1]) * 0.75
    f.add(short); f.cut(lambda p: np.where(p[..., 2] > 0, np.abs(p[..., 0]) - 0.045 - 0.35 * np.clip(1.44 - p[..., 1], 0, 1), 1.0), blend=0.004); f.push(cloth(0.004, (9, 5, 9), 8)); m.put(sculpt(f, (-0.42, 1.12, -0.31), (0.42, 1.51, 0.31), 0.0078, 4600), P.worn(0x2a2624, 0x5a4a3a, 0.5, 9), 'leather', ['chest', 'upperL', 'upperR'])
    f = Field(); f.add(K.torus, (0, 1.485, 0.002), (0, 1, 0.14), 0.074, 0.026); f.add(E, (0, 1.400, 0.118), (0.040, 0.066, 0.020), blend=0.03); f.push(cloth(0.0045, 14, 6)); m.put(sculpt(f, (-0.12, 1.30, -0.12), (0.12, 1.54, 0.16), 0.0064, 1700), TEAM, 'team', 'chest'); m.put(ball((0, 1.448, 0.128), (0.015, 0.015, 0.010), 12), silver, 'metal', 'chest')
    m.put(L.strap('bandolier', [(-0.115, 1.42, 0.110), (-0.045, 1.28, 0.150), (0.055, 1.12, 0.138), (0.130, 0.99, 0.090)], 0.044, 0.010, None, (0, 0, 1)), brown, 'leather', ['chest', 'torso'])
    for i in range(6): t = i / 5; x, y = -0.082 + 0.178 * t, 1.355 - 0.310 * t; z = 0.160 - 2.0 * (x - 0.0) ** 2; m.put(lat([(-0.036, 0.0), (-0.020, 0.0075), (0.026, 0.0085), (0.030, 0.0)], (x, y, z), 'y', 9, rot=(0.0, 0, 0.62)), silver if i % 2 else 0x8a6a44, 'metal' if i % 2 else 'wood', ['chest', 'torso'])
    belt(m, brown, 0.985, (0.152, 0.122), 0.046, silver); m.put(L.ring('belt2', (0, 0.940, 0), (0.162, 0.128), 0.026, 0.010, segments=36, rot=(0, 0, 0.18)), brown, 'leather', 'hips'); [m.put(bx((0.050, 0.065, 0.034), (s * 0.150, 0.955, 0.055), rot=(0, s * 0.9, 0), bev=0.008), brown, 'leather', 'hips') for s in S2]
    # The lantern: what he hunts by.
    lan = lambda o, c, fi='metal': m.put(o, c, fi, 'swayH'); c0 = np.array((-0.195, 0.760, 0.075)); lan(cable([tuple(c0 + (0.018, 0.155, -0.012)), tuple(c0 + (0, 0.110, 0))], 0.004, 6), silver); lan(L.ring('loop', tuple(c0 + (0, 0.100, 0)), (0.016, 0.016), 0.006, 0.005, axis='z', segments=16), silver); lan(lat([(0.045, 0.046), (0.054, 0.046), (0.078, 0.018), (0.088, 0)], tuple(c0), 'y', 8), 0x4a4e54, 'steel'); lan(lat([(-0.062, 0), (-0.062, 0.042), (-0.050, 0.046), (-0.046, 0)], tuple(c0), 'y', 8), 0x4a4e54, 'steel'); lan(lat([(-0.046, 0.028), (-0.015, 0.035), (0.020, 0.033), (0.045, 0.024)], tuple(c0), 'y', 14), GLOW, 'teamglow'); [lan(tub(tuple(c0 + (math.cos(t) * 0.041, -0.050, math.sin(t) * 0.041)), tuple(c0 + (math.cos(t) * 0.041, 0.048, math.sin(t) * 0.041)), 0.0034, 6), 0x4a4e54, 'steel') for t in np.linspace(0, math.tau, 7)[:-1]]
    for s, d in ((-1, 'L'), (1, 'R')):
        hx, x = s * 0.13, s * 0.26; tube_(m, [(0.095, 0.052), (0.20, 0.055), (0.33, 0.066), (0.455, 0.073), (0.470, 0.082), (0.474, 0.072)], hx, black, 'leather', f'shin{d}', 24, -0.004); [m.put(L.ring('strap', (hx, y, -0.004), (r_, r_), 0.017, 0.006, segments=24), brown, 'leather', f'shin{d}') for y, r_ in ((0.19, 0.058), (0.28, 0.066), (0.37, 0.071))]; [m.put(bx((0.018, 0.022, 0.008), (hx + s * 0.030, y, r_ + 0.004 - 0.008), rot=(0, s * 0.45, 0), bev=0.003), silver, 'metal', f'shin{d}') for y, r_ in ((0.19, 0.058), (0.28, 0.066), (0.37, 0.071))]
        tube_(m, [(1.0, 0.060), (0.985, 0.066), (0.90, 0.057), (0.845, 0.052), (0.84, 0.044)], x, silver if s < 0 else brown, 'steel' if s < 0 else 'leather', f'fore{d}', 24, 0.006); [m.put(L.ring('hem', (x, y, 0.006), (r_, r_), 0.010, 0.005, segments=24), 0x4a4e54, 'steel', f'fore{d}') for y, r_ in ((0.985, 0.0675), (0.930, 0.0615), (0.850, 0.0545))]
    K.boots(m, black, height=0.14, length=0.295, width=0.050, toe=0.042)
    # Silver over the mouth, a line of light under the brim, and the hat.
    cowl(m, black); f = Field(); f.add(E, (0, 1.602, 0.046), (0.080, 0.064, 0.070)); f.limb([(0, 1.668, 0.102), (0, 1.610, 0.122), (0, 1.556, 0.098)], [0.009, 0.013, 0.019], blend=0.032); f.cut(B, (0, 1.765, 0), (0.2, 0.095, 0.3), blend=0.006); [f.add(E, (s * 0.068, 1.632, 0.050), (0.022, 0.034, 0.040), blend=0.02) for s in S2]; m.put(sculpt(f, (-0.12, 1.53, -0.03), (0.12, 1.69, 0.17), 0.0054, 1700), P.worn(silver, 0x5a5e66, 0.6, 14), 'steel', 'head'); [m.put(tub((s * (0.018 + 0.014 * i), 1.612, 0.1235 - 0.0058 * i), (s * (0.016 + 0.013 * i), 1.578, 0.1165 - 0.0055 * i), 0.0036, 6), 0x15161a, 'rubber', 'head') for s in S2 for i in range(3)]
    for s in S2: m.put(cable([(s * 0.018, 1.678, 0.1035), (s * 0.044, 1.688, 0.0965), (s * 0.068, 1.692, 0.0790)], [0.0030, 0.0075, 0.0022], 7, 5), GLOW, 'teamglow', 'head')
    f = Field(); f.add(E, (0, 1.700, -0.030), (0.108, 0.105, 0.112)); f.limb([(0, 1.62, -0.105), (0.01, 1.52, -0.140), (0, 1.40, -0.150)], [0.050, 0.036, 0.008], blend=0.03); f.cut(E, (0, 1.640, 0.085), (0.096, 0.115, 0.085), blend=0.010); f.push(lambda p: -0.007 * np.abs(noise(p, (50, 12, 50), 3))); m.put(sculpt(f, (-0.14, 1.38, -0.19), (0.14, 1.80, 0.08), 0.0062, 2200, 1), H.strands(0xb8b4ac, 0xf0eee8, (60, 12, 60), 5, 0.8), 'hair', 'head')
    o = lat([(0.0, 0.232), (0.008, 0.234), (0.014, 0.226), (0.016, 0.130), (0.040, 0.118), (0.095, 0.108), (0.118, 0.088), (0.122, 0.0)], (0, 0, 0), 'y', 60, scale=(1, 1.02)); q = L.game_coords(o); r_ = np.hypot(q[:, 0], q[:, 2]); a = np.arctan2(q[:, 0], q[:, 2]); up = np.clip((r_ - 0.132) / 0.10, 0, 1) * (q[:, 1] < 0.03); tri = np.clip(-np.cos(3 * a), -0.35, 1.0); q[:, 1] += up ** 1.3 * (0.095 * np.clip(tri, 0, 1) - 0.018 * np.clip(-tri, 0, 1)); k = 1 - up * 0.42 * np.clip(tri, 0, 1); q[:, 0] *= k; q[:, 2] *= k; L.set_game_coords(o, q); L.place(o, (0, 1.728, -0.008), (0.03, 0, 0.05)); m.put(outward(K.refine(o, 0.035)), P.worn(0x2a2624, 0x5e5044, 0.6, 10), 'leather', 'head')
    m.put(L.place(L.ring('band', (0, 0.030, 0), (0.1235, 0.1255), 0.022, 0.005, segments=40), (0, 1.728, -0.008), (0.03, 0, 0.05)), TEAM, 'team', 'head'); m.put(cable([(0.10, 1.765, 0.055), (0.155, 1.840, -0.01), (0.185, 1.880, -0.12), (0.170, 1.860, -0.22)], [0.008, 0.028, 0.032, 0.004], 9, 6, flat=0.22), TEAM, 'team', 'head'); K.gloves(m, black, 'leather'); return m


def respawned():
    """Rival: the Juggernaut."""
    m = model('respawned', CAPE, ('jaw', 'head', (0, 0.055, 0.015)), ('swayF', 'chest', (0, 0.0, 0.0)))
    bone, old, iron, black, rag = 0xe4dcc4, 0x9a8a68, 0x4a5058, 0x17181c, 0x2a2a30
    osso = lambda p: mix(bone, old, np.clip(0.15 + fbm(p, 15, 3, 4) * 1.1, 0, 1) * 0.8); rust = P.worn(iron, 0x6b4630, 0.6, 11, 5); glow = lambda o, b_: m.put(o, GLOW, 'teamglow', b_)
    # A ribcage with something still burning in it.
    f = Field(); f.add(E, (0, 1.265, 0.006), (0.128, 0.132, 0.090)); f.push(lambda p: -0.012 * fbm(p, 11, 3, 5)); m.put(sculpt(f, (-0.16, 1.10, -0.12), (0.16, 1.43, 0.13), 0.0085, 1500), GLOW, 'teamglow', 'chest')
    for i in range(7): x = (i - 3) * 0.034; m.put(cable([(x, 1.245, 0.095 - abs(x) * 0.25), (x * 1.15 + 0.008 * (-1) ** i, 1.345, 0.118 - abs(x) * 0.3), (x * 0.9, 1.425 + 0.030 * (i % 3), 0.105 - abs(x) * 0.2)], [0.020, 0.016, 0.001], 7, 5), GLOW, 'teamglow', 'swayF')
    for i in range(7):
        y, w, dp = 1.402 - 0.041 * i, (0.120, 0.150, 0.166, 0.170, 0.164, 0.148, 0.122)[i], (0.082, 0.106, 0.116, 0.120, 0.116, 0.104, 0.080)[i]
        for s in S2:
            end = 0.10 if i < 5 else 0.55; m.put(cable([(s * math.sin(t) * w, y + 0.022 * math.cos(t) * -1 - 0.012 * (1 - abs(math.cos(t))), math.cos(t) * dp - 0.004) for t in np.linspace(math.pi * 0.97, end, 9)], [0.0085, 0.0115, 0.0125, 0.0125, 0.0125, 0.0120, 0.0110, 0.0100, 0.0080], 8, 3, flat=1.25), osso, 'bone', 'chest')
    for i in range(12): y = 1.43 - 0.043 * i; m.put(L.place(hull([(e * a, b, z) for e in S2 for a, b, z in ((0.020, 0.014, 0.012), (0.020, -0.014, 0.012), (0.026, 0.010, -0.014), (0.012, -0.010, -0.034))], 0.005), (0, y, -0.090 + 0.045 * K.smooth01(1.25, 1.0, y))), osso, 'bone', 'chest' if i < 6 else 'torso' if i < 10 else 'hips')
    f = Field(); f.add(R, (0, 1.40, 0.098), (0, 1.235, 0.118), 0.021, 0.015); f.add(E, (0, 1.408, 0.094), (0.030, 0.020, 0.012), blend=0.012); m.put(sculpt(f, (-0.05, 1.20, 0.06), (0.05, 1.44, 0.15), 0.006, 500), osso, 'bone', 'chest')
    f = Field()
    for s in S2: f.add(E, (s * 0.085, 0.925, -0.012), (0.066, 0.072, 0.050), blend=0.02); f.cut(E, (s * 0.070, 0.905, 0.055), (0.042, 0.046, 0.055), blend=0.012); f.limb([(s * 0.035, 0.865, 0.040), (s * 0.085, 0.850, 0.010)], [0.017, 0.022], blend=0.015)
    f.add(E, (0, 0.945, -0.060), (0.042, 0.055, 0.024), blend=0.02); m.put(sculpt(f, (-0.18, 0.81, -0.12), (0.18, 1.02, 0.09), 0.0066, 1700), osso, 'bone', 'hips')
    for s, d in ((-1, 'L'), (1, 'R')):
        x, hx = s * 0.26, s * 0.13; m.put(cable([(s * 0.020, 1.430, 0.080), (s * 0.110, 1.448, 0.058), (s * 0.215, 1.415, 0.0)], [0.011, 0.012, 0.015], 9), osso, 'bone', 'chest')
        for b_, pts, rr in ((f'upper{d}', [(x - s * 0.02, 1.375, 0), (x, 1.24, 0), (x, 1.075, 0)], [0.031, 0.019, 0.028]), (f'thigh{d}', [(hx - s * 0.03, 0.865, 0), (hx, 0.65, 0.010), (hx, 0.455, 0.008)], [0.040, 0.024, 0.038]), (f'shin{d}', [(hx, 0.415, 0.006), (hx, 0.25, 0.0), (hx, 0.09, -0.004)], [0.036, 0.021, 0.026])):
            f = Field(); f.limb(pts, rr, inner=0.02); lo, hi = np.min(pts, 0) - 0.07, np.max(pts, 0) + 0.07; m.put(sculpt(f, tuple(lo), tuple(hi), 0.0065, 500), osso, 'bone', b_)
        [m.put(cable([(x + e * 0.012, 1.055, e * 0.010), (x + e * 0.022, 0.93, 0.004 + e * 0.010), (x + e * 0.012, 0.815, 0.010)], [0.016, 0.0115, 0.015], 9), osso, 'bone', f'fore{d}') for e in S2]; m.put(cable([(hx + s * 0.028, 0.405, -0.010), (hx + s * 0.034, 0.25, -0.012), (hx + s * 0.026, 0.095, -0.010)], [0.013, 0.009, 0.013], 8), osso, 'bone', f'shin{d}')
        # What is left of his armour: one great shoulder, a vambrace, greaves.
        pauldron(m, s, (rust, iron), r=0.118 if s < 0 else 0.092, n=4 if s < 0 else 2, drop=0.046, trim=0x8a7a50); m.put(L.ring('band', (x, 1.180, 0), (0.040, 0.040), 0.055, 0.012, segments=22), TEAM, 'team', f'upper{d}')
        if s < 0: [m.put(spike((x - 0.055 - 0.016 * k, 1.440 - 0.032 * k, -0.05 + 0.05 * k), (x - 0.115 - 0.020 * k, 1.510 - 0.036 * k, -0.07 + 0.055 * k), 0.017, sides=8), osso, 'bone', f'upper{d}') for k in range(3)]
        tube_(m, [(1.0, 0.052), (0.985, 0.058), (0.90, 0.050), (0.850, 0.046), (0.845, 0.040)], x, rust, 'steel', f'fore{d}', 20, 0.006)
        tube_(m, [(0.395, 0.058), (0.385, 0.066), (0.30, 0.069), (0.17, 0.052), (0.13, 0.056), (0.125, 0.048)], hx, rust, 'steel', f'shin{d}', 24, -0.002); m.put(hull([(hx + e * a, y, z) for e in S2 for a, y, z in ((0.044, 0.40, 0.035), (0.050, 0.44, 0.045), (0.034, 0.500, 0.045), (0.010, 0.39, 0.088), (0.008, 0.47, 0.100))], 0.007), osso, 'bone', f'shin{d}')
        for i in range(3): m.put(L.place(dome((0, 0, 0), 0.050, 0.068 - 0.012 * i, 16, (1.0, 0.95)), (hx, 0.014, 0.010 + 0.052 * i)), rust, 'steel', f'foot{d}')
        m.put(L.place(ball((0, 0, 0), (0.044, 0.030, 0.050), 14), (hx, 0.028, 0.150)), rust, 'steel', f'foot{d}'); m.put(bx((0.100, 0.018, 0.285), (hx, 0.009, 0.050), bev=0.008), black, 'rubber', f'foot{d}')
    # A torn cloak in the team's colour with its hood up, a loincloth, chains.
    cape(m, TEAM, rag, hem=0.42, r0=0.150, r1=0.245, rag=0.055, finish='team', tris=3800, width=0.20)
    f = Field(); f.add(E, (0, 1.690, -0.030), (0.138, 0.146, 0.146)); f.add(R, (0, 1.60, -0.03), (0, 1.475, -0.02), 0.106, 0.150, blend=0.05); f.limb([(0, 1.795, 0.02), (0, 1.812, -0.06), (0, 1.785, -0.19)], [0.066, 0.056, 0.014], blend=0.05); f.cut(E, (0, 1.665, 0.120), (0.112, 0.150, 0.130), blend=0.012); f.cut(E, (0, 1.680, -0.020), (0.128, 0.140, 0.130), blend=0.004); f.cut(B, (0, 1.36, 0), (0.4, 0.07, 0.4), blend=0.006); f.push(cloth(0.0060, (12, 8, 12), 4)); m.put(sculpt(f, (-0.20, 1.40, -0.25), (0.20, 1.90, 0.16), 0.0070, 4600), TEAM, 'team', ['head', 'chest'])
    o = K.refine(pan([(-0.070, 0.930), (-0.082, 0.60), (-0.045, 0.545), (-0.015, 0.60), (0.020, 0.530), (0.050, 0.590), (0.082, 0.560), (0.070, 0.930)], 0.008, (0, 0, 0.082), bev=0.001), 0.03); q = L.game_coords(o); q[:, 2] += 0.014 * np.sin(q[:, 0] * 42) * np.clip((0.93 - q[:, 1]) / 0.3, 0, 1) + 0.035 * np.clip((0.93 - q[:, 1]) / 0.35, 0, 1); L.set_game_coords(o, q); m.put(o, TEAM, 'team', lambda p: (lambda t, r_: {'hips': 1 - t * 0.6, 'thighL': t * 0.6 * (1 - r_), 'thighR': t * 0.6 * r_})(K.smooth01(0.88, 0.62, p[:, 1]), K.smooth01(-0.06, 0.06, p[:, 0])))
    belt(m, 0x4a3424, 0.965, (0.135, 0.100), 0.042, 0x8a7a50); P.chainlinks(m, [(-0.130, 0.955, 0.060), (-0.060, 0.885, 0.112), (0.060, 0.890, 0.112), (0.130, 0.955, 0.060)], 0x8a9096, 'hips', 0.017, 'steel')
    # The skull, its lights on. The flame is the respawn timer.
    f = Field(); f.add(E, (0, 1.708, -0.006), (0.094, 0.100, 0.108)); f.add(E, (0, 1.640, 0.060), (0.052, 0.040, 0.046), blend=0.03)
    for s in S2: f.add(E, (s * 0.058, 1.664, 0.066), (0.030, 0.018, 0.026), blend=0.018); f.add(E, (s * 0.036, 1.716, 0.090), (0.036, 0.011, 0.018), blend=0.012); f.cut(E, (s * 0.036, 1.686, 0.106), (0.027, 0.022, 0.036), blend=0.007); f.cut(E, (s * 0.090, 1.675, 0.040), (0.018, 0.030, 0.030), blend=0.012); f.cut(R, (s * 0.004, 1.658, 0.122), (s * 0.010, 1.640, 0.118), 0.006, 0.008, blend=0.004)
    f.push(lambda p: 0.0035 * ridges(p, 13, 6) - 0.002 * fbm(p, 24, 2, 5)); m.put(sculpt(f, (-0.12, 1.58, -0.13), (0.12, 1.83, 0.14), 0.0050, 5200, 1), osso, 'bone', 'head'); [m.put(bx((0.0105, 0.017, 0.009), ((i - 3.5) * 0.0122, 1.606, 0.101 - 0.0011 * (i - 3.5) ** 2), bev=0.003), 0xe8e0c8, 'bone', 'head') for i in range(8)]
    f = Field(); [f.limb([(s * 0.066, 1.650, 0.012), (s * 0.062, 1.585, 0.035), (s * 0.030, 1.556, 0.085), (0, 1.553, 0.096)], [0.015, 0.019, 0.019, 0.021], blend=0.012) for s in S2]; m.put(sculpt(f, (-0.10, 1.51, -0.02), (0.10, 1.68, 0.13), 0.0054, 1200), osso, 'bone', 'jaw'); [m.put(bx((0.0100, 0.016, 0.008), ((i - 3) * 0.0122, 1.577, 0.099 - 0.0012 * (i - 3) ** 2), bev=0.003), 0xe8e0c8, 'bone', 'jaw') for i in range(7)]; m.put(cable([(0, 1.62, -0.05), (0, 1.50, -0.055)], 0.028, 10), osso, 'bone', ['head', 'chest'])
    for s in S2: glow(ball((s * 0.036, 1.686, 0.076), (0.0165, 0.0140, 0.012), 14), 'head'); [glow(spike((s * (0.046 + 0.010 * i), 1.694 + 0.004 * i, 0.088), (s * (0.070 + 0.020 * i), 1.745 + 0.022 * i, 0.066 - 0.014 * i), 0.0075, (s * 0.006, 0.012, 0), sides=6), 'head') for i in range(2)]
    K.gloves(m, bone, 'bone', 0.92); return m


def finalboss():
    """Rival: the Ragequit."""
    m = model('finalboss', CAPE)
    obsidian, ash, steel, black = 0x1d1b22, 0x4a4652, 0x6a6f78, 0x121116
    crack = lambda p, k=7.0: np.clip(1 - np.minimum(np.abs(noise(p, k, 3)) * 8.5, np.abs(noise(p, k * 1.7, 9)) * 10), 0, 1)
    stone = lambda p: mix(obsidian, ash, np.clip(0.25 + fbm(p, 9, 3, 4), 0, 1) * 0.8)
    def shell(make, lo, hi, step, tris, bones_, k=7.0, deep=0.024):
        """Light inside, black armour over it, split where he has been hit before."""
        f = make(); f.push(lambda p: 0.012); m.put(sculpt(f, lo, hi, step * 1.2, int(tris * 0.32)), GLOW, 'teamglow', bones_)
        f = make(); f.push(lambda p: deep * crack(p, k) - 0.005 * fbm(p, 14, 3, 6)); m.put(sculpt(f, lo, hi, step, tris, smooth=1), stone, 'steel', bones_)
    def body():
        f = Field(); f.add(E, (0, 1.290, 0.0), (0.200, 0.172, 0.138)); f.add(E, (0, 1.085, 0.0), (0.136, 0.14, 0.106), blend=0.07); f.add(E, (0, 0.935, 0), (0.150, 0.085, 0.112), blend=0.05); f.add(R, (0, 1.44, -0.01), (0, 1.54, 0.0), 0.080, 0.062, blend=0.04)
        for s in S2: f.add(E, (s * 0.170, 1.392, 0), (0.092, 0.070, 0.080), blend=0.05); f.add(E, (s * 0.074, 1.335, 0.086), (0.090, 0.066, 0.056), blend=0.028); [f.add(E, (s * 0.038, 1.172 - 0.062 * k, 0.088), (0.036, 0.029, 0.022), blend=0.012) for k in range(4)]
        return f
    shell(body, (-0.30, 0.82, -0.19), (0.30, 1.60, 0.20), 0.0072, 8200, K.TRUNK)
    m.put(L.place(hull([(e * a, b, z) for e in S2 for a, b, z in ((0.040, 0.0, 0), (0.020, 0.052, 0), (0.0, -0.075, 0), (0.022, 0.0, 0.026), (0.010, 0.030, 0.024), (0.0, -0.040, 0.022))], 0.003), (0, 1.325, 0.140)), GLOW, 'teamglow', 'chest'); [m.put(cable([(s * 0.050, 1.405, 0.130), (s * 0.060, 1.325, 0.156), (s * 0.010, 1.232, 0.146)], [0.006, 0.013, 0.006], 8), steel, 'metal', 'chest') for s in S2]
    for s, d in ((-1, 'L'), (1, 'R')):
        x, hx = s * 0.26, s * 0.13
        def arm(): f = Field(); f.limb([(x - s * 0.05, 1.392, 0), (x, 1.350, 0), (x + s * 0.008, 1.20, 0), (x, 1.06, 0), (x, 0.95, 0.006), (x, 0.82, 0.012)], [0.070, 0.074, 0.066, 0.052, 0.062, 0.046], blend=0.03); return f
        shell(arm, (x - 0.13, 0.77, -0.11), (x + 0.13, 1.50, 0.11), 0.0072, 2400, ['chest', f'upper{d}', f'fore{d}'], 8)
        def leg(): f = Field(); f.limb([(hx * 0.78, 0.865, 0), (hx, 0.63, 0.014), (hx, 0.43, 0.014), (hx, 0.12, -0.004)], [0.100, 0.088, 0.064, 0.052], blend=0.035); f.add(E, (hx, 0.30, -0.018), (0.062, 0.11, 0.062), blend=0.03); return f
        shell(leg, (hx - 0.13, 0.07, -0.13), (hx + 0.13, 0.98, 0.13), 0.0074, 3000, ['hips', f'thigh{d}', f'shin{d}'], 8)
        # Shoulders of three horned plates; elbows, knees and shins that end in points.
        pauldron(m, s, (stone, steel, stone), 'steel', r=0.128, n=3, drop=0.050, trim=steel, y=1.405); [m.put(spike((x + s * (0.030 + 0.034 * k), 1.462 - 0.034 * k, -0.018), (x + s * (0.085 + 0.060 * k), 1.585 - 0.075 * k, -0.055), 0.030 - 0.005 * k, (s * 0.018, -0.006, 0), sides=9, steps=6), lambda p: mix(0x34303c, 0xb8b0a4, K.smooth01(1.46, 1.58, p[:, 1])), 'bone', f'upper{d}') for k in range(3)]
        m.put(L.ring('band', (x + s * 0.004, 1.175, 0), (0.0720, 0.0720), 0.048, 0.009, segments=26), TEAM, 'team', f'upper{d}'); m.put(spike((x, 1.055, -0.045), (x + s * 0.01, 1.095, -0.150), 0.026, (0, 0.012, 0), sides=8), steel, 'metal', f'fore{d}'); tube_(m, [(0.995, 0.066), (0.985, 0.073), (0.89, 0.062), (0.845, 0.060), (0.84, 0.050)], x, stone, 'steel', f'fore{d}', 8, 0.008); [m.put(spike((x + s * 0.060, 0.965 - 0.040 * k, 0.008), (x + s * 0.112, 1.005 - 0.040 * k, -0.010), 0.014, sides=7), steel, 'metal', f'fore{d}') for k in range(3)]
        m.put(hull([(hx + e * a, y, z) for e in S2 for a, y, z in ((0.054, 0.385, 0.045), (0.064, 0.44, 0.056), (0.038, 0.535, 0.060), (0.014, 0.37, 0.108), (0.006, 0.60, 0.112), (0.010, 0.455, 0.134))], 0.006), stone, 'steel', f'shin{d}'); m.put(hull([(hx + e * a, y, z) for e in S2 for a, y, z in ((0.050, 0.350, 0.055), (0.036, 0.13, 0.045), (0.004, 0.360, 0.100), (0.004, 0.13, 0.078))], 0.005), stone, 'steel', f'shin{d}')
        f = Field(); f.add(E, (hx, 0.050, 0.030), (0.058, 0.056, 0.110)); [f.limb([(hx + k * 0.022, 0.050, 0.085), (hx + k * 0.036, 0.030, 0.165)], [0.032, 0.021], blend=0.018) for k in (-1, 0, 1)]; f.cut(B, (0, -0.10, 0), (0.5, 0.10, 0.5)); f.push(lambda p: 0.010 * crack(p, 12)); m.put(sculpt(f, (hx - 0.09, 0, -0.11), (hx + 0.09, 0.13, 0.21), 0.0065, 1200), stone, 'steel', f'foot{d}'); [m.put(spike((hx + k * 0.038, 0.030, 0.170), (hx + k * 0.044, 0.004, 0.218), 0.016, (0, 0.010, 0), sides=7), steel, 'metal', f'foot{d}') for k in (-1, 0, 1)]
    # A torn half-cape, a skirt of plates, spines.
    cape(m, black, TEAM, hem=0.46, r0=0.150, r1=0.240, rag=0.050, inner='team', tris=3400); belt(m, 0x2a262e, 0.985, (0.156, 0.120), 0.040, steel); m.put(ball((0, 0.985, 0.142), (0.018, 0.018, 0.010), 14), GLOW, 'teamglow', 'hips')
    for k in range(5): t = (k - 2) * 0.52; b_ = 'thighL' if t < -0.6 else 'thighR' if t > 0.6 else 'hips'; o = pan([(-0.040, 0.0), (0.040, 0.0), (0.046, -0.10), (0.0, -0.20 + 0.03 * abs(k - 2)), (-0.046, -0.10)][::-1], 0.012, bev=0.004); L.place(o, (0, 0, 0), (-0.10, 0, 0)); L.place(o, (math.sin(t) * 0.168, 0.965, math.cos(t) * 0.136), (0, t, 0)); m.put(o, stone if k % 2 == 0 else TEAM, 'steel' if k % 2 == 0 else 'team', b_)
    # The helm: no mouth, no mercy, a crown of horns with a fire in the middle.
    f = Field(); f.add(E, (0, 1.690, -0.002), (0.112, 0.122, 0.126)); f.add(R, (0, 1.660, 0.075), (0, 1.560, 0.110), 0.060, 0.022, blend=0.045); f.push(lambda p: -0.012 * np.exp(-(p[..., 0] / 0.016) ** 2) * (p[..., 2] > 0)); f.cut(B, (0, 1.452, 0), (0.3, 0.090, 0.3), blend=0.006)
    for s in S2: f.add(E, (s * 0.048, 1.728, 0.098), (0.050, 0.016, 0.026), blend=0.014); f.cut(slot, [(s * 0.020, 1.678), (s * 0.052, 1.696), (s * 0.088, 1.722)], 0.0100, 0.03, blend=0.003); [f.cut(slot, [(s * (0.024 + 0.017 * k), 1.648), (s * (0.014 + 0.011 * k), 1.590)], 0.0042, 0.05, blend=0.002) for k in range(1)]
    f.push(lambda p: 0.010 * crack(p, 9) * (p[..., 1] > 1.72)); m.put(sculpt(f, (-0.15, 1.52, -0.15), (0.15, 1.83, 0.18), 0.0054, 6200, 1), stone, 'steel', 'head'); f = Field(); f.add(E, (0, 1.690, -0.002), (0.100, 0.109, 0.112)); f.add(R, (0, 1.660, 0.070), (0, 1.575, 0.098), 0.048, 0.015, blend=0.045); m.put(sculpt(f, (-0.12, 1.55, -0.12), (0.12, 1.81, 0.14), 0.0070, 1600), GLOW, 'teamglow', 'head')
    horn = lambda p: mix(0x2c2832, 0xc8bfae, K.smooth01(0.10, 0.24, np.abs(p[:, 0])) * 0.9)
    for s in S2: m.put(cable([(s * 0.070, 1.768, 0.010), (s * 0.150, 1.800, 0.004), (s * 0.200, 1.875, 0.020), (s * 0.178, 1.975, 0.055)], [0.036, 0.033, 0.022, 0.002], 11, 8), horn, 'bone', 'head'); m.put(cable([(s * 0.086, 1.722, 0.020), (s * 0.140, 1.700, 0.045), (s * 0.158, 1.652, 0.095)], [0.024, 0.018, 0.002], 9, 6), horn, 'bone', 'head'); m.put(spike((s * 0.034, 1.800, 0.045), (s * 0.052, 1.890, 0.040), 0.015, sides=8), horn, 'bone', 'head')
    m.put(spike((0, 1.795, 0.070), (0, 1.880, 0.090), 0.018, sides=8), steel, 'metal', 'head'); [m.put(cable([(math.cos(t) * 0.030, 1.800, -0.030 + math.sin(t) * 0.030), (math.cos(t) * 0.036 + 0.012, 1.860 + 0.016 * (i % 2), -0.050), (math.cos(t) * 0.016, 1.905 + 0.030 * (i % 3), -0.095)], [0.024, 0.018, 0.001], 7, 5), GLOW, 'teamglow', 'head') for i, t in enumerate(np.linspace(0, math.tau, 7)[:-1])]
    K.gloves(m, 0x24222a, 'steel', 1.08); return m
