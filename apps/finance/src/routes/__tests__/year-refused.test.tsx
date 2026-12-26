/**
 * B34 (frontend part): the server refuses an Accountant the school's academic
 * years. Overview, Invoices and Payments must say the role can't see the year,
 * never "No academic year is set up yet" or an endless spinner, and must not
 * retry the refusal. Mocked at the apiGet boundary with a real 403 envelope.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import type { ComponentType } from 'react'
import { retryTransient } from '@edforge/api-client/errors'
import en from '@edforge/i18n/locales/en/payments.json'

const YEARS_URL = '/schools/s-1/academic-years'
const h = vi.hoisted(() => ({ apiGet: vi.fn(), yearsResponse: undefined as unknown }))

vi.mock('@edforge/api-client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  apiGet: (...a: unknown[]) => h.apiGet(...a),
}))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))
vi.mock('@edforge/abac', () => ({ useFinanceFlag: () => false, useIsConcessionApprover: () => true, usePermission: () => true, usePersonas: () => ['accountant'], useIsTenantAdmin: () => false }))
vi.mock('../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's-1' }) }))
vi.mock('../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-24', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../hooks/useSchoolGradeOptions', () => ({ useSchoolGradeOptions: () => ({ options: [{ value: '', label: 'All' }] }) }))
vi.mock('../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', locale: 'en-US', dateFormat: 'YYYY-MM-DD', calendarSystem: 'bikram_sambat', enableDualDateDisplay: true, timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useSearch: () => ({}),
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { state: {} } }),
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
}))
vi.mock('@edforge/i18n', () => {
  const t = (key: string) => {
    const text = key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], en)
    return typeof text === 'string' ? text : key
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }), normalizePlatformLanguage: (l: string) => l }
})

import Overview from '../overview'
import InvoicesPage from '../billing/invoices'
import PaymentsPage from '../billing/payments'
import RepeatsPage from '../billing/invoices/repeats'

const refused = Object.assign(new Error('Request failed with status code 403'), {
  response: { status: 403, data: { statusCode: 403, errorCode: 'FORBIDDEN', message: 'Insufficient permissions', timestamp: '2026-11-24T06:00:00.000Z', requestId: 'req-test', path: YEARS_URL } },
})
const failed = Object.assign(new Error('Request failed with status code 503'), { response: { status: 503, data: { statusCode: 503, message: 'Unavailable' } } })

function renderPage(Page: ComponentType) {
  // The app's own default: a refusal is never retried.
  const client = new QueryClient({ defaultOptions: { queries: { retry: retryTransient(1), retryDelay: 0 } } })
  return render(
    <QueryClientProvider client={client}>
      <Page />
    </QueryClientProvider>,
  )
}

const yearCalls = () => h.apiGet.mock.calls.filter(([url]) => url === YEARS_URL).length

beforeEach(() => {
  h.apiGet.mockReset()
  h.apiGet.mockImplementation((url: string) => (url === YEARS_URL ? Promise.reject(h.yearsResponse) : new Promise(() => {})))
  h.yearsResponse = refused
})

describe.each([
  ['Finance overview', Overview],
  ['Invoices', InvoicesPage],
  ['Payments', PaymentsPage],
])('%s when the school year is refused', (_name, Page) => {
  it('says the role cannot see the school year, asked once', async () => {
    renderPage(Page)
    expect(await screen.findByText(en.yearAccess.refused)).toBeInTheDocument()
    expect(screen.queryByText(en.invoicesMonth.noYear)).toBeNull()
    expect(yearCalls()).toBe(1)
  })

  it('offers a retry when the years fail to load for another reason', async () => {
    h.yearsResponse = failed
    renderPage(Page)
    expect(await screen.findByText(en.yearAccess.failed)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: en.yearAccess.retry })).toBeInTheDocument()
    await waitFor(() => expect(yearCalls()).toBe(2))
  })
})

describe.each([
  ['Invoices', InvoicesPage],
  ['Payments', PaymentsPage],
  ['Review repeats', RepeatsPage],
])('%s offline, before the school year was ever read', (_name, Page) => {
  afterEach(() => onlineManager.setOnline(true))

  it('says the year could not load, not that none is set up', async () => {
    onlineManager.setOnline(false)
    renderPage(Page)
    expect(await screen.findByText(en.yearAccess.failed)).toBeInTheDocument()
    expect(screen.queryByText(en.invoicesMonth.noYear)).toBeNull()
    expect(screen.getByRole('button', { name: en.yearAccess.retry })).toBeInTheDocument()
  })
})
