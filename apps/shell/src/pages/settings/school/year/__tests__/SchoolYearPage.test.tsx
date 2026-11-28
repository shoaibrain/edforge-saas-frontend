/// <reference types="@testing-library/jest-dom" />
/**
 * School year page (/settings/school/year, SS17): one test per step section
 * plus the page frame. `t` echoes the key (and its options), so every
 * assertion is on roles, keys and data — none on English copy, except the
 * day editor's own "Save Changes" button (that panel isn't translated yet).
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ABACContext } from '@edforge/abac'
import type { UserIdentity } from '@edforge/types'

const tKey = (key: string, options?: Record<string, unknown>) => {
  const rest = options ? Object.fromEntries(Object.entries(options).filter(([k]) => k !== 'defaultValue')) : {}
  return Object.keys(rest).length ? `${key} ${JSON.stringify(rest)}` : key
}
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: tKey, i18n: { language: 'en' } }),
}))

const mockGetAcademicYears = vi.fn()
const mockGetGradingPeriods = vi.fn()
vi.mock('@/services/tenant.service', () => ({
  tenantService: {
    getAcademicYears: (...a: unknown[]) => mockGetAcademicYears(...a),
    getGradingPeriods: (...a: unknown[]) => mockGetGradingPeriods(...a),
    getSchool: () => Promise.resolve({ id: 'school-1', name: 'Hill School', status: 'active', calendarSystem: 'bikram_sambat' }),
    getSchoolConfiguration: () => Promise.resolve({}),
    setCurrentAcademicYear: vi.fn(),
    createAcademicYear: vi.fn(),
    updateAcademicYear: vi.fn(),
    updateAcademicYearStatus: vi.fn(),
    createGradingPeriods: vi.fn(),
  },
}))
vi.mock('@/services/calendar.service', () => ({ getCalendarDates: () => Promise.resolve({ items: [] }) }))

const state = {
  sessions: [] as unknown[],
  totalDays: 0,
  dates: [] as unknown[],
  bells: [] as unknown[],
}
const mockUpdateDate = vi.fn()
vi.mock('@/hooks/useCalendar', () => ({
  calendarKeys: { dates: (id: string) => ['calendar', 'dates', id] },
  useAcademicSessions: () => ({ data: { items: state.sessions } }),
  useCalendarStats: () => ({ data: { totalDays: state.totalDays, instructionalDays: 0, holidays: 0 } }),
  useCalendarDates: () => ({ data: { items: state.dates } }),
  useUpdateCalendarDate: () => ({ mutate: mockUpdateDate, isPending: false }),
  useGenerateCalendar: () => ({ mutate: vi.fn(), isPending: false }),
  useLocaleHolidays: () => ({ data: [] }),
  useCreateAcademicSession: () => ({ mutate: vi.fn(), isPending: false }),
  useUpdateTerm: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteTerm: () => ({ mutate: vi.fn(), isPending: false }),
  useRetireGradingPeriod: () => ({ mutate: vi.fn(), isPending: false }),
  useHolidays: () => ({ data: [] }),
  useCreateHoliday: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
  useDeleteHoliday: () => ({ mutate: vi.fn(), isPending: false }),
  useHolidaySeeds: () => ({ data: undefined, isPending: true }),
}))
vi.mock('@/hooks/useBellSchedules', () => ({
  useBellSchedules: () => ({ data: { items: state.bells } }),
  useCreateBellSchedule: () => ({ mutate: vi.fn(), isPending: false }),
  useApplyBellSchedulePreset: () => ({ mutate: vi.fn(), isPending: false }),
  useUpdateBellSchedule: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteBellSchedule: () => ({ mutate: vi.fn(), isPending: false }),
  useSetDefaultBellSchedule: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('@/hooks/useClassPeriods', () => ({
  useClassPeriods: () => ({ data: { items: [] } }),
  useCreateClassPeriod: () => ({ mutate: vi.fn(), isPending: false }),
  useUpdateClassPeriod: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteClassPeriod: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('@/hooks/useLocaleDefaults', () => ({
  useLocaleDefaults: () => ({
    calendarSystem: 'gregorian',
    isNepal: false,
    weekendDays: ['saturday'],
    schoolDays: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
    schoolDayIndices: [0, 1, 2, 3, 4, 5],
    weekendHint: '',
    regional: null,
  }),
}))
vi.mock('@/components/year-end/CloseYearButton', () => ({ CloseYearButton: () => null }))
vi.mock('@/components/calendar/BlocksPanel', () => ({ BlocksPanel: () => null }))
vi.mock('@/components/settings/academic-setup/HolidaysPanel', () => ({ HolidaysPanel: () => null }))
// The multi-day dialog is its own component; here it only has to open.
vi.mock('@/components/calendar/BlockDrawer', () => ({
  BlockDrawer: ({ open }: { open: boolean }) => (open ? <div role="dialog" aria-label="multi-day dialog" /> : null),
}))
vi.mock('@/lib/shell-context', () => ({
  useActiveSchool: () => ({ activeSchoolId: 'school-1' }),
  useTenant: () => ({ archetype: null, country: null }),
  useShell: () => ({ workspaceIsLocked: true, workspaceLockKnown: true, workspaceSettings: null }),
}))
const auth = { user: null as UserIdentity | null }
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (select: (s: typeof auth) => unknown) => select(auth) }))
const router = { search: {} as Record<string, unknown>, navigate: vi.fn() }
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSearch: () => router.search,
  useNavigate: () => router.navigate,
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import SchoolYearPage from '..'
import { SchoolYearSetup } from '../SchoolYearSetup'

const ADMIN: UserIdentity = { id: 'u-a', email: 'a@school.example', name: 'A', globalRole: 'TenantAdmin', tenantId: 't-1', assignments: {} }

function year(overrides: Record<string, unknown> = {}) {
  return { id: 'y1', yearId: 'y1', name: '2032-academic-year', startDate: '2032-01-01', endDate: '2032-12-31', status: 'active', isCurrent: true, ...overrides }
}

function client(years: unknown[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  queryClient.setQueryData(['academicYears', 'school-1'], years)
  mockGetAcademicYears.mockResolvedValue(years)
  mockGetGradingPeriods.mockResolvedValue([])
  return queryClient
}

function renderSetup(step: string, years: unknown[] = [year()], { isAdmin = true, calendarSystem = 'gregorian' } = {}) {
  return render(
    <QueryClientProvider client={client(years)}>
      <ABACContext.Provider value={{ user: ADMIN, activeSchoolId: 'school-1' }}>
        <SchoolYearSetup
          schoolId="school-1"
          school={{ id: 'school-1', tenantId: 't-1', name: 'Hill School', code: 'HS', status: 'active', isActive: true, calendarSystem } as never}
          isAdmin={isAdmin}
          step={step}
        />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  state.sessions = []
  state.totalDays = 0
  state.dates = []
  state.bells = []
  router.search = {}
  auth.user = null
})

describe('School year page', () => {
  it('names the year, never its slug, lists four steps in words and keeps the chosen step in the URL', async () => {
    auth.user = ADMIN
    const queryClient = client([year({ name: '2083-academic-year', startDate: '2026-04-14', endDate: '2027-04-13' })])
    render(
      <QueryClientProvider client={queryClient}>
        <ABACContext.Provider value={{ user: ADMIN, activeSchoolId: 'school-1' }}>
          <SchoolYearPage />
        </ABACContext.Provider>
      </QueryClientProvider>,
    )

    const strip = await screen.findByTestId('year-strip')
    expect(strip).toHaveAttribute('aria-label', 'schoolYearPage.yearTitle {"year":"2083"}')
    expect(document.body.textContent).not.toMatch(/academic-year/)

    const nav = screen.getByRole('navigation', { name: 'schoolYearPage.stepsLabel' })
    const steps = within(nav).getAllByRole('button')
    expect(steps.map((b) => b.getAttribute('data-step'))).toEqual(['dates', 'terms', 'holidays', 'day'])
    // A year exists, no terms yet: the page opens on terms, the first step not done.
    expect(within(nav).getByRole('button', { current: 'step' })).toHaveAttribute('data-step', 'terms')
    expect(screen.getByTestId('step-state-dates')).toHaveTextContent('schoolYearPage.state.done')
    expect(screen.getByTestId('step-state-dates').className).toContain('--crayon-teal-soft')
    expect(screen.getByTestId('step-state-terms')).toHaveTextContent('schoolYearPage.state.todo')
    expect(screen.getByTestId('step-state-terms').className).toContain('--crayon-gold-soft')

    fireEvent.click(steps[2])
    expect(router.navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/settings/school/year', search: { step: 'holidays' } }))
  })
})

describe('Year dates step', () => {
  it('lists the years and opens the create-year modal from "Plan next year"', () => {
    renderSetup('dates')
    expect(screen.getByRole('heading', { name: 'schoolYearPage.steps.dates' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'academicSetup.yearModal.createTitle' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'schoolYearPage.switcher.planNext' }))
    expect(screen.getByRole('heading', { name: 'academicSetup.yearModal.createTitle' })).toBeInTheDocument()
  })
})

describe('Terms and exam weeks step', () => {
  it('gives each term its own crayon, in date order', () => {
    state.sessions = [
      { academicSessionId: 's2', sessionName: 'Second Term', beginDate: '2032-07-01', endDate: '2032-12-31', termDescriptor: 'second_quarter' },
      { academicSessionId: 's1', sessionName: 'First Term', beginDate: '2032-01-01', endDate: '2032-06-30', termDescriptor: 'first_quarter' },
    ]
    const { container } = renderSetup('terms')
    expect(screen.getByRole('heading', { name: 'schoolYearPage.steps.terms' })).toBeInTheDocument()
    const rows = [...container.querySelectorAll('[data-term-color]')]
    expect(rows.map((r) => r.getAttribute('data-term-color'))).toEqual(['blue', 'teal'])
    expect(rows[1]).toHaveTextContent('First Term')
    expect(rows[1].className).toContain('--crayon-teal')
  })
})

describe('Holidays and events step', () => {
  it('shows the month, adds a holiday or event, changes a picked day and offers Rebuild to admins', async () => {
    state.totalDays = 366
    state.dates = [{ date: '2032-01-05', isInstructionalDay: true, calendarEvents: [{ eventType: 'instructional_day' }] }]
    const { container } = renderSetup('holidays')

    expect(screen.getByRole('heading', { name: 'schoolYearPage.steps.holidays' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: /^calendar\.month\.gridLabel/ })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'schoolYearPage.holidays.add' }))
    expect(screen.getByRole('dialog', { name: 'multi-day dialog' })).toBeInTheDocument()

    expect(screen.getByText('schoolYearPage.holidays.pickDay')).toBeInTheDocument()
    fireEvent.click(container.querySelector('[data-day="2032-01-05"]')!)
    fireEvent.click(screen.getByRole('button', { name: /^schoolYearPage\.holidays\.changeDay/ }))
    // The day editor opens on that day (its Save waits for a change).
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeDisabled()
    expect(mockUpdateDate).not.toHaveBeenCalled()

    fireEvent.click(await screen.findByRole('button', { name: 'schoolProfile.careful.rebuild' }))
    expect(await screen.findByRole('dialog', { name: /^schoolProfile\.careful\.confirmTitle/ })).toBeInTheDocument()
    expect(screen.getByText('schoolProfile.careful.confirmBody {"count":366}')).toBeInTheDocument()
  })

  it('hides Rebuild from people who are not organization admins, and on a year that is not open', async () => {
    state.totalDays = 366
    renderSetup('holidays', [year()], { isAdmin: false })
    await waitFor(() => expect(screen.getByRole('button', { name: 'schoolYearPage.holidays.add' })).toBeInTheDocument())
    expect(screen.queryByRole('button', { name: 'schoolProfile.careful.rebuild' })).toBeNull()
    cleanup()
    renderSetup('holidays', [year({ status: 'planning', isCurrent: false })])
    expect(screen.queryByRole('button', { name: 'schoolProfile.careful.rebuild' })).toBeNull()
  })
})

describe('A school day step', () => {
  it('shows the bell schedules and the templates to start from', () => {
    renderSetup('day')
    expect(screen.getByRole('heading', { name: 'schoolYearPage.steps.day' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'academicSetup.actions.applyTemplate' }).length).toBe(2)
  })
})
