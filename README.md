# Anton — practice map

Static personal site with a portfolio: work, principles, interests, and favourite
things are parts of the same authorial map. Finding work is a possible use, not
the site's defining purpose. The concise case route still surfaces task,
contribution, and outcome without turning the whole map into a résumé timeline.

## Map model

- North: companies and institutions.
- East: projects and launches.
- South: personal interests.
- West: roles and ways of working.
- Nearby points share a semantic relationship; position is not a quantitative
  score or a distance from a supposedly objective centre.
- Point size communicates the personal weight of an experience.
- Shape distinguishes company, project, personal, and practice nodes.
- One quiet `2010—2016` anchor summarizes the early progression from content
  and e-commerce through corporate web products to founding and operating
  Freya Project; the chronology begins in 2010 rather than the education year.
- The Ilmix evidence readout is transcribed from the source
  [résumé](https://gorokhovatsky.notion.site/digital-web-digital-f68fc13247614ccb9738d9a85acf29b4?pvs=74):
  role/dates and the 2020 oncology.help audience and bounce-rate comparison.
  No lost product screenshots or unverified outcomes are reconstructed.
- Garage Museum is the map's largest node and a connected project graph: the
  Museum site, Narkomfin, Collection and Open Storage, archives, online courses,
  the inclusive museum app, the research webzine, the endowment, and support for
  cultural institutions.

An unframed point constellation is the visual origin of the coordinate system.
It samples ten emoji signatures
(`🍣 🥪 ☕ 📻 🏂 ⚽ 🌊 🖥️ 👋 🏃🏼‍♂️`), redraws them with small glyphs,
morphs from one silhouette to the next, and slowly rotates as one orbital
system. Running remains a clean `БЕГ` map node; its figurative image belongs to
the central constellation rather than to the label. The running light uses the
`--running-dusk` token sampled from SATISFY's Dusk Space-O™ Singlet. YouTube uses
the same sphere geometry at about half the visible area, with its own red accent
(`--youtube-red`). Personal interests form the southern arc: Running is at
`50 / 73`, YouTube at `36 / 82`, and Parfyonov at `29 / 73`.
The underlined command `Посмотреть трёхминутный обзор` opens the same
route above the coordinate origin on wide screens and in Works at all widths.
The axes remain visible below the map entry.

## Interaction model

- The map is the full-screen default state; the portfolio does not continue as
  a conventional scrolling page.
- Node selection opens a compact readout assembled around the selected point as
  the composition's anchor object. Cases draw `ЗАДАЧА / МОЯ РОЛЬ / РЕЗУЛЬТАТ`
  from `js/cases/<point-id>.json`. Update the point once and run `pnpm cache`
  to refresh links and search as described in [the module guide](js/README.md#case-content).
  The Works list keeps its eight opening entries
  and adds the remaining `workItems` from the map in order.
- The institution (`?point=a-house`) uses the platform’s [own definition](https://ahouseproject.com/about/)
  and describes ongoing responsibility for its digital products. Its first
  project in Works, Сайт A–House (`?point=a-house-site`), covers the launch
  on 21 December 2026. The migration register pairs 1,174
  WordPress posts with their new URLs. The journal's home page is a separate
  redirect. Both native recordings follow the [House programme](https://ahouseproject.com/residents/)
  to the meeting with Alexey Molchanov and the interview in
  [A–Sport № 4](https://ahouseproject.com/press/a-sport-04/). The second
  sequence opens the architectural review of 2026 in [A–News](https://ahouseproject.com/news/).
  Check that the event and the article are still listed before recording again.
- A card's primary external link sits inside its heading fragment, below the
  metadata and before the story. It shares the existing text-link style, with no
  nested material. Labels name the destination; related map points remain last.
- `Посмотреть трёхминутный обзор` is an optional nine-stop route through the same
  map and inspector. Eight individually timed transitions take 180 seconds, then the final
  contact screen stays paused. It never autostarts and supports previous,
  pause/resume, next, arrow keys, and Escape.
  The first stop immediately shows the museum project; subsequent stops show
  their content directly, without decorative title cards or interstitial pauses.
  Pause and background tabs preserve the remaining time; reduced motion starts
  paused. Restored step URLs open the selected stop directly.
  One on-demand player reuses the native case reels. Each project explains its
  own decisions; separate principle slides do not interrupt the story. The
  camera follows the route and media planes retain their spatial transitions;
  the reading window keeps one right-side, bottom-aligned presentation. Mobile puts the same media in the reading window,
  with route controls outside its inner scroller. Reduced motion keeps stills.
  The former `assets/observation/atlas-loop.mp4` intro is not requested by the route.
  The static site share cover captures the current map; its typographic template
  belongs only to `scripts/capture-share-images.mjs site`, not the live route.
  `assets/observation/atlas.svg` remains the source for the derived 404 terrain.
  Sources and export settings are recorded in [the artwork notes](docs/observation-art.md).
- The author's WHOOP card uses the native Aura Mesh / Flow field in
  `js/whoop-aura.js`: an 18-second cycle, amplitude 0.6 and the recovery palette.
  The field fades within its bounds, follows the card and pauses with motion
  preferences or a hidden owner. The 404 retains Atlas and its static fallback
  `assets/atlas-terrain.svg`; the home page no longer requests Atlas frame data.
- `ПОКАЗАТЬ ХРОНОЛОГИЮ` gives the radar rings a chronological meaning. Only
  nodes with supported dates enter the year orbits; undated principles remain
  visibly outside the chronology rather than receiving guessed dates.
- Map state is addressable: `?point=<id>`,
  `?filter=company,project`, `?view=time`, and
  `?route=observation&step=<n>` restore the corresponding context and work with
  browser Back/Forward.
- A compact `ВИД` selector can isolate one field or combine any subset of the
  four semantic fields without moving nodes. `ВСЁ` is the aggregate state: it
  is visibly and semantically active when all four fields are shown, switches
  off for a custom subset, and restores the full view when pressed. In the
  complete composition it owns the only visible signal rail; the four included
  category buttons remain semantically pressed but visually quiet. In a custom
  subset, visible emphasis returns to the included categories.
  `ХРОНОЛОГИЯ` switches the same filtered map to year orbits.
- The desktop `ЭКРАН` instrument contains the clock, theme, and two meaningful
  accessibility overrides: less motion and higher contrast. System preferences
  remain authoritative; manual choices persist locally. Its marks use distinct
  silhouettes for live time, theme, motion, contrast, and analytics instead of
  presenting unrelated states as a column of radio buttons.
- Yandex Metrica and Webvisor are delayed until an explicit opt-in. The choice
  is reversible from the focused `АНАЛИТИКА И ПРИВАТНОСТЬ` place opened from
  `ЭКРАН` or search; the general `НАСТРОЙКИ САЙТА` place remains available on
  mobile. The search field is excluded from Webvisor key capture, and declining
  analytics does not alter the site.
  That focused place leads with the current state and its consequence:
  signal-blue belongs only to a loaded counter, while unset and denied states
  stay neutral and use different marker shapes. Once a choice exists, the
  panel shows only the available reverse action rather than a disabled copy of
  the current decision.
  After consent, a small allowlist of goal events measures successful
  navigation — point opens, filters, chronology, the observation route,
  content panels, and contact actions. Search text, contact addresses, and
  free-form values are never sent as goal parameters. The four signals used
  for product decisions and the deliberately conservative reading gate are
  documented in [`docs/analytics-decision-signals.md`](docs/analytics-decision-signals.md).
- With JavaScript unavailable, a focused fallback still exposes employer-facing
  cases, both résumé routes, email, and Telegram instead of leaving a dead canvas.
- The query bar sits above the system rail and uses the functional prompt
  `Найти или открыть…` to search nodes or open content panels. It also indexes
  the evidence fields `ЗАДАЧА / МОЯ РОЛЬ / РЕЗУЛЬТАТ`, so a process, outcome,
  or metric can find a case without its project name.
- Primary navigation is part of the map rather than a separate header: an
  indexed row of satellite points on desktop becomes a compact regular menu
  with one icon column, one label column, and equal hit areas on narrow
  screens.
- Hovering or focusing an eligible project node temporarily turns the central
  origin into a media receiver. Each silent reel follows a story chosen
  with a scriptwriter before recording. Leave enough time to see the work,
  read the key caption and understand the outcome. Review the complete
  recording in its case with an independent reviewer. The `11 111` desktop
  reel follows the 2024 ride through changes in time, distance and daylight.
  Tarski
  uses 12.4 seconds for its light editorial route, a real theme
  switch, the dark artist network, and an artist dossier; its secondary loops
  keep one light editorial chapter and one dark network/dossier chapter.
  Narkomfin uses 13.2 seconds to make the live 3D building legible across its
  initial, roof, cafe, and bookshop cameras before a real night-theme switch;
  its secondary loops separate the day camera route from the night roof view.
  Garage Webzine uses 12.4 seconds for its light cover and contents, a real
  article route, and the same article in the site's dark theme. Olga
  Shirokostup's reel follows her curatorial work from a gallery
  installation to the Apatity archive, the Arctic Art Forum and her essays.
  Its two side chapters show the exhibition and the archive.
  The archive reel opens a 1993 concert ticket among Vladislav Mamyshev-Monroe’s
  belongings. The collection reel follows a work by Andrei Roiter from the
  catalogue to a full-screen view. The architecture course opens a lecture
  and compares two buildings in the photo gallery. Radiance uses
  11.6 seconds for current events, its programme, and visiting information.
  Garage Endowment uses 10.8 seconds for the fund's mission and target
  capitals, followed by a real move into the donation controls. Each of these
  routes also has two chapters separating the source's identity from its
  working interface.
  Nodes without recorded media do not open an empty or decorative
  media receiver.
- All 19 desktop reels use square pixels and are captured from a `1200×800`
  viewport into a `900×600` / `3:2` master and matching landscape receiver.
  The receiver uses the same `MATERIAL / 01`, while the native video fills its
  silhouette without stretching, artificial padding, or empty fields. Never
  use `cover`, reshape an existing recording, or merely rewrite a non-square
  SAR. A vertical receiver is reserved for a source proven mobile-native; it
  must never turn a desktop site into a portrait tablet. The reel has no title
  bar, footer, border, shadow, or decorative loading fallback. Each reel has a
  selected `900×600` poster from the native capture or an explicitly declared
  original `3:2` project photograph, introducing the project before video decoding.
  `scripts/reel-specs.json` owns capture settings, poster timestamps or saved
  `posterSource` files and their source URLs, duration bounds and chapter ranges for each master.
  For an edited desktop tour, `capture.takeDuration` is the length of the
  original visit. Each entry in `capture.frameRanges` specifies the first
  frame, the exclusive end frame and an optional hold in frames at 30 fps.
  The final duration and chapter offsets refer to the edit.
  Use `pnpm media:prepare <project-id>` to rebuild that project's poster and
  chapters and synchronize measured durations and SHA-256 media URLs in both
  map data and HTML. Omit the ID to rebuild all derivatives. Use
  `pnpm media:prepare <project-id> --capture` to record the source first, or
  `--master /absolute/path/video.mp4` to adopt an existing native capture.
  Use `pnpm media:prepare <project-id> --poster-only` to rebuild just its poster
  without touching the master or chapters, then `pnpm media:prepare --sync`
  to update media URLs and cache keys before release.
  Node.js, Playwright, Chrome and FFmpeg are required for capture; derivative
  generation requires FFmpeg. Set `PORTFOLIO_CAPTURE_BROWSER` when Chrome is
  outside its default macOS path. `pnpm media:prepare --sync` refreshes only
  metadata; `pnpm media:check` verifies it without writing. `node
  scripts/check-reels.mjs` additionally validates encoded media contracts.
- All website films have independent phone recordings. On phones the film fills the portrait reading frame at
  the original aspect ratio. Rotation keeps the same video and pause state.
  The phone MP4 is attached on playback or a frame request. Autoplay waits
  until the film and its controls are visible. Reduced motion and data saver
  keep the poster until a visitor chooses to play.
  Run `node scripts/capture-mobile-reels.mjs <project-id> <built-site-directory>`
  from this checkout to record a local build in Chromium. Use the archived
  build containing `december-1.html` for eleven. For the museum, A–House and
  Dusty tours, `--public` can replace the build path. For the archive tour,
  set `PORTFOLIO_RAAN_AGE_CONFIRMED=1` only with the visitor's explicit
  confirmation for that run. Inspect the video
  and poster in `.reel-capture/mobile/`, copy the approved pair to
  `assets/reel-mobile/`, then run `pnpm media:prepare --sync` and `pnpm media:check`.
  The `mobile` field in the reel specification sets the viewport, poster time
  and optional frame cue. Review the frame cue after every new recording.
  The sync step measures duration, checks the 4 MiB video and 224 KiB poster
  limits and updates both hashes. Only the approved pairs ship.
  Edit the case player in `rendering/js/case-view.js` and run
  `pnpm build:map-story` to refresh `js/case-view.js`. The build strips
  formatting and keeps the identifiers used by the case cue checks.
- Desktop hover and keyboard-focus previews keep the complete master dominant
  and add exactly two independently looping chapters selected for that
  project's own editorial rhythm. Chapters never change `playbackRate`:
  perceived tempo comes from their source-faithful ranges and different loop
  lengths. They are reproducible 450×300 H.264 derivatives of the 3:2 masters,
  not replacement reels. Use `?reel=mosaic&preview=<project-id>` to hold a
  chosen preview open for review, or `?reel=single` to inspect the master-only
  fallback. The same `pnpm media:prepare` command produces all 38 chapters.
  The former `capture-reel-posters.mjs` and `capture-reel-chapters.mjs` entry
  points remain compatibility aliases to this complete preparation step.
- Touch devices keep the direct node-to-inspector interaction and do not render
  hover-only media.
- Long-form content remains inside the same coordinate system. Key cases,
  approach, and contact appear as groups of soft, dismissible floating
  materials; they never replace the map with a full-height drawer.
- Contact is one compact material terminal rather than a separate empty
  screen. A live status, greeting and short invitation precede two numbered
  contact rows. The first displays the full, selectable email address and
  the separate mail action `Написать письмо`. The second opens the Telegram
  chat and keeps its handle in the link destination. The address can wrap
  on narrow screens and remains selectable with JavaScript disabled.

## Instrument interface language

- Retrofuturism is used as interaction logic, not as visual pastiche: the map
  scans a field, controls change observation modes, and conventional lists
  remain available as a secondary route.
- Spatial depth comes from one observatory camera: the far grid and specks,
  relationship paths and nodes, and the near origin use restrained,
  coordinated parallax amplitudes. Opening a content section shifts that same
  camera rather than adding local perspective frames. Reduced motion freezes
  the travel without removing content or controls.
- Theme changes move the same camera across a restrained Earth terminator:
  horizon, atmosphere, and stellar density transition together. Reduced motion
  exposes the destination state immediately.
- The transparent blue favicon is an original ASCII spiral galaxy. Supporting
  browsers animate its particles through a canvas favicon; reduced-motion and
  non-scripted contexts keep the static SVG/PNG silhouette.
- The map is a data visualization before it is a cosmic image. A node is one
  experience, project, principle, or personal subject; field is experience
  type, nearby positions mean nearby ideas, size is personal weight, shape is
  type, and a line means a real relationship. Visual properties must never be
  added without a meaning.
- The idle map has no selected node. Semantic colour appears only in active
  states: bronze-neutral for institutions, signal blue for projects,
  dusk-lilac for personal nodes, and sage for principles. Colour reinforces
  the existing shape, size, label, and accessible name; it never carries the
  meaning alone.
- Observation settings (`ВИД`, `ЭКРАН`) stay at the edges of the field.
  Content navigation uses indexed points rather than button bars. These
  controls belong to one instrument-console family: the same material,
  typography, spacing rhythm, focus behavior, and motion are adapted into a
  upper-left observation module, upper-right status module, and lower-left
  navigation/search module. On desktop the three modules can be dragged by their free material
  and rearranged inside the viewport without changing the behavior of their
  controls. Consistency means predictable principles, not identical shapes.
  Crisp strokes remain reserved for active controls and focus.
- Self-hosted variable Akt carries every textual interface, content layer, and
  the central point constellation in weights 400/500/600/700.

## Recruiter and share routes

- The primary public résumé route points to hh.ru from navigation, contact, and
  no-script fallback. The long-form Notion chronology remains a secondary,
  evidence-rich route in contact and no-script contexts.
- `assets/anton-gorokhovatsky-resume.pdf` remains an unlinked draft for a
  separate editorial pass. Rebuild it with `python3 scripts/build-resume-pdf.py`
  in an environment with ReportLab; do not expose it in the interface until it
  is accepted explicitly.
- `/work/garage/`, `/work/narkomfin/`, `/work/tarski/`, `/work/doronin/`,
  `/work/eleven/`, and `/work/shirokostup/` expose stable, project-specific
  metadata and redirect visitors into the corresponding map state. Their
  `1200×630` previews are reproduced with
  `node scripts/capture-share-images.mjs`; pass route IDs to refresh only
  selected images.
- The main `1200×630` browser share image is reproduced from the current
  `?og=1` site state with `node scripts/capture-share-images.mjs site`; its
  metadata URL uses the first 12 characters of the JPEG SHA-256 as a cache key.
- `node scripts/check-publication-assets.mjs` keeps the main share image, the
  six canonical/OG routes, their image geometry, the sitemap, and the draft PDF
  integrity in one reproducible contract.
- Arial/Helvetica remain system fallbacks only. The constellation positions
  each glyph independently on the canvas, so its geometry does not require a
  monospace font.
- A visual review includes an explicit optical-alignment pass at desktop,
  tablet, 390 px, and 320 px: shared text baselines, perceived icon centres,
  equal internal air, stable row rhythm, and aligned axes between neighbouring
  modules are checked in both themes. Mathematical centring alone is not a
  finished composition. Alignment fixes must preserve the shared compositing
  path rather than flattening surfaces into opaque white cards.
- `MATERIAL / 01` is the only interface-surface material. On 27 October 2026,
  the author approved the local Tinted study: one theme-aware fill, 24px blur,
  saturation, a fine light edge and a soft shadow, with no layout border.
  `--material-01`, `--material-01-backdrop`, and `--material-01-shadow` own
  the complete recipe for every registered surface. High contrast keeps the
  former 50% fill / 24px blur without a shadow; forced colors uses Canvas.
  Components own geometry, spacing, and interaction state, never their own
  tint, blur, edge, or shadow. This is a CSS approximation, not Apple's shader.
  Equality includes the field behind the surface and its stacking context:
  a local scrim, dimmed map, or persistent transform must not make one family
  look more opaque or prevent the shared backdrop blur from sampling the map.
  Every surface is registered in markup with `data-material-surface` and an
  explicit responsive mode. The full audit compares computed fill, blur,
  border, shadow, and material ancestry in every active state; a mismatch or
  nested glass surface fails the entire family.
  Subtle blush and lilac belong to the field behind `MATERIAL / 01`, so colour
  appears through translucency. Media and showreels are content shapes rather
  than interface surfaces and remain unframed.
- Typography follows Max Kohler's
  [continuous typography](https://www.maxkohler.com/posts/continuous-typography/)
  principle: type size, measure, spacing, and line-height are relationships to
  the available viewport and reader defaults, expressed with `clamp()`,
  viewport/rem inputs, container-relative units for card typography, and
  unitless leading. Breakpoints may regroup the composition, but must not
  introduce unrelated typographic scales or replace editorial typography:
  short Russian prepositions and conjunctions stay with the following word,
  while names, numbers, initials, and compound brands are joined only when
  they form an indivisible semantic unit. Actual line endings are checked in
  rendered control widths.
- Motion has three semantic curves: objects enter decisively with
  `--motion-enter`, leave with `--motion-exit`, and travel between two visible
  states with the symmetrical `--motion-shift`. Reduced-motion preferences
  collapse all travel while preserving the final state.

## Accessibility release gate

- Keep one interface rather than a separate accessible version. The map,
  content cards, inspector, search, and navigation must expose native roles,
  unique names, and a coherent accessibility tree.
- Complete the primary routes with keyboard only; preserve a visible focus
  indicator and return focus to the invoking control when an inspector or
  content group closes.
- No information may exist only on hover. Hover reels are atmospheric; click,
  focus, and touch still expose the same project identity and destination.
- Check light and dark contrast, 200% zoom, 320 CSS-pixel reflow, reduced
  motion, and the 390×844 touch layout before release.
- Decorative ASCII is hidden from assistive technology. The central canvas has
  a concise text alternative, and every interactive node has a specific
  accessible name.
- Museum Garage is the largest black node and is named directly. Its importance
  is communicated by scale and connections rather than a slogan.

## Audit workflow

The project keeps its static runtime and uses a small deterministic audit layer
instead of adding Storybook:

- `node scripts/audit-project.mjs` inventories map semantics, reel references,
  the complete material-surface registry, detached search compositing,
  material/type/motion contracts, accessibility hooks, metadata drift, and
  CSS-cleanup candidates.
- `node scripts/audit-project.mjs --json` returns the same report as structured
  JSON for comparison or external tooling.
- `node scripts/check-project.mjs` runs JavaScript syntax, project contracts,
  CSS-cascade, asset-graph and publication checks, reel validation, browser
  visual contracts in Chromium and WebKit, and `git diff --check`.
- `scripts/browser-contracts.cjs` owns shared scenarios, mobile expressions,
  validators, MIME types, and the local static server. Chromium, WebKit, share
  capture, and focused reel checks keep only their browser-specific drivers.
- `node scripts/check-reel-preview.mjs <id>` is the focused receiver check for
  the supported reel ids: it hovers the mapped project, verifies the current
  900×600 video/poster, two 450×300 chapters and readout, and writes a full
  frame plus a 1:1 receiver crop.
- The WebKit gate also completes one keyboard and accessibility-tree route at `390×844`:
  it reads the live accessibility tree, enters through the visible skip link,
  moves between map points with arrows, opens and closes a point with
  `Enter`/`Escape`, verifies dialog focus trap/return, reduced motion, and
  reflow without horizontal overflow.
  This is browser automation, not a VoiceOver or physical-device acceptance.
- `node scripts/check-accessibility.mjs chromium` (or `webkit`) checks WCAG
  A/AA axe tags through 2.2 and explicitly enables visible-label/name matching.
  It retains each `incomplete` node, its checks and its evidence-based resolution;
  unknown cases fail the gate. It measures visible text against composited
  screenshot backgrounds, including the three day palettes, and samples the
  full scroll range of settings and a representative case. Dimmed modal
  backgrounds are inactive; clipped text gets no contrast verdict in that sample.
  Mobile map checks exercise a real unobscured 24×24 square for every point,
  including points managed by roving focus. Registered illustrative reels are
  verified to contain no audio stream. These checks do not certify whole-site
  WCAG conformance or replace a screen-reader session.
- `node scripts/check-performance-budget.mjs` keeps CSS, runtime, preloaded
  fonts, and their combined first-party source under explicit budgets and
  forbids eager video. The [budget reference](#initial-page-budgets) explains
  how the gate measures complete pages, search and individual cases.
- `node scripts/check-css-cascade.mjs --report-overridden` inventories earlier
  declarations that the same selector/media unconditionally replaces later.
  A bounded `--fix-overridden-range=<first>:<last>` is allowed only as one
  historical-layer cleanup followed by matched renders and the full gate.
- `pnpm install --frozen-lockfile && pnpm check` reproduces that full gate with
  the pinned Playwright version. The manual audit in `.github/workflows/quality.yml`
  runs the browser inventory in separate jobs and retains browser frames as CI artifacts.
- `docs/ui-state-matrix.md` is the visual state catalog used for matched
  desktop, tablet, mobile, theme, zoom, contrast, and reduced-motion renders.
  Dated runs and revoked acceptances live separately in
  `docs/acceptance-history.md`.
- `docs/agent-evals.md` keeps natural intent-level tasks for recurring agent
  work. Mechanical code/accessibility checks and human review of real renders
  stay separate; documentation and tokens are grounding, not proof.

Static cleanup candidates are never deletion instructions. Confirm them with
computed styles, runtime state coverage, and matched before/after renders.

## Selected work

- [Olga Shirokostup](https://shirokostup.site/)
- [Tarski](https://tarski.ru/)
- [Herman & Co](https://barberherman.ru/)
- [Dusty Dumbbells Merch](https://merch.dustydumbbells.com/)
- [Dusty Dumbbells Camp](https://anton-gorokhovatsky.github.io/camp.dustydumbbells/)
- [11 111](https://11111.life/)
- [KS Fish](https://ks.fish/)
- [Доронин в деле](https://doronin.store/)

The site uses static HTML, CSS, and JavaScript and publishes from the
repository's `gh-pages` branch.

`pnpm release --message "…" --file <path> …` is the single production
command. Before validation it derives SHA-256 cache keys for the stylesheet and
all native modules, updates the managed import map, and automatically
adds that `index.html` change to the release scope. It then verifies the real
Git push credential path, runs local static and affected browser checks, stages
only the approved files, and pushes a candidate to `main`. The classifier in
`scripts/release-scope.mjs` compares the entire unpublished change against
`origin/gh-pages` and also selects coverage for an audit.

- **Copy:** existing display strings in `commandViews`, `mapItems` and
  `observationSteps`, text and accessible labels in `index.html` / `404.html`, case evidence
  text, generated runtime cache keys, and existing README/docs text. Syntax,
  structural, asset, budget and publication checks run without installing
  browsers or FFmpeg. Check the affected screen before release and on production.
- **Components:** markup inside the existing settings dialog, CSS owned by
  `.settings-panel*`, `.settings-whoop*` or `.settings-presence*`, and changes inside
  `js/whoop-day.js` with unchanged module bindings. HTML/CSS parsers protect the
  boundary; shared selectors, siblings and executable markup require full checks.
  The settings audit inventory covers core panel/consent/keyboard contracts, accessibility
  and WHOOP checks in both engines. WHOOP also runs hover and first-visit checks.
  Core currently contains some broader UI safeguards, retained intentionally.
  Unrelated reel previews, route geometry, lenses and FFmpeg are not run for
  settings/WHOOP-only changes.
- **Media:** replacements of registered masters, posters and chapters, valid
  capture/range changes in `scripts/reel-specs.json` with unchanged project/file
  identities, and generated hashes/durations in the existing map data and HTML.
  All static contracts, FFmpeg checks and generated-metadata verification remain.
  Seven browser jobs in the media audit cover reel playback, case view/flow, hover layout
  and the observation route in Chromium/WebKit. New or removed media identities,
  executable capture/generation code and changes outside those fields require
  full checks.
- **Full:** shared tokens, materials, typography, navigation, other modules,
  dependencies, release tooling, unknown changes, or an unavailable baseline.
  The complete Chromium/WebKit inventory is available through an explicit
  audit, split into independent jobs with four WebKit viewport/theme profiles.
  Routine releases use the local preflight and the affected visitor journey.

`scripts/check-catalog.mjs` defines executable checks, component dependencies and
CI shards in one place. The four component shards retain the same inventory;
WHOOP runs with reading, and inspector links run with motion, balancing measured
WebKit durations without parallel browsers inside a worker. Mixed changes union their coverage; a single full-scope
change wins. Add a component lane only with an explicit ownership boundary and
coverage of its interactions. Source classification, full inventory preservation
and the final gate have regression checks.

The choice is automatic; there is no force-copy or skip-tests switch.
`node scripts/release-scope.mjs` explains the current choice, and
`node scripts/check-project.mjs --scope=copy` runs the short local preflight.
`node scripts/check-release-scope.mjs` tests the choice itself, including mixed
unpublished commits, escaping component boundaries and the final CI gate for all three paths.

For routine releases, local review covers the actual change. The release
command runs the static preflight, a short Chromium and native macOS WebKit
visitor journey for behavioural changes, and the selected local regression
checks. Preference changes also exercise first-visit consent, settings and theme selection.
Browser contract changes and dedicated components exercise their existing checks. A local failure blocks the commit.

GitHub Quality on push and pull request runs the selected static checks.
Publication requires a successful Quality push run for the exact candidate
and waits at most five minutes for it. After an interruption,
`pnpm release --resume <full-SHA>` reuses the candidate from a clean checkout.
The script advances `gh-pages` and verifies the public HTML and runtime bytes.
On resume, successful local scenarios are reusable for 24 hours only for the
same commit, tree, published base, check plan and local environment. Missing,
invalid or expired results trigger the original checks. Quality and public
verification always run. Local receipts stay under the Git directory.

On the release Mac, add `--background` to the release command or use
`pnpm release --resume <full-SHA> --background` during a queue. The terminal
reports a pending release, not deployment. A private checkout and a per-commit
LaunchAgent survive closing the terminal. While logged in, the Mac checks
Quality once a minute for up to 24 hours. A failed run, a newer main, a
different Pages baseline or a changed private checkout stops publication. Use
`node scripts/release-background.mjs --status <full-SHA>` for the result
or `--cancel <full-SHA>` to stop an outstanding wait. Cancellation cannot
undo a push. Logs stay under
`~/Library/Application Support/gorokhovatsky.tech/releases/<full-SHA>/`.
A verified job removes its private checkout. The original checkout is untouched.

Default release captures go to `.qa-artifacts/releases/`. On the release Mac,
a later successful release in the same checkout moves untouched successful
captures older than 14 days to Trash. Failed checks, changed directories, custom destinations and
source material are excluded.

Run browser checks locally on Anton’s Mac by default. For the full Chromium
and WebKit matrix, run `pnpm check`. Use Actions → Quality → Run workflow
only when Anton explicitly requests a GitHub run. See [AGENTS.md, section 0](AGENTS.md)
for the browser testing policy.

Akt is self-hosted under the SIL Open Font License 1.1; the
license is included at `assets/fonts/OFL-Akt.txt`.

### Initial-page budgets

The [performance gate](scripts/check-performance-budget.mjs) checks the stylesheet,
JavaScript, fonts, deferred data and complete HTML, including its import map.
The CSS source allowance also applies to the combined source totals so that
routine edits fit within all three limits. The complete initial page still has
a 320 KiB compressed limit. The check adds the preloaded WOFF2 files to the
sizes of the individual text resources compressed with Node/zlib. Actual CDN
transfer sizes can vary. [Boundary tests](scripts/check-performance-budget.test.mjs)
cover individual resources and the combined page.

The deferred search index, shared links and largest case together have
80 KiB of source and 26 KiB compressed. Each case also has a separate
12 KiB source and 5 KiB compressed limit. The largest raw and compressed
cases can differ. This allowance applies only after a visitor requests data.

Long CSS explanations live in [CSS rationale](docs/css-rationale.md); short
comments remain beside the unchanged selectors and declarations.

## Site version

The quiet version label appears in the desktop service block and the compact
main menu. Both copies are static HTML and are updated together at release.

Use the standard `pnpm release` command for tooling changes too, including
pnpm, dependencies and GitHub Actions. Start with the intended files in the
working tree so the command can put the next site number in the same candidate
before sending it to Quality. If a tooling commit with the old site number is already on
`main` and awaiting publication, run
`pnpm release --include-unpublished --message "Advance site version" --file index.html`
to create a versioned candidate with its own Quality run. If that tooling commit
is already on Pages, use `pnpm release --message "Advance site version" --file index.html`.

Version **2.0** starts with the first successful publication of the open Index
panel on **6 October 2026, 16:48:57 Moscow**: commit `dee7bf12`,
[Pages run 37473662478](https://github.com/anton-gorokhovatsky/design/actions/runs/37473662478).
That publication was **1.270** in the original custom-domain ledger, so
`1.N` becomes `2.(N − 270)` from that point; **1.366 becomes 2.96**. Each new
successfully published commit increments the second number. Failed candidates
and retrying an already published commit do not consume another number.
