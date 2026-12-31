// Extension reach in a real Chrome for Testing or Chromium, over its DevTools protocol, with
// no package, no network and a throwaway profile (ADR 0001, THREAT-MODEL.md TH-19).
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync} from "node:fs";
import {createServer} from "node:http";
import {homedir, tmpdir} from "node:os";
import {dirname, join} from "node:path";
import {after, test} from "node:test";
import {setTimeout as sleep} from "node:timers/promises";
import {pathToFileURL} from "node:url";
import {MIXED, RUNTIME_MONITOR} from "../fixtures/management.js";
import {root} from "../support/strip.js";

const EVERYWHERE = "AI Everywhere";
const FIXTURES = {
  scripts: {name: RUNTIME_MONITOR.name, content_scripts: [{js: ["empty.js"],
    matches: ["*://claude.ai/*", "*://chatgpt.com/*", "http://localhost:9081/*"]}]},
  aws: {name: "AI Sign-in Reader", host_permissions: ["https://signin.aws.amazon.com/*"]},
  mixed: {name: MIXED.name, host_permissions: MIXED.hostPermissions,
    content_scripts: [{js: ["empty.js"], matches: ["https://other.example/*"]}]},
  everywhere: {name: EVERYWHERE, host_permissions: ["<all_urls>"]},
};
// Chrome starts on the first; about:blank would make every count a minimum (ADR 0005).
const TABS = ["https://signin.aws.amazon.com/", "https://signin.aws.amazon.com/oauth",
  "https://claude.ai/", "https://chatgpt.com/", "https://docs.example.com/a"];
const RESOLVER = "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1";
const REACH = /on the page on (at least )?(\d+) of your (\d+) open tabs/;
const LIMIT = {timeout: 25000};

function findChrome(named = process.env.CHROME_FOR_TESTING) {
  const cache = join(homedir(), "Library/Caches/ms-playwright");
  const builds = (existsSync(cache) ? readdirSync(cache) : [])
    .filter((name) => /^chromium-\d+$/.test(name))
    .sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]))
    .map((name) => join(cache, name, "chrome-mac-arm64/Google Chrome for Testing.app",
      "Contents/MacOS/Google Chrome for Testing"));
  const found = (named ? [named] : builds).find((path) => existsSync(path));
  assert.ok(found && !found.includes("Google Chrome.app"), "MISSING: Chrome for Testing or "
    + "Chromium; set CHROME_FOR_TESTING to its program file. The everyday Google Chrome.app "
    + "does not load an unpacked extension this way.");
  return found;
}

function writeFixtures(work) {
  return Object.entries(FIXTURES).map(([name, manifest]) => {
    const folder = join(work, name);
    mkdirSync(folder);
    writeFileSync(join(folder, "manifest.json"),
      JSON.stringify({manifest_version: 3, version: "0.1.0", ...manifest}));
    writeFileSync(join(folder, "empty.js"), "");
    writeFileSync(join(folder, "page.html"), "<title>Fixture page</title>");
    return folder;
  });
}

const chromeArguments = (work, extensions) => ["--headless=new", "--remote-debugging-port=0",
  "--user-data-dir=" + join(work, "profile"), "--no-first-run", "--no-default-browser-check",
  "--disable-background-networking", "--use-mock-keychain", "--no-proxy-server", RESOLVER,
  "--disable-extensions-except=" + extensions, "--load-extension=" + extensions, TABS[0]];

// The address Chrome prints for its DevTools protocol.
function printedAddress(chrome, limit) {
  return new Promise((resolve, reject) => {
    let text = "";
    const fail = (why) => reject(new Error("Chrome " + why + ": " + text));
    setTimeout(fail, limit, "did not answer").unref();
    chrome.once("error", (error) => fail("did not start, " + error.message));
    chrome.once("exit", () => fail("ended"));
    chrome.stderr.on("data", (data) => {
      text += data;
      const found = /ws:\/\/\S+(?=\s)/.exec(text);
      if (found) {
        resolve(found[0]);
      }
    });
  });
}

// Gives `run` its socket, and a `send` that fails when Chrome goes away.
async function connect(run, address) {
  run.socket = new WebSocket(address);
  await new Promise((resolve, reject) => {
    run.socket.onopen = resolve;
    run.socket.onerror = () => reject(new Error("no connection to " + address));
  });
  const waiting = new Map();
  let last = 0;
  run.socket.onmessage = ({data}) => {
    const answer = JSON.parse(data);
    waiting.get(answer.id)?.(answer);
    waiting.delete(answer.id);
  };
  run.socket.onclose = () =>
    waiting.forEach((settle) => settle({error: {message: "Chrome is gone"}}));
  run.send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    waiting.set(++last, ({error, result}) =>
      (error ? reject(new Error(method + ": " + error.message)) : resolve(result)));
    run.socket.send(JSON.stringify({id: last, method, params, sessionId}));
  });
}

async function poll(read, what) {
  for (let i = 0; i < 100; i++, await sleep(100)) {
    const found = await read();
    if (found) {
      return found;
    }
  }
  return assert.fail("waited in vain for " + what);
}

const targets = async ({send}) => (await send("Target.getTargets")).targetInfos;
const attach = async ({send}, targetId) =>
  (await send("Target.attachToTarget", {targetId, flatten: true})).sessionId;

async function evaluate({send, popup}, expression, sessionId = popup) {
  const {result, exceptionDetails} = await send("Runtime.evaluate",
    {expression, awaitPromise: true, returnByValue: true, userGesture: true}, sessionId);
  assert.ok(!exceptionDetails, expression + ": " + exceptionDetails?.exception?.description);
  return result.value;
}

// Fills `run` as it goes, so that what a failed start leaves behind is known and cleared.
async function startChrome(run, {program, limit = 15000}) {
  try {
    run.work = mkdtempSync(join(tmpdir(), "real-chrome-"));
    const extensions = [join(root, "extension"), ...writeFixtures(run.work)];
    run.chrome = spawn(program, chromeArguments(run.work, extensions),
      {stdio: ["ignore", "ignore", "pipe"]});
    await connect(run, await printedAddress(run.chrome, limit));
    console.log("real host: " + (await run.send("Browser.getVersion")).product);
    for (const url of TABS.slice(1)) {
      await run.send("Target.createTarget", {url});
    }
    const worker = await poll(async () => (await targets(run))
      .find(({url}) => url.endsWith("/worker/service-worker.js")), "the unpacked extension");
    const url = new URL("/popup/popup.html", worker.url).href;
    const {targetId} = await run.send("Target.createTarget", {url});
    run.popup = await attach(run, targetId);
    await poll(() => evaluate(run, "Boolean(document.querySelector('.extension'))"), "the popup");
    return run;
  } catch (error) {
    await stopChrome(run);
    throw error;
  }
}

// A process that never started, or that a signal ended, sends no further "exit".
async function stopChrome({socket, chrome, work}) {
  socket?.close();
  if (chrome?.pid && chrome.exitCode === null && chrome.signalCode === null) {
    const ended = once(chrome, "exit");
    const force = setTimeout(() => chrome.kill("SIGKILL"), 3000);
    chrome.kill();
    await ended;
    clearTimeout(force);
  }
  if (work) {
    rmSync(work, {recursive: true, force: true, maxRetries: 10, retryDelay: 200});
  }
}

// One Chrome for the whole file, started by the first test that needs it.
const shared = {};
let started;
const realChrome = async () => (started ??= startChrome(shared, {program: findChrome()}));
after(() => stopChrome(shared));

const allTabs = (run) => evaluate(run, "chrome.tabs.query({})");
const ownTab = async (run) => (await evaluate(run, "chrome.tabs.getCurrent()")).id;
const isWeb = (url) => /^https?:/.test(url || "");
const blockText = (run, name) => evaluate(run, "[...document.querySelectorAll('.extension')]"
  + ".find((block) => block.querySelector('.extension-name').textContent === "
  + JSON.stringify(name) + ")?.innerText || ''");

// The text of a block once every tab has loaded and it has stayed the same for a while.
async function settledBlock(run, name) {
  let last = "";
  let same = 0;
  return poll(async () => {
    const tabs = await allTabs(run);
    const text = await blockText(run, name);
    const [, , , total = tabs.length] = REACH.exec(text) || [];
    const ready = text && tabs.every((tab) => tab.status === "complete")
      && Number(total) === tabs.length;
    same = ready && text === last ? same + 1 : 0;
    last = text;
    return same >= 3 && text;
  }, "a settled block of " + name);
}

// The drawn reach of the extension that is allowed on every site.
async function everywhere(run) {
  const text = await settledBlock(run, EVERYWHERE);
  const [, least, n] = REACH.exec(text) || assert.fail("no count in: " + text);
  return {least: least !== undefined, n: Number(n)};
}

// Only tabs whose reach we can judge are open, so the count is exact.
async function exactStart(run) {
  const own = await ownTab(run);
  const other = (await allTabs(run)).filter(({id, url}) => id !== own && !isWeb(url));
  assert.deepEqual(other, [], "tabs that hide their address: " + JSON.stringify(other));
  const reach = await everywhere(run);
  assert.equal(reach.least, false);
  assert.ok(reach.n >= TABS.length);
  return reach;
}

// Passes a function that opens an address and answers the tab as chrome.tabs.query gives it.
// Every tab that is new at the end is closed, also when the case fails.
async function withTabs(run, use) {
  const before = new Set((await targets(run)).map(({targetId}) => targetId));
  try {
    await use((url) => addedTab(run, url, () => run.send("Target.createTarget", {url})));
  } finally {
    const added = (await targets(run))
      .filter(({targetId, type}) => type === "page" && !before.has(targetId));
    await Promise.all(added.map(({targetId}) => run.send("Target.closeTarget", {targetId})));
  }
}

async function addedTab(run, what, add) {
  const before = new Set((await allTabs(run)).map(({id}) => id));
  await add();
  return poll(async () => (await allTabs(run))
    .find(({id, status}) => !before.has(id) && status === "complete"), "a tab of " + what);
}

test("E6 X12 real Chrome: two AWS sign-in tabs count under cloud consoles", LIMIT, async () => {
  const text = await settledBlock(await realChrome(), FIXTURES.aws.name);
  assert.match(text, /Cloud consoles · 2\s+signin\.aws\.amazon\.com/);
});

test("E6 X11 real Chrome: an extension with only content script sites is never said to reach none",
  LIMIT, async () => {
    const run = await realChrome();
    const open = (await allTabs(run)).map(({url}) => url);
    assert.ok(["https://claude.ai/", "https://chatgpt.com/"].every((url) => open.includes(url)));
    const text = await settledBlock(run, RUNTIME_MONITOR.name);
    assert.match(text, /REACH PARTLY KNOWN\s+Chrome does not tell us which of your open tabs/);
    assert.doesNotMatch(text,
      /none of your|none on our list open now|No tab on our list|none open now|· 0/i);
  });

test("E6 real Chrome reports the records in the fixtures", LIMIT, async () => {
  const run = await realChrome();
  const installed = await evaluate(run, "chrome.management.getAll()");
  const compared = ({type, enabled, installType, permissions, hostPermissions}) =>
    ({type, enabled, installType, permissions, hostPermissions});
  for (const record of [RUNTIME_MONITOR, MIXED]) {
    const found = installed.find(({name}) => name === record.name);
    assert.deepEqual(compared(found), compared(record), record.name);
  }
  // Its other site comes from a content script, which Chrome does not report.
  assert.match(await settledBlock(run, MIXED.name), /on the page on at least 1 of your \d+ open/);
});

test("E6 real Chrome extension page of another extension makes reach a minimum, our own does not",
  LIMIT, async () => {
    const run = await realChrome();
    const own = await ownTab(run);
    const ours = (await allTabs(run)).find(({id}) => id === own);
    console.log("own page address: " + (ours.url || "none"));
    const exact = await exactStart(run);
    const installed = await evaluate(run, "chrome.management.getAll()");
    const {id} = installed.find(({name}) => name === EVERYWHERE);
    const page = "chrome-extension://" + id + "/page.html";
    await withTabs(run, async (open) => {
      await open(page);
      const shown = (await targets(run)).find(({url}) => url === page);
      assert.equal(shown?.title, "Fixture page", "Chrome did not open " + page);
      assert.deepEqual(await everywhere(run), {...exact, least: true});
    });
    assert.deepEqual(await everywhere(run), exact);

    await withTabs(run, async (open) => {
      const {url = ""} = await open("chrome://newtab/");
      console.log("new tab address: " + (url || "none"));
      // Another extension may have replaced the page at chrome://newtab/ itself.
      const judged = url.startsWith("chrome://") && !url.startsWith("chrome://newtab");
      assert.deepEqual(await everywhere(run), {...exact, least: !judged});
    });
    assert.deepEqual(await everywhere(run), exact);
  });

test("E6 X11 real Chrome: an open local file makes reach a minimum", LIMIT, async () => {
  const run = await realChrome();
  const exact = await exactStart(run);
  const file = join(run.work, "local.html");
  writeFileSync(file, "<title>Local</title>");
  await withTabs(run, async (open) => {
    const {url = ""} = await open(pathToFileURL(file).href);
    console.log("local file address: " + (url || "none"));
    assert.ok(url === "" || url.startsWith("file:"), url);
    assert.deepEqual(await everywhere(run), {...exact, least: true});
  });
});

test("E6 X11 real Chrome: an open blob tab makes reach a minimum", LIMIT, async () => {
  const run = await realChrome();
  await exactStart(run);
  const server = createServer((request, response) => response.end("<title>Bank</title>"));
  await once(server.listen(0, "127.0.0.1"), "listening");
  const address = "http://127.0.0.1:" + server.address().port + "/";
  try {
    await withTabs(run, async (open) => {
      await open(address);
      const exact = await exactStart(run);
      const {targetId} = (await targets(run)).find(({url}) => url === address);
      const session = await attach(run, targetId);
      const blob = await addedTab(run, "blob:", () => evaluate(run, "void window.open("
        + "URL.createObjectURL(new Blob(['<p>statement</p>'], {type: 'text/html'})))", session));
      assert.ok((await targets(run)).some(({url}) => url.startsWith("blob:")), "no blob: tab");
      assert.deepEqual(await everywhere(run), {...exact, least: true});

      const version = await open("chrome://version/");
      console.log("blob tab address: " + (blob.url || "none")
        + "; chrome://version address: " + (version.url || "none"));
      assert.ok(!isWeb(blob.url) && !isWeb(version.url));
    });
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("E6 real Chrome runs apart from the owner's", LIMIT, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "stand-in-"));
  t.after(() => rmSync(folder, {recursive: true, force: true}));
  const everyday = join(folder, "Google Chrome.app");
  mkdirSync(everyday);
  assert.throws(() => findChrome(everyday), /MISSING: /);
  assert.throws(() => findChrome(join(folder, "none")), /MISSING: /);

  const silent = join(folder, "silent");
  writeFileSync(silent, "#!/bin/sh\nexec sleep 60\n", {mode: 0o755});
  const run = {};
  await assert.rejects(startChrome(run, {program: silent, limit: 300}), /did not answer/);
  assert.throws(() => process.kill(run.chrome.pid, 0), {code: "ESRCH"}, "the process has ended");
  assert.equal(dirname(run.work), dirname(folder), "in the folder for temporary files");
  assert.ok(!existsSync(run.work), "the folder is gone");

  // What the start function really passed on.
  const given = run.chrome.spawnargs;
  assert.deepEqual(given.filter((each) => each.startsWith("--user-data-dir")),
    ["--user-data-dir=" + join(run.work, "profile")]);
  for (const flag of ["--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1",
    "--no-proxy-server", "--use-mock-keychain", "--disable-background-networking"]) {
    assert.ok(given.includes(flag), flag);
  }
  assert.ok(!given.includes("--no-sandbox"));

  const missing = {};
  await assert.rejects(startChrome(missing, {program: join(folder, "none")}), /did not start/);
  assert.ok(!existsSync(missing.work));
  await stopChrome({});
});
