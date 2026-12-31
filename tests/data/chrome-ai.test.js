import assert from "node:assert/strict";
import {test} from "node:test";
import chromeAi from "../../extension/data/chrome-ai.js";

const GOOGLE = /^https:\/\/(?:support\.google\.com|www\.google\.com|developer\.chrome\.com)\/\S+$/;

test("E7 the built-in AI list has F7a to F7l, each with a source", () => {
  // F7m (tab organizer, tab compare) has no source, so it is not shipped.
  assert.deepEqual(chromeAi.features.map((feature) => [feature.id, feature.name]), [
    ["F7a", "Gemini in Chrome"],
    ["F7b", "Help me write"],
    ["F7c", "AI Mode"],
    ["F7d", "auto browse (Gemini completes tasks)"],
    ["F7e", "AI history search"],
    ["F7f", "AI themes"],
    ["F7g", "AI tab search"],
    ["F7h", "talk to type"],
    ["F7i", "on-device generative AI models"],
    ["F7j", "built-in AI web APIs (Gemini Nano)"],
    ["F7k", "Gemini Nano scam detection"],
    ["F7l", "summarize, select content, Nano Banana image model, Skills"],
  ]);
  for (const feature of chromeAi.features) {
    assert.ok(feature.sources.length > 0, feature.id);
    assert.equal(new Set(feature.sources).size, feature.sources.length, feature.id);
    for (const source of feature.sources) {
      assert.match(source, GOOGLE, feature.id);
    }
  }
});
