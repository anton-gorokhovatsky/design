import {selectMapItem,mapButtons} from './map-engine.js';
import {getTabStops} from './preferences.js';
import {pane,watchReading} from './pane-viewport.js';

const map=document.getElementById('map-pane'),story=document.getElementById('story-pane');
const bridge=document.getElementById('story-bridge');
const compact=matchMedia('(max-width:999px)'),reduce=matchMedia('(prefers-reduced-motion:reduce)');
const menu=map.querySelector('[data-constellation-nav]');
let focusPlane,restoreStoryPoint;
let opened=false,opener=null,readingPosition=0,loaded=false,loading,contentLoading,contentReady=false,activeTransition,showRevision=0;
let readingAnchor=null,readingWidth=0,readingFrame=0,readingMetrics=[],pendingTop;
function anchorAt(scroll){
  const top=scroll+24,metric=readingMetrics.find(m=>m.top+m.height>top+1);
  if(metric)readingAnchor={element:metric.element,fraction:Math.max(0,(top-metric.top)/metric.height),gap:Math.max(0,metric.top-top)};
}
function rememberReading(){
  if(!opened||!loaded||document.body.classList.contains('story-is-moving'))return;
  const origin=story.getBoundingClientRect().top-story.scrollTop;
  readingMetrics=[...story.querySelectorAll('h1,h2,p,.scene,figcaption,.footer')].map(element=>{const rect=element.getBoundingClientRect();return {element,top:rect.top-origin,height:rect.height};});
  anchorAt(story.scrollTop);
  readingWidth=story.clientWidth;readingPosition=story.scrollTop;
}
function restoreReading(){
  if(!opened||!loaded||document.body.classList.contains('story-is-moving'))return;
  if(readingAnchor&&readingWidth!==story.clientWidth){
    if(story.scrollTop!==readingPosition)anchorAt(story.scrollTop);
    const {element,fraction,gap}=readingAnchor,rect=element.getBoundingClientRect();
    story.scrollTop+=rect.top+rect.height*fraction-story.getBoundingClientRect().top-24-gap;
  }
  rememberReading();
}
story.addEventListener('scroll',()=>{if(story.clientWidth===readingWidth)rememberReading();},{passive:true});
// Keep the explanation and the timeline in the state that produced this page
// height. The point used for a one-off return from a card stays independent.
function saveStory(){
  if(pendingTop!=null||!opened||!loaded||!new URLSearchParams(location.search).has('story'))return;
  const {scrollTop}=story,more=story.querySelector('.mass-method').open;
  const layout=story.querySelector('[data-layout]:checked')?.value;
  const saved=history.state?.storyPosition;
  if(saved?.scrollTop===scrollTop&&saved.more===more&&saved.layout===layout)return;
  history.replaceState({...history.state,storyPosition:{scrollTop,more,layout}},'');
}
watchReading(story,saveStory);
// The last illustration can finish sizing after WebKit clamps the scroll offset.
const articleSize=new ResizeObserver(()=>{
  if(pendingTop==null)return;
  story.scrollTop=pendingTop;
  if(story.scrollTop>=pendingTop-1)pendingTop=null;
});
for(const type of ['wheel','touchstart','pointerdown','keydown'])
  story.addEventListener(type,()=>{pendingTop=null;},{passive:true});
story.addEventListener('toggle',event=>{if(event.target.matches('.mass-method'))saveStory();},true);
story.addEventListener('change',event=>{if(event.target.matches('[data-layout]'))saveStory();});
new ResizeObserver(()=>{if(readingFrame)return;readingFrame=requestAnimationFrame(()=>{readingFrame=0;restoreReading();});}).observe(story);
function sync(){
  const menuAbove=opened&&compact.matches&&menu.classList.contains('is-open');
  map.inert=false;story.inert=!opened||menuAbove;bridge.inert=!opened||menuAbove;
  document.body.classList.toggle('story-menu-open',menuAbove);
  if(menuAbove){
    menu.setAttribute('popover','manual');
    if(!menu.matches(':popover-open'))menu.showPopover();
  }else if(menu.hasAttribute('popover')){
    if(menu.matches(':popover-open'))menu.hidePopover();
    menu.removeAttribute('popover');
  }
  for(const entry of document.querySelectorAll('.map-about-trigger,[data-map-story],.map-story-link')){
    entry.setAttribute('aria-expanded',String(opened));entry.setAttribute('aria-controls','story-pane');
  }
  window.dispatchEvent(new Event('map-story-change'));
  const inspector=map.querySelector('.map-inspector.is-case-view');
  inspector?.setAttribute('aria-modal',String(!(opened&&!compact.matches)));
}
function storyFromAddress(){
  const url=new URL(location.href);
  const panel=document.getElementById('panel-'+url.hash.slice(1));
  if(compact.matches && url.searchParams.has('story')
    && (panel?.hasAttribute('data-panel-section') || mapButtons.has(url.searchParams.get('point')))){
    url.searchParams.delete('story');
    history.replaceState(history.state,'',url);
  }
  return url.searchParams.has('story');
}
function renderStory(html){
  story.innerHTML='<div class="story-actions"><button type="button" class="ui-close" data-close-story data-material-surface="story-close" data-material-active="always" aria-label="Закрыть рассказ и вернуться к карте"><svg class="ui-close__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 7 17 17M17 7 7 17"/></svg></button></div>'+html;
}
let storyStyle, failedModule=false, entryChapter;
function loadStoryStyle(){
  if(storyStyle)return storyStyle;
  const link=document.createElement('link');
  link.rel='stylesheet';
  link.href=import.meta.resolve('../assets/map-story/story.css');
  link.dataset.storyStyle='';
  storyStyle=new Promise((resolve,reject)=>{
    link.onload=resolve;
    link.onerror=()=>{
      link.remove();
      storyStyle=null;
      reject(new Error('story-stylesheet'));
    };
    document.head.append(link);
  });
  return storyStyle;
}
async function fetchStoryHtml(){
  const response=await fetch(import.meta.resolve('../assets/map-story/content.html'));
  if(!response.ok)throw new Error('story-content-'+response.status);
  return response.text();
}
function moduleFailed(error){
  // A failed import, including one of its dependencies, can remain in the document's module map.
  failedModule=true;
  throw error;
}
async function prepareStory(){
  if(contentReady)return;
  if(contentLoading)return contentLoading;
  renderStory('<div class="page"><p class="story-loading" role="status">Открываю рассказ…</p></div>');
  contentLoading=(async()=>{
    const [html,focus]=await Promise.all([
      fetchStoryHtml(),import('../assets/map-story/focus.js').catch(moduleFailed),loadStoryStyle(),
    ]);
    focusPlane=focus.focusPlane;
    const notice=story.querySelector('.story-loading');
    renderStory(html);
    // WebKit can keep snapping to a late fragment target on every reflow.
    // Resolve chapter links here once, before the first layout of the article.
    entryChapter=location.hash&&story.querySelector('.chapter[id="'+CSS.escape(location.hash.slice(1))+'"]');
    if(entryChapter)entryChapter.id='chapter-'+entryChapter.id;
    if(history.state?.storyPosition)story.querySelector('.page').prepend(notice);
    contentReady=true;
  })();
  try{await contentLoading;}finally{contentLoading=null;}
}
async function loadStory(transition,content){
  if(loaded)return;
  if(loading)return loading;
  loading=(async()=>{
    await content;
    await transition;
    ({restoreStoryPoint}=await import('../assets/map-story/story.js').catch(moduleFailed));
    const notice=story.querySelector('.story-loading');
    if(notice){
      await document.fonts.ready;
      await new Promise(requestAnimationFrame);
      notice.remove();
    }
    loaded=true;
    articleSize.observe(story.querySelector('.page'));
    story.dataset.ready='true';
  })();
  try{await loading;}catch(error){
    contentReady=false;
    renderStory('<div class="page"><p role="alert">Рассказ не загрузился. Можно попробовать ещё раз.</p><button type="button" class="text-link" data-story-retry>Повторить</button></div>');
    throw error;
  }finally{loading=null;}
}
function snapshotUnfold(apply){
  const previousBounds=story.getBoundingClientRect();
  document.body.classList.add('story-is-moving','story-uses-snapshot');
  const view=document.startViewTransition(()=>{apply();pane.refresh();});
  let svg,surface,frame=0,cancelled=false;
  const cleanup=()=>{cancelled=true;cancelAnimationFrame(frame);surface?.clear();svg?.remove();if(activeTransition===controller)document.body.classList.remove('story-is-moving','story-uses-snapshot');};
  const controller={skipTransition(){view.skipTransition();cleanup();}};activeTransition=controller;
  void view.ready.then(()=>{
    if(cancelled)return;
    svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('width','0');svg.setAttribute('height','0');svg.setAttribute('aria-hidden','true');svg.style.position='absolute';document.body.append(svg);
    // The browser's viewport-sized image avoids repainting the live map each frame.
    surface=focusPlane(svg,story,{bounds:opened?story.getBoundingClientRect():previousBounds,portrait:compact.matches,attach:false});
    const start=performance.now(),opening=opened;
    const paint=()=>{const t=Math.min(1,(performance.now()-start)/420);surface.paint(Math.pow(opening?1-t:t,1.3));if(t<1)frame=requestAnimationFrame(paint);};paint();
  }).catch(()=>{});
  return view.finished.catch(()=>{}).then(cleanup);
}
function unfold(apply,value){
  const shell=document.getElementById('split-shell');
  // Keep line breaks stable while the window reveals the reading surface.
  const wasOpen=document.body.classList.contains('has-story-pane');
  document.body.classList.add('has-story-pane');
  const width=story.clientWidth,readingBounds=story.getBoundingClientRect();
  document.body.classList.toggle('has-story-pane',wasOpen);
  story.style.setProperty('--story-reading-width',width+'px');
  story.style.setProperty('--story-reading-unit',width/100+'px');
  story.style.setProperty('--story-reading-height',readingBounds.height+'px');story.style.setProperty('--story-reading-pane-width',readingBounds.width+'px');
  shell.getBoundingClientRect();
  document.body.classList.add('story-is-moving');
  document.body.classList.toggle('story-is-closing',!value);
  apply();
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('width','0');svg.setAttribute('height','0');svg.setAttribute('aria-hidden','true');svg.style.position='absolute';document.body.append(svg);
  const surface=focusPlane(svg,story,{bounds:readingBounds,portrait:compact.matches});
  const timing={duration:420,easing:getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim(),fill:'both'};
  const clock=story.animate([{opacity:value?0:1},{opacity:value?1:0}],timing);
  const animations=[clock,...shell.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity)];
  let frame=0;
  const paint=()=>{const t=Math.min(1,Math.max(0,Number(clock.currentTime||0)/timing.duration));surface.paint(Math.pow(value?1-t:t,1.3));frame=requestAnimationFrame(paint);};
  paint();
  const cleanup=()=>{cancelAnimationFrame(frame);animations.forEach(a=>a.cancel());surface.clear();svg.remove();story.style.removeProperty('--story-reading-width');story.style.removeProperty('--story-reading-unit');story.style.removeProperty('--story-reading-height');story.style.removeProperty('--story-reading-pane-width');document.body.classList.remove('story-is-moving','story-is-closing');};
  activeTransition={skipTransition:cleanup};
  return Promise.all(animations.map(a=>a.finished.catch(()=>{}))).then(()=>{if(svg.isConnected)cleanup();});
}
async function show(value,{write=true,focus=true,animate=false,returnUrl=null}={}){
  const revision=++showRevision;
  const saved=value&&!write&&history.state?.storyPosition;
  if(write&&!value)saveStory();
  pendingTop=null;
  if(!value&&opened){rememberReading();readingPosition=story.scrollTop;}
  const changed=opened!==value;opened=value;
  const moving=changed&&animate&&!reduce.matches&&document.documentElement.dataset.reduceMotion!=='true';
  activeTransition?.skipTransition();
  const content=value?prepareStory():Promise.resolve();void content.catch(()=>{});
  const apply=()=>{if(revision!==showRevision)return;document.body.classList.toggle('has-story-pane',value);sync();};
  // A returning split view needs its real column width before the panel or
  // card on the left restores a position. The story can still be loading.
  const splitReturn=value&&!write&&!compact.matches&&(history.state?.panelPosition||history.state?.casePosition);
  if(!splitReturn)await content.catch(()=>{});
  if(revision!==showRevision)return;
  let transition;
  if(moving&&contentReady)transition=!compact.matches&&typeof document.startViewTransition==='function'?snapshotUnfold(apply):unfold(apply,value);
  else{apply();if(splitReturn){pane.syncState();pane.refresh();}transition=Promise.resolve();}
  if(write&&changed){
    const url=new URL(returnUrl||location.href);
    if(value)url.searchParams.set('story','1');else url.searchParams.delete('story');
    const state=returnUrl?{...history.state,point:null,route:null,step:null}:history.state;
    history.pushState({...state,cardEntry:null},'',url);
    window.dispatchEvent(new Event('portfolio-url-change'));
  }
  if(value){
    document.querySelector('[data-constellation-nav-toggle][aria-expanded="true"]')?.click();
    window.dispatchEvent(new CustomEvent('reading-surface-change'));
    try{await loadStory(transition,content);}catch{if(opened&&focus)story.focus({preventScroll:true});return;}
    if(!opened||revision!==showRevision)return;
    if(saved){
      story.querySelector('.mass-method').open=saved.more;
      if(saved.layout&&saved.layout!==story.querySelector('[data-layout]:checked')?.value)
        restoreStoryPoint('time','',saved.layout);
    }
    story.scrollTop=saved?saved.scrollTop:readingPosition;
    if(saved&&saved.scrollTop>story.scrollTop+1)pendingTop=saved.scrollTop;
    if(!saved&&!readingPosition&&location.hash){
      const chapter=entryChapter||story.querySelector('[id="'+CSS.escape(location.hash.slice(1))+'"]');
      chapter?.scrollIntoView({block:'start'});
    }
    await transition;
    if(opened&&revision===showRevision){restoreReading();if(focus)(readingPosition?story:story.querySelector('h1')).focus({preventScroll:true});}
  }else if(focus&&changed){
    await transition;if(opened||revision!==showRevision)return;pane.refresh();
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(opened||revision!==showRevision)return;
      const inspector=map.querySelector('.map-inspector.is-open');
      const menuToggle=map.querySelector('[data-constellation-nav-toggle]');
      const entry=compact.matches?menuToggle:map.querySelector('.map-about-trigger');
      const origin=opener?.closest('[data-constellation-nav]')?menuToggle:opener;
      const target=returnUrl?map.querySelector('#map')
        :document.querySelector('[data-content-panel].is-open [data-close-panel]')
          ||inspector?.querySelector('[data-close-inspector]')
          ||(origin?.getClientRects().length&&!origin.closest('[inert]')&&getComputedStyle(origin).visibility!=='hidden'?origin:entry);
      target?.focus({preventScroll:true});
    }));
  }
}
document.addEventListener('click',event=>{
  const entry=event.target.closest('.map-about-trigger,[data-map-story],.map-story-link');
  if(entry&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){
    event.preventDefault();event.stopImmediatePropagation();opener=entry;
    if(opened&&loaded&&!document.body.classList.contains('story-is-moving')){
      document.querySelector('[data-constellation-nav-toggle][aria-expanded="true"]')?.click();
      sync();story.focus({preventScroll:true});
    }else void show(true,{animate:event.detail>0});
    return;
  }
  if(event.target.closest('[data-close-story]')){event.preventDefault();void show(false,{animate:event.detail>0});return;}
  if(opened&&compact.matches&&map.contains(event.target)
    &&!event.target.closest('[data-open-settings]')
    &&event.target.closest('[data-nav-view]:not([data-nav-view="map"]),[data-nav-utility]')){
    void show(false,{write:!event.target.closest('[data-nav-view]'),focus:false,animate:event.detail>0});
    return;
  }
  if(!story.contains(event.target))return;
  if(event.target.closest('[data-story-retry]')){
    if(failedModule){
      history.replaceState({...history.state,retryMapStory:true},'');
      location.reload();
    }else void show(true,{write:false});
    return;
  }
  if(event.target.closest('[data-close-story],a[href="/?scene=map"]')){event.preventDefault();void show(false,{animate:event.detail>0});return;}
  const link=event.target.closest('a');if(!link||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  const url=new URL(link.href),point=url.searchParams.get('point');
  if(point&&url.origin===location.origin){
    event.preventDefault();
    saveStory();
    const layout=story.querySelector('[data-layout]:checked')?.value;
    history.replaceState({...history.state,storyTop:story.scrollTop,storySource:link.closest('[data-scene]')?.dataset.scene,storyPoint:point,layout},'');
    if(compact.matches)void show(false,{write:false,focus:false});
    selectMapItem(point,{reveal:true,updateHistory:true});
    if(compact.matches){
      const next=new URL(location.href);
      next.searchParams.delete('story');
      history.replaceState(history.state,'',next);
    }
    mapButtons.get(point)?.focus({preventScroll:true});
  }
},true);
bridge.addEventListener('keydown',event=>{if(opened&&event.key==='Escape'){event.preventDefault();void show(false);}});
story.addEventListener('keydown',event=>{if(opened&&event.key==='Escape'&&!event.defaultPrevented){event.stopPropagation();if(event.target.closest('.scene-target,.scene-readout'))return;event.preventDefault();void show(false);}});
window.addEventListener('map-story-map-return',event=>{
  opener=event.detail.trigger;
  void show(false,{animate:event.detail.animate,returnUrl:event.detail.returnUrl});
});
window.addEventListener('portfolio-url-change',()=>{
  if(opened&&!storyFromAddress())void show(false,{write:false,focus:false});
});
window.addEventListener('popstate',async()=>{
  const visible=storyFromAddress();
  const {storyTop,storyPoint,storySource,layout,...state}=history.state||{};
  if(!visible||!storyPoint||new URL(location.href).searchParams.has('point'))return show(visible,{write:false});
  // This position belongs to the link we followed. A later exit from the
  // reader must use the current paragraph, even if the URL has not changed.
  history.replaceState(state,'');
  readingPosition=storyTop;
  await show(true,{write:false});
  if(opened)restoreStoryPoint?.(storySource,storyPoint,layout);
});
compact.addEventListener('change',()=>{
  activeTransition?.skipTransition();document.body.classList.remove('story-is-moving','story-is-closing','story-uses-snapshot');
  const next=storyFromAddress();
  if(opened!==next)void show(next,{write:false,focus:false});else sync();
});
new MutationObserver(sync).observe(map.querySelector('.map-inspector'),{attributes:true,attributeFilter:['class']});
new MutationObserver(sync).observe(menu,{attributes:true,attributeFilter:['class']});
document.addEventListener('keydown',event=>{
  if(opened&&event.key==='Escape'&&!event.defaultPrevented&&(document.activeElement===opener||document.activeElement===document.body)){event.preventDefault();void show(false);return;}
  if(!opened||event.key!=='Tab'||event.defaultPrevented)return;
  const stops=getTabStops(document.body),index=stops.indexOf(document.activeElement);if(index<0)return;
  const next=stops[index+(event.shiftKey?-1:1)];
  if(next&&bridge.contains(next)){event.preventDefault();next.focus({preventScroll:true});}
},true);
const retryOpening=history.state?.retryMapStory===true;
if(retryOpening){
  const {retryMapStory,...state}=history.state;
  history.replaceState(state,'');
}
const resumeStory=history.state?.storyPosition&&!document.body.matches('.has-content-panel,.has-settings-panel')
  &&!map.querySelector('.map-inspector.is-open');
void show(retryOpening||storyFromAddress(),{write:false,focus:retryOpening||resumeStory});


// Keep the shared glass in its top layer without moving
// the button out of the reader's DOM, focus order or close event delegation.
let storyCloseFrame=0,observedStoryClose;
const storyCloseResize=new ResizeObserver(scheduleStoryClose);
function scheduleStoryClose(){
 if(!storyCloseFrame)storyCloseFrame=requestAnimationFrame(syncStoryClose);
}
function syncStoryClose(){
 cancelAnimationFrame(storyCloseFrame);storyCloseFrame=0;
 const close=story.querySelector('.story-actions>[data-close-story]');
 if(!close||typeof close.showPopover!=='function')return;
 if(close!==observedStoryClose){
  storyCloseResize.disconnect();
  storyCloseResize.observe(close);storyCloseResize.observe(close.parentElement);
  observedStoryClose=close;
 }
 const floating=document.body.classList.contains('has-story-pane')&&!story.inert
  &&!document.body.matches('.story-is-moving,.story-menu-open,.has-settings-panel');
 if(!floating){
  if(close.matches(':popover-open'))close.hidePopover();
  if(close.hasAttribute('popover'))close.removeAttribute('popover');
  for(const key of ['left','top'])if(close.style[key])close.style.removeProperty(key);
  return;
 }
 const anchor=close.parentElement.getBoundingClientRect(),width=close.getBoundingClientRect().width;
 for(const [key,value] of [['top',anchor.top+'px'],['left',anchor.right-width+'px']]){
  if(close.style[key]!==value)close.style[key]=value;
 }
 if(!close.matches(':popover-open')){close.setAttribute('popover','manual');close.showPopover();}
}
new MutationObserver(syncStoryClose).observe(document.body,{attributes:true,attributeFilter:['class']});
new MutationObserver(scheduleStoryClose).observe(story,{attributes:true,attributeFilter:['inert','style'],childList:true});
window.addEventListener('resize',scheduleStoryClose);
window.visualViewport?.addEventListener('resize',scheduleStoryClose);
window.visualViewport?.addEventListener('scroll',scheduleStoryClose);
story.addEventListener('scroll',scheduleStoryClose,{passive:true});
scheduleStoryClose();

// Story keyboard reveal — native focus stays inside the sharp reading area.
import { getScrollEdgeInsets } from './scroll-edges.js';
// Reveal native keyboard focus only within the story's reading viewport.
const storyKeyboardReader = document.getElementById('story-pane');
let storyKeyboardFrame = 0, storyKeyboardTab = false;
function cancelStoryKeyboardReveal() {
  cancelAnimationFrame(storyKeyboardFrame);
  storyKeyboardFrame = 0;
}
function revealStoryKeyboardFocus() {
  storyKeyboardFrame = 0;
  const target = document.activeElement;
  if (!document.body.classList.contains('has-story-pane') || storyKeyboardReader.inert
    || document.documentElement.dataset.focusModality !== 'keyboard'
    || !(target instanceof HTMLElement) || target === storyKeyboardReader
    || !storyKeyboardReader.contains(target) || !target.matches(':focus-visible')
    || target.closest('[popover]')) return;
  let indicator = target, style = getComputedStyle(target);
  if (style.outlineStyle === 'none' && target.matches('.scene-modes input')) {
    indicator = target.closest('label'); style = getComputedStyle(indicator);
  }
  const ring = parseFloat(style.outlineWidth) + Math.max(0, parseFloat(style.outlineOffset));
  keepVisible(indicator, ring);
}
function keepVisible(indicator, ring) {
  const readerStyle = getComputedStyle(storyKeyboardReader);
  const masked = (readerStyle.maskImage || readerStyle.webkitMaskImage || 'none') !== 'none';
  const depth = masked ? parseFloat(readerStyle.getPropertyValue('--scroll-edge-depth')) || 0 : 0;
  const closeButton = storyKeyboardReader.querySelector('[data-close-story]');
  const close = closeButton !== indicator && closeButton?.getBoundingClientRect();
  // A reveal may create the upper edge; resolve that new bound once more.
  for (let pass = 0; pass < 2; pass++) {
    const insets = getScrollEdgeInsets(storyKeyboardReader.clientHeight, storyKeyboardReader.scrollHeight, storyKeyboardReader.scrollTop, depth);
    const rect = indicator.getBoundingClientRect(), port = storyKeyboardReader.getBoundingClientRect();
    const underClose = close && rect.right + ring > close.left;
    const top = Math.max(port.top + insets.top, underClose ? close.bottom : port.top), bottom = port.bottom - insets.bottom;
    if (rect.height + ring * 2 > bottom - top) return;
    const shift = rect.top - ring < top ? rect.top - ring - top : Math.max(0, rect.bottom + ring - bottom);
    if (!shift) return;
    storyKeyboardReader.scrollTo({ top: storyKeyboardReader.scrollTop + (shift > 0 ? Math.ceil(shift) : Math.floor(shift)), behavior: 'instant' });
  }
}
document.addEventListener('keydown', event => {
  storyKeyboardTab = event.key === 'Tab';
  if (!storyKeyboardTab) cancelStoryKeyboardReveal();
}, true);
document.addEventListener('keyup', event => { if (event.key === 'Tab') storyKeyboardTab = false; }, true);
storyKeyboardReader.addEventListener('focusin', () => {
  cancelStoryKeyboardReveal();
  if (storyKeyboardTab) storyKeyboardFrame = requestAnimationFrame(revealStoryKeyboardFocus);
});
for (const event of ['pointerdown', 'touchstart', 'wheel']) {
  storyKeyboardReader.addEventListener(event, () => {
    storyKeyboardTab = false;
    cancelStoryKeyboardReveal();
  }, { passive: true });
}
// End story keyboard reveal.

// The caption can extend beyond the edge even if the point itself fits.
function showReadout(event) {
  const button = event.target.closest('.scene-target[data-point]');
  if (!button) return;
  // The label is a popover. Its position can still belong to the previous
  // frame, so measure the point itself and leave room for the label.
  if (!story.inert) keepVisible(button, 2 * parseFloat(getComputedStyle(story).fontSize));
}
story.addEventListener('click', showReadout);
story.addEventListener('focusin', showReadout);
