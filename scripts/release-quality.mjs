// Publication accepts only a successful main push run of this exact commit.
// An older green commit, PR check, skipped run or cancelled run cannot release.
export const selectQualityRun = (runs, commit) => runs
  .filter((run) => run.headSha === commit && run.headBranch === "main"
    && run.event === "push" && run.workflowName === "Quality")
  .sort((a, b) => b.databaseId - a.databaseId)[0];

const staticGate = "static-contracts";
const browserGate = "browser-contracts (webkit)";
const queueDelayMs = 3 * 60_000;
const retryQueueDelayMs = 5 * 60_000;

const neverAssigned = job => !job.runner_id && !job.runner_name && job.steps?.length === 0;
const completeListing = ({ jobs, total_count }) => jobs?.length > 0 && jobs.length === total_count;
const passed = job => job?.conclusion === "success";
const missingResult = job => ["cancelled", "failure"].includes(job.conclusion);

const reportsMissingDependency = job => job.name === browserGate
  && job.conclusion === "failure"
  && job.steps?.some(step => step.name === "Require the selected checks" && step.conclusion === "failure")
  && job.steps.every(step => passed(step)
    || (step.name === "Require the selected checks" && step.conclusion === "failure"));

export async function unavailableHostedJobs(snapshot, matrix, readAnnotations) {
  if (!selectedBrowserJobs(snapshot, matrix)) return [];
  const unassigned = [];
  for (const job of snapshot.jobs) {
    if (passed(job) || reportsMissingDependency(job)) continue;
    if (!/^browser-contracts \((webkit|chromium)-[^)]+\)$/.test(job.name)
      || !missingResult(job) || !neverAssigned(job)) return [];
    const annotations = await readAnnotations(job.id);
    const failures = annotations.filter(annotation => annotation.annotation_level === "failure");
    if (annotations.length >= 100 || !failures.length || !failures.every(annotation =>
      annotation.message === "The job was not acquired by Runner of type hosted even after multiple attempts")) return [];
    unassigned.push(job);
  }
  return unassigned;
}

// Require the complete matrix so cancelling the run cannot interrupt another
// test, including one the API has yet to materialize. The aggregate may not
// exist until GitHub finishes the matrix.
function selectedBrowserJobs(snapshot, matrix) {
  if (!completeListing(snapshot)) return null;
  const jobs = new Map(snapshot.jobs.map(job => [job.name, job]));
  if (jobs.size !== snapshot.jobs.length) return null;
  jobs.delete(browserGate);
  if (!passed(jobs.get(staticGate))) return null;
  jobs.delete(staticGate);
  if (jobs.size !== matrix.length || matrix.some(job => !jobs.has(`browser-contracts (${job.artifact})`))) return null;
  return [...jobs.values()];
}

function loneUnassignedWebKitJob(snapshot, matrix, attempt) {
  const outstanding = selectedBrowserJobs(snapshot, matrix)?.filter(job => !passed(job));
  if (outstanding?.length !== 1) return null;
  const [job] = outstanding;
  const row = matrix.find(row => job.name === `browser-contracts (${row.artifact})`);
  if (row.browser !== "webkit" || !row.retryRunner || !neverAssigned(job)) return null;
  const expectedRunner = attempt === 1 ? row.runner : row.retryRunner;
  return job.labels?.includes(expectedRunner) ? job : null;
}

const queuedFor = (job, until) => until - Date.parse(job.created_at);

export const waitForQuality = async ({
  commit, readRuns, readJobs, readAnnotations, cancelRun, retryRun, matrix = [],
  resume = false, log = console.log, now = Date.now,
  sleep = (ms) => new Promise((done) => setTimeout(done, ms)),
  timeoutMs = 120 * 60_000, intervalMs = 15_000,
  primaryQueueMs = queueDelayMs, alternateQueueMs = retryQueueDelayMs,
}) => {
  if (!/^[a-f0-9]{40}$/.test(commit)) throw new Error("Expected a full commit SHA.");
  const deadline = now() + timeoutMs;
  const resumeHint = `Resume with node scripts/release.mjs --resume ${commit}.`;
  const hasMacJobs = matrix.some(job => job.retryRunner);
  let lastState = "", cancelling = null, retriedAttempt = null, recheckedCancellation = null;
  while (now() < deadline) {
    const run = selectQualityRun(await readRuns(), commit);
    const attempt = Number(run?.attempt || 1);
    const state = run ? `attempt ${attempt} ${run.status}/${run.conclusion || "pending"}` : "waiting for run";
    if (state !== lastState) {
      log(`Quality ${commit.slice(0, 12)}: ${state}${run ? ` — ${run.url}` : ""}`);
      lastState = state;
    }
    if (run?.status === "completed" && run.conclusion === "success") return run;
    // A rerun may already have been requested while GitHub still lists the old attempt.
    const attemptKey = run ? `${run.databaseId}/${attempt}` : null;
    if (run?.status === "completed" && retriedAttempt !== attemptKey) {
      let missing = [];
      if (attempt === 1 && readJobs && retryRun) {
        const jobs = await readJobs(run);
        if (cancelling?.runId === run.databaseId || (resume && run.conclusion === "cancelled")) {
          const job = loneUnassignedWebKitJob(jobs, matrix, attempt);
          // The run can report cancellation just before its job listing settles.
          if (job?.status === "queued" && recheckedCancellation !== attemptKey) {
            recheckedCancellation = attemptKey;
            await sleep(Math.min(intervalMs, Math.max(0, deadline - now())));
            continue;
          }
          if (job?.status === "completed" && missingResult(job)
            && (job.id === cancelling?.jobId
              || (resume && queuedFor(job, Date.parse(job.completed_at)) >= primaryQueueMs))) missing = [job];
        }
        if (!missing.length && run.conclusion === "failure" && readAnnotations) {
          missing = await unavailableHostedJobs(jobs, matrix, readAnnotations);
        }
      }
      if (!missing.length) {
        throw new Error(`Quality ${run.conclusion}: ${run.url}. gh-pages was not updated.`);
      }
      const onlyJob = missing.length === 1 ? missing[0] : undefined;
      log(onlyJob ? `Retrying only ${onlyJob.name}: ${run.url}`
        : `Retrying Quality after multiple hosted runner allocation failures: ${run.url}`);
      await retryRun(run, onlyJob);
      retriedAttempt = attemptKey;
      cancelling = null;
    } else if (hasMacJobs && readJobs && cancelRun && !cancelling
      && ["queued", "in_progress"].includes(run?.status)) {
      const job = loneUnassignedWebKitJob(await readJobs(run), matrix, attempt);
      if (job?.status === "queued") {
        const age = queuedFor(job, now());
        if (attempt === 1 && age >= primaryQueueMs) {
          if (await cancelRun(run, job)) {
            log(`No Mac assigned to ${job.name}. Moving only this job to the other macOS queue.`);
            cancelling = { runId: run.databaseId, jobId: job.id };
          }
        } else if (attempt > 1 && age >= alternateQueueMs) {
          throw new Error(`No Mac assigned to ${job.name} in the alternate queue: ${run.url}. The job remains queued. gh-pages was not updated. ${resumeHint}`);
        }
      }
    }
    await sleep(Math.min(intervalMs, Math.max(0, deadline - now())));
  }
  throw new Error(`Quality did not succeed within ${timeoutMs / 60_000} minutes. gh-pages was not updated. ${resumeHint}`);
};
