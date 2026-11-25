/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { NoShowDialog, TransferSchoolDialog } from '../MoveStudentDialogs'

const HERE = '11111111-1111-1111-1111-111111111111'
const THERE = '22222222-2222-2222-2222-222222222222'
const STUDENT = { studentId: '33333333-3333-3333-3333-333333333333', name: 'Chandan Gurung', currentGradeLevel: '6' }

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { calendarSystem: 'gregorian' } }) }))
vi.mock('@edforge/date-utils', async () => ({ ...(await vi.importActual<object>('@edforge/date-utils')), useSchoolToday: () => '2026-11-18' }))
vi.mock('../../../../hooks/useSchool', () => ({ useCurrentAcademicYear: () => ({ data: { yearId: 'y83', name: '2083' } }) }))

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
  apiGet.mockResolvedValue({ items: [{ schoolId: HERE, name: 'Saraswati' }, { schoolId: THERE, name: 'Bal Batika' }] })
})

async function pickDestination() {
  await userEvent.click(await screen.findByRole('button', { name: /Moves to/ }))
  await userEvent.click(await screen.findByRole('option', { name: 'Bal Batika' }))
}

describe('TransferSchoolDialog', () => {
  it('moves the student to another school of the account after the confirm', async () => {
    apiPost.mockResolvedValue({})
    const onClose = vi.fn()
    wrap(<TransferSchoolDialog student={STUDENT} schoolId={HERE} onClose={onClose} />)
    await pickDestination()
    expect(screen.getByText('Enrolled at Bal Batika in Grade 6 for 2083.')).toBeInTheDocument()
    expect(screen.getByText('Their record and history at Saraswati stay.')).toBeInTheDocument()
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
    apiGet.mockResolvedValue({ items: [{ schoolId: HERE, name: 'Saraswati' }] })
    wrap(<TransferSchoolDialog student={STUDENT} schoolId={HERE} onClose={vi.fn()} />)
    expect(await screen.findByText('This account has only one school. For a school outside it, use Transfer out.')).toBeInTheDocument()
  })
})

describe('NoShowDialog', () => {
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
