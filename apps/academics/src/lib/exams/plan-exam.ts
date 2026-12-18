/**
 * Plan an exam (AC-13, `exams/new.html`): which exam comes next in the
 * year, the courses its papers come from, and the days they fall on. Every
 * day comes from the school calendar: one subject per open school day,
 * never on a holiday or a day off. Days are ISO `YYYY-MM-DD`.
 */
import type { CourseResponseDto, ExamResponseDto } from '@aibrains/shared-types'
import type { SchoolCalendarDay } from '../../hooks/useDayStatus'
import type { Term } from './dates'

const DAY = 86_400_000
const toMs = (d: string) => Date.parse(`${d.slice(0, 10)}T00:00:00Z`)
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)
export const addDays = (d: string, n: number) => iso(toMs(d) + n * DAY)

const TESTS = new Set(['unit_test', 'monthly_test'])
const YEAR_END = new Set(['pre_board', 'send_up'])

export interface SequenceStep {
  termId: string
  type: string
}

/**
 * The year's exams in order, from the school's exam pattern: each term's
 * tests, then its terminal exam; the last term ends with the pre-board and
 * the final instead, when the pattern has a final.
 */
export function yearSequence(terms: readonly Term[], pattern: readonly string[]): SequenceStep[] {
  const tests = pattern.filter((t) => TESTS.has(t))
  return terms.flatMap((term, i) => {
    const last = i === terms.length - 1 && pattern.includes('final')
    const close = last ? [...pattern.filter((t) => YEAR_END.has(t)), 'final'] : pattern.includes('terminal') ? ['terminal'] : []
    return [...tests, ...close].map((type) => ({ termId: term.id, type }))
  })
}

/**
 * The next exam: the year's exams are matched in date order against the
 * sequence, each on its own type and its own term, and the first step after
 * the last match is the suggestion. Exams sharing a name (one exam split by
 * grade) count once. Null when the sequence has no step left.
 */
export function nextExam(
  terms: readonly Term[],
  pattern: readonly string[],
  exams: readonly (Pick<ExamResponseDto, 'examName' | 'examType' | 'startDate'> & Partial<Pick<ExamResponseDto, 'termId'>>)[],
): SequenceStep | null {
  const seq = yearSequence(terms, pattern)
  if (seq.length === 0) return null
  const ids = new Map(terms.map((term) => [term.id, new Set([term.id, ...(term.alsoIds ?? [])])]))
  const inTerm = (step: SequenceStep, termId: string | undefined) => !termId || !!ids.get(step.termId)?.has(termId)
  const seen = new Set<string>()
  const held = [...exams]
    .sort((a, b) => (a.startDate ?? '').localeCompare(b.startDate ?? ''))
    .filter((e) => {
      const name = e.examName.trim().toLowerCase()
      if (seen.has(name)) return false
      seen.add(name)
      return true
    })
  let p = 0
  for (const e of held) {
    const j = seq.findIndex((s, i) => i >= p && s.type === e.examType && inTerm(s, e.termId))
    if (j >= 0) p = j + 1
  }
  return seq[p] ?? null
}

/** The exam's suggested name: "Second terminal exam" for a terminal, the type and the term otherwise; never one the year already has. */
export function planExamName(input: {
  type: string
  term: Pick<Term, 'name' | 'sequence' | 'order'> | undefined
  existing: readonly string[]
  typeLabel: string
  ordinals: readonly string[]
  joined: (type: string, term: string) => string
}): string {
  const { type, term, existing, typeLabel, ordinals, joined } = input
  const place = term ? (term.order ?? term.sequence) : 0
  const ordinal = ordinals[place - 1]
  const base = type === 'terminal' && ordinal ? `${ordinal} ${typeLabel.toLowerCase()}` : term ? joined(typeLabel, term.name) : typeLabel
  const taken = new Set(existing.map((n) => n.trim().toLowerCase()))
  if (!taken.has(base.toLowerCase())) return base
  for (let i = 2; i < 50; i++) {
    const next = `${base} (${i})`
    if (!taken.has(next.toLowerCase())) return next
  }
  return base
}

export interface PlanCourse {
  courseId: string
  courseName: string
  courseCode?: string
  grades: string[]
  /** What the routine groups by: the course's academic subject, else its name. */
  subject: string
  credits?: number
}

/** The courses papers come from: the term's course offerings when the school keeps them, else every active course with a grade. */
export function planCourses(courses: readonly CourseResponseDto[], offered: ReadonlySet<string> | null): PlanCourse[] {
  return courses
    .filter((c) => c.isActive !== false && !(c as { archived?: boolean }).archived && (c.gradeLevels?.length ?? 0) > 0 && (!offered || offered.has(c.courseId)))
    .map((c) => ({
      courseId: c.courseId,
      courseName: c.courseName,
      courseCode: c.courseCode,
      grades: [...(c.gradeLevels ?? [])],
      subject: c.academicSubject ?? c.courseName,
      credits: c.credits,
    }))
}

/** The term's offered course ids, or null when the school keeps no offerings for it (papers then come from its courses). */
export function termOfferedCourses(
  term: Pick<Term, 'id' | 'startDate' | 'endDate' | 'alsoIds'> | undefined,
  offerings: readonly { courseId: string; academicSessionId: string }[],
  sessions: readonly { academicSessionId: string; beginDate: string; endDate: string; gradingPeriodIds?: string[] }[],
): Set<string> | null {
  if (!term) return null
  const ids = new Set([term.id, ...(term.alsoIds ?? [])])
  const inTerm = new Set(
    sessions
      .filter((s) => (s.gradingPeriodIds?.length ? s.gradingPeriodIds.some((g) => ids.has(g)) : s.beginDate <= term.endDate && term.startDate <= s.endDate))
      .map((s) => s.academicSessionId),
  )
  const courseIds = new Set(offerings.filter((o) => inTerm.has(o.academicSessionId)).map((o) => o.courseId))
  return courseIds.size ? courseIds : null
}

/** Grades with at least one course, in the school's order. */
export function gradesWithCourses(courses: readonly PlanCourse[], order: readonly string[]): string[] {
  const has = new Set(courses.flatMap((c) => c.grades))
  return order.filter((g) => has.has(g))
}

/** Subjects in the order of the fullest grade's courses, then any others as they come. */
export function subjectOrder(courses: readonly PlanCourse[], grades: readonly string[]): string[] {
  const byGrade = grades.map((g) => courses.filter((c) => c.grades.includes(g)).map((c) => c.subject))
  const fullest = byGrade.reduce<string[]>((best, s) => (new Set(s).size > new Set(best).size ? s : best), [])
  const out: string[] = []
  for (const s of [...fullest, ...byGrade.flat()]) if (!out.includes(s)) out.push(s)
  return out
}

export interface PlannedPaper {
  key: string
  courseId: string
  courseName: string
  courseCode?: string
  /** The chosen grades this course is taught in: they sit the paper. */
  grades: string[]
  subject: string
  credits?: number
  date?: string
}

/** One paper per course taught in a chosen grade, dated by its subject's day. */
export function plannedPapers(courses: readonly PlanCourse[], grades: readonly string[], dayOf: Readonly<Record<string, string>>): PlannedPaper[] {
  return courses.flatMap((c) => {
    const sat = grades.filter((g) => c.grades.includes(g))
    if (sat.length === 0) return []
    return [{ key: c.courseId, courseId: c.courseId, courseName: c.courseName, courseCode: c.courseCode, grades: sat, subject: c.subject, credits: c.credits, date: dayOf[c.subject] }]
  })
}

/** Open school days from `from` on, in date order, as the calendar has them. */
export function openDays(calendar: ReadonlyMap<string, SchoolCalendarDay>, from: string, to?: string): string[] {
  return [...calendar.values()]
    .filter((d) => d.isInstructionalDay && d.date.slice(0, 10) >= from && (!to || d.date.slice(0, 10) <= to))
    .map((d) => d.date.slice(0, 10))
    .sort()
}

/** One subject per open day from the first day, in order; a subject with no day left stays unplaced. */
export function laySubjects(subjects: readonly string[], days: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {}
  subjects.forEach((s, i) => {
    if (days[i]) out[s] = days[i]
  })
  return out
}

/**
 * The first day to suggest, never before today: the term's exam window when
 * it opens today or later, else the first open day that starts a run of school
 * days (the day after a day off), at least `lead` days ahead and inside the
 * term. A term that has already ended has no day to suggest.
 */
export function suggestFirstDay(term: Pick<Term, 'startDate' | 'endDate' | 'examStartDate'> | undefined, today: string, calendar: ReadonlyMap<string, SchoolCalendarDay>, lead = 3): string | undefined {
  if (!term || term.endDate.slice(0, 10) < today) return undefined
  const window = term.examStartDate?.slice(0, 10)
  if (window && window >= today) return window
  const ahead = addDays(today, lead)
  const from = term.startDate.slice(0, 10) > ahead ? term.startDate.slice(0, 10) : ahead
  const days = openDays(calendar, from, term.endDate)
  const fresh = days.find((d) => calendar.get(addDays(d, -1))?.isInstructionalDay === false)
  return fresh ?? days[0]
}

export interface SkippedDay {
  date: string
  weekday: number
  name?: string
  reason?: string
}

/** The closed days between the first and the last paper: why no paper falls on them. */
export function skippedDays(calendar: ReadonlyMap<string, SchoolCalendarDay>, first: string | undefined, last: string | undefined): SkippedDay[] {
  if (!first || !last) return []
  const out: SkippedDay[] = []
  for (let d = first; d <= last; d = addDays(d, 1)) {
    const day = calendar.get(d)
    if (day && !day.isInstructionalDay) out.push({ date: d, weekday: new Date(toMs(d)).getUTCDay(), name: day.name, reason: day.reason })
  }
  return out
}

/** The routine's grade columns when only a few fit: the grades with the most papers, in the school's order. */
export function previewGrades(papers: readonly PlannedPaper[], grades: readonly string[], max: number): string[] {
  if (grades.length <= max) return [...grades]
  const count = (g: string) => papers.filter((p) => p.grades.includes(g)).length
  const picked = [...grades].sort((a, b) => count(b) - count(a) || grades.indexOf(a) - grades.indexOf(b)).slice(0, max)
  return grades.filter((g) => picked.includes(g))
}

/** The exam's first and last days: its papers' days. */
export function paperSpan(papers: readonly PlannedPaper[]): { first?: string; last?: string } {
  const days = papers.map((p) => p.date).filter((d): d is string => !!d).sort()
  return { first: days[0], last: days[days.length - 1] }
}
