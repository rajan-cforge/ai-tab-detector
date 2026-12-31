import assert from "node:assert/strict";
import {test} from "node:test";
import {classifyTab} from "../../extension/core/classify.js";
import {buildHostIndex} from "../../extension/core/match.js";
import {recordKey, summarise} from "../../extension/core/summary.js";
import {tabHost} from "../../extension/core/url.js";
import aiHosts from "../../extension/data/ai-hosts.js";
import {tab, twentyTabs} from "../support/tabs.js";

const data = {hostIndex: buildHostIndex(aiHosts.rules)};

test("E2 the host of a tab is lower case, without a trailing dot", () => {
  assert.deepEqual(tabHost(tab(1, "https://ChatGPT.com./c/1?q=secret")),
    {scheme: "https", host: "chatgpt.com", port: "", path: "/c/1"});
  assert.deepEqual(tabHost(tab(1, "http://localhost:3000/")),
    {scheme: "http", host: "localhost", port: "3000", path: "/"});
  assert.deepEqual(tabHost(tab(1, "chrome://extensions/")),
    {scheme: "chrome", host: "extensions", port: "", path: "/"});
});

test("E2 a tab still loading is read from its pending address", () => {
  assert.equal(tabHost({id: 1, url: "", pendingUrl: "https://claude.ai/new"}).host, "claude.ai");
});

test("E2 a tab with no readable address has no host", () => {
  assert.equal(tabHost({id: 1}), null);
  assert.equal(tabHost(tab(1, "")), null);
  assert.equal(tabHost(tab(1, "not an address")), null);
});

test("E2 a listed address is an AI tab known from the list", () => {
  const finding = {subject: "host:chatgpt.com", rule: "host:chatgpt.com", how: "list",
    group: "app"};
  assert.deepEqual(classifyTab(tab(1, "https://www.chatgpt.com/"), undefined, data),
    {tabId: 1, bucket: "ai", group: "app", primary: finding, findings: [finding]});
  const asleep = tab(2, "https://claude.ai/chat/1", {discarded: true, status: "unloaded"});
  assert.equal(classifyTab(asleep, undefined, data).bucket, "ai");
});

test("E2 only the real host of an address decides the list answer", () => {
  const bucketOf = (url) => classifyTab(tab(1, url), undefined, data).bucket;
  assert.equal(bucketOf("https://chatgpt.com@evil.example/"), "notChecked");
  assert.equal(bucketOf("https://chatgpt.com:443@evil.example:8443/chatgpt.com"), "notChecked");
  assert.equal(bucketOf("https://user@CHATGPT.com.:8443/c/1"), "ai");
});

test("E2 an unlisted, unreadable or non-web address has no list answer", () => {
  const unlisted = [
    "https://example.com/?next=https://chatgpt.com/",
    "https://notchatgpt.com/",
  ];
  for (const url of unlisted) {
    assert.deepEqual(classifyTab(tab(1, url), undefined, data),
      {tabId: 1, bucket: "notChecked", findings: []});
  }
  const restricted = {tabId: 1, bucket: "cantCheck", reason: "restricted", findings: []};
  for (const url of ["file://chatgpt.com/notes.txt", "chrome://extensions/", ""]) {
    assert.deepEqual(classifyTab(tab(1, url), undefined, data), restricted);
  }
  assert.deepEqual(classifyTab({id: 1}, undefined, data), restricted);
});

const countsOf = (tabs, records) => {
  const {byTab, ...counts} = summarise(tabs, records, data);
  assert.equal(Object.keys(byTab).length, tabs.length);
  return counts;
};

test("E1 20 tabs with 3 on listed hosts count 3 AI tabs", () => {
  assert.deepEqual(countsOf(twentyTabs(), {}), {
    total: 20, ai: 3, noFinding: 0, notChecked: 15,
    cantCheck: {asleep: 0, restricted: 2}, failed: 0,
  });
  assert.deepEqual(countsOf([], {}), {
    total: 0, ai: 0, noFinding: 0, notChecked: 0,
    cantCheck: {asleep: 0, restricted: 0}, failed: 0,
  });
});

test("E5 a stored record marks its tab as checked in the summary", () => {
  const records = {
    [recordKey(4)]: {gen: 0, checked: true, failed: false, evidence: []},
    [recordKey(5)]: {gen: 0, checked: false, failed: true, evidence: []},
    [recordKey(999)]: {gen: 0, checked: true, failed: false, evidence: []},
  };
  assert.equal(recordKey(4), "t:4");
  const counts = countsOf(twentyTabs(), records);
  assert.deepEqual([counts.noFinding, counts.notChecked, counts.failed], [1, 14, 1]);
});

test("E7 the same tabs in another order give the same summary", () => {
  assert.deepEqual(summarise(twentyTabs().reverse(), {}, data), summarise(twentyTabs(), {}, data));
});
