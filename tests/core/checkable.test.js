import assert from "node:assert/strict";
import {test} from "node:test";
import {checkability, isStale, STALE_MS} from "../../extension/core/checkable.js";
import restricted from "../../extension/data/restricted-pages.js";
import {tab} from "../support/tabs.js";

const stateOf = (url, extra) => checkability(tab(1, url, extra), restricted);

test("E4 a page is restricted by its scheme, host or missing address", () => {
  const addresses = ["", "not an address", "chrome://settings/", "chrome-extension://abc/page.html",
    "file:///tmp/a.html", "about:blank", "data:text/html,x", "blob:https://example.com/1",
    "filesystem:https://example.com/temporary/a", "devtools://devtools/x",
    "https://chromewebstore.google.com/", "https://CHROMEWEBSTORE.google.com.:443/detail/x"];
  for (const url of addresses) {
    assert.equal(stateOf(url), "restricted", url);
  }
  assert.equal(checkability({id: 1}, restricted), "restricted");
  for (const url of ["https://example.com/", "http://localhost:3000/",
    "https://chromewebstore.google.com.evil.example/", "https://x.example/?u=chrome://settings"]) {
    assert.equal(stateOf(url), "ok", url);
  }
});

test("E4 a tab is asleep when discarded, frozen or unloaded", () => {
  const url = "https://example.com/";
  for (const extra of [{discarded: true}, {frozen: true}, {status: "unloaded"}]) {
    assert.equal(stateOf(url, extra), "asleep");
  }
  assert.equal(stateOf(url, {status: "loading"}), "ok");
  // Waking a restricted page would not make it readable.
  assert.equal(stateOf("chrome://settings/", {discarded: true}), "restricted");
});

test("E4 a running check is stale only after 5 seconds without progress", () => {
  const now = 1000000;
  const check = (state, idle) => ({state, startedAt: now - 18000, updatedAt: now - idle});
  assert.equal(STALE_MS, 5000);
  assert.equal(isStale(check("running", 1000), now), false);
  assert.equal(isStale(check("running", 5000), now), false);
  assert.equal(isStale(check("running", 5001), now), true);
  assert.equal(isStale(check("done", 60000), now), false);
  assert.equal(isStale(check("idle", 60000), now), false);
});
