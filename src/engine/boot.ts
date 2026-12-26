import { firstPersonLegs } from './render/stride';
import { Vector3 } from 'three';
import { BRIGHTNESS_RANGE, FOV_RANGE, MIX_DEFAULTS, type Mix } from './hud/screens';
import { clamp, randInt, store, SKEY } from './util';
import { installDistrict } from './game/district';
import { installWeather } from './render/weather';
import { installWindows } from './render/windows';
import { beaconRing } from './render/beacon';
import { Renderer } from './render/index';
import { Benchmark, DisplayRefresh, DynamicResolution, EFFECTS_SCALE, FrameLimiter, Quality, probeDevice, targetFrameMs } from './render/quality';
import { World } from './physics';
import { NavGrid, BOSS_CLEARANCE, BOSS_HEADROOM } from './nav';
import { Audio } from './audio';
import { Net } from './net';
import { Input } from './input';
import { PadMenu } from './pad-menu';
import { Effects, GORE_SCALE } from './effects';
import type { Gore } from './effects';
import { buildLevel, disposeLevel, validKey } from './level/index';
import { figureTemplate } from './render/figure';
import { EnemyManager } from './enemies/index';
import { Player } from './player/index';
import { HIP_FOV } from './player/camera';
import { makeGameState } from './game/state';
import { dailyChallenge } from './game/daily';
import { scoreMultiplier } from './game/survival';
import { createSolo } from './game/solo';
import { CHARGE_FULL, EXEC_SLOW } from './game/execution';
import { createTraining } from './game/training';
import { Gun } from './weapons/gun';
import { heroOf, type HeroId } from './heroes';
import { paintHands } from './render/hands';
import { createAbilities, type AbilitiesApi } from './game/abilities';
import { createRifts } from './game/rifts';
import { abilityOf } from './abilities';
import { DEFAULT_LOADOUT, validLoadout } from './weapons/stats';
import type { RifleOptic, WeaponKind } from './weapons/stats';
import { createFFA } from './game/ffa';
import { createCoop } from './game/coop';
import { createUI } from './game/ui';
import { createPickups } from './game/pickups';
import { createBreakables, placeWindows, restoreWindows } from './game/breakables';
import type { Ctx, GameHooks, GameState, Level, LevelKey, Lobby, Pickup, ScoreRow } from './types';
import { RemotePlayer } from './players';
import type { SoloApi } from './game/solo';
import type { TrainingApi } from './game/training';
import type { FfaApi } from './game/ffa';
import type { CoopApi } from './game/coop';
import type { UiApi, ScreenName } from './game/ui';
import type { PickupsApi } from './game/pickups';
import type { BreakablesApi } from './game/breakables';
import { isNintendo } from './hud/labels';
import type { HudView } from './hud/view';

export { loadTacticalModels } from './render/tactical';

export interface Settings {
  mapKey: LevelKey;
  best: number;
  music: boolean;
  mix: Mix;
  /** Highest boss wave cleared in solo (a multiple of 5); a run can start at any unlocked one + 1. */
  checkpoint: number;
  /** The pinned first wave of every new solo run: 1, or the wave after a cleared boss wave. */
  startWave: number;
  name: string;
  sens: number;
  touchSens: number;
  acogSens: number;
  sniperSens: number;
  optic: RifleOptic;
  r4cOptic: RifleOptic;
  /** How much blood (Settings → Blood). */
  gore: Gore;
  /** The picked loadout. The player carries it from the next point `loadoutOpen` allows (`applyLoadout`). */
  loadout: WeaponKind[];
  /** Who the player looks like (heroes.ts); null for the plain operator. */
  hero: HeroId | null;
  invert: boolean;
  /** Hip-fire vertical field of view, degrees. */
  fov: number;
  /** Percent; 100 leaves the picture alone. */
  brightness: number;
}

/**
 * Everything the game modules share. Built incrementally during `boot`: the
 * factories below need `app` before it is complete, so the initial literal is
 * asserted once and every later assignment is checked.
 */
export interface App {
  ctx: Ctx;
  gs: GameState;
  lobby: Lobby;
  scores: Map<string, ScoreRow>;
  settings: Settings;
  /** Graphics quality; `boot` applies every change to the renderer and effects. */
  quality: Quality;
  /** The player answered the "Lower quality?" prompt. */
  answerQualityPrompt(accept: boolean): void;
  busy: boolean;
  screen: ScreenName | null;
  loadLevel(arena: boolean, key?: unknown, force?: boolean): void;
  applyLook(): void;
  applyOptic(): void;
  setFov(degrees: number): void;
  setBrightness(percent: number): void;
  /** Set and save the blood level. */
  setGore(level: Gore): void;
  /**
   * Save `kinds` as the loadout; true if it was a valid one. The player takes it up when `loadoutOpen`
   * allows, except a new order of the weapons carried now: that applies at once, in every mode.
   */
  pickLoadout(kinds: readonly WeaponKind[]): boolean;
  /** The player may change weapons now: in training, between co-op or solo waves, or before a run or match. */
  loadoutOpen(): boolean;
  /** Look like `hero` (null: the plain operator): saved, worn in first person at once and told to the lobby. */
  setHero(hero: HeroId | null): void;
  pickups: PickupsApi;
  breakables: BreakablesApi;
  addScore(points: number, label?: string | null): void;
  saveCheckpoint(n: number): void;
  solo: SoloApi;
  training: TrainingApi;
  abilities: AbilitiesApi;
  endFocus(): void;
  ffa: FfaApi;
  coop: CoopApi;
  ui: UiApi;
  showScreen(kind: ScreenName): void;
  setMusic(on: boolean): void;
  resetRun(): void;
  beginCommon(): void;
  beginSolo(daily?: boolean): void;
  beginTraining(): void;
  setStartWave(n: number): void;
  pause(): void;
  resume(): void;
  mainMenu(): void;
}

export interface GameHandle {
  ctx: Ctx;
  gs: GameState;
  player: Player;
  enemies: EnemyManager;
  net: Net;
  remotes: Map<string, RemotePlayer>;
  lobby: Lobby;
  scores: Map<string, ScoreRow>;
  pickups: Pickup[];
  level: Level;
  nav: NavGrid;
  hud: HudView;
  effects: Effects;
  input: Input;
  world: World;
  /** Graphics quality and the dynamic-resolution controller; tests pin the scale through these. */
  quality: Quality;
  dynamic: DynamicResolution;
  beginSolo(): void;
  beginTraining(): void;
  pause(): void;
  resume(): void;
  /** Debug only: restart the solo run at wave `n`. No UI reaches this. */
  jumpToWave(n: number): void;
  /** Debug only: load a map's arena variant (the online match's geometry) into a paused solo run, for tests that measure it. No UI reaches this. */
  loadArena(key: string): void;
  /** Debug only: another player's figure without a match, for pictures and measures of it (tests/heroes.shots.mjs). No UI reaches this. */
  addPeer(id: string, hero: HeroId | null, team?: number): RemotePlayer;
  step(nowMs: number): void;
  dispose(): void;
  /** The character's ability, for checks: ready 0 to 1, or what is left of it while it runs. */
  readonly ability: { hero: HeroId | null; ready: number; active: boolean };
  /** Live engine instances. Must be 1; higher means a leaked mount. */
  readonly live: number;
}

/** A run's day, noon to noon: midnight falls about when the first boss does. */
const DAY_SECONDS = 480;

// Live instance count. A StrictMode remount or an HMR reload must leave this at
// 1: anything higher means a leaked WebGL context, audio graph and rAF chain.
let live = 0;
export const liveInstances = (): number => live;

/**
 * Boot one game instance against a canvas and an externally owned HUD view.
 *
 * Every browser resource this creates is released by `handle.dispose()`, so a
 * React StrictMode double-mount produces one live instance, not two.
 */
export function boot(canvas: HTMLCanvasElement, hud: HudView): GameHandle {
  live++;
  let lastStep = performance.now();
  let disposed = false;
  let rafId = 0;
  let keepAlive = 0;
  const teardown: Array<() => void> = [];
  // Declared up here because loadLevel() refreshes it, and loadLevel runs during
  // boot step 3 — well before the handle object is built at step 11.
  let handle: GameHandle | null = null;

  // ---- boot 1-8
  const renderer = new Renderer(canvas);
  const { scene, camera } = renderer;
  const world = new World();
  const audio = new Audio();
  const net = new Net();

  const settings: Settings = {
    mapKey: validKey(store.getStr(SKEY.MAP, 'downtown')),
    best: store.getNum(SKEY.BEST, 0),
    checkpoint: store.getNum(SKEY.CHECKPOINT, 0),
    startWave: store.getNum(SKEY.START_WAVE, 1),
    mix: { ...MIX_DEFAULTS },
    music: store.getStr(SKEY.MUSIC, '1') !== '0',
    name: store.getStr(SKEY.NAME, '').trim().slice(0, 14) || `recruit${randInt(10, 99)}`,
    sens: clamp(store.getNum(SKEY.SENS, 100), 25, 250),
    touchSens: clamp(store.getNum(SKEY.TOUCH_SENS, 100), 25, 250),
    acogSens: clamp(store.getNum(SKEY.ACOG_SENS, 120), 25, 250),
    sniperSens: clamp(store.getNum(SKEY.SNIPER_SENS, 150), 25, 250),
    optic: store.getStr(SKEY.OPTIC, 'acog') === 'holo' ? 'holo' : 'acog',
    r4cOptic: store.getStr(SKEY.R4C_OPTIC, 'acog') === 'holo' ? 'holo' : 'acog',
    loadout: validLoadout(store.getStr(SKEY.LOADOUT, '').split(',')) ?? [...DEFAULT_LOADOUT],
    hero: heroOf(store.getStr(SKEY.HERO, ''))?.id ?? null,
    gore: (['off', 'reduced', 'full'] as const).find(level => level === store.getStr(SKEY.GORE, 'full')) ?? 'full',
    invert: store.getBool(SKEY.INVERT, false),
    fov: clamp(Math.round(store.getNum(SKEY.FOV, HIP_FOV)), ...FOV_RANGE),
    brightness: clamp(Math.round(store.getNum(SKEY.BRIGHTNESS, 100)), ...BRIGHTNESS_RANGE),
  };

  for (const key of Object.keys(settings.mix) as (keyof Mix)[]) {
    settings.mix[key] = clamp(store.getNum('cs6_' + key, MIX_DEFAULTS[key]), 0, 100);
  }
  audio.mix(settings.mix.musicVolume, settings.mix.effectsVolume, settings.mix.ambience);
  let loadedKey: LevelKey | null = null, loadedArena = false;

  // Dev only: `?wave=12` on localhost starts every solo run at that wave. Ignored on any other host.
  const devWave = (() => {
    if (!['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)) return 1;
    const n = Number(new URLSearchParams(window.location.search).get('wave'));
    return Number.isInteger(n) && n >= 1 ? n : 1;
  })();

  let district: ReturnType<typeof installDistrict> = null;
  let weather: ReturnType<typeof installWeather> = null;
  let windows: ReturnType<typeof installWindows> | null = null;
  let panes: Level['breakables'] = [];

  /**
   * Build a level and its nav grid without touching `ctx`.
   *
   * This exists so `ctx` can be built once, complete, at step 9 of the boot
   * sequence in ARCHITECTURE.md section 8. The vanilla code created `ctx` first
   * purely so `loadLevel` had somewhere to write, which left six fields holding
   * null behind non-nullable types.
   */
  function makeLevel(arena: boolean, resolved: LevelKey): { level: Level; nav: NavGrid; bossNav: NavGrid } {
    const level = buildLevel(scene, world, resolved, { arena });
    renderer.setLevelShadow(level.shadow.center, level.shadow.radius);
    renderer.setMood(level.mood);
    renderer.setSurfaces(level.surfaces, level);
    const nav = new NavGrid(world, level.bounds, 1);
    nav.build();
    const bossNav = new NavGrid(world, level.bounds, 1, BOSS_CLEARANCE, BOSS_HEADROOM);
    bossNav.build();
    district?.dispose(); weather?.dispose(); windows?.dispose();
    weather = installWeather(scene, world, level);
    panes = placeWindows(level, world);
    district = installDistrict(scene, world, level);
    windows = panes.length ? installWindows(scene, panes) : null;
    audio.setTune(resolved);
    return { level, nav, bossNav };
  }

  loadedKey = settings.mapKey;
  loadedArena = false;
  const first = makeLevel(false, settings.mapKey);

  const input = new Input(canvas);
  const effects = new Effects(scene, world);
  const storage = (() => { try { return window.localStorage; } catch { return null; } })();
  const quality = new Quality(storage, probeDevice(renderer.three.getContext(), window, input.usingTouch));
  /** The realistic effects while a realistic look is in force and their atlases are in (R5); the flat ones otherwise. */
  const syncEffects = (): void => effects.setRealistic(renderer.fxContext());
  teardown.push(renderer.fx.subscribe(syncEffects));
  const dynamic = new DynamicResolution();
  const refresh = new DisplayRefresh();
  const limiter = new FrameLimiter();
  let benchmark: Benchmark | null = null;
  /** Push the quality in force into the renderer, effects and frame pacing. Live, no reload. */
  function applyQuality(): void {
    const values = quality.values;
    renderer.applyQuality(values);
    effects.setDetail(EFFECTS_SCALE[values.effects]);
    syncEffects();
    limiter.fps = values.fpsTarget;
    // A 120 Hz display gets 120 when resolution can buy it, but only missing 60 offers a lower preset.
    dynamic.configure(values.dynamicMin, targetFrameMs(values.fpsTarget, refresh.ms), targetFrameMs(values.fpsTarget));
    renderer.setDynamicScale(1);
    benchmark = quality.needsBenchmark ? new Benchmark() : null;
    if (!quality.fpsCounter) hud.setFps(null);
  }
  applyQuality();
  function applyLook(): void {
    input.mouseSens = 0.0022 * settings.sens / 100;
    input.padSensX = 3.4 * settings.sens / 100;
    input.padSensY = 2.6 * settings.sens / 100;
    input.touchSens = 0.004 * settings.touchSens / 100;
    const base = input.usingTouch ? settings.touchSens : settings.sens;
    input.acogScale = settings.acogSens / base;
    input.sniperScale = settings.sniperSens / base;
    input.invertY = settings.invert;
    store.set(SKEY.TOUCH_SENS, settings.touchSens);
    store.set(SKEY.SENS, settings.sens); store.set(SKEY.INVERT, settings.invert);
    store.set(SKEY.ACOG_SENS, settings.acogSens); store.set(SKEY.SNIPER_SENS, settings.sniperSens);
  }
  applyLook();

  const gs = makeGameState();
  const lobby: Lobby = { mode: 'ffa', teams: {}, heroes: {}, players: new Map(), hostId: null, isPublic: true, status: '', code: null, map: null };
  const scores = new Map<string, ScoreRow>();

  // ---- hooks 9
  const game: GameHooks = {
    hitstop(d, s) { gs.hitstopT = Math.max(gs.hitstopT, d); gs.hitstopScale = s; },
    charge: amount => app.solo.addCharge(amount),
    addScore(points, label = null) {
      const awarded = Math.round(points * scoreMultiplier(gs.combo));
      gs.score += awarded; app.coop.points(awarded);
      if (label) hud.kill(label, awarded);
      hud.setScore(gs.score, gs.combo);
    },
    onPlayerDeath() {
      app.solo.endFocus();
      if (gs.mode === 'training') { player.reset(ctx.level.playerStart); return; }
      if (gs.mode === 'ffa') app.ffa.localDeath();
      else { gs.state = 'dying'; gs.deathT = 0; }
    },
    targets: () => app.ffa.targets(),
    canHurt: t => app.ffa.canHurt(t),
    raycastPlayers: (o, d, max) => app.ffa.raycastPlayers(o, d, max),
    barrier: (from, dir, max, own) => app.abilities.barrier(from, dir, max, own),
    playersInArc: (p, d, r, c) => app.ffa.playersInArc(p, d, r, c),
    hitPlayer: (t, dmg, info) => app.ffa.hitPlayer(t, dmg, info),
    cutRopes: (e, d, r) => app.ffa.cutRopes(e, d, r),
    onShot: end => app.ffa.onShot(end),
    breakHit: (prop, dmg, point, dir) => app.breakables.hit(prop, dmg, point, dir),
    breakablesInArc: (p, d, r, c) => app.breakables.inArc(p, d, r, c),
    blastBreakables: (c, r) => app.breakables.blast(c, r),
    get state() { return gs.state; },
    get mode() { return gs.mode; },
    isOnline: () => gs.mode === 'ffa',
    inMatch: () => net.active && ['play', 'dying', 'over'].includes(gs.state),
    playing: () => gs.state === 'play' || gs.state === 'dying',
  };

  // ---- ctx 9: every service exists, only the actors are still null
  const ctx: Ctx = {
    scene, camera, renderer, world,
    nav: first.nav, bossNav: first.bossNav, level: first.level,
    input, hud, effects, audio, net,
    enemies: null, player: null, remotes: new Map(), game,
  };

  function loadLevel(arena: boolean, key: unknown = null, force = false): void {
    const resolved = gs.mode === 'training' ? 'training' : validKey(key ?? (net.active ? lobby.map ?? settings.mapKey : settings.mapKey));
    if (!force && resolved === loadedKey && arena === loadedArena) return;
    loadedKey = resolved; loadedArena = arena;
    if (handle !== null) app.ffa.dispose();
    disposeLevel(scene, ctx.level); world.clear();
    const rebuilt = makeLevel(arena, resolved);
    ctx.level = rebuilt.level; ctx.nav = rebuilt.nav; ctx.bossNav = rebuilt.bossNav;
    if (handle !== null) { handle.level = ctx.level; handle.nav = ctx.nav; }
  }

  // ---- actors 10
  const enemies = ctx.enemies = new EnemyManager(ctx);
  const player = ctx.player = new Player(ctx);
  const legs = firstPersonLegs();
  scene.add(legs.root);
  player.motion = settings.mix.motion / 100;
  player.fov = settings.fov;
  // The characters' programs compile and first draw at the menu, not with a wave's first spawns.
  const characters = figureTemplate();
  if (characters) renderer.prewarm(characters);
  input.touch.getGrappleMode = () => player.grapple.mode;
  let touchInterrupted = false;
  const portrait = () => window.innerHeight > window.innerWidth;
  player.name = settings.name;
  function applyOptic(): void {
    for (const weapon of player.weapons) {
      if (weapon instanceof Gun && (weapon.kind === 'rifle' || weapon.kind === 'r4c')) {
        weapon.setOptic(weapon.kind === 'r4c' ? settings.r4cOptic : settings.optic);
      }
    }
    hud.setWeapon(player.weapon.name, player.weapon.hint);
    store.set(SKEY.OPTIC, settings.optic);
    store.set(SKEY.R4C_OPTIC, settings.r4cOptic);
  }
  /** A pick was saved that the player does not carry yet (`pickLoadout`). */
  let loadoutPending = false;
  /** Carry the picked loadout, if the player does not already; true if it changed. */
  function applyLoadout(): boolean {
    loadoutPending = false;
    if (player.loadout.join() === settings.loadout.join()) return false;
    player.setLoadout(settings.loadout);
    applyOptic();
    return true;
  }
  applyLoadout();
  applyOptic();
  let handsOf: HeroId | null = null;
  /** The hands in view: the player's own, or while spectating those of whoever is watched. */
  function showHands(hero: HeroId | null): void {
    if (hero === handsOf) return;
    handsOf = hero;
    paintHands(heroOf(hero));
  }
  /** The legs and hands the player sees of who they are. */
  function applyHero(): void {
    legs.wear(settings.hero);
    player.hero = settings.hero;
    player.grapple.line.wear(settings.hero);
    showHands(settings.hero);
  }
  applyHero();

  // ---- run control
  const app = { ctx, gs, lobby, scores, settings, quality, busy: false, screen: null, loadLevel, applyLook, applyOptic } as unknown as App;
  // Solo and co-op change weapons between waves; online PvP only when a match starts (`resetRun`); training any time.
  app.loadoutOpen = () => gs.mode === 'training' || !['play', 'dying', 'pause'].includes(gs.state)
    || ((gs.mode === 'solo' || app.coop.active()) && gs.intermission > 0);
  app.setHero = hero => {
    if (hero === settings.hero) return;
    settings.hero = hero;
    store.set(SKEY.HERO, hero ?? '');
    applyHero();
    app.abilities.changed();
    app.ffa.sendLook();
  };
  app.pickLoadout = kinds => {
    const valid = validLoadout(kinds);
    if (!valid) return false;
    settings.loadout = valid;
    store.set(SKEY.LOADOUT, valid.join(','));
    // Only the number keys change, so there is nothing to wait for.
    loadoutPending = !player.reorderLoadout(valid);
    return true;
  };
  app.pickups = createPickups(ctx);
  app.breakables = createBreakables(ctx, app.pickups);
  app.addScore = game.addScore;
  app.saveCheckpoint = n => { settings.checkpoint = n; store.set(SKEY.CHECKPOINT, n); };
  app.solo = createSolo(app);
  app.training = createTraining(app);
  app.abilities = createAbilities(app);
  const rifts = createRifts(app);
  app.endFocus = app.solo.endFocus;
  app.ffa = createFFA(app);
  app.coop = createCoop(app);
  app.ui = createUI(app);
  app.showScreen = app.ui.showScreen;
  // One offer per session, and only an offer: the preset never changes silently.
  let qualityOffered = false, qualityPromptT = 0;
  app.answerQualityPrompt = accept => {
    hud.setQualityPrompt(null);
    if (accept) quality.acceptLower();
  };
  teardown.push(quality.subscribe(() => {
    // Any change answers an open offer: its named preset may no longer be one step down.
    hud.setQualityPrompt(null);
    qualityPromptT = 0;
    applyQuality();
    if (app.screen) app.ui.redraw();
  }));
  effects.gore = GORE_SCALE[settings.gore];
  app.setGore = level => { settings.gore = level; store.set(SKEY.GORE, level); effects.gore = GORE_SCALE[level]; };
  app.setFov = degrees => {
    if (!Number.isFinite(degrees)) return;
    settings.fov = player.fov = clamp(Math.round(degrees), ...FOV_RANGE);
    store.set(SKEY.FOV, settings.fov);
  };
  app.setBrightness = percent => {
    if (!Number.isFinite(percent)) return;
    settings.brightness = clamp(Math.round(percent), ...BRIGHTNESS_RANGE);
    store.set(SKEY.BRIGHTNESS, settings.brightness);
  };
  app.setMusic = on => {
    settings.music = on; store.set(SKEY.MUSIC, on); audio.music(on);
  };
  app.resetRun = () => {
    if (ctx.level.breakables.some(b => !b.alive && b.kind !== 'window')) loadLevel(loadedArena, loadedKey, true);
    else restoreWindows(panes, world);
    district?.reset();
    legs.reset();
    app.abilities.reset(); rifts.reset();
    app.solo.run.reset();
    enemies.clear(); enemies.mirror = false; effects.clear(); app.pickups.clear();
    // Co-op is PvE: it keeps the solo health values.
    const online = gs.mode === 'ffa' && !app.coop.active();
    player.maxHp = online ? 110 : 120; player.regenDelay = online ? 4 : 4.5; player.regenRate = online ? 14 : 11;
    applyLoadout();
    player.reset(ctx.level.playerStart); player.name = settings.name; player.lastHitBy = player.lastHit = null;
    player.team = 0; player.shieldT = 0;
    enemies.mods.speed = enemies.mods.damage = 1; hud.setModifier(''); hud.setBoss(null); gs.boss = null;
    app.solo.endFocus(); gs.katanaStreak = 0;
    gs.score = gs.kills = gs.combo = gs.comboT = gs.wave = gs.intermission = gs.spawnT = 0; gs.queue.length = 0;
    gs.time = 0; gs.over = null; gs.teamMatch = null; gs.matchT = gs.respawnT = gs.deathT = gs.overT = 0;
    hud.setScore(0, 0); hud.setTimer(''); hud.setPvpScore(null); hud.setWave(1, 0); app.ffa.showBoard(false);
  };
  app.beginCommon = () => {
    input.clearTouch(); touchInterrupted = false;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    app.screen = null;
    audio.init(); audio.resume();
    if (!input.usingGamepad && !input.usingTouch) input.requestLock();
    if (settings.music && !audio.musicPlaying) audio.music(true);
    hud.hideScreen(); hud.setGameplayVisible(true); gs.menu = false;
  };
  app.beginSolo = (daily = false) => {
    const reset = gs.mode !== 'solo' || gs.state === 'start' || gs.state === 'dead';
    const challenge = daily || (gs.state === 'dead' && app.solo.run.daily) ? dailyChallenge() : reset ? null : app.solo.run.daily;
    gs.mode = 'solo'; loadLevel(false, challenge?.map ?? settings.mapKey); app.beginCommon();
    if (reset) {
      app.resetRun(); app.solo.run.daily = challenge;
      app.solo.startWave(challenge ? 1 : devWave > 1 ? devWave : settings.startWave);
    }
    gs.state = 'play';
  };
  // A run can start at wave 1, or at the wave after a cleared boss wave. Anything else is refused.
  const unlocked = (n: number) => n === 1 || (Number.isInteger(n) && n >= 6 && (n - 1) % 5 === 0 && n - 1 <= settings.checkpoint);
  if (!unlocked(settings.startWave)) settings.startWave = 1;
  app.setStartWave = n => { if (unlocked(n)) { settings.startWave = n; store.set(SKEY.START_WAVE, n); } };
  app.beginTraining = () => {
    gs.mode = 'training'; loadLevel(false); app.resetRun(); app.training.reset();
    app.beginCommon(); gs.state = 'play';
  };
  app.pause = () => {
    if ((gs.state !== 'play' && !(gs.mode === 'ffa' && gs.state === 'dying')) || gs.menu) return;
    input.clearTouch(); input.touch.enabled = false;
    if (gs.mode !== 'ffa') gs.state = 'pause';
    gs.menu = true; app.showScreen(gs.mode !== 'ffa' ? 'pause' : 'menu'); audio.reelLoop(false);
  };
  app.resume = () => {
    if (input.usingTouch && portrait()) { touchInterrupted = true; syncTouch(); return; }
    touchInterrupted = false; input.clearTouch(); audio.init(); audio.resume();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    app.screen = null;
    if (gs.mode === 'ffa') {
      gs.menu = false; hud.hideScreen(); hud.setGameplayVisible(true);
      if (!input.usingGamepad && !input.usingTouch) input.requestLock();
    } else if (gs.mode === 'training') { app.beginCommon(); gs.state = 'play'; }
    else app.beginSolo();
  };
  app.mainMenu = () => {
    touchInterrupted = false;
    gs.state = 'start'; gs.mode = 'solo'; gs.menu = false;
    loadLevel(false, settings.mapKey); app.resetRun(); audio.reelLoop(false); input.exitLock();
    hud.setGameplayVisible(false); app.showScreen('main');
  };

  // ---- handle 11 (also the debug surface)
  handle = {
    ctx, gs, player, enemies, net, remotes: ctx.remotes, lobby, scores, pickups: app.pickups.items,
    level: ctx.level, nav: ctx.nav, hud, effects, input, world, quality, dynamic,
    beginSolo: app.beginSolo, beginTraining: app.beginTraining, pause: app.pause, resume: app.resume, step: t => step(t),
    jumpToWave: n => {
      if (!Number.isInteger(n) || n < 1) return;
      gs.mode = 'solo'; loadLevel(false, settings.mapKey); app.beginCommon(); app.resetRun(); app.solo.startWave(n); gs.state = 'play';
    },
    loadArena: key => {
      gs.mode = 'solo'; loadLevel(true, key, true); app.resetRun(); gs.state = 'pause';
    },
    addPeer: (id, hero, team = 0) => {
      ctx.remotes.get(id)?.dispose();
      const peer = new RemotePlayer(ctx, id, id);
      peer.setTeam(team); peer.setHero(hero);
      ctx.remotes.set(id, peer);
      return peer;
    },
    dispose,
    get live() { return live; },
    get ability() { return app.abilities.state; },
  };

  // ---- listeners 12-13
  const listen = (target: EventTarget, type: string, fn: EventListener, options?: AddEventListenerOptions): void => {
    target.addEventListener(type, fn, options);
    teardown.push(() => target.removeEventListener(type, fn, options));
  };
  enemies.onKill = app.solo.onKill;
  enemies.onBoss = e => { if (gs.mode !== 'training') app.solo.onBoss(e); };
  player.onThrow = d => { if (net.active) net.broadcast('nade', d); };
  hud.onScreenClick = app.ui.screenClick;
  hud.onUiAction = app.ui.onUiAction;
  listen(canvas, 'click', () => {
    if (gs.state === 'play' && !gs.menu && !input.locked && !input.usingGamepad && !input.usingTouch) input.requestLock();
  });
  input.onLockChange = locked => {
    if (!locked && gs.state === 'play' && !gs.menu && !input.usingGamepad && !input.usingTouch) app.pause();
  };
  input.onDeviceChange = device => {
    applyLook(); syncTouch();
    hud.setDevice(device === 'gamepad', isNintendo(input.padId)); hud.setWeapon(player.weapon.name, player.weapon.hint);
    if (app.screen) app.ui.redraw();
  };
  function interruptTouch(): void {
    input.clearTouch();
    if (!input.usingTouch || !game.playing() || gs.menu) return;
    touchInterrupted = true; app.pause(); syncTouch();
  }
  const executeReady = (): boolean => !!player.sword && (gs.focus.active || gs.katanaStreak >= CHARGE_FULL) && (gs.mode !== 'ffa' || app.coop.active());
  input.touch.getExecuteReady = executeReady;
  function syncTouch(): void {
    const active = input.usingTouch;
    if (!active || !['play', 'pause', 'dying'].includes(gs.state)) touchInterrupted = false;
    if (active && portrait() && game.playing() && !gs.menu) { touchInterrupted = true; app.pause(); }
    const enabled = active && gs.state === 'play' && player.alive && !gs.menu && !touchInterrupted && !portrait() && !document.hidden;
    if (input.touch.enabled && !enabled) input.clearTouch();
    input.touch.enabled = enabled;
    hud.setMobile({ active, enabled, portrait: portrait(), interrupted: touchInterrupted,
      online: gs.mode === 'ffa', attached: player.grapple.mode === 'on', aiming: input.touch.aiming, airborne: !player.body.onGround,
      sword: !!player.sword, execute: executeReady() });
  }
  listen(window, 'blur', interruptTouch);
  listen(document, 'visibilitychange', () => { if (document.hidden) interruptTouch(); });
  listen(window, 'resize', () => { input.clearTouch(); syncTouch(); });
  listen(window, 'orientationchange', interruptTouch);
  listen(window, 'pagehide', () => {
    interruptTouch();
    if (net.active) app.ffa.leave('Connection closed when the page was interrupted. Join again to play online.');
  });
  // Ctrl crouches, so a slide while running is Ctrl+W, which closes the tab on Windows and Linux. No page can block
  // that, only ask first. Asked for that chord alone: closing the tab on purpose stays one click.
  listen(window, 'beforeunload', e => { if (input.ctrlHeld && game.playing() && !gs.menu) e.preventDefault(); });
  const wake = (): void => { audio.init(); audio.resume(); };
  listen(window, 'pointerdown', wake);
  listen(window, 'keydown', wake);

  // ---- 14
  hud.setDevice(input.usingGamepad);
  syncTouch();
  hud.setWeapon(player.weapon.name, player.weapon.hint);
  hud.setGameplayVisible(false);
  app.showScreen('main');

  // ---- frame loop
  const ring = beaconRing(scene);
  const up = new Vector3(0, 1, 0);
  const padMenu = new PadMenu(input, document);
  let roomCheck = 0;
  let lockTipT = 0.5, healT = 2, boardLatch = false;
  const fx = { hurt: 0, flash: 0, slow: 0, lowHp: 0, dusk: 0, outage: 0, storm: 0, gamma: 0 };

  function step(nowMs: number): void {
    const dt = Math.min(0.05, (nowMs - lastStep) / 1000);
    lastStep = nowMs;
    syncTouch();
    input.update(dt);
    const run = app.solo.run;
    const selected = input.upgradeChoice(gs.state === 'play' && !gs.menu ? run.offer.length : 0);
    if (selected >= 0) run.select(selected);
    if (run.canExtract && input.extractPressed()) run.extract();

    const { state } = gs;
    // With a menu up the pad works its buttons (pad-menu.ts); the keyboard's confirm and pause keys act on the screen as before.
    const padded = app.screen !== null && padMenu.update(dt, app.ui.screenClick);
    const confirm = input.pressed('jump') || input.pressed('confirm');
    if (padded) { /* The menu has it. */ }
    else if (state === 'start' || state === 'pause' || state === 'dead') {
      if (confirm || (state === 'pause' && input.pressed('pause'))) app.ui.screenClick();
    } else if (state === 'play' || (state === 'dying' && gs.mode === 'ffa')) {
      if (input.pressed('pause')) { if (gs.menu) app.resume(); else { app.pause(); input.exitLock(); } }
      else if (gs.menu && confirm) app.resume();
    }
    if (input.pressed('music')) { app.setMusic(!settings.music); hud.tip(settings.music ? 'music on' : 'music off', 1.5); }

    if (game.isOnline() && game.playing()) {
      if (input.usingGamepad) { if (input.pressed('score')) boardLatch = !boardLatch; }
      else boardLatch = input.down('score');
      app.ffa.showBoard(boardLatch && !gs.menu);
    } else boardLatch = false;

    if (gs.state === 'play' && !gs.menu && !input.locked && !input.usingGamepad && !input.usingTouch) {
      lockTipT -= dt;
      if (lockTipT <= 0) { lockTipT = 2.5; hud.tip('click to grab the mouse', 2); }
    }

    let scale = 1;
    if (gs.hitstopT > 0) { gs.hitstopT -= dt; scale = gs.hitstopScale; }
    else if (gs.focus.active) scale = EXEC_SLOW;
    const sdt = dt * scale;

    // The samurai execution: solo, training and co-op (where it slows this player's view only; the host's enemies run on).
    if (gs.state === 'play' && (gs.mode !== 'ffa' || app.coop.active())) app.solo.updateFocus(dt);
    else app.solo.endFocus();

    if (game.playing()) {
      gs.time += sdt;
      if (player.shieldT > 0) player.shieldT -= dt;
      healT -= dt;
      if (healT <= 0) {
        healT = 2;
        if (settings.music && gs.state === 'play' && !audio.musicPlaying && audio.ctx) audio.music(true);
        if (input.anyInput) audio.resume();
      }
      const b = ctx.level.bounds, pos = player.body.pos;
      if (pos.x < b.minX - 8 || pos.x > b.maxX + 8 || pos.z < b.minZ - 8 || pos.z > b.maxZ + 8 || pos.y > 150) pos.y = -100;
      if (gs.teamMatch) {
        player.dashLock = gs.teamMatch.breakLeft > 0;
        if (input.down('fire') || input.down('melee') || input.down('grenade')) player.shieldT = 0;
      }
      if (gs.state === 'play' && (gs.mode === 'solo' || app.coop.active())) {
        run.seconds += dt;
        if (player.dashCd > 0) player.dashCd -= sdt * 0.2 * run.ranks.dash;
      }
      if (gs.mode === 'solo' || app.coop.active()) {
        const elapsed = app.coop.active() ? dt : sdt;
        run.clock += elapsed;
        district?.update(ctx, run, elapsed);
      }
      player.launchReady = run.progress === 1 && run.inRange(player);
      player.update(sdt);
      rifts.update(sdt);
      app.abilities.update(app.coop.active() || gs.mode === 'ffa' ? dt : sdt);
      // Co-op enemies run on real time on every peer: hit-stop is one player's, not the party's.
      enemies.update(app.coop.active() ? dt : sdt);
      effects.update(sdt);
      app.pickups.update(sdt);
      app.ffa.update(dt, nowMs / 1000);
      if (gs.state === 'play' && gs.mode === 'solo') app.solo.update(sdt);
      // Co-op: the host runs the wave director, also while its own player is down.
      else if (app.coop.directing()) app.solo.update(dt);
      if (gs.state === 'play' && gs.mode === 'training') app.training.update(sdt);
      if (game.isOnline() && !app.coop.active()) app.pickups.arenaUpdate(dt);
      if (gs.comboT > 0) { gs.comboT -= sdt; if (gs.comboT <= 0) { gs.combo = 0; hud.setScore(gs.score, 0); } }
      if (gs.state === 'dying') {
        gs.deathT += dt;
        if (gs.mode === 'ffa') app.ffa.updateDying(dt);
        else if (gs.deathT > 1.7) { gs.state = 'dead'; app.showScreen('dead'); input.exitLock(); }
      }
    } else {
      gs.time += dt;
      if (['start', 'dead', 'lobby', 'over'].includes(gs.state)) player.idleCam(gs.time);
      effects.update(dt);
      if (net.active) app.ffa.update(dt, nowMs / 1000);
      if (gs.state === 'over') app.ffa.updateOver(dt);
    }
    input.anyInput = false;
    if (loadoutPending && app.loadoutOpen() && applyLoadout() && gs.state === 'play') hud.tip('loadout updated', 1.6);

    for (const a of ctx.level.animated) a.update(gs.time);
    audio.setListener(player.eye, player.right);
    roomCheck -= dt;
    if (gs.state === 'play' && !gs.menu && roomCheck <= 0) {
      roomCheck = 0.35;
      audio.environment(ctx.level.key, !!world.raycast(player.eye, up, 9), run.event);
    }

    const w = player.weapon;
    hud.setAmmo(w.mag, w.reserve, w.magSize, w.reloading);
    hud.setSlots(player.weapons.map((s, i) => ({ name: s.name, active: i === player.wi, ammo: s.isGun ? `${s.mag}/${s.reserve}` : '∞', empty: s.isGun && s.mag === 0 && s.reserve === 0 })));
    hud.setGrenades(player.grenades);
    const able = app.abilities.state, info = abilityOf(able.hero);
    hud.setAbility(info && game.playing() ? info.name : null, able.ready, able.active, able.active && info && 'hint' in info ? info.hint ?? '' : '');
    hud.setBreath(player.breath);
    hud.setHealth(player.hp, player.maxHp);
    hud.setSpread(w.spreadPx);
    syncTouch();
    hud.update(dt);
    // PvP shows the grapple's breath; solo, training and co-op the sword's execution gauge.
    if (game.isOnline() && !app.coop.active()) hud.setFocusMeter(game.playing(), player.breath, false, 'GRAPPLE');
    else {
      const ready = gs.focus.active || gs.katanaStreak >= CHARGE_FULL;
      const show = game.playing() && !!player.sword && ((player.holdingSword && !!player.sword.active) || gs.katanaStreak > 0 || gs.focus.active);
      hud.setFocusMeter(show, gs.focus.active ? 1 : clamp(gs.katanaStreak / CHARGE_FULL, 0, 1), ready, 'SWORD');
    }
    if (gs.boss) {
      if (gs.boss.alive) hud.setBoss(gs.boss.stats.name, gs.boss.hp / gs.boss.maxHp);
      else { hud.setBoss(null); gs.boss = null; }
    }
    app.solo.markStragglers();
    hud.setEvac(run.canExtract ? run.bonus : 0);
    run.marker();
    const training = gs.mode === 'training';
    const point = training ? app.training.next : ctx.level.pickups[run.site];
    ring.draw(game.playing() ? point : undefined, gs.time, run.progress, renderer.exposure, training ? 1.7 : 2.5);
    audio.setIntensity(clamp((enemies.alive + gs.queue.length + 2 * ctx.remotes.size) / 12, 0, 1) * (gs.intermission > 0 ? 0.25 : 1));

    fx.hurt = player.hurtFx; fx.flash = player.flashFx * settings.mix.flash / 100; fx.slow = scale < 1 ? 1 : 0;
    fx.gamma = 100 / settings.brightness - 1;
    fx.lowHp = player.alive && player.hp < 30 ? 1 - player.hp / 30 : 0;
    // An online match plays on under its menu (`app.pause`): still live for the renderer.
    renderer.setLive(game.playing() && (!gs.menu || gs.mode === 'ffa'));
    // Hidden for this render only: hit tests skip a hidden figure.
    showHands(player.watched ? player.watched.hero ?? null : settings.hero);
    const watched = app.ffa.watchedFigure();
    if (watched) watched.visible = false;
    const inRun = (gs.mode === 'solo' || app.coop.active()) && (game.playing() || gs.state === 'pause');
    const alarm = inRun && (run.event === 'blackout' || run.event === 'lockdown');
    const blend = inRun && run.clock > 0.1 ? Math.min(1, dt * 2) : 1;
    fx.outage += ((alarm ? run.event === 'blackout' ? 1 : 0.4 : 0) - fx.outage) * blend;
    fx.storm += ((inRun && run.event === 'storm' ? 1 : 0) - fx.storm) * blend;
    // A blackout eases the night a little, so at midnight it stays as readable as the night itself.
    fx.dusk = inRun ? (1 - Math.cos(run.clock * 2 * Math.PI / DAY_SECONDS)) / 2 * (1 - 0.15 * fx.outage) : 0;
    // A run's night is an evening, never a dark one: enemies must stand out at any hour (tests/worlds.readability.mjs). A
    // world that is dark by itself takes a fifth of it all.
    const { night } = ctx.level.mood ?? {}, dark = night ? 0.2 : 0.6;
    const shown = { ...fx, dusk: fx.dusk * (night ? 0.2 : 0.35), outage: fx.outage * dark, storm: fx.storm * dark };
    if (inRun) {
      const label = app.coop.active() && !net.isHost ? app.coop.state?.label : app.solo.intro.label;
      const event = run.event === 'clear' ? '' : run.event.toUpperCase();
      hud.setModifier(gs.intermission > 0 ? '' : [label, event].filter(Boolean).join(' · '));
    }
    district?.light(renderer.exposure, alarm, run.clock);
    const clouds = weather?.update(gs.time, renderer.exposure, quality.values.look === 'realistic', gs.wave, run.progress, fx.storm) ?? 0;
    renderer.cloudCover = Math.max(clouds, shown.dusk * 2.7, shown.storm * 2.1, shown.outage * 1.5);
    renderer.outage = fx.outage;
    windows?.update(gs.time, renderer.exposure, game.playing());
    renderer.relaySignal = run.progress;
    legs.root.visible = gs.state === 'play' && !gs.menu && player.alive && !player.watched && camera.rotation.x < -0.32;
    if (gs.state === 'play' && player.alive) {
      legs.update(player.body, player.yaw, player.stridePhase - Math.PI / 2, sdt, world, player.crouching, player.sliding);
    }
    renderer.render(gs.time, shown);
    if (watched) watched.visible = true;
  }

  let lastFrame = 0, lastTick = 0, fpsFrames = 0, fpsMs = 0;
  /** Frame-time bookkeeping for the FPS counter, the menu benchmark and dynamic resolution. */
  function measure(frameMs: number): void {
    fpsFrames++; fpsMs += frameMs;
    if (fpsMs >= 500) {
      if (quality.fpsCounter) hud.setFps(fpsFrames * 1000 / fpsMs);
      fpsFrames = 0; fpsMs = 0;
    }
    // Only the idle menu backdrop is a fair, repeatable load for the benchmark.
    // Anywhere else it restarts, and dynamic resolution runs as usual.
    if (benchmark && gs.state === 'start' && app.screen === 'main' && !document.hidden) {
      const missed = benchmark.add(frameMs);
      renderer.setDynamicScale(benchmark.scale);
      if (missed !== null) quality.benchmarkDone(missed);
      return;
    }
    benchmark?.reset();
    const playing = gs.state === 'play' && !gs.menu;
    if (qualityPromptT > 0 && playing && (qualityPromptT -= frameMs / 1000) <= 0) hud.setQualityPrompt(null);
    if (!quality.values.dynamicRes) {
      renderer.setDynamicScale(1);
      return;
    }
    renderer.setDynamicScale(dynamic.update(frameMs));
    const lower = quality.lowerPreset;
    if (dynamic.atFloor && playing && !qualityOffered && lower !== null) {
      qualityOffered = true;
      qualityPromptT = 20;
      hud.setQualityPrompt(lower);
    }
  }

  function frame(nowMs: number): void {
    if (disposed) return;
    rafId = requestAnimationFrame(frame);
    if (lastTick > 0 && refresh.add(nowMs - lastTick)) dynamic.retarget(targetFrameMs(quality.values.fpsTarget, refresh.ms));
    lastTick = nowMs;
    // Streaming with the GPU `MAX_FRAMES_IN_FLIGHT` frames behind: queueing more only makes every upload wait longer (render/pacing.ts).
    if (renderer.gpuBehind || !limiter.ready(nowMs)) return;
    if (lastFrame > 0) measure(nowMs - lastFrame);
    lastFrame = nowMs;
    step(nowMs);
  }
  rafId = requestAnimationFrame(frame);
  keepAlive = window.setInterval(() => { if (net.active && performance.now() - lastStep > 300) step(performance.now()); }, 250);

  // ---- teardown
  function dispose(): void {
    if (disposed) return;
    disposed = true;
    live--;
    cancelAnimationFrame(rafId);
    window.clearInterval(keepAlive);
    for (const remove of teardown) remove();
    teardown.length = 0;
    app.ffa.dispose();
    for (const remote of ctx.remotes.values()) remote.dispose();
    ctx.remotes.clear();
    net.leave();
    input.dispose();
    player.disposeWeapons();
    audio.dispose();
    enemies.clear();
    effects.clear();
    effects.setRealistic(null);
    app.pickups.clear();
    disposeLevel(scene, ctx.level);
    world.clear();
    hud.dispose();
    legs.root.removeFromParent();
    ring.dispose();
    district?.dispose(); weather?.dispose(); windows?.dispose();
    renderer.dispose();
  }

  return handle;
}
