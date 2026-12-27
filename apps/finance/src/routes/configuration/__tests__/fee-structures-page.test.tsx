/**
 * Fee structures: the year's fees grouped by type with every count from the
 * rows; a grade filters; the quick look offers what the fee's standing
 * allows (retire a billed fee, delete one the server's usage summary says
 * never billed; with no or a partial summary, Retire and no billed figure).
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import Page from '../fee-structures'

const h = vi.hoisted(() => ({ navigate: vi.fn(), search: {} as Record<string, unknown>, update: vi.fn(), remove: vi.fn(), usage: undefined as unknown, usageArgs: [] as unknown[][], yearsFailed: false, extra: [] as unknown[] }))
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
  useAcademicYears: () => (h.yearsFailed ? { isError: true, isSuccess: false, refetch: vi.fn() } : { data: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active' }], isSuccess: true, isError: false, refetch: vi.fn() }),
  useFeeStructures: () => ({ data: [...FEES, ...h.extra], isSuccess: true, isError: false, refetch: vi.fn() }),
  useFeeStructureUsage: (...args: unknown[]) => (h.usageArgs.push(args), { data: h.usage, isLoading: false, isError: false }),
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
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => h.navigate, useSearch: () => ({ view: 'list', ...h.search }) }))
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
  h.yearsFailed = false
  h.extra = []
})
afterEach(cleanup)

const names = () => screen.getAllByRole('row').filter((r) => r.getAttribute('data-row-id')).map((r) => r.getAttribute('data-row-id'))

describe('Fee structures', () => {
  it('lists the fees in use grouped by type, with chips counted from the rows', () => {
    render(<Page />)
    expect(names()).toEqual(['pri', 'adm'])
    expect(screen.getByRole('button', { name: /feesPage\.chips\.never_billed/ })).toHaveTextContent('1')
    expect(screen.getByRole('button', { name: /feesPage\.chips\.all/ })).toHaveTextContent('3')
  })

  it("wider than a phone, the head row's label is the page's one h1, visible (page-title)", () => {
    render(<Page />)
    const h1s = screen.getAllByRole('heading', { level: 1 })
    expect(h1s).toHaveLength(1)
    expect(h1s[0]).not.toHaveClass('sr-only')
  })

  it('on a phone held upright, the head row says only the year; the frame names the screen', () => {
    const real = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: q.startsWith('(max-width: 767px)'), media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia
    try {
      render(<Page />)
      const band = screen.getByRole('region', { name: 'feesPage.band' })
      expect(within(band).queryByText('feesPage.title')).toBeNull()
      expect(within(band).getByText(/^feesPage\.year\.for/)).toBeInTheDocument()
    } finally {
      window.matchMedia = real
    }
  })

  it('a grade in the band writes the URL', () => {
    render(<Page />)
    fireEvent.click(screen.getAllByRole("button", { name: /feesPage\.cost\.bar/ })[0])
    expect(h.navigate.mock.calls[0][0].search({})).toMatchObject({ grade: '1' })
  })

  it('offers Retire on a fee that billed and asks why before retiring', async () => {
    h.search = { sel: 'pri' }
    render(<Page />)
    const panel = screen.getByRole('complementary', { name: 'feesPage.quick.label' })
    fireEvent.click(within(panel).getByRole('button', { name: 'feesPage.quick.retire' }))
    fireEvent.click(screen.getByRole('button', { name: 'feesPage.dialog.retireConfirm' }))
    expect(screen.getByRole('alert')).toHaveTextContent('feesPage.dialog.reasonRequired')
    fireEvent.change(screen.getByLabelText(/feesPage\.dialog\.reason/), { target: { value: 'Replaced by the new rate card' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'feesPage.dialog.retireConfirm' })) })
    await vi.waitFor(() => expect(h.update).toHaveBeenCalledWith({ id: 'pri', data: { isActive: false, reason: 'Replaced by the new rate card' } }))
  })

  it('offers Delete only on a fee that never billed', () => {
    h.search = { sel: 'spt', chip: 'all' }
    render(<Page />)
    const panel = screen.getByRole('complementary', { name: 'feesPage.quick.label' })
    expect(within(panel).getByRole('button', { name: 'feesPage.quick.delete' })).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'feesPage.quick.retire' })).not.toBeInTheDocument()
  })

  it("reads the year's usage summary and shows what each fee billed, from it (#871)", () => {
    h.search = { sel: 'pri' }
    render(<Page />)
    expect(h.usageArgs[0]).toEqual(['s', '2083'])
    expect(screen.getByText(/feesPage\.table\.billedLine:\{"billed":"[^"]*2,800","count":1/)).toBeInTheDocument()
    const panel = screen.getByRole('complementary', { name: 'feesPage.quick.label' })
    expect(within(panel).getByText(/feesPage\.quick\.agreementsCount:\{"count":2\}/)).toBeInTheDocument()
  })

  it('with a partial summary, no billed figure, no never billed and no Delete', () => {
    h.usage = { ...USAGE(), truncated: true }
    h.search = { sel: 'spt', chip: 'all' }
    render(<Page />)
    expect(screen.getByRole('button', { name: /feesPage\.chips\.never_billed/ })).toHaveTextContent('0')
    expect(screen.queryByText(/feesPage\.table\.billedLine/)).toBeNull()
    const panel = screen.getByRole('complementary', { name: 'feesPage.quick.label' })
    expect(within(panel).queryByRole('button', { name: 'feesPage.quick.delete' })).not.toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'feesPage.quick.retire' })).toBeInTheDocument()
    expect(within(panel).queryByText('feesPage.quick.thisYear')).toBeNull()
  })
})

describe('Fee setup by grade', () => {
  it('opens on the first grade with its fees, and a fee opens its quick look', () => {
    h.search = { view: undefined }
    render(<Page />)
    expect(screen.getByRole('heading', { level: 2, name: /1/ })).toBeInTheDocument()
    expect(names_()).toEqual(['adm', 'spt', 'pri'])
    fireEvent.click(screen.getByRole('button', { name: /Tuition · Primary/ }))
    expect(h.navigate.mock.calls[0]![0].search({})).toEqual({ sel: 'pri' })
  })

  it('does not add an opt-in tuition to the grade’s monthly tuition', () => {
    h.search = { view: undefined }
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

  it.each([
    ['year', 0, '36,000'],
    ['term', 1, '9,000'],
    ['month', 1, '9,000'],
  ])('on the price sheet, a %s of a quarterly fee is what the family is billed', (per, asQuarter, amount) => {
    h.search = { view: 'sheet', per }
    h.extra = [fee('lab', { name: 'Quarterly lab', amount: 9000, frequency: 'quarterly', feeType: 'lab', gradeLevels: ['1'] })]
    render(<Page />)
    const row = screen.getByRole('row', { name: /Quarterly lab/ })
    expect(row.textContent).toContain(asQuarter ? 'sheet.perQuarter' : amount)
    expect(row.textContent).not.toContain('12,000')
  })

  it('marks a fee only new students pay', () => {
    h.search = { view: undefined }
    h.extra = [fee('join', { name: 'Joining kit', gradeLevels: ['1'], enrollmentTypes: ['new_admission'] })]
    render(<Page />)
    expect(screen.getByRole('button', { name: /Joining kit/ }).textContent).toContain('byGrade.newOnly')
  })

  it('shows no figure when the school years cannot be read', () => {
    h.search = { view: undefined }
    h.yearsFailed = true
    render(<Page />)
    expect(screen.getByText('feesPage.empty.error')).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('2,800')
  })

  it('leaves another grade’s tuition out', () => {
    h.search = { view: undefined, grade: '2' }
    render(<Page />)
    expect(names_()).toEqual(['adm', 'spt'])
  })
})

function names_() {
  return Array.from(document.querySelectorAll('button[data-row-id]')).map((el) => el.getAttribute('data-row-id'))
}
