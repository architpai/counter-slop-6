import { store } from '../util';

const MAPS = ['downtown', 'arcade', 'outpost', 'gravehollow'] as const;
export const EVENTS = ['clear', 'storm', 'blackout', 'lockdown'] as const;
export type WorldEvent = typeof EVENTS[number];
export type Objective = 'relay' | 'supply' | 'power' | 'defend';
export interface Daily {
  day: string;
  seed: number;
  map: typeof MAPS[number];
  event: WorldEvent;
}

export function dailyChallenge(now = Date.now()): Daily {
  const seed = Math.floor(now / 86400000);
  return { day: new Date(now).toISOString().slice(0, 10), seed, map: MAPS[seed % 4]!, event: EVENTS[1 + seed % 3]! };
}

// Separate streams keep the daily wave deck independent of animation and frame rate.
export function stream(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function deal<T>(deck: T[], random: () => number): T[] {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }
  return deck;
}

export interface Result { score: number; cleared: number; name: string; extracted: boolean }
const KEY = 'cs6_daily';
export function leaderboard(day: string, add?: Result): Result[] {
  let rows: Result[] = [];
  try {
    const saved = JSON.parse(store.getStr(KEY, '{}'));
    if (saved?.day === day && Array.isArray(saved.rows)) rows = saved.rows.slice(0, 5).filter((r: Result) =>
      Number.isSafeInteger(r?.score) && r.score >= 0 && Number.isSafeInteger(r.cleared) && r.cleared >= 0 && r.cleared <= 5 &&
      typeof r.name === 'string' && r.name.length <= 14 && typeof r.extracted === 'boolean');
  } catch { /* A bad local record should never prevent starting a run. */ }
  if (add) {
    rows.push(add);
    rows.sort((a, b) => b.score - a.score || b.cleared - a.cleared);
    rows.length = Math.min(5, rows.length);
    if (day === dailyChallenge().day) store.set(KEY, JSON.stringify({ day, rows }));
  }
  return rows;
}
