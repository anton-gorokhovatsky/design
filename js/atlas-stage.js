import {getMapPreviewPoster} from "./map-data.js";
import {dayPalette} from "./whoop-day.js";
import {items, routeMap, miniature, lens, orbits} from "./atlas-map.js";
import {typographUiText} from "./preferences.js";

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
const from = id => items.get(id);
const houseDay = "assets/atlas/narkomfin-day.webp";
const fishEntry = "assets/case-figures/ks-fish-1.jpg";
const figures = {
  coach: [
    ["На старте", "assets/atlas/katya-coach.jpg", "Катя Крайнюк · триатлон"],
    ["На стадионе", "assets/atlas/katya-run.jpg", "Тренировка по бегу"],
  ],
  approach: [
    ["Модель",houseDay,"Жилой корпус Дома Наркомфина"],
    ["Посещение","assets/case-figures/narkomfin-1.jpg","Слева в меню — «Как добраться»"],
  ],
  weather: [
    ["Утро", "assets/studies/eleven-morning.jpg", "07:15 в Дубае · до старта"],
    ["Закат", "assets/studies/eleven-sunset.jpg", "17:05 в Дубае · до старта"],
    ["Ночь", "assets/studies/eleven-night.jpg", "21:00 в Дубае · до старта"],
  ],
  fish: [
    ["Рецепт", "assets/case-figures/ks-fish-2.jpg?v=f4d6d2084b02", "Рецепт филе трески на сковороде"],
    ["Журнал", fishEntry, "Запись о малосольном каспийском заломе"],
  ],
  archive: [
    ["Оглавление", "assets/case-figures/shirokostup-1.jpg", "Сайт Ольги Широкоступ · избранные работы"],
    ["Women in the North", "assets/case-figures/shirokostup-2.jpg", "Долгосрочные проекты · Women in the North"],
  ],
  covers: [
    ["23 июля", "assets/atlas/july23.jpg", "Инициалы · обложка ссылки, июль 2026"],
    ["25 июля", "assets/atlas/july25.jpg", "Первая карта · обложка ссылки, июль 2026"],
  ],
  tarski: [
    ["О проекте", "assets/case-figures/tarski-1.jpg", "Tarski · о проекте"],
    ["Анастасия Даль", "assets/case-figures/tarski-2.jpg", "Сообщество Tarski · танец и перформанс"],
  ],
};

// Keep the last decoded picture in place during a slow load or rapid reversal.
function gallery(art,set,choose,caption,abort) {
  const photos=set.map(([,src,alt])=>{
    const img=new Image();
    img.className="atlas-photo";
    img.alt=alt;
    img.src=src;
    return img;
  });
  let requested;
  choose("Изображение",set.map(([title])=>title),n=>{
    const photo=photos[n];
    if (photo===requested) return;
    requested=photo;
    const insert=()=>{
      if (abort.aborted || photo!==requested) return;
      art.replaceChildren(photo);
      if (set===figures.fish) {
        const link=document.createElement("a");
        const base=from("ks-fish").href;
        link.href=new URL(n ? "journal/698/" : "catalog/?product=fillet-001#product-fillet-001",base);
        link.target="_blank";
        link.rel="noopener";
        link.textContent=n ? "Уточнить наличие в записи № 698 ↗" : "Филе трески в каталоге ↗";
        caption(link);
      } else caption(photo.alt);
    };
    if (photo.complete || !art.firstChild) insert();
    else {
      caption("Загружаю изображение…");
      photo.decode().then(insert,insert);
    }
  });
}

function comparison(art,controls,caption) {
  art.innerHTML=`<div class="atlas-split">
    ${image(houseDay,"Дом Наркомфина днём")}
    ${image("assets/atlas/narkomfin-night.webp","Тот же ракурс с подсветкой окон ночью")}
    <i aria-hidden="true"></i>
    <input type="range" aria-label="Граница дня и ночи" min="0" max="100" value="50">
  </div>`;
  const box=art.firstElementChild, bar=box.querySelector("input");
  bar.value=history.state?.split ?? 50;
  controls.innerHTML=markup("Освещение",["День","Сравнить","Ночь"]);
  const buttons=controls.querySelectorAll("button");
  const update=()=>{
    const day=bar.valueAsNumber;
    box.style.setProperty("--split",day+"%");
    box.classList.toggle("is-edge",day===0 || day===100);
    bar.setAttribute("aria-valuetext",day+" % днём, "+(100-day)+" % ночью");
    buttons.forEach((b,i)=>b.setAttribute("aria-pressed",i===(day===100?0:day===0?2:1)));
  };
  buttons.forEach((b,i)=>b.onclick=()=>{bar.value=100-50*i;update();bar.onchange();});
  bar.oninput=update;
  bar.onchange=()=>history.replaceState({...history.state,split:bar.value},"",location.href);
  update();
  caption("Дом Наркомфина · один ракурс в двух режимах");
}

function morphList(art,choose,caption) {
  art.innerHTML=miniature(true,false);
  const model=art.firstElementChild;
  const links=[...model.querySelectorAll("a")];
  choose("Как показать проекты",["Список","Карта"],n=>{
    const animate=art.isConnected && model.classList.contains("is-list")===Boolean(n)
      && matchMedia("(prefers-reduced-motion:no-preference)").matches && document.documentElement.dataset.reduceMotion!=="true";
    const before=animate && links.map(a=>a.getBoundingClientRect());
    model.classList.toggle("is-list",!n);
    if (animate) {
      links.forEach(a=>a.getAnimations().filter(anim=>anim.id==="regroup").forEach(anim=>anim.cancel()));
      const after=links.map(a=>a.getBoundingClientRect());
      links.forEach((a,i)=>{
        const p=before[i], q=after[i];
        const x=p.left-q.left+(p.width-q.width)/2, y=p.top-q.top+(p.height-q.height)/2;
        a.animate([{transform:`translate(${x}px,${y}px)`},{transform:"none"}],
          {id:"regroup",duration:360,easing:"cubic-bezier(.22,.65,.24,1)"});
      });
    }
    caption(n ? "Две группы · «Гараж» и частная практика" : "Шесть точек · каждую можно открыть");
  });
}

export function illustrate(host, [id,,,study], path, abort, route, href) {
  host.innerHTML='<div class="atlas-picture"></div><div class="atlas-controls"></div><small aria-live="polite"></small>';
  const [art,controls,label]=host.children;
  const item=from(id);
  const choose=(...args)=>options(controls,...args);
  const line=document.createElement("span");
  label.append(line);
  const caption=value=>line.replaceChildren(typeof value==="string" ? typographUiText(value) : value);
  // Reserve the footprint of the alternate captions before the first tap.
  const reserve=values=>values.forEach(text=>{
    const spacer=document.createElement("span");
    spacer.setAttribute("aria-hidden","true");
    spacer.textContent=typographUiText(text);
    label.append(spacer);
  });
  const copy=host.nextElementSibling;
  const say=(heading,text)=>{
    copy.querySelector("h2").textContent=typographUiText(heading);
    copy.querySelector("p").textContent=typographUiText(text);
  };
  if (figures[study]) {
    if (study!=="fish") reserve(figures[study].map(entry=>entry[2]));
    gallery(art,figures[study],choose,caption,abort);
  } else if (study==="house") {
    comparison(art,controls,caption);
  } else if (study==="ride") {
    const heading=copy.querySelector("h2").textContent;
    const paragraph=copy.querySelector("p").textContent;
    const hint="Ведите по кадру или шкале. Положение на трассе примерное, по данным Strava. Кадры фильма «1111» подобраны по времени суток.";
    const archive="Архив · сайт до старта в декабре 2026 года";
    reserve([hint,archive]);
    let request=0;
    choose("Год заезда",["Триатлон 2024","Заезд 2026"],async n=>{
      const current=++request;
      if (n) {
        art.innerHTML=image("assets/reel-posters/11111.jpg?v=5bde8d0a1a0f","Обложка сайта «11 111» с планом велозаезда на 31 день");
        caption(archive);
        say("Ещё одна единица","Через два года Виктор задумал проехать 11 111 км на велосипеде за декабрь. Заезд пришлось остановить досрочно. На сайте остались дневник подготовки и рассказ о триатлоне 2024 года.");
        return;
      }
      say(heading,paragraph);
      if (art.querySelector(".atlas-ride")) return;
      art.replaceChildren();
      caption("Загружаю велоэтап…");
      try {
        const {ride}=await import("./atlas-ride.js");
        if (current===request && !abort.aborted) await ride(art,()=>caption(hint),abort);
      } catch {
        if (current===request && !abort.aborted) caption("Не удалось открыть велоэтап. Нажмите «Триатлон 2024» ещё раз.");
      }
    });
  } else if (study==="network") {
    const sequence=id==="garage" ? [id,"collection","narkomfin","garage-app"] : path;
    const draw=routeMap(art,abort);
    const running=id==="running";
    draw(sequence,item,id==="garage",(target,n)=>running ? href(route,n) : "?point="+target.id);
    caption(running ? "Выберите сайт, чтобы перейти к его истории" : "Выберите название, чтобы открыть карточку");
  } else if (study==="visit") {
    const steps=["Что мы хотим увидеть?","Где вход и куда идти дальше?","Где можно передохнуть?"];
    art.innerHTML=`<div class="atlas-visit">${image(getMapPreviewPoster(item),"Иконка приложения «Я иду в музей»")}<strong></strong></div>`;
    choose("Подготовка к визиту",["Дома","У входа","В зале"],n=>{
      art.querySelector("strong").textContent=typographUiText(steps[n]);
      caption("Пример подготовки к визиту · шаг "+(n+1)+" из 3");
    });
  } else if (study==="guest") {
    art.innerHTML=`<div class="atlas-guests">
      <a href="${href("door")}">${image(getMapPreviewPoster(from("garage-app")),"")}Пройти путь в музей</a>
      <a href="${href("door",1)}">${image(houseDay,"")}Рассмотреть Дом</a></div>`;
    caption("Два способа подготовиться к визиту");
  } else if (study==="voice") {
    choose("Запись Олега Гугунавы",["Фрагмент","Вся запись"],n=>{
      art.innerHTML=n ? image(fishEntry,"Рассказ Олега Гугунавы о малосольном каспийском заломе") :
        `<figure class="atlas-quote"><div>${image(fishEntry,"Малосольный каспийский залом")}</div>
        <blockquote>«Рыба продается целиком, после разделки блестит бочком, как на фото».</blockquote></figure>`;
      caption("Олег Гугунава · Судовой журнал, № 698");
    });
  } else if (study==="verbs") {
    art.innerHTML=`<div class="atlas-verb">${image(getMapPreviewPoster(item),"")}</div>`;
    choose("Дисциплина",["Плыть","Крутить","Бежать"],n=>{
      const photo=art.querySelector("img");
      photo.style.setProperty("--crop",[-3.09,-34.66,-66.22][n]+"%");
      photo.alt=["Катя в воде","Катя на велосипеде","Катя на берегу моря"][n];
      caption(["С водой на ты","Ещё один поворот","К своему финишу"][n]);
    });
  } else if (study==="shelf") {
    const work=[
      ["С 2022 года","Women in the North","Исследования, выставки и публикации"],
      ["Осло · 2026","Arctic Art Forum V","Выставка Climate Microchanges"]
    ];
    choose("Проекты Ольги",["В работе","Завершённые"],n=>{
      const [date,title,type]=work[n];
      art.innerHTML=`<div class="atlas-note"><small>${date}</small><strong lang="en">${title}</strong><span>${type}</span></div>`;
      caption("Пример из портфолио Ольги Широкоступ");
    });
  } else if (study==="exhibit") {
    const src=getMapPreviewPoster(item);
    const poster=image(src,"Анонс выставки «Искусство на частоте 1980-х»");
    // Isolate the artwork of the original 900×600 poster from the dated announcement.
    const still=`<svg viewBox="134 13 632 356" role="img" aria-label="Кадр с афиши выставки">
      <clipPath id="atlas-window"><ellipse cx="450" cy="191" rx="315" ry="177"/></clipPath>
      <image href="${src}" width="900" height="600" clip-path="url(#atlas-window)"/>
    </svg>`;
    const exhibition=["Когда можно прийти? · афиша Музея «Гараж»","Что здесь показывали? · пример для архива"];
    reserve(exhibition);
    choose("Жизнь выставки",["До открытия","После закрытия"],n=>{
      art.innerHTML=n ? `<figure class="atlas-memory">${still}
        <figcaption><strong>Искусство на частоте 1980-х</strong>
          <span>Экспозиция о связях искусства с массовой культурой в позднесоветскую эпоху</span>
        </figcaption></figure>` : poster;
      caption(exhibition[n]);
    });
  } else if (study==="calendar") {
    // Two real entries on one date in the A–House programme. This diagram
    // represents the author's task and does not advertise current events.
    art.innerHTML=`<div class="atlas-calendar">
      <small>28 ноября 2026</small>
      <div><strong>Здесь и сейчас. Свет времени</strong><span>Выставка · Большой Афанасьевский, 14</span></div>
      <div><strong>Жить со вкусом: империя Елисеевых</strong><span>Лекция · Малый Каретный, 11, стр. 10</span></div>
    </div>`;
    const days=["Два события в один день","Дом A–House","Дом предпринимателя"].map(s=>s+" · пример из архива");
    reserve(days);
    choose("Где смотреть программу",["Оба Дома","Афанасьевский","Каретный"],n=>{
      art.querySelectorAll(".atlas-calendar > div").forEach((entry,i)=>entry.hidden=!!n && n!==i+1);
      caption(days[n]);
    });
  } else if (study==="opening") {
    art.innerHTML=`<div class="atlas-edit"><div>Заставка<br>3 секунды</div>${image(getMapPreviewPoster(from("garage-site")),"Сайт Музея «Гараж»")}</div>`;
    const edits=["Первые секунды обзора · схема монтажа","Теперь первая работа видна сразу"];
    reserve(edits);
    choose("Монтаж обзора",["С заставкой","Без заставки"],n=>{
      art.firstElementChild.classList.toggle("is-cut",!!n);
      caption(edits[n]);
    });
  } else if (study==="bow") {
    art.innerHTML='<a class="atlas-bow" href="?atlas=site&amp;frame=2" aria-label="К следующей обложке">🙇‍♂️</a>';
    caption("Знак с моей страницы на Readymag · июль 2026");
  } else if (study==="layout") {
    morphList(art,choose,caption);
  } else if (study==="recursive") {
    art.innerHTML=miniature(false,true);
    caption("Найдите на карте «Этот сайт»");
  } else if (study==="orbits") {
    const orbitLabels=["Культурные проекты","Добавилась коммерция · Рыбная лавка","Внешняя орбита · спорт и сайты Виктора"];
    reserve(orbitLabels);
    choose("Состав орбит",["Одна","Две","Три"],n=>{
      art.innerHTML=orbits(n+1);
      caption(orbitLabels[n]);
    },2);
  } else if (study==="hole") {
    art.innerHTML='<canvas role="img" aria-label="Светящийся диск вокруг чёрной дыры"></canvas>';
    lens(art.firstElementChild)(0);
    caption("Свет от дальней части диска виден и над тенью, и под ней");
  } else if (study==="day") {
    // Use the same colour scale as the map, without changing the visitor's settings.
    const scores=[25,50,80];
    const example="Пример · цвет на карте не изменится";
    const noColour="Цвет выключен или нет свежих данных";
    reserve([example,noColour]);
    let selected=0;
    art.innerHTML='<div class="atlas-day"><span></span><strong></strong><b>Антон Гороховатский</b></div>';
    const [light]=art.children;
    const update=()=>{
      const reading=document.querySelector("[data-whoop-recovery]")?.textContent.match(/(\d+)\s*%/);
      const live=reading && document.documentElement.style.getPropertyValue("--day-enabled")==="1";
      const score=selected ? scores[selected-1] : live ? Number(reading[1]) : null;
      const palette=score===null ? null : dayPalette(score);
      light.style.setProperty("--recovery-color",palette ? "rgb("+palette.rgb+")" : "transparent");
      light.children[0].textContent=palette ? palette.label+" восстановление" : "Без подсветки";
      light.children[1].textContent=palette ? score+" %" : "";
      caption(selected ? example :
        live ? document.querySelector("[data-whoop-date]").textContent+" · WHOOP" :
        noColour);
    };
    choose("Восстановление",["На карте",...scores.map(n=>n+" %")],n=>{selected=n;update();},route==="site" ? 1 : 0);
    const changes=new MutationObserver(update);
    changes.observe(document.querySelector("[data-whoop-recovery]"),{childList:true});
    abort.addEventListener("abort",()=>changes.disconnect(),{once:true});
  } else {
    if (id==="hotline-camp") {
      art.innerHTML=image("assets/atlas/hotline-trainers.jpg","Тренеры кэмпа Hotline Евгений Тихонин и Максим Кубышко рядом с программой сборов");
      caption("Евгений Тихонин и Максим Кубышко · Сочи");
    } else {
      art.innerHTML=image(getMapPreviewPoster(item),item.label);
      label.hidden=true;
    }
  }
}
