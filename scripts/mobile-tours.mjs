// Position the real site before recording. Use actual taps and drags for the tour.
export const prepareMobile = {
  "a-house-site": async ({at, desktop, q}) => {
    if (!desktop) await at(76);
    await q('img[alt^="Красный фасад"]').evaluate(img => img.decode());
  },
  "dd-camp": async ({q}) => {
    await q("#dd-cover-video").evaluate(v => {
      v.pause();
      v.currentTime = 0.1;
    });
  },
  "garage-courses": async ({at, wait, desktop}) => {
    await at('a[href$="/soviet-architecture-course"]', desktop ? 54 : 35);
    await wait(1600);
  },
  collection: async ({at, wait, desktop, q}) => {
    if (desktop) {
      await q('a[href$="/CT521"] img').evaluate(img => img.decode());
      return;
    }
    await at(1680);
    await wait(980);
    await at(0);
    await wait(880);
  },
  "garage-webzine": async ({at, wait}) => {
    await at(2690);
    await wait(710);
    await at(0);
    await wait(440);
  },
  "garage-site": async ({p, tap, wait}) => {
    await tap('[aria-label="Открыть меню"]', 830);
    await tap(p.getByRole("link", { name: "События", exact: true }).filter({ visible: true }).last(), 370);
    await p.waitForURL("**/calendar", { timeout: 9500 });
    await wait(2120);
  },
  narkomfin: async ({tap, wait, p, q}) => {
    await wait(900);
    await tap([ 380, 28 ], 650);
    const theme = q("[aria-label^=\"Сменить тему\"]:visible");
    if ((await theme.getAttribute("aria-label")).includes("светлую")) await tap(theme, 750);
    await tap([ 380, 28 ], 1550);
  },
  eleven: async ({at, q, tap, p, wait}) => {
    await at("[data-film-play]", 491);
    await wait(510);
    await tap("[data-film-play]", 410);
    await p.waitForFunction(() => document.querySelector("[data-film-video]").currentTime > 7.5, undefined, {
      timeout: 16e3
    });
    await tap("[data-film-play]", 550);
  },
  "ks-fish": async ({wait}) => {
    await wait(540);
  },
  "hotline-camp": async ({at, wait}) => {
    await at(718);
    await wait(920);
  },
  dusty: async ({at, wait}) => {
    await at(1811);
    await wait(1350);
    await at(1545);
    await wait(450);
  },
  "garage-endowment": async ({at, wait}) => {
    await at(1080);
    await wait(510);
    await at(0);
    await wait(500);
  },
  "garage-archives": async ({p, wait, desktop}) => {
    if (process.env.PORTFOLIO_RAAN_AGE_CONFIRMED !== "1") throw new Error("Age confirmation requires separate permission for this run");
    await p.getByText("Подтверждаю, что мне есть 18 лет", {
      exact: true
    })[desktop ? "click" : "tap"]();
    await p.getByPlaceholder("Расширенный поиск").waitFor({
      state: "visible",
      timeout: 8500
    });
    await p.goto(new URL("/ru/catalogue/collection/vladislav-mamyshev-monroe-s-things", p.url()).href, { waitUntil: "domcontentloaded", timeout: 15e3 });
    await p.locator("a[href$='/document/D8312']").waitFor({ timeout: 9e3 });
    await p.locator("img").first().evaluate(img => img.decode());
    await wait(680);
  },
  herman: async ({q, p, tap, wait}) => {
    if (await p.locator("[data-analytics-choice=\"denied\"]").first().isVisible()) await tap("[data-analytics-choice=\"denied\"]", 1e3);
    await q(".multitool__menu-toggle").tap();
    await wait(830);
    await q(".stage-video--mobile").evaluate(v => {
      v.pause();
      v.currentTime = 1.8;
    });
  }
};

// Desktop tours use the same recorder and edit out actual page loads.
// Keep the artwork visible through each transition between scales.
export const recordDesktop = {
  collection: async ({p, q, wait, mark, scroll, cut}) => {
    const work = q('a[href$="/CT521"]');
    await wait(970);
    await scroll(await work.evaluate(a => a.getBoundingClientRect().top + scrollY - 171), 1270);
    await wait(420);
    await work.hover();
    await wait(870);
    await mark("catalogue");
    await cut(async () => {
      await work.click();
      await p.waitForURL("**/CT521", {timeout: 11000});
      await p.mouse.move(6, 389);
      await p.getByRole("heading", {name: "Андрей Ройтер"}).first().waitFor();
      await q(".pswp-link:visible img").evaluate(img => img.decode());
      await wait(710);
    });
    await mark("work");
    await wait(2070);
    await q(".pswp-link:visible").click();
    await p.locator(".pswp--open").waitFor();
    await wait(2320);
  },
  "garage-courses": async ({p, q, at, scroll, wait, mark, cut}) => {
    const course = "/learn/online-courses/soviet-architecture-course";
    const photos = 'a[href$="/communes-for-the-elite"]';
    await wait(1430);
    await q('a[href="' + course + '"]').hover();
    await wait(380);
    await cut(async () => {
      await q('a[href="' + course + '"]').click();
      await p.waitForURL("**" + course, {timeout: 11000});
      await p.mouse.move(6, 379);
      await q(photos).waitFor();
      await at(photos, 616);
      await wait(1300);
    });
    await mark("lecture");
    await wait(1440);
    await scroll(await q(photos).evaluate(a => a.getBoundingClientRect().top + scrollY - 245), 1040);
    const card = q(photos + ":has(img)");
    await card.hover();
    await wait(890);
    await mark("chapter");
    await cut(async () => {
      await card.click();
      await p.waitForURL("**/communes-for-the-elite", {timeout: 11000});
      await p.mouse.move(6, 373);
      await q(".swiper-slide-active").waitFor();
      await at(".swiper-slide-active", 84);
      for (const img of (await p.locator(".swiper-slide img").all()).slice(0, 3)) {
        await img.evaluate(el => el.decode());
      }
      await wait(960);
    });
    await mark("comparison");
    await wait(1890);
    await q(".swiper-slide-active .pswp-link").click();
    await p.locator(".pswp--open").waitFor();
    await wait(1930);
    await mark("narkomfin");
    await p.keyboard.press("ArrowRight");
    await wait(2370);
  },
  "garage-archives": async ({p, q, at, scroll, wait, mark, cut}) => {
    const ticket = 'a[href$="/document/D8312"]';
    await wait(1030);
    await scroll(128, 700);
    await wait(540);
    await cut(async () => {
      await at(ticket, 250);
      await q(ticket + " img").evaluate(img => img.decode());
      await wait(850);
    });
    await scroll(await p.evaluate(() => scrollY) + 145, 775);
    await q(ticket).hover();
    await wait(1070);
    await mark("ticket");
    await cut(async () => {
      await q(ticket).click();
      await p.waitForURL("**/document/D8312", {timeout: 11000});
      await q("h1").filter({hasText: "Билет на концерт Майкла Джексона"}).waitFor();
      await q("img").evaluate(img => img.decode());
      await p.mouse.move(18, 375);
      await at("h1", 88);
      await wait(720);
    });
    await mark("document");
    await wait(1450);
    await scroll(await q("img").evaluate(el => el.getBoundingClientRect().top + scrollY - 86), 930);
    await wait(640);
    await cut(async () => {
      await q('button[class*="image-slider__options-button"]').click();
      await p.mouse.move(18, 375);
      await p.waitForFunction(() => [...document.images].some(img =>
        img.complete && img.naturalWidth && img.getBoundingClientRect().height > 620
      ));
      await wait(280);
    });
    await wait(2610);
  }
};


export const recordMobile = {
  shirokostup: async ({q, at, scroll, drag, wait, mark, cut}) => {
    const show = async (target, inset, name, hold) => {
      await cut(async () => {
        await at(target, inset);
        await wait(980);
      });
      await mark(name);
      await wait(hold);
    };
    const reveal = async (selector, inset) => {
      const top = await q(selector).evaluate(el => el.getBoundingClientRect().top + scrollY);
      await scroll(top - inset, 1040);
      await wait(510);
    };
    await wait(2300);
    await show(".project--women h3", 60, "women", 2130);
    await reveal(".project--women .project__visual", 76);
    await drag(340, 221, -246, 0, 670);
    await wait(830);
    await mark("film");
    await wait(1780);
    await show(".project--archive h3", 51, "apatity", 2420);
    await reveal(".project--archive .project__visual", 75);
    await drag(346, 218, -256, 0, 680);
    await wait(870);
    await mark("poster");
    await wait(1700);
    await show(".project--forum h3", 59, "oslo", 2510);
    await show("#about-title", 78, "about", 2450);
    await show("#texts-title", 83, "essay", 2780);
    await show("#contact", 0, "contact", 2520);
  },
  tarski: async ({tap, wait, mark, cut, q, p, drag}) => {
    await wait(2140);
    await cut(async () => {
      await tap(".mobile-menu-toggle", 780);
      await tap('.mobile-menu-drawer__link[href="#artists"]', 1820);
    });
    await mark("artists");
    await wait(1840);
    await cut(() => tap('.artist-index__link[href="#artist-anastasia-dahl"]', 1120));
    await mark("dossier");
    await wait(2490);
    await cut(async () => {
      await q("[data-artist-dossier-name]").evaluate(el => {
        el.scrollIntoView({ block: "start", behavior: "instant" });
        el.closest(".artist-dossier__panel").scrollBy({ top: -54, behavior: "instant" });
      });
      await p.waitForFunction(() => document.querySelector(".artist-dossier__gallery-image")?.naturalWidth > 0);
      await wait(680);
    });
    await mark("bio");
    await wait(1670);
    await drag(297, 537, 0, -376, 1460);
    await wait(720);
    await mark("work");
    await wait(1510);
    await tap(".artist-dossier__gallery-open", 2850);
    await mark("performance");
  },
  "ks-fish": async ({q, tap, scroll, at, wait, mark, cut}) => {
    const fish = "pacific-salted-herring";
    const entry = "#journal-entry-715";
    const product = "#product-" + fish;
    await wait(1760);
    await scroll(317, 1100);
    await wait(780);
    for (let i = 0; i < 5 && !(await q(".afisha__frame").getAttribute("href")).includes(fish); i++) {
      await tap(".afisha__change", 1350);
    }
    await mark("fish");
    await wait(780);
    await cut(async () => {
      await tap(".afisha__frame", 580);
      await q(entry + " img").evaluate(img => img.decode());
      await at(product, 145);
      await wait(540);
    });
    await mark("catalog");
    await wait(2300);
    await cut(async () => {
      await tap(entry + " a", 600);
      await q("article.ship-log-entry img").evaluate(img => img.decode());
      await at("article.ship-log-entry", 1);
      await wait(570);
    });
    await mark("journal");
    await wait(2000);
    await scroll(406, 1210);
    await wait(3900);
    await mark("advice");
    const offer = '.meal-product a[href*="' + fish + '"]';
    await cut(async () => {
      await at("#journal-current-title", 18);
      await wait(480);
    });
    await mark("offers");
    await wait(1900);
    await cut(async () => {
      await tap(offer, 480);
      await q(product + " .catalog-product-add").tap();
      await q(".catalog-order-shortcut").tap();
      await wait(1000);
      await at("#catalog-order-title", 70);
      await q(".catalog-order-quantity input").fill("0,5");
      await tap("#catalog-order-title", 550);
    });
    await mark("order");
    await wait(2800);
  },
  "dd-camp": async ({tap, wait, mark, p, q, cut, at, scroll}) => {
    const next = p.locator("[aria-controls=\"carousel_1016322141\"][aria-label=\"Следующая фотография\"]").first();
    await q("#dd-cover-video").evaluate(v => v.play());
    await wait(1810);
    await cut(async () => {
      await at(1080);
      await wait(1250);
    });
    await mark("group");
    await wait(1650);
    for (let n = 2; n < 4; n++) {
      await tap(next, 1770);
      await mark("photo" + n);
    }
    await cut(async () => {
      await at("#dd-heading-programme", 69);
      await wait(860);
    });
    await mark("programme");
    await wait(2150);
    const day = await q("#dd-day-12").evaluate(el => el.getBoundingClientRect().top + scrollY);
    await scroll(day - 73, 1420);
    await wait(2550);
  },
  "hotline-camp": async ({wait, scroll, mark, cut, at, q}) => {
    await wait(2420);
    await cut(async () => {
      await at(".program-notes", 71);
      await wait(670);
    });
    await mark("training");
    await wait(2790);
    await scroll(2150, 1920);
    await wait(2100);
    await mark("race");
    // The coaches race too. Follow Maksim from the pool to the finish.
    for (const [name, selector, offset, hold] of [
      ["coaches", "#trainers-title", 94, 2900],
      ["pool", "#maksim-triathlon-title", 77, 2550],
      ["maksim", ".coach-story-maksim h3", 149, 2690],
    ]) {
      await cut(async () => {
        await at(selector, offset);
        if (name === "maksim") await q(".coach-story-maksim .coach-finish img").evaluate(img => img.decode());
        if (name === "pool") await q(".coach-story-maksim .coach-motion img").evaluate(img => img.decode());
        await wait(1130);
      });
      await mark(name);
      await wait(hold);
    }
  },
  eleven: async ({tap, wait, mark, q, cut}) => {
    await wait(1200);
    await tap("[data-film-play]", 4140);
    await mark("ride");
    await cut(async () => {
      const bar = await q("[data-film-range]").boundingBox();
      await tap([bar.x + bar.width * .515, bar.y + bar.height / 2], 550);
      await tap("[data-film-play]", 180);
    });
    await wait(1370);
    await mark("night");
    await wait(3850);
    if (!await q("[data-film-video]").evaluate(v => v.readyState >= 2 && v.currentTime > 62 && !v.paused)) throw Error("Missing local film");
  },
  herman: async ({p, q, at, scroll, tap, wait, mark, cut}) => {
    const film = q(".stage-video--mobile");
    const panel = async (hash, selector) => {
      await cut(async () => {
        await p.emulateMedia({ reducedMotion: "reduce" });
        await p.evaluate(hash => { location.hash = hash; }, hash);
        await q(selector).waitFor({ state: "visible" });
        await wait(650);
        await at(selector, 12);
        await wait(380);
      });
      await mark(hash.split("/")[0]);
    };
    await film.evaluate(v => v.play());
    await wait(1680);
    await cut(async () => {
      await film.evaluate(v => { v.currentTime = 12.35; });
      await wait(160);
    });
    await wait(1740);
    await film.evaluate(v => v.pause());
    await panel("profile", "#profile-panel");
    await wait(3280);
    await panel("archive", "#gallery-panel");
    await wait(2020);
    await panel("music/vol-2", "#music-vol-2");
    await wait(2760);
    await panel("profile", "#profile-panel");
    await scroll(await p.evaluate(() => document.documentElement.scrollHeight - innerHeight), 1220);
    await mark("facts");
    await wait(2180);
    await tap('#profile-panel a[href="#expertise"]', 3300);
    await q("#practice-panel .text-block__booking").waitFor();
  },
  "garage-site": async ({p, tap, wait, mark, scroll, cut, at}) => {
    const tour = 'a[href$="/manifesto-for-a-new-life-the-narkomfin-building"]';
    await wait(1700);
    await tap(p.getByRole("button", { name: "Выбрать дату" }), 700);
    await scroll(267, 820);
    await wait(560);
    await tap('.DayPicker-Day[aria-label*="29 дек 2026"]', 970);
    await mark("date");
    await tap(p.getByRole("button", { name: "Применить" }), 0);
    await cut(async () => {
      await p.waitForURL("**/calendar?from=2026-12-29&to=2026-12-29", { timeout: 9500 });
      await wait(1360);
      await at(0);
      await wait(420);
    });
    await mark("result");
    await wait(1450);
    await scroll(319, 1110);
    await wait(1940);
    await mark("ticket");
    await tap(tour, 0);
    await cut(async () => {
      await p.waitForURL("**/event/manifesto-for-a-new-life-the-narkomfin-building", { timeout: 9500 });
      await at(0);
      await wait(1880);
    });
    await mark("tour");
    await wait(1640);
    await scroll(583, 1830);
    await wait(2260);
    await mark("building");
    await cut(async () => {
      await at(1786);
      await wait(600);
    });
    await wait(3110);
  },
  "garage-courses": async ({p, tap, wait, mark, at, cut, drag}) => {
    const cards = 'a[href$="/communes-for-the-elite"]';
    const course = "/learn/online-courses/soviet-architecture-course";
    await wait(2640);
    await tap(p.locator('a[href="' + course + '"]').last(), 0);
    await cut(async () => {
      await p.waitForURL("**" + course, { timeout: 9500 });
      await at(cards, 110);
      await wait(1820);
      await at(301);
      await wait(1070);
    });
    await wait(940);
    await tap('nav[aria-label="Разделы страницы"] button', 1390);
    await mark("contents");
    await tap('a[href="#communes-for-the-elite"]', 0);
    await cut(async () => {
      await wait(1300);
    });
    await mark("lecture");
    await wait(3080);
    const top = await p.locator(cards).first().evaluate(a => a.getBoundingClientRect().top + scrollY);
    await cut(async () => {
      await at(top - 697);
      await wait(600);
    });
    await mark("audio");
    await wait(1930);
    await cut(async () => {
      await at(cards, 110);
      await wait(610);
    });
    await mark("photos");
    await wait(1950);
    await tap(p.locator(cards).last(), 0);
    await cut(async () => {
      await p.waitForURL("**/communes-for-the-elite", { timeout: 9600 });
      await p.locator(".swiper-slide-active").first().waitFor();
      await at(".swiper-slide-active", 119);
      await wait(1800);
    });
    await mark("narkomfin");
    await wait(2570);
    await drag(353, 262, -275, 0, 675);
    await wait(3110);
  },
  collection: async ({tap, wait, mark, scroll}) => {
    await wait(1460);
    await scroll(1680, 2730);
    await wait(1200);
    await mark("painting");
    await tap([ 236, 229 ], 2380);
    await mark("work");
    await wait(450);
  },
  narkomfin: async ({tap, drag, wait, q, mark}) => {
    await wait(1180);
    await drag(324, 365, -218, -79, 1050);
    await wait(935);
    await mark("model");
    await tap([ 367, 30 ], 1050);
    await tap("[aria-label^=\"Сменить тему\"]:visible", 1120);
    await mark("nightmenu");
    await tap([ 376, 32 ], 1380);
    await drag(112, 322, 175, 77, 1230);
    await wait(2970);
    await mark("night");
  },
  "garage-endowment": async ({p, tap, at, scroll, wait, drag, mark, cut}) => {
    await wait(1810);
    await scroll(1044, 2200);
    await wait(1370);
    await mark("first");
    await drag(300, 363, -249, 2, 710);
    await wait(1460);
    await mark("second");
    await drag(305, 348, -269, 0, 680);
    await wait(1670);
    await mark("collection");
    await tap('a[href$="#target-capital-3"]', 0);
    await cut(async () => {
      await p.waitForURL("**/about#target-capital-3", { timeout: 9500 });
      await wait(1600);
      await at("#target-capital-3", -34);
      await wait(850);
      await p.waitForURL("**/about#target-capital-3");
    });
    await mark("purpose");
    await wait(4700);
  },
  "garage-webzine": async ({p, tap, at, wait, mark, scroll, cut}) => {
    await wait(2120);
    await scroll(297, 1220);
    await wait(1520);
    await cut(() => at(".divider-img", 22));
    await mark("contents");
    await wait(1980);
    await cut(async () => {
      await tap("a[href*='donna-harauej']", 350);
      await p.waitForURL("**/donna-harauej-i-teoriya-sobaki.html");
      await p.locator("img").first().evaluate(img => img.decode());
    });
    await mark("article");
    await wait(2280);
    await scroll(358, 1440);
    await wait(3120);
  },
  "garage-institutions": async ({tap, wait, mark, drag}) => {
    await wait(1230);
    await tap("a.primary", 1880);
    await mark("events");
    await drag(297, 567, 0, -299, 810);
    await wait(1340);
    await drag(297, 571, 0, -314, 835);
    await wait(1160);
  },
  "a-house-site": async ({p, q, at, scroll, drag, tap, wait, mark, cut, desktop}) => {
    const event = 'a[href="/calendar/founders-alexey-molchanov/"]';
    const spread = '.issue-spreads a[href$="-11.webp"]';
    const annual = '[id^="grid-itogi-2026-"]';
    const top = s => q(s).evaluate(el => el.getBoundingClientRect().top + scrollY);
    const open = async s => {
      if (!desktop) return tap(s, 0);
      const b = await q(s).boundingBox();
      await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    };
    const ready = async s => {
      await q(s).waitFor({ timeout: 14000 });
      await p.evaluate(() => document.fonts.ready);
      await wait(430);
      await p.evaluate(() => Promise.all([...document.images].filter(img => {
        const b = img.getBoundingClientRect();
        return b.bottom > 0 && b.top < innerHeight && b.width > 0 && b.left < innerWidth && b.right > 0;
      }).map(img => img.decode())));
    };
    const follow = (s, next) => cut(async () => {
      await open(s);
      await ready(next);
    });

    // Hold related shots for one, two or three beats. Keep navigation and
    // image decoding outside the edit, never speed up the browser recording.
    const beat = 440;
    const hold = n => wait(beat * n);
    const visit = async (path, target) => {
      await p.goto(new URL(path, p.url()).href, { waitUntil: "domcontentloaded", timeout: 20000 });
      await ready(target);
    };
    const position = (s, pad) => cut(async () => {
      await at(s, pad);
      await ready(s);
    });

    await hold(2);
    const next = 'button[aria-label="Следующее фото"]';
    for (let i = 0; i < 2; i++) {
      if (desktop) await open(next);
      else if (!i) await drag(353, 468, -280, 0, 265);
      else await open(next);
      await hold(desktop ? 1.48 : 1.3);
      await mark(i ? "cafe" : "library");
    }
    await scroll(await top("#program-house-title") - (desktop ? 173 : 118), desktop ? 590 : 745);
    if (desktop) await q(event).hover();
    await mark("programme");
    await hold(2);
    await follow(event, ".event-depth");
    await mark("meeting");
    await hold(2.6);
    await scroll(await top(".event-depth") - (desktop ? 249 : 75), 615);
    await mark("related");
    await hold(2.3);

    // Keep the series name and top edge of each row in the same position.
    await cut(() => visit("/press/", "#print-archive-title"));
    await mark("press");
    await hold(2);
    for (const section of ["#a-news", "#a-kids", "#a-sport"]) {
      await position(section, desktop ? 99 : 81);
      await mark(section.slice(1));
      await hold(section === "#a-sport" ? 2.4 : 1.35);
    }
    await follow('#catalogue-a-sport-04 .issue-title-link', ".issue-spreads");
    await mark("cover");
    await hold(2.5);
    await position(".issue-spreads", desktop ? 96 : 107);
    await mark("spreads");
    await hold(1.6);
    await cut(async () => {
      await open(spread);
      await p.getByRole("button", {name: "Целиком"}).waitFor();
      await wait(680);
    });
    await mark("interview");
    await hold(3);

    // One uninterrupted pass through the live grid lands on the winter hotel.
    await cut(async () => {
      await visit("/news/", annual);
      await at(desktop ? 1490 : 1070);
      await ready(annual);
      await wait(350);
    });
    await mark("grid");
    await hold(1);
    await scroll(0, desktop ? 1750 : 1560);
    await mark("news");
    await hold(2.1);
    await cut(async () => {
      await open(annual + " .editorial-photo-link");
      await ready("#cover-dnk-ag");
      await at("#journal-article-title", desktop ? 114 : 87);
      await wait(350);
    });
    await mark("year");
    await hold(2.6);
    // Switch the device preference in situ. A–House supplies both palettes.
    await p.emulateMedia({ colorScheme: "dark" });
    await hold(2.6);
    await mark("night");
    await open("#cover-dnk-ag");
    await ready("dialog[open] #bureau-dnk-ag");
    await mark("hotel");
    await hold(2.4);
    await open("dialog[open] .story-close:visible");
    await q("dialog[open].project-dialog").waitFor({ state: "hidden" });
    const resume = 'button[aria-label="Продолжить показ фотографий"]';
    if (await q(resume).isVisible()) await open(resume);
    if (desktop) await p.mouse.move(10, 78);
    await hold(3.2);
  },
  dusty: async ({tap, wait, mark, scroll, q}) => {
    await wait(2100);
    await scroll(1793, 1060);
    await wait(580);
    await mark("size");
    await tap([153, 468], 1000);
    await tap([ 231, 469 ], 1540);
    await mark("cart");
    await tap(".t706__carticon", 1760);
    await q(".t706__cartwin-products").waitFor();
    await mark("basket");
    await wait(1410);
  },
  "garage-archives": async ({p, mark, wait, tap, scroll, at, q, cut}) => {
    await wait(1920);
    await scroll(145, 910);
    await wait(1600);
    const ticket = "a[href$='/document/D8312']";
    await cut(async () => {
      await at(ticket, 300);
      await q(ticket + " img").evaluate(img => img.decode());
    });
    await scroll(await p.evaluate(() => scrollY) + 198, 1020);
    await mark("ticket");
    await wait(1750);
    await cut(async () => {
      await tap(ticket, 450);
      await p.waitForURL("**/document/D8312");
      await q("h1").filter({hasText: "Билет на концерт Майкла Джексона"}).waitFor();
      await q("img").evaluate(img => img.decode());
      await wait(550);
    });
    await mark("document");
    await wait(1510);
    await scroll(309, 1220);
    await wait(1050);
    await mark("front");
    await cut(async () => {
      await tap("button[class*='image-slider__options-button']", 950);
      await p.waitForFunction(() => [...document.images].some(img =>
        img.complete && img.naturalWidth && img.getBoundingClientRect().height > 545
      ));
    });
    await wait(2960);
  }
};
