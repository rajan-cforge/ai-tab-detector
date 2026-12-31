import {fill} from "../core/text.js";
import {hostOf} from "../core/url.js";
import themeData from "../data/theme.js";
import words from "../data/words.js";

function el(doc, tag, className, text = "") {
  const node = doc.createElement(tag);
  node.setAttribute("class", className);
  node.textContent = text;
  return node;
}

function parent(doc, tag, className, children) {
  const node = el(doc, tag, className);
  node.append(...children);
  return node;
}

// The key finds the same control again after a redraw.
function button(doc, className, text, key, onClick) {
  const node = el(doc, "button", className, text);
  node.setAttribute("type", "button");
  node.setAttribute("data-key", key);
  node.addEventListener("click", onClick);
  return node;
}

// A button that opens and closes what `key` names. Several have the same words, so the
// spoken name adds what this one is about.
function opener(doc, className, text, about, key, {open, onToggle}) {
  const node = button(doc, className, text, key, () => onToggle(key));
  node.setAttribute("aria-expanded", String(open.has(key)));
  node.setAttribute("aria-label", text + " " + about);
  return node;
}

function errorBox(doc, sentence) {
  const box = el(doc, "p", "error", sentence);
  box.setAttribute("role", "alert");
  return box;
}

// A glyph repeats what the text beside it says, so a screen reader skips it.
function glyph(doc, text) {
  const node = el(doc, "span", "glyph", text);
  node.setAttribute("aria-hidden", "true");
  return node;
}

// The only code that sets an address (THREAT-MODEL.md TH-10).
function sourceLink(doc, label, url) {
  if (!String(url).startsWith("https://")) {
    return el(doc, "span", "source", label);
  }
  const link = el(doc, "a", "source", label);
  link.setAttribute("href", url);
  link.setAttribute("target", "_blank");
  link.setAttribute("rel", "noopener noreferrer");
  return link;
}

// Colours and sizes reach the stylesheet as variables; popup.css holds none of its own.
export function applyTheme(doc, theme) {
  const {style} = doc.documentElement;
  for (const [name, value] of Object.entries(theme.colours)) {
    style.setProperty("--colour-" + name, value);
  }
  for (const [name, value] of Object.entries(theme.sizes)) {
    style.setProperty("--size-" + name, value + "px");
  }
}

function drawHeader(doc, {title, tabsOpen}) {
  const count = tabsOpen === null ? [] : [el(doc, "span", "tabs-open", tabsOpen)];
  return parent(doc, "header", "header", [el(doc, "h1", "title", title), ...count]);
}

// Only an AI tile above 0 is filled; every other tile is a grey outline.
function drawTiles(doc, tiles) {
  return parent(doc, "div", "tiles", tiles.map((tile) =>
    parent(doc, "div", tile.filled ? "tile tile-ai" : "tile", [
      el(doc, "span", "tile-number", String(tile.count)),
      el(doc, "span", "tile-label", tile.label),
    ])));
}

function drawBox(doc, box, onCheckAll) {
  const children = box.lines.map((line) => el(doc, "p", "box-line", line));
  if (box.button) {
    const node = button(doc, "check-all", box.button.label, "check-all", onCheckAll);
    if (box.button.disabled) {
      node.setAttribute("disabled", "");
    }
    children.push(node);
  }
  return parent(doc, "div", "box box-" + box.kind, children);
}

function drawOpenedRow(doc, {opened}, key) {
  const link = sourceLink(doc, opened.sourceLabel, opened.sourceUrl);
  link.setAttribute("data-key", "source:" + key);
  return parent(doc, "div", "row-opened", [
    el(doc, "p", "row-sentence", opened.sentence),
    el(doc, "p", "row-key", opened.howKnownKey),
    parent(doc, "p", "row-source", [link]),
    ...opened.more.map((text) => el(doc, "p", "row-more", text)),
  ]);
}

function drawRow(doc, row, open, onToggle) {
  const key = "row:" + row.tabId;
  const control = opener(
    doc, "row-control", words.s1.sourceControl, row.title, key, {open, onToggle});
  return parent(doc, "li", "row", [
    parent(doc, "div", "tab-head", [
      el(doc, "span", "row-title", row.title),
      el(doc, "span", "tab-host", row.host),
    ]),
    el(doc, "p", "row-label", row.label),
    parent(doc, "p", "row-known", [el(doc, "span", "row-how", row.howKnown + " · "), control]),
    ...(open.has(key) ? [drawOpenedRow(doc, row, key)] : []),
  ]);
}

function drawGroup(doc, group, open, onToggle) {
  return parent(doc, "div", "group group-" + group.key, [
    parent(doc, "h2", "group-header", [
      glyph(doc, group.glyph + " "),
      el(doc, "span", "group-name", group.header),
    ]),
    parent(doc, "ul", "rows", group.rows.map((row) => drawRow(doc, row, open, onToggle))),
  ]);
}

function drawOpenedFold(doc, entry) {
  return parent(doc, "div", "folded-opened", [
    ...entry.sentences.map((text) => el(doc, "p", "folded-sentence", text)),
    parent(doc, "ul", "rows", entry.tabs.map((tab) => parent(doc, "li", "tab", [
      parent(doc, "div", "tab-head", [
        el(doc, "span", "tab-title", tab.title),
        el(doc, "span", "tab-host", tab.host),
      ]),
      el(doc, "p", "tab-text", tab.text),
    ]))),
  ]);
}

// A line that starts closed; `drawOpened` draws what is under it.
function drawFolded(doc, text, key, {open, onToggle}, drawOpened) {
  const isOpen = open.has(key);
  const line = button(doc, "folded-line", "", key, () => onToggle(key));
  line.setAttribute("aria-expanded", String(isOpen));
  line.append(glyph(doc, isOpen ? "▾ " : "▸ "), el(doc, "span", "folded-text", text));
  return parent(doc, "div", "folded", [line, ...(isOpen ? [drawOpened()] : [])]);
}

function drawLoading(doc) {
  const {s1, loading} = words;
  const tiles = ["ai", "noFinding", "notChecked"]
    .map((key) => ({count: loading.count, label: s1.tiles[key], filled: false}));
  return [
    drawHeader(doc, {title: s1.title, tabsOpen: null}),
    drawTiles(doc, tiles),
    el(doc, "p", "loading", loading.tabs),
  ];
}

function drawError(doc, model) {
  return [drawHeader(doc, model.header), errorBox(doc, model.errorSentence)];
}

function drawTabs(doc, model, {onCheckAll, onToggle}) {
  const {open = new Set()} = model;
  return [
    drawHeader(doc, model.header),
    drawTiles(doc, model.tiles),
    ...(model.box ? [drawBox(doc, model.box, onCheckAll)] : []),
    ...(model.zeroSentence ? [el(doc, "p", "zero", model.zeroSentence)] : []),
    ...model.groups.map((group) => drawGroup(doc, group, open, onToggle)),
    ...model.folded.map((entry) => drawFolded(doc, entry.line, "folded:" + entry.key,
      {open, onToggle}, () => drawOpenedFold(doc, entry))),
  ];
}

function drawMayAlso(doc, sentences) {
  return parent(doc, "div", "may-also", [
    el(doc, "p", "may-also-header", words.s2.mayAlso),
    parent(doc, "ul", "permissions", sentences.map((text) => el(doc, "li", "permission", text))),
  ]);
}

// One category: its first hosts, then a control that opens the rest.
function drawSensitiveLine(doc, line, name, key, folds) {
  const children = [
    el(doc, "span", "sensitive-label", line.label + " "),
    el(doc, "span", "sensitive-hosts", line.hosts.join(", ")),
  ];
  if (line.more.length > 0) {
    const text = fill(words.s2.sensitive.more, {n: line.more.length});
    children.push(el(doc, "span", "space", " "),
      opener(doc, "more-hosts", text, line.label + " " + name, key, folds));
    if (folds.open.has(key)) {
      children.push(el(doc, "span", "sensitive-rest", " " + line.more.join(", ")));
    }
  }
  return parent(doc, "li", "sensitive-line", children);
}

function drawSensitive(doc, {header, noneSentence, lines}, name, key, folds) {
  return parent(doc, "div", "sensitive", [
    parent(doc, "h4", "sensitive-header", [
      glyph(doc, themeData.glyphs.sensitive + " "),
      el(doc, "span", "sensitive-count", header),
    ]),
    ...(noneSentence ? [el(doc, "p", "sensitive-none", noneSentence)] : []),
    parent(doc, "ul", "sensitive-lines", lines.map((line, index) =>
      drawSensitiveLine(doc, line, name, "more:" + index + ":" + key, folds))),
  ]);
}

// The count sentence, and the control that opens the hosts it counted.
function drawReach(doc, {name, main, showAll}, key, folds) {
  const sentence = [el(doc, "span", "count-sentence", main + " ")];
  if (showAll) {
    sentence.push(opener(doc, "show-all", showAll.label, name, key, folds));
  }
  const hosts = showAll && folds.open.has(key) ? showAll.hosts : [];
  return [
    parent(doc, "p", "extension-main", sentence),
    ...(hosts.length > 0 ? [parent(doc, "ul", "reach", hosts.map(({host, count}) =>
      el(doc, "li", "reach-host", host + " · " + count)))] : []),
  ];
}

// The amber box around a reach that Chrome tells us only in part.
function drawPartly(doc, {title, details}, reach) {
  return parent(doc, "div", "partly", [
    parent(doc, "h4", "partly-title", [
      glyph(doc, themeData.glyphs.sensitive + " "),
      el(doc, "span", "partly-name", title),
    ]),
    ...reach,
    el(doc, "p", "partly-details", details),
  ]);
}

function drawExtension(doc, block, key, folds) {
  const {name, mayAlso} = block;
  const reach = drawReach(doc, block, "all:" + key, folds);
  return parent(doc, "div", "extension", [
    el(doc, "h3", "extension-name", name),
    el(doc, "p", "extension-origin", block.origin),
    ...(block.state === "partly" ? [drawPartly(doc, block, reach)] : reach),
    ...(mayAlso.length > 0 ? [drawMayAlso(doc, mayAlso)] : []),
    drawSensitive(doc, block.sensitive, name, key, folds),
    el(doc, "p", "extension-footer", block.footer),
  ]);
}

function drawExtensions(doc, model, {onToggle}) {
  const {state, header, sentence, blocks, limit, open = new Set()} = model;
  if (state === "loading") {
    return [el(doc, "p", "loading", words.loading.extensions)];
  }
  if (state === "error") {
    return [errorBox(doc, sentence)];
  }
  // The order follows the open tabs, so a block is known by its name, not its place;
  // a number tells two extensions with one name apart.
  const keyOf = ({name}, index) =>
    blocks.slice(0, index).filter((each) => each.name === name).length + ":" + name;
  return [
    el(doc, "h2", "section-header", header),
    ...(state === "empty" ? [el(doc, "p", "extensions-empty", sentence)] : []),
    ...blocks.map((block, index) =>
      drawExtension(doc, block, keyOf(block, index), {open, onToggle})),
    ...(limit ? [el(doc, "p", "extensions-limit", limit)] : []),
  ];
}

// The host in a link's words tells two sources of one feature apart.
function drawFeature(doc, {name, urls}) {
  return parent(doc, "li", "feature", urls.map((url) => {
    const link = sourceLink(doc, name + " · " + hostOf(new URL(url)), url);
    link.setAttribute("data-key", "feature:" + name + ":" + url);
    return link;
  }));
}

function drawBrowserRow(doc, {header, text, sources}, folds) {
  const key = "browser-sources";
  const control = opener(doc, "browser-sources", words.s3.sourcesControl, header, key, folds);
  return parent(doc, "div", "browser", [
    parent(doc, "h2", "section-header browser-header", [
      glyph(doc, themeData.glyphs.quiet + " "),
      el(doc, "span", "browser-name", header),
    ]),
    parent(doc, "p", "browser-text", [el(doc, "span", "browser-sentences", text + " "), control]),
    ...(folds.open.has(key)
      ? [parent(doc, "ul", "features", sources.map((each) => drawFeature(doc, each)))] : []),
  ]);
}

function drawOpenedAbout(doc, {howKnown, noFinding, permissions, lastLine}) {
  const {howKnownHeader, noFindingHeader, permissionsHeader} = words.s4;
  const header = (text) => el(doc, "h2", "section-header", text);
  return parent(doc, "div", "about-opened", [
    header(howKnownHeader),
    parent(doc, "ul", "about-lines", howKnown.map(({name, key}) =>
      el(doc, "li", "how-known", name + ": " + key))),
    header(noFindingHeader),
    ...noFinding.map((text) => el(doc, "p", "about-sentence", text)),
    header(permissionsHeader),
    parent(doc, "ul", "about-lines", permissions.map(({sentence}) =>
      el(doc, "li", "asked", sentence))),
    el(doc, "p", "last-line", lastLine),
  ]);
}

// Everything in a section is drawn anew, so the control that had the keyboard focus
// gets it back.
function redraw(doc, root, nodes) {
  const focused = doc.activeElement?.getAttribute("data-key");
  root.replaceChildren(...nodes);
  if (focused) {
    [...root.querySelectorAll("[data-key]")]
      .find((node) => node.getAttribute("data-key") === focused)
      ?.focus({preventScroll: true});
  }
}

// Screen S1. `model` is buildTabsModel's answer, or {state: "loading"} before there is
// one; its `open` set holds the keys of the opened rows and lines.
export function renderTabs(doc, root, model, handlers) {
  const draw = {loading: drawLoading, error: drawError, ok: drawTabs}[model.state];
  redraw(doc, root, draw(doc, model, handlers));
}

// Screen S2. `model` is buildExtensionsModel's answer, with "loading" and `open` as in S1.
export function renderExtensions(doc, root, model, handlers) {
  redraw(doc, root, drawExtensions(doc, model, handlers));
}

// Screens S3 and S4. `model` is buildAboutModel's answer with `open` as in S1; `root`
// holds the two sections, {s3, s4}.
export function renderAbout(doc, root, {browserRow, about, open}, {onToggle}) {
  const folds = {open, onToggle};
  redraw(doc, root.s3, [drawBrowserRow(doc, browserRow, folds)]);
  redraw(doc, root.s4,
    [drawFolded(doc, about.line, "about", folds, () => drawOpenedAbout(doc, about))]);
}
