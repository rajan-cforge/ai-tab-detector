export default {
  "own": {
    "webRequest": "See which hosts each tab contacts, to spot AI and chat vendors. We only watch; we never block or change a request.",
    "scripting": "Run a small check inside a page that looks for known AI markers. It reports rule names only, never page text.",
    "management": "Read the list of your extensions and their permissions. Chrome words this as \"Manage your apps, extensions, and themes\"; we never change or remove one.",
    "storage": "Keep findings in memory while Chrome is open. Nothing is written to disk.",
    "<all_urls>": "Read each tab's address and title, and run the marker check on any site."
  },
  "other": [
    {"permission": "tabs", "sentence": "see the address and title of every open tab", "source": "https://developer.chrome.com/docs/extensions/reference/permissions-list"},
    {"permission": "debugger", "sentence": "control a tab the way developer tools can, including clicking and typing", "source": "https://developer.chrome.com/docs/extensions/reference/permissions-list"},
    {"permission": "webRequest", "sentence": "see the network requests your tabs make", "source": "https://developer.chrome.com/docs/extensions/reference/permissions-list"},
    {"permission": "cookies", "sentence": "read and change cookies for the sites it can reach", "source": "https://developer.chrome.com/docs/extensions/reference/permissions-list"},
    {"permission": "clipboardRead", "sentence": "read what you copy to the clipboard", "source": "https://developer.chrome.com/docs/extensions/reference/permissions-list"},
    {"permission": "history", "sentence": "see your browsing history", "source": "https://developer.chrome.com/docs/extensions/reference/permissions-list"}
  ]
};
