import { readFile, writeFile } from 'node:fs/promises';
import { minify } from 'terser';

const source = new URL('../rendering/js/map-story.js', import.meta.url);
const output = new URL('../js/map-story.js', import.meta.url);
const { code } = await minify(await readFile(source, 'utf8'), { module: true });
const compiled = code + '\n';

if (process.argv.includes('--check')) {
  if (await readFile(output, 'utf8') !== compiled) {
    throw new Error('js/map-story.js differs from its source. Run pnpm build:map-story.');
  }
} else {
  await writeFile(output, compiled);
}
