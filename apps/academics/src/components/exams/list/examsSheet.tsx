/**
 * Table sheet S-3 (AC-11): the Exams list for leads, teachers and readers
 * (the counsellor). Rows lead with the start date in the school's calendar;
 * presets are the five stages; an earlier year is a filter. Leads export
 * ticked rows; a teacher gets "Needs my marks" and Enter marks on rows where
 * marks are owed. Phones get the date, the exam and the stage.
 */
import type { ReactNode } from 'react'
import { Download } from 'lucide-react'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { formatSchoolDate } from '@edforge/date-utils'
import { Who, type SheetChoice, type SheetColumn, type SheetFilter, type TableSheet } from '@edforge/ui'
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
  onExport: (rows: readonly ExamResponseDto[]) => void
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
  const sub = (e: ExamResponseDto) => (planned(e) ? k('planned', { month: when(e).month }) : grades(e))

  const stage: SheetColumn<ExamResponseDto> = { id: 'stage', label: k('columns.stage'), cell: (e) => <StageBar status={e.status} /> }
  const papers: SheetColumn<ExamResponseDto> = { id: 'papers', label: k('columns.papers'), quiet: true, cell: (e) => papersText(t, n, e) }
  const results: SheetColumn<ExamResponseDto> = {
    id: 'results',
    label: k('columns.results'),
    besideHidden: true,
    cell: (e) => {
      const r = resultsText(t, e, calendar, lang)
      return r ? <span className={r.tone === 'danger' ? 'text-state-danger-fg' : 'text-text-secondary'}>{r.text}</span> : null
    },
  }
  const owes: SheetColumn<ExamResponseDto> = {
    id: 'marks',
    label: k('columns.marks'),
    cell: (e) => (owesMarks(e) ? <span className="tabular-nums text-text-primary">{k('owes', { count: e.marksLeft, value: n(e.marksLeft ?? 0) })}</span> : null),
  }
  const exam: SheetColumn<ExamResponseDto> = {
    id: 'exam',
    label: k('columns.exam'),
    cell: (e) => (
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-phone-subhead font-semibold leading-5 text-text-primary">{e.examName}</span>
        <span className="truncate text-phone-footnote leading-4.5 text-text-secondary">{sub(e)}</span>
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
      sub,
      value: (e: ExamResponseDto) => k(`stage.${e.status}`),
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
      columns: [exam, stage, papers, results],
      bulk: [{ id: 'export', primary: true, icon: <Download className="h-4 w-4" aria-hidden="true" />, label: () => k('export.label'), run: (rows) => input.onExport(rows) }],
      quickLook: ['Lifecycle strip', 'What needs doing', 'Dates, grades, papers, results', 'Publish results'],
    }
  if (persona === 'teacher')
    return {
      ...base,
      columns: [exam, stage, owes],
      action: { id: 'enter-marks', label: k('enterMarks'), cell: (e) => (owesMarks(e) ? input.enterMarks(e) : null) },
      quickLook: ['Lifecycle strip', 'Dates, grades, papers', 'Enter marks'],
    }
  return { ...base, columns: [exam, stage, results], quickLook: ['Lifecycle strip', 'Dates, grades, results'] }
}
