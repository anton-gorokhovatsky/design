import {typographUiText} from "./preferences.js";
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
const line = (a,b,branch) => {
  const mid=(a.x+b.x)/2;
  const curve=branch ? `C${mid} ${a.y} ${mid} ${b.y}` : `Q${mid} ${Math.min(a.y,b.y)-6}`;
  return `<path data-to="${b.id}" data-from="${a.id}" d="M${a.x} ${a.y} ${curve} ${b.x} ${b.y}" fill="none" stroke="currentColor" stroke-width=".42"/>`;
};
const svg = content => `<svg class="atlas-sky" viewBox="0 0 120 96" aria-hidden="true">${content}</svg>`;

// The map stays put as the reader moves down the index. Only the route changes.
const routeNames = {
  "dd-camp":"Сборы DD", dusty:"Мерч DD", "hotline-camp":"Hotline",
  krainiuk:"Катя Крайнюк", doronin:"Магазин", "principle-experiment":"Гостеприимство",
  "garage-site":"Сайт «Гаража»", self:"Эта карта"
};
export const routeName = i => routeNames[i.id] || name(i);

// Two of the six sites are for the club and two for its co-founder.
// These junctions explain the relationship. Only real projects have URLs.
const runBranches = [
  ["running",12,43], ["hotline-camp",12,15,"running"], ["krainiuk",12,60,"running"],
  ["club",49,25,"running","Dusty Dumbbells"], ["dd-camp",88,20,"club"], ["dusty",88,38,"club"],
  ["founder",49,79,"club","Виктор Доронин"], ["doronin",88,56,"founder"], ["eleven",88,80,"founder"]
];
const museumBranches = [
  ["garage",50,20], ["collection",16,54,"garage"],
  ["narkomfin",50,81,"garage"], ["garage-app",83,54,"garage"]
];

function routeGraph(sequence,hub=false) {
  const branches=sequence[0]==="running" ? runBranches : hub ? museumBranches : null;
  if (branches) {
    const nodes=branches.map(([id,x,y,parent,label])=>
      label ? {id,x,y,label,junction:true} : {...items.get(id),x,y});
    const edges=branches.slice(1).map(([id,x,y,parent],n)=>[nodes.find(i=>i.id===parent),nodes[n+1]]);
    return {nodes,edges};
  }
  const nodes=sequence.map(id=>items.get(id));
  return {nodes,edges:nodes.slice(1).map((node,index)=>[nodes[index],node])};
}

export function routeMark(sequence,active) {
  const {nodes,edges}=routeGraph(sequence);
  const axis=key=>{
    const values=nodes.map(i=>i[key]), start=Math.min(...values);
    const span=Math.max(1,Math.max(...values)-start);
    return i=>5+30*(i[key]-start)/span;
  };
  const x=axis("x"),y=axis("y");
  const lines=edges.map(([a,b])=>`M${x(a)} ${y(a)}L${x(b)} ${y(b)}`).join("");
  return `<svg class="atlas-mark" viewBox="0 0 40 40" aria-hidden="true"><path d="${lines}" fill="none" stroke="currentColor" stroke-width="1.4"/>${nodes.map(i=>dot(x(i),y(i),i.id===active.id?4:2.6,i.id===active.id?"var(--signal)":"currentColor")).join("")}</svg>`;
}

function routeLayer(sequence,active,hub,linkTo) {
  const {nodes,edges}=routeGraph(sequence,hub);
  const links=edges.map(([from,to])=>line(from,to,sequence[0]==="running")).join("");
  const selected=nodes.find(i=>i.id===active?.id);
  const points=nodes.map(i=>dot(i.x,i.y,i===selected?2.35:1.65,i===selected?"var(--signal)":color(i),'data-stop="'+i.id+'"')).join("");
  const ring=selected ? dot(selected.x,selected.y,3.55,"none",'stroke="var(--signal)" stroke-width=".45"') : "";
  const labels=nodes.map(i=>{
    const attrs=`class="atlas-route-name" data-for="${i.id}"`;
    return linkTo && !i.junction && selected!==i ? `<a ${attrs} href="${linkTo(i,sequence.indexOf(i.id))}">${routeName(i)}</a>` : `<span ${attrs}>${routeName(i)}</span>`;
  }).join("");
  return `<div class="atlas-route">${svg('<g transform="translate(10 0)">'+links+points+ring+'</g>')}${labels}</div>`;
}

// Place each name by its own point, avoiding nearby points and earlier labels.
// When the names cannot all fit, show the same stops as a readable list.
function placeNames(layer) {
  layer.classList.remove("is-list");
  const bounds=layer.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  const labels=[...layer.querySelectorAll(".atlas-route-name")];
  const marks=[...layer.querySelectorAll("[data-stop]")].map(node=>{
    const r=node.getBoundingClientRect();
    return {x:r.left+r.width/2-bounds.left,y:r.top+r.height/2-bounds.top,w:r.width+5,h:r.height+5};
  });
  const running=labels[0].dataset.for==="running";
  const taken=[...marks];
  for (const curve of layer.querySelectorAll("path")) {
    const matrix=curve.getScreenCTM();
    if (!matrix) continue;
    const length=curve.getTotalLength();
    for(let i=1;i<16;i++) {
      const point=curve.getPointAtLength(i*length/16).matrixTransform(matrix);
      taken.push({x:point.x-bounds.left,y:point.y-bounds.top,w:1,h:1});
    }
  }
  const fits=(x,y,w,h)=>x>=w/2 && x+w/2<=bounds.width && y>=h/2 && y+h/2<=bounds.height &&
    !taken.some(r=>Math.abs(x-r.x)<(w+r.w)/2+2 && Math.abs(y-r.y)<(h+r.h)/2+2);
  labels.forEach(l=>l.hidden=false);
  const sizes=labels.map(l=>[l.offsetWidth,l.offsetHeight]);
  labels.forEach((label,n)=>{
    const mark=marks[n], [w,h]=sizes[n];
    const dx=w/2+mark.w/2+5,dy=h/2+mark.h/2+5;
    const side=mark.x>bounds.width/2 ? 1 : -1;
    const vertical=running && mark.y>bounds.height*.4 ? 1 : -1;
    const spots=[[0,vertical],[side,0],[-side,0],[0,-vertical],[side,-1],[-side,-1],[side,1],[-side,1]];
    const spot=spots.map(([i,j])=>[mark.x+dx*i,mark.y+dy*j]).find(([x,y])=>fits(x,y,w,h));
    label.hidden=!spot;
    if (!spot) return;
    const [x,y]=spot;
    label.style.left=x+"px";
    label.style.top=y+"px";
    taken.push({x,y,w,h});
  });
  if (labels.some(l=>l.hidden)) {
    labels.forEach(l=>l.hidden=false);
    layer.classList.add("is-list");
  }
}

export function routeMap(host,abort) {
  host.innerHTML=svg('<g transform="translate(10 0)">'+mapItems.map(i=>dot(i.x,i.y,i.parent ? .65 : .9,color(i),'opacity=".25"')).join("")+'</g>');
  let current,signature,pending;
  // Changing between map and list can resize the host. Avoid modifying
  // its height again during the same ResizeObserver delivery.
  const resize=new ResizeObserver(()=>{
    if (!current || pending!==undefined) return;
    pending=requestAnimationFrame(()=>{
      pending=undefined;
      placeNames(current);
    });
  });
  resize.observe(host);
  abort.addEventListener("abort",()=>{
    resize.disconnect();
    if (pending!==undefined) cancelAnimationFrame(pending);
  },{once:true});
  return (sequence,active,hub=false,linkTo)=>{
    const next=sequence.join(" ")+":"+active?.id;
    if (next===signature) return;
    signature=next;
    host.querySelectorAll(".atlas-route:not(.is-shown)").forEach(layer=>layer.remove());
    current?.classList.remove("is-shown");
    host.insertAdjacentHTML("beforeend",routeLayer(sequence,active,hub,linkTo));
    current=host.lastElementChild;
    const layer=current;
    const trace=anchor=>{
      layer.querySelectorAll(".is-path").forEach(el=>el.classList.remove("is-path"));
      let id=anchor?.dataset.for;
      while (id) {
        layer.querySelector(`[data-stop="${id}"]`)?.classList.add("is-path");
        layer.querySelector(`[data-for="${id}"]`)?.classList.add("is-path");
        const edge=layer.querySelector(`path[data-to="${id}"]`);
        edge?.classList.add("is-path");
        id=edge?.dataset.from;
      }
    };
    for (const anchor of current.querySelectorAll("a[data-for]")) {
      const stop=current.querySelector('[data-stop="'+anchor.dataset.for+'"]');
      stop.classList.add("is-link");
      stop.onclick=()=>anchor.click();
      stop.onpointerenter=anchor.onpointerenter=anchor.onfocus=()=>trace(anchor);
      stop.onpointerleave=anchor.onpointerleave=anchor.onblur=()=>trace(layer.querySelector("a:focus-visible"));
    }
    placeNames(current);
    current.classList.add("is-shown");
  };
}

export function miniature(list, recursive) {
  // Two columns of three links. Let the connecting strokes fill the gaps
  // between targets instead of painting over a line behind the labels.
  const anchors = ids.map((id,n) => {
    const column=n<3 ? 1 : 2;
    const row=(n%3)*2+(column===1 ? 1 : 5);
    const connector=n%3 ? `<span aria-hidden="true" style="--column:${column};--row:${row-1}"></span>` : "";
    return connector+`<a href="?point=${id}" style="--column:${column};--row:${row}">${name(items.get(id))}</a>`;
  }).join("");
  return `<div class="atlas-model ${list ? "is-list" : ""}">${anchors}${recursive ? '<a href="?atlas=site" style="--column:2;--row:1">Этот сайт</a>' : ""}</div>`;
}

// A year on a ring can be the middle of a long role. It first appears at its start.
const started = i => Number(i.timeLabel?.match(/\d{4}/)?.[0] ?? Math.floor(i.timeYear));
const dated = mapItems.filter(i => Number.isFinite(i.timeYear)).sort((a,b) => started(a)-started(b));
const first = started(dated[0]);
const last = started(dated.at(-1));
const milestones = [
  [2010,"В «ВАЛЛЕКС М» я наполнял сайт. Потом взялся за интернет-магазин. Теперь на сайте можно было ещё и заплатить."],
  [2012,"Перешёл в «ИльмиксГрупп». Теперь отвечал за сайты компании и их продвижение."],
  [2014,"Стал одним из основателей Freya Project. Впервые отвечал за весь продукт, от идеи до продаж.","early-career"],
  [2017,"Вернулся в «ИльмиксГрупп» продюсером цифровых проектов. Перезапустил шесть сайтов, занимался фирменным стилем и упаковкой.","ilmix"],
  [2020,"Появился мой первый частный клиент. Если вы уже заглядывали в Рыбную лавку капитана Селёдкина, то знакомы с ним. Это Олег Гугунава."],
  [2021,"Пришёл в Музей «Гараж». Взялся за сайт, на котором у каждой выставки своя страница и своя программа событий."],
  [2023,"У музея появился ещё один адрес в интернете. На сайте Дома Наркомфина здание можно рассмотреть со всех сторон."],
  [2024,"Теперь до похода в музей можно заглянуть в открытое хранение или подготовиться к визиту с приложением «Я иду в музей»."],
  [2025,"Перешёл в ОптималГрупп. Параллельно делал сайты для людей, с которыми познакомился благодаря бегу."],
  [2026,"В ноябре я пришёл в A⁠–⁠House. Шестнадцать лет назад я наполнял сайт. Теперь мы с командой решаем, как на одном сайте уместить два Дома."],
];

const duration = 60;
const clock = seconds => Math.floor(seconds/60)+":"+String(Math.floor(seconds%60)).padStart(2,"0");

export function timeline() {
  return `<div class="atlas-stage atlas-history">
      <div class="atlas-years"><button data-earlier></button><small></small><button data-later></button></div>
    </div>
    <div class="atlas-copy"><small>16 лет за минуту</small><h2 tabindex="-1" id="atlas-heading"></h2>
      <p data-era></p><div class="atlas-born"></div></div>
    <div class="atlas-transport"><button data-play>Смотреть</button>
      <input type="range" aria-label="Время просмотра" min="0" max="${duration}" step="any" value="0">
      <span data-atlas-clock aria-hidden="true"></span>
      <button data-reset>К ${first} году</button></div>`;
}

export function playHistory(root, params, onYear, abort) {
  const q = sel => root.querySelector(sel);
  const range = q("input"), play = q("[data-play]"), reset=q("[data-reset]"), readout = q("[data-atlas-clock]");
  // Keep dates and copy tied to the same event. A late chapter with many
  // projects gets more reading time, while the playhead always moves.
  const years=[...new Set([...milestones.map(([y])=>y),...dated.map(started)])].sort((a,b)=>a-b);
  const weight = y => 4 + dated.filter(i=>started(i)===y).length * .7;
  const total = years.reduce((sum,y)=>sum+weight(y),0);
  let offset=0;
  const schedule=years.map(y=>{
    const at=offset;
    offset+=duration*weight(y)/total;
    return {y,at};
  });
  let year, elapsed=0, frame=null, previous, second;
  const coords = i => {
    const {x,y} = getTimeLayout(i,false);
    return {x:x+10,y:y-6};
  };
  const paths = [2010,2015,2021,2026].map(y => {
    const r = getTimeLayout({timeYear:y,x:100,y:54},false);
    const v = getTimeLayout({timeYear:y,x:50,y:90},false);
    return `<ellipse cx="60" cy="48" rx="${r.x-50}" ry="${v.y-54}" stroke="currentColor" stroke-width=".2" opacity=".5" fill="none"/>`;
  }).join("");
  const stage=q(".atlas-history");
  const yearsNav=stage.querySelector(".atlas-years");
  stage.insertAdjacentHTML("afterbegin",svg(paths+dated.map(i=>{
    const {x,y}=coords(i);
    const r=i.parent ? 1.22 : 2.45;
    const mark=i.id==="a-house" ? '<path fill="var(--signal)" d="M0 -5 1 -1 5 0 1 1 0 5 -1 1 -5 0 -1 -1Z"/>' : dot(0,0,r,color(i));
    return `<g transform="translate(${x} ${y})" data-year-id="${i.id}">${dot(0,0,r+1.65,"none",'class="atlas-arrival" stroke="var(--signal)" stroke-width=".5"')}${mark}</g>`;
  }).join("")+'<path d="M57 48h6M60 45v6" stroke="var(--signal)" stroke-width=".45"/>'));
  const marks=stage.querySelectorAll("[data-year-id]");
  const jumps=[q("[data-earlier]"),q("[data-later]")];
  jumps.forEach((button,n)=>button.onclick=()=>{
    const step=schedule[years.indexOf(year)+(n?1:-1)];
    if (step) seek(step.at);
  });
  function show(y) {
    if (year === y) return;
    year = y;
    q("h2").textContent = y;
    q("h2").setAttribute("aria-label","Хронология · "+y);
    onYear(y);
    const [date, copy, related] = milestones.findLast(([date])=>date<=y);
    const visible = dated.filter(i => started(i)<=year);
    const additions = visible.filter(i => started(i)===date);
    q("[data-era]").textContent = typographUiText(copy);
    const links = related ? [items.get(related)] : additions;
    marks.forEach((mark,n)=>{
      mark.style.display=started(dated[n])<=year ? "" : "none";
      mark.classList.toggle("is-current",links.includes(dated[n]));
    });
    yearsNav.querySelector("small").textContent=`На карте ${visible.length} из ${dated.length}`;
    jumps.forEach((button,n)=>{
      const next=years[years.indexOf(y)+(n?1:-1)];
      button.setAttribute("aria-disabled",!next);
      button.setAttribute("aria-label",next ? "К "+next+" году" : n ? "Последний год" : "Первый год");
      button.textContent=next ? n ? next+" →" : "← "+next : "";
    });
    const focused=jumps.indexOf(document.activeElement);
    if (focused!==-1 && jumps[focused].getAttribute("aria-disabled")==="true") jumps[1-focused].focus({preventScroll:true});
    q(".atlas-born").innerHTML = links.map(i => `<a href="?point=${i.id}" style="--planet:${color(i)}" data-mark="${i.id}">${name(i)}</a>`).join("");
  }
  function update(time) {
    elapsed = Math.max(0,Math.min(duration,time));
    range.value = elapsed;
    if (reset.disabled !== (elapsed===0)) reset.disabled = elapsed===0;
    range.style.setProperty("--played",100*elapsed/duration+"%");
    const {y} = schedule.findLast(step=>step.at<=elapsed);
    if (second!==Math.floor(elapsed) || y!==year) {
      second=Math.floor(elapsed);
      readout.textContent = clock(second)+" / "+clock(duration);
      range.setAttribute("aria-valuetext",y+" год, "+second+" из "+duration+" секунд");
    }
    show(y);
  }
  function pause() {
    if (frame!==null) cancelAnimationFrame(frame);
    frame=null;
    play.textContent = elapsed>=duration ? "Ещё раз" : elapsed ? "Продолжить" : "Смотреть";
  }
  function seek(time) {
    update(time);
    pause();
  }
  function tick(now) {
    update(elapsed+Math.max(0,now-previous)/1000);
    previous=now;
    if (elapsed>=duration) pause();
    else frame=requestAnimationFrame(tick);
  }
  play.onclick=()=>{
    if (frame!==null) return pause();
    if (elapsed>=duration) update(0);
    play.textContent="Пауза";
    previous=performance.now();
    frame=requestAnimationFrame(tick);
  };
  range.oninput = () => seek(Number(range.value));
  range.onkeydown = e => {
    const dir={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[e.key];
    if (!dir) return;
    e.preventDefault();
    seek(schedule[years.indexOf(year)+dir]?.at ?? (dir<0 ? 0 : duration));
  };
  reset.onclick = () => seek(0);
  const born=q(".atlas-born");
  yearsNav.onfocusin=e=>{if(e.target.matches(":focus-visible")) pause();};
  function highlight(id) {
    root.querySelectorAll("[data-year-id]").forEach(g=>g.classList.toggle("is-chosen",g.dataset.yearId===id));
  }
  born.onpointerover=e=>highlight(e.target.dataset.mark);
  born.onpointerleave=()=>highlight(born.querySelector(":focus-visible")?.dataset.mark);
  born.onfocusin=e=>{
    if (e.target.matches(":focus-visible")) pause();
    highlight(e.target.dataset.mark);
  };
  born.onfocusout=()=>highlight();
  const start = Math.max(first,Math.min(last,Math.round(Number(params.get("year")))||first));
  seek(start===last ? duration : schedule.findLast(s=>s.y<=start).at);
  abort.addEventListener("abort",pause,{once:true});
  document.addEventListener("visibilitychange",()=>{if (document.hidden) pause();},{signal:abort});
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
