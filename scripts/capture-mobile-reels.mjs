// Prefer a local build. Public read-only tours must be requested explicitly.
import { chromium } from "playwright";
import { startStaticServer } from "./browser-contracts.cjs";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { pipeline } from "node:stream/promises";
import assert from "node:assert/strict";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { allReelSpecs, reelFrame, reelSourceViewport } from "./reel-specs.mjs";
import { prepareMobile, recordDesktop, recordMobile } from "./mobile-tours.mjs";

const [projectId, sourceDir] = process.argv.slice(2);
const spec = allReelSpecs.find(item => item.itemId === projectId);
const local = sourceDir !== "--public";
const pilot = ["doronin", "krainiuk"].includes(projectId);
assert.ok(sourceDir && spec?.mobile && (pilot || recordMobile[projectId]),
  "Usage: node scripts/capture-mobile-reels.mjs <project-id> <built-site-directory|--public>");
assert.ok(local || projectId.startsWith("garage-") || ["a-house-site", "collection", "narkomfin", "dusty"].includes(projectId),
  "This tour requires a local build");

const desktop = process.argv.includes("--desktop");
const tour = desktop && projectId !== "a-house-site" ? recordDesktop[projectId] : recordMobile[projectId];
assert(!desktop || tour, "Missing desktop tour");
const { width, height } = desktop ? reelSourceViewport : spec.mobile;
const scale = desktop ? 1 : 2;
const dir = path.resolve(process.env.PORTFOLIO_REEL_OUTPUT || ".reel-capture", desktop ? "final" : "mobile");
mkdirSync(dir, { recursive: true });
const ffmpeg = process.env.PORTFOLIO_FFMPEG || "ffmpeg";

// Preserve the wall-clock intervals between compositor frames even when
// the site is holding still and Chromium emits no new image.
async function encode(id, frames, start, end) {
  const count = Math.round((end - start) * 30);
  const output = path.join(dir, id + ".mp4");
  const child = spawn(ffmpeg, [
    "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", "30", "-vcodec", "mjpeg", "-i", "pipe:0",
    "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-vf",
    desktop ? `scale=${reelFrame.width}:${reelFrame.height}:flags=lanczos,setsar=1` : "setsar=1",
    ...(desktop || pilot ? ["-crf", "22", "-preset", "slow"] : ["-crf", "24", "-preset", "medium", "-maxrate", "1850k", "-bufsize", "2800k"]),
    "-threads", "4", "-movflags", "+faststart", "-metadata",
    `comment=source-fit=native-capture;source-viewport=${width}x${height};source-dar=${desktop ? "3:2;input=mouse" : width + ":" + height + ";input=touch"}`, output,
  ], {
    stdio: [ "pipe", "ignore", "inherit" ]
  });
  function* samples() {
    let j = 0;
    for (let f = 0; f < count; f++) {
      const t = start + f / 30;
      while (j + 1 < frames.length && frames[j + 1].t <= t) j++;
      yield frames[j].data;
    }
  }
  const [[status]] = await Promise.all([once(child, "close"), pipeline(samples(), child.stdin)]);
  assert.equal(status, 0);
  if (!desktop) execFileSync(ffmpeg, [ "-loglevel", "error", "-y", "-ss", String(spec.mobile.posterAt), "-i", output, "-q:v", "3", "-frames:v", "1", path.join(dir, id + ".jpg") ]);
  console.log(id, frames.length, count / 30, output);
}

async function capture(id, browser) {
  const { server, origin } = local ? await startStaticServer({
    projectRoot: path.resolve(sourceDir),
    presence: false
  }) : new URL(spec.capture.url);
  const p = await browser.newPage({
    viewport: {
      width,
      height
    },
    deviceScaleFactor: scale,
    isMobile: !desktop,
    hasTouch: !desktop,
    colorScheme: "light",
    locale: "ru-RU",
    serviceWorkers: "block"
  });
  try {
    p.setDefaultTimeout(2800);
    const session = await p.context().newCDPSession(p);
    const wait = ms => p.waitForTimeout(ms);
    const loc = selector => typeof selector === "string" ? p.locator(selector).first() : selector;
    const box = async s => {
      const b = await loc(s).boundingBox();
      assert(b && b.width > 1 && b.height > 1, String(s));
      return b;
    };
    const input = (type, x, y) => session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [ {
        x,
        y,
        id: 1,
        radiusX: 4,
        radiusY: 4
      } ]
    });
    const tap = async (s, hold = 1000) => {
      const b = Array.isArray(s) ? { x: s[0], y: s[1], width: 0, height: 0 } : await box(s);
      const x = b.x + b.width / 2, y = b.y + b.height / 2;
      assert(x > 0 && x < width && y > 0 && y < height, "outside: " + s + " " + x + " " + y);
      await input("touchStart", x, y);
      await wait(110);
      await input("touchEnd");
      await wait(hold);
    };
    const drag = async (x, y, dx, dy, ms) => {
      await input("touchStart", x, y);
      await wait(95);
      const start = performance.now();
      for (let t = 0; t < 1; ) {
        t = Math.min(1, (performance.now() - start) / ms);
        const k = (1 - Math.cos(t * Math.PI)) / 2;
        await input("touchMove", x + dx * k, y + dy * k);
        if (t < 1) await wait(10);
      }
      await wait(130);
      await input("touchEnd");
    };
    await p.route("**/*", async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (!["GET", "HEAD"].includes(request.method()) || (local && url.origin !== origin)
        || /metri[ck]|googletag|google-analytics|mc\.yandex|doubleclick|facebook|hotjar|spotify\.com|soundcloud/i.test(url.hostname)
        || /\.(?:mp3|m4a|wav|ogg|mpd|m3u8)$/i.test(url.pathname)
        || (request.resourceType() === "media" && !(local && /\.(mp4|webm)$/.test(url.pathname)))) return route.abort();
      if (!local) return route.continue();
      if (url.pathname.endsWith(".mjs")) {
        return route.fulfill({ response: await route.fetch(), contentType: "text/javascript; charset=utf-8" });
      }
      if (id === "dd-camp") url.pathname = url.pathname.replace(/^\/camp\.dustydumbbells\//, "/");
      if (url.pathname !== "/" && url.pathname.endsWith("/") && existsSync(path.join(sourceDir, url.pathname, "index.html"))) {
        url.pathname += "index.html";
      }
      return route.continue({ url: url.href });
    });
    const url = local ? origin + (id === "eleven" ? "/december-1.html" : "/") : spec.capture.url;
    await p.goto(url, { waitUntil: pilot ? "load" : "domcontentloaded", timeout: 24000 });
    if (!pilot) await wait(2700);
    const at = (target, y = 0) => p.evaluate(([target, y]) => {
      const top = typeof target === "string" ? document.querySelector(target).getBoundingClientRect().top + scrollY - y : target;
      scrollTo({top, behavior: "instant"});
    }, [target, y]);
    const scroll = (to, ms) => p.evaluate(([to, ms]) => new Promise(resolve => {
      const start = performance.now(), from = scrollY;
      function frame(t) {
        const k = Math.max(0, Math.min(1, (t - start) / ms));
        scrollTo({top: from + (to - from) * (1 - Math.cos(k * Math.PI)) / 2, behavior: "instant"});
        if (k < 1) requestAnimationFrame(frame);
        else resolve();
      }
      requestAnimationFrame(frame);
    }), [to, ms]);
    const controls = { p, q: loc, at, scroll, tap, drag, wait, desktop };
    for (const selector of spec.capture.dismissSelectors || []) {
      if (await loc(selector).isVisible()) await loc(selector)[desktop ? "click" : "tap"]();
    }
    if (id === "shirokostup" && await loc(".analytics-consent__decline").isVisible()) {
      await loc(".analytics-consent__decline").tap();
      await at(0);
      await wait(500);
    }
    await p.evaluate(() => document.fonts.ready);
    if (pilot) await wait(2230);
    // A contact indicator follows real touches on the recording only.
    if (!desktop) await p.evaluate(() => {
      const dot = document.createElement("i");
      dot.setAttribute("aria-hidden", "true");
      dot.style.cssText = "position:fixed;top:-11px;left:-11px;pointer-events:none;z-index:2147483647;width:22px;height:22px;border-radius:50%;background:#15151a63;box-shadow:0 0 0 1.5px #ffffffd0,0 1px 5px #0002;opacity:0;transition:opacity 135ms";
      document.body.append(dot);
      for (const type of [ "touchstart", "touchmove", "touchend", "touchcancel" ]) window.addEventListener(type, e => {
        const c = e.touches[0];
        if (c) dot.style.transform = "translate(" + c.clientX + "px," + c.clientY + "px)";
        dot.style.opacity = c ? "1" : "0";
      }, {
        capture: true,
        passive: true
      });
    });
    if (!pilot) {
      await prepareMobile[id]?.(controls);
      await wait(300);
    } else if (id === "krainiuk") {
      // Preselect the mountain pass card in the horizontal rail. The people
      // on the other two covers sit behind the site's own captions.
      await p.locator(".tarot-card-toggle").nth(1).evaluate(b => b.scrollIntoView({
        behavior: "instant",
        block: "center",
        inline: "center"
      }));
      await wait(450);
      await p.evaluate(() => scrollTo({
        top: 0,
        behavior: "instant"
      }));
      await wait(710);
    }
    const frames = [];
    let skipped = 0;
    session.on("Page.screencastFrame", ({ sessionId, data, metadata }) => {
      session.send("Page.screencastFrameAck", {
        sessionId
      }).catch(() => {});
      frames.push({
        data: Buffer.from(data, "base64"),
        t: metadata.timestamp - skipped
      });
    });
    await session.send("Page.startScreencast", {
      format: "jpeg",
      quality: pilot ? 96 : 93,
      maxWidth: width * scale,
      maxHeight: height * scale,
      everyNthFrame: 1
    });
    await wait(180);
    const start = Date.now() / 1000;
    // Keep the native timing within each shot. A cut skips only the setup
    // of the next shot, including navigation, image decoding and settling.
    const cut = async prepare => {
      const out = Date.now() / 1000;
      const first = frames.length;
      await prepare();
      await p.evaluate(() => document.fonts.ready);
      await wait(100);
      assert(frames.length > first, "Missing frame for the next shot");
      const last = frames.at(-1);
      frames.splice(first, frames.length - first, { data: last.data, t: out - skipped });
      skipped += Date.now() / 1000 - out;
    };
    const mark = async name => {
      console.log(id, name, (Date.now() / 1000 - start - skipped).toFixed(2), p.url().slice(origin.length));
      await p.screenshot({
        path: dir + "/" + id + "-" + name + ".png",
        scale: "css"
      });
    };
    await mark("home");
    if (tour) {
      await tour({ ...controls, mark, cut });
      await mark("end");
    } else if (id === "doronin") {
      const tee = ".item[data-id=tee] .picture", rug = ".item[data-id=rug] .picture";
      await wait(1940);
      const b = await box(tee);
      await drag(b.x + b.width * .86, b.y + b.height * .53, -64, 0, 1050);
      await wait(660);
      await mark("back");
      await tap(tee, 1180);
      await mark("angle");
      assert.equal(new URL(p.url()).searchParams.get("photo"), "5");
      await cut(async () => {
        await tap("[data-screen=sheet]", 360);
        await p.evaluate(() => Promise.all([...document.images]
          .filter(img => img.getClientRects().length && img.getBoundingClientRect().top < innerHeight)
          .map(img => img.decode())));
      });
      await wait(1280);
      await mark("sheet");
      await tap("a.back", 750);
      await tap(".theme", 1200);
      await mark("night");
      await tap(rug, 1150);
      await mark("rug");
      await tap("[data-screen=scene]", 1580);
      await mark("scene");
      await tap(".purchase .add", 1530);
      await loc("#basket[open]").waitFor();
      await mark("cart");
      await tap("#basket .under[data-close]", 460);
      await tap("a.back", 850);
      await drag(197, 544, 0, -239, 800);
      await wait(1000);
      await mark("end");
    } else {
      await wait(1510);
      await drag(305, 622, 0, -319, 810);
      await wait(380);
      await drag(285, 622, 0, -319, 810);
      await wait(810);
      await mark("portals");
      await tap(".portal-run", 2340);
      await mark("run");
      await tap(".menu-toggle", 920);
      await mark("menu");
      await tap('#navigation a[href="#tarot"]', 1710);
      await drag(304, 567, 0, -368, 745);
      await wait(720);
      await mark("tarot");
      await tap("[data-tarot-deal]", 630);
      assert.equal(await p.locator(".tarot-card.is-revealed").count(), 3);
      await mark("open");
      await drag(390, 375, 0, 95, 390);
      await wait(1300);
      await mark("card1");
      await drag(80, 474, 275, 0, 580);
      await wait(1650);
      await mark("card0");
      await drag(353, 485, -291, 0, 480);
      await wait(530);
      await drag(353, 485, -291, 0, 560);
      await wait(2230);
      await mark("card2");
    }
    const end = Date.now() / 1000 - skipped;
    await session.send("Page.stopScreencast");
    assert(frames.length > 45 && frames[0].t <= start + .1, "Missing initial frames");
    await encode(spec.master.slice(0, -4), frames, start, end);
  } catch (e) {
    await p.screenshot({
      path: dir + "/" + id + "-error.png",
      scale: "css"
    });
    throw e;
  } finally {
    await p.close();
    server?.closeAllConnections();
    server?.close();
  }
}

const browser = await chromium.launch({
  args: [ "--force-device-scale-factor=" + scale ]
});

try {
  await capture(projectId, browser);
} finally {
  await browser.close();
}
