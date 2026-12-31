# ADR 0004: A strict policy for our own pages, and scans that read code rather than words

## Decision
The manifest ships `"content_security_policy": {"extension_pages": "default-src 'none'; script-src 'self'; object-src 'none'; style-src 'self'; base-uri 'none'; form-action 'none'"}`. Under it the popup and the service worker can load their own scripts and one stylesheet and nothing else: no image, frame, font, media or connection, to any address. "Nothing leaves the browser" (INV-1) then holds because a leaking request cannot be made, not because a list of API names is complete. A test asserts the exact string.

Two weaker layers stay behind it, because the policy does not cover a navigation: a scan bans the names that load or navigate (`gates.md` INV-1), with `sourceLink()` in `render.js` as the only code that may set `href`; and a test walks the drawn popup for any address that is not an `https://` source link.

The scans read code with comments and string literals removed and match whole identifiers. Data files, already proven to be pure JSON, are checked by key and label field only. Two tokens that live inside strings, `"blocking"` and `url(`, are searched in raw text. The rules are in `gates.md`, "Scan rules".

Source: the policy page says the `extension_pages` policy "applies to page and worker contexts in the extension", that it "cannot be relaxed beyond this minimum value", and that "Developers may add or remove rules for their extension" (https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy, opened 2026-12-12). The page does not name `default-src`. ASSUMPTION: Chrome loads an extension whose policy is stricter than the default. Not verified in a real Chrome; stage 7 records it as MANUAL at step E1 (the extension loads with no error on `chrome://extensions`).

## Rejected options
- Keep Chrome's default policy and widen the scan list (round 1, plus security finding 1a and 1b alone): the default restricts scripts and objects only (P6), so `img.src = tab.favIconUrl` in a tab row would send a request and pass every name scan that did not think of it. A list of names is never complete.
- The policy alone, with no scan and no drawn-popup test: `tabs.create`, `window.open` or a link with a built address is a navigation, which this policy does not stop.
- A `<meta http-equiv>` policy in `popup.html`: covers the popup only, not the worker, and is one more thing a later edit can drop without the manifest test noticing.
- Scanning raw text for every banned name (round 1): the shipped data must contain `chrome` (a restricted scheme), `window.Intercom` (a rule id), `webRequest` (a permission we explain) and `developer.chrome.com` (sources); the scans would fail on correct data or each task would invent its own exemption.
- A real JavaScript parser for the scans: an npm dependency, forbidden by R2.
- Showing each tab's site icon in its row: needs `img-src` for the page's own address or `chrome://favicon`, and so a request per row. `03-screens.md` draws no site icon; none is loaded.

## Consequences
- The popup can show no image. Glyphs are text and colours come from `theme.js` through CSS variables set with `style.setProperty`, which a style policy of `'self'` allows (it stops inline `style` attributes and `<style>` blocks, which the popup does not use). The toolbar icon is drawn by the worker and passed to `action.setIcon` as pixel data, not loaded.
- If Chrome refused the policy string, the extension would not load at all and E1 would fail at once in the owner's first look. The fallback is to delete the manifest key and the assertion in "E1 manifest asks for exactly these"; the scans and the drawn-popup test still stand. Queued in `INBOX.md` as a check only the owner can run.
- The stripper is about 40 lines of test support with its own test. It is not a parser; a banned name built at run time from pieces would pass it, which is why computed member access on `window`, `self`, `document` and `chrome` is itself banned.
- To reverse: the policy is one manifest key and one assertion; the scan rules are one helper.
