import {pane} from './pane-viewport.js';
import { trackPortfolioEvent } from "./analytics.js";
import { mapItems } from "./map-data.js";
import { reducedMotion } from "./preferences.js";
import { signalField } from "./signal-scene.js";

const observationSteps = [
  { id: "garage", itemId: "garage", showcaseId: "garage-site", duration: 20000,
    linkLabel: "О РАБОТЕ В МУЗЕЕ",
    description: "Почти четыре года развивал сайты Музея «Гараж». Работал над основным сайтом, онлайн-коллекцией, цифровыми архивами и курсами. Проводил исследования, определял, какие задачи важнее, проектировал интерфейсы и координировал работу команд. Стратегию и дизайн основного сайта создала Charmer Studio." },
  { id: "collection", itemId: "collection", duration: 20000,
    description: "Я проектировал страницы художников и их работ. Отдельно продумывал, как помочь тем, кто нашёл произведение в каталоге и захотел увидеть его вживую. Так в каталоге появилась информация о том, как попасть в открытое хранение." },
  { id: "narkomfin", itemId: "narkomfin", duration: 22000,
    description: "Знакомство с Домом Наркомфина начинается с самого здания. На сайте можно рассмотреть его модель при дневном и ночном освещении, заглянуть на крышу, узнать об истории дома и выбрать экскурсию. А заодно выяснить, где выпить кофе и купить книгу." },
  { id: "eleven", itemId: "eleven", title: "Челлендж «11 111»", duration: 24000,
    description: "Виктор Доронин собирался проехать на велосипеде 11 111 км за декабрь 2026 года. Заезд пришлось остановить досрочно. На сайте я собрал дневник подготовки и рассказ о заезде 2024 года. Пока идёт фильм, на карте можно следить за Виктором. Свет и цвет на сайте меняются вместе с погодой и временем суток в Дубае." },
  { id: "shirokostup", itemId: "shirokostup", duration: 18000,
    description: "В портфолио Ольги Широкоступ собраны её кураторские проекты и тексты. Сразу видно, над чем Ольга работает сейчас и что уже завершила. Мы всё устроили так, чтобы дальше она могла вести сайт сама." },
  { id: "tarski", itemId: "tarski", duration: 18000,
    description: "Tarski поддерживает художников, которые вовлекают людей в создание искусства. На сайте можно посмотреть программу, познакомиться с художниками и почитать об их работе. Это первая версия сайта. Он будет расти вместе с Tarski." },
  { id: "krainiuk", itemId: "krainiuk", duration: 32000,
    description: "Ещё до первого разговора с Катей Крайнюк можно узнать, как она тренирует триатлетов, выбрать одно из четырёх направлений подготовки и почитать истории её спортсменов. А перед стартом — вытянуть три карты и получить шуточный прогноз. Я спроектировал и разработал сайт целиком — от первого экрана до расклада «Карты на старт»." },
  { id: "ks-fish", itemId: "ks-fish", duration: 26000,
    description: "С Олегом Гугунавой, владельцем «Рыбной лавки капитана Селёдкина», можно познакомиться ещё до первого похода в магазин. В «Судовом журнале» — его рассказы и фотографии. В каталоге рядом с рыбой — советы Олега о том, как её выбрать и приготовить. Отсюда же можно сделать заказ." },
  {
    id: "a-house", itemId: "a-house", title: "Сейчас работаю в A–House", meta: "",
    contact: true,
    description: "Отвечаю за все цифровые продукты и инфраструктуру A–\u2060House. Делаю сайты, лендинги и спецпроекты. Веду разработку с участием облачных агентов.\n\nВ первый же месяц мы с командой запустили новый сайт. На нём собрали календарь событий, каталог книг A–\u2060Press и журнал A–\u2060News.",
  },
];

const createObservationRoute = ({
  clearMapSelection, getSelectedMapId, getStepPosition, hideMapPreview,
  isTimeModeActive, renderShowcase, renderSyntheticStep, setShowcasePaused,
  selectMapItem, setMapFilter, setTimeMode, writeUrlState,
}) => {
  const find = name => document.querySelector(`[data-observation-${name}]`);
  let exitHandler = null;
  const setExitHandler = handler => { exitHandler = handler; };
  const inspector = document.querySelector("[data-map-inspector]");
  const camera = signalField.querySelector(".map-camera");
  const compact = pane.media("(max-width: 900px)");
  const caseLink = inspector.querySelector("[data-map-link]");
  const controls = find("controls"), progress = find("progress"), status = find("status");
  const previous = find("previous"), playback = find("pause"), next = find("next");
  const indexMenu = find("index"), indexList = find("steps"), playbackState = find("playback-state");
  const contactLink = document.createElement("a");
  contactLink.className = "map-readout__destination text-link observation-contact";
  contactLink.href = "#contact";
  contactLink.dataset.openPanel = "contact";
  contactLink.textContent = "Связаться";
  contactLink.hidden = true;
  playbackState.before(contactLink);
  const showContactLink = visible => {
    if (visible) caseLink.hidden = true;
    else if (!contactLink.hidden) caseLink.hidden = !caseLink.hasAttribute("href");
    contactLink.hidden = !visible;
    playbackState.hidden = visible;
    inspector.classList.toggle("observation-finale", visible);
    signalField.classList.toggle("observation-finale", visible);
  };
  const titleOf = step => step.title || mapItems.find(item => item.id === step.itemId).title;
  let active = false, paused = false, stepIndex = 0, timer = 0, deadline = 0, remaining = 0;

  observationSteps.forEach((step, index) => {
    indexList.add(new Option(`${index + 1}. ${titleOf(step)}`, index));
  });

  const clearTimer = () => {
    if (timer) remaining = Math.max(0, deadline - performance.now());
    window.clearTimeout(timer);
    timer = 0;
  };
  const updateControls = () => {
    const last = stepIndex === observationSteps.length - 1;
    setShowcasePaused(paused || document.hidden);
    if ((last && document.activeElement === playback)
      || (stepIndex === 0 && document.activeElement === previous)) next.focus();
    progress.textContent = `${stepIndex + 1} / ${observationSteps.length}`;
    previous.disabled = stepIndex === 0;
    playback.hidden = last;
    const label = paused ? "Продолжить обзор" : "Приостановить обзор";
    playback.setAttribute("aria-label", label);
    playback.title = label;
    playback.dataset.paused = String(paused);
    playbackState.textContent = last ? "Обзор завершён" : paused ? "На паузе" : "Автопоказ";
    const exitLabel = document.body.hasAttribute("data-overview-from-map") ? "К карте" : "К работам";
    next.querySelector(".observation-controls__finish").textContent = exitLabel;
    next.setAttribute("aria-label", last ? exitLabel : "Следующий шаг");
    next.title = next.getAttribute("aria-label");
    next.classList.toggle("is-last", last);
    indexList.value = stepIndex;
  };
  const pause = () => {
    if (!active || paused) return;
    clearTimer();
    paused = true;
    updateControls();
  };
  const scheduleStep = () => {
    clearTimer();
    setShowcasePaused(paused || document.hidden);
    if (!active || paused || document.hidden) return;
    if (stepIndex === observationSteps.length - 1) {
      paused = true;
      updateControls();
      return;
    }
    deadline = performance.now() + remaining;
    timer = window.setTimeout(() => {
      timer = 0;
      renderStep(stepIndex + 1);
    }, remaining);
  };
  const frameStep = step => {
    const position = getStepPosition(step);
    const x = Math.max(-5.2, Math.min(5.2, (50 - position.x) * 0.12));
    const y = Math.max(-3.6, Math.min(3.6, (54 - position.y) * 0.09));
    let offsetY = y + "%";
    if (step.contact && compact.matches) {
      const glyph = camera.querySelector(".map-node.is-selected .map-node__glyph");
      if (glyph) {
        const bounds = glyph.getBoundingClientRect();
        // Subtract the current animation's translation before framing the star.
        const transform = getComputedStyle(camera).transform;
        const translatedY = new DOMMatrixReadOnly(transform === "none" ? undefined : transform).m42;
        const availableY = inspector.getBoundingClientRect().top - bounds.height * .75;
        offsetY = Math.round(Math.min(y * camera.offsetHeight / 100, availableY - (bounds.bottom - translatedY))) + "px";
      }
    }
    signalField.style.setProperty("--observation-camera-x", x + "%");
    signalField.style.setProperty("--observation-camera-y", offsetY);
  };
  let finalFrame = 0;
  const syncFinalFrame = () => {
    if (contactLink.hidden || finalFrame) return;
    finalFrame = requestAnimationFrame(() => {
      finalFrame = 0;
      if (!contactLink.hidden) frameStep(observationSteps[stepIndex]);
    });
  };
  const finalLayout = new ResizeObserver(syncFinalFrame);
  finalLayout.observe(inspector);
  finalLayout.observe(camera);
  const finalPoint = camera.querySelector(`[data-map-id="${observationSteps.at(-1).itemId}"]`);
  if (finalPoint) {
    new MutationObserver(syncFinalFrame).observe(finalPoint, { attributes: true, attributeFilter: ["style"] });
    finalPoint.addEventListener("transitionend", event => {
      if (event.target === finalPoint && (event.propertyName === "top" || event.propertyName === "left")) syncFinalFrame();
    });
  }
  camera.addEventListener("transitionend", event => {
    if (event.target === camera && event.propertyName === "transform") syncFinalFrame();
  });
  compact.addEventListener("change", syncFinalFrame);
  function renderStep(index) {
    if (!active) return;
    clearTimer();
    stepIndex = Math.max(0, Math.min(observationSteps.length - 1, Number(index) || 0));
    const step = observationSteps[stepIndex];
    remaining = step.duration || 0;
    renderShowcase(step);
    if (step.itemId) selectMapItem(step.itemId, { reveal: true, updateHistory: false, overview: step });
    else renderSyntheticStep(step);
    showContactLink(Boolean(step.contact));
    frameStep(step);
    updateControls();
    status.textContent = `Обзор работ: шаг ${stepIndex + 1} из ${observationSteps.length}. ${titleOf(step)}`;
    writeUrlState({ point: null, route: "observation", step: stepIndex + 1, view: null }, { replace: true });
    scheduleStep();
  }
  const chooseStep = index => {
    paused = true;
    renderStep(index);
  };
  const stop = ({ updateHistory = true, closeInspector = true } = {}) => {
    clearTimer();
    active = false;
    paused = false;
    controls.hidden = true;
    indexMenu.hidden = true;
    showContactLink(false);
    delete signalField.dataset.observationActive;
    renderShowcase();
    for (const property of ["--observation-camera-x", "--observation-camera-y"]) signalField.style.removeProperty(property);
    if (closeInspector) clearMapSelection();
    if (updateHistory) writeUrlState({ route: null, step: null, point: closeInspector ? null : getSelectedMapId() }, { replace: true });
  };
  const start = ({ step = 0, autoplay = true, updateHistory = true, source = "direct" } = {}) => {
    if (isTimeModeActive()) setTimeMode(false, { updateHistory: false, restoreFilter: false });
    setMapFilter("all", { updateHistory: false });
    hideMapPreview({ immediate: true });
    active = true;
    paused = !autoplay || reducedMotion.matches || compact.matches;
    signalField.setAttribute("data-observation-active", "");
    controls.hidden = false;
    indexMenu.hidden = false;
    if (updateHistory) {
      trackPortfolioEvent("observation_start", { source });
      writeUrlState({ route: "observation", step: Number(step) + 1, point: null, view: null, filter: null, hash: "#map" });
      history.replaceState({ ...history.state, overviewFromMap: source === "map" }, "");
    } else if (history.state?.route === "observation" && typeof history.state.overviewFromMap === "boolean") {
      document.body.toggleAttribute("data-overview-from-map", history.state.overviewFromMap);
    }
    renderStep(step);
  };
  const exit = () => {
    stop();
    exitHandler?.();
  };
  const finish = () => {
    trackPortfolioEvent("observation_complete", { source: "route" });
    exit();
  };
  previous.addEventListener("click", () => chooseStep(stepIndex - 1));
  next.addEventListener("click", () => stepIndex === observationSteps.length - 1 ? finish() : chooseStep(stepIndex + 1));
  playback.addEventListener("click", () => {
    paused = !paused;
    updateControls();
    scheduleStep();
  });
  indexList.addEventListener("change", () => chooseStep(indexList.value));
  indexList.addEventListener("focus", pause);
  inspector.addEventListener("pointerdown", event => {
    if (!event.target.closest("[data-observation-controls]")) pause();
  });
  inspector.addEventListener("wheel", pause, { passive: true });
  reducedMotion.addEventListener("change", () => { if (reducedMotion.matches) pause(); });
  document.addEventListener("visibilitychange", () => { if (active) scheduleStep(); });
  document.addEventListener("keydown", event => {
    if (!active || event.defaultPrevented || event.target.closest("input, textarea, select, [contenteditable=true]")
      || event.altKey || event.metaKey || event.ctrlKey) return;
    if (["Tab", "PageDown", "PageUp", "ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) pause();
    if (event.key === "ArrowLeft" && stepIndex > 0) {
      event.preventDefault();
      chooseStep(stepIndex - 1);
    } else if (event.key === "ArrowRight" && stepIndex < observationSteps.length - 1) {
      event.preventDefault();
      chooseStep(stepIndex + 1);
    }
  }, true);
  return { get active() { return active; }, get step() { return stepIndex; }, start, steps: observationSteps, stop, exit, setExitHandler };
};

export { createObservationRoute, observationSteps };
