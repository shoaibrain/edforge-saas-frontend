/**
 * Plural resolution against the real locale bundles.
 *
 * i18next ^25 resolves counted keys via CLDR suffixes (`key_one` / `key_other`).
 * The legacy v3 `key_plural` suffix is ignored, which used to make every
 * counted string render singular ("Delete 3 staff member?").
 */

import { beforeAll, describe, expect, it } from "vitest";
import { i18n, initI18n } from "./config";

describe("plural resolution", () => {
  beforeAll(() => {
    initI18n();
  });

  it("renders the plural form for count > 1 (en)", () => {
    const t = i18n.getFixedT("en");
    expect(t("people:bulkDelete.title", { count: 3 })).toBe(
      "Delete 3 staff members?",
    );
  });

  it("renders the singular form for count = 1 (en)", () => {
    const t = i18n.getFixedT("en");
    expect(t("people:bulkDelete.title", { count: 1 })).toBe(
      "Delete 1 staff member?",
    );
  });

  it("resolves one/other forms for Nepali", () => {
    const t = i18n.getFixedT("ne");
    expect(t("people:bulkDelete.title", { count: 1 })).toBe(
      "1 कर्मचारी हटाउने हो?",
    );
    expect(t("people:bulkDelete.title", { count: 3 })).toBe(
      "3 कर्मचारीहरू हटाउने हो?",
    );
  });
});
