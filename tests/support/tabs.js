// Builders for Chrome tab records.

export function tab(id, url, extra = {}) {
  const base = {id, url, title: "Tab " + id, status: "complete"};
  return {...base, discarded: false, frozen: false, ...extra};
}

// 20 tabs: 3 on listed hosts, 17 on hosts that are not listed or only look alike.
export function twentyTabs() {
  const listed = [
    "https://chatgpt.com/c/1",
    "https://claude.ai/new",
    "https://gemini.google.com/app",
  ];
  const others = [
    "https://notchatgpt.com/",
    "https://chatgpt.com.example.net/",
    "https://myclaude.ai/",
    "https://x.gemini.google.com/",
    "chrome://extensions/",
    "about:blank",
  ];
  while (others.length < 17) {
    others.push("https://site" + others.length + ".example/");
  }
  return [...listed, ...others].map((url, index) => tab(index + 1, url));
}
