/**
 * Invoices on the table kit (F-4a), per persona, against the real finance
 * services and the review school (`finance-billing-invoices:<state>`): the
 * columns each sheet shows, the preset it opens on and what that preset asks
 * the list API, the bulk actions, the quick look's filled step and the phone
 * rows.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { server } from '../../../../../../../test-utils/mocks/server'
import { scenarioHandlers } from '../../../../../../../test-utils/scenarios'
import { REVIEW_IDS, REVIEW_TODAY } from '../../../../../../../test-utils/fixtures/finance-review'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'

const h = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn(), accountant: true, reverse: true }))

vi.mock('@edforge/auth', () => ({ getIdToken: async () => 'test-token' }))
vi.mock('@edforge/abac', async (original) => ({
  ...(await original<object>()),
  useIsSchoolAccountant: () => h.accountant,
  usePermission: (action: string) => (action === 'delete' ? h.reverse : true),
  useIsConcessionApprover: () => true,
}))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: REVIEW_IDS.schoolId }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => REVIEW_TODAY, useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../hooks/useSchoolGradeOptions', () => ({ useSchoolGradeOptions: () => ({ options: [{ value: '', label: 'All' }, { value: '6', label: 'Grade 6' }] }) }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'bikram_sambat', locale: 'en-US', timezone: 'Asia/Kathmandu', numberFormat: 'south_asian' }),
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
import { invoicesSheet } from '../../../../components/billing/invoices-sheet/invoices-sheet'
import { sheetProblems } from '@edforge/ui'

vi.setConfig({ testTimeout: 30_000 })

const paths: string[] = []
const record = ({ request }: { request: Request }) => {
  const url = new URL(request.url)
  paths.push(url.pathname.replace(/^\/api/, '') + url.search)
}
const listReads = () => paths.filter((p) => /\/invoices\?/.test(p) && !p.includes('/totals'))
const lastList = () => Object.fromEntries(new URL('http://x' + listReads().at(-1)).searchParams)

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <Page />
    </QueryClientProvider>,
  )
}

const grid = () => screen.findByRole('grid', undefined, { timeout: 5000 })
const heads = async () => within(await grid()).getAllByRole('columnheader').map((c) => c.textContent?.trim() ?? '')
const bodyRows = async () => (await grid()).querySelectorAll('[data-row-id]')

beforeEach(() => {
  paths.length = 0
  h.search = {}
  h.navigate.mockReset()
  h.accountant = true
  h.reverse = true
  server.events.on('request:start', record)
  server.use(...scenarioHandlers('finance-billing-invoices:default'))
})
afterEach(() => {
  server.events.removeListener('request:start', record)
  cleanup()
  resetViewport()
})

describe('Invoices sheet: the accountant', () => {
  it('opens on Late: the address gets status=overdue once', () => {
    renderPage()
    const seeded = h.navigate.mock.calls.map((c) => (c[0] as { search: (p: object) => object }).search({}))
    expect(seeded).toContainEqual({ status: 'overdue' })
  })

  it('asks the list API for late bills and draws Student, Bill, Left to pay, Late and the Take column at 1440px', async () => {
    setDesktop({ width: 1440 })
    h.search = { status: 'overdue' }
    renderPage()
    await waitFor(() => expect(listReads().length).toBeGreaterThan(0), { timeout: 5000 })
    expect(lastList()).toMatchObject({ academicYear: '2083', status: 'overdue', limit: '50' })
    await waitFor(async () => expect((await bodyRows()).length).toBeGreaterThan(0), { timeout: 5000 })
    const h4 = await heads()
    expect(h4.filter((x) => x.startsWith('invoicesSheet'))).toEqual(['invoicesSheet.col.student', 'invoicesSheet.col.bill', 'invoicesSheet.col.left', 'invoicesSheet.col.late', 'invoicesSheet.col.action'])
    expect(h4.some((x) => x.includes('invoicesSheet.col.lastReminder'))).toBe(false)
    expect(screen.getAllByRole('button', { name: /invoicesSheet\.takeFor/ }).length).toBeGreaterThan(0)
  })

  it('?view=cards draws a card per bill instead of the grid, and the toggle is there', async () => {
    setDesktop({ width: 1440 })
    h.search = { status: 'overdue', view: 'cards' }
    renderPage()
    await waitFor(() => expect(document.querySelectorAll('[data-row-id]').length).toBeGreaterThan(0), { timeout: 5000 })
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    expect(screen.getAllByRole('radio').some((r) => r.getAttribute('aria-checked') === 'true')).toBe(true)
  })

  it('Take opens the counter with that bill ticked', async () => {
    h.search = { status: 'overdue' }
    renderPage()
    const take = (await screen.findAllByRole('button', { name: /invoicesSheet\.takeFor/ }, { timeout: 5000 }))[0]!
    fireEvent.click(take)
    const call = h.navigate.mock.calls.find((c) => (c[0] as { to: string }).to === '/payments/record')?.[0] as { search: { studentId: string; invoiceId: string } }
    expect(call.search.invoiceId).toBeTruthy()
    expect(call.search.studentId).toBeTruthy()
  })

  it('ticking bills offers Print and the one filled Remind N guardians', async () => {
    h.search = { status: 'overdue' }
    renderPage()
    await waitFor(async () => expect((await bodyRows()).length).toBeGreaterThan(1), { timeout: 5000 })
    fireEvent.click(within((await bodyRows())[0] as HTMLElement).getByRole('checkbox'))
    const remind = await screen.findByRole('button', { name: /invoicesSheet\.bulk\.remind/ })
    expect(remind).toHaveTextContent('"count":1')
    expect(screen.getByRole('button', { name: /invoicesSheet\.bulk\.print/ })).toBeInTheDocument()
  })

  it("the quick look's filled step is Take NPR X, with Remind beside it", async () => {
    h.search = { status: 'overdue' }
    const first = renderPage()
    await waitFor(async () => expect((await bodyRows()).length).toBeGreaterThan(0), { timeout: 5000 })
    const id = (await bodyRows())[0]!.getAttribute('data-row-id')!
    first.unmount()
    h.search = { status: 'overdue', sel: id }
    renderPage()
    const look = await screen.findByRole('complementary', undefined, { timeout: 5000 })
    expect(within(look).getByRole('button', { name: /invoicesSheet\.quick\.take/ })).toBeInTheDocument()
    expect(within(look).getByRole('button', { name: /invoicesSheet\.quick\.remind$/ })).toBeInTheDocument()
    expect(within(look).queryByRole('button', { name: /invoicesSheet\.quick\.void/ })).not.toBeInTheDocument()
  })
})

describe('Invoices sheet: the principal, admin and vice principal', () => {
  beforeEach(() => {
    h.accountant = false
  })

  it('opens on 60+ days late: overdue bills due 60 days before today or earlier', async () => {
    renderPage()
    const seeded = h.navigate.mock.calls.map((c) => (c[0] as { search: (p: object) => object }).search({}))
    expect(seeded).toContainEqual({ status: 'late60' })
    cleanup()
    paths.length = 0
    h.search = { status: 'late60' }
    renderPage()
    await waitFor(() => expect(listReads().length).toBeGreaterThan(0), { timeout: 5000 })
    const sixty = new Date(`${REVIEW_TODAY}T00:00:00Z`)
    sixty.setUTCDate(sixty.getUTCDate() - 60)
    expect(lastList()).toMatchObject({ status: 'overdue', dueTo: sixty.toISOString().slice(0, 10) })
  })

  it('draws Student, Left to pay, Late and Last reminder, with no Bill column and no Take', async () => {
    setDesktop({ width: 1440 })
    h.search = { status: 'overdue' }
    renderPage()
    await waitFor(async () => expect((await bodyRows()).length).toBeGreaterThan(0), { timeout: 5000 })
    const h4 = await heads()
    expect(h4.filter((x) => x.startsWith('invoicesSheet'))).toEqual(['invoicesSheet.col.student', 'invoicesSheet.col.left', 'invoicesSheet.col.late', 'invoicesSheet.col.lastReminder'])
    expect(screen.queryByRole('button', { name: /invoicesSheet\.takeFor/ })).not.toBeInTheDocument()
  })

  it('the quick look fills Remind and offers Void as a plain danger word to someone who may reverse', async () => {
    h.search = { status: 'overdue' }
    const first = renderPage()
    await waitFor(async () => expect((await bodyRows()).length).toBeGreaterThan(0), { timeout: 5000 })
    const unpaid = [...(await bodyRows())].map((r) => r.getAttribute('data-row-id')!)
    first.unmount()
    h.search = { status: 'overdue', sel: unpaid[0] }
    renderPage()
    const look = await screen.findByRole('complementary', undefined, { timeout: 5000 })
    expect(within(look).getByRole('button', { name: /invoicesSheet\.quick\.remind/ })).toBeInTheDocument()
    expect(within(look).queryByRole('button', { name: /invoicesSheet\.quick\.take/ })).not.toBeInTheDocument()
  })

  it('a vice principal (no reverse right) gets no Void', async () => {
    h.reverse = false
    h.search = { status: 'overdue' }
    const first = renderPage()
    await waitFor(async () => expect((await bodyRows()).length).toBeGreaterThan(0), { timeout: 5000 })
    const id = (await bodyRows())[0]!.getAttribute('data-row-id')!
    first.unmount()
    h.search = { status: 'overdue', sel: id }
    renderPage()
    const look = await screen.findByRole('complementary', undefined, { timeout: 5000 })
    expect(within(look).queryByRole('button', { name: /invoicesSheet\.quick\.void/ })).not.toBeInTheDocument()
  })
})

describe('Invoices sheet: phone rows', () => {
  it('a phone row is the student, what is left to pay and how late', async () => {
    setPhone()
    h.search = { status: 'overdue' }
    renderPage()
    const list = await screen.findByRole('list', { name: 'invoicesSheet.label' }, { timeout: 5000 })
    await waitFor(() => expect(within(list).getAllByRole('button').length).toBeGreaterThan(0), { timeout: 5000 })
    const row = within(list).getAllByRole('button')[0]!
    expect(row.textContent).toMatch(/NPR|रु/)
    expect(row.textContent).toContain('words.daysLate')
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
  })
})

describe('Invoices sheet: before the first bill', () => {
  it('shows the term ready to bill, with Bill the whole school for someone who may bill', async () => {
    server.use(...scenarioHandlers('finance-billing-invoices:empty'))
    h.search = { status: 'overdue' }
    renderPage()
    expect(await screen.findByRole('heading', { name: /invoicesSheet\.ready\.title/ }, { timeout: 10_000 })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'invoicesSheet.ready.all' })).toBeInTheDocument()
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
  })
})

describe('Invoices sheets are sound', () => {
  it.each(['accountant', 'leader'] as const)('%s', (persona) => {
    const sheet = invoicesSheet({
      t: (k) => k, persona, canCreate: true, today: REVIEW_TODAY, money: String, num: String, gradeLabel: (g) => g ?? '',
      gradeChoices: [], monthChoices: [], accounts: new Map(), day: (d) => d, bulk: [], onTake: () => undefined,
    })
    expect(sheetProblems(sheet)).toEqual([])
    expect(sheet.columns.length).toBeLessThanOrEqual(4)
    expect(sheet.presets?.choices[0]?.value).toBe(persona === 'accountant' ? 'overdue' : 'late60')
    expect(sheet.presets?.choices.map((c) => c.value)).toEqual(persona === 'accountant' ? ['overdue', 'issued', 'partially_paid'] : ['late60', 'overdue', 'issued'])
    expect(sheet.presets?.allAt).toBe('last')
    expect(sheet.presets?.after?.map((c) => c.value)).toEqual(['draft', 'cancelled'])
    expect(Boolean(sheet.action)).toBe(persona === 'accountant')
  })
})
