// The enemies' picked designs (tools/characters/concepts/concepts.json `picked`) as the game's models; used by operators.mjs.
//
// A design comes from Blender as one skinned mesh with its colours, baked occlusion and wear in its vertex colours and one
// material per finish (tools/blender/characters/concepts/). Here it becomes:
//   - `realistic`: the body the Medium, High and Ultra tiers wear, trimmed to a triangle budget, its occlusion folded into
//     its colours and unwrapped onto the shared `finish` detail maps (`finishMaps`: one tile per finish, relief, roughness
//     and metalness only, so every enemy wears one material and one small texture set);
//   - `flat`: Low's look and every tier's hit areas, the same body lighter still, split over the game's rigid pivots
//     (render/tactical.ts `TACTICAL_MODELS`), what is only drawn (a tent, a hat, a cape) apart from what a shot can hit.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const CONCEPTS = JSON.parse(readFileSync(path.join(root, 'tools/characters/concepts/concepts.json'), 'utf8'));
export const ENEMIES = Object.keys(CONCEPTS);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

/**
 * Per finish: roughness, metalness, the relief's kind (0 weave, 1 creases, 2 grain, 3 fibres), its depth in metres and grain
 * per metre, how much its value drifts (as the viewer they were picked in, concepts/surfaces.ts `FINISH`), and `fx`, the
 * share it glows with (render/materials.ts `operatorShader`: under 0.5 strongest where it faces the viewer).
 */
export const FINISH = {
  cloth: { rough: 0.92, metal: 0, kind: 0, depth: 0.0008, grain: 70, mottle: 0.2 },
  fur: { rough: 1, metal: 0, kind: 3, depth: 0.006, grain: 120, mottle: 0.5 },
  leather: { rough: 0.55, metal: 0, kind: 1, depth: 0.0005, grain: 120, mottle: 0.22 },
  rubber: { rough: 0.8, metal: 0, kind: 2, depth: 0.00015, grain: 60, mottle: 0.12 },
  polymer: { rough: 0.5, metal: 0, kind: 2, depth: 0.00005, grain: 60, mottle: 0.1 },
  paint: { rough: 0.46, metal: 0, kind: 2, depth: 0.00006, grain: 30, mottle: 0.16 },
  steel: { rough: 0.5, metal: 0.55, kind: 2, depth: 0.00022, grain: 40, mottle: 0.3 },
  metal: { rough: 0.32, metal: 0.95, kind: 2, depth: 0.00004, grain: 60, mottle: 0.14 },
  skin: { rough: 0.62, metal: 0, kind: 1, depth: 0.0009, grain: 75, mottle: 0.26 },
  wet: { rough: 0.22, metal: 0, kind: 1, depth: 0.0011, grain: 60, mottle: 0.3 },
  bone: { rough: 0.58, metal: 0, kind: 3, depth: 0.0008, grain: 60, mottle: 0.28 },
  wood: { rough: 0.7, metal: 0, kind: 3, depth: 0.0014, grain: 55, mottle: 0.35 },
  bark: { rough: 0.95, metal: 0, kind: 3, depth: 0.005, grain: 42, mottle: 0.5 },
  // Eyes, teeth and painted faces keep the masks' faint glow (R7): they are what reads at night.
  mask: { rough: 0.3, metal: 0, kind: 2, depth: 0.00002, grain: 60, mottle: 0.05, fx: 0.13 },
  glow: { rough: 0.5, metal: 0, kind: 2, depth: 0, grain: 60, mottle: 0, fx: 0.55 },
};
const NAMES = Object.keys(FINISH);
/** The playable characters' own finishes (tools/blender/characters/concepts/hero.py), on the nearest of the shared ones: the board has no tile to spare. */
const ALIAS = { hair: 'fur', eye: 'mask', team: 'cloth', teamlight: 'cloth', teamglow: 'glow', teamhot: 'glow' };
/**
 * What wears the team's colour, by its finish: the vertex colour is its shade. `fx` as render/materials.ts `operatorShader`
 * reads it (cloth, lightened cloth, light, its hottest light); on the flat model it goes by the material's name (render/tactical.ts).
 */
const TEAM = ['', 'team', 'teamlight', 'teamglow', 'teamhot'], TEAM_FX = [0, -0.1, -0.2, -0.3, -0.4];
/** The detail maps are a 4 x 4 board of finishes; a tile covers this many metres of a body. */
const BOARD = 4, TILE = 0.32;
/** Kept clear at a tile's edge (of the tile), so the smaller mips do not mix two finishes. */
const EDGE = 0.045;
/** The detail albedo sits this far under white, so its lighter spots fit; the bodies' colours are raised to match. */
const HEADROOM = 0.86;

// ---------------------------------------------------------------- what a shot can hit

/**
 * The body a humanoid's hits follow, per pivot: a line in the model's space and the reach round it (metres; `w` the
 * body's width, enemies/types.ts `bodyWidth`). A piece mostly outside it is only drawn: hats, capes, tents, spare props.
 */
const limb = (x, y0, y1, r) => w => [[x * w, y0], [x * w, y1], r * Math.max(1, 0.5 + 0.5 * w)];
const BODY = {
  hips: w => [[0, 0.84], [0, 0.96], 0.20 * w], torso: w => [[0, 1.02], [0, 1.40], 0.25 * w], head: () => [[0, 1.60], [0, 1.73], 0.15],
  upperL: limb(-0.26, 1.38, 1.06, 0.12), upperR: limb(0.26, 1.38, 1.06, 0.12), foreL: limb(-0.26, 1.06, 0.72, 0.115), foreR: limb(0.26, 1.06, 0.72, 0.115),
  thighL: limb(-0.13, 0.84, 0.42, 0.14), thighR: limb(0.13, 0.84, 0.42, 0.14), shinL: limb(-0.13, 0.42, 0.04, 0.14), shinR: limb(0.13, 0.42, 0.04, 0.14),
};
/** How far past the body a piece still counts, metres; headgear further, so a shot at a hat is a shot at the head. */
const ALLOW = 0.05, ALLOW_HEAD = 0.13;
/**
 * Per kind: its width, and pieces the rule above gets wrong. `only(piece)` says true for drawn only, false for hit,
 * nothing to leave it to the rule; the machines have no `BODY`, so everything on them is hit unless it says otherwise.
 */
const KIND = {
  rusher: { w: 0.86 }, heavy: { w: 1.55 }, sniper: { w: 0.78 }, shield: { w: 1.2 },
  // As picked, its black coat was lost against anything dark past 50 m (tests/roles.shots.mjs).
  medic: { w: 0.95, lift: 2.1 },
  // Its dark trousers sank into shade.
  grunt: { lift: 1.9 }, breacher: { w: 1.15 },
  sapper: { w: 1.05 },
  // A boss's cap and horns are as big as they look: all of it is its head.
  ragequit: { w: 1.3, only: piece => (piece.part === 'head' ? false : undefined) }, boss: { w: 1.35, only: piece => (piece.part === 'head' ? false : undefined) },
  // Its debug boxes and its lightning are light, not body.
  hitbox: { only: piece => piece.finish === 'glow' }, lagspike: { only: piece => piece.finish === 'glow' && piece.size > 0.1 },
};
const MACHINES = new Set(['bomber', 'flyer', 'carrier', 'turret', 'hitbox', 'lagspike', 'moderator']);

// ---------------------------------------------------------------- the pivots

const HUMAN = ['hips', 'torso', 'head', 'upperL', 'upperR', 'foreL', 'foreR', 'thighL', 'thighR', 'shinL', 'shinR'];
const WALKER = HUMAN.filter(p => p !== 'head');
/** As render/tactical.ts `TACTICAL_MODELS`. */
export const PARTS = {
  ...Object.fromEntries(ENEMIES.map(kind => [kind, HUMAN])),
  shield: [...HUMAN, 'shield'], breacher: [...HUMAN, 'shield'],
  bomber: [...WALKER, 'spark'], hitbox: [...WALKER, 'lid'], lagspike: [...WALKER, 'spikes'],
  flyer: ['torso', 'wingL', 'wingR', 'tail'], carrier: ['torso', 'wingL', 'wingR'], moderator: ['torso', 'head', 'wingL', 'wingR'],
  turret: ['hips', 'torso', 'head'],
};
/**
 * Pieces that move with one pivot but count as another when hit (render/tactical.ts `struck-torso`, `struck-head`): on the
 * sentry the webcam, the sign over it and the ring light in front of it are its head, the gun that turns with them its body; the juggernaut's
 * own head is a stub, so the mouth in its belly is a head too.
 */
const REGIONS = ['', 'struck-torso', 'struck-head'];
const STRUCK = {
  turret: piece => {
    const ring = piece.size > 0.38 && piece.size < 0.5 && piece.hi[2] - piece.lo[2] < 0.06 && piece.hi[0] - piece.lo[0] > 0.38;
    return piece.part === 'head' && !ring && !(piece.lo[1] > 1.26 && piece.lo[0] > -0.25) ? 1 : 0;
  },
  heavy: piece => ((piece.part === 'torso' || piece.part === 'hips') && (['bone', 'wet', 'glow'].includes(piece.finish)) && piece.hi[2] > 0.1 && Math.abs(piece.lo[0] + piece.hi[0]) < 0.5 ? 2 : 0),
};
/** As render/tactical.ts `TACTICAL_NODES`. */
const NODES = ['equipment-carrier', 'aimbot-vent', 'equipment-moderator', 'heavy-melee'];

/** A design's bones (name, parent, place under it, place in the model) and its mesh as flat arrays; `id`, its built file, unless it is an enemy's pick. */
export async function readPick(kind, id = `${kind}-${CONCEPTS[kind].picked}`) {
  const doc = await io.read(path.join(root, 'tools/characters/.build/concepts', `${id}.glb`));
  const skin = doc.getRoot().listSkins()[0], joints = skin.listJoints(), name = j => j.getName().slice(id.length + 2);
  const bones = joints.map(j => {
    const up = joints.find(p => p.listChildren().includes(j)) ?? null;
    return { name: name(j), parent: up ? name(up) : null, at: j.getTranslation(), world: j.getWorldTranslation() };
  });
  const prims = doc.getRoot().listMeshes()[0].listPrimitives();
  const count = prims.reduce((n, p) => n + p.getAttribute('POSITION').getCount(), 0);
  const m = { position: new Float32Array(3 * count), normal: new Float32Array(3 * count), color: new Float32Array(3 * count), finish: new Uint8Array(count), mark: new Uint8Array(count),
    joints: new Uint8Array(4 * count), weights: new Float32Array(4 * count), index: [] };
  let v = 0;
  for (const prim of prims) {
    const finish = prim.getMaterial().getName().replace(/^c-/, ''), n = prim.getAttribute('POSITION').getCount();
    // Clear panes: gone rather than solid.
    if (finish === 'glass') continue;
    const at = NAMES.indexOf(ALIAS[finish] ?? finish), mark = Math.max(0, TEAM.indexOf(finish)), light = NAMES[at] === 'glow';
    if (at < 0) throw new Error(`${id}: no finish ${finish}`);
    const get = (key, size) => { const a = prim.getAttribute(key), out = new Float32Array(size * n), e = []; for (let i = 0; i < n; i++) out.set(a.getElement(i, e), size * i); return out; };
    m.position.set(get('POSITION', 3), 3 * v); m.normal.set(get('NORMAL', 3), 3 * v); m.joints.set(get('JOINTS_0', 4), 4 * v); m.weights.set(get('WEIGHTS_0', 4), 4 * v);
    const color = get('COLOR_0', 4);
    for (let i = 0; i < n; i++) {
      // The occlusion as the viewer weighed it: the most on the ambient light, some on the sun's.
      const ao = color[4 * i + 3], shade = light ? 1 : (0.55 + 0.45 * ao) * (0.74 + 0.26 * ao);
      const lift = light ? 1 : 1 + ((KIND[kind]?.lift ?? 1) - 1) * Math.max(0, 1 - Math.max(color[4 * i], color[4 * i + 1], color[4 * i + 2]) / 0.18);
      for (let k = 0; k < 3; k++) m.color[3 * (v + i) + k] = Math.min(1, color[4 * i + k] * shade * lift);
      m.finish[v + i] = at; m.mark[v + i] = mark;
    }
    for (const i of prim.getIndices().getArray()) m.index.push(v + i);
    v += n;
  }
  const cut = (a, size) => a.slice(0, size * v);
  Object.assign(m, { position: cut(m.position, 3), normal: cut(m.normal, 3), color: cut(m.color, 3), finish: cut(m.finish, 1), mark: cut(m.mark, 1), joints: cut(m.joints, 4), weights: cut(m.weights, 4), index: Uint32Array.from(m.index) });
  return { kind, id, bones, mesh: { ...m, ...sort(kind, bones, m) } };
}

/** The pivot whose part a bone's surface belongs to on the flat model. */
function partOf(kind, bones) {
  const parts = PARTS[kind] ?? HUMAN, by = new Map(bones.map(b => [b.name, b]));
  return bones.map(b => {
    for (let at = b; at; at = by.get(at.parent)) if (parts.includes(at.name)) return at.name;
    return parts.includes('torso') ? 'torso' : parts[0];
  });
}

/** Per vertex, by its piece (a run of faces that touch): 0 hit, 1 only drawn, 2 and 3 hit as the torso or the head (`STRUCK`). */
function sort(kind, bones, m) {
  const n = m.finish.length, up = Int32Array.from({ length: n }, (_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  const seen = new Map();
  for (let i = 0; i < n; i++) {
    const key = `${m.finish[i]}|${m.position[3 * i].toFixed(4)}|${m.position[3 * i + 1].toFixed(4)}|${m.position[3 * i + 2].toFixed(4)}`, first = seen.get(key);
    if (first === undefined) seen.set(key, i); else up[find(i)] = find(first);
  }
  for (let t = 0; t < m.index.length; t += 3) { up[find(m.index[t + 1])] = find(m.index[t]); up[find(m.index[t + 2])] = find(m.index[t]); }
  const pieces = new Map(), parts = partOf(kind, bones);
  for (let i = 0; i < n; i++) { const r = find(i); if (!pieces.has(r)) pieces.set(r, []); pieces.get(r).push(i); }
  const out = new Uint8Array(n), piece_ = new Uint16Array(n), { w = 1, only } = KIND[kind] ?? {}, machine = MACHINES.has(kind), skin = !ENEMIES.includes(kind);
  let id = 0;
  for (const list of pieces.values()) {
    for (const i of list) piece_[i] = id;
    id++;
    const lo = [9, 9, 9], hi = [-9, -9, -9], share = {}, bone = {};
    let inside = 0, worn = 0;
    for (const i of list) {
      const p = [m.position[3 * i], m.position[3 * i + 1], m.position[3 * i + 2]];
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
      let best = 0, at = 0;
      for (let k = 0; k < 4; k++) { const s = m.weights[4 * i + k]; if (s > best) { best = s; at = m.joints[4 * i + k]; } }
      share[parts[at]] = (share[parts[at]] ?? 0) + 1;
      bone[bones[at].name] = (bone[bones[at].name] ?? 0) + 1;
      if (!machine) {
        let d = Infinity;
        const [, [, crown], reach] = BODY.head();
        if (Math.hypot(p[0], p[1] - Math.min(crown, Math.max(1.6, p[1])), p[2]) - reach < ALLOW_HEAD) worn++;
        for (const body of Object.values(BODY)) {
          const [[x, a], [, b], r] = body(w), y = Math.min(Math.max(p[1], Math.min(a, b)), Math.max(a, b));
          d = Math.min(d, Math.hypot(p[0] - x, p[1] - y, p[2]) - r);
        }
        if (d < ALLOW) inside++;
      }
    }
    const top = o => Object.entries(o).sort((a, b) => b[1] - a[1])[0][0];
    const piece = { part: top(share), bone: top(bone), finish: NAMES[m.finish[list[0]]], lo, hi, size: Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), inside: (top(share) === 'head' ? worn : inside) / list.length, vertices: list.length };
    // A shield stops shots whatever its shape; a weapon in hand is no armour.
    const rule = piece.part === 'shield' ? false : piece.bone === 'heavy-melee' ? true : machine ? false : piece.inside < 0.5;
    // A playable character is worn over the player's own model, which is what a shot hits.
    const what = skin || (only?.(piece) ?? rule) ? 1 : [0, 2, 3][STRUCK[kind]?.(piece) ?? 0];
    if (what) for (const i of list) out[i] = what;
  }
  return { drawn: out, piece: piece_ };
}

// ---------------------------------------------------------------- trimming

/** `mesh` with at most `triangles`, its colours and shading weighed in, unused vertices gone. */
export function trim(mesh, triangles, error, weight = { normal: 0.35, color: 0.5 }) {
  const n = mesh.finish.length, attributes = new Float32Array(6 * n);
  for (let i = 0; i < n; i++) {
    attributes.set(mesh.normal.subarray(3 * i, 3 * i + 3), 6 * i);
    // Perceptual, so a dark cloth's folds count as a light one's do.
    for (let k = 0; k < 3; k++) attributes[6 * i + 3 + k] = Math.sqrt(mesh.color[3 * i + k]);
  }
  let index = mesh.index;
  if (index.length / 3 > triangles) {
    const w = [weight.normal, weight.normal, weight.normal, weight.color, weight.color, weight.color];
    [index] = MeshoptSimplifier.simplifyWithAttributes(index, mesh.position, 3, attributes, 6, w, null, 3 * triangles, error, []);
    // Cracked rock and small separate pieces hold out: spend more on them until it fits (never pruning: at these errors a horn is a small piece).
    // Only the large ones: a demon's rock gives way before its horns do.
    const size = new Map();
    for (let t = 0; t < index.length; t += 3) size.set(mesh.piece[index[t]], (size.get(mesh.piece[index[t]]) ?? 0) + 1);
    const large = t => size.get(mesh.piece[t]) > triangles / 40, keep = [], give_ = [];
    for (let t = 0; t < index.length; t += 3) (large(index[t]) ? give_ : keep).push(index[t], index[t + 1], index[t + 2]);
    let rest = Uint32Array.from(give_);
    const room = Math.max(3 * triangles - keep.length, 3 * triangles * 0.4);
    for (let give = 1; rest.length > room * 1.01 && give < 7; give++) {
      [rest] = MeshoptSimplifier.simplifyWithAttributes(rest, mesh.position, 3, attributes, 6, w.map(x => x * 0.3 ** give), null, 3 * Math.floor(room / 3), error * 1.8 ** give, give > 2 ? ['Permissive'] : []);
    }
    index = Uint32Array.from([...keep, ...rest]);
  }
  return pick(mesh, index);
}

/** The vertices `index` uses, renumbered. */
function pick(mesh, index) {
  const to = new Int32Array(mesh.finish.length).fill(-1), from = [], out = new Uint32Array(index.length);
  index.forEach((v, i) => { if (to[v] < 0) { to[v] = from.length; from.push(v); } out[i] = to[v]; });
  return gather(mesh, from, out);
}
const SIZE = { position: 3, normal: 3, color: 3, finish: 1, mark: 1, joints: 4, weights: 4, drawn: 1, piece: 1, uv: 2 };
function gather(mesh, from, index) {
  const out = { index };
  for (const [key, size] of Object.entries(SIZE)) {
    if (!mesh[key]) continue;
    const a = out[key] = new mesh[key].constructor(size * from.length);
    from.forEach((v, i) => { for (let k = 0; k < size; k++) a[size * i + k] = mesh[key][size * v + k]; });
  }
  return out;
}

// ---------------------------------------------------------------- unwrapping onto the detail maps

/**
 * UVs on the `finish` board: the faces gathered into patches that face much the same way and fit a tile, each laid flat
 * somewhere in its finish's tile (patches may overlap: the maps hold only grain), the fibres' length up the body.
 */
export function unwrap(mesh) {
  const { index, position, normal, finish } = mesh, faces = index.length / 3;
  const face = new Float32Array(3 * faces), P = i => [position[3 * i], position[3 * i + 1], position[3 * i + 2]];
  for (let t = 0; t < faces; t++) for (let k = 0; k < 3; k++) face[3 * t + k] = normal[3 * index[3 * t] + k] + normal[3 * index[3 * t + 1] + k] + normal[3 * index[3 * t + 2] + k];
  const unit = (a, o = 0) => { const l = Math.hypot(a[o], a[o + 1], a[o + 2]) || 1; return [a[o] / l, a[o + 1] / l, a[o + 2] / l]; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // Faces that share an edge (by place, so a colour's or a crease's seam does not split a patch).
  const place = new Map(), at = new Int32Array(finish.length);
  for (let i = 0; i < finish.length; i++) { const key = `${P(i).map(v => Math.round(v * 2e4)).join()}|${finish[i]}`; if (!place.has(key)) place.set(key, place.size); at[i] = place.get(key); }
  const edges = new Map(), near = Array.from({ length: faces }, () => []);
  for (let t = 0; t < faces; t++) for (let k = 0; k < 3; k++) {
    const a = at[index[3 * t + k]], b = at[index[3 * t + (k + 1) % 3]], key = a < b ? a * 1e6 + b : b * 1e6 + a, other = edges.get(key);
    if (other === undefined) edges.set(key, t); else { near[t].push(other); near[other].push(t); }
  }
  const room = TILE * (1 - 2 * EDGE), done = new Uint8Array(faces), from = [], uv = [], out = new Uint32Array(index.length);
  let seed = 7;
  const random = () => { seed = Math.imul(seed ^ seed >>> 15, seed | 1) ^ (seed + Math.imul(seed ^ seed >>> 7, seed | 61)); return ((seed ^ seed >>> 14) >>> 0) / 4294967296; };
  for (let start = 0; start < faces; start++) {
    if (done[start]) continue;
    const n = unit(face, 3 * start), flat = Math.abs(n[1]) > 0.8, v = unit(cross(cross(n, flat ? [0, 0, 1] : [0, 1, 0]), n)), u = cross(v, n);
    const span = [Infinity, -Infinity, Infinity, -Infinity], list = [], queue = [start];
    done[start] = 1;
    const reach = t => { const s = [...span]; for (let k = 0; k < 3; k++) { const p = P(index[3 * t + k]), a = dot(p, u), b = dot(p, v); s[0] = Math.min(s[0], a); s[1] = Math.max(s[1], a); s[2] = Math.min(s[2], b); s[3] = Math.max(s[3], b); } return s; };
    for (let q = 0; q < queue.length; q++) {
      const t = queue[q], s = reach(t);
      if (q > 0 && (s[1] - s[0] > room || s[3] - s[2] > room)) { done[t] = 0; continue; }
      span.splice(0, 4, ...s); list.push(t);
      for (const o of near[t]) if (!done[o] && finish[index[3 * o]] === finish[index[3 * start]] && dot(unit(face, 3 * o), n) > 0.62) { done[o] = 1; queue.push(o); }
    }
    const wide = span[1] - span[0], tall = span[3] - span[2], fit = Math.min(1, room / Math.max(wide, tall, 1e-6));
    const cell = finish[index[3 * start]], cx = cell % BOARD, cy = Math.floor(cell / BOARD);
    const ox = EDGE * TILE + random() * (room - wide * fit), oy = EDGE * TILE + random() * (room - tall * fit), to = new Map();
    for (const t of list) for (let k = 0; k < 3; k++) {
      const i = index[3 * t + k];
      if (!to.has(i)) { to.set(i, from.length); from.push(i); const p = P(i); uv.push((cx + ((dot(p, u) - span[0]) * fit + ox) / TILE) / BOARD, (cy + ((dot(p, v) - span[2]) * fit + oy) / TILE) / BOARD); }
      out[3 * t + k] = to.get(i);
    }
  }
  return { ...gather(mesh, from, out), uv: Float32Array.from(uv) };
}

// ---------------------------------------------------------------- into the game's files

const accessor = (doc, buffer, type, array, normalized = false) => doc.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(buffer);
const bytes = (a, scale = 1) => Uint8Array.from(a, v => Math.round(255 * Math.min(1, Math.max(0, v * scale))));

/** Add a design to `doc` as render/operators.ts reads it: `<kind>` (its armature), `<kind>__<bone>`, `<kind>__body`. */
export function realistic(doc, scene, pickd, mesh) {
  const { kind, bones } = pickd, buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer(), n = mesh.finish.length;
  const nodes = new Map(bones.map(b => [b.name, doc.createNode(`${kind}__${b.name}`).setTranslation(b.at)]));
  const armature = doc.createNode(kind), body = doc.createNode(`${kind}__body`);
  armature.addChild(body);
  for (const b of bones) (b.parent ? nodes.get(b.parent) : armature).addChild(nodes.get(b.name));
  scene.addChild(armature);
  const material = doc.getRoot().listMaterials().find(m => m.getName() === 'finish') ?? doc.createMaterial('finish');
  const weights = new Uint8Array(4 * n);
  for (let i = 0; i < n; i++) {
    // Rounded to add up to one.
    let left = 255, big = 0;
    for (let k = 0; k < 4; k++) { const w = Math.round(mesh.weights[4 * i + k] * 255); weights[4 * i + k] = w; left -= w; if (w > weights[4 * i + big]) big = k; }
    weights[4 * i + big] += left;
  }
  const prim = doc.createPrimitive().setMaterial(material).setIndices(accessor(doc, buffer, 'SCALAR', mesh.index))
    .setAttribute('POSITION', accessor(doc, buffer, 'VEC3', mesh.position)).setAttribute('NORMAL', accessor(doc, buffer, 'VEC3', mesh.normal))
    .setAttribute('TEXCOORD_0', accessor(doc, buffer, 'VEC2', mesh.uv)).setAttribute('COLOR_0', accessor(doc, buffer, 'VEC3', mesh.color.map(v => Math.min(1, v / HEADROOM))))
    .setAttribute('JOINTS_0', accessor(doc, buffer, 'VEC4', mesh.joints)).setAttribute('WEIGHTS_0', accessor(doc, buffer, 'VEC4', weights, true))
    .setAttribute('_FX', accessor(doc, buffer, 'SCALAR', Float32Array.from(mesh.finish, (f, i) => (mesh.mark[i] ? TEAM_FX[mesh.mark[i]] : FINISH[NAMES[f]].fx ?? 0))));
  body.setMesh(doc.createMesh(`${kind}__body`).addPrimitive(prim));
  const inverse = new Float32Array(16 * bones.length);
  bones.forEach((b, i) => inverse.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -b.world[0], -b.world[1], -b.world[2], 1], 16 * i));
  const skin = doc.createSkin(kind).setInverseBindMatrices(accessor(doc, buffer, 'MAT4', inverse)).setSkeleton(nodes.get(bones[0].name));
  for (const b of bones) skin.addJoint(nodes.get(b.name));
  body.setSkin(skin);
}

/** A rigid part takes a face its bone moves at least this much: neighbours overlap a little, so a bent elbow does not open. */
const SHARE = 0.3;

/** Add a design to `doc` as render/tactical.ts reads it: `<kind>__<part>-surface` at its pivot, its hit and drawn-only faces apart. */
export function flat(doc, scene, pickd, mesh) {
  const { kind, bones } = pickd, buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer(), parts = partOf(kind, bones), top = doc.createNode(`${kind}__${kind}`);
  scene.addChild(top);
  const by = new Map(bones.map(b => [b.name, b]));
  const node = bones.map(b => { for (let at = b; at; at = by.get(at.parent)) if (NODES.includes(at.name)) return at.name; return null; });
  // part, then node or '', then hit or drawn, then finish: its faces.
  const groups = new Map();
  for (let t = 0; t < mesh.index.length; t += 3) {
    const share = new Map();
    for (let c = 0; c < 3; c++) for (let k = 0; k < 4; k++) {
      const i = mesh.index[t + c], w = mesh.weights[4 * i + k] / 3, j = mesh.joints[4 * i + k];
      if (w > 0) { const key = `${parts[j]}|${node[j] ?? ''}`; share.set(key, (share.get(key) ?? 0) + w); }
    }
    const most = Math.max(...share.values());
    for (const [key, w] of share) if (w === most || w >= SHARE) {
      const i = mesh.index[t], struck = mesh.drawn[i] > 1 && key.endsWith('|') ? key + REGIONS[mesh.drawn[i] - 1] : key, id = `${struck}|${mesh.drawn[i] === 1 ? 'trim' : 'hit'}|${mesh.finish[i]}|${mesh.mark[i]}`;
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(mesh.index[t], mesh.index[t + 1], mesh.index[t + 2]);
    }
  }
  const material = (f, mark) => {
    const name = NAMES[f], { rough, metal, fx } = FINISH[name];
    if (mark) {
      return doc.getRoot().listMaterials().find(m => m.getName() === TEAM[mark])
        ?? doc.createMaterial(TEAM[mark]).setRoughnessFactor(rough).setMetallicFactor(metal);
    }
    return doc.getRoot().listMaterials().find(m => m.getName() === `finish-${name}`)
      ?? doc.createMaterial(`finish-${name}`).setRoughnessFactor(rough).setMetallicFactor(metal).setEmissiveFactor(fx ? [1, 1, 1].map(() => Math.min(1, fx * 4)) : [0, 0, 0]);
  };
  for (const part of PARTS[kind] ?? HUMAN) {
    const pivot = by.get(part).world, surface = doc.createNode(`${kind}__${part}-surface`).setTranslation(pivot);
    top.addChild(surface);
    const holders = new Map([['', surface]]);
    for (const [id, faces] of groups) {
      const [p, inner, what, f, mark] = id.split('|');
      if (p !== part) continue;
      if (!holders.has(inner)) { const b = by.get(inner) ?? { world: pivot }, h = doc.createNode(`${kind}__${inner}`).setTranslation([0, 1, 2].map(k => b.world[k] - pivot[k])); surface.addChild(h); holders.set(inner, h); }
      const origin = by.get(inner)?.world ?? pivot, m = pick(mesh, faces);
      for (let i = 0; i < m.position.length; i++) m.position[i] -= origin[i % 3];
      const prim = doc.createPrimitive().setMaterial(material(Number(f), Number(mark))).setIndices(accessor(doc, buffer, 'SCALAR', m.index)).setAttribute('POSITION', accessor(doc, buffer, 'VEC3', m.position))
        .setAttribute('NORMAL', accessor(doc, buffer, 'VEC3', m.normal)).setAttribute('COLOR_0', accessor(doc, buffer, 'VEC3', bytes(m.color), true));
      const label = `${kind}__${inner || part}-${what}-${TEAM[mark] || NAMES[f]}`;
      holders.get(inner).addChild(doc.createNode(label).setMesh(doc.createMesh(label).addPrimitive(prim)));
    }
  }
}

// ---------------------------------------------------------------- the detail maps

const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967295; };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
function relief(kind, x, y, g) {
  const u = x * g, v = y * g;
  if (kind === 0) return noise(u, v) + noise(u * 2.7, v * 2.7) * 0.5 + Math.sin(x * 1500) * Math.sin(y * 1500) * 0.11;
  if (kind === 1) return Math.abs(noise(u, v) * 2 - 1) * 0.8 + Math.abs(noise(u * 2.6 + 7, v * 2.6 + 7) * 2 - 1) * 0.5;
  if (kind === 2) return noise(u, v) + 0.5 * noise(u * 3.1, v * 3.1);
  return Math.abs(noise(u, v * 0.18) * 2 - 1) + 0.5 * noise(u * 2.7, v * 0.49) + 0.25 * noise(u * 2, v * 2);
}
/** The `finish` set at 2048, 1024 and 512, as raw RGBA8: albedo (sRGB), normal, occlusion-roughness-metalness. */
export function finishMaps(sizes = [2048, 1024, 512]) {
  const S = sizes[0], cell = S / BOARD, step = TILE / cell, linear = { albedo: new Float32Array(S * S), nx: new Float32Array(S * S), ny: new Float32Array(S * S), rough: new Float32Array(S * S), metal: new Float32Array(S * S) };
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const f = FINISH[NAMES[Math.floor(py / cell) * BOARD + Math.floor(px / cell)]] ?? FINISH.polymer, i = py * S + px;
    const x = (px % cell + 0.5) * step, y = (py % cell + 0.5) * step, h = relief(f.kind, x, y, f.grain);
    linear.nx[i] = -(relief(f.kind, x + step, y, f.grain) - h) * f.depth / step;
    linear.ny[i] = -(relief(f.kind, x, y + step, f.grain) - h) * f.depth / step;
    linear.albedo[i] = HEADROOM * (1 + f.mottle * 0.6 * (noise(x * 21 + 3, y * 21 + 3) + 0.6 * noise(x * 63, y * 63) - 0.8));
    linear.rough[i] = Math.min(1, Math.max(0.04, f.rough + 0.22 * (noise(x * 34 + 9, y * 34) - 0.5)));
    linear.metal[i] = f.metal;
  }
  const out = {}, srgb = v => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  for (const size of sizes) {
    const k = S / size, maps = { albedo: new Uint8Array(4 * size * size).fill(255), normal: new Uint8Array(4 * size * size).fill(255), orm: new Uint8Array(4 * size * size).fill(255) };
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let a = 0, nx = 0, ny = 0, r = 0, m = 0;
      for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const q = (y * k + j) * S + x * k + i; a += linear.albedo[q]; nx += linear.nx[q]; ny += linear.ny[q]; r += linear.rough[q]; m += linear.metal[q]; }
      const c = k * k, o = 4 * (y * size + x), l = Math.hypot(nx / c, ny / c, 1);
      maps.albedo.fill(Math.round(255 * srgb(Math.min(1, a / c))), o, o + 3);
      maps.normal.set([nx / c / l, ny / c / l, 1 / l].map(v => Math.round(127.5 + 127.5 * v)), o);
      maps.orm.set([255, Math.round(255 * r / c), Math.round(255 * m / c)], o);
    }
    out[size] = maps;
  }
  return out;
}
