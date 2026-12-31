import chatbotVendors from "../data/chatbot-vendors.js";
import theme from "../data/theme.js";
import {isStale} from "./checkable.js";
import {matchHost} from "./match.js";
import {summarise} from "./summary.js";
import {compare, fill} from "./text.js";
import {tabHost} from "./url.js";

const GROUPS = ["app", "enabled", "chatbot"];
const VENDORS = new Map(chatbotVendors.vendors.map((vendor) => [vendor.id, vendor]));

// By host, then title; the tab id settles a tie, so the order of the input never matters.
function compareTabs(a, b) {
  return compare(a.host, b.host) || compare(a.title, b.title) || a.tabId - b.tabId;
}

function describeTab(tab) {
  const where = tabHost(tab);
  const host = where === null ? "" : where.host;
  return {tabId: tab.id, title: tab.title || host, host};
}

// What a finding says and the source behind it. A site keeps its own source when a
// page marker confirms it: only how it is known changes (E3).
function describeFinding(finding, where, data, s1) {
  const vendor = VENDORS.get(finding.subject);
  if (vendor) {
    const label = fill(vendor.proves === "agent" ? s1.agentLabel : s1.widgetLabel, vendor);
    const {source} = vendor.rules.find((rule) => rule.id === finding.rule);
    return {label, sentence: label, source};
  }
  const rule = matchHost(data.hostIndex, where);
  const template = rule.group === "app" ? s1.appLabel : s1.enabledLabel;
  const label = rule.label || fill(template, {product: rule.display, aiNamed: rule.aiNamed});
  return {label, sentence: rule.opened || label, source: rule.source};
}

function buildRow(tab, answer, data, words) {
  const where = tabHost(tab);
  const {label, sentence, source} = describeFinding(answer.primary, where, data, words.s1);
  const known = words.howKnown[answer.primary.how];
  const others = answer.findings.filter((finding) => finding !== answer.primary);
  return {
    ...describeTab(tab),
    label,
    howKnown: known.name,
    opened: {
      sentence,
      howKnownKey: known.name + ": " + known.key,
      sourceLabel: fill(words.s1.sourceLine, {link: source}),
      sourceUrl: source,
      more: others.map((finding) =>
        describeFinding(finding, where, data, words.s1).label
          + " · " + words.howKnown[finding.how].name),
    },
  };
}

function buildGroups(tabs, summary, data, words) {
  return GROUPS.map((key) => {
    const rows = tabs
      .filter((tab) => summary.byTab[tab.id].group === key)
      .map((tab) => buildRow(tab, summary.byTab[tab.id], data, words))
      .sort(compareTabs);
    const header = fill(words.s1.groups[key], {n: rows.length});
    return {key, glyph: theme.glyphs[key], header, rows};
  }).filter((group) => group.rows.length > 0);
}

function buildTiles(summary, cantCheck, labels) {
  const tile = (key, count, filled = false) => ({key, count, label: labels[key], filled});
  const tiles = [
    tile("ai", summary.ai, summary.ai > 0),
    tile("noFinding", summary.noFinding),
    tile("notChecked", summary.notChecked),
  ];
  return cantCheck > 0 ? [...tiles, tile("cantCheck", cantCheck)] : tiles;
}

// How many of the tabs still not checked the ended run failed on. A stale run never
// reached the rest, so all of them count. A failure can be missing from its tab's
// record when the store refused the write; the run's own number then stands in.
function failedCount(summary, check, stale) {
  if (stale) {
    return summary.notChecked;
  }
  return summary.failed || Math.min(check.failed, summary.notChecked);
}

function buildBox(summary, cantCheck, check, now, box) {
  const stale = isStale(check, now);
  const left = summary.notChecked;
  const ask = left > 0 ? [fill(box.ask, {n: left})] : [];
  const button = {label: box.button, disabled: false};
  if (check.state === "running" && !stale) {
    const label = fill(box.running, {i: check.done, n: check.total});
    return {kind: "running", lines: ask, button: {label, disabled: true}};
  }
  const ended = check.state === "done" || stale;
  if (left === 0) {
    const also = cantCheck > 0 ? [fill(box.cantCheck, {n: cantCheck})] : [];
    return ended ? {kind: "finished", lines: [box.finished, ...also], button: null} : null;
  }
  const failed = ended ? failedCount(summary, check, stale) : 0;
  return failed > 0
    ? {kind: "failed", lines: [fill(box.failed, {n: failed})], button}
    : {kind: "ask", lines: ask, button};
}

function buildFolded(tabs, summary, s1) {
  const {asleep, restricted} = summary.cantCheck;
  const tabsIn = (bucket, textOf) => tabs
    .filter((tab) => summary.byTab[tab.id].bucket === bucket)
    .map((tab) => ({...describeTab(tab), text: textOf(summary.byTab[tab.id])}))
    .sort(compareTabs);
  const parts = [[s1.cantCheck.asleepPart, asleep], [s1.cantCheck.restrictedPart, restricted]]
    .filter(([, n]) => n > 0)
    .map(([template, n]) => fill(template, {n}));
  return [
    {
      key: "noFinding",
      line: fill(s1.noFinding.line, {n: summary.noFinding}),
      sentences: s1.noFinding.sentences,
      tabs: tabsIn("noFinding", () => s1.tiles.noFinding),
    },
    {
      key: "cantCheck",
      line: fill(s1.cantCheck.line, {n: asleep + restricted}) + ": " + parts.join(", "),
      sentences: [],
      tabs: tabsIn("cantCheck", (answer) => s1.cantCheck[answer.reason]),
    },
  ].filter((entry) => entry.tabs.length > 0);
}

// Screen S1 as plain data. `records` and `check` are session storage as read, or
// undefined when that read failed: the list answers need neither. `now` is in
// milliseconds. Without a tab list there is no count to show, only the error.
export function buildTabsModel({tabs, tabsError, records = {}, check, data, words, now}) {
  const {s1} = words;
  if (tabsError || !tabs) {
    return {
      state: "error",
      header: {title: s1.title, tabsOpen: null},
      tiles: [],
      box: null,
      groups: [],
      folded: [],
      errorSentence: s1.error,
    };
  }
  const summary = summarise(tabs, records, data);
  const cantCheck = summary.cantCheck.asleep + summary.cantCheck.restricted;
  return {
    state: "ok",
    header: {title: s1.title, tabsOpen: fill(s1.tabsOpen, {n: summary.total})},
    tiles: buildTiles(summary, cantCheck, s1.tiles),
    box: buildBox(summary, cantCheck, check || {state: "idle"}, now, s1.box),
    ...(summary.ai === 0 ? {zeroSentence: s1.zeroAiTabs} : {}),
    groups: buildGroups(tabs, summary, data, words),
    folded: buildFolded(tabs, summary, s1),
  };
}
