import assert from "node:assert/strict";
import {test} from "node:test";
import {
  buildExtensionsModel,
  isAiExtension,
  matchPatternToUrl,
} from "../../extension/core/extensions.js";
import {buildHostIndex} from "../../extension/core/match.js";
import {buildTabsModel} from "../../extension/core/viewmodel.js";
import aiExtensions from "../../extension/data/ai-extensions.js";
import aiHosts from "../../extension/data/ai-hosts.js";
import permissions from "../../extension/data/permissions.js";
import sensitiveSites from "../../extension/data/sensitive-sites.js";
import words from "../../extension/data/words.js";
import {
  CLAUDE,
  DISABLED,
  extension,
  INSTALLED,
  MIXED,
  NAME_MATCH,
  NOT_AI,
  reachTabs,
  RUNTIME_MONITOR,
  SELF,
  SELF_ID,
  THEME,
} from "../fixtures/management.js";
import {hundredTabs} from "../fixtures/tabs-100.js";
import {tab} from "../support/tabs.js";

const data = {aiExtensions, sensitiveSites, permissions};
const FOOTER = "This is what Chrome permits, not what the extension is doing right now. "
  + "Its own per-site approvals are not visible to us.";
const REACH = "Chrome lets this extension read and change what is on the page on ";
const exactly = (n, total) => REACH + n + " of your " + total + " open tabs.";
const atLeast = (n, total) => REACH + "at least " + n + " of your " + total
  + " open tabs. It may reach more: Chrome does not tell us every site.";
const NOT_TOLD = "Chrome does not tell us which of your open tabs this extension can reach. "
  + "It may still read and change pages.";
const HEADINGS = ["Banking", "Email", "Cloud consoles", "Code hosting and developer accounts",
  "Local development servers"];
const emptyLines = (text) =>
  HEADINGS.map((name) => ({label: name + " · " + text, hosts: [], more: []}));

const build = (input) => buildExtensionsModel(
  {extensions: INSTALLED, tabs: reachTabs(), selfId: SELF_ID, data, words, ...input});
const only = (info, urls, input) => build({extensions: [info],
  tabs: urls.map((url, index) => tab(index + 1, url)), ...input}).blocks[0];
const reaching = (...hostPermissions) =>
  extension("e".repeat(32), "Some AI", {hostPermissions});
const ALL = reaching("<all_urls>");
const blockOf = ({name}, model = build()) => model.blocks.find((block) => block.name === name);
const WEB = ["https://a.example/", "https://b.example/"];
const OWN_PAGE = "chrome-extension://" + SELF_ID + "/popup/popup.html";
const EMPTY = "We found none of the AI extensions on our list switched on.";
const LIMIT = "One that is not listed and whose name does not suggest AI would not appear here.";

// Every string of a value, whatever its place.
function strings(value) {
  return typeof value === "string" ? [value] : Object.values(value ?? {}).flatMap(strings);
}

function assertPartly(block, main) {
  assert.equal(block.state, "partly");
  assert.equal(block.title, "REACH PARTLY KNOWN");
  assert.equal(block.main, main);
  assert.equal(block.details,
    "To see its sites, open chrome://extensions, then Details on this extension.");
  assert.equal("noneSentence" in block.sensitive, false);
}

function assertFull(block, main) {
  assert.deepEqual([block.state, block.title, block.details], ["full", null, null]);
  assert.equal(block.main, main);
}

test("E6 Claude in Chrome reaches the 20 tabs and names the four sensitive hosts under their "
  + "headings", () => {
  const model = build();
  assert.equal(model.state, "ok");
  assert.equal(model.header, "AI EXTENSIONS · 2");
  assert.equal("sentence" in model, false);
  const block = blockOf(CLAUDE, model);
  assert.equal(block.origin, "AI extension · on our sourced list");
  assertFull(block, exactly(20, 20));
  assert.deepEqual(block.sensitive, {
    header: "SENSITIVE TABS ON OUR LIST IT CAN REACH · 4",
    count: 4,
    lines: [
      {label: "Banking · 1", hosts: ["secure.chase.com"], more: []},
      {label: "Email · 1", hosts: ["mail.google.com"], more: []},
      {label: "Cloud consoles · 1", hosts: ["console.aws.amazon.com"], more: []},
      {label: "Code hosting and developer accounts · none on our list open now", hosts: [],
        more: []},
      {label: "Local development servers · 1", hosts: ["localhost:3000"], more: []},
    ],
  });
});

test("E6 the count opens to every reachable tab by host with its tab count", () => {
  const {showAll} = blockOf(CLAUDE);
  assert.equal(showAll.label, "Show all 20 ⌄");
  assert.equal(showAll.hosts.length, 18);
  assert.equal(showAll.hosts.reduce((sum, each) => sum + each.count, 0), 20);
  // Another port is the same host, except on a local development server.
  assert.deepEqual(showAll.hosts.slice(0, 4), [
    {host: "console.aws.amazon.com", count: 1},
    {host: "docs.example.com", count: 3},
    {host: "localhost:3000", count: 1},
    {host: "mail.google.com", count: 1},
  ]);
  const local = only(ALL, ["http://localhost:3000/a", "http://localhost:3000/b",
    "http://localhost:5173/", "http://127.0.0.1/"]);
  assert.deepEqual(local.showAll.hosts, [
    {host: "127.0.0.1", count: 1},
    {host: "localhost:3000", count: 2},
    {host: "localhost:5173", count: 1},
  ]);
  assert.equal(local.sensitive.lines[4].label, "Local development servers · 4");
});

test("E6 X12 two signin.aws.amazon.com tabs count 2 under cloud consoles", () => {
  const {count, lines} = only(ALL, ["https://signin.aws.amazon.com/console",
    "https://signin.aws.amazon.com/oauth?x=1", "https://example.com/"]).sensitive;
  assert.equal(count, 2);
  assert.deepEqual(lines[2],
    {label: "Cloud consoles · 2", hosts: ["signin.aws.amazon.com"], more: []});
});

test("E6 X13 a github.com tab counts only under code hosting", () => {
  const {count, lines} = only(ALL, ["https://github.com/a/b"]).sensitive;
  assert.equal(count, 1);
  assert.deepEqual(lines.map((line) => [line.label, line.hosts]), [
    ["Banking · none on our list open now", []],
    ["Email · none on our list open now", []],
    ["Cloud consoles · none on our list open now", []],
    ["Code hosting and developer accounts · 1", ["github.com"]],
    ["Local development servers · none on our list open now", []],
  ]);
});

test("E6 on our list an unlisted site never gives a bare none", () => {
  // bitbucket.org hosts code too, but our list does not have it.
  const block = only(ALL, ["https://bitbucket.org/a/b"]);
  assertFull(block, exactly(1, 1));
  assert.deepEqual(block.sensitive, {
    header: "SENSITIVE TABS ON OUR LIST IT CAN REACH · 0",
    count: 0,
    lines: emptyLines("none on our list open now"),
    noneSentence: "No tab on our list of sensitive sites is within its reach right now.",
  });
});

test("E6 a heading with no tab reads none on our list open now", () => {
  const block = only(ALL, ["https://chase.com/", "https://www.chase.com/"]);
  assert.deepEqual(block.sensitive.lines, [
    {label: "Banking · 2", hosts: ["chase.com", "www.chase.com"], more: []},
    ...emptyLines("none on our list open now").slice(1),
  ]);
  assert.equal("noneSentence" in block.sensitive, false);
});

test("E6 over four hosts on a line gives four and a more entry", () => {
  const urls = ["f", "e", "d", "c", "b", "a"].map((name) => "https://" + name + ".chase.com/");
  const [line] = only(ALL, [...urls, urls[0]]).sensitive.lines;
  assert.deepEqual(line, {
    label: "Banking · 7",
    hosts: ["a.chase.com", "b.chase.com", "c.chase.com", "d.chase.com"],
    more: ["e.chase.com", "f.chase.com"],
  });
  assert.deepEqual(only(ALL, urls.slice(0, 4)).sensitive.lines[0].more, []);
});

test("E6 a name match says so", () => {
  const block = blockOf(NAME_MATCH);
  assert.equal(block.origin, "Looks like an AI extension (name match)");
  assert.equal(isAiExtension(CLAUDE, data), "listed");
  assert.equal(isAiExtension(NAME_MATCH, data), "name");
  assert.equal(isAiExtension(NOT_AI, data), null);
  const named = (name, description) => isAiExtension({id: "x", name, description}, data);
  assert.equal(named("Meeting Note Taker"), "name");
  assert.equal(named("Helper", "Asks CHATGPT for you."), "name");
  for (const name of ["Email Trail", "Maintain", "Reagents", "Aïai", "ai_dan"]) {
    assert.equal(named(name, ""), null, name);
  }
});

test("E6 this extension, disabled ones and themes are left out", () => {
  assert.deepEqual(build().blocks.map((block) => block.name), ["Page Helper AI", "Claude"]);
  assert.equal(build({extensions: [SELF, DISABLED, THEME, NOT_AI]}).state, "empty");
});

test("E6 a pattern for one site reaches only that site's tabs", () => {
  const block = blockOf(NAME_MATCH);
  assertPartly(block, atLeast(2, 20));
  assert.deepEqual(block.showAll,
    {label: "Show all 2 ⌄", hosts: [{host: "docs.example.com", count: 2}]});
  // Two patterns that both reach a tab count it once.
  const twice = only(reaching("https://a.example/*", "*://*.a.example/*"), ["https://a.example/"]);
  assert.equal(twice.main, atLeast(1, 1));
});

test("E6 restricted tabs are not counted as reachable", () => {
  const block = only(ALL, ["https://a.example/", "chrome://settings/", "about:blank",
    "file:///tmp/a.html", "https://chromewebstore.google.com/detail/x"]);
  assertPartly(block, atLeast(1, 5));
  assert.deepEqual(block.showAll.hosts, [{host: "a.example", count: 1}]);
  // A tab record without an address is not reachable and breaks nothing.
  const model = build({extensions: [ALL], tabs: [{id: 1}]});
  assert.equal(model.blocks[0].showAll, null);
});

test("E6 a pattern does not reach a look-alike host", () => {
  const reached = [
    ["<all_urls>", "http://a.example/"],
    ["*://*/*", "https://a.example/"],
    ["https://*/*", "https://a.example/"],
    ["https://*.example.com/*", "https://a.example.com/x"],
    ["https://*.example.com/*", "https://example.com/"],
    ["https://*.example.com/*", "HTTPS://A.EXAMPLE.COM./"],
    ["https://example.com/*", "https://EXAMPLE.com./"],
    ["https://example.com/*", "https://example.com:8443/"],
    // Chrome ignores the path of a host permission.
    ["https://example.com/mail/*", "https://example.com/other"],
    ["http://localhost/*", "http://localhost:3000/"],
    ["http://[::1]/*", "http://[::1]:3000/"],
  ];
  const notReached = [
    ["<all_urls>", "chrome://settings/"],
    ["<all_urls>", "file:///tmp/a.html"],
    ["<all_urls>", "not an address"],
    ["<all_urls>", undefined],
    ["*://*/*", "ftp://a.example/"],
    ["https://*.example.com/*", "https://example.com.evil.example/"],
    ["https://*.example.com/*", "https://evilexample.com/"],
    ["https://*.example.com/*", "https://example.com@evil.example/"],
    ["https://example.com/*", "http://example.com/"],
    ["https://example.com/*", "https://a.example.com/"],
    ["http://localhost/*", "http://localhost.evil.example/"],
    // A pattern that does not parse.
    ["https://example.com", "https://example.com/"],
    ["https://exam*.com/*", "https://example.com/"],
    ["https://a@example.com/*", "https://example.com/"],
    ["https://*./*", "https://example.com/"],
    ["https://[zz]/*", "https://example.com/"],
    ["file:///*", "file:///tmp/a.html"],
    ["example.com", "https://example.com/"],
    ["", "https://example.com/"],
    [undefined, "https://example.com/"],
  ];
  for (const [pattern, url] of reached) {
    assert.equal(matchPatternToUrl(pattern, url), true, pattern + " " + url);
  }
  for (const [pattern, url] of notReached) {
    assert.equal(matchPatternToUrl(pattern, url), false, pattern + " " + url);
  }
});

test("E6 port in a pattern reaches that port only", () => {
  const cases = [
    ["http://localhost:9081/*", "http://localhost:9081/", true],
    ["http://localhost:9081/*", "http://localhost:3000/", false],
    ["http://localhost:9081/*", "http://localhost/", false],
    ["http://localhost:*/*", "http://localhost:3000/", true],
    ["http://localhost:*/*", "http://localhost/", true],
    ["http://localhost/*", "http://localhost:3000/", true],
    // An address leaves out the port its scheme implies.
    ["https://example.com:443/*", "https://example.com/", true],
    ["https://example.com:443/*", "https://example.com:8443/", false],
    ["http://example.com:80/*", "http://example.com/", true],
    ["*://example.com:443/*", "http://example.com/", false],
    ["*://example.com:80/*", "http://example.com/", true],
    ["https://*:8443/*", "https://a.example:8443/", true],
    ["https://*:8443/*", "https://a.example/", false],
    ["https://*.example.com:8443/*", "https://a.example.com:8443/", true],
    ["http://[::1]:3000/*", "http://[::1]:3000/", true],
    ["http://[::1]:3000/*", "http://[::1]:3001/", false],
    ["http://localhost:/*", "http://localhost/", false],
    ["http://localhost:30x/*", "http://localhost:30/", false],
  ];
  for (const [pattern, url, expected] of cases) {
    assert.equal(matchPatternToUrl(pattern, url), expected, pattern + " " + url);
  }
  const local = only(reaching("http://localhost:9081/*"),
    ["http://localhost:9081/", "http://localhost:3000/"]);
  assertPartly(local, atLeast(1, 2));
  assert.deepEqual(local.sensitive.lines[4],
    {label: "Local development servers · 1", hosts: ["localhost:9081"], more: []});
});

test("E6 full reach is known only when every http and https site is covered", () => {
  const full = [["<all_urls>"], ["*://*/*"], ["http://*/*", "https://*/*"], ["*://*:*/*"],
    ["https://docs.example.com/*", "<all_urls>"]];
  for (const patterns of full) {
    assertFull(only(reaching(...patterns), WEB), exactly(2, 2));
  }
  // Each reaches both open tabs, but not every site.
  const partly = [["https://*/*"], ["https://*/*", "http://*:8080/*"], ["*://*:443/*"],
    ["https://*.example/*", "http://*.example/*"]];
  for (const patterns of partly) {
    assertPartly(only(reaching(...patterns), WEB), atLeast(2, 2));
  }
  for (const pattern of ["http://*/*", "https://*:8443/*"]) {
    assertPartly(only(reaching(pattern), WEB), NOT_TOLD);
  }
});

test("E6 full reach at 0 tabs says almost any website", () => {
  for (const url of ["chrome://settings/", "https://chromewebstore.google.com/"]) {
    const block = only(ALL, [url]);
    assertFull(block, exactly(0, 1) + " It can reach almost any website you open; Chrome closes a "
      + "few, such as its Web Store.");
    assert.equal(block.showAll, null);
  }
});

test("E6 X11 an extension with only content script sites never reads none or 0", () => {
  // Chrome may leave both lists out.
  const bare = {...RUNTIME_MONITOR, permissions: undefined, hostPermissions: undefined};
  for (const info of [RUNTIME_MONITOR, bare]) {
    const block = blockOf(info, build({extensions: [info]}));
    assertPartly(block, NOT_TOLD);
    assert.equal(block.showAll, null);
    assert.deepEqual(block.mayAlso, []);
    assert.deepEqual(block.sensitive, {
      header: "SENSITIVE TABS WE KNOW IT CAN REACH · none known",
      count: 0,
      lines: emptyLines("none known; it may reach more"),
    });
  }
});

test("E6 X11 explicit hosts mixed with content scripts give at least n", () => {
  const block = blockOf(MIXED, build({extensions: [MIXED]}));
  assertPartly(block, atLeast(2, 20));
  assert.equal(block.showAll.label, "Show all 2 ⌄");
  const bank = only(reaching("https://*.chase.com/*"), ["https://secure.chase.com/", ...WEB]);
  assert.equal(bank.sensitive.header, "SENSITIVE TABS WE KNOW IT CAN REACH · 1");
  assert.deepEqual(bank.sensitive.lines, [
    {label: "Banking · 1", hosts: ["secure.chase.com"], more: []},
    ...emptyLines("none known; it may reach more").slice(1),
  ]);
});

test("E6 X11 no string of a partly known block claims zero reach", () => {
  const claims = /none of your|none on our list open now|no tab on our list|· 0/i;
  const tabLists = [reachTabs(), hundredTabs(), [], [tab(1, "file:///tmp/a.html")], [{id: 1}]];
  const extensions = [RUNTIME_MONITOR, MIXED, NAME_MATCH, CLAUDE];
  const partly = tabLists.flatMap((tabs) => build({extensions, tabs}).blocks)
    .filter((block) => block.state === "partly");
  // Three for each list, and Claude too where a tab cannot be judged.
  assert.equal(partly.length, 3 * 5 + 3);
  for (const text of partly.flatMap(strings)) {
    assert.doesNotMatch(text, claims);
  }
  assert.deepEqual(strings(words.s2).filter((text) => text.includes("none of your")), []);
});

test("E6 X11 an open local file makes every reach a minimum", () => {
  const file = "file:///Users/me/statement.html";
  for (const pattern of ["<all_urls>", "*://*/*"]) {
    const info = reaching(pattern);
    assertFull(only(info, WEB), exactly(2, 2));
    assertPartly(only(info, [...WEB, file]), atLeast(2, 3));
    assertPartly(only(info, [file]), NOT_TOLD);
  }
});

test("E6 X11 an open blob or about tab makes every reach a minimum", () => {
  for (const url of ["blob:https://bank.example/1", "about:blank", "data:text/html,x",
    "filesystem:https://bank.example/temporary/a", "view-source:https://bank.example/",
    "chrome-extension://abc/page.html"]) {
    assertPartly(only(ALL, [...WEB, url]), atLeast(2, 3));
  }
  for (const url of ["chrome://settings/", "https://chromewebstore.google.com/"]) {
    assertFull(only(ALL, [...WEB, url]), exactly(2, 3));
  }
});

test("E6 extension page of our own keeps the count exact", () => {
  assertFull(only(ALL, [...WEB, OWN_PAGE]), exactly(2, 3));
  // Chrome may hide the address of the tab that shows this popup; its id still names it.
  for (const url of [undefined, ""]) {
    assertFull(only(ALL, [...WEB, url], {ownTabId: 3}), exactly(2, 3));
  }
});

test("E6 extension page of another extension makes the count a minimum", () => {
  for (const url of ["chrome-extension://" + "z".repeat(32) + "/page.html",
    "chrome-extension://" + ALL.id + "/page.html", "chrome-extension://" + SELF_ID + "a/page.html",
    "blob:chrome-extension://" + SELF_ID + "/1"]) {
    assertPartly(only(ALL, [...WEB, url]), atLeast(2, 3));
  }
  // Another extension may have put its own page in place of these three.
  for (const url of ["chrome://newtab/", "chrome://bookmarks/", "chrome://history/"]) {
    assertPartly(only(ALL, [...WEB, url]), atLeast(2, 3));
    assertFull(only(ALL, [...WEB, url], {ownTabId: 3}), exactly(2, 3));
  }
  for (const ownTabId of [undefined, null, 1]) {
    assertPartly(only(ALL, [...WEB, undefined], {ownTabId}), atLeast(2, 3));
  }
  // Two missing ids are not the same tab.
  const tabs = [...WEB.map((url, index) => tab(index + 1, url)), {}];
  assertPartly(only(ALL, [], {tabs, ownTabId: undefined}), atLeast(2, 3));
});

test("E6 X11 a tab with no address makes every reach a minimum", () => {
  for (const url of [undefined, "", "not an address"]) {
    assertPartly(only(ALL, [...WEB, url]), atLeast(2, 3));
  }
  // A tab on its way to a site does not show that site yet, so it is not counted.
  const tabs = [tab(1, WEB[0]), tab(2, undefined, {pendingUrl: WEB[1]})];
  assertPartly(only(ALL, [], {tabs}), atLeast(1, 2));
});

test("E6 no rendered answer equals yes", () => {
  const forbidden = new RegExp("no ai|non-ai|safe|unknown|none open now|no sensitive tab"
    + "|it can reach any website|^\\s*yes\\s*$", "i");
  assert.match("It can reach any website you open.", forbidden);
  const models = [build(), build({extensions: [RUNTIME_MONITOR, MIXED]}),
    build({extensions: []}), build({extensions: undefined}),
    build({tabs: []}), build({tabs: undefined})];
  for (const text of models.flatMap(strings)) {
    assert.doesNotMatch(text, forbidden);
    assert.doesNotMatch(text, /\{\w+\}|undefined/, "an unfilled place");
  }
});

test("E6 every block ends with the footer", () => {
  for (const block of build().blocks) {
    assert.equal(block.footer, FOOTER);
    assert.equal(Object.keys(block).at(-1), "footer");
  }
});

test("E6 blocks are ordered by sensitive tab count", () => {
  const named = (id, name, ...hostPermissions) =>
    extension(id.repeat(32), name, {hostPermissions});
  const extensions = [
    named("g", "AI none"),
    named("h", "AI mail", "https://mail.google.com/*"),
    named("i", "AI wide", "https://*.example/*"),
    named("j", "AI bank and mail", "https://*.chase.com/*", "https://mail.google.com/*"),
    named("k", "AI also mail", "https://mail.google.com/*"),
  ];
  const expected = ["AI bank and mail", "AI also mail", "AI mail", "AI none", "AI wide"];
  const order = (list) => build({extensions: list}).blocks.map((block) => block.name);
  assert.deepEqual(order(extensions), expected);
  assert.deepEqual(order([...extensions].reverse()), expected);
});

test("E6 partly known first whatever its count", () => {
  const wide = (id, name) => extension(id.repeat(32), name, {hostPermissions: ["<all_urls>"]});
  const mail = extension("i".repeat(32), "AI mail",
    {hostPermissions: ["https://mail.google.com/*"]});
  const extensions = [wide("h", "AI b"), wide("g", "AI a"), RUNTIME_MONITOR, mail];
  const {blocks} = build({extensions});
  assert.deepEqual(blocks.map((block) => [block.name, block.state, block.sensitive.count]), [
    ["AI mail", "partly", 1],
    ["AI Runtime Monitor", "partly", 0],
    ["AI a", "full", 4],
    ["AI b", "full", 4],
  ]);
});

test("E6 none installed gives the empty sentence", () => {
  const expected = {
    state: "empty",
    header: "AI EXTENSIONS · 0",
    sentence: EMPTY,
    blocks: [],
    limit: LIMIT,
  };
  assert.deepEqual(build({extensions: []}), expected);
  assert.deepEqual(build({extensions: [NOT_AI]}), expected);
});

test("E6 limits are in the model with blocks and without, never with an error", () => {
  assert.equal(build().limit, LIMIT);
  const empty = build({extensions: []});
  assert.deepEqual([empty.sentence, empty.limit], [EMPTY, LIMIT]);
  assert.equal(only(ALL, ["chrome://settings/"]).main, exactly(0, 1)
    + " It can reach almost any website you open; Chrome closes a few, such as its Web Store.");
  for (const input of [{extensions: undefined}, {extensionsError: true}, {tabs: undefined},
    {tabsError: true}]) {
    const failed = build(input);
    assert.equal(failed.state, "error");
    assert.equal("limit" in failed, false);
  }
});

test("E6 a failed read gives the error sentence and leaves the tabs model unchanged", () => {
  const tabs = hundredTabs();
  const tabsModel = () => buildTabsModel(
    {tabs, data: {hostIndex: buildHostIndex(aiHosts.rules)}, words, now: 0});
  const before = tabsModel();
  // There is no number to give: a failed read is not 0 extensions.
  const expected = {
    state: "error",
    header: null,
    sentence: "Could not read your extensions, so this section is not checked.",
    blocks: [],
  };
  assert.deepEqual(build({tabs, extensionsError: new Error("gone")}), expected);
  assert.deepEqual(build({tabs, extensions: undefined}), expected);
  assert.deepEqual(tabsModel(), before);
});

test("E6 a failed tabs read never reads as no reach", () => {
  const model = build({tabs: undefined});
  assert.deepEqual(model, {state: "error", header: null, sentence: words.s1.error, blocks: []});
  // With no AI extension there is nothing to count, so the answer stands.
  assert.equal(build({tabs: undefined, extensions: []}).state, "empty");
});

test("E6 may-also lists only permissions that have a sentence", () => {
  assert.deepEqual(blockOf(CLAUDE).mayAlso, [
    "see the address and title of every open tab",
    "control a tab the way developer tools can, including clicking and typing",
    "see your browsing history",
  ]);
  assert.deepEqual(blockOf(NAME_MATCH).mayAlso, []);
});

test("E6 30 extensions and 100 tabs build in under 200 ms", () => {
  const patterns = Array.from({length: 50}, (_, index) => "https://*.site" + index + ".example/*");
  const extensions = Array.from({length: 30}, (_, index) =>
    extension("id" + index, "AI " + index, {hostPermissions: [...patterns, "*://*/*"]}));
  const tabs = hundredTabs();
  // Best of five: one run can wait for another process.
  const runs = Array.from({length: 5}, () => {
    const start = performance.now();
    const model = build({extensions, tabs});
    const elapsed = performance.now() - start;
    assert.equal(model.blocks.length, 30);
    return elapsed;
  });
  assert.ok(Math.min(...runs) < 200, runs.join(", ") + " ms");
});
