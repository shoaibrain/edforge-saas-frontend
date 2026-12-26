/**
 * S4-07 (#871): Fee structures reads fee structures and their usage summary.
 * Against the real finance services and MSW, the page reads the school's
 * years, the fee structures (once), the year's `fee-structures/usage` (once)
 * and the school's grades, and no invoices or agreements.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../../../test-utils/mocks/server'

const h = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))

vi.mock('@edforge/auth', () => ({ getIdToken: async () => 'test-token' }))
vi.mock('@edforge/abac', async (original) => ({ ...(await original<object>()), usePermission: () => true }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'sch-1' }) }))
vi.mock('../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-22', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', locale: 'en-US', timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => h.navigate, useSearch: () => ({ view: 'list', ...h.search }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import Page from '../fee-structures'

const fee = (id: string, over: Record<string, unknown> = {}) => ({
  id, schoolId: 'sch-1', name: id, academicYear: '2083', academicYearId: 'y', feeType: 'tuition', amount: 1000, currency: 'NPR', taxRate: 0, taxType: 'none',
  frequency: 'monthly', gradeLevels: [], isActive: true, effectiveFrom: '2026-04-14', createdAt: '2026-04-01T00:00:00Z', updatedAt: '', ...over,
})

const paths: string[] = []
const record = ({ request }: { request: Request }) => {
  const url = new URL(request.url)
  paths.push(url.pathname.replace(/^\/api/, '') + url.search)
}
const reads = (part: string) => paths.filter((p) => p.includes(part))

beforeEach(() => {
  paths.length = 0
  h.search = {}
  server.events.on('request:start', record)
  server.use(
    http.get('*/schools/:schoolId/academic-years', () =>
      HttpResponse.json({ items: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], hasMore: false })),
    http.get('*/finance/schools/:schoolId/fee-structures', () =>
      HttpResponse.json({ items: [fee('pri', { name: 'Tuition · Primary', amount: 2800 }), fee('spt', { name: 'Sports Fee', feeType: 'miscellaneous', frequency: 'annual' })], hasMore: false })),
    http.get('*/schools/:schoolId', () => HttpResponse.json({ schoolId: 'sch-1', enabledGradeLevels: ['1', '2'] })),
    http.get('*/finance/*', () => HttpResponse.json({ items: [], hasMore: false })),
  )
})
afterEach(() => {
  server.events.removeListener('request:start', record)
  cleanup()
})

describe('Fee structures reads (S4-07)', () => {
  it("reads the fee structures and the year's usage once each, and no invoices or agreements", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><Page /></QueryClientProvider>)
    await waitFor(() => expect(document.querySelector('[data-row-id="spt"]')).not.toBeNull(), { timeout: 5000 })
    expect(screen.getByRole('button', { name: /feesPage\.chips\.in_use/ })).toHaveTextContent('2')

    expect(paths.filter((p) => /\/fee-structures(\?|$)/.test(p))).toHaveLength(1)
    await waitFor(() => expect(reads('/fee-structures/usage')).toEqual(['/finance/schools/sch-1/fee-structures/usage?academicYear=2083']))
    expect(reads('/academic-years')).toHaveLength(1)
    // Removed: the year's invoices (every page) and every agreement.
    expect(reads('/invoices')).toEqual([])
    expect(reads('/agreements')).toEqual([])
    expect(reads('/payments')).toEqual([])
    expect(reads('/student-accounts')).toEqual([])
    expect(paths.filter((p) => !/\/academic-years|\/fee-structures|\/schools\/sch-1$/.test(p.split('?')[0]))).toEqual([])
  })
})
