"""
Shibuya's own kit (docs/shibuya.md): the street things that say Japan. A mamachari (the
city bicycle, basket and all), an A-frame shop board, a red paper lantern, a shop's noren
curtain, a Japan Post box, a rooftop FRP panel water tank and a TV aerial for the roofs, a
kei truck and a cluster of potted plants by a door. The board's and the noren's faces show
a `signs` cell (the Japan row of tools/blender/props/atlas.py).
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import lib  # noqa: E402
from lib import box, cylinder, lathe, piece, sphere, torus, tube  # noqa: E402

lib.reset()

piece('bicycle', small=True)
# A mamachari along x, 1.75 m: two 26-inch wheels, a step-through frame, a front basket, a rear rack, a
# chain guard, the stand down. Silver, for the placement's tint.
wheel_r, hub = 0.33, 0.34
for x in (-0.55, 0.55):
    torus(wheel_r, 0.04, (x, hub, 0), 'steel', 0x1d1f21, segments=18, sides=6, axis='z')
    torus(wheel_r - 0.03, 0.012, (x, hub, 0), 'steel', 0x9aa0a4, segments=18, sides=4, axis='z')
    cylinder(0.03, 0.09, (x, hub, 0), 'steel', 0x9aa0a4, segments=8, axis='z')
    # Mudguards over each wheel.
    guard = [(x + (wheel_r + 0.035) * math.cos(t), hub + (wheel_r + 0.035) * math.sin(t), 0) for t in (0.3, 0.9, 1.5, 2.1, 2.7)]
    tube(guard, 0.02, 'painted-metal', 0xc8ccd0, segments=5)
frame = 0xc8ccd0
tube([(-0.55, hub, 0), (-0.12, hub + 0.02, 0), (0.0, 0.88, 0)], 0.022, 'painted-metal', frame, segments=6)
tube([(-0.12, hub + 0.02, 0), (0.42, 0.86, 0), (0.48, 0.98, 0)], 0.026, 'painted-metal', frame, segments=6)
tube([(0.48, 0.98, 0), (0.55, hub, 0)], 0.018, 'painted-metal', frame, segments=6)
tube([(-0.55, hub, 0), (0.0, 0.88, 0)], 0.016, 'painted-metal', frame, segments=6)
box((0.26, 0.06, 0.16), (-0.02, 0.92, 0), 'fabric', 0x2a2b2e, bevel=0.015)
tube([(0.48, 1.04, -0.28), (0.42, 1.06, 0), (0.48, 1.04, 0.28)], 0.012, 'steel', 0x9aa0a4, segments=5)
box((0.3, 0.24, 0.34), (0.68, 0.92, 0), 'steel', 0x8e9397)
box((0.4, 0.02, 0.18), (-0.5, 0.74, 0), 'steel', 0x9aa0a4)
box((0.36, 0.08, 0.02), (-0.2, 0.36, 0.05), 'painted-metal', frame)
tube([(-0.55, hub, 0.04), (-0.62, 0.02, 0.12)], 0.01, 'steel', 0x5a5f63, segments=4)

piece('kanban')
# An A-frame shop board, 0.6 x 0.9 m, splayed 15 degrees: its front shows the placement's cell.
splay = math.radians(15)
box((0.6, 0.9, 0.03), (0, 0.44, 0.12), 'planks', 0x3b3226, rotation=(-splay, 0, 0), sign=True)
box((0.6, 0.9, 0.03), (0, 0.44, -0.12), 'planks', 0x3b3226, rotation=(splay, 0, 0))
box((0.62, 0.04, 0.05), (0, 0.9, 0), 'planks', 0x2e271e)

piece('chochin', small=True)
# A red paper lantern hanging from its origin: a black cap and foot, the paper ribbed, a cord.
profile = [(0.0, -0.06), (0.11, -0.06), (0.11, -0.1)]
for i in range(9):
    t = i / 8
    profile.append((0.11 + 0.13 * math.sin(math.pi * t) + 0.006 * (i % 2), -0.1 - 0.5 * t))
profile += [(0.11, -0.64), (0.11, -0.68), (0.0, -0.68)]
lathe(profile, 14, texture_set='fabric', colour=0xb8241f)
lathe([(0.0, -0.06), (0.115, -0.06), (0.115, -0.12), (0.0, -0.12)], 14, texture_set='painted-metal', colour=0x1c1c1e, flat=True)
lathe([(0.0, -0.6), (0.115, -0.6), (0.115, -0.68), (0.0, -0.68)], 14, texture_set='painted-metal', colour=0x1c1c1e, flat=True)
cylinder(0.006, 0.06, (0, -0.03, 0), 'steel', 0x1c1c1e, segments=4)

piece('noren')
# A shop's curtain over its door, 1.4 x 0.75 m, hung from a pole on two brackets: its front shows the cell.
box((1.4, 0.75, 0.01), (0, -0.405, 0.1), 'fabric', 0x24324f, sign=True)
cylinder(0.015, 1.5, (0, -0.02, 0.1), 'wood', 0x5a4632, segments=6, axis='x')
for x in (-0.65, 0.65):
    box((0.03, 0.03, 0.1), (x, -0.02, 0.05), 'steel', 0x3d4145)

piece('postbox')
# A Japan Post box: red, square, its top rounded, two slots and a white plate.
red = 0xc21f1f
box((0.42, 1.0, 0.36), (0, 0.5, 0), 'painted-metal', red, bevel=0.02)
cylinder(0.21, 0.36, (0, 1.0, 0), 'painted-metal', red, segments=12, axis='z')
box((0.44, 0.06, 0.38), (0, 0.06, 0), 'painted-metal', 0x2a2a2c)
for x in (-0.1, 0.1):
    box((0.14, 0.02, 0.01), (x, 0.86, 0.181), 'steel', 0x1c1c1e)
box((0.28, 0.16, 0.01), (0, 0.6, 0.181), 'paint', 0xf0eee8)
box((0.06, 0.06, 0.01), (0, 0.6, 0.187), 'paint', red)

piece('panel-tank')
# A rooftop FRP panel water tank, 3 x 1.5 x 2 m, on a steel base: cream panels in a 1 m grid, a ladder, a hatch.
cream = 0xd9d3c3
box((3.0, 1.5, 2.0), (0, 0.95, 0), 'paint', cream, bevel=0.03)
for x in (-1.0, 0.0, 1.0):
    for z in (-1.005, 1.005):
        box((0.04, 1.5, 0.02), (x, 0.95, z), 'paint', 0xc4bdab)
for y in (0.7, 1.2):
    for z in (-1.005, 1.005):
        box((3.0, 0.03, 0.02), (0, y, z), 'paint', 0xc4bdab)
for x in (-1.3, 0.0, 1.3):
    box((0.12, 0.2, 2.1), (x, 0.1, 0), 'steel', 0x4f5458)
box((0.6, 0.06, 0.6), (0.6, 1.73, 0.3), 'paint', 0xc4bdab)
for y in (0.4, 0.7, 1.0, 1.3, 1.6):
    box((0.4, 0.025, 0.025), (-0.9, y, 1.07), 'steel', 0x8e9397)
for x in (-1.08, -0.72):
    box((0.025, 1.5, 0.025), (x, 0.95, 1.07), 'steel', 0x8e9397)

piece('aerial')
# A TV aerial on a 3 m mast: a Yagi of eight elements on a boom, guy wires to the roof.
cylinder(0.025, 3.0, (0, 1.5, 0), 'steel', 0x8e9397, segments=6)
cylinder(0.012, 1.6, (0.2, 2.9, 0), 'steel', 0x8e9397, segments=4, axis='x')
for i in range(8):
    box((0.012, 0.012, 0.5 - i * 0.03), (-0.5 + i * 0.2, 2.9, 0), 'steel', 0x9aa0a4)
box((0.3, 0.05, 0.3), (0, 0.025, 0), 'steel', 0x5c6165)
for a in range(3):
    t = a * math.tau / 3 + 0.4
    tube([(0, 2.2, 0), (math.cos(t) * 1.2, 0.02, math.sin(t) * 1.2)], 0.004, 'steel', 0x5c6165, segments=4)

piece('kei-truck')
# A kei truck along x, 3.4 m: a white cab over the front axle, a flat bed with drop sides, black wheels.
white = 0xe9ebec
box((1.2, 1.25, 1.45), (1.05, 0.95, 0), 'painted-metal', white, bevel=0.06)
box((1.1, 0.5, 1.47), (1.12, 1.2, 0), 'glass', 0x1d2730)
box((0.04, 0.45, 1.3), (1.66, 1.12, 0), 'glass', 0x1d2730)
box((2.1, 0.12, 1.45), (-0.65, 0.66, 0), 'painted-metal', white)
for z in (-0.7, 0.7):
    box((2.1, 0.32, 0.04), (-0.65, 0.86, z), 'painted-metal', white)
box((0.04, 0.32, 1.45), (-1.68, 0.86, 0), 'painted-metal', white)
box((0.05, 0.6, 1.45), (0.42, 1.0, 0), 'steel', 0x5a5f63)
box((3.4, 0.25, 1.3), (-0.05, 0.42, 0), 'painted-metal', 0x2a2b2e)
for x in (-1.15, 1.1):
    for z in (-0.62, 0.62):
        cylinder(0.27, 0.17, (x, 0.27, z), 'rust', 0x1c1c1e, segments=12, axis='z')
for z in (-0.5, 0.5):
    box((0.03, 0.12, 0.22), (1.66, 0.72, z), 'paint', 0xf2efe6)

piece('plant-pots', small=True)
# A cluster of potted plants by a door: four pots, a polystyrene box of herbs, the leaves loose.
for i, (x, z, r, h) in enumerate(((-0.35, 0.0, 0.16, 0.26), (0.0, 0.08, 0.2, 0.3), (0.32, -0.02, 0.14, 0.22), (0.12, -0.28, 0.12, 0.18))):
    cylinder(r, h, (x, h / 2, z), 'terracotta', (0xa5583a, 0x3c3f42, 0xa5583a, 0x6c6f72)[i], segments=10, top=r * 1.18)
    leaf = sphere(r * 1.25, (x, h + r * 0.8, z), 'foliage', (0x4f6f3c, 0x5d7d44, 0x3f5f30, 0x6a8a4a)[i], subdivisions=1, scale=(1.0, 1.1, 1.0))
    lib.add_displace(leaf, 0.04, 0.08, seed=60 + i)
box((0.5, 0.18, 0.3), (-0.05, 0.09, 0.36), 'paint', 0xeceae4)
for k in range(5):
    sphere(0.07, (-0.25 + k * 0.1, 0.22, 0.36), 'foliage', 0x5d8a44, subdivisions=1)

out, preview = lib.options()
lib.export('japan', out, preview)
