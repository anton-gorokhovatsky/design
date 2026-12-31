import { readFile, readdir, writeFile } from 'node:fs/promises';
import { parse } from 'acorn';
import { minify } from 'terser';
import { runtimeFiles, storyFiles } from './runtime-files.mjs';

const root = new URL('../', import.meta.url);
const rendering = new URL('rendering/', root);
const sources = (await readdir(rendering, { recursive: true })).filter(path => path.endsWith('.js')).sort();
// Only hand-written ES modules are exempt. Adding a compiled output or
// deleting its source must never silently remove a check.
const handwritten = new Set(['preferences', 'presence', 'atlas-motion', 'cipher-field', 'map-data',
  'observation-route', 'personal-media', 'sphere-surfaces', 'map-controls', 'scroll-edges', 'panels',
  'work-tags', 'orbit-physics'].map(name => 'js/' + name + '.js'));
const expected = new Set([...runtimeFiles, ...storyFiles].filter(path => path.endsWith('.js') && !handwritten.has(path)));
const noFinalNewline = new Set(['focus', 'gravity-lens', 'text-field', 'map-chronology',
  'mobile-first', 'map-scene-primitives', 'practice-audience']);

// The static contracts read module-level names. Compact only the established
// sections of these two files, retaining the surrounding authored code.
async function compact(source, sections) {
  let result = '', offset = 0;
  for (const [start, end, options] of sections) {
    const from = source.indexOf(start, offset), to = source.indexOf(end, from);
    if (from < offset || to <= from) throw new Error('Missing build boundary: ' + start + ' … ' + end);
    const { code } = await minify(source.slice(from, to), options);
    result += source.slice(offset, from) + code + '\n';
    offset = to;
  }
  return result + source.slice(offset);
}

async function compile(file, source) {
  if (file === 'viewport-ui') {
    const split = source.indexOf('const floatingConsoleModules');
    const first = source.indexOf('\n\n') + 2;
    if (first < 2 || split <= first) throw new Error('Missing viewport build boundary');
    const { code } = await minify(source.slice(first, split), { compress: false });
    return source.slice(0, first) + code + '\n\n' + source.slice(split).replace(/^ *\/\/.*\n/gm, '');
  }
  if (file === 'map-engine') {
    const code = await compact(source, [
      ['const mapTargetDiameter=', 'const placeMapLabel=', {}],
      ['const applyMapLayout=', 'const syncMapRelationships', {}],
      ['const syncMapRelationships', 'const setSearchRelationshipPreview', { compress: false }],
      ['const setSearchRelationshipPreview', 'const renderMapRelatedItems=', { compress: false, mangle: { reserved: ['id', 'evidence'] } }],
      ['const renderMapRelatedItems=', 'const setInspectorOpen=', {}],
      ['const setInspectorOpen=', 'let restoringMapFocus', { compress: false, mangle: { reserved: ['id', 'evidence'] } }],
      ['if(mapLinksRoot){const ', 'const seededRandom=', {
        compress: false, mangle: { reserved: ['bounds', 'getNodeGeometry', 'glyph', 'rect'] },
      }],
      ['const seededRandom=', 'export{', {}],
    ]);
    parse(code, { ecmaVersion: 'latest', sourceType: 'module' });
    return code;
  }
  const options = { module: true };
  // Keep the visibility lifecycle and the foreground cadence readable for the audit.
  if (file === 'favicon') {
    options.compress = false;
    options.mangle = { reserved: ['root', 'stopFaviconMotion', 'syncFaviconMotion', 'frameInterval'] };
    options.format = { beautify: true, indent_level: 2 };
  }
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
  if (file === 'map-scene-primitives') options.compress = { passes: 3 };
  // Preserve the monthly data format, including trailing zeroes.
  if (file === 'practice-audience') options.mangle = { nth_identifier: { get: index => 'etn'[index] || 'v' + index } };
  let { code } = await minify(source, options);
  if (file === 'analytics') code = code.replaceAll('analyticsPreference==="allowed"', 'analyticsPreference === "allowed"');
  if (file === 'practice-audience') {
    code = code.replace(/audienceWeights=\{[^}]+\}/, weights => weights.replace(/:\.\d+\b/g, n => n.padEnd(14, '0')));
  }
  return code + (noFinalNewline.has(file) ? '' : '\n');
}

const check = process.argv.includes('--check');
for (const path of sources) {
  const target = path.includes('/') ? path : 'js/' + path;
  if (!expected.delete(target)) {
    throw new Error('Unregistered or duplicate rendering output: ' + target);
  }
  const file = path.split('/').at(-1).slice(0, -3);
  const compiled = await compile(file, await readFile(new URL(path, rendering), 'utf8'));
  const output = new URL(target, root);
  if (check) {
    if (await readFile(output, 'utf8') !== compiled) throw new Error(target + ' differs from its source. Run pnpm build:map-story.');
  } else {
    await writeFile(output, compiled);
  }
}
if (expected.size) throw new Error('Missing rendering sources for ' + [...expected].join(', '));
console.log((check ? 'Verified ' : 'Built ') + sources.length + ' rendering modules.');
