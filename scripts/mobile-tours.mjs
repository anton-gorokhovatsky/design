// Position the real site before recording. Use actual taps and drags for the tour.
export const prepareMobile = {
  "dd-camp": async ({at, wait}) => {
    await at(1080);
    await wait(1080);
  },
  "garage-courses": async ({at, wait, tap}) => {
    await at(1080);
    await wait(1280);
    await tap([ 112, 542 ], 2230);
  },
  collection: async ({at, wait}) => {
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
  "garage-site": async ({tap, wait}) => {
    await tap("[aria-label=\"Открыть меню\"]", 930);
  },
  narkomfin: async ({tap, wait, p, q}) => {
    await wait(900);
    await tap([ 380, 28 ], 650);
    const theme = q("[aria-label^=\"Сменить тему\"]:visible");
    if ((await theme.getAttribute("aria-label")).includes("светлую")) await tap(theme, 750);
    await tap([ 380, 28 ], 1550);
  },
  eleven: async ({at, q, tap, p, wait}) => {
    await at("[data-film-play]", 498);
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
  "hotline-camp": async ({tap, at, wait}) => {
    await at(718);
    await wait(660);
    await tap("#menu-toggle", 800);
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
  "garage-archives": async ({p, wait}) => {
    if (process.env.PORTFOLIO_RAAN_AGE_CONFIRMED !== "1") throw new Error("Age confirmation requires separate permission for this run");
    await p.getByText("Подтверждаю, что мне есть 18 лет", {
      exact: true
    }).tap();
    await p.getByPlaceholder("Расширенный поиск").waitFor({
      state: "visible",
      timeout: 8500
    });
    await wait(910);
  },
  herman: async ({p, tap, wait}) => {
    await p.emulateMedia({
      reducedMotion: "reduce"
    });
    if (await p.locator("[data-analytics-choice=\"denied\"]").first().isVisible()) await tap("[data-analytics-choice=\"denied\"]", 1e3);
    await tap("[data-panel=\"media\"]", 1500);
  }
};

export const recordMobile = {
  shirokostup: async ({tap, drag, wait, mark}) => {
    await wait(1300);
    await tap(".index-button", 1560);
    await mark("index");
    await tap([ 150, 218 ], 1840);
    await mark("work");
    await drag(304, 567, 0, -253, 850);
    await wait(1550);
  },
  tarski: async ({tap, wait, mark}) => {
    await wait(1260);
    await tap(".mobile-menu-toggle", 1290);
    await tap(".mobile-menu-drawer__link[href=\"#artists\"]", 1730);
    await mark("artists");
    await tap(".artist-index__link[href=\"#artist-anastasia-dahl\"]", 2890);
    await mark("dossier");
  },
  "ks-fish": async ({tap, scroll, wait, mark}) => {
    await wait(1300);
    await scroll(300, 1060);
    await wait(620);
    await tap(".afisha__change", 1310);
    await mark("fish");
    await tap(".afisha__change", 1390);
    await tap(".afisha__frame", 2370);
    await mark("catalog");
    await wait(300);
  },
  "dd-camp": async ({tap, wait, mark, p}) => {
    const next = p.locator("[aria-controls=\"carousel_1016322141\"][aria-label=\"Следующая фотография\"]").first();
    await wait(1430);
    for (let n = 2; n < 5; n++) {
      await tap(next, 1710);
      await mark("photo" + n);
    }
    await wait(540);
  },
  "hotline-camp": async ({tap, wait, scroll, mark}) => {
    await wait(1410);
    await tap("#menu-toggle", 1620);
    await mark("program");
    await scroll(1550, 2010);
    await wait(1120);
    await scroll(2150, 1620);
    await wait(1270);
  },
  eleven: async ({tap, wait, mark, q}) => {
    await wait(1030);
    await tap("[data-film-play]", 5080);
    await mark("ride");
    await tap("[data-film-play]", 1170);
    if (!await q("[data-film-video]").evaluate(v => v.readyState >= 2 && v.currentTime > 11)) throw Error("Missing local film");
  },
  herman: async ({tap, wait, mark}) => {
    await wait(1580);
    await tap("[data-logo-view=\"list\"]:visible", 1890);
    await mark("list");
    await tap("[data-logo-view=\"grid\"]:visible", 1840);
    await mark("grid");
  },
  "garage-site": async ({tap, drag, wait, mark}) => {
    await wait(1410);
    await tap([ 109, 201 ], 2100);
    await mark("calendar");
    await tap([ 346, 278 ], 1880);
    await mark("dates");
    await tap([ 344, 280 ], 750);
    await drag(223, 558, 0, -328, 840);
    await wait(1600);
  },
  "garage-courses": async ({tap, wait, mark, scroll}) => {
    await wait(1710);
    await scroll(290, 1260);
    await wait(1080);
    await tap([ 311, 29 ], 2380);
    await mark("programme");
    await tap([ 389, 29 ], 1390);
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
  "garage-endowment": async ({scroll, wait, drag, mark}) => {
    await wait(1430);
    await scroll(1044, 2200);
    await wait(1370);
    await mark("first");
    await drag(300, 363, -249, 2, 710);
    await wait(1460);
    await mark("second");
    await drag(305, 348, -269, 0, 680);
    await wait(1210);
  },
  "garage-webzine": async ({tap, wait, mark, scroll}) => {
    await wait(1700);
    await scroll(2640, 2820);
    await wait(1470);
    await mark("contents");
    await tap("a[href*=\"donna-harauej\"]", 2580);
    await mark("article");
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
  "a-house-site": async ({tap, wait, mark, drag, scroll}) => {
    await wait(1040);
    await tap(".journal-control-toggle", 1020);
    await tap([ 187, 254 ], 1740);
    await mark("rubric");
    await tap(".journal-control-toggle", 1010);
    await tap([ 56, 329 ], 1900);
    await mark("list");
    await drag(362, 578, 0, -330, 960);
    await wait(1220);
  },
  dusty: async ({tap, wait, mark, drag, scroll}) => {
    await wait(1130);
    await scroll(1793, 900);
    await wait(580);
    await mark("size");
    await tap([ 231, 469 ], 1540);
    await mark("cart");
    await wait(2750);
  },
  "garage-archives": async ({p, mark, wait, tap, drag}) => {
    await wait(1210);
    await drag(305, 316, -274, 0, 660);
    await wait(1120);
    await mark("catalog");
    await drag(272, 523, 0, -319, 900);
    await wait(1360);
    await mark("collections");
    await drag(292, 542, 0, -276, 890);
    await wait(1440);
  }
};
