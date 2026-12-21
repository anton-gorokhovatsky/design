import { readFile, writeFile } from 'node:fs/promises';
import { minify } from 'terser';

for (const file of ['map-story', 'map-media', 'whoop-aura', 'signal-scene', 'celestial-bodies', 'practice-orbits']) {
  const folder = ['celestial-bodies', 'practice-orbits'].includes(file) ? '../rendering/' : '../rendering/js/';
  const source = new URL(folder + file + '.js', import.meta.url);
  const output = new URL('../js/' + file + '.js', import.meta.url);
  const mangle = file === 'signal-scene' ? { reserved: ['signalContext', 'signalFont', 'fontSize'] } : true;
  const { code } = await minify(await readFile(source, 'utf8'), { module: true, mangle });
  const compiled = code + '\n';

  if (process.argv.includes('--check')) {
    if (await readFile(output, 'utf8') !== compiled) {
      throw new Error('js/' + file + '.js differs from its source. Run pnpm build:map-story.');
    }
  } else {
    await writeFile(output, compiled);
  }
}
