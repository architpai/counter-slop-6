import type { HeroId } from './heroes';

/** One layer of a grapple's sound: filtered noise, or a tone. */
export type GrappleCue = { freq: number; end?: number; duration: number; gain: number; delay?: number; attack?: number } &
  ({ noise: BiquadFilterType; Q?: number; highpass?: number } | { tone: OscillatorType });
/** Thrown, bitten, let go; and how high the reel hums (Hz). */
export interface GrappleSound { fire: readonly GrappleCue[]; hit: readonly GrappleCue[]; release: readonly GrappleCue[]; reel: number }

const each = <T>(list: readonly T[], make: (v: T, i: number) => GrappleCue): GrappleCue[] => list.map(make);

/**
 * How each character's grapple sounds to whoever throws it (its looks: render/grapples.ts). About as loud and as long
 * as one another, and nobody else hears them, as before: which one is worn tells an opponent nothing.
 */
export const GRAPPLE_SOUNDS: Readonly<Record<HeroId | 'operator', GrappleSound>> = {
  // Bones, rattling out and closing.
  lostking: {
    fire: each([0, 0.03, 0.055, 0.085, 0.11, 0.15], (delay, i) => ({ noise: 'bandpass', freq: 1500 + (i * 7 % 5) * 330, Q: 7, duration: 0.035, gain: 0.55, delay })),
    hit: [{ noise: 'bandpass', freq: 1100, Q: 5, duration: 0.05, gain: 0.6 }, { noise: 'bandpass', freq: 1900, Q: 6, duration: 0.04, gain: 0.4, delay: 0.045 }, { tone: 'triangle', freq: 210, end: 120, duration: 0.09, gain: 0.3 }],
    release: each([0, 0.04, 0.09], (delay, i) => ({ noise: 'bandpass', freq: 2100 - i * 400, Q: 7, duration: 0.03, gain: 0.3, delay })), reel: 300,
  },
  // Wood creaks, leaves follow.
  oldstag: {
    fire: [{ tone: 'sawtooth', freq: 95, end: 170, duration: 0.2, gain: 0.16 }, { noise: 'bandpass', freq: 3200, end: 5200, Q: 0.8, duration: 0.24, gain: 0.3, attack: 0.05 }],
    hit: [{ noise: 'bandpass', freq: 420, Q: 2, duration: 0.09, gain: 0.55 }, { tone: 'sawtooth', freq: 150, end: 85, duration: 0.2, gain: 0.13, delay: 0.03 }, { noise: 'highpass', freq: 4200, duration: 0.18, gain: 0.14, delay: 0.05, attack: 0.03 }],
    release: [{ noise: 'highpass', freq: 3600, duration: 0.14, gain: 0.18, attack: 0.02 }], reel: 260,
  },
  // Cloth, cracked like a whip.
  seasonone: {
    fire: [{ noise: 'bandpass', freq: 700, end: 2800, Q: 1.1, duration: 0.17, gain: 0.45, attack: 0.03 }, { noise: 'highpass', freq: 3000, duration: 0.03, gain: 0.35, delay: 0.15 }],
    hit: [{ noise: 'highpass', freq: 2200, duration: 0.045, gain: 0.55 }, { noise: 'bandpass', freq: 520, end: 260, Q: 1.2, duration: 0.11, gain: 0.4 }],
    release: [{ noise: 'bandpass', freq: 2200, end: 700, Q: 1.1, duration: 0.14, gain: 0.25 }], reel: 520,
  },
  // Steel cable whines, bronze goes in.
  dragoon: {
    fire: [{ noise: 'highpass', freq: 1800, duration: 0.06, gain: 0.4 }, { tone: 'sawtooth', freq: 640, end: 1750, duration: 0.2, gain: 0.12 }, { tone: 'sine', freq: 1900, end: 2500, duration: 0.2, gain: 0.05 }],
    hit: [{ tone: 'triangle', freq: 130, end: 48, duration: 0.17, gain: 0.55 }, { noise: 'lowpass', freq: 900, end: 200, duration: 0.1, gain: 0.45 }, { tone: 'sine', freq: 1480, end: 1420, duration: 0.24, gain: 0.05 }],
    release: [{ tone: 'sawtooth', freq: 1300, end: 420, duration: 0.13, gain: 0.1 }], reel: 640,
  },
  // A bell, and a note under it.
  paladin: {
    fire: each([660, 990, 1320], (freq, i) => ({ tone: i ? 'sine' : 'triangle', freq, duration: 0.26, gain: 0.13 - i * 0.03, delay: i * 0.035 })),
    hit: [...each([880, 2420, 3700], (freq, i): GrappleCue => ({ tone: 'sine', freq, end: freq * 0.995, duration: 0.42 - i * 0.1, gain: 0.17 - i * 0.045 })), { noise: 'highpass', freq: 3500, duration: 0.03, gain: 0.2 }],
    release: [{ tone: 'sine', freq: 990, end: 660, duration: 0.16, gain: 0.11 }], reel: 420,
  },
  // A rocket, a servo, a clank.
  markvii: {
    fire: [{ noise: 'lowpass', freq: 500, end: 2600, duration: 0.24, gain: 0.5 }, { tone: 'square', freq: 220, end: 480, duration: 0.09, gain: 0.07 }],
    hit: [{ tone: 'square', freq: 340, end: 170, duration: 0.07, gain: 0.2 }, { noise: 'bandpass', freq: 2600, Q: 3, duration: 0.05, gain: 0.5 }, { tone: 'square', freq: 520, end: 260, duration: 0.08, gain: 0.07, delay: 0.09 }],
    release: [{ tone: 'square', freq: 480, end: 210, duration: 0.11, gain: 0.08 }, { noise: 'bandpass', freq: 1800, Q: 3, duration: 0.03, gain: 0.25, delay: 0.09 }], reel: 760,
  },
  // One deep note.
  eclipse: {
    fire: [{ tone: 'sine', freq: 82, end: 164, duration: 0.3, gain: 0.42 }, { tone: 'triangle', freq: 246, end: 328, duration: 0.24, gain: 0.1, attack: 0.05 }],
    hit: [{ tone: 'sine', freq: 110, end: 55, duration: 0.36, gain: 0.5 }, { tone: 'triangle', freq: 440, duration: 0.3, gain: 0.08 }, { noise: 'highpass', freq: 5000, duration: 0.03, gain: 0.18 }],
    release: [{ tone: 'sine', freq: 220, end: 82, duration: 0.2, gain: 0.24 }], reel: 180,
  },
  // A flock, taking off.
  fallen: {
    fire: each([0, 0.045, 0.085, 0.12, 0.15, 0.18], (delay, i) => ({ noise: 'bandpass', freq: 780 + i * 130, Q: 1.3, duration: 0.05, gain: 0.42 - i * 0.03, delay, attack: 0.012 })),
    hit: [{ noise: 'bandpass', freq: 900, end: 420, Q: 1, duration: 0.12, gain: 0.5, attack: 0.01 }, { noise: 'highpass', freq: 3000, duration: 0.09, gain: 0.18, delay: 0.03 }],
    release: each([0, 0.05, 0.095], (delay, i) => ({ noise: 'bandpass', freq: 1000 - i * 160, Q: 1.3, duration: 0.05, gain: 0.26, delay, attack: 0.012 })), reel: 340,
  },
  // The sting of a boss fight.
  finalboss: {
    fire: each([147, 156, 220], (freq, i) => ({ tone: 'sawtooth', freq, duration: 0.09 + (i === 2 ? 0.08 : 0), gain: 0.15, delay: i * 0.06 })),
    hit: [{ tone: 'sawtooth', freq: 73, duration: 0.3, gain: 0.24 }, { tone: 'sawtooth', freq: 110, duration: 0.3, gain: 0.14 }, { noise: 'lowpass', freq: 1200, end: 150, duration: 0.14, gain: 0.4 }],
    release: [{ tone: 'sawtooth', freq: 220, end: 110, duration: 0.14, gain: 0.12 }], reel: 220,
  },
  // Prize machine music, then a click.
  insertcoin: {
    fire: each([784, 988, 1175, 1568], (freq, i) => ({ tone: 'square', freq, duration: 0.055, gain: 0.09, delay: i * 0.05 })),
    hit: [{ noise: 'highpass', freq: 2600, duration: 0.03, gain: 0.45 }, { tone: 'square', freq: 1047, duration: 0.06, gain: 0.09, delay: 0.02 }, { tone: 'square', freq: 1568, duration: 0.1, gain: 0.09, delay: 0.08 }],
    release: each([1175, 784], (freq, i) => ({ tone: 'square', freq, duration: 0.05, gain: 0.08, delay: i * 0.05 })), reel: 560,
  },
  // Ribbit. Boing.
  handheld: {
    fire: [{ tone: 'square', freq: 180, end: 260, duration: 0.06, gain: 0.13 }, { tone: 'square', freq: 210, end: 340, duration: 0.09, gain: 0.13, delay: 0.08 }],
    hit: [{ noise: 'lowpass', freq: 1500, end: 500, duration: 0.05, gain: 0.45 }, { tone: 'triangle', freq: 280, end: 760, duration: 0.1, gain: 0.24 }, { tone: 'triangle', freq: 700, end: 360, duration: 0.1, gain: 0.14, delay: 0.1 }],
    release: [{ tone: 'square', freq: 420, end: 170, duration: 0.1, gain: 0.1 }], reel: 480,
  },
  // The launcher's pop, and steel that bites.
  operator: {
    fire: [{ noise: 'lowpass', freq: 1600, end: 260, duration: 0.09, gain: 0.55 }, { tone: 'triangle', freq: 210, end: 80, duration: 0.09, gain: 0.3 }, { noise: 'highpass', freq: 2400, duration: 0.14, gain: 0.15, delay: 0.05 }],
    hit: [{ noise: 'highpass', freq: 2000, duration: 0.04, gain: 0.45 }, { tone: 'square', freq: 300, end: 200, duration: 0.08, gain: 0.25 }, { tone: 'sine', freq: 2100, end: 2000, duration: 0.14, gain: 0.05 }],
    release: [{ noise: 'highpass', freq: 2600, duration: 0.03, gain: 0.3 }, { tone: 'sawtooth', freq: 800, end: 300, duration: 0.11, gain: 0.09 }], reel: 380,
  },
};
