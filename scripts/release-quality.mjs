// Publication accepts only a successful main push run of this exact commit.
// An older green commit, PR check, skipped run or cancelled run cannot release.
export const selectQualityRun = (runs, commit) => runs
  .filter((run) => run.headSha === commit && run.headBranch === "main"
    && run.event === "push" && run.workflowName === "Quality")
  .sort((a, b) => b.databaseId - a.databaseId)[0];

// The final job reports its dependencies' result. It is expected to fail
// when a matrix worker was never allocated, but can also fail for other reasons.
export async function onlyHostedRunnerShortage({ jobs, total_count }, readAnnotations) {
  if (!jobs?.length || jobs.length !== total_count
    || !jobs.some(job => job.name === "static-contracts" && job.conclusion === "success")) return false;
  let unassigned = 0;
  for (const job of jobs) {
    if (job.conclusion === "success") continue;
    if (job.name === "browser-contracts (webkit)" && job.conclusion === "failure"
      && job.steps?.some(step => step.name === "Require the selected checks" && step.conclusion === "failure")
      && job.steps.every(step => step.conclusion === "success"
        || (step.name === "Require the selected checks" && step.conclusion === "failure"))) continue;
    if (!/^browser-contracts \((webkit|chromium)-[^)]+\)$/.test(job.name)
      || !["cancelled", "failure"].includes(job.conclusion) || job.runner_name || job.steps?.length !== 0) return false;
    const annotations = await readAnnotations(job.id);
    const failures = annotations.filter(annotation => annotation.annotation_level === "failure");
    if (annotations.length >= 100 || !failures.length || !failures.every(annotation =>
      annotation.message === "The job was not acquired by Runner of type hosted even after multiple attempts")) return false;
    unassigned++;
  }
  return unassigned > 0;
}

export const waitForQuality = async ({
  commit, readRuns, retryRunnerShortage, log = console.log, now = Date.now,
  sleep = (ms) => new Promise((done) => setTimeout(done, ms)),
  timeoutMs = 120 * 60 * 1000, intervalMs = 15000,
}) => {
  if (!/^[a-f0-9]{40}$/.test(commit)) throw new Error("Expected a full commit SHA.");
  const deadline = now() + timeoutMs;
  let lastState = "", retriedRun = null;
  while (now() < deadline) {
    const run = selectQualityRun(await readRuns(), commit);
    const state = run ? `attempt ${run.attempt || 1} ${run.status}/${run.conclusion || "pending"}` : "waiting for run";
    if (state !== lastState) {
      log(`Quality ${commit.slice(0, 12)}: ${state}${run ? ` — ${run.url}` : ""}`);
      lastState = state;
    }
    if (run?.status === "completed") {
      if (run.conclusion === "success") return run;
      // The list API may still report attempt 1 immediately after a successful rerun request.
      if (run.conclusion === "failure" && run.attempt === 1
        && (retriedRun === run.databaseId || (retriedRun === null && await retryRunnerShortage?.(run)))) {
        if (retriedRun === null) log(`Retrying Quality after hosted runner allocation failed: ${run.url}`);
        retriedRun = run.databaseId;
      } else {
        throw new Error(`Quality ${run.conclusion}: ${run.url}. gh-pages was not updated.`);
      }
    }
    await sleep(Math.min(intervalMs, Math.max(0, deadline - now())));
  }
  throw new Error(`Quality did not succeed within ${timeoutMs / 60000} minutes. gh-pages was not updated. Resume with node scripts/release.mjs --resume ${commit}.`);
};
