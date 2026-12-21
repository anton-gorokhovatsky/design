import {setConstellationNavOpen} from "./panels.js";
import {mapItems} from "./map-data.js";
import {mapButtons} from "./map-engine.js";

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

// The map and inspector share this index. Scene text and imagery load on demand.
export const routes = {
  light: ["Что показывает свет?", "narkomfin eleven"],
  run: ["Вышел побегать, сделал шесть сайтов", "running hotline-camp dd-camp dusty krainiuk doronin eleven"],
  door: ["До того, как открыть дверь", "garage-app narkomfin principle-experiment"],
  portrait: ["Можно ли узнать человека по его сайту?", "ks-fish shirokostup krainiuk"],
  after: ["Кто будет жить здесь после меня?", "ks-fish shirokostup garage-site"],
  culture: ["Как устроена культурная институция изнутри", "garage tarski a-house"],
  site: ["Как устроен этот сайт", "garage private-practice"],
};
const studies = {
  narkomfin: ["light", "Сравнить дом днём и ночью"],
  eleven: ["light", "Как меняется свет в Дубае"],
  "garage-app": ["door", "Как подготовиться к визиту"],
  "ks-fish": ["after", "Из рецепта в каталог"],
};
const link = (id, text, cls = "", step = 1) =>
  `<a href="?atlas=${id}${step > 1 ? "&amp;frame=" + step : ""}" class="${cls}">${text}</a>`;
const stories = link("stories", "Все истории");
const icon = `<svg class="map-about-trigger__icon constellation-nav__utility-mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 15 11 7m3 0 5 8M7 17h10"/><circle cx="4" cy="17" r="2.5"/><circle cx="12" cy="5" r="2.5"/><circle cx="20" cy="17" r="2.5"/></svg>`;
document.querySelector("#map-about-trigger").insertAdjacentHTML("beforebegin",
  link("stories", icon + "<span>ИСТОРИИ</span>", "map-disclosure atlas-trigger"));
document.querySelector(".constellation-nav__utilities .map-story-link").insertAdjacentHTML("beforebegin",
  link("stories", icon + "<span>ИСТОРИИ</span>", "constellation-nav__utility"));
document.querySelector(".overview-entry").insertAdjacentHTML("afterend",
  link("site", "<span>Об этом сайте</span>", "overview-entry atlas-center") +
  link("time", "16 лет за минуту", "overview-entry atlas-film"));
document.querySelector("[data-focused-return]").insertAdjacentHTML("afterend",
  link("time", '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 3 21 12 6 21Z" fill="currentColor"/></svg><span>Фильм · 1 мин</span>', "atlas-mobile-film"));
document.querySelector("[data-start-observation]").insertAdjacentHTML("afterend",
  link("stories", "Истории о проектах", "work-overview atlas-work"));
const inspector = document.querySelector("[data-map-inspector]");
const related = document.createElement("nav");
related.className = "atlas-related";
related.setAttribute("aria-label", "Истории о проекте");
inspector.querySelector("[data-map-evidence]").before(related);
function syncLinks() {
  const id = inspector.dataset.selectedMapId;
  const [study, action] = studies[id] || [];
  const links = Object.entries(routes).flatMap(([key, [title, ids]]) => {
    const index = ids.split(" ").indexOf(id);
    if (index < 0) return [];
    const start = study === key ? index + 1 : 1;
    return [link(key, (study === key ? action : title), "", start)];
  });
  const html = links.length ? [...links, stories].join("") : "";
  if (related.dataset.point !== id) {
    related.dataset.point = id || "";
    related.innerHTML = html;
  }
}
new MutationObserver(syncLinks).observe(inspector, {attributes:true, attributeFilter:["data-selected-map-id"]});
syncLinks();

let load;
function openAtlas(origin) {
  if (!load) load = import("./atlas.js").then(m => m.init(routes)).catch(() => {
    load = null;
    if (!new URL(location.href).searchParams.has("atlas")) return;
    const error = document.createElement("dialog");
    error.innerHTML = '<p>Не удалось загрузить истории.</p><button>Повторить</button> <a href="./">К карте</a>';
    document.body.append(error);
    const dispose = () => { window.removeEventListener("popstate",dispose); error.remove(); };
    error.querySelector("button").onclick = () => { dispose(); openAtlas(origin).then(show => show?.(origin)); };
    error.oncancel = e => {
      e.preventDefault();
      dispose();
      if (history.state?.fromMap) history.back();
      else history.replaceState(null,"","./");
    };
    error.querySelector("a").onclick=error.oncancel;
    window.addEventListener("popstate",dispose);
    error.showModal();
  });
  return load;
}
document.addEventListener("click", event => {
  const anchor = event.target.closest('a[href^="?atlas="]');
  if (!anchor || anchor.closest("dialog") || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  event.preventDefault();
  history.pushState({fromMap: true}, "", anchor.href);
  let opener = anchor;
  if (anchor.closest("[data-constellation-nav]")) {
    opener = document.querySelector("[data-constellation-nav-toggle]");
    setConstellationNavOpen(false);
    opener.focus({preventScroll:true});
  }
  openAtlas(opener).then(show => show?.(opener));
});
window.addEventListener("popstate", () => {
  if (new URL(location.href).searchParams.has("atlas")) openAtlas().then(show => show?.());
});
if (new URL(location.href).searchParams.has("atlas")) openAtlas().then(show => show?.());
