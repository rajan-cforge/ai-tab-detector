// The walkthrough of 03-end-state.md, one test for each step, through the real worker,
// store, core and popup. tests/e2e/browser.js says what stands in for Chrome.
import assert from "node:assert/strict";
import {existsSync, readdirSync, readFileSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import {test} from "node:test";
import chromeAi from "../../extension/data/chrome-ai.js";
import permissions from "../../extension/data/permissions.js";
import {CLAUDE, INSTALLED, reachTabs, RUNTIME_MONITOR} from "../fixtures/management.js";
import {checkedRecords, ELEVEN, GMAIL, hundredTabs, PHOTOS} from "../fixtures/tabs-100.js";
import {callsTo, settle} from "../support/fake-chrome.js";
import {allText, byClass} from "../support/fake-dom.js";
import {read, root} from "../support/strip.js";
import {tab, twentyTabs} from "../support/tabs.js";
import {copyExtension, elements, network, openBrowser, openEverything, openRow, popupText, rows,
  texts, tiles, unfold} from "./browser.js";

const LIST = "Known from a sourced list";
const TRAFFIC = "Seen in this tab's traffic";
const MARKER = "Sourced marker seen in the page";
const WIDGET = "https://widget.intercom.io/widget/abc";
const INTERCOM = "Chat widget by Intercom, which offers the AI agent Fin";
const GEMINI_BUTTON = 'button[aria-label*="Ask Gemini"]';
const TABS_ERROR = "Could not read your tabs. Close this popup and open it again. "
  + "If this stays, reload the extension at chrome://extensions.";

const hostOf = (url) => new URL(url).hostname;
const gone = async () => {
  throw new Error("gone");
};
const clicks = ({chromeApi}) => callsTo(chromeApi, "runtime.sendMessage").length;

async function installed(options) {
  const browser = openBrowser(options);
  await browser.install();
  return browser;
}

async function pressCheckAll(popup) {
  byClass(popup.s1, "check-all")[0].click();
  await settle();
}

test("E1 install sets the count from list answers", async () => {
  const manifest = JSON.parse(read("extension/manifest.json"));
  assert.deepEqual(manifest.permissions, ["webRequest", "scripting", "management", "storage"]);
  assert.deepEqual(manifest.host_permissions, ["<all_urls>"]);
  for (const path of ["package.json", "extension/package.json", "tests/package.json"]) {
    const found = existsSync(join(root, path)) ? JSON.parse(read(path)) : {};
    assert.deepEqual(Object.keys(found).filter((key) => /dependencies/i.test(key)), [], path);
  }

  const browser = await installed({tabs: twentyTabs()});
  assert.equal(browser.badge(), "3");
  assert.equal(callsTo(browser.chromeApi, "scripting.executeScript").length, 0);
  assert.deepEqual(browser.offLimits, [], "no tab opens");
});

test("E2 first open with 100 older tabs shows the summary and the button line with no click",
  async () => {
    const browser = await installed({tabs: hundredTabs()});
    const popup = await browser.openPopup();
    const {s1} = popup;
    assert.deepEqual(texts(s1, "tabs-open"), ["100 tabs open"]);
    assert.deepEqual(tiles(popup), {"AI tabs": "13", "no finding": "0",
      "not checked yet": "78", "can't be checked": "9"});
    assert.deepEqual(texts(s1, "box-line"),
      ["78 tabs opened before this extension started have not been checked yet."]);
    assert.deepEqual(texts(s1, "check-all"), ["Check all tabs"]);
    const drawn = allText(s1);
    assert.ok(drawn.indexOf("Check all tabs") < drawn.indexOf("AI APPS · 11"));

    const apps = rows(popup, "app");
    assert.deepEqual(apps.map((row) => row.host), ELEVEN.map(hostOf).sort());
    assert.ok(rows(popup).every((row) => row.how === LIST && row.title && row.label));
    assert.equal(rows(popup).length, 13, "no other tab has a row");
    assert.equal(apps.find((row) => row.host === "auth.openai.com").label, "AI app: OpenAI");
    const opened = openRow(popup, "auth.openai.com");
    assert.equal(opened.sentence, "The source names this address only as an OpenAI domain.");
    assert.match(opened.key, /^Known from a sourced list: /);
    assert.match(opened.source, /^https:\/\//);
    assert.match(allText(s1), /9 tabs that can't be checked: 5 asleep, 4 Chrome does not allow/);
    assert.equal(clicks(browser), 0);

    // The same window with the 78 checked and unmatched.
    Object.assign(browser.fake.session, checkedRecords());
    const checked = await browser.openPopup();
    assert.deepEqual(tiles(checked), {"AI tabs": "13", "no finding": "78",
      "not checked yet": "0", "can't be checked": "9"});
    assert.equal(rows(checked).length, 13);
    assert.equal(byClass(unfold(checked.s1, "78 tabs with no finding"), "tab").length, 78);

    // Ten tabs with no listed host, then a read that fails.
    browser.fake.tabs = hundredTabs().slice(30, 40);
    const none = await browser.openPopup();
    assert.deepEqual(texts(none.s1, "zero"), ["None of your open tabs matched an AI rule."]);
    assert.equal(byClass(none.s1, "group").length, 0);
    browser.chromeApi.tabs.query = gone;
    const failed = await browser.openPopup();
    assert.deepEqual(texts(failed.s1, "error"), [TABS_ERROR]);
    assert.equal(byClass(failed.s1, "group").length + byClass(failed.s1, "tile").length, 0);
  });

test("E3 X14 Google Maps reads as AI-enabled and another Google page as not checked yet",
  async () => {
    const browser = await installed({tabs: [tab(1, "https://www.google.com/maps"),
      tab(2, "https://www.google.co.in/maps/place/x"), tab(3, "https://www.google.fr/search?q=x"),
      tab(4, "https://www.google.de/mapsfoo")]});
    const popup = await browser.openPopup();
    const maps = "Google Maps · Ask Maps with Gemini (may not run on web)";
    const search = "Google Search: AI Overviews / AI Mode, availability varies by country";
    assert.deepEqual(rows(popup, "enabled").map(({host, label, how}) => [host, label, how]), [
      ["www.google.co.in", maps, LIST],
      ["www.google.com", maps, LIST],
      ["www.google.fr", search, LIST],
    ]);
    assert.equal(rows(popup).length, 3);
    assert.deepEqual(tiles(popup), {"AI tabs": "3", "no finding": "0", "not checked yet": "1"});
    const opened = openRow(popup, "www.google.com");
    assert.equal(opened.sentence, "Google Maps has built-in AI (Ask Maps, with Gemini); the source "
      + "does not confirm it runs in this web tab");
    assert.match(opened.source, /^https:\/\/blog\.google\/.*ask-maps-immersive-navigation\/$/);
    assert.equal(browser.badge(), "3");
    assert.equal(clicks(browser), 0);

    // The unsourced page loads and no marker is found.
    await browser.visit(4, "https://www.google.de/mapsfoo");
    assert.deepEqual(tiles(popup), {"AI tabs": "3", "no finding": "1", "not checked yet": "0"});
  });

test("E3 Gmail and Photos read as AI-enabled", async () => {
  const browser = await installed({tabs: [tab(1, GMAIL), tab(2, PHOTOS),
    tab(3, "https://www.google.com/search?q=x"), tab(4, "https://www.google.co.in/search?q=x"),
    tab(5, "https://www.google.fr/search?q=x")]});
  const popup = await browser.openPopup();
  const search = "Google Search: AI Overviews / AI Mode, availability varies by country";
  const label = (host) => rows(popup, "enabled").find((row) => row.host === host)?.label;
  assert.equal(label("mail.google.com"), "Gemini in Gmail");
  assert.equal(label("photos.google.com"), "Google Photos · Ask Photos (may not run on web)");
  for (const host of ["www.google.com", "www.google.co.in", "www.google.fr"]) {
    assert.equal(label(host), search, host);
  }
  assert.ok(rows(popup).every((row) => row.how === LIST));
  assert.equal(openRow(popup, "photos.google.com").sentence, "Google Photos has built-in AI "
    + "(Ask Photos); the source does not confirm it runs in this web tab");

  // Gmail loads again with the Gemini button in the page: only how it is known changes.
  const before = rows(popup).find((row) => row.host === "mail.google.com");
  await browser.visit(1, GMAIL, {page: {selectors: [GEMINI_BUTTON]}});
  const after = rows(popup).find((row) => row.host === "mail.google.com");
  assert.deepEqual(after, {...before, how: MARKER});
  assert.equal(clicks(browser), 0);
});

test("E4 check all tabs leaves none not checked yet", async () => {
  const browser = await installed({tabs: hundredTabs()});
  const {pages, fake, chromeApi} = browser;
  let release;
  pages[30] = {refuses: true};
  pages[40] = {globals: ["Intercom"]};
  pages[50] = {hold: new Promise((resolve) => {
    release = resolve;
  })};
  const popup = await browser.openPopup();
  const {s1} = popup;
  const listed = rows(popup);

  // 91 of the 100 are readable and awake; one page does not answer yet.
  await pressCheckAll(popup);
  assert.deepEqual(texts(s1, "check-all"), ["Checking 90 of 91…"]);
  assert.ok("disabled" in byClass(s1, "check-all")[0].attributes);
  release();
  await settle();
  assert.deepEqual(tiles(popup), {"AI tabs": "14", "no finding": "76",
    "not checked yet": "1", "can't be checked": "9"});
  assert.deepEqual(texts(s1, "box-line"),
    ['1 tabs could not be checked just now. Press "Check all tabs" again.']);
  assert.deepEqual(texts(s1, "check-all"), ["Check all tabs"]);
  assert.doesNotMatch(allText(s1), /Check finished/);

  pages[30] = {};
  await pressCheckAll(popup);
  assert.deepEqual(tiles(popup), {"AI tabs": "14", "no finding": "77",
    "not checked yet": "0", "can't be checked": "9"});
  assert.deepEqual(texts(s1, "box-line"), ["✓ Check finished.", "9 tabs can't be checked."]);
  assert.equal(byClass(s1, "check-all").length, 0);
  assert.deepEqual([...rows(popup, "app"), ...rows(popup, "enabled")], listed);
  assert.deepEqual(rows(popup, "chatbot").map((row) => row.host), ["site40.example"]);

  const cantCheck = unfold(s1, "5 asleep, 4 Chrome does not allow");
  const reasons = texts(cantCheck, "tab-text");
  const count = (text) => reasons.filter((reason) => reason === text).length;
  assert.equal(count("Chrome does not let extensions read this page."), 4);
  assert.equal(count("This tab is asleep; open it and it is checked by itself."), 5);
  assert.equal(reasons.length, 9);

  const touched = callsTo(chromeApi, "scripting.executeScript")
    .map((call) => call.args[0].target.tabId);
  assert.deepEqual(touched.filter((id) => id >= 14 && id <= 22), [], "restricted or asleep");
  assert.deepEqual(fake.session["t:40"], {gen: 0, checked: true, failed: false,
    evidence: [{rule: "intercom/mark/window.Intercom", how: "marker"}]});
});

test("E5 a loaded tab with an Intercom request is in the chatbot group with no click",
  async () => {
    const browser = await installed();
    await browser.visit(1, "https://www.intercom.com/",
      {requests: ["https://www.intercom.com/app.js", WIDGET], page: {globals: ["Intercom"]}});
    await browser.visit(2, "https://shop.example/", {page: {globals: ["Intercom"]}});
    await browser.visit(3, "https://secure.chase.com/", {requests: [WIDGET]});
    await browser.visit(4, "https://plain.example/", {requests: ["https://cdn.example/app.js"]});
    const popup = await browser.openPopup();
    assert.deepEqual(rows(popup, "chatbot"), [
      {host: "secure.chase.com", title: "Tab 3", label: INTERCOM, how: TRAFFIC},
      {host: "shop.example", title: "Tab 2", label: INTERCOM, how: MARKER},
      {host: "www.intercom.com", title: "Tab 1", label: INTERCOM, how: TRAFFIC},
    ]);
    assert.deepEqual(tiles(popup),
      {"AI tabs": "3", "no finding": "1", "not checked yet": "0"});
    assert.equal(browser.badge(), "3");
    assert.equal(clicks(browser), 0);
  });

test("E6 the extensions section names what Claude in Chrome can reach", async () => {
  const browser = await installed({tabs: reachTabs(), extensions: INSTALLED});
  const popup = await browser.openPopup();
  const claude = () => byClass(popup.s2, "extension")
    .find((block) => texts(block, "extension-name")[0] === CLAUDE.name);
  assert.deepEqual(texts(popup.s2, "extension-name"), ["Page Helper AI", "Claude"]);
  assert.equal(texts(claude(), "count-sentence")[0], "Chrome lets this extension read and "
    + "change what is on the page on 20 of your 20 open tabs. ");
  assert.deepEqual(byClass(claude(), "sensitive-line").map(allText), [
    "Banking · 1 secure.chase.com",
    "Email · 1 mail.google.com",
    "Cloud consoles · 1 console.aws.amazon.com",
    "Code hosting and developer accounts · none on our list open now ",
    "Local development servers · 1 localhost:3000",
  ]);
  assert.match(texts(claude(), "extension-footer")[0],
    /Its own per-site approvals are not visible to us\.$/);
  byClass(claude(), "show-all")[0].click();
  const reached = texts(claude(), "reach-host").map((text) => text.split(" · "));
  assert.equal(reached.length, 18);
  assert.equal(reached.reduce((sum, [, count]) => sum + Number(count), 0), 20);
  assert.ok(elements(popup).every((node) => !/^\s*yes\W*$/i.test(node.textContent)));
  assert.match(allText(popup.s2), /Looks like an AI extension \(name match\)/);

  const summary = allText(popup.s1);
  browser.chromeApi.management.getAll = gone;
  const failed = await browser.openPopup();
  assert.deepEqual(texts(failed.s2, "error"),
    ["Could not read your extensions, so this section is not checked."]);
  assert.equal(allText(failed.s1), summary);

  browser.chromeApi.management.getAll = async () => [];
  const none = await browser.openPopup();
  assert.deepEqual(texts(none.s2, "extensions-empty"),
    ["We found none of the AI extensions on our list switched on."]);
  assert.match(texts(none.s2, "extensions-limit")[0], /not listed .* would not appear here\.$/);
});

test("E6 X11 AI Runtime Monitor is never said to reach none", async () => {
  const browser = await installed({extensions: [CLAUDE, RUNTIME_MONITOR], tabs: [
    tab(1, "https://signin.aws.amazon.com/"), tab(2, "https://signin.aws.amazon.com/oauth"),
    tab(3, "https://github.com/a/b")]});
  const popup = await browser.openPopup();
  assert.deepEqual(texts(popup.s2, "extension-name"), [RUNTIME_MONITOR.name, CLAUDE.name]);
  const [monitor, claude] = byClass(popup.s2, "extension").map(allText);
  assert.match(monitor, /⚠ REACH PARTLY KNOWNChrome does not tell us which of your open tabs /);
  assert.match(monitor, /To see its sites, open chrome:\/\/extensions, then Details on this /);
  assert.match(monitor, /Cloud consoles · none known; it may reach more/);
  assert.doesNotMatch(monitor, /0|none of your|on our list/i);
  assert.match(claude, /on 3 of your 3 open tabs\./);
  assert.match(claude, /Cloud consoles · 2 signin\.aws\.amazon\.com/);
  assert.match(claude, /Code hosting and developer accounts · 1 github\.com/);
});

test("E7 the about section explains every permission", async () => {
  const browser = await installed({tabs: hundredTabs(), extensions: INSTALLED});
  await browser.visit(101, "https://www.intercom.com/", {requests: [WIDGET]});
  const popup = await browser.openPopup();
  assert.deepEqual(popup.ids, ["s1", "s2", "s3", "s4"], "Chrome's own AI sits below the rest");
  assert.deepEqual(texts(popup.s3, "browser-name"), ["BUILT INTO CHROME ITSELF"]);
  assert.match(allText(popup.s3), /On or off in this profile: not checked\. Chrome gives /);
  assert.ok(allText(popup.s4).endsWith("Lists dated " + chromeAi.date));

  openEverything(popup);
  const {permissions: asked, host_permissions: hosts} = browser.fake.manifest;
  const sentences = [...asked, ...hosts].map((name) => permissions.own[name]);
  assert.equal(sentences.filter(Boolean).length, 5);
  assert.deepEqual(texts(popup.s4, "asked"), sentences);
  const keys = texts(popup.s4, "how-known");
  assert.deepEqual(keys.map((text) => text.split(": ")[0]), [LIST, TRAFFIC, MARKER]);
  assert.ok(rows(popup).every((row) => [LIST, TRAFFIC, MARKER].includes(row.how)));

  const sources = elements(popup).filter((node) => byClass(node, "source")[0] === node);
  assert.ok(sources.length >= rows(popup).length + chromeAi.features.length);
  assert.ok(sources.every((node) => /^https:\/\//.test(node.getAttribute("href"))));

  const first = popupText(popup);
  const again = await browser.openPopup();
  openEverything(again);
  assert.equal(popupText(again), first, "the same input gives the same answers");
});

test("E8 after a fresh worker load the popup shows the same findings and the badge equals the AI "
  + "tile", async () => {
  const browser = await installed();
  const {fake} = browser;
  await browser.visit(1, "https://claude.ai/new");
  await browser.visit(2, "https://www.intercom.com/", {requests: [WIDGET]});
  await browser.visit(3, "https://shop.example/", {page: {globals: ["Intercom"]}});
  await browser.visit(4, "https://plain.example/");
  await browser.visit(5, "https://bank.example/", {requests: [WIDGET]});
  await browser.visit(6, "https://other.example/");
  assert.equal(browser.badge(), "4");
  await browser.closeTab(5);
  assert.equal(browser.badge(), "3");
  assert.equal(fake.session["t:5"], undefined);

  const before = await browser.openPopup();
  const shown = popupText(before);
  const stored = structuredClone(fake.session);
  assert.deepEqual(tiles(before), {"AI tabs": "3", "no finding": "2", "not checked yet": "0"});
  browser.closePopup();
  fake.calls.length = 0;
  await browser.wakeWorker();
  assert.deepEqual(fake.session, stored);
  const after = await browser.openPopup();
  assert.equal(popupText(after), shown);
  assert.equal(browser.badge(), tiles(after)["AI tabs"]);
  assert.equal(callsTo(browser.chromeApi, "scripting.executeScript").length, 0);

  // A tab that closes while the worker is stopped is forgotten when it wakes.
  browser.stopWorker();
  await browser.closeTab(6);
  assert.ok("t:6" in fake.session);
  await browser.wakeWorker();
  assert.ok(!("t:6" in fake.session));

  // After a browser restart the list answers are back at once.
  await browser.restart([tab(11, "https://claude.ai/new", {status: "unloaded"}),
    tab(12, "https://plain.example/")]);
  const restarted = await browser.openPopup();
  assert.deepEqual(tiles(restarted),
    {"AI tabs": "1", "no finding": "0", "not checked yet": "1"});
  assert.equal(browser.badge(), "1");
});

test("E9 the no-finding fold opens to its two sentences", async () => {
  const browser = await installed({extensions: INSTALLED,
    tabs: [tab(1, "https://claude.ai/"), tab(2, "chrome://extensions/")]});
  await browser.visit(3, "https://b.example/");
  await browser.visit(4, "https://a.example/");
  const popup = await browser.openPopup();
  assert.deepEqual(texts(popup.s1, "folded-sentence"), []);
  const fold = unfold(popup.s1, "2 tabs with no finding");
  assert.deepEqual(texts(fold, "folded-sentence"), [
    "No finding means none of our rules matched this tab. "
      + "The site may still use AI that is not on our lists.",
    "An AI extension may still be able to reach these tabs; see the AI extensions section.",
  ]);
  assert.deepEqual(texts(fold, "tab-host"), ["a.example", "b.example"]);
  assert.deepEqual(texts(fold, "tab-text"), ["no finding", "no finding"]);

  // With everything open, no forbidden word. Source addresses are shown as they are.
  openEverything(popup);
  const forbidden = new RegExp("\\bno AI\\b|\\bnon-AI\\b|\\bsafe\\b|\\bunknown\\b|none open now"
    + "|no sensitive tab|it can reach any website", "i");
  assert.match("It can reach any website you open.", forbidden);
  const found = elements(popup)
    .filter((node) => byClass(node, "source")[0] !== node && forbidden.test(node.textContent))
    .map((node) => node.textContent);
  assert.deepEqual(found, []);
});

// A day of use through every part of the extension. The addresses, titles and requests
// all hold "4711", which must not turn up in anything that is kept.
async function wholeSession() {
  const tabs = [tab(1, "https://claude.ai/4711"), tab(2, "https://old.example/4711")];
  const browser = await installed({tabs, extensions: INSTALLED});
  const title = "Account 4711";
  const answers = [
    ...await browser.visit(3, "https://bank.example/?token=4711",
      {title, requests: [WIDGET + "?user=4711", "https://cdn.example/4711.js"]}),
    ...await browser.visit(4, "https://shop.example/4711", {title, page: {globals: ["Intercom"]}}),
  ];
  const popup = await browser.openPopup();
  await pressCheckAll(popup);
  openEverything(popup);
  assert.deepEqual(tiles(popup), {"AI tabs": "3", "no finding": "1", "not checked yet": "0"});
  browser.closePopup();
  await browser.closeTab(4);
  await browser.wakeWorker();
  await browser.restart([tab(5, "https://claude.ai/4711")]);
  return {browser, answers};
}

test("E10 a whole session makes no call outside the fake chrome", async () => {
  network.length = 0;
  const {browser, answers} = await wholeSession();
  assert.deepEqual(network, []);
  assert.deepEqual(browser.offLimits, []);
  const used = new Set(browser.fake.calls.map((call) => call.name));
  assert.deepEqual([...used].sort(), ["action.setBadgeBackgroundColor", "action.setBadgeText",
    "action.setBadgeTextColor", "action.setTitle", "management.getAll", "runtime.sendMessage",
    "scripting.executeScript", "storage.session.get", "storage.session.remove",
    "storage.session.set", "tabs.getCurrent", "tabs.query"]);

  // Requests are watched only: no option to block, and nothing returned to Chrome.
  assert.deepEqual(answers, [undefined, undefined]);
  const {registrations} = browser.chromeApi.webRequest.onBeforeRequest;
  assert.ok(registrations.length > 0);
  assert.ok(registrations.every((options) => options.length === 1));

  // The traps do see a call.
  globalThis.fetch("https://example.com/");
  globalThis.navigator.sendBeacon("https://example.com/");
  assert.deepEqual(network, ["fetch", "sendBeacon"]);
});

// A copy of the extension as a later version would be: newer dates and one more host.
function newerCopy(date, host) {
  const folder = copyExtension();
  const data = join(folder, "data");
  const rule = {id: "host:" + host, host, match: "exact", group: "app", product: "New",
    display: "New", aiNamed: "New", source: "https://new.example/", hostnameConfirmed: true,
    markers: []};
  for (const name of readdirSync(data)) {
    const text = readFileSync(join(data, name), "utf8")
      .replace(/^ {2}"date": "[^"]+"/m, '  "date": "' + date + '"');
    writeFileSync(join(data, name), name === "ai-hosts.js"
      ? text.replace('"rules": [', '"rules": [' + JSON.stringify(rule) + ",") : text);
  }
  return folder;
}

test("E11 an empty store with new lists gives list answers and the new date", async () => {
  const tabs = hundredTabs().slice(0, 50);
  const browser = await installed({tabs});
  const dateShown = (popup) => texts(popup.s4, "folded-text")[0].split("Lists dated ")[1];
  const old = await browser.openPopup();
  assert.equal(dateShown(old), chromeAi.date);
  await pressCheckAll(old);
  assert.deepEqual(tiles(old), {"AI tabs": "13", "no finding": "28",
    "not checked yet": "0", "can't be checked": "9"});

  await browser.install(newerCopy("2031-01-31", "site50.example"), "update");
  assert.equal(browser.badge(), "14");
  const popup = await browser.openPopup();
  assert.equal(dateShown(popup), "2031-01-31");
  assert.deepEqual(rows(popup).map((row) => row.host).sort(),
    [...tabs.slice(0, 13).map(({url}) => hostOf(url)), "site50.example"].sort());
  assert.ok(rows(popup).every((row) => row.how === LIST));
  assert.deepEqual(tiles(popup), {"AI tabs": "14", "no finding": "0",
    "not checked yet": "27", "can't be checked": "9"});

  await browser.visit(49, "https://site49.example/");
  assert.equal(tiles(popup)["not checked yet"], "26", "a reload checks a tab");
  await pressCheckAll(popup);
  assert.equal(tiles(popup)["not checked yet"], "0", "and so does the button");
});

test("E12 nothing is written outside session storage", async () => {
  const {browser} = await wholeSession();
  const {chromeApi, fake, offLimits} = browser;
  assert.deepEqual(offLimits, [], "no uninstall address, no storage on disk");
  const writes = callsTo(chromeApi, "storage.session.set").map((call) => call.args[0]);
  assert.ok(writes.length > 0);
  for (const [key, value] of writes.flatMap(Object.entries)) {
    assert.match(key, /^(?:t:\d+|check)$/);
    assert.doesNotMatch(JSON.stringify(value), /4711|Account/);
  }
  assert.ok(fake.tabs.every((each) => each.url.includes("4711")));

  // The traps do see a call.
  chromeApi.storage.local.set({});
  chromeApi.runtime.setUninstallURL("https://example.com/");
  assert.deepEqual(offLimits, ["storage.local.set", "runtime.setUninstallURL"]);
});
