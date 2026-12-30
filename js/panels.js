import {pane, watchReading} from './pane-viewport.js';
import { getCaseSearch, loadCaseContent, loadCaseSearch, normalizeSearch } from "./case-content.js";
import { isMapPreviewActive, hideMapPreview } from "./map-media.js";
import {
  openSettingsPanel,
  trackPortfolioEvent,
} from "./analytics.js";
import { mapItems, workItems, principleItems, getMapPreviewPoster } from "./map-data.js";
import { createWorkTags } from "./work-tags.js";
import {
  applyMapLayout,
  clearMapSelection,
  exitObservation,
  getNavigableMapItems,
  inspectorClose,
  mapButtons,
  mapInspector,
  normalizeMapFilters,
  observationRoute,
  observationSteps,
  requestMapLinksRender,
  rovingMapId,
  selectMapItem,
  setApplyingUrlState,
  setInspectorOpen,
  restoreMapFocus,
  setMapFilter,
  setMapRovingId,
  setSearchRelationshipPreview,
  setTimeMode,
  startObservation,
  stopObservation,
  syncMapNodeAvailability,
  timeModeActive,
  writeUrlState,
} from "./map-engine.js";
import {
  getTabStops,
  reducedMotion,
  typographUiText,
} from "./preferences.js";
import { signalField } from "./signal-scene.js";

import {
  scrollRegionFromKey,
  clearCommandViewportPosition,
  compactCommandViewport,
  positionDetachedCommandResults,
  scheduleDetachedCommandResultsPosition,
} from "./viewport-ui.js";

const constellationNav = document.querySelector("[data-constellation-nav]");
const constellationNavToggle = document.querySelector("[data-constellation-nav-toggle]");
const constellationNavToggleLabel = document.querySelector("[data-constellation-nav-toggle-label]");
const constellationNavOrbit = document.querySelector("[data-constellation-nav-orbit]");
const constellationNavItems = Array.from(document.querySelectorAll("[data-nav-view]"));
const constellationNavHome = document.querySelector('[data-nav-view="map"]');
const compactConstellationNav = pane.media("(max-width: 900px)");
const controlConsole = document.querySelector(".control-console");
let isConstellationNavOpen = false;
let constellationNavCurrentView = "map";
const isModifiedLinkClick = event => event.currentTarget.matches("a")
  && (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);

export const syncConstellationNavInteractivity = () => {
  if (controlConsole) controlConsole.inert = document.body.hasAttribute("data-case-open")
    || (compactConstellationNav.matches && document.body.classList.contains("has-content-panel"));
  if (constellationNav) {
    constellationNav.inert = compactConstellationNav.matches && document.body.classList.contains("has-content-panel");
    constellationNav.dataset.materialActive = constellationNav.matches(".is-open")
      ? "mobile" : "none";
  }
  if (constellationNavOrbit) {
    constellationNavOrbit.inert = compactConstellationNav.matches && !isConstellationNavOpen;
  }
};

const setConstellationNavOpen = (isOpen) => {
  isConstellationNavOpen = isOpen;
  constellationNav?.classList.toggle("is-open", isOpen);
  constellationNavToggle?.setAttribute("aria-expanded", String(isOpen));
  document.body.classList.toggle("has-constellation-nav", isOpen);

  if (constellationNavToggleLabel) {
    constellationNavToggleLabel.textContent = isOpen ? "Закрыть меню" : "Открыть меню";
  }

  syncConstellationNavInteractivity();
  if (isOpen) setConstellationNavCurrent();
};

const setConstellationNavCurrent = (view = constellationNavCurrentView) => {
  constellationNavCurrentView = view;
  const mapUrl = new URL(location.href);
  for (const key of ["story", "point", "route", "step"]) mapUrl.searchParams.delete(key);
  mapUrl.hash = "map";
  constellationNavHome?.setAttribute("href", `${mapUrl.pathname}${mapUrl.search}${mapUrl.hash}`);
  const isStoryCurrent = view === "map" && document.body.classList.contains("has-story-pane");
  const storyLink = constellationNav?.querySelector(".map-story-link");
  if (isStoryCurrent) storyLink?.setAttribute("aria-current", "page");
  else storyLink?.removeAttribute("aria-current");
  constellationNavItems.forEach((item) => {
    const isCurrent = !isStoryCurrent && item.dataset.navView === view;
    item.classList.toggle("is-current", isCurrent);

    if (isCurrent) {
      item.setAttribute("aria-current", "page");
    } else {
      item.removeAttribute("aria-current");
    }
  });
};

window.addEventListener("map-story-change", () => setConstellationNavCurrent());
window.addEventListener("portfolio-url-change", () => setConstellationNavCurrent());

constellationNavToggle?.addEventListener("click", () => {
  setConstellationNavOpen(!isConstellationNavOpen);
});

// The first outside click only dismisses the menu.
pane.surface.addEventListener("click", (event) => {
  if (!compactConstellationNav.matches || !isConstellationNavOpen
    || constellationNav?.contains(event.target)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  setConstellationNavOpen(false);
  constellationNavToggle?.focus({ preventScroll: true });
}, true);

document.querySelectorAll("[data-nav-view], [data-nav-utility]").forEach((item) => {
  item.addEventListener("click", (event) => {
    if (isModifiedLinkClick(event)) return;
    setConstellationNavOpen(false);
  });
});

let navigationFocus = null;
document.addEventListener("focusin", event => {
  navigationFocus = constellationNav?.contains(event.target) ? event.target : null;
});
constellationNav?.addEventListener("focusout", event => {
  if (event.relatedTarget || (!event.target.closest("[inert]")
    && event.target.checkVisibility({ visibilityProperty: true }))) navigationFocus = null;
});
compactConstellationNav.addEventListener("change", (event) => {
  const focusedControl = document.activeElement === document.body ? navigationFocus : document.activeElement;
  const hadNavigationFocus = constellationNav?.contains(focusedControl);
  if (!event.matches) setConstellationNavOpen(false);
  else syncConstellationNavInteractivity();
  if (!hadNavigationFocus) return;
  // Restore focus after scene and popover reflow.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (compactConstellationNav.matches !== event.matches
      || ![focusedControl, document.body].includes(document.activeElement)) return;
    if (!focusedControl.closest("[inert]")
      && focusedControl.checkVisibility({ visibilityProperty: true })) {
      if (document.activeElement === document.body) focusedControl.focus({ preventScroll: true });
      return;
    }
    const stackedStory = document.body.classList.contains("has-story-pane")
      && matchMedia("(max-width: 999px)").matches;
    const visibleControl = event.matches ? constellationNavToggle
      : stackedStory ? document.querySelector("[data-close-story]")
        : constellationNavItems.find(item => item.dataset.navView === constellationNavCurrentView) || constellationNavHome;
    visibleControl?.focus({ preventScroll: true });
  }));
});
syncConstellationNavInteractivity();

const contentPanel = document.querySelector("[data-content-panel]");
const panelScrim = document.querySelector("[data-panel-scrim]");
const panelClose = document.querySelector("[data-close-panel]");
const panelTitle = document.querySelector("[data-panel-title]");
const panelIndex = document.querySelector("[data-panel-index]");
const contentPanelBody = document.querySelector(".content-panel__body");
const contentPanelHeader = document.querySelector(".content-panel__header");
const placeContentFrame = () => {
  const gap = parseFloat(getComputedStyle(contentPanelHeader).gap) || 12;
  const top = Math.ceil(contentPanelHeader.offsetTop + contentPanelHeader.offsetHeight + gap);
  contentPanel.style.setProperty("--panel-frame-top", `${top}px`);
  syncContactConsoles();
};
let contentFrameRequest = 0;
const contentFrameResize = new ResizeObserver(() => {
  if (contentFrameRequest) return;
  contentFrameRequest = requestAnimationFrame(() => { contentFrameRequest = 0; placeContentFrame(); });
});
contentFrameResize.observe(contentPanelHeader);
contentFrameResize.observe(document.querySelector(".content-panel__frame"));
window.addEventListener("resize", placeContentFrame, { passive: true });
window.addEventListener("author-presence-change", placeContentFrame);
const panelSections = Array.from(document.querySelectorAll("[data-panel-section]"));
const principlesList = document.querySelector(".principles-list");

function showPrinciples(currentId) {
  if (!principlesList.childElementCount) {
    for (const item of principleItems) {
      const row = document.createElement("a");
      row.className = "principle-row";
      row.dataset.mapPoint = item.id;
      row.href = `?point=${encodeURIComponent(item.id)}#map`;
      const number = document.createElement("span");
      number.className = "principle-row__number";
      number.textContent = item.kindLabel.split(" / ").at(-1);
      const title = document.createElement("span");
      title.className = "principle-row__title";
      const displayTitle = item.displayTitle || item.title;
      title.textContent = typographUiText(displayTitle[0] + displayTitle.slice(1).toLocaleLowerCase("ru"));
      row.append(number, title);
      const entry = document.createElement("li");
      entry.append(row);
      principlesList.append(entry);
    }
  }
  for (const row of principlesList.querySelectorAll(".principle-row")) {
    if (row.dataset.mapPoint === currentId) row.setAttribute("aria-current", "true");
    else row.removeAttribute("aria-current");
  }
  const currentNumber = principlesList.querySelector("[aria-current] .principle-row__number")?.textContent;
  return currentNumber ? `Принцип ${Number(currentNumber)} из ${principleItems.length}` : `Принципы / ${principleItems.length}`;
}

// Keep the accepted opening order; include every remaining project from the map.
const workList = document.querySelector(".work-list");
const listedWorks = new Set(Array.from(workList.querySelectorAll("[data-map-point]"), row => row.dataset.mapPoint));
for (const item of workItems) {
  if (listedWorks.has(item.id)) continue;
  const row = document.createElement("a");
  row.className = "work-row";
  row.href = `?point=${encodeURIComponent(item.id)}#map`;
  row.dataset.mapPoint = item.id;
  const parent = mapItems.find(point => point.id === item.parent);
  const context = (parent || item).label.toLocaleUpperCase("ru");
  const year = item.timeLabel || (Number.isInteger(item.timeYear) ? String(item.timeYear) : "");
  const description = item.caseStudy?.summary || (item.caseStudy?.description || item.description).split(/(?<=[.!?])\s+/)[0];
  const fields = {
    number: String(listedWorks.size + 1).padStart(2, "0"),
    title: item.caseStudy?.title || item.title,
    scope: description,
    domain: [context, year].filter(Boolean).join(" / "),
  };
  for (const [name, value] of Object.entries(fields)) {
    const span = document.createElement("span");
    span.className = `work-row__${name}`;
    span.textContent = typographUiText(value);
    row.append(span);
  }
  workList.append(row);
  listedWorks.add(item.id);
}
const workForms = { one: "работа", few: "работы", many: "работ" };
const workUnit = workForms[new Intl.PluralRules("ru").select(listedWorks.size)];
document.querySelector("[data-work-count]").textContent = `${listedWorks.size} ${workUnit}`;

// A single static preview belongs to the work link in every input mode.
for (const row of document.querySelectorAll(".work-row[data-map-point]")) {
  const item = mapItems.find(item => item.id === row.dataset.mapPoint);
  if (!item) continue;
  const tags = createWorkTags(item.id);
  if (tags) row.querySelector('.work-row__domain').before(tags);
  if (item.kind === "project") row.querySelector(".work-row__title").textContent = typographUiText(item.label);
  const poster = item.caseStudy?.previewPoster || getMapPreviewPoster(item);
  if (!poster) {
    const cover = document.createElement("span");
    cover.className = "work-row__preview work-row__preview--type";
    cover.setAttribute("aria-hidden", "true");
    cover.textContent = row.querySelector(".work-row__title").textContent;
    row.prepend(cover);
    continue;
  }
  const image = document.createElement("img");
  image.className = "work-row__preview";
  image.classList.toggle("work-row__preview--logo", item.previewKind === "logo");
  image.classList.toggle("work-row__preview--square", ["square", "squircle"].includes(item.relatedPosterShape));
  image.classList.toggle("work-row__preview--squircle", item.relatedPosterShape === "squircle");
  image.dataset.poster = poster;
  image.alt = "";
  image.width = 900;
  image.height = 600;
  image.loading = "lazy";
  image.decoding = "async";
  row.prepend(image);
}
const panelOpenButtons = Array.from(document.querySelectorAll("[data-open-panel]"));
const controlConsoleHome = document.createComment("control-console-home");

controlConsole?.before(controlConsoleHome);

const panelBackgroundRoots = [
  document.querySelector(".map-hero"),
  document.querySelector(".site-header"),
  ...document.querySelectorAll(".skip-link"),
].filter(Boolean);
const contactConsoleHomes = [".site-header", ".system-dock"].map(selector => {
  const element = document.querySelector(selector);
  const home = document.createComment("contact-console-home");
  element.before(home);
  return { element, home };
});
let activePanelView = null;
let lastPanelTrigger = null;
watchReading(contentPanelBody, scrollTop => {
  const view = activePanelView;
  if (!view || location.hash !== '#' + view) return;
  const saved = history.state?.panelPosition;
  if (scrollTop === (saved?.view === view ? saved.scrollTop : 0)) return;
  // Keep the current principle marked even after scrolling away from its row.
  const pointId = view === "principles" ? principlesList.querySelector("[aria-current]")?.dataset.mapPoint : null;
  const panelPosition = { view, scrollTop, pointId, reading: true };
  history.replaceState({ ...history.state, panelPosition }, "");
});
const panelViews = {
  work: {
    title: "Работы",
  },
  approach: {
    title: "ПОДХОД",
  },
  principles: {
    title: "Все принципы",
  },
  contact: {
    title: "СВЯЗАТЬСЯ",
  },
};

function syncContactConsoles() {
  let available = activePanelView === "contact"
    && document.body.classList.contains("has-content-panel")
    && !compactConstellationNav.matches
    && !document.body.classList.contains("has-settings-panel");
  if (available) {
    const windows = [contentPanelHeader, document.querySelector(".content-panel__frame")]
      .map(element => element.getBoundingClientRect());
    available = [".site-header", ".map-controls", ".display-control"].every(selector => {
      const box = document.querySelector(selector).getBoundingClientRect();
      return windows.every(window => box.right + 8 <= window.left || box.left - 8 >= window.right
        || box.bottom + 8 <= window.top || box.top - 8 >= window.bottom);
    });
  }
  if (available === document.body.classList.contains("has-contact-consoles")) return;
  if (!available && contactConsoleHomes.some(({ element }) => element.contains(document.activeElement))) {
    panelClose.focus({ preventScroll: true });
  }
  // Keep visible controls inside the dialog's keyboard scope, above its scrim.
  for (const { element, home } of contactConsoleHomes) {
    if (available) contentPanel.append(element);
    else home.after(element);
  }
  document.body.classList.toggle("has-contact-consoles", available);
  window.dispatchEvent(new CustomEvent("reading-surface-change"));
}
window.addEventListener("pointerup", syncContactConsoles);
document.querySelector(".system-dock").addEventListener("click", event => {
  if (document.body.classList.contains("has-contact-consoles") && event.target.closest(".map-controls button")) {
    closeContentPanel({ restoreFocus: false });
  }
}, true);

const setPanelOpen = (isOpen) => {
  if (isOpen && contentPanel && controlConsole && !contentPanel.contains(controlConsole)) {
    contentPanel.append(controlConsole);
    contentPanel.append(commandResults, commandStatus);
  }

  contentPanel?.classList.toggle("is-open", isOpen);
  contentPanel?.setAttribute("aria-hidden", String(!isOpen));

  if (contentPanel) {
    contentPanel.inert = !isOpen;
  }

  panelBackgroundRoots.forEach((element) => {
    element.inert = isOpen && !contentPanel.contains(element);
  });

  panelScrim?.classList.toggle("is-visible", isOpen);
  panelScrim?.setAttribute("aria-hidden", String(!isOpen));
  panelOpenButtons.forEach((button) => {
    button.setAttribute(
      "aria-expanded",
      String(isOpen && button.dataset.openPanel === activePanelView),
    );
  });
  document.body.classList.toggle("has-content-panel", isOpen);
  syncContactConsoles();
  syncConstellationNavInteractivity();

  if (!isOpen && controlConsole && controlConsoleHome.parentNode) {
    controlConsoleHome.parentNode.insertBefore(controlConsole, controlConsoleHome.nextSibling);
    commandResultsHome.after(commandResults, commandStatus);
  }
};

const openContentPanel = (
  view,
  trigger = null,
  {
    updateHistory = true,
    replaceHistory = false,
    position = null,
  } = {},
) => {
  const config = panelViews[view];

  if (!config) {
    return;
  }
  const fromCard = updateHistory && trigger && mapInspector.contains(trigger) && !observationRoute.active;
  if (fromCard) {
    const casePosition = {
      pointId: mapInspector.dataset.selectedMapId,
      scrollTop: mapInspector.querySelector(".case-scroll")?.scrollTop || 0,
      focus: view,
    };
    history.replaceState({ ...history.state, casePosition }, "");
  }
  if (position?.view !== view) position = null;
  contentPanel?.classList.toggle("is-restoring-position", Boolean(position));
  if (observationRoute.active) stopObservation({ updateHistory: false });

  if (view === "work") {
    loadCaseContent().catch(() => {});
    // A translated panel can be inside the browser's lazy-loading margin.
    for (const image of contentPanel.querySelectorAll("img.work-row__preview[data-poster]")) {
      image.src = image.dataset.poster;
      delete image.dataset.poster;
    }
  }
  let indexLabel = config.title;
  if (view === "principles") {
    const params = new URLSearchParams(location.search);
    indexLabel = showPrinciples(position?.pointId || params.get("point") || params.get("preview"));
  }
  activePanelView = view;
  lastPanelTrigger = trigger && !fromCard ? trigger
    : position && lastPanelTrigger?.dataset.openPanel === view ? lastPanelTrigger
    : view === "work" && compactConstellationNav.matches ? document.querySelector(".mobile-first-cases")
    : constellationNavItems.find(item => item.dataset.navView === view);
  contentPanel?.setAttribute("data-view", view);
  signalField?.setAttribute("data-camera-view", view);
  setConstellationNavCurrent(view);
  setConstellationNavOpen(false);
  panelSections.forEach((section) => {
    section.hidden = section.dataset.panelSection !== view;
  });
  if (panelTitle) {
    panelTitle.textContent = typographUiText(config.title);
  }

  if (panelIndex) {
    const navItem = constellationNavItems.find(item => item.dataset.navView === view);
    panelIndex.textContent = navItem ? `${navItem.dataset.navIndex} / ${navItem.querySelector(".constellation-nav__label").textContent}` : indexLabel;
  }

  hideMapPreview({ immediate: true });
  clearMapSelection();
  setPanelOpen(true);
  placeContentFrame();
  contentPanelBody?.scrollTo({ top: position?.scrollTop || 0, behavior: "auto" });

  if (updateHistory) {
    trackPortfolioEvent("panel_open", {
      panel_id: view,
      source: "navigation",
    });
    writeUrlState(
      view === "principles" ? { hash: "#principles" } : {
        ...(window.matchMedia('(max-width: 999px)').matches ? { story: null } : {}),
        point: null,
        route: null,
        step: null,
        hash: `#${view}`,
      },
      { replace: replaceHistory },
    );
    window.history.replaceState({
      ...history.state, panelPosition: position,
      panelEntry: replaceHistory ? null : location.href,
    }, "", location.href);
  }

  const pending = new AbortController();
  for (const type of ["wheel", "pointerdown", "touchstart", "keydown"]) {
    contentPanel.addEventListener(type, () => pending.abort(), { signal: pending.signal, passive: true });
  }
  const restorePanelEntry = () => window.requestAnimationFrame(() => {
    if (pending.signal.aborted) return;
    pending.abort();
    if (activePanelView !== view) return;
    placeContentFrame();
    contentPanelBody?.scrollTo({ top: position?.scrollTop || 0, behavior: "auto" });
    if (document.activeElement?.closest("[data-command-form], [data-command-results]")) return;
    const sourceRow = position?.pointId && contentPanelBody?.querySelector(
      `[data-panel-section="${view}"] [data-map-point="${CSS.escape(position.pointId)}"]`,
    );
    const heading = view === "principles" && document.getElementById("principles-title");
    const launch = position?.overview && view === "work" && workOverview;
    const target = position?.reading ? contentPanelBody : sourceRow || launch || heading || panelClose;
    target?.focus({ preventScroll: true });
  });
  // Chromium resets fragment-navigation focus after DOMContentLoaded. Initial
  // route focus belongs after that native step; later navigation stays immediate.
  if (document.readyState === "complete") restorePanelEntry();
  else window.addEventListener("load", restorePanelEntry, { once: true });
};

const closeContentPanel = (
  {
    restoreFocus = true,
    updateHistory = true,
  } = {},
) => {
  if (!activePanelView) {
    return;
  }
  if (updateHistory && restoreFocus && history.state?.panelEntry === location.href) {
    history.back();
    return;
  }
  if (activePanelView === "principles" && updateHistory) {
    // A shared list URL opens without an in-site history entry.
    const url = new URL(location.href);
    if (url.searchParams.has("point") || url.searchParams.has("preview")) {
      url.hash = "map";
      location.replace(url.href);
      return;
    }
  }

  setPanelOpen(false);
  activePanelView = null;
  contentPanel?.removeAttribute("data-view");
  signalField?.removeAttribute("data-camera-view");
  setConstellationNavCurrent("map");

  if (updateHistory) {
    writeUrlState({ hash: null }, { replace: true });
  }

  if (restoreFocus) {
    if (compactConstellationNav.matches && lastPanelTrigger?.matches(".mobile-first-cases")) {
      requestAnimationFrame(() => lastPanelTrigger?.focus({ preventScroll: true }));
      return;
    }
    const navigationTrigger = lastPanelTrigger instanceof HTMLElement
      && lastPanelTrigger.closest("[data-constellation-nav-orbit]");
    if (!(lastPanelTrigger instanceof HTMLElement) || lastPanelTrigger === document.body
      || !lastPanelTrigger.isConnected || (!navigationTrigger && (lastPanelTrigger.closest('[inert]')
        || !lastPanelTrigger.getClientRects().length || getComputedStyle(lastPanelTrigger).visibility === 'hidden'))) {
      lastPanelTrigger = compactConstellationNav.matches ? constellationNavToggle : constellationNavHome;
    }
    const triggerIsInCompactNavigation = compactConstellationNav.matches
      && Boolean(lastPanelTrigger.closest("[data-constellation-nav-orbit]"));

    if (triggerIsInCompactNavigation) {
      setConstellationNavOpen(true);
    }

    lastPanelTrigger.focus({ preventScroll: true });
  }
};

const workOverview = document.querySelector("[data-start-observation]");
// Date of publication on this map, independent of when the work began.
// One brief trace for a recent change, no perpetual animation.
const today = Date.now();
function recent(date, days) {
  const age = (today - Date.parse(date)) / 86400000;
  return age >= 0 && age < days;
}
for (const item of mapItems) {
  const fresh = recent(item.mapAddedOn, 30);
  if (!fresh && !recent(item.mapUpdatedOn, 14)) continue;
  const button = mapButtons.get(item.id);
  if (!button) continue;
  const trace = document.createElement("i");
  trace.setAttribute("aria-hidden", "true");
  trace.className = fresh ? "map-trace is-new" : "map-trace";
  button.append(trace);
}

const mapOverview = document.querySelector("[data-start-map-observation]");
function launchOverview(source) {
  const view = activePanelView;
  if (view) {
    const panelPosition = { view, scrollTop: contentPanelBody.scrollTop, overview: source === "work" };
    history.replaceState({ ...history.state, panelPosition }, "");
    closeContentPanel({ restoreFocus: false, updateHistory: false });
  }
  startObservation({ source, view });
  requestAnimationFrame(() => inspectorClose.focus());
}
mapOverview.addEventListener("click", () => launchOverview("map"));
workOverview.addEventListener("click", () => launchOverview("work"));
observationRoute.setExitHandler(() => {
  openContentPanel("work", null, { replaceHistory: true, position: { view: "work", overview: true } });
});

const openPointFromContentPanel = (pointId, sourceRow = null) => {
  const origin = activePanelView ? {
    view: activePanelView,
    scrollTop: contentPanelBody?.scrollTop || 0,
    pointId: sourceRow?.dataset.mapPoint || null,
  } : null;
  if (origin) {
    window.history.replaceState({ ...history.state, panelPosition: origin }, "", location.href);
    closeContentPanel({ restoreFocus: false, updateHistory: false });
  }
  setTimeMode(false, { updateHistory: false });
  setMapFilter("all", { updateHistory: false });
  selectMapItem(pointId, { reveal: true, updateHistory: false });
  writeUrlState({
    point: pointId, route: null, step: null, view: null, filter: null, hash: "#map",
    preview: null,
  });
  window.requestAnimationFrame(() => inspectorClose?.focus());
};

document.querySelector("[data-map-link]").addEventListener("click", event => {
  if (!observationRoute.active || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const point = new URL(event.currentTarget.href).searchParams.get("point");
  if (!mapButtons.has(point)) return;
  event.preventDefault();
  stopObservation({ updateHistory: false });
  selectMapItem(point, { reveal: true });
});

// Return to the existing list when the principle was opened there.
document.addEventListener("click", event => {
  const link = event.target.closest?.("a[data-open-principles]");
  if (!link || event.defaultPrevented || event.button !== 0
    || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  event.preventDefault();
  const origin = history.state?.panelPosition;
  if (mapInspector.contains(link) && origin?.view === "principles"
    && origin.pointId === mapInspector.dataset.selectedMapId && history.state.cardEntry === origin.pointId) {
    history.back();
    return;
  }
  openContentPanel("principles", link);
});

panelOpenButtons.forEach((button) => {
  button.setAttribute("aria-controls", "content-panel");
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-haspopup", "dialog");
  button.addEventListener("click", (event) => {
    if (isModifiedLinkClick(event)) return;
    event.preventDefault();
    openContentPanel(button.dataset.openPanel, button);
  });
});

contentPanel?.addEventListener("keydown", (event) => {
  if (event.key !== "Tab" || !activePanelView) {
    return;
  }

  const focusableElements = getTabStops(contentPanel);
  const firstFocusable = focusableElements[0];
  const lastFocusable = focusableElements.at(-1);

  if (!firstFocusable || !lastFocusable) {
    event.preventDefault();
    panelClose?.focus();
    return;
  }

  if (event.shiftKey && document.activeElement === firstFocusable) {
    event.preventDefault();
    lastFocusable.focus();
  } else if (!event.shiftKey && document.activeElement === lastFocusable) {
    event.preventDefault();
    firstFocusable.focus();
  }
});

contentPanelBody?.addEventListener("keydown", (event) => {
  scrollRegionFromKey(event, contentPanelBody, reducedMotion.matches);
});

panelClose?.addEventListener("click", () => closeContentPanel());
panelScrim?.addEventListener("click", () => closeContentPanel());

contentPanelBody?.addEventListener("click", (event) => {
  const caseLink = event.target.closest?.(".work-row[data-map-point], .principle-row[data-map-point]");

  if (
    !caseLink
    || event.defaultPrevented
    || event.button !== 0
    || event.metaKey
    || event.ctrlKey
    || event.shiftKey
    || event.altKey
  ) {
    return;
  }

  const pointId = caseLink.dataset.mapPoint;

  if (!mapButtons.has(pointId)) {
    return;
  }

  event.preventDefault();
  trackPortfolioEvent("point_open", {
    point_id: pointId,
    source: activePanelView === "principles" ? "principles" : "cases",
  });
  openPointFromContentPanel(pointId, caseLink);
});

mapInspector?.querySelector("[data-map-related]")?.addEventListener("click", (event) => {
  const link = event.target.closest("a.map-related__item");
  if (!link || event.defaultPrevented || event.button !== 0
    || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const pointId = new URL(link.href, location.href).searchParams.get("point");
  if (!mapButtons.has(pointId)) return;
  event.preventDefault();
  const pane = mapInspector.querySelector(".case-scroll");
  const position = {
    pointId: mapInspector.dataset.selectedMapId,
    scrollTop: pane?.scrollTop || 0,
    relatedPointId: pointId,
    relatedOffset: pane && !mapInspector.querySelector("[data-case-load-state]").hidden
      ? link.getBoundingClientRect().top - pane.getBoundingClientRect().top : null,
  };
  window.history.replaceState({ ...history.state, casePosition: position }, "", location.href);
  setTimeMode(false, { updateHistory: false });
  setMapFilter("all", { updateHistory: false });
  selectMapItem(pointId, { reveal: true, updateHistory: false });
  writeUrlState({ point: pointId, view: null, filter: null });
  window.history.replaceState({ ...history.state, casePosition: null }, "", location.href);
});

constellationNavHome?.addEventListener("click", (event) => {
  if (isModifiedLinkClick(event)) return;
  event.preventDefault();
  const isStoryOpen = document.body.classList.contains("has-story-pane");
  setConstellationNavCurrent("map");
  const returnUrl = constellationNavHome.href;
  if (activePanelView) {
    closeContentPanel({ restoreFocus: false, updateHistory: false });
  }
  if (observationRoute.active) stopObservation({ updateHistory: false, closeInspector: true });
  setInspectorOpen(false);

  if (isStoryOpen) {
    window.dispatchEvent(new CustomEvent("map-story-map-return", {
      detail: { trigger: constellationNavHome, animate: event.detail > 0, returnUrl },
    }));
  } else {
    if (new URL(returnUrl).href !== location.href) {
      writeUrlState({ story: null, point: null, route: null, step: null, hash: "#map" });
    }
    document.getElementById("map")?.focus({ preventScroll: true });
  }
});

const commandForm = document.querySelector("[data-command-form]");
const commandInput = document.querySelector("[data-command-input]");
if (history.state?.query) commandInput.value = history.state.query;
const commandResults = document.querySelector("[data-command-results]");
const commandStatus = document.querySelector("[data-command-status]");
const commandResultsHome = document.createComment("command-results-home");
commandResults?.before(commandResultsHome);
const commandSubmit = commandForm?.querySelector(".command-dock__submit");
const syncCommandFocusViewport = () => {
  const usesFocusedMobileLayout = compactCommandViewport.matches
    && commandForm?.classList.contains("is-open");

  document.body.classList.toggle(
    "has-command-focus",
    usesFocusedMobileLayout,
  );

  if (!usesFocusedMobileLayout) {
    clearCommandViewportPosition();
  }

  scheduleDetachedCommandResultsPosition();
};
const compactMapFrame = pane.media("(max-width: 900px)");
let mobileMapFrame = 0;
const syncMobileMapFrame = () => {
  window.cancelAnimationFrame(mobileMapFrame);
  mobileMapFrame = window.requestAnimationFrame(measureMobileMapFrame);
};
const measureMobileMapFrame = () => {
    if (!signalField || !commandForm || commandForm.classList.contains("is-open")) {
      return;
    }

    if (!compactMapFrame.matches) {
      [
        "--mobile-map-reserve",
        "--mobile-map-top",
        "--mobile-map-center-y",
        "--mobile-map-y-scale",
        "--mobile-horizon-top",
        "--mobile-time-scale",
      ].forEach((property) => signalField.style.removeProperty(property));
      return;
    }

    const mapBounds = signalField.getBoundingClientRect();
    const searchBounds = (document.querySelector(".mobile-first-dock") || commandForm).getBoundingClientRect();

    if (!mapBounds.height || !searchBounds.height) {
      return;
    }

    /* The lower controls define the actual edge of the usable map. On short
       screens a small part of the optical field may continue behind the
       material, but interactive content stays in the clear stage above it. */
    const shortScreenPressure = Math.max(
      0,
      Math.min(1, (700 - mapBounds.height) / 132),
    );
    const controlClearance = Math.max(0, mapBounds.bottom - searchBounds.top);
    const stageGap = 14;
    const lowerOverscan = 26 * shortScreenPressure;
    const authorBottom = document.querySelector(".site-header")?.getBoundingClientRect().bottom || 48;
    const cameraTop = Math.max(48, authorBottom - mapBounds.top + (document.body.classList.contains("has-full-mobile-map") ? 58 : 14));
    const cameraReserve = Math.max(
      52,
      controlClearance + stageGap - lowerOverscan,
    );
    const cameraCenter = cameraTop
      + (mapBounds.height - cameraReserve - cameraTop) / 2;
    const usableStageHeight = Math.max(
      0,
      searchBounds.top - mapBounds.top - stageGap - cameraTop,
    );
    const stageAspect = usableStageHeight / Math.max(1, mapBounds.width);
    const viewportTallProgress = Math.max(
      0,
      Math.min(1, (stageAspect - 1.35) / 0.45),
    );
    const screenAspect = window.screen.height > window.screen.width
      ? window.screen.height / Math.max(1, window.screen.width)
      : 1;
    const screenTallProgress = Math.max(
      0,
      Math.min(1, (screenAspect - 1.78) / 0.34),
    );
    const tallStageProgress = Math.max(
      viewportTallProgress,
      screenTallProgress,
    );
    const mapYScale = 1 + 0.16 * tallStageProgress;
    const cameraHeight = Math.max(1, mapBounds.height - cameraReserve - cameraTop);
    const horizonTop = Math.min(85 + 8 * tallStageProgress,
      (searchBounds.top - mapBounds.top - cameraTop - 16) / cameraHeight * 100);
    const timeScale = 1.18 - 0.04 * shortScreenPressure;

    signalField.style.setProperty(
      "--mobile-map-reserve",
      `${cameraReserve.toFixed(2)}px`,
    );
    signalField.style.setProperty(
      "--mobile-map-top",
      `${cameraTop.toFixed(2)}px`,
    );
    signalField.style.setProperty(
      "--mobile-map-center-y",
      `${cameraCenter.toFixed(2)}px`,
    );
    signalField.style.setProperty(
      "--mobile-map-y-scale",
      mapYScale.toFixed(3),
    );
    signalField.style.setProperty(
      "--mobile-horizon-top",
      `${horizonTop.toFixed(2)}%`,
    );
    signalField.style.setProperty(
      "--mobile-time-scale",
      timeScale.toFixed(3),
    );
    requestMapLinksRender();
};
// Resolve the initial map with the mounted header and controls before revealing it.
window.addEventListener("DOMContentLoaded", () => {
  if (!timeModeActive && !compactMapFrame.matches) return;
  if (compactMapFrame.matches) measureMobileMapFrame();
  applyMapLayout();
}, { once: true, capture: true });
const syncCommandPlaceholder = () => {
  if (commandInput) {
    commandInput.placeholder = compactConstellationNav.matches
      ? "Найти…"
      : "Найти или\u00a0открыть…";
  }
};

compactConstellationNav.addEventListener("change", syncCommandPlaceholder);
syncCommandPlaceholder();
compactCommandViewport.addEventListener?.("change", () => {
  syncCommandFocusViewport();
});
compactMapFrame.addEventListener?.("change", syncMobileMapFrame);
window.addEventListener("resize", syncMobileMapFrame, { passive: true });
window.addEventListener("pageshow", syncMobileMapFrame, { passive: true });
pane.visualViewport?.addEventListener("resize", syncMobileMapFrame, {
  passive: true,
});
const authorship = document.querySelector(".site-header");
if (authorship) new ResizeObserver(syncMobileMapFrame).observe(authorship);
document.fonts?.ready.then(syncMobileMapFrame);
syncMobileMapFrame();

let currentCommandResults = [];
let activeCommandIndex = -1;

const setCommandStatus = (message = "") => {
  if (!commandStatus) {
    return;
  }

  commandStatus.textContent = message;
  commandStatus.hidden = !message;
  commandStatus.classList.toggle("is-open", Boolean(message));

  if (message) {
    positionDetachedCommandResults();
  }
};

const tokenizeSearch = (value) => normalizeSearch(value).split(" ").filter(Boolean);
// A project name inherits the spellings of its institution, e.g. «Сайт Эйхаус».
const mapSearchNames = new Map(mapItems.map(item => {
  const parent = item.parent && mapItems.find(point => point.id === item.parent);
  const names = [item.label, item.mapLabel, item.title, ...(item.searchAliases || [])];
  if (parent?.searchAliases && item.label.includes(parent.label)) {
    for (const alias of parent.searchAliases) names.push(item.label.replace(parent.label, alias));
  }
  return [item.id, names];
}));
const getMapItemSearchFields = (item) => {
  return [
    ...mapSearchNames.get(item.id),
    item.caseStudy?.title,
    item.caseStudy?.summary,
    item.meta,
    item.kindLabel,
    item.description,
    getCaseSearch()?.[item.id],
  ];
};
const scoreSearchCandidate = ({
  intents = "",
  primary = [],
  fields = [],
}, query) => {
  const tokens = tokenizeSearch(query);
  const haystack = normalizeSearch(fields.join(" "));

  if (!tokens.every((token) => haystack.includes(token))) {
    return -1;
  }

  const intentTokens = tokenizeSearch(intents);
  const normalizedPrimary = primary.map(normalizeSearch);

  if (tokens.every((token) => intentTokens.includes(token))) {
    return 700;
  }
  if (normalizedPrimary.includes(query)) {
    return 600;
  }
  if (normalizedPrimary.some((field) => field.includes(query))) {
    return 500;
  }
  if (normalizedPrimary.some((field) => tokens.every((token) => field.includes(token)))) {
    return 450;
  }

  return haystack.includes(query) ? 400 : 300;
};

const commandViews = [
  {
    type: "action",
    id: "observation",
    title: "КОРОТКИЙ ОБЗОР",
    meta: "САЙТЫ В ДЕЙСТВИИ / 3 МИНУТЫ",
    intents: "сеанс наблюдения обзор экскурсия маршрут",
    keywords: "сеанс наблюдение маршрут обзор экскурсия 60 секунд минута",
  },
  {
    type: "action",
    id: "time",
    title: "ХРОНОЛОГИЯ",
    meta: "ОПЫТ / 2010—2026 / ГОДОВЫЕ ОРБИТЫ",
    intents: "хронология время таймлайн",
    keywords: "время годы хронология таймлайн орбиты",
  },
  {
    type: "action",
    id: "settings",
    title: "НАСТРОЙКИ САЙТА",
    meta: "ТЕМА / ДВИЖЕНИЕ / КОНТРАСТ / АНАЛИТИКА",
    intents: "настройки сайт экран тема светлая темная движение контраст аналитика приватность метрика",
    keywords: "анимация доступность яндекс вебвизор cookie согласие",
  },
  {
    type: "panel",
    id: "work",
    title: "РАБОТЫ",
    meta: "ВСЕ РАБОТЫ / 2012—2026",
    intents: "кейсы проекты работы портфолио",
    keywords: "кейсы проекты работы портфолио работодатель результаты вклад задача роль сайты",
  },
  {
    type: "panel",
    id: "approach",
    title: "КАК Я РАБОТАЮ",
    meta: "ИССЛЕДОВАНИЕ → ФОРМА → КООРДИНАЦИЯ → РЕАЛИЗАЦИЯ",
    intents: "подход метод процесс",
    keywords: "подход метод процесс принципы работа approach how",
  },
  {
    type: "panel",
    id: "principles",
    searchOnly: true,
    title: panelViews.principles.title,
    meta: "ПОДХОД К РАБОТЕ",
    intents: "принципы",
    keywords: "список принципов",
  },
  {
    type: "panel",
    id: "contact",
    title: "СВЯЗАТЬСЯ",
    meta: "МОСКВА / УДАЛЁННО / ПОЧТА",
    intents: "связаться контакт почта",
    keywords: "контакт почта написать связаться contact email",
  },
];

const setCommandOpen = (isOpen) => {
  if (isOpen) {
    setCommandStatus("");
    if (compactCommandViewport.matches && isConstellationNavOpen) setConstellationNavOpen(false);
  }

  const hasResults = isOpen && currentCommandResults.length > 0;
  commandForm?.classList.toggle("is-open", isOpen);
  commandResults?.classList.toggle("is-open", hasResults);
  commandInput?.setAttribute("aria-expanded", String(hasResults));
  commandResults?.setAttribute("aria-hidden", String(!hasResults));
  commandSubmit?.setAttribute(
    "aria-label",
    isOpen ? "Закрыть поиск" : "Открыть результат",
  );
  syncCommandFocusViewport();
  positionDetachedCommandResults();
  if (!isOpen) syncMobileMapFrame();

  if (commandResults) {
    commandResults.inert = !hasResults;
  }

  if (!isOpen) {
    setSearchRelationshipPreview(null);
    // Keep the draft, but never leave map points disabled by a closed search.
    clearSearchHighlight();
    commandInput?.removeAttribute("aria-activedescendant");
  }
};

const setActiveCommandResult = (index) => {
  const resultButtons = Array.from(commandResults?.querySelectorAll(".command-result") || []);

  if (!currentCommandResults.length || !resultButtons.length) {
    activeCommandIndex = -1;
    setSearchRelationshipPreview(null);
    commandInput?.removeAttribute("aria-activedescendant");
    return;
  }

  activeCommandIndex = (index + currentCommandResults.length) % currentCommandResults.length;

  resultButtons.forEach((button, buttonIndex) => {
    const isActive = buttonIndex === activeCommandIndex;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-selected", String(isActive));
  });

  const activeButton = resultButtons[activeCommandIndex];

  if (activeButton && commandResults) {
    commandInput?.setAttribute("aria-activedescendant", activeButton.id);
    const buttonTop = activeButton.offsetTop;
    const buttonBottom = buttonTop + activeButton.offsetHeight;
    const visibleTop = commandResults.scrollTop;
    const visibleBottom = visibleTop + commandResults.clientHeight;

    if (buttonTop < visibleTop) {
      commandResults.scrollTop = buttonTop;
    } else if (buttonBottom > visibleBottom) {
      commandResults.scrollTop = buttonBottom - commandResults.clientHeight;
    }
  }

  const activeResult = currentCommandResults[activeCommandIndex];
  setSearchRelationshipPreview(
    activeResult?.type === "node" ? activeResult.id : null,
  );
};

const clearSearchHighlight = () => {
  mapButtons.forEach((button) => button.classList.remove("is-search-miss"));
  syncMapNodeAvailability();
};

const applySearchHighlight = (query) => {
  const normalizedQuery = normalizeSearch(query);

  if (!normalizedQuery) {
    clearSearchHighlight();
    return;
  }

  mapItems.forEach((item) => {
    mapButtons.get(item.id)?.classList.toggle(
      "is-search-miss",
      scoreSearchCandidate({ fields: getMapItemSearchFields(item) }, normalizedQuery) < 0,
    );
  });

  syncMapNodeAvailability();
  const navigableItems = getNavigableMapItems();

  if (!navigableItems.some((item) => item.id === rovingMapId) && navigableItems[0]) {
    setMapRovingId(navigableItems[0].id);
  }
};

const makeNodeCommandResult = (item) => ({
  type: "node",
  id: item.id,
  title: item.label,
  meta: item.meta,
});

const getCommandResults = (query) => {
  const normalizedQuery = normalizeSearch(query);

  if (!normalizedQuery) {
    const garage = mapItems.find((item) => item.id === "garage");
    return [
      ...(garage ? [makeNodeCommandResult(garage)] : []),
      ...commandViews.filter(view => !view.searchOnly),
    ];
  }

  const candidates = [
    ...mapItems.map((item, index) => ({
      result: makeNodeCommandResult(item),
      order: index,
      score: scoreSearchCandidate({
        primary: mapSearchNames.get(item.id),
        fields: getMapItemSearchFields(item),
      }, normalizedQuery),
    })),
    ...commandViews.map((view, index) => ({
      result: view,
      order: mapItems.length + index,
      score: scoreSearchCandidate({
        intents: view.intents,
        primary: [view.title],
        fields: [view.title, view.meta, view.keywords, view.intents],
      }, normalizedQuery),
    })),
  ];

  return candidates
    .filter(({ score }) => score >= 0)
    .sort((left, right) => right.score - left.score || left.order - right.order)
    .slice(0, 7)
    .map(({ result }) => result);
};

const renderCommandResults = (query = "", selected = null) => {
  if (!commandResults) {
    return;
  }

  const results = getCommandResults(query);
  const grouped = new Map();
  results.forEach(result => {
    const group = result.type === "node" ? "Точки карты" : "Разделы";
    if (!grouped.has(group)) grouped.set(group, []);
    grouped.get(group).push(result);
  });
  currentCommandResults = [...grouped.values()].flat();
  activeCommandIndex = -1;
  commandInput?.removeAttribute("aria-activedescendant");
  commandResults.replaceChildren();
  setCommandStatus("");

  if (!currentCommandResults.length) {
    setSearchRelationshipPreview(null);
    setCommandOpen(true);
    setCommandStatus("Ничего не\u00a0нашлось — попробуйте другое слово");
    return;
  }

  const resultGroups = new Map();
  if (grouped.size > 1) {
    [...grouped.keys()].forEach((name, index) => {
      const group = document.createElement("div");
      const heading = document.createElement("div");
      heading.id = `command-group-${index}`;
      heading.className = "command-results__heading";
      heading.textContent = name;
      group.setAttribute("role", "group");
      group.setAttribute("aria-labelledby", heading.id);
      group.append(heading);
      commandResults.append(group);
      resultGroups.set(name, group);
    });
  }
  currentCommandResults.forEach((result) => {
    const button = document.createElement("button");
    const title = document.createElement("span");
    const meta = document.createElement("span");

    button.type = "button";
    button.className = "command-result";
    button.id = `command-result-${result.type}-${result.id}`;
    button.tabIndex = -1;
    button.dataset.resultType = result.type;
    button.dataset.resultId = result.id;
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", "false");

    title.textContent = typographUiText(result.title);
    meta.textContent = typographUiText(result.meta);
    button.append(title, meta);
    const group = result.type === "node" ? "Точки карты" : "Разделы";
    (resultGroups.get(group) || commandResults).append(button);
  });

  const selectedIndex = selected ? currentCommandResults.findIndex(result =>
    result.type === selected.type && result.id === selected.id) : -1;
  setActiveCommandResult(Math.max(0, selectedIndex));
  setCommandOpen(true);
};

const runCommandResult = (result) => {
  if (!result) {
    return;
  }

  const hadSearchQuery = Boolean(normalizeSearch(commandInput?.value || ""));
  history.replaceState({ ...history.state, query: commandInput.value, searchTarget: result.id }, "");

  if (result.type === "node") {
    trackPortfolioEvent("point_open", {
      point_id: result.id,
      source: "search",
    });
    openPointFromContentPanel(result.id);
  } else if (result.type === "panel") {
    openContentPanel(result.id, commandInput);
  } else if (result.id === "observation") {
    launchOverview("search");
  } else if (result.id === "time") {
    closeContentPanel({ restoreFocus: false, updateHistory: false });
    setTimeMode(true);
  } else if (result.id === "settings") {
    const settingsQuery = normalizeSearch(commandInput?.value || "");
    let settingsSection = "settings";

    if (settingsQuery.includes("движ")) {
      settingsSection = "motion";
    } else if (settingsQuery.includes("контраст")) {
      settingsSection = "contrast";
    } else if (/аналит|приват|метрик|яндекс|вебвизор|cookie|согласи/.test(settingsQuery)) {
      settingsSection = "analytics";
    }

    openSettingsPanel({
      trigger: commandInput,
      section: settingsSection,
    });
  }

  if (hadSearchQuery) {
    trackPortfolioEvent("search_success", {
      result_id: result.id,
      result_type: result.type,
    });
  }

  setCommandOpen(false);
  commandInput?.blur();
};

let searchRequest = 0;
const refreshCommandSearch = async () => {
  const request = ++searchRequest;
  applySearchHighlight(commandInput.value);
  renderCommandResults(commandInput.value);
  if (!commandInput.value.trim() || getCaseSearch()) return true;
  if (!currentCommandResults.length) setCommandStatus("Загружается поиск…");
  try { await loadCaseSearch(); }
  catch {
    if (request === searchRequest && commandForm.classList.contains("is-open") && !currentCommandResults.length)
      setCommandStatus("Не удалось загрузить описания для поиска. Повторите запрос.");
    return false;
  }
  if (request !== searchRequest || !commandForm.classList.contains("is-open")) return false;
  const selected = currentCommandResults[activeCommandIndex];
  applySearchHighlight(commandInput.value);
  renderCommandResults(commandInput.value, selected);
  return true;
};

const openSelectedCommand = async () => {
  if (!commandForm.classList.contains("is-open")) renderCommandResults(commandInput.value);
  const selected = currentCommandResults[activeCommandIndex] || currentCommandResults[0];
  if (selected) {
    runCommandResult(selected);
  } else if (!getCaseSearch() && await refreshCommandSearch()) {
    runCommandResult(currentCommandResults[activeCommandIndex] || currentCommandResults[0]);
  }
};

commandInput?.addEventListener("focus", () => {
  if (observationRoute.active) stopObservation();
  hideMapPreview({ immediate: true });
  setInspectorOpen(false);
  refreshCommandSearch();
});

commandInput?.addEventListener("input", () => {
  history.replaceState({ ...history.state, query: commandInput.value }, "");
  refreshCommandSearch();
});

commandInput?.addEventListener("keydown", async (event) => {
  if (event.key === "Enter" && !event.isComposing) {
    event.preventDefault();
    await openSelectedCommand();
    return;
  }

  if (!["ArrowDown", "ArrowUp"].includes(event.key)) {
    return;
  }

  event.preventDefault();
  document.documentElement.dataset.focusModality = 'keyboard';

  if (!commandForm?.classList.contains("is-open")) {
    renderCommandResults(commandInput.value);
  }

  if (!currentCommandResults.length) {
    return;
  }

  setActiveCommandResult(activeCommandIndex + (event.key === "ArrowDown" ? 1 : -1));
});

commandInput?.addEventListener("blur", () => {
  window.setTimeout(() => {
    if (commandForm?.contains(document.activeElement)) {
      syncCommandFocusViewport();
      return;
    }

    setCommandOpen(false);
    setCommandStatus("");
    syncCommandFocusViewport();
  }, 120);
});

commandSubmit?.addEventListener("click", (event) => {
  if (!commandForm?.classList.contains("is-open")) {
    return;
  }

  event.preventDefault();
  setCommandOpen(false);
  setCommandStatus("");
  if (compactCommandViewport.matches) document.querySelector("[data-spatial-search]")?.focus({ preventScroll: true });
});

commandResults?.addEventListener("pointerdown", (event) => {
  if (event.pointerType === 'mouse') event.preventDefault();
});

let commandPointerPosition = '';
commandResults?.addEventListener('pointerleave', event => { commandPointerPosition = `${event.clientX}:${event.clientY}`; });
commandResults?.addEventListener("pointermove", (event) => {
  const position = `${event.clientX}:${event.clientY}`;
  if (position === commandPointerPosition) return;
  commandPointerPosition = position;
  document.documentElement.dataset.focusModality = 'pointer';
  const button = event.target.closest(".command-result");

  if (!button) {
    return;
  }

  const resultButtons = Array.from(commandResults.querySelectorAll(".command-result"));
  const resultIndex = resultButtons.indexOf(button);

  if (resultIndex >= 0 && resultIndex !== activeCommandIndex) {
    setActiveCommandResult(resultIndex);
  }
});

commandResults?.addEventListener("click", (event) => {
  const button = event.target.closest(".command-result");

  if (!button) {
    return;
  }

  runCommandResult(currentCommandResults.find((result) => (
    result.type === button.dataset.resultType && result.id === button.dataset.resultId
  )));
});

commandForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  await openSelectedCommand();
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || document.querySelector("[data-settings-panel][open]")) {
    return;
  }

  if (
    document.activeElement === commandInput
    || commandForm?.classList.contains("is-open")
  ) {
    event.preventDefault();
    setCommandOpen(false);
    setCommandStatus("");
    if (compactCommandViewport.matches) document.querySelector("[data-spatial-search]")?.focus({ preventScroll: true });
    // Preserve the query and a visible keyboard position after closing results.
    syncCommandFocusViewport();
  } else if (isMapPreviewActive()) {
    hideMapPreview({ immediate: true });
  } else if (observationRoute.active) {
    exitObservation();
  } else if (isConstellationNavOpen) {
    setConstellationNavOpen(false);
    constellationNavToggle?.focus();
  } else if (activePanelView) {
    closeContentPanel();
  } else if (mapInspector?.classList.contains("is-open")) {
    inspectorClose?.click();
  } else {
    setCommandOpen(false);
    setCommandStatus("");
    commandInput?.blur();
  }
});

const applyUrlState = () => {
  setApplyingUrlState(true);

  try {
    const url = new URL(window.location.href);
    // Old story bookmarks open the map without adding a second history entry.
    if (url.searchParams.has("atlas")) {
      for (const key of ["atlas", "frame", "year"]) url.searchParams.delete(key);
      window.history.replaceState(window.history.state, "", url);
    }
    // Preserve published point and mobile-preview links after the slug rename.
    let hasLegacyPoint = false;
    for (const key of ["point", "preview"]) {
      if (url.searchParams.get(key) === "parfyonov") {
        url.searchParams.set(key, "parfenov");
        hasLegacyPoint = true;
      }
    }
    if (hasLegacyPoint) window.history.replaceState(window.history.state, "", url);
    // Old mobile links can name the summary alone or both it and the full card.
    const preview = url.searchParams.get("preview");
    if (preview && (url.searchParams.has("point") || preview !== document.getElementById("mobile-point-preview").dataset.mapPicker)) {
      if (!url.searchParams.has("point") && mapButtons.has(preview)) url.searchParams.set("point", preview);
      url.searchParams.delete("preview");
      history.replaceState(history.state, "", url);
    }
    const panelView = url.hash.slice(1);
    const route = url.searchParams.get("route");
    const pointId = url.searchParams.get("point");
    const requestedFilters = normalizeMapFilters(url.searchParams.get("filter"));
    const requestedTimeMode = url.searchParams.get("view") === "time";
    // The query is a draft. Its focus target belongs to just one return trip.
    const { searchTarget, ...entry } = history.state || {};
    if (searchTarget && !pointId && !route) history.replaceState(entry, "");

    if (Object.hasOwn(panelViews, panelView)) {
      if (observationRoute.active) {
        stopObservation({
          updateHistory: false,
          closeInspector: true,
        });
      }

      setTimeMode(requestedTimeMode, { updateHistory: false, restoreFilter: false });
      setMapFilter(requestedFilters, { updateHistory: false });

      openContentPanel(panelView, null, {
        updateHistory: false,
        position: window.history.state?.panelPosition,
      });
      return;
    }

    const previous = mapInspector.dataset.selectedMapId;
    if (activePanelView) {
      closeContentPanel({
        restoreFocus: !pointId && !route && !url.searchParams.has("preview") && !url.searchParams.has("story"),
        updateHistory: false,
      });
    }

    if (route === "observation") {
      const requestedStep = Math.max(
        0,
        Math.min(
          observationSteps.length - 1,
          Number.parseInt(url.searchParams.get("step") || "1", 10) - 1,
        ),
      );

      startObservation({
        step: requestedStep,
        autoplay: false,
        updateHistory: false,
      });
      return;
    }

    const leavingOverview = observationRoute.active;
    if (leavingOverview) {
      stopObservation({
        updateHistory: false,
        closeInspector: true,
      });
    }

    setTimeMode(requestedTimeMode, {
      updateHistory: false,
      restoreFilter: false,
    });

    const point = mapItems.find((item) => item.id === pointId);
    const pointMatchesFilter = !point
      || requestedFilters.has(point.kind);
    setMapFilter(
      !pointMatchesFilter ? "all" : requestedFilters,
      { updateHistory: false },
    );

    if (point && (!requestedTimeMode || Number.isFinite(point.timeYear))) {
      selectMapItem(point.id, {
        reveal: true,
        updateHistory: false,
      });
    } else {
      clearMapSelection();
    }
    if ((previous || leavingOverview) && !point && !url.searchParams.has("preview") && !url.searchParams.has("story")) {
      requestAnimationFrame(() => {
        if (mapInspector.classList.contains("is-open") || activePanelView) return;
        if (!compactMapFrame.matches && searchTarget === (leavingOverview ? "observation" : previous)) {
          commandInput.focus({ preventScroll: true });
          return;
        }
        if (leavingOverview && mapOverview.offsetWidth) return mapOverview.focus({ preventScroll: true });
        const button = mapButtons.get(previous);
        if (button && !button.closest("[inert]")) restoreMapFocus(button);
        else restoreMapFocus(compactMapFrame.matches ? document.querySelector("[data-spatial-search]") : mapButtons.get(rovingMapId));
      });
    }
  } finally {
    setApplyingUrlState(false);
  }
};

window.addEventListener("popstate", applyUrlState);
applyUrlState();
