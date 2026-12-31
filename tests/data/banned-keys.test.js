import assert from "node:assert/strict";
import {test} from "node:test";
import {listFiles} from "../support/strip.js";

// gates.md, "Scan rules": in data/ the banned names apply to object keys and
// label fields, never to sources, ids, hosts, schemes or selectors.
const BANNED = ["fetch", "XMLHttpRequest", "WebSocket", "sendBeacon", "EventSource",
  "importScripts", "navigator", "new Image", "window.open", "tabs.create", "tabs.update",
  "windows.create", "setUninstallURL", "storage.local", "storage.sync", "setAccessLevel",
  "onMessageExternal", "declarativeNetRequest", "eval", "new Function", "innerHTML", "outerHTML",
  "insertAdjacentHTML", "document.write", "globalThis"];
// Also plain English ("Google Cloud console"), so in a label they count only as code.
const ENGLISH = ["console", "location"];
const LABEL_FIELDS = ["label", "display", "product", "aiNamed", "opened", "vendor", "agent",
  "name", "publisher"];

const whole = (name, after = "(?![\\w$])") =>
  new RegExp("(?<![\\w$])" + name.replace(/\./g, "\\.") + after);
const inKey = [...BANNED, ...ENGLISH].map((name) => [name, whole(name)]);
const inLabel = [
  ...BANNED.map((name) => [name, whole(name)]),
  ...ENGLISH.map((name) => [name, whole(name, "\\.\\w")]),
];

const hits = (patterns, text) =>
  patterns.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);

function bannedNames(value) {
  if (value === null || typeof value !== "object") {
    return [];
  }
  return Object.entries(value).flatMap(([key, child]) => [
    ...(Array.isArray(value) ? [] : hits(inKey, key)),
    ...(LABEL_FIELDS.includes(key) && typeof child === "string" ? hits(inLabel, child) : []),
    ...bannedNames(child),
  ]);
}

test("E10 no data key or label is a banned name", async () => {
  assert.deepEqual(bannedNames({rules: [{fetch: 1}, {console: {}}]}), ["fetch", "console"]);
  assert.deepEqual(bannedNames({label: "use eval now", opened: "console.log"}),
    ["eval", "console"]);
  assert.deepEqual(bannedNames({
    scheme: "chrome",
    id: "x/mark/window.open",
    display: "Google Cloud console",
    label: "retrieval",
    source: "https://developer.chrome.com/docs/fetch",
  }), []);

  for (const path of listFiles("extension/data")) {
    const {default: data} = await import("../../" + path);
    assert.deepEqual(bannedNames(data), [], path);
  }
});
