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

describe("Nepali core namespaces", () => {
  it("bundles English only and fetches the Nepali core when Nepali is chosen", async () => {
    vi.resetModules();
    const { initI18n, i18nReady } = await import("./config");
    const i18n = initI18n();
    await i18nReady();
    await i18n.changeLanguage("en");
    expect(i18n.hasResourceBundle("en", "common")).toBe(true);
    expect(i18n.hasResourceBundle("ne", "common")).toBe(false);

    await i18n.changeLanguage("ne");
    for (const ns of ["common", "nav", "settings", "dashboard"]) expect(i18n.hasResourceBundle("ne", ns)).toBe(true);
    expect(i18n.t("common:language", { lng: "ne" })).toBe("भाषा");
  });
});

describe("Settings page words", () => {
  it("stay out of the first load, arrive when asked, and follow a language change", async () => {
    vi.resetModules();
    const { initI18n, loadSettingsWords } = await import("./config");
    const i18n = initI18n();
    await i18n.changeLanguage("en");
    expect(i18n.exists("settings:security.title")).toBe(true);
    expect(i18n.exists("settings:wizard.steps")).toBe(false);

    await loadSettingsWords();
    expect(i18n.exists("settings:wizard.header")).toBe(true);
    expect(i18n.exists("settings:security.title")).toBe(true);

    await i18n.changeLanguage("ne");
    await vi.waitFor(() => expect(i18n.getResource("ne", "settings", "wizard")).toBeDefined());
    expect(i18n.getResource("ne", "settings", "security")).toBeDefined();
  });
});
