/**
 * Generate invoices — One student offers the fees that apply to the chosen
 * student: active structures of the chosen year, with other grades' fees
 * set aside. The server bills whatever fee structure ids it is sent, so this
 * list is the only check, and a fee picked for one student or year must not
 * survive a switch to another.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'

const h = vi.hoisted(() => ({
  mutateAsync: vi.fn(async () => ({ id: 'inv-new' })),
  navigate: vi.fn(),
  billedFees: [] as Array<{ feeStructureId: string; invoiceId: string; invoiceNumber: string; academicYear: string }>,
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
  ...over,
})

vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useGenerateInvoice: () => ({ mutateAsync: h.mutateAsync, isPending: false }),
    useSearchStudents: () => ({ data: undefined }),
    useStudentPayables: (_school: string, studentId: string | null) => ({
      data: studentId
        ? { openInvoices: [], previousBalanceRemaining: 0, billedFees: h.billedFees }
        : undefined,
    }),
    useFeeStructures: () => ({
      isLoading: false,
      data: [
        fee('Tuition', []),
        fee('Computer 8-10', ['8', '9', '10']),
        fee('Computer 4-7', ['4', '5', '6', '7']),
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
  StudentSearchInput: ({ onChange }: any) => (
    <div>
      <button type="button" onClick={() => onChange({ studentId: 's-9', studentName: 'Nine', currentGradeLevel: '9' })}>
        pick grade 9
      </button>
      <button type="button" onClick={() => onChange({ studentId: 's-5', studentName: 'Five', currentGradeLevel: '5' })}>
        pick grade 5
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
  Link: ({ children, to, params }: any) => (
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

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <OneStudent schoolId="school-1" onSwitchToBatch={vi.fn()} />
    </QueryClientProvider>,
  )
}

const feeBox = (name: string) =>
  screen.getByRole('checkbox', { name: `generateInvoices.charges.includeFee|${name}` }) as HTMLInputElement

const pickFirstTerm = () => fireEvent.click(screen.getByRole('radio', { name: 'generateInvoices.settings.termFirst' }))

afterEach(() => {
  cleanup()
  h.mutateAsync.mockClear()
  h.navigate.mockClear()
  h.billedFees = []
})

describe('One student — the fee list', () => {
  it('waits for a student before offering any fee', () => {
    renderPage()
    expect(screen.getByText('generateInvoices.start.who')).toBeInTheDocument()
    expect(screen.queryAllByRole('checkbox')).toEqual([])
  })

  it('offers this year’s active fees, and sets other grades’ fees aside', () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))

    expect(feeBox('Tuition').disabled).toBe(false)
    expect(feeBox('Computer 8-10').disabled).toBe(false)
    expect(screen.queryByRole('checkbox', { name: 'generateInvoices.charges.includeFee|Computer 4-7' })).toBeNull()
    expect(screen.queryByText('Retired fee')).toBeNull()
    expect(screen.queryByText('Last year')).toBeNull()

    fireEvent.click(screen.getByText('generateInvoices.charges.notForGrade'))
    expect(feeBox('Computer 4-7').disabled).toBe(true)
    expect(screen.getByText('generateInvoices.charges.gradesList')).toBeInTheDocument()
  })

  it('forgets the fees chosen for the previous student', () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    fireEvent.click(feeBox('Computer 8-10'))
    expect(feeBox('Computer 8-10').checked).toBe(true)

    fireEvent.click(screen.getByText('generateInvoices.student.change'))
    fireEvent.click(screen.getByText('pick grade 5'))
    fireEvent.click(screen.getByText('generateInvoices.charges.notForGrade'))

    expect(feeBox('Computer 8-10').checked).toBe(false)
    expect(feeBox('Computer 8-10').disabled).toBe(true)
  })

  it('drops a selected fee that the newly chosen year does not offer', async () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    fireEvent.click(feeBox('Tuition'))

    fireEvent.click(screen.getByText('2026-2027 (generateInvoices.settings.current)'))
    fireEvent.click(await screen.findByText('2025-2026'))

    await waitFor(() => expect(screen.queryByText('Tuition')).toBeNull())
    expect(feeBox('Last year').checked).toBe(false)
  })

  it('applies no grade restriction, and says so, when the student has no grade on record', () => {
    renderPage()
    fireEvent.click(screen.getByText('pick no grade'))

    expect(screen.getByText('generateInvoices.student.gradeUnknown')).toBeInTheDocument()
    expect(feeBox('Computer 4-7').disabled).toBe(false)
  })

  it('marks a one-time fee already billed this year, with the invoice that billed it', () => {
    h.billedFees = [{ feeStructureId: 'Admission', invoiceId: 'inv-7', invoiceNumber: 'INV-7', academicYear: '2026-2027' }]
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))

    expect(feeBox('Admission').disabled).toBe(true)
    expect(screen.getByText('generateInvoices.charges.alreadyBilled')).toBeInTheDocument()
    expect(screen.getByText('generateInvoices.charges.alreadyBilledOn').closest('a')).toHaveAttribute('href', '/invoices/inv-7')
  })
})

describe('One student — generating', () => {
  it('refuses to generate without a billing period', () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    fireEvent.click(feeBox('Tuition'))
    fireEvent.click(screen.getByText('generateInvoices.one.issue'))

    expect(h.mutateAsync).not.toHaveBeenCalled()
    expect(screen.getByText('generateInvoices.settings.billingPeriodRequired')).toBeInTheDocument()
  })

  it('issues in the same call and lands on the new invoice', async () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    fireEvent.click(feeBox('Computer 8-10'))
    pickFirstTerm()
    fireEvent.click(screen.getByText('generateInvoices.one.issue'))

    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    const [{ data }] = h.mutateAsync.mock.calls[0] as unknown as [{ data: Record<string, unknown> }]
    expect(data).toMatchObject({
      studentId: 's-9',
      feeStructureIds: ['Computer 8-10'],
      academicYear: '2026-2027',
      billingPeriod: 'First Term',
      autoIssue: true,
    })
    // It would override the stored grade snapshot.
    expect(data).not.toHaveProperty('gradeLevel')
    // The balance brought forward is on by default server-side.
    expect(data).not.toHaveProperty('includeBalanceBroughtForward')
    await waitFor(() =>
      expect(h.navigate).toHaveBeenCalledWith({
        to: '/invoices/$invoiceId',
        params: { invoiceId: 'inv-new' },
        search: { generated: 'issued' },
      }),
    )
  })

  it('saves a draft without issuing it', async () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    fireEvent.click(feeBox('Tuition'))
    pickFirstTerm()
    fireEvent.click(screen.getByText('generateInvoices.one.draft'))

    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    const [{ data }] = h.mutateAsync.mock.calls[0] as unknown as [{ data: Record<string, unknown> }]
    expect(data).not.toHaveProperty('autoIssue')
    await waitFor(() =>
      expect(h.navigate).toHaveBeenCalledWith(expect.objectContaining({ search: { generated: 'draft' } })),
    )
  })

  it('sends a discount and a one-off charge', async () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    fireEvent.click(feeBox('Tuition'))
    fireEvent.change(screen.getByLabelText('generateInvoices.charges.discountFor|Tuition'), { target: { value: '100' } })
    fireEvent.click(screen.getByText('generateInvoices.charges.addOneOff'))
    fireEvent.change(screen.getByLabelText('generateInvoices.charges.oneOffName'), { target: { value: 'Picnic' } })
    fireEvent.change(screen.getByLabelText('generateInvoices.charges.oneOffAmount|Picnic'), { target: { value: '250' } })
    pickFirstTerm()
    fireEvent.click(screen.getByText('generateInvoices.one.issue'))

    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    const [{ data }] = h.mutateAsync.mock.calls[0] as unknown as [{ data: Record<string, unknown> }]
    expect(data.discounts).toEqual([{ feeStructureId: 'Tuition', amount: 100 }])
    expect(data.customLineItems).toEqual([{ name: 'Picnic', amount: 250, feeType: 'miscellaneous' }])
  })

  it('sends includeBalanceBroughtForward: false when the option is turned off', async () => {
    renderPage()
    fireEvent.click(screen.getByText('pick grade 9'))
    fireEvent.click(feeBox('Tuition'))
    fireEvent.click(screen.getByRole('switch', { name: 'generateInvoices.settings.broughtForward' }))
    pickFirstTerm()
    fireEvent.click(screen.getByText('generateInvoices.one.issue'))

    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    const [{ data }] = h.mutateAsync.mock.calls[0] as unknown as [{ data: Record<string, unknown> }]
    expect(data.includeBalanceBroughtForward).toBe(false)
  })
})
