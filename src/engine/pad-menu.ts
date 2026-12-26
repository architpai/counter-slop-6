import type { Input } from './input';

/** Text fields are left out: a pad has nothing to type with, and focus there would be a dead end. */
const REACHABLE = 'button:not(:disabled), summary, select:not(:disabled), input:not(:disabled):not([type="text"])';
type Box = { left: number; top: number; right: number; bottom: number };

/** Pixels a second the right stick scrolls a page at full tilt. */
const SCROLL = 1100;
/** The death screen ignores the pad this long: a jump pressed as you died must not skip it. */
const DEATH_GUARD = 0.6;

const visible = (el: HTMLElement): boolean =>
  el.getClientRects().length > 0 && (el.checkVisibility?.({ visibilityProperty: true }) ?? true);

/**
 * How far `to` is from `from` going (dx, dy); null when it does not lie that way. Straight ahead wins:
 * a sideways miss costs more than distance does.
 */
export function reach(from: Box, to: Box, dx: number, dy: number): number | null {
  const flat = dx !== 0, sign = flat ? dx : dy;
  const [aLo, aHi, bLo, bHi] = flat ? [from.left, from.right, to.left, to.right] : [from.top, from.bottom, to.top, to.bottom];
  const [cLo, cHi, dLo, dHi] = flat ? [from.top, from.bottom, to.top, to.bottom] : [from.left, from.right, to.left, to.right];
  if (((bLo + bHi) - (aLo + aHi)) * sign <= 2) return null;
  const gap = sign > 0 ? bLo - aHi : aLo - bHi;
  // Overlapping along the way as well as across it is the same row (or column), not the next one.
  if (gap < -0.5 * Math.min(aHi - aLo, bHi - bLo)) return null;
  const miss = Math.max(0, dLo - cHi, cLo - dHi), skew = Math.abs((cLo + cHi) - (dLo + dHi)) / 2;
  return Math.max(0, gap) + miss * 3 + skew * 0.25;
}

/** Sets a form control the way a hand would, so React hears of it. */
function setNative(el: HTMLInputElement | HTMLSelectElement, value: string): void {
  const proto = el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLSelectElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLInputElement ? 'input' : 'change', { bubbles: true }));
}

/** Left and right on a slider or a list change it. False for everything else, which they leave. */
function adjust(el: Element | null, by: number, wrap = false): boolean {
  if (el instanceof HTMLSelectElement) {
    const n = el.options.length;
    let at = el.selectedIndex;
    do at = wrap ? (at + by + n) % n : at + by; while (el.options[at]?.disabled && at !== el.selectedIndex);
    const option = el.options[at];
    if (option && at !== el.selectedIndex) setNative(el, option.value);
    return true;
  }
  if (!(el instanceof HTMLInputElement) || el.type !== 'range') return false;
  const min = Number(el.min || 0), max = Number(el.max || 100), step = Number(el.step) || 1;
  // About twenty presses from end to end, whatever the slider's own step.
  const stride = Math.max(step, Math.round((max - min) / 20 / step) * step);
  const next = Math.min(max, Math.max(min, Number(el.value) + by * stride));
  if (next !== Number(el.value)) setNative(el, String(next));
  return true;
}

/**
 * Drives the open menu from a gamepad. The menus stay plain DOM: this moves focus between their controls by where
 * they are on the screen, and clicks them. `Input.menuPad` owns the buttons, so nothing pressed here reaches the game.
 */
export class PadMenu {
  /** The screen the focus was placed on, and where it was: a redraw can take the focused control away. */
  #kind: string | null = null;
  #box: Box | null = null;
  #age = 0;
  #enter = false;

  constructor(private input: Input, private doc: Document) {}

  /** `start` is what the background or the Start button does: play, resume or restart. True while the pad has the menu. */
  update(dt: number, start: () => void): boolean {
    const pad = this.input.menuPad(dt);
    const panel = this.doc.querySelector<HTMLElement>('.screen-panel');
    if (!panel) return false;
    const kind = panel.dataset.screenKind ?? null, changed = kind !== this.#kind;
    if (changed) { this.#kind = kind; this.#box = null; this.#age = 0; this.#enter = false; }
    this.#age += dt;
    if (!pad) return this.input.usingGamepad;
    if (kind === 'dead' && this.#age < DEATH_GUARD) return true;

    const dialog = this.doc.querySelector<HTMLDialogElement>('dialog[open]'), root = dialog ?? panel;
    const items = [...root.querySelectorAll<HTMLElement>(REACHABLE)].filter(visible);
    const page = this.#enter ? root.querySelector<HTMLElement>('.menu-page') : null;
    this.#enter = false;
    let at = items.find(el => el === this.doc.activeElement) ?? null;
    if (page) at = this.#focus(this.#entry(items.filter(el => page.contains(el))) ?? at);
    else if (!at) at = this.#focus(this.#nearest(items) ?? items.find(el => el.matches('.screen-button.primary')) ?? items[0] ?? null);

    if (pad.start) { if (!dialog) start(); return true; }
    if (pad.back) { this.#back(root, dialog, start); return true; }
    if (pad.page) this.#turnPage(root, pad.page);
    else if (pad.select) {
      if (!at) start();
      else if (at instanceof HTMLSelectElement) adjust(at, 1, true);
      else at.click();
    } else if (pad.x || pad.y) {
      if (!(pad.x && adjust(at, pad.x))) at = this.#focus(this.#next(items, at, pad.x, pad.y) ?? at);
    }
    this.#look(root, at, pad, dt);
    // Kept for next frame: what was clicked may be gone by then.
    if (at?.isConnected && visible(at)) this.#box = at.getBoundingClientRect();
    return true;
  }

  #focus(el: HTMLElement | null): HTMLElement | null {
    if (!el) return null;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return el;
  }

  #next(items: HTMLElement[], from: HTMLElement | null, dx: number, dy: number): HTMLElement | null {
    if (!from) return null;
    const box = from.getBoundingClientRect();
    let best: HTMLElement | null = null, least = Infinity;
    for (const el of items) {
      const far = el === from ? null : reach(box, el.getBoundingClientRect(), dx, dy);
      if (far !== null && far < least) { least = far; best = el; }
    }
    return best;
  }

  /** The control closest to where focus last was. */
  #nearest(items: HTMLElement[]): HTMLElement | null {
    const box = this.#box;
    if (!box) return null;
    const off = (el: HTMLElement): number => {
      const r = el.getBoundingClientRect();
      return Math.hypot(r.left + r.right - box.left - box.right, r.top + r.bottom - box.top - box.bottom);
    };
    return items.reduce<HTMLElement | null>((best, el) => !best || off(el) < off(best) ? el : best, null);
  }

  /** Where a freshly turned page starts: what is chosen on it, or its first control. */
  #entry(items: HTMLElement[]): HTMLElement | null {
    return items.find(el => el.getAttribute('aria-pressed') === 'true') ?? items[0] ?? null;
  }

  #turnPage(root: HTMLElement, by: number): void {
    const tabs = [...root.querySelectorAll<HTMLElement>('.menu-nav button')];
    if (!tabs.length) return;
    const open = tabs.findIndex(tab => tab.getAttribute('aria-pressed') === 'true');
    tabs[(open + by + tabs.length) % tabs.length]?.click();
    this.#enter = true; // Once React has drawn it.
  }

  #back(root: HTMLElement, dialog: HTMLDialogElement | null, start: () => void): void {
    if (dialog) { dialog.dispatchEvent(new Event('cancel', { cancelable: true })); return; }
    if (this.#kind === 'pause' || this.#kind === 'menu' || this.#kind === 'matchOn') { start(); return; }
    if (this.#kind === 'main') {
      const play = root.querySelector<HTMLElement>('.menu-nav button');
      if (play?.getAttribute('aria-pressed') === 'false') play.click();
      this.#focus(root.querySelector<HTMLElement>('.screen-button.primary'));
      return;
    }
    // Leaving a lobby or a finished run is a choice of its own, never a slip of the thumb.
    root.querySelector<HTMLElement>('[data-act="back"]')?.click();
  }

  /** The right stick and the triggers: the character on show turns and zooms, any other page scrolls. */
  #look(root: HTMLElement, at: HTMLElement | null, pad: { lookX: number; lookY: number; zoom: number }, dt: number): void {
    if (!pad.lookX && !pad.lookY && !pad.zoom) return;
    const model = root.querySelector<HTMLElement>('.character-stage[data-live] .character-model');
    if (model) {
      model.dispatchEvent(new CustomEvent('stagelook', { detail: { yaw: pad.lookX * dt * 3.2, pitch: pad.lookY * dt * 1.6, zoom: Math.exp(pad.zoom * dt * 1.4) } }));
      return;
    }
    if (!pad.lookY) return;
    const inner = at?.closest('.menu-page') ?? root.querySelector('.menu-page');
    for (let el: Element | null = inner ?? root; el; el = el === root ? null : el.parentElement) {
      if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) {
        el.scrollTop += pad.lookY * SCROLL * dt;
        return;
      }
    }
  }
}
