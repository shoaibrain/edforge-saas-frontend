/**
 * useCurrency — convenience hook that pre-binds resolved settings to formatCurrency.
 *
 * Reduces boilerplate: `format(150000)` instead of `formatCurrency(150000, "NPR", { ... })`.
 */

import { useMemo } from "react";
import { formatCurrency } from "@aibrains/shared-types/utils/currency";
import type { ResolvedSettings } from "@edforge/config/resolved-settings";

export interface UseCurrencyOptions {
  /**
   * Active platform UI language, not tenant regional defaultLocale.
   * Pass i18n.language from translated UI surfaces that should use Nepali
   * digits/symbols when the operator explicitly selects Nepali.
   */
  platformLanguage?: unknown;
  /** A figure with no symbol while the school's currency isn't known, never a guessed one (format and formatWhole). */
  bareWhenUnknown?: boolean;
}

export function normalizeCurrencyLocale(
  platformLanguage: unknown,
): "ne" | undefined {
  if (typeof platformLanguage !== "string") return undefined;
  const normalized = platformLanguage.trim().replace("_", "-").toLowerCase();
  return normalized === "ne" || normalized.startsWith("ne-")
    ? "ne"
    : undefined;
}

const DEVANAGARI_DIGITS = "०१२३४५६७८९";
const NE_UNITS: Record<string, string> = { lakh: "लाख", crore: "करोड", L: "लाख", Cr: "करोड" };

/**
 * The shared formatter's short and compact forms keep Latin digits and
 * English units in Nepali ("रू 5.7 lakh", "रू 2.6Cr"); Nepali reads
 * "रू ५.७ लाख", "रू २.६ करोड".
 */
export function toNepaliShortMoney(text: string): string {
  return text
    .replace(/(\d)\s?(lakh|crore|Cr|L)$/, (_, digit: string, unit: string) => `${digit} ${NE_UNITS[unit]}`)
    .replace(/\d/g, (d) => DEVANAGARI_DIGITS[Number(d)]);
}

const asIs = (text: string) => text;

/** True when the amount carries paisa or cents after rounding to two places. */
export function hasFraction(amount: number): boolean {
  return Math.round(Math.abs(amount) * 100) % 100 !== 0;
}

export function useCurrency(
  settings: ResolvedSettings,
  options: UseCurrencyOptions = {},
) {
  const currencyLocale = normalizeCurrencyLocale(options.platformLanguage);

  const showSymbol = !(options.bareWhenUnknown && settings.currencyConfigured === false);

  return useMemo(() => {
    const short = currencyLocale === "ne" ? toNepaliShortMoney : asIs;
    return {
      /** Full format: "NPR 1,50,000.00" or "रू १,५०,०००.००" */
      format: (amount: number, opts?: { decimals?: number }) =>
        formatCurrency(amount, settings.currency, {
          decimals: opts?.decimals ?? 2,
          locale: currencyLocale,
          showSymbol,
        }),

      /** Whole units unless there are paisa: "NPR 1,50,000", "NPR 1,500.50". One money format per screen. */
      formatWhole: (amount: number) =>
        formatCurrency(amount, settings.currency, {
          decimals: hasFraction(amount) ? 2 : 0,
          locale: currencyLocale,
          showSymbol,
        }),

      /** Compact format: "NPR 4.9L", "$150K", or "रू ४.९ लाख" */
      formatCompact: (amount: number) =>
        short(
          formatCurrency(amount, settings.currency, {
            compact: true,
            locale: currencyLocale,
          }),
        ),

      /** Short format: "NPR 1.5 lakh", "$150,000", or "रू १.५ लाख" */
      formatShort: (amount: number) =>
        short(
          formatCurrency(amount, settings.currency, {
            short: true,
            locale: currencyLocale,
          }),
        ),
    };
  }, [currencyLocale, settings.currency, showSymbol]);
}
