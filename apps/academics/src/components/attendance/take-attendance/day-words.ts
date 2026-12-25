/** The page's dates in the school's calendar: Bikram Sambat for a school that keeps it, else as drawn. */
import { useMemo } from 'react'
import { formatSchoolDate, useSchoolSettings, weekdayName } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../lib/i18n'

export function useDayWords() {
  const { locale } = useAcademicsI18n()
  const bs = useSchoolSettings()?.calendarSystem === 'bikram_sambat'
  const ne = /^ne(\b|[-_])/i.test(locale)
  return useMemo(() => {
    const ad = (d: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...options }).format(new Date(`${d}T12:00:00Z`))
    const inBs = (d: string, style: 'medium' | 'monthDay') => formatSchoolDate(d, style, { calendar: 'bikram_sambat' })
    const weekday = (d: string, form: 'long' | 'short' = 'long') => weekdayName(new Date(`${d}T00:00:00Z`).getUTCDay(), locale, form)
    return {
      bs,
      ne,
      /** Under the title: "Wednesday, February 10, 2027". */
      head: (d: string) => formatSchoolDate(d, 'weekday', { calendar: bs ? 'bikram_sambat' : 'gregorian', secondary: true }),
      /** In a sentence: "Tuesday, February 9". */
      long: (d: string) => (bs ? `${weekday(d)}, ${inBs(d, 'monthDay')}` : ad(d, { weekday: 'long', month: 'long', day: 'numeric' })),
      /** On the date button: "Wed, Feb 10". */
      pill: (d: string) => (bs ? `${weekday(d, 'short')}, ${inBs(d, 'monthDay')}` : ad(d, { weekday: 'short', month: 'short', day: 'numeric' })),
      monthDay: (d: string) => (bs ? inBs(d, 'monthDay') : ad(d, { month: 'long', day: 'numeric' })),
      short: (d: string) => (bs ? inBs(d, 'monthDay') : ad(d, { month: 'short', day: 'numeric' })),
      full: (d: string) => (bs ? inBs(d, 'medium') : ad(d, { month: 'long', day: 'numeric', year: 'numeric' })),
    }
  }, [bs, ne, locale])
}
