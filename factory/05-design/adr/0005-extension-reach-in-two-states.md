# ADR 0005: Extension reach has two states, and no state means "none"

## Decision
A block is `full` only when the reported `hostPermissions` cover every http and https site: `<all_urls>`, `*://*/*`, or both `http://*/*` and `https://*/*`, with no port or `:*`, and every open tab is one we can judge. We can judge a tab whose address is http, https or `chrome:` (the one scheme marked `closed`, with its source, in `restricted-pages.js`), and a tab that shows a page of our own extension (CR-6). The Chrome Web Store is https, and closed too: in {total}, never in {n}.

Our own page is recognised in two ways: the address is `chrome-extension://` with exactly our id, or the tab has the id that `chrome.tabs.getCurrent()` gives the popup, which needs no permission and no address. The second is there because M6 leaves open whether Chrome shows us our own address. `getCurrent()` gives nothing in the normal popup, which is no tab. Our pages load no frame (`default-src 'none'`), so they show no website that another extension could read. Any tab not recognised is in doubt.

Any other tab, another extension's page included, makes every block `partly`, whatever its patterns: `file:`, `about:`, `data:`, `blob:`, `filesystem:`, a scheme we did not foresee, or no address at all (M6, M7). Every other case, an empty or missing pattern list included, is also `partly`: the count is a minimum and the words say it may reach more. `getPermissionWarningsById` is not used.

Facts, pages read on 2026-12-16:
- M1. `hostPermissions` is filled from `active_permissions().explicit_hosts()`; content script hosts are not mentioned in the file. https://raw.githubusercontent.com/chromium/chromium/main/extensions/browser/api/management/management_api.cc
- M2. `getPermissionWarningsById` returns only `msg.message()` of each entry, never its submessages (read from the code in the same file). Documented at https://developer.chrome.com/docs/extensions/reference/api/management
- M3. `kMaxHostsInMainMessage = 3`: "If there are more than 3, they are displayed as list of submessages instead." The texts come from `l10n_util` with `IDS_…` ids, so Chrome translates them. https://raw.githubusercontent.com/chromium/chromium/main/chrome/common/extensions/permissions/chrome_permission_message_rules.cc
- M4. "Match patterns match all ports unless an explicit port is specified"; for host permissions "the path is required but ignored". https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns
- M5 (read 2026-12-17). An extension without file access loses the file scheme from its host patterns: `valid_schemes &= ~URLPattern::SCHEME_FILE`. An unpacked one has that access from the start: "Unpacked extensions start off with file access since they are a developer feature." For others the owner switches it on (F10). https://raw.githubusercontent.com/chromium/chromium/main/extensions/common/manifest_handlers/permissions_parser.cc and https://raw.githubusercontent.com/chromium/chromium/main/extensions/common/manifest.h
- M6 (code read 2026-12-17 through a fetch agent, not tested). Without the `tabs` permission Chrome hides the address of a tab that our host patterns do not match: `permissions->HasHostPermission(url)`, else `kScrubTabFully`. `<all_urls>` covers only the schemes in `kValidHostPermissionSchemes`, which has no `about`, `blob`, `data` or extension entry, and `chrome` is taken out for us. So `blob:`, `about:`, `data:`, `chrome:` and other extensions' tabs most likely all reach us with no address and look the same, as does a `file:` tab when our own file access is off. `tabs.cc`, where `tabs.query` starts, could not be opened. https://raw.githubusercontent.com/chromium/chromium/main/chrome/browser/extensions/extension_tab_util.cc , https://raw.githubusercontent.com/chromium/chromium/main/extensions/common/extension.cc and https://raw.githubusercontent.com/chromium/chromium/main/extensions/common/manifest_handlers/permissions_parser.cc
- M7 (read by the security review 2026-12-17, not tested). `executeScript` passes `MatchOriginAsFallbackBehavior::kAlways`, which judges `about`, `blob`, `data` and `filesystem` pages by the origin that created them. An extension allowed on a bank's site may therefore read a statement the bank opens at a `blob:` address. The last check, in the page's own process, was not read. https://raw.githubusercontent.com/chromium/chromium/main/extensions/browser/scripting_utils.cc and https://raw.githubusercontent.com/chromium/chromium/main/extensions/common/content_script_injection_url_getter.cc

Port rule: a pattern with a port reaches a tab whose port is equal, an empty port being 80 for http and 443 for https. No port, or `:*`, reaches every port.

## Rejected options
- Use the permission warnings as a sign of more access: the text is translated (M3), has no id, and drops the hosts above three (M2, M3). It could not change the words either: every block that is not `full` already says it may reach more.
- Keep a "none" sentence for an extension with no pattern: that is D1, a false all-clear; AI Runtime Monitor gave exactly this.
- Read the other extension's manifest to see its content scripts: Chrome gives an extension no such access that we found, and a fetch would break INV-1.
- Count an open local file or `blob:` page as reached: another extension's file access and the page's creator are not visible to us, so the count could be too high.
- List the schemes that make a count doubtful: one we did not think of would give a false exact count. That happened in round 2, which named only `file:`.
- Ask `isAllowedFileSchemeAccess()` and trust a tab with no address when it answers yes (round 2): such a tab can still be a `blob:` page (M6). With every such tab in doubt, the answer changes nothing, so the call is gone.
- Ask for the `tabs` permission, which would show these addresses: the owner decided against it (CR-6).
- Treat every `chrome-extension:` page as closed (the rule until CR-6): it can be the named extension's own page, which it can read, or hold a website in a frame. Whether Chrome lets another extension read that frame is not verified.
- Find our own page with `runtime.getContexts`: as far as we know it needs a newer Chrome than `minimum_chrome_version` 111 (not looked up). `getCurrent()` misses only a second tab of our own whose address is hidden, which then reads "at least".
- Treat a long list of patterns as `full`: the count would claim to be exact with sites still hidden.

## Consequences
- Easy: one test on the patterns and one on the open tabs decide the state, and a new Chrome gap defaults to the cautious words.
- Hard: an extension that truly reaches nothing, or only uses `activeTab`, also reads "partly known". That is accepted: overstated doubt is safer than a false "none".
- Hard: an exact count may not be possible for AI Runtime Monitor; the popup counts what `hostPermissions` holds.
- Hard: while a tab we cannot judge is open, even an extension with `<all_urls>` reads "partly known", "at least {n}". If M6 is right, one New Tab or settings page is enough, so in daily use the exact count will be rare. R15 and E6 now say so, and the owner chose it (CR-6). T-022 prints what Chrome shows for a New Tab page.
- `full` makes the count exact over all open tabs, as far as Chrome's permissions go (G7). The sensitive count is not exact: our list of sensitive sites is incomplete, so every empty heading says "on our list" (CR-5, R29).
- M1 is confirmed in Chrome for Testing 147 (CR-2): an extension with only content script sites gives `hostPermissions: []`. The fixture holds that record, and `tests/e2e/real-chrome.test.js` fails if Chrome reports something else. The owner's own AI Runtime Monitor is compared in E13.
- To reverse: if Chrome starts to report content script hosts, change the one function that decides the state.
