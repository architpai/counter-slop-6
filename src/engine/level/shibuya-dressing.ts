import { Dresser } from './dressing';
import { BIKE_BAYS, BOARDS, EDGE, F2, F3, POSTBOXES, POTS, RIVER, TANKS, TRUCK } from './shibuya';
import type { BuildOpts } from './build';
import type { DressMap, FacadeStyle, Opening, Wall } from './dressing';

/**
 * Shibuya's realistic-tier dressing (docs/VISUALS.md, R6; docs/shibuya.md): cornices and grime on the blocks round
 * the crossing, frames round the station's exits and its corridor glazing, AC units, pipes, meters and vents on the
 * alley walls (Center Gai, the two alleys, the north road), plant on the roofs nobody walks, ceiling lights under the
 * JR deck, bins and planters against the walls, and the streets' grime: drains and covers, gum, oil and tyre marks
 * round the crossing, worn tile in the station. Built from the Japan kit (tools/blender/props/japan.py and the common
 * pieces): mamachari bicycles in rows, A-frame boards, red lanterns and noren at the izakaya, Japan Post boxes, a kei
 * truck, potted plants by the doors, FRP panel tanks and TV aerials on the roofs, and the shop signs, the station's
 * name boards and the street notices of the signs atlas's Shibuya rows, which glow at blue hour (`signGlow`). Low
 * draws none of it (level/dressing.ts).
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
  face('+z', -24, -60, -44, 0, 13),
  face('+x', -32, -60, -50, 0, 11, true), face('+z', -50, -44, -32, 0, 11, true),
  face('+x', -32, -44, -24, 0, 11, true), face('-z', -44, -44, -32, 0, 11), face('+z', -24, -44, -32, 0, 11),
  face('-x', -26, -60, -40, 0, 10, true), face('+x', -6, -60, -40, 0, 10, true), face('+z', -40, -26, -6, 0, 10, true),
  face('-x', -26, -36, -18, 9.9, 18), face('+x', -6, -36, -18, 9.9, 18), face('+z', -18, -26, -6, 9.9, 18),
  face('-x', 6, -40, -18, 0, 14), face('-z', -40, 6, 28, 0, 14), face('+x', 28, -40, -18, 0, 14, true), face('+z', -18, 6, 28, 0, 14),
  face('-x', 6, -60, -46, 0, 9, true), face('+z', -46, 6, 28, 0, 9, true), face('+x', 28, -60, -46, 0, 9, true),
  face('+x', -52, -16, 6, 0, 14),
  face('-x', 44, -60, -8, 0, 16), face('+z', -8, 44, 60, 0, 16),
  face('-x', 44, 4, 38.6, 0, 20), face('-z', 4, 44, 60, 0, 20),
  face('-z', 16, -52, -26, 0, 16), face('-z', 14, -60, -52, 0, 16),
  face('-z', 60.5, -60, 60, RIVER, 4),
];

/** The station's outer walls: frames round the exits and the corridor's glazing. */
const STATION_FACES: readonly Face[] = [
  face('-z', 22, -26, 30, 0, 20), face('+z', 44, -26, 30, 0, 20), face('+x', 30, 22, 44, 0, 20),
];

/** Is a rectangle on a facade clear of every opening (by `margin`)? */
function clear(openings: readonly Opening[], a0: number, a1: number, y0: number, y1: number, margin = 0.3): boolean {
  return openings.every(o => a1 < o.a0 - margin || a0 > o.a1 + margin || y1 < o.y0 - margin || y0 > o.y1 + margin);
}

export const dressShibuya: DressMap = (b, pass, world) => {
  const d = new Dresser(b, 'japan', 0x5b1a, pass, world);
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
  for (const [x0, z0, x1, z1, top] of [[-58, -58, -46, -27, 13], [-24, -58, -8, -42, 10], [8, -58, 26, -48, 9], [-58, -14, -54, 4, 14],
    [46, -58, 58, -10, 16], [-50, 18, -28, 42, 16], [46, 6, 58, 36, 20]] as const) {
    for (let k = 0; k < 4; k++) {
      const x = d.range(x0, x1), z = d.range(z0, z1);
      d.propIfClear(d.pick(['ac-roof', 'ac-roof', 'vent-roof']), x, top, z, { yaw: d.pick([0, Math.PI / 2]) });
    }
    d.propIfClear('aerial', (x0 + x1) / 2, top, (z0 + z1) / 2, { yaw: d.range(0, Math.PI) });
  }

  // Ceiling lights under the JR deck, between each pair of piers; under the canopy of the Hachikō exit.
  for (let z = -48; z <= 48; z += 12) d.prop('light-ceiling', 37, F2 - 1.02, z, { yaw: Math.PI / 2 });
  for (const x of [-19, -13]) d.prop('light-ceiling', x, 4.58, 20.8);

  // Bins and planters along the plaza and the crossing's corners, where nobody walks.
  for (const [x, z, piece] of [[-25, 21.2, 'bin-street'], [28.5, 21.2, 'bin-street'], [-23, -15, 'bin-street'], [23, -15, 'bin-street'],
    [29, -15, 'planter-box'], [-31, -15, 'planter-box'], [-24, 46.5, 'bin-street'], [28, 46.5, 'planter-box']] as const) {
    d.propIfClear(piece, x, piece === 'bin-street' || piece === 'planter-box' ? 0.15 : 0, z);
  }
  for (const [x, z] of [[9.6, -9.6], [-1.6, -9.6], [-1.6, -6.4]] as const) d.propIfClear('cone', x, 0, z);

  // Shop signs over the ground floors, the station's name boards, the street notices.
  const WALL = (f: Wall['face'], plane: number): Wall => ({ face: f, plane });
  for (const [name, wall, along, y, w, h] of [
    ['ramen', WALL('+x', -32), -27, 3.2, 1.6, 1.0], ['karaoke', WALL('+x', -32), -38, 3.4, 1.8, 1.2], ['manga-cafe', WALL('+x', -32), -56, 3.4, 1.8, 1.2],
    ['pachinko', WALL('-x', -26), -44, 3.4, 2.2, 1.2], ['drugstore', WALL('-x', -26), -53, 3.2, 1.8, 1.2],
    ['game-center', WALL('+x', -6), -31, 3.2, 1.8, 1.2], ['family-slop', WALL('-x', 6), -21, 3.0, 2.4, 1.2],
    ['izakaya', WALL('+z', -40), -18, 2.9, 1.6, 1.0], ['sushi', WALL('+z', -40), -8, 2.9, 1.6, 1.0],
    ['gyudon', WALL('-z', 16), -49, 3.0, 2.0, 1.2], ['ramen', WALL('-z', 16), -47, 5.4, 1.6, 1.0],
    ['station-name', WALL('+z', 22.5), 4, F3 + 2, 3.2, 1.5], ['station-name', WALL('-x', 29.5), 41.6, F2 + 2.4, 2.4, 1.1],
    ['no-smoking', WALL('-z', 22), 12, 1.6, 0.6, 0.6], ['no-smoking', WALL('+x', -32), -31, 1.6, 0.5, 0.5],
    ['no-bikes', WALL('+z', 44), 13, 1.6, 0.6, 0.6], ['no-bikes', WALL('+z', 44), -9, 1.6, 0.6, 0.6],
  ] as const) d.sign(name, wall, along, y, w, h);
  // The izakaya in the alley behind QFRONT and the one off Center Gai: noren over the doors, red lanterns either side.
  for (const [wall, along, cell] of [[WALL('+z', -40), -18, 'noren-sake'], [WALL('+z', -40), -8, 'noren-ramen'],
    [WALL('+z', -50), -35, 'noren-sake'], [WALL('-x', -26), -54.5, 'noren-ramen']] as const) {
    d.onWall('noren', wall, along, 2.35, { sign: cell });
    for (const side of [-1, 1]) d.prop('chochin', ...d.at(wall, along + side * 1.1, 2.95, 0.35));
  }
  // The street things (level/shibuya.ts `stands`: colliders and Low's stand-ins in the level, the kit pieces here).
  for (const [x, y, z, n, alongX] of BIKE_BAYS) {
    for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * 0.65;
      d.prop('bicycle', x + (alongX ? a : 0), y, z + (alongX ? 0 : a), { yaw: (alongX ? Math.PI / 2 : 0) + d.range(-0.06, 0.06),
        tint: d.pick([0xffffff, 0xd9e4ee, 0xf0d8d8, 0x9aa0a6, 0x3a3f44]) });
    }
  }
  for (const [x, y, z, yaw, cell] of BOARDS) d.prop('kanban', x, y, z, { yaw, sign: cell });
  for (const [x, y, z] of POTS) d.prop('plant-pots', x, y, z);
  for (const [x, y, z, yaw] of POSTBOXES) d.prop('postbox', x, y, z, { yaw });
  for (const [x, y, z, yaw] of TANKS) d.prop('panel-tank', x, y, z, { yaw });
  d.prop('kei-truck', TRUCK[0], TRUCK[1], TRUCK[2], { yaw: -Math.PI / 2 });

  // The streets' grime: drains and covers along the kerbs, gum and stains on the pavements, oil and tyre marks where
  // the traffic stops, worn tile and scuffs in the station, leaves round the trees, the river walk's water line.
  if (pass === 'props') {
    for (const [x, z] of [[-13, -16.5], [13, -16.5], [-20, 7.5], [20, 7.5], [-29, -44], [0, -50], [37, -20], [-40, 9]] as const) {
      d.groundDecal(d.pick(['drain', 'cover']), x, 0, z, 0.9, 0.9);
    }
    d.scatter(0, 0, -2, 14, 14, ['oil', 'tyres', 'patch', 'stain'], 0.55);
    d.scatter(-29, 0.15, -40, 8, 10, ['gum', 'stain', 'leaf-litter'], 0.5);
    d.scatter(0, 0.15, 17, 12, 8, ['gum', 'worn', 'stain'], 0.45);
    d.scatter(2, 0.15, 35, 14, 10, ['worn', 'scuffs', 'footprints'], 0.4);
    d.scatter(37, 0, -30, 8, 8, ['oil', 'stain', 'dirt'], 0.5);
    d.scatter(-20, RIVER, 50.5, 18, 5, ['puddle', 'moss', 'stain'], 0.45);
    for (const x of [-57, -30, -18, 50, 56]) d.wallDecal('water-line', { face: '+z', plane: EDGE + 0.4 }, x, RIVER + 0.5, 6, 1, 0.5);
  }
  return d.dressing;
};
