import assert from "node:assert/strict";
import {test} from "node:test";
import {buildHostIndex, matchHost, matchPattern} from "../../extension/core/match.js";
import {tabHost} from "../../extension/core/url.js";
import aiHosts from "../../extension/data/ai-hosts.js";
import googleSearch from "../../extension/data/google-search-domains.js";

const index = buildHostIndex(aiHosts.rules);
const idOf = (host, path = "/") => {
  const rule = matchHost(index, {host, path});
  return rule ? rule.id : null;
};

test("E2 look-alike hosts do not match", () => {
  const lookAlikes = [
    "notchatgpt.com",
    "chatgpt.com.example.net",
    "chatgpt.co",
    "chatgpt.com.",
    "chatgptcom",
    "xn--chatgpt.com",
    "myclaude.ai",
    "claude.ai.example.net",
    "claude-ai.com",
    "evilgemini.google.com",
    "gemini.google.com.example.net",
    "google.com",
    "com",
    "ai",
    "",
  ];
  for (const host of lookAlikes) {
    assert.equal(idOf(host), null, host);
  }
});

test("E2 an exact rule matches its host and no subdomain", () => {
  assert.equal(idOf("gemini.google.com"), "host:gemini.google.com");
  assert.equal(idOf("x.gemini.google.com"), null);
});

test("E2 a suffix rule matches its host and every subdomain", () => {
  assert.equal(idOf("chatgpt.com"), "host:chatgpt.com");
  assert.equal(idOf("www.chatgpt.com"), "host:chatgpt.com");
  assert.equal(idOf("a.b.chatgpt.com"), "host:chatgpt.com");
  assert.equal(idOf("claude.ai"), "host:claude.ai");
});

test("E2 an exact rule wins over a suffix rule on the same host", () => {
  const both = buildHostIndex([
    {id: "s", host: "example.com", match: "suffix"},
    {id: "e", host: "app.example.com", match: "exact"},
  ]);
  assert.equal(matchHost(both, {host: "app.example.com", path: "/"}).id, "e");
  assert.equal(matchHost(both, {host: "x.app.example.com", path: "/"}).id, "s");
  assert.equal(matchHost(buildHostIndex([]), {host: "example.com", path: "/"}), null);
});

test("E3 X14 a path rule covers its path on a segment boundary", () => {
  const inMaps = ["/maps", "/maps/", "/maps/place/x"];
  const inSearch = ["/", "/search"];
  const inNeither = ["/mapsfoo", "/Maps", "/x/maps", "/maps%2Fx", "/searchfoo", "/search/",
    "/search/x", "/Search", "/travel", ""];
  for (const host of ["www.google.com", "www.google.co.in", "www.google.fr"]) {
    const productOf = (path) => matchHost(index, {host, path})?.display;
    for (const path of inMaps) {
      assert.equal(productOf(path), "Google Maps", host + path);
    }
    for (const path of inSearch) {
      assert.equal(productOf(path), "Google Search", host + path);
    }
    for (const path of inNeither) {
      assert.equal(productOf(path), undefined, host + path);
    }
  }
  // A rule without paths covers the whole host.
  assert.equal(idOf("maps.google.com", "/any/path"), "host:maps.google.com");
});

test("E3 X14 the lookup goes on when the path does not fit", () => {
  const rule = (id, host, match, paths) => ({id, host, match, ...(paths ? {paths} : {})});
  const split = buildHostIndex([
    rule("a", "app.example.com", "exact", [{path: "/a", match: "prefix"}]),
    rule("b", "app.example.com", "exact", [{path: "/b", match: "exact"}]),
    rule("s", "example.com", "suffix"),
  ]);
  const found = (path) => matchHost(split, {host: "app.example.com", path}).id;
  assert.deepEqual(["/a/1", "/b", "/b/1", "/c"].map(found), ["a", "b", "s", "s"]);
});

test("E3 X14 the path is read from the address without its query or fragment", () => {
  const at = (url) => tabHost({url}).path;
  assert.equal(at("https://www.google.com"), "/");
  assert.equal(at("https://www.google.com/search?q=/maps#/maps"), "/search");
  assert.equal(at("https://www.google.com/x/../maps/place/x?y=1"), "/maps/place/x");
});

test("E3 www. and a Google search domain match, and nothing around them", () => {
  const [{label}] = googleSearch.rules;
  for (const domain of googleSearch.domains) {
    const rule = matchHost(index, {host: "www" + domain, path: "/search"});
    assert.equal(rule.label, label, domain);
    assert.equal(rule.group, "enabled", domain);
    assert.match(rule.source, /^https:\/\//);
  }
  // A host with its own rule keeps it.
  assert.equal(idOf("www.google.co.in"), "host:www.google.co.in");
  for (const host of ["google.fr", "maps.google.fr", "www.google.fr.evil.example",
    "xwww.google.fr", "a.www.google.fr", "www.google.zz"]) {
    assert.equal(idOf(host), null, host);
  }
});

const hostOf = (url) => tabHost({url}).host;
const exact = {pattern: "bank.example", match: "exact"};
const suffix = {pattern: "bank.example", match: "suffix"};
const cidr = (pattern) => ({pattern, match: "cidr"});

test("E6 a suffix pattern covers its host and names below it, an exact one its host", () => {
  assert.equal(matchPattern(exact, "bank.example"), true);
  assert.equal(matchPattern(exact, "www.bank.example"), false);
  for (const host of ["bank.example", "www.bank.example", "a.b.bank.example"]) {
    assert.equal(matchPattern(suffix, host), true, host);
  }
  assert.equal(matchPattern(suffix, "example"), false);
  assert.equal(matchPattern({pattern: "bank.example", match: "other"}, "bank.example"), false);
});

test("E6 a CIDR pattern covers its block to the edge", () => {
  const blocks = [
    ["127.0.0.0/8", ["127.0.0.0", "127.255.255.255"], ["126.255.255.255", "128.0.0.0"]],
    ["172.16.0.0/12", ["172.16.0.0", "172.31.255.255"], ["172.15.255.255", "172.32.0.0"]],
    ["192.168.0.0/16", ["192.168.0.1", "192.168.255.255"], ["192.167.0.1", "192.169.0.0"]],
    ["10.1.2.3/32", ["10.1.2.3"], ["10.1.2.2", "10.1.2.4"]],
    ["0.0.0.0/0", ["0.0.0.0", "255.255.255.255"], ["[::1]", "a.example"]],
  ];
  for (const [block, inside, outside] of blocks) {
    assert.deepEqual(inside.filter((host) => !matchPattern(cidr(block), host)), [], block);
    assert.deepEqual(outside.filter((host) => matchPattern(cidr(block), host)), [], block);
  }
  for (const broken of ["10.0.0.0", "10.0.0.0/", "10.0.0.0/33", "10.0.0.0/x", "::/0", ""]) {
    assert.equal(matchPattern(cidr(broken), "10.0.0.0"), false, broken);
  }
});

test("E6 look-alike hosts are not sensitive", () => {
  for (const url of ["https://bank.example.evil.example/", "https://evilbank.example/",
    "https://bank.example@evil.example/"]) {
    assert.equal(matchPattern(exact, hostOf(url)), false, url);
    assert.equal(matchPattern(suffix, hostOf(url)), false, url);
  }
  assert.equal(hostOf("https://bank.example@evil.example/"), "evil.example");
  for (const url of ["https://bank.example./", "https://BANK.Example/",
    "https://bank.example:8443/"]) {
    assert.equal(matchPattern(exact, hostOf(url)), true, url);
    assert.equal(matchPattern(suffix, hostOf(url)), true, url);
  }

  const loopback = cidr("127.0.0.0/8");
  for (const host of ["10.evil.example", "127.0.0.1.evil.example", "localhost", "evil.example"]) {
    for (const block of ["10.0.0.0/8", "127.0.0.0/8", "0.0.0.0/0"]) {
      assert.equal(matchPattern(cidr(block), hostOf("http://" + host + "/")), false, host);
    }
  }
  // These two match only because new URL rewrites them as dotted addresses.
  for (const short of ["0x7f.1", "2130706433"]) {
    assert.equal(new URL("http://" + short + "/").hostname, "127.0.0.1");
    assert.equal(matchPattern(loopback, hostOf("http://" + short + "/")), true);
    assert.equal(matchPattern(loopback, short), false);
  }
  const six = hostOf("http://[::1]:3000/");
  assert.equal(six, "[::1]");
  assert.equal(matchPattern({pattern: "[::1]", match: "exact"}, six), true);
  assert.equal(matchPattern({pattern: "127.0.0.1", match: "exact"}, six), false);
  assert.equal(matchPattern(loopback, six), false);
});
