import { describe, expect, it } from 'vitest'
import {
  buildColumns,
  buildMarkRows,
  buildRegisterDays,
  classRate,
  dayLabel,
  fallbackWeekend,
  lastSchoolDays,
  parseMark,
  pickTerm,
  registerCodes,
  summarizeMarks,
  type ProgressGrade,
  type ProgressPeriod,
} from './progress'

const period = (id: string, seq: number, start: string, end: string, isCurrent = false): ProgressPeriod => ({
  termId: id,
  name: `Term ${seq}`,
  startDate: start,
  endDate: end,
  sequence: seq,
  isCurrent,
})

describe('pickTerm', () => {
  const periods = [period('t1', 1, '2026-04-14', '2026-08-15'), period('t2', 2, '2026-08-16', '2026-12-15'), period('t3', 3, '2026-12-16', '2027-04-13')]

  it('prefers the period marked current', () => {
    expect(pickTerm([...periods.slice(0, 2), { ...periods[2], isCurrent: true }], '2026-09-01')).toBe('t3')
  })
  it('falls back to the period holding today', () => {
    expect(pickTerm(periods, '2026-09-01')).toBe('t2')
  })
  it('falls back to the latest started, then the first', () => {
    expect(pickTerm([periods[0]], '2026-10-01')).toBe('t1')
    expect(pickTerm(periods, '2026-01-01')).toBe('t1')
    expect(pickTerm([], '2026-01-01')).toBeNull()
  })
  it('does not throw on a term saved without dates, and never picks it as holding today', () => {
    const undated = { termId: 'u', name: 'Term 1', sequence: 1, isCurrent: false } as unknown as ProgressPeriod
    expect(() => pickTerm([undated], '2026-09-01')).not.toThrow()
    expect(pickTerm([undated], '2026-09-01')).toBe('u')
    expect(pickTerm([{ ...undated, sequence: 0 }, periods[1]], '2026-09-01')).toBe('t2')
  })
})

const grades: ProgressGrade[] = [
  {
    studentId: 'a',
    studentName: 'Aafrin Khatun',
    numericGrade: 100,
    letterGrade: 'A+',
    isFinal: false,
    updatedAt: '2026-05-20T00:00:00Z',
    assignments: [
      { assignmentId: 'q1', assignmentName: 'Quiz', categoryId: 'quiz', possiblePoints: 20, earnedPoints: 20, gradedAt: '2026-05-20T00:00:00Z' },
      { assignmentId: 'q2', assignmentName: 'Quiz', categoryId: 'quiz', possiblePoints: 20, earnedPoints: 18, dueDate: '2026-05-10' },
    ],
  },
  {
    studentId: 'b',
    studentName: 'Bikash Gurung',
    numericGrade: 10,
    letterGrade: 'E',
    isFinal: false,
    updatedAt: '2026-05-20T00:00:00Z',
    assignments: [
      { assignmentId: 'q1', assignmentName: 'Quiz', possiblePoints: 20, earnedPoints: 2, gradedAt: '2026-05-21T00:00:00Z' },
      { assignmentId: 'q2', assignmentName: 'Quiz', possiblePoints: 20, isMissing: true },
    ],
  },
  {
    studentId: 'gone',
    studentName: 'Left Student',
    numericGrade: 50,
    letterGrade: 'C',
    isFinal: false,
    updatedAt: '2026-05-20T00:00:00Z',
    assignments: [{ assignmentId: 'q1', assignmentName: 'Quiz', possiblePoints: 20, earnedPoints: 10 }],
  },
]
const roster = [
  { studentId: 'a', studentName: 'Aafrin Khatun', studentNumber: '00019' },
  { studentId: 'b', studentName: 'Bikash Gurung', studentNumber: '00226' },
  { studentId: 'c', studentName: 'Chandan Gurung', studentNumber: '00207' },
]

describe('buildColumns', () => {
  it('keys columns by id, so same-named assessments stay apart, oldest first', () => {
    const cols = buildColumns(grades, new Set(['q1']))
    expect(cols.map((c) => c.id)).toEqual(['q2', 'q1'])
    expect(cols.find((c) => c.id === 'q1')).toMatchObject({ name: 'Quiz', possible: 20, linked: true, date: '2026-05-20' })
    expect(cols.find((c) => c.id === 'q2')?.linked).toBe(false)
  })
})

describe('buildMarkRows and summarizeMarks', () => {
  const columns = buildColumns(grades, new Set())
  const rows = buildMarkRows({ roster, grades, columns, passMark: 35 })

  it('marks blanks, Missing and below-pass cells', () => {
    const b = rows.find((r) => r.studentId === 'b')!
    expect(b.cells.q1).toEqual({ kind: 'mark', earned: 2, possible: 20, below: true })
    expect(b.cells.q2).toEqual({ kind: 'missing', possible: 20 })
    expect(b.blanks).toBe(0)
    expect(b.belowPass).toBe(true)
    const c = rows.find((r) => r.studentId === 'c')!
    expect(c.blanks).toBe(2)
    expect(c.term).toBeNull()
  })

  it('puts students who left at the end, without blanks', () => {
    const last = rows[rows.length - 1]
    expect(last).toMatchObject({ studentId: 'gone', left: true, blanks: 0 })
  })

  it('summarizes the roster only', () => {
    const s = summarizeMarks(rows, columns)
    expect(s).toMatchObject({ assessments: 2, graded: 2, classAverage: 55, cells: 6, blanks: 2, entered: 4, blankStudents: 1, belowPass: 1, pass: 1, allFinal: false })
  })

  it('shows no pass or below without a pass mark', () => {
    const plain = buildMarkRows({ roster, grades, columns, passMark: null })
    expect(plain.some((r) => r.belowPass)).toBe(false)
  })
})

describe('parseMark', () => {
  it('accepts empty, zero and the maximum; refuses above it', () => {
    expect(parseMark('', 20)).toEqual({ ok: true, value: null })
    expect(parseMark('0', 20)).toEqual({ ok: true, value: 0 })
    expect(parseMark('20', 20)).toEqual({ ok: true, value: 20 })
    expect(parseMark('22', 20)).toEqual({ ok: false, reason: 'over' })
    expect(parseMark('-1', 20)).toEqual({ ok: false, reason: 'negative' })
    expect(parseMark('abc', 20)).toEqual({ ok: false, reason: 'nan' })
  })
})

describe('school days', () => {
  it('uses the school calendar when it has rows', () => {
    const calendar = [
      { date: '2026-11-13', isInstructionalDay: true },
      { date: '2026-11-14', isInstructionalDay: false },
      { date: '2026-11-15', isInstructionalDay: true },
      { date: '2026-11-16', isInstructionalDay: true },
      { date: '2026-11-17', isInstructionalDay: true },
      { date: '2026-11-18', isInstructionalDay: true },
    ]
    expect(lastSchoolDays('2026-11-17', calendar, 3, [6])).toEqual(['2026-11-13', '2026-11-15', '2026-11-16', '2026-11-17'].slice(-3))
  })

  it('leaves out the weekend when the calendar is empty', () => {
    // 2026-11-17 is a Tuesday; a Sunday–Friday week drops Saturday 2026-11-14.
    expect(lastSchoolDays('2026-11-17', [], 4, fallbackWeekend('bikram_sambat'))).toEqual(['2026-11-13', '2026-11-15', '2026-11-16', '2026-11-17'])
    expect(lastSchoolDays('2026-11-17', null, 3, fallbackWeekend('gregorian'))).toEqual(['2026-11-13', '2026-11-16', '2026-11-17'])
  })

  it('labels a day in the school calendar', () => {
    expect(dayLabel('2026-11-17', 'gregorian', 'en-US')).toEqual({ n: '17', w: 'Tue' })
    expect(dayLabel('2026-11-17', 'bikram_sambat', 'en-US').w).toBe('Tue')
  })
})

describe('register', () => {
  const days = ['2026-11-16', '2026-11-17']
  const records = {
    '2026-11-16': [
      { studentId: 'a', status: 'present' },
      { studentId: 'b', status: 'absent' },
    ],
    '2026-11-17': undefined,
  }

  it('summarizes each day against the attendance line', () => {
    expect(buildRegisterDays(days, records, '2026-11-17', 90)).toEqual([
      { date: '2026-11-16', taken: true, rate: 50, under: true, isToday: false },
      { date: '2026-11-17', taken: false, rate: null, under: false, isToday: true },
    ])
  })

  it('counts a half day as half, by the school rule', () => {
    const days = buildRegisterDays(['2026-11-16'], { '2026-11-16': [{ studentId: 'a', status: 'half_day' }, { studentId: 'b', status: 'present' }] }, '2026-11-17', 90)
    expect(days[0].rate).toBe(75)
  })

  it('codes each student per day, tardy as T', () => {
    const codes = registerCodes(['a', 'b', 'c'], days, { ...records, '2026-11-17': [{ studentId: 'a', status: 'late' }] })
    expect(codes).toEqual({ a: ['P', 'T'], b: ['A', 'none'], c: ['none', 'none'] })
  })

  it('averages the class rate', () => {
    expect(classRate([100, 90, 95])).toBe(95)
    expect(classRate([])).toBeNull()
  })
})

describe('term percent matches the server rounding', () => {
  const one = (numericGrade: number) =>
    buildMarkRows({
      roster: [{ studentId: 'a', studentName: 'A', studentNumber: '1' }],
      grades: [{ studentId: 'a', numericGrade, letterGrade: 'X', assignments: [{ assignmentId: 'q1', earnedPoints: 1, possiblePoints: 2 }] }] as never,
      columns: [],
      passMark: 35,
    })[0]

  it('keeps two decimals and guards float noise', () => {
    expect(one(34.995).term?.percent).toBe(35)
    expect(one(34.994).term?.percent).toBe(34.99)
    expect(one(34.994).belowPass).toBe(true)
    expect(one(34.995).belowPass).toBe(false)
    expect(one((69.995 / 200) * 100).term?.percent).toBe(35)
  })
})
