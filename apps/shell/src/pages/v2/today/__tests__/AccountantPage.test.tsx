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
vi.mock('@tanstack/react-router', async (orig) => ({ ...(await orig<object>()), useNavigate: () => navigate }))
vi.mock('@edforge/abac', () => ({ usePermissionCheck: () => () => true, useFinanceFlag: () => true }))
vi.mock('../../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver', currency: 'USD', locale: 'en-US', dateFormat: 'MMM D, YYYY' }) }))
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

  it('says the payments couldn’t be read, and keeps the takings', async () => {
    server.use(...sampleScenarios['shell-today-today:error'])
    show()
    expect(await screen.findByText("Couldn't load payments. The rest of Today is up to date.", undefined, wait)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Your drawer' })).toBeInTheDocument()
  })
})
