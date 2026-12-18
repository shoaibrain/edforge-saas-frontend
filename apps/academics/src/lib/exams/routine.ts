/**
 * The exam's routine (AC-12): its papers by the day they are sat, each with
 * the grades that sit it, the time and the full marks, in the school's
 * calendar and the reader's language. Papers with no day yet are kept apart.
 */
import type { CourseResponseDto, ExamCourseResponseDto } from '@aibrains/shared-types'
import { bsMonthName, bsOf, localDigits, weekdayName } from '@edforge/date-utils'
import { sittingGrades, sittingOf } from './papers'
import { dayParts } from './exam-list'

export interface RoutinePaper {
  examCourseId: string
  subject: string
  grades: string[]
  date?: string
  startTime?: string
  endTime?: string
  maxMarks: number
}

interface RoutineDay {
  date: string
  papers: RoutinePaper[]
}

export interface Routine {
  days: RoutineDay[]
  undated: RoutinePaper[]
  /** Grades with at least one paper. */
  grades: string[]
}

/** The papers by day, each day's papers in the school's grade order and then by subject. */
export function examRoutine(
  papers: readonly ExamCourseResponseDto[],
  courses: readonly CourseResponseDto[],
  examGrades: readonly string[],
  gradeOrder: readonly string[],
): Routine {
  const rank = (g: string | undefined) => {
    const i = g === undefined ? -1 : gradeOrder.indexOf(g)
    return i < 0 ? Number.MAX_SAFE_INTEGER : i
  }
  const rows: RoutinePaper[] = papers.map((p) => {
    const course = courses.find((c) => c.courseId === p.courseId)
    const s = sittingOf(p)
    return {
      examCourseId: p.examCourseId,
      subject: course?.courseName ?? p.courseName ?? p.courseCode ?? '',
      grades: sittingGrades(course?.gradeLevels ?? [], examGrades),
      maxMarks: p.maxMarks,
      ...(s.sittingDate && { date: s.sittingDate }),
      ...(s.startTime && { startTime: s.startTime }),
      ...(s.endTime && { endTime: s.endTime }),
    }
  })
  const order = (a: RoutinePaper, b: RoutinePaper) =>
    rank(a.grades[0]) - rank(b.grades[0]) || (a.startTime ?? '').localeCompare(b.startTime ?? '') || a.subject.localeCompare(b.subject)
  const byDay = new Map<string, RoutinePaper[]>()
  const undated: RoutinePaper[] = []
  for (const r of rows) {
    if (!r.date) undated.push(r)
    else byDay.set(r.date, [...(byDay.get(r.date) ?? []), r])
  }
  const days = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, ps]) => ({ date, papers: ps.sort(order) }))
  const grades = [...new Set(rows.flatMap((r) => r.grades))].sort((a, b) => rank(a) - rank(b))
  return { days, undated: undated.sort(order), grades }
}

interface DayHead {
  weekday: string
  short: string
  /** "5 Poush · 20 December" on Bikram Sambat, "December 20" otherwise. */
  date: string
  day: string
  month: string
}

const adLong = (iso: string, lang: string, withDay: boolean) =>
  new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-US', { month: 'long', ...(withDay ? { day: 'numeric' } : {}), timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))

/** A routine day's head in the Shell form: the weekday, then the school's date with the Gregorian one beside it. */
export function dayHead(iso: string, calendar: string | null | undefined, lang: string): DayHead {
  const wd = new Date(`${iso}T00:00:00Z`).getUTCDay()
  const parts = dayParts(iso, calendar, lang)
  const bs = calendar === 'bikram_sambat' ? bsOf(iso) : null
  const d = Number(iso.slice(8, 10))
  const ad = `${localDigits(d, lang)} ${adLong(iso, lang, false)}`
  return {
    weekday: weekdayName(wd, lang),
    short: weekdayName(wd, lang, 'short'),
    date: bs ? `${localDigits(bs.day, lang)} ${bsMonthName(bs.month, lang)} · ${ad}` : adLong(iso, lang, true),
    day: parts.day,
    month: bs ? bsMonthName(bs.month, lang) : parts.month,
  }
}

/** "10:00 AM" from "10:00", in the reader's language. */
export function clockLabel(hhmm: string, lang: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  return new Intl.DateTimeFormat(lang === 'ne' ? 'ne-NP' : 'en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, 0, 1, h ?? 0, m ?? 0)))
}

interface DaySpan {
  from: string
  to: string
  /** The month both ends share; absent when the span crosses a month. */
  month?: string
  fromMonth: string
  toMonth: string
}

/** The two ends of an exam for "5 to 12 Poush" or "28 Mangsir to 3 Poush". */
export function daySpan(start: string, end: string, calendar: string | null | undefined, lang: string): DaySpan {
  const a = dayParts(start, calendar, lang)
  const b = dayParts(end, calendar, lang)
  return { from: a.day, to: b.day, fromMonth: a.month, toMonth: b.month, ...(a.month === b.month ? { month: a.month } : {}) }
}
