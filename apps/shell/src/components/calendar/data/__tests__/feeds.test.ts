import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createCalendarEngine, createKindRegistry } from '@edforge/ui'
import { calendarFeeds, monthsAround } from '../feeds'
import { winter } from './year.fixture'

const apiGet = vi.hoisted(() => vi.fn())
const isFeatureOn = vi.hoisted(() => vi.fn())
vi.mock('../../../../lib/api', () => ({ apiGet }))
vi.mock('@edforge/api-client/features', () => ({ isFeatureOn }))

const SCHOOL = 'alder-ridge'
const FEBRUARY = { from: '2027-02-01', to: '2027-02-28' }
const fail = (status: number) => Object.assign(new Error(`${status}`), { isAxiosError: true, response: { status, data: {} } })
const leave = [
  { leaveId: 'l1', staffName: 'Ryan Doyle', leaveType: 'professional_development', startDate: '2027-02-10', endDate: '2027-02-12', substituteStaffId: 's2', substituteStaffName: 'Walter Lawson' },
  { leaveId: 'l2', staffName: 'Allison Porter', leaveType: 'family_medical', startDate: '2027-02-10', endDate: '2027-02-10' },
]
const bill = (more: object) => ({ id: 'i1', invoiceNumber: 'INV-2026-0412', studentName: 'Ethan Sullivan', dueDate: '2027-01-30', amountDue: 4500, currency: 'USD', billingPeriod: 'January 2027', lineItems: [{ description: 'Tuition' }], ...more })
const BILLS = `/finance/schools/${SCHOOL}/invoices`
const DATES = `/schools/${SCHOOL}/calendar-dates`
const EVENTS = `/schools/${SCHOOL}/calendar-events`
type Answer = unknown
let answers: Record<string, () => Answer>

beforeEach(() => {
  answers = {
    '/academics/attendance/school-calendar': () => winter(),
    [`/schools/${SCHOOL}/leave`]: () => ({ items: leave, truncated: false }),
    [DATES]: () => ({ items: [], hasMore: false }),
    [`/schools/${SCHOOL}/academic-years/y1/grading-periods`]: () => ({ items: [{ termId: 't1', name: 'Winter term', gradesDueDate: '2027-02-22', reportCardDate: '2027-02-26' }] }),
  }
  isFeatureOn.mockReset().mockResolvedValue(false)
  apiGet.mockReset()
  apiGet.mockImplementation(async (path: string) => {
    const answer = answers[path]
    if (!answer) throw fail(404)
    return answer()
  })
})

function calendar() {
  const engine = createCalendarEngine(createKindRegistry())
  for (const feed of calendarFeeds(new QueryClient({ defaultOptions: { queries: { retry: false } } }))) engine.register(feed)
  return (personas: string[], range = FEBRUARY, staffId?: string) => engine.read(range, { schoolId: SCHOOL, personas, ...(staffId && { staffId }) })
}
const titles = async (personas: string[]) => (await calendar()(personas)).items.map((item) => item.title)

describe('calendarFeeds', () => {
  it('shows an admin the whole school', async () => {
    expect(await titles(['admin'])).toEqual([
      'Black History Month assembly',
      '2 fees due',
      'Allison Porter, on leave',
      'Ryan Doyle, training',
      'Parent-teacher meetings',
      'Early finish',
      'Winter term exams, Grades 6 to 8',
      'Presidents’ Day',
      'Staff learning day',
      'Grades due, winter term',
      'Report cards, winter term',
    ])
  })

  it('gives each person what is theirs: no fees for a principal, no leave for a teacher', async () => {
    expect(await titles(['principal'])).not.toContain('2 fees due')
    const teacher = await titles(['teacher'])
    expect(teacher).toContain('Grades due, winter term')
    expect(teacher.join()).not.toMatch(/fees|Ryan Doyle/)
    expect(await titles(['accountant'])).toEqual(['2 fees due', 'Early finish', 'Winter term exams', 'Presidents’ Day', 'Staff learning day'])
    expect(await titles(['nurse'])).toEqual(['Early finish', 'Winter term exams', 'Presidents’ Day', 'Staff learning day'])
    expect(await titles(['parent'])).not.toContain('Grades due, winter term')
  })

  it('tells everyone when the term’s exams run, and each grade’s only to those they concern', async () => {
    for (const persona of ['accountant', 'nurse', 'staff']) {
      const { items, layers } = await calendar()([persona])
      expect(items.filter((item) => item.kind === 'exam')).toEqual([{ id: 'term-exams:t1', kind: 'exam', title: 'Winter term exams', start: '2027-02-12', end: '2027-02-18', uncounted: true }])
      // Staff see the dates without an Exams layer to turn off.
      expect(layers.find((layer) => layer.id === 'exams')!).toMatchObject({ absent: persona === 'staff', count: 0 })
    }
    for (const persona of ['admin', 'teacher', 'counselor', 'parent', 'student']) {
      expect((await calendar()([persona])).items.filter((item) => item.kind === 'exam').map((item) => item.title)).toEqual(['Winter term exams, Grades 6 to 8'])
    }
  })

  it('works the run out from the exams when the term has no exam dates', async () => {
    answers['/academics/attendance/school-calendar'] = () => {
      const year = winter()
      return { ...year, blocks: [], terms: [{ termId: 't1', name: 'Winter term', startDate: '2026-11-30', endDate: '2027-02-26' }], exams: [{ ...year.exams![0], endDate: '2027-02-16' }, { ...year.exams![0], examId: 'e3', startDate: '2027-02-15', endDate: '2027-02-17' }] }
    }
    expect((await calendar()(['nurse'])).items.filter((item) => item.kind === 'exam')).toMatchObject([{ title: 'Winter term exams', start: '2027-02-12', end: '2027-02-17' }])
  })

  it('leaves parent-teacher meetings out of a student’s calendar', async () => {
    expect(await titles(['student'])).not.toContain('Parent-teacher meetings')
    for (const persona of ['parent', 'staff', 'teacher']) expect(await titles([persona])).toContain('Parent-teacher meetings')
  })

  describe('a parent’s bills', () => {
    beforeEach(() => vi.useFakeTimers({ now: new Date('2027-02-10T17:00:00Z'), toFake: ['Date'] }))
    afterEach(() => vi.useRealTimers())
    const fees = async (personas: string[]) => {
      const { items, layers } = await calendar()(personas)
      return { items: items.filter((item) => item.kind === 'fees'), layer: layers.find((layer) => layer.id === 'fees')! }
    }

    it('are their own children’s: a late one is about today, the next one is on its day', async () => {
      answers[BILLS] = () => ({ items: [bill({}), bill({ id: 'i2', invoiceNumber: 'INV-2027-0031', studentName: 'Anna Sullivan', dueDate: '2027-02-28', amountDue: 3600.5, billingPeriod: '2027-02' }), bill({ id: 'i3', amountDue: 0 })], hasMore: false })
      const { items, layer } = await fees(['parent'])
      expect(items).toEqual([
        { id: 'bill:i1', kind: 'fees', title: 'Ethan’s January tuition is 11 days late', short: 'Ethan: $4,500 late', start: '2027-02-10', status: { word: '$4,500', tone: 'warning' }, who: 'INV-2026-0412' },
        { id: 'bill:i2', kind: 'fees', title: 'Anna’s tuition is due', short: 'Anna: $3,600.50 due', start: '2027-02-28', dayWord: 'Due', status: { word: '$3,600.50' }, who: 'INV-2027-0031' },
      ])
      expect(layer).toMatchObject({ count: 2, absent: false, unavailable: false })
      expect(apiGet).toHaveBeenCalledWith(BILLS, { status: 'issued,partially_paid,overdue', limit: 100 }, expect.anything())
    })

    it('read every page, and are named unread rather than shown in part', async () => {
      answers[BILLS] = () => (apiGet.mock.calls.filter(([path]) => path === BILLS).length === 1 ? { items: [bill({})], hasMore: true, lastEvaluatedKey: 'next' } : { items: [bill({ id: 'i2' })], hasMore: false })
      expect((await fees(['parent'])).items).toHaveLength(2)
      expect(apiGet).toHaveBeenCalledWith(BILLS, expect.objectContaining({ cursor: 'next' }), expect.anything())
      for (const part of [{ partial: true, hasMore: false }, { hasMore: true }, { hasMore: true, lastEvaluatedKey: 'again' }]) {
        answers[BILLS] = () => ({ items: [bill({})], ...part })
        expect(await fees(['parent'])).toMatchObject({ items: [], layer: { unavailable: true } })
      }
    })

    it('have no layer when the server refuses, and are unread when it fails', async () => {
      const refuse = (status: number) => () => {
        throw fail(status)
      }
      answers[BILLS] = refuse(403)
      expect((await fees(['parent'])).layer).toMatchObject({ absent: true, unavailable: false })
      answers[BILLS] = refuse(500)
      expect((await fees(['parent'])).layer).toMatchObject({ unavailable: true })
    })

    it('are never asked for where the answer would be every family’s, nor for a student', async () => {
      for (const personas of [['student'], ['principal', 'parent'], ['accountant', 'parent'], ['admin', 'parent'], ['teacher']]) await calendar()(personas)
      expect(apiGet.mock.calls.map(([path]) => path)).not.toContain(BILLS)
      await calendar()(['teacher', 'parent'])
      expect(apiGet.mock.calls.map(([path]) => path)).toContain(BILLS)
    })
  })

  it('names a student’s work due by day, as a student; nothing while the read is off, and unread when it fails', async () => {
    const DUE = '/academics/classwork/due'
    answers['/academics/students'] = () => ({ items: [] })
    const due = async (personas: string[]) => {
      const { items, layers } = await calendar()(personas)
      return { items: items.filter((item) => item.id.startsWith('due:')), events: layers.find((layer) => layer.id === 'events')! }
    }
    const work = (dueDate: string, title: string) => ({ dueDate, title, classworkItemId: title, sectionId: 's1', className: 'English' })
    answers[DUE] = () => ({ items: [work('2027-02-11', 'Reading, chapter 7'), work('2027-02-11', 'Lab write-up'), work('2027-02-12', 'Essay')] })
    expect((await due(['student'])).items).toEqual([
      { id: 'due:2027-02-11', kind: 'academic', title: '2 assignments are due', where: 'Reading, chapter 7 · Lab write-up', start: '2027-02-11', dayWord: 'Due' },
      { id: 'due:2027-02-12', kind: 'academic', title: '1 assignment is due', where: 'Essay', start: '2027-02-12', dayWord: 'Due' },
    ])
    expect(apiGet).toHaveBeenCalledWith(DUE, { schoolId: SCHOOL, from: '2027-02-01', to: '2027-02-28' }, expect.objectContaining({ meta: { roleContext: 'Student' } }))
    delete answers[DUE]
    expect(await due(['student'])).toMatchObject({ items: [], events: { unavailable: false } })
    answers[DUE] = () => {
      throw fail(500)
    }
    expect((await due(['student'])).events).toMatchObject({ unavailable: true })
    apiGet.mockClear()
    await calendar()(['parent'])
    expect(apiGet.mock.calls.map(([path]) => path)).not.toContain(DUE)
  })

  it('never asks for leave or grading dates on behalf of someone who doesn’t see them', async () => {
    await calendar()(['accountant'])
    expect(apiGet.mock.calls.map(([path]) => path)).toEqual(['/academics/attendance/school-calendar', DATES])
  })

  it('files a family’s parent-teacher meetings under Events, for a family has no Staff layer', async () => {
    const kind = async (persona: string) => (await calendar()([persona])).items.find((item) => item.title === 'Parent-teacher meetings')!.kind
    expect([await kind('teacher'), await kind('parent')]).toEqual(['meeting', 'school'])
  })

  it('says who covers and keeps a private reason private', async () => {
    const items = (await calendar()(['principal'])).items
    expect(items.find((item) => item.id === 'leave:l1')).toMatchObject({ start: '2027-02-10', end: '2027-02-12', say: 'Walter Lawson is covering.', status: { word: 'Covered' } })
    expect(items.find((item) => item.id === 'leave:l2')).toEqual({ id: 'leave:l2', kind: 'leave', title: 'Allison Porter, on leave', start: '2027-02-10' })
  })

  it('names a layer it could not read, and leaves out one the person may not see', async () => {
    answers['/academics/attendance/school-calendar'] = () => winter({ fees: null, exams: undefined })
    answers[`/schools/${SCHOOL}/leave`] = () => {
      throw fail(500)
    }
    const { layers } = await calendar()(['admin'])
    const layer = (id: string) => layers.find((each) => each.id === id)!
    expect(layer('fees')).toMatchObject({ unavailable: true, absent: false })
    expect(layer('leave')).toMatchObject({ unavailable: true })
    expect(layer('health')).toMatchObject({ absent: true, unavailable: false })
    expect(layer('exams')).toMatchObject({ unavailable: false })
  })

  it('counts leave it was given only part of as unread', async () => {
    answers[`/schools/${SCHOOL}/leave`] = () => ({ items: leave, truncated: true })
    expect((await calendar()(['principal'])).failed.map((each) => each.feed)).toEqual(['people.leave'])
  })

  describe('the school’s own events on a day', () => {
    const briefing = { eventType: 'conference_day', category: 'professional_development', audience: 'faculty', description: 'Morning briefing', isAllDay: false, startTime: '07:50', endTime: '08:05' }
    const plain = { items: [{ date: '2027-02-10', calendarEvents: [briefing] }], hasMore: false }
    const detailed = { ...briefing, date: '2027-02-10', eventKey: 'k1', location: 'Staff room', expectedHeadcount: 48, responsibleStaff: [{ staffId: 's1', name: 'Monica Jenkins' }], unseenCount: 3 }
    beforeEach(() => {
      answers['/academics/sections/summary'] = () => ({ items: [{ gradeLevel: '9' }] })
    })
    const briefingOf = async (personas: string[], staffId?: string) => (await calendar()(personas, FEBRUARY, staffId)).items.find((item) => item.title === 'Morning briefing')

    it('come from the plain dates until the staff read is on', async () => {
      answers[DATES] = () => plain
      expect(await briefingOf(['teacher'])).toEqual({ id: 'day-event:2027-02-10:0', kind: 'meeting', title: 'Morning briefing', start: '2027-02-10', startMinute: 470, endMinute: 485, mine: true })
      expect(apiGet.mock.calls.map(([path]) => path)).not.toContain(EVENTS)
    })

    it('carry their place and their people once it is, with no count of who has not seen them', async () => {
      isFeatureOn.mockResolvedValue(true)
      answers[EVENTS] = () => ({ items: [detailed] })
      expect(await briefingOf(['admin'])).toMatchObject({ id: 'day-event:2027-02-10:k1', where: 'Staff room', who: '48 staff · Monica Jenkins' })
      // Nothing records that an event was seen, so no count of who hasn’t is drawn.
      expect(await briefingOf(['admin'])).not.toHaveProperty('status')
      expect(apiGet.mock.calls.map(([path]) => path)).not.toContain(DATES)
    })

    it('are asked for 42 days at a time, the most the server gives', async () => {
      isFeatureOn.mockResolvedValue(true)
      answers[EVENTS] = () => ({ items: [] })
      await calendar()(['admin'], { from: '2027-01-31', to: '2027-03-06' })
      expect(apiGet.mock.calls.filter(([path]) => path === EVENTS).map(([, range]) => range)).toEqual([
        { from: '2027-01-01', to: '2027-02-11' },
        { from: '2027-02-12', to: '2027-03-25' },
        { from: '2027-03-26', to: '2027-03-31' },
      ])
    })

    it('fall back to the plain dates where the server has no such read, and are unread when it fails', async () => {
      isFeatureOn.mockResolvedValue(true)
      answers[DATES] = () => plain
      expect(await briefingOf(['admin'])).toMatchObject({ title: 'Morning briefing' })
      answers[EVENTS] = () => {
        throw fail(500)
      }
      expect((await calendar()(['admin'])).layers.find((layer) => layer.id === 'staff')).toMatchObject({ unavailable: true })
    })

    it('tell a family only where they are, and only when that is certain', async () => {
      isFeatureOn.mockResolvedValue(true)
      const visit = { eventType: 'school_program', audience: 'all', description: 'Assembly', isAllDay: false, startTime: '10:00', endTime: '10:45' }
      answers['/academics/students'] = () => ({ items: [{ currentGradeLevel: '8' }] })
      answers[DATES] = () => ({ items: [{ date: '2027-02-10', calendarEvents: [visit] }, { date: '2027-02-11', calendarEvents: [visit, { ...visit, description: 'Book fair' }] }], hasMore: false })
      answers[EVENTS] = () => ({ view: 'family', items: ['2027-02-10', '2027-02-11'].map((date, i) => ({ eventKey: `k${i}`, date, eventType: 'school_program', isAllDay: false, startTime: '10:00', endTime: '10:45', location: 'Auditorium' })) })
      const { items } = await calendar()(['parent'])
      expect(items.filter((item) => item.startMinute !== undefined).map(({ title, start, where }) => [title, start, where])).toEqual([
        ['Assembly', '2027-02-10', 'Auditorium'],
        ['Assembly', '2027-02-11', undefined],
        ['Book fair', '2027-02-11', undefined],
      ])
    })
  })

  it('reads the year once for every feed and every week', async () => {
    const read = calendar()
    await read(['teacher'], { from: '2027-02-08', to: '2027-02-14' })
    await read(['teacher'], { from: '2027-02-15', to: '2027-02-21' })
    expect(apiGet.mock.calls.filter(([path]) => path === '/academics/attendance/school-calendar')).toHaveLength(1)
  })

  it('is empty, not broken, for a school with no current year', async () => {
    delete answers['/academics/attendance/school-calendar']
    const read = await calendar()(['teacher'])
    expect([read.items, read.failed]).toEqual([[], []])
  })

  it('still shows holidays and events when the days are kept from the person', async () => {
    answers['/academics/attendance/school-calendar'] = () => {
      throw fail(403)
    }
    answers['/calendar-blocks'] = () => ({ items: winter().blocks, hasMore: false })
    expect(await titles(['accountant'])).toEqual(['Early finish', 'Winter term exams', 'Staff learning day'])
  })
})

describe('monthsAround', () => {
  it('widens a range to whole months', () => {
    expect(monthsAround({ from: '2027-01-31', to: '2027-02-06' })).toEqual({ from: '2027-01-01', to: '2027-02-28' })
    expect(monthsAround({ from: '2026-12-07', to: '2026-12-13' })).toEqual({ from: '2026-12-01', to: '2026-12-31' })
  })
})
