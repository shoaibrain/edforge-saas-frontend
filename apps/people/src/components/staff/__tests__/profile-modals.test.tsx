/**
 * Legacy profile-tab modals (Work → Assign to School, Leave → request,
 * Records → training), mocked at the apiGet/apiPost boundary:
 *
 * - blank optional fields don't fail validation and are left out of the
 *   request body (live bug: "Invalid uuid" for an empty Department,
 *   "Date must be in YYYY-MM-DD format" for an empty End Date);
 * - a missing required pick reads as plain copy, not raw Zod text;
 * - an end date before the start date is caught in the form.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { act, render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'

vi.mock('../../../lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() } }))

import { apiGet, apiPost } from '../../../lib/api'
import { AssignToSchoolModal } from '../AssignToSchoolModal'
import { CreateLeaveModal } from '../CreateLeaveModal'
import { TrainingModal } from '../TrainingModal'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>
const SCHOOL_ID = '7d4a1f9e-2b3c-4d5e-8f60-112233445566'

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

type User = ReturnType<typeof userEvent.setup>

// Each modal moves focus to its first field on a 100 ms timer after opening.
// Typing before it fires can be split across two fields on a slow runner, so
// let it fire first.
async function openDialog() {
  const dialog = await screen.findByRole('dialog')
  await act(() => new Promise((resolve) => setTimeout(resolve, 120)))
  return dialog
}

async function pick(user: User, scope: HTMLElement, label: RegExp, option: string) {
  await user.click(within(scope).getByRole('button', { name: label }))
  await user.click(await screen.findByRole('option', { name: option }))
}

async function setDate(user: User, scope: HTMLElement, label: RegExp, value: string) {
  const input = within(scope).getByLabelText(label)
  await user.clear(input)
  if (value) await user.type(input, value)
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  mock(apiGet).mockImplementation(async (url: string) => {
    if (url === '/schools') return { items: [{ schoolId: SCHOOL_ID, name: 'Hillside School', schoolCode: 'HS' }] }
    if (url.endsWith('/departments')) return { items: [{ departmentId: 'dept-1', name: 'Science', code: 'SCI', isActive: true }] }
    return {}
  })
  mock(apiPost).mockResolvedValue({})
})

describe('Assign to School', () => {
  const open = () => {
    wrap(<AssignToSchoolModal open onClose={vi.fn()} staffId="staff-1" staffName="Asha Rai" />)
    return openDialog()
  }

  it('submits with Department, End Date and Position Title left empty, omitting them from the body', async () => {
    const user = userEvent.setup()
    const dialog = await open()
    await waitFor(() => expect(within(dialog).getByRole('button', { name: /^School/ })).toBeEnabled())

    await pick(user, dialog, /^School/, 'Hillside School')
    await pick(user, dialog, /^Role/, 'Teacher')
    await setDate(user, dialog, /^Begin Date/, '2026-04-14')
    await user.click(within(dialog).getByRole('button', { name: 'Create Assignment' }))

    await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(1))
    const [url, body] = mock(apiPost).mock.calls[0] as [string, Record<string, unknown>]
    expect(url).toBe('/staff/staff-1/assignments')
    expect(body).toEqual({ schoolId: SCHOOL_ID, role: 'teacher', isPrimary: false, beginDate: '2026-04-14', fullTimeEquivalency: 1 })
    for (const key of ['departmentId', 'endDate', 'positionTitle']) expect(body).not.toHaveProperty(key)
  })

  it('asks for a school and a role in plain words', async () => {
    const user = userEvent.setup()
    const dialog = await open()
    await user.click(within(dialog).getByRole('button', { name: 'Create Assignment' }))

    expect(await within(dialog).findByText('Pick a school')).toBeInTheDocument()
    expect(within(dialog).getByText('Pick a role')).toBeInTheDocument()
    expect(within(dialog).queryByText(/Invalid uuid|Invalid enum value/)).not.toBeInTheDocument()
    expect(apiPost).not.toHaveBeenCalled()
  })

  it('catches an end date before the begin date', async () => {
    const user = userEvent.setup()
    const dialog = await open()
    await waitFor(() => expect(within(dialog).getByRole('button', { name: /^School/ })).toBeEnabled())
    await pick(user, dialog, /^School/, 'Hillside School')
    await pick(user, dialog, /^Role/, 'Teacher')
    await setDate(user, dialog, /^Begin Date/, '2026-04-14')
    await setDate(user, dialog, /^End Date/, '2026-04-01')
    await user.click(within(dialog).getByRole('button', { name: 'Create Assignment' }))

    expect(await within(dialog).findByText('End date is before the start date')).toBeInTheDocument()
    expect(apiPost).not.toHaveBeenCalled()
  })
})

describe('Request leave', () => {
  const open = () => {
    wrap(<CreateLeaveModal open onClose={vi.fn()} staffId="staff-1" staffName="Asha Rai" />)
    return openDialog()
  }

  it('asks for a type and dates in plain words', async () => {
    const user = userEvent.setup()
    const dialog = await open()
    await user.click(within(dialog).getByRole('button', { name: 'Submit Request' }))

    expect(await within(dialog).findByText('Pick a type')).toBeInTheDocument()
    expect(within(dialog).getAllByText('Pick a date')).toHaveLength(2)
    expect(within(dialog).queryByText(/YYYY-MM-DD/)).not.toBeInTheDocument()
  })

  it('catches an end date before the start date', async () => {
    const user = userEvent.setup()
    const dialog = await open()
    await pick(user, dialog, /^Leave Type/, 'Sick Leave')
    await setDate(user, dialog, /^Start Date/, '2026-12-10')
    await setDate(user, dialog, /^End Date/, '2026-12-08')
    await user.click(within(dialog).getByRole('button', { name: 'Submit Request' }))

    expect(await within(dialog).findByText('End date is before the start date')).toBeInTheDocument()
    expect(apiPost).not.toHaveBeenCalled()
  })

  it('omits blank reason, notes and an empty emergency contact', async () => {
    const user = userEvent.setup()
    const dialog = await open()
    await pick(user, dialog, /^Leave Type/, 'Sick Leave')
    await setDate(user, dialog, /^Start Date/, '2026-12-10')
    await setDate(user, dialog, /^End Date/, '2026-12-11')
    await user.click(within(dialog).getByRole('button', { name: 'Submit Request' }))

    await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(1))
    const body = mock(apiPost).mock.calls[0][1] as Record<string, unknown>
    expect(body).toEqual({ leaveType: 'sick', startDate: '2026-12-10', endDate: '2026-12-11', durationType: 'full_day' })
  })
})

describe('Add training', () => {
  const open = () => {
    wrap(<TrainingModal open onClose={vi.fn()} staffId="staff-1" />)
    return openDialog()
  }

  async function fillRequired(user: User, dialog: HTMLElement) {
    await user.type(within(dialog).getByLabelText(/^Training Title/), 'First aid')
    await user.type(within(dialog).getByLabelText(/^Provider/), 'Red Cross')
    await setDate(user, dialog, /^Start Date/, '2026-03-02')
  }

  it('catches an end date before the start date in plain words', async () => {
    const user = userEvent.setup()
    const dialog = await open()
    await fillRequired(user, dialog)
    await setDate(user, dialog, /^End Date/, '2026-03-01')
    await user.click(within(dialog).getByRole('button', { name: 'Add Training' }))

    expect(await within(dialog).findByText('End date is before the start date')).toBeInTheDocument()
    expect(within(dialog).queryByText(/on or after/)).not.toBeInTheDocument()
    expect(apiPost).not.toHaveBeenCalled()
  })

  it('submits without end date, certificate or notes, omitting them', async () => {
    const user = userEvent.setup()
    const dialog = await open()
    await fillRequired(user, dialog)
    await user.click(within(dialog).getByRole('button', { name: 'Add Training' }))

    await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(1))
    const body = mock(apiPost).mock.calls[0][1] as Record<string, unknown>
    for (const key of ['endDate', 'certificateNumber', 'certificateUrl', 'notes']) expect(body).not.toHaveProperty(key)
    expect(body).toMatchObject({ trainingTitle: 'First aid', trainingProvider: 'Red Cross', startDate: '2026-03-02' })
  })
})
