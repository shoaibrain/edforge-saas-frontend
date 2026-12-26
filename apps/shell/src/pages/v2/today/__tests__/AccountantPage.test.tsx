// The design's accountant at Alder Ridge School, 10:48 AM on Wednesday February 10 2027.
import { fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { server } from '../../../../../../../test-utils/mocks/server'
import { sampleSchoolHandlers } from '../../../../../../../test-utils/mocks/sample-school'
import { sampleScenarios } from '../../../../../../../test-utils/mocks/sample-school-scenarios'
import { SAMPLE } from '../../../../../../../test-utils/fixtures/sample-school'

const navigate = vi.hoisted(() => vi.fn())
const at = vi.hoisted(() => ({ search: {} as Record<string, string> }))
vi.mock('@tanstack/react-router', async (orig) => ({ ...(await orig<object>()), useNavigate: () => navigate,
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { search: at.search } }),
}))
vi.mock('@edforge/abac', () => ({ usePermissionCheck: () => () => true, useFinanceFlag: () => true }))
vi.mock('../../../../lib/shell-context', () => ({ useShell: () => ({ setActiveSchool: () => {} }), useSettings: () => ({ timezone: 'America/Denver', currency: 'USD', locale: 'en-US', dateFormat: 'MMM D, YYYY' }) }))
vi.mock('../useSchoolClock', () => ({ useSchoolClock: () => '10:48' }))
vi.mock('../useTermName', () => ({ useTermName: () => 'Winter term' }))
vi.mock('@edforge/date-utils', async (orig) => ({ ...(await orig<object>()), schoolToday: () => '2027-02-10' }))

import { AccountantPage } from '../AccountantPage'

const hrefs: Record<string, string> = { counter: '/finance/payments/record', accounts: '/finance/accounts', payments: '/finance/payments' }

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } })
  return render(
    <QueryClientProvider client={client}>
      <AccountantPage schoolId={SAMPLE.school.id} href={(to) => hrefs[to] ?? null} />
    </QueryClientProvider>,
  )
}

const wait = { timeout: 5000 }

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => server.use(...sampleSchoolHandlers({ persona: 'accountant' })))

describe('an accountant’s Today', () => {
  it('has the counter, what needs them, the drawer and the latest payments', async () => {
    show()
    expect(await screen.findByText('2 payments need a receipt', undefined, wait)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Take a payment' })).toHaveAttribute('href', '/finance/payments/record')
    expect(screen.getByText(/Blake Bennett and Amelia Adams · \$13,050 this morning/)).toBeInTheDocument()
    expect(screen.getByText('24 invoices are late')).toBeInTheDocument()
    expect(await screen.findByText('1 refund waits for the principal', undefined, wait)).toBeInTheDocument()
    const drawer = within(screen.getByRole('heading', { name: 'Your drawer' }).closest('section')!)
    expect(drawer.getByText('$38,400')).toBeInTheDocument()
    expect(drawer.getByText(/In 14 payments · \d+ in cash, \d+ by card or Apple Pay, \d+ by check, \d+ by bank · since 8:12 AM/)).toBeInTheDocument()
    expect(screen.getByText('Latest 3 of 14, as of 10:48 AM.')).toBeInTheDocument()
    expect(screen.getAllByText(/receipt not sent/)).toHaveLength(2)
  })

  it('finds a student on the accounts list', async () => {
    show()
    const field = await screen.findByRole('searchbox', undefined, wait)
    fireEvent.change(field, { target: { value: ' Ethan ' } })
    fireEvent.submit(field.closest('form')!)
    expect(navigate).toHaveBeenCalledWith({ to: '/finance/accounts', search: { q: 'Ethan' } })
  })

  it('opens already asking when Search’s “Send receipts” brought them', async () => {
    at.search = { receipts: 'send' }
    show()
    const sheet = within(await screen.findByRole('alertdialog', undefined, wait))
    fireEvent.click(sheet.getByRole('button', { name: 'Cancel' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/home', replace: true })
    at.search = {}
  })

  it('sends the missing receipts only once confirmed', async () => {
    const sent: unknown[] = []
    server.use(http.post('/api/finance/schools/:schoolId/billing-messages', async ({ request }) => {
      sent.push(((await request.json()) as { items: unknown[] }).items)
      return HttpResponse.json({ results: [] })
    }))
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Send 2 receipts' }, wait))
    expect(sent).toEqual([])
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Send 2 receipts' }))
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toHaveLength(2)
  })

  const paid = (path: string) => `/api/finance/${path}`
  const down = () => new HttpResponse(null, { status: 500 })
  const drawer = () => screen.findByRole('heading', { name: 'Your drawer' }, wait)

  it('says what couldn’t be read, and never that nothing needs you', async () => {
    let asked = 0
    server.use(
      http.get(paid('schools/:schoolId/dashboard/summary'), () => { asked += 1; return down() }),
      http.get(paid('schools/:schoolId/refunds'), down),
      http.get(paid('flags/my'), down),
    )
    show()
    expect(await screen.findByText("Couldn't load receipts, late invoices and refunds. This list may be incomplete.", undefined, { timeout: 15000 })).toBeInTheDocument()
    expect(screen.queryByText(/Nothing needs you/)).not.toBeInTheDocument()
    const before = asked
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await vi.waitFor(() => expect(asked).toBeGreaterThan(before))
  }, 30000)

  it('keeps what it could read beside what it couldn’t', async () => {
    server.use(http.get(paid('schools/:schoolId/refunds'), down))
    show()
    expect(await screen.findByText("Couldn't load refunds. This list may be incomplete.", undefined, { timeout: 15000 })).toBeInTheDocument()
    expect(screen.getByText('24 invoices are late')).toBeInTheDocument()
  }, 30000)

  it('waits for every read before saying nothing needs you', async () => {
    let answer = () => {}
    const held = new Promise<void>((done) => { answer = done })
    server.use(
      http.get(paid('schools/:schoolId/dashboard/summary'), async () => { await held; return HttpResponse.json({ invoicesByStatus: { overdue: 0 }, overdue: 0 }) }),
      http.get(paid('schools/:schoolId/refunds'), () => HttpResponse.json({ items: [], hasMore: false })),
      http.get(paid('schools/:schoolId/billing-messages'), () => HttpResponse.json({ items: [] })),
    )
    show()
    await drawer()
    expect(screen.queryByText(/Nothing needs you/)).not.toBeInTheDocument()
    answer()
    expect(await screen.findByText(/Nothing needs you/, undefined, wait)).toBeInTheDocument()
  })

  it('says the payments couldn’t be read, and keeps the takings', async () => {
    server.use(...sampleScenarios['shell-today-today:error'])
    show()
    expect(await screen.findByText("Couldn't load payments. The rest of Today is up to date.", undefined, wait)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Your drawer' })).toBeInTheDocument()
  })

  it('counts only money that was taken, not a voided payment', async () => {
    const none = { count: 0, amount: 0 }
    server.use(
      http.get(paid('schools/:schoolId/payments/summary'), () => HttpResponse.json({
        completed: none, partiallyRefunded: { ...none, refundedAmount: 0, netAmount: 0 }, refunded: none, voided: { count: 1, amount: 500 }, pending: none, failed: none,
        netCollected: 0, totalRefunded: 0, totalCount: 1, truncated: false,
      })),
      http.get(paid('schools/:schoolId/payments'), () => HttpResponse.json({ items: [] })),
    )
    show()
    const box = within((await drawer()).closest('section')!)
    expect(box.getByText('In 0 payments')).toBeInTheDocument()
    expect(screen.queryByText(/1 payment\b/)).not.toBeInTheDocument()
  })

  it('asks for the money taken by status, so older refunds and waiting payments can’t crowd today’s out', async () => {
    const asked: (string | null)[] = []
    server.use(http.get(paid('schools/:schoolId/payments'), ({ request }) => { asked.push(new URL(request.url).searchParams.get('status')) }))
    show()
    expect(await screen.findByText('Latest 3 of 14, as of 10:48 AM.', undefined, wait)).toBeInTheDocument()
    expect([...asked].sort()).toEqual(['completed', 'partially_refunded'])
  })

  it('counts every receipt not sent, however many pages today’s payments take', async () => {
    const at = (i: number, day: string) => ({ id: `${day}-${i}`, amount: 10, gateway: 'cash', status: 'completed', paidAt: `${day}T16:00:00Z`, studentName: 'Bennett, Blake' })
    // Newest first, as the server lists them: 150 taken today, then the days before.
    const rows = [...Array.from({ length: 150 }, (_, i) => at(i, '2027-02-10')), ...Array.from({ length: 150 }, (_, i) => at(i, '2027-02-09'))]
    let pages = 0
    server.use(
      http.get(paid('schools/:schoolId/payments'), ({ request }) => {
        const q = new URL(request.url).searchParams
        if (q.get('status') !== 'completed') return HttpResponse.json({ items: [], hasMore: false })
        pages += 1
        const from = Number(q.get('cursor') ?? 0)
        const to = from + Number(q.get('limit'))
        return HttpResponse.json({ items: rows.slice(from, to), hasMore: to < rows.length, lastEvaluatedKey: String(to) })
      }),
      http.get(paid('schools/:schoolId/billing-messages'), ({ request }) => HttpResponse.json({
        items: new URL(request.url).searchParams.get('ids')!.split(',').map((id) => ({ kind: 'receipt', id, state: 'not_sent', deliveryKnown: true, messages: [] })),
      })),
    )
    show()
    expect(await screen.findByText('150 payments need a receipt', undefined, wait)).toBeInTheDocument()
    // The second page already reaches yesterday, so the third isn't asked for.
    expect(pages).toBe(2)
  })
})
