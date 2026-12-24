/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { EnrollmentHistoryPanel } from '../EnrollmentHistoryPanel'

const HERE = '11111111-1111-1111-1111-111111111111'
const STUDENT = '33333333-3333-3333-3333-333333333333'

vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { calendarSystem: 'gregorian' } }) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => HERE }))
vi.mock('../../../../hooks/useSchool', () => ({ useAcademicYears: () => ({ data: [{ yearId: 'y82', name: '2082' }, { yearId: 'y83', name: '2083' }] }) }))

const apiGet = vi.fn()
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet: (...a: unknown[]) => apiGet(...a), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))

const ssa = (year: string, entry: string, exit?: { date: string; type: string }) => ({
  studentSchoolAssociationId: `SSA#${HERE}#${year}#${STUDENT}`,
  tenantId: 't',
  studentUniqueId: STUDENT,
  schoolId: HERE,
  schoolYearId: year,
  entryDate: entry,
  primarySchool: true,
  ...(exit && { exitWithdrawDate: exit.date, exitWithdrawTypeDescriptor: exit.type }),
})

const student = {
  studentId: STUDENT,
  enrollmentHistory: [
    { enrollmentId: 'e82', academicYearId: 'y82', gradeLevel: '5', schoolId: HERE, enrollmentDate: '2025-04-14', status: 'graduated' },
    { enrollmentId: 'e83', academicYearId: 'y83', gradeLevel: '6', schoolId: HERE, enrollmentDate: '2026-04-14', status: 'enrolled' },
  ],
} as unknown as StudentProfileResponseDto

const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><EnrollmentHistoryPanel student={student} /></QueryClientProvider>)

beforeEach(() => {
  apiGet.mockReset()
})

describe('EnrollmentHistoryPanel', () => {
  it('lists every enrollment newest first, with grade, year, school and why it ended', async () => {
    apiGet.mockImplementation((url: string) =>
      url === '/schools'
        ? Promise.resolve({ items: [{ schoolId: HERE, name: 'Alder Ridge' }] })
        : Promise.resolve({ items: [ssa('y82', '2025-04-14', { date: '2026-04-12', type: 'End of school year' }), ssa('y83', '2026-04-14')] }),
    )
    wrap()
    const list = await screen.findByRole('list', { name: 'Enrollment history' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('Grade 6 · 2083 · Alder Ridge')
    expect(rows[0]).toHaveTextContent('Still enrolled')
    expect(rows[1]).toHaveTextContent('Grade 5 · 2082 · Alder Ridge')
    expect(rows[1]).toHaveTextContent('Ended: End of the school year')
    expect(apiGet).toHaveBeenCalledWith(`/academics/students/${STUDENT}/student-school-associations`, { schoolId: HERE })
  })

  it('names a catalog exit type from its descriptor', async () => {
    apiGet.mockImplementation((url: string) =>
      url === '/schools' ? Promise.resolve({ items: [] }) : Promise.resolve({ items: [ssa('y83', '2026-04-14', { date: '2026-06-01', type: 'uri://ed-fi.org/ExitWithdrawTypeDescriptor#TransferredToOtherSchool' })] }),
    )
    wrap()
    expect(await screen.findByText('Ended: Moved to another school')).toBeInTheDocument()
  })

  it('shows a role message when the read is refused', async () => {
    apiGet.mockImplementation((url: string) =>
      url === '/schools' ? Promise.resolve({ items: [] }) : Promise.reject(Object.assign(new Error('Forbidden'), { response: { status: 403, data: { statusCode: 403, message: 'Forbidden' } } })),
    )
    wrap()
    expect(await screen.findByText("Your role can't see this student's enrollment history.")).toBeInTheDocument()
  })
})
