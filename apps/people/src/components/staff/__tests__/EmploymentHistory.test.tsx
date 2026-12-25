/**
 * Employment history, mocked at the apiGet boundary: the newest change comes
 * first, and each entry names who recorded it, never by email.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { ABACContext, type ABACContextValue } from '@edforge/abac'
import type { StaffResponseDto } from '@aibrains/shared-types'

vi.mock('../../../lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))

import { apiGet } from '../../../lib/api'
import { formatDate } from '../../../lib/utils'
import { EmploymentHistory } from '../EmploymentHistory'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

const STAFF = {
  staffId: 'staff-1',
  firstName: 'Asha',
  lastSurname: 'Rai',
  email: 'asha@school.example',
  role: 'teacher',
  employmentStatus: 'active',
} as StaffResponseDto

const SIGNED_IN = {
  user: { id: 'user-admin', email: 'head@school.example', name: 'Sita Sharma', globalRole: 'TenantAdmin', tenantId: 'tenant-1', assignments: {} },
  activeSchoolId: null,
} as ABACContextValue

const entry = (historyId: string, previousStatus: string, newStatus: string, createdAt: string, changedByName?: string) => ({
  historyId,
  staffId: 'staff-1',
  previousStatus,
  newStatus,
  effectiveDate: createdAt.slice(0, 10),
  createdAt,
  ...(changedByName && { changedByName }),
})

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  mock(apiGet).mockResolvedValue({
    items: [
      entry('h-1', 'active', 'on_leave', '2026-09-01T04:00:00.000Z', 'head@school.example'),
      entry('h-2', 'on_leave', 'active', '2026-10-01T04:00:00.000Z', 'another.admin@school.example'),
      entry('h-3', 'active', 'suspended', '2026-11-01T04:00:00.000Z', 'Ram Thapa'),
    ],
  })
})

describe('EmploymentHistory', () => {
  it('lists the newest change first and names the recorder, never their email', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <ABACContext.Provider value={SIGNED_IN}>
          <EmploymentHistory staff={STAFF} />
        </ABACContext.Provider>
      </QueryClientProvider>,
    )

    await screen.findByText(/Ram Thapa/)
    expect(apiGet).toHaveBeenCalledWith('/staff/staff-1/employment-history')
    expect(screen.getAllByText(/^Recorded /).map((line) => line.textContent)).toEqual([
      `Recorded ${formatDate('2026-11-01T04:00:00.000Z')} by Ram Thapa`,
      `Recorded ${formatDate('2026-10-01T04:00:00.000Z')}`,
      `Recorded ${formatDate('2026-09-01T04:00:00.000Z')} by Sita Sharma`,
    ])
    expect(screen.queryByText(/@/)).not.toBeInTheDocument()
  })

  it('says a failed read failed, not that there is no history', async () => {
    mock(apiGet).mockRejectedValueOnce(new Error('Network Error'))
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <ABACContext.Provider value={SIGNED_IN}>
          <EmploymentHistory staff={STAFF} />
        </ABACContext.Provider>
      </QueryClientProvider>,
    )

    await screen.findByRole('button', { name: /try again/i })
    expect(screen.queryByText('No Employment History')).not.toBeInTheDocument()
    expect(screen.getByText(/couldn.t be shown/i)).toBeInTheDocument()
  })
})
