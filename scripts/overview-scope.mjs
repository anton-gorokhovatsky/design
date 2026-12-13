import { parse as parseJs } from 'acorn';
import { createHash } from 'node:crypto';
import { parse as parseHtml } from 'parse5';

const ast = source => parseJs(source, { ecmaVersion: 'latest', sourceType: 'module' });
const stable = tree => JSON.stringify(tree, (key, value) => ['start', 'end', 'raw'].includes(key) ? undefined : value);
const declaration = node => node.type === 'VariableDeclaration' && node.declarations.length === 1 ? node.declarations[0].id.name : null;
const marker = name => ({ type: 'OverviewOwner', name });
const replaceBlock = (tree, first, last) => {
  const start = tree.body.findIndex(node => declaration(node) === first);
  const end = tree.body.findIndex(node => declaration(node) === last);
  if (start < 0 || end < start || tree.body.slice(start, end + 1).some(node => /^(Import|Export)/.test(node.type))) throw new Error('Unknown overview block');
  tree.body.splice(start, end - start + 1, marker(first));
};

// Compare the rest of each shared module structurally. Imports, exports and
// neighboring navigation/media code cannot disappear inside an overview edit.
export const overviewOutside = (path, source) => {
  const tree = ast(source);
  if (path === 'js/observation-route.js') {
    for (const name of ['observationSteps', 'createObservationRoute']) {
      const node = tree.body.find(node => declaration(node) === name);
      if (!node) throw new Error('Missing route owner');
      tree.body[tree.body.indexOf(node)] = marker(name);
    }
  } else if (path === 'js/map-media.js') {
    replaceBlock(tree, 'observationVideo', 'renderObservationShowcase');
  } else if (path === 'js/panels.js') {
    const start = tree.body.findIndex(node => declaration(node) === 'workOverview');
    const end = tree.body.findIndex(node => declaration(node) === 'openPointFromContentPanel');
    if (start < 0 || end <= start || tree.body.slice(start, end).some(node => /^(Import|Export)/.test(node.type))) throw new Error('Missing overview entry');
    tree.body.splice(start, end - start, marker('entry'));
    for (const node of tree.body) {
      const call = node.expression;
      if (call?.type !== 'CallExpression') continue;
      if (call.callee.name === 'setInspectorReturnHandler') {
        const branch = call.arguments[0]?.body?.body?.find(node => node.type === 'IfStatement'
          && source.slice(node.test.start, node.test.end) === 'Number.isInteger(step)');
        if (!branch) throw new Error('Missing overview return');
        branch.consequent = marker('return');
      } else if (source.slice(call.callee.start, call.callee.end) === 'document.querySelector("[data-map-link]").addEventListener'
        && call.arguments[0]?.value === 'click' && call.arguments[1]?.type === 'ArrowFunctionExpression') {
        call.arguments[1].body = marker('details');
      }
    }
  } else throw new Error('Unknown overview module');
  return stable(tree);
};

// The hover receiver owns the mosaic, pointer transfer and shared video.
// The adjacent overview player and the module interface stay in the comparison.
export const hoverReelOutside = source => {
  const tree = ast(source);
  const timers = tree.body.findIndex(node => declaration(node) === "previewHoverTimer");
  if (timers >= 0) {
    const node = tree.body[timers];
    if (node.kind !== "let" || node.declarations[0].init?.value !== 0) throw new Error("Unknown hover timer");
    tree.body.splice(timers, 1);
  }
  replaceBlock(tree, "pauseReelMosaic", "initializeReelReview");
  return stable(tree);
};

const hooks = ['data-start-observation', 'data-observation-showcase', 'data-observation-index',
  'data-observation-preview', 'data-observation-controls', 'data-observation-status'];
const unsafe = node => ['script', 'style', 'link', 'template', 'iframe', 'object', 'embed', 'base', 'foreignObject', 'use', 'image', 'animate', 'set'].includes(node.tagName)
  || node.tagName?.includes('-') || node.attrs?.some(({ name }) => /^on/.test(name) || ['style', 'srcdoc'].includes(name));
const safeTree = node => {
  if (unsafe(node)) throw new Error('Executable content is not an overview layout edit');
  (node.childNodes || []).forEach(safeTree);
};
export const overviewHtmlOutside = source => {
  const roots = new Set();
  const tree = parseHtml(source, { onParseError(error) { if (error.code !== 'missing-doctype') throw new Error(error.code); } });
  const visit = node => {
    const attrs = Object.fromEntries((node.attrs || []).map(({ name, value }) => [name, value]));
    const hook = hooks.find(name => name in attrs);
    if ('data-start-map-observation' in attrs) {
      safeTree(node);
      if (roots.has('map-entry') || node.tagName !== 'button' || attrs.type !== 'button'
        || attrs.class !== 'overview-entry' || Object.keys(attrs).some(name => !['type', 'class', 'data-start-map-observation'].includes(name))
        || !node.parentNode?.attrs?.some(({ name, value }) => name === 'class' && value.split(/\s+/).includes('map-camera'))) throw new Error('Unknown map entry');
      roots.add('map-entry');
      return null;
    }
    if (hook) {
      if (roots.has(hook)) throw new Error('Duplicate overview root');
      roots.add(hook);
      safeTree(node);
      // Keep each shell and its semantics. Only passive interior markup is owned.
      let attributes = node.attrs;
      if (hook === 'data-start-observation' && attrs['aria-labelledby']) {
        const ids = new Set();
        const collect = child => { child.attrs?.filter(attr => attr.name === 'id').forEach(attr => ids.add(attr.value)); (child.childNodes || []).forEach(collect); };
        collect(node);
        if (attrs['aria-labelledby'].split(/\s+/).some(id => !ids.has(id))) throw new Error('External entry label');
        attributes = attributes.filter(attr => attr.name !== 'aria-labelledby');
      }
      return { tag: node.tagName, attrs: attributes, children: 'OVERVIEW' };
    }
    if (node.nodeName === '#text') return node.value.trim() ? { text: node.value.trim() } : null;
    if (node.nodeName === '#comment') return null;
    return { tag: node.tagName || node.nodeName, attrs: node.attrs, name: node.name, publicId: node.publicId, systemId: node.systemId, template: node.content ? visit(node.content) : undefined, children: (node.childNodes || []).map(visit).filter(Boolean) };
  };
  const outside = visit(tree);
  if (!roots.has('data-start-observation')) throw new Error('Missing work entry');
  return JSON.stringify(outside);
};

// The error page is a separate document. Only the exact old terrain controller
// may migrate to its standalone motion module. Theme bootstrap and other external
// dependencies stay identical; shared CSS/JS changes are classified separately.
export const notFoundBindings = source => {
  const bindings = [];
  let roots = 0, scenes = 0, legacyMotion = false;
  const tree = parseHtml(source, { sourceCodeLocationInfo: true, onParseError(error) { if (error.code !== 'missing-doctype') throw new Error(error.code); } });
  const visit = node => {
    if (node.tagName === "main" && node.attrs?.some(({ name, value }) => name === "class" && value.split(/\s+/).includes("not-found"))) {
      roots++;
      bindings.push(JSON.stringify(node.attrs));
    }
    if (node.attrs?.some(({ name }) => /^on/.test(name) || name === 'srcdoc')
      || ['iframe', 'object', 'embed', 'base', 'template'].includes(node.tagName) || node.tagName?.includes('-')) throw new Error('Unknown error page content');
    if (['script', 'link'].includes(node.tagName)) {
      const loc = node.sourceCodeLocation;
      const attrs = Object.fromEntries((node.attrs || []).map(({ name, value }) => [name, value]));
      const code = node.tagName === 'script' ? source.slice(loc.startTag.endOffset, loc.endTag.startOffset) : '';
      const oldController = node.tagName === 'script' && !node.attrs.length
        && createHash('sha256').update(code).digest('hex') === '780b70811f92848c58cd79cc38b14831b77ac63cd99becd77f3217b98625fc98';
      const standalone = node.tagName === 'script' && node.attrs.length === 2 && attrs.type === 'module'
        && /^\/assets\/not-found\/motion\.js\?v=(?:[a-f0-9]{12}|HASH)$/.test(attrs.src) && !code.trim();
      const oldModule = legacyMotion && node.tagName === 'script' && node.attrs.length === 2 && attrs.type === 'module'
        && /^\/js\/atlas-motion\.js\?v=(?:[a-f0-9]{12}|HASH)$/.test(attrs.src) && !code.trim();
      if (oldController || standalone) {
        scenes++;
        legacyMotion = oldController;
        bindings.push('NOT_FOUND_MOTION');
      } else if (!oldModule) bindings.push(source.slice(loc.startOffset, loc.endOffset));
    }
    (node.childNodes || []).forEach(visit);
  };
  visit(tree);
  if (roots !== 1 || scenes !== 1) throw new Error("Missing error page root or motion owner");
  return JSON.stringify(bindings);
};


// Isolating the existing 404 scenario must not mask edits to WHOOP assertions.
// The one-time extraction accepts only the exact former 404 block. Later edits
// are owned only inside checkNotFound; imports, CLI and other tests stay exact.
export const notFoundChecksOutside = source => {
  const start = source.indexOf("  phase = '404 animation and pause';");
  if (start >= 0) {
    const end = source.indexOf("  assert.deepEqual(errors, [], 'Uncaught browser errors with scenario, URL and stack');", start);
    if (end < 0 || createHash('sha256').update(source.slice(start, end)).digest('hex')
      !== '6cfa0e819a10eca380d3a9725ff84b1890ecd2acc863bb1b506e14dd87fb8b7f') throw new Error('Unknown legacy 404 assertions');
    source = source.slice(0, start) + source.slice(end);
  }
  source = source.replace('presence deduplication and outage, 404 themes and mobile.', 'presence deduplication and outage.')
    .replace("  const check = process.argv[3] === 'not-found' ? checkNotFound : checkLiveSurface;\n  try { await check(browser, origin, engine); }",
      '  try { await checkLiveSurface(browser, origin, engine); }');
  const tree = ast(source);
  const owned = tree.body.filter(node => node.type === 'ExportNamedDeclaration' && node.declaration?.id?.name === 'checkNotFound');
  if (owned.length > 1 || owned.some(node => node.declaration.type !== 'FunctionDeclaration' || !node.declaration.async)) throw new Error('Unknown 404 check owner');
  tree.body = tree.body.filter(node => !owned.includes(node));
  return stable(tree);
};
