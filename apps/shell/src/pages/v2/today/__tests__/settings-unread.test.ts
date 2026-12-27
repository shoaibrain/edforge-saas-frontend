import { beforeAll, describe, expect, it } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { counterWords, latestAtCounter } from '../model/leader-page'
import { studentToday, type StudentPeriod } from '../model/student-today'
import { teacherToday } from '../model/teacher-today'
import { notMarkedWords, TIMES_UNREAD } from '../model/words'

const period = (n: number, start: string, end: string) => ({
  classPeriodId: `p${n}`, periodName: `Period ${n}`, startTime: start, endTime: end,
  sectionId: `s${n}`, sectionName: `Section ${n}`, courseName: `Course ${n}`, room: `Room ${n}`,
})
const periods = [1, 2, 3, 4, 5, 6].map((n) => period(n, `${String(7 + n).padStart(2, '0')}:00`, `${String(7 + n).padStart(2, '0')}:45`))
const bell = periods.map((p) => ({ periodId: p.classPeriodId, name: p.periodName, startTime: p.startTime, endTime: p.endTime, pause: false }))
const TIME = /\d{1,2}:\d{2}|\b(AM|PM)\b/

const i18n = initI18n()
const words = { t: (key: string, values?: Record<string, unknown>) => String(i18n.t(`portal:${key}`, values as never)), time: (v: string) => v, n: (v: number) => String(v) }
beforeAll(async () => { await i18n.changeLanguage('en') })

describe('a day when the school settings cannot be read', () => {
  it('lists every one of a student’s classes by name, with no time and no "now"', () => {
    const view = studentToday({ periods: periods as StudentPeriod[], bell, teachers: new Map(), now: '10:10', timeless: true, words })
    expect(view.card).toBeNull()
    expect(view.bell).toBeNull()
    expect(view.day?.rows.map((r) => r.title)).toEqual(periods.map((p) => p.courseName))
    expect(view.day?.summary).toBe(`6 classes today. ${TIMES_UNREAD}`)
    expect(view.day?.rows.every((r) => !r.time && !r.now)).toBe(true)
    expect(JSON.stringify(view)).not.toMatch(TIME)
  })

  it('does the same for a teacher', () => {
    const view = teacherToday({ periods: periods as never, bell, attendance: new Map(), now: '10:10', timeless: true })
    expect(view.card).toBeNull()
    expect(view.bell).toBeNull()
    expect(view.day?.rows).toHaveLength(6)
    expect(JSON.stringify(view)).not.toMatch(TIME)
  })

  it('says a period has ended without saying when', () => {
    expect(notMarkedWords([{ className: '7 A', teacher: 'Bella Rivera' }], 'Period 2').sub).toBe('Period 2 has ended. Its teacher is Bella Rivera.')
  })
})

describe("the counter when the school's settings cannot be read", () => {
  it('names the money and the payments without a clock time', () => {
    const paid = [{ id: 'p1', studentName: 'Ava Moss', paidAt: '2027-02-10T15:05:00Z', status: 'completed', gateway: 'cash', amount: 40 }]
    const latest = latestAtCounter(paid as never, '2027-02-10', undefined, true)
    const words = counterWords({ count: 1, total: 40, asOf: undefined, latest }, (n) => `$${n}`)
    expect(words?.summary).toBe('1 payment, $40.')
    expect(words?.rows[0].sub).toBe('Cash')
  })
})
