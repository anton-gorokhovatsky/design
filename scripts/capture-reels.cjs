const { execFileSync, spawn } = require("node:child_process");
const { mkdir, mkdtemp, rename } = require("node:fs/promises");
const { createServer } = require("node:net");
const path = require("node:path");
const { chromium } = require("playwright");

const chromePath = process.env.PORTFOLIO_CAPTURE_BROWSER
  || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const captureRoot = path.resolve(
  process.env.PORTFOLIO_REEL_OUTPUT
    || path.join(__dirname, "..", ".reel-capture"),
);
const rawDirectory = path.join(captureRoot, "raw");
const finalDirectory = path.join(captureRoot, "final");

const { reelSpecs: specs, reelFrame: desktopVideo, reelSourceViewport: desktopViewport } = require("./reel-specs.mjs");
const projects = Object.fromEntries(specs.map(spec => [spec.master.slice(0, -4), {
  ...spec.capture,
  outputDuration: spec.duration.target,
  captureBrowser: spec.capture.browser === "chromium" ? chromium.executablePath() : chromePath,
}]));

const projectId = process.argv[2];
const project = projects[projectId];

if (!project) {
  console.error(
    `Unknown project: ${projectId || "(missing)"}. `
    + `Expected one of: ${Object.keys(projects).join(", ")}`,
  );
  process.exit(1);
}

const sourceViewport = project.sourceViewport || desktopViewport;

const smoothScroll = async (page, duration = 6500) => {
  await page.evaluate(async (scrollDuration) => {
    const scrollRoot = document.scrollingElement || document.documentElement;
    const start = scrollRoot.scrollTop;
    const maximum = Math.max(0, scrollRoot.scrollHeight - innerHeight);
    const target = Math.min(maximum, Math.max(innerHeight * 1.4, maximum * 0.82));
    const startedAt = Date.now();

    await new Promise((resolve) => {
      const frame = () => {
        const elapsed = Date.now() - startedAt;
        const progress = Math.min(1, elapsed / scrollDuration);
        const eased = 0.5 - Math.cos(progress * Math.PI) / 2;
        scrollRoot.scrollTop = start + (target - start) * eased;

        if (progress < 1) {
          requestAnimationFrame(frame);
        } else {
          resolve();
        }
      };

      requestAnimationFrame(frame);
    });
  }, duration);
};

const smoothScrollTo = async (
  page,
  selector,
  duration,
  viewportOffset = 0.12,
) => {
  await page.evaluate(async ({ targetSelector, scrollDuration, targetOffset }) => {
    const targetElement = document.querySelector(targetSelector);

    if (!targetElement) {
      throw new Error(`Capture target is missing: ${targetSelector}`);
    }

    const scrollRoot = document.scrollingElement || document.documentElement;
    const start = scrollRoot.scrollTop;
    const maximum = Math.max(0, scrollRoot.scrollHeight - innerHeight);
    const targetRect = targetElement.getBoundingClientRect();
    const target = Math.min(
      maximum,
      Math.max(0, start + targetRect.top - innerHeight * targetOffset),
    );
    const startedAt = Date.now();

    await new Promise((resolve) => {
      const frame = () => {
        const elapsed = Date.now() - startedAt;
        const progress = Math.min(1, elapsed / scrollDuration);
        const eased = 0.5 - Math.cos(progress * Math.PI) / 2;
        scrollRoot.scrollTop = start + (target - start) * eased;

        if (progress < 1) {
          requestAnimationFrame(frame);
        } else {
          resolve();
        }
      };

      requestAnimationFrame(frame);
    });
  }, {
    targetSelector: selector,
    scrollDuration: duration,
    targetOffset: viewportOffset,
  });
};

const smoothScrollToLocator = async (
  locator,
  duration,
  viewportOffset = 0.12,
) => {
  await locator.evaluate(async (targetElement, { scrollDuration, targetOffset }) => {
    const scrollRoot = document.scrollingElement || document.documentElement;
    const start = scrollRoot.scrollTop;
    const maximum = Math.max(0, scrollRoot.scrollHeight - innerHeight);
    const targetRect = targetElement.getBoundingClientRect();
    const target = Math.min(
      maximum,
      Math.max(0, start + targetRect.top - innerHeight * targetOffset),
    );
    const startedAt = Date.now();

    await new Promise((resolve) => {
      const frame = () => {
        const elapsed = Date.now() - startedAt;
        const progress = Math.min(1, elapsed / scrollDuration);
        const eased = 0.5 - Math.cos(progress * Math.PI) / 2;
        scrollRoot.scrollTop = start + (target - start) * eased;

        if (progress < 1) {
          requestAnimationFrame(frame);
        } else {
          resolve();
        }
      };

      requestAnimationFrame(frame);
    });
  }, {
    scrollDuration: duration,
    targetOffset: viewportOffset,
  });
};

const smoothScrollBy = async (page, distance, duration) => {
  await page.evaluate(async ({ scrollDistance, scrollDuration }) => {
    const scrollRoot = document.scrollingElement || document.documentElement;
    const start = scrollRoot.scrollTop;
    const maximum = Math.max(0, scrollRoot.scrollHeight - innerHeight);
    const target = Math.min(maximum, Math.max(0, start + scrollDistance));
    const startedAt = Date.now();

    await new Promise((resolve) => {
      const frame = () => {
        const elapsed = Date.now() - startedAt;
        const progress = Math.min(1, elapsed / scrollDuration);
        const eased = 0.5 - Math.cos(progress * Math.PI) / 2;
        scrollRoot.scrollTop = start + (target - start) * eased;

        if (progress < 1) {
          requestAnimationFrame(frame);
        } else {
          resolve();
        }
      };

      requestAnimationFrame(frame);
    });
  }, {
    scrollDistance: distance,
    scrollDuration: duration,
  });
};

const applyCaptureStyles = async (page) => {
  await page.addStyleTag({
    content: [
      "html { scroll-behavior: auto !important; }",
      "* { caret-color: transparent !important; }",
      "::-webkit-scrollbar { width: 0 !important; height: 0 !important; }",
    ].join("\n"),
  }).catch(() => {});
};

const activateControlWithoutScrolling = async (locator, label) => {
  if (await locator.count() !== 1) {
    throw new Error(`${label} must be unique`);
  }

  await locator.evaluate((control) => control.click());
};

const prepareArchivesCapture = async (page) => {
  const confirmation = page.getByText(
    "Подтверждаю, что мне есть 18 лет",
    { exact: true },
  );
  const confirmationCount = await confirmation.count();

  if (confirmationCount > 1) {
    throw new Error("The RAAN age confirmation must not be duplicated");
  }

  if (confirmationCount === 1) {
    await confirmation.click();
  }

  const search = page.getByPlaceholder("Расширенный поиск", { exact: true });
  await search.waitFor({ state: "visible", timeout: 10000 });

  if (await search.count() !== 1) {
    throw new Error("The RAAN catalogue search must be unique");
  }
};

const runArchivesCaptureMotion = async (page) => {
  await page.waitForTimeout(1100);

  const search = page.getByPlaceholder("Расширенный поиск", { exact: true });

  if (await search.count() !== 1) {
    throw new Error("The RAAN catalogue search must be unique");
  }

  await smoothScrollToLocator(search, 2200, 0.28);
  await page.waitForTimeout(650);
  await search.pressSequentially("Мамышев-Монро", { delay: 55 });
  await page.waitForTimeout(400);
  await search.press("Enter");
  await page.waitForLoadState("domcontentloaded", { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  await applyCaptureStyles(page);
  await page.waitForTimeout(900);
  await smoothScrollBy(page, 270, 1700);
  await page.waitForTimeout(500);
};

const runRadianceCaptureMotion = async (page) => {
  await page.waitForTimeout(1400);

  const events = page.locator("#rec2152110011");

  if (await events.count() !== 1) {
    throw new Error("The Radiance current-events section must be unique");
  }

  await smoothScrollToLocator(events, 2400, 0.08);
  await page.waitForTimeout(800);

  const activities = page.getByRole("heading", {
    name: "НАПРАВЛЕНИЯ ДЕЯТЕЛЬНОСТИ ЦЕНТРА «СИЯНИЕ»",
    exact: true,
  });

  if (await activities.count() !== 1) {
    throw new Error("The Radiance activities heading must be unique");
  }

  await smoothScrollToLocator(activities, 2400, 0.08);
  await page.waitForTimeout(800);

  const visit = page.locator("#rec462533933");

  if (await visit.count() !== 1) {
    throw new Error("The Radiance visit section must be unique");
  }

  await smoothScrollToLocator(visit, 2200, 0.06);
  await page.waitForTimeout(600);
};

const runEndowmentCaptureMotion = async (page) => {
  await page.waitForTimeout(1400);

  const capitals = page.getByRole("heading", {
    name: "Целевые капиталы",
    exact: true,
  });

  if (await capitals.count() !== 1) {
    throw new Error("The endowment target-capitals heading must be unique");
  }

  await smoothScrollToLocator(capitals, 2400, 0.26);
  await page.waitForTimeout(900);

  const supportLinks = page.locator('a[href="/ru/support"]')
    .filter({ hasText: "Поддержать Музей" });

  if (await supportLinks.count() < 1) {
    throw new Error("The endowment support route must be available");
  }

  const supportHref = await supportLinks.first().getAttribute("href");

  if (!supportHref) {
    throw new Error("The endowment support route needs an href");
  }

  await page.goto(new URL(supportHref, page.url()).href, {
    waitUntil: "domcontentloaded",
    timeout: 30000,
  });
  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  await applyCaptureStyles(page);
  await page.waitForTimeout(900);

  const oneTime = page.getByRole("button", {
    name: "Разовое",
    exact: true,
  });

  if (await oneTime.count() !== 1) {
    throw new Error("The endowment one-time donation control must be unique");
  }

  await oneTime.click();
  await page.waitForTimeout(500);

  const collectionsCapital = page.getByRole("button", {
    name: "Целевой капитал № 3: Коллекции",
    exact: true,
  });

  if (await collectionsCapital.count() !== 1) {
    throw new Error("The endowment collection-capital control must be unique");
  }

  await collectionsCapital.click();
  await page.waitForTimeout(650);

  const amount = page.locator('button[data-value="5000"]');

  if (await amount.count() !== 1) {
    throw new Error("The endowment 5000 amount control must be unique");
  }

  await amount.click();
  await page.waitForTimeout(650);
};

const prepareGarageWebzineCapture = async (page) => {
  await activateControlWithoutScrolling(
    page.locator("#light-theme"),
    "The Garage Webzine light-theme control",
  );
  await page.waitForTimeout(500);

  const theme = await page.locator("body").getAttribute("class");
  if (!theme?.includes("light-theme")) {
    throw new Error(`Expected the Garage Webzine light theme; found ${theme}`);
  }
};

const runGarageWebzineCaptureMotion = async (page) => {
  await page.waitForTimeout(1500);

  const contentsHeading = page.getByText("Оглавление", { exact: true }).first();
  if (await contentsHeading.count() !== 1) {
    throw new Error("The Garage Webzine contents heading is missing");
  }

  await smoothScrollToLocator(contentsHeading, 2400, 0.08);
  await page.waitForTimeout(800);

  const articleLink = page.getByRole("link", {
    name: "Донна Харауэй и теория собаки",
    exact: true,
  }).first();
  if (await articleLink.count() !== 1) {
    throw new Error("The Garage Webzine Donna Haraway article link is missing");
  }

  await articleLink.click();
  await page.waitForLoadState("domcontentloaded", { timeout: 15000 });
  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  await applyCaptureStyles(page);
  await page.waitForTimeout(1000);

  await activateControlWithoutScrolling(
    page.locator("#dark-theme"),
    "The Garage Webzine dark-theme control",
  );
  await page.waitForTimeout(500);

  const theme = await page.locator("body").getAttribute("class");
  if (!theme?.includes("dark-theme")) {
    throw new Error(`Expected the Garage Webzine dark theme; found ${theme}`);
  }

  await page.waitForTimeout(2000);
  await smoothScrollBy(page, 480, 2000);
  await page.waitForTimeout(600);
};

const prepareShirokostupCapture = async (page) => {
  const decline = page.locator(".analytics-consent__decline");
  if (await decline.isVisible()) await decline.click();
  await activateControlWithoutScrolling(
    page.locator('button[title="Use light theme"]'),
    "The Shirokostup light-theme control",
  );
  await page.waitForTimeout(600);

  const theme = await page.locator("html").getAttribute("data-theme");
  if (theme !== "light") {
    throw new Error(`Expected the Shirokostup light theme; found ${theme}`);
  }
};

const runKrainiukCaptureMotion = async (page) => {
  await page.waitForTimeout(2000);
  await activateControlWithoutScrolling(
    page.locator('#run > summary'),
    "The Krainiuk running story",
  );
  await page.waitForTimeout(400);
  await smoothScrollTo(page, "#run", 2200, 0.12);
  await page.waitForTimeout(1700);
  await smoothScrollTo(page, "#training", 2200, 0.12);
  await page.waitForTimeout(1800);
  await smoothScrollTo(page, "#about", 2200, 0.12);
  await page.waitForTimeout(1600);

  const themePicker = page.locator('.theme-picker > summary');
  await activateControlWithoutScrolling(themePicker, "The Krainiuk theme picker");
  await page.waitForTimeout(500);
  await activateControlWithoutScrolling(
    page.locator('input[name="desktop-theme"][value="dark"]'),
    "The Krainiuk dark-theme choice",
  );
  await page.waitForTimeout(800);
  await activateControlWithoutScrolling(themePicker, "The Krainiuk theme picker");
  await page.waitForTimeout(300);
  if (await page.locator('html').getAttribute('data-theme') !== 'dark') {
    throw new Error("The Krainiuk reel must include the real dark theme");
  }

  await smoothScrollTo(page, "#results", 2200, 0.12);
  await page.waitForTimeout(1500);
  await smoothScrollTo(page, "#contact", 2800, 0.12);
  await page.waitForTimeout(1200);
  await smoothScrollTo(page, "#channel", 1200, 0.12);
  await page.waitForTimeout(1200);
  await smoothScrollTo(page, ".tarot-header", 2000, 0.12);
  await page.waitForTimeout(1200);

  const cards = page.locator(".tarot-card-toggle");
  if (await cards.count() !== 3) {
    throw new Error("The Krainiuk spread must contain three real card controls");
  }
  for (let index = 0; index < 3; index += 1) {
    await activateControlWithoutScrolling(cards.nth(index), `Krainiuk card ${index + 1}`);
    await page.waitForTimeout(1150);
  }
  await page.locator('[data-tarot-deal]').filter({ hasText: "Ещё расклад" }).waitFor();
};

const runShirokostupCaptureMotion = async (page) => {
  await page.waitForTimeout(2050);
  await smoothScrollTo(page, ".project--women", 2100, 0);
  await page.waitForTimeout(1750);
  await page.locator(".project--women [data-archive-next]").click();
  await page.waitForTimeout(2180);
  await smoothScrollTo(page, ".project--archive", 1560, 0);
  await page.waitForTimeout(1980);
  await page.locator(".project--archive [data-archive-next]").click();
  await page.waitForTimeout(2140);
  await smoothScrollTo(page, ".project--forum", 1560, 0);
  await page.waitForTimeout(2120);
  await smoothScrollTo(page, "#texts-title", 2520, 0.11);
  await page.locator('a[href*="art-practices-and-a-public"]').hover();
  await page.waitForTimeout(2750);
  await smoothScrollTo(page, "#contact", 1680, 0);
};

const runTarskiCaptureMotion = async (page) => {
  await page.waitForTimeout(1400);
  await smoothScrollTo(
    page,
    '[data-i18n-block="focus"]',
    2600,
    0.14,
  );
  await page.waitForTimeout(700);

  const themeToggle = page.locator('.main-nav [data-theme-toggle]').first();

  if (await themeToggle.count() !== 1) {
    throw new Error("The Tarski desktop theme toggle must be unique");
  }

  await themeToggle.press("Enter");
  await page.waitForTimeout(900);
  await smoothScrollTo(page, "#artists", 2300, 0.06);
  await page.waitForTimeout(700);

  const artistLink = page.locator(
    '#artists-cloud [data-artist-key="anastasia"]',
  );

  if (await artistLink.count() !== 1) {
    throw new Error("The Tarski artist link must be unique");
  }

  await artistLink.press("Enter");
  await page.waitForTimeout(1800);
};

// The menu is draggable. Dock it opposite each reading panel so the
// archive portrait, wordmark and booking action stay clear of the panel.
const moveHermanMenu = async (page, offset) => {
  const box = await page.locator(".multitool__drag-handle").boundingBox();
  const menu = await page.locator(".multitool").boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const distance = sourceViewport.width / 2 + offset - (menu.x + menu.width / 2);
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let step = 1; step <= 20; step++) {
    await page.mouse.move(x + distance * (1 - Math.cos(Math.PI * step / 20)) / 2, y);
    await page.waitForTimeout(15);
  }
  await page.mouse.up();
};

// Select the paperwork and product shots in the site's own background film.
// The surrounding portraits are already cropped in the original footage.
const cueHermanShot = async (page, from, until) => {
  await page.locator(".stage-video--desktop").evaluate(async (video, { from, until }) => {
    if (video.duration !== 30 || !video.currentSrc.includes("hero-desktop-v2.mp4")) {
      throw new Error("Herman background changed, inspect the shots before recording");
    }
    video.pause();
    await new Promise(resolve => {
      video.addEventListener("seeked", resolve, { once: true });
      video.currentTime = from;
    });
    if (until) {
      const stopAtCut = (_, frame) => {
        if (frame.mediaTime >= until) video.pause();
        else video.requestVideoFrameCallback(stopAtCut);
      };
      video.requestVideoFrameCallback(stopAtCut);
      await video.play();
    }
  }, { from, until });
};

const prepareHermanCapture = async (page) => {
  const decline = page.locator('[data-analytics-choice="denied"]');
  if (await decline.isVisible()) await decline.click({ timeout: 2500 });
  await page.waitForFunction(() => document.querySelector(".stage-video--desktop")?.readyState >= 2,
    null, { timeout: 10000 });
  await cueHermanShot(page, 3.25);
  await page.evaluate(() => { location.hash = "music/vol-2"; });
  await page.locator("#music-vol-2 img").evaluate(image => image.decode());
  await page.locator('[data-close-panel="music"]').click();
  await page.mouse.move(sourceViewport.width - 8, sourceViewport.height - 10);
  await page.waitForTimeout(600);
};

const runHermanCaptureMotion = async (page) => {
  const start = Date.now();
  const at = ms => page.waitForTimeout(Math.max(0, start + ms - Date.now()));
  const click = async selector => {
    await page.locator(selector).click({ timeout: 2200 });
    await page.mouse.move(sourceViewport.width - 8, sourceViewport.height - 10);
  };
  const open = name => click(`[data-panel="${name}"]`);
  const close = name => click(`[data-close-panel="${name}"]`);

  await cueHermanShot(page, 3.25, 5.85);
  await at(500);
  await moveHermanMenu(page, 196);
  await open("profile");
  await at(2400);
  const profile = await page.locator("#profile-panel").boundingBox();
  const menu = await page.locator(".multitool").boundingBox();
  if (profile.x + profile.width >= menu.x) throw new Error("Herman profile overlaps the menu");
  await at(3370);
  await close("profile");
  await at(3640);
  await moveHermanMenu(page, -196);
  await open("practice");
  await at(5510);
  await close("practice");
  await at(5790);
  await moveHermanMenu(page, 0);
  await open("partners");
  await at(7850);
  await close("partners");
  await at(8230);
  await click(".theme-toggle");
  await cueHermanShot(page, 3.15, 4.2);
  await at(9290);
  await open("media");
  await at(11580);
  await close("media");
  await at(12150);
  // Music now defaults to Vol. 5. Follow the permalink to the edition
  // described in the case rather than relying on the latest release.
  await page.evaluate(() => { location.hash = "music/vol-2"; });
  const volume = page.locator("#music-vol-2");
  await volume.getByRole("heading", { name: "Vol. 2", exact: true }).waitFor();
  await at(12600);
  await page.locator(".music-panel__scroll").evaluate(el => el.scrollBy(0, -22));
  if (await volume.locator("ol li").count() !== 14) throw new Error("Unexpected Vol. 2 track list");
  await at(13100);
};

const runHotlineCampCaptureMotion = async (page) => {
  await page.waitForTimeout(900);

  const menuToggle = page.locator("#menu-toggle");
  await activateControlWithoutScrolling(
    menuToggle,
    "The Hotline Camp menu control",
  );
  await page.waitForTimeout(1900);
  await activateControlWithoutScrolling(
    menuToggle,
    "The Hotline Camp menu control",
  );
  await page.waitForTimeout(450);

  await smoothScrollTo(page, "#program", 1900, 0);
  await page.waitForTimeout(650);

  const darkTheme = page.locator(
    '.theme-toggle--icon[data-theme-toggle][aria-label="Включить тёмную тему"]',
  );

  await activateControlWithoutScrolling(
    darkTheme,
    "The Hotline Camp dark-theme control",
  );
  await page.waitForTimeout(800);
  await smoothScrollTo(page, "#trainers", 1900, 0);
  await page.waitForTimeout(750);
  await smoothScrollTo(page, "#registration", 2000, 0);
  await page.waitForTimeout(500);
};

const prepareNarkomfinCapture = async (page) => {
  const modelCanvas = page.locator('[class*="Model_container"] canvas').first();
  await modelCanvas.waitFor({ state: "visible", timeout: 20000 });

  const switchToLight = page.getByRole("button", {
    name: "Сменить тему на светлую",
    exact: true,
  });

  if (await switchToLight.count() === 1) {
    await switchToLight.click();
    await page.waitForTimeout(1300);
  }
};

const clickNarkomfinRoute = async (page, name, hold) => {
  const route = page.getByRole("link", { name, exact: true });

  if (await route.count() !== 1) {
    throw new Error(`The Narkomfin route must be unique: ${name}`);
  }

  await route.click();
  await page.waitForTimeout(hold);
};

const runNarkomfinCaptureMotion = async (page) => {
  await page.waitForTimeout(550);
  await page.mouse.move(930, 210);
  await page.mouse.move(680, 540, { steps: 36 });
  await page.waitForTimeout(750);

  await clickNarkomfinRoute(page, "О проекте", 2400);
  await clickNarkomfinRoute(page, "Кафе", 2400);
  await clickNarkomfinRoute(page, "Книжный", 2400);

  const themeToggle = page.locator(
    'footer button[aria-label^="Сменить тему"]',
  );

  if (await themeToggle.count() !== 1) {
    throw new Error("The Narkomfin theme toggle must be unique");
  }

  const themeAction = await themeToggle.getAttribute("aria-label");

  if (!themeAction?.includes("темную")) {
    throw new Error(`Expected the Narkomfin dark-theme action; found ${themeAction}`);
  }

  await themeToggle.click();
  await page.waitForTimeout(1500);
  await clickNarkomfinRoute(page, "О проекте", 2000);
};

// One continuous DD Camp visit: every section, the photo stack, menu and footer.
// Scene duration and pacing live with the other media parameters in reel-specs.
const runDustyCampCaptureMotion = async (page, source) => {
  const park = () => page.mouse.move(-30, -30);
  const nextPhoto = page.locator('button[aria-controls="carousel_1016322141"][aria-label="Следующая фотография"]');
  const captureStart = Date.now();
  const milestones = [];
  for (const scene of source.scenes) {
    const started = Date.now();
    if (scene.id === "photos") {
      await activateControlWithoutScrolling(nextPhoto, "DD Camp photo stack");
      await page.waitForTimeout(scene.hold);
      await activateControlWithoutScrolling(nextPhoto, "DD Camp photo stack");
    } else if (scene.id === "menu") {
      await page.getByRole("button", { name: "Открыть меню", exact: true }).click();
      await park();
      await page.waitForTimeout(scene.hold);
      await page.getByRole("button", { name: "Закрыть меню", exact: true }).click();
      await park();
    } else if (scene.endHeading) {
      await smoothScrollTo(page, scene.endHeading, scene.scroll, .1);
    } else if (scene.id === "application") {
      const remaining = await page.evaluate(() => {
        const root = document.scrollingElement || document.documentElement;
        return root.scrollHeight - innerHeight - root.scrollTop;
      });
      await smoothScrollBy(page, remaining, scene.scroll);
    }
    await page.waitForTimeout(Math.max(0, scene.duration * 1000 - (Date.now() - started)));
    milestones.push(await page.evaluate(({ id, time }) => {
      const root = document.scrollingElement || document.documentElement;
      return { id, time, scrollY: root.scrollTop, maximum: root.scrollHeight - innerHeight };
    }, { id: scene.id, time: (Date.now() - captureStart) / 1000 }));
  }
  const last = milestones.at(-1);
  if (Math.abs(last.scrollY - last.maximum) > 1) throw new Error("DD Camp capture must reach the page footer");
  console.log(JSON.stringify({ id: "dusty-camp", milestones }));
};

const dismissVisibleOverlays = async (page, selectors = []) => {
  for (const selector of selectors) {
    const controls = page.locator(selector);
    const count = await controls.count();

    for (let index = 0; index < count; index += 1) {
      const control = controls.nth(index);
      if (await control.isVisible().catch(() => false)) {
        await control.click({ timeout: 1200 }).catch(() => {});
      }
    }
  }
};

const keepOverlaysDismissed = async (page, selectors = [], duration = 7600) => {
  const startedAt = Date.now();

  while (Date.now() - startedAt < duration) {
    await dismissVisibleOverlays(page, selectors);
    await page.waitForTimeout(240);
  }
};

// In the finished reel the links and the design credit should read as one line.
const checkDoroninFooter = async page => {
  const aligned = await page.locator("footer").evaluate(footer => {
    const credit = footer.querySelector("ag-signature a")?.getBoundingClientRect();
    const links = [...footer.querySelectorAll("nav a, nav .sign")];
    if (!credit?.width || credit.bottom > innerHeight + 1 || !links.length) return false;
    return links.every(link => {
      const rect = link.getBoundingClientRect();
      return rect.width && Math.abs(rect.bottom - credit.bottom) <= 1
        && Math.abs(rect.top - credit.top) <= 1 && rect.right < credit.left;
    });
  });
  if (!aligned) throw new Error("Doronin storefront footer has wrapped or is clipped");
};

// Exercise the live storefront. Warm the two galleries outside the recording
// so a network delay cannot replace a scene with an empty product photo.
const prepareDoroninCapture = async page => {
  const see = selector => page.locator(selector).waitFor({ state: "visible", timeout: 8000 });
  for (const [id, mode] of [["tee", "sheet"], ["rug", "scene"]]) {
    await page.locator(`.item[data-id="${id}"]`).click();
    await page.locator(`[data-screen="${mode}"]`).click();
    await see(`.detail[data-mode="${mode}"]`);
    await page.locator(".detail img[src]").evaluateAll(images => Promise.all(images.map(img => img.decode())));
    await page.locator("a.back").click();
    await see(".shop.both");
  }
  await page.locator(".entry[data-id=tee] .ident").hover();
  await page.waitForTimeout(1500);
  // Start with a new history entry, without focus restored to the last item.
  await page.goto("about:blank");
  await page.goto(project.url, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.locator("[data-metrika]").waitFor({ state: "hidden" });
  await page.mouse.move(1195, 785);
  await page.locator(".rack img").evaluateAll(images => Promise.all(images.map(img => img.decode())));
  await checkDoroninFooter(page);

  // Headless recordings omit the OS pointer. Trace actual pointer events
  // so viewers can follow the correspondence between a name and a photo.
  await page.evaluate(() => {
    const ns = "http://www.w3.org/2000/svg";
    const pointer = document.createElementNS(ns, "svg");
    const arrow = document.createElementNS(ns, "path");
    arrow.setAttribute("d", "M1 1L1 20L6 15L10 23L14 21L10 13L17 13Z");
    arrow.setAttribute("stroke", "white");
    arrow.setAttribute("stroke-width", "1.5");
    arrow.setAttribute("stroke-linejoin", "round");
    arrow.setAttribute("fill", "#111");
    pointer.append(arrow);
    pointer.setAttribute("aria-hidden", "true");
    pointer.style.cssText = "position:fixed;left:0;top:0;width:19px;height:25px;z-index:2147483647;pointer-events:none;display:none";
    document.body.append(pointer);
    window.addEventListener("pointermove", e => {
      pointer.style.display = "block";
      pointer.style.transform = "translate(" + (e.clientX-1) + "px," + (e.clientY-1) + "px)";
    }, true);
  });
};

const runDoroninCapture = async page => {
  const start = Date.now();
  const until = ms => page.waitForTimeout(Math.max(0, start + ms - Date.now()));
  let x = 1195, y = 785;
  const visit = async (target, time, travel = 420, click = true) => {
    await until(time - travel);
    const el = page.locator(target);
    const box = await el.boundingBox({ timeout: 3000 });
    if (!box) throw new Error("Missing shop control: " + target);
    const dx = box.x + box.width / 2 - x, dy = box.y + box.height / 2 - y;
    for (let t = 0; t < 1;) {
      t = Math.min(1, Math.max(0, (Date.now() - start - time + travel) / travel));
      const k = (1 - Math.cos(Math.PI * t)) / 2;
      await page.mouse.move(x + k * dx, y + k * dy);
      if (t < 1) await page.waitForTimeout(12);
    }
    x += dx;
    y += dy;
    if (click) {
      await until(time + 210);
      await el.click({ delay: 80, timeout: 2000 });
    }
  };

  await visit(".entry:nth-child(2) .ident span:nth-child(2)", 980, 530, false);
  await visit(".entry:nth-child(3) .ident span:nth-child(2)", 1750, 250, false);
  await visit(".entry[data-id=tee] .ident span:nth-child(2)", 2410, 240, false);
  await page.locator(".item[data-id=tee].match").waitFor({ timeout: 1200 });
  await visit(".density", 4480, 640);
  await page.locator(".both.scale-1").waitFor({ timeout: 1500 });
  await until(6260);
  await page.mouse.click(x, y, { delay: 80 });
  await page.locator(".both.scale-0").waitFor({ timeout: 1500 });
  await visit(".theme", 7520, 240);
  await page.locator("html[data-theme=dark]").waitFor({ timeout: 1500 });
  await visit(".layout", 9370, 650);
  await page.locator(".grid .item[data-id=tee]").waitFor({ timeout: 1500 });
  await checkDoroninFooter(page);
  await visit(".item[data-id=tee] .picture", 10980, 460);
  await page.locator(".detail[data-id=tee]").waitFor({ timeout: 1500 });
  await visit("[data-screen=sheet]", 12650);
  await visit("a.back", 14500, 540);
  await visit(".item[data-id=rug] .picture", 16150, 520);
  await visit("[data-screen=scene]", 17950, 440);
  await visit(".purchase .add", 20250, 620);
  await page.locator("#basket[open]").waitFor({ timeout: 1500 });
  await visit("#basket .under[data-close]", 22250, 390);
  await page.locator("#basket").waitFor({ state: "hidden", timeout: 1500 });
  await page.mouse.move(-30, -30);
};

const runCaptureMotion = async (page, id, source) => {
  if (id === "doronin") return runDoroninCapture(page);
  if (id === "dusty-camp") {
    await runDustyCampCaptureMotion(page, source);
    return;
  }

  if (id === "garage-archives") {
    await runArchivesCaptureMotion(page);
    return;
  }

  if (id === "garage-institutions") {
    await Promise.all([
      runRadianceCaptureMotion(page),
      keepOverlaysDismissed(page, source.dismissSelectors, 10600),
    ]);
    return;
  }

  if (id === "garage-endowment") {
    await runEndowmentCaptureMotion(page);
    return;
  }

  if (id === "garage-webzine") {
    await runGarageWebzineCaptureMotion(page);
    return;
  }

  if (id === "narkomfin") {
    await runNarkomfinCaptureMotion(page);
    return;
  }

  if (id === "herman") {
    await runHermanCaptureMotion(page);
    return;
  }

  if (id === "hotline-camp") {
    await runHotlineCampCaptureMotion(page);
    return;
  }

  if (id === "tarski") {
    await runTarskiCaptureMotion(page);
    return;
  }

  if (id === "shirokostup") {
    await runShirokostupCaptureMotion(page);
    return;
  }

  if (id === "krainiuk") {
    await runKrainiukCaptureMotion(page);
    return;
  }

  await Promise.all([
    smoothScroll(page),
    keepOverlaysDismissed(page, source.dismissSelectors),
  ]);
};

(async () => {
  await Promise.all([
    mkdir(rawDirectory, { recursive: true }),
    mkdir(finalDirectory, { recursive: true }),
  ]);

  if (projectId === "a-house-site") {
    // Both editions use the same live tour, with native mouse or touch input.
    execFileSync(process.execPath, [path.join(__dirname, "capture-mobile-reels.mjs"),
      projectId, "--public", "--desktop"], { stdio: "inherit" });
    return;
  }

  if (projectId === "garage-site") {
    const { captureGarageTour } = require("./capture-garage-tour.cjs");
    await captureGarageTour({ rawDirectory, finalDirectory });
    return;
  }

  if (projectId === "11111") {
    const { captureElevenTour } = require("./capture-eleven-tour.cjs");
    await captureElevenTour({ rawDirectory, finalDirectory });
    return;
  }

  if (projectId === "ks-fish") {
    const { captureKsFishTour } = require("./capture-ks-fish-tour.cjs");
    await captureKsFishTour({ rawDirectory, finalDirectory });
    return;
  }

  let browser, context, nativeBrowser;
  try {
    if (projectId === "dusty-camp") {
      // One owner-requested production visit in ordinary Chrome. The site's
      // map policy and navigator.webdriver are left unchanged.
      const port = await new Promise(resolve => {
        const server = createServer();
        server.listen(0, "127.0.0.1", () => {
          const port = server.address().port;
          server.close(() => resolve(port));
        });
      });
      const profile = await mkdtemp(path.join(captureRoot, "chrome-profile-"));
      nativeBrowser = spawn(chromePath, [
        `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
        "--no-first-run", "--no-default-browser-check",
        "--autoplay-policy=no-user-gesture-required", "--force-color-profile=srgb", "about:blank",
      ], { stdio: "ignore" });
      process.once("exit", () => nativeBrowser?.kill());
      const endpoint = `http://127.0.0.1:${port}`;
      let ready = false;
      for (let attempt = 0; attempt < 100 && !ready; attempt++) {
        ready = await fetch(`${endpoint}/json/version`).then(response => response.ok).catch(() => false);
        if (!ready) await new Promise(resolve => setTimeout(resolve, 100));
      }
      if (!ready) throw new Error("Native Chrome did not become ready");
      browser = await chromium.connectOverCDP(endpoint);
    } else browser = await chromium.launch({
      headless: true,
      executablePath: project.captureBrowser || chromePath,
      args: [
        "--autoplay-policy=no-user-gesture-required",
        "--force-color-profile=srgb",
        // Keep «профессиональных» intact in the profile's two-column facts.
        ...(projectId === "herman" ? ["--blink-settings=defaultFontSize=15"] : []),
      ],
    });
    context = await browser.newContext({
      viewport: sourceViewport,
      colorScheme: "light",
      recordVideo: {
        dir: rawDirectory,
        size: sourceViewport,
      },
    });

    if (projectId === "tarski") {
      await context.addInitScript(() => {
        window.localStorage.setItem("tarski-theme", "light");
      });
    }

    const page = await context.newPage();
    if (projectId === "herman" || projectId === "shirokostup") {
      const origin = new URL(project.url).origin;
      await page.route("**/*", route => {
        const request = route.request();
        const url = new URL(request.url());
        const allowed = ["GET", "HEAD"].includes(request.method())
          && (url.origin === origin || (projectId === "herman" && url.hostname === "api.open-meteo.com"))
          && (request.resourceType() !== "media" || url.pathname.endsWith(".mp4"));
        return allowed ? route.continue() : route.abort();
      });
    }
    if (projectId === "dusty-camp") page.on("response", async response => {
      const url = new URL(response.url());
      if (response.status() < 400 || !url.hostname.endsWith("mapbox.com")) return;
      const body = await response.json().catch(() => ({}));
      const message = String(body.message || body.error || "")
        .replace(/(?:pk|sk)\.[A-Za-z0-9._-]+/g, "[redacted]")
        .replace(/https?:\/\/\S+/g, "[url]").slice(0, 160);
      console.error(JSON.stringify({ mapResource: url.pathname, status: response.status(), message }));
    });
    const recordingStartedAt = Date.now();
    const video = page.video();

    await page.goto(project.url, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await page.waitForLoadState("networkidle", { timeout: 12000 }).catch(() => {});
    await page.evaluate(() => document.fonts?.ready).catch(() => {});
    await page.waitForTimeout(1000);
    await dismissVisibleOverlays(page, project.dismissSelectors);
    if (projectId !== "herman") await page.keyboard.press("Escape").catch(() => {});

    if (projectId === "doronin") await prepareDoroninCapture(page);

    if (projectId === "garage-archives") {
      await prepareArchivesCapture(page);
    }

    if (projectId === "narkomfin") {
      await prepareNarkomfinCapture(page);
    }

    if (projectId === "garage-webzine") {
      await prepareGarageWebzineCapture(page);
    }

    if (projectId === "shirokostup") {
      await prepareShirokostupCapture(page);
    }

    if (projectId === "herman") {
      await prepareHermanCapture(page);
    }

    if (["krainiuk", "dusty-camp"].includes(projectId)) {
      await page.evaluate(async () => {
        const images = [...document.images].filter(image => image.getAttribute("src"));
        images.forEach(image => { image.loading = "eager"; });
        await Promise.all(images.map(image => image.decode()));
      });
    }

    if (projectId === "dusty-camp") {
      await page.bringToFront();
      const map = page.locator("[data-dd-map]");
      await map.scrollIntoViewIfNeeded();
      await page.waitForFunction(() => ["ready", "error", "preview"].includes(
        document.querySelector("[data-dd-map]")?.dataset.mapState
      ), null, { timeout: 30000 });
      let mapState = await map.getAttribute("data-map-state");
      if (mapState !== "ready") {
        // A normal reload can recover the production map's first visit.
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.bringToFront();
        await page.evaluate(async () => {
          const images = [...document.images].filter(image => image.getAttribute("src"));
          images.forEach(image => { image.loading = "eager"; });
          await Promise.all(images.map(image => image.decode()));
        });
        await map.scrollIntoViewIfNeeded();
        await page.waitForFunction(() => ["ready", "error", "preview"].includes(
          document.querySelector("[data-dd-map]")?.dataset.mapState
        ), null, { timeout: 30000 });
        mapState = await map.getAttribute("data-map-state");
      }
      if (mapState !== "ready") {
        await page.screenshot({ path: path.join(captureRoot, "dusty-camp-map-not-ready.png") });
        const reason = await map.getAttribute("data-map-error");
        const status = await map.getAttribute("data-map-http-status");
        throw new Error(`DD Camp map is ${mapState} (${reason || "policy"}, HTTP ${status || "n/a"}); recording cannot start`);
      }
      const canvas = page.frameLocator("[data-dd-map] iframe").locator("canvas.mapboxgl-canvas");
      await canvas.waitFor({ state: "visible" });
      await page.waitForTimeout(750);
      await page.screenshot({ path: path.join(captureRoot, "dusty-camp-map-ready.png") });
      console.log("DD Camp: real map ready; pre-recording screenshot saved.");
      if (process.env.PORTFOLIO_CAPTURE_REVIEW === "1") {
        console.log("Press Enter after inspecting the ready-map screenshot to start the 22-second capture.");
        await new Promise(resolve => process.stdin.once("data", resolve));
        process.stdin.pause();
      }
      await page.bringToFront();
      await page.waitForFunction(() => document.visibilityState === "visible");
      await page.locator("video").evaluate(async video => {
        video.muted = true;
        video.currentTime = 0;
        await video.play();
      });
    }

    await applyCaptureStyles(page);
    await page.evaluate(() => {
      const root = document.scrollingElement || document.documentElement;
      root.scrollTop = 0;
    });
    await page.waitForTimeout(900);

    const usefulStart = Math.max(
      0,
      (Date.now() - recordingStartedAt) / 1000 - 0.12,
    );

    await runCaptureMotion(page, projectId, project);
    await page.waitForTimeout(project.finalHold || 1800);

    const rawPath = await video.path();
    await context.close();
    context = null;
    await browser.close();
    browser = null;
    nativeBrowser?.kill();
    nativeBrowser = null;

    const rawDestination = path.join(
      rawDirectory,
      `${projectId}-${Date.now()}.webm`,
    );
    const finalDestination = path.join(finalDirectory, `${projectId}.mp4`);
    await rename(rawPath, rawDestination);

    execFileSync(
      "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-ss",
        usefulStart.toFixed(3),
        "-i",
        rawDestination,
        "-t",
        String(project.outputDuration),
        "-vf",
        `setpts=PTS-STARTPTS,fps=30,scale=${desktopVideo.width}:${desktopVideo.height}:flags=lanczos,setsar=1`,
        "-c:v",
        "libx264",
        "-preset",
        "slow",
        "-crf",
        "20",
        "-pix_fmt",
        "yuv420p",
        "-an",
        "-movflags",
        "+faststart",
        "-metadata",
        "comment=source-fit=native-capture;"
          + `source-viewport=${sourceViewport.width}x${sourceViewport.height};`
          + "source-dar=3:2",
        finalDestination,
      ],
      { stdio: "inherit" },
    );

    console.log(
      JSON.stringify({
        id: projectId,
        raw: rawDestination,
        final: finalDestination,
        usefulStart,
        viewport: sourceViewport,
        video: desktopVideo,
        duration: project.outputDuration,
      }),
    );
  } finally {
    try { await context?.close(); } finally {
      try { await browser?.close(); } finally { nativeBrowser?.kill(); }
    }
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
