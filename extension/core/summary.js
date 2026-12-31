import {classifyTab} from "./classify.js";

// The key of a tab's record in session storage.
export function recordKey(tabId) {
  return "t:" + tabId;
}

// The counts behind the badge and the tiles, and each tab's answer by tab id.
// `records` is session storage as read. `failed` is the part of `notChecked` whose
// last page check failed.
export function summarise(tabs, records, data) {
  const summary = {
    total: tabs.length,
    ai: 0,
    noFinding: 0,
    notChecked: 0,
    cantCheck: {asleep: 0, restricted: 0},
    failed: 0,
    byTab: {},
  };
  for (const tab of tabs) {
    const record = records[recordKey(tab.id)];
    const answer = classifyTab(tab, record, data);
    summary.byTab[tab.id] = answer;
    if (answer.bucket === "cantCheck") {
      summary.cantCheck[answer.reason] += 1;
    } else {
      summary[answer.bucket] += 1;
    }
    if (answer.bucket === "notChecked" && record && record.failed) {
      summary.failed += 1;
    }
  }
  return summary;
}
