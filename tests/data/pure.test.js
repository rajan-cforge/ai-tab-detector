import assert from "node:assert/strict";
import {test} from "node:test";
import aiExtensions from "../../extension/data/ai-extensions.js";
import aiHosts from "../../extension/data/ai-hosts.js";
import chatbotVendors from "../../extension/data/chatbot-vendors.js";
import chromeAi from "../../extension/data/chrome-ai.js";
import googleSearch from "../../extension/data/google-search-domains.js";
import permissions from "../../extension/data/permissions.js";
import restricted from "../../extension/data/restricted-pages.js";
import sensitive from "../../extension/data/sensitive-sites.js";
import theme from "../../extension/data/theme.js";
import words from "../../extension/data/words.js";
import {listFiles, read} from "../support/strip.js";

const loaded = {
  "extension/data/ai-extensions.js": aiExtensions,
  "extension/data/ai-hosts.js": aiHosts,
  "extension/data/chatbot-vendors.js": chatbotVendors,
  "extension/data/chrome-ai.js": chromeAi,
  "extension/data/google-search-domains.js": googleSearch,
  "extension/data/permissions.js": permissions,
  "extension/data/restricted-pages.js": restricted,
  "extension/data/sensitive-sites.js": sensitive,
  "extension/data/theme.js": theme,
  "extension/data/words.js": words,
};

// A data file is exactly `export default <one JSON value>;` and a final newline.
function parseData(text) {
  const start = "export default ";
  const end = ";\n";
  if (!text.startsWith(start) || !text.endsWith(end)) {
    throw new Error("not of the form: export default <JSON>;");
  }
  return JSON.parse(text.slice(start.length, -end.length));
}

test("E7 data files are pure JSON", () => {
  assert.deepEqual(parseData('export default {"a": 1};\n'), {a: 1});
  const impure = [
    'export default {"a": 1 + 1};\n',
    "export default {a: 1};\n",
    'const a = 1;\nexport default {"a": 1};\n',
    'export default {"a": 1};\nfetch("https://example.com");\n',
    'export default {"a": 1}; // note\n',
    'import a from "./theme.js";\nexport default {"a": 1};\n',
  ];
  for (const text of impure) {
    assert.throws(() => parseData(text), text);
  }

  const files = listFiles("extension/data");
  assert.deepEqual(files, Object.keys(loaded).sort());
  for (const path of files) {
    assert.deepEqual(parseData(read(path)), loaded[path], path);
  }
});
