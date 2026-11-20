/** The billing calendar's slots for the page: each month, term and the year, marked billed, now or to come for who is picked. */
import { useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { billedFor, invoiceLabel, monthKey, monthName, monthState, termMonths, termState, type CalendarKind, type CalendarMonth, type ResolvedWho, type TermBand } from '../../../lib/finance'
import type { Invoice } from '@edforge/types'
import { gradeOf } from './useBillPage'

/** Ashadh and Ashwin both start "Ash": the usual short forms keep them apart. */
const BS_SHORT = ['Bai', 'Jes', 'Asar', 'Shr', 'Bha', 'Asw', 'Kar', 'Man', 'Pou', 'Mag', 'Fal', 'Cha']

export function useCalendarSlots(
  p: { calendar: CalendarKind; today: string; todayMonth: CalendarMonth; yearLabel: string; terms: readonly TermBand[]; months: readonly CalendarMonth[]; invoices: readonly Invoice[]; who: { resolved: ResolvedWho } },
  lang: 'en' | 'ne',
) {
  const { t } = useTranslation('payments')
  const { calendar, today, todayMonth, yearLabel, terms, months, invoices, who } = p
  return useMemo(() => {
    const r = who.resolved
    const scope = r.studentIds.length > 0 ? { studentIds: r.studentIds } : { studentIds: [], grades: r.target?.kind === 'grades' ? r.byGrade : undefined }
    const rows = invoices.map((i) => ({ studentId: i.studentId, status: i.status, billingPeriod: i.billingPeriod, gradeLevel: gradeOf(i) }))
    const billed = (label: string) => billedFor(label, scope, rows)
    const yearName = yearLabel
    const short = (m: CalendarMonth) => (calendar === 'bs' && lang === 'en' ? BS_SHORT[m.month - 1] : undefined) ?? monthName(m, calendar, lang).slice(0, 3)
    const monthSlots = months.map((m) => ({ key: monthKey(m), name: monthName(m, calendar, lang), short: short(m), state: monthState(m, todayMonth, billed(invoiceLabel({ kind: 'month', month: m }, calendar))) }))
    const left = months.filter((m) => monthKey(m) >= monthKey(todayMonth)).length
    const termSlots = terms.map((term) => {
      const keys = termMonths(term, months, calendar)
      const first = months.find((m) => monthKey(m) === keys[0])
      const last = months.find((m) => monthKey(m) === keys[keys.length - 1])
      return {
        key: term.id,
        name: term.name,
        short: term.name,
        span: keys.length,
        range: first && last ? `${short(first)}–${short(last)}` : '',
        state: termState(term, today, billed(invoiceLabel({ kind: 'term', termName: term.name, year: yearName }, calendar))),
      }
    })
    const yearBilled = billed(invoiceLabel({ kind: 'year', year: yearName }, calendar))
    return { year: { name: yearName, state: yearBilled ? 'billed' as const : 'open' as const, note: t('bill.period.yearNote', { count: left }) }, terms: termSlots, months: monthSlots }
  }, [calendar, today, todayMonth, yearLabel, terms, months, invoices, who.resolved, lang, t])
}
