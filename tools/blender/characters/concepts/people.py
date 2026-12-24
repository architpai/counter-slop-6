"""Clothes, hair colours and bands for the playable characters (player.py)."""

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
