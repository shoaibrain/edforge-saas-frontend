/**
 * Review repeats (#630), with writes mocked at the API boundary: the band and
 * pairs read from the year's invoices; Cancel all lists only the unpaid
 * copies that lose nothing, never one holding a payment; the run sends one
 * cancel per invoice with the reason and reports a refusal by invoice; a
 * pair's box cancels just its unpaid copies, and its quick look lists every
 * copy; without billing edit nothing cancels;
 * a student account's link narrows the page to that child.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'
import type { Invoice } from '@edforge/types'

const h = vi.hoisted(() => ({
  apiPatch: vi.fn(),
  invoices: [] as Partial<Invoice>[],
  invoicesError: false,
  refetch: vi.fn(),
  canEdit: true,
  navigate: vi.fn(),
  search: {} as Record<string, string>,
  carried: undefined as string | undefined,
}))

vi.mock('@edforge/api-client', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiDelete: vi.fn(),
  apiPut: vi.fn(),
  apiPatch: (...a: unknown[]) => h.apiPatch(...a),
}))
vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useAcademicYears: () => ({ data: [{ yearId: 'y-2083', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], isLoading: false }),
    useYearInvoices: () => (h.invoicesError ? { data: undefined, isSuccess: false, isError: true, refetch: h.refetch } : { data: h.invoices, isSuccess: true, isError: false, refetch: h.refetch }),
    useFeeStructures: () => ({ data: [{ id: 'adm', name: 'Admission Fee', frequency: 'one_time', amount: 5000, isActive: true, feeType: 'admission', gradeLevels: [] }], isSuccess: true, isError: false, refetch: vi.fn() }),
  }
})
vi.mock('@edforge/abac', () => ({ useIsConcessionApprover: () => false, usePermission: () => h.canEdit }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-24', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../hooks/useSchoolGradeOptions', () => ({ useSchoolGradeOptions: () => ({ options: [{ value: '', label: 'All' }] }) }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', numberFormat: 'south_asian', locale: 'en-US' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
  useSearch: () => h.search,
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { state: { studentName: h.carried } } }),
  Link: ({ children, to, params }: { children: ReactNode; to: string; params?: Record<string, string> }) => <a href={Object.entries(params ?? {}).reduce((p, [k, v]) => p.replace(`$${k}`, v), to)}>{children}</a>,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

import RepeatsPage from '../repeats'

const line = (fee: string, description: string) => ({ id: `${fee}-l`, feeStructureId: fee, description, amount: 5000, quantity: 1, discount: 0, taxRate: 0, taxAmount: 0, total: 5000 })
const inv = (o: Partial<Invoice> & { id: string }): Partial<Invoice> => ({
  invoiceNumber: `INV-${o.id}`,
  studentId: 'st-a',
  studentName: 'Bina Rai',
  status: 'issued',
  billingPeriod: 'First Term 2083',
  issuedDate: '2026-04-20',
  createdAt: '2026-04-20T00:00:00Z',
  dueDate: '2026-05-01',
  grandTotal: 5000,
  amountPaid: 0,
  amountDue: 5000,
  lineItems: [line('adm', 'Admission Fee')],
  ...o,
})

/** Bina: a2 is paid, so it is kept; a1 and a3 are unpaid copies; a4 holds a payment. Aarav: b2 also bills tuition. Chandra: c2 is an unpaid draft copy. */
const SCHOOL = [
  inv({ id: 'a1' }),
  inv({ id: 'a2', issuedDate: '2026-05-01', amountPaid: 5000, amountDue: 0, status: 'paid' }),
  inv({ id: 'a3', issuedDate: '2026-06-01' }),
  inv({ id: 'a4', issuedDate: '2026-07-01', amountPaid: 2000, amountDue: 3000, status: 'partially_paid' }),
  inv({ id: 'b1', studentId: 'st-b', studentName: 'Aarav Shah' }),
  inv({ id: 'b2', studentId: 'st-b', studentName: 'Aarav Shah', issuedDate: '2026-08-20', billingPeriod: 'Second Term 2083', lineItems: [line('adm', 'Admission Fee'), line('tui', 'Tuition')] }),
  inv({ id: 'c1', studentId: 'st-c', studentName: 'Chandra Gurung' }),
  inv({ id: 'c2', studentId: 'st-c', studentName: 'Chandra Gurung', issuedDate: '2026-04-21', status: 'draft' }),
]

const envelope = (status: number, code: string) => ({
  response: { status, data: { statusCode: status, errorCode: 'CONFLICT', code, message: 'raw server text', timestamp: '2026-11-24T00:00:00Z', path: '/x' } },
})

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <RepeatsPage />
    </QueryClientProvider>,
  )

const rowOf = (name: string) => screen.getByText(name).closest<HTMLElement>('[data-row-id]')!
const patchedIds = () => h.apiPatch.mock.calls.map((c) => String(c[0]).split('/').pop())

beforeEach(() => {
  h.apiPatch.mockReset()
  h.refetch.mockReset()
  h.navigate.mockReset()
  h.invoices = SCHOOL
  h.invoicesError = false
  h.canEdit = true
  h.search = {}
  h.carried = undefined
})
afterEach(cleanup)

describe('Review repeats page', () => {
  it('counts the students, the copies that can be cancelled and the ones that stay, and lays out each pair', () => {
    renderPage()
    const band = screen.getByRole('region', { name: 'repeatsPage.title' })
    expect(band.textContent).toMatch(/repeatsPage\.band\.students\.unit \{"count":3\}/)
    expect(band.textContent).toMatch(/repeatsPage\.band\.cancel\.unit \{"count":3\}/)
    expect(band.textContent).toMatch(/repeatsPage\.band\.held\.paid \{"count":1\}/)
    expect(band.textContent).toMatch(/repeatsPage\.band\.held\.otherFees \{"count":1\}/)
    expect(screen.getByText('repeatsPage.table.canCancel {"count":2}')).toBeInTheDocument()
    expect(screen.getByText('repeatsPage.table.holdOtherFees {"fees":"Tuition"}')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^repeatsPage\.table\.cancel\b/, pressed: false }).textContent).toContain('2')
    expect(screen.getByRole('button', { name: /repeatsPage\.band\.held\.label/, pressed: false }).textContent).toContain('1')
  })

  it("a pair's quick look lists every copy with its invoice and what happens to it", () => {
    h.search = { sel: 'st-a|adm|a2' }
    renderPage()
    const panel = screen.getByRole('complementary', { name: 'repeatsPage.table.quick.label' })
    expect(within(panel).getByText('repeatsPage.table.keptPaid')).toBeInTheDocument()
    expect(within(panel).getByText('repeatsPage.table.holdPaid')).toBeInTheDocument()
    expect(within(panel).getAllByText('repeatsPage.table.cancel')).toHaveLength(2)
    expect(within(panel).getByRole('link', { name: 'INV-a4' })).toHaveAttribute('href', '/invoices/a4')
    expect(within(panel).getByRole('button', { name: 'repeatsPage.band.cancelAll {"count":2}' })).toBeInTheDocument()
  })

  it('Cancel all lists only the unpaid copies, cancels each with the reason, never the paid one, and reports a refusal by invoice', async () => {
    h.apiPatch.mockImplementation((url: string) => (url.endsWith('/a3') ? Promise.reject(envelope(409, 'INVOICE_HAS_PAYMENTS')) : Promise.resolve({})))
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'repeatsPage.band.cancelAll {"count":3}' }))

    const dialog = screen.getByRole('dialog')
    const listed = within(within(dialog).getByRole('list', { name: 'repeatsPage.dialog.listLabel' })).getAllByRole('listitem').map((li) => li.textContent)
    expect(listed).toHaveLength(3)
    expect(listed.join(' ')).toMatch(/INV-a1/)
    expect(listed.join(' ')).toMatch(/INV-a3/)
    expect(listed.join(' ')).toMatch(/INV-c2/)
    expect(listed.join(' ')).not.toMatch(/INV-a4|INV-a2|INV-b2/)

    const confirm = within(dialog).getByRole('button', { name: 'repeatsPage.dialog.confirm {"count":3}' })
    expect(confirm).toBeDisabled()
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Billed twice by mistake' } })
    fireEvent.click(confirm)

    await waitFor(() => expect(within(dialog).getByText('repeatsPage.dialog.done {"count":2}')).toBeInTheDocument())
    expect(h.apiPatch).toHaveBeenCalledTimes(3)
    expect(h.apiPatch).toHaveBeenCalledWith('/finance/schools/school-1/invoices/a1', { status: 'cancelled', reason: 'Billed twice by mistake' })
    expect(patchedIds().sort()).toEqual(['a1', 'a3', 'c2'])
    expect(patchedIds()).not.toContain('a4')
    expect(within(dialog).getByText('repeatsPage.dialog.failedLine {"invoice":"INV-a3","reason":"financeErrors.invoiceHasPayments"}')).toBeInTheDocument()

    h.apiPatch.mockResolvedValue({})
    fireEvent.click(within(dialog).getByRole('button', { name: 'repeatsPage.dialog.retry {"count":1}' }))
    await waitFor(() => expect(within(dialog).getByText('repeatsPage.dialog.done {"count":3}')).toBeInTheDocument())
    expect(patchedIds().slice(3)).toEqual(['a3'])
  })

  it("a pair's box picks only that pair's unpaid copies, and Cancel selected cancels just those", async () => {
    h.apiPatch.mockResolvedValue({})
    renderPage()
    fireEvent.click(within(rowOf('Aarav Shah')).getByRole('checkbox'))
    expect(screen.getByRole('button', { name: /repeatsPage\.selection\.cancel/ })).toBeDisabled()
    fireEvent.click(within(rowOf('Aarav Shah')).getByRole('checkbox'))
    fireEvent.click(within(rowOf('Bina Rai')).getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: /repeatsPage\.selection\.cancel/ }))

    const dialog = screen.getByRole('dialog')
    expect(within(within(dialog).getByRole('list', { name: 'repeatsPage.dialog.listLabel' })).getAllByRole('listitem')).toHaveLength(2)
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Billed twice' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'repeatsPage.dialog.confirm {"count":2}' }))
    await waitFor(() => expect(within(dialog).getByText('repeatsPage.dialog.done {"count":2}')).toBeInTheDocument())
    expect(patchedIds()).toEqual(['a1', 'a3'])
  })

  it('without billing edit access there is no way to cancel, and the page says so', () => {
    h.canEdit = false
    renderPage()
    expect(screen.queryByRole('button', { name: /repeatsPage\.band\.cancelAll/ })).toBeNull()
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    expect(screen.getByText('repeatsPage.noPermission')).toBeInTheDocument()
  })

  it('says when no fee is billed twice', () => {
    h.invoices = [inv({ id: 'a1' })]
    renderPage()
    expect(screen.getByText('repeatsPage.empty {"year":"2083"}')).toBeInTheDocument()
  })

  it('a student account link narrows the page to that child, and Show every student clears it', () => {
    h.search = { studentId: 'st-a' }
    h.carried = 'Bina Rai'
    renderPage()
    expect(screen.getByText('repeatsPage.student.only {"name":"Bina Rai"}')).toBeInTheDocument()
    const band = screen.getByRole('region', { name: 'repeatsPage.title' })
    expect(band.textContent).toMatch(/repeatsPage\.band\.students\.unit \{"count":1\}/)
    expect(band.textContent).toMatch(/repeatsPage\.band\.cancel\.unit \{"count":2\}/)
    expect(screen.queryByText(/Aarav Shah|Chandra Gurung/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'repeatsPage.student.clear' }))
    expect(h.navigate).toHaveBeenCalledWith({ to: '/invoices/repeats', search: { year: undefined }, replace: true })
  })

  it('says when the child has no repeats this year', () => {
    h.search = { studentId: 'st-z' }
    h.carried = 'Dev Tamang'
    renderPage()
    expect(screen.getByText('repeatsPage.student.empty {"name":"Dev Tamang","year":"2083"}')).toBeInTheDocument()
  })

  it('a failed read shows the error under the band, and Try again reads again', () => {
    h.invoicesError = true
    renderPage()
    expect(screen.getByText('repeatsPage.error')).toBeInTheDocument()
    const band = screen.getByRole('region', { name: 'repeatsPage.title' })
    expect(within(band).getAllByText('—')).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: 'repeatsPage.retry' }))
    expect(h.refetch).toHaveBeenCalled()
  })
})
