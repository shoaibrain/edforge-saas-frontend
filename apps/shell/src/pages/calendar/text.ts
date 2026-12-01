/** Words and BS date parts the calendar pages share (#717 CA-02, CA-05). */
import { useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { bsMonthName, bsOf, localDigits, weekdayName } from '@edforge/date-utils'
import type { NonInstructionalReason, SourceWords } from '../../lib/calendar/source'

export const weekdayOf = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).getUTCDay()

export function usePageText() {
  const { t, i18n } = useTranslation('calendar')
  const lang = i18n.language
  return useMemo(() => {
    const ne = /^ne(\b|[-_])/i.test(lang ?? '')
    const n = (value: string | number) => localDigits(value, lang)
    const words: SourceWords = {
      closed: (reason: NonInstructionalReason) => t(`closed.${reason}`, { defaultValue: 'Closed' }),
      marksDue: (term: string) => t('terms.marksDue', { term }),
      reportCards: (term: string) => t('terms.reportCards', { term }),
    }
    /** "16 Mangsir 2083", or without the year. */
    const bsDay = (iso: string, withYear = true) => {
      const bs = bsOf(iso)
      if (!bs) return iso
      const text = `${n(bs.day)} ${bsMonthName(bs.month, lang)}`
      return withYear ? `${text} ${n(bs.year)}` : text
    }
    const bsSpan = (start: string, end?: string) => {
      if (!end || end === start) return bsDay(start)
      const a = bsOf(start)
      const b = bsOf(end)
      if (a && b && a.year === b.year && a.month === b.month) {
        return t('span.sameMonth', { from: n(a.day), to: n(b.day), month: bsMonthName(a.month, lang) })
      }
      return t('span.twoMonths', { from: bsDay(start, false), to: bsDay(end, false) })
    }
    return {
      t,
      lang,
      ne,
      n,
      words,
      bsDay,
      bsSpan,
      monthYear: (year: number, month: number) => `${bsMonthName(month, lang)} ${n(year)}`,
      weekday: (iso: string, form: 'long' | 'short' = 'short') => weekdayName(weekdayOf(iso), lang, form),
    }
  }, [t, lang])
}

export type PageText = ReturnType<typeof usePageText>
