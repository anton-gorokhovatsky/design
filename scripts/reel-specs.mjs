import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

export const reelFrame = Object.freeze({ width: 900, height: 600 });
export const reelChapterFrame = Object.freeze({ width: 450, height: 300 });
export const reelSourceViewport = Object.freeze({ width: 1200, height: 800 });
const keys = (value, allowed) => value && typeof value === "object" && !Array.isArray(value)
  && Object.keys(value).every(key => allowed.includes(key));
const positive = value => Number.isFinite(value) && value > 0;

// The spec is data, including capture instructions. Reject unknown fields and
// unsafe output names before invoking FFmpeg or selecting the media CI lane.
export function validateReelSpecs(specs) {
  assert.ok(Array.isArray(specs) && specs.length > 0);
  const ids = new Set(), files = new Set();
  for (const spec of specs) {
    assert.ok(keys(spec, ["itemId", "master", "chapters", "posterAt", "posterSource", "duration", "capture", "mobile", "mobileOnly"]));
    if (spec.mobile !== undefined) {
      assert.ok(keys(spec.mobile, ["width", "height", "posterAt", "cueAt"]));
      const { width, height, posterAt } = spec.mobile;
      assert.ok(Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > width);
      assert.ok(Number.isFinite(posterAt) && posterAt >= 0);
      if (spec.mobile.cueAt !== undefined) assert.ok(positive(spec.mobile.cueAt));
    }
    assert.match(spec.itemId, /^[a-z0-9-]+$/);
    assert.match(spec.master, /^[a-z0-9-]+\.mp4$/);
    assert.ok(!ids.has(spec.itemId) && !files.has(spec.master));
    ids.add(spec.itemId); files.add(spec.master);
    if (spec.mobileOnly !== undefined) {
      assert.ok(spec.mobileOnly === true && spec.mobile && keys(spec, ["itemId", "master", "capture", "mobile", "mobileOnly"]));
      assert.ok(keys(spec.capture, ["url"]));
      const source = new URL(spec.capture.url);
      assert.ok(source.protocol === "https:" && !source.username && !source.password);
      continue;
    }
    assert.ok(keys(spec.duration, ["target", "min", "max"]));
    const { target, min, max } = spec.duration;
    assert.ok([min, target, max].every(Number.isFinite) && positive(min) && min <= target && target <= max && max <= 120);
    assert.ok(Number.isFinite(spec.posterAt) && spec.posterAt >= 0 && spec.posterAt < min);
    if (spec.posterSource !== undefined) {
      assert.ok(keys(spec.posterSource, ["file", "url"]));
      assert.equal(spec.posterSource.file, `rendering/reel-poster-sources/${spec.itemId}.jpg`);
      const source = new URL(spec.posterSource.url);
      assert.ok(source.protocol === "https:" && !source.username && !source.password);
    }
    assert.ok(Array.isArray(spec.chapters) && spec.chapters.length === 2);
    for (const chapter of spec.chapters) {
      assert.ok(keys(chapter, ["label", "start", "duration"]));
      assert.match(chapter.label, /^[a-z0-9-]+$/);
      assert.ok(Number.isFinite(chapter.start) && chapter.start >= 0 && positive(chapter.duration)
        && chapter.start + chapter.duration <= max);
    }
    const capture = spec.capture;
    assert.ok(keys(capture, ["url", "browser", "dismissSelectors", "finalHold", "scenes", "takeDuration", "frameRanges"]));
    assert.equal(new URL(capture.url).protocol, "https:");
    if (capture.browser !== undefined) assert.ok(["chrome", "chromium"].includes(capture.browser));
    if (capture.dismissSelectors !== undefined) assert.ok(Array.isArray(capture.dismissSelectors)
      && capture.dismissSelectors.every(value => typeof value === "string" && value.length > 0));
    if (capture.finalHold !== undefined) assert.ok(positive(capture.finalHold));
    // A longer native take may have a shorter edit. Ranges are half-open
    // 30 fps frame intervals, optionally followed by a hold on the last frame.
    if (capture.frameRanges !== undefined || capture.takeDuration !== undefined) {
      assert.ok(positive(capture.takeDuration) && capture.takeDuration <= 120);
      assert.ok(Array.isArray(capture.frameRanges) && capture.frameRanges.length);
      let frames = 0;
      for (const range of capture.frameRanges) {
        assert.ok(Array.isArray(range) && [2, 3].includes(range.length) && range.every(Number.isSafeInteger));
        const [from, to, hold = 0] = range;
        assert.ok(from >= 0 && from < to && to <= Math.round(30 * capture.takeDuration) && hold >= 0);
        frames += to - from + hold;
      }
      assert.equal(Math.round(frames / 3), Math.round(target * 10), "Edit must match the master to a tenth of a second");
    }
    if (capture.scenes !== undefined) {
      assert.ok(Array.isArray(capture.scenes) && capture.scenes.length > 0);
      const sceneIds = new Set();
      for (const scene of capture.scenes) {
        assert.ok(keys(scene, ["id", "url", "menu", "carouselAt", "duration", "scrollBy", "scrollStart", "hold", "scroll", "startHeading", "endHeading", "offset"]));
        assert.match(scene.id, /^[a-z0-9-]+$/);
        assert.ok(!sceneIds.has(scene.id)); sceneIds.add(scene.id);
        assert.ok(typeof scene.url === "string" && /^\/(?!\/)/.test(scene.url));
        assert.ok(positive(scene.duration));
        for (const key of ["carouselAt", "scrollBy", "scrollStart", "hold", "scroll", "offset"]) {
          if (scene[key] !== undefined) assert.ok(Number.isFinite(scene[key]));
        }
        for (const key of ["startHeading", "endHeading"]) {
          if (scene[key] !== undefined) assert.equal(typeof scene[key], "string");
        }
        if (scene.menu !== undefined) assert.equal(typeof scene.menu, "boolean");
      }
      const total = capture.scenes.reduce((sum, scene) => sum + scene.duration, 0);
      assert.ok(Math.abs(total - (capture.takeDuration ?? target)) < .001, "Scene durations must add up to the take duration");
    }
  }
  return specs;
}
// Do not retime motion. A hold repeats only the final frame of its range.
export function editFilter(ranges) {
  const inputs = ranges.map((_, i) => "[v" + i + "]").join("");
  const cuts = ranges.map(([from, to, hold], i) =>
    `[v${i}]trim=start_frame=${from}:end_frame=${to},setpts=PTS-STARTPTS`
    + (hold ? `,tpad=stop_mode=clone:stop=${hold}` : "") + `[s${i}]`);
  const outputs = ranges.map((_, i) => "[s" + i + "]").join("");
  return [`[0:v]split=${ranges.length}${inputs}`, ...cuts,
    `${outputs}concat=n=${ranges.length}:v=1:a=0,setpts=N/(30*TB)[edited]`].join(";");
}

export const allReelSpecs = validateReelSpecs(JSON.parse(readFileSync(new URL("./reel-specs.json", import.meta.url), "utf8")));
// Only these recordings participate in the desktop hover mosaic and chapters.
export const reelSpecs = allReelSpecs.filter(spec => !spec.mobileOnly);
export const getReelChapterFileName = (spec, index) => `${spec.master.slice(0, -4)}-${String(index + 1).padStart(2, "0")}.mp4`;
