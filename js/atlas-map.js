import {mapItems} from "./map-data.js";
import {audienceSizeScales} from "./practice-audience.js";
import {getTimeLayout} from "./map-chronology.js";
import {blackHole, practiceGroups} from "./map-scene-primitives.js";


export const items = new Map(mapItems.map(i => [i.id, i]));
items.set("self", {id:"self", x:50, y:50, label:"Этот сайт"});
const dark = () => document.documentElement.dataset.theme === "dark";
const ids = ["garage", "narkomfin", "garage-app", "private-practice", "ks-fish", "eleven"];
const short = {"ks-fish":"Рыбная лавка", "eleven":"11 111", "garage":"«Гараж»", "narkomfin":"Дом Наркомфина"};
const name = i => short[i.id] || i.label;
const groups = new Map(practiceGroups.flatMap(g => g.projects.map(i => [i.id, g])));
const color = i => {
  const group = groups.get(i.id);
  return group ? "rgb(" + (dark() ? group.light : group.color) + ")" : "currentColor";
};
const dot = (x,y,r,ink,extra="") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${ink}" ${extra}/>`;
const line = (a,b) => `<path d="M${a.x} ${a.y} Q${(a.x+b.x)/2} ${Math.min(a.y,b.y)-6} ${b.x} ${b.y}" fill="none" stroke="currentColor" stroke-width=".42"/>`;
const svg = (content, cls="") => `<svg class="atlas-sky ${cls}" ${cls==="tree"?'preserveAspectRatio="none"':""} viewBox="0 0 120 96" aria-hidden="true">${content}</svg>`;

// Render the same route at two scales. The camera follows the active node,
// leaving the previous point in view while the reader moves between images.
export function routeMap(sequence, active, previous, hub=false) {
  const path = sequence.map(id => items.get(id));
  const others = mapItems.filter(i => !path.includes(i));
  const scene = others.map(i => dot(i.x,i.y,i.parent ? .65 : .9,color(i),'opacity=".32"')).join("") +
    path.slice(1).map((i,n) => line(hub ? path[0] : path[n],i)).join("") +
    path.map(i => dot(i.x,i.y,i===active ? 2.7 : 1.8, i===active ? "var(--signal)" : color(i))).join("");
  const axis = (key,half,i) => {
    const values = path.map(item => item[key]);
    const lower = Math.max(...values) - (half-6);
    const upper = Math.min(...values) + (half-6);
    return half - Math.min(upper, Math.max(lower, i[key]));
  };
  const pos = i => i ? 'translate('+axis("x",60,i)+'px,'+axis("y",48,i)+'px)' : "translate(10px,0)";
  return svg(`<g class="atlas-camera" style="--from:${pos(previous)};--to:${pos(active)}">${scene}${active ? dot(active.x,active.y,5,"none",'stroke="var(--signal)" stroke-width=".5"') : ""}</g>`);
}

export function miniature(list, recursive) {
  const anchors = ids.map((id,n) => {
    const i = items.get(id);
    const x = n < 3 ? 27 : 73;
    const y = [16,37,56,44,66,85][n];
    return `<a href="?point=${id}" style="--x:${x}%;--y:${y}%">${name(i)}</a>`;
  }).join("");
  return `<div class="atlas-model ${list ? "is-list" : ""}">${svg('<path d="M32.4 15.36V53.76 M87.6 42.24V81.6" stroke="currentColor" stroke-width=".35"/>',"tree")}${anchors}${recursive ? '<a class="atlas-origin" href="?atlas=site" style="--x:50%;--y:27%">Этот сайт</a>' : ""}</div>`;
}

// A year on a ring can be the middle of a long role. It first appears at its start.
const started = i => Number(i.timeLabel?.match(/\d{4}/)?.[0] ?? Math.floor(i.timeYear));
const dated = mapItems.filter(i => Number.isFinite(i.timeYear)).sort((a,b) => started(a)-started(b));
const first = started(dated[0]);
const last = started(dated.at(-1));
const milestones = [
  [2010,"В «ВАЛЛЕКС М» занимаюсь контентом и электронной торговлей."],
  [2012,"В «ИльмиксГрупп» занимаюсь сайтами и продвижением в интернете."],
  [2014,"Руковожу Freya Project. Я один из основателей проекта."],
  [2017,"Снова в «ИльмиксГрупп». Занимаюсь перезапуском сайтов и фирменным стилем."],
  [2020,"Первый частный клиент — Рыбная лавка капитана Селёдкина."],
  [2021,"В Музее «Гараж» работаю с командой над цифровыми продуктами."],
  [2023,"В музее работаю над сайтом Дома Наркомфина."],
  [2024,"Коллекция, открытое хранение и приложение «Я иду в музей»."],
  [2025,"Работаю в ОптималГрупп. У частной практики появляются спортивные проекты."],
  [2026,"Новые портфолио, кэмп в Сочи и 11 111 км в Дубае. В ноябре прихожу в A–House."],
];

export function timeline() {
  return `<div class="atlas-stage atlas-history"></div>
    <div class="atlas-copy"><h2 tabindex="-1" id="atlas-heading"></h2>
      <p data-era></p><div class="atlas-born"></div></div>
    <div class="atlas-transport"><button data-play></button>
      <input type="range" aria-label="Год" min="${first}" max="${last}" step="1">
      <button data-reset>Сначала</button></div>`;
}

export function playHistory(root, params, onYear, abort) {
  const q = sel => root.querySelector(sel);
  const range = q("input"), play = q("[data-play]");
  const length = 60000;
  // Dwell on changes. All years stay available for direct input and sharing.
  let sum=0;
  const schedule=Array.from({length:last-first+1},(_,index)=>{
    const y=first+index;
    const duration=milestones.some(([date])=>date===y) ? 3.5+dated.filter(i=>started(i)===y).length : 1;
    const offset=sum;
    sum+=duration;
    return {y,offset};
  });
  for (const step of schedule) step.offset=step.offset/sum*length;
  let year, elapsed = 0, frame, previous;
  const coords = i => {
    const {x,y} = getTimeLayout(i,false);
    return {x:x+10,y:y-6};
  };
  const paths = [2010,2015,2021,2026].map(y => {
    const r = getTimeLayout({timeYear:y,x:100,y:54},false);
    const v = getTimeLayout({timeYear:y,x:50,y:90},false);
    return `<ellipse cx="60" cy="48" rx="${r.x-50}" ry="${v.y-54}" stroke="currentColor" stroke-width=".2" opacity=".5" fill="none"/>`;
  }).join("");
  function show(y) {
    if (year === y) return;
    year = y;
    range.value = y;
    q("h2").textContent = y;
    q("h2").setAttribute("aria-label","Хронология · "+y);
    const [date, copy] = milestones.findLast(([date]) => date <= y);
    q("[data-era]").textContent = date === y ? copy : date + " · " + copy;
    const visible = dated.filter(i => started(i)<=year);
    const additions = visible.filter(i => started(i)===year);
    const circles = visible.map(i => {
      const {x,y} = coords(i);
      const radius = i.parent ? 1.22 : 2.45;
      const current = started(i)===year;
      const ring = current ? dot(x,y,radius+1.65,"none",'class="atlas-arrival" stroke="var(--signal)" stroke-width=".5"') : "";
      const mark = i.id==="a-house" ? `<path transform="translate(${x} ${y})" fill="var(--signal)" d="M0 -5 1 -1 5 0 1 1 0 5 -1 1 -5 0 -1 -1Z"/>` : dot(x,y,radius,color(i));
      return `<g data-year-id="${i.id}">${ring}${mark}</g>`;
    }).join("");
    const stage = q(".atlas-stage");
    stage.innerHTML = svg(paths+circles+'<path d="M57 48h6M60 45v6" stroke="var(--signal)" stroke-width=".45"/>')+
      `<small>${visible.length} из ${dated.length} · по году начала</small>`;
    q(".atlas-born").innerHTML = additions.map(i => `<a href="?point=${i.id}" style="--planet:${color(i)}" data-mark="${i.id}">${name(i)}</a>`).join("");
    onYear(y);
  }
  const pause = () => {
    cancelAnimationFrame(frame);
    frame = previous = null;
    play.textContent = elapsed >= length || (year===last && elapsed===schedule.at(-1).offset) ? "Ещё раз" : (elapsed ? "Продолжить" : "Смотреть · 1 мин");
  };
  const seek = value => {
    const y = Math.max(first,Math.min(last,Math.round(Number(value)) || first));
    elapsed = schedule[y-first].offset;
    show(y);
    pause();
  };
  const tick = t => {
    elapsed += previous ? t-previous : 0;
    previous = t;
    show(schedule.findLast(s=>s.offset<=elapsed).y);
    if (elapsed >= length) pause();
    else frame = requestAnimationFrame(tick);
  };
  play.onclick = () => {
    if (frame) return pause();
    if (elapsed>=length || (year===last && elapsed===schedule.at(-1).offset)) seek(first);
    play.textContent = "Пауза";
    frame = requestAnimationFrame(tick);
  };
  range.oninput = () => seek(range.value);
  q("[data-reset]").onclick = () => seek(first);
  q(".atlas-born").onfocusin = q(".atlas-born").onpointerover = e => {
    if (!e.target.dataset.mark) return;
    if (frame) pause();
    root.querySelectorAll("[data-year-id]").forEach(g => g.classList.toggle("is-chosen",g.dataset.yearId===e.target.dataset.mark));
  };
  seek(params.get("year"));
  abort.addEventListener("abort",pause,{once:true});
  document.addEventListener("visibilitychange",pause,{signal:abort});
}

export function lens(canvas) {
  const draw = blackHole(canvas);
  return phase => draw(phase,dark());
}

export function orbits(count) {
  let plot = dot(60,48,4,"currentColor");
  for (const group of practiceGroups.slice(0,count)) {
    const ink = color(group.projects[0]);
    const radius = group.radius * 46;
    plot += `<ellipse fill="none" cx="60" cy="48" rx="${radius}" ry="${radius*.65}" stroke="${ink}" stroke-width=".4"/>`;
    group.projects.forEach((i,n) => {
      const t = group.phase+n*Math.PI*2/group.projects.length;
      plot += dot(60+Math.cos(t)*radius,48+Math.sin(t)*radius*.65,2*(audienceSizeScales[i.id] ?? 1),ink);
    });
  }
  return svg(`<g transform="rotate(-16 60 48)">${plot}</g>`);
}
