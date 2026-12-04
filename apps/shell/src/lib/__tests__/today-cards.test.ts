import { describe, expect, it } from 'vitest'
import {
  attendanceCard,
  attendanceMode,
  classesLeft,
  classesToday,
  examResultsReady,
  needsYouRows,
  overdueInvoices,
  todayDeck,
  wholePercent,
  type AttendanceInput,
  type TodaySection,
} from '../today-cards'

const grade = (id: string, isComplete: boolean): TodaySection => ({ sectionId: id, name: id, isComplete, keepsDailyRegister: true })
const subject = (id: string, isComplete: boolean): TodaySection => ({ sectionId: id, name: id, isComplete, keepsDailyRegister: false })

const ready = (over: Partial<AttendanceInput> = {}): AttendanceInput => ({
  status: 'ready',
  yearMissing: false,
  classroomsInYear: 40,
  sections: [grade('6 B', false), grade('7 B', true)],
  students: { marked: 561, enrolled: 610, rate: 92 },
  mode: 'per_section_granular',
  ...over,
})

describe('the attendance policy, without a request', () => {
  it("takes the school's own setting first, else the archetype's default", () => {
    expect(attendanceMode('daily_presence', 'GENERIC')).toBe('daily_presence')
    expect(attendanceMode(undefined, 'PABSON')).toBe('daily_presence')
    expect(attendanceMode(null, 'GENERIC')).toBe('per_section_granular')
    expect(attendanceMode('nonsense', null)).toBe('per_section_granular')
  })
})

describe('one denominator per figure (T-1)', () => {
  const sections = [grade('7 A', true), grade('7 B', false), subject('7 Science', false), subject('7 Maths', false)]

  it('a per-period school counts every classroom expected today', () => {
    expect(classesToday(sections, 'per_section_granular')).toMatchObject({ taken: 1, total: 4 })
  })

  it('a once-a-day school counts only the classrooms that keep the daily register, never its subject classes', () => {
    const count = classesToday(sections, 'daily_presence')
    expect(count).toMatchObject({ taken: 1, total: 2 })
    expect(count?.notMarked.map((c) => c.name)).toEqual(['7 B'])
  })

  it('a once-a-day school with no register classroom marked has no class count, rather than the subject classes', () => {
    expect(classesToday([subject('7 Science', false)], 'daily_presence')).toBeNull()
  })
})

describe('the attendance card', () => {
  it('is open with the students and the classes, and the button names the classes left (T-3)', () => {
    const card = attendanceCard(ready())
    expect(card).toMatchObject({ state: 'open', students: { marked: 561, enrolled: 610 }, classes: { taken: 1, total: 2 } })
    expect(classesLeft(card)).toBe(1)
  })

  it('names no classes on the button when all are marked or the count is unknown', () => {
    expect(classesLeft(attendanceCard(ready({ sections: [grade('7 B', true)] })))).toBeNull()
    expect(classesLeft(attendanceCard(ready({ mode: 'daily_presence', sections: [subject('7 Science', false)] })))).toBeNull()
  })

  it('a school setting up says so before anything else: no year, then no classrooms', () => {
    expect(attendanceCard(ready({ yearMissing: true, status: 'loading' }))).toEqual({ state: 'no_year' })
    expect(attendanceCard(ready({ classroomsInYear: 0, status: 'failed' }))).toEqual({ state: 'no_classes' })
  })

  it('loading, refused or failed, a holiday, and a day with no classroom due', () => {
    expect(attendanceCard(ready({ status: 'loading' }))).toEqual({ state: 'loading' })
    expect(attendanceCard(ready({ status: 'refused' }))).toEqual({ state: 'unavailable' })
    expect(attendanceCard(ready({ status: 'no_school' }))).toEqual({ state: 'no_school' })
    expect(attendanceCard(ready({ sections: [], students: { marked: 0, enrolled: 610, rate: null } }))).toEqual({ state: 'quiet' })
  })
})

describe('whole percentages', () => {
  it('never round up to 100 or down to 0', () => {
    expect(wholePercent(91.6)).toBe(92)
    expect(wholePercent(99.6)).toBe(99)
    expect(wholePercent(100)).toBe(100)
    expect(wholePercent(0.2)).toBe(1)
    expect(wholePercent(0)).toBe(0)
  })
})

describe('the card row per role (boards T1 to T4)', () => {
  const attendance = attendanceCard(ready())

  it('the admin: attendance, fees, sign-ins, exams; a card without data is left out and the rest keep their order', () => {
    const all = todayDeck('admin', { attendance, feesToday: { collected: 184500, payments: 23 }, staffCantSignIn: 6, examResults: { count: 2, exam: 'Term 3' } })
    expect(all.map((c) => c.id)).toEqual(['attendance', 'fees', 'signIns', 'exams'])
    const some = todayDeck('admin', { attendance, feesToday: { collected: 0, payments: 0 }, staffCantSignIn: 0, examResults: { count: 2, exam: null } })
    expect(some.map((c) => c.id)).toEqual(['attendance', 'exams'])
  })

  it('the principal: attendance, the classes not marked, exams', () => {
    const deck = todayDeck('principal', { attendance, examResults: { count: 1, exam: 'Term 3' }, staffAway: null, comingUp: null })
    expect(deck.map((c) => c.id)).toEqual(['attendance', 'notMarked', 'exams'])
    expect(deck[1]).toMatchObject({ classes: [{ name: '6 B' }] })
  })

  it('the teacher: up next, then their day once the timetable is known', () => {
    expect(todayDeck('teacher', { upNext: { state: 'done' }, yourDay: { classes: 5, nextFree: '13:15', lastEnd: '14:45' } }).map((c) => c.id)).toEqual(['upNext', 'yourDay'])
    expect(todayDeck('teacher', { upNext: { state: 'loading' }, yourDay: null }).map((c) => c.id)).toEqual(['upNext'])
  })

  it('the accountant: take a payment, collected, overdue', () => {
    const deck = todayDeck('accountant', {
      takePayment: { state: 'ready', payments: 23 },
      collectedToday: { amount: 184500, payments: 23 },
      overdue: { amount: 840000, invoices: 46, over30: 6 },
      dueThisWeek: null,
    })
    expect(deck.map((c) => c.id)).toEqual(['takePayment', 'collected', 'overdue'])
  })

  it('the brand card always leads, even with nothing else to show (an empty school)', () => {
    expect(todayDeck('admin', { attendance: { state: 'no_classes' } })).toEqual([{ id: 'attendance', card: { state: 'no_classes' } }])
    expect(todayDeck('accountant', {})).toEqual([{ id: 'takePayment', card: { state: 'loading' } }])
  })
})

describe('Needs you, one line each (T-4)', () => {
  it('the admin: classes, sign-ins, exam results; zero or unknown rows are left out', () => {
    expect(needsYouRows('admin', { classesNotMarked: 2, staffCantSignIn: 6, examResults: 2, overdueAccounts: null }).map((r) => r.id)).toEqual(['classes', 'signIns', 'examResults'])
    expect(needsYouRows('admin', { classesNotMarked: null, staffCantSignIn: 0, examResults: undefined })).toEqual([])
  })

  it('the principal orders exam results before sign-ins', () => {
    expect(needsYouRows('principal', { classesNotMarked: 2, staffCantSignIn: 6, examResults: 2 }).map((r) => r.id)).toEqual(['classes', 'examResults', 'signIns'])
  })

  it('a teacher sees up to two classes by name, more as one count', () => {
    const two = [{ sectionId: 'a', name: '7 B' }, { sectionId: 'b', name: '8 A' }]
    expect(needsYouRows('teacher', { myClassesNotMarked: two })).toEqual([
      { id: 'classAttendance', sectionId: 'a', name: '7 B' },
      { id: 'classAttendance', sectionId: 'b', name: '8 A' },
    ])
    expect(needsYouRows('teacher', { myClassesNotMarked: [...two, { sectionId: 'c', name: '9 A' }] })).toEqual([{ id: 'classes', count: 3, mine: true }])
  })

  it('the accountant: the invoices not issued yet', () => {
    expect(needsYouRows('accountant', { draftInvoices: 12, overdueAccounts: null })).toEqual([{ id: 'draftInvoices', count: 12 }])
  })
})

describe('exams and money', () => {
  it('results ready to publish are closed exams with generated results; one exam is named', () => {
    const exams = [
      { examName: 'Term 3', status: 'closed', resultGenerationStatus: 'generated' },
      { examName: 'Term 3', status: 'closed', resultGenerationStatus: 'pending' },
      { examName: 'Unit test', status: 'published', resultGenerationStatus: 'generated' },
    ]
    expect(examResultsReady(exams)).toEqual({ count: 1, exam: 'Term 3' })
    expect(examResultsReady([...exams, { examName: 'Unit 2', status: 'closed', resultGenerationStatus: 'generated' }])).toEqual({ count: 2, exam: null })
  })

  it('overdue invoices and those more than 30 days overdue, from the aging buckets', () => {
    const aging = [
      { minDays: 0, count: 400 },
      { minDays: 1, count: 30 },
      { minDays: 31, count: 10 },
      { minDays: 61, count: 6 },
    ]
    expect(overdueInvoices(aging)).toEqual({ invoices: 46, over30: 16 })
  })
})
