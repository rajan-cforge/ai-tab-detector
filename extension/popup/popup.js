import {buildAboutModel} from "../core/about.js";
import {buildExtensionsModel} from "../core/extensions.js";
import {buildHostIndex} from "../core/match.js";
import {buildTabsModel} from "../core/viewmodel.js";
import aiExtensions from "../data/ai-extensions.js";
import aiHosts from "../data/ai-hosts.js";
import chromeAi from "../data/chrome-ai.js";
import permissions from "../data/permissions.js";
import sensitiveSites from "../data/sensitive-sites.js";
import theme from "../data/theme.js";
import words from "../data/words.js";
import {applyTheme, renderAbout, renderExtensions, renderTabs} from "./render.js";

const TICK_MS = 1000;
const data = {
  hostIndex: buildHostIndex(aiHosts.rules),
  aiExtensions,
  sensitiveSites,
  permissions,
};

function section(root, render, model = {state: "loading"}) {
  return {root, render, model, drawn: ""};
}
const [s1, s2, s3, s4] = ["s1", "s2", "s3", "s4"].map((id) => document.getElementById(id));
const tabsSection = section(s1, renderTabs);
const extensionsSection = section(s2, renderExtensions);

// S3 and S4 need no read that can fail or be slow, so they are there from the start.
const manifest = chrome.runtime.getManifest();
const aboutSection = section({s3, s4}, renderAbout, buildAboutModel({
  data: {chromeAi, permissions},
  words,
  manifestPermissions: [...manifest.permissions, ...manifest.host_permissions],
}));

// Which rows and folded lines are open, for as long as the popup is.
const open = new Set();

// An unchanged section is left alone: a redraw between a mouse button's press and its
// release would lose the click.
function paint() {
  for (const each of [tabsSection, extensionsSection, aboutSection]) {
    const next = JSON.stringify([each.model, [...open]]);
    if (next !== each.drawn) {
      each.drawn = next;
      each.render(document, each.root, {...each.model, open}, {onCheckAll, onToggle});
    }
  }
}

// The worker answers through the store. A message that cannot be sent leaves the
// button as it was.
function onCheckAll() {
  chrome.runtime.sendMessage({type: "check-all"}).catch(() => null);
}

function onToggle(key) {
  if (!open.delete(key)) {
    open.add(key);
  }
  paint();
}

// Undefined when the read failed; the model builders tell that from an empty answer.
async function attempt(read) {
  try {
    return await read();
  } catch {
    return undefined;
  }
}

// The last answers for S2, null until each read has settled. Reach is counted over the
// open tabs, so the section waits for both.
let tabsRead = null;
let extensionsRead = null;
function updateExtensions() {
  if (tabsRead && extensionsRead) {
    extensionsSection.model = buildExtensionsModel(
      {...tabsRead, ...extensionsRead, selfId: chrome.runtime.id, data, words});
  }
  paint();
}

// Read once for each opening of the popup, apart from the tabs, so that a slow or
// failed read holds up nothing else. Chrome names the tab this popup is in, if it is in one.
async function readExtensions() {
  const [extensions, ownTab] = await Promise.all([
    attempt(() => chrome.management.getAll()),
    attempt(() => chrome.tabs.getCurrent()),
  ]);
  extensionsRead = {extensions, extensionsError: extensions === undefined, ownTabId: ownTab?.id};
  updateExtensions();
}

// A running check is read again each second, so one that stopped is seen to have
// stopped although it writes nothing.
let timer;
async function readAndPaint() {
  const [tabs, stored] = await Promise.all([
    attempt(() => chrome.tabs.query({})),
    attempt(() => chrome.storage.session.get(null)),
  ]);
  const check = stored?.check;
  tabsSection.model = buildTabsModel(
    {tabs, records: stored, check, data, words, now: Date.now()});
  // S1 is drawn first, so that building S2 can neither delay nor stop it.
  paint();
  tabsRead = {tabs, tabsError: tabs === undefined};
  updateExtensions();
  clearTimeout(timer);
  if (check?.state === "running") {
    timer = setTimeout(refresh, TICK_MS);
  }
}

// One read at a time, so an older one never overwrites a newer one. Events that
// arrive during a read share the next.
let reading = false;
let again = false;
async function refresh() {
  again = true;
  if (reading) {
    return;
  }
  reading = true;
  try {
    while (again) {
      again = false;
      await readAndPaint();
    }
  } finally {
    reading = false;
  }
}

applyTheme(document, theme);
paint();
chrome.storage.session.onChanged.addListener(refresh);
chrome.tabs.onCreated.addListener(refresh);
chrome.tabs.onUpdated.addListener(refresh);
chrome.tabs.onRemoved.addListener(refresh);
await Promise.all([refresh(), readExtensions()]);
