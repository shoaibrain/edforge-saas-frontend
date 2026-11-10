/**
 * A roster that fails to load must say so. Before, `studentsQuery.data ?? []`
 * rendered a failed read as a school with no students.
 */
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'

const { refetch } = vi.hoisted(() => ({ refetch: vi.fn() }))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}))

vi.mock('../Step1Recipients', () => ({
  Step1Recipients: () => <div data-testid="step-1" />,
}))

vi.mock('@edforge/finance-services', async () => {
  const actual = await vi.importActual<any>('@edforge/finance-services')
  const idle = { data: undefined, isLoading: false, isFetching: false }
  return {
    ...actual,
    useEnrolledStudents: () => ({ data: undefined, isLoading: false, isError: true, refetch }),
    useFeeStructures: () => ({ data: [], isLoading: false }),
    useAcademicYears: () => ({ data: [], isLoading: false }),
    useBulkPreview: () => idle,
    useBulkGenerateInvoices: () => ({ isPending: false, mutate: vi.fn() }),
    useAsyncBulkJob: () => idle,
  }
})

import { BulkGenerateWizard } from '../BulkGenerateWizard'

describe('BulkGenerateWizard roster failure', () => {
  it('shows an error with a retry, not an empty school', () => {
    render(<BulkGenerateWizard schoolId="sch-1" schoolCode="SCH" onCancel={() => {}} />)

    expect(screen.getByRole('alert')).toHaveTextContent('bulkGenerate.rosterLoadFailed')
    expect(screen.queryByTestId('step-1')).not.toBeInTheDocument()

    fireEvent.click(screen.getByText('actions.retry'))
    expect(refetch).toHaveBeenCalledTimes(1)
  })
})
