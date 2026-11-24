import { describe, expect, it } from 'vitest'
import {
  classroomTitle,
  groupCandidates,
  matchesSearch,
  pickAll,
  placesByStudent,
  sameCourseClassrooms,
  seatsLeft,
  sharedTimeClassrooms,
  type CandidateStudent,
} from './add-students'

const DAYS = ['sun', 'mon', 'tue']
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
  { sectionId: 'rhymes', courseId: 'c-rhymes', academicYearId: 'y-2083', sectionNumber: 'Rhymes and Play', courseName: 'Rhymes', primaryTeacherId: 't3', classPeriodId: 'p2' },
  { sectionId: 'art', courseId: 'c-art', academicYearId: 'y-2083', sectionNumber: 'Art A', primaryTeacherId: 't4', classPeriodId: 'p5' },
]

const student = (id: string, over: Partial<CandidateStudent> = {}): CandidateStudent => ({
  studentId: id,
  fullName: `Student ${id}`,
  studentNumber: `DPPSW-2026-${id}`,
  currentGradeLevel: 'ECD',
  status: 'active',
  ...over,
})

describe('related classrooms', () => {
  it('finds other live classrooms of the course this year only', () => {
    expect(sameCourseClassrooms(here, sections).map((s) => s.sectionId)).toEqual(['ecd-b'])
  })

  it('finds classrooms of other courses that meet at the same period', () => {
    expect(sharedTimeClassrooms(here, sections, DAYS)).toEqual([{ section: sections[4], periodId: 'p2' }])
    expect(sharedTimeClassrooms({ ...here, classPeriodId: undefined }, sections, DAYS)).toEqual([])
  })

  it('indexes rosters by student and names classrooms the way people say them', () => {
    const places = placesByStudent([{ section: sections[1], studentIds: ['s1'] }])
    expect(places.get('s1')).toEqual({ sectionId: 'ecd-b', label: 'UKG Section B', teacherName: 'Sita Rai', periodId: undefined })
    expect(classroomTitle({ sectionNumber: 'ECD A', courseName: 'World Around Us' })).toBe('World Around Us ECD A')
  })
})

describe('groupCandidates', () => {
  const groups = groupCandidates({
    students: [
      student('ready'),
      student('alias', { currentGradeLevel: 'NUR' }),
      student('grade1', { currentGradeLevel: '1' }),
      student('here'),
      student('move'),
      student('busy'),
      student('pending', { status: 'pending' }),
      student('withdrawn', { status: 'withdrawn' }),
      student('ready'),
    ],
    courseGrades: ['ECD'],
    hereIds: new Set(['here']),
    sameCourse: new Map([['move', { sectionId: 'ecd-b', label: 'UKG Section B', teacherName: 'Sita Rai' }]]),
    busy: new Map([
      ['busy', { sectionId: 'rhymes', label: 'Rhymes and Play', periodId: 'p2' }],
      ['move', { sectionId: 'rhymes', label: 'Rhymes and Play', periodId: 'p2' }],
    ]),
  })
  const byId = new Map(groups.map((g) => [g.studentId, g]))

  it('lists only the course grades as the server matches them, once each, never someone already here', () => {
    // ECD is a band that matches only itself, as the server's grade check does.
    expect(groups.map((g) => g.studentId).sort()).toEqual(['busy', 'move', 'pending', 'ready', 'withdrawn'])
    const padded = groupCandidates({ students: [student('six', { currentGradeLevel: '06' })], courseGrades: ['6'], hereIds: new Set(), sameCourse: new Map(), busy: new Map() })
    expect(padded.map((g) => g.studentId)).toEqual(['six'])
  })

  it('puts a student of the same course under Check first as a move, ahead of a clash', () => {
    expect(byId.get('move')).toMatchObject({ group: 'check', reason: 'sameCourse', place: { label: 'UKG Section B' } })
  })

  it('puts a student busy at this period under Check first', () => {
    expect(byId.get('busy')).toMatchObject({ group: 'check', reason: 'busy', place: { periodId: 'p2' } })
  })

  it("puts students who aren't active under Can't join with their status", () => {
    expect(byId.get('pending')).toMatchObject({ group: 'cant', reason: 'pending' })
    expect(byId.get('withdrawn')).toMatchObject({ group: 'cant', reason: 'withdrawn' })
  })

  it('lists every grade when the course has none', () => {
    const all = groupCandidates({ students: [student('a'), student('b', { currentGradeLevel: '9' })], courseGrades: [], hereIds: new Set(), sameCourse: new Map(), busy: new Map() })
    expect(all).toHaveLength(2)
  })

  it('searches by name or student ID', () => {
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
