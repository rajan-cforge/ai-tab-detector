# ADR 0001: Language and stack

## Decision
Plain JavaScript ES modules, loaded unpacked from `extension/` as a Manifest V3 extension, with no bundler, no build step and no npm dependency; tests and every other gate run as `node --test` on Node 22 or later. All rules, words and colours are data modules of the form `export default <JSON value>;`, and every step of the data flow is code: no model runs in the product.

Code or model, per step of the data flow in `ARCHITECTURE.md`:

| Step | Code or model | Why |
| --- | --- | --- |
| Host of a tab, list lookup | code | String match against sourced rows |
| Request to vendor rule | code | Host and path match |
| Marker check in the page | code | Name and selector presence |
| Classification, how-known, bucket | code | The seed requires it to be deterministic |
| Restricted or asleep | code | Scheme, host and tab-record table |
| Extension reach, sensitive categories | code | Match-pattern and list match |
| "Looks like an AI extension" | code | Keyword list, labelled as a name match |
| Words shown | code | Fixed strings from `03-screens.md` |

No step needs judgment at run time, and a model would need a network call, which the seed forbids. So there is no `EVALS.md`.

The gate, with no dependency to install, is one command (`factory/ci-command.txt`). Its parts are all tests:
- format and lint: `tests/repo/lint.test.js` (each file passes `node --check`; two-space indent, no tab, no trailing space, final newline, 100 columns outside `data/`; no `var`, no `console.` in `extension/`);
- types: there is no type checker without a dependency; in its place, schema tests over every data file and over each view model's shape (`tests/data/`, `tests/core/`);
- architecture: `tests/repo/boundaries.test.js`;
- security scan: `tests/repo/scan.test.js`, which reads code with comments and strings removed and data by keys and labels (`gates.md`, Scan rules), and from T-016 `tests/repo/secrets.test.js`;
- real host: `tests/e2e/real-chrome.test.js`, from T-022 (below);
- tests and coverage: lines 90%, branches 80%, functions 90% over the files the tests load. Node counts only loaded files, so `tests/repo/boundaries.test.js` "E1 every extension file is loaded by a test" fails when a `.js` file under `extension/` is imported by no test file; a file cannot pass the gate by being left out.

### One test in a real Chrome (CR-2)
CR-2 replaces, for this one test, the earlier rule here that tests need no browser and that every look in a window is MANUAL. "No npm dependencies" stays.

Why no package is needed: Node 22 has `WebSocket` built in, and Chrome's DevTools protocol is JSON over a WebSocket. Node starts Chrome with `--remote-debugging-port=0`, reads the address Chrome prints, opens the tabs and the popup page, and reads the drawn text. The ban on `WebSocket` (INV-1) covers `extension/`, not `tests/`.

Facts, from `praxis/seeds/ai-presence-v2/evidence/real-chrome.test.mjs`:
- Against T-017's snapshot `adf3314`, run by the owner on 2026-12-16 (CR-2): about 5 seconds, Chrome for Testing 147.0.7727.15. An extension with only content script sites gave `hostPermissions: []` and "on none of your 6 open tabs right now" (D1, confirms M1). Two `signin.aws.amazon.com` tabs gave "Cloud consoles · 2 signin.aws.amazon.com" (D2 fixed).
- Run again in this stage with `node --test` on the integration branch, which lacks T-017: it printed `real host: Chrome/147.0.7727.15` and failed both cases in 1.4 seconds, with the D1 sentence and "Cloud consoles · 0 none open now". So the test can fail on both defects.
- The installed Chrome 159 does not load an unpacked extension this way (CR-2). The test needs Chrome for Testing or Chromium: `CHROME_FOR_TESTING`, else Playwright's cache under `~/Library/Caches/ms-playwright/`.

Rules for the test: a throwaway profile in a new temporary folder, removed at the end; never the owner's profile; every host name except 127.0.0.1 mapped to "not found" (`--host-resolver-rules`) and any proxy of the Mac ignored (`--no-proxy-server`), because a proxy would look the names up itself; together they keep every page from being fetched; `--use-mock-keychain`, so Chrome does not ask for the owner's keychain; Chrome's sandbox stays on; Chrome is stopped and the folder removed when a test or the start-up fails; a missing Chrome fails and is named, never skipped. The test "E6 real Chrome runs apart from the owner's" fails when one of these flags or the clean-up is lost.

Sources: `--no-proxy-server` "tells Chrome not to use a Proxy. It overrides any other proxy settings provided." (https://www.chromium.org/developers/design-documents/network-settings/, opened 2026-12-16). That a proxy resolves names itself: https://www.chromium.org/developers/design-documents/network-stack/socks-proxy/ (security review). Not verified: a run on a Mac with a proxy set, and the exact effect of `--use-mock-keychain`, for which no Chromium page was found.

The test covers extension reach only. How the popup looks, and the owner's real extensions, stay with the owner in E13.

## Rejected options
- TypeScript: needs `tsc` or a bundler to produce what Chrome loads; the seed says plain JavaScript modules, no bundler, no npm dependencies (R2). It would have given a real type gate; schema tests stand in for it.
- JSDoc types checked by `tsc --noEmit`: keeps plain JavaScript in `extension/` but adds an npm dev dependency; the seed's "no npm dependencies" has no dev exception.
- ESLint and Prettier: npm dependencies; replaced by `tests/repo/lint.test.js`, which is weaker (no unused-variable or scope analysis).
- Jest, Vitest, Playwright or Puppeteer: npm dependencies, and the seed names `node --test`. Playwright and Puppeteer would drive Chrome with less code of our own; about 60 lines over the DevTools protocol do what this product needs.
- A bundler (esbuild, Rollup, Vite) with a framework popup (React, Preact, Lit): a build step, forbidden by R2; the popup is one column of rows and needs none.
- Data as `.json` files: a module service worker cannot use import assertions or `import()` (P5), and reading a file with `fetch` would break INV-1's scan. Data ships as `.js` modules that a test proves are pure JSON.
- A WebAssembly or Rust matcher: 157 hosts and about 100 request rules are a map lookup; no need, and it would add a build.
- A model or a remote classification service for unlisted sites: breaks "nothing leaves the browser" and "classification is deterministic".
- Node 20: `node --test` there takes no glob argument and has no coverage thresholds; Node 22.22.1 is what this machine has (P7).

## Consequences
- Easy: the folder the owner loads is the source they can read; E1 needs no install step; a rule change is a data edit with a source link.
- Hard: no type checker and a home-made linter, so shape errors are caught only where a schema test looks.
- Hard: from T-022 the full gate needs Chrome for Testing or Chromium on the machine, and the start-up code is ours to maintain if a later Chrome changes its flags.
- Hard: the scans are text matches behind a small comment-and-string stripper, not a parser. They catch the plain mistake, not a determined author; the manifest policy of ADR 0004 is the control that does not depend on them.
- The gate depends on `--experimental-test-coverage`; if a later Node renames it, change the one line in `ci-command.txt` (queued through `INBOX.md`, as that file is locked).
- To reverse: adding TypeScript or a linter later means lifting the seed's no-dependency constraint through a change seed; the module layout does not change.
