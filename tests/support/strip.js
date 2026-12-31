// The one helper every repository scan reads files through (gates.md, Scan rules).
// strip() removes comments and string literals from JavaScript source and keeps
// the code inside a template literal's ${} part. It is not a parser: a regular
// expression literal is read as code, so one that holds a quote would mislead it.
import {readdirSync, readFileSync} from "node:fs";
import {join, relative, sep} from "node:path";
import {fileURLToPath} from "node:url";

export const root = fileURLToPath(new URL("../../", import.meta.url));

function quotedEnd(source, start) {
  let i = start + 1;
  while (i < source.length && source[i] !== source[start]) {
    i += source[i] === "\\" ? 2 : 1;
  }
  return i + 1;
}

function templateText(source, start) {
  let i = start;
  while (i < source.length && source[i] !== "`") {
    if (source[i] === "$" && source[i + 1] === "{") {
      return {next: i + 2, code: true};
    }
    i += source[i] === "\\" ? 2 : 1;
  }
  return {next: i + 1, code: false};
}

export function strip(source) {
  let out = "";
  let i = 0;
  const depths = [];
  const text = (from) => {
    const part = templateText(source, from);
    if (part.code) {
      depths.push(0);
    }
    out += part.code ? "${" : "`";
    i = part.next;
  };
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];
    const top = depths.length - 1;
    if (ch === "/" && next === "/") {
      const end = source.indexOf("\n", i);
      i = end === -1 ? source.length : end;
    } else if (ch === "/" && next === "*") {
      const end = source.indexOf("*/", i + 2);
      i = end === -1 ? source.length : end + 2;
    } else if (ch === '"' || ch === "'") {
      out += '""';
      i = quotedEnd(source, i);
    } else if (ch === "`") {
      out += "`";
      text(i + 1);
    } else if (ch === "}" && top >= 0 && depths[top] === 0) {
      depths.pop();
      out += "}";
      text(i + 1);
    } else {
      if (top >= 0 && ch === "{") {
        depths[top] += 1;
      }
      if (top >= 0 && ch === "}") {
        depths[top] -= 1;
      }
      out += ch;
      i += 1;
    }
  }
  return out;
}

// Every file under a folder of the repository, as sorted paths with "/".
export function listFiles(dir) {
  return readdirSync(join(root, dir), {recursive: true, withFileTypes: true})
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .sort();
}

export function read(path) {
  return readFileSync(join(root, path), "utf8");
}

// The files a code scan reads: .js under extension/ outside data/, stripped.
export function codeFiles() {
  return listFiles("extension")
    .filter((path) => path.endsWith(".js") && !path.startsWith("extension/data/"))
    .map((path) => ({path, code: strip(read(path))}));
}

const IMPORT = new RegExp(
  "(?:^|\\n)\\s*(?:import\\s*|(?:import|export)\\b[^;'\"`]*?\\bfrom\\s*)[\"']([^\"']+)[\"']" +
    "|\\bimport\\(\\s*[\"']([^\"']+)[\"']\\s*\\)",
  "g",
);

// The module addresses a source text imports, static and dynamic, from raw text.
export function importsOf(source) {
  return [...source.matchAll(IMPORT)].map((match) => match[1] || match[2]);
}
