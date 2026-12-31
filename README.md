# AI Tab Detector

A Chrome extension that shows which of your open tabs have AI in them.

- **The icon:** its toolbar icon carries the number of AI tabs open now.
- **The popup:** it lists them in three groups, AI apps, AI-enabled sites, and sites with an AI chatbot. Each row says how it is known and links its source.
- **AI extensions:** it also says, in plain words, what each AI extension you have installed can reach.
- **Privacy:** it makes no network calls of its own, and keeps its findings in memory only, while Chrome is open.

Built by Praxis, an AI software factory (coming soon).

## Permissions, and why each is needed

The popup explains each one in the same words, from `extension/data/permissions.js`.

| Permission | Why |
| --- | --- |
| `webRequest` | See which hosts each tab contacts, to spot AI and chat vendors. It only watches; it never blocks or changes a request. |
| `scripting` | Run a small check inside a page that looks for known AI markers. It reports rule names only, never page text. |
| `management` | Read the list of your extensions and their permissions. Chrome words this as "Manage your apps, extensions, and themes"; it never changes or removes one. |
| `storage` | Keep findings in memory while Chrome is open (`chrome.storage.session`). Nothing is written to disk. |
| `<all_urls>` | Read each tab's address and title, and run the marker check on any site. |

## The known limit on extension reach

In our tests in Chrome 147, sites an extension reaches only through content scripts were missing from what chrome.management reports. Chrome's documentation does not say either way, so the popup treats the list as incomplete. For such an extension, the popup says "REACH PARTLY KNOWN" and "Chrome does not tell us which of your open tabs this extension can reach". It never says "none". For an extension whose sites are host permissions, it gives a count, which reads "at least" while a tab is open whose address Chrome hides. "Limits" below gives the details.

## No network calls, and the test that proves it

`tests/repo/scan.test.js`, test "E10 no network call", reads every file under `extension/` with comments and strings removed. It fails if any of them names `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `EventSource`, `importScripts` or `navigator`, or reaches a name through a built string, such as `window["fe" + "tch"]`. In the same file, "E10 no load or navigation to an address" refuses `new Image`, `window.open`, `location`, new tabs and windows, and any `src` or `href` set to an address, and "E10 popup loads nothing remote" checks the popup's page. Step 7 of "The owner's look" checks the same thing in a real Chrome, in the service worker's Network panel.

## Install

You need a copy of this repository, cloned, or downloaded and unzipped. There is nothing to build.

1. Open `chrome://extensions`.
2. Turn on Developer mode.
3. Click "Load unpacked" and pick `extension/` at the repository root.
4. Open the Extensions menu and pin "AI Tab Detector".

The icon then carries the number of AI tabs open. Tabs that were already open are answered from the sourced list. For the rest, open the popup and press "Check all tabs". A tab that loads from now on is checked by itself.

If `chrome://extensions` shows an error, keep its text: the first load in a real Chrome window is one of the looks listed under "Looks that need a real Chrome window".

## Upgrade

Replace `extension/` with the newer copy and click the reload arrow on its card in `chrome://extensions`. List answers come back for every open tab, from the new lists. The popup shows the new list date. Tabs loaded before the reload are "not checked yet" until they reload or you press "Check all tabs".

## Removal

Click "Remove" on its card in `chrome://extensions` and confirm. The icon and its count disappear. The extension has written nothing to disk, and no page opens to ask why.

## Run the checks

Last full run: on 2026-12-30, from a clean clone of this repository's first commit, `node --test` ran 359 tests: 359 passed, 0 failed, 0 skipped. Node v22.22.1 on a Mac, with Chrome for Testing 147.0.7727.15 for the real-Chrome test.


You need Node 22 or later, and Chrome for Testing or Chromium, but no account, network or npm package. The everyday Google Chrome does not load an unpacked extension for a test. The tests look for the browser in `CHROME_FOR_TESTING`, the path of its program file, and then in Playwright's cache on an Apple silicon Mac. If there is none, the real-Chrome test fails and says so. From the repository root:

    node --test

One file, `tests/e2e/real-chrome.test.js`, starts that browser, with a throwaway profile and no network. It never opens your own profile.

The checks of one step of the walkthrough, here E4:

    node --test --test-name-pattern="^E4 "

The steps are E1 to E12. `tests/e2e/steps.test.js` has one test for each, which runs the real worker and popup against a stand-in for Chrome.

## Limits

What an answer does not say:

- "No finding" means that none of our rules matched. An unlisted site may still use AI.
- Google Photos reads "Ask Photos (may not run on web)", because Google's help page says Ask Photos is not available on web.
- A chat widget does not prove that its AI agent is on. The row says the agent is running only when a rule that proves it matches.
- The AI extensions section says what Chrome permits, not what an extension is doing. Approvals that an extension asks for site by site are not visible to us.
- "Reach partly known" means that Chrome does not tell us every site. In our tests in Chrome 147, sites an extension reaches only through content scripts were missing from what chrome.management reports. Chrome's documentation does not say either way, so the popup treats the list as incomplete. So the count is "at least" that many, and an extension with no reported site may still read and change pages. Its Details page in `chrome://extensions` lists its sites.
- Every count is "at least" while a tab is open whose address is not a web address or is hidden from us: a local file, a `blob:` page, another extension's page, or one of Chrome's own pages, such as New Tab or settings. Close those tabs and an exact count is back for an extension allowed on all sites. Our own page does no harm.
- An AI extension that can reach a tab does not make it an AI tab.
- Whether Chrome's own AI features are on in your profile is not checked: Chrome gives extensions no way we found to see it.
- You cannot add sites or vendors of your own in this version.

What a check can miss:

- Pages Chrome does not let extensions read, and tabs that are asleep, cannot be checked. Each says why. A listed address is still recognised.
- Google documents no page marker for Gemini in Gmail. Ours comes from a third-party project, so a Gmail tab may stay "Known from a sourced list".
- An extension that asks only for access when you click it (`activeTab`) reads "REACH PARTLY KNOWN" and "Chrome does not tell us which of your open tabs this extension can reach", the same as one whose sites come only from content scripts. We cannot tell the two apart.
- A chat widget that loads after the page check is caught by its traffic only. One served from the site's own address is missed until the tab reloads or you press "Check all tabs".
- A site that changes its address without loading a new page keeps the earlier view's evidence, or loses its traffic evidence until a reload. We have not verified which.
- A page can forge or hide a marker about itself.

## Looks that need a real Chrome window

No test covers these. Each is MANUAL: a person has to look.

- Chrome loads the extension with its `content_security_policy` and shows no error on `chrome://extensions`.
- The ◆ icon is drawn on the toolbar.
- The popup is drawn within 1 second with 60 or more tabs open.
- "Check all tabs" finishes within 10 seconds for 100 tabs.
- The service worker's Network panel in developer tools shows no request by the extension.
- A page that has replaced its own `document.querySelector` does not see our selector check.
- What a site that changes its address without a page load does to its evidence (see "Limits").

## The owner's look

This is step E13 of the walkthrough: a person's look in their own Chrome, in this order. It includes three times that no test measures.

1. After you load the extension, the icon shows its count within 2 seconds (E1).
2. Open cursor.com and more than 60 tabs, then the popup. cursor.com is under AI apps, the summary is on top, the AI tabs stand out and the tabs with no finding are folded.
3. Open Details in `chrome://extensions` for each AI extension. Set one of them, not Claude, to "On specific sites". Compare each count in the popup with your open tabs on the sites its Details page lists: it is equal, or says "at least". Note whether the count follows the limit you set; if it does not, that is a note, not a failure.
4. Close every Details, New Tab, settings, local-file and extension page and look again. Claude in Chrome now has an exact count, if its Details page says all sites.
5. Open ada.cx. HubSpot is named only if its chat is on the page. A chatbot shows within 3 seconds of the page loading (E5).
6. Browse for a day, leave Chrome idle and restart it. The count follows the open tabs, and no tab goes back to "not checked yet" while Chrome is idle (E8).
7. Open the service worker's Network panel while you use the popup. It shows no request (E10).
8. Click the reload arrow on the extension's card. The popup works within 5 seconds (E11).
9. Last, remove the extension. The icon disappears, no tab reloads and no page opens (E12).

## About this repository

- **`package.json` and `package-lock.json`** at the root were added for publishing, so that `npm ci` works. They name no dependency and no script: the test "E1 no dependency and no build step" refuses both, as the seed asks. Run the tests with `node --test`.
- **`factory/`** holds a cleaned paper trail of how Praxis built the extension: the seed, the brief, the walkthrough, the product case, the design and its decisions, the task cards, the story of the run and the gate's last report. Local paths, personal sites, the owner's check notes, the inbox, logs and telemetry are left out, and so is one example (X3) that named a personal account. The name "AI Tab Detector" in those documents is the name the run used.
- **License:** Apache-2.0, in `LICENSE`; see `NOTICE`. Security reports: `SECURITY.md`.
