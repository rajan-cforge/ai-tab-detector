// The recorded 100-tab window of 03-end-state.md E2, input (a): every tab is
// older than the extension and none has been checked.
import {recordKey} from "../../extension/core/summary.js";
import {tab} from "../support/tabs.js";

export const ELEVEN = [
  "https://chatgpt.com/c/1",
  "https://claude.ai/new",
  "https://gemini.google.com/app",
  "https://cursor.com/dashboard",
  "https://lovable.dev/projects/1",
  "https://replit.com/~",
  "https://app.useorigin.com/home",
  "https://aistudio.google.com/prompts/new_chat",
  "https://platform.claude.com/workspaces",
  "https://claude.com/product/overview",
  "https://auth.openai.com/log-in",
];
export const GMAIL = "https://mail.google.com/mail/u/0/";
export const PHOTOS = "https://photos.google.com/";

const RESTRICTED = [
  "chrome://extensions/",
  "https://chromewebstore.google.com/category/extensions",
  "file:///Users/owner/notes.txt",
  "about:blank",
];
const ASLEEP = [
  {discarded: true, status: "unloaded"},
  {discarded: true},
  {frozen: true},
  {status: "unloaded"},
  {frozen: true, status: "unloaded"},
];

// Tab ids: 1-11 the eleven, 12 Gmail, 13 Photos, 14-17 restricted, 18-22 asleep,
// 23-100 the 78 other unlisted tabs.
export function hundredTabs() {
  const tabs = [...ELEVEN, GMAIL, PHOTOS, ...RESTRICTED].map((url, index) => tab(index + 1, url));
  for (const extra of ASLEEP) {
    const id = tabs.length + 1;
    tabs.push(tab(id, "https://asleep" + id + ".example/", extra));
  }
  while (tabs.length < 100) {
    const id = tabs.length + 1;
    tabs.push(tab(id, "https://site" + id + ".example/page?id=" + id));
  }
  return tabs;
}

export function record(...evidence) {
  return {gen: 1, checked: true, failed: false, evidence};
}

// Input (b): the 78 other tabs checked, with no rule matched.
export function checkedRecords() {
  const records = {};
  for (let id = 23; id <= 100; id += 1) {
    records[recordKey(id)] = record();
  }
  return records;
}
