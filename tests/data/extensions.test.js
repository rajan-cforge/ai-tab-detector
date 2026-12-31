import assert from "node:assert/strict";
import {test} from "node:test";
import aiExtensions from "../../extension/data/ai-extensions.js";

const CLAUDE = "fcoeoabgfenejglbffodgkkbkcdhcgfn";
// Their store listings show a website and no developer name.
const NO_PUBLISHER = [
  "mhnlakgilnojmhinhkckjpncpbhabphi",
  "pdnenlnelpdomajfejgapbdpmjkfpjkp",
  "imbddededgmcgfhfpcjmijokokekbkal",
  "bnmojkbbkkonlmlfgejehefjldooiedp",
];

const filled = (value) => typeof value === "string" && value !== "" && value === value.trim();

function rowFaults(row) {
  const checks = {
    id: /^[a-p]{32}$/.test(row.id),
    name: filled(row.name),
    publisher: NO_PUBLISHER.includes(row.id) ? row.publisher === null : filled(row.publisher),
    // The listing that was read is the listing of this very id.
    source: String(row.source).startsWith("https://chromewebstore.google.com/detail/")
      && row.source.endsWith("/" + row.id),
  };
  return Object.keys(checks).filter((key) => !checks[key]);
}

test("E6 the extension list has 40 unique 32-letter ids", () => {
  const good = aiExtensions.extensions[0];
  assert.deepEqual(rowFaults(good), []);
  assert.deepEqual(rowFaults({...good, id: good.id.slice(1) + "z", name: " ", publisher: null}),
    ["id", "name", "publisher", "source"]);

  assert.equal(aiExtensions.extensions.length, 40);
  assert.equal(new Set(aiExtensions.extensions.map((row) => row.id)).size, 40);
  for (const row of aiExtensions.extensions) {
    assert.deepEqual(Object.keys(row), ["id", "name", "publisher", "source"]);
    assert.deepEqual(rowFaults(row), [], row.id);
  }
});

test("E6 Claude in Chrome is listed", () => {
  // The store listing of Claude in Chrome is named "Claude".
  assert.deepEqual(aiExtensions.extensions.find((row) => row.id === CLAUDE), {
    id: CLAUDE,
    name: "Claude",
    publisher: "Anthropic",
    source: "https://chromewebstore.google.com/detail/claude/" + CLAUDE,
  });
});

test("E6 the name keywords are the sourced heuristic list", () => {
  const {strong, medium, generic, source} = aiExtensions.nameMatch;
  assert.deepEqual(strong, ["gpt", "chatgpt", "claude", "gemini", "copilot", "perplexity", "grok",
    "deepseek", "llm"]);
  assert.deepEqual(medium, ["ai"]);
  assert.deepEqual(generic, ["assistant", "agent", "summarize", "summarizer", "summary",
    "paraphrase", "rewrite", "transcribe", "transcription", "note taker", "notetaker", "sidebar"]);
  assert.equal(source, "https://developer.chrome.com/docs/extensions/reference/api/management");
});
