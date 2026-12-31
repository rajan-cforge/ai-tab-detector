import googleSearch from "../data/google-search-domains.js";

const GOOGLE_SEARCH_HOSTS = new Set(googleSearch.domains.map((domain) => "www" + domain));

// Host rules as two maps from a host to its rules, so a lookup never scans the list.
// A host has more than one rule when its rules split it by path.
export function buildHostIndex(rules) {
  const index = {exact: new Map(), suffix: new Map()};
  for (const rule of rules) {
    const byHost = index[rule.match];
    byHost.set(rule.host, [...(byHost.get(rule.host) || []), rule]);
  }
  return index;
}

// The host, then each name above it on a label boundary: "a.b.c", "b.c", "c".
export function* hostAndParents(host) {
  yield host;
  for (let dot = host.indexOf("."); dot !== -1; dot = host.indexOf(".", dot + 1)) {
    yield host.slice(dot + 1);
  }
}

// A prefix ends on a segment boundary: "/maps" covers "/maps/x" but not "/mapsfoo".
function fitsPath(rule, path) {
  return !rule.paths || rule.paths.some((each) => path === each.path
    || (each.match === "prefix" && path.startsWith(each.path + "/")));
}

// `where` is the output of tabHost. An exact rule first, then the nearest suffix rule,
// then the rules of every Google Search host. A rule whose paths do not fit is passed over.
export function matchHost(index, {host, path}) {
  const candidates = [
    index.exact.get(host),
    ...[...hostAndParents(host)].map((name) => index.suffix.get(name)),
    GOOGLE_SEARCH_HOSTS.has(host) ? googleSearch.rules : [],
  ];
  return candidates.flatMap((rules) => rules || []).find((rule) => fitsPath(rule, path)) || null;
}

// An IPv4 address as a number, or null for a name or an IPv6 address.
function ipv4(host) {
  if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
    return null;
  }
  const parts = host.split(".").map(Number);
  return parts.every((part) => part < 256) ? parts.reduce((sum, part) => sum * 256 + part) : null;
}

function inBlock(block, host) {
  const [, base, bits] = /^([\d.]+)\/(\d{1,2})$/.exec(block) || [];
  const start = base === undefined ? null : ipv4(base);
  const address = ipv4(host);
  if (start === null || address === null || Number(bits) > 32) {
    return false;
  }
  const size = 2 ** (32 - Number(bits));
  return Math.floor(start / size) === Math.floor(address / size);
}

// `entry` is {pattern, match}; `host` is the output of tabHost. A "cidr" entry is
// an IPv4 block and is compared only with an IPv4 address, never with a name.
export function matchPattern(entry, host) {
  switch (entry.match) {
    case "exact":
      return host === entry.pattern;
    case "suffix":
      return host === entry.pattern || host.endsWith("." + entry.pattern);
    case "cidr":
      return inBlock(entry.pattern, host);
    default:
      return false;
  }
}
