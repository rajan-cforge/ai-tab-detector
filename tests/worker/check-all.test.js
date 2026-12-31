import assert from "node:assert/strict";
import {test} from "node:test";
import {buildHostIndex} from "../../extension/core/match.js";
import {summarise} from "../../extension/core/summary.js";
import aiHosts from "../../extension/data/ai-hosts.js";
import restricted from "../../extension/data/restricted-pages.js";
import {checkAll} from "../../extension/worker/check-all.js";
import {createStore} from "../../extension/worker/store.js";
import {hundredTabs} from "../fixtures/tabs-100.js";
import {callsTo, fakeChrome, settle} from "../support/fake-chrome.js";
import {tab} from "../support/tabs.js";

const hosts = {hostIndex: buildHostIndex(aiHosts.rules)};
const markerRules = [
  {id: "a/selector", match: "selector", value: "#a"},
  {id: "b/global", match: "global", value: "b"},
];
const data = {markerRules, restricted};
const READABLE = 91;
const FAILING = 50;

// `click` is one press of the button; the fake's clock stands at 1000 unless given.
function setup(tabs = hundredTabs(), runScript = () => []) {
  const chromeApi = fakeChrome(tabs);
  chromeApi.fake.runScript = runScript;
  const store = createStore(chromeApi.storage.session);
  const click = (options) => checkAll(chromeApi, store, data, {now: () => 1000, ...options});
  const summary = () => summarise(tabs, chromeApi.fake.session, hosts);
  return {chromeApi, fake: chromeApi.fake, store, click, summary};
}

const siteTabs = (count) =>
  Array.from({length: count}, (_, index) => tab(index + 1, "https://s" + index + ".example/"));
const injected = (chromeApi) =>
  callsTo(chromeApi, "scripting.executeScript").map(({args}) => args[0].target.tabId);
const progress = (chromeApi) => callsTo(chromeApi, "storage.session.set")
  .map(({args}) => args[0].check).filter(Boolean);
const failsOn = (id) => ({target}) => {
  if (target.tabId === id) {
    throw new Error("No tab with id");
  }
  return [];
};
const hangs = () => new Promise(() => {});

// Moves the fake clock until the run ends; gives the time it took.
async function runClock(t, run, limit) {
  let ended = false;
  run.then(() => {
    ended = true;
  });
  await settle();
  let passed = 0;
  while (!ended && passed < limit) {
    t.mock.timers.tick(100);
    passed += 100;
    await settle();
  }
  assert.ok(ended, "still running after " + limit + " ms");
  return passed;
}

test("E4 one click runs the marker check on every readable, awake tab", async () => {
  const {chromeApi, click, summary} = setup();
  assert.ok(summary().notChecked > 0);
  assert.deepEqual(await click(), {total: READABLE, failed: 0});
  const expected = hundredTabs().map(({id}) => id).filter((id) => id < 14 || id > 22);
  assert.equal(expected.length, READABLE);
  assert.deepEqual([...new Set(injected(chromeApi))].sort((a, b) => a - b), expected);
  assert.equal(injected(chromeApi).length, READABLE * 2);
  assert.equal(summary().notChecked, 0);
  assert.deepEqual(summary().cantCheck, {asleep: 5, restricted: 4});
});

test("E4 progress is written as done of total", async () => {
  const {chromeApi, fake, click} = setup();
  let told = 0;
  await click({onProgress: () => {
    told += 1;
  }});
  const steps = progress(chromeApi);
  assert.deepEqual(steps[0],
    {state: "running", done: 0, total: READABLE, failed: 0, startedAt: 1000, updatedAt: 1000});
  assert.deepEqual(steps.slice(1, -1).map(({done}) => done),
    Array.from({length: READABLE}, (_, index) => index + 1));
  assert.ok(steps.slice(0, -1).every(({state, total}) =>
    state === "running" && total === READABLE));
  assert.deepEqual(fake.session.check, {state: "done", done: READABLE, total: READABLE,
    failed: 0, startedAt: 1000, updatedAt: 1000});
  assert.equal(told, READABLE);
});

test("E4 with no tab to check the run ends at once", async () => {
  const {chromeApi, fake, click} = setup([tab(1, "chrome://extensions/")]);
  assert.deepEqual(await click(), {total: 0, failed: 0});
  assert.equal(fake.session.check.state, "done");
  assert.deepEqual(injected(chromeApi), []);
});

test("E4 a tab whose check fails stays not checked and is counted as failed", async () => {
  const {fake, click, summary} = setup(hundredTabs(), failsOn(FAILING));
  assert.deepEqual(await click(), {total: READABLE, failed: 1});
  assert.equal(fake.session.check.failed, 1);
  assert.equal(fake.session.check.state, "done");
  const {byTab, notChecked, failed} = summary();
  assert.equal(notChecked, 1);
  assert.equal(failed, 1);
  assert.equal(byTab[FAILING].bucket, "notChecked");
});

test("E4 a second run where it succeeds leaves none", async () => {
  const {fake, click, summary} = setup(hundredTabs(), failsOn(FAILING));
  await click();
  assert.equal(summary().notChecked, 1);
  fake.runScript = () => [];
  assert.deepEqual(await click(), {total: READABLE, failed: 0});
  assert.equal(summary().notChecked, 0);
  assert.equal(summary().failed, 0);
  assert.equal(fake.session.check.failed, 0);
});

test("E4 listed tabs keep their answers", async () => {
  const {click, summary} = setup();
  const before = summary();
  await click();
  const after = summary();
  assert.ok(before.ai > 0);
  assert.equal(after.ai, before.ai);
  for (const [id, answer] of Object.entries(before.byTab)) {
    if (answer.bucket === "ai") {
      assert.deepEqual(after.byTab[id], answer);
    }
  }
});

test("E4 at most 20 checks run at once", async () => {
  const open = [];
  const {chromeApi, click} = setup(siteTabs(50),
    ({target}) => new Promise((resolve) => open.push({id: target.tabId, resolve})));
  const run = click();
  let most = 0;
  let answered = 0;
  await settle();
  while (open.length > 0) {
    most = Math.max(most, new Set(open.map(({id}) => id)).size);
    // Answers one tab, so the next can start only in the place it leaves.
    const {id} = open[0];
    open.filter((each) => each.id === id).forEach(({resolve}) => resolve([]));
    open.splice(0, open.length, ...open.filter((each) => each.id !== id));
    answered += 1;
    await settle();
  }
  assert.deepEqual(await run, {total: 50, failed: 0});
  assert.equal(most, 20);
  assert.equal(answered, 50);
  assert.equal(injected(chromeApi).length, 100);
});

test("E4 100 hanging tabs end within 10 seconds", async (t) => {
  t.mock.timers.enable({apis: ["setTimeout", "Date"]});
  const {fake, click} = setup(siteTabs(100), hangs);
  const run = click({now: Date.now});
  assert.ok(await runClock(t, run, 10000) <= 10000);
  assert.deepEqual(await run, {total: 100, failed: 100});
  assert.equal(fake.session.check.state, "done");
});

test("E4 a 200-tab run writes progress at least every 2 seconds", async (t) => {
  t.mock.timers.enable({apis: ["setTimeout", "Date"]});
  // Every third tab answers late; the others never do.
  const slow = ({target}) => (target.tabId % 3 === 0
    ? new Promise((resolve) => setTimeout(() => resolve([]), 700))
    : hangs());
  for (const runScript of [hangs, slow]) {
    const {chromeApi, click} = setup(siteTabs(200), runScript);
    await runClock(t, click({now: Date.now}), 20000);
    const times = progress(chromeApi).map(({updatedAt}) => updatedAt);
    assert.equal(times.length, 202);
    const gaps = times.slice(1).map((time, index) => time - times[index]);
    assert.ok(Math.max(...gaps) <= 2000, "longest gap " + Math.max(...gaps));
    assert.ok(Math.min(...gaps) >= 0);
  }
});

test("E4 every progress step writes updatedAt", async () => {
  const {chromeApi, click} = setup(siteTabs(30));
  let time = 5000;
  await click({now: () => {
    time += 1;
    return time;
  }});
  const steps = progress(chromeApi);
  assert.equal(steps.length, 32);
  steps.slice(1).forEach((step, index) => {
    assert.ok(step.updatedAt > steps[index].updatedAt);
    assert.equal(step.startedAt, steps[0].startedAt);
  });
});

test("E4 a second click while running starts nothing", async () => {
  const {chromeApi, fake, store, click} = setup();
  const running = {state: "running", done: 3, total: 9, failed: 1, startedAt: 1, updatedAt: 1000};
  await store.setCheck(running);
  assert.deepEqual(await click({now: () => 6000}), {total: 9, failed: 1});
  assert.deepEqual(fake.session.check, running);
  assert.deepEqual(injected(chromeApi), []);
});

test("E4 two clicks at the same moment start one run", async () => {
  const {chromeApi, click} = setup();
  await Promise.all([click(), click()]);
  assert.equal(injected(chromeApi).length, READABLE * 2);
  assert.equal(progress(chromeApi).filter(({done}) => done === 0).length, 1);
});

test("E4 a click on a stale run starts a new one", async () => {
  const {chromeApi, fake, store, click} = setup();
  await store.setCheck(
    {state: "running", done: 3, total: 9, failed: 1, startedAt: 1, updatedAt: 1000});
  assert.deepEqual(await click({now: () => 6001}), {total: READABLE, failed: 0});
  assert.equal(injected(chromeApi).length, READABLE * 2);
  assert.deepEqual(fake.session.check, {state: "done", done: READABLE, total: READABLE,
    failed: 0, startedAt: 6001, updatedAt: 6001});
});

test("E4 a run that was replaced stops and writes no more progress", async () => {
  const waiting = [];
  const {chromeApi, fake, click} = setup(siteTabs(30),
    () => new Promise((resolve) => waiting.push(resolve)));
  const old = click();
  await settle();
  fake.runScript = () => [];
  await click({now: () => 9000});
  const last = structuredClone(fake.session.check);
  const calls = injected(chromeApi).length;
  waiting.forEach((answer) => answer([]));
  await old;
  assert.deepEqual(fake.session.check, last);
  assert.equal(last.startedAt, 9000);
  assert.equal(injected(chromeApi).length, calls, "the tabs it had left are not checked twice");
});

test("E4 a failed write does not stop the run", async () => {
  const {chromeApi, fake, click, summary} = setup(siteTabs(30));
  const set = chromeApi.storage.session.set;
  let writes = 0;
  chromeApi.storage.session.set = (items) => {
    writes += 1;
    // One tab record and one progress step are lost.
    const lost = "t:5" in items || (items.check && items.check.done === 7);
    return lost ? Promise.reject(new Error("quota")) : set(items);
  };
  assert.deepEqual(await click(), {total: 30, failed: 1});
  assert.ok(writes > 30);
  assert.deepEqual([fake.session.check.state, fake.session.check.done], ["done", 30]);
  assert.equal(summary().notChecked, 1);
});
