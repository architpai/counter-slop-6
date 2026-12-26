"""THE LAG SPIKE: boss. Sprays shots in every direction and calls in more enemies. Drawn 2.4 times over."""

import math

import numpy as np

import kit as K
import parts as P
from bomber import BLOB
from kit import B, E, R, Field, L, Model, ball, block, cable, cloth, fbm, hull, mix, noise, ridges, sculpt
from parts import S2, bx, lat, pan, side, spike, tub


# ------------------------------------------------------------------ A: not responding

def a():
    m = Model('lagspike-a', L.blob_bones([('spikes', 'torso', (0, 0, 0)), ('spinZB', 'torso', (0, 0.42, -0.40))]), girth=BLOB)
    beige, old, grey, black, blue = 0xcfc4a4, 0x9a8a5e, 0x8f8a7a, 0x17181b, 0x1c3fd0
    yellowed = lambda p: mix(beige, old, np.clip(0.2 + fbm(p, 5, 3, 3), 0, 1) * 0.7)
    t_ = lambda o, c, f='polymer', b_='torso', **k: m.put(o, c, f, b_, **k)
    # A monitor the size of a wardrobe, on top of its own tower.
    t_(K.refine(hull([(s * 0.44, y, 0.24) for s in S2 for y in (0.66, 1.36)] + [(s * 0.44, y, 0.08) for s in S2 for y in (0.66, 1.36)] + [(s * 0.29, y, -0.34) for s in S2 for y in (0.76, 1.24)], 0.03, 3), 0.07), yellowed)
    for lo, hi in (((-0.44, 1.27, 0.2), (0.44, 1.365, 0.30)), ((-0.44, 0.655, 0.2), (0.44, 0.77, 0.30)), ((-0.44, 0.655, 0.2), (-0.35, 1.365, 0.30)), ((0.35, 0.655, 0.2), (0.44, 1.365, 0.30))): t_(bx(tuple(np.subtract(hi, lo)), tuple(np.add(hi, lo) / 2), bev=0.02, seg=3), yellowed)
    o = L.obj_from('screen', [(x * 0.355, 1.02 + y * 0.255, 0.279 - 0.017 * (x * x + y * y)) for y in np.linspace(-1, 1, 15) for x in np.linspace(-1, 1, 19)] + [(x * 0.36, 1.02 + y * 0.26, 0.18) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [[19 * j + i, 19 * j + i + 1, 19 * j + i + 20, 19 * j + i + 19] for j in range(14) for i in range(18)]); t_(L.W.smooth(o, 60), lambda p: mix(blue, 0x0c1f8a, (np.sin(p[:, 1] * 300) > 0.4) * 0.35), 'glow')
    w = lambda s_, h, x, y: t_(K.text(s_, h, 0.004, (x, y, 0.284 - 0.017 * ((x / 0.355) ** 2 + ((y - 1.02) / 0.255) ** 2))), 0xffffff, 'glow')
    # A crash with a face: two dialog boxes for eyes, the error for a mouth.
    for s in S2:
        c_ = (s * 0.15, 1.115); z = 0.284; t_(bx((0.19, 0.145, 0.012), (c_[0], c_[1], z), rot=(0, s * 0.03, -s * 0.12), bev=0.002), 0xc4c4c4, 'polymer'); o = bx((0.18, 0.03, 0.006), (0, 0.053, 0.008), bev=0); t_(L.place(o, (c_[0], c_[1], z), (0, 0, -s * 0.12)), 0x10207a, 'glow'); [t_(L.place(bx((0.085, 0.019, 0.008), (0, -0.012, 0.009), bev=0.001), (c_[0], c_[1], z), (0, 0, -s * 0.12 + k * math.pi / 4)), 0xd01a1a, 'glow') for k in S2] if s < 0 else (t_(L.place(P.disc(0.043, 0.006, (0, -0.014, 0.008), n=28, bev=0), (c_[0], c_[1], z), (0, 0, -s * 0.12)), 0xd01a1a, 'glow'), t_(L.place(P.disc(0.018, 0.008, (0, -0.014, 0.010), n=18, bev=0), (c_[0], c_[1], z), (0, 0, -s * 0.12)), 0xffffff, 'glow'))
    w(':(', 0.0001, 0, 1.0) if False else None; w('NOT RESPONDING', 0.062, 0.0, 0.985); w('END TASK?', 0.045, 0.0, 0.93)
    t_(bx((0.54, 0.045, 0.01), (0, 0.852, 0.278), bev=0.002), 0xc4c4c4, 'polymer'); [t_(bx((0.034, 0.030, 0.006), (-0.24 + 0.042 * i, 0.852, 0.2855), bev=0), 0x1c3fd0 if i < 11 else 0x9a9a9a, 'glow' if i < 11 else 'polymer') for i in range(12)]
    for i in range(3): t_(bx((0.05, 0.024, 0.012), (0.18 + 0.065 * i, 0.71, 0.305), bev=0.004), grey)
    t_(ball((0.0, 0.71, 0.302), 0.011, 10), 0x4dff6a, 'glow'); t_(bx((0.13, 0.03, 0.004), (-0.28, 0.71, 0.302), bev=0), 0x4a4a52, 'metal'); t_(bx((0.12, 0.09, 0.004), (0.30, 1.315, 0.304), rot=(0, 0, 0.14), bev=0), 0xf2e25a, 'cloth'); t_(K.text('do not', 0.026, 0.002, (0.30, 1.330, 0.307), (0, 0, 0.14)), black, 'cloth'); t_(K.text('restart', 0.026, 0.002, (0.303, 1.303, 0.307), (0, 0, 0.14)), black, 'cloth')
    # The tower under it: drives, a floppy, a turbo button.
    t_(K.refine(bx((0.72, 0.24, 0.58), (0, 0.55, -0.02), bev=0.018), 0.08), yellowed); [t_(bx((0.27, 0.052, 0.01), (-0.18, 0.60 - 0.064 * i, 0.272), bev=0.004), 0xb8ad8c) for i in range(2)]; t_(bx((0.21, 0.008, 0.008), (-0.18, 0.60, 0.278), bev=0), black); t_(bx((0.12, 0.012, 0.012), (-0.18, 0.536, 0.277), bev=0), black); t_(bx((0.09, 0.05, 0.004), (-0.18, 0.527, 0.293), bev=0.001), 0x2a2c31); t_(bx((0.13, 0.06, 0.008), (0.15, 0.60, 0.273), bev=0.003), black); t_(K.text('0 FPS', 0.045, 0.003, (0.15, 0.60, 0.279)), 0xff3a1c, 'glow'); t_(ball((0.27, 0.515, 0.272), (0.024, 0.024, 0.012), 14), P.HOSTILE); [t_(ball((0.12 + 0.03 * i, 0.515, 0.273), 0.0065, 8), (0x4dff6a, 0xffb02a, 0xff3a1c)[i], 'glow') for i in range(3)]; [t_(bx((0.008, 0.10, 0.004), (0.3625, 0.55, -0.2 + 0.03 * i), rot=(0, math.pi / 2, 0), bev=0), black) for i in range(10)]
    # Fan and wires behind.
    t_(L.ring('fan', (0, 0.92, -0.365), (0.13, 0.13), 0.05, 0.016, axis='z', segments=32), black, 'steel'); [m.put(L.place(bx((0.045, 0.115, 0.008), (0, 0.064, 0), rot=(0, 0.5, 0), bev=0.001), (0, 0.92, -0.37), (0, 0, math.tau * k / 6)), grey, 'polymer', 'spinZB') for k in range(6)]
    rng = np.random.default_rng(6); [t_(cable([(rng.uniform(-0.25, 0.25), 0.78, -0.31), (rng.uniform(-0.3, 0.3), 0.62, -0.46), (rng.uniform(-0.3, 0.3), 0.40, -0.42), (rng.uniform(-0.25, 0.25), 0.50, -0.30)], 0.011, 7), (black, 0x3a6ea5, 0xc4202c, grey)[i % 4], 'rubber') for i in range(7)]
    # The spikes: aerials, and the graph that says it all.
    k_ = lambda o, c, f='metal': m.put(o, c, f, 'spikes'); k_(bx((0.26, 0.08, 0.18), (0.13, 1.40, -0.02), bev=0.014), 0x2a2c31, 'polymer'); [k_(ball((0.04 + 0.036 * i, 1.40, 0.072), 0.008, 8), (0x4dff6a, 0xff3a1c, 0xff3a1c, 0xffb02a, 0xff3a1c)[i], 'glow') for i in range(5)]
    for s, n, tl in ((-1, 0.62, 0.42), (1, 0.62, 0.42), (-1, 0.50, 0.78), (1, 0.50, 0.78), (-1, 0.44, 0.10), (1, 0.52, 0.12)): b_ = np.array((s * (0.20 + 0.18 * tl), 1.34, -0.10)); e = b_ + np.array((s * math.sin(tl), math.cos(tl), -0.12)) * n; k_(cable([tuple(b_), tuple((b_ + e) / 2), tuple(e)], [0.02, 0.012, 0.006], 8, 3), 0xb8bdc2); k_(ball(tuple(e), 0.020, 12), 0xff3a1c, 'glow'); k_(lat([(-0.03, 0.03), (0.02, 0.024)], tuple(b_), 'y', 12), black, 'rubber')
    bars = (0.05, 0.06, 0.05, 0.07, 0.06, 0.08, 0.30, 0.46, 0.22, 0.07, 0.06, 0.05); [k_(bx((0.026, h_, 0.02), (-0.36 + 0.031 * i, 1.365 + h_ / 2, 0.16), bev=0.002), 0xff3a1c if h_ > 0.2 else 0x4dff6a, 'glow') for i, h_ in enumerate(bars)]
    # Joystick arms, keyboard feet.
    for s, d in ((-1, 'L'), (1, 'R')):
        x = s * 0.44; m.put(ball((x - s * 0.02, 0.92, 0), 0.075, 18), grey, 'polymer', f'upper{d}'); [m.put(lat([(-0.022, 0.05), (0, 0.058), (0.022, 0.05)], (x + s * 0.0, 0.86 - 0.043 * k, 0), 'y', 16), black, 'rubber', f'upper{d}') for k in range(5)]; m.put(cable([(x, 0.67, 0), (x, 0.56, 0.01), (x, 0.47, 0.015)], [0.046, 0.05, 0.044], 14), beige, 'polymer', f'fore{d}'); m.put(L.ring('band', (x, 0.60, 0.005), (0.05, 0.05), 0.04, 0.008, segments=20), P.HOSTILE if s < 0 else grey, 'polymer', f'fore{d}')
        f = Field(); f.add(E, (x, 0.40, 0.02), (0.055, 0.045, 0.085)); f.push(lambda p: 0.004 * (np.abs(p[..., 2] - 0.045) < 0.004)); m.put(sculpt(f, (x - 0.08, 0.33, -0.09), (x + 0.08, 0.47, 0.13), 0.0072, 500), beige, 'polymer', f'fore{d}'); [m.put(cable([(x + e * 0.02, 0.40, 0.07), (x + e * 0.035, 0.35, 0.12), (x + e * 0.02, 0.30, 0.12)], [0.017, 0.015, 0.010], 8), grey, 'polymer', f'fore{d}') for e in S2]
        lx = s * 0.18; m.put(lat([(0.44, 0.09), (0.30, 0.085)], (lx, 0, 0), 'y', 20), grey, 'polymer', f'thigh{d}'); m.put(lat([(-0.08, 0), (-0.08, 0.065), (0.08, 0.065), (0.08, 0)], (lx, 0.19, 0), 'x', 18), black, 'rubber', f'shin{d}'); m.put(lat([(0.18, 0.06), (0.07, 0.07)], (lx, 0, 0), 'y', 18), grey, 'polymer', f'shin{d}'); m.put(hull([(lx + a_ * 0.145, 0, z) for a_ in S2 for z in (-0.12, 0.24)] + [(lx + a_ * 0.14, y, z) for a_ in S2 for z, y in ((-0.11, 0.085), (0.23, 0.045))], 0.012), beige, 'polymer', f'shin{d}'); [m.put(bx((0.048, 0.022, 0.04), (lx + (i - 1.5) * 0.058, 0.078 - 0.0135 * j + 0.004, 0.03 + 0.05 * j), rot=(0.115, 0, 0), bev=0.006), P.HOSTILE if (i, j) == (0, 0) else 0xe4dcc0, 'polymer', f'shin{d}') for i in range(4) for j in range(4)]
    return m


# ------------------------------------------------------------------ B: the coil

def b():
    m = Model('lagspike-b', L.blob_bones([('spikes', 'torso', (0, 0, 0)), ('spinYB', 'torso', (0, 1.02, 0))]), girth=BLOB)
    copper, iron, red, por, arc = 0xc0703a, 0x4a4f56, 0x7a3a30, 0xd8d2c4, 0xb88aff
    t_ = lambda o, c, f='steel', b_='torso', **k: m.put(o, c, f, b_, **k); rust = P.worn(iron, 0x6b3a22, 0.6, 9)
    t_(K.refine(lat([(0.42, 0), (0.42, 0.30), (0.46, 0.36), (0.66, 0.38), (0.70, 0.34), (0.70, 0)], (0, 0, 0), 'y', 10), 0.07), P.worn(red, 0x3a2a24, 0.6, 8), 'paint'); [t_(ball((math.sin(t) * 0.355, 0.685, math.cos(t) * 0.355), 0.017, 8), 0xb8bdc2, 'metal') for t in np.linspace(0, math.tau, 21)[:-1]]
    # Primary: a fat flat spiral. Secondary: four hundred turns of wire, or near enough.
    for i in range(5): r_ = 0.215 + 0.045 * i; t_(lat([(0.018 * math.sin(q), r_ + 0.018 * math.cos(q)) for q in np.linspace(0, math.tau, 9)[:-1]], (0, 0.745 + 0.012 * i, 0), 'y', 44, closed=True), copper, 'metal')
    t_(lat([(0.70, 0.13), (1.36, 0.115)], (0, 0, 0), 'y', 28), 0x2a1a14, 'polymer')
    for i in range(30): t_(lat([(-0.0088, 0.121 - 0.0005 * i), (0, 0.133 - 0.0005 * i), (0.0088, 0.121 - 0.0005 * i)], (0, 0.80 + 0.0185 * i, 0), 'y', 28), copper if i % 10 else 0x8a4a22, 'metal')
    for k in range(4): t = math.tau * (k + 0.5) / 4; q = np.array((math.sin(t) * 0.30, 0, math.cos(t) * 0.30)); [t_(lat([(-0.03, 0.026), (-0.012, 0.045), (0.004, 0.05), (0.012, 0.026)], tuple(q * (1 - 0.10 * j) + np.array((0, 0.80 + 0.07 * j, 0))), 'y', 16), por, 'mask') for j in range(7)]; t_(tub(tuple(q * 1.0 + np.array((0, 0.7, 0))), tuple(q * 0.4 + np.array((0, 1.33, 0))), 0.015, 9), iron)
    # The ring on top: the head. Two hot slots, a grin of a gap between electrodes.
    k_ = lambda o, c, f='metal': m.put(o, c, f, 'spikes'); cy = 1.44
    k_(K.refine(lat([(0.098 * math.sin(q), 0.275 + 0.098 * math.cos(q)) for q in np.linspace(0, math.tau, 19)[:-1]], (0, cy, 0), 'y', 56, closed=True), 0.05), lambda p: mix(0xb8bec4, 0x7a828a, np.clip(fbm(p, 9, 3, 3) + 0.3, 0, 1))); k_(lat([(-0.04, 0.19), (0.05, 0.20), (0.10, 0.13), (0.13, 0.0)], (0, cy, 0), 'y', 30), rust, 'steel'); k_(lat([(-0.05, 0.0), (-0.05, 0.20), (-0.03, 0.20)], (0, cy, 0), 'y', 26), iron, 'steel')
    for s in S2: k_(L.place(L.place(bx((0.12, 0.034, 0.02), (0, 0, 0), bev=0.008), (0, 0, 0), (0, 0, -s * 0.30)), (s * 0.115, cy + 0.035, 0.355), (-0.32, s * 0.32, 0)), 0xffffff if False else arc, 'glow'); k_(L.place(L.place(bx((0.15, 0.022, 0.035), (0, 0, 0), bev=0.006), (0, 0, 0), (0, 0, -s * 0.30)), (s * 0.115, cy + 0.075, 0.345), (-0.32, s * 0.32, 0)), iron, 'steel')
    for i in range(9): x = (i - 4) * 0.032; k_(spike((x, cy - 0.055, 0.352 - 2.2 * x * x), (x, cy - 0.055 + (0.05 if i % 2 else -0.04), 0.375 - 2.2 * x * x), 0.013, sides=6), 0xdfe4e8)
    # Lightning, frozen on its way out, and the rods it leaves by.
    rng = np.random.default_rng(14)
    def bolt(a_, e_, bone, r=0.012, n=6, wob=0.05):
        a_, e_ = np.array(a_, float), np.array(e_, float); pts = [a_ + (e_ - a_) * i / n + (rng.normal(0, wob, 3) if 0 < i < n else 0) for i in range(n + 1)]
        for i, (u, v) in enumerate(zip(pts, pts[1:])): m.put(cable([tuple(u), tuple((u + v) / 2), tuple(v)], [r * (1 - 0.10 * i), r * (0.95 - 0.10 * i), r * (0.9 - 0.10 * i)], 5, 1), arc if i % 2 else 0xf0e4ff, 'glow', bone)
        if n > 4: q = pts[n // 2]; d = (e_ - a_) * 0.28 + rng.normal(0, 0.07, 3); m.put(cable([tuple(q), tuple(q + d * 0.5 + rng.normal(0, 0.02, 3)), tuple(q + d)], [r * 0.6, r * 0.45, r * 0.1], 5, 1), arc, 'glow', bone)
    for i, t in enumerate((0.9, 2.2, 3.3, 4.2, 5.4)): d = np.array((math.sin(t), 0, math.cos(t))); bolt(d * 0.37 + (0, cy + 0.02, 0), d * (0.62 + 0.05 * (i % 2)) + (0, cy + (0.20 if i % 2 else -0.28), 0), 'spikes')
    k_(cable([(0, cy + 0.12, 0), (0, cy + 0.28, 0), (0, cy + 0.52, 0)], [0.034, 0.022, 0.004], 12), copper); k_(ball((0, cy + 0.17, 0), 0.05, 16), copper); bolt((0, cy + 0.40, 0), (0.22, cy + 0.56, 0.05), 'spikes', 0.009, 5, 0.03); bolt((0, cy + 0.46, 0), (-0.20, cy + 0.62, -0.04), 'spikes', 0.008, 5, 0.03)
    for k in range(6): t = math.tau * k / 6 + 0.52; q = np.array((math.sin(t) * 0.345, 0.60, math.cos(t) * 0.345)); d = np.array((math.sin(t), 0.72, math.cos(t))) * 0.30; t_(cable([tuple(q), tuple(q + d * 0.5), tuple(q + d)], [0.03, 0.02, 0.003], 9), iron, 'steel', 'spikes'); t_(lat([(-0.015, 0.045), (0.015, 0.04)], tuple(q + d * 0.08), 'y', 12), por, 'mask', 'spikes')
    # Front: a gauge in the red, a knife switch, a warning nobody reads.
    t_(lat([(0, 0.085), (0.03, 0.085), (0.036, 0.075), (0.028, 0.07)], (0, 0.565, 0.355), 'z', 30), 0xc99a34, 'metal'); t_(lat([(0.026, 0.071), (0.028, 0)], (0, 0.565, 0.355), 'z', 26), 0xf2e6c4, 'glow'); t_(bx((0.008, 0.062, 0.005), (0.018, 0.588, 0.386), rot=(0, 0, -0.75), bev=0), P.HOSTILE, 'paint'); [t_(L.place(bx((0.005, 0.014, 0.004), (0, 0.055, 0), bev=0), (0, 0.565, 0.385), (0, 0, 1.6 - 0.4 * i)), P.HOSTILE if i > 5 else 0x17181b, 'paint') for i in range(9)]
    for s in S2: t_(L.place(pan([(-0.055, -0.045), (0.055, -0.045), (0, 0.055)], 0.008, bev=0.002), (s * 0.215, 0.565, 0.292), (0, s * 0.63, 0)), 0xe8b52a, 'paint'); t_(L.place(pan([(0.006, 0.032), (-0.012, -0.002), (-0.001, -0.002), (-0.006, -0.03), (0.013, 0.006), (0.002, 0.006)][::-1], 0.004, (0, -0.004, 0.006), bev=0), (s * 0.215, 0.565, 0.292), (0, s * 0.63, 0)), 0x17181b, 'paint')
    for s, d in ((-1, 'L'), (1, 'R')):
        x = s * 0.46; m.put(ball((x - s * 0.03, 0.92, 0), 0.07, 18), iron, 'steel', f'upper{d}') ; m.put(tub((s * 0.30, 0.80, 0), (x - s * 0.03, 0.92, 0), 0.034, 12), iron, 'steel', 'torso'); [m.put(lat([(-0.02, 0.034), (-0.005, 0.056), (0.008, 0.06), (0.014, 0.034)], (x, 0.86 - 0.042 * k, 0), 'y', 16), por, 'mask', f'upper{d}') for k in range(4)]; m.put(ball((x, 0.665, 0), 0.052, 16), copper, 'metal', f'fore{d}'); m.put(lat([(0.63, 0.036), (0.45, 0.036)], (x, 0, 0), 'y', 14), 0x2a1a14, 'polymer', f'fore{d}'); [m.put(lat([(-0.009, 0.038), (0, 0.048), (0.009, 0.038)], (x, 0.62 - 0.019 * k, 0), 'y', 14), copper, 'metal', f'fore{d}') for k in range(9)]; m.put(ball((x, 0.395, 0.01), 0.075, 20), 0xb8bec4, 'metal', f'fore{d}'); m.put(L.ring('band', (x, 0.735, 0), (0.064, 0.064), 0.03, 0.008, segments=18), P.HOSTILE, 'cloth', f'upper{d}') if s < 0 else None; bolt((x, 0.33, 0.03), (x - s * 0.10, 0.12, 0.10), f'fore{d}', 0.010, 5, 0.03)
        lx = s * 0.18; m.put(hull([(lx + a_ * 0.075, 0.45, z) for a_ in S2 for z in (-0.09, 0.09)] + [(lx + a_ * 0.06, 0.22, z) for a_ in S2 for z in (-0.07, 0.07)], 0.014), rust, 'steel', f'thigh{d}'); m.put(lat([(-0.08, 0), (-0.08, 0.06), (0.08, 0.06), (0.08, 0)], (lx, 0.19, 0), 'x', 18), copper, 'metal', f'shin{d}'); [m.put(lat([(-0.022, 0.045), (-0.006, 0.072), (0.01, 0.075), (0.016, 0.045)], (lx, 0.145 - 0.04 * k, 0), 'y', 18), por, 'mask', f'shin{d}') for k in range(2)]; m.put(lat([(0, 0.15), (0.03, 0.145), (0.055, 0.09), (0.08, 0.06)], (lx, 0, 0.03), 'y', 8, rot=(0, math.pi / 8, 0)), rust, 'steel', f'shin{d}'); [m.put(spike((lx + math.cos(t) * 0.12, 0.03, 0.03 + math.sin(t) * 0.12), (lx + math.cos(t) * 0.20, 0.004, 0.03 + math.sin(t) * 0.20), 0.022, sides=6), iron, 'steel', f'shin{d}') for t in (0.5, math.pi / 2, math.pi - 0.5)]
    return m


# ------------------------------------------------------------------ C: the frozen frame

def c():
    m = Model('lagspike-c', L.blob_bones([('spikes', 'torso', (0, 0, 0)), ('jaw', 'torso', (0, 0.42, 0.05))]), girth=BLOB, sigma=0.03)
    ice, deep, core, dead, hot = 0xc4d8ee, 0x5a5aa8, 0xb88aff, 0x4a3a46, 0xe8d8ff
    frost = lambda p: mix(mix(deep, ice, np.clip(0.5 + fbm(p, 6, 3, 3), 0, 1)), 0xffffff, np.clip(noise(p, 40, 4) - 0.35, 0, 1)); flesh = P.flesh(dead, 0x2a2436, 0x7a3a5a, 6); t_ = lambda o, c, f='mask', b_='torso', **k: m.put(o, c, f, b_, **k)
    rng = np.random.default_rng(21)
    def shard(q, d, n, r, bone, col=None, sides=5):
        q, d = np.array(q, float), np.array(d, float); d /= np.linalg.norm(d); u = np.cross(d, (0.3, 1, 0.2)); u /= np.linalg.norm(u); v = np.cross(d, u); a0 = rng.uniform(0, math.tau)
        ring = lambda t, rr: [tuple(q + d * n * t + (math.cos(a0 + math.tau * i / sides) * u + math.sin(a0 + math.tau * i / sides) * v) * rr) for i in range(sides)]
        tip = q + d * n + u * r * 0.4; m.put(hull(ring(0, r * 0.75) + ring(0.42, r) + [tuple(tip)], 0.002, 1), col or (lambda p: mix(frost(p), 0xffffff, np.clip(np.linalg.norm(p - q, axis=1) / n - 0.5, 0, 0.5))), 'mask', bone, wear=0.5)
    # A body thrown backwards in mid-scream.
    f = Field(); f.add(E, (0, 0.80, 0), (0.30, 0.32, 0.24)); f.add(E, (0, 0.56, 0), (0.24, 0.14, 0.19), blend=0.08); f.add(E, (0, 1.05, -0.02), (0.22, 0.16, 0.18), blend=0.08)
    for s in S2: f.add(E, (s * 0.30, 0.93, 0), (0.12, 0.10, 0.11), blend=0.06)
    f.cut(E, (0, 0.70, 0.20), (0.145, 0.20, 0.13), blend=0.04); f.push(lambda p: -0.012 * fbm(p, 9, 3, 5) - 0.008 * ridges(p, 7, 4)); t_(sculpt(f, (-0.47, 0.38, -0.3), (0.47, 1.25, 0.3), 0.0105, 6000), flesh, 'skin')
    f = Field(); f.add(E, (0, 0.70, 0.10), (0.13, 0.18, 0.10)); f.push(lambda p: 0.018 * noise(p, 17, 5)); t_(sculpt(f, (-0.18, 0.48, -0.05), (0.18, 0.92, 0.25), 0.0095, 1000), lambda p: mix(core, 0x4a1a8a, np.clip(fbm(p, 10) + 0.4, 0, 1)), 'glow'); [t_(cable([(s * 0.03, 0.88 - 0.075 * i, 0.215 - 0.004 * i), (s * 0.12, 0.90 - 0.075 * i, 0.225), (s * 0.20, 0.86 - 0.075 * i, 0.17)], [0.010, 0.021, 0.026], 8), 0xc9c0c8, 'bone') for s in S2 for i in range(5)]
    # Three faces: this frame, and the two either side of it.
    def face(c_, rot, k, bone, ghost=False):
        f = Field(); f.add(E, (0, 0.05, 0), (0.15, 0.19, 0.16)); f.add(E, (0, -0.10, 0.045), (0.105, 0.13, 0.10), blend=0.05); f.add(E, (0, 0.02, 0.15), (0.02, 0.045, 0.026), blend=0.03)
        for s in S2: f.cut(E, (s * 0.062, 0.055, 0.152), (0.042, 0.050, 0.055), blend=0.018); f.add(E, (s * 0.10, -0.01, 0.10), (0.036, 0.03, 0.036), blend=0.03)
        f.cut(E, (0, -0.115, 0.13), (0.060, 0.098, 0.075), blend=0.016); f.push(lambda p: -0.008 * fbm(p, 12, 3, 7) - 0.006 * ridges(p, 9, 3)); place = lambda o: L.place(L.place(o, (0, 0, 0), rot, k), c_)
        t_(place(sculpt(f, (-0.2, -0.27, -0.2), (0.2, 0.27, 0.22), 0.0085, 3200)), frost if ghost else flesh, 'mask' if ghost else 'skin', bone); [t_(place(ball((s * 0.062, 0.05, 0.118), 0.022, 14)), core if ghost else hot, 'glow', bone) for s in S2]; t_(place(ball((0, -0.115, 0.075), (0.052, 0.088, 0.045), 16)), core, 'glow', bone)
        for i in range(8): x = (i - 3.5) * 0.0145; [t_(place(spike((x, -0.115 + e * (0.088 - 9 * x * x), 0.142), (x, -0.115 + e * (0.045 - 6 * x * x), 0.150), 0.0085, sides=6)), 0xe6dfea, 'bone', bone) for e in S2]
    face((0.0, 1.27, 0.06), (-0.38, 0.0, 0.06), 1.0, 'torso'); face((-0.21, 1.20, 0.0), (-0.22, -0.62, 0.42), 0.86, 'spikes', True); face((0.21, 1.22, -0.02), (-0.25, 0.66, -0.36), 0.86, 'spikes', True)
    # The scream, solid: shards bursting back and up off it.
    for i in range(34):
        t = rng.uniform(0.55, math.tau - 0.55); el = rng.uniform(-0.1, 1.25); d = np.array((math.sin(t) * math.cos(el), math.sin(el), math.cos(t) * math.cos(el)));  q = np.array((0, 0.98, -0.04)) + d * np.array((0.26, 0.30, 0.2)); n = rng.uniform(0.18, 0.40) * (1.35 if d[2] < -0.2 else 1.0) * (1.2 if el > 0.7 else 1.0); shard(q, d + (0, 0.22, -0.12), n, rng.uniform(0.032, 0.064), 'spikes', None if i % 6 else (lambda p: K.rgb(core)[None].repeat(len(p), 0)))
    for i in range(9): t = rng.uniform(0, math.tau); d = np.array((math.sin(t), rng.uniform(-0.4, 0.5), math.cos(t) * 0.8)); q = np.array((0, 0.9, 0)) + d * rng.uniform(0.62, 0.74); shard(q, d, rng.uniform(0.05, 0.12), rng.uniform(0.016, 0.03), 'spikes', sides=4)
    # Arms thrown out, frozen over to the elbow; hands with too many frames of fingers.
    for s, d in ((-1, 'L'), (1, 'R')):
        x = s * 0.46; f = Field(); f.limb([(s * 0.32, 0.93, 0), (x, 0.92, 0), (x + s * 0.03, 0.78, 0.01), (x, 0.66, 0.0), (x + s * 0.01, 0.54, 0.02), (x, 0.44, 0.03)], [0.08, 0.075, 0.056, 0.05, 0.056, 0.042], blend=0.03); f.push(lambda p: -0.008 * fbm(p, 12, 3, 5) - 0.005 * ridges(p, 9, 3)); t_(sculpt(f, (min(s * 0.25, s * 0.6), 0.36, -0.12), (max(s * 0.25, s * 0.6), 1.05, 0.13), 0.0085, 1700), flesh, 'skin', ['torso', f'upper{d}', f'fore{d}']); P.claws(m, flesh, hot, s, x=x, y=0.45, size=1.25, fingers=6)
        for i in range(5): shard((x + s * 0.03, 0.88 - 0.10 * i, -0.02), (s * 1.0, 0.45, -0.5), 0.17 - 0.015 * i, 0.03, f'upper{d}' if i < 3 else f'fore{d}')
        lx = s * 0.17; f = Field(); f.limb([(lx * 0.8, 0.50, 0), (lx * 1.15, 0.36, 0.04), (lx, 0.20, 0.05), (lx, 0.08, -0.01)], [0.11, 0.095, 0.062, 0.055], blend=0.04); [f.limb([(lx, 0.06, 0.0), (lx + k * 0.055, 0.04, 0.10), (lx + k * 0.07, 0.018, 0.17)], [0.05, 0.034, 0.016], blend=0.02) for k in (-1, 0, 1)]; f.push(lambda p: -0.008 * fbm(p, 12, 3, 5) - 0.005 * ridges(p, 9, 3)); f.cut(B, (0, -0.1, 0), (1, 0.1, 1)); t_(sculpt(f, (min(lx * 2.1, 0), -0.01, -0.13), (max(lx * 2.1, 0), 0.62, 0.22), 0.0088, 1900), flesh, 'skin', ['hips', f'thigh{d}', f'shin{d}']); [shard((lx + math.cos(t) * 0.06, 0.02, math.sin(t) * 0.07), (math.cos(t), 0.9, math.sin(t)), 0.13, 0.034, f'shin{d}') for t in (0.3 if s > 0 else math.pi - 0.3, -0.9 if s > 0 else math.pi + 0.9, -math.pi / 2)]
    t_(L.ring('band', (-0.485, 0.80, 0.008), (0.066, 0.066), 0.045, 0.009, segments=20), P.HOSTILE, 'cloth', 'upperL')
    return m
