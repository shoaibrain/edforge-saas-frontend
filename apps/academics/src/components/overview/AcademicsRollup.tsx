/**
 * The Academics overview's sections under the band (Round 4, Anchor 2):
 *
 * - By grade: one row per grade in the school's grade order, the year's
 *   enrolment and today's attendance (marked, present, absent), with a share
 *   bar of the grade marked. It replaces the per-classroom picture strip,
 *   which guessed a classroom's grade from its name and drew 116 tiles at a
 *   large school. Rows, not a table, so a phone reads it too;
 * - Exams: the year's exams by stage, draft → under way → results built →
 *   published, and the ones ready to publish as the panel's link;
 * - the term's progress, as the band's strip.
 *
 * Every figure is from the overview's own reads; one the server does not
 * send is left out, never drawn as 0.
 */
import { useNavigate } from '@tanstack/react-router'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { OverviewPanel, ProgressBarChart, StackBar, cn } from '@edforge/ui'
import { useAcademicsI18n } from '../../lib/i18n'
import { gradeName } from '../school/curriculum/labels'
import type { ExamPipeline, ExamStage, GradeRollupRow, TermProgress } from '../../lib/overview/academics-rollup'

function useText() {
  const { t, formatNumber, i18n } = useAcademicsI18n()
  const n = (v: number) => localDigits(formatNumber(v), i18n.language)
  return { t, n, k: (key: string, o?: Record<string, unknown>) => t(`moduleOverview.band.${key}`, o) }
}

/** The band's strip: how far through the term today is. */
export function TermStrip({ term }: { term: TermProgress }) {
  const { k, n } = useText()
  const { format } = useSchoolDate()
  return (
    <ProgressBarChart
      value={term.day}
      max={term.days}
      tone="blue"
      lead={<span className="text-phone-subhead">{k('term.day', { day: n(term.day), days: n(term.days) })}</span>}
      start={term.name}
      end={k('term.ends', { date: format(term.end, 'monthDay') })}
    />
  )
}

const CELL = 'text-right tabular-nums text-[rgb(var(--text-primary))]'

export function ByGrade({ rows, canAttendance }: { rows: GradeRollupRow[]; canAttendance: boolean }) {
  const { t, k, n } = useText()
  const navigate = useNavigate()
  if (rows.length === 0) return null
  const showToday = canAttendance && rows.some((r) => r.today !== null)
  const showEnrolled = rows.some((r) => r.enrolled !== null)
  const cols = cn('grid items-center gap-x-3', showToday ? (showEnrolled ? 'grid-cols-[minmax(5rem,1fr)_repeat(3,minmax(2.5rem,auto))_minmax(4rem,1.2fr)]' : 'grid-cols-[minmax(5rem,1fr)_repeat(2,minmax(2.5rem,auto))_minmax(4rem,1.2fr)]') : 'grid-cols-[minmax(5rem,1fr)_auto]')
  return (
    <OverviewPanel
      title={k('grades.title')}
      note={showToday ? k('grades.note') : k('grades.noteYear')}
      more={{ label: k('grades.more'), href: '/academics/students', onClick: () => void navigate({ to: '/students', search: {} as never }) }}
    >
      <div className="flex flex-col">
        <div aria-hidden="true" className={cn(cols, 'pb-1.5 text-2xs font-bold uppercase tracking-[0.05em] text-[rgb(var(--text-tertiary))]')}>
          <span>{k('grades.grade')}</span>
          {showEnrolled && <span className="text-right">{k('grades.enrolled')}</span>}
          {showToday && <span className="text-right">{k('grades.present')}</span>}
          {showToday && <span className="text-right">{k('grades.absent')}</span>}
          {showToday && <span>{k('grades.marked')}</span>}
        </div>
        <ul className="m-0 flex list-none flex-col p-0">
          {rows.map((r) => {
            const name = gradeName(r.grade, t)
            const base = r.enrolled ?? (r.today ? r.today.present + r.today.absent : 0)
            const marked = r.today ? (r.today.marked ?? r.today.present + r.today.absent) : null
            // Nothing marked in the grade yet: no present or absent to show, not 0.
            const day = r.today && (marked ?? 0) > 0 ? r.today : null
            const label = [
              name,
              r.enrolled !== null ? k('grades.rowEnrolled', { n: n(r.enrolled) }) : null,
              showToday ? (day ? k('grades.rowToday', { present: n(day.present), absent: n(day.absent) }) : r.today ? k('grades.rowNotMarked') : null) : null,
            ].filter(Boolean).join(', ')
            return (
              <li key={r.grade} aria-label={label} data-grade={r.grade} className={cn(cols, 'border-t-[0.5px] border-[rgb(var(--border-primary)/0.15)] py-1.5 text-phone-footnote')}>
                <span aria-hidden="true" className="truncate font-semibold text-[rgb(var(--text-primary))]">{name}</span>
                {showEnrolled && <span aria-hidden="true" className={CELL}>{r.enrolled !== null ? n(r.enrolled) : ''}</span>}
                {showToday && <span aria-hidden="true" className={CELL}>{day ? n(day.present) : '—'}</span>}
                {showToday && <span aria-hidden="true" className={cn(CELL, day && day.absent > 0 && 'text-[rgb(var(--crayon-red-ink))]')}>{day ? n(day.absent) : '—'}</span>}
                {showToday && (
                  <span aria-hidden="true">
                    {marked !== null && base > 0 && <StackBar label="" parts={[{ value: Math.min(marked, base), tone: 'done' }, { value: Math.max(0, base - marked), tone: 'rest' }]} />}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </OverviewPanel>
  )
}

const STAGES: ExamStage[] = ['draft', 'underWay', 'built', 'published']
const STAGE_DOT: Record<ExamStage, string> = {
  draft: 'bg-[rgb(var(--text-tertiary))]',
  underWay: 'bg-[rgb(var(--crayon-blue))]',
  built: 'bg-[rgb(var(--crayon-violet))]',
  published: 'bg-[rgb(var(--crayon-teal))]',
}

export function ExamsPipeline({ pipeline }: { pipeline: ExamPipeline }) {
  const { k, n } = useText()
  const navigate = useNavigate()
  const ready = pipeline.ready
  return (
    <OverviewPanel
      title={k('pipeline.title')}
      note={pipeline.total === 0 ? k('pipeline.none') : ready > 0 ? k('pipeline.ready', { count: ready, n: n(ready) }) : k('pipeline.total', { count: pipeline.total, n: n(pipeline.total) })}
      more={{ label: k('pipeline.more'), href: ready > 0 ? '/academics/exams?flag=ready' : '/academics/exams', onClick: () => void navigate({ to: '/exams', search: (ready > 0 ? { flag: 'ready' } : {}) as never }) }}
    >
      <ol aria-label={k('pipeline.title')} className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-4">
        {STAGES.map((stage, i) => (
          <li key={stage} data-stage={stage} className="relative flex min-w-0 flex-col gap-0.5">
            <span className="flex items-center gap-1.5 whitespace-nowrap text-phone-footnote text-[rgb(var(--text-secondary))]">
              <i aria-hidden="true" className={cn('block h-2 w-2 shrink-0 rounded-full', STAGE_DOT[stage])} />
              {k(`pipeline.${stage}`)}
              {i < STAGES.length - 1 && <span aria-hidden="true" className="ml-auto hidden text-[rgb(var(--text-tertiary))] sm:inline">→</span>}
            </span>
            <b className="text-phone-title3 font-semibold tabular-nums text-[rgb(var(--text-primary))]">{n(pipeline.stages[stage])}</b>
          </li>
        ))}
      </ol>
    </OverviewPanel>
  )
}
