import assert from "node:assert/strict";
import { selectQualityRun, unavailableHostedJobs, waitForQuality } from "./release-quality.mjs";

const commit = "a".repeat(40);
const green = {
  headSha: commit, headBranch: "main", event: "push", workflowName: "Quality",
  databaseId: 10, status: "completed", conclusion: "success", url: "https://example.test/run/10",
};
assert.equal(selectQualityRun([
  { ...green, headSha: "b".repeat(40) },
  { ...green, event: "pull_request" },
  { ...green, headBranch: "other" },
  { ...green, workflowName: "Pages" },
], commit), undefined);
assert.equal(selectQualityRun([green, { ...green, databaseId: 11, conclusion: "failure" }], commit).conclusion, "failure");
const check = (runs, options = {}) => {
  let time = 0;
  let index = 0;
  return waitForQuality({
    commit, readRuns: async () => runs[Math.min(index++, runs.length - 1)],
    now: () => time, sleep: async (ms) => { time += ms; },
    log: () => {}, timeoutMs: 30, intervalMs: 10, ...options,
  });
};
assert.equal(await check([[], [{ ...green, status: "in_progress", conclusion: "" }], [green]]), green);
for (const conclusion of ["failure", "cancelled", "timed_out", "skipped", "neutral", "action_required"]) {
  await assert.rejects(check([[{ ...green, conclusion }]]), /gh-pages was not updated/);
}
await assert.rejects(check([[]]), /did not succeed/);
await assert.rejects(check([[{ ...green, status: "in_progress", conclusion: "" }]]), /did not succeed/);
await assert.rejects(check([[green]], { commit: "short" }), /full commit SHA/);
await assert.rejects(check([[green]], { readRuns: async () => { throw new Error("GitHub unavailable"); } }), /GitHub unavailable/);
const queued = { ...green, attempt: 1, status: "queued", conclusion: "" };
const unavailable = { ...green, attempt: 1, conclusion: "failure" };
const recovered = { ...green, attempt: 2 };
const staticCheck = { name: "static-contracts", status: "completed", conclusion: "success" };
const chromiumCheck = { name: "browser-contracts (chromium-interface)", status: "completed", conclusion: "success" };
const pendingJob = {
  name: "browser-contracts (webkit-interface)", id: 42, status: "queued", conclusion: null,
  created_at: new Date(0).toISOString(), runner_id: 0, runner_name: "", labels: ["macos-26"], steps: [],
};
const unassigned = { ...pendingJob, status: "completed", conclusion: "cancelled", completed_at: new Date(20).toISOString() };
const aggregate = { name: "browser-contracts (webkit)", conclusion: "failure", steps: [
  { name: "Set up job", conclusion: "success" }, { name: "Require the selected checks", conclusion: "failure" },
] };
const jobs = [staticCheck, chromiumCheck, unassigned, aggregate];
const snapshot = (...rows) => ({ jobs: rows, total_count: rows.length });
const acquisition = { annotation_level: "failure", message: "The job was not acquired by Runner of type hosted even after multiple attempts" };
const matrix = [
  { browser: "chromium", artifact: "chromium-interface", runner: "ubuntu-latest" },
  { browser: "webkit", artifact: "webkit-interface", runner: "macos-26", retryRunner: "macos-26-intel" },
];
const shortage = (rows, annotations = [acquisition]) => unavailableHostedJobs(snapshot(...rows), matrix, async () => annotations);
assert.deepEqual(await shortage(jobs), [unassigned]);
assert.deepEqual(await shortage(jobs, []), []);
assert.deepEqual(await shortage(jobs, [{ ...acquisition, message: "Test failed" }]), []);
assert.deepEqual(await shortage(jobs, [acquisition, { annotation_level: "warning", message: "Other message" }]), [unassigned]);
assert.deepEqual(await shortage([...jobs, { ...unassigned, runner_name: "GitHub Actions", steps: [{ conclusion: "failure" }] }]), []);
assert.deepEqual(await shortage([staticCheck, aggregate]), []);
assert.deepEqual(await shortage([staticCheck, unassigned, aggregate]), [], "A runner error cannot excuse a missing matrix row");
assert.deepEqual(await shortage([...jobs, { ...aggregate, steps: [...aggregate.steps, { name: "Other check", conclusion: "failure" }] }]), []);
assert.deepEqual(await unavailableHostedJobs({ jobs, total_count: jobs.length + 1 }, matrix, async () => [acquisition]), []);

const naturalActions = [];
const retryOptions = {
  matrix,
  readJobs: async () => snapshot(...jobs),
  readAnnotations: async () => [acquisition],
  retryRun: async (run, job) => { naturalActions.push([run.databaseId, job?.id]); },
};
assert.equal(await check([[unavailable], [unavailable], [recovered]], retryOptions), recovered);
assert.deepEqual(naturalActions, [[10, 42]], "Retry one failed allocation on the same workflow and ignore an API-stale result");
naturalActions.length = 0;
const otherMissing = { ...unassigned, name: "browser-contracts (webkit-reading)", id: 43 };
await check([[unavailable], [recovered]], {
  ...retryOptions, readJobs: async () => snapshot(...jobs, otherMissing),
  matrix: [...matrix, { browser: "webkit", artifact: "webkit-reading", runner: "macos-26", retryRunner: "macos-26-intel" }],
});
assert.deepEqual(naturalActions, [[10, undefined]], "Retain the existing recovery path for several unassigned jobs");
await assert.rejects(check([[unavailable], [{ ...unavailable, attempt: 2 }]], { ...retryOptions, timeoutMs: 40 }), /gh-pages was not updated/);
await assert.rejects(check([[unavailable]], { ...retryOptions, readAnnotations: async () => [] }), /Quality failure/);

const cancelled = { ...unavailable, conclusion: "cancelled" };
const pendingAlternate = { ...queued, attempt: 2 };
const alternateJob = { ...pendingJob, id: 99, created_at: new Date(50).toISOString(), labels: ["macos-26-intel"] };
const actions = [];
const queueOptions = {
  matrix, timeoutMs: 100, primaryQueueMs: 20, alternateQueueMs: 50,
  readJobs: async run => {
    if (run.status === "completed") return snapshot(...jobs);
    return snapshot(staticCheck, chromiumCheck, run.attempt === 2 ? alternateJob : pendingJob);
  },
  cancelRun: async (run, job) => { actions.push(["cancel", run.databaseId, job.id]); return true; },
  retryRun: async (run, job) => { actions.push(["retry", run.databaseId, job?.id]); },
};
assert.equal(await check([[queued], [queued], [queued], [cancelled], [cancelled], [pendingAlternate], [recovered]], queueOptions), recovered);
assert.deepEqual(actions, [["cancel", 10, 42], ["retry", 10, 42]], "Cancel an old allocation and rerun only its job");
actions.length = 0;
await assert.rejects(check([[cancelled]], queueOptions), /Quality cancelled/);
assert.deepEqual(actions, [], "External cancellation does not resurrect a release by itself");
assert.equal(await check([[cancelled], [recovered]], { ...queueOptions, resume: true }), recovered);
assert.deepEqual(actions, [["retry", 10, 42]], "Explicit resume can recover an interrupted cancellation");
actions.length = 0;
let jobReadsAfterCancellation = 0;
assert.equal(await check([[cancelled], [cancelled], [recovered]], {
  ...queueOptions, resume: true,
  readJobs: async () => ++jobReadsAfterCancellation === 1
    ? snapshot(staticCheck, chromiumCheck, pendingJob) : snapshot(...jobs),
}), recovered);
assert.deepEqual(actions, [["retry", 10, 42]], "Re-read a stale job listing once after the run reports cancellation");
actions.length = 0;

for (const unsafe of [
  snapshot(staticCheck, pendingJob),
  snapshot(staticCheck, { ...chromiumCheck, conclusion: "failure" }, pendingJob),
  snapshot(staticCheck, chromiumCheck, { ...pendingJob, runner_id: 123 }),
  snapshot(staticCheck, chromiumCheck, { ...pendingJob, runner_name: "GitHub Actions" }),
  snapshot(staticCheck, chromiumCheck, { ...pendingJob, steps: [{ name: "Set up job" }] }),
  snapshot(staticCheck, chromiumCheck, { ...pendingJob, labels: ["ubuntu-latest"] }),
  snapshot(staticCheck, chromiumCheck, { ...pendingJob, status: "waiting" }),
  snapshot(staticCheck, chromiumCheck, { ...pendingJob, created_at: "unknown" }),
  { ...snapshot(staticCheck, chromiumCheck, pendingJob), total_count: 4 },
]) {
  await assert.rejects(check([[queued]], { ...queueOptions, readJobs: async () => unsafe }), /did not succeed/);
}
assert.deepEqual(actions, [], "Incomplete listings, active checks and non-Mac jobs cannot be cancelled");
await assert.rejects(check([[queued], [queued], [queued], [cancelled]], {
  ...queueOptions,
  readJobs: async run => run.status === "completed" ? snapshot(staticCheck, chromiumCheck, { ...unassigned, runner_id: 123 }) : snapshot(staticCheck, chromiumCheck, pendingJob),
}), /Quality cancelled/);
assert.deepEqual(actions, [["cancel", 10, 42]], "Assignment racing with cancellation cannot be mistaken for a missing runner");
actions.length = 0;
await assert.rejects(check([[pendingAlternate]], { ...queueOptions, timeoutMs: 120 }), /alternate queue.*remains queued.*gh-pages was not updated/);
assert.deepEqual(actions, [], "Leave the alternate attempt running in GitHub and bound the local wait");
console.log("PASS release barrier: exact SHA, preserved green jobs, bounded native WebKit queue recovery, and success required for Pages.");

// Number only confirmed Pages publications; failed candidates and retries do
// not consume a number. Keep these with the existing publication barrier tests.
const { readPublishedVersion, readSiteVersion, prepareSiteVersion, verifyCandidateVersion, versionBaseline, rebaseSiteVersion, nextSiteVersion } = await import('./release-version.mjs');
const { mkdtempSync, writeFileSync, readFileSync, rmSync } = await import('node:fs');
const { tmpdir } = await import('node:os');
const { join } = await import('node:path');
const versionHtml = version => `<p class="site-version" data-site-version>Версия ${version}</p>`;
const failed = 'f'.repeat(40), successful = 'b'.repeat(40);
const published = await readPublishedVersion({
  readApi: async endpoint => endpoint.startsWith('deployments?')
    ? [{id: 3, sha: failed}, {id: 2, sha: successful}]
    : endpoint.includes('/3/') ? [{state: 'failure'}] : [{state: 'inactive'}, {state: 'success'}],
  readHtml: async sha => { assert.equal(sha, successful); return versionHtml('1.364'); },
});
assert.deepEqual(published, {sha: successful, version: '2.94'});
assert.equal(rebaseSiteVersion('1.270'), '2.0');
assert.equal(rebaseSiteVersion('1.366'), '2.96');
assert.equal(rebaseSiteVersion('2.97'), '2.97');
assert.throws(() => rebaseSiteVersion('1.269'), /predates/);
assert.throws(() => rebaseSiteVersion('garbage'), /predates/);
assert.equal(nextSiteVersion('2.96'), '2.97');
assert.equal(nextSiteVersion('2.156'), '3.0');
assert.equal(nextSiteVersion(rebaseSiteVersion('3.0')), '3.1');
assert.throws(() => nextSiteVersion('1.366'), /Unknown/);
assert.deepEqual(await readPublishedVersion({
  readApi: async endpoint => endpoint.startsWith('deployments?') ? [{id: 1, sha: versionBaseline.sha}] : [{state:'success'}],
  readHtml: async () => { throw new Error('Bootstrap has no version marker'); },
}), versionBaseline);
await assert.rejects(readPublishedVersion({readApi: async () => [], readHtml: async () => ''}), /No successful/);
assert.throws(() => readSiteVersion(''), /one consistent static/);
assert.throws(() => readSiteVersion(versionHtml('1.1') + versionHtml('1.2')), /one consistent static/);
assert.throws(() => readSiteVersion(versionHtml('2.97') + versionHtml('invalid')), /one consistent static/);
const directory = mkdtempSync(join(tmpdir(), 'portfolio-version-'));
try {
  writeFileSync(join(directory, 'index.html'), versionHtml('1.364') + versionHtml('1.364'));
  assert.equal(prepareSiteVersion(directory, published).version, '2.95');
  assert.deepEqual(prepareSiteVersion(directory, published).changedPaths, []);
  const candidate = readFileSync(join(directory, 'index.html'), 'utf8');
  assert.equal(candidate, versionHtml('2.95') + versionHtml('2.95'));
  assert.equal(readSiteVersion(candidate), '2.95');
  verifyCandidateVersion(candidate, failed, published);
  verifyCandidateVersion(candidate, failed, {sha: failed, version:'2.95'});
  assert.throws(() => verifyCandidateVersion(candidate, failed, {sha: 'c'.repeat(40), version: '2.95'}), /stale/);
} finally { rmSync(directory, {recursive:true, force:true}); }
console.log('PASS site version: confirmed success, version 2 baseline, synchronized labels, failed/repeated candidates, resume and concurrent publication.');
const pendingApi = async endpoint => endpoint.startsWith('deployments?')
  ? [{id: 2, sha: failed}, {id: 1, sha: versionBaseline.sha}]
  : endpoint.includes('/2/') ? [{state:'in_progress'}] : [{state:'success'}];
await assert.rejects(readPublishedVersion({readApi:pendingApi,readHtml:async()=>''}), /still pending/);
assert.deepEqual(await readPublishedVersion({readApi:pendingApi,readHtml:async()=>'',pendingCommit:failed}), versionBaseline);
const { getPublicationAssets } = await import('./publication-assets.mjs');
const { fileURLToPath } = await import('node:url');
const independent = getPublicationAssets(fileURLToPath(new URL('../', import.meta.url)), {staticScope:'checks',components:['checks'],files:[]});
assert.ok(independent.htmlHash && independent.html.includes('data-site-version'));
assert.ok(!independent.assets.some(asset => asset.path.startsWith('js/')));
console.log('PASS version serialization and independent HTML publication proof.');
