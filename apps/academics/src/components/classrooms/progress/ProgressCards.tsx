/**
 * The two cards under the Progress ribbon: attendance (the class's 30-day
 * school-wide rate and the last ten school days for this classroom) and the
 * term's marks (average, assessments, blanks, pass and below, Finalize and
 * Unfinalize).
 */
import { CalendarCheck, GraduationCap, Lock, LockOpen } from 'lucide-react'
import { Button, cn } from '@edforge/ui'
import { longDate } from '../../../lib/school-date'
import { dayLabel, type MarksSummary, type RegisterDay } from '../../../lib/progress'

type Translate = (key: string, values?: Record<string, unknown>) => string

const CARD = 'flex flex-col gap-4 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5'

function Kv({ label, value, tone }: { label: string; value: string; tone?: 'danger' }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-[rgb(var(--border-secondary))] pt-2 text-sm first:border-t-0 first:pt-0">
      <span className="text-[rgb(var(--text-secondary))]">{label}</span>
      <b className={cn('font-semibold tabular-nums', tone === 'danger' ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-primary))]')}>{value}</b>
    </div>
  )
}

export function AttendanceCard({
  rate30,
  lowCount,
  linePct,
  days,
  loading,
  calendarMissing,
  calendar,
  locale,
  onOpenDay,
  takenElsewhere = false,
  t,
}: {
  rate30: number | null
  lowCount: number
  linePct: number
  days: RegisterDay[]
  loading: boolean
  calendarMissing: boolean
  calendar: string
  locale: string
  onOpenDay?: (date: string) => void
  /** The school takes attendance once a day and this class does not keep that register. */
  takenElsewhere?: boolean
  t: Translate
}) {
  const taken = days.filter((d) => d.taken)
  return (
    <section aria-labelledby="progress-attendance" className={CARD}>
      <div className="flex items-center gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]" aria-hidden="true"><CalendarCheck className="h-4.5 w-4.5" /></span>
        <h3 id="progress-attendance" className="text-base font-semibold text-[rgb(var(--text-primary))]">{t('classrooms.progress.attendance.title')}</h3>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-3xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{rate30 === null ? '—' : `${rate30}%`}</span>
        <span className="text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.progress.attendance.presentAtSchool')}</span>
        {lowCount > 0 && (
          <span className="text-sm font-semibold text-[rgb(var(--state-warning-fg))]">{t('classrooms.progress.attendance.under', { count: lowCount, pct: linePct })}</span>
        )}
      </div>
      {takenElsewhere ? (
        <p className="text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.progress.attendance.takenElsewhere')}</p>
      ) : (
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('classrooms.progress.attendance.tenDays')}</span>
          <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('classrooms.progress.attendance.takenOf', { taken: taken.length, total: days.length })}</span>
        </div>
        {loading ? (
          <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10" aria-busy="true">
            {Array.from({ length: 10 }).map((_, i) => <div key={i} className="h-14 animate-pulse rounded-lg bg-[rgb(var(--background-tertiary))]" />)}
          </div>
        ) : (
          <ol className="grid grid-cols-5 gap-1.5 sm:grid-cols-10" aria-label={t('classrooms.progress.attendance.tenDays')}>
            {days.map((d) => {
              const { n, w } = dayLabel(d.date, calendar, locale)
              const status = !d.taken ? t('classrooms.progress.attendance.notTaken') : `${d.rate}%`
              const cls = cn(
                'flex w-full flex-col items-center gap-0.5 rounded-lg px-1 py-2 text-xs font-semibold tabular-nums',
                !d.taken
                  ? 'border border-dashed border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] text-[rgb(var(--text-secondary))]'
                  : d.under
                    ? 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]'
                    : 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
                d.isToday && 'ring-2 ring-inset ring-[rgb(var(--tint))]',
              )
              const body = (
                <>
                  <span aria-hidden="true" className="text-sm">{n}</span>
                  <span aria-hidden="true" className="font-medium">{w}</span>
                  <span aria-hidden="true" className="truncate">{d.taken ? `${d.rate}%` : '—'}</span>
                  <span className="sr-only">{`${longDate(d.date, calendar)}${d.isToday ? `, ${t('classrooms.progress.attendance.today')}` : ''}: ${status}`}</span>
                </>
              )
              return (
                <li key={d.date}>
                  {onOpenDay ? (
                    <button type="button" onClick={() => onOpenDay(d.date)} className={cn(cls, 'hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]')}>
                      {body}
                    </button>
                  ) : (
                    <span className={cls}>{body}</span>
                  )}
                </li>
              )
            })}
          </ol>
        )}
        <p className="text-xs text-[rgb(var(--text-tertiary))]">
          {calendarMissing ? t('classrooms.progress.attendance.noCalendar') : t('classrooms.progress.attendance.stripNote', { pct: linePct })}
        </p>
      </div>
      )}
    </section>
  )
}

export function MarksCard({
  termName,
  marks,
  passMark,
  unjudged = false,
  gradesDue,
  calendar,
  hasYear,
  hasTerms,
  onFinalize,
  onUnfinalize,
  t,
}: {
  termName: string | null
  marks: MarksSummary
  passMark: number | null
  /** A pre-primary classroom while pre-primary is not judged. */
  unjudged?: boolean
  gradesDue: string | null
  calendar: string
  hasYear: boolean
  hasTerms: boolean
  onFinalize?: () => void
  /** Offered while any grade in the term is finalized. */
  onUnfinalize?: () => void
  t: Translate
}) {
  const total = marks.pass + marks.belowPass
  return (
    <section aria-labelledby="progress-marks" className={CARD}>
      <div className="flex items-center gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]" aria-hidden="true"><GraduationCap className="h-4.5 w-4.5" /></span>
        <h3 id="progress-marks" className="text-base font-semibold text-[rgb(var(--text-primary))]">
          {termName ? t('classrooms.progress.marks.titleTerm', { term: termName }) : t('classrooms.progress.marks.title')}
        </h3>
        <span className="flex-1" />
        {marks.allFinal ? (
          <span className="inline-flex h-6 items-center gap-1 rounded-full bg-[rgb(var(--background-tertiary))] px-2 text-xs font-semibold text-[rgb(var(--text-secondary))]">
            <Lock className="h-3 w-3" aria-hidden="true" />{t('classrooms.progress.marks.finalized')}
          </span>
        ) : onFinalize && marks.graded > 0 ? (
          <Button variant="outline" size="sm" onClick={onFinalize}>
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />{t('classrooms.progress.marks.finalize')}
          </Button>
        ) : null}
        {onUnfinalize && marks.finalized > 0 && (
          <Button variant="ghost" size="sm" onClick={onUnfinalize}>
            <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />{t('classrooms.progress.marks.unfinalize')}
          </Button>
        )}
      </div>
      {!hasYear ? (
        <p className="text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.progress.marks.noYear')}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-3xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{marks.classAverage === null ? '—' : `${marks.classAverage}%`}</span>
            <span className="text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.progress.marks.classAverage')}</span>
          </div>
          {total > 0 && passMark !== null && (
            <div className="flex flex-col gap-1.5">
              <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]" aria-hidden="true">
                {marks.pass > 0 && <span className="bg-[rgb(var(--text-tertiary))]" style={{ flex: marks.pass }} />}
                {marks.belowPass > 0 && <span className="bg-[rgb(var(--state-danger-fg))]" style={{ flex: marks.belowPass }} />}
              </div>
              <span className="text-xs text-[rgb(var(--text-secondary))]">
                {t('classrooms.progress.marks.mix', { pass: marks.pass, below: marks.belowPass, mark: passMark })}
              </span>
            </div>
          )}
          <div className="flex flex-col gap-2">
            <Kv label={t('classrooms.progress.marks.assessments')} value={String(marks.assessments)} />
            <Kv
              label={t('classrooms.progress.marks.entered')}
              value={marks.blanks > 0 ? t('classrooms.progress.marks.enteredBlank', { entered: marks.entered, cells: marks.cells, blanks: marks.blanks }) : t('classrooms.progress.marks.enteredAll', { entered: marks.entered, cells: marks.cells })}
            />
            {gradesDue && <Kv label={t('classrooms.progress.marks.gradesDue')} value={longDate(gradesDue, calendar)} />}
          </div>
          {!hasTerms && <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('classrooms.progress.marks.noTerms')}</p>}
          {passMark === null && <p className="text-xs text-[rgb(var(--text-tertiary))]">{t(unjudged ? 'classrooms.progress.marks.notJudged' : 'classrooms.progress.marks.noPolicy')}</p>}
        </>
      )}
    </section>
  )
}
