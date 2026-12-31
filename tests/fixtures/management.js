// What chrome.management.getAll() answers, in the documented ExtensionInfo shape. Written
// by hand, except where a comment names what a real Chrome gave.
import {tab} from "../support/tabs.js";

export const SELF_ID = "a".repeat(32);

export function extension(id, name, extra = {}) {
  return {
    id,
    name,
    description: "",
    version: "1.0.0",
    type: "extension",
    enabled: true,
    mayDisable: true,
    installType: "normal",
    permissions: [],
    hostPermissions: [],
    ...extra,
  };
}

export const CLAUDE = extension("fcoeoabgfenejglbffodgkkbkcdhcgfn", "Claude", {
  description: "Claude in Chrome",
  permissions: ["storage", "history", "activeTab", "debugger", "tabs"],
  hostPermissions: ["<all_urls>"],
});

// Not on the sourced list; found by the words of its name.
export const NAME_MATCH = extension("b".repeat(32), "Page Helper AI", {
  hostPermissions: ["https://docs.example.com/*"],
});

export const DISABLED = extension("ejcfepkfckglbgocfkanmcdngdijcgld", "ChatGPT search", {
  enabled: false,
  hostPermissions: ["<all_urls>"],
});

export const THEME = extension("c".repeat(32), "AI Theme", {type: "theme"});

export const SELF = extension(SELF_ID, "AI Tab Detector", {
  permissions: ["webRequest", "scripting", "management", "storage"],
  hostPermissions: ["<all_urls>"],
});

export const NOT_AI = extension("d".repeat(32), "Colour Picker", {
  hostPermissions: ["<all_urls>"],
});

// An unpacked extension whose site access comes only from content scripts. Chrome for
// Testing 147 gave `hostPermissions: []` for one (changes/CR-2.md, ADR 0001).
export const RUNTIME_MONITOR = extension("e".repeat(32), "AI Runtime Monitor", {
  installType: "development",
  hostPermissions: [],
});

// One explicit host, and content scripts on another site, which Chrome does not report (M1).
// tests/e2e/real-chrome.test.js compares this record and the one above with a real Chrome.
export const MIXED = extension("f".repeat(32), "AI Mixed Reader", {
  installType: "development",
  hostPermissions: ["https://docs.example.com/*"],
});

export const INSTALLED = [NOT_AI, SELF, NAME_MATCH, THEME, DISABLED, CLAUDE];

// 20 tabs on 18 hosts: one bank, one mail, one cloud console, one local server.
export function reachTabs() {
  const urls = [
    "https://secure.chase.com/accounts",
    "https://mail.google.com/mail/u/0/",
    "https://console.aws.amazon.com/ec2",
    "http://localhost:3000/",
    "https://docs.example.com/a",
    "https://docs.example.com/b",
    "http://docs.example.com:8080/c",
  ];
  while (urls.length < 20) {
    urls.push("https://site" + (urls.length + 1) + ".example/");
  }
  return urls.map((url, index) => tab(index + 1, url));
}
