/**
 * The overview's words and dates, in the person's language and the school's
 * calendar. `english` is what the model says when no translator is handed in.
 */
import { formatSchoolDate, formatSchoolTime, localDigits, useSchoolSettings } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../lib/i18n'

export interface Words {
  t: (key: string, english: string, values?: Record<string, string | number>) => string
  weekday: (day: string) => string
  short: (day: string) => string
  long: (day: string) => string
  /** The end of a range that began on `from`: only its day when the month is already said. */
  until: (from: string, to: string) => string
  num: (value: number | string) => string
  list: (items: string[]) => string
  /** "10:15" as a clock reads it. */
  clock: (hhmm: string) => string
  isEnglish: boolean
}

export function wordsFor(t: Words['t'], language = 'en', calendar?: string): Words {
  const options = { language, ...(calendar === 'bikram_sambat' ? { calendar: 'bikram_sambat' as const } : { calendar: 'gregorian' as const }) }
  const isEnglish = !language.startsWith('ne')
  const short = (day: string) => formatSchoolDate(day, 'monthDay', options)
  return {
    t,
    isEnglish,
    short,
    long: (day) => formatSchoolDate(day, 'weekday', options),
    weekday: (day) => formatSchoolDate(day, 'weekday', options).split(',')[0]!,
    until: (from, to) => (isEnglish && calendar !== 'bikram_sambat' && from.slice(0, 7) === to.slice(0, 7) ? String(Number(to.slice(8, 10))) : short(to)),
    num: (value) => localDigits(String(value), language),
    list: (items) => new Intl.ListFormat(isEnglish ? 'en-US' : 'ne', { type: 'conjunction' }).format(items),
    clock: (hhmm) => formatSchoolTime(`2000-01-01T${hhmm.slice(0, 5)}:00Z`, { timeZone: 'UTC', language }),
  }
}

export const english: Words = wordsFor((_key, text, values) => text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(values?.[name] ?? '')))

export function useWords(): Words {
  const { t, i18n } = useAcademicsI18n()
  const calendar = useSchoolSettings()?.calendarSystem
  return wordsFor((key, text, values) => t(`overviewV2.${key}`, { defaultValue: text, ...values }), i18n.language, calendar)
}
