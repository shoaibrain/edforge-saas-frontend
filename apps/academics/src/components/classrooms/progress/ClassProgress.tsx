/**
 * A classroom's Progress view: what this term's attendance already says. Read
 * only; marks and the register stay a step behind it. The figures are this
 * classroom's own attendance, read a stretch of days at a time.
 */

import { useNavigate } from '@tanstack/react-router'
import { useQueries } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { formatSchoolDate, formatSchoolTime, schoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button, ErrorState, Skeleton, cn } from '@edforge/ui'
import { SECTION_ATTENDANCE_RANGE_MAX_DAYS, type SectionResponseDto } from '@aibrains/shared-types'
import { useCurrentAcademicYear, useGradingPeriods } from '../../../hooks'
import { useAttendancePolicy } from '../../../hooks/useAttendance'
import { sectionAttendanceKeys } from '../../../hooks/useSectionAttendance'
import { useSectionRoster } from '../../../hooks/useSections'
import { getSectionAttendanceRange } from '../../../services/academics.service'
import { classProgress, ranges, weekdayOf } from '../../../lib/class-progress'
import { pickTerm, periodId, sortPeriods, type ProgressPeriod } from '../../../lib/progress'
import { dayWords, weekday } from '../stream/dayWords'
import { useClassGroup } from '../stream/useClassGroup'
import { DEFAULT_THRESHOLDS } from '../../../lib/people-insights'

const card = 'rounded-[12px] bg-[rgb(var(--background-secondary))] px-4 py-3.5'
const heading = 'm-0 font-display text-lg leading-6.5 font-semibold text-[rgb(var(--text-primary))]'
const said = 'text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]'

const mark = (status: string) =>
  status === 'absent' || status === 'excused' ? 'bg-[rgb(var(--state-danger-fg))]' : status === 'late' ? 'bg-[rgb(var(--state-warning-fg))]' : 'bg-[rgb(var(--text-secondary))] opacity-55'

export function ClassProgress({ section, schoolId, onTools }: { section: SectionResponseDto; schoolId: string; /** Opens marks and the register. */ onTools: () => void }) {
  const { t, i18n } = useTranslation('portal')
  const navigate = useNavigate()
  const today = schoolToday(getSchoolContext().resolvedSettings?.timezone)
  const group = useClassGroup(section)
  const name = group.shortName ?? group.name
  const year = useCurrentAcademicYear(schoolId)
  const yearId = year.data?.yearId ?? ''
  const periods = useGradingPeriods(schoolId, yearId, !!yearId)
  const sorted = sortPeriods((periods.data ?? []) as ProgressPeriod[])
  const termId = periods.isFetched ? pickTerm(sorted, today) : null
  const term = sorted.find((p) => periodId(p) === termId)
  const from = (term?.startDate ?? (periods.isFetched ? year.data?.startDate : undefined))?.slice(0, 10)
  const policy = useAttendancePolicy(schoolId)
  const linePct = policy.data?.countingPolicy?.atRiskThresholdPct ?? DEFAULT_THRESHOLDS.atRiskPct
  const roster = useSectionRoster({ sectionId: section.sectionId, schoolId, enabled: !!schoolId })
  const reads = useQueries({
    queries: (from ? ranges(from, today, SECTION_ATTENDANCE_RANGE_MAX_DAYS) : []).map((r) => ({
      queryKey: [...sectionAttendanceKeys.all, 'range', schoolId, section.sectionId, r.from, r.to],
      queryFn: () => getSectionAttendanceRange(section.sectionId, schoolId, r.from, r.to),
      staleTime: 60_000,
    })),
  })
  const failed = year.isError || periods.isError || policy.isError || roster.isError || reads.some((q) => q.isError)
  const pending = !failed && (!from || roster.isLoading || reads.some((q) => q.isLoading))
  const { byDay, pct, weekdays, look } = classProgress(reads.flatMap((q) => q.data?.dates ?? []), linePct)

  if (failed) {
    return (
      <ErrorState
        onRetry={() => {
          void year.refetch()
          void periods.refetch()
          void policy.refetch()
          void roster.refetch()
          reads.forEach((q) => void q.refetch())
        }}
      />
    )
  }
  if (pending) return <Skeleton className="h-60 w-full rounded-[12px]" />

  const students = roster.data?.students ?? []
  const rows = look.flatMap((s) => {
    const student = students.find((x) => x.studentId === s.studentId)
    return student ? [{ ...s, name: student.studentName ?? '' }] : []
  })
  const best = [...weekdays].sort((a, b) => b.pct - a.pct)[0]
  const worst = [...weekdays].sort((a, b) => a.pct - b.pct)[0]
  const gap = best && worst ? best.pct - worst.pct : 0
  const lowest = [...byDay].sort((a, b) => a.pct - b.pct)[0]
  const months = [...new Set(byDay.map((d) => d.date.slice(0, 7)))]
  const asOf = t('classroom.progress.asOf', { time: formatSchoolTime(new Date(), { language: i18n.language }) })

  return (
    <div className="flex max-w-190 flex-col gap-6">
      <div>
        <h2 className="m-0 font-display text-2xl leading-8 font-semibold text-[rgb(var(--text-primary))]">
          {pct === null ? t('classroom.progress.empty', { name }) : [t('classroom.progress.lead', { name, pct }), gap >= 3 && t('classroom.progress.slips', { day: weekday(worst.date, i18n.language) })].filter(Boolean).join(' ')}
        </h2>
        <p className={cn('mt-1 mb-0', said)}>{[asOf, pct === null ? t('classroom.progress.nothing') : t('classroom.progress.days', { count: byDay.length })].join(' · ')}</p>
      </div>

      <section aria-labelledby="class-look" className="flex flex-col gap-2">
        <h3 id="class-look" className={cn(heading, 'mx-1')}>{t('classroom.progress.look')}</h3>
        {rows.length === 0 ? (
          <p className={cn('mx-1 my-0', said)}>{t(pct === null ? 'classroom.progress.lookLater' : 'classroom.progress.lookNone')}</p>
        ) : (
          <>
            <ul className="m-0 list-none divide-y-[0.5px] divide-[rgb(var(--separator))] overflow-hidden rounded-[12px] bg-[rgb(var(--background-secondary))] p-0">
              {rows.map((s) => (
                <li key={s.studentId} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <Avatar name={s.name} decorative />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="text-phone-subhead leading-5 font-semibold text-[rgb(var(--text-primary))]">{s.name}</span>
                    <span className={said}>
                      {[
                        s.low && t('classroom.progress.away', { count: s.away }) + (s.mostly ? t('classroom.progress.mostly', { count: s.mostly.count, day: weekday(s.mostly.date, i18n.language) }) : ''),
                        s.late >= 3 && t('classroom.progress.late', { count: s.late }),
                      ].filter(Boolean).join(' ')}
                    </span>
                    <span className="flex gap-0.5" aria-hidden="true">
                      {s.last.map((status, i) => <i key={i} className={cn('h-3 w-1.5 rounded-[2px]', mark(status))} />)}
                    </span>
                  </span>
                  <Button variant="ghost" size="sm" aria-label={t('classroom.progress.openRecordOf', { name: s.name })} onClick={() => void navigate({ search: { tab: 'progress', student: s.studentId } as never })}>
                    {t('classroom.progress.openRecord')}
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
            <p className={cn('mx-1 my-0', said)}>{t('classroom.progress.of', { count: rows.length, total: students.length })}</p>
          </>
        )}
      </section>

      <section aria-labelledby="class-days" className={card}>
        <h3 id="class-days" className={heading}>{t('classroom.progress.present')}</h3>
        <p className={cn('mt-0.5 mb-3.5', said)}>{t(pct === null ? 'classroom.progress.presentLater' : 'classroom.progress.presentHow')}</p>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {months.map((month) => {
            const inMonth = byDay.filter((d) => d.date.startsWith(month))
            return (
              <li key={month} className="flex items-end gap-3">
                <span className={cn('w-20 shrink-0 font-semibold', said)}>{formatSchoolDate(inMonth[0].date, 'long').match(/[\p{L}\p{M}]+/u)?.[0]}</span>
                <span className="flex h-10 min-w-0 flex-1 items-end gap-0.5">
                  {inMonth.map((d) => (
                    <span
                      key={d.date}
                      role="img"
                      aria-label={t('classroom.progress.dayIs', { date: dayWords(d.date, i18n.language), pct: d.pct })}
                      className={cn('w-full max-w-2.5 rounded-[2px]', d.pct < linePct ? 'bg-[rgb(var(--state-warning-fg))]' : 'bg-[rgb(var(--text-secondary))] opacity-55')}
                      style={{ height: `${Math.max(12, (d.pct - 80) * 5)}%` }}
                    />
                  ))}
                </span>
              </li>
            )
          })}
        </ul>
        {weekdays.length > 1 && (
          <div className="mt-5 flex flex-wrap items-end gap-6">
            <ul className="m-0 flex list-none gap-3 p-0">
              {[...weekdays].sort((a, b) => weekdayOf(a.date) - weekdayOf(b.date)).map((w) => (
                <li key={w.weekday} className="flex w-11 flex-col items-center gap-1">
                  <span className="flex h-16 w-5 items-end" aria-hidden="true">
                    <i className={cn('w-full rounded-[3px]', gap >= 3 && w === worst ? 'bg-[rgb(var(--state-warning-fg))]' : 'bg-[rgb(var(--text-secondary))] opacity-55')} style={{ height: `${Math.max(12, (w.pct - 80) * 5)}%` }} />
                  </span>
                  <b className="text-phone-footnote text-[rgb(var(--text-primary))]">{w.pct}%</b>
                  <small className={said}>{weekday(w.date, i18n.language).slice(0, 3)}</small>
                </li>
              ))}
            </ul>
            {gap >= 3 && (
              <p className={cn('m-0 max-w-72 flex-1', said)}>
                {t('classroom.progress.gap', { low: weekday(worst.date, i18n.language), high: weekday(best.date, i18n.language), count: gap, date: dayWords(lowest.date, i18n.language) })}
              </p>
            )}
          </div>
        )}
      </section>

      <Button variant="ghost" className="self-start" onClick={onTools}>
        {t('classroom.progress.tools')}
        <ChevronRight className="size-4" aria-hidden="true" />
      </Button>
    </div>
  )
}
