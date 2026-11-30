/**
 * The app bundles only the core namespaces; Academics, People and Finance
 * strings are fetched on demand (#711 PR-6). A fresh module instance stands
 * in for the app (the test setup bundles everything for other tests).
 */
import { describe, expect, it, vi } from "vitest";

describe("lazy module namespaces", () => {
  it("starts without academics/people/payments and loads one on demand", async () => {
    vi.resetModules();
    const { initI18n, loadNamespaces, LAZY_NAMESPACES } = await import("./config");
    const i18n = initI18n();
    await i18n.changeLanguage("en");

    expect(i18n.hasResourceBundle("en", "dashboard")).toBe(true);
    for (const ns of LAZY_NAMESPACES) expect(i18n.hasResourceBundle("en", ns)).toBe(false);

    await loadNamespaces("academics");
    expect(i18n.hasResourceBundle("en", "academics")).toBe(true);
    expect(i18n.hasResourceBundle("en", "payments")).toBe(false);
  });
});
