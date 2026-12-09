import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Copy a school sees must never talk about the backend, promise features
// "later", or use the retired "roll call" wording.
const BANNED = [
  /waiting on the backend/i,
  /waits on the backend/i,
  /join the calendar later/i,
  /roll call/i,
];

const localesDir = join(__dirname, "locales");

function strings(value: unknown, path: string, out: Array<[string, string]>) {
  if (typeof value === "string") out.push([path, value]);
  else if (value && typeof value === "object")
    for (const [k, v] of Object.entries(value)) strings(v, `${path}.${k}`, out);
}

describe("no developer copy in locales", () => {
  for (const lang of readdirSync(localesDir)) {
    it(`${lang} has none of the banned phrases`, () => {
      const hits: string[] = [];
      for (const file of readdirSync(join(localesDir, lang)).filter((f) => f.endsWith(".json"))) {
        const all: Array<[string, string]> = [];
        strings(JSON.parse(readFileSync(join(localesDir, lang, file), "utf8")), file, all);
        for (const [path, text] of all) if (BANNED.some((re) => re.test(text))) hits.push(`${path}: ${text}`);
      }
      expect(hits).toEqual([]);
    });
  }

  it("the app manifest has none of the banned phrases", () => {
    const manifest = readFileSync(join(__dirname, "../../../apps/shell/public/manifest.json"), "utf8");
    expect(BANNED.filter((re) => re.test(manifest))).toEqual([]);
  });
});
