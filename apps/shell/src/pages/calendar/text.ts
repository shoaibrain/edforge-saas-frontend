/** Words and BS date parts the calendar pages share (#717 CA-02, CA-05). */
import { useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { adMonthShort, bsMonthName, bsOf, localDigits, weekdayName } from '@edforge/date-utils'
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
    /** "Dec 1", or "Dec 1, 2026". */
    const adDay = (iso: string, withYear = false) => {
      const text = `${adMonthShort(Number(iso.slice(5, 7)), lang)} ${n(Number(iso.slice(8, 10)))}`
      return withYear ? `${text}, ${n(iso.slice(0, 4))}` : text
    }
    /** "Nov 29 – Dec 5, 2026", with both years when the span crosses the AD new year. */
    const adSpan = (start: string, end: string) =>
      t('adRange', { from: adDay(start, start.slice(0, 4) !== end.slice(0, 4)), to: adDay(end, true) })
    /** "14 – 20 Mangsir 2083", "28 Mangsir – 4 Poush 2083", "28 Chaitra 2083 – 3 Baishakh 2084". */
    const weekTitle = (start: string, end: string) => {
      const a = bsOf(start)
      const b = bsOf(end)
      if (!a || !b) return ''
      if (a.year !== b.year) return t('weekTitle.twoYears', { from: bsDay(start), to: bsDay(end) })
      if (a.month !== b.month) return t('weekTitle.twoMonths', { from: bsDay(start, false), to: bsDay(end, false), year: n(b.year) })
      return t('weekTitle.sameMonth', { from: n(a.day), to: n(b.day), month: bsMonthName(a.month, lang), year: n(a.year) })
    }
    /** "27 Mangsir to 4 Poush 2083" ("20 to 26 Mangsir 2083" inside one month), with each year when the week crosses the BS new year. */
    const weekRange = (start: string, end: string) => {
      const a = bsOf(start)
      const b = bsOf(end)
      if (!a || !b) return ''
      if (a.year !== b.year) return t('week.rangeYears', { from: bsDay(start), to: bsDay(end) })
      if (a.month === b.month) return t('week.rangeSameMonth', { from: n(a.day), to: n(b.day), month: bsMonthName(a.month, lang), year: n(b.year) })
      return t('week.range', { from: bsDay(start, false), to: bsDay(end, false), year: n(b.year) })
    }
    const adMonthLong = (iso: string) =>
      new Intl.DateTimeFormat(ne ? 'ne-NP-u-nu-deva' : 'en', { month: 'long', timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`))
    /** "13 to 19 December 2026", "29 November to 5 December 2026". */
    const adWeek = (start: string, end: string) => {
      const day = (iso: string) => n(Number(iso.slice(8, 10)))
      if (start.slice(0, 4) !== end.slice(0, 4)) {
        return t('week.adRangeYears', { from: day(start), fromMonth: adMonthLong(start), fromYear: n(start.slice(0, 4)), to: day(end), toMonth: adMonthLong(end), toYear: n(end.slice(0, 4)) })
      }
      if (start.slice(5, 7) !== end.slice(5, 7)) {
        return t('week.adRangeMonths', { from: day(start), fromMonth: adMonthLong(start), to: day(end), toMonth: adMonthLong(end), year: n(end.slice(0, 4)) })
      }
      return t('week.adRange', { from: day(start), to: day(end), month: adMonthLong(end), year: n(end.slice(0, 4)) })
    }
    /** "16 December 2026". */
    const adDate = (iso: string) => `${n(Number(iso.slice(8, 10)))} ${adMonthLong(iso)} ${n(iso.slice(0, 4))}`
    return {
      t,
      lang,
      adDate,
      weekRange,
      adWeek,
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
  }, [t, lang])
}

export type PageText = ReturnType<typeof usePageText>
