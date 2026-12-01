/**
 * About the school (/settings/school/about, SS14) on the header's school —
 * the profile coverage the retired tabbed page had: a save the server would
 * refuse is stopped, only changed fields go out, the school day locks while a
 * year is open, codes read as locked, and principals read only.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { UserIdentity } from '@edforge/types'
import { PERSONAS } from '@/test/personas'
import { initSchoolPagesI18n } from './school-pages-i18n'

const state = vi.hoisted(() => ({ user: null as UserIdentity | null, activeSchoolId: 'school-sm' as string | null }))
const access = vi.hoisted(() => ({ view: true, calendarHomes: false }))
vi.mock('@edforge/abac', () => ({
  usePermission: (action: string, resource: string) => (resource === 'settings:school' ? access.view : true),
  useCalendarFlag: () => access.calendarHomes,
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (s: (x: unknown) => unknown) => s({ user: state.user }) }))
vi.mock('@/lib/shell-context', () => ({ useActiveSchool: () => ({ activeSchoolId: state.activeSchoolId }), useTenant: () => ({ archetype: 'PABSON' }) }))
vi.mock('@/hooks/useEducationOrgs', () => ({ edOrgKeys: { hierarchy: () => ['h'] }, useOrganizationHierarchy: () => ({ data: undefined }) }))
vi.mock('@/hooks/useLocaleDefaults', () => ({ useLocaleDefaults: () => ({ schoolDayIndices: [0, 1, 2, 3, 4, 5], schoolDays: [] }) }))

const svc = vi.hoisted(() => ({
  getSchool: vi.fn(),
  getAcademicYears: vi.fn(),
  getSchoolConfiguration: vi.fn(),
  updateSchool: vi.fn(),
  updateSchoolConfiguration: vi.fn(),
}))
vi.mock('@/services/tenant.service', () => ({ tenantService: svc }))

import SchoolAboutPage from '../about'

const SCHOOL = {
  id: 'school-sm',
  tenantId: 't',
  name: 'Scoggins Middle School',
  code: 'DPPSW',
  shortName: 'Scoggins',
  status: 'active',
  isActive: true,
  emisSchoolCode: '301452353',
  calendarSystem: 'bikram_sambat',
  address: { street1: 'Lazimpat', province: 'Bagmati', municipality: 'Kathmandu' },
  phone: '+977 1 4410 000',
}

function renderPage(user: UserIdentity) {
  state.user = user
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <SchoolAboutPage />
    </QueryClientProvider>,
  )
}

beforeAll(initSchoolPagesI18n)

beforeEach(() => {
  vi.clearAllMocks()
  access.view = true
  access.calendarHomes = false
  state.activeSchoolId = 'school-sm'
  svc.getSchool.mockResolvedValue(SCHOOL)
  svc.getAcademicYears.mockResolvedValue([{ yearId: 'y1', name: '2082/83', status: 'active', isCurrent: true }])
  svc.getSchoolConfiguration.mockResolvedValue({ schoolDays: [0, 1, 2, 3, 4, 5], startTime: '10:00', endTime: '16:00', periodDuration: 45 })
  svc.updateSchool.mockResolvedValue({})
})

describe('About the school', () => {
  it('asks for a school when none is picked in the header', () => {
    state.activeSchoolId = null
    renderPage(PERSONAS.orgAdmin)
    expect(screen.getByText('Pick a school in the header to see its settings.')).toBeInTheDocument()
  })

  it('stops a save the server would refuse and says which field', async () => {
    svc.getAcademicYears.mockResolvedValue([])
    renderPage(PERSONAS.orgAdmin)
    fireEvent.change(await screen.findByLabelText(/Display name/), { target: { value: 'S' } })
    fireEvent.click(within(screen.getByRole('region', { name: 'Unsaved changes' })).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Enter a name of 2 to 100 characters.')).toBeInTheDocument()
    expect(svc.updateSchool).not.toHaveBeenCalled()
  })

  it('sends only the changed profile fields', async () => {
    svc.getAcademicYears.mockResolvedValue([])
    renderPage(PERSONAS.orgAdmin)
    fireEvent.change(await screen.findByLabelText('Short name'), { target: { value: 'Scoggins MS' } })
    fireEvent.click(within(screen.getByRole('region', { name: 'Unsaved changes' })).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(svc.updateSchool).toHaveBeenCalledWith('school-sm', { shortName: 'Scoggins MS' }))
    expect(svc.updateSchoolConfiguration).not.toHaveBeenCalled()
  })

  it('locks the school day while a year is open, and shows the codes as locked', async () => {
    renderPage(PERSONAS.orgAdmin)
    expect(await screen.findByRole('textbox', { name: 'Starts' })).toHaveAttribute('aria-readonly', 'true')
    expect(screen.getAllByText('Locked while 2082/83 is open.').length).toBeGreaterThan(0)
    expect(screen.getByRole('textbox', { name: 'Government school ID' })).toHaveTextContent('301452353')
    expect(screen.queryByText(/IEMIS/)).not.toBeInTheDocument()
  })

  it('is read-only for principals', async () => {
    renderPage(PERSONAS.principal)
    expect(await screen.findByText("Only organization admins can change a school's profile.")).toBeInTheDocument()
    expect(screen.getByLabelText('Short name')).toBeDisabled()
    expect(screen.queryByRole('region', { name: 'Unsaved changes' })).not.toBeInTheDocument()
  })

  it('shows the school days while calendarHomes is off, open year or not', async () => {
    renderPage(PERSONAS.orgAdmin)
    expect(await screen.findByRole('textbox', { name: 'Open on' })).toBeInTheDocument()
  })

  it('moves the school days to the year planner while calendarHomes is on (SY-05)', async () => {
    access.calendarHomes = true
    renderPage(PERSONAS.orgAdmin)
    expect(await screen.findByRole('textbox', { name: 'Starts' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Open on' })).not.toBeInTheDocument()
  })

  it('hides the day toggles while calendarHomes is on and no year is open, and still saves the hours', async () => {
    access.calendarHomes = true
    svc.getAcademicYears.mockResolvedValue([])
    svc.updateSchoolConfiguration.mockResolvedValue({})
    renderPage(PERSONAS.orgAdmin)
    const starts = await screen.findByLabelText('Starts')
    expect(screen.queryByRole('group', { name: 'Open on' })).not.toBeInTheDocument()
    fireEvent.change(starts, { target: { value: '09:30' } })
    fireEvent.click(within(screen.getByRole('region', { name: 'Unsaved changes' })).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(svc.updateSchoolConfiguration).toHaveBeenCalledWith('school-sm', { startTime: '09:30' }))
  })
})
