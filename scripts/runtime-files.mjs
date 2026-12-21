import { readFileSync } from "node:fs";
import { join } from "node:path";

export const runtimeFiles = [
  "js/preferences.js",
  "js/pane-viewport.js",
  "js/map-story.js",
  "js/whoop-day.js",
  "js/whoop-aura.js",
  "js/presence.js",
  "js/atlas-motion.js",
  "js/analytics.js",
  "js/cipher-field.js",
  "js/signal-scene.js",
  "js/map-data.js",
  "js/case-content.js",
  "js/observation-route.js",
  "js/personal-media.js",
  "js/sphere-surfaces.js",
  "js/map-media.js",
  "js/map-engine.js",
  "js/map-chronology.js",
  "js/celestial-bodies.js",
  "js/map-controls.js",
  "js/viewport-ui.js",
  "js/scroll-edges.js",
  "js/panels.js",
  "js/atlas-entry.js",
  "js/case-view.js",
  "js/favicon.js",
  "js/work-tags.js",
  "js/mobile-first.js",
  "js/focused-home.js",
  "js/spatial-home.js",
  "js/orbit-physics.js",
  "js/practice-audience.js",
  "js/practice-orbits.js",
];

export const runtimeDataFiles = ["js/case-content.json"];

export const readRuntimeSource = (projectRoot) => runtimeFiles
  .map((path) => readFileSync(join(projectRoot, path), "utf8"))
  .join("\n");

// Loaded only after the reader opens “О карте”; all bytes remain versioned and bounded.
export const storyFiles = ["assets/map-story/content.html", "assets/map-story/story.css", "assets/map-story/story.js", "assets/map-story/focus.js", "assets/map-story/gravity-lens.js", "assets/map-story/null-geodesics.js", "assets/map-story/text-field.js", "js/map-scene-primitives.js"];

// The index and film need no stage, track or image sheets.
export const atlasCoreFiles = ["js/atlas.js", "js/atlas-scenes.js", "js/atlas-map.js", "assets/atlas/atlas.css"];
export const atlasStageFiles = ["js/atlas-stage.js", "assets/atlas/stage.css", "js/atlas-ride.js"];
export const atlasFiles = [...atlasCoreFiles, ...atlasStageFiles];
export const atlasRideMedia = [
  "assets/atlas/ride/track.json", "assets/atlas/ride/preview.jpg",
  ...[0,1,2,3].map(n => `assets/atlas/ride/chapter-${n}.jpg`),
];
