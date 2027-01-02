/**
 * Finance › Payments (design 2.0.4, finance-payments-payments) on the US sample school, on its sample
 * day (Wednesday, February 10, 2027 at 10:48 AM): 14 payments today, 96 this month, three taken back.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import { ABACContext, type ABACContextValue } from '@edforge/abac'
import { server } from '../../../../../../../test-utils/mocks/server'
import { sampleSchoolHandlers } from '../../../../../../../test-utils/mocks/sample-school'
import { sampleScenarios } from '../../../../../../../test-utils/mocks/sample-school-scenarios'
import { SAMPLE, samplePersona } from '../../../../../../../test-utils/fixtures/sample-school'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'

const h = vi.hoisted(() => ({ navigate: vi.fn(), search: {} as Record<string, unknown>, flags: new Set<string>(), mayCreate: true, zoneKnown: true }))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => h.navigate, useSearch: () => h.search }))
vi.mock('@edforge/abac', async (load) => ({ ...(await load<Record<string, unknown>>()), useFinanceFlag: (flag: string) => h.flags.has(flag), usePermission: (...a: unknown[]) => (a[1] === 'billing' && a[0] === 'create' ? h.mayCreate : true) }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (pick: (s: { activeSchoolId: string }) => unknown) => pick({ activeSchoolId: SAMPLE.school.id }) }))
vi.mock('../../../../layouts/FinanceLayout', () => ({ useFinanceSettings: () => ({ currency: 'USD', timezone: 'America/Denver', calendarSystem: 'gregorian', numberFormat: 'international' }), useFinanceSettingsReady: () => h.zoneKnown }))
vi.mock('../../../../layouts/settings-status', () => ({ useFinanceSettingsStatus: () => ({ failed: false }) }))

import PaymentsPage from '..'

vi.setConfig({ testTimeout: 20_000 })

const ROLE = { admin: 'TenantAdmin', principal: 'Principal', 'vice-principal': 'VicePrincipal', accountant: 'Accountant' } as const

function Signed({ id, children }: { id: keyof typeof ROLE; children: ReactNode }) {
  const admin = id === 'admin'
  const value = {
    user: { id: samplePersona(id).userId, email: `${id}@school.example`, name: id, globalRole: admin ? 'TenantAdmin' : 'StandardUser', tenantId: 'tenant-1', assignments: admin ? {} : { [SAMPLE.school.id]: ROLE[id] } },
    activeSchoolId: SAMPLE.school.id,
    permissionsBySchool: null,
  } as unknown as ABACContextValue
  return <ABACContext.Provider value={value}>{children}</ABACContext.Provider>
}

function open(id: keyof typeof ROLE, search: Record<string, unknown> = {}, state = 'default') {
  h.search = search
  server.use(...(sampleScenarios[`finance-payments-payments:${state}`] ?? []), ...sampleSchoolHandlers({ persona: id, drawn: true }))
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Signed id={id}><PaymentsPage /></Signed>
    </QueryClientProvider>,
  )
}
/** These reads answer 500, over whatever the school serves. */
const fail = (...paths: string[]) =>
  server.use(...paths.map((path) => http.get(`/api/finance/schools/:schoolId/${path}`, () => HttpResponse.json({ message: 'Could not be read' }, { status: 500 }))))
const failedView = () => screen.findByText('Payments didn’t load', {}, { timeout: 15_000 })
const goOffline = () =>
  act(() => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    window.dispatchEvent(new Event('offline'))
  })
const offlineLine = () => document.querySelector('[data-page-offline]')?.textContent
const heads = () => screen.getAllByRole('columnheader').map((c) => c.textContent?.trim()).filter(Boolean)
const seen = (text: string | RegExp) => screen.findByText(text, {}, { timeout: 5000 })
const button = (name: RegExp) => screen.queryByRole('button', { name })

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(SAMPLE.now.iso) })
  setDesktop()
  h.navigate.mockReset()
  h.flags = new Set(['finMoneyApprovals', 'finWalletNames'])
  h.mayCreate = true
  h.zoneKnown = true
})
afterEach(() => {
  // React Query stops listening once nothing is mounted, so it hears this first.
  vi.restoreAllMocks()
  act(() => void window.dispatchEvent(new Event('online')))
  cleanup()
  resetViewport()
  vi.useRealTimers()
})

describe('Payments on the sample school', () => {
  it('admin: opens on the three refunds and voids, with the day and the month in sentences', async () => {
    open('admin')
    await seen('June Jordan')
    expect(heads()).toEqual(['Student', 'Amount', 'What happened', 'Taken by'])
    expect(screen.getAllByRole('row')).toHaveLength(4)
    expect(await seen(/^Today · 14 payments, \$/)).toBeTruthy()
    expect(await seen('$251,620')).toBeTruthy()
    expect(button(/cash in the drawer today/)).toBeTruthy()
    expect(button(/^Take payment$/)).toBeTruthy()
  })

  it('accountant: opens on what they took today, each row with its receipt to print', async () => {
    open('accountant')
    await screen.findAllByRole('button', { name: /^Print again R-/ }, { timeout: 5000 })
    expect(heads()).toEqual(['Student', 'Receipt', 'Paid by', 'Amount', 'Action'])
    expect(await seen(/all taken by you$/)).toBeTruthy()
    expect(screen.getAllByText('Apple Pay').length).toBeGreaterThan(0)
  })

  it('a live school reads a wallet payment as Card, since the server names no wallet', async () => {
    h.flags = new Set()
    open('accountant')
    await screen.findAllByRole('button', { name: /^Print again R-/ }, { timeout: 5000 })
    expect(screen.queryByText('Apple Pay')).toBeNull()
    expect(button(/Waits/)).toBeNull()
  })

  it('vice principal: reads the page and takes no payment', async () => {
    open('vice-principal')
    await seen('June Jordan')
    expect(button(/^Take payment$/)).toBeNull()
  })

  it('an accountant whose own permission to take money is withdrawn is offered no Take payment', async () => {
    h.mayCreate = false
    open('accountant')
    await seen('June Jordan')
    expect(button(/^Take payment$/)).toBeNull()
  })

  it('principal: what waits opens beside the table with Approve and Decline, and no other filled button', async () => {
    open('principal', { show: 'waiting' }, 'waiting')
    const card = await screen.findByRole('complementary', {}, { timeout: 5000 }).catch(() => screen.findByRole('region', { name: 'Quick look' }))
    expect(within(card).getByRole('button', { name: /^Approve/ })).toBeTruthy()
    expect(within(card).getByRole('button', { name: 'Decline' })).toBeTruthy()
    expect(button(/^Take payment$/)).toBeNull()
  })

  it('a school with no payments this month gets the counter, not an empty table', async () => {
    open('admin', {}, 'empty')
    expect(await seen('Expected today')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('earlier days that fail say so under today’s rows', async () => {
    open('admin', { show: 'today' }, 'error')
    expect(await seen('Earlier payments didn’t load')).toBeTruthy()
    expect(screen.getAllByRole('row').length).toBeGreaterThan(10)
  })

  it('a link to every payment lists them all, voided ones named, and leaving it drops the link’s month', async () => {
    open('accountant', { show: 'all' })
    expect(await seen('Every payment, the latest first.')).toBeTruthy()
    expect(button(/^All payments$/)?.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getAllByText(/· Voided$/).length).toBeGreaterThan(0)
    fireEvent.click(button(/^Today, everyone/)!)
    const { search } = h.navigate.mock.lastCall![0]
    expect(search({ show: 'month', month: '2027-01' })).toMatchObject({ show: 'today', month: undefined })
  })

  it('a link to every payment opens the table even in a month with none yet', async () => {
    open('accountant', { show: 'all' }, 'empty')
    expect(await seen('No payments here.')).toBeTruthy()
    expect(screen.queryByText('Expected today')).toBeNull()
  })

  it("today's figure still comes from the server when the first page ends in unpaid rows, which the server lists first", async () => {
    const waiting = { id: 'w-1', schoolId: SAMPLE.school.id, studentName: 'Nora Vance', status: 'pending', amount: 75, gateway: 'stripe', receiptNumber: null, paidAt: null, createdAt: '2027-01-12T17:00:00.000Z', refunds: [], metadata: {} }
    server.use(http.get('/api/finance/schools/:schoolId/payments', () => HttpResponse.json({ items: [waiting], hasMore: false })))
    open('admin')
    expect(await seen(/^Today · 14 payments, \$/)).toBeTruthy()
  })

  it('a link to another month lists that month under its name', async () => {
    const old = { id: 'old-1', schoolId: SAMPLE.school.id, studentName: 'Nora Vance', status: 'completed', amount: 75, gateway: 'cash', receiptNumber: 'R-0001', paidAt: '2026-11-12T17:00:00.000Z', createdAt: '2026-11-12T17:00:00.000Z', refunds: [] }
    open('admin', { show: 'month', month: '2026-11' })
    server.use(
      http.get('/api/finance/schools/:schoolId/payments', ({ request }) => {
        const second = new URL(request.url).searchParams.has('cursor')
        return HttpResponse.json(second ? { items: [old], hasMore: false } : { items: [{ ...old, id: 'jan', studentName: 'June Jordan', paidAt: '2027-01-20T17:00:00.000Z', createdAt: '2027-01-20T17:00:00.000Z' }], hasMore: true, lastEvaluatedKey: '1' })
      }),
    )
    expect(await seen('Nora Vance')).toBeTruthy()
    expect(screen.getByText('Nov 12, 2026')).toBeTruthy()
    expect(button(/^November 2026/)).toBeTruthy()
    expect(screen.queryByText('June Jordan')).toBeNull()
  })

  it("a link to the month before this one names it, says Voided on a voided payment and prints nothing", async () => {
    open('admin', { show: 'month', month: '2027-01' })
    expect(await seen('Every payment in January 2027, the latest first.')).toBeTruthy()
    expect(await seen('Isaac Lewis')).toBeTruthy()
    expect(screen.getByText('Jan 27 · Voided')).toBeTruthy()
    expect(button(/^January$/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Print/ })).toBeNull()
  })

  /** Pages in the server's order: the money taken, newest first, then the voided. Page one ends before the month. */
  const serverOrder = (voids: 'read' | 'fail') => {
    const row = (id: string, studentName: string, paidAt: string, more: object = {}) => ({ id, schoolId: SAMPLE.school.id, studentId: id, studentName, status: 'completed', gateway: 'cash', currency: 'USD', amount: 100, receiptNumber: id, createdAt: paidAt, paidAt, updatedAt: paidAt, ...more })
    const page = (items: object[], hasMore: boolean) => HttpResponse.json({ items, hasMore, ...(hasMore ? { lastEvaluatedKey: 'next' } : {}) })
    server.use(
      http.get('/api/finance/schools/:schoolId/payments', ({ request }) => {
        const status = new URL(request.url).searchParams.get('status')
        if (!status) return page([row('R-1', 'Ana Reed', '2027-01-20T17:00:00Z'), row('R-2', 'Ben Cole', '2026-12-15T17:00:00Z')], true)
        if (status !== 'cancelled') return page([], false)
        if (voids === 'fail') return HttpResponse.json({ message: 'Could not be read' }, { status: 500 })
        return page([row('R-3', 'Cy Dunn', '2027-01-12T17:00:00Z', { status: 'cancelled', metadata: { voidedAt: '2027-01-13T17:00:00Z' } })], false)
      }),
    )
  }

  it('an earlier month reads its voided rows even when page one already reaches past it', async () => {
    open('admin', { show: 'month', month: '2027-01' })
    serverOrder('read')
    await seen('Cy Dunn')
    expect(screen.getByText('Ana Reed')).toBeInTheDocument()
  })

  it('an earlier month whose voided rows fail says some didn’t load, not every payment', async () => {
    open('admin', { show: 'month', month: '2027-01' })
    serverOrder('fail')
    await seen('Ana Reed')
    await seen('Earlier payments didn’t load')
    expect(screen.queryByText(/Every payment in January/)).toBeNull()
  })

  it('a filtered earlier month counts no voided row as a payment', async () => {
    open('admin', { show: 'month', month: '2027-01', method: 'cash' })
    await seen(/^0 payments/)
  })

  it('phone: the school line is offered right under the title, before the day (SC-7)', async () => {
    setPhone()
    open('admin')
    const day = await seen(/^Today · 14 payments, \$/)
    const place = screen.getByRole('heading', { level: 1, name: 'Payments' }).nextElementSibling
    expect(place).toHaveAttribute('data-page-school-line', '')
    expect(place?.nextElementSibling).toBe(day)
  })

  it('phone: a row opens the receipt itself', async () => {
    setPhone()
    open('accountant')
    fireEvent.click(await seen('Amelia Adams'))
    expect(h.navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/payments/$paymentId/receipt' }))
  })

  it('admin: refunds and voids whose read failed say so, not that nothing was refunded', async () => {
    open('admin')
    fail('payments')
    expect(await failedView()).toBeTruthy()
    expect(button(/^Try again$/)).toBeTruthy()
    expect(screen.queryByText('Nothing refunded or voided this month.')).toBeNull()
  })

  it('admin: when only the list fails, refunds and voids are still read by status', async () => {
    open('admin')
    server.use(http.get('/api/finance/schools/:schoolId/payments', ({ request }) => (new URL(request.url).searchParams.get('status') ? undefined : HttpResponse.json({ message: 'Could not be read' }, { status: 500 }))))
    await seen('June Jordan')
    expect(screen.getAllByRole('row')).toHaveLength(4)
  })

  /** The first page holds only today, and the rest of the month is held back; which statuses the page then asks for. */
  const askedStatuses = () => {
    const asked: string[] = []
    server.use(
      http.get('/api/finance/schools/:schoolId/payments', ({ request }) => {
        const q = new URL(request.url).searchParams
        const status = q.get('status')
        if (status) return void asked.push(status)
        if (q.has('cursor')) return new Promise<never>(() => {})
        return HttpResponse.json({ items: [{ id: 'new', schoolId: SAMPLE.school.id, studentName: 'Nora Vance', status: 'completed', amount: 75, gateway: 'cash', receiptNumber: 'R-0001', paidAt: SAMPLE.now.iso, createdAt: SAMPLE.now.iso, refunds: [] }], hasMore: true, lastEvaluatedKey: '1' })
      }),
    )
    return asked
  }

  it('admin: refunds and voids not on the first page are asked for by the statuses the month’s summary counts, and no other', async () => {
    open('admin')
    const asked = askedStatuses()
    await seen('June Jordan')
    expect(screen.getAllByRole('row')).toHaveLength(4)
    expect(asked.sort()).toEqual(['cancelled', 'refunded'])
  })

  it('admin: when the month’s summary fails, every status is asked for', async () => {
    open('admin')
    const asked = askedStatuses()
    fail('payments/summary')
    await seen('June Jordan')
    await waitFor(() => expect(asked.sort()).toEqual(['cancelled', 'partially_refunded', 'refunded']))
  })

  it('principal: what waits, when its reads failed, says so with no count, and Try again reads it', async () => {
    open('principal', { show: 'waiting' }, 'waiting')
    fail('refunds', 'money-requests')
    expect(await failedView()).toBeTruthy()
    expect(screen.queryByText('Nothing waits.')).toBeNull()
    expect(button(/^Waits for you$/)).toBeTruthy()
    server.use(...(sampleScenarios['finance-payments-payments:waiting'] ?? []), ...sampleSchoolHandlers({ persona: 'principal', drawn: true }))
    fireEvent.click(button(/^Try again$/)!)
    await screen.findAllByRole('button', { name: /^Approve/ }, { timeout: 5000 })
  })

  it('principal: requests that came stay when the others failed, and the page says some are missing', async () => {
    open('principal', { show: 'waiting' }, 'waiting')
    fail('money-requests')
    expect(await screen.findByText('Some payments didn’t load', {}, { timeout: 15_000 })).toBeTruthy()
    expect(screen.getAllByRole('row').length).toBeGreaterThan(1)
    expect(button(/^Waits for you$/)).toBeTruthy()
  })

  it('accountant: their own day, when the list failed, has no count', async () => {
    open('accountant')
    fail('payments')
    expect(await failedView()).toBeTruthy()
    expect(button(/^Today, everyone\W*14$/)).toBeTruthy()
    expect(button(/^Today, mine$/)).toBeTruthy()
  })

  it('no internet: the last figures stay with their time, and Take payment is off and says why', async () => {
    open('admin')
    await seen('June Jordan')
    expect((button(/^Take payment$/) as HTMLButtonElement).disabled).toBe(false)
    goOffline()
    expect(screen.queryByText(/^As of/)).toBeNull()
    expect(offlineLine()).toBe('No internet. Payments as of 10:48 AM. Taking a payment and the day sheet need a connection.')
    expect((button(/^Take payment$/) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('June Jordan')).toBeTruthy()
    expect(screen.queryByText(/kept on this device|waiting to send/i)).toBeNull()
  })

  it('no internet: a vice principal, who takes no payment, is not told about taking one', async () => {
    open('vice-principal')
    await seen('June Jordan')
    goOffline()
    expect(button(/^Take payment$/)).toBeNull()
    expect(offlineLine()).toBe('No internet. Payments as of 10:48 AM. The day sheet needs a connection.')
  })

  it('no internet: the Day sheet is off, and on again with the connection', async () => {
    open('accountant')
    await waitFor(() => expect((button(/^Day sheet$/) as HTMLButtonElement).disabled).toBe(false), { timeout: 5000 })
    goOffline()
    expect((button(/^Day sheet$/) as HTMLButtonElement).disabled).toBe(true)
    act(() => {
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
      window.dispatchEvent(new Event('online'))
    })
    expect((button(/^Day sheet$/) as HTMLButtonElement).disabled).toBe(false)
    expect(offlineLine()).toBeUndefined()
  })

  it('no internet: a principal deciding what waits has no Take payment, and isn’t told about one', async () => {
    open('principal', { show: 'waiting' }, 'waiting')
    await card()
    goOffline()
    expect(button(/^Take payment$/)).toBeNull()
    expect(offlineLine()).toBe('No internet. Payments as of 10:48 AM. The day sheet needs a connection.')
  })

  it('no internet, in Nepali', async () => {
    await initI18n().changeLanguage('ne')
    open('admin')
    await seen('June Jordan')
    goOffline()
    expect(offlineLine()).toMatch(/^इन्टरनेट छैन। .+ सम्मका भुक्तानी। भुक्तानी लिन र दिनको विवरण डाउनलोड गर्न इन्टरनेट चाहिन्छ।$/)
    await initI18n().changeLanguage('en')
  })

  it('no internet: the counter before the first payment takes none', async () => {
    open('admin', {}, 'empty')
    await seen('Expected today')
    expect(screen.getByRole('combobox')).toBeTruthy()
    goOffline()
    expect(screen.getByText(/Taking a payment needs a connection\.$/)).toBeTruthy()
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(document.querySelector('a[href*="/finance/counter"]')).toBeNull()
  })

  const off = (name: RegExp) => screen.getAllByRole('button', { name }).every((b) => (b as HTMLButtonElement).disabled)
  const card = async () => within(await screen.findByRole('complementary', {}, { timeout: 5000 }).catch(() => screen.findByRole('region', { name: 'Quick look' })))

  it('no internet: receipts not sent stay unsent, the page’s button and each row’s, and it says why', async () => {
    open('accountant', { show: 'unsent' })
    await screen.findAllByRole('button', { name: /^Send receipt R-/ }, { timeout: 5000 })
    expect(off(/^Send 2 receipts$/)).toBe(false)
    goOffline()
    expect(off(/^Send 2 receipts$/)).toBe(true)
    expect(off(/^Send receipt R-/)).toBe(true)
    expect(offlineLine()).toBe('No internet. Payments as of 10:48 AM. Sending receipts and the day sheet need a connection.')
  })

  it('no internet: Print is off in the rows, and print, share and undo beside them', async () => {
    open('accountant')
    fireEvent.click(await seen('Amelia Adams'))
    const id = document.querySelector<HTMLElement>('[data-row-id]')!.dataset.rowId!
    cleanup()
    open('accountant', { sel: id })
    const look = await card()
    expect((look.getByRole('button', { name: 'Share' }) as HTMLButtonElement).disabled).toBe(false)
    goOffline()
    expect(off(/^Print again R-/)).toBe(true)
    expect(offlineLine()).toBe('No internet. Payments as of 10:48 AM. Taking a payment, printing and the day sheet need a connection.')
    for (const name of ['Print again', 'Share']) expect((look.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(true)
    const undo = look.getAllByRole('button', { name: /refund|void/i }) as HTMLButtonElement[]
    expect(undo.length).toBeGreaterThan(0)
    expect(undo.every((b) => b.disabled)).toBe(true)
    expect(look.getByText('Printing and sharing a receipt need a connection. Refunds and voids need a connection.')).toBeTruthy()
  })

  it('no internet: Approve and Decline are off and say why, and an open decline can’t be sent', async () => {
    open('principal', { show: 'waiting' }, 'waiting')
    const look = await card()
    fireEvent.click(look.getByRole('button', { name: 'Decline' }))
    const alert = within(await screen.findByRole('alertdialog'))
    fireEvent.change(alert.getByRole('textbox'), { target: { value: 'Not agreed' } })
    const confirm = alert.getByRole('button', { name: /Decline/ }) as HTMLButtonElement
    expect(confirm.disabled).toBe(false)
    goOffline()
    expect(confirm.disabled).toBe(true)
    fireEvent.click(alert.getByRole('button', { name: 'Cancel' }))
    expect((look.getByRole('button', { name: /^Approve/, hidden: true }) as HTMLButtonElement).disabled).toBe(true)
    expect((look.getByRole('button', { name: 'Decline', hidden: true }) as HTMLButtonElement).disabled).toBe(true)
    expect(look.getByText('Approving and declining need a connection.')).toBeTruthy()
  })
})

describe('Payments while the school time zone is unknown', () => {
  it('shows no clock time', async () => {
    h.zoneKnown = false
    open('accountant')
    await screen.findAllByRole('columnheader', {}, { timeout: 15_000 })
    await waitFor(() => expect(screen.getAllByRole('row').length).toBeGreaterThan(2), { timeout: 15_000 })
    expect(document.body.textContent).not.toMatch(/\d{1,2}:\d{2}/)
  })
})
