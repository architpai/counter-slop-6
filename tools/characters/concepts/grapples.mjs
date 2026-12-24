// The grapple pick page, one self-contained file: node tools/characters/concepts/grapples.mjs, then serve.mjs and /grapple-concepts
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const here = fileURLToPath(new URL('.', import.meta.url)), out = join(resolve(here, '../../..'), 'tools/characters/.build/concepts');
mkdirSync(out, { recursive: true });
const bundle = await rolldown({ input: join(here, 'grapple-viewer.ts'), logLevel: 'warn' });
const { output } = await bundle.generate({ format: 'iife', minify: true });
const js = output[0].code.replaceAll('</script', '<\\/script');
writeFileSync(join(out, 'grapple-concepts.html'), readFileSync(join(here, 'grapple-viewer.html'), 'utf8').replace('/*APP*/', () => js));
console.log(`grapple-concepts.html, ${(js.length / 1e3).toFixed(0)} kB of script`);
