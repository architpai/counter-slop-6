import { expect, test } from 'vitest';
import { ABILITIES, abilityOf } from '@/engine/abilities';
import { ABILITY_PVP } from '@/engine/game/abilities';
import { HEROES } from '@/engine/heroes';
import { ROUTES, validEnvelope } from '@/engine/net';

test('every character has an ability with words and a wait; the plain operator has none', () => {
  expect(Object.keys(ABILITIES).sort()).toEqual(HEROES.map(hero => hero.id).sort());
  expect(abilityOf(null)).toBeNull();
  for (const { id } of HEROES) {
    const { name, line, cooldown } = ABILITIES[id];
    expect(name.length, id).toBeGreaterThan(3); expect(line, id).toMatch(/\.$/);
    expect(cooldown, id).toBeGreaterThanOrEqual(15); expect(cooldown, id).toBeLessThanOrEqual(30);
  }
  expect(new Set(HEROES.map(hero => ABILITIES[hero.id].name)).size).toBe(HEROES.length);
});

test('no one hit of an ability fells a fresh player', () => {
  for (const [source, cap] of Object.entries(ABILITY_PVP)) {
    expect(HEROES.some(hero => source === `ability:${hero.id}`), source).toBe(true);
    expect(cap, source).toBeLessThan(100);
  }
});

test('a cast on the wire is bounded: who, which press, a place and a direction', () => {
  expect(ROUTES.BROADCAST.has('abil')).toBe(true);
  const good = { a: 'paladin', s: 0, p: [1, 2, 3], d: [0, 0, 1] };
  expect(validEnvelope({ t: 'abil', d: good })).toBe(true);
  for (const bad of [{ ...good, a: '' }, { ...good, a: 'x'.repeat(25) }, { ...good, s: 10 }, { ...good, s: 0.5 }, { ...good, p: [1, 2] }, { ...good, p: [1, Number.NaN, 3] }, { ...good, d: [0, 0, 9] }, { ...good, extra: 1 }, null]) {
    expect(validEnvelope({ t: 'abil', d: bad }), JSON.stringify(bad)).toBe(false);
  }
});
