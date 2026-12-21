// 11111.life — ride-2024.json (GPX and 203 Strava splits) and the four
// editorial day/night chapters of ride-film/sources.json. Sixteen stills per
// chapter, in film order. No camera timestamps are inferred from the GPX.
const starts = [0, 28980.895, 74367.033, 115388.434];
const [recordUrl,previewUrl,...chapters] = [
  "../assets/atlas/ride/track.json",
  "../assets/atlas/ride/preview.jpg",
  "../assets/atlas/ride/chapter-0.jpg",
  "../assets/atlas/ride/chapter-1.jpg",
  "../assets/atlas/ride/chapter-2.jpg",
  "../assets/atlas/ride/chapter-3.jpg"
].map(path=>import.meta.resolve(path));
const two = n => String(n).padStart(2,"0");
const hours = seconds => two(Math.floor(seconds/3600))+":"+two(Math.floor(seconds/60)%60);

async function sheet(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

// Report the approximate position within the original recording, including stops.
function position(points,t) {
  let lo=0, hi=points.length-1;
  while (hi-lo>1) {
    const mid=(lo+hi)>>1;
    if (points[mid][0]<=t) lo=mid;
    else hi=mid;
  }
  const a=points[lo], b=points[hi], fraction=(t-a[0])/(b[0]-a[0]);
  const mix=i=>a[i]+(b[i]-a[i])*fraction;
  return [lo,mix(1),mix(2),mix(3)];
}

export async function ride(art,caption,abort) {
  art.innerHTML=`<div class="atlas-ride">
    <canvas width="768" height="432" role="img" aria-label="Виктор Доронин на велоэтапе триатлона «1111»"></canvas>
    <div class="ride-console">
      <div class="ride-numbers">
        <div><b data-km></b><span data-clock></span></div>
        <svg viewBox="84 6 430 393" role="img" aria-label="Положение на велотрассе в Дубае">
          <polyline class="ride-track"/><polyline class="ride-trail"/><circle r="29"/>
        </svg>
        <div><b data-elapsed></b><span data-phase></span></div>
      </div>
      <input type="range" min="0" step="1" value="0" disabled aria-label="Велоэтап 2024 года, время со старта">
    </div>
    <div class="ride-status">Загружаю заезд…</div>
  </div>`;
  const root=art.firstElementChild;
  const active=()=>!abort.aborted && root.parentNode===art;
  const q=selector=>root.querySelector(selector);
  const slider=q("input"), canvas=q("canvas"), ctx=canvas.getContext("2d");
  const clock=q("[data-clock]"), km=q("[data-km]"), phase=q("[data-phase]"), elapsed=q("[data-elapsed]");
  const dot=q("circle"), trail=q(".ride-trail");
  const status=q(".ride-status");
  caption();
  let data, preview;
  try {
    [data,preview]=await Promise.all([
      fetch(recordUrl,{signal:AbortSignal.any([abort,AbortSignal.timeout(12000)])}).then(r=>r.json()),
      sheet(previewUrl)
    ]);
    if (!active()) return;
    if (!data.points?.length) throw Error("Missing recording");
  } catch {
    if (!active()) return;
    status.innerHTML='Заезд не загрузился.<button type="button">Повторить</button>';
    status.querySelector("button").onclick=()=>{ void ride(art,caption,abort); };
    return;
  }
  const {points}=data, total=points.at(-1)[0], start=Date.parse(data.start);
  const coords=points.map(p=>p[2]+","+p[3]);
  q(".ride-track").setAttribute("points",coords.join(" "));
  status.remove();
  slider.disabled=false;
  slider.max=total;
  slider.value=art.dataset.rideTime ?? history.state?.rideTime ?? 0;
  const remember=()=>{
    if (active() && history.state?.rideTime!==slider.value) history.replaceState({...history.state,rideTime:slider.value},"",location.href);
  };
  slider.onchange=remember;
  art.closest(".atlas-frame").querySelector(".atlas-point")?.addEventListener("click",remember,{signal:abort});
  let chapter=-1, tile=-1, pending, detail;
  // Draw from one small, decoded sheet while scrubbing. Resolve only the
  // paused chapter in detail, retaining at most one full sheet.
  function draw() {
    const image=detail||preview, columns=detail ? 4 : 8;
    const i=detail ? tile : chapter*16+tile;
    const w=image.naturalWidth/columns, h=image.naturalHeight/columns;
    ctx.drawImage(image,i%columns*w,Math.floor(i/columns)*h,w,h,0,0,768,432);
  }
  function update() {
    const t=slider.valueAsNumber;
    art.dataset.rideTime=slider.value;
    const next=starts.findLastIndex(s=>t>=s);
    const offset=(t-starts[next])/((starts[next+1]??total)-starts[next]);
    const frame=Math.min(15,Math.floor(offset*16));
    if (next!==chapter || frame!==tile) {
      if (chapter!==next) {
        chapter=next;
        detail=null;
        clearTimeout(pending);
        pending=setTimeout(()=>{
          if (!active()) return;
          sheet(chapters[next]).then(img=>{
            if (active() && chapter===next) { detail=img; draw(); }
          }).catch(()=>{}); // A failed enhancement leaves all preview frames available.
        },150);
      }
      tile=frame;
      draw();
    }
    const [i,d,x,y]=position(points,t);
    dot.setAttribute("cx",x);
    dot.setAttribute("cy",y);
    trail.setAttribute("points",coords.slice(Math.max(0,i-5),i+1).join(" ")+" "+x+","+y);
    const local=new Date(start+t*1000+4*3600000);
    const time=local.getUTCDate()+" дек. · "+two(local.getUTCHours())+":"+two(local.getUTCMinutes());
    const distance=(t>0 && t<total ? "≈ " : "")+d.toFixed(1).replace(".",",")+" км";
    const light=chapter%2 ? "Ночь" : "День";
    clock.textContent=time;
    km.textContent=distance;
    elapsed.textContent=hours(t)+" / "+hours(total);
    phase.textContent=light+" · Дубай";
    slider.setAttribute("aria-valuetext",hours(t)+" с начала заезда, "+time+", "+light+", "+distance);
    slider.style.setProperty("--ride-progress",100*t/total+"%");
    canvas.setAttribute("aria-label",["Виктор на трассе. Первый день","Первая ночь, остановка у команды","Второй день велоэтапа","Вторая ночь, встреча с командой"][chapter]);
  }
  slider.oninput=update;
  slider.onkeydown=e=>{
    if (e.metaKey||e.ctrlKey||e.altKey) return;
    const delta={ArrowLeft:-60,ArrowDown:-60,ArrowRight:60,ArrowUp:60,PageDown:-3600,PageUp:3600}[e.key];
    if (!delta) return;
    e.preventDefault();
    slider.valueAsNumber+=delta;
    update();
    remember();
  };
  // The image and the accessible range share one absolute time axis.
  const seek=e=>{
    const box=root.getBoundingClientRect();
    slider.valueAsNumber=total*(e.clientX-box.left)/box.width;
    update();
  };
  root.onpointerdown=e=>{
    if (!e.isPrimary||e.button!==0||e.target===slider) return;
    root.setPointerCapture(e.pointerId);
    if (e.pointerType!=="touch") seek(e);
  };
  root.onpointermove=root.onpointerup=e=>{
    if (!root.hasPointerCapture(e.pointerId)) return;
    seek(e);
    if (e.type==="pointerup") remember();
  };
  update();
}
