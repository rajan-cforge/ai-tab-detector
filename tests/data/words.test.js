import assert from "node:assert/strict";
import {test} from "node:test";
import {buildAboutModel} from "../../extension/core/about.js";
import {buildHostIndex} from "../../extension/core/match.js";
import {buildTabsModel} from "../../extension/core/viewmodel.js";
import aiHosts from "../../extension/data/ai-hosts.js";
import chromeAi from "../../extension/data/chrome-ai.js";
import permissions from "../../extension/data/permissions.js";
import words from "../../extension/data/words.js";
import {checkedRecords, hundredTabs} from "../fixtures/tabs-100.js";
import {listFiles} from "../support/strip.js";

// Every string of a data file, or only those under the named keys.
function strings(value, keys = null, key = null) {
  if (typeof value === "string") {
    return keys === null || keys.includes(key) ? [value] : [];
  }
  if (value === null || typeof value !== "object") {
    return [];
  }
  return Object.entries(value).flatMap(([name, child]) =>
    strings(child, keys, Array.isArray(value) ? key : name));
}

const ALL_STRINGS = ["words.js", "theme.js", "permissions.js"];
const LABEL_FIELDS = ["label", "display", "product", "aiNamed", "opened", "vendor", "agent",
  "name", "publisher"];
const FORBIDDEN = new RegExp("no ai|non-ai|safe|unknown|none open now|no sensitive tab"
  + "|it can reach any website|^\\s*yes\\s*$", "i");
// How many labels the check must read, so a renamed field cannot slip past it:
// 40 names and 36 publishers, 110 site names, 12 feature names.
const LABELS_READ = {"ai-extensions.js": 76, "sensitive-sites.js": 110, "chrome-ai.js": 12};

// Copied from 03-screens.md: the Words table first, then the words that only the
// mock-ups, layout rules and States lines give.
const SCREEN_WORDS = [
  // S1 header, tiles, button line, progress, done, failed check
  "AI Tab Detector",
  "{n} tabs open",
  "AI tabs",
  "no finding",
  "not checked yet",
  "can't be checked",
  "{n} tabs opened before this extension started have not been checked yet.",
  "Check all tabs",
  "Checking {i} of {n}…",
  "✓ Check finished.",
  "{n} tabs can't be checked.",
  "{n} tabs could not be checked just now. Press \"Check all tabs\" again.",
  // S1 group headers, with the count of the mock-up
  "AI APPS · {n}",
  "AI-ENABLED SITES · {n}",
  "SITES WITH AN AI CHATBOT · {n}",
  // S1 rows
  "AI app: {product}",
  "Chat widget by {vendor}, which offers the AI agent {agent}",
  "AI agent {agent} by {vendor} is running on this page",
  "source ⌄",
  "Source: {link}",
  "Known from a sourced list",
  "the tab's address is on our list of AI sites.",
  "Seen in this tab's traffic",
  "the tab contacted a listed AI or chat vendor.",
  "Sourced marker seen in the page",
  "a marker is a name or tag that a known vendor's code leaves in a page; we found one and keep "
    + "only the rule's name.",
  // S1 zero, folded lines, reasons, error
  "None of your open tabs matched an AI rule.",
  "{n} tabs with no finding",
  "{n} tabs that can't be checked",
  "{n} asleep",
  "{n} Chrome does not allow",
  "No finding means none of our rules matched this tab. The site may still use AI that is not on "
    + "our lists.",
  "An AI extension may still be able to reach these tabs; see the AI extensions section.",
  "Chrome does not let extensions read this page.",
  "This tab is asleep; open it and it is checked by itself.",
  "Could not read your tabs. Close this popup and open it again. If this stays, reload the "
    + "extension at chrome://extensions.",
  // S2
  "AI EXTENSIONS · {n}",
  "AI extension · on our sourced list",
  "Looks like an AI extension (name match)",
  "Chrome lets this extension read and change what is on the page on {n} of your {total} open "
    + "tabs.",
  "Show all {n} ⌄",
  "It can reach almost any website you open; Chrome closes a few, such as its Web Store.",
  "REACH PARTLY KNOWN",
  "To see its sites, open chrome://extensions, then Details on this extension.",
  "Chrome lets this extension read and change what is on the page on at least {n} of your {total} "
    + "open tabs. It may reach more: Chrome does not tell us every site.",
  "Chrome does not tell us which of your open tabs this extension can reach. It may still read and "
    + "change pages.",
  "SENSITIVE TABS ON OUR LIST IT CAN REACH · {n}",
  "Banking · {n}",
  "Email · {n}",
  "Cloud consoles · {n}",
  "Code hosting and developer accounts · {n}",
  "Local development servers · {n}",
  "none on our list open now",
  "No tab on our list of sensitive sites is within its reach right now.",
  "SENSITIVE TABS WE KNOW IT CAN REACH · {n}",
  "none known",
  "none known; it may reach more",
  "This is what Chrome permits, not what the extension is doing right now. Its own per-site "
    + "approvals are not visible to us.",
  "We found none of the AI extensions on our list switched on.",
  "One that is not listed and whose name does not suggest AI would not appear here.",
  "Could not read your extensions, so this section is not checked.",
  // S3
  "BUILT INTO CHROME ITSELF",
  "Chrome has its own AI features, apart from any tab: {names}. On or off in this profile: not "
    + "checked. Chrome gives extensions no way we found to see this.",
  "Sources ⌄",
  // S4
  "About these answers",
  "Lists dated {date}",
  "Nothing leaves your browser: this extension makes no network calls of its own.",
  // S5 hover
  "{n} AI tabs open",
  // Outside the Words table: States, layout rules and mock-ups
  "–",
  "Reading your tabs…",
  "Reading your extensions…",
  "It may also:",
  "+{n} more",
  "HOW EACH ANSWER IS KNOWN",
  "WHAT \"NO FINDING\" MEANS",
  "WHAT THIS EXTENSION ASKED CHROME FOR",
  "99+",
];

// The row label of an AI-enabled site without words of its own (decision log,
// 2026-12-12, architect); 03-screens.md gives only the result, such as X4's.
const TEMPLATE_WORDS = ["{aiNamed} in {product}"];

// Words rows about one site: they ship as that site's rule, not in words.js.
const SITE_WORDS = [
  ["auth.openai.com", "opened", "The source names this address only as an OpenAI domain."],
  ["mail.google.com", "label", "Gemini in Gmail"],
  ["photos.google.com", "label", "Google Photos · Ask Photos (may not run on web)"],
  ["photos.google.com", "opened", "Google Photos has built-in AI (Ask Photos); the source does not "
    + "confirm it runs in this web tab"],
  ["www.google.com", "label",
    "Google Search: AI Overviews / AI Mode, availability varies by country"],
  ["maps.google.com", "label", "Google Maps · Ask Maps with Gemini (may not run on web)"],
  ["maps.google.com", "opened", "Google Maps has built-in AI (Ask Maps, with Gemini); the source "
    + "does not confirm it runs in this web tab"],
];

const {badge, ...screens} = words;

test("E9 no forbidden word", async () => {
  for (const bad of ["No AI here", "a NON-AI tab", "Safe", "unsafe", "Unknown", "Yes", " yes ",
    "none open now", "Banking · None Open Now", "No sensitive tab within its reach right now.",
    "NO SENSITIVE TABS", "It can reach any website you open."]) {
    assert.match(bad, FORBIDDEN);
  }
  for (const good of ["no finding", "yesterday", "None of your open tabs matched an AI rule.",
    "none on our list open now", "none known",
    "It can reach almost any website you open; Chrome closes a few, such as its Web Store."]) {
    assert.doesNotMatch(good, FORBIDDEN);
  }
  assert.deepEqual(strings({a: [{label: "x", id: "y"}], opened: ["z"]}, LABEL_FIELDS), ["x", "z"]);

  for (const path of listFiles("extension/data")) {
    const {default: data} = await import("../../" + path);
    const file = path.split("/").pop();
    const keys = ALL_STRINGS.includes(file) ? null : LABEL_FIELDS;
    if (file in LABELS_READ) {
      assert.equal(strings(data, keys).length, LABELS_READ[file], path);
    }
    assert.deepEqual(strings(data, keys).filter((text) => FORBIDDEN.test(text)), [], path);
  }
});

test("E9 the no-finding entry has its two sentences", () => {
  assert.deepEqual(words.s1.noFinding.sentences, [
    "No finding means none of our rules matched this tab. The site may still use AI that is not "
      + "on our lists.",
    "An AI extension may still be able to reach these tabs; see the AI extensions section.",
  ]);
});

test("E9 pointer sentence ends at the AI extensions section in both places", () => {
  const about = buildAboutModel({data: {chromeAi, permissions}, words, manifestPermissions: []});
  const tabs = buildTabsModel({tabs: hundredTabs(), records: checkedRecords(),
    data: {hostIndex: buildHostIndex(aiHosts.rules)}, words, now: 0});
  const folded = tabs.folded.find((entry) => entry.key === "noFinding");
  for (const sentences of [about.about.noFinding, folded.sentences]) {
    assert.equal(sentences, words.s1.noFinding.sentences, "one string, read by both");
    assert.match(sentences.at(-1), /; see the AI extensions section\.$/);
  }
});

test("E2 every Words row of the screens is present", () => {
  const shipped = strings(screens);
  const expected = [...SCREEN_WORDS, ...TEMPLATE_WORDS];
  assert.deepEqual(expected.filter((text) => !shipped.includes(text)), [], "missing");
  assert.deepEqual(shipped.filter((text) => !expected.includes(text)), [], "not in the screens");
  assert.equal(new Set(shipped).size, shipped.length, "a string has two keys");

  for (const [host, field, text] of SITE_WORDS) {
    assert.equal(aiHosts.rules.find((rule) => rule.host === host)?.[field], text, host);
  }
  const openai = aiHosts.rules.find((rule) => rule.host === "auth.openai.com");
  assert.equal(words.s1.appLabel.replace("{product}", openai.display), "AI app: OpenAI");
});

test("E2 no string is in both words.js and permissions.js", () => {
  const explained = [...Object.values(permissions.own),
    ...permissions.other.map((row) => row.sentence)];
  assert.deepEqual(strings(words).filter((text) => explained.includes(text)), []);
});

test("E2 every placeholder is one the view models fill", () => {
  const known = ["n", "i", "total", "product", "vendor", "agent", "link", "names", "date",
    "aiNamed"];
  const used = strings(words).flatMap((text) => text.match(/\{[^}]*\}/g) || []);
  assert.deepEqual([...new Set(used)].sort(), known.map((name) => "{" + name + "}").sort());
});

test("E7 the three ways of knowing have a name and a key", () => {
  assert.deepEqual(Object.keys(words.howKnown), ["list", "traffic", "marker"]);
  for (const entry of Object.values(words.howKnown)) {
    assert.deepEqual(Object.keys(entry), ["name", "key"]);
    assert.ok(!entry.name.includes(":"), entry.name);
  }
});

// worker/badge.js still reads this group.
test("E1 the badge's words equal the screens' words", () => {
  assert.deepEqual(badge, {max: words.s5.max, title: words.s5.hover});
});
