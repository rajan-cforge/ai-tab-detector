# End state: AI Tab Detector

One popup and an icon count. G and F numbers are in `factory/02-validation.md`, M and D numbers in `factory/changes/CR-1.md`.
Host: Chrome

Checks run from the repository root on Node 22 or later, on recorded inputs; E6 also starts Chrome for Testing or Chromium. All selected tests must pass.

Buckets: every open tab is in exactly one of four.
- AI tab: any rule matched. A listed address counts at once, even asleep or older than the extension.
- Can't be checked: no list answer, and Chrome forbids reading the address or the tab is asleep.
- Not checked yet: no list answer, readable, awake; marker check failed, or not run since load. Never a row.
- No finding: checked, no rule matched.

Narrowings:
- X5: the row reads "Google Photos · Ask Photos (may not run on web)"; Google's page says Ask Photos "isn't available on web" (G1).
- X6: a chat widget does not prove its AI agent is on; the row says the agent is running only when an AI-only rule fires (G3).
- X8, X11: Chrome does not tell an extension which sites another extension reaches through content scripts (M1, M3). So an exact count may not be possible for AI Runtime Monitor: the popup may count fewer, says "at least", never "none". It says what Chrome permits, not what an extension does now or the owner's per-site choice (G7, F8).
- X8: an exact count will be rare. An open tab whose address Chrome hides, probably a New Tab page too (not tested; E6's check records it), makes every count "at least". The owner chose this over a new permission.
- X8: our list of sensitive sites is incomplete (it lacks bitbucket.org), so the popup says "none on our list", never just "none".
- X10: pages Chrome closes to extensions and asleep tabs cannot be checked; each says why.
- "or an AI extension" in the ask: its reach does not make a tab an AI tab; one allowed on all sites would mark every tab (X9). E6 names those tabs.
- Not in this release: owner-added entries (G5). An unlisted site with its own AI reads "no finding", never "no AI".

## Personas
- The owner: 60 to 100+ tabs open, some banking, email and cloud consoles; AI extensions installed. First hour: every AI tab at a glance, almost nothing "unknown", each AI extension's reach in plain words.

## Walkthrough

### E1 Install
Does: with a copy of the repository, opens `chrome://extensions`, turns on Developer mode, clicks "Load unpacked", picks `extension/` and pins "AI Tab Detector".
Sees: within 5 seconds the extension is listed with no error. Once pinned, its icon carries the number of AI tabs open within 2 seconds. No tab opens, no sign-in.
Requires: a Manifest V3 manifest with `permissions` exactly `webRequest`, `scripting`, `management`, `storage` and `host_permissions` exactly `<all_urls>`; no npm dependency, no build step; the icon count set on install.
Check: `node --test --test-name-pattern="^E1 " "tests/**/*.test.js"` prints matching `E1 `. The permission lists equal those above; no dependency; a start with 20 tabs, 3 listed, sets the icon to 3.

### E2 First open with many tabs
Examples: X1, X2, X7, X9
Does: with 60+ tabs open from before the install, clicks the toolbar icon.
Sees: within 1 second, with no other click, a summary on top: tabs open, then a count per bucket (can't be checked only above 0). Under it, most prominent, "{n} tabs opened before this extension started have not been checked yet. [Check all tabs]". Then the AI tabs in three groups: AI apps, AI-enabled sites, sites with an AI chatbot. Each row has title, host, product label, how it is known, and "source", which opens the link and the how-known key. No-finding and can't-be-checked tabs are one folded line each, with a count. Tabs on chatgpt.com, claude.ai, gemini.google.com, cursor.com, lovable.dev, replit.com, aistudio.google.com, platform.claude.com, claude.com and auth.openai.com are AI apps, "Known from a sourced list"; auth.openai.com, opened, says the source names it only as an OpenAI domain (G2). In place of the groups: "None of your open tabs matched an AI rule." if none does, or an error sentence in a red box if the tabs cannot be read.
Requires: the sourced host list; answers from a tab's address alone (F5); a view model for buckets and folding.
Check: `node --test --test-name-pattern="^E2 " "tests/**/*.test.js"` prints matching `E2 `. (a) 100 unchecked tabs (the eleven hosts, Gmail, Photos, 4 restricted, 5 asleep, 78 other) give AI tabs 13, no finding 0, not checked yet 78, can't be checked 9, the eleven as AI apps by "sourced list". (b) The 78 checked, unmatched: no finding 78, one folded entry, no rows. (c) No listed host: the no-AI-tab sentence. (d) Failed read: the error sentence, no groups.

### E3 AI built into a site
Examples: X4, X5, X14
Does: looks at the AI-enabled sites group; Gmail, Google Photos, Search and Maps tabs are open.
Sees: with no click, mail.google.com reads "Gemini in Gmail" and photos.google.com the short X5 label, opened the full sentence. Both say "Known from a sourced list"; a Gemini marker in the page changes that to "Sourced marker seen in the page". A Google Search tab, on `www.google.com` or a country host, reads "Google Search: AI Overviews / AI Mode, availability varies by country" (G16). A Google Maps label names Maps and its Gemini feature, never Search, and says so if the source does not confirm it on the web. Other pages on those hosts go through the normal check.
Requires: sourced rows with a short label and any caveat; host rules that can match a path: `/maps` for Maps, the home page and `/search` (others only with a source) for Search; `maps.google.com` if sourced; Google's supported_domains file; a weaker way of knowing never replaces a stronger one.
Check: `node --test --test-name-pattern="^E3 " "tests/**/*.test.js"` prints matching `E3 X14 `. Gmail and Photos have their labels; a recorded Gemini marker changes only how-known; on `www.google.com` and `www.google.co.in`, `/maps` gets the Maps label as AI-enabled and `/search?q=x` the Search label; an unsourced path gets no list answer.

### E4 Check every tab that was already open
Examples: X10
Does: clicks "Check all tabs".
Sees: a progress count; within 10 seconds for 100 tabs "not checked yet" is 0 and the line reads "✓ Check finished.", plus "{n} tabs can't be checked." when above 0. Every tab then has one of: an AI finding; "no finding"; "Chrome does not let extensions read this page." (G11); "This tab is asleep; open it and it is checked by itself." The folded can't-be-checked line splits its count: "{n} asleep, {n} Chrome does not allow". A tab whose check failed stays "not checked yet", so the button stays, with "{n} tabs could not be checked just now. Press "Check all tabs" again."; no finished line while one remains.
Requires: `scripting.executeScript` on every readable, awake tab (F3), returning rule ids only; restricted pages decided by address (G11).
Check: `node --test --test-name-pattern="^E4 " "tests/**/*.test.js"` prints matching `E4 `. Of 100 mixed tabs, only the one made to fail stays "not checked yet", with button and failed-check words; a second run finishes; restricted and asleep tabs carry reasons and the split count.

### E5 A site with an AI chatbot
Examples: X6
Does: opens www.intercom.com in a new tab, then the popup.
Sees: with no other click, within 3 seconds of loading the tab is under sites with an AI chatbot: "Chat widget by Intercom, which offers the AI agent Fin", known as "Seen in this tab's traffic" or "Sourced marker seen in the page". Any site, a bank included, that embeds one of the 30 listed vendors is tagged so.
Requires: the sourced vendor rules (a shared host never matched by host alone, G14); no marker a site sets itself tags a tab alone (D6); a `webRequest` listener that never blocks (F6, G10); the marker check run by itself on every newly loaded tab.
Check: `node --test --test-name-pattern="^E5 " "tests/**/*.test.js"` prints matching `E5 HubSpot `. A recorded request to `widget.intercom.io` gives Intercom by traffic, the marker alone by page marker; a host-only rule on a shared host is rejected; `window.hsConversationsSettings` alone gives no finding, `window.HubSpotConversations` does.

### E6 What each AI extension can reach
Examples: X8, X11, X12, X13
Does: scrolls to the "AI extensions" section; Claude in Chrome and AI Runtime Monitor are installed.
Sees: one block per AI extension installed and switched on, in one of two states.
- **Full reach known**: the patterns Chrome reports cover every http and https site, and every open tab shows us an http, https or `chrome:` address or is a page of our own extension. "Chrome lets this extension read and change what is on the page on 74 of your 92 open tabs". The count is exact; at 0 it adds "It can reach almost any website you open; Chrome closes a few, such as its Web Store."
- **Reach partly known**: every other case, such as no reported pattern, another extension's page open, or a tab whose address Chrome hides. "at least {n} of your {total} open tabs", and that it may reach more: Chrome does not tell us every site. With no known tab: Chrome does not tell us which; it may still read and change pages. Both point to `chrome://extensions`, then Details, carry the amber ⚠ and come first.

In both states a page Chrome closes to extensions (G11), such as its Web Store, is in {total}, never in {n}. The count opens to its tabs by host. Sensitive tabs are counted and named by host under five headings: banking, email, cloud consoles, code hosting and developer accounts (github.com, gitlab.com), local development servers. A heading with no tab says "none on our list open now" when reach is full, "none known; it may reach more" when partly known, never "0". With full reach and no tab under any heading: "No tab on our list of sensitive sites is within its reach right now." Each block ends "Its own per-site approvals are not visible to us". One matched by name only says "Looks like an AI extension (name match)" (G8). With no block: "We found none of the AI extensions on our list switched on." Under the blocks, or that sentence: "One that is not listed and whose name does not suggest AI would not appear here." If the read fails: only its error sentence in this section; the rest still works.
Requires: `chrome.management.getAll()` with `permissions` and `hostPermissions` (F1); the 40 AI extension ids and name keywords; the sourced sensitive-site list; a matcher where no port or `:*` means every port; no zero claimed from missing data or an incomplete list.
Check: `node --test --test-name-pattern="^E6 " "tests/**/*.test.js"` prints matching `(?s)\A(?=.*E6 X11 )(?=.*E6 X12 )(?=.*E6 X13 )(?=.*E6 on our list )(?=.*E6 extension page )(?=.*E6 limits )(?=.*E6 real Chrome extension page )(?=.*new tab address: )`. `<all_urls>` gives the exact count and five headings, also with our own page open in a tab; with another extension's page, "at least"; both also in real Chrome, where the test logs what address Chrome shows us for `chrome://newtab`. No address: "at least". A Web Store tab adds 1 to {total}, 0 to {n}. The three CR-6 sentences are drawn as in "Sees"; "It can reach any website", "none open now" and "No sensitive tab" are in no shipped string. No pattern, or hosts mixed with content scripts, gives the partly known words, never "none of your" or a 0 heading. `http://localhost:9081/*` reaches that port, not 3000. Two signin.aws.amazon.com tabs count 2 under cloud consoles, also in real Chrome; github.com counts only under code hosting. With full reach and only bitbucket.org open, both "on our list" sentences show. No answer is "yes"; a failed read draws no limit sentence and leaves the tab groups as they were.

### E7 How it knows, and what it was allowed
Does: scrolls to "BUILT INTO CHROME ITSELF", below the AI extensions section, then opens "About these answers".
Sees: one row: Chrome's built-in AI features by name, each with its source, and "On or off in this profile: not checked." with the reason (G9). Then the how-known key, one plain sentence on why each of the five permissions is needed, and the lists' date (G13).
Requires: the built-in AI feature list (F7a to F7l); sources, permission texts and a list date as data.
Check: `node --test --test-name-pattern="^E7 " "tests/**/*.test.js"` prints matching `E7 `. Every data entry has an `https://` source, every finding one how-known value, every permission an explanation; equal input gives equal output.

### E8 Daily use
Does: browses for a day, leaves the browser idle, then opens the popup.
Sees: the icon carries the number of AI tabs open now. Every tab loaded since install has its answer, no click; closed tabs are gone. Idle time returns no tab to "not checked yet". After a restart, list answers are back at once.
Requires: findings in `chrome.storage.session` (G15); tab listeners; list answers recomputed on start.
Check: `node --test --test-name-pattern="^E8 " "tests/**/*.test.js"` prints matching `E8 `. Findings survive a fresh worker load; a closed tab id is removed; the icon count equals the AI count.

### E9 Tabs with no finding
Does: clicks the folded "no finding" line.
Sees: those tabs under two sentences: "No finding means none of our rules matched this tab. The site may still use AI that is not on our lists." and "An AI extension may still be able to reach these tabs; see the AI extensions section." "About these answers" has the same words. "no AI", "non-AI", "safe" and a bare "unknown" appear nowhere.
Requires: a fixed set of labels held as data.
Check: `node --test --test-name-pattern="^E9 " "tests/**/*.test.js"` prints matching `E9 pointer `. Both places carry the pointer; no label or view-model string contains a forbidden word.

### E10 Nothing leaves the browser
Does: watches the service worker's Network panel while using the popup.
Sees: no request by the extension. No page request is blocked, delayed or changed.
Requires: no network call; an observe-only listener.
Check: `node --test --test-name-pattern="^E10 " "tests/**/*.test.js"` prints matching `E10 `. A scan of every shipped JS file finds no network API, no `storage.local` or `storage.sync`, no cancel or redirect.

### E11 Upgrade
Does: replaces `extension/` with a newer copy and clicks the reload arrow on its card.
Sees: within 5 seconds the popup works, with the new lists and date; unlisted tabs are "not checked yet" until reloaded or checked.
Requires: dated data files; no stored state a newer version cannot read.
Check: `node --test --test-name-pattern="^E11 " "tests/**/*.test.js"` prints matching `E11 `. The date equals the data's; an empty store and 50 tabs yield all list answers.

### E12 Removal
Does: clicks "Remove" on its card and confirms.
Sees: the icon disappears at once. No tab reloads, nothing is left on disk, no page opens.
Requires: no data outside `chrome.storage.session`; no uninstall address.
Check: `node --test --test-name-pattern="^E12 " "tests/**/*.test.js"` prints matching `E12 `. No `setUninstallURL` call.

### E13 The owner's look in real Chrome
Examples: X2, X8, X9, X11
Does: opens cursor.com and more than 60 tabs, then the popup; notes the sites on each AI extension's Details page, one (not Claude) set to "On specific sites"; closes all Details, New Tab, settings, local-file and extension pages and repeats E6; opens ada.cx; then does E8, E10, E11 and, last, E12.
Sees: cursor.com under AI apps; summary on top, AI tabs standing out, no-finding tabs folded; an exact count for Claude in Chrome if Details says all sites; other counts equal to the open tabs on the sites Details lists, or "at least"; whether the "On specific sites" count follows that choice is noted (G7); HubSpot on ada.cx only if its chat is there; E8 and E10 to E12 as written.
Requires: the owner's Chrome profile; results noted in the owner's check file, which is not published.
Check: MANUAL: no agent can open the owner's Chrome profile, and "stands out at a glance" is a person's judgment.
