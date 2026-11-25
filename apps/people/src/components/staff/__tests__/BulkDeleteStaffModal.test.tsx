/**
 * BulkDeleteStaffModal — the bulk archive: one DELETE per row (no bulk
 * endpoint), one aggregate toast, and the page selection cleared only when
 * at least one archive succeeded. Rows still employed are left alone unless
 * "end employment today" is ticked, which sends `?terminate=true` for them.
 * Refusals arrive as the real error envelope.
 */

import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import type { StaffResponseDto } from '@aibrains/shared-types'

vi.mock('../../../lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() } }))

import { toast } from 'sonner'
import { apiDelete } from '../../../lib/api'
import { BulkDeleteStaffModal } from '../BulkDeleteStaffModal'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

const staff = (id: string, employmentStatus = 'resigned'): StaffResponseDto =>
  ({
    staffId: id,
    firstName: 'Staff',
    lastSurname: id.toUpperCase(),
    email: `${id}@school.example`,
    employmentStatus,
  }) as unknown as StaffResponseDto

function refused(code: string, id: string) {
  return Object.assign(new Error('Request failed with status code 409'), {
    response: { status: 409, data: { statusCode: 409, errorCode: 'CONFLICT', code, message: 'refused', timestamp: '2026-11-24T06:00:00.000Z', requestId: 'req-test', path: `/staff/${id}` } },
  })
}

function renderModal(rows: StaffResponseDto[], handlers: { onClose?: () => void; onComplete?: () => void } = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <BulkDeleteStaffModal open staff={rows} onClose={handlers.onClose ?? vi.fn()} onComplete={handlers.onComplete ?? vi.fn()} />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  mock(apiDelete).mockResolvedValue(undefined)
})

afterEach(cleanup)

describe('BulkDeleteStaffModal', () => {
  it('archives each ended row with a plain DELETE and toasts the total', async () => {
    const onComplete = vi.fn()
    const onClose = vi.fn()
    renderModal([staff('a'), staff('b', 'terminated')], { onComplete, onClose })

    fireEvent.click(screen.getByRole('button', { name: 'Archive 2' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())

    expect(mock(apiDelete).mock.calls).toEqual([
      ['/staff/a', undefined],
      ['/staff/b', undefined],
    ])
    expect(toast.success).toHaveBeenCalledWith('Archived 2 staff members')
    expect(onComplete).toHaveBeenCalled()
  })

  it('leaves rows still employed alone unless asked, and says so', async () => {
    renderModal([staff('a'), staff('b', 'active')])
    expect(screen.getByText('Still employed')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Archive 1' }))
    await waitFor(() => expect(toast.warning).toHaveBeenCalledWith('1 archived · 1 still employed, left as they are'))
    expect(mock(apiDelete).mock.calls).toEqual([['/staff/a', undefined]])
  })

  it('with "end employment today" ticked, terminates and archives the rows still employed', async () => {
    renderModal([staff('a'), staff('b', 'active')])
    fireEvent.click(screen.getByLabelText('Also end employment today for the 1 still employed'))
    fireEvent.click(screen.getByRole('button', { name: 'Archive 2' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Archived 2 staff members'))
    expect(mock(apiDelete).mock.calls).toEqual([
      ['/staff/a', undefined],
      ['/staff/b', { params: { terminate: 'true' } }],
    ])
  })

  it('counts each refusal in plain words', async () => {
    mock(apiDelete).mockImplementation(async (url: string) => {
      if (url === '/staff/b') throw refused('STAFF_ALREADY_ARCHIVED', 'b')
      if (url === '/staff/c') throw refused('STAFF_EMPLOYMENT_NOT_ENDED', 'c')
      if (url === '/staff/d') throw refused('SELF_LIFECYCLE_FORBIDDEN', 'd')
      if (url === '/staff/e') throw new Error('Network Error')
    })
    const onComplete = vi.fn()
    renderModal([staff('a'), staff('b'), staff('c'), staff('d', 'active'), staff('e')], { onComplete })
    fireEvent.click(screen.getByLabelText('Also end employment today for the 1 still employed'))
    fireEvent.click(screen.getByRole('button', { name: 'Archive 5' }))

    await waitFor(() =>
      expect(toast.warning).toHaveBeenCalledWith(
        "1 archived · 1 already archived · 1 still employed, left as they are · 1 skipped: you can't end your own employment · 1 failed",
      ),
    )
    expect(onComplete).toHaveBeenCalled()
  })

  it('nothing archived → error toast, selection NOT cleared', async () => {
    mock(apiDelete).mockRejectedValue(new Error('500'))
    const onComplete = vi.fn()
    const onClose = vi.fn()
    renderModal([staff('a')], { onComplete, onClose })

    fireEvent.click(screen.getByRole('button', { name: 'Archive 1' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('1 failed'))
    expect(onComplete).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalled()
  })

  it('lists every target row', () => {
    renderModal([staff('a'), staff('b'), staff('c')])
    expect(screen.getByText('Staff A')).toBeInTheDocument()
    expect(screen.getByText('Staff B')).toBeInTheDocument()
    expect(screen.getByText('Staff C')).toBeInTheDocument()
  })

  it('with only rows still employed and nothing ticked, there is nothing to send', () => {
    renderModal([staff('a', 'active')])
    expect(screen.getByRole('button', { name: 'Archive 0' })).toBeDisabled()
  })
})
