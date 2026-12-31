import {markerCheck} from "../page/marker-check.js";

// Where each kind of rule runs (ADR 0002): a page cannot see or intercept a call in
// the isolated world; its globals exist only in its own world. Other kinds do not run.
const WORLDS = {selector: "ISOLATED", global: "MAIN"};

// The page can return anything, so only ids of the rules it was sent are kept, once
// each, and no more items are read than rules were sent.
export function validateMarkerResult(result, sentIds) {
  if (!Array.isArray(result)) {
    return [];
  }
  const sent = new Set(sentIds);
  const kept = new Set();
  const length = Math.min(result.length, sentIds.length);
  for (let index = 0; index < length; index += 1) {
    const item = result[index];
    if (sent.has(item)) {
      kept.add(item);
    }
  }
  return [...kept];
}

// One call in one world, top frame only. Pages get no more of a rule than they need.
async function checkIn(chromeApi, tabId, world, rules) {
  const sent = rules.map(({id, match, value}) => ({id, match, value}));
  const [frame] = await chromeApi.scripting.executeScript({
    target: {tabId},
    func: markerCheck,
    args: [sent],
    world,
  });
  return validateMarkerResult(frame.result, sent.map((rule) => rule.id));
}

async function inTime(work, timeoutMs) {
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("The page check took too long")), timeoutMs);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

// Runs every rule in the page of one tab and stores the answer. "skipped" means that
// nothing was stored: no rule to run, or the tab closed or loaded again meanwhile.
export async function runMarkerCheck(chromeApi, store, tabId, rules, timeoutMs = 2000) {
  const calls = Object.entries(WORLDS)
    .map(([match, world]) => ({world, rules: rules.filter((rule) => rule.match === match)}))
    .filter((call) => call.rules.length > 0);
  if (calls.length === 0) {
    return "skipped";
  }
  const {gen} = await store.get(tabId);
  let found = null;
  try {
    const work = calls.map((call) => checkIn(chromeApi, tabId, call.world, call.rules));
    found = (await inTime(Promise.all(work), timeoutMs)).flat();
  } catch {
    // Chrome refused, the tab closed or the page did not answer: not checked.
  }

  let outcome = "skipped";
  await store.update(tabId, (record) => {
    if (record.gen !== gen) {
      return record;
    }
    if (found === null) {
      outcome = "failed";
      return {...record, checked: false, failed: true};
    }
    outcome = "checked";
    const others = record.evidence.filter((each) => each.how !== "marker");
    const markers = found.map((rule) => ({rule, how: "marker"}));
    return {...record, checked: true, failed: false, evidence: [...others, ...markers]};
  });
  return outcome;
}
