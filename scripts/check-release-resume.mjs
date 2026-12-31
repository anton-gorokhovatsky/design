import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { candidateTree, evidenceRoot, git, lifetime, planKey, receipts, rejectFilteredChecks, requireCleanCandidate } from "./release-evidence.mjs";
import { browserOutput, expiredOutputs } from "./release-artifacts.mjs";
import { agentDefinition, decision } from "./release-background.mjs";

const root = mkdtempSync(join(tmpdir(), "portfolio-release-test-"));
try {
  const repo = (...args) => git(root, args);
  repo("init", "-q");
  repo("config", "user.name", "Local QA");
  repo("config", "user.email", "qa@example.invalid");
  repo("config", "commit.gpgsign", "false");
  const output = join(root, "test.txt");
  writeFileSync(output, "first");
  repo("add", "test.txt");
  repo("commit", "-qm", "baseline");
  const base = repo("rev-parse", "HEAD");
  writeFileSync(output, "second");
  const tree = candidateTree(root, ["test.txt"]);
  assert.equal(repo("diff", "--cached", "--name-only"), "");
  writeFileSync(join(root, "extra"), "unexpected");
  assert.throws(() => candidateTree(root, ["test.txt"]), /outside/);
  rmSync(join(root, "extra"));
  repo("commit", "-qam", "candidate");
  const commit = repo("rev-parse", "HEAD");
  requireCleanCandidate(root, commit, tree);
  writeFileSync(output, "third");
  assert.throws(() => requireCleanCandidate(root, commit, tree), /tested candidate/);
  writeFileSync(output, "second");
  const verify = () => requireCleanCandidate(root, commit, tree);
  const plan = { base, files: ["z", "a"], components: ["check:scroll-edges"], matrix: { include: [] } };
  assert.equal(planKey(plan), planKey({ ...plan, files: ["a", "z"] }));
  for (const change of [{ base: commit }, { files: [] }, { components: [] }, { matrix: {} }, { staticScope: "copy" }]) {
    assert.notEqual(planKey(plan), planKey({ ...plan, ...change }));
  }
  for (const key of ["SCROLL_PROFILES", "SCROLL_CASES", "PORTFOLIO_UI_SCENARIO", "PORTFOLIO_SCROLL_ORIGIN", "PORTFOLIO_POINT_ADDRESSES"]) {
    assert.throws(() => rejectFilteredChecks({ [key]: "test" }), /unfiltered/);
  }

  let time = 123, runs = 0;
  const context = { commit, tree, env: "initial", plan: planKey(plan) };
  const open = (change = {}) => receipts(evidenceRoot(root), { ...context, ...change }, () => time);
  const id = "webkit/scroll-edges", run = async () => { runs++; };
  await open().check(id, run, verify);
  await open().check(id, run, verify);
  assert.equal(runs, 1);
  for (const change of [{ commit: base }, { tree: "other" }, { env: "new" }, { plan: "other" }]) {
    assert.equal(open(change).valid(id), false);
  }
  await assert.rejects(open().check("chromium/scroll-edges", async () => { throw new Error("failed"); }, verify), /failed/);
  assert.equal(open().valid("chromium/scroll-edges"), false);
  assert.equal(open().valid(id), true);
  const transient = "chromium/dirty-tree";
  await assert.rejects(open().check(transient, async () => writeFileSync(output, "changed"), verify), /tested candidate/);
  writeFileSync(output, "second");
  assert.equal(open().valid(transient), false, "A restored checkout cannot reuse a dirty run");
  time--;
  assert.equal(open().valid(id), false);
  time += lifetime + 1;
  assert.equal(open().valid(id), false);
  await open().check(id, run, verify);
  const path = join(open().dir, readdirSync(open().dir)[0]);
  const record = JSON.parse(readFileSync(path, "utf8"));
  writeFileSync(path, JSON.stringify({ ...record, status: "failed" }));
  assert.equal(open().valid(id), false);
  writeFileSync(path, "{");
  await open().check(id, run, verify);
  assert.equal(runs, 3);

  const env = {};
  const finish = browserOutput(root, env);
  const capture = join(env.PORTFOLIO_UI_ARTIFACT_DIR, "sample.png");
  writeFileSync(capture, "fixture");
  const twoWeeks = 14 * 86400000;
  assert.deepEqual(expiredOutputs(root, time + twoWeeks), []); // incomplete
  finish(time);
  assert.deepEqual(expiredOutputs(root, time + twoWeeks - 1), []);
  assert.deepEqual(expiredOutputs(root, time + twoWeeks), [env.PORTFOLIO_UI_ARTIFACT_DIR]);
  writeFileSync(capture, "changed");
  assert.deepEqual(expiredOutputs(root, time + twoWeeks), []);
  assert.equal(browserOutput(root, { PORTFOLIO_UI_ARTIFACT_DIR: root }), undefined);
  const pages = { source: { branch: "gh-pages", path: "/" }, cname: "gorokhovatsky.tech" };
  const job = { commit, base, status: "waiting", expires: time + lifetime };
  const refs = { main: commit, "gh-pages": base };
  const green = { workflowName: "Quality", event: "push", headBranch: "main", headSha: commit,
    databaseId: 1, status: "completed", conclusion: "success" };
  const decide = (runs, tips = refs, candidate = job) => decision(candidate, tips, runs, pages, time);
  assert.equal(decide([]), "wait");
  assert.equal(decide([{ ...green, event: "pull_request" }]), "wait");
  assert.equal(decide([{ ...green, headSha: base }]), "wait");
  assert.equal(decide([green, { ...green, databaseId: 2, status: "queued" }]), "wait");
  assert.equal(decide([{ ...green, conclusion: "cancelled" }]), "stop");
  assert.equal(decide([green], { ...refs, main: base }), "stop");
  assert.equal(decide([green], { ...refs, "gh-pages": "elsewhere" }), "stop");
  assert.equal(decide([green], refs, { ...job, expires: time }), "stop");
  assert.equal(decide([green], refs, { ...job, status: "cancelled" }), "stop");
  assert.equal(decision(job, refs, [green], { ...pages, cname: "elsewhere" }, time), "stop");
  assert.equal(decide([green]), "resume");
  const xml = agentDefinition(commit, "/bin/node", "/a&b", "C");
  assert(xml.includes("StartInterval") && xml.includes("/a&amp;b") && xml.includes(commit));
  assert(!xml.includes("LaunchOnlyOnce") && !xml.includes("TOKEN"));
  assert.throws(() => agentDefinition("../../", "/bin/node", "/bin", "C"), /SHA/);
  console.log("PASS resume: unchanged tree, full plan, local receipts, queued and stale releases.");
} finally { rmSync(root, { recursive: true, force: true }); }
