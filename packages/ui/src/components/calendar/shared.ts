/**
 * Words, digits and date parts the calendar views share (#717 CAL-0).
 */
import { useTranslation } from 'react-i18next'
import type { BreakRow } from '@edforge/date-utils'
import { adMonthShort, bsMonthName, localDigits, periodClock, weekdayName } from '@edforge/date-utils'

export function useCalendarText() {
  const { t, i18n } = useTranslation('common')
  const lang = i18n.language
  const ne = /^ne(\b|[-_])/i.test(lang ?? '')
  const n = (value: string | number) => localDigits(value, lang)
  const tc = (key: string, defaultValue: string, values: Record<string, unknown> = {}) =>
    t(`calendar.${key}`, { defaultValue, ...values })
  return {
    t: tc,
    lang,
    ne,
    n,
    weekday: (weekday: number, form: 'long' | 'short' | 'narrow' = 'short') => weekdayName(weekday, lang, form),
    month: (month: number) => bsMonthName(month, lang),
    /** "Nov 16" / "नोभे १६" for an ISO AD day. */
    ad: (iso: string) => `${adMonthShort(Number(iso.slice(5, 7)), lang)} ${n(Number(iso.slice(8, 10)))}`,
    clock: (time: string) => n(periodClock(time)),
    minLeft: (count: number) => tc('minLeft', '{{n}} min left', { count, n: n(count) }),
    minutes: (count: number) => tc('minutes', '{{n}} min', { count, n: n(count) }),
  }
}

export type CalendarText = ReturnType<typeof useCalendarText>

/** UTC weekday of an ISO day, the same in every viewer's zone. */
export const weekdayOf = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).getUTCDay()

/** A break's name: Recess and Lunch in the UI language (टिफिन, खाजा), any other as the school typed it. */
export function breakName(row: BreakRow, text: CalendarText): string {
  if (row.periodType === 'recess') return text.t('recess', 'Recess')
  if (row.periodType === 'lunch') return text.t('lunch', 'Lunch')
  return row.name
}
