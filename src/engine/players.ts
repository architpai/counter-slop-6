import { DEATH_END, deathPose, planDeath } from './enemies/model';
import { Stride, strideRate } from './render/stride';
import { Object3D, Vector3 } from 'three';
import { clamp, damp, rand, round1, round2, wrapAngle } from './util';
import { makeFigure, makeNameTag, TONE, TONE_HEX } from './render/index';
import { GrappleLine } from './render/grapples';
import type { Figure, FigureAnchorName, FigureAnchors, FigureParts } from './render/figure';
import { flashAmount, raycastFigure } from './render/figure';
import type { HeroId } from './heroes';
import { STILL, type MotionInput } from './render/operator-motion';
import { PS_FLAG } from './types';
import type { Ctx, Enemy, Snap, StatePacket, Target } from './types';
import type { Player } from './player/index';
import { grappleHand } from './player/grapple';
import { WEAPON_KINDS } from './weapons/stats';
import type { WeaponKind } from './weapons/stats';
import { SLASH_TIME } from './weapons/sword';

/**
 * A hit sphere sits on a `FigureAnchors` joint, so its name is one of them.
 * `shield` is a shield-bot plate; remote players never have one. Narrower than
 * `types.HitPart`, which also names the parts only enemies carry.
 */
export type HitJoint = Exclude<FigureAnchorName, 'shield'>;

export interface HitSphere {
  part: HitJoint;
  r: number;
  obj: Object3D;
}

/**
 * Every joint in `FigureParts` / `FigureAnchors` is optional because blobs and
 * flyers have no limbs. A remote is always a humanoid, so the joints it poses
 * and the eleven hit joints all exist. Derived from the real types rather than
 * re-declared, so a rename in `render/figure` breaks here instead of drifting.
 */
type RemoteJoints = Required<Pick<FigureParts, 'hips' | 'torso' | 'head' | 'upperL' | 'upperR' |
  'foreL' | 'foreR' | 'thighL' | 'thighR' | 'shinL' | 'shinR'>>;
type RemoteAnchors = Required<Pick<FigureAnchors, HitJoint>>;
const joints = (figure: Figure): RemoteJoints => figure.parts as RemoteJoints;
const anchorsOf = (figure: Figure): RemoteAnchors => figure.anchors as RemoteAnchors;

/**
 * A validated `ps`: `validState` proves the first eight slots are numbers. The
 * optional velocity and hook triples stay `number | undefined`, because only
 * the length checks in `push` know whether they are there.
 */
type ValidState = readonly [number, number, number, number, number, number, number, number, ...number[]];

const HIT_RADII: Record<HitJoint, number> = { head: 0.195, torso: 0.33, hips: 0.20, armL: 0.11, armR: 0.11,
  foreL: 0.10, foreR: 0.10, legL: 0.13, legR: 0.13, shinL: 0.11, shinR: 0.11 };
/** A shot's flash on the shooter's figure, in seconds (its hit tint, V15). */
const FLASH_TIME = 0.08;
const toneHex = (tone: number): number => TONE_HEX[tone] ?? TONE_HEX[TONE.HOSTILE];
const target = new Vector3();
const hand = new Vector3();
const hookAt = new Vector3();
const muzzle = new Vector3();
const endpoint = new Vector3();
const facing = new Vector3();

/** `Number.isFinite` / `Number.isInteger` as predicates: both imply `number`. */
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const integer = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value);
const isArray = (value: unknown): value is unknown[] => Array.isArray(value);
/** Post-validation read: `triple` already proved this slot is a finite number. */
const num = (value: unknown): number => typeof value === 'number' ? value : 0;

function bounded(value: unknown, limit = 10000): value is number {
  return finite(value) && Math.abs(value) <= limit;
}

function triple(arr: readonly unknown[], start = 0, limit = 10000) {
  return bounded(arr[start], limit) && bounded(arr[start + 1], limit) && bounded(arr[start + 2], limit);
}

function validState(arr: unknown): arr is ValidState {
  return isArray(arr) && [8, 11, 14].includes(arr.length) && triple(arr) &&
    finite(arr[3]) && bounded(arr[4], 1.6) && integer(arr[5]) &&
    integer(arr[6]) && arr[6] >= 0 && arr[6] <= 2047 &&
    finite(arr[7]) && arr[7] >= 0 && arr[7] <= 120 &&
    (arr.length < 11 || triple(arr, 8)) && (arr.length < 14 || triple(arr, 11));
}

function cleanName(name: unknown): string {
  return typeof name === 'string' ? name.trim().slice(0, 14) || 'recruit' : 'recruit';
}

export function encodeState(p: Player): StatePacket {
  const grapple = p.grapple.mode !== 'idle', slashing = p.holdingSword && !!p.sword?.slashing;
  const flags = (p.crouching ? PS_FLAG.CROUCHING : 0) | (p.sliding ? PS_FLAG.SLIDING : 0) | (p.blocking ? PS_FLAG.BLOCKING : 0) |
    (p.aiming ? PS_FLAG.AIMING : 0) | (p.body.onGround ? PS_FLAG.ON_GROUND : 0) | (p.firing ? PS_FLAG.FIRING : 0) |
    (p.alive ? PS_FLAG.ALIVE : 0) | (grapple ? PS_FLAG.GRAPPLING : 0) | (p.parryWindow ? PS_FLAG.PARRY_WINDOW : 0) |
    (slashing ? PS_FLAG.MELEE : 0) | (p.slashCutting(true) ? PS_FLAG.CUTTING : 0);
  const { pos, vel } = p.body;
  // The weapon in hand by its `WEAPON_KINDS` id, not its slot: each player picks their own loadout.
  const held = WEAPON_KINDS.indexOf(p.weapon.kind as WeaponKind);
  const state = [round2(pos.x), round2(pos.y), round2(pos.z), round2(p.yaw), round2(p.pitch),
    Math.max(0, held), flags, Math.round(p.hp), round1(vel.x), round1(vel.y), round1(vel.z)];
  if (grapple) state.push(round1(p.grapple.hook.x), round1(p.grapple.hook.y), round1(p.grapple.hook.z));
  return state;
}

export class RemotePlayer implements Target {
  _ctx: Ctx;
  _id: string;
  /** Set through the `name` setter, which cleans it. */
  _name = '';
  team: number;
  /** The character it looks like (heroes.ts), null for the plain operator. */
  hero: HeroId | null = null;
  _tone: number;
  alive: boolean;
  hp: number;
  body: { pos: Vector3; vel: Vector3; halfW: number; height: number; onGround: boolean };
  _center: Vector3;
  _eye: Vector3;
  _forward: Vector3;
  _right: Vector3;
  crouching: boolean;
  sliding: boolean;
  blocking: boolean;
  /** Holds its sword. */
  melee = false;
  /** Mid-slash, and seconds into it (the figure's swing). */
  slashing = false;
  _slashAge = 0;
  /** Its slash cuts bullets now: shots that meet the blade are blocked (ffa.ts `raycastPlayers`). */
  cutting = false;
  aiming: boolean;
  firing: boolean;
  grappling: boolean;
  parryWindow: boolean;
  hook: Vector3;
  hits: HitSphere[];
  lastSeen: number;
  deadT: number;
  onDamage: ((amount: number, from: Vector3 | null) => void) | null;
  onKnock: ((dir: Vector3, amount: number) => void) | null;
  _a: Snap | null;
  _b: Snap | null;
  _yaw: number;
  _pitch: number;
  _phase: number;
  private breathTime = 0;
  _walk: number;
  /** What a worn operator's clips are told each step (R7), reused. */
  private stride = new Stride();
  readonly _motion: MotionInput = { ...STILL, still: false };
  _flashT: number;
  /** The weapon it holds; null before its figure has one. */
  _kind: WeaponKind | null;
  _disposed: boolean;
  _figure: Figure | null;
  _tag: Object3D | null;
  /** The name the current tag was drawn with. Set with every tag. */
  _tagName = '';
  _teamLabel = '';
  /** Its grapple, as its character throws it. */
  readonly _line: GrappleLine;
  /** Where the line is drawn to, between two states, and whether the hook holds: the state says neither. */
  readonly _shown = new Vector3();
  _hooked = false;
  /** A spectator looks out of its eyes now (ffa.ts): its line is drawn as it sees it itself. */
  watched = false;

  constructor(ctx: Ctx, id: string, name: string, team = 0, tone: number = TONE.HOSTILE) {
    this._ctx = ctx;
    this._id = id;
    this.name = name;
    this.team = team;
    this._tone = Number.isInteger(tone) && TONE_HEX[tone] !== undefined ? tone : TONE.HOSTILE;
    this.alive = true;
    this.hp = 100;
    this.body = { pos: new Vector3(0, -50, 0), vel: new Vector3(), halfW: 0.35, height: 1.75, onGround: false };
    this._center = new Vector3();
    this._eye = new Vector3();
    this._forward = new Vector3(0, 0, -1);
    this._right = new Vector3(1, 0, 0);
    this.crouching = this.sliding = this.blocking = this.aiming = false;
    this.firing = this.grappling = this.parryWindow = false;
    this.hook = new Vector3();
    this.hits = Object.entries(HIT_RADII).map(([part, r]) =>
      // `Object.entries` widens the keys to `string`; they are the anchor names.
      ({ part: part as HitJoint, r, obj: new Object3D() }));
    this.lastSeen = 0;
    this.deadT = 0;
    this.onDamage = this.onKnock = null;
    this._a = this._b = null;
    this._yaw = this._pitch = this._phase = this._walk = this._flashT = 0;
    this._kind = null;
    this._disposed = false;
    this._figure = this._tag = null;
    this._line = new GrappleLine(ctx, ctx.scene, false);
    const figure = this._buildFigure();
    figure.root.visible = false;
    this._derive();
    this._placeHits();
  }

  get id() { return this._id; }
  get name() { return this._name; }
  set name(value: string) { this._name = cleanName(value); }
  get visible() { return !!this._figure?.root.visible; }
  get root(): Object3D | null { return this._figure?.root ?? null; }
  get center() { return this._center; }
  get eye() { return this._eye; }
  /** The weapon it holds; null before its figure has one. */
  get kind() { return this._kind; }
  get forward() { return this._forward; }
  get right() { return this._right; }
  get isLocal(): false { return false; }
  get speed(): 0 { return 0; }
  get blockRadius(): 0 { return 0; }

  setTeam(team: number): void {
    if (![0, 1, 2].includes(team)) return;
    const label = team === 1 ? 'RED' : team === 2 ? 'BLUE' : '';
    const tone = team === 2 ? TONE.PRIMARY : TONE.HOSTILE;
    if (this.team === team && this._teamLabel === label && this._tone === tone) return;
    this.team = team; this._teamLabel = label; this._tone = tone;
    this._rebuild();
  }

  /** Look like another character. */
  setHero(hero: HeroId | null): void {
    if (this.hero === hero) return;
    this.hero = hero;
    this._line.wear(hero);
    this._rebuild();
  }

  _rebuild(): void {
    const visible = this.visible;
    this._removeTag(); this._figure?.dispose(); this._figure = null;
    if (this.alive) { const figure = this._buildFigure(); figure.root.visible = visible; }
    this._placeHits();
  }

  _buildFigure(): Figure {
    const figure = makeFigure({ kind: 'humanoid', tactical: 'player', hero: this.hero, color: TONE_HEX[this._tone], scale: 1,
      bodyWidth: 1, headSize: 1, limbR: 0.033, hat: 'cap', smile: false, shield: false, weapon: 'r4c' });
    this._figure = figure;
    const { root } = figure;
    const anchors = anchorsOf(figure);
    for (const part of ['armL', 'armR'] as const) anchors[part].position.y = -0.15;
    for (const part of ['foreL', 'foreR'] as const) anchors[part].position.y = -0.14;
    for (const part of ['legL', 'legR', 'shinL', 'shinR'] as const) anchors[part].position.y = -0.21;
    this._kind = null;
    this._flashT = 0;
    this._walk = this._phase = 0;
    root.position.copy(this.body.pos);
    this._ctx.scene.add(root);
    this._makeTag();
    return figure;
  }

  _removeTag(): void {
    if (!this._tag) return;
    this._tag.removeFromParent();
    const dispose: unknown = this._tag.userData.dispose;
    if (typeof dispose === 'function') dispose();
    this._tag = null;
  }

  _makeTag(): void {
    this._removeTag();
    const tag = makeNameTag(this._teamLabel ? `${this._teamLabel} ${this.name}` : this.name);
    this._tag = tag;
    this._tagName = this.name;
    // Clear of crowns, halos and antlers.
    tag.position.y = this.hero ? 2.4 : 2.25;
    this._figure?.root.add(tag);
  }

  push(arr: unknown, now: number): void {
    if (this._disposed || !validState(arr) || !Number.isFinite(now) || now < 0) return;
    const p = new Vector3(arr[0], arr[1], arr[2]);
    const yaw = wrapAngle(arr[3]);
    this._a = this._b || { p: p.clone(), yaw, pitch: arr[4], t: now - 0.07 };
    this._b = { p, yaw, pitch: arr[4], t: now };
    const kind: WeaponKind = WEAPON_KINDS[arr[5]] ?? WEAPON_KINDS[0];
    if (this._figure && (kind !== this._kind || !this._figure.parts.weapon?.parent)) {
      this._figure.setWeapon(kind === 'sword' ? 'blade' : kind);
      this._kind = kind;
    }
    this.melee = kind === 'sword';
    const flags = arr[6];
    const slashing = this.melee && !!(flags & PS_FLAG.MELEE);
    if (slashing && !this.slashing) this._slashAge = 0;
    this.slashing = slashing;
    this.cutting = this.melee && !!(flags & PS_FLAG.CUTTING);
    this.crouching = !!(flags & PS_FLAG.CROUCHING);
    this.sliding = !!(flags & PS_FLAG.SLIDING);
    this.blocking = !!(flags & PS_FLAG.BLOCKING);
    this.aiming = !!(flags & PS_FLAG.AIMING);
    this.body.onGround = !!(flags & PS_FLAG.ON_GROUND);
    this.firing = !!(flags & PS_FLAG.FIRING);
    const alive = !!(flags & PS_FLAG.ALIVE);
    if (this.alive && !alive) this.deadT = 0;
    this.alive = alive;
    const grappled = this.grappling;
    this.grappling = !!(flags & PS_FLAG.GRAPPLING) && arr.length === 14;
    this.parryWindow = !!(flags & PS_FLAG.PARRY_WINDOW);
    this.hp = arr[7];
    if (arr.length >= 11) this.body.vel.set(num(arr[8]), num(arr[9]), num(arr[10]));
    else this.body.vel.set(0, 0, 0);
    if (this.grappling) {
      hookAt.set(num(arr[11]), num(arr[12]), num(arr[13]));
      // A hook in flight goes metres between two states; one that has hold stays, or rides a drone.
      const moved = hookAt.distanceToSquared(this.hook);
      // Let go and thrown again between two states.
      if (this._hooked && moved > 9) this._line.hide();
      this._hooked = grappled && moved < 0.8 ** 2;
      this.hook.copy(hookAt);
    } else this._hooked = false;
    if (alive && !this._figure) {
      this.stride = new Stride();
      this._buildFigure();
      this._a = null;
      this.body.pos.copy(p);
    }
    if (this._figure && !this._figure.root.visible) {
      this.body.pos.copy(p);
      this._figure.root.visible = true;
    }
    this.lastSeen = now * 1000;
  }

  update(dt: number, now: number): void {
    if (this._disposed || !Number.isFinite(dt) || dt < 0 || !Number.isFinite(now)) return;
    if (this._b) {
      const b = this._b, a = this._a || b;
      const tt = now - 0.08;
      const k = clamp((tt - a.t) / Math.max(0.02, b.t - a.t), 0, 1);
      target.copy(a.p).lerp(b.p, k);
      if (tt > b.t) target.addScaledVector(this.body.vel, Math.min(tt - b.t, 0.35));
      if (target.distanceToSquared(this.body.pos) > 36) this.body.pos.copy(target);
      else this.body.pos.lerp(target, 1 - Math.exp(-22 * dt));
      let yawDelta = wrapAngle(b.yaw - a.yaw);
      if (yawDelta === -Math.PI) yawDelta = Math.PI;
      this._yaw = a.yaw + yawDelta * k;
      this._pitch = a.pitch + (b.pitch - a.pitch) * k;
    }
    this._derive();
    if (!this.alive) this.deadT += dt;
    this._flashT = Math.max(0, this._flashT - dt);
    if (this.slashing) this._slashAge += dt;
    if (this._figure) {
      this._pose(dt);
      if (this._tagName !== this.name) this._makeTag();
      // The camera, not the local body: a spectator's camera is with someone else.
      const viewer = this._ctx.camera.position;
      // A figure always carries a tag; the guard is only for the type.
      if (this._tag) {
        this._tag.rotation.y = -this._figure.root.rotation.y +
          Math.atan2(viewer.x - this.body.pos.x, viewer.z - this.body.pos.z);
      }
      this._figure.setTint(flashAmount(this._flashT, FLASH_TIME), toneHex(this._tone));
    }
    this._placeHits();
    this._throw(dt);
  }

  _joint(part: HitJoint): Vector3 | null { return this.hits.find(hit => hit.part === part)?.obj.position ?? null; }

  /** Its grapple's line, from its hand. */
  _throw(dt: number): void {
    if (!this._figure || !this.alive) { this._line.hide(); return; }
    // The left one: most of the way again past the forearm's middle as that is from the upper arm's.
    const fore = this._joint('foreL'), upper = this._joint('armL');
    this._line.own = this.watched;
    if (this.watched) grappleHand(this, hand);
    else if (fore && upper) hand.copy(fore).lerp(upper, -0.8);
    else { hand.copy(this.body.pos).addScaledVector(this.right, -0.35); hand.y += 1.25; }
    if (!this.grappling) { this._line.rest(dt, hand); this._shown.copy(hand); return; }
    if (!this._line.visible) this._shown.copy(hand);
    this._shown.lerp(this.hook, 1 - Math.exp(-28 * dt));
    const lands = this._hooked && !this._line.holds && this._shown.distanceToSquared(this.hook) < 0.3 ** 2;
    if (lands) this._shown.copy(this.hook);
    this._line.update(dt, hand, this._shown, lands);
  }

  _derive(): void {
    this.body.height = this.crouching ? 1.05 : 1.75;
    this._center.copy(this.body.pos);
    this._center.y += this.body.height * 0.55;
    this._eye.copy(this.body.pos);
    this._eye.y += this.crouching ? 0.88 : 1.60;
    const sin = Math.sin(this._yaw), cos = Math.cos(this._yaw), cp = Math.cos(this._pitch);
    this._forward.set(-sin * cp, Math.sin(this._pitch), -cos * cp);
    this._right.set(cos, 0, -sin);
  }

  _pose(dt: number): void {
    if (!this._figure) return;
    const { root } = this._figure, p = joints(this._figure);
    root.position.copy(this.body.pos);
    root.rotation.y = this._yaw + Math.PI;
    this._figure.setEyes(!this.alive);
    if (!this.alive) {
      root.rotation.x = damp(root.rotation.x, Math.PI / 2, 5, dt);
      // A worn operator's loops and aim fade out as it lies, as an enemy corpse's do (enemies/model.ts `corpse`).
      if (this._figure.rig?.worn) this._figure.rig.motion.update(dt, STILL);
      return;
    }
    root.rotation.x = damp(root.rotation.x, 0, 8, dt);
    const sp = Math.hypot(this.body.vel.x, this.body.vel.z);
    this._walk = damp(this._walk, clamp(sp / 4, 0, 1), 10, dt);
    const lastPhase = this._phase;
    this._phase += dt * strideRate(sp);
    const s = Math.sin(this._phase), c = Math.cos(this._phase), w = this._walk;
    if (this.body.onGround && sp > 1 && !this.sliding && Math.floor(lastPhase / Math.PI + 0.5) !== Math.floor(this._phase / Math.PI + 0.5)) {
      this._ctx.audio.nearbyStep(this._ctx.world, this.body.pos, this._ctx.camera.position, this.crouching ? 0.24 : 0.68);
    }
    const landing = this.stride.pose(p, this.body, root.rotation.y, this._phase, dt, this._ctx.world, this.crouching, this.sliding);
    const blade = this.melee;
    const aim = blade ? 0 : this.aiming ? 1 : sp > 6.5 ? 0.8 : 0.95;
    const look = clamp(this._pitch, -1.1, 1.1);
    const swing = this.slashProgress;
    if (blade && swing !== null) {
      // A level sweep across the body, the same way each time: what reads at range is the arc.
      const e = Math.sin(swing * Math.PI);
      p.upperR.rotation.set(-1.5, 0, -1.2 + 2.2 * swing);
      p.foreR.rotation.x = -0.3 - 0.4 * e;
      p.upperL.rotation.set(-1.2, 0, -0.6 + 1.4 * swing);
      p.foreL.rotation.x = -0.6;
    } else if (blade) {
      const g = this.blocking ? 1 : 0;
      p.upperR.rotation.set(-0.9 - 0.9 * g - s * 0.6 * w * (1 - g), 0, -0.3 - 0.5 * g);
      p.foreR.rotation.x = -1.0 - 0.6 * g;
      p.upperL.rotation.set(s * 0.8 * w * (1 - g) - 1.4 * g, 0, 0);
      p.foreL.rotation.x = -0.5;
    } else {
      p.upperR.rotation.set((-1.35 - look * 0.85) * aim - s * 0.6 * w * (1 - aim), 0, -0.2 * (1 - aim));
      p.foreR.rotation.x = -0.2;
      p.upperL.rotation.set((-1.25 - look * 0.85) * aim + s * 0.6 * w * (1 - aim), 0.55 * aim, 0);
      p.foreL.rotation.x = -0.45;
    }
    this.breathTime += dt * 2.4;
    const breath = Math.sin(this.breathTime) * (1 - w) * 0.015;
    const lean = clamp(this.body.vel.x * Math.cos(this._yaw) - this.body.vel.z * Math.sin(this._yaw), -7, 7);
    p.torso.rotation.set(0.13 * w + (this.sliding ? -0.45 : 0) + (this.crouching ? 0.25 : 0) + breath + landing,
      -0.3 * aim + s * 0.07 * w, lean * 0.012 + c * 0.028 * w);
    p.head.rotation.x = clamp(-this._pitch, -0.7, 0.7) * 0.7;
    // A worn operator's clips (R7): the figure's +x is the player's left, as the root turns half round.
    if (!this._figure.rig?.worn) return;
    const lateral = sp > 0.2 ? (this.body.vel.x * -Math.cos(this._yaw) + this.body.vel.z * Math.sin(this._yaw)) / sp : 0;
    const input = this._motion;
    input.speed = sp; input.phase = this._phase; input.lateral = lateral; input.aim = aim;
    input.carry = blade ? 'blade' : this._kind === 'pistol' ? 'pistol' : 'long';
    input.melee = swing;
    input.swingL = this.stride.swingL; input.swingR = this.stride.swingR;
    input.onGround = this.body.onGround; input.crouch = this.crouching || this.sliding;
    this._figure.rig.motion.update(dt, input);
  }

  /** 0..1 through its current slash, as this peer sees it; null between slashes. */
  get slashProgress(): number | null {
    return this.melee && this.slashing && this._slashAge < SLASH_TIME ? this._slashAge / SLASH_TIME : null;
  }

  raycast(origin: Vector3, direction: Vector3, max: number) {
    return this.alive && this._figure ? raycastFigure(this._figure.root, origin, direction, max) : null;
  }

  _placeHits(): void {
    this._figure?.root.updateMatrixWorld(true);
    for (const hit of this.hits) {
      if (this._figure) anchorsOf(this._figure)[hit.part].getWorldPosition(hit.obj.position);
      else hit.obj.position.set(0, -100, 0);
      hit.obj.updateMatrixWorld(true);
    }
  }

  shots(kind: unknown, ends: unknown): void {
    if (this._disposed || !this.alive || !this._figure || typeof kind !== 'string' || kind.length > 32 ||
      !isArray(ends) || !ends.length || ends.length > 90 || ends.length % 3 !== 0) return;
    for (let i = 0; i < ends.length; i += 3) if (!triple(ends, i)) return;
    muzzle.copy(this.body.pos).addScaledVector(this.right, 0.3).addScaledVector(this.forward, 0.8);
    muzzle.y += 1.35 + this.forward.y * 0.8;
    const thick = kind === 'r4c' || kind === 'lmg' ? 0.024 : kind === 'shotgun' ? 0.014 : kind === 'sniper' ? 0.03 : 0.02;
    for (let i = 0; i < ends.length; i += 3) {
      endpoint.set(num(ends[i]), num(ends[i + 1]), num(ends[i + 2]));
      this._ctx.effects.bulletTracer(muzzle, endpoint, thick, 0.06);
    }
    // Seen side-on: the realistic tiers' flipbook flash and light, the flat look's strokes.
    endpoint.set(num(ends[0]), num(ends[1]), num(ends[2])).sub(muzzle);
    if (endpoint.lengthSq() > 1e-6) this._ctx.effects.muzzleFlash(muzzle, endpoint.normalize(), kind === 'shotgun' || kind === 'sniper' ? 1.4 : 1);
    this.flash();
    this._figure.rig?.motion.trigger('fire');
    // The LMG shares the R4-C's heavier report.
    this._ctx.audio.remoteShot(kind === 'lmg' ? 'r4c' : kind === 'r4c' || kind === 'shotgun' || kind === 'sniper' || kind === 'pistol' ? kind : 'rifle', muzzle);
  }

  flash(): void {
    if (this._disposed || !this._figure) return;
    this._flashT = FLASH_TIME;
    this._figure.setTint(flashAmount(FLASH_TIME, FLASH_TIME), toneHex(this._tone));
  }

  ragdoll(dir: unknown, over: unknown): void {
    if (this._disposed || !this._figure || typeof over !== 'boolean' ||
      !(dir === null || (isArray(dir) && dir.length === 3 && triple(dir, 0, 1)))) return;
    const d = dir ? new Vector3(num(dir[0]), num(dir[1]), num(dir[2])) : new Vector3();
    if (d.lengthSq() <= 0.01) d.set(0, 0.4, -1);
    d.normalize();
    this.alive = false;
    this.deadT = 0;
    this._removeTag();
    this._line.hide();
    const figure = this._figure;
    figure.setTint(0, toneHex(this._tone));
    figure.setEyes(true);
    figure.root.updateMatrixWorld(true);
    const { effects } = this._ctx;
    const parts = joints(figure);
    if (over) {
      const detach = (part: keyof RemoteJoints, extra: Vector3, radius: number) => {
        const obj = parts[part];
        const pos = obj.getWorldPosition(new Vector3());
        const vel = d.clone().multiplyScalar(rand(4, 8)).add(extra);
        vel.y += rand(2, 5);
        effects.debris(obj, pos, vel, new Vector3(rand(-8, 8), rand(-8, 8), rand(-8, 8)),
          { radius, blood: true, life: rand(7, 10), gone: figure.lend(obj) });
      };
      detach('head', new Vector3(rand(-2, 2), 3, rand(-2, 2)), 0.25);
      if (rand() < 0.5) detach(rand() < 0.5 ? 'upperL' : 'upperR', new Vector3(rand(-3, 3), 2, rand(-3, 3)), 0.12);
    }
    const fallen = { figure, root: figure.root, stats: { kind: 'humanoid' as const, scale: 1 },
      id: this._id.split('').reduce((n, ch) => Math.imul(31, n) + ch.charCodeAt(0), 0), yaw: figure.root.rotation.y };
    const fall = planDeath(this._ctx.world, fallen, d, over);
    let age = 0;
    effects.debris(figure.root, fall.from, new Vector3(), new Vector3(), {
      life: DEATH_END, gone: figure.lend(figure.root),
      pose(dt) {
        age += dt;
        if (figure.rig?.worn) figure.rig.motion.update(dt, STILL);
        deathPose(fallen, fall, age);
      },
    });
    effects.blood(this.center, d, 1.3);
    effects.bloodPool(this.body.pos, rand(1.2, 1.8));
    // The debris owns the body now; the figure lets go of the rest (its props' source).
    figure.dispose();
    this._figure = null;
    this._flashT = 0;
    this._placeHits();
  }

  takeDamage(amount: number, from: Vector3 | null = null): void {
    if (this._disposed || !this.alive || !Number.isFinite(amount) || amount <= 0 || amount > 100000 ||
      !(from === null || (from instanceof Vector3 && bounded(from.x) && bounded(from.y) && bounded(from.z)))) return;
    this.onDamage?.(amount, from);
  }

  /** A remote body is not pushed here; co-op sends the push to its owner. */
  knockback(dir: Vector3, amount: number): void { if (!this._disposed && this.alive) this.onKnock?.(dir, amount); }
  tryDeflect(): false { return false; }

  tryBlockMelee(e: Enemy): boolean {
    if (this._disposed || !this.alive || !this.blocking || !e?.center ||
      !bounded(e.center.x) || !bounded(e.center.y) || !bounded(e.center.z)) return false;
    return facing.copy(e.center).sub(this.eye).normalize().dot(this.forward) > 0.35;
  }

  dispose(): void {
    if (this._disposed) return;
    this._disposed = true;
    this.alive = false;
    this._removeTag();
    this._figure?.dispose();
    this._figure = null;
    this._line.dispose();
    this._a = this._b = null;
    this.onDamage = this.onKnock = null;
    this._placeHits();
  }
}
