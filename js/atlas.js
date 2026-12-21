import {typographUiText} from "./preferences.js";
import {applyUrlState} from "./panels.js";
import {getMapPreviewPoster} from "./map-data.js";
import {items, routeMap, miniature, timeline, playHistory, lens, orbits} from "./atlas-map.js";
import {scenes, figures} from "./atlas-scenes.js";

const number = n => String(n).padStart(2,"0");
const href = (key,n=0) => "?atlas="+key+(n ? "&amp;frame="+(n+1) : "");
const markup = (group, options) => `<div class="atlas-options" role="group" aria-label="${group}">${options.map((s,n) =>
  `<button type="button" aria-pressed="${n===0}">${s}</button>`).join("")}</div>`;
function options(host,title,values,select,start=0) {
  host.insertAdjacentHTML("beforeend",markup(title,values));
  const buttons = host.lastElementChild.querySelectorAll("button");
  const pick = i => {
    buttons.forEach((b,n) => b.setAttribute("aria-pressed",i===n));
    select(i);
  };
  const key="choice"+host.children.length;
  const initial=history.state?.[key] ?? start;
  buttons.forEach((b,n) => { b.onclick=()=>{
    history.replaceState({...history.state,[key]:n},"",location.href);
    pick(n);
  }; });
  pick(buttons[initial] ? initial : start);
}
const image = (src,alt) => `<img class="atlas-photo" src="${src}" alt="${alt}">`;
const nova = '<span class="scene-supernova" aria-hidden="true"></span>';
const from = id => items.get(id);

function illustrate(host, [id,,,study], path, abort, route) {
  host.innerHTML = '<div class="atlas-picture"></div><div class="atlas-controls"></div><small aria-live="polite"></small>';
  const [art, controls, label] = host.children;
  const item = from(id);
  const choose = (...args) => options(controls,...args);
  const caption = s => {label.textContent=s;};
  if (figures[study]) {
    const set = figures[study];
    const alternate = (route==="portrait" && ["fish","archive"].includes(study)) || (route==="run" && study==="weather");
    choose("Изображение",set.map(([title])=>title),n => {
      const [,src,alt]=set[n];
      art.innerHTML=image(src,alt);
      caption(study==="covers" ? "Обложка ссылки · июль 2026" : alt);
      if (study==="fish") {
        const product = n ? "Куда ведёт запись" : "Из рецепта в каталог";
        art.insertAdjacentHTML("beforeend",`<button class="atlas-tag">${product}</button>`);
        const button=art.lastElementChild;
        button.onclick=()=>{
          const expanded=button.getAttribute("aria-expanded")==="true";
          button.setAttribute("aria-expanded",!expanded);
          button.textContent=expanded ? product : "Вернуться к "+(n ? "записи" : "рецепту");
          if (expanded) art.querySelector(".atlas-product").remove();
          else art.insertAdjacentHTML("afterbegin",`<div class="atlas-product"><small>${n ? "Судовой журнал · № 698" : "Из рецепта в каталог"}</small><strong>${n ? "Малосольный каспийский залом" : "Филе трески"}</strong><a target="_blank" rel="noopener" href="${item.href}">Открыть лавку</a></div>`);
          caption(expanded ? alt : "Схема перехода на сайте лавки");
        };
      }
    },alternate ? 1 : 0);
    if (study==="weather") {
      const model=()=>caption("Свет с сайта «11 111» · погода смоделирована");
      choose("Видимость",["Ясно","Дымка","Пыль"],n=>{
        art.dataset.air=["clear","mist","dust"][n];
        model();
      });
      controls.addEventListener("click",model);
    }
  } else if (study==="visit") {
    const steps=["Вместе обсудить, что хочется увидеть в музее.","Заранее посмотреть, где вход и куда идти дальше.","Выбрать занятие и договориться, когда сделать перерыв."];
    choose("Подготовка к визиту",["Дома","У входа","В зале"],n=>{
      art.innerHTML=`<div class="atlas-visit">${image(getMapPreviewPoster(item),"Иконка приложения «Я иду в музей»")}<strong>${steps[n]}</strong></div>`;
      caption("Пример маршрута · схема, составленная для этой истории");
    });
  } else if (study==="network") {
    const sequence=id==="garage" ? [id,"collection","narkomfin","garage-app"] : path;
    choose("Точки на карте",sequence.map((i,n)=>number(n+1)),n=>{
      art.innerHTML=routeMap(sequence,from(sequence[n]),null,id==="garage");
      const target=from(sequence[n]);
      label.innerHTML=`<a href="?point=${target.id}">${target.label}</a>`;
    });
  } else if (study==="nova") {
    choose("A–House на карте",["24 ноября","29 ноября","9 декабря"],n=>{
      art.innerHTML=`<div class="atlas-remnant" style="--growth:${.65+n*.175}">${nova}</div>`;
      caption(["Сверхновая появилась на карте","Звезда появилась и в разделе «О карте»","К A–House ведёт финал обзора"][n]+" · 2026");
    });
  } else if (study==="opening") {
    art.innerHTML=image(getMapPreviewPoster(from("garage-site")),"Сайт Музея «Гараж»");
    caption("Сайт музея · первая работа в обзоре");
  } else if (study==="bow") {
    art.innerHTML='<a class="atlas-bow" href="?atlas=site&amp;frame=2" aria-label="К следующей обложке">🙇‍♂️</a>';
    caption("Знак с моей страницы на Readymag · июль 2026");
  } else if (study==="layout") {
    choose("Как показать проекты",["Список","Карта"],n=>{
      art.innerHTML=miniature(!n,false);
      caption("Те же шесть точек · можно открыть каждую");
    });
  } else if (study==="recursive") {
    art.innerHTML=miniature(false,true);
    caption("Откройте точку или начните заново с «Этого сайта»");
  } else if (study==="orbits") {
    choose("Состав орбит",["Одна","Две","Три"],n=>{
      art.innerHTML=orbits(n+1);
      caption(["Культурные проекты","Добавились коммерческие","Внешняя орбита — спорт"][n]+" · схема");
    });
  } else if (study==="hole") {
    art.innerHTML='<canvas role="img" aria-label="Светящийся диск вокруг чёрной дыры"></canvas>';
    const canvas=art.firstElementChild;
    const draw=lens(canvas);
    draw(0);
    caption("Свет от дальней части диска виден и над тенью, и под ней");
  } else if (study==="day") {
    const update=()=>{
      const value = document.querySelector("[data-whoop-recovery]")?.textContent.match(/\d+\s*%/)?.[0];
      const live = value && value!=="—" && getComputedStyle(document.documentElement).getPropertyValue("--day-enabled").trim()==="1";
      art.innerHTML='<div class="atlas-day"><strong>Антон Гороховатский</strong></div>';
      art.firstElementChild.classList.toggle("is-lit",Boolean(live));
      caption(live ? "Восстановление · "+value : "Подсветка выключена или свежих данных пока нет");
    };
    const changes=new MutationObserver(update);
    changes.observe(document.documentElement,{attributes:true,attributeFilter:["style"]});
    abort.addEventListener("abort",()=>changes.disconnect(),{once:true});
    update();
  } else {
    art.innerHTML=image(getMapPreviewPoster(item),item.label);
    caption(item.label);
  }
}

export async function init(routes) {
  const sheet=document.createElement("link");
  sheet.rel="stylesheet";
  sheet.href=import.meta.resolve("../assets/atlas/atlas.css");
  await new Promise((ok,fail)=>{
    sheet.onload=ok;
    sheet.onerror=()=>{sheet.remove();fail();};
    document.head.append(sheet);
  });
  const modal=document.createElement("dialog");
  modal.className="atlas";
  modal.dataset.materialSurface="stories";
  modal.dataset.materialActive="always";
  modal.setAttribute("aria-labelledby","atlas-heading");
  document.body.append(modal);
  let scope, opener, current, previous;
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
    previous=null;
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
      const trace=target=>{
        const id=new URL(target.href).searchParams.get("atlas");
        const path=scenes[id]?.map(([i])=>i) || ["early-career","ilmix","garage","optimal","a-house"];
        q(".atlas-finder").innerHTML=routeMap([...new Set(path)],null,null);
      };
      trace(q("nav a"));
      for (const a of content.querySelectorAll("nav a")) a.onpointerenter=a.onfocus=()=>trace(a);
    } else if (key==="time") {
      content.classList.add("atlas-time");
      content.innerHTML=timeline();
      playHistory(content,params,year=>{
        const url=new URL(location.href);
        url.searchParams.set("year",year);
        history.replaceState(history.state,"",url);
      },scope.signal);
    } else {
      const stop=list[frame];
      const item=from(stop[0]);
      const path=list.map(([id])=>id);
      const target=key===current ? previous : null;
      const end=frame===list.length-1;
      const point=item.id!=="self" ? `<a class="atlas-point" href="?point=${item.id}">${item.label}</a>` : "";
      content.innerHTML=`<div class="atlas-stage"></div><div class="atlas-copy">
        <div class="atlas-key">${routeMap([...new Set(path)],item,target)}<small>${routes[key][0]}</small></div>
        <h2 tabindex="-1" id="atlas-heading">${stop[1]}</h2><p>${stop[2]}</p>${point}</div>
        <nav class="atlas-pager" aria-label="Шаги истории">
          ${frame ? `<a data-prev href="${href(key,frame-1)}">Назад</a>` : "<span></span>"}
          <small>${number(frame+1)} / ${number(list.length)}</small>
          <a data-next href="${end ? href("stories") : href(key,frame+1)}">${end ? "К историям" : "Дальше"}</a>
        </nav>`;
      illustrate(q(".atlas-stage"),stop,path,scope.signal,key);
      previous=item;
    }
    current=key;
    if (!modal.open) modal.showModal();
    content.querySelectorAll("p,.atlas-copy h2").forEach(node => {
      node.textContent=typographUiText(node.textContent);
    });
    content.tabIndex=-1;
    content.setAttribute("aria-labelledby","atlas-heading");
    content.focus({preventScroll:true});
    q(".atlas-scroll").scrollTop=0;
  }
  return show;
}
