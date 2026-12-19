/**
 * Table sheet S-3 (AC-11): the Exams list for leads, teachers and readers
 * (the counsellor), drawn as the approved exam rows (academics-exams-list):
 * the start date in the school's calendar leads, the exam with its grades and
 * papers under it and, on a second line, where it stands (papers marked, ready
 * to publish, or the marks a teacher still owes), then the five-step stage
 * bar. No checkbox column: the frame has none; leads export from ⋯.
 *
 * Not drawn until the backend sends them (listed on PR #1340): "4 papers need
 * a setter" and "closes today 4:00 PM" need per-exam setter counts and the
 * marking deadline on the exam list read.
 */
import type { ReactNode } from 'react'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { formatSchoolDate } from '@edforge/date-utils'
import { Who, cn, type SheetChoice, type SheetColumn, type SheetFilter, type TableSheet } from '@edforge/ui'
import { STAGES, dayParts, gradeSpan, owesMarks, resultsState } from '../../../lib/exams/exam-list'
import { DateLead, StageBar } from './parts'

export type ExamsPersona = 'lead' | 'teacher' | 'reader'

type T = (key: string, o?: Record<string, unknown>) => string

export interface ExamsSheetInput {
  t: T
  formatNumber: (n: number) => string
  persona: ExamsPersona
  calendar: string | null | undefined
  lang: string
  gradeOrder: readonly string[]
  gradeLabel: (code: string) => string
  /** Earlier years, newest first; the filter shows only when there are some. */
  years: readonly SheetChoice[]
  /** The label of the year in view by default ("2083"). */
  currentYear: string
  enterMarks: (exam: ExamResponseDto) => ReactNode
}

export function examGrades(t: T, codes: readonly string[], order: readonly string[], label: (code: string) => string): string {
  const span = gradeSpan(codes, order, label)
  const k = (key: string, o: Record<string, unknown>) => t(`examModule.list.grades.${key}`, o)
  switch (span.kind) {
    case 'none':
      return ''
    case 'one':
      return k('one', { grade: span.grade })
    case 'pair':
      return k('pair', { a: span.a, b: span.b })
    case 'range':
      return k('range', { from: span.from, to: span.to })
    case 'list':
      return k('list', { list: span.grades.join(', ') })
  }
}

export function papersText(t: T, n: (v: number) => string, e: ExamResponseDto): string {
  if (e.status === 'in_progress' && typeof e.papersMarked === 'number' && typeof e.papersTotal === 'number')
    return t('examModule.list.marked', { marked: n(e.papersMarked), total: n(e.papersTotal) })
  if (typeof e.papersTotal !== 'number') return ''
  if (e.papersTotal === 0) return t('examModule.list.noPapers')
  return t('examModule.list.papers', { count: e.papersTotal, value: n(e.papersTotal) })
}

export function resultsText(t: T, e: ExamResponseDto, calendar: string | null | undefined, lang: string): { text: string; tone?: 'danger' } | null {
  const r = resultsState(e)
  if (!r) return null
  if (r === 'published')
    return { text: e.publishedAt ? t('examModule.list.results.published', { date: formatSchoolDate(e.publishedAt, 'monthDay', { calendar, language: lang }) }) : t('examModule.list.results.publishedNoDate') }
  return { text: t(`examModule.list.results.${r}`), tone: r === 'failed' ? 'danger' : undefined }
}

export function examsSheet(input: ExamsSheetInput): TableSheet<ExamResponseDto> {
  const { t, formatNumber: n, persona, calendar, lang } = input
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.list.${key}`, o)
  const grades = (e: ExamResponseDto) => examGrades(t, e.gradeLevels ?? [], input.gradeOrder, input.gradeLabel)
  const planned = (e: ExamResponseDto) => e.status === 'draft'
  const when = (e: ExamResponseDto) => dayParts(e.startDate, calendar, lang)
  const paperCount = (e: ExamResponseDto) =>
    typeof e.papersTotal !== 'number' ? '' : e.papersTotal === 0 ? k('noPapers') : k('papers', { count: e.papersTotal, value: n(e.papersTotal) })
  const sub = (e: ExamResponseDto) =>
    planned(e) ? k('planned', { month: when(e).month }) : e.status === 'published' ? (resultsText(t, e, calendar, lang)?.text ?? '') : [grades(e), paperCount(e)].filter(Boolean).join(' · ')

  const standing = (e: ExamResponseDto): { text: string; tone?: 'danger' | 'owed' } | null => {
    if (persona === 'teacher') return owesMarks(e) ? { text: k('owes', { count: e.marksLeft, value: n(e.marksLeft ?? 0) }), tone: 'owed' } : null
    if (e.status === 'in_progress') return papersText(t, n, e) ? { text: papersText(t, n, e) } : null
    if (e.status === 'published') return null
    return resultsText(t, e, calendar, lang)
  }
  const lines = (e: ExamResponseDto) => {
    const s = standing(e)
    return (
      <>
        <span className="block truncate text-phone-footnote leading-4.5 text-text-secondary">{sub(e)}</span>
        {s && (
          <span className={cn('block truncate text-phone-footnote leading-4.5 tabular-nums', s.tone === 'danger' ? 'text-state-danger-fg' : s.tone === 'owed' ? 'text-text-primary' : 'text-text-secondary')}>{s.text}</span>
        )}
      </>
    )
  }

  const stage: SheetColumn<ExamResponseDto> = { id: 'stage', label: k('columns.stage'), cell: (e) => <StageBar status={e.status} /> }
  const exam: SheetColumn<ExamResponseDto> = {
    id: 'exam',
    label: k('columns.exam'),
    cell: (e) => (
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-phone-subhead font-semibold leading-5 text-text-primary">{e.examName}</span>
        {lines(e)}
      </span>
    ),
  }

  const presets = {
    key: 'stage',
    all: k('all'),
    choices: STAGES.map((s) => ({ value: s, label: k(`stage.${s}`) })),
    alert: persona === 'teacher' ? { value: 'owed', label: k('owed') } : undefined,
  }
  const filters: SheetFilter[] = input.years.length ? [{ key: 'year', label: k('year.label'), all: input.currentYear, choices: input.years }] : []

  const base = {
    id: `academics.exams.${persona}`,
    job: { brings: k('job.brings'), decides: k('job.decides'), next: k('job.next') },
    label: k('title'),
    noun: k('noun'),
    rowId: (e: ExamResponseDto) => e.examId,
    lead: {
      id: 'date',
      label: k('columns.date'),
      name: (e: ExamResponseDto) => e.examName,
      cell: (e: ExamResponseDto) => <DateLead parts={when(e)} planned={planned(e)} />,
    },
    phone: {
      face: (e: ExamResponseDto) => <DateLead parts={when(e)} planned={planned(e)} className="w-12" />,
      title: (e: ExamResponseDto) => e.examName,
      sub: lines,
    },
    card: {
      who: (e: ExamResponseDto) => <Who face={<DateLead parts={when(e)} planned={planned(e)} className="w-10" />} name={e.examName} sub={sub(e)} />,
      foot: (e: ExamResponseDto) => (
        <span className="flex w-full items-center justify-between gap-2">
          <span className="tabular-nums text-text-secondary">{papersText(t, n, e)}</span>
          <span className="text-text-primary">{k(`stage.${e.status}`)}</span>
        </span>
      ),
    },
    search: false as const,
    presets,
    filters,
    rowTap: 'quick' as const,
  }

  if (persona === 'lead')
    return {
      ...base,
      columns: [exam, stage],
      quickLook: ['Lifecycle strip', 'What needs doing', 'Dates, grades, papers, results', 'Publish results'],
    }
  if (persona === 'teacher')
    return {
      ...base,
      columns: [exam, stage],
      action: { id: 'enter-marks', label: k('enterMarks'), cell: (e) => (owesMarks(e) ? input.enterMarks(e) : null) },
      quickLook: ['Lifecycle strip', 'Dates, grades, papers', 'Enter marks'],
    }
  return { ...base, columns: [exam, stage], quickLook: ['Lifecycle strip', 'Dates, grades, results'] }
}
