import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";

const entropy = length => Buffer.concat(Array.from({ length: Math.ceil(length / 40) },
  (_, index) => createHash("sha256").update(String(index)).digest()))
  .toString("base64").slice(0, length);
const check = ({ html = "", css = "", runtime = "", font = 0, story = "", point = "", search = "{}" } = {}) => {
  const root = mkdtempSync(join(tmpdir(), "portfolio-budget-"));
  try {
    for (const dir of ["scripts", "js", "assets"]) mkdirSync(join(root, dir));
    copyFileSync(new URL("./check-performance-budget.mjs", import.meta.url), join(root, "scripts/check-performance-budget.mjs"));
    writeFileSync(join(root, "scripts/runtime-files.mjs"), 'export const runtimeFiles=["js/test.js"];export const runtimeDataFiles=["js/test.json"];export const caseFiles=["js/point.json"];export const storyFiles=["assets/story.js"];');
    writeFileSync(join(root, "index.html"), '<link rel="preload" href="assets/test.woff2"><main>' + html + '</main>');
    writeFileSync(join(root, "styles.css"), css);
    writeFileSync(join(root, "assets/story.js"), story);
    writeFileSync(join(root, "js/test.js"), runtime);
    writeFileSync(join(root, "js/test.json"), search);
    writeFileSync(join(root, "js/point.json"), point);
    writeFileSync(join(root, "assets/test.woff2"), Buffer.alloc(font));
    return spawnSync(process.execPath, [join(root, "scripts/check-performance-budget.mjs")], { encoding: "utf8" });
  } finally { rmSync(root, { recursive: true, force: true }); }
};

test("complete initial page includes HTML", () => {
  const result = check({ html: "a".repeat(70 * 1024) });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /70\.1 KiB initial HTML\/CSS\/JS\/fonts/);
});
test("one case cannot spend the search allowance", () => {
  const raw = check({ point: "a".repeat(56 * 1024) });
  assert.equal(raw.status, 1); assert.match(raw.stderr, /singleCase: .* exceeds/);
  const compressed = check({ point: entropy(36000) });
  assert.equal(compressed.status, 1); assert.match(compressed.stderr, /singleCaseGzip: .* exceeds/);
});

test("search and the largest case still have combined raw and gzip ceilings", () => {
  const next = check({ search: entropy(25000) + "x".repeat(32 * 1024), point: entropy(4000) });
  assert.equal(next.status, 0, next.stderr);
  const raw = check({ search: "a".repeat(73 * 1024), point: "b".repeat(8 * 1024) });
  assert.equal(raw.status, 1); assert.match(raw.stderr, /deferredData: .* exceeds/);
  const gzip = check({ search: entropy(34000), point: entropy(4000) });
  assert.equal(gzip.status, 1); assert.match(gzip.stderr, /deferredDataGzip: .* exceeds/);
  assert.doesNotMatch(gzip.stderr, /singleCase|deferredData:/);
});

test("HTML source growth is bounded", () => {
  const result = check({ html: "a".repeat(77 * 1024) });
  assert.equal(result.status, 1); assert.match(result.stderr, /html: .* exceeds/);
});
test("HTML compressed growth is bounded independently", () => {
  const result = check({ html: entropy(43_000) });
  assert.equal(result.status, 1); assert.match(result.stderr, /htmlGzip: .* exceeds/);
  assert.doesNotMatch(result.stderr, /\n- html: /);
});
test("combined source includes HTML even when each prior limit passes", () => {
  const result = check({ html: "a".repeat(75 * 1024), css: "a".repeat(315 * 1024),
    runtime: "a".repeat(417 * 1024), font: 110 * 1024 });
  assert.equal(result.status, 1); assert.match(result.stderr, /initialPage: .* exceeds/);
  assert.doesNotMatch(result.stderr, /\n- (css|runtime|fonts|initialSource|html): /);
});
test("combined compressed page includes HTML", () => {
  const css = entropy(65_536), runtime = entropy(170_000);
  // Keep pre-HTML bytes just below their ceiling across zlib versions.
  const font = 304 * 1024 - 64 - gzipSync(css, { level: 9 }).length
    - gzipSync(runtime, { level: 9 }).length;
  const result = check({ html: entropy(22_000), css, runtime, font });
  assert.equal(result.status, 1); assert.match(result.stderr, /initialPageCompressed: .* exceeds/);
  assert.doesNotMatch(result.stderr, /\n- (cssGzip|runtimeGzip|initialCompressed|htmlGzip): /);
});
test("CSS source growth is bounded independently", () => {
  const result = check({ css: "a".repeat(332 * 1024 + 1) });
  assert.equal(result.status, 1); assert.match(result.stderr, /css: .* exceeds/);
});
test("the stylesheet allowance fits both source totals", () => {
  const result = check({ html: "a".repeat(67 * 1024), css: "a".repeat(332 * 1024),
    runtime: "a".repeat(402 * 1024), font: 110 * 1024 });
  assert.equal(result.status, 0, result.stderr);
});
test("compressed CSS has editing headroom and its own ceiling", () => {
  const within = check({ css: entropy(77 * 1024) });
  assert.equal(within.status, 0, within.stderr);
  const over = check({ css: entropy(81 * 1024) });
  assert.equal(over.status, 1); assert.match(over.stderr, /cssGzip: .* exceeds/);
  assert.doesNotMatch(over.stderr, /\n- (css|initialCompressed|initialPageCompressed): /);
});

test("deferred story source has its own ceiling", () => {
  const result = check({story: "a".repeat(113 * 1024)});
  assert.equal(result.status, 1); assert.match(result.stderr, /story: .* exceeds/);
  assert.doesNotMatch(result.stderr, /\n- initialPage: /);
});
test("deferred story compressed bytes remain bounded", () => {
  const result = check({story: entropy(60_000)});
  assert.equal(result.status, 1); assert.match(result.stderr, /storyGzip: .* exceeds/);
});
