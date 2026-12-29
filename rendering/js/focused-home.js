import {pane, watchReading} from './pane-viewport.js';
import { mapItems, getMapPreviewPoster, principleItems } from './map-data.js';
import { updateWorkTags } from './work-tags.js';
import { setLinkedText } from './preferences.js';
import { mapButtons, clearMapSelection, selectMapItem, requestMapLinksRender, syncMapNodeAvailability, setMapRovingId, setTimeMode } from './map-engine.js';

const compact = pane.media('(max-width: 900px)');
const stackedStory = matchMedia('(max-width: 999px)');
const home = document.querySelector('.focused-home');
const field = home.querySelector('.focused-home__map');
const camera = document.querySelector('[data-map-camera]');
const labels = document.querySelector('[data-map-labels]');
const header = document.querySelector('.site-header');
const anchors = [camera, labels, header].map(element => {
  const anchor = document.createComment('Original map placement');
  element.before(anchor);
  return anchor;
});
const openMap = document.querySelector('[data-focused-map-open]');
const returnHome = document.querySelector('[data-focused-return]');
const mobileDock = document.querySelector('.mobile-first-dock');
const preview = document.querySelector('.point-preview');
const previewTitle = preview.querySelector('h2');
const previewActions = preview.querySelector('.point-preview__actions');
const previewLink = previewActions.querySelector('.point-preview__link');
const principlesLink = previewActions.querySelector('[data-open-principles]');
const previewClose = preview.querySelector('button');
const map = document.querySelector('[data-practice-map]');
// Keep the overlay in the main landmark, outside the map's isolated stack.
map.after(preview);
let previewId = null;
let returnToPreview = false;
let wasReading = false;
let overviewReturn = false;
let restoring = false;
let sceneRevision = 0, sceneAnimations = [];

function stopSceneMotion() {
  sceneRevision++;
  sceneAnimations.forEach(animation => animation.cancel());
  sceneAnimations = [];
  document.body.classList.remove('is-map-switching');
}
async function changeScene(focused, event) {
  const planes = [camera, labels, ...document.querySelectorAll('.spatial-field, .project-satellites')];
  const current = planes.map(element => {
    const style = getComputedStyle(element);
    return { opacity: style.opacity, filter: style.filter };
  });
  stopSceneMotion();
  const apply = () => setScene(focused, { write: true, focus: true });
  if (!event.detail || document.documentElement.dataset.reduceMotion === 'true'
      || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply();
  const revision = sceneRevision;
  const soft = { opacity: 0, filter: 'blur(6px)' };
  const tokens = getComputedStyle(document.documentElement);
  const animate = (frames, duration, role) => {
    sceneAnimations = planes.map((element, index) => element.animate(frames(index), {
      duration, easing: tokens.getPropertyValue('--motion-' + role).trim(), fill: 'both',
    }));
    return Promise.all(sceneAnimations.map(animation => animation.finished.catch(() => {})));
  };
  document.body.classList.add('is-map-switching');
  pane.syncState();
  await animate(index => [current[index], soft], 80, 'exit');
  if (revision !== sceneRevision) return;
  apply();
  // Reparent once, then let both the map and its label solver settle while soft.
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  if (revision !== sceneRevision) return;
  sceneAnimations.forEach(animation => animation.cancel());
  await animate(() => [soft, { opacity: 1, filter: 'blur(0px)' }], 200, 'enter');
  if (revision === sceneRevision) stopSceneMotion();
}

const principleForms = { one: 'принцип', few: 'принципа', many: 'принципов' };
const principleCount = principleItems.length;
const principleUnit = principleForms[new Intl.PluralRules('ru').select(principleCount)];
const principleLandmarkId = 'principle-data-intuition';
const principleCountId = 'focused-principle-count';
const landmarks = {
  garage: ['ИНСТИТУЦИИ', 'Музей «Гараж»'],
  'a-house': ['', 'A–House'],
  narkomfin: ['', 'Дом Наркомфина'],
  'private-practice': ['ПРОЕКТЫ', 'Частная практика'],
  eleven: ['', 'Челлендж «11 111»'],
  'ks-fish': ['', 'Рыбная лавка'],
  'principle-data-intuition': ['ПРИНЦИПЫ', 'Аналитика и интуиция'],
  running: ['ЛИЧНОЕ', 'Бег'],
  youtube: ['', 'YouTube'],
};
for (const [id, [direction, name]] of Object.entries(landmarks)) {
  const label = document.querySelector(`[data-map-label-id="${id}"]`);
  label.classList.add('direction-landmark');
  label.replaceChildren();
  if (direction) {
    const caption = document.createElement('small');
    caption.className = 'direction-landmark__kind';
    if (id === principleLandmarkId) {
      caption.id = principleCountId;
      caption.textContent = `${principleCount} ${principleUnit}`;
    } else {
      caption.textContent = direction;
    }
    label.append(caption);
  }
  const title = document.createElement('span');
  title.textContent = name;
  label.append(title);
  const button = mapButtons.get(id);
  if (id !== 'youtube') label.classList.add('mobile-landmark');
  label.addEventListener('click', () => { if (compact.matches && !button.inert) button.click(); });
  const sync = () => label.toggleAttribute('data-mobile-hidden', button.inert || button.getAttribute('aria-hidden') === 'true');
  new MutationObserver(sync).observe(button, { attributes: true, attributeFilter: ['inert','aria-hidden'] });
  sync();
}

const summaries = {
  eleven: 'Сайт велопроекта Виктора Доронина: 11 111 км за 31 день. История заезда, маршрут и ритм дня и ночи.',
  'ks-fish': 'Каталог, рецепты и «Судовой журнал» московской рыбной лавки.',
  [principleLandmarkId]: 'О данных, интуиции и том, как рождается идея продукта.',
  youtube: 'Игровые видео и любимый стрим Дмитрия Куплинова.',
};
const actionLabel = item => item.id === 'garage' ? 'О работе в Музее'
  : item.id === 'private-practice' ? 'Проекты частной практики'
  : item.kind === 'practice' ? 'Читать принцип'
  : item.id === 'running' ? 'О беге'
  : item.kind === 'personal' ? 'Подробнее'
  : item.kind === 'project' ? 'Открыть кейс' : 'Подробнее о работе';

function writePreview(id, replace = false) {
  const url = new URL(location.href);
  const previewEntry = !url.searchParams.has('preview') && id;
  if (id) url.searchParams.set('preview', id);
  else url.searchParams.delete('preview');
  history[replace ? 'replaceState' : 'pushState']({...history.state, previewEntry, pickerProject:null, pickerRow:null, pickerTop:0, previewTop:0}, '', url);
}
function previewFromUrl(url) {
  return url.hash === '#principles' ? null : url.searchParams.get('preview');
}
function positionPreview() {
  if (!previewId || preview.hidden) return;
  const node = mapButtons.get(previewId)?.getBoundingClientRect();
  const dockTop = document.querySelector('.mobile-first-dock').getBoundingClientRect().top;
  const headerBottom = Math.max(12, Math.min(header.getBoundingClientRect().bottom, pane.height * .42));
  const midpoint = (headerBottom + dockTop) / 2;
  const above = node && node.y + node.height / 2 > midpoint;
  preview.dataset.placement = above ? 'above' : 'below';
  preview.style.setProperty('--preview-top', `${Math.max(68, headerBottom + 12)}px`);
}
function showPreview(id, { write = true, focus = true } = {}) {
  const item = mapItems.find(item => item.id === id);
  if (!item || !compact.matches) return;
  previewId = id;
  selectMapItem(id, { reveal: false, updateHistory: false });
  previewTitle.textContent = landmarks[id]?.[1] || item.title;
  preview.querySelector('.point-preview__kind').textContent = item.kindLabel;
  const firstSentence = item.description.split(/(?<=[.!?])\s+/)[0];
  const summary = summaries[id] || (firstSentence.length > 240 ? firstSentence.slice(0, 237).replace(/\s+\S*$/, '') + '…' : firstSentence);
  setLinkedText(preview.querySelector('.point-preview__description'), summary, item.descriptionCredit);
  updateWorkTags(preview, id);
  const tags = preview.querySelector(':scope > .work-tags');
  if (tags) previewActions.before(tags);
  const image = preview.querySelector('img');
  const poster = getMapPreviewPoster(item);
  image.hidden = !poster;
  preview.classList.toggle('has-image', Boolean(poster));
  if (poster) image.src = poster;
  else image.removeAttribute('src');
  image.alt = '';
  const url = new URL(location.href);
  url.searchParams.set('point', id);
  url.searchParams.set('preview', id);
  url.hash = 'map';
  previewLink.href = url;
  previewLink.querySelector('span').textContent = actionLabel(item);
  principlesLink.hidden = item.kind !== 'practice';
  preview.hidden = false;
  document.body.classList.add('has-point-preview');
  mapButtons.forEach((button, key) => button.setAttribute('aria-expanded', String(key === id)));
  if (write) writePreview(id);
  positionPreview();
  syncReading();
  if (focus) previewTitle.focus({ preventScroll: true });
}
function hidePreview() {
  previewId = null;
  returnToPreview = false;
  preview.hidden = true;
  document.body.classList.remove('has-point-preview');
}
function closePreview({ focus = true, write = true } = {}) {
  const previous = previewId;
  if (focus && write && previous && history.state?.previewEntry === previous) {
    window.addEventListener('popstate', () => setMapRovingId(previous, { focus: true, preventScroll: enlargedMap() }), { once: true });
    history.back();
    return;
  }
  hidePreview();
  clearMapSelection({ updateHistory: false });
  if (write) writePreview(null, true);
  if (focus && previous) setMapRovingId(previous, { focus: true, preventScroll: enlargedMap() });
}
function describePrincipleLandmark(focused) {
  const button = mapButtons.get(principleLandmarkId);
  const references = new Set((button.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean));
  if (focused) references.add(principleCountId);
  else references.delete(principleCountId);
  if (references.size) button.setAttribute('aria-describedby', [...references].join(' '));
  else button.removeAttribute('aria-describedby');
}
function setScene(focused, { write = false, focus = false } = {}) {
  focused = focused && compact.matches;
  describePrincipleLandmark(focused);
  if (focused) setTimeMode(false, { updateHistory: false });
  document.body.classList.toggle('has-focused-home', focused);
  document.body.classList.toggle('has-full-mobile-map', compact.matches && !focused);
  document.body.toggleAttribute('data-mobile-preview-ui', compact.matches);
  pane.syncState();
  for (const [id, [direction]] of Object.entries(landmarks)) {
    const label = document.querySelector(`[data-map-label-id="${id}"]`);
    if (id === 'a-house') label.classList.toggle('mobile-landmark', focused);
    label.dataset.materialActive = focused && (direction || id === 'youtube') ? 'none' : 'always';
  }
  if (focused) {
    home.prepend(header);
    field.append(camera, labels);
  } else [camera, labels, header].forEach((element, i) => anchors[i].after(element));
  if (write) {
    closePreview({ focus: false, write: false });
    const url = new URL(location.href);
    url.searchParams.delete('preview');
    if (focused) { url.searchParams.delete('scene'); url.searchParams.delete('view'); if (url.searchParams.get('filter') === 'all') url.searchParams.delete('filter'); }
    else url.searchParams.set('scene', 'map');
    history.pushState(null, '', url);
  }
  syncMapNodeAvailability();
  setMapRovingId((previewId && !mapButtons.get(previewId)?.inert ? previewId : [...mapButtons].find(([, button]) => !button.inert)?.[0]) || 'garage');
  mapButtons.forEach(button => button.setAttribute('aria-controls', compact.matches ? 'mobile-point-preview' : 'map-inspector'));
  requestMapLinksRender();
  syncMeasurements();
  window.dispatchEvent(new Event('resize'));
  syncReading();
  if (focus) (focused ? openMap : returnHome).focus({ preventScroll: true });
}
function syncReading() {
  const folded = stackedStory.matches && document.body.classList.contains('has-story-pane');
  const reading = Boolean(document.querySelector('.map-inspector.is-open'))
    || document.body.matches('.has-content-panel, .has-settings-panel, .has-constellation-nav, .has-command-focus');
  home.inert = reading || !document.body.classList.contains('has-focused-home');
  field.inert = folded;
  returnHome.inert = folded || reading || !document.body.classList.contains('has-full-mobile-map');
  camera.inert = folded || compact.matches && reading;
  labels.inert = folded || compact.matches && reading;
  mobileDock.inert = folded || compact.matches && document.body.classList.contains('has-constellation-nav');
  preview.inert = folded || reading || preview.hidden;
  if (wasReading && !reading && returnToPreview && previewId) {
    const id = previewId;
    returnToPreview = false;
    requestAnimationFrame(() => {
      if (previewId !== id || preview.inert) return;
      showPreview(id, { write: false, focus: false });
      previewLink.focus({ preventScroll: true });
    });
  }
  wasReading = reading;
}
function syncMeasurements() {
  document.documentElement.style.setProperty('--focused-author-bottom', `${Math.ceil(header.getBoundingClientRect().bottom)}px`);
  positionPreview();
}
function restoreScene(event) {
  if (restoring) return;
  stopSceneMotion();
  const responsive = event?.type === 'change';
  const revision = sceneRevision;
  if (responsive) {
    document.body.classList.add('is-map-switching');
    pane.syncState();
  }
  restoring = true;
  const url = new URL(location.href);
  const point = url.searchParams.get('point');
  const id = previewFromUrl(url);
  // A direct case link needs the complete map as its return destination.
  // Preview links retain the introductory scene and its selected point.
  if (!event && compact.matches && point && history.state?.cardEntry !== point
    && !url.searchParams.has('preview') && url.hash !== '#principles') {
    url.searchParams.set('scene', 'map');
    history.replaceState(history.state, '', url);
  }
  setScene(url.searchParams.get('scene') !== 'map' && url.searchParams.get('view') !== 'time');
  if (id && (!point || point === id)) {
    if (point) returnToPreview = true;
    showPreview(id, { write: false, focus: false });
  } else if (previewId && previewId !== id) {
    // The map router owns its selected point when a URL replaces the preview.
    hidePreview();
  }
  restoring = false;
  if (responsive) requestAnimationFrame(() => requestAnimationFrame(() => {
    if (revision !== sceneRevision) return;
    document.body.classList.remove('is-map-switching');
    pane.syncState();
  }));
}
window.addEventListener('mobile-point-request', event => showPreview(event.detail.id));
previewClose.addEventListener('click', () => closePreview());
previewLink.addEventListener('click', event => {
  if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  returnToPreview = true;
  selectMapItem(previewId, { reveal: true });
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && previewId && !preview.inert) {
    event.preventDefault();
    event.stopImmediatePropagation();
    closePreview();
  }
}, true);
openMap.addEventListener('click', event => changeScene(false, event));
returnHome.addEventListener('click', event => changeScene(true, event));
document.querySelector('[data-start-observation]').addEventListener('click', () => {
  closePreview({ focus: false });
  if (!document.body.classList.contains('has-focused-home')) return;
  overviewReturn = true;
  setScene(false);
}, true);
new MutationObserver(() => {
  if (compact.matches && map.hasAttribute('data-time-view') && document.body.classList.contains('has-focused-home')) {
    closePreview({ focus: false, write: false });
    setScene(false);
  }
  if (overviewReturn && !map.hasAttribute('data-observation-active')) {
    overviewReturn = false;
    setScene(true);
  }
}).observe(map, { attributes: true, attributeFilter: ['data-observation-active', 'data-time-view'] });
window.addEventListener('popstate', restoreScene);
window.addEventListener('portfolio-url-change', () => {
  if (previewId && previewFromUrl(new URL(location.href)) !== previewId) hidePreview();
});
compact.addEventListener('change', restoreScene);
stackedStory.addEventListener('change', syncReading);
window.addEventListener('resize', () => { pane.refresh(); syncMeasurements(); });
window.addEventListener('reading-surface-change', syncReading);
new MutationObserver(syncReading).observe(document.body, { attributes: true, attributeFilter: ['class', 'data-case-open'] });
let measurementFrame = 0;
new ResizeObserver(() => {
  if (measurementFrame) return;
  measurementFrame = requestAnimationFrame(() => { measurementFrame = 0; syncMeasurements(); });
}).observe(header);
restoreScene();

// Keep the map geometry intact while controls and text cover it.
const mapViewport = document.querySelector("[data-time-scroller]");
const enlargedMap = () => document.documentElement.hasAttribute("data-label-scroll");
// Record this history entry only, excluding the independent timeline.
watchReading(mapViewport, top => {
  if (enlargedMap() && top !== (history.state?.mapTop || 0))
    history.replaceState({...history.state, mapTop: top}, "");
});
let pendingMapTop = history.state?.mapTop;
function restoreMapTop() {
  if (pendingMapTop == null || !enlargedMap() || !mapViewport.clientHeight) return;
  mapViewport.scrollTop = pendingMapTop;
  pendingMapTop = null;
}
window.addEventListener("popstate", () => {
  pendingMapTop = history.state?.mapTop;
  requestAnimationFrame(restoreMapTop);
});
window.addEventListener("map-layout", restoreMapTop);

const mapIntro = home.querySelector(".spatial-intro");
const mapMenu = document.querySelector("[data-constellation-nav]");
const mapFilters = document.getElementById("mobile-map-composition");
const searchResults = document.querySelector("[data-command-results]");
const searchStatus = document.querySelector("[data-command-status]");
const mapWindows = [preview, mapMenu, mapFilters, searchResults, searchStatus];
let coveredItems = new Set();
let watchedCaption;

function activeMapWindow() {
  const state = document.body.classList;
  if (!compact.matches) {
    if (document.body.hasAttribute("data-case-open")) {
      return document.querySelector(".case-layout > .case-media figcaption");
    }
    return;
  }
  if (state.contains("has-constellation-nav")) return mapMenu;
  if (state.contains("has-mobile-composition")) return mapFilters;
  if (state.contains("has-command-focus")) {
    return [searchResults, searchStatus].find(item => item.classList.contains("is-open"));
  }
  if (!preview.hidden && state.contains("has-point-preview")) return preview;
}

const overlaps = (rect, box) => rect.width && rect.height && rect.top < box.bottom
  && rect.bottom > box.top && rect.left < box.right && rect.right > box.left;

function syncMapCoverage() {
  const panel = activeMapWindow();
  if (!panel && !coveredItems.size) return;
  const covered = new Set();
  if (panel) {
    const box = panel.getBoundingClientRect();
    const caption = panel.matches("figcaption");
    if (panel === preview && (enlargedMap() || document.body.hasAttribute("data-mobile-large-text"))) {
      // The short-screen preview can occupy the space above the return link.
      for (const control of [header, mapMenu])
        if (overlaps(control.getBoundingClientRect(), box)) covered.add(control);
    }
    const obstacles = caption ? [] : [mapIntro, returnHome, ...labels.querySelectorAll(".mobile-landmark, .direction-landmark"),
      ...camera.querySelectorAll(".orbital-radar i span"), ...header.children];
    for (const label of obstacles) {
      const rect = label.getBoundingClientRect();
      if (overlaps(rect, box)) covered.add(label);
    }
    // Keep a marker outside the preview visible, but never let a large
    // planet centred under the preview show through its last line.
    if (panel === preview || caption) {
      const controls = [];
      if (caption) {
        // The caption and playback control can change width independently.
        if (watchedCaption !== panel) {
          watchedCaption = panel;
          for (const control of panel.children) windowSize.observe(control);
        }
        for (const control of panel.children) if (!control.hidden) controls.push(control.getBoundingClientRect());
      }
      for (const glyph of document.querySelectorAll(".map-node__glyph")) {
        const rect = glyph.getBoundingClientRect();
        const blocked = caption
          ? controls.some(control => overlaps(rect, control))
          : rect.y + rect.height / 2 >= box.top && rect.y + rect.height / 2 <= box.bottom
            && rect.x + rect.width / 2 >= box.left && rect.x + rect.width / 2 <= box.right;
        if (blocked) covered.add(glyph);
      }
    }
  }
  for (const item of coveredItems) if (!covered.has(item)) item.removeAttribute("data-map-covered");
  for (const item of covered) if (!coveredItems.has(item)) item.setAttribute("data-map-covered", "");
  coveredItems = covered;
}

const windowSize = new ResizeObserver(syncMapCoverage);
mapWindows.forEach(panel => windowSize.observe(panel));
const windowState = new MutationObserver(syncMapCoverage);
windowState.observe(document.body, {attributes: true, attributeFilter: ["class", "data-case-open"]});
mapWindows.forEach(panel => windowState.observe(panel, {
  attributes: true, attributeFilter: ["class", "hidden", "data-placement", "style"]
}));
const inspector = document.querySelector("[data-map-inspector]");
windowSize.observe(inspector);
inspector.addEventListener("animationend", event => {
  if (event.target === inspector || event.target.matches("figcaption")) syncMapCoverage();
});
window.addEventListener("map-layout", syncMapCoverage);
window.addEventListener("resize", syncMapCoverage);
for (const field of [home,mapViewport]) field.addEventListener("scroll", syncMapCoverage, { passive: true });
