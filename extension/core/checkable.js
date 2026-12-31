import {matchPattern} from "./match.js";
import {isWeb, tabHost} from "./url.js";

// Two page-check timeouts with no progress (ARCHITECTURE.md, step 10).
export const STALE_MS = 5000;

// Whether the page check can run in a tab. Only http and https pages can be read,
// so a scheme missing from the table is restricted too. "restricted" comes before
// "asleep": waking such a tab would not make it readable.
export function checkability(tab, restricted) {
  const where = tabHost(tab);
  const listed = (row) => matchPattern({pattern: row.host, match: row.match}, where.host);
  if (!isWeb(where) || restricted.hosts.some(listed)) {
    return "restricted";
  }
  const asleep = tab.discarded || tab.frozen || tab.status === "unloaded";
  return asleep ? "asleep" : "ok";
}

// A long run is not stale; one that stopped reporting progress is.
export function isStale(check, now) {
  return check.state === "running" && now - check.updatedAt > STALE_MS;
}
