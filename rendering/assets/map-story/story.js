import { getTimeAngle } from '/js/map-chronology.js';
import {reducedMotion as sharedMotion} from '/js/preferences.js';
const storyRoot=document.getElementById('story-pane');
import { typographUiText } from '/js/preferences.js';
import { createGravityLens } from '/assets/map-story/gravity-lens.js';
import { createTextField, attractPoint } from '/assets/map-story/text-field.js';
import { mapItems } from '/js/map-data.js';
import { mapInspector, selectMapItem } from '/js/map-engine.js';
import { blackHole, pulsar, practiceGroups, createPracticePlane, warpMapPoint } from '/js/map-scene-primitives.js';
import { createSystem, STEP } from '/js/orbit-physics.js';
import { audienceMassWeights, audienceSizeScales, audiencePeriod } from '/js/practice-audience.js';

const root = document.documentElement;
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
const stored = key => { try { return localStorage.getItem(key); } catch { return null; } };
let motion = !(systemMotion.matches || stored('anton-signal-reduced-motion') === '1');
let dark = root.dataset.theme ? root.dataset.theme === 'dark' : systemTheme.matches;
const walker=document.createTreeWalker(storyRoot.querySelector('.page'),NodeFilter.SHOW_TEXT);
while(walker.nextNode())walker.currentNode.textContent=typographUiText(walker.currentNode.textContent);
const ink = d => d ? '#f2f1ec' : '#10110f';
const signal = d => d ? '#91a1ff' : '#2448ed';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const canvas = () => document.createElement('canvas');
const byId = new Map(mapItems.map(i => [i.id, i]));
const controllers = new Map();
const transitioning=()=>document.body.classList.contains('story-is-moving');
const nodeLink = item => {const url=new URL(location.href);url.searchParams.set('point',item.id);return url.href;};

function contextFor(element, w, h) {
  const dpr = Math.min(2, devicePixelRatio || 1);
  element.width = Math.max(1, Math.round(w * dpr));
  element.height = Math.max(1, Math.round(h * dpr));
  const c = element.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); return c;
}
function stroke(c, points, color, width = 1) {
  if (!points.length) return;
  c.strokeStyle = color; c.lineWidth = width; c.beginPath();
  points.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.stroke();
}
function sphere(c, x, y, r, stops) {
  const g = c.createRadialGradient(x-r*.35,y-r*.4,r*.04,x-r*.15,y-r*.2,r*1.2);
  stops.forEach((s,i) => g.addColorStop(i/(stops.length-1),s));
  c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
}
function targetToolbar(host, items, positions, onSelect, hoverSelect=true) {
  const toolbar = host.querySelector('.scene-targets');
  const buttons = items.map((item, i) => {
    const button = document.createElement('button'); button.type='button'; button.className='scene-target';
    button.setAttribute('aria-label',[item.label,item.timeLabel].filter(Boolean).join('. ')); button.setAttribute('aria-pressed','false'); button.tabIndex=i ? -1 : 0;
    button.dataset.point=item.id; toolbar.append(button);
    const choose = source => { buttons.forEach(b=>{b.tabIndex=b===button?0:-1;b.setAttribute('aria-pressed',String(b===button));});onSelect(item,source); };
    button.addEventListener('click',()=>choose('select'));
    button.addEventListener('focus',()=>choose('focus'));
    button.addEventListener('pointerenter', e=>{if(hoverSelect&&e.pointerType==='mouse')onSelect(item,'hover');});
    return button;
  });
  toolbar.addEventListener('keydown',e=>{
    const index=buttons.indexOf(document.activeElement); if(index<0)return;
    let next=index;
    const available=buttons.map((button,i)=>({button,i})).filter(({button})=>!button.inert);
    if(e.key==='Home')next=available[0]?.i??index;
    else if(e.key==='End')next=available.at(-1)?.i??index;
    else if(['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key)) {
      const horizontal=e.key==='ArrowRight'||e.key==='ArrowLeft', sign=(e.key==='ArrowRight'||e.key==='ArrowDown')?1:-1;
      const p=positions()[index];
      const candidates=positions().map((q,i)=>({i,dx:q.x-p.x,dy:q.y-p.y})).filter(q=>q.i!==index && !buttons[q.i].inert && (horizontal?q.dx:q.dy)*sign>1);
      candidates.sort((a,b)=>(Math.hypot(a.dx,a.dy)+Math.abs(horizontal?a.dy:a.dx)*2)-(Math.hypot(b.dx,b.dy)+Math.abs(horizontal?b.dy:b.dx)*2));
      next=candidates[0]?.i ?? available[(available.findIndex(b=>b.i===index)+sign+available.length)%available.length]?.i ?? index;
    } else return;
    e.preventDefault();buttons[next].focus({preventScroll:true});
  });
  return buttons;
}
// Float only the material surfaces out of the scrolling ink filter. The scene
// and its semantic controls keep their DOM, coordinates and reading order.
// Native anchors follow compositor scrolling. A fixed frame clips their viewport
// with legacy clip; clip-path would isolate the glass from the scene behind it.
const sceneSurfaces=new Map(),surfaceFrames=new Map();
const nativeAnchors=CSS.supports('position-anchor','--scene')&&CSS.supports('top','anchor(top)');
function surface(node){
  let record=sceneSurfaces.get(node);
  if(!record){
    const host=node.parentElement;
    let frame=surfaceFrames.get(host);
    if(!frame){frame=document.createElement('div');frame.className='scene-surfaces';frame.style.visibility='hidden';host.append(frame);surfaceFrames.set(host,frame);}
    if(nativeAnchors){const anchor=`--${host.id}-surface`;host.style.anchorName=anchor;node.style.positionAnchor=anchor;}
    frame.append(node);record={node,host,x:0,y:0,w:0,h:0,visible:false};sceneSurfaces.set(node,record);
  }
  return record;
}
function placeSurface(node,rect,opacity=1){
  Object.assign(surface(node),rect,{visible:opacity>0});node.style.opacity=opacity;
}
function syncSceneSurfaces(host){
  const shown=document.body.classList.contains('has-story-pane')&&!storyRoot.inert
    &&!document.body.matches('.story-is-moving,.story-menu-open,.has-settings-panel');
  const port=storyRoot.getBoundingClientRect(),origins=new Map(),visibleFrames=new Set();
  const close=storyRoot.querySelector('.story-actions>[data-close-story]');
  const corner=close?.getBoundingClientRect();
  for(const record of sceneSurfaces.values()){
    if(host&&record.host!==host)continue;
    const {node,x,y,w,h}=record;
    let origin=origins.get(record.host);if(!origin){origin=record.host.getBoundingClientRect();origins.set(record.host,origin);}
    const left=origin.left+x,top=origin.top+y;
    // Passive labels scroll behind the fixed close button. Keep them out
    // of its hit area without moving the underlying point or the active link.
    const covered=corner&&node.classList.contains('scene-label')
      &&left+w>corner.left&&left<corner.right&&top+h>corner.top&&top<corner.bottom;
    const visible=shown&&record.visible&&!covered&&top+h>port.top&&top<port.bottom&&left+w>port.left&&left<port.right;
    node.style.visibility=visible?'visible':'hidden';
    if(!node.classList.contains('scene-readout'))node.style.maxWidth=Math.max(1,Math.min(origin.width-16,record.maxWidth??Infinity))+'px';
    node.style.left=nativeAnchors?'anchor(left)':'0px';node.style.top=nativeAnchors?'anchor(top)':'0px';
    node.style.transform=`translate3d(${nativeAnchors?x:left}px,${nativeAnchors?y:top}px,0)`;
    if(visible)visibleFrames.add(record.host);
  }
  for(const [scene,frame] of surfaceFrames){
    if(host&&scene!==host)continue;
    const visible=visibleFrames.has(scene);
    frame.style.left=(visible?port.left:0)+'px';frame.style.top=(visible?port.top:0)+'px';frame.style.width=(visible?port.width:storyRoot.clientWidth)+'px';frame.style.height=(visible?port.height:storyRoot.clientHeight)+'px';
    if(visible){
      if(!frame.matches(':popover-open')){
        frame.setAttribute('popover','manual');frame.showPopover();frame.style.visibility='visible';
        if(close?.matches(':popover-open')){const focused=close===document.activeElement;close.hidePopover();close.showPopover();if(focused)close.focus({preventScroll:true});}
      }
    }else{if(frame.matches(':popover-open'))frame.hidePopover();frame.removeAttribute('popover');frame.style.visibility='hidden';}
  }
}
const sceneNotes=new WeakMap();
function sceneNote(figure){
  let note=sceneNotes.get(figure);if(note)return note;
  const out=figure.querySelector('.scene-readout'),host=figure.querySelector('.scene');
  host.append(out);out.classList.add('scene-readout--anchored','map-node-label');out.dataset.materialSurface='story-readout';out.dataset.materialActive='always';out.inert=true;surface(out);
  note={out,host,dirty:true,width:0,height:0,sceneWidth:0};sceneNotes.set(figure,note);
  new ResizeObserver(()=>{note.dirty=true;}).observe(out);
  return note;
}
function readout(figure,item,detail=''){
  const note=sceneNote(figure),out=note.out;
  if(!item){surface(out).visible=false;out.classList.remove('is-visible');out.inert=true;delete out.dataset.point;return;}
  if(out.dataset.point===item.id&&out.dataset.detail===detail)return;
  const wasVisible=out.classList.contains('is-visible');
  out.dataset.point=item.id;out.dataset.detail=detail;note.sceneWidth=0;
  const link=document.createElement('a');link.href=nodeLink(item);link.className='text-link';const title=document.createElement('span');title.textContent=typographUiText(item.label);link.append(title);
  out.replaceChildren(link);
  if(detail){const text=document.createElement('span');text.className='readout-caption';text.textContent=typographUiText(detail);link.append(text);}
  out.inert=false;out.classList.add('is-visible');note.dirty=true;
  if(wasVisible&&motion){out.getAnimations().forEach(a=>a.cancel());out.animate([{opacity:0},{opacity:1}],{duration:180,easing:'cubic-bezier(0.16,1,0.3,1)'});}
}
const distanceToBox=(point,box)=>Math.hypot(
  Math.max(box.x-point.x,0,point.x-box.x-box.w),
  Math.max(box.y-point.y,0,point.y-box.y-box.h)
);
function ownsCaption(point,box,objects){
  const distance=distanceToBox(point,box);
  return !objects.some(other=>other.id
    &&distanceToBox({x:other.x+other.w/2,y:other.y+other.h/2},box)<distance-1);
}

const intersects=(a,b)=>{const gap=b.gap??12;return a.x<b.x+b.w+gap&&a.x+a.w+gap>b.x&&a.y<b.y+b.h+gap&&a.y+a.h+gap>b.y;};
function labelBox(point,extent,size,width,height,obstacles,{nearby=false,attached=false,touchHeight=0,allows}={}){
  obstacles=[...obstacles,{x:point.x-extent.x,y:point.y-extent.y,w:extent.x*2,h:extent.y*2,gap:8}];
  const candidates=[],touchInset=Math.max(0,(touchHeight-size.h)/2);
  for(const gap of [12,20,28])for(const t of [.5,.25,.75,0,1]){
    const xs=[point.x-extent.x-gap-size.w,point.x+extent.x+gap];
    const ys=[point.y-extent.y-gap-size.h,point.y+extent.y+gap];
    for(const [x,y] of [...ys.map(y=>[point.x-size.w*t,y]),...xs.map(x=>[x,point.y-size.h*t])]){
      const box={x:clamp(x,8,width-size.w-8),y:clamp(y,touchInset,height-size.h-touchInset),...size};
      candidates.push(box);
    }
  }
  candidates.sort((a,b)=>Math.hypot(a.x+a.w/2-point.x,a.y+a.h/2-point.y)-Math.hypot(b.x+b.w/2-point.x,b.y+b.h/2-point.y));
  const belongs=box=>!attached||ownsCaption(point,box,obstacles);
  const touchBox=box=>touchInset?{...box,y:box.y-touchInset,h:box.h+2*touchInset}:box;
  const clear=box=>{
    if(!belongs(box))return false;
    const hit=touchBox(box);
    return !obstacles.some(a=>intersects(hit,a))&&(!allows||allows(box));
  };
  const direct=candidates.find(clear);
  if(direct||!nearby)return direct||null;
  // Dense crosses need a two-dimensional search around the actual mark. Four
  // cardinal placements alone can miss the small free space between neighbours.
  const reach=nearby===true?64+Math.max(extent.x,extent.y):Math.max(width,height);
  const left=Math.max(8,point.x-reach-size.w),right=Math.min(width-size.w-8,point.x+reach);
  const top=Math.max(touchInset,point.y-reach-size.h),bottom=Math.min(height-size.h-touchInset,point.y+reach);
  let best=null,nearest=Infinity;
  for(let y=top;y<=bottom;y+=8)for(let x=left;x<=right;x+=8){
    const box={x,y,...size},d=Math.hypot(x+size.w/2-point.x,y+size.h/2-point.y);
    if(d<nearest&&clear(box)){best=box;nearest=d;}
  }
  return best;
}
function positionReadout(figure,point,width,height,extent={x:10,y:10},obstacles=[],guardTouch=false){
  const note=sceneNotes.get(figure);
  if(!note||!point||!note.out.dataset.point)return;
  const link=note.out.querySelector('a');
  const limitWidth=value=>{
    surface(note.out).maxWidth=value;
    note.out.style.maxWidth=value+'px';
  };
  if(note.sceneWidth!==width){
    note.unit=parseFloat(getComputedStyle(link).fontSize);
    limitWidth(Math.min(note.unit*16,width-16));
    note.sceneWidth=width;
    note.dirty=true;
  }
  function measure(){
    note.width=note.out.offsetWidth;
    note.height=note.out.offsetHeight;
    note.touchHeight=guardTouch?(parseFloat(getComputedStyle(link,'::before').height)||note.height):0;
    note.dirty=false;
  }
  if(note.dirty)measure();
  const clearances=obstacles.filter(box=>box.id!==note.out.dataset.point&&box.gap!==2).map(box=>({...box,gap:box.gap??4}));
  const key=JSON.stringify([point,extent,note.width,note.height,note.touchHeight,clearances]);
  if(note.placementKey===key){placeSurface(note.out,note.placement);return note.placement;}
  const place=(barriers,nearby,attached=false,touchHeight=0)=>labelBox(
    point,extent,{w:note.width,h:note.height},width,height,barriers,{nearby,attached,touchHeight});
  const nearby=()=>place(clearances,false,true)||place(clearances,true,true)||place(clearances,true);
  let rect=nearby();
  if(!rect){
    const compactWidth=Math.min(note.unit*14,Math.round(width*.76));
    if(note.width>compactWidth){
      limitWidth(compactWidth);
      measure();
      rect=nearby();
    }
  }
  if(guardTouch&&rect){
    const safe=place(clearances,true,false,note.touchHeight);
    if(safe&&distanceToBox(point,safe)<=distanceToBox(point,rect)+note.unit)rect=safe;
  }
  // When text grows, the closest readable position takes precedence. The
  // stem identifies its mark and the touch extension yields to other marks.
  if(!rect){
    const bodies=clearances.filter(box=>box.w>note.unit*2||box.h>note.unit*2);
    rect=place(bodies,true)||place(bodies,'scene');
  }
  if(!rect){surface(note.out).visible=false;return;}
  note.placementKey=JSON.stringify([point,extent,note.width,note.height,note.touchHeight,clearances]);
  note.placement=rect;
  placeSurface(note.out,rect);
  return rect;
}
function dismissSceneNote(figure,buttons,clear){
  figure.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    const out=sceneNotes.get(figure)?.out,point=out?.dataset.point;
    if(out?.contains(document.activeElement))buttons.find(b=>b.dataset.point===point)?.focus({preventScroll:true});
    clear();
  });
  document.addEventListener('click',e=>{if(!figure.contains(e.target))clear();});
}

// A simultaneous comparison uses the same median-normalized size as the map.
// Its only motion is one finite transform; the complete result is the default.
function setupMassExample(figure) {
  if (!figure) return;
  const id='ks-fish',item=byId.get(id),mass=audienceMassWeights[id],size=audienceSizeScales[id];
  const group=practiceGroups.find(group=>group.projects.some(project=>project.id===id));
  if (!item || !group || !Number.isFinite(mass) || mass<1 || !Number.isFinite(size) || size<=0) return;
  const number=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
  const audienceNumber=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1});
  const plurals=new Intl.PluralRules('ru-RU');
  const times=(value,digits=2)=>{
    const rounded=Number(value.toFixed(digits));
    const word=['few','other'].includes(plurals.select(rounded))?'раза':'раз';
    return `${(digits===1?audienceNumber:number).format(value)} ${word}`;
  };
  const relativeAudience=Math.expm1(mass-1),referenceMass=1+Math.LN2;
  const sphere=figure.querySelector('.mass-sphere'),reference=figure.querySelector('.mass-reference');
  // Both frames have equal dimensions, including when text or the pane resizes.
  const envelope=Math.max(1,size),referenceScale=1/envelope,projectScale=size/envelope;
  for (const node of figure.querySelectorAll('.orbit-moon')) {
    group.surface.forEach((color,index)=>node.style.setProperty('--moon-'+index,color));
  }
  reference.style.transform=`scale(${referenceScale})`;
  sphere.style.transform=`scale(${projectScale})`;
  const link=figure.querySelector('[data-mass-project]');
  link.href=nodeLink(item);link.textContent=typographUiText(item.mapLabel||item.label);
  const audienceComparison=relativeAudience===0?'Аудитория сайта — 0 % от ориентира':
    Number(relativeAudience.toFixed(1))===1?'Аудитория близка к ориентиру':
    `Посетителей в ${times(relativeAudience>1?relativeAudience:1/relativeAudience,1)} ${relativeAudience>1?'больше':'меньше'}, чем у ориентира`;
  const sizeComparison=Number(size.toFixed(2))===1?'диаметр спутника почти такой же':
    `спутник ${size>1?'всего ':''}в ${times(size>1?size:1/size)} ${size>1?'шире':'меньше в диаметре'}`;
  figure.querySelector('[data-mass-explanation]').textContent=typographUiText(`${audienceComparison}, а ${sizeComparison}.`);
  const dates=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
  const period=dates.formatRange(new Date(audiencePeriod.start+'T00:00:00Z'),new Date(audiencePeriod.end+'T00:00:00Z'));
  figure.querySelector('[data-mass-period]').textContent=`Данные: ${period}`;
  figure.querySelector('[data-mass-calculation]').textContent=typographUiText(`Для этого сайта отношение аудитории к медиане — ${number.format(relativeAudience)}, условная масса — ${number.format(mass)}. Относительно ориентира площадь — ×${number.format(mass/referenceMass)}, диаметр — ×${number.format(size)}.`);
  figure.hidden=false;
  const noMotion=()=>systemMotion.matches||sharedMotion.matches||root.dataset.reduceMotion==='true';
  if (noMotion() || !sphere.animate || !('IntersectionObserver' in window)) return;
  let animation=null;
  const finish=()=>{
    observer.disconnect();animation?.cancel();animation=null;
    systemMotion.removeEventListener('change',preferenceChanged);
    sharedMotion.removeEventListener('change',preferenceChanged);
    figure.removeEventListener('keydown',finish);
    window.removeEventListener('pagehide',finish);
  };
  const preferenceChanged=()=>{if(noMotion())finish();};
  const observer=new IntersectionObserver(entries=>{
    if(!entries.some(entry=>entry.isIntersecting))return;
    observer.disconnect();
    if(noMotion() || storyRoot.inert || transitioning() || document.hidden){finish();return;}
    const style=getComputedStyle(sphere);
    animation=sphere.animate([{transform:`scale(${referenceScale})`},{transform:`scale(${projectScale})`}],{
      duration:650,easing:style.getPropertyValue('--ease-out').trim()||'ease-out'
    });
    animation.finished.then(finish,finish);
  },{root:storyRoot,threshold:.01});
  systemMotion.addEventListener('change',preferenceChanged);
  sharedMotion.addEventListener('change',preferenceChanged);
  figure.addEventListener('keydown',finish);
  window.addEventListener('pagehide',finish);
  observer.observe(sphere.closest('.mass-drawing'));
}
setupMassExample(storyRoot.querySelector('[data-mass-example]'));

function makePractice(figure) {
  const host=figure.querySelector('.scene'), base=host.querySelector('canvas'); base.className='orbit-plane';
  const plane=createPracticePlane(base);sceneNote(figure);
  const seeds=practiceGroups.flatMap(group=>group.projects.map((item,i)=>({id:item.id,radius:group.radius,phase:group.phase+i*TAU/group.projects.length,group,item})));
  const system=createSystem(seeds,{weights:audienceMassWeights});
  let w=400,h=350,carry=0,paused=false,hovered=false,selected=null,pinned=false;
  let points=seeds.map(()=>({x:0,y:0}));
  const buttons=targetToolbar(host,seeds.map(s=>s.item),()=>points,(item,source)=>{
    if(source==='hover'&&pinned)return;
    selected=item.id;pinned=source!=='hover';readout(figure,item);draw(0);
  });
  buttons.forEach((button,i)=>{
    const moon=document.createElement('span');moon.className='orbit-moon';moon.setAttribute('aria-hidden','true');
    moon.style.setProperty('--audience-size',audienceSizeScales[seeds[i].id]);
    seeds[i].group.surface.forEach((color,j)=>moon.style.setProperty('--moon-'+j,color));button.append(moon);
  });
  const clearSelection=()=>{selected=null;pinned=false;buttons.forEach(b=>b.setAttribute('aria-pressed','false'));readout(figure,null);draw(0);};
  dismissSceneNote(figure,buttons,clearSelection);
  host.addEventListener('pointerleave',()=>{hovered=false;if(!pinned&&!host.contains(document.activeElement))clearSelection();});
  host.addEventListener('pointerover',e=>{if(e.target.closest('.scene-target,.scene-readout'))hovered=true;});
  host.addEventListener('pointerout',e=>{hovered=!!e.relatedTarget?.closest?.('.scene-target,.scene-readout');});
  function draw(dt) {
    if(dt && !paused && !hovered && !host.contains(document.activeElement)) {
      carry+=Math.min(dt,.06); while(carry>=STEP){if(!system.step(STEP)){paused=true;const error=document.createElement('p');error.className='scene-error';error.setAttribute('role','status');error.textContent='Движение остановлено. Можно продолжить на основной карте.';figure.append(error);break;}carry-=STEP;}
    }
    const core=system.bodies[0];
    points=system.bodies.slice(1).map((body,i)=>{
      const p=plane.project(body.x-core.x,body.y-core.y), x=w/2+p[0]*w/2.6,y=h/2+p[1]*w/2.6;
      buttons[i].style.transform=`translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`;
      buttons[i].style.zIndex=String(Math.round(100+p[2]*50));
      const behind=p[2]<0 && Math.hypot(p[0],p[1])<.14;buttons[i].querySelector('.orbit-moon').style.opacity=behind?'0':'1';buttons[i].style.pointerEvents=behind?'none':'';
      return {x,y,z:p[2]};
    });
    const active=seeds.findIndex(seed=>seed.id===selected);
    const r=active<0?0:6.5*audienceSizeScales[seeds[active].id];
    const obstacles=points.map((point,i)=>{const radius=6.5*audienceSizeScales[seeds[i].id];return {x:point.x-radius,y:point.y-radius,w:radius*2,h:radius*2,id:seeds[i].id};});
    obstacles.push({x:w*.435,y:h/2-w*.065,w:w*.13,h:w*.13,id:'private-practice'});
    positionReadout(figure,points[active],w,h,{x:r,y:r},obstacles);syncSceneSurfaces(host);
  }
  return {draw,resize(){if(host.clientWidth<1||host.clientHeight<1)return;w=host.clientWidth;h=host.clientHeight;plane.resize(w*(devicePixelRatio||1));plane.sphere(.13);plane.tracks(dark);plane.paint();draw(0);},theme(){plane.tracks(dark);plane.paint();}};
}

function makeGarage(figure) {
  const host=figure.querySelector('.scene'),field=host.querySelector('.scene-field'),spread=figure.querySelector('.gravity-spread');
  const fallback=canvas();fallback.className='gravity-core';host.append(fallback);const paintFallback=blackHole(fallback);
  const body=canvas();body.className='gravity-core';body.hidden=true;host.append(body);let lens=null;
  const button=document.createElement('button');button.type='button';button.className='scene-target gravity-hit';button.setAttribute('aria-label','Притяжение «Гаража»');button.setAttribute('aria-pressed','false');host.querySelector('.scene-targets').append(button);
  const toggle=figure.querySelector('.gravity-toggle'),copy=spread.querySelector('.gravity-copy');
  let fabric=null;try{fabric=createTextField(spread,copy);}catch{copy.dataset.warped='false';}
  let w=400,h=340,fw=400,fh=340,ox=0,oy=0,c,core=40,cx=200,cy=160,strength=0,target=0,pinned=false,hover=false,time=0;
  const sync=()=>{target=pinned||hover?1:0;button.setAttribute('aria-pressed',String(pinned));toggle.setAttribute('aria-pressed',String(pinned));toggle.textContent=pinned?'Отпустить притяжение':'Включить притяжение';if(!motion){strength=target;draw(0);}};
  const flip=()=>{pinned=!pinned;sync();};button.addEventListener('click',flip);toggle.addEventListener('click',flip);
  button.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){hover=true;sync();}});button.addEventListener('pointerleave',()=>{hover=false;sync();});
  figure.addEventListener('keydown',e=>{if(e.key==='Escape'){pinned=false;hover=false;sync();}});
  function fieldPoint(x,y){return attractPoint(x,y,cx+ox,cy+oy,core*3,strength);}
  function drawField(){
    c.clearRect(0,0,fw,fh);
    const centerX=cx+ox,centerY=cy+oy,spacing=Math.max(40,w/7),bleed=core*4;
    const shade=c.createRadialGradient(centerX,centerY,core*.7,centerX,centerY,fw*.95);
    shade.addColorStop(0,dark?'rgba(212,214,225,.2)':'rgba(60,64,72,.19)');shade.addColorStop(.65,dark?'rgba(212,214,225,.055)':'rgba(60,64,72,.06)');shade.addColorStop(1,'transparent');
    for(let x=spacing*.5-Math.ceil(bleed/spacing)*spacing;x<fw+bleed;x+=spacing){const pts=[];for(let y=-bleed;y<=fh+bleed;y+=6)pts.push(fieldPoint(x,y));stroke(c,pts,shade);}
    for(let y=spacing*.5-Math.ceil(bleed/spacing)*spacing;y<fh+bleed;y+=spacing){const pts=[];for(let x=-bleed;x<=fw+bleed;x+=6)pts.push(fieldPoint(x,y));stroke(c,pts,shade);}
    c.save();
    const children=mapItems.filter(item=>item.parent==='garage'),origin=byId.get('garage');
    const maxX=Math.max(...children.map(item=>item.x-origin.x)),maxY=Math.max(...children.map(item=>item.y-origin.y));
    c.lineCap='round';
    children.forEach(item=>{
      const vx=(item.x-origin.x)/maxX*(w-cx-18),vy=(item.y-origin.y)/maxY*(h-cy-18),angle=Math.atan2(vy,vx);
      const nx=Math.cos(angle),ny=Math.sin(angle),limit=Math.min((w-cx-14)/Math.max(nx,.001),(h-cy-14)/Math.max(ny,.001));
      // Retain each project's direction, with space between the glow and its node.
      const inner=core*2.6,R=inner+(limit-inner)*clamp(Math.hypot(vx,vy)/limit,0,1);
      const end={x:centerX+nx*R,y:centerY+ny*R};
      const from=core*1.1,to=Math.min(R*.8,core*2.3),g=c.createRadialGradient(centerX,centerY,from,centerX,centerY,R);
      const rgb=dark?'193,177,139':'119,108,83';
      for(let i=0;i<=8;i++){const t=i/8,alpha=.46*t*t*(3-2*t);g.addColorStop((to-from)/(R-from)*t,`rgba(${rgb},${alpha})`);}
      g.addColorStop(1,`rgba(${rgb},.27)`);c.strokeStyle=g;c.lineWidth=.9;
      c.save();c.globalAlpha=strength;
      c.beginPath();c.moveTo(centerX+Math.cos(angle+.22)*core*.6,centerY+Math.sin(angle+.22)*core*.6);
      c.bezierCurveTo(centerX+Math.cos(angle+.12)*R*.35,centerY+Math.sin(angle+.12)*R*.35,centerX+nx*R*.78,centerY+ny*R*.78,end.x-nx*4.5,end.y-ny*4.5);c.stroke();c.restore();
      c.strokeStyle=dark?'rgba(184,188,176,.65)':'rgba(92,99,86,.65)';c.lineWidth=1;c.beginPath();c.arc(end.x,end.y,4.5,0,TAU);c.stroke();
    });c.restore();
  }
  function draw(dt){
    if(!c)return;
    time+=dt;const rate=dt?1-Math.exp(-dt*(target?3.6:5)):0;
    if(Math.abs(target-strength)<.0001)strength=target;else strength+=(target-strength)*rate;
    if(lens)lens.draw(time,dark);else paintFallback(time,dark);
    drawField();fabric?.draw(motion?strength:0,cx+ox,cy+oy,core*3);
    figure.dataset.tension=strength.toFixed(4);figure.dataset.lens=lens?'geodesic':'fallback';
  }
  function resize(){if(host.clientWidth<1||host.clientHeight<1)return;
    w=host.clientWidth;h=host.clientHeight;
    const rect=host.getBoundingClientRect(),bounds=spread.getBoundingClientRect();ox=rect.left-bounds.left;oy=rect.top-bounds.top;fw=bounds.width;fh=bounds.height;
    field.style.left=-ox+'px';field.style.top=-oy+'px';field.style.width=fw+'px';field.style.height=fh+'px';c=contextFor(field,fw,fh);
    core=Math.min(55,w*.0927);cx=w*.5;cy=h*.46;
    const size=core*28/(Math.sqrt(27)/2),fallbackSize=core*2.7/.434;
    for(const [node,s] of[[body,size],[fallback,fallbackSize]]){node.style.width=node.style.height=s+'px';node.style.left=cx-s/2+'px';node.style.top=cy-s/2+'px';}
    lens?.resize(size);button.style.transform=`translate(${cx}px,${cy}px)`;button.style.width=button.style.height=core*2.5+'px';button.style.margin=-core*1.25+'px';
    fabric?.resize();draw(0);
  }
  createGravityLens(body).then(value=>{if(!value)return;lens=value;body.hidden=false;fallback.hidden=true;resize();}).catch(error=>{figure.dataset.lensError=error.message;});
  body.addEventListener('lens-unavailable',()=>{lens=null;body.hidden=true;fallback.hidden=false;paintFallback(time,dark);});
  return {draw,resize,theme:()=>{fabric?.resize();draw(0);},motion:()=>{if(!motion){strength=target;draw(0);}}};
}

function makeMap(figure) {
  const host=figure.querySelector('.scene'), field=host.querySelector('canvas'), chrono=figure.dataset.scene==='time';
  const items=mapItems, positions=items.map(()=>({x:0,y:0}));sceneNote(figure);
  const caption=(text,kind)=>{const node=document.createElement('span');node.className=kind;node.setAttribute('aria-hidden','true');node.textContent=text;host.append(node);return node;};
  const years=[2010,2015,2021,2026].map(year=>caption(year,'scene-year'));
  const spatialLabels=['garage','a-house','private-practice','running','ilmix','early-career'];
  // The smaller agency needs the space next to its sphere before the museum's wider artwork.
  const datedLabels=['a-house','optimal','garage','early-career','ilmix','private-practice'];
  const labelsById=new Map([...new Set([...spatialLabels,...datedLabels])].map(id=>{
    const label=caption(typographUiText(byId.get(id).label),'scene-label');label.dataset.pointLabel=id;label.dataset.materialSurface='story-map-label';label.dataset.materialActive='always';surface(label);return [id,label];
  })),labelMetrics=new Map();

  const satelliteSeeds=new Map(practiceGroups.flatMap(group=>group.projects.map((item,i)=>[item.id,{group,phase:group.phase+i*TAU/group.projects.length}])));let c,w=900,h=550,t=chrono?1:0,target=chrono?1:0,selected=null,pinned=false,elapsed=0;
  let personalInk,labelInk;
  function readSceneInk(){
    const style=getComputedStyle(root);
    personalInk=style.getPropertyValue('--muted').trim();
    labelInk=style.getPropertyValue('--content-muted').trim();
  }
  readSceneInk();
  const levels=new Float32Array(items.length),edges=[];
  items.forEach((item,i)=>[item.parent,...(item.relatedTo||[])].filter(Boolean).forEach(parent=>{const from=items.findIndex(p=>p.id===parent);if(from>=0)edges.push({from,to:i,level:0});}));
  const black=canvas(),paintBlack=blackHole(black),pulse=canvas(),paintPulse=pulsar(pulse);
  const relativistic=canvas();let mapLens=null;
  createGravityLens(relativistic).then(value=>{if(value){mapLens=value;mapLens.resize(180);draw(0);}}).catch(()=>{});
  relativistic.addEventListener('lens-unavailable',()=>{mapLens=null;draw(0);});
  const practice=canvas(),practicePlane=createPracticePlane(practice);practicePlane.sphere(.13);practicePlane.tracks(dark);practicePlane.paint();
  const select=(item,source)=>{if(source==='hover'&&pinned)return;selected=item.id;pinned=source!=='hover';readout(figure,item,target===1?item.timeLabel||'':'');draw(0);};
  const buttons=targetToolbar(host,items,()=>positions,select,false);
  const indexById=new Map(items.map((item,index)=>[item.id,index]));
  const nova=document.createElement('span');
  nova.className='scene-supernova';
  nova.setAttribute('aria-hidden','true');
  buttons[indexById.get('a-house')].append(nova);
  const cluster=document.createElement('img');
  cluster.className='scene-career-cluster';
  cluster.src='/assets/early-career.svg';
  cluster.alt='';
  buttons[indexById.get('early-career')].append(cluster);
  labelsById.forEach((label,id)=>label.addEventListener('click',()=>buttons[indexById.get(id)].click()));
  const clearSelection=()=>{selected=null;pinned=false;buttons.forEach(b=>b.setAttribute('aria-pressed','false'));readout(figure,null);draw(0);};
  dismissSceneNote(figure,buttons,clearSelection);
  const nearest=e=>{const rect=host.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;let index=-1,distance=25;positions.forEach((p,i)=>{if(t>.8&&!Number.isFinite(items[i].timeYear))return;const d=Math.hypot(p.x-x,p.y-y);if(d<distance){distance=d;index=i;}});return index;};
  host.addEventListener('click',event=>{
    if(!event.isTrusted||event.detail===0||event.target.closest('.scene-label'))return;
    const index=nearest(event);
    if(index<0)return;
    const link=event.target.closest('.scene-readout a');
    if(link){
      const caption=link.getBoundingClientRect(),field=host.getBoundingClientRect(),point=positions[index];
      const {clientX:x,clientY:y}=event;
      if(x>=caption.left&&x<=caption.right&&y>=caption.top&&y<=caption.bottom)return;
      const extent=markExtent(items[index],w,t);
      const distance=Math.hypot(x-field.left-point.x,y-field.top-point.y);
      if(items[index].id===selected||distance>Math.max(6,Math.min(extent.x,extent.y)))return;
      event.preventDefault();
    }
    event.stopPropagation();
    buttons[index].click();
  },true);
  let hoverTimer=0,hoverId=null;
  function aimHover(id){
    if(id===hoverId)return;hoverId=id;clearTimeout(hoverTimer);
    hoverTimer=setTimeout(()=>{if(id)select(byId.get(id),'hover');else if(!pinned&&!host.contains(document.activeElement))clearSelection();},id?70:120);
  }
  host.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse'||e.target.closest('.scene-readout, .scene-label'))return;const i=nearest(e);aimHover(i>=0?items[i].id:null);});
  host.addEventListener('pointerleave',()=>aimHover(null));
  function setMode(value, instant=false){
    target=value==='time'?1:0;
    if(selected)readout(figure,byId.get(selected),target?byId.get(selected).timeLabel||'':'');
    if(target&&!Number.isFinite(byId.get(selected)?.timeYear)){
      clearSelection();
      buttons.forEach((button,i)=>button.tabIndex=i?-1:0);
    }
    figure.querySelectorAll('[data-layout]').forEach(b=>b.checked=b.dataset.layout===value);
    if(instant||!motion)t=target;
    draw(0);
  }
  figure.querySelectorAll('[data-layout]').forEach(b=>b.addEventListener('change',()=>setMode(b.dataset.layout)));
  const timeRadius=year=>year>=2021?.46+(2026-year)*.036:year>=2015?.64+(2021-year)*.035:.85+(2015-year)*.03;
  let spatial=[];
  const coords=(item,width,height,progress,raw=false)=>{
    const pad=width<450?24:32,project=p=>({x:pad+(p.x-2)/92*(width-2*pad),y:pad+(p.y-4)/90*(height-2*pad)});
    let a=project(item),b=a;
    if(Number.isFinite(item.timeYear)){
      const angle=getTimeAngle(item,width<500)??Math.atan2(item.y-54,item.x-50),r=timeRadius(item.timeYear);
      b={x:width*.5+Math.cos(angle)*width*.44*r,y:height*.5+Math.sin(angle)*height*.43*r};
    }
    const seed=satelliteSeeds.get(item.id);
    if(seed){const origin=project(byId.get('private-practice')),v=practicePlane.project(seed.group.radius*Math.cos(seed.phase),seed.group.radius*Math.sin(seed.phase)),size=width*.32;a={x:origin.x+v[0]*size/2.6,y:origin.y+v[1]*size/2.6};}
    if(!raw)a=spatial[items.indexOf(item)]||a;
    return {x:a.x+(b.x-a.x)*progress,y:a.y+(b.y-a.y)*progress};
  };
  const radiusFor=(item,width)=>Math.max(2.5,Math.min(width/32,(item.size||12)*width/1800));
  function extentFor(item,width,progress){
    const r=radiusFor(item,width);
    if(item.id==='a-house'){const radius=Math.max(13,r);return {x:radius,y:radius};}
    if(item.id==='garage')return {x:r*5.2,y:r*3};
    if(item.id==='private-practice')return {x:width*(.16*(1-progress)+.013*progress),y:width*(.12*(1-progress)+.013*progress)};
    if(item.id==='running')return {x:r*2.7,y:r*2.7};
    // Family spacing uses the layout footprint, separately from the ink of each mark.
    const size=satelliteSeeds.has(item.id)?satelliteRadius(item,width):item.kind==='company'?r:Math.max(4,r*.65);
    return {x:size,y:size};
  }
  const satelliteRadius=(item,width)=>Math.max(2.5,width*.0045)*audienceSizeScales[item.id];
  const projectRadius=r=>Math.max(4,r*.65);
  function markExtent(item,width,progress){
    const r=radiusFor(item,width);
    if(item.id==='a-house'||item.id==='private-practice'){
      const core=item.id==='a-house'?Math.max(13,r):Math.max(5,width*(.016-.003*progress));
      return {x:core,y:core};
    }
    if(item.id==='garage')return {x:r*2.8,y:r*1.5};
    if(item.id==='early-career'){const size=Math.max(9,r);return {x:size,y:size};}
    if(item.id==='running'){
      const halo=Math.max(35,r*7)*27*2.8/512;
      return {x:halo,y:halo};
    }
    const size=item.kind==='company'||item.shape==='sphere'?r
      :item.kind==='project'?(satelliteSeeds.has(item.id)&&progress<.5?satelliteRadius(item,width):projectRadius(r))
      : Math.max(4,r*.65);
    return {x:size,y:size};
  }
  // Use the visible contour as the start of each leader.
  function captionLeader(point,extent,rect,barriers=[]){
    const edge={x:clamp(point.x,rect.x,rect.x+rect.w),y:clamp(point.y,rect.y,rect.y+rect.h)};
    const ends=[edge];
    for(const fraction of [.3,.7,.1,.9]){
      if(point.y!==edge.y)ends.push({x:rect.x+rect.w*fraction,y:edge.y});
      if(point.x!==edge.x)ends.push({x:edge.x,y:rect.y+rect.h*fraction});
    }
    for(const end of ends){
      const dx=end.x-point.x,dy=end.y-point.y,length=Math.hypot(dx,dy);
      if(!length)continue;
      const radius=length/Math.hypot(dx/extent.x,dy/extent.y);
      if(length<radius+5)continue;
      const line={
        from:{x:point.x+dx/length*(radius+2),y:point.y+dy/length*(radius+2)},
        to:{x:end.x-dx/length,y:end.y-dy/length},
      };
      if(!barriers.some(box=>crossesBox(line,box)))return line;
    }
    return null;
  }
  function crossesBox(line,box){
    // Clip the segment against the two axes of the caption's rectangle.
    let start=0,end=1;
    for(const [axis,size] of [['x','w'],['y','h']]){
      const a=line.from[axis],step=line.to[axis]-a;
      const min=box[axis]-2,max=box[axis]+box[size]+2;
      if(!step){if(a<min||a>max)return false;continue;}
      const first=(min-a)/step,last=(max-a)/step;
      start=Math.max(start,Math.min(first,last));end=Math.min(end,Math.max(first,last));
      if(start>end)return false;
    }
    return true;
  }
  function paintLeader(ctx,line,color){
    if(!line)return;
    ctx.strokeStyle=color;
    ctx.lineWidth=.9;
    ctx.beginPath();
    ctx.moveTo(line.from.x,line.from.y);
    ctx.lineTo(line.to.x,line.to.y);
    ctx.stroke();
  }
  // Pack semantic families, not individual satellites. Their internal geometry
  // remains intact. Resolve on resize, never through a drifting simulation.
  function arrange(){
    spatial=items.map(item=>coords(item,w,h,0,true));
    const families=new Map();
    items.forEach((item,i)=>{
      const key=item.parent||(item.kind==='practice'?'principles':item.kind==='personal'?'personal':item.id);
      if(!families.has(key))families.set(key,[]);families.get(key).push(i);
    });
    const groups=[...families.values()].map(indices=>{
      const boxes=indices.map(i=>{const e=extentFor(items[i],w,0),p=spatial[i],label=labelMetrics.get(items[i].id),rx=Math.max(e.x,(label?.w||0)/2),x=clamp(p.x-rx,8,w-rx*2-8);return {x,y:p.y-e.y-(label?label.h+14:0),r:Math.max(x+rx*2,p.x+e.x),b:p.y+e.y};});
      const x=Math.min(...boxes.map(p=>p.x)),y=Math.min(...boxes.map(p=>p.y));
      return {indices,boxes,x,y,w:Math.max(...boxes.map(p=>p.r))-x,h:Math.max(...boxes.map(p=>p.b))-y,dx:0,dy:0};
    });
    const move=(g,x,y)=>{const nx=clamp(g.x+x,12,w-g.w-12),ny=clamp(g.y+y,12,h-g.h-12);g.dx+=nx-g.x;g.dy+=ny-g.y;g.x=nx;g.y=ny;};
    for(let pass=0;pass<80;pass++){
      let overlap=false;
      for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){
        const a=groups[i],b=groups[j];
        for(const aa of a.boxes)for(const bb of b.boxes){
        const dx=(bb.x+bb.r-aa.x-aa.r)/2+b.dx-a.dx,dy=(bb.y+bb.b-aa.y-aa.b)/2+b.dy-a.dy;
        const x=(aa.r-aa.x+bb.r-bb.x)/2+16-Math.abs(dx),y=(aa.b-aa.y+bb.b-bb.y)/2+16-Math.abs(dy);
        if(x<=.1||y<=.1)continue;overlap=true;
        const roomX=dx>0?a.x+w-b.x-b.w-24:b.x+w-a.x-a.w-24,roomY=dy>0?a.y+h-b.y-b.h-24:b.y+h-a.y-a.h-24;
        const horizontal=roomX>=x&&(roomX*y>roomY*x);
        const sx=horizontal?Math.sign(dx||1)*x/2:0,sy=horizontal?0:Math.sign(dy||1)*y/2;
        move(a,-sx,-sy);move(b,sx,sy);
        }
      }
      if(!overlap)break;
    }
    groups.forEach(g=>g.indices.forEach(i=>{spatial[i].x+=g.dx;spatial[i].y+=g.dy;}));
  }
  // At rest only visual opacity changes. Reposition labels on geometry or selection changes.
  let captionLayout=null;
  function layoutCaptions(width,height,progress,center,allPoints){
    const labels=progress>.5?datedLabels:spatialLabels;
    const yearSize=labelMetrics.get('year');
    const occupied=progress>.25&&yearSize?[1,.85,.64,.46].map(r=>({
      x:center.x-12-yearSize.w,y:center.y-height*.43*r-8-yearSize.h,w:yearSize.w,h:yearSize.h,gap:6
    })):[];
    const objects=allPoints.flatMap((point,index)=>{
      const item=items[index];
      if(progress>.8&&!Number.isFinite(item.timeYear))return [];
      const {x,y}=markExtent(item,width,progress);
      return [{x:point.x-x,y:point.y-y,w:x*2,h:y*2,id:item.id,gap:5}];
    });
    const leaders=[],captions=[];
    let readoutPlacement=null;
    const active=indexById.get(selected);
    if(active!==undefined){
      const item=items[active],point=allPoints[active],extent=markExtent(item,width,progress);
      const rect=positionReadout(figure,point,width,height,extent,[...objects,...occupied],true);
      if(rect){
        occupied.push({...rect,gap:6});
        const barriers=objects.filter(box=>box.id!==item.id);
        const leader=captionLeader(point,extent,rect,barriers)||captionLeader(point,extent,rect);
        if(leader)leaders.push(leader);
        readoutPlacement={point,extent,leader};
      }
    }
    for(const id of labels){
      const index=indexById.get(id),point=allPoints[index],size=labelMetrics.get(id);
      if(!size||id===selected)continue;
      const extent=markExtent(items[index],width,progress);
      const marks=objects.filter(box=>box.id!==id),obstacles=[...marks,...occupied];
      const family=id==='private-practice'&&progress<.5;
      const needsLeader=rect=>!ownsCaption(point,rect,marks)||distanceToBox(point,rect)>Math.max(extent.x,extent.y)+16;
      const findLeader=rect=>captionLeader(point,extent,rect,obstacles)
        ||(family?captionLeader(point,extent,rect,obstacles.filter(box=>!satelliteSeeds.has(box.id))):null);
      const allows=rect=>!leaders.some(line=>crossesBox(line,rect))&&(!needsLeader(rect)||findLeader(rect));
      const rect=labelBox(point,extent,size,width,height,obstacles,{allows,attached:true})
        ||labelBox(point,extent,size,width,height,obstacles,{allows,nearby:true});
      if(!rect)continue;
      occupied.push({...rect,gap:6});
      const leader=needsLeader(rect)?findLeader(rect):null;
      if(leader)leaders.push(leader);
      captions.push({id,index,rect,leader});
    }
    return {progress,selected,captions,readoutPlacement};
  }
  function paint(ctx,width,height,d,progress,allPoints){
    ctx.clearRect(0,0,width,height);const color=d?'rgba(181,187,203,.12)':'rgba(65,75,91,.12)';
    const spatialCenter=coords({x:50,y:54},width,height,0),center={x:spatialCenter.x*(1-progress)+width*.5*progress,y:spatialCenter.y*(1-progress)+height*.5*progress};
    ctx.strokeStyle=color;ctx.lineWidth=1;
    for(let x=width*.1;x<width;x+=width*.16){ctx.beginPath();ctx.moveTo(x,10);ctx.lineTo(x,height-10);ctx.stroke();}
    for(let y=height*.15;y<height;y+=height*.22){ctx.beginPath();ctx.moveTo(8,y);ctx.lineTo(width-8,y);ctx.stroke();}
    ctx.save();ctx.globalAlpha=progress;ctx.translate(center.x,center.y);ctx.strokeStyle=d?'rgba(129,145,233,.3)':'rgba(57,79,172,.17)';
    [1,.85,.64,.46].forEach((ratio,i)=>{ctx.beginPath();ctx.ellipse(0,0,width*.44*ratio,height*.43*ratio,0,0,TAU);ctx.stroke();const year=years[i];year.hidden=target!==1||progress!==1;year.style.opacity=Number(!year.hidden);year.style.transform=`translate(${center.x-12}px,${center.y-height*.43*ratio-8}px) translate(-100%,-100%)`;});ctx.restore();
    const selectedItem=byId.get(selected);
    for(const edge of edges){
      const level=Math.max(edge.level,items[edge.to].parent===items[edge.from].id&&items[edge.from].id!=='private-practice'?.24*(1-progress):0);
      if(level<.002)continue;
      if(progress>.5&&(!Number.isFinite(items[edge.from].timeYear)||!Number.isFinite(items[edge.to].timeYear)))continue;
      const a=allPoints[edge.from],b=allPoints[edge.to];
      ctx.strokeStyle=d?`rgba(171,182,255,${.6*level})`:`rgba(73,95,169,${.45*level})`;ctx.lineWidth=.65+.45*level;
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo((a.x+b.x)/2,(a.y+b.y)/2-12,b.x,b.y);ctx.stroke();
    }
    items.forEach((item,i)=>{
      if(item.id==='a-house'||item.id==='early-career')return; // Shared artwork lives on the native targets.
      const p=allPoints[i],major=labelsById.has(item.id);
      const r=radiusFor(item,width);
      ctx.save();ctx.globalAlpha=(major?1:.78+.22*levels[i])*(Number.isFinite(item.timeYear)?1:1-progress);
      if(item.id==='garage'){const size=mapLens?r*28/(Math.sqrt(27)/2):r*2.7/.434;ctx.drawImage(mapLens?relativistic:black,p.x-size/2,p.y-size/2,size,size);}
      else if(item.id==='running'){const size=Math.max(35,r*7);ctx.drawImage(pulse,p.x-size/2,p.y-size/2,size,size);}
      else if(item.id==='private-practice'){
        const size=width*.32;ctx.globalAlpha*=1-progress;ctx.drawImage(practice,p.x-size/2,p.y-size/2,size,size);ctx.globalAlpha=1;
        if(progress>0)sphere(ctx,p.x,p.y,Math.max(5,width*.013),['#bac7ad','#8c9f83','#4e6652','#101d16']);
      }else if(satelliteSeeds.has(item.id)&&progress<.5){
        sphere(ctx,p.x,p.y,satelliteRadius(item,width),satelliteSeeds.get(item.id).group.surface);
      }else if(item.kind==='company'){
        const material=d?['#a1a392','#454d3c','#1a2115','#0a1008']:['#a1a392','#43483d','#151a13','#090d08'];
        sphere(ctx,p.x,p.y,r,material);
      }
      else if(item.kind==='practice'){ctx.strokeStyle=selected===item.id?signal(d):ink(d);ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(p.x-4,p.y);ctx.lineTo(p.x+4,p.y);ctx.moveTo(p.x,p.y-4);ctx.lineTo(p.x,p.y+4);ctx.stroke();}
      else if(item.kind==='personal'){
        if(item.shape==='sphere')sphere(ctx,p.x,p.y,Math.max(3,r),item.id==='youtube'?['#ffb4b4','#d51b30','#64051b','#360710']:['#d4c1cb','#86435a','#43182c','#230c19']);
        else{ctx.fillStyle=personalInk;ctx.beginPath();ctx.arc(p.x,p.y,Math.max(2.5,r*.65),0,TAU);ctx.fill();}
      }
      else {ctx.strokeStyle=ink(d);ctx.lineWidth=1;ctx.beginPath();ctx.arc(p.x,p.y,projectRadius(r),0,TAU);ctx.stroke();ctx.fillStyle=ink(d);ctx.beginPath();ctx.arc(p.x,p.y,1.3,0,TAU);ctx.fill();}
      ctx.restore();
    });
    if(captionLayout?.progress!==progress||captionLayout.selected!==selected
      ||(selected&&sceneNotes.get(figure).dirty)){
      captionLayout=layoutCaptions(width,height,progress,center,allPoints);
    }
    labelsById.forEach(label=>{surface(label).visible=false;label.style.opacity=0;});
    const {captions,readoutPlacement}=captionLayout;
    const visibleParent = pinned ? byId.get(selected)?.parent : null;
    for(const {id,index,rect,leader} of captions){
      const opacity=id===visibleParent ? 1 : 1-levels[index];
      placeSurface(labelsById.get(id),rect,opacity);
      ctx.globalAlpha=.64*opacity;
      paintLeader(ctx,leader,labelInk);
    }
    if(readoutPlacement){
      const {point,extent,leader}=readoutPlacement;
      ctx.globalAlpha=.85;
      paintLeader(ctx,leader,signal(d));
      const radius=Math.max(extent.x,extent.y);
      if(radius<=14){
        ctx.strokeStyle=signal(d);
        ctx.lineWidth=.9;
        ctx.beginPath();
        ctx.arc(point.x,point.y,radius+2,0,TAU);
        ctx.stroke();
      }
    }
    ctx.globalAlpha=progress;ctx.strokeStyle=signal(d);ctx.lineWidth=.8;ctx.beginPath();ctx.arc(center.x,center.y,9,0,TAU);ctx.moveTo(center.x-17,center.y);ctx.lineTo(center.x+17,center.y);ctx.moveTo(center.x,center.y-17);ctx.lineTo(center.x,center.y+17);ctx.stroke();ctx.globalAlpha=1;
  }
  function draw(dt){
    if(!c)return;
    elapsed+=dt;if(Math.abs(t-target)<.0005)t=target;else if(dt)t+=(target-t)*(1-Math.exp(-dt*8));
    if(mapLens)mapLens.draw(elapsed,dark);else paintBlack(elapsed,dark);paintPulse(elapsed,dark);
    items.forEach((item,i)=>{const p=coords(item,w,h,t);positions[i]=p;buttons[i].style.transform=`translate(${p.x.toFixed(2)}px,${p.y.toFixed(2)}px)`;buttons[i].inert=t>.8&&!Number.isFinite(item.timeYear);});
    const selectedItem=byId.get(selected),ease=(value,on)=>!motion?Number(Boolean(on)):value+(Number(Boolean(on))-value)*(1-Math.exp(-dt*(on?6:4.5)));
    items.forEach((item,i)=>{levels[i]=ease(levels[i],selected===item.id||item.parent===selected||selectedItem?.parent===item.id||item.relatedTo?.includes(selected));});
    edges.forEach(edge=>{edge.level=ease(edge.level,items[edge.from].id===selected||items[edge.to].id===selected);});
    paint(c,w,h,dark,t,positions);syncSceneSurfaces(host);
  }
  function resize(){
    if(host.clientWidth<1||host.clientHeight<1)return;
    w=host.clientWidth;h=host.clientHeight;captionLayout=null;
    const aHouse=byId.get('a-house'),earlyCareer=byId.get('early-career');
    nova.style.setProperty('--scene-supernova-size',2*markExtent(aHouse,w,0).x+'px');
    cluster.style.setProperty('--scene-cluster-size',4*markExtent(earlyCareer,w,0).x+'px');
    syncSceneSurfaces(host);
    labelsById.forEach((label,id)=>labelMetrics.set(id,{w:label.offsetWidth,h:label.offsetHeight}));
    arrange();
    years[0].hidden=false;
    labelMetrics.set('year',{w:years[0].offsetWidth,h:years[0].offsetHeight});
    c=contextFor(field,w,h);
    draw(0);
  }
  return {draw,resize,setMode,theme(){readSceneInk();practicePlane.tracks(dark);practicePlane.paint();draw(0);},motion(){if(!motion){t=target;draw(0);}}};
}

// On reload the figure may not have intersected the reader yet.
export function restoreStoryPoint(source,point,layout){
  const figure=storyRoot.querySelector('[data-scene="'+CSS.escape(source)+'"]');
  if(figure){
    const {scene}=mount(figure);
    if(source==='time' && layout)scene.setMode(layout,true);
    figure.querySelector('button[data-point="'+CSS.escape(point)+'"]')?.focus({preventScroll:true});
  }else storyRoot.querySelector('[data-mass-project]')?.focus({preventScroll:true});
}

function mount(figure){
  let entry=controllers.get(figure.dataset.scene);if(entry)return entry;
  const id=figure.dataset.scene;
  const scene=id==='practice'?makePractice(figure):id==='garage'?makeGarage(figure):makeMap(figure);
  entry={id,figure,scene,visible:false};controllers.set(id,entry);scene.resize();
  let pending=0;const resizeObserver=new ResizeObserver(()=>{if(pending)return;pending=requestAnimationFrame(()=>{pending=0;if(!transitioning())scene.resize();});});resizeObserver.observe(figure.querySelector('.scene'));if(id==='garage')resizeObserver.observe(figure.querySelector('.gravity-spread'));
  return entry;
}
for (const example of storyRoot.querySelectorAll('button[data-story-relation]')) {
  example.addEventListener('click', event => {
    const figure = example.closest('[data-scene]');
    const id = example.dataset.storyRelation;
    mount(figure);
    const target = figure.querySelector(`.scene-target[data-point="${CSS.escape(id)}"]`);
    target.click();
    if (!mapInspector.classList.contains('is-open')) selectMapItem(id);
    if (target.getBoundingClientRect().bottom > storyRoot.getBoundingClientRect().bottom) {
      example.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    if (event.detail === 0) target.focus({ preventScroll: true });
  });
  example.hidden = false;
}

let raf=0,last=0;
function tick(now){
  raf=0;if(!motion||document.hidden||transitioning())return;
  const dt=last?Math.min((now-last)/1000,.065):0;
  if(dt<1/30-.001 && dt!==0){raf=requestAnimationFrame(tick);return;}
  last=now;
  for(const entry of controllers.values())if(entry.visible){entry.scene.draw(dt);entry.figure.dataset.frames=String((Number(entry.figure.dataset.frames)||0)+1);}
  if([...controllers.values()].some(e=>e.visible))raf=requestAnimationFrame(tick);
}
function wake(){if(!raf&&motion&&!document.hidden){last=0;raf=requestAnimationFrame(tick);}}
function stop(){if(raf)cancelAnimationFrame(raf);raf=0;last=0;}
function setMotion(value){motion=value&&!sharedMotion.matches;root.dataset.motion=String(motion);for(const {scene} of controllers.values())scene.motion?.();if(motion)wake();else stop();}
setMotion(motion);
const visibleFigures=new Set();
const observer=new IntersectionObserver(entries=>{for(const item of entries){if(item.isIntersecting)visibleFigures.add(item.target);else visibleFigures.delete(item.target);if(transitioning())continue;if(item.isIntersecting){const entry=mount(item.target);entry.visible=true;}else{const entry=controllers.get(item.target.dataset.scene);if(entry)entry.visible=false;}}if(!transitioning())wake();},{threshold:.06});
storyRoot.querySelectorAll('[data-scene]').forEach(figure=>observer.observe(figure));
let moving=transitioning();
new MutationObserver(()=>{const next=transitioning();if(next===moving)return;moving=next;if(moving){stop();return;}for(const figure of visibleFigures)mount(figure);controllers.forEach(entry=>{entry.visible=visibleFigures.has(entry.figure);if(entry.visible)entry.scene.resize();});wake();}).observe(document.body,{attributes:true,attributeFilter:['class']});
document.addEventListener('visibilitychange',()=>document.hidden?stop():wake());
window.addEventListener('pagehide',stop);window.addEventListener('pageshow',()=>{controllers.forEach(({scene})=>scene.resize());wake();});
systemMotion.addEventListener('change',()=>setMotion(!systemMotion.matches && stored('anton-signal-reduced-motion')!=='1'));
sharedMotion.addEventListener('change',()=>setMotion(!sharedMotion.matches));
function changeTheme(value){dark=value;root.dataset.theme=dark?'dark':'light';controllers.forEach(({scene})=>scene.theme?.());}
changeTheme(dark);
systemTheme.addEventListener('change',()=>{if(!stored('anton-signal-theme'))changeTheme(systemTheme.matches);});
document.fonts.ready.then(()=>controllers.forEach(({scene})=>scene.resize()));

// Theme follows the map preference; this page has no independent theme control.
window.addEventListener('storage',e=>{if(e.key==='anton-signal-theme')changeTheme(stored(e.key)==='dark'||(!stored(e.key)&&systemTheme.matches));if(e.key==='anton-signal-reduced-motion')setMotion(!systemMotion.matches&&stored(e.key)!=='1');});
new MutationObserver(()=>{const next=root.dataset.theme==='dark';if(next!==dark)changeTheme(next);}).observe(root,{attributes:true,attributeFilter:['data-theme']});

// Geometry follows real scroll/resize events even when scene animation is paused.
// The lens reads these viewport rects in its bubble scroll listener.
storyRoot.addEventListener('scroll',()=>syncSceneSurfaces(),{capture:true,passive:true});
window.addEventListener('resize',()=>syncSceneSurfaces(),{passive:true});
window.visualViewport?.addEventListener('resize',()=>syncSceneSurfaces(),{passive:true});
window.visualViewport?.addEventListener('scroll',()=>syncSceneSurfaces(),{passive:true});
new MutationObserver(()=>syncSceneSurfaces()).observe(document.body,{attributes:true,attributeFilter:['class']});
new MutationObserver(()=>syncSceneSurfaces()).observe(storyRoot,{attributes:true,attributeFilter:['inert']});
