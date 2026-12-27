/** Words and dates the calendar pages share (#717 CA-02, CA-05), counted the way the school counts them. */
import { useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { adMonthShort, localDigits, schoolMonths, useDualDates, useSchoolSettings, weekdayName } from '@edforge/date-utils'
import type { NonInstructionalReason, SourceWords } from '../../lib/calendar/source'

export const weekdayOf = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).getUTCDay()

export function usePageText() {
  const { t, i18n } = useTranslation('calendar')
  const lang = i18n.language
  const system = useSchoolSettings()?.calendarSystem ?? 'gregorian'
  const bothDates = useDualDates()
  return useMemo(() => {
    const ne = /^ne(\b|[-_])/i.test(lang ?? '')
    const n = (value: string | number) => localDigits(value, lang)
    const months = schoolMonths(system)
    // As the grids read it: only a school that says Gregorian is one.
    const nepali = months.system === 'bikram_sambat'
    // A second, Gregorian date is written only beside a Bikram Sambat one.
    const dual = nepali && bothDates
    const words: SourceWords = {
      closed: (reason: NonInstructionalReason) => t(`closed.${reason}`, { defaultValue: 'Closed' }),
      examWeek: (term: string) => t('terms.examWeek', { term }),
      marksDue: (term: string) => t('terms.marksDue', { term }),
      reportCards: (term: string) => t('terms.reportCards', { term }),
      onLeave: (count: number, names: readonly string[]) =>
        names.length > 0 ? t('leave.named', { names: names.join(', ') }) : t('leave.count', { count, n: localDigits(count, lang) }),
    }
    /** "16 Mangsir 2083" or "December 1, 2026", or without the year. */
    const day = (iso: string, withYear = true) => {
      const date = months.of(iso)
      if (!date) return iso
      const month = months.monthName(date.month, lang)
      if (!nepali) return withYear ? `${month} ${n(date.day)}, ${n(date.year)}` : `${month} ${n(date.day)}`
      const text = `${n(date.day)} ${month}`
      return withYear ? `${text} ${n(date.year)}` : text
    }
    const span = (start: string, end?: string) => {
      if (!end || end === start) return day(start)
      const a = months.of(start)
      const b = months.of(end)
      if (a && b && a.year === b.year && a.month === b.month) {
        const month = months.monthName(a.month, lang)
        return nepali ? t('span.sameMonth', { from: n(a.day), to: n(b.day), month }) : `${month} ${n(a.day)} – ${n(b.day)}`
      }
      return t('span.twoMonths', { from: day(start, false), to: day(end, false) })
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
    /** "14 – 20 Mangsir 2083", "December 6 – 12, 2026", or across months and years. */
    const weekTitle = (start: string, end: string) => {
      const a = months.of(start)
      const b = months.of(end)
      if (!a || !b) return ''
      if (a.year !== b.year) return t('weekTitle.twoYears', { from: day(start), to: day(end) })
      if (a.month !== b.month) {
        return nepali
          ? t('weekTitle.twoMonths', { from: day(start, false), to: day(end, false), year: n(b.year) })
          : `${day(start, false)} – ${day(end, false)}, ${n(b.year)}`
      }
      const month = months.monthName(a.month, lang)
      return nepali
        ? t('weekTitle.sameMonth', { from: n(a.day), to: n(b.day), month, year: n(a.year) })
        : `${month} ${n(a.day)} – ${n(b.day)}, ${n(a.year)}`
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
      months,
      nepali,
      day,
      span,
      /** A stretch of days under a title that names no dates: the Gregorian one beside a Bikram Sambat calendar. */
      rangeLine: (start: string, end: string) => (nepali ? adSpan(start, end) : weekTitle(start, end)),
      monthYear: (year: number, month: number) => `${months.monthName(month, lang)} ${n(year)}`,
      /** "Term 2 and Term 3". */
      list: (items: readonly string[]) => new Intl.ListFormat(ne ? 'ne' : 'en', { type: 'conjunction' }).format(items),
      weekday: (iso: string, form: 'long' | 'short' = 'short') => weekdayName(weekdayOf(iso), lang, form),
    }
  }, [t, lang, system, bothDates])
}

export type PageText = ReturnType<typeof usePageText>
