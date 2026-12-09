/**
 * S4-08 (#872, L-19): the desktop Invoices page reads one server page of the
 * year's invoices, the year's dashboard summary and the year's invoice
 * totals, never the year drained. Against the real finance services and
 * MSW: one `invoices?academicYear=&limit=50` read, one
 * `dashboard/summary?academicYear=`, one `invoices/totals?academicYear=&monthBy=due`,
 * and filters go to the list API.
 * Load more reads the next page with the server's cursor, once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../../../../test-utils/mocks/server'
import { paritySummary } from '../../../../../../../test-utils/fixtures/parity-school'

const h = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))

vi.mock('@edforge/auth', () => ({ getIdToken: async () => 'test-token' }))
vi.mock('@edforge/abac', async (original) => ({ ...(await original<object>()), usePermission: () => true, useIsConcessionApprover: () => true }))
vi.mock('@edforge/ui', async (original) => ({ ...(await original<object>()), useIsPhone: () => false }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'sch-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-22', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../hooks/useSchoolGradeOptions', () => ({ useSchoolGradeOptions: () => ({ options: [{ value: '', label: 'All' }] }) }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', locale: 'en-US', timezone: 'Asia/Kathmandu', numberFormat: 'south_asian' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
  normalizePlatformLanguage: (l: string) => l,
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
  useSearch: () => h.search,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))

import Page from '../index'

const INVOICE = {
  id: 'i1', schoolId: 'sch-1', invoiceNumber: 'INV-0001', studentId: 'aahil', studentName: 'Aahil Ansari', gradeLevel: '3',
  academicYear: '2083', billingPeriod: 'Kartik 2083', status: 'issued', issuedDate: '2026-10-20', dueDate: '2026-11-30',
  lineItems: [], subtotal: 9300, discountAmount: 0, taxAmount: 0, totalAmount: 9300, amountPaid: 0, amountDue: 9300,
  currency: 'NPR', createdAt: '2026-10-20T00:00:00Z', updatedAt: '2026-10-20T00:00:00Z',
}

const paths: string[] = []
const record = ({ request }: { request: Request }) => {
  const url = new URL(request.url)
  paths.push(url.pathname.replace(/^\/api/, '') + url.search)
}
const reads = (part: string) => paths.filter((p) => p.includes(part))
const listReads = () => paths.filter((p) => /\/invoices(\?|$)/.test(p))

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}><Page /></QueryClientProvider>)
}

beforeEach(() => {
  paths.length = 0
  h.search = {}
  server.events.on('request:start', record)
  server.use(
    http.get('*/schools/:schoolId/academic-years', () =>
      HttpResponse.json({ items: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], hasMore: false })),
    http.get('*/finance/schools/:schoolId/dashboard/summary', () => HttpResponse.json({ ...paritySummary(), draftTotals: { count: 2, amount: 4000 } })),
    http.get('*/finance/schools/:schoolId/invoices/totals', () =>
      HttpResponse.json({
        schoolId: 'sch-1', asOf: '2026-11-22', calendarSystem: 'gregorian', monthBy: 'due', count: 2, billed: 18600, collected: 0, owed: 18600,
        byStatus: [{ status: 'issued', count: 2, billed: 18600, collected: 0, owed: 18600 }],
        open: { count: 2, billed: 18600, collected: 0, owed: 18600 }, late: { count: 0, billed: 0, collected: 0, owed: 0 },
        byMonth: [{ month: '2026-11', startDate: '2026-11-01', endDate: '2026-11-30', count: 2, billed: 18600, collected: 0, owed: 18600 }],
        byPeriod: [], truncated: false,
      })),
    http.get('*/finance/schools/:schoolId/invoices', ({ request }) => {
      const next = new URL(request.url).searchParams.get('cursor')
      return HttpResponse.json(next ? { items: [{ ...INVOICE, id: 'i2', invoiceNumber: 'INV-0002' }], hasMore: false } : { items: [INVOICE], hasMore: true, lastEvaluatedKey: 'n1' })
    }),
    http.get('*/finance/*', () => HttpResponse.json({ items: [], hasMore: false })),
    http.get('*/schools/:schoolId/*', () => HttpResponse.json({ items: [], hasMore: false })),
  )
})
afterEach(() => {
  server.events.removeListener('request:start', record)
  cleanup()
})

describe('Invoices reads (S4-08)', () => {
  it('reads one page of the year and the year summary, once each, and does not drain the year', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByText('INV-0001')).toBeInTheDocument(), { timeout: 5000 })
    await waitFor(() => expect(reads('/dashboard/summary')).toHaveLength(1), { timeout: 5000 })
    // Let any follow-up page a drain would chain show up before asserting.
    await new Promise((r) => setTimeout(r, 50))

    expect(listReads()).toEqual(['/finance/schools/sch-1/invoices?academicYear=2083&limit=50'])
    expect(reads('/dashboard/summary')).toEqual(['/finance/schools/sch-1/dashboard/summary?academicYear=2083'])
    // The month strip and the chip counts: the year's totals, once.
    expect(reads('/invoices/totals')).toEqual(['/finance/schools/sch-1/invoices/totals?academicYear=2083&monthBy=due'])
    expect(paths.filter((p) => /\/academic-years(\?|$)/.test(p))).toHaveLength(1)
    // The rest of the page: the year's terms and the fee structures (for the repeats rule), once each.
    expect(reads('/grading-periods')).toHaveLength(1)
    expect(reads('/fee-structures')).toHaveLength(1)
    // Removed: the year's invoices drained (13 pages at scale).
    expect(paths).toHaveLength(6)
    expect(paths.filter((p) => /\/payments(\?|$)/.test(p))).toEqual([])
    expect(document.querySelector('[data-testid="figure-owed"]')?.getAttribute('data-value')).toBe('20000000')
  })

  it('sends Open to the list API as one comma list of statuses', async () => {
    h.search = { chip: 'open' }
    renderPage()
    await waitFor(() => expect(listReads()).toHaveLength(1), { timeout: 5000 })
    expect(new URL('http://x' + listReads()[0]).searchParams.get('status')).toBe('issued,partially_paid,overdue')
  })

  it('sends a status, the grade and a search to the list API', async () => {
    h.search = { chip: 'paid', grade: '3', q: 'aahil' }
    renderPage()
    await waitFor(() => expect(listReads()).toHaveLength(1), { timeout: 5000 })
    const url = new URL('http://x' + listReads()[0])
    expect(Object.fromEntries(url.searchParams)).toEqual({ academicYear: '2083', status: 'paid', gradeLevel: '3', search: 'aahil', limit: '50' })
  })

  it('Load more reads the next page once', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByText('INV-0001')).toBeInTheDocument(), { timeout: 5000 })
    fireEvent.click(screen.getByRole('button', { name: /invoicesMonth\.phone\.loadMore/ }))
    await waitFor(() => expect(screen.getByText('INV-0002')).toBeInTheDocument(), { timeout: 5000 })
    expect(listReads()).toHaveLength(2)
    expect(listReads()[1]).toContain('cursor=n1')
  })
})
