/**
 * The record's Attendance: the term's figures, one month as a calendar (a
 * danger dot only for an absence, "late" in words) and the term's absences
 * with the reason the class teacher was given.
 */
import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { IconButton, ListRow, Skeleton, cn } from '@edforge/ui'
import { addIsoDays, localDigits, useSchoolDate, weekdayName } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../lib/i18n'
import { dayKind, monthLabel } from '../../../lib/school/student-term'
import { Dot, Facts, RecordCard, RecordGroup } from './RecordParts'
import type { StudentTerm } from './useStudentTerm'

export function AttendancePane({ term }: { term: StudentTerm }) {
  const { t, formatNumber, i18n } = useAcademicsI18n()
  const { calendar, today, format } = useSchoolDate()
  const k = (key: string, o?: Record<string, unknown>) => t(`studentRecord.${key}`, o)
  const lang = i18n.language
  const current = Math.max(0, term.months.findIndex((m) => m.start <= term.upTo && term.upTo <= m.end))
  const [picked, setPicked] = useState<number | null>(null)
  const index = Math.min(picked ?? current, Math.max(0, term.months.length - 1))
  const month = term.months[index]

  if (!term.canView) return <p className="m-0 text-sm text-text-secondary">{k('attendance.noView')}</p>
  if (term.loading) return <Skeleton className="h-80 w-full" />

  const ctx = { from: term.from, to: term.to, today, days: term.days, ledger: term.ledger }
  const first = month ? new Date(`${month.start}T00:00:00Z`).getUTCDay() : 0
  const cells = month ? Array.from({ length: month.days }, (_, i) => addIsoDays(month.start, i)) : []

  return (
    <>
      {term.counts.rate != null && (
        <Facts className="mb-4">
          <b>{k('term.figure', { pct: formatNumber(term.counts.rate) })}</b> {k('facts.present')}
          <Dot />
          <b>{formatNumber(term.counts.absent)}</b> {k('attendance.absentDays', { count: term.counts.absent })}
          <Dot />
          <b>{formatNumber(term.counts.late)}</b> {k('attendance.late')}
        </Facts>
      )}
      <div className="flex flex-col items-stretch gap-6 md:flex-row md:items-start">
        {month && (
          <RecordCard className="p-4 md:w-88 md:flex-none">
            <div className="mb-3 flex items-center gap-2">
              <h2 className="m-0 flex-1 text-base font-semibold leading-6 text-text-primary">
                {monthLabel(month, calendar, lang)} {localDigits(month.year, lang)}
              </h2>
              <IconButton label={k('attendance.prev')} variant="ghost" disabled={index === 0} onClick={() => setPicked(index - 1)} icon={ChevronLeft} />
              <IconButton label={k('attendance.next')} variant="ghost" disabled={index >= term.months.length - 1} onClick={() => setPicked(index + 1)} icon={ChevronRight} />
            </div>
            <div aria-hidden="true" className="grid grid-cols-7 gap-1">
              {Array.from({ length: 7 }, (_, d) => (
                <span key={d} className="text-center text-xs leading-4 text-text-secondary">
                  {weekdayName(d, lang, 'short')}
                </span>
              ))}
            </div>
            <ol aria-label={`${monthLabel(month, calendar, lang)} ${localDigits(month.year, lang)}`} className="m-0 mt-1 grid list-none grid-cols-7 gap-1 p-0">
              {cells.map((date, i) => {
                const kind = dayKind(date, ctx)
                const absent = kind === 'absent'
                const late = kind === 'late'
                const off = kind === 'off' || kind === 'holiday'
                return (
                  <li
                    key={date}
                    data-day={kind}
                    style={i === 0 ? { gridColumnStart: first + 1 } : undefined}
                    className={cn('flex h-11 flex-col items-center justify-center gap-0.5 rounded-[10px] text-[0.8125rem] tabular-nums', off && 'text-text-tertiary', absent && 'bg-background-tertiary', date === today && 'font-semibold')}
                  >
                    <span className="sr-only">{`${format(date, 'monthDay')}${absent ? `, ${k('term.key.absent')}` : late ? `, ${k('term.key.late')}` : ''}`}</span>
                    <span aria-hidden="true">{localDigits(i + 1, lang)}</span>
                    {absent && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-state-danger-mark" />}
                    {late && (
                      <span aria-hidden="true" className="text-xs leading-3 text-state-warning-fg">
                        {k('attendance.lateMark')}
                      </span>
                    )}
                  </li>
                )
              })}
            </ol>
            <p className="m-0 mt-2.5 text-xs leading-4 text-text-secondary">{k(term.ledger ? 'attendance.noteOff' : 'attendance.note')}</p>
          </RecordCard>
        )}
        <div className="min-w-0 flex-1">
          <RecordGroup title={k('attendance.absences')}>
            {term.absences.length ? (
              term.absences.map((a) => <ListRow key={a.date} title={a.note ?? k('attendance.noReason')} subtitle={format(a.date, 'monthDay')} />)
            ) : (
              <ListRow title={k('attendance.none')} />
            )}
          </RecordGroup>
        </div>
      </div>
    </>
  )
}
