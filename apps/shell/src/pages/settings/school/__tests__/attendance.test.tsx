/**
 * Attendance rules page (/settings/school/attendance), mocked at the
 * apiGet/apiPatch boundary: it reads the header school's policy, shows the
 * mode with a coloured tile and its name, saves only the mode, and offers
 * the change to organization admins only.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { UserIdentity } from '@edforge/types'
import { ABACContext } from '@edforge/abac'
import { initSchoolPagesI18n } from './school-pages-i18n'

vi.mock('@/lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
// Staff attendance has its own test; this file covers the student attendance mode.
vi.mock('@/components/settings/StaffAttendanceSetting', () => ({ StaffAttendanceSetting: ({ schoolId }: { schoolId: string }) => <div data-testid="staff-attendance-setting">{schoolId}</div> }))

const SCHOOL = 'school-hill'
vi.mock('@/lib/shell-context', () => ({ useActiveSchool: () => ({ activeSchoolId: 'school-hill' }) }))
const auth = { user: null as UserIdentity | null }
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (select: (s: typeof auth) => unknown) => select(auth) }))

import { toast } from 'sonner'
import { apiGet, apiPatch } from '@/lib/api'
import SchoolAttendancePage from '../attendance'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

const ADMIN: UserIdentity = { id: 'u-a', email: 'a@school.example', name: 'A', globalRole: 'TenantAdmin', tenantId: 't1', assignments: {} }
const PRINCIPAL: UserIdentity = { id: 'u-p', email: 'p@school.example', name: 'P', globalRole: 'StandardUser', tenantId: 't1', assignments: { [SCHOOL]: 'Principal' } }

function serve(policy: Record<string, unknown> = {}) {
  mock(apiGet).mockImplementation((url: string, params?: Record<string, unknown>) => {
    if (url === `/schools/${SCHOOL}`) return Promise.resolve({ schoolId: SCHOOL, schoolName: 'Hill School' })
    if (url === '/academics/attendance/policy' && params?.schoolId === SCHOOL) {
      return Promise.resolve({
        schoolId: SCHOOL,
        effectiveMode: 'daily_presence',
        modeSource: 'archetype',
        countingPolicy: { granularPresenceThresholdPct: 50 },
        countingSource: 'archetype',
        archetype: 'PABSON',
        ...policy,
      })
    }
    return Promise.reject(new Error(`unexpected GET ${url}`))
  })
}

function renderPage(user: UserIdentity) {
  auth.user = user
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL }}>
        <SchoolAttendancePage />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initSchoolPagesI18n()
})

beforeEach(() => {
  vi.clearAllMocks()
})

describe('Attendance rules page', () => {
  it("shows the active school's mode with a coloured tile and its name, not an emoji", async () => {
    serve()
    const { container } = renderPage(ADMIN)

    expect(await screen.findByText('Now: Once a day')).toBeInTheDocument()
    expect(screen.getByText("The usual setting for your organization's schools")).toBeInTheDocument()
    const tile = screen.getByTestId('attendance-mode-tile')
    expect(tile.className).toContain('--crayon-teal-soft')
    expect(tile.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(tile.parentElement).toHaveTextContent('Now: Once a day')
    expect(container.textContent).not.toMatch(/\p{Extended_Pictographic}/u)
    expect(screen.getByTestId('staff-attendance-setting')).toHaveTextContent(SCHOOL)
    expect(screen.getAllByRole('radio')).toHaveLength(2)
    expect(screen.getByRole('radio', { name: /Once a day/ })).toBeChecked()
  })

  it('saves only the new mode, from the save bar', async () => {
    serve()
    mock(apiPatch).mockResolvedValue({})
    renderPage(ADMIN)

    await screen.findByText('Now: Once a day')
    expect(screen.queryByRole('region', { name: 'Unsaved changes' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: /Class by class/ }))
    expect(screen.getByText('Classes needed for a present day')).toBeInTheDocument()
    expect(screen.getByText('50%')).toBeInTheDocument()

    fireEvent.click(within(screen.getByRole('region', { name: 'Unsaved changes' })).getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith(`/schools/${SCHOOL}/configuration`, { attendancePolicy: 'per_section_granular' }))
    expect(toast.success).toHaveBeenCalledWith('Attendance is now taken: Class by class')
  })

  it('discarding puts the saved mode back', async () => {
    serve({ effectiveMode: 'per_section_granular', modeSource: 'school' })
    renderPage(ADMIN)

    expect(await screen.findByText('Chosen for this school')).toBeInTheDocument()
    expect(screen.getByTestId('attendance-mode-tile').className).toContain('--crayon-blue-soft')
    fireEvent.click(screen.getByRole('radio', { name: /Once a day/ }))
    fireEvent.click(within(screen.getByRole('region', { name: 'Unsaved changes' })).getByRole('button', { name: 'Discard' }))
    expect(screen.getByRole('radio', { name: /Class by class/ })).toBeChecked()
    expect(apiPatch).not.toHaveBeenCalled()
  })

  it('shows our own words, not the server text, when the save fails', async () => {
    serve()
    mock(apiPatch).mockRejectedValue(
      Object.assign(new Error('Forbidden resource'), { response: { status: 403, data: { statusCode: 403, message: 'Forbidden resource' } } }),
    )
    renderPage(ADMIN)

    fireEvent.click(await screen.findByRole('radio', { name: /Class by class/ }))
    fireEvent.click(within(screen.getByRole('region', { name: 'Unsaved changes' })).getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Your role can't do this. Ask an organization admin."))
  })

  it('reads only for anyone but an organization admin', async () => {
    serve()
    renderPage(PRINCIPAL)

    expect(await screen.findByText('Only organization admins can change how attendance is taken.')).toBeInTheDocument()
    for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled()
    expect(screen.queryByRole('region', { name: 'Unsaved changes' })).not.toBeInTheDocument()
  })
})
