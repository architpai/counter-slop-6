import { BoxGeometry, Color, DynamicDrawUsage, InstancedMesh, Object3D, Vector3 } from 'three';
import { clamp, alignSegment } from '../util';
import { seeThrough } from '../physics';
import { TONE } from '../render/index';
import { boltColor, boltMaterial } from '../render/fx';
import type { Scene } from 'three';
import type { Projectile, Target } from '../types';
import type { EnemyManager, EnemyRecord } from './index';

/** The runtime projectile: the replicated record plus the enemy that fired it. */
export interface ProjectileRecord extends Projectile {
  owner: EnemyRecord | null;
}

const MAX = 240;
/**
 * The bolts' drawn width over their `thickness` (V5): a third thinner than
 * before, now that they glow. Hit tests use their own radii, not this.
 */
const BOLT_WIDTH = 0.65;
/**
 * One unit box for every bolt and aiming laser, stretched along its segment
 * (each projectile used to make its own and never free it; each sniper's and
 * the aimbot's laser did too, until the soak test found them).
 */
export const SEGMENT_BOX = new BoxGeometry(1, 1, 1);
SEGMENT_BOX.userData.shared = true;
/**
 * Every bolt in flight is an instance of one mesh per scene (V19): one draw,
 * and nothing made per shot. Laid out once a frame, at the end of the update
 * (`drawBolts`): the enemies fire before it and every hit and deflection
 * comes inside it, and a replicated bolt shows from the next frame's.
 */
const boltMeshes = new WeakMap<Scene, InstancedMesh>();
const place = new Object3D(), tint = new Color();
const half = new Vector3(), a = new Vector3(), b = new Vector3(), seg = new Vector3(), sample = new Vector3();
const closest = new Vector3(), dir = new Vector3(), away = new Vector3();
// `hitsTarget` needs a scratch of its own: `segmentHits` writes through `sample`,
// so passing `sample` in as `point` would alias the value being measured.
const feet = new Vector3();

function boltsIn(scene: Scene): InstancedMesh {
  let mesh = boltMeshes.get(scene);
  if (!mesh) {
    mesh = new InstancedMesh(SEGMENT_BOX, boltMaterial(), MAX);
    mesh.name = 'projectiles';
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.setColorAt(0, tint.setRGB(1, 1, 1));
    mesh.instanceColor!.setUsage(DynamicDrawUsage);
    boltMeshes.set(scene, mesh);
  }
  if (mesh.parent !== scene) scene.add(mesh);
  return mesh;
}

/** Lay every bolt in flight out as an instance: a segment along its velocity, in its tone. */
function drawBolts(m: EnemyManager): void {
  const mesh = boltsIn(m.ctx.scene);
  let n = 0;
  for (const p of m.projectiles) {
    const speed = p.vel.length();
    if (speed < 1e-5) continue;
    const len = p.blast ? p.thickness : clamp(speed * 0.02, 0.35, 0.9);
    half.copy(p.vel).multiplyScalar(len / speed / 2);
    alignSegment(place, a.subVectors(p.pos, half), b.addVectors(p.pos, half), p.thickness * BOLT_WIDTH);
    if (!place.visible) continue;
    place.updateMatrix();
    mesh.setMatrixAt(n, place.matrix);
    mesh.setColorAt(n++, boltColor(p.tone, tint));
  }
  mesh.count = n;
  mesh.visible = n > 0;
  mesh.instanceMatrix.clearUpdateRanges();
  mesh.instanceMatrix.addUpdateRange(0, 16 * n);
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor!.clearUpdateRanges();
  mesh.instanceColor!.addUpdateRange(0, 3 * n);
  mesh.instanceColor!.needsUpdate = true;
}

export function spawnProjectile(m: EnemyManager, pos: Vector3, direction: Vector3, speed: number, damage: number,
  owner: EnemyRecord | null, tone: number, thickness: number, blast: boolean, id?: number): ProjectileRecord {
  if (m.projectiles.length >= MAX) removeProjectile(m, 0);
  const p: ProjectileRecord = {
    id: id ?? m.ids++, pos: pos.clone(), prev: pos.clone(), vel: direction.clone().normalize().multiplyScalar(speed),
    damage, owner, life: 4, deflected: false, tone, thickness, origin: pos.clone(), blast,
  };
  if (owner) owner.shots++;
  m.projectiles.push(p);
  if (id == null) m.onFire?.(p);
  return p;
}

export function removeProjectile(m: EnemyManager, index: number): void {
  m.projectiles.splice(index, 1);
}

/** Every bolt gone at once (a match's end or reset), off the screen now: no update may follow under the menu. */
export function clearProjectiles(m: EnemyManager): void {
  m.projectiles.length = 0;
  const mesh = boltMeshes.get(m.ctx.scene);
  if (mesh) {
    mesh.count = 0;
    mesh.visible = false;
  }
}

// Closest point on segment prev->pos to `point`, distance compared against r.
function segmentHits(p: ProjectileRecord, point: Vector3, r: number): boolean {
  seg.subVectors(p.pos, p.prev);
  const l2 = seg.lengthSq();
  const t = l2 > 0 ? clamp(sample.subVectors(point, p.prev).dot(seg) / l2, 0, 1) : 0;
  return closest.copy(p.prev).addScaledVector(seg, t).distanceTo(point) <= r;
}

function hitsTarget(p: ProjectileRecord, t: Target, r: number): boolean {
  return segmentHits(p, t.center, r) || segmentHits(p, t.eye, r)
    || segmentHits(p, feet.set(t.center.x, t.center.y - 0.55, t.center.z), r - 0.05);
}

export function burst(m: EnemyManager, p: ProjectileRecord, point: Vector3): void {
  const { effects, audio, player } = m.ctx;
  effects.explosion(point, 2.5, TONE.DARK);
  audio.explosion(point);
  if (player?.alive) {
    const d = player.center.distanceTo(point);
    if (d < 3.5) {
      player.takeDamage(p.damage * (1 - d / 3.5), point);
      player.knockback(away.subVectors(player.center, point).normalize(), 6);
    }
  }
  if (!m.mirror) m.blastEnemies(point, 3.5, 1.5 * p.damage, p.owner);
}

export function deflect(m: EnemyManager, p: ProjectileRecord, perfect: boolean): void {
  // Only the local player deflects, so `ctx.player` is set on every live path;
  // the guards below are there for the type.
  const player = m.ctx.player;
  p.deflected = true; p.tone = TONE.PRIMARY; p.damage *= perfect ? 3.5 : 2.2; p.life = 3;
  let target: EnemyRecord | null = perfect && p.owner?.alive ? p.owner : null;
  if (!target && player) target = m.nearestVisible(player.eye, player.forward, Math.cos(0.7), 70) || (p.owner?.alive ? p.owner : null);
  const speed = p.vel.length() * 1.6;
  if (target) dir.subVectors(target.center, p.pos).normalize(); else if (player) dir.copy(player.forward);
  p.vel.copy(dir).multiplyScalar(speed);
  m.ctx.effects.sparks(p.pos, dir, TONE.ACCENT, 10, 9);
  m.ctx.effects.strokeBurst(p.pos, TONE.PRIMARY, 8, 4, { life: 0.2 });
}

/** Remove every enemy bolt (not a blast, not one already returned) within `radius` of `pos`. */
export function cutProjectiles(m: EnemyManager, pos: Vector3, radius: number): number {
  let n = 0;
  for (let i = m.projectiles.length - 1; i >= 0; i--) {
    const p = m.projectiles[i];
    if (!p || p.deflected || p.blast || p.pos.distanceToSquared(pos) > radius * radius) continue;
    dir.copy(p.vel).normalize().negate();
    m.ctx.effects.sparks(p.pos, dir, TONE.ACCENT, 6, 6);
    removeProjectile(m, i);
    n++;
  }
  return n;
}

export function deflectArc(m: EnemyManager, pos: Vector3, direction: Vector3, range: number, cosHalf: number): number {
  let n = 0;
  for (const p of m.projectiles) {
    if (p.deflected) continue;
    dir.subVectors(p.pos, pos); const d = dir.length();
    if (d > range || (d > 1e-4 && dir.dot(direction) / d < cosHalf)) continue;
    deflect(m, p, false); n++;
  }
  return n;
}

export function updateProjectiles(m: EnemyManager, dt: number): void {
  const { world, effects, audio, game } = m.ctx;
  for (let i = m.projectiles.length - 1; i >= 0; i--) {
    const p = m.projectiles[i];
    if (!p) continue;
    p.life -= dt;
    if (p.life <= 0) { removeProjectile(m, i); continue; }
    p.prev.copy(p.pos);
    if (p.blast) p.vel.y -= 9 * dt;
    p.pos.addScaledVector(p.vel, dt);
    seg.subVectors(p.pos, p.prev);
    const len = seg.length();
    if (len < 1e-6) continue;
    const wall = world.raycast(p.prev, dir.copy(seg).divideScalar(len), len, seeThrough);
    const stop = game.barrier?.(p.prev, dir, wall ? wall.dist : len) ?? null;
    if (stop !== null) {
      sample.copy(p.prev).addScaledVector(dir, stop);
      if (p.blast) burst(m, p, sample.clone());
      else { effects.sparks(sample, dir.clone().negate(), TONE.ACCENT, 7, 6); audio.shieldHit(sample); }
      removeProjectile(m, i); continue;
    }
    if (wall) {
      if (p.blast) burst(m, p, wall.point);
      else { effects.bulletImpact(wall.point, wall.normal, wall.box.data, dir); if (Math.random() < 0.5) audio.bulletImpact(wall.point); }
      removeProjectile(m, i); continue;
    }
    let consumed = false;
    if (!p.deflected) {
      for (const t of game.targets()) {
        if (!t.alive) continue;
        // 0.42 around centre/eye/feet approximates the 0.35 body capsule; 0.5 made the player 40 % fatter to bullets than to walls.
        const tight = p.blast ? 0.9 : 0.42;
        if (!hitsTarget(p, t, Math.max(tight, t.isLocal ? t.blockRadius : 0))) continue;
        if (t.isLocal) {
          const r = t.tryDeflect(p);
          if (r) {
            if (r.returned) { deflect(m, p, r.perfect); break; }
            effects.strokeBurst(p.pos, TONE.HOSTILE, 5, 6, { life: 0.18, size: 0.03 });
            consumed = true; break;
          }
          if (!hitsTarget(p, t, tight)) continue;
          if (p.blast) burst(m, p, p.pos); else t.takeDamage(p.damage, p.origin);
        }
        consumed = true; break;
      }
    } else {
      const hit = m.raycast(p.prev, dir, len);
      if (hit) {
        if (p.blast) burst(m, p, hit.point);
        else m.damage(hit.enemy, p.damage, { point: hit.point.clone(), dir: dir.clone(), part: hit.part, source: 'deflect', crit: hit.part === 'head' });
        consumed = true;
      }
    }
    if (consumed) removeProjectile(m, i);
  }
  drawBolts(m);
}
