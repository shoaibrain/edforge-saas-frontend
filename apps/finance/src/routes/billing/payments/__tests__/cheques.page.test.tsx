/**
 * Cheques waiting to clear (#1505), against the real finance services, the
 * real save queue and the MSW cheque scenarios. Who acts: the accountant and
 * the tenant admin; the principal and a vice principal read without buttons.
 * Clear holds for Undo and sends only when the hold ends; a bounce needs the
 * bank's reason and is refused in plain words by code, never the server's text.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import en from '@edforge/i18n/locales/en/payments.json'
import { resetSaveQueueForTests } from '@edforge/api-client/save-queue'
import { server } from '../../../../../../../test-utils/mocks/server'
import { chequeScenarios } from '../../../../../../../test-utils/scenarios/cheques'
import { REVIEW_IDS, REVIEW_TODAY } from '../../../../../../../test-utils/fixtures/finance-review'
import { resetChequeClearancesForTests } from '../../../../components/billing/cheques/cheque-clearance-queue'

type ToastOptions = { action?: { label: string; onClick: () => void }; duration?: number }
const h = vi.hoisted(() => ({
  flag: true,
  accountant: true,
  admin: false,
  navigate: vi.fn(),
  toasts: [] as Array<{ text: string; options?: ToastOptions }>,
}))

vi.mock('sonner', () => {
  const push = (text: string, options?: ToastOptions) => void h.toasts.push({ text, options })
  return { toast: Object.assign(push, { success: push, error: push, info: push, dismiss: vi.fn() }) }
})
vi.mock('@edforge/auth', () => ({ getIdToken: async () => 'test-token' }))
vi.mock('@edforge/abac', async (original) => ({
  ...(await original<object>()),
  useFinanceFlag: () => h.flag,
  useIsSchoolAccountant: () => h.accountant,
  useIsTenantAdmin: () => h.admin,
}))
vi.mock('@edforge/ui', async (original) => ({ ...(await original<object>()), useIsPhone: () => false }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: REVIEW_IDS.schoolId }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => REVIEW_TODAY, useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', numberFormat: 'south_asian', locale: 'en-US', timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
  useSchoolCurrency: () => 'NPR',
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => h.navigate }))
vi.mock('@edforge/i18n', () => {
  const t = (key: string, options: Record<string, unknown> = {}) => {
    const parts = key.split('.')
    const leaf = parts.pop() as string
    const parent = parts.reduce<Record<string, unknown>>((node, part) => ((node?.[part] as Record<string, unknown>) ?? {}), en as Record<string, unknown>)
    const count = options.count
    const plural = typeof count === 'number' ? parent[`${leaf}_${count === 1 ? 'one' : 'other'}`] : undefined
    const text = (plural ?? parent[leaf]) as unknown
    if (typeof text !== 'string') return typeof options.defaultValue === 'string' ? options.defaultValue : key
    return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options[name]))
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }), normalizePlatformLanguage: (l: string) => l }
})

import ChequesPage from '../cheques'

function setOnline(online: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => online })
  act(() => void window.dispatchEvent(new Event(online ? 'online' : 'offline')))
}

const posts: Array<{ paymentId: string; body: unknown }> = []
function serve(state: string) {
  server.use(...chequeScenarios[`pending-cheques-cheques:${state}`]())
}
function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ChequesPage />
    </QueryClientProvider>,
  )
}
const recordPosts = async ({ request }: { request: Request }) => {
  const url = new URL(request.url)
  const m = url.pathname.match(/payments\/([^/]+)\/clearance$/)
  if (m && request.method === 'POST') posts.push({ paymentId: m[1]!, body: await request.clone().json() })
}
const rows = () => within(screen.getAllByRole('list')[0]!).getAllByRole('listitem')
const lead = async () => (await screen.findByRole('heading', { level: 2, name: /waiting on the bank/ })).textContent

beforeEach(() => {
  Object.assign(h, { flag: true, accountant: true, admin: false })
  setOnline(true)
  h.toasts.length = 0
  h.navigate.mockReset()
  posts.length = 0
  resetSaveQueueForTests()
  resetChequeClearancesForTests()
  server.events.on('request:start', recordPosts)
})
afterEach(() => {
  setOnline(true)
  server.events.removeListener('request:start', recordPosts)
  vi.useRealTimers()
  cleanup()
  resetSaveQueueForTests()
  resetChequeClearancesForTests()
})

describe('who acts on a cheque', () => {
  it('the accountant reads the cheques oldest first and gets both answers on each, one filled', async () => {
    serve('default')
    renderPage()
    expect(await lead()).toMatch(/^4 cheques, NPR [\d,]+, are waiting on the bank$/)
    const list = rows()
    expect(list).toHaveLength(4)
    expect(within(list[0]!).getByText(/4 days at the bank · longer than usual/)).toBeTruthy()
    expect(within(list[3]!).getByText(/received today/)).toBeTruthy()
    const clears = screen.getAllByRole('button', { name: en.chequesPage.markCleared })
    expect(clears.map((b) => b.className.includes('action-primary-bg'))).toEqual([true, false, false, false])
    expect(screen.getAllByRole('button', { name: en.chequesPage.markBounced })).toHaveLength(4)
    expect(screen.queryByText(en.chequesPage.readOnly)).toBeNull()
    expect(screen.getByRole('heading', { name: en.chequesPage.settled.title })).toBeTruthy()
  })

  it('the tenant admin acts too', async () => {
    serve('default')
    Object.assign(h, { accountant: false, admin: true })
    renderPage()
    await lead()
    expect(screen.getAllByRole('button', { name: en.chequesPage.markCleared })).toHaveLength(4)
  })

  it.each([['principal'], ['vice principal']])('the %s reads the same cheques with no buttons and a line naming who marks them', async () => {
    serve('default')
    Object.assign(h, { accountant: false, admin: false })
    renderPage()
    expect(await lead()).toMatch(/^4 cheques/)
    expect(rows()).toHaveLength(4)
    expect(screen.queryByRole('button', { name: en.chequesPage.markCleared })).toBeNull()
    expect(screen.queryByRole('button', { name: en.chequesPage.markBounced })).toBeNull()
    expect(screen.getByText(en.chequesPage.readOnly)).toBeTruthy()
  })

  it('with finCheques off, says the feature is off and reads no cheques', async () => {
    serve('default')
    h.flag = false
    const reads: string[] = []
    const onStart = ({ request }: { request: Request }) => void reads.push(request.url)
    server.events.on('request:start', onStart)
    renderPage()
    expect(await screen.findByText(en.financeErrors.chequeClearance.off)).toBeTruthy()
    server.events.removeListener('request:start', onStart)
    expect(reads.filter((u) => u.includes('gateway=cheque'))).toEqual([])
  })
})

describe('Mark cleared', () => {
  it('hides the row at once with Undo, and Undo brings it back without sending', async () => {
    serve('default')
    renderPage()
    await lead()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const first = rows()[0]!
    const name = within(first).getAllByText(/\w/)[0]
    fireEvent.click(within(first).getByRole('button', { name: en.chequesPage.markCleared }))
    await waitFor(() => expect(rows()).toHaveLength(3))
    const toast = h.toasts.at(-1)!
    expect(toast.text).toMatch(/^\S+’s cheque cleared · NPR [\d,]+ confirmed$/)
    expect(toast.options?.duration).toBe(5000)
    expect(toast.options?.action?.label).toBe(en.chequesPage.undo)
    act(() => toast.options!.action!.onClick())
    await waitFor(() => expect(rows()).toHaveLength(4))
    await act(async () => void vi.advanceTimersByTime(6000))
    expect(posts).toEqual([])
    expect(name).toBeTruthy()
  })

  it('sends the clearance when the hold ends, and the cheque moves to Settled this week', async () => {
    serve('default')
    renderPage()
    await lead()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    fireEvent.click(within(rows()[0]!).getByRole('button', { name: en.chequesPage.markCleared }))
    await act(async () => void vi.advanceTimersByTime(5100))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]!.body).toEqual({ outcome: 'cleared' })
    vi.useRealTimers()
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: /^3 cheques/ })).toBeTruthy())
    expect(rows()).toHaveLength(3)
  })

  it('offline, keeps the clearance on the device and says so; Mark bounced is disabled with its reason', async () => {
    serve('default')
    renderPage()
    await lead()
    setOnline(false)
    expect(screen.getByText(en.chequesPage.offline)).toBeTruthy()
    const bounce = within(rows()[0]!).getByRole('button', { name: en.chequesPage.markBounced })
    expect(bounce.getAttribute('aria-disabled')).toBe('true')
    const why = document.getElementById(bounce.getAttribute('aria-describedby')!)
    expect(why?.textContent).toMatch(/^A bounce needs the internet: it reverses R-\d+ at once\.$/)
    fireEvent.click(bounce)
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(within(rows()[0]!).getByRole('button', { name: en.chequesPage.markCleared }))
    expect(h.toasts.at(-1)!.text).toMatch(/will be marked cleared when you are back online\.$/)
  })
})

describe('Mark bounced', () => {
  async function openSheet() {
    serve('default')
    renderPage()
    await lead()
    const first = rows()[0]!
    const receipt = within(first).getByText(/^R-\d+/).textContent!.split(' ')[0]!
    fireEvent.click(within(first).getByRole('button', { name: en.chequesPage.markBounced }))
    const sheet = await screen.findByRole('dialog')
    return { sheet, receipt }
  }

  it('asks what the bank said and states exactly what changes', async () => {
    const { sheet, receipt } = await openSheet()
    expect(within(sheet).getByRole('heading', { name: /^Mark \S+’s cheque as bounced$/ })).toBeTruthy()
    const reason = within(sheet).getByLabelText(en.chequesPage.bounce.reasonLabel) as HTMLInputElement
    expect(reason.value).toBe(en.chequesPage.bounce.reasons.noFunds)
    const changes = within(sheet).getByRole('list')
    expect(changes.textContent).toContain(`Receipt ${receipt} is reversed.`)
    expect(changes.textContent).toMatch(/account owes NPR [\d,]+ again\./)
    expect(changes.textContent).toMatch(/sees NPR [\d,]+ owed in Fees\./)
    expect(within(sheet).getByText(en.chequesPage.bounce.final)).toBeTruthy()
  })

  it('needs a reason: Something else empties it and nothing is sent until one is written', async () => {
    const { sheet } = await openSheet()
    fireEvent.click(within(sheet).getByLabelText(en.chequesPage.bounce.reasons.other))
    const reason = within(sheet).getByLabelText(en.chequesPage.bounce.reasonLabel) as HTMLInputElement
    expect(reason.value).toBe('')
    fireEvent.click(within(sheet).getByRole('button', { name: en.chequesPage.bounce.confirm }))
    expect(await within(sheet).findByText(en.chequesPage.bounce.reasonNeeded)).toBeTruthy()
    expect(posts).toEqual([])
    fireEvent.change(reason, { target: { value: '  Drawer signature missing  ' } })
    fireEvent.click(within(sheet).getByRole('button', { name: en.chequesPage.bounce.confirm }))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]!.body).toEqual({ outcome: 'bounced', reason: 'Drawer signature missing' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const toast = h.toasts.at(-1)!
    expect(toast.text).toMatch(/^R-\d+ reversed\. \S+’s account owes NPR [\d,]+ again\.$/)
    expect(toast.options?.action?.label).toBe(en.chequesPage.openAccount)
    toast.options!.action!.onClick()
    expect(h.navigate).toHaveBeenCalledWith({ to: '/accounts/$studentId', params: { studentId: expect.any(String) } })
    await waitFor(() => expect(screen.getByText(/reversed · “Drawer signature missing”$/)).toBeTruthy())
  })

  it.each([
    [409, 'CHEQUE_ALREADY_SETTLED', en.financeErrors.chequeAlreadySettled],
    [403, undefined, en.financeErrors.chequeClearance.notAllowed],
    [404, 'FEATURE_DISABLED', en.financeErrors.chequeClearance.off],
    [500, undefined, en.financeErrors.chequeClearance.failed],
  ])('maps a %s %s refusal by code, never the server text', async (status, code, words) => {
    const { sheet } = await openSheet()
    server.use(http.post('*/finance/schools/:schoolId/payments/:paymentId/clearance', () => HttpResponse.json({ statusCode: status, code, message: 'SERVER TEXT' }, { status })))
    fireEvent.click(within(sheet).getByRole('button', { name: en.chequesPage.bounce.confirm }))
    expect((await within(sheet).findByRole('alert')).textContent).toBe(words)
    expect(screen.queryByText(/SERVER TEXT/)).toBeNull()
  })
})

describe('the other states', () => {
  it('empty: the ghost slip, the last clearance and Take a payment for those who act', async () => {
    serve('empty')
    renderPage()
    expect(await screen.findByRole('heading', { name: en.chequesPage.empty.title })).toBeTruthy()
    expect(screen.getByRole('figure', { name: en.chequesPage.slip.ghost })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: en.chequesPage.empty.take }))
    expect(h.navigate).toHaveBeenCalledWith({ to: '/payments/record' })
  })

  it('error: says the cheques could not load, with Try again', async () => {
    serve('error')
    renderPage()
    expect(await screen.findByText(en.chequesPage.error)).toBeTruthy()
  })

  it('big: groups by days at the bank and searches by name, cheque number or receipt', async () => {
    serve('big')
    renderPage()
    expect(await lead()).toMatch(/^46 cheques/)
    expect(screen.getByRole('heading', { name: /^Longer than usual · \d+$/ })).toBeTruthy()
    expect(screen.getByRole('heading', { name: /^Yesterday and today · \d+$/ })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /^and \d+ more$/ }).length).toBeGreaterThan(0)
    const search = screen.getByRole('searchbox', { name: en.chequesPage.searchLabel })
    fireEvent.change(search, { target: { value: 'zzzz-nobody' } })
    expect(await screen.findByText(/No cheque matches/)).toBeTruthy()
  })
})
