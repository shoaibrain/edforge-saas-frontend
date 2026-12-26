/**
 * Words, digits and date parts the calendar views share (#717 CAL-0).
 */
import { useTranslation } from 'react-i18next'
import type { BreakRow } from '@edforge/date-utils'
import { useSchoolMonths } from './kit'
import { adMonthShort, localDigits, periodClock, periodClockLabel, weekdayName } from '@edforge/date-utils'

export function useCalendarText() {
  const { t, i18n } = useTranslation('common')
  const lang = i18n.language
  const months = useSchoolMonths()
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
    month: (month: number) => months.monthName(month, lang),
    /** "Nov 16" / "नोभे १६" for an ISO AD day; empty for a Gregorian school, whose own day number already says it. */
    ad: (iso: string) => (months.system === 'gregorian' ? '' : `${adMonthShort(Number(iso.slice(5, 7)), lang)} ${n(Number(iso.slice(8, 10)))}`),
    clock: (time: string) => n(periodClock(time)),
    clockLabel: (time: string) => n(periodClockLabel(time, lang)),
    minLeft: (count: number) => tc('minLeft', '{{n}} min left', { count, n: n(count) }),
    minutes: (count: number) => tc('minutes', '{{n}} min', { count, n: n(count) }),
  }
}

export type CalendarText = ReturnType<typeof useCalendarText>

/** UTC weekday of an ISO day, the same in every viewer's zone. */
export const weekdayOf = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).getUTCDay()

/**
 * A break's name as the school saved it ("Tiffin"). Only an unnamed break or
 * the stock "Recess"/"Lunch" reads as its type, in the UI language (टिफिन, खाजा).
 */
export function breakName(row: BreakRow, text: CalendarText): string {
  if (row.periodType !== 'recess' && row.periodType !== 'lunch') return row.name
  const label = row.periodType === 'recess' ? text.t('recess', 'Recess') : text.t('lunch', 'Lunch')
  const saved = row.name?.trim() ?? ''
  return !saved || saved.toLowerCase() === row.periodType || saved === label ? label : saved
}
