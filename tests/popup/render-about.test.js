import assert from "node:assert/strict";
import {test} from "node:test";
import {buildAboutModel} from "../../extension/core/about.js";
import chromeAi from "../../extension/data/chrome-ai.js";
import permissions from "../../extension/data/permissions.js";
import theme from "../../extension/data/theme.js";
import words from "../../extension/data/words.js";
import {renderAbout} from "../../extension/popup/render.js";
import {contrast} from "../support/contrast.js";
import {allText, byClass, canFocus, fakeDocument, walk} from "../support/fake-dom.js";
import {read} from "../support/strip.js";

const manifest = JSON.parse(read("extension/manifest.json"));
const manifestPermissions = [...manifest.permissions, ...manifest.host_permissions];
const css = read("extension/popup/popup.css");
const model = (changed = chromeAi) =>
  buildAboutModel({data: {chromeAi: changed, permissions}, words, manifestPermissions});

// Draws a model and lets its controls open and close, as popup.js does.
function draw(drawn = model()) {
  const doc = fakeDocument();
  const root = {s3: doc.getElementById("s3"), s4: doc.getElementById("s4")};
  const open = new Set();
  const paint = () => renderAbout(doc, root, {...drawn, open}, {
    onToggle(key) {
      if (!open.delete(key)) {
        open.add(key);
      }
      paint();
    },
  });
  paint();
  return {doc, ...root};
}

const textOf = (node, name) => byClass(node, name).map((item) => item.textContent);
const links = (node) => walk(node).filter((item) => "href" in item.attributes);

// The declarations of the one rule that has exactly this selector.
function rule(selector) {
  const found = css.split("}").map((part) => part.split("{"))
    .filter(([name]) => name.trim() === selector);
  assert.equal(found.length, 1, selector);
  return found[0][1];
}

test("E7 the built-in AI row sits below the extensions section and shows the feature names and "
  + "the not-checked words", () => {
  const html = read("extension/popup/popup.html");
  assert.deepEqual([...html.matchAll(/<section id="(\w+)"/g)].map((match) => match[1]),
    ["s1", "s2", "s3", "s4"]);
  const {s3} = draw();
  const names = chromeAi.features.map((feature) => feature.name).join(", ");
  assert.equal(allText(s3), "■ BUILT INTO CHROME ITSELF"
    + "Chrome has its own AI features, apart from any tab: " + names + ". "
    + "On or off in this profile: not checked. "
    + "Chrome gives extensions no way we found to see this. Sources ⌄");
  assert.equal(byClass(s3, "glyph")[0].attributes["aria-hidden"], "true");
});

test("E7 the built-in AI row is in the quiet grey style, with readable contrast", () => {
  const {s3} = draw();
  assert.equal(byClass(s3, "browser").length, 1);
  assert.match(rule(".browser"), /background: var\(--colour-quietBackground\)/);
  assert.match(rule(".browser-header"), /color: var\(--colour-quiet\)/);
  const {quiet, quietBackground, text} = theme.colours;
  for (const colour of [quiet, text]) {
    assert.ok(contrast(colour, quietBackground) >= 4.5, colour);
  }
});

test("E7 sources opens one link per feature source", () => {
  const {doc, s3} = draw();
  const control = () => byClass(s3, "browser-sources")[0];
  assert.equal(control().textContent, "Sources ⌄");
  assert.equal(control().attributes["aria-expanded"], "false");
  assert.equal(links(s3).length, 0);

  control().focus();
  control().press("Enter");
  assert.equal(control().attributes["aria-expanded"], "true");
  assert.equal(doc.activeElement, control());
  assert.deepEqual(links(s3).map((link) => link.attributes.href),
    chromeAi.features.flatMap((feature) => feature.sources));
  assert.equal(byClass(s3, "feature").length, chromeAi.features.length);
  // A feature with two sources has two links that read apart.
  assert.deepEqual(textOf(byClass(s3, "feature")[2], "source"),
    ["AI Mode · www.google.com", "AI Mode · support.google.com"]);
  for (const link of links(s3)) {
    assert.equal(link.attributes.target, "_blank");
    assert.equal(link.attributes.rel, "noopener noreferrer");
    assert.ok(canFocus(link));
  }
  const keys = links(s3).map((link) => link.attributes["data-key"]);
  assert.equal(new Set(keys).size, keys.length);

  control().click();
  assert.equal(links(s3).length, 0);
});

test("E7 a source that is not https is shown as text, not as a link", () => {
  const features = [{id: "F7x", name: "Odd", sources: ["http://a.example/x"]}];
  const {s3} = draw(model({...chromeAi, features}));
  byClass(s3, "browser-sources")[0].click();
  assert.deepEqual(links(s3), []);
  assert.deepEqual(textOf(s3, "source"), ["Odd · a.example"]);
});

test("E7 about is folded by default and the list date stays visible", () => {
  const {s3, s4} = draw();
  const line = () => byClass(s4, "folded-line")[0];
  const text = "About these answers · Lists dated " + chromeAi.date;
  assert.equal(allText(s4), "▸ " + text);
  assert.equal(line().attributes["aria-expanded"], "false");
  line().click();
  assert.equal(line().attributes["aria-expanded"], "true");
  assert.equal(allText(line()), "▾ " + text);
  // Opening one section leaves the other as it was.
  assert.equal(links(s3).length, 0);
  line().click();
  assert.equal(allText(s4), "▸ " + text);
});

test("E7 opened, about shows the three ways of knowing, the no-finding meaning, five permission "
  + "sentences and the last line", () => {
  const {doc, s4} = draw();
  const line = () => byClass(s4, "folded-line")[0];
  line().focus();
  line().press("Enter");
  assert.equal(doc.activeElement, line());
  const [opened] = byClass(s4, "about-opened");
  assert.deepEqual(walk(opened).map((node) => node.textContent).filter(Boolean), [
    "HOW EACH ANSWER IS KNOWN",
    "Known from a sourced list: the tab's address is on our list of AI sites.",
    "Seen in this tab's traffic: the tab contacted a listed AI or chat vendor.",
    "Sourced marker seen in the page: a marker is a name or tag that a known vendor's code leaves "
      + "in a page; we found one and keep only the rule's name.",
    'WHAT "NO FINDING" MEANS',
    ...words.s1.noFinding.sentences,
    "WHAT THIS EXTENSION ASKED CHROME FOR",
    ...["webRequest", "scripting", "management", "storage", "<all_urls>"]
      .map((name) => permissions.own[name]),
    "Nothing leaves your browser: this extension makes no network calls of its own.",
  ]);
});

test("E11 the date drawn equals the data date", () => {
  assert.match(allText(draw().s4), new RegExp("Lists dated " + chromeAi.date + "$"));
  const {s4} = draw(model({...chromeAi, date: "2027-01-31"}));
  assert.match(allText(s4), /Lists dated 2027-01-31$/);
});
