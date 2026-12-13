/**
 * The School profile on a phone (G3, C-04): a focused screen with its own
 * back bar; no counts; "Get it ready" while setting up; the profile's groups
 * as rows, each edited in a sheet that sends only what changed.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { UserIdentity } from '@edforge/types'
import type * as DateUtils from '@edforge/date-utils'
import { initI18n } from '@edforge/i18n'
import { PERSONAS } from '@/test/personas'
import { resetViewport, setPhone } from '../../../../../../../test-utils/phone'

const state = vi.hoisted(() => ({ user: null as UserIdentity | null, navigate: vi.fn(), hierarchy: undefined as unknown }))
const access = vi.hoisted(() => ({ scheduling: true }))
vi.mock('@edforge/abac', () => ({ usePermission: (_action: string, resource: string) => (resource === 'scheduling' ? access.scheduling : true) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => state.navigate,
  useLocation: (o?: { select?: (l: { hash: string }) => unknown }) => (o?.select ? o.select({ hash: '' }) : { hash: '' }),
}))
vi.mock('@edforge/identity-services', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useSchoolBranding: (id?: string) => ({ data: id ? { branding: null, urls: {} } : undefined }),
  useUpdateBranding: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('@edforge/date-utils', async (original) => ({ ...(await original<typeof DateUtils>()), schoolToday: () => '2026-11-30' }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (s: (x: unknown) => unknown) => s({ user: state.user }) }))
vi.mock('@/lib/shell-context', () => ({
  useActiveSchool: () => ({ activeSchoolId: 'school-sm' }),
  useTenant: () => ({ archetype: 'PABSON' }),
  useShell: () => ({ resolvedSettings: { currency: 'NPR', numberFormat: 'south_asian' } }),
  useWorkspaceSettings: () => undefined,
}))
vi.mock('@/hooks/useEducationOrgs', () => ({
  edOrgKeys: { hierarchy: () => ['h'], leas: () => ['l'] },
  useOrganizationHierarchy: () => ({ data: state.hierarchy }),
  useLocalEducationAgencies: () => ({ data: [] }),
}))
vi.mock('@/hooks/useCalendar', () => ({ calendarKeys: { dates: (id: string) => ['calendar', 'dates', id] }, useCalendarStats: () => ({ data: { instructionalDaysRemaining: 103 } }) }))
vi.mock('@/services/calendar.service', () => ({ getCalendarDates: vi.fn().mockResolvedValue({ items: [] }) }))

const svc = vi.hoisted(() => ({
  getSchool: vi.fn(),
  getAcademicYears: vi.fn(),
  getGradingPeriods: vi.fn(),
  getActivationRequirements: vi.fn(),
  getSchoolConfiguration: vi.fn(),
  updateSchool: vi.fn(),
  transitionSchoolStatus: vi.fn(),
  deleteSchool: vi.fn(),
}))
vi.mock('@/services/tenant.service', () => ({ tenantService: svc }))

import SchoolOverviewPage from '../../school/overview'

const SCHOOL = {
  id: 'school-sm',
  name: 'Hillside Secondary English Boarding School',
  shortName: 'Hillside School',
  code: '305101',
  status: 'active',
  calendarSystem: 'bikram_sambat',
  email: 'office@hillside.example',
  address: { municipality: 'Lalitpur', district: 'Lalitpur', street1: 'Jawalakhel' },
  enabledGradeLevels: ['1', '2', '3'],
}

function renderPage(_page: 'overview', user: UserIdentity = PERSONAS.orgAdmin) {
  state.user = user
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <SchoolOverviewPage />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  state.hierarchy = undefined
  svc.getSchool.mockResolvedValue(SCHOOL)
  svc.getAcademicYears.mockResolvedValue([{ yearId: 'y1', name: '2083', status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }])
  svc.getGradingPeriods.mockResolvedValue([
    { id: 'p1', name: 'First term', sequence: 1, startDate: '2026-04-14', endDate: '2026-07-15' },
    { id: 'p2', name: 'Second term', sequence: 2, startDate: '2026-07-16', endDate: '2026-10-15' },
    { id: 'p3', name: 'Third term', sequence: 3, startDate: '2026-10-16', endDate: '2027-01-13' },
    { id: 'p4', name: 'Fourth term', sequence: 4, startDate: '2027-01-14', endDate: '2027-04-13' },
  ])
  svc.getSchoolConfiguration.mockResolvedValue({ schoolDays: [0, 1, 2, 3, 4, 5], startTime: '10:00', endTime: '16:00', periodDuration: 45, attendancePolicy: 'daily_presence' })
  svc.getActivationRequirements.mockResolvedValue({ canActivate: false, requirements: [{ key: 'current_academic_year', met: true }, { key: 'grading_periods', met: false }] })
  svc.updateSchool.mockResolvedValue({})
  setPhone()
})

afterEach(() => resetViewport())

describe('School page — phone (G3)', () => {
  it('shows the full name beside the monogram, the status in words, and no counts it does not know', async () => {
    renderPage('overview')
    expect(await screen.findByRole('heading', { level: 1, name: SCHOOL.name })).toBeInTheDocument()
    expect(screen.getByText('Open')).toBeInTheDocument()
    expect(screen.getByText(/Code 305101/)).toBeInTheDocument()
    expect(screen.queryByText('Students')).not.toBeInTheDocument()
    expect(screen.queryByText('—')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings')
  })

  it('shows no counts and no year meter, even when the hierarchy has counts (S2-13)', async () => {
    state.hierarchy = { sea: null, educationServiceCenters: [], unassigned: [{ id: 'school-sm', name: SCHOOL.name, type: 'school', status: 'Active', studentCount: 412, staffCount: 38, children: [] }] }
    renderPage('overview')
    await screen.findByRole('heading', { level: 1, name: SCHOOL.name })
    expect(screen.queryByText('412')).not.toBeInTheDocument()
    expect(screen.queryByText(/school days to go/)).not.toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /Term/ })).not.toBeInTheDocument()
  })

  it('links the school year, grades and rooms to Academics (S2-12, S2-13)', async () => {
    renderPage('overview')
    const year = await screen.findByRole('link', { name: /School year/ })
    expect(year).toHaveAttribute('href', '/academics/setup/year')
    expect(year).toHaveTextContent('Academics')
    expect(screen.getByRole('link', { name: /Grades and classes/ })).toHaveAttribute('href', '/academics/setup/classes')
    expect(screen.getByRole('link', { name: /Rooms and departments/ })).toHaveAttribute('href', '/academics/setup/rooms')
    fireEvent.click(year)
    expect(state.navigate).toHaveBeenCalledWith({ to: '/academics/setup/year', search: {} })
  })

  it('has no school year row for someone who may not change the schedule (S2-12)', async () => {
    access.scheduling = false
    renderPage('overview')
    expect(await screen.findByRole('link', { name: /Grades and classes/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /School year/ })).not.toBeInTheDocument()
    access.scheduling = true
  })

  it('says Not added for a missing phone, and never makes one up', async () => {
    renderPage('overview')
    const contact = await screen.findByRole('region', { name: 'Address and contact' })
    expect(within(contact).getByText('Not added')).toBeInTheDocument()
    expect(within(contact).getByText('office@hillside.example')).toBeInTheDocument()
  })

  it('a school setting up shows "Get it ready"', async () => {
    svc.getSchool.mockResolvedValue({ ...SCHOOL, status: 'setup' })
    renderPage('overview')
    expect(await screen.findByRole('heading', { name: 'Get it ready' })).toBeInTheDocument()
  })

  it('Pause or close lists the allowed moves for an organization admin only', async () => {
    renderPage('overview')
    fireEvent.click(await screen.findByRole('button', { name: 'Pause or close this school' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getAllByRole('button').length).toBeGreaterThan(1)
  })

  it('a principal gets no Pause or close row', async () => {
    renderPage('overview', PERSONAS.principal)
    await screen.findByRole('heading', { level: 1, name: SCHOOL.name })
    expect(screen.queryByRole('button', { name: 'Pause or close this school' })).not.toBeInTheDocument()
  })

  it('a school that cannot be read says so', async () => {
    svc.getSchool.mockRejectedValue(new Error('nope'))
    renderPage('overview')
    expect(await screen.findByText(/couldn't be found/)).toBeInTheDocument()
  })
})

describe('School profile groups — phone (C-04)', () => {
  it('reads the details as grouped rows, with no form on the page', async () => {
    renderPage('overview')
    const identity = await screen.findByRole('region', { name: 'Identity' })
    expect(within(identity).getByText('Hillside School')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('edits the school details in a sheet and saves only the changed short name', async () => {
    renderPage('overview')
    fireEvent.click(await screen.findByRole('button', { name: 'Edit school details' }))
    const sheet = await screen.findByRole('dialog')
    fireEvent.change(within(sheet).getByLabelText(/Short name/), { target: { value: 'Hillside' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(svc.updateSchool).toHaveBeenCalledWith('school-sm', { shortName: 'Hillside' }))
  })

  it('leaves the school days to the year planner (SY-05, S2-11)', async () => {
    renderPage('overview')
    const day = await screen.findByRole('region', { name: 'School day' })
    expect(within(day).getByText('Starts')).toBeInTheDocument()
    expect(screen.queryByText('Open on')).not.toBeInTheDocument()
  })

  it('a principal reads the details but gets no school details editor', async () => {
    renderPage('overview', PERSONAS.principal)
    await screen.findByRole('region', { name: 'Identity' })
    expect(screen.queryByRole('button', { name: 'Edit school details' })).not.toBeInTheDocument()
  })
})
