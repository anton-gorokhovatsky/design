// On macOS WebKit, Page.snapshotRect skips composited backdrop filters. Read
// only this page's offscreen compositor frame. Never activate a desktop window.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';

const readFrame = async page => {
  const size = page.viewportSize();
  // Give changes (in particular hidden text) time to reach the compositor.
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  let receive, timer;
  const frame = new Promise(resolve => { receive = resolve; });
  // Each measurement gets a new stream, never the last frame of an earlier state.
  await page.screencast.start({ size, quality: 100, onFrame: receive });
  try {
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('WebKit did not produce a composited frame.')), 5000);
    });
    const { data, viewportWidth, viewportHeight } = await Promise.race([frame, timeout]);
    assert.deepEqual({width: viewportWidth, height: viewportHeight}, size, 'Compositor viewport must match the audit.');
    return data;
  } finally {
    clearTimeout(timer);
    await page.screencast.stop();
  }
};

export const useNativeWebKitCapture = page => {
  assert.equal(process.platform, 'darwin', 'Native WebKit capture requires macOS.');
  page.screenshot = async (options = {}) => {
    assert.ok(Object.keys(options).every(key => key === 'path'), 'Native audit captures the viewport as PNG.');
    const frame = await readFrame(page);
    const png = await page.evaluate(async base64 => {
      const image = new Image();
      image.src = 'data:image/jpeg;base64,' + base64;
      await image.decode();
      if (image.width !== innerWidth || image.height !== innerHeight) {
        throw new Error('Expected exactly one composited pixel per CSS pixel, without cropping or resizing.');
      }
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      canvas.getContext('2d', {colorSpace:'srgb'}).drawImage(image, 0, 0);
      return canvas.toDataURL('image/png').split(',')[1];
    }, frame.toString('base64'));
    const bytes = Buffer.from(png, 'base64');
    if (options.path) writeFileSync(options.path, bytes);
    return bytes;
  };
};

export const verifyNativeBackdropCapture = async browser => {
  const page = await browser.newPage({viewport:{width:300,height:220}});
  try {
    useNativeWebKitCapture(page);
    await page.setContent('<style>body{margin:0;background:repeating-linear-gradient(90deg,#fff 0 10px,#000 10px 20px)}div{position:absolute;inset:20px;background:rgba(35,36,32,.5);backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px)}</style><div></div>');
    // Compare the centres of adjacent white and black stripes under the glass.
    // Different file bytes alone cannot distinguish blur from frame noise.
    const stripes = async () => page.evaluate(async base64 => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + base64;
      await image.decode();
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.drawImage(image, 0, 0);
      return [145, 155].map(x => ctx.getImageData(x, 100, 1, 1).data[0]);
    }, (await page.screenshot()).toString('base64'));
    const [a, b] = await stripes();
    assert.ok(Math.abs(a - b) <= 5 && a >= 75 && a <= 87, 'WebKit must paint the blurred stripes before measuring glass contrast.');
    await page.locator('div').evaluate(e => {e.style.backdropFilter='none';e.style.webkitBackdropFilter='none';});
    const [white, black] = await stripes();
    assert.ok(white - black >= 120, 'WebKit must paint the sharp stripes after removing blur.');
  } finally { await page.close(); }
};
