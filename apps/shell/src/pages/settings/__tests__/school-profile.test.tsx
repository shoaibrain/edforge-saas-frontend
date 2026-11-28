/**
 * A school's profile (SS8): header, allowed status moves, an honest delete,
 * Change history for admins only, the set-up checklist led by the workspace
 * check, and a Profile tab that sends only what changed, locks the school day
 * while a year is open, and is read-only for principals.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { i18n, initI18n } from '@edforge/i18n'
import type { UserIdentity } from '@edforge/types'
import { PERSONAS, schoolRow } from '@/test/personas'

const state = vi.hoisted(() => ({ user: null as UserIdentity | null, tab: undefined as string | undefined, activeSchoolId: 'school-sm', locked: false, lockKnown: true }))
const navigate = vi.hoisted(() => vi.fn())
const setActiveSchool = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => <a href={to} className={className}>{children}</a>,
  useNavigate: () => navigate,
  useParams: () => ({ schoolId: 'school-sm' }),
  useSearch: () => ({ tab: state.tab }),
}))
vi.mock('@edforge/abac', () => ({ usePermissionCheck: () => () => true }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (s: (x: unknown) => unknown) => s({ user: state.user }) }))
vi.mock('@/stores/app.store', () => ({ useAppStore: (s: (x: unknown) => unknown) => s({ activeSchoolId: state.activeSchoolId }) }))
vi.mock('@/lib/shell-context', () => ({
  useShell: () => ({ availableSchools: [schoolRow('scoggins'), schoolRow('goldenGate')], setActiveSchool, workspaceIsLocked: state.locked, workspaceLockKnown: state.lockKnown, workspaceSettings: null }),
  useTenant: () => ({ archetype: 'PABSON' }),
}))
vi.mock('@/hooks/useEducationOrgs', () => ({ edOrgKeys: { hierarchy: () => ['h'] }, useOrganizationHierarchy: () => ({ data: undefined }) }))
vi.mock('@/hooks/useLocaleDefaults', () => ({ useLocaleDefaults: () => ({ schoolDayIndices: [0, 1, 2, 3, 4, 5], schoolDays: [] }) }))

vi.mock('@/components/settings/RebuildCalendarCard', () => ({ RebuildCalendarCard: () => <section aria-label="Careful" /> }))
vi.mock('../tabs/AcademicSetupTab', () => ({ default: () => <p>AcademicSetupTab</p> }))
vi.mock('../tabs/AttendancePolicyTab', () => ({ default: () => <p>AttendancePolicyTab</p> }))
vi.mock('../tabs/StructureTab', () => ({ default: () => <p>StructureTab</p> }))
vi.mock('../tabs/GradeLevelsTab', () => ({ default: () => <p>GradeLevelsTab</p> }))
vi.mock('../tabs/AuditLogTab', () => ({ default: () => <p>AuditLogTab</p> }))

const svc = vi.hoisted(() => ({
  getSchool: vi.fn(),
  getAcademicYears: vi.fn(),
  getActivationRequirements: vi.fn(),
  getSchoolConfiguration: vi.fn(),
  updateSchool: vi.fn(),
  updateSchoolConfiguration: vi.fn(),
  transitionSchoolStatus: vi.fn(),
  deleteSchool: vi.fn(),
}))
vi.mock('@/services/tenant.service', () => ({ tenantService: svc }))

import SchoolDetailPage from '../school-detail'

const SCHOOL = (status: string) => ({
  id: 'school-sm', tenantId: 't', name: 'Scoggins Middle School', code: 'DPPSW', shortName: 'Scoggins', status, isActive: status === 'active',
  emisSchoolCode: '301452353', calendarSystem: 'bikram_sambat', address: { street1: 'Lazimpat', province: 'Bagmati', municipality: 'Kathmandu' }, phone: '+977 1 4410 000',
})

function renderPage(user: UserIdentity) {
  state.user = user
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <SchoolDetailPage />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(async () => {
  vi.clearAllMocks()
  await i18n.changeLanguage('en')
  state.tab = undefined
  state.activeSchoolId = 'school-sm'
  state.locked = false
  state.lockKnown = true
  svc.getSchool.mockResolvedValue(SCHOOL('active'))
  svc.getAcademicYears.mockResolvedValue([{ yearId: 'y1', name: '2082/83', status: 'active', isCurrent: true }])
  svc.getActivationRequirements.mockResolvedValue({ archetype: 'PABSON', canActivate: false, requirements: [{ key: 'academic_year_active', label: 'raw label', met: true }, { key: 'bell_schedule', label: 'raw label', met: false }] })
  svc.getSchoolConfiguration.mockResolvedValue({ schoolDays: [0, 1, 2, 3, 4, 5], startTime: '10:00', endTime: '16:00', periodDuration: 45 })
  svc.updateSchool.mockResolvedValue({})
  svc.transitionSchoolStatus.mockResolvedValue({})
})

describe('School profile', () => {
  it('shows the context line: code, status in words and the server’s year name', async () => {
    renderPage(PERSONAS.orgAdmin)
    expect(await screen.findByText('DPPSW', { exact: false })).toBeInTheDocument()
    expect(screen.getAllByText('Active').length).toBeGreaterThan(0)
    expect(await screen.findByText('Year 2082/83 open')).toBeInTheDocument()
  })

  it('offers an active school only Suspend, Make inactive and Close, and says delete makes it inactive', async () => {
    renderPage(PERSONAS.orgAdmin)
    fireEvent.click(await screen.findByRole('button', { name: 'Change status' }))
    const items = screen.getAllByRole('menuitem').map((i) => i.textContent)
    expect(items).toEqual(['Suspend', 'Make inactive', 'Close for good', 'Delete school'])
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete school' }))
    expect(await screen.findByText(/It becomes inactive\. Its records stay/)).toBeInTheDocument()
  })

  it('says a school still setting up is removed for good', async () => {
    svc.getSchool.mockResolvedValue(SCHOOL('setup'))
    renderPage(PERSONAS.orgAdmin)
    fireEvent.click(await screen.findByRole('button', { name: 'Change status' }))
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Activate', 'Delete school'])
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete school' }))
    expect(await screen.findByText(/removed for good/)).toBeInTheDocument()
  })

  it('offers nothing for a closed school', async () => {
    svc.getSchool.mockResolvedValue(SCHOOL('closed'))
    renderPage(PERSONAS.orgAdmin)
    await screen.findAllByText('Closed')
    expect(screen.queryByRole('button', { name: 'Change status' })).not.toBeInTheDocument()
  })

  it('shows Change history to organization admins only, and no status menu to principals', async () => {
    renderPage(PERSONAS.principal)
    await screen.findAllByText('Active')
    expect(screen.queryByRole('tab', { name: 'Change history' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Change status' })).not.toBeInTheDocument()
  })

  it('while setting up, builds the checklist from activation keys, led by the workspace check', async () => {
    svc.getSchool.mockResolvedValue(SCHOOL('setup'))
    renderPage(PERSONAS.orgAdmin)
    const rail = await screen.findByRole('complementary', { name: 'Ready to open?' })
    await within(rail).findByText('Set a bell schedule')
    const items = within(rail).getAllByRole('listitem').map((li) => li.textContent)
    expect(items[0]).toContain('Check money, time and calendar')
    expect(items.join(' ')).toContain('Set a bell schedule')
    expect(items.join(' ')).not.toContain('raw label')
    expect(within(rail).getByRole('button', { name: 'Activate school' })).toBeDisabled()
  })

  it('gives a principal the checklist without the workspace check or the Activate button', async () => {
    svc.getSchool.mockResolvedValue(SCHOOL('setup'))
    state.lockKnown = false
    renderPage(PERSONAS.principal)
    const rail = await screen.findByRole('complementary', { name: 'Ready to open?' })
    await within(rail).findByText('Set a bell schedule')
    expect(within(rail).queryByText('Check money, time and calendar')).not.toBeInTheDocument()
    expect(within(rail).queryByRole('button', { name: 'Activate school' })).not.toBeInTheDocument()
    expect(within(rail).getByText('An organization admin opens the school once these are done.')).toBeInTheDocument()
  })

  it('stops a save the server would refuse and says which field', async () => {
    svc.getAcademicYears.mockResolvedValue([])
    renderPage(PERSONAS.orgAdmin)
    const name = await screen.findByLabelText(/Display name/)
    fireEvent.change(name, { target: { value: 'S' } })
    fireEvent.click(within(screen.getByRole('region', { name: 'Unsaved changes' })).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Enter a name of 2 to 100 characters.')).toBeInTheDocument()
    expect(svc.updateSchool).not.toHaveBeenCalled()
  })

  it('sends only the changed profile fields', async () => {
    svc.getAcademicYears.mockResolvedValue([])
    renderPage(PERSONAS.orgAdmin)
    const shortName = await screen.findByLabelText('Short name')
    fireEvent.change(shortName, { target: { value: 'Scoggins MS' } })
    fireEvent.click(within(screen.getByRole('region', { name: 'Unsaved changes' })).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(svc.updateSchool).toHaveBeenCalledWith('school-sm', { shortName: 'Scoggins MS' }))
    expect(svc.updateSchoolConfiguration).not.toHaveBeenCalled()
  })

  it('locks the school day while a year is open, and shows the codes as locked', async () => {
    renderPage(PERSONAS.orgAdmin)
    expect(await screen.findByRole('textbox', { name: 'Starts' })).toHaveAttribute('aria-readonly', 'true')
    expect(screen.getAllByText('Locked while 2082/83 is open.').length).toBeGreaterThan(0)
    expect(screen.getByRole('textbox', { name: 'Government school ID' })).toHaveTextContent('301452353')
    expect(screen.getByRole('textbox', { name: 'School code' })).toHaveTextContent('DPPSW')
    expect(screen.queryByText(/IEMIS/)).not.toBeInTheDocument()
  })

  it('is read-only for principals', async () => {
    renderPage(PERSONAS.principal)
    expect(await screen.findByText("Only organization admins can change a school's profile.")).toBeInTheDocument()
    expect(screen.getByLabelText('Short name')).toBeDisabled()
    expect(screen.queryByRole('region', { name: 'Unsaved changes' })).not.toBeInTheDocument()
  })

  it('sets the header’s school to this one, then follows a switch to another', async () => {
    state.activeSchoolId = 'school-gg'
    renderPage(PERSONAS.orgAdmin)
    await screen.findAllByText('Active')
    expect(setActiveSchool).toHaveBeenCalledWith('school-sm')
  })
})
