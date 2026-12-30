import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { reelSpecs } from './reel-specs.mjs';
const require = createRequire(import.meta.url);
const { chromium, webkit } = require('playwright');
const { startStaticServer, readMaterialAuditExpression, waitForCaseLayout, readRenderedFrameCorners, declineAnalyticsNotice } = require('./browser-contracts.cjs');
const projectRoot = resolve(fileURLToPath(new URL('../', import.meta.url)));
const local = process.env.PORTFOLIO_CASE_ORIGIN ? null : await startStaticServer({ projectRoot });
const origin = process.env.PORTFOLIO_CASE_ORIGIN || local.origin;
const dir = (process.env.PORTFOLIO_UI_ARTIFACT_DIR || fileURLToPath(new URL('../.qa-artifacts/case-view/', import.meta.url))) + '/';
mkdirSync(dir, { recursive: true });
const report = [];
try {
for (const engine of [process.argv[2] || 'chromium']) {
  assert.ok(['chromium', 'webkit'].includes(engine));
  if (process.env.CASE_ENGINE && process.env.CASE_ENGINE !== engine) continue;
  const browser = await ({ chromium, webkit })[engine].launch({ headless: true });
  for (const [name, width, height, theme, text] of [
    ['desktop-light',1440,900,'light'], ['desktop-dark',1440,900,'dark'],
    ['short',1440,650,'light'], ['tablet-light',1024,768,'light'], ['tablet-dark',1024,768,'dark'],
    ['mobile-light',390,844,'light'], ['mobile-dark',390,844,'dark'],
    ['compact',320,568,'light'], ['compact-dark',320,568,'dark'], ['text200',1440,900,'dark',200],
    ['compact-text200',320,844,'dark',200],
  ]) {
    if (process.env.CASE_NAME && !process.env.CASE_NAME.split(',').includes(name)) continue;
    const page = await browser.newPage({ viewport: {width,height}, colorScheme: theme,
      reducedMotion:'reduce', isMobile:width<=680, hasTouch:width<=680 });
    page.setDefaultTimeout(5000);
    // Match case-flow: cold document startup has its own budget; UI stays at 5s.
    page.setDefaultNavigationTimeout(45_000);
    const captureCorners = async (selector = '.case-sheet') => {
      // Allow native screenshot readback on Intel without widening UI waits.
      page.setDefaultTimeout(15_000);
      try {
        return await readRenderedFrameCorners(page, selector);
      } finally {
        page.setDefaultTimeout(5000);
      }
    };
    const mobileWebKit = engine==='webkit' && width<=680;
    const result = {engine,name,status:'PASS',errors:[],input:mobileWebKit?'programmatic scroll; mobile WebKit has no wheel support':'mouse wheel'};
    page.on('pageerror', e => result.errors.push(e.message));
    // Keep cold navigation failures observable without changing their deadline.
    const navigationStarted = performance.now(), pendingNavigation = new Map();
    let initialNavigation = true;
    result.initialNavigation = {events:[]};
    const navigationEvent = (event, details={}) => {
      if (initialNavigation) result.initialNavigation.events.push({event, ms:Math.round(performance.now()-navigationStarted), ...details});
    };
    page.on('request', request => {
      if (!initialNavigation) return;
      const path = new URL(request.url()).pathname;
      pendingNavigation.set(request, path);
      if (request.isNavigationRequest()) navigationEvent('document-request', {path});
    });
    page.on('response', response => {
      if (response.request().isNavigationRequest()) navigationEvent('document-response', {status:response.status()});
    });
    page.on('requestfinished', request => pendingNavigation.delete(request));
    page.on('requestfailed', request => {
      if (initialNavigation) navigationEvent('request-failed', {path:pendingNavigation.get(request), error:request.failure()?.errorText});
      pendingNavigation.delete(request);
    });
    page.once('domcontentloaded', () => navigationEvent('domcontentloaded'));
    try {
      const response = await page.goto(origin+'/?point=garage-site',{waitUntil:'domcontentloaded'});
      navigationEvent('goto-complete');
      initialNavigation = false;
      pendingNavigation.clear();
      assert.equal(response.status(), 200, 'The real production page is served');
      await page.waitForFunction(() => document.querySelector('.map-inspector.is-case-view'));
      await page.evaluate(() => document.fonts.ready);
      const applyTextScale = async () => {
        // Apply the visitor's text setting as a stylesheet, then verify both
        // computed type and its laid-out box before recording a baseline.
        // Inline root mutation on CI Chromium kept the old rem layout until
        // the first scroll, so the old test compared 100% against 200%.
        await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
        await page.waitForFunction(() => {
          const copy = document.querySelector('.map-evidence dd');
          const label = document.querySelector('.case-header .map-readout__kind');
          const css = getComputedStyle(label);
          return parseFloat(getComputedStyle(copy).fontSize) >= 32
            && label.getBoundingClientRect().height >= parseFloat(css.lineHeight)
              + parseFloat(css.paddingTop) + parseFloat(css.paddingBottom) - .1;
        });
      };
      if (text) await applyTextScale();
      await waitForCaseLayout(page);
      const close = page.locator('[data-close-inspector]');
      const scroll = page.locator('.case-scroll');
      const scrollBy = async delta => {
        if (mobileWebKit) await scroll.evaluate((element,value) => element.scrollBy(0,value),delta);
        else {
          // The corner-pixel probe temporarily hides the sheet. Refresh the
          // real pointer target before wheel input (WebKit caches hit testing).
          const bounds = await scroll.boundingBox();
          await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
          await page.mouse.wheel(0,delta);
        }
      };
      const before = await close.boundingBox();
      const measure = () => page.evaluate(() => {
        const scroll = document.querySelector('.case-scroll');
        const description = document.querySelector('.map-readout__description');
        const b = document.querySelector('.case-sheet').getBoundingClientRect();
        const frame = document.querySelector('.case-sheet');
        const corners = [[b.left+1,b.top+1],[b.right-1,b.top+1],[b.left+1,b.bottom-1],[b.right-1,b.bottom-1]];
        const media = document.querySelector('.case-media video').getBoundingClientRect();
        return {top:scroll.scrollTop,client:scroll.clientHeight,total:scroll.scrollHeight,
          sheet:{x:b.x,y:b.y,right:b.right,bottom:b.bottom},media:{x:media.x,y:media.y,width:media.width},
          rounded:parseFloat(getComputedStyle(frame).borderRadius)>=20 && getComputedStyle(frame).overflow==='hidden',
          cornerLeaks:corners.filter(([x,y])=>frame.contains(document.elementFromPoint(x,y))).length,
          nestedOverflow:description.scrollHeight-description.clientHeight,
          copyOverflow:description.scrollWidth-description.clientWidth,
          scrollbar:getComputedStyle(scroll).scrollbarWidth,
          scrollX:scroll.scrollWidth-scroll.clientWidth,pageX:document.documentElement.scrollWidth-innerWidth};
      });
      result.start = await measure();
      const clip = '.case-media .map-hover-preview__mosaic-main';
      const corners = await page.locator(width <= 900 ? `.case-sheet, .case-scroll, ${clip}` : `.case-sheet, ${clip}`).evaluateAll(elements => elements.map(element => {
        const style = getComputedStyle(element);
        const shape = style.getPropertyValue('--corner-card-shape').trim();
        return { radius: style.borderTopLeftRadius, shape: style.cornerShape || "round", expected: style.getPropertyValue("--window-radius").trim(),
          expectedShape: CSS.supports('corner-shape', shape) ? shape : 'round' };
      }));
      assert.equal(corners.length, width <= 900 ? 3 : 2);
      assert.ok(corners.every(corner => corner.radius === corner.expected && corner.shape === corner.expectedShape && corner.shape === corners[0].shape), "The media, reading edge and text frame share the window radius and corner curve.");
      result.type = await page.evaluate(() => {
        const size = selector => parseFloat(getComputedStyle(document.querySelector(selector)).fontSize);
        return {
          labels: ['[data-map-meta]', '.map-evidence dt', '.map-related__header > span', '.case-media figcaption span'].map(size),
          body: size('.map-evidence dd'),
          role: size('[data-map-evidence-role]'),
          roleFamily: getComputedStyle(document.querySelector("[data-map-evidence-role]")).fontFamily,
          roleLabelFamily: getComputedStyle(document.querySelector("[data-map-evidence-role-label]")).fontFamily,
          mediaCount: document.querySelectorAll('.case-media video').length,
        };
      });
      assert.ok(result.type.labels.every(size => Math.abs(size-result.type.labels[0])<.02),'Service labels share one type role');
      assert.ok(result.type.body >= 16,'Reading text retains the browser default size or larger');
      if (text) assert.ok(result.type.body >= 32, 'The 200% scenario really measures enlarged text.');
      assert.ok(Math.abs(result.type.role-result.type.body)<.02,'The long role uses the shared reading size');
      assert.match(result.type.roleFamily,/Akt/,'Long role copy uses Akt');
      assert.match(result.type.roleLabelFamily,/Rene/,'The role label retains the author face');
      assert.equal(result.type.mediaCount,1,'The case uses the original single video');
      assert.equal(await page.locator('.map-axis-label,.map-node-label').evaluateAll(elements=>elements.every(el=>getComputedStyle(el).visibility==='hidden')),true,'Backdrop labels cannot collide with case edges');
      assert.equal(await page.locator('[data-focused-return]:visible, .spatial-intro:visible, .point-preview:visible').count(), 0,
        'Mobile map controls and instructions must not show through the open case');
      await page.screenshot({path:dir+engine+'-'+name+'-top.jpg',type:'jpeg',quality:86});
      if (name.startsWith('desktop-')) await page.screenshot({path:dir+engine+'-'+name+'-case-edge.jpg',type:'jpeg',quality:90,
        clip:{x:Math.max(0,result.start.sheet.x-110),y:Math.max(0,result.start.sheet.y-60),width:480,height:250}});
      assert.equal(result.start.pageX,0,'No page overflow');
      assert.ok(result.start.scrollX <= 1,'No case horizontal overflow');
      assert.ok(result.start.copyOverflow <= 1,'No text extends into the sheet padding at enlarged font sizes');
      assert.equal(result.start.scrollbar,'none','The case hides the native scrollbar without disabling scrolling');
      assert.ok(result.start.nestedOverflow <= 1,'No nested description scroller');
      assert.ok(result.start.rounded,'The complete visible frame has four clipped round corners');
      // Accelerated video can hit-test outside its painted clip in Chromium too.
      // Compare rendered corner pixels instead of treating hit testing as the silhouette.
      result.startCornerPixels=await captureCorners();
      assert.ok(result.startCornerPixels.every(delta=>delta<12),'Start corners show the background');
      if (width>900) assert.ok(Math.abs(result.start.media.y-result.start.sheet.y)<2,'Media and story share a top axis');
      else assert.ok(Math.abs(result.start.media.x-result.start.sheet.x)<2
        && Math.abs(result.start.media.width-(result.start.sheet.right-result.start.sheet.x))<2,
      'Inline video spans the full frame while text retains its inset');
      const material = await page.evaluate(readMaterialAuditExpression);
      assert.deepEqual(material.failures,[],'Shared material contract');
      const b = await scroll.boundingBox();
      assert.ok(b.y>=before.y+before.height && b.y+b.height<=height-8,'The entire scrolling viewport fits below the fixed close row');
      if (['short','mobile-light','mobile-dark','compact','text200'].includes(name)) {
        assert.ok(result.start.total>result.start.client+20,'Long content really requires scrolling in this fixture');
      }
      await page.mouse.move(b.x+b.width*.78,b.y+Math.min(b.height*.6,420));
      await scroll.evaluate(e=>e.scrollTop=(e.scrollHeight-e.clientHeight)/2);
      result.middle = await measure();
      assert.deepEqual(result.middle.sheet,result.start.sheet,'The outer frame stays stationary in the middle of a read');
      assert.ok(result.middle.rounded,'The stationary frame retains its rounded clipping');
      result.cornerPixels = await captureCorners();
      assert.ok(result.cornerPixels.every(delta=>delta<12), 'Rendered corners reveal the background; a rectangular fill must not cover them: '+result.cornerPixels);
      if (name==='desktop-light'||name==='mobile-dark') await page.screenshot({path:dir+engine+'-'+name+'-middle.jpg',type:'jpeg',quality:90});
      await scrollBy(12000);
      await page.waitForFunction(() => { const s=document.querySelector('.case-scroll'); return s.scrollTop+s.clientHeight>=s.scrollHeight-2; });
      result.bottom = await measure();
      assert.deepEqual(result.bottom.sheet,result.start.sheet,'All four outer frame corners stay on screen at the end');
      assert.ok(result.bottom.rounded,'The rounded silhouette survives scrolling to the end');
      result.bottomCornerPixels=await captureCorners();
      assert.ok(result.bottomCornerPixels.every(delta=>delta<12),'End corners show the background');
      if (result.start.total>result.start.client+2) assert.ok(result.bottom.top>0,'Input actually moved the content');
      const lastLink = await page.locator('.case-story .map-related__item').last().boundingBox();
      assert.ok(lastLink.y>=b.y && lastLink.y+lastLink.height<=height-8,'The last related case is fully reachable');
      assert.deepEqual(await close.boundingBox(),before,'Close does not move while reading');
      assert.equal(await close.isVisible(),true);
      await page.screenshot({path:dir+engine+'-'+name+'-bottom.jpg',type:'jpeg',quality:86});
      await scrollBy(-12000);
      await page.waitForFunction(() => document.querySelector('.case-scroll').scrollTop===0);
      assert.deepEqual(await close.boundingBox(),before,'Close stays fixed when returning to top');
      await scrollBy(12000);
      await page.waitForTimeout(200);
      await close.click();
      await page.waitForFunction(() => !document.body.hasAttribute('data-case-open'));
      await page.waitForFunction(() => document.activeElement?.dataset.mapId === 'garage-site');
      if (width>900) await page.waitForFunction(()=>getComputedStyle(document.querySelector('.map-axis-label--north')).visibility==='visible');
      assert.equal(await page.evaluate(() => document.activeElement?.dataset.mapId),'garage-site','Close returns focus to the selected point');
      assert.equal(await page.locator('.ad-map-home,.ad-landmarks,.ad-utilities,.ad-intro').count(),0,'Rejected home/navigation experiment is absent');
      await declineAnalyticsNotice(page);
      await page.locator('[data-map-id="garage-site"]').click();
      assert.equal(await page.locator('.point-preview:visible').count(),0,'A case opens directly from its point');
      await page.waitForFunction(() => document.body.hasAttribute('data-case-open'));
      assert.equal((await measure()).top,0,'Reopening starts at the beginning');
      const checkHeldFrame = async time => {
        await page.waitForFunction(t=>{
          const video=document.querySelector('.case-media video');
          return video?.readyState>=2 && !video.seeking && video.paused && Math.abs(video.currentTime-t)<.03;
        },time);
        assert.equal(await page.locator('[data-case-pause]').textContent(),'Продолжить');
      };
      if (name==='desktop-light') {
        const action = page.locator('[data-case-pause]');
        await action.click();
        await page.waitForFunction(()=>document.querySelector('.case-media video').currentTime>.5);
        await action.click();
        const time = await page.locator('.case-media video').evaluate(v=>v.currentTime);
        await close.click();
        await page.waitForFunction(()=>!document.body.hasAttribute('data-case-open'));
        await page.emulateMedia({reducedMotion:'no-preference'});
        await page.locator('[data-map-id="garage-site"]').click();
        await checkHeldFrame(time);
        await page.reload({waitUntil:'domcontentloaded'});
        await checkHeldFrame(time);
        await action.click();
        await page.waitForFunction(t=>{
          const v=document.querySelector('.case-media video');
          return !v.paused && v.currentTime>t+.1 && v.currentTime<t+1;
        },time);
        await page.reload({waitUntil:'domcontentloaded'});
        await page.waitForFunction(()=>document.querySelector('.case-media video')?.paused===false);
        await page.emulateMedia({reducedMotion:'reduce'});
      }
      if (name==='compact') {
        await waitForCaseLayout(page);
        const film = page.locator('.case-media');
        const action = film.locator('[data-case-pause]');
        const recording = reelSpecs.find(spec => spec.itemId === 'garage-site').mobile;
        const checkClip = async () => {
          await film.locator('video').evaluate(el => el.scrollIntoView({block:'center', behavior:'instant'}));
          const deltas = await captureCorners(clip);
          assert.ok(deltas.every(delta => delta < 12), 'All four film corners reveal the sheet: '+deltas);
        };
        await checkClip();
        // The caption can be below the fold. Scroll to the control without shrinking the film.
        await film.evaluate(el => el.scrollIntoView({block:'end', behavior:'instant'}));
        const geometry = () => film.evaluate(el => {
          const reader = el.closest('.case-scroll');
          const bounds = reader.getBoundingClientRect();
          const frame = el.querySelector('video').getBoundingClientRect();
          const cover = el.querySelector('.map-hover-preview__mosaic-main').getBoundingClientRect();
          const button = el.querySelector('[data-case-pause]').getBoundingClientRect();
          const inset = parseFloat(getComputedStyle(reader).scrollPaddingTop);
          return { top:reader.scrollTop, video:frame.y, width:frame.width, height:frame.height, action:button.y,
            aligned:[frame,cover].every(r => Math.abs(r.left-bounds.left)<1 && Math.abs(r.right-bounds.right)<1
              && Math.abs(r.top-frame.top)<1 && Math.abs(r.bottom-frame.bottom)<1),
            reachable:button.top >= bounds.top + inset - 1 && button.bottom <= bounds.bottom - inset + 1 };
        });
        const baseline = await geometry();
        assert.ok(baseline.aligned && baseline.reachable, 'The cover and video fill the sheet and the entire action is in reach');
        assert.ok(Math.abs(baseline.height - baseline.width * recording.height / recording.width)<1, 'The film retains the recorded aspect ratio');
        assert.equal(await film.locator('video').getAttribute('src'),null,'With no manual pause, reduced motion keeps the recording deferred');
        await action.tap();
        await page.waitForFunction(()=>document.querySelector('.case-media video').currentTime > .5);
        assert.deepEqual(await geometry(),baseline,'Starting the film keeps the full-width frame and action still');
        await action.tap();
        await page.waitForFunction(()=>document.querySelector('.case-media video').paused);
        const heldTime = await film.locator('video').evaluate(v=>v.currentTime);
        assert.deepEqual(await geometry(),baseline,'Pause keeps the frame and action still on short phones');
        await page.waitForFunction(top=>history.state?.casePosition?.scrollTop===top, baseline.top);
        await page.goBack();
        await page.waitForFunction(()=>!document.body.hasAttribute('data-case-open'));
        await page.goForward();
        await page.waitForFunction(()=>document.activeElement?.matches('.case-scroll'));
        const outline = () => page.locator('.case-sheet').evaluate(el=>getComputedStyle(el).outlineStyle);
        assert.equal(await outline(),'none','Forward after touch restores the reader without a keyboard ring');
        assert.deepEqual(await geometry(),baseline,'Forward restores the film at the same reading position');
        await checkHeldFrame(heldTime);
        await page.screenshot({path:dir+engine+'-compact-forward.png'});
        await page.reload({waitUntil:'domcontentloaded'});
        await checkHeldFrame(heldTime);
        assert.deepEqual(await geometry(),baseline,'Reload restores the paused frame and reading position together');
        await checkClip();
        const tab = engine==='webkit' && process.platform==='darwin' ? 'Alt+Tab' : 'Tab';
        await page.keyboard.press(tab);
        assert.ok(await scroll.evaluate(el=>el.contains(document.activeElement) && document.activeElement.matches(':focus-visible')),
          'Keyboard navigation continues inside the restored case');
        await page.keyboard.press('Shift+' + tab);
        await page.waitForFunction(()=>document.activeElement?.matches('.case-scroll:focus-visible'));
        assert.notEqual(await outline(),'none','Returning by keyboard visibly focuses the reader');
      }
      if (name==='mobile-light') {
        // Exercise the original video at both native clipping edges while
        // normal motion is enabled. Scroll never replaces its decoder or pause.
        await page.emulateMedia({reducedMotion:'no-preference'});
        await page.reload({waitUntil:'load'});
        await page.waitForFunction(()=>!document.querySelector('[data-map-evidence]').hidden);
        await waitForCaseLayout(page);
        const film = page.locator('.case-media');
        assert.equal(await film.locator('video').getAttribute('src'), null, 'A film below the fold only needs its poster');
        await film.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
        await page.waitForFunction(()=>!document.querySelector('.case-media video').paused
          && document.querySelector('[data-case-pause]').textContent==='Пауза');
        await page.locator('[data-case-pause]').click();
        await page.waitForFunction(()=>document.querySelector('.case-media video').paused);
        const frameBefore=await page.locator('.case-sheet').boundingBox();
        const paused=await page.locator('.case-media video').evaluate(v=>{window.__qaNativeVideo=v;return {time:v.currentTime,source:v.currentSrc};});
        for(const edge of ['top','bottom']) {
          await scroll.evaluate((s,edge)=>{
            const v=s.querySelector('video'),r=v.getBoundingClientRect(),p=s.getBoundingClientRect();
            s.scrollTop+=edge==='top'?r.top-p.top+24:r.bottom-p.bottom-24;
          },edge);
          await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
          const state=await page.locator('.case-media video').evaluate(v=>({same:v===window.__qaNativeVideo,paused:v.paused,time:v.currentTime,source:v.currentSrc,
            opacity:getComputedStyle(v).opacity,filter:getComputedStyle(v).filter,mask:getComputedStyle(v).maskImage,transform:getComputedStyle(v).transform}));
          assert.equal(state.same,true,'The original video survives native scrolling');
          assert.equal(state.paused,true,'Manual pause survives both clipping edges');
          assert.equal(state.source,paused.source,'The video source is unchanged');
          assert.ok(Math.abs(state.time-paused.time)<.05,'The paused frame does not restart');
          assert.deepEqual([state.opacity,state.filter,state.mask,state.transform],['1','none','none','none'],'The original video paints without a projected substitute');
          assert.equal(await page.locator('filter[id^="scroll-ink"],.scroll-lens-video,.scroll-lens-frost,[data-scroll-lens-frame]').count(),0,'No decorative edge resources are created');
          assert.deepEqual(await page.locator('.case-sheet').boundingBox(),frameBefore,'Native clipping preserves the outer frame');
        }
        await page.screenshot({path:dir+engine+'-video-native-edges.png'});
        assert.equal(await page.locator('.case-media video').count(),1,'No duplicate video decoder');
        const extraFilms = [];
        const track = request => {
          if (/\/assets\/reels?[^/]*\/.*\.mp4/.test(request.url())) extraFilms.push(request.url());
        };
        page.on('request', track);
        for (const size of [{width:height, height:width}, {width, height}]) {
          await page.setViewportSize(size);
          await waitForCaseLayout(page);
          const held = await film.locator('video').evaluate(v => v === window.__qaNativeVideo
            && v.paused
            ? [v.currentSrc, v.currentTime] : null);
          assert.ok(held && held[0] === paused.source && Math.abs(held[1] - paused.time) < .05,
            'Turning the phone keeps the selected recording and paused frame');
        }
        page.off('request', track);
        assert.deepEqual(extraFilms, [], 'Turning a phone does not download a second film');
        await page.locator('[data-motion-toggle]').first().evaluate(e=>e.click());
        assert.equal(await page.locator('.case-media video').evaluate(v=>getComputedStyle(v).opacity),'1','Changing motion preference keeps native video visible');
        assert.equal(await page.locator('filter[id^="scroll-ink"],.scroll-lens-video,.scroll-lens-frost,[data-scroll-lens-frame]').count(),0,'Motion preference cannot reactivate a retired effect');
      }
      // A project without evidence still needs the full height of its lead.
      // Short mobile viewports exposed an old cap that let copy overlap links.
      await page.goto(origin+'/?point=ks-fish',{waitUntil:'domcontentloaded'});
      await page.evaluate(() => document.fonts.ready);
      if (text) await applyTextScale();
      await waitForCaseLayout(page);
      await page.locator('.case-scroll').evaluate(e=>e.scrollTop=e.scrollHeight);
      result.projectCopy = await page.evaluate(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect();
        const copy=rect('[data-map-description]');
        const block=rect('.map-readout__description');
        const related=rect('.map-related');
        return {uncontained:copy.bottom-block.bottom,gap:related.top-copy.bottom};
      });
      assert.ok(result.projectCopy.uncontained<=1,'The complete project description contributes to layout height');
      assert.ok(result.projectCopy.gap>=16,'Related links follow the last line with a visible gap');
      await page.screenshot({path:dir+engine+'-'+name+'-project-copy.jpg',type:'jpeg',quality:86});
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.body.hasAttribute('data-case-open'));
      if (name==='compact-text200') {
        result.reflow=[];
        // Exercise both heading families, long metadata, a principle and the
        // nested details grid. Scroll extent alone misses clipped text glyphs.
        for (const point of ['optimal','principle-data-intuition','hotline-camp','garage-webzine']) {
          await page.goto(origin+'/?qa&font=200&point='+point,{waitUntil:'domcontentloaded'});
          await page.waitForFunction(()=>document.querySelector('.map-inspector.is-open'));
          await page.evaluate(()=>document.fonts.ready);
          await page.waitForFunction(()=>parseFloat(getComputedStyle(document.documentElement).fontSize)===32);
          const reflow=await page.evaluate(()=>{
            const scroll=document.querySelector('.case-scroll'),port=scroll.getBoundingClientRect();
            const texts=[];
            for (const block of document.querySelectorAll('.case-header .map-readout__kind,.case-scroll h2,.case-scroll p,.case-scroll h3,.case-scroll summary')) {
              if (!block.checkVisibility()) continue;
              const range=document.createRange();range.selectNodeContents(block);
              for (const r of range.getClientRects()) if (r.width && (r.left<port.left-1 || r.right>port.right+1)) texts.push({text:block.textContent.trim(),left:r.left,right:r.right});
            }
            return {overflow:scroll.scrollWidth-scroll.clientWidth,texts};
          });
          result.reflow.push({point,...reflow});
          assert.ok(reflow.overflow<=1,point+': no horizontal overflow at 320px/200%');
          assert.deepEqual(reflow.texts,[],point+': rendered text stays inside the reading frame');
          await page.screenshot({path:dir+engine+'-'+name+'-'+point+'.jpg',type:'jpeg',quality:86});
        }
      }
      assert.deepEqual(result.errors,[]);
    } catch (error) {
      if (initialNavigation) {
        navigationEvent('goto-failed', {url:page.url(), closed:page.isClosed(), connected:browser.isConnected(), pending:[...pendingNavigation.values()]});
        console.error('Initial navigation diagnostic', engine, name, JSON.stringify(result.initialNavigation));
        initialNavigation = false;
      }
      result.status='FAIL'; result.error=error.stack || error.message;
      await page.screenshot({path:dir+engine+'-'+name+'-FAIL.jpg',type:'jpeg',quality:82}).catch(()=>{});
    }
    report.push(result);
    console.log(result.status,engine,name,result.error||'');
    await page.close();
  }
  await browser.close();
}
writeFileSync(dir+'report-'+(process.argv[2] || 'chromium')+(process.env.CASE_NAME?'-'+process.env.CASE_NAME:'')+'.json',JSON.stringify(report,null,2)+'\n');
if (report.some(result=>result.status==='FAIL')) process.exitCode=1;

} finally { if (local) await new Promise(resolve => local.server.close(resolve)); }
