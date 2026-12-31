// Runs inside a page, so it uses nothing outside its own body (P1). It returns the
// ids of the rules whose marker is in the page, in rule order. It reads `window`
// only for a global rule and `document` only for a selector rule (ADR 0002).
export function markerCheck(rules) {
  // Must stay in the body: serialisation drops the module's strict mode, and a page
  // function called from sloppy code can read `caller.arguments`, the rule list.
  "use strict";
  let found = [];
  // An index loop: in the MAIN world a page can patch array iteration, and the
  // patch would receive the whole rule list. The spread below is still visible to
  // such a patch, from the first match on: it sees the ids already found (TH-2).
  for (let index = 0; index < rules.length; index += 1) {
    try {
      const {id, match, value: marker} = rules[index];
      if (match === "global" && marker in window) {
        found = [...found, id];
      }
      if (match === "selector" && document.querySelector(marker) !== null) {
        found = [...found, id];
      }
    } catch {
      // A rule that cannot be tested is not a match; the other rules still run.
    }
  }
  return found;
}
