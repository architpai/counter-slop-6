// The playable characters' files (src/engine/heroes.ts), from their picked designs.
//
//   npm run heroes                 pack every character from the last Blender build
//   npm run heroes -- markvii      one or more of them
//
// `npm run concepts -- --players` builds the designs in Blender (tools/characters/.build/concepts/hero-*.glb). Here each is
// trimmed and unwrapped like the enemies' picks (cast.mjs) into files of its own, so the game fetches only those in play:
// public/models/heroes/<id>.glb (High and Ultra), <id>-lod1.glb (Medium), both on the enemies' shared `finish` maps, and
// <id>-low.glb (Low, everyone's stand-in while the others load, and the legs in first person), with
// src/engine/render/hero-assets.json; and stage.glb, what the menu's 3D stage needs beside them (the plain operator, the gun
// in hand, the idle clip: src/engine/render/stage.ts), cut from the shipped operators.glb and weapons.glb. Their pictures for the menu are tests/heroes.shots.mjs's.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, mergeDocuments, prune, unpartition, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { HEROES } from '../../src/engine/heroes.ts';
import { flat, readPick, realistic, trim, unwrap } from './cast.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const folder = path.join(root, 'public/models/heroes'), manifestPath = path.join(root, 'src/engine/render/hero-assets.json');
/** Triangles at most: High and Ultra, Medium, Low. A match has eight players at most, so they may cost what the player's own model does. */
const BUDGET = [22000, 9000, 4600];
/** The Final Boss's armour is all cracks, and they widen into holes with fewer. */
const MORE = { finalboss: [22000, 14500, 7500] };

/**
 * Layers a few millimetres apart cross once trimmed, and the lower one comes out in patches. So on the smaller files a cape's
 * team-coloured side stands this much further off its other side (`CAPE`: less where it is cut in strips), and the light that shows through the Final
 * Boss's cracks, a body of its own under the armour, lies this much deeper (`SINK`); metres, per file.
 */
const WIDE = [0, 0.006, 0.028], STRIPS = [0, 0.003, 0.012];
const CAPE = { lostking: WIDE, dragoon: WIDE, paladin: WIDE, finalboss: WIDE, oldstag: STRIPS, eclipse: STRIPS, fallen: STRIPS }, SINK = { finalboss: [0, 0.02, 0.02] };
function parted(mesh, id, lod) {
  const by = [0, CAPE[id]?.[lod] ?? 0, 0, -(SINK[id]?.[lod] ?? 0), 0], position = mesh.position.slice(), size = new Map();
  mesh.piece.forEach((p, i) => { if (by[mesh.mark[i]]) size.set(p, (size.get(p) ?? 0) + 1); });
  for (let i = 0; i < mesh.mark.length; i++) if (by[mesh.mark[i]] && size.get(mesh.piece[i]) > 150) for (let k = 0; k < 3; k++) position[3 * i + k] += by[mesh.mark[i]] * mesh.normal[3 * i + k];
  return { ...mesh, position };
}

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const only = process.argv.slice(2);
for (const id of only) if (!HEROES.some(h => h.id === id)) throw new Error(`no character ${id}: ${HEROES.map(h => h.id).join(', ')}`);
await mkdir(folder, { recursive: true });
const manifest = await readFile(manifestPath, 'utf8').then(JSON.parse, () => ({}));

async function write(doc, name) {
  await doc.transform(...(name.endsWith('-low') ? [weld(), dedup({ keepUniqueNames: true })] : []), prune({ keepLeaves: true, keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const out = await io.writeBinary(doc);
  await writeFile(path.join(folder, `${name}.glb`), out);
  return [out.byteLength, doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + p.getIndices().getCount() / 3, 0), 0)];
}
const empty = () => { const doc = new Document().setLogger(new Logger(Logger.Verbosity.WARN)); doc.createBuffer(); return [doc, doc.createScene()]; };

for (const { id, design } of HEROES) {
  if (only.length && !only.includes(id)) continue;
  const pick = await readPick(id, `hero-${design}`), made = [];
  for (const [lod, error] of [[0, 0.006], [1, 0.02]]) {
    const [doc, scene] = empty();
    realistic(doc, scene, pick, unwrap(trim(parted(pick.mesh, id, lod), (MORE[id] ?? BUDGET)[lod], MORE[id] ? 0.006 : error)));
    made.push(await write(doc, lod ? `${id}-lod1` : id));
  }
  const [doc, scene] = empty();
  // Colours matter more than shading on it: it has no maps.
  flat(doc, scene, pick, trim(parted(pick.mesh, id, 2), (MORE[id] ?? BUDGET)[2], 0.03, { normal: 0.2, color: 0.7 }));
  made.push(await write(doc, `${id}-low`));
  manifest[id] = { bytes: made.map(m => m[0]), triangles: made.map(m => m[1]) };
  console.log(`${id}: ${made.map(([b, t]) => `${(b / 1e3).toFixed(0)} KB (${t})`).join(', ')}`);
}
const ordered = Object.fromEntries(HEROES.filter(h => manifest[h.id]).map(h => [h.id, manifest[h.id]]));
await writeFile(manifestPath, `{\n${Object.entries(ordered).map(([id, info]) => ` ${JSON.stringify(id)}: ${JSON.stringify(info)}`).join(',\n')}\n}\n`);

/** The menu's stage: the plain operator, the R4-C as others see it, and how everyone stands. */
if (!only.length) {
  const doc = await io.read(path.join(root, 'public/models/operators.glb'));
  doc.setLogger(new Logger(Logger.Verbosity.WARN));
  mergeDocuments(doc, await io.read(path.join(root, 'public/models/weapons.glb')));
  const drop = node => { node.listChildren().forEach(drop); node.dispose(); }, keep = new Set(['player', 'humanoid', 'prop__r4c']);
  const [scene, ...others] = doc.getRoot().listScenes();
  for (const other of others) { for (const node of other.listChildren()) scene.addChild(node); other.dispose(); }
  for (const node of scene.listChildren()) if (!keep.has(node.getName())) drop(node);
  for (const clip of doc.getRoot().listAnimations()) if (clip.getName() !== 'humanoid.idle') clip.dispose();
  await doc.transform(prune({ keepLeaves: true, keepAttributes: true }), unpartition());
  console.log(`stage: ${((await write(doc, 'stage'))[0] / 1e3).toFixed(0)} KB, ${scene.listChildren().map(n => n.getName()).join(', ')}`);
}
