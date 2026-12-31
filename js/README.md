# Runtime modules

The browser loads native ES modules without a framework or production dependency.
Edit compiled modules in [rendering](../rendering/README.md) and run
`pnpm build:map-story` followed by `pnpm cache`.
`scripts/runtime-files.mjs` is the complete, authoritative manifest. Core responsibilities:

1. `preferences.js` — preferences, typography, theme, clock and the shared
   visible-tab-stop query; no imports.
2. `whoop-day.js` — allowlisted public daily snapshot, recovery palette,
   freshness and colour preference; no OAuth credentials or runtime dependencies.
3. `whoop-aura.js` — native Canvas aura beneath the author card, driven by the
   daily palette and motion preferences; no imports.
4. `presence.js` — anonymous visible-tab presence and visitor count; no imports.
5. `atlas-motion.js` — lazy native Atlas frames with static SVG fallback;
   no imports.
6. `analytics.js` — consent and delayed analytics; imports preferences.
7. `cipher-field.js` — deterministic point-to-cipher composition; no imports.
8. `signal-scene.js` — decorative Canvas and depth grid; imports preferences
   and cipher field.
9. `map-data.js` — initial map metadata, exact short descriptions and generated
   media metadata; no imports. `case-content.js` loads full descriptions and
   figures separately, keeping the initial summaries unchanged.
10. `observation-route.js` — route steps, timing, controls and keyboard flow;
    imports analytics, map data, preferences and signal field.
11. `personal-media.js` — user-started YouTube iframe, desktop persistence,
    inline mobile layout and close/teardown; no imports.
12. `sphere-surfaces.js` — seeded sphere textures and a shared Canvas loop
    capped at 24 fps; imports preferences. Offscreen, filtered, hidden-tab,
    reduced-motion and forced-colour states pause rendering.
13. `map-media.js` — hover/focus video receiver, two-chapter mosaic, observation
    showcase, playback and media placement. Imports only map data and preferences.
    Callers use its lifecycle functions and `isMapPreviewActive()`; they do not
    reach into its active item or video DOM.
14. `map-engine.js` — map geometry, relations, filters and inspector; connects
    observation, personal media, sphere surfaces and the map-media controller.
15. `viewport-ui.js` — detached command geometry, draggable desktop consoles,
    native scroll-key handling and viewport geometry.
16. `panels.js` — content panels, search, navigation and URL state; uses public
    APIs from analytics, map data, map engine, map media, preferences, signal
    field and viewport UI.
17. `case-view.js` — expanded professional case, single scroll viewport,
    pinned media receiver, focus and background isolation. Reuses the preview
    video instead of creating another decoder; coordinates map media, map engine,
    panels, map data, preferences and viewport UI.
18. `favicon.js` — variant 01 and visibility lifecycle; imports lifecycle APIs
    from map media, preferences and signal field.
    Reuses its 48 PNG frames; pauses while the document is hidden or on pagehide,
    then resumes the same phase on visibility/pageshow without changing its cadence.

The Aura field reuses its phase-independent spatial warp and pixel buffer until
geometry or noise changes. Coordinates retain Float64 precision; phase and palette
still apply on each frame.

The remaining modules own celestial volumes, map controls, contribution tags,
mobile composition, focused/spatial layouts, orbital physics and the project
picker. Their ordering and complete paths live only in the manifest.

The readable source of `spatial-home.js` is `rendering/js/spatial-home.js`;
the runtime copy is compressed with Terser (`--module --compress passes=3 --mangle`).
Its caption clearance includes the complete private-practice orbit envelope,
while connection-line occlusion still follows the solid core.

`index.html` loads the registered module URLs and contains a generated import
map so every direct and transitive request uses its own `?v=<content-hash>`.
`pnpm cache` and the release command update the managed block. The structural
checks enforce parity between this manifest and the loaded modules.

Media source settings live in `scripts/reel-specs.json`; `pnpm media:prepare`
regenerates posters, chapters, measured durations and content hashes together.
See the root README for capture and release commands.

## Case content

Keep each point's long description, evidence and illustrations in
`js/cases/<point-id>.json`. Use the stable ID from `map-data.js`. For example,
`js/cases/a-house.json` describes the ongoing role. Each A–House project has
its own point with `parent: "a-house"` and its own file, such as
`js/cases/a-house-site.json`. This relationship supplies the map line, the
two related links and the project entry in Works. For a dated project, add
its ID and both angles to the corresponding family in `timeGroupSectors`
in `rendering/js/map-chronology.js` and rebuild `js/map-chronology.js`.
The initial map retains the short descriptions. Shared editorial relationships, captions and
destinations live in `js/case-links.json`.

Run `pnpm cache` after edits. The release command also runs this step.
It derives `case-content.json` (links and per-point versions) and
`case-search.json` (normalised descriptions and evidence) from the sources.
Search joins the map summary and this index. A matching prefix already in the
summary is omitted from the index at a word boundary.
Both outputs are checked for drift. Include the changed sources, generated
files and the updated import map when committing.

The map needs no case data. Works can warm the link directory. A full card
loads the directory and its own record. The first nonempty query loads the
search index independently. An early Enter can wait for evidence to arrive.
Readers share requests per URL, with a ten-second timeout including the body.
Retry requests only the failed file. Stale responses cannot reopen a closed
card. The [performance check](../README.md#initial-page-budgets) limits the combined
size of the search index, directory and largest record. It also caps each case
separately.

## Native reading edges

All reading surfaces use their native scrollport and the fixed rounded shell.
Text, images, videos and embedded players keep their original DOM and geometry
while crossing either edge. No scroll-edge SVG filters, optical canvas copies,
iframe projections, dynamic wrappers or content-fade masks are used.

This is one site-wide reading rule for the story, point/project cards,
content sections and settings. Selection, focus and reduced motion do not switch
between different edge renderers. Existing scroll padding keeps focused controls
clear of the edge; native overflow makes the full content reachable.

The map's optical illustrations and focus-plane opening transitions are separate
from reading edges and retain their own behavior.

## Focused index

On compact map panes, the existing search form and results enter the nonmodal top layer without reparenting or replacing the input. They share the visual viewport's coordinates, including its keyboard offset; the map column still bounds their width in a wide paired layout. Closing search removes the top layer immediately and preserves the query.

Mouse movement highlights a whole result row even in a narrow viewport. Arrow navigation establishes keyboard modality before moving the visible selection; a parked pointer does not create a second highlight. Enter opens that selection. Coarse touch retains its existing protection against sticky hover. The background map keeps its normal visual depth; only the result surface uses MATERIAL / 01.
