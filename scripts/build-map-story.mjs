import { readFile, writeFile } from 'node:fs/promises';
import { minify } from 'terser';

for (const file of ['map-story', 'map-media', 'case-view', 'whoop-aura', 'signal-scene', 'celestial-bodies', 'practice-orbits', 'pane-viewport', 'analytics']) {
  const folder = ['celestial-bodies', 'practice-orbits'].includes(file) ? '../rendering/' : '../rendering/js/';
  const source = new URL(folder + file + '.js', import.meta.url);
  const output = new URL('../js/' + file + '.js', import.meta.url);
  const options = { module: true };
  // Keep the named player and its branches intact for the case-cue scope check.
  if (file === 'case-view') {
    options.compress = false;
    options.mangle = { reserved: ['pinReel', 'cueButton', 'changed', 'video', 'item', 'description', 'mapInspector'] };
  }
  if (file === 'signal-scene') options.mangle = { reserved: ['signalContext', 'signalFont', 'fontSize'] };
  if (file === 'analytics') {
    // Keep the explicit consent check readable and covered by the static audit.
    options.compress = { defaults: false, arrows: true, booleans: true, conditionals: true, join_vars: true, sequences: true };
    options.mangle = { reserved: ['analyticsPreference', 'loadYandexAnalytics'] };
  }
  const { code } = await minify(await readFile(source, 'utf8'), options);
  const compiled = (file === 'analytics'
    ? code.replaceAll('analyticsPreference==="allowed"', 'analyticsPreference === "allowed"')
    : code) + '\n';

  if (process.argv.includes('--check')) {
    if (await readFile(output, 'utf8') !== compiled) {
      throw new Error('js/' + file + '.js differs from its source. Run pnpm build:map-story.');
    }
  } else {
    await writeFile(output, compiled);
  }
}
