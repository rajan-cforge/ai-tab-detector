import assert from "node:assert/strict";
import {test} from "node:test";
import aiHosts from "../../extension/data/ai-hosts.js";
import data from "../../extension/data/chatbot-vendors.js";

const HOST = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;
const EVENT = /^[A-Za-z][\w:-]*$/;
// TH-9: tag, #id, .class, [attr], [attr*="text"], joined by single descendant spaces.
const PART = '(?:#[\\w-]+|\\.[\\w-]+|\\[[a-z-]+(?:\\*="[^"\\\\]+")?\\])';
const COMPOUND = "(?:[a-z][a-z0-9-]*" + PART + "*|" + PART + "+)";
const SELECTOR = new RegExp("^" + COMPOUND + "(?: " + COMPOUND + ")*$");

const vendorOf = (id) => data.vendors.find((vendor) => vendor.id === id);
const allRules = data.vendors.flatMap((vendor) => vendor.rules);

// TH-11: a suffix rule also covers the hosts below it, so it must not cover a shared one.
function requestFaults(rule, sharedHosts) {
  const faults = [];
  if (!["host", "host-suffix", "host-path"].includes(rule.match)) {
    faults.push("match");
  }
  if (!HOST.test(rule.host)) {
    faults.push("host");
  }
  const hasPath = typeof rule.path === "string" && /^\/[^\s?#]+$/.test(rule.path);
  if (rule.match === "host-path" ? !hasPath : "path" in rule) {
    faults.push("path");
  }
  const covers = (shared) => shared === rule.host
    || (rule.match === "host-suffix" && shared.endsWith("." + rule.host));
  if (rule.match !== "host-path" && sharedHosts.some(covers)) {
    faults.push("shared host without a path");
  }
  return faults;
}

function markerFaults(rule) {
  const grammar = {global: IDENTIFIER, selector: SELECTOR, event: EVENT}[rule.match];
  if (!grammar) {
    return ["match"];
  }
  const faults = grammar.test(rule.value) ? [] : ["value"];
  // An event marker ships as data only; the page check cannot test it.
  if (rule.match === "event" ? rule.evaluated !== false : "evaluated" in rule) {
    faults.push("evaluated");
  }
  return faults;
}

function ruleFaults(rule, sharedHosts) {
  if (rule.kind === "request") {
    return requestFaults(rule, sharedHosts);
  }
  return rule.kind === "marker" ? markerFaults(rule) : ["kind"];
}

test("E5 the vendor file has at least 30 vendors with unique rule ids", () => {
  assert.ok(data.vendors.length >= 30);
  assert.equal(new Set(data.vendors.map((vendor) => vendor.id)).size, data.vendors.length);
  assert.equal(new Set(allRules.map((rule) => rule.id)).size, allRules.length);
  // The table of 02-data/chatbot-vendors.md without the 15 names a site sets itself
  // (ADR 0006) and with one script marker for tawk.to.
  assert.ok(allRules.filter((rule) => rule.kind === "request").length >= 37);
  assert.equal(allRules.filter((rule) => rule.kind === "marker").length, 69);
  for (const vendor of data.vendors) {
    assert.match(vendor.id, /^vendor:[a-z0-9-]+$/);
    for (const key of ["vendor", "agent"]) {
      assert.ok(typeof vendor[key] === "string" && vendor[key].trim() !== "", vendor.id + key);
    }
    assert.ok(vendor.rules.length > 0, vendor.id);
    const slug = vendor.id.slice("vendor:".length);
    for (const rule of vendor.rules) {
      const part = rule.kind === "request" ? "/req/" : "/mark/";
      assert.ok(rule.id.startsWith(slug + part), rule.id);
    }
  }
});

test("E5 Intercom has its request hosts and markers", () => {
  const intercom = vendorOf("vendor:intercom");
  assert.deepEqual([intercom.vendor, intercom.agent, intercom.proves],
    ["Intercom", "Fin", "widget"]);
  const of = (kind) => intercom.rules.filter((rule) => rule.kind === kind);
  assert.deepEqual(of("request").map((rule) => [rule.match, rule.host]), [
    ["host", "widget.intercom.io"],
    ["host", "api-iam.intercom.io"],
    ["host", "api-iam.eu.intercom.io"],
    ["host", "api-iam.au.intercom.io"],
  ]);
  assert.deepEqual(of("marker").map((rule) => [rule.match, rule.value]), [
    ["global", "Intercom"],
    ["selector", 'script[src*="widget.intercom.io/widget/"]'],
  ]);
});

test("E5 a product name replaces the column only where one remains", () => {
  const agents = ["tidio", "smartsupp", "chatwoot", "ada"]
    .map((slug) => vendorOf("vendor:" + slug).agent);
  assert.deepEqual(agents, ["Lyro", "Mira", "Captain", "Ada AI Agent"]);
});

test("E5 the second pass added only vendors with two opened links", () => {
  const rulesOf = (slug) => vendorOf("vendor:" + slug).rules.map((rule) => rule.id);
  assert.deepEqual(rulesOf("ibm"), [
    "ibm/req/web-chat.global.assistant.watson.appdomain.cloud",
  ]);
  assert.deepEqual(rulesOf("zoho-salesiq"),
    ["zoho-salesiq/req/salesiq.zohopublic.com", "zoho-salesiq/mark/script#zsiqscript"]);
  assert.deepEqual(rulesOf("tawk-to"),
    ["tawk-to/req/embed.tawk.to", 'tawk-to/mark/script[src*="embed.tawk.to/"]']);
  const unsourced = ["kasisto", "interactions", "salesforce", "genesys", "liveperson", "kustomer",
    "nuance", "sierra", "decagon", "drift"];
  const shipped = data.vendors.map((vendor) => (vendor.id + " " + vendor.vendor).toLowerCase());
  assert.deepEqual(unsourced.filter((name) => shipped.some((each) => each.includes(name))), []);
});

test("E5 a host-only rule on a shared host is rejected", () => {
  const shared = data.sharedHosts;
  assert.deepEqual(shared, ["www.gstatic.com", "cdn.jsdelivr.net", "unpkg.com"]);
  const request = (match, host, path) =>
    ({kind: "request", match, host, ...(path === undefined ? {} : {path})});
  const fault = ["shared host without a path"];
  for (const host of shared) {
    assert.deepEqual(ruleFaults(request("host", host), shared), fault, host);
    assert.deepEqual(ruleFaults(request("host-suffix", host), shared), fault, host);
  }
  assert.deepEqual(ruleFaults(request("host-suffix", "gstatic.com"), shared), fault);
  assert.deepEqual(ruleFaults(request("host-path", "unpkg.com"), shared), ["path"]);
  assert.deepEqual(ruleFaults(request("host-path", "unpkg.com", "/"), shared), ["path"]);
  assert.deepEqual(ruleFaults(request("host", "a.example.com", "/x"), shared), ["path"]);
  assert.deepEqual(ruleFaults(request("host", "*.example.com"), shared), ["host"]);
  assert.deepEqual(ruleFaults(request("regex", "a.example.com"), shared), ["match"]);
  assert.deepEqual(ruleFaults({kind: "other"}, shared), ["kind"]);
  assert.deepEqual(ruleFaults(request("host-path", "unpkg.com", "/x/"), shared), []);

  for (const rule of allRules.filter((each) => each.kind === "request")) {
    assert.deepEqual(ruleFaults(rule, shared), [], rule.id);
  }
  const google = vendorOf("vendor:google-dialogflow").rules
    .filter((rule) => rule.kind === "request");
  assert.deepEqual(google.map((rule) => [rule.match, rule.host, rule.path]),
    [["host-path", "www.gstatic.com", "/dialogflow-console/fast/df-messenger/"]]);
  assert.deepEqual(vendorOf("vendor:qualified").rules
    .filter((rule) => rule.kind === "request")
    .map((rule) => [rule.match, rule.host]), [["host-suffix", "qualified.com"]]);
});

test("E5 marker rules are well formed", () => {
  const marker = (match, value, more) => ({kind: "marker", match, value, ...more});
  const bad = [
    marker("global", "window.Intercom"),
    marker("global", "a-b"),
    marker("global", ""),
    marker("selector", "a > b"),
    marker("selector", "div:has(a)"),
    marker("selector", "a, b"),
    marker("selector", 'script[src="x"]'),
    marker("selector", "a  b"),
    marker("selector", ""),
    marker("event", "two words", {evaluated: false}),
  ];
  for (const rule of bad) {
    assert.deepEqual(markerFaults(rule), ["value"], rule.match + " " + rule.value);
  }
  assert.deepEqual(markerFaults(marker("event", "ready")), ["evaluated"]);
  assert.deepEqual(markerFaults(marker("global", "a", {evaluated: false})), ["evaluated"]);
  assert.deepEqual(markerFaults(marker("xpath", "//a")), ["match"]);

  const markers = allRules.filter((rule) => rule.kind === "marker");
  for (const rule of markers) {
    assert.deepEqual(markerFaults(rule), [], rule.id);
  }
  assert.deepEqual(markers.filter((rule) => rule.match === "event").map((rule) => rule.value),
    ["tidioChat-ready", "gorgias-widget-loaded", "chatwoot:ready"]);
  assert.ok(!markers.some((rule) => rule.value === "#webchat"));
});

// ADR 0006: a name the site assigns shows what the site set, not that a widget is there.
const siteSetFaults = (rules, names) => rules
  .filter((rule) => rule.kind !== "request" && names.some(({value}) => value === rule.value))
  .map((rule) => rule.value);

test("E5 site-set marker names are sourced and no shipped marker uses one", () => {
  const names = data.siteSetNames;
  const marker = (value) => ({kind: "marker", match: "global", value});
  assert.deepEqual(siteSetFaults(
    [marker("hsConversationsSettings"), marker("HubSpotConversations")], names),
  ["hsConversationsSettings"]);

  assert.deepEqual(names.map((each) => each.value).sort(), [
    "Tawk_API", "__lc", "_smartsupp", "adaSettings", "chatwootSettings", "difyChatbotConfig",
    "gladlyConfig", "haptikInitSettings", "hsConversationsOnReady", "hsConversationsSettings",
    "intercomSettings", "watsonAssistantChatOptions", "ymConfig", "zEMessenger", "zESettings",
  ]);
  const vendorNames = new Set(data.vendors.map((vendor) => vendor.vendor));
  for (const {value, vendor, source} of names) {
    assert.match(value, IDENTIFIER);
    assert.ok(vendorNames.has(vendor), value);
    assert.match(source, /^https:\/\/\S+$/, value);
  }
  const hostMarkers = aiHosts.rules.flatMap((rule) => rule.markers);
  assert.deepEqual(siteSetFaults([...allRules, ...hostMarkers], names), []);
  assert.ok(allRules.some((rule) => rule.value === "HubSpotConversations"));
});

test("E5 every vendor keeps a rule that is evaluated", () => {
  const withNone = (vendors) => vendors
    .filter((vendor) => !vendor.rules.some((rule) => rule.evaluated !== false))
    .map((vendor) => vendor.id);
  const eventOnly = {id: "vendor:x", rules: [{kind: "marker", match: "event", evaluated: false}]};
  assert.deepEqual(withNone([eventOnly, {id: "vendor:y", rules: []}]), ["vendor:x", "vendor:y"]);
  assert.deepEqual(withNone(data.vendors), []);
});

test("E5 only the listed vendors prove the agent", () => {
  for (const vendor of data.vendors) {
    assert.ok(["widget", "agent"].includes(vendor.proves), vendor.id);
  }
  assert.deepEqual(data.vendors.filter((vendor) => vendor.proves === "agent")
    .map((vendor) => vendor.id), ["vendor:google-dialogflow", "vendor:botpress",
    "vendor:voiceflow", "vendor:chatbase", "vendor:docsbot", "vendor:kapa-ai", "vendor:inkeep"]);
});
