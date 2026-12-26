import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surfMat, glowMat, cloudMat, TONE, boxGeo, cylGeo, sphereGeo, coneGeo, torusGeo } from '../render/index';
import { hiddenMat } from '../render/materials';
import { DEFAULT_MATERIAL, MATERIAL_SET, planarUVs, setInfo } from '../render/surfaces';
import { OVERLAY_GAP, OVERLAY_SUNK, OVERLAY_THICK } from '../render/impacts';
import { partPlanes, type Piece } from './planes';
import { SURF } from '../render/palette';
import type { SurfKey } from '../render/palette';
import type { MaterialTag } from '../render/surfaces';
import type { Box, World } from '../physics';
import type { Breakable, BreakableKind, Level, LevelKey, LevelSurface } from '../types';

const surfaces: readonly SurfKey[] = ['block', 'hot', 'dark', 'accent', 'foliage', 'boss'];
const yAxis = new THREE.Vector3(0, 1, 0);

/** Flags shared by every primitive. `mat`/`surface` win over `tone`. */
export interface BuildOpts {
  mat?: SurfKey;
  surface?: SurfKey;
  tone?: number;
  /**
   * What the piece is made of, for the realistic tiers (render/surfaces.ts).
   * Low still draws the surface key; without a tag the key's default applies.
   */
  material?: MaterialTag;
  /**
   * Drawn on the flat look only: detail the realistic tiers' textures already
   * carry (paving joints), which would draw a second grid over the texture's.
   */
  flatOnly?: boolean;
  /**
   * Drawn on the realistic tiers only (docs/VISUALS.md, R6): bevelled trim,
   * kerbs and backdrops that make the textured boxes read as built places.
   * Low never draws it, so Low looks as it always did. Visual only: it has
   * no collider and is never a surface a bullet lands on (`impactFor`).
   */
  realOnly?: boolean;
  /**
   * The geometry brings its own texture coordinates (in the material's tile,
   * as `planarUVs` makes them) and index: a displaced shell whose faces
   * planar UVs would split into loose triangles, and so into a lightmap chart
   * each (level/mexico-dressing.ts).
   */
  ownUVs?: boolean;
  /**
   * A per-building shade on the realistic tiers (V16): an sRGB colour
   * multiplied over the piece's material, white (the default) keeps it. Low
   * never loads it (`surfaceGeometry`).
   */
  tint?: number;
  rotation?: THREE.Euler;
  /** Keep this piece as its own object instead of merging it. */
  separate?: boolean;
  /** A separate piece the level moves (the drones): left out of the baked lighting. */
  moving?: boolean;
  /** Stationary trim lit by the probe grid, outside the static lightmap. */
  probeLit?: boolean;
  noCollide?: boolean;
  /**
   * It glows: neon, screens, lit windows. Unlit in its surface colour on Low;
   * on the realistic tiers its material's colour is added as emission at this
   * strength (the bloom picks it up). Visual only, and only on a `separate`
   * piece, which keeps its own material.
   */
  glow?: number;
  /**
   * How strongly a glowing piece lights the bake round it (render/lightmap.ts `glowEmitters`), in place of `glow`:
   * a thin neon tube or a lamp's head is small, so it must shine far brighter into the bake than it is drawn to
   * light the street the way the eye expects. Zero keeps a small accent out of the bake.
   */
  light?: number;
  noNav?: boolean;
  noShoot?: boolean;
  noGrapple?: boolean;
  segments?: number;
  tag?: unknown;
}

export interface StairOpts extends BuildOpts {
  rise?: number;
  run?: number;
}

/** A stair flight: `LevelBuilder.stairs`'s arguments. */
export interface StairFlight {
  x: number;
  y: number;
  z: number;
  dir: '+x' | '-x' | '+z' | '-z';
  n: number;
  width: number;
  opts: StairOpts;
}

export interface PlaneOpts extends BuildOpts {
  scale?: number;
  radiusStep?: number;
  heightStep?: number;
  speed?: number;
}

/** A cloud bank: its centre and a size scale. The bank lies across the line to the map centre. */
export type CloudBank = readonly [x: number, y: number, z: number, scale: number];

export interface BreakOpts {
  hp?: number;
  tone?: number;
}

/** `[from, to]` along the wall axis, with an optional `[bottom, top]` height window. */
export type Gap = [number, number, number?, number?];

/** The marker lists on `Level`, all of them `THREE.Vector3[]`. */
export type MarkerKind = 'spawns' | 'snipers' | 'pickups' | 'rings' | 'arenaSpawns';

const _tint = new THREE.Color();
const IDENTITY = new THREE.Matrix4();
const WHITE = 0xffffff;

/**
 * A piece ready to merge: texture coordinates in the material's tile size
 * (planar per face, `planarUVs`), in the geometry's current space, and an
 * index. Boxes keep their own; a smooth sphere or cylinder shares vertices
 * between faces that need different coordinates, so it splits into separate
 * triangles first. Every primitive leaves here in the same layout, so any of
 * them can merge. Its vertex colours for the realistic tiers (linear: a
 * `color` attribute it came with, as the rock shells', times its `tint`) wait
 * in `userData.colours`, null for plain white: the renderer puts them on when
 * a realistic look first goes on (`LevelSurface.colours`), so Low uploads none.
 */
function surfaceGeometry(geometry: THREE.BufferGeometry, material: MaterialTag, tint = WHITE, ownUVs = false): THREE.BufferGeometry {
  const tile = setInfo(MATERIAL_SET[material]).tile;
  let out = geometry;
  if (ownUVs) {
    if (!geometry.index || !geometry.getAttribute('uv')) throw new Error('ownUVs: the geometry needs its index and uv');
  } else if (!planarUVs(geometry, tile)) {
    out = geometry.toNonIndexed();
    geometry.dispose();
    planarUVs(out, tile);
    out.setIndex([...Array(out.getAttribute('position').count).keys()]);
  }
  const own = out.getAttribute('color');
  let colours: Float32Array | null = null;
  if (own || tint !== WHITE) {
    _tint.set(tint);
    const count = out.getAttribute('position').count;
    colours = new Float32Array(3 * count);
    for (let i = 0; i < count; i++) {
      colours[3 * i] = _tint.r * (own ? own.getX(i) : 1);
      colours[3 * i + 1] = _tint.g * (own ? own.getY(i) : 1);
      colours[3 * i + 2] = _tint.b * (own ? own.getZ(i) : 1);
    }
    out.deleteAttribute('color');
  }
  out.userData.colours = colours;
  return out;
}

/** The merged pieces' colours in merge order (`surfaceGeometry`), white where a piece has none; null if none has any. */
function mergedColours(geometries: readonly THREE.BufferGeometry[]): Float32Array | null {
  if (!geometries.some(g => g.userData.colours)) return null;
  const out = new Float32Array(3 * geometries.reduce((n, g) => n + g.getAttribute('position').count, 0)).fill(1);
  let at = 0;
  for (const g of geometries) {
    if (g.userData.colours) out.set(g.userData.colours as Float32Array, at);
    at += 3 * g.getAttribute('position').count;
  }
  return out;
}

/** Duck-typed like the rest of three, so a mesh from any build still matches. */
/**
 * Pieces merged into one geometry (V19), each moved by its matrix first (a
 * copy; the pieces are left as they are). Every piece keeps only the
 * attributes all of them have, and goes non-indexed if any of them is.
 */
function mergeMoved(pieces: readonly { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4 }[]): THREE.BufferGeometry {
  const indexed = pieces.every(({ geometry }) => geometry.index !== null);
  const names = Object.keys(pieces[0]!.geometry.attributes).filter(name => pieces.every(({ geometry }) => name in geometry.attributes));
  const copies = pieces.map(({ geometry, matrix }) => {
    const copy = new THREE.BufferGeometry();
    for (const name of names) copy.setAttribute(name, geometry.getAttribute(name).clone());
    if (indexed) copy.setIndex(geometry.index!.clone());
    copy.applyMatrix4(matrix);
    return indexed ? copy : copy.toNonIndexed();
  });
  const merged = mergeGeometries(copies, false);
  for (const copy of copies) copy.dispose();
  if (!merged) throw new Error('V19: pieces could not be merged');
  return merged;
}

function isMesh(node: THREE.Object3D): node is THREE.Mesh {
  return 'isMesh' in node && node.isMesh === true;
}

export class LevelBuilder {
  scene: THREE.Scene;
  world: World;
  tone: typeof TONE;
  /**
   * World-space pieces waiting to merge, per surface key, then per material
   * tag (a flat-only piece under `flat`).
   */
  parts: Map<SurfKey, Map<MaterialTag | 'flat', THREE.BufferGeometry[]>>;
  /** The same for realistic-only pieces (`BuildOpts.realOnly`), merged into meshes of their own. */
  realParts: Map<SurfKey, Map<MaterialTag | 'flat', THREE.BufferGeometry[]>>;
  /**
   * Every visible piece's world box, tag and surface key, so `finish` can say
   * what a bare collider (a `collider()` call with no mesh of its own) stands
   * for: the piece it overlaps most.
   */
  pieces: { min: THREE.Vector3; max: THREE.Vector3; material: MaterialTag; surf: SurfKey; overlay: boolean }[];
  /** Every fixed piece's drawn triangles, for `partPlanes`. */
  drawn: Piece[];
  /** Every stair flight as built (`stairs`), for the realistic tiers' stringers (level/dressing.ts). */
  flights: StairFlight[];
  level: Level;

  constructor(scene: THREE.Scene, world: World, key: LevelKey, arena: boolean) {
    this.scene = scene;
    this.world = world;
    this.tone = TONE;
    this.parts = new Map();
    this.realParts = new Map();
    this.pieces = [];
    this.drawn = [];
    this.flights = [];
    const p = key === 'shibuya' ? 60 : key === 'mexico' ? 62 : key === 'house' ? 39 : arena && key === 'downtown' ? 68 : 55;
    this.level = {
      key, arena, playerStart: key === 'shibuya' ? new THREE.Vector3(-4, 0.15, 19) : new THREE.Vector3(0, 0, key === 'mexico' ? 16 : key === 'house' ? 21 : 42),
      bounds: { minX: -p, maxX: p, minZ: -p, maxZ: p },
      spawns: [], snipers: [], pickups: [], rings: [], arenaSpawns: [], teamSpawns: [],
      movers: [], animated: [], breakables: [], meshes: [], surfaces: [], dressing: null,
      shadow: { center: new THREE.Vector3(), radius: p * 1.15 },
    };
  }

  addObject<T extends THREE.Object3D>(obj: T): T {
    obj.traverse(child => {
      if (isMesh(child)) child.castShadow = child.receiveShadow = true;
    });
    this.scene.add(obj);
    this.level.meshes.push(obj);
    return obj;
  }

  mesh(geometry: THREE.BufferGeometry, pos: THREE.Vector3 | [number, number, number],
    opts: BuildOpts = {}): THREE.Mesh {
    const key = opts.mat ?? opts.surface ?? surfaces[opts.tone ?? TONE.PRIMARY] ?? 'block';
    const material = opts.material ?? DEFAULT_MATERIAL[key], real = !!opts.realOnly;
    if (opts.glow && !opts.separate) throw new Error('BuildOpts.glow needs a separate piece.');
    const object = new THREE.Mesh(geometry, real ? hiddenMat() : opts.glow ? glowMat(key) : surfMat(key));
    if (Array.isArray(pos)) object.position.fromArray(pos);
    else object.position.copy(pos);
    if (opts.rotation) object.rotation.copy(opts.rotation);
    if (!opts.flatOnly && !opts.moving && !opts.probeLit && !real) this._piece(geometry, object, material, key, !!opts.noCollide);
    if (opts.separate) {
      object.geometry = surfaceGeometry(geometry, material, opts.tint, opts.ownUVs);
      if (!opts.moving) this._draws(object.geometry, object, key, material, opts, geometry.userData.parts as number[] | undefined);
      const colours = object.geometry.userData.colours as Float32Array | null;
      delete object.geometry.userData.colours;
      this.level.surfaces.push({ mesh: object, surf: key, materials: [opts.flatOnly ? null : material], static: !opts.moving && !opts.probeLit, moving: opts.moving,
        ...(real ? { realOnly: true } : {}), ...(opts.glow ? { glow: opts.glow } : {}), ...(opts.light !== undefined ? { light: opts.light } : {}), ...(colours ? { colours } : {}) });
      return this.addObject(object);
    }
    object.updateMatrix();
    // A piece built in place (the rock shells, the stringers) keeps its arrays as they are.
    if (!object.matrix.equals(IDENTITY)) geometry.applyMatrix4(object.matrix);
    const parts = real ? this.realParts : this.parts;
    let tags = parts.get(key);
    if (tags === undefined) parts.set(key, tags = new Map());
    const tag = opts.flatOnly && !real ? 'flat' : material;
    let group = tags.get(tag);
    if (group === undefined) tags.set(tag, group = []);
    const ready = surfaceGeometry(geometry, material, opts.tint, opts.ownUVs);
    this._draws(ready, null, key, material, opts);
    group.push(ready);
    return object;
  }

  /** Note a fixed piece's triangles and looks for `partPlanes`; `parts`: a batch's triangle counts, one per piece in it. */
  _draws(geometry: THREE.BufferGeometry, object: THREE.Object3D | null, surf: SurfKey, material: MaterialTag, opts: BuildOpts, parts?: readonly number[]): void {
    const glow = opts.glow ? '*' : '', low = opts.realOnly ? null : `${SURF[surf]}${glow}`;
    const real = opts.flatOnly ? null : `${material}|${surf}|${opts.tint ?? WHITE}${glow}`;
    let first = 0;
    for (const count of parts ?? [(geometry.index?.count ?? geometry.getAttribute('position').count) / 3]) {
      this.drawn.push({ geometry, object, first, count, low, real });
      first += count;
    }
  }

  /** Record a piece's world box: its geometry as `object` (not yet applied) places it. `overlay`: it has no collider of its own. */
  _piece(geometry: THREE.BufferGeometry, object: THREE.Object3D, material: MaterialTag, surf: SurfKey, overlay: boolean): void {
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    if (!box) return;
    object.updateMatrix();
    const world = box.clone().applyMatrix4(object.matrix);
    this.pieces.push({ min: world.min, max: world.max, material, surf, overlay });
  }

  /** The tag and key of a piece's collider, for `impactFor` (render/impacts.ts). */
  _tagBox(box: Box, opts: BuildOpts): Box {
    const surf = opts.mat ?? opts.surface ?? surfaces[opts.tone ?? TONE.PRIMARY] ?? 'block';
    box.data.material = opts.material ?? DEFAULT_MATERIAL[surf];
    box.data.surf = surf;
    return box;
  }

  /**
   * A loose piece in the flat palette, not merged (breakable props, figure
   * accessories): textured on the realistic tiers like the merged level.
   */
  part(geometry: THREE.BufferGeometry, surf: SurfKey, material: MaterialTag = DEFAULT_MATERIAL[surf]): THREE.Mesh {
    const mesh = new THREE.Mesh(surfaceGeometry(geometry, material), surfMat(surf));
    mesh.castShadow = mesh.receiveShadow = true;
    this.level.surfaces.push({ mesh, surf, materials: [material], static: false });
    return mesh;
  }

  collider(x: number, y: number, z: number, w: number, h: number, d: number,
    opts: BuildOpts = {}): Box {
    return this.world.addBox(new THREE.Vector3(x - w / 2, y, z - d / 2),
      new THREE.Vector3(x + w / 2, y + h, z + d / 2), {
        noNav: !!opts.noNav, noShoot: !!opts.noShoot,
        noGrapple: !!opts.noGrapple, ...(opts.tag === undefined ? {} : { tag: opts.tag }),
      });
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number,
    opts: BuildOpts = {}): Box | null {
    this.mesh(boxGeo(w, h, d), [x, y + h / 2, z], opts);
    return opts.noCollide || opts.realOnly ? null : this._tagBox(this.collider(x, y, z, w, h, d, opts), opts);
  }

  slab(x1: number, z1: number, x2: number, z2: number, top: number, thickness: number,
    opts: BuildOpts = {}): Box | null {
    return this.box((x1 + x2) / 2, top - thickness, (z1 + z2) / 2,
      x2 - x1, thickness, z2 - z1, opts);
  }

  wall(axis: 'x' | 'z', a1: number, a2: number, fixed: number, base: number, height: number,
    thickness: number, gaps: readonly Gap[] = [], opts: BuildOpts = {}): void {
    const cuts = [...new Set([a1, a2, ...gaps.flatMap(g => [
      Math.max(a1, Math.min(a2, g[0])), Math.max(a1, Math.min(a2, g[1])),
    ])])].sort((a, b) => a - b);
    for (let i = 1; i < cuts.length; i++) {
      const lo = cuts[i - 1], hi = cuts[i];
      // ponytail: `i` is in range, but `noUncheckedIndexedAccess` cannot see that.
      if (lo === undefined || hi === undefined) continue;
      const mid = (lo + hi) / 2;
      if (hi - lo < 0.005) continue;
      const holes = gaps.filter(g => g[0] < mid && g[1] > mid)
        .map((g): [number, number] => [Math.max(0, g[2] ?? 0), Math.min(height, g[3] ?? height)])
        .filter(g => g[1] > g[0]).sort((a, b) => a[0] - b[0]);
      let bottom = 0;
      const solid = (top: number) => {
        if (top - bottom < 0.005) return;
        if (axis === 'x') this.box(mid, base + bottom, fixed, hi - lo, top - bottom, thickness, opts);
        else this.box(fixed, base + bottom, mid, thickness, top - bottom, hi - lo, opts);
      };
      for (const [from, to] of holes) { solid(from); bottom = Math.max(bottom, to); }
      solid(height);
    }
  }

  stairs(x: number, y: number, z: number, dir: '+x' | '-x' | '+z' | '-z', n: number, width: number,
    opts: StairOpts = {}): void {
    const rise = opts.rise ?? 4 / 14, run = opts.run ?? 0.45;
    const alongX = dir.endsWith('x'), sign = dir.startsWith('-') ? -1 : 1;
    this.flights.push({ x, y, z, dir, n, width, opts: { ...opts, rise, run } });
    for (let i = 0; i < n; i++) {
      const distance = sign * (i + 0.5) * run;
      this.box(x + (alongX ? distance : 0), y, z + (alongX ? 0 : distance),
        alongX ? run + 0.004 : width, (i + 1) * rise,
        alongX ? width : run + 0.004, opts);
    }
  }

  rail(x1: number, z1: number, x2: number, z2: number, y: number, opts: BuildOpts = {}): Box {
    const length = Math.hypot(x2 - x1, z2 - z1), alongX = Math.abs(x2 - x1) > Math.abs(z2 - z1);
    const x = (x1 + x2) / 2, z = (z1 + z2) / 2;
    const look: BuildOpts = { mat: 'metal', ...opts, noCollide: true };
    this.box(x, y + 0.9, z, alongX ? length : 0.12, 0.12, alongX ? 0.12 : length, look);
    const n = Math.max(1, Math.round(length / 2));
    for (let i = 0; i <= n; i++) {
      this.box(x1 + (x2 - x1) * i / n, y, z1 + (z2 - z1) * i / n, 0.1, 0.9, 0.1, look);
    }
    return this.collider(x, y, z, alongX ? length : 0.12, 1, alongX ? 0.12 : length,
      { ...opts, noNav: true, noShoot: true });
  }

  cylinder(x: number, y: number, z: number, r: number, h: number,
    opts: BuildOpts = {}): Box | null {
    this.mesh(cylGeo(r, h, opts.segments ?? 8, 'y'), [x, y + h / 2, z], opts);
    return opts.noCollide || opts.realOnly ? null : this._tagBox(this.collider(x, y, z, 1.6 * r, h, 1.6 * r, opts), opts);
  }

  sphere(x: number, y: number, z: number, r: number, opts: BuildOpts = {}): THREE.Mesh {
    return this.mesh(sphereGeo(r, opts.segments ?? 8), [x, y, z], opts);
  }

  ring(x: number, y: number, z: number, orientation: 'x' | 'y' | 'z' = 'y'): void {
    const rotation = new THREE.Euler(orientation === 'y' ? Math.PI / 2 : 0,
      orientation === 'x' ? Math.PI / 2 : 0, 0);
    this.mesh(torusGeo(0.6, 0.1), [x, y, z], { mat: 'accent', rotation });
    this.marker('rings', x, y, z);
  }

  marker(kind: MarkerKind, x: number, y: number, z: number): void {
    this.level[kind].push(new THREE.Vector3(x, y, z));
  }

  planes(n: number, baseRadius: number, baseHeight: number, opts: PlaneOpts = {}): void {
    const scale = opts.scale ?? 1, radiusStep = opts.radiusStep ?? 12;
    const heightStep = opts.heightStep ?? 6, speed = opts.speed ?? 0.11;
    for (let i = 0; i < n; i++) {
      const geo = coneGeo(1.2 * scale, 4 * scale, 3);
      geo.rotateX(Math.PI / 2);
      const mesh = this.mesh(geo, [0, 0, 0], { material: 'painted-metal', ...opts, separate: true, moving: true });
      const r = baseRadius + i * radiusStep, h = baseHeight + i * heightStep;
      const s = speed + 0.01 * i, phase = 2.1 * i;
      const next = new THREE.Vector3();
      const update = (time: number) => {
        const a = s * time + phase, ahead = a + 0.05;
        mesh.position.set(Math.cos(a) * r, h + 3 * Math.sin(2.3 * a), 0.7 * r * Math.sin(a));
        next.set(Math.cos(ahead) * r, h + 3 * Math.sin(2.3 * ahead), 0.7 * r * Math.sin(ahead));
        mesh.lookAt(next);
        mesh.rotateZ(0.6 * Math.sin(3 * a));
      };
      update(0);
      this.level.movers.push({ mesh, radius: 2.2 * scale });
      this.level.animated.push({ mesh, update });
    }
  }

  /**
   * Low-poly cloud banks merged into one mesh: one draw call, no fog and no
   * shadows, so they sit against the sky dome like the sun disc does.
   */
  clouds(banks: readonly CloudBank[], puffs = 7): void {
    const parts: THREE.BufferGeometry[] = [];
    for (const [x, y, z, s] of banks) {
      const angle = Math.atan2(z, x), tx = -Math.sin(angle), tz = Math.cos(angle);
      for (let i = 0; i < puffs; i++) {
        const mid = (puffs - 1) / 2, along = (i - mid) * 6.5 * s;
        const r = (5 + 2.5 * Math.sin(1.9 * i + angle) ** 2) * s * (i === Math.round(mid) ? 1.35 : 1);
        const puff = new THREE.IcosahedronGeometry(r, 1);
        puff.scale(1.25, 0.62, 1);
        puff.rotateY(Math.PI / 2 - angle); // long axis along the bank, broadside to the map
        puff.translate(x + tx * along, y + 1.8 * s * Math.sin(2.3 * i), z + tz * along);
        parts.push(puff);
      }
    }
    const geometry = mergeGeometries(parts, false);
    for (const part of parts) part.dispose();
    if (!geometry) return;
    const mesh = this.addObject(new THREE.Mesh(geometry, cloudMat()));
    mesh.castShadow = mesh.receiveShadow = false;
  }

  /** Glass occupies the clear opening. Its triangles share one animated batch per map. */
  windowPane(axis: 'x' | 'z', along: number, fixed: number, bottom: number, width: number, height: number): void {
    const x = axis === 'x';
    const centre = new THREE.Vector3(x ? along : fixed, bottom + height / 2, x ? fixed : along);
    const half = new THREE.Vector3(x ? width : 0.035, height, x ? 0.035 : width).multiplyScalar(0.5);
    (this.level.windows ??= []).push({ min: centre.clone().sub(half), max: centre.add(half) });
  }

  breakable(kind: BreakableKind, x: number, y: number, z: number, w: number, h: number, d: number,
    parts: THREE.Object3D[], opts: BreakOpts = {}): Breakable {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.add(...parts);
    this.addObject(group);
    const box = this.collider(x, y, z, w, h, d, { noNav: true });
    const prop: Breakable = { id: this.level.breakables.length, kind, group, hp: opts.hp ?? 1,
      pos: new THREE.Vector3(x, y + h / 2, z), alive: true, tone: opts.tone ?? TONE.ACCENT, box };
    box.data.breakable = prop;
    this.level.breakables.push(prop);
    return prop;
  }

  /**
   * Merge a posed hierarchy's meshes that move together (V19: Mexico's
   * mariachis, about 23 meshes each): each goes, in its nearest `moving`
   * ancestor's space (or the root's), into one mesh per such ancestor and
   * material, so the pivots the animation turns still carry it. Level parts
   * (`part`) merge per surface key and tag and stay level surfaces (the look
   * swaps their materials); hidden meshes are left as they are. Call it once
   * the root is in the level (`addObject` sets the shadow flags).
   */
  rigid(root: THREE.Object3D, moving: readonly THREE.Object3D[]): void {
    root.updateWorldMatrix(true, true);
    const anchors = new Set([root, ...moving]);
    const bySurface = new Map(this.level.surfaces.map(surface => [surface.mesh, surface]));
    const batches = new Map<string, { anchor: THREE.Object3D; meshes: THREE.Mesh[]; surface: LevelSurface | undefined }>();
    const shown = (node: THREE.Object3D): boolean => {
      for (let n: THREE.Object3D | null = node; n && n !== root.parent; n = n.parent) if (!n.visible) return false;
      return true;
    };
    root.traverse(node => {
      if (!isMesh(node) || !shown(node) || Array.isArray(node.material)) return;
      let anchor: THREE.Object3D = node.parent ?? root;
      while (!anchors.has(anchor) && anchor.parent) anchor = anchor.parent;
      const surface = bySurface.get(node);
      const look = surface ? `${surface.surf}|${surface.materials.join()}` : node.material.uuid;
      const key = `${anchor.uuid}|${look}|${node.castShadow}${node.receiveShadow}`;
      let batch = batches.get(key);
      if (!batch) batches.set(key, batch = { anchor, meshes: [], surface });
      batch.meshes.push(node);
    });
    const inverse = new THREE.Matrix4();
    for (const { anchor, meshes, surface } of batches.values()) {
      if (meshes.length < 2) continue;
      inverse.copy(anchor.matrixWorld).invert();
      const geometry = mergeMoved(meshes.map(mesh => ({ geometry: mesh.geometry, matrix: new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld) })));
      const first = meshes[0]!, merged = new THREE.Mesh(geometry, first.material);
      merged.castShadow = first.castShadow;
      merged.receiveShadow = first.receiveShadow;
      anchor.add(merged);
      for (const mesh of meshes) {
        mesh.removeFromParent();
        if (mesh.geometry.userData.shared !== true) mesh.geometry.dispose();
      }
      if (!surface) continue;
      const gone = new Set<THREE.Object3D>(meshes);
      this.level.surfaces = this.level.surfaces.filter(entry => !gone.has(entry.mesh));
      this.level.surfaces.push({ ...surface, mesh: merged });
    }
  }

  /**
   * V19: every breakable prop's parts drawn as one mesh per surface key,
   * with a group per tag (as the merged level), not one mesh a part (Mexico's
   * 48 props are 249 parts). The parts stay in their props' groups, hidden,
   * and stay level surfaces, so they wear the look in force: a break throws
   * them as debris as before (game/breakables.ts), and when the group leaves
   * the scene the batch drops that prop's triangles, its vertices collapsed
   * onto one point (a partial buffer upload). Hits, break events and
   * respawns (a level reload) never read a mesh.
   */
  _batchBreakables(): void {
    const bySurface = new Map(this.level.surfaces.map(surface => [surface.mesh, surface]));
    type Piece = { mesh: THREE.Mesh; prop: Breakable };
    const batches = new Map<SurfKey, Map<MaterialTag, Piece[]>>();
    for (const prop of this.level.breakables) {
      prop.group.updateWorldMatrix(true, true);
      for (const mesh of prop.group.children) {
        const surface = isMesh(mesh) ? bySurface.get(mesh) : undefined, tag = surface?.materials[0];
        if (!surface || !isMesh(mesh) || surface.materials.length !== 1 || !tag) continue;
        let tags = batches.get(surface.surf);
        if (!tags) batches.set(surface.surf, tags = new Map());
        let pieces = tags.get(tag);
        if (!pieces) tags.set(tag, pieces = []);
        pieces.push({ mesh, prop });
      }
    }
    const ranges = new Map<Breakable, { position: THREE.BufferAttribute; start: number; count: number }[]>();
    for (const [surf, tags] of batches) {
      const groups = [...tags.values()], pieces = groups.flat();
      const geometry = mergeMoved(pieces.map(({ mesh }) => ({ geometry: mesh.geometry, matrix: mesh.matrixWorld })));
      const position = geometry.getAttribute('position') as THREE.BufferAttribute;
      let start = 0, vertex = 0;
      groups.forEach((group, i) => {
        const count = group.reduce((n, { mesh }) => n + (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count), 0);
        geometry.addGroup(start, count, i);
        start += count;
      });
      for (const { mesh, prop } of pieces) {
        const count = mesh.geometry.getAttribute('position').count;
        let list = ranges.get(prop);
        if (!list) ranges.set(prop, list = []);
        list.push({ position, start: vertex, count });
        vertex += count;
        mesh.visible = false;
      }
      const batch = this.addObject(new THREE.Mesh(geometry, surfMat(surf)));
      batch.name = 'breakables';
      this.level.surfaces.push({ mesh: batch, surf, materials: [...tags.keys()], static: false });
    }
    for (const [prop, list] of ranges) {
      const parts = prop.group.children.filter(isMesh);
      prop.group.addEventListener('removed', () => {
        // A level being torn down removes the groups of props still standing: nothing to do.
        if (prop.alive) return;
        for (const { position, start, count } of list) {
          const array = position.array, x = array[3 * start]!, y = array[3 * start + 1]!, z = array[3 * start + 2]!;
          for (let i = start; i < start + count; i++) position.setXYZ(i, x, y, z);
          position.addUpdateRange(3 * start, 3 * count);
          position.needsUpdate = true;
        }
        for (const part of parts) part.visible = true;
      });
    }
  }

  /**
   * Merge the pieces, one mesh per surface key with one geometry group per
   * material tag. Low draws each mesh whole in its surface colour, one call as
   * before; the realistic tiers give the groups their tags' materials
   * (render/index.ts), one call per tag. Neither look rebuilds geometry.
   */
  finish(): Level {
    partPlanes(this.drawn, this.level, this.world);
    this.drawn = [];
    for (const [parts, realOnly] of [[this.parts, false], [this.realParts, true]] as const) {
      for (const [surf, tags] of parts) {
        const groups = [...tags.values()], geometries = groups.flat();
        // ponytail: @types/three types mergeGeometries as non-null, but it returns null on
        // mismatched attributes, so the guard below is live despite looking dead.
        const geometry = mergeGeometries(geometries, false);
        if (!geometry) throw new Error('Level geometry could not be merged.');
        const colours = mergedColours(geometries);
        geometry.userData = {};
        let start = 0;
        groups.forEach((group, i) => {
          const count = group.reduce((n, part) => n + (part.index?.count ?? 0), 0);
          geometry.addGroup(start, count, i);
          start += count;
        });
        for (const part of geometries) part.dispose();
        // Realistic-only pieces start hidden, as Low (the renderer's default look) shows them.
        const mesh = this.addObject(new THREE.Mesh(geometry, realOnly ? hiddenMat() : surfMat(surf)));
        const materials = [...tags.keys()].map(tag => (tag === 'flat' ? null : tag));
        this.level.surfaces.push({ mesh, surf, materials, static: true, ...(realOnly ? { realOnly } : {}), ...(colours ? { colours } : {}) });
      }
      parts.clear();
    }
    this._batchBreakables();
    this._listOverlays();
    this._tagBareColliders();
    this.world.finalize();
    return this.level;
  }

  /**
   * A thin piece with no collider of its own laid on a collider's face (a
   * path on the lawn, paint on a road, a band on a wall) goes on that
   * collider's `overlays`, so a bullet hitting there shows the piece's
   * surface and leaves its hole on top (render/impacts.ts `surfaceAt`).
   */
  _listOverlays(): void {
    const axes = ['x', 'y', 'z'] as const;
    const near = (gap: number) => gap >= -OVERLAY_SUNK && gap <= OVERLAY_GAP;
    const overlays = this.pieces.filter(piece => piece.overlay && axes.some(axis => piece.max[axis] - piece.min[axis] <= OVERLAY_THICK));
    for (const box of this.world.boxes) {
      if (box.data.noShoot) continue;
      for (const piece of overlays) {
        // Overlapping the box across all three axes, padded by the gap: then lying on one of its faces.
        if (piece.max.x < box.min.x - OVERLAY_GAP || piece.min.x > box.max.x + OVERLAY_GAP
          || piece.max.y < box.min.y - OVERLAY_GAP || piece.min.y > box.max.y + OVERLAY_GAP
          || piece.max.z < box.min.z - OVERLAY_GAP || piece.min.z > box.max.z + OVERLAY_GAP) continue;
        const on = axes.some(axis => piece.max[axis] - piece.min[axis] <= OVERLAY_THICK
          && axes.every(a => a === axis || (piece.max[a] > box.min[a] && piece.min[a] < box.max[a]))
          && (near(piece.min[axis] - box.max[axis]) || near(box.min[axis] - piece.max[axis])));
        if (on) (box.data.overlays ??= []).push({ min: piece.min, max: piece.max, material: piece.material, surf: piece.surf });
      }
    }
  }

  /**
   * A collider made without a mesh (a stair ramp, a furniture block, a roof
   * over merged pieces) takes the tag of the visible piece it overlaps most,
   * by volume (a flat piece counts by area). Boxes nothing overlaps (the
   * invisible map shell) stay untagged and read as concrete.
   */
  _tagBareColliders(): void {
    const pad = 0.02;
    for (const box of this.world.boxes) {
      if (box.data.material !== undefined || box.data.breakable) continue;
      let best = 0;
      for (const piece of this.pieces) {
        const dx = Math.min(box.max.x, piece.max.x + pad) - Math.max(box.min.x, piece.min.x - pad);
        const dy = Math.min(box.max.y, piece.max.y + pad) - Math.max(box.min.y, piece.min.y - pad);
        const dz = Math.min(box.max.z, piece.max.z + pad) - Math.max(box.min.z, piece.min.z - pad);
        if (dx <= 0 || dy <= 0 || dz <= 0) continue;
        const overlap = dx * dy * dz;
        if (overlap <= best) continue;
        best = overlap;
        box.data.material = piece.material;
        box.data.surf = piece.surf;
      }
    }
    this.pieces = [];
  }
}
