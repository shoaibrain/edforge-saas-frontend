import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../../../../test-utils/mocks/server'
import { sampleSchoolHandlers } from '../../../../../../../test-utils/mocks/sample-school'
import { SAMPLE } from '../../../../../../../test-utils/fixtures/sample-school'
import { useAbsentToday } from '../useAbsentToday'

const wrapper = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('useAbsentToday', () => {
  let asked: URL[] = []
  afterEach(() => { vi.useRealTimers(); server.events.removeAllListeners() })
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(SAMPLE.now.iso))
    asked = []
    server.use(...sampleSchoolHandlers())
    server.events.on('request:start', ({ request }) => asked.push(new URL(request.url)))
  })

  it('leaves late arrivals unread until the list is shown', async () => {
    const { result } = renderHook(() => useAbsentToday(SAMPLE.school.id, SAMPLE.year.id, { canRead: true, shown: false }), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.byStudent).not.toBeNull(), { timeout: 8000 })
    const statuses = asked.filter((u) => u.pathname.endsWith('/academics/attendance')).map((u) => u.searchParams.get('status'))
    expect(statuses).toEqual(['absent,excused'])
  })

  it('asks for a guardian only for those who are out, never for late arrivals', async () => {
    const { result } = renderHook(() => useAbsentToday(SAMPLE.school.id, SAMPLE.year.id, { canRead: true, shown: true }), { wrapper: wrapper() })
    await waitFor(() => expect([...(result.current.byStudent?.values() ?? [])].some((a) => a.late)).toBe(true), { timeout: 8000 })
    const reads = asked.filter((u) => u.pathname.endsWith('/academics/attendance'))
    const withContact = reads.filter((u) => u.searchParams.get('include') === 'guardianContact')
    expect(withContact.map((u) => u.searchParams.get('status'))).toEqual(['absent,excused'])
    expect([...result.current.byStudent!.values()].filter((a) => a.late).every((a) => a.guardian === null)).toBe(true)
  })

  it('lists who is out without a school year, whose day can never be read', async () => {
    const { result } = renderHook(() => useAbsentToday(SAMPLE.school.id, null, { canRead: true, shown: true }), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.byStudent).not.toBeNull(), { timeout: 8000 })
    await waitFor(() => expect(result.current.loading).toBe(false), { timeout: 8000 })
    expect(result.current.byStudent!.size).toBeGreaterThan(0)
    expect(result.current.taken).toBeNull()
  })

  it('counts the late arrivals the class sheets have and the daily register does not list', async () => {
    server.use(http.get('*/academics/attendance/overview', () => HttpResponse.json({ todaySummary: { late: 40 }, sectionCompletion: { sections: [] } })))
    const { result } = renderHook(() => useAbsentToday(SAMPLE.school.id, SAMPLE.year.id, { canRead: true, shown: true }), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.lateOnSheets).toBeGreaterThan(0), { timeout: 8000 })
    const listed = [...result.current.byStudent!.values()].filter((a) => a.late).length
    expect(result.current.lateOnSheets).toBe(40 - listed)
  })
})
