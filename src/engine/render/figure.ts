import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rand } from '../util';
import { TONE, TONE_HEX, WHITE_HEX } from './palette';
import { charMat, hitTint, ownMaterial, propMat, sharedMaterial, tintable, unlitMat, makeLabelMaterial } from './materials';
import { boxGeo, cylGeo, sphereGeo, coneGeo, torusGeo } from './prims';
import { heroPart, hitRaycast, loadHeroParts, tacticalPart, tacticalTemplate, TACTICAL_MODELS, type TacticalKind } from './tactical';
import type { HeroId } from '../heroes';
import { OperatorMotion, type ClipGroup } from './operator-motion';
import { HIT_LAYER } from './operators';
import { staleFigure } from './fresh';

const DARK = TONE_HEX[TONE.DARK], ACCENT = TONE_HEX[TONE.ACCENT];

export type FigureKind = 'humanoid' | 'blob' | 'flyer';
export type BlobKind = 'bomber' | 'hitbox' | 'lagspike';
export type HatKind = 'none' | 'cap' | 'band' | 'helmet' | 'hood' | 'crown';
export type WeaponPropKind = 'none' | 'r4c' | 'rifle' | 'pistol' | 'shotgun' | 'sniper' | 'lmg' | 'blade' | 'knife' | 'hammer';
export type ClownMask = Exclude<TacticalKind, 'player'>;

export interface FigureOpts {
  kind: FigureKind;
  /** Blender-authored actor. Omit for the legacy decorative figures. */
  tactical?: TacticalKind;
  /** Who a player's figure looks like (heroes.ts); it is hit as the player's own model whoever it wears. */
  hero?: HeroId | null;
  /** Blob accessory set; default bomber. */
  blob?: BlobKind;
  /** Tone hex. Defaults to HOSTILE. */
  color?: number;
  /** Type scale, default 1. */
  scale?: number;
  bodyWidth?: number;
  headSize?: number;
  limbR?: number;
  hat?: HatKind;
  smile?: boolean;
  shield?: boolean;
  weapon?: WeaponPropKind;
  /** Enemy-only; remote players keep their unmasked faces. */
  mask?: ClownMask;
}

/**
 * The named joints and props every owner reaches into. Which ones exist depends
 * on the kind, so all are optional:
 *
 * - every kind: `hips`, `torso`, `head`, `face`, `eyes`, `deadEyes`, `tip`
 * - humanoid and blob: the arm, forearm, thigh and shin joints
 * - humanoid only: `hat`, `gunMount`, `weapon`, and `shield` when asked for
 * - flyer: `wingL`, `wingR`, `tail`; `hips` aliases `torso`, as does `head` except on the moderator
 * - blob: `cap`, `fuse`, `spark` (bomber), `lid` (hitbox), `spikes` (lagspike)
 */
export interface FigureParts {
  hips?: THREE.Object3D;
  torso?: THREE.Object3D;
  head?: THREE.Object3D;
  face?: THREE.Object3D;
  eyes?: THREE.Object3D;
  deadEyes?: THREE.Object3D;
  hat?: THREE.Object3D;
  shoulderL?: THREE.Object3D;
  shoulderR?: THREE.Object3D;
  upperL?: THREE.Object3D;
  upperR?: THREE.Object3D;
  foreL?: THREE.Object3D;
  foreR?: THREE.Object3D;
  thighL?: THREE.Object3D;
  thighR?: THREE.Object3D;
  shinL?: THREE.Object3D;
  shinR?: THREE.Object3D;
  /** Right forearm mount at (0, -0.29, 0.07). */
  gunMount?: THREE.Object3D;
  weapon?: THREE.Object3D;
  /** Muzzle / nose point, read for projectile and tracer origins. */
  tip?: THREE.Object3D;
  shield?: THREE.Object3D;
  wingL?: THREE.Object3D;
  wingR?: THREE.Object3D;
  tail?: THREE.Object3D;
  cap?: THREE.Object3D;
  fuse?: THREE.Object3D;
  spark?: THREE.Object3D;
  lid?: THREE.Object3D;
  spikes?: THREE.Object3D;
}
export type FigurePartName = keyof FigureParts;

/**
 * Hit-sphere centres, world-updated by the owner. `torso` and `head` always
 * exist (blob and flyer alias `head` to `torso`); the rest follow the limbs the
 * kind has, and `shield` only while the plate is attached.
 */
export interface FigureAnchors {
  head?: THREE.Object3D;
  torso?: THREE.Object3D;
  hips?: THREE.Object3D;
  armL?: THREE.Object3D;
  armR?: THREE.Object3D;
  foreL?: THREE.Object3D;
  foreR?: THREE.Object3D;
  legL?: THREE.Object3D;
  legR?: THREE.Object3D;
  shinL?: THREE.Object3D;
  shinR?: THREE.Object3D;
  shield?: THREE.Object3D;
}
export type FigureAnchorName = keyof FigureAnchors;

const HIT_REGIONS: Partial<Record<FigurePartName, FigureAnchorName>> = {
  head: 'head', torso: 'torso', hips: 'hips', shield: 'shield',
  upperL: 'armL', upperR: 'armR', foreL: 'foreL', foreR: 'foreR',
  thighL: 'legL', thighR: 'legR', shinL: 'shinL', shinR: 'shinR',
};
/**
 * Where a design's own pivots are not the ones its kind of body has (tools/blender/characters/concepts/): under the same
 * parent, metres. `muzzle` is where its shots leave, in front of the pivot named, for one with no gun in a hand.
 */
interface Rig { pivots?: Partial<Record<FigurePartName, readonly [number, number, number]>>; headHit?: readonly [number, number, number]; muzzle?: readonly [FigurePartName, number, number, number] }
const RIGS: Partial<Record<TacticalKind, Rig>> = {
  flyer: { pivots: { wingL: [-0.15, 0.05, 0], wingR: [0.15, 0.05, 0], tail: [0, 0, -0.22] } },
  carrier: { pivots: { wingL: [0, 0.10, 0.30], wingR: [0, 0.17, -0.34] } },
  // The hammer's face is its head.
  moderator: { pivots: { wingL: [-0.3, -0.05, 0], wingR: [0.3, -0.05, 0], head: [0, 0.17, 0.17] }, headHit: [0, 0, 0.02] },
  // The gun turns where it is mounted; the webcam over it is what a headshot hits.
  turret: { pivots: { head: [0, 0.26, 0] }, headHit: [0, 0.205, 0.06], muzzle: ['head', 0, -0.01, 0.68] },
  hitbox: { pivots: { lid: [0, 0.62, -0.02] } },
  bomber: { pivots: { spark: [0, 0.785, 0.03] } },
};
/** Designs that bring what they hold, or hold nothing: the game's gun is not drawn in their hand. */
const EMPTY_HANDED: ReadonlySet<TacticalKind> = new Set(['medic', 'smoker', 'parry', 'boss', 'ragequit', 'turret']);
const shotRay = new THREE.Raycaster();
// Under a worn operator the flat model's surfaces sit on `HIT_LAYER`: still the hit areas.
shotRay.layers.enable(HIT_LAYER);

/** The hit tint's peak (V15): this share of the tone's colour added to the figure's light (`Figure.setTint`). */
export const HIT_TINT = 0.5;
/** The tint `left` seconds before a flash of `length` seconds ends: the peak, fading linearly to none. */
export function flashAmount(left: number, length: number): number {
  return left <= 0 ? 0 : HIT_TINT * Math.min(1, left / length);
}

/**
 * A figure's hit surfaces (every node with a `hitPart`, in tree order, found
 * at its first `boundFigure`: all are made with the figure) and one sphere
 * round the world spheres three's `Mesh.raycast` tests them by, as they
 * stood at the last `boundFigure`, with the root's world matrix then.
 */
interface FigureBound {
  meshes: THREE.Mesh[] | null;
  center: THREE.Vector3;
  /** Negative: no bound now. */
  radius: number;
  world: Float64Array;
}
const bounds = new WeakMap<THREE.Object3D, FigureBound>();
const _sphere = new THREE.Sphere();
let _spheres = new Float64Array(64);
const _hits: THREE.Intersection[] = [];
const ascSort = (a: THREE.Intersection, b: THREE.Intersection) => a.distance - b.distance;

function hitMeshes(root: THREE.Object3D): THREE.Mesh[] | null {
  const meshes: THREE.Mesh[] = [];
  let plain = true;
  root.traverse(node => {
    if (!node.userData.hitPart) return;
    // Only three's own mesh test, or that test on the faces that can be hit, is known to find nothing outside the sphere.
    if (isMesh(node) && node.raycast === hitRaycast) { if (node.geometry.userData.hits !== 0) meshes.push(node); }
    else if (isMesh(node) && node.raycast === THREE.Mesh.prototype.raycast) meshes.push(node);
    else plain = false;
  });
  return plain ? meshes : null;
}

function under(node: THREE.Object3D, root: THREE.Object3D): boolean {
  for (let at: THREE.Object3D | null = node; at; at = at.parent) if (at === root) return true;
  return false;
}

/**
 * The owner has just brought `root`'s whole tree up to date (enemies/model.ts
 * `syncModel`): bound its hit surfaces for `raycastFigure`, valid while the
 * root's world matrix stays as it is now and nothing under it moves (only
 * `animate` moves a live figure's parts, and `syncModel` follows it).
 */
export function boundFigure(root: THREE.Object3D): void {
  let bound = bounds.get(root);
  if (!bound) bounds.set(root, bound = { meshes: hitMeshes(root), center: new THREE.Vector3(), radius: -1, world: new Float64Array(16) });
  bound.radius = -1;
  const meshes = bound.meshes;
  if (!meshes) return;
  if (_spheres.length < meshes.length * 4) _spheres = new Float64Array(meshes.length * 8);
  let n = 0, x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (const mesh of meshes) {
    // One torn off (the shield) is no longer tested.
    if (!under(mesh, root)) continue;
    const geometry = mesh.geometry;
    if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
    // As `Mesh.raycast` places it: the same products on the same matrix.
    const s = _sphere.copy((geometry.userData.hitSphere as THREE.Sphere | undefined) ?? geometry.boundingSphere!).applyMatrix4(mesh.matrixWorld), r = s.radius, c = s.center;
    if (!(r >= 0)) return;
    _spheres[n++] = c.x; _spheres[n++] = c.y; _spheres[n++] = c.z; _spheres[n++] = r;
    x0 = Math.min(x0, c.x - r); y0 = Math.min(y0, c.y - r); z0 = Math.min(z0, c.z - r);
    x1 = Math.max(x1, c.x + r); y1 = Math.max(y1, c.y + r); z1 = Math.max(z1, c.z + r);
  }
  if (n === 0) return;
  const center = bound.center.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  let radius = 0;
  for (let i = 0; i < n; i += 4) {
    radius = Math.max(radius, Math.hypot(_spheres[i]! - center.x, _spheres[i + 1]! - center.y, _spheres[i + 2]! - center.z) + _spheres[i + 3]!);
  }
  // Far wider than any rounding in three's sphere tests.
  radius = radius * (1 + 1e-6) + 1e-6;
  if (!Number.isFinite(radius)) return;
  bound.radius = radius;
  bound.world.set(root.matrixWorld.elements);
}

/** `root` stops being bounded (a corpse: its death pose moves it without `syncModel`). */
export function unboundFigure(root: THREE.Object3D): void {
  bounds.delete(root);
}

/**
 * What the bound says of a ray: 0, nothing (no bound, or one no longer
 * valid, or a ray it cannot judge); 1, it misses every hit surface's sphere
 * within `max` (each `Mesh.raycast` would stop at its sphere test); 2, the
 * bound holds and the ray may hit (every surface's world matrix is the one
 * the full update would compute).
 */
function judge(bound: FigureBound, root: THREE.Object3D, o: THREE.Vector3, d: THREE.Vector3, max: number): 0 | 1 | 2 {
  const r = bound.radius;
  if (!(r >= 0) || !(Math.abs(d.x * d.x + d.y * d.y + d.z * d.z - 1) <= 1e-10)) return 0;
  root.updateWorldMatrix(true, false);
  const m = root.matrixWorld.elements, w = bound.world;
  for (let i = 0; i < 16; i++) if (m[i] !== w[i]) return 0;
  const c = bound.center, x = c.x - o.x, y = c.y - o.y, z = c.z - o.z, r2 = r * r;
  const oc2 = x * x + y * y + z * z;
  // The origin inside: let the meshes judge (and the whole tree an origin that is not a number).
  if (!(oc2 > r2)) return oc2 <= r2 ? 2 : 0;
  const tca = x * d.x + y * d.y + z * d.z;
  if (tca < 0) return 1;
  const d2 = oc2 - tca * tca;
  if (d2 > r2) return 1;
  return tca - Math.sqrt(r2 - d2) > max ? 1 : 2;
}

/** Native mesh tests follow clothing, armour and animation without gaps between joints.
 * Weapons and labels are not damage surfaces. Detached shields leave the root automatically.
 * A bounded figure (`boundFigure`) skips a ray that misses its bound, and tests only its hit
 * surfaces otherwise: the same hits in the same order as the whole tree gives. */
export function raycastFigure(root: THREE.Object3D, origin: THREE.Vector3, direction: THREE.Vector3, max: number) {
  if (!root.visible) return null;
  const bound = bounds.get(root);
  const verdict = bound ? judge(bound, root, origin, direction, max) : 0;
  if (verdict === 1) return null;
  shotRay.set(origin, direction); shotRay.far = max;
  _hits.length = 0;
  if (verdict === 2) {
    for (const mesh of bound!.meshes!) {
      if (under(mesh, root) && mesh.layers.test(shotRay.layers)) mesh.raycast(shotRay, _hits);
    }
    _hits.sort(ascSort);
  } else {
    root.updateWorldMatrix(true, true);
    shotRay.intersectObject(root, true, _hits);
  }
  for (const hit of _hits) {
    const part = hit.object.userData.hitPart as FigureAnchorName | undefined;
    if (!part) continue;
    let visible = true;
    for (let node: THREE.Object3D | null = hit.object; node && node !== root; node = node.parent) {
      if (!node.visible) { visible = false; break; }
    }
    if (visible) return { part, dist: hit.distance, point: hit.point };
  }
  return null;
}

/**
 * What render/operators.ts reaches in a figure with a Blender model to put a
 * realistic operator on it (R7): its kind, pivots and flat surfaces (which
 * stay its hit areas), its clip state, its prop, and hooks the operator sets
 * while worn. Owners drive `motion` (enemies/model.ts, players.ts).
 */
export interface FigureRig {
  readonly kind: TacticalKind;
  readonly root: THREE.Group;
  readonly parts: FigureParts;
  /** The playable character it looks like, if any: the operator it wears (render/operators.ts). */
  readonly hero: HeroId | null;
  /** The flat model's surfaces: its hit areas on every tier. */
  readonly low: readonly THREE.Mesh[];
  /** Draw its flat model, or only keep it to be hit, under a worn operator (`worn`). */
  dress(worn: boolean): void;
  /** Its clip state, which its owner drives while it wears an operator (`worn`). */
  readonly motion: OperatorMotion;
  /** It wears a realistic operator now (set by render/operators.ts): only then do the clips matter. */
  worn: boolean;
  /** The worn operator's armature under the root (set by render/operators.ts), posed in the renderer's frame. */
  armature: THREE.Object3D | null;
  /** The prop mesh in hand (in the weapon group), if any. */
  prop(): THREE.Object3D | null;
  /**
   * Put `material` on `mesh` (a shared twin of a set material, render/materials.ts `twinMaterial`) while the hit tint
   * is off, and the figure's own copy of it, bound to its tint and mark, while it is on (a player's figure always
   * wears the copy); the copies are freed by `disown` or with the figure.
   */
  wear(mesh: THREE.Mesh, material: THREE.Material): void;
  disown(): void;
  /** Pieces lent to the debris and not yet back. */
  readonly lent: ReadonlySet<THREE.Object3D>;
  /** Disposed by its owner (it may still have pieces out in the debris). */
  disposed: boolean;
  /** Set by a worn operator: the prop changed, and a piece is about to be lent. */
  onWeapon: (() => void) | null;
  onLend: ((part: THREE.Object3D) => void) | null;
}

/** Where realistic operators come from (render/operators.ts `OperatorAssets`), set by the renderer. */
export interface OperatorSource {
  /** A figure that can wear one, while it lives; returns its leave. */
  enlist(rig: FigureRig): () => void;
}
let operatorSource: OperatorSource | null = null;
/** Set the operators' source; with `from`, only while that one is still in use. */
export function useOperatorSource(source: OperatorSource | null, from?: OperatorSource): void {
  if (from === undefined || operatorSource === from) operatorSource = source;
}

export interface Figure {
  root: THREE.Group;
  parts: FigureParts;
  anchors: FigureAnchors;
  /** A figure with a Blender model: what a realistic operator needs of it (`FigureRig`). */
  rig?: FigureRig;
  /** Normal eyes / X eyes. */
  setEyes(dead: boolean): void;
  setWeapon(kind: WeaponPropKind): void;
  /**
   * The hit tint (V15), on a figure with a Blender model: `amount` (0 to 1)
   * of the tone `color` added to its surfaces as light. Others ignore it.
   */
  setTint(amount: number, color: number): void;
  /** Detach for debris, remove its anchor. */
  dropShield(): THREE.Object3D | null;
  /**
   * `part` (a torn-off limb, the dropped gun or shield, or the whole root)
   * goes to the debris (effects.ts): the figure's own materials, which it
   * still wears, stay until the returned call, once the debris is gone.
   * With the root lent, `dispose` leaves its tree to the debris.
   */
  lend(part: THREE.Object3D): () => void;
  /** Free what the figure owns and stop following the props' source; its materials go once nothing lent is left. */
  dispose(): void;
}

interface FaceSets {
  root: THREE.Group;
  eyes: THREE.Group;
  dead: THREE.Group;
}

/** Duck-typed like the rest of three, so a mesh from any build still matches. */
function isMesh(node: THREE.Object3D): node is THREE.Mesh {
  return 'isMesh' in node && node.isMesh === true;
}

function group(parent: THREE.Object3D, name: string, x = 0, y = 0, z = 0): THREE.Group {
  const object = new THREE.Group();
  object.name = name;
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

function mesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, color: number,
  x = 0, y = 0, z = 0, unlit = false): THREE.Mesh {
  const object = new THREE.Mesh(geo, unlit ? unlitMat(color) : charMat(color));
  object.position.set(x, y, z);
  object.castShadow = !unlit;
  parent.add(object);
  return object;
}

function oval(parent: THREE.Object3D, color: number, x: number, y: number, z: number,
  rx: number, ry: number, rz: number): THREE.Mesh {
  const object = mesh(parent, sphereGeo(1), color, x, y, z);
  object.scale.set(rx, ry, rz);
  return object;
}

/**
 * `node` never moves against its parent again: three stops composing its
 * local matrix at every update and keeps the one composed now from the same
 * position, rotation and scale (`updateMatrix`), so every world matrix under
 * it comes out as before, to the bit. Nothing may write its transform after
 * this, except `lend` (the debris moves a lent piece: it turns the composing
 * back on first).
 */
function freeze(node: THREE.Object3D): void {
  node.updateMatrix();
  node.matrixAutoUpdate = false;
}

/** Shared and never drawn: tactical figures keep the pivots, not the surfaces. */
const EMPTY_GEO = new THREE.BufferGeometry();
EMPTY_GEO.userData.shared = true;

function stub(parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Mesh {
  const object = new THREE.Mesh(EMPTY_GEO, unlitMat(DARK));
  object.visible = false;
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

/**
 * A figure's own copies of shared materials (`ownMaterial`), by the material they copy, and the meshes that wear
 * one of the two (`makeFigure`'s `wear`).
 */
interface Wardrobe {
  copies: Map<THREE.Material, THREE.Material>;
  worn: { mesh: THREE.Mesh; material: THREE.Material; copy: THREE.Material }[];
}
const wardrobe = (): Wardrobe => ({ copies: new Map(), worn: [] });
function undress(into: Wardrobe): void {
  for (const copy of into.copies.values()) copy.dispose();
  into.copies.clear();
  into.worn.length = 0;
}

/** Tactical and template geometry outlives the figure holding it. */
function release(root: THREE.Object3D): void {
  root.traverse(object => { if (isMesh(object) && object.geometry.userData.shared !== true) object.geometry.dispose(); });
  root.removeFromParent();
}

function face(parent: THREE.Object3D, radius: number, smile?: boolean, mask?: ClownMask): FaceSets {
  if (mask) return clownFace(parent, radius, mask);
  const root = group(parent, 'face');
  const eyes = group(root, 'eyes'), dead = group(root, 'deadEyes');
  for (const sign of [-1, 1]) {
    const x = sign * radius * 0.37;
    oval(eyes, DARK, x, radius * 0.12, radius * 0.91, radius * 0.075, radius * 0.15, radius * 0.08);
    for (const turn of [-1, 1]) {
      const mark = mesh(dead, boxGeo(radius * 0.23, radius * 0.055, radius * 0.055), DARK,
        x, radius * 0.12, radius * 0.95);
      mark.rotation.z = turn * Math.PI / 4;
    }
  }
  if (smile) {
    const mouth = mesh(root, new THREE.TorusGeometry(radius * 0.34, radius * 0.038, 4, 8, Math.PI),
      DARK, 0, -radius * 0.08, radius * 0.93);
    mouth.rotation.z = Math.PI;
  } else {
    mesh(root, boxGeo(radius * 0.3, radius * 0.045, radius * 0.045), DARK, 0, -radius * 0.29, radius * 0.92);
  }
  dead.visible = false;
  return { root, eyes, dead };
}

function clownFace(parent: THREE.Object3D, r: number, kind: ClownMask): FaceSets {
  const root = group(parent, `clown-mask-${kind}`);
  const eyes = group(root, 'eyes'), dead = group(root, 'deadEyes');
  const ivory = 0xeee4d1, ink = 0x151b23, red = 0xb92e3c;
  const paint = { grunt: red, rusher: 0x242b48, heavy: 0x566270, sniper: 0x264b68,
    shield: 0x315850, bomber: 0xcb652d, flyer: 0x52758d, boss: 0xb08a40,
    hitbox: 0x855382, lagspike: 0x596a80, medic: 0x467960, breacher: 0xb77e30,
    carrier: 0x52758d, turret: 0x63747b, packleader: 0xb08a40, smoker: 0x5a7957,
    rubberbander: 0x855382, sapper: 0xcb652d, parry: 0x315850, aimbot: 0x264b68,
    ragequit: 0xb92e3c, moderator: 0xb08a40 }[kind];
  const shell = oval(root, ivory, 0, -r * 0.02, r * 0.84, r * 1.02, r * 1.08, r * 0.32);
  shell.name = 'mask-shell';
  if (kind === 'shield') {
    const half = mesh(root, boxGeo(r * 0.72, r * 1.6, r * 0.08), paint, r * 0.4, 0, r * 1.06);
    half.name = 'split-face';
  }
  for (const sign of [-1, 1]) {
    const x = sign * r * 0.39;
    oval(eyes, ink, x, r * 0.16, r * 1.1, r * 0.23, r * 0.20, r * 0.07);
    const brow = mesh(root, boxGeo(r * 0.44, r * 0.08, r * 0.06), paint, x, r * 0.43, r * 1.08);
    brow.rotation.z = sign * (kind === 'sniper' ? 0.35 : -0.25);
    for (const turn of [-1, 1]) {
      const mark = mesh(dead, boxGeo(r * 0.35, r * 0.07, r * 0.05), red, x, r * 0.16, r * 1.17);
      mark.rotation.z = turn * Math.PI / 4;
    }
    if (kind === 'rusher' || kind === 'boss' || kind === 'flyer') {
      const diamond = mesh(root, boxGeo(r * 0.22, r * 0.22, r * 0.04), paint, x, -r * 0.16, r * 1.12);
      diamond.rotation.z = Math.PI / 4;
      diamond.scale.y = kind === 'rusher' ? 1.7 : 1;
    } else if (kind === 'sniper') {
      const tear = mesh(root, coneGeo(r * 0.09, r * 0.4, 3), paint, x, -r * 0.22, r * 1.1);
      tear.rotation.z = Math.PI;
    } else {
      oval(root, paint, sign * r * 0.68, -r * 0.22, r * 1.04, r * 0.19, r * 0.12, r * 0.045);
    }
  }
  const nose = oval(root, kind === 'boss' ? paint : red, 0, -r * 0.04, r * 1.23, r * 0.19, r * 0.17, r * 0.19);
  nose.name = 'clown-nose';
  const armored = kind === 'heavy' || kind === 'hitbox';
  if (armored) {
    const jaw = mesh(root, boxGeo(r * 1.5, r * 0.5, r * 0.15), paint, 0, -r * 0.6, r * 0.98);
    jaw.name = kind === 'heavy' ? 'armored-grin' : 'block-grin';
    for (let i = -2; i <= 2; i++) mesh(root, boxGeo(r * 0.12, r * 0.25, r * 0.06), ivory, i * r * 0.24, -r * 0.59, r * 1.08);
  } else {
    const mouth = mesh(root, new THREE.TorusGeometry(r * 0.46, r * 0.075, 4, 10, Math.PI),
      red, 0, -r * 0.29, r * 1.08);
    mouth.name = 'painted-grin';
    mouth.rotation.z = kind === 'sniper' ? 0 : Math.PI;
    if (kind === 'bomber') {
      oval(root, ink, 0, -r * 0.52, r * 1.11, r * 0.32, r * 0.23, r * 0.04);
      mesh(root, boxGeo(r * 0.42, r * 0.10, r * 0.05), ivory, 0, -r * 0.37, r * 1.17);
    }
  }
  if (kind === 'grunt' || kind === 'bomber') {
    for (const sign of [-1, 1]) {
      const puff = oval(root, paint, sign * r * 1.05, r * 0.42, r * 0.4, r * 0.3, r * 0.38, r * 0.25);
      puff.name = 'clown-hair';
    }
  } else if (kind === 'lagspike') {
    for (const sign of [-1, 1]) for (let i = 0; i < 3; i++) {
      const spike = mesh(root, coneGeo(r * 0.13, r * 0.48, 3), paint, sign * r * (0.8 + i * 0.09), r * (0.65 - i * 0.5), r * 0.7);
      spike.rotation.z = -sign * (0.6 + i * 0.5);
      spike.name = 'jagged-mask-edge';
    }
  } else if (kind === 'boss') {
    mesh(root, boxGeo(r * 0.13, r * 0.38, r * 0.04), paint, 0, r * 0.7, r * 0.99).rotation.z = Math.PI / 4;
  }
  dead.visible = false;
  return { root, eyes, dead };
}

function hat(parent: THREE.Object3D, kind: HatKind, color: number, size: number): THREE.Group {
  const root = group(parent, 'hat', 0, 0.26, 0);
  if (kind === 'cap') {
    oval(root, color, 0, 0.245 * size, -0.015, 0.285 * size, 0.12 * size, 0.255 * size);
    mesh(root, boxGeo(0.31 * size, 0.035, 0.23 * size), DARK, 0, 0.205 * size, 0.235 * size);
  } else if (kind === 'band') {
    const band = mesh(root, torusGeo(0.262 * size, 0.036, 4, 12), ACCENT, 0, 0.125 * size, 0);
    band.rotation.x = Math.PI / 2;
    for (let i = -1; i <= 1; i++) {
      const spike = mesh(root, coneGeo(0.055, 0.2, 3), color, i * 0.13, 0.34, -0.025);
      spike.rotation.z = -i * 0.35;
    }
    const ribbon = mesh(root, boxGeo(0.08, 0.27, 0.025), ACCENT, 0.22, 0.02, -0.19);
    ribbon.rotation.z = -0.4;
  } else if (kind === 'helmet') {
    mesh(root, new THREE.SphereGeometry(0.3 * size, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2),
      DARK, 0, 0.1 * size, 0);
    mesh(root, boxGeo(0.62 * size, 0.05, 0.51 * size), DARK, 0, 0.105 * size, 0);
  } else if (kind === 'hood') {
    oval(root, DARK, 0, 0.035, -0.075, 0.32 * size, 0.345 * size, 0.25 * size);
    // The face remains outside the hood's front edge.
  } else if (kind === 'crown') {
    mesh(root, cylGeo(0.3 * size, 0.13, 8, 'y'), ACCENT, 0, 0.275 * size, 0);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5;
      mesh(root, coneGeo(0.075, 0.22, 3), ACCENT,
        Math.cos(a) * 0.24 * size, 0.43 * size, Math.sin(a) * 0.24 * size);
    }
  }
  return root;
}

function weaponProp(kind: WeaponPropKind, color: number): THREE.Group {
  const root = new THREE.Group();
  root.name = kind;
  const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, c = color) =>
    mesh(root, boxGeo(w, h, d), c, x, y, z);
  const barrel = (r: number, length: number, x: number, y: number, z: number) =>
    mesh(root, cylGeo(r, length), DARK, x, y, z);
  if (kind === 'knife') {
    addBox(0.018, 0.055, 0.30, 0, 0.04, 0.16, 0xcbdbe3);
    addBox(0.09, 0.07, 0.025, 0, 0.04, -0.01, DARK);
    addBox(0.04, 0.045, 0.15, 0, 0.04, -0.10, DARK);
  } else if (kind === 'pistol') {
    // The .50: a tall slab slide with a top rib and a squared muzzle face, a wide grip.
    addBox(0.095, 0.115, 0.36, 0, 0.09, 0.13, DARK);
    addBox(0.045, 0.025, 0.33, 0, 0.16, 0.13, DARK);
    addBox(0.1, 0.12, 0.02, 0, 0.09, 0.305, color);
    addBox(0.075, 0.19, 0.11, 0, -0.06, 0.0, DARK).rotation.x = -0.2;
    addBox(0.085, 0.03, 0.15, 0, -0.005, 0.14, color);
  } else if (kind === 'blade') {
    addBox(0.02, 0.05, 0.95, 0, 0.04, 0.42, 0xcbdbe3);
    addBox(0.11, 0.11, 0.03, 0, 0.04, -0.06, DARK);
    addBox(0.035, 0.045, 0.24, 0, 0.04, -0.19, DARK);
  } else if (kind === 'hammer') {
    // Commander's breaching hammer: steel head with a narrow brass band.
    barrel(0.045, 0.7, 0, 0.05, 0.2);
    addBox(0.42, 0.2, 0.2, 0, 0.05, 0.58, 0x66737a);
    addBox(0.05, 0.21, 0.215, 0, 0.05, 0.58, 0x92754c);
  } else if (kind === 'shotgun') {
    addBox(0.1, 0.13, 0.66, 0, 0.02, 0.2);
    barrel(0.035, 0.5, 0, 0.08, 0.5);
    addBox(0.11, 0.065, 0.2, 0, -0.005, 0.47, DARK);
    addBox(0.075, 0.1, 0.19, 0, -0.005, -0.19, DARK);
  } else if (kind === 'sniper') {
    addBox(0.075, 0.11, 0.6, 0, 0.02, 0.15);
    barrel(0.025, 0.95, 0, 0.05, 0.72);
    addBox(0.06, 0.07, 0.22, 0, 0.13, 0.06, DARK);
    addBox(0.04, 0.13, 0.11, 0, -0.08, 0.02, DARK);
  } else if (kind === 'lmg') {
    // A deep receiver, the box under it, a long shrouded barrel.
    addBox(0.12, 0.17, 0.46, 0, 0.03, 0.10, DARK);
    addBox(0.105, 0.13, 0.26, 0, 0.03, 0.44, DARK);
    barrel(0.03, 0.22, 0, 0.06, 0.66);
    addBox(0.17, 0.22, 0.19, -0.015, -0.16, 0.20);
    addBox(0.085, 0.13, 0.26, 0, 0.01, -0.24, DARK);
    addBox(0.095, 0.19, 0.035, 0, -0.01, -0.38, DARK);
    addBox(0.06, 0.15, 0.075, 0, -0.10, -0.03, DARK).rotation.x = -0.3;
  } else if (kind === 'r4c') {
    addBox(0.10, 0.14, 0.44, 0, 0.025, 0.12, DARK);
    addBox(0.10, 0.11, 0.32, 0, 0.03, 0.44, DARK);
    for (let i = 0; i < 6; i++) addBox(0.11, 0.025, 0.025, 0, 0.10, 0.31 + i * 0.05);
    barrel(0.025, 0.24, 0, 0.05, 0.65);
    barrel(0.034, 0.07, 0, 0.05, 0.75);
    addBox(0.07, 0.24, 0.13, 0, -0.13, 0.12, DARK).rotation.x = -0.12;
    addBox(0.08, 0.13, 0.24, 0, 0, -0.20, DARK);
    addBox(0.09, 0.18, 0.035, 0, -0.02, -0.32, DARK);
    addBox(0.06, 0.15, 0.075, 0, -0.10, -0.025, DARK).rotation.x = -0.3;
    barrel(0.045, 0.25, 0, 0.16, 0.12);
  } else if (kind !== 'none') {
    addBox(0.085, 0.12, 0.40, 0, 0.02, 0.15, DARK);
    barrel(0.027, 0.25, 0, 0.05, 0.46);
    const mag = addBox(0.06, 0.19, 0.09, 0, -0.105, 0.13, DARK);
    mag.rotation.x = -0.15;
    const lowerMag = addBox(0.06, 0.10, 0.09, 0, -0.24, 0.17, DARK);
    lowerMag.rotation.x = -0.35;
    for (const sign of [-1, 1]) addBox(0.015, 0.02, 0.26, sign * 0.04, 0.02, -0.15, DARK);
    addBox(0.07, 0.14, 0.035, 0, -0.02, -0.28, DARK);
    barrel(0.04, 0.24, 0, 0.14, 0.13);
  }
  return root;
}

/**
 * Where the realistic tiers' weapon props come from (render/weapons.ts,
 * `WeaponAssets`): a copy of the Blender gun's merged LOD for a prop kind,
 * once its maps are in, else null (the flat prop). `subscribeProps` calls
 * back when that changes, so live figures swap the props in their hands (the
 * source hides the dropped ones it frees). Set by the renderer.
 */
export interface PropSource {
  prop(kind: WeaponPropKind): THREE.Object3D | null;
  subscribeProps(listener: () => void): () => void;
}
let propSource: PropSource | null = null;
/** Set the props' source; with `from`, only while that one is still in use (a renderer that goes lets the next one's stand). */
export function usePropSource(source: PropSource | null, from?: PropSource): void {
  if (from === undefined || propSource === from) propSource = source;
}

/** The flat props by kind and colour: one merged geometry each, shared by every figure holding one. */
const flatProps = new Map<string, THREE.BufferGeometry>();
/** Each part's colour as a vertex colour, so a prop is one draw of `propMat`. */
function flatPropGeometry(kind: WeaponPropKind, color: number): THREE.BufferGeometry {
  const key = `${kind}|${color}`;
  let geometry = flatProps.get(key);
  if (geometry === undefined) {
    const parts = weaponProp(kind, color);
    parts.updateMatrixWorld(true);
    const pieces: THREE.BufferGeometry[] = [];
    parts.traverse(node => {
      if (!isMesh(node)) return;
      const piece = (node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone()).applyMatrix4(node.matrixWorld);
      piece.deleteAttribute('uv');
      const tone = (node.material as THREE.MeshToonMaterial).color, count = piece.attributes.position!.count;
      piece.setAttribute('color', new THREE.BufferAttribute(new Float32Array(3 * count).map((_, i) => [tone.r, tone.g, tone.b][i % 3]!), 3));
      pieces.push(piece);
      node.geometry.dispose();
    });
    geometry = pieces.length ? mergeGeometries(pieces) : EMPTY_GEO;
    for (const piece of pieces) piece.dispose();
    geometry.userData.shared = true;
    flatProps.set(key, geometry);
  }
  return geometry;
}

/** A weapon prop: the realistic tiers' Blender gun when `propSource` has it, else the flat one. Its geometry is shared. */
function propMesh(kind: WeaponPropKind, color: number): THREE.Group {
  const root = new THREE.Group();
  root.name = kind;
  if (kind === 'none') return root;
  const real = propSource?.prop(kind);
  // Neither casts: a figure's shadow is its body's (render/tactical.ts). The flat props never took shadows either.
  const mesh = real ?? new THREE.Mesh(flatPropGeometry(kind, color), propMat());
  mesh.receiveShadow = !!real;
  root.add(mesh);
  return root;
}

let template: THREE.Group | null = null;
/**
 * The characters' merged parts and a flat prop, for the renderer to compile
 * and draw their programs at the menu (boot.ts, `Renderer.prewarm`); null
 * until the models are in. The realistic props' programs are warmed with
 * the weapons (render/weapons.ts). Never drawn in play.
 */
export function figureTemplate(): THREE.Object3D | null {
  const characters = tacticalTemplate();
  if (!characters) return null;
  return template ??= new THREE.Group().add(characters, new THREE.Mesh(flatPropGeometry('rifle', TONE_HEX[TONE.HOSTILE]), propMat()));
}

/** A hostile-toned prop for a remote figure. Callers resolve slot indices; render knows no loadout. */
export function makeWeaponProp(kind: WeaponPropKind): THREE.Group {
  return propMesh(kind, TONE_HEX[TONE.HOSTILE]);
}

/** A part the branch above has just built. Throws only if a name is misspelled. */
function built(part: THREE.Object3D | undefined, name: FigurePartName): THREE.Object3D {
  if (!part) throw new Error(`figure: part "${name}" was not built`);
  return part;
}

export function makeFigure(o: FigureOpts): Figure {
  const root = new THREE.Group();
  root.name = o.kind;
  root.scale.setScalar(o.scale ?? 1);
  const parts: FigureParts = {}, anchors: FigureAnchors = {};
  const color = o.color ?? TONE_HEX[TONE.HOSTILE];
  // An enemy's static nodes stop recomposing (`freeze`): its anchors, eyes, mount, prop and tip. A player's
  // figure keeps them moving (players.ts sets its anchors after this), all but its surfaces.
  const still = o.tactical !== undefined && o.tactical !== 'player';
  let eyeSets: FaceSets, weapon: THREE.Group | null = null;
  const low: THREE.Mesh[] = [];
  // Tactical actors release every primitive surface below and replace it with authored
  // geometry, so build stubs instead: same pivots, names and positions, no surface.
  const prim: typeof mesh = o.tactical ? (parent, _geo, _color, x, y, z) => stub(parent, x, y, z) : mesh;
  const ball: typeof oval = o.tactical ? (parent, _color, x, y, z) => stub(parent, x, y, z) : oval;
  const faces = (mount: THREE.Group, radius: number, smile?: boolean): FaceSets => o.tactical
    ? { root: mount, eyes: group(mount, 'eyes'), dead: group(mount, 'deadEyes') }
    : face(mount, radius, smile, o.mask);
  const joint = (name: FigurePartName, parent: THREE.Object3D, x: number, y: number, z: number) =>
    (parts[name] = group(parent, name, x, y, z));
  const anchor = (name: FigureAnchorName, parent: THREE.Object3D, x = 0, y = 0, z = 0) =>
    (anchors[name] = group(parent, `${name}Hit`, x, y, z));
  const legs = (hips: THREE.Object3D, width: number, thighLength: number, shinLength: number,
    radius: number, offset: number) => {
    for (const [side, sign] of [['L', -1], ['R', 1]] as const) {
      const thigh = joint(`thigh${side}`, hips, sign * width, offset, 0);
      prim(thigh, cylGeo(radius * 1.15, thighLength, 7, 'y'), color, 0, -thighLength / 2, 0);
      anchor(`leg${side}`, thigh, 0, -thighLength * 0.55, 0);
      const shin = joint(`shin${side}`, thigh, 0, -thighLength, 0);
      prim(shin, cylGeo(radius * 1.06, shinLength, 7, 'y'), color, 0, -shinLength / 2, 0);
      anchor(`shin${side}`, shin, 0, -shinLength * 0.55, 0);
      ball(shin, DARK, 0, -shinLength + 0.03, 0.065, radius * 2.4, 0.055, 0.145);
    }
  };

  if (o.kind === 'flyer') {
    const body = joint('torso', root, 0, 0.6, 0);
    parts.hips = parts.head = body;
    anchor('torso', body);
    anchors.head = anchors.torso;
    const dart = prim(body, coneGeo(0.32, 1.25, 3), color, 0, 0, 0.08);
    dart.rotation.x = Math.PI / 2;
    for (const [side, sign] of [['L', -1], ['R', 1]] as const) {
      const wing = joint(`wing${side}`, body, sign * 0.48, 0, -0.14);
      prim(wing, boxGeo(0.86, 0.025, 0.5), color);
    }
    const tail = prim(body, coneGeo(0.16, 0.38, 3), DARK, 0, 0.13, -0.52);
    tail.rotation.x = -Math.PI / 2;
    parts.tail = tail;
    const faceMount = joint('face', body, 0, -0.06, 0.3);
    faceMount.scale.setScalar(0.72);
    eyeSets = faces(faceMount, 0.24, true);
    parts.tip = group(body, 'tip', 0, 0, 0.7);
    if (o.tactical === 'moderator') {
      const head = joint('head', body, 0, 0.23, 0.43);
      anchor('head', head, 0, 0.13, 0.05);
    }
  } else if (o.kind === 'blob') {
    const hips = joint('hips', root, 0, 0.5, 0);
    const torso = joint('torso', hips, 0, 0, 0);
    parts.head = torso;
    anchor('hips', hips);
    anchor('torso', torso, 0, 0.32, 0);
    anchors.head = anchors.torso;
    ball(torso, color, 0, 0.32, 0, 0.44, 0.44, 0.44);
    const faceMount = joint('face', torso, 0, 0.32, 0.17);
    eyeSets = faces(faceMount, 0.28, o.smile);
    for (const [side, sign] of [['L', -1], ['R', 1]] as const) {
      const arm = joint(`upper${side}`, torso, sign * 0.42, 0.42, 0);
      parts[`shoulder${side}`] = arm;
      prim(arm, cylGeo(0.038, 0.26, 6, 'y'), color, 0, -0.13, 0);
      anchor(`arm${side}`, arm, 0, -0.143, 0);
      const fore = joint(`fore${side}`, arm, 0, -0.26, 0);
      ball(fore, color, 0, 0, 0, 0.07, 0.07, 0.07);
    }
    legs(hips, 0.16, 0.26, 0.24, 0.035, -0.06);
    parts.tip = group(torso, 'tip', 0, 0.5, 0.5);
    if (o.blob === 'hitbox') {
      parts.lid = prim(torso, boxGeo(0.7, 0.32, 0.5), color, 0, 0.86, 0);
      prim(torso, boxGeo(0.71, 0.055, 0.51), DARK, 0, 0.705, 0);
    } else if (o.blob === 'lagspike') {
      const spikes = parts.spikes = group(torso, 'spikes');
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2;
        const spike = prim(spikes, coneGeo(0.12, 0.42, 5), color,
          Math.cos(a) * 0.42, 0.32 + Math.sin(2.3 * a) * 0.25, Math.sin(a) * 0.42);
        spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.cos(a), 0, Math.sin(a)));
      }
    } else {
      parts.cap = prim(torso, cylGeo(0.14, 0.085, 8, 'y'), DARK, 0, 0.76, 0);
      const path = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, 0.8, 0), new THREE.Vector3(-0.02, 1.15, 0), new THREE.Vector3(0.24, 1.14, 0));
      parts.fuse = prim(torso, new THREE.TubeGeometry(path, 7, 0.025, 5, false), DARK);
      parts.spark = prim(torso, sphereGeo(0.075), ACCENT, 0.24, 1.14, 0, true);
    }
  } else {
    const width = o.bodyWidth ?? 1, size = o.headSize ?? 1, radius = o.limbR ?? 0.033;
    const hips = joint('hips', root, 0, 0.86, 0);
    const torso = joint('torso', hips, 0, 0.04, 0);
    anchor('hips', hips);
    anchor('torso', torso, 0, 0.26, 0);
    ball(torso, color, 0, 0.26, 0, 0.3 * width, 0.3, 0.19 * width);
    prim(torso, new THREE.CylinderGeometry(0.045, 0.05, 0.12, 7), color, 0, 0.56, 0);
    const head = joint('head', torso, 0, 0.62, 0);
    anchor('head', head, 0, 0.26, 0);
    ball(head, color, 0, 0.26, 0, 0.275 * size * rand(0.95, 1.06), 0.3 * size, 0.25 * size);
    const faceMount = joint('face', head, 0, 0.26, 0.015 * size);
    faceMount.scale.setScalar(size);
    eyeSets = faces(faceMount, 0.25, o.smile);
    parts.hat = o.tactical ? group(head, 'hat', 0, 0.26, 0) : hat(head, o.hat ?? 'none', color, size);
    for (const [side, sign] of [['L', -1], ['R', 1]] as const) {
      const shoulder = joint(`shoulder${side}`, torso, sign * 0.26 * width, 0.46, 0);
      const upper = joint(`upper${side}`, shoulder, 0, 0, 0);
      prim(upper, cylGeo(radius, 0.3, 7, 'y'), color, 0, -0.15, 0);
      anchor(`arm${side}`, upper, 0, -0.165, 0);
      const fore = joint(`fore${side}`, upper, 0, -0.3, 0);
      prim(fore, cylGeo(radius * (0.03 / 0.033), 0.28, 7, 'y'), color, 0, -0.14, 0);
      anchor(`fore${side}`, fore, 0, -0.154, 0);
      ball(fore, color, 0, -0.3, 0, 0.076, 0.076, 0.076);
    }
    legs(hips, 0.13 * width, 0.42, 0.42, radius, -0.02);
    parts.gunMount = group(built(parts.foreR, 'foreR'), 'gunMount', 0, -0.29, 0.07);
    if (o.shield) {
      const shield = joint('shield', torso, -0.17, 0.34, 0.46);
      prim(shield, boxGeo(0.92, 1.3, 0.07), color);
      prim(shield, boxGeo(0.1, 1.1, 0.035), DARK, 0, 0, 0.045);
      prim(shield, boxGeo(0.75, 0.1, 0.035), DARK, 0, 0.12, 0.045);
      anchor('shield', shield);
    }
  }

  if (o.tactical) {
    // Keep the gameplay rig. Convert mesh-only accessories to pivots before
    // clearing their parent surfaces; aliases (machine head/torso) are not cloned twice.
    if (parts.face) release(parts.face);
    if (parts.hat) release(parts.hat);
    delete parts.hat;
    const names: readonly FigurePartName[] = TACTICAL_MODELS[o.tactical], own = RIGS[o.tactical];
    for (const name of names) {
      const pivot = built(parts[name], name);
      if (!isMesh(pivot)) continue;
      if (!pivot.parent) throw new Error(`figure: detached tactical part ${name}`);
      joint(name, pivot.parent, pivot.position.x, pivot.position.y, pivot.position.z);
      release(pivot);
    }
    for (const [name, at] of Object.entries(own?.pivots ?? {})) built(parts[name as FigurePartName], name as FigurePartName).position.fromArray(at);
    for (const name of names) {
      const pivot = built(parts[name], name);
      for (const child of [...pivot.children]) if (isMesh(child)) release(child);
      const surface = tacticalPart(o.tactical, name);
      // The surface and its meshes sit where the part was merged, for good; its nodes (tactical.ts `TACTICAL_NODES`) move.
      freeze(surface);
      surface.traverse(object => {
        if (!isMesh(object)) return;
        object.userData.hitPart = o.kind === 'humanoid' || name === 'head' ? HIT_REGIONS[name] ?? 'torso' : 'torso';
        // Only the faces a shot can hit: what a design merely draws comes after them (render/tactical.ts).
        if (object.geometry.userData.hits !== undefined) object.raycast = hitRaycast;
        low.push(object);
        freeze(object);
      });
      // The authored cleaver follows the forearm, but remains a weapon, not armour.
      surface.getObjectByName('heavy-melee')?.traverse(object => { delete object.userData.hitPart; });
      for (const part of ['torso', 'head'] as const) surface.getObjectByName(`struck-${part}`)?.traverse(object => { if (isMesh(object)) object.userData.hitPart = part; });
      pivot.add(surface);
    }
    // The stubs of a body kind's limbs that this design has no part for (the sentry's arms and legs).
    const stubs: THREE.Mesh[] = [];
    root.traverse(object => { if (isMesh(object) && object.geometry === EMPTY_GEO) stubs.push(object); });
    stubs.forEach(release);
    const head = built(parts.head, 'head');
    parts.face = head;
    // A Blender face stays as it is after death; no cartoon X-eye replacement.
    const eyes = group(parts.face, 'eyes'), dead = group(parts.face, 'deadEyes');
    dead.visible = false;
    eyeSets = { root: eyes, eyes, dead };
    if (own?.headHit && anchors.head) anchors.head.position.fromArray(own.headHit);
    else if (o.kind === 'humanoid' && anchors.head) anchors.head.position.y = 0.13;
    root.userData.tactical = o.tactical;
    // The anchors' last move was the line above; the joints keep moving.
    if (still) {
      for (const node of [...Object.values(anchors), eyes, dead, parts.gunMount, parts.tip]) if (node) freeze(node);
    }
  }

  parts.eyes = eyeSets.eyes;
  parts.deadEyes = eyeSets.dead;
  // A Blender figure has its own copies of the shared character and prop materials, bound to its hit tint (V15), and
  // wears them while the tint is on; off, it wears their shared twins (`sharedMaterial`, the same uniforms), so the
  // figures draw one after another with no material switch. A player's figure always wears its copies (its mark).
  // The prop in hand has its own set (`propOwn`), freed with it at each swap: a live preset change swaps every prop.
  const tint = hitTint(), keep = o.tactical === 'player', mark = keep ? color : undefined;
  let tinted = keep;
  const own = wardrobe();
  let propOwn = wardrobe();
  const wear = (into: Wardrobe, mesh: THREE.Mesh, material: THREE.Material) => {
    let copy = into.copies.get(material);
    if (!copy) into.copies.set(material, copy = ownMaterial(material, tint, mark));
    into.worn.push({ mesh, material, copy });
    mesh.material = tinted ? copy : material;
  };
  const adopt = (node: THREE.Object3D, into: Wardrobe) => {
    if (!o.tactical) return;
    node.traverse(object => {
      if (!isMesh(object) || Array.isArray(object.material) || !tintable(object.material)) return;
      wear(into, object, keep ? object.material : sharedMaterial(object.material));
    });
  };
  adopt(root, own);
  // The figure holds its materials, and so does each piece it lent to the debris.
  let disposed = false, rootLent = false, holds = 1, held: WeaponPropKind = 'none';
  let leave: (() => void) | undefined;
  /** The prop mesh made for the weapon in hand (a worn operator holds it in its own hand). */
  let heldProp: THREE.Object3D | null = null;
  const lent = new Set<THREE.Object3D>();
  // Copies of the realistic operators' materials (render/operators.ts), freed when it takes its operator off.
  const realOwn = wardrobe();
  const drop = () => {
    if (--holds !== 0) return;
    leave?.();
    for (const into of [own, propOwn, realOwn]) undress(into);
  };
  const clips: ClipGroup = o.kind === 'humanoid' ? 'humanoid' : o.kind === 'blob' ? 'machine' : 'drone';
  const hero = (o.tactical === 'player' ? o.hero : null) ?? null;
  // The character's own flat surfaces, once they are in: drawn in place of the player's, which stay to be hit.
  const skin: THREE.Mesh[] = [];
  const rig: FigureRig | undefined = o.tactical ? {
    hero,
    dress(worn) {
      for (const mesh of low) mesh.layers.set(worn || skin.length > 0 ? HIT_LAYER : 0);
      for (const mesh of skin) mesh.layers.set(worn ? HIT_LAYER : 0);
    },
    kind: o.tactical, root, parts, low, motion: new OperatorMotion(clips), worn: false, armature: null, lent, disposed: false, onWeapon: null, onLend: null,
    prop: () => heldProp,
    wear(mesh, material) { wear(realOwn, mesh, material); },
    disown() { undress(realOwn); },
  } : undefined;
  const figure: Figure = {
    root, parts, anchors, rig,
    setEyes(dead) { eyeSets.eyes.visible = !dead; eyeSets.dead.visible = !!dead; },
    setWeapon(kind) {
      const mount = parts.gunMount;
      if (!mount) return;
      staleFigure(root);
      if (weapon) {
        // Taken out of the tree (a lent arm's too), the old prop is never drawn again.
        release(weapon);
        undress(propOwn);
        propOwn = wardrobe();
      }
      held = kind;
      weapon = propMesh(o.tactical && EMPTY_HANDED.has(o.tactical) ? 'none' : kind, o.tactical ? 0x333d44 : color);
      weapon.name = kind;
      heldProp = weapon.children.find(isMesh) ?? null;
      adopt(weapon, propOwn);
      // Props point down +z; the forearm hangs down -y. Lay the prop along the forearm so a raised arm aims it forward.
      weapon.rotation.x = Math.PI / 2;
      mount.add(weapon);
      parts.weapon = weapon;
      parts.tip = group(weapon, 'tip', 0, 0.05, kind === 'blade' ? 0.92 : kind === 'knife' || kind === 'pistol' ? 0.31 : kind === 'rifle' ? 0.59 : kind === 'hammer' ? 0.6 : 0.78);
      const muzzle = o.tactical ? RIGS[o.tactical]?.muzzle : undefined;
      if (muzzle) parts.tip = group(built(parts[muzzle[0]], muzzle[0]), 'tip', muzzle[1], muzzle[2], muzzle[3]);
      // The gun only moves as the debris's (`lend`); a worn operator holds the prop as it is, in its own socket.
      if (still) for (const node of [weapon, heldProp, parts.tip]) if (node) freeze(node);
      rig?.onWeapon?.();
    },
    setTint(amount, tone) {
      const value = tint.value.setHex(tone).multiplyScalar(amount);
      // Black is an untinted copy's uniforms, which the shared twins hold.
      const on = keep || value.r !== 0 || value.g !== 0 || value.b !== 0;
      if (on === tinted) return;
      tinted = on;
      for (const into of [own, propOwn, realOwn]) for (const worn of into.worn) worn.mesh.material = on ? worn.copy : worn.material;
    },
    dropShield() {
      const shield = parts.shield;
      if (!shield) return null;
      staleFigure(root);
      shield.updateWorldMatrix(true, false);
      const world = shield.matrixWorld.clone();
      shield.removeFromParent();
      world.decompose(shield.position, shield.quaternion, shield.scale);
      delete parts.shield;
      delete anchors.shield;
      return shield;
    },
    lend(part) {
      staleFigure(root);
      if (part === root) rootLent = true;
      // The debris moves it from now on (effects.ts `debris`, called with this lend's return): it composes again.
      part.matrixAutoUpdate = true;
      rig?.onLend?.(part);
      lent.add(part);
      holds++;
      let out = true;
      return () => {
        if (!out) return;
        out = false;
        lent.delete(part);
        drop();
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      staleFigure(root);
      if (rig) rig.disposed = true;
      unsubscribe?.();
      if (!rootLent) release(root);
      drop();
    },
  };
  figure.setWeapon(o.weapon ?? 'none');
  // The realistic tiers' Blender guns come and go with the look: a prop still in hand follows them.
  const unsubscribe = o.tactical && parts.gunMount
    ? propSource?.subscribeProps(() => { if (weapon?.parent === parts.gunMount) figure.setWeapon(held); })
    : undefined;
  const putOn = (id: HeroId): boolean => {
    for (const name of TACTICAL_MODELS.player) {
      const surface = heroPart(id, name);
      if (!surface) return false;
      freeze(surface);
      surface.traverse(object => {
        if (!isMesh(object)) return;
        // Looks only: shots meet the player's own surfaces.
        object.raycast = () => {};
        skin.push(object);
        freeze(object);
      });
      adopt(surface, own);
      built(parts[name], name).add(surface);
    }
    staleFigure(root);
    rig?.dress(rig.worn);
    return true;
  };
  if (hero && !putOn(hero)) {
    // A figure already torn apart or gone stays as it was.
    loadHeroParts(hero).then(() => { if (!disposed && lent.size === 0) putOn(hero); }, (error: unknown) => console.warn(`character ${hero}:`, error));
  }
  // On the realistic tiers it wears an operator once they are in (render/operators.ts).
  if (rig) leave = operatorSource?.enlist(rig);
  return figure;
}

export function makeNameTag(name: unknown): THREE.Group {
  const text = (typeof name === 'string' ? name.trim().slice(0, 14) : '') || 'recruit';
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('figure: no 2d canvas context for the name tag');
  const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`;
  context.fillStyle = css(TONE_HEX[TONE.HOSTILE]);
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = css(WHITE_HEX);
  context.font = '700 64px "Space Grotesk", sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width - 40);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  const material = makeLabelMaterial(texture);
  const root = new THREE.Group();
  root.name = 'nameTag';
  const plaque = new THREE.Mesh(boxGeo(0.5, 0.28, 0.02), material);
  root.add(plaque);
  root.userData.name = text;
  let disposed = false;
  root.userData.dispose = () => {
    if (disposed) return;
    disposed = true;
    root.removeFromParent();
    plaque.geometry.dispose();
    material.dispose();
    texture.dispose();
  };
  return root;
}
