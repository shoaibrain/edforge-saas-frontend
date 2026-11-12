/**
 * Generate Invoice offers the fees that apply to the chosen student: active
 * structures of the chosen year, with other grades' fees disabled and labelled.
 * The server bills whatever fee structure ids it is sent, so this list is the
 * only check — and a fee picked for one student or year must not survive a
 * switch to another.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'

const { mutateAsync } = vi.hoisted(() => ({ mutateAsync: vi.fn(async () => ({})) }))

const fee = (id: string, gradeLevels: string[], over: Record<string, unknown> = {}) => ({
  id,
  name: id,
  amount: 500,
  taxRate: 0,
  gradeLevels,
  isActive: true,
  academicYearId: 'ay-26',
  academicYear: '2026-2027',
  ...over,
})

vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useInvoicesInfinite: () => ({
      items: [],
      isLoading: false,
      hasMore: false,
      loadMore: vi.fn(),
      isFetchingNextPage: false,
      totalLoaded: 0,
      error: null,
      refetch: vi.fn(),
    }),
    useDashboardSummary: () => ({ data: undefined, isLoading: false }),
    useIssueInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useCancelInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useBulkIssueInvoices: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useDownloadInvoicePdf: () => ({ mutate: vi.fn(), isPending: false }),
    useGenerateInvoice: () => ({ mutateAsync, isPending: false }),
    useFeeStructures: () => ({
      data: [
        fee('Tuition', []),
        fee('Computer 8-10', ['8', '9', '10']),
        fee('Computer 4-7', ['4', '5', '6', '7']),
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

vi.mock('../../../../components/billing/StudentSearchInput', () => ({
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

vi.mock('../../../../stores/app.store', () => ({
  useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }),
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
  useFinanceSettingsReady: () => true,
}))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
  normalizePlatformLanguage: (l: string) => l,
}))

import InvoicesPage from '../index'

function openModal() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <InvoicesPage />
    </QueryClientProvider>,
  )
  fireEvent.click(screen.getAllByText('invoices.generateInvoice')[0])
  return within(screen.getByRole('dialog'))
}

const box = (dialog: ReturnType<typeof within>, name: string) =>
  dialog.getByText(name).closest('label')!.querySelector('input') as HTMLInputElement

afterEach(() => {
  cleanup()
  mutateAsync.mockClear()
})

describe('Generate Invoice fee list', () => {
  it('waits for a student before offering any fee', () => {
    const dialog = openModal()

    expect(dialog.getByText('invoices.chooseStudentForFees')).toBeInTheDocument()
    // The only checkbox before a student is chosen is the invoice option.
    expect(dialog.queryAllByRole('checkbox')).toEqual([
      dialog.getByLabelText(/invoices\.includeBalanceBroughtForward/),
    ])
  })

  it('offers this year’s active fees, with other grades’ fees disabled and labelled', () => {
    const dialog = openModal()
    fireEvent.click(dialog.getByText('pick grade 9'))

    expect(box(dialog, 'Tuition').disabled).toBe(false)
    expect(box(dialog, 'Computer 8-10').disabled).toBe(false)
    expect(box(dialog, 'Computer 4-7').disabled).toBe(true)
    expect(dialog.getByText('bulkGenerate.common.gradesList')).toBeInTheDocument()
    expect(dialog.queryByText('Retired fee')).toBeNull()
    expect(dialog.queryByText('Last year')).toBeNull()
  })

  it('drops a selected fee that no longer applies when the student changes', () => {
    const dialog = openModal()
    fireEvent.click(dialog.getByText('pick grade 9'))
    fireEvent.click(box(dialog, 'Computer 8-10'))
    expect(box(dialog, 'Computer 8-10').checked).toBe(true)

    fireEvent.click(dialog.getByText('pick grade 5'))

    expect(box(dialog, 'Computer 8-10').checked).toBe(false)
    expect(box(dialog, 'Computer 8-10').disabled).toBe(true)
  })

  it('drops a selected fee that the newly chosen year does not offer', async () => {
    const dialog = openModal()
    fireEvent.click(dialog.getByText('pick grade 9'))
    fireEvent.click(box(dialog, 'Tuition'))

    fireEvent.click(dialog.getByText('2026-2027 (feeStructure.academicYearStatus.current)'))
    fireEvent.click(await screen.findByText('2025-2026'))

    await waitFor(() => expect(dialog.queryByText('Tuition')).toBeNull())
    expect(box(dialog, 'Last year').checked).toBe(false)
  })

  it('applies no grade restriction, and says so, when the student has no grade on record', () => {
    const dialog = openModal()
    fireEvent.click(dialog.getByText('pick no grade'))

    expect(dialog.getByText('invoices.feeGradeUnknown')).toBeInTheDocument()
    expect(box(dialog, 'Computer 4-7').disabled).toBe(false)
  })

  it('sends no gradeLevel: it would override the stored grade snapshot', async () => {
    const dialog = openModal()
    fireEvent.click(dialog.getByText('pick grade 9'))
    fireEvent.click(box(dialog, 'Computer 8-10'))
    const dueDate = dialog.getByText('invoices.dueDateRequired').parentElement!.querySelector('input')!
    fireEvent.change(dueDate, { target: { value: '2026-12-15' } })
    fireEvent.click(dialog.getAllByText('invoices.generateInvoice').at(-1)!)

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    const [{ data }] = mutateAsync.mock.calls[0] as unknown as [{ data: Record<string, unknown> }]
    expect(data).toMatchObject({ studentId: 's-9', feeStructureIds: ['Computer 8-10'], academicYear: '2026-2027' })
    expect(data).not.toHaveProperty('gradeLevel')
    // The balance brought forward is on by default server-side.
    expect(data).not.toHaveProperty('includeBalanceBroughtForward')
  })

  it('sends includeBalanceBroughtForward: false when the option is turned off', async () => {
    const dialog = openModal()
    fireEvent.click(dialog.getByText('pick grade 9'))
    fireEvent.click(box(dialog, 'Computer 8-10'))
    fireEvent.click(dialog.getByLabelText(/invoices\.includeBalanceBroughtForward/))
    const dueDate = dialog.getByText('invoices.dueDateRequired').parentElement!.querySelector('input')!
    fireEvent.change(dueDate, { target: { value: '2026-12-15' } })
    fireEvent.click(dialog.getAllByText('invoices.generateInvoice').at(-1)!)

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    const [{ data }] = mutateAsync.mock.calls[0] as unknown as [{ data: Record<string, unknown> }]
    expect(data.includeBalanceBroughtForward).toBe(false)
  })
})
