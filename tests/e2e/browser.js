// A pretend browser for the step tests. It loads the worker and the popup from the files
// the manifest names, over one fake `chrome` and a fake document, and joins the two as
// Chrome does: a message reaches the worker, a store write reaches the popup, and the
// page check runs in a page of its own. Nothing inside extension/ is replaced.
import {cpSync, mkdtempSync, readFileSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {runInNewContext} from "node:vm";
import {SELF_ID} from "../fixtures/management.js";
import {callsTo, fakeChrome, settle} from "../support/fake-chrome.js";
import {allText, byClass, fakeDocument, walk} from "../support/fake-dom.js";
import {root} from "../support/strip.js";
import {tab} from "../support/tabs.js";

// An unchanged copy of extension/ in a temporary folder, removed when the tests end.
// The modules are loaded many times, and Node's coverage report counts each load of a
// file of this repository as one more file, most of it unused.
export function copyExtension() {
  const folder = mkdtempSync(join(tmpdir(), "ai-tab-detector-"));
  process.on("exit", () => rmSync(folder, {recursive: true, force: true}));
  cpSync(join(root, "extension"), folder, {recursive: true});
  return folder;
}

const EXTENSION = copyExtension();

// Every attempt to reach the network, by name. The traps stay for the whole test file.
export const network = [];
for (const name of ["fetch", "XMLHttpRequest", "WebSocket", "EventSource"]) {
  trap(globalThis, name, name, network);
}
trap(globalThis.navigator, "sendBeacon", "sendBeacon", network);

// Parts of Chrome the extension must not use. The plain fake has none of them; here they
// exist and are recorded, so that a use shows up by name.
const OFF_LIMITS = ["runtime.setUninstallURL", "storage.local.set", "storage.sync.set",
  "tabs.create", "tabs.update", "tabs.reload", "windows.create"];

function trap(owner, key, name, list) {
  const value = function trapped() {
    list.push(name);
  };
  Object.defineProperty(owner, key, {value, configurable: true, writable: true});
}

function addOffLimits(chromeApi) {
  const names = [];
  for (const name of OFF_LIMITS) {
    const path = name.split(".");
    const key = path.pop();
    let owner = chromeApi;
    for (const part of path) {
      owner[part] ??= {};
      owner = owner[part];
    }
    trap(owner, key, name, names);
  }
  return names;
}

// As Chrome does it: the function arrives as text, so it can use nothing outside itself,
// and its arguments and result pass as JSON. Only the MAIN world has the page's globals.
// A page is {globals, selectors, refuses, hold}; every part may be missing.
async function runInPage(page, {func, args, world}) {
  await page.hold;
  if (page.refuses) {
    throw new Error("Cannot access contents of the page");
  }
  const {globals = [], selectors = []} = page;
  const result = runInNewContext("JSON.stringify((" + func + ")(...JSON.parse(args)))", {
    args: JSON.stringify(args),
    window: Object.fromEntries((world === "MAIN" ? globals : []).map((name) => [name, {}])),
    document: {querySelector: (selector) => (selectors.includes(selector) ? {} : null)},
  });
  return JSON.parse(result);
}

function connect(chromeApi, pages) {
  const {fake, runtime, storage: {session}} = chromeApi;
  fake.runScript = (injection) => runInPage(pages[injection.target.tabId] || {}, injection);
  for (const name of ["set", "remove"]) {
    const write = session[name];
    session[name] = async (change) => {
      await write(change);
      session.onChanged.fire({});
    };
  }
  const send = runtime.sendMessage;
  runtime.sendMessage = async (message) => {
    await send(message);
    runtime.onMessage.fire(structuredClone(message), {id: runtime.id});
  };
}

// A new query string makes Node load the module afresh. The answer is a function that
// takes away the listeners the module added, as when Chrome stops a worker or a popup.
let loads = 0;
async function loadModule(chromeApi, url) {
  const {runtime, tabs, storage, webRequest} = chromeApi;
  const events = [runtime.onInstalled, runtime.onStartup, runtime.onMessage, tabs.onCreated,
    tabs.onUpdated, tabs.onRemoved, storage.session.onChanged, webRequest.onBeforeRequest];
  const before = events.map(({listeners}) => new Set(listeners));
  loads += 1;
  await import(url.href + "?e2e=" + loads);
  const added = events.map(({listeners}, index) =>
    listeners.filter((fn) => !before[index].has(fn)));
  return () => events.forEach(({listeners}, index) => {
    const kept = listeners.filter((fn) => !added[index].includes(fn));
    listeners.splice(0, listeners.length, ...kept);
  });
}

export function openBrowser({tabs = [], extensions = []} = {}) {
  const chromeApi = fakeChrome(tabs);
  const {fake} = chromeApi;
  const pages = {};
  let folder;
  let stopWorker = () => {};
  let stopPopup = () => {};
  chromeApi.runtime.id = SELF_ID;
  fake.extensions = extensions;
  const offLimits = addOffLimits(chromeApi);
  connect(chromeApi, pages);
  globalThis.chrome = chromeApi;

  // A fresh worker with whatever the session store holds now.
  async function wakeWorker() {
    stopWorker();
    const {service_worker: script} = fake.manifest.background;
    stopWorker = await loadModule(chromeApi, new URL(script, folder));
    await settle();
  }

  // "Load unpacked", or with another folder the reload arrow after an upgrade. Chrome
  // empties the session store on a reload.
  async function install(from = EXTENSION, reason = "install") {
    closePopup();
    folder = pathToFileURL(from + "/");
    fake.manifest = JSON.parse(readFileSync(new URL("manifest.json", folder), "utf8"));
    fake.session = {};
    await wakeWorker();
    await chromeApi.runtime.onInstalled.fire({reason});
    await settle();
  }

  async function restart(newTabs) {
    closePopup();
    fake.session = {};
    fake.tabs = newTabs;
    await wakeWorker();
    await chromeApi.runtime.onStartup.fire();
    await settle();
  }

  function put(record) {
    fake.tabs = [...fake.tabs.filter(({id}) => id !== record.id), record];
    return record;
  }

  // Loads an address in a new or an open tab. The answer is what the request listeners
  // returned to Chrome, one entry for each request.
  async function visit(id, url, {page = {}, requests = [], title = "Tab " + id} = {}) {
    const isNew = !fake.tabs.some((each) => each.id === id);
    pages[id] = page;
    const loading = put(tab(id, url, {title, status: "loading"}));
    if (isNew) {
      await chromeApi.tabs.onCreated.fire(loading);
    }
    await chromeApi.tabs.onUpdated.fire(id, {status: "loading", url}, loading);
    const answers = [];
    for (const address of requests) {
      const request = {tabId: id, url: address};
      answers.push(...await chromeApi.webRequest.onBeforeRequest.fire(request));
    }
    const complete = put({...loading, status: "complete"});
    await chromeApi.tabs.onUpdated.fire(id, {status: "complete"}, complete);
    await settle();
    return answers;
  }

  async function closeTab(id) {
    fake.tabs = fake.tabs.filter((each) => each.id !== id);
    await chromeApi.tabs.onRemoved.fire(id, {isWindowClosing: false});
    await settle();
  }

  async function openPopup() {
    closePopup();
    const address = new URL(fake.manifest.action.default_popup, folder);
    const html = readFileSync(address, "utf8");
    const ids = [...html.matchAll(/<section id="([^"]+)"/g)].map((match) => match[1]);
    const [, script] = /<script type="module" src="([^"]+)"/.exec(html);
    globalThis.document = fakeDocument(ids);
    stopPopup = await loadModule(chromeApi, new URL(script, address));
    await settle();
    const sections = ids.map((id) => [id, globalThis.document.getElementById(id)]);
    return {ids, ...Object.fromEntries(sections)};
  }

  function closePopup() {
    stopPopup();
    stopPopup = () => {};
  }

  const badge = () => callsTo(chromeApi, "action.setBadgeText").at(-1).args[0].text;
  return {chromeApi, fake, pages, offLimits, badge, install, restart, wakeWorker,
    visit, closeTab, openPopup, closePopup, stopWorker: () => stopWorker()};
}

// Reading and using a popup. `popup` is what openPopup answered.

export const texts = (node, name) => byClass(node, name).map((item) => item.textContent);

export const tiles = (popup) => Object.fromEntries(byClass(popup.s1, "tile").map((tile) =>
  [texts(tile, "tile-label")[0], texts(tile, "tile-number")[0]]));

export const popupText = (popup) => popup.ids.map((id) => allText(popup[id])).join("\n");

export const elements = (popup) => popup.ids.flatMap((id) => walk(popup[id]));

// The rows of one group, "app", "enabled" or "chatbot", or of every group.
export function rows(popup, group) {
  const under = group ? byClass(popup.s1, "group-" + group) : [popup.s1];
  return under.flatMap((node) => byClass(node, "row")).map((row) => ({
    host: texts(row, "tab-host")[0],
    title: texts(row, "row-title")[0],
    label: texts(row, "row-label")[0],
    how: texts(row, "row-how")[0].replace(/ · $/, ""),
  }));
}

// Presses "source" in the row of a host and answers what the row then shows.
export function openRow(popup, host) {
  const find = () => byClass(popup.s1, "row").find((row) => texts(row, "tab-host")[0] === host);
  byClass(find(), "row-control")[0].click();
  const [link] = byClass(find(), "source");
  return {
    sentence: texts(find(), "row-sentence")[0],
    key: texts(find(), "row-key")[0],
    source: link.getAttribute("href"),
  };
}

// Presses the folded line whose words hold `text`, and answers its part of the section.
export function unfold(section, text) {
  const find = () => byClass(section, "folded").find((each) =>
    texts(each, "folded-text")[0].includes(text));
  byClass(find(), "folded-line")[0].click();
  return find();
}

export function openEverything(popup) {
  const closed = () =>
    elements(popup).find((node) => node.getAttribute("aria-expanded") === "false");
  while (closed()) {
    closed().click();
  }
}
