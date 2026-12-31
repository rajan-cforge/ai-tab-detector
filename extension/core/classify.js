import chatbotVendors from "../data/chatbot-vendors.js";
import restrictedPages from "../data/restricted-pages.js";
import {checkability} from "./checkable.js";
import {matchHost} from "./match.js";
import {isWeb, tabHost} from "./url.js";

const GROUPS = ["app", "enabled", "chatbot"];
const STRENGTH = {list: 0, marker: 1, traffic: 2};

// Each vendor rule id with the finding it proves.
const VENDOR_FINDINGS = new Map(chatbotVendors.vendors.flatMap((vendor) =>
  vendor.rules.map((rule) => [rule.id, {
    subject: vendor.id,
    rule: rule.id,
    how: rule.kind === "request" ? "traffic" : "marker",
    group: "chatbot",
    proves: vendor.proves,
  }])));

// What one piece of stored evidence proves, or null for a rule that is not shipped
// or a host marker seen on another host.
function evidenceFinding(ruleId, hostRule) {
  if (hostRule && hostRule.markers.some((marker) => marker.id === ruleId)) {
    return {subject: hostRule.id, rule: ruleId, how: "marker", group: hostRule.group};
  }
  return VENDOR_FINDINGS.get(ruleId) || null;
}

// Equal strength is settled by rule id, so the order of the evidence never matters.
function isStronger(a, b) {
  return a.how === b.how ? a.rule < b.rule : STRENGTH[a.how] > STRENGTH[b.how];
}

function compareFindings(a, b) {
  return GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || (a.subject < b.subject ? -1 : 1);
}

// One finding per subject, the strongest, in group order and then by subject id.
function findingsOf(tab, record, hostIndex) {
  const where = tabHost(tab);
  const hostRule = isWeb(where) ? matchHost(hostIndex, where) : null;
  const found = record ? record.evidence.map((each) => evidenceFinding(each.rule, hostRule)) : [];
  if (hostRule) {
    found.push({subject: hostRule.id, rule: hostRule.id, how: "list", group: hostRule.group});
  }
  const strongest = new Map();
  for (const finding of found.filter(Boolean)) {
    const other = strongest.get(finding.subject);
    if (!other || isStronger(finding, other)) {
      strongest.set(finding.subject, finding);
    }
  }
  return [...strongest.values()].sort(compareFindings);
}

// The one bucket of a tab and why (ARCHITECTURE.md, step 7). `record` is the tab's
// stored evidence or undefined; `data.hostIndex` comes from buildHostIndex.
export function classifyTab(tab, record, data) {
  const findings = findingsOf(tab, record, data.hostIndex);
  if (findings.length > 0) {
    const [primary] = findings;
    return {tabId: tab.id, bucket: "ai", group: primary.group, primary, findings};
  }
  const reason = checkability(tab, restrictedPages);
  if (reason !== "ok") {
    return {tabId: tab.id, bucket: "cantCheck", reason, findings};
  }
  const checked = Boolean(record && record.checked);
  return {tabId: tab.id, bucket: checked ? "noFinding" : "notChecked", findings};
}
