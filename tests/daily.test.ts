import { expect, test } from 'vitest';
import { dailyChallenge, deal, leaderboard, stream } from '@/engine/game/daily';

test('daily maps and events rotate at UTC midnight and draws can be reproduced', () => {
  const midnight = Date.UTC(2026, 11, 12);
  const daily = dailyChallenge(midnight);
  expect(daily.day).toBe('2026-12-12');
  expect(dailyChallenge(midnight + 86_399_999)).toEqual(daily);
  const previous = dailyChallenge(midnight - 1);
  expect(previous.map).not.toBe(daily.map);
  expect(previous.event).not.toBe(daily.event);
  const dealOnce = () => deal([1,2,3,4,5,6], stream(daily.seed));
  const first = dealOnce();
  expect(dealOnce()).toEqual(first);
  expect(first.sort()).toEqual([1,2,3,4,5,6]);
});

test('daily leaderboard recovers from invalid data, sorts and retains five scores for the current day', () => {
  const key = 'cs6_daily', original = localStorage.getItem(key);
  try {
    const { day } = dailyChallenge();
    localStorage.setItem(key, 'broken');
    expect(leaderboard(day)).toEqual([]);
    localStorage.setItem(key, JSON.stringify({ day, rows: [null, { score: -1 }] }));
    for (const score of [5,3,1,4,6,2]) {
      leaderboard(day, { name: 'Player', score, cleared: 3, extracted: false });
    }
    const scores = leaderboard(day);
    expect(scores.map(r => r.score)).toEqual([6,5,4,3,2]);
    const yesterday = dailyChallenge(Date.now() - 86_400_000).day;
    expect(leaderboard(yesterday)).toEqual([]);
    leaderboard(yesterday, { name: 'Late', score: 9, cleared: 5, extracted: true });
    expect(leaderboard(day)).toEqual(scores);
  } finally {
    if (original === null) localStorage.removeItem(key);
    else localStorage.setItem(key, original);
  }
});
