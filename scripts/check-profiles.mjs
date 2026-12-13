import { componentChecks } from "./check-catalog.mjs";
// Ownership boundaries for independently published artifacts and check tooling.
// Runtime outside these boundaries keeps the portfolio's existing coverage.
const processPaths = new Set([
  '.github/workflows/quality.yml',
  'scripts/cache-versions.mjs',
  'scripts/check-profiles.mjs', 'scripts/check-project.mjs',
  'scripts/check-catalog.mjs', 'scripts/release-scope.mjs',
  'scripts/component-scope.mjs', 'scripts/media-scope.mjs',
  'scripts/release.mjs', 'scripts/release-quality.mjs', 'scripts/release-version.mjs',
  'scripts/check-release-scope.mjs', 'scripts/check-release-quality.mjs',
  'scripts/check-runner.mjs', 'scripts/check-signature.mjs',
  'scripts/check-signature-static.mjs', 'scripts/publication-assets.mjs',
  'scripts/point-address-scope.mjs', 'scripts/check-point-address.mjs',
  'scripts/check-local-ui.mjs', 'scripts/overview-scope.mjs', 'scripts/check-release-preflight.mjs',
]);
// The error document owns exactly these standalone files, never a folder glob.
export const notFoundAssetPaths = new Set([
  'assets/not-found/motion.js', 'assets/not-found/black-hole.js', 'assets/not-found/LICENSE.txt',
]);
const signaturePath = /^signature\/(?:src\/[^/]+\.(?:js|css|svg)|(?:v1|\d+\.\d+\.\d+)\/signature\.js|build\.mjs|demo\.html|README\.md|codex\/(?:SKILL|AGENTS\.fragment)\.md)$/;
const browserCheckPaths = new Map(Object.keys(componentChecks).filter(id => !["header", "search-icon", "not-found"].includes(id)).map(id => [`scripts/check-${id}.mjs`, `check:${id}`]));
// Keep the deleted predecessor owned while the native contract rename is released.
browserCheckPaths.set('scripts/check-scroll-lens.mjs', 'check:scroll-edges');
browserCheckPaths.set('scripts/hover-reel-contract.mjs', 'check:hover-layout');
browserCheckPaths.set('scripts/native-webkit-capture.mjs', 'check:accessibility');
browserCheckPaths.set('scripts/check-live-surface.mjs', 'check:whoop-ui');
browserCheckPaths.set('scripts/check-ui-contracts.mjs', 'check:core');
// Shared deferred-content scenarios are run by the inspector-links contract.
browserCheckPaths.set('scripts/case-content-contract.mjs', 'check:inspector-links');
browserCheckPaths.set('scripts/webkit-regression.cjs', 'check:core');
// Release and scope tooling is covered by the static chooser, execution and
// publication contracts. Runtime and browser assertion owners remain separate.
export const staticCheckPaths = new Set([
  'scripts/cache-versions.mjs',
  'scripts/check-profiles.mjs', 'scripts/check-project.mjs', 'scripts/check-catalog.mjs',
  'scripts/media-scope.mjs',
  'scripts/release-scope.mjs', 'scripts/component-scope.mjs', 'scripts/overview-scope.mjs', 'scripts/check-release-scope.mjs',
  'scripts/release.mjs', 'scripts/release-quality.mjs', 'scripts/release-version.mjs',
  'scripts/check-release-quality.mjs', 'scripts/publication-assets.mjs', 'scripts/check-runner.mjs',
  'scripts/audit-project.mjs', 'scripts/check-assets.mjs',
  'scripts/material-contract.mjs', 'scripts/check-css-cascade.mjs', 'scripts/check-performance-budget.mjs',
  'scripts/check-performance-budget.test.mjs', 'scripts/check-publication-assets.mjs',
  'scripts/check-release-preflight.mjs']);
export const ownedCheckComponent = path => notFoundAssetPaths.has(path) ? 'not-found'
  : ['scripts/capture-reels.cjs', 'scripts/prepare-reels.mjs', 'scripts/reel-specs.mjs'].includes(path) ? 'media'
  : path === 'assets/project-icons/dd-camp.svg' ? 'check:hover-layout'
  : path === 'assets/project-logos/academy-tn.svg'
  ? 'check:case-flow' : signaturePath.test(path)
  ? 'signature' : processPaths.has(path) ? 'checks'
    : ['js/map-story.js', 'rendering/js/map-story.js', 'assets/map-story/content.html',
      'assets/map-story/story.css', 'assets/map-story/story.js', 'rendering/assets/map-story/story.js'].includes(path)
      ? 'map-story' : browserCheckPaths.get(path) || null;

const step = script => ({ label: script, command: process.execPath, args: [script] });
export const checkProfiles = {
  signature: {
    syntax: ['signature/src/component.js', 'signature/build.mjs',
      'scripts/check-signature-static.mjs', 'scripts/check-signature.mjs'],
    static: [step('scripts/check-signature-static.mjs')],
  },
  checks: {
    syntax: [...processPaths].filter(path => path.endsWith('.mjs')),
    static: ['scripts/check-release-scope.mjs', 'scripts/check-release-quality.mjs',
      'scripts/check-runner.mjs', 'scripts/check-signature-static.mjs'].map(step),
  },
};
export const staticScopeFor = (mode, components) => {
  if (mode === 'full' || components.some(id => !['signature', 'checks'].includes(id))) {
    return mode === 'full' || components.some(id => ['media', 'signature'].includes(id)) ? 'static' : 'copy';
  }
  return components.includes('checks') ? 'checks' : components.includes('signature') ? 'signature' : 'copy';
};
export const localScopeFor = plan => plan.staticScope === 'static' ? 'copy' : plan.staticScope;
export const onlyIndependentChecks = plan => ['signature', 'checks'].includes(plan.staticScope);

// The local browser smoke uses the same affected behaviour as Quality. It
// checks representative receivers and regressions without running CI's matrix.
export const localBrowserChecksFor = plan => {
  const checks = new Set(plan.matrix.include.flatMap(job => job.checks.split(",")));
  return [
    ...(checks.has("map-routes") || checks.has("core") ? ["map-glyphs"] : []),
    ...(checks.has("case-flow") || checks.has("case-view") ? ["case-cue"] : []),
    ...(checks.has("hover-layout") ? ["hover-reel"] : []),
  ];
};
