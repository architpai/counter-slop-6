import * as THREE from 'three';
import { abilityOf } from '../abilities';
import { heroOf, type HeroId } from '../heroes';
import { seeThrough } from '../physics';
import { TONE, TONE_HEX } from '../render/palette';
import { makeFigure, type Figure } from '../render/figure';
import { Stride, strideRate } from '../render/stride';
import { STILL } from '../render/operator-motion';
import { clamp, damp, rand, round2 } from '../util';
import type { App } from '../boot';
import type { EnemyRecord } from '../enemies/index';
import type { RemotePlayer } from '../players';

/**
 * The characters' abilities (abilities.ts has their words and cooldowns). One key casts what the player's character can do.
 *
 * Online every machine runs every cast, so all of them see it. Who decides what:
 * - the caster's machine alone hurts: enemies through `enemies.damage` (a co-op client's goes to the host as any hit does),
 *   other players through `hitPlayer`;
 * - the machine that moves the enemies (solo, or the co-op host) holds and drags them, whoever cast it;
 * - each machine holds and drags its own player, if the caster is their opponent.
 * A `Cast` is one ability in progress. What stops shots asks `barrier`, which guns and enemy bolts test.
 */

/** The most one hit of each does to a player (ffa.ts `PVP_CAP`); against enemies they do what the code below says. */
export const ABILITY_PVP: Readonly<Record<string, number>> = {
  'ability:lostking': 22, 'ability:oldstag': 12, 'ability:seasonone': 78, 'ability:dragoon': 8, 'ability:eclipse': 40, 'ability:fallen': 9, 'ability:finalboss': 8, 'ability:handheld': 5,
};
/** What a peer may send: how a cast begins (0), and its second press (1). */
export interface AbilityEvent { a: string; s: number; p: number[]; d: number[] }

const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const ADD = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide } as const;
const light = (color: number, opacity = 1): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color, opacity, ...ADD });
const solid = (color: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color });

/** Where a cast comes from: this player, or another one as this machine sees them. */
interface Caster {
  readonly mine: boolean;
  readonly id: string;
  readonly alive: boolean;
  readonly pos: THREE.Vector3;
  readonly eye: THREE.Vector3;
  readonly forward: THREE.Vector3;
  readonly yaw: number;
  readonly firing: boolean;
  readonly team: number;
}

abstract class Cast {
  t = 0;
  readonly root = new THREE.Group();
  constructor(readonly s: Stage, readonly by: Caster, readonly hero: HeroId) { s.scene.add(this.root); }
  get source(): string { return `ability:${this.hero}`; }
  /** One step; false once it is over. */
  abstract update(dt: number): boolean;
  /** Its second press. */
  again(): void {}
  /** How far along a shot this stops it, or null. */
  barrier(_from: THREE.Vector3, _dir: THREE.Vector3, _max: number): number | null { return null; }
  /** Share of it left, for the meter. */
  left(): number { return 0; }
  protected mesh(geometry: THREE.BufferGeometry, material: THREE.Material, to: THREE.Object3D = this.root): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    to.add(mesh);
    return mesh;
  }
  end(): void {
    this.root.removeFromParent();
    this.root.traverse(node => { if (node instanceof THREE.Mesh && node.geometry.userData.shared !== true) { node.geometry.dispose(); (node.material as THREE.Material).dispose(); } });
  }
}

/** The world as the casts use it. */
class Stage {
  constructor(readonly app: App) {}
  get ctx() { return this.app.ctx; }
  get scene(): THREE.Scene { return this.ctx.scene; }
  get time(): number { return this.app.gs.time; }

  /** Is this caster the opponent of this machine's player? */
  foe(by: Caster): boolean {
    const team = this.ctx.player?.team ?? 0;
    return !by.mine && this.ctx.game.isOnline() && !this.app.coop.active() && (team === 0 || team !== by.team);
  }
  /** Is this machine's player one this caster may harm? */
  harms(by: Caster): boolean {
    const p = this.ctx.player;
    return this.foe(by) && !!p?.alive && p.shieldT <= 0 && !p.executing;
  }
  /** Enemies this machine may push about: none on a co-op client, whose host does it. */
  *movable(center: THREE.Vector3, radius: number): Generator<EnemyRecord> {
    const m = this.ctx.enemies;
    if (!m || m.mirror) return;
    for (const e of m.list) if (e.alive && e.state !== 'spawn' && !e.stats.boss && e.type !== 'turret' && e.center.distanceToSquared(center) < radius * radius) yield e;
  }
  /** Stop an enemy where it stands for `seconds`. */
  hold(e: EnemyRecord, seconds: number): void {
    e.state = 'stunned'; e.age = 0; e.stunDuration = seconds; e.path = null; e.specialT = 0;
    if (e.stats.flying) e.flightPhase = 'stunned';
  }
  /** Hurt everything of the caster's in a ball: enemies `amount`, players their cap. Only on the caster's machine. */
  blast(by: Caster, center: THREE.Vector3, radius: number, amount: number, source: string, hit?: Set<object>, seen = true): number {
    if (!by.mine) return 0;
    const { enemies, game, world, remotes } = this.ctx;
    let n = 0;
    for (const e of [...(enemies?.list ?? [])]) {
      if (!e.alive || hit?.has(e) || e.center.distanceTo(center) > radius + e.body.halfW || (seen && !world.lineOfSight(center, e.center, seeThrough))) continue;
      hit?.add(e); n++;
      enemies!.damage(e, amount, { point: e.center.clone(), dir: v3.subVectors(e.center, center).setY(0.2).normalize().clone(), part: 'torso', source, crit: false });
    }
    for (const r of remotes.values()) {
      if (!r.alive || !game.canHurt(r) || hit?.has(r) || r.center.distanceTo(center) > radius + 0.35 || (seen && !world.lineOfSight(center, r.center, seeThrough))) continue;
      hit?.add(r); n++;
      game.hitPlayer(r, ABILITY_PVP[source] ?? 0, { point: r.center.clone(), dir: v3.subVectors(r.center, center).normalize().clone(), part: 'torso', source, crit: false });
    }
    return n;
  }
  floor(at: THREE.Vector3, drop = 30): number { return this.ctx.world.groundBelow(at.x, at.y + 0.3, at.z, drop); }
  spark(at: THREE.Vector3, tone: number, n: number, speed: number, size = 0.04, life = 0.35): void { this.ctx.effects.strokeBurst(at, tone, n, speed, { life, size }); }
  glow(at: THREE.Vector3, vel: THREE.Vector3, hex: number, size: number, life: number, grow = 1.6, gravity = -3): void {
    this.ctx.effects.particle({ kind: 'drop', pos: at, vel, hex, size, life, gravity, drag: 2.5, grow, shrink: false, glow: true });
  }
}

// ---------------------------------------------------------------- the eleven

/** Two of the King's dead, a step ahead on either side. */
class RoyalGuard extends Cast {
  static readonly TIME = 8;
  readonly #guards: { figure: Figure; pos: THREE.Vector3; vel: THREE.Vector3; yaw: number; hp: number; phase: number; stride: Stride; swing: number; side: number }[] = [];
  constructor(s: Stage, by: Caster) {
    super(s, by, 'lostking');
    for (const side of [-1, 1]) {
      const figure = makeFigure({ kind: 'humanoid', tactical: 'player', hero: 'lostking', color: TONE_HEX[by.team === 1 ? TONE.HOSTILE : TONE.PRIMARY], weapon: 'blade', bodyWidth: 1, limbR: 0.033, hat: 'cap', scale: 0.96 });
      const pos = this.#spot(side, new THREE.Vector3());
      s.scene.add(figure.root); figure.root.position.copy(pos).y -= 1.8; figure.root.rotation.y = by.yaw + Math.PI;
      this.#guards.push({ figure, pos, vel: new THREE.Vector3(), yaw: by.yaw, hp: 160, phase: side, stride: new Stride(), swing: 0.4 + side * 0.2, side });
      s.spark(pos, TONE.ACCENT, 20, 5);
    }
  }
  #spot(side: number, out: THREE.Vector3): THREE.Vector3 {
    const { by, s } = this, sin = Math.sin(by.yaw), cos = Math.cos(by.yaw);
    out.set(by.pos.x - sin * 1.9 + cos * side * 0.85, by.pos.y + 0.6, by.pos.z - cos * 1.9 - sin * side * 0.85);
    const wall = s.ctx.world.raycast(v1.copy(by.pos).setY(by.pos.y + 1), v2.subVectors(out, by.pos).setY(0).normalize(), 2.4, seeThrough);
    if (wall) out.copy(by.pos).addScaledVector(v2, Math.max(0.2, wall.dist - 0.4));
    out.y = s.floor(v1.copy(out).setY(by.pos.y + 0.8), 4);
    return out;
  }
  update(dt: number): boolean {
    this.t += dt;
    const { s, by } = this, gone = this.t > RoyalGuard.TIME || !by.alive;
    for (const g of this.#guards) {
      const { root, parts, rig } = g.figure;
      if (gone || g.hp <= 0) { if (root.visible) { root.visible = false; s.spark(v1.copy(g.pos).setY(g.pos.y + 1), TONE.ACCENT, 26, 6); s.ctx.audio.gib(g.pos); } continue; }
      const goal = this.#spot(g.side, v3), before = v2.copy(g.pos);
      g.pos.x = damp(g.pos.x, goal.x, 9, dt); g.pos.z = damp(g.pos.z, goal.z, 9, dt); g.pos.y = damp(g.pos.y, goal.y, 14, dt);
      g.vel.subVectors(g.pos, before).divideScalar(Math.max(dt, 1e-3)).setY(0).clampLength(0, 9);
      g.yaw = by.yaw; g.swing -= dt;
      const speed = g.vel.length(), foe = this.#near(g.pos);
      if (foe && g.swing <= 0) { g.swing = 0.85; s.ctx.audio.katanaSwing(); s.blast(by, v1.copy(g.pos).setY(g.pos.y + 1), 2.1, 40, this.source); }
      root.position.set(g.pos.x, g.pos.y - Math.max(0, 1 - this.t / 0.45) * 1.8, g.pos.z); root.rotation.y = g.yaw + Math.PI;
      g.phase += dt * strideRate(speed);
      const cut = clamp(1 - (g.swing - 0.45) / 0.4, 0, 1), swinging = g.swing > 0.45;
      g.stride.pose(parts as never, { pos: g.pos, vel: g.vel, halfW: 0.35, height: 1.75, onGround: true }, root.rotation.y, g.phase, dt, s.ctx.world);
      // The blade held across as a wall, or swung.
      parts.upperR!.rotation.set(swinging ? -1.5 : -1.5, 0, swinging ? -1.2 + 2.2 * cut : -0.75); parts.foreR!.rotation.x = swinging ? -0.3 : -1.1; parts.upperL!.rotation.set(-0.9, 0, 0.5); parts.foreL!.rotation.x = -1.2; parts.torso!.rotation.set(0.08, 0, 0);
      if (rig?.worn) rig.motion.update(dt, { ...STILL, still: false, speed, phase: g.phase, carry: 'blade', melee: swinging ? cut : null, swingL: g.stride.swingL, swingR: g.stride.swingR });
    }
    return !gone && this.#guards.some(g => g.hp > 0);
  }
  #near(pos: THREE.Vector3): boolean {
    for (const e of this.s.ctx.enemies?.list ?? []) if (e.alive && !e.stats.flying && e.body.pos.distanceToSquared(pos) < 2.2 ** 2) return true;
    if (this.by.mine) for (const r of this.s.ctx.remotes.values()) if (r.alive && this.s.ctx.game.canHurt(r) && r.body.pos.distanceToSquared(pos) < 2.2 ** 2) return true;
    return false;
  }
  override barrier(from: THREE.Vector3, dir: THREE.Vector3, max: number): number | null {
    // Each is a post 0.45 m round and 1.9 m tall.
    let best: number | null = null;
    for (const g of this.#guards) {
      if (g.hp <= 0) continue;
      const dx = from.x - g.pos.x, dz = from.z - g.pos.z, a = dir.x ** 2 + dir.z ** 2, half = dx * dir.x + dz * dir.z, c = dx * dx + dz * dz - 0.45 ** 2, disc = half * half - a * c;
      if (a < 1e-6 || disc < 0 || c < 0) continue;
      const at = (-half - Math.sqrt(disc)) / a, y = from.y + dir.y * at;
      if (at < 0 || at > (best ?? max) || y < g.pos.y || y > g.pos.y + 1.95) continue;
      best = at; g.hp -= 9;
    }
    return best;
  }
  override left(): number { return 1 - this.t / RoyalGuard.TIME; }
  override end(): void { for (const g of this.#guards) g.figure.dispose(); super.end(); }
}

/** Roots out of the ground in a ring, and nobody in it goes anywhere. */
class RootSnare extends Cast {
  static readonly RADIUS = 5;
  static readonly TIME = 2;
  readonly #at: THREE.Vector3;
  readonly #roots: THREE.Mesh;
  readonly #ring: THREE.Mesh;
  constructor(s: Stage, by: Caster, at: THREE.Vector3) {
    super(s, by, 'oldstag');
    this.#at = at.clone(); this.root.position.copy(at);
    const parts: number[] = [], index: number[] = [];
    for (let i = 0; i < 46; i++) {
      const a = i * 2.4, r = RootSnare.RADIUS * Math.sqrt((i + 0.5) / 46), h = 0.5 + (i * 7 % 5) * 0.28, w = 0.09 + (i % 3) * 0.03, lean = 0.5, x = Math.cos(a) * r, z = Math.sin(a) * r, base = parts.length / 3;
      for (let k = 0; k < 3; k++) { const b = a + k * 2.09; parts.push(x + Math.cos(b) * w, 0, z + Math.sin(b) * w); }
      parts.push(x - Math.cos(a) * lean * h * 0.6, h, z - Math.sin(a) * lean * h * 0.6);
      index.push(base, base + 1, base + 3, base + 1, base + 2, base + 3, base + 2, base, base + 3);
    }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(parts, 3)); geometry.setIndex(index);
    this.#roots = this.mesh(geometry, solid(0x4d3a26)); (this.#roots.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
    this.#ring = this.mesh(new THREE.RingGeometry(RootSnare.RADIUS - 0.22, RootSnare.RADIUS, 48).rotateX(-Math.PI / 2).translate(0, 0.05, 0), light(0x86ff4a, 0.8));
    s.ctx.audio.gib(at); s.ctx.effects.shake += by.mine ? 0.15 : 0.05;
    for (let i = 0; i < 10; i++) s.spark(v1.set(at.x + rand(-4, 4), at.y + 0.2, at.z + rand(-4, 4)), TONE.HEAL, 4, 4);
    s.blast(by, v1.copy(at).setY(at.y + 0.9), RootSnare.RADIUS, 18, this.source, undefined, false);
    for (const e of s.movable(v1, RootSnare.RADIUS)) { s.hold(e, RootSnare.TIME); e.body.vel.set(0, Math.min(0, e.body.vel.y), 0); }
    if (s.harms(by) && s.ctx.player!.body.pos.distanceTo(at) < RootSnare.RADIUS) { s.ctx.player!.rootT = 1.4; s.ctx.player!.detachGrapple(false); s.ctx.hud.tip('ROOTED', 1.2); }
  }
  update(dt: number): boolean {
    this.t += dt;
    const up = clamp(this.t / 0.14, 0, 1) * clamp((RootSnare.TIME - this.t) / 0.4, 0, 1);
    this.#roots.scale.y = Math.max(0.01, up); (this.#ring.material as THREE.MeshBasicMaterial).opacity = 0.8 * up;
    for (const e of this.s.movable(v1.copy(this.#at).setY(this.#at.y + 0.9), RootSnare.RADIUS + 0.4)) if (e.state === 'stunned') { e.body.vel.x = e.body.vel.z = 0; }
    return this.t < RootSnare.TIME;
  }
}

/** Charge, then everything in front of you. The cast itself is the shot; `Charge` below is the wait for it. */
class FinishingMove extends Cast {
  readonly #beam: THREE.Mesh[] = [];
  constructor(s: Stage, by: Caster, from: THREE.Vector3, dir: THREE.Vector3, power: number) {
    super(s, by, 'seasonone');
    const r = 0.45 + power * 1.1, wall = s.ctx.world.raycast(from, dir, 60, seeThrough), length = wall ? wall.dist : 60;
    for (const [k, color] of [[1, 0x2e7bff], [0.72, 0x9fd4ff], [0.4, 0xffffff]] as const) this.#beam.push(this.mesh(new THREE.CylinderGeometry(r * k, r * k * 0.7, length, 18, 1, true).rotateX(Math.PI / 2).translate(0, 0, length / 2), light(color, 0.75)));
    this.root.position.copy(from).addScaledVector(dir, 0.8).y -= 0.25; this.root.lookAt(v1.copy(this.root.position).add(dir));
    s.ctx.audio.explosion(from); s.ctx.effects.shake += by.mine ? 0.9 : 0.35;
    if (wall) { s.ctx.effects.boom(wall.point, 2.6 + power * 2); if (by.mine) s.ctx.game.blastBreakables(wall.point, 3); }
    if (by.mine) {
      s.ctx.input.rumble(1, 0.7, 260);
      const hit = new Set<object>(), amount = 70 + 150 * power;
      for (const e of [...(s.ctx.enemies?.list ?? [])]) if (e.alive && this.#in(from, dir, length, r + e.body.halfW, e.center)) { hit.add(e); s.ctx.enemies!.damage(e, amount, { point: e.center.clone(), dir: dir.clone(), part: 'torso', source: this.source, crit: false }); }
      for (const p of s.ctx.remotes.values()) if (p.alive && s.ctx.game.canHurt(p) && this.#in(from, dir, length, r + 0.35, p.center)) s.ctx.game.hitPlayer(p, 38 + 40 * power, { point: p.center.clone(), dir: dir.clone(), part: 'torso', source: this.source, crit: false });
      s.ctx.player?.knockback(v1.copy(dir).negate().setY(0), 5 + power * 4);
      s.ctx.enemies?.cutProjectiles(v1.copy(from).addScaledVector(dir, 3), 3);
    }
  }
  #in(from: THREE.Vector3, dir: THREE.Vector3, length: number, r: number, at: THREE.Vector3): boolean {
    const along = v2.subVectors(at, from).dot(dir);
    return along > 0 && along < length + r && v2.addScaledVector(dir, -along).lengthSq() < r * r;
  }
  update(dt: number): boolean {
    this.t += dt;
    const k = clamp(1 - this.t / 0.55, 0, 1);
    this.#beam.forEach((mesh, i) => { (mesh.material as THREE.MeshBasicMaterial).opacity = 0.8 * k; mesh.scale.x = mesh.scale.y = (0.4 + 0.6 * k) * (1 + 0.08 * Math.sin(this.t * 60 + i)); });
    return this.t < 0.55;
  }
}

/** The light gathering in his hands, for everyone to run from. */
class Charge extends Cast {
  static readonly FULL = 1.5;
  readonly #ball: THREE.Mesh[];
  constructor(s: Stage, by: Caster) {
    super(s, by, 'seasonone');
    this.#ball = [this.mesh(new THREE.SphereGeometry(1, 14, 10), light(0x2e7bff, 0.5)), this.mesh(new THREE.SphereGeometry(0.6, 12, 8), light(0xdff0ff, 0.9))];
  }
  update(dt: number): boolean {
    this.t += dt;
    const { by, s } = this, k = clamp(this.t / Charge.FULL, 0, 1), at = this.root.position.copy(by.eye).addScaledVector(by.forward, 1.1);
    at.y -= 0.42;
    this.#ball.forEach((mesh, i) => mesh.scale.setScalar((0.06 + 0.3 * k) * (1 + 0.12 * Math.sin(this.t * (30 + i * 14)))));
    if (Math.random() < 0.6) { v1.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(1.4); s.glow(v2.copy(at).add(v1), v1.multiplyScalar(-3.4), 0x6cb6ff, 0.05, 0.35, 0.4, 0); }
    return by.alive && this.t < 6;
  }
  override left(): number { return clamp(this.t / Charge.FULL, 0, 1); }
}

class DragonBreath extends Cast {
  static readonly TIME = 2;
  static readonly RANGE = 8;
  #tick = 0;
  constructor(s: Stage, by: Caster) { super(s, by, 'dragoon'); }
  update(dt: number): boolean {
    this.t += dt; this.#tick -= dt;
    const { s, by } = this, from = v1.copy(by.eye).addScaledVector(by.forward, 0.5).clone();
    from.y -= 0.2;
    for (let i = 0; i < 5; i++) {
      const vel = by.forward.clone().multiplyScalar(rand(13, 19)).add(v2.set(rand(-2.6, 2.6), rand(-1.6, 2.4), rand(-2.6, 2.6)));
      s.glow(from, vel, i % 3 === 0 ? 0xffd23a : i % 3 === 1 ? 0xff7a1a : 0xe83a12, rand(0.12, 0.26), rand(0.32, 0.5), 5.5, -4);
    }
    if (this.#tick <= 0) {
      this.#tick = 0.2;
      s.ctx.effects.shake += by.mine ? 0.03 : 0; s.ctx.audio.fuse(from); s.ctx.enemies?.hazards.clearSmoke(v2.copy(from).addScaledVector(by.forward, 4), 5);
      if (by.mine) {
        for (const { enemy } of s.ctx.enemies?.inArc(from, by.forward, DragonBreath.RANGE, 0.84) ?? []) if (s.ctx.world.lineOfSight(from, enemy.center, seeThrough)) s.ctx.enemies!.damage(enemy, 15, { point: enemy.center.clone(), dir: by.forward.clone(), part: 'torso', source: this.source, crit: false });
        for (const r of s.ctx.game.playersInArc(from, by.forward, DragonBreath.RANGE, 0.84)) s.ctx.game.hitPlayer(r, 8, { point: r.center.clone(), dir: by.forward.clone(), part: 'torso', source: this.source, crit: false });
        for (const prop of s.ctx.game.breakablesInArc(from, by.forward, DragonBreath.RANGE, 0.84)) s.ctx.game.breakHit(prop, 15, prop.pos, by.forward);
      }
    }
    return this.t < DragonBreath.TIME && by.alive;
  }
  override left(): number { return 1 - this.t / DragonBreath.TIME; }
}

/** Shots die on its skin from either side; bodies pass. */
class Sanctuary extends Cast {
  static readonly RADIUS = 4;
  static readonly TIME = 5;
  readonly #at: THREE.Vector3;
  readonly #skin: THREE.Mesh;
  readonly #bands: THREE.Mesh[] = [];
  #flash = 0;
  constructor(s: Stage, by: Caster, at: THREE.Vector3) {
    super(s, by, 'paladin');
    this.#at = at.clone(); this.root.position.copy(at);
    this.#skin = this.mesh(new THREE.SphereGeometry(Sanctuary.RADIUS, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.56), light(0xffe9a8, 0.13));
    for (const [y, tube] of [[0.05, 0.06], [1.9, 0.025], [3.1, 0.02]] as const) this.#bands.push(this.mesh(new THREE.TorusGeometry(Math.sqrt(Sanctuary.RADIUS ** 2 - y * y), tube, 6, 60).rotateX(Math.PI / 2).translate(0, y, 0), light(0xffd66b, 0.9)));
    s.ctx.audio.waveClear(); s.spark(v1.copy(at).setY(at.y + 2), TONE.ACCENT, 30, 8);
  }
  update(dt: number): boolean {
    this.t += dt; this.#flash = Math.max(0, this.#flash - dt * 4);
    const k = clamp(this.t / 0.2, 0, 1) * clamp((Sanctuary.TIME - this.t) / 0.35, 0, 1);
    this.root.scale.setScalar(0.6 + 0.4 * k);
    (this.#skin.material as THREE.MeshBasicMaterial).opacity = (0.11 + 0.03 * Math.sin(this.t * 5) + 0.2 * this.#flash) * k;
    this.#bands.forEach((mesh, i) => { mesh.rotation.y = this.t * (i % 2 ? -0.7 : 0.5); (mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * k; });
    return this.t < Sanctuary.TIME;
  }
  override barrier(from: THREE.Vector3, dir: THREE.Vector3, max: number): number | null {
    // The nearest place the shot meets the sphere above the ground, coming in or going out.
    const o = v1.subVectors(from, this.#at), half = o.dot(dir), disc = half * half - (o.lengthSq() - Sanctuary.RADIUS ** 2);
    if (disc < 0) return null;
    const root = Math.sqrt(disc);
    for (const at of [-half - root, -half + root]) if (at > 0.02 && at < max && from.y + dir.y * at > this.#at.y - 0.3) { this.#flash = 1; return at; }
    return null;
  }
  override left(): number { return 1 - this.t / Sanctuary.TIME; }
}

class Thrusters extends Cast {
  static readonly TIME = 3;
  constructor(s: Stage, by: Caster) { super(s, by, 'markvii'); s.ctx.audio.dash(); if (by.mine) s.ctx.player!.thrustT = Thrusters.TIME; }
  update(dt: number): boolean {
    this.t += dt;
    const { s, by } = this, sin = Math.sin(by.yaw), cos = Math.cos(by.yaw);
    for (const side of [-1, 1]) { v1.set(by.pos.x + sin * 0.3 + cos * side * 0.22, by.pos.y + 1.15, by.pos.z + cos * 0.3 - sin * side * 0.22); s.glow(v1, v2.set(rand(-0.6, 0.6), -7, rand(-0.6, 0.6)), Math.random() < 0.5 ? 0x7fd4ff : 0xffffff, 0.09, 0.22, 2.4, 0); }
    if (this.t * 6 % 1 < dt * 6) s.ctx.audio.nearbyStep(s.ctx.world, by.pos, s.ctx.camera.position, 0.2);
    if (!by.mine) return this.t < Thrusters.TIME && by.alive;
    const p = s.ctx.player!;
    if (!by.alive || this.t >= Thrusters.TIME) { p.thrustT = 0; return false; }
    return p.thrustT > 0;
  }
  override left(): number { return 1 - this.t / Thrusters.TIME; }
}

/** Thrown, it flies until it meets something or has gone far enough; then it opens. */
class BlackHole extends Cast {
  static readonly PULL = 2.5;
  static readonly RADIUS = 7.5;
  readonly #pos: THREE.Vector3;
  readonly #vel: THREE.Vector3;
  readonly #disc: THREE.Mesh[] = [];
  #open = -1;
  constructor(s: Stage, by: Caster, from: THREE.Vector3, dir: THREE.Vector3) {
    super(s, by, 'eclipse');
    this.#pos = from.clone().addScaledVector(dir, 0.7); this.#vel = dir.clone().multiplyScalar(21); this.root.position.copy(this.#pos);
    this.mesh(new THREE.SphereGeometry(0.62, 20, 14), solid(0x05040a));
    for (const [r, tube, color] of [[0.92, 0.05, 0xffd36b], [1.25, 0.03, 0x9b5cff], [1.6, 0.018, 0x9b5cff]] as const) this.#disc.push(this.mesh(new THREE.TorusGeometry(r, tube, 6, 40), light(color, 0.95)));
    s.ctx.audio.grappleFire();
  }
  update(dt: number): boolean {
    this.t += dt;
    const { s, by } = this, pos = this.#pos;
    if (this.#open < 0) {
      const step = this.#vel.length() * dt, wall = s.ctx.world.raycast(pos, v1.copy(this.#vel).normalize(), step + 0.6, seeThrough);
      if (wall) pos.copy(wall.point).addScaledVector(wall.normal, 0.9); else pos.addScaledVector(this.#vel, dt);
      this.#vel.y -= 5 * dt;
      const meets = [...(s.ctx.enemies?.list ?? [])].some(e => e.alive && e.center.distanceToSquared(pos) < 2);
      if (wall || meets || this.t > 0.95) { this.#open = 0; const low = s.floor(pos, 6); if (pos.y - low < 1.2) pos.y = low + 1.2; s.ctx.audio.bossRoar(pos); }
    } else {
      this.#open += dt;
      const R = BlackHole.RADIUS;
      for (const e of s.movable(pos, R)) {
        const d = v1.subVectors(pos, e.center), away = d.length();
        s.hold(e, 0.3);
        // Towards a speed that falls off as they arrive, so they gather in it and do not swing through.
        const speed = Math.min(12, away * 5) / Math.max(away, 0.01), v = e.body.vel;
        v.set(damp(v.x, d.x * speed, 7, dt), damp(v.y, d.y * speed + 0.4, 7, dt), damp(v.z, d.z * speed, 7, dt));
        e.body.onGround = false;
      }
      const p = s.ctx.player;
      if (p) {
        if (s.harms(by)) { const d = v1.subVectors(pos, p.center), away = d.length(); if (away < R && away > 0.6) { p.body.vel.addScaledVector(d.normalize(), 34 * (1 - away / R * 0.5) * dt); if (d.y > 0.2) p.body.onGround = false; } }
        for (const n of p.nades) { const d = v1.subVectors(pos, n.pos); if (d.lengthSq() < R * R) { n.rest = false; n.vel.addScaledVector(d.normalize(), 60 * dt).clampLength(0, 14); } }
      }
      if (Math.random() < 0.9) { v1.set(rand(-1, 1), rand(-0.7, 0.7), rand(-1, 1)).normalize(); v2.copy(pos).addScaledVector(v1, rand(3, R)); s.glow(v2, v1.multiplyScalar(-9), Math.random() < 0.5 ? 0x9b5cff : 0xffd36b, 0.06, 0.45, 0.5, 0); }
      if (this.#open > BlackHole.PULL) {
        s.ctx.effects.boom(pos, 4.5); s.ctx.audio.explosion(pos); s.blast(by, pos, 4.6, 95, this.source, undefined, false);
        if (by.mine) s.ctx.game.blastBreakables(pos, 4.5);
        return false;
      }
    }
    const grow = this.#open < 0 ? 0.55 : clamp(0.55 + this.#open * 3, 0.55, 1.25) * (this.#open > BlackHole.PULL - 0.25 ? Math.max(0.1, (BlackHole.PULL - this.#open) / 0.25) : 1);
    this.root.position.copy(pos); this.root.scale.setScalar(grow);
    this.#disc.forEach((mesh, i) => mesh.rotation.set(1.25 + i * 0.2 + Math.sin(this.t * 1.3 + i) * 0.2, this.t * (2.4 - i * 0.6), 0));
    return true;
  }
  override left(): number { return this.#open < 0 ? 1 : 1 - this.#open / BlackHole.PULL; }
}

class FeatherStorm extends Cast {
  static readonly STAY = 4;
  readonly #feathers: { pos: THREE.Vector3; dir: THREE.Vector3; gone: number; stuck: boolean; mesh: THREE.Mesh; hit: Set<object>; back: boolean }[] = [];
  #calling = false;
  constructor(s: Stage, by: Caster, from: THREE.Vector3, dir: THREE.Vector3) {
    super(s, by, 'fallen');
    const flat = Math.atan2(dir.x, dir.z), shape = new THREE.Shape([[0, 0.42], [0.09, 0.12], [0.05, -0.3], [0, -0.42], [-0.05, -0.3], [-0.09, 0.12]].map(([x, y]) => new THREE.Vector2(x, y)));
    for (let i = 0; i < 12; i++) {
      const a = flat + (i - 5.5) * 0.105, to = new THREE.Vector3(Math.sin(a), dir.y + (i % 2 ? 0.03 : -0.02), Math.cos(a)).normalize();
      const mesh = this.mesh(new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: i % 3 ? 0x17141f : 0xdfe6ff, side: THREE.DoubleSide }));
      this.#feathers.push({ pos: from.clone().addScaledVector(to, 0.8), dir: to, gone: 0, stuck: false, mesh, hit: new Set(), back: false });
    }
    s.ctx.audio.katanaSwing();
  }
  override again(): void { if (!this.#calling && this.t > 0.25) { this.#calling = true; this.s.ctx.audio.dash(); for (const f of this.#feathers) { f.back = true; f.hit.clear(); } } }
  update(dt: number): boolean {
    this.t += dt;
    const { s, by } = this;
    if (this.t > FeatherStorm.STAY || !by.alive) this.again();
    let out = 0;
    for (const f of this.#feathers) {
      if (!f.mesh.visible) continue;
      out++;
      let moving = true;
      if (f.back) { f.dir.subVectors(v1.copy(by.eye).setY(by.eye.y - 0.4), f.pos); const d = f.dir.length(); if (d < 0.9) { f.mesh.visible = false; continue; } f.dir.divideScalar(d); }
      else if (f.stuck || f.gone > 15) moving = false;
      if (moving) {
        let step = (f.back ? 34 : 27) * dt;
        const wall = f.back ? null : s.ctx.world.raycast(f.pos, f.dir, step + 0.1, seeThrough);
        if (wall) { step = Math.max(0, wall.dist - 0.06); f.stuck = true; }
        this.#cut(f, step); f.pos.addScaledVector(f.dir, step); f.gone += step;
      }
      f.mesh.position.copy(f.pos); f.mesh.lookAt(v1.copy(f.pos).add(f.dir)); f.mesh.rotateZ(f.gone * 1.6);
    }
    return out > 0;
  }
  #cut(f: { pos: THREE.Vector3; dir: THREE.Vector3; hit: Set<object>; back: boolean }, step: number): void {
    if (!this.by.mine) return;
    const { ctx } = this.s, near = (at: THREE.Vector3, r: number): boolean => { const along = clamp(v2.subVectors(at, f.pos).dot(f.dir), 0, step); return v2.copy(f.pos).addScaledVector(f.dir, along).distanceTo(at) < r; };
    for (const e of [...(ctx.enemies?.list ?? [])]) if (e.alive && !f.hit.has(e) && near(e.center, 0.75 + e.body.halfW)) { f.hit.add(e); ctx.enemies!.damage(e, f.back ? 26 : 16, { point: e.center.clone(), dir: f.dir.clone(), part: 'torso', source: this.source, crit: false }); }
    for (const r of ctx.remotes.values()) if (r.alive && ctx.game.canHurt(r) && !f.hit.has(r) && near(r.center, 0.85)) { f.hit.add(r); ctx.game.hitPlayer(r, f.back ? 9 : 6, { point: r.center.clone(), dir: f.dir.clone(), part: 'torso', source: this.source, crit: false }); }
  }
  override left(): number { return this.#calling ? 0 : 1 - this.t / FeatherStorm.STAY; }
}

class BossArena extends Cast {
  static readonly RADIUS = 7;
  static readonly TIME = 6;
  readonly #at: THREE.Vector3;
  readonly #wall: THREE.Mesh[] = [];
  readonly #inside = new Set<object>();
  #tick = 0;
  constructor(s: Stage, by: Caster, at: THREE.Vector3) {
    super(s, by, 'finalboss');
    this.#at = at.clone(); this.root.position.copy(at);
    for (const [r, h, color, o] of [[7.1, 2.7, 0xe8400f, 0.5], [6.95, 1.9, 0xff8a1f, 0.55], [6.8, 1, 0xffd23a, 0.6]] as const) {
      // Its top edge licks up and down.
      const geometry = new THREE.CylinderGeometry(r, r, h, 64, 1, true).translate(0, h / 2, 0), p = geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.5) p.setY(i, h * (0.72 + 0.28 * Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 11 + r * 9)));
      this.#wall.push(this.mesh(geometry, light(color, o)));
    }
    this.#wall.push(this.mesh(new THREE.RingGeometry(BossArena.RADIUS - 0.4, BossArena.RADIUS + 0.2, 64).rotateX(-Math.PI / 2).translate(0, 0.04, 0), light(0xff6a1a, 0.7)));
    const p = s.ctx.player;
    if (p && Math.hypot(p.body.pos.x - at.x, p.body.pos.z - at.z) < BossArena.RADIUS && Math.abs(p.body.pos.y - at.y) < 4) this.#inside.add(p);
    for (const e of s.ctx.enemies?.list ?? []) if (e.alive && Math.hypot(e.body.pos.x - at.x, e.body.pos.z - at.z) < BossArena.RADIUS) this.#inside.add(e);
    s.ctx.audio.bossRoar(at); s.ctx.effects.shake += 0.4;
  }
  update(dt: number): boolean {
    this.t += dt; this.#tick -= dt;
    const { s, by } = this, R = BossArena.RADIUS, at = this.#at, k = clamp(this.t / 0.3, 0, 1) * clamp((BossArena.TIME - this.t) / 0.4, 0, 1);
    this.#wall.forEach((mesh, i) => { mesh.rotation.y = this.t * (i % 2 ? -0.8 : 0.6) + i; mesh.scale.y = Math.max(0.02, k * (1 + 0.1 * Math.sin(this.t * 13 + i * 2))); });
    for (let i = 0; i < 3; i++) { const a = rand(0, 6.283); s.glow(v1.set(at.x + Math.cos(a) * R, at.y + 0.2, at.z + Math.sin(a) * R), v2.set(0, rand(2, 5), 0), Math.random() < 0.5 ? 0xff8a1f : 0xffd23a, rand(0.08, 0.18), 0.5, 2, -4); }
    const burn = this.#tick <= 0;
    if (burn) this.#tick = 0.35;
    const keep = (who: object, body: { pos: THREE.Vector3; vel: THREE.Vector3; halfW: number }, inside: boolean): boolean => {
      const dx = body.pos.x - at.x, dz = body.pos.z - at.z, d = Math.hypot(dx, dz) || 1e-3, edge = inside ? R - 0.35 - body.halfW : R + 0.35 + body.halfW;
      // Someone gone from it (dead and back at a base, through a rift, back at their coin) is out of it: never pulled in.
      if (inside && d > R + 2.5) { this.#inside.delete(who); return false; }
      if (Math.abs(body.pos.y - at.y) > 3.4 || (inside ? d < edge : d > edge || d < R - 1.6)) return false;
      const x = at.x + dx / d * edge, z = at.z + dz / d * edge, out = (body.vel.x * dx + body.vel.z * dz) / d;
      body.pos.x = x; body.pos.z = z;
      if (inside ? out > 0 : out < 0) { body.vel.x -= dx / d * out * 1.4; body.vel.z -= dz / d * out * 1.4; }
      return true;
    };
    const m = s.ctx.enemies;
    if (m) for (const e of [...m.list]) {
      if (!e.alive || e.stats.flying || e.state === 'spawn') continue;
      const inside = this.#inside.has(e), touched = m.mirror ? Math.abs(Math.hypot(e.body.pos.x - at.x, e.body.pos.z - at.z) - R) < 0.9 && Math.abs(e.body.pos.y - at.y) < 3 : keep(e, e.body, inside);
      if (touched && burn && by.mine) m.damage(e, 14, { point: e.center.clone(), dir: UP.clone(), part: 'torso', source: this.source, crit: false });
    }
    const p = s.ctx.player;
    if (p?.alive && !p.executing) { const touched = keep(p, p.body, this.#inside.has(p)); if (touched && burn && s.harms(by)) { p.lastHitBy = by.id; p.lastHit = { from: at.clone(), crit: false, amount: 8, src: this.source }; p.takeDamage(8, at); } }
    return this.t < BossArena.TIME;
  }
  override left(): number { return 1 - this.t / BossArena.TIME; }
}

class Continue extends Cast {
  static readonly TIME = 8;
  readonly #at: THREE.Vector3;
  readonly #hp: number;
  readonly #yaw: number;
  readonly #coin: THREE.Mesh;
  #used = false;
  constructor(s: Stage, by: Caster) {
    super(s, by, 'insertcoin');
    this.#at = by.pos.clone(); this.#yaw = by.yaw; this.#hp = by.mine ? s.ctx.player!.hp : 0; this.root.position.copy(by.pos);
    this.#coin = this.mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.07, 22).rotateX(Math.PI / 2).translate(0, 1.1, 0), new THREE.MeshBasicMaterial({ color: 0xffcf3a }));
    this.mesh(new THREE.RingGeometry(0.62, 0.72, 32).rotateX(-Math.PI / 2).translate(0, 0.04, 0), light(0xffcf3a, 0.9)); this.mesh(new THREE.CylinderGeometry(0.05, 0.6, 2.4, 20, 1, true).translate(0, 1.2, 0), light(0xffcf3a, 0.14));
    s.ctx.audio.pickup();
  }
  override again(): void {
    if (this.#used || this.t < 0.2) return;
    this.#used = true;
    const { s, by } = this;
    s.spark(v1.copy(by.pos).setY(by.pos.y + 1), TONE.ACCENT, 26, 7); s.spark(v1.copy(this.#at).setY(this.#at.y + 1), TONE.ACCENT, 26, 7); s.ctx.audio.pickup();
    if (!by.mine) return;
    const p = s.ctx.player!;
    p.detachGrapple(false); p.body.pos.copy(this.#at); p.body.vel.set(0, 0, 0); p.yaw = this.#yaw; p.hp = Math.max(p.hp, Math.min(this.#hp, p.maxHp)); p.kickFov(8); s.ctx.hud.tip('CONTINUED', 1);
  }
  update(dt: number): boolean { this.t += dt; this.#coin.rotation.y = this.t * 4; this.#coin.position.y = Math.sin(this.t * 3) * 0.08; return !this.#used && this.t < Continue.TIME && this.by.alive; }
  override left(): number { return 1 - this.t / Continue.TIME; }
}

class PocketPet extends Cast {
  static readonly TIME = 10;
  #shot = 0;
  constructor(s: Stage, by: Caster) {
    super(s, by, 'handheld');
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number, glow = false): void => { this.mesh(new THREE.BoxGeometry(w, h, d).translate(x, y, z), glow ? light(color) : solid(color)); };
    box(0.3, 0.24, 0.2, 0, 0, 0, 0xd9d6e2); box(0.22, 0.14, 0.02, 0, 0.01, 0.11, 0x14161f); for (const x of [-0.05, 0.05]) box(0.025, 0.06, 0.02, x, 0.015, 0.122, 0x9ff3ff, true);
    for (const x of [-0.21, 0.21]) box(0.1, 0.03, 0.14, x, 0.04, 0, 0x7a64b8); for (const x of [-0.08, 0.08]) { box(0.015, 0.12, 0.015, x, 0.17, 0, 0x5a4d86); box(0.04, 0.04, 0.04, x, 0.25, 0, 0x9ff3ff, true); }
    this.root.position.copy(by.eye); s.ctx.audio.pickup();
  }
  update(dt: number): boolean {
    this.t += dt; this.#shot -= dt;
    const { s, by } = this, sin = Math.sin(by.yaw), cos = Math.cos(by.yaw), at = this.root.position;
    // At the shoulder, on the side away from the gun.
    at.x = damp(at.x, by.pos.x - cos * 0.75 - sin * 0.5, 9, dt); at.z = damp(at.z, by.pos.z + sin * 0.75 - cos * 0.5, 9, dt); at.y = damp(at.y, by.eye.y + 0.32 + Math.sin(this.t * 4) * 0.07, 9, dt);
    this.root.rotation.set(0, by.yaw + Math.PI, Math.sin(this.t * 3) * 0.12);
    if (by.firing && this.#shot <= 0) {
      this.#shot = 0.16;
      let to: THREE.Vector3 | null = null;
      const { enemies, game, world } = s.ctx, foe = enemies?.nearestVisible(by.eye, by.forward, 0.93, 45) ?? null;
      const mate = by.mine ? game.playersInArc(by.eye, by.forward, 40, 0.95).find(r => world.lineOfSight(at, r.center, seeThrough)) ?? null : null;
      if (foe && world.lineOfSight(at, foe.center, seeThrough)) { to = foe.center.clone(); if (by.mine) enemies!.damage(foe, 9, { point: to.clone(), dir: v1.subVectors(to, at).normalize().clone(), part: 'torso', source: this.source, crit: false }); }
      else if (mate) { to = mate.center.clone(); game.hitPlayer(mate as RemotePlayer, 5, { point: to.clone(), dir: v1.subVectors(to, at).normalize().clone(), part: 'torso', source: this.source, crit: false }); }
      if (to) { s.ctx.effects.tracer(at, to, TONE.PRIMARY, 0.016, 0.07); s.ctx.audio.ricochet(at); }
    }
    return this.t < PocketPet.TIME && by.alive;
  }
  override left(): number { return 1 - this.t / PocketPet.TIME; }
}

// ---------------------------------------------------------------- casting

export interface AbilitiesApi {
  /** Every live frame, after the player has moved. */
  update(dt: number): void;
  /** Where a shot from `from` along `dir` meets something that stops shots, within `max`. `own`: this player's shot, which passes the guards of their side. */
  barrier(from: THREE.Vector3, dir: THREE.Vector3, max: number, own?: boolean): number | null;
  /** Another player's cast, checked against who they are. */
  receive(from: string, event: AbilityEvent): void;
  /** The character changed: the new one starts on its cooldown, so changing is no way round it. */
  changed(): void;
  reset(): void;
  /** For the HUD and checks. */
  readonly state: { hero: HeroId | null; ready: number; active: boolean };
}

const AIM_RANGE = 24;

export function createAbilities(app: App): AbilitiesApi {
  const { ctx } = app, stage = new Stage(app), casts: Cast[] = [];
  let cooldown = 0, own: Cast | null = null;
  /** When each peer may next begin a cast. */
  const next = new Map<string, { hero: HeroId; at: number }>();
  const clock = (): number => performance.now() / 1000;

  const me: Caster = {
    mine: true,
    get id() { return ctx.net.id ?? ''; }, get alive() { return !!ctx.player?.alive; }, get pos() { return ctx.player!.body.pos; }, get eye() { return ctx.player!.eye; },
    get forward() { return ctx.player!.forward; }, get yaw() { return ctx.player!.yaw; }, get firing() { return !!ctx.player?.firing; }, get team() { return ctx.player?.team ?? 0; },
  };
  const peer = (r: RemotePlayer): Caster => ({
    mine: false, id: r.id,
    get alive() { return r.alive && ctx.remotes.get(r.id) === r; }, get pos() { return r.body.pos; }, get eye() { return r.eye; }, get forward() { return r.forward; },
    get yaw() { return r._yaw; }, get firing() { return r.firing; }, get team() { return r.team; },
  });

  /** The ground the player looks at, within reach. */
  function aimed(out: THREE.Vector3): THREE.Vector3 {
    const hit = ctx.world.raycast(me.eye, me.forward, AIM_RANGE, seeThrough);
    out.copy(me.eye).addScaledVector(me.forward, hit ? Math.max(0, hit.dist - 0.1) : AIM_RANGE);
    out.y = ctx.world.groundBelow(out.x, out.y + 0.2, out.z, 40) + 0.02;
    return out;
  }
  function make(hero: HeroId, by: Caster, at: THREE.Vector3, dir: THREE.Vector3, power: number): Cast {
    switch (hero) {
      case 'lostking': return new RoyalGuard(stage, by);
      case 'oldstag': return new RootSnare(stage, by, at);
      case 'seasonone': return power < 0 ? new Charge(stage, by) : new FinishingMove(stage, by, at, dir, power);
      case 'dragoon': return new DragonBreath(stage, by);
      case 'paladin': return new Sanctuary(stage, by, at);
      case 'markvii': return new Thrusters(stage, by);
      case 'eclipse': return new BlackHole(stage, by, at, dir);
      case 'fallen': return new FeatherStorm(stage, by, at, dir);
      case 'finalboss': return new BossArena(stage, by, at);
      case 'insertcoin': return new Continue(stage, by);
      case 'handheld': return new PocketPet(stage, by);
    }
  }
  const tell = (hero: HeroId, stageNo: number, p: THREE.Vector3, d: THREE.Vector3): void => {
    if (ctx.net.active) ctx.net.broadcast('abil', { a: hero, s: stageNo, p: p.toArray().map(round2), d: d.toArray().map(round2) } satisfies AbilityEvent);
  };
  function drop(cast: Cast): void {
    const at = casts.indexOf(cast);
    if (at >= 0) casts.splice(at, 1);
    cast.end();
  }

  function begin(hero: HeroId): void {
    const at = new THREE.Vector3(), dir = me.forward.clone();
    if (hero === 'oldstag') aimed(at);
    else if (hero === 'paladin' || hero === 'finalboss') { at.copy(me.pos); at.y = ctx.world.groundBelow(at.x, at.y + 0.2, at.z, 20) + 0.02; }
    else if (hero === 'eclipse' || hero === 'fallen') at.copy(me.eye);
    else at.copy(me.pos);
    own = make(hero, me, at, dir, -1);
    casts.push(own);
    tell(hero, 0, at, dir);
    ctx.input.rumble(0.3, 0.5, 90);
  }

  function control(dt: number): void {
    const p = ctx.player, hero = app.settings.hero, info = abilityOf(hero);
    if (!p || !hero || !info) return;
    const may = p.alive && !p.executing && !p.dashLock && app.gs.state === 'play' && !app.gs.menu;
    if (own instanceof Charge) {
      p.rootT = Math.max(p.rootT, 0.05);
      if (!may || !ctx.input.down('ability')) {
        const power = own.left(), full = own.t > 0.18 && may;
        drop(own); own = null;
        if (full) {
          const from = me.eye.clone(), dir = me.forward.clone();
          own = make('seasonone', me, from, dir, power); casts.push(own);
          tell('seasonone', 1 + Math.round(power * 8), from, dir);
          cooldown = info.cooldown;
        } else cooldown = 2;
      }
      return;
    }
    if (own) {
      if (may && ctx.input.pressed('ability') && (own instanceof FeatherStorm || own instanceof Continue)) { own.again(); tell(hero, 1, me.pos, me.forward); }
      return;
    }
    cooldown = Math.max(0, cooldown - dt);
    if (may && ctx.input.pressed('ability')) { if (cooldown <= 0) begin(hero); else ctx.audio.empty(); }
  }

  return {
    update(dt) {
      control(dt);
      for (let i = casts.length - 1; i >= 0; i--) {
        const cast = casts[i]!;
        if (cast.update(dt)) continue;
        casts.splice(i, 1);
        cast.end();
        if (cast === own) { own = null; if (cooldown <= 0) cooldown = abilityOf(app.settings.hero)?.cooldown ?? 0; }
      }
    },
    barrier(from, dir, max, own = false) {
      let best: number | null = null;
      for (const cast of casts) { if (own && cast instanceof RoyalGuard && !stage.foe(cast.by)) continue; const at = cast.barrier(from, dir, best ?? max); if (at !== null) best = at; }
      return best;
    },
    receive(from, event) {
      const r = ctx.remotes.get(from), hero = heroOf(event.a)?.id;
      if (!r?.alive || !hero || r.hero !== hero) return;
      const at = new THREE.Vector3().fromArray(event.p), dir = new THREE.Vector3().fromArray(event.d);
      if (at.distanceTo(r.body.pos) > AIM_RANGE + 12 || Math.abs(dir.length() - 1) > 0.05) return;
      dir.normalize();
      const running = casts.find(c => c.by.id === from && c.hero === hero);
      if (event.s > 0) {
        if (!running) return;
        if (hero === 'seasonone') { drop(running); casts.push(make(hero, running.by, at, dir, clamp((event.s - 1) / 8, 0, 1))); }
        else running.again();
        return;
      }
      const last = next.get(from);
      if (running || (last && last.hero === hero && clock() < last.at)) return;
      next.set(from, { hero, at: clock() + abilityOf(hero)!.cooldown * 0.8 });
      casts.push(make(hero, peer(r), at, dir, -1));
    },
    changed() {
      if (own) { drop(own); own = null; }
      const p = ctx.player;
      if (p) p.thrustT = p.rootT = 0;
      cooldown = ['play', 'dying', 'pause'].includes(app.gs.state) ? abilityOf(app.settings.hero)?.cooldown ?? 0 : 0;
    },
    reset() {
      for (const cast of casts.splice(0)) cast.end();
      own = null; cooldown = 0; next.clear();
      const p = ctx.player;
      if (p) p.thrustT = p.rootT = 0;
    },
    get state() {
      const hero = app.settings.hero, info = abilityOf(hero);
      return { hero, active: !!own, ready: own ? own.left() : info ? 1 - cooldown / info.cooldown : 0 };
    },
  };
}
