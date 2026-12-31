import {checkability} from "../core/checkable.js";
import {buildHostIndex} from "../core/match.js";
import {summarise} from "../core/summary.js";
import {buildRequestIndex, matchRequest} from "../core/traffic.js";
import aiHosts from "../data/ai-hosts.js";
import chatbotVendors from "../data/chatbot-vendors.js";
import restrictedPages from "../data/restricted-pages.js";
import {drawIcon, setBadge} from "./badge.js";
import {checkAll} from "./check-all.js";
import {runMarkerCheck} from "./marker.js";
import {createStore} from "./store.js";

const data = {hostIndex: buildHostIndex(aiHosts.rules)};
const requestIndex = buildRequestIndex(chatbotVendors.vendors);
const markerRules = [
  ...chatbotVendors.vendors.flatMap((vendor) => vendor.rules),
  ...aiHosts.rules.flatMap((rule) => rule.markers),
].filter((rule) => rule.kind === "marker");
const store = createStore(chrome.storage.session);

// A list answer is never stored: the count is recomputed from the open tabs.
async function drawCount() {
  const [tabs, {records}] = await Promise.all([chrome.tabs.query({}), store.all()]);
  await setBadge(chrome, summarise(tabs, records, data).ai);
}

// One count at a time, so an older one never overwrites a newer one. Events that
// arrive during a count share the next.
let drawing = Promise.resolve();
let waiting = null;
function refresh() {
  if (waiting === null) {
    waiting = drawing.then(() => {
      waiting = null;
      return drawCount();
    });
    drawing = waiting.catch(() => null);
  }
  return waiting;
}

async function start() {
  const tabs = await chrome.tabs.query({});
  await store.reconcile(tabs.map((tab) => tab.id));
  await refresh();
}

// The address is matched here and goes nowhere else: not to the store, a message or a log.
async function recordTraffic(tabId, ruleIds) {
  let added = [];
  await store.update(tabId, (record) => {
    const known = new Set(record.evidence.map((each) => each.rule));
    added = ruleIds.filter((id) => !known.has(id)).map((rule) => ({rule, how: "traffic"}));
    return added.length > 0 ? {...record, evidence: [...record.evidence, ...added]} : record;
  });
  if (added.length > 0) {
    await refresh();
  }
}

function onRequest({tabId, url}) {
  const ruleIds = tabId >= 0 ? matchRequest(requestIndex, url) : [];
  if (ruleIds.length > 0) {
    // Nobody waits for this; after a failed write the next such request tries again.
    recordTraffic(tabId, ruleIds).catch(() => null);
  }
}

// Every load starts a new generation. Only a new address empties the evidence: without
// one, a request that was already seen may not be made again (ARCHITECTURE.md, step 4).
async function noteLoad(tabId, changeInfo, tab) {
  const starts = changeInfo.status === "loading";
  const moved = Boolean(changeInfo.url) && (starts || tab.status === "loading");
  if (starts || moved) {
    await store.update(tabId, (record) => ({
      gen: record.gen + 1,
      checked: false,
      failed: false,
      evidence: moved ? [] : record.evidence,
    }));
  }
}

// A page is checked when it has loaded, and a tab that wakes up if it was not yet.
async function checkIfReady(tabId, changeInfo, tab) {
  const loaded = changeInfo.status === "complete";
  const woke = changeInfo.frozen === false || changeInfo.discarded === false;
  if (!loaded && !(woke && tab.status !== "loading")) {
    return;
  }
  if (checkability(tab, restrictedPages) !== "ok") {
    return;
  }
  if (loaded || !(await store.get(tabId)).checked) {
    await runMarkerCheck(chrome, store, tabId, markerRules);
    await refresh();
  }
}

// Both writes are asked for before the count, which waits for them in the store.
function onUpdated(tabId, changeInfo, tab) {
  return Promise.all([
    noteLoad(tabId, changeInfo, tab),
    checkIfReady(tabId, changeInfo, tab),
    refresh(),
  ]);
}

function onRemoved(tabId) {
  return Promise.all([store.remove(tabId), refresh()]);
}

// Only this extension's own popup may start a run, with this one message. Nothing is
// returned, so Chrome sends no reply; the popup reads the progress from the store.
function onMessage(message, sender) {
  if (sender.id !== chrome.runtime.id || message?.type !== "check-all") {
    return;
  }
  // The icon follows the run. A run that cannot start leaves the button as it was.
  const onProgress = () => refresh().catch(() => null);
  checkAll(chrome, store, {markerRules, restricted: restrictedPages}, {onProgress})
    .catch(() => null);
}

chrome.runtime.onMessage.addListener(onMessage);
chrome.webRequest.onBeforeRequest.addListener(onRequest, {urls: ["<all_urls>"]});
chrome.runtime.onInstalled.addListener(start);
chrome.runtime.onStartup.addListener(start);
chrome.tabs.onCreated.addListener(refresh);
chrome.tabs.onUpdated.addListener(onUpdated);
chrome.tabs.onRemoved.addListener(onRemoved);
start();
drawIcon(chrome);
