import { describe, expect, it } from 'vitest'
import { candidatesFrom, matchesSearch, pickAll, sameCourseClassrooms, seatsLeft } from './add-students'
import { classroomTitle } from './classroom-title'
import type { SectionEligibleStudent } from '../types/wave1'

const here = {
  sectionId: 'ecd-a',
  courseId: 'c-ecd',
  academicYearId: 'y-2083',
  sectionNumber: 'ECD A',
  courseName: 'World Around Us',
  primaryTeacherId: 't1',
  classPeriodId: 'p2',
}
const sections = [
  here,
  { sectionId: 'ecd-b', courseId: 'c-ecd', academicYearId: 'y-2083', sectionNumber: 'UKG Section B', courseName: 'World Around Us', sectionName: 'UKG Section B', primaryTeacherId: 't2', primaryTeacherName: 'Sita Rai', classPeriodId: 'p4' },
  { sectionId: 'ecd-old', courseId: 'c-ecd', academicYearId: 'y-2082', sectionNumber: 'ECD A', primaryTeacherId: 't2', classPeriodId: 'p2' },
  { sectionId: 'ecd-closed', courseId: 'c-ecd', academicYearId: 'y-2083', sectionNumber: 'ECD C', primaryTeacherId: 't2', classPeriodId: 'p1', isActive: false },
]

describe('related classrooms', () => {
  it('finds other live classrooms of the course this year only', () => {
    expect(sameCourseClassrooms(here, sections).map((s) => s.sectionId)).toEqual(['ecd-b'])
  })

  it('names classrooms the way people say them', () => {
    expect(classroomTitle({ sectionNumber: 'ECD A', courseName: 'World Around Us' })).toBe('World Around Us ECD A')
  })
})

describe('candidatesFrom', () => {
  const s = (id: string, over: Partial<SectionEligibleStudent> = {}): SectionEligibleStudent => ({
    studentId: id,
    studentName: `Student ${id}`,
    studentNumber: `DPPSW-2026-${id}`,
    currentGradeLevel: 'ECD',
    enrollmentStatus: 'enrolled',
    eligible: true,
    ...over,
  })
  const places: Record<string, { label: string; teacherName?: string }> = {
    'ecd-b': { label: 'UKG Section B', teacherName: 'Sita Rai' },
    rhymes: { label: 'Rhymes and Play' },
  }
  const groups = candidatesFrom(
    [
      s('ready'),
      s('move', { eligible: false, reason: 'SECTION_COURSE_ALREADY_TAKEN', meta: { sectionId: 'ecd-b' } }),
      s('busy', { eligible: false, reason: 'SECTION_STUDENT_CLASH', meta: { sectionId: 'rhymes', dayOfWeek: 1, classPeriodId: 'p2' } }),
      s('inactive', { eligible: false, reason: 'STUDENT_NOT_ACTIVE' }),
      s('withdrawn', { eligible: false, reason: 'STUDENT_NOT_ENROLLED_FOR_YEAR', enrollmentStatus: 'withdrawn' }),
      s('none', { eligible: false, reason: 'STUDENT_NOT_ENROLLED_FOR_YEAR', enrollmentStatus: 'enrolled' }),
      s('nameless', { studentName: undefined }),
    ],
    (id) => places[id],
  )
  const byId = new Map(groups.map((g) => [g.studentId, g]))

  it('offers the students the server says can join', () => {
    expect(byId.get('ready')).toMatchObject({ group: 'ready', name: 'Student ready', number: 'DPPSW-2026-ready', grade: 'ECD' })
    expect(byId.get('nameless')).toMatchObject({ group: 'ready', name: 'DPPSW-2026-nameless' })
  })

  it('puts a student of the same course under Check first as a move, naming the other classroom', () => {
    expect(byId.get('move')).toMatchObject({
      group: 'check',
      reason: 'sameCourse',
      place: { sectionId: 'ecd-b', label: 'UKG Section B', teacherName: 'Sita Rai' },
    })
  })

  it('puts a student busy at this time under Check first, with the shared period', () => {
    expect(byId.get('busy')).toMatchObject({ group: 'check', reason: 'busy', place: { sectionId: 'rhymes', label: 'Rhymes and Play', periodId: 'p2' } })
  })

  it("puts students who can't join under Can't join with the reason", () => {
    expect(byId.get('inactive')).toMatchObject({ group: 'cant', reason: 'inactive' })
    expect(byId.get('withdrawn')).toMatchObject({ group: 'cant', reason: 'withdrawn' })
    expect(byId.get('none')).toMatchObject({ group: 'cant', reason: 'notEnrolled' })
  })

  it('sorts by name and searches by name or student ID', () => {
    expect(groups.map((g) => g.name)).toEqual([...groups.map((g) => g.name)].sort((a, b) => a.localeCompare(b)))
    expect(matchesSearch({ name: 'Pratima Rai', number: 'DPPSW-2026-00301' }, '00301')).toBe(true)
    expect(matchesSearch({ name: 'Pratima Rai', number: 'DPPSW-2026-00301' }, 'pratima')).toBe(true)
    expect(matchesSearch({ name: 'Pratima Rai', number: 'DPPSW-2026-00301' }, 'sujal')).toBe(false)
  })
})

describe('seats and Select all', () => {
  it('counts free seats, unlimited without a capacity', () => {
    expect(seatsLeft(30, 28)).toBe(2)
    expect(seatsLeft(30, 31)).toBe(0)
    expect(seatsLeft(undefined, 5)).toBe(Number.POSITIVE_INFINITY)
  })

  it('selects all, or only the first that fit, then clears', () => {
    const ids = ['a', 'b', 'c']
    expect(pickAll(ids, new Set(), 10)).toMatchObject({ mode: 'all', count: 3 })
    const first = pickAll(ids, new Set(), 2)
    expect(first).toMatchObject({ mode: 'first', count: 2 })
    expect([...first.next]).toEqual(['a', 'b'])
    expect(pickAll(ids, new Set(['a', 'b']), 2)).toMatchObject({ mode: 'clear', count: 2 })
  })
})
