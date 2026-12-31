import assert from "node:assert/strict";
import {test} from "node:test";
import theme from "../../extension/data/theme.js";
import {drawIcon, setBadge} from "../../extension/worker/badge.js";
import {callsTo, fakeChrome, settle} from "../support/fake-chrome.js";
import {tab, twentyTabs} from "../support/tabs.js";

const last = (chromeApi, name) => callsTo(chromeApi, name).at(-1).args[0];

// The worker starts here, not in a test, so each step's tests also pass when run alone.
const chromeApi = fakeChrome(twentyTabs());
globalThis.chrome = chromeApi;
await import("../../extension/worker/service-worker.js");
await settle();

test("E1 a start with 20 tabs, 3 listed, sets the icon count to 3", async () => {
  assert.deepEqual(callsTo(chromeApi, "action.setBadgeText").map((call) => call.args[0]),
    [{text: "3"}]);
  assert.deepEqual(last(chromeApi, "action.setTitle"), {title: "3 AI tabs open"});
  assert.deepEqual(last(chromeApi, "action.setBadgeBackgroundColor"), {color: "#5B21B6"});

  for (const event of [chromeApi.runtime.onInstalled, chromeApi.runtime.onStartup]) {
    assert.equal(event.listeners.length, 1);
    await event.fire();
    assert.deepEqual(last(chromeApi, "action.setBadgeText"), {text: "3"});
  }
  assert.equal(callsTo(chromeApi, "action.setBadgeText").length, 3);
});

test("E8 the icon count follows tabs as they open and close", async () => {
  chromeApi.fake.tabs = [...twentyTabs(), tab(21, "https://chatgpt.com/c/2")];
  await chromeApi.tabs.onCreated.fire(chromeApi.fake.tabs.at(-1));
  assert.deepEqual(last(chromeApi, "action.setBadgeText"), {text: "4"});

  chromeApi.fake.tabs = [tab(30, "https://example.com/")];
  await chromeApi.tabs.onRemoved.fire(21, {isWindowClosing: false});
  assert.deepEqual(last(chromeApi, "action.setBadgeText"), {text: "0"});
  assert.deepEqual(last(chromeApi, "action.setBadgeBackgroundColor"), {color: "#4B5563"});

  chromeApi.fake.tabs = [tab(30, "https://claude.ai/new")];
  await chromeApi.tabs.onUpdated.fire(30, {status: "loading", url: "https://claude.ai/new"});
  assert.deepEqual(last(chromeApi, "action.setBadgeText"), {text: "1"});
});

test("E1 the icon is the violet AI glyph, and is skipped without OffscreenCanvas", async () => {
  const other = fakeChrome();
  await drawIcon(other);
  assert.equal(callsTo(other, "action.setIcon").length, 0);

  const drawn = [];
  globalThis.OffscreenCanvas = class {
    getContext() {
      return {
        fillText(...args) {
          drawn.push([this.fillStyle, ...args]);
        },
        getImageData: (...area) => ({area}),
      };
    }
  };
  try {
    await drawIcon(other);
  } finally {
    delete globalThis.OffscreenCanvas;
  }
  assert.deepEqual(drawn, [["#5B21B6", "◆", 8, 8, 16], ["#5B21B6", "◆", 16, 16, 32]]);
  assert.deepEqual(last(other, "action.setIcon"),
    {imageData: {16: {area: [0, 0, 16, 16]}, 32: {area: [0, 0, 32, 32]}}});
});

test("E8 the badge reads 99+ from 100 and 0 on grey", async () => {
  const shown = async (count) => {
    const other = fakeChrome();
    await setBadge(other, count);
    return [
      last(other, "action.setBadgeText").text,
      last(other, "action.setBadgeBackgroundColor").color,
      last(other, "action.setBadgeTextColor").color,
      last(other, "action.setTitle").title,
    ];
  };
  assert.deepEqual(await shown(0), ["0", "#4B5563", "#FFFFFF", "0 AI tabs open"]);
  assert.deepEqual(await shown(1), ["1", "#5B21B6", "#FFFFFF", "1 AI tabs open"]);
  assert.deepEqual(await shown(99), ["99", "#5B21B6", "#FFFFFF", "99 AI tabs open"]);
  assert.deepEqual(await shown(100), ["99+", "#5B21B6", "#FFFFFF", "100 AI tabs open"]);
  assert.deepEqual(await shown(250), ["99+", "#5B21B6", "#FFFFFF", "250 AI tabs open"]);
  assert.notEqual(theme.badge.zero, theme.badge.ai);
});
