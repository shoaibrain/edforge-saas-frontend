/**
 * S4-07 (#871): Bill students step 1 reads the preview endpoint, never the
 * school's year of invoices (every page) or its payments (every page).
 * Against the real finance services and MSW: opened with no one picked, the
 * page reads no invoice or payment list at all; opened on a child, it reads
 * that child's payables (their own invoices and account, once), the
 * server's billable fees and the invoice preview, and still no school list.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { render, waitFor, cleanup, screen, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../../../../test-utils/mocks/server'
import { summaryOf } from '../../../../lib/finance/__tests__/summary-fixture'

vi.mock('@edforge/auth', () => ({ getIdToken: async () => 'test-token' }))
vi.mock('@edforge/abac', async (original) => ({ ...(await original<object>()), usePermission: () => true, useIsConcessionApprover: () => true }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-20', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', locale: 'en-US', calendarSystem: 'gregorian', timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
  normalizePlatformLanguage: (l: string) => l,
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))

import { BillStudentsPage } from '../BillStudentsPage'

const TECH = { id: 'tech', schoolId: 'sch-1', name: 'Technology Fee', feeType: 'tuition', amount: 1000, frequency: 'quarterly', gradeLevels: [], isActive: true, academicYear: '2083', academicYearId: 'y', taxRate: 0, taxType: 'none', effectiveFrom: '2026-04-14', createdAt: '', updatedAt: '' }

const calls: string[] = []
const record = ({ request }: { request: Request }) => {
  const url = new URL(request.url)
  calls.push(`${request.method} ${url.pathname.replace(/^\/api/, '')}${url.search}`)
}
const gets = (re: RegExp) => calls.filter((c) => c.startsWith('GET ') && re.test(c))

function renderPage(initial?: { studentId: string; studentName?: string }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}><BillStudentsPage schoolId="sch-1" initial={initial} /></QueryClientProvider>)
}

beforeEach(() => {
  calls.length = 0
  server.events.on('request:start', record)
  server.use(
    http.get('*/schools/:schoolId/academic-years', () =>
      HttpResponse.json({ items: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], hasMore: false })),
    http.get('*/schools/:schoolId/academic-years/:yearId/grading-periods', () =>
      HttpResponse.json({ items: [{ termId: 't2', name: 'Second Term', termType: 'term', startDate: '2026-08-17', endDate: '2026-12-15' }] })),
    http.get('*/finance/schools/:schoolId/fee-structures', () => HttpResponse.json({ items: [TECH], hasMore: false })),
    http.get('*/finance/schools/:schoolId/dashboard/summary', () => HttpResponse.json(summaryOf({}))),
    http.get('*/finance/schools/:schoolId/students/:studentId/billable-fees', () =>
      HttpResponse.json({ gradeLevel: '9', fees: [{ feeStructureId: 'tech', applies: true, autoAppliedAtEnrollment: false }] })),
    http.get('*/finance/schools/:schoolId/student-accounts', () =>
      HttpResponse.json({ items: [{ id: 'a', studentId: 'stu-1', schoolId: 'sch-1', balance: 0, totalPaid: 0, lastPaymentDate: '2026-11-12', createdAt: '', updatedAt: '' }], hasMore: false })),
    http.get('*/finance/schools/:schoolId/invoices', () => HttpResponse.json({ items: [], hasMore: false })),
    http.post('*/finance/schools/:schoolId/invoices/preview', () =>
      HttpResponse.json({ lines: [{ kind: 'fee', feeStructureId: 'tech', name: 'Technology Fee', amount: 1000, discount: 0, taxAmount: 0, total: 1000 }], subtotal: 1000, discountTotal: 0, taxTotal: 0, total: 1000, blockers: [] })),
    http.get('*', () => HttpResponse.json({ items: [], hasMore: false })),
  )
})
afterEach(() => {
  server.events.removeListener('request:start', record)
  cleanup()
})

describe('Bill students reads (S4-07)', () => {
  it('with no one picked, reads no invoice or payment list', async () => {
    renderPage()
    await waitFor(() => expect(gets(/\/fee-structures/)).toHaveLength(1), { timeout: 5000 })
    await waitFor(() => expect(gets(/\/dashboard\/summary/)).toHaveLength(1), { timeout: 5000 })
    // Removed: the year's invoices (5 pages at scale) and the school's payments (3 pages).
    expect(gets(/\/invoices(\?|$)/)).toEqual([])
    expect(gets(/\/payments(\?|$)/)).toEqual([])
  })

  it("on a child, reads the child's payables once, the billable fees and the preview, and no school list", async () => {
    renderPage({ studentId: 'stu-1', studentName: 'Aashik Gupta' })
    await waitFor(() => expect(calls.filter((c) => c.startsWith('POST ') && c.includes('/invoices/preview'))).toHaveLength(1), { timeout: 5000 })

    expect(gets(/\/invoices(\?|$)/)).toEqual(['GET /finance/schools/sch-1/invoices?studentId=stu-1&limit=100'])
    expect(gets(/\/student-accounts(\?|$)/)).toEqual(['GET /finance/schools/sch-1/student-accounts?studentId=stu-1'])
    // The default pick is this month until the terms arrive, then the term the school is in.
    expect(gets(/\/billable-fees/).at(-1)).toContain('billingPeriod=Second+Term+2026')
    expect(gets(/academicYear=2083&/).filter((c) => c.includes('/invoices?'))).toEqual([])
    expect(gets(/\/payments(\?|$)/)).toEqual([])
  })
})

describe('BillStudentsPage when the school year is not read', () => {
  it('says the read failed and offers it again, with no month count', async () => {
    server.use(http.get('*/schools/:schoolId/academic-years', () => new HttpResponse(null, { status: 500 })))
    renderPage()
    expect(await screen.findByText('bill.period.readFailed')).toBeInTheDocument()
    expect(screen.queryByText(/bill\.period\.yearNote/)).not.toBeInTheDocument()
    const before = gets(/academic-years$|academic-years\?/).length
    fireEvent.click(screen.getByRole('button', { name: 'bill.period.retry' }))
    await waitFor(() => expect(gets(/academic-years$|academic-years\?/).length).toBeGreaterThan(before))
  })
})
