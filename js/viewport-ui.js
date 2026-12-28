import {pane} from './pane-viewport.js';

if(CSS.supports("(-webkit-backdrop-filter: none) and (corner-shape: superellipse(1.7))")){for(const t of document.querySelectorAll(".command-results,.site-header,.analytics-notice,.point-preview,.system-dock")){t.addEventListener("scroll",()=>{t.style.setProperty("--glass-scroll",t.scrollTop+"px")},{passive:true})}}const scrollRegionFromKey=(t,e,o)=>{if(t.target.matches("input, select, textarea")||!["ArrowDown","ArrowUp","PageDown","PageUp","Home","End"].includes(t.key))return;const s=e.scrollHeight-e.clientHeight;const n=t.key.startsWith("Page")?e.clientHeight*.82:48;const i=t.key==="Home"?0:t.key==="End"?s:e.scrollTop+(["ArrowDown","PageDown"].includes(t.key)?n:-n);t.preventDefault();e.scrollTo({top:Math.max(0,Math.min(s,i)),behavior:o?"auto":"smooth"})};const compactCommandViewport=pane.media("(max-width: 900px)");const commandViewportProperties=["--command-focus-left","--command-focus-top","--command-focus-width"];const clearCommandViewportPosition=()=>{commandViewportProperties.forEach(t=>{document.documentElement.style.removeProperty(t)})};const setCommandGeometry=(t,e,o)=>{for(const[s,n]of Object.entries(o)){t.style.setProperty(`--command-${e}-${s}`,typeof n==="number"?n.toFixed(2)+"px":n)}};const getCommandVisualViewport=()=>{const t=pane.visualViewport;return{height:t?.height||pane.height,left:t?.offsetLeft||0,top:t?.offsetTop||0,width:t?.width||pane.width}};const positionDetachedCommandResults=()=>{const t=document.querySelector("[data-command-form]");const e=document.querySelector("[data-command-results]");const o=document.querySelector("[data-command-status]");if(!t||!e)return;const s=compactCommandViewport.matches;const n=s&&t.classList.contains("is-open");for(const s of[t,e,o].filter(Boolean)){const e=n&&!s.hidden&&(s===t||s.classList.contains("is-open"));if(e&&s.showPopover){s.setAttribute("popover","manual");if(!s.matches(":popover-open"))s.showPopover()}else if(s.hasAttribute("popover")){if(s.matches(":popover-open"))s.hidePopover();s.removeAttribute("popover")}}const i=t.getBoundingClientRect();const a=s?t:t.closest("[data-floating-console]")||t;const r=a.getBoundingClientRect();const m=getCommandVisualViewport();if(n){const t=window.visualViewport;const e=document.getElementById("map-pane").getBoundingClientRect();m.left=Math.max(t?.offsetLeft||0,e.left);m.width=Math.max(0,Math.min((t?.offsetLeft||0)+(t?.width||innerWidth),e.right)-m.left);const o=parseFloat(getComputedStyle(document.getElementById("split-shell")).paddingBottom)||0;m.height=Math.max(0,Math.min(m.top+(t?.height||innerHeight),innerHeight-o)-m.top)}const c=8;let l=r.top;let d=r.bottom;const h=s?r.right-i.left:Math.max(r.right-i.left,Math.min(r.width,640));let p=Math.min(h,Math.max(0,m.width-c*2));let u=Math.max(m.left+c,Math.min(r.right-p,m.left+m.width-c-p));if(n){l=Math.max(m.top+c,m.top+m.height-i.height-c);d=l+i.height;u=m.left+c;p=Math.max(0,m.width-c*2);setCommandGeometry(document.documentElement,"focus",{left:u,top:l,width:p});l=t.getBoundingClientRect().top;d=l+i.height}else{clearCommandViewportPosition()}const f=Math.max(0,l-m.top-c*2);const g=Math.max(0,m.top+m.height-d-c*2);[e,o].filter(Boolean).forEach(t=>{setCommandGeometry(t,"results",{left:u,width:p});const e=t.style.getPropertyValue("--glass-scroll");if(e)t.style.removeProperty("--glass-scroll");const o=t.scrollHeight;const s=!n&&(o>f&&g>f);let i=s?g:f;const a=[...t.children].map(t=>t.offsetTop+t.offsetHeight/2).filter(t=>t<=i).at(-1);if(o>i&&a)i=a;t.dataset.placement=s?"below":"above";setCommandGeometry(t,"results",{"max-height":i,top:s?d+c:n?l-c-Math.min(i,o):"auto",bottom:s||n?"auto":pane.height-l+c});if(e)t.style.setProperty("--glass-scroll",t.scrollTop+"px")})};let commandPositionFrame=0;const scheduleDetachedCommandResultsPosition=()=>{window.cancelAnimationFrame(commandPositionFrame);commandPositionFrame=window.requestAnimationFrame(positionDetachedCommandResults)};pane.visualViewport?.addEventListener("resize",scheduleDetachedCommandResultsPosition,{passive:true});pane.visualViewport?.addEventListener("scroll",scheduleDetachedCommandResultsPosition,{passive:true});window.addEventListener("resize",scheduleDetachedCommandResultsPosition,{passive:true});

const floatingConsoleModules = Array.from(document.querySelectorAll("[data-floating-console]"));
const floatingConsoleMedia = window.matchMedia(
  "(min-width: 901px) and (hover: hover) and (pointer: fine)",
);
const consoleInteractiveSelector = [
  "a",
  "button",
  "input",
  "textarea",
  "select",
  "label",
  "form",
  "[data-console-text]",
  "[contenteditable='true']",
].join(",");

const getConsoleOffset = (module) => ({
  x: Number.parseFloat(module.dataset.dragX || "0") || 0,
  y: Number.parseFloat(module.dataset.dragY || "0") || 0,
});

const authorCard = document.querySelector('.site-header');
const authorField = document.querySelector('.whoop-field');
const stackedStory = matchMedia('(max-width:999px)');
const syncCompactControlGeometry = () => {
  const close = document.querySelector('#story-pane [data-close-story]');
  if (pane.width > 900 || !stackedStory.matches) {
    close?.style.removeProperty('--control-target');
    document.querySelector('#story-pane')?.style.removeProperty('--story-close-inset');
  }
  if (pane.width > 900) return;
  const toggle = document.querySelector('[data-constellation-nav-toggle]');
  const mark = toggle?.querySelector('.constellation-nav__cluster');
  const map = document.querySelector('.map-surface');
  if (!toggle || !mark || !map || toggle.getAttribute('aria-expanded') === 'true') return;
  const button = toggle.getBoundingClientRect();
  const icon = mark.getBoundingClientRect();
  if (!button.width || !icon.width) return;
  const write = (element, name, value) => {
    const next = `${value.toFixed(2)}px`;
    if (element.style.getPropertyValue(name) !== next) element.style.setProperty(name, next);
  };
  write(map, '--compact-menu-bottom', button.bottom - map.getBoundingClientRect().top);
  const name = authorCard?.querySelector('.brand__name');
  if (name) write(authorCard, '--author-menu-text-width', Math.max(0, button.left - name.getBoundingClientRect().left));
  const inspector = document.querySelector('.map-inspector.has-reading-frame:not(.is-case-view).is-open');
  const inspectorClose = inspector?.querySelector('[data-close-inspector]');
  if (inspectorClose) write(inspector, '--compact-inspector-axis-padding', Math.max(0,
    inspector.getBoundingClientRect().right - icon.left - icon.width / 2 - inspectorClose.getBoundingClientRect().width / 2));
  const story = document.querySelector('#story-pane');
  if (stackedStory.matches && story && document.body.classList.contains('has-story-pane')) {
    const right = story.getBoundingClientRect().left + story.clientLeft + story.clientWidth;
    const centre = icon.left + icon.width / 2;
    close?.style.removeProperty('--control-target');
    const target = Math.max(44, Math.min(close?.getBoundingClientRect().width || button.width, (right - centre) * 2));
    if (close) write(close, '--control-target', target);
    write(story, '--story-close-inset', right - centre - target / 2);
  }
};
let compactGeometryFrame = 0;
const compactGeometryResize = new ResizeObserver(() => {
  if (!compactGeometryFrame) compactGeometryFrame = requestAnimationFrame(() => { compactGeometryFrame = 0; syncCompactControlGeometry(); });
});
document.querySelectorAll('[data-constellation-nav-toggle], #story-pane').forEach(element => compactGeometryResize.observe(element));
const syncAuthorField = () => {
  if (!authorCard || !authorField) return;
  const card = authorCard.getBoundingClientRect();
  const map = authorField.parentElement.getBoundingClientRect();
  authorField.style.cssText = `left:${card.left-map.left-112}px;top:${card.top-map.top-96}px;width:${card.width+208}px;height:${card.height+192}px`;
};
const syncAuthorPresence = () => {
  if (!authorCard) return;
  const reading = document.body.classList.contains("has-content-panel")
    || document.body.classList.contains("has-settings-panel")
    || Boolean(document.querySelector(".map-inspector.is-open"));
  document.body.classList.toggle("has-reading-surface", reading);
  authorCard.inert = (reading && !document.body.classList.contains("has-contact-consoles"))
    || document.body.matches(".has-constellation-nav, .has-command-focus");
  syncAuthorField();
  syncCompactControlGeometry();
  window.dispatchEvent(new CustomEvent("author-presence-change"));
};
let authorPresenceFrame = 0;
if (authorCard) new ResizeObserver(() => {
  if (authorPresenceFrame) return;
  authorPresenceFrame = requestAnimationFrame(() => { authorPresenceFrame = 0; syncAuthorPresence(); });
}).observe(authorCard);
window.addEventListener("reading-surface-change", syncAuthorPresence);
new MutationObserver(syncAuthorPresence).observe(document.body, { attributes: true, attributeFilter: ["class"] });
const authorInspector = document.querySelector(".map-inspector");
if (authorInspector) new MutationObserver(syncAuthorPresence).observe(authorInspector, { attributes: true, attributeFilter: ["class"] });
syncAuthorPresence();

const setConsoleOffset = (module, x, y) => {
  module.dataset.dragX = x.toFixed(2);
  module.dataset.dragY = y.toFixed(2);
  module.style.setProperty("--console-drag-x", `${x.toFixed(2)}px`);
  module.style.setProperty("--console-drag-y", `${y.toFixed(2)}px`);
  if (module.classList.contains("control-console")) {
    const { top, height } = module.getBoundingClientRect();
    document.documentElement.style.setProperty("--console-clearance", `${height ? pane.height - top + y : 0}px`);
  }
  if (module === authorCard) syncAuthorField();
};

const clampConsoleOffset = (module, desiredX, desiredY, basePosition = null) => {
  const margin = 8;
  const currentOffset = getConsoleOffset(module);
  const rect = module.getBoundingClientRect();
  const baseLeft = basePosition?.left ?? rect.left - currentOffset.x;
  const baseTop = basePosition?.top ?? rect.top - currentOffset.y;
  const minimumX = margin - baseLeft;
  const maximumX = pane.width - margin - baseLeft - rect.width;
  const minimumY = margin - baseTop;
  const maximumY = pane.height - margin - baseTop - rect.height;

  return {
    x: Math.min(Math.max(desiredX, minimumX), Math.max(minimumX, maximumX)),
    y: Math.min(Math.max(desiredY, minimumY), Math.max(minimumY, maximumY)),
  };
};

floatingConsoleModules.forEach((module) => {
  module.addEventListener("pointerdown", (event) => {
    if (
      !floatingConsoleMedia.matches
      || event.button !== 0
      || event.target.closest(consoleInteractiveSelector)
    ) {
      return;
    }

    const startOffset = getConsoleOffset(module);
    const startRect = module.getBoundingClientRect();
    const basePosition = {
      left: startRect.left - startOffset.x,
      top: startRect.top - startOffset.y,
    };
    const startPointer = { x: event.clientX, y: event.clientY };
    let hasFinished = false;

    const finishDrag = (finishEvent) => {
      if (hasFinished || finishEvent.pointerId !== event.pointerId) {
        return;
      }

      hasFinished = true;
      module.classList.remove("is-dragging");
      scheduleDetachedCommandResultsPosition();
      module.removeEventListener("pointermove", moveModule);
      module.removeEventListener("pointerup", finishDrag);
      module.removeEventListener("pointercancel", finishDrag);
      module.removeEventListener("lostpointercapture", finishDrag);

      if (module.hasPointerCapture?.(event.pointerId)) {
        module.releasePointerCapture(event.pointerId);
      }
    };

    const moveModule = (moveEvent) => {
      if (moveEvent.pointerId !== event.pointerId) {
        return;
      }

      const nextOffset = clampConsoleOffset(
        module,
        startOffset.x + moveEvent.clientX - startPointer.x,
        startOffset.y + moveEvent.clientY - startPointer.y,
        basePosition,
      );

      moveEvent.preventDefault();
      setConsoleOffset(module, nextOffset.x, nextOffset.y);
      positionDetachedCommandResults();
    };

    event.preventDefault();
    module.classList.add("is-dragging");
    module.addEventListener("pointermove", moveModule);
    module.addEventListener("pointerup", finishDrag);
    module.addEventListener("pointercancel", finishDrag);
    module.addEventListener("lostpointercapture", finishDrag);
    module.setPointerCapture?.(event.pointerId);
  });
});

const syncConsoleBounds = () => {
  syncCompactControlGeometry();
  if (!floatingConsoleMedia.matches) {
    floatingConsoleModules.forEach((module) => setConsoleOffset(module, 0, 0));
    return;
  }

  const navigation = document.querySelector(".control-console");
  if (navigation?.getClientRects().length && pane.width > 900) {
    const offset = getConsoleOffset(navigation);
    setConsoleOffset(navigation, offset.x, offset.y);
  }

  floatingConsoleModules.forEach((module) => {
    const rect = module.getBoundingClientRect();
    if (!rect.width || !rect.height || pane.width <= 900) return;
    const currentOffset = getConsoleOffset(module);
    const nextOffset = clampConsoleOffset(module, currentOffset.x, currentOffset.y);
    setConsoleOffset(module, nextOffset.x, nextOffset.y);
  });

  scheduleDetachedCommandResultsPosition();
};

const consoleResize = new ResizeObserver(() => requestAnimationFrame(syncConsoleBounds));
floatingConsoleModules.forEach(module => consoleResize.observe(module));
window.addEventListener("resize", syncConsoleBounds);
floatingConsoleMedia.addEventListener?.("change", syncConsoleBounds);

export {
  scrollRegionFromKey,
  clearCommandViewportPosition,
  compactCommandViewport,
  getConsoleOffset,
  positionDetachedCommandResults,
  scheduleDetachedCommandResultsPosition,
  setConsoleOffset,
};
