# ADR 0002: The marker check is one function, injected by the worker, in two worlds

## Decision
The service worker runs the marker check with `chrome.scripting.executeScript({target: {tabId}, world, func, args})`, top frame only: by itself when `tabs.onUpdated` reports `status: "complete"`, and for every readable, awake tab when the popup sends `check-all`. There is no static content script. One self-contained function, `markerCheck`, is called twice per tab: with the `selector` rules in the ISOLATED world, and with the `global` rules in the page's MAIN world. A call with no rule is skipped. The worker treats both returned values as hostile and keeps only ids of the rules it sent.

Why two worlds (round 2, security finding 2): a page can replace `Document.prototype.querySelector`. In MAIN that hook would receive our whole selector list on every load, telling any site that this extension is installed, and would let it forge selector results. The ISOLATED world shares the DOM but not the page's JavaScript objects (P1), so the page neither sees nor intercepts the call. Globals exist only in MAIN, and `name in window` calls no page code.

## Rejected options
- One call in MAIN for both rule kinds (the round 1 design): half the calls, but it hands the selector list to every page; rejected for the reason above.
- A static `content_scripts` entry in the isolated world: it cannot see page globals such as `window.Intercom`, which are most of the sourced markers (P1), and it is not documented as injected into tabs open at install (F2), so X10 would need a second mechanism anyway.
- A static content script in the MAIN world: it has no `chrome.runtime` there, so it could only report back through the page's own DOM or `postMessage`, which the page can read and forge, and it would leave code running in every page.
- A static content script that relays through an isolated-world script: two scripts in every page and a message channel into the worker that pages could probe (TH-4), to do what `executeScript` does.
- `webNavigation.onCompleted` as the trigger: needs the `webNavigation` permission; R1 fixes the permission list, and `tabs.onUpdated` needs none (P2).
- Running the check in the isolated world only (selectors, no globals): seven vendors are marker-only on a global (G14) and would never be found.
- `allFrames: true`, to find a widget inside a frame: it would run our code in every third-party frame of every page; the traffic listener already sees a frame's requests.

## Consequences
- One code path serves the no-click check (R10) and the button (R11), and one test under a fake `chrome` proves the trigger.
- Two calls per tab instead of one. Both run together under the one 2000 ms limit, so the "Check all tabs" budget (20 tabs at a time, 100 tabs within 10 s) does not change. The tab counts as checked only when both calls returned.
- The page can still lie about a `global` marker (TH-1): a site can hide its own chat widget's global or claim one it does not have. It cannot affect another tab, and it cannot see or forge the selector check (TH-17). That the ISOLATED call is invisible to a patched prototype rests on P1's description; it was not tried in a real Chrome.
- A widget that loads after `complete` is caught only by traffic, by a reload or by the button.
- A `status: "loading"` event raises the tab's generation number but empties its evidence only when it carries a new address (`ARCHITECTURE.md` step 4). A loading event without one, if Chrome sends such events (not verified), costs one more marker check and loses nothing: marker evidence is replaced by the new result and traffic evidence is kept. Emptying the evidence there would not be harmless, because the widget's request is not made again and the tab would fall back to "no finding".
- The remaining case, a site that changes its address without loading a new page, is listed under "Known limits" in `ARCHITECTURE.md` for stage 7.
- To reverse: `markerCheck` and the result validation do not change if a later version adds a static content script; only the trigger does.
