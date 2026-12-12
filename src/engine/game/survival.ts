import { TONE } from '../render/palette';
import { Vector3 } from 'three';
import type { Target } from '../types';
import type { App } from '../boot';
import { choose, shuffle } from '../util';
import { stragglerMark } from './stragglers';

export const UPGRADES = {
  reserve: ['Resilience', 'Regen restores +3 HP/s'],
  recovery: ['Second wind', 'Regen starts 0.6s sooner'],
  dash: ['Slipstream', 'Air dash recharges 20% faster'],
  rhythm: ['Flow state', '+1s to chain a streak'],
  boost: ['Updraft', 'Airborne kills heal 5 HP'],
} as const;
export type Upgrade = keyof typeof UPGRADES;
export const scoreMultiplier = (streak: number) => 1 + 0.25 * Math.min(streak, 9);
const HOLD = 2;
const beacon = new Vector3();

/** One local build per run. Only the host advances the team's optional relay. */
export class Survival {
  readonly ranks = { reserve: 0, recovery: 0, dash: 0, rhythm: 0, boost: 0 };
  cleared = 0;
  seconds = 0;
  streak = 0;
  relays = 0;
  site = -1;
  progress = 0;
  offer: Upgrade[] = [];
  constructor(private app: App) {}

  reset(): void {
    this.cleared = this.seconds = this.streak = this.relays = this.progress = 0;
    this.site = -1;
    for (const key of Object.keys(this.ranks) as Upgrade[]) this.ranks[key] = 0;
    this.offer = [];
    this.app.ctx.hud.setUpgrades(null);
    this.app.ctx.hud.setRelay(null);
  }

  clear(): void {
    this.cleared++;
    this.site = -1;
    this.progress = 0;
    const wave = this.app.gs.wave;
    if (wave % 5 !== 2 && wave % 5 !== 0) return;
    this.offer = shuffle((Object.keys(this.ranks) as Upgrade[]).filter(k => this.ranks[k] < 3)).slice(0, 3);
    if (this.offer.length) this.app.ctx.hud.setUpgrades(this.offer);
    else if (this.app.gs.mode === 'solo' || this.app.ctx.net.isHost) this.app.addScore(500, 'FULL BUILD');
  }

  select(index: number): void {
    const { player, hud, audio } = this.app.ctx;
    const key = this.offer[index];
    if (!key || !player) return;
    this.offer = [];
    this.ranks[key]++;
    if (key === 'reserve') player.regenRate += 3;
    if (key === 'recovery') player.regenDelay -= 0.6;
    hud.setUpgrades(null);
    hud.kill(`${UPGRADES[key][0].toUpperCase()} · RANK ${this.ranks[key]}`);
    audio.pickup();
  }

  start(wave: number): void {
    this.select(0);
    this.site = -1;
    this.progress = 0;
    if (wave % 5 !== 2 && wave % 5 !== 4) return;
    const { level, player } = this.app.ctx;
    if (!player) return;
    const nearby = level.pickups.flatMap((p, i) => {
      const d = player.body.pos.distanceTo(p);
      return d >= 10 && d <= 42 ? [i] : [];
    });
    if (nearby.length) this.site = choose(nearby);
  }

  inRange(t: Target): boolean {
    const { level, world } = this.app.ctx;
    const site = level.pickups[this.site];
    if (!site || !t.alive || t.body.pos.distanceToSquared(site) > 2.5 ** 2) return false;
    beacon.copy(site).y += 0.8;
    return world.lineOfSight(t.eye, beacon);
  }

  update(dt: number): void {
    const { ctx } = this.app;
    const site = ctx.level.pickups[this.site];
    if (!site || this.progress >= 1) return;
    const occupied = ctx.game.targets().some(t => this.inRange(t));
    this.progress = Math.max(0, Math.min(1, this.progress + (occupied ? dt : -dt * 0.5) / HOLD));
    if (this.progress >= 1) {
      this.relays++;
      this.app.addScore(500, 'RELAY ONLINE');
      ctx.hud.tip('RELAY ONLINE · jump from the green ring for a boosted launch', 4);
      ctx.audio.waveClear();
      ctx.effects.strokeBurst(beacon, TONE.ACCENT, 18, 4, { life: 0.5 });
    }
  }

  marker(): void {
    const { ctx, gs } = this.app;
    const site = ctx.level.pickups[this.site];
    if (!site || this.progress >= 1 || gs.state !== 'play' || gs.menu || gs.intermission > 0) {
      ctx.hud.setRelay(null);
      return;
    }
    const camera = ctx.camera, canvas = ctx.renderer.three.domElement;
    camera.updateMatrixWorld();
    beacon.copy(site).y += 1.3;
    const distance = camera.position.distanceTo(beacon);
    beacon.applyMatrix4(camera.matrixWorldInverse);
    const behind = beacon.z > 0;
    beacon.applyMatrix4(camera.projectionMatrix);
    const mark = stragglerMark(beacon.x, beacon.y, behind, canvas.clientWidth, canvas.clientHeight, 66);
    ctx.hud.setRelay(mark, Math.round(distance), Math.floor(this.progress * 20) * 5);
  }
}
