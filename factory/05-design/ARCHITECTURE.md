# Architecture: AI Tab Detector

One deployable: the unpacked Chrome extension in `extension/`. Plain ES modules, no build step, no npm dependency. E1 to E13 are in `03-end-state.md`, R1 to R30 in `04-prd.md`, F and G ids in stage 2. Decisions are in `adr/`; CR-1's are 0005 (reach, M1 to M3) and 0006 (paths, markers).

Platform facts confirmed this stage (pages opened 2026-12-12; quotes are verbatim):
- P1. MAIN is "the execution environment shared with the host page's JavaScript", where globals such as `window.Intercom` live; the default world is ISOLATED; `world` exists since Chrome 95. The injected function "will be serialized, and then deserialized for injection", so it uses no outer variable. https://developer.chrome.com/docs/extensions/reference/api/scripting
- P2. A tab record carries `discarded`, `frozen` (such a tab "cannot execute tasks") and `status` (`unloaded`, `loading`, `complete`); `tabs.onUpdated` reports all three and `url`. https://developer.chrome.com/docs/extensions/reference/api/tabs
- P3. Whether `executeScript` works in a discarded tab: unknown, the scripting page does not say. E4's asleep state stays.
- P4. On a badge "only about four [characters] can fit", so "99+" fits. https://developer.chrome.com/docs/extensions/reference/api/action
- P5. A module service worker takes `"type": "module"`; "import assertions are not supported" and `import()` "is not supported". Data therefore ships as `.js` modules. https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/basics
- P6. Extension pages run under `script-src 'self'; object-src 'self'` by default and "the extension won't run inline Javascript". https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy
- P7. `node --version` printed `v22.22.1` (2026-12-16); Node 25 failed CI.
- P8. The `extension_pages` policy "applies to page and worker contexts in the extension" and may be made stricter (ADR 0004). Chrome loads our stricter policy (P10); that it blocks a connection: not tested. Same page as P6.
- P9. `changeInfo.url` is "The tab's URL if it has changed."; `Tab.url` "is only present if the extension has the `"tabs"` permission or has host permissions for the page." Same page as P2.
- P10. Measured 2026-12-16 (CR-2, ADR 0001): Chrome for Testing 147, driven by Node 22 alone, loads the unpacked extension, policy included, and draws the popup; for an extension with only content script sites `chrome.management` gives `hostPermissions: []`, which confirms M1.

Not verified: the owner's own Chrome profile (E13); which `tabs.onUpdated` events carry `url` with `status: "loading"`; that an ISOLATED call is unseen by a page's patched prototypes (rests on P1).

## Modules

A module is one directory under `extension/` plus `tests/<same name>/`. A task edits one module.

| Module | Holds | Touches `chrome`? |
| --- | --- | --- |
| `extension/data/` | Every rule, word and colour as data. Each file is exactly `export default <one JSON value>;`. Files: `ai-hosts.js` (host rules, some with `paths`), `google-search-domains.js` (187 domains and their path rules), `restricted-pages.js`, `chatbot-vendors.js` (at least 30 vendors, request and marker rules, `siteSetNames`), `ai-extensions.js` (40 ids, name keywords), `sensitive-sites.js` (5 categories), `chrome-ai.js` (F7a to F7l), `words.js` (every string of `03-screens.md`), `theme.js` (colours, glyphs, sizes), `permissions.js` (five explanations, six "may also" sentences). Rule files share one `date`. | no |
| `extension/core/` | Pure functions, no `chrome`, no DOM, no clock: `url.js`, `match.js` (host index), `traffic.js` (request to vendor rule ids), `checkable.js` (restricted, asleep), `classify.js` (findings and bucket), `summary.js` (the four counts, used by badge and tiles), `viewmodel.js` (S1), `extensions.js` (S2), `about.js` (S3, S4), `text.js`. | no |
| `extension/page/` | `marker-check.js`: one self-contained function that runs in a page and returns rule ids (P1). | no (runs in the page) |
| `extension/worker/` | `service-worker.js` (listeners at top level), `store.js` (the only writer of `chrome.storage.session`), `marker.js` (runs the page check, validates its result), `check-all.js`, `badge.js`. | `webRequest`, `scripting`, `tabs`, `storage.session`, `action`, `runtime` |
| `extension/popup/` | `popup.html`, `popup.css`, `popup.js` (reads Chrome, builds the models), `render.js` (model to DOM, `createElement` and `textContent` only). | `tabs.query`, `tabs.getCurrent`, `management.getAll`, `storage.session` (read), `runtime.sendMessage` |
| `tests/` | `tests/<module>/*.test.js`, `tests/repo/` (lint, boundaries, scans), `tests/e2e/` (`real-chrome.test.js` loads `extension/` into a real Chrome), `tests/support/` (fake `chrome`, fake DOM, code stripper, builders), `tests/fixtures/`. Not shipped. | fake, but real in that one test |

`extension/manifest.json`: Manifest V3; `permissions` `["webRequest","scripting","management","storage"]`; `host_permissions` `["<all_urls>"]`; `background` `{"service_worker":"worker/service-worker.js","type":"module"}`; `action` `{"default_popup":"popup/popup.html","default_title":"AI Tab Detector"}`; `minimum_chrome_version` `"111"` (ASSUMPTION: a floor above 95 for `world` and 102 for `storage.session`; untested on old versions); `content_security_policy` `{"extension_pages": "default-src 'none'; script-src 'self'; object-src 'none'; style-src 'self'; base-uri 'none'; form-action 'none'"}` (P8, ADR 0004), so our popup and worker can load no image, frame, font or connection. No `content_scripts`, `externally_connectable`, `web_accessible_resources`, `options_page` or icon files: the worker draws the ◆ icon from `theme.js` with `OffscreenCanvas` and `action.setIcon` (look: MANUAL).

## Boundaries

Allowed imports, enforced by `tests/repo/boundaries.test.js`:

| Module | May import |
| --- | --- |
| `data/` | nothing |
| `core/` | `core/`, `data/` |
| `page/` | nothing |
| `worker/` | `worker/`, `core/`, `data/`, `page/` |
| `popup/` | `popup/`, `core/`, `data/` |
| `tests/` | anything in `extension/` and `tests/`, and `node:` built-ins |

Also enforced there and in `tests/repo/scan.test.js`:
- Imports are relative paths ending in `.js`. No bare specifier, no `import()`, no `require`, no `node:` import inside `extension/`.
- How a scan reads code, data and raw text: `gates.md`, Scan rules.
- In code, `chrome` appears only in `worker/` and `popup/`; `document` and `window` only in `popup/` and `page/`.
- `chrome.webRequest`, `chrome.scripting`, `chrome.action` and any `storage.session.set` or `.remove` appear only in `worker/`. `chrome.management` appears only in `popup/`.
- Nowhere in code: the names that `gates.md` bans. Only `sourceLink()` in `render.js` sets `href`, and only to an `https://` address.
- `popup.html` has one module script, one stylesheet link, both relative, nothing inline and no element that loads; `popup.css` has no `url(`, no `@import` and no colour literal, only `var(--…)` set from `theme.js`.
- Every `.js` file under `extension/` is imported by at least one test file.

## Data flow

Every step is code; no model runs in the product (ADR 0001).

1. **Start** (`runtime.onInstalled`, `runtime.onStartup`, every worker wake). The worker calls `tabs.query({})`, drops stored records of closed tabs and sets the badge. A list answer is never stored: it is recomputed from the tab's address each time (R4, R22), so older tabs and asleep tabs get it at once.
2. **List answer.** `core/url.js` takes the host with `new URL(tab.url || tab.pendingUrl).hostname`, lower-cased, trailing dot removed. `core/match.js` looks it up: exact rule, then suffix rule on a label boundary, then `www.` + a Google search domain (G16). A rule with `paths` applies only if the address's path fits one; if not, the lookup goes on. No rule left means no list answer (R27, ADR 0006).
3. **Traffic** (R9). `webRequest.onBeforeRequest`, filter `{urls: ["<all_urls>"]}`, no extra options, registered at top level; the listener returns nothing. For `tabId >= 0`, `core/traffic.js` matches the request URL against vendor request rules: `host`, `host-suffix`, or `host-path` (the only kind allowed on a host in `sharedHosts`, G14). A hit adds `{rule, how: "traffic"}` to that tab's record; the request address is then dropped, never stored or logged.
4. **Page load.** Every `tabs.onUpdated` with `status: "loading"` raises the tab's generation number. The evidence is emptied only when the address changed in that load: `changeInfo.url` is present (P9) and `changeInfo.status` or the event's `tab.status` is `"loading"`. A loading event with no new address keeps it: a request already seen is not made again. `status: "complete"` (or `frozen` or `discarded` turning false on an unchecked tab) starts the marker check for that tab, with no message from the popup (R10). The address itself is never kept.
5. **Marker check** (ADR 0002). Two calls per tab, top frame only (no `allFrames`, no `frameIds`), both `scripting.executeScript({target: {tabId}, func: markerCheck, args: [rules]})`: `selector` rules with `world: "ISOLATED"`, where the page cannot see or intercept the call (P1); `global` rules with `world: "MAIN"`. A call with no rule is skipped. `markerCheck` tests `name in window` (no getter is called) or `document.querySelector(sel) !== null` and returns the matching rule ids. The worker reads at most as many items as it sent rules and keeps only strings that are ids of those rules, once each. If the generation is unchanged, the result replaces the tab's `marker` evidence and sets `checked: true`. An error in either call, or 2000 ms for both together, sets `failed: true` and leaves the tab "not checked yet". `event` markers ship in the data but are not evaluated.
6. **Store** (R13, ADR 0003). `chrome.storage.session` only. Key `t:<tabId>`: `{gen, checked, failed, evidence: [{rule, how}]}`. Key `check`: `{state: "idle"|"running"|"done", done, total, failed, startedAt, updatedAt}`; `updatedAt` is written with every progress step. No address, title, page text or time of visit is stored. `store.update(tabId, fn)` runs through one promise chain, so no write is lost. `tabs.onRemoved` deletes the record.
7. **Classify** (`core/classify.js`, deterministic, R7, R19). Input: Chrome's tab record, its stored record, the data. Output: findings, each with one rule and exactly one how-known. For one subject (a host rule and its markers, or one vendor) the strongest evidence wins: `traffic` over `marker` over `list`. Bucket: any finding gives "AI tab"; else restricted or asleep gives "can't be checked" with its reason (`core/checkable.js`: no address, a scheme other than `http`/`https`, a host in `restricted-pages.js`; `discarded`, `frozen` or `status: "unloaded"`); else `checked` gives "no finding"; else "not checked yet". One row per tab, in the first group with a finding: AI apps, AI-enabled sites, sites with an AI chatbot; other findings are listed in the opened row.
8. **Badge** (R14). After every tab event and store write: `summary.ai` as text, "99+" from 100, violet, grey at 0; title "{n} AI tabs open".
9. **Popup.** `popup.js` awaits `tabs.query({})`, `management.getAll()` and `storage.session.get(null)` separately, so one failed read becomes that section's error sentence (R16). It builds the three view models with a `now` value and hands the plain objects to `render.js`. It re-renders on `storage.session.onChanged`, on tab events and once a second while a check is `running`. Fold state lives in popup memory only.
10. **Check all tabs** (R11). The popup sends `{type: "check-all"}`. The worker accepts it only when `sender.id === chrome.runtime.id` and the type is that one string. It runs step 5 on every readable, awake tab, 20 at a time, and writes progress to `check`. Budget: 100 hanging tabs end within 10 s (100 / 20 × 2 s), asserted with a fake clock; in a real Chrome: MANUAL. A `running` check is stale when `now - updatedAt` exceeds 5000 ms (two timeouts with no progress), whatever its length. A stale check shows as ended with failures and a click starts a new run.
11. **Extensions** (R15, R24 to R26, R29, R30, ADR 0005). `core/extensions.js` keeps records that are enabled, of type `extension`, not this extension, and on the id list or matched by name keyword. It matches each `hostPermissions` pattern, port included, against the open `http` and `https` tab addresses, groups known tabs by host, and sorts the sensitive ones into the five categories. A block is `full` only when its patterns cover every http and https site and every open tab shows an http, https or `chrome:` address or is our own page: our id in its address, or the tab that `tabs.getCurrent()` names. Every other block is `partly`, its count is a minimum, and it sorts first. Only `url` counts here, not `pendingUrl`. Missing data never reads "none" or 0, and a `full` block's empty headings say "on our list". The limit sentence goes with every answer but an error (R30).

Our words are tested (`gates.md` INV-4); source addresses, tab titles, hosts and other extensions' names are shown as they are.

Known limits, stated for stage 7:
- Chrome does not report content script sites (M1), so a `partly` count may be lower than the Details page shows.
- A local file, `blob:`, `about:`, address-less or other extension's tab is never counted as reached; while one is open, every count is a minimum (ADR 0005).
- The sensitive-site list is incomplete, and "AI EXTENSIONS · {n}" counts only listed or name-matched ones; words say both.
- A chat widget loaded after the marker check is caught by traffic only; one served from the site's own domain is missed until a reload or a button press.
- A site that changes its address without a page load keeps the earlier view's evidence, or, if Chrome reports a load, loses its traffic evidence until a reload. Not verified; MANUAL.
- A page can forge or hide a `global` marker about itself (TH-1).
