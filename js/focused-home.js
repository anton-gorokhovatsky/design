import{pane as e}from"./pane-viewport.js";import{mapItems as t,getMapPreviewPoster as a,principleItems as n}from"./map-data.js";import{updateWorkTags as i}from"./work-tags.js";import{setLinkedText as o}from"./preferences.js";import{mapButtons as r,clearMapSelection as s,selectMapItem as c,requestMapLinksRender as d,syncMapNodeAvailability as l,setMapRovingId as u,setTimeMode as m}from"./map-engine.js";const p=e.media("(max-width: 900px)"),h=matchMedia("(max-width: 999px)"),f=document.querySelector(".focused-home"),y=f.querySelector(".focused-home__map"),b=document.querySelector("[data-map-camera]"),v=document.querySelector("[data-map-labels]"),w=document.querySelector(".site-header"),g=[b,v,w].map(e=>{const t=document.createComment("Original map placement");return e.before(t),t}),S=document.querySelector("[data-focused-map-open]"),L=document.querySelector("[data-focused-return]"),q=document.querySelector(".mobile-first-dock"),k=document.querySelector(".point-preview"),E=k.querySelector("h2"),P=k.querySelector(".point-preview__actions"),A=P.querySelector(".point-preview__link"),x=P.querySelector("[data-open-principles]"),C=k.querySelector("button"),_=document.querySelector("[data-practice-map]");_.after(k);let R=null,j=!1,M=!1,F=!1,B=!1,O=0,$=[];function U(){O++,$.forEach(e=>e.cancel()),$=[],document.body.classList.remove("is-map-switching")}async function z(t,a){const n=[b,v,...document.querySelectorAll(".spatial-field, .project-satellites")],i=n.map(e=>{const t=getComputedStyle(e);return{opacity:t.opacity,filter:t.filter}});U();const o=()=>Z(t,{write:!0,focus:!0});if(!a.detail||"true"===document.documentElement.dataset.reduceMotion||matchMedia("(prefers-reduced-motion: reduce)").matches)return o();const r=O,s={opacity:0,filter:"blur(6px)"},c=getComputedStyle(document.documentElement),d=(e,t,a)=>($=n.map((n,i)=>n.animate(e(i),{duration:t,easing:c.getPropertyValue("--motion-"+a).trim(),fill:"both"})),Promise.all($.map(e=>e.finished.catch(()=>{}))));document.body.classList.add("is-map-switching"),e.syncState(),await d(e=>[i[e],s],80,"exit"),r===O&&(o(),await new Promise(e=>requestAnimationFrame(()=>requestAnimationFrame(e))),r===O&&($.forEach(e=>e.cancel()),await d(()=>[s,{opacity:1,filter:"blur(0px)"}],200,"enter"),r===O&&U()))}const K=n.length,H={one:"принцип",few:"принципа",many:"принципов"}[new Intl.PluralRules("ru").select(K)],D="principle-data-intuition",I="focused-principle-count",N={garage:["ИНСТИТУЦИИ","Музей «Гараж»"],"a-house":["","A–House"],narkomfin:["","Дом Наркомфина"],"private-practice":["ПРОЕКТЫ","Частная практика"],eleven:["","Челлендж «11 111»"],"ks-fish":["","Рыбная лавка"],"principle-data-intuition":["ПРИНЦИПЫ","Аналитика и интуиция"],running:["ЛИЧНОЕ","Бег"],youtube:["","YouTube"]};for(const[e,[t,a]]of Object.entries(N)){const n=document.querySelector(`[data-map-label-id="${e}"]`);if(n.classList.add("direction-landmark"),n.replaceChildren(),t){const a=document.createElement("small");a.className="direction-landmark__kind",e===D?(a.id=I,a.textContent=`${K} ${H}`):a.textContent=t,n.append(a)}const i=document.createElement("span");i.textContent=a,n.append(i);const o=r.get(e);"youtube"!==e&&n.classList.add("mobile-landmark"),n.addEventListener("click",()=>{p.matches&&!o.inert&&o.click()});const s=()=>n.toggleAttribute("data-mobile-hidden",o.inert||"true"===o.getAttribute("aria-hidden"));new MutationObserver(s).observe(o,{attributes:!0,attributeFilter:["inert","aria-hidden"]}),s()}const T={eleven:"Сайт велопроекта Виктора Доронина: 11 111 км за 31 день. История заезда, маршрут и ритм дня и ночи.","ks-fish":"Каталог, рецепты и «Судовой журнал» московской рыбной лавки.",[D]:"О данных, интуиции и том, как рождается идея продукта.",youtube:"Игровые видео и любимый стрим Дмитрия Куплинова."},V=e=>"garage"===e.id?"О работе в Музее":"private-practice"===e.id?"Проекты частной практики":"practice"===e.kind?"Читать принцип":"running"===e.id?"О беге":"personal"===e.kind?"Подробнее":"project"===e.kind?"Открыть кейс":"Подробнее о работе";
function Y(id, replace = false) {
  const url = new URL(location.href);
  const previewEntry = !url.searchParams.has("preview") && id;
  if (id) url.searchParams.set("preview", id);
  else url.searchParams.delete("preview");
  history[replace ? "replaceState" : "pushState"]({...history.state,previewEntry,pickerProject:null,pickerRow:null,pickerTop:0,previewTop:0}, "", url);
}
function G(e){return"#principles"===e.hash?null:e.searchParams.get("preview")}function J(){if(!R||k.hidden)return;const t=r.get(R)?.getBoundingClientRect(),a=document.querySelector(".mobile-first-dock").getBoundingClientRect().top,n=Math.max(12,Math.min(w.getBoundingClientRect().bottom,.42*e.height)),i=(n+a)/2,o=t&&t.y+t.height/2>i;k.dataset.placement=o?"above":"below",k.style.setProperty("--preview-top",`${Math.max(68,n+12)}px`)}function Q(e,{write:n=!0,focus:s=!0}={}){const d=t.find(t=>t.id===e);if(!d||!p.matches)return;R=e,c(e,{reveal:!1,updateHistory:!1}),E.textContent=N[e]?.[1]||d.title,k.querySelector(".point-preview__kind").textContent=d.kindLabel;const l=d.description.split(/(?<=[.!?])\s+/)[0],u=T[e]||(l.length>240?l.slice(0,237).replace(/\s+\S*$/,"")+"…":l);o(k.querySelector(".point-preview__description"),u,d.descriptionCredit),i(k,e);const m=k.querySelector(":scope > .work-tags");m&&P.before(m);const h=k.querySelector("img"),f=a(d);h.hidden=!f,k.classList.toggle("has-image",Boolean(f)),f?h.src=f:h.removeAttribute("src"),h.alt="";const y=new URL(location.href);y.searchParams.set("point",e),y.searchParams.set("preview",e),y.hash="map",A.href=y,A.querySelector("span").textContent=V(d),x.hidden="practice"!==d.kind,k.hidden=!1,document.body.classList.add("has-point-preview"),r.forEach((t,a)=>t.setAttribute("aria-expanded",String(a===e))),n&&Y(e),J(),ee(),s&&E.focus({preventScroll:!0})}function W(){R=null,j=!1,k.hidden=!0,document.body.classList.remove("has-point-preview")}function X({focus:e=!0,write:t=!0}={}){const a=R;
if(e&&t&&a&&history.state?.previewEntry===a){
  window.addEventListener("popstate",()=>u(a,{focus:!0}),{once:true});
  history.back();return;
}
W(),s({updateHistory:!1}),t&&Y(null,!0),e&&a&&u(a,{focus:!0})}function Z(t,{write:a=!1,focus:n=!1}={}){(function(e){const t=r.get(D),a=new Set((t.getAttribute("aria-describedby")||"").split(/\s+/).filter(Boolean));e?a.add(I):a.delete(I),a.size?t.setAttribute("aria-describedby",[...a].join(" ")):t.removeAttribute("aria-describedby")})(t=t&&p.matches),t&&m(!1,{updateHistory:!1}),document.body.classList.toggle("has-focused-home",t),document.body.classList.toggle("has-full-mobile-map",p.matches&&!t),document.body.toggleAttribute("data-mobile-preview-ui",p.matches),e.syncState();for(const[e,[a]]of Object.entries(N)){const n=document.querySelector(`[data-map-label-id="${e}"]`);"a-house"===e&&n.classList.toggle("mobile-landmark",t),n.dataset.materialActive=t&&(a||"youtube"===e)?"none":"always"}if(t?(f.prepend(w),y.append(b,v)):[b,v,w].forEach((e,t)=>g[t].after(e)),a){X({focus:!1,write:!1});const e=new URL(location.href);e.searchParams.delete("preview"),t?(e.searchParams.delete("scene"),e.searchParams.delete("view"),e.searchParams.get("filter")==="all"&&e.searchParams.delete("filter")):e.searchParams.set("scene","map"),history.pushState(null,"",e)}l(),u((R&&!r.get(R)?.inert?R:[...r].find(([,e])=>!e.inert)?.[0])||"garage"),r.forEach(e=>e.setAttribute("aria-controls",p.matches?"mobile-point-preview":"map-inspector")),d(),te(),window.dispatchEvent(new Event("resize")),ee(),n&&(t?S:L).focus({preventScroll:!0})}function ee(){const e=h.matches&&document.body.classList.contains("has-story-pane"),t=Boolean(document.querySelector(".map-inspector.is-open"))||document.body.matches(".has-content-panel, .has-settings-panel, .has-constellation-nav, .has-command-focus");if(f.inert=t||!document.body.classList.contains("has-focused-home"),y.inert=e,L.inert=e||t||!document.body.classList.contains("has-full-mobile-map"),b.inert=e||p.matches&&t,v.inert=e||p.matches&&t,q.inert=e||p.matches&&document.body.classList.contains("has-constellation-nav"),k.inert=e||t||k.hidden,M&&!t&&j&&R){const e=R;j=!1,requestAnimationFrame(()=>{R!==e||k.inert||(Q(e,{write:!1,focus:!1}),A.focus({preventScroll:!0}))})}M=t}function te(){document.documentElement.style.setProperty("--focused-author-bottom",`${Math.ceil(w.getBoundingClientRect().bottom)}px`),J()}function ae(t){if(B)return;U();const a="change"===t?.type,n=O;a&&(document.body.classList.add("is-map-switching"),e.syncState()),B=!0;const i=new URL(location.href),o=i.searchParams.get("point"),r=G(i);!t&&p.matches&&o&&history.state?.cardEntry!==o&&!i.searchParams.has("preview")&&"#principles"!==i.hash&&(i.searchParams.set("scene","map"),history.replaceState(history.state,"",i)),Z("map"!==i.searchParams.get("scene")&&"time"!==i.searchParams.get("view")),!r||o&&o!==r?R&&R!==r&&W():(o&&(j=!0),Q(r,{write:!1,focus:!1})),B=!1,a&&requestAnimationFrame(()=>requestAnimationFrame(()=>{n===O&&(document.body.classList.remove("is-map-switching"),e.syncState())}))}window.addEventListener("mobile-point-request",e=>Q(e.detail.id)),C.addEventListener("click",()=>X()),A.addEventListener("click",e=>{e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||(e.preventDefault(),j=!0,c(R,{reveal:!0}))}),document.addEventListener("keydown",e=>{"Escape"===e.key&&R&&!k.inert&&(e.preventDefault(),e.stopImmediatePropagation(),X())},!0),S.addEventListener("click",e=>z(!1,e)),L.addEventListener("click",e=>z(!0,e)),document.querySelector("[data-start-observation]").addEventListener("click",()=>{X({focus:!1}),document.body.classList.contains("has-focused-home")&&(F=!0,Z(!1))},!0),new MutationObserver(()=>{p.matches&&_.hasAttribute("data-time-view")&&document.body.classList.contains("has-focused-home")&&(X({focus:!1,write:!1}),Z(!1)),F&&!_.hasAttribute("data-observation-active")&&(F=!1,Z(!0))}).observe(_,{attributes:!0,attributeFilter:["data-observation-active","data-time-view"]}),window.addEventListener("popstate",ae),window.addEventListener("portfolio-url-change",()=>{R&&G(new URL(location.href))!==R&&W()}),p.addEventListener("change",ae),h.addEventListener("change",ee),window.addEventListener("resize",()=>{e.refresh(),te()}),window.addEventListener("reading-surface-change",ee),new MutationObserver(ee).observe(document.body,{attributes:!0,attributeFilter:["class","data-case-open"]});let ne=0;new ResizeObserver(()=>{ne||(ne=requestAnimationFrame(()=>{ne=0,te()}))}).observe(w),ae();
// Keep the map geometry intact while controls and text cover it.
const mapIntro = f.querySelector(".spatial-intro");
const mapMenu = document.querySelector("[data-constellation-nav]");
const mapFilters = document.getElementById("mobile-map-composition");
const searchResults = document.querySelector("[data-command-results]");
const searchStatus = document.querySelector("[data-command-status]");
const mapWindows = [k, mapMenu, mapFilters, searchResults, searchStatus];
let coveredItems = new Set();
let watchedCaption;

function activeMapWindow() {
  const state = document.body.classList;
  if (!p.matches) {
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
  if (!k.hidden && state.contains("has-point-preview")) return k;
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
    const labels = caption ? [] : [mapIntro, L, ...v.querySelectorAll(".mobile-landmark, .direction-landmark"),
      ...b.querySelectorAll(".orbital-radar i span"), ...w.children];
    for (const label of labels) {
      const rect = label.getBoundingClientRect();
      if (overlaps(rect, box)) covered.add(label);
    }
    // Keep a marker outside the preview visible, but never let a large
    // planet centred under the preview show through its last line.
    if (panel === k || caption) {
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
f.addEventListener("scroll", syncMapCoverage, { passive: true });
