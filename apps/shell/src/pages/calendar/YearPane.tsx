/**
 * Year (#717 CA-04, board N3): the school calendar's twelve months from one read per layer over
 * the whole year (one ledger read). Closed days and school days come from the
 * ledger, exam days from exam windows (not the single marks-due and
 * report-card dates), term labels from the grading periods. Figures the data
 * doesn't give are left out.
 */
import { useMemo } from 'react'
import { YearView, type YearDayMarks, type YearMonthInfo } from '@edforge/ui'
import { addIsoDays, type SchoolMonths } from '@edforge/date-utils'
import type { YearData } from '../../lib/calendar/useCalendarRanges'
import { usePageText } from './text'

export interface YearPaneProps {
  year: number
  data?: YearData
  today: string
  loading: boolean
  onSelectMonth: (month: number) => void
}

const CLOSED = new Set(['holiday', 'vacation', 'break', 'non_instructional'])
const DEADLINE = /:(marks|cards)$/

function yearFigures(year: number, data: YearData | undefined, today: string, calendar: SchoolMonths) {
  const marks: Record<string, YearDayMarks> = {}
  const months: Partial<Record<number, YearMonthInfo>> = {}
  if (!data) return { marks, months, totals: null }
  const mark = (day: string, patch: YearDayMarks) => (marks[day] = { ...marks[day], ...patch })
  for (const [day, s] of Object.entries(data.days)) if (!s.instructional && s.reason && CLOSED.has(s.reason)) mark(day, { closed: true })
  for (const e of data.events) {
    if (e.role !== 'closure' && (e.role !== 'exam' || DEADLINE.test(e.id))) continue
    const end = e.end && e.end > e.start ? e.end : e.start
    for (let d = e.start; d <= end; d = addIsoDays(d, 1)) mark(d, e.role === 'closure' ? { closed: true, provisional: e.provisional } : { exam: true })
  }
  const ledger = Object.keys(data.days).length > 0
  for (let month = 1; month <= 12; month++) {
    const range = calendar.range(year, month)
    if (!range) continue
    let best: { name: string; overlap: number; current: boolean } | undefined
    for (const t of data.terms) {
      const from = t.start > range.start ? t.start : range.start
      const to = t.end < range.end ? t.end : range.end
      if (from > to) continue
      const overlap = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1
      if (!best || overlap > best.overlap) best = { name: t.name, overlap, current: t.start <= today && t.end >= today }
    }
    let schoolDays = 0
    for (let d = range.start; d <= range.end; d = addIsoDays(d, 1)) if (data.days[d]?.instructional) schoolDays++
    months[month] = { term: best?.name, currentTerm: best?.current, schoolDays: ledger ? schoolDays : undefined }
  }
  const instructional = Object.entries(data.days).filter(([, s]) => s.instructional)
  const totals = ledger
    ? {
        schoolDays: instructional.length,
        toGo: today >= data.range.start && today <= data.range.end ? instructional.filter(([d]) => d > today).length : null,
        closed: Object.keys(marks).filter((d) => marks[d].closed && d >= data.range.start && d <= data.range.end).length,
      }
    : null
  return { marks, months, totals }
}

export default function YearPane({ year, data, today, loading, onSelectMonth }: YearPaneProps) {
  const text = usePageText()
  const { marks, months, totals } = useMemo(() => yearFigures(year, data, today, text.months), [year, data, today, text.months])
  const terms = data?.terms.filter((t) => t.start <= data.range.end && t.end >= data.range.start).length ?? 0
  const n = (count: number) => ({ count, n: text.n(count) })
  const summary = totals ? (
    <p className="m-0 flex flex-wrap gap-x-6 gap-y-1 text-base font-medium text-[rgb(var(--text-primary))]">
      <span>{text.t('schoolDays', n(totals.schoolDays))}</span>
      {totals.toGo != null && <span>{text.t('year.toGo', n(totals.toGo))}</span>}
      {terms > 0 && <span>{text.t('year.terms', n(terms))}</span>}
      <span>{text.t('year.closedCount', n(totals.closed))}</span>
    </p>
  ) : loading ? (
    <p role="status" className="m-0 text-base text-[rgb(var(--text-secondary))]">
      {text.t('loading')}
    </p>
  ) : undefined
  return <YearView year={year} today={today} marks={marks} months={months} summary={summary} onSelectMonth={onSelectMonth} className="px-5 pb-6 phone:px-0" />
}
