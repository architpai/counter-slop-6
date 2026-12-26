/**
 * The characters a player can be (the user's picks from tools/characters/concepts/players.json). Looks only: whoever is
 * worn, the player's own model stays underneath as what a shot hits (render/heroes.ts), and nothing else changes.
 * `design` is the picked version as Blender builds it; `glove` and `sleeve` colour the hands in first person.
 * Made into files by `npm run heroes` (tools/characters/heroes.mjs), which reads this list.
 */
export const HEROES = [
  { id: 'lostking', name: 'The Lost King', line: 'The crown respawns too.', design: 'respawnedB', glove: 0xd8d0bb, sleeve: 0x5b5138 },
  { id: 'oldstag', name: 'The Old Stag', line: 'The forest put him back together.', design: 'respawnedD', glove: 0x5a3d2a, sleeve: 0x6a4630 },
  { id: 'seasonone', name: 'Season One', line: 'I\'m gonna be number one!', design: 'protagonistC', glove: 0x2b2c33, sleeve: 0xc9c6c0 },
  { id: 'dragoon', name: 'The Dragoon', line: 'Killed it. Wearing it.', design: 'vanguardC', glove: 0x2a2c2e, sleeve: 0xa8722e },
  { id: 'paladin', name: 'The Paladin', line: 'Smite, then ask.', design: 'vanguardB', glove: 0xd7d0c2, sleeve: 0xc79a3a },
  { id: 'markvii', name: 'Mark VII', line: 'Same job. A thousand years later.', design: 'vanguardD', glove: 0x2e3033, sleeve: 0xd5cebb },
  { id: 'eclipse', name: 'The Eclipse', line: 'Lights out.', design: 'finalbossD', glove: 0x2a2a30, sleeve: 0x22245c },
  { id: 'fallen', name: 'The Fallen', line: 'Banned from upstairs.', design: 'finalbossC', glove: 0x2b2c30, sleeve: 0x34353d },
  { id: 'finalboss', name: 'The Final Boss', line: 'You thought they were the boss?', design: 'finalbossA', glove: 0x25222c, sleeve: 0x2b2338 },
  { id: 'insertcoin', name: 'Insert Coin', line: 'One more go.', design: 'playeroneB', glove: 0xe4e0d4, sleeve: 0x5b3fa0 },
  { id: 'handheld', name: 'Handheld', line: 'Low battery. High hopes.', design: 'playeroneC', glove: 0x7a64b8, sleeve: 0xdcdae4 },
] as const;

export type HeroId = (typeof HEROES)[number]['id'];
export interface Hero { id: HeroId; name: string; line: string; design: string; glove: number; sleeve: number }

const BY_ID: ReadonlyMap<string, Hero> = new Map(HEROES.map(hero => [hero.id, hero]));
/** Who `id` is; null for the plain operator, and for anything that is not on the list (a peer's or a stored value). */
export const heroOf = (id: unknown): Hero | null => (typeof id === 'string' ? BY_ID.get(id) ?? null : null);
