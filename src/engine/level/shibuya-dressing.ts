import { Dresser } from './dressing';
import { EDGE, F2, RIVER } from './shibuya';
import type { BuildOpts } from './build';
import type { DressMap, FacadeStyle, Opening, Wall } from './dressing';

/**
 * Shibuya's realistic-tier dressing (docs/VISUALS.md, R6; docs/shibuya.md): cornices and grime on the blocks round
 * the crossing, frames round the station's exits and its corridor glazing, AC units, pipes, meters and vents on the
 * alley walls (Center Gai, the two alleys, the north road), plant on the roofs nobody walks, ceiling lights under the
 * JR deck, bins and planters against the walls, and the streets' grime: drains and covers, gum, oil and tyre marks
 * round the crossing, worn tile in the station. Built from the Downtown kit (its pieces are a city's). Low draws none
 * of it (level/dressing.ts).
 */

const TRIM: BuildOpts = { mat: 'plaster', material: 'cast-concrete', tint: 0xeceeef };
const DARK_TRIM: BuildOpts = { mat: 'blockDeep', material: 'painted-metal' };
const YAW_OF: Readonly<Record<Wall['face'], number>> = { '+z': 0, '+x': Math.PI / 2, '-z': Math.PI, '-x': -Math.PI / 2 };

/** A facade: its wall, its span, its foot and top, and whether it is an alley wall (pipes, AC units, meters). */
type Face = readonly [Wall, number, number, number, number, boolean];
const face = (f: Wall['face'], plane: number, a0: number, a1: number, y0: number, y1: number, alley = false): Face =>
  [{ face: f, plane }, a0, a1, y0, y1, alley];

/** The solid blocks' street faces, as level/shibuya.ts builds them. */
const FACES: readonly Face[] = [
  face('+z', -24, -72, -46, 0, 13),
  face('+x', -32, -72, -54, 0, 11, true), face('+z', -54, -46, -32, 0, 11, true),
  face('+x', -32, -48, -24, 0, 11, true), face('-z', -48, -46, -32, 0, 11), face('+z', -24, -46, -32, 0, 11),
  face('-x', -26, -72, -44, 0, 10, true), face('+x', -6, -72, -44, 0, 10, true), face('+z', -44, -26, -6, 0, 10, true),
  face('-x', -26, -40, -18, 9.9, 18), face('+x', -6, -40, -18, 9.9, 18), face('+z', -18, -26, -6, 9.9, 18),
  face('-x', 6, -44, -18, 0, 14), face('-z', -44, 6, 32, 0, 14), face('+x', 32, -44, -18, 0, 14, true), face('+z', -18, 6, 32, 0, 14),
  face('-x', 6, -72, -50, 0, 9, true), face('+z', -50, 6, 32, 0, 9, true), face('+x', 32, -72, -50, 0, 9, true),
  face('+x', -60, -16, 6, 0, 14),
  face('-x', 48, -72, -8, 0, 16), face('+z', -8, 48, 72, 0, 16),
  face('-x', 48, 4, 44.5, 0, 20), face('-z', 4, 48, 72, 0, 20),
  face('-z', 16, -60, -30, 0, 16), face('-z', 14, -72, -60, 0, 16),
  face('-z', 72, -72, 72, RIVER, 4),
];

/** The station's outer walls: frames round the exits and the corridor's glazing. */
const STATION_FACES: readonly Face[] = [
  face('-z', 26, -30, 34, 0, 20), face('+z', 50, -30, 34, 0, 20), face('+x', 34, 26, 50, 0, 20),
];

/** Is a rectangle on a facade clear of every opening (by `margin`)? */
function clear(openings: readonly Opening[], a0: number, a1: number, y0: number, y1: number, margin = 0.3): boolean {
  return openings.every(o => a1 < o.a0 - margin || a0 > o.a1 + margin || y1 < o.y0 - margin || y0 > o.y1 + margin);
}

export const dressShibuya: DressMap = (b, pass, world) => {
  const d = new Dresser(b, 'downtown', 0x5b1a, pass, world);
  // Stringers down every flight: the fire stairs, the station's stairs, the river walk's.
  d.stairs();

  const style: FacadeStyle = { cornice: { height: 0.45, opts: TRIM }, grime: { base: 0.3, leaks: 0.6 } };
  for (const [wall, a0, a1, y0, y1, alley] of FACES) {
    const openings = d.facade(wall, a0, a1, y0, y1, alley ? { ...style, plinth: { height: 0.45, opts: TRIM } } : style);
    if (!alley) continue;
    // AC units up the alley walls (over the vending machines' tops, where a walker can stand), a drainpipe at each
    // end, meters and vents low down, rubbish against the foot. The fire stairs' walls (plain alley=false) keep clear.
    for (let y = 5.1; y < y1 - 1.2; y += 3.1) {
      for (let a = a0 + 1.4; a < a1 - 1.4; a += d.range(2.4, 3.6)) {
        if (clear(openings, a - 0.5, a + 0.5, y, y + 0.7) && d.random() < 0.5) d.onWall('ac-wall', wall, a, y);
      }
    }
    for (const a of [a0 + 0.6, a1 - 0.6]) d.onWall('downpipe', wall, a, y0, { scale: [1, y1 - y0 - 0.2, 1] });
    for (let a = a0 + 2.5; a < a1 - 2.5; a += d.range(5, 8)) {
      d.onWall(d.random() < 0.5 ? 'meter-box' : 'vent-wall', wall, a, d.random() < 0.5 ? 2.4 : 2.9);
    }
    d.footDirt(wall, a0 + 0.3, a1 - 0.3, y0, 0.5);
    for (let a = a0 + 1.5; a < a1 - 1.5; a += d.range(4, 7)) {
      const piece = d.pick(['trash-bags', 'cardboard', 'bin-street']), [x, , z] = d.at(wall, a, 0, 0.35);
      d.propIfClear(piece, x, y0, z, { yaw: YAW_OF[wall.face] + d.range(-0.3, 0.3) });
    }
  }
  for (const [wall, a0, a1, y0, y1] of STATION_FACES) {
    d.facade(wall, a0, a1, y0, y1, { frames: { width: 0.18, opts: DARK_TRIM, sill: TRIM }, cornice: { height: 0.6, opts: TRIM }, grime: { base: 0.25, leaks: 0.4 } });
  }

  // Plant on the roofs nobody walks: AC units, vents, a water tank, an antenna.
  for (const [x0, z0, x1, z1, top] of [[-70, -70, -48, -27, 13], [-24, -70, -8, -46, 10], [8, -70, 30, -52, 9], [-70, -14, -62, 4, 14],
    [50, -70, 70, -10, 16], [-58, 18, -32, 48, 16], [50, 6, 70, 42, 20]] as const) {
    for (let k = 0; k < 4; k++) {
      const x = d.range(x0, x1), z = d.range(z0, z1);
      d.propIfClear(d.pick(['ac-roof', 'ac-roof', 'vent-roof']), x, top, z, { yaw: d.pick([0, Math.PI / 2]) });
    }
    d.propIfClear(d.random() < 0.5 ? 'water-tank' : 'antenna', (x0 + x1) / 2, top, (z0 + z1) / 2, { yaw: d.range(0, Math.PI) });
  }

  // Ceiling lights under the JR deck, between each pair of piers; under the canopy of the Hachikō exit.
  for (let z = -60; z <= 48; z += 12) d.prop('light-ceiling', 41, F2 - 1.02, z, { yaw: Math.PI / 2 });
  for (const x of [-20, -14]) d.prop('light-ceiling', x, 4.58, 24.8);

  // Bins and planters along the plaza and the crossing's corners, where nobody walks.
  for (const [x, z, piece] of [[-29, 24.5, 'bin-street'], [32.5, 24.5, 'bin-street'], [-23, -15, 'bin-street'], [23, -15, 'bin-street'],
    [33, -15, 'planter-box'], [-31, -15, 'planter-box'], [-29, 51, 'bin-street'], [32, 51, 'planter-box']] as const) {
    d.propIfClear(piece, x, piece === 'bin-street' || piece === 'planter-box' ? 0.15 : 0, z);
  }
  for (const [x, z] of [[9.6, -9.6], [-1.6, -9.6], [-1.6, -6.4]] as const) d.propIfClear('cone', x, 0, z);

  // The streets' grime: drains and covers along the kerbs, gum and stains on the pavements, oil and tyre marks where
  // the traffic stops, worn tile and scuffs in the station, leaves round the trees, the river walk's water line.
  if (pass === 'props') {
    for (const [x, z] of [[-13, -16.5], [13, -16.5], [-20, 7.5], [20, 7.5], [-29, -50], [0, -60], [41, -20], [-40, 9]] as const) {
      d.groundDecal(d.pick(['drain', 'cover']), x, 0, z, 0.9, 0.9);
    }
    d.scatter(0, 0, -2, 14, 14, ['oil', 'tyres', 'patch', 'stain'], 0.55);
    d.scatter(-29, 0.15, -45, 8, 10, ['gum', 'stain', 'leaf-litter'], 0.5);
    d.scatter(0, 0.15, 19, 12, 12, ['gum', 'worn', 'stain'], 0.45);
    d.scatter(2, 0.15, 38, 14, 12, ['worn', 'scuffs', 'footprints'], 0.4);
    d.scatter(41, 0, -30, 10, 8, ['oil', 'stain', 'dirt'], 0.5);
    d.scatter(-16, RIVER, 66, 18, 10, ['puddle', 'moss', 'stain'], 0.45);
    for (const x of [-67, -35, -29, 30, 41, 52, 63]) d.wallDecal('water-line', { face: '+z', plane: EDGE + 0.4 }, x, RIVER + 0.5, 6, 1, 0.5);
  }
  return d.dressing;
};
