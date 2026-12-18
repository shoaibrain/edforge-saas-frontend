// @vitest-environment node
/**
 * The ES-module front the shell build puts in place of @aibrains/shared-types
 * exports exactly what the package's own index does, value for value.
 */
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { writeSharedTypesEsm } from "../shared-types-esm";

const shellDir = resolve(__dirname, "../..");

describe("shared-types ES-module front", () => {
  it("re-exports every name of the package index, each from a file that defines that same value", async () => {
    const out = join(
      mkdtempSync(join(tmpdir(), "st-esm-")),
      "shared-types.mjs",
    );
    writeSharedTypesEsm(shellDir, out);
    const require = createRequire(join(shellDir, "package.json"));
    const index = require("@aibrains/shared-types") as Record<string, unknown>;

    const text = readFileSync(out, "utf8");
    const exported = new Map<string, string>();
    for (const [, specs, from] of text.matchAll(
      /^export \{ (.+) \} from (".+")$/gm,
    )) {
      for (const spec of specs.split(", ")) {
        const [own, as = own] = spec.split(" as ");
        exported.set(as, `${JSON.parse(from)}#${own}`);
      }
    }
    expect([...exported.keys()].sort()).toEqual(
      Object.keys(index)
        .filter((k) => k !== "__esModule")
        .sort(),
    );
    for (const [name, at] of exported) {
      const [file, own] = at.split("#");
      const mod = require(file === "zod" ? "zod" : file) as Record<
        string,
        unknown
      >;
      expect(mod[own], name).toBe(index[name]);
    }
  });
});
