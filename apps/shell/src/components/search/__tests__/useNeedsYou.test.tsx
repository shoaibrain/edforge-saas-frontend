// The design's accountant at Alder Ridge School on Wednesday February 10 2027: two receipts not yet sent.
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { server } from '../../../../../../test-utils/mocks/server'
import { sampleSchoolHandlers } from '../../../../../../test-utils/mocks/sample-school'
import { SAMPLE } from '../../../../../../test-utils/fixtures/sample-school'

vi.mock('@edforge/abac', () => ({ usePermissionCheck: () => () => true }))
vi.mock('../../../hooks/useAttendanceMode', () => ({ useAttendanceMode: () => 'daily' }))
vi.mock('../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver', currency: 'USD', locale: 'en-US' }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: SAMPLE.school.id }) }))
vi.mock('../../home/phone/hooks', () => ({ useWholeMoney: () => (n: number) => `$${n.toLocaleString('en-US')}` }))
vi.mock('@edforge/date-utils', async (orig) => ({ ...(await orig<object>()), schoolToday: () => '2027-02-10' }))

import { useNeedsYou } from '../useNeedsYou'

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
)

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => server.use(...sampleSchoolHandlers({ persona: 'accountant' })))

describe('the accountant’s search before typing', () => {
  it('offers to send the receipts that haven’t gone, first under Needs you', async () => {
    const { result } = renderHook(() => useNeedsYou('accountant', true), { wrapper })
    await waitFor(() => expect(result.current.jobs).toHaveLength(1), { timeout: 5000 })
    expect(result.current.jobs[0]).toMatchObject({ title: 'Send 2 receipts', href: '/home?receipts=send' })
    expect(result.current.needs[0]).toMatchObject({ title: '2 payments need a receipt', detail: '$13,050, this morning' })
  })
})
