export default {
  "date": "2026-12-14",
  "schemes": [
    {"scheme": "chrome", "closed": true, "source": "https://developer.chrome.com/docs/extensions/develop/concepts/activeTab"},
    {"scheme": "chrome-extension", "source": "https://github.com/chromium/chromium/blob/main/extensions/common/permissions/permissions_data.cc"},
    {"scheme": "file", "source": "https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns"},
    {"scheme": "about", "source": "https://developer.chrome.com/docs/extensions/reference/api/scripting"},
    {"scheme": "data", "source": "https://developer.chrome.com/docs/extensions/reference/api/scripting"},
    {"scheme": "blob", "source": "https://developer.chrome.com/docs/extensions/reference/api/scripting"},
    {"scheme": "filesystem", "source": "https://developer.chrome.com/docs/extensions/reference/api/scripting"}
  ],
  "hosts": [
    {"host": "chromewebstore.google.com", "match": "exact", "source": "https://github.com/chromium/chromium/blob/main/extensions/common/permissions/permissions_data.cc"}
  ],
  "noAddress": {"source": "https://developer.chrome.com/docs/extensions/develop/concepts/activeTab"}
};
