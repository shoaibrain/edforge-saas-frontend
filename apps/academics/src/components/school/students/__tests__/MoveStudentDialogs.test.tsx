/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { NoShowDialog, TransferSchoolDialog } from '../MoveStudentDialogs'

const HERE = '11111111-1111-1111-1111-111111111111'
const THERE = '22222222-2222-2222-2222-222222222222'
const STUDENT = { studentId: '33333333-3333-3333-3333-333333333333', name: 'Chandan Gurung', currentGradeLevel: '6' }

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { calendarSystem: 'gregorian' } }) }))
vi.mock('@edforge/date-utils', async () => ({ ...(await vi.importActual<object>('@edforge/date-utils')), useSchoolToday: () => '2026-11-18' }))
vi.mock('../../../../hooks/useSchool', () => ({ useCurrentAcademicYear: () => ({ data: { yearId: 'y83', name: '2083', startDate: '2026-04-14', endDate: '2027-04-13' } }) }))

const apiGet = vi.fn()
const apiPost = vi.fn()
vi.mock('../../../../lib/api', () => ({
  api: {},
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiPost: (...a: unknown[]) => apiPost(...a),
  apiPatch: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}))

const envelope = (status: number, message: string, code?: string) =>
  Object.assign(new Error(message), { response: { status, data: { statusCode: status, errorCode: 'ERR', ...(code && { code }), message } } })

const wrap = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>)

beforeEach(() => {
  apiGet.mockReset()
  apiPost.mockReset()
  apiGet.mockResolvedValue({ items: [{ schoolId: HERE, name: 'Alder Ridge' }, { schoolId: THERE, name: 'Bal Batika' }] })
})

async function pickDestination() {
  const select = await screen.findByRole('combobox', { name: /Moves to/ })
  await userEvent.selectOptions(select, await within(select).findByRole('option', { name: 'Bal Batika' }))
}

describe('TransferSchoolDialog', () => {
  it('moves the student to another school of the account after the confirm', async () => {
    apiPost.mockResolvedValue({})
    const onClose = vi.fn()
    wrap(<TransferSchoolDialog student={STUDENT} schoolId={HERE} onClose={onClose} />)
    await pickDestination()
    expect(screen.getByText('Enrolled at Bal Batika in Grade 6 for 2083.')).toBeInTheDocument()
    expect(screen.getByText('Their record and history at Alder Ridge stay.')).toBeInTheDocument()
    await userEvent.type(screen.getByRole('textbox', { name: /Reason/ }), 'Family moved')
    const submit = screen.getByRole('button', { name: 'Move student' })
    expect(submit).toBeDisabled()
    await userEvent.click(screen.getByRole('checkbox', { name: "I understand this can't be undone." }))
    await userEvent.click(submit)
    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(`/academics/schools/${HERE}/years/y83/students/${STUDENT.studentId}/transfer`, {
        newSchoolId: THERE, effectiveDate: '2026-11-18', transferReason: 'Family moved',
      }),
    )
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('explains a destination that already has the student', async () => {
    apiPost.mockRejectedValue(envelope(409, 'exists', 'TRANSFER_DESTINATION_EXISTS'))
    wrap(<TransferSchoolDialog student={STUDENT} schoolId={HERE} onClose={vi.fn()} />)
    await pickDestination()
    await userEvent.click(screen.getByRole('checkbox', { name: "I understand this can't be undone." }))
    await userEvent.click(screen.getByRole('button', { name: 'Move student' }))
    expect(await screen.findByText('They already have an enrollment at that school this year.')).toBeInTheDocument()
  })

  it('points to Transfer out when the account has one school', async () => {
    apiGet.mockResolvedValue({ items: [{ schoolId: HERE, name: 'Alder Ridge' }] })
    wrap(<TransferSchoolDialog student={STUDENT} schoolId={HERE} onClose={vi.fn()} />)
    expect(await screen.findByText('This account has only one school. For a school outside it, use Transfer out.')).toBeInTheDocument()
  })
})

const summary = (present: number, late = 0, halfDay = 0) => ({
  studentId: STUDENT.studentId, studentName: STUDENT.name, totalDays: present + late + halfDay, present, absent: 0, late, excused: 0, halfDay, attendanceRate: 100,
  dateRange: { start: '2026-04-14', end: '2027-04-13' },
})
const SUMMARY_URL = `/academics/attendance/student/${STUDENT.studentId}/summary`

describe('NoShowDialog', () => {
  it("says the no-show can't be undone and that the record stays", async () => {
    apiGet.mockResolvedValue(summary(0))
    wrap(<NoShowDialog student={STUDENT} schoolId={HERE} onClose={vi.fn()} />)
    expect(screen.getByText("The no-show can't be undone. The student's record stays and can be re-enrolled.")).toBeInTheDocument()
    expect(screen.queryByText("This can't be undone.")).not.toBeInTheDocument()
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith(SUMMARY_URL, { schoolId: HERE, academicYearId: 'y83', startDate: '2026-04-14', endDate: '2027-04-13' }))
    expect(screen.queryByText(/marked present/)).not.toBeInTheDocument()
  })

  it('warns when the student has days marked present this year', async () => {
    apiGet.mockResolvedValue(summary(3, 1, 1))
    wrap(<NoShowDialog student={STUDENT} schoolId={HERE} onClose={vi.fn()} />)
    expect(await screen.findByText('5 days are marked present in 2083. A no-show is for a student who never came.')).toBeInTheDocument()
  })

  it('still allows the no-show when attendance cannot be read for the role', async () => {
    apiGet.mockRejectedValue(envelope(403, 'Forbidden'))
    apiPost.mockResolvedValue({})
    wrap(<NoShowDialog student={STUDENT} schoolId={HERE} onClose={vi.fn()} />)
    await waitFor(() => expect(apiGet).toHaveBeenCalled())
    await userEvent.type(screen.getByRole('textbox', { name: /Reason/ }), 'Never came')
    await userEvent.click(screen.getByRole('checkbox', { name: "I understand this can't be undone." }))
    await userEvent.click(screen.getByRole('button', { name: 'Mark no-show' }))
    await waitFor(() => expect(apiPost).toHaveBeenCalled())
    expect(screen.queryByText(/marked present/)).not.toBeInTheDocument()
  })

  it('needs a reason and the confirm, then sends the reason as the note', async () => {
    apiPost.mockResolvedValue({})
    wrap(<NoShowDialog student={STUDENT} schoolId={HERE} onClose={vi.fn()} />)
    expect(screen.getByText('Withdrawn from 2083 as a no-show, dated today.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: "I understand this can't be undone." }))
    const submit = screen.getByRole('button', { name: 'Mark no-show' })
    expect(submit).toBeDisabled()
    await userEvent.type(screen.getByRole('textbox', { name: /Reason/ }), 'Never came after admission')
    await userEvent.click(submit)
    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(`/academics/schools/${HERE}/years/y83/students/${STUDENT.studentId}/no-show`, { notes: 'Never came after admission' }),
    )
  })

  it('shows a refused no-show in place', async () => {
    apiPost.mockRejectedValue(envelope(400, 'Invalid enrollment status transition: withdrawn → withdrawn'))
    wrap(<NoShowDialog student={STUDENT} schoolId={HERE} onClose={vi.fn()} />)
    await userEvent.type(screen.getByRole('textbox', { name: /Reason/ }), 'Never came')
    await userEvent.click(screen.getByRole('checkbox', { name: "I understand this can't be undone." }))
    await userEvent.click(screen.getByRole('button', { name: 'Mark no-show' }))
    expect(await screen.findByText("Their enrollment has already ended, so this can't be done.")).toBeInTheDocument()
  })
})
