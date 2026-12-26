// Pad labels name both common layouts (PlayStation / Xbox); any standard-mapping controller works. A Nintendo pad gets
// its own: the same buttons by position, but its A/B and X/Y are printed the other way round.
const LABELS: Record<string, readonly [keyboard: string, pad: string, nintendo: string]> = {
  fire: ['LMB', 'R2 / RT', 'ZR'], aim: ['RMB', 'L2 / LT', 'ZL'], block: ['RMB', 'L2 / LT', 'ZL'],
  jump: ['Space', '✕ / A', 'B'], sprint: ['Shift', 'L3 / LS', 'L stick click'], slide: ['C', '○ / B', 'A'], dash: ['X', '○ / B', 'A'],
  grapple: ['Q', 'L1 / LB', 'L'], melee: ['F', 'R1 / RB', 'R'], reload: ['R', '□ / X', 'Y'], grenade: ['G', 'R3 / RS', 'R stick click'],
  ability: ['B', 'd-pad up', 'd-pad up'], focus: ['both mouse buttons (or X)', 'L2 + R2 / LT + RT', 'ZL + ZR'], next: ['wheel', '△ / Y', 'X'],
  pause: ['Esc', 'Options / Menu', '+'], confirm: ['Space', '✕ / A', 'B'], score: ['Tab', 'Create / View', '−'],
  back: ['Esc', '○ / B', 'A'], page: ['Tab', 'L1 R1 / LB RB', 'L R'],
};

export function key(action: string, pad = false, nintendo = false): string {
  const labels = Object.hasOwn(LABELS, action) ? LABELS[action] : undefined;
  return labels ? labels[!pad ? 0 : nintendo ? 2 : 1] : String(action);
}

/**
 * Whether a `Gamepad.id` is a Nintendo controller's. Chrome and Firefox put the maker's number (057e) in it; Safari
 * gives only the name.
 */
export const isNintendo = (id: string): boolean => /\b0?57e\b|nintendo|joy-?con|^pro controller/i.test(id);

/** The touch buttons by the word on them; anything else is a tap. */
const TOUCH: Record<string, string> = {
  fire: 'Fire', aim: 'Scope', block: 'Scope', jump: 'Jump', slide: 'Slide', dash: 'Dash', grapple: 'Grapple',
  melee: 'Slash', focus: 'Execute', reload: 'Reload', grenade: 'Grenade', ability: 'Power',
};
export const touchKey = (action: string): string => Object.hasOwn(TOUCH, action) ? TOUCH[action]! : 'Tap';

/** Row text for the control columns. `<b>` is the only markup React renders. */
export const KEYBOARD_ROWS: readonly string[] = [
  '<b>WASD</b> move   <b>Mouse</b> look   <b>Shift</b> sprint',
  '<b>LMB</b> fire · slash   <b>RMB</b> aim down sights · sword guard',
  '<b>Space</b> jump · tap for a short hop · on a wall = wall jump',
  '<b>C / Ctrl</b> slide · hold it in the air to slide as you land',
  '<b>X / Alt</b>, or <b>Shift</b> again in the air: dash',
  '<b>Q / E</b> grapple: tap to swing, hold to reel, jump to launch',
  '<b>F / V</b> quick slash with the sword   <b>R</b> reload   <b>M</b> music',
  '<b>Slash in the air</b> the sword throws a wave up to 12 m',
  '<b>G</b> grenade · hold it to throw further   <b>B</b> your character’s ability',
  '<b>Tab</b> scoreboard (online)   <b>Esc</b> pause',
  '<b>Both mouse buttons</b> dash-slash once the gauge is lit',
  '<b>1-3 / wheel</b> your loadout slots · pick and order them under Weapons',
  '<b>Enter</b> skips the break between waves',
];

export const PAD_ROWS: readonly string[] = [
  '<b>L stick</b> move   <b>R stick</b> look   <b>L3 / LS</b> click to sprint',
  '<b>R2 / RT</b> fire · slash   <b>L2 / LT</b> aim · sword guard',
  '<b>✕ / A</b> jump   <b>○ / B</b> slide · dash in the air, hold to slide as you land',
  '<b>L1 / LB</b> grapple (hold to reel, jump to launch)',
  '<b>L2 + R2</b> dash-slash once the sword gauge is lit',
  '<b>R1 / RB</b> quick slash with the sword · slash in the air for a wave',
  '<b>□ / X</b> reload   <b>△ / Y</b> next weapon',
  '<b>R3 / RS click</b> grenade · hold to throw further   <b>d-pad up</b> your character’s ability',
  '<b>In menus</b> d-pad or L stick to move, ✕ / A to choose, ○ / B back, L1 / R1 to turn the page',
  '<b>Create / View</b> scoreboard (online)   <b>Options / Menu</b> pause',
];

export const NINTENDO_ROWS: readonly string[] = [
  '<b>L stick</b> move   <b>R stick</b> look   <b>L stick click</b> sprint',
  '<b>ZR</b> fire · slash   <b>ZL</b> aim · sword guard',
  '<b>B</b> jump   <b>A</b> slide · dash in the air, hold to slide as you land',
  '<b>L</b> grapple (hold to reel, jump to launch)',
  '<b>ZL + ZR</b> dash-slash once the sword gauge is lit',
  '<b>R</b> quick slash with the sword · slash in the air for a wave',
  '<b>Y</b> reload   <b>X</b> next weapon',
  '<b>R stick click</b> grenade · hold to throw further   <b>d-pad up</b> your character’s ability',
  '<b>In menus</b> d-pad or L stick to move, B to choose, A back, L / R to turn the page',
  '<b>−</b> scoreboard (online)   <b>+</b> pause',
];
