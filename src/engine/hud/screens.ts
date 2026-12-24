import type { RifleOptic } from '../weapons/stats';
import type { GfxValues, PresetChoice, PresetName } from '../render/quality';
import type { OnlineMode, Team } from '../game/team-rules';

/**
 * Screen models: the data half of the menus. The rendering half is React, in
 * `src/components/hud/Screens.tsx`; nothing here may import it, because the
 * engine must stay free of React.
 */

/**
 * Every `data-act` value these screens emit. A cross-module contract: `game/ui`
 * keys its handler table off exactly this set, so a typo here is a dead button.
 */
export const UI_ACTIONS = [
  'start', 'daily', 'extract', 'online', 'back', 'quickPlay', 'create', 'join', 'joinCode',
  'visibility', 'name', 'pickMap', 'onlineMode', 'team', 'mainMenu', 'startMatch',
  'leave', 'leaveMatch', 'sens', 'touchSens', 'resume', 'acogSens', 'sniperSens', 'optic', 'r4cOptic', 'loadout', 'loadoutSet', 'hero', 'training', 'upgrade', 'mix', 'fov', 'brightness', 'invert', 'music', 'gore',
  'gfxPreset', 'gfx', 'gfxFps', 'gfxReset', 'gfxLower',
  'startWave',
] as const;

export type UiAction = (typeof UI_ACTIONS)[number];

// ------------------------------------------------------------- screen models

export interface MapChoice { key: string; name: string; blurb: string }
export interface LobbyPlayer { id: string; name: string; host: boolean; self: boolean; team?: Team; hero?: string | null }
export interface OnlineInfo {
  mode?: OnlineMode;
  teamScores?: [number, number];
  selfTeam?: Team;
  status?: string;
}

/** One weapon the loadout picker offers. */
export interface LoadoutChoice {
  /** The `loadout` action's value, and one entry of a `loadoutSet` value. */
  kind: string;
  name: string;
  role: string;
  /** Movement speed while held, percent of the base. */
  speed: number;
}
export interface WeaponSettingsModel {
  /** The character the player looks like (heroes.ts), null for the plain operator; the `hero` action's value, or '' for none. */
  hero?: string | null;
  optic: RifleOptic; r4cOptic: RifleOptic;
  /** Every weapon on offer, in order. */
  choices?: LoadoutChoice[];
  /**
   * The slots in order, `LOADOUT_SIZE` of them: slot 1 is key 1. A slot is null while a pick is
   * under way. The picker sends the whole list back as `loadoutSet`: kinds joined by commas, an
   * empty slot as an empty entry (`sniper,,sword`).
   */
  loadout?: (string | null)[];
  /** When the pick takes effect, or how many are left to pick. */
  loadoutNote?: string;
}
/** The Graphics section. `gfx` actions carry `key:value`, for example `shadows:high`. */
export interface GfxModel {
  choice: PresetChoice;
  /** What Auto resolves to on this device, shown as "Auto (High)". */
  auto: PresetName;
  values: GfxValues;
  fpsCounter: boolean;
  /** False: this GPU draws no soft particles with MSAA on (render/index.ts `msaaDepthReadable`); the smoke dithers. */
  msaaSoft?: boolean;
}
export const MIX_DEFAULTS = { musicVolume: 100, effectsVolume: 100, ambience: 65, motion: 100, flash: 100 };
/** The hip-fire field of view's range, vertical degrees: 91 to 125 across a 16:9 screen. */
export const FOV_RANGE = [60, 95] as const;
/** The brightness setting's range, percent. */
export const BRIGHTNESS_RANGE = [70, 150] as const;
export type Mix = typeof MIX_DEFAULTS;
export interface LookModel {
  mix?: Mix;
  sens: number; acogSens: number; sniperSens: number; touchSens?: number; touch?: boolean;
  /** Vertical field of view in degrees, and brightness in percent (100 leaves the picture alone). */
  fov?: number; brightness?: number;
  invert: boolean; music: boolean; confirmKey: string;
  /** How much blood (effects.ts `Gore`). */
  gore?: 'off' | 'reduced' | 'full';
  gfx: GfxModel;
}
export interface MainModel extends LookModel, WeaponSettingsModel {
  daily?: import('../game/daily').Daily;
  results?: import('../game/daily').Result[];
  best: number; checkpoint: number; startWave: number; mapKey: string;
  maps: MapChoice[];
}
export interface LobbyModel extends WeaponSettingsModel {
  mode?: OnlineMode;
  code: string; isPublic: boolean; isHost: boolean; mapKey: string;
  maps: MapChoice[];
  players: LobbyPlayer[];
  status: string;
  /** Co-op host only: the checkpoints the start-wave selection offers. */
  checkpoint?: number; startWave?: number;
}
export interface OnlineModel { name: string; isPublic: boolean; status: string; busy: boolean;
                               code: string; mode?: OnlineMode }
export interface PauseModel extends LookModel, WeaponSettingsModel {
  wave: number; score: number; training: boolean;
  /** The map's key, and its name if it is on the picker. */
  world?: string; place?: string;
}
export interface MenuModel extends LookModel, WeaponSettingsModel, OnlineInfo { code: string; rows: BoardRow[] }
export interface DeadModel   { extracted?: boolean; bonus?: number; daily?: boolean; specialties?: string[];
                               waves: number; cleared?: number; seconds?: number; streak?: number; objectives?: number; kills: number; score: number; best: number;
                               newBest: boolean; checkpoint: number; startWave: number;
                               confirmKey: string }
export interface OverModel extends OnlineInfo { youWin: boolean; winnerName: string; rows: BoardRow[] }
export interface BoardModel extends OnlineInfo { rows: BoardRow[]; code: string }
/** Solo: top 3 + self. Teams: team scores, objective status and self K/D. */
export interface PvpModel extends OnlineInfo { rows: BoardRow[]; selfId: string }
export interface BoardRow { id: string; name: string; kills: number; deaths: number; self: boolean; team?: Team }

export interface MatchOnModel extends OnlineInfo { confirmKey: string }

/**
 * What `hud.showScreen` carries: which screen, and the data it draws itself
 * from. The engine never builds markup; React picks the component off `kind`.
 */
export type ScreenView = {
  /** The map the screen is about: its colours and its picture (Backdrop.tsx). */
  world?: string;
  /** The player turned motion or flashes down: the menus' glitch holds still. */
  calm?: boolean;
} & (
  | { kind: 'main'; model: MainModel }
  | { kind: 'online'; model: OnlineModel }
  | { kind: 'lobby'; model: LobbyModel }
  | { kind: 'pause'; model: PauseModel }
  | { kind: 'menu'; model: MenuModel }
  | { kind: 'matchOn'; model: MatchOnModel }
  | { kind: 'dead'; model: DeadModel }
  | { kind: 'over'; model: OverModel });
