import {hostAndParents} from "./match.js";
import {hostOf, parseAddress} from "./url.js";

function add(map, rule) {
  map.set(rule.host, [...(map.get(rule.host) || []), rule]);
}

// Request rules by host, so a request costs map lookups and never a scan of the list.
export function buildRequestIndex(vendors) {
  const index = {host: new Map(), suffix: new Map()};
  for (const rule of vendors.flatMap((vendor) => vendor.rules)) {
    if (rule.kind === "request") {
      add(rule.match === "host-suffix" ? index.suffix : index.host, rule);
    }
  }
  return index;
}

// The ids of the request rules an address matches. A "host-path" rule also needs
// its path, because its host serves many other sites (G14).
export function matchRequest(index, url) {
  const address = parseAddress(url);
  if (address === null) {
    return [];
  }
  const host = hostOf(address);
  const ids = [];
  for (const rule of index.host.get(host) || []) {
    if (rule.match !== "host-path" || address.pathname.startsWith(rule.path)) {
      ids.push(rule.id);
    }
  }
  for (const name of hostAndParents(host)) {
    for (const rule of index.suffix.get(name) || []) {
      ids.push(rule.id);
    }
  }
  return ids;
}
