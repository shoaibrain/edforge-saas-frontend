/** The counter's words for money, dates and methods, so every view says them one way. */
import { useTranslation } from '@edforge/i18n'
import { hasFraction, normalizeCurrencyLocale, useCurrency } from '@edforge/types/use-currency'
import { formatCurrency } from '@aibrains/shared-types/utils/currency'
import { useFinanceSettings } from '../../layouts/FinanceLayout'
import { useSchoolTimeZone } from '../../hooks/useSchoolToday'
import { adShort, calendarKind, dayLabel, manualMethodLabel, paymentMethodLabel, type CounterChoice } from '../../lib/finance'

export function useCounterWords() {
  const { t, i18n } = useTranslation('payments')
  const settings = useFinanceSettings()
  const lang = i18n.language === 'ne' ? ('ne' as const) : ('en' as const)
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  return {
    k: (key: string, options?: Record<string, unknown>) => t(`counterPage.${key}`, options),
    money: (n: number) => formatWhole(n),
    /** The figure alone, for a column of amounts and a field that names the currency beside it. */
    figure: (n: number) =>
      formatCurrency(n, settings.currency, { decimals: hasFraction(n) ? 2 : 0, locale: normalizeCurrencyLocale(i18n.language), showSymbol: false }),
    symbol: formatWhole(0).replace(/[\d\u0966-\u096f.,\s]/g, ''),
    /** "Feb 10, 2027". */
    fullDay: (iso: string) =>
      calendarKind(settings.calendarSystem) === 'ad' && lang === 'en' ? `${adShort(iso, lang)}, ${iso.slice(0, 4)}` : dayLabel(iso, calendarKind(settings.calendarSystem), lang),
    weekday: (iso: string) => new Intl.DateTimeFormat(lang, { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 10)}T12:00:00Z`)),
    /** "Feb 26": the year is the screen's own, so it is left out. */
    day: (iso: string) =>
      calendarKind(settings.calendarSystem) === 'ad' ? adShort(iso, lang) : dayLabel(iso, 'bs', lang).replace(/,? [\d\u0966-\u096f]{4}$/, ''),
    method: (m: CounterChoice) => manualMethodLabel(t, m),
    /** A recorded payment's method, which may be one the counter doesn't take (an online gateway). */
    gateway: (g: string) => paymentMethodLabel(t, g),
    currency: settings.currency,
  }
}

/** A clock time in the school's own zone, for "what was here at". */
export function useReadTime() {
  const { i18n } = useTranslation('payments')
  const timeZone = useSchoolTimeZone()
  return (at: number) => new Intl.DateTimeFormat(i18n.language, { hour: 'numeric', minute: '2-digit', timeZone }).format(new Date(at))
}

/** "10:44 AM" for an instant the server wrote, in the school's zone. */
export function useClockTime() {
  const read = useReadTime()
  return (at: string) => read(Date.parse(at))
}
