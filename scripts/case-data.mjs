import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { normalizeSearch } from "../js/case-content.js";
import { mapItems } from "../js/map-data.js";
import { caseFiles } from "./runtime-files.mjs";

const fields = ["task", "role", "idea", "result", "feature", "conclusion", "details",
  "weather", "timePreview", "technical", "keywords"];

export function readCases(root) {
  return Object.fromEntries(caseFiles.map(path => {
    const id = path.slice("js/cases/".length, -5);
    const record = JSON.parse(readFileSync(join(root, path), "utf8"));
    if (!/^[a-z0-9-]+$/.test(id) || !record || !Object.keys(record).length
      || Object.keys(record).some(key => !["description", "evidence", "figures", "study"].includes(key))) {
      throw new Error("Invalid case record: " + path);
    }
    return [id, record];
  }));
}

// Both outputs are derived. A text edit belongs only in the point's own file.
export function syncCaseData(root, versions, write = false) {
  const links = JSON.parse(readFileSync(join(root, "js/case-links.json"), "utf8"));
  const summaries = new Map(mapItems.map(({ id, description }) => [id, normalizeSearch(description)]));
  const hashes = {}, search = {}, changed = [];
  for (const [id, record] of Object.entries(readCases(root))) {
    hashes[id] = versions.get("js/cases/" + id + ".json");
    const text = normalizeSearch([record.description, ...fields.map(key => record.evidence?.[key])].join(" "));
    // The map already searches the summary immediately before this field.
    const prefix = summaries.get(id);
    const extra = prefix && text.startsWith(prefix + " ") ? text.slice(prefix.length + 1) : text;
    if (extra) search[id] = extra;
  }
  for (const [file, value] of [["js/case-content.json", { ...links, versions: hashes }], ["js/case-search.json", search]]) {
    const path = join(root, file);
    const source = JSON.stringify(value) + "\n";
    if (existsSync(path) && readFileSync(path, "utf8") === source) continue;
    if (!write) throw new Error(file + " is stale. Run pnpm cache.");
    writeFileSync(path, source);
    changed.push(file);
  }
  return changed;
}
