import assert from "node:assert/strict";
import {test} from "node:test";
import aiHosts from "../../extension/data/ai-hosts.js";
import googleSearch from "../../extension/data/google-search-domains.js";
import restricted from "../../extension/data/restricted-pages.js";
import {listFiles} from "../support/strip.js";

const SEARCH_LABEL = "Google Search: AI Overviews / AI Mode, availability varies by country";
const HOST = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;
// Words, colours and permission texts are not lists of rules, so they carry no date.
const UNDATED = ["permissions.js", "theme.js", "words.js"];

const ruleOf = (host) => aiHosts.rules.find((rule) => rule.host === host);

function ruleFaults(rule) {
  const faults = ["product", "aiNamed", "display"]
    .filter((key) => typeof rule[key] !== "string" || rule[key].trim() === "");
  const optional = ["label", "opened"]
    .filter((key) => key in rule && (typeof rule[key] !== "string" || rule[key] === ""));
  const checks = {
    id: rule.id === "host:" + rule.host,
    host: HOST.test(rule.host),
    match: ["exact", "suffix"].includes(rule.match),
    group: ["app", "enabled"].includes(rule.group),
    hostnameConfirmed: typeof rule.hostnameConfirmed === "boolean",
    markers: Array.isArray(rule.markers),
  };
  return [...faults, ...optional, ...Object.keys(checks).filter((key) => !checks[key])];
}

// A prefix ends on a segment boundary by itself, so no path ends with a slash but "/".
function pathFaults(paths) {
  if (!Array.isArray(paths) || paths.length === 0) {
    return ["paths"];
  }
  return paths.filter(({path, match}) => {
    const formed = typeof path === "string" && /^(?:\/[\w.-]+)+$/.test(path);
    return !(match === "exact" && path === "/") && !(formed && ["exact", "prefix"].includes(match));
  }).map(({path}) => String(path));
}

test("E3 path rules are well formed", () => {
  const bad = [{path: "maps", match: "prefix"}, {path: "/maps/", match: "prefix"},
    {path: "/", match: "prefix"}, {path: "/maps?x", match: "exact"}, {path: "/a", match: "suffix"},
    {match: "exact"}];
  assert.deepEqual(pathFaults(bad), ["maps", "/maps/", "/", "/maps?x", "/a", "undefined"]);
  assert.deepEqual([pathFaults([]), pathFaults("/maps")], [["paths"], ["paths"]]);

  const [search, maps] = googleSearch.rules;
  assert.deepEqual(googleSearch.rules.map((rule) => rule.id), ["google-search", "google-maps"]);
  assert.deepEqual(search.paths, [{path: "/", match: "exact"}, {path: "/search", match: "exact"}]);
  assert.deepEqual(maps.paths, [{path: "/maps", match: "prefix"}]);
  for (const rule of googleSearch.rules) {
    assert.deepEqual(pathFaults(rule.paths), [], rule.id);
    assert.deepEqual([rule.group, rule.markers], ["enabled", []], rule.id);
    assert.equal(rule.display, rule.product, rule.id);
    assert.match(rule.source, /^https:\/\//, rule.id);
  }
  // No page read prints /maps on a country host (ADR 0006).
  assert.equal(maps.hostnameConfirmed, false);

  // Google's hosts with a row of their own split by path like all the others.
  const split = aiHosts.rules.filter((rule) => "paths" in rule);
  assert.deepEqual(split.map((rule) => rule.host),
    ["www.google.com", "www.google.co.uk", "www.google.co.in"]);
  for (const rule of split) {
    assert.deepEqual(rule.paths, search.paths, rule.host);
  }
});

test("E3 the Maps words are the same on maps.google.com and under /maps", () => {
  const maps = googleSearch.rules.find((rule) => rule.id === "google-maps");
  const own = ruleOf("maps.google.com");
  assert.deepEqual([own.match, own.group, own.hostnameConfirmed], ["exact", "enabled", false]);
  for (const key of ["display", "label", "opened", "source"]) {
    assert.equal(own[key], maps[key], key);
  }
});

test("E2 the host list has 158 rules with unique ids", () => {
  const good = ruleOf("claude.ai");
  assert.deepEqual(ruleFaults(good), []);
  const bad = {...good, host: "https://claude.ai/", display: " ", label: "", markers: undefined};
  assert.deepEqual(ruleFaults(bad), ["display", "label", "id", "host", "markers"]);

  assert.equal(aiHosts.rules.length, 158);
  assert.equal(new Set(aiHosts.rules.map((rule) => rule.id)).size, 158);
  for (const rule of aiHosts.rules) {
    assert.deepEqual(ruleFaults(rule), [], rule.id);
  }
  assert.equal(aiHosts.rules.filter((rule) => rule.group === "app").length, 88);
  assert.equal(aiHosts.rules.filter((rule) => rule.group === "enabled").length, 70);
});

test("E2 the display name is the product without its trailing parenthesis", () => {
  for (const rule of aiHosts.rules.filter((each) => each.host !== "auth.openai.com")) {
    assert.equal(rule.display, rule.product.replace(/ \([^()]*\)$/, ""), rule.id);
  }
  assert.equal(ruleOf("chatgpt.com").display, "ChatGPT");
});

test("E2 the eleven example hosts are AI apps", () => {
  const hosts = ["chatgpt.com", "claude.ai", "gemini.google.com", "cursor.com", "lovable.dev",
    "replit.com", "app.useorigin.com", "aistudio.google.com", "platform.claude.com", "claude.com",
    "auth.openai.com"];
  assert.deepEqual(hosts.map((host) => ruleOf(host)?.group), hosts.map(() => "app"));
  const openai = ruleOf("auth.openai.com");
  assert.equal(openai.display, "OpenAI");
  assert.equal(openai.opened, "The source names this address only as an OpenAI domain.");
});

test("E2 hosts the source page does not print are flagged", () => {
  assert.equal(aiHosts.rules.filter((rule) => !rule.hostnameConfirmed).length, 56);
  for (const host of ["poe.com", "docs.google.com", "tldv.io", "salesforce.com"]) {
    assert.equal(ruleOf(host).hostnameConfirmed, false, host);
  }
  for (const host of ["chatgpt.com", "mail.google.com", "github.com"]) {
    assert.equal(ruleOf(host).hostnameConfirmed, true, host);
  }
});

test("E3 Gmail and Photos are AI-enabled with their words", () => {
  const gmail = ruleOf("mail.google.com");
  assert.deepEqual([gmail.group, gmail.display, gmail.label],
    ["enabled", "Gmail", "Gemini in Gmail"]);
  assert.equal(gmail.markers.length, 1);
  assert.equal(gmail.markers[0].value, 'button[aria-label*="Ask Gemini"]');

  const photos = ruleOf("photos.google.com");
  assert.deepEqual([photos.group, photos.display, photos.label, photos.opened], [
    "enabled",
    "Google Photos",
    "Google Photos · Ask Photos (may not run on web)",
    "Google Photos has built-in AI (Ask Photos); "
      + "the source does not confirm it runs in this web tab",
  ]);
});

test("E3 no label repeats the place the feature is in", () => {
  // Without a label the row reads "{aiNamed} in {display}".
  const doubled = aiHosts.rules.filter((rule) => rule.group === "enabled" && !rule.label
    && / in /.test(rule.aiNamed));
  assert.deepEqual(doubled.map((rule) => rule.host), []);
});

test("E3 host markers are well formed", () => {
  const markers = aiHosts.rules.flatMap((rule) => rule.markers);
  assert.equal(new Set(markers.map((marker) => marker.id)).size, markers.length);
  for (const marker of markers) {
    assert.equal(marker.kind, "marker");
    assert.equal(marker.match, "selector");
    assert.match(marker.value, /^[a-z][a-z-]*\[[a-z-]+\*="[^"\\]+"\]$/);
  }
});

test("E3 the Google search domain file has 187 entries", () => {
  assert.equal(googleSearch.domains.length, 187);
  assert.equal(new Set(googleSearch.domains).size, 187);
  for (const domain of googleSearch.domains) {
    assert.match(domain, /^\.google(?:\.[a-z]{2,3}){1,2}$/);
  }
  for (const domain of [".google.com", ".google.co.uk", ".google.co.in", ".google.cat"]) {
    assert.ok(googleSearch.domains.includes(domain), domain);
  }
  assert.equal(googleSearch.source, "https://www.google.com/supported_domains");
  assert.equal(googleSearch.retrieved, "2026-12-12");
  const [search] = googleSearch.rules;
  assert.equal(search.label, SEARCH_LABEL);
  assert.equal(search.source, ruleOf("www.google.com").source);
  for (const host of ["www.google.com", "www.google.co.uk", "www.google.co.in"]) {
    assert.equal(ruleOf(host).label, SEARCH_LABEL, host);
  }
});

test("E4 restricted pages are a sourced table", () => {
  assert.deepEqual(restricted.schemes.map((row) => row.scheme),
    ["chrome", "chrome-extension", "file", "about", "data", "blob", "filesystem"]);
  assert.deepEqual(restricted.hosts.map((row) => [row.host, row.match]),
    [["chromewebstore.google.com", "exact"]]);
  for (const row of [...restricted.schemes, ...restricted.hosts, restricted.noAddress]) {
    assert.match(row.source, /^https:\/\//);
  }
});

// A tab that is not a web page makes every reach a minimum unless its scheme has the mark
// or it shows a page of our own (ADR 0005).
test("E6 X11 only the chrome scheme is closed to every extension", () => {
  const rows = [...restricted.schemes, ...restricted.hosts, restricted.noAddress];
  const marked = rows.filter((row) => "closed" in row);
  assert.deepEqual(marked.map((row) => [row.scheme, row.closed]), [["chrome", true]]);
});

test("E11 every data file has the same date", async () => {
  const files = listFiles("extension/data").map((path) => path.split("/").pop())
    .filter((name) => !UNDATED.includes(name));
  assert.ok(files.length >= 3);
  const dates = new Set();
  for (const name of files) {
    const {default: data} = await import("../../extension/data/" + name);
    assert.match(String(data.date), /^\d{4}-\d{2}-\d{2}$/, name);
    dates.add(data.date);
  }
  assert.equal(dates.size, 1, [...dates].join(", "));
});
