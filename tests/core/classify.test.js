import assert from "node:assert/strict";
import {test} from "node:test";
import {classifyTab} from "../../extension/core/classify.js";
import {buildHostIndex, matchHost} from "../../extension/core/match.js";
import {recordKey, summarise} from "../../extension/core/summary.js";
import {buildRequestIndex, matchRequest} from "../../extension/core/traffic.js";
import {tabHost} from "../../extension/core/url.js";
import aiHosts from "../../extension/data/ai-hosts.js";
import chatbotVendors from "../../extension/data/chatbot-vendors.js";
import {checkedRecords, ELEVEN, GMAIL, hundredTabs, PHOTOS, record} from "../fixtures/tabs-100.js";
import {tab} from "../support/tabs.js";

const data = {hostIndex: buildHostIndex(aiHosts.rules)};
const classify = (url, stored) => classifyTab(tab(1, url), stored, data);
const traffic = (rule) => ({rule, how: "traffic"});
const marker = (rule) => ({rule, how: "marker"});

const INTERCOM = "https://www.intercom.com/";
const INTERCOM_REQUEST = "intercom/req/widget.intercom.io";
const INTERCOM_MARKER = "intercom/mark/window.Intercom";
const GEMINI_MARKER = 'mail.google.com/mark/button[aria-label*="Ask Gemini"]';
const SEARCH_LABEL = "Google Search: AI Overviews / AI Mode, availability varies by country";
const MAPS_LABEL = "Google Maps · Ask Maps with Gemini (may not run on web)";

test("E2 the eleven hosts are AI apps known from a sourced list", () => {
  assert.equal(ELEVEN.length, 11);
  for (const url of ELEVEN) {
    const found = classify(url);
    assert.equal(found.bucket, "ai", url);
    assert.equal(found.group, "app", url);
    assert.deepEqual(found.findings.map((finding) => finding.how), ["list"], url);
    assert.equal(found.primary, found.findings[0], url);
  }
});

test("E2 100 tabs give AI 13, not checked yet 78, can't be checked 9", () => {
  const tabs = hundredTabs();
  assert.equal(tabs.length, 100);
  const {byTab, ...counts} = summarise(tabs, {}, data);
  assert.deepEqual(counts, {
    total: 100, ai: 13, noFinding: 0, notChecked: 78,
    cantCheck: {asleep: 5, restricted: 4}, failed: 0,
  });
  assert.equal(Object.keys(byTab).length, 100);
  assert.equal(byTab[1].bucket, "ai");
  assert.equal(byTab[100].bucket, "notChecked");
});

test("E2 the 78 tabs checked with no match give no finding 78", () => {
  const {byTab, ...counts} = summarise(hundredTabs(), checkedRecords(), data);
  assert.deepEqual(counts, {
    total: 100, ai: 13, noFinding: 78, notChecked: 0,
    cantCheck: {asleep: 5, restricted: 4}, failed: 0,
  });
  assert.deepEqual(byTab[23], {tabId: 23, bucket: "noFinding", findings: []});
});

test("E3 Gmail is AI-enabled and names Gemini", () => {
  for (const [url, words] of [[GMAIL, /Gemini/], [PHOTOS, /Ask Photos/]]) {
    const found = classify(url);
    assert.equal(found.bucket, "ai");
    assert.equal(found.group, "enabled");
    assert.equal(found.primary.how, "list");
    const rule = aiHosts.rules.find((each) => each.id === found.primary.subject);
    assert.match(rule.label, words);
  }
});

test("E3 a marker upgrades a list answer and changes only how-known", () => {
  const before = classify(GMAIL, record());
  const after = classify(GMAIL, record(marker(GEMINI_MARKER)));
  assert.equal(before.primary.how, "list");
  assert.equal(after.primary.how, "marker");
  // The finding cites the rule behind its how-known; nothing else moves.
  assert.equal(after.primary.rule, GEMINI_MARKER);
  const rest = ({rule, how, ...others}) => others;
  assert.deepEqual(after.findings.map(rest), before.findings.map(rest));
  assert.deepEqual([after.bucket, after.group], [before.bucket, before.group]);

  const recorded = {id: "host:a.example", host: "a.example", match: "exact", group: "enabled",
    markers: [{id: "a.example/mark/x"}]};
  const own = {hostIndex: buildHostIndex([recorded])};
  const stored = record(marker("a.example/mark/x"));
  const upgraded = classifyTab(tab(1, "https://a.example/"), stored, own);
  assert.deepEqual(upgraded.findings,
    [{subject: "host:a.example", rule: "a.example/mark/x", how: "marker", group: "enabled"}]);
});

test("E3 a host marker counts only on its own host", () => {
  assert.equal(classify("https://example.com/", record(marker(GEMINI_MARKER))).bucket, "noFinding");
  assert.equal(classify(PHOTOS, record(marker(GEMINI_MARKER))).primary.how, "list");
});

test("E3 a Google country search host gets the search label", () => {
  for (const host of ["www.google.com", "www.google.co.in", "www.google.fr", "www.google.com.br"]) {
    const found = classify("https://" + host + "/search?q=x");
    assert.equal(found.group, "enabled", host);
    assert.equal(found.primary.how, "list", host);
    const rule = matchHost(data.hostIndex, {host, path: "/search"});
    assert.equal(rule.id, found.primary.subject, host);
    assert.equal(rule.label, SEARCH_LABEL, host);
  }
});

// The list answer of an address, with the label of the rule behind it.
function listAnswer(url) {
  const {bucket, group, findings} = classify(url);
  const rule = matchHost(data.hostIndex, tabHost({url}));
  assert.deepEqual(findings.map((finding) => [finding.subject, finding.how]),
    [[rule?.id, "list"]], url);
  return [bucket, group, rule.label];
}

test("E3 X14 Maps on www.google.com and a country host is AI-enabled with the Maps label", () => {
  for (const url of ["https://www.google.com/maps", "https://www.google.com/maps/place/x?hl=en",
    "https://www.google.co.in/maps", "https://www.google.fr/maps/", "https://maps.google.com/"]) {
    assert.deepEqual(listAnswer(url), ["ai", "enabled", MAPS_LABEL], url);
  }
});

test("E3 X14 Search keeps its label on the home page and /search", () => {
  for (const host of ["www.google.com", "www.google.co.in", "www.google.fr"]) {
    for (const path of ["", "/", "/?hl=en", "/search?q=x", "/search?q=maps#/maps"]) {
      const url = "https://" + host + path;
      assert.deepEqual(listAnswer(url), ["ai", "enabled", SEARCH_LABEL], url);
    }
  }
});

test("E3 X14 another path has no list answer", () => {
  for (const host of ["www.google.com", "www.google.co.in", "www.google.fr"]) {
    for (const path of ["/travel/flights", "/mapsfoo", "/search/howsearchworks", "/Maps"]) {
      const url = "https://" + host + path;
      assert.deepEqual(classify(url), {tabId: 1, bucket: "notChecked", findings: []}, url);
      assert.deepEqual(classify(url, record()), {tabId: 1, bucket: "noFinding", findings: []}, url);
    }
  }
  // The normal marker check still answers there.
  const found = classify("https://www.google.com/travel", record(marker(INTERCOM_MARKER)));
  assert.deepEqual([found.bucket, found.group], ["ai", "chatbot"]);
});

test("E4 restricted and asleep tabs carry their reason", () => {
  const {byTab} = summarise(hundredTabs(), {}, data);
  for (let id = 14; id <= 22; id += 1) {
    const reason = id <= 17 ? "restricted" : "asleep";
    assert.deepEqual(byTab[id], {tabId: id, bucket: "cantCheck", reason, findings: []});
  }
});

test("E4 a failed check leaves the tab not checked yet and is counted", () => {
  const failed = {gen: 1, checked: false, failed: true, evidence: []};
  const tabs = hundredTabs();
  // A listed tab keeps its answer and an asleep one its reason: neither can be retried.
  const records = {[recordKey(1)]: failed, [recordKey(18)]: failed, [recordKey(23)]: failed};
  const summary = summarise(tabs, {...checkedRecords(), ...records}, data);
  assert.deepEqual([summary.ai, summary.noFinding, summary.notChecked, summary.failed],
    [13, 77, 1, 1]);
  assert.equal(summary.byTab[23].bucket, "notChecked");
});

test("E5 a request to widget.intercom.io gives vendor Intercom by traffic", () => {
  const index = buildRequestIndex(chatbotVendors.vendors);
  const rules = matchRequest(index, "https://widget.intercom.io/widget/abc123");
  assert.deepEqual(rules, [INTERCOM_REQUEST]);
  const found = classify(INTERCOM, record(...rules.map(traffic)));
  const finding = {subject: "vendor:intercom", rule: INTERCOM_REQUEST, how: "traffic",
    group: "chatbot", proves: "widget"};
  assert.deepEqual(found,
    {tabId: 1, bucket: "ai", group: "chatbot", primary: finding, findings: [finding]});
});

test("E5 traffic counts before the marker check has run", () => {
  const early = {gen: 1, checked: false, failed: false, evidence: [traffic(INTERCOM_REQUEST)]};
  assert.equal(classify(INTERCOM, early).bucket, "ai");
});

test("E5 the marker alone gives page marker", () => {
  const found = classify(INTERCOM, record(marker(INTERCOM_MARKER)));
  assert.equal(found.group, "chatbot");
  assert.equal(found.findings.length, 1);
  assert.deepEqual([found.primary.subject, found.primary.how], ["vendor:intercom", "marker"]);
});

test("E5 HubSpot settings alone give no finding, HubSpotConversations gives HubSpot", () => {
  const page = "https://example.com/";
  const rules = chatbotVendors.vendors.flatMap((vendor) => vendor.rules);
  // What the marker check returns for a page that has only these globals.
  const evidenceOf = (...globals) => rules
    .filter((rule) => rule.match === "global" && globals.includes(rule.value))
    .map((rule) => marker(rule.id));
  const settings = ["hsConversationsSettings", "hsConversationsOnReady"];
  assert.deepEqual(classify(page, record(...evidenceOf(...settings))),
    {tabId: 1, bucket: "noFinding", findings: []});

  // Evidence stored by an older version still names the removed rules.
  const old = settings.map((name) => marker("hubspot/mark/window." + name));
  assert.deepEqual(classify(page, record(...old)),
    {tabId: 1, bucket: "noFinding", findings: []});

  const found = classify(page, record(...evidenceOf(...settings, "HubSpotConversations")));
  assert.deepEqual(found.findings.map((each) => [each.subject, each.rule, each.how]),
    [["vendor:hubspot", "hubspot/mark/window.HubSpotConversations", "marker"]]);
});

test("E5 traffic is not replaced by a marker", () => {
  const evidence = [traffic(INTERCOM_REQUEST), marker(INTERCOM_MARKER)];
  for (const order of [evidence, [...evidence].reverse()]) {
    const found = classify(INTERCOM, record(...order));
    assert.deepEqual(found.findings.map((each) => [each.rule, each.how]),
      [[INTERCOM_REQUEST, "traffic"]]);
  }
});

test("E5 widget rule does not claim the agent is on", () => {
  for (const evidence of [traffic(INTERCOM_REQUEST), marker(INTERCOM_MARKER)]) {
    assert.equal(classify(INTERCOM, record(evidence)).primary.proves, "widget");
  }
  const botpress = record(traffic("botpress/req/cdn.botpress.cloud"));
  const agent = classify("https://example.com/", botpress);
  assert.equal(agent.primary.proves, "agent");
  assert.equal("proves" in classify(GMAIL).primary, false);
});

test("E5 a listed site with a chat widget is one tab in its first group", () => {
  const evidence = record(marker("ada/mark/script#__ada"), traffic(INTERCOM_REQUEST));
  const found = classify(GMAIL, evidence);
  assert.equal(found.group, "enabled");
  assert.deepEqual(found.findings.map((each) => each.subject),
    ["host:mail.google.com", "vendor:ada", "vendor:intercom"]);
});

test("E7 every finding has exactly one how-known", () => {
  const all = [
    ...Object.values(summarise(hundredTabs(), {}, data).byTab),
    classify(GMAIL, record(marker(GEMINI_MARKER))),
    classify(INTERCOM, record(marker(INTERCOM_MARKER), traffic(INTERCOM_REQUEST))),
  ].flatMap((found) => found.findings);
  assert.equal(all.length, 15);
  for (const finding of all) {
    assert.ok(["list", "traffic", "marker"].includes(finding.how), finding.subject);
  }
});

test("E7 evidence of a rule that is not shipped is ignored", () => {
  const stored = record(traffic("gone/req/x"), marker("__proto__"), marker("constructor"));
  assert.deepEqual(classify("https://example.com/", stored),
    {tabId: 1, bucket: "noFinding", findings: []});
});

test("E7 same input gives the same output", () => {
  const evidence = [traffic("intercom/req/api-iam.intercom.io"), traffic(INTERCOM_REQUEST),
    marker(INTERCOM_MARKER), marker("ada/mark/script#__ada"), marker(GEMINI_MARKER)];
  const records = (list) => ({...checkedRecords(),
    [recordKey(12)]: record(...list), [recordKey(23)]: record(...list)});
  const first = summarise(hundredTabs(), records(evidence), data);
  const second = summarise(hundredTabs().reverse(), records([...evidence].reverse()), data);
  assert.equal(first.ai, 14);
  assert.deepStrictEqual(second, first);
  assert.equal(JSON.stringify(second), JSON.stringify(first));
});
