// A one-candidate LaunchAgent. Keep the local gate on the release Mac, outside
// Documents (unavailable to launchd), and never write tokens to a job file.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { evidenceRoot, git, lifetime, requireCleanCandidate } from "./release-evidence.mjs";
import { selectQualityRun } from "./release-quality.mjs";

const remote = "https://github.com/anton-gorokhovatsky/design.git";
const service = "gui/" + process.getuid?.();
const folder = join(homedir(), "Library/Application Support/gorokhovatsky.tech/releases");
const location = sha => {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error("Expected a full commit SHA.");
  const label = "tech.gorokhovatsky.release." + sha;
  const dir = join(folder, sha);
  return { dir, label, clone: join(dir, "checkout"), state: join(dir, "state.json"),
    plist: join(homedir(), "Library/LaunchAgents", label + ".plist") };
};

export function agentDefinition(sha, node, path, locale) {
  const { label, dir, clone } = location(sha);
  const xml = s => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict>' +
    '<key>Label</key><string>' + label + '</string><key>ProgramArguments</key><array>' +
    [node, join(clone, "scripts/release-background.mjs"), "--tick", sha].map(x => "<string>" + xml(x) + "</string>").join("") +
    '</array><key>WorkingDirectory</key><string>' + xml(clone) + '</string>' +
    '<key>RunAtLoad</key><true/><key>StartInterval</key><integer>60</integer>' +
    '<key>EnvironmentVariables</key><dict>' +
    Object.entries({ PATH: path, HOME: homedir(), LANG: locale, GH_PROMPT_DISABLED: "1", GIT_TERMINAL_PROMPT: "0" })
      .map(([key, value]) => '<key>' + key + '</key><string>' + xml(value) + '</string>').join("") +
    '</dict><key>StandardOutPath</key><string>' + xml(join(dir, 'release.log')) + '</string>' +
    '<key>StandardErrorPath</key><string>' + xml(join(dir, 'errors.log')) + '</string></dict></plist>\n';
}

function verifyOrigin(root) {
  for (const flags of [[], ["--push"]]) {
    if (git(root, ["remote", "get-url", ...flags, "--all", "origin"]) !== remote) {
      throw new Error("Unexpected portfolio remote.");
    }
  }
}

function save(path, state) {
  writeFileSync(path + ".tmp", JSON.stringify(state) + "\n", { mode: 0o600 });
  renameSync(path + ".tmp", path);
}

export function enqueue(root, commit, base, tree) {
  if (process.platform !== "darwin") throw new Error("Background releases require the release Mac.");
  const { dir, clone, state, plist } = location(commit);
  requireCleanCandidate(root, commit, tree);
  verifyOrigin(root);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  mkdirSync(dir, { mode: 0o700 }); // exclusive, never overwrite a live watcher
  let installed = false;
  try {
    git(root, ["clone", "--local", "--no-checkout", "--", root, clone]);
    git(clone, ["remote", "set-url", "origin", remote]);
    git(clone, ["checkout", "--detach", commit]);
    cpSync(join(root, "node_modules"), join(clone, "node_modules"), { recursive: true, verbatimSymlinks: true });
    if (existsSync(evidenceRoot(root))) cpSync(evidenceRoot(root), evidenceRoot(clone), { recursive: true });
    requireCleanCandidate(clone, commit, tree);
    save(state, { commit, base, tree, expires: Date.now() + lifetime, status: "waiting" });
    mkdirSync(dirname(plist), { recursive: true });
    const path = [dirname(process.execPath), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin", "/usr/sbin", "/sbin"].join(":");
    writeFileSync(plist, agentDefinition(commit, process.execPath, path, process.env.LANG || "en_US.UTF-8"),
      { flag: "wx", mode: 0o600 });
    installed = true;
    execFileSync("/usr/bin/plutil", ["-lint", plist]);
    execFileSync("/bin/launchctl", ["bootstrap", service, plist]);
  } catch (error) {
    if (installed) rmSync(plist, { force: true });
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
  console.log("Background release pending, not yet published. Status and logs: " + dir);
}

// A tick can only promote the pinned SHA. A restart during promotion is
// resolved by checking remote refs, never by blindly repeating a push.
export function decision(job, refs, runs, pages, now = Date.now()) {
  if (job.status !== "waiting" || now >= job.expires || !Number.isSafeInteger(job.expires)) return "stop";
  if (refs.main !== job.commit || ![job.base, job.commit].includes(refs["gh-pages"])
      || pages?.source?.branch !== "gh-pages" || pages.source.path !== "/" || pages.cname !== "gorokhovatsky.tech") return "stop";
  const run = selectQualityRun(runs, job.commit);
  if (run?.status !== "completed") return "wait";
  return run.conclusion === "success" ? "resume" : "stop";
}

function tick(sha) {
  const { dir, label, clone, state, plist } = location(sha);
  const job = JSON.parse(readFileSync(state, "utf8"));
  const finish = status => {
    save(state, { ...job, status, finished: Date.now() });
    rmSync(plist, { force: true });
    if (status === "verified") {
      process.chdir(dir);
      rmSync(clone, { recursive: true, force: true });
    }
    execFileSync("/bin/launchctl", ["bootout", service + "/" + label]);
  };
  if (job.commit !== sha || job.status !== "waiting" || Date.now() >= job.expires) return finish("stopped");
  try {
    verifyOrigin(clone);
    requireCleanCandidate(clone, sha, job.tree);
  } catch (error) { console.error(error.message); return finish("stopped"); }
  const read = (cmd, args) => execFileSync(cmd, args, { cwd: clone, encoding: "utf8", timeout: 20000 });
  let action;
  try {
    const refs = Object.fromEntries(read("git", ["ls-remote", "origin", "refs/heads/main", "refs/heads/gh-pages"])
      .trim().split("\n").map(line => line.split(/\s+refs\/heads\//).reverse()));
    const pages = JSON.parse(read("gh", ["api", "repos/{owner}/{repo}/pages"]));
    const runs = JSON.parse(read("gh", qualityArgs(sha)));
    action = decision(job, refs, runs, pages);
  } catch (error) { console.error(new Date(), "Cannot read GitHub. Retrying.", error.message); return; }
  if (action === "wait") return;
  if (action === "stop") return finish("stopped");
  try {
    execFileSync(process.execPath, ["scripts/release.mjs", "--resume", sha], {
      cwd: clone, stdio: "inherit", env: { ...process.env, RELEASE_EXPECTED_BASE: job.base, RELEASE_EXPIRES: String(job.expires) },
    });
  } catch { return finish("needs-review"); }
  finish("verified");
}

export const qualityArgs = sha => [
  "run", "list", "--workflow", "quality.yml", "--branch", "main",
  "--event", "push", "--commit", sha, "--limit", "10",
  "--json", "databaseId,attempt,headSha,headBranch,event,workflowName,status,conclusion,url",
];

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , command, sha] = process.argv;
  const { state, plist, label } = location(sha);
  if (command === "--tick") tick(sha);
  else if (command === "--status") console.log(readFileSync(state, "utf8").trim());
  else if (command === "--cancel") {
    const job = JSON.parse(readFileSync(state, "utf8"));
    if (job.status !== "waiting") throw new Error("No pending release.");
    execFileSync("/bin/launchctl", ["bootout", service + "/" + label]);
    rmSync(plist, { force: true });
    save(state, { ...job, status: "cancelled" });
  } else throw new Error("Use --status or --cancel followed by the full SHA.");
}
