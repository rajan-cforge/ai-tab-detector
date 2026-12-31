import assert from "node:assert/strict";
import {test} from "node:test";
import {buildHostIndex} from "../../extension/core/match.js";
import {recordKey, summarise} from "../../extension/core/summary.js";
import {buildTabsModel} from "../../extension/core/viewmodel.js";
import aiHosts from "../../extension/data/ai-hosts.js";
import chatbotVendors from "../../extension/data/chatbot-vendors.js";
import words from "../../extension/data/words.js";
import {checkedRecords, GMAIL, hundredTabs, PHOTOS, record} from "../fixtures/tabs-100.js";
import {tab} from "../support/tabs.js";

const data = {hostIndex: buildHostIndex(aiHosts.rules)};
const NOW = 1_000_000;
const IDLE = {state: "idle", done: 0, total: 0, failed: 0, startedAt: 0, updatedAt: 0};
const DONE = {...IDLE, state: "done", done: 91, total: 91, startedAt: NOW - 9000, updatedAt: NOW};
const FAILED_RECORD = {gen: 1, checked: false, failed: true, evidence: []};
const INTERCOM = "https://www.intercom.com/";
const INTERCOM_REQUEST = {rule: "intercom/req/widget.intercom.io", how: "traffic"};
const GEMINI_MARKER = {
  rule: 'mail.google.com/mark/button[aria-label*="Ask Gemini"]',
  how: "marker",
};

const build = (input) =>
  buildTabsModel({tabs: hundredTabs(), records: {}, check: IDLE, data, words, now: NOW, ...input});
const counts = (model) => Object.fromEntries(model.tiles.map((tile) => [tile.key, tile.count]));
const rowsOf = (model) => model.groups.flatMap((group) => group.rows);
const rowFor = (url, ...evidence) => {
  const records = evidence.length > 0 ? {[recordKey(1)]: record(...evidence)} : {};
  return rowsOf(build({tabs: [tab(1, url)], records}))[0];
};
const foldedLine = (model, key) => model.folded.find((entry) => entry.key === key);
const unlisted = (count) => Array.from({length: count}, (_, index) =>
  tab(index + 1, "https://site" + index + ".example/"));

const ASK_78 = "78 tabs opened before this extension started have not been checked yet.";
const FAILED_1 = '1 tabs could not be checked just now. Press "Check all tabs" again.';
const FINISHED = "✓ Check finished.";

test("E2 input (a): tiles 13, 0, 78, 9 add up to 100 and the button line shows 78", () => {
  const model = build();
  assert.equal(model.state, "ok");
  assert.deepEqual(model.header, {title: "AI Tab Detector", tabsOpen: "100 tabs open"});
  assert.deepEqual(model.tiles, [
    {key: "ai", count: 13, label: "AI tabs", filled: true},
    {key: "noFinding", count: 0, label: "no finding", filled: false},
    {key: "notChecked", count: 78, label: "not checked yet", filled: false},
    {key: "cantCheck", count: 9, label: "can't be checked", filled: false},
  ]);
  assert.equal(model.tiles.reduce((sum, tile) => sum + tile.count, 0), 100);
  assert.deepEqual(model.box,
    {kind: "ask", lines: [ASK_78], button: {label: "Check all tabs", disabled: false}});
  assert.deepEqual(model.groups.map((group) => [group.key, group.rows.length]),
    [["app", 11], ["enabled", 2]]);
  assert.deepEqual(model.folded.map((entry) => entry.key), ["cantCheck"]);
  assert.equal("zeroSentence" in model, false);
  assert.equal("errorSentence" in model, false);
  // The AI tile is the badge's number.
  assert.equal(counts(model).ai, summarise(hundredTabs(), {}, data).ai);
});

test("E2 input (b): one folded entry holds the 78 and no row exists for any", () => {
  const model = build({records: checkedRecords()});
  assert.deepEqual(counts(model), {ai: 13, noFinding: 78, notChecked: 0, cantCheck: 9});
  assert.equal(model.box, null);
  const entries = model.folded.filter((entry) => entry.key === "noFinding");
  assert.equal(entries.length, 1);
  assert.equal(entries[0].line, "78 tabs with no finding");
  assert.deepEqual(entries[0].tabs.map((each) => each.tabId).sort((a, b) => a - b),
    Array.from({length: 78}, (_, index) => index + 23));
  assert.deepEqual(rowsOf(model).filter((row) => row.tabId > 13), []);
});

test("E2 input (c): the zero-AI-tabs sentence and no groups", () => {
  const model = build({tabs: unlisted(10)});
  assert.equal(model.zeroSentence, "None of your open tabs matched an AI rule.");
  assert.deepEqual(model.groups, []);
  assert.deepEqual(model.tiles[0], {key: "ai", count: 0, label: "AI tabs", filled: false});
  assert.equal(counts(model).notChecked, 10);
});

test("E2 input (d): the tabs error sentence and no tiles or groups", () => {
  const expected = {
    state: "error",
    header: {title: "AI Tab Detector", tabsOpen: null},
    tiles: [],
    box: null,
    groups: [],
    folded: [],
    errorSentence: "Could not read your tabs. Close this popup and open it again. If this stays, "
      + "reload the extension at chrome://extensions.",
  };
  assert.deepEqual(build({tabs: undefined, tabsError: new Error("gone")}), expected);
  // Missing tabs are not the same as no tabs.
  assert.deepEqual(build({tabs: undefined}), expected);
});

test("E2 a missing store read still gives the list answers", () => {
  assert.deepEqual(build({records: undefined, check: undefined}), build());
});

test("E2 groups keep the order apps, enabled, chatbot and an empty one is absent", () => {
  const tabs = [tab(1, INTERCOM), tab(2, GMAIL), tab(3, "https://claude.ai/new")];
  const records = {[recordKey(1)]: record(INTERCOM_REQUEST)};
  const heads = (model) => model.groups.map(({key, glyph, header}) => [key, glyph, header]);
  const app = ["app", "◆", "AI APPS · 1"];
  const chatbot = ["chatbot", "▲", "SITES WITH AN AI CHATBOT · 1"];
  assert.deepEqual(heads(build({tabs, records})),
    [app, ["enabled", "●", "AI-ENABLED SITES · 1"], chatbot]);
  assert.deepEqual(heads(build({tabs: [tabs[0], tabs[2]], records})), [app, chatbot]);
});

test("E2 each row has title, host, label, how-known and an opened part with sentence, key and "
  + "source link", () => {
  const source = "https://help.openai.com/en/articles/6783457-what-is-chatgpt";
  assert.deepEqual(rowFor("https://chatgpt.com/c/1"), {
    tabId: 1,
    title: "Tab 1",
    host: "chatgpt.com",
    label: "AI app: ChatGPT",
    howKnown: "Known from a sourced list",
    opened: {
      sentence: "AI app: ChatGPT",
      howKnownKey: "Known from a sourced list: the tab's address is on our list of AI sites.",
      sourceLabel: "Source: " + source,
      sourceUrl: source,
      more: [],
    },
  });
  const openai = rowFor("https://auth.openai.com/log-in");
  assert.equal(openai.label, "AI app: OpenAI");
  assert.equal(openai.opened.sentence, "The source names this address only as an OpenAI domain.");
});

test("E2 rows are sorted by host, then title", () => {
  const tabs = [
    tab(1, "https://claude.ai/b", {title: "Beta"}),
    tab(2, "https://chatgpt.com/", {title: "Zeta"}),
    tab(4, "https://claude.ai/a", {title: "Alpha"}),
    tab(3, "https://claude.ai/c", {title: "Alpha"}),
  ];
  const order = (list) => rowsOf(build({tabs: list})).map((row) => row.tabId);
  assert.deepEqual(order(tabs), [2, 3, 4, 1]);
  assert.deepEqual(order([...tabs].reverse()), [2, 3, 4, 1]);
});

test("E2 a tab without a title shows its host", () => {
  const tabs = [tab(1, "https://claude.ai/new", {title: ""}), {id: 2}];
  const model = build({tabs});
  assert.equal(rowsOf(model)[0].title, "claude.ai");
  assert.deepEqual(foldedLine(model, "cantCheck").tabs, [{tabId: 2, title: "", host: "",
    text: "Chrome does not let extensions read this page."}]);
});

test("E2 the can't-be-checked tile is absent at 0", () => {
  const model = build({tabs: unlisted(3)});
  assert.deepEqual(model.tiles.map((tile) => tile.key), ["ai", "noFinding", "notChecked"]);
  assert.deepEqual(model.folded, []);
});

test("E2 100 tabs build in under 1 second", () => {
  const tabs = hundredTabs();
  const records = checkedRecords();
  const start = performance.now();
  build({tabs, records});
  assert.ok(performance.now() - start < 1000);
});

test("E3 the Photos row has the short label and the full sentence when opened", () => {
  const row = rowFor(PHOTOS);
  assert.equal(row.label, "Google Photos · Ask Photos (may not run on web)");
  assert.equal(row.opened.sentence, "Google Photos has built-in AI (Ask Photos); the source does "
    + "not confirm it runs in this web tab");
});

test("E3 enabled sites read as their own label or as AI in product", () => {
  assert.equal(rowFor("https://github.com/").label, "GitHub Copilot in GitHub");
  const search = rowFor("https://www.google.fr/search?q=x");
  assert.equal(search.label,
    "Google Search: AI Overviews / AI Mode, availability varies by country");
  assert.equal(search.opened.sourceUrl, "https://support.google.com/websearch/answer/16011537");
});

test("E3 X14 the Maps row has its label, its full sentence and its own source", () => {
  for (const host of ["www.google.com", "www.google.co.in", "www.google.fr"]) {
    const row = rowFor("https://" + host + "/maps/place/x");
    assert.equal(row.host, host);
    assert.equal(row.label, "Google Maps · Ask Maps with Gemini (may not run on web)");
    assert.equal(row.opened.sentence, "Google Maps has built-in AI (Ask Maps, with Gemini); the "
      + "source does not confirm it runs in this web tab");
    assert.equal(row.opened.sourceUrl, "https://blog.google/products-and-platforms/products/maps/"
      + "ask-maps-immersive-navigation/");
    assert.doesNotMatch(JSON.stringify(row), /place/, "the path is not kept");
  }
});

test("E3 a marker changes only how-known", () => {
  const before = rowFor(GMAIL);
  const after = rowFor(GMAIL, GEMINI_MARKER);
  assert.equal(before.label, "Gemini in Gmail");
  assert.equal(after.howKnown, "Sourced marker seen in the page");
  assert.match(after.opened.howKnownKey, /^Sourced marker seen in the page: a marker is a name/);
  const {howKnown, opened: {howKnownKey}} = before;
  assert.deepEqual({...after, howKnown, opened: {...after.opened, howKnownKey}}, before);
});

test("E4 running shows Checking i of n and a disabled button", () => {
  const check = {...IDLE, state: "running", done: 37, total: 91, startedAt: NOW - 3000,
    updatedAt: NOW - 100};
  assert.deepEqual(build({check}).box, {kind: "running", lines: [ASK_78],
    button: {label: "Checking 37 of 91…", disabled: true}});
  // The last tabs of a run can all be listed ones.
  assert.deepEqual(build({check, records: checkedRecords()}).box.lines, []);
});

test("E4 a failed check keeps the button and shows the failed sentence, never the finished line",
  () => {
    const records = {...checkedRecords(), [recordKey(23)]: FAILED_RECORD};
    const expected = {kind: "failed", lines: [FAILED_1],
      button: {label: "Check all tabs", disabled: false}};
    const model = build({records, check: {...DONE, failed: 1}});
    assert.equal(counts(model).notChecked, 1);
    assert.deepEqual(model.box, expected);
    // The run counted a failure that could not be stored with its tab.
    const {[recordKey(23)]: lost, ...others} = records;
    assert.ok(lost);
    assert.deepEqual(build({records: others, check: {...DONE, failed: 4}}).box, expected);
  });

test("E4 the failed sentence waits for the end of a run", () => {
  const records = {...checkedRecords(), [recordKey(23)]: FAILED_RECORD};
  assert.equal(build({records}).box.kind, "ask");
  const running = {...DONE, state: "running", failed: 1};
  assert.equal(build({records, check: running}).box.kind, "running");
});

test("E4 a tab not checked after a run without failures is asked for again", () => {
  const {[recordKey(23)]: left, ...records} = checkedRecords();
  assert.ok(left);
  assert.equal(build({records, check: DONE}).box.kind, "ask");
});

test("E4 finished shows the finished line and the can't-be-checked count when above 0", () => {
  const records = checkedRecords();
  const finished = {kind: "finished", lines: [FINISHED, "9 tabs can't be checked."], button: null};
  assert.deepEqual(build({records, check: DONE}).box, finished);
  // A listed tab whose page check failed keeps its answer, so nothing is left to check.
  const listed = {...records, [recordKey(1)]: FAILED_RECORD};
  assert.deepEqual(build({records: listed, check: {...DONE, failed: 1}}).box, finished);
  const tabs = [tab(23, "https://a.example/")];
  assert.deepEqual(build({tabs, records, check: DONE}).box.lines, [FINISHED]);
});

test("E4 the folded can't-be-checked line splits its count and leaves out a 0 part", () => {
  const entry = foldedLine(build(), "cantCheck");
  assert.equal(entry.line, "9 tabs that can't be checked: 5 asleep, 4 Chrome does not allow");
  assert.deepEqual(entry.sentences, []);
  assert.equal(entry.tabs.length, 9);
  for (const each of entry.tabs) {
    assert.equal(each.text, each.tabId <= 17
      ? "Chrome does not let extensions read this page."
      : "This tab is asleep; open it and it is checked by itself.");
  }
  const lineOf = (from, to) =>
    foldedLine(build({tabs: hundredTabs().slice(from, to)}), "cantCheck").line;
  assert.equal(lineOf(13, 17), "4 tabs that can't be checked: 4 Chrome does not allow");
  assert.equal(lineOf(17, 22), "5 tabs that can't be checked: 5 asleep");
});

test("E4 a stale running check ends", () => {
  const check = {...IDLE, state: "running", done: 20, total: 91, startedAt: NOW - 9000,
    updatedAt: NOW - 5001};
  assert.deepEqual(build({check}).box, {
    kind: "failed",
    lines: ['78 tabs could not be checked just now. Press "Check all tabs" again.'],
    button: {label: "Check all tabs", disabled: false},
  });
  assert.equal(build({check: {...check, updatedAt: NOW - 5000}}).box.kind, "running");
});

test("E4 a 200-tab run still in progress is not shown as finished", () => {
  const check = {...IDLE, state: "running", done: 180, total: 200, startedAt: NOW - 18_000,
    updatedAt: NOW - 1000};
  assert.deepEqual(build({tabs: unlisted(200), check}).box.button,
    {label: "Checking 180 of 200…", disabled: true});
});

test("E5 the chat widget row uses the vendor and agent words", () => {
  const row = rowFor(INTERCOM, INTERCOM_REQUEST);
  assert.equal(row.label, "Chat widget by Intercom, which offers the AI agent Fin");
  assert.equal(row.howKnown, "Seen in this tab's traffic");
  assert.equal(row.opened.sentence, row.label);
  assert.equal(row.opened.sourceUrl,
    "https://developers.intercom.com/installing-intercom/web/installation");
  const agent = rowFor("https://a.example/",
    {rule: "botpress/req/cdn.botpress.cloud", how: "traffic"});
  assert.equal(agent.label,
    "AI agent Botpress AI agent (Webchat) by Botpress is running on this page");
});

test("E5 other findings of a tab are listed in its opened row", () => {
  const row = rowFor(GMAIL, INTERCOM_REQUEST);
  assert.equal(row.label, "Gemini in Gmail");
  assert.deepEqual(row.opened.more, [
    "Chat widget by Intercom, which offers the AI agent Fin · Seen in this tab's traffic",
  ]);
});

test("E9 the opened no-finding entry has both sentences and one line per tab", () => {
  const entry = foldedLine(build({records: checkedRecords()}), "noFinding");
  assert.deepEqual(entry.sentences, [
    "No finding means none of our rules matched this tab. The site may still use AI that is not "
      + "on our lists.",
    "An AI extension may still be able to reach these tabs; see the AI extensions section.",
  ]);
  assert.equal(entry.tabs.length, 78);
  assert.deepEqual(entry.tabs[0],
    {tabId: 100, title: "Tab 100", host: "site100.example", text: "no finding"});
  assert.ok(entry.tabs.every((each) => each.text === "no finding"));
});

// Every string we write. Titles, hosts and source addresses are shown as they are.
function strings(value) {
  if (typeof value === "string") {
    return [value];
  }
  return Object.entries(value ?? {}).flatMap(([key, child]) =>
    (["title", "host", "sourceUrl", "sourceLabel"].includes(key) ? [] : strings(child)));
}

test("E9 no produced string has a forbidden word", () => {
  const ruleTabs = aiHosts.rules.map((rule, index) => tab(index + 1, "https://" + rule.host + "/"));
  const vendorTabs = chatbotVendors.vendors.map((_, index) => tab(index + 1, "https://a.example/"));
  const vendorRecords = Object.fromEntries(chatbotVendors.vendors.map(({rules}, index) => {
    const [{id, kind}] = rules;
    return [recordKey(index + 1), record({rule: id, how: kind === "request" ? "traffic" : kind})];
  }));
  const records = checkedRecords();
  const models = [
    build(),
    build({records}),
    build({records, check: DONE}),
    build({check: {...DONE, state: "running"}}),
    build({check: {...DONE, state: "running", updatedAt: 0}}),
    build({tabs: unlisted(10)}),
    build({tabsError: true}),
    build({tabs: ruleTabs}),
    build({tabs: vendorTabs, records: vendorRecords}),
  ];
  assert.equal(rowsOf(models.at(-2)).length, aiHosts.rules.length);
  assert.equal(rowsOf(models.at(-1)).length, chatbotVendors.vendors.length);
  const forbidden = new RegExp("no ai|non-ai|safe|unknown|none open now|no sensitive tab"
    + "|it can reach any website|^\\s*yes\\s*$", "i");
  assert.match("It can reach any website you open.", forbidden);
  for (const text of models.flatMap(strings)) {
    assert.doesNotMatch(text, forbidden);
    assert.doesNotMatch(text, /\{\w+\}|undefined/, "an unfilled place");
  }
});

test("E9 a not-checked-yet tab is never a row", () => {
  const model = build();
  const shown = [...rowsOf(model), ...model.folded.flatMap((entry) => entry.tabs)];
  assert.deepEqual(shown.map((each) => each.tabId).sort((a, b) => a - b),
    Array.from({length: 22}, (_, index) => index + 1));
});
