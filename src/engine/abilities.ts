import type { HeroId } from './heroes';

/**
 * What each character can do (the user's picks from tools/characters/concepts/ability-concepts.html); the plain operator has
 * none. The words and the timing only: game/abilities.ts does them.
 */
export interface AbilityInfo {
  name: string;
  /** One line for the menu. */
  line: string;
  /** Seconds before it can be used again, from when it ends. */
  cooldown: number;
  /** How to use it, where a press is not all of it. */
  hint?: string;
}

export const ABILITIES = {
  lostking: { name: 'Royal Guard', line: 'Two skeleton guards walk ahead of you, take the shots and swing at what comes close.', cooldown: 30 },
  oldstag: { name: 'Root Snare', line: 'Roots burst out where you aim and hold everyone in five metres.', cooldown: 20 },
  seasonone: { name: 'Finishing Move', line: 'Charge a beam. You cannot move while you do, and everyone can see it.', cooldown: 25, hint: 'hold, then let go' },
  dragoon: { name: 'Dragon Breath', line: 'Breathe fire over eight metres for two seconds.', cooldown: 18 },
  paladin: { name: 'Sanctuary', line: 'A dome of light that no shot crosses, in or out.', cooldown: 28 },
  markvii: { name: 'Thrusters', line: 'Fly on your back rockets for three seconds, and shoot while you do.', cooldown: 16, hint: 'jump climbs, crouch sinks' },
  eclipse: { name: 'Black Hole', line: 'Throw a black sun. It drags everything in, then bursts.', cooldown: 26 },
  fallen: { name: 'Feather Storm', line: 'Fan out twelve feathers, then call them back through whoever is in the way.', cooldown: 15, hint: 'press again to call them' },
  finalboss: { name: 'Boss Arena', line: 'A wall of flame closes round you. Nobody leaves, you included.', cooldown: 30 },
  insertcoin: { name: 'Continue?', line: 'Drop a coin. For eight seconds you can go back to it, with the health you had.', cooldown: 25, hint: 'press again to go back' },
  handheld: { name: 'Pocket Pet', line: 'A small helper flies out and shoots at whatever you shoot.', cooldown: 28 },
} as const satisfies Record<HeroId, AbilityInfo>;

export const abilityOf = (hero: HeroId | null): AbilityInfo | null => (hero ? ABILITIES[hero] : null);
