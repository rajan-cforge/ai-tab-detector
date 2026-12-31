import assert from "node:assert/strict";
import {posix} from "node:path";
import {test} from "node:test";
import {importsOf, listFiles, read, strip} from "../support/strip.js";

// ARCHITECTURE.md, Boundaries: what each module under extension/ may import.
const MAY_IMPORT = {
  data: [],
  core: ["core", "data"],
  page: [],
  worker: ["worker", "core", "data", "page"],
  popup: ["popup", "core", "data"],
};

const scripts = listFiles("extension").filter((path) => path.endsWith(".js"));

function importFaults(path, text) {
  const faults = [];
  const from = path.split("/")[1];
  for (const address of importsOf(text)) {
    const target = posix.join(posix.dirname(path), address);
    const to = target.split("/")[1];
    if (!/^\.\.?\//.test(address) || !address.endsWith(".js")) {
      faults.push(path + ": import is not a relative .js path: " + address);
    } else if (!target.startsWith("extension/") || !(MAY_IMPORT[from] || []).includes(to)) {
      faults.push(path + ": " + from + "/ may not import " + target);
    }
  }
  const code = strip(text);
  if (/(?<![\w$.])import\s*\(/.test(code)) {
    faults.push(path + ": import()");
  }
  if (/(?<![\w$])require(?![\w$])/.test(code)) {
    faults.push(path + ": require");
  }
  return faults;
}

test("E1 imports follow the boundary table", () => {
  const bad = [
    ["extension/core/x.js", 'import a from "../worker/store.js";', "core/ may not import"],
    ["extension/data/x.js", 'import a from "./theme.js";', "data/ may not import"],
    ["extension/page/x.js", 'import a from "../core/url.js";', "page/ may not import"],
    ["extension/popup/x.js", 'import a from "../worker/badge.js";', "popup/ may not import"],
    ["extension/worker/x.js", 'import a from "../popup/render.js";', "worker/ may not import"],
    ["extension/core/x.js", 'import a from "../../tests/support/tabs.js";', "may not import"],
    ["extension/core/x.js", 'import a from "node:fs";', "not a relative .js path"],
    ["extension/core/x.js", 'import a from "left-pad";', "not a relative .js path"],
    ["extension/core/x.js", 'import a from "./data.json";', "not a relative .js path"],
    ["extension/core/x.js", "const a = await import(name);", "import()"],
    ["extension/core/x.js", 'const a = require("./a.js");', "require"],
  ];
  for (const [path, text, fault] of bad) {
    const faults = importFaults(path, text);
    assert.equal(faults.length, 1, text);
    assert.ok(faults[0].includes(fault), faults[0]);
  }
  assert.deepEqual(importFaults("extension/worker/x.js", 'import a from "../core/url.js";'), []);
  assert.deepEqual(scripts.flatMap((path) => importFaults(path, read(path))), []);
});

test("E1 every extension file is loaded by a test", () => {
  const loaded = new Set();
  for (const path of listFiles("tests").filter((name) => name.endsWith(".js"))) {
    for (const address of importsOf(read(path))) {
      loaded.add(posix.join(posix.dirname(path), address));
    }
  }
  assert.ok(scripts.length > 0);
  assert.ok(!loaded.has("extension/core/not-there.js"));
  assert.deepEqual(scripts.filter((path) => !loaded.has(path)), []);
});
