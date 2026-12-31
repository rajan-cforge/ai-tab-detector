import assert from "node:assert/strict";
import {beforeEach, test} from "node:test";
import {buildHostIndex} from "../../extension/core/match.js";
import {summarise} from "../../extension/core/summary.js";
import aiHosts from "../../extension/data/ai-hosts.js";
import {markerCheck} from "../../extension/page/marker-check.js";
import {runMarkerCheck} from "../../extension/worker/marker.js";
import {createStore} from "../../extension/worker/store.js";
import {callsTo, fakeChrome, settle} from "../support/fake-chrome.js";
import {tab} from "../support/tabs.js";

const chromeApi = fakeChrome();
globalThis.chrome = chromeApi;
await import("../../extension/worker/service-worker.js");
await settle();

const {fake} = chromeApi;
const data = {hostIndex: buildHostIndex(aiHosts.rules)};
const WIDGET = "https://widget.intercom.io/widget/abc";
const TRAFFIC = {rule: "intercom/req/widget.intercom.io", how: "traffic"};
const GLOBAL = {rule: "intercom/mark/window.Intercom", how: "marker"};
const OTHER = {rule: "livechat/mark/window.LiveChatWidget", how: "marker"};
const RULES = [
  {id: "a/selector", match: "selector", value: "#a"},
  {id: "b/global", match: "global", value: "b"},
];

const injections = () =>
  callsTo(chromeApi, "scripting.executeScript").map((call) => call.args[0]);
const badge = () => callsTo(chromeApi, "action.setBadgeText").at(-1).args[0].text;
const recordOf = (id) => fake.session["t:" + id];
const finds = (...ids) => ({world}) => (world === "MAIN" ? ids : []);
const request = async (tabId) => {
  chromeApi.webRequest.onBeforeRequest.fire({tabId, url: WIDGET});
  await settle();
};
const updated = (page, changeInfo) => chromeApi.tabs.onUpdated.fire(page.id, changeInfo, page);

// Tab ids are never used twice in a browser session, so each test takes a new one.
let nextId = 0;
function open(url, extra) {
  nextId += 1;
  const page = tab(nextId, url, extra);
  fake.tabs = [...fake.tabs, page];
  return page;
}

beforeEach(() => {
  fake.calls.length = 0;
  fake.tabs = [];
  fake.runScript = () => [];
});

test("E5 a tab load starts the marker check with no popup message", async () => {
  const page = open("https://example.com/");
  let messages = 0;
  chromeApi.runtime.onMessage.addListener(() => {
    messages += 1;
  });
  await updated(page, {status: "complete"});
  assert.deepEqual(injections().map(({target}) => target.tabId), [page.id, page.id]);
  assert.ok(injections().every(({func}) => func === markerCheck));
  assert.equal(recordOf(page.id).checked, true);
  assert.equal(messages, 0);
});

test("E5 selector rules are sent to the isolated world and only global rules to MAIN", async () => {
  await updated(open("https://example.com/"), {status: "complete"});
  const sent = Object.fromEntries(injections().map(({world, args}) => [world, args[0]]));
  assert.deepEqual(Object.keys(sent).sort(), ["ISOLATED", "MAIN"]);
  assert.equal(injections().length, 2);
  assert.ok(sent.ISOLATED.length > 0 && sent.MAIN.length > 0);
  assert.ok(sent.ISOLATED.every((rule) => rule.match === "selector"));
  assert.ok(sent.MAIN.every((rule) => rule.match === "global"));
  assert.ok(sent.MAIN.some((rule) => rule.id === GLOBAL.rule));
  assert.ok(sent.ISOLATED.some((rule) => rule.id.startsWith("mail.google.com/")));
  for (const rule of [...sent.ISOLATED, ...sent.MAIN]) {
    assert.deepEqual(Object.keys(rule).sort(), ["id", "match", "value"]);
  }

  for (const [rule, world] of [[RULES[0], "ISOLATED"], [RULES[1], "MAIN"]]) {
    const other = fakeChrome();
    await runMarkerCheck(other, createStore(other.storage.session), 1, [rule]);
    assert.deepEqual(callsTo(other, "scripting.executeScript").map((call) => call.args[0].world),
      [world], "a kind with no rule makes no call");
  }
});

test("E5 the check targets the top frame only", async () => {
  const page = open("https://example.com/");
  await updated(page, {status: "complete"});
  assert.deepEqual(injections().map(({target}) => target),
    [{tabId: page.id}, {tabId: page.id}]);
});

test("E5 a tab is checked only when both calls returned", async () => {
  const other = fakeChrome();
  const store = createStore(other.storage.session);
  let answerMain;
  other.fake.runScript = ({world}) => (world === "MAIN"
    ? new Promise((resolve) => {
      answerMain = resolve;
    })
    : ["a/selector"]);
  const run = runMarkerCheck(other, store, 1, RULES);
  await settle();
  assert.deepEqual(other.fake.session, {}, "one answer is not enough");
  answerMain(["b/global"]);
  assert.equal(await run, "checked");
  assert.deepEqual(await store.get(1), {gen: 0, checked: true, failed: false, evidence: [
    {rule: "a/selector", how: "marker"}, {rule: "b/global", how: "marker"}]});

  other.fake.runScript = ({world}) => (world === "MAIN" ? new Promise(() => {}) : []);
  assert.equal(await runMarkerCheck(other, store, 2, RULES, 5), "failed");
  assert.deepEqual(await store.get(2), {gen: 0, checked: false, failed: true, evidence: []});

  other.fake.runScript = ({world}) => {
    if (world === "ISOLATED") {
      throw new Error("No tab with id");
    }
    return [];
  };
  assert.equal(await runMarkerCheck(other, store, 3, RULES), "failed");
  assert.equal((await store.get(3)).checked, false);
});

test("E5 two hanging calls share one 2000 ms limit", async (t) => {
  t.mock.timers.enable({apis: ["setTimeout"]});
  const other = fakeChrome();
  other.fake.runScript = () => new Promise(() => {});
  let outcome = null;
  runMarkerCheck(other, createStore(other.storage.session), 1, RULES).then((value) => {
    outcome = value;
  });
  await settle();
  t.mock.timers.tick(1999);
  await settle();
  assert.equal(outcome, null);
  t.mock.timers.tick(1);
  await settle();
  assert.equal(outcome, "failed");
});

test("E8 a late result for an older page is dropped", async () => {
  const other = fakeChrome();
  const store = createStore(other.storage.session);
  const answers = [];
  other.fake.runScript = () => new Promise((resolve) => answers.push(resolve));
  const late = runMarkerCheck(other, store, 1, RULES);
  await settle();
  await store.update(1, (record) => ({...record, gen: record.gen + 1}));
  answers.forEach((answer) => answer(["a/selector", "b/global"]));
  assert.equal(await late, "skipped");
  assert.deepEqual(await store.get(1), {gen: 1, checked: false, failed: false, evidence: []});

  // The same through the worker's own events: the first page answers after the second loads.
  const page = open("https://example.com/");
  const waiting = [];
  fake.runScript = () => new Promise((resolve) => waiting.push(resolve));
  const first = updated(page, {status: "complete"});
  await settle();
  await updated(page, {status: "loading", url: "https://example.org/"});
  waiting.forEach((answer) => answer([GLOBAL.rule]));
  await first;
  assert.deepEqual(recordOf(page.id), {gen: 1, checked: false, failed: false, evidence: []});
});

test("E8 a check that ends after its tab closed leaves no record", async () => {
  const page = open("https://example.com/");
  const waiting = [];
  fake.runScript = () => new Promise((resolve) => waiting.push(resolve));
  const check = updated(page, {status: "complete"});
  await settle();
  await chromeApi.tabs.onRemoved.fire(page.id, {isWindowClosing: false});
  waiting.forEach((answer) => answer([]));
  await check;
  assert.equal(recordOf(page.id), undefined);
});

test("E8 a load to a new address resets the tab's evidence", async () => {
  const url = "https://example.org/";
  const events = [
    [{status: "loading", url}, "loading"],
    [{url}, "loading"],
  ];
  for (const [changeInfo, status] of events) {
    const page = open("https://example.com/");
    fake.runScript = finds(GLOBAL.rule);
    await request(page.id);
    await updated(page, {status: "complete"});
    assert.deepEqual(recordOf(page.id).evidence, [TRAFFIC, GLOBAL]);
    await chromeApi.tabs.onUpdated.fire(page.id, changeInfo, {...page, url, status});
    assert.deepEqual(recordOf(page.id), {gen: 1, checked: false, failed: false, evidence: []});
  }
});

test("E8 a new address on a page that is not loading keeps the evidence", async () => {
  const page = open("https://example.com/");
  await request(page.id);
  const before = structuredClone(recordOf(page.id));
  await updated(page, {url: "https://example.com/#part"});
  assert.deepEqual(recordOf(page.id), before);
});

test("E8 a loading event without a new address keeps traffic evidence", async () => {
  const page = open("https://example.com/");
  fake.runScript = finds(GLOBAL.rule);
  await request(page.id);
  await updated(page, {status: "complete"});
  await updated({...page, status: "loading"}, {status: "loading"});
  assert.equal(recordOf(page.id).gen, 1);
  assert.equal(recordOf(page.id).checked, false);
  assert.ok(recordOf(page.id).evidence.some((each) => each.rule === TRAFFIC.rule));

  fake.runScript = finds(OTHER.rule);
  await updated(page, {status: "complete"});
  assert.deepEqual(recordOf(page.id),
    {gen: 1, checked: true, failed: false, evidence: [TRAFFIC, OTHER]});
});

test("E8 a restricted or asleep tab is not injected", async () => {
  const pages = [
    open("chrome://extensions/"),
    open("https://chromewebstore.google.com/"),
    open("file:///Users/owner/notes.txt"),
    open(undefined),
    open("https://example.com/", {discarded: true}),
    open("https://example.com/", {frozen: true}),
    open("https://example.com/", {status: "unloaded"}),
  ];
  for (const page of pages) {
    await updated(page, {status: "complete"});
    assert.equal(recordOf(page.id), undefined, page.url);
  }
  assert.equal(injections().length, 0);
});

test("E8 a tab that wakes up is checked if it was not", async () => {
  for (const key of ["frozen", "discarded"]) {
    const page = open("https://example.com/");
    const before = injections().length;
    await updated({...page, [key]: true}, {[key]: true});
    await updated({...page, status: "loading"}, {[key]: false});
    assert.equal(injections().length, before, "still loading: its complete event will follow");
    await updated(page, {[key]: false});
    assert.equal(injections().length, before + 2);
    assert.equal(recordOf(page.id).checked, true);
    await updated(page, {[key]: false});
    assert.equal(injections().length, before + 2, "already checked");
  }
});

test("E8 the icon count follows tab open, update and close", async () => {
  const plain = open("https://example.com/");
  await chromeApi.tabs.onCreated.fire(plain);
  assert.equal(badge(), "0");
  const listed = open("https://claude.ai/new");
  await chromeApi.tabs.onCreated.fire(listed);
  assert.equal(badge(), "1");

  await request(plain.id);
  assert.equal(badge(), "2", "a chatbot seen in traffic counts with no tab event");

  fake.tabs = [plain, {...listed, url: "https://example.org/"}];
  await updated(fake.tabs[1], {status: "loading", url: "https://example.org/"});
  assert.equal(badge(), "1");
  fake.runScript = finds(GLOBAL.rule);
  await updated(fake.tabs[1], {status: "complete"});
  assert.equal(badge(), "2", "a marker counts as soon as the check ends");

  fake.tabs = [fake.tabs[1]];
  await chromeApi.tabs.onRemoved.fire(plain.id, {isWindowClosing: false});
  assert.equal(badge(), "1");
});

test("E8 the icon count equals the summary's AI count", async () => {
  const pages = ["https://claude.ai/", "https://a.example/", "https://b.example/",
    "chrome://extensions/", "https://mail.google.com/"].map((url) => open(url));
  await request(pages[1].id);
  await Promise.all(pages.map((page) => updated(page, {status: "complete"})));
  const {ai} = summarise(fake.tabs, fake.session, data);
  assert.equal(ai, 3);
  assert.equal(badge(), String(ai));
});

test("E8 events that arrive together end with the newest count", async () => {
  open("https://claude.ai/new");
  const query = chromeApi.tabs.query;
  const answers = [];
  chromeApi.tabs.query = () => new Promise((resolve) => answers.push(resolve));
  const old = fake.tabs;
  const first = chromeApi.tabs.onCreated.fire(old[0]);
  await settle();
  const second = chromeApi.tabs.onCreated.fire(old[0]);
  const third = chromeApi.tabs.onCreated.fire(old[0]);
  await settle();
  assert.equal(answers.length, 1, "one count at a time");
  answers[0](old);
  await settle();
  answers[1]([]);
  await Promise.all([first, second, third]);
  chromeApi.tabs.query = query;
  assert.equal(answers.length, 2, "events that wait share one count");
  assert.equal(badge(), "0");
});
