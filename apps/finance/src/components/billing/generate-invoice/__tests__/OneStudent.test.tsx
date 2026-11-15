/**
 * Generate invoices — One student. Every fee the student can be billed is
 * listed as soon as they are picked, ticked when it is on the invoice; the
 * server's billable-fees and dry run decide what applies, what is billed
 * already, and the total. Without those routes the page falls back to its
 * own rules.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'

const h = vi.hoisted(() => ({
  mutateAsync: vi.fn(async () => ({ id: 'inv-new' })),
  navigate: vi.fn(),
  billedFees: [] as Array<Record<string, unknown>>,
  billable: null as unknown,
  preview: null as unknown,
  previewFetching: false,
  previewError: false,
  refetchPreview: vi.fn(),
  searchMatches: undefined as unknown,
}))

const fee = (id: string, gradeLevels: string[], over: Record<string, unknown> = {}) => ({
  id,
  name: id,
  amount: 500,
  taxRate: 0,
  gradeLevels,
  isActive: true,
  feeType: 'tuition',
  frequency: 'annual',
  academicYearId: 'ay-26',
  academicYear: '2026-2027',
  createdAt: '2026-04-01T00:00:00Z',
  ...over,
})

vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useGenerateInvoice: () => ({ mutateAsync: h.mutateAsync, isPending: false }),
    useSearchStudents: () => ({ data: h.searchMatches }),
    useStudentPayables: (_school: string, studentId: string | null) => ({
      isLoading: false,
      isError: false,
      data: studentId ? { openInvoices: [], previousBalanceRemaining: 0, billedFees: h.billedFees } : undefined,
    }),
    useStudentBillableFees: () => ({ isLoading: false, isError: false, data: h.billable }),
    useInvoicePreview: () => ({
      data: h.preview,
      isFetching: h.previewFetching,
      isPlaceholderData: false,
      isError: h.previewError,
      refetch: h.refetchPreview,
    }),
    useFeeStructures: () => ({
      isLoading: false,
      isError: false,
      data: [
        fee('Tuition', []),
        fee('Computer 8-10', ['8', '9', '10'], { feeType: 'lab', frequency: 'monthly' }),
        fee('Computer 4-7', ['4', '5', '6', '7'], { feeType: 'lab', frequency: 'monthly' }),
        fee('Admission', [], { feeType: 'admission', frequency: 'one_time' }),
        fee('Retired fee', [], { isActive: false }),
        fee('Last year', [], { academicYearId: 'ay-25', academicYear: '2025-2026' }),
      ],
    }),
    useAcademicYears: () => ({
      data: [
        { yearId: 'ay-26', name: '2026-2027', status: 'active', isCurrent: true, startDate: '2026-04-14' },
        { yearId: 'ay-25', name: '2025-2026', status: 'active', isCurrent: false, startDate: '2025-04-14' },
      ],
    }),
  }
})

vi.mock('../../StudentSearchInput', () => ({
  StudentSearchInput: ({ onChange }: { onChange: (s: unknown) => void }) => (
    <div>
      <button type="button" onClick={() => onChange({ studentId: 's-9', studentName: 'Nine Student', currentGradeLevel: '9' })}>
        pick grade 9
      </button>
      <button type="button" onClick={() => onChange({ studentId: 's-x', studentName: 'Unknown', currentGradeLevel: '' })}>
        pick no grade
      </button>
    </div>
  ),
}))

vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettingsReady: () => true,
  useFinanceSettings: () => ({
    currency: 'NPR',
    timezone: 'Asia/Kathmandu',
    dateFormat: 'YYYY-MM-DD',
    timeFormat: '12h',
    calendarSystem: 'gregorian',
    enableDualDateDisplay: false,
    numberFormat: 'south_asian',
    locale: 'ne-NP',
    weekStartsOn: 'sunday',
  }),
}))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
  Link: ({ children, to, params }: { children: React.ReactNode; to: string; params?: { invoiceId?: string } }) => (
    <a href={String(to).replace('$invoiceId', params?.invoiceId ?? '')}>{children}</a>
  ),
}))

// Keys come back as-is; a `name` option is appended so per-fee labels differ.
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o && typeof o.name === 'string' ? `${k}|${o.name}` : k),
    i18n: { language: 'en' },
  }),
  normalizePlatformLanguage: (l: string) => l,
}))

import { OneStudent } from '../OneStudent'

function renderPage(props: Partial<React.ComponentProps<typeof OneStudent>> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <OneStudent schoolId="school-1" onSwitchToBatch={vi.fn()} {...props} />
    </QueryClientProvider>,
  )
}

const feeBox = (name: string) => screen.getByRole('checkbox', { name: new RegExp(`^${name}`) })
const queryFeeBox = (name: string) => screen.queryByRole('checkbox', { name: new RegExp(`^${name}`) })
const tick = (name: string) => fireEvent.click(feeBox(name))
const choosePeriod = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'generateInvoices.settings.billingPeriod' }))
  fireEvent.click(await screen.findByRole('option', { name: 'generateInvoices.settings.termFirst' }))
}
const issueButton = () => screen.getByRole('button', { name: /^generateInvoices\.one\.(issuePeriod|issueShort)/ })

afterEach(() => {
  cleanup()
  h.mutateAsync.mockClear()
  h.navigate.mockClear()
  h.billedFees = []
  h.billable = null
  h.preview = null
  h.previewFetching = false
  h.previewError = false
  h.refetchPreview.mockClear()
  h.searchMatches = undefined
})

describe('One student — the fee list', () => {
  it('waits for a student before listing anything', () => {
    renderPage()
    expect(screen.getByText('generateInvoices.start.who')).toBeInTheDocument()
    expect(screen.getByText('generateInvoices.start.panelHint')).toBeInTheDocument()
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
  })

  it('lists this year’s fees for the student’s grade before a period is chosen', () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))

    expect(feeBox('Tuition')).not.toBeChecked()
    expect(feeBox('Computer 8-10')).toBeInTheDocument()
    expect(queryFeeBox('Computer 4-7')).toBeNull()
    expect(screen.getByText(/Computer 4-7/)).toBeInTheDocument()
    expect(screen.queryByText('Retired fee')).toBeNull()
    expect(screen.queryByText('Last year')).toBeNull()
    // A monthly fee's "already billed" waits for the period.
    expect(screen.getByText('generateInvoices.checklist.checkedWithPeriod')).toBeInTheDocument()
  })

  it('puts a ticked fee on the invoice, with its discount', () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    tick('Tuition')

    expect(feeBox('Tuition')).toBeChecked()
    expect(screen.getByText('generateInvoices.lines.addDiscount')).toBeInTheDocument()
    tick('Tuition')
    expect(feeBox('Tuition')).not.toBeChecked()
  })

  it('marks what is due for the period, never one-time fees, and ticks them all at once', async () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    await choosePeriod()

    expect(screen.getAllByText('generateInvoices.checklist.due')).toHaveLength(2)
    fireEvent.click(screen.getByText('generateInvoices.checklist.tickAllDue'))
    expect(feeBox('Tuition')).toBeChecked()
    expect(feeBox('Computer 8-10')).toBeChecked()
    expect(feeBox('Admission')).not.toBeChecked()
  })

  it('locks a one-time fee already billed this year, with its invoice', () => {
    h.billedFees = [{ feeStructureId: 'Admission', invoiceId: 'inv-7', invoiceNumber: 'INV-7', academicYear: '2026-2027', status: 'paid' }]
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))

    expect(feeBox('Admission')).toBeDisabled()
    expect(screen.getByText('generateInvoices.checklist.billedOn')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'INV-7' })).toHaveAttribute('href', '/invoices/inv-7')
  })

  it('takes applicability, billed fees and agreements from the server when it answers', () => {
    h.billable = {
      gradeLevel: '9',
      enrollmentType: 'returning',
      fees: [
        { feeStructureId: 'Tuition', applies: true, autoAppliedAtEnrollment: false, agreementCovered: { agreementId: 'ag-1' } },
        { feeStructureId: 'Computer 8-10', applies: false, notApplicableReason: 'enrollment_type', autoAppliedAtEnrollment: false },
        { feeStructureId: 'Admission', applies: true, autoAppliedAtEnrollment: true, billed: { invoiceId: 'i1', invoiceNumber: 'INV-1', status: 'issued' } },
      ],
    }
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))

    expect(queryFeeBox('Computer 8-10')).toBeNull()
    expect(feeBox('Admission')).toBeDisabled()
    expect(screen.getByText('generateInvoices.checklist.agreementCovered')).toBeInTheDocument()
    expect(screen.getByText('generateInvoices.picker.atEnrollment')).toBeInTheDocument()
  })

  it('treats a fee as billed when its own history says so, even if the server does not', () => {
    h.billable = {
      gradeLevel: '9',
      enrollmentType: 'returning',
      fees: [{ feeStructureId: 'Admission', applies: true, autoAppliedAtEnrollment: false }],
    }
    h.billedFees = [{ feeStructureId: 'Admission', invoiceId: 'inv-7', invoiceNumber: 'INV-7', academicYear: '2026-2027', status: 'issued' }]
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))

    expect(feeBox('Admission')).toBeDisabled()
  })

  it('says why every fee is listed when the student has no grade', () => {
    renderPage()
    fireEvent.click(screen.getByText('pick no grade'))
    expect(screen.getByText('generateInvoices.student.gradeUnknown')).toBeInTheDocument()
    expect(feeBox('Computer 4-7')).toBeInTheDocument()
  })
})

describe('One student — changing the student', () => {
  it('keeps the ticked fees and one-offs for the next student, and clears discounts with a notice', () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    tick('Tuition')
    fireEvent.click(screen.getByText('generateInvoices.lines.addDiscount'))
    fireEvent.change(screen.getByLabelText('generateInvoices.charges.discountFor|Tuition'), { target: { value: '100' } })

    fireEvent.click(screen.getByText('generateInvoices.student.change'))
    expect(screen.getByRole('button', { name: 'actions.cancel' })).toBeInTheDocument()
    fireEvent.click(screen.getByText('pick no grade'))

    expect(feeBox('Tuition')).toBeChecked()
    expect(screen.getByText('generateInvoices.checklist.discountsCleared|Unknown')).toBeInTheDocument()
    expect(screen.getByLabelText('generateInvoices.charges.discountFor|Tuition')).toHaveValue('')
  })

  it('goes back to the same student on Cancel', () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    fireEvent.click(screen.getByText('generateInvoices.student.change'))
    fireEvent.click(screen.getByRole('button', { name: 'actions.cancel' }))
    expect(screen.getByText('Nine Student')).toBeInTheDocument()
  })
})

describe('One student — generating', () => {
  it('says what is missing instead of generating without a billing period', () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    tick('Tuition')
    fireEvent.click(issueButton())

    expect(h.mutateAsync).not.toHaveBeenCalled()
    expect(screen.getByText('generateInvoices.settings.billingPeriodRequired')).toBeInTheDocument()
  })

  it('hints that a monthly fee is billed per period, and not for an annual-only choice', () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    tick('Tuition')
    expect(screen.queryByTestId('period-per-period-hint')).not.toBeInTheDocument()
    tick('Computer 8-10')
    expect(screen.getByTestId('period-per-period-hint')).toHaveTextContent('generateInvoices.period.perPeriodHint')
  })

  it('refuses a period typed as spaces only', async () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    tick('Computer 8-10')
    fireEvent.click(screen.getByRole('button', { name: 'generateInvoices.settings.billingPeriod' }))
    fireEvent.click(await screen.findByRole('option', { name: 'generateInvoices.settings.termOther' }))
    fireEvent.change(screen.getByLabelText('generateInvoices.settings.otherLabel'), { target: { value: '   ' } })
    fireEvent.click(issueButton())

    expect(h.mutateAsync).not.toHaveBeenCalled()
    expect(screen.getByText('generateInvoices.settings.billingPeriodRequired')).toBeInTheDocument()
  })

  it('issues in the same call and lands on the new invoice', async () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    tick('Computer 8-10')
    await choosePeriod()
    fireEvent.click(issueButton())

    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    const [{ data }] = h.mutateAsync.mock.calls[0] as unknown as [{ data: Record<string, unknown> }]
    expect(data).toMatchObject({
      studentId: 's-9',
      feeStructureIds: ['Computer 8-10'],
      academicYear: '2026-2027',
      billingPeriod: 'First Term',
      autoIssue: true,
      // So the server refuses the same fees the list locks.
      gradeLevel: '9',
    })
    expect(data).not.toHaveProperty('includeBalanceBroughtForward')
    await waitFor(() =>
      expect(h.navigate).toHaveBeenCalledWith({ to: '/invoices/$invoiceId', params: { invoiceId: 'inv-new' }, search: { generated: 'issued' } }),
    )
  })

  it('saves a draft without issuing it', async () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    tick('Tuition')
    await choosePeriod()
    fireEvent.click(screen.getByRole('button', { name: /^generateInvoices\.one\.draft/ }))

    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    const [{ data }] = h.mutateAsync.mock.calls[0] as unknown as [{ data: Record<string, unknown> }]
    expect(data).not.toHaveProperty('autoIssue')
  })

  it('sends a discount with its reason, and a one-off charge', async () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    tick('Tuition')
    fireEvent.click(screen.getByText('generateInvoices.lines.addDiscount'))
    fireEvent.change(screen.getByLabelText('generateInvoices.charges.discountFor|Tuition'), { target: { value: '100' } })
    fireEvent.change(screen.getByLabelText('generateInvoices.lines.discountReason|Tuition'), { target: { value: 'Sibling' } })
    fireEvent.click(screen.getByText('generateInvoices.charges.addOneOff'))
    fireEvent.change(screen.getByLabelText('generateInvoices.charges.oneOffName'), { target: { value: 'Picnic' } })
    fireEvent.change(screen.getByLabelText('generateInvoices.charges.oneOffAmount|Picnic'), { target: { value: '250' } })
    await choosePeriod()
    fireEvent.click(issueButton())

    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    const [{ data }] = h.mutateAsync.mock.calls[0] as unknown as [{ data: Record<string, unknown> }]
    expect(data.discounts).toEqual([{ feeStructureId: 'Tuition', amount: 100, reason: 'Sibling' }])
    expect(data.customLineItems).toEqual([{ name: 'Picnic', amount: 250, feeType: 'miscellaneous' }])
  })

  it('shows the server’s total and sibling discount, and blocks a charge the server refuses', async () => {
    h.preview = {
      lines: [
        { feeStructureId: 'Tuition', kind: 'fee', name: 'Tuition', amount: 500, discount: 50, discountSource: 'sibling_rule', taxAmount: 0, total: 450 },
        { feeStructureId: 'Computer 8-10', kind: 'fee', name: 'Computer 8-10', amount: 500, discount: 0, taxAmount: 0, total: 500 },
      ],
      subtotal: 1000,
      discountTotal: 50,
      taxTotal: 0,
      total: 950,
      blockers: [{ code: 'DUPLICATE_PERIOD', message: 'Already billed for First Term', feeStructureIds: ['Computer 8-10'], invoiceId: 'i5', invoiceNumber: 'INV-5' }],
    }
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    tick('Tuition')
    tick('Computer 8-10')
    await choosePeriod()

    expect(await screen.findByText('generateInvoices.lines.siblingDiscount')).toBeInTheDocument()
    expect(await screen.findByText('Already billed for First Term')).toBeInTheDocument()
    fireEvent.click(issueButton())
    expect(h.mutateAsync).not.toHaveBeenCalled()
    expect(screen.getByText('generateInvoices.one.resolveFlags')).toBeInTheDocument()
  })
})

describe('One student — the price is the server’s (Sprint 2 follow-up, FIN-2.20 scope)', () => {
  const proRated = (blockers: unknown[] = []) => ({
    lines: [{ feeStructureId: 'Tuition', kind: 'fee', name: 'Tuition', amount: 500, discount: 250, discountSource: 'manual', taxAmount: 0, total: 250 }],
    subtotal: 500,
    discountTotal: 250,
    taxTotal: 0,
    total: 250,
    blockers,
  })
  const panel = () => screen.getByRole('complementary', { name: 'generateInvoices.one.panelRegion' })

  it('shows the pro-rated price the server will bill, in words, not the catalog price', async () => {
    h.preview = proRated()
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    tick('Tuition')
    await choosePeriod()

    expect(await screen.findByText('Two Hundred Fifty Rupees Only')).toBeInTheDocument()
    expect(panel().textContent).not.toContain('Five Hundred Rupees Only')
  })

  it('a period before the student joined is refused on its line, and nothing can be generated', async () => {
    h.preview = proRated([
      { code: 'NOT_APPLICABLE', message: 'Billed for a period before the student joined', feeStructureIds: ['Tuition'] },
    ])
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    tick('Tuition')
    await choosePeriod()

    expect(await screen.findByText('Billed for a period before the student joined')).toBeInTheDocument()
    fireEvent.click(issueButton())
    expect(h.mutateAsync).not.toHaveBeenCalled()
    expect(screen.getByText('generateInvoices.one.resolveFlags')).toBeInTheDocument()
  })

  it('a refusal that names no line is said in the panel and blocks too', async () => {
    h.preview = proRated([{ code: 'NOT_APPLICABLE', message: 'This period cannot be priced for a joiner' }])
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    tick('Tuition')
    await choosePeriod()

    expect(await within(panel()).findByText('This period cannot be priced for a joiner')).toBeInTheDocument()
    fireEvent.click(issueButton())
    expect(h.mutateAsync).not.toHaveBeenCalled()
  })

  it('while the server prices the invoice, the total is dimmed and says so, with no amount in words', async () => {
    h.preview = proRated()
    h.previewFetching = true
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    tick('Tuition')
    await choosePeriod()

    expect(await within(panel()).findByText('generateInvoices.one.priceChecking')).toBeInTheDocument()
    expect(screen.queryByText(/Rupees Only/)).toBeNull()
  })

  it('without a server price the total is labelled an estimate, and a failed check can be retried', async () => {
    h.preview = undefined
    h.previewError = true
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    tick('Tuition')
    await choosePeriod()

    expect(await within(panel()).findByText(/generateInvoices\.one\.fallbackNote/)).toBeInTheDocument()
    fireEvent.click(within(panel()).getByText('generateInvoices.one.checkPriceAgain'))
    expect(h.refetchPreview).toHaveBeenCalled()
  })
})

describe('One student — Sprint 2 backend refusals (Sprint 2 follow-up)', () => {
  it("a generate refused as before the student joined says so in plain language", async () => {
    h.preview = {
      lines: [{ feeStructureId: 'Tuition', kind: 'fee', name: 'Tuition', amount: 500, discount: 0, taxAmount: 0, total: 500 }],
      subtotal: 500, discountTotal: 0, taxTotal: 0, total: 500, blockers: [],
    }
    h.mutateAsync.mockRejectedValueOnce(
      Object.assign(new Error('x'), { response: { status: 400, data: { code: 'BILLED_BEFORE_JOINING', message: 'raw' } } }),
    )
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    tick('Tuition')
    await choosePeriod()
    await waitFor(() => expect(issueButton().getAttribute('aria-disabled')).not.toBe('true'))
    fireEvent.click(issueButton())

    expect(await screen.findByText('financeErrors.billedBeforeJoining')).toBeInTheDocument()
  })

  it("the server's discount-over-the-fee blocker shows on its line and blocks", async () => {
    h.preview = {
      lines: [{ feeStructureId: 'Tuition', kind: 'fee', name: 'Tuition', amount: 500, discount: 0, taxAmount: 0, total: 500 }],
      subtotal: 500, discountTotal: 0, taxTotal: 0, total: 500,
      blockers: [{ code: 'DISCOUNT_EXCEEDS_LINE', message: 'Discount is more than the fee', feeStructureIds: ['Tuition'] }],
    }
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    tick('Tuition')
    await choosePeriod()

    expect(await screen.findByText('Discount is more than the fee')).toBeInTheDocument()
    fireEvent.click(issueButton())
    expect(h.mutateAsync).not.toHaveBeenCalled()
  })
})

describe('One student — agreement already priced the fee (FIN-AG.5 / FIN-AG.8)', () => {
  const tuition = { feeStructureId: 'Tuition', kind: 'fee', name: 'Tuition', amount: 500, discount: 0, taxAmount: 0, total: 500 }

  it('a FEE_PRICED_BY_AGREEMENT blocker shows on its line, with the agreement invoice, and blocks', async () => {
    h.preview = {
      lines: [tuition], subtotal: 500, discountTotal: 0, taxTotal: 0, total: 500,
      blockers: [{ code: 'FEE_PRICED_BY_AGREEMENT', message: 'Billed by agreement invoice INV-9', feeStructureIds: ['Tuition'], invoiceId: 'i9', invoiceNumber: 'INV-9' }],
    }
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    tick('Tuition')
    await choosePeriod()

    expect(await screen.findByText('Billed by agreement invoice INV-9')).toBeInTheDocument()
    fireEvent.click(issueButton())
    expect(h.mutateAsync).not.toHaveBeenCalled()
  })

  it('an ALREADY_PRICED_BY_AGREEMENT notice is an info line, not a blocker', async () => {
    h.preview = {
      lines: [tuition], subtotal: 500, discountTotal: 0, taxTotal: 0, total: 500, blockers: [],
      notices: [{ code: 'ALREADY_PRICED_BY_AGREEMENT', message: 'raw', feeStructureIds: ['Transport'] }],
    }
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    tick('Tuition')
    await choosePeriod()

    expect(await screen.findByText('agreement.alreadyPricedNotice')).toBeInTheDocument()
    await waitFor(() => expect(issueButton().getAttribute('aria-disabled')).not.toBe('true'))
  })

  it('a 409 FEE_PRICED_BY_AGREEMENT on generate links the agreement invoice', async () => {
    h.preview = { lines: [tuition], subtotal: 500, discountTotal: 0, taxTotal: 0, total: 500, blockers: [] }
    h.mutateAsync.mockRejectedValueOnce(
      Object.assign(new Error('x'), {
        response: { status: 409, data: { code: 'FEE_PRICED_BY_AGREEMENT', message: 'raw', invoiceId: 'i9', invoiceNumber: 'INV-9' } },
      }),
    )
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    tick('Tuition')
    await choosePeriod()
    await waitFor(() => expect(issueButton().getAttribute('aria-disabled')).not.toBe('true'))
    fireEvent.click(issueButton())

    const alert = await screen.findByText(/agreement\.feePricedByAgreementInvoice/)
    expect(within(alert).getByRole('link', { name: 'agreement.viewExistingInvoice' })).toHaveAttribute('href', '/invoices/i9')
  })
})

describe('One student — the Idempotency-Key', () => {
  const keys = () => (h.mutateAsync.mock.calls as unknown as Array<[{ idempotencyKey: string }]>).map(([arg]) => arg.idempotencyKey)
  const ready = async () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    tick('Computer 8-10')
    await choosePeriod()
  }
  beforeEach(() => {
    h.mutateAsync.mockReset()
    h.mutateAsync.mockImplementation(async () => ({ id: 'inv-new' }))
  })

  it('takes a new key after the server answered with an error', async () => {
    h.mutateAsync.mockImplementationOnce(async () => {
      throw Object.assign(new Error('bad'), { response: { status: 400, data: { code: 'VALIDATION_ERROR', message: 'Nope' } } })
    })
    await ready()
    fireEvent.click(issueButton())
    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    await screen.findAllByText('Nope')
    fireEvent.click(issueButton())
    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(2))
    expect(keys()[1]).not.toBe(keys()[0])
  })

  it('keeps the key, and says so, while the server is still running the first request', async () => {
    h.mutateAsync.mockImplementationOnce(async () => {
      throw Object.assign(new Error('busy'), { response: { status: 409, data: { code: 'IDEMPOTENCY_REQUEST_IN_FLIGHT' } } })
    })
    await ready()
    fireEvent.click(issueButton())
    expect((await screen.findAllByText('generateInvoices.batch.inFlight')).length).toBeGreaterThan(0)
    fireEvent.click(issueButton())
    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(2))
    expect(keys()[1]).toBe(keys()[0])
  })

  it('keeps the key after a lost answer (no response), so a retry cannot create a second invoice', async () => {
    h.mutateAsync.mockImplementationOnce(async () => {
      throw new Error('Network Error')
    })
    await ready()
    fireEvent.click(issueButton())
    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    fireEvent.click(issueButton())
    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(2))
    expect(keys()[1]).toBe(keys()[0])
  })

  it('the key is a UUID', async () => {
    await ready()
    fireEvent.click(issueButton())
    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    expect(keys()[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
  })

  it.each([504, 502])('keeps the key after a %i, which the create may have outlived', async (status) => {
    h.mutateAsync.mockImplementationOnce(async () => {
      throw Object.assign(new Error('gateway'), { response: { status, data: { message: 'Gateway Timeout' } } })
    })
    await ready()
    fireEvent.click(issueButton())
    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    fireEvent.click(issueButton())
    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(2))
    expect(keys()[1]).toBe(keys()[0])
  })

  it.each([400, 409, 500])('a definitive %i ends the key: the next press sends a new one', async (status) => {
    h.mutateAsync.mockImplementationOnce(async () => {
      throw Object.assign(new Error('no'), { response: { status, data: { message: 'Nope' } } })
    })
    await ready()
    fireEvent.click(issueButton())
    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    fireEvent.click(issueButton())
    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(2))
    expect(keys()[1]).not.toBe(keys()[0])
  })

  it('takes a new key when the invoice changes', async () => {
    h.mutateAsync.mockImplementationOnce(async () => {
      throw new Error('Network Error')
    })
    await ready()
    fireEvent.click(issueButton())
    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    tick('Tuition')
    fireEvent.click(issueButton())
    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(2))
    expect(keys()[1]).not.toBe(keys()[0])
  })
})

describe('One student — deep link', () => {
  it('opens on the linked student once, and does not reopen it after Change', async () => {
    h.searchMatches = [{ studentId: 's-9', fullName: 'Nine Student', currentGradeLevel: '9', firstName: 'Nine', lastName: 'Student', status: 'active' }]
    const onDeepLinkUsed = vi.fn()
    renderPage({ initialStudent: { studentId: 's-9', studentName: 'Nine Student' }, onDeepLinkUsed })

    expect(await screen.findByText('Nine Student')).toBeInTheDocument()
    expect(onDeepLinkUsed).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByText('generateInvoices.student.change'))
    fireEvent.click(screen.getByText('pick no grade'))
    expect(await screen.findByText('Unknown')).toBeInTheDocument()
    expect(onDeepLinkUsed).toHaveBeenCalledTimes(1)
  })
})
