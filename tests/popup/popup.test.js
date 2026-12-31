import assert from "node:assert/strict";
import {test} from "node:test";
import permissions from "../../extension/data/permissions.js";
import theme from "../../extension/data/theme.js";
import words from "../../extension/data/words.js";
import {applyTheme, renderTabs} from "../../extension/popup/render.js";
import {CLAUDE, INSTALLED, reachTabs, SELF_ID} from "../fixtures/management.js";
import {callsTo, fakeChrome, settle} from "../support/fake-chrome.js";
import {allText, byClass, fakeDocument} from "../support/fake-dom.js";
import {tab, twentyTabs} from "../support/tabs.js";

const NOW = 1_000_000;
const CHECKED = {gen: 0, checked: true, failed: false, evidence: []};
const RUNNING = {state: "running", done: 1, total: 15, failed: 0, startedAt: NOW, updatedAt: NOW};

const textOf = (node, name) => byClass(node, name).map((item) => item.textContent);
const gone = async () => {
  throw new Error("gone");
};

function setUp(session = {}) {
  const chromeApi = fakeChrome(twentyTabs());
  chromeApi.fake.session = session;
  globalThis.chrome = chromeApi;
  globalThis.document = fakeDocument();
  const [s1, s2] = ["s1", "s2"].map((id) => globalThis.document.getElementById(id));
  return {chromeApi, fake: chromeApi.fake, s1, s2};
}

// A new query string loads the module again: one popup per opening.
let loads = 0;
async function load() {
  loads += 1;
  await import("../../extension/popup/popup.js?load=" + loads);
}

async function openPopup(session) {
  const popup = setUp(session);
  await load();
  return popup;
}

test("E1 the popup shows the tab count and the AI tile", async () => {
  const {chromeApi, s1} = setUp({"t:4": CHECKED});
  await import("../../extension/popup/popup.js");

  assert.deepEqual(textOf(s1, "title"), ["AI Tab Detector"]);
  assert.deepEqual(textOf(s1, "tabs-open"), ["20 tabs open"]);
  assert.deepEqual(textOf(s1, "tile-number"), ["3", "1", "14", "2"]);
  assert.deepEqual(textOf(s1, "tile-label"),
    ["AI tabs", "no finding", "not checked yet", "can't be checked"]);
  assert.equal(byClass(s1, "tile-ai").length, 1);
  assert.equal(globalThis.document.documentElement.style.properties["--colour-app"], "#5B21B6");
  assert.deepEqual(callsTo(chromeApi, "tabs.query").map((call) => call.args), [[{}]]);
  assert.deepEqual(callsTo(chromeApi, "storage.session.get").map((call) => call.args), [[null]]);
  assert.equal(callsTo(chromeApi, "storage.session.set").length, 0);
});

test("E1 the popup's badge colour is the AI tile's colour", () => {
  assert.equal(theme.badge.ai, theme.color.ai);
  assert.equal(theme.badge.ai, theme.colours.app);
});

test("E8 a zero count is drawn in grey outline, not in violet", async () => {
  const {fake, s1} = setUp();
  fake.tabs = [tab(1, "https://a.example/")];
  await load();
  assert.deepEqual(textOf(s1, "tabs-open"), ["1 tabs open"]);
  assert.deepEqual(textOf(s1, "tile-number"), ["0", "0", "1"]);
  assert.equal(byClass(s1, "tile").length, 3);
  assert.equal(byClass(s1, "tile-ai").length, 0);
  assert.deepEqual(textOf(s1, "zero"), [words.s1.zeroAiTabs]);
  assert.equal(fakeDocument([]).getElementById("s1"), null);
});

test("E2 the popup shows the loading state until Chrome answers", async () => {
  const {chromeApi, s1} = setUp();
  let answer;
  chromeApi.tabs.query = () => new Promise((resolve) => {
    answer = resolve;
  });
  const loaded = load();
  while (!answer) {
    await settle();
  }
  assert.deepEqual(textOf(s1, "loading"), ["Reading your tabs…"]);
  answer(twentyTabs());
  await loaded;
  assert.deepEqual(textOf(s1, "loading"), []);
  assert.equal(textOf(s1, "tile-number")[0], "3");
});

test("E2 a failed tabs read shows the tabs error sentence", async () => {
  const {chromeApi, s1} = setUp({"t:4": CHECKED});
  const {query} = chromeApi.tabs;
  chromeApi.tabs.query = gone;
  await load();
  assert.deepEqual(textOf(s1, "error"), [words.s1.error]);
  assert.equal(byClass(s1, "tile").length, 0);
  // The next event reads again.
  chromeApi.tabs.query = query;
  await chromeApi.tabs.onCreated.fire({});
  assert.equal(byClass(s1, "error").length, 0);
  assert.equal(byClass(s1, "tile").length, 4);
});

test("E2 a failed store read still draws list answers", async () => {
  const {chromeApi, s1} = setUp();
  chromeApi.storage.session.get = gone;
  await load();
  assert.deepEqual(textOf(s1, "tile-number"), ["3", "0", "15", "2"]);
  assert.equal(byClass(s1, "row").length, 3);
  assert.equal(byClass(s1, "error").length, 0);
});

test("E2 a store change re-renders", async () => {
  const {chromeApi, fake, s1} = await openPopup();
  assert.deepEqual(textOf(s1, "tile-number"), ["3", "0", "15", "2"]);
  fake.session["t:4"] = CHECKED;
  await chromeApi.storage.session.onChanged.fire({});
  assert.deepEqual(textOf(s1, "tile-number"), ["3", "1", "14", "2"]);
});

test("E2 a tab event re-renders", async () => {
  const {chromeApi, fake, s1} = await openPopup();
  for (const name of ["onCreated", "onUpdated", "onRemoved"]) {
    const id = fake.tabs.length + 1;
    fake.tabs = [...fake.tabs, tab(id, "https://claude.ai/" + name)];
    await chromeApi.tabs[name].fire(id, {}, {});
    assert.deepEqual(textOf(s1, "tabs-open"), [id + " tabs open"], name);
  }
});

test("E2 events during a read share one more read, and the last state is drawn", async () => {
  const {chromeApi, fake, s1} = await openPopup();
  fake.calls.length = 0;
  const first = chromeApi.tabs.onUpdated.fire(1, {}, {});
  fake.tabs = fake.tabs.slice(0, 10);
  for (let count = 0; count < 5; count += 1) {
    chromeApi.tabs.onRemoved.fire(20 - count);
  }
  await first;
  assert.equal(callsTo(chromeApi, "tabs.query").length, 2);
  assert.deepEqual(textOf(s1, "tabs-open"), ["10 tabs open"]);
});

test("E2 an event that changes nothing leaves the drawn controls in place", async () => {
  const {chromeApi, s1} = await openPopup();
  const [before] = byClass(s1, "check-all");
  await chromeApi.tabs.onUpdated.fire(1, {}, {});
  assert.equal(byClass(s1, "check-all")[0], before);
});

test("E2 an opened row stays open and keeps the focus through a store change", async () => {
  const {chromeApi, fake, s1} = await openPopup();
  const control = () => byClass(s1, "row-control")[1];
  assert.equal(byClass(s1, "row-opened").length, 0);
  control().focus();
  control().press("Enter");
  assert.equal(byClass(s1, "row-opened").length, 1);
  assert.equal(globalThis.document.activeElement, control());
  fake.session["t:4"] = CHECKED;
  await chromeApi.storage.session.onChanged.fire({});
  assert.equal(byClass(s1, "row-opened").length, 1);
  assert.equal(globalThis.document.activeElement, control());
  control().click();
  assert.equal(byClass(s1, "row-opened").length, 0);
});

test("E4 the button sends exactly one check-all message", async () => {
  const {chromeApi, s1} = await openPopup();
  const sent = () => callsTo(chromeApi, "runtime.sendMessage").map((call) => call.args);
  assert.deepEqual(sent(), []);
  byClass(s1, "check-all")[0].click();
  await settle();
  assert.deepEqual(sent(), [[{type: "check-all"}]]);
});

test("E4 a message that cannot be sent leaves the button as it was", async () => {
  const {chromeApi, s1} = await openPopup();
  chromeApi.runtime.sendMessage = gone;
  byClass(s1, "check-all")[0].click();
  await settle();
  assert.deepEqual(textOf(s1, "check-all"), ["Check all tabs"]);
  assert.equal("disabled" in byClass(s1, "check-all")[0].attributes, false);
});

test("E4 a running check re-renders each second and shows as ended once stale, with no store event",
  async (t) => {
    t.mock.timers.enable({apis: ["setTimeout", "Date"], now: NOW});
    const {chromeApi, fake, s1} = await openPopup({check: RUNNING});
    const button = () => byClass(s1, "check-all")[0];
    const second = async () => {
      t.mock.timers.tick(1000);
      await settle();
    };
    assert.equal(button().textContent, "Checking 1 of 15…");
    assert.ok("disabled" in button().attributes);

    fake.session.check = {...RUNNING, done: 2, updatedAt: NOW + 900};
    await second();
    assert.equal(button().textContent, "Checking 2 of 15…");

    for (let count = 0; count < 4; count += 1) {
      await second();
    }
    assert.equal(button().textContent, "Checking 2 of 15…", "4.1 seconds without progress");
    await second();
    assert.equal(button().textContent, "Check all tabs");
    assert.equal("disabled" in button().attributes, false);
    assert.match(allText(s1), /15 tabs could not be checked just now\./);

    // Once the run has ended there is nothing to wait for.
    fake.session.check = {...RUNNING, state: "done"};
    await second();
    fake.calls.length = 0;
    await second();
    assert.equal(callsTo(chromeApi, "tabs.query").length, 0);
  });

test("E6 the extensions section counts the open tabs, without this extension itself", async () => {
  const {chromeApi, fake, s2} = setUp();
  chromeApi.runtime.id = SELF_ID;
  fake.extensions = INSTALLED;
  fake.tabs = reachTabs();
  await load();
  // The second block is drawn last: what is partly known comes first.
  assert.deepEqual(textOf(s2, "extension-name"), ["Page Helper AI", "Claude"]);
  assert.match(textOf(s2, "count-sentence")[1], / on 20 of your 20 open tabs\./);

  byClass(s2, "show-all")[1].click();
  assert.equal(byClass(s2, "reach-host").length, 18);
  fake.tabs = fake.tabs.slice(0, 19);
  await chromeApi.tabs.onRemoved.fire(20);
  assert.match(textOf(s2, "count-sentence")[1], / on 19 of your 19 open tabs\./);
  assert.equal(byClass(s2, "reach-host").length, 17);
  assert.equal(callsTo(chromeApi, "management.getAll").length, 1);
});

test("E6 our own page in a tab keeps the count exact when its address is hidden", async () => {
  const cases = [
    [async () => ({id: 9}), / on 2 of your 3 open tabs\./],
    [async () => undefined, / on at least 2 of your 3 open tabs\./],
    [gone, / on at least 2 of your 3 open tabs\./],
  ];
  for (const [getCurrent, expected] of cases) {
    const {chromeApi, fake, s2} = setUp();
    chromeApi.tabs.getCurrent = getCurrent;
    fake.extensions = [CLAUDE];
    fake.tabs = [tab(1, "https://a.example/"), tab(2, "https://b.example/"), {id: 9}];
    await load();
    assert.deepEqual(textOf(s2, "extension-name"), ["Claude"]);
    assert.match(textOf(s2, "count-sentence")[0], expected);
  }
});

test("E6 a failed management read leaves S1 drawn", async () => {
  const refuse = () => {
    throw new Error("gone");
  };
  for (const getAll of [gone, refuse]) {
    const {chromeApi, s1, s2} = setUp({"t:4": CHECKED});
    chromeApi.management.getAll = getAll;
    await load();
    assert.deepEqual(textOf(s2, "error"), [words.s2.error]);
    assert.deepEqual(textOf(s1, "tile-number"), ["3", "1", "14", "2"]);
    assert.equal(byClass(s1, "row").length, 3);
    assert.equal(byClass(s1, "error").length, 0);
  }
});

test("E6 the extensions section shows its reading words until the read settles", async () => {
  const {chromeApi, fake, s1, s2} = setUp();
  let answer;
  chromeApi.management.getAll = () => new Promise((resolve) => {
    answer = resolve;
  });
  const loaded = load();
  for (let turn = 0; turn < 20 && (!answer || byClass(s1, "loading").length > 0); turn += 1) {
    await settle();
  }
  // S1 does not wait for the extensions.
  assert.equal(textOf(s1, "tile-number")[0], "3");
  assert.deepEqual(textOf(s2, "loading"), ["Reading your extensions…"]);
  answer(fake.extensions);
  await loaded;
  assert.deepEqual(textOf(s2, "loading"), []);
  assert.deepEqual(textOf(s2, "extensions-empty"), [words.s2.empty]);
});

test("E6 S1 is drawn before the extensions section is built", async () => {
  const {chromeApi, s1, s2} = setUp();
  let answer;
  chromeApi.tabs.query = () => new Promise((resolve) => {
    answer = resolve;
  });
  // What S1 showed when the build first looked at the extension.
  let shown;
  const watched = {
    ...INSTALLED[0],
    get id() {
      shown ??= textOf(s1, "tile-number");
      return "watched";
    },
  };
  chromeApi.management.getAll = async () => [watched];
  const loaded = load();
  for (let turn = 0; turn < 20 && !answer; turn += 1) {
    await settle();
  }
  await settle();
  assert.equal(shown, undefined);
  answer(twentyTabs());
  await loaded;
  assert.deepEqual(shown, ["3", "0", "15", "2"]);
  assert.deepEqual(textOf(s2, "loading"), []);
});

test("E6 a failed tabs read shows its error in the extensions section, never a count", async () => {
  const {chromeApi, fake, s1, s2} = setUp();
  fake.extensions = INSTALLED;
  chromeApi.tabs.query = gone;
  await load();
  assert.deepEqual(textOf(s1, "error"), [words.s1.error]);
  assert.deepEqual(textOf(s2, "error"), [words.s1.error]);
  assert.equal(byClass(s2, "count-sentence").length, 0);
});

test("E7 the about section is built from the manifest's permission lists", async () => {
  const {fake} = setUp();
  const [s3, s4] = ["s3", "s4"].map((id) => globalThis.document.getElementById(id));
  fake.manifest = {permissions: ["storage", "scripting"], host_permissions: ["<all_urls>"]};
  await load();
  assert.equal(byClass(s3, "browser").length, 1);
  assert.deepEqual(textOf(s4, "asked"), []);
  byClass(s4, "folded-line")[0].click();
  assert.deepEqual(textOf(s4, "asked"),
    ["storage", "scripting", "<all_urls>"].map((name) => permissions.own[name]));
});

test("E7 S3 and S4 are drawn while the tabs are still being read, and when every read fails",
  async () => {
    const {chromeApi, s1} = setUp();
    const [s3, s4] = ["s3", "s4"].map((id) => globalThis.document.getElementById(id));
    let fail;
    chromeApi.tabs.query = () => new Promise((resolve, reject) => {
      fail = reject;
    });
    chromeApi.management.getAll = gone;
    chromeApi.storage.session.get = gone;
    const loaded = load();
    for (let turn = 0; turn < 20 && !fail; turn += 1) {
      await settle();
    }
    assert.deepEqual(textOf(s1, "loading"), ["Reading your tabs…"]);
    const drawn = [allText(s3), allText(s4)];
    assert.match(drawn[0], /BUILT INTO CHROME ITSELF/);
    assert.match(drawn[1], /About these answers · Lists dated \d{4}-\d\d-\d\d$/);
    fail(new Error("gone"));
    await loaded;
    assert.deepEqual(textOf(s1, "error"), [words.s1.error]);
    assert.deepEqual([allText(s3), allText(s4)], drawn);
  });

test("E2 the theme module is what popup.js hands to applyTheme", async () => {
  await openPopup();
  const expected = fakeDocument();
  applyTheme(expected, theme);
  assert.deepEqual(globalThis.document.documentElement.style.properties,
    expected.documentElement.style.properties);
  assert.equal(typeof renderTabs, "function");
});
