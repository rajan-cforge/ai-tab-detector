# ADR 0006: Host rules may carry paths, and a site's own settings are not markers

## Decision
A host rule may have `paths`, a list of `{"path", "match"}` with `match` either `exact` or `prefix`; a prefix ends on a segment boundary, so `/maps` covers `/maps` and `/maps/x` but not `/mapsfoo`. On `www.google.com` and the country hosts, Search covers exactly `/` and `/search`, Maps covers the prefix `/maps`, and any other path has no list answer and takes the normal marker check.

A page global ships as a marker only if the vendor's own script creates it or it is the widget's own object. A name that a site assigns as settings, options, configuration or a callback goes to `siteSetNames` with its source, and a test rejects any marker that uses one.

Facts, pages read on 2026-12-16:
- "Ask Maps starts rolling out now in the U.S. and India on Android and iOS, with desktop coming soon" (12 March 2026); "our most capable Gemini models". Whether the web has it today is not confirmed, so the label keeps "may not run on web". https://blog.google/products-and-platforms/products/maps/ask-maps-immersive-navigation/
- Google's Maps help links "Google Maps on your computer" to `https://www.google.com/maps` and its header to `maps.google.com`. https://support.google.com/maps/answer/144349 No page read prints `/maps` on a country host; CR-1 asks for it, and the data says so.
- HubSpot: "The HubSpot script loader on your page will create this object for you" (`HubSpotConversations`); the site sets `hsConversationsSettings`, and `hsConversationsOnReady` is "an optional field you can define on the window object". https://developers.hubspot.com/docs/api/conversation/chat-widget-sdk

## Rejected options
- A regular expression per rule: harder to review and to test than two match kinds, and slow patterns become possible.
- Maps as a special case in `core/match.js`: the seed wants every rule as data with a source.
- Search as a prefix `/search`: it would label help pages under that path with no source for them.
- Keep settings names as weak evidence: there is no "weak" way of knowing (INV-7), and a lone settings object is what tagged ada.cx (D6, unverified).

## Consequences
- Easy: another shared host can be split by path with a data change.
- Hard: some Google pages that had the Search label now read "no finding"; that is the intent of D4.
- Hard: a site that only sets a vendor's settings and loads the widget late is found by traffic, not by marker.
- A path is read from the tab's address on demand and never stored (INV-6).
- To reverse: drop `paths` from a rule and it covers the whole host again.
