/**
 * Table sheet S-5 (the result sheet, AC-13) for the leads and the
 * vice-principal: a ledger of the students' cards, not a wide grid. The
 * subjects live in the report card beside it. Publish is the page's own
 * action, never a bulk one.
 */
import { Printer } from 'lucide-react'
import { Avatar, type TableSheet } from '@edforge/ui'
import type { ResultRow } from '../../../lib/exams/result-sheet'

type Translate = (key: string, options?: Record<string, unknown>) => string

export interface ResultsSheetOptions {
  t: Translate
  num: (n: number, decimals?: number) => string
  grades: readonly { value: string; label: string }[]
  /** Students with a missing mark; the alert preset shows only above 0. */
  incomplete: number
  onPrint: (rows: readonly ResultRow[]) => void
}

export function resultsSheet(o: ResultsSheetOptions): TableSheet<ResultRow> {
  const { t, num } = o
  const k = (key: string, v?: Record<string, unknown>) => t(`examModule.results.${key}`, v)
  const held = (r: ResultRow) => r.missing.length > 0
  const gpa = (r: ResultRow) => (held(r) ? <span className="text-text-tertiary">—</span> : <span className="font-semibold tabular-nums">{num(r.gpa, 2)}</span>)
  const lowest = (r: ResultRow) =>
    r.lowest ? (
      <span className="whitespace-nowrap">
        {r.lowest.subject} <span className="tabular-nums text-text-secondary">{num(r.lowest.marks)}</span>
      </span>
    ) : null
  const result = (r: ResultRow) =>
    held(r) ? (
      <span className="text-text-secondary">{k('missing', { subject: r.missing[0] })}</span>
    ) : r.failed > 0 ? (
      <span className="text-state-danger-fg">{k('failed', { count: r.failed, value: num(r.failed) })}</span>
    ) : (
      <span>{k('pass')}</span>
    )
  return {
    id: 'academics.exam-results.lead',
    job: {
      brings: "Every student's GPA, grade, lowest subject and result for this exam.",
      decides: 'Whether the results are ready to publish, and who to look at first.',
      next: 'Look at the report card, print report cards, or publish.',
    },
    label: k('label'),
    noun: k('noun'),
    rowId: (r) => r.id,
    lead: { id: 'student', label: k('col.student'), name: (r) => r.name, cell: (r) => <span className="font-semibold text-text-primary">{r.name}</span>, sortKey: 'name', sortValue: (r) => r.name },
    columns: [
      { id: 'gpa', label: k('col.gpa'), align: 'end', cell: gpa, sortKey: 'gpa', sortValue: (r) => (held(r) ? -1 : r.gpa) },
      { id: 'grade', label: k('col.grade'), cell: (r) => (held(r) ? null : r.letter) },
      { id: 'lowest', label: k('col.lowest'), cell: lowest },
      { id: 'result', label: k('col.result'), cell: result },
    ],
    phone: {
      face: (r) => <Avatar name={r.name} personId={r.card.studentId} personKind="student" size="sm" decorative className="flex-none" />,
      title: (r) => r.name,
      sub: (r) =>
        held(r) ? (
          <span className="text-text-tertiary">{k('missingHeld', { subject: r.missing[0] })}</span>
        ) : (
          <>
            {k('gpaLine', { value: num(r.gpa, 2) })}
            {' · '}
            {r.failed > 0 ? (
              <span className="text-state-danger-fg">{k('failed', { count: r.failed, value: num(r.failed) })}</span>
            ) : (
              r.lowest && k('lowestLine', { subject: r.lowest.subject, value: num(r.lowest.marks) })
            )}
          </>
        ),
    },
    search: { placeholder: k('search'), maxLength: 100 },
    presets: {
      key: 'show',
      all: k('presets.all'),
      choices: [
        { value: 'failed', label: k('presets.failed') },
        { value: 'top', label: k('presets.top') },
      ],
      ...(o.incomplete > 0 && { alert: { value: 'incomplete', label: k('presets.incomplete') } }),
    },
    filters: o.grades.length > 1 ? [{ key: 'grade', label: k('grade'), all: k('allGrades'), choices: o.grades }] : [],
    bulk: [{ id: 'print', label: () => k('print'), icon: <Printer className="h-4 w-4" aria-hidden="true" />, primary: true, run: (rows) => o.onPrint(rows) }],
    rowTap: 'quick',
    quickLook: ['Report card, as families will see it', 'Print report card'],
  }
}
