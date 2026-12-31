import assert from "node:assert/strict";
import {test} from "node:test";
import {buildHostIndex} from "../../extension/core/match.js";
import {recordKey} from "../../extension/core/summary.js";
import {buildTabsModel} from "../../extension/core/viewmodel.js";
import aiHosts from "../../extension/data/ai-hosts.js";
import theme from "../../extension/data/theme.js";
import words from "../../extension/data/words.js";
import {applyTheme, renderTabs} from "../../extension/popup/render.js";
import {checkedRecords, hundredTabs, record} from "../fixtures/tabs-100.js";
import {allText, byClass, canFocus, fakeDocument, walk} from "../support/fake-dom.js";
import {read} from "../support/strip.js";
import {tab} from "../support/tabs.js";

const data = {hostIndex: buildHostIndex(aiHosts.rules)};
const NOW = 1_000_000;
const DONE = {state: "done", done: 91, total: 91, failed: 0, startedAt: NOW, updatedAt: NOW};
const css = read("extension/popup/popup.css");

// The E2 window with a site icon on every tab. Tab 23 is a chatbot site and tabs 24
// to 60 were checked, so all three groups, the button box and both folded lines show.
function mixedInput() {
  const tabs = hundredTabs().map((each) =>
    ({...each, favIconUrl: "https://icons.example/" + each.id + ".png"}));
  tabs[22] = {...tabs[22], url: "https://www.intercom.com/"};
  const records = {
    [recordKey(23)]: record({rule: "intercom/req/widget.intercom.io", how: "traffic"}),
  };
  for (let id = 24; id <= 60; id += 1) {
    records[recordKey(id)] = record();
  }
  return {tabs, records};
}
const model = (input) => buildTabsModel({check: undefined, data, words, now: NOW, ...input});

function everyKey({groups, folded}) {
  return new Set([
    ...groups.flatMap((group) => group.rows).map((row) => "row:" + row.tabId),
    ...folded.map((entry) => "folded:" + entry.key),
  ]);
}

// Draws a model and lets its controls open and close, as popup.js does.
function draw(drawn, open = new Set()) {
  const doc = fakeDocument();
  const root = doc.getElementById("s1");
  const sent = [];
  const paint = () => renderTabs(doc, root, {...drawn, open}, {
    onCheckAll: () => sent.push("check-all"),
    onToggle(key) {
      if (!open.delete(key)) {
        open.add(key);
      }
      paint();
    },
  });
  paint();
  return {doc, root, sent};
}

const textOf = (node, name) => byClass(node, name).map((item) => item.textContent);
const hrefs = (root) => walk(root).filter((node) => "href" in node.attributes);
const oneRow = (change) => {
  const base = model({tabs: [tab(1, "https://claude.ai/new")], records: {}});
  const [group] = base.groups;
  return {...base, groups: [{...group, rows: [{...group.rows[0], ...change}]}]};
};

test("E10 a drawn popup has no element with a remote address except source links", () => {
  const built = model(mixedInput());
  const {root} = draw(built, everyKey(built));
  const sources = built.groups.flatMap((group) => group.rows).map((row) => row.opened.sourceUrl);
  for (const node of walk(root)) {
    assert.ok(!["img", "iframe", "form", "link", "script", "object"].includes(node.tagName));
    assert.deepEqual(node.style.properties, {});
    for (const [name, value] of Object.entries(node.attributes)) {
      assert.ok(!["src", "srcset", "action", "style"].includes(name), name);
      assert.ok(name === "href" || !value.includes("://"), name + ": " + value);
    }
  }
  assert.deepEqual(hrefs(root).map((node) => node.attributes.href), sources);
  assert.equal(sources.length, 14);
  for (const node of hrefs(root)) {
    assert.equal(node.tagName, "a");
    assert.ok(node.attributes.href.startsWith("https://"));
    assert.equal(node.attributes.rel, "noopener noreferrer");
  }
  assert.doesNotMatch(allText(root), /icons\.example/);
});

test("E2 the tiles, the button box and the groups are drawn in screen order", () => {
  const {root} = draw(model(mixedInput()));
  assert.deepEqual(root.children.map((node) => node.attributes.class), [
    "header", "tiles", "box box-ask", "group group-app", "group group-enabled",
    "group group-chatbot", "folded", "folded",
  ]);
  assert.deepEqual(textOf(root, "tile-number"), ["14", "37", "40", "9"]);
  assert.deepEqual(textOf(root, "tile-label"),
    ["AI tabs", "no finding", "not checked yet", "can't be checked"]);
  assert.deepEqual(byClass(root, "group-header").map(allText),
    ["◆ AI APPS · 11", "● AI-ENABLED SITES · 2", "▲ SITES WITH AN AI CHATBOT · 1"]);
  assert.deepEqual(byClass(root, "folded-line").map(allText), [
    "▸ 37 tabs with no finding",
    "▸ 9 tabs that can't be checked: 5 asleep, 4 Chrome does not allow",
  ]);
  const chatbot = byClass(byClass(root, "group-chatbot")[0], "row")[0];
  assert.equal(allText(chatbot), "Tab 23" + "www.intercom.com"
    + "Chat widget by Intercom, which offers the AI agent Fin"
    + "Seen in this tab's traffic · " + "source ⌄");
});

test("E2 the button box comes before the tiles' groups while not checked yet is above 0", () => {
  const classes = (root) => root.children.map((node) => node.attributes.class.split(" ")[0]);
  const before = classes(draw(model(mixedInput())).root);
  assert.equal(before.indexOf("box"), before.indexOf("group") - 1);
  const checked = draw(model({tabs: hundredTabs(), records: checkedRecords()})).root;
  assert.equal(classes(checked).includes("box"), false);
});

test("E2 an opened row shows the sentence, the key, the source and the other findings", () => {
  const {root} = draw(oneRow({}));
  const control = () => byClass(root, "row-control")[0];
  assert.equal(control().attributes["aria-expanded"], "false");
  assert.equal(hrefs(root).length, 0);
  control().click();
  assert.equal(control().attributes["aria-expanded"], "true");
  const [opened] = byClass(root, "row-opened");
  assert.deepEqual(walk(opened).map((node) => node.textContent).filter(Boolean), [
    "AI app: Claude",
    "Known from a sourced list: the tab's address is on our list of AI sites.",
    "Source: " + hrefs(root)[0].attributes.href,
  ]);
  const more = {sentence: "One", howKnownKey: "Two", sourceLabel: "Three",
    sourceUrl: "https://a.example/", more: ["Four", "Five"]};
  const other = draw(oneRow({opened: more}), new Set(["row:1"])).root;
  assert.equal(allText(byClass(other, "row-opened")[0]), "OneTwoThreeFourFive");
});

test("E2 markup in a title is shown as text", () => {
  const title = '<img src="https://a.example/x" onerror="run()"><script>run()</script>';
  const tabs = [tab(1, "https://claude.ai/new", {title}), tab(2, "https://b.example/", {title})];
  const built = model({tabs, records: {[recordKey(2)]: record()}});
  const {root} = draw(built, everyKey(built));
  assert.deepEqual(textOf(root, "row-title"), [title]);
  assert.deepEqual(textOf(root, "tab-title"), [title]);
  assert.deepEqual(walk(root).filter((node) => ["img", "script"].includes(node.tagName)), []);
});

test("E2 a source link is https, opens in a new tab and has rel noopener noreferrer", () => {
  const {root} = draw(oneRow({}), new Set(["row:1"]));
  const [link] = hrefs(root);
  assert.equal(link.tagName, "a");
  assert.match(link.attributes.href, /^https:/);
  assert.equal(link.attributes.target, "_blank");
  assert.equal(link.attributes.rel, "noopener noreferrer");
});

test("E2 a link with another scheme is not drawn as a link", () => {
  for (const sourceUrl of ["javascript:run()", "http://a.example/", "data:text/html,x",
    "//a.example/", " https://a.example/", "", undefined]) {
    const {opened} = oneRow({}).groups[0].rows[0];
    const changed = {...opened, sourceUrl, sourceLabel: "Source: " + sourceUrl};
    const {root} = draw(oneRow({opened: changed}), new Set(["row:1"]));
    assert.deepEqual(walk(root).filter((node) => node.tagName === "a"), [], String(sourceUrl));
    assert.deepEqual(hrefs(root), []);
    assert.deepEqual(textOf(root, "source"), ["Source: " + sourceUrl]);
  }
});

test("E2 the error box replaces tiles and groups", () => {
  const {root} = draw(model({tabs: undefined, tabsError: true}));
  assert.deepEqual(root.children.map((node) => node.attributes.class), ["header", "error"]);
  assert.deepEqual(textOf(root, "error"), [words.s1.error]);
  assert.equal(allText(root), "AI Tab Detector" + words.s1.error);
});

test("E2 the loading state shows the dash tiles and the reading words", () => {
  const {root} = draw({state: "loading"});
  assert.deepEqual(textOf(root, "tile-number"), ["–", "–", "–"]);
  assert.deepEqual(textOf(root, "tile-label"), ["AI tabs", "no finding", "not checked yet"]);
  assert.deepEqual(textOf(root, "loading"), ["Reading your tabs…"]);
  assert.equal(byClass(root, "tile-ai").length, 0);
});

test("E2 with zero AI tabs the sentence takes the place of the groups", () => {
  const {root} = draw(model({tabs: [tab(1, "https://a.example/")], records: {}}));
  assert.deepEqual(root.children.map((node) => node.attributes.class),
    ["header", "tiles", "box box-ask", "zero"]);
  assert.deepEqual(textOf(root, "zero"), ["None of your open tabs matched an AI rule."]);
});

test("E2 the theme sets every CSS variable the stylesheet uses", () => {
  const doc = fakeDocument();
  applyTheme(doc, theme);
  const set = doc.documentElement.style.properties;
  const used = [...css.matchAll(/var\(\s*(--[\w-]+)/g)].map((match) => match[1]);
  assert.ok(used.length > 0);
  assert.deepEqual([...new Set(used)].filter((name) => !(name in set)), []);
  assert.equal(set["--colour-error"], "#B91C1C");
  assert.equal(set["--size-tileNumber"], "28px");
});

test("E2 the stylesheet has no colour literal and no size below 12 px", () => {
  // Every length comes from theme.js, so no unit is written in the stylesheet.
  assert.doesNotMatch(css, /\d(?:px|pt|r?em|%)/);
  const colours = [...css.matchAll(/(?:^|[\s;])(?:color|background|[\w-]*-color):\s*([^;]+);/g)];
  assert.ok(colours.length > 0);
  for (const [, value] of colours) {
    assert.match(value, /^(?:var\(--colour-\w+\)|none|inherit)$/);
  }
  const sizes = [...css.matchAll(/font-size:\s*([^;]+);/g)].map((match) => match[1]);
  assert.ok(sizes.length > 0);
  for (const value of sizes) {
    const [, name] = value.match(/^var\(--size-(\w+)\)$/);
    assert.ok(theme.sizes[name] >= 12, value);
  }
});

test("E4 the button is disabled while checking", () => {
  const check = {...DONE, state: "running", done: 37};
  const {root, sent} = draw(model({...mixedInput(), check}));
  const [button] = byClass(root, "check-all");
  assert.equal(button.textContent, "Checking 37 of 91…");
  assert.ok("disabled" in button.attributes);
  button.click();
  button.press("Enter");
  assert.deepEqual(sent, []);
});

test("E4 a click on the button sends one check-all message", () => {
  const {root, sent} = draw(model(mixedInput()));
  const buttons = byClass(root, "check-all");
  assert.deepEqual(buttons.map((node) => node.textContent), ["Check all tabs"]);
  buttons[0].click();
  assert.deepEqual(sent, ["check-all"]);
});

test("E4 the finished box has its lines and no button", () => {
  const {root} = draw(model({tabs: hundredTabs(), records: checkedRecords(), check: DONE}));
  const [box] = byClass(root, "box");
  assert.equal(box.attributes.class, "box box-finished");
  assert.deepEqual(textOf(box, "box-line"), ["✓ Check finished.", "9 tabs can't be checked."]);
  assert.equal(byClass(root, "check-all").length, 0);
});

test("E9 a folded line starts closed and opens on click and on Enter", () => {
  const {root} = draw(model(mixedInput()));
  const line = () => byClass(root, "folded-line")[0];
  assert.equal(line().attributes["aria-expanded"], "false");
  assert.equal(byClass(root, "folded-opened").length, 0);

  line().click();
  assert.equal(line().attributes["aria-expanded"], "true");
  assert.deepEqual(textOf(root, "folded-sentence"), words.s1.noFinding.sentences);
  assert.equal(byClass(root, "tab").length, 37);
  assert.equal(allText(byClass(root, "tab")[0]), "Tab 24site24.exampleno finding");
  line().click();
  assert.equal(byClass(root, "folded-opened").length, 0);

  line().focus();
  line().press("Enter");
  assert.equal(byClass(root, "folded-opened").length, 1);

  byClass(root, "folded-line")[1].click();
  assert.equal(byClass(root, "folded-opened").length, 2);
  assert.ok(textOf(root, "tab-text").includes(words.s1.cantCheck.asleep));
  assert.ok(textOf(root, "tab-text").includes(words.s1.cantCheck.restricted));
});

test("E2 every control can take keyboard focus", () => {
  const built = model(mixedInput());
  const {doc, root} = draw(built, everyKey(built));
  const controls = walk(root).filter((node) => "data-key" in node.attributes);
  // The button, 14 rows with a link each, and two folded lines.
  assert.equal(controls.length, 1 + 14 * 2 + 2);
  for (const node of controls) {
    assert.ok(canFocus(node), node.attributes["data-key"]);
    node.focus();
    assert.equal(doc.activeElement, node);
  }
  assert.equal(new Set(controls.map((node) => node.attributes["data-key"])).size, controls.length);
  const native = walk(root).filter((node) => ["a", "button"].includes(node.tagName));
  assert.deepEqual(native, controls);
  assert.match(css, /:focus-visible\s*\{[^}]*outline:\s*var\(--size-focusRing\) solid/);
  assert.doesNotMatch(css, /outline:\s*(?:none|0)/);
});

test("E2 the 100-tab model is drawn in under 100 ms", () => {
  const built = model(mixedInput());
  const open = everyKey(built);
  const start = performance.now();
  draw(built, open);
  assert.ok(performance.now() - start < 100);
});
