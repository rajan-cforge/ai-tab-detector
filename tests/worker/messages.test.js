import assert from "node:assert/strict";
import {beforeEach, test} from "node:test";
import {callsTo, fakeChrome, settle} from "../support/fake-chrome.js";
import {tab} from "../support/tabs.js";

const tabs = [tab(1, "https://example.com/"), tab(2, "chrome://extensions/")];
const chromeApi = fakeChrome(tabs);
globalThis.chrome = chromeApi;
await import("../../extension/worker/service-worker.js");
await settle();

const {fake, runtime} = chromeApi;
const OWN = {id: runtime.id};
const CHECK = {type: "check-all"};
const injections = () => callsTo(chromeApi, "scripting.executeScript");

// Gives what the listener returned and whatever it sent back.
async function send(message, sender) {
  const replies = [];
  const returned = await runtime.onMessage.fire(message, sender, (reply) => replies.push(reply));
  await settle();
  return {returned, replies};
}

beforeEach(() => {
  fake.calls.length = 0;
  fake.session = {};
  fake.runScript = () => [];
  fake.writeError = null;
});

test("E4 the popup's message checks every tab and gets no reply", async () => {
  fake.runScript = ({world}) => (world === "MAIN" ? ["intercom/mark/window.Intercom"] : []);
  assert.equal(runtime.onMessage.listeners.length, 1);
  assert.deepEqual(await send(CHECK, OWN), {returned: [undefined], replies: []});
  assert.deepEqual(injections().map(({args}) => args[0].target.tabId), [1, 1]);
  const {state, done, total, failed} = fake.session.check;
  assert.deepEqual({state, done, total, failed}, {state: "done", done: 1, total: 1, failed: 0});
  assert.equal(fake.session["t:1"].checked, true);
  assert.equal(callsTo(chromeApi, "action.setBadgeText").at(-1).args[0].text, "1",
    "the icon counts what the run found");
});

test("E4 a message from another sender is ignored", async () => {
  const others = [{id: "another-extension"}, {}, {id: undefined, url: "https://a.example/"}];
  for (const sender of others) {
    assert.deepEqual(await send(CHECK, sender), {returned: [undefined], replies: []});
  }
  assert.deepEqual(fake.calls, []);
  assert.deepEqual(fake.session, {});
});

test("E4 a message of another type is ignored", async () => {
  const others = [{type: "check"}, {type: ["check-all"]}, {}, null, undefined, "check-all"];
  for (const message of others) {
    assert.deepEqual(await send(message, OWN), {returned: [undefined], replies: []});
  }
  assert.deepEqual(fake.calls, []);
  assert.deepEqual(fake.session, {});
});

test("E4 a run that cannot be stored starts no check", async () => {
  fake.writeError = new Error("quota");
  assert.deepEqual(await send(CHECK, OWN), {returned: [undefined], replies: []});
  assert.equal(injections().length, 0);
});
