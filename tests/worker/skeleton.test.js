import assert from "node:assert/strict";
import {test} from "node:test";
import {buildHostIndex} from "../../extension/core/match.js";
import {summarise} from "../../extension/core/summary.js";
import aiHosts from "../../extension/data/ai-hosts.js";
import {markerCheck} from "../../extension/page/marker-check.js";
import {runMarkerCheck} from "../../extension/worker/marker.js";
import {createStore} from "../../extension/worker/store.js";
import {callsTo, fakeChrome, settle} from "../support/fake-chrome.js";
import {tab} from "../support/tabs.js";

const data = {hostIndex: buildHostIndex(aiHosts.rules)};
const tabs = [tab(7, "https://example.com/"), tab(8, "https://chatgpt.com/")];
const chromeApi = fakeChrome(tabs);
globalThis.chrome = chromeApi;
await import("../../extension/worker/service-worker.js");
await settle();

test("E1 the worker registers its listeners at top level", () => {
  const events = [
    chromeApi.runtime.onInstalled,
    chromeApi.runtime.onStartup,
    chromeApi.tabs.onCreated,
    chromeApi.tabs.onUpdated,
    chromeApi.tabs.onRemoved,
    chromeApi.webRequest.onBeforeRequest,
  ];
  assert.deepEqual(events.map((event) => event.listeners.length), [1, 1, 1, 1, 1, 1]);
});

test("E5 a tab load runs the page check and stores checked with no popup message", async () => {
  assert.equal(callsTo(chromeApi, "scripting.executeScript").length, 0);
  assert.deepEqual(chromeApi.fake.session, {});
  assert.equal(summarise(tabs, await chromeApi.storage.session.get(null), data).noFinding, 0);

  await chromeApi.tabs.onUpdated.fire(7, {status: "complete"}, tabs[0]);

  const runs = callsTo(chromeApi, "scripting.executeScript");
  assert.equal(runs.length, 2);
  assert.deepEqual(runs.map(({args: [{args, ...injection}]}) => injection), [
    {target: {tabId: 7}, func: markerCheck, world: "ISOLATED"},
    {target: {tabId: 7}, func: markerCheck, world: "MAIN"},
  ]);
  assert.deepEqual(chromeApi.fake.session,
    {"t:7": {gen: 0, checked: true, failed: false, evidence: []}});
  const {byTab, ...counts} = summarise(tabs, await chromeApi.storage.session.get(null), data);
  assert.equal(byTab[7].bucket, "noFinding");
  assert.deepEqual(counts, {total: 2, ai: 1, noFinding: 1, notChecked: 0,
    cantCheck: {asleep: 0, restricted: 0}, failed: 0});
});

test("E5 a tab that is still loading starts no page check", async () => {
  const before = callsTo(chromeApi, "scripting.executeScript").length;
  await chromeApi.tabs.onUpdated.fire(8, {status: "loading"}, tabs[1]);
  await chromeApi.tabs.onUpdated.fire(8, {title: "New title"}, tabs[1]);
  assert.equal(callsTo(chromeApi, "scripting.executeScript").length, before);
  assert.deepEqual(chromeApi.fake.session["t:8"],
    {gen: 1, checked: false, failed: false, evidence: []});
});

test("E4 a page check that fails leaves the tab unchecked", async () => {
  const before = summarise(tabs, chromeApi.fake.session, data).noFinding;
  chromeApi.fake.scriptError = new Error("Cannot access a chrome:// URL");
  await chromeApi.tabs.onUpdated.fire(8, {status: "complete"}, tabs[1]);
  chromeApi.fake.scriptError = null;
  const {gen, ...record} = chromeApi.fake.session["t:8"];
  assert.ok(gen <= 1, "0 when this test runs alone, 1 after the load above");
  assert.deepEqual(record, {checked: false, failed: true, evidence: []});
  assert.equal(summarise(tabs, chromeApi.fake.session, data).noFinding, before);
});

test("E4 the page check returns no rule id for an empty rule list", () => {
  assert.deepEqual(markerCheck([]), []);
});

test("E5 the page check stores nothing but the record", async () => {
  const other = fakeChrome();
  const store = createStore(other.storage.session);
  const rules = [{id: "a/selector", match: "selector", value: "#a"}];
  assert.equal(await runMarkerCheck(other, store, 3, rules), "checked");
  assert.deepEqual(await store.get(3), {gen: 0, checked: true, failed: false, evidence: []});
  assert.deepEqual(Object.keys(other.fake.session), ["t:3"]);
  assert.deepEqual(Object.keys(other.fake.session["t:3"]).sort(),
    ["checked", "evidence", "failed", "gen"]);
});
