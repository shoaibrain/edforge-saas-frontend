/**
 * Profile › a status change dated ahead, mocked at the apiGet/apiDelete
 * boundary: it shows with its day and reason for an organization admin,
 * Cancel change calls DELETE /staff/:id/employment-status and the banner
 * goes, a refusal shows in place, and nothing shows when none is pending or
 * for anyone else (the read is TenantAdmin only, so it is not made).
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'

vi.mock('../../../lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() } }))

import { toast } from 'sonner'
import { apiDelete, apiGet } from '../../../lib/api'
import { ScheduledChangeBanner } from '../ScheduledChangeBanner'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>
const STAFF = { staffId: 'staff-1', firstName: 'Asha' }
const PENDING = {
  scheduledId: 'sched-1',
  employmentStatus: 'retired',
  effectiveDate: '2026-12-31',
  reason: 'Reached retirement age',
  createdAt: '2026-12-01T00:00:00.000Z',
  dueAt: '2026-12-31T00:00:00.000Z',
}

let item: typeof PENDING | null

function renderBanner(enabled = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ScheduledChangeBanner staff={STAFF} enabled={enabled} />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  item = PENDING
  mock(apiGet).mockImplementation(async (url: string) => (url === '/staff/staff-1/employment-status' ? { item } : {}))
  mock(apiDelete).mockResolvedValue(undefined)
})

describe('A status change dated ahead', () => {
  it('shows who, what and when, with the reason', async () => {
    renderBanner()
    expect(await screen.findByText(/Asha becomes Retired on/)).toBeInTheDocument()
    expect(screen.getByText(/Reached retirement age/)).toBeInTheDocument()
  })

  it('cancels through DELETE and goes', async () => {
    mock(apiDelete).mockImplementation(async () => {
      item = null
    })
    renderBanner()
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel change' }))
    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith('/staff/staff-1/employment-status'))
    await waitFor(() => expect(screen.queryByText(/Asha becomes Retired/)).not.toBeInTheDocument())
    expect(toast.success).toHaveBeenCalled()
  })

  it('keeps the banner and says so when the cancel is refused', async () => {
    mock(apiDelete).mockRejectedValue(new Error('boom'))
    renderBanner()
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel change' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByText(/Asha becomes Retired/)).toBeInTheDocument()
  })

  it('shows nothing when none is pending', async () => {
    item = null
    const { container } = renderBanner()
    await waitFor(() => expect(apiGet).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })

  it('makes no read and shows nothing for anyone but an organization admin', () => {
    const { container } = renderBanner(false)
    expect(apiGet).not.toHaveBeenCalled()
    expect(container).toBeEmptyDOMElement()
  })
})
