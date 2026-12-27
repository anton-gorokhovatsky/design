// shared preferences, typography, theme, and clock.
import { getScrollEdgeInsets } from "./scroll-edges.js";

const root = document.documentElement;
const setFocusModality = (modality) => {
  root.dataset.focusModality = modality;
};

setFocusModality("pointer");

window.addEventListener("pointerdown", () => {
  setFocusModality("pointer");
}, { capture: true, passive: true });

window.addEventListener("touchstart", () => {
  setFocusModality("pointer");
}, { capture: true, passive: true });

window.addEventListener("keydown", (event) => {
  if (event.key === "Tab") {
    setFocusModality("keyboard");
  }
}, { capture: true });

const shortRussianUiWords = [
  "а", "без", "в", "во", "для", "до", "за", "и", "из", "или",
  "к", "ко", "на", "над", "не", "ни", "но", "о", "об", "от",
  "по", "под", "при", "про", "с", "со", "у", "вне", "обо", "из-за", "из-под",
].join("|");
const shortRussianUiWordPattern = new RegExp(
  `(?<=^|[\\s([«„\"'])(${shortRussianUiWords})[\\t \\r\\n]+(?=\\S)`,
  "giu",
);
// Keep Russian particles on their word. Search and URLs retain the source spelling.
const typographUiText = (value = "") => String(value)
  .replace(shortRussianUiWordPattern, "$1\u00a0")
  .replace(/(?<=[а-яё])-(?=(?:то|нибудь|либо|таки|ка)(?![\p{L}\p{N}-]))/giu, "\u2011")
  .replace(/(?<!\p{L})из-(за|под)(?=\u00a0)/giu, word => word.replace("-", "\u2011"));
const themeChoices = Array.from(document.querySelectorAll("[data-theme-choice]"));
const themeGroups = [...document.querySelectorAll('.preference-choices')];
const syncThemeIndicators = (animate = false) => themeGroups.forEach(group => {
  const choice = group.querySelector('input:checked')?.parentElement;
  if (!choice?.offsetWidth) { delete group.dataset.themeReady; return; }
  if (!animate) delete group.dataset.themeReady;
  const frame = group.getBoundingClientRect(), rect = choice.getBoundingClientRect();
  const x = group.offsetWidth / frame.width, y = group.offsetHeight / frame.height;
  for (const [name, value] of Object.entries({
    x: (rect.left - frame.left) * x - group.clientLeft - 2,
    y: (rect.top - frame.top) * y - group.clientTop - 2,
    width: rect.width * x, height: rect.height * y,
  })) group.style.setProperty(`--theme-choice-${name}`, `${value.toFixed(3)}px`);
  if (!group.hasAttribute('data-theme-ready')) {
    getComputedStyle(group, '::before').transform;
    group.dataset.themeReady = '';
  }
});
themeGroups.forEach(group => group.addEventListener("focusin", () => {
  // Run after the browser's native focus scroll, and include the drawn ring.
  requestAnimationFrame(() => {
    const body = group.closest(".settings-panel__body");
    if (!body || !group.contains(document.activeElement)) return;
    const style = getComputedStyle(group);
    const ring = Math.max(0, parseFloat(style.outlineOffset)) + parseFloat(style.outlineWidth);
    const readerStyle = getComputedStyle(body);
    const masked = (readerStyle.maskImage || readerStyle.webkitMaskImage || "none") !== "none";
    const depth = masked ? parseFloat(readerStyle.getPropertyValue("--scroll-edge-depth")) || 0 : 0;
    // Native focus scrolling precedes the edge controller's next frame. Derive
    // its current insets from the real position, not the previous frame's CSS.
    // Recheck once if revealing the group creates a previously absent top edge.
    for (let pass = 0; pass < 2; pass++) {
      const insets = getScrollEdgeInsets(body.clientHeight, body.scrollHeight, body.scrollTop, depth);
      const frame = group.getBoundingClientRect(), viewport = body.getBoundingClientRect();
      const top = viewport.top + insets.top, bottom = viewport.bottom - insets.bottom;
      if (frame.height + ring * 2 > bottom - top) return;
      const shift = frame.top - ring < top ? frame.top - ring - top
        : Math.max(0, frame.bottom + ring - bottom);
      if (!shift) break;
      body.scrollTo({ top: body.scrollTop + (shift > 0 ? Math.ceil(shift) : Math.floor(shift)), behavior: "instant" });
    }
  });
}));
const themeResize = new ResizeObserver(() => syncThemeIndicators());
themeGroups.forEach(group => [group, ...group.children].forEach(element => themeResize.observe(element)));
const themeColor = document.querySelector('meta[name="theme-color"]');
const motionToggles = Array.from(document.querySelectorAll("[data-motion-toggle]"));
const motionStates = Array.from(document.querySelectorAll("[data-motion-system]"));
const contrastToggles = Array.from(document.querySelectorAll("[data-contrast-toggle]"));
const contrastStates = Array.from(document.querySelectorAll("[data-contrast-system]"));
const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
const systemReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const systemContrast = window.matchMedia("(prefers-contrast: more)");
const captureMode = new URLSearchParams(window.location.search).has("og");
const readPreferenceFlag = (key) => {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
};
const writePreferenceFlag = (key, enabled) => {
  try {
    if (enabled) {
      window.localStorage.setItem(key, "1");
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // System preferences remain authoritative when storage is unavailable.
  }
};
const createEffectivePreference = ({
  mediaQuery,
  storageKey,
  rootAttribute,
  toggles,
  stateElements,
}) => {
  const preference = new EventTarget();
  let forced = readPreferenceFlag(storageKey);

  Object.defineProperty(preference, "matches", {
    get: () => mediaQuery.matches || forced,
  });

  const sync = ({ notify = false } = {}) => {
    if (preference.matches) {
      root.dataset[rootAttribute] = "true";
    } else {
      delete root.dataset[rootAttribute];
    }

    stateElements.forEach((element) => {
      element.hidden = !mediaQuery.matches;
    });
    toggles.forEach((toggle) => {
      toggle.setAttribute("aria-checked", String(preference.matches));
      const systemIds = stateElements.map(element => element.id);
      const description = (toggle.getAttribute("aria-describedby") || "").split(/\s+/).filter(id => id && !systemIds.includes(id));
      const note = stateElements.find(element => toggle.closest(".preference-option")?.contains(element));
      if (mediaQuery.matches && note?.id) description.push(note.id);
      toggle.setAttribute("aria-describedby", description.join(" "));
      toggle.toggleAttribute("disabled", mediaQuery.matches);
    });

    if (notify) {
      preference.dispatchEvent(new Event("change"));
    }
  };

  toggles.forEach((toggle) => {
    toggle.addEventListener("click", () => {
      if (mediaQuery.matches) {
        return;
      }

      forced = !forced;
      writePreferenceFlag(storageKey, forced);
      sync({ notify: true });
    });
  });

  mediaQuery.addEventListener?.("change", () => sync({ notify: true }));
  sync();

  return preference;
};
const reducedMotion = createEffectivePreference({
  mediaQuery: systemReducedMotion,
  storageKey: "anton-signal-reduced-motion",
  rootAttribute: "reduceMotion",
  toggles: motionToggles,
  stateElements: motionStates,
});
createEffectivePreference({
  mediaQuery: systemContrast,
  storageKey: "anton-signal-high-contrast",
  rootAttribute: "contrast",
  toggles: contrastToggles,
  stateElements: contrastStates,
});

const readThemeMode = () => {
  try {
    const storedMode = window.localStorage.getItem("anton-signal-theme");
    return storedMode === "light" || storedMode === "dark"
      ? storedMode
      : "system";
  } catch {
    return "system";
  }
};
let themeMode = captureMode
  ? "dark"
  : root.dataset.themeMode || readThemeMode();
const getEffectiveTheme = (mode) => (
  mode === "system"
    ? (systemTheme.matches ? "dark" : "light")
    : mode
);
let themePaintFrame = 0;
const paintTheme = () => {
  themePaintFrame = 0;
  const theme = getEffectiveTheme(themeMode);
  if (root.dataset.theme !== theme) root.dataset.theme = theme;
  themeColor?.setAttribute("content", theme === 'dark' ? "#11120f" : "#eeede7");
};
const setThemeMode = (mode, persist = false) => {
  themeMode = mode === "light" || mode === "dark" ? mode : "system";
  root.dataset.themeMode = themeMode;
  themeChoices.forEach((choice) => {
    choice.checked = choice.dataset.themeChoice === themeMode;
  });
  syncThemeIndicators(persist);

  cancelAnimationFrame(themePaintFrame);
  // Paint the control's first frame before theme-dependent map canvases redraw.
  if (persist && root.dataset.focusModality !== 'keyboard' && !reducedMotion.matches) {
    themePaintFrame = requestAnimationFrame(() => {
      themePaintFrame = requestAnimationFrame(paintTheme);
    });
  } else paintTheme();

  if (persist) {
    try {
      if (themeMode === "system") {
        window.localStorage.removeItem("anton-signal-theme");
      } else {
        window.localStorage.setItem("anton-signal-theme", themeMode);
      }
    } catch {
      // The interface remains usable when storage is blocked.
    }
  }
};

setThemeMode(themeMode);

themeChoices.forEach((choice) => {
  choice.addEventListener("change", () => {
    if (choice.checked) setThemeMode(choice.dataset.themeChoice, true);
  });
});

systemTheme.addEventListener?.("change", () => {
  if (themeMode === "system") {
    setThemeMode("system");
  }
});

const clock = document.querySelector("[data-clock]");
const updateClock = () => {
  if (!clock) {
    return;
  }

  clock.textContent = new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Moscow",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
};

if (captureMode) {
  if (clock) {
    clock.textContent = "";
  }
} else {
  updateClock();
  window.setInterval(updateClock, 30000);
}

export {
  captureMode,
  reducedMotion,
  root,
  typographUiText,
};

export function setLinkedText(element, value, reference) {
  const text = typographUiText(value);
  if (!reference) {
    element.textContent = text;
    return;
  }
  const parts = [];
  let cursor = 0;
  for (const { label, href } of [].concat(reference)) {
    const title = typographUiText(label);
    const start = text.indexOf(title, cursor);
    if (!title || start < 0) continue;
    const link = document.createElement("a");
    link.className = "text-link text-link--inline";
    link.href = href;
    link.textContent = title;
    link.target = "_blank";
    link.rel = "noreferrer";
    parts.push(text.slice(cursor, start), link);
    cursor = start + title.length;
  }
  element.replaceChildren(...parts, text.slice(cursor));
}
// Shared by modal controllers: layout rectangles alone include invisible controls.
export const getTabStops = (root) => Array.from(root.querySelectorAll(
  'a[href], button, input, select, textarea, iframe, [tabindex]',
)).filter(element => element.tabIndex >= 0
  && !element.matches(':disabled')
  && !element.closest('[hidden], [inert]')
  && element.getClientRects().length > 0
  && getComputedStyle(element).visibility === 'visible');
