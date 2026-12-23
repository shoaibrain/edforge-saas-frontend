import { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createCalendarEngine, createKindRegistry } from '@edforge/ui'
import { calendarFeeds, monthsAround } from '../feeds'
import { winter } from './year.fixture'

const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../../../lib/api', () => ({ apiGet }))

const SCHOOL = 'alder-ridge'
const FEBRUARY = { from: '2027-02-01', to: '2027-02-28' }
const fail = (status: number) => Object.assign(new Error(`${status}`), { isAxiosError: true, response: { status, data: {} } })
const leave = [
  { leaveId: 'l1', staffName: 'Ryan Doyle', leaveType: 'professional_development', startDate: '2027-02-10', endDate: '2027-02-12', substituteStaffId: 's2', substituteStaffName: 'Walter Lawson' },
  { leaveId: 'l2', staffName: 'Allison Porter', leaveType: 'family_medical', startDate: '2027-02-10', endDate: '2027-02-10' },
]
type Answer = unknown
let answers: Record<string, () => Answer>

beforeEach(() => {
  answers = {
    '/academics/attendance/school-calendar': () => winter(),
    [`/schools/${SCHOOL}/leave`]: () => ({ items: leave, truncated: false }),
    [`/schools/${SCHOOL}/academic-years/y1/grading-periods`]: () => ({ items: [{ termId: 't1', name: 'Winter term', gradesDueDate: '2027-02-22', reportCardDate: '2027-02-26' }] }),
  }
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
  return (personas: string[], range = FEBRUARY) => engine.read(range, { schoolId: SCHOOL, personas })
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
    expect(await titles(['accountant'])).toEqual(['2 fees due', 'Early finish', 'Presidents’ Day', 'Staff learning day'])
    expect(await titles(['nurse'])).toEqual(['Early finish', 'Presidents’ Day', 'Staff learning day'])
    expect(await titles(['parent'])).not.toContain('Grades due, winter term')
  })

  it('never asks for leave or grading dates on behalf of someone who doesn’t see them', async () => {
    await calendar()(['accountant'])
    expect(apiGet.mock.calls.map(([path]) => path)).toEqual(['/academics/attendance/school-calendar'])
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
    expect(await titles(['accountant'])).toEqual(['Early finish', 'Staff learning day'])
  })
})

describe('monthsAround', () => {
  it('widens a range to whole months', () => {
    expect(monthsAround({ from: '2027-01-31', to: '2027-02-06' })).toEqual({ from: '2027-01-01', to: '2027-02-28' })
    expect(monthsAround({ from: '2026-12-07', to: '2026-12-13' })).toEqual({ from: '2026-12-01', to: '2026-12-31' })
  })
})
