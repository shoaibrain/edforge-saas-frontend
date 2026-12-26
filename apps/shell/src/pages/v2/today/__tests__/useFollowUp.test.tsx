import { beforeEach, describe, expect, it } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { server } from '../../../../../../../test-utils/mocks/server'
import { sampleSchoolHandlers } from '../../../../../../../test-utils/mocks/sample-school'
import { SAMPLE } from '../../../../../../../test-utils/fixtures/sample-school'

const TODAY = SAMPLE.now.iso.slice(0, 10)
import { useFollowUp } from '../useFollowUp'

const wrapper = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
const run = (canRead = true) => renderHook(() => useFollowUp(SAMPLE.school.id, TODAY, { canRead, yearId: SAMPLE.year.id }), { wrapper: wrapper() })

describe('useFollowUp', () => {
  let asked: URL[] = []
  beforeEach(() => {
    asked = []
    server.use(...sampleSchoolHandlers())
    server.events.on('request:start', ({ request }) => asked.push(new URL(request.url)))
  })

  it('names the first three with no word, with their grades, and never reads a guardian or a whole student record', async () => {
    const { result } = run()
    await waitFor(() => expect(result.current.state).toBe('ready'), { timeout: 8000 })
    const ready = result.current as Extract<typeof result.current, { state: 'ready' }>
    expect(ready.day.absent).toBe(SAMPLE.attendanceToday.absent)
    expect(ready.day.late).toBe(SAMPLE.attendanceToday.late)
    expect(ready.shown).toHaveLength(3)
    expect(ready.shown.every((s) => s.grade)).toBe(true)
    expect(asked.filter((u) => u.pathname.endsWith('/attendance') && u.searchParams.has('include'))).toEqual([])
    // The student record carries contacts and medical information: the grade comes from the classes read.
    expect(asked.filter((u) => /\/academics\/students\/[^/]+(\/profile|\/family)?$/.test(u.pathname))).toEqual([])
  })

  it('leaves out a student whose family asked for leave, and says so only as far as it knows', async () => {
    const first = renderHook(() => useFollowUp(SAMPLE.school.id, TODAY, { canRead: true, yearId: SAMPLE.year.id }), { wrapper: wrapper() })
    await waitFor(() => expect(first.result.current.state).toBe('ready'), { timeout: 8000 })
    const before = first.result.current as Extract<typeof first.result.current, { state: 'ready' }>
    const asker = before.shown[0]!.studentId
    server.use(http.get('*/academics/leave-requests', () => HttpResponse.json({ items: [{ studentId: asker, status: 'pending', fromDate: TODAY, toDate: TODAY }] })))
    const after = run()
    await waitFor(() => expect(after.result.current.state).toBe('ready'), { timeout: 8000 })
    const ready = after.result.current as Extract<typeof after.result.current, { state: 'ready' }>
    expect(ready.day.noWord.map((s) => s.studentId)).not.toContain(asker)
    expect(ready.certain).toBe(true)
  })

  it('claims no more than the record when the leave requests cannot be read', async () => {
    server.use(http.get('*/academics/leave-requests', () => new HttpResponse(null, { status: 500 })))
    const { result } = run()
    await waitFor(() => expect(result.current.state).toBe('ready'), { timeout: 8000 })
    expect((result.current as Extract<typeof result.current, { state: 'ready' }>).certain).toBe(false)
  })

  it('says the read failed rather than that nobody is out', async () => {
    server.use(http.get('*/academics/attendance', () => new HttpResponse(null, { status: 500 })))
    const { result } = run()
    await waitFor(() => expect(result.current.state).toBe('failed'), { timeout: 8000 })
  })

  it('keeps a name whose grade cannot be read', async () => {
    server.use(http.get('*/academics/students/:id/sections', () => new HttpResponse(null, { status: 500 })))
    const { result } = run()
    await waitFor(() => expect(result.current.state).toBe('ready'), { timeout: 8000 })
    const ready = result.current as Extract<typeof result.current, { state: 'ready' }>
    expect(ready.shown).toHaveLength(3)
    expect(ready.shown[0]!.grade).toBeUndefined()
  })

  it.each([
    [0, 'none-marked'],
    [3, 'ready'],
  ])('with nobody out and %i classes marked, is %s', async (marked, state) => {
    server.use(
      http.get('*/academics/attendance', () => HttpResponse.json({ items: [], hasMore: false })),
      http.get('*/academics/attendance/overview', () => HttpResponse.json({ sectionCompletion: { totalSections: 26, sectionsWithAttendance: marked, sections: [] } })),
    )
    const { result } = run()
    await waitFor(() => expect(result.current.state).toBe(state), { timeout: 8000 })
  })

  it('reads nothing when the person may not', () => {
    const { result } = run(false)
    expect(result.current.state).toBe('off')
    expect(asked).toEqual([])
  })
})
