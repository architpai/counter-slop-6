"""LIVE NADE: runs up, lights its fuse, goes off."""

import math

import numpy as np

import kit as K
from kit import B, E, R, Field, L, Model, cable, cloth, fbm, mix, noise, ridges, rgb, sculpt

BLOB = {'*': 0.05, 'hips': 0.05, 'torso': 0.36}


def _legs(m, colour, r=(0.055, 0.045, 0.042), finish='cloth', fold=0.004, tris=700):
    for s, side in ((-1, 'L'), (1, 'R')):
        x = s * 0.16
        f = Field()
        f.limb([(x * 0.9, 0.5, 0), (x, 0.42, 0.0), (x, 0.18, 0.006), (x, 0.06, 0.0)], [r[0] * 1.1, r[0], r[1], r[2]], blend=0.02)
        if fold:
            f.push(cloth(fold, 16, 5))
        m.put(sculpt(f, (x - 0.12, 0.0, -0.12), (x + 0.12, 0.6, 0.12), 0.0065, tris), colour, finish, ['hips', f'thigh{side}', f'shin{side}'])


# ------------------------------------------------------------------ A: pull the pin

def a():
    m = Model('bomber-a', L.blob_bones([('spark', 'torso', (0, 0.785, 0.03))]), girth=BLOB)
    olive, brass, steel, glove = 0x5b6a2e, 0xb08d45, 0x8b9197, 0xf1efe8
    cy = 0.80

    # The pineapple: a barrel of cast squares.
    prof = [(-0.36, 0.0), (-0.355, 0.13), (-0.325, 0.215), (-0.26, 0.285), (-0.16, 0.335), (-0.03, 0.352), (0.1, 0.335), (0.2, 0.285), (0.27, 0.215), (0.31, 0.15), (0.32, 0.0)]
    seg, rows = 96, 84
    ys = np.linspace(prof[0][0], prof[-1][0], rows)
    rs = np.interp(ys, [q[0] for q in prof], [q[1] for q in prof])
    pts = []
    for y, r in zip(ys, rs):
        band = abs(((y + 0.34) / 0.105) % 1 - 0.5) * 2
        pts.append((y, max(0.0, r), band))
    verts, faces = [], []
    for y, r, band in pts:
        for i in range(seg):
            t = math.tau * i / seg
            col = abs((i / seg * 12) % 1 - 0.5) * 2
            groove = max(K.smooth01(0.72, 0.9, band), K.smooth01(0.76, 0.92, col)) if -0.32 < y < 0.27 else 0.0
            rr = r - 0.030 * float(groove)
            verts.append((math.sin(t) * max(rr, 0.001), cy + y, math.cos(t) * max(rr, 0.001)))
    for j in range(rows - 1):
        for i in range(seg):
            faces.append([j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i])
    faces += [list(range(seg)), list(range((rows - 1) * seg, rows * seg))]
    body = L.W.smooth(L.obj_from('body', verts, faces), 60)
    def cast(p):
        r = np.hypot(p[:, 0], p[:, 2])
        want = np.interp(p[:, 1] - cy, ys, rs)
        deep = np.clip((want - r) / 0.03, 0, 1)
        c_ = mix(olive, 0x333c18, deep * 0.85)
        c_ = mix(c_, 0x8d9560, np.clip(fbm(p, 14, 3, 5) * 1.6 - 0.35, 0, 0.55) * (1 - deep))
        return mix(c_, 0xe0b52c, ((p[:, 1] > cy + 0.262) & (p[:, 1] < cy + 0.30)) * 0.95)
    m.put(body, cast, 'paint', 'torso', wear=0)

    # The fuse head, the spoon already springing off, and the hole where the pin was.
    m.put(L.lathe('neck', [(0.30, 0.14), (0.33, 0.125), (0.36, 0.125), (0.365, 0.105), (0.43, 0.105), (0.44, 0.09)], (0, cy, 0), 'y', 28), steel, 'metal', 'torso')
    m.put(L.box('head', (0.15, 0.11, 0.17), (0, cy + 0.485, 0.0), bevel=0.018, segments=3), brass, 'metal', 'torso')
    m.put(L.tube('hinge', (-0.09, cy + 0.52, -0.07), (0.09, cy + 0.52, -0.07), 0.02, 14), steel, 'metal', 'torso')
    spoon = K.catmull([(0, 0.55, -0.075), (0, 0.60, 0.04), (0, 0.585, 0.2), (0, 0.50, 0.33), (0, 0.375, 0.415), (0, 0.29, 0.47)], 6)
    verts, faces = [], []
    for i, q in enumerate(spoon):
        u = i / (len(spoon) - 1)
        w = 0.055 - 0.018 * u
        for sx_, sy_ in ((-1, 0), (1, 0), (1, 1), (-1, 1)):
            verts.append((sx_ * w, cy + q[1] + sy_ * 0.011 + 0.02, q[2] + sy_ * 0.004))
    k = len(spoon)
    for i in range(k - 1):
        for j in range(4):
            faces.append([4 * i + j, 4 * i + (j + 1) % 4, 4 * i + 4 + (j + 1) % 4, 4 * i + 4 + j])
    faces += [[0, 1, 2, 3], [4 * k - 4, 4 * k - 3, 4 * k - 2, 4 * k - 1]]
    o = L.obj_from('spoon', verts, faces); L.W.bevel(o, 0.004, 2, 40); L.W.apply_all(o)
    L.place(o, (0, -(cy + 0.55), 0.07)); L.place(o, (0, cy + 0.55, -0.07), (-0.42, 0, 0.1))
    m.put(o, steel, 'metal', 'torso')
    m.put(L.tube('fusehole', (-0.077, cy + 0.485, 0.03), (0.077, cy + 0.485, 0.03), 0.018, 12), 0xff7a1a, 'glow', 'spark')

    # A face having second thoughts: wide eyes, one brow up, teeth clenched.
    z0 = 0.325
    for s, r in ((-1, 0.082), (1, 0.094)):
        c = (s * 0.098, cy + 0.075, z0 - 0.035)
        m.put(K.ball(c, (r, r * 1.12, 0.07), 24), 0xf4f1e8, 'mask', 'torso')
        m.put(K.ball((c[0] - s * 0.018, c[1] - 0.004, c[2] + 0.055), (0.024, 0.028, 0.02), 14), 0x111214, 'mask', 'torso')
        m.put(K.ball((c[0] - s * 0.018 + 0.009, c[1] + 0.008, c[2] + 0.074), 0.006, 8), 0xffffff, 'glow', 'torso')
        o = L.box('brow', (0.13, 0.03, 0.035), (0, 0, 0), bevel=0.011, segments=3)
        L.place(o, (s * 0.10, cy + (0.195 if s < 0 else 0.215), z0 - 0.012), (0, s * 0.25, s * -0.38))
        m.put(o, 0x2c3315, 'paint', 'torso')
    f = Field()
    f.add(B, (0, cy - 0.105, z0 + 0.005), (0.115, 0.052, 0.045), 0.03)
    m.put(sculpt(f, (-0.16, cy - 0.2, 0.2), (0.16, cy, 0.42), 0.007, 500), 0x2a0f10, 'wet', 'torso')
    for row, y in ((1, cy - 0.081), (-1, cy - 0.128)):
        for i in range(6):
            m.put(L.box('tooth', (0.031, 0.041, 0.024), ((i - 2.5) * 0.034, y, z0 + 0.046 - 0.0008 * abs(i - 2.5) ** 2), rot=(0, (i - 2.5) * 0.04, 0.02 * (i % 3 - 1)), bevel=0.006), 0xf0ead8, 'mask', 'torso')
    for x, y in ((0.21, cy + 0.19), (0.245, cy + 0.10)):
        m.put(K.ball((x, y, 0.245), (0.012, 0.02, 0.01), 10), 0x9fd8ff, 'glass', 'torso')
    m.put(K.text('M8', 0.10, 0.006, (0.0, cy - 0.235, 0.312), (0.5, 0, 0)), 0xe0b52c, 'paint', 'torso')

    # Noodle arms, big white gloves; the left one is holding the pin.
    for s, side in ((-1, 'L'), (1, 'R')):
        x = s * 0.42
        m.put(cable([(s * 0.31, 0.93, 0), (s * 0.38, 0.935, 0), (x, 0.90, 0), (x, 0.78, 0), (x, 0.66, 0)], [0.028, 0.03, 0.028, 0.026, 0.026], 12), 0x24262a, 'rubber', ['torso', f'upper{side}', f'fore{side}'])
        f = Field()
        f.add(E, (x, 0.585, 0.01), (0.055, 0.065, 0.062))
        for kx in range(3):
            a_ = (kx - 1) * 0.035
            f.limb([(x, 0.57, 0.02 + a_), (x + s * 0.004, 0.515, 0.03 + a_ * 1.25), (x - s * 0.03, 0.485, 0.034 + a_ * 1.25)], [0.026, 0.024, 0.022], blend=0.012)
        f.limb([(x - s * 0.02, 0.60, 0.05), (x - s * 0.04, 0.57, 0.088)], [0.024, 0.022], blend=0.014)
        m.put(sculpt(f, (x - 0.12, 0.42, -0.1), (x + 0.12, 0.68, 0.15), 0.0062, 1100), glove, 'cloth', f'fore{side}')
        m.put(L.ring('cuff', (x, 0.65, 0.0), (0.036, 0.036), 0.034, 0.018, segments=20), glove, 'cloth', f'fore{side}')
    m.put(L.lathe('pinring', [(0, 0.07), (0.012, 0.076), (0.012, 0.09), (0, 0.096), (-0.012, 0.09), (-0.012, 0.076)], (-0.455, 0.435, 0.035), 'x', 30, closed=True, rot=(0, 0.35, 0)), 0xc8ccd0, 'metal', 'foreL')
    for dz in (-0.006, 0.006):
        m.put(cable([(-0.455, 0.345, 0.035 + dz), (-0.455, 0.27, 0.04 + dz * 1.5), (-0.452, 0.215, 0.045 + dz * 4)], 0.006, 6), 0xc8ccd0, 'metal', 'foreL')

    _legs(m, 0x24262a, (0.034, 0.03, 0.03), 'rubber', 0)
    for s, side in ((-1, 'L'), (1, 'R')):
        x = s * 0.16
        f = Field()
        f.add(E, (x, 0.07, 0.05), (0.068, 0.065, 0.12))
        f.add(E, (x, 0.065, 0.14), (0.07, 0.05, 0.07), blend=0.04)
        f.add(R, (x, 0.08, -0.02), (x, 0.125, -0.02), 0.056, 0.05, blend=0.03)
        f.cut(B, (x, -0.07, 0), (0.2, 0.1, 0.4))
        m.put(sculpt(f, (x - 0.1, 0.01, -0.11), (x + 0.1, 0.2, 0.25), 0.006, 900), lambda p: mix(0xc4202c, 0xf0eee8, (p[:, 2] > 0.125) * 1.0), 'cloth', f'shin{side}')
        ring = [(math.cos(t) * 0.076, 0.062 + math.sin(t) * 0.158) for t in np.linspace(0, math.tau, 22, endpoint=False)]
        o = L.obj_from('sole', [(x + u, y, v) for y in (0.0, 0.036) for u, v in ring], [list(range(22)), list(range(22, 44)), *[[q, (q + 1) % 22, 22 + (q + 1) % 22, 22 + q] for q in range(22)]])
        L.W.bevel(o, 0.007, 2, 35); L.W.apply_all(o)
        m.put(o, 0xf0eee8, 'rubber', f'shin{side}')
        for i in range(3):
            z, y = 0.055 + i * 0.03, 0.137 - i * 0.008
            m.put(cable([(x - 0.036, y - 0.012, z), (x, y, z + 0.004), (x + 0.036, y - 0.012, z)], 0.0055, 5, 3), 0xf0eee8, 'cloth', f'shin{side}')
    return m


# ------------------------------------------------------------------ B: the walking mine

MINE = [('hips', None, (0, 0.62, 0)), ('torso', 'hips', (0, 0.12, 0))]
for _n, _x, _z in (('FL', -1, 1), ('FR', 1, 1), ('BL', -1, -1), ('BR', 1, -1)):
    MINE += [(f'leg{_n}', 'hips', (_x * 0.17, -0.02, _z * 0.17)), (f'shank{_n}', f'leg{_n}', (_x * 0.21, 0.18, _z * 0.21))]


def b():
    m = Model('bomber-b', MINE)
    iron, rust, steel, warn = 0x2f3438, 0x7a3d1e, 0x7d858c, 0xd9a21c
    c0 = np.array((0, 0.80, 0))
    R0 = 0.315

    def hull(p):
        c_ = mix(iron, rust, np.clip(fbm(p, 6, 4, 4) * 1.9 - 0.05 + 0.5 * K.smooth01(0.75, 0.5, p[:, 1]), 0, 0.92))
        # Tide marks and barnacle grey low down.
        return mix(c_, 0x9a9a88, np.clip(noise(p, 38, 2) - 0.45, 0, 1) * K.smooth01(0.85, 0.55, p[:, 1]) * 1.6)
    sphere = K.ball(tuple(c0), R0, 56)
    m.put(sphere, hull, 'steel', 'torso', wear=0)
    # Riveted seams.
    for rot in ((0, 0, 0), (0, 0, math.pi / 2), (math.pi / 2, 0, 0)):
        o = L.lathe('seam', [(-0.022, R0 - 0.004), (-0.018, R0 + 0.009), (0.018, R0 + 0.009), (0.022, R0 - 0.004)], (0, 0, 0), 'y', 56, closed=True)
        m.put(L.place(o, tuple(c0), rot), hull, 'steel', 'torso', wear=0)
        for i in range(28):
            t = math.tau * i / 28
            v = L.game_matrix((0, 0, 0), rot).to_3x3() @ L.G(math.cos(t) * (R0 + 0.009), 0, math.sin(t) * (R0 + 0.009))
            q = np.array(L.to_game(v)) + c0
            m.put(K.ball(tuple(q), 0.0085, 6), 0x596066, 'steel', 'torso', wear=0)
    # Contact horns on every side but the face.
    dirs = [(0.0, 1, 0)]
    for ring_y, n, off in ((0.62, 6, 0.5), (-0.55, 6, 0.0), (0.05, 8, 0.5)):
        for i in range(n):
            t = math.tau * (i + off) / n
            h = math.sqrt(1 - ring_y ** 2)
            dirs.append((math.sin(t) * h, ring_y, math.cos(t) * h))
    from mathutils import Matrix, Vector
    for d in dirs:
        d = np.array(d) / np.linalg.norm(d)
        if d[2] > 0.80 or (d[1] < -0.4 and abs(d[0]) > 0.5 and abs(d[2]) > 0.5):
            continue
        q = L.G(*d).to_track_quat('Z', 'Y').to_matrix().to_4x4()
        for pts, tone, fin in (([(-0.02, 0.05), (0.012, 0.05), (0.02, 0.043)], 0x4a5157, 'steel'), ([(0.015, 0.03), (0.075, 0.026), (0.092, 0.02), (0.104, 0.0)], 0xb08d45, 'metal')):
            o = L.lathe('horn', pts, (0, 0, 0), 'y', 16)
            o.data.transform(Matrix.Translation(L.G(*(c0 + d * R0))) @ q)
            m.put(o, tone, fin, 'torso')
    # The face: one sensor in a hazard-striped collar.
    m.put(L.lathe('collar', [(0, 0.135), (0.05, 0.135), (0.062, 0.125), (0.062, 0.095), (0.03, 0.09)], (0, c0[1], R0 - 0.045), 'z', 48), lambda p: mix(warn, 0x17181a, (np.floor(np.arctan2(p[:, 1] - c0[1], p[:, 0]) / math.tau * 16) % 2 == 0) * 1.0), 'paint', 'torso')
    m.put(L.lathe('eye', [(0.03, 0.094), (0.056, 0.084), (0.074, 0.05), (0.080, 0.0)], (0, c0[1], R0 - 0.045), 'z', 36), 0xff2a1a, 'glow', 'torso')
    for a_ in range(3):
        t = math.pi / 2 + math.tau * a_ / 3
        m.put(cable([(math.cos(t) * 0.12, c0[1] + math.sin(t) * 0.12, R0 + 0.022), (math.cos(t) * 0.07, c0[1] + math.sin(t) * 0.07, R0 + 0.036), (0, c0[1], R0 + 0.046)], 0.0075, 6), 0x2a2c30, 'steel', 'torso')
    # The countdown ring round the waist, in segments.
    for i in range(24):
        t = math.tau * (i + 0.5) / 24
        if math.cos(t) > 0.87:
            continue
        y = c0[1] - 0.125
        r = math.sqrt(R0 ** 2 - 0.125 ** 2) + 0.008
        m.put(L.box('led', (0.052, 0.024, 0.016), (math.sin(t) * r, y, math.cos(t) * r), rot=(-0.4 * 0, t, 0), bevel=0.005), 0xff2a1a if i % 2 else 0xffa01a, 'glow', 'torso')
    # The lifting eye and its broken mooring chain.
    m.put(L.lathe('shackle', [(0, 0.05), (0.014, 0.056), (0.014, 0.07), (0, 0.076), (-0.014, 0.07), (-0.014, 0.056)], (0, c0[1] - R0 - 0.045, 0), 'x', 24, closed=True), 0x596066, 'steel', 'torso')
    for i in range(4):
        q = (0.0, c0[1] - R0 - 0.105 - i * 0.05, 0.0)
        if q[1] < 0.06:
            break
        m.put(L.lathe('link', [(0, 0.02), (0.007, 0.024), (0, 0.034), (-0.007, 0.024)], q, 'x' if i % 2 else 'z', 14, closed=True, scale=(1, 1)), rust, 'steel', 'torso')

    # The chassis and four legs, each a thigh, a piston, and a spike.
    m.put(L.lathe('ringframe', [(-0.03, 0.235), (0.03, 0.235), (0.03, 0.275), (-0.03, 0.275)], (0, 0.60, 0), 'y', 40, closed=True), 0x4a5157, 'steel', 'hips')
    for n, x, z in (('FL', -1, 1), ('FR', 1, 1), ('BL', -1, -1), ('BR', 1, -1)):
        hip, knee = np.array(m.at[f'leg{n}']), np.array(m.at[f'shank{n}'])
        out = np.array((x, 0, z)) / math.sqrt(2)
        side = np.array((-z, 0, x)) / math.sqrt(2)
        foot = knee + out * 0.13
        foot[1] = 0.0
        m.put(K.ball(tuple(hip + out * 0.03), 0.055, 18), 0x596066, 'steel', f'leg{n}')
        for e in (-1, 1):
            m.put(cable([tuple(hip + out * 0.03 + side * e * 0.03), tuple((hip + knee) / 2 + side * e * 0.032 + np.array((0, 0.03, 0))), tuple(knee + side * e * 0.03)], [0.026, 0.024, 0.02], 8, 3, flat=0.55), warn if e < 0 else iron, 'paint', f'leg{n}')
        m.put(L.tube('knee', tuple(knee - side * 0.052), tuple(knee + side * 0.052), 0.036, 18), steel, 'metal', f'shank{n}')
        m.put(cable([tuple(knee), tuple(knee * 0.6 + foot * 0.4 + out * 0.03), tuple(foot + np.array((0, 0.17, 0)) - out * 0.005)], [0.034, 0.038, 0.026], 10, 4), iron, 'paint', f'shank{n}')
        m.put(cable([tuple(foot + np.array((0, 0.19, 0)) - out * 0.006), tuple(foot + np.array((0, 0.07, 0))), tuple(foot)], [0.022, 0.017, 0.003], 10, 2), steel, 'metal', f'shank{n}')
        m.put(L.tube('sleeve', tuple(hip + out * 0.07 + np.array((0, -0.05, 0))), tuple(knee * 0.72 + foot * 0.28 + out * 0.015), 0.013, 12), steel, 'metal', f'leg{n}')
        for t in (0.35, 0.55):
            q = knee * (1 - t) + foot * t + out * 0.03
            m.put(L.lathe('stripe', [(-0.018, 0.041), (0.018, 0.041)], tuple(q), 'y', 12), warn, 'paint', f'shank{n}')
    return m


# ------------------------------------------------------------------ C: the bloater

def c():
    m = Model('bomber-c', L.blob_bones([]), girth=BLOB, sigma=0.03)
    pale, livid, raw = 0xb7a08c, 0x7a5a66, 0x7d1f1c
    belly = np.array((0, 0.76, 0.05))
    rng = np.random.default_rng(5)
    boils = []
    while len(boils) < 17:
        d = rng.normal(size=3)
        d /= np.linalg.norm(d)
        if d[1] < -0.55 or (d[2] < -0.3 and rng.random() < 0.6) or abs(d[1]) > 0.9 or any(np.dot(d, e[0]) > 0.88 for e in boils):
            continue
        boils.append((d, rng.uniform(0.026, 0.062)))
    rx = np.array((0.345, 0.335, 0.335))
    # The seam it will open along, from the breastbone round under the belly.
    def seam(p):
        y = p[..., 1]
        wander = 0.035 * np.sin(y * 21) + 0.02 * np.sin(y * 47 + 1)
        d = np.abs(p[..., 0] - wander)
        branch = np.abs(p[..., 0] - wander - 0.55 * np.clip(y - 0.78, 0, 1)) if False else d
        width = 0.021 * np.clip(1 - ((y - 0.74) / 0.27) ** 2, 0, 1)
        return np.where(p[..., 2] > 0.05, d - width, 1.0)

    f = Field()
    f.add(E, tuple(belly), tuple(rx))
    f.add(E, (0, 1.0, -0.03), (0.22, 0.13, 0.17), blend=0.09)
    f.add(E, (0, 0.60, 0.0), (0.24, 0.16, 0.22), blend=0.08)
    for s in (-1, 1):
        f.add(E, (s * 0.12, 0.93, 0.19), (0.11, 0.075, 0.075), blend=0.05)
        f.add(E, (s * 0.31, 0.93, -0.01), (0.09, 0.085, 0.085), blend=0.05)
    for d, r in boils:
        q = belly + d * rx * 0.985
        f.add(E, tuple(q), (r, r, r), blend=0.022)
    f.push(lambda p: 0.022 * np.exp(-(np.clip(seam(p), 0, 1) / 0.012) ** 2) * (p[..., 2] > 0.1))
    f.push(lambda p: -0.006 * ridges(p, 9, 5) - 0.004 * fbm(p, 14, 2, 3))

    def hide(p):
        c_ = mix(pale, livid, np.clip(0.35 + 0.8 * fbm(p, 6, 3, 2), 0, 1) * 0.75)
        c_ = mix(c_, 0x5a2040, ridges(p, 9, 5) * 0.8)
        # Stretched thin and lit from inside towards the front of the belly.
        d = np.linalg.norm((p - (belly + np.array((0, -0.02, 0.2)))) / np.array((0.3, 0.3, 0.3)), axis=1)
        c_ = mix(c_, 0xe88a3a, np.clip(1 - d, 0, 1) * 0.75)
        c_ = mix(c_, raw, np.clip(1 - np.clip(seam(p), 0, 1) / 0.028, 0, 1) * (p[:, 2] > 0.1))
        for d_, r in boils:
            q = belly + d_ * rx * 0.985 + d_ * r * 0.7
            c_ = mix(c_, 0xffb347, np.clip(1.25 - np.linalg.norm(p - q, axis=1) / (r * 0.95), 0, 1))
        return c_
    m.put(sculpt(f, (-0.46, 0.38, -0.36), (0.46, 1.16, 0.5), 0.0078, 9500), hide, 'skin', ['hips', 'torso'])
    # Light in the seam, stitches failing across it, and in the ripest boils.
    pts = []
    for y in np.linspace(0.52, 0.98, 15):
        x = 0.035 * math.sin(y * 21) + 0.02 * math.sin(y * 47 + 1)
        dy = (y - belly[1]) / rx[1]
        z = belly[2] + rx[2] * math.sqrt(max(0.0, 1 - dy * dy - (x / rx[0]) ** 2))
        pts.append((x, y, z - 0.019))
    m.put(cable(pts, [0.004, 0.016, 0.019, 0.019, 0.016, 0.004], 8, 3, flat=0.6), 0xff7a1a, 'glow', 'torso')
    for i in range(1, 14, 2):
        x, y, z = pts[i]
        broken = i in (5, 7)
        for s in (-1, 1):
            m.put(cable([(x + s * 0.052, y + 0.012 * s, z + 0.006), (x + s * 0.03, y + 0.004, z + 0.032), (x + (s * 0.014 if broken else 0), y + (0.03 if broken else 0), z + (0.055 if broken else 0.034))], 0.005, 5, 3), 0x1d1614, 'leather', 'torso')
    for d, r in boils[:11]:
        q = belly + d * rx * 0.985 + d * r * 0.62
        m.put(K.ball(tuple(q), r * 0.52, 14), 0xffa52e, 'glow', 'torso')

    # A small head, sunk between the shoulders, looking up as if to breathe.
    f = Field()
    f.add(E, (0, 1.13, 0.0), (0.085, 0.10, 0.095))
    f.add(E, (0, 1.10, 0.06), (0.066, 0.06, 0.055), blend=0.03)
    f.add(R, (0, 1.0, -0.03), (0, 1.1, -0.01), 0.10, 0.075, blend=0.05)
    for s in (-1, 1):
        f.add(E, (s * 0.075, 1.075, 0.035), (0.05, 0.045, 0.05), blend=0.03)
        f.cut(E, (s * 0.034, 1.155, 0.088), (0.021, 0.019, 0.024), blend=0.007)
    f.cut(E, (0, 1.075, 0.118), (0.05, 0.047, 0.05), blend=0.012)
    f.push(lambda p: -0.004 * fbm(p, 24, 2, 3))
    def face(p):
        c_ = mix(hide(p), 0x2a0d12, np.clip(1.3 - np.linalg.norm((p - np.array((0, 1.075, 0.105))) / np.array((0.052, 0.049, 0.055)), axis=1), 0, 1) * 1.6)
        for s in (-1, 1):
            c_ = mix(c_, 0x3a1518, np.clip(1.3 - np.linalg.norm(p - np.array((s * 0.034, 1.155, 0.08)), axis=1) / 0.026, 0, 1) * 1.1)
        return c_
    m.put(sculpt(f, (-0.16, 0.96, -0.14), (0.16, 1.27, 0.16), 0.0058, 2600), face, 'skin', 'torso')
    for s in (-1, 1):
        m.put(K.ball((s * 0.034, 1.152, 0.066), (0.016, 0.009, 0.012), 12), 0xff8a1e, 'glow', 'torso')
    m.put(K.ball((0, 1.068, 0.07), (0.036, 0.03, 0.012), 12), 0xff7a1a, 'glow', 'torso')
    for i in range(14):
        t = math.tau * i / 14
        q = np.array((0.044 * math.sin(t), 1.075 + 0.041 * math.cos(t), 0.104))
        m.put(cable([tuple(q), tuple(q + np.array((-0.016 * math.sin(t), -0.018 * math.cos(t), 0.004)))], [0.0068, 0.0012], 6, 2), 0xcbbd98, 'bone', 'torso')
    # Arms pushed out by the bulk, hands swollen shut.
    for s, side in ((-1, 'L'), (1, 'R')):
        x = s * 0.42
        f = Field()
        f.limb([(s * 0.33, 0.95, -0.01), (x, 0.92, 0), (x + s * 0.015, 0.78, 0.0), (x, 0.66, 0.0), (x - s * 0.005, 0.56, 0.02)], [0.075, 0.07, 0.06, 0.048, 0.052], blend=0.03)
        for k_ in range(3):
            f.limb([(x, 0.56, 0.01 + (k_ - 1) * 0.03), (x - s * 0.005, 0.485, 0.03 + (k_ - 1) * 0.036)], [0.027, 0.017], blend=0.014)
        f.push(lambda p: -0.005 * ridges(p, 12, 5) - 0.004 * fbm(p, 18, 2, 3))
        m.put(sculpt(f, (x - 0.16, 0.43, -0.13), (x + 0.16, 1.07, 0.16), 0.0068, 1900), hide, 'skin', ['torso', f'upper{side}', f'fore{side}'])
        f = Field()
        f.limb([(s * 0.13, 0.52, 0), (s * 0.16, 0.42, 0.0), (s * 0.165, 0.2, 0.01), (s * 0.165, 0.07, 0.0)], [0.12, 0.105, 0.085, 0.062], blend=0.03)
        for k_ in (-1, 0, 1):
            f.limb([(s * 0.165, 0.05, 0.03), (s * 0.165 + k_ * 0.042, 0.032, 0.115)], [0.05, 0.026], blend=0.02)
        f.push(lambda p: -0.005 * ridges(p, 12, 5) - 0.004 * fbm(p, 18, 2, 3))
        f.cut(B, (0, -0.1, 0), (1, 0.1, 1))
        dirty = lambda p: mix(hide(p), 0x3a2a22, K.smooth01(0.2, 0.0, p[:, 1]) * 0.8)
        m.put(sculpt(f, (s * 0.165 - 0.16, -0.01, -0.16), (s * 0.165 + 0.16, 0.66, 0.2), 0.0075, 2100), dirty, 'skin', ['hips', f'thigh{side}', f'shin{side}'])
    # Split shirt and a belt that lost.
    f = Field()
    def rag(p):
        q = (p - np.array((0, 0.76, 0.02), np.float32)) / np.array((0.36, 0.355, 0.35), np.float32)
        shell = np.abs(np.linalg.norm(q, axis=-1) - 1.04) * 0.35 - 0.007
        open_ = 0.10 + 0.5 * np.clip(0.98 - p[..., 1], 0, 1) + 0.03 * np.sin(p[..., 1] * 50)
        shell = np.maximum(shell, np.where(p[..., 2] > 0, open_ - np.abs(p[..., 0]), -1))
        shell = np.maximum(shell, 0.60 + 0.05 * np.sin(np.arctan2(p[..., 0], p[..., 2]) * 7) + 0.03 * np.sin(np.arctan2(p[..., 0], p[..., 2]) * 19) - p[..., 1])
        return np.maximum(shell, p[..., 1] - 1.03)
    f.add(rag)
    f.push(cloth(0.005, 12, 8))
    m.put(sculpt(f, (-0.44, 0.48, -0.42), (0.44, 1.08, 0.44), 0.0078, 3600), lambda p: mix(0x6f6a58, 0x3a2a22, np.clip(0.3 + fbm(p, 9, 3, 6), 0, 1)), 'cloth', 'torso')
    m.put(L.lathe('band', [(-0.026, 0.072), (0.026, 0.074), (0.026, 0.082), (-0.026, 0.08)], (-0.432, 0.81, 0.0), 'y', 18, closed=True), 0xa3222e, 'cloth', 'upperL')
    return m
