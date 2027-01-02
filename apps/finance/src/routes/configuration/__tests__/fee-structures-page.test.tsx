/**
 * Fee setup: a grade's fees; an open fee stops, or is deleted when the usage
 * summary says it was never on an invoice; a stopped one is charged again; an
 * ended year is read only; the prices print on one page.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import Page from '../fee-structures'

const h = vi.hoisted(() => ({ navigate: vi.fn(), search: {} as Record<string, unknown>, update: vi.fn(), remove: vi.fn(), usage: undefined as unknown, usageArgs: [] as unknown[][], yearsFailed: false, usageFailed: false, past: false, extra: [] as unknown[], warning: vi.fn(), branding: {} as Record<string, unknown> }))
const fee = (id: string, over: Record<string, unknown> = {}) => ({
  id, schoolId: 's', name: id, academicYear: '2083', academicYearId: 'y', feeType: 'tuition', amount: 1000, currency: 'NPR', taxRate: 0, taxType: 'none',
  frequency: 'monthly', gradeLevels: [], isActive: true, effectiveFrom: '2026-04-14', createdAt: '2026-04-01T00:00:00Z', updatedAt: '', ...over,
})
const FEES = [
  fee('pri', { name: 'Tuition · Primary', amount: 2800, gradeLevels: ['1'] }),
  fee('adm', { name: 'Admission Fee', feeType: 'admission', frequency: 'one_time', amount: 20000, autoApplyOnEnrollment: true }),
  fee('spt', { name: 'Sports Fee', feeType: 'miscellaneous', frequency: 'annual' }),
]
const item = (id: string, over: Record<string, unknown> = {}) => ({ familyId: id, feeStructureIds: [id], currentFeeStructureId: id, invoices: 0, students: 0, billed: 0, paid: 0, drafts: 0, draftTotal: 0, draftsAtOldVersion: 0, agreements: 0, neverBilled: true, ...over })
const USAGE = () => ({
  schoolId: 's',
  academicYear: '2083',
  truncated: false,
  items: [item('pri', { invoices: 1, students: 1, billed: 2800, neverBilled: false, agreements: 2 }), item('adm', { invoices: 1, students: 1, billed: 20000, neverBilled: false }), item('spt')],
})

vi.mock('@edforge/finance-services', () => ({
  useAcademicYears: () => (h.yearsFailed ? { isError: true, isSuccess: false, refetch: vi.fn() } : { data: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active' }, ...(h.past ? [{ yearId: 'p', name: '2082', isCurrent: false, status: 'closed', endDate: '2026-04-13' }] : [])], isSuccess: true, isError: false, refetch: vi.fn() }),
  useFeeStructures: () => ({ data: [...FEES, ...h.extra], isSuccess: true, isError: false, refetch: vi.fn() }),
  useFeeStructureUsage: (...args: unknown[]) => (h.usageArgs.push(args), { data: h.usageFailed ? undefined : h.usage, isLoading: false, isError: h.usageFailed, refetch: vi.fn() }),
  useFeeStructureVersions: () => ({ data: undefined }),
  useCreateFeeStructure: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateFeeStructure: () => ({ mutateAsync: h.update, isPending: false }),
  useDeleteFeeStructure: () => ({ mutateAsync: h.remove, isPending: false }),
}))
vi.mock('../../../hooks/useSchoolGradeOptions', () => ({ useSchoolGradeOptions: () => ({ gradeCodes: ['1', '2'], options: [], isLoading: false, source: 'enabledGradeLevels' }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's' }) }))
vi.mock('../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-22' }))
vi.mock('../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', locale: 'en-US', timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('../../../components/configuration/FeeStructureForm', () => ({ FeeStructureForm: () => <div>fee form</div> }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: h.warning } }))
vi.mock('@edforge/identity-services', () => ({ useSchoolBranding: () => h.branding }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => h.navigate, useSearch: () => h.search }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

beforeEach(() => {
  h.navigate.mockReset()
  h.update.mockReset().mockResolvedValue({})
  h.remove.mockReset().mockResolvedValue({})
  h.search = {}
  h.usage = USAGE()
  h.usageArgs = []
  h.usageFailed = false
  h.yearsFailed = false
  h.extra = []
  h.past = false
  h.warning.mockReset()
  h.branding = {}
})
afterEach(cleanup)

const rows = () => Array.from(document.querySelectorAll('[data-row-id]')).map((el) => el.getAttribute('data-row-id'))

describe('Fee setup', () => {
  it('opens on the first grade with its fees, and a fee opens in place', () => {
    render(<Page />)
    expect(screen.getByRole('heading', { level: 2, name: /1/ })).toBeInTheDocument()
    expect(rows()).toEqual(['pri', 'spt', 'adm'])
    fireEvent.click(screen.getByRole('button', { name: /Tuition · Primary/ }))
    expect(h.navigate.mock.calls[0]![0].search({})).toEqual({ sel: 'pri' })
  })

  it('says a fee with no set price varies, and offers no price to change', () => {
    h.extra = [fee('trips', { name: 'Field trips', feeType: 'custom', frequency: 'one_time', amount: 0, amountVaries: true, assignmentMode: 'opt_in' })]
    h.search = { sel: 'trips' }
    render(<Page />)
    const row = screen.getByRole('button', { name: /Field trips/ })
    expect(row).toHaveTextContent('feesPage.byGrade.how.varies · feesPage.byGrade.who.asks')
    expect(row).toHaveTextContent('feesPage.byGrade.varies')
    expect(screen.queryByRole('button', { name: 'feesPage.quick.price' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'feesPage.quick.edit' })).toBeNull()
    expect(screen.getByRole('button', { name: 'feesPage.quick.assign' })).toBeInTheDocument()
  })

  it('does not add an opt-in tuition to the grade’s monthly tuition', () => {
    h.extra = [fee('extra', { name: 'Extra tuition', amount: 500, gradeLevels: ['1'], assignmentMode: 'opt_in' })]
    render(<Page />)
    expect(document.body.textContent).toContain('2,800')
    expect(document.body.textContent).not.toContain('3,300')
  })

  it('does not add a new-students-only tuition to the grade’s monthly tuition', () => {
    h.search = { view: undefined }
    h.extra = [fee('join', { name: 'Joining tuition', amount: 500, gradeLevels: ['1'], enrollmentTypes: ['new_admission'] })]
    render(<Page />)
    expect(document.body.textContent).toContain('2,800')
    expect(document.body.textContent).not.toContain('3,300')
  })

  it('never says "No tuition" of a grade whose tuition bills each term', () => {
    h.search = { view: undefined, grade: '2' }
    h.extra = [fee('termly', { name: 'Term tuition', amount: 9000, frequency: 'quarterly', gradeLevels: ['2'] })]
    render(<Page />)
    expect(screen.getByText('Term tuition')).toBeInTheDocument()
    const heading = screen.getByRole('heading', { level: 2 })
    expect(heading.parentElement!.textContent).not.toContain('noTuition')
  })

  it('marks a fee only new students pay', () => {
    h.search = { view: undefined }
    h.extra = [fee('join', { name: 'Joining kit', gradeLevels: ['1'], enrollmentTypes: ['new_admission'] })]
    render(<Page />)
    expect(screen.getByRole('button', { name: /Joining kit/ }).textContent).toContain('byGrade.who.new')
  })

  it('shows no figure when the school years cannot be read', () => {
    h.yearsFailed = true
    render(<Page />)
    expect(screen.getByText('feesPage.empty.error')).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('2,800')
  })

  it('leaves another grade’s tuition out', () => {
    h.search = { grade: '2' }
    render(<Page />)
    expect(rows()).toEqual(['spt', 'adm'])
  })

  it('stops a fee that billed, saying how many drafts still have it, and asks no reason', async () => {
    h.usage = { ...USAGE(), items: [item('pri', { invoices: 3, students: 3, billed: 8400, drafts: 2, neverBilled: false })] }
    h.search = { sel: 'pri' }
    render(<Page />)
    fireEvent.click(screen.getByRole('button', { name: 'feesPage.byGrade.stop' }))
    expect(screen.getByRole('note')).toHaveTextContent('feesPage.end.drafts:{"count":2}')
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'feesPage.end.stopConfirm' })) })
    expect(h.update).toHaveBeenCalledWith({ id: 'pri', data: { isActive: false } })
  })

  it('gives no warning when no draft has the fee', () => {
    h.search = { sel: 'pri' }
    render(<Page />)
    fireEvent.click(screen.getByRole('button', { name: 'feesPage.byGrade.stop' }))
    expect(screen.queryByRole('note')).toBeNull()
  })

  it('deletes only a fee that was never on an invoice', async () => {
    h.search = { sel: 'spt' }
    render(<Page />)
    expect(screen.queryByRole('button', { name: 'feesPage.byGrade.stop' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'feesPage.quick.delete' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'feesPage.end.deleteConfirm' })) })
    expect(h.remove).toHaveBeenCalledWith('spt')
  })

  it('with a partial summary, offers no Delete and says drafts could not be checked', () => {
    h.usage = { ...USAGE(), truncated: true }
    h.search = { sel: 'spt' }
    render(<Page />)
    expect(screen.queryByRole('button', { name: 'feesPage.quick.delete' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'feesPage.byGrade.stop' }))
    expect(screen.getByRole('note')).toHaveTextContent('feesPage.end.draftsUnknown')
  })

  it('says so when the billed-fee summary cannot be read, and offers no Delete', () => {
    h.usageFailed = true
    h.search = { sel: 'spt' }
    render(<Page />)
    expect(screen.getByText('feesPage.empty.usageError')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'feesPage.quick.delete' })).toBeNull()
  })

  it('charges a stopped fee again, and lists none that a copy in use replaced', async () => {
    h.extra = [
      fee('old', { name: 'Locker fee', feeType: 'miscellaneous', frequency: 'annual', amount: 40, isActive: false }),
      fee('dup', { name: 'Sports Fee', feeType: 'miscellaneous', frequency: 'annual', isActive: false }),
    ]
    render(<Page />)
    fireEvent.click(screen.getByRole('button', { name: 'feesPage.byGrade.stopped' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).queryByText('Sports Fee')).toBeNull()
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: 'feesPage.end.restore' })) })
    expect(h.update).toHaveBeenCalledWith({ id: 'old', data: { isActive: true } })
  })

  it('has no Stopped fees link when nothing was stopped, and no year button with one year', () => {
    render(<Page />)
    expect(screen.queryByRole('button', { name: 'feesPage.byGrade.stopped' })).toBeNull()
    expect(screen.queryByRole('button', { name: /feesPage\.year\.change/ })).toBeNull()
  })

  it('shows an ended year read only', () => {
    h.past = true
    h.extra = [fee('was', { name: 'Old tuition', academicYearId: 'p', academicYear: '2082' })]
    h.search = { year: 'p', sel: 'was' }
    render(<Page />)
    expect(rows()).toEqual(['was'])
    expect(screen.getByText('feesPage.byGrade.ended')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /feesPage\.byGrade\.(add|stop)/ })).toBeNull()
  })

  it('prints one page of prices, with no student counts', () => {
    render(<Page />)
    fireEvent.click(screen.getByRole('button', { name: 'feesPage.prices.title' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('table')).toHaveTextContent('2,800')
    expect(dialog).not.toHaveTextContent('students')
  })

  it('heads the printed page with the school’s logo, address and contact', () => {
    h.branding = { data: { branding: { formalName: 'Alder Ridge School', addressLines: ['12 Ridge Road'], phone: '555-0100' }, urls: { logo: 'https://files.example/logo.png' } } }
    render(<Page />)
    fireEvent.click(screen.getByRole('button', { name: 'feesPage.prices.title' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent('Alder Ridge School')
    expect(dialog).toHaveTextContent('12 Ridge Road')
    expect(dialog).toHaveTextContent('555-0100')
    expect(dialog.querySelector('img')).toHaveAttribute('src', 'https://files.example/logo.png')
  })

  it('warns when the letterhead cannot be read', () => {
    h.branding = { isError: true }
    render(<Page />)
    fireEvent.click(screen.getByRole('button', { name: 'feesPage.prices.title' }))
    expect(h.warning).toHaveBeenCalledWith('feesPage.prices.letterheadFailed', { id: 'price-page-letterhead' })
  })
})
