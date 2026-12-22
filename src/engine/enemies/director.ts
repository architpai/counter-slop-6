import type { Vector3 } from 'three';
import type { Target } from '../types';
import { clamp, damp } from '../util';
import type { EnemyRecord } from './index';

export type Formation = 'normal' | 'split' | 'wide' | 'close';
export type Role = 'runner' | 'anchor' | 'roamer';
const calls = { normal: '', split: 'SPLIT SQUADS', wide: 'WIDE PATROL', close: 'CLOSE PURSUIT' };
const roles: Role[] = ['runner', 'anchor', 'roamer'];

/** Solo or host only. A prediction is a wave-long formation, never a live player position. */
export class Director {
  formation: Formation = 'normal';
  private seen = 0;
  private stationary = 0;
  private airborne = 0;
  private running = 0;
  private pressure = 0;
  private enabled = false;
  private time = 0;
  private nextRole = 0;
  private objective: Vector3 | null = null;
  private responder: EnemyRecord | null = null;
  private responseTime = 0;

  begin(wave: number, daily: boolean) {
    this.enabled = wave > 1 && wave % 5 !== 0 && !daily;
    this.formation = 'normal';
    if (this.enabled && this.seen >= 5) {
      if (this.stationary / this.seen >= 0.63) this.formation = 'split';
      else if (this.airborne / this.seen >= 0.42) this.formation = 'wide';
      else if (this.running / this.seen >= 0.62) this.formation = 'close';
    }
    this.seen = this.stationary = this.airborne = this.running = this.pressure = this.time = 0;
    this.nextRole = 0;
    this.objective = this.responder = null;
    this.responseTime = 0;
    return calls[this.formation];
  }

  assign(type: string): Role {
    if (type !== 'grunt') return 'roamer';
    return roles[this.nextRole++ % roles.length]!;
  }

  /** Count each visible player once per sample, regardless of how many enemies saw them. */
  sample(dt: number, enemies: readonly EnemyRecord[], players: readonly Target[], health: number, site?: Vector3) {
    this.time += dt;
    if (this.time < 0.2) return;
    const elapsed = this.time;
    this.time = 0;
    let alive = 0, nearby = 0;
    for (const player of players) {
      if (!player.alive) continue;
      alive++;
      let visible = false;
      for (const e of enemies) {
        if (!e.alive || e.state !== 'hunt' || e.target !== player || !e.hasLOS) continue;
        visible = true;
        if (e.body.pos.distanceToSquared(player.body.pos) < 12 ** 2) nearby++;
      }
      if (!visible) continue;
      const { vel, onGround } = player.body;
      this.seen += elapsed;
      if (!onGround) this.airborne += elapsed;
      else if (vel.x ** 2 + vel.z ** 2 < 1.5 ** 2) this.stationary += elapsed;
      else if (vel.x ** 2 + vel.z ** 2 > 6 ** 2) this.running += elapsed;
    }
    const down = alive < players.length;
    const stress = down || health < 0.35 ? 1 : clamp(nearby / Math.max(1, alive * 4), 0, 1);
    this.pressure = damp(this.pressure, stress, stress > this.pressure ? 1.6 : 0.55, elapsed);

    // One runner answers a generator that has begun charging. End the diversion even if its route fails.
    if (site && !this.objective) {
      this.objective = site;
      this.responder = null;
      this.responseTime = 6;
    }
    if (!this.objective || this.responseTime <= 0) return;
    if (!site) { this.responseTime = 0; return; }
    this.responseTime -= elapsed;
    if (!this.responder?.alive) {
      this.responder = enemies.find(e => e.alive && e.state === 'hunt' && e.role === 'runner' &&
        e.body.pos.distanceToSquared(site) < 26 ** 2) ?? null;
      if (this.responder) { this.responder.path = null; this.responder.pathT = 0; }
    }
  }

  destination(e: EnemyRecord) {
    return this.responseTime > 0 && this.responder === e ? this.objective : null;
  }

  /** Only change the gap before the next arrival. Preserve the roster, time to react and damage. */
  interval(empty: boolean, hurt: boolean, boss: boolean) {
    if (boss) return 1;
    if (hurt) return 1.25;
    if (empty) return 0.7;
    if (!this.enabled) return 1;
    return clamp(0.9 + this.pressure * 0.46, 0.9, 1.36);
  }
}
