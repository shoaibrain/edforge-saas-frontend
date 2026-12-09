import { describe, expect, it } from 'vitest'
import { classPill, classesLater, sectionPill, classesToday, clockMinutes, periodsOn, studentSections, taughtStudents, type TeacherClassLike } from '../teacher-classes'

const PERIODS = [
  { periodId: 'p1', startTime: '10:00', endTime: '10:45' },
  { periodId: 'p2', startTime: '10:45', endTime: '11:30' },
  { periodId: 'p5', startTime: '14:00', endTime: '14:45' },
]
const cls = (over: Partial<TeacherClassLike> & { id: string }): TeacherClassLike => ({
  title: over.id,
  meetings: [],
  meetsToday: true,
  due: true,
  recorded: 0,
  ...over,
})
// Tuesday (2).
const TUE = 2

describe('the teacher’s day', () => {
  it('reads periods from the weekly meetings, or the one period on every day', () => {
    expect(periodsOn({ meetings: [{ dayOfWeek: 2, classPeriodId: 'p2' }, { dayOfWeek: 4, classPeriodId: 'p1' }] }, TUE)).toEqual(['p2'])
    expect(periodsOn({ meetings: [], classPeriodId: 'p5' }, TUE)).toEqual(['p5'])
  })

  it('lists today in timetable order, those it cannot time last', () => {
    const today = classesToday(
      [
        cls({ id: 'late', meetings: [{ dayOfWeek: TUE, classPeriodId: 'p5' }] }),
        cls({ id: 'untimed' }),
        cls({ id: 'first', meetings: [{ dayOfWeek: TUE, classPeriodId: 'p1' }] }),
        cls({ id: 'thursday', meetsToday: false, meetings: [{ dayOfWeek: 4, classPeriodId: 'p1' }] }),
      ],
      PERIODS,
      TUE,
    )
    expect(today.map((x) => [x.row.id, x.start])).toEqual([
      ['first', '10:00'],
      ['late', '14:00'],
      ['untimed', null],
    ])
  })

  it('keeps the rest of the week for the classes that do not meet today', () => {
    expect(classesLater([cls({ id: 'B 10' }), cls({ id: 'B 9', meetsToday: false }), cls({ id: 'A', meetsToday: false })]).map((r) => r.id)).toEqual(['A', 'B 9'])
  })

  it('says Taken once marked, Not marked once a due class has started, and nothing before', () => {
    const at = (h: number, m = 0) => h * 60 + m
    expect(classPill(cls({ id: 'a', recorded: 12 }), '14:00', at(9))).toBe('taken')
    expect(classPill(cls({ id: 'a' }), '10:45', at(11))).toBe('notTaken')
    expect(classPill(cls({ id: 'a' }), '14:00', at(11))).toBeNull()
    // The timetable cannot say when: a due class with no marks is not marked.
    expect(classPill(cls({ id: 'a' }), null, at(8))).toBe('notTaken')
    // Not due under the school's register policy, or the day not known.
    expect(classPill(cls({ id: 'a', due: false }), '10:00', at(11))).toBeNull()
    expect(classPill(cls({ id: 'a', recorded: null }), '10:00', at(11))).toBeNull()
  })

  it('reads the clock in the school’s zone', () => {
    // 06:20 UTC is 12:05 in Kathmandu.
    expect(clockMinutes('Asia/Kathmandu', new Date('2026-12-01T06:20:00Z'))).toBe(12 * 60 + 5)
  })
})

describe('the teacher’s students', () => {
  it('puts their class-teacher section first and leaves out its subject classes', () => {
    const out = studentSections([
      { id: 'maths-8a', sectionKey: '8|A', classTeacher: false },
      { id: 'sci-7b', sectionKey: '7|B', classTeacher: false },
      { id: 'reg-7b', sectionKey: '7|B', classTeacher: true },
      { id: 'sci-9b', sectionKey: '9|B', classTeacher: false },
    ])
    expect(out.map((c) => c.id)).toEqual(['reg-7b', 'maths-8a', 'sci-9b'])
  })

  it('lists a class in roll order, those without a roll last, and says who is away today', () => {
    const out = taughtStudents(
      'reg-7b',
      [
        { studentId: 's10', studentName: 'Student Ten', rollNumber: '10' },
        { studentId: 'sx', studentName: 'Student Late' },
        { studentId: 's2', studentName: 'Student Two', rollNumber: '2' },
        { studentId: 's3', studentName: 'Student Three', rollNumber: '3' },
      ],
      [
        { studentId: 's2', status: 'absent' },
        { studentId: 's3', status: 'excused' },
        { studentId: 's10', status: 'late' },
      ],
    )
    expect(out.map((s) => [s.studentId, s.roll, s.absent])).toEqual([
      ['s2', '2', true],
      ['s3', '3', true],
      ['s10', '10', false],
      ['sx', null, false],
    ])
    expect(out[0]?.key).toBe('reg-7b:s2')
    // No marks read: nobody is said to be away.
    expect(taughtStudents('c', [{ studentId: 'a', studentName: 'A' }], undefined)[0]?.absent).toBe(false)
  })
})

describe('a class’s pill from its grade section (#1611 T-1)', () => {
  const started = 11 * 60
  it('takes the section’s day when the overview names no policy, or a once-a-day one', () => {
    expect(sectionPill(null, { recorded: 30 }, false, '10:00', started)).toBe('taken')
    expect(sectionPill(null, { recorded: 30 }, false, '10:00', started, 'daily_presence')).toBe('taken')
    expect(sectionPill(null, { recorded: 0 }, true, '10:00', started, 'daily_presence')).toBe('notTaken')
  })

  it('never lets the section stand in for the class under a per-classroom policy', () => {
    expect(sectionPill(null, { recorded: 30 }, false, '10:00', started, 'per_section_granular')).toBeNull()
    expect(sectionPill(null, { recorded: 0 }, true, '10:00', started, 'per_section_granular')).toBeNull()
    expect(sectionPill('notTaken', { recorded: 30 }, true, '10:00', started, 'per_section_granular')).toBe('notTaken')
  })
})
