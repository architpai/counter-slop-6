import { BufferGeometry, LoopOnce, Vector3 } from 'three';
import type { AnimationAction, Group, Object3D } from 'three';
import { Spring3, clamp, damp, easeInOut, easeOut, rand, TAU } from '../util';
import { TONE } from '../render/index';
import { seeThrough } from '../physics';
import { GUN_STATS } from './stats';
import type { Falloff, GunKind, GunStats, RifleOptic, ScopeKind, Triple } from './stats';
import { LOW_SCALE, REAL_AIM_DEPTH, makeGunModel, makeRealGunModel, restPose } from './models';
import type { GunModel, ModelParts, WeaponModel } from './models';
import type { WeaponAssets } from '../render/weapons';
import type { ShellKind } from '../effects-real';
import type { Ctx, Enemy, HitInfo, Player, WeaponState } from '../types';
import type { Weapon } from './index';

/** Where the left hand holds the magazine during a reload, in model space. Scratch. */
const gripPoint = new Vector3();
/** Radians a Blender model's trigger turns at a full pull. */
const TRIGGER_TRAVEL = 0.3;
/**
 * The flash's size at the hip against full aim (V5): the hip flash used to
 * cover about a quarter of the screen, as the muzzle sits close to the eye there.
 */
const HIP_FLASH = 0.7;
/** A realistic tier's casing for each gun (effects-real.ts `SHELL_SIZE`); the MP5 fires 9 mm like the pistol. */
const SHELL_KIND: Readonly<Partial<Record<GunKind, ShellKind>>> = { r4c: 'rifle', rifle: 'pistol', pistol: 'pistol', sniper: 'sniper', shotgun: 'shotgun', lmg: 'rifle' };
/** Shots in a row, at least, before the powder smoke of a burst wisps off the barrel once it ends (R5). */
const WISP_AFTER = 3;

/** Duck-typed like the rest of three: meshes, lines and points all carry geometry. */
function hasGeometry(node: Object3D): node is Object3D & { geometry: BufferGeometry } {
  return 'geometry' in node && node.geometry instanceof BufferGeometry;
}

/** Free a view model's own geometry; the Blender models share theirs with `WeaponAssets`, which frees it. */
function disposeModel(model: WeaponModel): void {
  const geometries = new Set<BufferGeometry>();
  model.root.traverse(obj => { if (hasGeometry(obj) && !obj.geometry.userData.shared) geometries.add(obj.geometry); });
  for (const geo of geometries) geo.dispose();
  model.real?.mixer.stopAllAction();
}

/** Put every moving part back in its rest pose. */
function restParts(parts: ModelParts): void {
  for (const part of Object.values(parts)) {
    if (!part) continue;
    const rest = restPose(part);
    if (rest.restPos) part.position.copy(rest.restPos);
    if (rest.restRot) part.rotation.copy(rest.restRot);
  }
}

/** One sphere of an enemy hit box, as `enemies.raycast` reports it. */
interface EnemyRayHit {
  enemy: Enemy;
  part: string;
  dist: number;
  point: Vector3;
}

/** What `_damage` needs of a hit to scale it: the part struck and how far the ray ran. */
interface Falloffable {
  part: string;
  dist: number;
}

const _eye = new Vector3();

// Shared by guns and the sword.
export abstract class ViewModel<M extends WeaponModel = WeaponModel> {
  /** Set by the concrete weapon: a scoped gun hides its model at full aim. */
  abstract readonly scope: boolean;

  _ctx: Ctx;
  _player: Player;
  /** The model in use: the flat one, or the Blender one while the realistic tier's weapons are in (`_syncLook`). */
  _model: M;
  /** The flat look's model, kept for the weapon's life. */
  _low: M;
  /** The Blender model, built from `renderer.weapons` when they are in and dropped when they go. */
  _real: M | null;
  /** The flat model's hip pose; a Blender model brings its own. */
  _lowRest: readonly [Triple, Triple];
  _restPos: Vector3;
  _restRot: Vector3;
  _aimPos: Vector3;
  _posSpring: Spring3;
  _rotSpring: Spring3;
  _swayPos: Vector3;
  _swayRot: Vector3;
  aimAmt: number;
  /**
   * Where the scoped overlay's near edge sits off the eye line, in the overlay's units (1000 across), and its
   * scale: the hood lags a turn, steps with the bob, kicks with each shot and rises into place at the end of the
   * aim-in. The reticle is at infinity and does not move (HUD `setScopeDrift`).
   */
  sightX = 0;
  sightY = 0;
  sightScale = 1;
  _sprintAmt: number;
  /** Raise progress 0..1; reaches 1 after `_drawTime` seconds. */
  _equipT: number;
  _drawTime: number;
  _equipped: boolean;
  _disposed: boolean;
  /** The Blender model's clip playing, and the one this frame asked for (`_want`, played by `_applyClip`). */
  _action: AnimationAction | null;
  _clipWanted: readonly [string, number] | null;
  _unsubscribe: (() => void) | null;

  constructor(ctx: Ctx, player: Player, model: M, restPos: Triple, restRot: Triple = [0, 0, 0], drawTime = 0.31) {
    this._ctx = ctx;
    this._player = player;
    this._model = this._low = model;
    this._real = null;
    this._lowRest = [restPos, restRot];
    this._restPos = new Vector3(...restPos);
    this._restRot = new Vector3(...restRot);
    this._aimPos = this._restPos.clone();
    this._posSpring = new Spring3(260, 18);
    this._rotSpring = new Spring3(220, 16);
    this._swayPos = new Vector3();
    this._swayRot = new Vector3();
    this.aimAmt = 0;
    this._sprintAmt = 0;
    this._equipT = 0;
    this._drawTime = drawTime;
    this._equipped = false;
    this._disposed = false;
    this._action = null;
    this._clipWanted = null;
    ctx.renderer.rig.add(model.root);
    // Flags the rig meshes once; `?.` keeps stub renderers in tests working.
    ctx.renderer.prepareRig?.(model.root);
    this._unsubscribe = ctx.renderer.weapons?.subscribe(() => this._syncLook()) ?? null;
  }

  /** Child of `ctx.renderer.rig`: the model in use. */
  get root(): Group { return this._model.root; }

  /** The concrete weapon's Blender model, or null if it has none. */
  abstract _buildReal(assets: WeaponAssets): M | null;

  /** Where the root sits at full aim, for this model. */
  _aimFor(_model: M): Vector3 { return this._restPos.clone(); }

  /** How far out, about the eye, `model` is drawn at the current aim: `REAL_AIM_DEPTH` at full aim on a Blender model. */
  _aimDepth(model: M): number {
    return model.real ? 1 + (REAL_AIM_DEPTH - 1) * this.aimAmt : 1;
  }

  /** A socket's world position where the model looks to be: undone from being drawn further out (`_aimDepth`). */
  _socket(socket: Object3D, out: Vector3): Vector3 {
    socket.getWorldPosition(out);
    const depth = this._aimDepth(this._model);
    if (depth === 1) return out;
    const eye = this._ctx.renderer.rig.getWorldPosition(_eye);
    return out.sub(eye).divideScalar(depth).add(eye);
  }

  /** A model was put on: the concrete weapon restores what it shows (optic, blood). */
  _wore(_model: M): void {}

  /**
   * Wear the Blender model while the realistic tier's weapons are in
   * (render/weapons.ts), else the flat one. Called when they come or go, and
   * once by each concrete constructor; nothing about the weapon's state
   * changes, only what draws it.
   */
  _syncLook(): void {
    if (this._disposed) return;
    const assets = this._ctx.renderer.weapons;
    const ready = assets?.ready === true;
    if (ready && assets) this._real ??= this._buildReal(assets);
    this._useModel(ready && this._real ? this._real : this._low);
    if (!ready && this._real) {
      disposeModel(this._real);
      this._real = null;
    }
  }

  /** Swap the drawn model, carrying the pose and visibility over. */
  _useModel(model: M): void {
    const old = this._model;
    if (model === old) return;
    this._stopClip();
    restParts(old.parts);
    const [pos, rot] = model.real ? [model.real.restPos, model.real.restRot] : this._lowRest;
    const restShift = new Vector3(...pos).sub(this._restPos), turn = new Vector3(...rot).sub(this._restRot);
    const aimShift = this._aimPos.clone().negate();
    this._restPos.set(...pos);
    this._restRot.set(...rot);
    this._aimPos.copy(this._aimFor(model));
    aimShift.add(this._aimPos);
    // The root keeps its sway, springs and aim, moved from the old model's hip and aim poses to this
    // one's, so the swap needs no frame to settle (a paused game shows it posed too).
    const ia = 1 - this.aimAmt, r = old.root.rotation, depth = this._aimDepth(model);
    model.root.position.copy(old.root.position).divideScalar(this._aimDepth(old))
      .addScaledVector(restShift, ia).addScaledVector(aimShift, this.aimAmt).multiplyScalar(depth);
    if (model.real) model.root.scale.setScalar(depth);
    model.root.rotation.set(r.x + turn.x * ia, r.y + turn.y * ia, r.z + turn.z * ia);
    model.root.visible = old.root.visible;
    old.root.visible = false;
    old.root.removeFromParent();
    this._model = model;
    this._ctx.renderer.rig.add(model.root);
    this._ctx.renderer.prepareRig?.(model.root);
    this._wore(model);
  }

  /** The model in use has a keyframed clip of this name (the Blender guns do; the flat look has none). */
  _has(name: string): boolean {
    return this._model.real?.clips.has(name) ?? false;
  }

  /** Ask for a clip this frame at `t` (0-1 of it); `_applyClip` plays it after the procedural pose. */
  _want(name: string, t: number): void {
    this._clipWanted = [name, t];
  }

  /**
   * Hold the frame's clip (or the draw clip while raising) at its time, else
   * stop. The game's own timers drive the clips (`t` is the reload's, the
   * cycle's or the draw's progress), so a clip always spans exactly the
   * gameplay duration in weapons/stats.ts and never runs ahead of it; the
   * procedural sway, bob and recoil springs stay on the root, the clips move
   * the `pivot` inside it and the parts.
   */
  _applyClip(): void {
    const want = this._clipWanted ?? (this._equipT < 1 && this._has('equip') ? ['equip', this._equipT] as const : null);
    this._clipWanted = null;
    const real = this._model.real, clip = want ? real?.clips.get(want[0]) : undefined;
    if (!want || !real || !clip) {
      this._stopClip();
      return;
    }
    const action = real.mixer.clipAction(clip);
    if (this._action !== action) {
      this._stopClip();
      action.setLoop(LoopOnce, 1);
      action.clampWhenFinished = true;
      action.play();
      this._action = action;
    }
    action.time = clamp(want[1], 0, 1) * clip.duration;
    real.mixer.update(0);
  }

  /** Stop the clip; its nodes go back to their rest pose. */
  _stopClip(): void {
    this._action?.stop();
    this._action = null;
  }

  equip() {
    if (this._disposed) return;
    this._equipped = true;
    this._equipT = 0;
    this.root.visible = true;
  }

  unequip() { this._equipped = false; this.root.visible = false; this._stopClip(); }
  kickPos(x: number, y: number, z: number) { this._posSpring.kick(x, y, z); }
  kickRot(x: number, y: number, z: number) { this._rotSpring.kick(x, y, z); }

  _pose(st: WeaponState, dt: number) {
    const lx = clamp(st.lookDelta.x, -0.12, 0.12), ly = clamp(st.lookDelta.y, -0.12, 0.12);
    this.aimAmt = damp(this.aimAmt, st.aim ? 1 : 0, 14, dt);
    const ia = 1 - this.aimAmt, recoilScale = 0.3 + 0.7 * ia;
    const sp = this._swayPos, sr = this._swayRot;
    sp.x = damp(sp.x, lx * 0.5 * recoilScale, 10, dt);
    sp.y = damp(sp.y, ly * 0.35 * recoilScale, 10, dt);
    sr.y = damp(sr.y, lx * 1.4 * ia, 10, dt);
    sr.x = damp(sr.x, ly * 0.9 * ia, 10, dt);
    sr.z = damp(sr.z, (-lx * 1.8 - st.strafe * 0.06) * ia, 8, dt);
    const bob = 0.013 * st.bobAmt * (0.15 + 0.85 * ia);
    this._sprintAmt = damp(this._sprintAmt, st.sprinting && !st.aim ? 1 : 0, 8, dt);
    const sprint = this._sprintAmt, p = this._posSpring.update(dt), r = this._rotSpring.update(dt);
    this._equipT = Math.min(1, this._equipT + dt / this._drawTime);
    const eq = 1 - easeOut(this._equipT);
    this.root.position.lerpVectors(this._restPos, this._aimPos, this.aimAmt);
    this.root.position.x += sp.x + Math.sin(st.bobPhase) * bob + p.x * recoilScale + sprint * 0.06;
    this.root.position.y += sp.y + Math.abs(Math.cos(st.bobPhase)) * bob + p.y * recoilScale
      - eq * 0.32 - st.landDip * 0.35 * ia - sprint * 0.09;
    this.root.position.z += p.z + sprint * 0.05;
    this.root.rotation.set(
      this._restRot.x * ia + sr.x + r.x - eq * 0.9 + sprint * 0.4 + st.landDip * 0.5 * ia,
      this._restRot.y * ia + sr.y + r.y * (0.4 + 0.6 * ia) - sprint * 0.55,
      this._restRot.z * ia + sr.z + r.z * recoilScale + sprint * 0.18 + st.slideTilt * 0.4 * ia,
    );
    if (this._model.real) {
      const depth = this._aimDepth(this._model);
      this.root.position.multiplyScalar(depth);
      this.root.scale.setScalar(depth);
    }
    this.root.visible = this._equipped && !(this.scope && this.aimAmt >= 0.8);
    // Turn rate, not the frame's turn, so the drift is the same at any frame rate.
    const perSecond = 1 / Math.max(dt, 1 / 240), rise = 1 - clamp((this.aimAmt - 0.8) / 0.2, 0, 1);
    // Sized to the holo's window (412 × 293): the reticle stays clear of its edges at the largest drift.
    const dx = clamp(st.lookDelta.x * perSecond, -6, 6) * 5.4 - st.strafe * 4 + Math.sin(st.bobPhase) * st.bobAmt * 7 + p.x * 540;
    const dy = clamp(st.lookDelta.y * perSecond, -6, 6) * 5.4 + Math.abs(Math.cos(st.bobPhase)) * st.bobAmt * 5 - p.y * 900
      + st.landDip * 30 + rise * 60;
    this.sightX = clamp(damp(this.sightX, dx, 12, dt), -42, 42);
    this.sightY = clamp(damp(this.sightY, dy, 12, dt), -30, 70);
    this.sightScale = 1 + rise * 0.1 + clamp(p.z, 0, 0.2) * 0.3;
  }

  _resetPose() {
    // `_equipT` belongs to `equip()`: a reset re-equips through the player and raises from there.
    this.aimAmt = this._sprintAmt = this.sightX = this.sightY = 0;
    this.sightScale = 1;
    this._swayPos.set(0, 0, 0);
    this._swayRot.set(0, 0, 0);
    for (const spring of [this._posSpring, this._rotSpring]) {
      spring.value.set(0, 0, 0);
      spring.vel.set(0, 0, 0);
      spring.target.set(0, 0, 0);
    }
    this._stopClip();
    restParts(this._model.parts);
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._unsubscribe?.();
    this.unequip();
    for (const model of [this._low, this._real]) {
      if (!model) continue;
      model.root.removeFromParent();
      disposeModel(model);
    }
    this._real = null;
  }
}

/** The ammo and cycle state `resetAmmo` owns, which the constructor calls. */
export interface Gun {
  mag: number;
  reserve: number;
  reloading: boolean;
  /** Current cone half-angle in radians; `spreadPx` turns it into crosshair pixels. */
  _spread: number;
  /** Seconds until the next shot is allowed. */
  _fireT: number;
  _reloadTime: number;
  _flashT: number;
  /** Seconds left of the pump/bolt cycle. Negative inside the post-cycle window. */
  _pumpT: number;
  _pumped: boolean;
  /** The rack event of this reload has fired. */
  _racked: boolean;
  /** A shell reload owes the gun one pump when it ends. */
  _needPump: boolean;
  /** Seconds a semi-auto press stays queued, so a click just before the interval ends still fires. */
  _fireBuffer: number;
  /** This reload began on an empty magazine (the Blender guns show their empty reload). */
  _reloadEmpty: boolean;
  /** How far the Blender model's trigger is pulled, 0-1. */
  _triggerPull: number;
  /** Shots in the current burst, and seconds since the last shot (the wisp of smoke when a burst ends). */
  _burst: number;
  _sinceShot: number;
  /** Seconds since the gun was drawn; Infinity once the draw's first shot is spent (`GunStats.quickdraw`). */
  _sinceDraw: number;
  /** The current shot's damage multiplier: the quickdraw or air bonus, whichever is larger. They do not stack. */
  _shotBonus: number;
}

export class Gun extends ViewModel<GunModel> implements Weapon {
  _stats: GunStats;
  readonly kind: GunKind;
  readonly name: string;
  readonly isGun: true;
  readonly scope: boolean;
  optic: RifleOptic = 'acog';
  readonly magSize: number;
  /** `Window.setTimeout` handle, a number. Never `NodeJS.Timeout`. */
  _autoReload: number | null;
  _muzzle: Vector3;
  _eject: Vector3;
  _velocity: Vector3;
  _dir: Vector3;

  constructor(ctx: Ctx, player: Player, kind: GunKind) {
    const stats = GUN_STATS[kind];
    if (!stats) throw new TypeError('Unknown gun kind');
    super(ctx, player, makeGunModel(kind), stats.restPos, [0, 0, 0], stats.drawTime);
    this._stats = stats;
    this.kind = kind;
    this.name = stats.name;
    this.isGun = true;
    this.scope = stats.scope;
    this.magSize = stats.magSize;
    this._aimPos.copy(this._aimFor(this._model));
    this._autoReload = null;
    this._muzzle = new Vector3();
    this._eject = new Vector3();
    this._velocity = new Vector3();
    this._dir = new Vector3();
    this.resetAmmo();
    this._syncLook();
  }

  _buildReal(assets: WeaponAssets): GunModel | null { return makeRealGunModel(this.kind, assets); }

  /**
   * The root's full-aim position: the sight on the camera axis,
   * `eyeDistance` ahead. The flat models aim from `GunStats.sight` (their
   * units, scaled once); a Blender model from its sight's socket for the
   * optic in use, with its eye at its own place along the gun where it has
   * one (`RealLook.eye`), so each optic sits at its own distance.
   */
  _aimFor(model: GunModel): Vector3 {
    const sight = model.sights?.[this.scope ? this.scopeKind : 'iron'];
    const aim = sight ? sight.clone().negate() : new Vector3(...this._stats.sight).multiplyScalar(-LOW_SCALE);
    const eye = model.real?.eye;
    if (sight && eye != null) aim.z = eye;
    else aim.z -= this._stats.eyeDistance;
    return aim;
  }

  /** A model was put on: it shows the optic in use and no flash, whatever the other model showed. */
  _wore(): void {
    for (const model of [this._low, this._real]) if (model) model.flash.visible = model.flashCore.visible = false;
    this.setOptic(this.optic);
  }

  get spreadPx() { return 5 + this._spread * 900; }
  get adsSpeed(): number { return this._stats.adsSpeed; }
  get moveSpeed(): number { return this._stats.moveSpeed; }
  get mobility(): number { return this._stats.mobility; }
  /** Raised far enough to fire. The raise takes `drawTime`; the last 15 % is settle. */
  get drawn(): boolean { return this._equipT >= 0.85; }
  get scopeKind(): ScopeKind { return this.kind === 'rifle' || this.kind === 'r4c' ? this.optic : 'sniper'; }
  get adsFov(): number { return this.scopeKind === 'holo' ? 82 : this._stats.adsFov; }
  get hint(): string { return this.scopeKind === 'holo' ? `${this._stats.hint} · holo` : this._stats.hint; }

  setOptic(optic: RifleOptic): void {
    if ((this.kind !== 'rifle' && this.kind !== 'r4c') || (optic !== 'acog' && optic !== 'holo')) return;
    this.optic = optic;
    if (this._model.parts.acog) this._model.parts.acog.visible = optic === 'acog';
    if (this._model.parts.holo) this._model.parts.holo.visible = optic === 'holo';
    this._aimPos.copy(this._aimFor(this._model));
  }

  addAmmo(n: number) {
    if (Number.isFinite(n) && n > 0) this.reserve = Math.min(this.reserve + n, this._stats.maxReserve);
  }

  _cancelAutoReload() {
    if (this._autoReload !== null) clearTimeout(this._autoReload);
    this._autoReload = null;
  }

  resetAmmo() {
    this._cancelAutoReload();
    this.mag = this.magSize;
    this.reserve = this._stats.startingReserve;
    this.reloading = false;
    this._fireT = this._reloadTime = this._flashT = this._pumpT = this._fireBuffer = this._burst = 0;
    this._sinceShot = this._sinceDraw = Infinity;
    this._shotBonus = 1;
    this._pumped = this._racked = this._needPump = this._reloadEmpty = false;
    this._triggerPull = 0;
    this._spread = this._stats.hipSpread;
    this._model.flash.visible = this._model.flashCore.visible = false;
    this._resetPose();
  }

  dispose() { this._cancelAutoReload(); super.dispose(); }

  /** Holstering cancels a reload in progress; ammo only moves at completion, so nothing is lost. */
  unequip() {
    super.unequip();
    if (!this.reloading) return;
    this.reloading = false;
    this._reloadTime = 0;
    const parts = this._model.parts;
    for (const part of [parts.mag, parts.cylinder, parts.leftHand]) {
      if (part) { part.position.copy(restPose(part).restPos); part.rotation.copy(restPose(part).restRot); }
    }
  }

  /** Drawing an empty gun starts its reload, as the auto-reload would have. */
  equip() {
    super.equip();
    this._sinceDraw = 0;
    if (this.mag === 0) this.startReload();
  }

  startReload() {
    if (this._disposed || this.reloading || this.mag >= this.magSize || this.reserve <= 0) return;
    this.reloading = true;
    this._reloadTime = 0;
    this._racked = false;
    this._reloadEmpty = this.mag === 0;
    const cue = this._stats.reloadType === 'shells' ? 'shellCue'
      : this._stats.reloadType === 'cylinder' ? 'cylinder' : 'reload';
    this._ctx.audio[cue]();
  }

  animate(st: WeaponState, dt: number) {
    if (this._disposed || !this._equipped) return;
    this._update(st, dt);
    this._applyClip();
  }

  _update(st: WeaponState, dt: number) {
    this._pose(st, dt);
    // Carry the residual so the rate of fire is frame-rate independent; clamp so idling banks no burst.
    this._fireT = Math.max(this._fireT - dt, -dt);
    // The core shows on a shot's first frame only.
    this._model.flashCore.visible = false;
    if (this._flashT > 0) {
      this._flashT -= dt;
      if (this._flashT <= 0) this._model.flash.visible = false;
    }
    this._sinceShot += dt;
    this._sinceDraw += dt;
    if (this._burst > 0 && this._sinceShot > this._stats.fireInterval + 0.1) {
      // A burst (or a single heavy shot) is over: a thin wisp rises off the barrel on the realistic tiers.
      if (this._burst >= WISP_AFTER || !this._stats.automatic) {
        this._socket(this._model.muzzle, this._muzzle);
        this._ctx.effects.muzzleSmoke(this._muzzle, this._player.forward, true, Math.min(3, this._burst / 6 + (this.kind === 'shotgun' ? 2 : 0)));
      }
      this._burst = 0;
    }
    const stats = this._stats;
    const base = st.aim ? stats.adsSpread : stats.hipSpread;
    const move = st.speed * stats.moveSpread + (st.grounded ? 0 : 0.01) + (st.sliding ? 0.008 : 0);
    this._spread = damp(this._spread, base + move, this._player.headshotT > 0 ? 22 : 7, dt);
    const slide = this._model.parts.slide;
    if (slide) slide.position.z = restPose(slide).restPos.z + Math.max(0, this._flashT) / 0.045 * 0.07 * this._model.unit;
    const trigger = this._model.parts.trigger;
    if (trigger) {
      // Back about its pin (three's +Z is back) while fire is held.
      this._triggerPull = damp(this._triggerPull, st.fire && !st.blockFire ? 1 : 0, 40, dt);
      trigger.rotation.x = restPose(trigger).restRot.x - TRIGGER_TRAVEL * this._triggerPull;
    }
    if (this._pumpT > 0) this._cycle(dt);
    if (this.reloading) {
      this._reload(dt);
      if (stats.reloadType !== 'shells') return;
    }
    if (st.reloadPressed && this.mag < this.magSize && this.reserve > 0 && !this.reloading && this._pumpT <= 0) {
      this.startReload();
      return;
    }
    this._fireBuffer = st.firePressed ? 0.1 : this._fireBuffer - dt;
    const wantFire = stats.automatic ? st.fire : this._fireBuffer > 0;
    if (!wantFire || this._fireT > 0 || this._pumpT > 0 || st.blockFire || !this.drawn) return;
    this._fireBuffer = 0;
    if (this.mag <= 0) {
      if (st.firePressed) { this._ctx.audio.empty(); this.startReload(); }
      return;
    }
    if (this.reloading) {
      this.reloading = false;
      const hand = this._model.parts.leftHand;
      hand.position.copy(restPose(hand).restPos);
    }
    this._fire(st);
  }

  _fire(st: WeaponState) {
    const s = this._stats, { effects, audio, input, game } = this._ctx;
    const followUp = this._player.headshotT > 0 ? 0.6 : 1;
    this._fireT += s.fireInterval;
    const shot = s.magSize - this.mag; // 0 for the first round of a full magazine
    this.mag--;
    const spreadNow = this._spread;
    this._spread = Math.min(this._spread + s.spreadKick * followUp, s.spreadMax);
    // Off the ground, sliding or swinging, or the first shot off the draw: the larger bonus, not both.
    const airborne = !st.grounded || st.sliding || (this._player as Partial<Player>).grapple?.mode === 'on';
    const quick = s.quickdraw && this._sinceDraw <= s.quickdraw[0] ? s.quickdraw[1] : 1;
    this._sinceDraw = Infinity;
    this._shotBonus = Math.max(quick, airborne ? s.airBonus : 1);
    const heavy = this._shotBonus > 1 ? 1.3 : 1;
    this._socket(this._model.muzzle, this._muzzle);
    let hits = 0;
    for (let i = 0; i < s.pellets; i++) {
      this._player.aimDir(spreadNow, this._dir);
      if (this._ray(this._dir)) hits++;
    }
    this._shotBonus = 1;
    const flash = this._model.flash, core = this._model.flashCore;
    flash.visible = core.visible = true;
    this._flashT = 0.045;
    if (this._model.parts.slide) this._model.parts.slide.position.z = restPose(this._model.parts.slide).restPos.z + 0.07 * this._model.unit;
    // Each gun's own size (a Blender gun's is its model's), smaller at the hip, with a bright core on the first frame (V5).
    const size = ((flash.userData.scale as number | null) ?? s.flashScale) * (HIP_FLASH + (1 - HIP_FLASH) * this.aimAmt) * heavy;
    flash.rotation.z = rand(0, TAU);
    flash.scale.setScalar(size * rand(0.85, 1.15));
    core.scale.setScalar(size);
    this._model.pickFlash?.();
    // The flat look's sparks at the muzzle, fewer and slower than they were: they flew across the view as long bars.
    if (!effects.realistic) {
      effects.strokeBurst(this._muzzle, TONE.ACCENT, 2 + Math.ceil(s.pellets / 2), 3 * s.flashScale,
        { life: 0.07, size: 0.022, gravity: 0, drag: 8 });
    }
    effects.muzzleLight(this._muzzle, s.flashScale);
    effects.muzzleSmoke(this._muzzle, this._player.forward, false, this.kind === 'shotgun' ? 5 : s.automatic ? 1 : 2);
    this._burst++;
    this._sinceShot = 0;
    if (s.casing && s.reloadType !== 'shells') this._ejectShell();
    if (s.cycleDuration) {
      this._pumpT = s.cycleDuration + 0.12;
      this._pumped = false;
      if (s.reloadType === 'shells') this._needPump = true;
    }
    const k = s.modelKick;
    this.kickPos(rand(-k[0], k[0]) * followUp, rand(0.4 * k[1], k[1]) * followUp, k[2] * followUp * heavy);
    this.kickRot(k[3] * followUp * heavy, rand(-k[4], k[4]) * followUp, rand(-k[5], k[5]) * followUp);
    // Yaw walks a fixed pattern the player can learn; only 30 % of the kick is noise.
    this._player.recoil((s.camKick[0] * (st.aim ? 0.7 : 1) + rand(0, s.camKick[0] * 0.3)) * followUp, (Math.sin(shot * 0.9) * 0.7 + rand(-0.3, 0.3)) * s.camKick[1] * followUp);
    this._player.kickFov(s.fovKick);
    audio[s.fireCue]();
    input.rumble(0.15 + s.fovKick * 0.08, 0.5, 40 + s.fovKick * 15);
    effects.shake += 0.02 + s.fovKick * 0.02;
    if (hits > 0 && this.kind === 'shotgun') game.hitstop(0.03, 0.3);
    else if (hits > 0 && this.kind === 'sniper') game.hitstop(0.04, 0.3);
    if (this.mag === 0 && s.reloadType === 'magazine') {
      this._cancelAutoReload();
      this._autoReload = window.setTimeout(() => {
        this._autoReload = null;
        if (!this._disposed && this.mag === 0 && !this.reloading) this.startReload();
      }, 250);
    }
  }

  /** A watched teammate fired (a spectator sees through their eyes on this gun): the kick and flash only. */
  echoShot(): void {
    if (this._disposed || !this._equipped) return;
    const s = this._stats, k = s.modelKick, flash = this._model.flash;
    flash.visible = true;
    this._flashT = 0.045;
    flash.rotation.z = rand(0, TAU);
    flash.scale.setScalar(((flash.userData.scale as number | null) ?? s.flashScale) * (HIP_FLASH + (1 - HIP_FLASH) * this.aimAmt) * rand(0.85, 1.15));
    this.kickPos(rand(-k[0], k[0]), rand(0.4 * k[1], k[1]), k[2]);
    this.kickRot(k[3], rand(-k[4], k[4]), rand(-k[5], k[5]));
  }

  _ray(dir: Vector3) {
    const { world, game, effects, audio } = this._ctx, s = this._stats;
    const enemies = this._ctx.enemies;
    const eye = this._ctx.camera.position;
    // A dome or a guard stops the shot before anything behind it.
    const stop = game.barrier?.(eye, dir, 300, true) ?? null, reach = stop ?? 300;
    const enemy = enemies?.raycast(eye, dir, reach) ?? null;
    const wall = world.raycast(eye, dir, reach, seeThrough);
    const remote = game.raycastPlayers(eye, dir, reach);
    const enemyDist = enemy ? enemy.dist : Infinity, wallDist = wall ? wall.dist : Infinity;
    let point: Vector3, hit = true;
    if (remote && remote.dist < enemyDist && remote.dist < wallDist) {
      point = remote.point;
      game.hitPlayer(remote.player, this._damage(s.pvp[0], s.pvp[1], s.pvp[2], remote) * this._shotBonus,
        { point, dir, part: remote.part, source: this.kind, crit: remote.part === 'head', dist: remote.dist });
    } else if (wall && wall.box.data.breakable && wallDist < enemyDist) {
      point = wall.point;
      game.breakHit(wall.box.data.breakable, s.damage * this._shotBonus, point, dir);
    } else if (enemy && enemyDist < wallDist) {
      point = enemy.point;
      // Bosses have huge heads; cap the multiplier so a boss is a fight, not a two-second headshot mag.
      const headMult = enemy.enemy.stats.boss ? Math.min(s.headMult, 1.5) : s.headMult;
      enemies?.damage(enemy.enemy, this._damage(s.damage, headMult, s.falloff, enemy) * this._shotBonus,
        { point, dir, part: enemy.part, source: this.kind, crit: enemy.part === 'head' });
    } else if (wall) {
      point = wall.point;
      effects.bulletImpact(point, wall.normal, wall.box.data, dir);
      if (rand() < 0.25) audio.ricochet(point);
      hit = false;
    } else {
      point = eye.clone().addScaledVector(dir, reach);
      if (stop !== null) effects.sparks(point, this._dir ? dir.clone().negate() : dir, TONE.ACCENT, 8, 6);
      hit = false;
    }
    effects.bulletTracer(this._muzzle, point, s.tracerThickness, 0.05);
    game.onShot(point);
    return hit;
  }

  _damage(base: number, headMult: number, falloff: Falloff | null, hit: Falloffable) {
    return base * (hit.part === 'head' ? headMult : 1)
      * (falloff ? clamp(1 - (hit.dist - falloff[0]) / (falloff[1] - falloff[0]), falloff[2], 1) : 1);
  }

  _ejectShell(spread = 1) {
    if (!this._stats.casing) return;
    this._socket(this._model.eject, this._eject);
    const effects = this._ctx.effects;
    if (effects.realistic) {
      // The realistic casings are solid and depth-tested, so the gun hides one that leaves sideways
      // under it: they leave up and a little forward instead, arcing over the upper right of the view.
      this._velocity.copy(this._player.right).multiplyScalar(rand(0.9, 1.4) * spread)
        .addScaledVector(this._player.forward, rand(0.3, 0.8));
      this._velocity.y += rand(2.6, 3.4);
    } else {
      this._velocity.copy(this._player.right).multiplyScalar(rand(1.5, 2.5) * spread)
        .addScaledVector(this._player.forward, rand(-0.5, 0.5));
      this._velocity.y += rand(1.5, 2.8);
    }
    // A casing on the realistic tiers leaves with the player's own motion, or a runner would outpace his brass.
    const body = (this._player as Partial<Player>).body?.vel;
    if (body) this._velocity.add(body);
    effects.shell(this._eject, this._velocity, this._stats.casing[1], this._stats.casing[0], SHELL_KIND[this.kind] ?? null);
  }

  _cycle(dt: number) {
    this._pumpT -= dt;
    const t = 1 - this._pumpT / this._stats.cycleDuration, s = Math.sin(Math.min(1, t * 1.15) * Math.PI);
    const parts = this._model.parts, u = this._model.unit;
    if (this._has('cycle')) this._want('cycle', t);
    else {
      if (parts.foreEnd) parts.foreEnd.position.z = restPose(parts.foreEnd).restPos.z + s * 0.16 * u;
      if (parts.bolt) {
        parts.bolt.position.z = restPose(parts.bolt).restPos.z + s * 0.2 * u;
        parts.bolt.rotation.z = -s * 1.1;
      }
      this.root.rotation.x += s * 0.12;
      this.root.rotation.z += s * 0.15;
      this.root.position.y -= s * 0.02;
    }
    if (t > 0.45 && !this._pumped) {
      this._pumped = true;
      this._ctx.audio.pump();
      this._ejectShell();
      this.kickRot(-1.5, 0, 1);
    }
    if (this._pumpT <= 0) {
      this._pumped = this._needPump = false;
      for (const part of [parts.foreEnd, parts.bolt]) {
        if (part) { part.position.copy(restPose(part).restPos); part.rotation.copy(restPose(part).restRot); }
      }
    }
  }

  /** The flat look's magazine reload (and a Blender gun's without a clip): procedural, `t` the reload's progress. */
  _reloadPose(t: number) {
    const parts = this._model.parts, u = this._model.unit;
    // Roll the gun up toward the eye so the magazine well is on screen, pull the
    // magazine out with the left hand, bring a fresh one up from below and seat it.
    const tilt = easeOut(clamp(t / 0.16, 0, 1)) * (t < 0.84 ? 1 : 1 - easeOut(clamp((t - 0.84) / 0.16, 0, 1)));
    // Muzzle up, underside rolled toward the eye, whole gun lifted: the magazine well is on screen.
    this.root.rotation.x += 0.45 * tilt;
    this.root.rotation.y += 0.12 * tilt;
    this.root.rotation.z -= 0.7 * tilt;
    this.root.position.x -= 0.04 * tilt;
    this.root.position.y += 0.12 * tilt;
    this.root.position.z += 0.05 * tilt;
    // 0 = seated, 1 = out of frame. Out over 0.16..0.42, back in over 0.5..0.76 with a small seat bump.
    const out = easeInOut(clamp((t - 0.16) / 0.26, 0, 1)), back = easeInOut(clamp((t - 0.5) / 0.26, 0, 1));
    const drop = t < 0.5 ? out : 1 - back;
    const seat = t >= 0.76 && t < 0.84 ? Math.sin((t - 0.76) / 0.08 * Math.PI) * 0.015 : 0;
    // Every magazine-fed gun models a magazine; a revolver reloads through `cylinder` below.
    const mag = parts.mag, hand = parts.leftHand, handRest = restPose(hand).restPos;
    if (mag) {
      const rest = restPose(mag);
      mag.position.set(rest.restPos.x, rest.restPos.y + (seat - 0.5 * drop) * u, rest.restPos.z + 0.08 * drop * u);
      mag.rotation.z = rest.restRot.z + 0.55 * drop;
      mag.rotation.x = rest.restRot.x - 0.2 * drop;
      // The hand goes to the magazine, follows it out and back, then returns to the fore-end.
      const grip = easeInOut(clamp((t - 0.04) / 0.12, 0, 1)) - easeInOut(clamp((t - 0.8) / 0.12, 0, 1));
      gripPoint.copy(mag.position); gripPoint.x -= 0.05 * u; gripPoint.y -= 0.09 * u; gripPoint.z += 0.02 * u;
      hand.position.lerpVectors(handRest, gripPoint, grip);
      hand.rotation.z = restPose(hand).restRot.z + 0.6 * grip;
    } else {
      hand.position.copy(handRest);
      hand.position.y -= 0.12 * drop * u;
    }
  }

  _reload(dt: number) {
    this._reloadTime += dt;
    const s = this._stats, parts = this._model.parts;
    const t = this._reloadTime / s.reloadDuration, u = this._model.unit;
    if (s.reloadType === 'shells') {
      const wave = Math.sin(Math.min(1, t) * Math.PI), hand = parts.leftHand;
      if (this._has('shell')) this._want('shell', t);
      else {
        this.root.rotation.z += 0.35 * wave;
        this.root.rotation.x += 0.15 * wave;
        this.root.position.y -= 0.04 * wave;
        hand.position.copy(restPose(hand).restPos);
        hand.position.x += 0.1 * wave * u;
        hand.position.y -= 0.12 * wave * u;
        hand.position.z += 0.55 * wave * u;
      }
      if (this._reloadTime + 1e-12 >= s.reloadDuration) {
        this.mag++;
        this.reserve--;
        this._reloadTime = 0;
        if (this.mag >= this.magSize || this.reserve <= 0) {
          this.reloading = false;
          hand.position.copy(restPose(hand).restPos);
          if (this._needPump) { this._pumpT = s.cycleDuration; this._pumped = false; }
        } else this._ctx.audio.shellCue();
      }
      return;
    }
    if (s.reloadType === 'magazine') {
      const clip = this._reloadEmpty && this._has('reload-empty') ? 'reload-empty' : 'reload';
      if (this._has(clip)) this._want(clip, t);
      else this._reloadPose(t);
      if (t > 0.86 && !this._racked) {
        this._racked = true;
        this.kickRot(-2.5, 0, 0);
        this.kickPos(0, 0, 0.6);
      }
    } else {
      const open = t < 0.25 ? easeOut(t / 0.25) : t > 0.8 ? 1 - easeOut(clamp((t - 0.8) / 0.2, 0, 1)) : 1;
      this.root.rotation.z += 0.9 * open;
      this.root.rotation.x += 0.3 * open;
      this.root.position.x -= 0.05 * open;
      this.root.position.y += 0.02 * open;
      if (parts.cylinder) parts.cylinder.rotation.z = -1.5 * open;
      if (t > 0.3 && !this._racked) {
        this._racked = true;
        this._ctx.audio.shellCue();
        for (let i = 0; i < 6; i++) this._ejectShell(0.7);
      }
    }
    if (this._reloadTime + 1e-12 >= s.reloadDuration) {
      const take = Math.min(this.magSize - this.mag, this.reserve);
      this.mag += take;
      this.reserve -= take;
      this.reloading = false;
      for (const part of [parts.mag, parts.cylinder, parts.leftHand]) {
        if (part) { part.position.copy(restPose(part).restPos); part.rotation.copy(restPose(part).restRot); }
      }
    }
  }
}
