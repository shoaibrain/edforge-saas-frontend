/** Words and BS date parts the calendar pages share (#717 CA-02, CA-05). */
import { useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { adMonthShort, bsMonthName, bsOf, localDigits, useDualDates, weekdayName } from '@edforge/date-utils'
import type { NonInstructionalReason, SourceWords } from '../../lib/calendar/source'

export const weekdayOf = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).getUTCDay()

export function usePageText() {
  const { t, i18n } = useTranslation('calendar')
  const lang = i18n.language
  const dual = useDualDates()
  return useMemo(() => {
    const ne = /^ne(\b|[-_])/i.test(lang ?? '')
    const n = (value: string | number) => localDigits(value, lang)
    const words: SourceWords = {
      closed: (reason: NonInstructionalReason) => t(`closed.${reason}`, { defaultValue: 'Closed' }),
      examWeek: (term: string) => t('terms.examWeek', { term }),
      marksDue: (term: string) => t('terms.marksDue', { term }),
      reportCards: (term: string) => t('terms.reportCards', { term }),
      onLeave: (count: number, names: readonly string[]) =>
        names.length > 0 ? t('leave.named', { names: names.join(', ') }) : t('leave.count', { count, n: localDigits(count, lang) }),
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
    /** "Dec 1", or "Dec 1, 2026"; empty when the school shows Bikram Sambat alone. */
    const adDay = (iso: string, withYear = false) => {
      if (!dual) return ''
      const text = `${adMonthShort(Number(iso.slice(5, 7)), lang)} ${n(Number(iso.slice(8, 10)))}`
      return withYear ? `${text}, ${n(iso.slice(0, 4))}` : text
    }
    /** "Nov 29 – Dec 5, 2026", with both years when the span crosses the AD new year. */
    const adSpan = (start: string, end: string) =>
      !dual ? '' : t('adRange', { from: adDay(start, start.slice(0, 4) !== end.slice(0, 4)), to: adDay(end, true) })
    /** "14 – 20 Mangsir 2083", "28 Mangsir – 4 Poush 2083", "28 Chaitra 2083 – 3 Baishakh 2084". */
    const weekTitle = (start: string, end: string) => {
      const a = bsOf(start)
      const b = bsOf(end)
      if (!a || !b) return ''
      if (a.year !== b.year) return t('weekTitle.twoYears', { from: bsDay(start), to: bsDay(end) })
      if (a.month !== b.month) return t('weekTitle.twoMonths', { from: bsDay(start, false), to: bsDay(end, false), year: n(b.year) })
      return t('weekTitle.sameMonth', { from: n(a.day), to: n(b.day), month: bsMonthName(a.month, lang), year: n(a.year) })
    }
    return {
      t,
      lang,
      adDay,
      adSpan,
      weekTitle,
      ne,
      n,
      words,
      bsDay,
      bsSpan,
      monthYear: (year: number, month: number) => `${bsMonthName(month, lang)} ${n(year)}`,
      /** "Term 2 and Term 3". */
      list: (items: readonly string[]) => new Intl.ListFormat(ne ? 'ne' : 'en', { type: 'conjunction' }).format(items),
      weekday: (iso: string, form: 'long' | 'short' = 'short') => weekdayName(weekdayOf(iso), lang, form),
    }
  }, [t, lang, dual])
}

export type PageText = ReturnType<typeof usePageText>
