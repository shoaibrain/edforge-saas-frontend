import { describe, expect, it } from 'vitest'
import {
  attendanceCard,
  attendanceMode,
  cashBankSplit,
  classesLeft,
  classesToday,
  dueWeekOf,
  effectiveAttendanceMode,
  examResultsReady,
  needsYouRows,
  upcomingOf,
  todayDeck,
  wholePercent,
  type AttendanceInput,
  type TodaySection,
  comingUpOf,
  staffAwayOf,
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

  it("prefers the overview's effectiveMode when sent, else the inferred mode", () => {
    expect(effectiveAttendanceMode('daily_presence', 'per_section_granular')).toBe('daily_presence')
    expect(effectiveAttendanceMode('per_section_granular', 'daily_presence')).toBe('per_section_granular')
    expect(effectiveAttendanceMode(undefined, 'daily_presence')).toBe('daily_presence')
    expect(effectiveAttendanceMode('per_period', 'per_section_granular')).toBe('per_section_granular')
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

  it("the wide band puts the principal's fees today where the phone names the classes not marked, and drops Coming up (P-1)", () => {
    const fees = { collected: 110700, payments: 11 }
    expect(todayDeck('principal', { attendance, feesToday: fees, examResults: { count: 2, exam: null } }, { wide: true }).map((c) => c.id)).toEqual(['attendance', 'fees', 'exams'])
    expect(todayDeck('admin', { attendance, feesToday: fees, staffCantSignIn: 3, comingUp: { date: '2026-12-08', title: 'Meeting' } }, { wide: true }).map((c) => c.id)).toEqual(['attendance', 'fees', 'signIns'])
    expect(todayDeck('teacher', { upNext: { state: 'done' } }, { wide: true }).map((c) => c.id)).toEqual(['upNext'])
  })

  it('the teacher: up next, then their day once the timetable is known', () => {
    expect(todayDeck('teacher', { upNext: { state: 'done' }, yourDay: { classes: 5, nextFree: '13:15', lastEnd: '14:45' } }).map((c) => c.id)).toEqual(['upNext', 'yourDay'])
    expect(todayDeck('teacher', { upNext: { state: 'loading' }, yourDay: null }).map((c) => c.id)).toEqual(['upNext'])
  })

  it('the accountant: take a payment, collected, overdue', () => {
    const deck = todayDeck('accountant', {
      takePayment: { state: 'ready', payments: 23 },
      collectedToday: { amount: 184500, payments: 23 },
      overdue: { amount: 840000, invoices: 46, accountsOver30: 6 },
      dueThisWeek: null,
    })
    expect(deck.map((c) => c.id)).toEqual(['takePayment', 'collected', 'overdue'])
  })

  it('the accountant: due this week, from the summary, only with money due', () => {
    const due = dueWeekOf({ from: '2026-12-05', to: '2026-12-11', count: 14, accountCount: 12, amount: 96000 })
    expect(due).toEqual({ amount: 96000, invoices: 14, accounts: 12 })
    const deck = todayDeck('accountant', { takePayment: { state: 'ready', payments: 0 }, dueThisWeek: due })
    expect(deck.at(-1)).toEqual({ id: 'dueWeek', amount: 96000, invoices: 14, accounts: 12 })
    expect(dueWeekOf(undefined)).toBeNull()
    const none = dueWeekOf({ from: '2026-12-05', to: '2026-12-11', count: 0, accountCount: 0, amount: 0 })
    expect(todayDeck('accountant', { takePayment: { state: 'ready', payments: 0 }, dueThisWeek: none }).map((c) => c.id)).toEqual(['takePayment'])
  })

  it('the brand card always leads, even with nothing else to show (an empty school)', () => {
    expect(todayDeck('admin', { attendance: { state: 'no_classes' } })).toEqual([{ id: 'attendance', card: { state: 'no_classes' } }])
    expect(todayDeck('accountant', {})).toEqual([{ id: 'takePayment', card: { state: 'loading' } }])
  })
})

describe('Needs you, one line each (T-4)', () => {
  it('the admin: classes, sign-ins, accounts overdue, exam results; zero or unknown rows are left out', () => {
    expect(needsYouRows('admin', { classesNotMarked: 2, staffCantSignIn: 6, overdueAccounts: 4, examResults: 2 }).map((r) => r.id)).toEqual(['classes', 'signIns', 'overdueAccounts', 'examResults'])
    expect(needsYouRows('admin', { classesNotMarked: 2, staffCantSignIn: 6, examResults: 2, overdueAccounts: null }).map((r) => r.id)).toEqual(['classes', 'signIns', 'examResults'])
    expect(needsYouRows('admin', { classesNotMarked: null, staffCantSignIn: 0, examResults: undefined })).toEqual([])
  })

  it('the principal orders exam results before sign-ins', () => {
    expect(needsYouRows('principal', { classesNotMarked: 2, staffCantSignIn: 6, examResults: 2 }).map((r) => r.id)).toEqual(['classes', 'examResults', 'signIns'])
  })

  it('setup problems come first for a principal and after the getting-started row for an admin (FE#1050)', () => {
    expect(needsYouRows('principal', { classesNotMarked: 2, setupProblems: 3 })).toEqual([{ id: 'setupProblems', count: 3 }, { id: 'classes', count: 2, mine: false }])
    expect(needsYouRows('admin', { setup: { done: 1, total: 4, href: '/x' }, setupProblems: 1 }).map((r) => r.id)).toEqual(['setup', 'setupProblems'])
    expect(needsYouRows('admin', { setupProblems: 0 })).toEqual([])
    expect(needsYouRows('teacher', { setupProblems: 3 })).toEqual([])
  })

  it('a teacher sees up to two classes by name, more as one count', () => {
    const two = [{ sectionId: 'a', name: '7 B' }, { sectionId: 'b', name: '8 A' }]
    expect(needsYouRows('teacher', { myClassesNotMarked: two })).toEqual([
      { id: 'classAttendance', sectionId: 'a', name: '7 B' },
      { id: 'classAttendance', sectionId: 'b', name: '8 A' },
    ])
    expect(needsYouRows('teacher', { myClassesNotMarked: [...two, { sectionId: 'c', name: '9 A' }] })).toEqual([{ id: 'classes', count: 3, mine: true }])
  })

  it('the accountant: accounts more than 30 days overdue, then the invoices not issued yet', () => {
    expect(needsYouRows('accountant', { draftInvoices: 12, overdueAccounts: null })).toEqual([{ id: 'draftInvoices', count: 12 }])
    expect(needsYouRows('accountant', { draftInvoices: 12, overdueAccounts: 5 })).toEqual([
      { id: 'overdueAccounts', count: 5 },
      { id: 'draftInvoices', count: 12 },
    ])
    expect(needsYouRows('accountant', { overdueAccounts: 0 })).toEqual([])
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
    expect(
      examResultsReady([
        { examName: 'Term 1', status: 'closed', resultGenerationStatus: 'generated', resultCardsDraftCount: 12 },
        { examName: 'Term 2', status: 'closed', resultGenerationStatus: 'generated', resultCardsDraftCount: 0 },
        { examName: 'Term 3', status: 'closed', resultGenerationStatus: 'generated', resultCardsDraftCount: 5 },
      ]),
    ).toEqual({ count: 2, exam: null })
  })

})

describe('the cash and bank split of today’s collection (T4, #1611)', () => {
  const today = '2026-12-07'
  const day = (byMethod: Record<string, number>, date = today) => ({ date, byMethod })

  it('cash is cash; bank is every other gateway', () => {
    expect(cashBankSplit(day({ cash: 112000, bank_transfer: 50000, cheque: 22500 }), today, 184500)).toEqual({ cash: 112000, bank: 72500 })
    expect(cashBankSplit(day({ cash: 1000.1, esewa: 200.2 }), today, 1200.3)).toEqual({ cash: 1000.1, bank: 200.2 })
    expect(cashBankSplit(day({ bank_transfer: 5000 }), today, 5000)).toEqual({ cash: 0, bank: 5000 })
  })

  it('none without the figure, for another day, or when it disagrees with the collected total', () => {
    expect(cashBankSplit(undefined, today, 5000)).toBeNull()
    expect(cashBankSplit(day({ cash: 5000 }, '2026-12-06'), today, 5000)).toBeNull()
    expect(cashBankSplit(day({ cash: 4000 }), today, 5000)).toBeNull()
  })
})

describe('the calendar ahead (R4B-9)', () => {
  const today = '2026-12-14'
  it('Coming up is the next exam or named day after today; an exam first on the same day; never a draft', () => {
    expect(
      comingUpOf(
        {
          blocks: [
            { blockName: 'Bibah Panchami', startDate: '2026-12-14' },
            { blockName: 'New Year', startDate: '2027-01-01' },
            { blockName: 'Sports day', startDate: '2026-12-20' },
          ],
          exams: [
            { examName: 'Draft test', startDate: '2026-12-16', status: 'draft' },
            { examName: 'Second term', startDate: '2026-12-20', status: 'scheduled' },
          ],
        },
        today,
      ),
    ).toEqual({ date: '2026-12-20', title: 'Second term' })
    expect(comingUpOf({ blocks: [{ blockName: 'Today only', startDate: today }] }, today)).toBeNull()
    expect(comingUpOf(undefined, today)).toBeNull()
  })

  it('Staff away counts today’s leave; unknown when the layer is absent or failed', () => {
    expect(staffAwayOf({ leave: [{ date: today, count: 2 }, { date: '2026-12-15', count: 5 }] }, today)).toBe(2)
    expect(staffAwayOf({ leave: [] }, today)).toBe(0)
    expect(staffAwayOf({ leave: null }, today)).toBeNull()
    expect(staffAwayOf({}, today)).toBeNull()
  })

  it('the principal’s row shows both cards with data and leaves them out without', () => {
    const ids = (input: Parameters<typeof todayDeck>[1]) => todayDeck('principal', input).map((c) => c.id)
    expect(ids({ staffAway: 3, comingUp: { date: '2026-12-20', title: 'Second term' } })).toEqual(['attendance', 'staffAway', 'comingUp'])
    expect(ids({ staffAway: 0, comingUp: null })).toEqual(['attendance'])
  })
})

describe('marks to enter (edforge#1770)', () => {
  it('a teacher gets the marks card and row only while marks are left', () => {
    const marks = { exam: 'Term 2', examId: 'e1', entered: 10, total: 24 }
    expect(todayDeck('teacher', { marks }).map((c) => c.id)).toContain('marks')
    expect(todayDeck('teacher', { marks: { ...marks, entered: 24 } }).map((c) => c.id)).not.toContain('marks')
    expect(needsYouRows('teacher', { marksLeft: { exam: 'Term 2', examId: 'e1', left: 14 } })).toEqual([{ id: 'marksLeft', exam: 'Term 2', examId: 'e1', left: 14 }])
    expect(needsYouRows('teacher', { marksLeft: null })).toEqual([])
  })
})

describe('upcoming and staff signed in (edforge#1770)', () => {
  it('Coming up is the next item after today, in date order', () => {
    const items = [{ title: 'Today', startDate: '2026-12-14' }, { title: 'Later', startDate: '2026-12-30' }, { title: 'Soon', startDate: '2026-12-20T00:00:00Z' }]
    expect(upcomingOf(items, '2026-12-14')).toEqual({ date: '2026-12-20', title: 'Soon' })
    expect(upcomingOf([], '2026-12-14')).toBeNull()
    expect(upcomingOf(undefined, '2026-12-14')).toBeNull()
  })

  it('leaders get a not-signed-in row only when the count is above zero', () => {
    expect(needsYouRows('admin', { staffNotSignedIn: 3 })).toEqual([{ id: 'staffNotSignedIn', count: 3 }])
    expect(needsYouRows('principal', { staffNotSignedIn: 0 })).toEqual([])
    expect(needsYouRows('teacher', { staffNotSignedIn: 3 })).toEqual([])
  })
})
