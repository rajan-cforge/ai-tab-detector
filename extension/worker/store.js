import {recordKey} from "../core/summary.js";

const CHECK_KEY = "check";
const TAB_PREFIX = recordKey("");
const NO_RECORD = {gen: 0, checked: false, failed: false, evidence: []};
const NO_CHECK = {state: "idle", done: 0, total: 0, failed: 0, startedAt: 0, updatedAt: 0};

const isTabKey = (key) => key.startsWith(TAB_PREFIX);

// The only writer of session storage: one record per tab, with no address or title,
// and one record for the progress of "Check all tabs".
export function createStore(session) {
  let chain = Promise.resolve();
  // Requests and page checks can end after their tab closed. Chrome does not use a
  // tab id twice in a session, so a closed tab never gets a record again.
  const closed = new Set();

  // Every read and write waits for the ones before it, so no write is lost and no
  // read is behind; a failed one stops only itself.
  function inTurn(work) {
    const done = chain.then(work);
    chain = done.catch(() => null);
    return done;
  }

  async function read(key, missing) {
    const found = await session.get(key);
    return found[key] || missing;
  }

  function get(tabId) {
    return inTurn(() => read(recordKey(tabId), NO_RECORD));
  }

  // `fn` gets the value and returns the next one, or the same one to write nothing.
  function change(key, missing, fn) {
    return inTurn(async () => {
      const value = await read(key, missing);
      const next = fn(value);
      if (next !== value) {
        await session.set({[key]: next});
      }
      return next;
    });
  }

  function update(tabId, fn) {
    return change(recordKey(tabId), NO_RECORD,
      (record) => (closed.has(tabId) ? record : fn(record)));
  }

  function all() {
    return inTurn(async () => {
      const stored = await session.get(null);
      const records = Object.entries(stored).filter(([key]) => isTabKey(key));
      return {records: Object.fromEntries(records), check: stored[CHECK_KEY] || NO_CHECK};
    });
  }

  function remove(tabId) {
    closed.add(tabId);
    return inTurn(() => session.remove(recordKey(tabId)));
  }

  // Drops the records of tabs that closed while the worker was stopped.
  function reconcile(openTabIds) {
    return inTurn(async () => {
      const open = new Set(openTabIds.map(recordKey));
      const stored = Object.keys(await session.get(null));
      const gone = stored.filter((key) => isTabKey(key) && !open.has(key));
      if (gone.length > 0) {
        await session.remove(gone);
      }
    });
  }

  function getCheck() {
    return inTurn(() => read(CHECK_KEY, NO_CHECK));
  }

  function setCheck(value) {
    return inTurn(() => session.set({[CHECK_KEY]: value}));
  }

  function updateCheck(fn) {
    return change(CHECK_KEY, NO_CHECK, fn);
  }

  return {get, all, update, remove, reconcile, getCheck, setCheck, updateCheck};
}
