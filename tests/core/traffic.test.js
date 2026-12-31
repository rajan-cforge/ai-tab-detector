import assert from "node:assert/strict";
import {test} from "node:test";
import {buildRequestIndex, matchRequest} from "../../extension/core/traffic.js";
import chatbotVendors from "../../extension/data/chatbot-vendors.js";

const index = buildRequestIndex(chatbotVendors.vendors);
const MESSENGER = "google-dialogflow/req/www.gstatic.com/dialogflow-console/fast/df-messenger/";

test("E5 a shared host matches only with its path", () => {
  const at = (path) => matchRequest(index, "https://www.gstatic.com" + path);
  assert.deepEqual(at("/dialogflow-console/fast/df-messenger/prod/v1/df-messenger.js"),
    [MESSENGER]);
  assert.deepEqual(at("/"), []);
  assert.deepEqual(at("/images/logo.png"), []);
  assert.deepEqual(at("/x/dialogflow-console/fast/df-messenger/a.js"), []);
  assert.deepEqual(at("/?next=/dialogflow-console/fast/df-messenger/"), []);
  assert.deepEqual(at("/dialogflow-console/fast/df-messenger/../../../x.js"), []);
  assert.deepEqual(matchRequest(index,
    "https://example.com/dialogflow-console/fast/df-messenger/a.js"), []);
});

test("E5 a host rule matches its host and no look-alike", () => {
  const hit = ["intercom/req/widget.intercom.io"];
  assert.deepEqual(matchRequest(index, "https://WIDGET.intercom.io.:8443/widget/x?y#z"), hit);
  assert.deepEqual(matchRequest(index, "wss://widget.intercom.io/socket"), hit);
  for (const host of ["a.widget.intercom.io", "intercom.io", "xwidget.intercom.io",
    "widget.intercom.io.evil.example", "widget.intercom.io@evil.example"]) {
    assert.deepEqual(matchRequest(index, "https://" + host + "/"), [], host);
  }
});

test("E5 a host-suffix rule matches on a label boundary", () => {
  const hit = ["qualified/req/*.qualified.com"];
  assert.deepEqual(matchRequest(index, "https://js.qualified.com/qualified.js"), hit);
  assert.deepEqual(matchRequest(index, "https://a.b.qualified.com/"), hit);
  assert.deepEqual(matchRequest(index, "https://unqualified.com/"), []);
});

test("E5 one request can match more than one rule", () => {
  const rule = (id, match, host, path) => ({id, kind: "request", match, host, path});
  const own = buildRequestIndex([
    {rules: [rule("a", "host", "cdn.x.example"), rule("b", "host-suffix", "x.example")]},
    {rules: [rule("c", "host-path", "cdn.x.example", "/w/"), {id: "d", kind: "marker"}]},
  ]);
  assert.deepEqual(matchRequest(own, "https://cdn.x.example/w/1.js"), ["a", "c", "b"]);
  assert.deepEqual(matchRequest(own, "https://cdn.x.example/v/1.js"), ["a", "b"]);
});

test("E5 an address that does not parse matches nothing", () => {
  for (const url of ["", "widget.intercom.io", "https://", "data:text/plain,x", undefined]) {
    assert.deepEqual(matchRequest(index, url), [], String(url));
  }
});

test("E5 100000 request matches in under 1 second", () => {
  const urls = [
    "https://widget.intercom.io/widget/abc123",
    "https://www.gstatic.com/dialogflow-console/fast/df-messenger/prod/v1/df-messenger.js",
    "https://a.b.c.d.e.example.com/assets/app.js?v=12345&token=abcdef",
    "https://js.qualified.com/qualified.js",
  ];
  let hits = 0;
  const start = performance.now();
  for (let turn = 0; turn < 100000; turn += 1) {
    hits += matchRequest(index, urls[turn % urls.length]).length;
  }
  const spent = performance.now() - start;
  assert.equal(hits, 75000);
  assert.ok(spent < 1000, spent + " ms");
});
