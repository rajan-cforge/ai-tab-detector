import assert from "node:assert/strict";
import {test} from "node:test";
import {codeFiles, importsOf, listFiles, strip} from "../support/strip.js";

test("E1 the stripper removes comments and string literals and nothing else", () => {
  assert.equal(strip("a = 1; // fetch(x)\nb = 2;"), "a = 1; \nb = 2;");
  assert.equal(strip("a /* eval */ = 1;"), "a  = 1;");
  assert.equal(strip('a = "window";'), 'a = "";');
  assert.equal(strip("a = 'document';"), 'a = "";');
  assert.equal(strip("a = `chrome`;"), "a = ``;");
  assert.equal(strip('a = "say \\"fetch\\" now"; b = 1;'), 'a = ""; b = 1;');
  assert.equal(strip("a = 'it\\'s'; b = 1;"), 'a = ""; b = 1;');
  assert.equal(strip("a = `x ${fetch(u)} y`;"), "a = `${fetch(u)}`;");
  assert.equal(strip("a = `${{b: 'c'}.b} \\` ${d}`;"), 'a = `${{b: ""}.b}${d}`;');
  assert.equal(strip("a = b / c; d = e / 2;"), "a = b / c; d = e / 2;");
  assert.equal(strip("a = 1; // no line end"), "a = 1; ");
  assert.equal(strip("a = 1; /* never closed"), "a = 1; ");
  assert.equal(strip("a = 'never closed"), 'a = ""');
  assert.equal(strip("a = `never closed"), "a = ``");
});

test("E1 the stripper keeps a string's words out of an identifier scan", () => {
  const code = strip('const id = "intercom/mark/window.Intercom"; // window\nretrieval();');
  assert.doesNotMatch(code, /window/);
  assert.match(code, /retrieval/);
});

test("E1 the scan helpers list files and read imports", () => {
  assert.ok(listFiles("extension").includes("extension/manifest.json"));
  assert.ok(listFiles("tests").includes("tests/support/strip.js"));
  const scanned = codeFiles().map((file) => file.path);
  assert.ok(scanned.includes("extension/core/match.js"));
  assert.ok(!scanned.some((path) => path.startsWith("extension/data/")));
  const source = [
    'import a from "./a.js";',
    'import {b,',
    '  c} from "../b.js";',
    'import "./c.js";',
    'export {d} from "./d.js";',
    'export const e = "not-an-import";',
    'const f = await import("./f.js");',
  ].join("\n");
  assert.deepEqual(importsOf(source), ["./a.js", "../b.js", "./c.js", "./d.js", "./f.js"]);
});
