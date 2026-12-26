'use client';

import {
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from 'react';
import type {
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  ReactNode,
} from 'react';
import { key as keyLabel } from '@/engine/hud/labels';
import type { DamageMark, HealthState, HudStore, KillLine as KillLineState } from '@/engine/hud/store';
import { Backdrop, worldOf } from './Backdrop';
import { Bold, BoardPanel, NintendoPad, PvpPanel, Screen, SCREEN_TITLE_ID } from './Screens';
import { InstallPrompt } from './InstallPrompt';
import { useHud, useHudSelect } from './useHud';
import { UPGRADES, scoreMultiplier } from '@/engine/game/survival';
import { OPTIC_COLOR } from '@/engine/render/palette';

declare global {
  interface Window {
    __hudRenderCount?: number;
  }
}

const rendered = (): void => {
  if (typeof window !== 'undefined') window.__hudRenderCount = (window.__hudRenderCount ?? 0) + 1;
};

interface HudProps { store: HudStore; children?: ReactNode }

/** The root re-renders (with its ~25 children's memo checks) only when the low-health flag flips, not on each HP change. */
const lowHealthOf = (health: HealthState): boolean => health.low;

/** One reduced-motion query for every hit, made on the first. */
let reducedMotion: MediaQueryList | null = null;
const prefersReducedMotion = (): boolean => (reducedMotion ??= matchMedia('(prefers-reduced-motion: reduce)')).matches;

export function Hud({ store, children }: HudProps) {
  rendered();
  const rootRef = useRef<HTMLDivElement>(null);
  const gameplay = useHud(store, 'gameplay');
  const device = useHud(store, 'device');
  const mobile = useHud(store, 'mobile');
  const lowHealth = useHudSelect(store, 'health', lowHealthOf);
  const screen = useHud(store, 'screen');
  const disposed = useSyncExternalStore(store.subscribeLifecycle, store.isDisposed, store.isDisposed);

  useEffect(() => {
    store.bindRoot(rootRef.current);
    return () => store.bindRoot(null);
  }, [store]);

  const className = [
    'game-hud',
    !gameplay && 'no-gameplay',
    device && 'gamepad',
    mobile.active && 'touch-mode',
    lowHealth && 'low-health',
    screen !== null && 'screen-open',
  ].filter(Boolean).join(' ');

  return (
    <div ref={rootRef} id="hud" className={className}>
      {!disposed && (
        <>
          <Scope store={store} />
          <FocusMeter store={store} />
          <ExecMarks store={store} />
          <Stragglers store={store} />
          <SurvivalHud store={store} />
          <SquadMarks store={store} />
          <Crosshair store={store} />
          <GrappleReticle store={store} />
          <Breath store={store} />
          <Hitmarker store={store} />
          <DamageIndicators store={store} />
          <Score store={store} />
          <PvpScore store={store} />
          <Scoreboard store={store} />
          <Boss store={store} />
          <div className="bottom-left hud-block">
            <Health store={store} />
            <Ammo store={store} />
            <Ability store={store} />
          </div>
          <div className="bottom-right hud-block">
            <Slots store={store} />
            <Weapon store={store} />
          </div>
          <TipLine store={store} />
          <Spectate store={store} />
          <CentreMessage store={store} />
          <KillFeed store={store} />
          <FpsCounter store={store} />
          <ScreenOverlay store={store} />
          <QualityPrompt store={store} inPanel={false} />
          {children}
        </>
      )}
    </div>
  );
}

export const Crosshair = memo(function Crosshair({ store }: { store: HudStore }) {
  rendered();
  const state = useHud(store, 'crosshair');
  return (
    <div ref={store.hostRef('--spread')} className={`crosshair${state.melee ? ' melee' : ''}${state.ads ? ' ads' : ''}`} data-hud="crosshair" aria-hidden="true">
      <i className="tick top" /><i className="tick bottom" /><i className="tick left" /><i className="tick right" /><i className="dot" />
    </div>
  );
});

export const Health = memo(function Health({ store }: { store: HudStore }) {
  rendered();
  const state = useHud(store, 'health');
  const percent = state.max > 0 ? Math.round(Math.min(1, Math.max(0, state.hp / state.max)) * 100) : 0;
  return (
    <div className="health-row">
      <span>HP</span>
      <div className="health-track" data-hud="health" role="meter" aria-label="Health" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={`${state.hp} of ${state.max} HP`}><div ref={store.hostRef('--health')} data-hud="healthFill" /></div>
      <strong data-hud="hp">{state.hp}</strong>
    </div>
  );
});

export const Ammo = memo(function Ammo({ store }: { store: HudStore }) {
  rendered();
  const state = useHud(store, 'ammo');
  return (
    <>
      <div className="ammo-row">
        <strong className="magazine" data-hud="magazine" aria-label={state.label}>{state.magazine}</strong>
        <span className="reserve" data-hud="reserve">{state.reserve}</span>
        <span className="reloading" data-hud="reloading">{state.reloading ? ' reloading…' : ''}</span>
        <Grenades store={store} />
      </div>
      <div className="ammo-tally" data-hud="tally" aria-hidden="true">
        {Array.from({ length: state.tally }, (_, index) => <i key={index} />)}
      </div>
    </>
  );
});

export const Slots = memo(function Slots({ store }: { store: HudStore }) {
  rendered();
  const slots = useHud(store, 'slots');
  const pad = useHud(store, 'device'), nintendo = useHud(store, 'nintendo');
  return (
    <div className="weapon-slots" data-hud="slots">
      {slots.map((slot, index) => (
        <div className={`weapon-slot${slot.active ? ' active' : ''}${slot.empty ? ' empty' : ''}`} key={`${index}:${slot.name}`}>
          <span className="slot-badge">{index + 1}</span><span>{slot.name}</span><span className="slot-ammo">{slot.ammo}</span>
        </div>
      ))}
      {slots.some(slot => slot.name === 'SWORD')
        ? <div className="melee-hint"><b>{pad ? keyLabel('melee', true, nintendo) : 'F / V'}</b> QUICK SLASH <span>∞</span></div> : null}
    </div>
  );
});

export const Grenades = memo(function Grenades({ store }: { store: HudStore }) {
  rendered();
  const count = useHud(store, 'grenades');
  return (
    <span className="grenades" data-hud="grenades" aria-label={`${count} grenades`}>
      {Array.from({ length: count }, (_, index) => <i className="grenade-icon" aria-hidden="true" key={index} />)}
    </span>
  );
});

export const Score = memo(function Score({ store }: { store: HudStore }) {
  rendered();
  const state = useHud(store, 'score');
  return <div className="top-left hud-block"><div>SCORE <strong data-hud="score">{state.score}</strong></div><div className="combo" data-hud="combo">{state.combo > 1 ? `${state.combo} streak · ×${scoreMultiplier(state.combo)} score` : ''}</div></div>;
});

export const WaveBlock = memo(function WaveBlock({ store }: { store: HudStore }) {
  rendered();
  const state = useHud(store, 'wave');
  return (
    <>
      <div className="wave-line">{state.wave === 0 ? 'TRAINING GROUND' : <>WAVE <strong data-hud="wave">{state.wave}</strong></>}</div>
      <Modifier store={store} />
      <div className="enemies-line"><strong data-hud="enemies">{state.left}</strong> {state.wave === 0 ? 'targets ready' : 'enemies left'}</div>
      <Timer store={store} />
    </>
  );
});

const Modifier = memo(function Modifier({ store }: { store: HudStore }) {
  rendered();
  return <div className="modifier" data-hud="modifier">{useHud(store, 'modifier')}</div>;
});

const Timer = memo(function Timer({ store }: { store: HudStore }) {
  rendered();
  return <div className="timer" data-hud="timer">{useHud(store, 'timer')}</div>;
});

const Weapon = memo(function Weapon({ store }: { store: HudStore }) {
  rendered();
  const state = useHud(store, 'weapon');
  return <><div className="weapon-name" data-hud="weaponName">{state.name}</div><div className="weapon-hint" data-hud="weaponHint">{state.hint}</div></>;
});

export const Boss = memo(function Boss({ store }: { store: HudStore }) {
  rendered();
  const state = useHud(store, 'boss');
  const shown = state.name !== null;
  return <div className={`boss-bar${shown ? ' is-visible' : ''}`} data-hud="boss" aria-hidden={!shown}><div className="boss-name" data-hud="bossName">{state.name ?? ''}</div><div className="boss-track"><div ref={store.hostRef('--boss')} data-hud="bossFill" /></div></div>;
});

/** The character's ability at the foot of the screen: its key, and a ring that fills as it comes back. */
export const Ability = memo(function Ability({ store }: { store: HudStore }) {
  rendered();
  const state = useHud(store, 'ability'), pad = useHud(store, 'device'), mobile = useHud(store, 'mobile');
  if (!state.name || mobile.active) return null;
  return <div className={`ability hud-block${state.ready ? ' ready' : ''}${state.active ? ' active' : ''}`} data-hud="ability">
    <i ref={store.hostRef('--ability')} className="ability-ring"><kbd>{pad ? '▲' : 'B'}</kbd></i>
    <span>{state.name}{state.hint ? <small>{state.hint}</small> : null}</span>
  </div>;
});

export const FocusMeter = memo(function FocusMeter({ store }: { store: HudStore }) {
  rendered();
  const state = useHud(store, 'focus');
  return (
    <div className={`focus-meter${state.show ? ' is-visible' : ''}${state.ready ? ' ready' : ''}`} data-hud="focusMeter" aria-hidden={!state.show}>
      <div className="focus-label" data-hud="focusLabel">{state.label}</div>
      <div className="focus-tube"><div ref={store.hostRef('--focus')} className="focus-fill" data-hud="focusFill" /><div className="focus-flames"><i /><i /><i /></div></div>
      <div className="focus-ready">EXECUTE READY</div>
    </div>
  );
});

export const Stragglers = memo(function Stragglers({ store }: { store: HudStore }) {
  rendered();
  const count = useHud(store, 'stragglers');
  return <div className="stragglers" data-hud="stragglers" aria-hidden="true">
    {Array.from({ length: count }, (_, i) => <i key={i} ref={store.hostRef(`--straggler-${i}`)} style={{ transform: `var(--straggler-${i})` }} />)}
  </div>;
});

const SurvivalHud = memo(function SurvivalHud({ store }: { store: HudStore }) {
  const offer = useHud(store, 'upgrades');
  const evac = useHud(store, 'evac');
  const relay = useHud(store, 'relay');
  const pad = useHud(store, 'device');
  const mobile = useHud(store, 'mobile');
  if (relay) return <div className="relay hud-block" ref={store.hostRef('--relay')}><span>{relay}</span></div>;
  if (!offer && !evac) return null;
  return <section className="upgrade-offer hud-block" data-ui-block="" aria-label="Intermission">
    {offer && <><strong>PICK AN UPGRADE · FIRST CHOICE ON TIMEOUT</strong>
    <div>{offer.map(({ key, rank, rare, combo }, i) => <button type="button" key={key} className={rare ? 'rare' : ''}
      onClick={e => store.onUiAction?.('upgrade', String(i), e.nativeEvent)}>
      {!mobile.active && <kbd>{pad ? ['←', '↓', '→'][i] : i + 1}</kbd>}
      <b>{UPGRADES[key][0]}</b><em>{rare ? 'RARE' : 'R' + rank}</em><small>{UPGRADES[key][1]}</small>
      {combo && <small className="combo-unlock">{combo}</small>}
    </button>)}</div></>}
    {evac > 0 && <button type="button" className="extract" data-act="extract"
      onClick={e => store.onUiAction?.('extract', null, e.nativeEvent)}>
      {!mobile.active && <kbd>{pad ? '↑' : '4'}</kbd>}EXTRACT +{evac} <small>or stay and risk the bonus</small>
    </button>}
  </section>;
});

export const SquadMarks = memo(function SquadMarks({ store }: { store: HudStore }) {
  rendered();
  const labels = useHud(store, 'marks');
  return <div className="squad-marks" data-hud="marks" aria-hidden="true">
    {labels.map((label, i) => <i key={i} ref={store.hostRef(`--mark-${i}`)} style={{ transform: `var(--mark-${i})` }}><span>{label}</span></i>)}
  </div>;
});

/** The samurai execution's targets: brackets on each, red and numbered once locked. */
export const ExecMarks = memo(function ExecMarks({ store }: { store: HudStore }) {
  rendered();
  const marks = useHud(store, 'execMarks');
  return <div className="exec-marks" data-hud="execMarks" aria-hidden="true">
    {marks.map((n, i) => <div key={i} ref={store.hostRef(`--exec-${i}`)} className={`exec-mark${n ? ' locked' : ''}`} style={{ transform: `var(--exec-${i})` }}>
      <i /><i /><i /><i />{n ? <span>{n}</span> : null}
    </div>)}
  </div>;
});

export const Breath = memo(function Breath({ store }: { store: HudStore }) {
  rendered();
  const state = useHud(store, 'breath');
  return <div className={`grapple-breath${state.low ? ' low' : ''}`} data-hud="breath" hidden={!state.shown} aria-label="Grapple breath" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={state.percent}><div ref={store.hostRef('--breath')} data-hud="breathFill" /></div>;
});

export const Scope = memo(function Scope({ store }: { store: HudStore }) {
  rendered();
  const state = useHud(store, 'scope');
  return (
    <div className={`scope ${state.kind}${state.shown ? ' is-visible' : ''}`} data-hud="scope" data-kind={state.kind} aria-hidden={!state.shown}>
      {state.kind === 'acog' ? (
        <svg className="acog-optic" viewBox="0 0 1000 1000" aria-hidden="true">
          <defs>
            <linearGradient id="acog-metal" x2="0.8" y2="1">
              <stop stopColor="#706b60" /><stop offset=".3" stopColor={OPTIC_COLOR.acogBody} />
              <stop offset=".65" stopColor="#171b1c" /><stop offset="1" stopColor="#514e45" />
            </linearGradient>
            <radialGradient id="acog-bevel">
              <stop offset=".67" stopColor="#080b0c" /><stop offset=".74" stopColor="#272826" />
              <stop offset=".84" stopColor="#111516" /><stop offset=".96" stopColor="#30322e" />
              <stop offset="1" stopColor={OPTIC_COLOR.acogRim} />
            </radialGradient>
          </defs>
          <g fill="url(#acog-metal)" stroke="#191d1d" strokeWidth="5">
            <path d="M365 930 L382 838 H618 L635 930 L690 1000 V1500 H310 V1000 Z" />
            <path d="M385 110 V44 Q500 22 615 44 V110 Z" />
            <path d="M405 48 V96 M430 44 V94 M455 41 V93 M480 39 V91 M505 39 V91 M530 40 V92 M555 42 V94 M580 45 V96" stroke="#222624" strokeWidth="9" />
            <path d="M129 345 L83 303 L137 210 L191 158 L300 129 L700 129 L809 158 L863 210 L917 303 L871 345 V655 L917 697 L863 790 L809 842 L700 871 H300 L191 842 L137 790 L83 697 L129 655 Z M780 500 A280 280 0 1 0 220 500 A280 280 0 1 0 780 500" fillRule="evenodd" />
            <circle cx="500" cy="500" r="347" fill="none" stroke="#111515" strokeWidth="140" />
          </g>
          <path d="M914 500 A414 414 0 1 0 86 500 A414 414 0 1 0 914 500 M780 500 A280 280 0 1 0 220 500 A280 280 0 1 0 780 500" fill="url(#acog-bevel)" fillRule="evenodd" />
          <circle cx="500" cy="500" r="294" fill="none" stroke="#050809" strokeWidth="28" />
          <g fill="#0c1011" stroke={OPTIC_COLOR.acogRim} strokeWidth="7">
            <circle cx="175" cy="175" r="48" /><circle cx="825" cy="175" r="48" />
            <circle cx="175" cy="825" r="48" /><circle cx="825" cy="825" r="48" />
            <path d="M28 424 H113 V576 H28 Z M887 424 H972 V576 H887 Z" fill="url(#acog-metal)" />
          </g>
          <path d="M46 443 H99 M46 461 H99 M46 479 H99 M46 497 H99 M46 515 H99 M46 533 H99 M46 551 H99 M901 443 H954 M901 461 H954 M901 479 H954 M901 497 H954 M901 515 H954 M901 533 H954 M901 551 H954" stroke="#121718" strokeWidth="10" />
          <g className="acog-reticle" color={OPTIC_COLOR.reticle}>
            {/* The outer chevron tip is the camera's exact aiming point. */}
            <path className="acog-chevron" d="M500 500 L486 520 L491 520 L500 508 L509 520 L514 520 Z" />
            <path d="M500 566 V724 M491 590 H509 M493 618 H507 M494 648 H506 M495 724 H505" />
            <path className="acog-illuminated" d="M500 520 V574 M488 537 H512 M490 560 H510" />
            <text x="517" y="541">4</text><text x="515" y="564">6</text>
          </g>
        </svg>
      ) : state.kind === 'holo' ? (
        <svg className="holo-optic" viewBox="0 0 1000 1000" aria-hidden="true">
          {/* The holo of Rainbow Six Siege as the eye sees it, in the ACOG overlay's style: a tall tan hood with worn edges
              and a lit right flank, a thick dark rim round a wide window, and a black rear panel with two cross-head screws. */}
          <defs>
            {/* The front face, top to bottom: the worn top edge, the shadow under it, the tan face, the face's dark foot. */}
            <linearGradient id="holo-metal" gradientUnits="userSpaceOnUse" x1="0" y1="220" x2="0" y2="735">
              <stop stopColor="#8f8873" /><stop offset=".05" stopColor="#63544a" /><stop offset=".12" stopColor="#635344" />
              <stop offset=".17" stopColor="#777061" /><stop offset=".35" stopColor={OPTIC_COLOR.holoBody} />
              <stop offset=".88" stopColor="#7b7563" /><stop offset="1" stopColor="#5b5446" />
            </linearGradient>
            <linearGradient id="holo-base-metal" gradientUnits="userSpaceOnUse" x1="0" y1="735" x2="0" y2="1200">
              <stop stopColor="#3f3934" /><stop offset=".1" stopColor="#332e2d" /><stop offset=".4" stopColor={OPTIC_COLOR.holoBase} />
              <stop offset="1" stopColor="#262222" />
            </linearGradient>
            {/* The left of the face is a little in shadow; the right flank catches a warm light. */}
            <linearGradient id="holo-side" gradientUnits="userSpaceOnUse" x1="140" y1="0" x2="885" y2="0">
              <stop stopColor="#000" stopOpacity=".2" /><stop offset=".35" stopColor="#000" stopOpacity="0" />
              <stop offset="1" stopColor="#fff" stopOpacity=".04" />
            </linearGradient>
            <linearGradient id="holo-flank" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#94795c" /><stop offset=".3" stopColor="#856444" /><stop offset="1" stopColor="#755a3f" />
            </linearGradient>
            <linearGradient id="holo-lip" gradientUnits="userSpaceOnUse" x1="140" y1="0" x2="184" y2="0">
              <stop stopColor="#4a4540" /><stop offset=".2" stopColor="#38332f" /><stop offset=".62" stopColor="#38332f" />
              <stop offset=".72" stopColor="#4a4642" /><stop offset=".85" stopColor="#36322f" />
            </linearGradient>
            {/* The rim is the hood's tunnel: dark at the top, lit a little at the bottom. */}
            <linearGradient id="holo-wall" gradientUnits="userSpaceOnUse" x1="0" y1="313" x2="0" y2="690">
              <stop stopColor="#2a2726" /><stop offset=".5" stopColor="#3a3634" /><stop offset="1" stopColor="#514b42" />
            </linearGradient>
            <radialGradient id="holo-screw" cx=".4" cy=".35" r=".7">
              <stop stopColor="#c4c1b7" /><stop offset=".55" stopColor="#8f8d84" /><stop offset="1" stopColor="#5d5b54" />
            </radialGradient>
            <radialGradient id="holo-coat" cx=".5" cy=".5" r=".7">
              <stop offset=".4" stopColor="#b4dcdc" stopOpacity="0" /><stop offset="1" stopColor="#6fa6b0" stopOpacity=".1" />
            </radialGradient>
            {/* The near opening, in the rim's outer edge, and the far one, in the window's: the hood is a tunnel. */}
            <clipPath id="holo-near"><path d="M309 313 H692 Q750 313 750 371 V632 Q750 690 692 690 H309 Q251 690 251 632 V371 Q251 313 309 313 Z" /></clipPath>
            <clipPath id="holo-far"><path d="M331 363 Q500 349 669 363 Q706 365 706 401 V618 Q706 656 669 656 H331 Q294 656 294 618 V401 Q294 365 331 363 Z" /></clipPath>
          </defs>
          <g className="holo-near">
            <g clipPath="url(#holo-near)">
              <g className="holo-far">
                <path d="M-500 -500 H1500 V1500 H-500 Z M331 363 Q294 365 294 401 V618 Q294 656 331 656 H669 Q706 656 706 618 V401 Q706 365 669 363 Q500 349 331 363 Z" fill="url(#holo-wall)" />
                <path d="M331 363 Q500 349 669 363 Q706 365 706 401 V618 Q706 656 669 656 H331 Q294 656 294 618 V401 Q294 365 331 363 Z" fill="url(#holo-coat)" />
                <g clipPath="url(#holo-far)">
                  <g className="holo-still">
                    <g className="holo-reticle" color={OPTIC_COLOR.reticle} stroke="currentColor" fill="none" strokeLinecap="round">
                      <g className="holo-bloom" strokeWidth="7">
                        <circle cx="500" cy="500" r="19" />
                        <path d="M500 474 V485 M500 515 V526 M474 500 H485 M515 500 H526" />
                      </g>
                      <circle className="holo-ring" cx="500" cy="500" r="19" strokeWidth="2.6" />
                      <path d="M500 474 V485 M500 515 V526 M474 500 H485 M515 500 H526" strokeWidth="2.6" />
                      <circle cx="500" cy="500" r="2.4" fill="currentColor" stroke="none" />
                    </g>
                  </g>
                </g>
                <path d="M331 365 H441 L296 466 V401 Q296 368 331 365 Z" fill="#fff" fillOpacity=".05" />
                <path d="M331 363 Q500 349 669 363 Q706 365 706 401 V618 Q706 656 669 656 H331 Q294 656 294 618 V401 Q294 365 331 363 Z" fill="none" stroke="#5c574a" strokeWidth="3" />
              </g>
            </g>
            {/* The hood's face, with the window cut out; the rear panel and the flanks lie over it. */}
            <path d="M140 1500 V680 C140 640 178 628 178 588 V292 Q178 220 250 220 H753 Q825 220 825 292 L885 1500 Z M309 313 Q251 313 251 371 V632 Q251 690 309 690 H692 Q750 690 750 632 V371 Q750 313 692 313 Z" fill="url(#holo-metal)" />
            <path d="M140 1500 V680 C140 640 178 628 178 588 V292 Q178 220 250 220 H753 Q825 220 825 292 L885 1500 Z M309 313 Q251 313 251 371 V632 Q251 690 309 690 H692 Q750 690 750 632 V371 Q750 313 692 313 Z" fill="url(#holo-side)" />
            <path d="M783 228 Q821 232 821 294 L879 1500 H842 L789 316 Q788 262 757 254 Z" fill="url(#holo-flank)" />
            <path d="M143 1500 V682 C145 658 165 640 182 630 V1500 Z" fill="url(#holo-lip)" />
            <path d="M182 1500 V771 Q182 735 218 735 H742 Q778 735 778 771 V1500 Z" fill="url(#holo-base-metal)" stroke="#2a2524" strokeWidth="3" />
            <path d="M309 313 H692 Q750 313 750 371 V632 Q750 690 692 690 H309 Q251 690 251 632 V371 Q251 313 309 313 Z" fill="none" stroke="#262321" strokeWidth="5" />
            <path d="M256 652 Q265 693 309 694 H692 Q736 693 745 652" fill="none" stroke="#a49c86" strokeOpacity=".35" strokeWidth="3" />
            {/* Worn edges: the bare metal shows light along the hood's outline. */}
            <path d="M140 1500 V680 C140 640 178 628 178 588 V292 Q178 220 250 220 H753 Q825 220 825 292 L885 1500" fill="none" stroke="#a39c86" strokeWidth="8" strokeLinejoin="round" />
            <path d="M140 1500 V680 C140 640 178 628 178 588 V292 Q178 220 250 220 H753 Q825 220 825 292 L885 1500" fill="none" stroke="#4d483f" strokeWidth="2" transform="translate(4 5)" strokeOpacity=".6" />
            <g fill="url(#holo-screw)" stroke="#23201f" strokeWidth="3"><circle cx="300" cy="782" r="46" /><circle cx="708" cy="780" r="46" /></g>
            <path d="M274 777 L326 787 M295 756 L305 808 M682 775 L734 785 M703 754 L713 806" stroke="#4a4844" strokeWidth="10" strokeLinecap="round" />
            <path d="M274 777 L326 787 M295 756 L305 808 M682 775 L734 785 M703 754 L713 806" stroke="#2c2a27" strokeWidth="5" strokeLinecap="round" />
          </g>
        </svg>
      ) : <><div className="scope-ring" /><div className="scope-cross horizontal" /><div className="scope-cross vertical" /><div className="scope-dot" /></>}
    </div>
  );
});

export const GrappleReticle = memo(function GrappleReticle({ store }: { store: HudStore }) {
  rendered();
  const state = useHud(store, 'grapple');
  return <div className="grapple-reticle" data-hud="grappleReticle" data-state={state} aria-hidden="true" />;
});

export const Hitmarker = memo(function Hitmarker({ store }: { store: HudStore }) {
  rendered();
  const state = useHud(store, 'hitmarker');
  const ref = useRef<SVGSVGElement>(null), killRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (state.nonce === 0) return;
    const scale = prefersReducedMotion() ? 1 : 1.15;
    const animation = ref.current?.animate([
      { opacity: 1, transform: `translate(-50%, -50%) scale(${scale})` },
      { opacity: 0, transform: 'translate(-50%, -50%) scale(1)' },
    ], { duration: state.crit ? 220 : 150, easing: 'ease-out' });
    return () => animation?.cancel();
  }, [state.nonce, state.crit]);
  useEffect(() => {
    if (state.killNonce === 0) return;
    const animation = killRef.current?.animate([
      { opacity: 1 }, { opacity: 1, offset: 0.55 }, { opacity: 0 },
    ], { duration: 350 });
    return () => animation?.cancel();
  }, [state.killNonce]);
  return <>
    <svg ref={ref} className={`hit-marker${state.crit ? ' crit' : ''}${state.blocked ? ' blocked' : ''}`} viewBox="-20 -20 40 40" data-hud="hitmarker" aria-hidden="true">
      {state.blocked ? <path d="M-12-7v-5h5 M7-12h5v5 M12 7v5H7 M-7 12h-5V7" /> : <>
        <path d="M-14-14l7 7 M14-14l-7 7 M14 14l-7-7 M-14 14l7-7" />
        {state.crit && <path d="M-11-17l7 7 M17-11l-7 7 M11 17l-7-7 M-17 11l7-7" />}
      </>}
    </svg>
    <svg ref={killRef} className="kill-marker" viewBox="0 0 24 26" data-hud="killmarker" aria-hidden="true">
      <path fillRule="evenodd" d="M12 1C5 1 2 5 2 11v6l4 2v5h12v-5l4-2v-6C22 5 19 1 12 1ZM5 10v5h5v-4Zm14 0-5 1v4h5Zm-7 5-2 4h4Zm-3 6v3h2v-3Zm4 0v3h2v-3Z" />
    </svg>
  </>;
});

function DamageDirection({ mark }: { mark: DamageMark }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const animation = ref.current?.animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 1000, easing: 'linear' });
    return () => animation?.cancel();
  }, []);
  return <div ref={ref} className="damage-direction" style={{ transform: `rotate(${mark.angle}rad)` }} />;
}

export const DamageIndicators = memo(function DamageIndicators({ store }: { store: HudStore }) {
  rendered();
  const marks = useHud(store, 'damage');
  return <div className="damage-indicators" data-hud="damageIndicators" aria-hidden="true">{marks.map(mark => <DamageDirection mark={mark} key={mark.id} />)}</div>;
});

function KillLine({ line }: { line: KillLineState }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const animation = ref.current?.animate([
      { opacity: 0, transform: 'translateX(30px)', offset: 0 },
      { opacity: 1, transform: 'translateX(0)', offset: 0.15 },
      { opacity: 1, transform: 'translateX(0)', offset: 0.75 },
      { opacity: 0, transform: 'translateX(0)', offset: 1 },
    ], { duration: 1700 });
    return () => animation?.cancel();
  }, []);
  return <div ref={ref} className="kill-line">{line.text}{line.points > 0 && <strong>{` +${line.points}`}</strong>}</div>;
}

export const KillFeed = memo(function KillFeed({ store }: { store: HudStore }) {
  rendered();
  const lines = useHud(store, 'killFeed');
  return <div className="kill-feed" data-hud="killFeed" role="log" aria-live="polite">{lines.map(line => <KillLine line={line} key={line.id} />)}</div>;
});

export const Spectate = memo(function Spectate({ store }: { store: HudStore }) {
  rendered();
  const state = useHud(store, 'spectate');
  return <div className={`spectate-bar${state.name ? ' is-visible' : ''}`} data-hud="spectate" aria-live="polite">
    {state.name && <><span className="spectate-label">spectating</span> <b>{state.name}</b>{state.status && <span className="spectate-status">{state.status}</span>}</>}
  </div>;
});

export const CentreMessage = memo(function CentreMessage({ store }: { store: HudStore }) {
  rendered();
  const state = useHud(store, 'message');
  const mainRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef<Animation | null>(null);
  useEffect(() => {
    if (state.nonce === 0 || state.main === '') return;
    animationRef.current?.cancel();
    const animation = mainRef.current?.animate([
      { opacity: 0, transform: 'scale(1.7)', filter: 'blur(3px)', offset: 0 },
      { opacity: 1, transform: 'scale(0.95)', filter: 'blur(0)', offset: 0.55 },
      { opacity: 1, transform: 'scale(1)', filter: 'blur(0)', offset: 1 },
    ], { duration: 550, easing: 'ease-out' }) ?? null;
    animationRef.current = animation;
    return () => animation?.cancel();
  }, [state.nonce]);
  useEffect(() => {
    if (state.main === '') animationRef.current?.cancel();
  }, [state.main]);
  const shown = state.main !== '';
  return <div className={`center-message${shown ? ' is-visible' : ''}`} data-hud="message" role="status"><div ref={mainRef} className="message-main" data-hud="messageMain">{state.main}</div><div className="message-sub" data-hud="messageSub">{state.sub}</div></div>;
});

export const TipLine = memo(function TipLine({ store }: { store: HudStore }) {
  rendered();
  const state = useHud(store, 'tip');
  return <div className={`tip-line${state.html ? ' is-visible' : ''}`} data-hud="tip" role="status"><Bold text={state.html} /></div>;
});

export const FpsCounter = memo(function FpsCounter({ store }: { store: HudStore }) {
  rendered();
  const fps = useHud(store, 'fps');
  return fps === null ? null : <div className="fps-counter" data-hud="fps" aria-hidden="true">{fps} FPS</div>;
});

/**
 * The one-time offer when dynamic resolution has hit its floor. It never blocks
 * play. With a menu open it moves inside the panel, so Tab and the panel's
 * focus trap reach its buttons; in play a locked mouse cannot, so it says how.
 */
export const QualityPrompt = memo(function QualityPrompt({ store, inPanel }: { store: HudStore; inPanel: boolean }) {
  rendered();
  const preset = useHud(store, 'qualityPrompt');
  const menuOpen = useHud(store, 'screen') !== null;
  const touch = useHud(store, 'mobile').active;
  if (preset === null || menuOpen !== inPanel) return null;
  const name = preset.charAt(0).toUpperCase() + preset.slice(1);
  const answer = (value: 'yes' | 'no', event: ReactMouseEvent<HTMLButtonElement>): void => {
    event.stopPropagation();
    store.onUiAction?.('gfxLower', value, event.nativeEvent);
  };
  return (
    <div className="quality-prompt" data-hud="qualityPrompt" data-ui-block="" role="status">
      <span>Frame rate is low. Lower graphics to <b>{name}</b>?</span>
      <button type="button" onClick={event => answer('yes', event)}>Lower</button>
      <button type="button" onClick={event => answer('no', event)}>Keep</button>
      {inPanel || touch ? null : <small>Pause to answer</small>}
    </div>
  );
});

export const PvpScore = memo(function PvpScore({ store }: { store: HudStore }) {
  rendered();
  const model = useHud(store, 'pvp');
  return (
    <div className={`top-right hud-block${model !== null ? ' pvp' : ''}`} data-hud="topRight">
      <WaveBlock store={store} />
      <div className="pvp-score" data-hud="pvpScore" hidden={model === null}>{model === null ? null : <PvpPanel model={model} />}</div>
    </div>
  );
});

export const Scoreboard = memo(function Scoreboard({ store }: { store: HudStore }) {
  rendered();
  const model = useHud(store, 'board');
  return <div className="scoreboard" data-hud="board" hidden={model === null}>{model === null ? null : <BoardPanel model={model} />}</div>;
});

/** Kept free under the menu for the hints: `.gamepad .screen-overlay` pads by as much. */
const PAD_HINTS_HEIGHT = 36;

/** What the pad's buttons do on this menu (engine/pad-menu.ts). */
function PadHints({ kind, nintendo }: { kind: string; nintendo: boolean }) {
  const name = (action: string): string => keyLabel(action, true, nintendo);
  const pages = kind === 'main' || kind === 'pause' || kind === 'menu';
  const start = { main: 'start solo', dead: 'restart', pause: 'resume', menu: 'resume', matchOn: 'play' }[kind];
  return <p className="pad-hints" aria-hidden="true">
    <span><b>{name('confirm')}</b> select</span>
    {kind === 'dead' || kind === 'lobby' || kind === 'matchOn' ? null : <span><b>{name('back')}</b> back</span>}
    {pages ? <span><b>{name('page')}</b> page</span> : null}
    {start ? <span><b>{name('pause')}</b> {start}</span> : null}
  </p>;
}

export const ScreenOverlay = memo(function ScreenOverlay({ store }: { store: HudStore }) {
  rendered();
  const view = useHud(store, 'screen');
  const device = useHud(store, 'device');
  const nintendo = useHud(store, 'nintendo');
  const mobile = useHud(store, 'mobile');
  const panelRef = useRef<HTMLElement>(null);

  const click = (event: ReactMouseEvent<HTMLDivElement>): void => {
    const target = event.target instanceof HTMLElement ? event.target : null;
    // A click inside a block belongs to the block; only the backdrop dismisses.
    if (target?.closest('[data-ui-block],input,select,textarea,button,label')) {
      event.stopPropagation();
      return;
    }
    // Starting or restarting a run takes its button (or the confirm key, for
    // controller players): the main menu fills the screen, and a player still
    // firing as they die would skip the death screen.
    if (view?.kind === 'main' || view?.kind === 'dead') return;
    store.onScreenClick?.();
  };

  const key = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (target?.closest('[data-ui-input-block],input,select,textarea,button,summary')) event.stopPropagation();
    if (event.type !== 'keydown' || event.key !== 'Tab') return;
    const panel = panelRef.current;
    if (!panel) return;
    const focusable = [...panel.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,[tabindex="0"]')].filter(el => el.getClientRects().length > 0);
    const first = focusable[0];
    const last = focusable.at(-1);
    const active = panel.ownerDocument.activeElement;
    if (!first) { event.preventDefault(); panel.focus({ preventScroll: true }); }
    else if (event.shiftKey && (active === first || active === panel)) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && active === last) { event.preventDefault(); first.focus(); }
  };

  // A screen change resets the scroll and takes focus; a redraw of the same
  // screen (a status line landing, say) must not yank focus out of an input.
  const kind = view?.kind ?? null;
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || kind === null) return;
    panel.scrollTop = 0;
    panel.focus({ preventScroll: true });
  }, [kind]);

  // Fit menu content to the viewport without scrolling.
  // Observe content too: menu pages and device controls can change independently
  // of the engine's screen model.
  useLayoutEffect(() => {
    const panel = panelRef.current;
    const content = panel?.firstElementChild;
    if (!panel || !content || view === null) return;
    const fit = (): void => {
      panel.style.zoom = '1';
      if (mobile.active) return; // Touch menus scroll; never shrink their targets.
      const zoom = Math.min(1, (window.innerWidth - 24) / panel.scrollWidth, (window.innerHeight - 24 - (device ? PAD_HINTS_HEIGHT : 0)) / panel.scrollHeight);
      panel.style.zoom = zoom.toFixed(3);
    };
    const observer = new ResizeObserver(fit);
    observer.observe(content);
    fit();
    window.addEventListener('resize', fit);
    return () => { observer.disconnect(); window.removeEventListener('resize', fit); };
  }, [view, device, mobile.active]);

  return (
    <div className="screen-overlay" data-hud="screen" data-screen-kind={kind ?? undefined} data-world={worldOf(view?.world)} data-calm={view?.calm ? '' : undefined}
      hidden={view === null} onClick={click} onKeyDown={key} onKeyUp={key}>
      {view === null || view.world === undefined ? null : <Backdrop world={worldOf(view.world)} open={kind !== 'main' && kind !== 'online' && kind !== 'lobby'} />}
      <section ref={panelRef} className="screen-panel" data-hud="panel" data-screen-kind={kind ?? undefined} role="dialog" aria-modal="true" aria-label="Game menu" aria-labelledby={SCREEN_TITLE_ID} tabIndex={-1}>
        <div className="screen-content"><QualityPrompt store={store} inPanel={true} />{view === null ? null : <NintendoPad value={nintendo}><Screen view={view} pad={device} onAction={(act, value, ev) => store.onUiAction?.(act, value, ev)} /></NintendoPad>}<InstallPrompt visible={view?.kind === 'main' && mobile.active} /></div>
      </section>
      {device && view !== null && view.kind !== 'over' ? <PadHints kind={view.kind} nintendo={nintendo} /> : null}
    </div>
  );
});
