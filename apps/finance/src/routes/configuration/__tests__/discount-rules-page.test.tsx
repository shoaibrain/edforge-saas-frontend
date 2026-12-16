/**
 * Discount rules page (#630), mocked at the API boundary: the rules in force
 * grouped by year, the quick look through the URL, a confirmed delete and
 * its refusals, and what someone who may not change rules sees. On a phone it
 * is a pushed screen whose back reads "Account" when the account sheet opened it.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { startAccountTrip } from '@edforge/config/account-sheet'
import { resetViewport, setPhone } from '../../../../../../test-utils/phone'
import { YEARS, rule } from '../../../components/configuration/discount-rules/__tests__/discount-rule-fixture'

const h = vi.hoisted(() => ({
  search: {} as Record<string, unknown>,
  navigate: vi.fn(),
  can: { create: true, edit: true, delete: true } as Record<string, boolean>,
  apiGet: vi.fn(),
  apiDelete: vi.fn(),
}))

vi.mock('@edforge/api-client', () => ({
  apiGet: (...a: unknown[]) => h.apiGet(...a),
  apiDelete: (...a: unknown[]) => h.apiDelete(...a),
  apiPost: vi.fn(),
  apiPatch: vi.fn(),
}))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', dateFormat: 'YYYY-MM-DD', locale: 'en-US' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@edforge/types/use-currency', () => ({ useCurrency: () => ({ formatWhole: (n: number) => `Rs ${n}` }) }))
vi.mock('@edforge/abac', () => ({ usePermission: (action: string) => h.can[action] ?? false }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
  useSearch: () => h.search,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

import DiscountRulesPage from '../discount-rules'

const LIST = '/finance/schools/school-1/discount-rules'
const RULES = [
  rule({ id: 'dr-1', name: 'Two or more', priority: 1, maxDiscountAmount: 2000, applicableFeeTypes: ['tuition', 'exam'] }),
  rule({ id: 'dr-2', name: 'Three or more', priority: 0, type: 'fixed', value: 500, condition: { type: 'sibling', minSiblings: 3 } }),
  rule({ id: 'dr-3', name: 'Old year', academicYearId: 'y-old' }),
]

function routeGet(url: string) {
  if (url === LIST) return Promise.resolve({ items: RULES, hasMore: false })
  if (url === '/schools/school-1/academic-years') return Promise.resolve({ items: YEARS, hasMore: false })
  return Promise.reject(new Error(`unexpected GET ${url}`))
}

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <DiscountRulesPage />
    </QueryClientProvider>,
  )
const envelope = (status: number, code?: string) => ({
  response: { status, data: { statusCode: status, errorCode: 'X', ...(code && { code }), message: 'raw server text' } },
})

beforeEach(() => {
  h.search = {}
  h.can = { create: true, edit: true, delete: true }
  h.navigate.mockReset()
  h.apiGet.mockReset().mockImplementation(routeGet)
  h.apiDelete.mockReset()
})
afterEach(cleanup)

describe('Discount rules page', () => {
  it('reads the rules in force and groups them by year, the current year first', async () => {
    renderPage()
    expect(await screen.findByText('Two or more')).toBeTruthy()
    expect(h.apiGet).toHaveBeenCalledWith(LIST, { isActive: true, limit: 100 })
    const heads = screen.getAllByText(/^20\d\d-\d\d$/).map((el) => el.textContent)
    expect(heads).toEqual(['2082-83', '2081-82'])
    const two = screen.getByText('Two or more').closest('tr') as HTMLElement
    expect(within(two).getByText('discountRules.amount.percent {"value":10}')).toBeTruthy()
    expect(within(two).getByText('discountRules.amount.cap {"amount":"Rs 2000"}')).toBeTruthy()
    expect(within(two).getAllByText('feeForm.types.exam').length).toBeGreaterThan(0)
    const three = screen.getByText('Three or more').closest('tr') as HTMLElement
    expect(within(three).getByText('Rs 500')).toBeTruthy()
    expect(within(three).getByText('discountRules.condition.short {"children":3}')).toBeTruthy()
  })

  it('flags a rule another rule always beats', async () => {
    renderPage()
    const row = (await screen.findByText('Three or more')).closest('tr') as HTMLElement
    expect(within(row).getByText('discountRules.tags.neverUsed')).toBeTruthy()
  })

  it('counts the current year in the band', async () => {
    renderPage()
    await screen.findByText('Two or more')
    const band = screen.getByRole('region', { name: 'discountRules.title' })
    expect(within(band).getByText('2')).toBeTruthy()
    expect(within(band).getByText('discountRules.band.year.unit {"count":2,"year":"2082-83"}')).toBeTruthy()
  })

  it('a row opens the quick look through the URL', async () => {
    renderPage()
    fireEvent.click(await screen.findByText('Two or more'))
    const call = h.navigate.mock.calls.at(-1)?.[0] as { search: (prev: Record<string, unknown>) => Record<string, unknown> }
    expect(call.search({})).toEqual({ sel: 'dr-1' })
  })

  it('deletes a rule only after it is confirmed, then closes the quick look', async () => {
    h.search = { sel: 'dr-1' }
    h.apiDelete.mockResolvedValue({ ...RULES[0], isActive: false })
    renderPage()
    const panel = await screen.findByRole('complementary', { name: 'discountRules.quick.label' })
    fireEvent.click(within(panel).getByRole('button', { name: 'discountRules.quick.delete' }))
    const dialog = screen.getByRole('alertdialog')
    expect(within(dialog).getByText('discountRules.delete.text')).toBeTruthy()
    expect(h.apiDelete).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'discountRules.delete.confirm' }))
    await waitFor(() => expect(h.apiDelete).toHaveBeenCalledWith('/finance/schools/school-1/discount-rules/dr-1'))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    const call = h.navigate.mock.calls.at(-1)?.[0] as { search: (prev: Record<string, unknown>) => Record<string, unknown> }
    expect(call.search({ sel: 'dr-1' })).toEqual({ sel: undefined })
  })

  it.each([
    [envelope(403, 'FINANCE_STAFF_REQUIRED'), 'discountRules.refused.staff'],
    [envelope(404), 'discountRules.refused.notFound'],
    [envelope(409), 'discountRules.refused.conflict'],
    [envelope(500), 'discountRules.delete.failed'],
  ])('reads a refused delete in plain words (%#)', async (err, message) => {
    h.search = { sel: 'dr-1' }
    h.apiDelete.mockRejectedValue(err)
    renderPage()
    const panel = await screen.findByRole('complementary', { name: 'discountRules.quick.label' })
    fireEvent.click(within(panel).getByRole('button', { name: 'discountRules.quick.delete' }))
    fireEvent.click(screen.getByRole('button', { name: 'discountRules.delete.confirm' }))
    expect((await within(screen.getByRole('alertdialog')).findByRole('alert')).textContent).toBe(message)
  })

  it('offers no New, Edit or Delete to someone who may not change rules', async () => {
    h.can = {}
    h.search = { sel: 'dr-1' }
    renderPage()
    const panel = await screen.findByRole('complementary', { name: 'discountRules.quick.label' })
    expect(within(panel).queryByRole('button', { name: 'discountRules.quick.edit' })).toBeNull()
    expect(within(panel).queryByRole('button', { name: 'discountRules.quick.delete' })).toBeNull()
    expect(screen.queryByRole('button', { name: /discountRules\.new/ })).toBeNull()
    expect(screen.getAllByText('discountRules.staffOnly').length).toBeGreaterThan(0)
  })

  it('says when there are no rules yet', async () => {
    h.apiGet.mockImplementation((url: string) => (url === LIST ? Promise.resolve({ items: [], hasMore: false }) : routeGet(url)))
    renderPage()
    expect(await screen.findByText('discountRules.empty.none')).toBeTruthy()
  })

  it('says when the rules could not be read, and retries', async () => {
    h.apiGet.mockImplementation((url: string) => (url === LIST ? Promise.reject(envelope(500)) : routeGet(url)))
    renderPage()
    expect(await screen.findByText('discountRules.empty.error')).toBeTruthy()
    const band = screen.getByRole('region', { name: 'discountRules.title' })
    expect(within(band).getByText('—')).toBeTruthy()
    expect(within(band).getByRole('button', { name: 'discountRules.new' })).toBeTruthy()
    h.apiGet.mockImplementation(routeGet)
    fireEvent.click(screen.getByRole('button', { name: 'discountRules.empty.retry' }))
    expect(await screen.findByText('Two or more')).toBeTruthy()
  })
})

describe('Discount rules on a phone', () => {
  afterEach(() => {
    resetViewport()
    sessionStorage.clear()
    delete (globalThis as Record<string, unknown>).__edforgeAccountSheet
  })

  it('is a pushed screen back to Finance, or to the page the account sheet was opened over', async () => {
    setPhone()
    window.history.replaceState({ __TSR_index: 0 }, '', '/finance/configuration/discount-rules')
    renderPage()
    const finance = await screen.findByRole('link', { name: 'setupFrame.back' })
    expect(finance.getAttribute('href')).toBe('/finance')
    fireEvent.click(finance)
    expect(h.navigate).toHaveBeenCalledWith({ to: '/' })
    cleanup()

    window.history.replaceState({ __TSR_index: 5 }, '', '/home')
    startAccountTrip({ from: '/home', to: '/finance/configuration/discount-rules', replace: true })
    window.history.replaceState({ __TSR_index: 5 }, '', '/finance/configuration/discount-rules')
    renderPage()
    const account = await screen.findByRole('link', { name: 'Account' })
    expect(account.getAttribute('href')).toBe('/home')
  })
})
