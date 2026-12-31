import restrictedPages from "../data/restricted-pages.js";
import {checkability} from "./checkable.js";
import {matchPattern} from "./match.js";
import {compare, fill} from "./text.js";
import {hostOf, isWeb, parseAddress, tabHost} from "./url.js";

const HOSTS_PER_LINE = 4;
const EVERY_SITE = {scheme: "*", host: "*", below: true, port: "*"};
// The port of an address that names none.
const DEFAULT_PORT = {http: "80", https: "443"};
// The schemes of the tabs whose reach we can judge: web pages, and pages that are closed
// to every extension.
const JUDGED_SCHEMES = new Set([...Object.keys(DEFAULT_PORT),
  ...restrictedPages.schemes.filter((row) => row.closed).map((row) => row.scheme)]);
// The Chrome pages another extension may put its own page in place of. ASSUMPTION: the tab
// can keep its chrome: address then, so the address does not tell whose page is open.
// https://developer.chrome.com/docs/extensions/develop/ui/override-chrome-pages
const REPLACEABLE_CHROME_HOSTS = new Set(["newtab", "bookmarks", "history"]);

// Scheme, "*." or nothing, host, port or nothing, path.
const PATTERN =
  /^(\*|https?):\/\/(?:(\*)|(\*\.)?([^*/:@?#\s\\[\]]+|\[[\da-f:.]+\]))(?::(\d+|\*))?\//i;

// A Chrome match pattern as {scheme, host, below, port}, or null when it can reach no web
// page. The path is left out: Chrome ignores it in a host permission.
function parsePattern(pattern) {
  if (pattern === "<all_urls>") {
    return EVERY_SITE;
  }
  const [, scheme, any, below, name, port = "*"] = PATTERN.exec(pattern) || [];
  if (any) {
    return {...EVERY_SITE, scheme, port};
  }
  const address = name === undefined ? null : parseAddress("https://" + name + "/");
  return address && {scheme, host: hostOf(address), below: below !== undefined, port};
}

// `where` is the output of tabHost for an http or https address.
function reaches({scheme, host, below, port}, where) {
  const entry = {pattern: host, match: below ? "suffix" : "exact"};
  return (scheme === "*" || scheme === where.scheme)
    && (port === "*" || port === (where.port || DEFAULT_PORT[where.scheme]))
    && (host === "*" || matchPattern(entry, where.host));
}

function coversEverySite(patterns) {
  const schemes = patterns.filter(({host, port}) => host === "*" && port === "*")
    .map((each) => each.scheme);
  return schemes.includes("*") || Object.keys(DEFAULT_PORT).every((each) => schemes.includes(each));
}

// Whether we can judge the reach into a tab: by its scheme, or because it shows a page of
// our own, known by its address or, where Chrome hides that, by the id of the tab this
// popup is in. Any other tab leaves the count in doubt (ADR 0005).
function canJudge({id, url}, selfId, ownTabId) {
  if (Number.isInteger(ownTabId) && id === ownTabId) {
    return true;
  }
  const where = tabHost({url});
  if (where === null || (where.scheme === "chrome" && REPLACEABLE_CHROME_HOSTS.has(where.host))) {
    return false;
  }
  return JUDGED_SCHEMES.has(where.scheme)
    || (where.scheme === "chrome-extension" && where.host === selfId);
}

export function matchPatternToUrl(pattern, url) {
  const parsed = parsePattern(pattern);
  const where = tabHost({url});
  return parsed !== null && isWeb(where) && reaches(parsed, where);
}

// "listed" by store id, "name" by a whole word of its name or description, or null.
export function isAiExtension(info, data) {
  const {extensions, nameMatch} = data.aiExtensions;
  if (extensions.some((row) => row.id === info.id)) {
    return "listed";
  }
  const keywords = [...nameMatch.strong, ...nameMatch.medium, ...nameMatch.generic].join("|");
  const word = new RegExp("(?<![\\p{L}\\p{N}_])(?:" + keywords + ")(?![\\p{L}\\p{N}_])", "iu");
  return [info.name, info.description].some((text) => word.test(text || "")) ? "name" : null;
}

// The tabs an extension can be allowed to read, each with the host as shown and its
// sensitive category, if any. Only a local development server is shown with its port.
// A tab on its way to a site does not show that site yet, so its pending address is left out.
function readableTabs(tabs, categories) {
  return tabs
    .map((tab) => ({...tab, pendingUrl: undefined}))
    .filter((tab) => checkability(tab, restrictedPages) !== "restricted")
    .map((tab) => {
      const where = tabHost(tab);
      const found = categories.find((category) =>
        category.entries.some((entry) => matchPattern(entry, where.host)));
      const category = found ? found.id : null;
      const shown = category === "local" && where.port ? where.host + ":" + where.port : where.host;
      return {where, shown, category};
    });
}

function countHosts(tabs) {
  const counts = new Map();
  for (const {shown} of tabs) {
    counts.set(shown, (counts.get(shown) || 0) + 1);
  }
  return [...counts]
    .map(([host, count]) => ({host, count}))
    .sort((a, b) => compare(a.host, b.host));
}

// An empty heading of a partly known block says that none is known, never 0.
function buildSensitive(reached, full, categories, labels) {
  const count = reached.filter((tab) => tab.category !== null).length;
  const empty = full ? labels.noneOpen : labels.partlyNoneLine;
  const lines = categories.map(({id}) => {
    const tabs = reached.filter((tab) => tab.category === id);
    const hosts = countHosts(tabs).map((each) => each.host);
    return {
      label: fill(labels[id], {n: tabs.length || empty}),
      hosts: hosts.slice(0, HOSTS_PER_LINE),
      more: hosts.slice(HOSTS_PER_LINE),
    };
  });
  return {
    header: full ? fill(labels.header, {n: count})
      : fill(labels.partlyHeader, {n: count || labels.partlyNone}),
    count,
    lines,
    ...(full && count === 0 ? {noneSentence: labels.noneInReach} : {}),
  };
}

// The whole sentence for a state and a count. Only full reach gives an exact count.
function mainSentence(full, n, total, s2) {
  if (full) {
    return fill(s2.reach, {n, total}) + (n === 0 ? " " + s2.fullAtZero : "");
  }
  return n === 0 ? s2.partly.reachAtZero : fill(s2.partly.reach, {n, total});
}

// `allJudged` says whether every open tab is one whose reach we can judge.
function buildBlock({info, origin}, {readable, total, allJudged}, data, s2) {
  const patterns = (info.hostPermissions || []).map(parsePattern).filter(Boolean);
  const full = allJudged && coversEverySite(patterns);
  const reached = readable.filter((tab) => patterns.some((each) => reaches(each, tab.where)));
  const n = reached.length;
  const asked = info.permissions || [];
  return {
    name: info.name,
    origin: origin === "listed" ? s2.listed : s2.nameMatch,
    state: full ? "full" : "partly",
    title: full ? null : s2.partly.title,
    main: mainSentence(full, n, total, s2),
    details: full ? null : s2.partly.details,
    showAll: n > 0 ? {label: fill(s2.showAll, {n}), hosts: countHosts(reached)} : null,
    mayAlso: data.permissions.other
      .filter((row) => asked.includes(row.permission))
      .map((row) => row.sentence),
    sensitive: buildSensitive(reached, full, data.sensitiveSites.categories, s2.sensitive),
    footer: s2.footer,
  };
}

// Screen S2 as plain data. `extensions` is what chrome.management.getAll() answered;
// `data` holds the data files aiExtensions, sensitiveSites and permissions. A failed
// read has no count, so its header is null. Without a tab list reach is not known,
// which is not the same as reaching no tab, so that is an error too. `ownTabId` is the id
// of the tab that shows this popup, undefined in the normal popup, which is no tab.
export function buildExtensionsModel(
  {extensions, extensionsError, tabs, tabsError, selfId, ownTabId, data, words}) {
  const {s1, s2} = words;
  const error = (sentence) => ({state: "error", header: null, sentence, blocks: []});
  if (extensionsError || !extensions) {
    return error(s2.error);
  }
  const found = extensions
    .filter((info) => info.enabled && info.type === "extension" && info.id !== selfId)
    .map((info) => ({info, origin: isAiExtension(info, data)}))
    .filter((each) => each.origin !== null);
  const header = fill(s2.header, {n: found.length});
  if (found.length === 0) {
    return {state: "empty", header, sentence: s2.empty, blocks: [], limit: s2.limit};
  }
  if (tabsError || !tabs) {
    return error(s1.error);
  }
  const open = {
    readable: readableTabs(tabs, data.sensitiveSites.categories),
    total: tabs.length,
    allJudged: tabs.every((tab) => canJudge(tab, selfId, ownTabId)),
  };
  // Partly known first, so missing data never looks calmer than a count.
  const blocks = found
    .map((each) => buildBlock(each, open, data, s2))
    .sort((a, b) => (a.state === "full") - (b.state === "full")
      || b.sensitive.count - a.sensitive.count || compare(a.name, b.name));
  return {state: "ok", header, blocks, limit: s2.limit};
}
