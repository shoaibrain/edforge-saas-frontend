/**
 * New agreement: a page started from an agreement takes its children and fees;
 * a term chip and a family total build today's CreateAgreementDto (the
 * allocation adds up to the total, split like standard); Approve and start
 * creates then activates, and only a TenantAdmin sees it.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import Page from '../create'

const CreateAgreementPage = () => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <Page />
  </QueryClientProvider>
)

const h = vi.hoisted(() => ({
  personas: undefined as string[] | undefined,
  create: vi.fn(),
  activate: vi.fn(),
  navigate: vi.fn(),
  admin: true,
  search: { from: 'agr-0' } as Record<string, string>,
}))

const SOURCE = {
  id: 'agr-0', title: 'Old', status: 'cancelled', version: 1, studentIds: ['a', 'b'],
  payer: { name: 'Santosh Chaudhary', phone: '9800000000' }, agreementType: 'fixed_total', coveredFeeTypes: ['exam', 'transport'],
  students: [
    { studentId: 'a', name: 'Aadesh Chaudhary', gradeLevel: '3', resolved: true },
    { studentId: 'b', name: 'Aashik Chaudhary', gradeLevel: '2', resolved: true },
  ],
}
const STRUCTURES = [
  { id: 'ex', feeType: 'exam', name: 'Examination', amount: 2000, frequency: 'quarterly', isActive: true, gradeLevels: [] },
  { id: 'tr3', feeType: 'transport', name: 'Transport', amount: 900, frequency: 'monthly', isActive: true, gradeLevels: ['3'] },
  { id: 'tr2', feeType: 'transport', name: 'Transport', amount: 600, frequency: 'monthly', isActive: true, gradeLevels: ['2'] },
  { id: 'tu', feeType: 'tuition', name: 'Tuition', amount: 5000, frequency: 'monthly', isActive: true, gradeLevels: [], taxRate: 13 },
]

vi.mock('@edforge/finance-services', () => ({
  useContactReach: () => ({ known: true, mayReach: () => true }),
  agreementKeys: { studentSummary: (s: string, id: string) => ['sum', s, id] },
  getStudentAgreementSummary: async () => ({ items: [] }),
  useCreateAgreement: () => ({ mutateAsync: h.create, isPending: false }),
  useActivateAgreement: () => ({ mutateAsync: h.activate, isPending: false }),
  useAgreement: () => ({ data: SOURCE }),
  useCurrentAcademicYear: () => ({ data: { yearId: 'y', name: '2083', startDate: '2026-04-14', endDate: '2027-04-13' } }),
  useFeeStructures: () => ({ data: STRUCTURES }),
  useGradingPeriods: () => ({ data: [] }),
  useStudentFamily: () => ({ data: { family: null, siblings: [] } }),
  useSchoolFamilies: () => ({ data: [] }),
  useLoadSchoolFamilies: () => () => {},
  useGradeCounts: () => ({ data: [] }),
  useFamiliesMembers: () => [],
  useEnrolledStudents: () => ({ data: [], isLoading: false }),
  useSearchStudents: () => ({ data: [], isFetching: false }),
}))
vi.mock('@edforge/abac', () => ({ useIsTenantAdmin: () => h.admin, usePermission: () => true, usePersonas: () => h.personas ?? ['admin'] }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-21' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', locale: 'en-US', dateFormat: 'YYYY-MM-DD' }),
  useSchoolCurrency: () => 'NPR',
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
  useSearch: () => h.search,
  Link: ({ children, className }: { children: React.ReactNode; className?: string }) => <a className={className}>{children}</a>,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

beforeEach(() => {
  h.personas = undefined
  h.create.mockReset().mockResolvedValue({ id: 'agr-new', version: 1 })
  h.activate.mockReset().mockResolvedValue({})
  h.navigate.mockReset()
  h.admin = true
})
afterEach(cleanup)

async function fillAndPick() {
  render(<CreateAgreementPage />)
  await screen.findAllByText('Aashik Chaudhary')
  fireEvent.click(screen.getByRole('radio', { name: /agreementNew\.term\.year/ }))
  fireEvent.change(screen.getByLabelText(/agreementNew\.price\.total/), { target: { value: '20000' } })
}

describe('New agreement', () => {
  it('is closed to the vice principal, who has no money job', () => {
    h.personas = ['vice-principal']
    render(<Page />)
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('saves a draft with today\'s request: children, payer, fees, term and a total split like standard', async () => {
    await fillAndPick()
    fireEvent.click(screen.getByRole('button', { name: 'agreementNew.side.draft' }))
    await waitFor(() => expect(h.create).toHaveBeenCalledTimes(1))
    const dto = h.create.mock.calls[0][0]
    expect(dto).toMatchObject({
      title: 'Chaudhary siblings 2083',
      payer: { name: 'Santosh Chaudhary', phone: '9800000000' },
      studentIds: ['a', 'b'],
      agreementType: 'fixed_total',
      coveredFeeTypes: ['exam', 'transport'],
      effectiveFrom: '2026-04-14',
      effectiveTo: '2027-04-13',
      currency: 'NPR',
    })
    const shares = dto.terms.allocation.map((x: { amount: number }) => x.amount)
    expect(shares.reduce((a: number, b: number) => a + b, 0)).toBeCloseTo(20000, 2)
    expect(shares[0]).toBeGreaterThan(shares[1])
    expect(h.activate).not.toHaveBeenCalled()
    expect(h.navigate).toHaveBeenCalledWith({ to: '/agreements/$agreementId', params: { agreementId: 'agr-new' } })
  })

  it('Approve and start creates, then activates the new version', async () => {
    await fillAndPick()
    fireEvent.click(screen.getByRole('button', { name: 'agreementNew.side.approve' }))
    const heading = await screen.findByText('agreementNew.side.confirmTitle')
    const dialog = heading.closest('[role="alertdialog"], [role="dialog"]') as HTMLElement
    fireEvent.click(within(dialog).getByRole('button', { name: 'agreementNew.side.confirmAction' }))
    await waitFor(() => expect(h.activate).toHaveBeenCalledWith({ agreementId: 'agr-new', data: { version: 1 } }))
  })

  it('Approve and start Cancel does not save', async () => {
    await fillAndPick()
    fireEvent.click(screen.getByRole('button', { name: 'agreementNew.side.approve' }))
    const heading = await screen.findByText('agreementNew.side.confirmTitle')
    const dialog = heading.closest('[role="alertdialog"], [role="dialog"]') as HTMLElement
    fireEvent.click(within(dialog).getByRole('button', { name: 'agreementNew.side.cancel' }))
    expect(h.create).not.toHaveBeenCalled()
    expect(h.activate).not.toHaveBeenCalled()
  })

  it('offers Approve and start only to a TenantAdmin', async () => {
    h.admin = false
    render(<CreateAgreementPage />)
    await screen.findAllByText('Aashik Chaudhary')
    expect(screen.queryByRole('button', { name: 'agreementNew.side.approve' })).not.toBeInTheDocument()
    expect(screen.getByText('agreementNew.side.officeNote')).toBeInTheDocument()
  })

  it('disables Tuition, which a fee structure taxes, with the reason', async () => {
    h.search = {}
    render(<CreateAgreementPage />)
    const tuition = screen.getByRole('checkbox', { name: /feeStructure\.types\.tuition/ })
    expect(tuition).toHaveAttribute('aria-disabled', 'true')
    expect(tuition).toHaveAccessibleName(/agreementNew\.fees\.taxed/)
    h.search = { from: 'agr-0' }
  })
})

describe('New agreement dates (ported from the old form)', () => {
  const typeDates = (from: string, to: string) => {
    fireEvent.change(document.getElementById('new-agreement-effectiveFrom')!, { target: { value: from } })
    fireEvent.change(document.getElementById('new-agreement-effectiveTo')!, { target: { value: to } })
  }
  async function ready() {
    render(<CreateAgreementPage />)
    await screen.findAllByText('Aashik Chaudhary')
    fireEvent.change(screen.getByLabelText(/agreementNew\.price\.total/), { target: { value: '20000' } })
  }
  const save = () => fireEvent.click(screen.getByRole('button', { name: 'agreementNew.side.draft' }))
  const fieldOf = (field: string) => document.getElementById(`new-agreement-${field}`)!.parentElement!.parentElement!

  it('echoes each date in both calendars', async () => {
    await ready()
    typeDates('2026-11-08', '2027-04-13')
    expect(screen.getByTestId('agreement-effectiveFrom-echo')).toHaveTextContent('"bs":"2083/07/22"')
  })

  it.each([
    ['a BS date typed as AD', '2083-07-23', '2083-12-30', 'agreement.wizard.validation.dateOutOfRange'],
    ['from after to', '2027-03-01', '2027-01-01', 'agreement.wizard.validation.dateOrder'],
    ['a term over 400 days', '2026-11-01', '2027-12-06', 'agreement.wizard.validation.termTooLong:{"max":400}'],
    ['a term already ended', '2026-01-01', '2026-11-14', 'agreement.wizard.validation.alreadyEnded'],
  ])('stops Save for %s', async (_case, from, to, message) => {
    await ready()
    typeDates(from, to)
    expect(screen.getAllByText(message).length).toBeGreaterThan(0)
    save()
    expect(screen.getByRole('alert')).toHaveTextContent(/agreement\.form\.summary\.fix/)
    expect(h.create).not.toHaveBeenCalled()
  })

  it('offers a BS year typed as AD converted', async () => {
    await ready()
    typeDates('2083-07-23', '2083-12-30')
    fireEvent.click(screen.getAllByRole('button', { name: /agreement\.form\.term\.useAd/ })[0])
    expect((document.getElementById('new-agreement-effectiveFrom') as HTMLInputElement).value).toContain('2026-11-09')
  })

  it('a date beyond two years needs the acknowledgement, which is sent, and a changed date needs it again', async () => {
    await ready()
    typeDates('2028-12-01', '2029-06-30')
    expect(screen.getByText('agreement.wizard.terms.dateWarning')).toBeInTheDocument()
    save()
    expect(h.create).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('checkbox', { name: 'agreement.wizard.terms.acknowledgeDateWarning' }))
    fireEvent.change(document.getElementById('new-agreement-effectiveTo')!, { target: { value: '2029-07-01' } })
    expect(screen.getByRole('checkbox', { name: 'agreement.wizard.terms.acknowledgeDateWarning' })).not.toBeChecked()
    fireEvent.click(screen.getByRole('checkbox', { name: 'agreement.wizard.terms.acknowledgeDateWarning' }))
    save()
    await waitFor(() => expect(h.create).toHaveBeenCalledTimes(1))
    expect(h.create.mock.calls[0][0]).toMatchObject({ effectiveFrom: '2028-12-01', acknowledgeDateWarning: true })
  })

  const refusal = (code: string, field: string) => ({ response: { status: 400, data: { statusCode: 400, code, message: 'refused', field, effectiveFrom: '2026-12-01', effectiveTo: '2027-06-30' } } })

  it.each([
    ['AGREEMENT_DATE_OUT_OF_RANGE', 'effectiveFrom', 'agreement.wizard.validation.dateOutOfRange'],
    ['AGREEMENT_TERM_TOO_LONG', 'effectiveTo', 'agreement.wizard.validation.termTooLong:{"max":400}'],
    ['AGREEMENT_ALREADY_ENDED', 'effectiveTo', 'agreement.wizard.validation.alreadyEnded'],
  ])('a server %s is shown on %s', async (code, field, message) => {
    h.create.mockRejectedValueOnce(refusal(code, field))
    await ready()
    typeDates('2026-12-01', '2027-06-30')
    save()
    await waitFor(() => expect(fieldOf(field)).toHaveTextContent(message))
  })

  it('an unknown 400 shows the server message', async () => {
    h.create.mockRejectedValueOnce({ response: { status: 400, data: { statusCode: 400, code: 'SOMETHING_NEW', message: 'The server explains why' } } })
    await ready()
    typeDates('2026-12-01', '2027-06-30')
    save()
    expect(await screen.findByText('The server explains why')).toBeInTheDocument()
  })

  it('the 409 date warning asks for the acknowledgement, and the retry carries it', async () => {
    h.create.mockRejectedValueOnce({ response: { status: 409, data: { statusCode: 409, code: 'AGREEMENT_DATE_WARNING', message: 'far' } } })
    await ready()
    typeDates('2026-12-01', '2027-06-30')
    save()
    const box = await screen.findByRole('checkbox', { name: 'agreement.wizard.terms.acknowledgeDateWarning' })
    fireEvent.click(box)
    save()
    await waitFor(() => expect(h.create).toHaveBeenCalledTimes(2))
    const { acknowledgeDateWarning, ...rest } = h.create.mock.calls[1][0]
    expect(acknowledgeDateWarning).toBe(true)
    const { acknowledgeDateWarning: _first, ...firstRest } = h.create.mock.calls[0][0]
    expect(rest).toEqual(firstRest)
  })

  it('every button in the form is type="button" (a submit button misfired on its first click)', async () => {
    render(<CreateAgreementPage />)
    await screen.findAllByText('Aashik Chaudhary')
    const form = screen.getByRole('form')
    const buttons = [...form.querySelectorAll('button')]
    expect(buttons.length).toBeGreaterThanOrEqual(10)
    expect(buttons.filter((b) => b.type !== 'button').map((b) => b.textContent)).toEqual([])
  })
})
