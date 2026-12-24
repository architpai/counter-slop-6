// Music composition from docs/spec/hud-audio-ui.md, sections 12.2–12.5.
export interface Tune {
  bpm: number;
  stepsPerBar: number;
  bars: number;
  steps: number;
}

export const TUNES = {
  downtown: { bpm: 156, stepsPerBar: 16, bars: 56, steps: 896 },
  mexico: { bpm: 150, stepsPerBar: 12, bars: 16, steps: 192 },
  shibuya: { bpm: 144, stepsPerBar: 16, bars: 40, steps: 640 },
  arcade: { bpm: 168, stepsPerBar: 16, bars: 16, steps: 256 },
  outpost: { bpm: 126, stepsPerBar: 16, bars: 16, steps: 256 },
  gravehollow: { bpm: 138, stepsPerBar: 12, bars: 16, steps: 192 },
} satisfies Record<string, Tune>;

export type TuneKey = keyof typeof TUNES;

/** One melody onset. A bar slot holding `null` is a rest or a held step. */
export interface Note {
  note: number;
  length: number;
}

/** One bar of the note table, one slot per step. */
type Bar = (Note | null)[];

/** Root MIDI note plus the interval to its third: major 4, minor 3. */
type Chord = [number, number];

/** What `scheduleStep` hands back for one oscillator voice. */
export interface ToneStep {
  type: OscillatorType;
  freq: number;
  end: number;
  duration: number;
  gain: number;
  at: number;
}

/** What `scheduleStep` hands back for one noise voice. */
export interface NoiseStep {
  type: BiquadFilterType;
  freq: number;
  duration: number;
  gain: number;
  at: number;
}

export type ScheduleTone = (options: ToneStep) => void;
export type ScheduleNoise = (options: NoiseStep) => void;

/**
 * Index a static table. Every index below is already reduced into range, so a
 * miss means the table itself is malformed — which throws today too, one step
 * later, as a NaN frequency.
 */
const pick = <T>(table: readonly T[], index: number): T => {
  const value = table[index];
  if (value === undefined) throw new RangeError(`audio.tunes: index ${index} out of range`);
  return value;
};

/** Same, for the chord tables: every name in a progression is a key. */
const chordOf = (table: Record<string, Chord>, name: string): Chord => {
  const found = table[name];
  if (!found) throw new Error(`audio.tunes: unknown chord "${name}"`);
  return found;
};

// Each token is MIDI:length. A dash is a rest; held steps have no new onset.
const bars = (rows: string[]): Bar[] => rows.map((row) => row.split(' ').flatMap((token) => {
  const [pitch, count] = token.split(':');
  const length = Number(count);
  return [pitch === '-' ? null : { note: Number(pitch), length }, ...new Array<Note | null>(length - 1).fill(null)];
}));

const hook = bars([
  '76:2 79:2 84:3 -:1 79:2 76:2 -:4',
  '74:3 79:3 83:2 81:2 79:4 -:2',
  '81:2 84:2 88:4 86:2 84:2 81:4',
  '77:2 81:2 84:2 81:2 79:2 77:2 76:2 74:2',
]);
const tailA = bars([
  '72:2 76:2 79:4 -:2 84:4 -:2',
  '83:2 81:2 79:2 74:4 -:2 79:2 81:2',
  '81:3 77:3 84:3 81:3 79:4',
  '79:4 77:2 76:2 74:4 -:4',
]);
const tailB = bars([
  '76:2 79:2 84:2 88:6 -:4',
  '86:2 83:2 79:4 -:2 81:2 83:4',
  '84:2 81:2 77:4 81:2 84:2 86:4',
  '83:3 -:1 79:3 -:1 74:4 -:4',
]);
const bridge = bars([
  '69:2 69:2 72:2 76:4 -:2 69:4',
  '65:2 65:2 69:2 72:4 -:2 74:2 72:2',
  '76:2 76:2 74:2 72:4 -:2 67:4',
  '71:2 74:2 79:4 -:2 77:2 76:2 74:2',
  '69:2 69:2 72:2 76:4 -:2 81:4',
  '77:3 -:1 77:2 81:2 84:8',
  '83:2 81:2 79:4 74:4 79:4',
  '83:2 86:6 -:8',
]);
const breakdown = bars([
  '81:8 84:8', '83:8 86:8', '79:8 76:8', '81:12 -:4',
  '77:4 81:4 84:8', '79:4 83:4 86:8', '88:8 86:4 84:4', '79:4 -:12',
]);
const chorus = bars([
  '84:3 86:1 88:4 -:2 79:6',
  '83:3 79:1 76:4 -:2 83:6',
  '81:3 84:1 81:4 -:2 77:6',
  '79:2 81:2 83:4 86:4 -:4',
  '84:3 86:1 88:4 -:2 86:3 84:3',
  '83:3 79:1 76:4 -:2 83:3 84:3',
  '81:2 84:2 81:2 77:4 -:2 81:4',
  '79:4 83:2 86:2 79:4 -:4',
]);
const chords: Record<string, Chord> = { C: [60, 4], G: [55, 4], Am: [57, 3], F: [53, 4], Em: [52, 3] };
const progression = (names: string): Chord[] => names.split(' ').map((name) => chordOf(chords, name));
const A = progression('C G Am F C G F G');
const B = progression('Am F C G Am F G G');
const C = progression('F G Em Am F G C C');
const D = progression('C Em F G C Em F G');

interface Section {
  melody: Bar[];
  chords: Chord[];
  bass: 'bounce' | 'drive' | 'sparse' | 'pump';
  drums: 'full' | 'driving' | 'sparse';
  arp?: boolean;
  shadow?: number;
  echo?: boolean;
  counter?: boolean;
}

const sections: Section[] = [
  { melody: [...hook, ...tailA], chords: A, bass: 'bounce', drums: 'full', arp: true },
  { melody: [...hook, ...tailB], chords: A, bass: 'bounce', drums: 'full', arp: true, shadow: 0.02 },
  { melody: bridge, chords: B, bass: 'drive', drums: 'driving' },
  { melody: breakdown, chords: C, bass: 'sparse', drums: 'sparse', echo: true },
  { melody: chorus, chords: D, bass: 'pump', drums: 'full', counter: true, shadow: 0.02 },
  { melody: [...hook, ...tailA], chords: A, bass: 'bounce', drums: 'full', arp: true, shadow: 0.045 },
  { melody: chorus, chords: D, bass: 'pump', drums: 'driving', arp: true, counter: true, shadow: 0.03 },
];
const mexicoMelody = bars([
  '74:2 79:2 83:2 86:4 83:2',
  '84:2 83:2 81:2 78:4 81:2',
  '79:2 83:2 86:2 91:4 86:2',
  '83:4 79:4 74:4',
  '76:2 79:2 84:2 88:4 84:2',
  '86:2 83:2 79:2 83:4 86:2',
  '81:2 84:2 78:2 81:4 84:2',
  '83:2 81:2 79:8',
  '79:4 83:4 86:4',
  '88:2 86:2 83:2 79:4 -:2',
  '84:2 88:2 91:4 88:2 84:2',
  '86:4 83:4 79:4',
  '81:2 84:2 88:2 86:4 84:2',
  '83:2 86:2 91:4 88:2 86:2',
  '84:2 83:2 81:2 79:4 78:2',
  '79:6 -:2 74:4',
]);
const mexicoChords: Record<string, Chord> = { G: [67, 4], D7: [62, 4], C: [60, 4], Em: [64, 3], Am: [69, 3] };
const mexicoProgression: Chord[] = 'G D7 G G C G D7 G G Em C G Am D7 C G'.split(' ').map((name) => chordOf(mexicoChords, name));

/**
 * Shibuya: city pop in D major. Seventh chords as (root, third, seventh); the verse and the chorus ride the "royal
 * road" (IVmaj7 V7 iii7 vi7), the bridge "Just the Two of Us" (IVmaj7 III7 vi7 I7).
 */
type Chord7 = [number, number, number];
const shibuyaChords: Record<string, Chord7> = {
  Gmaj7: [55, 4, 11], A7: [57, 4, 10], Fsm7: [54, 3, 10], Bm7: [59, 3, 10], Fs7: [54, 4, 10], D7: [50, 4, 10],
  Em7: [52, 3, 10], Dmaj7: [50, 4, 11],
};
const shibuyaProgression = (names: string): Chord7[] => names.split(' ').map((name) => {
  const found = shibuyaChords[name];
  if (!found) throw new Error(`audio.tunes: unknown chord "${name}"`);
  return found;
});
const verse = bars([
  '78:2 81:2 83:3 81:1 78:4 -:2 76:2',
  '76:2 78:2 81:3 79:1 76:6 -:2',
  '73:2 76:2 78:3 76:1 73:4 71:2 73:2',
  '74:6 -:2 71:2 74:2 76:2 78:2',
  '78:2 81:2 83:3 86:1 85:4 -:2 83:2',
  '81:2 79:2 76:3 79:1 81:6 -:2',
  '83:3 81:1 78:4 81:2 83:2 86:4',
  '85:8 -:4 81:2 83:2',
]);
const crossing = bars([
  '83:4 81:2 78:2 76:4 78:4',
  '82:4 78:2 76:2 73:6 -:2',
  '74:2 78:2 81:2 86:6 -:2 85:2',
  '84:4 81:2 78:2 74:4 72:4',
  '83:2 86:2 90:4 88:2 86:2 83:4',
  '85:2 82:2 78:4 82:2 85:2 88:4',
  '86:3 83:1 79:4 83:2 86:2 88:4',
  '85:4 -:2 81:2 79:2 76:2 73:4',
]);
const scramble = bars([
  '86:2 86:2 85:2 86:4 88:2 90:4',
  '88:3 86:1 85:4 81:4 -:2 85:2',
  '85:2 85:2 83:2 85:4 86:2 88:4',
  '86:3 85:1 83:4 78:4 -:4',
  '86:2 86:2 85:2 86:4 88:2 90:4',
  '91:4 90:2 88:2 85:4 88:4',
  '90:3 88:1 86:4 85:2 86:2 81:4',
  '86:8 -:8',
]);
interface ShibuyaSection {
  melody: Bar[];
  chords: Chord7[];
  hats: 'eighths' | 'sixteenths';
  echo?: boolean;
  bells?: boolean;
  shimmer?: number;
}
const royal = shibuyaProgression('Gmaj7 A7 Fsm7 Bm7 Gmaj7 A7 Bm7 Bm7');
const home = shibuyaProgression('Gmaj7 A7 Fsm7 Bm7 Gmaj7 A7 Dmaj7 Dmaj7');
const shibuyaSections: ShibuyaSection[] = [
  { melody: verse, chords: royal, hats: 'eighths' },
  { melody: verse, chords: royal, hats: 'sixteenths', echo: true },
  { melody: crossing, chords: shibuyaProgression('Gmaj7 Fs7 Bm7 D7 Gmaj7 Fs7 Em7 A7'), hats: 'eighths', echo: true },
  { melody: scramble, chords: home, hats: 'sixteenths', bells: true, shimmer: 0.02 },
  { melody: scramble, chords: home, hats: 'sixteenths', bells: true, shimmer: 0.035, echo: true },
];
/** The slap bass's sixteenths: an offset from the bass root (`7` the fifth, `-1` the approach), its length, its gain. */
const SLAP: Readonly<Record<number, readonly [number, number, number]>> = {
  0: [0, 1.5, 0.17], 3: [12, 0.8, 0.11], 6: [0, 1.5, 0.15], 8: [7, 1.5, 0.15], 10: [12, 0.8, 0.11], 14: [-1, 1.4, 0.15],
};

const midi = (note: number): number => 440 * 2 ** ((note - 69) / 12);
function thirdBelow(note: number): number {
  const scale = [7, 9, 11, 0, 2, 4, 6];
  const degree = scale.indexOf(note % 12);
  if (degree < 0) return note - 4;
  const pitch = pick(scale, (degree + 5) % 7);
  let harmony = note - 1;
  while ((harmony % 12 + 12) % 12 !== pitch) harmony--;
  return harmony;
}

/** The three worlds: a chip tune in A minor, a march in D minor and a graveyard waltz in A harmonic minor. */
const worldChords: Record<string, Chord> = { Am: [69, 3], F: [65, 4], C: [60, 4], G: [67, 4], Em: [64, 3], Dm: [62, 3], Bb: [70, 4], Gm: [67, 3], A: [69, 4], E: [64, 4] };
const worldProgression = (names: string): Chord[] => names.split(' ').map((name) => chordOf(worldChords, name));
const WORLD_TUNES = {
  arcade: {
    chords: worldProgression('Am F C G Am F G C F G Em Am F G Am Am'),
    melody: bars([
      '69:2 72:2 76:2 81:4 79:2 76:4', '77:2 76:2 72:4 69:2 72:2 77:4', '79:3 76:3 72:2 67:2 72:2 76:4', '74:3 71:3 67:2 71:2 74:2 79:4',
      '81:4 84:2 81:2 79:2 76:2 72:4', '77:2 81:2 84:4 81:2 77:2 72:4', '83:3 79:3 74:2 71:2 74:2 79:4', '84:6 -:2 76:2 79:2 84:4',
      '81:1 -:1 81:1 -:1 77:2 72:2 77:4 81:4', '83:1 -:1 83:1 -:1 79:2 74:2 79:4 83:4', '79:2 83:2 88:4 83:2 79:2 76:4', '81:2 84:2 88:4 84:4 81:4',
      '77:2 81:2 84:2 89:2 88:2 84:2 81:4', '79:2 83:2 86:2 91:2 89:2 86:2 83:4', '88:6 84:2 81:4 76:4', '81:8 -:4 76:2 74:2',
    ]),
  },
  outpost: {
    chords: worldProgression('Dm Bb F C Dm Gm A Dm F C Gm A Dm Bb A Dm'),
    melody: bars([
      '62:3 62:1 65:4 69:4 74:4', '74:3 72:1 70:4 65:4 70:4', '69:3 70:1 72:4 69:4 65:4', '67:6 64:2 60:4 64:4',
      '62:3 62:1 65:4 69:4 77:4', '74:3 72:1 70:4 67:4 70:4', '69:3 70:1 69:4 73:4 76:4', '74:12 -:4',
      '77:4 76:2 74:2 72:8', '76:4 74:2 72:2 67:8', '74:4 72:2 70:2 67:4 70:4', '69:4 73:4 76:4 79:4',
      '81:6 79:2 77:4 74:4', '77:6 74:2 70:4 74:4', '76:3 74:1 73:4 69:4 73:4', '74:12 -:4',
    ]),
  },
  gravehollow: {
    chords: worldProgression('Am E Am Dm F Dm E Am C G F E Dm Am E Am'),
    melody: bars([
      '76:4 72:4 69:4', '71:4 68:4 64:4', '69:2 71:2 72:4 76:4', '77:8 74:4', '81:4 77:4 72:4', '77:4 74:4 69:4', '76:2 74:2 72:2 71:2 68:4', '69:8 -:4',
      '79:6 76:2 72:4', '74:6 71:2 67:4', '77:6 72:2 69:4', '76:6 71:2 68:4', '77:4 81:4 86:4', '84:4 81:4 76:4', '80:2 83:2 88:4 83:4', '81:8 -:4',
    ]),
  },
} as const;

export function scheduleStep(
  key: TuneKey,
  index: number,
  at: number,
  intensity: number,
  tone: ScheduleTone,
  noise: ScheduleNoise,
): void {
  const mexico = key === 'mexico';
  const tune = TUNES[key];
  const position = ((index % tune.steps) + tune.steps) % tune.steps;
  const bar = Math.floor(position / tune.stepsPerBar);
  const s = position % tune.stepsPerBar;
  const step = 60 / tune.bpm / 4;
  const play = (type: OscillatorType, freq: number, duration: number, gain: number, delay = 0, end = freq): void =>
    tone({ type, freq, end, duration, gain, at: at + delay });
  const percussion = (type: BiquadFilterType, freq: number, duration: number, gain: number): void =>
    noise({ type, freq, duration, gain, at });

  if (mexico) {
    const [root, third] = pick(mexicoProgression, bar);
    const lead = pick(mexicoMelody, bar)[s] ?? null;
    if (lead) {
      const duration = lead.length * step * 0.9;
      play('square', midi(lead.note), duration, 0.1);
      play('square', midi(thirdBelow(lead.note)), duration * 0.9, 0.055);
      if (bar >= 8) play('square', midi(lead.note + 12), duration * 0.6, 0.02);
    }
    if (s === 0) play('triangle', midi(root - 24), step * 3.4, 0.2);
    if (s === 4 || s === 8) {
      for (const note of [root, root + third, root + 7]) play('sawtooth', midi(note), step * 1.5, 0.045);
    }
    if (s % 2 === 0) percussion('highpass', 6500, s === 0 ? 0.05 : 0.03, s === 0 ? 0.13 : 0.07);
    if (intensity > 0.45 && (s === 6 || s === 10)) percussion('bandpass', 1900, 0.07, 0.16);
    if (bar === 15 && s >= 8) percussion('bandpass', 1600 + (s - 8) * 300, 0.06, 0.1 + (s - 8) * 0.04);
    return;
  }

  if (key === 'arcade' || key === 'outpost' || key === 'gravehollow') {
    const world = WORLD_TUNES[key], [root, third] = pick(world.chords, bar), lead = pick(world.melody, bar)[s] ?? null, triad = [root, root + third, root + 7] as const;
    const freq = lead ? midi(lead.note) : 0, duration = lead ? lead.length * step * 0.9 : 0;
    if (key === 'arcade') {
      if (lead) { play('square', freq, duration, 0.09); play('square', freq * 1.005, duration, 0.03, step * 2); if (bar >= 8) play('square', freq * 2, duration * 0.5, 0.02); }
      // One voice running through the chord, as a sound chip with none to spare plays it.
      play('square', midi(pick(triad, s % 3) + (s % 6 < 3 ? 12 : 24)), step * 0.7, 0.022);
      if (s % 2 === 0) play('triangle', midi(root - 24 + (s % 4 === 2 ? 12 : 0)), step * 1.5, 0.17);
      if (s % 8 === 0 || (s === 14 && intensity > 0.5)) play('sine', 170, 0.1, 0.4, 0, 45);
      if (s % 8 === 4) percussion('bandpass', 2600, 0.09, 0.18);
      if (s % 2 === 0 || intensity > 0.6) percussion('highpass', 8500, 0.025, 0.05);
      if (bar % 8 === 7 && s >= 12) play('square', midi(root + 12 + (s - 12) * 5), step, 0.05);
    } else if (key === 'outpost') {
      if (lead) { play('sawtooth', freq, duration, 0.07); play('sawtooth', freq / 2, duration, 0.05); play('square', freq * 1.003, duration * 0.8, 0.03); }
      if (s % 8 === 0) play('triangle', midi(root - 24), step * 3, 0.22);
      if (s % 8 === 4) { play('triangle', midi(root - 17), step * 2.4, 0.16); for (const note of triad) play('sawtooth', midi(note - 12), step * 1.4, 0.02); }
      // The snare: a march's rudiment, with a roll into every fourth bar.
      if (s % 4 === 0 || s === 6 || s === 7 || s === 14 || (bar % 4 === 3 && s >= 8)) percussion('bandpass', 1900, 0.06, s % 4 === 0 ? 0.17 : 0.09);
      if (s === 0 || s === 8 || (s === 10 && intensity > 0.5)) play('sine', 110, 0.2, 0.42, 0, 42);
      if (bar % 8 === 0 && s === 0) percussion('highpass', 4200, 0.7, 0.13);
    } else {
      if (lead) { play('triangle', freq, duration, 0.12); play('sine', freq * 2, duration * 0.8, 0.045); play('triangle', freq * 1.007, duration, 0.05, step); }
      if (s === 0) play('triangle', midi(root - 24), step * 5, 0.2);
      if (s === 4 || s === 8) for (const note of triad) play('sine', midi(note), step * 2.2, 0.045);
      // A bell on the first beat of every fourth bar, and dry bones for a drum.
      if (s === 0 && bar % 4 === 0) { play('sine', midi(root + 24), step * 14, 0.05); play('sine', midi(root + 24) * 2.76, step * 9, 0.02); }
      if (intensity > 0.3 ? s % 4 === 0 || s === 6 : s % 4 === 0) percussion('bandpass', s === 0 ? 900 : 1500, 0.04, 0.1);
      if (intensity > 0.55 && s === 0) play('sine', 90, 0.2, 0.36, 0, 40);
    }
    return;
  }

  if (key === 'shibuya') {
    const section = pick(shibuyaSections, Math.floor(bar / 8));
    const [root, third, seventh] = pick(section.chords, bar % 8);
    const lead = pick(section.melody, bar % 8)[s] ?? null;
    if (lead) {
      const freq = midi(lead.note), duration = lead.length * step * 0.9;
      play('square', freq, duration, 0.09);
      play('square', freq * 0.997, duration, 0.035);
      if (section.shimmer) play('square', freq * 2, duration * 0.6, section.shimmer);
      // The dotted-eighth delay of a city-pop lead.
      if (section.echo) play('square', freq, duration * 0.7, 0.03, step * 3);
    }
    // Electric-piano stabs on the off-beats: the seventh chord's third, fifth and seventh.
    if (s % 4 === 2) for (const interval of [third, 7, seventh]) play('triangle', midi(root + 12 + interval), step * 1.2, 0.04);
    const slap = SLAP[s];
    if (slap) {
      const b = root - 12;
      const nextBar = (bar + 1) % tune.bars;
      let nb = pick(pick(shibuyaSections, Math.floor(nextBar / 8)).chords, nextBar % 8)[0] - 12;
      while (nb - b > 6) nb -= 12;
      while (b - nb > 6) nb += 12;
      const note = slap[0] === -1 ? (nb === b ? b + seventh : nb > b ? nb - 1 : nb + 1) : b + slap[0];
      play('triangle', midi(note), step * slap[1], slap[2]);
    }
    if (section.bells && s % 2 === 0) play('sine', midi(pick([root, root + third, root + 7, root + seventh], (s / 2) % 4) + 24), step * 1.6, 0.035);

    if (bar % 8 === 0 && s === 0) percussion('highpass', 5000, 0.4, 0.12);
    if (bar % 8 === 7 && s >= 12) {
      percussion('bandpass', 1800 + (s - 12) * 350, 0.08, 0.12 + (s - 12) * 0.05);
      return;
    }
    if (s === 0 || s === 8 || (s === 11 && intensity > 0.5) || (bar % 2 === 1 && s === 14)) play('sine', 160, 0.12, 0.42, 0, 45);
    if (s === 4 || s === 12) percussion('bandpass', 2200, 0.11, 0.2);
    if (section.hats === 'sixteenths' || s % 2 === 0) {
      percussion('highpass', 8000, s % 4 === 2 ? 0.05 : 0.025, (s % 4 === 2 ? 0.09 : 0.06) * (s % 2 ? 0.5 : 1));
    }
    return;
  }

  const section = pick(sections, Math.floor(bar / 8));
  const [root, third] = pick(section.chords, bar % 8);
  const lead = pick(section.melody, bar % 8)[s] ?? null;
  if (lead) {
    const freq = midi(lead.note);
    const duration = lead.length * step * 0.9;
    play('square', freq, duration, 0.1);
    play('square', freq * 1.004, duration, 0.04);
    if (section.shadow) play('square', freq * 2, duration * 0.7, section.shadow);
    if (section.echo) {
      play('square', freq, duration * 0.8, 0.035, step * 3);
      play('square', freq, duration * 0.6, 0.012, step * 6);
    }
  }

  const b = root - 12;
  const nextBar = (bar + 1) % tune.bars;
  let nb = pick(pick(sections, Math.floor(nextBar / 8)).chords, nextBar % 8)[0] - 12;
  while (nb - b > 6) nb -= 12;
  while (b - nb > 6) nb += 12;
  const approach = nb === b ? b + 7 : nb > b ? nb - 1 : nb + 1;
  const bass = (note: number, length: number, gain = 0.16): void => play('triangle', midi(note), step * length, gain);
  if (section.bass === 'bounce' && s % 2 === 0) bass(b + pick([0, 0, 12, 0, 0, 7, 0, 12], s / 2), 1.6);
  if (section.bass === 'drive' && s % 2 === 0) bass(s === 14 ? approach : s === 6 ? b + 12 : s === 12 ? b + 7 : b, 1.4, 0.17);
  if (section.bass === 'sparse') {
    if (s === 0) bass(b, 6, 0.14);
    if (s === 8) bass(b + 7, 4, 0.12);
  }
  if (section.bass === 'pump') {
    if (s === 0 || s === 8) bass(b, 2.5);
    if (s === 4) bass(b + 7, 2.5);
    if (s === 12) bass(b + 12, 1.6);
    if (s === 14) bass(approach, 1.4);
  }
  if (section.arp) play('square', midi(pick([root, root + third, root + 7, root + 12], s % 4) + 12), step * 0.8, 0.03 + 0.02 * intensity);
  if (section.counter && s % 4 === 2) play('triangle', midi(pick([root + 12, root + third + 12, root + 19, root + third + 12], (s - 2) / 4)), step * 1.5, 0.06);

  if (bar % 8 === 0 && s === 0) percussion('highpass', 5000, 0.4, 0.14);
  if (bar % 8 === 7 && s >= 12) {
    percussion('bandpass', 1800 + (s - 12) * 350, 0.08, 0.12 + (s - 12) * 0.05);
    return;
  }
  const driving = section.drums === 'driving';
  const sparse = section.drums === 'sparse';
  const kick = driving ? s % 4 === 0 : sparse ? s === 0 : s === 0 || s === 8 || (intensity > 0.5 && s === 10) || (bar % 2 === 1 && s === 14);
  if (kick) play('sine', 160, 0.12, sparse ? 0.3 : 0.45, 0, 45);
  if (!sparse && (s === 4 || s === 12)) percussion('bandpass', 2200, 0.11, 0.22);
  const hat = driving || (sparse ? s === 8 : s % 2 === 0 || intensity > 0.4);
  if (hat) percussion('highpass', 8000, s % 4 === 2 ? 0.05 : 0.025, (s % 4 === 2 ? 0.1 : 0.06) * (s % 2 ? 0.5 : 1) * (sparse ? 0.6 : 1));
}
