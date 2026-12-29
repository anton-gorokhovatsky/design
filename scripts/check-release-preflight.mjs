import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { chromium, devices, webkit } from "playwright";
import { checkHoverReel } from "./hover-reel-contract.mjs";
import { reelSpecs } from "./reel-specs.mjs";

const require = createRequire(import.meta.url);
const { startStaticServer } = require("./browser-contracts.cjs");
async function checkPublishedMap(engine, url) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const loadErrors = new Set();
    page.on("pageerror", error => loadErrors.add(error.message));
    const response = await page.goto(url.href, { waitUntil: "domcontentloaded", timeout: 15000 });
    assert.ok(response?.ok(), `Published map returned HTTP ${response?.status()}`);
    try {
      await page.locator('html[data-map-controls-ready] [data-map-id="garage"]').waitFor({
        state: "visible", timeout: 7000,
      });
    } catch (error) {
      const details = loadErrors.size ? [...loadErrors].join(" | ") : error.message;
      throw new Error(`${engine.name()} did not initialize the published map. ${details}`, { cause: error });
    }
    console.log(`PASS ${engine.name()} published map`);
  } finally { await browser.close(); }
}

const argument = process.argv[2] || "";
if (process.argv.length === 3 && argument.startsWith("--public-map=")) {
  const url = new URL(argument.slice("--public-map=".length));
  url.searchParams.set("scene", "map");
  const results = await Promise.allSettled([checkPublishedMap(chromium, url), checkPublishedMap(webkit, url)]);
  const failures = results.filter(result => result.status === "rejected");
  for (const { reason } of failures) console.error(reason.message);
  process.exit(Number(failures.length > 0));
}

const checks = new Set(argument.replace(/^--checks=/, "").split(","));
const supported = ["navigation", "preferences", "map-glyphs", "case-cue", "hover-reel"];
if (process.argv.length !== 3 || !argument.startsWith("--checks=") || [...checks].some(id => !supported.includes(id))) {
  throw new Error("Usage: node scripts/check-release-preflight.mjs --checks=navigation,preferences,map-glyphs,case-cue,hover-reel");
}

const { origin, server } = await startStaticServer({ projectRoot: process.cwd(), presence: false });
const visit = async (browser, options, path, check, firstVisit = false) => {
  const page = await browser.newPage(options);
  page.setDefaultTimeout(9000);
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  try {
    if (!firstVisit) await page.addInitScript(() => localStorage.setItem("anton-signal-analytics", "denied"));
    await page.goto(origin + path, { waitUntil: "domcontentloaded" });
    await check(page);
    assert.deepEqual(pageErrors, [], "The visitor path must run without application errors");
  } finally { await page.close(); }
};

// A short real visit checks navigation, the scrollable explanation, opening
// a case and the overview. Feature-specific local review still covers the
// changed screen and its actual interactions.
const visitOptions = mobile => mobile
  ? { ...devices["iPhone 13"], colorScheme: "light" }
  : { viewport: { width: 1440, height: 900 }, colorScheme: "dark" };
const checkNavigation = async (browser, mobile) => {
  await visit(browser, visitOptions(mobile), "/?point=garage-app", async page => {
    const inspector = page.locator('[data-map-inspector][data-selected-map-id="garage-app"]');
    await inspector.waitFor();
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector('[data-map-inspector]').classList.contains("is-open")
      && !new URL(location.href).searchParams.has("point"));
    await page.goto(origin + "/?story=1", { waitUntil: "domcontentloaded" });
    const pane = page.locator('#story-pane[data-ready="true"]');
    await pane.waitFor();
    await pane.evaluate(element => { element.scrollTop = 480; });
    await page.waitForFunction(() => document.querySelector("#story-pane").scrollTop >= 100);
    const close = pane.locator("[data-close-story]");
    if (mobile) await close.tap();
    else await close.click();
    await page.waitForFunction(() => !document.body.classList.contains("has-story-pane"));
    await page.goto(origin + "/#work", { waitUntil: "domcontentloaded" });
    const overview = page.locator("[data-start-observation]");
    if (mobile) await overview.tap();
    else await overview.click();
    await page.locator("[data-observation-active]").waitFor({ state: "attached" });
  });
};

const checkPreferences = async (browser, mobile) => {
  await visit(browser, visitOptions(mobile), "/", async page => {
    const activate = locator => mobile ? locator.tap() : locator.click();
    const notice = page.locator("[data-analytics-notice]");
    await notice.waitFor();
    await activate(notice.locator('[data-analytics-choice="denied"]'));
    await notice.waitFor({ state: "hidden" });
    assert.equal(await page.evaluate(() => localStorage.getItem("anton-signal-analytics")), "denied");
    if (mobile) await activate(page.locator("[data-constellation-nav-toggle]"));
    await activate(page.locator(mobile ? ".constellation-nav [data-open-settings]" : "#screen-controls-trigger"));
    const panel = page.locator("#settings-panel");
    await panel.waitFor();
    assert.equal(await panel.locator("[data-analytics-toggle]").getAttribute("aria-checked"), "false");
    const theme = mobile ? "dark" : "light";
    await activate(panel.locator(`label:has([data-theme-choice="${theme}"])`));
    await page.waitForFunction(value => document.documentElement.dataset.theme === value, theme);
    await activate(panel.locator("[data-close-settings]"));
    await page.waitForFunction(() => !document.body.classList.contains("has-settings-panel"));
  }, true);
};

const checkGlyphs = async browser => {
  for (const [width, height, colorScheme] of [[320, 568, "dark"], [390, 844, "light"]]) {
    const options = { ...devices["iPhone 13"], viewport: { width, height }, colorScheme };
    await visit(browser, options, "/?scene=map&filter=all", async page => {
      await page.locator("[data-spatial-search]").tap();
      await page.locator("[data-command-input]").waitFor({ state: "visible" });
      await page.keyboard.press("Escape");
      const opaque = await page.locator(".map-node--project .map-node__glyph").evaluateAll(glyphs => glyphs
        .filter(glyph => getComputedStyle(glyph).backgroundColor !== "rgba(0, 0, 0, 0)")
        .map(glyph => glyph.closest("[data-map-id]").dataset.mapId));
      assert.deepEqual(opaque, [], `Search dismissal keeps markers transparent at ${width}px, ${colorScheme}`);
      await page.locator('[data-map-id="garage"]').tap();
      const peer = page.locator('[data-map-id="narkomfin"][data-relation-peer] .map-node__glyph');
      await peer.waitFor({ state: "attached" });
      await peer.evaluate(glyph => Promise.all(glyph.getAnimations().map(animation => animation.finished.catch(() => {}))));
      assert.equal(await peer.evaluate(glyph => getComputedStyle(glyph).backgroundColor), "rgba(0, 0, 0, 0)",
        "The linked endpoint keeps its transparent centre while the link is highlighted");
    });
  }
};

const checkCue = async (browser, options) => {
  await visit(browser, options, "/?point=ks-fish", async page => {
    await page.waitForFunction(() => document.querySelector("[data-map-inspector]").getAttribute("role") === "dialog");
    await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
    const violations = await page.evaluate(async () => (await window.axe.run(".case-scroll", {
      runOnly: ["button-name"],
    })).violations.flatMap(rule => rule.nodes.map(node => node.target)));
    assert.deepEqual(violations, [], "Cases with no video cue must not expose an unnamed button");
    assert.equal(await page.locator("[data-case-media-cue]").count(), 0);
  });
  await visit(browser, options, "/?point=narkomfin", async page => {
    const cue = page.getByRole("button", { name: "Показать вечернее состояние" });
    await cue.scrollIntoViewIfNeeded();
    const before = await page.locator(".case-scroll").evaluate(region => region.scrollTop);
    await cue.press("Enter");
    const evening = reelSpecs.find(spec => spec.itemId === "narkomfin").mobile;
    await page.waitForFunction(time => {
      const video = document.querySelector(".case-media video");
      return video?.paused && video.readyState >= 2 && !video.seeking && Math.abs(video.currentTime - time) < .1
        && video.currentSrc.includes("/reel-mobile/narkomfin.mp4");
    }, evening.cueAt);
    await page.getByRole("button", { name: "Вернуться к описанию" }).press("Enter");
    assert.equal(await cue.evaluate(button => button === document.activeElement), true);
    assert.ok(Math.abs(await page.locator(".case-scroll").evaluate(region => region.scrollTop) - before) < 2);
  });
};

async function runBrowser(engine) {
  const tasks = [];
  if (checks.has("navigation")) tasks.push(["navigation", browser => checkNavigation(browser, engine === webkit)]);
  if (checks.has("preferences")) tasks.push(["preferences", browser => checkPreferences(browser, engine === webkit)]);
  if (checks.has("hover-reel")) {
    tasks.push(["hover-reel", browser => checkHoverReel(browser, origin)]);
    if (engine === chromium) {
      tasks.push(["hover-reel under load", browser => checkHoverReel(browser, origin, {
        id: "garage-courses", interactions: false, cpuThrottle: 3,
      })]);
    }
  }
  if (checks.has("case-cue")) tasks.push(["case-cue", browser => checkCue(browser, { ...devices["iPhone 13"], colorScheme: "light" })]);
  if (checks.has("map-glyphs") && engine === webkit) tasks.push(["map-glyphs", checkGlyphs]);
  if (!tasks.length) return [];
  const browser = await engine.launch();
  const failures = [];
  try {
    for (const [name, run] of tasks) {
      try {
        await run(browser);
        console.log(`PASS ${engine.name()} preflight ${name}`);
      } catch (error) {
        failures.push(new Error(`${engine.name()} preflight ${name}: ${error.message}`, { cause: error }));
      }
    }
  } finally { await browser.close(); }
  return failures;
}

try {
  const results = await Promise.allSettled([runBrowser(chromium), runBrowser(webkit)]);
  const failures = results.flatMap(result => result.status === "fulfilled" ? result.value : [result.reason]);
  if (failures.length) {
    for (const failure of failures) console.error(failure);
    process.exitCode = 1;
  }
} finally {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
