"""JUGGERNAUT: slow, enormous, a shotgun. Drawn a quarter over size."""

import math

import numpy as np

import kit as K
from kit import B, E, R, Field, L, Model, block, cable, cloth, fbm, hull, mix, noise, ridges, rgb, sculpt

W_ = 1.55
SX, HX = 0.26 * W_, 0.13 * W_
GIRTH = {'hips': 0.18, 'torso': 0.2, 'chest': 0.22, 'head': 0.1, 'shoulder': 0.07, '*': 0.07}


def _legs(m, colour, r=(0.13, 0.118, 0.1, 0.098, 0.075), finish='cloth', fold=0.009, seed=3, tris=3200, top=None):
    f = Field()
    f.add(E, (0, 0.92, 0), (0.26, 0.12, 0.17))
    for s in (-1, 1):
        f.limb([(s * 0.16, 0.86, 0), (s * HX, 0.62, 0.01), (s * HX, 0.42, 0.012), (s * HX, 0.22, 0.0), (s * HX, 0.13, 0.0)], list(r), blend=0.05)
    if fold:
        f.push(cloth(fold, (9, 6, 9), seed))
    if top:
        f.cut(B, (0, top + 0.5, 0), (1, 0.5, 1))
    m.put(sculpt(f, (-0.42, 0.07, -0.25), (0.42, 1.05, 0.25), 0.0085, tris), colour, finish, K.LEGS)


# ------------------------------------------------------------------ A: the mini-fridge

def a():
    m = Model('heavy-a', L.humanoid_bones(W_), girth=GIRTH)
    white, grey, black, red, tape = 0xe6e8e6, 0x9da3a7, 0x1b1c20, 0xc4202c, 0xa7adb0
    x1, y0, y1, z0, z1 = 0.335, 0.74, 1.54, -0.27, 0.2
    split = 1.345
    fridge = lambda o, c, fin='paint', wear=None: m.put(o, c, fin, 'torso', wear=wear)
    grubby = lambda p: mix(white, 0x8f8a78, np.clip(fbm(p, 7, 3, 5) * 0.9 - 0.12, 0, 0.6) + 0.35 * K.smooth01(0.85, 0.74, p[:, 1]))

    # Carcass: five panels round a lit space.
    t = 0.028
    for lo, hi in (((-x1, y0, z0), (x1, y1, z0 + t)), ((-x1, y0, z0), (-x1 + t, y1, z1)), ((x1 - t, y0, z0), (x1, y1, z1)), ((-x1, y1 - t, z0), (x1, y1, z1)),
                   ((-x1, y0, z0), (x1, y0 + 0.05, z1)), ((-x1, split - 0.012, z0), (x1, split + 0.012, z1))):
        size = [b - a for a, b in zip(lo, hi)]
        o = L.box('panel', size, [(a + b) / 2 for a, b in zip(lo, hi)], bevel=0.011, segments=3)
        fridge(K.refine(o, 0.07), grubby, wear=0)
    inner = 0xf4fbff
    fridge(L.box('light', (2 * x1 - 0.07, split - y0 - 0.08, 0.006), (0, (y0 + split) / 2 + 0.015, z0 + t + 0.004), bevel=0.001), 0xbfeaff, 'glow')
    fridge(L.box('tube', (0.5, 0.018, 0.018), (0, split - 0.026, z1 - 0.03), bevel=0.006), 0xe8fbff, 'glow')
    # Two shelves of drinks, and one shelf of something that has gone off.
    tones = [0x39d353, 0xd9e021, 0xff5a1a, 0x2a8cff, 0xe5383b, 0x8a4dff]
    for row, y in enumerate((0.80, 0.985, 1.17)):
        fridge(L.box('shelf', (2 * x1 - 0.06, 0.012, 0.36), (0, y - 0.006, -0.03), bevel=0.003), 0xc8d4da, 'polymer')
        n = 7
        for i in range(n):
            x = (i - (n - 1) / 2) * 0.082
            if (row, i) in ((0, 5), (1, 2), (2, 4)):
                continue
            tall = 0.125 if (i + row) % 4 else 0.15
            c = tones[(i * 5 + row * 2) % 6]
            fridge(L.lathe('can', [(0, 0.026), (0.006, 0.0335), (tall - 0.014, 0.0335), (tall, 0.027)], (x, y, 0.095), 'y', 18), c, 'metal')
            fridge(L.lathe('band', [(tall * 0.4, 0.0342), (tall * 0.66, 0.0342)], (x, y, 0.095), 'y', 18), 0xf2f2ee if c != 0xd9e021 else black, 'paint')
    fridge(L.box('pizza', (0.15, 0.03, 0.14), (0.165, 1.0, 0.09), rot=(0, 0.2, 0.06), bevel=0.004), 0xb98a55, 'cloth')
    # The glass door and its frame, a long steel handle, the freezer above.
    zf = z1 + 0.026
    for cx, cy, w, h in ((0, y0 + 0.03, 2 * x1, 0.06), (0, split - 0.03, 2 * x1, 0.045), (-x1 + 0.024, (y0 + split) / 2, 0.048, split - y0), (x1 - 0.024, (y0 + split) / 2, 0.048, split - y0)):
        fridge(L.box('frame', (w, h, 0.045), (cx, cy, zf), bevel=0.01, segments=3), black, 'polymer')
    fridge(L.box('pane', (2 * x1 - 0.09, split - y0 - 0.1, 0.006), (0, (y0 + split) / 2, zf + 0.008), bevel=0.001), 0xdff6ff, 'glass')
    fridge(K.refine(L.box('freezer', (2 * x1, y1 - split - 0.012, 0.055), (0, (y1 + split) / 2 + 0.004, zf + 0.004), bevel=0.016, segments=3), 0.06), grubby, wear=0)
    for a_, b_ in (((x1 - 0.075, 0.86, zf + 0.022), (x1 - 0.075, 1.27, zf + 0.022)),):
        fridge(cable([a_, (a_[0], a_[1] + 0.012, a_[2] + 0.045), (b_[0], b_[1] - 0.012, b_[2] + 0.045), b_], 0.013, 10, 4), 0xc3c7cc, 'metal')
    fridge(cable([(x1 - 0.13, 1.385, zf + 0.03), (x1 - 0.13, 1.388, zf + 0.07), (x1 - 0.13 - 0.12, 1.388, zf + 0.07), (x1 - 0.25, 1.385, zf + 0.03)], 0.011, 10, 4), 0xc3c7cc, 'metal')
    fridge(K.text('SLOPCOLA', 0.082, 0.012, (-0.085, 1.475, zf + 0.036)), red, 'paint')
    # Magnets, notes, stickers, a dent.
    for x, y, w, c, r_ in ((-0.25, 1.40, 0.07, 0xf5e04a, 0.12), (-0.165, 1.395, 0.06, 0xff9ac0, -0.1)):
        fridge(L.box('note', (w, w, 0.003), (x, y, zf + 0.035), rot=(0, 0, r_), bevel=0.0008), c, 'cloth')
    for x, y, c in ((-0.25, 1.425, 0x2a8cff), (-0.165, 1.417, 0x39d353), (-0.03, 1.39, 0xff7a1a)):
        fridge(K.ball((x, y, zf + 0.04), (0.013, 0.013, 0.008), 12), c, 'polymer')
    for s in (-1, 1):
        fridge(L.box('hazard', (0.004, 0.15, 0.15), (s * (x1 + 0.002), 1.38, -0.06), rot=(math.pi / 4, 0, 0), bevel=0.001), 0xf0b41c, 'paint')
        o = K.text('6', 0.17, 0.006, (0, 0, 0)); L.place(o, (s * (x1 + 0.005), 1.38, -0.06), (0, s * math.pi / 2, 0))
        fridge(o, black, 'paint')
    # Condenser coils and compressor on the back.
    fridge(L.box('compressor', (0.42, 0.15, 0.12), (0, 0.83, z0 - 0.05), bevel=0.02, segments=3), 0x24262a, 'polymer')
    pts = []
    for i in range(9):
        y = 0.95 + i * 0.062
        pts += [(-0.27 if i % 2 else 0.27, y, z0 - 0.035), (0.27 if i % 2 else -0.27, y, z0 - 0.035)]
    fridge(cable(pts, 0.0085, 6, 3), 0x3a3d42, 'metal')
    for i in range(12):
        x = -0.24 + i * 0.0436
        fridge(L.box('fin', (0.004, 0.52, 0.004), (x, 1.2, z0 - 0.044), bevel=0), 0x3a3d42, 'metal')
    # Two orange ratchet straps hold it all on.
    for y in (1.0, 1.29):
        zs = zf + 0.03
        loop = [(-x1 - 0.008, y, z0 - 0.0), (-x1 - 0.008, y, zs - 0.01), (-x1 + 0.02, y, zs), (x1 - 0.02, y, zs), (x1 + 0.008, y, zs - 0.01), (x1 + 0.008, y, z0)]
        for p0, p1 in zip(loop, loop[1:]):
            c = [(u + v) / 2 for u, v in zip(p0, p1)]
            size = [abs(v - u) + 0.008 for u, v in zip(p0, p1)]
            fridge(L.box('strap', (size[0], 0.042, size[2]), c, bevel=0.0025), 0xf07a1a, 'cloth')
        fridge(L.box('ratchet', (0.075, 0.06, 0.03), (-0.2, y, zs + 0.012), bevel=0.006), 0xb9bdc2, 'metal')
    # The plug, trailing.
    fridge(cable([(0.18, 0.80, z0 - 0.1), (0.27, 0.62, z0 - 0.16), (0.22, 0.38, z0 - 0.14), (0.29, 0.2, z0 - 0.2)], 0.009, 8), black, 'rubber')
    fridge(L.box('plug', (0.034, 0.055, 0.034), (0.292, 0.175, z0 - 0.202), bevel=0.007), black, 'rubber')
    for dx in (-0.008, 0.008):
        fridge(L.box('pin', (0.004, 0.026, 0.008), (0.292 + dx, 0.138, z0 - 0.202), bevel=0.001), 0xc3c7cc, 'metal')

    # The head: a stockpot, dented, over a black hood and two worried lights.
    f = Field()
    f.add(E, (0, 1.665, 0.0), (0.112, 0.135, 0.118))
    f.add(R, (0, 1.6, -0.01), (0, 1.48, -0.01), 0.09, 0.11, blend=0.03)
    m.put(sculpt(f, (-0.16, 1.46, -0.16), (0.16, 1.84, 0.15), 0.0075, 1200), black, 'cloth', 'head')
    for s in (-1, 1):
        m.put(L.place(K.ball((0, 0, 0), (0.028, 0.013, 0.010), 16), (s * 0.044, 1.66, 0.108), (0, s * 0.35, s * 0.28)), 0xffe08a, 'glow', 'head')
    o = L.lathe('pot', [(0.0, 0.162), (0.012, 0.166), (0.02, 0.158), (0.205, 0.156), (0.222, 0.146), (0.228, 0.0)], (0, 1.70, 0.0), 'y', 44, rot=(-0.07, 0, 0.09))
    K.refine(o, 0.03)
    q = L.game_coords(o)
    for c, r_, d in (((0.13, 1.83, 0.10), 0.07, 0.024), ((-0.10, 1.90, 0.06), 0.06, 0.02), ((-0.05, 1.78, -0.15), 0.08, 0.02)):
        near = np.exp(-(np.linalg.norm(q - np.array(c), axis=1) / r_) ** 2)
        axis = np.stack([-q[:, 0], np.zeros(len(q)), -q[:, 2]], 1)
        q += (near * d)[:, None] * axis / np.maximum(1e-6, np.linalg.norm(axis, axis=1))[:, None]
    L.set_game_coords(o, q)
    L.W.smooth(o, 50)
    m.put(o, lambda p: mix(0x9ba1a6, 0x4a4038, np.clip(fbm(p, 9, 3, 3) * 1.5 - 0.35, 0, 0.75)), 'metal', 'head', wear=0)
    for s in (-1, 1):
        m.put(cable([(s * 0.15, 1.80 + s * 0.013, -0.045), (s * 0.215, 1.803 + s * 0.016, -0.04), (s * 0.215, 1.803 + s * 0.016, 0.04), (s * 0.15, 1.80 + s * 0.013, 0.045)], 0.012, 10, 5), black, 'polymer', 'head')

    # Quilted sleeves, wrapped in tape; pan lids for shoulders.
    K.sleeves(m, 0x3f4b5a, (0.115, 0.1, 0.098, 0.082), fold=0.008, seed=4, tris=1500)
    for s, side in ((-1, 'L'), (1, 'R')):
        for y, r_, bone in ((1.17, 0.121, 'upper'), (0.98, 0.114, 'fore'), (0.90, 0.105, 'fore')):
            m.put(L.ring('tape', (s * SX + s * 0.005, y, 0.0), (r_, r_), 0.05, 0.007, segments=24, rot=(0.1, 0, 0.08 * s)), tape, 'polymer', bone + side)
        lid = [(0.0, 0.0), (0.012, 0.02), (0.014, 0.05), (0.002, 0.11), (-0.03, 0.163), (-0.038, 0.175), (-0.046, 0.175), (-0.038, 0.155), (-0.01, 0.10), (0.0, 0.05)]
        rot, at = (0, 0, -s * 0.95), (s * (SX + 0.10), 1.455, 0.0)
        m.put(L.lathe('lid', lid[1:][::-1], at, 'y', 36, rot=rot), 0xb7bcc1, 'metal', f'upper{side}')
        m.put(L.lathe('knob', [(0.0, 0.016), (0.02, 0.013), (0.03, 0.026), (0.045, 0.024), (0.05, 0.0)], at, 'y', 18, rot=rot), black, 'polymer', f'upper{side}')
    K.gloves(m, red, 'cloth', scale=1.35)
    _legs(m, 0x3a3f49, top=0.775)
    # Oven trays on the shins, sofa cushions on the thighs.
    for s, side in ((-1, 'L'), (1, 'R')):
        f = Field(); f.add(B, (s * HX, 0.66, 0.115), (0.085, 0.12, 0.05), 0.045); f.push(cloth(0.005, 14, 6))
        m.put(sculpt(f, (s * HX - 0.12, 0.5, 0.03), (s * HX + 0.12, 0.82, 0.2), 0.007, 700), 0x8a3a30, 'cloth', f'thigh{side}')
        for y in (0.60, 0.72):
            m.put(L.ring('tie', (s * HX, y, 0.03), (0.133, 0.15), 0.028, 0.006, segments=24), tape, 'polymer', f'thigh{side}')
        m.put(L.box('tray', (0.19, 0.25, 0.012), (s * HX, 0.29, 0.115), rot=(-0.06, 0, 0.03 * s), bevel=0.005), 0x6d7378, 'metal', f'shin{side}')
        for e in (-1, 1):
            m.put(L.box('rim', (0.014, 0.25, 0.028), (s * HX + e * 0.093, 0.29, 0.12), rot=(-0.06, 0, 0.03 * s), bevel=0.004), 0x6d7378, 'metal', f'shin{side}')
        m.put(L.ring('tie', (s * HX, 0.29, 0.02), (0.112, 0.117), 0.03, 0.006, segments=24), tape, 'polymer', f'shin{side}')
    K.boots(m, 0x5a3f28, height=0.21, length=0.33, width=0.078, toe=0.065)
    K.armband(m, 1.25, r=0.127)
    return m


# ------------------------------------------------------------------ B: the siege suit

def b():
    m = Model('heavy-b', L.humanoid_bones(W_), girth=GIRTH)
    olive, dark, steel, warn, black = 0x59603f, 0x2b2e2a, 0x848b90, 0xd9a21c, 0x18191b
    def armour(p):
        c = mix(olive, 0x7c8160, np.clip(fbm(p, 5, 3, 4) * 1.2 - 0.1, 0, 0.5))
        c = mix(c, 0x5a3a24, np.clip(fbm(p, 13, 3, 8) * 1.7 - 0.62, 0, 0.8))
        return mix(c, 0x4a4030, K.smooth01(0.6, 0.0, p[:, 1]) * 0.55)
    def slab(pts, bone='torso', c=None, fin='paint', bevel=0.012, fine=0.06):
        o = hull(pts, bevel)
        m.put(K.refine(o, fine) if fine else o, c or armour, fin, bone, wear=0.4)
    mir = lambda pts, s: [(x * s, y, z) for x, y, z in pts]

    # The frame under it all.
    f = Field()
    f.add(E, (0, 1.2, 0), (0.29, 0.26, 0.17)); f.add(E, (0, 0.95, 0), (0.22, 0.15, 0.15), blend=0.05)
    m.put(sculpt(f, (-0.36, 0.76, -0.24), (0.36, 1.5, 0.24), 0.011, 1400), dark, 'rubber', K.TRUNK)
    # Glacis: two plates meeting at a prow, like the front of a tank.
    slab([(-0.27, 1.45, 0.10), (0.27, 1.45, 0.10), (-0.32, 1.20, 0.24), (0.32, 1.20, 0.24), (-0.21, 1.165, 0.285), (0.21, 1.165, 0.285), (-0.27, 1.42, 0.02), (0.27, 1.42, 0.02), (-0.32, 1.17, 0.05), (0.32, 1.17, 0.05)])
    slab([(-0.31, 1.155, 0.235), (0.31, 1.155, 0.235), (-0.2, 1.15, 0.275), (0.2, 1.15, 0.275), (-0.18, 0.95, 0.16), (0.18, 0.95, 0.16), (-0.25, 0.97, 0.05), (0.25, 0.97, 0.05), (-0.31, 1.14, 0.05), (0.31, 1.14, 0.05)])
    for s in (-1, 1):
        slab(mir([(0.325, 1.40, 0.06), (0.325, 1.40, -0.16), (0.345, 1.14, 0.18), (0.345, 1.14, -0.18), (0.25, 0.98, 0.1), (0.25, 0.98, -0.14), (0.27, 1.40, 0.06), (0.27, 1.40, -0.16)], s))
        # Belly bands, and hip skirts hung on hinges.
        slab(mir([(0.11, 0.985, 0.13), (0.275, 0.985, 0.09), (0.33, 0.70, 0.13), (0.14, 0.68, 0.185), (0.11, 0.985, 0.165), (0.275, 0.985, 0.12), (0.335, 0.70, 0.10), (0.33, 0.985, -0.02), (0.36, 0.72, -0.02)], s), f"thigh{'L' if s < 0 else 'R'}")
        m.put(L.tube('hinge', (s * 0.13, 0.985, 0.155), (s * 0.28, 0.985, 0.112), 0.016, 12), steel, 'metal', 'hips')
    slab([(-0.09, 0.96, 0.17), (0.09, 0.96, 0.17), (-0.05, 0.74, 0.19), (0.05, 0.74, 0.19), (-0.09, 0.96, 0.13), (0.09, 0.96, 0.13), (-0.05, 0.74, 0.16), (0.05, 0.74, 0.16)], 'hips')
    # Hazard bar across the prow; stencils; a headlamp.
    for i in range(10):
        x = -0.1915 + i * 0.0425
        o = L.panel('bar', [(-0.021, -0.019), (0.008, -0.019), (0.021, 0.019), (-0.008, 0.019)], 0.012, bevel=0.002, centre=(x, 1.1575, 0.284))
        m.put(o, warn if i % 2 else black, 'paint', 'torso')
    o = K.text('06', 0.115, 0.005, (0, 0, 0)); L.place(o, (-0.115, 1.315, 0.189), (-0.63, 0, 0)); m.put(o, 0xe4e2d8, 'paint', 'torso')
    m.put(L.lathe('lamp', [(0, 0.055), (0.05, 0.06), (0.058, 0.055), (0.058, 0.046), (0.03, 0.042)], (0.165, 1.33, 0.155), 'z', 28), dark, 'steel', 'torso')
    m.put(L.lathe('beam', [(0.034, 0.043), (0.048, 0.03), (0.052, 0.0)], (0.165, 1.33, 0.155), 'z', 24), 0xfff0c0, 'glow', 'torso')
    for a_ in (-1, 0, 1):
        m.put(L.box('guard', (0.007, 0.115, 0.007), (0.165 + a_ * 0.028, 1.33, 0.22), bevel=0.002), dark, 'steel', 'torso')

    # The turret of a head: a collar of slabs, and behind it one lit slit.
    slab([(-0.175, 1.47, 0.13), (0.175, 1.47, 0.13), (-0.135, 1.585, 0.17), (0.135, 1.585, 0.17), (-0.175, 1.47, 0.09), (0.175, 1.47, 0.09), (-0.14, 1.59, 0.14), (0.14, 1.59, 0.14)], 'chest')
    for s in (-1, 1):
        slab(mir([(0.175, 1.46, 0.12), (0.15, 1.60, 0.14), (0.21, 1.46, -0.12), (0.185, 1.66, -0.10), (0.215, 1.46, 0.12), (0.18, 1.60, 0.14), (0.245, 1.46, -0.12), (0.215, 1.66, -0.10)], s), 'chest')
    slab([(-0.115, 1.56, 0.115), (0.115, 1.56, 0.115), (-0.13, 1.66, 0.13), (0.13, 1.66, 0.13), (-0.105, 1.815, 0.045), (0.105, 1.815, 0.045), (-0.09, 1.845, -0.05), (0.09, 1.845, -0.05), (-0.13, 1.74, -0.14), (0.13, 1.74, -0.14), (-0.13, 1.56, -0.12), (0.13, 1.56, -0.12), (-0.155, 1.68, 0.0), (0.155, 1.68, 0.0)], 'head')
    m.put(L.box('slot', (0.215, 0.052, 0.03), (0, 1.668, 0.121), bevel=0.01), black, 'rubber', 'head')
    m.put(L.box('visor', (0.185, 0.026, 0.02), (0, 1.668, 0.131), bevel=0.006), 0xff9a1e, 'glow', 'head')
    slab([(-0.125, 1.70, 0.15), (0.125, 1.70, 0.15), (-0.12, 1.715, 0.17), (0.12, 1.715, 0.17), (-0.12, 1.745, 0.10), (0.12, 1.745, 0.10)], 'head', bevel=0.005, fine=0)
    m.put(L.box('hatch', (0.09, 0.016, 0.09), (0, 1.846, -0.035), rot=(-0.12, 0, 0), bevel=0.006), dark, 'steel', 'head')

    # Shoulders like turret cheeks. The left carries the smoke launchers.
    for s, side in ((-1, 'L'), (1, 'R')):
        x = s * SX
        slab(mir([(0.30, 1.50, 0.13), (0.30, 1.50, -0.15), (0.40, 1.60, 0.07), (0.40, 1.60, -0.10), (0.565, 1.50, 0.13), (0.565, 1.50, -0.15), (0.60, 1.29, 0.17), (0.60, 1.29, -0.18), (0.40, 1.27, 0.19), (0.40, 1.27, -0.20), (0.33, 1.34, 0.16), (0.33, 1.34, -0.17)], s), f'upper{side}', bevel=0.016)
        for k_ in range(4):
            m.put(L.box('stripe', (0.004, 0.13, 0.026), (s * 0.583 + s * 0.004, 1.395, 0.09 - k_ * 0.058), rot=(0.6, 0, -s * 0.165), bevel=0.001), warn, 'paint', f'upper{side}')
        # Arm: a ram, a boxed forearm, a fat cuff.
        m.put(L.tube('bone', (x, 1.36, 0), (x, 1.04, 0), 0.06, 20), dark, 'rubber', f'upper{side}')
        for z in (-0.075, 0.075):
            m.put(L.tube('ram', (x + s * 0.02, 1.30, z), (x + s * 0.02, 1.17, z), 0.027, 14), dark, 'steel', f'upper{side}')
            m.put(L.tube('rod', (x + s * 0.02, 1.18, z), (x + s * 0.02, 1.07, z * 0.9), 0.014, 12), 0xc9ced2, 'metal', f'upper{side}')
        m.put(L.tube('elbow', (x - 0.092, 1.06, 0), (x + 0.092, 1.06, 0), 0.068, 24), steel, 'steel', f'fore{side}')
        slab([(x + a_ * 0.088, 1.035, c_ * 0.088) for a_ in (-1, 1) for c_ in (-1, 1)] + [(x + a_ * 0.105, 0.95, c_ * 0.10) for a_ in (-1, 1) for c_ in (-1, 1)] + [(x + a_ * 0.078, 0.835, 0.006 + c_ * 0.078) for a_ in (-1, 1) for c_ in (-1, 1)], f'fore{side}')
        m.put(L.ring('cuff', (x, 0.835, 0.008), (0.062, 0.062), 0.05, 0.022, segments=24), dark, 'steel', f'fore{side}')
        # Leg: plates over a dark suit, a knee drum, a boxed greave, a foot like a jack stand.
        x = s * HX
        slab([(x + a_ * 0.10, 0.72, c_ * 0.11 + 0.01) for a_ in (-1, 1) for c_ in (-1, 1)] + [(x + a_ * 0.085, 0.50, c_ * 0.095 + 0.01) for a_ in (-1, 1) for c_ in (-1, 1)], f'thigh{side}')
        m.put(L.tube('knee', (x - 0.105, 0.42, 0.01), (x + 0.105, 0.42, 0.01), 0.075, 28), steel, 'steel', f'shin{side}')
        slab([(x - 0.075, 0.50, 0.10), (x + 0.075, 0.50, 0.10), (x - 0.085, 0.42, 0.135), (x + 0.085, 0.42, 0.135), (x - 0.06, 0.345, 0.115), (x + 0.06, 0.345, 0.115), (x - 0.07, 0.49, 0.07), (x + 0.07, 0.49, 0.07), (x - 0.07, 0.35, 0.07), (x + 0.07, 0.35, 0.07)], f'shin{side}', c=warn, bevel=0.008)
        slab([(x + a_ * 0.085, 0.36, z) for a_ in (-1, 1) for z in (-0.095, 0.1)] + [(x + a_ * 0.115, 0.22, z) for a_ in (-1, 1) for z in (-0.125, 0.13)] + [(x + a_ * 0.10, 0.10, z) for a_ in (-1, 1) for z in (-0.105, 0.125)], f'shin{side}')
        slab([(x + a_ * 0.10, 0.12, z) for a_ in (-1, 1) for z in (-0.11, 0.08)] + [(x + a_ * 0.115, 0.03, z) for a_ in (-1, 1) for z in (-0.14, 0.17)] + [(x + a_ * 0.08, 0.05, 0.215) for a_ in (-1, 1)], f'foot{side}')
        slab([(x + a_ * 0.12, y, z) for a_ in (-1, 1) for y in (0.0, 0.028) for z in (-0.145, 0.18)] + [(x + a_ * 0.085, y, 0.225) for a_ in (-1, 1) for y in (0.0, 0.028)], f'foot{side}', c=black, fin='rubber', bevel=0.005, fine=0)
        m.put(L.tube('ram', (x, 0.60, -0.115), (x, 0.44, -0.125), 0.024, 14), dark, 'steel', f'thigh{side}')
        m.put(L.tube('rod', (x, 0.40, -0.10), (x, 0.24, -0.13), 0.017, 12), 0xc9ced2, 'metal', f'shin{side}')
    for i in range(3):
        for j in range(2):
            x, y, z = -0.375 - i * 0.075, 1.575 - i * 0.018 - j * 0.0, 0.075 - j * 0.075
            m.put(L.lathe('tube', [(0, 0.03), (0.1, 0.03), (0.105, 0.026), (0.105, 0.021), (0.02, 0.02)], (x, y, z), 'y', 18, rot=(0.55, 0, 0.12 + i * 0.12)), dark, 'steel', 'upperL')
    # Engine: a finned deck, a fan, two stacks with fire in them.
    slab([(-0.24, 1.43, -0.17), (0.24, 1.43, -0.17), (-0.26, 1.40, -0.36), (0.26, 1.40, -0.36), (-0.24, 1.02, -0.36), (0.24, 1.02, -0.36), (-0.22, 0.95, -0.16), (0.22, 0.95, -0.16)])
    for i in range(9):
        m.put(L.box('louvre', (0.40, 0.012, 0.03), (0, 1.09 + i * 0.034, -0.368), rot=(0.5, 0, 0), bevel=0.002), black, 'steel', 'torso')
    for s in (-1, 1):
        q = s * 0.185
        m.put(cable([(q, 1.36, -0.33), (q * 1.05, 1.50, -0.36), (q * 1.1, 1.66, -0.35), (q * 1.22, 1.80, -0.38)], [0.042, 0.045, 0.045, 0.045], 16), lambda p: mix(0x3a3c3e, 0x7a4a2a, np.clip(0.15 + 0.5 * K.smooth01(1.6, 1.8, p[:, 1]) + 0.6 * fbm(p, 16), 0, 0.8)), 'steel', 'torso')
        end = np.array((q * 1.22, 1.80, -0.38))
        m.put(K.ball(tuple(end + np.array((0, 0.0, 0.0))), (0.034, 0.012, 0.034), 16), 0xff6a1a, 'glow', 'torso')
        m.put(L.ring('shroud', (q * 1.08, 1.60, -0.352), (0.052, 0.052), 0.12, 0.007, segments=20), steel, 'steel', 'torso')
    # Shells across the waist.
    for i in range(9):
        t = -0.75 + i * 0.1875
        m.put(L.lathe('shell', [(-0.036, 0.0155), (-0.024, 0.0155), (-0.024, 0.0148), (0.036, 0.0148), (0.038, 0.0)], (math.sin(t) * 0.255, 0.985, math.cos(t) * 0.2 - 0.005), 'y', 12), 0xb0252c, 'polymer', 'hips')
        m.put(L.lathe('brass', [(-0.037, 0.0165), (-0.02, 0.0165)], (math.sin(t) * 0.255, 0.985, math.cos(t) * 0.2 - 0.005), 'y', 12), 0xc29a45, 'metal', 'hips')
    K.gloves(m, 0x232527, 'rubber', scale=1.45)
    K.armband(m, 1.235, r=0.068)
    return m


# ------------------------------------------------------------------ C: the slab

def c():
    m = Model('heavy-c', L.humanoid_bones(W_), girth=GIRTH, sigma=0.035)
    pale, livid, raw, bone = 0xb08e80, 0x74505a, 0x7d1f1c, 0xd8ccb0

    def hide(p):
        c_ = mix(pale, livid, np.clip(0.35 + 0.9 * fbm(p, 5, 3, 2), 0, 1) * 0.85)
        c_ = mix(c_, 0x4a1c30, ridges(p, 8, 5) * 0.65)
        # Stretch marks where it outgrew itself.
        return mix(c_, raw, np.clip(ridges(p, (16, 4, 10), 21) - 0.35, 0, 1) * 0.8)

    def mouth(p):
        # A grin across the belly, wider than any head.
        y = 1.0 + 0.85 * p[..., 0] ** 2
        return np.where(p[..., 2] > 0.05, np.hypot((p[..., 0]) / 0.215, (p[..., 1] - y) / 0.075), 9.0)

    f = Field()
    f.add(E, (0, 1.05, 0.045), (0.31, 0.25, 0.265))
    f.add(E, (0, 1.32, -0.03), (0.34, 0.2, 0.22), blend=0.1)
    f.add(E, (0.02, 1.52, -0.16), (0.23, 0.17, 0.155), blend=0.09)
    f.add(E, (0, 0.88, 0.0), (0.27, 0.13, 0.2), blend=0.08)
    for s in (-1, 1):
        f.add(E, (s * 0.16, 1.36, 0.13), (0.16, 0.10, 0.10), blend=0.05)
        f.add(E, (s * 0.31, 1.42, -0.03), (0.13, 0.12, 0.13), blend=0.06)
        f.add(E, (s * 0.25, 0.97, 0.03), (0.11, 0.10, 0.14), blend=0.06)
    f.add(E, (0.27, 1.58, -0.12), (0.10, 0.09, 0.09), blend=0.05)
    f.push(lambda p: 0.075 * np.exp(-np.clip(mouth(p), 0, 9) ** 4) - 0.022 * np.exp(-((mouth(p) - 1.25) / 0.22) ** 2))
    f.push(lambda p: -0.009 * fbm(p, 9, 3, 6) - 0.008 * ridges(p, 8, 5))
    def body(p):
        k = mouth(p)
        c_ = mix(hide(p), raw, np.exp(-((k - 1.05) / 0.28) ** 2))
        return mix(c_, 0x1c070a, np.clip(1.5 - 1.6 * k, 0, 1))
    m.put(sculpt(f, (-0.5, 0.7, -0.38), (0.5, 1.76, 0.40), 0.0095, 9500), body, 'skin', K.TRUNK)
    # Teeth of every size, a tongue, light down the throat.
    rng = np.random.default_rng(4)
    for row in (1, -1):
        for i in range(13):
            x = -0.185 + i * 0.0308 + rng.uniform(-0.005, 0.005)
            u = x / 0.215
            edge = 0.072 * math.sqrt(max(0.05, 1 - u * u))
            yc = 1.0 + 0.85 * x * x
            z = 0.045 + 0.265 * math.sqrt(max(0.1, 1 - (x / 0.31) ** 2 - ((yc + row * edge - 1.05) / 0.25) ** 2)) - 0.008
            k = rng.uniform(0.75, 1.35)
            q = np.array((x, yc + row * edge, z))
            m.put(cable([tuple(q + np.array((0, row * 0.012, -0.012))), tuple(q + np.array((0, -row * 0.02 * k, 0.012))), tuple(q + np.array((rng.uniform(-0.008, 0.008), -row * 0.05 * k, 0.014)))], [0.0145 * k, 0.0125 * k, 0.002], 7, 3), lambda p: mix(bone, 0x8a6a40, np.clip(0.4 + noise(p, 40), 0, 1)), 'bone', 'torso')
    m.put(K.ball((0, 0.995, 0.175), (0.155, 0.045, 0.03), 18), 0xff5a1a, 'glow', 'torso')
    m.put(cable([(0.02, 0.97, 0.22), (0.045, 0.95, 0.32), (0.06, 0.885, 0.355), (0.07, 0.80, 0.335), (0.055, 0.745, 0.35)], [0.045, 0.046, 0.04, 0.032, 0.008], 12, flat=0.5), lambda p: mix(0x8f2a35, 0x5a1622, np.clip(0.5 + noise(p, 24), 0, 1)), 'wet', 'torso')

    # The real head: small, forgotten, bolted into a riot visor.
    f = Field()
    f.add(E, (0, 1.65, 0.06), (0.095, 0.115, 0.105))
    f.add(E, (0, 1.585, 0.10), (0.08, 0.06, 0.07), blend=0.03)
    f.add(R, (0, 1.6, 0.0), (0, 1.45, -0.05), 0.12, 0.17, blend=0.05)
    f.push(lambda p: -0.005 * fbm(p, 16, 2, 8))
    m.put(sculpt(f, (-0.22, 1.42, -0.2), (0.22, 1.79, 0.2), 0.0075, 2200), hide, 'skin', ['head', 'chest'])
    o = L.curved_panel('visor', 0.27, 0.115, 0.012, 0.125, centre=(0, 1.685, 0.178), rot=(-0.05, 0, 0.05), cols=12, rows=3, bevel=0.004)
    m.put(o, lambda p: mix(0x4c5358, 0x7a3a1c, np.clip(0.2 + 1.2 * fbm(p, 13, 3, 4), 0, 1)), 'steel', 'head', wear=0)
    for s in (-1, 1):
        m.put(L.box('slit', (0.058, 0.014, 0.012), (s * 0.05, 1.692 + s * 0.002, 0.174 - 0.0), rot=(-0.05, s * 0.4, 0.05 - s * 0.12), bevel=0.004), 0xff5a1a, 'glow', 'head')
        for y in (1.65, 1.72):
            m.put(K.ball((s * 0.118, y + s * 0.005, 0.115), 0.0135, 8), 0x8a8f95, 'metal', 'head')
    m.put(L.box('jawplate', (0.13, 0.05, 0.04), (0, 1.565, 0.165), rot=(0.25, 0, 0), bevel=0.012), 0x4c5358, 'steel', 'head')
    for i in range(5):
        m.put(L.box('grille', (0.008, 0.036, 0.01), ((i - 2) * 0.022, 1.564, 0.187), rot=(0.25, 0, 0), bevel=0.002), 0x14100f, 'rubber', 'head')

    # Plates that fitted once: bolted through, the skin grown over their rims.
    rust = lambda p: mix(0x53595c, 0x7a3a1c, np.clip(0.25 + 1.25 * fbm(p, 9, 3, 11), 0, 1))
    def plate(pts, bone_, bolts):
        m.put(K.refine(hull(pts, 0.009), 0.04), rust, 'steel', bone_, wear=0.3)
        for q in bolts:
            m.put(K.ball(q, 0.018, 8), 0x7d8388, 'metal', bone_)
            m.put(L.lathe('sore', [(-0.012, 0.03), (0.0, 0.032), (0.006, 0.02)], q, 'z', 12), raw, 'wet', bone_)
    plate([(0.05, 1.45, 0.17), (0.30, 1.46, 0.11), (0.33, 1.29, 0.17), (0.10, 1.24, 0.245), (0.05, 1.45, 0.20), (0.30, 1.46, 0.145), (0.33, 1.29, 0.205), (0.10, 1.24, 0.28)], 'chest', [(0.085, 1.425, 0.215), (0.285, 1.435, 0.165), (0.30, 1.31, 0.212), (0.125, 1.27, 0.268)])
    x = SX
    plate([(x - 0.10, 1.555, 0.10), (x - 0.10, 1.555, -0.13), (x + 0.10, 1.51, 0.12), (x + 0.10, 1.51, -0.15), (x + 0.175, 1.31, 0.12), (x + 0.175, 1.31, -0.14), (x - 0.09, 1.52, 0.10), (x + 0.145, 1.30, 0.11), (x + 0.145, 1.30, -0.13)], 'upperR', [(x + 0.02, 1.543, 0.085), (x + 0.145, 1.42, 0.105)])
    m.put(L.ring('girdle', (0, 0.835, 0.0), (0.285, 0.215), 0.07, 0.016, segments=40), 0x3a2a20, 'leather', 'hips')
    m.put(L.box('hook', (0.10, 0.09, 0.02), (0, 0.835, 0.236), bevel=0.012), rust, 'steel', 'hips')

    # Right arm: thick as a leg. Left arm: a club that swallowed its hand.
    f = Field()
    f.limb([(x - 0.06, 1.41, -0.01), (x, 1.36, 0), (x + 0.02, 1.2, 0), (x + 0.005, 1.06, 0.0), (x, 0.95, 0.01), (x, 0.82, 0.015)], [0.14, 0.135, 0.125, 0.10, 0.105, 0.068], blend=0.04)
    f.push(lambda p: -0.007 * fbm(p, 12, 2, 6) - 0.006 * ridges(p, 9, 5))
    m.put(sculpt(f, (x - 0.24, 0.74, -0.18), (x + 0.2, 1.58, 0.18), 0.0085, 2400), hide, 'skin', ['chest', 'upperR', 'foreR'])
    f = Field()
    f.limb([(-x + 0.05, 1.42, -0.01), (-x, 1.36, 0), (-x - 0.03, 1.2, 0), (-x - 0.015, 1.05, 0.0)], [0.16, 0.155, 0.15, 0.135], blend=0.04)
    f.limb([(-x - 0.015, 1.05, 0), (-x - 0.03, 0.88, 0.02), (-x - 0.02, 0.66, 0.04), (-x - 0.01, 0.55, 0.05)], [0.13, 0.16, 0.185, 0.15], blend=0.05)
    for q, r_ in (((-x - 0.17, 0.72, 0.05), 0.08), ((-x + 0.08, 0.58, 0.14), 0.085), ((-x - 0.06, 0.60, -0.10), 0.085), ((-x - 0.12, 0.93, -0.06), 0.075), ((-x - 0.03, 0.80, 0.17), 0.07)):
        f.add(E, q, (r_, r_, r_), blend=0.04)
    f.push(lambda p: -0.012 * fbm(p, 11, 3, 6) - 0.007 * ridges(p, 9, 5))
    club = lambda p: mix(hide(p), raw, np.clip(K.smooth01(0.85, 0.5, p[:, 1]) * (0.55 + 0.7 * fbm(p, 12, 3, 9)), 0, 1))
    m.put(sculpt(f, (-x - 0.32, 0.36, -0.26), (-x + 0.24, 1.62, 0.30), 0.009, 4600), club, 'skin', ['chest', 'upperL', 'foreL'])
    for q, d in (((-x - 0.18, 0.62, 0.06), (-0.11, -0.05, 0.02)), ((-x - 0.10, 0.54, 0.17), (-0.03, -0.05, 0.12)), ((-x + 0.06, 0.50, 0.13), (0.04, -0.09, 0.08)), ((-x - 0.04, 0.45, 0.02), (-0.01, -0.12, 0.01)), ((-x - 0.13, 0.52, -0.09), (-0.07, -0.08, -0.05)), ((-x - 0.20, 0.80, 0.0), (-0.12, 0.02, -0.02)), ((-x - 0.10, 0.78, 0.18), (-0.04, 0.0, 0.10))):
        q, d = np.array(q), np.array(d)
        m.put(cable([tuple(q - d * 0.35), tuple(q + d * 0.45 + np.array((0, 0.01, 0))), tuple(q + d * 1.15)], [0.034, 0.024, 0.002], 9), lambda p, q=q: mix(raw, bone, np.clip(np.linalg.norm(p - q, axis=1) / 0.05, 0, 1)), 'bone', 'foreL')
    for i, (y, tilt) in enumerate(((0.98, 0.14), (0.93, -0.16), (0.885, 0.1))):
        pts = [(-x - 0.03 + math.cos(t) * 0.172, y + math.sin(t + i) * tilt * 0.17, 0.02 + math.sin(t) * 0.175) for t in np.linspace(0, math.tau, 26)]
        for j, (u, v) in enumerate(zip(pts, pts[1:])):
            u, v = np.array(u), np.array(v)
            m.put(L.box('link', (0.018 if j % 2 else 0.03, 0.03 if j % 2 else 0.016, float(np.linalg.norm(v - u)) * 1.15), tuple((u + v) / 2), rot=(0, math.atan2(*(v - u)[[0, 2]]), 0), bevel=0.005, segments=1), 0x5a5550, 'steel', 'foreL')
    K.gloves(m, hide, 'skin', scale=1.6)
    # Legs under it, short and planted; the last of the trousers.
    f = Field()
    f.add(E, (0, 0.88, 0), (0.27, 0.11, 0.18))
    for s in (-1, 1):
        f.limb([(s * 0.16, 0.84, 0), (s * HX, 0.62, 0.01), (s * HX, 0.42, 0.012), (s * HX, 0.24, -0.005), (s * HX, 0.08, 0.0)], [0.155, 0.145, 0.11, 0.115, 0.085], blend=0.05)
        for k_ in (-1, 0, 1):
            f.limb([(s * HX, 0.06, 0.03), (s * HX + k_ * 0.055, 0.04, 0.155)], [0.07, 0.034], blend=0.025)
    f.push(lambda p: -0.007 * fbm(p, 10, 3, 6) - 0.006 * ridges(p, 8, 5))
    f.cut(B, (0, -0.1, 0), (1, 0.1, 1))
    m.put(sculpt(f, (-0.46, -0.01, -0.25), (0.46, 1.02, 0.28), 0.0095, 4400), lambda p: mix(hide(p), 0x3a2a22, K.smooth01(0.2, 0.0, p[:, 1]) * 0.8), 'skin', K.LEGS + ['footL', 'footR'])
    f = Field()
    def rags(p):
        s_ = np.where(p[..., 0] < 0, -1.0, 1.0)
        t = np.clip((0.86 - p[..., 1]) / 0.4, 0, 1)
        r = 0.175 - 0.02 * t
        d = np.abs(np.hypot(p[..., 0] - s_ * (0.15 + 0.05 * t), p[..., 2]) - r) - 0.009
        ang = np.arctan2(p[..., 0] - s_ * HX, p[..., 2])
        hem = 0.47 + 0.06 * np.sin(ang * 5 + s_) + 0.03 * np.sin(ang * 13)
        d = np.maximum(d, hem - p[..., 1])
        d = np.maximum(d, p[..., 1] - 0.86)
        return np.where(np.abs(p[..., 0]) < 0.012, np.maximum(d, 0.012 - np.abs(p[..., 0])), d) * 0.8
    f.add(rags); f.push(cloth(0.008, (10, 6, 10), 4))
    m.put(sculpt(f, (-0.44, 0.34, -0.26), (0.44, 0.90, 0.26), 0.009, 3000), lambda p: mix(0x3d4438, 0x231c18, np.clip(0.35 + fbm(p, 9), 0, 1)), 'cloth', K.LEGS)
    m.put(L.ring('band', (x + 0.02, 1.235, 0.0), (0.135, 0.135), 0.06, 0.01, segments=26), 0xa3222e, 'cloth', 'upperR')
    return m
