import { useCallback } from 'react'
import { bsMonthName, bsOf, localDigits, useSchoolDate, weekdayName } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../lib/i18n'

const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay()

/** The school calendar's words for a day: its month, its date number and its weekday. */
export function useDayWords() {
  const { calendar } = useSchoolDate()
  const { t, i18n } = useAcademicsI18n()
  const lang = i18n.language
  const bs = calendar === 'bikram_sambat'
  const month = useCallback(
    (day: string) => {
      const b = bs ? bsOf(day) : null
      if (b) return bsMonthName(b.month, lang)
      return new Intl.DateTimeFormat(lang?.startsWith('ne') ? 'ne-NP' : 'en-US', { month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))
    },
    [bs, lang],
  )
  const date = useCallback((day: string) => localDigits(String((bs ? bsOf(day)?.day : null) ?? Number(day.slice(8, 10))), lang), [bs, lang])
  const weekday = useCallback((day: string, form: 'long' | 'short' = 'long') => weekdayName(weekdayOf(day), lang, form), [lang])
  const dayMonth = useCallback((day: string) => t('classrooms.stream.dayMonth', { day: date(day), month: month(day) }), [t, date, month])
  return { month, date, weekday, dayMonth }
}
