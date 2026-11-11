/**
 * Locale parity tests.
 *
 * These derive from the same namespace registry used by runtime i18n config so
 * adding a namespace without Nepali coverage fails immediately.
 */

import { describe, expect, it } from "vitest";
import {
  I18N_RESOURCES,
  NAMESPACES,
  SUPPORTED_LANGUAGES,
  type Namespace,
} from "./config";

type LocaleObject = Record<string, unknown>;

/**
 * CLDR plural suffixes i18next v4+ JSON resolves (`_zero` … `_other`), plus the
 * legacy v3 `_plural`, which i18next ^25 silently ignores without
 * `compatibilityJSON: 'v3'` — a `key_plural` sibling never renders.
 */
const PLURAL_SUFFIX = /_(zero|one|two|few|many|other|plural)$/;

/** Strip a trailing CLDR plural suffix so plural variants compare by base key. */
function pluralBase(key: string): string {
  return key.replace(PLURAL_SUFFIX, "");
}

function getKeys(obj: LocaleObject, prefix = ""): string[] {
  const keys: string[] = [];

  for (const key of Object.keys(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    const value = obj[key];

    if (value && typeof value === "object" && !Array.isArray(value)) {
      keys.push(...getKeys(value as LocaleObject, fullKey));
    } else {
      keys.push(fullKey);
    }
  }

  return keys.sort();
}

function valueAt(obj: LocaleObject, path: string): unknown {
  return path.split(".").reduce<unknown>((current, key) => {
    if (!current || typeof current !== "object" || Array.isArray(current))
      return undefined;
    return (current as LocaleObject)[key];
  }, obj);
}

function resourceFor(
  language: "en" | "ne",
  namespace: Namespace,
): LocaleObject {
  return I18N_RESOURCES[language][namespace] as LocaleObject;
}

describe("locale registry", () => {
  it("has resources for every configured language and namespace", () => {
    for (const language of SUPPORTED_LANGUAGES) {
      for (const namespace of NAMESPACES) {
        expect(
          I18N_RESOURCES[language][namespace],
          `Missing ${language}/${namespace}.json resource`,
        ).toBeTruthy();
      }
    }
  });
});

describe("plural keys use CLDR suffixes", () => {
  for (const language of SUPPORTED_LANGUAGES) {
    for (const namespace of NAMESPACES) {
      const keys = getKeys(resourceFor(language, namespace));

      it(`${language}/${namespace}.json has no legacy _plural keys`, () => {
        const legacy = keys.filter((key) => key.endsWith("_plural"));

        expect(
          legacy,
          `${language}/${namespace}.json uses the i18next v3 "_plural" suffix, which ` +
            `i18next v25 never resolves (the singular always renders). Rename ` +
            `"key" → "key_one" and "key_plural" → "key_other": ${legacy.join(", ")}`,
        ).toEqual([]);
      });

      it(`${language}/${namespace}.json plural keys always have an _other form`, () => {
        const keySet = new Set(keys);
        const pluralBases = new Set(
          keys.filter((key) => PLURAL_SUFFIX.test(key)).map(pluralBase),
        );
        const missingOther = [...pluralBases].filter(
          (base) => !keySet.has(`${base}_other`),
        );

        expect(
          missingOther,
          `${language}/${namespace}.json plural keys without the "_other" catch-all: ` +
            missingOther.join(", "),
        ).toEqual([]);
      });
    }
  }
});

describe("locale parity (en ↔ ne)", () => {
  for (const namespace of NAMESPACES) {
    describe(`namespace: ${namespace}`, () => {
      it("English keys have corresponding Nepali keys", () => {
        const enKeys = getKeys(resourceFor("en", namespace));
        const neKeys = new Set(getKeys(resourceFor("ne", namespace)));
        const missing = enKeys.filter((key) => !neKeys.has(key));

        expect(
          missing,
          `Missing in ne/${namespace}.json: ${missing.join(", ")}`,
        ).toEqual([]);
      });

      it("Nepali keys have corresponding English keys", () => {
        const neKeys = getKeys(resourceFor("ne", namespace));
        const enKeys = new Set(getKeys(resourceFor("en", namespace)));
        const extra = neKeys.filter((key) => !enKeys.has(key));

        expect(
          extra,
          `Extra in ne/${namespace}.json: ${extra.join(", ")}`,
        ).toEqual([]);
      });

      it("Nepali leaves are non-empty strings", () => {
        const neResource = resourceFor("ne", namespace);

        for (const key of getKeys(neResource)) {
          const value = valueAt(neResource, key);

          expect(
            value,
            `ne/${namespace}.json "${key}" should be a non-empty string`,
          ).toBeTruthy();
          expect(
            typeof value,
            `ne/${namespace}.json "${key}" should be string, got ${typeof value}`,
          ).toBe("string");
        }
      });
    });
  }
});
