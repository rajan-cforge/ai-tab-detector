# Idea brief: AI Tab Detector

## Problem
The owner keeps 60 to 100+ Chrome tabs open and cannot tell which ones have AI in them: a full AI app, AI built into the site (Gemini in Gmail), an embedded chatbot, AI built into the browser, or an AI extension that can reach the tab. Version 1 left too many tabs "unknown", missed the hosts in X3, X4, X5 and X7, looked too plain to notice, and answered "AI extension access: yes" without saying what that means.

## User
The owner, on their own Chrome profile with 60 to 100+ tabs open, including banking, email and cloud-console tabs. No separate buyer.

## Load-bearing decision
**How a tab gets its answer, and when.** Three ways of knowing, the three the seed allows, combined:

1. **Sourced list** of AI app hosts and AI-enabled hosts, matched against the tab's address. Needs no page access and no click. Applies to every open tab, including tabs open before the extension started.
2. **This tab's traffic**: a request to a host in a sourced list of AI and chatbot vendors, observed, never blocked. Applies to tabs loaded after the extension starts.
3. **Sourced page marker**: a marker check that returns rule ids only. It runs by itself on every tab that loads after the extension starts, and once on all open tabs when the owner presses the one "Check all tabs" button.

Alternative A (rejected): list and traffic only.
- X1 to X5, X7: answered by list entries. X6: answered by traffic. X8, X9: answered.
- Cannot answer: the ask's "all sites that have AI chatbots enabled" on an unlisted host where no traffic was seen, and X10 for unlisted tabs that were open before the extension started; their traffic is already gone, so they stay "not checked" for good.
- permissions: `webRequest`, `management`, `tabs`; host_permissions: `<all_urls>`. ASSUMPTION: stage 2 confirms each against Chrome's documentation.

Alternative B (chosen): list, traffic and page markers.
- X1 to X5, X7: answered by sourced list entries, shown with no click; a page marker or traffic seen later upgrades how it is known.
- X6 and unlisted chatbot sites: answered by traffic, or by a page marker with no click on tabs loaded after the extension starts.
- X10: the one button runs the marker check on every open tab.
- permissions: `webRequest`, `scripting`, `management`, `tabs`; host_permissions: `<all_urls>`. ASSUMPTION: stage 2 confirms each against Chrome's documentation, including whether `tabs` is still needed once `<all_urls>` is held and whether `scripting` can run the check in a tab that was open before the extension started without a reload. If `tabs` is not needed it is dropped.
- Chosen because the marker check covers unlisted sites and pre-existing tabs. B costs one permission more than A (`scripting`); that is the fewest that answers X10 and the ask's "all sites".

**When the owner must act:** never, for a tab opened or loaded after the extension starts. The button exists only for tabs that were already open (X10).

**Coverage beyond the owner's examples** ("and so on", "even banking sites"): the lists are data, not the fourteen example hosts. ASSUMPTION: stage 2 builds, each entry with a public source link, a list of at least 100 AI app and AI-enabled hosts and a list of at least 20 chatbot vendors with their request hosts and page markers. A bank that embeds a listed vendor's chatbot is tagged by traffic or marker and the vendor is named. Coverage stops at the lists: a site whose AI is served from its own domain, is not listed and shows no listed marker gets "no finding", never "no AI".

**AI built into the browser itself:** shown as one browser-level row at the top of the popup, not per tab, because it belongs to no tab. The row names Chrome's built-in AI features from a sourced list entry. Whether a feature is switched on in this profile is shown as "not checked". ASSUMPTION: no extension API reports that state; stage 2 confirms against Chrome's documentation and, if an API exists, the row uses it.

## Examples
- X1: chatgpt.com, claude.ai and gemini.google.com show as AI apps, from sourced list entries, with no click. ASSUMPTION: stage 2 finds the public source for each entry.
- X2: cursor.com, lovable.dev and replit.com show as AI apps, from sourced list entries, with no click.
- X4: mail.google.com shows as AI-enabled, naming Gemini, from a sourced list entry matched on the tab's host, with no click. A Gemini marker seen in the page upgrades how it is known.
- X5: photos.google.com shows as AI-enabled, naming its built-in AI features, from a sourced list entry matched on the tab's host, with no click.
- X6: www.intercom.com shows as a site with an AI chatbot, vendor Intercom, from a request to an Intercom messenger host seen in this tab's traffic or an Intercom marker seen in the page; the vendor name comes from the matching rule. ASSUMPTION: the host name, the marker and their public Intercom source are found in stage 2.
- X7: aistudio.google.com, platform.claude.com, claude.com and auth.openai.com show as AI apps, from sourced list entries, with no click.
- X8: for each AI extension, the popup says in plain words what it may do (for example "can read and change what is on the page"), on how many of the open tabs, and which of those tabs are sensitive, grouped as banking, email, cloud consoles and local development servers, each from a sourced category list. It reads the extension's permissions through `chrome.management`. No bare "yes".
- X9: the top of the popup shows a summary: count of AI tabs, tabs with no finding, and tabs not checked. AI tabs stand out at a glance at any tab count. Tabs with no finding are folded into one line, not listed one by one.
- X10: a tab that was open before the extension started gets its list answer at once, with no click. One button, "Check all tabs", runs the marker check on all such tabs together; after it no tab reads "not checked", except a page Chrome forbids extensions to read, which says so.

## Invariants
- INV-1: the extension source has no `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon` or `EventSource` call (checked by a static scan of the JS files).
- INV-2: the manifest has no `declarativeNetRequest` and no `webRequestBlocking`; no listener cancels, redirects or modifies a request (checked by a static scan of the manifest and JS files).
- INV-3: every list entry, traffic rule, page marker and sensitive-site category is data with a non-empty public source URL (checked by a test over the rule files).
- INV-4: no label in the popup says "no AI" or "non-AI"; a tab without a finding reads "no finding" or "not checked" (checked by a test over the popup's label set).
- INV-5: the same input yields the same classification (checked by a test that feeds the classifier the same recorded input twice and compares outputs).
- INV-6: code run in a page returns rule ids only, never page text or field values; nothing a user types or reads is stored; findings are keyed by tab id and no history of visited sites is kept (checked by a test over the marker check's return value and a static scan of storage calls).
- INV-7: every finding carries exactly one of three how-known values: seen in this tab's traffic, known from a sourced list, sourced marker seen in the page (checked by a test over the classifier's output).
- INV-8: every entry in the manifest's `permissions` and `host_permissions` has a plain-words explanation in the popup's data (checked by a test comparing the manifest to the explanation table).

## Non-goals
- Not a blocker: it never stops, changes or redirects a request or a page.
- Not a history product: it keeps no record of which sites were visited or when.
- Not a recommender: it does not suggest AI tools.
- Not a judge of risk: it says what an AI extension may reach, not whether that is safe.

## Kill criteria
- Any of the fourteen hosts named in X1 to X7 has no rule that stage 2 can source with a public link and that the chosen permissions can evaluate.
- Chrome's documentation for `chrome.management.getAll()` does not show that it returns other extensions' permissions and host permissions, so X8 cannot be answered (observed in stage 2 on that documentation page).
- Chrome's documentation shows that an extension cannot run the marker check, without the owner's action, on tabs loaded after it starts, or cannot run it on already-open tabs from one button; then X10 and the no-click promise fail (observed in stage 2).
- Stage 2 cannot source at least 100 AI hosts and 20 chatbot vendors with public links, so coverage beyond the owner's examples is not real.
- An existing free extension already answers X1 to X10 on the owner's profile (observed in stage 2 by its store listing and a check against the examples).
