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

  it('names the first three with no word, with their grades, and never asks for a guardian', async () => {
    const { result } = run()
    await waitFor(() => expect(result.current.state).toBe('ready'), { timeout: 8000 })
    const ready = result.current as Extract<typeof result.current, { state: 'ready' }>
    expect(ready.day.absent).toBe(SAMPLE.attendanceToday.absent)
    expect(ready.day.late).toBe(SAMPLE.attendanceToday.late)
    expect(ready.shown).toHaveLength(3)
    expect(ready.shown.every((s) => s.grade)).toBe(true)
    expect(asked.some((u) => u.searchParams.has('include'))).toBe(false)
  })

  it('says the read failed rather than that nobody is out', async () => {
    server.use(http.get('*/academics/attendance', () => new HttpResponse(null, { status: 500 })))
    const { result } = run()
    await waitFor(() => expect(result.current.state).toBe('failed'), { timeout: 8000 })
  })

  it('keeps a name whose grade cannot be read', async () => {
    server.use(http.get('*/academics/students/:id', () => new HttpResponse(null, { status: 500 })))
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
