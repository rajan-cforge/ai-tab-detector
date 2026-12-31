# ADR 0003: Only evidence is stored, in session storage, keyed by tab id

## Decision
`chrome.storage.session` holds, per open tab, the evidence that cannot be recomputed (traffic and marker rule ids, whether the check ran, a generation number) and one record for the progress of "Check all tabs". Addresses, titles and list answers are never stored: the popup and the badge read the tabs from Chrome and recompute list answers every time. Only `worker/store.js` writes.

## Rejected options
- Worker memory only: lost after 30 seconds of inactivity (F11); tabs would fall back to "not checked yet", the version 1 complaint.
- `storage.local` or `storage.sync`: written to disk or to the owner's Google account; breaks INV-6 and E12's "nothing is left on disk".
- Storing the tab's address with its evidence, to detect a navigation: it would make the store a record of visited sites. A generation number raised on `status: "loading"` does the same job with no address; whether the address changed is read from the event itself (`changeInfo.url` present), used once and not kept.
- A version field in each record: the store is emptied at every extension reload, so no old shape can ever be read back; the field would serve no requirement.
- Stale-check detection from `startedAt` alone (round 1: "older than 15 s"): a live run over 150 hanging tabs lasts longer than that. The `check` record carries `updatedAt`, written with each progress step, and a run is stale after 5000 ms without progress.
- Storing the finished classification per tab: a stale answer after the lists change (E11) or the tab navigates; classification is cheap and pure, so it is recomputed.
- IndexedDB: on disk, and more code for the same thing.
- One key holding all tabs: every request event would rewrite the whole map and concurrent events would lose writes; one key per tab plus a serial update chain avoids both.

## Consequences
- A browser restart or an extension reload empties the store; list answers are back at once and other tabs read "not checked yet" until they load or the button is pressed (E8, E11).
- The popup needs both Chrome's tab list and the store on every open; two reads, both local.
- The view model's inputs are plain values, so every step's check replays in Node with recorded inputs.
- To reverse: an owner-approved change seed could allow `storage.local` for owner-added entries (G5); the scan test names the one file that may then use it.
