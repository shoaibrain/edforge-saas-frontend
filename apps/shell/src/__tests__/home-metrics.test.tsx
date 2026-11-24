/**
 * Home KPI band (/home, administrator): one server source and one label per
 * tile, mocked at the apiGet boundary.
 * - Enrolled this year ← dashboard/overview enrollment.totalEnrolled
 *   (the year's enrollment summary when the overview fails).
 * - Active classrooms ← dashboard/overview activeSectionsCount, never a list.
 * - Today's attendance ← attendance/overview: classrooms taken, and the rate
 *   only once something is recorded.
 * - Owed now ← student-accounts/summary, as on the Finance overview.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'

vi.setConfig({ testTimeout: 15_000 })

vi.mock('@edforge/api-client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  apiGet: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
  useNavigate: () => vi.fn(),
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
  useSettings: () => ({ currencyCode: 'NPR', locale: 'en', timezone: 'Asia/Kathmandu' }),
  useShell: () => ({ availableSchools: [{ id: 'school-1', name: 'Test School' }] }),
}))

vi.mock('@edforge/types/use-currency', () => ({
  useCurrency: () => ({ formatShort: (n: number) => `NPR ${n.toLocaleString('en-US')}`, formatFull: (n: number) => `NPR ${n.toLocaleString('en-US')}` }),
}))

vi.mock('../hooks/useGettingStarted', () => ({
  useGettingStarted: () => ({ show: false, items: [], completedCount: 0, totalCount: 0, dismiss: vi.fn() }),
}))

let canViewBilling = true
vi.mock('@edforge/abac', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePermission: (action: string, resource: string) => (action === 'view' && resource === 'billing' ? canViewBilling : true),
}))

import { apiGet } from '@edforge/api-client'
import { AdminCommandCenter } from '../components/home/AdminCommandCenter'

const mockGet = apiGet as unknown as ReturnType<typeof vi.fn>

const YEAR = { yearId: 'year-1', name: '2082', startDate: '2025-04-14', endDate: '2026-04-13', status: 'active' }

function attendance(totalRecorded: number, attendanceRate: number, taken: number, total: number, extra: Record<string, unknown> = {}) {
  return {
    todaySummary: { date: '2026-11-24', totalStudents: 261, totalRecorded, present: totalRecorded, absent: 0, late: 0, excused: 0, attendanceRate },
    sectionCompletion: { totalSections: total, sectionsWithAttendance: taken, sections: [] },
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
  '/academics/attendance/overview': attendance(0, 0, 0, 8),
  '/academics/attendance/trend': [],
  '/academics/attendance/alerts': { alerts: [], totalAtRiskCount: 0 },
  '/academics/sections': { items: Array.from({ length: 10 }, (_, i) => ({ sectionId: `sec-${i}`, sectionNumber: `${i}`, courseName: 'Course', currentEnrollment: 20 })) },
  '/finance/schools/school-1/student-accounts/summary': { totalAccounts: 292, accountsWithBalance: 140, accountsFullyPaid: 100, totalOutstanding: 2600000, totalPaid: 900000, truncated: false },
  '/finance/schools/school-1/dashboard/summary': { totalInvoiced: 3000000, totalCollected: 384000, outstanding: 2616000, overdue: 0, collectionRate: 12.8, byFeeType: [], recentPayments: [] },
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
  serve()
})

describe('Home: Enrolled this year', () => {
  it('reads enrolled from the overview for the current year and names the year', async () => {
    renderHome()
    const enrolled = await tile('Enrolled this year: 261')
    expect(enrolled).toHaveTextContent('Enrollments for 2082')
    expect(mockGet).toHaveBeenCalledWith('/academics/dashboard/overview', { schoolId: 'school-1', academicYearId: 'year-1', date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) })
  })

  it('falls back to the year\'s enrollment summary, and a failed overview leaves Active classrooms unknown rather than counting a list', async () => {
    serve({ '/academics/dashboard/overview': refusal(403, 'ACADEMIC_AGGREGATES_STAFF_ONLY') })
    renderHome()
    await tile('Enrolled this year: 259')
    expect(mockGet).toHaveBeenCalledWith('/academics/schools/school-1/years/year-1/enrollments/summary')
    await tileSays('Active classrooms: —', "Couldn't load")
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
    expect(classrooms).toHaveTextContent('Open in 2082, counted as on Classrooms')
  })
})

describe("Home: Today's attendance", () => {
  it('before anyone marks, shows classrooms taken and no rate', async () => {
    renderHome()
    const today = await tile("Today's attendance: 0 of 8")
    expect(today).toHaveTextContent('classrooms taken so far')
    expect(today).not.toHaveTextContent('%')
    expect(mockGet).toHaveBeenCalledWith('/academics/attendance/overview', { schoolId: 'school-1', academicYearId: 'year-1', date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) })
  })

  it('once something is recorded, shows the rate and where it was taken', async () => {
    serve({ '/academics/attendance/overview': attendance(70, 92.5, 3, 8) })
    renderHome()
    const today = await tile("Today's attendance: 92.5%")
    expect(today).toHaveTextContent('Taken in 3 of 8 classrooms')
    expect(screen.getByText('92.5% today')).toBeInTheDocument()
  })

  it('on a day off says so', async () => {
    serve({ '/academics/attendance/overview': attendance(0, 0, 0, 8, { isInstructionalDay: false }) })
    renderHome()
    expect(await tile("Today's attendance: No school")).toHaveTextContent('A weekend or holiday on the school calendar')
  })

  it('when the classroom counts are unavailable, says it could not load instead of 0', async () => {
    serve({ '/academics/attendance/overview': attendance(0, 0, 0, 0, { sectionCompletion: { totalSections: 0, sectionsWithAttendance: 0, sections: [], unavailable: true } }) })
    renderHome()
    await tileSays("Today's attendance: —", "Couldn't load")
  })
})

describe('Home: Owed now', () => {
  it('uses the student accounts summary, the Finance overview source, not the invoice dashboard', async () => {
    renderHome()
    const owed = await tile('Owed now: NPR 2,600,000')
    expect(owed).toHaveTextContent('on 140 of 292 accounts')
    expect(mockGet).toHaveBeenCalledWith('/finance/schools/school-1/student-accounts/summary')
    expect(screen.queryByRole('status', { name: 'Owed now: NPR 2,616,000' })).not.toBeInTheDocument()
  })

  it('does not present a cut-short scan as the total', async () => {
    serve({ '/finance/schools/school-1/student-accounts/summary': { ...(DEFAULTS['/finance/schools/school-1/student-accounts/summary'] as object), truncated: true } })
    renderHome()
    await tileSays('Owed now: —', 'Partial total. Open Student accounts.')
  })

  it('shows a plain failure when the summary is refused', async () => {
    serve({ '/finance/schools/school-1/student-accounts/summary': refusal(403, 'FINANCE_STAFF_REQUIRED') })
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
  })
})
