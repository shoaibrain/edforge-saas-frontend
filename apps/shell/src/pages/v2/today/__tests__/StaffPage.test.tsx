// The design's office assistant at Alder Ridge School on Wednesday February 10 2027.
import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { server } from '../../../../../../../test-utils/mocks/server'
import { sampleSchoolHandlers } from '../../../../../../../test-utils/mocks/sample-school'
import { SAMPLE, sessionPersona } from '../../../../../../../test-utils/fixtures/sample-school'
import { useAuthStore } from '../../../../stores/auth.store'

vi.mock('../../../../lib/shell-context', () => ({ useShell: () => ({ setActiveSchool: () => {} }), useSettings: () => ({ timezone: 'America/Denver', currency: 'USD', locale: 'en-US', dateFormat: 'MMM D, YYYY' }) }))
vi.mock('../useTermName', () => ({ useTermName: () => 'Winter term' }))
vi.mock('@edforge/date-utils', async (orig) => ({ ...(await orig<object>()), schoolToday: () => '2027-02-10' }))

import { StaffPage } from '../StaffPage'

const hrefs: Record<string, string> = { calendar: '/calendar', leave: '/people/leave' }

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } })
  return render(
    <QueryClientProvider client={client}>
      <StaffPage schoolId={SAMPLE.school.id} href={(to) => hrefs[to] ?? null} />
    </QueryClientProvider>,
  )
}

const wait = { timeout: 5000 }
const section = async (name: string) => within((await screen.findByRole('heading', { name }, wait)).closest('section')!)

vi.setConfig({ testTimeout: 20_000 })

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  server.use(...sampleSchoolHandlers({ persona: 'staff' }))
  useAuthStore.setState({ user: { id: sessionPersona('staff').persona.userId } as never })
})

describe('office staff’s Today', () => {
  it('has their own leave and the days that change their week, and nothing about the school', async () => {
    show()
    const leave = await section('Your leave')
    expect(await leave.findByText('Thursday, Feb 18 · personal, 1 day', undefined, wait)).toBeInTheDocument()
    expect(leave.getByText('Waiting for approval')).toBeInTheDocument()
    expect(leave.getByText('Tuesday, Mar 23 · annual leave, 3 days')).toBeInTheDocument()
    expect(leave.getByText(/^Approved by /)).toBeInTheDocument()
    expect(leave.getByText('Taken')).toBeInTheDocument()
    const week = await section('Your week')
    expect(await week.findByText('Presidents’ Day', undefined, wait)).toBeInTheDocument()
    expect(week.getByRole('link', { name: /See the calendar/ })).toHaveAttribute('href', '/calendar')
    expect(screen.queryByText(/signed in|students|invoices/i)).not.toBeInTheDocument()
  })

  it('says there is no leave in a row that opens My leave, and shows at most three days', async () => {
    server.use(http.get('/api/staff/:staffId/leave', () => HttpResponse.json({ items: [], hasMore: false })))
    show()
    const leave = await section('Your leave')
    expect(await leave.findByRole('link', { name: /No leave asked or taken this year/ }, wait)).toHaveAttribute('href', '/people/leave')
    const week = await section('Your week')
    await week.findByText('Presidents’ Day', undefined, wait)
    expect(week.getAllByRole('link').length).toBeLessThanOrEqual(4)
  })

  it('says their leave couldn’t be read, and keeps the week', async () => {
    server.use(http.get('/api/staff/:staffId/leave', () => new HttpResponse(null, { status: 500 })))
    show()
    expect(await screen.findByText("Couldn't load your leave. The rest of Today is up to date.", undefined, wait)).toBeInTheDocument()
    expect(await screen.findByText('Presidents’ Day', undefined, wait)).toBeInTheDocument()
  })

  it.each([403, 404])('never says there is no leave when the read answers %i', async (status) => {
    server.use(http.get('/api/staff/:staffId/leave', () => new HttpResponse(null, { status })))
    show()
    expect(await screen.findByText("Couldn't load your leave. The rest of Today is up to date.", undefined, wait)).toBeInTheDocument()
    expect(screen.queryByText('No leave asked or taken this year.')).not.toBeInTheDocument()
  })
})
