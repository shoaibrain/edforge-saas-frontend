/**
 * New and Edit discount rule (#630), mocked at the API boundary: the create
 * body, the edit patch, the billing notice, priority against the year's
 * other rules, the permission gate, and the server's refusals in plain words.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { DiscountRule } from '@edforge/types'
import { YEARS, rule } from './discount-rule-fixture'

const h = vi.hoisted(() => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), navigate: vi.fn(), can: true }))
vi.mock('@edforge/api-client', () => ({
  apiGet: (...a: unknown[]) => h.apiGet(...a),
  apiPost: (...a: unknown[]) => h.apiPost(...a),
  apiPatch: (...a: unknown[]) => h.apiPatch(...a),
  apiDelete: vi.fn(),
}))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', dateFormat: 'YYYY-MM-DD', locale: 'en-US' }),
}))
vi.mock('@edforge/types/use-currency', () => ({ useCurrency: () => ({ formatWhole: (n: number) => `Rs ${n}` }) }))
vi.mock('@edforge/abac', () => ({ usePermission: () => h.can }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import { DiscountRuleFormPage } from '../DiscountRuleFormPage'

const LIST = '/finance/schools/school-1/discount-rules'
let existing: DiscountRule[] = []

const renderPage = (r?: DiscountRule) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <DiscountRuleFormPage rule={r} />
    </QueryClientProvider>,
  )
const save = (name = 'discountRules.form.add') => screen.getByRole('button', { name }) as HTMLButtonElement
const fill = async () => {
  await screen.findAllByText('2082-83')
  fireEvent.change(document.getElementById('discount-rule-name')!, { target: { value: '  Sibling discount ' } })
  fireEvent.change(document.getElementById('discount-rule-value')!, { target: { value: '10' } })
  fireEvent.click(screen.getByRole('button', { name: 'feeForm.types.tuition' }))
}
const envelope = (status: number, code?: string, extra: Record<string, unknown> = {}) => ({
  response: { status, data: { statusCode: status, errorCode: 'X', ...(code && { code }), message: 'raw server text', ...extra } },
})

beforeEach(() => {
  h.can = true
  existing = []
  h.apiGet.mockReset().mockImplementation((url: string) => {
    if (url === LIST) return Promise.resolve({ items: existing, hasMore: false })
    if (url === '/schools/school-1/academic-years') return Promise.resolve({ items: YEARS, hasMore: false })
    return Promise.reject(new Error(`unexpected GET ${url}`))
  })
  h.apiPost.mockReset()
  h.apiPatch.mockReset()
  h.navigate.mockReset()
})
afterEach(cleanup)

describe('New discount rule', () => {
  it('says it changes what families are billed', () => {
    renderPage()
    expect(screen.getByText('discountRules.form.billing')).toBeTruthy()
  })

  it('creates a sibling rule on the current year, then opens it in Fee setup, on Discounts', async () => {
    h.apiPost.mockResolvedValue({ id: 'dr-new' })
    renderPage()
    await fill()
    fireEvent.click(screen.getByRole('button', { name: 'discountRules.form.childrenOption {"children":3}' }))
    fireEvent.change(document.getElementById('discount-rule-cap')!, { target: { value: '2000' } })
    fireEvent.click(save())
    await waitFor(() => expect(h.navigate).toHaveBeenCalledWith({ to: '/configuration/fee-structures', search: { tab: 'discounts', rule: 'dr-new' } }))
    expect(h.apiPost).toHaveBeenCalledWith(LIST, {
      name: 'Sibling discount',
      academicYearId: 'y-now',
      type: 'percentage',
      value: 10,
      applicableFeeTypes: ['tuition'],
      condition: { type: 'sibling', minSiblings: 3 },
      priority: 0,
      maxDiscountAmount: 2000,
    })
  })

  it('a fixed amount carries no cap', async () => {
    h.apiPost.mockResolvedValue({ id: 'dr-new' })
    renderPage()
    await fill()
    fireEvent.click(screen.getByRole('button', { name: 'discountRules.form.types.fixed' }))
    expect(document.getElementById('discount-rule-cap')).toBeNull()
    fireEvent.change(document.getElementById('discount-rule-value')!, { target: { value: '500' } })
    fireEvent.click(save())
    await waitFor(() => expect(h.apiPost).toHaveBeenCalled())
    expect(h.apiPost.mock.calls[0]![1]).toMatchObject({ type: 'fixed', value: 500 })
    expect(h.apiPost.mock.calls[0]![1]).not.toHaveProperty('maxDiscountAmount')
  })

  it('says what is missing and posts nothing', async () => {
    renderPage()
    await screen.findByText('discountRules.form.preview')
    fireEvent.change(document.getElementById('discount-rule-value')!, { target: { value: '120' } })
    fireEvent.click(save())
    expect(screen.getByText('discountRules.form.errors.name')).toBeTruthy()
    expect(screen.getByText('discountRules.form.errors.percent')).toBeTruthy()
    expect(screen.getByText('discountRules.form.errors.feeTypes')).toBeTruthy()
    expect(h.apiPost).not.toHaveBeenCalled()
  })

  it('shows how the priority stands against the year’s other rules on the same fees', async () => {
    existing = [rule({ id: 'dr-2', name: 'Two or more', priority: 3, applicableFeeTypes: ['tuition'] })]
    renderPage()
    await fill()
    expect(await screen.findByText(/discountRules\.overlap\.never .*"name":"Two or more"/)).toBeTruthy()
    fireEvent.change(document.getElementById('discount-rule-priority')!, { target: { value: '5' } })
    expect(screen.getByText(/discountRules\.overlap\.used .*"name":"Two or more"/)).toBeTruthy()
  })

  it('tells someone who may not add rules why, and does not let them try', () => {
    h.can = false
    renderPage()
    expect(screen.getByText('discountRules.refused.staff')).toBeTruthy()
    expect(save().disabled).toBe(true)
  })

  it.each([
    [envelope(400, 'DISCOUNT_RULE_TYPE_NOT_SUPPORTED', { params: { conditionType: 'staff_child' } }), 'financeErrors.discountRuleTypeNotSupported'],
    [envelope(403, 'FINANCE_STAFF_REQUIRED'), 'discountRules.refused.staff'],
    [envelope(403), 'discountRules.refused.permission'],
    [envelope(400), 'raw server text'],
    [envelope(500), 'discountRules.form.failed'],
  ])('reads a refusal in plain words (%#)', async (err, message) => {
    h.apiPost.mockRejectedValue(err)
    renderPage()
    await fill()
    fireEvent.click(save())
    expect((await screen.findByRole('alert')).textContent).toBe(message)
  })

  it('marks the fields a validation refusal names and keeps the rest in the server’s words', async () => {
    h.apiPost.mockRejectedValue(
      envelope(400, undefined, {
        message: 'Validation failed',
        errors: [
          { path: ['value'], message: 'Percentage discount value cannot exceed 100', code: 'custom' },
          { path: ['condition', 'minSiblings'], message: 'Number must be greater than or equal to 2', code: 'too_small' },
        ],
      }),
    )
    renderPage()
    await fill()
    fireEvent.click(save())
    const alerts = (await screen.findAllByRole('alert')).map((a) => a.textContent)
    expect(alerts).toEqual(['discountRules.form.errors.percent', 'discountRules.refused.invalid Number must be greater than or equal to 2'])
  })
})

describe('Edit discount rule', () => {
  const saved = rule({ id: 'dr-1', name: 'Sibling discount', maxDiscountAmount: 2000, priority: 1, applicableFeeTypes: ['tuition', 'exam'] })

  it('sends only what changed, and locks the year', async () => {
    h.apiPatch.mockResolvedValue({ ...saved, priority: 4 })
    renderPage(saved)
    await screen.findByText('discountRules.form.preview')
    expect(screen.getByText('discountRules.form.yearLocked')).toBeTruthy()
    fireEvent.change(document.getElementById('discount-rule-priority')!, { target: { value: '4' } })
    fireEvent.change(document.getElementById('discount-rule-cap')!, { target: { value: '' } })
    fireEvent.click(save('discountRules.form.save'))
    await waitFor(() => expect(h.navigate).toHaveBeenCalledWith({ to: '/configuration/fee-structures', search: { tab: 'discounts', rule: 'dr-1' } }))
    expect(h.apiPatch).toHaveBeenCalledWith(`${LIST}/dr-1`, { priority: 4, maxDiscountAmount: null })
  })

  it('saves nothing when nothing changed', async () => {
    renderPage(saved)
    await screen.findByText('discountRules.form.preview')
    fireEvent.click(save('discountRules.form.save'))
    await waitFor(() => expect(h.navigate).toHaveBeenCalled())
    expect(h.apiPatch).not.toHaveBeenCalled()
  })

  it.each([
    [envelope(404), 'discountRules.refused.notFound'],
    [envelope(409), 'discountRules.refused.conflict'],
  ])('reads a refused edit in plain words (%#)', async (err, message) => {
    h.apiPatch.mockRejectedValue(err)
    renderPage(saved)
    await screen.findByText('discountRules.form.preview')
    fireEvent.change(document.getElementById('discount-rule-priority')!, { target: { value: '4' } })
    fireEvent.click(save('discountRules.form.save'))
    expect((await screen.findByRole('alert')).textContent).toBe(message)
  })

  it('says a rule of a kind invoices never apply becomes a sibling discount when saved', async () => {
    renderPage(rule({ condition: { type: 'early_payment', daysBefore: 5 } }))
    expect(await screen.findByText('discountRules.form.wasOther {"kind":"discountRules.condition.kinds.early_payment"}')).toBeTruthy()
  })

  it('rejects negative or decimal priority like -2.5 with a field error instead of storing 25 (#1134)', async () => {
    renderPage(saved)
    await screen.findByText('discountRules.form.preview')
    const input = document.getElementById('discount-rule-priority') as HTMLInputElement
    fireEvent.change(input, { target: { value: '-2.5' } })
    expect(input.value).toBe('-2.5')
    expect(screen.getByText('discountRules.form.errors.priority')).toBeTruthy()
    fireEvent.click(save('discountRules.form.save'))
    expect(h.apiPatch).not.toHaveBeenCalled()
  })
})
