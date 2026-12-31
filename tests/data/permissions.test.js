import assert from "node:assert/strict";
import {test} from "node:test";
import permissions from "../../extension/data/permissions.js";
import {read} from "../support/strip.js";

const POLICY = "default-src 'none'; script-src 'self'; object-src 'none'; style-src 'self'; "
  + "base-uri 'none'; form-action 'none'";
const FORBIDDEN_KEYS = ["content_scripts", "externally_connectable", "web_accessible_resources",
  "optional_permissions", "optional_host_permissions", "options_page", "options_ui"];

function manifestFaults(manifest) {
  const faults = [];
  const asked = [...(manifest.permissions || [])].sort().join(",");
  if (asked !== "management,scripting,storage,webRequest") {
    faults.push("permissions");
  }
  if ((manifest.host_permissions || []).join(",") !== "<all_urls>") {
    faults.push("host_permissions");
  }
  const policy = manifest.content_security_policy || {};
  if (Object.keys(policy).join(",") !== "extension_pages" || policy.extension_pages !== POLICY) {
    faults.push("content_security_policy");
  }
  return faults.concat(FORBIDDEN_KEYS.filter((key) => key in manifest));
}

// Permissions without a sentence, and sentences without a permission.
function unexplained(manifest, own) {
  const asked = [...(manifest.permissions || []), ...(manifest.host_permissions || [])];
  return [
    ...asked.filter((name) => typeof own[name] !== "string" || own[name].trim() === ""),
    ...Object.keys(own).filter((name) => !asked.includes(name)),
  ];
}

test("E7 every manifest permission is explained", () => {
  const asks = {permissions: ["storage", "tabs"], host_permissions: ["<all_urls>"]};
  assert.deepEqual(unexplained(asks, {storage: "Keep.", tabs: " ", cookies: "Read."}),
    ["tabs", "<all_urls>", "cookies"]);

  assert.deepEqual(unexplained(JSON.parse(read("extension/manifest.json")), permissions.own), []);
  assert.deepEqual(permissions.own, {
    "webRequest": "See which hosts each tab contacts, to spot AI and chat vendors. "
      + "We only watch; we never block or change a request.",
    "scripting": "Run a small check inside a page that looks for known AI markers. "
      + "It reports rule names only, never page text.",
    "management": "Read the list of your extensions and their permissions. Chrome words this as "
      + "\"Manage your apps, extensions, and themes\"; we never change or remove one.",
    "storage": "Keep findings in memory while Chrome is open. Nothing is written to disk.",
    "<all_urls>": "Read each tab's address and title, and run the marker check on any site.",
  });
});

test("E6 six permissions of other extensions have a sourced sentence", () => {
  assert.deepEqual(permissions.other.map((row) => [row.permission, row.sentence]), [
    ["tabs", "see the address and title of every open tab"],
    ["debugger", "control a tab the way developer tools can, including clicking and typing"],
    ["webRequest", "see the network requests your tabs make"],
    ["cookies", "read and change cookies for the sites it can reach"],
    ["clipboardRead", "read what you copy to the clipboard"],
    ["history", "see your browsing history"],
  ]);
  for (const row of permissions.other) {
    assert.equal(row.source,
      "https://developer.chrome.com/docs/extensions/reference/permissions-list", row.permission);
  }
});

test("E1 manifest asks for exactly these", () => {
  const manifest = JSON.parse(read("extension/manifest.json"));
  const bad = [
    [{permissions: [...manifest.permissions, "tabs"]}, "permissions"],
    [{permissions: ["webRequest", "scripting", "storage"]}, "permissions"],
    [{host_permissions: ["https://*/*"]}, "host_permissions"],
    [{host_permissions: undefined}, "host_permissions"],
    [{content_security_policy: undefined}, "content_security_policy"],
    [{content_security_policy: {extension_pages: "script-src 'self'"}}, "content_security_policy"],
    [{content_security_policy: {extension_pages: POLICY, sandbox: "x"}}, "content_security_policy"],
    [{content_scripts: []}, "content_scripts"],
    [{externally_connectable: {}}, "externally_connectable"],
    [{web_accessible_resources: []}, "web_accessible_resources"],
    [{optional_permissions: []}, "optional_permissions"],
  ];
  for (const [change, fault] of bad) {
    assert.deepEqual(manifestFaults({...manifest, ...change}), [fault]);
  }
  assert.deepEqual(manifestFaults({}),
    ["permissions", "host_permissions", "content_security_policy"]);

  assert.deepEqual(manifestFaults(manifest), []);
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.minimum_chrome_version, "111");
  assert.deepEqual(manifest.background,
    {service_worker: "worker/service-worker.js", type: "module"});
  assert.deepEqual(manifest.action,
    {default_popup: "popup/popup.html", default_title: "AI Tab Detector"});
});
