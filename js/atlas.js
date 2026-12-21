import {typographUiText} from "./preferences.js";
import {applyUrlState} from "./panels.js";
import {items, routeMap, routeMark, timeline, playHistory} from "./atlas-map.js";
import {scenes} from "./atlas-scenes.js";

const number = n => String(n).padStart(2,"0");
const href = (key,n=0) => "?atlas="+key+(n ? "&amp;frame="+(n+1) : "");
const from = id => items.get(id);

function style(path) {
  return new Promise((ok,fail)=>{
    const sheet=document.createElement("link");
    sheet.rel="stylesheet";
    sheet.href=import.meta.resolve(path);
    sheet.onload=ok;
    sheet.onerror=()=>{sheet.remove();fail();};
    document.head.append(sheet);
  });
}

// Index and history work without the interactive studies and ride media.
let stageSheet;
async function illustrate(host,stop,path,signal,key) {
  host.innerHTML='<div class="atlas-picture" role="status">Загружаю иллюстрацию…</div>';
  stageSheet ??= style("../assets/atlas/stage.css").catch(error=>{stageSheet=null;throw error;});
  let module;
  try {
    [module]=await Promise.all([import("./atlas-stage.js"),stageSheet]);
  } catch {
    if (signal.aborted) return;
    host.innerHTML='<div class="atlas-picture"><button>Иллюстрация не загрузилась. Повторить</button></div>';
    host.querySelector("button").onclick=()=>illustrate(host,stop,path,signal,key);
    return;
  }
  if (!signal.aborted) module.illustrate(host,stop,path,signal,key,href);
}

export async function init(routes) {
  await style("../assets/atlas/atlas.css");
  const modal=document.createElement("dialog");
  modal.className="atlas";
  modal.dataset.materialSurface="stories";
  modal.dataset.materialActive="always";
  modal.setAttribute("aria-labelledby","atlas-heading");
  document.body.append(modal);
  let scope, opener;
  const q=selector=>modal.querySelector(selector);
  const close=()=>{
    if (history.state?.fromMap) history.back();
    else {
      history.replaceState(null,"","./");
      dismiss();
    }
  };
  function dismiss() {
    scope?.abort();
    modal.close();
    document.body.classList.remove("has-atlas");
    document.dispatchEvent(new Event("atlas-visibility"));
    if (opener?.isConnected) opener.focus({preventScroll:true});
    else {
      const entry = document.querySelector(".atlas-trigger");
      const target = entry.offsetWidth ? entry : document.querySelector("[data-constellation-nav-toggle]");
      target?.focus({preventScroll:true});
    }
    opener=null;
  }
  window.addEventListener("popstate",event=>{
    if (!modal.open || new URL(location.href).searchParams.has("atlas")) return;
    if (opener) event.stopImmediatePropagation();
    dismiss();
  },true);
  modal.oncancel=e=>{ e.preventDefault();close(); };
  modal.onclick=e=>{
    if (e.button||e.ctrlKey||e.shiftKey||e.metaKey||e.altKey) return;
    const point=e.target.closest('a[href^="?point="]');
    if (point) {
      e.preventDefault();
      const id=new URL(point.href).searchParams.get("point");
      dismiss();
      history.pushState({atlasPoint:id},"",point.href);
      applyUrlState();
      document.querySelector("[data-map-inspector] button")?.focus({preventScroll:true});
      return;
    }
    const a=e.target.closest('a[href^="?atlas="]');
    if (!a) return;
    e.preventDefault();
    history.replaceState({fromMap:history.state?.fromMap},"",a.href);
    show();
  };
  modal.addEventListener("keydown",event=>{
    event.stopPropagation();
    if (event.target.matches("input, button")||event.metaKey||event.altKey||event.ctrlKey) return;
    if (event.key==="ArrowRight") q("[data-next]")?.click();
    if (event.key==="ArrowLeft") q("[data-prev]")?.click();
  });
  function show(origin) {
    const params=new URL(location.href).searchParams;
    if (!params.has("atlas")) return;
    if (origin) opener=origin;
    const key=params.get("atlas");
    const list=Object.hasOwn(scenes,key) ? scenes[key] : null;
    const frame=Math.max(0, Math.min((list?.length||1)-1,parseInt(params.get("frame"),10)-1||0));
    scope?.abort();
    scope=new AbortController();
    if (!modal.open) {
      document.body.classList.add("has-atlas");
      document.dispatchEvent(new Event("atlas-visibility"));
    }
    const index=!list && key!=="time";
    modal.innerHTML=`<header>${index ? '<span>Карта · Антон Гороховатский</span>' : '<a href="?atlas=stories">Все истории</a>'}
      <button type="button" aria-label="Закрыть" class="ui-close atlas-close"><svg class="ui-close__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 7 17 17M17 7 7 17"/></svg></button></header>
      <div class="atlas-scroll"><section class="atlas-frame"></section></div>`;
    q(".atlas-close").onclick=close;
    const content=q(".atlas-frame");
    if (index) {
      content.classList.add("atlas-index");
      content.innerHTML=`<div class="atlas-intro"><h2 id="atlas-heading" tabindex="-1">Истории</h2><div class="atlas-finder"></div></div>
        <nav aria-label="Истории о проектах">${Object.entries(routes).map(([id,[title]],n)=>
          `<a href="${href(id)}"><small>${number(n+1)}</small><span>${title}</span></a>`).join("")}
          <a href="?atlas=time"><small>08</small><span>16 лет за минуту</span></a></nav>`;
      const draw=routeMap(q(".atlas-finder"),scope.signal);
      const links=[...content.querySelectorAll("nav a")];
      let hover;
      const trace=target=>{
        clearTimeout(hover);
        const id=new URL(target.href).searchParams.get("atlas");
        const path=scenes[id]?.map(([i])=>i) || ["early-career","ilmix","garage","optimal","a-house"];
        draw([...new Set(path)]);
        for (const a of links) a.classList.toggle("is-traced",a===target);
      };
      trace(links[0]);
      q(".atlas-finder").setAttribute("aria-hidden","true");
      for (const a of links) {
        a.onpointerenter=e=>{
          if (e.pointerType==="touch") return;
          clearTimeout(hover);
          hover=setTimeout(()=>trace(a),130);
        };
        a.onpointerleave=()=>clearTimeout(hover);
        a.onfocus=()=>trace(a);
      }
      scope.signal.addEventListener("abort",()=>clearTimeout(hover),{once:true});
    } else if (key==="time") {
      content.classList.add("atlas-time");
      content.innerHTML=timeline();
      modal.append(q(".atlas-transport"));
      playHistory(modal,params,year=>{
        const url=new URL(location.href);
        url.searchParams.set("year",year);
        history.replaceState(history.state,"",url);
      },scope.signal);
    } else {
      const stop=list[frame];
      content.dataset.route=key;
      content.dataset.study=stop[3] || "still";
      const item=from(stop[0]);
      const path=list.map(([id])=>id);
      const end=frame===list.length-1;
      const point=item.id!=="self" ? `<a class="atlas-point" href="?point=${item.id}">${item.label}</a>` : "";
      content.innerHTML=`<div class="atlas-stage"></div><div class="atlas-copy">
        <div class="atlas-key">${routeMark([...new Set(path)],item)}<small>${routes[key][0]}</small></div>
        <h2 tabindex="-1" id="atlas-heading">${stop[1]}</h2><p>${stop[2]}</p>${point}</div>
        <nav class="atlas-pager" aria-label="Шаги истории">
          ${frame ? `<a data-prev href="${href(key,frame-1)}">Назад</a>` : "<span></span>"}
          <small>${number(frame+1)} / ${number(list.length)}</small>
          <a data-next href="${end ? href("stories") : href(key,frame+1)}">${end ? "К историям" : "Дальше"}</a>
        </nav>`;
      modal.append(q(".atlas-pager"));
      illustrate(q(".atlas-stage"),stop,path,scope.signal,key);
    }
    if (!modal.open) modal.showModal();
    content.querySelectorAll("p,.atlas-copy h2,.atlas-key small,.atlas-index a span").forEach(node => {
      node.textContent=typographUiText(node.textContent);
    });
    content.tabIndex=-1;
    content.setAttribute("aria-labelledby","atlas-heading");
    content.focus({preventScroll:true});
    q(".atlas-scroll").scrollTop=0;
  }
  return show;
}
