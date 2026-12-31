import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {join} from "node:path";
import {test} from "node:test";
import {codeFiles, importsOf, listFiles, read, root, strip} from "../support/strip.js";

// Scans read code as gates.md, "Scan rules", says: comments and string literals
// removed, whole identifiers matched. Each test first proves its patterns hit a
// fixed bad line, then scans the tree.

const files = codeFiles();
const everyFile = listFiles("extension");
const anywhere = () => true;
const inModule = (...names) => (path) => names.some((name) => path.startsWith(name));

// "storage.local" is two identifiers joined by a dot; "new Image" two words;
// "cancel:" an object key.
function pattern(name) {
  const body = name
    .replace(/\./g, "\\s*\\.\\s*")
    .replace(/ /g, "\\s+")
    .replace(/:$/, "\\s*:");
  return new RegExp("(?<![\\w$])" + body + (name.endsWith(":") ? "" : "(?![\\w$])"));
}

// Hits of banned names in the files where they are banned, as "path: name".
function hits(names, banned = anywhere, list = files) {
  return list
    .filter((file) => banned(file.path))
    .flatMap((file) => names.filter((name) => pattern(name).test(file.code))
      .map((name) => file.path + ": " + name));
}

function provesAll(names, badLine) {
  const bad = [{path: "extension/bad.js", code: strip(badLine)}];
  assert.deepEqual(hits(names, anywhere, bad), names.map((name) => "extension/bad.js: " + name));
}

// Raw-text tokens live inside strings, so they are searched in unstripped text.
function rawHits(tokens, paths = everyFile, text = read) {
  return paths.flatMap((path) => tokens.filter((token) => text(path).includes(token))
    .map((token) => path + ": " + token));
}

const HIDDEN_NAME = /(?<![\w$])(?:window|self|document|chrome)\s*\[\s*["`]/;
const ADDRESS_ASSIGNED = /\.\s*(?:src|srcset|href)\s*=(?!=)/;
const ADDRESS_ATTRIBUTE = /setAttribute\(\s*["'`](?:src|srcset|href)["'`]/;

// The one function that may set href (gates.md INV-1).
function withoutSourceLink(path, text) {
  if (path !== "extension/popup/render.js") {
    return text;
  }
  return text.replace(/\nfunction sourceLink\([\s\S]*?\n\}/, "\n");
}

test("E1 chrome, document and window stay in their modules", () => {
  provesAll(["chrome", "document", "window"], "chrome.tabs; document.body; window.top;");
  provesAll(
    ["chrome.webRequest", "chrome.scripting", "chrome.action", "chrome.management"],
    "chrome.webRequest.x; chrome . scripting.y; chrome.action.z; chrome.management.w;",
  );
  provesAll(["storage.session.set", "storage.session.remove"],
    "chrome.storage.session.set({}); chrome.storage.session.remove(key);");
  assert.deepEqual(hits(["chrome"], anywhere, [{path: "x", code: "chromeApi.tabs"}]), []);

  const outside = (...names) => (path) => !inModule(...names)(path);
  assert.deepEqual(hits(["chrome"], outside("extension/worker/", "extension/popup/")), []);
  assert.deepEqual(
    hits(["document", "window"], outside("extension/popup/", "extension/page/")), []);
  assert.deepEqual(
    hits(["chrome.webRequest", "chrome.scripting", "chrome.action", "storage.session.set",
      "storage.session.remove"], outside("extension/worker/")),
    []);
  assert.deepEqual(hits(["chrome.management"], outside("extension/popup/")), []);
});

test("E1 no dependency and no build step", () => {
  const banned = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies",
    "bundledDependencies", "scripts"];
  const entries = (manifest) => banned.filter((key) => key in manifest);
  assert.deepEqual(entries({devDependencies: {"left-pad": "1.0.0"}}), ["devDependencies"]);
  const isBare = (address) => !/^(?:\.\.?\/|node:)/.test(address);
  assert.deepEqual(importsOf('import pad from "left-pad";').filter(isBare), ["left-pad"]);

  for (const folder of ["", "extension", "tests"]) {
    assert.ok(!existsSync(join(root, folder, "node_modules")), folder + "/node_modules");
    const manifest = join(folder, "package.json");
    if (existsSync(join(root, manifest))) {
      assert.deepEqual(entries(JSON.parse(read(manifest))), [], manifest);
    }
  }
  const scripts = [...everyFile, ...listFiles("tests")].filter((path) => path.endsWith(".js"));
  const bare = scripts.flatMap((path) => importsOf(read(path)).filter(isBare)
    .map((address) => path + ": " + address));
  assert.deepEqual(bare, []);
  assert.deepEqual(everyFile.filter((path) => /\.(?:ts|tsx|jsx|mjs|cjs|map)$/.test(path)), []);
});

test("E7 core has no clock and no randomness", () => {
  const names = ["Date", "Math.random", "performance", "chrome", "document", "window"];
  provesAll(names,
    "new Date(); Math.random(); performance.now(); chrome.x; document.y; window.z;");
  assert.deepEqual(hits(names, inModule("extension/core/")), []);
});

test("E10 no network call", () => {
  const names = ["fetch", "XMLHttpRequest", "WebSocket", "sendBeacon", "EventSource",
    "importScripts", "navigator", "onMessageExternal", "globalThis"];
  provesAll(names, "fetch(u); new XMLHttpRequest(); new WebSocket(u); n.sendBeacon(u); "
    + "new EventSource(u); importScripts(u); navigator.x; r.onMessageExternal; globalThis.y;");
  assert.match(strip('window["fe" + "tch"](u)'), HIDDEN_NAME);
  assert.match(strip("chrome[`tabs`]"), HIDDEN_NAME);
  assert.doesNotMatch(strip("windows[0]; chrome.tabs[index];"), HIDDEN_NAME);
  assert.deepEqual(hits(names), []);
  assert.deepEqual(files.filter((file) => HIDDEN_NAME.test(file.code)), []);
});

test("E10 no load or navigation to an address", () => {
  const names = ["new Image", "window.open", "location", "tabs.create", "tabs.update",
    "windows.create"];
  provesAll(names, "new Image(); window.open(u); location.x; chrome.tabs.create({}); "
    + "chrome.tabs.update(1, {}); chrome.windows.create({});");
  for (const bad of ["img.src = u;", "img.srcset = u;", "a . href = u;"]) {
    assert.match(strip(bad), ADDRESS_ASSIGNED);
  }
  assert.doesNotMatch(strip("if (a.href === u) {}"), ADDRESS_ASSIGNED);
  assert.match('a.setAttribute("href", u);', ADDRESS_ATTRIBUTE);
  assert.match("img.setAttribute( 'src', u);", ADDRESS_ATTRIBUTE);
  assert.doesNotMatch('a.setAttribute("class", name);', ADDRESS_ATTRIBUTE);
  const linked = "const a = 1;\nfunction sourceLink(doc, address) {\n  a.href = address;\n}\n";
  assert.doesNotMatch(withoutSourceLink("extension/popup/render.js", linked), /href/);
  assert.match(withoutSourceLink("extension/popup/popup.js", linked), /href/);
  assert.deepEqual(rawHits(["url("], ["bad.css"], () => "a { background: url(x.png); }"),
    ["bad.css: url("]);

  assert.deepEqual(hits(names), []);
  for (const path of files.map((file) => file.path)) {
    const text = withoutSourceLink(path, read(path));
    assert.doesNotMatch(strip(text), ADDRESS_ASSIGNED, path);
    assert.doesNotMatch(text, ADDRESS_ATTRIBUTE, path);
  }
  assert.deepEqual(rawHits(["url("]), []);
});

test("E10 no console output", () => {
  provesAll(["console"], "console.log(1);");
  assert.deepEqual(hits(["console"]), []);
});

function htmlFaults(html) {
  const faults = [];
  const scripts = html.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) || [];
  const links = html.match(/<link\b[^>]*>/gi) || [];
  const relative = (tag, name) => new RegExp(name + '="(?![a-z]+:|/)[^"]+"', "i").test(tag);
  if (scripts.length !== 1 || !/^<script type="module" src="[^"]+"><\/script>$/.test(scripts[0])
    || !relative(scripts[0], "src")) {
    faults.push("needs exactly one relative module script with no inline code");
  }
  if (links.length !== 1 || !/rel="stylesheet"/.test(links[0]) || !relative(links[0], "href")) {
    faults.push("needs exactly one relative stylesheet link");
  }
  if (/<(?:img|iframe|object|embed|video|audio|form|base|style)\b/i.test(html)) {
    faults.push("has an element that loads or styles inline");
  }
  if (/http-equiv|\sstyle\s*=|\son\w+\s*=/i.test(html)) {
    faults.push("has http-equiv, a style attribute or an inline handler");
  }
  return faults;
}

function cssFaults(css) {
  const faults = ["url(", "@import", "http:", "https:"].filter((token) => css.includes(token));
  if (/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(/i.test(css)) {
    faults.push("colour literal");
  }
  return faults;
}

test("E10 popup loads nothing remote", () => {
  const good = '<link rel="stylesheet" href="popup.css">\n'
    + '<script type="module" src="popup.js"></script>\n';
  assert.deepEqual(htmlFaults(good), []);
  const badPages = [
    good.replace('src="popup.js"', 'src="https://example.com/x.js"'),
    good.replace('src="popup.js"', 'src="//example.com/x.js"'),
    good.replace("></script>", ">run()</script>"),
    good + "<script>run()</script>",
    good.replace(' type="module"', ""),
    good.replace('href="popup.css"', 'href="https://example.com/x.css"'),
    good + '<link rel="stylesheet" href="more.css">',
    good + '<img src="x.png">',
    good + "<iframe></iframe>",
    good + "<form></form>",
    good + '<base href="/">',
    good + "<style>p {}</style>",
    good + '<meta http-equiv="refresh" content="0">',
    good + '<p style="color: red">x</p>',
    good + '<p onclick="run()">x</p>',
  ];
  for (const page of badPages) {
    assert.notDeepEqual(htmlFaults(page), [], page);
  }
  assert.deepEqual(
    cssFaults('@import "x.css"; a { background: url(https://example.com/x); color: #B91C1C; }'),
    ["url(", "@import", "https:", "colour literal"]);
  assert.deepEqual(cssFaults("a { color: rgb(1, 2, 3); }"), ["colour literal"]);
  assert.deepEqual(cssFaults("#app { color: var(--text); }"), []);

  assert.deepEqual(everyFile.filter((path) => path.endsWith(".html")),
    ["extension/popup/popup.html"]);
  assert.deepEqual(htmlFaults(read("extension/popup/popup.html")), []);
  assert.deepEqual(everyFile.filter((path) => path.endsWith(".css")),
    ["extension/popup/popup.css"]);
  assert.deepEqual(cssFaults(read("extension/popup/popup.css")), []);
});

test("E10 listener cannot block", () => {
  const names = ["cancel:", "redirectUrl", "requestHeaders", "declarativeNetRequest"];
  provesAll(names, "return {cancel: true, redirectUrl: u}; d.requestHeaders; "
    + "chrome.declarativeNetRequest.x;");
  const tokens = ['"blocking"', "'blocking'"];
  assert.deepEqual(rawHits(tokens, ["bad.js"], () => 'on.addListener(f, filter, ["blocking"]);'),
    ['bad.js: "blocking"']);
  assert.deepEqual(rawHits(tokens, ["bad.js"], () => "const extra = ['blocking'];"),
    ["bad.js: 'blocking'"]);
  const asks = (manifest) => [...manifest.permissions, ...manifest.host_permissions]
    .filter((name) => ["declarativeNetRequest", "webRequestBlocking"].includes(name));
  assert.deepEqual(
    asks({permissions: ["webRequest", "webRequestBlocking"], host_permissions: []}),
    ["webRequestBlocking"]);

  assert.deepEqual(asks(JSON.parse(read("extension/manifest.json"))), []);
  assert.deepEqual(rawHits(tokens), []);
  assert.deepEqual(hits(names), []);
});

test("E10 session storage only", () => {
  const names = ["storage.local", "storage.sync", "setAccessLevel"];
  provesAll(names, "chrome.storage.local.set({}); chrome.storage.sync.get(); "
    + "chrome.storage.session.setAccessLevel({});");
  provesAll(["storage.session.set"], "chrome.storage.session.set({});");
  assert.deepEqual(hits(names), []);
  const notTheStore = (path) => path !== "extension/worker/store.js";
  assert.deepEqual(hits(["storage.session.set", "storage.session.remove"], notTheStore), []);
});

test("E10 no HTML injection sink", () => {
  const names = ["eval", "new Function", "innerHTML", "outerHTML", "insertAdjacentHTML",
    "document.write"];
  provesAll(names, "eval(s); new Function(s); a.innerHTML = s; a.outerHTML = s; "
    + "a.insertAdjacentHTML(p, s); document.write(s);");
  assert.deepEqual(hits(["eval"], anywhere, [{path: "x", code: "retrieval(); evaluate();"}]), []);
  assert.deepEqual(hits(names), []);
});

test("E12 no uninstall address", () => {
  provesAll(["setUninstallURL"], "chrome.runtime.setUninstallURL(u);");
  assert.deepEqual(hits(["setUninstallURL"]), []);
});
