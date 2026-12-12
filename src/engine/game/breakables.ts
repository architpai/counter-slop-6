import * as THREE from 'three';
import { rand } from '../util';
import { TONE } from '../render/index';
import type { Body, World } from '../physics';
import type { Breakable, Ctx, Level } from '../types';
import type { PickupsApi } from './pickups';

/** Predict contact before the physics solver removes the velocity into the pane. */
export function crossesPane(body: Body, pane: Breakable, dt: number): boolean {
  const { pos, vel, halfW, height } = body;
  const { min, max } = pane.box;
  const axis = max.x - min.x < max.z - min.z ? 'x' : 'z';
  const along = axis === 'x' ? 'z' : 'x';
  const speed = vel[axis], distance = pane.pos[axis] - pos[axis];
  if (!pane.alive || Math.abs(speed) < 2 || distance * speed <= 0) return false;
  const gap = Math.abs(distance) - halfW - (max[axis] - min[axis]) / 2;
  if (gap > dt * Math.abs(speed)) return false;
  const at = Math.max(0, gap / Math.abs(speed));
  const y = pos.y + vel.y * at, x = pos[along] + vel[along] * at;
  return y < max.y && y + height > min.y && x > min[along] && x < max[along];
}

export function breakWindowsOnContact(ctx: Ctx, body: Body, dt: number): void {
  if (!ctx.level.breakables?.length) return;
  for (const pane of ctx.level.breakables) {
    if (pane.kind !== 'window' && pane.kind !== 'partition' && pane.kind !== 'bench') continue;
    if (!crossesPane(body, pane, dt)) continue;
    if (pane.kind !== 'window' && ctx.player?.body === body && !ctx.player.sprinting && !ctx.player.sliding &&
        Math.hypot(body.vel.x, body.vel.z) < 8) continue;
    ctx.game.breakHit(pane, pane.hp, pane.pos, body.vel);
  }
}

// Build walkable routes through the openings first. Panes are temporary, like the props.
export function placeWindows(level: Level, world: World): Breakable[] {
  if (!level.windows?.length) return [];
  const panes = level.windows.map(({ min, max }) => {
    const box = world.addBox(min, max, { noNav: true, noGrapple: true, material: 'glass' });
    const pane: Breakable = { id: level.breakables.length, kind: 'window', group: new THREE.Group(), hp: 1,
      pos: min.clone().lerp(max, 0.5), alive: true, tone: TONE.PRIMARY, box };
    box.data.breakable = pane;
    level.breakables.push(pane);
    return pane;
  });
  world.finalize();
  return panes;
}

/** Panes own no loose debris, so replaying the map can reuse its lighting and navigation. */
export function restoreWindows(panes: Breakable[], world: World): void {
  let changed = false;
  for (const pane of panes) {
    if (pane.alive) continue;
    const { min, max, data } = pane.box;
    pane.box = world.addBox(min, max, data);
    pane.hp = 1;
    pane.alive = true;
    pane.group.userData.quiet = false;
    changed = true;
  }
  if (changed) world.finalize();
}

export interface BreakablesApi {
  hit(prop: Breakable, damage: number, point: THREE.Vector3, dir: THREE.Vector3): void;
  inArc(pos: THREE.Vector3, dir: THREE.Vector3, range: number, cosHalf: number): Breakable[];
  blast(center: THREE.Vector3, radius: number): void;
  breakProp(prop: Breakable | null | undefined, direction?: THREE.Vector3 | null, local?: boolean, quiet?: boolean): void;
}

export function createBreakables(ctx: Ctx, pickups: PickupsApi): BreakablesApi {
  const delta = new THREE.Vector3();
  function breakProp(prop: Breakable | null | undefined, direction: THREE.Vector3 | null = null, local = true, quiet = false): void {
    if (!prop?.alive) return;
    prop.alive = false; ctx.world.removeBox(prop.box);
    if (prop.kind === 'window') {
      prop.group.userData.quiet = quiet;
      if (!quiet) ctx.audio.glass(prop.pos);
      if (local && !quiet && ctx.net.active) ctx.net.broadcast('brk', { id: prop.id });
      return;
    }
    if (quiet) { prop.group.removeFromParent(); return; }
    const d = direction !== null && direction.lengthSq() > 0.01 ? direction.clone().normalize() : new THREE.Vector3(rand(-1, 1), 1, rand(-1, 1)).normalize();
    prop.group.updateWorldMatrix(true, true);
    for (const child of [...prop.group.children]) {
      const pos = child.getWorldPosition(new THREE.Vector3());
      const vel = d.clone().multiplyScalar(rand(2, 6)).add(new THREE.Vector3(rand(-3, 3), rand(2.5, 6.5), rand(-3, 3)));
      ctx.effects.debris(child, pos, vel, new THREE.Vector3(rand(-9, 9), rand(-9, 9), rand(-9, 9)), { radius: 0.14, blood: false, life: rand(6, 9) });
    }
    prop.group.removeFromParent();
    if (prop.kind === 'pinata') {
      for (const tone of [TONE.BOSS, TONE.ACCENT, TONE.HEAL]) ctx.effects.strokeBurst(prop.pos, tone, 16, 7, { life: 0.7, size: 0.05 });
      ctx.effects.explosion(prop.pos, 2.5, TONE.BOSS);
      if (!ctx.net.active || ctx.net.isHost) for (let i = 0; i < 2; i++) pickups.spawn('health', prop.pos.clone().add(new THREE.Vector3(rand(-1.2, 1.2), 0, rand(-1.2, 1.2))));
      if (!ctx.game.isOnline()) ctx.game.addScore(25, 'PIÑATA');
    } else if (prop.kind === 'cactus') {
      ctx.effects.blood(prop.pos, d, 1.4, { tone: TONE.HEAL }); ctx.effects.bloodPool(prop.pos, 1.1, TONE.HEAL);
    } else {
      ctx.effects.strokeBurst(prop.pos, prop.tone, 12, 5, { life: 0.35, size: 0.04 }); ctx.effects.smoke(prop.pos, new THREE.Vector3(0, 1, 0), 3);
    }
    ctx.audio.smash(prop.pos, ['barrel', 'crate', 'cactus'].includes(prop.kind));
    if (local && ctx.net.active) ctx.net.broadcast('brk', { id: prop.id });
  }
  function hit(prop: Breakable, damage: number, point: THREE.Vector3, dir: THREE.Vector3): void {
    if (!prop?.alive || !Number.isFinite(damage) || damage <= 0) return;
    prop.hp -= damage;
    if (prop.hp <= 0) breakProp(prop, dir);
    else { ctx.effects.strokeBurst(point, prop.tone, 5, 4, { life: 0.2, size: 0.03 }); ctx.audio.shieldHit(point); }
  }
  function inArc(pos: THREE.Vector3, dir: THREE.Vector3, range: number, cosHalf: number): Breakable[] {
    return ctx.level.breakables.filter(p => {
      if (!p.alive) return false;
      delta.subVectors(p.pos, pos); const dist = delta.length();
      return dist < range + 0.5 && (dist < 0.4 || delta.dot(dir) / dist > cosHalf)
        && ctx.world.lineOfSight(pos, p.pos, box => box === p.box);
    });
  }
  function blast(pos: THREE.Vector3, radius: number): void {
    for (const p of ctx.level.breakables) if (p.alive && p.pos.distanceTo(pos) < radius * 0.9) breakProp(p, delta.subVectors(p.pos, pos));
  }
  return { hit, inArc, blast, breakProp };
}
