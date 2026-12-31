import assert from "node:assert/strict";
import {test} from "node:test";
import {buildExtensionsModel} from "../../extension/core/extensions.js";
import {buildHostIndex} from "../../extension/core/match.js";
import {buildTabsModel} from "../../extension/core/viewmodel.js";
import aiExtensions from "../../extension/data/ai-extensions.js";
import aiHosts from "../../extension/data/ai-hosts.js";
import permissions from "../../extension/data/permissions.js";
import sensitiveSites from "../../extension/data/sensitive-sites.js";
import theme from "../../extension/data/theme.js";
import words from "../../extension/data/words.js";
import {renderExtensions, renderTabs} from "../../extension/popup/render.js";
import {CLAUDE, extension, INSTALLED, NAME_MATCH, reachTabs, RUNTIME_MONITOR, SELF_ID}
  from "../fixtures/management.js";
import {allText, byClass, canFocus, fakeDocument, walk} from "../support/fake-dom.js";
import {read} from "../support/strip.js";
import {tab} from "../support/tabs.js";

const data = {aiExtensions, sensitiveSites, permissions};
const css = read("extension/popup/popup.css");
const REACH = "Chrome lets this extension read and change what is on the page on ";
const NOT_TOLD = "Chrome does not tell us which of your open tabs this extension can reach. "
  + "It may still read and change pages.";
// The five headings with no tab; a space parts each from its hosts, of which there are none.
const emptyLines = (text) => ["Banking", "Email", "Cloud consoles",
  "Code hosting and developer accounts", "Local development servers"]
  .map((name) => name + " · " + text + " ").join("");
// The whole sensitive box when no tab in reach is on our list, in both states.
const NONE_ON_OUR_LIST = "⚠ SENSITIVE TABS ON OUR LIST IT CAN REACH · 0"
  + "No tab on our list of sensitive sites is within its reach right now."
  + emptyLines("none on our list open now");
const NONE_KNOWN = "⚠ SENSITIVE TABS WE KNOW IT CAN REACH · none known"
  + emptyLines("none known; it may reach more");

const model = (input) => buildExtensionsModel(
  {extensions: INSTALLED, tabs: reachTabs(), selfId: SELF_ID, data, words, ...input});
const bankTabs = (names) =>
  names.map((name, index) => tab(index + 1, "https://" + name + ".chase.com/"));

// Draws a model and lets its controls open and close, as popup.js does.
function draw(drawn, doc = fakeDocument()) {
  const root = doc.getElementById("s2");
  const open = new Set();
  const paint = () => renderExtensions(doc, root, {...drawn, open}, {
    onToggle(key) {
      if (!open.delete(key)) {
        open.add(key);
      }
      paint();
    },
  });
  paint();
  return {doc, root};
}

const textOf = (node, name) => byClass(node, name).map((item) => item.textContent);
const classes = (node) => node.children.map((child) => child.attributes.class);
const controls = (root) => walk(root).filter((node) => "data-key" in node.attributes);

// The declarations of the one rule that has exactly this selector.
function rule(selector) {
  const found = css.split("}").map((part) => part.split("{"))
    .filter(([name]) => name.trim() === selector);
  assert.equal(found.length, 1, selector);
  return found[0][1];
}

test("E6 one block per extension with name, origin, main sentence, may-also lines, sensitive box "
  + "and footer in screen order", () => {
  const {root} = draw(model());
  assert.deepEqual(classes(root),
    ["section-header", "extension", "extension", "extensions-limit"]);
  assert.deepEqual(textOf(root, "section-header"), ["AI EXTENSIONS · 2"]);
  const [named, listed] = byClass(root, "extension");
  assert.deepEqual(classes(listed), ["extension-name", "extension-origin", "extension-main",
    "may-also", "sensitive", "extension-footer"]);
  assert.deepEqual(textOf(root, "extension-name"), ["Page Helper AI", "Claude"]);
  assert.deepEqual(textOf(root, "extension-origin"),
    ["Looks like an AI extension (name match)", "AI extension · on our sourced list"]);
  assert.equal(allText(byClass(listed, "extension-main")[0]),
    REACH + "20 of your 20 open tabs. Show all 20 ⌄");
  assert.equal(allText(byClass(named, "extension-main")[0]), REACH + "at least 2 of your 20 open "
    + "tabs. It may reach more: Chrome does not tell us every site. Show all 2 ⌄");
  assert.equal(allText(byClass(listed, "may-also")[0]), "It may also:"
    + "see the address and title of every open tab"
    + "control a tab the way developer tools can, including clicking and typing"
    + "see your browsing history");
  assert.deepEqual(textOf(root, "extension-footer"), [words.s2.footer, words.s2.footer]);
  // With no permission to name, the words "It may also:" would lead nowhere.
  assert.equal(byClass(named, "may-also").length, 0);
});

test("E6 the sensitive box has the warning glyph, its number and all five category lines", () => {
  const {root} = draw(model());
  const [named, listed] = byClass(root, "sensitive");
  const [header] = byClass(listed, "sensitive-header");
  assert.equal(allText(header), "⚠ SENSITIVE TABS ON OUR LIST IT CAN REACH · 4");
  assert.equal(header.children[0].attributes["aria-hidden"], "true");
  assert.deepEqual(byClass(listed, "sensitive-line").map(allText), [
    "Banking · 1 secure.chase.com",
    "Email · 1 mail.google.com",
    "Cloud consoles · 1 console.aws.amazon.com",
    "Code hosting and developer accounts · none on our list open now ",
    "Local development servers · 1 localhost:3000",
  ]);
  assert.equal(byClass(listed, "sensitive-none").length, 0);
  assert.equal(allText(named), NONE_KNOWN);
});

test("E6 on our list an unlisted site never gives a bare none", () => {
  // bitbucket.org hosts code too, but our list does not have it.
  const {root} = draw(model({extensions: [{...CLAUDE, hostPermissions: ["<all_urls>"]}],
    tabs: [tab(1, "https://bitbucket.org/a/b")]}));
  assert.equal(textOf(root, "count-sentence")[0].trim(), REACH + "1 of your 1 open tabs.");
  assert.equal(allText(byClass(root, "sensitive")[0]), NONE_ON_OUR_LIST);
  const forbidden = /none open now|no sensitive tab|it can reach any website/i;
  assert.match("It can reach any website you open.", forbidden);
  assert.doesNotMatch(allText(root), forbidden);
  // With no tab in reach, the sentence about websites is drawn too.
  const none = draw(model({extensions: [CLAUDE], tabs: [tab(1, "chrome://settings/")]})).root;
  assert.match(allText(none), /It can reach almost any website you open; Chrome closes a few/);
  assert.doesNotMatch(allText(none), forbidden);
});

test("E6 limits are drawn once, last, and never with a failed read", () => {
  const limit = "One that is not listed and whose name does not suggest AI would not appear here.";
  for (const input of [{}, {extensions: []}]) {
    const {root} = draw(model(input));
    assert.deepEqual(textOf(root, "extensions-limit"), [limit]);
    assert.equal(classes(root).at(-1), "extensions-limit");
    assert.equal(allText(root).split(limit).length, 2);
  }
  const failed = [{extensions: undefined}, {tabs: undefined}].map((input) => model(input));
  assert.deepEqual(failed.map((each) => each.sentence), [words.s2.error, words.s1.error]);
  for (const each of [{state: "loading"}, ...failed]) {
    assert.ok(!allText(draw(each).root).includes(limit));
  }
  assert.match(rule(".extensions-limit"), /margin-top: var\(--size-rowGap\)/);
  assert.match(rule(".extensions-limit"), /[^-]color: var\(--colour-secondary\)/);
});

test("E6 amber marks only the sensitive box and partly known reach", () => {
  const amber = css.split("}").map((part) => part.split("{"))
    .filter(([, body]) => body?.includes("--colour-sensitive")).map(([name]) => name.trim());
  assert.deepEqual(amber.sort(), [".partly", ".sensitive"]);
  for (const selector of amber) {
    assert.match(rule(selector), /background: var\(--colour-sensitiveBackground\)/);
    assert.match(rule(selector), /[^-]color: var\(--colour-sensitive\)/);
  }
  assert.equal(theme.glyphs.sensitive, "⚠");
  // A block with full reach has no amber box but the sensitive one.
  const {root} = draw(model({extensions: [CLAUDE]}));
  assert.equal(byClass(root, "partly").length, 0);
  assert.equal(byClass(root, "sensitive").length, 1);
});

test("E6 partly known amber box has the sign, the bar and the 16 px bold sentence", () => {
  const {root} = draw(model({extensions: [NAME_MATCH]}));
  const [box] = byClass(root, "partly");
  const [title] = byClass(box, "partly-title");
  assert.equal(allText(title), "⚠ REACH PARTLY KNOWN");
  assert.equal(title.children[0].textContent.trim(), "⚠");
  assert.equal(title.children[0].attributes["aria-hidden"], "true");
  assert.equal(byClass(box, "count-sentence").length, 1);
  assert.match(rule(".partly"), /border-left: var\(--size-colourBar\) solid/);
  assert.equal(theme.sizes.colourBar, 4);
  assert.match(rule(".count-sentence"), /font-size: var\(--size-countSentence\)/);
  assert.match(rule(".count-sentence"), /font-weight: 700/);
  assert.equal(theme.sizes.countSentence, 16);
});

test("E6 X11 a partly known block at 0 shows no digit 0 and no none-of-your words", () => {
  for (const hostPermissions of [[], undefined]) {
    const {root} = draw(model({extensions: [{...RUNTIME_MONITOR, hostPermissions}]}));
    const [block] = byClass(root, "extension");
    assert.deepEqual(classes(block),
      ["extension-name", "extension-origin", "partly", "sensitive", "extension-footer"]);
    assert.deepEqual(classes(byClass(block, "partly")[0]),
      ["partly-title", "extension-main", "partly-details"]);
    const drawn = allText(block);
    assert.ok(drawn.includes(NOT_TOLD));
    assert.ok(drawn.includes(NONE_KNOWN));
    assert.doesNotMatch(drawn, /0|none of your|on our list/i);
  }
});

test("E6 partly known above 0 draws the sentence, show all, then the Details sentence in that "
  + "order", () => {
  const {root} = draw(model({extensions: [NAME_MATCH]}));
  const box = () => byClass(root, "partly")[0];
  const sentence = "⚠ REACH PARTLY KNOWN" + REACH + "at least 2 of your 20 open tabs. "
    + "It may reach more: Chrome does not tell us every site. Show all 2 ⌄";
  const details = "To see its sites, open chrome://extensions, then Details on this extension.";
  assert.equal(allText(box()), sentence + details);
  byClass(box(), "show-all")[0].click();
  assert.deepEqual(classes(box()), ["partly-title", "extension-main", "reach", "partly-details"]);
  assert.equal(allText(box()), sentence + "docs.example.com · 2" + details);
});

test("E6 show all opens the host list and is absent at 0", () => {
  const {root} = draw(model({extensions: [CLAUDE]}));
  const control = () => byClass(root, "show-all")[0];
  assert.equal(control().attributes["aria-expanded"], "false");
  assert.equal(control().attributes["aria-label"], "Show all 20 ⌄ Claude");
  assert.equal(byClass(root, "reach-host").length, 0);

  control().focus();
  control().press("Enter");
  assert.equal(control().attributes["aria-expanded"], "true");
  const hosts = textOf(root, "reach-host");
  assert.equal(hosts.length, 18);
  assert.deepEqual(hosts.slice(0, 3),
    ["console.aws.amazon.com · 1", "docs.example.com · 3", "localhost:3000 · 1"]);
  control().click();
  assert.equal(byClass(root, "reach-host").length, 0);

  const none = draw(model({extensions: [{...CLAUDE, hostPermissions: []}]})).root;
  assert.equal(byClass(none, "show-all").length, 0);
  assert.equal(allText(byClass(none, "extension-main")[0]).trim(), NOT_TOLD);
});

test("E6 the more entry opens the remaining hosts", () => {
  const tabs = bankTabs(["a", "b", "c", "d", "e", "f", "g"]);
  const {root} = draw(model({extensions: [CLAUDE], tabs}));
  const line = () => allText(byClass(root, "sensitive-line")[0]);
  const closed = "Banking · 7 a.chase.com, b.chase.com, c.chase.com, d.chase.com +3 more";
  assert.equal(line(), closed);
  const more = () => byClass(root, "more-hosts")[0];
  assert.equal(more().attributes["aria-label"], "+3 more Banking · 7 Claude");
  more().click();
  assert.equal(more().attributes["aria-expanded"], "true");
  assert.equal(line(), closed + " e.chase.com, f.chase.com, g.chase.com");
  more().click();
  assert.equal(line(), closed);

  const four = draw(model({extensions: [CLAUDE], tabs: tabs.slice(0, 4)})).root;
  assert.equal(byClass(four, "more-hosts").length, 0);
});

test("E6 two extensions with one name open apart, and each control keeps the focus", () => {
  const twins = ["x", "y"].map((id) =>
    extension(id.repeat(32), "Same AI", {hostPermissions: ["<all_urls>"]}));
  const {doc, root} = draw(model(
    {extensions: twins, tabs: bankTabs(["a", "b", "c", "d", "e"])}));
  const keys = controls(root).map((node) => node.attributes["data-key"]);
  assert.equal(keys.length, 4);
  assert.equal(new Set(keys).size, 4);
  for (const key of keys) {
    const control = () => controls(root).find((node) => node.attributes["data-key"] === key);
    assert.ok(canFocus(control()), key);
    control().focus();
    control().press("Enter");
    assert.equal(doc.activeElement, control(), key);
    assert.deepEqual(controls(root).filter((node) => node.attributes["aria-expanded"] === "true")
      .map((node) => node.attributes["data-key"]), [key]);
    control().click();
  }
});

test("E6 an extension name with markup is shown as text", () => {
  const name = '<img src="x" onerror="run()"><script>run()</script> AI';
  const {root} = draw(model({extensions: [{...CLAUDE, name}]}));
  assert.deepEqual(textOf(root, "extension-name"), [name]);
  assert.deepEqual(walk(root).filter((node) => ["img", "script"].includes(node.tagName)), []);
});

test("E6 the error sentence is drawn in the red box and S1 is still drawn", () => {
  const doc = fakeDocument();
  const s1 = doc.getElementById("s1");
  const tabsModel = buildTabsModel({tabs: reachTabs(), records: {},
    data: {hostIndex: buildHostIndex(aiHosts.rules)}, words, now: 0});
  renderTabs(doc, s1, tabsModel, {});
  const before = allText(s1);
  const {root} = draw(model({extensions: undefined, extensionsError: true}), doc);
  assert.deepEqual(classes(root), ["error"]);
  assert.equal(allText(root), words.s2.error);
  assert.equal(root.children[0].attributes.role, "alert");
  assert.match(css, /\.error \{ border-color: var\(--colour-error\); color: var\(--colour-error\)/);
  assert.equal(allText(s1), before);
  // No tab of this window is asleep or restricted, so there is no fourth tile.
  assert.equal(byClass(s1, "tile").length, 3);
});

test("E6 the loading and empty states show their words", () => {
  const loading = draw({state: "loading"}).root;
  assert.deepEqual(classes(loading), ["loading"]);
  assert.equal(allText(loading), "Reading your extensions…");
  const empty = draw(model({extensions: []})).root;
  assert.deepEqual(classes(empty), ["section-header", "extensions-empty", "extensions-limit"]);
  assert.equal(allText(empty), "AI EXTENSIONS · 0" + words.s2.empty + words.s2.limit);
});

test("E6 the count sentence uses the 16 px bold size token", () => {
  const {root} = draw(model({extensions: [CLAUDE]}));
  assert.equal(textOf(root, "count-sentence")[0].trim(), REACH + "20 of your 20 open tabs.");
  assert.match(rule(".count-sentence"), /font-size: var\(--size-countSentence\)/);
  assert.match(rule(".count-sentence"), /font-weight: 700/);
  assert.equal(theme.sizes.countSentence, 16);
});

test("E10 a drawn popup has no element with a remote address except source links", () => {
  const extensions = INSTALLED.map((each) => ({...each, homepageUrl: "https://home.example/",
    icons: [{size: 16, url: "https://icons.example/x.png"}]}));
  const tabs = [...reachTabs(), ...bankTabs(["a", "b", "c", "d", "e"])];
  const {root} = draw(model({extensions, tabs}));
  for (const key of controls(root).map((node) => node.attributes["data-key"])) {
    controls(root).find((node) => node.attributes["data-key"] === key).click();
  }
  assert.ok(byClass(root, "reach-host").length > 18);
  for (const node of walk(root)) {
    assert.ok(!["a", "img", "iframe", "form", "link", "script", "object"].includes(node.tagName));
    assert.deepEqual(node.style.properties, {});
    for (const [name, value] of Object.entries(node.attributes)) {
      assert.ok(!["href", "src", "srcset", "action", "style"].includes(name), name);
      assert.ok(!value.includes("://"), name + ": " + value);
    }
  }
  assert.doesNotMatch(allText(root), /home\.example|icons\.example/);
});
