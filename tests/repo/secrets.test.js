import assert from "node:assert/strict";
import {test} from "node:test";
import {listFiles, read} from "../support/strip.js";

// Known key shapes only (gates.md, "secret scan"): a credential with no fixed
// prefix is not found. Each sample is made up, has the shortest length its
// pattern accepts, and is built from parts so that this file does not match itself.
const SHAPES = [
  {
    name: "private key header",
    pattern: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/,
    samples: ["", "RSA ", "OPENSSH "].map((kind) => "-----BEGIN " + kind + "PRIVATE" + " KEY-----"),
  },
  {
    name: "AWS access key id",
    pattern: /(?<![A-Za-z0-9])(?:AKIA|ASIA)[A-Z0-9]{16}(?![A-Za-z0-9])/,
    samples: ["AKIA", "ASIA"].map((prefix) => prefix + "X".repeat(16)),
  },
  {
    name: "GitHub token",
    pattern: /gh[pousr]_[A-Za-z0-9]{36}|github_pat_\w{82}/,
    samples: [
      ...["ghp_", "gho_", "ghu_", "ghs_", "ghr_"].map((prefix) => prefix + "x".repeat(36)),
      "github_pat_" + "x".repeat(82),
    ],
  },
  {
    name: "Slack token",
    pattern: /(?:xox[abeoprs]|xapp)-[A-Za-z0-9-]{10}/,
    samples: ["xoxb-", "xoxp-", "xapp-"].map((prefix) => prefix + "1".repeat(10)),
  },
  {
    name: "Google API key",
    pattern: /AIza[\w-]{35}/,
    samples: ["AIza" + "x".repeat(35)],
  },
  {
    name: "Anthropic key",
    pattern: /sk-ant-[a-z]+\d+-[\w-]{80}/,
    samples: ["sk-ant-api03-", "sk-ant-admin01-"].map((prefix) => prefix + "x".repeat(80)),
  },
  {
    name: "OpenAI key",
    pattern: /sk-(?:proj|svcacct|admin)-[\w-]{40}|(?<![\w-])sk-[A-Za-z0-9]{48}/,
    samples: [
      ...["sk-proj-", "sk-svcacct-", "sk-admin-"].map((prefix) => prefix + "x".repeat(40)),
      "sk-" + "x".repeat(48),
    ],
  },
];

// Hits as "path:line: shape". The matched text is left out, so that a failing
// run does not copy a real key into a log.
function hits(path, text) {
  return text.split("\n").flatMap((line, index) => SHAPES
    .filter((shape) => shape.pattern.test(line))
    .map((shape) => path + ":" + (index + 1) + ": " + shape.name));
}

test("E10 no credential in the repository's product files", () => {
  for (const {name, samples} of SHAPES) {
    for (const sample of samples) {
      const bad = (value) => "// first line\nconst key = \"" + value + "\";\n";
      assert.deepEqual(hits("bad.js", bad(sample)), ["bad.js:2: " + name]);
      assert.deepEqual(hits("bad.js", bad(sample.slice(0, -1))), [], name + ", one short");
    }
  }

  const files = [...listFiles("extension"), ...listFiles("tests"), "README.md"];
  for (const path of ["extension/manifest.json", "tests/repo/secrets.test.js"]) {
    assert.ok(files.includes(path), path + " is not scanned");
  }
  assert.deepEqual(files.flatMap((path) => hits(path, read(path))), []);
});
