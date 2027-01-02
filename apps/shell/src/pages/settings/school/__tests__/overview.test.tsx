/**
 * School profile (/settings/school, SS16; S2-13; C-04, C-12, D-3) on the
 * header's school: identity in words, the "Get it ready" checklist while
 * setting up, the read-first groups with a panel editor each, the "Set up in
 * Academics" rows, and "Pause or close this school" with only the allowed
 * moves (Delete only while setting up) for organization admins. No
 * dashboard: no counts, no year strip, and none of the reads they needed.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { UserIdentity } from '@edforge/types'
import type * as DateUtils from '@edforge/date-utils'
import { PERSONAS } from '@/test/personas'
import { initSchoolPagesI18n } from './school-pages-i18n'

const state = vi.hoisted(() => ({ user: null as UserIdentity | null }))
const access = vi.hoisted(() => ({ view: true, scheduling: true, branding: true, configureBranding: true }))
vi.mock('@edforge/abac', () => ({
  usePermission: (action: string, resource: string) =>
    resource === 'settings:school'
      ? access.view
      : resource === 'scheduling'
        ? access.scheduling
        : resource === 'branding'
          ? action === 'configure'
            ? access.configureBranding
            : access.branding
          : true,
}))
const brand = vi.hoisted(() => ({
  data: {
    branding: { formalName: 'Scoggins Middle School Pvt. Ltd.', panNumber: '601234567', colorPalette: { primary: '#0f766e', accent: '#b45309' }, addressLines: ['Lazimpat, Kathmandu'] },
    urls: {},
  } as Record<string, unknown> | undefined,
  mutate: vi.fn(),
  read: vi.fn(),
}))
vi.mock('@edforge/identity-services', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useSchoolBranding: (id?: string) => {
    brand.read(id)
    return { data: id ? brand.data : undefined }
  },
  useUpdateBranding: () => ({ mutate: brand.mutate, isPending: false }),
  usePresignedAssetUpload: () => ({ mutateAsync: vi.fn(), isPending: false, reset: vi.fn() }),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, search, children, className }: { to: string; search?: { view?: string }; children: ReactNode; className?: string }) => (
    <a href={search?.view ? `${to}?view=${search.view}` : to} className={className}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
  useLocation: (o?: { select?: (l: { hash: string }) => unknown }) => (o?.select ? o.select({ hash: '' }) : { hash: '' }),
}))
vi.mock('@edforge/date-utils', async (original) => ({ ...(await original<typeof DateUtils>()), schoolToday: () => '2026-08-10' }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (s: (x: unknown) => unknown) => s({ user: state.user }) }))
vi.mock('@/lib/shell-context', () => ({
  useActiveSchool: () => ({ activeSchoolId: 'school-sm' }),
  useShell: () => ({ resolvedSettings: { currency: 'NPR', numberFormat: 'south_asian' } }),
  useTenant: () => ({ archetype: 'PABSON' }),
  useWorkspaceSettings: () => undefined,
}))
const reads = vi.hoisted(() => ({ hierarchy: vi.fn(() => ({ data: undefined })), stats: vi.fn(() => ({ data: undefined })), dates: vi.fn().mockResolvedValue({ items: [] }) }))
vi.mock('@/hooks/useEducationOrgs', () => ({ edOrgKeys: { hierarchy: () => ['h'] }, useOrganizationHierarchy: reads.hierarchy }))
vi.mock('@/hooks/useCalendar', () => ({ calendarKeys: { dates: (id: string) => ['calendar', 'dates', id] }, useCalendarStats: reads.stats }))
vi.mock('@/services/calendar.service', () => ({ getCalendarDates: reads.dates }))

const svc = vi.hoisted(() => ({
  getSchool: vi.fn(),
  getAcademicYears: vi.fn(),
  getGradingPeriods: vi.fn(),
  getActivationRequirements: vi.fn(),
  getSchoolConfiguration: vi.fn(),
  updateSchool: vi.fn(),
  updateSchoolConfiguration: vi.fn(),
  transitionSchoolStatus: vi.fn(),
  deleteSchool: vi.fn(),
  previewSchoolDelete: vi.fn(),
  purgeSchool: vi.fn(),
}))
vi.mock('@/services/tenant.service', () => ({ tenantService: svc }))

import SchoolOverviewPage from '../overview'
import { currentAcademicYearKey } from '@/services/home.service'

const SCHOOL = (status: string) => ({
  id: 'school-sm',
  name: 'Scoggins Middle School',
  code: 'ARS',
  status,
  calendarSystem: 'bikram_sambat',
  type: 'private',
  phone: '01-4412345',
  address: { municipality: 'Kathmandu', district: 'Kathmandu', wardNumber: '2', street1: 'Lazimpat' },
})

function renderPage(user: UserIdentity, cachedYear?: object) {
  state.user = user
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  if (cachedYear) qc.setQueryData(currentAcademicYearKey('school-sm'), cachedYear)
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
  access.branding = true
  access.configureBranding = true
  svc.updateSchool.mockResolvedValue({})
  svc.getSchool.mockResolvedValue(SCHOOL('active'))
  svc.getAcademicYears.mockResolvedValue([{ yearId: 'y1', name: '2083-academic-year', status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }])
  svc.getGradingPeriods.mockResolvedValue([
    { id: 'p1', name: 'First term', sequence: 1, startDate: '2026-04-14', endDate: '2026-07-15' },
    { id: 'p2', name: 'Second term', sequence: 2, startDate: '2026-07-16', endDate: '2026-10-15', examStartDate: '2026-10-05', examEndDate: '2026-10-15' },
    { id: 'p3', name: 'Third term', sequence: 3, startDate: '2026-10-16', endDate: '2027-04-13' },
  ])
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
  it('shows the school in words, with no counts and no year strip (S2-13)', async () => {
    renderPage(PERSONAS.orgAdmin)
    expect(await screen.findByRole('heading', { name: 'Scoggins Middle School' })).toBeInTheDocument()
    expect(screen.getByText('Open')).toBeInTheDocument()
    expect(screen.getAllByText(/ARS/).length).toBeGreaterThan(0)
    expect(screen.queryByLabelText('Not available yet')).not.toBeInTheDocument()
    expect(screen.queryByText('Students')).not.toBeInTheDocument()
    expect(screen.queryByText(/school days to go/)).not.toBeInTheDocument()
  })

  it('makes none of the dashboard reads: no hierarchy, years, terms, calendar or first records (S2-13)', async () => {
    renderPage(PERSONAS.orgAdmin)
    await screen.findByRole('region', { name: 'Set up in Academics' })
    expect(await screen.findByText('Once a day')).toBeInTheDocument()
    expect(svc.getSchoolConfiguration).toHaveBeenCalledTimes(1)
    expect(reads.hierarchy).not.toHaveBeenCalled()
    expect(reads.stats).not.toHaveBeenCalled()
    expect(reads.dates).not.toHaveBeenCalled()
    expect(svc.getAcademicYears).not.toHaveBeenCalled()
    expect(svc.getGradingPeriods).not.toHaveBeenCalled()
    expect(svc.getActivationRequirements).not.toHaveBeenCalled()
  })

  it('reads as groups, each value in words, with Not added where the school gave none', async () => {
    renderPage(PERSONAS.orgAdmin)
    for (const name of ['Identity', 'Address and contact', 'Contact on documents', 'Principal signature', 'School day', 'Attendance rules']) {
      expect(await screen.findByRole('heading', { name })).toBeInTheDocument()
    }
    const identity = screen.getByRole('region', { name: 'Identity' })
    expect(within(identity).getByText('Scoggins Middle School Pvt. Ltd.')).toBeInTheDocument()
    expect(within(identity).getByText('#0F766E')).toBeInTheDocument()
    expect(within(identity).queryByText(/accent/i)).not.toBeInTheDocument()
    const contact = screen.getByRole('region', { name: 'Address and contact' })
    expect(within(contact).getByText('Lazimpat, Kathmandu Ward 2, Kathmandu')).toBeInTheDocument()
    expect(within(contact).getByText('Not added')).toBeInTheDocument()
    expect(await screen.findByText('Once a day')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Change history/ })).toHaveAttribute('href', '/settings/audit')
  })

  it('says a configuration did not load, never that the day is not set or staff attendance is off', async () => {
    svc.getSchoolConfiguration.mockRejectedValue(new Error('500'))
    renderPage(PERSONAS.orgAdmin)
    const day = await screen.findByRole('region', { name: 'School day' })
    expect(await within(day).findByRole('button', { name: 'Didn’t load. Try again' })).toBeInTheDocument()
    expect(within(day).queryByText('Not set')).toBeNull()
    const attendance = screen.getByRole('region', { name: 'Attendance rules' })
    expect(within(attendance).queryByText('Off')).toBeNull()
    expect(within(attendance).queryByText('Not set')).toBeNull()
  })

  it('opens each group in a panel for an organization admin, and saves only what changed', async () => {
    renderPage(PERSONAS.orgAdmin)
    fireEvent.click(await screen.findByRole('button', { name: 'Edit address and contact' }))
    const panel = await screen.findByRole('dialog')
    fireEvent.change(within(panel).getByLabelText('Email'), { target: { value: 'office@alderridge.example' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(svc.updateSchool).toHaveBeenCalledWith('school-sm', { email: 'office@alderridge.example' }))
    expect(svc.updateSchoolConfiguration).not.toHaveBeenCalled()
  })

  it('offers one document colour and keeps the stored accent when it is saved', async () => {
    renderPage(PERSONAS.orgAdmin)
    fireEvent.click(await screen.findByRole('button', { name: 'Edit how documents show the school' }))
    const panel = await screen.findByRole('dialog')
    expect(within(panel).getAllByText('Document colour').length).toBeGreaterThan(0)
    expect(within(panel).queryByText('Accent')).not.toBeInTheDocument()
    fireEvent.change(within(panel).getByLabelText('Tagline'), { target: { value: 'Learning together' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(brand.mutate).toHaveBeenCalledTimes(1))
    expect(brand.mutate.mock.calls[0]![0]).toEqual({ tagline: 'Learning together' })
  })

  it('locks the school day while a year is open: no editor, and says why', async () => {
    renderPage(PERSONAS.orgAdmin, { yearId: 'y1', name: '2083-academic-year', status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' })
    const day = await screen.findByRole('region', { name: 'School day' })
    expect(await within(day).findByText('Locked while 2083 is open.')).toBeInTheDocument()
    expect(within(day).queryByRole('button', { name: 'Edit school day' })).not.toBeInTheDocument()
  })

  it('gives a principal the document editors only, and reads the rest', async () => {
    renderPage(PERSONAS.principal)
    expect(await screen.findByRole('button', { name: 'Edit how documents show the school' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit contact on documents' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit school details' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit address and contact' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Change attendance rules' })).not.toBeInTheDocument()
  })

  it('shows how far back Today checks attendance, and lets a principal change only that (R4B-4)', async () => {
    svc.getSchoolConfiguration.mockResolvedValue({ startTime: '10:00', endTime: '16:00', attendancePolicy: 'daily_presence', attendanceBacklogDays: 7 })
    svc.updateSchoolConfiguration.mockResolvedValue({})
    renderPage(PERSONAS.principal)
    const rules = await screen.findByRole('region', { name: 'Attendance rules' })
    expect(await within(rules).findByText('Last 7 school days')).toBeInTheDocument()
    expect(within(rules).queryByRole('button', { name: 'Change attendance rules' })).not.toBeInTheDocument()
    fireEvent.click(within(rules).getByRole('button', { name: 'Change how far back' }))
    const panel = await screen.findByRole('dialog')
    const days = within(panel).getByLabelText('School days to check')
    fireEvent.change(days, { target: { value: '31' } })
    expect(within(panel).getByRole('button', { name: 'Save' })).toBeDisabled()
    fireEvent.change(days, { target: { value: '10' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(svc.updateSchoolConfiguration).toHaveBeenCalledWith('school-sm', { attendanceBacklogDays: 10 }))
  })

  it("shows the server's default window when the school set none", async () => {
    renderPage(PERSONAS.orgAdmin)
    const rules = await screen.findByRole('region', { name: 'Attendance rules' })
    expect(await within(rules).findByText('Last 5 school days')).toBeInTheDocument()
  })

  it('reads no branding, and shows none of its groups, for someone who may not view it', async () => {
    access.branding = false
    renderPage(PERSONAS.principal)
    await screen.findByRole('heading', { name: 'Identity' })
    expect(brand.read).not.toHaveBeenCalledWith('school-sm')
    expect(screen.queryByRole('heading', { name: 'Contact on documents' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Receipt preview' })).not.toBeInTheDocument()
  })

  it('shows the sample receipt in a dialog, in the document colour', async () => {
    renderPage(PERSONAS.orgAdmin)
    fireEvent.click(await screen.findByRole('button', { name: 'Receipt preview' }))
    const dialog = await screen.findByRole('dialog', { name: 'Receipt preview' })
    expect(within(dialog).getByText('Scoggins Middle School Pvt. Ltd.')).toBeInTheDocument()
  })

  it('links the school year, grades and rooms to Academics, naming the year from the cache (S2-12, S2-13)', async () => {
    renderPage(PERSONAS.orgAdmin, { yearId: 'y1', name: '2083-academic-year', startDate: '2026-04-14', endDate: '2027-04-13' })
    const setUp = await screen.findByRole('region', { name: 'Set up in Academics' })
    expect(within(setUp).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/academics/setup/year', '/academics/setup/classes', '/academics/setup/rooms', '/settings?view=grading'])
    expect(within(setUp).getByText('2083 · opens the year planner')).toBeInTheDocument()
    expect(within(setUp).queryByText(/academic-year/)).not.toBeInTheDocument()
    expect(document.querySelector('a[href^="/settings/school/year"]')).toBeNull()
  })

  it('gives no school year row, and no setup Next, without edit scheduling (S2-12)', async () => {
    access.scheduling = false
    svc.getSchool.mockResolvedValue(SCHOOL('setup'))
    renderPage(PERSONAS.orgAdmin)
    const ready = await screen.findByRole('region', { name: 'Get it ready' })
    await within(ready).findByText('1 of 5 done. Finish these, then open the school.')
    expect(within(ready).queryByRole('link')).not.toBeInTheDocument()
    const setUp = screen.getByRole('region', { name: 'Set up in Academics' })
    expect(within(setUp).queryByText('School year')).not.toBeInTheDocument()
  })

  it('offers an open school Pause, Make inactive and Close, and no Delete', async () => {
    renderPage(PERSONAS.orgAdmin)
    const careful = await screen.findByRole('region', { name: 'Pause or close this school' })
    const buttons = within(careful).getAllByRole('button').map((b) => b.textContent)
    expect(buttons).toEqual(['Suspend', 'Make inactive', 'Close for good', 'Archive'])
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

  it('deletes a school still setting up only after showing what the dry run would remove (R4B-8)', async () => {
    svc.getSchool.mockResolvedValue(SCHOOL('setup'))
    svc.previewSchoolDelete.mockResolvedValue({ dryRun: true, counts: { identity: 4, roleAssignments: 2, academics: 37, finance: 0, s3Objects: 1 } })
    svc.purgeSchool.mockResolvedValue({ dryRun: false, deleted: true, counts: { identity: 4, roleAssignments: 2, academics: 37, finance: 0, s3Objects: 1 } })
    renderPage(PERSONAS.orgAdmin)
    fireEvent.click(await screen.findByRole('button', { name: 'Delete this school' }))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('Academic records')).toBeInTheDocument()
    expect(within(dialog).getByText('37')).toBeInTheDocument()
    expect(svc.previewSchoolDelete).toHaveBeenCalledWith('school-sm')
    expect(svc.purgeSchool).not.toHaveBeenCalled()
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Scoggins Middle School' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove for good' }))
    await waitFor(() => expect(svc.purgeSchool).toHaveBeenCalledWith('school-sm'))
    expect(svc.deleteSchool).not.toHaveBeenCalled()
  })

  it('offers no delete when the dry run fails', async () => {
    svc.getSchool.mockResolvedValue(SCHOOL('setup'))
    svc.previewSchoolDelete.mockRejectedValue(Object.assign(new Error('409'), { status: 409, code: 'SCHOOL_PURGE_REQUIRES_SETUP' }))
    renderPage(PERSONAS.orgAdmin)
    fireEvent.click(await screen.findByRole('button', { name: 'Delete this school' }))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText(/can't be deleted now/)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Remove for good' })).toBeDisabled()
  })

  it('offers an archived school Restore, in words for it', async () => {
    svc.getSchool.mockResolvedValue(SCHOOL('archived'))
    renderPage(PERSONAS.orgAdmin)
    const careful = await screen.findByRole('region', { name: 'Pause or close this school' })
    expect(within(careful).getAllByRole('button').map((b) => b.textContent)).toEqual(['Restore'])
    fireEvent.click(within(careful).getByRole('button', { name: 'Restore' }))
    expect(await screen.findByRole('dialog', { name: 'Restore Scoggins Middle School?' })).toBeInTheDocument()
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
    await waitFor(() => expect(svc.transitionSchoolStatus).toHaveBeenCalledWith('school-sm', 'active'))
  })

  it('says so when the person may not view the school’s settings, and reads nothing', async () => {
    access.view = false
    renderPage(PERSONAS.teacher)
    expect(await screen.findByText(/You don't have access to this school's settings/)).toBeInTheDocument()
    expect(svc.getSchool).not.toHaveBeenCalled()
  })

  it('gives a principal no status actions and no Change history', async () => {
    renderPage(PERSONAS.principal)
    await screen.findByRole('region', { name: 'Identity' })
    expect(screen.queryByText('Change history')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Pause or close this school' })).not.toBeInTheDocument()
  })
})
