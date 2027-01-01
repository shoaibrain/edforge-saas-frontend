import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ResolvedSettings } from "@edforge/config/resolved-settings";
import { SYSTEM_DEFAULTS } from "@edforge/config/resolved-settings";
import { hasFraction, normalizeCurrencyLocale, toNepaliShortMoney, useCurrency } from "./use-currency";

const baseSettings: ResolvedSettings = {
  currency: "NPR",
  timezone: "Asia/Kathmandu",
  dateFormat: "YYYY-MM-DD",
  timeFormat: "12h",
  calendarSystem: "bikram_sambat",
  enableDualDateDisplay: true,
  numberFormat: "south_asian",
  locale: "en-US",
  weekStartsOn: "sunday",
};

describe("normalizeCurrencyLocale", () => {
  it("normalizes active Nepali platform language to the shared formatter locale", () => {
    expect(normalizeCurrencyLocale("ne")).toBe("ne");
    expect(normalizeCurrencyLocale("ne-NP")).toBe("ne");
    expect(normalizeCurrencyLocale("NE_np")).toBe("ne");
  });

  it("does not force non-Nepali locales into the shared formatter", () => {
    expect(normalizeCurrencyLocale("en-US")).toBeUndefined();
    expect(normalizeCurrencyLocale("")).toBeUndefined();
  });
});

describe("useCurrency", () => {
  it("keeps the existing English-style NPR format by default", () => {
    const { result } = renderHook(() => useCurrency(baseSettings));

    expect(result.current.format(12500)).toBe("NPR 12,500.00");
  });

  it("does not infer platform language from tenant regional locale", () => {
    const { result } = renderHook(() =>
      useCurrency({
        ...baseSettings,
        locale: "ne-NP",
      }),
    );

    expect(result.current.format(12500)).toBe("NPR 12,500.00");
  });

  it("uses native Nepali symbol and digits when active platform language is Nepali", () => {
    const { result } = renderHook(() =>
      useCurrency(baseSettings, { platformLanguage: "ne" }),
    );

    expect(result.current.format(12500)).toBe("रू १२,५००.००");
  });

  it("keeps English-style formatting when active platform language is English", () => {
    const { result } = renderHook(() =>
      useCurrency(
        {
          ...baseSettings,
          locale: "ne-NP",
        },
        { platformLanguage: "en" },
      ),
    );

    expect(result.current.format(12500)).toBe("NPR 12,500.00");
  });
});

describe("compact grouping is currency-driven (USD-flash symptom lock)", () => {
  it("formats USD with western compact notation", () => {
    const { result } = renderHook(() =>
      useCurrency({ ...baseSettings, currency: "USD" }),
    );
    expect(result.current.formatCompact(1260000)).toBe("$1.3M");
    expect(result.current.formatCompact(251800)).toBe("$251.8K");
  });

  it("formats NPR with south-asian lakh notation", () => {
    const { result } = renderHook(() => useCurrency(baseSettings));
    expect(result.current.formatCompact(1260000)).toBe("NPR 12.6L");
    expect(result.current.formatCompact(251800)).toBe("NPR 2.5L");
  });
});

describe("formatWhole", () => {
  it("drops decimals for whole amounts and keeps lakh grouping", () => {
    const { result } = renderHook(() => useCurrency(baseSettings));
    expect(result.current.formatWhole(150000)).toBe("NPR 1,50,000");
  });

  it("keeps paisa when there are any", () => {
    const { result } = renderHook(() => useCurrency(baseSettings));
    expect(result.current.formatWhole(1500.5)).toBe("NPR 1,500.50");
  });

  it("follows the tenant currency, not a fixed one", () => {
    const { result } = renderHook(() => useCurrency({ ...baseSettings, currency: "USD", numberFormat: "international" }));
    expect(result.current.formatWhole(150000)).not.toContain("NPR");
  });
});

describe("hasFraction", () => {
  it("is false for whole amounts and float noise, true for paisa", () => {
    expect(hasFraction(1500)).toBe(false);
    expect(hasFraction(0.1 + 0.2 - 0.3 + 12)).toBe(false);
    expect(hasFraction(1500.05)).toBe(true);
    expect(hasFraction(-20.5)).toBe(true);
  });
});

describe("short and compact money in Nepali (L-03)", () => {
  it("keeps English short and compact forms in English", () => {
    const { result } = renderHook(() => useCurrency(baseSettings, { platformLanguage: "en" }));
    expect(result.current.formatShort(570000)).toBe("NPR 5.7 lakh");
    expect(result.current.formatShort(26000000)).toBe("NPR 2.6 crore");
    expect(result.current.formatCompact(570000)).toBe("NPR 5.7L");
  });

  it("uses Devanagari digits and Nepali lakh and crore words", () => {
    const { result } = renderHook(() => useCurrency(baseSettings, { platformLanguage: "ne" }));
    expect(result.current.formatShort(570000)).toBe("रू ५.७ लाख");
    expect(result.current.formatShort(26000000)).toBe("रू २.६ करोड");
    expect(result.current.formatShort(1500)).toBe("रू १,५००");
    expect(result.current.formatCompact(570000)).toBe("रू ५.७ लाख");
    expect(result.current.formatCompact(26000000)).toBe("रू २.६ करोड");
    expect(result.current.formatShort(-570000)).toBe("-रू ५.७ लाख");
  });

  it("converts only the unit at the end and every digit", () => {
    expect(toNepaliShortMoney("रू 12.6L")).toBe("रू १२.६ लाख");
    expect(toNepaliShortMoney("$570.0K")).toBe("$५७०.०K");
  });
});

describe("money while the school currency is not known", () => {
  const money = (settings: ResolvedSettings) => renderHook(() => useCurrency(settings, { bareWhenUnknown: true })).result.current;

  it("is a figure alone, never a guessed symbol", () => {
    expect(money(SYSTEM_DEFAULTS).format(5100)).toBe("5,100.00");
    expect(money(SYSTEM_DEFAULTS).formatWhole(5100)).toBe("5,100");
  });

  it("names the currency once the school has said it", () => {
    expect(money({ ...SYSTEM_DEFAULTS, currency: "NPR", currencyConfigured: true }).formatWhole(5100)).toBe("NPR 5,100");
  });
});
