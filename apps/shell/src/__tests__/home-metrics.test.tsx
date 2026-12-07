/**
 * Home KPI band (/home, administrator): one server source and one label per
 * tile, mocked at the apiGet boundary.
 * - Enrolled this year ← dashboard/overview enrollment.totalEnrolled
 *   (the year's enrollment summary when the overview fails).
 * - Active classrooms ← dashboard/overview activeSectionsCount, never a list.
 * - Today's attendance ← attendance/overview over the year's open classrooms
 *   (the Classrooms set, not its old homeroom rows): classrooms taken, and the
 *   share present among the students marked once someone is marked.
 * - Owed now ← the owed model (`owedSummary`) of the year's dashboard summary,
 *   the figure Finance's overview, Student accounts and Invoices show and the
 *   financial overview card repeats; student-accounts/summary (every account's
 *   balance, previous dues and earlier years included) only counts accounts.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import { addIsoDays, schoolToday } from '@edforge/date-utils'

vi.setConfig({ testTimeout: 15_000 })

vi.mock('@edforge/api-client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  apiGet: vi.fn(),
}))

const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
  useNavigate: () => navigate,
}))

vi.mock('framer-motion', () => {
  const strip = (props: Record<string, unknown>) => {
    const { variants: _v, initial: _i, animate: _a, exit: _e, transition: _t, whileHover: _wh, whileTap: _wt, whileInView: _wi, layout: _l, layoutId: _lid, ...dom } = props
    return dom
  }
  const motion = new Proxy({}, {
    get: (_target, tag: string | symbol) => {
      if (typeof tag !== 'string') return undefined
      const Tag = tag as unknown as React.ElementType
      return ({ children, ...props }: { children?: ReactNode; [key: string]: unknown }) => <Tag {...strip(props)}>{children}</Tag>
    },
  })
  return { motion, AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</>, useReducedMotion: () => false }
})

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  AreaChart: () => null,
  Area: () => null,
  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  ReferenceLine: () => null,
}))

vi.mock('../lib/shell-context', () => ({
  useSettings: () => ({ currencyCode: 'NPR', locale: 'en', timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' }),
  useShell: () => ({ availableSchools: [{ id: 'school-1', name: 'Test School' }] }),
}))

vi.mock('@edforge/types/use-currency', () => ({
  useCurrency: () => ({ formatShort: (n: number) => `NPR ${n.toLocaleString('en-US')}`, formatFull: (n: number) => `NPR ${n.toLocaleString('en-US')}` }),
}))

vi.mock('../hooks/useGettingStarted', () => ({
  useGettingStarted: () => ({ show: false, items: [], completedCount: 0, totalCount: 0, dismiss: vi.fn() }),
}))

let canViewBilling = true
let canViewAttendance = true
vi.mock('@edforge/abac', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePermission: (action: string, resource: string) =>
    action === 'view' && resource === 'billing' ? canViewBilling : action === 'view' && resource === 'attendance' ? canViewAttendance : true,
}))

import { apiGet } from '@edforge/api-client'
import { AdminCommandCenter } from '../components/home/AdminCommandCenter'

const mockGet = apiGet as unknown as ReturnType<typeof vi.fn>

const YEAR = { yearId: 'year-1', name: '2082', startDate: '2025-04-14', endDate: '2026-04-13', status: 'active' }

const CLASSROOMS = Array.from({ length: 8 }, (_, i) => ({ sectionId: `sec-${i}`, sectionNumber: `${i + 1}`, courseName: 'Course', currentEnrollment: 20 }))

/** The overview lists the 8 classrooms and 2 old homeroom rows (one fully marked) that Classrooms leaves out. */
function attendance(marked: number, present: number, taken: number, extra: Record<string, unknown> = {}) {
  const sections = [
    ...CLASSROOMS.map((c, i) => ({ sectionId: c.sectionId, sectionNumber: c.sectionNumber, courseName: 'Course', studentCount: 20, recordedCount: i < taken ? 20 : 0, isComplete: i < taken })),
    { sectionId: 'homeroom-1', sectionNumber: 'HR-1', courseName: 'Section', studentCount: 30, recordedCount: 30, isComplete: true },
    { sectionId: 'homeroom-2', sectionNumber: 'HR-2', courseName: 'Section', studentCount: 30, recordedCount: 0, isComplete: false },
  ]
  return {
    todaySummary: { date: '2026-11-24', totalStudents: 261, totalRecorded: marked, present, absent: marked - present, late: 0, excused: 0, attendanceRate: Math.round((present / 261) * 10000) / 100 },
    sectionCompletion: { totalSections: 10, sectionsWithAttendance: taken + 1, sections },
    isInstructionalDay: true,
    ...extra,
  }
}

function refusal(status: number, code: string) {
  return Object.assign(new Error(`Request failed with status code ${status}`), {
    response: { status, data: { statusCode: status, code, message: 'refused', timestamp: '2026-11-24T06:00:00.000Z', requestId: 'req-test', path: '/academics/dashboard/overview' } },
  })
}

const DEFAULTS: Record<string, unknown> = {
  '/schools/school-1/academic-years/current': YEAR,
  '/academics/dashboard/overview': { enrollment: { totalEnrolled: 261, byGradeLevel: {}, byStatus: {} }, activeSectionsCount: 8 },
  '/academics/schools/school-1/years/year-1/enrollments/summary': { totalEnrolled: 259, byGradeLevel: {}, byStatus: {} },
  '/academics/attendance/overview': attendance(0, 0, 0),
  '/academics/attendance/trend': [],
  '/academics/attendance/alerts': { alerts: [], totalAtRiskCount: 0 },
  '/academics/sections': { items: CLASSROOMS, hasMore: false },
  // Every account's balance: this year's invoices, previous dues and earlier years' — not "owed now".
  '/finance/schools/school-1/student-accounts/summary': { totalAccounts: 292, accountsWithBalance: 140, accountsFullyPaid: 100, totalOutstanding: 2730000, totalPaid: 900000, truncated: false },
  '/finance/schools/school-1/dashboard/summary': {
    totalInvoiced: 3000000,
    totalCollected: 384000,
    outstanding: 2616000,
    overdue: 0,
    collectionRate: 12.8,
    previousBalanceOutstanding: 86000,
    previousBalanceAccounts: 4,
    agingReport: [{ label: 'Current', minDays: 0, maxDays: 0, count: 200, amount: 2616000 }],
    byFeeType: [],
    recentPayments: [],
  },
}

function serve(overrides: Record<string, unknown> = {}) {
  const table = { ...DEFAULTS, ...overrides }
  mockGet.mockImplementation((url: string) => {
    if (!(url in table)) return Promise.reject(new Error(`unexpected GET ${url}`))
    const body = table[url]
    return body instanceof Error ? Promise.reject(body) : Promise.resolve(body)
  })
}

function renderHome() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  return render(
    <QueryClientProvider client={client}>
      <AdminCommandCenter schoolId="school-1" />
    </QueryClientProvider>,
  )
}

const tile = (name: string) => screen.findByRole('status', { name }, { timeout: 10_000 })
const tileSays = (name: string, text: string) =>
  waitFor(() => expect(screen.getByRole('status', { name })).toHaveTextContent(text), { timeout: 10_000 })

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  canViewBilling = true
  canViewAttendance = true
  serve()
})

describe('Home: Enrolled this year', () => {
  it('reads enrolled from the overview for the current year and names the year', async () => {
    renderHome()
    const enrolled = await tile('Enrolled this year: 261')
    expect(enrolled).toHaveTextContent('This year (2082)')
    expect(mockGet).toHaveBeenCalledWith('/academics/dashboard/overview', { schoolId: 'school-1', academicYearId: 'year-1', date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) })
  })

  it('falls back to the year\'s enrollment summary, and a refused overview leaves Active classrooms unknown rather than counting a list', async () => {
    serve({ '/academics/dashboard/overview': refusal(403, 'ACADEMIC_AGGREGATES_STAFF_ONLY') })
    renderHome()
    await tile('Enrolled this year: 259')
    expect(mockGet).toHaveBeenCalledWith('/academics/schools/school-1/years/year-1/enrollments/summary')
    await tileSays('Active classrooms: —', 'Not shown for your role')
  })

  it('says a failed overview could not load', async () => {
    serve({ '/academics/dashboard/overview': refusal(500, 'INTERNAL'), '/academics/schools/school-1/years/year-1/enrollments/summary': refusal(500, 'INTERNAL') })
    renderHome()
    await tileSays('Active classrooms: —', "Couldn't load")
  })

  it('names a slug-named year by its BS year, not its raw name', async () => {
    serve({ '/schools/school-1/academic-years/current': { ...YEAR, name: '2083-academic-year', startDate: '2026-04-14', endDate: '2027-04-13' } })
    renderHome()
    const enrolled = await tile('Enrolled this year: 261')
    expect(enrolled).toHaveTextContent('This year (2083)')
    expect(enrolled).not.toHaveTextContent('academic-year')
  })

  it('says there is no current academic year instead of a blank', async () => {
    serve({ '/schools/school-1/academic-years/current': Object.assign(new Error('Not found'), { response: { status: 404, data: { statusCode: 404, code: 'NOT_FOUND', message: 'none' } } }) })
    renderHome()
    await tileSays('Enrolled this year: —', 'No current academic year')
    expect(screen.getByRole('status', { name: "Today's attendance: —" })).toHaveTextContent('No current academic year')
  })
})

describe('Home: Active classrooms', () => {
  it('shows the overview count with its definition, not the length of the sections list', async () => {
    renderHome()
    const classrooms = await tile('Active classrooms: 8')
    expect(classrooms).toHaveTextContent('Open this year · same count as Classrooms')
  })
})

describe("Home: Today's attendance", () => {
  it('before anyone marks, says so in words, with no rate', async () => {
    renderHome()
    const today = await tile("Today's attendance: Not marked yet")
    expect(today).toHaveTextContent('No roll taken in 8 classrooms today')
    expect(today).not.toHaveTextContent('%')
    expect(mockGet).toHaveBeenCalledWith('/academics/attendance/overview', { schoolId: 'school-1', academicYearId: 'year-1', date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) })
  })

  it('once someone is marked, shows the share present among those marked, as the Attendance page does', async () => {
    serve({ '/academics/attendance/overview': attendance(17, 17, 1) })
    renderHome()
    const today = await tile("Today's attendance: 100.0%")
    expect(today).toHaveTextContent('Taken in 1 of 8 classrooms')
    expect(screen.getByText('100.0% today')).toBeInTheDocument()
    expect(screen.getByText('100.0% present among students marked')).toBeInTheDocument()
    expect(screen.queryByText(/6\.5%/)).not.toBeInTheDocument()
  })

  it('counts the classroom card over the same classrooms as the Active classrooms tile', async () => {
    serve({ '/academics/attendance/overview': attendance(40, 37, 2) })
    renderHome()
    await tile("Today's attendance: 92.5%")
    expect(screen.getByText('8 classrooms expected today')).toBeInTheDocument()
    expect(screen.getByText('2 of 8 taken')).toBeInTheDocument()
    expect(screen.queryByText('HR-1 — Section')).not.toBeInTheDocument()
    expect(mockGet).toHaveBeenCalledWith('/academics/sections', { schoolId: 'school-1', academicYearId: 'year-1', isActive: true, limit: 200 })
  })

  it('reads every page of the classroom list before counting', async () => {
    const pages: Record<string, unknown> = {
      first: { items: CLASSROOMS.slice(0, 5), hasMore: true, lastEvaluatedKey: 'next' },
      next: { items: CLASSROOMS.slice(5), hasMore: false },
    }
    serve({ '/academics/attendance/overview': attendance(0, 0, 0) })
    const table = mockGet.getMockImplementation()!
    mockGet.mockImplementation((url: string, params?: { cursor?: string }) =>
      url === '/academics/sections' ? Promise.resolve(pages[params?.cursor ?? 'first']) : table(url, params),
    )
    renderHome()
    expect(await tile("Today's attendance: Not marked yet")).toHaveTextContent('No roll taken in 8 classrooms today')
    expect(mockGet).toHaveBeenCalledWith('/academics/sections', { schoolId: 'school-1', academicYearId: 'year-1', isActive: true, limit: 200, cursor: 'next' })
  })

  it('on a day off says so', async () => {
    serve({ '/academics/attendance/overview': attendance(0, 0, 0, { isInstructionalDay: false }) })
    renderHome()
    expect(await tile("Today's attendance: No school")).toHaveTextContent('A weekend or holiday on the school calendar')
  })

  it('when the classroom counts are unavailable, says it could not load instead of 0', async () => {
    serve({ '/academics/attendance/overview': attendance(0, 0, 0, { sectionCompletion: { totalSections: 0, sectionsWithAttendance: 0, sections: [], unavailable: true } }) })
    renderHome()
    await tileSays("Today's attendance: —", "Couldn't load")
  })
})

describe('Home: Owed now', () => {
  const SUMMARY = '/finance/schools/school-1/dashboard/summary'
  const summary = (patch: Record<string, unknown>) => ({ ...(DEFAULTS[SUMMARY] as object), ...patch })

  it("is the owed model's figure, as on Finance — not every account's balance", async () => {
    renderHome()
    const owed = await tile('Owed now: NPR 2,616,000')
    expect(owed).toHaveTextContent('on 140 of 292 accounts')
    expect(screen.queryByRole('status', { name: 'Owed now: NPR 2,730,000' })).not.toBeInTheDocument()
    expect(mockGet).toHaveBeenCalledWith(SUMMARY, { academicYear: '2082' })
  })

  it('shows the same owed and late on the tile and on the financial overview card (figure parity)', async () => {
    serve({
      [SUMMARY]: summary({
        agingReport: [
          { label: 'Current', minDays: 0, maxDays: 0, count: 180, amount: 2500000 },
          { label: '1-30', minDays: 1, maxDays: 30, count: 20, amount: 116000 },
        ],
      }),
    })
    const { container } = renderHome()
    const owed = await tile('Owed now: NPR 2,616,000')
    expect(owed).toHaveTextContent('NPR 116,000 overdue in 2082')
    await waitFor(() => expect(container.querySelectorAll('[data-testid="figure-owed"]').length).toBe(2))
    const values = (name: string) => [...container.querySelectorAll(`[data-testid="figure-${name}"]`)].map((el) => el.getAttribute('data-value'))
    expect(new Set(values('owed'))).toEqual(new Set(['2616000']))
    expect(values('late')).toEqual(['116000'])
  })

  it('does not present a cut-short read as the total, on the tile or the card', async () => {
    serve({ [SUMMARY]: summary({ truncated: true }) })
    renderHome()
    await tileSays('Owed now: —', 'Partial total. Open Finance.')
    expect(screen.queryByText('NPR 2,616,000')).not.toBeInTheDocument()
  })

  it('leaves owed out, never 0 and never a crash, when the summary comes back partial', async () => {
    serve({ [SUMMARY]: { totalInvoiced: 3000000, agingReport: 'n/a' } })
    renderHome()
    await tileSays('Owed now: —', 'Not all figures came back. Open Finance.')
    expect(screen.queryByText('NPR 0')).not.toBeInTheDocument()
  })

  it('shows a plain failure when the summary is refused', async () => {
    serve({ [SUMMARY]: refusal(403, 'FINANCE_STAFF_REQUIRED') })
    renderHome()
    await tileSays('Owed now: —', "Couldn't load")
  })

  it('is neither shown nor fetched without billing:view', async () => {
    canViewBilling = false
    renderHome()
    await tile('Active classrooms: 8')
    expect(screen.queryByText('Owed now')).not.toBeInTheDocument()
    await waitFor(() => expect(mockGet).toHaveBeenCalledWith('/academics/attendance/overview', expect.anything()))
    expect(mockGet).not.toHaveBeenCalledWith('/finance/schools/school-1/student-accounts/summary')
    expect(mockGet).not.toHaveBeenCalledWith(SUMMARY, expect.anything())
  })
})

describe('Home: low attendance and the attention pill', () => {
  const overdue = { ...(DEFAULTS['/finance/schools/school-1/dashboard/summary'] as object), overdue: 50000 }

  it('counts students below 90% over the last 30 days, says that threshold, and View students opens the Students check', async () => {
    serve({
      '/academics/attendance/alerts': { alerts: [{ studentId: 'stu-1' }], totalAtRiskCount: 3, hasMore: true, lastEvaluatedKey: 'next' },
      '/finance/schools/school-1/dashboard/summary': overdue,
    })
    renderHome()
    await waitFor(() => expect(screen.getByTestId('attention-pill')).toHaveTextContent('1 attendance'), { timeout: 10_000 })
    const pill = screen.getByTestId('attention-pill')
    expect(pill).toHaveTextContent('1 finance')
    expect(pill).toHaveTextContent('need attention')
    const today = schoolToday('Asia/Kathmandu')
    expect(mockGet).toHaveBeenCalledWith('/academics/attendance/alerts', {
      schoolId: 'school-1',
      academicYearId: 'year-1',
      threshold: 90,
      startDate: addIsoDays(today, -30),
      endDate: today,
      limit: 1,
    })
    fireEvent.click(pill)
    expect(await screen.findByText('3 students below 90% attendance over the last 30 days')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'View students' }))
    expect(navigate).toHaveBeenCalledWith({ href: '/academics/students?check=low_attendance' })
  })

  it('does not present a count the server could not finish as the total', async () => {
    serve({ '/academics/attendance/alerts': { alerts: [], totalAtRiskCount: 1, hasMore: false, partial: true } })
    renderHome()
    await waitFor(() => expect(screen.getByTestId('attention-pill')).toHaveTextContent('1 attendance'), { timeout: 10_000 })
    fireEvent.click(screen.getByTestId('attention-pill'))
    expect(await screen.findByText('At least 1 student below 90% attendance over the last 30 days')).toBeInTheDocument()
  })
})

describe('Home: academic reads the role is refused (finance roles)', () => {
  const yearRefused = { '/schools/school-1/academic-years/current': refusal(403, 'FORBIDDEN') }

  it('labels the academic tiles for the role instead of showing a bare dash, and asks for the year once', async () => {
    canViewAttendance = false
    serve(yearRefused)
    renderHome()
    await tileSays('Enrolled this year: —', 'Not shown for your role')
    expect(screen.getByRole('status', { name: 'Active classrooms: —' })).toHaveTextContent('Not shown for your role')
    expect(screen.getByRole('status', { name: "Today's attendance: —" })).toHaveTextContent('Not shown for your role')
    // Owed is the school year's: without the year there is no figure to show.
    await tileSays('Owed now: —', 'Not shown for your role')
    expect(mockGet.mock.calls.filter(([url]) => url === '/schools/school-1/academic-years/current')).toHaveLength(1)
  })

  it('neither asks for nor claims an empty attendance trend when the role cannot read attendance', async () => {
    canViewAttendance = false
    serve(yearRefused)
    renderHome()
    await tileSays('Owed now: —', 'Not shown for your role')
    expect(screen.queryByText('Attendance trend')).not.toBeInTheDocument()
    expect(screen.queryByText(/No attendance data recorded yet/)).not.toBeInTheDocument()
    expect(screen.queryByText('Classroom attendance')).not.toBeInTheDocument()
    expect(mockGet).not.toHaveBeenCalledWith('/academics/attendance/trend', expect.anything())
  })

  it('hides the trend instead of saying nothing was recorded when the server refuses it', async () => {
    serve({ '/academics/attendance/trend': refusal(403, 'FORBIDDEN') })
    renderHome()
    await tile('Enrolled this year: 261')
    await waitFor(() => expect(mockGet).toHaveBeenCalledWith('/academics/attendance/trend', expect.anything()))
    await waitFor(() => expect(screen.queryByText('Attendance trend')).not.toBeInTheDocument())
    expect(screen.queryByText(/No attendance data recorded yet/)).not.toBeInTheDocument()
  })
})
