// JSON.parse keeps only the last of two equal keys, so a second "year" block in
// calendar.json silently dropped the planner's strings. Read the files raw.

import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const LOCALES = resolve(__dirname, "locales");

function duplicateKeys(text: string): string[] {
  const duplicates: string[] = [];
  const objects: Set<string>[] = [];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "{") objects.push(new Set());
    else if (c === "}") objects.pop();
    else if (c === '"') {
      let end = i + 1;
      while (text[end] !== '"') end += text[end] === "\\" ? 2 : 1;
      let next = end + 1;
      while (/\s/.test(text[next])) next++;
      if (text[next] === ":") {
        const key = JSON.parse(text.slice(i, end + 1)) as string;
        const seen = objects[objects.length - 1];
        if (seen.has(key)) duplicates.push(key);
        seen.add(key);
      }
      i = end;
    }
  }
  return duplicates;
}

const files = readdirSync(LOCALES).flatMap((language) =>
  readdirSync(join(LOCALES, language))
    .filter((name) => name.endsWith(".json"))
    .map((name) => `${language}/${name}`),
);

describe("locale files", () => {
  it("finds the files", () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it.each(files)("%s has no key twice in one object", (file) => {
    expect(duplicateKeys(readFileSync(join(LOCALES, file), "utf8"))).toEqual([]);
  });

  it("catches a repeated key", () => {
    expect(duplicateKeys('{"a": {"b": 1, "b": 2}, "c": [{"d": 1}, {"d": 2}]}')).toEqual(["b"]);
  });
});
