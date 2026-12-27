import { describe, expect, it } from 'vitest'
import type { TimetablePeriodDto } from '@edforge/types/scheduling'
import { classesOf, type Classroom } from '../school/classes'
import { dayPlan, daySentence, shortSubject } from '../school/model'

const room = (sectionId: string, gradeLevel: string, sectionNumber: string, courseId: string): Classroom => ({
  sectionId,
  gradeLevel,
  sectionNumber,
  courseId,
  courseName: courseId,
})
const names = (rooms: Classroom[]) => [...classesOf(rooms, new Map()).values()].map((c) => c.name)

describe('which class a classroom belongs to', () => {
  it('is its grade and section letter', () => {
    expect(names([room('1', '10', '10', 'English'), room('2', '10', '10', 'Science')])).toEqual(['10', '10'])
    expect(names([room('1', '8', '8A', 'English'), room('2', '8', '8 B', 'English')])).toEqual(['8 A', '8 B'])
  })

  it('does not read a different code on every subject as sections', () => {
    expect(names([room('1', '10', 'ENG', 'English'), room('2', '10', 'MAT', 'Math'), room('3', '10', 'SCI', 'Science')])).toEqual(['10', '10', '10'])
  })

  it('keeps subject codes as one class when a classroom is recorded twice', () => {
    const rooms = [room('1', '10', 'ENG', 'English'), room('2', '10', 'ENG', 'English'), room('3', '10', 'MAT', 'Math'), room('4', '10', 'SCI', 'Science')]
    expect(new Set(names(rooms))).toEqual(new Set(['10']))
  })

  it('keeps single-letter sections a teacher sees one course of', () => {
    expect(names([room('1', '8', '8A', 'English'), room('2', '8', '8B', 'Science'), room('3', '8', '8C', 'Social')])).toEqual(['8 A', '8 B', '8 C'])
  })

  it('takes the grade from the course where the classroom has none', () => {
    const rooms = [{ sectionId: '1', courseId: 'c', sectionNumber: '6' }]
    expect(classesOf(rooms, new Map([['c', ['6']]])).get('1')).toEqual({ grade: '6', name: '6' })
  })
})

const row = (sectionId: string, courseName: string, staffId: string, over: Partial<TimetablePeriodDto> = {}): TimetablePeriodDto => ({
  order: 1,
  classPeriodId: 'p1',
  periodName: 'Period 1',
  startTime: '09:00',
  endTime: '09:45',
  sectionId,
  sectionName: `${courseName} ${sectionId}`,
  courseName,
  room: null,
  staff: [{ staffId, role: 'primary' }],
  cover: null,
  attendanceTaken: null,
  ...over,
})
const classes = new Map(
  [
    ['a', '9'],
    ['b', '9'],
    ['c', '10'],
  ].map(([id, grade]) => [id, { grade, name: grade }]),
)

describe('one row per class', () => {
  it('puts a split period in one cell', () => {
    const plan = dayPlan([row('a', 'Computer', 't1'), row('b', 'Optional Mathematics', 't2')], [], [], classes)
    expect(plan.classes).toHaveLength(1)
    expect(plan.classes[0].lessons[0]?.subject).toBe('Computer / Optional Mathematics')
    expect(plan.clashes).toEqual([])
  })

  it('does not call one lesson recorded twice a clash', () => {
    const twice = dayPlan([row('a', 'Science', 't'), row('b', 'Science', 't')], [], [], classes)
    const together = dayPlan([row('a', 'Science', 't', { room: 'Hall' }), row('c', 'Science', 't', { room: 'Hall' })], [], [], classes)
    expect([twice.clashes, together.clashes]).toEqual([[], []])
  })

  it('counts several clashes in one line', () => {
    const plan = dayPlan(
      [row('a', 'Science', 't'), row('c', 'Science', 't'), row('a', 'Math', 'u', { classPeriodId: 'p2', order: 2 }), row('c', 'Math', 'u', { classPeriodId: 'p2', order: 2 })],
      [],
      [],
      classes,
    )
    expect(daySentence(plan, 'Sunday')).toBe('Sundays: 2 classes, 4 lessons. 2 teacher clashes. Every other lesson is as planned.')
  })

  it('shortens a subject for its cell', () => {
    expect(shortSubject('Compulsory English (HMG)')).toBe('English')
  })
})
