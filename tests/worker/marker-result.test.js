import assert from "node:assert/strict";
import {test} from "node:test";
import {runMarkerCheck, validateMarkerResult} from "../../extension/worker/marker.js";
import {createStore} from "../../extension/worker/store.js";
import {callsTo, fakeChrome} from "../support/fake-chrome.js";

const SENT = ["a/mark/one", "a/mark/two", "b/mark/three"];
const RULES = [
  {id: "a/selector", match: "selector", value: "#a", source: "https://example.com/a"},
  {id: "b/global", match: "global", value: "b", source: "https://example.com/b"},
];

test("E4 marker result keeps known rule ids only", async () => {
  const kept = (result) => validateMarkerResult(result, SENT);
  assert.deepEqual(kept(["b/mark/three", "a/mark/one"]), ["b/mark/three", "a/mark/one"]);
  assert.deepEqual(kept(["a/mark/one", "a/mark/one"]), ["a/mark/one"]);
  assert.deepEqual(kept(["a/mark/one", "the owner's balance", "toString"]), ["a/mark/one"]);
  assert.deepEqual(kept([{id: "a/mark/one"}, null, "a/mark/two"]), ["a/mark/two"]);
  assert.deepEqual(kept([["a/mark/one"], 7, undefined]), []);
  assert.deepEqual(kept(["x".repeat(5_000_000)]), []);
  for (const bad of [null, undefined, "a/mark/one", 3, {0: "a/mark/one", length: 1}]) {
    assert.deepEqual(kept(bad), []);
  }
  assert.deepEqual(validateMarkerResult(["a/mark/one"], []), []);

  const read = [];
  const long = new Proxy(new Array(10000).fill("junk").with(3, "a/mark/one"), {
    get(target, key) {
      if (/^\d+$/.test(String(key))) {
        read.push(key);
      }
      return target[key];
    },
  });
  assert.deepEqual(kept(long), [], "the known id comes after the items that may be read");
  assert.deepEqual(read, ["0", "1", "2"]);
});

test("E4 an id of a rule that was not sent in that call is dropped", async () => {
  const chromeApi = fakeChrome();
  const store = createStore(chromeApi.storage.session);
  // The page's world claims the selector rule, which only the other call was sent.
  chromeApi.fake.runScript = ({world}) => (world === "MAIN" ? ["a/selector"] : []);
  assert.equal(await runMarkerCheck(chromeApi, store, 1, RULES), "checked");
  assert.deepEqual((await store.get(1)).evidence, []);
});

test("E4 a call that gives no result object counts as failed", async () => {
  const chromeApi = fakeChrome();
  const store = createStore(chromeApi.storage.session);
  chromeApi.scripting.executeScript = async () => [];
  assert.equal(await runMarkerCheck(chromeApi, store, 1, RULES), "failed");
  assert.deepEqual(await store.get(1), {gen: 0, checked: false, failed: true, evidence: []});
});

test("E4 with no rule to send nothing runs and nothing is called checked", async () => {
  const chromeApi = fakeChrome();
  const store = createStore(chromeApi.storage.session);
  const event = {id: "c/event", match: "event", value: "ready"};
  assert.equal(await runMarkerCheck(chromeApi, store, 1, [event]), "skipped");
  assert.equal(callsTo(chromeApi, "scripting.executeScript").length, 0);
  assert.deepEqual(chromeApi.fake.session, {});
});
