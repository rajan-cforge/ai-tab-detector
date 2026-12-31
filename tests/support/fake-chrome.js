// A fake `chrome` for tests. It records every call in `fake.calls`, answers from
// `fake.tabs`, `fake.extensions` and `fake.session`, and lets a test fire events.
// `fake.runScript` replaces running the injected function: it gets the injection
// and returns the page's result, or a promise of it.

function event() {
  const listeners = [];
  const registrations = [];
  return {
    listeners,
    registrations,
    addListener(fn, ...options) {
      listeners.push(fn);
      registrations.push(options);
    },
    fire(...args) {
      return Promise.all(listeners.map((fn) => fn(...args)));
    },
  };
}

function readSession(session, keys) {
  if (keys === null || keys === undefined) {
    return structuredClone(session);
  }
  const found = {};
  for (const key of [].concat(keys)) {
    if (key in session) {
      found[key] = structuredClone(session[key]);
    }
  }
  return found;
}

export function fakeChrome(tabs = []) {
  const fake = {calls: [], tabs, extensions: [], session: {}};
  fake.manifest = {permissions: [], host_permissions: []};
  fake.scriptError = null;
  fake.writeError = null;
  fake.runScript = ({func, args}) => func(...args);
  const call = (name, answer = () => undefined) => async (...args) => {
    fake.calls.push({name, args});
    return answer(...args);
  };
  return {
    fake,
    runtime: {
      id: "fake-extension-id",
      getManifest: () => structuredClone(fake.manifest),
      onInstalled: event(),
      onStartup: event(),
      onMessage: event(),
      sendMessage: call("runtime.sendMessage"),
    },
    tabs: {
      query: call("tabs.query", () => fake.tabs),
      // The normal popup is no tab, so Chrome answers undefined.
      getCurrent: call("tabs.getCurrent"),
      onCreated: event(),
      onUpdated: event(),
      onRemoved: event(),
    },
    action: {
      setBadgeText: call("action.setBadgeText"),
      setBadgeBackgroundColor: call("action.setBadgeBackgroundColor"),
      setBadgeTextColor: call("action.setBadgeTextColor"),
      setIcon: call("action.setIcon"),
      setTitle: call("action.setTitle"),
    },
    storage: {
      session: {
        onChanged: event(),
        get: call("storage.session.get", (keys) => readSession(fake.session, keys)),
        set: call("storage.session.set", (items) => {
          if (fake.writeError) {
            throw fake.writeError;
          }
          Object.assign(fake.session, structuredClone(items));
        }),
        remove: call("storage.session.remove", (keys) => {
          for (const key of [].concat(keys)) {
            delete fake.session[key];
          }
        }),
      },
    },
    webRequest: {onBeforeRequest: event()},
    scripting: {
      executeScript: call("scripting.executeScript", async (injection) => {
        if (fake.scriptError) {
          throw fake.scriptError;
        }
        return [{frameId: 0, result: await fake.runScript(injection)}];
      }),
    },
    management: {getAll: call("management.getAll", () => fake.extensions)},
  };
}

// The calls made to one API name, oldest first.
export function callsTo(chromeApi, name) {
  return chromeApi.fake.calls.filter((call) => call.name === name);
}

// Lets every promise the fake has already answered run to its end.
export function settle() {
  return new Promise((resolve) => setImmediate(resolve));
}
