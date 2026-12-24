/**
 * Enter scores (design `academics-classes-marks`): one paper for one class,
 * a column per part. THE RULE: an impossible score (over the part, below
 * zero, not a whole or half point) stops on its box on every way of moving
 * on and never counts as in.
 */
import type { ExamCourseResponseDto, ExamResponseDto } from '@aibrains/shared-types'
import { letterFor, type PolicyLike } from '../school/policy'
import type { MarkEdit, MarkPaper } from './marks'

export const WHOLE = 'whole'

export interface ScorePart {
  code: string
  label: string
  full: number
  pass: number
}

/** The paper's parts: its components, or one part for a paper without them (label is the caller's word, "Score"). */
export function partsOf(paper: MarkPaper, single: string): ScorePart[] {
  const parts = paper.components ?? []
  if (parts.length > 0) return parts.map((p) => ({ code: p.code, label: p.label || p.code.charAt(0).toUpperCase() + p.code.slice(1), full: p.fullMarks, pass: p.passMarks }))
  return [{ code: WHOLE, label: single, full: paper.maxMarks, pass: paper.passingMarks }]
}

export function typedOf(edit: MarkEdit | undefined, code: string): string {
  return (code === WHOLE ? edit?.text : edit?.components?.[code]) ?? ''
}

export function withTyped(edit: MarkEdit | undefined, code: string, value: string): MarkEdit {
  if (code === WHOLE) return { text: value }
  return { components: { ...(edit?.components ?? {}), [code]: value } }
}

export type ScoreProblem = 'over' | 'half'

/** Why a typed score can't stand, or null when it can (blank is fine). */
export function scoreProblem(raw: string, part: ScorePart): ScoreProblem | null {
  const t = raw.trim()
  if (t === '') return null
  const n = Number(t)
  if (!Number.isFinite(n) || n < 0 || n > part.full) return 'over'
  if ((n * 2) % 1 !== 0) return 'half'
  return null
}

export function badParts(edit: MarkEdit | undefined, parts: readonly ScorePart[]): ScorePart[] {
  if (edit?.notTaking) return []
  return parts.filter((p) => scoreProblem(typedOf(edit, p.code), p) !== null)
}

/** In: exempt, or every part has a score that can stand. */
export function isIn(edit: MarkEdit | undefined, parts: readonly ScorePart[]): boolean {
  if (edit?.notTaking) return true
  return parts.every((p) => typedOf(edit, p.code).trim() !== '' && scoreProblem(typedOf(edit, p.code), p) === null)
}

export interface RowResult {
  total: number
  letter: string | null
  fail: boolean
  /** The part under its passing score, when one is. */
  under: ScorePart | null
  gpa: number | null
}

/** The total and grade once every part is in; null while a part is blank or impossible, and for an exempt row. */
export function rowResult(edit: MarkEdit | undefined, parts: readonly ScorePart[], policy: PolicyLike | null | undefined): RowResult | null {
  if (edit?.notTaking || !isIn(edit, parts)) return null
  const values = parts.map((p) => Number(typedOf(edit, p.code)))
  const total = values.reduce((a, b) => a + b, 0)
  const full = parts.reduce((a, p) => a + p.full, 0)
  const under = parts.find((p, i) => values[i]! < p.pass) ?? null
  const band = letterFor(full > 0 ? (total / full) * 100 : 0, policy)
  const fail = !!under || (band ? !band.passing : false)
  return { total, letter: band?.letter ?? null, fail, under, gpa: band ? band.gpa : null }
}

export interface SheetCounts {
  in: number
  all: number
}

export function sheetCounts(order: readonly string[], edits: Readonly<Record<string, MarkEdit>>, parts: readonly ScorePart[]): SheetCounts {
  return { in: order.filter((id) => isIn(edits[id], parts)).length, all: order.length }
}

/** How many rows have something in one part (a score typed or exempt). */
export function partFilled(order: readonly string[], edits: Readonly<Record<string, MarkEdit>>, code: string): number {
  return order.filter((id) => edits[id]?.notTaking || typedOf(edits[id], code).trim() !== '').length
}

/** The book after `cur` on the phone: the next one not in yet, else the next one. */
export function nextBook(order: readonly string[], cur: string, edits: Readonly<Record<string, MarkEdit>>, parts: readonly ScorePart[]): string {
  const k = order.indexOf(cur)
  return order.slice(k + 1).find((id) => !isIn(edits[id], parts)) ?? order[(k + 1) % order.length] ?? cur
}

/** The middle of the typed scores of one part (the lower middle of an even count). */
export function middleScore(values: readonly number[]): number | null {
  if (!values.length) return null
  const s = [...values].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]!
}

/**
 * The exam this class scores now: the one asked for, else the first in
 * progress for the class's grade that has a paper for its course.
 */
export function pickPaper(
  exams: readonly ExamResponseDto[],
  papersByExam: ReadonlyMap<string, readonly ExamCourseResponseDto[]>,
  section: { courseId?: string | null; gradeLevel?: string | null },
  asked?: string,
): { exam: ExamResponseDto; paper: ExamCourseResponseDto } | null {
  const fits = (e: ExamResponseDto) => {
    const paper = (papersByExam.get(e.examId) ?? []).find((p) => p.courseId === section.courseId)
    return paper ? { exam: e, paper } : null
  }
  if (asked) {
    const e = exams.find((x) => x.examId === asked)
    return e ? fits(e) : null
  }
  for (const e of exams) {
    if (e.status !== 'in_progress') continue
    if (section.gradeLevel && e.gradeLevels?.length && !e.gradeLevels.includes(section.gradeLevel)) continue
    const hit = fits(e)
    if (hit) return hit
  }
  return null
}

/** The paper's name as the design writes it: "Science · 10 A" (course, then the class: grade and section). */
export function paperTitle(section: { courseName?: string | null; gradeLevel?: string | null; sectionNumber?: string | null; sectionName?: string | null }): string {
  const sec = (section.sectionNumber ?? '').trim()
  const grade = (section.gradeLevel ?? '').trim()
  const cls = sec && grade && !sec.startsWith(grade) ? `${grade} ${sec}` : sec || grade
  return [section.courseName?.trim(), cls].filter(Boolean).join(' · ') || (section.sectionName ?? '').trim()
}
