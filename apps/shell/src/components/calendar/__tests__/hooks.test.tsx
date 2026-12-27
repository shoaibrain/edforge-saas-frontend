import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LayerId } from '@edforge/ui'
import { useCalendarRead, useOwnPeriods, useSchoolBell, useSchoolDates, useSchoolTerm, useSchoolWeek } from '..'
import { winter } from '../data/__tests__/year.fixture'

const apiGet = vi.hoisted(() => vi.fn())
const who = vi.hoisted(() => ({ personas: ['teacher'], school: 'alder-ridge' as string | null, flag: true }))
vi.mock('../../../lib/api', () => ({ apiGet }))
vi.mock('../../../lib/shell-context', () => ({ useShell: () => ({ activeSchoolId: who.school }), useSettings: () => ({ weekStartsOn: 'sunday' }) }))
vi.mock('@edforge/abac', async (load) => ({ ...(await load<object>()), usePersonas: () => who.personas, useAcadFlag: () => who.flag }))

const fail = (status: number) => Object.assign(new Error(`${status}`), { isAxiosError: true, response: { status, data: {} } })
let answers: Record<string, (params: Record<string, string>) => unknown>

beforeEach(() => {
  Object.assign(who, { personas: ['teacher'], school: 'alder-ridge', flag: true })
  answers = { '/academics/attendance/school-calendar': () => winter() }
  apiGet.mockReset()
  apiGet.mockImplementation(async (path: string, params: Record<string, string>) => {
    if (!answers[path]) throw fail(404)
    return answers[path](params)
  })
})

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
const WEEK = { from: '2027-02-08', to: '2027-02-14' }
const rung = (order: number, startTime: string, endTime: string, periodType = 'instructional') => ({ classPeriodId: `p${order}`, name: `Period ${order}`, startTime, endTime, periodType, isAcademic: true, order })

describe('useCalendarRead', () => {
  it('keeps the week on screen while Find or a layer changes, and counts what it hides', async () => {
    const { result, rerender } = renderHook(({ find, hidden }: { find: string; hidden?: Set<LayerId> }) => useCalendarRead(WEEK, { find, hidden }), { wrapper: wrapper(), initialProps: { find: '' } })
    expect(result.current.isLoading).toBe(true)
    await waitFor(() => expect(result.current.read?.items.length).toBe(4))
    rerender({ find: 'exams' })
    expect(result.current.read!.items).toHaveLength(4)
    await waitFor(() => expect(result.current.read!.items.map((item) => item.title)).toEqual(['Winter term exams, Grades 6 to 8']))
    rerender({ find: '', hidden: new Set<LayerId>(['exams']) })
    await waitFor(() => expect(result.current.read!.items).toHaveLength(3))
    expect(result.current.read!.layers.find((layer) => layer.id === 'exams')).toMatchObject({ hidden: true, count: 1 })
  })

  it('shows nothing of last week while the next one loads', async () => {
    const { result, rerender } = renderHook(({ range }) => useCalendarRead(range), { wrapper: wrapper(), initialProps: { range: WEEK } })
    await waitFor(() => expect(result.current.read).toBeDefined())
    rerender({ range: { from: '2027-02-15', to: '2027-02-21' } })
    expect(result.current.read).toBeUndefined()
  })

  it('has failed only when nothing answered, and reads again on retry', async () => {
    answers['/academics/attendance/school-calendar'] = () => {
      throw fail(500)
    }
    const { result } = renderHook(() => useCalendarRead(WEEK), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.isError).toBe(true))
    answers['/academics/attendance/school-calendar'] = () => winter()
    result.current.retry()
    await waitFor(() => expect(result.current.isError).toBe(false))
    expect(result.current.read!.items).toHaveLength(4)
  })
})

describe('the school’s own dates', () => {
  it('gives the term with its week, the school week and the year’s marks from one read', async () => {
    const { result } = renderHook(() => ({ term: useSchoolTerm('2027-02-10'), week: useSchoolWeek(), dates: useSchoolDates() }), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.term.term).toMatchObject({ name: 'Winter term', week: 9 }))
    expect(result.current.week.days).toEqual([1, 2, 3, 4, 5])
    expect(result.current.dates.dates).toMatchObject({ weekStart: 0, weekend: [0, 6], start: '2026-11-23' })
    expect(result.current.dates.dates!.closures).toHaveLength(4)
    expect(apiGet).toHaveBeenCalledTimes(1)
  })

  it('marks the exams as one run for those who don’t follow each grade’s', async () => {
    who.personas = ['nurse']
    const { result } = renderHook(() => useSchoolDates(), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.dates?.exams.map((each) => each.title)).toEqual(['Winter term exams']))
  })
})

describe('useSchoolBell', () => {
  it('rings the date’s own bell', async () => {
    answers['/schools/alder-ridge/shift-profile'] = () => ({ bell: { periods: [rung(1, '09:30', '10:15'), { ...rung(2, '10:15', '10:45', 'lunch'), classPeriodId: null, name: 'Lunch' }] } })
    const { result } = renderHook(() => useSchoolBell('2027-02-10'), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.bell).toHaveLength(2))
    expect(result.current.bell[1]).toEqual({ id: 'block:2', name: 'Lunch', start: 615, end: 645, isBreak: true })
  })

  it('answers a day with no classes with the periods the school keeps, one set of them', async () => {
    answers['/schools/alder-ridge/class-periods'] = () => ({
      items: [
        { periodId: 'a', classPeriodName: 'Period 1', startTime: '09:30', endTime: '10:15', periodType: 'instructional', periodSet: 'Upper' },
        { periodId: 'b', classPeriodName: 'Period 1', startTime: '08:30', endTime: '09:00', periodType: 'instructional', periodSet: 'Lower' },
      ],
    })
    const { result } = renderHook(() => useSchoolBell('2027-02-13'), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.bell.map((period) => period.id)).toEqual(['a']))
  })
})

describe('useOwnPeriods', () => {
  const meeting = (date: string) => ({ order: 1, date, classPeriodId: 'p1', periodName: 'Period 1', startTime: '09:30', endTime: '10:15', sectionId: 's1', sectionName: 'Grade 10 A', courseName: 'Math', room: 'Room 208', staff: [], cover: null, attendanceTaken: null })

  it('reads every page of the range', async () => {
    answers['/academics/sections'] = ({ cursor }) => (cursor ? { items: [meeting('2027-02-15')] } : { items: [meeting('2027-02-08')], nextCursor: '2027-02-15' })
    const { result } = renderHook(() => useOwnPeriods({ from: '2027-02-08', to: '2027-02-21' }), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.periods).toHaveLength(2))
    expect(result.current.periods[0]!.label).toBe('Math, Grade 10 A, 9:30 AM to 10:15 AM, Room 208')
  })

  it('asks for no one who neither teaches nor studies', () => {
    who.personas = ['parent']
    const { result } = renderHook(() => useOwnPeriods(WEEK), { wrapper: wrapper() })
    expect(result.current).toMatchObject({ periods: [], isLoading: false, isError: false })
    expect(apiGet).not.toHaveBeenCalled()
  })
})
