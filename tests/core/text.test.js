import assert from "node:assert/strict";
import {test} from "node:test";
import {fill} from "../../extension/core/text.js";

test("E2 fill puts each value in its place", () => {
  assert.equal(fill("Checking {i} of {n}…", {i: 0, n: 92}), "Checking 0 of 92…");
  assert.equal(fill("{n} and {n}", {n: 2}), "2 and 2");
  assert.equal(fill("no place", {n: 2}), "no place");
});

test("E2 fill takes a value as plain text", () => {
  assert.equal(fill("{a}-{b}", {a: "{b}", b: "$& $1"}), "{b}-$& $1");
});

test("E2 fill leaves a place without a value visible", () => {
  assert.equal(fill("{n} {toString}", {}), "{n} {toString}");
});
