import { Vector3 } from 'three';
import { TONE } from '../render/palette';
import type { Target } from '../types';
import { BOSS_ORDER } from '../enemies/types';
import type { App } from '../boot';
import { deal, EVENTS, leaderboard, stream, type Daily, type Objective, type Result, type WorldEvent } from './daily';
import { stragglerMark } from './stragglers';

export const UPGRADES = {
  reserve: ['Resilience', 'Regen restores +3 HP/s'],
  recovery: ['Second wind', 'Regen starts 0.6s sooner'],
  dash: ['Slipstream', 'Air dash recharges 20% faster'],
  rhythm: ['Flow state', '+1s to chain a streak'],
  boost: ['Updraft', 'Airborne kills heal 5 HP'],
  pulse: ['Field medic', 'Objectives heal 15 HP and refill dash'],
  vault: ['Freerunner', 'Airborne kills restore your dash'],
  chain: ['Headliner', 'Every fifth streak kill earns +150'],
} as const;
export type Upgrade = keyof typeof UPGRADES;
export type Card = { key: Upgrade; rank: number; rare: boolean; combo: string };
export const scoreMultiplier = (streak: number) => 1 + 0.25 * Math.min(streak, 9);
const beacon = new Vector3();
const names = { relay: 'RELAY', supply: 'SUPPLY', power: 'POWER', defend: 'GENERATOR' };
const bonuses = { relay: 500, supply: 700, power: 600, defend: 850 };
const holds = { relay: 2, supply: 0.35, power: 2.5, defend: 5 };
const pairs = [
  ['reserve', 'recovery', 'MEDIC', '+2 HP/s'],
  ['dash', 'boost', 'ACROBAT', '+5 HP on air kills'],
  ['rhythm', 'chain', 'SHOWTIME', '+2s streak window'],
] as const;
const rare = (key: Upgrade) => key === 'pulse' || key === 'vault' || key === 'chain';

/** Seconds a boss's blackout lasts: its waves have no power to restore, and a fight in the dark to the end wears thin. */
export const BOSS_BLACKOUT = 25;

/** The host owns the objectives and world events. Each player owns their upgrade choices. */
export class Survival {
  readonly ranks = { reserve: 0, recovery: 0, dash: 0, rhythm: 0, boost: 0, pulse: 0, vault: 0, chain: 0 };
  cleared = 0;
  bosses = 0;
  seconds = 0;
  streak = 0;
  objectives = 0;
  site = -1;
  progress = 0;
  objective: Objective = 'relay';
  event: WorldEvent = 'clear';
  stage = 0;
  contested = false;
  phase = 0;
  clock = 0;
  liftTime = 0;
  /** What is left of a boss's blackout. Host only. */
  private dark = 0;
  doors = 0;
  offer: Upgrade[] = [];
  daily: Daily | null = null;
  extracted = false;
  results: Result[] | null = null;
  constructor(private app: App) {}

  get bonus() { return this.bosses * 1000 + this.objectives * 250; }
  get canExtract() {
    const { gs, ctx } = this.app;
    return !this.extracted && !this.daily && !gs.menu && gs.state === 'play' && gs.intermission > 0 &&
      gs.wave % 5 === 0 && this.cleared > 0 && (gs.mode === 'solo' || (this.app.coop.active() && ctx.net.isHost));
  }
  get specialties() { return pairs.filter(([a, b]) => this.ranks[a] && this.ranks[b]).map(([, , name]) => name); }
  get name() { return names[this.objective] + (this.objective === 'supply' ? ' ' + (this.stage + 1) + '/2' : ''); }
  get tip() {
    const action = { relay: 'hold the relay for 2s', power: 'restore power · hold 2.5s',
      defend: 'defend the generator for 5s · keep enemies outside', supply: 'collect both caches in order' };
    return 'OPTIONAL · ' + action[this.objective] + ' · +' + bonuses[this.objective];
  }

  reset(): void {
    this.cleared = this.bosses = this.seconds = this.streak = this.objectives = this.progress = 0;
    this.phase = this.stage = this.clock = this.liftTime = this.doors = this.dark = 0;
    this.contested = this.extracted = false;
    this.daily = this.results = null;
    this.site = -1;
    this.objective = 'relay';
    this.event = 'clear';
    for (const key of Object.keys(this.ranks) as Upgrade[]) this.ranks[key] = 0;
    this.offer = [];
    this.app.ctx.hud.setUpgrades(null);
    this.app.ctx.hud.setRelay(null);
  }

  record(): void {
    if (!this.daily || this.results) return;
    this.results = leaderboard(this.daily.day, { score: this.app.gs.score, name: this.app.settings.name.slice(0, 14) || 'Player',
      cleared: this.cleared, extracted: this.extracted });
  }

  extract(): void {
    if (!this.canExtract && !(this.daily && !this.extracted && this.cleared === 5 && this.app.gs.state === 'play')) return;
    const { gs, ctx } = this.app;
    this.extracted = true;
    gs.score += this.bonus;
    ctx.hud.setScore(gs.score, 0);
    ctx.hud.setUpgrades(null);
    ctx.hud.setTimer('');
    this.offer = [];
    if (gs.mode === 'ffa') this.app.coop.extract();
    else {
      gs.state = 'dead';
      this.app.endFocus();
      ctx.input.exitLock();
      this.app.showScreen('dead');
    }
  }

  random(wave: number, channel: number) {
    return this.daily ? stream(this.daily.seed * 65537 + wave * 9973 + channel * 14731) : Math.random;
  }

  clear(): void {
    this.cleared++;
    this.site = -1;
    this.progress = this.phase = this.dark = 0;
    this.event = 'clear';
    const wave = this.app.gs.wave;
    if (wave % 5 === 0) this.bosses++;
    if (this.daily && wave === 5) return;
    if (wave % 5 !== 2 && wave % 5 !== 0) return;
    const random = this.random(wave, 2);
    const pool = Object.keys(this.ranks) as Upgrade[];
    const common = deal(pool.filter(k => !rare(k) && this.ranks[k] < 3), random);
    const special = deal(pool.filter(k => rare(k) && !this.ranks[k]), random);
    this.offer = common.slice(0, 3);
    if (special.length && (wave % 5 === 0 || random() < 0.3 || this.offer.length < 3)) {
      this.offer = deal([...common.slice(0, 2), special[0]!], random);
    }
    if (this.offer.length) this.app.ctx.hud.setUpgrades(this.offer.map(key => {
      const pair = pairs.find(([a, b]) => !this.ranks[key] && ((key === a && this.ranks[b]) || (key === b && this.ranks[a])));
      return { key, rank: this.ranks[key] + 1, rare: rare(key), combo: pair ? pair[2] + ' · ' + pair[3] : '' };
    }));
    else if (this.app.gs.mode === 'solo' || this.app.ctx.net.isHost) this.app.addScore(500, 'FULL BUILD');
  }

  select(index: number): void {
    const { player, hud, audio } = this.app.ctx;
    const key = this.offer[index];
    if (!key || !player) return;
    this.offer = [];
    const before = this.specialties;
    this.ranks[key]++;
    if (key === 'reserve') player.regenRate += 3;
    if (key === 'recovery') player.regenDelay -= 0.6;
    const unlocked = this.specialties.find(k => !before.includes(k));
    if (unlocked === 'MEDIC') player.regenRate += 2;
    hud.setUpgrades(null);
    hud.kill(UPGRADES[key][0].toUpperCase() + ' · RANK ' + this.ranks[key]);
    if (unlocked) hud.kill(unlocked + ' SPECIALIZATION');
    audio.pickup();
  }

  start(wave: number): void {
    this.select(0);
    this.site = -1;
    this.progress = this.stage = this.phase = this.dark = 0;
    this.contested = false;
    const part = wave % 5;
    const random = this.random(wave, 1);
    this.event = part === 3 ? this.daily?.event ?? EVENTS[1 + Math.floor(random() * 3)]! :
      part === 4 ? (random() < 0.5 ? 'blackout' : 'lockdown') : 'clear';
    this.objective = part === 3 ? 'supply' : part === 4 ? (this.event === 'blackout' ? 'power' : 'defend') : 'relay';
    if (part < 2) return;
    const { level, player } = this.app.ctx;
    if (!player) return;
    const origin = this.daily ? level.playerStart : player.body.pos;
    const nearby = level.pickups.flatMap((p, i) => {
      const d = origin.distanceTo(p);
      return d >= 10 && d <= 42 ? [i] : [];
    });
    if (nearby.length) this.site = nearby[Math.floor(random() * nearby.length)]!;
    else if (level.pickups.length) this.site = 0;
    if (this.objective === 'supply' && level.pickups.length < 2) this.objective = 'relay';
  }

  inRange(t: Target): boolean {
    const { level, world } = this.app.ctx;
    const site = level.pickups[this.site];
    if (!site || !t.alive || t.body.pos.distanceToSquared(site) > 2.5 ** 2) return false;
    beacon.copy(site).y += 0.8;
    return world.lineOfSight(t.eye, beacon);
  }

  completed(): void {
    const { ctx } = this.app;
    if (this.ranks.pulse && ctx.player?.alive) { ctx.player.heal(15); ctx.player.dashCd = 0; }
    ctx.hud.tip(this.name + ' COMPLETE · jump from the green ring for a boosted launch', 4);
    ctx.audio.waveClear();
  }

  announcePhase(): void {
    const type = this.app.gs.boss?.type;
    const cue = type === 'aimbot' ? 'reinforcements' : type === 'moderator' ? 'orbit reversed'
      : type === 'lagspike' ? 'incoming leap' : type === 'hitbox' ? 'watch for the shockwave'
      : type === 'ragequit' ? 'maximum rage' : 'faster pursuit';
    this.app.ctx.hud.message('PHASE 2', [this.event.toUpperCase(), this.event === 'storm' ? 'shutters open' :
      this.event === 'blackout' ? 'lift active' : '', cue].filter(Boolean).join(' · '), 3);
  }

  announcePower(): void {
    this.app.ctx.hud.message('POWER RESTORED', 'finish it', 2);
    this.app.ctx.audio.waveClear();
  }

  update(dt: number): void {
    const { ctx, gs } = this.app;
    const boss = gs.boss && ctx.enemies?.byId.get(gs.boss.id);
    if (boss?.alive && this.phase < 2 && boss.hp <= boss.maxHp * 0.5) {
      this.phase = 2;
      // Rematches keep each boss's signature move and rotate the arena event each circuit.
      const first = boss.type === 'aimbot' || boss.type === 'lagspike' ? 'blackout'
        : boss.type === 'hitbox' || boss.type === 'ragequit' ? 'lockdown' : 'storm';
      const circuit = Math.max(0, Math.floor((gs.wave - 1) / (5 * BOSS_ORDER.length)));
      this.event = EVENTS[1 + (EVENTS.indexOf(first) - 1 + circuit) % (EVENTS.length - 1)]!;
      if (this.event === 'blackout') this.dark = BOSS_BLACKOUT;
      // Dispatch once. A moving deck keeps its current trip and the usual obstruction checks.
      if (this.event === 'blackout' && this.liftTime === 0) this.liftTime = 0.01;
      // Change the next movement or special, preserving any telegraph already in progress.
      switch (boss.type) {
        case 'aimbot': boss.specialCd = 0; break;
        case 'lagspike': boss.hopT = 0; break;
        case 'hitbox': boss.chargeCount = 2; break;
        case 'moderator': boss.orbitDir *= -1; break;
        case 'ragequit': boss.rageStacks = 4; break;
      }
      boss.stats = { ...boss.stats, speed: boss.stats.speed * (boss.type === 'boss' ? 1.4 : 1.2) };
      gs.spawnT = Math.min(gs.spawnT, 0.5);
      this.announcePhase();
      ctx.audio.wave();
    }
    if (this.dark > 0 && (this.dark -= dt) <= 0 && this.event === 'blackout') {
      this.event = 'clear';
      this.announcePower();
    }
    const site = ctx.level.pickups[this.site];
    if (!site || this.progress >= 1) return;
    const occupied = ctx.game.targets().some(t => this.inRange(t));
    this.contested = this.objective === 'defend' && !!ctx.enemies?.list.some(e => e.alive && e.body.pos.distanceToSquared(site) < 3.5 ** 2);
    const change = this.contested ? -0.25 : occupied ? 1 : -0.5;
    this.progress = Math.max(0, Math.min(1, this.progress + dt * change / holds[this.objective]));
    if (this.progress < 1) return;
    if (this.objective === 'supply' && this.stage === 0) {
      const others = ctx.level.pickups.map((p, i) => ({ i, d: p.distanceTo(site) })).filter(p => p.i !== this.site);
      others.sort((a, b) => Math.abs(a.d - 14) - Math.abs(b.d - 14));
      this.site = others[0]!.i;
      this.stage = 1;
      this.progress = 0;
      ctx.audio.pickup();
      ctx.hud.tip('SUPPLY 1/2 · reach the second cache', 4);
      return;
    }
    this.objectives++;
    this.event = 'clear';
    this.app.addScore(bonuses[this.objective], this.name + ' ONLINE');
    this.completed();
    ctx.effects.strokeBurst(beacon, TONE.ACCENT, 18, 4, { life: 0.5 });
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
    const mark = stragglerMark(beacon.x, beacon.y, behind, canvas.clientWidth, canvas.clientHeight, 78);
    ctx.hud.setRelay(mark, Math.round(distance), Math.floor(this.progress * 20) * 5, this.contested ? 'CONTESTED' : this.name);
  }
}
