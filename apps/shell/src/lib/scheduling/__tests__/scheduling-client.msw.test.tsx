/**
 * SET-A3: the scheduling client over MSW with the real services and hooks. Pins each request's
 * path, query and body, the shift-profile 404, timetable paging and reset, the set-default retry,
 * and what each kind of write makes stale.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../../../test-utils/mocks/server'
import { getShiftProfile } from '@/services/shift-profile.service'
import { bulkUpdateCalendarDates, deleteCalendarBlock, patchCalendarDateBell } from '@/services/calendar.service'
import { getBellSchedules } from '@/services/bell-schedule.service'
import { useShiftProfile } from '@/hooks/useShiftProfile'
import { resetSchoolTimetable, useSchoolTimetable } from '@/hooks/useSchoolTimetable'
import { useSetDefaultBellSchedule, useUpdateBellSchedule } from '@/hooks/useBellSchedules'
import { bellScheduleKeys, shiftProfileKeys, timetableKeys } from '../keys'
import { calendarKeys } from '@/hooks/useCalendar'
import { invalidateAfterBellWrite, invalidateAfterBlockWrite, invalidateAfterCalendarDateBellWrite } from '../invalidate'

const SCHOOL = 'school-hill'
const DAY = '2026-07-15'

interface Seen {
  method: string
  path: string
  query: Record<string, string>
  body: unknown
}
let seen: Seen[]
const log = async ({ request }: { request: Request }) => {
  const url = new URL(request.url)
  const text = request.method === 'GET' || request.method === 'DELETE' ? '' : await request.clone().text()
  seen.push({
    method: request.method,
    path: url.pathname.replace(/^.*?(?=\/(academics|schools|calendar-blocks)\b)/, ''),
    query: Object.fromEntries(url.searchParams),
    body: text ? JSON.parse(text) : undefined,
  })
}

beforeEach(() => {
  seen = []
  server.events.on('request:start', log)
})
afterEach(() => {
  server.events.removeAllListeners()
  cleanup()
})

function client() {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
}
function wrapperFor(qc: QueryClient) {
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

const profile = { date: DAY, classification: 'regular', isInstructionalDay: true, dayOfWeek: 'Wednesday', reason: 'default', bell: null }

describe('shift profile', () => {
  it('reads the day for one grade, and a 404 (no calendar row) is null, not an error', async () => {
    server.use(
      http.get('*/schools/:sid/shift-profile', ({ request }) =>
        new URL(request.url).searchParams.get('date') === DAY
          ? HttpResponse.json(profile)
          : HttpResponse.json({ statusCode: 404, message: 'No calendar date' }, { status: 404 }),
      ),
    )
    await expect(getShiftProfile(SCHOOL, DAY, '5')).resolves.toMatchObject({ date: DAY })
    expect(seen[0]).toMatchObject({ path: `/schools/${SCHOOL}/shift-profile`, query: { date: DAY, gradeLevel: '5' } })

    const qc = client()
    const { result } = renderHook(() => useShiftProfile(SCHOOL, '2026-07-16'), { wrapper: wrapperFor(qc) })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBeNull()
    expect(seen[1].query).toEqual({ date: '2026-07-16' })
    expect(qc.getQueryData(['shift-profile', SCHOOL, '2026-07-16', 'all'])).toBeNull()
    expect(shiftProfileKeys.day(SCHOOL, DAY, '5')).toEqual(['shift-profile', SCHOOL, DAY, '5'])
  })

  it('still fails on any other error', async () => {
    server.use(http.get('*/schools/:sid/shift-profile', () => HttpResponse.json({ statusCode: 500, message: 'boom' }, { status: 500 })))
    await expect(getShiftProfile(SCHOOL, DAY)).rejects.toBeTruthy()
  })
})

describe('calendar writes', () => {
  it('bulk-updates a from–to range in one body and returns updated and skipped', async () => {
    server.use(http.post('*/schools/:sid/calendar-dates/bulk-update', () => HttpResponse.json({ updated: 4, skipped: 1 })))
    const res = await bulkUpdateCalendarDates(SCHOOL, { from: '2026-07-13', to: '2026-07-17', updates: { bellScheduleId: 'bell-exam' } })
    expect(res).toEqual({ updated: 4, skipped: 1 })
    expect(seen).toEqual([
      {
        method: 'POST',
        path: `/schools/${SCHOOL}/calendar-dates/bulk-update`,
        query: {},
        body: { from: '2026-07-13', to: '2026-07-17', updates: { bellScheduleId: 'bell-exam' } },
      },
    ])
  })

  it('sets and clears one date’s bell with a PATCH of bellScheduleId only', async () => {
    server.use(http.patch('*/schools/:sid/calendar-dates/:date', () => HttpResponse.json({ date: DAY })))
    await patchCalendarDateBell(SCHOOL, DAY, 'bell-exam')
    await patchCalendarDateBell(SCHOOL, DAY, null)
    expect(seen.map((s) => [s.method, s.path, s.body])).toEqual([
      ['PATCH', `/schools/${SCHOOL}/calendar-dates/${DAY}`, { bellScheduleId: 'bell-exam' }],
      ['PATCH', `/schools/${SCHOOL}/calendar-dates/${DAY}`, { bellScheduleId: null }],
    ])
  })

  it('a block delete returns how many days it removed', async () => {
    server.use(http.delete('*/calendar-blocks/:id', () => HttpResponse.json({ deletedChildren: 5 })))
    await expect(deleteCalendarBlock(SCHOOL, 'blk-1')).resolves.toEqual({ deletedChildren: 5 })
    expect(seen[0]).toMatchObject({ method: 'DELETE', path: '/calendar-blocks/blk-1', query: { schoolId: SCHOOL } })
  })
})

describe('bell sets', () => {
  it('lists the sets in effect on a date only when asked', async () => {
    server.use(http.get('*/schools/:sid/bell-schedules', () => HttpResponse.json({ items: [], hasMore: false })))
    await getBellSchedules(SCHOOL)
    await getBellSchedules(SCHOOL, DAY)
    expect(seen.map((s) => s.query)).toEqual([{}, { effectiveOn: DAY }])
  })

  it('set-default tries once more on SINGLE_HOLDER_CONTENDED', async () => {
    let calls = 0
    server.use(
      http.post('*/schools/:sid/bell-schedules/:id/set-default', () => {
        calls += 1
        return calls === 1
          ? HttpResponse.json({ statusCode: 409, code: 'SINGLE_HOLDER_CONTENDED', message: 'Busy' }, { status: 409 })
          : HttpResponse.json({ bellScheduleId: 'bell-a', isDefault: true })
      }),
    )
    const { result } = renderHook(() => useSetDefaultBellSchedule(SCHOOL), { wrapper: wrapperFor(client()) })
    await act(async () => {
      await result.current.mutateAsync('bell-a')
    })
    expect(calls).toBe(2)
    expect(seen.every((s) => s.path === `/schools/${SCHOOL}/bell-schedules/bell-a/set-default`)).toBe(true)
  })

  it('set-default does not retry other refusals', async () => {
    let calls = 0
    server.use(
      http.post('*/schools/:sid/bell-schedules/:id/set-default', () => {
        calls += 1
        return HttpResponse.json({ statusCode: 409, code: 'BELL_DEFAULT_HAS_GRADES', message: 'Has grades' }, { status: 409 })
      }),
    )
    const { result } = renderHook(() => useSetDefaultBellSchedule(SCHOOL), { wrapper: wrapperFor(client()) })
    await act(async () => {
      await result.current.mutateAsync('bell-a').catch(() => undefined)
    })
    expect(calls).toBe(1)
  })
})

describe('whole-school timetable', () => {
  const page = (from: number, count: number, nextCursor?: string) => ({
    date: DAY,
    schoolId: SCHOOL,
    isSchoolDay: true,
    bell: null,
    periods: Array.from({ length: count }, (_, i) => ({ sectionId: `sec-${from + i}` })),
    teacherLoad: [{ staffId: 'staff-1', periods: 6, covering: 1 }],
    ...(nextCursor && { nextCursor }),
  })

  beforeEach(() => {
    server.use(
      http.get('*/academics/sections', ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor')
        return HttpResponse.json(cursor === '200' ? page(200, 3) : page(0, 200, '200'))
      }),
    )
  })

  it('pages with nextCursor and keeps the first page’s teacher load', async () => {
    const qc = client()
    const { result } = renderHook(() => useSchoolTimetable(SCHOOL, DAY), { wrapper: wrapperFor(qc) })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.hasNextPage).toBe(true)
    await act(async () => {
      await result.current.fetchNextPage()
    })
    await waitFor(() => expect(result.current.periods).toHaveLength(203))
    expect(result.current.hasNextPage).toBe(false)
    expect(result.current.teacherLoad).toEqual([{ staffId: 'staff-1', periods: 6, covering: 1 }])
    expect(seen.map((s) => s.query)).toEqual([
      { view: 'timetable', schoolId: SCHOOL, date: DAY, scope: 'school', limit: '200' },
      { view: 'timetable', schoolId: SCHOOL, date: DAY, scope: 'school', limit: '200', cursor: '200' },
    ])
    expect(qc.getQueryData(['timetable', SCHOOL, DAY, 'school'])).toBeTruthy()
  })

  it('a reset goes back to page 1 and drops the later pages', async () => {
    const qc = client()
    const { result } = renderHook(() => useSchoolTimetable(SCHOOL, DAY), { wrapper: wrapperFor(qc) })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    await act(async () => {
      await result.current.fetchNextPage()
    })
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2))
    seen = []
    await act(async () => {
      await resetSchoolTimetable(qc, SCHOOL)
    })
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(1))
    expect(seen.map((s) => s.query.cursor)).toEqual([undefined])
    expect(result.current.hasNextPage).toBe(true)
  })
})

describe('write invalidation', () => {
  const touched = (qc: QueryClient) => {
    const invalidated = vi.spyOn(qc, 'invalidateQueries')
    const reset = vi.spyOn(qc, 'resetQueries')
    return {
      invalidated: () => invalidated.mock.calls.map(([f]) => f?.queryKey),
      reset: () => reset.mock.calls.map(([f]) => f?.queryKey),
    }
  }

  it('a bell write: bell sets, the day’s bell, and the timetable from page 1', async () => {
    const qc = client()
    const t = touched(qc)
    await invalidateAfterBellWrite(qc, SCHOOL)
    expect(t.invalidated()).toEqual([bellScheduleKeys.list(SCHOOL), ['shift-profile', SCHOOL]])
    expect(t.reset()).toEqual([['timetable', SCHOOL]])
  })

  it('a date’s bell: every calendar read, the day’s bell, and the timetable from page 1', async () => {
    const qc = client()
    const t = touched(qc)
    await invalidateAfterCalendarDateBellWrite(qc, SCHOOL)
    expect(t.invalidated()).toEqual([calendarKeys.all, ['shift-profile', SCHOOL]])
    expect(t.reset()).toEqual([['timetable', SCHOOL]])
  })

  it('a block: the ledger and calendar reads as before, the day’s bell, and the timetable from page 1', async () => {
    const qc = client()
    const t = touched(qc)
    await invalidateAfterBlockWrite(qc, SCHOOL)
    expect(t.invalidated()).toEqual([['school-calendar-ledger'], calendarKeys.all, ['shift-profile', SCHOOL]])
    expect(t.reset()).toEqual([['timetable', SCHOOL]])
  })

  it('reset without a school covers every school', async () => {
    const qc = client()
    const t = touched(qc)
    await resetSchoolTimetable(qc)
    expect(t.reset()).toEqual([timetableKeys.all])
  })

  it('the bell mutation hooks use the bell map', async () => {
    server.use(http.patch('*/schools/:sid/bell-schedules/:id', () => HttpResponse.json({ bellScheduleId: 'bell-a' })))
    const qc = client()
    const t = touched(qc)
    const { result } = renderHook(() => useUpdateBellSchedule(SCHOOL), { wrapper: wrapperFor(qc) })
    await act(async () => {
      await result.current.mutateAsync({ bellScheduleId: 'bell-a', data: { gradeLevels: ['1', '2'], startTime: '10:00', endTime: '16:00' } })
    })
    expect(seen[0].body).toEqual({ gradeLevels: ['1', '2'], startTime: '10:00', endTime: '16:00' })
    expect(t.invalidated()).toEqual([bellScheduleKeys.list(SCHOOL), ['shift-profile', SCHOOL]])
    expect(t.reset()).toEqual([['timetable', SCHOOL]])
  })
})
