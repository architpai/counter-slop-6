'use client';

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactNode, RefObject } from 'react';
import { CharacterStage } from './CharacterStage';
import { ControlEditor } from './ControlEditor';
import { Glitch, worldNumber } from './Backdrop';
import { KEYBOARD_ROWS, NINTENDO_ROWS, PAD_ROWS } from '@/engine/hud/labels';
import { HEROES, heroOf } from '@/engine/heroes';
import { abilityOf } from '@/engine/abilities';
import type { AbilityInfo } from '@/engine/abilities';
import { ONLINE_MODES, TEAM_NAMES, isTeam, isTeamMode } from '@/engine/game/team-rules';
import type { OnlineMode } from '@/engine/game/team-rules';
import { playerCap } from '@/engine/game/coop-rules';
import type {
  BoardModel, BoardRow, DeadModel, GfxModel, LobbyModel, LobbyPlayer, MainModel, MatchOnModel, MenuModel,
  OnlineInfo, OnlineModel, OverModel, PauseModel, PvpModel, ScreenView, UiAction, LookModel, WeaponSettingsModel,
} from '@/engine/hud/screens';
import { BRIGHTNESS_RANGE, FOV_RANGE } from '@/engine/hud/screens';
import { ANTIALIAS_SPEC } from '@/engine/render/quality';
import type { GfxValues, PresetChoice } from '@/engine/render/quality';

/**
 * The rendering half of the menus. Models come from the engine through
 * `hud.showScreen`; every control reports back through one `onAction` prop, so
 * there is no click delegation and no markup string anywhere in the path.
 */
export type Act = (act: UiAction, value: string | null, ev: Event) => void;

/** The id every screen's `<h1>` carries, so the panel can label itself. */
export const SCREEN_TITLE_ID = 'hud-screen-title';
/** The pad in use has Nintendo's button names. */
export const NintendoPad = createContext(false);

// ------------------------------------------------------------------- helpers

const count = (value: number): number => Number.isFinite(value) ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(value))) : 0;
const list = <T,>(value: T[] | undefined): T[] => Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : [];
const sorted = (rows: BoardRow[]): BoardRow[] => list(rows).slice().sort((a, b) => count(b.kills) - count(a.kills) || count(a.deaths) - count(b.deaths));
const modeChoice = (mode?: OnlineMode) => ONLINE_MODES.find(choice => choice.key === mode) ?? ONLINE_MODES[0];
const TEAMS = [0, 1] as const;

/** The subset of any model that `Settings` renders. */
type SettingsModel = LookModel;
/** The subset of any model that `Maps` renders. */
type MapsModel = Pick<MainModel, 'maps' | 'mapKey'>;

const BOLD = /<(b|strong)>([\s\S]*?)<\/\1>/gi;

/** A slider's filled share as `--fill`, which the poster track paints in yellow. */
const fill = (value: number, min: number, max: number): CSSProperties =>
  ({ '--fill': `${Math.min(100, Math.max(0, (value - min) / (max - min) * 100))}%` }) as CSSProperties;

/**
 * The one bold-markup renderer: control rows and engine tips are plain text
 * with `<b>` in it. Anything else stays literal text — no HTML is parsed.
 */
export function Bold({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(BOLD)) {
    const at = match.index ?? last;
    if (at > last) parts.push(text.slice(last, at));
    parts.push(<b key={at}>{match[2]}</b>);
    last = at + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

// ------------------------------------------------------------------- pieces

function Title({ text, sub = '' }: { text: string; sub?: string }) {
  return <><h1 className="screen-title" id={SCREEN_TITLE_ID}><Glitch text={text} /></h1>{sub ? <h2 className="screen-subtitle">{sub}</h2> : null}</>;
}

function Status({ text }: { text: string }) {
  return <p className="screen-status" role="status" aria-live="polite">{text}</p>;
}

interface ButtonProps {
  act: UiAction; text: string; onAction: Act;
  value?: string | null; primary?: boolean; sub?: string; disabled?: boolean;
}

function Button({ act, text, onAction, value = null, primary = false, sub = '', disabled = false }: ButtonProps) {
  return (
    <button type="button" className={`screen-button${primary ? ' primary' : ''}`} data-act={act} disabled={disabled}
      onClick={event => onAction(act, value, event.nativeEvent)}>
      {text}{sub ? <small>{sub}</small> : null}
    </button>
  );
}

function Prompt({ confirmKey, end, start = 'CLICK ANYWHERE' }: { confirmKey: string; end: string; start?: string }) {
  if (confirmKey === 'Tap') return <p className="screen-prompt">TAP THE BACKGROUND {end}</p>;
  return <p className="screen-prompt">{start} (or press <span data-control="confirm">{confirmKey}</span>) {end}</p>;
}

/**
 * The current device comes from the store, not from guessing at a key label.
 * `ScreenOverlay` subscribes and passes it down.
 */
export function Controls({ pad, touch = false }: { pad: boolean; touch?: boolean }) {
  const [selected, setSelected] = useState<'keyboard' | 'gamepad' | 'touch' | null>(null);
  const [editing, setEditing] = useState(false);
  const nintendo = useContext(NintendoPad);
  const active = selected ?? (touch ? 'touch' : pad ? 'gamepad' : 'keyboard');
  const rows = active === 'touch' ? [
    '<b>Move</b> drag the left stick. Push fully forward to sprint.',
    '<b>Look / Fire</b> drag the clear area, or hold Fire and drag to aim.',
    '<b>Scope</b> tap to toggle. Adjust touch and scoped speed in Settings.',
    '<b>Grapple</b> tap to hook or detach. Hold to reel, release to swing. Drag to aim.',
    '<b>Jump / Launch</b> jump, wall jump, or launch from the attached rope.',
    '<b>Slide / Dash</b> hold to crouch or slide. Press in the air to dash.',
    '<b>Grenade</b> hold to throw further, drag to aim, let go to throw.',
    '<b>Slash</b> cuts with the sword. When it says Execute, hold it, drag over enemies to mark them, let go to strike.',
    '<b>Power</b> your character’s ability, once it lights up.',
    '<b>Reload / Weapon</b> tap Reload; tap the ammo display to change gun.',
    '<b>Menu</b> pauses solo and training. Online matches keep running.',
  ] : active === 'gamepad' ? nintendo ? NINTENDO_ROWS : PAD_ROWS : KEYBOARD_ROWS;
  return (
    <div className="controls-panel" data-ui-block="">
      <div className="control-switch" role="group" aria-label="Control device">
        {(['keyboard', 'gamepad', 'touch'] as const).map(device => <button type="button" key={device}
          aria-pressed={active === device} onClick={() => setSelected(device)}>
          {device === 'keyboard' ? 'Mouse + keyboard' : device === 'gamepad' ? 'Controller' : 'Touch'}
        </button>)}
      </div>
      <div className="screen-controls">
        <section className="control-column current-device" data-device={active} aria-label={`${active} controls`}>
          <ol>{rows.map((row, index) => <li className="control-row" key={index}><Bold text={row} /></li>)}</ol>
        </section>
      </div>
      {active === 'touch' && <>
        <button type="button" className="screen-button" onClick={() => setEditing(true)}>Edit controls</button>
        <p className="screen-footer">Landscape play. Two-thumb and claw layouts. Every button can be moved, resized and faded.</p>
      </>}
      {editing && <ControlEditor onClose={() => setEditing(false)} onSave={() => window.dispatchEvent(new Event('touchlayoutchange'))} />}
    </div>
  );
}

function Weapons({ model, onAction, collapsible = false }: {
  model: WeaponSettingsModel; onAction: Act; collapsible?: boolean;
}) {
  const content = <div className="weapon-customization" data-ui-block="" data-ui-input-block="">
    <Loadout model={model} onAction={onAction}>
      <h4 className="loadout-title">Scopes</h4>
      <p className="weapon-customization-note">Choose a scope for each rifle. Changes apply immediately and are saved on this device.</p>
      <div className="scope-rows">
        {([
          { name: 'R4-C', badge: 'AR', field: 'r4cOptic', role: 'Assault rifle · medium-range damage' },
          { name: 'MP5', badge: 'SMG', field: 'optic', role: 'SMG · accurate on the move' },
        ] as const).map(weapon => <div className="weapon-customization-row" key={weapon.field}>
          <div className="weapon-identity">
            <span className="slot-badge">{weapon.badge}</span>
            <div><h4>{weapon.name}</h4><p>{weapon.role}</p></div>
          </div>
          <fieldset className="optic-picker" aria-label={`${weapon.name} scope`}>
            <legend>Scope</legend>
            {(['acog', 'holo'] as const).map(kind => <button type="button" className="screen-button" key={kind}
              data-act={weapon.field} data-value={kind} aria-pressed={model[weapon.field] === kind}
              onClick={event => onAction(weapon.field, kind, event.nativeEvent)}>
              {kind === 'acog' ? 'ACOG · 2.5×' : 'HOLO · 1×'}
            </button>)}
          </fieldset>
        </div>)}
      </div>
    </Loadout>
  </div>;
  return collapsible ? <details className="weapons-section" data-ui-block="" data-ui-input-block="">
    <summary>Weapons <span>Loadout and scopes</span></summary>
    {content}
  </details> : <section className="weapons-section" aria-label="Weapons">{content}</section>;
}

const PLAIN = { id: '', name: 'Operator', line: 'Standard issue.' };
const CHARACTERS = [PLAIN, ...HEROES];
const powerOf = (id: string): AbilityInfo | null => abilityOf(heroOf(id)?.id ?? null);
const portrait = (id: string): string => `/characters/portraits/${id || 'operator'}.webp`;

/** Who the player is to everyone else, and what they can do. Every character is hit the same. */
function Characters({ model, onAction, collapsible = false }: { model: WeaponSettingsModel; onAction: Act; collapsible?: boolean }) {
  const worn = CHARACTERS.find(character => character.id === model.hero) ?? PLAIN;
  const content = <div className={`character-picker${collapsible ? ' compact' : ''}`} data-ui-block="" data-ui-input-block="">
    {/* In the lobby the panel shrinks to fit its page: only the faces there. */}
    {collapsible ? null : <CharacterStage id={worn.id} name={worn.name} line={worn.line} picture={portrait(worn.id)} ability={powerOf(worn.id)} />}
    <div className="character-choices">
      {collapsible ? null : <h4 className="loadout-title">Character <span>each with a power of their own</span></h4>}
      <div className="character-grid" role="group" aria-label="Character">
        {CHARACTERS.map(character => <button type="button" className="character-card" key={character.id} data-act="hero" data-value={character.id}
          aria-pressed={character === worn} onClick={event => onAction('hero', character.id, event.nativeEvent)}>
          <span className="character-face"><img src={portrait(character.id)} alt="" width={540} height={720} loading="lazy" /></span>
          <b>{character.name}</b><small>{powerOf(character.id)?.name ?? 'No power'}</small>
        </button>)}
      </div>
      <p className="weapon-customization-note">Everyone is the same size to hit. The blue parts take your team’s colour. Change mid-game and the new power starts on its cooldown. Saved on this device.</p>
    </div>
  </div>;
  return collapsible ? <details className="weapons-section" data-ui-block="" data-ui-input-block="">
    <summary>Character <span>{worn.name}</span></summary>
    {content}
  </details> : <section className="weapons-section" aria-label="Character">{content}</section>;
}

/** The loadout's slots in order (slot 1 is key 1); null for an empty one. */
type Slots = (string | null)[];
const SLOT_COUNT = 3;

/**
 * `kind` dropped on slot `to`, or (null) off the slots. From a slot it swaps with what is there, or
 * leaves its slot empty when dropped off; from the arsenal it takes the slot, swapping if it was picked.
 */
export function dropLoadout(slots: Slots, kind: string, from: number | null, to: number | null): Slots {
  const next = [...slots];
  if (to === null) {
    if (from !== null) next[from] = null;
    return next;
  }
  const at = next.indexOf(kind);
  if (at >= 0 && at !== to) next[at] = next[to] ?? null;
  next[to] = kind;
  return next;
}

/** A card on the move: `to` is the slot under the pointer, 'off' outside the slots, null between them. */
interface Drag { kind: string; from: number | null; dx: number; dy: number; to: number | 'off' | null }

/**
 * Pointer dragging for the loadout. A mouse or pen drags after a few pixels; a finger after a
 * short hold, so a swipe still scrolls a touch menu. The click that ends a drag is swallowed:
 * it would toggle the card, or, on the backdrop, resume the game.
 */
function useLoadoutDrag(root: RefObject<HTMLElement | null>, drop: (kind: string, from: number | null, to: number | null, ev: Event) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const onDrop = useRef(drop);
  useEffect(() => { onDrop.current = drop; });
  const target = (x: number, y: number): Drag['to'] => {
    const inside = (el: Element | null | undefined): boolean => {
      const r = el?.getBoundingClientRect();
      return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };
    const slot = [...root.current?.querySelectorAll('[data-slot]') ?? []].findIndex(inside);
    return slot >= 0 ? slot : inside(root.current?.querySelector('.loadout-slots')) ? null : 'off';
  };
  const start = (event: ReactPointerEvent<HTMLElement>, kind: string, from: number | null): void => {
    if (!event.isPrimary || event.button !== 0) return;
    const el = event.currentTarget, id = event.pointerId, x0 = event.clientX, y0 = event.clientY;
    const touch = event.pointerType === 'touch';
    // The panel shrinks to fit with CSS zoom; the card moves in its own, zoomed, pixels.
    const zoom = el.getBoundingClientRect().width / el.offsetWidth || 1;
    let live = false;
    const begin = (): void => { live = true; setDrag({ kind, from, dx: 0, dy: 0, to: null }); };
    const timer = touch ? window.setTimeout(begin, 250) : 0;
    const move = (e: PointerEvent): void => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - x0, dy = e.clientY - y0;
      if (!live) {
        if (Math.hypot(dx, dy) < (touch ? 10 : 5)) return;
        if (touch) return end();
        begin();
      }
      setDrag({ kind, from, dx: dx / zoom, dy: dy / zoom, to: target(e.clientX, e.clientY) });
    };
    const up = (e: PointerEvent): void => {
      if (e.pointerId !== id) return;
      end();
      if (!live) return;
      const swallow = (click: MouseEvent): void => { click.stopPropagation(); click.preventDefault(); };
      window.addEventListener('click', swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener('click', swallow, true), 0);
      const to = target(e.clientX, e.clientY);
      if (to !== null) onDrop.current(kind, from, to === 'off' ? null : to, e);
    };
    const cancel = (e: PointerEvent): void => { if (e.pointerId === id) end(); };
    // A held finger owns the gesture: the menu must not scroll under it.
    const hold = (e: TouchEvent): void => { if (live) e.preventDefault(); };
    function end(): void {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('touchmove', hold);
      setDrag(null);
    }
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('touchmove', hold, { passive: false });
  };
  return { drag, start };
}

function Speed({ speed }: { speed: number }) {
  return <span className="loadout-speed" style={{ '--speed': `${Math.max(0, Math.min(100, (count(speed) - 75) * 2.2))}%` } as CSSProperties}>
    speed <em>{count(speed)}%</em>
  </span>;
}

/**
 * The three slots, keys 1 to 3, beside the arsenal. Drag a weapon onto a slot, or a slot onto
 * another to swap them; drag a slot off to empty it. Taps still work: a slot empties, an arsenal
 * weapon fills the first empty slot; the move buttons serve the keyboard. `children` sit under the arsenal.
 */
function Loadout({ model, onAction, children }: { model: WeaponSettingsModel; onAction: Act; children?: ReactNode }) {
  const choices = list(model.choices);
  const slots: Slots = Array.from({ length: SLOT_COUNT }, (_, i) => {
    const kind = model.loadout?.[i];
    return typeof kind === 'string' ? kind : null;
  });
  const full = slots.every(kind => kind !== null);
  const send = (next: Slots, ev: Event): void => {
    if (next.join() !== slots.join()) onAction('loadoutSet', next.map(kind => kind ?? '').join(','), ev);
  };
  const root = useRef<HTMLElement>(null);
  const { drag, start } = useLoadoutDrag(root, (kind, from, to, ev) => send(dropLoadout(slots, kind, from, to), ev));
  // The keyboard's place after a change: the moved weapon's button in its new slot, so a second
  // press moves it on; or a removed weapon's arsenal card, since its slot button is gone.
  const refocus = useRef<string | null>(null);
  useLayoutEffect(() => {
    const at = refocus.current;
    refocus.current = null;
    if (!at) return;
    const [first, second] = at.split('|').map(selector => root.current?.querySelector<HTMLButtonElement>(selector));
    (first && !first.disabled ? first : second)?.focus();
  });
  const keep = (selector: string): void => {
    if (root.current?.contains(document.activeElement)) refocus.current = selector;
  };
  const move = (kind: string, from: number, to: number, ev: Event): void => {
    keep(`[data-slot="${to}"] .slot-moves button:${to < from ? 'first' : 'last'}-child|[data-slot="${to}"] .slot-weapon`);
    send(dropLoadout(slots, kind, from, to), ev);
  };
  const tap = (kind: string, ev: Event): void => {
    keep(`.loadout-card[data-value="${kind}"]`);
    onAction('loadout', kind, ev);
  };
  const moving = (kind: string, from: number | null): CSSProperties | undefined =>
    drag?.kind === kind && drag.from === from ? { transform: `translate(${drag.dx}px, ${drag.dy}px)` } : undefined;
  const grab = (kind: string, from: number | null) => ({
    'data-dragging': drag?.kind === kind && drag.from === from ? (from !== null && drag.to === 'off' ? 'off' : '') : undefined,
    style: moving(kind, from),
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => start(event, kind, from),
    onContextMenu: (event: ReactMouseEvent) => event.preventDefault(),
  });
  return <section className="loadout-picker" aria-label="Loadout" ref={root}>
    <div className="loadout-slots">
      <h4 className="loadout-title">Loadout <span>keys 1 · 2 · 3</span></h4>
      <p className="weapon-customization-note" aria-live="polite">{model.loadoutNote}</p>
      <ol className="slot-list" aria-label="Slots">
        {slots.map((kind, i) => {
          const choice = choices.find(item => item.kind === kind);
          return <li className="loadout-slot" key={i} data-slot={i} data-over={drag !== null && drag.to === i ? '' : undefined}>
            <kbd className="slot-key" aria-label={`Slot ${i + 1}`}>{i + 1}</kbd>
            {kind && choice ? <>
              <button type="button" className="slot-weapon" data-act="loadout" data-value={kind} {...grab(kind, i)}
                aria-label={`Slot ${i + 1}: ${choice.name}. Remove`} onClick={event => tap(kind, event.nativeEvent)}>
                <b>{choice.name}</b>
                <Speed speed={choice.speed} />
              </button>
              <span className="slot-moves">
                <button type="button" aria-label={`Move ${choice.name} up`} disabled={i === 0}
                  onClick={event => move(kind, i, i - 1, event.nativeEvent)}>▲</button>
                <button type="button" aria-label={`Move ${choice.name} down`} disabled={i === SLOT_COUNT - 1}
                  onClick={event => move(kind, i, i + 1, event.nativeEvent)}>▼</button>
              </span>
            </> : <span className="slot-empty">empty</span>}
          </li>;
        })}
      </ol>
      <p className="weapon-customization-note">Drag a slot onto another to swap their keys. The weapon in hand sets your speed.</p>
    </div>
    <div className="loadout-arsenal">
      <h4 className="loadout-title">Arsenal <span>{full ? 'drag onto a slot to swap it in' : 'tap to fill the next slot, or drag onto one'}</span></h4>
      <div className="loadout-grid">
        {choices.map(choice => {
          const at = slots.indexOf(choice.kind);
          return <button type="button" className="loadout-card" key={choice.kind} data-act="loadout" data-value={choice.kind}
            aria-pressed={at >= 0} {...grab(choice.kind, null)} onClick={event => onAction('loadout', choice.kind, event.nativeEvent)}>
            <span className="slot-badge">{at >= 0 ? at + 1 : '+'}</span>
            <b>{choice.name}</b>
            <small>{choice.role}</small>
            <Speed speed={choice.speed} />
          </button>;
        })}
      </div>
      {children}
    </div>
  </section>;
}

function MixControl({ setting, label, value, onAction }: { setting: string; label: string; value: number; onAction: Act }) {
  const [level, setLevel] = useState(value);
  return <label className="settings-row">{label}<input type="range" data-act="mix" min={0} max={100} step={5}
    value={level} style={fill(level, 0, 100)} onChange={event => {
      setLevel(Number(event.target.value)); onAction('mix', setting + ':' + event.target.value, event.nativeEvent);
    }} /><output>{level}%</output></label>;
}

function Sensitivity({ act, label, value, onAction }: {
  act: 'sens' | 'touchSens' | 'acogSens' | 'sniperSens'; label: string; value: number; onAction: Act;
}) {
  const [readout, setReadout] = useState(value);
  return <label className="settings-row">{label}<input type="range" data-act={act} min={25} max={250} step={5}
    defaultValue={value} style={fill(readout, 25, 250)} onChange={event => { setReadout(Number(event.target.value)); onAction(act, event.target.value, event.nativeEvent); }} />
    <output>{readout}%</output></label>;
}

function ViewSlider({ act, label, value, range, readout, onAction }: {
  act: 'fov' | 'brightness'; label: string; value: number; range: readonly [number, number]; readout: (value: number) => string; onAction: Act;
}) {
  const [level, setLevel] = useState(value);
  return <label className="settings-row">{label}<input type="range" data-act={act} min={range[0]} max={range[1]} step={act === 'fov' ? 1 : 5}
    value={level} style={fill(level, ...range)} aria-valuetext={readout(level)} onChange={event => {
      setLevel(Number(event.target.value)); onAction(act, event.target.value, event.nativeEvent);
    }} /><output>{readout(level)}</output></label>;
}
/** The width a vertical field of view covers on a 16:9 screen, which is how other shooters quote it. */
const across = (vertical: number): string => `${Math.round(2 * Math.atan(Math.tan(vertical * Math.PI / 360) * 16 / 9) * 180 / Math.PI)}°`;

const PRESET_NAMES: Record<PresetChoice, string> = {
  auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra', custom: 'Custom',
};
/** Advanced choices, in the order shown. Values are what the `gfx` action carries. */
const GFX_OPTIONS = {
  fpsTarget: [['30', '30'], ['60', '60'], ['90', '90'], ['120', '120'], ['0', 'Uncapped']],
  antialias: [['off', 'Off'], ['fxaa', 'FXAA'], ['smaa', 'SMAA'], ['msaa2', 'MSAA 2×'], ['msaa4', 'MSAA 4×'],
    ['msaa2smaa', 'MSAA 2× + SMAA'], ['msaa4smaa', 'MSAA 4× + SMAA']],
  shadows: [['off', 'Off'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']],
  ao: [['off', 'Off'], ['half', 'Half resolution'], ['full', 'Full resolution']],
  textures: [['low', 'Low (512, baked AO)'], ['medium', 'Medium (1K, lightmap)'], ['high', 'High (2K, lightmap)']],
  effects: [['reduced', 'Reduced'], ['full', 'Full']],
  viewDistance: [['normal', 'Normal'], ['long', 'Long']],
} as const satisfies Partial<Record<keyof GfxValues, readonly (readonly [string, string])[]>>;
const GFX_LABELS: Record<keyof typeof GFX_OPTIONS, string> = {
  fpsTarget: 'FPS target', antialias: 'Anti-aliasing', shadows: 'Shadows', ao: 'Ambient occlusion', textures: 'Textures', effects: 'Effects',
  viewDistance: 'View distance',
};

/**
 * Preset buttons, then an Advanced disclosure. Every control is controlled: a
 * change round-trips through the engine, which redraws the menu with the new
 * model, so the buttons, the Custom state and the inputs never disagree.
 */
function Graphics({ model, onAction }: { model: GfxModel; onAction: Act }) {
  const [open, setOpen] = useState(model.choice === 'custom');
  const values = model.values;
  const set = (key: keyof GfxValues, value: string, ev: Event): void => onAction('gfx', `${key}:${value}`, ev);
  return (
    <section className="graphics-settings" aria-labelledby="graphics-title">
      <h3 id="graphics-title">Graphics</h3>
      <div className="preset-picker" role="group" aria-label="Graphics preset">
        {(['auto', 'low', 'medium', 'high', 'ultra', 'custom'] as const).map(choice => <button type="button" className="screen-button" key={choice}
          data-act="gfxPreset" data-value={choice} aria-pressed={model.choice === choice}
          onClick={event => { if (choice === 'custom') setOpen(true); onAction('gfxPreset', choice, event.nativeEvent); }}>
          {choice === 'auto' ? `Auto (${PRESET_NAMES[model.auto]})` : PRESET_NAMES[choice]}
        </button>)}
      </div>
      <details className="graphics-advanced" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
        <summary>Advanced <span>changing one switches to Custom</span></summary>
        <div className="graphics-grid">
          <label className="graphics-scale">Render scale
            <input type="range" data-act="gfx" min={50} max={100} step={5} value={Math.round(values.renderScale * 100)}
              style={fill(values.renderScale * 100, 50, 100)}
              onChange={event => set('renderScale', event.target.value, event.nativeEvent)} />
            <output>{Math.round(values.renderScale * 100)}%</output>
          </label>
          <label className="graphics-check"><input type="checkbox" data-act="gfx" checked={values.dynamicRes}
            onChange={event => set('dynamicRes', event.target.checked ? '1' : '0', event.nativeEvent)} /> Dynamic resolution</label>
          {(Object.keys(GFX_OPTIONS) as (keyof typeof GFX_OPTIONS)[]).map(key => <label key={key}>{GFX_LABELS[key]}
            {/* The flat look (Low) has no textures to size; the setting waits for a realistic preset. */}
            <select data-act="gfx" value={String(values[key])} disabled={key === 'textures' && values.look !== 'realistic'}
              title={key !== 'textures' ? undefined : values.look !== 'realistic' ? 'Medium, High and Ultra only'
                : 'Texture size, and the map\'s baked lighting: an ambient occlusion map on Low, a 1K or 2K lightmap above'}
              onChange={event => set(key, event.target.value, event.nativeEvent)}>
              {GFX_OPTIONS[key].map(([value, text]) => <option value={value} key={value}>{text}</option>)}
            </select>
          </label>)}
          <label className="graphics-check"><input type="checkbox" data-act="gfx" checked={values.bloom}
            onChange={event => set('bloom', event.target.checked ? '1' : '0', event.nativeEvent)} /> Bloom</label>
          {/* The flat look keeps its flat particles; soft ones need the realistic look, and with MSAA a GPU that resolves its depth. */}
          <label className="graphics-check" title={values.look !== 'realistic' ? 'Medium, High and Ultra only'
            : model.msaaSoft === false && ANTIALIAS_SPEC[values.antialias].samples > 0 ? 'Not with MSAA on this GPU; smoke is dithered'
              : 'Smoke and fire fade softly where they meet walls and floors; off, smoke is dithered'}>
            <input type="checkbox" data-act="gfx" checked={values.softParticles}
              disabled={values.look !== 'realistic' || (model.msaaSoft === false && ANTIALIAS_SPEC[values.antialias].samples > 0)}
              onChange={event => set('softParticles', event.target.checked ? '1' : '0', event.nativeEvent)} /> Soft particles</label>
          {/* Light shafts read the scene's depth like soft particles: the realistic look, and with MSAA a GPU that resolves its depth.
              The lens dirt comes with them (both Ultra's alone), so the box names both. */}
          <label className="graphics-check" title={values.look !== 'realistic' ? 'Medium, High and Ultra only'
            : model.msaaSoft === false && ANTIALIAS_SPEC[values.antialias].samples > 0 ? 'Not with MSAA on this GPU'
              : 'Sun shafts through gaps between buildings and trees, and lens dirt round bright lights with bloom on'}>
            <input type="checkbox" data-act="gfx" checked={values.shafts}
              disabled={values.look !== 'realistic' || (model.msaaSoft === false && ANTIALIAS_SPEC[values.antialias].samples > 0)}
              onChange={event => set('shafts', event.target.checked ? '1' : '0', event.nativeEvent)} /> Light shafts, lens dirt</label>
          <label className="graphics-check"><input type="checkbox" data-act="gfxFps" checked={model.fpsCounter}
            onChange={event => onAction('gfxFps', event.target.checked ? '1' : '0', event.nativeEvent)} /> FPS counter</label>
          <button type="button" className="screen-button graphics-reset" data-act="gfxReset" disabled={model.choice === 'auto'}
            onClick={event => onAction('gfxReset', null, event.nativeEvent)}>Reset to Auto</button>
        </div>
      </details>
    </section>
  );
}

function Settings({ model, onAction }: { model: SettingsModel; onAction: Act }) {
  return (
    <div className="settings" data-ui-block="" data-ui-input-block="">
      <div className="settings-general">
        <div className="sensitivity-settings">
          <h3>Sensitivity</h3>
          {model.touch ? <Sensitivity act="touchSens" label="Touch look / Holo sensitivity" value={model.touchSens ?? 100} key={`touch-${model.touchSens}`} onAction={onAction} />
            : <Sensitivity act="sens" label="Look / Holo sensitivity" value={model.sens} key={`sens-${model.sens}`} onAction={onAction} />}
          <Sensitivity act="acogSens" label="ACOG sensitivity" value={model.acogSens} key={`acog-${model.acogSens}`} onAction={onAction} />
          <Sensitivity act="sniperSens" label="Sniper sensitivity" value={model.sniperSens} key={`sniper-${model.sniperSens}`} onAction={onAction} />
          <p>Scoped settings are independent of look. 100% is the standard scoped speed.</p>
        </div>
        {model.fov !== undefined && model.brightness !== undefined && <div className="sensitivity-settings">
          <h3>View</h3>
          <ViewSlider act="fov" label="Field of view" value={model.fov} range={FOV_RANGE} readout={across} onAction={onAction} />
          <ViewSlider act="brightness" label="Brightness" value={model.brightness} range={BRIGHTNESS_RANGE} readout={value => `${value}%`} onAction={onAction} />
        </div>}
        {/*
          Uncontrolled on purpose: toggling one does not make the engine redraw,
          so a controlled box would freeze at its old value. The key remounts it
          when the engine changes the setting behind our back -- the M key toggles
          music with a menu open -- which is what rebuilding the HTML used to do.
        */}
        <label className="settings-row"><input type="checkbox" data-act="invert" key={`invert-${model.invert}`} defaultChecked={model.invert} onChange={event => onAction('invert', event.target.checked ? '1' : '0', event.nativeEvent)} /> invert vertical look</label>
        <label className="settings-row"><input type="checkbox" data-act="music" key={`music-${model.music}`} defaultChecked={model.music} onChange={event => onAction('music', event.target.checked ? '1' : '0', event.nativeEvent)} /> music <span className="dim">(M)</span></label>
        {model.mix && <details className="sensitivity-settings graphics-advanced">
          <summary>Audio &amp; motion</summary>
          {([['musicVolume', 'Music volume'], ['effectsVolume', 'Effects volume'], ['ambience', 'Ambience'],
            ['motion', 'Camera motion'], ['flash', 'Screen flash']] as const).map(([key, label]) =>
            <MixControl key={key} setting={key} label={label} value={model.mix![key]} onAction={onAction} />)}
        </details>}
        <fieldset className="settings-row optic-picker gore-picker" aria-label="Blood">
          <legend>Blood</legend>
          {(['off', 'reduced', 'full'] as const).map(level => <button type="button" className="screen-button" key={level}
            data-act="gore" data-value={level} aria-pressed={(model.gore ?? 'full') === level}
            onClick={event => onAction('gore', level, event.nativeEvent)}>{level === 'off' ? 'Off' : level === 'reduced' ? 'Reduced' : 'Full'}</button>)}
        </fieldset>
      </div>
      <Graphics model={model.gfx} onAction={onAction} />
    </div>
  );
}

/** The pinned start wave. Hidden until the first boss wave is cleared. */
function StartWave({ model, onAction }: { model: { checkpoint: number; startWave: number }; onAction: Act }) {
  // ponytail: a native select with at most 1,000 checkpoints (wave 5,001); add a search field if runs pass that.
  const n = Math.min(1000, Math.floor(count(model.checkpoint) / 5));
  if (!n) return null;
  return (
    <label className="start-wave" data-ui-block="">start each run at
      <select data-act="startWave" value={String(model.startWave)}
        onChange={event => onAction('startWave', event.target.value, event.nativeEvent)}>
        {Array.from({ length: n + 1 }, (_, i) => <option value={i * 5 + 1} key={i}>WAVE {i * 5 + 1}</option>)}
      </select>
    </label>
  );
}

function Maps({ model, onAction, disabled = false, previews = false }: { model: MapsModel; onAction: Act; disabled?: boolean; previews?: boolean }) {
  const choices = list(model.maps);
  if (choices.length < 2) return null;
  return (
    <div className={`map-picker${previews ? ' map-previews' : ''}`} data-ui-block="">
      <h3>Choose your world</h3>
      {choices.map((map, index) => {
        const selected = map.key === model.mapKey;
        return (
          <button type="button" className={`screen-button map-choice${selected ? ' selected' : ''}`} data-act="pickMap"
            aria-pressed={selected} disabled={disabled} key={map.key} data-world={map.key}
            onClick={event => onAction('pickMap', map.key, event.nativeEvent)}>
            {previews ? <><img src={`/maps/${map.key}.webp`} alt="" width={1920} height={1080} />
              <span className="map-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span></> : null}
            <span className="map-name">{map.name}</span><small>{map.blurb}</small>
          </button>
        );
      })}
    </div>
  );
}

function Modes({ mode, disabled, onAction }: { mode?: OnlineMode; disabled: boolean; onAction: Act }) {
  const selected = modeChoice(mode);
  return <>
    <div className="mode-picker" role="group" aria-label="Online mode" data-ui-block="">
      {ONLINE_MODES.map(choice => <button type="button" className="screen-button" key={choice.key}
        data-act="onlineMode" data-value={choice.key} aria-pressed={selected.key === choice.key} disabled={disabled}
        onClick={event => onAction('onlineMode', choice.key, event.nativeEvent)}>{choice.name}</button>)}
    </div>
    <p className="screen-footer mode-rules">{selected.blurb}{selected.key === 'flag' ? ' · up to 4v4' : ''}</p>
  </>;
}

function TeamSummary({ model }: { model: OnlineInfo }) {
  if (model.mode === 'coop') return model.status ? <p className="match-status">{model.status}</p> : null;
  if (!isTeamMode(model.mode)) return null;
  return <div className="team-summary">
    <div className="team-scores" aria-label="Team scores">
      <span data-team="0">RED <b>{count(model.teamScores?.[0] ?? 0)}</b></span>
      <span className="dim">vs</span>
      <span data-team="1">BLUE <b>{count(model.teamScores?.[1] ?? 0)}</b></span>
    </div>
    {isTeam(model.selfTeam) ? <p className="your-team" data-team={model.selfTeam}>YOUR TEAM · {TEAM_NAMES[model.selfTeam]}</p> : null}
    {model.status ? <p className="match-status">{model.status}</p> : null}
  </div>;
}

function LobbyRoster({ players }: { players: LobbyPlayer[] }) {
  return <div className="lobby-players">
    {players.map(player => <div className={player.self ? 'self' : undefined} key={player.id}>
      <span><i className="roster-face" style={{ backgroundImage: `url(${portrait(player.hero ?? '')})` }} />{player.name}{player.host ? <span className="dim"> · host</span> : null}</span>
      <span>{player.self ? 'you' : ''}</span>
    </div>)}
    {players.length === 0 ? <p className="screen-footer">Waiting for players</p> : null}
  </div>;
}

function ScoreRows({ rows, full = false, mode }: { rows: BoardRow[]; full?: boolean; mode?: OnlineMode }) {
  if (isTeamMode(mode)) return <div className="team-rosters">
    {TEAMS.map(team => <section className="team-roster" data-team={team} key={team} aria-label={`${TEAM_NAMES[team]} team scores`}>
      <h3>{TEAM_NAMES[team]} TEAM</h3>
      <ScoreRows rows={list(rows).filter(row => row.team === team)} full={full} />
    </section>)}
  </div>;
  return (
    <div className="score-rows">
      {sorted(rows).map(row => (
        <div className={row.self ? 'self' : undefined} key={row.id}>
          <span>{row.name}{full && row.self ? ' (you)' : ''}</span>
          <span>{`${count(row.kills)} ${full ? 'kills' : 'K'} · ${count(row.deaths)} ${full ? 'deaths' : 'D'}`}</span>
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ screens

function DailyPanel({ model, onAction }: { model: MainModel; onAction: Act }) {
  const daily = model.daily;
  if (!daily) return null;
  return <section className="daily-panel" data-ui-block="">
    <header style={{ backgroundImage: 'linear-gradient(0deg, #101622, #10162217), url(/maps/' + daily.map + '.webp)' }}>
      <small>DAILY RUN　/　{daily.day} UTC</small>
      <h2>{model.maps.find(m => m.key === daily.map)?.name}</h2>
      <b>{daily.event.toUpperCase()} · WAVE 3</b>
    </header>
    <p>Clear five waves to extract. Everyone gets the same map, enemy lineup and upgrade pool today.</p>
    <Button act="daily" text="PLAY DAILY" primary sub="solo · starts at wave 1" onAction={onAction} />
    <h3>TOP 5　/　THIS DEVICE</h3>
    {!model.results?.length && <p>No scores today. Set the first one.</p>}
    {model.results?.map((row, i) => <div key={i} className="daily-row"><b>0{i + 1}</b>
      <span>{row.name}</span><small>{row.extracted ? 'EXTRACTED' : row.cleared + '/5 CLEARED'}</small><strong>{row.score}</strong></div>)}
  </section>;
}

function MainScreen({ model, pad, onAction }: { model: MainModel; pad: boolean; onAction: Act }) {
  const [page, setPage] = useState<'play' | 'daily' | 'character' | 'weapons' | 'controls' | 'settings' | null>(null);
  const currentPage = page ?? 'play';
  const best = count(model.best);
  // The brand and launch buttons are on the left on every page; the page itself (the chosen world and who walks into
  // it, or a sheet of controls/settings) on the right. Backdrop.tsx draws the world behind them.
  return (
    <div className="main-menu" data-page={currentPage}>
      <div className="main-side">
        <nav className="menu-nav" aria-label="Main menu pages" data-ui-block="">
          {(['play', 'daily', 'character', 'weapons', 'controls', 'settings'] as const).map(item => (
            <button type="button" key={item} aria-pressed={currentPage === item} aria-controls="main-menu-content" onClick={() => setPage(item)}>{item}</button>
          ))}
        </nav>
        <h1 className="screen-title main-title" id={SCREEN_TITLE_ID}><Glitch text="COUNTER" /> <span><Glitch text="SLOP" className="slop" /> <span className="six">6</span></span></h1>
        <h2 className="screen-subtitle">every world crashed into this one. bring a gun.</h2>
        <div className="main-launch">
          <div className="screen-actions launch-actions" data-ui-block="">
            <Button act="start" text="START SOLO" primary sub={count(model.startWave) > 1 ? `from wave ${count(model.startWave)}` : 'survive the waves'} onAction={onAction} />
            <Button act="online" text="PLAY ONLINE" sub="versus · teams · co-op" onAction={onAction} />
            <Button act="training" text="TRAINING GROUND" sub="try your power" onAction={onAction} />
          </div>
          <div className="launch-foot">
            <StartWave model={model} onAction={onAction} />
            {best > 0 ? <p className="best-tag"><small>PERSONAL BEST</small> <b>{best}</b></p> : null}
          </div>
        </div>
      </div>
      <div id="main-menu-content" className={`menu-page${currentPage === 'play' ? ' menu-worlds' : ' menu-sheet'}`}>
        {currentPage === 'play' ? <Worlds model={model} onAction={onAction} onCharacter={() => setPage('character')} />
          : currentPage === 'daily' ? <DailyPanel model={model} onAction={onAction} />
          : currentPage === 'controls' ? <>
            <Controls pad={pad} touch={model.touch} />
            {pad ? <p className="screen-footer">Press {model.confirmKey} to start solo</p> : null}
          </> : currentPage === 'character' ? <Characters model={model} onAction={onAction} />
          : currentPage === 'weapons' ? <Weapons model={model} onAction={onAction} />
            : <Settings model={model} onAction={onAction} />}
      </div>
    </div>
  );
}

/** The Play page: the chosen world by name, the player's character about to step into it, and the way to the others. */
function Worlds({ model, onAction, onCharacter }: { model: MainModel; onAction: Act; onCharacter: () => void }) {
  const here = model.maps.find(map => map.key === model.mapKey) ?? model.maps[0];
  const worn = CHARACTERS.find(character => character.id === model.hero) ?? PLAIN, power = powerOf(worn.id);
  return <>
    <div className="world-stage" data-ui-block="">
      {here ? <div className="world-title" key={here.key}><small>WORLD {worldNumber(here.key)}</small><Glitch text={here.name} /><p>{here.blurb}</p></div> : null}
      <button type="button" className="world-hero" onClick={onCharacter} aria-label={`${worn.name}. Change character`}>
        <img src={portrait(worn.id)} alt="" width={540} height={720} />
        <span><b>{worn.name}</b><small>{power?.name ?? 'No power'} · change</small></span>
      </button>
    </div>
    <Maps model={model} onAction={onAction} previews />
  </>;
}

function CodeInput({ code, onAction }: { code: string; onAction: Act }) {
  const [value, setValue] = useState(() => String(code ?? '').toUpperCase().slice(0, 5));
  const send = (next: string, ev: Event): void => { setValue(next); onAction('joinCode', next, ev); };
  return (
    <input type="text" data-act="joinCode" maxLength={5} placeholder="CODE" value={value} autoComplete="off"
      autoCapitalize="characters" spellCheck={false} aria-label="Lobby code"
      onChange={event => send(event.target.value.toUpperCase().slice(0, 5), event.nativeEvent)}
      onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); send(value, event.nativeEvent); } }} />
  );
}

function OnlineScreen({ model, onAction }: { model: OnlineModel; onAction: Act }) {
  const isPublic = model.isPublic !== false;
  return (
    <>
      <Title text="PLAY ONLINE" sub="up to 8 players · public or private lobbies" />
      <div className="online-box" data-ui-block="" data-ui-input-block="">
        <Modes mode={model.mode} disabled={model.busy} onAction={onAction} />
        <label className="settings-row">your name <input type="text" data-act="name" maxLength={14} defaultValue={String(model.name ?? '').slice(0, 14)} autoComplete="nickname" spellCheck={false} onChange={event => onAction('name', event.target.value, event.nativeEvent)} /></label>
        <div className="screen-actions"><Button act="quickPlay" text="QUICK PLAY" primary disabled={model.busy} onAction={onAction} /></div>
        <p className="screen-footer">Finds a public {modeChoice(model.mode).name} lobby, or creates one.</p>
        <p className="online-or">or</p>
        <div className="screen-actions"><Button act="create" text="CREATE LOBBY" disabled={model.busy} onAction={onAction} /></div>
        <div className="visibility-options" role="group" aria-label="Lobby visibility">
          <label><input type="radio" name="lobby-visibility" data-act="visibility" value="public" defaultChecked={isPublic} onChange={event => onAction('visibility', 'public', event.nativeEvent)} /> public</label>
          <label><input type="radio" name="lobby-visibility" data-act="visibility" value="private" defaultChecked={!isPublic} onChange={event => onAction('visibility', 'private', event.nativeEvent)} /> private · friends only</label>
        </div>
        <div className="settings-row"><label>have a code? <CodeInput code={model.code} onAction={onAction} /></label><Button act="join" text="JOIN" disabled={model.busy} onAction={onAction} /></div>
        <p className="screen-footer">Joining by code uses the host’s mode.</p>
        <Status text={model.status} />
        <div className="screen-actions"><Button act="back" text="BACK" onAction={onAction} /></div>
      </div>
    </>
  );
}

function LobbyScreen({ model, onAction }: { model: LobbyModel; onAction: Act }) {
  const players = list(model.players);
  const teamMode = isTeamMode(model.mode), coop = model.mode === 'coop';
  const ready = !teamMode || TEAMS.every(team => players.some(player => player.team === team));
  const selfTeam = players.find(player => player.self)?.team;
  const starts = model.isHost ? 'you start the match' : 'waiting for the host to start';
  return (
    <>
      <Title text="LOBBY" sub={`${modeChoice(model.mode).name} · ${players.length}/${playerCap(model.mode)} players`} />
      <p>code <strong className="lobby-code">{model.code}</strong></p>
      <Modes mode={model.mode} disabled={!model.isHost || model.isPublic} onAction={onAction} />
      {model.isPublic ? <p className="screen-footer">Public lobby mode is fixed. Create another lobby to change it.</p> : null}
      {!model.isHost ? <p className="screen-footer">The host chooses the mode and map.</p> : null}
      <Maps model={model} onAction={onAction} disabled={!model.isHost} />
      {coop && model.isHost ? <StartWave model={{ checkpoint: model.checkpoint ?? 0, startWave: model.startWave ?? 1 }} onAction={onAction} /> : null}
      <Characters model={model} onAction={onAction} collapsible />
      <Weapons model={model} onAction={onAction} collapsible />
      <p className="screen-footer">{model.isPublic
        ? 'this lobby is public: anyone can quick play in, or type the code'
        : 'private lobby: friends type this code under PLAY ONLINE → JOIN'}</p>
      {teamMode ? <div className="team-rosters">
        {TEAMS.map(team => {
          const members = players.filter(player => player.team === team);
          return <section className="team-roster" data-team={team} key={team} aria-label={`${TEAM_NAMES[team]} team roster`}>
            <h3>{TEAM_NAMES[team]} TEAM <span>{members.length}/4</span></h3>
            <LobbyRoster players={members} />
            {selfTeam === team ? null : <Button act="team" value={String(team)} text={`JOIN ${TEAM_NAMES[team]}`}
              disabled={members.length >= 4} onAction={onAction} />}
          </section>;
        })}
      </div> : <LobbyRoster players={players} />}
      <div className="screen-actions" data-ui-block="">
        <Button act="startMatch" text="START MATCH" primary disabled={!ready || !model.isHost} onAction={onAction} />
        <Button act="leave" text="LEAVE" onAction={onAction} />
      </div>
      <Status text={model.status} />
      <p className="screen-footer">{teamMode
        ? ready ? `${starts} · select your team · up to 4v4` : 'Need at least 2 players, with one on each team.'
        : coop ? `${starts} · the run starts at the host’s wave · friends can join between waves`
        : `${starts} · ${players.length < 2 ? 'people can still join once it is running' : `${players.length} players in`}`}</p>
    </>
  );
}

function PauseOptions({ model, pad, onAction }: { model: LookModel & WeaponSettingsModel; pad: boolean; onAction: Act }) {
  const [page, setPage] = useState<'controls' | 'settings' | 'weapons' | 'character'>('controls');
  return <>
    <nav className="menu-nav" aria-label="Pause menu pages" data-ui-block="">
      {(['controls', 'settings', 'weapons', 'character'] as const).map(item => <button type="button" key={item}
        aria-pressed={page === item} onClick={() => setPage(item)}>{item}</button>)}
    </nav>
    <div className="menu-page">
      {page === 'controls' ? <Controls pad={pad} touch={model.touch} /> : page === 'settings' ? <Settings model={model} onAction={onAction} />
        : page === 'character' ? <Characters model={model} onAction={onAction} /> : <Weapons model={model} onAction={onAction} />}
    </div>
  </>;
}

/** What the character in play can do, and the key for it. */
function PowerNote({ model, pad }: { model: LookModel & WeaponSettingsModel; pad: boolean }) {
  const power = powerOf(model.hero ?? '');
  if (!power) return null;
  return <p className="power-note"><small>{model.touch ? 'POWER' : `POWER · ${pad ? 'D-PAD UP' : 'B'}`}</small><b>{power.name}</b><span>{power.line}</span></p>;
}

function PauseScreen({ model, pad, onAction }: { model: PauseModel; pad: boolean; onAction: Act }) {
  return (
    <div className="pause-layout">
      <div className="pause-side">
        <Title text="PAUSED" sub={model.training ? 'training ground · no return fire' : `wave ${count(model.wave)} · score ${count(model.score)}`} />
        {model.place ? <p className="pause-place"><small>WORLD {worldNumber(model.world ?? '')}</small>{model.place}</p> : null}
        <div className="screen-actions" data-ui-block="">
          <Button act="resume" text="RESUME" primary onAction={onAction} />
          {model.training ? <Button act="training" text="RESET RANGE" sub="targets, ammo and starting position" onAction={onAction} /> : null}
          <Button act="mainMenu" text="MAIN MENU" onAction={onAction} />
        </div>
        <PowerNote model={model} pad={pad} />
        <Prompt confirmKey={model.confirmKey} end="TO RESUME" />
      </div>
      <div className="pause-page"><PauseOptions model={model} pad={pad} onAction={onAction} /></div>
    </div>
  );
}

function MenuScreen({ model, pad, onAction }: { model: MenuModel; pad: boolean; onAction: Act }) {
  return (
    <div className="pause-layout">
      <div className="pause-side">
        <Title text="MENU" sub={`${modeChoice(model.mode).name} · lobby ${model.code ?? ''}`} />
        <TeamSummary model={model} />
        <p className="pause-live">The match is still running. Your player is not protected.</p>
        <div className="screen-actions" data-ui-block=""><Button act="resume" text="RESUME" primary onAction={onAction} /></div>
        <ScoreRows rows={model.rows} mode={model.mode} />
        <PowerNote model={model} pad={pad} />
        <div className="screen-actions" data-ui-block=""><Button act="leaveMatch" text="LEAVE MATCH" onAction={onAction} /></div>
        <Prompt confirmKey={model.confirmKey} end="TO KEEP PLAYING" />
      </div>
      <div className="pause-page"><PauseOptions model={model} pad={pad} onAction={onAction} /></div>
    </div>
  );
}

function MatchOnScreen({ model }: { model: MatchOnModel }) {
  const mode = modeChoice(model.mode);
  return <><Title text="MATCH ON" sub={`${mode.name} · ${mode.blurb}`} /><TeamSummary model={model} /><Prompt confirmKey={model.confirmKey} end="TO PLAY" /></>;
}

function DeadScreen({ model, onAction }: { model: DeadModel; onAction: Act }) {
  const waves = count(model.waves);
  return (
    <>
      <Title text={model.extracted ? 'EXTRACTED' : 'ELIMINATED'} sub={model.daily ? 'DAILY RUN' : undefined} />
      <p className="screen-stats">reached wave <b>{waves}</b> · <b>{model.cleared ?? 0}</b> cleared this run · <b>{count(model.kills)}</b> kills · score <b>{count(model.score)}</b> · {model.newBest ? <b>NEW BEST</b> : `best ${count(model.best)}`}<br />
        {Math.floor((model.seconds ?? 0) / 60)}:{String((model.seconds ?? 0) % 60).padStart(2, '0')} in play · best streak <b>{model.streak ?? 0}</b> · objectives <b>{model.objectives ?? 0}</b>
        {!!model.bonus && <><br />{model.extracted ? 'Extraction bonus earned' : 'Unclaimed bonus'} <b>{model.bonus}</b></>}
        {!!model.specialties?.length && <><br />{model.specialties.join(' · ')}</>}</p>
      {!model.daily && <StartWave model={model} onAction={onAction} />}
      {/* A click on the background no longer restarts: a player still firing as they die would skip this screen. */}
      <div className="screen-actions" data-ui-block="">
        <Button act="start" text={model.daily ? "RETRY DAILY" : "RESTART"} primary sub={`at wave ${model.daily ? 1 : count(model.startWave)}`} onAction={onAction} />
        <Button act="mainMenu" text="MAIN MENU" onAction={onAction} />
      </div>
      {model.confirmKey === 'Tap' ? null
        : <p className="screen-prompt">or press <span data-control="confirm">{model.confirmKey}</span> TO RESTART AT WAVE {model.daily ? 1 : count(model.startWave)}</p>}
    </>
  );
}

function OverScreen({ model }: { model: OverModel }) {
  return (
    <>
      <Title text={model.mode === 'coop' ? (model.winnerName === 'EXTRACTED' ? 'EXTRACTED' : 'RUN OVER') : model.youWin ? 'YOU WIN' : `${model.winnerName || 'someone'} WINS`} sub={modeChoice(model.mode).name} />
      <TeamSummary model={model} />
      <ScoreRows rows={model.rows} mode={model.mode} />
      <p className="screen-prompt">back to the lobby in a moment…</p>
    </>
  );
}

/** Picks the screen off `kind`; the model is narrowed with it. */
export function Screen({ view, pad, onAction }: { view: ScreenView; pad: boolean; onAction: Act }) {
  switch (view.kind) {
    case 'main': return <MainScreen model={view.model} pad={pad} onAction={onAction} />;
    case 'online': return <OnlineScreen model={view.model} onAction={onAction} />;
    case 'lobby': return <LobbyScreen model={view.model} onAction={onAction} />;
    case 'pause': return <PauseScreen model={view.model} pad={pad} onAction={onAction} />;
    case 'menu': return <MenuScreen model={view.model} pad={pad} onAction={onAction} />;
    case 'matchOn': return <MatchOnScreen model={view.model} />;
    case 'dead': return <DeadScreen model={view.model} onAction={onAction} />;
    case 'over': return <OverScreen model={view.model} />;
  }
}

// ------------------------------------------------------------ online panels

export function BoardPanel({ model }: { model: BoardModel }) {
  return (
    <>
      <h2 className="screen-subtitle">{modeChoice(model.mode).name.toUpperCase()}</h2>
      <TeamSummary model={model} />
      <ScoreRows rows={model.rows} mode={model.mode} full />
      <p className="screen-footer">{modeChoice(model.mode).blurb} · lobby {model.code}</p>
    </>
  );
}

export function PvpPanel({ model }: { model: PvpModel }) {
  if (isTeamMode(model.mode)) {
    const self = list(model.rows).find(row => row.id === model.selfId);
    return <div className="team-hud">
      <h2>{modeChoice(model.mode).name}</h2>
      <TeamSummary model={model} />
      {self ? <p className="screen-footer">YOU · {count(self.kills)} K · {count(self.deaths)} D</p> : null}
    </div>;
  }
  return (
    <>
      <div className="score-rows">
        {sorted(model.rows).map((row, rank) => ({ row, rank, self: row.id === model.selfId }))
          .filter(({ rank, self }) => rank < 3 || self)
          .map(({ row, rank, self }) => (
            <div className={self ? 'self' : undefined} key={row.id}>
              <span className="dim">{rank + 1}.</span><span>{row.name}{self ? ' (you)' : ''}</span><b>{count(row.kills)}</b>
            </div>
          ))}
      </div>
      <p className="screen-footer">first to 20</p>
    </>
  );
}
