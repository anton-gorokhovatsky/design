import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium, webkit } = require('playwright');
const { startStaticServer, waitForSurfaceRest, declineAnalyticsNotice } = require('./browser-contracts.cjs');
const root = fileURLToPath(new URL('../', import.meta.url)).replace(/\/$/, '');
const engine = process.argv[2] || 'chromium';
assert.ok(['chromium', 'webkit'].includes(engine));
const local = process.env.PORTFOLIO_SCROLL_ORIGIN ? null : await startStaticServer({ projectRoot: root, presence: false });
const origin = process.env.PORTFOLIO_SCROLL_ORIGIN || local.origin;
const dir = (process.env.PORTFOLIO_UI_ARTIFACT_DIR || root + '/.qa-artifacts/scroll-edges') + '/';
mkdirSync(dir, { recursive: true });
const browser = await ({ chromium, webkit })[engine].launch();
const report = [];
const retired = 'filter[id^="scroll-ink"],.scroll-lens-video,.scroll-lens-frost,[data-scroll-lens-frame]';
const settle = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const profiles = engine === 'webkit'
  ? [['mobile', 390, 844, 'light'], ['compact', 320, 568, 'dark']]
  : [['desktop', 1440, 900, 'light'], ['split', 1100, 720, 'dark']];

// One mask belongs to the transparent reading viewport. Text, original media,
// the stationary glass shell and independent authored illustrations stay native.
const readers = '.content-panel__body,.case-scroll,.settings-panel__body,#story-pane,.project-orbit-picker';
const nativeState = async (page, selector) => page.locator(selector).evaluate((region, retired) => {
  const css = getComputedStyle(region);
  const candidates = [...region.querySelectorAll('h1,h2,h3,h4,p,summary,dt,dd,figcaption,video,iframe,[data-personal-media-poster]')];
  const shell = region.parentElement.closest('[data-material-surface]');
  const shellCss = shell && getComputedStyle(shell);
  return {
    generated: document.querySelectorAll(retired).length,
    filter: css.filter, mask: css.maskImage, webkitMask: css.webkitMaskImage || 'none',
    faded: candidates.filter(e => { const style = getComputedStyle(e); return style.filter !== 'none'
      || (style.maskImage || 'none') !== 'none' || (style.webkitMaskImage || 'none') !== 'none'; }).map(e => e.tagName + '.' + e.className),
    registered: region.hasAttribute('data-scroll-edge'), active: region.dataset.scrollEdgeActive,
    edgeTop: parseFloat(css.getPropertyValue('--scroll-edge-top')),
    edgeBottom: parseFloat(css.getPropertyValue('--scroll-edge-bottom')),
    edgeInset: parseFloat(css.getPropertyValue('--scroll-edge-inset')) || 0,
    depth: Math.min(parseFloat(css.getPropertyValue('--scroll-edge-depth')), region.clientHeight / 4),
    contrast: document.documentElement.dataset.contrast === 'true'
      || matchMedia('(forced-colors: active), (prefers-contrast: more)').matches,
    shellMask: shellCss?.maskImage || 'none', shellWebkitMask: shellCss?.webkitMaskImage || 'none',
    top: region.scrollTop, max: Math.max(0, region.scrollHeight - region.clientHeight),
    overflowX: region.scrollWidth - region.clientWidth,
    overflowY: css.overflowY,
    rect: region.getBoundingClientRect().toJSON(),
  };
}, retired);
const assertNative = async (page, selector, label) => {
  await settle(page);
  const state = await nativeState(page, selector);
  assert.equal(state.generated, 0, label + ': no generated edge filters, frame, canvas or frost');
  assert.equal(state.filter, 'none', label + ': the scrollport paints natively');
  assert.equal(state.registered, true, label + ': the common reader owns its edge');
  assert.equal(state.active, String(state.max > 1), label + ': the edge exists only for overflowing content');
  assert.deepEqual(state.faded, [], label + ': real text and media have no individual masks or filters');
  assert.equal(state.shellMask, 'none', label + ': the stationary material is not masked');
  assert.equal(state.shellWebkitMask, 'none', label + ': the stationary material is not masked in WebKit');
  assert.ok(Number.isFinite(state.edgeTop) && Number.isFinite(state.edgeBottom), label + ': both depths are explicit');
  assert.ok(state.edgeTop >= 0 && state.edgeTop <= state.depth + .1
    && state.edgeBottom >= 0 && state.edgeBottom <= state.depth + .1, label + ': edges stay shallow');
  if (state.max <= 1) {
    assert.equal(state.edgeTop, 0, label + ': short content has no upper fade');
    assert.equal(state.edgeBottom, 0, label + ': short content has no lower fade');
  }
  if (state.max <= 1 || state.contrast) {
    assert.equal(state.mask, 'none', label + ': short or high-contrast content stays sharp');
    assert.equal(state.webkitMask, 'none', label + ': the sharp fallback also applies in WebKit');
  } else {
    assert.match(state.mask, /^linear-gradient\(/, label + ': only the viewport has the shared gradient');
    assert.match(state.webkitMask, /^linear-gradient\(/, label + ': WebKit receives the same native mask');
  }
  assert.deepEqual(await page.locator('[data-scroll-edge]').evaluateAll((elements, readers) =>
    elements.filter(e => !e.matches(readers)).map(e => e.tagName + '.' + e.className), readers), [],
  label + ': menus, search and action popovers retain their native edge');
  assert.ok(['auto', 'scroll'].includes(state.overflowY), label + ': native overflow owns scrolling');
  assert.ok(state.overflowX <= 1, label + ': reading needs no horizontal scroll');
  return state;
};
const goto = async (page, path) => {
  const response = await page.goto(origin + path, { waitUntil: 'domcontentloaded' });
  if (response) assert.equal(response.status(), 200);
  else assert.equal(new URL(page.url()).origin, origin, 'A hash-only navigation stays in the served document');
  await page.evaluate(() => document.fonts.ready);
};
const readyCase = async page => {
  await page.waitForFunction(() => document.querySelector('.case-scroll')?.clientHeight > 0
    && document.querySelector('[data-case-load-state]')?.hidden);
  await waitForSurfaceRest(page, ['[data-map-inspector]', '.case-sheet', '.case-scroll']);
};
const inputScroll = async (page, selector, amount) => {
  await page.locator(selector).evaluate((s, amount) => s.scrollBy({top: amount, behavior: 'smooth'}), amount);
  await settle(page);
};
const waitForScrollRest = async (page, selector, edge = null) => {
  await page.locator(selector).evaluate(s => { delete s.__qaScrollRest; });
  await page.waitForFunction(({ selector, edge }) => {
    const s = document.querySelector(selector), maximum = Math.max(0, s.scrollHeight - s.clientHeight);
    const previous = s.__qaScrollRest;
    const since = previous?.top === s.scrollTop && previous?.maximum === maximum ? previous.since : performance.now();
    s.__qaScrollRest = { top: s.scrollTop, maximum, since };
    const reached = edge === 'top' ? s.scrollTop === 0 : edge === 'bottom' ? Math.abs(maximum - s.scrollTop) <= 1 : true;
    return reached && performance.now() - since >= 120;
  }, { selector, edge }, { polling: 40, timeout: 8000 });
};
const scrollToEdge = async (page, selector, edge) => {
  // A preceding disclosure/focus may still be scrolling. Finish that native
  // movement before establishing the exact initial state of the edge test.
  await waitForScrollRest(page, selector);
  await page.locator(selector).evaluate((s, edge) => s.scrollTo({ top: edge === 'top' ? 0 : s.scrollHeight, behavior: 'instant' }), edge);
  await waitForScrollRest(page, selector, edge);
  await settle(page);
};
const focusState = ({ element, selector, settled = false }) => {
  const region = document.querySelector(selector), css = getComputedStyle(region);
  const port = region.getBoundingClientRect(), rect = element.getBoundingClientRect();
  const ring = getComputedStyle(element), gutter = parseFloat(ring.outlineWidth) + Math.max(0, parseFloat(ring.outlineOffset));
  const masked = (css.maskImage || css.webkitMaskImage || 'none') !== 'none';
  const shell = getComputedStyle(region.parentElement);
  const state = { isRegion: element === region, rect: rect.toJSON(), gutter,
    focused: element === document.activeElement && element.matches(':focus-visible'),
    sharpTop: port.top + (parseFloat(css.getPropertyValue('--scroll-edge-inset')) || 0)
      + (masked ? parseFloat(css.getPropertyValue('--scroll-edge-top')) : 0),
    sharpBottom: port.bottom - (masked ? parseFloat(css.getPropertyValue('--scroll-edge-bottom')) : 0),
    shellOutline: shell.outlineStyle, shellMask: shell.maskImage || shell.webkitMaskImage || 'none' };
  if (!settled) return state;
  const visible = state.isRegion ? state.shellOutline !== 'none' && state.shellMask === 'none'
    : ring.outlineStyle !== 'none' && rect.top - gutter >= state.sharpTop - 1 && rect.bottom + gutter <= state.sharpBottom + 1;
  const signature = JSON.stringify([region.scrollTop, state.rect, state.sharpTop, state.sharpBottom, state.focused, visible]);
  const previous = element.__qaFocusRest;
  const since = previous?.signature === signature ? previous.since : performance.now();
  element.__qaFocusRest = { signature, since };
  return state.focused && visible && performance.now() - since >= 120 ? state : false;
};
const assertRect = (actual, expected, message) => {
  assert.ok(['x','y','width','height'].every(key => Math.abs(actual[key] - expected[key]) < .5), message + ': ' + JSON.stringify({actual,expected}));
};
const exerciseScroll = async (page, selector, lastSelector, mobile, label) => {
  const region = page.locator(selector);
  await waitForSurfaceRest(page, [selector]);
  const samples = [];
  await region.evaluate(s => {
    s.__qaParent = s.parentElement; s.__qaInert = s.inert;
    s.__qaStableNodes = [...s.querySelectorAll('p,a,button,video,iframe,[data-personal-media-poster]')].map(node => [node, node.parentElement]);
  });
  await scrollToEdge(page, selector, 'top');
  const top = await assertNative(page, selector, label + ' top');
  assert.equal(top.top, 0, label + ': the native scrollport has reached its real beginning');
  assert.equal(top.edgeTop, 0, label + ': the first content is fully visible');
  if (top.max > 2) assert.ok(top.edgeBottom > 0, label + ': the lower edge indicates more content');
  if (selector === '#story-pane') await page.screenshot({path:dir + engine + '-' + label + '-top.png'});
  if (top.max > 2) {
    await inputScroll(page, selector, Math.min(240, top.max), mobile);
    await page.waitForFunction(({selector, threshold}) => document.querySelector(selector).scrollTop >= threshold, {selector, threshold: Math.min(100, top.max / 2)});
    const middle = await assertNative(page, selector, label + ' down');
    assert.ok(middle.edgeTop > 0, label + ': passed content has a soft upper edge');
    if (middle.max - middle.top > 2) assert.ok(middle.edgeBottom > 0, label + ': remaining content has a soft lower edge');
    assertRect(middle.rect, top.rect, label + ': moving content preserves reader geometry');
    samples.push({phase:'down',top:middle.top});
    if (selector === '#story-pane') await page.screenshot({path:dir + engine + '-' + label + '-moving-down.png'});
    const beforeReverse = await region.evaluate(s=>s.scrollTop);
    await inputScroll(page, selector, -Math.min(200, beforeReverse), mobile);
    await page.waitForFunction(({selector, previous}) => document.querySelector(selector).scrollTop < previous, {selector, previous: beforeReverse});
    const reversed = await assertNative(page, selector, label + ' reverse');
    assertRect(reversed.rect, top.rect, label + ': direction changes preserve reader geometry');
    samples.push({phase:'reverse',from:beforeReverse,top:reversed.top});
    if (selector === '#story-pane') await page.screenshot({path:dir + engine + '-' + label + '-moving-reverse.png'});
    await scrollToEdge(page, selector, 'bottom');
    const bottom = await assertNative(page, selector, label + ' bottom');
    assert.ok(Math.abs(bottom.max - bottom.top) <= 2, label + ': native bottom is reachable');
    assert.equal(bottom.edgeBottom, 0, label + ': the final content is fully visible');
    assert.ok(bottom.edgeTop > 0, label + ': the upper continuation remains visible at the bottom');
    assertRect(bottom.rect, top.rect, label + ': scrolling preserves the outer geometry');
  }
  const last = await page.locator(lastSelector).last().boundingBox(), port = await region.boundingBox();
  assert.ok(last && last.y + last.height <= port.y + port.height + 2 && last.y + last.height > port.y,
    label + ': the final item is visible inside the reading edge');
  assert.equal(await region.evaluate(s => s.parentElement === s.__qaParent && s.inert === s.__qaInert
    && s.__qaStableNodes.every(([node, parent]) => node.isConnected && node.parentElement === parent)), true,
  label + ': scrolling never reparents the reader or its existing content');
  await page.screenshot({path: dir + engine + '-' + label + '-bottom.png'});
  await scrollToEdge(page, selector, 'top');
  const returned = await assertNative(page, selector, label + ' return');
  assert.equal(returned.top, 0, label + ': top is reachable after reversal');
  assert.equal(returned.edgeTop, 0, label + ': returning clears the upper edge');
  return {max: top.max, samples, input: 'native smooth scroll with reversal; automation is not a physical touch gesture'};
};
const assertFocusedInReader = async (page, regionSelector, target) => {
  await target.evaluate(element => { delete element.__qaFocusRest; });
  let focus;
  try {
    const state = await page.waitForFunction(focusState, { element: target, selector: regionSelector, settled: true }, { polling: 40, timeout: 8000 });
    focus = await state.jsonValue();
    await state.dispose();
  } catch (error) {
    const state = await page.evaluate(focusState, { element: target, selector: regionSelector });
    throw new Error('Native keyboard focus did not settle inside the sharp reading area: ' + JSON.stringify(state), { cause: error });
  }
  if (focus.isRegion) {
    assert.notEqual(focus.shellOutline, 'none', 'A focused reader has an unmasked outline on its stationary shell');
    assert.equal(focus.shellMask, 'none');
  } else {
    assert.ok(focus.rect.top - focus.gutter >= focus.sharpTop - 1
      && focus.rect.bottom + focus.gutter <= focus.sharpBottom + 1,
    'The complete focused control and its outline remain in the sharp reading area: ' + JSON.stringify(focus));
  }
};
const assertCurrentStoryFocus = async page => {
  const target = await page.evaluateHandle(() => document.activeElement);
  try {
    assert.equal(await target.evaluate(e => e !== document.querySelector('#story-pane') && document.querySelector('#story-pane').contains(e)), true, 'Native Tab targets a control in the story');
    await assertFocusedInReader(page, '#story-pane', target);
  } finally { await target.dispose(); }
};
const selectionAndFocus = async (page, regionSelector, textSelector, linkSelector) => {
  const text = page.locator(textSelector + ':visible').first();
  await text.scrollIntoViewIfNeeded();
  const selected = await text.evaluate(e => {
    const selection = getSelection(), range = document.createRange();
    selection.removeAllRanges(); range.selectNodeContents(e); selection.addRange(range);
    return selection.toString();
  });
  assert.ok(selected.trim().length > 4, 'A real reading passage is selected');
  const selectedState = await assertNative(page, regionSelector, 'selected text');
  await page.locator(regionSelector).evaluate(s => s.scrollBy(0, s.scrollTop > 60 ? -60 : 60));
  await settle(page);
  assertRect((await assertNative(page, regionSelector, 'selected text after scroll')).rect, selectedState.rect, 'Selection and scrolling preserve reader geometry');
  assert.equal(await page.evaluate(() => getSelection().toString()), selected, 'Selection survives the native paint checkpoint');
  await page.evaluate(() => getSelection().removeAllRanges());
  await waitForScrollRest(page, regionSelector);
  const link = page.locator(linkSelector + ':visible').first();
  await link.scrollIntoViewIfNeeded();
  await link.focus();
  const tab = engine === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab';
  await page.keyboard.press('Shift+' + tab);
  await page.keyboard.press(tab);
  if (regionSelector !== '#story-pane') assert.equal(await link.evaluate((e, selector) => e === document.activeElement && e.matches(':focus-visible')
    && getComputedStyle(e === document.querySelector(selector) ? e.parentElement : e).outlineStyle !== 'none', regionSelector),
  true, 'Keyboard returns to a visible native focus indicator');
  await assertNative(page, regionSelector, 'keyboard focus');
  const target = regionSelector === '#story-pane' ? await page.evaluateHandle(() => document.activeElement) : await link.elementHandle();
  if (regionSelector === '#story-pane') assert.equal(await target.evaluate(e => e !== document.querySelector('#story-pane') && document.querySelector('#story-pane').contains(e)), true, 'Rapid Tab keeps focus in the story');
  try { await assertFocusedInReader(page, regionSelector, target); }
  finally { await target.dispose(); }
  if (regionSelector === '#story-pane') {
    // Revealing another chapter can expose new scene controls. Check the actual
    // next native target, rather than assuming a formerly invisible tab order.
    await link.scrollIntoViewIfNeeded(); await link.focus();
    await page.keyboard.press('Shift+' + tab);
    await assertCurrentStoryFocus(page);
    await page.keyboard.press(tab);
    await assertCurrentStoryFocus(page);
    // This authored pair has no changing project labels between its controls.
    // Observe both neighbours before checking the immediate reverse/return.
    const toggle = page.locator('#story-pane .gravity-toggle');
    // The button after the scene exists before the lazy scene's native control.
    // Establish a visible, initialized scene before testing that authored pair.
    await page.locator('#story-pane .figure--garage .scene').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => {
      const hit = document.querySelector('#story-pane .gravity-hit');
      if (!hit || hit.tabIndex < 0 || hit.closest('[inert]') || hit.matches(':disabled')) return false;
      const rect = hit.getBoundingClientRect(), port = document.querySelector('#story-pane').getBoundingClientRect();
      return getComputedStyle(hit).visibility === 'visible' && rect.width > 0 && rect.height > 0
        && rect.top < port.bottom && rect.bottom > port.top;
    });
    await toggle.scrollIntoViewIfNeeded(); await toggle.focus();
    await page.keyboard.press('Shift+' + tab);
    assert.equal(await page.evaluate(() => document.activeElement.matches('#story-pane .gravity-hit')), true,
      'The stable previous native stop is the gravity scene control');
    const previous = await page.evaluateHandle(() => document.activeElement);
    await assertCurrentStoryFocus(page);
    await page.keyboard.press(tab);
    assert.equal(await toggle.evaluate(e => e === document.activeElement), true, 'Tab returns to the observed gravity toggle');
    await assertCurrentStoryFocus(page);
    await page.keyboard.press('Shift+' + tab);
    await page.keyboard.press(tab);
    assert.equal(await toggle.evaluate(e => e === document.activeElement), true, 'Rapid return keeps the current target');
    await assertCurrentStoryFocus(page);
    await previous.dispose();
    // A later user scroll may intentionally leave keyboard focus off-screen.
    // It must not be pulled back by a persistent focus-following scroll handler.
    const manual = await page.locator(regionSelector).evaluate(s => {
      s.scrollBy({ top: 180, behavior: 'instant' }); return s.scrollTop;
    });
    await waitForScrollRest(page, regionSelector);
    assert.equal(await page.locator(regionSelector).evaluate(s => s.scrollTop), manual, 'Following scroll is not pulled back to the old focus');
  }
};

try {
  for (const [profile, width, height, theme] of profiles) {
    if (process.env.SCROLL_PROFILES && !process.env.SCROLL_PROFILES.split(',').includes(profile)) continue;
    const mobile = width <= 680;
    const page = await browser.newPage({ viewport: {width, height}, colorScheme: theme, reducedMotion: 'no-preference', isMobile: mobile, hasTouch: mobile });
    page.setDefaultTimeout(8000);
    page.setDefaultNavigationTimeout(15000);
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    let iframeLoads = 0;
    // A deterministic cross-origin player proves browsing-context continuity;
    // this fixture does not assert YouTube availability or playback policy.
    await page.route('https://www.youtube-nocookie.com/embed/**', route => {
      iframeLoads++;
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><style>html,body{margin:0;height:100%;background:#111;color:white}button{margin:16px}</style><button onclick="this.textContent=\'Clicked\'">Play</button>' });
    });
    const check = async (name, run) => {
      if (process.env.SCROLL_CASES && !process.env.SCROLL_CASES.split(',').includes(name)) return;
      const result = { engine, profile, name, status: 'PASS' }, errorStart = pageErrors.length;
      try { await run(result); assert.deepEqual(pageErrors.slice(errorStart), [], 'No runtime errors in this reading path'); }
      catch (error) {
        result.status = 'FAIL'; result.error = error.stack || error.message;
        await page.screenshot({path: dir + engine + '-' + profile + '-' + name + '-FAIL.png'}).catch(() => {});
      }
      report.push(result); console.log(result.status, engine, profile, name, result.error || '');
    };
    try {
      await check('reading-return', async result => {
        await goto(page, '/');
        await declineAnalyticsNotice(page);
        const story = '#story-pane', panel = '#content-panel-body', card = '.case-scroll';
        const settings = '.settings-panel__body', picker = '.project-orbit-picker';
        const ready = async selectors => {
          if (selectors.includes(story)) await page.locator('#story-pane[data-ready=true]').waitFor();
          if (selectors.includes(card)) await readyCase(page);
          // Panel restoration runs in a frame after load. A stationary shell
          // does not mean that its scroll position or content has settled.
          await page.waitForLoadState('load');
          await page.evaluate(() => document.fonts.ready);
          await waitForSurfaceRest(page, selectors);
          await Promise.all(selectors.map(selector => waitForScrollRest(page, selector)));
          if (selectors.includes(story)) {
            const readable = await page.locator('#story-pane .intro').evaluate(el =>
              el.clientWidth >= Math.min(300, el.closest('#story-pane').clientWidth * .4));
            assert.ok(readable, 'The map menu must not squeeze the story into a narrow strip');
          }
        };
        const resume = async (path, selectors, prepare) => {
          await goto(page, path);
          if (prepare) await prepare();
          await ready(selectors);
          const positions = () => page.evaluate(list => list.map(s => document.querySelector(s).scrollTop), selectors);
          // Expanding a disclosure can itself scroll its answer into view.
          if (!prepare) assert.ok((await positions()).every(y => y === 0), path + ' starts at the beginning');
          await page.evaluate(list => {
            for (const selector of list) {
              const el = document.querySelector(selector);
              el.scrollTop = (el.scrollHeight - el.clientHeight) * .8;
            }
          }, selectors);
          await Promise.all(selectors.map(selector => waitForScrollRest(page, selector)));
          const visibleWork = () => page.locator(panel).evaluate(body => {
            const rect = body.getBoundingClientRect();
            const row = [...body.querySelectorAll('.work-row')].find(el => {
              const box = el.getBoundingClientRect();
              return box.height && box.bottom > rect.top && box.top < rect.bottom;
            });
            return row && { id: row.dataset.mapPoint, offset: row.getBoundingClientRect().top - rect.top };
          });
          const before = await positions();
          const anchor = path === '/#work' ? await visibleWork() : null;
          await page.reload({ waitUntil: 'domcontentloaded' });
          if (path === '/#work') {
            await page.waitForFunction(selector => document.activeElement === document.querySelector(selector), panel);
          }
          await ready(selectors);
          const after = await positions();
          result[path] = { before, after };
          if (path === '/#work') {
            const restored = await visibleWork();
            Object.assign(result[path], { anchor, restored });
            assert.ok(before[0] > 0 && anchor?.id, 'The works list was actually scrolled');
            assert.equal(restored?.id, anchor.id, 'The same work stays in view after reload');
            assert.ok(Math.abs(restored.offset - anchor.offset) < 2, 'The work stays at the same height');
          }
          for (const [i, name] of selectors.entries()) {
            assert.ok(Math.abs(before[i] - after[i]) < 2, path + ' restores ' + name + ': ' + before[i] + ' -> ' + after[i]);
          }
        };
        for (const section of ['approach', 'contact', 'work', 'principles']) {
          await resume('/#' + section, [panel]);
        }
        await resume('/?point=principle-data-intuition', [card]);
        await resume('/?point=youtube', [card]);
        await resume(mobile ? '/?story=1' : '/?story=1#work', mobile ? [story] : [story, panel], async () => {
          await page.locator('#story-pane[data-ready=true]').waitFor();
          await page.locator('.mass-method').evaluate(el => { el.open = true; });
        });
        assert.ok(await page.locator('.mass-method').evaluate(el => el.open), 'The restored explanation stays expanded');
        await goto(page, '/?story=1#time');
        await ready([story]);
        assert.ok(await page.locator(story).evaluate(el => el.scrollTop > 0), 'A chapter link starts at its heading');
        await page.locator(story).evaluate(el => { el.scrollTop = 0; });
        await settle(page);
        await page.reload({ waitUntil: 'domcontentloaded' });
        await ready([story]);
        assert.equal(await page.locator(story).evaluate(el => el.scrollTop), 0, 'An explicit return to the top overrides the chapter');
        if (mobile) await resume('/?preview=private-practice', [picker]);
        await resume('/', [settings], async () => {
          if (mobile) await page.locator('[data-constellation-nav-toggle]').click();
          await page.locator(mobile ? '[data-nav-utility][data-open-settings]' : '#screen-controls-trigger').click();
          await page.locator('[data-whoop-details] summary').click();
          await page.locator('.settings-panel__analytics summary').click();
          await waitForScrollRest(page, settings);
        });
        assert.equal(await page.locator('#settings-panel details[open]').count(), 2);
        await page.locator('[data-close-settings]').click();
        await page.reload({ waitUntil: 'load' });
        await settle(page);
        assert.equal(await page.locator('[data-settings-panel][open]').count(), 0, 'Close dismisses the saved explanation');
      });
      await check('story', async result => {
        await goto(page, '/?story=1#map');
        await page.waitForSelector('#story-pane[data-ready="true"]');
        await page.waitForFunction(() => !document.body.classList.contains('story-is-moving'));
        result.scroll = await exerciseScroll(page, '#story-pane', '#story-pane .page > :last-child', mobile, profile + '-story');
        await selectionAndFocus(page, '#story-pane', '#story-pane .intro p', '#story-pane .text-link[href]');
        await page.locator('#story-pane').evaluate(s => s.scrollTop = 480);
        await settle(page);
        const before = await page.locator('#story-pane').evaluate(s => s.scrollTop);
        // The usual settings detour must preserve the exact place of reading.
        await page.locator('[data-open-settings]').first().evaluate(e => e.click());
        await page.waitForFunction(() => document.querySelector('[data-settings-panel]').open);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector('[data-settings-panel]').open);
        assert.ok(Math.abs(await page.locator('#story-pane').evaluate(s => s.scrollTop) - before) < 2, 'Settings return preserves the story reading position');
        await waitForSurfaceRest(page, ['#story-pane']);
        await assertNative(page, '#story-pane', 'story after settings');
        await page.locator('#story-pane [data-close-story]').click();
        await page.waitForFunction(() => !document.body.classList.contains('has-story-pane'));
        assert.equal(await page.locator(retired).count(), 0);
      });
      await check('case-text', async result => {
        await goto(page, '/?point=principle-data-intuition' + (profile === 'split' ? '&story=1' : ''));
        await readyCase(page);
        result.scroll = await exerciseScroll(page, '.case-scroll', '.case-story > :visible:not(.visually-hidden)', mobile, profile + '-case-text');
        await selectionAndFocus(page, '.case-scroll', '[data-map-description]', '[data-map-description] a[href]');
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.body.hasAttribute('data-case-open'));
        assert.equal(await page.evaluate(() => Boolean(document.activeElement?.getClientRects().length && !document.activeElement.closest('[inert]'))), true, 'Case close returns focus to visible context');
      });
      await check('case-media', async result => {
        await goto(page, '/?point=youtube' + (profile === 'split' ? '&story=1' : ''));
        await readyCase(page);
        await page.locator('[data-personal-media-poster]').evaluate(image => image.decode());
        result.poster = await exerciseScroll(page, '.case-scroll', '.case-story a[href]:visible', mobile, profile + '-poster');
        assert.equal(await page.locator('[data-personal-media-poster]').evaluate(e => getComputedStyle(e).opacity), '1', 'The original poster remains visible');
        const loadsBefore = iframeLoads;
        await page.locator('[data-play-personal-media]').click();
        const player = page.locator('.case-scroll iframe');
        await player.contentFrame().getByRole('button', {name:'Play', exact:true}).waitFor();
        await player.evaluate(e => { window.__qaPlayer = e; e.__qaParent = e.parentElement; });
        for (const top of [0, 240, 80, 100000, 0]) {
          await page.locator('.case-scroll').evaluate((s, top) => s.scrollTop = top, top);
          await settle(page);
          await assertNative(page, '.case-scroll', 'player at ' + top);
          assert.equal(await player.evaluate(e => e === window.__qaPlayer && e.parentElement === e.__qaParent
            && getComputedStyle(e).transform === 'none' && getComputedStyle(e).opacity === '1'), true, 'The original iframe stays native and connected');
        }
        assert.equal(iframeLoads - loadsBefore, 1, 'Scrolling never reloads the player');
        assert.equal(await player.count(), 1, 'There is one player browsing context');
        await player.scrollIntoViewIfNeeded();
        await player.contentFrame().getByRole('button', {name:'Play', exact:true}).click();
        await player.contentFrame().getByRole('button', {name:'Clicked', exact:true}).waitFor();
        await page.locator('[data-personal-media-source]').focus();
        await page.keyboard.press('Shift+Tab');
        assert.equal(await player.evaluate(e => e === document.activeElement), true, 'Keyboard enters the original player');
        await page.keyboard.press('Escape');
        await page.locator('[data-close-inspector]').click();
        await page.waitForFunction(() => !document.body.hasAttribute('data-case-open'));
        assert.equal(await page.locator('iframe').count(), 0, 'Closing releases the original player');
        await goto(page, '/?point=hotline-camp' + (profile === 'split' ? '&story=1' : ''));
        await readyCase(page);
        const video = page.locator('.case-media video');
        await page.locator('.case-media[data-orientation]').evaluate(el => {
          if (el.dataset.orientation === 'portrait') el.scrollIntoView({block:'end',behavior:'instant'});
        });
        await page.waitForFunction(() => document.querySelector('.case-media video')?.readyState >= 2);
        await page.waitForFunction(() => !document.querySelector('.case-media video').paused
          && document.querySelector('[data-case-pause]').textContent === 'Пауза');
        await page.locator('[data-case-pause]').click();
        await page.waitForFunction(() => document.querySelector('.case-media video').paused);
        const saved = await video.evaluate(v => { window.__qaVideo = v; return {time: v.currentTime, src: v.currentSrc}; });
        // The reviewed baseline and candidate both report time 0 in WebKit
        // after a full offscreen return. Preserve exact time at the visible edge;
        // record that existing offscreen limitation without claiming it fixed.
        result.videoVisible = [];
        const edgeTop = await video.evaluate(v => {
          const s=document.querySelector('.case-scroll');
          return Math.max(0, Math.min(s.scrollHeight-s.clientHeight, s.scrollTop+v.getBoundingClientRect().top-s.getBoundingClientRect().top+24));
        });
        for (const top of [edgeTop, Math.max(0,edgeTop-48), edgeTop, 0]) {
          await page.locator('.case-scroll').evaluate((s,top)=>s.scrollTo({top,behavior:'instant'}),top);
          await settle(page);
          const time=await video.evaluate(v=>v.currentTime);
          assert.ok(Math.abs(time-saved.time)<.05, 'Visible native clipping preserves the paused frame: '+JSON.stringify({saved: saved.time,time,top}));
          await assertNative(page,'.case-scroll','visible paused video');
          result.videoVisible.push({top,time});
        }
        result.videoScroll = await exerciseScroll(page, '.case-scroll', '.case-story a[href]:visible', mobile, profile + '-video');
        const actual = await video.evaluate(v => ({same:v === window.__qaVideo, time:v.currentTime, src:v.currentSrc, paused:v.paused, opacity:getComputedStyle(v).opacity}));
        assert.equal(actual.same, true); assert.equal(actual.src, saved.src); assert.equal(actual.paused, true);
        result.videoOffscreenReturn = {before:saved.time,after:actual.time,same:actual.same,src:actual.src,paused:actual.paused};
        assert.equal(actual.opacity, '1', 'Native video never switches to a raster copy');
        await page.locator('[data-motion-toggle]').first().evaluate(e => e.click());
        await assertNative(page, '.case-scroll', 'motion preference');
        await page.locator('[data-motion-toggle]').first().evaluate(e => e.click());
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.body.hasAttribute('data-case-open'));
      });
      await check('sections', async result => {
        result.sections = {};
        for (const section of ['work', 'approach', 'principles', 'contact']) {
          await goto(page, '/#' + section);
          await page.waitForFunction(section => document.querySelector('[data-content-panel].is-open')
            && !document.querySelector('[data-panel-section="' + section + '"]').hidden, section);
          await settle(page);
          const lastSelector = section==='approach'?'#panel-approach .approach-grid li:last-child p':'#panel-' + section + ' a[href]:visible';
          result.sections[section] = await exerciseScroll(page, '.content-panel__body', lastSelector, mobile, profile + '-' + section);
          await selectionAndFocus(page, '.content-panel__body', section==='principles'?'.principle-row__title':'#panel-' + section + ' p', section==='approach'?'.content-panel__body':'#panel-' + section + ' a[href]');
          assert.equal(new URL(page.url()).hash, '#'+section, 'Reading preserves the section URL');
          await page.keyboard.press('Escape');
          await page.waitForFunction(() => !document.querySelector('[data-content-panel]').classList.contains('is-open'));
          assert.equal(await page.evaluate(() => Boolean(document.activeElement?.getClientRects().length && !document.activeElement.closest('[inert]'))), true, 'Section close returns visible focus');
        }
      });
      await check('settings', async result => {
        await goto(page, '/');
        await declineAnalyticsNotice(page);
        if (mobile) {
          await page.locator('[data-constellation-nav-toggle]').click();
          await page.locator('[data-nav-utility][data-open-settings]').click();
        } else await page.locator('#screen-controls-trigger').click();
        await page.waitForFunction(() => document.querySelector('[data-settings-panel]').open);
        await page.locator('[data-settings-panel] .settings-details').last().locator('summary').click();
        await page.waitForFunction(() => [...document.querySelectorAll('[data-settings-panel] .settings-details')].at(-1)?.open);
        await waitForSurfaceRest(page, ['.settings-panel__body', '.settings-panel']);
        result.scroll = await exerciseScroll(page, '.settings-panel__body', '.settings-panel__details[href]', mobile, profile + '-settings');
        await selectionAndFocus(page, '.settings-panel__body', '.settings-presence p:not([hidden])', '.settings-panel__details[href]');
        await page.locator('.settings-panel__body').evaluate(s => s.scrollTop = s.scrollHeight / 2);
        await page.evaluate(() => document.documentElement.dataset.contrast = 'true');
        await assertNative(page, '.settings-panel__body', 'high-contrast settings');
        await page.evaluate(() => delete document.documentElement.dataset.contrast);
        await assertNative(page, '.settings-panel__body', 'settings after contrast return');
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector('[data-settings-panel]').open
          && document.activeElement?.matches('[data-nav-utility][data-open-settings], [data-constellation-nav-toggle], #screen-controls-trigger'));
        assert.equal(await page.locator(retired).count(), 0);
      });
      await check('project-picker', async result => {
        const pickerWidth = Math.min(width, 600);
        if (pickerWidth !== width) await page.setViewportSize({ width: pickerWidth, height });
        try {
          await goto(page, '/');
          await declineAnalyticsNotice(page);
          await page.locator('.map-node[data-map-id="private-practice"]').click();
          const picker = page.locator('.project-orbit-picker');
          await picker.waitFor({ state: 'visible' });
          const header = await page.locator('.point-preview__head').boundingBox();
          result.viewport = { width: pickerWidth, height };
          result.scroll = await exerciseScroll(page, '.project-orbit-picker', '.project-orbit-picker [data-picker-project]', true, profile + '-picker');
          assertRect(await page.locator('.point-preview__head').boundingBox(), header, 'The project index retains its pinned glass header');
          const geometry = await assertNative(page, '.project-orbit-picker', 'project index geometry');
          assert.ok(Math.abs(geometry.rect.top + geometry.edgeInset - header.y - header.height) < 1,
            'The project edge begins at the visible boundary below its pinned header');
          await selectionAndFocus(page, '.project-orbit-picker', '.project-atlas-name', '.project-orbit-picker [data-picker-project]');
          await page.locator('.project-orbit-picker [data-picker-project]').last().click();
          await page.locator('[data-map-inspector].is-open [data-close-inspector]').click();
          await page.waitForFunction(() => document.activeElement === [...document.querySelectorAll('[data-picker-project]')].at(-1));
          await picker.waitFor({ state: 'visible' });
          await assertNative(page, '.project-orbit-picker', 'project index after case return');
          assert.equal(await page.locator('.point-preview').getAttribute('data-scroll-edge'), null,
            'The preview material stays separate from the scrolling project list');
        } finally {
          if (pickerWidth !== width) await page.setViewportSize({ width, height });
        }
      });
    } finally { await page.close(); }
  }
} finally {
  await browser.close();
  if (local) await new Promise(resolve => local.server.close(resolve));
}
writeFileSync(dir + engine + '-scroll-edges' + (process.env.SCROLL_CASES ? '-' + process.env.SCROLL_CASES.replaceAll(',', '-') : '') + '.json', JSON.stringify(report, null, 2) + '\n');
if (report.some(result => result.status === 'FAIL')) process.exitCode = 1;
