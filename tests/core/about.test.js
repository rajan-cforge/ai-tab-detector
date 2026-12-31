import assert from "node:assert/strict";
import {test} from "node:test";
import {buildAboutModel} from "../../extension/core/about.js";
import aiExtensions from "../../extension/data/ai-extensions.js";
import aiHosts from "../../extension/data/ai-hosts.js";
import chatbotVendors from "../../extension/data/chatbot-vendors.js";
import chromeAi from "../../extension/data/chrome-ai.js";
import googleSearch from "../../extension/data/google-search-domains.js";
import permissions from "../../extension/data/permissions.js";
import restrictedPages from "../../extension/data/restricted-pages.js";
import sensitiveSites from "../../extension/data/sensitive-sites.js";
import words from "../../extension/data/words.js";
import {read} from "../support/strip.js";

const manifest = JSON.parse(read("extension/manifest.json"));
const manifestPermissions = [...manifest.permissions, ...manifest.host_permissions];
const data = {chromeAi, permissions};

const build = (input) => buildAboutModel({data, words, manifestPermissions, ...input});

test("E7 the browser row names every feature with its sources and the not-checked words", () => {
  const {browserRow} = build();
  assert.equal(browserRow.header, "BUILT INTO CHROME ITSELF");
  assert.ok(browserRow.text.startsWith(
    "Chrome has its own AI features, apart from any tab: Gemini in Chrome, Help me write, "));
  assert.ok(browserRow.text.endsWith(". On or off in this profile: not checked. "
    + "Chrome gives extensions no way we found to see this."));
  assert.equal(browserRow.sources.length, 12);
  for (const [index, {name, urls}] of browserRow.sources.entries()) {
    assert.equal(name, chromeAi.features[index].name);
    assert.ok(browserRow.text.includes(name), name);
    assert.ok(urls.length > 0 && urls.every((url) => url.startsWith("https://")), name);
  }
});

test("E7 the about model has the three how-known keys and five permission sentences", () => {
  const {about} = build();
  assert.deepEqual(about.howKnown, [
    {name: "Known from a sourced list", key: "the tab's address is on our list of AI sites."},
    {name: "Seen in this tab's traffic", key: "the tab contacted a listed AI or chat vendor."},
    {
      name: "Sourced marker seen in the page",
      key: "a marker is a name or tag that a known vendor's code leaves in a page; we found one "
        + "and keep only the rule's name.",
    },
  ]);
  assert.deepEqual(about.noFinding, words.s1.noFinding.sentences);
  assert.deepEqual(about.permissions.map((each) => each.permission),
    ["webRequest", "scripting", "management", "storage", "<all_urls>"]);
  for (const {permission, sentence} of about.permissions) {
    assert.equal(sentence, permissions.own[permission]);
  }
  assert.equal(about.lastLine,
    "Nothing leaves your browser: this extension makes no network calls of its own.");
});

test("E11 the list date shown equals the data date", () => {
  assert.equal(build().about.line, "About these answers · Lists dated " + chromeAi.date);
  // One date is shown for all the lists, so they must share it.
  const lists = [aiExtensions, aiHosts, chatbotVendors, googleSearch, restrictedPages,
    sensitiveSites];
  for (const list of lists) {
    assert.equal(list.date, chromeAi.date);
  }
  const newer = {...data, chromeAi: {...chromeAi, date: "2027-01-31"}};
  assert.equal(build({data: newer}).about.line, "About these answers · Lists dated 2027-01-31");
});
