/**
 * Staff detail (/people/staff/:id): a staff member with no login can be
 * given one from the header menu (a keyboard menu of menu items) and the
 * Profile tab's platform access row,
 * the employment history opens the status change, and the Security tab no
 * longer shows a security score.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'

vi.mock('../../lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() } }))
vi.mock('@tanstack/react-router', () => ({
  useParams: () => ({ staffId: 'staff-1' }),
  Link: ({ children }: { children: ReactNode }) => <a href="/people/staff">{children}</a>,
}))
const admin = vi.hoisted(() => ({ value: true }))
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return { ABACContext: createContext(null), usePermission: () => true, useIsTenantAdmin: () => admin.value, useIsSchoolLead: () => true }
})

import { toast } from 'sonner'
import { apiGet, apiPost } from '../../lib/api'
import StaffDetailPage from '../staff/detail'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

const STAFF = {
  staffId: 'staff-1',
  staffUniqueId: 'ST-001',
  firstName: 'Asha',
  lastSurname: 'Rai',
  email: 'asha@school.example',
  role: 'teacher',
  employmentStatus: 'active',
  employmentType: 'full_time',
  primarySchoolId: 'school-hill',
  accessStatus: 'none',
}

let staff: Record<string, unknown>

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <StaffDetailPage />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  admin.value = true
  staff = { ...STAFF }
  broadcastSchoolChange('school-hill', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat', dateFormat: 'DD/MM/YYYY' })
  mock(apiGet).mockImplementation(async (url: string) => {
    if (url === '/staff/staff-1') return staff
    if (url === '/staff/staff-1/employment-history') return { items: [] }
    if (url === '/schools') return { items: [{ schoolId: 'school-hill', name: 'Hillside School', schoolCode: 'HS' }] }
    if (url === '/users/user-1/security') return { mfaEnabled: false, activeSessions: 1, failedLoginAttempts: 0, recommendations: [] }
    if (url === '/users/user-1/security/sessions') return { sessions: [] }
    return { items: [] }
  })
})

afterEach(() => resetSchoolContext())

describe('staff detail lifecycle', () => {
  it('gives a login from the header menu and refreshes the record', async () => {
    const user = userEvent.setup()
    mock(apiPost).mockImplementation(async () => {
      staff = { ...STAFF, userId: 'user-1', accessStatus: 'invited' }
      return { staffId: 'staff-1', userId: 'user-1', outcome: 'created', accessStatus: 'invited' }
    })
    renderPage()

    await user.click(await screen.findByTitle('Actions'))
    await user.click(screen.getByRole('menuitem', { name: 'Give login' }))
    const dialog = await screen.findByRole('dialog', { name: 'Give Asha Rai a login' })
    await user.click(within(dialog).getByRole('button', { name: 'Give login' }))

    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/staff/staff-1/account', {}))
    expect(toast.success).toHaveBeenCalledWith('Login created for Asha Rai.', { description: 'An invite was emailed to asha@school.example.' })
    await waitFor(() => expect(mock(apiGet).mock.calls.filter(([u]) => u === '/staff/staff-1').length).toBeGreaterThan(1))
  })

  it('the header Actions menu lists its items as menu items and closes on Escape', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Actions' }))
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Assign to School', 'Give login'])
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Actions' })).toHaveFocus()

    await user.click(screen.getByRole('button', { name: 'Actions' }))
    await user.keyboard('{ArrowDown}{Enter}')
    expect(await screen.findByRole('dialog', { name: 'Assign to School' })).toBeInTheDocument()
  })

  it('shows Give login on the platform access row only to a tenant admin, for staff who can have one', async () => {
    const user = userEvent.setup()
    const view = renderPage()
    await user.click(await screen.findByRole('tab', { name: /Profile/ }))
    expect(await screen.findByText("No login yet, so they can't sign in.")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Give login' })).toBeInTheDocument()
    view.unmount()

    admin.value = false
    renderPage()
    await user.click(await screen.findByRole('tab', { name: /Profile/ }))
    await screen.findByText("No login yet, so they can't sign in.")
    expect(screen.queryByRole('button', { name: 'Give login' })).not.toBeInTheDocument()
  })

  it('offers no login to someone whose employment has ended, and shows them as disabled', async () => {
    const user = userEvent.setup()
    staff = { ...STAFF, employmentStatus: 'retired' }
    renderPage()
    await user.click(await screen.findByRole('tab', { name: /Profile/ }))
    await screen.findByText("No login yet, so they can't sign in.")
    expect(screen.queryByRole('button', { name: 'Give login' })).not.toBeInTheDocument()
    expect(screen.getAllByText('Disabled').length).toBeGreaterThan(0)
  })

  it('opens the status change from the employment history', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: /History/ }))
    await user.click(await screen.findByRole('button', { name: /Update Status/ }))
    expect(await screen.findByRole('dialog', { name: "Change Asha Rai's employment status" })).toBeInTheDocument()
  })

  it('has no security score on the Security tab', async () => {
    const user = userEvent.setup()
    staff = { ...STAFF, userId: 'user-1', accessStatus: 'active' }
    renderPage()
    await user.click(await screen.findByRole('tab', { name: /Security/ }))
    expect(await screen.findByText('Security Status')).toBeInTheDocument()
    expect(screen.queryByText('Security Score')).not.toBeInTheDocument()
  })
})
