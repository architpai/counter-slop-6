"""RECRUIT: the basic rifleman. Three-shot bursts, seen more than anyone else."""

import math

import numpy as np

import kit as K
from kit import B, E, R, Field, L, Model, cable, cloth, fbm, mix, noise, ridges, rgb, sculpt


# ------------------------------------------------------------------ A: still strapped into the gaming chair

def a():
    m = Model('grunt-a', L.humanoid_bones(1.0))
    hoodie, sweats, red, black = 0x8d8f94, 0x3b3e46, 0xc4202c, 0x17181b

    f = Field()
    f.add(E, (0, 1.06, 0.01), (0.185, 0.17, 0.145))
    f.add(E, (0, 1.28, 0.0), (0.205, 0.17, 0.135), blend=0.06)
    f.add(E, (0, 0.96, 0.0), (0.18, 0.085, 0.14), blend=0.04)
    for s in (-1, 1):
        f.add(E, (s * 0.17, 1.38, 0), (0.085, 0.075, 0.08), blend=0.05)
    f.add(B, (0, 1.015, 0.13), (0.115, 0.065, 0.035), 0.03, blend=0.02)
    f.push(cloth(0.008, (9, 6, 9), 2))
    f.cut(B, (0, 0.80, 0), (0.19, 0.1, 0.4), blend=0.01)
    m.put(sculpt(f, (-0.42, 0.78, -0.24), (0.42, 1.52, 0.26), 0.0085, 3800), hoodie, 'cloth', K.TRUNK)
    K.sleeves(m, hoodie, (0.077, 0.066, 0.065, 0.05), puff=0.016)

    f = Field()
    f.add(E, (0, 0.92, 0), (0.17, 0.11, 0.125))
    for s in (-1, 1):
        f.limb([(s * 0.1, 0.87, 0), (s * 0.13, 0.62, 0.01), (s * 0.13, 0.42, 0.012), (s * 0.13, 0.2, 0.0), (s * 0.13, 0.13, 0.0)], [0.1, 0.09, 0.077, 0.074, 0.056], blend=0.04)
    f.push(cloth(0.009, (10, 6, 10), 4))
    m.put(sculpt(f, (-0.3, 0.07, -0.2), (0.3, 1.02, 0.2), 0.008, 3200), sweats, 'cloth', K.LEGS)

    # Hood up, face in shadow, monitor glare on the glasses.
    f = Field()
    f.add(E, (0, 1.665, -0.015), (0.15, 0.17, 0.155))
    f.add(E, (0, 1.53, 0.0), (0.16, 0.065, 0.13), blend=0.05)
    f.add(E, (0, 1.80, -0.09), (0.07, 0.05, 0.08), blend=0.05)
    f.cut(E, (0, 1.65, 0.125), (0.098, 0.125, 0.12), blend=0.015)
    f.push(cloth(0.005, (10, 9, 10), 8))
    m.put(sculpt(f, (-0.22, 1.44, -0.22), (0.22, 1.88, 0.2), 0.0075, 2600), hoodie, 'cloth', ['head', 'chest'])
    f = Field()
    f.add(E, (0, 1.65, 0.01), (0.105, 0.13, 0.11))
    f.add(E, (0, 1.63, 0.108), (0.014, 0.022, 0.018), blend=0.02)
    f.add(E, (0, 1.565, 0.07), (0.045, 0.03, 0.035), blend=0.03)
    m.put(sculpt(f, (-0.13, 1.5, -0.12), (0.13, 1.8, 0.14), 0.007, 1100), lambda p: mix(0x9a705c, 0x5f4337, K.smooth01(0.68, 0.53, p[:, 1] - 1.0)), 'skin', 'head')
    for s in (-1, 1):
        m.put(L.box('lens', (0.078, 0.052, 0.012), (s * 0.047, 1.672, 0.124), rot=(0, s * 0.18, 0), bevel=0.012), 0x8df3ff, 'glow', 'head')
        m.put(L.box('frame', (0.09, 0.064, 0.01), (s * 0.047, 1.672, 0.118), rot=(0, s * 0.18, 0), bevel=0.014), black, 'polymer', 'head')
    m.put(cable([(-0.03, 1.587, 0.105), (0, 1.578, 0.112), (0.03, 1.584, 0.106)], 0.005, 6), 0x3a1d1a, 'skin', 'head')

    # Headset over the hood: fat cups with a light ring, a boom mic.
    m.put(cable([(-0.165, 1.70, -0.01), (-0.135, 1.83, -0.015), (0, 1.878, -0.02), (0.135, 1.83, -0.015), (0.165, 1.70, -0.01)], 0.02, 10, flat=1.5), black, 'polymer', 'head')
    for s in (-1, 1):
        cup = lambda pts: L.lathe('cup', pts, (s * 0.15, 1.655, 0.0), 'x', 24, scale=(1.0, 1.18))
        o = [(k * s, r) for k, r in ((0.0, 0.058), (0.02, 0.064), (0.045, 0.062), (0.056, 0.05))]
        m.put(cup(o), black, 'polymer', 'head')
        m.put(cup([(k * s, r) for k, r in ((0.052, 0.052), (0.058, 0.052), (0.058, 0.038), (0.052, 0.038))]), 0xff2a4a, 'glow', 'head')
    m.put(cable([(-0.19, 1.63, 0.03), (-0.17, 1.575, 0.12), (-0.06, 1.562, 0.165)], 0.0065, 6), black, 'polymer', 'head')
    m.put(K.ball((-0.055, 1.562, 0.165), (0.02, 0.014, 0.014), 12), 0x2a2b2f, 'rubber', 'head')

    # The racing chair's back: a tall bucket with shoulder wings and red bolsters, still belted on.
    def shellpiece(outline, depth, z, colour, fin='leather', bend=0.55, bevel=0.012, rows=0.05):
        o = L.panel('p', outline, depth, bevel=bevel, centre=(0, 0, z))
        K.refine(o, rows)
        q = L.game_coords(o)
        q[:, 2] += bend * q[:, 0] ** 2 + 0.05 * np.clip((q[:, 1] - 1.2), 0, 1)
        L.set_game_coords(o, q)
        L.W.smooth(o, 40)
        m.put(o, colour, fin, 'torso')
    half = [(0.17, 0.78), (0.235, 0.86), (0.25, 1.05), (0.225, 1.2), (0.30, 1.33), (0.325, 1.47), (0.28, 1.60), (0.20, 1.68), (0.215, 1.86), (0.165, 1.985), (0.07, 2.02)]
    outline = half + [(-x, y) for x, y in reversed(half)]
    shellpiece(outline, 0.07, -0.235, black)
    inner = [(0.10, 0.84), (0.135, 1.05), (0.12, 1.3), (0.15, 1.5), (0.11, 1.66), (0.12, 1.86), (0.06, 1.955)]
    shellpiece(inner + [(-x, y) for x, y in reversed(inner)], 0.03, -0.262 - 0.025, 0x232428, bevel=0.01)
    for s in (-1, 1):
        wing = [(0.145, 0.86), (0.215, 0.92), (0.23, 1.06), (0.20, 1.2), (0.28, 1.35), (0.30, 1.46), (0.262, 1.575), (0.185, 1.6), (0.165, 1.35), (0.15, 1.1)]
        for z in (-0.198, -0.272):
            pts = [(s * x, y) for x, y in wing]
            shellpiece(pts if s > 0 else pts[::-1], 0.022, z, red, bevel=0.009)
        top = [(0.135, 1.73), (0.185, 1.74), (0.19, 1.86), (0.15, 1.95), (0.09, 1.97), (0.12, 1.85)]
        for z in (-0.198, -0.272):
            pts = [(s * x, y) for x, y in top]
            shellpiece(pts if s > 0 else pts[::-1], 0.018, z, red, bevel=0.007)
        # Belts over the shoulders and round the waist.
        m.put(L.strap('belt', [(s * 0.13, 1.46, -0.17), (s * 0.13, 1.478, -0.06), (s * 0.125, 1.45, 0.07), (s * 0.115, 1.36, 0.142), (s * 0.085, 1.24, 0.163), (s * 0.03, 1.12, 0.17)], 0.042, 0.008, None, (0, 0.5, 1)), red, 'cloth', 'chest')
    m.put(L.ring('lapbelt', (0, 0.955, 0.0), (0.2, 0.158), 0.045, 0.01, segments=32), red, 'cloth', 'hips')
    m.put(L.box('buckle', (0.07, 0.058, 0.022), (0, 1.12, 0.178), bevel=0.01), 0xb9bdc2, 'metal', 'torso')
    m.put(L.box('release', (0.03, 0.03, 0.012), (0, 1.12, 0.192), bevel=0.006), red, 'polymer', 'torso')
    m.put(K.ball((0, 1.72, -0.165), (0.115, 0.05, 0.045), 18), red, 'leather', 'torso')

    # The gas lift and the five-star base, dragged along behind.
    m.put(L.box('tilt', (0.2, 0.05, 0.2), (0, 0.86, -0.32), rot=(0.3, 0, 0), bevel=0.012), 0x2a2b2f, 'polymer', 'hips')
    hub = np.array((0, 0.62, -0.47))
    m.put(L.tube('lift', (0, 0.86, -0.33), tuple(hub), 0.028, 16), 0x8a8f95, 'metal', 'hips')
    axis = np.array((0, -0.24, -0.14)) / math.hypot(0.24, 0.14)
    u, v = np.array((1.0, 0, 0)), np.cross(axis, (1.0, 0, 0))
    m.put(K.ball(tuple(hub), 0.05, 14), black, 'polymer', 'hips')
    for k in range(5):
        an = math.tau * k / 5 + 0.3
        d = math.cos(an) * u + math.sin(an) * v
        tip = hub + d * 0.27 + axis * 0.05
        m.put(cable([tuple(hub), tuple(hub + d * 0.14 + axis * 0.012), tuple(tip)], [0.03, 0.024, 0.017], 8, flat=0.8), 0x26272b, 'polymer', 'hips')
        w = tip + axis * 0.035
        side = np.cross(d, axis)
        m.put(L.tube('caster', tuple(w - side * 0.022), tuple(w + side * 0.022), 0.034, 16), red, 'rubber', 'hips')

    # The keyboard is the chest plate; its keys still light up.
    board = dict(centre=(0, 1.27, 0.178), rot=(-0.12, 0, 0.1))
    mount = L.game_matrix(**board)
    def onboard(o, colour, fin):
        o.data.transform(mount)
        m.put(o, colour, fin, 'chest')
    onboard(L.box('board', (0.37, 0.135, 0.022), (0, 0, 0), bevel=0.006), black, 'polymer')
    hues = [0xff2a4a, 0xff7a1a, 0xffd21a, 0x3cff6a, 0x2ad4ff, 0x6a5cff, 0xd13cff]
    rows = [(0.045, 14, 0), (0.022, 14, 0.004), (0.0, 13, 0.008), (-0.023, 12, 0.012)]
    for y, n, off in rows:
        for i in range(n):
            x = -0.165 + off + i * 0.0245
            onboard(L.box('key', (0.0195, 0.0185, 0.012), (x, y, 0.014), bevel=0.003, segments=1), hues[int((x + 0.17) / 0.34 * 6.99) % 7] if (i * 7 + n) % 5 < 3 else 0x2c2d33,
                    'glow' if (i * 7 + n) % 5 < 3 else 'polymer')
    onboard(L.box('space', (0.13, 0.0185, 0.012), (0, -0.046, 0.014), bevel=0.003, segments=1), 0x2ad4ff, 'glow')
    for x in (-0.14, -0.1, 0.1, 0.14):
        onboard(L.box('mod', (0.028, 0.0185, 0.012), (x, -0.046, 0.014), bevel=0.003, segments=1), 0x2c2d33, 'polymer')
    # Its cable runs to the mouse, holstered on the hip.
    m.put(cable([(0.17, 1.28, 0.17), (0.235, 1.2, 0.13), (0.22, 1.05, 0.12), (0.21, 0.94, 0.09)], 0.006, 6), black, 'rubber', 'torso')
    m.put(K.ball((0.215, 0.90, 0.075), (0.032, 0.05, 0.042), 16), 0x26272c, 'polymer', 'hips')
    m.put(L.box('wheel', (0.008, 0.02, 0.008), (0.215, 0.925, 0.112), bevel=0.002), 0x3cff6a, 'glow', 'hips')
    # Energy drinks where the magazines go.
    for i, (an, tone) in enumerate(((-0.95, 0x39d353), (-0.55, 0xd9e021), (-0.18, 0x39d353), (0.2, 0xff5a1a))):
        x, z = math.sin(an) * 0.215, math.cos(an) * 0.172
        m.put(L.lathe('can', [(-0.062, 0.02), (-0.056, 0.0265), (0.05, 0.0265), (0.06, 0.021)], (x, 0.955, z), 'y', 16), tone, 'metal', 'hips')
        m.put(L.lathe('lid', [(0.06, 0.021), (0.064, 0.021)], (x, 0.955, z), 'y', 16), 0xc9ccd0, 'metal', 'hips')
        m.put(L.lathe('stripe', [(-0.012, 0.0272), (0.016, 0.0272)], (x, 0.955, z), 'y', 16), black, 'paint', 'hips')

    K.gloves(m, 0x9a705c, 'skin')
    # Socks and slides: nobody expected to get up.
    for s, side in ((-1, 'L'), (1, 'R')):
        x = s * 0.13
        f = Field()
        f.add(E, (x, 0.07, 0.06), (0.046, 0.04, 0.1))
        f.limb([(x, 0.07, 0.0), (x, 0.19, 0.0)], [0.045, 0.046], blend=0.03)
        m.put(sculpt(f, (x - 0.08, 0.02, -0.08), (x + 0.08, 0.26, 0.2), 0.006, 700), lambda p: mix(0xe9e7e1, 0xc4202c, ((p[:, 1] > 0.145) & (p[:, 1] < 0.165)).astype(float)), 'cloth', [f'shin{side}', f'foot{side}'])
        pts = [(math.cos(t) * 0.058, 0.055 + math.sin(t) * 0.135) for t in np.linspace(0, math.tau, 20, endpoint=False)]
        sole = L.obj_from('slide', [(x + u, y, v) for y in (0.0, 0.036) for u, v in pts], [list(range(20)), list(range(20, 40)), *[[k, (k + 1) % 20, 20 + (k + 1) % 20, 20 + k] for k in range(20)]])
        L.W.bevel(sole, 0.008, 2, 35); L.W.apply_all(sole)
        m.put(sole, black, 'rubber', f'foot{side}')
        m.put(L.strap('band', [(x - 0.056, 0.03, 0.09), (x - 0.05, 0.09, 0.09), (x, 0.119, 0.088), (x + 0.05, 0.09, 0.09), (x + 0.056, 0.03, 0.09)], 0.075, 0.01, None, (0, 1, 0)), red, 'rubber', f'foot{side}')
    K.armband(m, 1.2, r=0.083)
    return m


# ------------------------------------------------------------------ B: the conscript

def b():
    m = Model('grunt-b', L.humanoid_bones(1.0))
    coat, leather, steel, mask = 0x5d6350, 0x4a3324, 0x3d4640, 0xb7ab8c

    # A greatcoat to the shins, buttoned at the chest and flying open below.
    f = Field()
    f.add(E, (0, 1.25, 0.0), (0.195, 0.2, 0.125))
    f.add(E, (0, 1.03, 0.0), (0.165, 0.14, 0.12), blend=0.07)
    for s in (-1, 1):
        f.add(E, (s * 0.165, 1.39, 0), (0.08, 0.07, 0.075), blend=0.05)

    def skirt(p):
        t = np.clip((0.99 - p[..., 1]) / 0.6, 0, 1)
        r = 0.158 + 0.15 * t
        ang = np.arctan2(p[..., 0], p[..., 2])
        r = r + 0.016 * t * np.sin(ang * 9 + 1.3) + 0.008 * t * np.sin(ang * 17)
        rho = np.hypot(p[..., 0], p[..., 2] * (1.25 - 0.2 * t))
        shell = np.abs(rho - r) - 0.009
        shell = np.maximum(shell, p[..., 1] - 1.0)
        shell = np.maximum(shell, 0.40 + 0.02 * np.sin(ang * 5) - p[..., 1])
        # Open down the front, wider at the hem.
        gap = 0.012 + 0.22 * t
        return np.maximum(shell, np.where(p[..., 2] > 0, gap - np.abs(p[..., 0]), -1)) * 0.8
    f.add(skirt, blend=0.02)
    f.push(cloth(0.006, (8, 5, 8), 12))
    dirt = lambda p: mix(coat, 0x4a4030, K.smooth01(0.85, 0.42, p[:, 1]) * (0.5 + 0.5 * fbm(p, 14, 3, 4)))
    m.put(sculpt(f, (-0.40, 0.36, -0.36), (0.40, 1.52, 0.36), 0.0085, 7000), dirt, 'cloth', K.TRUNK + ['thighL', 'thighR'])
    K.sleeves(m, coat, (0.077, 0.067, 0.066, 0.064), seed=12)
    # Lapels, buttons, cuffs, collar.
    for s in (-1, 1):
        o = L.panel('lapel', [(s * 0.012, 1.16), (s * 0.115, 1.3), (s * 0.085, 1.335), (s * 0.10, 1.4), (s * 0.055, 1.45), (s * 0.02, 1.3)][::s], 0.014, bevel=0.004, centre=(0, 0, 0.128), rot=(-0.05, s * 0.12, 0))
        m.put(o, 0x4c5142, 'cloth', 'chest')
        for y in (1.13, 1.05, 0.97):
            m.put(L.lathe('button', [(0, 0.013), (0.006, 0.012), (0.009, 0.004)], (s * 0.052, y, 0.119), 'z', 12), 0xa88a4a, 'metal', 'torso')
        m.put(L.ring('cuff', (s * 0.262, 0.875, 0.012), (0.074, 0.071), 0.07, 0.007, segments=20), 0x4c5142, 'cloth', 'foreL' if s < 0 else 'foreR')
    f = Field()
    f.add(K.torus, (0, 1.50, -0.005), (0, 1, 0.25), 0.115, 0.035)
    f.add(K.torus, (0, 1.55, -0.02), (0, 1, 0.3), 0.125, 0.018, blend=0.03)
    f.cut(B, (0, 1.55, 0.2), (0.05, 0.1, 0.12), blend=0.02)
    m.put(sculpt(f, (-0.18, 1.42, -0.18), (0.18, 1.63, 0.16), 0.007, 1400), 0x4c5142, 'cloth', 'chest')

    f = Field()
    f.add(E, (0, 0.92, 0), (0.15, 0.1, 0.11))
    for s in (-1, 1):
        f.limb([(s * 0.1, 0.87, 0), (s * 0.13, 0.6, 0.01), (s * 0.13, 0.43, 0.01), (s * 0.13, 0.3, 0.0)], [0.085, 0.085, 0.072, 0.06], blend=0.04)
    f.push(cloth(0.006, (10, 7, 10), 14))
    m.put(sculpt(f, (-0.28, 0.24, -0.18), (0.28, 1.0, 0.18), 0.0085, 2200), 0x464a3e, 'cloth', K.LEGS)
    # Puttees: cloth wound up the shins.
    for s, side in ((-1, 'L'), (1, 'R')):
        for i in range(8):
            y = 0.155 + i * 0.027
            r = 0.05 + 0.014 * math.sin((i + 1) / 9 * math.pi)
            m.put(L.ring('wrap', (s * 0.13, y, -0.005), (r, r * 1.05), 0.031, 0.006, segments=18, rot=(0.1 * (1 if i % 2 else -1), 0, 0.16)), 0x7a7460, 'cloth', f'shin{side}')
    K.boots(m, 0x2f241b, height=0.17, length=0.285, width=0.055)

    # The gas mask: a pale hood, two amber portholes, the hose to its canister.
    f = Field()
    f.add(E, (0, 1.655, 0.0), (0.118, 0.145, 0.125))
    f.add(E, (0, 1.60, 0.065), (0.075, 0.075, 0.075), blend=0.04)
    f.add(E, (0, 1.53, 0.0), (0.095, 0.07, 0.09), blend=0.04)
    f.push(cloth(0.004, (14, 12, 14), 20))
    m.put(sculpt(f, (-0.16, 1.46, -0.15), (0.16, 1.83, 0.17), 0.0068, 2200), lambda p: mix(mask, 0x6f6348, 0.6 * K.smooth01(1.6, 1.5, p[:, 1]) + 0.3 * np.clip(fbm(p, 20), 0, 1)), 'leather', 'head')
    for s in (-1, 1):
        yaw = s * 0.32
        c = (s * 0.052, 1.675, 0.108)
        m.put(L.lathe('rim', [(0, 0.045), (0.02, 0.045), (0.027, 0.041), (0.027, 0.033), (0.012, 0.033)], c, 'z', 24, rot=(0, yaw, 0)), 0x9a7b3e, 'metal', 'head')
        m.put(L.lathe('glass', [(0.012, 0.034), (0.018, 0.028), (0.022, 0.0)], c, 'z', 24, rot=(0, yaw, 0)), 0xffa21f, 'glow', 'head')
    m.put(L.lathe('valve', [(0, 0.036), (0.03, 0.036), (0.034, 0.03), (0.05, 0.028)], (0, 1.585, 0.125), 'z', 20, rot=(0.35, 0, 0)), 0x4a4f4a, 'metal', 'head')
    hose = [(0, 1.57, 0.165), (0.0, 1.49, 0.215), (0.02, 1.38, 0.205), (0.055, 1.28, 0.165)]
    m.put(cable(hose, 0.02, 10), 0x2c2b28, 'rubber', 'chest')
    path = K.catmull(hose, 8)
    for q, r in zip(path[1:-1], path[2:]):
        d = r - q
        o = L.tube('rib', tuple(q), tuple(q + d / np.linalg.norm(d) * 0.007), 0.0265, 12)
        m.put(o, 0x35342f, 'rubber', 'chest')
    m.put(L.lathe('canister', [(-0.07, 0.05), (-0.064, 0.058), (0.064, 0.058), (0.07, 0.05)], (0.07, 1.2, 0.145), 'y', 20, scale=(1, 0.75)), 0x59614d, 'paint', 'torso')
    m.put(L.lathe('stencil', [(-0.02, 0.0592), (0.01, 0.0592)], (0.07, 1.2, 0.145), 'y', 20, scale=(1, 0.75)), 0xa3222e, 'paint', 'torso')

    # A wide-brimmed steel hat, dented and chipped, one white stripe.
    dome = [(-0.002, 0.226), (0.004, 0.228), (0.018, 0.19), (0.032, 0.152), (0.07, 0.143), (0.105, 0.115), (0.128, 0.066), (0.136, 0.0)]
    o = L.lathe('hat', dome, (0, 1.735, 0.0), 'y', 40, scale=(1, 1.08), rot=(0.1, 0, 0.03))
    q = L.game_coords(o)
    q[:, 1] -= 0.10 * np.clip(np.abs(q[:, 0]) - 0.13, 0, 1)
    q += 0.004 * noise(q, 14, 3)[:, None]
    L.set_game_coords(o, q)
    def hat(p):
        c = mix(steel, 0x6b3f28, np.clip(fbm(p, 24, 3, 9) * 1.4 - 0.25, 0, 0.8))
        return mix(c, 0xd9d6cb, ((np.abs(p[:, 0] + 0.02) < 0.016) & (p[:, 1] > 1.765)) * 0.85)
    m.put(K.refine(o, 0.03), hat, 'steel', 'head', wear=0)
    m.put(cable([(-0.125, 1.75, 0.03), (-0.118, 1.6, 0.05), (0, 1.52, 0.09), (0.118, 1.6, 0.05), (0.125, 1.75, 0.03)], 0.008, 6, flat=0.4), leather, 'leather', 'head')

    # Pack, bedroll above the shoulders, a spade, the crossed belts and six fat pouches.
    m.put(L.box('pack', (0.30, 0.34, 0.13), (0, 1.22, -0.195), bevel=0.028, segments=3), 0x6f6547, 'cloth', 'torso')
    m.put(L.box('flap', (0.31, 0.15, 0.145), (0, 1.335, -0.197), bevel=0.03, segments=3), 0x7b7050, 'cloth', 'torso')
    f = Field()
    f.add(R, (-0.25, 1.475, -0.2), (0.25, 1.4751, -0.2), 0.082, 0.082)
    f.push(lambda p: 0.007 * np.sin(np.hypot(p[..., 1] - 1.475, p[..., 2] + 0.2) * 260) * (np.abs(p[..., 0]) > 0.24))
    f.keep(B, (0, 1.475, -0.2), (0.275, 0.12, 0.12), blend=0.012)
    f.push(cloth(0.005, (5, 14, 14), 30))
    m.put(sculpt(f, (-0.34, 1.37, -0.31), (0.34, 1.59, -0.09), 0.0075, 2200), 0x8a7f5e, 'cloth', 'torso')
    for s in (-1, 1):
        m.put(L.ring('tie', (s * 0.14, 1.475, -0.2), (0.086, 0.086), 0.026, 0.007, axis='x', segments=20), leather, 'leather', 'torso')
        m.put(L.strap('brace', [(s * 0.12, 1.43, -0.13), (s * 0.13, 1.475, -0.04), (s * 0.13, 1.45, 0.07), (s * 0.125, 1.33, 0.137), (s * 0.12, 1.15, 0.142), (s * 0.11, 1.0, 0.132)], 0.034, 0.008, None, (0, 0.4, 1)), leather, 'leather', 'chest')
    m.put(L.ring('belt', (0, 0.985, 0.0), (0.176, 0.135), 0.05, 0.01, segments=32), leather, 'leather', 'hips')
    m.put(L.box('plate', (0.07, 0.055, 0.012), (0, 0.985, 0.146), bevel=0.008), 0xa88a4a, 'metal', 'hips')
    for an in (-0.98, -0.62, 0.62, 0.98):
        x, z = math.sin(an) * 0.182, math.cos(an) * 0.15
        m.put(L.box('pouch', (0.066, 0.085, 0.052), (x, 0.965, z + 0.012), rot=(0, an, 0), bevel=0.012), leather, 'leather', 'hips')
        m.put(L.box('lid', (0.07, 0.035, 0.058), (x, 1.0, z + 0.013), rot=(0, an, 0), bevel=0.01), 0x573d2b, 'leather', 'hips')
    m.put(L.tube('handle', (-0.17, 1.5, -0.285), (-0.10, 0.98, -0.285), 0.013, 10), 0x7a5a38, 'wood', 'torso')
    m.put(L.panel('spade', [(-0.055, -0.1), (0, -0.15), (0.055, -0.1), (0.06, 0.05), (-0.06, 0.05)], 0.012, centre=(-0.088, 0.91, -0.285), rot=(0, 0, 0.13), bevel=0.004), 0x4f5652, 'steel', 'torso')
    K.gloves(m, 0x3b2a1f)
    K.armband(m, 1.21, r=0.084)
    return m


# ------------------------------------------------------------------ C: the husk

def c():
    m = Model('grunt-c', L.humanoid_bones(1.0))
    pale, bruise, raw, bone = 0xa79f92, 0x6b5560, 0x6e1a1c, 0xd8ccb0

    def flesh(p):
        c = mix(pale, bruise, np.clip(0.35 + 0.9 * fbm(p, 7, 3, 2), 0, 1) * 0.75)
        c = mix(c, 0x3d2836, ridges(p, 16, 5) * 0.55)
        # The gun arm is raw where it stopped being an arm.
        arm = K.smooth01(1.16, 0.98, p[:, 1]) * (p[:, 0] > 0.17) * (p[:, 1] > 0.68)
        return mix(c, raw, np.clip(arm * (0.7 + 0.5 * noise(p, 22, 4)), 0, 1))

    # Starved: a cage of ribs over nothing, shoulders pulled forward, a spine you can count.
    f = Field()
    f.add(E, (0, 1.27, -0.015), (0.165, 0.17, 0.115))
    f.add(E, (0, 1.02, -0.01), (0.092, 0.17, 0.068), blend=0.05)
    f.add(E, (0, 0.90, -0.005), (0.135, 0.075, 0.09), blend=0.05)
    for s in (-1, 1):
        f.add(E, (s * 0.10, 0.93, 0.03), (0.035, 0.055, 0.04), blend=0.03)
        f.add(R, (s * 0.02, 1.43, 0.06), (s * 0.235, 1.4, 0.02), 0.018, 0.022, blend=0.03)
        f.limb([(s * 0.14, 1.42, -0.02), (s * 0.25, 1.375, 0)], [0.05, 0.06], blend=0.04)
        for i in range(6):
            y = 1.385 - i * 0.047
            f.limb([(s * 0.03, y - 0.015, 0.118 - i * 0.004), (s * 0.115, y - 0.022, 0.078), (s * 0.158, y + 0.005, -0.005), (s * 0.11, y + 0.04, -0.088), (s * 0.02, y + 0.055, -0.112)], [0.0105] * 5, blend=0.013)
    for i in range(13):
        f.add(E, (0, 0.92 + i * 0.048, -0.08 - 0.045 * math.sin(i / 12 * math.pi)), (0.016, 0.016, 0.026), blend=0.012)
    # Three slits up the breastbone, one per shot of the burst.
    for i in range(3):
        f.cut(E, (0, 1.375 - i * 0.075, 0.115), (0.05, 0.0165, 0.055), blend=0.012)
    f.limb([(0, 1.42, -0.03), (0, 1.52, 0.015), (0, 1.6, 0.05)], [0.055, 0.046, 0.05], blend=0.04)
    # Left arm: long, too many joints' worth of forearm.
    f.limb([(-0.25, 1.375, 0), (-0.262, 1.22, -0.004), (-0.262, 1.06, -0.012)], [0.05, 0.036, 0.034], blend=0.03)
    f.limb([(-0.262, 1.06, -0.012), (-0.264, 0.92, 0.0), (-0.262, 0.76, 0.02), (-0.262, 0.70, 0.03)], [0.034, 0.04, 0.025, 0.036], blend=0.02)
    # Right arm swells into the gun.
    f.limb([(0.25, 1.375, 0), (0.262, 1.2, 0), (0.262, 1.06, 0.0)], [0.056, 0.052, 0.058], blend=0.03)
    f.limb([(0.262, 1.06, 0.0), (0.262, 0.95, 0.012), (0.262, 0.82, 0.02), (0.262, 0.74, 0.02)], [0.058, 0.076, 0.062, 0.036], blend=0.025)
    f.push(lambda p: -0.004 * fbm(p, 24, 2, 6) - 0.0035 * ridges(p, 17, 5))
    m.put(sculpt(f, (-0.36, 0.66, -0.2), (0.38, 1.66, 0.2), 0.0068, 8600), flesh, 'skin', K.TRUNK + K.ARMS[1:] + ['head'])
    for i in range(3):
        m.put(K.ball((0, 1.375 - i * 0.075, 0.08), (0.05, 0.017, 0.02), 14), 0xff5a1a, 'glow', 'chest')

    f = Field()
    f.add(E, (0, 0.89, 0), (0.135, 0.085, 0.095))
    for s in (-1, 1):
        f.limb([(s * 0.1, 0.86, 0), (s * 0.13, 0.62, 0.012), (s * 0.13, 0.43, 0.02), (s * 0.13, 0.27, -0.012), (s * 0.13, 0.08, 0.0)], [0.072, 0.052, 0.046, 0.042, 0.026], blend=0.03)
        for k in (-1, 0, 1):
            f.limb([(s * 0.13, 0.055, 0.02), (s * 0.13 + k * 0.038, 0.04, 0.1), (s * 0.13 + k * 0.055, 0.02, 0.17)], [0.032, 0.021, 0.012], blend=0.018)
        f.limb([(s * 0.13, 0.06, 0.0), (s * 0.13, 0.03, -0.075)], [0.028, 0.014], blend=0.02)
    f.push(lambda p: -0.003 * fbm(p, 24, 2, 6) - 0.003 * ridges(p, 17, 5))
    f.cut(B, (0, -0.1, 0), (1, 0.1, 1))
    m.put(sculpt(f, (-0.3, -0.01, -0.16), (0.3, 1.0, 0.24), 0.0068, 4600), flesh, 'skin', K.LEGS + ['footL', 'footR'])
    # What is left of the uniform.
    f = Field()
    def rags(p):
        ang = np.arctan2(p[..., 0], p[..., 2])
        r = 0.152 + 0.05 * np.clip((0.95 - p[..., 1]) / 0.4, 0, 1)
        shell = np.abs(np.hypot(p[..., 0], p[..., 2] * 1.3) - r) - 0.0075
        hem = 0.66 + 0.09 * np.sin(ang * 4 + 1) + 0.05 * np.sin(ang * 11) + 0.03 * np.sin(ang * 23)
        return np.maximum(np.maximum(shell, p[..., 1] - 0.945), hem - p[..., 1]) * 0.75
    f.add(rags)
    f.push(cloth(0.006, (12, 7, 12), 40))
    m.put(sculpt(f, (-0.28, 0.45, -0.24), (0.28, 0.97, 0.24), 0.0075, 2800), lambda p: mix(0x474c43, 0x2b211b, np.clip(0.4 + fbm(p, 12), 0, 1)), 'cloth', ['hips', 'thighL', 'thighR'])
    m.put(L.ring('belt', (0, 0.945, 0.0), (0.148, 0.112), 0.04, 0.009, segments=28), 0x39291f, 'leather', 'hips')

    # The head: the helmet has slid down over the eyes and rusted there. Below its rim there is only mouth.
    f = Field()
    f.add(E, (0, 1.70, 0.0), (0.10, 0.12, 0.12))
    f.add(E, (0, 1.60, 0.045), (0.082, 0.085, 0.075), blend=0.04)
    for s in (-1, 1):
        f.limb([(s * 0.075, 1.68, 0.05), (s * 0.085, 1.60, 0.055), (s * 0.05, 1.53, 0.05)], [0.024, 0.02, 0.018], blend=0.02)
    f.cut(E, (0, 1.595, 0.125), (0.058, 0.082, 0.085), blend=0.014)
    f.push(lambda p: -0.004 * fbm(p, 26, 2, 9) - 0.003 * ridges(p, 22, 5))
    def head(p):
        maw = np.clip(1 - np.sqrt((p[:, 0] / 0.062) ** 2 + ((p[:, 1] - 1.595) / 0.088) ** 2) + 0.12, 0, 1) * (p[:, 2] > 0.02) * 6
        return mix(mix(flesh(p), raw, np.clip(maw, 0, 1)), 0x16060a, np.clip(maw - 1.6, 0, 0.9))
    m.put(sculpt(f, (-0.15, 1.46, -0.15), (0.15, 1.84, 0.17), 0.0055, 3600), head, 'skin', 'head')
    m.put(K.ball((0, 1.59, 0.052), (0.034, 0.05, 0.012), 14), 0xff5a1a, 'glow', 'head')
    # Teeth all the way round, in two uneven rows, leaning in.
    rng = np.random.default_rng(11)
    for row, (n, rx, ry, z, size) in enumerate(((22, 0.057, 0.082, 0.108, 1.0), (15, 0.043, 0.064, 0.083, 0.75))):
        for i in range(n):
            an = math.tau * (i + 0.5 * row) / n
            cx, cy = math.cos(an), math.sin(an)
            q = np.array((cx * rx, 1.595 + cy * ry, z - 0.018 * abs(cy) + 0.006))
            k = size * rng.uniform(0.75, 1.35)
            inward = np.array((-cx, -cy, 0.55))
            m.put(cable([tuple(q - inward * 0.006), tuple(q + inward * 0.012 * k), tuple(q + inward * 0.026 * k + np.array((0, 0, 0.004)))], [0.0062 * k, 0.0046 * k, 0.0006], 6, 3), bone, 'bone', 'head')
    # Two jaw spurs hang open below.
    for s in (-1, 1):
        m.put(cable([(s * 0.06, 1.60, 0.07), (s * 0.075, 1.53, 0.12), (s * 0.05, 1.47, 0.155), (s * 0.02, 1.445, 0.15)], [0.02, 0.016, 0.01, 0.001], 9), lambda p: mix(bone, raw, K.smooth01(1.50, 1.58, p[:, 1])), 'bone', 'head')
    for s in (-1, 0, 1):
        m.put(cable([(s * 0.03, 1.535, 0.085), (s * 0.034, 1.49, 0.115), (s * 0.03, 1.40 - 0.03 * (s == 0), 0.118)], [0.004, 0.0025, 0.0035], 5), raw, 'wet', 'head')
    o = L.lathe('helmet', [(-0.055, 0.142), (-0.046, 0.146), (-0.02, 0.135), (0.02, 0.131), (0.06, 0.12), (0.10, 0.09), (0.124, 0.048), (0.132, 0.0)], (0, 1.735, 0.0), 'y', 36, scale=(1, 1.13), rot=(0.17, 0, 0.09))
    q = L.game_coords(o)
    q += 0.008 * noise(q, 11, 6)[:, None]
    L.set_game_coords(o, q)
    m.put(K.refine(o, 0.022), lambda p: mix(0x474c42, 0x7d3c1c, np.clip(0.3 + 1.1 * fbm(p, 9, 3, 8), 0, 1)), 'steel', 'head', wear=0)
    for x, y, z in ((-0.128, 1.69, 0.045), (0.12, 1.70, 0.075), (0.02, 1.69, -0.145), (-0.09, 1.70, -0.11), (0.125, 1.71, -0.04)):
        m.put(cable([(x, y + 0.03, z), (x * 1.0, y - 0.02, z * 1.0), (x * 0.86, y - 0.07, z * 0.85), (x * 0.5, y - 0.13, z * 0.5)], [0.02, 0.014, 0.011, 0.004], 8), lambda p: mix(raw, pale, np.clip(0.5 + noise(p, 22), 0, 1)), 'wet', 'head')

    # The rifle, grown into the forearm: barrel, magazine and cords of sinew. It hangs down the arm and points forward when raised.
    fx, fz = 0.262, 0.02
    gun = lambda o, col, fin: m.put(o, col, fin, 'foreR')
    rust = lambda p: mix(0x3a3d40, 0x6a3a24, np.clip(0.2 + 1.2 * fbm(p, 26, 3, 7), 0, 1))
    gun(L.box('receiver', (0.052, 0.30, 0.075), (fx, 0.74, fz + 0.05), bevel=0.008), rust, 'steel')
    gun(L.tube('barrel', (fx, 0.62, fz + 0.045), (fx, 0.36, fz + 0.045), 0.0125, 14), 0x2c2e31, 'metal')
    gun(L.tube('gas', (fx, 0.62, fz + 0.075), (fx, 0.47, fz + 0.075), 0.009, 10), 0x2c2e31, 'metal')
    gun(L.lathe('brake', [(0, 0.013), (0.005, 0.021), (0.05, 0.021), (0.055, 0.014)], (fx, 0.325, fz + 0.045), 'y', 14), rust, 'steel')
    gun(L.box('sight', (0.008, 0.02, 0.035), (fx, 0.42, fz + 0.075), bevel=0.002), 0x2c2e31, 'metal')
    gun(L.box('magazine', (0.034, 0.075, 0.15), (fx, 0.70, fz - 0.05), rot=(-0.2, 0, 0), bevel=0.008), rust, 'steel')
    for i, (dx, dz) in enumerate(((0.032, 0.03), (-0.032, 0.045), (0.022, 0.085), (-0.024, 0.0), (0.03, -0.01))):
        gun(cable([(fx + dx * 1.3, 0.92, fz + dz * 0.8), (fx + dx * 1.15, 0.80, fz + dz + 0.005), (fx + dx * 0.95, 0.68, fz + dz + 0.012), (fx + dx * 0.55, 0.57 - i * 0.02, fz + 0.045)], [0.021, 0.015, 0.012, 0.005], 8), lambda p: mix(raw, bruise, np.clip(0.4 + noise(p, 25), 0, 1)), 'wet')
    gun(cable([(fx, 0.94, fz + 0.075), (fx + 0.01, 0.9, fz + 0.13), (fx + 0.005, 0.83, fz + 0.15)], [0.02, 0.012, 0.002], 8), bone, 'bone')
    # Claws, and spurs of bone through the shoulders.
    for k in range(4):
        x = -0.262 + (k - 1.5) * 0.019
        m.put(cable([(x, 0.71, 0.035), (x * 1.0 + (k - 1.5) * 0.004, 0.62, 0.05), (x + (k - 1.5) * 0.006, 0.54, 0.045), (x + (k - 1.5) * 0.004, 0.47, 0.075)], [0.013, 0.0105, 0.008, 0.001], 7), lambda p: mix(0x2a1f1d, pale, K.smooth01(0.54, 0.64, p[:, 1])), 'skin', 'foreL')
    m.put(cable([(-0.262, 0.72, 0.05), (-0.235, 0.66, 0.085), (-0.225, 0.61, 0.1)], [0.013, 0.01, 0.002], 7), pale, 'skin', 'foreL')
    for x, y, z, k in ((-0.24, 1.40, -0.02, 1.0), (-0.20, 1.42, -0.05, 0.7), (0.25, 1.40, -0.01, 1.25), (0.21, 1.42, -0.05, 0.9), (0.275, 1.37, -0.04, 0.8)):
        s = 1 if x > 0 else -1
        m.put(cable([(x, y, z), (x + s * 0.03 * k, y + 0.065 * k, z - 0.02), (x + s * 0.035 * k, y + 0.13 * k, z - 0.075 * k)], [0.02, 0.013, 0.001], 8), lambda p, y=y: mix(raw, bone, K.smooth01(y + 0.01, y + 0.045, p[:, 1])), 'bone', 'chest')
    m.put(cable([(-0.07, 1.47, 0.03), (-0.05, 1.33, 0.128), (0, 1.2, 0.128), (0.05, 1.33, 0.128), (0.07, 1.47, 0.03)], 0.0035, 5), 0x8a8f95, 'metal', 'chest')
    m.put(L.box('tag', (0.026, 0.044, 0.004), (0, 1.175, 0.132), rot=(0, 0, 0.1), bevel=0.0018), 0xb0b4b8, 'metal', 'chest')
    K.armband(m, 1.21, r=0.046)
    return m
