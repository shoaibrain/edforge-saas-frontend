/**
 * `/schools` on phones (#717 plan A2 T2, T2b): the hub for an admin with 2+
 * schools, with each school's figures read through one gate of four for at
 * most ten schools; Your school with one; Settings › Organization on desktop.
 */
import type * as OwedModule from '../../../../../../../packages/finance-services/src/utils/owed'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import type { School } from '@edforge/types'
import { schoolRow } from '@/test/personas'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'

const navigate = vi.hoisted(() => vi.fn())
const choose = vi.hoisted(() => vi.fn())
const calls = vi.hoisted(() => ({ inFlight: 0, max: 0, total: 0, schools: new Set<string>() }))
const state = vi.hoisted(() => ({
  schools: [] as School[],
  isTenantAdmin: true,
  isLoading: false,
  layout: 'phone-portrait' as string,
  canSeeMoney: true,
  /** School ids whose classes are all marked. */
  done: new Set<string>(),
  moneyYears: [] as Array<string | undefined>,
}))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Navigate: ({ to }: { to: string }) => <p data-testid="redirect">{to}</p>,
}))
vi.mock('../../../../hooks/useShellLayout', () => ({ useShellLayout: () => state.layout }))
vi.mock('../../../../lib/shell-context', () => ({
  useSettings: () => ({ timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', currency: 'NPR', locale: 'en-US' }),
}))
vi.mock('@edforge/abac', () => ({ useCanAccess: () => state.canSeeMoney }))
vi.mock('../../../../hooks/useSchoolChoices', () => ({
  useSchoolChoices: () => ({
    schools: state.schools,
    activeSchool: state.schools[0],
    activeSchoolId: state.schools[0]?.id ?? null,
    isTenantAdmin: state.isTenantAdmin,
    isLoading: state.isLoading,
    isTransitioning: false,
    choose,
  }),
}))
vi.mock('../../../../hooks/useHomeData', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useShortMoney: () => (amount: number) => `NPR ${amount}`,
}))

async function counted<T>(schoolId: string, value: T): Promise<T> {
  calls.inFlight++
  calls.total++
  calls.schools.add(schoolId)
  calls.max = Math.max(calls.max, calls.inFlight)
  await new Promise((resolve) => setTimeout(resolve, 2))
  calls.inFlight--
  return value
}

vi.mock('../../../../services/home.service', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getCurrentAcademicYear: (id: string) => counted(id, { yearId: `year-${id}`, name: '2083', startDate: '', endDate: '', status: 'active' }),
  getAttendanceOverview: (id: string) =>
    counted(id, {
      isInstructionalDay: true,
      todaySummary: { date: '', totalStudents: 100, totalRecorded: 80, present: 0, absent: 0, late: 0, excused: 0, attendanceRate: 74.4 },
      sectionCompletion: {
        totalSections: 2,
        sectionsWithAttendance: 1,
        sections: [
          { sectionId: 'a', sectionNumber: '1', courseName: 'Class 1', studentCount: 40, recordedCount: 40, isComplete: true },
          { sectionId: 'b', sectionNumber: '1', courseName: 'Class 2', studentCount: 40, recordedCount: 0, isComplete: state.done.has(id) },
        ],
      },
    }),
  getYearClassrooms: (id: string) => counted(id, [{ sectionId: 'a' }, { sectionId: 'b' }]),
  getAttendanceTrend: (id: string) => counted(id, [90, 91, 92].map((attendanceRate) => ({ date: '', attendanceRate }))),
}))
vi.mock('@edforge/finance-services', async () => ({
  ...(await vi.importActual<typeof OwedModule>('../../../../../../../packages/finance-services/src/utils/owed')),
  paymentKeys: { dashboard: (schoolId: string, params?: unknown) => ['payments', 'dashboard', schoolId, params] },
  // The year's money (S3-08): not due + late = outstanding, so the owed model has figures.
  getDashboardSummary: (id: string, params?: { academicYear?: string }) => {
    state.moneyYears.push(params?.academicYear)
    return counted(id, {
      totalCollected: 1460000,
      totalInvoiced: 2150000,
      outstanding: 690000,
      agingReport: [
        { label: 'Current', minDays: 0, maxDays: 0, count: 20, amount: 600000 },
        { label: '1-30', minDays: 1, maxDays: 30, count: 3, amount: 90000 },
      ],
    })
  },
}))
vi.mock('../../../../services/tenant.service', () => ({
  tenantService: {
    getActivationRequirements: () =>
      Promise.resolve({
        archetype: 'PABSON',
        canActivate: false,
        requirements: Array.from({ length: 7 }, (_, i) => ({ key: `r${i}`, label: '', required: 1, current: 1, met: i < 5 })),
      }),
  },
}))

import SchoolsPage from '../../../../pages/SchoolsPage'

function school(i: number, overrides: Partial<School> = {}): School {
  return schoolRow('scoggins', { id: `school-${String(i).padStart(2, '0')}`, name: `School ${String(i).padStart(2, '0')}`, code: `S${i}`, ...overrides })
}

function show() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <SchoolsPage />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  setPhone()
  vi.clearAllMocks()
  Object.assign(calls, { inFlight: 0, max: 0, total: 0, schools: new Set<string>() })
  state.schools = [school(1), school(2), school(3)]
  state.isTenantAdmin = true
  state.isLoading = false
  state.layout = 'phone-portrait'
  state.canSeeMoney = true
  state.done = new Set()
  state.moneyYears = []
})

afterEach(() => resetViewport())

describe('Schools hub (T2)', () => {
  it('lists each school with today’s attendance, the week and fees collected of billed in words', async () => {
    show()
    const list = screen.getByRole('region', { name: 'Schools' })
    const row = within(list).getByRole('link', { name: /School 01/ })
    await waitFor(() => expect(within(row).getByText('1 of 2 · 93.0%')).toBeInTheDocument())
    // Paid so far by value (68 %), and late from the owed model, for this school year only.
    expect(await within(row).findByText('NPR 1460000 of NPR 2150000 · 68% paid · NPR 90000 late')).toBeInTheDocument()
    expect(state.moneyYears.every((y) => y === '2083')).toBe(true)
    expect(within(row).getByRole('img', { name: 'Attendance this week' })).toBeInTheDocument()
    expect(within(row).getByText('1 class not marked yet')).toBeInTheDocument()
    expect(row.textContent).not.toMatch(/fees|%\s*fees/)
  })

  it('reads every school’s figures through one gate: never more than four at once', async () => {
    state.schools = Array.from({ length: 10 }, (_, i) => school(i + 1))
    show()
    await waitFor(() => expect(calls.total).toBe(50), { timeout: 4000 })
    expect(calls.max).toBeLessThanOrEqual(4)
    expect(calls.max).toBeGreaterThan(1)
  })

  it('figures for the first ten schools only, then Show all; the rest make no reads', async () => {
    state.schools = Array.from({ length: 12 }, (_, i) => school(i + 1))
    show()
    const list = screen.getByRole('region', { name: 'Schools' })
    expect(within(list).getAllByRole('link')).toHaveLength(10)
    await waitFor(() => expect(calls.total).toBe(50), { timeout: 4000 })
    expect(calls.schools.has('school-11')).toBe(false)
    expect(calls.schools.has('school-12')).toBe(false)
    expect(screen.getByText("Today's figures show for the first 10 schools.")).toBeInTheDocument()
    fireEvent.click(within(list).getByRole('button', { name: 'Show all 12 schools' }))
    expect(within(list).getAllByRole('link')).toHaveLength(12)
    expect(within(within(list).getByRole('link', { name: /School 12/ })).queryByText(/of 2/)).not.toBeInTheDocument()
  })

  it('says how the schools are doing once every school has answered, and puts the ones that need you first', async () => {
    state.done = new Set(['school-01', 'school-02'])
    show()
    await waitFor(() => expect(screen.getByText('2 of 3 schools marked · 93.0% present')).toBeInTheDocument())
    const names = within(screen.getByRole('region', { name: 'Schools' }))
      .getAllByRole('link')
      .map((a) => a.textContent?.match(/School \d{2}/)?.[0])
    expect(names).toEqual(['School 03', 'School 01', 'School 02'])
  })

  it('leaves money out without billing access, and makes no finance read', async () => {
    state.canSeeMoney = false
    show()
    await waitFor(() => expect(calls.total).toBe(12))
    expect(screen.queryByText(/NPR/)).not.toBeInTheDocument()
  })

  it('folds schools still setting up into one row and offers the organization’s actions', () => {
    state.schools = [school(1), school(2), school(3, { status: 'setup', name: 'Sunrise English' })]
    show()
    const setup = screen.getByRole('link', { name: /1 school still setting up/ })
    expect(setup).toHaveAttribute('href', '/settings/organization')
    expect(setup).toHaveTextContent('Sunrise English')
    const org = screen.getByRole('region', { name: 'Run your organization' })
    expect(within(org).getByRole('link', { name: 'Add a school' })).toHaveAttribute('href', '/settings/organization/schools/new')
    expect(within(org).queryByText('Coming')).not.toBeInTheDocument()
  })

  it('a tap makes the school active and opens its Academics', () => {
    show()
    fireEvent.click(screen.getByRole('link', { name: /School 02/ }))
    expect(choose).toHaveBeenCalledWith('school-02')
    expect(navigate).toHaveBeenCalledWith({ href: '/academics' })
  })

  it('finds a school by name', async () => {
    show()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } })
    expect(await screen.findByText('No school matches “zzz”')).toBeInTheDocument()
  })
})

describe('/schools routing', () => {
  it('desktop goes to Settings › Organization and reads nothing', () => {
    setDesktop()
    state.layout = 'desktop'
    show()
    expect(screen.getByTestId('redirect')).toHaveTextContent('/settings/organization')
    expect(calls.total).toBe(0)
  })

  it('someone who is not an organization admin goes back to Today', () => {
    state.isTenantAdmin = false
    show()
    expect(screen.getByTestId('redirect')).toHaveTextContent('/home')
  })

  it('a one-school admin gets Your school (T2b): set-up, a second branch, School settings', async () => {
    state.schools = [school(1)]
    show()
    expect(await screen.findByRole('link', { name: /5 of 7 set up/ })).toHaveAttribute('href', '/settings/school')
    expect(screen.getByRole('link', { name: /Running a second branch\?/ })).toHaveAttribute('href', '/settings/organization/schools/new')
    expect(screen.getByRole('link', { name: 'School settings' })).toHaveAttribute('href', '/settings/school')
    expect(screen.getByRole('link', { name: 'Today' })).toHaveAttribute('href', '/home')
    expect(calls.total).toBe(0)
  })
})
