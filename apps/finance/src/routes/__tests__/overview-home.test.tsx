/**
 * Finance overview (design 2.0, finance/overview/home). Mocked at the API
 * boundary: the figures drawn are the server's, a figure it does not send is
 * left out, and each role gets only the jobs it may do.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import type * as UiModule from '@edforge/ui'
import en from '@edforge/i18n/locales/en/payments.json'

const h = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  navigate: vi.fn(),
  personas: ['accountant'] as string[],
  remind: false,
  phone: false,
  online: true,
}))

vi.mock('@edforge/api-client', async (original) => ({
  ...(await original<object>()),
  apiGet: (...a: unknown[]) => h.apiGet(...a),
  apiPost: (...a: unknown[]) => h.apiPost(...a),
}))
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }))
vi.mock('@edforge/abac', () => ({ useFinanceFlag: () => false, usePersonas: () => h.personas, usePermission: () => true, useIsTenantAdmin: () => false }))
vi.mock('@edforge/ui', async (original) => ({ ...(await original<typeof UiModule>()), useIsPhone: () => h.phone, useOnlineStatus: () => h.online }))
vi.mock('../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's' }) }))
vi.mock('../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2027-02-10', useSchoolTimeZone: () => 'America/Denver' }))
vi.mock('../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'USD', locale: 'en-US', timezone: 'America/Denver', calendarSystem: 'gregorian' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => h.navigate, useSearch: () => ({}) }))
vi.mock('@edforge/i18n', () => {
  const find = (key: string) => key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], en)
  const t = (key: string, o: Record<string, unknown> = {}) => {
    const text = (typeof o.count === 'number' ? find(`${key}_${o.count === 1 ? 'one' : 'other'}`) : undefined) ?? find(key)
    return typeof text === 'string' ? text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(o[name])) : key
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }), normalizePlatformLanguage: (l: string) => l }
})

import { OverviewHome as Overview } from '../overview-home'

const summary = (over: Record<string, unknown> = {}) => ({
  totalInvoiced: 4000,
  totalCollected: 3000,
  outstanding: 1000,
  agingReport: [
    { label: 'Current', minDays: 0, maxDays: 0, count: 1, amount: 400 },
    { label: '31-60', minDays: 31, maxDays: 60, count: 1, amount: 600 },
  ],
  cashToday: { date: '2027-02-10', total: 900, paymentCount: 2, byMethod: { cash: 650, cheque: 250 }, lastPaymentAt: null },
  recentPayments: [],
  ...over,
})
const late = (id: string, days: number, amount: number) => ({
  id, studentId: id, studentName: `Kid ${id}`, overdueAmount: amount, oldestDaysLate: days,
  payerContact: { name: `Parent ${id}`, phone: '555-0100', source: 'guardian' },
})
const PAYMENT = { id: 'p1', amount: 900, gateway: 'cash', status: 'completed', studentName: 'Kid 1', receiptNumber: 'R-7', paidAt: '2027-02-10T16:00:00Z', createdAt: '2027-02-10T16:00:00Z' }
const bucket = (count: number, amount: number) => ({ count, amount })
const PAID_TODAY = {
  schoolId: 's', completed: bucket(2, 900), partiallyRefunded: { count: 0, amount: 0, refundedAmount: 0, netAmount: 0 },
  refunded: bucket(0, 0), voided: bucket(0, 0), pending: bucket(0, 0), failed: bucket(0, 0),
  netCollected: 900, totalRefunded: 0, totalCount: 2, generatedAt: '2027-02-10T17:00:00Z',
}

const reads: { year: unknown; term: unknown; late: unknown; periods: unknown[]; fees: unknown[] } = { year: null, term: null, late: null, periods: [], fees: [] }
const refused = () => Promise.reject(Object.assign(new Error('503'), { response: { status: 503, data: {} } }))

function answer(url: string, params: Record<string, unknown> = {}) {
  if (url.endsWith('/academic-years/current')) return Promise.resolve({ yearId: 'y', name: '2026-27', isCurrent: true, status: 'active', startDate: '2026-08-01', endDate: '2027-06-15' })
  if (url.endsWith('/academic-years')) return Promise.resolve([{ yearId: 'y', name: '2026-27', isCurrent: true, status: 'active', startDate: '2026-08-01', endDate: '2027-06-15' }])
  if (url.endsWith('/grading-periods')) return Promise.resolve(reads.periods)
  if (url.endsWith('/payments/summary')) return Promise.resolve(PAID_TODAY)
  if (url.endsWith('/payments')) return Promise.resolve({ items: [PAYMENT], hasMore: false })
  if (url.includes('student-accounts')) return reads.late === 'fail' ? refused() : Promise.resolve(reads.late)
  if (url.includes('dashboard')) {
    if (params.from) return Promise.resolve(reads.term)
    return reads.year === 'fail' ? refused() : Promise.resolve(reads.year)
  }
  if (url.includes('fee-structures')) return Promise.resolve({ items: reads.fees, hasMore: false })
  if (url.includes('/finance/flags/my')) return Promise.resolve({ switches: { finRemindSend: h.remind, finDeliveryStatus: false } })
  return Promise.reject(new Error(`unmocked ${url}`))
}

function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const tree = () => (
    <QueryClientProvider client={client}>
      <Overview />
    </QueryClientProvider>
  )
  const view = render(tree())
  return { again: () => view.rerender(tree()) }
}

beforeEach(() => {
  h.apiGet.mockReset().mockImplementation(answer)
  h.apiPost.mockReset()
  h.navigate.mockReset()
  h.personas = ['accountant']
  h.remind = false
  h.phone = false
  h.online = true
  onlineManager.setOnline(true)
  reads.year = summary()
  reads.term = null
  reads.periods = []
  reads.fees = []
  reads.late = { items: [late('1', 45, 600), late('2', 33, 100)], hasMore: false }
})
afterEach(cleanup)

const page = () => document.body.textContent ?? ''

describe('Finance overview', () => {
  it('leads with the late families and the people to phone', async () => {
    open()
    expect(await screen.findByText('2 families are more than 30 days late')).toBeInTheDocument()
    expect(page()).toContain('$700 between them.')
    expect(screen.getByRole('link', { name: 'Call Parent 1' })).toHaveAttribute('href', 'tel:5550100')
    expect(screen.getByText('See who is late')).toHaveAttribute('href', '/finance/accounts?chip=late')
    expect(screen.queryByRole('button', { name: /Send .* reminder/ })).toBeNull()
  })

  it('draws the counter, what is still to come and today’s payments', async () => {
    open()
    expect(await screen.findByText('Received today · 2 payments, $900')).toBeInTheDocument()
    expect(page()).toContain('In 2 payments · $650 cash to count')
    expect(page()).toContain('$1,000 still to come in')
    expect(page()).not.toContain('since ')
    expect(page()).toContain('Collected $3,000 of $4,000 this year')
  })

  it('says since when, and this term, when the server sends both', async () => {
    h.personas = ['principal']
    reads.year = summary({ cashToday: { date: '2027-02-10', total: 900, paymentCount: 2, byMethod: { cash: 900 }, lastPaymentAt: null, firstPaymentAt: '2027-02-10T15:05:00Z' } })
    reads.periods = [{ termId: 't', yearId: 'y', name: 'Winter term', startDate: '2027-01-04', endDate: '2027-03-19' }]
    reads.term = summary({ totalInvoiced: 1500, collectedOnBills: 1200 })
    open()
    await vi.waitFor(() => expect(page()).toContain('Collected $1,200 of $1,500 this winter term'))
    expect(page()).toContain('since 8:05 AM')
    expect(page()).toContain('Winter term · February 2027')
  })

  it('leaves the counter out when the server sends none, never a 0', async () => {
    reads.year = summary({ cashToday: undefined })
    open()
    await screen.findByText('$1,000 still to come in')
    expect(screen.queryByText('At the counter today')).toBeNull()
  })

  it('claims no count when the late list is short', async () => {
    reads.late = { items: [late('1', 45, 600)], hasMore: false, partial: true }
    open()
    expect(await screen.findByText('The late families didn’t load')).toBeInTheDocument()
    expect(page()).not.toContain('more than 30 days late')
  })

  it('takes every list from the summary when the server sends them, and reads none of them again', async () => {
    reads.periods = [{ termId: 't', yearId: 'y', name: 'Winter term', startDate: '2027-01-04', endDate: '2027-03-19' }]
    reads.year = summary({
      overview: { late: [late('1', 45, 600), late('2', 33, 100)], today: PAID_TODAY, latest: [PAYMENT], term: { collectedOnBills: 1200, totalInvoiced: 1500, truncated: false }, unread: [] },
    })
    open()
    expect(await screen.findByText('2 families are more than 30 days late')).toBeInTheDocument()
    expect(screen.getByText('Received today · 2 payments, $900')).toBeInTheDocument()
    expect(page()).toContain('Collected $1,200 of $1,500 this winter term')
    const urls = h.apiGet.mock.calls.map(([url]) => String(url))
    expect(urls.filter((u) => /student-accounts|\/payments|academic-years$/.test(u))).toEqual([])
    expect(urls.filter((u) => u.includes('dashboard'))).toHaveLength(1)
  })

  it('says which list the server could not read, never that nothing is owed or received', async () => {
    reads.year = summary({ overview: { unread: ['late', 'today', 'latest'] } })
    open()
    expect(await screen.findByText('The late families didn’t load')).toBeInTheDocument()
    expect(screen.getByText('Today’s payments didn’t load')).toBeInTheDocument()
    expect(page()).not.toContain('more than 30 days late')
    expect(screen.getByText('$1,000 still to come in')).toBeInTheDocument()
  })

  it('keeps the late families and today’s payments when the figures fail', async () => {
    reads.year = 'fail'
    open()
    expect(await screen.findByText('This term’s figures didn’t load')).toBeInTheDocument()
    expect(await screen.findByText('2 families are more than 30 days late')).toBeInTheDocument()
    expect(await screen.findByText('Received today · 2 payments, $900')).toBeInTheDocument()
  })

  it.each([
    ['grading-periods', 'This term’s figures didn’t load'],
    ['/payments/summary', 'Today’s total didn’t load'],
    ['fee-structures', 'The fee plans didn’t load'],
  ])('says when the %s read fails', async (path, message) => {
    if (path === 'fee-structures') reads.year = summary({ totalInvoiced: 0, outstanding: 0 })
    h.apiGet.mockImplementation((url: string, params?: Record<string, unknown>) => (url.includes(path) ? refused() : answer(url, params)))
    open()
    // Some of these reads retry a 5xx twice before they give up.
    expect(await screen.findByText(message, {}, { timeout: 8000 })).toBeInTheDocument()
  }, 15000)

  it('gives the vice principal no money jobs and no reminder', async () => {
    h.personas = ['vice-principal']
    h.remind = true
    open()
    await screen.findByText('2 families are more than 30 days late')
    expect(page()).toContain('The accountant or principal sends the reminders.')
    expect(screen.queryByText('Take payment')).toBeNull()
    expect(screen.queryByText('Bill students')).toBeNull()
    expect(screen.queryByRole('button', { name: /reminder/ })).toBeNull()
  })

  it('sends a reminder for each late student only after asking, where the school sends them', async () => {
    h.remind = true
    h.apiPost.mockResolvedValue({ quietDays: 7, results: [{ studentId: '1', status: 'sent' }, { studentId: '2', status: 'sent' }] })
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Send 2 reminders' }))
    expect(h.apiPost).not.toHaveBeenCalled()
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Send 2 reminders' }))
    await waitFor(() => expect(h.apiPost).toHaveBeenCalledWith('/finance/schools/s/fee-reminders', expect.objectContaining({ studentIds: ['1', '2'] }), expect.anything()))
  })

  it('turns the open confirm off when the connection drops, so no send waits for it to come back', async () => {
    h.remind = true
    const view = open()
    fireEvent.click(await screen.findByRole('button', { name: 'Send 2 reminders' }))
    const sheet = await screen.findByRole('alertdialog')
    h.online = false
    onlineManager.setOnline(false)
    view.again()
    const confirm = within(sheet).getByRole('button', { name: 'Send 2 reminders' })
    expect(confirm).toBeDisabled()
    expect(sheet).toHaveTextContent('No internet. Sending reminders needs a connection.')
    expect(within(sheet).getByRole('button', { name: 'Cancel' })).toBeEnabled()
    fireEvent.click(confirm)
    onlineManager.setOnline(true)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(h.apiPost).not.toHaveBeenCalled()
  })

  it('shows Getting started when nothing is set up or billed', async () => {
    h.personas = ['admin']
    reads.year = summary({ totalInvoiced: 0, totalCollected: 0, outstanding: 0, agingReport: [], cashToday: undefined })
    reads.late = { items: [], hasMore: false }
    open()
    expect(await screen.findByRole('button', { name: 'Set up fees' })).toBeInTheDocument()
  })

  it('keeps the last figures with their time offline, and turns the money jobs and reminders off', async () => {
    h.remind = true
    const view = open()
    await screen.findByText('Received today · 2 payments, $900')
    h.online = false
    view.again()
    expect(screen.getByRole('status')).toHaveTextContent(/^No internet\. Showing figures from .+\. You can’t make changes until you’re back online\.$/)
    expect(page()).toContain('$1,000 still to come in')
    expect(screen.queryByRole('link', { name: /Take payment/ })).toBeNull()
    for (const name of [/Take payment/, /Bill students/]) {
      expect(screen.getByRole('button', { name })).toHaveAttribute('aria-disabled', 'true')
    }
    expect(screen.getByRole('button', { name: /Send .*reminder/ })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('button', { name: /Send .*reminder/ })).toHaveAccessibleDescription('Sending needs a connection.')
    // Nothing is kept to go later.
    expect(page()).not.toMatch(/as soon as|sent when/)
  })

  it('states nothing when it opens offline with nothing kept', () => {
    h.online = false
    onlineManager.setOnline(false)
    open()
    expect(screen.getByRole('status')).toHaveTextContent('No internet. This page needs a connection.')
    expect(screen.queryByRole('button', { name: /Take payment/ })).toBeNull()
    expect(page()).not.toContain('$')
    expect(h.apiGet).not.toHaveBeenCalled()
  })

  it('links to the Collections report, for a role with no money job too', async () => {
    h.personas = ['vp']
    open()
    expect(await screen.findByRole('link', { name: 'Month by month is in Reports' })).toHaveAttribute('href', '/finance/reports/collections')
    expect(screen.getByRole('link', { name: 'Reports' })).toHaveAttribute('href', '/finance/reports/collections')
    fireEvent.click(screen.getByRole('button', { name: 'Reports' }))
    expect(h.navigate).toHaveBeenCalledWith({ to: '/reports/collections' })
  })
})
