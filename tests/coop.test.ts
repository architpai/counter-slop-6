import { afterEach, expect, test, vi } from 'vitest';
import { Group, PerspectiveCamera, Scene, Vector3 } from 'three';
import { World, Body } from '@/engine/physics';
import { NavGrid } from '@/engine/nav';
import { EnemyManager } from '@/engine/enemies/index';
import { createFFA } from '@/engine/game/ffa';
import { createCoop } from '@/engine/game/coop';
import { createSolo } from '@/engine/game/solo';
import { createPickups } from '@/engine/game/pickups';
import { makeGameState } from '@/engine/game/state';
import { NET, ROUTES, publicCode, validEnvelope } from '@/engine/net';
import { COOP, coopScale, freshCoopState, playerCap, validCoopState } from '@/engine/game/coop-rules';
import { isOnlineMode, isTeamMode } from '@/engine/game/team-rules';
import type { App } from '@/engine/boot';
import type { Ctx, Level } from '@/engine/types';

const noop = () => {};
type Handler = (data: unknown, from: string) => void;
interface Mail { to: string; type: string; data: unknown; from: string }

/**
 * An in-memory star network with the routing rules of `Net`: host-only types
 * leave only the host, requests reach only the host, relayed broadcasts reach
 * every other peer. Each envelope passes the real `validEnvelope` and a JSON
 * round trip, so a payload the wire would drop is dropped here and recorded.
 */
function makeHub() {
  const nets = new Map<string, ReturnType<typeof join>>();
  /** Peers with a connection to the host. A peer outside it hears nothing. */
  const linked = new Set(['host']);
  const queue: Mail[] = [], dropped: string[] = [];
  const post = (envelope: Record<string, unknown>, mail: Omit<Mail, 'data'>, data: unknown): void => {
    if (!validEnvelope(envelope)) { dropped.push(mail.type); return; }
    if (!linked.has(mail.to) || !linked.has(mail.from)) return;
    queue.push({ ...mail, data: JSON.parse(JSON.stringify(data)) as unknown });
  };
  function join(id: string, isHost: boolean) {
    const handlers = new Map<string, Handler>();
    const net = {
      id, isHost, hostId: 'host', active: true, code: 'ABCDE', isPublic: false, accepting: true,
      maxPlayers: NET.MAX_PLAYERS, busyReason: 'that lobby is closed', handlers,
      on: (type: string, fn: Handler) => { handlers.set(type, fn); },
      send(type: string, data: unknown, relay = false): void {
        if (ROUTES.ADDRESSED.has(type)) { dropped.push(type); return; }
        if (isHost) {
          if (!ROUTES.HOST.has(type) && !ROUTES.BROADCAST.has(type)) { dropped.push(type); return; }
          for (const to of nets.keys()) if (to !== id) post({ t: type, d: data, from: id }, { to, type, from: id }, data);
        } else if (ROUTES.REQUEST.has(type) && !relay) post({ t: type, d: data, relay }, { to: 'host', type, from: id }, data);
        else if (ROUTES.BROADCAST.has(type) && relay) {
          for (const to of nets.keys()) if (to !== id) post({ t: type, d: data, relay }, { to, type, from: id }, data);
        } else dropped.push(type);
      },
      broadcast(type: string, data: unknown): void { this.send(type, data, true); },
      sendTo(to: string, type: string, data: unknown): void {
        if (to === id || !(isHost ? ROUTES.HOST.has(type) || ROUTES.BROADCAST.has(type) || ROUTES.ADDRESSED.has(type) : ROUTES.ADDRESSED.has(type))) { dropped.push(type); return; }
        post(isHost ? { t: type, d: data, from: id } : { t: type, d: data, to, from: id }, { to, type, from: id }, data);
      },
      close: noop,
      leave() { this.active = false; nets.delete(id); },
      onPeerJoin: null as unknown, onPeerLeave: null as unknown, onDisconnect: null as unknown,
    };
    nets.set(id, net);
    return net;
  }
  /** Deliver until quiet. Returns the types delivered, in order. */
  function flush(): string[] {
    const seen: string[] = [];
    for (let i = 0; i < 10000 && queue.length; i++) {
      const mail = queue.shift()!, target = nets.get(mail.to);
      if (!target?.active) continue;
      // A client accepts host-only types from the host alone, as `Net.#receive` does.
      if (ROUTES.HOST.has(mail.type) && mail.from !== 'host') { dropped.push(mail.type); continue; }
      seen.push(mail.type);
      target.handlers.get(mail.type)?.(mail.data, mail.from);
    }
    return seen;
  }
  return { join, flush, dropped, queue, linked };
}

const cleanups: (() => void)[] = [];
afterEach(() => { cleanups.splice(0).forEach(fn => fn()); vi.restoreAllMocks(); });

/** A flat 80 m yard: solo spawns on two sides, the player start in the south. */
function yard() {
  const world = new World();
  world.addBox(new Vector3(-40, -1, -40), new Vector3(40, 0, 40)); world.finalize();
  const bounds = { minX: -40, maxX: 40, minZ: -40, maxZ: 40 }, nav = new NavGrid(world, bounds); nav.build();
  return { world, nav, bounds };
}

function makePeer(hub: ReturnType<typeof makeHub>, id: string, ids: string[], land: ReturnType<typeof yard>) {
  const isHost = id === 'host';
  const net = hub.join(id, isHost), scene = new Scene();
  const gs = { ...makeGameState(), state: 'lobby' as const, mode: 'ffa' as const };
  const screens: string[] = [], loads: boolean[] = [], damage: number[] = [];
  const body = new Body(new Vector3(0, 0, 15), 0.35, 1.75); body.onGround = true;
  const player = {
    name: id, alive: true, hp: 120, maxHp: 120, regenRate: 11, regenDelay: 4.5, shieldT: 0, team: 0, dashLock: false, isLocal: true, body,
    get center() { return body.pos.clone().add(new Vector3(0, 1, 0)); }, get eye() { return body.pos.clone().add(new Vector3(0, 1.6, 0)); },
    forward: new Vector3(0, 0, -1), right: new Vector3(1, 0, 0), yaw: 0, pitch: 0, wi: 0, weapon: { kind: 'rifle' }, weapons: [],
    grapple: { mode: 'idle', hook: new Vector3() }, sword: { active: false, cooldown: 0, addBlood: noop }, holdingSword: false,
    slashCutting: () => false, quickSlash: () => false,
    speed: 0, aiming: false, firing: false, blockRadius: 0, crouching: false, sliding: false, blocking: false, parryWindow: false,
    nades: [], grenades: 1, maxGrenades: 5, addAmmoAll: noop, lastHitBy: null as string | null, lastHit: null as unknown,
    onHeadshot: vi.fn(), tryDeflect: () => false as const, tryBlockMelee: () => false, detachGrapple: noop, throwGrenade: noop, clearNades: noop,
    knocks: [] as Vector3[], knockback(dir: Vector3, amount: number) { this.knocks.push(dir.clone().multiplyScalar(amount)); },
    reset(pos: Vector3) { body.pos.copy(pos); this.alive = true; this.hp = this.maxHp; },
    heal(amount: number) { const before = this.hp; this.hp = Math.min(this.maxHp, this.hp + amount); return this.hp - before; },
    takeDamage(amount: number) {
      if (!this.alive) return;
      damage.push(amount); this.hp = Math.max(0, this.hp - amount);
      if (this.hp <= 0) { this.alive = false; app.ffa.localDeath(); }
    },
  };
  const remotes = new Map(ids.filter(other => other !== id).map(other => {
    const pos = new Vector3(4, 0, 15);
    const remote = {
      id: other, name: other, alive: true, visible: true, lastSeen: 0, team: 0, isLocal: false, speed: 0, aiming: false, firing: false,
      blockRadius: 0, blocking: false, parryWindow: false, grappling: false, hits: [], _b: null,
      body: { pos, vel: new Vector3(), halfW: 0.35, height: 1.75, onGround: true },
      get center() { return pos.clone().add(new Vector3(0, 1, 0)); }, get eye() { return pos.clone().add(new Vector3(0, 1.6, 0)); },
      forward: new Vector3(0, 0, -1), right: new Vector3(1, 0, 0),
      onDamage: null as ((amount: number, from: Vector3 | null) => void) | null,
      onKnock: null as ((dir: Vector3, amount: number) => void) | null,
      takeDamage(amount: number, from: Vector3 | null = null) { this.onDamage?.(amount, from); },
      knockback(dir: Vector3, amount: number) { this.onKnock?.(dir, amount); },
      tryDeflect: () => false as const, tryBlockMelee: () => false,
      setTeam(team: number) { this.team = team; }, setHero: noop, update: noop, shots: noop, flash: noop, dispose: noop,
      push(data: number[]) { pos.fromArray(data); this.alive = !!((data[6] ?? 0) & 64); },
      ragdoll() { this.alive = false; }, raycast: () => null,
    };
    return [other, remote] as const;
  }));
  const level: Level = { key: 'downtown', arena: false, playerStart: new Vector3(0, 0, 15), bounds: land.bounds,
    spawns: [new Vector3(30, 0, -20), new Vector3(-30, 0, -20), new Vector3(0, 0, -34)], snipers: [new Vector3(30, 0, -30)],
    pickups: [new Vector3(5, 0, 5)], rings: [], movers: [], animated: [], breakables: [], meshes: [], surfaces: [], dressing: null,
    arenaSpawns: [], teamSpawns: [], shadow: { center: new Vector3(), radius: 40 } };
  const hud = {
    kill: vi.fn(), setUpgrades: noop, setRelay: noop, message: vi.fn(), tip: noop, hitmarker: vi.fn(), setMarks: noop, setSpectate: vi.fn(), setBoss: noop, setModifier: vi.fn(), setWave: vi.fn(), setTimer: vi.fn(),
    setScore: noop, setPvpScore: vi.fn(), setBoard: noop, setGameplayVisible: noop, hideScreen: noop, setExecMarks: noop, key: () => 'F',
  };
  const ctx = {
    world: land.world, scene, nav: land.nav, bossNav: land.nav, level, player, remotes, net, hud,
    camera: new PerspectiveCamera(), renderer: { rig: new Group() },
    game: {
      targets: () => app.ffa.targets(), canHurt: (t: unknown) => app.ffa.canHurt(t as never), get mode() { return gs.mode; },
      get state() { return gs.state; }, isOnline: () => true, playing: () => (gs.state as string) === 'play' || (gs.state as string) === 'dying',
      hitstop: noop, breakHit: noop, blastBreakables: noop,
      addScore: (points: number) => { gs.score += points; app.coop.points(points); },
    },
    effects: new Proxy({ shake: 0, realistic: null }, { get: (target, key) => key in target ? target[key as keyof typeof target] : noop }),
    audio: new Proxy({}, { get: () => noop }),
    input: { rumble: noop, pressed: () => false, down: () => false, locked: true, usingGamepad: true, usingTouch: false, exitLock: noop, requestLock: noop },
  } as unknown as Ctx;
  const enemies = ctx.enemies = new EnemyManager(ctx);
  // The host's lobby fills through the join path; a client's comes with the host's lobby message.
  const lobby = { mode: 'coop' as const, teams: {}, heroes: {}, players: new Map((isHost ? ['host'] : ids).map(pid => [pid, pid])), hostId: 'host', code: 'ABCDE', isPublic: false, status: '', map: 'downtown' };
  const settings = { name: id, mapKey: 'downtown', startWave: 1, checkpoint: 0, hero: null };
  const app = {
    ctx, gs, lobby, scores: new Map(), settings, busy: false, screen: null,
    breakables: { breakProp: noop }, saveCheckpoint: vi.fn((n: number) => { settings.checkpoint = n; }),
    loadLevel: (arena: boolean) => { loads.push(arena); },
    resetRun() {
      app.solo.run.reset(); player.regenRate = 11; player.regenDelay = 4.5;
      enemies.clear(); enemies.mirror = false; app.pickups.clear(); player.reset(level.playerStart);
      gs.score = gs.kills = gs.combo = gs.wave = gs.intermission = gs.spawnT = 0; gs.queue.length = 0; gs.over = null; gs.teamMatch = null;
    },
    beginCommon: noop, showScreen: (kind: string) => { screens.push(kind); }, endFocus: noop,
  } as unknown as App;
  app.addScore = ctx.game.addScore;
  app.pickups = createPickups(ctx);
  app.solo = createSolo(app);
  app.ffa = createFFA(app);
  app.coop = createCoop(app);
  enemies.onKill = app.solo.onKill; enemies.onBoss = app.solo.onBoss;
  cleanups.push(() => { app.ffa.dispose(); enemies.clear(); app.pickups.clear(); });
  return { id, app, ctx, gs, net, lobby, enemies, player, remotes, hud, screens, loads, damage, settings };
}

/** `count` peers, the first of them the host, with `inLobby` of them in the lobby at the start. */
function party(count = 2, inLobby = count) {
  const hub = makeHub(), land = yard(), ids = ['host', 'ann', 'bob', 'cat'].slice(0, count);
  const peers = ids.map(id => makePeer(hub, id, ids, land));
  // The real join path: the host adds each avatar and tells the lobby.
  const join = (id: string): void => { hub.linked.add(id); (peers[0]!.net.onPeerJoin as (id: string, meta: { name: string }) => void)(id, { name: id }); hub.flush(); };
  for (const id of ids.slice(1, inLobby)) join(id);
  let time = 100;
  /** One frame on every peer, the way `boot` steps a live match, then the mail. */
  const tick = (dt = 0.05): void => {
    time += dt;
    for (const p of peers) {
      if (!p.net.active) continue;
      p.enemies.update(dt); p.app.pickups.update(dt); p.app.ffa.update(dt, time);
      if (p.app.coop.directing()) p.app.solo.update(dt);
      if ((p.gs.state as string) === 'dying') p.app.ffa.updateDying(dt);
    }
    hub.flush();
  };
  const run = (seconds: number, dt = 0.05): void => { for (let t = 0; t < seconds; t += dt) tick(dt); };
  const start = (): void => { peers[0]!.app.ffa.hostStart(); hub.flush(); };
  return { hub, peers, host: peers[0]!, ann: peers[1]!, tick, run, start, join };
}

// ---------------------------------------------------------------- rules

test('the wave scale equals solo for one player and grows to the four-player values', () => {
  expect(coopScale(1)).toEqual({ count: 1, alive: 0, interval: 1, bossHp: 1, pickups: 0 });
  expect(coopScale(2)).toEqual({ count: 1.5, alive: 3, interval: 1.25, bossHp: 1.6, pickups: 3 });
  expect(coopScale(4)).toEqual({ count: 2.5, alive: 9, interval: 1.75, bossHp: 1 + 0.6 * 3, pickups: 9 });
  for (const odd of [0, -3, Number.NaN, 9, 1.9]) expect(coopScale(odd).count).toBeLessThanOrEqual(2.5);
  expect(coopScale(0)).toEqual(coopScale(1));
  expect(coopScale(9)).toEqual(coopScale(4));
});

test('co-op is an online mode with its own discovery slots, a four-player lobby and no teams', () => {
  expect(isOnlineMode('coop')).toBe(true);
  expect(isTeamMode('coop')).toBe(false);
  expect(publicCode('coop', 3)).toBe('COP3');
  expect(playerCap('coop')).toBe(COOP.MAX_PLAYERS);
  expect(playerCap('ffa')).toBe(NET.MAX_PLAYERS);
  expect(NET.PREFIX_LIVE).toContain('v6');
});

test('the co-op state is checked field by field before it is used', () => {
  const state = { ...freshCoopState(6), left: 12, dead: ['ann'], label: 'SWARM', sub: 'rush B' };
  expect(validCoopState(state)).toBe(true);
  expect(validEnvelope({ t: 'coop', d: state, from: 'host' })).toBe(true);
  expect(validEnvelope({ t: 'start', d: { map: 'downtown', mode: 'coop', spawns: { host: 0, ann: 1 }, coop: state }, from: 'host' })).toBe(true);
  expect(validEnvelope({ t: 'lobby', d: { hostId: 'host', players: [], isPublic: true, mode: 'coop', teams: {} }, from: 'host' })).toBe(true);
  for (const bad of [
    { ...state, phase: 3 }, { ...state, stage: 2 }, { ...state, event: 'fog' }, { ...state, objective: 'broken' },
    { ...state, doors: -1 }, { ...state, clock: NaN }, { ...state, liftTime: 14.1 }, { ...state, contested: 1 },
    { ...state, site: -2 }, { ...state, progress: 1.01 }, { ...state, progress: NaN },
    { ...state, wave: 0 }, { ...state, wave: 1.5 }, { ...state, left: -1 }, { ...state, inter: 61 }, { ...state, score: -1 },
    { ...state, dead: ['a', 'a'] }, { ...state, dead: ['a', 'b', 'c', 'd', 'e'] }, { ...state, dead: [7] }, { ...state, label: 'x'.repeat(97) },
    { ...state, speed: 0 }, { ...state, damage: Number.NaN }, { ...state, extra: 1 }, (({ sub: _sub, ...rest }) => rest)(state), null, [state],
  ]) {
    expect(validCoopState(bad), JSON.stringify(bad)).toBe(false);
    expect(validEnvelope({ t: 'coop', d: bad, from: 'host' })).toBe(false);
  }
});

// ---------------------------------------------------------------- start

test('a co-op start puts every peer on the solo layout at its own start slot, with no teams and no FFA rules', () => {
  const t = party(3), { host, ann } = t, bob = t.peers[2]!;
  host.settings.startWave = 1;
  t.start();
  for (const p of t.peers) {
    expect(p.gs.state, p.id).toBe('play');
    expect(p.gs.mode).toBe('ffa');
    expect(p.loads.at(-1), 'the solo layout, not the arena').toBe(false);
    expect(p.gs.teamMatch).toBeNull();
    expect(p.app.coop.active()).toBe(true);
    expect(p.app.coop.state?.wave).toBe(1);
    expect(p.hud.setPvpScore).toHaveBeenLastCalledWith(null);
  }
  expect(host.app.coop.directing()).toBe(true);
  expect(ann.app.coop.directing()).toBe(false);
  expect(host.player.body.pos.toArray()).toEqual([0, 0, 15]);
  expect(ann.player.body.pos.toArray()).toEqual([1.6, 0, 15]);
  expect(bob.player.body.pos.toArray()).toEqual([-1.6, 0, 15]);
  // Players are no opponents: no PvP damage path is open.
  expect(host.app.ffa.canHurt([...host.remotes.values()][0] as never)).toBe(false);
  // The FFA clock and kill target do not end a run.
  host.gs.matchT = 10000; host.app.scores.get('host')!.kills = 99;
  t.run(1);
  expect(host.gs.over).toBeNull();
  expect(t.hub.dropped).toEqual([]);
});

test('a co-op lobby refuses a start with more than four players', () => {
  const t = party(2), { host } = t;
  for (const extra of ['p3', 'p4', 'p5']) host.lobby.players.set(extra, extra);
  t.start();
  expect(host.gs.state).toBe('lobby');
  expect(host.lobby.status).toContain('4 players');
});

// ---------------------------------------------------------------- waves

/** Wave rolls without their random modifier, so a count is the formula alone. */
const steady = (): void => { vi.spyOn(Math, 'random').mockReturnValue(0); };

test.each([[1, 18, 10], [2, 27, 13], [4, 45, 19]])('wave 8 for %i players queues %i enemies with %i alive together', (players, queued, alive) => {
  steady();
  const t = party(players), { host } = t;
  host.settings.startWave = 8;
  t.start();
  expect(host.gs.wave).toBe(8);
  expect(host.gs.queue.length).toBe(queued);
  expect(host.gs.maxAlive).toBe(alive);
  // Ammo and health at the wave start grow with the party, in the solo ratio.
  expect(host.app.pickups.items.length).toBe(7 + 3 * (players - 1));
});

test('the count alive together stops at the hard cap, and the spawn interval shortens with the party', () => {
  steady();
  const t = party(4), { host } = t;
  host.settings.startWave = 20;
  t.start();
  expect(host.gs.maxAlive).toBe(COOP.ALIVE_CAP);
  t.run(1.1);
  expect(host.enemies.alive).toBe(1);
  expect(host.gs.spawnT).toBeLessThanOrEqual(0.7 / 1.75);
  expect(host.gs.spawnT).toBeGreaterThan(0.2);
});

test('a boss has more health for each added player, and normal enemies do not', () => {
  steady();
  const t = party(2), { host } = t;
  host.settings.startWave = 5;
  t.start(); t.run(3);
  const boss = host.enemies.list.find(e => e.stats.boss), other = host.enemies.list.find(e => !e.stats.boss);
  expect(boss, 'the boss is the first spawn of a boss wave').toBeDefined();
  expect(boss!.maxHp).toBe(Math.round(boss!.stats.hp * 1.6));
  expect(other!.maxHp).toBe(other!.stats.hp);
});

test('spawn points stay away from every living player, not only the host', () => {
  const t = party(2), { host, ann } = t;
  t.start();
  // Ann stands on a spawn point; her state packet moves her avatar on the host.
  ann.player.body.pos.set(30, 0, -20);
  t.run(0.2);
  for (let i = 0; i < 40; i++) {
    const spot = host.app.solo.spawnPosition('grunt');
    expect(spot.distanceTo(ann.player.body.pos)).toBeGreaterThan(14);
    expect(spot.distanceTo(host.player.body.pos)).toBeGreaterThan(14);
  }
});

test('clients read wave start, wave clear and the next wave from the host state', () => {
  steady();
  const t = party(2), { host, ann } = t;
  host.settings.startWave = 5;
  t.start(); ann.player.hp = 50;
  expect(ann.gs.wave).toBe(5);
  expect(ann.hud.message).toHaveBeenCalledWith('WAVE 5', expect.stringContaining('IS COMING'), 3);
  expect(ann.player.grenades).toBe(2);
  expect(ann.hud.setWave).toHaveBeenLastCalledWith(5, host.gs.queue.length);
  // The wave is cleared on the host: nothing queued, nothing alive.
  host.gs.queue.length = 0;
  t.run(0.1);
  expect(host.gs.intermission).toBeGreaterThan(0);
  expect(ann.gs.intermission).toBeGreaterThan(0);
  expect(ann.hud.message).toHaveBeenCalledWith('WAVE 5 CLEARED', expect.any(String), 2.5);
  expect(ann.app.solo.run.offer).toHaveLength(3);
  expect(host.app.solo.run.offer).toHaveLength(3);
  const chosen = ann.app.solo.run.offer[1]!;
  ann.app.solo.run.select(1);
  ann.app.solo.run.select(0);
  expect(ann.app.solo.run.ranks[chosen]).toBe(1);
  expect(ann.player.hp, 'the wave-clear heal reaches the client').toBe(90);
  expect(ann.app.saveCheckpoint, 'a cleared boss wave is a checkpoint for each player').toHaveBeenCalledWith(5);
  expect(ann.hud.setTimer).toHaveBeenLastCalledWith(expect.stringContaining('next wave in'));
  t.run(12.2);
  expect(Object.values(host.app.solo.run.ranks).reduce((n, rank) => n + rank)).toBe(1);
  expect(Object.values(ann.app.solo.run.ranks).reduce((n, rank) => n + rank)).toBe(1);
  expect(host.gs.wave).toBe(6);
  expect(ann.gs.wave).toBe(6);
  expect(ann.hud.message).toHaveBeenCalledWith('WAVE 6', expect.any(String), 2.6);
  expect(ann.player.grenades).toBe(3);
  expect(t.hub.dropped).toEqual([]);
});

test('points from every peer go into one team score', () => {
  steady();
  const t = party(3), { host, ann } = t, bob = t.peers[2]!;
  t.start();
  ann.ctx.game.addScore(100); bob.ctx.game.addScore(40); host.ctx.game.addScore(7);
  expect(ann.gs.score, 'a client sees its own points at once').toBe(100);
  t.run(0.6);
  for (const p of t.peers) expect(p.gs.score, p.id).toBe(147);
  expect(validEnvelope({ t: 'cpts', d: { n: 0 }, relay: false })).toBe(false);
  expect(validEnvelope({ t: 'cpts', d: { n: 100001 }, relay: false })).toBe(false);
  expect(t.hub.dropped).toEqual([]);
});

// ---------------------------------------------------------------- enemies

/** Two peers in wave 1 with the first enemy out, and its mirror on the client. */
function firstEnemy() {
  steady();
  const t = party(2), { host, ann } = t;
  t.start(); t.run(1.3);
  const real = host.enemies.list[0]!, copy = ann.enemies.byId.get(real.id)!;
  return { ...t, real, copy };
}

test('the host thinks, the client mirrors: spawns and snapshots carry each enemy across', () => {
  const t = firstEnemy(), { host, ann, real, copy } = t;
  expect(host.enemies.mirror).toBe(false);
  expect(ann.enemies.mirror).toBe(true);
  expect(host.enemies.alive).toBe(1);
  expect(copy, 'the client has the same enemy id').toBeDefined();
  expect(copy.type).toBe(real.type);
  expect(ann.enemies.alive).toBe(1);
  t.run(0.5);
  expect(copy.snapNew!.p.distanceTo(real.body.pos)).toBeLessThan(0.6);
  expect(copy.state).toBe(real.state);
  expect(t.hub.dropped).toEqual([]);
});

test('a client hit moves health on the host only, and the kill is credited to that client', () => {
  const t = firstEnemy(), { host, ann, real, copy } = t;
  const hit = { part: 'head', crit: true, source: 'rifle', point: copy.center.clone(), dir: new Vector3(0, 0, -1) };
  ann.enemies.damage(copy, 10, hit);
  expect(copy.hp, 'a mirror never changes health itself').toBe(copy.maxHp);
  expect(ann.hud.hitmarker).toHaveBeenLastCalledWith(false, true);
  host.hud.hitmarker.mockClear();
  t.run(0.3);
  expect(real.hp).toBe(real.maxHp - 10);
  expect(copy.hp, 'the snapshot brings the new health back').toBe(real.hp);
  expect(host.hud.hitmarker, 'the host shows no hitmarker for another player').not.toHaveBeenCalled();
  expect(host.player.onHeadshot).not.toHaveBeenCalled();
  // The killing hit.
  ann.enemies.damage(copy, 500, hit);
  t.run(0.3);
  expect(real.alive).toBe(false);
  expect(copy.alive).toBe(false);
  expect(ann.gs.kills, 'the reward runs on the attacker').toBe(1);
  expect(host.gs.kills).toBe(0);
  expect(ann.hud.hitmarker).toHaveBeenCalledWith(true, true);
  for (const p of t.peers) {
    expect(p.app.scores.get('ann')?.kills, `${p.id} board`).toBe(1);
    expect(p.app.scores.get('host')?.kills).toBe(0);
    expect(p.gs.score, 'one team score').toBe(ann.gs.score);
  }
  expect(ann.gs.score).toBeGreaterThan(0);
  // The drop is the host's, and every peer sees the same pickup.
  expect(ann.app.pickups.items.map(p => p.id).sort()).toEqual(host.app.pickups.items.map(p => p.id).sort());
  expect(t.hub.dropped).toEqual([]);
});

test('a host kill reaches the mirror with the host as attacker', () => {
  const t = firstEnemy(), { host, ann, real, copy } = t;
  host.enemies.damage(real, 500, { part: 'torso', source: 'rifle', point: real.center.clone(), dir: new Vector3(0, 0, -1) });
  t.run(0.2);
  expect(copy.alive).toBe(false);
  expect(host.gs.kills).toBe(1);
  expect(ann.gs.kills).toBe(0);
  expect(ann.app.scores.get('host')?.kills).toBe(1);
});

test('hits from a player who is down, or not in the lobby, are ignored', () => {
  const t = firstEnemy(), { host, ann, real, copy } = t;
  // Ann is down: her state packets say so, and her avatar on the host is not alive.
  ann.player.alive = false; t.tick();
  expect(host.remotes.get('ann')!.alive).toBe(false);
  ann.enemies.damage(copy, 500, { part: 'torso', source: 'rifle' });
  t.tick();
  expect(real.hp).toBe(real.maxHp);
  host.net.handlers.get('ehit')!([{ id: real.id, amount: 500, part: 'torso', src: 'rifle', crit: false, point: [0, 0, 0], dir: [0, 0, 1] }], 'stranger');
  expect(real.alive).toBe(true);
  // One reported hit never exceeds the cap.
  ann.player.alive = true; t.tick(); real.hp = real.maxHp = 5000;
  host.net.handlers.get('ehit')!([{ id: real.id, amount: 99999, part: 'torso', src: 'rifle', crit: false, point: [0, 0, 0], dir: [0, 0, 1] }], 'ann');
  expect(real.hp).toBe(5000 - COOP.HIT_CAP);
});

test('a boss reaches the mirror with its scaled health', () => {
  steady();
  const t = party(2), { host, ann } = t;
  host.settings.startWave = 5;
  t.start(); t.run(1.3);
  const boss = host.enemies.list.find(e => e.stats.boss)!, copy = ann.enemies.byId.get(boss.id)!;
  expect(copy.maxHp).toBe(boss.maxHp);
  expect(copy.maxHp).toBe(Math.round(boss.stats.hp * 1.6));
});

test('enemy damage reaches a remote player through the host only, capped, and never as PvP damage', () => {
  const t = firstEnemy(), { host, ann } = t;
  const sent: string[] = [], send = host.net.sendTo.bind(host.net);
  host.net.sendTo = (to, type, data) => { sent.push(type); send(to, type, data); };
  const avatar = host.remotes.get('ann')!;
  avatar.takeDamage(12, new Vector3(3, 1, 0));
  avatar.knockback(new Vector3(0, 0, 2), 7);
  avatar.takeDamage(5000, null);
  t.hub.flush();
  expect(sent).toEqual(['edmg', 'edmg', 'edmg']);
  expect(ann.damage).toEqual([12, COOP.DAMAGE_CAP]);
  expect(ann.player.knocks).toHaveLength(1);
  expect(ann.player.knocks[0]!.length()).toBeCloseTo(7, 1);
  // A client never tells another client to take enemy damage.
  ann.remotes.get('host')!.takeDamage(40, null);
  t.hub.flush();
  expect(host.damage).toEqual([]);
  expect(t.hub.dropped).toEqual([]);
});

test('a detonation hurts each player on its own machine, once', () => {
  const t = firstEnemy(), { host, ann } = t;
  const bomber = host.enemies.spawn('bomber', new Vector3(3, 0, 15));
  t.run(0.2);
  expect(ann.enemies.byId.get(bomber.id), 'a spawn outside the director is mirrored too').toBeDefined();
  host.enemies.damage(bomber, 999, { part: 'torso', source: 'rifle' });
  t.run(0.2);
  expect(ann.enemies.byId.get(bomber.id)?.alive ?? false).toBe(false);
  expect(ann.damage, 'the client takes its own blast, and no second one from the host').toHaveLength(1);
  expect(host.damage).toHaveLength(1);
});

test('enemy shots, a grapple yank and a shield plate cross the wire', async () => {
  const { spawnProjectile } = await import('@/engine/enemies/projectiles');
  const t = firstEnemy(), { host, ann, real, copy } = t;
  const shot = spawnProjectile(host.enemies, new Vector3(20, 1, -20), new Vector3(0, 0, -1), 30, 9, real, 3, 0.045, false);
  t.tick();
  const mirrored = ann.enemies.projectiles.find(p => p.id === shot.id);
  expect(mirrored?.damage).toBe(9);
  expect(mirrored?.owner).toBe(copy);
  expect(mirrored!.vel.z).toBeCloseTo(-30, 1);
  // A yank on the mirror is a request; the host stuns the enemy.
  real.state = 'hunt';
  expect(ann.enemies.yank(copy, new Vector3(0, 1, 15))).toBe(true);
  expect(copy.state).not.toBe('stunned');
  t.tick();
  expect(real.state).toBe('stunned');
  // The host owns the shield plate.
  const shield = host.enemies.spawn('shield', new Vector3(-20, 0, -20));
  t.run(0.2);
  const plate = ann.enemies.byId.get(shield.id)!;
  expect(plate.shieldHp).toBe(2);
  for (let i = 0; i < 2; i++) ann.enemies.damage(plate, 75, { part: 'shield', source: 'melee' });
  expect(plate.shieldHp, 'not broken on the mirror').toBe(2);
  t.run(0.3);
  expect(shield.shieldHp).toBe(0);
  expect(plate.shieldHp).toBe(0);
  expect(t.hub.dropped).toEqual([]);
});

test('each enemy message is checked, and a batch over its size is refused', () => {
  const row12 = [1, 0, 0, 0, 0, 1, 40, 0, 0, 0, 0, 2], row13 = [9, 0, 1, 0, 0, 0, -1, 30, 9, 1, 3, 0.045, 0];
  const hit = { id: 1, amount: 28, part: 'head', src: 'rifle', crit: true, point: [1, 2, 3], dir: [0, 0, -1] };
  const kill = { id: 1, by: 'ann', src: 'rifle', crit: false, dir: [0, 0, -1], point: null, boom: 0 };
  const ok: [string, unknown, object][] = [
    ['espawn', { id: 1, type: 'grunt', pos: [1, 0, 2], hp: 60 }, { from: 'host' }],
    ['esnap', [row12], { from: 'host' }], ['eproj', [row13], { from: 'host' }], ['ekill', kill, { from: 'host' }],
    ['ekill', { ...kill, by: null, dir: null }, { from: 'host' }],
    ['edmg', { amount: 12, from: [1, 2, 3], push: null }, { from: 'host' }], ['edmg', { amount: 0, from: null, push: [0, 3, 7] }, { from: 'host' }],
    ['ehit', [hit], { relay: false }], ['eyank', { id: 1, to: [0, 1, 2] }, { relay: false }],
  ];
  for (const [t, d, route] of ok) expect(validEnvelope({ t, d, ...route }), t).toBe(true);
  const bad: [string, unknown][] = [
    ['espawn', { id: 0, type: 'grunt', pos: [1, 0, 2], hp: 60 }], ['espawn', { id: 1, type: '', pos: [1, 0, 2], hp: 60 }],
    ['espawn', { id: 1, type: 'grunt', pos: [1, 0], hp: 60 }], ['espawn', { id: 1, type: 'grunt', pos: [1, 0, 2], hp: 0 }],
    ['esnap', []], ['esnap', [row12.slice(1)]], ['esnap', [[...row12.slice(1), Number.NaN]]], ['esnap', Array(COOP.SNAP_ROWS + 1).fill(row12)],
    ['eproj', [row12]], ['eproj', Array(COOP.SHOT_ROWS + 1).fill(row13)],
    ['ekill', { ...kill, by: 7 }], ['ekill', { ...kill, boom: 9 }], ['ekill', { ...kill, dir: [0, 0, -3] }],
    ['edmg', { amount: -1, from: null, push: null }], ['edmg', { amount: 5, from: null }],
    ['ehit', []], ['ehit', Array(COOP.HIT_ROWS + 1).fill(hit)], ['ehit', [{ ...hit, amount: 0 }]], ['ehit', [{ ...hit, dir: [0, 2, 0] }]],
    ['eyank', { id: 1 }],
  ];
  for (const [t, d] of bad) expect(validEnvelope({ t, d, from: 'host' }), `${t} ${JSON.stringify(d).slice(0, 60)}`).toBe(false);
  // The largest legal batches fit one envelope.
  expect(validEnvelope({ t: 'esnap', d: Array(COOP.SNAP_ROWS).fill([123456, -123.45, 123.45, -123.45, -3.14, 1, 99999, 0.55, 0.55, 1, 1, 2]), from: 'host' })).toBe(true);
  expect(validEnvelope({ t: 'eproj', d: Array(COOP.SHOT_ROWS).fill([123456, -123.45, 123.45, -123.45, -0.577, 0.577, -0.577, 123.45, 123.45, 123456, 3, 0.045, 1]), from: 'host' })).toBe(true);
  expect(validEnvelope({ t: 'ehit', d: Array(COOP.HIT_ROWS).fill({ ...hit, id: 123456, amount: 99999.9, point: [-123.45, 123.45, -123.45], dir: [-0.577, 0.577, -0.577], part: 'x'.repeat(24), src: 'y'.repeat(32) }), relay: false })).toBe(true);
});

test('leaving a run turns the mirror off, so solo enemies think again', () => {
  const t = firstEnemy(), { ann } = t;
  expect(ann.enemies.mirror).toBe(true);
  ann.app.ffa.leave();
  expect(ann.enemies.mirror).toBe(false);
  expect(ann.app.coop.state).toBeNull();
});

// ---------------------------------------------------------------- down, return, end

/** A run whose first wave has nothing left to spawn, so the wave clears as soon as the test lets it. */
function quietWave(count = 2, inLobby = count) {
  steady();
  const t = party(count, inLobby);
  t.start();
  const queued = t.host.gs.queue.splice(0);
  const clearWave = (): void => {
    t.host.gs.queue.length = 0;
    for (const e of [...t.host.enemies.list]) if (e.alive) t.host.enemies.kill(e, { source: 'fall' });
    t.run(0.15);
  };
  return { ...t, clearWave, hold: () => { t.host.gs.queue.push(...queued); } };
}

test('a player who goes down in a wave watches a teammate and returns at the wave clear', () => {
  const t = quietWave(), { host, ann } = t;
  t.hold();
  ann.player.body.pos.set(9, 0, 9);
  ann.player.takeDamage(999);
  expect(ann.gs.state).toBe('dying');
  t.run(0.2);
  expect(host.app.coop.state!.dead).toEqual(['ann']);
  expect(ann.app.coop.isDown('ann')).toBe(true);
  expect(host.hud.kill).toHaveBeenCalledWith('ann is down');
  expect(host.app.scores.get('ann')?.deaths).toBe(1);
  expect(host.remotes.get('ann')!.alive, 'enemies ignore a player who is down').toBe(false);
  // No timed respawn in a wave.
  t.run(5);
  expect(ann.gs.state).toBe('dying');
  expect(ann.hud.message).toHaveBeenCalledWith('DOWN', 'back at the wave clear', 2.2);
  expect(ann.hud.message.mock.calls.filter(([main]) => main === 'DOWN'), 'the banner shows once').toHaveLength(1);
  expect(ann.hud.setSpectate).toHaveBeenLastCalledWith('host', 'back at the wave clear');
  expect(host.gs.over, 'one player up keeps the run alive').toBeNull();
  t.clearWave();
  expect(host.app.coop.state!.dead).toEqual([]);
  expect(ann.gs.state).toBe('play');
  expect(ann.player.alive).toBe(true);
  expect(ann.player.hp).toBe(ann.player.maxHp);
  expect(ann.player.body.pos.toArray(), 'back at the start slot').toEqual([1.6, 0, 15]);
  expect(t.hub.dropped).toEqual([]);
});

test('the host keeps the waves going while its own player is down, and returns at the wave clear', () => {
  const t = quietWave(), { host, ann } = t;
  t.hold();
  host.player.takeDamage(999);
  expect(host.gs.state).toBe('dying');
  expect(host.app.coop.directing()).toBe(true);
  t.run(1.5);
  expect(host.enemies.alive, 'the director still spawns').toBeGreaterThan(0);
  expect(ann.app.coop.state!.dead).toEqual(['host']);
  expect(ann.hud.kill).toHaveBeenCalledWith('host is down');
  t.clearWave();
  expect(host.gs.state).toBe('play');
  expect(host.player.alive).toBe(true);
});

test('a player who goes down between waves returns on a short timer and does not end the run', () => {
  const t = quietWave(), { host, ann } = t;
  t.clearWave();
  expect(host.gs.intermission).toBeGreaterThan(0);
  ann.player.takeDamage(999); host.player.takeDamage(999);
  t.run(0.3);
  expect(host.app.coop.state!.dead).toEqual([]);
  expect(host.gs.over).toBeNull();
  t.run(COOP.RESPAWN);
  expect(ann.gs.state).toBe('play');
  expect(host.gs.state).toBe('play');
  expect(host.app.scores.get('ann')?.deaths).toBe(1);
});

test('the run ends when every player is down in the same wave, and all return to the lobby', () => {
  const t = quietWave(), { host, ann } = t;
  t.hold();
  ann.ctx.game.addScore(250);
  t.run(0.6);
  ann.player.takeDamage(999); t.run(0.2);
  expect(host.gs.over).toBeNull();
  host.player.takeDamage(999); t.hub.flush();
  for (const p of t.peers) {
    expect(p.gs.state, p.id).toBe('over');
    expect(p.gs.over).toEqual({ id: 'coop', name: 'WAVE 1' });
    expect(p.screens.at(-1)).toBe('over');
    expect(p.app.coop.info()).toEqual({ mode: 'coop', status: 'WAVE 1 · team score 250' });
    expect(p.app.ffa.boardRows().map(row => [row.id, row.deaths]).sort()).toEqual([['ann', 1], ['host', 1]]);
  }
  host.app.ffa.updateOver(8.1); t.hub.flush();
  for (const p of t.peers) {
    expect(p.gs.state, p.id).toBe('lobby');
    expect(p.app.coop.state).toBeNull();
    expect(p.enemies.mirror).toBe(false);
  }
  expect(host.net.accepting).toBe(true);
  expect(t.hub.dropped).toEqual([]);
});

test('a player who leaves is taken off the down list; the run ends only if no one who stays is up', () => {
  const t = quietWave(3), { host, ann } = t, bob = t.peers[2]!;
  const leave = (id: string): void => { (host.net.onPeerLeave as (id: string) => void)(id); t.hub.flush(); };
  t.hold();
  ann.player.takeDamage(999); t.run(0.2);
  expect(host.app.coop.state!.dead).toEqual(['ann']);
  leave('ann');
  expect(host.app.coop.state!.dead).toEqual([]);
  expect(host.gs.over).toBeNull();
  expect(host.app.coop.players(), 'the next wave is scaled for the players who stay').toBe(2);
  // The host goes down, then the last player who is up leaves.
  host.player.takeDamage(999); t.run(0.2);
  expect(host.gs.over).toBeNull();
  leave('bob');
  expect(host.gs.state).toBe('over');
  expect(bob.id).toBe('bob');
});

test('a join in a wave watches it out on the down list and comes in at the wave clear', () => {
  steady();
  const t = party(2, 1), { host, ann } = t;
  t.start();
  expect(host.app.coop.players()).toBe(1);
  expect(host.net.accepting, 'open while a wave runs').toBe(true);
  t.run(1.3);
  const real = host.enemies.list[0]!;
  t.join('ann');
  expect(host.app.coop.state!.dead).toEqual(['ann']);
  expect(ann.gs.state).toBe('dying');
  expect(ann.player.alive).toBe(false);
  expect(ann.app.coop.isDown('ann')).toBe(true);
  expect(ann.app.coop.active()).toBe(true);
  expect(ann.enemies.mirror).toBe(true);
  expect(ann.enemies.byId.get(real.id)?.type).toBe(real.type);
  t.run(0.3);
  expect(ann.gs.state, 'no timed return in a wave').toBe('dying');
  expect(host.remotes.get('ann')!.alive, 'enemies ignore a join that waits').toBe(false);
  expect(ann.hud.message).toHaveBeenCalledWith('WAVE IN PROGRESS', 'you join at the wave clear', 2.2);
  expect(ann.hud.message.mock.calls.some(([main]) => main === 'WAVE 1'), 'the running wave is not announced').toBe(false);
  expect(ann.hud.setSpectate).toHaveBeenLastCalledWith('host', 'you join at the wave clear');
  expect(host.app.scores.get('ann'), 'a join is not a down').toMatchObject({ kills: 0, deaths: 0 });
  // The wave clears: the join comes in at its start slot, and the next wave is scaled for two.
  host.enemies.damage(real, 999, { part: 'torso', source: 'rifle' });
  host.gs.queue.length = 0; t.run(0.2);
  expect(host.app.coop.state!.dead).toEqual([]);
  expect(ann.gs.state).toBe('play');
  expect(ann.player.alive).toBe(true);
  expect(ann.player.body.pos.toArray()).toEqual([1.6, 0, 15]);
  expect(ann.hud.setSpectate).toHaveBeenLastCalledWith('');
  expect(ann.enemies.byId.get(real.id)?.alive ?? false).toBe(false);
  t.run(8.2);
  expect(host.gs.wave).toBe(2);
  expect(ann.gs.wave).toBe(2);
  expect(host.gs.queue.length + host.enemies.alive).toBe(Math.round(Math.round(4 + 1.7 * 2) * 1.5));
  expect(host.net.accepting).toBe(true);
  expect(t.hub.dropped).toEqual([]);
});

test('a join that waits for the wave clear does not keep the run alive', () => {
  const t = quietWave(3, 2), { host, ann } = t, bob = t.peers[2]!;
  t.hold();
  host.player.takeDamage(999); t.run(0.2);
  expect(host.app.coop.state!.dead).toEqual(['host']);
  t.join('bob');
  expect(host.app.coop.state!.dead).toEqual(['host', 'bob']);
  expect(bob.gs.state).toBe('dying');
  expect(host.gs.over).toBeNull();
  ann.player.takeDamage(999); t.run(0.2);
  expect(host.gs.state, 'every player in the lobby is down').toBe('over');
  expect(t.hub.dropped).toEqual([]);
});

test('a join between waves plays at once', () => {
  const t = quietWave(2, 1), { host, ann } = t;
  t.clearWave();
  expect(host.gs.intermission).toBeGreaterThan(0);
  t.join('ann');
  expect(host.app.coop.state!.dead).toEqual([]);
  expect(ann.gs.state).toBe('play');
  expect(ann.player.alive).toBe(true);
  expect(t.hub.dropped).toEqual([]);
});

test('a join in an intermission announces no wave that the player missed', () => {
  steady();
  const t = party(2, 1), { host, ann } = t;
  t.start();
  host.gs.queue.length = 0; t.run(0.2);
  expect(host.gs.intermission).toBeGreaterThan(0);
  t.join('ann'); t.run(0.3);
  expect(ann.gs.wave).toBe(1);
  expect(ann.hud.message).not.toHaveBeenCalledWith('WAVE 1', expect.anything(), expect.anything());
  t.run(8.2);
  expect(ann.hud.message).toHaveBeenCalledWith('WAVE 2', expect.any(String), 2.6);
});

// ---------------------------------------------------------------- threats a client must see

/** The first enemy held still, so only the threat under test can hurt anyone. */
function heldEnemy() {
  const t = firstEnemy();
  t.host.gs.queue.length = 0;
  t.real.state = 'stunned'; t.real.age = 0; t.real.stunDuration = 999;
  return t;
}

test('a ban ring appears on the mirror, hurts each player on its own machine, and goes with its owner', () => {
  const t = heldEnemy(), { host, ann, real, copy } = t;
  const sent: string[] = [], send = host.net.sendTo.bind(host.net);
  host.net.sendTo = (to, type, data) => { sent.push(type); send(to, type, data); };
  expect(host.enemies.hazards.placeRing(real)).toBe(true);
  t.tick();
  const ring = host.enemies.hazards.rings[0]!, mirrored = ann.enemies.hazards.rings[0]!;
  expect(mirrored.pos.distanceTo(ring.pos)).toBeLessThan(0.02);
  expect(mirrored.owner).toBe(copy);
  // Ann walks into it. The countdown passes, then the ring burns her on her own machine.
  ann.player.body.pos.copy(ring.pos);
  t.run(2.8);
  expect(ann.damage).toEqual([]);
  t.run(1);
  expect(ann.damage.length).toBeGreaterThan(0);
  expect(ann.damage.reduce((sum, amount) => sum + amount, 0)).toBeLessThan(40);
  expect(sent, 'the host sends no second dose').toEqual([]);
  expect(host.damage).toEqual([]);
  host.enemies.kill(real, { source: 'fall' });
  t.run(0.2);
  expect(host.enemies.hazards.rings).toHaveLength(0);
  expect(ann.enemies.hazards.rings).toHaveLength(0);
  expect(t.hub.dropped).toEqual([]);
});

test('smoke is thrown and cleared on every machine', () => {
  const t = heldEnemy(), { host, ann } = t;
  const from = new Vector3(10, 1, -10);
  expect(host.enemies.hazards.throwSmoke(from, new Vector3(0, 1.5, 15))).toBe(true);
  t.tick();
  expect(ann.enemies.hazards.smoke).toHaveLength(1);
  t.run(0.3);
  expect(ann.enemies.hazards.smoke[0]!.pos.distanceTo(host.enemies.hazards.smoke[0]!.pos)).toBeLessThan(1.5);
  // A blast on the host thins it for everyone.
  host.enemies.blastEnemies(host.enemies.hazards.smoke[0]!.pos.clone(), 3, 1);
  t.tick();
  expect(host.enemies.hazards.smoke).toHaveLength(0);
  expect(ann.enemies.hazards.smoke).toHaveLength(0);
  expect(t.hub.dropped).toEqual([]);
});

test('a sniper laser is drawn on the mirror while the host sniper aims, and goes out with it', () => {
  const t = heldEnemy(), { host, ann } = t;
  const sniper = host.enemies.spawn('sniper', new Vector3(20, 0, -5));
  // Past its spawn and its first cooldown, inside the 1.7 s aim.
  t.run(2);
  const copy = ann.enemies.byId.get(sniper.id)!;
  expect(sniper.laser?.visible, 'the host sniper is aiming').toBe(true);
  expect(copy.aimPoint, 'the mirror knows where').not.toBeNull();
  expect(copy.aimPoint!.distanceTo(sniper.aimPoint!)).toBeLessThan(1);
  expect(copy.laser?.visible).toBe(true);
  expect(copy.laser).not.toBe(sniper.laser);
  // The sniper is yanked: its laser goes out on the host, and one empty batch tells the mirror.
  sniper.state = 'stunned'; sniper.age = 0; sniper.stunDuration = 999;
  t.run(0.3);
  expect(sniper.laser?.visible).toBe(false);
  expect(copy.aimPoint).toBeNull();
  expect(copy.laser?.visible).toBe(false);
  expect(t.hub.dropped).toEqual([]);
});

test('a boss attack reaches the mirror by kind, and the mirror plays its telegraph on its own clock', () => {
  const t = heldEnemy(), { host, ann } = t;
  const boss = host.enemies.spawn('boss', new Vector3(0, 0, -20));
  t.run(0.7);
  const copy = ann.enemies.byId.get(boss.id)!, now = performance.now() / 1000;
  const row = (kind: 'stomp' | 'throw' | null): number[][] => {
    boss.bossAttack = kind ? { kind, t: 0, fired: false } : null;
    return host.enemies.snapshot().filter(r => r[0] === boss.id);
  };
  ann.enemies.applySnapshot(row('stomp'), now);
  expect(copy.bossAttack).toMatchObject({ kind: 'stomp', fired: false });
  ann.enemies.update(0.5);
  expect(copy.bossAttack).toMatchObject({ kind: 'stomp', fired: false });
  ann.enemies.update(0.3);
  expect(copy.bossAttack, 'the slam lands on the mirror').toMatchObject({ kind: 'stomp', fired: true });
  ann.enemies.applySnapshot(row('throw'), now);
  expect(copy.bossAttack).toMatchObject({ kind: 'throw', fired: false });
  ann.enemies.applySnapshot(row(null), now);
  expect(copy.bossAttack).toBeNull();
  expect(ann.damage, 'a mirror attack is a picture, not damage').toEqual([]);
});

test('aim and hazard messages are checked', () => {
  const aim = [3, 1, 2, 3, 1, 0.9];
  expect(validEnvelope({ t: 'eaim', d: [aim], from: 'host' })).toBe(true);
  expect(validEnvelope({ t: 'eaim', d: [], from: 'host' })).toBe(true);
  expect(validEnvelope({ t: 'eaim', d: [aim.slice(1)], from: 'host' })).toBe(false);
  expect(validEnvelope({ t: 'eaim', d: Array(COOP.AIM_ROWS + 1).fill(aim), from: 'host' })).toBe(false);
  for (const d of [{ kind: 'ring', a: [1, 0, 2], b: null, n: 7 }, { kind: 'smoke', a: [1, 0, 2], b: [3, 1, 4], n: 0 }, { kind: 'clear', a: [1, 0, 2], b: null, n: 6.4 }]) {
    expect(validEnvelope({ t: 'ehaz', d, from: 'host' }), d.kind).toBe(true);
  }
  for (const d of [{ kind: 'fire', a: [1, 0, 2], b: null, n: 7 }, { kind: 'ring', a: [1, 0], b: null, n: 7 }, { kind: 'ring', a: [1, 0, 2], n: 7 }, { kind: 'ring', a: [1, 0, 2], b: null, n: Number.NaN }]) {
    expect(validEnvelope({ t: 'ehaz', d, from: 'host' }), JSON.stringify(d)).toBe(false);
  }
});

test('a player who returns at a wave clear and goes down again soon after is counted again', async () => {
  const t = quietWave(), { host, ann } = t;
  t.hold();
  ann.player.takeDamage(999); t.run(0.2);
  t.clearWave();
  expect(ann.gs.state).toBe('play');
  // The host skips the intermission; the next wave takes Ann down well inside the PvP respawn delay.
  host.gs.intermission = 0.01; t.run(0.4);
  expect(host.gs.wave).toBe(2);
  // The repeat guard on death reports reads the wall clock: 0.5 s in co-op, 3.5 s in the PvP modes.
  await new Promise(resolve => setTimeout(resolve, 600));
  ann.player.takeDamage(999); t.run(0.2);
  expect(host.app.coop.state!.dead).toEqual(['ann']);
  expect(ann.app.coop.isDown('ann')).toBe(true);
  expect(host.app.scores.get('ann')?.deaths).toBe(2);
});

test('an upgrade never exceeds rank three and a full build pays the team once', () => {
  const t = party();
  t.start();
  for (const p of t.peers) {
    const run = p.app.solo.run;
    for (let i = 0; i < 18; i++) {
      p.gs.wave = Math.floor(i / 2) * 5 + (i % 2 ? 5 : 2);
      run.clear();
      expect(new Set(run.offer).size).toBe(run.offer.length);
      expect(run.offer.length).toBeGreaterThan(0);
      for (const key of run.offer) expect(run.ranks[key]).toBeLessThan(3);
      run.select(0);
    }
    expect(Object.values(run.ranks)).toEqual([3, 3, 3, 3, 3, 1, 1, 1]);
    expect(p.player.regenRate).toBe(22);
    expect(run.specialties).toEqual(['MEDIC', 'ACROBAT', 'SHOWTIME']);
    expect(p.player.regenDelay).toBeCloseTo(2.7);
    p.gs.wave = 40;
    run.clear();
    expect(run.offer).toHaveLength(0);
  }
  expect(t.host.gs.score).toBe(500);
  expect(t.ann.gs.score).toBe(0);
  t.tick();
  expect(t.ann.gs.score).toBe(500);
});

test('a teammate can finish charging the relay and only the host awards its points', () => {
  const t = party(), { host, ann } = t;
  host.settings.startWave = 2;
  t.start();
  host.gs.spawnT = 20;
  host.player.body.pos.set(5, 0, 5);
  t.run(1);
  expect(ann.app.solo.run.site).toBe(0);
  expect(ann.app.solo.run.progress).toBeGreaterThan(0);
  host.player.body.pos.set(0, 0, 15);
  t.run(0.6);
  expect(host.app.solo.run.progress).toBeLessThan(0.5);
  ann.player.body.pos.set(5, 0, 5);
  host.remotes.get('ann')!.body.pos.copy(ann.player.body.pos);
  t.run(3);
  for (const p of t.peers) {
    expect(p.app.solo.run.progress).toBe(1);
    expect(p.gs.score).toBe(500);
  }
  host.gs.queue.length = 0;
  t.run(0.25);
  for (const p of t.peers) expect(p.app.solo.run.site).toBe(-1);
});

test('supplies use distinct sites and a healthy player leaves shared healing for a teammate', () => {
  const t = party(), { host, ann } = t;
  for (const p of t.peers) p.ctx.level.pickups = Array.from({ length: 10 }, (_, i) => new Vector3(i * 3, 0, 0));
  t.start();
  const items = host.app.pickups.items;
  expect(new Set(items.map(p => p.mesh.position.x)).size).toBe(10);
  const health = items.find(p => p.kind === 'health')!;
  host.player.body.pos.set(health.mesh.position.x, 0, 0);
  t.tick();
  expect(items).toContain(health);
  host.player.hp = 112;
  t.tick();
  expect(host.player.hp).toBe(120);
  expect(host.hud.kill).toHaveBeenCalledWith('+8 HP');
  expect(ann.app.pickups.items.some(p => p.id === health.id)).toBe(false);
});

test('a two-stop supply run shares the new marker, world event and one completion across peers', () => {
  const t = party(), { host, ann } = t;
  for (const p of t.peers) p.ctx.level.pickups.push(new Vector3(-9,0,5));
  host.settings.startWave = 3;
  t.start();
  host.gs.spawnT = 100;
  const run = host.app.solo.run, remote = ann.app.solo.run;
  expect(remote.objective).toBe('supply');
  const first = run.site;
  run.doors = 1; run.liftTime = 3.5;
  host.player.body.pos.copy(host.ctx.level.pickups[first]!);
  t.run(0.5);
  expect(remote.site).not.toBe(first);
  expect(remote).toMatchObject({ stage: 1, doors: 1, liftTime: 3.5, event: run.event, objectives: 0 });
  expect(remote.event).not.toBe('clear');
  ann.player.body.pos.copy(ann.ctx.level.pickups[remote.site]!);
  t.run(1);
  for (const p of t.peers) {
    expect(p.app.solo.run).toMatchObject({ progress: 1, event: 'clear', objectives: 1 });
    expect(p.gs.score).toBe(700);
  }
  expect(t.hub.dropped).toEqual([]);
});

test('a contested generator loses progress, then clearing the area restores the district', () => {
  const t = party(), { host, ann } = t;
  host.settings.startWave = 4;
  t.start();
  const run = host.app.solo.run;
  run.event = 'lockdown'; run.objective = 'defend';
  const site = host.ctx.level.pickups[run.site]!;
  host.player.body.pos.copy(site);
  host.gs.spawnT = 100;
  t.run(1);
  const progress = run.progress;
  expect(progress).toBeCloseTo(0.2);
  const visitor = host.enemies.spawn('grunt', site);
  t.run(0.3);
  expect(ann.app.solo.run.contested).toBe(true);
  expect(run.progress).toBeLessThan(progress);
  host.enemies.clear();
  expect(host.enemies.list).not.toContain(visitor);
  t.run(5);
  expect(ann.app.solo.run).toMatchObject({ event: 'clear', progress: 1, contested: false });
  expect(host.gs.score).toBe(850);
});

test('boss phase changes once, and only the host can extract the team for the shared bonus', () => {
  const t = party(), { host, ann } = t;
  host.settings.startWave = 5;
  t.start();
  const run = host.app.solo.run;
  run.cleared = 4; run.objectives = 2;
  host.gs.queue.length = 0;
  const boss = host.enemies.spawn('boss', new Vector3(0, 0, -20));
  const speed = boss.stats.speed;
  boss.hp = boss.maxHp / 2;
  t.run(0.6);
  expect(ann.app.solo.run).toMatchObject({ phase: 2, event: 'storm' });
  expect(boss.stats.speed).toBeCloseTo(speed * 1.4);
  host.enemies.clear(); host.gs.queue.length = 0;
  t.run(0.2);
  expect(run.canExtract).toBe(true);
  expect(ann.app.solo.run.canExtract).toBe(false);
  ann.app.solo.run.extract();
  expect(ann.gs.state).toBe('play');
  run.extract(); run.extract(); t.hub.flush();
  for (const p of t.peers) {
    expect(p.gs.over).toEqual({ id: 'coop', name: 'EXTRACTED' });
    expect(p.gs.score).toBe(2500);
  }
  expect(t.hub.dropped).toEqual([]);
});

test('a boss blackout calls a parked lift once and shares its trip with peers', () => {
  const t = party(), { host, ann } = t;
  host.settings.startWave = 15;
  t.start();
  host.gs.queue.length = 0;
  const boss = host.enemies.spawn('lagspike', new Vector3(0, 0, -20));
  boss.hp = boss.maxHp * 0.48;
  t.run(0.45);
  expect(ann.app.solo.run).toMatchObject({ phase: 2, event: 'blackout', liftTime: 0.01 });
  host.app.solo.run.liftTime = 0;
  t.run(0.45);
  expect(ann.app.solo.run.liftTime).toBe(0);
});

test('the host shares a formation without changing the next wave roster', () => {
  const t = party(), { host, ann } = t;
  t.start();
  const observer = host.enemies.spawn('grunt', new Vector3(0,0,5));
  observer.target = host.player;
  observer.state = 'hunt';
  observer.hasLOS = host.player.body.onGround = true;
  for (let i = 0; i < 30; i++) host.enemies.director.sample(0.2, [observer], [host.player], 1);
  host.app.solo.startWave(2);
  const queue = host.gs.queue.slice();
  t.run(0.4);
  expect(ann.app.coop.state?.label).toContain('SPLIT SQUADS');
  expect(ann.enemies.director.formation).toBe('normal');
  expect(host.gs.queue).toEqual(queue);
  expect(t.hub.dropped).toEqual([]);
});
