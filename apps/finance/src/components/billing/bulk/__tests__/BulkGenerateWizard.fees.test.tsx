/**
 * The wizard offers only the fee structures billable in the year being billed
 * (active, and belonging to that year), and a year change drops a selected fee
 * the new year does not offer. generate() checks neither, so a fee hidden from
 * the list but still selected would be billed.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'

const { generateMutate } = vi.hoisted(() => ({ generateMutate: vi.fn() }))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}))

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

vi.mock('../Step1Recipients', () => ({
  Step1Recipients: ({ selection, setSelection }: any) => (
    <button
      type="button"
      data-testid="select-student"
      onClick={() => setSelection({ ...selection, selectedIds: new Set(['s-1']) })}
    >
      Select
    </button>
  ),
}))

vi.mock('../Step2FeeStructures', () => ({
  Step2FeeStructures: ({ fees, setSelectedFees, selectedFees, academicYear, onAcademicYearChange }: any) => (
    <div data-testid="step-2">
      <div data-testid="offered">{fees.map((f: any) => f.id).join(',')}</div>
      <div data-testid="step-2-year">{academicYear}</div>
      {fees.map((f: any) => (
        <button
          key={f.id}
          type="button"
          data-testid={`pick-${f.id}`}
          onClick={() => setSelectedFees({ ...selectedFees, [f.id]: true })}
        >
          {f.id}
        </button>
      ))}
      <button type="button" data-testid="step-2-year-2027" onClick={() => onAcademicYearChange('2027-2028')}>
        2027
      </button>
    </div>
  ),
}))

vi.mock('../Step3InvoiceDetails', () => ({
  Step3InvoiceDetails: ({ details, setDetails, removedFeeCount }: any) => (
    <div data-testid="step-3">
      <div data-testid="removed">{removedFeeCount}</div>
      <button
        type="button"
        data-testid="step-3-year-2027"
        onClick={() => setDetails({ ...details, academicYear: '2027-2028' })}
      >
        2027
      </button>
    </div>
  ),
}))

vi.mock('../Step4Review', () => ({
  Step4Review: ({ fees }: any) => <div data-testid="step-4-fees">{fees.map((f: any) => f.id).join(',')}</div>,
}))

const fees = [
  { id: 'tuition-26', academicYearId: 'ay-26', academicYear: '2026-2027', isActive: true, gradeLevels: [] },
  { id: 'old-26', academicYearId: 'ay-26', academicYear: '2026-2027', isActive: false, gradeLevels: [] },
  { id: 'named-26', academicYearId: undefined, academicYear: '2026-2027', isActive: true, gradeLevels: [] },
  { id: 'tuition-27', academicYearId: 'ay-27', academicYear: '2027-2028', isActive: true, gradeLevels: [] },
]

vi.mock('@edforge/finance-services', async () => {
  const actual = await vi.importActual<any>('@edforge/finance-services')
  return {
    ...actual,
    useEnrolledStudents: () => ({
      data: [{ studentId: 's-1', fullName: 'A B', currentGradeLevel: '9', status: 'active' }],
      isLoading: false,
    }),
    useFeeStructures: () => ({ data: fees, isLoading: false }),
    useAcademicYears: () => ({
      data: [
        { yearId: 'ay-27', name: '2027-2028', isCurrent: false },
        { yearId: 'ay-26', name: '2026-2027', isCurrent: true },
      ],
      isLoading: false,
    }),
    useBulkPreview: () => ({
      data: { studentCount: 1, eligibleCount: 1, duplicateCount: 0, estimatedDurationSec: 1 },
      isLoading: false,
      isFetching: false,
    }),
    useBulkGenerateInvoices: () => ({ isPending: false, mutate: generateMutate }),
    useAsyncBulkJob: () => ({ data: undefined }),
  }
})

import { BulkGenerateWizard } from '../BulkGenerateWizard'

const next = () => fireEvent.click(screen.getByText('actions.next'))

beforeEach(() => generateMutate.mockReset())
afterEach(() => cleanup())

describe('BulkGenerateWizard fee offering', () => {
  it('offers only active structures of the current year, matched by year id or name', () => {
    render(<BulkGenerateWizard schoolId="sch-1" />)
    fireEvent.click(screen.getByTestId('select-student'))
    next()

    expect(screen.getByTestId('step-2-year')).toHaveTextContent('2026-2027')
    expect(screen.getByTestId('offered')).toHaveTextContent(/^tuition-26,named-26$/)
  })

  it('drops a selected fee when Step 3 moves to a year that does not offer it', () => {
    render(<BulkGenerateWizard schoolId="sch-1" />)
    fireEvent.click(screen.getByTestId('select-student'))
    next()
    fireEvent.click(screen.getByTestId('pick-tuition-26'))
    next()

    fireEvent.click(screen.getByTestId('step-3-year-2027'))

    expect(screen.getByTestId('removed')).toHaveTextContent('1')
    fireEvent.click(screen.getByText('actions.back'))
    expect(screen.getByTestId('offered')).toHaveTextContent(/^tuition-27$/)
  })

  it('never submits a structure that is not billable in the submitted year', () => {
    render(<BulkGenerateWizard schoolId="sch-1" />)
    fireEvent.click(screen.getByTestId('select-student'))
    next()
    fireEvent.click(screen.getByTestId('pick-tuition-26'))
    fireEvent.click(screen.getByTestId('step-2-year-2027'))
    fireEvent.click(screen.getByTestId('pick-tuition-27'))
    next()
    next()

    expect(screen.getByTestId('step-4-fees')).toHaveTextContent(/^tuition-27$/)
    fireEvent.click(screen.getByText('bulkGenerate.actions.generateInvoices'))

    const [{ data: dto }] = generateMutate.mock.calls[0]
    expect(dto.academicYear).toBe('2027-2028')
    expect(dto.feeStructureIds).toEqual(['tuition-27'])
  })
})
