import assert from "node:assert/strict";
import {test} from "node:test";
import theme from "../../extension/data/theme.js";
import {contrast} from "../support/contrast.js";

const AA = 4.5;
const WHITE = "#FFFFFF";
const GROUPS = ["app", "enabled", "chatbot"];

const tooLow = (pairs) =>
  pairs.filter((pair) => !(contrast(pair.fg, pair.bg) >= AA)).map((pair) => pair.name);
const pairOf = (name) => theme.pairs.find((pair) => pair.name === name);

test("E2 the contrast formula gives the known WCAG values", () => {
  assert.equal(contrast("#000000", WHITE).toFixed(2), "21.00");
  assert.equal(contrast(WHITE, "#777777").toFixed(2), "4.48");
  assert.equal(contrast("#767676", WHITE).toFixed(2), "4.54");
  assert.equal(contrast(WHITE, WHITE), 1);
  assert.throws(() => contrast("#FFF", WHITE), /not a #RRGGBB colour/);
  assert.throws(() => contrast(undefined, WHITE), /not a #RRGGBB colour/);
});

test("E2 every colour pair reaches 4.5:1", () => {
  assert.deepEqual(tooLow([{name: "pale", fg: "#777777", bg: WHITE}]), ["pale"]);

  const used = new Set();
  for (const pair of theme.pairs) {
    assert.ok(["S1", "S2"].includes(pair.screen), pair.name);
    for (const colour of [pair.fg, pair.bg]) {
      assert.ok(Object.values(theme.colours).includes(colour), pair.name + " " + colour);
      used.add(colour);
    }
  }
  assert.equal(new Set(theme.pairs.map((pair) => pair.name)).size, theme.pairs.length);
  assert.deepEqual(Object.values(theme.colours).filter((colour) => !used.has(colour)), []);
  assert.deepEqual(tooLow(theme.pairs), []);
});

test("E8 the badge text reaches 4.5:1 on violet and on grey", () => {
  assert.equal(theme.badge.ai, theme.colours.app);
  assert.equal(theme.badge.zero, theme.colours.quiet);
  for (const bg of [theme.badge.ai, theme.badge.zero]) {
    assert.ok(contrast(theme.badge.text, bg) >= AA, bg);
  }
});

test("E2 the colours and sizes are those of the visual system", () => {
  assert.deepEqual(theme.colours, {
    background: "#FFFFFF",
    text: "#111827",
    secondary: "#4B5563",
    app: "#5B21B6",
    enabled: "#1D4ED8",
    chatbot: "#0F766E",
    sensitive: "#92400E",
    sensitiveBackground: "#FEF3C7",
    error: "#B91C1C",
    action: "#111827",
    onFilled: "#FFFFFF",
    disabled: "#4B5563",
    disabledBackground: "#F3F4F6",
    quiet: "#4B5563",
    quietBackground: "#F3F4F6",
  });
  assert.deepEqual(theme.sizes, {
    tileNumber: 28,
    countSentence: 16,
    rowTitle: 14,
    button: 14,
    body: 13,
    groupHeader: 12,
    smallest: 12,
    grid: 4,
    padding: 12,
    rowGap: 8,
    sectionGap: 16,
    colourBar: 4,
    focusRing: 2,
    popupWidth: 420,
    popupMaxHeight: 600,
  });
});

test("E2 the three AI groups each have their own colour and glyph", () => {
  assert.deepEqual(GROUPS.map((group) => theme.glyphs[group]), ["◆", "●", "▲"]);
  assert.equal(new Set(GROUPS.map((group) => theme.colours[group])).size, 3);
  const others = [theme.colours.sensitive, theme.colours.error, theme.colours.quiet];
  for (const group of GROUPS) {
    assert.ok(!others.includes(theme.colours[group]), group);
    assert.equal(pairOf(group + "Header").fg, theme.colours[group]);
  }
  assert.equal(new Set(Object.values(theme.glyphs)).size, 5);
});

test("E2 the AI tile and the button box are the only filled blocks in S1", () => {
  // A filled block is one whose own colour stands out from the white page.
  const filled = theme.pairs
    .filter((pair) => pair.screen === "S1" && contrast(pair.bg, theme.colours.background) >= 3)
    .map((pair) => pair.name);
  assert.deepEqual(filled, ["aiTile", "buttonBox"]);
  assert.deepEqual(theme.filled, {S1: filled});
  assert.equal(pairOf("aiTile").bg, "#5B21B6");
  assert.equal(pairOf("buttonBox").bg, "#111827");
});

test("E6 the sensitive box pair reaches 4.5:1", () => {
  const box = pairOf("sensitiveBox");
  assert.deepEqual(box, {name: "sensitiveBox", fg: "#92400E", bg: "#FEF3C7", screen: "S2"});
  assert.ok(contrast(box.fg, box.bg) >= AA);
  assert.equal(theme.glyphs.sensitive, "⚠");
});

test("E6 the partly known box pair reaches 4.5:1", () => {
  const box = pairOf("partlyKnownBox");
  assert.deepEqual(box, {name: "partlyKnownBox", fg: "#92400E", bg: "#FEF3C7", screen: "S2"});
  assert.ok(contrast(box.fg, box.bg) >= AA);
});

// popup/render.js still reads `color`; it must not drift from `colours`.
test("E1 the first popup's colours equal the visual system", () => {
  const {colours} = theme;
  assert.deepEqual(theme.color, {
    "background": colours.background,
    "text": colours.text,
    "secondary": colours.secondary,
    "ai": colours.app,
    "on-ai": colours.onFilled,
    "quiet": colours.quiet,
  });
});
