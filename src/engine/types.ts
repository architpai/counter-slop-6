/**
 * Shared shapes that cross module boundaries.
 *
 * This is `docs/ARCHITECTURE.md` §5 made executable. That document stays the
 * prose source of truth; when the two disagree, the document is right and this
 * file has a bug.
 *
 * Modules still written in JavaScript appear below as `UNPORTED`. That is
 * deliberate: `unknown` makes every use a compile error, so a phase cannot
 * quietly depend on a module it has not converted yet. Grep `UNPORTED` for the
 * remaining work.
 */
import type { HeroId } from './heroes';
import type * as THREE from 'three';
import type { Body, Box, World } from './physics';
import type { NavGrid } from './nav';
import type { OnlineMode, Team, TeamMatch } from './game/team-rules';
import type { SurfKey } from './render/palette';
import type { MaterialTag } from './render/surfaces';
import type { SurfaceOverlay } from './render/impacts';

// Ported subsystems: real types.
export type { Renderer } from './render/index';
export type { Effects } from './effects';
export type { Audio } from './audio';
export type { Input } from './input';
export type { HudView } from './hud/view';

import type { Renderer } from './render/index';
import type { Effects } from './effects';
import type { Audio } from './audio';
import type { Input } from './input';
import type { HudView } from './hud/view';

/** A module that has not been converted yet. Replace with a real import type. */
type UNPORTED = unknown;

export type Player = import('./player/index').Player; // player/index.ts  — phase 4
export type Weapon = import('./weapons/index').Weapon; // weapons/index.ts — phase 4
export type EnemyManager = import('./enemies/index').EnemyManager; // enemies/index.ts  — phase 5
export type EnemyType = import('./enemies/types').EnemyType; // enemies/types.ts  — phase 5
export type RemotePlayer = import('./players').RemotePlayer; // players.ts        — phase 5
export type Net = import('./net').Net; // net.ts            — phase 5

// ---------------------------------------------------------------- 5.1 context

/**
 * Built by `boot` and handed to every subsystem constructor.
 *
 * `level` and `nav` are replaced on every level rebuild. Read them off `ctx`
 * each time you need them; never cache either across a frame.
 */
export interface Ctx {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: Renderer;
  world: World;
  nav: NavGrid;
  /** The same grid at boss clearance; bosses path on it and boss spawns are checked against it. */
  bossNav: NavGrid;
  level: Level;

  input: Input;
  hud: HudView;
  effects: Effects;
  audio: Audio;
  net: Net;

  /** Assigned after their own construction, so null during boot. */
  enemies: EnemyManager | null;
  player: Player | null;
  remotes: Map<string, RemotePlayer>;

  game: GameHooks;
}

// ------------------------------------------------------------------ 5.2 hooks

export type GameStateName = 'start' | 'lobby' | 'play' | 'pause' | 'dying' | 'dead' | 'over';
export type GameMode = 'solo' | 'ffa' | 'training';

export interface PlayerHit {
  player: RemotePlayer;
  part: string;
  dist: number;
  point: THREE.Vector3;
}

/**
 * What `boot` provides to everyone else. Every hook is always present; the
 * offline versions are no-ops or return empty results, so callers never have to
 * check for existence.
 */
export interface GameHooks {
  hitstop(duration: number, scale: number): void;
  addScore(points: number, label?: string | null): void;
  /** Add to the sword's execution gauge (game/execution.ts); absent where there is none. */
  charge?(amount: number): void;
  onPlayerDeath(): void;

  /** Local player first, then remotes. */
  targets(): Target[];
  canHurt(t: Target): boolean;
  raycastPlayers(o: THREE.Vector3, d: THREE.Vector3, max: number): PlayerHit | null;
  playersInArc(pos: THREE.Vector3, dir: THREE.Vector3, range: number, cosHalf: number): RemotePlayer[];
  hitPlayer(t: RemotePlayer, damage: number, info: HitInfo): void;
  cutRopes(eye: THREE.Vector3, dir: THREE.Vector3, range: number): boolean;
  onShot(end: THREE.Vector3): void;

  breakHit(prop: Breakable, damage: number, point: THREE.Vector3, dir: THREE.Vector3): void;
  breakablesInArc(pos: THREE.Vector3, dir: THREE.Vector3, range: number, cosHalf: number): Breakable[];
  blastBreakables(center: THREE.Vector3, radius: number): void;
  /** How far along a shot something a character put up stops it (game/abilities.ts), or null; absent where there are none. */
  barrier?(from: THREE.Vector3, dir: THREE.Vector3, max: number, own?: boolean): number | null;

  readonly state: GameStateName;
  readonly mode: GameMode;
  isOnline(): boolean;
  inMatch(): boolean;
  playing(): boolean;
}

// ----------------------------------------------------------------- 5.3 target

/** Anything an enemy or a blast can hurt: the local player and every remote. */
export interface Target {
  alive: boolean;
  name: string;
  body: Pick<Body, 'pos' | 'vel' | 'halfW' | 'height' | 'onGround'>;
  /**
   * The five below are `readonly` because every implementation backs them with
   * a getter. Declared mutable, TypeScript would happily typecheck a write
   * through a `Target` reference that throws at runtime.
   */
  readonly isLocal: boolean;
  /** Feet + height * 0.55. A live vector: copy it before storing. */
  readonly center: THREE.Vector3;
  readonly eye: THREE.Vector3;
  readonly forward: THREE.Vector3;
  readonly right: THREE.Vector3;
  /** Speed of travel. Remote players always report 0. */
  readonly speed: number;
  /** Down sights / trigger held. Enemies read these as "busy" cues. */
  readonly aiming: boolean;
  readonly firing: boolean;
  /** Local: 0.95 while guarding and off cooldown, else 0. Remote: always 0. */
  readonly blockRadius: number;
  takeDamage(amount: number, from?: THREE.Vector3 | null): void;
  knockback(dir: THREE.Vector3, amount: number): void;
  /** Remote players always return false. */
  tryDeflect(p: Projectile): false | { perfect: boolean; returned: boolean };
  tryBlockMelee(e: Enemy): boolean;
}

// -------------------------------------------------------------------- 5.4 hit

export type HitPart =
  | 'head' | 'torso' | 'hips' | 'armL' | 'armR' | 'foreL' | 'foreR'
  | 'legL' | 'legR' | 'shinL' | 'shinR' | 'shield' | 'blade';

export type DamageSource =
  | 'r4c' | 'rifle' | 'shotgun' | 'sniper' | 'revolver' | 'pistol' | 'lmg' | 'melee' | 'wave' | 'focus'
  | 'deflect' | 'blast' | 'fall' | 'grenade';

/** One record for every damage event, from any source, to any victim. */
export interface HitInfo {
  point?: THREE.Vector3;
  /** Unit direction the damage travelled. */
  dir?: THREE.Vector3;
  part?: HitPart | string;
  source?: DamageSource | string;
  /** True only when `part === 'head'`. */
  crit?: boolean;
  /** Ray entry distance, for gun falloff. */
  dist?: number;
  /** Melee swing side, +1 or -1. */
  slashDir?: number;
  /** Co-op: the peer id of the attacker, when it is not this machine's player. */
  by?: string | null;
  /** Co-op: the explosion scale of a fuse detonation, so a mirror can repeat it. */
  boom?: number;
}

/** `player.lastHit`, used for kill credit. */
export interface LastHit {
  from: THREE.Vector3 | null;
  crit: boolean;
  amount: number;
  src: string;
}

// ---------------------------------------------------------------- 5.5 physics

export interface BoxData {
  /** Top face is not a nav surface. */
  noNav?: boolean;
  /** See-through: rays, vision and particles pass. */
  noShoot?: boolean;
  /** Grapple rays pass. */
  noGrapple?: boolean;
  /** Free label. Read by nobody. */
  tag?: unknown;
  /** Back-reference set by `level` for prop colliders. */
  breakable?: Breakable;
  /**
   * What the collider's piece is made of and its flat-palette key, written by
   * the level builder (R5): a bullet's impact and hole follow them
   * (render/impacts.ts). Absent on boxes nothing visible stands for.
   */
  material?: MaterialTag;
  surf?: SurfKey;
  /** Visible pieces with no collider laid on this one's faces (a path on the lawn): a hit under one shows it. */
  overlays?: SurfaceOverlay[];
}

export interface RayHit {
  dist: number;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  box: Box;
}

/** Predicate form used by raycast callers to skip boxes. */
export type BoxFilter = (box: Box) => boolean;

// ------------------------------------------------------------------ 5.6 level

export type LevelKey = 'downtown' | 'arcade' | 'outpost' | 'gravehollow' | 'mexico' | 'house' | 'shibuya' | 'training';
/** The three worlds the characters and enemies come from; Downtown is where they all leak in (level/kits.ts). */
export type WorldStyle = 'gamer' | 'military' | 'horror';

/** Sky and light colours a level asks the renderer for. Missing fields keep the default. */
export interface Mood {
  horizon?: number;
  zenith?: number;
  fog?: number;
  sun?: number;
  sunIntensity?: number;
  hemiIntensity?: number;
  hemiSky?: number;
  hemiGround?: number;
  /** Linear fog range in metres, before the view-distance setting scales it. */
  fogNear?: number;
  fogFar?: number;
  /** Draw a sun disc and glow in the sky dome. */
  sunDisc?: boolean;
  /** It is night there already: a run's own nightfall, a storm and a blackout only touch it, or nobody could see. */
  night?: boolean;
  /**
   * Towards the sun, any length: the disc and the shadow-casting light both use
   * it. Keep it 30° or more above the horizon, or shadows outgrow the shadow box
   * (Shibuya's blue hour is 10° up, but its sun is weak on Low and absent on the
   * realistic tiers).
   */
  sunDir?: readonly [number, number, number];
  /** Colour grade in the composite pass. */
  grade?: Grade;
  /**
   * Realistic tiers: the folder under `public/sky/` with this map's Blender sky
   * (tools/blender/sky.py), rendered for `sunDir`. It replaces the gradient,
   * the sun and hemisphere colours and the fog colour on those tiers.
   */
  sky?: string;
  /** The realistic tiers' own exposure and grade (the Blender skies are clear daylight, bar Shibuya's blue hour). */
  realistic?: {
    /** Exposure in stops on top of the default (render/index.ts REAL_EXPOSURE), per map mood. */
    exposure?: number;
    /** The kit's signs glow with their own atlas at this strength (lit shop signs at night); none without it. */
    signGlow?: number;
    /**
     * A fill on what the probe grid lights (the figures, the gun, the props): its floors, a share of the open sky's
     * light (render/materials.ts `GRID_FLOOR`), times this. 1 without it; a night map's exposure is far down, and
     * without fill the gun and the enemies away from the neon read as black.
     */
    fill?: number;
    /** 0..1: how much of the night's edge light (render/materials.ts `NIGHT_RIM`) figures keep by day, for a map that is always dark. */
    rim?: number;
    grade?: Grade;
    /** Aerial perspective and light shafts (R8, render/atmosphere.ts); none without it. */
    atmosphere?: Atmosphere;
  };
}

/**
 * A map's haze on the realistic tiers (R8, render/atmosphere.ts): density
 * `haze × exp(−falloff × (y − base))` per metre, from `start` metres out.
 */
export interface Atmosphere {
  /** Density per metre at the base height. */
  haze: number;
  /** Per metre of height: the haze thins by e over 1 / falloff metres up. */
  falloff: number;
  /** Height of the haze's base (the map's ground), metres; 0 by default. */
  base?: number;
  /** No haze nearer than this, so the play space's grunts keep the linear fog's clarity. */
  start: number;
  /** The fog colour's brightening straight towards the sun, as a share of its brightness, in the sun's hue. */
  glow: number;
  /** Light shafts' strength (Graphics → Light shafts); 0 draws none on this map. */
  shafts: number;
}

/** A gentle per-mood colour grade, applied after tone mapping. Neutral is 0 / 1 / 1 / 1. */
export interface Grade {
  /** Added to the shadows, per channel, in the grade's square-root space: black stays black. */
  lift: readonly [number, number, number];
  /** Multiplies the highlights, per channel. */
  gain: readonly [number, number, number];
  saturation: number;
  contrast: number;
}

export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface GrappleMover {
  mesh: THREE.Object3D;
  radius: number;
}

export interface Animated {
  mesh: THREE.Object3D;
  update(time: number): void;
}

export type BreakableKind = 'potS' | 'potL' | 'crate' | 'barrel' | 'cactus' | 'pinata' | 'window' | 'bench' | 'partition';

export interface Breakable {
  /** Index in `level.breakables`. */
  id: number;
  kind: BreakableKind;
  /** Its meshes. Children become debris on break. */
  group: THREE.Group;
  hp: number;
  /** Centre: base + height / 2. */
  pos: THREE.Vector3;
  alive: boolean;
  /** TONE id for its burst and debris tint. */
  tone: number;
  /** Its collider, removed on break. */
  box: Box;
}

/** One level mesh in the surface palette (render/surfaces.ts). */
export interface LevelSurface {
  mesh: THREE.Mesh;
  surf: SurfKey;
  /**
   * What the mesh is made of: one tag per geometry group, in group order, or
   * a single tag for a mesh without groups. Null marks a flat-only group,
   * hidden on the realistic tiers (`BuildOpts.flatOnly`).
   */
  materials: readonly (MaterialTag | null)[];
  /**
   * Part of the fixed level: the merged pieces and the fixed separate ones.
   * These carry the baked lighting on the realistic tiers (render/lightmap.ts);
   * movers and breakable props do not, and take the probe grid like characters.
   */
  static: boolean;
  /** A piece the level moves (the drones, `BuildOpts.moving`): it casts no shadow on the realistic tiers. */
  moving?: boolean;
  /** It glows (`BuildOpts.glow`): unlit on Low, emissive at this strength on the realistic tiers. */
  glow?: number;
  /** How strongly it lights the bake (`BuildOpts.light`); `glow` without it. */
  light?: number;
  /**
   * Drawn on the realistic tiers only (`BuildOpts.realOnly`: bevelled trim,
   * kerbs, backdrops); Low hides the whole mesh, so it looks as it always did.
   */
  realOnly?: boolean;
  /**
   * The realistic tiers' vertex colours (linear, per vertex of the geometry:
   * per-building tints, the rock shells' strata), absent where all are
   * white. Kept here, off the geometry: the renderer puts them on when a
   * realistic look first goes on, so Low never uploads them.
   */
  colours?: Float32Array;
}

type Vec3 = readonly [number, number, number];

/** Which kit a map dresses with (tools/blender/props/, `public/props/<family>.glb`). */
export type PropFamily = 'downtown' | 'house' | 'mexico' | 'japan';

/**
 * One piece of the realistic tiers' detail kit on a map (docs/VISUALS.md,
 * R6), placed by the map's dressing (level/dressing.ts). Visual only: no
 * collider, no nav surface, nothing a bullet or a grapple hits.
 */
export interface PropPlacement {
  /** The kit piece's name in `render/prop-assets.json`. */
  piece: string;
  x: number;
  y: number;
  z: number;
  /** Radians about +y. */
  yaw: number;
  /** Per axis, in the piece's own frame. */
  scale: Vec3;
  /** An sRGB colour multiplied over the piece's own colours (paint variety); white keeps them. */
  tint: number;
  /** Signs and posters: the `signs` atlas cell their face shows. */
  cell: number;
}

/** A sagging cable between two points (power and phone lines, bunting strings), made at load. */
export interface CablePlacement {
  from: Vec3;
  to: Vec3;
  /** How far the middle hangs below the straight line, in metres. */
  sag: number;
  radius: number;
}

/**
 * A grime decal (V16): a quad of the `grime` atlas laid on a level face,
 * multiplied over it (white leaves the face as it is), so it darkens the
 * lit surface under it whatever the light.
 */
export interface DecalPlacement {
  /** The `grime` atlas cell. */
  cell: number;
  /** Middle of the quad on the face. */
  x: number;
  y: number;
  z: number;
  /** The face it lies on, by its outward normal. */
  facing: '+x' | '-x' | '+y' | '+z' | '-z';
  width: number;
  height: number;
  /** Turn in the face's plane, radians (ground decals). */
  turn: number;
  /** 0-1: how far towards the cell's full darkness. */
  strength: number;
}

/** A map's realistic-tier dressing: what `render/props.ts` builds once its kit has streamed in. */
export interface LevelDressing {
  family: PropFamily;
  props: PropPlacement[];
  cables: CablePlacement[];
  decals: DecalPlacement[];
}

export interface DisplayPanel {
  reflection?: 'left' | 'right';
  skyline?: boolean;
  x: number; y: number; z: number; yaw: number; width: number; height: number;
  colour: 'cyan' | 'magenta' | 'violet' | 'accent';
}

/** Two places the glitch joined (game/rifts.ts): step into one, come out of the other, facing its way. Players only. */
export interface Rift {
  a: THREE.Vector3;
  b: THREE.Vector3;
  /** The way each end lets a player out, radians about +y (0 looks down -z, as a player's yaw does). */
  yawA: number;
  yawB: number;
  style: WorldStyle;
}

/** A pad that throws a player: where it lies, how far from its middle it works, and the speed it gives. */
export interface BouncePad {
  pos: THREE.Vector3;
  radius: number;
  velocity: THREE.Vector3;
}

export interface Level {
  rifts?: Rift[];
  pads?: BouncePad[];
  displays?: DisplayPanel[];
  windows?: { min: THREE.Vector3; max: THREE.Vector3 }[];
  key: LevelKey;
  arena: boolean;
  playerStart: THREE.Vector3;
  bounds: Bounds;
  /** Ground enemy spawn points. */
  spawns: THREE.Vector3[];
  /** AIMBOT's authored position and stair route. No geometry is added by these markers. */
  bossPerch?: { position: THREE.Vector3; route: THREE.Vector3[] };
  /** Sniper perches. */
  snipers: THREE.Vector3[];
  pickups: THREE.Vector3[];
  /** Fixed grapple anchors. */
  rings: THREE.Vector3[];
  /** FFA spawns. Empty means fall back to `spawns`. */
  arenaSpawns: THREE.Vector3[];
  /** Built, read by nobody. */
  teamSpawns: THREE.Vector3[][];
  /** Moving grapple targets (drones). */
  movers: GrappleMover[];
  animated: Animated[];
  /** Stable breakable IDs for live play and late joins. */
  breakables: Breakable[];
  /** Everything to remove on rebuild. */
  meshes: THREE.Object3D[];
  /**
   * Every mesh in the flat surface palette, with what it is made of: the
   * renderer gives each the look in force (Low's surface colour, or the
   * realistic tiers' textured material for the tag).
   */
  surfaces: LevelSurface[];
  /**
   * The realistic tiers' kit props, cables and grime (R6, V16); null where a
   * map has none (training). Made on its first read (level/index.ts: the
   * renderer reads it on a realistic look's first frame), so a device that
   * stays on Low never makes its tables.
   */
  readonly dressing: LevelDressing | null;
  /** Directional-light shadow fit. */
  shadow: { center: THREE.Vector3; radius: number };
  mood?: Mood;
}

// ----------------------------------------------------------------- 5.7 pickup

export interface Pickup {
  /** Host-assigned online, local counter offline. Both start at 1. */
  id: number;
  kind: 'ammo' | 'health';
  mesh: THREE.Object3D;
  /** spot.y + 0.6 */
  baseY: number;
  /** Bob phase, uniform [0, 6) at spawn. */
  phase: number;
  /** 45 s. Only the host, or an offline game, ages it. */
  life: number;
}

// ------------------------------------------------- 5.8 enemies & projectiles

export type EnemyKind =
  | 'grunt' | 'rusher' | 'heavy' | 'sniper' | 'shield' | 'bomber' | 'flyer'
  | 'medic' | 'breacher' | 'carrier' | 'turret' | 'packleader' | 'smoker' | 'rubberbander' | 'sapper' | 'parry'
  | 'boss' | 'hitbox' | 'lagspike' | 'aimbot' | 'ragequit' | 'moderator';

export type EnemyState = 'spawn' | 'hunt' | 'stunned' | 'dead';

/** The cross-module surface only. Full field list in `enemies.md` §3.1. */
export interface Enemy {
  id: number;
  type: EnemyKind | string;
  /** Catalogue row: name, hp, speed, score, scale, boss, flying, tone. */
  stats: EnemyType;
  hp: number;
  maxHp: number;
  alive: boolean;
  state: EnemyState;
  body: Body;
  /** Torso world position. A live vector: copy it before storing. */
  center: THREE.Vector3;
  yaw: number;
  root: THREE.Group;
}

export interface Projectile {
  id: number;
  pos: THREE.Vector3;
  prev: THREE.Vector3;
  vel: THREE.Vector3;
  damage: number;
  owner: Enemy | null;
  life: number;
  deflected: boolean;
  tone: number;
  thickness: number;
  /** Spawn point, used as the "hit from" position. */
  origin: THREE.Vector3;
  blast: boolean;
}

// --------------------------------------------------------------- 5.9 network

/** Every message on the wire is exactly this object. */
export interface Envelope {
  /** Message type. */
  t: string;
  d: unknown;
  /**
   * Set by the host on everything it sends (except `refused`), and on relayed
   * copies, where it is the original sender.
   */
  from?: string;
  /** client -> host -> that client. */
  to?: string;
  /** A client asking the host to forward to everyone else. */
  relay?: boolean;
}

/**
 * Local state packet `ps`: a flat number array, broadcast every third network
 * tick while in a match.
 *
 * | Index    | Field                        | Quantisation                  |
 * |----------|------------------------------|-------------------------------|
 * | 0,1,2    | body position x, y (feet), z | 2 dp                          |
 * | 3        | yaw                          | 2 dp                          |
 * | 4        | pitch                        | 2 dp                          |
 * | 5        | weapon index                 | int 0..4                      |
 * | 6        | flag bits                    | int, see `PS_FLAG`            |
 * | 7        | health                       | rounded int                   |
 * | 8,9,10   | velocity x, y, z             | 1 dp                          |
 * | 11,12,13 | grapple hook x, y, z         | 1 dp, only while grappling    |
 *
 * Decode velocity only if `length > 10`, and the hook only if the grappling bit
 * is set *and* `length > 13`. A packet from an unknown id is dropped.
 */
export type StatePacket = number[];

export const PS_FLAG = {
  CROUCHING: 1,
  SLIDING: 2,
  BLOCKING: 4,
  AIMING: 8,
  ON_GROUND: 16,
  FIRING: 32,
  ALIVE: 64,
  GRAPPLING: 128,
  PARRY_WINDOW: 256,
  /** A sword slash is under way. */
  MELEE: 512,
  /** The slash's blade cuts bullets now (`Player.slashCutting(true)`). */
  CUTTING: 1024,
} as const;

/** A remote snapshot pair used for interpolation. `t` is local arrival time. */
export interface Snap {
  p: THREE.Vector3;
  yaw: number;
  pitch: number;
  t: number;
}

/** Table order is insertion order; display order is kills desc, deaths asc. */
export interface ScoreRow {
  id: string;
  name: string;
  kills: number;
  deaths: number;
}

export interface Lobby {
  mode: OnlineMode;
  teams: Record<string, Team>;
  /** Peer id -> the character they look like (heroes.ts); missing for the plain operator. */
  heroes: Record<string, HeroId>;
  /** Peer id -> name, insertion ordered. */
  players: Map<string, string>;
  hostId: string | null;
  isPublic: boolean;
  status: string;
  code: string | null;
  /** Null until the host sets one. */
  map: string | null;
}

// ----------------------------------------------------------- 5.10 weapon state

/** Player -> weapon, once per frame. */
export interface WeaponState {
  fire: boolean;
  firePressed: boolean;
  /** Gun ADS; the sword's guard. */
  aim: boolean;
  reloadPressed: boolean;
  /** The melee key: draw the sword, if the loadout has one, and slash. */
  meleePressed: boolean;
  sprinting: boolean;
  grounded: boolean;
  /** Horizontal speed. */
  speed: number;
  sliding: boolean;
  /** Radians this frame, with invert already applied. */
  lookDelta: { x: number; y: number };
  /** -1..1 */
  strafe: number;
  bobPhase: number;
  bobAmt: number;
  /** clamp(-landDipSpring.value * 0.08, -0.5, 0.5) */
  landDip: number;
  /** 1 while sliding, else 0. */
  slideTilt: number;
  /** True when the player is dead. */
  blockFire: boolean;
}

// ------------------------------------------------------------ 5.11 game state

export interface FocusState {
  active: boolean;
  [key: string]: unknown;
}

export interface GameState {
  state: GameStateName;
  mode: GameMode;
  /** An overlay is open while `state === 'play'`. */
  menu: boolean;
  /** Game clock: += sdt while playing, += dt otherwise. */
  time: number;
  hitstopT: number;
  hitstopScale: number;
  wave: number;
  score: number;
  combo: number;
  comboT: number;
  kills: number;
  intermission: number;
  queue: string[];
  spawnT: number;
  maxAlive: number;
  deathT: number;
  focus: FocusState;
  katanaStreak: number;
  boss: Enemy | null;
  respawnT: number;
  matchT: number;
  teamMatch: TeamMatch | null;
  over: { id: string; name: string } | null;
  overT: number;
}

export const FFA = {
  KILL_TARGET: 20,
  TIME_LIMIT: 480,
  RESPAWN_DELAY: 3.5,
} as const;

export const MAX_GRENADES = 5;

// --------------------------------------------------------------- 5.12 storage

/**
 * Every value is a string in `localStorage`, read and written only by `boot`
 * through `util.store`.
 */
export type StorageKey =
  | 'cs6_map'
  | 'cs6_best'
  | 'cs6_music'
  | 'cs6_name'
  | 'cs6_sens'
  | 'cs6_invert';
