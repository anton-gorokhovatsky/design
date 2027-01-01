import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium, webkit } from "playwright";
import { mapItems } from "../js/map-data.js";
import { checkHoverReel } from "./hover-reel-contract.mjs";

const { startStaticServer, readMaterialAuditExpression, readRenderedFrameCorners, declineAnalyticsNotice } = createRequire(import.meta.url)("./browser-contracts.cjs");
const engine = process.argv[2] || "chromium";
assert.ok(["chromium", "webkit"].includes(engine));
const { server, origin } = await startStaticServer({ projectRoot: process.cwd() });
const browser = await ({ chromium, webkit })[engine].launch();
const directory = process.env.PORTFOLIO_UI_ARTIFACT_DIR || ".qa-artifacts/hover-layout";
mkdirSync(directory, { recursive: true });
const results = [], errors = [];
const inspect = () => {
  const rect = element => {
    const r = element.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  };
  const preview = document.querySelector(".map-hover-preview"), author = document.querySelector(".site-header");
  const authorStyle = getComputedStyle(author);
  const panels = [...document.querySelectorAll("[data-floating-console]")].map(rect).filter(r => r.width && r.height);
  const frames = [...preview.querySelectorAll(".map-hover-preview__mosaic-main, .map-hover-preview__mosaic-slot, .map-hover-preview__readout")]
    .map(rect).filter(r => r.width && r.height);
  const collisions = frames.filter(frame => panels.some(panel => frame.left < panel.right - .5 && frame.right > panel.left + .5
    && frame.top < panel.bottom - .5 && frame.bottom > panel.top + .5));
  return { author: rect(author), authorVisible: authorStyle.visibility === "visible" && Number(authorStyle.opacity) === 1,
    previewVisible: preview.classList.contains("is-visible"), compact: preview.classList.contains("is-compact-preview"),
    collisions, outside: frames.filter(r => r.left < -.5 || r.top < -.5 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5) };
};
try {
  await checkHoverReel(browser, origin, { screenshot: `${directory}/${engine}-collection-reel.png` });
  console.log(`PASS ${engine}: collection reel stays above satellites and plays through pointer travel.`);
  // Closing a card or clicking the map background must not pin a focus preview.
  {
    const page = await browser.newPage({ viewport: { width: 1512, height: 862 }, colorScheme: "light", reducedMotion: "no-preference" });
    page.setDefaultTimeout(10000);
    page.setDefaultNavigationTimeout(45_000);
    page.on("pageerror", error => errors.push(error.message));
    const loadMap = async (url) => {
      // The scenario needs working controls and settled geometry, not the
      // window load event. Keep the same 10 s bound for observable readiness.
      await page.goto(url, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => document.documentElement.dataset.mapControlsReady === "true"
        && document.fonts.status === "loaded"
        && document.querySelector('.map-node[data-map-id="garage-archives"]')?.getBoundingClientRect().width > 0
        && !document.querySelector('[data-map-links][data-layout-pending]'));
    };
    await loadMap(origin + '/?scene=map');
    await declineAnalyticsNotice(page);
    const open = async (id, story = false) => {
      await loadMap(origin + `/?scene=map&point=${id}${story ? '&story=1' : ''}`);
      await page.waitForFunction(() => document.querySelector('[data-map-inspector]').classList.contains('has-reading-frame'));
      if (story) await page.locator('#story-pane[data-ready="true"]').waitFor();
    };
    const blank = () => page.evaluate(() => {
      const pane = document.querySelector('.map-surface').getBoundingClientRect();
      for (const [fx, fy] of [[.3, .74], [.04, .74], [.2, .6], [.45, .15], [.04, .95], [.98, .5], [.5, .04]]) {
        const x = pane.left + pane.width * fx, y = pane.top + pane.height * fy;
        const target = document.elementFromPoint(x, y);
        if (target?.closest('#map-pane') && !target.closest('button,a,input,[data-floating-console],.case-sheet,.case-header,.case-media')) return { x, y };
      }
      throw new Error('No unobstructed map background in this scene');
    });
    const quiet = async () => {
      await page.waitForFunction(() => !document.querySelector('[data-map-inspector]').classList.contains('is-open'));
      // Include focus restoration, preview entrance and the 440 ms map fade.
      await page.waitForTimeout(500);
      await page.waitForFunction(() => !document.querySelector("[data-relation-morphing]"));
      const state = await page.evaluate(() => ({
        preview: document.querySelector('[data-map-preview]').classList.contains('is-visible'),
        selected: document.querySelector('[data-signal-field]').dataset.selectedId || null,
        focus: document.querySelector('[data-signal-field]').dataset.focusId || null,
        relations: document.querySelectorAll('[data-map-links] .is-active-relation').length,
        point: new URL(location.href).searchParams.get('point'),
      }));
      assert.deepEqual(state, { preview: false, selected: null, focus: null, relations: 0, point: null });
    };
    await open('garage-archives');
    await page.locator('[data-close-inspector]').click();
    await quiet();
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.mapId), 'garage-archives', 'Closing retains the keyboard position without another preview');
    await page.screenshot({ path: `${directory}/${engine}-dismissed-map.png` });

    // Real keyboard navigation may still preview and reopen the same point.
    await page.keyboard.press('Tab');
    await page.locator('[data-map-id="garage-archives"]').focus();
    await page.waitForFunction(() => document.querySelector('[data-map-preview]').classList.contains('is-visible'));
    let background = await blank();
    await page.mouse.click(background.x, background.y);
    await quiet();
    await page.locator('[data-map-id="garage-archives"]').hover();
    await page.waitForFunction(() => document.querySelector('[data-map-preview]').classList.contains('is-visible'));
    await page.locator('[data-map-id="garage-archives"]').click();
    await page.waitForFunction(() => document.querySelector('[data-map-inspector]').classList.contains('is-open'));
    await page.keyboard.press('Escape');
    await quiet();
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.mapId), 'garage-archives');
    assert.equal(await page.evaluate(() => document.activeElement.matches(':focus-visible')), true, 'Escape preserves visible keyboard focus');

    for (const id of ['youtube', 'garage-archives']) {
      await open(id);
      await page.locator('[data-map-description]').click();
      assert.equal(await page.locator('[data-map-inspector]').getAttribute('aria-hidden'), 'false', 'A click inside the content is not dismissal');
      background = await blank();
      await page.mouse.move(background.x, background.y);
      await page.mouse.down();
      await page.mouse.move(background.x + 60, background.y + 12, { steps: 4 });
      await page.mouse.move(background.x, background.y, { steps: 4 });
      await page.mouse.up();
      assert.equal(await page.locator('[data-map-inspector]').getAttribute('aria-hidden'), 'false', 'A drag returning to its start is not a click');
      await page.mouse.click(background.x, background.y);
      await quiet();
    }
    await open('youtube', true);
    await page.locator('#story-pane h1').click();
    assert.equal(await page.locator('[data-map-inspector]').getAttribute('aria-hidden'), 'false', 'The adjacent reader does not dismiss the map card');
    background = await blank();
    await page.mouse.click(background.x, background.y);
    await quiet();
    assert.equal(await page.evaluate(() => document.body.classList.contains('has-story-pane')), true);
    await page.screenshot({ path: `${directory}/${engine}-dismissed-split.png` });
    await page.close();
    console.log(`PASS ${engine}: quiet mouse/Escape return, keyboard and hover preview, blank click, inside click, drag and split reader.`);
  }
  // Crossing ordinary map points must not flash the unrelated scene.
  // On a sleeping Mac, WebKit can paint the page but emit no screencast.
  // Only in that case repeat the same assertions and capture the live page directly.
  for (const captureFrames of [false, true]) {
    const output = `${directory}/${engine}-stable-map-hover.webm`;
    const pictures = [];
    const page = await browser.newPage({ viewport: { width: 1512, height: 862 }, reducedMotion: "no-preference",
      recordVideo: captureFrames ? undefined : { dir: `${directory}/video`, size: { width: 1512, height: 862 } } });
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(origin + '/?scene=map');
    await declineAnalyticsNotice(page);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => document.documentElement.dataset.mapControlsReady
      && !document.querySelector('[data-map-links][data-layout-pending]'));
    await page.mouse.move(0, 0);
    // Compare hover against the painted resting labels after the opening layout.
    await page.waitForFunction(() => {
      const labels = [...document.querySelectorAll('.map-space-label')];
      return labels.length > 0 && labels.every(label => (
        Number(getComputedStyle(label).opacity) > .99
        && label.getAnimations().every(animation => animation.playState === 'finished')
      ));
    });
    const baseline = await page.locator('.map-space-label').evaluateAll(labels => labels.map(label => ({ id: label.dataset.mapLabelId, transform: getComputedStyle(label).transform })));
    const labelIds = baseline.map(label => label.id);
    assert.ok(labelIds.length > 0);
    const recordHover = async () => {
      for (let i = 0; i < 24; i++) pictures.push(await page.screenshot({ type: 'jpeg', quality: 90 }));
    };
    const started = performance.now();
    for (const id of ['snow', 'running', 'principle-data-intuition', 'snow']) {
      await page.locator(`[data-map-id="${id}"]`).hover();
      const sampling = page.evaluate(async ids => {
        const frames = [];
        for (let index = 0; index < 24; index++) {
          await new Promise(requestAnimationFrame);
          frames.push({ labels: ids.map(id => Number(getComputedStyle(document.querySelector(`[data-map-label-id="${id}"]`)).opacity)),
            transforms: ids.map(id => getComputedStyle(document.querySelector(`[data-map-label-id="${id}"]`)).transform),
            object: Number(getComputedStyle(document.querySelector('[data-map-id="ilmix"]')).opacity) });
        }
        return frames;
      }, labelIds);
      const [frames] = await Promise.all([sampling, captureFrames && recordHover()]);
      assert.ok(frames.every(frame => frame.labels.every(opacity => opacity > .99)), `${id}: hovering a point keeps unrelated labels visible`);
      assert.ok(frames.every(frame => frame.object > .99), `${id}: hovering a point does not dim unrelated objects`);
      assert.ok(frames.every(frame => frame.transforms.every((transform, index) => transform === baseline[index].transform)),
        `${id}: a persistent label keeps its placement on hover`);
    }
    const elapsed = performance.now() - started;
    await page.screenshot({ path: `${directory}/${engine}-stable-map-hover.png` });
    await page.close();
    if (captureFrames) {
      assert.equal(pictures.length, 96);
      execFileSync(process.env.PORTFOLIO_FFMPEG || 'ffmpeg', [
        '-loglevel', 'error', '-xerror', '-y', '-f', 'image2pipe', '-framerate', String(1000 * pictures.length / elapsed),
        '-c:v', 'mjpeg', '-i', 'pipe:0', '-an', '-c:v', 'libvpx', '-pix_fmt', 'yuv420p', '-b:v', '2M', output,
      ], { input: Buffer.concat(pictures) });
    } else {
      const source = await page.video().path();
      if (engine === 'webkit' && process.platform === 'darwin' && !statSync(source, { throwIfNoEntry: false })?.size) {
        console.log('WebKit returned no video. Repeating the hover check with direct frame capture.');
        continue;
      }
      copyFileSync(source, output);
    }
    assert.ok(statSync(output).size > 0, 'Hover recording is empty');
    console.log(`PASS ${engine}: ordinary hover keeps the surrounding map stable across 96 frames.`);
    break;
  }
  // A short hover label must not cover the painted core of a neighbouring point.
  {
    const page = await browser.newPage({ viewport: { width: 903, height: 900 }, colorScheme: 'dark', reducedMotion: 'no-preference' });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + '/?scene=map');
    await declineAnalyticsNotice(page);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => !document.querySelector('[data-map-links][data-layout-pending]'));
    // Capture the actual CSS transition before the first painted frame, so a
    // fast compositor crossing cannot disappear between main-thread samples.
    await page.evaluate(() => {
      document.querySelector('[data-map-id="music"]').addEventListener('pointerenter', () => {
        const label = document.querySelector('[data-map-label-id="music"]');
        const transitions = label.getAnimations().filter(animation => ['opacity', 'transform'].includes(animation.transitionProperty));
        transitions.forEach(animation => animation.pause());
        const frames = [0, 4, 8, 16, 90, 180].map(ms => {
          transitions.forEach(animation => { animation.currentTime = ms; });
          const rect = label.getBoundingClientRect();
          const core = document.querySelector('[data-map-id="youtube"] .map-node__glyph').getBoundingClientRect();
          const x = core.x + core.width / 2, y = core.y + core.height / 2;
          return { opacity: Number(getComputedStyle(label).opacity), left: rect.left,
            clearance: Math.hypot(x - Math.max(rect.left, Math.min(rect.right, x)),
              y - Math.max(rect.top, Math.min(rect.bottom, y))) - core.width / 2 };
        });
        window.musicHoverMotion = { properties: transitions.map(animation => animation.transitionProperty), frames };
        transitions.forEach(animation => { animation.currentTime = 0; animation.play(); });
      }, { once: true });
    });
    for (const action of ['hover', 'focus']) {
      await page.locator('[data-map-id="music"]')[action]();
      if (action === 'hover') {
        const motion = await page.evaluate(() => window.musicHoverMotion);
        assert.ok(motion.properties.includes('opacity') && motion.properties.includes('transform'), 'The ordinary label entrance remains animated');
        assert.equal(motion.frames[0].opacity, 0);
        assert.equal(motion.frames.at(-1).opacity, 1);
        assert.ok(Math.abs(motion.frames.at(-1).left - motion.frames[0].left) <= 4.01, 'A side change happens before the short 4px entrance');
        assert.ok(motion.frames.every(frame => frame.clearance >= 0), 'Every sampled part of the actual entrance clears YouTube');
      }
      await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('[data-map-label-id="music"]')).opacity) === 1);
      const clear = await page.evaluate(() => {
        const label = document.querySelector('[data-map-label-id="music"]').getBoundingClientRect();
        const core = document.querySelector('[data-map-id="youtube"] .map-node__glyph').getBoundingClientRect();
        const x = core.x + core.width / 2, y = core.y + core.height / 2;
        return Math.hypot(x - Math.max(label.left, Math.min(label.right, x)),
          y - Math.max(label.top, Math.min(label.bottom, y))) >= core.width / 2
          && label.left >= 0 && label.right <= innerWidth;
      });
      assert.ok(clear, `${action}: the music label clears the visible YouTube sphere and the viewport`);
    }
    await page.screenshot({ path: `${directory}/${engine}-music-label-clearance.png` });
    await page.close();
  }
  for (const [width, height] of [[1440, 900], [1024, 768], [720, 450]]) for (const theme of ["light", "dark"]) {
    const page = await browser.newPage({ viewport: { width, height }, colorScheme: theme, reducedMotion: "reduce" });
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(origin + '/?scene=map');
    await declineAnalyticsNotice(page);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => document.querySelector(".whoop-level"));
    await page.waitForFunction(() => !document.querySelector("[data-map-links][data-layout-pending]"));
    const initial = (await page.evaluate(inspect)).author;
    if (width <= 900) {
      // Short screens start with fewer points. Use the same controls as a
      // visitor to reach every project before checking hover and focus.
      const site = page.locator('[data-map-id="a-house-site"]');
      assert.equal(await site.isVisible(), false, "The compact map initially omits secondary projects");
      await page.locator("[data-mobile-composition]").click();
      await page.locator('[data-map-filter="all"]').click();
      await page.locator("[data-mobile-composition-close]").click();
      await page.waitForURL(url => url.searchParams.get("filter") === "all");
      await site.waitFor({ state: "visible" });
    }
    await page.keyboard.press('Tab');
    const reels = mapItems.filter(item => item.previewVideo);
    for (const [index, item] of reels.entries()) {
      const target = page.locator(`[data-map-id="${item.id}"]`);
      if (width <= 900 && item.parent === 'private-practice') {
        assert.equal(await target.getAttribute('inert'), '', 'Touch satellites are decorative; the picker owns selection.');
        assert.equal(await page.locator(`[data-picker-project="${item.id}"]`).count(), 1,
          'Every decorative satellite has its project in the touch picker.');
        continue;
      }
      if (item.parent === "private-practice" && reels[index - 1]?.parent !== "private-practice") {
        // Leave the reel before testing the separate orbit controls. The
        // frames now intentionally intercept the pointer above these points.
        await page.mouse.move(0, 0);
        await page.keyboard.press("Escape");
        await page.waitForFunction(() => !document.querySelector("[data-map-preview]").classList.contains("is-visible"));
      }
      if (index % 2) {
        await target.focus();
        assert.equal(await target.evaluate(element => element.matches(':focus-visible')), true, 'The keyboard branch uses visible keyboard focus.');
      } else {
        const coveredByReel = await target.evaluate(element => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return Boolean(document.elementFromPoint(x + width / 2, y + height / 2)?.closest(".map-hover-preview.is-visible"));
        });
        if (coveredByReel) {
          // A person closes the foreground reel before reaching a covered
          // point. Do that before Playwright has a chance to scroll the map.
          await page.mouse.move(0, 0);
          await page.keyboard.press("Escape");
          await page.waitForFunction(() => !document.querySelector("[data-map-preview]").classList.contains("is-visible"));
        }
        await target.hover();
      }
      if (width <= 900) {
        await page.evaluate(() => new Promise(requestAnimationFrame));
        const result = await page.evaluate(inspect);
        assert.equal(result.previewVisible, false, "Compact navigation opens media on selection, not hover.");
        assert.ok(result.authorVisible, "Compact hover/focus retains the author card.");
        assert.deepEqual(result.author, initial);
        continue;
      }
      if (item.parent === 'private-practice') {
        await page.waitForFunction(label => {
          const title = document.querySelector('.project-orbit-tooltip');
          return !title.hidden && title.textContent === label;
        }, item.label);
        const result = await page.evaluate(inspect);
        assert.equal(result.previewVisible, false, 'Orbit satellites show their title without a video preview.');
        assert.ok(result.authorVisible);
        assert.deepEqual(result.author, initial);
        continue;
      }
      await page.waitForFunction(id => {
        const preview = document.querySelector(".map-hover-preview");
        return preview.classList.contains("is-visible") && preview.querySelector("video").dataset.previewId === id;
      }, item.id);
      const result = await page.evaluate(inspect);
      results.push({ width, theme, id: item.id, ...result });
      assert.ok(result.authorVisible, `${item.id}: hover/focus must retain the author card.`);
      assert.deepEqual(result.author, initial, `${item.id}: hover/focus must not move the author card.`);
      assert.deepEqual(result.collisions, [], `${width} ${item.id}: reel frames must clear persistent consoles.`);
      assert.deepEqual(result.outside, [], `${width} ${item.id}: preview must fit the viewport.`);
      if (item.id === "doronin") {
        // Layout is independent of whether the native decoder has reached canplay.
        // Native media playback is covered by check-reel-preview.mjs.
        await page.screenshot({ path: `${directory}/${engine}-${width}-${theme}.png` });
      }
    }
    await page.mouse.move(0, 0);
    const settingsTrigger = width <= 900 ? ".whoop-compact-trigger" : ".whoop-foot button";
    await page.locator(settingsTrigger).focus();
    await page.waitForFunction(() => !document.querySelector(".map-hover-preview").classList.contains("is-visible"));
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.activeElement === document.querySelector("[data-whoop-toggle]"));
    await page.keyboard.press("Escape");
    await page.waitForFunction(selector => document.activeElement === document.querySelector(selector), settingsTrigger);
    console.log(`PASS ${engine} ${width} ${theme}: ${mapItems.filter(item => item.previewVideo).length} hover/focus targets, persistent card, clear consoles, settings.`);
    await page.close();
  }
  // A narrow map pane still has desktop pointer/keyboard interaction.
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(origin);
    await declineAnalyticsNotice(page);
    await page.goto(origin + '/?story=1');
    await page.locator('#story-pane[data-ready="true"]').waitFor();
    const feedback = async selector => {
      const target = page.locator(selector);
      await page.mouse.move(0, 0);
      await page.evaluate(() => document.activeElement?.blur());
      const color = await target.evaluate(element => getComputedStyle(element).color);
      const box = await target.boundingBox();
      await target.hover();
      await page.waitForFunction(({ selector, color }) => getComputedStyle(document.querySelector(selector)).color !== color, { selector, color });
      assert.deepEqual(await target.boundingBox(), box, selector + ': hover must not move the control');
      assert.equal(await target.evaluate(element => getComputedStyle(element).cursor), 'pointer');
      await page.mouse.move(0, 0);
      await page.keyboard.press('Tab');
      await target.focus();
      assert.equal(await target.evaluate(element => element.matches(':focus-visible')), true);
    };
    await feedback('[data-constellation-nav-toggle]');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('[data-constellation-nav-toggle]').getAttribute('aria-expanded'), 'true');
    await page.keyboard.press('Escape');
    await page.locator('[data-focused-map-open]').click();
    await feedback('[data-focused-return]');
    await page.keyboard.press('Enter');
    assert.ok(await page.locator('[data-focused-map-open]').isVisible(), 'Return restores the compact map');
    assert.ok(await page.locator('#story-pane').isVisible(), 'Map controls retain the paired story');
    await page.locator('.map-node[data-map-id="private-practice"]').click();
    await page.locator('.project-orbit-picker').waitFor();
    assert.deepEqual((await page.evaluate(readMaterialAuditExpression)).failures, [], 'The paired picker retains the common glass material');
    const pickerHeader = await page.locator('.point-preview__head').boundingBox();
    const list = page.locator('.project-orbit-picker');
    await list.evaluate(element => element.scrollTop = 64);
    const glass = await page.evaluate(() => {
      const header = document.querySelector('.project-picker-glass--header');
      const title = document.querySelector('.point-preview__head');
      const body = document.querySelector('.project-picker-glass');
      const list = document.querySelector('.project-orbit-picker');
      return { expected: getComputedStyle(document.documentElement).getPropertyValue('--material-01-backdrop').trim(),
        header: getComputedStyle(header).backdropFilter || getComputedStyle(header).webkitBackdropFilter,
        body: getComputedStyle(body).backgroundColor, headerFill: getComputedStyle(header).backgroundColor,
        listTop: list.getBoundingClientRect().top, headerBottom: title.getBoundingClientRect().bottom };
    });
    assert.equal(glass.header, glass.expected, 'The pinned header must soften the scrolling projects with shared glass');
    assert.equal(glass.headerFill, glass.body, 'Header and body use the same material');
    assert.ok(glass.listTop < glass.headerBottom, 'Projects scroll beneath the glass, not into a hard crop below it');
    assert.deepEqual(await page.locator('.point-preview__head').boundingBox(), pickerHeader, 'Scrolling keeps the glass header fixed');
    assert.ok((await readRenderedFrameCorners(page, '.point-preview')).every(delta => delta < 12), 'Shared glass stays within rounded corners');
    await page.screenshot({ path: `${directory}/${engine}-picker-glass.png` });
    await page.setViewportSize({ width: 320, height: 568 });
    await page.evaluate(() => document.documentElement.style.fontSize = '200%');
    await page.waitForFunction(() => document.querySelector('.point-preview').inert);
    assert.equal(await page.locator('.point-preview').isVisible(), false, 'The folded map cannot cover its author/menu with a preview');
    await page.locator('#story-pane [data-close-story]').click();
    await page.locator('[data-picker-project="krainiuk"]').click();
    await page.locator('[data-map-inspector].is-open[data-selected-map-id="krainiuk"] [data-close-inspector]').click();
    await page.waitForFunction(() => document.activeElement?.dataset.pickerProject === 'krainiuk');
    assert.ok(await page.locator('.project-orbit-picker').isVisible(), 'Unfolding restores the working picker, including its last project');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.close();
    console.log(`PASS ${engine}: paired compact map retains pointer feedback, keyboard activation and return.`);
  }
  for (const [width, height] of [[1440, 900], [1024, 768], [720, 450]]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "no-preference" });
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(origin + '/?scene=map');
    await declineAnalyticsNotice(page);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => !document.querySelector("[data-map-links][data-layout-pending]"));
    await page.locator('[data-map-id="narkomfin"]').hover();
    for (let frame = 0; frame < 24; frame++) {
      await page.evaluate(() => new Promise(requestAnimationFrame));
      const result = await page.evaluate(inspect);
      if (width <= 900) assert.equal(result.previewVisible, false, "Compact hover does not start a preview.");
      assert.ok(result.authorVisible, "The author card must stay visible during preview entrance.");
      assert.deepEqual(result.collisions, [], `${width}: the entrance must stay within the reserved space.`);
    }
    await page.screenshot({ path: `${directory}/${engine}-${width}-motion.png` });
    await page.close();
    console.log(`PASS ${engine} ${width}: 24 entrance frames keep the author visible and the consoles clear.`);
  }
  assert.deepEqual(errors, []);
} finally {
  writeFileSync(`${directory}/${engine}-results.json`, JSON.stringify({ results, errors }, null, 2));
  await browser.close(); server.closeAllConnections(); await new Promise(done => server.close(done));
}
