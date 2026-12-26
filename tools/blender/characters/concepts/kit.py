"""
Building blocks for the enemy redesign concepts: models to look at and choose
from in the concept viewer (tools/characters/concepts/), not game assets yet.

A `Model` collects pieces in game space (metres, +y up, +z forward; see
../core.py), each with a finish (a material name the viewer dresses), a vertex
colour and bone weights, then bakes occlusion and edge wear into the vertex
colours and exports one skinned GLB. Its bones carry the game's pivot names,
so a humanoid concept moves with the same pose as today's enemy.
"""

import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
import core as L  # noqa: E402
import sdf as S  # noqa: E402

W = L.W
G = L.G
E, R, B = S.ellipsoid, S.round_cone, S.box
smooth01 = L.smoothstep

# Finishes with a hard edge that wears bright, and how much.
WEAR = {'paint': 0.55, 'polymer': 0.35, 'steel': 0.7, 'metal': 0.5, 'bone': 0.25, 'wood': 0.3, 'mask': 0.2, 'leather': 0.25}


def rgb(c):
    return np.array(W.srgb(c) if isinstance(c, int) else c, float)


def mix(a, b, t):
    """Blend two colours by an array `t` (0..1), one row per vertex."""
    t = np.clip(np.asarray(t, float), 0, 1)[:, None]
    a = a if isinstance(a, np.ndarray) and a.ndim == 2 else rgb(a)[None]
    b = b if isinstance(b, np.ndarray) and b.ndim == 2 else rgb(b)[None]
    return a * (1 - t) + b * t


# ------------------------------------------------------------------ noise

def _hash(ix, iy, iz, seed):
    h = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 974634777) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffff) / 65535.0


def noise(p, freq=1.0, seed=0):
    """Smooth value noise, -1..1. `freq` may be one number or one per axis (stretched noise)."""
    q = np.asarray(p, np.float64) * np.asarray(freq, np.float64)
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
                out = out + w * _hash(i[..., 0] + dx, i[..., 1] + dy, i[..., 2] + dz, seed)
    return out * 2 - 1


def fbm(p, freq, octaves=3, seed=0):
    f = np.asarray(freq, float)
    return sum(noise(p, f * 2 ** k, seed + k) * 0.5 ** k for k in range(octaves)) / 1.6


def ridges(p, freq, seed=0):
    """Thin raised lines (veins, creases), 0..1."""
    return np.clip(1 - np.abs(noise(p, freq, seed)) * 6, 0, 1)


def cloth(amp=0.007, freq=(9, 5, 9), seed=0):
    """Loose cloth: soft drape folds (longer up and down) with a few sharper creases."""
    def fn(p):
        warp = p + 0.05 * np.stack([noise(p, 5, seed + 7), noise(p, 5, seed + 8), noise(p, 5, seed + 9)], -1)
        return -amp * (0.7 * noise(warp, freq, seed) + 0.6 * (1 - 2 * np.abs(noise(warp, np.asarray(freq) * 1.7, seed + 3))))
    return fn


# ------------------------------------------------------------------ fields

class Field(S.Field):
    """`sdf.Field` with a displacement step (`push`), an intersection (`keep`) and curved limbs (`limb`)."""

    def push(self, fn):
        self.ops.append(('push', fn, None, 0))
        return self

    def keep(self, fn, *args, blend=0.005):
        self.ops.append(('keep', fn, args, blend))
        return self

    def limb(self, pts, radii, blend=0.02, inner=0.03):
        self.ops.append(('add', chain, (pts, radii, inner), blend))
        return self

    def evaluate(self, p):
        d = None
        for op, fn, args, k in self.ops:
            if op == 'push':
                d = d + fn(p)
                continue
            v = fn(p, *args)
            if op == 'add':
                d = v if d is None else S.smin(d, v, k)
            elif op == 'cut':
                d = S.smax(d, -v, k)
            else:
                d = S.smax(d, v, k)
        return d


def chain(p, pts, radii, inner=0.03):
    d = None
    for a, b, ra, rb in zip(pts, pts[1:], radii, radii[1:]):
        # Equal ends make `round_cone` divide by nothing useful; a hair's difference is invisible.
        v = R(p, a, b, ra, rb + 1e-5)
        d = v if d is None else S.smin(d, v, inner)
    return d


def torus(p, centre, axis, r, t):
    q = p - np.asarray(centre, np.float32)
    n = np.asarray(axis, np.float32)
    n = n / np.linalg.norm(n)
    h = q @ n
    flat = np.linalg.norm(q - h[..., None] * n, axis=-1)
    return np.hypot(flat - r, h) - t


def plane(p, point, normal):
    n = np.asarray(normal, np.float32)
    return (p - np.asarray(point, np.float32)) @ (n / np.linalg.norm(n))


# ------------------------------------------------------------------ meshes

def catmull(pts, steps=6):
    P = [np.asarray(q, float) for q in pts]
    if len(P) < 3:
        return P
    P = [2 * P[0] - P[1], *P, 2 * P[-1] - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        for k in range(steps):
            t = k / steps
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [P[-2]]


def cable(pts, r, sides=8, steps=6, flat=1.0):
    """A round (or `flat`tened) tube along a smooth curve; `r` one radius, or one per point (tapering horns, roots)."""
    path = catmull(pts, steps)
    n = len(path)
    if np.isscalar(r):
        radii = [r] * n
    else:
        radii = list(np.interp(np.linspace(0, len(r) - 1, n), range(len(r)), r))
    verts, faces = [], []
    t0 = path[1] - path[0]
    side = np.cross(t0, (0, 1, 0) if abs(t0[1]) < 0.9 * np.linalg.norm(t0) else (1, 0, 0))
    for i, q in enumerate(path):
        t = path[min(i + 1, n - 1)] - path[max(i - 1, 0)]
        t = t / max(1e-9, np.linalg.norm(t))
        side = side - t * (side @ t)
        side = side / max(1e-9, np.linalg.norm(side))
        up = np.cross(t, side)
        for k in range(sides):
            a = math.tau * k / sides
            verts.append(tuple(q + radii[i] * (math.cos(a) * side + math.sin(a) * flat * up)))
    for i in range(n - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            faces.append([a, b, b + sides, a + sides])
    faces.append(list(range(sides)))
    faces.append(list(range((n - 1) * sides, n * sides)))
    return W.smooth(L.obj_from('cable', verts, faces), 60)


def sculpt(field, lo, hi, step=0.008, tris=4000, smooth=2):
    o = L.soft('soft', field, lo, hi, step, tris, smooth)
    # No bevels to wear: its small triangles are not edges.
    o['soft'] = True
    return o


def hull(points, bevel=0.01, segments=2):
    """An armour block: the convex hull of some game points, its edges bevelled."""
    bm = bmesh.new()
    for q in points:
        bm.verts.new(G(*q))
    made = bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.delete(bm, geom=list({g for g in made['geom_interior'] + made['geom_unused'] if isinstance(g, bmesh.types.BMVert)}), context='VERTS')
    bmesh.ops.dissolve_limit(bm, angle_limit=0.02, verts=bm.verts, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = W._object('hull', bm)
    W.bevel(o, bevel, segments, 20)
    return W.apply_all(o)


def block(x0, x1, y0, y1, z0, z1):
    return [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]


def slice_(o, planes):
    """Cut a soft piece's triangles along planes [(point, normal)], so a painted edge there comes out clean."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    for point, normal in planes:
        bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], dist=1e-5, plane_co=G(*point), plane_no=G(*normal))
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.to_mesh(o.data)
    bm.free()
    return o


def ball(c, r, seg=20):
    """A smooth ball or ellipsoid (`r` one radius or three)."""
    r = (r, r, r) if np.isscalar(r) else r
    rings = seg // 2
    o = L.lathe('ball', [(-math.cos(math.pi * k / rings), max(0.0, math.sin(math.pi * k / rings)) if 0 < k < rings else 0.0) for k in range(rings + 1)],
                (0, 0, 0), 'y', seg)
    W.smooth(o, 180)
    return L.place(o, c, (0, 0, 0), r)


def text(words, height, depth, centre, rot=(0, 0, 0)):
    """Raised letters facing +z."""
    curve = bpy.data.curves.new('text', 'FONT')
    curve.body, curve.size, curve.extrude = words, height, depth / 2
    curve.align_x, curve.align_y = 'CENTER', 'CENTER'
    curve.resolution_u = 3
    tmp = bpy.data.objects.new('text', curve)
    bpy.context.scene.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp)
    o = W._link(bpy.data.objects.new('text', me))
    # Text lies in Blender's xy plane facing +z: stand it up to face -y (the game's +z).
    o.data.transform(Matrix.Rotation(math.pi / 2, 4, 'X'))
    return L.place(o, centre, rot)


def refine(o, longest=0.06):
    """Split a flat piece's long edges, so occlusion and painted patterns have vertices to live on."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    for _ in range(6):
        long = [e for e in bm.edges if e.calc_length() > longest]
        if not long:
            break
        bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(o.data)
    bm.free()
    return o


# ------------------------------------------------------------------ model

HUMAN_ENDS = {'hips': (0, 0.10, 0), 'torso': (0, 0.28, 0), 'chest': (0, 0.2, 0), 'head': (0, 0.25, 0.02), 'foot': (0, -0.05, 0.12),
              'fore': (0, -0.34, 0), 'shoulder': (0, 0, 0)}
HUMAN_GIRTH = {'hips': 0.13, 'torso': 0.14, 'chest': 0.16, 'head': 0.1, 'shoulder': 0.05}


class Model:
    def __init__(self, ident, bones, girth=None, sigma=0.022):
        L.reset()
        self.id, self.bones = ident, bones
        self.at = L.world_positions(bones)
        self.girth = girth or HUMAN_GIRTH
        self.sigma = sigma
        self.parts = []
        # Arms and body shade only themselves: arms at rest would leave dark smudges on the sides when they lift.
        self.apart = False

    # -- weights
    def _end(self, bone):
        base = np.array(self.at[bone])
        kids = [np.array(self.at[b]) for b, parent, pos in self.bones if parent == bone and any(pos)]
        key = bone.rstrip('LR')
        if key in HUMAN_ENDS:
            return base + np.array(HUMAN_ENDS[key])
        return kids[0] if kids else base + np.array((0, -0.12, 0))

    def skin(self, p, names):
        """Weights by nearness to each bone's length, its body's girth allowed for; the four nearest kept."""
        d = []
        for n in names:
            a, b = np.array(self.at[n]), self._end(n)
            ab = b - a
            t = np.clip(((p - a) @ ab) / max(1e-9, ab @ ab), 0, 1)
            d.append(np.linalg.norm(p - a - t[:, None] * ab, axis=1) - self.girth.get(n.rstrip('LR'), self.girth.get('*', 0.05)))
        d = np.stack(d, 1)
        w = np.exp(-(d - d.min(1, keepdims=True)) / self.sigma)
        if w.shape[1] > 4:
            cut = np.sort(w, 1)[:, -4][:, None]
            w = np.where(w >= cut, w, 0)
        return w / w.sum(1, keepdims=True)

    def put(self, o, colour, finish='paint', bone='torso', wear=None, crisp=False):
        """
        Add a piece: `colour` an sRGB hex or a function of its game-space
        vertices giving linear colours; `bone` the one it rides, a list to
        blend between by nearness, or a function giving {bone: weights}.
        `crisp` colours whole faces (painted stripes) instead of vertices.
        """
        W.bake_transform(o)
        p = L.game_coords(o)
        faces = None
        if crisp:
            faces = np.clip(colour(np.array([p[list(f.vertices)].mean(0) for f in o.data.polygons])), 0, 1)
        c = colour(p) if callable(colour) else np.repeat(rgb(colour)[None], len(p), 0)
        weights = {bone: np.ones(len(p))} if isinstance(bone, str) else bone(p) if callable(bone) else dict(zip(bone, self.skin(p, bone).T))
        o.data.materials.clear()
        o.data.materials.append(finish_material(finish))
        for poly in o.data.polygons:
            poly.material_index = 0
        self.parts.append(dict(o=o, c=np.clip(c, 0, 1), w=weights, finish=finish, faces=faces, wear=(0 if o.get('soft') else WEAR.get(finish, 0)) if wear is None else wear))
        return o

    def both(self, make, colour, finish='paint', bone='torso', wear=None):
        """One piece per side: `make(s)` for s = -1 (L) and 1 (R); a trailing '*' in the bone's name is the side's letter."""
        for s, side in ((-1, 'L'), (1, 'R')):
            made = make(s)
            b = [x.replace('*', side) for x in bone] if isinstance(bone, list) else bone.replace('*', side) if isinstance(bone, str) else bone
            for o in made if isinstance(made, list) else [made]:
                self.put(o, colour(s) if getattr(colour, 'sided', False) else colour, finish, b, wear)

    # -- output
    def finish(self, out):
        self._shade()
        rig = L.armature(self.id, self.bones)
        for part in self.parts:
            o = part['o']
            for name, w in part['w'].items():
                g = o.vertex_groups.new(name=f'{self.id}__{name}')
                levels = np.round(w, 3)
                for v in np.nonzero(levels > 0.004)[0]:
                    g.add([int(v)], float(levels[v]), 'REPLACE')
        body = W.join(f'{self.id}__body', [p['o'] for p in self.parts])
        body.parent = rig
        body.modifiers.new('rig', 'ARMATURE').object = rig
        tris = W.triangles(body)
        me = body.data
        attr = me.color_attributes['Col']
        me.color_attributes.active_color = attr
        me.color_attributes.render_color_index = me.color_attributes.find('Col')
        co = L.game_coords(body)
        L.export(os.path.join(out, f'{self.id}.glb'), [rig, body])
        return dict(triangles=tris, height=round(float(co[:, 1].max()), 3), floor=round(float(co[:, 1].min()), 3),
                    lo=[round(float(v), 3) for v in co.min(0)], hi=[round(float(v), 3) for v in co.max(0)])

    def _shade(self, rays=28, reach=0.28):
        """Occlusion into the colours' alpha; bright wear on bevels. One tree over every piece and the floor."""
        def arm(part):
            return self.apart and sum(float(np.mean(w)) for b, w in part['w'].items() if b.startswith(('upper', 'fore'))) > 0.5
        trees = {k: self._tree([p for p in self.parts if arm(p) == k]) for k in {arm(p) for p in self.parts}}
        rng = np.random.default_rng(3)
        z = np.sqrt(rng.random(rays))
        a = np.arange(rays) * 2.39996
        s = np.sqrt(1 - z * z)
        fan = np.stack([np.cos(a) * s, np.sin(a) * s, z], 1)
        for part in self.parts:
            tree = trees[arm(part)]
            self._shade_part(part, tree, fan, rays, reach)

    @staticmethod
    def _tree(parts):
        verts, faces = [], []
        for part in parts:
            me = part['o'].data
            base = len(verts)
            verts += [v.co.copy() for v in me.vertices]
            faces += [[base + i for i in f.vertices] for f in me.polygons]
        base = len(verts)
        verts += [Vector((x, y, -0.002)) for x, y in ((-4, -4), (4, -4), (4, 4), (-4, 4))]
        faces.append([base, base + 1, base + 2, base + 3])
        return BVHTree.FromPolygons(verts, faces)

    @staticmethod
    def _shade_part(part, tree, fan, rays, reach):
        o = part['o']
        me = o.data
        n = len(me.vertices)
        ao = np.ones(n)
        for i, v in enumerate(me.vertices):
            m = v.normal.to_track_quat('Z', 'Y').to_matrix()
            start = v.co + v.normal * 0.003
            shut = 0.0
            for d in fan:
                hit = tree.ray_cast(start, m @ Vector(d), reach)
                if hit[0] is not None:
                    shut += 1 - hit[3] / reach
            ao[i] = max(0.12, 1 - 1.15 * shut / rays)
        attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        p = L.game_coords(o)
        scuff = np.clip(0.55 + 0.9 * noise(p, 38, 5), 0, 1)
        data = np.ones((len(me.loops), 4), np.float32)
        for f in me.polygons:
            narrow = False
            if part['wear']:
                longest = max((me.vertices[f.vertices[k]].co - me.vertices[f.vertices[k - 1]].co).length for k in range(len(f.vertices)))
                narrow = f.area / max(longest, 1e-6) < 0.009
            for li in f.loop_indices:
                v = me.loops[li].vertex_index
                c = part['c'][v] if part['faces'] is None else part['faces'][f.index]
                if narrow:
                    k = part['wear'] * scuff[v]
                    c = c * (1 - k) + (c * 0.5 + 0.32) * k
                data[li, :3] = c
                data[li, 3] = ao[v]
        attr.data.foreach_set('color', data.ravel())
        for name in [x.name for x in me.color_attributes if x.name != 'Col']:
            me.color_attributes.remove(me.color_attributes[name])
        for name in [x.name for x in me.attributes if x.name == '_FX']:
            me.attributes.remove(me.attributes[name])
        while me.uv_layers:
            me.uv_layers.remove(me.uv_layers[0])


def finish_material(name):
    mat = bpy.data.materials.get(f'c-{name}')
    if mat is None:
        mat = bpy.data.materials.new(f'c-{name}')
        mat.use_nodes = True
        mat.use_backface_culling = True
    return mat


# ------------------------------------------------------------------ shared body parts

_glove = None


def gloves(m, colour, finish='leather', scale=1.0, open_left=True):
    """A pair of posed hands on the forearms: the right in a fist round the grip, the left ready for the handguard."""
    import body
    rest = body.glove_rest()
    for side, spec, flip in (('L', body.SUPPORT if open_left else body.GRIP, False), ('R', body.GRIP, True)):
        o = body.glove(rest, side, spec)
        if flip:
            c = L.mirror_x(o)
            bpy.data.objects.remove(o)
            o = c
        w = m.at[f'fore{side}'][0]
        L.place(o, (w - (0.26 if flip else -0.26) * 1.0, 0, 0))
        if scale != 1.0:
            cx, cy = w, 0.8
            L.place(o, (-cx, -cy, 0))
            o.data.transform(Matrix.Diagonal((scale, scale, scale, 1)))
            L.place(o, (cx, cy, 0))
        m.put(o, colour, finish, f'fore{side}')
    bpy.data.objects.remove(rest)


def boot(s, x, length=0.27, height=0.2, width=0.052, toe=0.05, z=0.0):
    """A boot's upper and its sole, as two pieces, standing on the floor under the ankle at `x`."""
    f = Field()
    f.add(E, (x, 0.075, 0.065 + z), (width, 0.062, length * 0.36), blend=0.02)
    f.add(E, (x, 0.062, length * 0.5 + z - 0.005), (width * 0.98, toe, 0.062), blend=0.04)
    f.add(R, (x, 0.09, -0.012 + z), (x, height, -0.018 + z), width * 0.98, width * 1.02, blend=0.03)
    f.cut(B, (x, height + 0.1, 0), (0.2, 0.1 - 0.004, 0.3))
    f.cut(B, (x, -0.076, 0.05), (0.3, 0.1, 0.4))
    upper = sculpt(f, (x - 0.11, 0, -0.15), (x + 0.11, height + 0.02, length + 0.06), 0.0065, 900)
    pts = []
    for k in range(20):
        a = math.tau * k / 20
        wide = width * (1.12 if math.sin(a) > 0 else 1.0)
        pts.append((math.cos(a) * wide, 0.052 + z + math.sin(a) * length * 0.53))
    sole = L.obj_from('sole', [(x + u, y, v) for y in (0.0, 0.03) for u, v in pts],
                      [list(range(20)), list(range(20, 40)), *[[k, (k + 1) % 20, 20 + (k + 1) % 20, 20 + k] for k in range(20)]])
    W.bevel(sole, 0.005, 1, 35)
    W.apply_all(sole)
    return upper, sole


def boots(m, colour, sole=0x1b1a19, bone='shin*', finish='leather', x=None, **kw):
    for s, side in ((-1, 'L'), (1, 'R')):
        ankle = x if x is not None else abs(m.at[f'shin{side}'][0])
        upper, under = boot(s, s * ankle, **kw)
        b = bone.replace('*', side)
        m.put(upper, colour, finish, [f'shin{side}', f'foot{side}'] if f'foot{side}' in m.at else b)
        m.put(under, sole, 'rubber', f'foot{side}' if f'foot{side}' in m.at else b)


LEGS = ['hips', 'thighL', 'shinL', 'thighR', 'shinR']
TRUNK = ['hips', 'torso', 'chest']
ARMS = ['chest', 'upperL', 'foreL', 'upperR', 'foreR']


def armband(m, y=1.2, colour=0xa3222e, bone='upperL', r=0.062, x=None):
    """The hostile red every enemy shows somewhere."""
    x = m.at['upperL'][0] if x is None else x
    m.put(L.ring('band', (x, y, 0.0), (r, r), 0.055, 0.007, segments=20), colour, 'cloth', bone)


def sleeves(m, colour, r=(0.082, 0.07, 0.066, 0.056), finish='cloth', fold=0.0045, seed=2, tris=1100, wrist=0.86, puff=0.0, top=None, cuts=None):
    """
    Two sleeves of their own (radii at the shoulder, elbow, mid-forearm and
    cuff): sculpted into the coat, they dragged its hem along with the hand.
    """
    for s, side in ((-1, 'L'), (1, 'R')):
        x, y, z = m.at[f'upper{side}']
        f = Field()
        f.limb([(x - s * 0.07, y + 0.035, 0), (x, y, 0), (x + s * 0.008, y - 0.16, -0.003), (x + s * 0.004, y - 0.3, -0.004), (x, wrist, 0.012)],
               [(top or r[0]) * 0.9, r[0], (r[0] + r[1]) / 2, r[1], r[3]], inner=0.05)
        f.add(E, (x + s * 0.003, (y - 0.3 + wrist) / 2, 0.004), (r[2], 0.1, r[2]), blend=0.03)
        if puff:
            f.add(E, (x, wrist + 0.025, 0.01), (r[3] + puff, 0.042, r[3] + puff), blend=0.02)
        if fold:
            f.push(cloth(fold, (11, 8, 11), seed + (s > 0)))
        f.cut(B, (x, wrist - 0.1, 0), (0.3, 0.1, 0.3), blend=0.008)
        pad = max(r) + 0.05
        o = sculpt(f, (x - pad - 0.06, wrist - 0.03, -pad), (x + pad + 0.06, y + pad + 0.03, pad), 0.0075, tris)
        m.put(slice_(o, cuts) if cuts else o, colour, finish, ['chest', f'upper{side}', f'fore{side}'], crisp=bool(cuts))
