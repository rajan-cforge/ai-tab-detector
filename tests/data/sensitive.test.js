import assert from "node:assert/strict";
import {test} from "node:test";
import {matchPattern} from "../../extension/core/match.js";
import sensitive from "../../extension/data/sensitive-sites.js";

const NAME = /^[a-z0-9-]+(?:\.[a-z0-9-]+)*$/;
const all = sensitive.categories.flatMap((category) => category.entries);

// A well-formed block: four parts, a prefix length, and a base at the block's start.
function isIpv4Block(pattern) {
  const found = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(pattern);
  if (found === null) {
    return false;
  }
  const [a, b, c, d, bits] = found.slice(1).map(Number);
  const base = ((a * 256 + b) * 256 + c) * 256 + d;
  return [a, b, c, d].every((part) => part < 256) && bits <= 32 && base % 2 ** (32 - bits) === 0;
}

// The matcher answers false for an entry it cannot read, so a bad one must fail here.
function readable({pattern, match}) {
  switch (match) {
    case "exact":
      return pattern === "[::1]" || NAME.test(pattern);
    case "suffix":
      return NAME.test(pattern);
    case "cidr":
      return isIpv4Block(pattern);
    default:
      return false;
  }
}

const categoriesOf = (host) => sensitive.categories
  .filter((category) => category.entries.some((entry) => matchPattern(entry, host)))
  .map((category) => category.id);

test("E6 the sensitive list has 110 entries in five categories (63, 12, 22, 2, 11)", () => {
  assert.deepEqual(sensitive.categories.map((category) => [category.id, category.entries.length]),
    [["banking", 63], ["email", 12], ["cloud", 22], ["code", 2], ["local", 11]]);
  assert.equal(all.length, 110);
  assert.equal(new Set(all.map((entry) => entry.match + " " + entry.pattern)).size, 110);
  for (const category of sensitive.categories) {
    assert.equal(category.source, category.entries[0].source, category.id);
  }
});

test("E6 every entry has a match type the matcher knows", () => {
  const bad = [
    {pattern: "a.example", match: "pattern"},
    {pattern: "*.a.example", match: "suffix"},
    {pattern: "a.example/mail", match: "exact"},
    {pattern: "A.example", match: "exact"},
    {pattern: "10.0.0.0", match: "cidr"},
    {pattern: "10.0.0.1/8", match: "cidr"},
    {pattern: "300.0.0.0/8", match: "cidr"},
    {pattern: "10.0.0.0/33", match: "cidr"},
    {pattern: "fc00::/7", match: "cidr"},
  ];
  assert.deepEqual(bad.filter(readable), []);
  assert.deepEqual(all.filter((entry) => !readable(entry)), []);
});

test("E6 every entry has a short name", () => {
  for (const entry of all) {
    assert.deepEqual(Object.keys(entry), ["pattern", "match", "name", "source"]);
    assert.match(entry.name, /^[^\s();"][^();"]*$/, entry.pattern);
    assert.ok(entry.name.length <= 50, entry.name);
  }
});

test("E6 X13 github.com and gitlab.com are code hosting and not cloud consoles", () => {
  for (const host of ["github.com", "gist.github.com", "gitlab.com"]) {
    assert.deepEqual(categoriesOf(host), ["code"], host);
  }
  for (const host of ["notgithub.com", "github.com.evil.example", "gitlab.com.evil.example"]) {
    assert.deepEqual(categoriesOf(host), [], host);
  }
});

test("E6 X12 AWS sign-in hosts are cloud consoles", () => {
  for (const host of ["signin.aws.amazon.com", "us-east-2.signin.aws.amazon.com",
    "us-east-1.signin.aws", "signin.amazonaws-us-gov.com",
    "us-gov-east-1.signin.amazonaws-us-gov.com"]) {
    assert.deepEqual(categoriesOf(host), ["cloud"], host);
  }
  for (const host of ["signin.aws.amazon.com.evil.example", "notsignin.aws.amazon.com",
    "signin.aws.evil.example", "evilsignin.aws", "signin.amazonaws-us-gov.com.evil.example"]) {
    assert.deepEqual(categoriesOf(host), [], host);
  }
});

test("E6 Heroku sign-in hosts are cloud consoles", () => {
  for (const host of ["id.heroku.com", "sso.heroku.com"]) {
    assert.deepEqual(categoriesOf(host), ["cloud"], host);
  }
  assert.deepEqual(categoriesOf("id.heroku.com.evil.example"), []);
});

test("E6 shared sign-in hosts are in no category", () => {
  for (const host of ["accounts.google.com", "login.microsoftonline.com"]) {
    assert.deepEqual(categoriesOf(host), [], host);
  }
});

test("E6 known hosts fall in their category and look-alikes in none", () => {
  const expected = {
    "chase.com": ["banking"],
    "secure.chase.com": ["banking"],
    "app.useorigin.com": ["banking"],
    "dashboard.stripe.com": ["banking"],
    "mail.google.com": ["email"],
    "www.icloud.com": ["email"],
    "console.aws.amazon.com": ["cloud"],
    "eu-west-1.console.aws.amazon.com": ["cloud"],
    "supabase.com": ["cloud"],
    "localhost": ["local"],
    "app.localhost": ["local"],
    "127.0.0.1": ["local"],
    "127.8.0.1": ["local"],
    "[::1]": ["local"],
    "printer.local": ["local"],
    "172.31.255.255": ["local"],
    "192.168.1.20": ["local"],
    "172.32.0.1": [],
    "notchase.com": [],
    "chase.com.evil.example": [],
    "docs.stripe.com": [],
    "aws.amazon.com": [],
    "localhost.evil.example": [],
    "example.com": [],
  };
  for (const [host, categories] of Object.entries(expected)) {
    assert.deepEqual(categoriesOf(host), categories, host);
  }
});
