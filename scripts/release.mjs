#!/usr/bin/env node

import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { waitForQuality } from "./release-quality.mjs";
import { readPublishedVersion, prepareSiteVersion, verifyCandidateVersion } from "./release-version.mjs";
import { onlyIndependentChecks, localScopeFor, localBrowserChecksFor } from "./check-profiles.mjs";
import { getPublicationAssets } from "./publication-assets.mjs";
import { planRelease, requireReleaseBase } from "./release-scope.mjs";
import {
  syncRuntimeAssetVersions,
  verifyRuntimeAssetVersions,
} from "./cache-versions.mjs";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptDirectory, "..");
const defaultPublicUrl = "https://gorokhovatsky.tech/";
const forbiddenReleasePaths = [
  ".DS_Store",
  ".qa-artifacts/",
  "artifacts/",
  "test-results/",
];

const fail = (message) => {
  console.error(`\nRelease stopped: ${message}`);
  process.exit(1);
};

const run = (
  command,
  args,
  {
    capture = false,
    label = `${command} ${args.join(" ")}`,
  } = {},
) => new Promise((resolveRun, rejectRun) => {
  if (label) console.log(`\n→ ${label}`);
  const child = spawn(command, args, {
    cwd: projectRoot,
    env: process.env,
    stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
  });
  let stdout = "";
  let stderr = "";

  if (capture) {
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
  }

  child.once("error", rejectRun);
  child.once("close", (status) => {
    if (status !== 0) {
      rejectRun(new Error(
        `${label} failed with exit ${status}`
        + (stderr.trim() ? `\n${stderr.trim()}` : ""),
      ));
      return;
    }

    resolveRun({ stdout, stderr });
  });
});

const parseArguments = () => {
  const args = process.argv.slice(2);
  const options = {
    files: [],
    message: "",
    publicUrl: defaultPublicUrl,
    resume: "",
    includeUnpublished: false,
  };

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];

    if (argument === "--message" || argument === "-m") {
      options.message = args[index + 1] || "";
      index += 1;
    } else if (argument === "--file" || argument === "-f") {
      options.files.push(args[index + 1] || "");
      index += 1;
    } else if (argument === "--resume") {
      options.resume = args[index + 1] || "";
      index += 1;
    } else if (argument === "--include-unpublished") {
      options.includeUnpublished = true;
    } else if (argument === "--url") {
      options.publicUrl = args[index + 1] || "";
      index += 1;
    } else {
      fail(`unknown argument "${argument}".`);
    }
  }

  options.files = [...new Set(options.files.filter(Boolean))];
  return options;
};

const readGitLines = async (args) => {
  const { stdout } = await run("git", args, {
    capture: true,
    label: `git ${args.join(" ")}`,
  });
  return stdout
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter(Boolean);
};

const normalizeStatusPath = (line) => {
  const path = line.slice(3).trim();
  const renameTarget = path.includes(" -> ") ? path.split(" -> ").at(-1) : path;
  return renameTarget.replace(/^"|"$/g, "");
};

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

const getLocalRuntimeAssets = plan => getPublicationAssets(projectRoot, plan);

const fetchPublishedAsset = url => fetch(url, {
  // Check the encoding used by browsers against the regular public cache.
  headers: { "accept-encoding": "gzip" },
  signal: AbortSignal.timeout(12000),
});

const verifyPublicRelease = async (publicUrl, commit, localRuntime) => {
  const deadline = Date.now() + 240000;
  const releaseUrl = new URL(publicUrl);
  let lastDifference = "production HTML is not available yet";

  console.log(`\n→ Waiting for Pages at ${releaseUrl}`);

  while (Date.now() < deadline) {
    try {
      const response = localRuntime.htmlHash === null ? null : await fetchPublishedAsset(releaseUrl);
      if (response && !response.ok) {
        lastDifference = `HTTP ${response.status}`;
      } else {
        const publicHtml = response ? await response.text() : "";
        const publicHtmlHash = sha256(publicHtml);
        const localRuntimeReferences = localRuntime.htmlHash === null ? [] : localRuntime.assets.filter(asset => asset.linked).map(({ reference }) => reference);
        const missingReferences = localRuntimeReferences.filter((reference) => (
          !publicHtml.includes(reference)
        ));

        if (localRuntime.htmlHash !== null && publicHtmlHash !== localRuntime.htmlHash) {
          lastDifference = "production HTML is still stale";
        } else if (missingReferences.length > 0) {
          lastDifference = `missing runtime references: ${missingReferences.join(", ")}`;
        } else {
          const mismatchedAssets = [];

          for (const asset of localRuntime.assets) {
            const assetUrl = new URL(asset.reference, releaseUrl);
            const assetResponse = await fetchPublishedAsset(assetUrl);
            const bytes = Buffer.from(await assetResponse.arrayBuffer());

            const moduleHeadersValid = !asset.module || (
              /javascript/.test(assetResponse.headers.get("content-type") || "")
              && assetResponse.headers.get("access-control-allow-origin") === "*"
            );
            if (!assetResponse.ok || sha256(bytes) !== asset.hash || !moduleHeadersValid) {
              mismatchedAssets.push(`${asset.path} (HTTP ${assetResponse.status}, ${bytes.length} bytes)`);
            }
          }

          if (mismatchedAssets.length === 0) {
            console.log(
              `✓ Pages serves ${localRuntime.assets.length} exact runtime assets from ${commit.slice(0, 12)}.`,
            );
            return;
          }

          lastDifference = `stale runtime assets: ${mismatchedAssets.join(", ")}`;
        }
      }
    } catch (error) {
      lastDifference = error instanceof Error ? error.message : String(error);
    }

    await new Promise((resolveDelay) => {
      setTimeout(resolveDelay, 5000);
    });
  }

  fail(`Pages did not converge to the release within 4 minutes (${lastDifference}).`);
};

const verifyRemoteBranches = async (commit) => {
  const branchLines = await readGitLines([
    "ls-remote",
    "--heads",
    "origin",
    "refs/heads/main",
    "refs/heads/gh-pages",
  ]);
  const branchCommits = new Map(branchLines.map((line) => {
    const [hash, reference] = line.split(/\s+/);
    return [reference, hash];
  }));
  const mismatchedBranches = [
    "refs/heads/main",
    "refs/heads/gh-pages",
  ].filter((reference) => branchCommits.get(reference) !== commit);

  if (mismatchedBranches.length > 0) {
    fail(
      `remote branches do not point to ${commit.slice(0, 12)}: `
      + mismatchedBranches.join(", "),
    );
  }

  console.log(`✓ main and gh-pages point to ${commit.slice(0, 12)}.`);
};

const publishedVersion = pendingCommit => readPublishedVersion({
  pendingCommit,
  readApi: async endpoint => JSON.parse((await run("gh", ["api", `repos/{owner}/{repo}/${endpoint}`], {
    capture: true, label: "Read successful Pages publication for the site version",
  })).stdout),
  readHtml: async commit => (await run("git", ["show", `${commit}:index.html`], { capture: true })).stdout,
});
const fetchPublishedBaseline = () => run("git", ["fetch", "origin", "gh-pages:refs/remotes/origin/gh-pages"], {
  label: "Read the published baseline before assembling the release",
});
const ensureMainCandidate = async commit => {
  const [remoteMain] = await readGitLines(["ls-remote", "origin", "refs/heads/main"]);
  if (remoteMain?.split(/\s+/)[0] !== commit) {
    throw new Error("main changed during verification; refusing to publish an older commit.");
  }
};
const readQualityApi = async path => JSON.parse((await run("gh", ["api", `repos/{owner}/{repo}/${path}`], {
  capture: true, label: "",
})).stdout);

const publishVerifiedCommit = async (commit, publicUrl, localRuntime, plan, resume = false) => {
  await waitForQuality({
    commit,
    resume,
    matrix: plan.matrix.include,
    readJobs: quality => readQualityApi(`actions/runs/${quality.databaseId}/attempts/${quality.attempt || 1}/jobs?per_page=100`),
    readAnnotations: jobId => readQualityApi(`check-runs/${jobId}/annotations?per_page=100`),
    cancelRun: async (quality, job) => {
      await ensureMainCandidate(commit);
      const current = await readQualityApi(`actions/jobs/${job.id}`);
      if (current.status !== "queued" || current.runner_id || current.runner_name || current.steps?.length !== 0) return false;
      await run("gh", ["run", "cancel", String(quality.databaseId)], { label: "Release the unassigned Mac request" });
      return true;
    },
    retryRun: async (quality, job) => {
      await ensureMainCandidate(commit);
      await run("gh", ["run", "rerun", ...(job ? ["--job", String(job.id)] : [String(quality.databaseId)])]);
    },
    readRuns: async () => {
      const { stdout } = await run("gh", [
        "run", "list", "--workflow", "quality.yml", "--branch", "main",
        "--event", "push", "--commit", commit, "--limit", "10",
        "--json", "databaseId,attempt,headSha,headBranch,event,workflowName,status,conclusion,url",
      ], { capture: true, label: "" });
      return JSON.parse(stdout);
    },
  });
  const candidateHtml = (await run("git", ["show", `${commit}:index.html`], { capture: true })).stdout;
  verifyCandidateVersion(candidateHtml, commit, await publishedVersion(commit));
  await ensureMainCandidate(commit);
  // The main refspec is a no-op on the expected SHA. If Git discovers a
  // different main tip, its rejected lease also aborts the Pages update.
  await run("git", [
    "push", "--atomic", `--force-with-lease=refs/heads/main:${commit}`, "origin",
    `${commit}:refs/heads/main`, `${commit}:refs/heads/gh-pages`,
  ], { label: "Publish the exact Quality-approved commit" });
  await verifyRemoteBranches(commit);
  await verifyPublicRelease(publicUrl, commit, localRuntime);
  if (localBrowserChecksFor(plan).length || (resume && !onlyIndependentChecks(plan))) {
    await run(process.execPath, ["scripts/check-release-preflight.mjs", `--public-map=${publicUrl}`], {
      label: "Open the published map in Chromium and WebKit",
    });
  }
};

const options = parseArguments();
if (options.resume) {
  const [head] = await readGitLines(["rev-parse", "HEAD"]);
  const status = await readGitLines(["status", "--porcelain=v1", "--untracked-files=all"]);
  if (options.files.length || options.message || options.includeUnpublished || status.length || options.resume !== head) {
    fail("--resume requires the exact current commit, a clean checkout, and no --file/--message.");
  }
  try {
    await fetchPublishedBaseline();
    const plan = planRelease({ projectRoot, target: head });
    if (!onlyIndependentChecks(plan)) verifyRuntimeAssetVersions(projectRoot);
    await publishVerifiedCommit(head, options.publicUrl, getLocalRuntimeAssets(plan), plan, true);
    console.log(`\nRelease complete: ${head}`);
    process.exit(0);
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }
}
if (!options.message.trim()) {
  fail("provide a commit message with --message.");
}
if (options.files.length === 0) {
  fail("provide each intended release file with --file.");
}

const branch = (await readGitLines(["branch", "--show-current"]))[0] || "";
if (branch !== "main") {
  fail(`current branch is "${branch || "(detached)"}", expected "main".`);
}

const initialStatusLines = await readGitLines([
  "status",
  "--porcelain=v1",
  "--untracked-files=all",
]);
const initialChangedPaths = initialStatusLines.map(normalizeStatusPath);
const initialUnexpectedPaths = initialChangedPaths.filter(
  (path) => !options.files.includes(path),
);
const initialMissingPaths = options.files.filter((path) => (
  path !== "index.html" && !initialChangedPaths.includes(path)
));
const initialForbiddenPaths = initialChangedPaths.filter((path) => (
  forbiddenReleasePaths.some((prefix) => path === prefix || path.startsWith(prefix))
));

if (initialUnexpectedPaths.length > 0) {
  fail(
    `working tree has changes outside the release scope: `
    + `${initialUnexpectedPaths.join(", ")}.`,
  );
}
if (initialMissingPaths.length > 0) {
  fail(`release files are not changed: ${initialMissingPaths.join(", ")}.`);
}
if (initialForbiddenPaths.length > 0) {
  fail(`QA artifacts cannot be released: ${initialForbiddenPaths.join(", ")}.`);
}

let cacheUpdate;

try {
  await run("gh", ["auth", "status"], { capture: true, label: "Verify GitHub CLI access for the Quality barrier" });
} catch (error) {
  fail("GitHub Quality cannot be verified: " + (error instanceof Error ? error.message : String(error)));
}

try {
  await fetchPublishedBaseline();
  requireReleaseBase(planRelease({ projectRoot, target: "HEAD" }), options.includeUnpublished);
  const versionUpdate = prepareSiteVersion(projectRoot, await publishedVersion());
  console.log(`\nSite version: ${versionUpdate.version}`);
  for (const path of versionUpdate.changedPaths) if (!options.files.includes(path)) options.files.push(path);
  cacheUpdate = onlyIndependentChecks(planRelease({ projectRoot })) ? { changedPaths: [] } : syncRuntimeAssetVersions(projectRoot);
} catch (error) {
  fail(
    error instanceof Error ? error.message : String(error),
  );
}

for (const path of cacheUpdate.changedPaths) {
  if (!options.files.includes(path)) {
    options.files.push(path);
    console.log(`\n✓ Added automatic cache manifest update: ${path}.`);
  }
}

const statusLines = await readGitLines([
  "status",
  "--porcelain=v1",
  "--untracked-files=all",
]);
const changedPaths = statusLines.map(normalizeStatusPath);
const unexpectedPaths = changedPaths.filter((path) => !options.files.includes(path));
const missingPaths = options.files.filter((path) => !changedPaths.includes(path));
const forbiddenPaths = changedPaths.filter((path) => (
  forbiddenReleasePaths.some((prefix) => path === prefix || path.startsWith(prefix))
));

if (unexpectedPaths.length > 0) {
  fail(`working tree has changes outside the release scope: ${unexpectedPaths.join(", ")}.`);
}
if (missingPaths.length > 0) {
  fail(`release files are not changed: ${missingPaths.join(", ")}.`);
}
if (forbiddenPaths.length > 0) {
  fail(`QA artifacts cannot be released: ${forbiddenPaths.join(", ")}.`);
}

console.log("\nRelease scope:");
options.files.forEach((path) => console.log(`- ${path}`));

try {
  await run(
    "git",
    ["push", "--dry-run", "origin", "HEAD:main", "HEAD:gh-pages"],
    { label: "Verify the real GitHub push path" },
  );
  const plan = planRelease({ projectRoot });
  console.log(`\nRelease checks: ${plan.mode}. ${plan.reason}`);
  console.log(`Browser jobs: ${plan.matrix.include.length}; checks: ${[...new Set(plan.matrix.include.flatMap(job => job.checks.split(",")))].join(", ") || "none"}.`);
  // Check affected receivers before staging; the full selected matrix stays in Quality.
  await run(process.execPath, ["scripts/check-project.mjs", `--scope=${localScopeFor(plan)}`], {
    label: `Run the selected local preflight: ${localScopeFor(plan)}`,
  });
  const browserSmoke = localBrowserChecksFor(plan);
  if (browserSmoke.length) {
    await run(process.execPath, ["scripts/check-release-preflight.mjs", `--checks=${browserSmoke.join(",")}`], {
      label: `Run local browser preflight: ${browserSmoke.join(", ")}`,
    });
  }
  if (!onlyIndependentChecks(plan)) verifyRuntimeAssetVersions(projectRoot);
  console.log("\n✓ The selected publication assets are ready.");
  await run("git", ["add", "--", ...options.files], {
    label: "Stage the approved release scope",
  });

  const stagedPaths = await readGitLines(["diff", "--cached", "--name-only"]);
  const stagedOutsideScope = stagedPaths.filter((path) => !options.files.includes(path));
  if (stagedOutsideScope.length > 0) {
    fail(`staged changes escaped the release scope: ${stagedOutsideScope.join(", ")}.`);
  }

  await run("git", ["commit", "-m", options.message.trim()], {
    label: "Create the release commit",
  });
  const [commit] = await readGitLines(["rev-parse", "HEAD"]);
  const localRuntime = getLocalRuntimeAssets(plan);

  await run("git", ["push", "origin", `${commit}:refs/heads/main`], {
    label: "Send the candidate to Quality without changing production",
  });
  await publishVerifiedCommit(commit, options.publicUrl, localRuntime, plan);

  console.log(`\nRelease complete: ${commit}`);
  console.log(options.publicUrl);
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
