import { useCallback } from 'react'
import { formatSchoolDate, localDigits, periodClock, periodClockLabel } from '@edforge/date-utils'
import { readApiError } from '@edforge/api-client'
import { useAcademicsI18n } from '../../lib/i18n'
import { toHHMM, type Day } from './meetings-model'

/** The meetings screens' words, clock and dates in the UI language. */
export function useMeetingsText() {
  const { t, i18n, formatNumber } = useAcademicsI18n()
  const lang = i18n.language
  const m = useCallback((key: string, o?: Record<string, unknown>) => t(`meetings.${key}`, o), [t])
  const n = useCallback((value: number) => localDigits(formatNumber(value), lang), [formatNumber, lang])
  /** "1:30 PM" ("दिउँसो १:३०" in Nepali). */
  const clock = useCallback((minutes: number) => periodClockLabel(toHHMM(minutes), lang), [lang])
  /** "1:30" with no day half, for times inside a column already placed on the clock. */
  const short = useCallback((minutes: number) => localDigits(periodClock(toHHMM(minutes)), lang), [lang])
  const date = useCallback((iso: string) => formatSchoolDate(iso, 'long', { language: lang }), [lang])
  const grades = useCallback(
    (day: Pick<Day, 'gradeLevels'>) => (day.gradeLevels?.length ? m('grades', { list: localDigits(day.gradeLevels.join(', '), lang) }) : m('gradesAll')),
    [m, lang],
  )
  const error = useCallback(
    (e: unknown) => {
      const code = readApiError(e).code
      if (code && ['PTM_CHANGED', 'PTM_SLOT_CHANGED'].includes(code)) return m('errors.changed')
      if (code && ['PTM_SLOT_EXISTS', 'PTM_MANAGERS_ONLY', 'PTM_SLOTS_NOT_ALLOWED', 'PTM_TOO_MANY_SLOTS'].includes(code)) return m(`errors.${code}`)
      return m('errors.generic')
    },
    [m],
  )
  return { m, n, clock, short, date, grades, error, lang }
}
