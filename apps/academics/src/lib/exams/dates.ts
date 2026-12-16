/**
 * Exam dates against the school's terms (plan §4.2). Days are ISO
 * `YYYY-MM-DD`; display goes through `@edforge/date-utils` (BS first with AD
 * beneath on Bikram Sambat schools), never a second converter.
 */
import type { ExamResponseDto } from '@aibrains/shared-types'
import { schoolDateRangeParts } from '@edforge/date-utils'
import type { GradingPeriodResponseDto } from '../../services/school.service'

export interface Term {
  id: string
  name: string
  sequence: number
  startDate: string
  endDate: string
  examStartDate?: string
  examEndDate?: string
  /** Ids of other term records with the same name and dates, folded into this one (#1201). */
  alsoIds?: string[]
  /** 1-based place in the year: the sequence when it rises with the dates, else the date order (#1201 EX-002). */
  order?: number
}

/** Grading periods as terms, in date order (terms never overlap; a record's `sequence` can be wrong, #1201). */
export function toTerms(periods: readonly GradingPeriodResponseDto[] | undefined): Term[] {
  const terms = [...(periods ?? [])]
    .map((p) => ({
      id: p.termId ?? p.periodId ?? '',
      name: p.name,
      sequence: p.sequence ?? 0,
      startDate: p.startDate,
      endDate: p.endDate,
      examStartDate: p.examStartDate,
      examEndDate: p.examEndDate,
    }))
    .filter((t) => !!t.id)
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.sequence - b.sequence)
    // Two periods with the same name and dates are one term to a person: list it once, keep the other ids so their exams still belong to it (#1194, #1201).
    .reduce<Term[]>((out, t) => {
      const same = out.find((o) => o.name.trim().toLowerCase() === t.name.trim().toLowerCase() && o.startDate === t.startDate && o.endDate === t.endDate)
      if (same) same.alsoIds = [...(same.alsoIds ?? []), t.id]
      else out.push(t)
      return out
    }, [])
  // A record's sequence is trusted while it rises with the dates; otherwise (a Final Term saved as 1) the date order names it (#1201 EX-002).
  const trusted = terms.every((t, i) => t.sequence > 0 && (i === 0 || t.sequence > terms[i - 1]!.sequence))
  return terms.map((t, i) => ({ ...t, order: trusted ? t.sequence : i + 1 }))
}

/** The term an id belongs to: the term itself, or the one it was folded into. */
export function termById(terms: readonly Term[], id: string | null | undefined): Term | undefined {
  return id ? terms.find((t) => t.id === id || t.alsoIds?.includes(id)) : undefined
}

const DAY = 86_400_000
const utc = (day: string) => Date.parse(`${day}T00:00:00Z`)

/** Whole days from `a` to `b` (negative when b is earlier). */
export function daysFrom(a: string, b: string): number {
  return Math.round((utc(b) - utc(a)) / DAY)
}

/** Exam length counting both ends: 20–28 Nov is 9 days. */
export function examLength(start: string, end: string): number {
  return daysFrom(start, end) + 1
}

export function termContaining(terms: readonly Term[], day: string): Term | undefined {
  return terms.find((t) => t.startDate <= day && day <= t.endDate)
}

/** The term containing today, else the next one to start, else the last. */
export function defaultTerm(terms: readonly Term[], today: string): Term | undefined {
  return termContaining(terms, today) ?? terms.find((t) => t.startDate > today) ?? terms[terms.length - 1]
}

export function insideTerm(start: string, end: string, term: Pick<Term, 'startDate' | 'endDate'>): boolean {
  return term.startDate <= start && end <= term.endDate
}

/**
 * Where an exam's last day stands against the school's today (#976 QA P1-7):
 * "ends today" only on the day itself, "ended" once it has passed (shown with
 * the date, in the school's calendar), "ends" before it. Both dates are ISO
 * days in the school's time zone (`ctx.today` is `schoolToday`).
 */
export type EndState = 'ends' | 'endsToday' | 'ended'

export function endState(endDate: string, today: string): EndState {
  const end = endDate.slice(0, 10)
  return end === today ? 'endsToday' : end < today ? 'ended' : 'ends'
}

export type WhenNote = { kind: 'endsToday' } | { kind: 'ended'; days: number } | { kind: 'startsToday' } | { kind: 'inDays'; days: number }

/**
 * The red/blue note under a row's dates: an in-progress exam ending today or
 * already past its last day, or a scheduled exam starting soon.
 */
export function whenNote(exam: Pick<ExamResponseDto, 'status' | 'startDate' | 'endDate'>, today: string): WhenNote | null {
  if (exam.status === 'in_progress') {
    if (exam.endDate === today) return { kind: 'endsToday' }
    if (exam.endDate < today) return { kind: 'ended', days: daysFrom(exam.endDate, today) }
    return null
  }
  if (exam.status === 'scheduled' && exam.startDate >= today) {
    const days = daysFrom(today, exam.startDate)
    return days === 0 ? { kind: 'startsToday' } : { kind: 'inDays', days }
  }
  return null
}

/** Other exams sharing a grade whose days overlap (a warning, never a block). */
export function findOverlaps<E extends Pick<ExamResponseDto, 'examId' | 'startDate' | 'endDate' | 'gradeLevels'>>(
  draft: { examId?: string; startDate: string; endDate: string; gradeLevels: readonly string[] },
  exams: readonly E[],
): E[] {
  if (!draft.startDate || !draft.endDate) return []
  const grades = new Set(draft.gradeLevels)
  return exams.filter(
    (e) =>
      e.examId !== draft.examId &&
      e.startDate <= draft.endDate &&
      draft.startDate <= e.endDate &&
      ((e.gradeLevels ?? []).length === 0 || (e.gradeLevels ?? []).some((g) => grades.has(g))),
  )
}

export interface DateLines {
  primary: string
  secondary: string | null
}

/** "20 – 28 Mangsir 2083" with "Dec 6 – Dec 14, 2026" beneath on BS schools. */
export function examDateLines(start: string, end: string, calendar: string, language: string): DateLines {
  const parts = schoolDateRangeParts(start, end, 'medium', { calendar, language, secondary: true })
  return parts ? { primary: parts.primary, secondary: parts.secondary } : { primary: '—', secondary: null }
}

/** Every day from `start` to `end` inclusive (ISO), at most 62: the days a paper can be sat (#1743). */
export function examDays(start: string, end: string): string[] {
  if (!start || !end || end < start) return []
  const out: string[] = []
  for (let t = utc(start); t <= utc(end) && out.length < 62; t += DAY) out.push(new Date(t).toISOString().slice(0, 10))
  return out
}
