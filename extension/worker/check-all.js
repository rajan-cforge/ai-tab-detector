import {checkability, isStale} from "../core/checkable.js";
import {runMarkerCheck} from "./marker.js";

// "Check all tabs": runs the page check on every readable, awake tab and writes its
// progress to the store. `data` is {markerRules, restricted}. While another run is
// in progress nothing starts, and the answer is that run's numbers so far.
export async function checkAll(chromeApi, store, data, options = {}) {
  const {concurrency = 20, timeoutMs = 2000, now = Date.now, onProgress = () => {}} = options;
  const tabs = await chromeApi.tabs.query({});
  const waiting = tabs.filter((tab) => checkability(tab, data.restricted) === "ok");
  const total = waiting.length;
  const startedAt = now();
  const first = {state: "running", done: 0, total, failed: 0, startedAt, updatedAt: startedAt};
  const begun = await store.updateCheck((check) =>
    (check.state === "running" && !isStale(check, startedAt) ? check : first));
  if (begun !== first) {
    return {total: begun.total, failed: begun.failed};
  }

  let done = 0;
  let failed = 0;
  let replaced = false;

  // A run that stood still, as while the computer slept, can have been replaced by a
  // new one. It then stops and leaves the new run's progress alone.
  async function save(state) {
    // Taken now: the write waits for its turn, and other tabs can end meanwhile.
    const step = {...first, state, done, failed};
    try {
      await store.updateCheck((check) => {
        replaced = check.startedAt !== startedAt;
        return replaced ? check : {...step, updatedAt: now()};
      });
    } catch {
      // The next step writes the full numbers again.
    }
  }

  async function checkInTurn() {
    while (waiting.length > 0 && !replaced) {
      const {id} = waiting.shift();
      const outcome = await runMarkerCheck(chromeApi, store, id, data.markerRules, timeoutMs)
        .catch(() => "failed");
      done += 1;
      failed += outcome === "failed" ? 1 : 0;
      await save("running");
      onProgress();
    }
  }

  await Promise.all(Array.from({length: concurrency}, checkInTurn));
  await save("done");
  return {total, failed};
}
