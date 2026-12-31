import assert from "node:assert/strict";
import {test} from "node:test";
import aiExtensions from "../../extension/data/ai-extensions.js";
import aiHosts from "../../extension/data/ai-hosts.js";
import chatbotVendors from "../../extension/data/chatbot-vendors.js";
import chromeAi from "../../extension/data/chrome-ai.js";
import googleSearch from "../../extension/data/google-search-domains.js";
import restricted from "../../extension/data/restricted-pages.js";
import sensitive from "../../extension/data/sensitive-sites.js";

// Every entry that must carry a source, as [name, address]. A later data task
// adds its file here.
const sourced = [
  ...aiHosts.rules.map((rule) => [rule.id, rule.source]),
  ...aiHosts.rules.flatMap((rule) => rule.markers.map((marker) => [marker.id, marker.source])),
  ...chatbotVendors.vendors.map((vendor) => [vendor.id, vendor.aiSource]),
  ...chatbotVendors.vendors.flatMap((vendor) => vendor.rules.map((rule) => [rule.id, rule.source])),
  ...chatbotVendors.siteSetNames.map((row) => ["site-set " + row.value, row.source]),
  ["google-search-domains source", googleSearch.source],
  ...googleSearch.rules.map((rule) => [rule.id, rule.source]),
  ...restricted.schemes.map((row) => ["scheme " + row.scheme, row.source]),
  ...restricted.hosts.map((row) => ["host " + row.host, row.source]),
  ["no address", restricted.noAddress.source],
  ...aiExtensions.extensions.map((row) => [row.id, row.source]),
  ["name keywords", aiExtensions.nameMatch.source],
  ...sensitive.categories.map((category) => [category.id, category.source]),
  ...sensitive.categories.flatMap((category) =>
    category.entries.map((entry) => [entry.pattern, entry.source])),
  ...chromeAi.features.flatMap((feature) =>
    (feature.sources.length > 0 ? feature.sources : [""]).map((source) => [feature.id, source])),
];

const ADDRESS = /^https:\/\/[^\s/]+\.[^\s]+$/;

function unsourced(entries) {
  return entries
    .filter(([, source]) => typeof source !== "string" || !ADDRESS.test(source))
    .map(([name]) => name);
}

test("E7 every rule has an https source", () => {
  const bad = [["missing", undefined], ["empty", ""], ["http", "http://example.com/"],
    ["bare", "https://"], ["two", "https://example.com/ ; https://example.org/"]];
  assert.deepEqual(unsourced(bad), bad.map(([name]) => name));
  assert.deepEqual(unsourced([["good", "https://example.com/a"]]), []);

  // 158 host rules, 40 extensions, 110 sensitive sites and 12 browser features at least.
  assert.ok(sourced.length >= 158 + 40 + 110 + 12);
  assert.deepEqual(unsourced(sourced), []);
});
