/**
 * School overview (/settings/school, SS16) on the header's school: identity in
 * words with "—" for counts the server doesn't send, the year with Term N of M
 * while open, the "Get it ready" checklist while setting up, the area cards,
 * and "Pause or close this school" with only the allowed moves (Delete only
 * while setting up) for organization admins.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { UserIdentity } from '@edforge/types'
import type * as DateUtils from '@edforge/date-utils'
import { PERSONAS } from '@/test/personas'
import { initSchoolPagesI18n } from './school-pages-i18n'

const state = vi.hoisted(() => ({ user: null as UserIdentity | null }))
const access = vi.hoisted(() => ({ view: true, scheduling: true }))
vi.mock('@edforge/abac', () => ({
  usePermission: (action: string, resource: string) => (resource === 'settings:school' ? access.view : resource === 'scheduling' ? access.scheduling : true),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}))
vi.mock('@edforge/date-utils', async (original) => ({ ...(await original<typeof DateUtils>()), schoolToday: () => '2026-08-10' }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (s: (x: unknown) => unknown) => s({ user: state.user }) }))
vi.mock('@/lib/shell-context', () => ({ useActiveSchool: () => ({ activeSchoolId: 'school-sm' }) }))
vi.mock('@/hooks/useEducationOrgs', () => ({ edOrgKeys: { hierarchy: () => ['h'] }, useOrganizationHierarchy: () => ({ data: undefined }) }))
vi.mock('@/hooks/useCalendar', () => ({ calendarKeys: { dates: (id: string) => ['calendar', 'dates', id] }, useCalendarStats: () => ({ data: { instructionalDays: 190, holidays: 22, instructionalDaysRemaining: 120 } }) }))
vi.mock('@/services/calendar.service', () => ({ getCalendarDates: vi.fn().mockResolvedValue({ items: [] }) }))

const svc = vi.hoisted(() => ({
  getSchool: vi.fn(),
  getAcademicYears: vi.fn(),
  getGradingPeriods: vi.fn(),
  getActivationRequirements: vi.fn(),
  getSchoolConfiguration: vi.fn(),
  transitionSchoolStatus: vi.fn(),
  deleteSchool: vi.fn(),
}))
vi.mock('@/services/tenant.service', () => ({ tenantService: svc }))
const progress = vi.hoisted(() => ({ hasFirstRecord: vi.fn() }))
vi.mock('@/services/school-progress.service', async (original) => ({ ...(await original<object>()), hasFirstRecord: progress.hasFirstRecord }))

import SchoolOverviewPage from '../overview'

const SCHOOL = (status: string) => ({
  id: 'school-sm',
  name: 'Scoggins Middle School',
  code: 'DPPSW',
  status,
  calendarSystem: 'bikram_sambat',
  address: { municipality: 'Kathmandu', district: 'Kathmandu' },
})

function renderPage(user: UserIdentity) {
  state.user = user
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <SchoolOverviewPage />
    </QueryClientProvider>,
  )
}

beforeAll(initSchoolPagesI18n)

beforeEach(() => {
  vi.clearAllMocks()
  access.view = true
  access.scheduling = true
  svc.getSchool.mockResolvedValue(SCHOOL('active'))
  svc.getAcademicYears.mockResolvedValue([{ yearId: 'y1', name: '2083-academic-year', status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }])
  svc.getGradingPeriods.mockResolvedValue([
    { id: 'p1', name: 'First term', sequence: 1, startDate: '2026-04-14', endDate: '2026-07-15' },
    { id: 'p2', name: 'Second term', sequence: 2, startDate: '2026-07-16', endDate: '2026-10-15', examStartDate: '2026-10-05', examEndDate: '2026-10-15' },
    { id: 'p3', name: 'Third term', sequence: 3, startDate: '2026-10-16', endDate: '2027-04-13' },
  ])
  progress.hasFirstRecord.mockResolvedValue(true)
  svc.getSchoolConfiguration.mockResolvedValue({ startTime: '10:00', endTime: '16:00', attendancePolicy: 'daily_presence' })
  svc.getActivationRequirements.mockResolvedValue({
    canActivate: false,
    requirements: [
      { key: 'current_academic_year', label: 'raw label', met: true },
      { key: 'grading_periods', label: 'raw label', met: false },
      { key: 'calendar_generated', met: false },
      { key: 'bell_schedule', met: false },
      { key: 'academic_year_active', met: false },
    ],
  })
})

describe('School overview', () => {
  it('shows the school in words, with "—" for counts the server does not send', async () => {
    renderPage(PERSONAS.orgAdmin)
    expect(await screen.findByRole('heading', { name: 'Scoggins Middle School' })).toBeInTheDocument()
    expect(screen.getByText('Open')).toBeInTheDocument()
    expect(screen.getByText(/DPPSW/)).toBeInTheDocument()
    expect(screen.getAllByLabelText('Not available yet').length).toBeGreaterThanOrEqual(3)
  })

  it('shows an open year as "School year 2083" with Term N of M and days to go, never the slug', async () => {
    renderPage(PERSONAS.orgAdmin)
    expect(await screen.findByText('Term 2 of 3 · Second term')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'School year 2083' })).toBeInTheDocument()
    expect(screen.queryByText(/academic-year/)).not.toBeInTheDocument()
    expect(screen.getByText('120 school days to go')).toBeInTheDocument()
    expect(screen.getByText('190')).toBeInTheDocument()
  })

  it('links the year to its setup in Academics, for people who may change the schedule (S2-12)', async () => {
    renderPage(PERSONAS.orgAdmin)
    await screen.findByRole('heading', { name: 'School year 2083' })
    expect(screen.getByRole('link', { name: 'School year — set up in Academics' })).toHaveAttribute('href', '/academics/setup/year')
    expect(document.querySelector('a[href^="/settings/school/year"]')).toBeNull()
  })

  it('gives no year link, and no setup Next, without edit scheduling (S2-12)', async () => {
    access.scheduling = false
    svc.getSchool.mockResolvedValue(SCHOOL('setup'))
    renderPage(PERSONAS.orgAdmin)
    const ready = await screen.findByRole('region', { name: 'Get it ready' })
    await within(ready).findByText('1 of 5 done. Finish these, then open the school.')
    expect(within(ready).queryByRole('link')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'School year — set up in Academics' })).not.toBeInTheDocument()
  })

  it('links the six areas, Change history to Activity for organization admins only', async () => {
    renderPage(PERSONAS.orgAdmin)
    const areas = await screen.findByRole('region', { name: "This school's settings" })
    const links = within(areas).getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(links).toEqual(['/settings/school/about', '/academics/setup/grades', '/academics/setup/rooms', '/settings/school/attendance', '/settings/branding', '/settings/audit'])
    expect(await within(areas).findByText('Once a day')).toBeInTheDocument()
  })

  it('offers an open school Pause, Make inactive and Close, and no Delete', async () => {
    renderPage(PERSONAS.orgAdmin)
    const careful = await screen.findByRole('region', { name: 'Pause or close this school' })
    const buttons = within(careful).getAllByRole('button').map((b) => b.textContent)
    expect(buttons).toEqual(['Suspend', 'Make inactive', 'Close for good'])
    fireEvent.click(within(careful).getByRole('button', { name: 'Suspend' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('while setting up, shows the checklist from activation keys with one Next, and Delete', async () => {
    svc.getSchool.mockResolvedValue(SCHOOL('setup'))
    renderPage(PERSONAS.orgAdmin)
    const ready = await screen.findByRole('region', { name: 'Get it ready' })
    expect(await within(ready).findByText('1 of 5 done. Finish these, then open the school.')).toBeInTheDocument()
    expect(within(ready).getAllByRole('listitem')).toHaveLength(5)
    expect(within(ready).queryByText('raw label')).not.toBeInTheDocument()
    expect(within(ready).getAllByRole('link')).toHaveLength(1)
    expect(screen.getByText('Setting up')).toBeInTheDocument()
    const careful = screen.getByRole('region', { name: 'Pause or close this school' })
    expect(within(careful).getAllByRole('button').map((b) => b.textContent)).toEqual(['Delete this school'])
  })

  it('lists only the steps the server asks for, and offers Activate once they are met (GENERIC)', async () => {
    svc.getSchool.mockResolvedValue(SCHOOL('setup'))
    svc.getActivationRequirements.mockResolvedValue({
      canActivate: true,
      archetype: 'GENERIC',
      requirements: [
        { key: 'current_academic_year', met: true },
        { key: 'academic_year_active', met: true },
      ],
    })
    renderPage(PERSONAS.genericOrgAdmin)
    const ready = await screen.findByRole('region', { name: 'Get it ready' })
    expect(await within(ready).findByText('All done. Activate the school when you are ready.')).toBeInTheDocument()
    expect(within(ready).getAllByRole('listitem')).toHaveLength(2)
    expect(within(ready).queryByRole('link')).not.toBeInTheDocument()
    expect(within(ready).getByRole('button', { name: 'Activate school' })).toBeEnabled()
  })

  it('lists the steps in the order the School year page meets them, opening the year first', async () => {
    svc.getSchool.mockResolvedValue(SCHOOL('setup'))
    renderPage(PERSONAS.orgAdmin)
    const ready = await screen.findByRole('region', { name: 'Get it ready' })
    await within(ready).findByText('1 of 5 done. Finish these, then open the school.')
    expect(within(ready).getAllByRole('listitem').map((li) => li.textContent?.replace(/^(Done|To do): \d\. /, ''))).toEqual([
      'Open a school year',
      'Mark a school year as current',
      'Add at least 4 terms',
      'Make the school calendar',
      'Set a bell schedule',
    ])
    expect(within(ready).getByRole('link', { name: 'Next: Open a school year' })).toBeInTheDocument()
  })

  it('asks before activating, and activates only on confirm', async () => {
    svc.getSchool.mockResolvedValue(SCHOOL('setup'))
    svc.getActivationRequirements.mockResolvedValue({ canActivate: true, archetype: 'GENERIC', requirements: [{ key: 'academic_year_active', met: true }] })
    svc.transitionSchoolStatus.mockResolvedValue({})
    renderPage(PERSONAS.genericOrgAdmin)
    const ready = await screen.findByRole('region', { name: 'Get it ready' })
    expect(await within(ready).findByText('All done. Activate the school when you are ready.')).toBeInTheDocument()
    fireEvent.click(within(ready).getByRole('button', { name: 'Activate school' }))
    const dialog = await screen.findByRole('dialog')
    expect(svc.transitionSchoolStatus).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Activate' }))
    await vi.waitFor(() => expect(svc.transitionSchoolStatus).toHaveBeenCalledWith('school-sm', 'active'))
  })

  it('once open, shows the next steps from what exists, with Next to the first missing one', async () => {
    progress.hasFirstRecord.mockImplementation(async (step: string) => step === 'courses')
    renderPage(PERSONAS.orgAdmin)
    const steps = await screen.findByRole('region', { name: 'Next steps' })
    expect(within(steps).getByText('1 of 5 done')).toBeInTheDocument()
    expect(within(steps).getByRole('link', { name: 'Next: Add staff' })).toHaveAttribute('href', '/people/staff/new')
  })

  it('hides the next steps once every first record exists', async () => {
    renderPage(PERSONAS.orgAdmin)
    await screen.findByRole('heading', { name: 'School year 2083' })
    expect(screen.queryByRole('region', { name: 'Next steps' })).not.toBeInTheDocument()
  })

  it('says so when the person may not view the school’s settings, and reads nothing', async () => {
    access.view = false
    renderPage(PERSONAS.teacher)
    expect(await screen.findByText(/You don't have access to this school's settings/)).toBeInTheDocument()
    expect(svc.getSchool).not.toHaveBeenCalled()
  })

  it('gives a principal no status actions and no Change history', async () => {
    renderPage(PERSONAS.principal)
    const areas = await screen.findByRole('region', { name: "This school's settings" })
    expect(within(areas).queryByText('Change history')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Pause or close this school' })).not.toBeInTheDocument()
  })
})
