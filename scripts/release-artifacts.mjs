// Only successful, untouched browser output made by this script can age out.
// A user's capture directory and failed checks remain outside rotation.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const retention = 14 * 86400000;
const marker = ".checked.json";
const parent = root => join(root, ".qa-artifacts", "releases");

function contents(directory) {
  const hash = createHash("sha256");
  for (const path of readdirSync(directory, { recursive: true }).sort()) {
    if (path === marker) continue;
    const file = join(directory, path), stat = lstatSync(file);
    if (stat.isDirectory()) continue;
    if (!stat.isFile() || !/\.(png|jpe?g|json|webm)$/i.test(file)) return null;
    hash.update(JSON.stringify([path, stat.size])).update(readFileSync(file));
  }
  return hash.digest("hex");
}

export function browserOutput(root, env = process.env) {
  if (env.PORTFOLIO_UI_ARTIFACT_DIR || env.PORTFOLIO_AUDIT_DIR) return;
  mkdirSync(parent(root), { recursive: true });
  const dir = mkdtempSync(join(parent(root), "run-"));
  env.PORTFOLIO_UI_ARTIFACT_DIR = env.PORTFOLIO_AUDIT_DIR = dir;
  return (now = Date.now()) => {
    const hash = contents(dir);
    if (hash) writeFileSync(join(dir, marker), JSON.stringify({ hash, finished: now }), { flag: "wx" });
  };
}

export function expiredOutputs(root, now = Date.now()) {
  const base = parent(root);
  if (!existsSync(base) || lstatSync(base).isSymbolicLink() || lstatSync(join(root, ".qa-artifacts")).isSymbolicLink()) return [];
  return readdirSync(base, { withFileTypes: true }).filter(item => item.isDirectory() && /^run-[a-zA-Z0-9]{6}$/.test(item.name))
    .map(item => join(base, item.name)).filter(dir => {
      try {
        const file = join(dir, marker);
        if (!lstatSync(file).isFile()) return false;
        const { hash, finished } = JSON.parse(readFileSync(file, "utf8"));
        return Number.isSafeInteger(finished) && now - finished >= retention && !!hash && contents(dir) === hash;
      } catch { return false; }
    });
}

export function rotateOutputs(root) {
  if (process.platform !== "darwin") return;
  for (const dir of expiredOutputs(root)) {
    execFileSync("/usr/bin/osascript", ["-l", "JavaScript", "-e",
      'ObjC.import("Foundation"); function run(argv) { if (!$.NSFileManager.defaultManager.trashItemAtURLResultingItemURLError($.NSURL.fileURLWithPath(argv[0]), null, null)) throw Error("Cannot move checks to Trash"); }',
      dir]);
  }
}
