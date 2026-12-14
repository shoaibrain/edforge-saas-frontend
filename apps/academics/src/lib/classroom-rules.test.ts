import { describe, expect, it } from 'vitest'
import {
  busyCells,
  capacityIssues,
  clashesIn,
  classroomTakingIdentifier,
  duplicateStaff,
  fromSectionMeetings,
  identifierPrefix,
  identifiersInUse,
  isVagueIdentifier,
  meetingsOf,
  meetingsVsCourse,
  nextIdentifier,
  singlePeriodEveryDay,
  suggestIdentifier,
  suggestMeetings,
  teacherLoad,
  toSectionMeetings,
  toSectionStaff,
  yearTakesClassrooms,
  type ClassroomDraft,
  type SectionLike,
} from './classroom-rules'

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri']
const Y = 'year-2083'

const section = (over: Partial<SectionLike>): SectionLike => ({
  sectionId: 's',
  courseId: 'math7',
  academicYearId: Y,
  sectionNumber: 'A',
  courseName: 'Maths',
  primaryTeacherId: 't-sharma',
  isActive: true,
  ...over,
})

const draft = (over: Partial<ClassroomDraft> = {}): ClassroomDraft => ({
  courseId: 'sci7',
  academicYearId: Y,
  staffIds: ['t-sharma'],
  locationId: 'room-204',
  meetings: [],
  ...over,
})

describe('nextIdentifier', () => {
  it('continues the letters after a shared prefix', () => {
    expect(nextIdentifier(['6A', '6B'])).toBe('6C')
    expect(nextIdentifier(['A', 'B', 'D'])).toBe('C')
    expect(nextIdentifier(['7a'])).toBe('7B')
  })

  it('continues numbers, and goes past Z', () => {
    expect(nextIdentifier(['1', '2'])).toBe('3')
    expect(nextIdentifier(Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i)))).toBe('AA')
  })

  it('starts at A, or at the prefix the page passes', () => {
    expect(nextIdentifier([])).toBe('A')
    expect(nextIdentifier([], '8')).toBe('8A')
    expect(nextIdentifier(['8A'], '8')).toBe('8B')
  })
})

describe('identifier in use', () => {
  const sections = [
    section({ sectionId: 'a', sectionNumber: '10' }),
    section({ sectionId: 'b', sectionNumber: '7B', isActive: false }),
    section({ sectionId: 'c', sectionNumber: '7C', academicYearId: 'year-2082' }),
    section({ sectionId: 'd', sectionNumber: '7D', courseId: 'sci7' }),
  ]

  it('matches exactly, not by prefix as the server does today', () => {
    expect(classroomTakingIdentifier('1', sections, 'math7', Y)).toBeUndefined()
    expect(classroomTakingIdentifier(' 10 ', sections, 'math7', Y)?.sectionId).toBe('a')
  })

  it('ignores closed classrooms, other years and other courses', () => {
    expect(classroomTakingIdentifier('7b', sections, 'math7', Y)).toBeUndefined()
    expect(classroomTakingIdentifier('7C', sections, 'math7', Y)).toBeUndefined()
    expect(classroomTakingIdentifier('7D', sections, 'math7', Y)).toBeUndefined()
  })

  it('never counts the classroom being edited', () => {
    expect(classroomTakingIdentifier('10', sections, 'math7', Y, 'a')).toBeUndefined()
    expect(identifiersInUse(sections, 'math7', Y)).toEqual(['10'])
    expect(identifiersInUse(sections, 'math7', Y, 'a')).toEqual([])
    expect(identifiersInUse(sections, undefined, Y)).toEqual([])
  })
})

describe('meetingsOf', () => {
  it('reads a single stored period as every school day', () => {
    expect(meetingsOf(section({ classPeriodId: 'p3' }), ['sun', 'mon'])).toEqual([
      { dayId: 'sun', periodId: 'p3' },
      { dayId: 'mon', periodId: 'p3' },
    ])
    expect(meetingsOf(section({}), DAYS)).toEqual([])
  })

  it('prefers stored meetings, numbered from Sunday', () => {
    const meetings = [{ dayOfWeek: 2, classPeriodId: 'p1' }]
    expect(meetingsOf(section({ classPeriodId: 'p3', meetings }), DAYS)).toEqual([{ dayId: 'tue', periodId: 'p1' }])
  })
})

describe('meetings and staff for the server', () => {
  it('numbers days from Sunday both ways and drops what it cannot place', () => {
    const week = [{ dayId: 'sun', periodId: 'p1' }, { dayId: 'fri', periodId: 'p2' }, { dayId: 'someday', periodId: 'p3' }]
    expect(toSectionMeetings(week)).toEqual([{ dayOfWeek: 0, classPeriodId: 'p1' }, { dayOfWeek: 5, classPeriodId: 'p2' }])
    expect(fromSectionMeetings([{ dayOfWeek: 6, classPeriodId: 'p4' }, { dayOfWeek: 9, classPeriodId: 'p5' }])).toEqual([{ dayId: 'sat', periodId: 'p4' }])
  })

  it('lists the teacher of record first, then each co-teacher in their position', () => {
    expect(
      toSectionStaff('t-lead', [
        { staffId: 't-a', role: 'SupportTeacher' },
        { staffId: '', role: 'AssistantTeacher' },
        { staffId: 't-b', role: 'SubstituteTeacher' },
      ]),
    ).toEqual([
      { staffId: 't-lead', classroomPosition: 'TeacherOfRecord' },
      { staffId: 't-a', classroomPosition: 'SupportTeacher' },
      { staffId: 't-b', classroomPosition: 'SubstituteTeacher' },
    ])
  })
})

describe('busyCells and clashesIn', () => {
  const sections = [
    section({ sectionId: 'math-8a', sectionNumber: '8A', primaryTeacherId: 't-sharma', meetings: [{ dayOfWeek: 0, classPeriodId: 'p3' }] }),
    section({
      sectionId: 'nep-7b',
      sectionNumber: '7B',
      courseName: 'Nepali',
      primaryTeacherId: 't-other',
      coTeacherIds: ['t-gurung'],
      locationId: 'room-204',
      meetings: [{ dayOfWeek: 2, classPeriodId: 'p5' }],
    }),
    section({ sectionId: 'closed', primaryTeacherId: 't-sharma', isActive: false, classPeriodId: 'p1' }),
    section({ sectionId: 'last-year', primaryTeacherId: 't-sharma', academicYearId: 'year-2082', classPeriodId: 'p1' }),
    section({ sectionId: 'term-2', primaryTeacherId: 't-sharma', termId: 'term-2', classPeriodId: 'p2' }),
  ]

  it('finds the teacher and room busy cells of live classrooms running at the same time', () => {
    const busy = busyCells(draft({ staffIds: ['t-sharma', 't-gurung'], termId: 'term-1' }), sections, DAYS)
    expect(busy).toEqual([
      { dayId: 'sun', periodId: 'p3', reason: 'teacher', label: '8A Maths', sectionId: 'math-8a', staffId: 't-sharma', leads: true },
      { dayId: 'tue', periodId: 'p5', reason: 'teacher', label: '7B Nepali', sectionId: 'nep-7b', staffId: 't-gurung', leads: false },
      { dayId: 'tue', periodId: 'p5', reason: 'room', label: '7B Nepali', sectionId: 'nep-7b' },
    ])
  })

  it('counts a classroom in another term as busy when the draft has no term', () => {
    const busy = busyCells(draft(), sections, DAYS)
    expect(busy.filter((b) => b.sectionId === 'term-2')).toHaveLength(DAYS.length)
  })

  it('never clashes with itself on edit', () => {
    const busy = busyCells(draft({ sectionId: 'math-8a', termId: 'term-1' }), sections, DAYS)
    expect(busy.some((b) => b.sectionId === 'math-8a')).toBe(false)
  })

  it('keeps only the busy cells the draft placed a meeting in', () => {
    const busy = busyCells(draft({ termId: 'term-1' }), sections, DAYS)
    expect(clashesIn([{ dayId: 'tue', periodId: 'p5' }, { dayId: 'mon', periodId: 'p1' }], busy)).toEqual([
      { dayId: 'tue', periodId: 'p5', reason: 'room', label: '7B Nepali', sectionId: 'nep-7b' },
    ])
  })
})

describe('capacity, meetings and load', () => {
  it('blocks capacity under enrollment and warns over room seats', () => {
    expect(capacityIssues(30, 32)).toEqual({ belowEnrollment: true, overRoomSeats: false })
    expect(capacityIssues(35, 0, 30)).toEqual({ belowEnrollment: false, overRoomSeats: true })
    expect(capacityIssues(30, 28, 30)).toEqual({ belowEnrollment: false, overRoomSeats: false })
    expect(capacityIssues(35, 0, 0)).toEqual({ belowEnrollment: false, overRoomSeats: false })
  })

  it('compares placed meetings with the course', () => {
    expect(meetingsVsCourse(4, 6)).toBe('under')
    expect(meetingsVsCourse(6, 6)).toBe('match')
    expect(meetingsVsCourse(7, 6)).toBe('over')
    expect(meetingsVsCourse(3)).toBeNull()
  })

  it('adds the draft to the teacher’s other classrooms this year', () => {
    const sections = [
      section({ sectionId: 'x', classPeriodId: 'p1' }),
      section({ sectionId: 'y', primaryTeacherId: 't-other', coTeacherIds: ['t-sharma'], meetings: [{ dayOfWeek: 0, classPeriodId: 'p2' }] }),
      section({ sectionId: 'z', classPeriodId: 'p4', isActive: false }),
    ]
    const d = draft({ meetings: [{ dayId: 'mon', periodId: 'p5' }, { dayId: 'tue', periodId: 'p5' }] })
    expect(teacherLoad('t-sharma', d, sections, DAYS)).toBe(6 + 1 + 2)
    expect(teacherLoad('t-other', d, sections, DAYS)).toBe(1)
    expect(teacherLoad('t-sharma', { ...d, sectionId: 'x' }, sections, DAYS)).toBe(1 + 2)
  })
})

describe('duplicateStaff and yearTakesClassrooms', () => {
  it('flags the teacher of record listed again, and repeated co-teachers', () => {
    expect(duplicateStaff('a', ['b', 'a'])).toEqual(['a'])
    expect(duplicateStaff('a', ['b', 'c', 'b'])).toEqual(['b'])
    expect(duplicateStaff(undefined, ['b', ''])).toEqual([])
  })

  it('accepts planning and active years, as the server does', () => {
    expect(yearTakesClassrooms('planning')).toBe(true)
    expect(yearTakesClassrooms('active')).toBe(true)
    expect(yearTakesClassrooms('completed')).toBe(false)
    expect(yearTakesClassrooms('archived')).toBe(false)
  })
})

describe('singlePeriodEveryDay', () => {
  const every = (p: string) => DAYS.map((dayId) => ({ dayId, periodId: p }))

  it('returns the period when the week is that period every school day', () => {
    expect(singlePeriodEveryDay(every('p3'), DAYS)).toBe('p3')
  })

  it('returns nothing for any other week', () => {
    expect(singlePeriodEveryDay([], DAYS)).toBeUndefined()
    expect(singlePeriodEveryDay(every('p3').slice(1), DAYS)).toBeUndefined()
    expect(singlePeriodEveryDay([...every('p3').slice(1), { dayId: 'sun', periodId: 'p4' }], DAYS)).toBeUndefined()
    expect(singlePeriodEveryDay([...every('p3').slice(1), { dayId: 'mon', periodId: 'p3' }], DAYS)).toBeUndefined()
  })
})

describe('suggestMeetings', () => {
  const periods = ['p1', 'p2', 'p3']

  it('fills one period a day, earliest first, skipping busy cells', () => {
    const busy = [{ dayId: 'sun', periodId: 'p1' }]
    expect(suggestMeetings([], 3, DAYS, periods, busy)).toEqual([
      { dayId: 'mon', periodId: 'p1' },
      { dayId: 'tue', periodId: 'p1' },
      { dayId: 'wed', periodId: 'p1' },
    ])
    expect(suggestMeetings([], 6, DAYS, periods, busy)).toContainEqual({ dayId: 'sun', periodId: 'p2' })
  })

  it('keeps what is placed and doubles up a day only when it must', () => {
    const placed = [{ dayId: 'sun', periodId: 'p3' }]
    const out = suggestMeetings(placed, 8, ['sun', 'mon'], periods, [])
    expect(out[0]).toEqual(placed[0])
    expect(out).toHaveLength(6)
    expect(suggestMeetings(placed, 1, DAYS, periods, [])).toEqual(placed)
  })
})

describe('identifierPrefix', () => {
  it('names the grade and course for a one-grade course', () => {
    expect(nextIdentifier([], identifierPrefix('Science', ['7']))).toBe('Grade 7 Science A')
    expect(identifierPrefix('English', ['LKG'])).toBe('LKG English ')
    expect(identifierPrefix('Science 7', ['7'])).toBe('Science 7 ')
  })

  it('drops the course name when it would not fit 20 characters', () => {
    expect(identifierPrefix('Opt. Mathematics', ['9'])).toBe('Grade 9 ')
  })

  it('uses the course name, or the grade span, for a course across grades', () => {
    expect(identifierPrefix('English', ['6', '7', '8'])).toBe('English ')
    expect(identifierPrefix('Health, Physical & Creative Arts', ['9', '10'])).toBe('Grade 9–10 ')
    expect(identifierPrefix(undefined, [])).toBe('')
  })
})

describe('isVagueIdentifier', () => {
  it('flags identifiers nobody can place on a report', () => {
    for (const id of ['A', '7', '6B', 'Class 5', 'section b', 'Grade 7']) expect(isVagueIdentifier(id), id).toBe(true)
    for (const id of ['Grade 7 Science A', '7A Science', 'Grade 10 Section A']) expect(isVagueIdentifier(id), id).toBe(false)
  })
})

describe('suggestIdentifier', () => {
  it('follows the course pattern when it reads clearly', () => {
    expect(suggestIdentifier(['Grade 10 Section A'], 'Health', ['9', '10'])).toBe('Grade 10 Section B')
  })

  it('switches to a descriptive identifier instead of a vague one', () => {
    expect(suggestIdentifier(['7A'], 'Science', ['7'])).toBe('Grade 7 Science A')
    expect(suggestIdentifier([], 'English', ['6', '7', '8'])).toBe('English A')
  })
})
