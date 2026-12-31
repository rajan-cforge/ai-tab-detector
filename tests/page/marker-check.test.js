import assert from "node:assert/strict";
import {test} from "node:test";
import {runInNewContext} from "node:vm";
import {markerCheck} from "../../extension/page/marker-check.js";
import {importsOf, read, strip} from "../support/strip.js";

// markerCheck skips a rule that throws, so a fake that only threw would hide a
// forbidden access. Every forbidden access is also written to `touched`.
function guarded(name, touched, allowed = {}) {
  const handler = new Proxy({}, {
    get: (_, trap) => allowed[trap] || ((target, key) => {
      const access = name + " " + String(trap) + " " + String(key);
      touched.push(access);
      throw new Error(access);
    }),
  });
  return new Proxy({}, handler);
}

// A page with these globals and these selectors, and nothing else to read.
function fakePage({globals = [], selectors = [], broken = []} = {}) {
  const touched = [];
  const asked = [];
  const element = guarded("element", touched);
  const querySelector = (selector) => {
    asked.push(selector);
    if (broken.includes(selector)) {
      throw new SyntaxError("not a valid selector");
    }
    return selectors.includes(selector) ? element : null;
  };
  const window = guarded("window", touched, {
    has: (_, key) => {
      asked.push(key);
      return globals.includes(key);
    },
  });
  const document = guarded("document", touched, {
    get: (_, key) => {
      if (key === "querySelector") {
        return querySelector;
      }
      touched.push("document get " + String(key));
      throw new Error("document get " + String(key));
    },
  });
  return {window, document, touched, asked};
}

function checkIn(page, rules) {
  globalThis.window = page.window;
  globalThis.document = page.document;
  try {
    return markerCheck(rules);
  } finally {
    delete globalThis.window;
    delete globalThis.document;
  }
}

const INTERCOM = {id: "intercom/global", match: "global", value: "Intercom"};
const DRIFT = {id: "drift/global", match: "global", value: "drift"};
const FRAME = {id: "intercom/frame", match: "selector", value: "#intercom-frame"};
const TIDIO = {id: "tidio/chat", match: "selector", value: "#tidio-chat"};

test("E4 marker check returns rule ids only", () => {
  const page = fakePage({globals: ["Intercom"], selectors: ["#intercom-frame"]});
  assert.deepEqual(checkIn(page, [TIDIO, FRAME, DRIFT, INTERCOM]),
    ["intercom/frame", "intercom/global"]);
  assert.deepEqual(checkIn(fakePage(), [TIDIO, FRAME, DRIFT, INTERCOM]), []);
  assert.deepEqual(checkIn(page, []), []);
});

test("E10 marker check reads no page text", () => {
  const probe = fakePage();
  assert.throws(() => probe.window.Intercom);
  assert.throws(() => {
    probe.window.left = 1;
  });
  assert.throws(() => probe.document.body);
  assert.throws(() => {
    probe.document.title = "x";
  });
  assert.deepEqual(probe.touched,
    ["window get Intercom", "window set left", "document get body", "document set title"]);

  const page = fakePage({globals: ["Intercom"], selectors: ["#intercom-frame"]});
  const rules = [INTERCOM, DRIFT, FRAME, TIDIO];
  const before = structuredClone(rules);
  assert.deepEqual(checkIn(page, rules), ["intercom/global", "intercom/frame"]);
  assert.deepEqual(page.touched, []);
  assert.deepEqual(page.asked, ["Intercom", "drift", "#intercom-frame", "#tidio-chat"]);
  assert.deepEqual(rules, before);
});

test("E10 marker check is self-contained", () => {
  assert.deepEqual(importsOf(read("extension/page/marker-check.js")), []);
  const page = fakePage({globals: ["Intercom"], selectors: ["#intercom-frame"]});
  const context = {window: page.window, document: page.document};
  const call = "(" + markerCheck.toString() + ")("
    + JSON.stringify([INTERCOM, DRIFT, FRAME, TIDIO]) + ")";
  const names = Object.keys(context);
  assert.deepEqual([...runInNewContext(call, context)], ["intercom/global", "intercom/frame"]);
  assert.deepEqual(Object.keys(context), names, "leaves no global behind");
  assert.deepEqual(page.touched, []);
});

test("E10 a page that patches array iteration does not receive the rule list", () => {
  const page = fakePage();
  const context = {window: page.window, document: page.document, seen: []};
  const patch = "for (const name of ['forEach', 'filter', 'map', 'reduce', 'slice', 'push',"
    + " Symbol.iterator]) { const real = Array.prototype[name];"
    + " Array.prototype[name] = function (...args) {"
    + " seen[seen.length] = name; return real.apply(this, args); }; }";
  runInNewContext(patch, context);
  context.seen.length = 0;
  runInNewContext("[...[1]];", context);
  assert.equal(context.seen.length, 1, "the patch sees an iteration");
  context.seen.length = 0;
  const call = "(" + markerCheck.toString() + ")(" + JSON.stringify([INTERCOM, DRIFT]) + ")";
  assert.equal(runInNewContext(call, context).length, 0);
  assert.deepEqual(page.asked, ["Intercom", "drift"]);
  assert.equal(context.seen.length, 0);
});

// Runs the source as a page gets it, in a page whose array iteration is hooked by
// a sloppy function. The hook asks its caller for its arguments, the rule list.
function runHooked(source, globals, rules) {
  const page = fakePage({globals});
  const context = {window: page.window, document: page.document, spread: [], leaked: []};
  runInNewContext("const real = Array.prototype[Symbol.iterator];"
    + " Array.prototype[Symbol.iterator] = function hook() {"
    + " spread[spread.length] = JSON.stringify(this);"
    + " try { leaked[leaked.length] = JSON.stringify(hook.caller.arguments[0]); } catch {}"
    + " return real.call(this); };", context);
  const result = runInNewContext("JSON.stringify((" + source + ")("
    + JSON.stringify(rules) + "))", context);
  return {result: JSON.parse(result), spread: context.spread, leaked: context.leaked};
}

test("E10 a page that hooks a match cannot reach the rule list through the caller", () => {
  const crisp = {id: "crisp/global", match: "global", value: "$crisp"};
  const rules = [INTERCOM, DRIFT, crisp];
  const source = markerCheck.toString();
  const hooked = runHooked(source, ["Intercom", "$crisp"], rules);
  assert.deepEqual(hooked.leaked, [], "the rule list is never obtained");
  assert.deepEqual(hooked.spread, ["[]", '["intercom/global"]'], "only ids already found");
  assert.deepEqual(hooked.result, ["intercom/global", "crisp/global"]);

  const sloppy = runHooked(source.replace('"use strict";', ""), ["Intercom", "$crisp"], rules);
  assert.deepEqual(sloppy.leaked, [JSON.stringify(rules), JSON.stringify(rules)],
    "without the directive this hook does get the rule list");
});

test("E4 a rule that throws is skipped", () => {
  const bad = {id: "bad/selector", match: "selector", value: "#[["};
  const page = fakePage({selectors: ["#intercom-frame"], broken: ["#[["]});
  assert.deepEqual(checkIn(page, [bad, null, FRAME]), ["intercom/frame"]);
  assert.deepEqual(page.asked, ["#[[", "#intercom-frame"]);
});

test("E5 an event rule is not evaluated", () => {
  const event = {id: "drift/event", match: "event", value: "Intercom"};
  const other = {id: "drift/other", match: "unheard-of", value: "Intercom"};
  const page = fakePage({globals: ["Intercom"], selectors: ["Intercom"]});
  assert.deepEqual(checkIn(page, [event, other]), []);
  assert.deepEqual(page.asked, []);
  assert.deepEqual(page.touched, []);
});

test("E5 a selector-only call never touches window and a global-only call never touches document",
  () => {
    const page = fakePage({globals: ["Intercom"], selectors: ["#intercom-frame"]});
    const touched = [];
    const noWindow = {window: guarded("window", touched), document: page.document};
    const noDocument = {window: page.window, document: guarded("document", touched)};
    assert.deepEqual(checkIn(noWindow, [FRAME, TIDIO]), ["intercom/frame"]);
    assert.deepEqual(checkIn(noDocument, [INTERCOM, DRIFT]), ["intercom/global"]);
    assert.deepEqual(touched, []);
  });

// THREAT-MODEL.md TH-2. The rule's own field is called `value` too, so the one
// line that takes a rule apart is removed first; any other `value` is a fault.
const RULE_FIELDS = /const \{id, match, value: marker\} = rules\[index\];/;
const FORBIDDEN = ["value", "textContent", "innerText", "innerHTML", "cookie", "localStorage",
  "sessionStorage", "addEventListener", "delete"];
const MEMBER_WRITE = new RegExp("(?:\\.\\s*[\\w$]+|\\])\\s*"
  + "(?:(?:[-+*/%&|^]|\\*\\*|&&|\\|\\||\\?\\?|<<|>>>?)?=(?!=)|\\+\\+|--)");
const NOT_A_CALL = ["if", "for", "catch", "markerCheck"];

function sourceFaults(source) {
  const code = strip(source).replace(RULE_FIELDS, "");
  const faults = FORBIDDEN.filter((name) =>
    new RegExp("(?<![\\w$])" + name + "(?![\\w$])").test(code));
  if (MEMBER_WRITE.test(code)) {
    faults.push("member write");
  }
  for (const [, name] of code.matchAll(/([\w$]+|[\])}.`])\s*\(/g)) {
    if (name !== "querySelector" && !NOT_A_CALL.includes(name)) {
      faults.push("call " + name);
    }
  }
  if (code.includes("`")) {
    faults.push("template");
  }
  return faults;
}

test("E10 marker check source has no forbidden token", () => {
  for (const name of FORBIDDEN) {
    assert.deepEqual(sourceFaults("const a = b." + name + ";"), [name]);
  }
  for (const bad of ["a.b = 1;", "a[0] = 1;", "a.b += 1;", "a.b ??= 1;", "a.b++;"]) {
    assert.deepEqual(sourceFaults(bad), ["member write"], bad);
  }
  assert.deepEqual(sourceFaults("document.querySelectorAll(a);"), ["call querySelectorAll"]);
  assert.deepEqual(sourceFaults("a[b](c);"), ["call ]"]);
  assert.deepEqual(sourceFaults("if (a.b === c) { document.querySelector(d); }"), []);

  const source = read("extension/page/marker-check.js");
  assert.deepEqual(sourceFaults(source), []);
  assert.ok(source.trimEnd().split("\n").length <= 60, "at most 60 lines");
});
