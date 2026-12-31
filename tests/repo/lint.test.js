import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {join} from "node:path";
import {test} from "node:test";
import {listFiles, read, root, strip} from "../support/strip.js";

const files = [...listFiles("extension"), ...listFiles("tests")];

// A JSON string cannot be wrapped, so the manifest's policy line is the one
// exception to the column rule, with data/ (ADR 0001).
const anyWidth = (path) => path.startsWith("extension/data/") || path.endsWith("manifest.json");

function formatFaults(path, text) {
  const faults = [];
  if (!text.endsWith("\n") || text.endsWith("\n\n")) {
    faults.push(path + ": must end with one newline");
  }
  text.split("\n").forEach((line, index) => {
    const at = path + ":" + (index + 1) + ": ";
    if (line.includes("\t")) {
      faults.push(at + "tab");
    }
    if (/\s$/.test(line)) {
      faults.push(at + "trailing space");
    }
    if (line.match(/^ */)[0].length % 2 !== 0) {
      faults.push(at + "indent is not a multiple of two spaces");
    }
    if (line.length > 100 && !anyWidth(path)) {
      faults.push(at + "longer than 100 columns");
    }
  });
  if (path.startsWith("extension/") && path.endsWith(".js")) {
    const code = strip(text);
    if (/(?<![\w$])var(?![\w$])/.test(code)) {
      faults.push(path + ": var");
    }
    if (/(?<![\w$])console\s*\./.test(code)) {
      faults.push(path + ": console.");
    }
  }
  return faults;
}

test("E1 every file parses", () => {
  const scripts = files.filter((path) => path.endsWith(".js"));
  assert.ok(scripts.length > 0);
  for (const path of scripts) {
    const run = spawnSync(process.execPath, ["--check", join(root, path)], {encoding: "utf8"});
    assert.equal(run.status, 0, path + "\n" + run.stderr);
  }
  for (const path of files.filter((name) => name.endsWith(".json"))) {
    assert.doesNotThrow(() => JSON.parse(read(path)), path);
  }
});

test("E1 format rules hold", () => {
  const bad = "var a = 1;\t\n   console.log(a); \n" + "x".repeat(101) + "\n\n";
  assert.deepEqual(formatFaults("extension/core/bad.js", bad), [
    "extension/core/bad.js: must end with one newline",
    "extension/core/bad.js:1: tab",
    "extension/core/bad.js:1: trailing space",
    "extension/core/bad.js:2: trailing space",
    "extension/core/bad.js:2: indent is not a multiple of two spaces",
    "extension/core/bad.js:3: longer than 100 columns",
    "extension/core/bad.js: var",
    "extension/core/bad.js: console.",
  ]);
  assert.deepEqual(formatFaults("extension/data/wide.js", "x".repeat(101) + "\n"), []);
  assert.deepEqual(files.flatMap((path) => formatFaults(path, read(path))), []);
});
