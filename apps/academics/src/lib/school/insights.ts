/**
 * Gradebook insights: classwork marks so far this term, built from each
 * classroom's own grades with the school's default policy. Not the term
 * result (that comes from exams and result cards).
 *
 * - Each student counts once: their classwork average is the mean of their
 *   term marks across the classrooms shown.
 * - Blanks are left out; classrooms with no marks yet are in no number.
 * - While pre-primary is not judged (acadPrePrimaryUnjudged), pre-primary
 *   students (by their own grade) are shown without pass, fail or a letter.
 */
import { buildColumns, buildMarkRows, type ProgressGrade, type ProgressRosterEntry } from '../progress'
import type { ClassroomRow } from './classrooms'
import { isPrePrimary, letterBands, letterFor, roundPercent, type PolicyLike } from './policy'

export interface InsightsBook {
  roster: readonly (ProgressRosterEntry & { currentGradeLevel?: string })[]
  grades: readonly ProgressGrade[]
}

export interface InsightsPolicy extends PolicyLike {
  categoryWeights?: readonly { categoryId: string; categoryName: string; weight?: number | null }[]
}

export interface StudentMark {
  studentId: string
  name: string
  grade: string
  average: number
  prePrimary: boolean
  classroomIds: string[]
}

export interface ZeroStudent {
  studentId: string
  name: string
  classroomId: string
  classroomTitle: string
  assessments: number
}

export interface Insights {
  students: StudentMark[]
  totalStudents: number
  classroomsWithMarks: number
  noMarksClassrooms: number
  noMarksSeats: number
  blanks: number
  blankClassrooms: number
  average: number | null
  /** Pre-primary students among those with marks. */
  prePrimaryCount: number
  belowPass: StudentMark[]
  zero: ZeroStudent[]
  /** How many judged students each letter has. */
  letters: { letter: string; min: number; max: number; passing: boolean; count: number }[]
  byGrade: { grade: string; average: number; count: number; prePrimary: boolean }[]
  gradesWithoutMarks: string[]
  byCategory: { categoryId: string; name: string; weight: number | null; average: number | null; assessments: number }[]
  byCourse: { courseId: string; name: string; code: string; prePrimary: boolean; classrooms: number; withMarks: number; students: number; average: number | null; belowPass: number | null }[]
  blankList: { classroomId: string; title: string; items: { name: string; blanks: number }[]; total: number }[]
}

const mean = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

export function buildInsights(input: {
  rows: readonly ClassroomRow[]
  books: ReadonlyMap<string, InsightsBook>
  policy: InsightsPolicy | null
  passMark: number | null
  courseId?: string | null
  gradeOrder: (grades: string[]) => string[]
  prePrimaryUnjudged: boolean
}): Insights {
  const { books, policy, passMark } = input
  const unjudged = (grade: string | undefined) => input.prePrimaryUnjudged && isPrePrimary(grade)
  const rows = input.rows.filter((r) => r.isActive && (!input.courseId || r.courseId === input.courseId))
  const rule = policy?.roundingRule ?? 'nearest'

  const perStudent = new Map<string, { name: string; grade: string; marks: number[]; classroomIds: string[] }>()
  const rosterIds = new Set<string>()
  const zero: ZeroStudent[] = []
  const blankList: Insights['blankList'] = []
  const categoryMarks = new Map<string, { sum: number; n: number; ids: Set<string> }>()
  const byCourse = new Map<string, Insights['byCourse'][number] & { studentIds: Set<string>; marks: number[] }>()
  let classroomsWithMarks = 0
  let noMarksSeats = 0
  let blanks = 0

  for (const r of rows) {
    const book = books.get(r.id)
    const course = byCourse.get(r.courseId ?? '') ?? {
      courseId: r.courseId ?? '',
      name: r.courseName,
      code: r.courseCode,
      prePrimary: r.prePrimary,
      classrooms: 0,
      withMarks: 0,
      students: 0,
      average: null,
      belowPass: null,
      studentIds: new Set<string>(),
      marks: [],
    }
    course.classrooms += 1
    course.students += r.enrolled
    byCourse.set(course.courseId, course)
    if (!book) continue
    for (const s of book.roster) rosterIds.add(s.studentId)
    const columns = buildColumns(book.grades, new Set())
    if (columns.length === 0) {
      noMarksSeats += r.enrolled
      continue
    }
    classroomsWithMarks += 1
    const gradeOf = new Map(book.roster.map((s) => [s.studentId, s.currentGradeLevel ?? '']))
    const markRows = buildMarkRows({ roster: book.roster, grades: book.grades, columns, passMark: null }).filter((m) => !m.left)
    const classroomBlanks: { name: string; blanks: number }[] = []

    for (const m of markRows) {
      if (m.term) {
        const s = perStudent.get(m.studentId) ?? { name: m.name, grade: gradeOf.get(m.studentId) ?? '', marks: [], classroomIds: [] }
        s.marks.push(m.term.percent)
        s.classroomIds.push(r.id)
        perStudent.set(m.studentId, s)
        course.studentIds.add(m.studentId)
        course.marks.push(m.term.percent)
      }
      if (columns.length >= 2 && columns.every((c) => {
        const cell = m.cells[c.id]
        return cell?.kind === 'mark' && cell.earned === 0
      })) {
        zero.push({ studentId: m.studentId, name: m.name, classroomId: r.id, classroomTitle: r.title, assessments: columns.length })
      }
    }
    for (const c of columns) {
      const blank = markRows.filter((m) => m.cells[c.id]?.kind === 'blank').length
      if (blank > 0) classroomBlanks.push({ name: c.name, blanks: blank })
      const key = c.categoryId ?? ''
      const agg = categoryMarks.get(key) ?? { sum: 0, n: 0, ids: new Set<string>() }
      agg.ids.add(c.id)
      for (const m of markRows) {
        const cell = m.cells[c.id]
        if (cell?.kind === 'mark' && cell.possible > 0) {
          agg.sum += (cell.earned / cell.possible) * 100
          agg.n += 1
        } else if (cell?.kind === 'missing') {
          agg.n += 1
        }
      }
      categoryMarks.set(key, agg)
    }
    const total = classroomBlanks.reduce((n, b) => n + b.blanks, 0)
    blanks += total
    if (total > 0) blankList.push({ classroomId: r.id, title: r.title, items: classroomBlanks, total })
  }

  const students: StudentMark[] = [...perStudent].map(([studentId, s]) => ({
    studentId,
    name: s.name,
    grade: s.grade,
    average: Math.round((mean(s.marks) ?? 0) * 10) / 10,
    prePrimary: unjudged(s.grade),
    classroomIds: s.classroomIds,
  }))
  const judged = students.filter((s) => !s.prePrimary)

  const bandCounts = new Map<string, number>()
  for (const s of judged) {
    const band = letterFor(s.average, policy)
    if (band) bandCounts.set(band.letter, (bandCounts.get(band.letter) ?? 0) + 1)
  }
  const letters = letterBands(policy).map((b) => ({ letter: b.letter, min: b.min, max: b.max, passing: b.passing, count: bandCounts.get(b.letter) ?? 0 }))

  const gradeGroups = new Map<string, number[]>()
  for (const s of students) gradeGroups.set(s.grade, [...(gradeGroups.get(s.grade) ?? []), s.average])
  const shownGrades = new Set(rows.flatMap((r) => r.grades))
  const byGrade = input
    .gradeOrder([...gradeGroups.keys()])
    .map((grade) => ({ grade, average: roundPercent(mean(gradeGroups.get(grade) ?? []) ?? 0, rule), count: gradeGroups.get(grade)?.length ?? 0, prePrimary: unjudged(grade) }))
  const gradesWithoutMarks = input.gradeOrder([...shownGrades].filter((g) => !gradeGroups.has(g)))

  const weights = policy?.categoryWeights ?? []
  const byCategory = [
    ...weights.map((w) => ({ categoryId: w.categoryId, name: w.categoryName, weight: typeof w.weight === 'number' ? w.weight : null })),
    ...(categoryMarks.has('') ? [{ categoryId: '', name: '', weight: null }] : []),
  ].map((c) => {
    const agg = categoryMarks.get(c.categoryId)
    return { ...c, average: agg && agg.n > 0 ? Math.round((agg.sum / agg.n) * 10) / 10 : null, assessments: agg?.ids.size ?? 0 }
  })

  const courses = [...byCourse.values()].map(({ studentIds, marks, ...c }) => {
    const avg = mean(marks)
    const judgedHere = [...studentIds].filter((id) => !unjudged(perStudent.get(id)?.grade))
    return {
      ...c,
      withMarks: studentIds.size,
      average: avg === null ? null : Math.round(avg * 10) / 10,
      belowPass: c.prePrimary || passMark === null ? null : judgedHere.filter((id) => (mean(perStudent.get(id)?.marks ?? []) ?? 100) < passMark).length,
    }
  })

  return {
    students,
    totalStudents: rosterIds.size,
    classroomsWithMarks,
    noMarksClassrooms: rows.filter((r) => books.has(r.id)).length - classroomsWithMarks,
    noMarksSeats,
    blanks,
    blankClassrooms: blankList.length,
    average: (() => {
      const m = mean(students.map((s) => s.average))
      return m === null ? null : Math.round(m * 10) / 10
    })(),
    prePrimaryCount: students.length - judged.length,
    belowPass: passMark === null ? [] : judged.filter((s) => s.average < passMark).sort((a, b) => a.average - b.average),
    zero,
    letters,
    byGrade,
    gradesWithoutMarks,
    byCategory,
    byCourse: courses.sort((a, b) => a.name.localeCompare(b.name)),
    blankList: blankList.sort((a, b) => b.total - a.total),
  }
}
