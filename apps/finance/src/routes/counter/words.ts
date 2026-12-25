/** The counter's words for money, dates and methods, so every view says them one way. */
import { useTranslation } from '@edforge/i18n'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../layouts/FinanceLayout'
import { calendarKind, dayLabel, manualMethodLabel, type ManualMethod } from '../../lib/finance'

export function useCounterWords() {
  const { t, i18n } = useTranslation('payments')
  const settings = useFinanceSettings()
  const lang = i18n.language === 'ne' ? ('ne' as const) : ('en' as const)
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  return {
    k: (key: string, options?: Record<string, unknown>) => t(`counterPage.${key}`, options),
    money: (n: number) => formatWhole(n),
    /** "Feb 26": the year is the screen's own, so it is left out. */
    day: (iso: string) => dayLabel(iso, calendarKind(settings.calendarSystem), lang).replace(/,? \d{4}$/, ''),
    method: (m: ManualMethod) => manualMethodLabel(t, m),
    currency: settings.currency,
  }
}
