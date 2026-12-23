"""
Faces, hair and clothes for the playable characters (player.py).

A face is one sculpted skin with its lips, blush, lids and stubble painted in,
then real eyes, lids, lashes and brows laid on what the sculpt came out as
(`Face.on`), so every age and build of face keeps them seated.
"""

import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import kit as K
import parts as P
from kit import B, E, R, Field, L, ball, cable, cloth, fbm, mix, noise, sculpt
from parts import S2, bx, lat, pan, side

# What wears the team's colour: painted light, multiplied by the tone in the viewer (surfaces.ts `TEAM`).
TEAM = 0xf2f2f2


def on(mesh, off=0.0):
    """`(x, y) -> z` of a mesh's front, `off` proud of it."""
    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    tree = BVHTree.FromBMesh(bm)
    bm.free()

    def z(x, y, extra=0.0, back=False):
        d = -1 if not back else 1
        hit = tree.ray_cast(Vector(L.G(x, y, 1.0 if not back else -1.0)), Vector(L.G(0, 0, d)))
        return (L.to_game(hit[0])[2] if hit[0] is not None else 0.09) + (off + extra) * -d
    return z


def patch(c, r, elev, azim, rows=5, cols=12, tilt=0.0):
    """A piece of a ball's skin between two heights and two sides (radians; 0,0 is straight ahead): an eyelid."""
    verts, faces = [], []
    for i in range(rows + 1):
        e = elev[0] + (elev[1] - elev[0]) * i / rows
        for j in range(cols + 1):
            a = azim[0] + (azim[1] - azim[0]) * j / cols
            ee = e + (tilt * math.sin(a) if i == 0 else 0)
            verts.append((c[0] + r[0] * math.sin(a) * math.cos(ee), c[1] + r[1] * math.sin(ee), c[2] + r[2] * math.cos(a) * math.cos(ee)))
    for i in range(rows):
        for j in range(cols):
            k = i * (cols + 1) + j
            f = [k, k + 1, k + cols + 2, k + cols + 1]
            faces.append(f if elev[1] > elev[0] else f[::-1])
    return K.W.smooth(L.obj_from('patch', verts, faces), 180)


class Face:
    """
    `m` gets a head on the game's pivot. Skin and lips are sRGB; `jaw`, `chin`,
    `cheek`, `nose` (length, width) and `brow` shift the sculpt by metres or
    scale; `lid` closes the eyes (0 wide, 1 shut); `smile` lifts the mouth's
    corners; `age` sinks the cheeks and folds the skin; `stubble` darkens the
    beard's area.
    """

    def __init__(self, m, skin, lips=None, blush=None, iris=0x3a2a1c, brows=0x2a1d16, jaw=0.0, chin=0.0, cheek=0.0, nose=(1.0, 1.0), brow=0.0, lid=0.25,
                 smile=0.006, age=0.0, stubble=None, liner=None, lash=0x1a1412, full=1.0, brow_w=0.0062, brow_tilt=0.0, shadow=None, neck=0.049, scalp=None):
        self.m = m
        lips = lips or skin
        ny = 1.640 - 0.006 * (nose[0] - 1)
        f = Field()
        f.add(E, (0, 1.692, -0.012), (0.089, 0.108, 0.104))
        f.add(E, (0, 1.608, 0.027), (0.067 + jaw, 0.060, 0.063), blend=0.035)
        f.add(E, (0, 1.560 - chin, 0.071), (0.031 + jaw * 0.8, 0.019, 0.021), blend=0.028)
        for s in S2:
            f.add(E, (s * 0.043, 1.634, 0.060), (0.029, 0.024 - age * 0.004, 0.027 + cheek), blend=0.022)
            f.add(E, (s * 0.032, 1.703, 0.082 + brow), (0.030, 0.009, 0.013), blend=0.016)
            f.add(E, (s * 0.096, 1.655, -0.006), (0.010, 0.030, 0.018), blend=0.008)
            f.add(E, (s * 0.100, 1.638, 0.000), (0.008, 0.012, 0.011), blend=0.008)
            f.cut(E, (s * 0.104, 1.660, 0.003), (0.005, 0.017, 0.009), blend=0.005)
            f.cut(E, (s * 0.034, 1.674, 0.108), (0.021, 0.0135, 0.020), blend=0.010)
        f.add(R, (0, 1.690, 0.092), (0, ny, 0.113), 0.0070 * nose[1], 0.0105 * nose[1], blend=0.012)
        f.add(E, (0, ny - 0.001, 0.115 + 0.004 * (nose[0] - 1)), (0.0108 * nose[1], 0.0100, 0.0115 * nose[0]), blend=0.008)
        for s in S2:
            f.add(E, (s * 0.0125 * nose[1], ny - 0.004, 0.105), (0.0072 * nose[1], 0.0070, 0.0090), blend=0.007)
        # Lips: a parted pair, their corners up with the smile.
        for s in S2:
            f.add(R, (0, 1.6030, 0.0945), (s * 0.028, 1.5995 + smile, 0.0835), 0.0050 * full, 0.0024, blend=0.007)
            f.add(R, (0, 1.5930, 0.0935), (s * 0.024, 1.5965 + smile * 0.9, 0.0845), 0.0058 * full, 0.0024, blend=0.007)
            f.cut(R, (0, 1.5985, 0.1015), (s * 0.031, 1.5985 + smile * 1.15, 0.0905), 0.0018, 0.0014, blend=0.003)
            if age:
                f.cut(R, (s * 0.020, 1.634, 0.112), (s * 0.034, 1.598, 0.096), 0.0026 * age, 0.0016 * age, blend=0.010)
                f.cut(R, (s * 0.022, 1.655, 0.106), (s * 0.044, 1.653, 0.096), 0.0018 * age, 0.0012 * age, blend=0.008)
                f.cut(R, (s * 0.056, 1.678, 0.090), (s * 0.070, 1.682, 0.078), 0.0016 * age, 0.0010 * age, blend=0.006)
        for k in range(3 if age > 0.6 else 0):
            f.cut(R, (-0.035, 1.726 + 0.012 * k, 0.103 - 0.004 * k), (0.035, 1.726 + 0.012 * k, 0.103 - 0.004 * k), 0.0012, 0.0012, blend=0.005)
        f.add(R, (0, 1.60, -0.018), (0, 1.44, -0.022), neck, neck + 0.009, blend=0.028)

        def paint(p):
            x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
            c = mix(skin, blush or skin, (np.exp(-((x - 0.045) ** 2 / 0.0006 + (y - 1.635) ** 2 / 0.0005)) * (z > 0.04) + 0.7 * np.exp(-(x ** 2 / 0.0002 + (y - ny) ** 2 / 0.0002)) * (z > 0.105)) * 0.55)
            c = c * (1 + 0.05 * fbm(p, 24, 2, 7))[:, None]
            if shadow:
                c = mix(c, shadow, np.exp(-((x - 0.034) ** 2 / 0.00032 + (y - 1.672) ** 2 / 0.00022)) * (z > 0.05) * 0.75)
            if stubble:
                low = K.smooth01(1.638, 1.612, y + 0.30 * np.maximum(0, x - 0.05)) * K.smooth01(1.535, 1.56, y) * (z > -0.02)
                lip = np.exp(-(x ** 2 / 0.0007 + (y - 1.617) ** 2 / 0.00006)) * (z > 0.08)
                c = mix(c, stubble, np.clip(low + lip, 0, 1) * 0.6)
            if scalp:
                c = mix(c, scalp, K.smooth01(1.70, 1.725, y + 0.25 * (0.03 - z)) * K.smooth01(0.10, 0.075, z + 0.4 * (1.74 - y)) * 0.75)
            mouth = 1.5985 + smile * np.clip(x / 0.029, 0, 1.2) ** 1.6
            m_ = np.exp(-(np.maximum(0, x - 0.021) ** 2 / 0.00003 + (y - mouth) ** 2 / (0.000048 * full))) * (z > 0.08)
            return mix(c, lips, K.smooth01(0.30, 0.55, m_))
        self.skin = sculpt(f, (-0.125, 1.42, -0.135), (0.125, 1.815, 0.15), 0.0047, 3600, 1)
        self.on = on(self.skin)
        m.put(self.skin, paint, 'face', ['head', 'chest'])
        mouth = [(x, 1.5985 + smile * 1.12 * (abs(x) / 0.031) ** 1.7) for x in np.linspace(-0.031, 0.031, 9)]
        self.line(mouth, [0.0006, 0.0013, 0.0017, 0.0019, 0.0019, 0.0019, 0.0017, 0.0013, 0.0006], mix(lips, 0x1c0a0a, np.array([0.72]))[0], 'face', -0.0003, 6)
        up, low = 0.62 - 0.62 * lid, -0.50 + 0.12 * lid
        for s in S2:
            c = np.array((s * 0.0335, 1.6725, 0.0835))
            r = np.array((0.0172, 0.0150, 0.0145))
            m.put(ball(tuple(c), tuple(r), 16), 0xf3efe8, 'eye', 'head')
            look = c + (s * -0.0008, 0.0003 - 0.0012 * lid, 0)
            m.put(ball(tuple(look + (0, 0, 0.0096)), (0.0080, 0.0080, 0.0064), 16), iris, 'eye', 'head')
            m.put(ball(tuple(look + (0, 0, 0.0136)), (0.0038, 0.0038, 0.0032), 12), 0x080706, 'eye', 'head')
            tone = shadow or mix(skin, 0x6a3a2c, np.array([0.17]))
            tone = K.rgb(tone) if isinstance(tone, int) else tone[0]
            rr = r * 1.10
            m.put(patch(c, rr, (up, 1.5), (-1.45, 1.45), tilt=s * 0.10), lambda p, t=tone: np.repeat(t[None], len(p), 0), 'face', 'head')
            m.put(patch(c, rr, (low, -1.5), (-1.4, 1.4)), lambda p, t=mix(skin, 0x6a3a2c, np.array([0.10]))[0]: np.repeat(t[None], len(p), 0), 'face', 'head')
            edge = [tuple(c + rr * 1.02 * np.array((math.sin(a) * math.cos(up + s * 0.10 * math.sin(a)), math.sin(up + s * 0.10 * math.sin(a)), math.cos(a) * math.cos(up)))) for a in np.linspace(-1.25, 1.25, 8)]
            w = 0.0024 if liner else 0.0014
            m.put(cable(edge if s > 0 else edge[::-1], [w * 0.4, w, w, w, w, w, w * 1.1, w * (1.0 if liner else 0.5)], 6, 2), liner or lash, 'hair', 'head')
            if liner:
                e = np.array(edge[-1] if s > 0 else edge[0])
                m.put(P.spike(tuple(e), tuple(e + (s * 0.009, 0.006, -0.006)), 0.0021, sides=5), liner, 'hair', 'head')
            if brows is not None:
                pts = [(s * x, 1.7075 + dy + brow_tilt * (x - 0.032), 0) for x, dy in ((0.013, -0.001), (0.026, 0.0035), (0.040, 0.0045), (0.054, -0.0035))]
                m.put(cable([(x, y, self.on(x, y, 0.0005)) for x, y, _ in pts], [brow_w * 0.75, brow_w, brow_w * 0.85, brow_w * 0.25], 7, 4, flat=0.42 if False else 0.55), brows, 'hair', 'head')

    def line(self, pts, r, colour, finish='hair', off=0.0, sides=7, flat=1.0):
        """A cable over the face through `(x, y)` points."""
        c = colour if isinstance(colour, int) or callable(colour) else (lambda p: np.repeat(np.asarray(colour)[None], len(p), 0))
        return self.m.put(cable([(x, y, self.on(x, y, off)) for x, y in pts], r, sides, 4, flat), c, finish, 'head')

    def beard(self, colour, thick=0.012, long=0.0, top=1.632, lip=True, grey=None, seed=3, chin_only=False):
        """A full beard over the jaw, open at the mouth."""
        f = Field()
        f.add(E, (0, 1.606, 0.026), (0.066 + thick, 0.062, 0.062 + thick))
        f.add(E, (0, 1.560 - long * 0.5, 0.064), (0.032 + thick * 0.7, 0.022 + long * 0.6 + thick * 0.4, 0.024 + thick * 0.6), blend=0.025)
        for s in S2:
            f.add(R, (s * 0.084, 1.665, 0.004), (s * 0.072, 1.610, 0.018), 0.010 + thick * 0.3, 0.012 + thick * 0.4, blend=0.018)
        if lip:
            for s in S2:
                f.add(R, (s * 0.002, 1.6170, 0.101), (s * 0.038, 1.600, 0.080), 0.0070, 0.0090, blend=0.008)
        # Cheeks bare, the mouth clear, nothing at the back of the neck.
        f.cut(lambda p: np.where(np.abs(p[..., 0]) < 0.034, 1.6265 if lip else 1.592, top - 0.020 + 1.10 * np.clip(np.abs(p[..., 0]) - 0.034, 0, 1)) - p[..., 1], blend=0.004)
        f.cut(E, (0, 1.5975, 0.108), (0.029, 0.0085, 0.034), blend=0.004)
        f.cut(B, (0, 1.6, -0.075), (0.2, 0.2, 0.07), blend=0.006)
        if chin_only:
            f.cut(lambda p: 0.030 - np.abs(p[..., 0]), blend=0.006)
        f.push(lambda p: -0.0035 * np.abs(noise(p, (95, 34, 95), seed)))
        paint = (lambda p: mix(colour, grey, np.clip(0.55 * noise(p, (70, 20, 70), seed + 1) + 0.9 * K.smooth01(1.60, 1.55, p[:, 1]) * (np.abs(p[:, 0]) < 0.04), 0, 1))) if grey else (lambda p: mix(colour, 0x6a4a34, np.clip(noise(p, (90, 24, 90), seed), 0, 1) * 0.25))
        self.m.put(sculpt(f, (-0.12, 1.49 - long, -0.02), (0.12, 1.70, 0.15), 0.0048, 2200, 1), paint, 'hair', 'head')


def strands(colour, light, freq=(80, 14, 30), seed=3, amount=0.55):
    """Hair colour in locks."""
    return lambda p: mix(colour, light, np.clip(noise(p, freq, seed) * 0.8 + 0.35, 0, 1) * amount)


def shoes(m, upper, sole, accent=None, length=0.29, height=0.115, width=0.050, chunky=0.0, sides=S2):
    """Trainers: a padded collar, a toe cap, laces, a midsole that kicks up at both ends."""
    for s in sides:
        d, x = side(s), s * 0.13
        lift = 0.032 + chunky
        f = Field()
        f.add(E, (x, lift + 0.026, 0.055), (width, 0.036, length * 0.40))
        f.add(E, (x, lift + 0.020, 0.135), (width * 0.98, 0.030, 0.052), blend=0.02)
        f.add(R, (x, lift + 0.03, -0.022), (x, height + chunky, -0.022), width * 0.86, width * 0.90, blend=0.025)
        f.cut(B, (x, -0.1 + lift, 0), (0.2, 0.1, 0.4), blend=0.002)
        f.cut(B, (x, height + chunky + 0.1, -0.02), (0.2, 0.1, 0.3), blend=0.004)
        m.put(sculpt(f, (x - 0.09, 0, -0.12), (x + 0.09, 0.2, 0.24), 0.0062, 900), upper, 'leather', f'foot{d}')
        pts = []
        for k in range(24):
            a = math.tau * k / 24
            pts.append((math.cos(a) * width * (1.10 if math.sin(a) > 0 else 0.98), 0.052 + math.sin(a) * length * 0.52))
        verts = [(x + u * w, y + (0.012 * max(0, (v - 0.12) / 0.08) if y == 0 else 0.006 * max(0, (v - 0.1) / 0.1)), v) for y, w in ((0.0, 0.94), (lift * 0.5, 1.05), (lift + 0.006, 1.0)) for u, v in pts]
        n = 24
        faces = [list(range(n)), list(range(2 * n, 3 * n))] + [[r * n + k, r * n + (k + 1) % n, (r + 1) * n + (k + 1) % n, (r + 1) * n + k] for r in range(2) for k in range(n)]
        o = L.obj_from('sole', verts, faces)
        K.W.bevel(o, 0.004, 1, 40)
        m.put(K.W.apply_all(o), sole, 'rubber', f'foot{d}')
        for i in range(4):
            z, y = 0.040 + 0.021 * i, lift + 0.062 - 0.004 * i * i * 0.8
            m.put(cable([(x - 0.022, y - 0.006, z), (x, y + 0.002, z + 0.004), (x + 0.022, y - 0.006, z)], 0.0034, 5, 3), 0xf0efe9, 'cloth', f'foot{d}')
        if accent is not None:
            for e in S2:
                m.put(cable([(x + e * width * 0.93, lift + 0.014, 0.100), (x + e * width * 0.99, lift + 0.030, 0.045), (x + e * width * 0.90, lift + 0.050, -0.010)], [0.003, 0.010, 0.006], 6, 4, flat=0.35), accent, 'leather', f'foot{d}')
            m.put(bx((0.022, 0.05, 0.010), (x, height + chunky - 0.018, -0.070), bev=0.004), accent, 'leather', f'foot{d}')


def short_sleeves(m, colour, r=(0.070, 0.074, 0.072), end=1.15, seed=6, finish='cloth', fold=0.004):
    for s in S2:
        x = s * 0.26
        f = Field()
        f.limb([(x - s * 0.08, 1.395, 0), (x - s * 0.004, 1.355, 0), (x + s * 0.004, end + 0.03, 0)], list(r))
        if fold:
            f.push(cloth(fold, 12, seed + (s > 0)))
        f.cut(B, (x, end - 0.1, 0), (0.2, 0.1, 0.2), blend=0.005)
        m.put(sculpt(f, (x - 0.17, end - 0.03, -0.12), (x + 0.17, 1.49, 0.12), 0.0072, 900), colour, finish, ['chest', f'upper{side(s)}'])


def cuff(m, y, r, colour, tall=0.03, thick=0.007, finish='cloth', sides=S2, bone='fore', z=0.010):
    for s in sides:
        m.put(L.ring('cuff', (s * 0.26, y, z), (r, r), tall, thick, segments=22), colour, finish, f'{bone}{side(s)}')


def bands(m, y0, y1, colour, finish='cloth', r=(0.072, 0.061, 0.056, 0.044), fold=0.0045, seed=2, wrist=0.86, puff=0.0, grow=0.0055):
    """A band round each sleeve between two heights: the sleeve of `kit.sleeves` (same numbers), grown, so it never sinks into a fold."""
    for s, d in ((-1, 'L'), (1, 'R')):
        x, y, _ = m.at[f'upper{d}']
        f = Field()
        f.limb([(x - s * 0.07, y + 0.035, 0), (x, y, 0), (x + s * 0.008, y - 0.16, -0.003), (x + s * 0.004, y - 0.3, -0.004), (x, wrist, 0.012)],
               [r[0] * 0.9, r[0], (r[0] + r[1]) / 2, r[1], r[3]], inner=0.05)
        f.add(E, (x + s * 0.003, (y - 0.3 + wrist) / 2, 0.004), (r[2], 0.1, r[2]), blend=0.03)
        if puff:
            f.add(E, (x, wrist + 0.025, 0.01), (r[3] + puff, 0.042, r[3] + puff), blend=0.02)
        if fold:
            f.push(cloth(fold, (11, 8, 11), seed + (s > 0)))
        f.push(lambda p: -grow)
        f.cut(lambda p: y1 - p[..., 1], blend=0.003)
        f.cut(lambda p: p[..., 1] - y0, blend=0.003)
        m.put(sculpt(f, (x - 0.12, y0 - 0.02, -0.11), (x + 0.12, y1 + 0.02, 0.11), 0.0056, 700, 1), colour, finish, ['chest', f'upper{d}', f'fore{d}'])


def leg_bands(m, y0, y1, colour, finish='cloth', r=(0.092, 0.086, 0.07, 0.066), bottom=0.13, fold=0.006, seed=5, grow=0.005):
    """The same round each leg of `parts.trousers`."""
    f = Field()
    for s in S2:
        f.limb([(s * 0.0975, 0.86, 0), (s * 0.13, 0.63, 0.012), (s * 0.13, 0.42, 0.012), (s * 0.13, bottom + 0.02, -0.004)], list(r), blend=0.035)
    f.push(cloth(fold, (10, 7, 10), seed))
    f.push(lambda p: -grow)
    f.cut(lambda p: y1 - p[..., 1], blend=0.003)
    f.cut(lambda p: p[..., 1] - y0, blend=0.003)
    m.put(sculpt(f, (-0.25, y0 - 0.02, -0.12), (0.25, y1 + 0.02, 0.12), 0.0062, 1200, 1), colour, finish, K.LEGS)


def back_patch(m, words, size=(0.20, 0.11), y=1.27, z=-0.165, ink=0x22262c, height=0.045, tilt=0.06):
    """A team-coloured plate on the back with a word in dark letters."""
    m.put(K.refine(bx((size[0], size[1], 0.010), (0, y, z), rot=(tilt, 0, 0), bev=0.004), 0.05), TEAM, 'team', 'chest')
    if words:
        m.put(K.text(words, height, 0.004, (0, y, z - 0.0065), (-tilt, math.pi, 0)), ink, 'cloth', 'chest')
