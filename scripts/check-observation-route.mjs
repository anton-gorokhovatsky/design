import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { chromium, webkit } from "playwright";

const { startStaticServer } = createRequire(import.meta.url)("./browser-contracts.cjs");
const engine = process.argv[2] || "chromium";
const directory = process.env.PORTFOLIO_UI_ARTIFACT_DIR || ".qa-artifacts/observation-direct";
mkdirSync(directory, { recursive: true });
const { server, origin } = await startStaticServer({ projectRoot: process.cwd() });
const browser = await ({ chromium, webkit })[engine].launch({ headless: true });
const errors = [];
const startOverview = async page => {
  if (!await page.locator('[data-content-panel]').evaluate(panel => panel.classList.contains('is-open') && panel.dataset.view === 'work')) {
    await page.locator('.skip-link--secondary').focus();
    await page.keyboard.press('Enter');
  }
  await page.waitForFunction(() => document.querySelector('[data-content-panel].is-open[data-view="work"]'));
  await page.locator('[data-start-observation]').click();
};
const progress = page => page.locator("[data-observation-progress]").innerText();
const waitForWorkReturn = async page => {
  // Closing a route traverses history. Wait for popstate to restore the entry.
  await page.locator('[data-content-panel].is-open[data-view="work"]').waitFor({ timeout: 5000 });
  assert.equal(new URL(page.url()).hash, "#work");
  assert.equal(await page.locator("[data-signal-field]").getAttribute("data-observation-active"), null);
};
const capture = async (page, name) => {
  await page.locator("[data-observation-showcase].is-visible img[src], [data-observation-preview]:not([hidden]) img").evaluateAll(
    images => Promise.all(images.map(image => image.decode())),
  );
  return page.screenshot({ path: join(directory, `${engine}-${name}.png`), animations: "disabled" });
};
const waitForAuthor = async (page, foreground) => {
  await page.waitForFunction(foreground => {
    const author = document.querySelector(".site-header");
    const card = getComputedStyle(author);
    const glow = getComputedStyle(document.querySelector(".whoop-field"));
    return author.inert === !foreground && [card, glow].every(style => (
      style.visibility === "visible" && (foreground
        ? Number(style.opacity) > .99
        : Number(style.opacity) <= .16 && style.filter === "blur(3px)" && style.pointerEvents === "none")
    ));
  }, foreground);
};

try {
  for (const theme of ["light", "dark"]) {
    for (const [name, width, height, scale] of [
      ["desktop", 1440, 900, 1], ["tablet", 1024, 768, 1],
      ["mobile", 390, 844, 1], ["compact", 320, 568, 1], ["reflow", 720, 700, 2],
    ]) {
      const page = await browser.newPage({ viewport: { width, height }, colorScheme: theme, reducedMotion: "no-preference" });
      page.on("pageerror", error => errors.push(error.message));
      const requests = [];
      page.on("request", request => requests.push(request.url()));
      await page.goto(origin);
      await page.evaluate(scale => { document.documentElement.style.fontSize = `${scale * 16}px`; }, scale);
      await waitForAuthor(page, true);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForFunction(() => document.querySelector('[data-whoop-recovery]').textContent.includes('77'));
      const authorBefore = await page.locator(".site-header").boundingBox();
      await startOverview(page);
      if (width > 900) await page.locator("[data-observation-pause]").click();
      assert.equal(await page.locator("[data-observation-pause]").getAttribute("data-paused"), "true");
      await page.evaluate(() => document.fonts.ready);
      await waitForAuthor(page, false);
      if (width > 900) assert.deepEqual(await page.locator(".site-header").boundingBox(), authorBefore);
      assert.equal(await progress(page), "1 / 9");
      assert.equal(await page.locator("[data-observation-next]").getAttribute("aria-label"), "Следующий шаг");
      assert.equal(await page.locator("[data-observation-title-card]").count(), 0);
      await page.locator(width > 900 ? "[data-observation-showcase]" : "[data-observation-preview]").waitFor({ state: "visible", timeout: 5000 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await capture(page, `start-${name}-${theme}`);
      if (width === 1440) await page.locator("[data-map-inspector]").screenshot({ path: join(directory, `${engine}-readout-${theme}.png`) });
      // Every project uses the same spatial presentation and reachable controls.
      for (let step = 2; step <= 9; step++) {
        await page.locator("[data-observation-next]").click();
        assert.equal(await progress(page), `${step} / 9`);
        await waitForAuthor(page, false);
        const controls = await page.locator("[data-observation-controls]").boundingBox();
        assert.ok(controls.x >= 0 && controls.x + controls.width <= width + 1, "Route controls fit the viewport.");
        assert.ok(controls.y >= 0 && controls.y + controls.height <= height + 1, "Route controls remain outside the scrolling text.");
        if (step === 9) {
          const title = await page.locator("[data-map-title]").textContent();
          assert.equal(title.replace(/\s+/g, " "), "Сейчас работаю в A–House");
          assert.equal(await page.locator("[data-signal-field]").getAttribute("data-selected-id"), "a-house");
          const contact = page.getByRole("link", { name: "Связаться", exact: true }).filter({ visible: true });
          assert.equal(await contact.getAttribute("href"), "#contact");
          const position = await contact.evaluate(link => {
            const text = document.querySelector("[data-map-description]");
            return link.closest("[data-observation-controls]") !== null
              && Boolean(text.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING);
          });
          assert.equal(position, true, "The contact stays below the story and outside its scrollable text.");
          const action = await contact.boundingBox();
          assert.ok(action && action.y >= 0 && action.y + action.height <= height + 1);
          if (name === "mobile" || name === "compact") {
            await page.waitForFunction(() => {
              const star = document.querySelector('.map-node[data-map-id="a-house"] .map-node__glyph').getBoundingClientRect();
              const inspector = document.querySelector("[data-map-inspector]").getBoundingClientRect();
              return star.top >= 0 && star.bottom + 4 <= inspector.top;
            });
          }
        }
        if ([2, 3, 4, 7, 8, 9].includes(step)) {
          assert.ok(await page.locator("[data-map-inspector]").isVisible());
          assert.equal(await page.locator("[data-observation-title-card]").count(), 0);
          if (name === "desktop" || name === "mobile") await capture(page, `step-${step}-${name}-${theme}`);
        }
      }
      assert.equal(requests.filter(url => url.includes("/observation/")).length, 0);
      await page.keyboard.press("Escape");
      await waitForWorkReturn(page);
      await page.locator("[data-close-panel]").click();
      await waitForAuthor(page, true);
      if (width > 900) assert.deepEqual(await page.locator(".site-header").boundingBox(), authorBefore);
      assert.equal(await page.locator("[data-signal-field]").getAttribute("data-observation-active"), null);
      if (name === "desktop" || name === "mobile") await capture(page, `returned-${name}-${theme}`);
      await page.close();
    }
  }

  // The map entry must survive a round trip through project details. A delayed
  // or failed video must leave the new project's poster, never the old frame.
  const mapReader = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  mapReader.on("pageerror", error => errors.push(error.message));
  await mapReader.goto(`${origin}/?scene=map`);
  // Open the same overview twice, first from search, then from the map.
  // Each exit must restore the control used on that particular visit.
  const search = mapReader.locator('[data-command-input]');
  await search.fill('обзор');
  await mapReader.locator('[data-result-id="observation"]').click();
  await mapReader.locator('[data-observation-steps]').waitFor();
  await mapReader.keyboard.press('Escape');
  await mapReader.waitForFunction(() => document.activeElement.matches('[data-command-input]'));
  assert.equal(await search.inputValue(), 'обзор');
  await mapReader.keyboard.press('Escape');
  await mapReader.locator('[data-start-map-observation]').focus();
  await mapReader.keyboard.press('Enter');
  await mapReader.locator('[data-observation-steps]').selectOption('2');
  await mapReader.locator('[data-observation-pause]').click();
  await mapReader.waitForFunction(() => document.querySelector('.observation-video')?.readyState >= 2);
  let blockedVideo;
  await mapReader.route('**/assets/reels/shirokostup.mp4*', route => { blockedVideo = route; });
  await mapReader.locator('[data-observation-steps]').selectOption('4');
  await mapReader.locator('[data-observation-pause]').click();
  await mapReader.waitForFunction(() => document.querySelector('.observation-showcase__plane.is-active img')?.naturalWidth > 0);
  assert.equal(await mapReader.locator('.observation-video').isVisible(), false, 'A previous video frame is hidden until the selected video is ready.');
  assert.equal(await mapReader.locator('.observation-showcase__plane.is-active').getAttribute('data-observation-showcase-id'), 'shirokostup');
  if (blockedVideo) await blockedVideo.abort();
  await mapReader.unrouteAll({ behavior: 'ignoreErrors' });
  await mapReader.locator('[data-observation-steps]').selectOption('2');
  await mapReader.locator('[data-map-link]').click();
  await mapReader.waitForFunction(() => document.body.hasAttribute('data-case-open'));
  await mapReader.locator('[data-close-inspector]').click();
  await mapReader.waitForFunction(() => !document.querySelector('[data-observation-controls]').hidden);
  assert.equal(await progress(mapReader), '3 / 9');
  await mapReader.locator('[data-observation-steps]').selectOption('8');
  await mapReader.locator(".observation-contact").click();
  await mapReader.waitForFunction(() => document.querySelector("[data-content-panel].is-open")?.dataset.view === "contact");
  assert.equal(new URL(mapReader.url()).hash, "#contact");
  assert.equal(new URL(mapReader.url()).searchParams.has("route"), false);
  await mapReader.goBack();
  await mapReader.waitForFunction(() => document.querySelector("[data-observation-progress]").textContent === "9 / 9"
    && !document.querySelector("[data-observation-controls]").hidden);
  assert.equal(await mapReader.locator('[data-observation-next]').getAttribute('aria-label'), 'К карте');
  await mapReader.locator('[data-observation-next]').click();
  await mapReader.waitForFunction(() => document.activeElement.matches('[data-start-map-observation]'));
  assert.equal(new URL(mapReader.url()).searchParams.has('route'), false);
  await mapReader.close();

  const durations = [20000, 20000, 22000, 24000, 18000, 18000, 32000, 26000];
  assert.equal(durations.reduce((sum, duration) => sum + duration, 0), 180000);
  const page = await browser.newPage();
  page.on("pageerror", error => errors.push(error.message));
  await page.clock.install();
  await page.goto(origin);
  await startOverview(page);
  await page.clock.fastForward(1000);
  await page.locator("[data-observation-pause]").click();
  await page.clock.fastForward(5000);
  assert.equal(await progress(page), "1 / 9");
  await page.locator("[data-observation-pause]").click();
  await page.clock.fastForward(durations[0] - 1000);
  assert.equal(await progress(page), "2 / 9");
  for (let step = 3; step <= 9; step++) {
    await page.clock.fastForward(durations[step - 2]);
    assert.equal(await progress(page), `${step} / 9`);
  }
  assert.equal(await page.locator("[data-observation-pause]").isVisible(), false);
  await page.keyboard.press("ArrowRight");
  assert.equal(await progress(page), "9 / 9", "The final slide closes only with an explicit exit.");
  await page.locator("[data-observation-next]").click();
  await waitForWorkReturn(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await startOverview(page);
  assert.equal(await page.locator("[data-observation-pause]").getAttribute("aria-label"), "Продолжить обзор");
  await page.clock.fastForward(20000);
  assert.equal(await progress(page), "1 / 9");
  await page.keyboard.press("Escape");
  await waitForWorkReturn(page);
  await page.close();
  const reader = await browser.newPage({ viewport: { width: 320, height: 568 } });
  reader.on("pageerror", error => errors.push(error.message));
  await reader.goto(origin);
  await startOverview(reader);
  assert.equal(await reader.locator("[data-observation-pause]").getAttribute("data-paused"), "true", "Mobile starts at the reader's pace.");
  await reader.locator("[data-observation-steps]").selectOption("6");
  assert.equal(await progress(reader), "7 / 9");
  await reader.locator("[data-observation-pause]").click();
  await reader.locator("[data-observation-next]").click();
  assert.equal(await reader.locator("[data-observation-pause]").getAttribute("data-paused"), "true", "Manual next stops autoplay, just like previous.");
  await reader.locator("[data-observation-pause]").click();
  await reader.locator(".case-scroll").hover();
  await reader.mouse.wheel(0, 150);
  assert.equal(await reader.locator("[data-observation-pause]").getAttribute("data-paused"), "true", "Scrolling to read pauses the route.");
  await reader.locator("[data-observation-steps]").selectOption("6");
  const sourceDocument = await reader.evaluateHandle(() => document);
  await reader.locator("[data-map-link]").click();
  await reader.waitForFunction(() => document.body.hasAttribute("data-case-open"));
  assert.equal(await sourceDocument.evaluate(node => node === document), true, "Details open without reloading the route.");
  await reader.locator("[data-close-inspector]").click();
  await reader.waitForFunction(() => document.querySelector("[data-observation-progress]").textContent === "7 / 9"
    && !document.querySelector("[data-observation-controls]").hidden);
  assert.equal(await reader.locator("[data-observation-pause]").getAttribute("data-paused"), "true");
  await reader.evaluate(() => { document.documentElement.style.fontSize = "32px"; });
  await reader.locator("[data-observation-steps]").selectOption("8");
  await reader.evaluate(() => document.fonts.ready);
  const closeButton = reader.locator("[data-close-inspector]");
  const closeBox = await closeButton.boundingBox();
  assert.ok(closeBox && closeBox.x >= 0 && closeBox.x + closeBox.width <= reader.viewportSize().width,
    "The overview close button fits at 320px with 200% text.");
  await closeButton.click();
  await reader.locator('[data-content-panel].is-open[data-view="work"]').waitFor();
  await sourceDocument.dispose();
  await reader.close();
  assert.deepEqual(errors, []);
  console.log(`${engine}: route composition, 180-second timing, manual reading, named steps, detail return, Escape and reduced motion PASS`);
} finally {
  await browser.close();
  server.closeAllConnections();
  await new Promise(done => server.close(done));
}
