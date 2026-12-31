import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { release, tmpdir } from "node:os";
import { chromium, webkit } from "playwright";

const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
export const lifetime = 24 * 60 * 60 * 1000;
export const git = (cwd, args, env = process.env) =>
  execFileSync("git", args, { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trimEnd();

// Snapshot only approved paths. Never touch the real index before the checks.
export function candidateTree(root, files) {
  const dir = mkdtempSync(join(tmpdir(), "portfolio-index-"));
  const env = { ...process.env, GIT_INDEX_FILE: join(dir, "index") };
  try {
    git(root, ["read-tree", "HEAD"], env);
    git(root, ["add", "-A", "--", ...files], env);
    if (git(root, ["diff", "--name-only"], env) || git(root, ["ls-files", "--others", "--exclude-standard"], env)) {
      throw new Error("The release workspace changed outside the approved paths.");
    }
    return git(root, ["write-tree"], env);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

export function requireCleanCandidate(root, commit, tree) {
  if (git(root, ["rev-parse", "HEAD"]) !== commit ||
      git(root, ["rev-parse", "HEAD^{tree}"]) !== tree ||
      git(root, ["status", "--porcelain", "--untracked-files=all"])) {
    throw new Error("The checkout no longer matches the tested candidate.");
  }
}

export function rejectFilteredChecks(env) {
  const filters = Object.keys(env).filter(key =>
    /^(SCROLL_CASES|SCROLL_PROFILES|CASE_NAME|CASE_ENGINE|PORTFOLIO_.*(?:_ORIGIN|_URL|_SCENARIO|_ONLY|_REUSE|_ADDRESSES))$/.test(key) && env[key]);
  if (filters.length) throw new Error("A release requires unfiltered local checks. Unset " + filters.join(", "));
}

// Hash installed code and links, not just requested versions in the lockfile.
function dependencies(root) {
  const base = join(root, "node_modules"), hash = createHash("sha256");
  const entries = readdirSync(base, { recursive: true, withFileTypes: true });
  for (const entry of entries.sort((a,b) => path(a).localeCompare(path(b)))) {
    const file = join(base, path(entry));
    if (entry.isFile()) hash.update(JSON.stringify([path(entry), statSync(file).size])).update(readFileSync(file));
    if (entry.isSymbolicLink()) hash.update(JSON.stringify([path(entry), readlinkSync(file)]));
  }
  function path(e) { return join(e.parentPath, e.name).slice(base.length + 1); }
  return hash.digest("hex");
}

function browserInstallation(engine) {
  const path = engine.executablePath();
  const directory = path.match(/^.*\/(?:chromium|webkit)-\d+(?=\/)/)?.[0];
  if (!directory) throw new Error("Cannot identify local browser installation.");
  const home = engine === chromium ? directory.replace(/\/chromium-/, "/chromium_headless_shell-") : directory;
  // Expire even after a reinstall under the same revision.
  return digest(readdirSync(home, { recursive: true, withFileTypes: true }).filter(e => e.isFile())
    .map(e => {
      const file = join(e.parentPath, e.name), s = statSync(file);
      return [file, s.size, s.mtimeMs, s.ino];
    }).sort());
}

export function environment(root) {
  return digest([process.version, process.arch, process.platform, release(), dependencies(root),
    [chromium, webkit].map(browserInstallation), Intl.DateTimeFormat().resolvedOptions(),
    process.env.NODE_OPTIONS, process.env.PLAYWRIGHT_BROWSERS_PATH, process.env.CI,
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, process.env.PWDEBUG]);
}

export const evidenceRoot = root => resolve(root, git(root, ["rev-parse", "--git-path", "portfolio-checks"]));
export const planKey = ({ base, mode, staticScope, components, matrix, pointAddresses, files }) =>
  digest([base, mode, staticScope, components, matrix, pointAddresses, [...files].sort()]);

// Successful commands have independent receipts. No pass for a failed or
// interrupted command. A fresh pre-commit run always executes every check.
export function receipts(directory, context, now = Date.now) {
  const key = digest(context);
  const dir = join(directory, key);
  const file = id => join(dir, digest(id) + ".json");
  const valid = id => {
    try {
      const record = JSON.parse(readFileSync(file(id), "utf8"));
      const age = now() - record.time;
      return record.key === key && record.id === id && record.status === "pass"
        && Number.isSafeInteger(record.time) && age >= 0 && age < lifetime;
    } catch { return false; }
  };
  function save(id, time) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const temp = file(id) + "." + randomUUID();
    writeFileSync(temp, JSON.stringify({ key, id, status: "pass", time }), { mode: 0o600, flag: "wx" });
    renameSync(temp, file(id));
  }
  return {
    dir, valid, save,
    async check(id, run, verify) {
      if (valid(id)) {
        console.log("✓ Reusing local pass for this exact candidate: " + id);
        return;
      }
      rmSync(file(id), { force: true });
      verify();
      await run();
      verify();
      save(id, now());
    },
  };
}
