/**
 * Academics on an upright phone (#756 §6.2, P5): the rules behind the
 * overview's Classes tile and "Attendance by grade" (A1), and the admin's
 * Classes list (A2). Pure, so each rule is unit-tested.
 *
 * A school's classrooms are subject classrooms ("Science 7B"). The phone
 * lists grade sections ("7 B") instead (C-2): the classrooms of one grade that
 * share a section identifier, whatever their subject. A grade section is
 * taken today once one of its classrooms has every student marked: under a
 * once-a-day policy the first classroom to mark sets the day for its students. Seats are never
 * summed: a student sits in every subject of their section, so the section
 * has as many students as its fullest classroom.
 *
 * "Not marked" is said only where it is known (A-1, §11): the day's overview
 * answered, it is a school day, and the section or grade has no marks.
 *
 * The policy comes from the server when the overview names it
 * (`effectiveMode`, #1611 T-1). Under `per_section_granular` every meeting
 * classroom keeps its own register, so a section is marked only once each of
 * its classrooms due today has marks. Under `daily_presence`, and when the
 * overview does not name a policy, the first classroom to mark sets the day.
 */

import { isTaken } from './school/attendance'

/** The school's attendance policy, as the day's overview names it. */
export type AttendanceMode = 'daily_presence' | 'per_section_granular'

/** A classroom as the phone's Classes list reads it. */
export interface ClassroomRow {
  id: string
  /** The classroom's own name ("Science 7B"). */
  title: string
  /** The course name ("Science"). */
  subject: string
  /** The section identifier the school gave it ("7B", "A", "UKG Section B"). */
  identifier: string
  /** The course's first grade code ("7"); '' when the course has none. */
  grade: string
  /** Every grade of the course, in the school's order, when it spans more than one (`namedGrade`). */
  grades?: readonly string[]
  /** The teacher of record's name. */
  teacher: string
  /** The teacher of record's staff id. */
  teacherId: string
  students: number
  /** Students marked today; null while the day's overview is unknown. */
  recorded: number | null
  /** Students recorded as attending today, when the overview counts them (`presentCount`). */
  present?: number
  /** Meets on the school's today, and the school is open. */
  meetsToday: boolean
  /** Due to take attendance today: it meets, and the server's register policy expects it. */
  due: boolean
  /** Meets on another day of the week. */
  meetsLater: boolean
  /** Keeps the school's daily register. */
  register: boolean
  /** The person teaches it. */
  mine: boolean
}

export type DayState = 'taken' | 'notTaken' | null

export interface GradeSection {
  key: string
  /** '' for a classroom whose course has no grade: it stands alone, under its own name. */
  grade: string
  letter: string
  /** Set when the section stands for one classroom with no grade. */
  title?: string
  /** The classroom a tap opens: the register classroom, else the one holding today's marks, else the first. */
  openId: string
  /**
   * The class teacher: the register classroom's teacher of record, else the
   * one teacher who teaches all of its classrooms; null when that is not known.
   */
  classTeacher: string | null
  /** The class teacher's staff id, by the same rule. */
  classTeacherId: string | null
  /** Every teacher of its classrooms, for search. */
  teachers: string[]
  /** Its classrooms. */
  classroomIds: string[]
  students: number
  /** The most students marked today in any of its classrooms; null while unknown. */
  recorded: number | null
  /**
   * Students recorded as attending today in the classroom holding the
   * section's marks (the one `recorded` counts), when the overview counts
   * them. Never summed over its classrooms: they share their students.
   */
  present?: number
  meetsToday: boolean
  due: boolean
  meetsLater: boolean
  today: DayState
}

const QUOTES = /['"‘’“”`]/g
const SEPARATORS = /^[\s\-_./:·]+/

/**
 * The section's letter from a classroom's identifier, without its grade:
 * "7B" → "B", "UKG Section B" → "B", "5 A" → "A", "A" → "A", "10" → "".
 * The course name is dropped too when the school wrote it in ("Science 7 A"),
 * and so is the grade's name in any language it is shown in (`gradeNames`:
 * "Nursery A" and "नर्सरी A" under NUR → "A", as "NUR A" is).
 */
export function sectionLetter(identifier: string, grade: string, subject = '', gradeNames: readonly string[] = []): string {
  let s = identifier.replace(QUOTES, ' ').trim()
  const strip = (prefix: string): boolean => {
    if (!prefix || !s.toUpperCase().startsWith(prefix.toUpperCase())) return false
    const rest = s.slice(prefix.length)
    // "10" is not grade "1" with section "0".
    if (/\d$/.test(prefix) && /^\d/.test(rest)) return false
    s = rest.replace(SEPARATORS, '')
    return true
  }
  strip(subject.trim())
  // The longest name first, so "Lower KG" goes before a name it starts with.
  for (const name of [...gradeNames].sort((a, b) => b.length - a.length)) if (strip(name.trim())) break
  s = s.replace(/^(grade|class)\b[\s.:-]*/i, '')
  strip(grade.trim())
  s = s.replace(/^(section|sec)\b[\s.:-]*/i, '')
  return s.trim().replace(/\s+/g, ' ').toUpperCase()
}

/**
 * The grade a classroom of a course that spans several grades belongs to:
 * the one its identifier names ("10 Section A" under a 9–10 course is grade
 * 10, by its code or any of its names), else the course's first grade. So
 * the identifier's grade is never read as the section's letter ("9 10 A").
 */
export function namedGrade(identifier: string, grades: readonly string[], subject = '', gradeNames: (grade: string) => readonly string[] = () => []): string {
  const bare = sectionLetter(identifier, '', subject)
  return grades.find((g) => sectionLetter(identifier, g, subject, gradeNames(g)) !== bare) ?? grades[0] ?? ''
}

/**
 * The day state of a set of classrooms (S3-02, one rule with classroomToday):
 * every student on the roster marked → taken; otherwise, when one is due
 * today, not marked. Without a roster size any mark counts as taken.
 */
export function dayState(recorded: number | null, due: boolean, students?: number): DayState {
  if (recorded === null) return null
  if (students === undefined ? recorded > 0 : isTaken({ studentCount: students, recordedCount: recorded })) return 'taken'
  return due || recorded > 0 ? 'notTaken' : null
}

/**
 * A grade section's day. Under `per_section_granular` a classroom due today
 * with no marks keeps the section "not taken", whatever its other
 * classrooms have; otherwise as `dayState`.
 */
function sectionDay(rows: readonly ClassroomRow[], recorded: number | null, due: boolean, mode: AttendanceMode | undefined): DayState {
  if (mode === 'per_section_granular' && recorded !== null && rows.some((r) => r.due && r.recorded === 0)) return 'notTaken'
  // Taken once one of its classrooms has every student on its own roster marked.
  const full = rows.find((r) => r.recorded !== null && isTaken({ studentCount: r.students, recordedCount: r.recorded }))
  return full ? 'taken' : dayState(recorded, due, Number.POSITIVE_INFINITY)
}

/**
 * The grade sections of a year's classrooms, in grade order (`gradeRank`),
 * then by letter. A classroom whose course has no grade stands alone.
 * `gradeNames` gives a grade's display names, so a section written with the
 * grade's name joins the one written with its code.
 */
export function gradeSections(
  rows: readonly ClassroomRow[],
  gradeRank: (grade: string) => number,
  gradeNames: (grade: string) => readonly string[] = () => [],
  mode?: AttendanceMode,
): GradeSection[] {
  const groups = new Map<string, { grade: string; letter: string; rows: ClassroomRow[] }>()
  for (const r of rows) {
    const grade = r.grades && r.grades.length > 1 ? namedGrade(r.identifier, r.grades, r.subject, gradeNames) : r.grade
    const letter = grade ? sectionLetter(r.identifier, grade, r.subject, gradeNames(grade)) : ''
    const key = grade ? `${grade}|${letter}` : `?|${r.id}`
    const group = groups.get(key) ?? { grade, letter, rows: [] }
    group.rows.push(r)
    groups.set(key, group)
  }
  const byTitle = (a: ClassroomRow, b: ClassroomRow) => a.title.localeCompare(b.title, undefined, { numeric: true })
  const out: GradeSection[] = []
  for (const [key, g] of groups) {
    const rows = [...g.rows].sort(byTitle)
    const known = rows.filter((r) => r.recorded !== null)
    const recorded = known.length > 0 ? Math.max(...known.map((r) => r.recorded as number)) : null
    const due = rows.some((r) => r.due)
    const register = rows.find((r) => r.register)
    const marked = [...rows].sort((a, b) => (b.recorded ?? 0) - (a.recorded ?? 0))[0]
    const holder = marked && (marked.recorded ?? 0) > 0 ? marked : undefined
    const open = register ?? holder ?? rows[0]
    const teachers = [...new Set(rows.map((r) => r.teacher).filter(Boolean))]
    const teacherIds = [...new Set(rows.map((r) => r.teacherId))]
    const sole = !register && teacherIds.length === 1 && !!teacherIds[0] ? rows[0] : null
    const lead = register ?? sole
    const students = Math.max(...rows.map((r) => r.students))
    out.push({
      key,
      grade: g.grade,
      letter: g.letter,
      ...(g.grade ? {} : { title: rows[0].title }),
      openId: open.id,
      classTeacher: lead?.teacher || null,
      classTeacherId: lead?.teacherId || null,
      teachers,
      classroomIds: rows.map((r) => r.id),
      students,
      recorded,
      ...(holder?.present !== undefined && { present: holder.present }),
      meetsToday: rows.some((r) => r.meetsToday),
      due,
      meetsLater: rows.some((r) => r.meetsLater),
      today: sectionDay(rows, recorded, due, mode),
    })
  }
  const rank = (s: GradeSection) => (s.grade ? gradeRank(s.grade) : Number.MAX_SAFE_INTEGER)
  return out.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      a.grade.localeCompare(b.grade, undefined, { numeric: true }) ||
      (a.title ?? a.letter).localeCompare(b.title ?? b.letter, undefined, { numeric: true }),
  )
}

/** The admin's Classes in two parts (A2): not marked yet first, then marked today; the rest when the day is not known. */
export function classesByDay(sections: readonly GradeSection[]): { notMarked: GradeSection[]; marked: GradeSection[]; other: GradeSection[] } {
  return {
    notMarked: sections.filter((s) => s.today === 'notTaken'),
    marked: sections.filter((s) => s.today === 'taken'),
    other: sections.filter((s) => s.today === null),
  }
}

// ---------------------------------------------------------------------------
// Attendance by grade (A-1)
// ---------------------------------------------------------------------------

/** A grade's row in the day's summary (`todaySummary.byGradeLevel`). */
export interface GradeTally {
  total: number
  present: number
  absent: number
  rate: number
  /** Students of the grade with a mark today; 0 means none yet (#1612 B6). Absent on older servers. */
  recordedCount?: number
}

export type GradeDay =
  /** Share present among the students marked, a whole percent. */
  | { grade: string; state: 'rate'; rate: number }
  /** Known to have no marks today. */
  | { grade: string; state: 'notTaken' }

/**
 * Each grade's attendance today, in the school's grade order. A grade is
 * listed when it has students or appears in the day's summary. Its share
 * present is over the students marked (present and absent), never over
 * everyone enrolled, so a half-marked grade does not read as poor attendance.
 * A grade with no present or absent mark is "Not taken" (never 0 %) only
 * when one of its sections is due today and none has marks. Otherwise it has
 * no figure today and is left out: on a day the school is closed, when none
 * of its sections is due (or it has no classroom), and when its sections
 * have marks the summary did not count by grade.
 *
 * Whether a grade has marks is the server's word when the summary gives it
 * (`recordedCount`): above 0 it is marked, 0 it has none, whatever its
 * sections say. Only without it are the sections' marks the guess.
 */
export function attendanceByGrade(input: {
  grades: readonly string[]
  enrolled: Readonly<Record<string, number>> | null
  byGrade: Readonly<Record<string, GradeTally>> | undefined
  sections: readonly GradeSection[]
  schoolDay: boolean
}): GradeDay[] {
  const byGrade = input.byGrade ?? {}
  const listed = input.grades.filter((g) => (input.enrolled?.[g] ?? 0) > 0 || byGrade[g] !== undefined)
  return listed.flatMap((grade): GradeDay[] => {
    const tally = byGrade[grade]
    const recorded = tally?.recordedCount
    const counted = tally ? tally.present + tally.absent : 0
    if (counted > 0 && recorded !== 0) return [{ grade, state: 'rate', rate: wholeShare(tally.present, counted) }]
    const own = input.sections.filter((s) => s.grade === grade)
    // Any marks at all: a grade part way through is not "not marked".
    const marked = recorded !== undefined ? recorded > 0 : own.some((s) => (s.recorded ?? 0) > 0)
    if (!input.schoolDay || marked || !own.some((s) => s.due)) return []
    return [{ grade, state: 'notTaken' }]
  })
}

/** A whole percent that never rounds up to 100 or down to 0. */
function wholeShare(part: number, whole: number): number {
  if (whole <= 0) return 0
  const rate = (part / whole) * 100
  const n = Math.round(rate)
  if (n >= 100 && rate < 100) return 99
  if (n <= 0 && rate > 0) return 1
  return Math.min(100, Math.max(0, n))
}
