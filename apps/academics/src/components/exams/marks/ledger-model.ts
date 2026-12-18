/**
 * One student's line on the mark ledger (AC-10), worked out from what is
 * typed: each part's mark and what is wrong with it, the 2078 letter grade
 * (NG naming the part under its pass mark), the "7 or 70?" catch against last
 * term, and a save someone else made meanwhile.
 */
import type { EnrollmentResponseDto, ExamComponentDto } from '@aibrains/shared-types'
import { parseMark, type MarkEdit, type MarkPaper } from '../../../lib/exams/marks'
import { paperGrade, type PaperGrade } from '../../../lib/exams/letter-grade'
import { typoCatch } from '../../../lib/exams/mark-look'
import type { OtherSave } from './useMarkSheet'

export interface LedgerPart {
  code: string
  label: string
  full: number
  pass: number
}

interface LedgerCell extends LedgerPart {
  text: string
  value: number | null
  bad: 'over' | 'half' | null
}

export interface LedgerRow {
  id: string
  studentId: string
  name: string
  number?: string
  exempt: boolean
  cells: LedgerCell[]
  grade: PaperGrade | null
  /** Every part is in (or the student is exempt): the answer book is done. */
  entered: boolean
  typo: { value: number; last: number; tenfold: number | null } | null
  other: OtherSave | null
}

export function ledgerParts(paper: MarkPaper, wholeLabel: string): LedgerPart[] {
  const parts: ExamComponentDto[] = paper.components ?? []
  return parts.length
    ? parts.map((p) => ({ code: p.code, label: p.label ?? p.code, full: p.fullMarks, pass: p.passMarks }))
    : [{ code: '', label: wholeLabel, full: paper.maxMarks, pass: paper.passingMarks }]
}

export function textOf(edit: MarkEdit | undefined, code: string): string {
  return (code ? edit?.components?.[code] : edit?.text) ?? ''
}

export function withText(edit: MarkEdit | undefined, code: string, text: string): MarkEdit {
  return code ? { components: { ...(edit?.components ?? {}), [code]: text } } : { text }
}

function cell(part: LedgerPart, text: string): LedgerCell {
  const { value, ok } = parseMark(text, part.full)
  if (ok) return { ...part, text, value, bad: null }
  const n = Number(text.trim())
  return { ...part, text, value: null, bad: Number.isFinite(n) && n > part.full ? 'over' : 'half' }
}

export function ledgerRow(
  e: EnrollmentResponseDto,
  edit: MarkEdit | undefined,
  parts: readonly LedgerPart[],
  full: number,
  extra: { number?: string; last: number | null; kept: boolean; other: OtherSave | null },
): LedgerRow {
  const exempt = !!edit?.notTaking
  const cells = exempt ? [] : parts.map((p) => cell(p, textOf(edit, p.code)))
  const complete = cells.length > 0 && cells.every((c) => c.value !== null)
  const grade = complete ? paperGrade(cells.map((c) => ({ code: c.code, label: c.label, value: c.value as number, full: c.full, pass: c.pass })), full) : null
  const lead = cells[0]
  const caught = lead && !extra.kept && !lead.bad ? typoCatch(lead.value, extra.last, lead.full) : null
  return {
    id: e.enrollmentId,
    studentId: e.studentId,
    name: e.studentName ?? '',
    number: extra.number,
    exempt,
    cells,
    grade,
    entered: exempt || complete,
    typo: caught && lead?.value !== null && lead ? { value: lead.value as number, ...caught } : null,
    other: extra.other,
  }
}
