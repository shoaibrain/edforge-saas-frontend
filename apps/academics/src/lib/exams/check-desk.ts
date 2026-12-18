/**
 * Check marks (AC-10, `exams/check-marks.html`): every paper of an exam by
 * class, read off what is served: the enrolments of each class, and each
 * paper's saved marks. A cell is "in" when every student of the class has a
 * mark (or is exempt), "some" while marks are going in, "none" before the
 * first one. Checked / sent back have no server state yet, so they are not
 * modelled.
 */
import type { CourseResponseDto, EnrollmentResponseDto, ExamCourseResponseDto } from '@aibrains/shared-types'

type CellState = 'in' | 'some' | 'none'

export interface CheckCell {
  paper: ExamCourseResponseDto
  grade: string
  sectionId: string | null
  expected: number
  entered: number
  state: CellState
}

export interface CheckRow {
  key: string
  grade: string
  sectionId: string | null
  /** The section's own name ("A") when the grade has more than one class. */
  section: string | null
  cells: ReadonlyArray<CheckCell | null>
}

export interface CheckDesk {
  subjects: string[]
  rows: CheckRow[]
  total: number
  in: number
  some: number
  none: number
  /** Classes with a paper that has no mark yet, for a reminder. */
  waitingSections: string[]
}

interface Input {
  papers: readonly ExamCourseResponseDto[]
  courses: readonly CourseResponseDto[]
  grades: readonly string[]
  gradeOrder: readonly string[]
  enrollments: readonly EnrollmentResponseDto[]
  sectionNames: ReadonlyMap<string, string>
  /** Saved marks by paper, then by enrolment. */
  scores: ReadonlyMap<string, ReadonlyMap<string, unknown>> | undefined
}

const stateOf = (entered: number, expected: number): CellState => (entered === 0 ? 'none' : entered >= expected ? 'in' : 'some')

export function checkDesk({ papers, courses, grades, gradeOrder, enrollments, sectionNames, scores }: Input): CheckDesk {
  const subjectOf = (p: ExamCourseResponseDto) => courses.find((c) => c.courseId === p.courseId)?.courseName ?? p.courseName ?? p.courseCode ?? ''
  const gradeOf = (p: ExamCourseResponseDto) => courses.find((c) => c.courseId === p.courseId)?.gradeLevels ?? []
  const subjects = [...new Set(papers.map(subjectOf))]
  const rank = (g: string) => (gradeOrder.indexOf(g) < 0 ? gradeOrder.length : gradeOrder.indexOf(g))
  const sitting = [...grades].sort((a, b) => rank(a) - rank(b))

  const rows: CheckRow[] = []
  for (const grade of sitting) {
    const kids = enrollments.filter((e) => e.gradeLevel === grade && e.status !== 'withdrawn')
    const groups = new Map<string | null, EnrollmentResponseDto[]>()
    for (const e of kids) groups.set(e.sectionId ?? null, [...(groups.get(e.sectionId ?? null) ?? []), e])
    const ordered = [...groups.entries()].sort(([a], [b]) => (sectionNames.get(a ?? '') ?? '').localeCompare(sectionNames.get(b ?? '') ?? ''))
    for (const [sectionId, members] of ordered) {
      const ids = new Set(members.map((m) => m.enrollmentId))
      const cells = subjects.map((subject): CheckCell | null => {
        const paper = papers.find((p) => subjectOf(p) === subject && (gradeOf(p).length === 0 || gradeOf(p).includes(grade)))
        if (!paper) return null
        const saved = scores?.get(paper.examCourseId)
        const entered = saved ? [...ids].filter((id) => saved.has(id)).length : 0
        return { paper, grade, sectionId, expected: members.length, entered, state: stateOf(entered, members.length) }
      })
      rows.push({ key: `${grade}:${sectionId ?? ''}`, grade, sectionId, section: groups.size > 1 && sectionId ? (sectionNames.get(sectionId) ?? null) : null, cells })
    }
  }
  const all = rows.flatMap((r) => r.cells.filter((c): c is CheckCell => c !== null))
  const waiting = new Set(all.filter((c) => c.state === 'none' && c.sectionId).map((c) => c.sectionId as string))
  return {
    subjects,
    rows,
    total: all.length,
    in: all.filter((c) => c.state === 'in').length,
    some: all.filter((c) => c.state === 'some').length,
    none: all.filter((c) => c.state === 'none').length,
    waitingSections: [...waiting],
  }
}
