# Product case: AI Tab Detector

E: `03-end-state.md`. Words: `03-screens.md`. G, F: `02-validation.md`. D, M: `changes/CR-1.md`. New work: CR-1 (R3, R6, R8, R15, R20, R23 to R28), CR-2 (R24, R26), CR-5 (R20, R24, R29), CR-6 (R15, R20, R30).

## The case
The owner keeps 60 to 100+ Chrome tabs open, banking and email among them, and cannot tell which carry AI, or which an AI extension can reach. Our Chrome extension sorts every open tab into four buckets from sourced data and says what each AI extension may reach. Why now: Gemini reached Gmail without clear notice, and AI extensions were caught reading pages and chats. The first build said an extension that can read pages reaches "none" of the tabs. This release stops that section claiming more than we know (D1, CR-5, CR-6), then fixes D2 to D6.

## Proof
Grade: C, desk research. No interview or commitment; five interviews queued in `INBOX.md`.

- Demand rows 1, 2 (Gemini in Gmail): no clear notice. Unproven: anyone wants a tab view.
- Rows 3, 4 (UC Davis, Urban VPN): AI extensions collect pages and chats. Unproven: showing reach changes behaviour.
- Row 5 (Anthropic on banking): the vendor sees X8's risk. Unproven: the owner's tabs are read (G7).
- Row 6 (CFPB): the ten largest US banks use chatbots. Unproven: we detect them (G4).
- Rows 7 to 9: organisations pay; whether individuals ask or pay is unknown, not none.
- Competitors (15 listings, none installed): none states this view. Unproven: absence.
- Owner check: X1, X4 to X7, X10 met live; X2, X9 not confirmed; X8 failed.
- Real Chrome (CR-2): a fixture with only content script sites reported no host. ASSUMPTION: AI Runtime Monitor does the same; E13 compares.
- Unknown: about 50 hostnames (G6); "no finding" tabs that carry AI; sensitive sites our list lacks; whether Chrome hides a New Tab page's address (R15 logs it).

## Requirements
Checks run from the repository root. "Prints matching" names a test that must run.

- R1 (E1): the manifest is V3 with `permissions` exactly `webRequest`, `scripting`, `management`, `storage` and `host_permissions` exactly `<all_urls>`. Check: `node --test tests/data/permissions.test.js`
- R2 (E1): plain JavaScript modules load unpacked from `extension/`: no build step or npm dependency. Check: `node --test tests/repo/scan.test.js`
- R3 (E2, E3, E11): the host list (with source and caveat) and Google's supported_domains ship as dated data. Check: `node --test tests/data/hosts.test.js`
- R4 (E2, E3, E8, E11): a deterministic classifier answers any tab, even asleep, from its address alone, at install, start and reload. Check: `node --test tests/core/classify.test.js`
- R5 (E2, E4, E9): every open tab is in exactly one of four buckets. AI tabs are rows in three ordered groups; no-finding and can't-be-checked tabs fold; not-checked-yet ones are only counted. 100 tabs build in 1 second. Check: `node --test tests/core/viewmodel.test.js`
- R6 (E2, E3, E5): each AI row shows title, host, label, how it is known and a source control that opens the full sentence, key and link. Check: `node --test tests/popup/render.test.js`
- R7 (E3, E5, E7): every finding has exactly one of three how-known values; traffic or a marker replaces the list, never the reverse. Check: `node --test tests/core/classify.test.js`
- R8 (E5): at least 30 vendor rules ship as sourced data. A shared host matches by path only (G14). No marker is a name a site sets itself: `window.hsConversationsSettings` and `hsConversationsOnReady` go, `HubSpotConversations` stays. Check: `node --test tests/data/vendors.test.js` prints matching `E5 site-set marker `
- R9 (E5, E10): a `webRequest` listener matches requests to vendor rules and never blocks, delays or changes one. Check: `node --test tests/worker/traffic.test.js`
- R10 (E4, E5): the marker check returns rule ids only and runs by itself on every tab loaded after the start. Check: `node --test tests/worker/lifecycle.test.js`
- R11 (E4): one click on "Check all tabs" checks every readable, awake tab, with progress, to "not checked yet" 0 unless a check failed; 100 tabs in 10 seconds. Check: `node --test tests/worker/check-all.test.js`
- R12 (E4): restricted and asleep tabs show their reason; the folded line splits its count. Check: `node --test tests/core/checkable.test.js`
- R13 (E4, E8, E10, E12): findings live only in `chrome.storage.session` by tab id, survive a worker stop and go with the tab; no address, title or typed text is stored. Check: `node --test tests/worker/store.test.js`
- R14 (E1, E8): the icon count equals the AI tile and follows install and tab open, update and close. Check: `node --test tests/worker/badge.test.js`
- R15 (E6): each AI extension switched on, found by sourced id or labelled name match, has one state. Full reach known, with an exact count, only if its patterns cover every http and https site and every open tab shows an http, https or `chrome:` address or is our own extension's page. Partly known (all else), sorted first: "at least {n}", or at 0 that Chrome does not tell us, and the Details pointer. A page Chrome closes to extensions is in {total}, never in {n}. Known tabs are listed by host; the G7 footer ends each block; never a bare "yes". Check: `node --test tests/core/extensions.test.js` prints matching `(?s)\A(?=.*E6 partly known first )(?=.*E6 extension page )`
- R16 (E2, E6): a failed read shows only its error sentence there; the rest still works. Check: `node --test tests/popup/popup.test.js`
- R17 (E7): one row names Chrome's built-in AI features with sources and says why on or off is not checked. Check: `node --test tests/data/chrome-ai.test.js`
- R18 (E7, E11): "About these answers" holds the how-known key, a sentence per permission and the list date. Check: `node --test tests/popup/render-about.test.js`
- R19 (E7): every rule has an `https://` source; equal input gives equal output. Check: `node --test tests/data/sources.test.js`
- R20 (E6, E9): shipped words are fixed data without "no AI", "non-AI", "safe", "unknown", "none open now", "It can reach any website" or "No sensitive tab" in any letter case; the folded line and "About these answers" both end "see the AI extensions section." Check: `node --test tests/data/words.test.js` prints matching `E9 pointer `
- R21 (E10, E12): no shipped file has a network call, a block or redirect, storage on disk or an uninstall address. Check: `node --test tests/repo/scan.test.js`
- R22 (E11): after an upgrade an empty store still gives every list answer, from the new lists. Check: `node --test --test-name-pattern="^E11 " "tests/**/*.test.js"` prints matching `E11 `
- R23 (E2, E6): the look follows `03-screens.md`, as data, every text pair at 4.5:1 or more; a partly known block has the amber box, ⚠, bar and 16 px bold sentence. Check: `node --test tests/popup/render-extensions.test.js` prints matching `E6 partly known amber `
- R24 (E6): no shipped sentence claims zero reach from missing data. A partly known block never says "none of your", "none on our list open now" or "No tab on our list", and never counts 0, for tabs or a sensitive heading. Check: `node --test tests/core/extensions.test.js` prints matching `E6 X11 `
- R25 (E6): a pattern with a port reaches that port only; no port or `:*` reaches every port. Check: `node --test tests/core/extensions.test.js` prints matching `E6 port `
- R26 (E6): sensitive tabs in known reach are counted and named by host under five headings. `signin.aws.amazon.com` and other sourced sign-in hosts are cloud consoles; `github.com` and `gitlab.com` are code hosting. Check: `node --test tests/data/sensitive.test.js` prints matching `E6 X13 `
- R27 (E3): a host rule can match a path. On `www.google.com` and country hosts, `/maps` gets the Maps label, the home page and `/search` the Search label, unsourced paths none. Check: `node --test tests/core/classify.test.js` prints matching `E3 X14 `
- R28 (E13): the owner confirms X2, X8, X9 and X11, the ada.cx look, and E8 and E10 to E12. Check: MANUAL: only the owner can open their Chrome and judge "stands out".
- R29 (E6): at full reach the sensitive header, an empty heading and five empty headings say "on our list". Check: `node --test tests/core/extensions.test.js` prints matching `E6 on our list `
- R30 (E6): S2 draws its three limits: at full reach and 0 tabs, "almost any website"; with no block, none on our list "switched on"; once, under the blocks or that sentence, "One that is not listed…". Check: `node --test tests/core/extensions.test.js` prints matching `E6 limits `

Fails when:

- R1: an extra permission is added | check: `node --test tests/data/permissions.test.js`
- R2: a dependency or bare import slips in | check: `node --test tests/repo/scan.test.js`
- R3: a label overstates its source | check: `node --test tests/data/hosts.test.js`
- R4: look-alike `chatgpt.com.evil.example` is tagged | check: `node --test tests/core/match.test.js`
- R5: no AI tab is open, or a tab has no address | check: `node --test tests/core/viewmodel.test.js`
- R6: a hostile tab title holds markup | check: `node --test tests/popup/render.test.js`
- R7: evidence arrives in another order | check: `node --test tests/core/classify.test.js`
- R8: a page with only HubSpot settings is tagged | check: `node --test tests/core/classify.test.js` prints matching `E5 HubSpot `
- R9: a malformed address or a tab id of -1 arrives | check: `node --test tests/worker/traffic.test.js`
- R10: a hostile page returns text or false ids | check: `node --test tests/worker/marker-result.test.js`
- R11: a tab hangs or its check fails | check: `node --test tests/worker/check-all.test.js`
- R12: a run goes stale or a page is forbidden | check: `node --test tests/core/checkable.test.js`
- R13: a late result lands after its tab closed | check: `node --test tests/worker/lifecycle.test.js`
- R14: events arrive together and an old count wins | check: `node --test tests/worker/lifecycle.test.js`
- R15: hosts mixed with content scripts, or a hidden address, read as exact | check: `node --test tests/core/extensions.test.js`
- R15: in real Chrome another extension's open page reads as exact, or our own does not | check: `node --test tests/e2e/real-chrome.test.js` prints matching `(?s)\A(?=.*E6 real Chrome extension page )(?=.*new tab address: )`
- R16: `chrome.management` or the tab read rejects | check: `node --test tests/popup/popup.test.js`
- R17: the row claims a feature is on or off | check: `node --test tests/core/about.test.js`
- R18: a permission has no explanation | check: `node --test tests/data/permissions.test.js`
- R19: a source is missing or not https | check: `node --test tests/data/sources.test.js`
- R20: a forbidden word reaches a built string | check: `node --test tests/core/viewmodel.test.js`
- R21: a remote image leaks an address | check: `node --test tests/popup/render.test.js`
- R22: the store is empty after a reload | check: `node --test tests/worker/store.test.js`
- R23: a new amber pair is too faint | check: `node --test tests/data/theme.test.js`
- R24: Chrome reports no pattern at all | check: `node --test tests/popup/render-extensions.test.js` prints matching `E6 X11 `
- R24: real Chrome hides script sites, or AWS tabs (R26) are missed | check: `node --test tests/e2e/real-chrome.test.js` prints matching `real host: Chrome/\d+`
- R25: `http://localhost:9081/*` counts localhost:3000 | check: `node --test tests/core/extensions.test.js`
- R26: two AWS sign-in tabs are missed | check: `node --test tests/core/extensions.test.js` prints matching `E6 X12 `
- R27: `/mapsfoo` reads as Maps | check: `node --test tests/core/match.test.js` prints matching `E3 X14 `
- R28: a count differs from the open tabs on its Details page's sites; a limit the owner set is noted (G7) | check: MANUAL: only the owner can see it
- R29: only bitbucket.org is open and a bare "none" shows | check: `node --test tests/popup/render-extensions.test.js` prints matching `E6 on our list `
- R30: a failed read still draws the limit sentence | check: `node --test tests/popup/render-extensions.test.js` prints matching `E6 limits `

## Non-goals
- No blocking, history, recommending or judging of risk.
- No exact count where Chrome hides sites (M1) or a tab's address, so perhaps not an exact count; no new permission for it (CR-6).
- No complete sensitive list, no owner-added entries (G5). Unlisted AI reads "no finding".
- No on/off state for Chrome's AI (G9), Web Store release, other browser or network list updates (G13).

## Operating prerequisites
- ASSUMPTION: Node 22 is first on PATH; Node 25 failed CI.
- ASSUMPTION: tests need no network, account or package index.
- ASSUMPTION: Chrome for Testing or Chromium, named by `CHROME_FOR_TESTING` or in Playwright's cache, is installed for E6; everyday Chrome will not do (CR-2).
- ASSUMPTION: data tasks can open developers.hubspot.com, docs.aws.amazon.com, other cloud docs, blog.google, support.google.com.
- ASSUMPTION: 200 MB of disk beyond that browser and 1 GB of memory suffice; not measured.
- ASSUMPTION: the gate has git and python3; the owner's Chrome allows "Load unpacked".
- ASSUMPTION: Chrome shows us our own page's address; not verified, R15 tests it.

## Success metrics
- Examples proven: 14 of 14, as narrowed; step checks, then E13.
- "None" claimed from missing data: 0 (R24).
- Hosts of X1 to X7 tagged with no click: 14 of 14 (E2, E3, E5).
- "Not checked yet" after a clean check: 0 of 100 tabs, in 10 seconds (E4). Real Chrome time is unmeasured.
- Network calls: 0 (E10, E13).

## Surfaces
- S1 Summary and AI tabs (E2 to E5, E8, E9, E11, E13): loading, zero AI, checking, failed, checked, unchecked, can't be checked, error.
- S2 AI extensions (E6, E13): loading, empty, full reach, partly known above 0 and at 0, error.
- S3 Chrome's built-in AI (E7): "not checked".
- S4 About these answers (E7, E9 to E11): folded, opened.
- S5 Toolbar icon (E1, E8, E12): no badge, "0", count, "99+".
- `chrome://extensions` (E1, E11, E12): load, reload, remove.
