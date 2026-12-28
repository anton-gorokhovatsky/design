import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
import {mkdirSync} from 'node:fs';
import {chromium,webkit} from 'playwright';
const require=createRequire(import.meta.url);
const {startStaticServer,readMaterialAuditExpression,declineAnalyticsNotice}=require('./browser-contracts.cjs');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const engine=process.argv[2]||'chromium';
const {origin,server}=await startStaticServer({projectRoot:root});
// Keep the established macOS window path for real input and scene painting.
const browser=await({chromium,webkit}[engine]).launch(engine==='webkit'&&process.platform==='darwin'?{headless:false}:{});
async function checkMassExample(page){
 const figure=page.locator('[data-mass-example]');
 await figure.scrollIntoViewIfNeeded();
 const expected=await page.evaluate(async()=>{
  const {audienceMassWeights,audienceSizeScales,audiencePeriod}=await import('/js/practice-audience.js');
  const {mapItems}=await import('/js/map-data.js');
  const item=mapItems.find(item=>item.id==='ks-fish');
  return {mass:audienceMassWeights['ks-fish'],size:audienceSizeScales['ks-fish'],period:audiencePeriod,label:item.mapLabel||item.label};
 });
 const shape=()=>figure.evaluate(e=>{
  const reference=e.querySelector('.mass-reference').getBoundingClientRect(),project=e.querySelector('.mass-sphere').getBoundingClientRect();
  const captions=[...e.querySelectorAll('.mass-caption')].map(caption=>caption.getBoundingClientRect());
  return {reference:reference.width,project:project.width,referenceY:reference.y+reference.height/2,projectY:project.y+project.height/2,referenceLeft:reference.x,projectLeft:project.x,captionOffsets:[reference.x-captions[0].x,project.x-captions[1].x],stacked:getComputedStyle(e.querySelector('.mass-comparison')).gridTemplateColumns.split(' ').length===1,overflow:e.scrollWidth>e.clientWidth+1};
 });
 assert.equal(await figure.locator('input[type=radio]').count(),0,'The complete comparison needs no step selection');
 assert.equal(await figure.locator('.orbit-moon').count(),2,'Reference and named project are available simultaneously');
 assert.ok(await figure.locator('[data-mass-explanation]').isVisible(),'The conclusion is visible before any interaction');
 await page.waitForFunction(()=>document.querySelector('[data-mass-example] .mass-sphere').getAnimations().every(a=>a.playState==='finished'));
 const comparison=await shape();
 assert.ok(comparison.reference>0&&comparison.project>0&&!comparison.overflow,'Both satellite sizes remain visible within the reading column');
 assert.ok(Math.abs(comparison.project/comparison.reference-expected.size)<.015,'The visible diameter uses the same median normalization as the map');
 assert.ok(Math.abs((comparison.project/comparison.reference)**2-expected.mass/(1+Math.LN2))<.04,'Visible area, not volume, follows mass relative to the same reference');
 assert.ok(Math.abs(comparison.stacked?comparison.projectLeft-comparison.referenceLeft:comparison.projectY-comparison.referenceY)<1,'Both satellites share an aligned comparison axis');
 assert.ok(comparison.captionOffsets.every(offset=>Math.abs(offset)<1),'Each visible sphere starts on the same left edge as its caption');
 const materials=await figure.locator('.orbit-moon').evaluateAll(es=>es.map(e=>getComputedStyle(e).backgroundImage));
 assert.equal(materials[0],materials[1],'The two conditions keep the same material and light');
 const link=figure.locator('[data-mass-project]');
 const destination=new URL(await link.getAttribute('href'));
 assert.equal(destination.searchParams.get('point'),'ks-fish','The named site links to its existing case');
 assert.equal(destination.searchParams.get('story'),'1','Opening the case preserves the story route');
 const label=await link.innerText();
 assert.equal(label.replace(/\s+/g,' '),expected.label.replace(/\s+/g,' '),'The project uses the full canonical site label');
 const period=await page.evaluate(({start,end})=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).formatRange(new Date(start+'T00:00:00Z'),new Date(end+'T00:00:00Z')),expected.period);
 assert.ok((await figure.locator('[data-mass-period]').innerText()).includes(period),'The comparison shows the full period of the shared data');
 const details=figure.locator('.mass-method'),summary=details.locator('summary');
 assert.equal(await details.getAttribute('open'),null,'Calculation detail is optional');
 const closedChevron=await summary.evaluate(e=>getComputedStyle(e,'::after').maskImage);
 assert.notEqual(closedChevron,'none','The disclosure has a visible direction icon');
 assert.equal(await summary.evaluate(e=>getComputedStyle(e,'::after').transform),'none','The closed chevron avoids a transformed layer in the story reader');
 await link.focus();await page.keyboard.press('Tab');await summary.press('Enter');
 assert.notEqual(await details.getAttribute('open'),null,'The native disclosure opens from the keyboard');
 const openChevron=await summary.evaluate(e=>getComputedStyle(e,'::after').maskImage);
 assert.notEqual(openChevron,'none','The open disclosure retains its direction icon');
 assert.notEqual(openChevron,closedChevron,'The chevron changes as soon as the calculation is open');
 assert.equal(await summary.evaluate(e=>getComputedStyle(e,'::after').transform),'none','The open chevron avoids a transformed layer in the story reader');
 const focus=await summary.evaluate(e=>({focused:e===document.activeElement,outline:getComputedStyle(e).outlineStyle}));
 assert.ok(focus.focused&&focus.outline!=='none','The disclosure retains visible keyboard focus');
 const calculation=await figure.locator('[data-mass-calculation]').innerText();
 const number=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
 for(const value of [Math.expm1(expected.mass-1),expected.mass,expected.mass/(1+Math.LN2),expected.size])assert.ok(calculation.includes(number.format(value)),'Method detail uses the current shared values');
 assert.equal((await shape()).overflow,false,'The expanded calculation reflows within the reading column');
 await summary.press('Space');
 assert.equal(await details.getAttribute('open'),null,'The native disclosure closes without changing the comparison');
 assert.equal(await summary.evaluate(e=>getComputedStyle(e,'::after').maskImage),closedChevron,'Closing restores the downward chevron');
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.waitForFunction(()=>document.documentElement.dataset.reduceMotion==='true');
 const reduced=await shape();
 assert.ok(Math.abs(reduced.project/reduced.reference-expected.size)<.015,'Reduced motion keeps the complete final comparison');
 assert.equal(await figure.locator('.mass-sphere').evaluate(e=>e.getAnimations().filter(a=>a.playState==='running').length),0,'Reduced motion leaves no active entrance animation');
 await page.emulateMedia({reducedMotion:'no-preference'});
}
async function clickScenePoint(page,scene,id){
 const button=scene.locator(`button[data-point="${id}"]`);
 await button.evaluate(async element=>{
  element.scrollIntoView({block:'center',inline:'nearest'});
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
 });
 const box=await button.boundingBox();
 await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
 const readout=scene.locator('.scene-readout.is-visible a');
 assert.equal(new URL(await readout.getAttribute('href')).searchParams.get('point'),id,
  'The center of the visible mark selects that point');
 return readout;
}
async function checkFamilies(page){
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.waitForFunction(()=>document.documentElement.dataset.reduceMotion==='true');
 // Check idle captions: a selected readout deliberately replaces its static label.
 await page.locator('#story-title').click();
 await page.mouse.move(0,0);
 await page.locator('#scene-time').evaluate(e=>e.scrollIntoView());
 await page.locator('[data-layout="map"]').check();
 // The dense principles used to fall back below the whole figure. Compare
 // their selected caption to the accepted idle one, and exercise both scenes.
 for(const sceneId of ['scene-geography','scene-time']){
  const scene=page.locator('#'+sceneId);await scene.scrollIntoViewIfNeeded();
  const reference=await scene.locator('.scene-label').first().evaluate(e=>{const s=getComputedStyle(e);return {font:s.font,padding:s.padding};});
  const nova=scene.locator('button[data-point="a-house"] .scene-supernova');
  const artwork=element=>['','::before'].map(pseudo=>getComputedStyle(element,pseudo||null).backgroundImage);
  assert.deepEqual(await nova.evaluate(artwork),await page.locator('[data-map-id="a-house"] .map-node__glyph').evaluate(artwork),
   'The main and explanatory maps show the same core and silver shell in the current theme');
  assert.equal(await nova.evaluate(element=>getComputedStyle(element,'::after').animationName),'none','Reduced motion shows the resting star');
  const earlyCareer=scene.locator('button[data-point="early-career"] img');
  await earlyCareer.evaluate(image=>image.decode());
  assert.equal(await earlyCareer.getAttribute('src'),
   await page.locator('[data-map-id="early-career"] img.celestial-form').getAttribute('src'),
   'Early roles use the same three-body artwork in both maps');
  if(page.viewportSize().width===390){
   const ilMix=scene.locator('[data-point-label="ilmix"]');
   await ilMix.click();
   const readout=scene.locator('.scene-readout.is-visible a');
   assert.equal(new URL(await readout.getAttribute('href')).searchParams.get('point'),'ilmix',
    'Tapping a landmark name selects its own planet');
   await readout.press('Escape');
   await clickScenePoint(page,scene,'narkomfin');
   await (await clickScenePoint(page,scene,'garage-archives')).press('Escape');
  }
  for(const id of ['a-house','principle-wings','principle-language','youtube']){
   await scene.locator(`button[data-point="${id}"]`).focus();
   const caption=await scene.evaluate(async(e,id)=>{
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const a=e.querySelector('.scene-readout a'),r=a.getBoundingClientRect(),f=e.getBoundingClientRect(),p=e.querySelector(`button[data-point="${id}"]`).getBoundingClientRect(),s=getComputedStyle(a);
    const x=p.x+p.width/2,y=p.y+p.height/2;
    const hitHeight=parseFloat(getComputedStyle(a,"::before").height);
    const hit=document.elementFromPoint(r.x+r.width/2,r.y-Math.max(0,hitHeight-r.height)/4);
    return {font:s.font,padding:s.padding,inside:r.left>=f.left-1&&r.right<=f.right+1&&r.top>=f.top-1&&r.bottom<=f.bottom+1,gap:Math.hypot(Math.max(r.left-x,0,x-r.right),Math.max(r.top-y,0,y-r.bottom)),hit:hitHeight>=44&&a.contains(hit)};
   },id);
   assert.deepEqual({font:caption.font,padding:caption.padding},reference,'Selecting a point keeps the same compact visible label');
   assert.ok(caption.inside&&caption.gap<68,`${sceneId}/${id}: the caption stays next to its object, not below the illustration (${caption.gap})`);
   assert.ok(caption.hit,'The compact caption retains an invisible touch area above its visible glass');
   await page.keyboard.press('Escape');
  }
 }
 await page.locator('#scene-time').scrollIntoViewIfNeeded();
 const failures=await page.locator('#scene-time').evaluate(async scene=>{
  const {mapItems}=await import('/js/map-data.js');
  const button=id=>scene.querySelector(`[data-point="${id}"]`),center=id=>{const r=button(id).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};};
  const p=center('private-practice'),w=scene.clientWidth;
  return mapItems.filter(item=>item.id!=='private-practice'&&item.parent!=='private-practice')
   .filter(item=>{const q=center(item.id);return Math.abs(q.x-p.x)<w*.15+4&&Math.abs(q.y-p.y)<w*.105+4;}).map(item=>({id:item.id,relative:{x:center(item.id).x-p.x,y:center(item.id).y-p.y},scene:{w,h:scene.clientHeight}}));
 });
 assert.deepEqual(failures,[],'Foreign families stay outside the full private-practice orbits');
 if(page.viewportSize().width>=390)assert.equal(await page.locator('#scene-time .scene-label').evaluateAll(labels=>labels.filter(e=>+getComputedStyle(e).opacity>.9).length),6,'All principal captions, including A–House, remain visible in the spatial scene');
 await page.locator('[data-layout="time"]').check();
 if(page.viewportSize().width>=390){
  const expected=['a-house','early-career','garage','ilmix','optimal','private-practice'];
  const visible=await page.locator('#scene-time .scene-label').evaluateAll(labels=>labels
   .filter(label=>Number(getComputedStyle(label).opacity)>.9).map(label=>label.dataset.pointLabel).sort());
  assert.deepEqual(visible,expected,'All six dated landmarks are named in the chronology');
 }
 const ambiguous=await page.locator('#scene-time').evaluate(scene=>{
  const ctx=scene.querySelector('canvas').getContext('2d');
  const original={beginPath:ctx.beginPath,moveTo:ctx.moveTo,lineTo:ctx.lineTo,stroke:ctx.stroke};
  const lines=[];
  let path=[];
  ctx.beginPath=function(){path=[];return original.beginPath.call(this);};
  ctx.moveTo=function(x,y){path.push({x,y});return original.moveTo.call(this,x,y);};
  ctx.lineTo=function(x,y){path.push({x,y});return original.lineTo.call(this,x,y);};
  ctx.stroke=function(){
   if(Math.abs(this.lineWidth-.9)<.01&&path.length===2)lines.push({from:path[0],to:path[1]});
   return original.stroke.call(this);
  };
  try{
   // Paint the settled time layout once so the check observes its actual canvas strokes.
   scene.closest('figure').querySelector('[data-layout="time"]').dispatchEvent(new Event('change'));
  }finally{Object.assign(ctx,original);}
  const field=scene.getBoundingClientRect();
  const points=[...scene.querySelectorAll('button[data-point]:not([inert])')].map(button=>{
   const bounds=button.getBoundingClientRect();
   return {id:button.dataset.point,x:bounds.x-field.x+bounds.width/2,y:bounds.y-field.y+bounds.height/2};
  });
  const visible=[...scene.querySelectorAll('.scene-label')].filter(label=>Number(getComputedStyle(label).opacity)>.9)
   .map(label=>{
    const r=label.getBoundingClientRect();
    return {id:label.dataset.pointLabel,left:r.left-field.left,right:r.right-field.left,top:r.top-field.top,bottom:r.bottom-field.top};
   });
  const gap=(point,box)=>Math.hypot(Math.max(box.left-point.x,0,point.x-box.right),Math.max(box.top-point.y,0,point.y-box.bottom));
  const crosses=(line,box)=>{
   const length=Math.hypot(line.from.x-line.to.x,line.from.y-line.to.y);
   for(let d=0;d<=length;d++){
    const t=d/Math.max(length,1);
    const x=line.from.x+(line.to.x-line.from.x)*t,y=line.from.y+(line.to.y-line.from.y)*t;
    if(x>=box.left&&x<=box.right&&y>=box.top&&y<=box.bottom)return true;
   }
   return false;
  };
  return visible.flatMap(label=>{
   const point=points.find(p=>p.id===label.id);
   const distance=gap(point,label);
   const nearby=(label.id==='garage'?field.width*.12:field.width*.035)+30;
   const nearerNeighbour=points.some(other=>other.id!==point.id&&gap(other,label)<distance-2);
   if(distance<=nearby&&!nearerNeighbour)return [];
   const connected=lines.some(line=>Math.hypot(line.from.x-point.x,line.from.y-point.y)<Math.max(17,nearby-22)
    &&gap(line.to,label)<=2 &&!visible.some(other=>other.id!==label.id&&crosses(line,other)));
   return connected&&distance<=nearby+26?[]:[{id:label.id,distance,nearerNeighbour,connected}];
  });
 });
 assert.deepEqual(ambiguous,[],'A distant caption has a short, unobstructed leader from its own mark');
 const time=page.locator('#scene-time');
 const novaLabel=time.locator('[data-point-label="a-house"]');
 assert.equal(await novaLabel.evaluate(label=>Number(getComputedStyle(label).opacity)),1,'The 2026 star is named at rest');
 for(const id of ['a-house','tarski'])await (await clickScenePoint(page,time,id)).press('Escape');
}
try{
 for(const width of [1440,390]){
  const page=await browser.newPage({viewport:{width,height:900},colorScheme:width===1440?'light':'dark'});
  const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
  await page.goto(origin+'/');
  await declineAnalyticsNotice(page);
  const entry=page.locator(width===1440?'.map-about-trigger':'.map-story-link');
  const openStory=async()=>{if(width===390)await page.locator('[data-constellation-nav-toggle]').click();await entry.click();};
  assert.equal(requests.some(url=>url.includes('/assets/map-story/')),false,'Scenes wait for the reader');
  await page.evaluate(()=>document.fonts.ready);
  // Compare the same loaded day state before and after opening the story.
  // The pending readout is one metrics line shorter on a compact screen.
  await page.waitForFunction(()=>document.querySelector('[data-whoop-recovery]')?.textContent.includes('77'));
  const mapGeometry=()=>page.locator('[data-floating-console]').evaluateAll(nodes=>nodes.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};}));
  await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))));
  const originalGeometry=await mapGeometry();
  if(width===390)await page.locator('[data-constellation-nav-toggle]').click();
  await page.locator('[data-nav-view="map"]').focus();await page.keyboard.press('Enter');
  await page.waitForFunction(()=>document.activeElement?.id==='map');
  if(width===390){
   await page.locator('[data-constellation-nav-toggle]').click();
   assert.equal(await page.locator('[data-nav-view="map"] .constellation-nav__label').evaluate(e=>getComputedStyle(e).textDecorationLine),'none','The current Map uses color without an underline in compact navigation');
  }
  await entry.waitFor({state:'visible'});
  await entry.focus();await page.keyboard.press('Enter');
  const story=page.locator('#story-pane');await page.waitForSelector('#story-pane[data-ready="true"]');
  await page.waitForFunction(()=>document.activeElement?.id==='story-title');
  assert.equal(await story.evaluate(e=>e.inert),false);
  await page.waitForFunction(()=>!document.body.classList.contains('story-is-moving'));
  const menuStory=page.locator('.map-story-link');
  assert.equal(await menuStory.getAttribute('aria-current'),'page','The open story is the current destination');
  assert.equal(await page.locator('[data-constellation-nav] [aria-current]').count(),1,'The menu has one current destination');
  assert.equal(await menuStory.getAttribute('href'),'?story=1','The current destination keeps a real address');
  const mapAddress=new URL(await page.locator('[data-nav-view="map"]').getAttribute('href'),origin);
  assert.equal(mapAddress.searchParams.has('story'),false,'The Map address itself returns the whole map');
  assert.equal(mapAddress.hash,'#map');
  await page.locator('[data-constellation-nav-toggle]').evaluate(button=>{
   button.__qaInputs=[];
   for(const type of ['pointerdown','pointerup','click'])button.addEventListener(type,event=>button.__qaInputs.push({type,trusted:event.isTrusted,x:event.clientX,y:event.clientY,time:performance.now(),target:event.target.tagName}));
  });
  for(const method of ['pointer','keyboard']){
   await story.evaluate(e=>e.scrollTop=480);
   // Record the reached native position before opening the menu.
   await page.waitForFunction(()=>document.querySelector('#story-pane').scrollTop===480);
   assert.equal(await story.evaluate(e=>getComputedStyle(e).filter),'none','Reading remains native before the menu detour');
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const readingPosition=await story.evaluate(e=>e.scrollTop),address=page.url(),historyLength=await page.evaluate(()=>history.length);
   const toggle=page.locator('[data-constellation-nav-toggle]');
   const beforeClick=await toggle.evaluate(button=>{button.__qaInputs.length=0;return {expanded:button.getAttribute('aria-expanded'),rect:button.getBoundingClientRect().toJSON()};});
   try{
    await toggle.click();
   }catch(error){
    const diagnostic=await toggle.evaluate(button=>{const r=button.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {inputs:button.__qaInputs,expanded:button.getAttribute('aria-expanded'),menuOpen:document.querySelector('[data-constellation-nav]')?.classList.contains('is-open'),storyInert:document.querySelector('#story-pane')?.inert,active:{tag:document.activeElement?.tagName,id:document.activeElement?.id},visibility:document.visibilityState,focused:document.hasFocus(),hit:{tag:hit?.tagName,id:hit?.id,classes:hit?.getAttribute('class')},hitButton:hit===button||button.contains(hit),url:location.href};}).catch(diagnosticError=>({diagnosticError:String(diagnosticError)}));
    console.error('Story menu input diagnostic',JSON.stringify({engine,width,method,beforeClick,diagnostic}));
    if(process.env.PORTFOLIO_UI_ARTIFACT_DIR){mkdirSync(process.env.PORTFOLIO_UI_ARTIFACT_DIR,{recursive:true});await page.screenshot({path:resolve(process.env.PORTFOLIO_UI_ARTIFACT_DIR,`story-menu-${width}-${method}-FAIL.png`),timeout:3000}).catch(()=>{});}
    throw error;
   }
   await page.waitForFunction(()=>document.querySelector('[data-constellation-nav-toggle]').getAttribute('aria-expanded')==='true'
    &&document.querySelector('[data-constellation-nav]').classList.contains('is-open'),undefined,{polling:50,timeout:30000});
   assert.deepEqual(await toggle.evaluate(button=>button.__qaInputs.map(({type,trusted})=>[type,trusted])),
    [['pointerdown',true],['pointerup',true],['click',true]],'The real pointer opens the menu with a complete trusted input sequence');
   assert.equal(await menuStory.locator('span').evaluate(e=>getComputedStyle(e).textDecorationLine),'none','The current story keeps the compact menu free of underlines');
   if(method==='pointer')await menuStory.click();else{await menuStory.focus();await page.keyboard.press('Enter');}
   await page.waitForFunction(()=>document.activeElement?.id==='story-pane');
   assert.equal(await page.locator('[data-constellation-nav-toggle]').getAttribute('aria-expanded'),'false','Returning to the current story closes its menu');
   assert.ok(Math.abs(await story.evaluate(e=>e.scrollTop)-readingPosition)<1,'Returning to the current story preserves reading position');
   assert.equal(page.url(),address,'Returning to the current story keeps its address');
   assert.equal(await page.evaluate(()=>history.length),historyLength,'Returning to the current story adds no history entry');
   assert.equal(await page.locator('body').evaluate(e=>e.classList.contains('story-is-moving')),false,'Returning to the current story starts no opening animation');
  }
  await story.evaluate(e=>e.scrollTop=0);
  const materials=await page.evaluate(readMaterialAuditExpression);
  assert.equal(materials.active.filter(s=>s.surface.startsWith('paired-')).length,2,'Both panes register the shared material');
  assert.deepEqual(materials.failures,[],'The paired composition shares one glass recipe without nested material ancestors');
  if(width===390){
   const menu=page.locator('[data-constellation-nav-toggle]');
   await menu.click();
   await page.waitForFunction(()=>document.querySelector('[data-constellation-nav]').matches(':popover-open'));
   assert.equal(await story.evaluate(e=>e.inert),true,'Only the reader rests behind the menu');
   const menuItem=page.locator('[data-nav-view="contact"]');
   await menuItem.click({trial:true});
   assert.equal(await menuItem.evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),true,'The menu remains clickable outside the top pane');
   await page.keyboard.press('Escape');
   await page.waitForFunction(()=>!document.querySelector('#story-pane').inert);
   assert.equal(new URL(page.url()).searchParams.has('story'),true,'Closing the menu preserves the story');
   await story.locator('h1').focus();
  }
  await page.keyboard.press('Escape');
  await page.waitForFunction(selector=>document.activeElement?.matches(selector),width===1440?'.map-about-trigger':'[data-constellation-nav-toggle]');
  assert.equal(await menuStory.getAttribute('aria-current'),null,'Closing the story removes its current state');
  await page.goBack();await page.waitForFunction(()=>document.body.classList.contains('has-story-pane'));
  assert.equal(await menuStory.getAttribute('aria-current'),'page','Back restores the current story');
  await page.goForward();await page.waitForFunction(()=>!document.body.classList.contains('has-story-pane'));
  assert.equal(await menuStory.getAttribute('aria-current'),null,'Forward restores the closed story');
  await openStory();await page.waitForFunction(()=>!document.body.classList.contains('story-is-moving'));
  await page.locator('[data-constellation-nav-toggle]').click();
  const mapLink=page.locator('[data-nav-view="map"]');
  await mapLink.focus();await page.keyboard.press('Enter');
  await page.waitForFunction(()=>!document.body.classList.contains('has-story-pane')&&!document.body.classList.contains('story-is-moving'));
  await page.waitForFunction(()=>document.activeElement?.id==='map');
  assert.equal(new URL(page.url()).searchParams.has('story'),false,'Map navigation returns the map to the whole window');
  assert.equal(new URL(page.url()).hash,'#map','Map navigation synchronizes the address');
  assert.equal(await mapLink.getAttribute('aria-current'),'page','Map becomes current after returning');
  assert.equal(await menuStory.getAttribute('aria-current'),null);
  await page.goBack();await page.waitForFunction(()=>document.body.classList.contains('has-story-pane'));
  assert.equal(await menuStory.getAttribute('aria-current'),'page','Back from Map restores the story destination');
  await page.goForward();await page.waitForFunction(()=>!document.body.classList.contains('has-story-pane'));
  // Three complete roundtrips catch accumulated offsets from hidden panels.
  for(let round=0;round<3;round++){
   await openStory();await page.waitForFunction(()=>!document.querySelector('#story-pane').inert);
   await page.locator('#story-pane [data-close-story]').click();
   await page.waitForFunction(()=>!document.body.classList.contains('story-is-moving'));
   await page.waitForFunction(selector=>document.activeElement?.matches(selector),width===1440?'.map-about-trigger':'[data-constellation-nav-toggle]');
   const geometry=await mapGeometry();
   geometry.forEach((box,i)=>Object.keys(box).forEach(key=>assert.ok(Math.abs(box[key]-originalGeometry[i][key])<1,`Closing restores panel ${i} ${key}: ${box[key]} vs ${originalGeometry[i][key]}`)));
  }
  await openStory();await page.waitForFunction(()=>!document.querySelector('#story-pane').inert);
  await page.waitForFunction(()=>!document.body.classList.contains('story-is-moving'));
  assert.equal(await page.locator('.story-nav,#story-motion').count(),0,'The reader has no duplicate settings bar');
  assert.equal(await story.locator('footer,#share-story').count(),0,'The reader does not duplicate the visible map or expose sharing');
  const paragraph=story.locator('.intro p').last();
  await paragraph.evaluate(e=>{const s=e.closest('#story-pane');s.scrollTop+=e.getBoundingClientRect().top-s.getBoundingClientRect().top-12;});
  await page.waitForFunction(()=>document.querySelector('#story-pane').scrollTop>0);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const edge=await story.evaluate(e=>{const css=getComputedStyle(e),prose=getComputedStyle(e.querySelector('.intro p'));
   return{registered:e.hasAttribute('data-scroll-edge'),filter:css.filter,mask:css.maskImage,
    top:parseFloat(css.getPropertyValue('--scroll-edge-top')),proseFilter:prose.filter,proseMask:prose.maskImage};});
  assert.equal(edge.registered,true,'The story uses the common reading edge');
  assert.equal(edge.filter,'none','The story remains native rather than distorting its contents');
  assert.match(edge.mask,/^linear-gradient\(/,'The viewport alone softens its clipped edge');
  assert.ok(edge.top>0,'Passed prose softens at the upper edge');
  assert.equal(edge.proseFilter,'none');assert.equal(edge.proseMask,'none','Individual prose is not masked or cloned');
  await story.evaluate(e=>e.scrollTop=0);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(await story.evaluate(e=>parseFloat(getComputedStyle(e).getPropertyValue('--scroll-edge-top'))),0,'Returning to the beginning keeps the first line fully visible');
  const panels=await page.locator('#map-pane,#story-pane').evaluateAll(es=>es.map(e=>{const b=e.getBoundingClientRect();return{x:b.x,y:b.y,w:b.width,h:b.height};}));
  assert.ok(width>999?panels[1].x>panels[0].x+panels[0].w:panels[1].y>panels[0].y+panels[0].h,'The shared bridge joins both visible panes');
  await page.evaluate(()=>document.querySelector('[data-motion-toggle]').click());assert.equal(await page.locator('html').getAttribute('data-reduce-motion'),'true');
  await page.evaluate(()=>document.querySelector('[data-motion-toggle]').click());assert.equal(await page.locator('html').getAttribute('data-reduce-motion'),null);
  await page.locator('#practice').evaluate(e=>e.scrollIntoView());
  if(width===1440){
   const chapterOffset=()=>page.locator('#practice').evaluate(e=>e.getBoundingClientRect().top-document.querySelector('#story-pane').getBoundingClientRect().top);
   const offset=await chapterOffset();
   for(const nextWidth of [390,1440]){
    await page.setViewportSize({width:nextWidth,height:900});
    await page.waitForFunction(y=>Math.abs(document.querySelector('#practice').getBoundingClientRect().top-document.querySelector('#story-pane').getBoundingClientRect().top-y)<2,offset);
    assert.ok(Math.abs(await chapterOffset()-offset)<2,'Resizing retains the chapter being read');
   }
  }
  await page.mouse.move(0,0);
  await page.keyboard.press('Tab');
  await checkMassExample(page);
  // The comparison is below the orbit. Bring the whole orbit back into the
  // reader so the pointer can reach a neighbour at any phase of its motion.
  await page.locator('#scene-practice').evaluate(scene=>scene.scrollIntoView({block:'center',behavior:'instant'}));
  const target=page.locator('#scene-practice button[data-point="tarski"]');await target.focus();await target.press('Enter');
  assert.deepEqual((await page.evaluate(readMaterialAuditExpression)).failures,[],'Scene readouts keep the same material without a filtered ancestor');
  const label=page.locator('#scene-practice .scene-readout.is-visible');await label.locator('a').focus();await label.locator('a').press('Escape');
  assert.equal(await story.evaluate(e=>e.inert),false);assert.equal(await label.count(),0);
  await target.press('Enter');const scroll=await story.evaluate(e=>e.scrollTop);
  const neighbor=await page.locator('#scene-practice button[data-point]:not([data-point="tarski"])').evaluateAll(nodes=>nodes.map(e=>{
   const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
   return e.contains(document.elementFromPoint(x,y))?{x,y}:null;
  }).find(Boolean));
  assert.ok(neighbor,'Another visible satellite is available for the pointer path');
  await page.mouse.move(neighbor.x,neighbor.y);
  assert.equal(new URL(await page.locator('#scene-practice .scene-readout a').getAttribute('href')).searchParams.get('point'),'tarski','Incidental hover cannot replace an explicitly selected project link');
  // The parent link is usable while the case is loading. Keep its focus when
  // the full list arrives, then test Tab from the actual end of that list.
  let releaseDetails;
  if(width===1440){
   const gate=new Promise(resolve=>{releaseDetails=resolve;});
   await page.route('**/js/cases/tarski.json*',async route=>{await gate;await route.continue();},{times:1});
  }
  await page.locator('#scene-practice .scene-readout a').click();
  assert.equal(new URL(page.url()).searchParams.get('point'),'tarski');
  assert.equal(await page.locator('#map-pane').evaluate(e=>e.inert),false);
  await page.waitForSelector('.map-inspector.is-case-view.is-open');
  await page.waitForFunction(()=>document.activeElement?.matches('.map-inspector h2'));
  if(width===1440){
   await page.waitForFunction(()=>document.querySelector('.map-inspector').getAttribute('aria-modal')==='false');
   const parent=page.locator('.map-related__item[href="?point=private-practice"]');
   await parent.focus();
   releaseDetails();
   await page.locator('[data-case-load-state]').waitFor({state:'hidden'});
   assert.equal(await parent.evaluate(link=>document.activeElement===link),true,'Related link keeps focus as details load');
   await page.evaluate(async()=>{const{getTabStops}=await import('/js/preferences.js');getTabStops(document.querySelector('.map-inspector')).at(-1).focus({preventScroll:true});});
   await page.keyboard.press('Tab');assert.equal(await page.locator('#story-bridge').evaluate(e=>e.contains(document.activeElement)),true,'Tab leaves the map through the shared return control');
   assert.ok(Math.abs(await story.evaluate(e=>e.scrollTop)-scroll)<2,'Tab preserves reading position');
   const close=await page.locator('#story-pane [data-close-story]').boundingBox();await page.mouse.click(close.x+close.width/2,close.y+close.height/2);
   await page.waitForFunction(()=>document.activeElement?.matches('[data-close-inspector]'));
   await page.keyboard.press('Escape');await openStory();
   await page.waitForFunction(y=>Math.abs(document.querySelector('#story-pane').scrollTop-y)<2,scroll);
  }else{
   assert.equal(await story.evaluate(e=>e.inert),true);await page.goBack();await page.waitForFunction(()=>!document.querySelector('#story-pane').inert);
  }
  await page.waitForFunction(()=>!document.body.classList.contains('story-is-moving'));
  assert.equal(await story.evaluate(e=>e.scrollWidth>e.clientWidth+1),false);
  assert.deepEqual(errors,[]);
  await checkFamilies(page);
  const example = page.locator('[data-story-relation="narkomfin"]');
  await example.scrollIntoViewIfNeeded();
  const exampleAddress = page.url();
  await example.press('Enter');
  await page.waitForFunction(() => {
    const figure = document.querySelector('#scene-geography');
    const target = figure.querySelector('[data-point="narkomfin"][aria-pressed="true"]');
    const parentLabel = figure.querySelector('[data-point-label="garage"]');
    return target && document.activeElement === target
      && Number(getComputedStyle(parentLabel).opacity) > 0.9
      && document.querySelector('.spatial-relation[data-relation-key="garage:narkomfin"][data-selected]');
  }, null, { polling: 100 });
  assert.equal(page.url(), exampleAddress, 'The example shows the relation inside the story');
  assert.equal(await story.evaluate(e => e.inert), false, 'The story remains open after showing a relation');
  if(width===1440){
   await page.goto(origin+'/?story=1&view=time&filter=project#map');await page.waitForSelector('#story-pane[data-ready="true"]');
   const mapDestination=await page.locator('[data-nav-view="map"]').getAttribute('href');
   const mapDestinationUrl=new URL(mapDestination,origin);
   assert.equal(mapDestinationUrl.searchParams.has('story'),false);
   assert.equal(mapDestinationUrl.searchParams.get('view'),'time','The real Map address retains the map mode');
   assert.equal(mapDestinationUrl.searchParams.get('filter'),'project','The real Map address retains the map filter');
   await page.goto(mapDestinationUrl.href);
   assert.equal(await page.locator('body').evaluate(e=>e.classList.contains('has-story-pane')),false,'Opening the real Map address does not reopen the story');
   assert.equal(await page.locator('[data-map-filter="project"]').getAttribute('aria-pressed'),'true','The retained project filter is really selected');
   assert.equal(await page.locator('[data-map-filter="all"]').getAttribute('aria-pressed'),'false');
   await page.goto(origin+'/?story=1#work');await page.waitForSelector('#story-pane[data-ready="true"]');
   assert.equal(await page.locator('[data-nav-view="work"]').getAttribute('aria-current'),'page','A parallel section keeps its current destination');
   assert.equal(await menuStory.getAttribute('aria-current'),null,'An expanded parallel story does not compete with the current section');
   assert.equal(await menuStory.getAttribute('aria-expanded'),'true');
   await page.locator('[data-close-panel]').click();
   assert.equal(await menuStory.getAttribute('aria-current'),'page','Closing the parallel section restores the story destination');
  }
  // A section and the reader form one navigation history, including direct entries.
  for(const view of ['work','approach','contact']){
   await page.goto(origin+'/?story=1#map');await page.waitForSelector('#story-pane[data-ready="true"]');
   await story.evaluate(e=>e.scrollTop=450);
   await page.locator('[data-constellation-nav-toggle]').click();
   await page.locator(`[data-nav-view="${view}"]`).click();
   await page.waitForSelector(`[data-content-panel].is-open[data-view="${view}"]`);
   if(width===390){
    await page.waitForFunction(()=>!document.body.classList.contains('has-story-pane'));
    assert.equal(new URL(page.url()).searchParams.has('story'),false);
    await page.goBack();await page.waitForFunction(()=>document.body.classList.contains('has-story-pane'));
    await page.waitForFunction(()=>Math.abs(document.querySelector('#story-pane').scrollTop-450)<2);
    await page.goForward();await page.waitForSelector(`[data-content-panel].is-open[data-view="${view}"]`);
    await page.waitForFunction(()=>!document.body.classList.contains('has-story-pane'));
   }else{
    await page.locator('#story-pane [data-close-story]').click();
    await page.waitForFunction(()=>document.activeElement?.matches('[data-close-panel]'));
    assert.equal(await page.locator('[data-content-panel]').getAttribute('data-view'),view);
   }
   await page.locator('[data-close-panel]').click();
   await page.waitForFunction(()=>document.activeElement!==document.body&&!document.activeElement?.closest('[inert]'));
   await page.goto(origin+'/?story=1#'+view);
   await page.waitForSelector(`[data-content-panel].is-open[data-view="${view}"]`);
   if(width===390){
    assert.equal(new URL(page.url()).searchParams.has('story'),false,'A narrow composite address resolves to its section');
    assert.equal(await page.locator('body').evaluate(e=>e.classList.contains('has-story-pane')),false);
   }else await page.waitForSelector('#story-pane[data-ready="true"]');
   await page.locator('[data-close-panel]').click();
   await page.waitForFunction(()=>document.activeElement!==document.body&&!document.activeElement?.closest('[inert]'));
  }
  if(width===390)for(const point of ['principle-wings','garage-site']){
   await page.goto(origin+'/?story=1&point='+point);
   await page.waitForSelector('.map-inspector.is-open');
   assert.equal(new URL(page.url()).searchParams.has('story'),false,'A narrow point address exposes the selected card');
   assert.equal(await page.locator('body').evaluate(e=>e.classList.contains('has-story-pane')),false);
   await page.locator('[data-close-inspector]').click();
  }
  if(process.env.PORTFOLIO_UI_ARTIFACT_DIR){mkdirSync(process.env.PORTFOLIO_UI_ARTIFACT_DIR,{recursive:true});await page.screenshot({path:resolve(process.env.PORTFOLIO_UI_ARTIFACT_DIR,`story-${width}.png`)});}
  await page.close();
 }
 // Short fields retain readable endpoints and full point descriptions at 200% text.
 const enlarged=await browser.newPage({viewport:{width:320,height:568},reducedMotion:'reduce'});
 await enlarged.goto(origin);
 await declineAnalyticsNotice(enlarged);
 await enlarged.goto(origin+'/?story=1');
 const caption=enlarged.locator('.mass-caption-note');
 await caption.scrollIntoViewIfNeeded();
 await enlarged.evaluate(()=>document.fonts.ready);
 assert.ok(await caption.evaluate(note=>{
  const text=note.firstChild,word=document.createRange();
  word.setStart(text,text.textContent.lastIndexOf('посещаемости'));word.setEnd(text,text.length);
  return word.getClientRects().length===1;
 }),'The comparison keeps the last word of the reference caption intact at 320px');
 await enlarged.goto(origin+'/?qa&font=200&scene=map&view=time#map');
 await declineAnalyticsNotice(enlarged);
 await enlarged.evaluate(()=>document.fonts.ready);
 await enlarged.waitForFunction(()=>!document.querySelector('[data-map-links]').hasAttribute('data-layout-pending'));
 assert.equal(await enlarged.locator('.orbital-radar i span:visible').count(),2);
 await enlarged.locator('[data-map-id="ilmix"]').focus();await enlarged.keyboard.press('Enter');
 await enlarged.locator('.point-preview:not([hidden])').waitFor();
 assert.equal(await enlarged.locator('.point-preview h2').evaluate(e=>e.scrollWidth>e.clientWidth+1),false,'A large-text point title stays readable beside or below its logo');
 await enlarged.close();
 // Visible glyph centres share the menu axis at every supported compact/text size.
 const axisPage=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
 for(const width of [320,390,430])for(const font of [100,200]){
  await axisPage.setViewportSize({width,height:844});
  await axisPage.goto(origin+'/?qa&font='+font+'&story=1#map');
  await axisPage.waitForSelector('#story-pane[data-ready="true"]');
  await axisPage.waitForFunction(()=>{
   const menu=document.querySelector('.constellation-nav__cluster').getBoundingClientRect();
   const close=document.querySelector('#story-pane .story-actions path').getBoundingClientRect();
   return Math.abs(menu.x+menu.width/2-close.x-close.width/2)<1;
  }).catch(async error=>{
   console.error('Story axis',width,font,await axisPage.evaluate(()=>{
    const story=document.querySelector('#story-pane');
    return {pane:story.getBoundingClientRect().toJSON(),clientWidth:story.clientWidth,inset:story.style.getPropertyValue('--story-close-inset'),
     menu:document.querySelector('.constellation-nav__cluster').getBoundingClientRect().toJSON(),close:story.querySelector('.story-actions path').getBoundingClientRect().toJSON()};
   }));
   throw error;
  });
  const axis=await axisPage.evaluate(()=>{
   const menu=document.querySelector('.constellation-nav__cluster').getBoundingClientRect();
   const close=document.querySelector('#story-pane .story-actions path').getBoundingClientRect();
   const button=document.querySelector('#story-pane .story-actions button').getBoundingClientRect();
   return {delta:Math.abs(menu.x+menu.width/2-close.x-close.width/2),left:button.left,right:button.right,width:button.width,height:button.height};
  });
  assert.ok(axis.delta<1,'Story close follows the unchanged menu glyph axis');
  assert.ok(axis.left>=0&&axis.right<=width&&axis.width>=44&&axis.height>=44,'The aligned close keeps its complete touch target inside the viewport');
 }
 // A reserved scrollbar consumes reading width on Linux even when macOS uses an overlay.
 await axisPage.setViewportSize({width:320,height:844});
 await axisPage.goto(origin+'/?qa&font=200&story=1#map');
 await axisPage.waitForSelector('#story-pane[data-ready="true"]');
 assert.equal(await axisPage.locator('#story-pane').evaluate(e=>getComputedStyle(e).scrollbarWidth),'none');
 await axisPage.addStyleTag({content:'#story-pane{scrollbar-width:auto;scrollbar-gutter:stable}#story-pane::-webkit-scrollbar{display:block;width:16px}'});
 await axisPage.evaluate(()=>window.dispatchEvent(new Event('resize')));
 await axisPage.waitForFunction(()=>{
  const menu=document.querySelector('.constellation-nav__cluster').getBoundingClientRect();
  const close=document.querySelector('#story-pane .story-actions path').getBoundingClientRect();
  return Math.abs(menu.x+menu.width/2-close.x-close.width/2)<1;
 });
 assert.equal(await axisPage.locator('#story-pane').evaluate(e=>e.scrollWidth>e.clientWidth+1),false,'The aligned target fits the reading area beside a reserved scrollbar');
 assert.ok(await axisPage.locator('#story-pane [data-close-story]').evaluate(e=>e.clientWidth>=44&&e.clientHeight>=44));
 await axisPage.locator('#scene-geography').scrollIntoViewIfNeeded();
 await axisPage.locator('#scene-geography button[data-point="principle-autonomy"]').focus();
 const largeCaption=await axisPage.locator('#scene-geography').evaluate(async scene=>{
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const a=scene.querySelector('.scene-readout a'),r=a.getBoundingClientRect(),p=scene.querySelector('button[data-point="principle-autonomy"]').getBoundingClientRect(),s=getComputedStyle(a),range=document.createRange();range.selectNodeContents(a);
  const text=range.getBoundingClientRect(),x=p.x+p.width/2,y=p.y+p.height/2;
  return {covered:x>r.left&&x<r.right&&y>r.top&&y<r.bottom,contained:text.left>=r.left&&text.right<=r.right,lines:(r.height-parseFloat(s.paddingTop)-parseFloat(s.paddingBottom))/parseFloat(s.lineHeight),gap:Math.hypot(Math.max(r.left-x,0,x-r.right),Math.max(r.top-y,0,y-r.bottom))};
 });
 assert.ok(!largeCaption.covered&&largeCaption.contained&&largeCaption.lines<=3&&largeCaption.gap<68,'At 200% a long caption remains readable beside its own visible point');
 await axisPage.close();
 // The same handoff must survive rebuilding the published reader.
 for (const width of [390, 1440]) {
   const handoff = await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'});
   await handoff.goto(origin+'/');await declineAnalyticsNotice(handoff);
   await handoff.goto(origin+'/?story=1#work');
   await handoff.locator('[data-content-panel].is-open[data-view="work"]').waitFor();
   if (width===1440) {
     await handoff.locator('#story-pane[data-ready="true"] [data-close-story]').click();
     await handoff.waitForFunction(()=>document.activeElement?.matches('[data-close-panel]'));
   }
   await handoff.waitForFunction(()=>!new URL(location.href).searchParams.has('story')
     && !document.body.classList.contains('has-story-pane') && location.hash==='#work');
   if (width===390) {
     await handoff.goto(origin+'/?story=1#principles');
     await handoff.locator('[data-content-panel].is-open[data-view="principles"]').waitFor();
     await handoff.waitForFunction(()=>!new URL(location.href).searchParams.has('story')
       && !document.body.classList.contains('has-story-pane') && location.hash==='#principles');
   }
   await handoff.close();
 }
 for (const asset of ['content.html','story.css','story.js','focus.js','gravity-lens.js']) {
   const failedOpening=await browser.newPage({viewport:{width:390,height:844}});
   const errors=[];failedOpening.on('pageerror',error=>errors.push(error.message));
   let requests=0;
   await failedOpening.route('**/assets/map-story/'+asset+'*',route=>++requests===1
     ? route.fulfill({status:503,body:'Unavailable'}) : route.continue());
   await failedOpening.goto(origin+'/');await declineAnalyticsNotice(failedOpening);
   await failedOpening.locator('[data-constellation-nav-toggle]').click();
   await failedOpening.locator('.map-story-link').click();
   await failedOpening.locator('[data-story-retry]').click();
   await failedOpening.locator('#story-pane[data-ready="true"] h1').waitFor();
   assert.ok(await failedOpening.evaluate(()=>document.querySelector('[data-story-style]').sheet.cssRules.length>0),asset);
   const scene=failedOpening.locator('#scene-practice');
   await scene.scrollIntoViewIfNeeded();
   await scene.locator('button[data-point="tarski"]').press('Enter');
   const link=scene.locator('.scene-readout.is-visible a');
   await link.waitFor();
   assert.equal(new URL(await link.getAttribute('href')).searchParams.get('point'),'tarski',asset);
   assert.ok(requests>=2,asset+' was fetched again');
   assert.deepEqual(errors,[],asset+' recovers without uncaught errors');
   await failedOpening.close();
 }
 const retry=await browser.newPage({viewport:{width:320,height:700},reducedMotion:'reduce'});
 let failed=false;await retry.route('**/assets/map-story/content.html*',route=>{if(!failed){failed=true;return route.fulfill({status:503,body:'Unavailable'});}return route.continue();});
 await retry.goto(origin+'/');await declineAnalyticsNotice(retry);
 await retry.goto(origin+'/?story=1');await retry.locator('[data-story-retry]').click();await retry.waitForSelector('#story-pane[data-ready="true"]');
 await retry.evaluate(()=>document.documentElement.style.fontSize='200%');
 await retry.waitForFunction(()=>document.documentElement.dataset.reduceMotion==='true');
 await retry.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
 assert.equal(await retry.locator('#story-motion').count(),0);
 assert.equal(await retry.locator('#story-pane').evaluate(e=>e.scrollWidth>e.clientWidth+1),false);
 await checkFamilies(retry);
 // A stacked map remains a usable window when the author card needs more room.
 await retry.setViewportSize({width:320,height:568});
 await retry.locator('#scene-time').evaluate(e=>e.scrollIntoView());
 await retry.locator('#scene-time .scene-year').first().waitFor({state:'visible'});
 assert.ok(await retry.locator('#scene-time .scene-year').first().evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=24),'Year labels enlarge with the 200% text preference');
 assert.equal(await retry.locator('#story-pane').evaluate(e=>e.scrollWidth>e.clientWidth+1),false);
 const dataLink=retry.locator('.whoop-compact-trigger');
 await retry.keyboard.press('Tab');await dataLink.focus();
 await retry.waitForFunction(()=>{
  const target=document.querySelector('.whoop-compact-trigger'),r=target.getBoundingClientRect();
  const pane=document.querySelector('#map-pane').getBoundingClientRect();
  return r.top>=pane.top&&r.bottom<=pane.bottom&&target.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
 });
 await retry.keyboard.press('Enter');
 await retry.waitForFunction(()=>document.querySelector('.settings-panel').contains(document.activeElement));
 await retry.keyboard.press('Escape');
 await retry.waitForFunction(()=>{
  const target=document.querySelector('.whoop-compact-trigger'),r=target.getBoundingClientRect();
  return target===document.activeElement&&target.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
 });
 await retry.close();
 console.log(`Map story ${engine}: repeated geometry roundtrip, joined responsive panes, visible entry, lazy scenes, shared motion, nearby labels, case return, keyboard, retry and 320px/200% passed.`);
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
