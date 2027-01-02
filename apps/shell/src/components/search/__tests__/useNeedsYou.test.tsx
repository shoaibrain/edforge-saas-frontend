// The design's accountant at Alder Ridge School on Wednesday February 10 2027: two receipts not yet sent.
import { renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { server } from '../../../../../../test-utils/mocks/server'
import { sampleSchoolHandlers } from '../../../../../../test-utils/mocks/sample-school'
import { SAMPLE } from '../../../../../../test-utils/fixtures/sample-school'

vi.mock('@edforge/abac', () => ({ usePermissionCheck: () => () => true }))
vi.mock('../../../hooks/useAttendanceMode', () => ({ useAttendanceMode: () => 'daily_presence' }))
vi.mock('../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver', currency: 'USD', locale: 'en-US' }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: SAMPLE.school.id }) }))
vi.mock('../../home/phone/hooks', () => ({ useWholeMoney: () => (n: number) => `$${n.toLocaleString('en-US')}` }))
vi.mock('@edforge/date-utils', async (orig) => ({ ...(await orig<object>()), schoolToday: () => '2027-02-10' }))

import { useNeedsYou } from '../useNeedsYou'

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
)

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
const Fresh = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => server.use(...sampleSchoolHandlers({ persona: 'accountant' })))

describe('the accountant’s search before typing', () => {
  it('offers to send the receipts that haven’t gone, first under Needs you', async () => {
    const { result } = renderHook(() => useNeedsYou('accountant', true), { wrapper })
    await waitFor(() => expect(result.current.jobs).toHaveLength(1), { timeout: 5000 })
    expect(result.current.jobs[0]).toMatchObject({ title: 'Send receipts', href: '/home?receipts=send' })
    expect(result.current.needs[0]).toMatchObject({ title: '2 payments need a receipt', detail: '$13,050, this morning' })
  })
})

describe('a leader’s search before typing', () => {
  it('counts the classes not marked with nothing loaded beforehand', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-02-10T17:48:00Z'))
    onTestFinished(() => void vi.useRealTimers())
    server.use(...sampleSchoolHandlers({ persona: 'admin' }))
    const { result } = renderHook(() => useNeedsYou('admin', true), { wrapper: Fresh })
    await waitFor(() => expect(result.current.needs.map((n) => n.title)).toContain('2 classes haven’t taken attendance'), { timeout: 8000 })
  }, 15000)

  it('says so when the year can’t be read, not that nothing waits', async () => {
    server.use(...sampleSchoolHandlers({ persona: 'admin' }))
    server.use(http.get('*/api/schools/:schoolId/academic-years*', () => new HttpResponse(null, { status: 500 })), http.get('*/api/schools/:schoolId/academic-years/current', () => new HttpResponse(null, { status: 500 })))
    const own = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { result } = renderHook(() => useNeedsYou('admin', true), { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={own}>{children}</QueryClientProvider> })
    await waitFor(() => expect(result.current.needs.map((n) => n.title)).toContain("Today's attendance could not be loaded."), { timeout: 12000 })
  }, 15000)
})
