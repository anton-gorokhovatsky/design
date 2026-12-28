"use strict";

const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

// A normal visitor choice, not a storage/CSS shortcut around the notice.
const declineAnalyticsNotice = async (page) => {
  const preference = await page.evaluate(() => localStorage.getItem("anton-signal-analytics"));
  if (preference !== "denied") {
    if (preference !== null) throw new Error(`Unexpected analytics preference before refusal: ${preference}`);
    await page.getByRole("button", { name: "Без статистики", exact: true }).click();
  }
  await page.waitForFunction(() => localStorage.getItem("anton-signal-analytics") === "denied"
    && document.querySelector("[data-analytics-notice]")?.hidden);
  const state = await page.evaluate(() => ({
    disabled: window.disableYaCounter111107350,
    scripts: document.querySelectorAll('script[src^="https://mc.yandex.ru/"]').length,
  }));
  if (state.disabled !== true || state.scripts !== 0) {
    throw new Error(`Refusing statistics must keep the tracker unloaded: ${JSON.stringify(state)}`);
  }
};

const watchAnalyticsRequests = async (page, requests) => {
  await page.route("https://mc.yandex.ru/**", (route) => {
    requests.push(route.request().url());
    return route.abort();
  });
};

const staticAssetMimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mp4": "video/mp4",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".svg": "image/svg+xml; charset=utf-8",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8",
};

const whoopDayFixture = (now = Date.now()) => ({
  schema: 1, source: "WHOOP", fetched_at: new Date(now).toISOString(),
  recovery: { value: 77, updated_at: new Date(now - 9 * 3600000).toISOString() },
  sleep: { minutes: 362, ended_at: new Date(now - 9 * 3600000).toISOString() },
  strain: { value: 12.9, updated_at: new Date(now - 3600000).toISOString() },
});

const startStaticServer = async ({
  projectRoot,
  onNotFound = () => {},
  presence = true,
} = {}) => {
  if (!projectRoot) {
    throw new Error("startStaticServer requires projectRoot.");
  }

  const visitors = new Map();
  const server = http.createServer((request, response) => {
    const pathname = decodeURIComponent(
      new URL(request.url || "/", "http://127.0.0.1").pathname,
    );
    if (pathname === "/__qa/presence") {
      let body = "";
      request.on("data", chunk => { body += chunk; });
      request.on("end", () => {
        if (body) {
          const { id, action } = JSON.parse(body);
          if (action === "leave") visitors.delete(id);
          else visitors.set(id, Date.now());
        }
        for (const [id, time] of visitors) if (Date.now() - time >= 90000) visitors.delete(id);
        response.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
        response.end(JSON.stringify({ count: visitors.size, ttl: 90 }));
      });
      return;
    }
    // Browser contracts use a deterministic fixture, never the author's live API.
    if (pathname === "/__qa/whoop-day.json") {
      response.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      response.end(JSON.stringify(whoopDayFixture()));
      return;
    }
    const relativePath = pathname === "/" ? "index.html" : pathname.slice(1);
    const absolutePath = path.resolve(projectRoot, path.normalize(relativePath));
    const isInsideRoot = absolutePath === projectRoot
      || absolutePath.startsWith(`${projectRoot}${path.sep}`);

    if (
      !isInsideRoot
      || !fs.existsSync(absolutePath)
      || !fs.statSync(absolutePath).isFile()
    ) {
      onNotFound(pathname);
      response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      response.end("Not found");
      return;
    }

    // Match Pages byte ranges so the single case video can preserve playback
    // while moving between desktop and mobile layouts, including in WebKit.
    const range = path.extname(absolutePath) === ".mp4"
      ? /^bytes=(\d*)-(\d*)$/.exec(request.headers.range || "") : null;
    if (range) {
      const size = fs.statSync(absolutePath).size;
      const start = !range[1] && range[2] ? Math.max(0, size - Number(range[2])) : Number(range[1] || 0);
      const end = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
      if (start > end || start >= size) {
        response.writeHead(416, { "content-range": `bytes */${size}` });
        response.end();
        return;
      }
      response.writeHead(206, {
        "content-type": "video/mp4", "cache-control": "no-store", "accept-ranges": "bytes",
        "content-range": `bytes ${start}-${end}/${size}`, "content-length": end - start + 1,
      });
      if (request.method === "HEAD") response.end();
      else fs.createReadStream(absolutePath, { start, end }).pipe(response);
      return;
    }
    response.writeHead(200, {
      "cache-control": "no-store",
      "content-type": staticAssetMimeTypes[path.extname(absolutePath)]
        || "application/octet-stream",
    });
    if (relativePath === "index.html") {
      response.end(fs.readFileSync(absolutePath, "utf8").replace(
        /name="whoop-feed" content="[^"]*"/, 'name="whoop-feed" content="/__qa/whoop-day.json"',
      ).replace(/name="presence-feed" content="[^"]*"/,
        'name="presence-feed" content="' + (presence ? '/__qa/presence' : '') + '"'));
      return;
    }
    fs.createReadStream(absolutePath).pipe(response);
  });

  await new Promise((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(0, "127.0.0.1", resolveListen);
  });

  return {
    server,
    origin: `http://127.0.0.1:${server.address().port}`,
  };
};

const mobileSearchViewport = {
  width: 390,
  height: 430,
  screenWidth: 390,
  screenHeight: 844,
};

// Case layout is committed asynchronously after mounting, font-size changes
// and inherited enter transitions. Require 300 ms of stable geometry; timer
// polling also works when software WebKit stops delivering animation frames.
const waitForCaseLayout = async (page) => {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => { delete window.__portfolioCaseLayout; });
  await page.waitForFunction(() => {
    const inspector = document.querySelector('.map-inspector.is-case-view');
    if (!inspector) return false;
    const style = getComputedStyle(inspector);
    const signature = JSON.stringify([
      inspector.dataset.selectedMapId,
      getComputedStyle(document.documentElement).fontSize,
      ...['.case-header', '.case-scroll', '.case-sheet', '[data-close-inspector]'].map(selector => {
        const element = inspector.querySelector(selector);
        return [element.getBoundingClientRect().toJSON(), element.scrollWidth, element.scrollHeight];
      }),
    ]);
    const previous = window.__portfolioCaseLayout;
    const stableSince = previous?.signature === signature ? previous.stableSince : performance.now();
    const stableFor = performance.now() - stableSince;
    window.__portfolioCaseLayout = { signature, stableSince, stableFor };
    return document.fonts.status === 'loaded' && stableFor >= 300
      && style.opacity === '1' && style.transform === 'none'
      && inspector.getAnimations().every(animation => animation.playState === 'finished')
      && [...document.querySelectorAll('.map-axis-label,.map-node-label')]
        .every(element => getComputedStyle(element).visibility === 'hidden');
  }, undefined, { timeout: 8000, polling: 100 });
};

// A surface and its background consoles can finish on different frames.
// Wait for both their own animations and committed geometry/styles to settle;
// the caller still checks the expected geometry and material afterwards.
const waitForSurfaceRest = async (page, selectors) => {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => { delete window.__portfolioSurfaceRest; });
  await page.waitForFunction((selectors) => {
    const elements = selectors.map(selector => document.querySelector(selector));
    if (elements.some(element => !element)) return false;
    const signature = JSON.stringify(elements.map(element => {
      const style = getComputedStyle(element);
      return [element.getBoundingClientRect().toJSON(), style.opacity, style.filter,
        style.transform, style.translate, style.scale];
    }));
    const previous = window.__portfolioSurfaceRest;
    const stableSince = previous?.signature === signature ? previous.stableSince : performance.now();
    window.__portfolioSurfaceRest = { signature, stableSince };
    return performance.now() - stableSince >= 200
      && elements.every(element => element.getAnimations().every(animation => (
        !animation.pending && animation.playState !== "running"
      )));
  }, selectors, { timeout: 8000, polling: 50 });
};

const mobileSafariSplitViewport = {
  width: 390,
  height: 844,
  visibleHeight: 430,
};

const mobileMetricViewport = {
  width: 390,
  height: 844,
};

const readMaterialAuditExpression = `(() => {
  const rootStyle = getComputedStyle(document.documentElement);
  const expected = rootStyle.getPropertyValue("--material-01").trim();
  const probe = document.createElement("i");
  probe.style.background = expected;
  probe.style.backdropFilter = rootStyle.getPropertyValue("--material-01-backdrop").trim();
  probe.style.webkitBackdropFilter = rootStyle.getPropertyValue("--material-01-backdrop").trim();
  probe.style.boxShadow = rootStyle.getPropertyValue("--material-01-shadow").trim();
  document.body.append(probe);
  const probeStyle = getComputedStyle(probe);
  const expectedBackground = probeStyle.backgroundColor;
  const expectedBackdrop = probeStyle.backdropFilter || probeStyle.webkitBackdropFilter;
  const expectedShadow = probeStyle.boxShadow;
  probe.remove();

  const backdrop = style => style.backdropFilter || style.webkitBackdropFilter || "none";
  const splitGlass = CSS.supports("(-webkit-backdrop-filter: none) and (corner-shape: superellipse(1.7))")
    && !matchMedia("(forced-colors: active)").matches;
  const surfaceBackdrop = (element, style) => {
    if (!splitGlass || element.dataset.materialActive === "none"
      || (style.cornerShape !== "superellipse(1.7)" && !element.matches(".case-sheet"))) return backdrop(style);
    // Safari must sample each stationary surface exactly once, right up to all four edges.
    const glass = getComputedStyle(element, element.matches(".pair-glass,.command-dock") ? "::after" : "::before");
    // A clip path on the parent prevents the child from sampling the map,
    // even if the computed filter and size of the child look correct.
    const offset = parseFloat(glass.translate.split(" ")[1]) || 0;
    if (backdrop(style) !== "none" || glass.content === "none"
      || style.clipPath !== "none" || style.maskImage !== "none"
      || Math.abs(offset - element.scrollTop) > 1
      || glass.position !== "absolute" || glass.zIndex !== "-1" || glass.pointerEvents !== "none"
      || ["top", "right", "bottom", "left"].some(side => glass[side] !== "0px")
      || glass.width !== style.width || glass.height !== style.height
      || glass.borderRadius !== style.borderRadius || glass.cornerShape !== style.cornerShape
      || glass.boxShadow !== "none" || glass.backgroundColor !== "rgba(0, 0, 0, 0)") {
      return "invalid surface backdrop";
    }
    return backdrop(glass);
  };
  const mobile = (document.getElementById("map-pane")?.clientWidth ?? innerWidth) <= 900;
  const active = Array.from(document.querySelectorAll("[data-material-surface]"))
    .filter((element) => {
      const mode = element.dataset.materialActive;
      const modeActive = mode === "always"
        || (mode === "mobile" && mobile)
        || (mode === "desktop" && !mobile);
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return modeActive
        && style.display !== "none"
        && style.visibility !== "hidden"
        && Number(style.opacity) > 0
        && rect.width > 0
        && rect.height > 0;
    })
    .map((element) => {
      const style = getComputedStyle(element);
      // Compact menu/index retain the ordinary map context; only input is inert.
      const clearOverlayContext = mobile && element.matches(
        ".map-surface:is(.has-command-focus, .has-constellation-nav) .site-header",
      );
      const backgroundDepth = !clearOverlayContext && (element.matches(
        "body.has-reading-surface :is(.site-header, .system-dock), "
        + "body.has-command-focus .site-header, "
        + "body:is([data-case-open], .has-settings-panel) .control-console",
      ) || (mobile && element.matches(
        "body.has-content-panel .control-console :is(.constellation-nav, .command-dock)",
      )));
      // The play glass samples the opaque poster inside the reading window,
      // not the window's already-filtered backdrop. Verify the actual coverage.
      const poster = element.parentElement.querySelector(":scope > [data-personal-media-poster]");
      const mediaRect = poster?.getBoundingClientRect();
      const controlRect = element.getBoundingClientRect();
      const localMediaBackdrop = !!(poster?.complete && poster.naturalWidth > 0
        && getComputedStyle(poster).opacity === "1"
        && mediaRect.left <= controlRect.left && mediaRect.top <= controlRect.top
        && mediaRect.right >= controlRect.right && mediaRect.bottom >= controlRect.bottom);
      let materialAncestor = null;
      for (let parent = element.parentElement; parent; parent = parent.parentElement) {
        if (!parent.hasAttribute("data-material-surface")) continue;
        const parentStyle = getComputedStyle(parent);
        if (surfaceBackdrop(parent, parentStyle) !== "none") {
          materialAncestor = parent.dataset.materialSurface;
          break;
        }
      }
      return {
        surface: element.dataset.materialSurface,
        materialAncestor,
        localMediaBackdrop,
        clearOverlayContext,
        backgroundDepth,
        opacity: Number(style.opacity),
        pointerEvents: style.pointerEvents,
        background: style.backgroundColor,
        backdrop: surfaceBackdrop(element, style),
        border: style.border,
        shadow: style.boxShadow,
        filter: style.filter,
      };
    });

  const invalidModes = Array.from(document.querySelectorAll("[data-material-surface]")).filter(element =>
    element.checkVisibility({visibilityProperty:true, opacityProperty:true})
    && !["always", "mobile", "desktop", "none"].includes(element.dataset.materialActive)
  ).map(element => ({surface:element.dataset.materialSurface, reason:"Missing or invalid material activation mode"}));
  // Discover missing registrations as well as checking known members.
  const unregistered = Array.from(document.querySelectorAll("*")).filter(element => {
    if (element.hasAttribute("data-material-surface")) return false;
    const style = getComputedStyle(element);
    return (style.backdropFilter || style.webkitBackdropFilter || "none") !== "none"
      && element.checkVisibility({visibilityProperty:true, opacityProperty:true});
  }).map(element => ({surface:element.tagName.toLowerCase() + "." + element.className,
    reason:"Visible glass is outside the shared material registry"}));
  return {
    expectedBackground,
    expectedBackdrop,
    expectedShadow,
    unregistered,
    active,
    failures: [...active.filter((surface) => (
      surface.background !== expectedBackground
      || (surface.materialAncestor !== null && !surface.localMediaBackdrop)
      || surface.backdrop !== expectedBackdrop
      || surface.shadow !== expectedShadow
      || surface.filter !== (surface.backgroundDepth ? "blur(3px)" : "none")
      || (surface.backgroundDepth && (surface.opacity > .16 || surface.pointerEvents !== "none"))
      || (surface.clearOverlayContext && (surface.opacity !== 1 || surface.filter !== "none" || surface.pointerEvents !== "none"))
      || !surface.border.startsWith("0px")
    )), ...unregistered, ...invalidModes],
  };
})()`;

const readCompactAuthorshipExpression = `(() => {
  const header = document.querySelector(".site-header");
  const bounds = header?.getBoundingClientRect();
  const style = header ? getComputedStyle(header) : null;
  return {
    display: style?.display || "",
    visibility: style?.visibility || "",
    width: bounds?.width || 0,
    height: bounds?.height || 0,
    left: bounds?.left || 0,
    right: bounds?.right || 0,
    top: bounds?.top || 0,
    bottom: bounds?.bottom || 0,
    viewportWidth: innerWidth,
    focusedHome: document.body.classList.contains("has-focused-home"),
    cameraTop: document.querySelector(".map-camera")?.getBoundingClientRect().top || 0,
    hidden: !header
      || style?.display === "none"
      || style?.visibility === "hidden"
      || Number(style?.opacity) === 0
      || !bounds?.width
      || !bounds?.height,
    overflowX: document.documentElement.scrollWidth
      - document.documentElement.clientWidth,
  };
})()`;

const readAnnotationHierarchyExpression = `(() => {
  const readBox = (element) => {
    const bounds = element?.getBoundingClientRect();
    const style = element ? getComputedStyle(element) : null;
    const properties = style ? {
      backgroundColor: style.backgroundColor,
      backdropFilter: style.backdropFilter || style.webkitBackdropFilter || "none",
      borderBottomWidth: style.borderBottomWidth,
      borderLeftWidth: style.borderLeftWidth,
      borderRadius: style.borderRadius,
      borderRightWidth: style.borderRightWidth,
      borderTopWidth: style.borderTopWidth,
      boxSizing: style.boxSizing,
      fontSize: style.fontSize,
      lineHeight: style.lineHeight,
      marginBottom: style.marginBottom,
      marginLeft: style.marginLeft,
      marginRight: style.marginRight,
      marginTop: style.marginTop,
      paddingBottom: style.paddingBottom,
      paddingLeft: style.paddingLeft,
      paddingRight: style.paddingRight,
      paddingTop: style.paddingTop,
    } : null;

    return {
      exists: Boolean(element),
      height: bounds?.height || 0,
      properties,
      width: bounds?.width || 0,
    };
  };

  return {
    axes: Array.from(document.querySelectorAll(".map-axis-label")).map(readBox),
    garage: readBox(document.querySelector(".map-node-label--garage")),
    overflowX: document.documentElement.scrollWidth
      - document.documentElement.clientWidth,
    overviewInWork: Boolean(document.querySelector('[data-panel-section="work"] [data-start-observation]')),
  };
})()`;

const compactAcceptanceScenarios = [
  { label: "mobile-390-light", width: 390, height: 844, mobile: true, theme: "light" },
  { label: "mobile-390-dark", width: 390, height: 844, mobile: true, theme: "dark" },
  { label: "mobile-320-light", width: 320, height: 568, mobile: true, theme: "light" },
  { label: "mobile-320-dark", width: 320, height: 568, mobile: true, theme: "dark" },
];

const chromiumScenarioCatalog = [
  { label: "desktop-light", width: 1440, height: 900, mobile: false, theme: "light" },
  { label: "desktop-dark", width: 1440, height: 900, mobile: false, theme: "dark" },
  { label: "tablet-light", width: 1024, height: 768, mobile: false, theme: "light" },
  { label: "tablet-dark", width: 1024, height: 768, mobile: false, theme: "dark" },
  ...compactAcceptanceScenarios.slice(0, 2),
  {
    label: "mobile-393-safari-light",
    width: 393,
    height: 700,
    screenWidth: 393,
    screenHeight: 852,
    mobile: true,
    theme: "light",
  },
  {
    label: "mobile-390-safari-compact-light",
    width: 390,
    height: 664,
    screenWidth: 390,
    screenHeight: 844,
    mobile: true,
    theme: "light",
  },
  ...compactAcceptanceScenarios.slice(2),
  {
    label: "zoom-200-light",
    width: 720,
    height: 450,
    screenWidth: 1440,
    screenHeight: 900,
    deviceScaleFactor: 2,
    mobile: false,
    theme: "light",
  },
  {
    label: "desktop-reduced-motion",
    width: 1440,
    height: 900,
    mobile: false,
    theme: "dark",
    reducedMotion: "reduce",
  },
  {
    label: "desktop-high-contrast",
    width: 1440,
    height: 900,
    mobile: false,
    theme: "dark",
    contrast: "more",
  },
];

const webkitCompactScenarios = compactAcceptanceScenarios.map((scenario) => ({
  label: `${scenario.width}x${scenario.height}-${scenario.theme}`,
  viewport: {
    width: scenario.width,
    height: scenario.height,
  },
  colorScheme: scenario.theme,
}));

const openMobileSearchExpression = `(() => {
  const input = document.querySelector("[data-command-input]");
  input?.focus({ preventScroll: true });
  if (input) {
    input.value = "";
    input.dispatchEvent(new InputEvent("input", {
      bubbles: true,
      inputType: "deleteContentBackward",
    }));
  }
  return true;
})()`;

const exposeMobileSearchDismissFallbackExpression = `(() => {
  document.querySelector(".command-dock__submit")?.focus({ preventScroll: true });
  return true;
})()`;

const clickMobileSearchDismissExpression = `(() => {
  const toggle = document.querySelector(".command-dock__submit");
  toggle?.click();
  return Boolean(toggle);
})()`;

const emulateMobileSafariSplitViewportExpression = `(() => {
  const visibleHeight = ${mobileSafariSplitViewport.visibleHeight};
  const fakeVisualViewport = {
    height: visibleHeight,
    offsetLeft: 0,
    offsetTop: 0,
    scale: 1,
    width: ${mobileSafariSplitViewport.width},
  };

  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    value: visibleHeight,
  });
  Object.defineProperty(window, "visualViewport", {
    configurable: true,
    value: fakeVisualViewport,
  });
  window.dispatchEvent(new Event("resize"));

  return {
    cssViewportHeight: document.documentElement.clientHeight,
    innerHeight: window.innerHeight,
    visualViewportHeight: window.visualViewport.height,
  };
})()`;

const readMobileSearchFocusedExpression = `(() => {
  const rect = (selector) => {
    const bounds = document.querySelector(selector)?.getBoundingClientRect();
    return bounds ? {
      top: bounds.top,
      right: bounds.right,
      bottom: bounds.bottom,
      left: bounds.left,
      width: bounds.width,
      height: bounds.height,
    } : null;
  };
  const withinViewport = (bounds) => (
    bounds
    && bounds.top >= -1
    && bounds.left >= -1
    && bounds.right <= innerWidth + 1
    && bounds.bottom <= innerHeight + 1
  );
  const input = document.querySelector("[data-command-input]");
  const results = document.querySelector("[data-command-results]");
  const navigation = document.querySelector("[data-constellation-nav]");
  const navigationToggle = document.querySelector(
    "[data-constellation-nav-toggle]",
  );
  const activeResult = results?.querySelector(
    ".command-result[aria-selected='true']",
  );
  const inactiveResult = results?.querySelector(
    ".command-result[aria-selected='false']",
  );
  const dockBounds = rect("[data-command-form]");
  const resultsBounds = rect("[data-command-results]");
  return {
    focused: document.activeElement === input,
    bodyHasFocus: document.body.classList.contains("has-command-focus"),
    expanded: input?.getAttribute("aria-expanded"),
    count: results?.querySelectorAll(".command-result").length || 0,
    dock: dockBounds,
    results: resultsBounds,
    geometryFits: withinViewport(dockBounds)
      && withinViewport(resultsBounds)
      && resultsBounds.bottom <= dockBounds.top - 6,
    resultsClientHeight: results?.clientHeight || 0,
    resultsScrollHeight: results?.scrollHeight || 0,
    pageScrollY: window.scrollY,
    overflowX: document.documentElement.scrollWidth
      - document.documentElement.clientWidth,
    systemDockVisibility: getComputedStyle(
      document.querySelector(".system-dock"),
    ).visibility,
    navigationVisibility: getComputedStyle(
      navigation,
    ).visibility,
    navigationCommandClose: navigation?.classList.contains("is-command-close"),
    navigationToggleLabel: document.querySelector(
      "[data-constellation-nav-toggle-label]",
    )?.textContent.trim(),
    navigationToggleControls: navigationToggle?.getAttribute("aria-controls"),
    navigationToggleExpanded: navigationToggle?.getAttribute("aria-expanded"),
    focusModality: document.documentElement.dataset.focusModality,
    activeSelected: activeResult?.getAttribute("aria-selected"),
    activeBackground: activeResult
      ? getComputedStyle(activeResult).backgroundColor
      : null,
    inactiveBackground: inactiveResult
      ? getComputedStyle(inactiveResult).backgroundColor
      : null,
  };
})()`;

const readMobileSearchDismissFallbackExpression = `(() => {
  const toggle = document.querySelector(".command-dock__submit");
  const bounds = toggle.getBoundingClientRect();
  return {
    bodyHasFocus: document.body.classList.contains("has-command-focus"),
    button: { width: bounds.width, height: bounds.height },
    buttonFits: bounds.top >= 0 && bounds.left >= 0
      && bounds.right <= innerWidth && bounds.bottom <= innerHeight,
    labelledClose: toggle.getAttribute("aria-label") === "Закрыть поиск",
    receivesInput: document.elementFromPoint(bounds.x + bounds.width / 2,
      bounds.y + bounds.height / 2)?.closest("button") === toggle,
    inputExpanded: document.querySelector("[data-command-input]").getAttribute("aria-expanded"),
    resultsOpen: document.querySelector("[data-command-results]").classList.contains("is-open"),
  };
})()`;

const dispatchMobileSearchKeyExpression = (key) => `(() => {
  const input = document.querySelector("[data-command-input]");
  input?.dispatchEvent(new KeyboardEvent("keydown", {
    bubbles: true,
    key: ${JSON.stringify(key)},
  }));
  return true;
})()`;

const readMobileSearchArrowExpression = `(() => ({
  activeId: document.querySelector("[data-command-input]")
    ?.getAttribute("aria-activedescendant"),
  pageScrollY: window.scrollY,
  resultsScrollTop: document.querySelector("[data-command-results]")
    ?.scrollTop || 0,
}))()`;

const readMobileSearchRestoredExpression = `(() => ({
  triggerFocused: document.activeElement?.matches?.("[data-spatial-search]") || false,
  focused: document.activeElement?.matches?.("[data-command-input]") || false,
  searchTriggerVisible: document.querySelector("[data-spatial-search]").checkVisibility({visibilityProperty:true}),
  bodyHasFocus: document.body.classList.contains("has-command-focus"),
  expanded: document.querySelector("[data-command-input]")
    ?.getAttribute("aria-expanded"),
  pageScrollY: window.scrollY,
  systemDockVisibility: getComputedStyle(
    document.querySelector(".system-dock"),
  ).visibility,
  navigationVisibility: getComputedStyle(
    document.querySelector("[data-constellation-nav]"),
  ).visibility,
  navigationCommandClose: document.querySelector("[data-constellation-nav]")
    ?.classList.contains("is-command-close"),
  navigationToggleLabel: document.querySelector(
    "[data-constellation-nav-toggle-label]",
  )?.textContent.trim(),
  navigationToggleControls: document.querySelector(
    "[data-constellation-nav-toggle]",
  )?.getAttribute("aria-controls"),
  navigationToggleExpanded: document.querySelector(
    "[data-constellation-nav-toggle]",
  )?.getAttribute("aria-expanded"),
}))()`;

const readMobileMetricGroupsExpression = `(() => {
  const result = document.querySelector("[data-map-evidence-result]");
  const element = result?.querySelector(".map-evidence__copy") || result;
  const value = element?.textContent || "";
  const measure = (fragment) => {
    const node = element?.firstChild;
    const start = value.indexOf(fragment);
    if (!node || start < 0) {
      return null;
    }
    const range = document.createRange();
    range.setStart(node, start);
    range.setEnd(node, start + fragment.length);
    const rects = Array.from(range.getClientRects());
    return {
      rectCount: rects.length,
      lines: new Set(rects.map((rect) => Math.round(rect.top))).size,
    };
  };
  return {
    has51: value.includes("51\\u00a0420"),
    has67: value.includes("67\\u00a0893"),
    group51: measure("51\\u00a0420"),
    group67: measure("67\\u00a0893"),
  };
})()`;

const readMobileContactResumeExpression = `(() => {
  const container = document.querySelector(".contact-resume");
  const links = Array.from(container?.querySelectorAll("a") || []);
  const bounds = container?.getBoundingClientRect();
  const textLines = (element) => {
    // Count text baselines; the decorative external arrow has its own box.
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const tops = new Set();
    while (walker.nextNode()) {
      if (!walker.currentNode.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(walker.currentNode);
      for (const rect of range.getClientRects()) {
        if (rect.width > 1 && rect.height > 1) tops.add(Math.round(rect.top));
      }
    }
    return tops.size;
  };
  return {
    visible: Boolean(
      container
      && getComputedStyle(container).visibility !== "hidden"
      && bounds?.width
      && bounds?.height
    ),
    containerWidth: bounds?.width || 0,
    horizontalOverflow: container
      ? container.scrollWidth - container.clientWidth
      : 0,
    links: links.map((link) => {
      const rect = link.getBoundingClientRect();
      return {
        href: link.href,
        text: link.textContent.replace(/\\s+/g, " ").trim(),
        lines: textLines(link),
        width: rect.width,
      };
    }),
  };
})()`;

const validateMobileSearchContract = ({
  arrow,
  dismissed,
  fallback,
  focused,
  restored,
}) => {
  const failures = [];

  if (
    !focused.focused
    || !focused.bodyHasFocus
    || focused.expanded !== "true"
    || focused.count !== 7
    || !focused.geometryFits
    || focused.pageScrollY !== 0
    || focused.overflowX !== 0
    || focused.systemDockVisibility !== "hidden"
    || focused.navigationVisibility !== "hidden"
    || focused.navigationCommandClose
    || focused.navigationToggleLabel !== "Открыть меню"
    || focused.navigationToggleControls !== "constellation-nav-orbit"
    || focused.navigationToggleExpanded !== "false"
    || focused.focusModality !== "pointer"
    || focused.activeSelected !== "true"
    || focused.activeBackground !== focused.inactiveBackground
  ) {
    failures.push({
      id: "focused-state",
      message: "focused search does not fit the keyboard-sized viewport",
      details: focused,
    });
  }

  if (
    !fallback.bodyHasFocus
    || !fallback.labelledClose
    || !fallback.receivesInput
    || fallback.inputExpanded !== "true"
    || !fallback.resultsOpen
    || !fallback.buttonFits
    || fallback.button?.width < 40
    || fallback.button?.height < 40
  ) {
    failures.push({
      id: "visible-dismiss",
      message: "open mobile results lack a visible, labelled close action",
      details: fallback,
    });
  }

  if (
    arrow.activeId !== "command-result-panel-contact"
    || arrow.pageScrollY !== 0
    || arrow.resultsScrollTop <= 0
  ) {
    failures.push({
      id: "option-scroll",
      message: "option navigation pans the page instead of the result list",
      details: arrow,
    });
  }

  const restoredStateFails = (state) => (
    !state.triggerFocused
    || state.focused
    || state.bodyHasFocus
    || state.expanded !== "false"
    || state.pageScrollY !== 0
    || !state.searchTriggerVisible
    || state.navigationVisibility !== "visible"
    || state.navigationCommandClose
    || state.navigationToggleLabel !== "Открыть меню"
    || state.navigationToggleControls !== "constellation-nav-orbit"
    || state.navigationToggleExpanded !== "false"
  );

  if (restoredStateFails(dismissed)) {
    failures.push({
      id: "button-dismiss",
      message: "mobile close action does not restore the map controls",
      details: dismissed,
    });
  }

  if (restoredStateFails(restored)) {
    failures.push({
      id: "escape-restore",
      message: "Escape does not restore the map controls",
      details: restored,
    });
  }

  return failures;
};

const validateMobileSafariSplitSearchContract = ({ emulation, focused }) => {
  if (
    emulation.cssViewportHeight === mobileSafariSplitViewport.height
    && emulation.innerHeight === mobileSafariSplitViewport.visibleHeight
    && emulation.visualViewportHeight === mobileSafariSplitViewport.visibleHeight
    && focused.focused
    && focused.bodyHasFocus
    && focused.expanded === "true"
    && focused.count === 7
    && focused.geometryFits
    && focused.pageScrollY === 0
    && focused.overflowX === 0
    && focused.systemDockVisibility === "hidden"
    && focused.navigationVisibility === "hidden"
    && !focused.navigationCommandClose
    && focused.navigationToggleLabel === "Открыть меню"
    && focused.navigationToggleControls === "constellation-nav-orbit"
    && focused.navigationToggleExpanded === "false"
    && focused.focusModality === "pointer"
    && focused.activeSelected === "true"
    && focused.activeBackground === focused.inactiveBackground
  ) {
    return [];
  }

  return [{
    id: "safari-split-viewport",
    message: "search field and results do not fit Safari's split viewport",
    details: { emulation, focused },
  }];
};

const validateCompactAuthorship = (authorship) => {
  if (
    !authorship.hidden
    && authorship.overflowX === 0
    && authorship.left >= 0
    && authorship.right <= authorship.viewportWidth
    && authorship.top >= 0
    && authorship.cameraTop - authorship.bottom >= 8
    && authorship.cameraTop - authorship.bottom <= (authorship.focusedHome ? 128 : 80)
  ) {
    return [];
  }

  return [{
    id: "compact-authorship-visible",
    message: "compact authorship must stay visible, inside the viewport and clear of the map",
    details: authorship,
  }];
};

const validateAnnotationHierarchy = (hierarchy) => {
  const garage = hierarchy.garage;
  const axes = hierarchy.axes || [];
  const sharedProperties = [
    "borderBottomWidth",
    "borderLeftWidth",
    "borderRadius",
    "borderRightWidth",
    "borderTopWidth",
    "boxSizing",
    "fontSize",
    "lineHeight",
    "marginBottom",
    "marginLeft",
    "marginRight",
    "marginTop",
    "paddingBottom",
    "paddingLeft",
    "paddingRight",
    "paddingTop",
  ];
  const approximatelyEqual = (first, second, tolerance = 0.5) => (
    Math.abs(first - second) <= tolerance
  );
  const referenceAxis = axes[0];
  const axesMatch = axes.length === 4 && axes.every(axis => axis.exists
    && approximatelyEqual(axis.height, referenceAxis.height)
    && sharedProperties.every(property => axis.properties?.[property] === referenceAxis.properties?.[property]));
  const axesAreCoordinates = axesMatch && axes.every(axis =>
    axis.properties.backgroundColor === "rgba(0, 0, 0, 0)"
    && axis.properties.backdropFilter === "none"
    && ["borderRadius", "paddingBottom", "paddingLeft", "paddingRight", "paddingTop"]
      .every(property => Number.parseFloat(axis.properties[property]) === 0));
  const garageIsLarger = garage.exists && axesMatch
    && garage.height >= referenceAxis.height + 6
    && Number.parseFloat(garage.properties?.paddingTop || "0") > Number.parseFloat(referenceAxis.properties?.paddingTop || "0")
    && Number.parseFloat(garage.properties?.paddingRight || "0") > Number.parseFloat(referenceAxis.properties?.paddingRight || "0");

  if (axesAreCoordinates && hierarchy.overviewInWork && garageIsLarger && hierarchy.overflowX === 0) {
    return [];
  }

  return [{
    id: "annotation-hierarchy",
    message: "axes stay unboxed, the overview belongs inside the work section, and Garage retains its object label",
    details: hierarchy,
  }];
};

const validateMobileContactResume = (resume) => {
  if (
    resume.visible
    && resume.horizontalOverflow <= 1
    && resume.links.length === 2
    && resume.links[0].href.startsWith("https://hh.ru/resume/")
    && resume.links[1].href.startsWith("https://gorokhovatsky.notion.site/")
    && resume.links.every((link) => (
      link.lines === 1
      && link.width <= resume.containerWidth + 1
    ))
  ) {
    return [];
  }

  return [{
    id: "contact-resume-wrap",
    message: "mobile employer and detailed resume routes are missing or wrap incorrectly",
    details: resume,
  }];
};

const validateMobileMetricGroups = (metricGroups) => {
  if (
    metricGroups.has51
    && metricGroups.has67
    && metricGroups.group51?.lines === 1
    && metricGroups.group67?.lines === 1
  ) {
    return [];
  }

  return [{
    id: "metric-wrap",
    message: "Narkomfin metrics split inside thousands-separated numbers",
    details: metricGroups,
  }];
};

// WebKit hit testing includes the rectangular border box even where overflow
// clips its rounded corners. Compare rendered corner pixels against the same
// background with the shell hidden; a CSS radius alone cannot prove this.
const readRenderedFrameCorners = async (page, selector) => {
  const shell = page.locator(selector);
  const clip = await shell.boundingBox();
  // Both photographs must contain the same background. Otherwise a moving blue
  // constellation glyph can be mistaken for a square corner between captures.
  const fieldVisibility = await page.evaluate(() => {
    const field = document.querySelector('[data-signal-constellation]');
    if (!field) return null;
    const still = field.cloneNode();
    still.removeAttribute('data-signal-constellation');
    still.setAttribute('data-corner-backdrop', '');
    still.getContext('2d').drawImage(field, 0, 0);
    field.after(still);
    const visibility = field.style.visibility;
    field.style.visibility = 'hidden';
    return visibility;
  });
  let visible, background;
  try {
    visible = await page.screenshot({ clip });
    const previous = await shell.evaluate(e => {
      const value = e.style.visibility;
      e.style.visibility = 'hidden';
      return value;
    });
    try { background = await page.screenshot({ clip }); }
    finally { await shell.evaluate((e,value) => e.style.visibility=value,previous); }
  } finally {
    await page.evaluate(visibility => {
      document.querySelector('[data-corner-backdrop]')?.remove();
      const field = document.querySelector('[data-signal-constellation]');
      if (field && visibility !== null) field.style.visibility = visibility;
    }, fieldVisibility);
  }
  return page.evaluate(async ([before, after]) => {
    const read = async source => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + source;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width=image.width; canvas.height=image.height;
      const ctx=canvas.getContext('2d'); ctx.drawImage(image,0,0);
      return {width:image.width,height:image.height,pixels:ctx.getImageData(0,0,image.width,image.height).data};
    };
    const a=await read(before),b=await read(after);
    return [[1,1],[a.width-2,1],[1,a.height-2],[a.width-2,a.height-2]].map(([x,y]) => {
      const offset=(y*a.width+x)*4;
      return Math.max(...[0,1,2].map(c=>Math.abs(a.pixels[offset+c]-b.pixels[offset+c])));
    });
  }, [visible.toString('base64'), background.toString('base64')]);
};

// Browser-side geometry diagnostic shared by Chromium and WebKit.
const installMapGeometryAudit = () => {
  window.__portfolioCurveDeflection = (path) => {
    const bounds = path.ownerSVGElement.getBoundingClientRect();
    const numbers = (path.getAttribute("d") || "")
      .match(/-?\d+(?:\.\d+)?/g)?.map((value, index) => Number(value) * (index % 2 ? bounds.height : bounds.width) / 100) || [];
    if (numbers.length !== 8) return 0;
    const [startX, startY, control1X, control1Y, control2X, control2Y, endX, endY]
      = numbers;
    const deltaX = endX - startX;
    const deltaY = endY - startY;
    const length = Math.hypot(deltaX, deltaY) || 1;
    const distanceFromChord = (x, y) => Math.abs(
      deltaY * x - deltaX * y + endX * startY - endY * startX
    ) / length;
    return Math.max(
      distanceFromChord(control1X, control1Y),
      distanceFromChord(control2X, control2Y),
    ) / length;
  };
};

module.exports = {
  declineAnalyticsNotice,
  watchAnalyticsRequests,
  installMapGeometryAudit,
  readRenderedFrameCorners,
  waitForCaseLayout,
  waitForSurfaceRest,
  chromiumScenarioCatalog,
  clickMobileSearchDismissExpression,
  dispatchMobileSearchKeyExpression,
  emulateMobileSafariSplitViewportExpression,
  exposeMobileSearchDismissFallbackExpression,
  mobileMetricViewport,
  mobileSafariSplitViewport,
  mobileSearchViewport,
  openMobileSearchExpression,
  readAnnotationHierarchyExpression,
  readCompactAuthorshipExpression,
  readMaterialAuditExpression,
  readMobileContactResumeExpression,
  readMobileMetricGroupsExpression,
  readMobileSearchArrowExpression,
  readMobileSearchDismissFallbackExpression,
  readMobileSearchFocusedExpression,
  readMobileSearchRestoredExpression,
  startStaticServer,
  whoopDayFixture,
  staticAssetMimeTypes,
  validateAnnotationHierarchy,
  validateCompactAuthorship,
  validateMobileContactResume,
  validateMobileMetricGroups,
  validateMobileSafariSplitSearchContract,
  validateMobileSearchContract,
  webkitCompactScenarios,
};
