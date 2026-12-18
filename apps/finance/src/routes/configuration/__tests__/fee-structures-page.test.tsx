/**
 * Fee setup (F-9): Fees by class (each fee with how often, who pays, how
 * much), Discounts apart by who grants them, Ways to pay by name with
 * Connect for a method that still needs its keys. Billing staff only; the
 * quick look keeps what a fee's standing allows (retire a billed fee, delete
 * one the usage summary says never billed).
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import Page from '../fee-structures'

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  search: {} as Record<string, unknown>,
  update: vi.fn(),
  remove: vi.fn(),
  saveGateway: vi.fn(),
  usage: undefined as unknown,
  usageArgs: [] as unknown[][],
  fees: [] as unknown[],
  feesError: false,
  canManage: true,
  online: true,
  gateways: [] as unknown[],
  rules: [] as unknown[],
  rulesArgs: [] as string[],
}))
const fee = (id: string, over: Record<string, unknown> = {}) => ({
  id, schoolId: 's', name: id, academicYear: '2083', academicYearId: 'y', feeType: 'tuition', amount: 1000, currency: 'NPR', taxRate: 0, taxType: 'none',
  frequency: 'monthly', gradeLevels: [], isActive: true, effectiveFrom: '2026-04-14', createdAt: '2026-04-01T00:00:00Z', updatedAt: '', ...over,
})
const FEES = [
  fee('pri', { name: 'Tuition', amount: 2800, gradeLevels: ['1'] }),
  fee('pri2', { name: 'Tuition', amount: 3000, gradeLevels: ['2'] }),
  fee('bus', { name: 'Transport', feeType: 'transport', amount: 800, assignmentMode: 'opt_in' }),
  fee('adm', { name: 'Admission Fee', feeType: 'admission', frequency: 'one_time', amount: 20000, enrollmentTypes: ['new_admission'] }),
  fee('spt', { name: 'Sports Fee', feeType: 'miscellaneous', frequency: 'annual' }),
]
const item = (id: string, over: Record<string, unknown> = {}) => ({ familyId: id, feeStructureIds: [id], currentFeeStructureId: id, invoices: 0, students: 0, billed: 0, paid: 0, drafts: 0, draftTotal: 0, draftsAtOldVersion: 0, agreements: 0, neverBilled: true, ...over })
const USAGE = () => ({
  schoolId: 's',
  academicYear: '2083',
  truncated: false,
  items: [item('pri', { invoices: 1, students: 1, billed: 2800, neverBilled: false, agreements: 2 }), item('adm', { invoices: 1, students: 1, billed: 20000, neverBilled: false }), item('spt'), item('pri2'), item('bus')],
})
const RULES = [
  { id: 'sib', name: 'Siblings', academicYearId: 'y', type: 'percentage', value: 10, applicableFeeTypes: ['tuition'], priority: 1, condition: { type: 'sibling', minSiblings: 2 }, isActive: true },
  { id: 'sch', name: 'Scholarship', academicYearId: 'y', type: 'percentage', value: 50, applicableFeeTypes: ['tuition'], priority: 2, condition: { type: 'scholarship', studentIds: ['a', 'b'] }, isActive: true },
]

vi.mock('@edforge/finance-services', () => ({
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14' }], isLoading: false }),
  useFeeStructures: () => ({ data: h.feesError ? undefined : h.fees, isSuccess: !h.feesError, isError: h.feesError, refetch: vi.fn() }),
  useFeeStructureUsage: (...args: unknown[]) => (h.usageArgs.push(args), { data: h.usage, isLoading: false, isError: false }),
  useFeeStructureVersions: () => ({ data: undefined }),
  useUpdateFeeStructure: () => ({ mutateAsync: h.update, isPending: false }),
  useDeleteFeeStructure: () => ({ mutateAsync: h.remove, isPending: false }),
  useDiscountRules: (schoolId: string) => (h.rulesArgs.push(schoolId), { data: schoolId ? h.rules : undefined, isSuccess: !!schoolId, isError: false }),
  useDeleteDiscountRule: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useGatewayConfigs: (schoolId: string) => ({ data: schoolId ? h.gateways : undefined, isLoading: false, isError: false, error: null }),
  useSaveGatewayConfig: () => ({ mutateAsync: h.saveGateway, isPending: false }),
  useFeeAssignments: () => ({ data: [] }),
}))
vi.mock('@edforge/abac', () => ({ usePermission: () => h.canManage, useFinanceFlag: () => false }))
vi.mock('@edforge/ui', async (orig) => ({ ...(await orig<object>()), useOnlineStatus: () => h.online }))
vi.mock('../../../hooks/useSchoolGradeOptions', () => ({ useSchoolGradeOptions: () => ({ gradeCodes: ['1', '2'], options: [], isLoading: false, source: 'enabledGradeLevels' }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's' }) }))
vi.mock('../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-22' }))
vi.mock('../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', locale: 'en-US', timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => h.navigate, useSearch: () => h.search }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

beforeEach(() => {
  h.navigate.mockReset()
  h.update.mockReset().mockResolvedValue({})
  h.remove.mockReset().mockResolvedValue({})
  h.saveGateway.mockReset().mockResolvedValue({})
  h.search = {}
  h.usage = USAGE()
  h.usageArgs = []
  h.fees = FEES
  h.feesError = false
  h.canManage = true
  h.online = true
  h.gateways = []
  h.rules = RULES
  h.rulesArgs = []
})
afterEach(cleanup)

const G1 = 'generateInvoices.gradeLabel:{"grade":"1"}'
const G2 = 'generateInvoices.gradeLabel:{"grade":"2"}'
const lastSearch = () => h.navigate.mock.calls.at(-1)![0].search({})

describe('Fee setup, Fees', () => {
  it("shows the first class's fees, most often billed first, each with how often, who pays and how much", () => {
    render(<Page />)
    expect(screen.getByRole('heading', { level: 2, name: G1 })).toBeInTheDocument()
    const fees = within(screen.getByRole('region', { name: G1 })).getAllByRole('listitem').map((li) => li.textContent)
    expect(fees).toHaveLength(4)
    expect(fees[0]).toMatch(/^TuitionfeeSetup\.rhythm\.monthly · feeSetup\.who\.everyone.*2,800/)
    expect(fees[1]).toMatch(/^TransportfeeSetup\.rhythm\.monthly · feeSetup\.who\.chosen/)
    expect(fees[2]).toMatch(/^Sports Fee/)
    expect(fees[3]).toMatch(/^Admission Fee.*feeSetup\.who\.new/)
    // Most families of Grade 1 pay tuition each month; transport is chosen.
    expect(screen.getByText(/^feeSetup\.forMost:\{"amount":"[^"]*2,800"\}$/)).toBeInTheDocument()
    expect(screen.getByText('feeSetup.nextBill')).toBeInTheDocument()
  })

  it('wider than a phone, the classes are a list with their monthly tuition, and picking one writes the URL', () => {
    render(<Page />)
    const classes = screen.getByRole('region', { name: 'feeSetup.classes' })
    expect(within(classes).getByText(/3,000/)).toBeTruthy()
    fireEvent.click(within(classes).getByRole('button', { name: new RegExp(G2.replace(/[{}"]/g, '.')) }))
    expect(lastSearch()).toMatchObject({ grade: '2', sel: undefined })
  })

  it('the page has one visible h1 and its year', () => {
    render(<Page />)
    const h1s = screen.getAllByRole('heading', { level: 1 })
    expect(h1s).toHaveLength(1)
    expect(h1s[0]).toHaveTextContent('feeSetup.title')
    expect(screen.getByText('feeSetup.year:{"year":"2083"}')).toBeInTheDocument()
  })

  it('a fee opens its quick look, which offers Retire on a fee that billed and asks why', async () => {
    h.search = { sel: 'pri' }
    render(<Page />)
    const panel = screen.getByRole('complementary', { name: 'feesPage.quick.label' })
    fireEvent.click(within(panel).getByRole('button', { name: 'feesPage.quick.retire' }))
    fireEvent.change(screen.getByLabelText(/feesPage\.dialog\.reason/), { target: { value: 'Replaced by the new rate card' } })
    fireEvent.click(screen.getByRole('button', { name: 'feesPage.dialog.retireConfirm' }))
    await vi.waitFor(() => expect(h.update).toHaveBeenCalledWith({ id: 'pri', data: { isActive: false, reason: 'Replaced by the new rate card' } }))
  })

  it('offers Delete only on a fee the usage summary says never billed; a partial summary offers Retire', () => {
    h.search = { sel: 'spt' }
    const { unmount } = render(<Page />)
    let panel = screen.getByRole('complementary', { name: 'feesPage.quick.label' })
    expect(within(panel).getByRole('button', { name: 'feesPage.quick.delete' })).toBeInTheDocument()
    unmount()
    h.usage = { ...USAGE(), truncated: true }
    render(<Page />)
    panel = screen.getByRole('complementary', { name: 'feesPage.quick.label' })
    expect(within(panel).queryByRole('button', { name: 'feesPage.quick.delete' })).toBeNull()
    expect(within(panel).getByRole('button', { name: 'feesPage.quick.retire' })).toBeInTheDocument()
    expect(h.usageArgs[0]).toEqual(['s', '2083'])
  })

  it('Add a fee opens New fee', () => {
    render(<Page />)
    fireEvent.click(screen.getByRole('button', { name: 'feeSetup.addFee' }))
    expect(h.navigate).toHaveBeenCalledWith({ to: '/configuration/fee-structures/new' })
  })

  it('with no fees, says so and offers tuition for the first class', () => {
    h.fees = []
    render(<Page />)
    expect(screen.getByText('feeSetup.empty.title')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: `feeSetup.empty.action:{"grade":${JSON.stringify(G1)}}` })).toBeInTheDocument()
  })

  it('a failed read says nothing changed and offers to try again', () => {
    h.feesError = true
    render(<Page />)
    expect(screen.getByText('feeSetup.loadFailed')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'feeSetup.retry' })).toBeInTheDocument()
  })

  it('offline, says changes wait and offers no change', () => {
    h.online = false
    render(<Page />)
    expect(screen.getByRole('status')).toHaveTextContent('feeSetup.offline')
    expect(screen.queryByRole('button', { name: 'feeSetup.addFee' })).toBeNull()
  })

  it('a role that does not manage billing (a vice principal) has no way in', () => {
    h.canManage = false
    render(<Page />)
    expect(screen.getByText('feeSetup.noAccess.title')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'feeSetup.tabs.label' })).toBeNull()
  })
})

describe('Fee setup, Discounts', () => {
  it('the Fees tab reads no discount rules; the Discounts tab does', () => {
    render(<Page />)
    expect(h.rulesArgs.every((id) => id === '')).toBe(true)
    cleanup()
    h.search = { tab: 'discounts' }
    render(<Page />)
    expect(h.rulesArgs.at(-1)).toBe('s')
  })

  it('keeps the discounts that apply on their own apart from the ones someone grants', () => {
    h.search = { tab: 'discounts' }
    render(<Page />)
    const own = screen.getByRole('region', { name: 'feeSetup.discounts.automatic' })
    const granted = screen.getByRole('region', { name: 'feeSetup.discounts.granted' })
    expect(within(own).getByText('Siblings')).toBeInTheDocument()
    expect(within(granted).getByText('Scholarship')).toBeInTheDocument()
    fireEvent.click(within(granted).getByRole('button', { name: /Scholarship/ }))
    expect(lastSearch()).toMatchObject({ rule: 'sch' })
  })

  it('with none, says how the two kinds work', () => {
    h.search = { tab: 'discounts' }
    h.rules = []
    render(<Page />)
    expect(screen.getByText('feeSetup.discounts.emptyTitle')).toBeInTheDocument()
  })
})

describe('Fee setup, Ways to pay', () => {
  it('names every method, never a glyph; a method with no keys offers Connect', () => {
    h.search = { tab: 'methods' }
    h.gateways = [{ id: 'g1', schoolId: 's', gateway: 'esewa', isEnabled: true, isTestMode: false, displayName: 'eSewa', displayOrder: 1, credentials: { merchantCode: '****', secretKey: '****' } }]
    render(<Page />)
    const online = screen.getByRole('region', { name: 'feeSetup.methods.online' })
    expect(within(online).getAllByRole('button', { name: 'feeSetup.methods.connect' })).toHaveLength(4)
    expect(within(online).getByText('feeSetup.methods.on')).toBeInTheDocument()
    expect(online.querySelector('svg')).toBeNull()
    const counter = screen.getByRole('region', { name: 'feeSetup.methods.counter' })
    expect(within(counter).getAllByRole('listitem')).toHaveLength(3)
  })

  it('turning a connected method off keeps its stored keys (sends none)', async () => {
    h.search = { tab: 'methods' }
    h.gateways = [{ id: 'g1', schoolId: 's', gateway: 'khalti', isEnabled: true, isTestMode: true, displayName: 'Khalti', displayOrder: 1, credentials: { publicKey: '****', secretKey: '****' } }]
    render(<Page />)
    fireEvent.click(screen.getByRole('switch'))
    await vi.waitFor(() => expect(h.saveGateway).toHaveBeenCalledWith({ gateway: 'khalti', config: { isEnabled: false, isTestMode: true, credentials: {} } }))
  })

  it('Connect asks for the keys and turns the method on', async () => {
    h.search = { tab: 'methods' }
    render(<Page />)
    fireEvent.click(screen.getAllByRole('button', { name: 'feeSetup.methods.connect' })[0])
    const sheet = screen.getByRole('dialog')
    const save = within(sheet).getByRole('button', { name: 'feeSetup.methods.sheet.save' })
    expect(save).toBeEnabled()
    fireEvent.click(save)
    const alerts = await within(sheet).findAllByRole('alert')
    expect(alerts.map((a) => a.textContent)).toEqual([
      'feeSetup.methods.sheet.missing:{"key":"paymentGateways.credentials.merchantCode"}',
      'feeSetup.methods.sheet.missing:{"key":"paymentGateways.credentials.secretKey"}',
    ])
    expect(within(sheet).getByLabelText(/paymentGateways\.credentials\.merchantCode/)).toHaveAttribute('aria-describedby', expect.stringContaining(alerts[0]!.id))
    expect(within(sheet).getByLabelText(/paymentGateways\.credentials\.merchantCode/)).toHaveFocus()
    expect(h.saveGateway).not.toHaveBeenCalled()
    fireEvent.change(within(sheet).getByLabelText(/paymentGateways\.credentials\.merchantCode/), { target: { value: 'EPAYTEST' } })
    fireEvent.change(within(sheet).getByLabelText(/paymentGateways\.credentials\.secretKey/), { target: { value: 's3cret' } })
    fireEvent.click(save)
    await vi.waitFor(() => expect(h.saveGateway).toHaveBeenCalledWith({ gateway: 'esewa', config: { isEnabled: true, isTestMode: true, credentials: { merchantCode: 'EPAYTEST', secretKey: 's3cret' } } }))
  })

  it('a gateway list that is not a list reads as nothing connected instead of crashing', () => {
    h.search = { tab: 'methods' }
    h.gateways = { items: [] } as unknown as unknown[]
    render(<Page />)
    expect(screen.getAllByRole('button', { name: 'feeSetup.methods.connect' })).toHaveLength(5)
  })

  it('a connected method names its merchant ID when the server sends it unmasked', () => {
    h.search = { tab: 'methods' }
    h.gateways = [{ id: 'g1', schoolId: 's', gateway: 'esewa', isEnabled: true, isTestMode: false, displayName: 'eSewa', displayOrder: 1, credentials: { merchantCode: '9801xxxx21', secretKey: '****' } }]
    render(<Page />)
    expect(screen.getByText('feeSetup.methods.merchant:{"code":"9801xxxx21"} · feeSetup.methods.on')).toBeInTheDocument()
  })
})
