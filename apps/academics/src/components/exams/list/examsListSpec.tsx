/**
 * The Exams list as a ListSpec (S8-07): one set of fields for the table and
 * its card slots, the rows in their stage (`lib/exams/stages`).
 *
 * - `exam` is the first column; `sub` (type · term, "no subjects yet" on an
 *   empty draft, a red note for a flag) is the second line of that cell.
 * - Dates is priority 2: Quick look drops it. Grades is priority 3: a tablet
 *   drops it, and so does Quick look. Exam and Status stay beside Quick look.
 */
import type { ReactNode } from 'react'
import type { ExamResponseDto } from '@aibrains/shared-types'
import type { FieldSpec, ListSpec } from '@edforge/ui'
import { cn } from '@edforge/ui'
import { ExamStatusChip } from '../ExamStatusChip'
import { examDateLines, whenNote } from '../../../lib/exams/dates'
import { termOf, type FlagKind } from '../../../lib/exams/list-view'
import type { ExamsContext } from '../../../hooks/useExamsContext'

type Translate = (key: string, values?: Record<string, unknown>) => string

export interface ExamsSpecContext {
  t: Translate
  formatNumber: (n: number) => string
  ctx: Pick<ExamsContext, 'terms' | 'calendar' | 'lang' | 'today'>
  flagsOf: ReadonlyMap<string, FlagKind[]>
  draftsWithoutPapers: ReadonlySet<string>
  readyCards: ReadonlyMap<string, { drafts: number; capped: boolean } | undefined>
  /** The exam's own page. */
  rowHref: (e: ExamResponseDto) => string
  /** Who may create exams sees "New exam" in the empty state. */
  addHref?: string
  /** The year has no exams: the empty state offers the year plan first (#1204). */
  planHref?: string
}

export function examsListSpec(c: ExamsSpecContext): ListSpec<ExamResponseDto> {
  const { t } = c
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.list.${key}`, o)

  const flagNote = (e: ExamResponseDto) => {
    const f = c.flagsOf.get(e.examId) ?? []
    if (f.includes('failed')) return e.resultGenerationStatus === 'failed' ? k('table.noteFailed') : k('table.noteStopped')
    if (f.includes('ready')) {
      const cards = c.readyCards.get(e.examId)
      return cards ? (cards.capped ? k('table.noteReadyCapped', { count: cards.drafts }) : k('table.noteReady', { count: cards.drafts })) : k('table.noteReadyUncounted')
    }
    return ''
  }
  const subText = (e: ExamResponseDto) => {
    const term = termOf(e, c.ctx.terms)
    return [t(`examModule.types.${e.examType}`), term?.name ?? '', e.status === 'draft' && c.draftsWithoutPapers.has(e.examId) ? k('table.noSubjects') : ''].filter(Boolean).join(' · ')
  }

  const fields: FieldSpec<ExamResponseDto>[] = [
    { id: 'exam', label: k('table.exam'), value: (e) => e.examName, text: (e) => e.examName, card: 'title', priority: 1 },
    {
      id: 'sub',
      label: k('table.exam'),
      value: (e): ReactNode => {
        const note = flagNote(e)
        return (
          <>
            <span className="block text-xs text-[rgb(var(--text-secondary))]">{subText(e)}</span>
            {note && <span className="block text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{note}</span>}
          </>
        )
      },
      text: subText,
      card: 'meta',
      priority: 1,
    },
    {
      id: 'grades',
      label: k('table.grades'),
      value: (e) => (
        <span className="flex flex-wrap gap-1">
          {(e.gradeLevels ?? []).length === 0 ? (
            <span className="rounded-md bg-[rgb(var(--background-tertiary))] px-1.5 py-0.5 text-xs text-[rgb(var(--text-secondary))]">{k('table.allGradesOld')}</span>
          ) : (
            (e.gradeLevels ?? []).map((g) => (
              <span key={g} className="rounded-md bg-[rgb(var(--background-tertiary))] px-1.5 py-0.5 text-xs font-semibold text-[rgb(var(--text-secondary))]">
                {g}
              </span>
            ))
          )}
        </span>
      ),
      text: (e) => (e.gradeLevels ?? []).join(', '),
      card: 'none',
      priority: 3,
    },
    {
      id: 'dates',
      label: k('table.dates'),
      value: (e) => {
        const dates = examDateLines(e.startDate, e.endDate, c.ctx.calendar, c.ctx.lang)
        const when = whenNote(e, c.ctx.today)
        return (
          <>
            <span className="block whitespace-nowrap text-[rgb(var(--text-primary))]">{dates.primary}</span>
            {dates.secondary && <span className="block text-xs text-[rgb(var(--text-tertiary))]">{dates.secondary}</span>}
            {when && (
              <span className={cn('block text-xs font-bold', when.kind === 'endsToday' || when.kind === 'ended' ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--tint-ink))]')}>
                {when.kind === 'endsToday'
                  ? k('table.endsToday')
                  : when.kind === 'ended'
                    ? k('table.ended', { count: when.days })
                    : when.kind === 'startsToday'
                      ? k('table.startsToday')
                      : k('table.inDays', { count: when.days, value: c.formatNumber(when.days) })}
              </span>
            )}
          </>
        )
      },
      text: (e) => examDateLines(e.startDate, e.endDate, c.ctx.calendar, c.ctx.lang).primary,
      card: 'none',
      priority: 2,
    },
    {
      id: 'status',
      label: k('table.status'),
      value: (e) => <ExamStatusChip status={e.status} />,
      text: (e) => t(`examModule.status.${e.status}`),
      card: 'trailing',
      priority: 1,
    },
  ]
  return {
    id: 'academics.exams',
    fields,
    rowId: (e) => e.examId,
    rowHref: c.rowHref,
    quickLook: { width: 400 },
    empty: { title: k('empty.title'), ...(c.planHref ? { action: { label: t('examModule.plan.cta'), href: c.planHref } } : c.addHref && { action: { label: k('create'), href: c.addHref } }) },
  }
}

/** The table's columns: `sub` is the exam cell's second line. */
export function tableFields(spec: ListSpec<ExamResponseDto>): FieldSpec<ExamResponseDto>[] {
  return spec.fields.filter((f) => f.id !== 'sub')
}
