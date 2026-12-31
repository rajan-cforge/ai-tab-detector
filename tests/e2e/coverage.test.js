import assert from "node:assert/strict";
import {test} from "node:test";
import {listFiles, read} from "../support/strip.js";

const STEPS = Array.from({length: 12}, (_, index) => "E" + (index + 1));

// The steps with no test that runs: a skipped one is not written `test("`.
function missing(sources) {
  const names = sources.flatMap((text) => [...text.matchAll(/^ *test\(\s*"(E\d+) /gm)]);
  const proven = new Set(names.map((match) => match[1]));
  return STEPS.filter((step) => !proven.has(step));
}

test("E1 every step E1 to E12 has at least one test whose name starts with it", () => {
  const line = (step) => "test(\"" + step + " works\", () => {});\n";
  assert.deepEqual(missing([STEPS.filter((step) => step !== "E2").map(line).join("")]), ["E2"]);
  assert.deepEqual(missing([STEPS.map(line).join("").replace("test(\"E1 ", "test.skip(\"E1 ")]),
    ["E1"]);

  const files = listFiles("tests").filter((path) => path.endsWith(".test.js"));
  assert.deepEqual(missing(files.map(read)), []);
  assert.deepEqual(missing([read("tests/e2e/steps.test.js")]), [], "each has an end-to-end test");
});

test("E1 the README names each control of the install, upgrade and removal as Chrome shows it",
  () => {
    const readme = read("README.md");
    const install = readme.slice(readme.indexOf("## Install"), readme.indexOf("## Upgrade"));
    for (const name of ["`chrome://extensions`", "Developer mode", '"Load unpacked"',
      "`extension/`", "Extensions menu", '"AI Tab Detector"']) {
      assert.ok(install.includes(name), name);
    }
    const rest = readme.slice(readme.indexOf("## Upgrade"));
    assert.ok(rest.includes("reload arrow"));
    assert.ok(rest.includes('"Remove"'));
    assert.ok(readme.includes('node --test --test-name-pattern="^E4 "'));
  });

test("E6 the README names what the tests need and the looks of E13", () => {
  const readme = read("README.md");
  const part = (from, to) => readme.slice(readme.indexOf(from), readme.indexOf(to));
  const needs = part("## Run the checks", "## Limits");
  for (const name of ["Chrome for Testing", "Chromium", "`CHROME_FOR_TESTING`"]) {
    assert.ok(needs.includes(name), name);
  }
  const limits = part("## Limits", "## Looks");
  for (const name of ["at least", "local file", "`blob:`", "another extension", "New Tab"]) {
    assert.ok(limits.includes(name), name);
  }
  const oldWords = /on none of your open tabs/;
  assert.match('(`activeTab`) reads "on none of your open tabs right now".', oldWords);
  assert.doesNotMatch(readme, oldWords);
  const looks = readme.slice(readme.indexOf("## The owner's look"));
  for (const name of ["cursor.com", "more than 60 tabs", "Details", '"On specific sites"',
    "exact count", "Claude in Chrome", "ada.cx", "E8", "E10", "E11", "E12", "within 2 seconds",
    "within 3 seconds", "within 5 seconds"]) {
    assert.ok(looks.includes(name), name);
  }
});
