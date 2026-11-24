/**
 * Edit staff no longer changes the role or the employment status: both show
 * read-only with where they are changed, the PATCH leaves them out, and a
 * 400 STAFF_FIELD_NOT_EDITABLE says in plain words where each field is
 * changed instead.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import type { StaffResponseDto } from '@aibrains/shared-types'

vi.mock('../../../lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() } }))

import { toast } from 'sonner'
import { apiGet, apiPatch } from '../../../lib/api'
import { EditStaffModal } from '../EditStaffModal'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

const STAFF = {
  staffId: 'staff-1',
  firstName: 'Asha',
  lastSurname: 'Rai',
  email: 'asha@school.example',
  phone: '9800000000',
  title: 'Senior teacher',
  role: 'vice_principal',
  employmentStatus: 'on_leave',
} as StaffResponseDto

function renderModal() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <EditStaffModal open staff={STAFF} onClose={vi.fn()} />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  mock(apiGet).mockResolvedValue({ items: [] })
})

describe('EditStaffModal locked fields', () => {
  it('shows the role and the employment status read-only, with where to change them, and leaves them out of the PATCH', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockResolvedValue(STAFF)
    renderModal()

    const role = await screen.findByLabelText('Role')
    expect(role).toHaveValue('Vice Principal')
    expect(role).toHaveAttribute('readonly')
    expect(screen.getByText('Change it in Assignments: a role belongs to a school assignment.')).toBeInTheDocument()
    const status = screen.getByLabelText('Employment Status')
    expect(status).toHaveValue('On Leave')
    expect(status).toHaveAttribute('readonly')
    expect(screen.getByText('Change it in Employment history, which shows what the change does first.')).toBeInTheDocument()

    await user.clear(screen.getByLabelText(/First Name/))
    await user.type(screen.getByLabelText(/First Name/), 'Asmita')
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => expect(apiPatch).toHaveBeenCalled())
    const [url, body] = mock(apiPatch).mock.calls[0]
    expect(url).toBe('/staff/staff-1')
    expect(body).toMatchObject({ firstName: 'Asmita' })
    expect(body).not.toHaveProperty('role')
    expect(body).not.toHaveProperty('employmentStatus')
  })

  it('STAFF_FIELD_NOT_EDITABLE names each field and where it is changed', async () => {
    const user = userEvent.setup()
    mock(apiPatch).mockRejectedValue(
      Object.assign(new Error('Request failed with status code 400'), {
        response: {
          status: 400,
          data: {
            statusCode: 400,
            errorCode: 'BAD_REQUEST',
            code: 'STAFF_FIELD_NOT_EDITABLE',
            message: 'PATCH /staff/:staffId does not change employmentStatus, hireDate',
            fields: [
              { field: 'employmentStatus', use: 'PATCH /staff/:staffId/employment-status' },
              { field: 'hireDate', use: 'set when the staff member is created; a rehire is PATCH /staff/:staffId/employment-status' },
            ],
            timestamp: '2026-11-24T06:00:00.000Z',
            requestId: 'req-test',
            path: '/staff/staff-1',
          },
        },
      }),
    )
    renderModal()

    await user.type(await screen.findByLabelText(/First Name/), 'x')
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    expect(await screen.findByText("These can't be changed here:")).toBeInTheDocument()
    expect(screen.getByText('Employment status: change it in Employment history.')).toBeInTheDocument()
    expect(screen.getByText('Hire date: set when the staff member was added. A rehire is a status change in Employment history.')).toBeInTheDocument()
    expect(screen.queryByText(/PATCH \/staff/)).not.toBeInTheDocument()
    expect(toast.error).not.toHaveBeenCalled()
  })
})
