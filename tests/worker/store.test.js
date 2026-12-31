import assert from "node:assert/strict";
import {test} from "node:test";
import {buildHostIndex} from "../../extension/core/match.js";
import {summarise} from "../../extension/core/summary.js";
import aiHosts from "../../extension/data/ai-hosts.js";
import {createStore} from "../../extension/worker/store.js";
import {callsTo, fakeChrome, settle} from "../support/fake-chrome.js";
import {tab} from "../support/tabs.js";

const EMPTY = {gen: 0, checked: false, failed: false, evidence: []};
const IDLE = {state: "idle", done: 0, total: 0, failed: 0, startedAt: 0, updatedAt: 0};
const REQUEST = {tabId: 1, url: "https://widget.intercom.io/widget/abc"};
const FOUND = [{rule: "intercom/req/widget.intercom.io", how: "traffic"}];

// A fresh copy of the worker, as after Chrome stopped it; `session` is what is left.
let loads = 0;
async function loadWorker(tabs, session = {}) {
  const chromeApi = fakeChrome(tabs);
  chromeApi.fake.session = session;
  globalThis.chrome = chromeApi;
  loads += 1;
  await import("../../extension/worker/service-worker.js?load=" + loads);
  await settle();
  return chromeApi;
}

test("E8 a tab with no record reads as an empty one", async () => {
  const chromeApi = fakeChrome();
  const store = createStore(chromeApi.storage.session);
  assert.deepEqual(await store.get(1), EMPTY);
  assert.deepEqual(chromeApi.fake.session, {});
});

test("E8 updates made together all land, in order", async () => {
  const chromeApi = fakeChrome();
  const store = createStore(chromeApi.storage.session);
  const add = (rule) => (record) => ({...record, evidence: [...record.evidence, rule]});
  const results = await Promise.all([
    store.update(1, add("a")),
    store.update(1, add("b")),
    store.update(2, add("c")),
    store.update(1, add("d")),
  ]);
  assert.deepEqual(results.map((record) => record.evidence),
    [["a"], ["a", "b"], ["c"], ["a", "b", "d"]]);
  assert.deepEqual(await store.get(1), {...EMPTY, evidence: ["a", "b", "d"]});
  assert.deepEqual(Object.keys(chromeApi.fake.session).sort(), ["t:1", "t:2"]);
});

test("E8 two updates to one tab both land", async () => {
  const chromeApi = fakeChrome();
  const store = createStore(chromeApi.storage.session);
  store.update(1, (record) => ({...record, gen: record.gen + 1}));
  store.update(1, (record) => ({...record, checked: true}));
  assert.deepEqual(await store.get(1), {...EMPTY, gen: 1, checked: true},
    "a read waits for the updates asked for before it");
});

test("E8 an update that changes nothing writes nothing", async () => {
  const chromeApi = fakeChrome();
  const store = createStore(chromeApi.storage.session);
  assert.deepEqual(await store.update(1, (record) => record), EMPTY);
  assert.equal(callsTo(chromeApi, "storage.session.set").length, 0);
});

test("E8 a failed write stops only itself", async () => {
  const chromeApi = fakeChrome();
  const store = createStore(chromeApi.storage.session);
  chromeApi.fake.writeError = new Error("quota");
  await assert.rejects(store.update(1, (record) => ({...record, checked: true})), /quota/);
  chromeApi.fake.writeError = null;
  const next = await store.update(1, (record) => ({...record, gen: record.gen + 1}));
  assert.deepEqual(next, {...EMPTY, gen: 1});
  assert.equal(callsTo(chromeApi, "storage.session.set").length, 2);
});

test("E8 findings survive a fresh load of the worker module", async () => {
  const tabs = [tab(1, "https://example.com/")];
  const first = await loadWorker(tabs);
  first.webRequest.onBeforeRequest.fire(REQUEST);
  await settle();
  await first.tabs.onUpdated.fire(1, {status: "complete"}, tabs[0]);
  const left = structuredClone(first.fake.session);
  assert.deepEqual(left, {"t:1": {gen: 0, checked: true, failed: false, evidence: FOUND}});

  const second = await loadWorker(tabs, left);
  assert.deepEqual(second.fake.session["t:1"].evidence, FOUND);
  assert.deepEqual(callsTo(second, "action.setBadgeText").at(-1).args, [{text: "1"}],
    "the new worker counts what the old one found");
});

test("E8 a closed tab is removed", async () => {
  const tabs = [tab(1, "https://example.com/"), tab(2, "https://example.org/")];
  const chromeApi = await loadWorker(tabs);
  for (const {id} of tabs) {
    chromeApi.webRequest.onBeforeRequest.fire({...REQUEST, tabId: id});
  }
  await settle();
  assert.deepEqual(Object.keys(chromeApi.fake.session), ["t:1", "t:2"]);

  chromeApi.fake.tabs = [tabs[1]];
  await chromeApi.tabs.onRemoved.fire(1, {isWindowClosing: false});
  assert.deepEqual(Object.keys(chromeApi.fake.session), ["t:2"]);

  // A page can still send a request while its tab closes.
  chromeApi.webRequest.onBeforeRequest.fire(REQUEST);
  await settle();
  assert.deepEqual(Object.keys(chromeApi.fake.session), ["t:2"]);

  // Tab 2 closes while the worker is stopped: the next start drops its record.
  const next = await loadWorker([], chromeApi.fake.session);
  assert.deepEqual(next.fake.session, {});
});

test("E8 reconcile keeps open tabs and the check record", async () => {
  const chromeApi = fakeChrome();
  const store = createStore(chromeApi.storage.session);
  const raise = (record) => ({...record, gen: 1});
  await Promise.all([store.update(1, raise), store.update(2, raise), store.setCheck(IDLE)]);
  await store.reconcile([2, 3]);
  assert.deepEqual(Object.keys(chromeApi.fake.session).sort(), ["check", "t:2"]);
  await store.reconcile([2]);
  assert.equal(callsTo(chromeApi, "storage.session.remove").length, 1);
});

test("E8 the check record is kept apart from the tab records", async () => {
  const chromeApi = fakeChrome();
  const store = createStore(chromeApi.storage.session);
  assert.deepEqual(await store.getCheck(), IDLE);
  assert.deepEqual(await store.all(), {records: {}, check: IDLE});

  const running = {...IDLE, state: "running", total: 4, startedAt: 10, updatedAt: 10};
  await store.setCheck(running);
  const record = await store.update(5, (old) => ({...old, gen: 2}));
  assert.deepEqual(await store.getCheck(), running);
  assert.deepEqual(await store.all(), {records: {"t:5": record}, check: running});
});

test("E8 a stored record has no address or title", async () => {
  const page = tab(1, "https://example.com/private?q=1", {title: "Private title"});
  const chromeApi = await loadWorker([page]);
  await chromeApi.tabs.onUpdated.fire(1, {status: "loading", url: page.url}, page);
  chromeApi.webRequest.onBeforeRequest.fire(REQUEST);
  await settle();
  await chromeApi.tabs.onUpdated.fire(1, {status: "complete", title: page.title}, page);

  assert.deepEqual(Object.keys(chromeApi.fake.session), ["t:1"]);
  const record = chromeApi.fake.session["t:1"];
  assert.deepEqual(Object.keys(record).sort(), ["checked", "evidence", "failed", "gen"]);
  assert.equal(record.evidence.length, 1);
  assert.deepEqual(Object.keys(record.evidence[0]).sort(), ["how", "rule"]);
  for (const {args} of callsTo(chromeApi, "storage.session.set")) {
    assert.doesNotMatch(JSON.stringify(args), /example\.com|rivate/);
  }
});

test("E11 an empty store and 50 tabs give list answers for every listed host", async () => {
  const data = {hostIndex: buildHostIndex(aiHosts.rules)};
  const store = createStore(fakeChrome().storage.session);
  const {records} = await store.all();
  assert.deepEqual(records, {});
  for (let start = 0; start < aiHosts.rules.length; start += 40) {
    const listed = aiHosts.rules.slice(start, start + 40);
    const tabs = Array.from({length: 50}, (_, index) =>
      tab(index + 1, "https://" + (listed[index]?.host || "site" + index + ".example") + "/"));
    const summary = summarise(tabs, records, data);
    assert.equal(summary.ai, listed.length);
    assert.equal(summary.notChecked, 50 - listed.length);
    listed.forEach((rule, index) => {
      assert.deepEqual(summary.byTab[index + 1].findings.map(({how, rule: id}) => [how, id]),
        [["list", rule.id]]);
    });
  }
});

test("E1 the fake chrome answers from its own state and fires events", async () => {
  const chromeApi = fakeChrome();
  chromeApi.fake.extensions = [{id: "abc", name: "Example"}];
  assert.deepEqual(await chromeApi.management.getAll(), [{id: "abc", name: "Example"}]);
  await chromeApi.storage.session.set({a: 1, b: {c: 2}});
  assert.deepEqual(await chromeApi.storage.session.get(["a", "missing"]), {a: 1});
  assert.deepEqual(await chromeApi.storage.session.get(undefined), {a: 1, b: {c: 2}});
  const seen = [];
  chromeApi.webRequest.onBeforeRequest.addListener((details) => seen.push(details.tabId));
  await chromeApi.webRequest.onBeforeRequest.fire({tabId: 5});
  assert.deepEqual(seen, [5]);
  assert.deepEqual(chromeApi.fake.calls.map((call) => call.name),
    ["management.getAll", "storage.session.set", "storage.session.get", "storage.session.get"]);
});
