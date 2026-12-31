import assert from "node:assert/strict";
import {test} from "node:test";
import {callsTo, fakeChrome, settle} from "../support/fake-chrome.js";
import {tab} from "../support/tabs.js";

const chromeApi = fakeChrome([1, 2, 3, 4, 5].map((id) => tab(id, "https://s" + id + ".example/")));
globalThis.chrome = chromeApi;
await import("../../extension/worker/service-worker.js");
// Read before anything else can run: a listener added later would miss the wake-up event.
const atTopLevel = [...chromeApi.webRequest.onBeforeRequest.registrations];
await settle();

const {session} = chromeApi.fake;
const WIDGET = "https://widget.intercom.io/widget/abc";
const RULE = "intercom/req/widget.intercom.io";
const listener = chromeApi.webRequest.onBeforeRequest.listeners[0];
const storageCalls = () =>
  chromeApi.fake.calls.filter((call) => call.name.startsWith("storage.session.")).length;
const request = async (tabId, url) => {
  listener({tabId, url, method: "GET", type: "script"});
  await settle();
};

test("E5 the request listener is registered at top level with no blocking option", () => {
  assert.deepEqual(atTopLevel, [[{urls: ["<all_urls>"]}]]);
});

test("E5 listener returns nothing", async () => {
  assert.equal(listener({tabId: 5, url: WIDGET}), undefined);
  assert.equal(listener({tabId: 5, url: "https://example.com/"}), undefined);
  assert.equal(listener({tabId: -1, url: WIDGET}), undefined);
  assert.equal(listener({tabId: 5, url: "not an address"}), undefined);
  await settle();
});

test("E5 a request to widget.intercom.io records traffic evidence for that tab", async () => {
  await request(1, WIDGET);
  assert.deepEqual(session["t:1"],
    {gen: 0, checked: false, failed: false, evidence: [{rule: RULE, how: "traffic"}]});
  assert.equal("t:2" in session, false);
});

test("E5 a repeated request writes once", async () => {
  const writes = () => callsTo(chromeApi, "storage.session.set").length;
  const draws = () => callsTo(chromeApi, "action.setBadgeText").length;
  const before = writes();
  listener({tabId: 2, url: WIDGET});
  listener({tabId: 2, url: WIDGET});
  await settle();
  const drawn = draws();
  await request(2, WIDGET + "?again");
  assert.equal(writes(), before + 1);
  assert.equal(draws(), drawn, "nothing new, so the icon is not drawn again");
  assert.equal(session["t:2"].evidence.length, 1);
});

test("E5 a request with tab id -1 is ignored", async () => {
  const before = storageCalls();
  await request(-1, WIDGET);
  assert.equal(storageCalls(), before);
  assert.equal("t:-1" in session, false);
});

test("E5 a request that matches no rule costs no storage call", async () => {
  const before = chromeApi.fake.calls.length;
  await request(3, "https://example.com/app.js");
  await request(3, "https://widget.intercom.io.example.net/widget/abc");
  assert.equal(chromeApi.fake.calls.length, before);
});

test("E5 a request address is not stored", async () => {
  await request(3, WIDGET + "?token=s3cret&email=owner%40example.com#frag");
  assert.deepEqual(session["t:3"].evidence, [{rule: RULE, how: "traffic"}]);
  for (const {name, args} of chromeApi.fake.calls) {
    assert.doesNotMatch(JSON.stringify(args), /s3cret|token|owner|https:\/\/widget/, name);
  }
});

test("E5 a failed write is tried again by the next request", async () => {
  chromeApi.fake.writeError = new Error("quota");
  await request(4, WIDGET);
  chromeApi.fake.writeError = null;
  assert.equal("t:4" in session, false);
  await request(4, WIDGET);
  assert.equal(session["t:4"].evidence.length, 1);
});
