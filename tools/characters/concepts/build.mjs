// The enemy redesign viewer: today's models beside the concepts, in one self-contained page.
//
//   BLENDER=tools/blender/msi.sh npm run concepts                 build every concept in Blender, then the page
//   BLENDER=tools/blender/msi.sh npm run concepts -- --only grunt  one enemy (or grunt-a), then the page
//   ... npm run concepts -- --players                               the playable characters and their page instead
//   npm run concepts -- --pack                                      the page again, without Blender
//
// Reads the shipped operators.glb and weapons.glb and the last `npm run operators` and `npm run weapons` maps for
// today's look; writes tools/characters/.build/concepts/enemy-concepts.html. Nothing in public/ is touched.
import { spawnSync, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { rolldown } from 'rolldown';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(here, '../../..');
const out = join(root, 'tools/characters/.build/concepts');
const args = process.argv.slice(2);
const players = args.includes('--players'), page = players ? 'player' : 'enemy';
mkdirSync(out, { recursive: true });

if (!args.includes('--pack')) {
  const only = args.includes('--only') ? ['--only', args[args.indexOf('--only') + 1]] : ['--only', players ? 'player,hero' : 'enemies'];
  const run = spawnSync(process.env.BLENDER ?? 'blender', ['--background', '--factory-startup', '--python', join(root, 'tools/blender/characters/concepts/build.py'), '--', '--out', out, ...only],
    { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
  const lines = `${run.stdout}${run.stderr}`.split('\n').filter(l => l && !l.startsWith('tar:') && !l.startsWith('Blender'));
  console.log(lines.join('\n'));
  if (run.status !== 0) process.exit(run.status ?? 1);
}

const concepts = JSON.parse(readFileSync(join(here, players ? 'players.json' : 'concepts.json'), 'utf8'));
const kinds = Object.keys(concepts);
await MeshoptEncoder.ready;
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const files = {};

// Today's models and the clips, cut out of the game's own files.
async function cut(file, keep) {
  const doc = await io.read(join(root, 'public/models', file));
  for (const node of doc.getRoot().listScenes()[0].listChildren()) if (!keep(node.getName())) {
    const drop = n => { n.listChildren().forEach(drop); n.dispose(); };
    drop(node);
  }
  for (const a of doc.getRoot().listAnimations()) if (!/^(humanoid|machine)\./.test(a.getName())) a.dispose();
  await doc.transform(prune({ keepLeaves: true, keepAttributes: true }));
  return Buffer.from(await io.writeBinary(doc));
}
files['today.glb'] = await cut('operators.glb', n => (players ? n === 'player' : kinds.includes(n)) || n === 'humanoid' || n === 'machine');
files['props.glb'] = await cut('weapons.glb', n => (players ? /^prop__(r4c|pistol|blade)$/ : /^prop__(rifle|shotgun|sniper|pistol|blade)$/).test(n));
const maps = [['operator', 'characters', 1024], ['kit', 'characters', 1024], ['machine', 'characters', 1024], ...(players ? [['r4c', 'weapons', 512]] : [['mp5', 'weapons', 512], ['shotgun', 'weapons', 512], ['sniper', 'weapons', 512]]), ['pistol', 'weapons', 512], ['sword', 'weapons', 512]];
for (const [set, tool, size] of maps) for (const map of ['albedo', 'normal', 'orm']) {
  files[`${set}-${map}.webp`] = execFileSync('magick', ['-size', `${size}x${size}`, '-depth', '8', `rgba:${join(root, 'tools', tool, '.build', set, `${size}-${map}.rgba`)}`, '-alpha', 'off', '-quality', '88', 'webp:-'], { maxBuffer: 1 << 26 });
}

const meta = {};
for (const id of players ? kinds.flatMap(k => [`player-${k}`, ...Object.keys(concepts[k].versions).map(v => `hero-${k}${v}`)]) : kinds.flatMap(k => ['a', 'b', 'c'].map(v => `${k}-${v}`))) {
  const path = join(out, `${id}.glb`);
  if (!existsSync(path)) { console.log(`no ${id} yet`); continue; }
  const doc = await io.read(path);
  for (const a of doc.getRoot().listAnimations()) a.dispose();
  // Positions stay whole: the viewer's surface detail reads them in metres.
  // The finishes differ only by name, so `dedup` must not merge them.
  await doc.transform(dedup({ keepUniqueNames: true }), weld(), prune(), reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^(?!POSITION|_).*$/, quantizeColor: 12 }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  files[`${id}.glb`] = Buffer.from(await io.writeBinary(doc));
  meta[id] = JSON.parse(readFileSync(join(out, `${id}.json`), 'utf8'));
}

const bundle = await rolldown({ input: join(here, players ? 'player-viewer.ts' : 'viewer.ts'), resolve: { alias: { '@': join(root, 'src') } }, logLevel: 'warn' });
const { output } = await bundle.generate({ format: 'iife', minify: true });
const js = output[0].code.replaceAll('</script', '<\\/script');
const data = Object.entries(files).map(([name, bytes]) => `<script type="application/octet-stream" data-file="${name}">${bytes.toString('base64')}</script>`).join('\n');
const html = readFileSync(join(here, players ? 'player-viewer.html' : 'viewer.html'), 'utf8')
  .replace('<!--DATA-->', () => `${data}\n<script type="application/json" id="concepts">${JSON.stringify({ concepts, meta })}</script>\n<script>${js}</script>`);
writeFileSync(join(out, `${page}-concepts.html`), html);
console.log(`${page}-concepts.html ${(html.length / 1e6).toFixed(1)} MB: ${Object.keys(meta).length} concepts, bundle ${(js.length / 1e3).toFixed(0)} kB`);
