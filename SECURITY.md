# Security

## What the extension can reach

AI Tab Detector asks Chrome for `webRequest`, `scripting`, `management`, `storage` and access to all sites (`<all_urls>`). The README says why each is needed. With these, it can see the address and title of every open tab and the hosts each tab contacts, and it can run its marker check inside a page.

What it does with that:
- **No network calls of its own.** It sends nothing anywhere. The test "E10 no network call" in `tests/repo/scan.test.js` refuses any way to send a request in the extension's code.
- **No storage on disk.** Findings live in `chrome.storage.session`, in memory, while Chrome is open. They hold rule names, never page text, addresses or titles.
- **No changes.** It never blocks or changes a request, and never changes or removes another extension.
- **A strict policy for its own pages.** The manifest's `content_security_policy` allows only its own scripts and styles.

## Reporting a problem

Please report a security problem privately, through this repository's "Report a vulnerability" button (GitHub's private vulnerability reporting), not in a public issue. Say what you found, how to reproduce it, and which version you used.

## Supported versions

Only the latest version on the default branch is supported.
