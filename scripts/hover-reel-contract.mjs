import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mapItems } from "../js/map-data.js";

const { declineAnalyticsNotice } = createRequire(import.meta.url)("./browser-contracts.cjs");

export async function checkHoverReel(browser, origin, { id = "collection", screenshot, interactions = true, cpuThrottle } = {}) {
  const view = mapItems.find(item => item.id === id)?.parent === "private-practice" ? "&view=time" : "";
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  page.setDefaultTimeout(9000);
  try {
    if (cpuThrottle) {
      const session = await page.context().newCDPSession(page);
      await session.send("Emulation.setCPUThrottlingRate", { rate: cpuThrottle });
    }
    await page.goto(origin + "/?scene=map" + view, { waitUntil: "domcontentloaded" });
    await declineAnalyticsNotice(page);
    await page.waitForFunction(() => document.documentElement.dataset.mapControlsReady
      && !document.querySelector('[data-map-links][data-layout-pending]'));
    const preview = page.locator("[data-map-preview]");
    const point = page.locator(`[data-map-id="${id}"]`);
    await point.hover();
    await page.waitForFunction(pointId => {
      const reel = document.querySelector("[data-map-preview].is-visible.is-mosaic-ready");
      const video = reel?.querySelector("[data-map-preview-video]");
      return video?.dataset.previewId === pointId && video.currentTime > .1 && video.currentTime < 1
        && !video.seeking && !video.paused && reel.getAnimations().length === 0;
    }, id);

    const layer = await preview.evaluate(reel => {
      const frames = [...reel.querySelectorAll(".map-hover-preview__mosaic-main,.map-hover-preview__mosaic-slot")]
        .map(frame => frame.getBoundingClientRect());
      const contacts = [...document.querySelectorAll(".project-satellite .map-node__glyph")].flatMap(glyph => {
        if (getComputedStyle(glyph).visibility !== "visible") return [];
        const { x, y, width, height } = glyph.getBoundingClientRect();
        const point = [x + width / 2, y + height / 2];
        return frames.some(rect => point[0] > rect.left + 18 && point[0] < rect.right - 18
          && point[1] > rect.top + 18 && point[1] < rect.bottom - 18) ? [point] : [];
      });
      return { overlaps: contacts.length, failures: contacts.filter(([x, y]) =>
        !reel.contains(document.elementFromPoint(x, y))) };
    });
    if (id === "collection") assert.ok(layer.overlaps > 0, "The collection preview crosses at least one visible satellite");
    assert.deepEqual(layer.failures, [], "Painted reel frames receive the pointer above satellites");
    const catchesGap = await preview.evaluate(reel => {
      const area = reel.querySelector(".map-hover-preview__media").getBoundingClientRect();
      const main = reel.querySelector(".map-hover-preview__mosaic-main").getBoundingClientRect();
      return reel.contains(document.elementFromPoint(area.x + area.width / 2, (area.top + main.top) / 2));
    });
    assert.equal(catchesGap, false, "The gap above the main frame leaves map targets and the background available.");
    const start = await preview.evaluate(reel => {
      const video = reel.querySelector("[data-map-preview-video]");
      reel.dataset.testReelSeeks = "0";
      video.addEventListener("seeking", () => { reel.dataset.testReelSeeks = String(+reel.dataset.testReelSeeks + 1); });
      return video.currentTime;
    });

    for (const [part, offset] of [["mosaic-main", .5], ["mosaic-slot--context", .2], ["mosaic-slot--detail", .8]]) {
      const box = await preview.locator(".map-hover-preview__" + part).boundingBox();
      assert.ok(box);
      await page.mouse.move(box.x + box.width * offset, box.y + box.height * offset, { steps: 8 });
      const state = await preview.evaluate(reel => {
        const video = reel.querySelector("[data-map-preview-video]");
        return { visible: reel.classList.contains("is-visible"), id: video.dataset.previewId, paused: video.paused };
      });
      assert.deepEqual(state, { visible: true, id, paused: false }, `${id}: playing at ${part}`);
    }
    await page.waitForFunction(({ pointId, time }) => {
      const video = document.querySelector("[data-map-preview].is-visible [data-map-preview-video]");
      return video?.dataset.previewId === pointId && !video.paused && video.currentTime > time;
    }, { pointId: id, time: start });
    assert.equal(await preview.getAttribute("data-test-reel-seeks"), "0", "Crossing the reel does not restart playback");
    if (screenshot) await page.screenshot({ path: screenshot });

    if (interactions) {
      // The detail frame is under the pointer. The main player should move
      // into the case without a second video, pause or rewind.
      const player = await preview.locator("[data-map-preview-video]").elementHandle();
      const before = await player.evaluate(video => {
        video.dataset.interrupted = "";
        for (const type of ["pause", "emptied", "seeking"]) {
          video.addEventListener(type, () => { video.dataset.interrupted = type; }, { once: true });
        }
        return video.currentTime;
      });
      await page.mouse.down();
      await page.mouse.up();
      await page.waitForFunction(({ video, time, id }) =>
        video.closest(".case-media") && !video.paused && video.currentTime > time
        && video.closest("[data-map-inspector]")?.dataset.selectedMapId === id,
      { video: player, time: before, id });
      // The insertBefore fallback must also keep the live preview playing.
      await player.evaluate(async video => {
        await Promise.all(video.parentElement.getAnimations().map(animation => animation.finished));
      });
      assert.equal(await player.getAttribute("data-interrupted"), "", "Opening the case does not pause, reload or seek the reel");
      await page.mouse.move(0, 0);
      await page.keyboard.press("Escape");
      await page.waitForFunction(video => video.closest("[data-map-preview]") && video.paused, player);
      await player.dispose();
      const next = page.locator('[data-map-id="narkomfin"]');
      await next.hover();
      await page.waitForFunction(() => document.querySelector("[data-map-preview].is-visible [data-map-preview-video]")?.dataset.previewId === "narkomfin");
    }
    await page.mouse.move(0, 0);
    await page.waitForFunction(() => !document.querySelector("[data-map-preview]").classList.contains("is-visible")
      && [...document.querySelectorAll("[data-map-preview] video")].every(video => video.paused));

    if (interactions) {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await point.hover();
      await page.waitForFunction(pointId => document.querySelector("[data-map-preview].is-visible [data-map-preview-video]")?.dataset.previewId === pointId, id);
      assert.equal(await preview.locator("[data-map-preview-video]").evaluate(video => video.paused), true);
      await point.click();
      await page.waitForFunction(pointId => document.querySelector("[data-map-inspector]")?.dataset.selectedMapId === pointId
        && Boolean(document.querySelector(".case-media [data-map-preview-video]")), id);
      assert.equal(await page.locator(".case-media [data-map-preview-video]").count(), 1);
    }
    return layer;
  } finally {
    await page.close();
  }
}
