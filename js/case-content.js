const requests = new Map();
const records = new Map();
const emptyRecord = {};
let links, search;

// Start the role typeface with the deep link, before the reader is mounted.
if (typeof document !== "undefined" && new URLSearchParams(location.search).has("point")) {
  document.fonts.load("1em Rene").catch(() => {});
}

// A failed card must not invalidate another card or the search index.
const fetchJson = url => {
  if (requests.has(url)) return requests.get(url);
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), 10_000);
  const request = fetch(url, { signal: controller.signal }).then(response => {
    if (!response.ok) throw new Error("Case data unavailable");
    return response.json();
  }).catch(error => {
    requests.delete(url);
    throw error;
  }).finally(() => clearTimeout(deadline));
  requests.set(url, request);
  return request;
};

export const getCaseLinks = () => links;
export const getCaseContent = id => records.get(id) || (links && !links.versions[id] ? emptyRecord : undefined);

export async function loadCaseContent(id) {
  links ??= await fetchJson(import.meta.resolve("./case-content.json"));
  if (!id || getCaseContent(id)) return;
  const path = "./cases/" + id + ".json?v=" + links.versions[id];
  const data = await fetchJson(new URL(path, import.meta.url).href);
  if (records.has(id)) return;
  if (data.study) document.getElementById("light-study").innerHTML = data.study;
  records.set(id, data);
}

export const normalizeSearch = (value) => String(value || "")
  .toLocaleLowerCase("ru")
  .replaceAll("ё", "е")
  .replace(/[^a-zа-я0-9]+/gi, " ")
  .trim();

export const getCaseSearch = () => search;
export async function loadCaseSearch() {
  search ??= await fetchJson(import.meta.resolve("./case-search.json"));
  return search;
}
