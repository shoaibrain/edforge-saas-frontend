/**
 * Generate invoices — One student. The invoice is built from what's due and
 * the fee list; the server's billable-fees and dry run decide what applies,
 * what is billed already, and the total. Without those routes the page
 * falls back to its own rules.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'

const h = vi.hoisted(() => ({
  mutateAsync: vi.fn(async () => ({ id: 'inv-new' })),
  navigate: vi.fn(),
  billedFees: [] as Array<Record<string, unknown>>,
  billable: null as unknown,
  preview: null as unknown,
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
    useInvoicePreview: () => ({ data: h.preview, isFetching: false, isPlaceholderData: false }),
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

const picker = () => screen.getByRole('combobox', { name: 'generateInvoices.picker.label' })
const openPicker = () => fireEvent.focus(picker())
const pickFee = (name: string) => {
  openPicker()
  fireEvent.click(screen.getByRole('option', { name: new RegExp(`^${name}`) }))
}
const onInvoice = (name: string) => screen.queryByRole('button', { name: `generateInvoices.lines.remove|${name}` })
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
  h.searchMatches = undefined
})

describe('One student — choosing the charges', () => {
  it('waits for a student before offering anything', () => {
    renderPage()
    expect(screen.getByText('generateInvoices.start.who')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'generateInvoices.picker.label' })).toBeNull()
  })

  it('opens the fee list on focus with this year’s fees for the student’s grade', () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    openPicker()

    expect(screen.getByRole('option', { name: /^Tuition/ })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /^Computer 8-10/ })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /^Computer 4-7/ })).toBeNull()
    expect(screen.getByText(/Computer 4-7/)).toBeInTheDocument()
    expect(screen.queryByText('Retired fee')).toBeNull()
    expect(screen.queryByText('Last year')).toBeNull()
  })

  it('puts a picked fee on the invoice and marks it in the list', () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    pickFee('Tuition')

    expect(onInvoice('Tuition')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /^Tuition/ })).toHaveAttribute('aria-disabled', 'true')
  })

  it('suggests what is due for the period, never one-time fees', async () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    await choosePeriod()

    expect(screen.getByRole('button', { name: 'generateInvoices.suggest.add|Tuition' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'generateInvoices.suggest.add|Computer 8-10' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'generateInvoices.suggest.add|Admission' })).toBeNull()

    fireEvent.click(screen.getByText('generateInvoices.suggest.addAll'))
    expect(onInvoice('Tuition')).toBeInTheDocument()
    expect(onInvoice('Computer 8-10')).toBeInTheDocument()
  })

  it('greys out a one-time fee already billed this year, with its invoice', () => {
    h.billedFees = [{ feeStructureId: 'Admission', invoiceId: 'inv-7', invoiceNumber: 'INV-7', academicYear: '2026-2027', status: 'paid' }]
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    openPicker()

    expect(screen.getByRole('option', { name: /^Admission/ })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByText('generateInvoices.picker.billedOn')).toBeInTheDocument()
  })

  it('takes applicability and billed fees from the server when it answers', () => {
    h.billable = {
      gradeLevel: '9',
      enrollmentType: 'returning',
      fees: [
        { feeStructureId: 'Tuition', applies: true, autoAppliedAtEnrollment: false },
        { feeStructureId: 'Computer 8-10', applies: false, notApplicableReason: 'enrollment_type', autoAppliedAtEnrollment: false },
        { feeStructureId: 'Admission', applies: true, autoAppliedAtEnrollment: true, billed: { invoiceId: 'i1', invoiceNumber: 'INV-1', status: 'issued' } },
      ],
    }
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    openPicker()

    expect(screen.queryByRole('option', { name: /^Computer 8-10/ })).toBeNull()
    expect(screen.getByRole('option', { name: /^Admission/ })).toHaveAttribute('aria-disabled', 'true')
  })

  it('says why every fee is offered when the student has no grade', () => {
    renderPage()
    fireEvent.click(screen.getByText('pick no grade'))
    openPicker()
    expect(screen.getByText('generateInvoices.student.gradeUnknown')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /^Computer 4-7/ })).toBeInTheDocument()
  })
})

describe('One student — generating', () => {
  it('says what is missing instead of generating without a billing period', () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    pickFee('Tuition')
    fireEvent.click(issueButton())

    expect(h.mutateAsync).not.toHaveBeenCalled()
    expect(screen.getByText('generateInvoices.settings.billingPeriodRequired')).toBeInTheDocument()
  })

  it('issues in the same call and lands on the new invoice', async () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    pickFee('Computer 8-10')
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
      // So the server refuses the same fees the picker greys out.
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
    pickFee('Tuition')
    await choosePeriod()
    fireEvent.click(screen.getByRole('button', { name: /^generateInvoices\.one\.draft/ }))

    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    const [{ data }] = h.mutateAsync.mock.calls[0] as unknown as [{ data: Record<string, unknown> }]
    expect(data).not.toHaveProperty('autoIssue')
  })

  it('sends a discount with its reason, and a one-off charge', async () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    pickFee('Tuition')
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
    pickFee('Tuition')
    pickFee('Computer 8-10')
    await choosePeriod()

    expect(await screen.findByText('generateInvoices.lines.siblingDiscount')).toBeInTheDocument()
    expect(await screen.findByText('Already billed for First Term')).toBeInTheDocument()
    fireEvent.click(issueButton())
    expect(h.mutateAsync).not.toHaveBeenCalled()
    expect(screen.getByText('generateInvoices.one.resolveFlags')).toBeInTheDocument()
  })
})

describe('One student — deep link', () => {
  it('opens on the linked student once, and stays on the search after Change', async () => {
    h.searchMatches = [{ studentId: 's-9', fullName: 'Nine Student', currentGradeLevel: '9', firstName: 'Nine', lastName: 'Student', status: 'active' }]
    const onDeepLinkUsed = vi.fn()
    renderPage({ initialStudent: { studentId: 's-9', studentName: 'Nine Student' }, onDeepLinkUsed })

    expect(await screen.findByText('Nine Student')).toBeInTheDocument()
    expect(onDeepLinkUsed).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByText('generateInvoices.student.change'))
    expect(await screen.findByText('generateInvoices.start.who')).toBeInTheDocument()
  })
})
