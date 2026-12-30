import {pane, watchReading} from './pane-viewport.js';
import { hideMapPreview } from "./map-media.js";
import { mapItems } from "./map-data.js";
import { mapInspector, observationRoute } from "./map-engine.js";
import { getTabStops, reducedMotion } from "./preferences.js";
import { scrollRegionFromKey } from "./viewport-ui.js";
import { syncConstellationNavInteractivity } from "./panels.js";

const items = new Map(mapItems.map(item => [item.id, item]));
const body = document.body;
const originalChildren = [...mapInspector.children];
const close = mapInspector.querySelector("[data-close-inspector]");
const kind = mapInspector.querySelector("[data-map-kind]");
const identity = mapInspector.querySelector(".map-readout__identity");
const description = mapInspector.querySelector("[data-map-description]");
const personalMediaSlot = mapInspector.querySelector("[data-personal-media-slot]");
const caseEntry = mapInspector.querySelector("[data-case-entry]");
const contentState = mapInspector.querySelector("[data-case-load-state]");
const caseInquiry = mapInspector.querySelector("[data-case-inquiry]");
const observationControls = mapInspector.querySelector("[data-observation-controls]");
const observationIndex = mapInspector.querySelector("[data-observation-index]");
const header = document.createElement("div");
header.className = "case-header";
const viewport = document.createElement("div");
viewport.className = "case-scroll";
viewport.tabIndex = 0;
viewport.setAttribute("role", "region");
viewport.setAttribute("aria-label", "Содержимое карточки");
// Scroll keys belong only to the focused region.
viewport.addEventListener("keydown", (event) => {
  if (event.target !== viewport || event.defaultPrevented || event.isComposing
    || event.altKey || event.shiftKey) return;
  scrollRegionFromKey(event, viewport, reducedMotion.matches);
});
const layout = document.createElement("div");
layout.className = "case-layout";
layout.addEventListener("wheel", event => {
  if (viewport.contains(event.target) || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1;
  viewport.scrollBy({ top: event.deltaY * unit, behavior: "instant" });
  event.preventDefault();
}, { passive: false });
const story = document.createElement("div");
story.className = "case-story";
const sheet = document.createElement("div");
sheet.className = "case-sheet";
sheet.dataset.materialSurface = "case-story";
sheet.dataset.materialActive = "always";
const inlineSlot = document.createElement("div");
inlineSlot.className = "case-inline-media";
const inlineMedia = pane.media("(max-width: 900px)");
// Keep the same decoder, frame and pause state through a phone rotation.
const touchScreen = matchMedia("(pointer: coarse)");
const phoneMedia = () => pane.width <= 480 || (touchScreen.matches && pane.height <= 480 && pane.width <= 960);
let activeId = null;
let caseMode = false;
let pendingPosition = window.history.state?.casePosition || null;
let caseRevision = 0;
let cancelPositionRestore = null;
const frameMaterials = new Map();
let backgroundState = [];

function suspendBackground() {
  backgroundState = [...new Set([...mapInspector.parentElement.children, document.querySelector(".site-header")])]
    .filter(element => element && element !== mapInspector)
    .map(element => [element, element.inert]);
  for (const [element] of backgroundState) element.inert = true;
}
function resumeBackground() {
  for (const [element, inert] of backgroundState) element.inert = inert;
  backgroundState = [];
}
// Move content while preserving its material registration.
function restoreFrameMaterial(element, attributes) {
  element.classList.remove("reading-content");
  for (const [name, value] of attributes) element.setAttribute(name, value);
  frameMaterials.delete(element);
}
function syncFrameMaterials() {
  for (const [element, attributes] of frameMaterials) {
    if (!sheet.contains(element)) restoreFrameMaterial(element, attributes);
  }
  for (const element of story.querySelectorAll("[data-material-surface]")) {
    if (element.dataset.materialSurface === "personal-media-play") continue;
    if (!frameMaterials.has(element)) frameMaterials.set(element,
      ["data-material-surface", "data-material-active"].map(name => [name, element.getAttribute(name)]));
    element.removeAttribute("data-material-surface");
    element.removeAttribute("data-material-active");
    element.classList.add("reading-content");
  }
}
new MutationObserver(syncFrameMaterials).observe(story, { childList: true, subtree: true });
function mount(large, item) {
  header.append(kind, observationIndex, close);
  story.append(...originalChildren.filter(element => ![kind, observationIndex, close].includes(element)));
  identity.after(inlineSlot);
  viewport.append(story);
  sheet.append(viewport);
  // Keep the portrait recording stationary when enlarged captions scroll.
  if (item?.video && !observationRoute.active) sheet.prepend(personalMediaSlot);
  layout.append(sheet);
  mapInspector.append(header, layout);
  syncFrameMaterials();
  if (observationRoute.active) sheet.append(observationControls);
  mapInspector.classList.add("has-reading-frame");
  if (large) {
    mapInspector.classList.add("is-case-view");
    mapInspector.setAttribute("role", "dialog");
    mapInspector.setAttribute("aria-modal", "true");
    body.setAttribute("data-case-open", "");
    suspendBackground();
  }
}
function unmount() {
  resumeBackground();
  originalChildren.forEach(element => mapInspector.append(element));
  for (const [element, attributes] of frameMaterials) restoreFrameMaterial(element, attributes);
  header.remove();
  layout.remove();
  mapInspector.classList.remove("is-case-view", "has-reading-frame");
  mapInspector.removeAttribute("role");
  mapInspector.removeAttribute("aria-modal");
  body.removeAttribute("data-case-open");
  syncConstellationNavInteractivity();
  mapInspector.removeAttribute("data-case-media");
}

// Share the hover player.
const video = document.querySelector("[data-map-preview-video]");
const videoFrame = video.closest(".map-hover-preview__mosaic-main") || video;
const videoHome = videoFrame.parentElement;
const videoNext = videoFrame.nextSibling;
const reel = document.createElement("figure");
reel.className = "case-media";
reel.id = "case-media";
reel.hidden = true;
reel.innerHTML = '<figcaption><span data-case-media-label role="status">Фрагмент сайта</span><button type="button" class="text-link" data-case-pause>Пауза</button><button type="button" class="text-link" data-case-cue-return aria-label="Вернуться к описанию" hidden>К описанию</button></figcaption>';
const caption = reel.querySelector("figcaption");
const mediaLabel = reel.querySelector("[data-case-media-label]");
const pause = reel.querySelector("[data-case-pause]");
const cueReturn = reel.querySelector("[data-case-cue-return]");
const cueButton = document.createElement("button");
cueButton.className = "text-link";
cueButton.type = "button";
cueButton.dataset.caseMediaCue = "";
cueButton.setAttribute("aria-controls", reel.id);
let pinnedItem = null;
let phoneReel = null;
const reelTimes = new Map();
// A manual pause belongs to this tab and this cut (including its asset version).
// The in-memory copy also works when the browser denies session storage.
const pausedReels = new Map();
const pauseKey = source => "anton-reel-pause:" + source;
function readPause(source) {
  if (!pausedReels.has(source)) {
    let time = null;
    try {
      const saved = sessionStorage.getItem(pauseKey(source));
      if (saved && Number.isFinite(+saved) && +saved >= 0) time = +saved;
    } catch {}
    pausedReels.set(source, time);
  }
  return pausedReels.get(source);
}
function savePause(source, time) {
  pausedReels.set(source, time);
  try {
    if (time === null) sessionStorage.removeItem(pauseKey(source));
    else sessionStorage.setItem(pauseKey(source), String(time));
  } catch {}
}
let mediaCue = null;
let cueReadingPosition = null;
let wantsPlayback = false;
let deliberatelyPaused = false;
// On a short screen the first gesture may still be below the fold. Wait
// for the reader to reach the recording, without moving the page for them.
const startVisibility = .85;
const inView = new Set();
function stopWaitingForFrame() {
  waitForFrame.disconnect();
  waitForFrame.takeRecords();
  inView.clear();
}
const waitForFrame = new IntersectionObserver(entries => {
  if (!phoneReel) return;
  for (const entry of entries) {
    // A held frame only needs to be decoded when the film enters the reader.
    if (entry.target === videoFrame && entry.isIntersecting && pendingMediaTime && !video.hasAttribute("src")) {
      stopWaitingForFrame();
      video.src = phoneReel.video;
      return;
    }
    if (entry.intersectionRatio >= startVisibility) inView.add(entry.target);
    else inView.delete(entry.target);
  }
  if (!inView.has(pause)) return;
  if (!inView.has(videoFrame)) {
    // A full-width film can be taller than the reader. Start when it fills
    // the available space above the controls, still leaving pause in reach.
    const frame = videoFrame.getBoundingClientRect();
    const reader = viewport.getBoundingClientRect();
    if (frame.top > reader.top || frame.bottom - reader.top < startVisibility * (reader.height - caption.offsetHeight)) return;
  }
  stopWaitingForFrame();
  if (!deliberatelyPaused && !reducedMotion.matches) {
    wantsPlayback = true;
    syncPlayback();
  }
}, { root: viewport, threshold: [0, startVisibility], rootMargin: "-6px 0px" });
function startReel() {
  wantsPlayback = !deliberatelyPaused && !reducedMotion.matches && !navigator.connection?.saveData;
  if (phoneReel && wantsPlayback) {
    wantsPlayback = false;
    waitForFrame.observe(videoFrame);
    waitForFrame.observe(pause);
  } else if (phoneReel && pendingMediaTime && !video.hasAttribute("src")) {
    waitForFrame.observe(videoFrame);
  }
}
let playbackRequest = 0;
let pendingMediaTime = null;
let hoverHandoff = null;
let flight;
function cancelFlight() { flight?.cancel(); }
window.addEventListener("resize", cancelFlight);
reducedMotion.addEventListener("change", cancelFlight);
function flyReel(from) {
  mapInspector.classList.add("from-reel");
  const to = videoFrame.getBoundingClientRect();
  const x = from.left - to.left + (from.width - to.width) / 2;
  const y = from.top - to.top + (from.height - to.height) / 2;
  flight = videoFrame.animate([
    { transform: "translate(" + x + "px," + y + "px) scale(" + from.width / to.width + ")" },
    { transform: "none" }
  ], { duration: 320, easing: getComputedStyle(mapInspector).getPropertyValue("--motion-enter").trim() });
}
function moveMedia(parent, node, before = null) {
  if (typeof parent.moveBefore === "function" && node.isConnected && parent.isConnected) {
    parent.moveBefore(node, before);
  } else {
    // A playing preview keeps its clock across this synchronous move. Restoring
    // an earlier timestamp would seek and pause it before the case starts.
    if (video.paused && node.contains(video) && video.readyState && !pendingMediaTime) {
      pendingMediaTime = { source: video.src, time: video.currentTime };
    }
    parent.insertBefore(node, before);
  }
}
async function syncPlayback(opening = false) {
  if (!pinnedItem) return;
  const request = ++playbackRequest;
  const playing = wantsPlayback && !document.hidden;
  // WebKit can fetch a replacement src even with preload="none" after a
  // previous film played. Attach it only when the viewer needs a frame.
  if (phoneReel && (playing || mediaCue) && !video.hasAttribute("src")) video.src = phoneReel.video;
  pause.textContent = playing ? "Пауза" : video.error ? "Попробовать снова"
    : deliberatelyPaused && !mediaCue ? "Продолжить" : "Смотреть фрагмент";
  pause.setAttribute("aria-label", `${pause.textContent}. Видео проекта`);
  // Let the first frame arrive under the existing cover while the window opens.
  // Never hold a user gesture or the handoff from an already running preview.
  if (opening && playing && video.paused && !inlineMedia.matches) {
    const entrance = mapInspector.getAnimations().find(a => a.animationName === "window-reveal");
    if (entrance) await entrance.finished.catch(() => {});
    if (request !== playbackRequest) return;
    const cover = videoFrame.getAnimations({ subtree: true }).find(a => a.transitionProperty === "opacity");
    if (cover) await cover.finished.catch(() => {});
    if (request !== playbackRequest || !wantsPlayback || document.hidden) return;
  }
  if (playing) video.play().catch(() => {
    if (request !== playbackRequest) return;
    wantsPlayback = false;
    syncPlayback();
  });
  else video.pause();
}
// A gesture can happen at a different time in the phone recording.
const cueTime = () => phoneReel?.cueAt ?? mediaCue.time;
function applyMediaCue() {
  pendingMediaTime = null;
  if (cueTime() >= video.duration) {
    mediaLabel.textContent = "Кадр недоступен";
    return;
  }
  video.currentTime = cueTime();
  revealFrame();
}
function revealFrame() {
  // Keep the cover through the initial seek, including a saved pause.
  if (!pinnedItem || video.seeking || video.readyState < 2 || pendingMediaTime) return;
  if (mediaCue && Math.abs(video.currentTime - cueTime()) < 0.1) {
    mediaLabel.textContent = mediaCue.caption;
  }
  reel.toggleAttribute("data-frame", true);
}
function setReelCaption() {
  const label = phoneReel ? "ВИДЕО" : "ФРАГМЕНТ САЙТА";
  mediaLabel.textContent = label + " / " + Math.round(phoneReel?.duration ?? pinnedItem.previewDuration) + " СЕК";
}
video.addEventListener("seeked", revealFrame);
video.addEventListener("loadeddata", () => {
  // A paused decoder may have metadata and pixels without a frame on screen.
  // Request the opening frame, but never block play on its delivery.
  if (!video.paused || !wantsPlayback || inlineMedia.matches || !video.requestVideoFrameCallback) {
    return revealFrame();
  }
  const request = playbackRequest;
  video.requestVideoFrameCallback(() => {
    if (request === playbackRequest) revealFrame();
  });
});
video.addEventListener("error", () => {
  if (!pinnedItem || !video.error) return;
  reel.removeAttribute("data-frame");
  stopWaitingForFrame();
  wantsPlayback = false;
  deliberatelyPaused = true;
  mediaLabel.textContent = mediaCue ? "Не удалось показать кадр" : "Видео не загрузилось";
  syncPlayback();
});
function restoreFrame() {
  if (mediaCue) {
    applyMediaCue();
    return;
  }
  if (pinnedItem && video.readyState && pendingMediaTime?.source === video.src) {
    const { time } = pendingMediaTime;
    pendingMediaTime = null;
    if (time < video.duration) video.currentTime = time;
    else {
      savePause(video.src, null);
      deliberatelyPaused = false;
    }
    syncPlayback();
  }
}
video.addEventListener("loadedmetadata", restoreFrame);
video.addEventListener("playing", () => {
  revealFrame();
  // A failed attempt to resume must not erase the user's place.
  if (pinnedItem && wantsPlayback && !video.paused && readPause(video.src) !== null) savePause(video.src, null);
});
// Read the last painted frame just before the point's click hides the preview.
document.addEventListener("click", event => {
  const id = video.dataset.previewId;
  const frame = event.target.closest("[data-map-preview]");
  if (!event.detail || !id || !video.closest(".has-reel-mosaic.is-visible")
    || (!frame && event.target.closest("[data-map-id]")?.dataset.mapId !== id)) return;
  if (!reducedMotion.matches && !inlineMedia.matches && video.readyState >= 2) {
    hoverHandoff = { id, from: videoFrame.getBoundingClientRect() };
  }
  if (frame) {
    event.stopPropagation();
    document.querySelector('[data-map-id="' + id + '"]')?.click();
  }
}, true);
cueButton.addEventListener("click", () => {
  mediaCue = pinnedItem?.previewCue;
  if (!mediaCue) return;
  stopWaitingForFrame();
  wantsPlayback = false;
  deliberatelyPaused = true;
  mediaLabel.textContent = "Загружается кадр…";
  syncPlayback();
  if (video.error || !video.readyState) {
    video.preload = "auto";
    video.load();
  } else applyMediaCue();

  if (inlineMedia.matches) {
    cueReadingPosition = viewport.scrollTop;
    cueReturn.hidden = false;
    reel.scrollIntoView({ block: "center", behavior: "instant" });
    cueReturn.focus({ preventScroll: true });
  }
});
cueReturn.addEventListener("click", () => {
  viewport.scrollTop = cueReadingPosition;
  cueButton.focus({ preventScroll: true });
  cueReadingPosition = null;
  cueReturn.hidden = true;
});
pause.addEventListener("click", () => {
  stopWaitingForFrame();
  if (video.error) {
    const held = readPause(video.src);
    if (!mediaCue && (held !== null || video.currentTime > 0)) {
      pendingMediaTime = { source: video.src, time: held ?? video.currentTime };
    }
    video.preload = "auto";
    video.load();
    if (mediaCue) {
      mediaLabel.textContent = "Загружается кадр…";
      syncPlayback();
      return;
    }
    setReelCaption();
    if (held !== null) {
      syncPlayback();
      return;
    }
  } else if (mediaCue) {
    mediaCue = null;
    setReelCaption();
  }
  wantsPlayback = !wantsPlayback;
  deliberatelyPaused = !wantsPlayback;
  syncPlayback();
  if (deliberatelyPaused) {
    // The last composited frame can lag the playback clock. Resolve the same
    // timestamp here and on re-entry, including pauses between two frames.
    const time = pendingMediaTime?.time ?? video.currentTime;
    savePause(video.src, time);
    if (video.readyState && !video.seeking) video.currentTime = time;
  }
});
video.addEventListener("pause", () => {
  if (pinnedItem && wantsPlayback && !document.hidden) syncPlayback();
});
document.addEventListener("visibilitychange", () => syncPlayback());
reducedMotion.addEventListener("change", () => {
  stopWaitingForFrame();
  startReel();
  syncPlayback();
});
function placeReel() {
  if (!pinnedItem) return;
  const parent = inlineMedia.matches ? inlineSlot : layout;
  if (reel.parentElement !== parent) moveMedia(parent, reel, inlineMedia.matches ? null : sheet);
  cueReturn.hidden = !inlineMedia.matches || cueReadingPosition === null;
}
function chooseRecording(item) {
  stopWaitingForFrame();
  phoneReel = phoneMedia() ? item.mobileReel : null;
  const src = phoneReel?.video ?? item.previewVideo;
  const source = new URL(src, document.baseURI).href;
  // The hover player is shared. Its desktop cache must never reuse a phone frame.
  const id = phoneReel ? item.id + "-mobile" : item.id;
  video.dataset.previewId = video.dataset.posterId = id;
  video.poster = phoneReel?.poster ?? item.previewPoster ?? src.split("?")[0]
    .replace("assets/reels/", "assets/reel-posters/").replace(/\.mp4$/i, ".jpg");
  const held = mediaCue ? null : readPause(source);
  deliberatelyPaused = Boolean(mediaCue) || held !== null;
  if (held !== null) {
    wantsPlayback = false;
    video.pause();
    pendingMediaTime = { source, time: held };
  }
  if (video.src !== source) {
    if (held === null) pendingMediaTime = reelTimes.has(source) ? { source, time: reelTimes.get(source) } : null;
    if (phoneReel && inlineMedia.matches && !mediaCue && (!pendingMediaTime || held !== null)) {
      if (video.hasAttribute("src")) {
        video.removeAttribute("src");
        video.load();
      }
    } else {
      video.preload = "metadata";
      video.src = src;
    }
  } else if (pendingMediaTime?.source === source) restoreFrame();
  reel.dataset.orientation = phoneReel ? "portrait" : item.previewOrientation || "landscape";
  if (phoneReel) reel.style.setProperty("--case-reel-ratio", phoneReel.width + " / " + phoneReel.height);
  else reel.style.removeProperty("--case-reel-ratio");
  reel.style.setProperty("--case-poster", `url("${video.poster}")`);
  reel.removeAttribute("data-frame");
  // A hover handoff can already have a decoded frame and won't fire loadeddata again.
  revealFrame();
  setReelCaption();
}
function setCaseRecording(item) {
  // A phone-only film has no counterpart in the desktop hover mosaic.
  const selected = !item.previewVideo && phoneMedia() && item.mobileReel
    ? { ...item, previewVideo: item.mobileReel.video } : item;
  mapInspector.dataset.caseMedia = String(Boolean(selected.previewVideo));
  pinReel(selected);
}
window.addEventListener("resize", () => {
  const item = caseMode && items.get(activeId);
  if (!item?.mobileReel || phoneMedia() === Boolean(phoneReel)) return;
  if (!item.previewVideo) return setCaseRecording(item);
  // The edits tell different stories. Resume each at its own position after a rotation.
  if (video.readyState >= 1) reelTimes.set(video.src, video.currentTime);
  chooseRecording(pinnedItem);
  if (!wantsPlayback) startReel();
  syncPlayback();
});
function pinReel(item) {
  cancelFlight();
  if (!item?.previewVideo) {
    mapInspector.classList.remove("from-reel");
    playbackRequest++;
    pinnedItem = null;
    if (phoneReel) {
      video.removeAttribute("src");
      video.removeAttribute("poster");
      delete video.dataset.previewId;
      delete video.dataset.posterId;
      video.load();
    }
    video.preload = "metadata";
    phoneReel = null;
    stopWaitingForFrame();
    reelTimes.clear();
    wantsPlayback = false;
    mediaCue = null;
    cueReadingPosition = null;
    cueButton.remove();
    cueReturn.hidden = true;
    reel.hidden = true;
    video.pause();
    if (videoFrame.parentElement !== videoHome) moveMedia(videoHome, videoFrame, videoNext);
    reel.remove();
    pendingMediaTime = null;
    return;
  }
  const changed = pinnedItem?.id !== item.id;
  pinnedItem = item;
  reel.hidden = false;
  placeReel();
  if (videoFrame.parentElement !== reel) moveMedia(reel, videoFrame, caption);
  video.setAttribute("aria-label", "Видео сайта: " + item.title);
  if (changed) {
    chooseRecording(item);
    if (item.previewCue) {
      cueButton.textContent = item.previewCue.action;
      description.after(cueButton);
    }
    startReel();
    if (hoverHandoff?.id === item.id && hoverHandoff.from.width) flyReel(hoverHandoff.from);
    hoverHandoff = null;
  }
  syncPlayback(changed);
}
inlineMedia.addEventListener("change", placeReel);
watchReading(viewport, scrollTop => {
  if (!activeId || !contentState.hidden || cancelPositionRestore) return;
  const params = new URLSearchParams(location.search);
  if (observationRoute.active ? params.get("route") !== "observation" : params.get("point") !== activeId) return;
  if (scrollTop === (history.state?.casePosition?.scrollTop ?? 0)) return;
  const casePosition = scrollTop ? { pointId: activeId, scrollTop, focus: "reading" } : null;
  history.replaceState({ ...history.state, casePosition }, "");
});
window.addEventListener("pagehide", () => {
  wantsPlayback = false;
  video.pause();
});

function reflect() {
  const selectedId = mapInspector.dataset.selectedMapId;
  const selected = items.get(selectedId);
  const open = mapInspector.classList.contains("is-open")
    && !body.classList.contains("has-content-panel") && Boolean(selectedId);
  const nextId = open ? selectedId : null;
  const large = open && !observationRoute.active && ["company", "project"].includes(selected?.kind);
  caseEntry.hidden = !large;
  caseInquiry.hidden = !large;
  if (nextId === activeId && large === caseMode && !pendingPosition) return;
  const position = pendingPosition?.pointId === nextId ? pendingPosition : null;
  pendingPosition = null;
  const revision = ++caseRevision;
  cancelPositionRestore?.();
  const routeControl = observationRoute.active
    && document.activeElement?.closest("[data-observation-controls] button");
  const keepOverviewFrame = nextId && activeId && observationRoute.active
    && !caseMode && !large && observationControls.parentElement === sheet;
  if (activeId && !keepOverviewFrame) {
    const closing = !mapInspector.classList.contains("is-open");
    if (closing) mapInspector.style.transition = "none";
    pinReel(null);
    unmount();
    if (closing) {
      void mapInspector.offsetHeight;
      mapInspector.style.removeProperty("transition");
    }
  }
  if (nextId) {
    if (!keepOverviewFrame) mount(large, selected);
    if (large) {
      hideMapPreview({ immediate: true });
      setCaseRecording(selected);
    }
    viewport.scrollTop = position?.scrollTop || 0;
    mapInspector.scrollTop = 0;
    const restorePosition = () => {
      if (revision !== caseRevision || activeId !== nextId) return;
      viewport.scrollTop = position?.scrollTop || 0;
      const sourceRow = position?.relatedPointId && viewport.querySelector(
        `.map-related__item[href="?point=${CSS.escape(position.relatedPointId)}"]`,
      );
      // If the original link was followed during loading, the saved scroll range can be too short.
      if (sourceRow && position.relatedOffset != null && contentState.hidden) {
        viewport.scrollTop += sourceRow.getBoundingClientRect().top - viewport.getBoundingClientRect().top - position.relatedOffset;
      }
      const sourceLink = position?.focus === "reading" ? viewport
        : position?.focus === "principles" ? identity.querySelector("[data-open-principles]")
        : position?.focus === "work" ? caseEntry.querySelector("a")
        : position?.focus === "contact" ? caseInquiry.querySelector("a") : null;
      const target = sourceRow || sourceLink || (routeControl?.isConnected && !routeControl.disabled && !routeControl.hidden
        ? routeControl
        : routeControl ? document.querySelector("[data-observation-next]") : identity.querySelector("h2"));
      target?.focus({ preventScroll: true });
    };
    requestAnimationFrame(() => {
      if (revision !== caseRevision || activeId !== nextId) return;
      if (position && !contentState.hidden) {
        // The saved row and scroll range arrive with the deferred case details.
        let restoreFrame = 0;
        const intentEvents = ["wheel", "pointerdown", "touchstart", "keydown"];
        const observer = new MutationObserver(() => {
          if (!contentState.hidden) return;
          observer.disconnect();
          restoreFrame = requestAnimationFrame(() => {
            cancel();
            restorePosition();
          });
        });
        const cancel = () => {
          observer.disconnect();
          cancelAnimationFrame(restoreFrame);
          for (const type of intentEvents) mapInspector.removeEventListener(type, cancel, true);
          if (cancelPositionRestore === cancel) cancelPositionRestore = null;
        };
        cancelPositionRestore = cancel;
        // Keep cancellation active until the ready frame, including forwarded
        // wheel input over the media area. Programmatic scrolling is not input.
        for (const type of intentEvents) mapInspector.addEventListener(type, cancel, { capture: true, passive: true });
        observer.observe(contentState, { attributes: true, attributeFilter: ["hidden"] });
      }
      restorePosition();
    });
  }
  activeId = nextId;
  caseMode = large;
}
window.addEventListener("portfolio-url-change", () => {
  const position = window.history.state?.casePosition;
  if (position && position.pointId !== new URLSearchParams(location.search).get("point")) {
    window.history.replaceState({ ...history.state, casePosition: null }, "", location.href);
  }
});
window.addEventListener("popstate", () => {
  pendingPosition = window.history.state?.casePosition || null;
  reflect();
});
new MutationObserver(reflect).observe(mapInspector, {
  attributes: true, attributeFilter: ["class", "data-selected-map-id", "aria-hidden"],
});
new MutationObserver(reflect).observe(body, { attributes: true, attributeFilter: ["class"] });

// Restore the map BEFORE the existing close handler returns focus to its node.
close.addEventListener("click", resumeBackground, true);
document.addEventListener("keydown", event => {
  if (!activeId || !caseMode || document.querySelector("dialog[open]")) return;
  if(body.classList.contains("has-story-pane")&&!matchMedia("(max-width:999px)").matches && (!pane.surface.contains(event.target)||event.key==="Tab"))return;
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopImmediatePropagation();
    close.click();
  } else if (event.key === "Tab") {
    const focusable = getTabStops(mapInspector);
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && (document.activeElement === first || document.activeElement === identity.querySelector("h2"))) {
      event.preventDefault(); last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first?.focus();
    }
  }
}, true);
let headerMeasureFrame = 0;
new ResizeObserver(() => {
  if (headerMeasureFrame) return;
  headerMeasureFrame = requestAnimationFrame(() => {
    headerMeasureFrame = 0;
    header.style.setProperty('--case-scrollbar-clearance', (viewport.offsetWidth - viewport.clientWidth) + "px");
  });
}).observe(viewport);
reflect();
