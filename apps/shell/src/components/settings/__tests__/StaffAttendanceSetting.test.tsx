/** Staff attendance switch: only a school admin flips it; it sends features.staffAttendance alone. */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'

const svc = vi.hoisted(() => ({ getSchoolConfiguration: vi.fn(), updateSchoolConfiguration: vi.fn() }))
const role = vi.hoisted(() => ({ value: 'TenantAdmin' }))
vi.mock('@/services/tenant.service', () => ({ tenantService: svc }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (pick: (s: unknown) => unknown) => pick({ user: { globalRole: role.value } }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import { StaffAttendanceSetting } from '../StaffAttendanceSetting'

function renderIt() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <StaffAttendanceSetting schoolId="sch" />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  role.value = 'TenantAdmin'
  svc.getSchoolConfiguration.mockResolvedValue({ features: { attendance: true } })
  svc.updateSchoolConfiguration.mockResolvedValue({})
})

describe('StaffAttendanceSetting', () => {
  it('turns staff attendance on with only that switch', async () => {
    const user = userEvent.setup()
    renderIt()
    const sw = await screen.findByRole('switch', { name: 'Staff attendance' })
    await waitFor(() => expect(sw).toBeEnabled())
    expect(sw).toHaveAttribute('aria-checked', 'false')
    await user.click(sw)
    await waitFor(() => expect(svc.updateSchoolConfiguration).toHaveBeenCalledWith('sch', { features: { staffAttendance: true } }))
  })

  it('is read-only for anyone but a school admin', async () => {
    role.value = 'TenantUser'
    renderIt()
    expect(await screen.findByRole('switch', { name: 'Staff attendance' })).toBeDisabled()
    expect(screen.getByText('Only a school admin can turn this on or off.')).toBeInTheDocument()
  })
})
