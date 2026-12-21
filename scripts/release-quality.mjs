// Publication accepts only a successful main push run of this exact commit.
// An older green commit, PR check, skipped run or cancelled run cannot release.
export const selectQualityRun = (runs, commit) => runs
  .filter((run) => run.headSha === commit && run.headBranch === "main"
    && run.event === "push" && run.workflowName === "Quality")
  .sort((a, b) => b.databaseId - a.databaseId)[0];

// Push Quality is a short static check. Browser coverage is verified on the
// release Mac, and the complete matrix is available as an explicit audit.
export const waitForQuality = async ({
  commit, readRuns, log = console.log, now = Date.now,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
  timeoutMs = 5 * 60_000, intervalMs = 5_000,
}) => {
  if (!/^[a-f0-9]{40}$/.test(commit)) throw new Error("Expected a full commit SHA.");
  const deadline = now() + timeoutMs;
  let lastState = "";
  while (now() < deadline) {
    const remaining = deadline - now();
    if (remaining <= 0) break;
    const run = selectQualityRun(await readRuns(Math.min(15_000, remaining)), commit);
    if (now() >= deadline) break;
    const state = run ? `attempt ${run.attempt || 1} ${run.status}/${run.conclusion || "pending"}` : "waiting for run";
    if (state !== lastState) {
      log(`Quality ${commit.slice(0, 12)}: ${state}${run ? ` — ${run.url}` : ""}`);
      lastState = state;
    }
    if (run?.status === "completed") {
      if (run.conclusion === "success") return run;
      throw new Error(`Quality ${run.conclusion}: ${run.url}. gh-pages was not updated.`);
    }
    await sleep(Math.min(intervalMs, Math.max(0, deadline - now())));
  }
  throw new Error(`Quality did not succeed within ${timeoutMs / 60_000} minutes. gh-pages was not updated. Resume the same commit with pnpm release --resume ${commit}.`);
};
