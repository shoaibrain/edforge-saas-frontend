/**
 * The Academics overview, landing v3 (spec section 6): the term card,
 * Attendance today as a grade grid with a word in every tile, Needs you,
 * Exams this year as a list with counts, and Coming up. Every figure comes
 * from useAcademicsToday; one that cannot be read is left out, never 0.
 */
import type { ReactNode } from 'react'
import { AlertTriangle, CircleDashed, Clock, Check, CircleDot } from 'lucide-react'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { ErrorState, Figure, GroupedList, ListRow, cn } from '@edforge/ui'
import { useAcademicsI18n } from '../../lib/i18n'
import { gradeName } from '../school/curriculum/labels'
import type { ExamPipeline, ExamStage, GradeRollupRow } from '../../lib/overview/academics-rollup'
import type { ComingUpItem } from '../../lib/overview/academics-today'

function useText() {
  const { t, formatNumber, i18n } = useAcademicsI18n()
  const n = (v: number) => localDigits(formatNumber(v), i18n.language)
  return { t, n, k: (key: string, o?: Record<string, unknown>) => t(`moduleOverview.landing.${key}`, o) }
}

function Section({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 className="m-0 text-base font-semibold text-[rgb(var(--text-primary))]">{title}</h2>
        {note && <span className="text-sm text-[rgb(var(--text-secondary))]">{note}</span>}
      </div>
      {children}
    </section>
  )
}

export type GradeState = 'done' | 'partly' | 'notYet'

/** Done when every enrolled student is marked, Partly when some are, Not yet otherwise. */
function gradeState(r: GradeRollupRow): GradeState {
  const marked = r.today ? (r.today.marked ?? r.today.present + r.today.absent) : 0
  if (marked <= 0) return 'notYet'
  const base = r.enrolled ?? marked
  return marked >= base ? 'done' : 'partly'
}

const TILE: Record<GradeState, string> = {
  done: 'bg-[rgb(var(--state-success-mark)/0.18)] text-[rgb(var(--text-primary))]',
  partly: 'bg-[rgb(var(--state-warning-mark)/0.22)] text-[rgb(var(--text-primary))]',
  notYet: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
}
const ICON = { done: Check, partly: CircleDot, notYet: CircleDashed }

export function AttendanceToday({ grades, marked, enrolled }: { grades: GradeRollupRow[]; marked: number | null; enrolled: number | null }) {
  const { t, k, n } = useText()
  if (grades.length === 0) return null
  return (
    <Section
      title={k('attendance.title')}
      // Figure parity compares students marked of the school's enrolled (S3-21, #976 QA P0-2).
      note={marked !== null && enrolled !== null ? <Figure name="marked" value={`${marked}/${enrolled}`}>{k('attendance.marked', { marked: n(marked), enrolled: n(enrolled) })}</Figure> : undefined}
    >
      <ul className="m-0 flex list-none flex-wrap gap-2 rounded-2xl bg-[rgb(var(--background-secondary))] p-3.5">
        {grades.map((r) => {
          const state = gradeState(r)
          const Icon = ICON[state]
          const absent = r.today && state !== 'notYet' ? r.today.absent : 0
          const name = gradeName(r.grade, t)
          return (
            <li
              key={r.grade}
              data-grade={r.grade}
              data-state={state}
              aria-label={[name, k(`attendance.${state}`), absent > 0 ? k('attendance.absent', { count: absent, n: n(absent) }) : null].filter(Boolean).join(', ')}
              className={cn('relative flex min-h-14 min-w-16 flex-col items-center justify-center rounded-xl px-2.5 py-1.5 text-center', TILE[state])}
            >
              <span aria-hidden="true" className="flex items-center gap-1 text-base font-bold">
                <Icon className="h-3.5 w-3.5" />
                {name}
              </span>
              <span aria-hidden="true" className="text-sm">{k(`attendance.${state}`)}</span>
              {absent > 0 && (
                <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[rgb(var(--state-danger-mark))] px-1 text-sm font-bold tabular-nums text-[rgb(var(--on-mark,255_255_255))]">
                  {n(absent)}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </Section>
  )
}

export interface NeedsYouProps {
  atRisk: { count: number; thisTerm: boolean } | { failed: true; retry: () => void } | null
  threshold: number
  backlog: { missing: number; windowDays: number } | null
  onAtRisk: () => void
  onBacklog: () => void
}

export function NeedsYou({ atRisk, threshold, backlog, onAtRisk, onBacklog }: NeedsYouProps) {
  const { k, n } = useText()
  const rows: ReactNode[] = []
  const failed = atRisk && 'failed' in atRisk ? atRisk : null
  if (atRisk && 'count' in atRisk && atRisk.count > 0) {
    rows.push(
      <ListRow
        key="risk"
        icon={AlertTriangle}
        iconTone="violet"
        title={k('needs.risk', { count: atRisk.count, n: n(atRisk.count), pct: n(threshold) })}
        subtitle={k(atRisk.thisTerm ? 'needs.riskTerm' : 'needs.riskYear')}
        href="/academics/students?check=low_attendance"
        onPress={onAtRisk}
      />,
    )
  }
  if (backlog && backlog.missing > 0) {
    rows.push(
      <ListRow
        key="backlog"
        icon={Clock}
        iconTone="violet"
        title={k('needs.backlog', { count: backlog.missing, n: n(backlog.missing) })}
        subtitle={k('needs.backlogDays', { days: n(backlog.windowDays) })}
        href="/academics/classrooms?tab=attendance&mode=report"
        onPress={onBacklog}
      />,
    )
  }
  if (rows.length === 0 && !failed) return null
  return (
    <Section title={k('needs.title')}>
      {failed && <ErrorState size="inline" title={k('needs.riskFailed', { pct: n(threshold) })} onRetry={failed.retry} />}
      {rows.length > 0 && <GroupedList>{rows}</GroupedList>}
    </Section>
  )
}

const STAGES: { stage: ExamStage; tone?: 'warning' | 'success' }[] = [
  { stage: 'draft' },
  { stage: 'underWay', tone: 'warning' },
  { stage: 'built' },
  { stage: 'published', tone: 'success' },
]

export function ExamsThisYear({ pipeline, onOpen }: { pipeline: ExamPipeline; onOpen: (stage: ExamStage) => void }) {
  const { k, n } = useText()
  return (
    <Section title={k('exams.title')} note={k('exams.total', { count: pipeline.total, n: n(pipeline.total) })}>
      <GroupedList>
        {STAGES.map(({ stage, tone }) => {
          const count = pipeline.stages[stage]
          return (
            <ListRow
              key={stage}
              title={k(`exams.${stage}`)}
              value={count === 0 || !tone ? <span className={cn('tabular-nums', count === 0 && 'text-[rgb(var(--text-tertiary))]')}>{n(count)}</span> : undefined}
              status={count > 0 && tone ? { tone, label: n(count) } : undefined}
              onPress={() => onOpen(stage)}
              href="/academics/exams"
            />
          )
        })}
      </GroupedList>
    </Section>
  )
}

export function ComingUpList({ items, onOpen }: { items: ComingUpItem[]; onOpen: () => void }) {
  const { k } = useText()
  const { format } = useSchoolDate()
  if (items.length === 0) return null
  return (
    <Section title={k('coming.title')}>
      <GroupedList>
        {items.map((item) => (
          <ListRow
            key={item.id}
            leading={
              <span aria-hidden="true" className="flex w-14 flex-col items-center border-r-4 border-[rgb(var(--area-academics-mark))] pr-2 text-center leading-tight">
                <span className="text-base font-bold tabular-nums">{format(item.start, 'monthDay')}</span>
              </span>
            }
            title={item.title}
            subtitle={item.end ? k('coming.until', { date: format(item.end, 'monthDay') }) : format(item.start, 'weekday')}
            onPress={onOpen}
          />
        ))}
      </GroupedList>
    </Section>
  )
}
