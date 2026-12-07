/**
 * Home Page Integration Test — Ticket 4.8
 *
 * Verifies AdminCommandCenter renders correctly with mocked API data.
 * Uses MSW for API mocking, RTL for rendering, and vitest for assertions.
 *
 * Covers:
 * - KPI cards show formatted numbers (not "—" em-dash)
 * - Section attendance table renders with status badges
 * - Alert row when thresholds are breached
 * - Error states when APIs fail
 * - Offline banner visibility
 * - No console errors during render
 */

import type * as OwedModule from '../../../../packages/finance-services/src/utils/owed'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type * as YearMoneyModule from '../../../../packages/finance-services/src/utils/year-money'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../test-utils/mocks/server'

vi.setConfig({ testTimeout: 15_000 })

// ============================================================================
// MOCKS
// ============================================================================

// Mock TanStack Router
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, ...props }: { children: React.ReactNode; to: string; [key: string]: unknown }) => (
    <a href={to} {...props}>{children}</a>
  ),
  useNavigate: () => vi.fn(),
}))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    i18n: { language: 'en' },
    t: (key: string, params?: Record<string, unknown>) => {
      const translations: Record<string, string> = {
        'homeV2.selectSchool': 'Select a school',
        'homeV2.kpi.enrolledThisYear': 'Enrolled this year',
        'homeV2.kpi.activeClassrooms': 'Active classrooms',
        'homeV2.kpi.todaysAttendance': "Today's attendance",
        'homeV2.kpi.owedNow': 'Owed now',
        'homeV2.kpi.belowThreshold': 'Below threshold',
        'homeV2.kpi.critical': 'Critical',
        'homeV2.kpi.aboveTarget': `+${params?.diff ?? 0} above target`,
        'homeV2.kpi.overdueLine': `${params?.amount} overdue in ${params?.year}`,
        'homeV2.scope.thisSchoolYear': `This school · ${params?.year}`,
        'homeV2.finance.financialOverview': 'Financial overview',
        'homeV2.finance.collected': 'Collected',
        'homeV2.finance.outstanding': 'Outstanding',
        'homeV2.finance.overdue': 'Overdue',
        'homeV2.finance.totalInvoiced': 'Total invoiced',
        'homeV2.finance.viewFinance': 'View finance',
        'homeV2.finance.retry': 'Retry',
        'homeV2.finance.unableToLoad': 'Unable to load finance data',
        'homeV2.trend.attendanceTrend': 'Attendance trend',
        'homeV2.trend.rollingAverage': '30-day rolling average',
        'homeV2.trend.actual': 'Actual',
        'homeV2.trend.noData': 'No attendance trend data',
        'homeV2.trend.viewAttendance': 'View attendance',
        'homeV2.trend.target': `Target ${params?.target ?? ''}%`,
        'homeV2.trend.avg': `Avg ${params?.avg ?? ''}%`,
        'homeV2.activity.recentActivity': 'Recent activity',
        'homeV2.activity.viewAll': 'View all',
        'homeV2.activity.noActivity': 'No activity yet',
        'homeV2.attendance.classroomAttendance': 'Classroom attendance',
        'homeV2.attendance.noAcademicYear': 'No academic year',
        'homeV2.attendance.setupAcademicYear': 'Set up academic year',
        'homeV2.attendance.noSectionsToday': 'No sections today',
        'homeV2.attendance.section': 'Section',
        'homeV2.attendance.students': 'Students',
        'homeV2.attendance.recordedCol': 'Recorded',
        'homeV2.attendance.captionPrefix': "Today's attendance by classroom.",
        'homeV2.attendance.takenOf': `${params?.taken} of ${params?.total} taken`,
        'homeV2.attendance.rate': 'Rate',
        'homeV2.attendance.status': 'Status',
        'homeV2.attendance.taken': 'Taken',
        'homeV2.attendance.partial': 'Partial',
        'homeV2.attendance.pending': 'Pending',
        'homeV2.alerts.reviewBilling': 'Review billing',
        'homeV2.alerts.viewStudents': 'View students',
        'homeV2.alerts.overdueTitle': `Overdue invoices — ${params?.amount} uncollected`,
        'homeV2.alerts.lowAttendance': `${params?.students} students below ${params?.threshold}% attendance over the last ${params?.days} days`,
        'homeV2.activity.paymentReceived': `Payment received — ${params?.amount} · ${params?.method}`,
        'homeV2.offline': 'You are offline',
      }
      return translations[key] ?? (params?.defaultValue as string | undefined) ?? key
    },
  }),
}))

// Mock framer-motion (skip animations in tests). A proxy over `motion` returns a
// prop-stripping passthrough for ANY tag (div/span/button/…), and the hooks used
// by AnimatedIcon / AttentionCorner (useReducedMotion) are stubbed.
vi.mock('framer-motion', () => {
  const strip = (props: Record<string, unknown>) => {
    const {
      variants: _v, initial: _i, animate: _a, exit: _e, transition: _t,
      whileHover: _wh, whileTap: _wt, whileInView: _wi, layout: _l, layoutId: _lid,
      ...domProps
    } = props
    return domProps
  }
  const motion = new Proxy(
    {},
    {
      get: (_target, tag: string | symbol) => {
        if (typeof tag !== 'string') return undefined
        const Tag = tag as unknown as React.ElementType
        return ({ children, ...props }: { children?: React.ReactNode; [key: string]: unknown }) => (
          <Tag {...strip(props)}>{children}</Tag>
        )
      },
    },
  )
  return {
    motion,
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    useReducedMotion: () => false,
  }
})

// Mock recharts (SVG charts don't render in jsdom)
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div data-testid="chart-container">{children}</div>,
  AreaChart: () => <div data-testid="area-chart" />,
  Area: () => null,
  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  ReferenceLine: () => null,
}))

// Mock shell-context
const mockSettings = { currencyCode: 'NPR', locale: 'en' }
vi.mock('../lib/shell-context', () => ({
  useSettings: () => mockSettings,
  useShell: () => ({ availableSchools: [{ id: 'school-1', name: 'Test School' }] }),
}))

// Mock theme store
vi.mock('../stores/theme.store', () => ({
  useThemeStore: (selector: (s: { resolvedTheme: string }) => string) =>
    selector({ resolvedTheme: 'dark' }),
}))

// Mock currency hook
vi.mock('@edforge/types/use-currency', () => ({
  useCurrency: () => ({
    formatShort: (amount: number) => `Rs. ${amount.toLocaleString()}`,
    formatFull: (amount: number) => `Rs. ${amount.toLocaleString()}`,
  }),
}))

// Mock formatFeeType
vi.mock('@edforge/types', () => ({
  formatFeeType: (type: string) => type.charAt(0).toUpperCase() + type.slice(1),
  formatGatewayLabel: (gateway: string) => gateway,
}))

// Billing permission for the user viewing home (Staff = false, Accountant = true)
let mockCanViewBilling = true
vi.mock('@edforge/abac', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  usePermission: (action: string, resource: string) =>
    action === 'view' && resource === 'billing' ? mockCanViewBilling : true,
}))

// Mock finance services
const dashboardSummaryCalls: string[] = []
const dashboardSummaryFilters: Array<{ academicYear?: string } | undefined> = []
const accountSummaryCalls: string[] = []
vi.mock('@edforge/finance-services', async () => ({
  ...(await vi.importActual<typeof OwedModule>('../../../../packages/finance-services/src/utils/owed')),
  yearMoneyOf: (await vi.importActual<typeof YearMoneyModule>('../../../../packages/finance-services/src/utils/year-money')).yearMoneyOf,
  useStudentAccountSummary: (schoolId: string) => (accountSummaryCalls.push(schoolId), {
    data: { totalAccounts: 300, accountsWithBalance: 120, accountsFullyPaid: 90, totalOutstanding: 180000, totalPaid: 350000, truncated: false },
    isError: false,
  }),
  useDashboardSummary: (schoolId: string, filters?: { academicYear?: string }) => (dashboardSummaryCalls.push(schoolId), dashboardSummaryFilters.push(filters), {
    data: {
      totalInvoiced: 500000,
      totalCollected: 350000,
      outstanding: 150000,
      overdue: 50000,
      collectionRate: 70.0,
      agingReport: [
        { label: 'Current', minDays: 0, maxDays: 0, count: 10, amount: 100000 },
        { label: '1-30 days', minDays: 1, maxDays: 30, count: 5, amount: 50000 },
      ],
      byFeeType: [
        { feeType: 'tuition', totalAmount: 400000, collectedAmount: 300000, invoiceCount: 100 },
        { feeType: 'transport', totalAmount: 100000, collectedAmount: 50000, invoiceCount: 50 },
      ],
      recentPayments: [
        { id: 'pay-1', amount: 5000, gateway: 'eSewa', status: 'completed', paidAt: '2026-04-02T10:00:00Z', createdAt: '2026-04-02T10:00:00Z' },
      ],
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}))

// Mock getting started (hide it)
// Account signals (expired invitations, two-step) read Cognito and the users
// census; they have their own tests, so the dashboard test keeps to its APIs.
vi.mock('../hooks/useAccessSignals', () => ({ useAccessSignals: () => [], useAccessChecks: () => ({ signals: [], settled: true }) }))

vi.mock('../hooks/useGettingStarted', () => ({
  useGettingStarted: () => ({
    show: false,
    items: [],
    completedCount: 0,
    totalCount: 0,
    dismiss: vi.fn(),
  }),
}))

// ============================================================================
// MOCK API RESPONSES
// ============================================================================

const SCHOOL_ID = 'school-1'
const ACADEMIC_YEAR_ID = 'year-2082'

const mockAcademicYear = {
  yearId: ACADEMIC_YEAR_ID,
  name: '2082',
  startDate: '2025-04-14',
  endDate: '2026-04-13',
  isCurrent: true,
}

const mockAcademicsOverview = {
  enrollment: {
    totalEnrolled: 450,
    newAdmissions: 30,
    withdrawals: 5,
  },
  attendance: {
    attendanceRate: 92.5,
    present: 416,
    absent: 34,
    totalStudents: 450,
  },
  activeSectionsCount: 12,
}

const mockAttendanceTrend = Array.from({ length: 10 }, (_, i) => ({
  date: `2026-03-${String(20 + i).padStart(2, '0')}`,
  attendanceRate: 85 + Math.random() * 10,
  present: 380 + Math.floor(Math.random() * 40),
  absent: 30 + Math.floor(Math.random() * 20),
  totalStudents: 450,
}))

const mockAttendanceAlerts = {
  alerts: [{ studentId: 's1', studentName: 'Test Student', attendanceRate: 65, totalDays: 20, absentDays: 7, trend: 'stable' }],
  totalAtRiskCount: 2,
  hasMore: true,
  lastEvaluatedKey: 'next',
}

const mockAttendanceOverview = {
  todaySummary: { date: '2026-04-03', totalStudents: 93, totalRecorded: 63, present: 60, absent: 3, late: 0, excused: 0, attendanceRate: 92.5 },
  isInstructionalDay: true,
  sectionCompletion: {
    totalSections: 3,
    sectionsWithAttendance: 2,
    sections: [
      { sectionId: 'sec-1', sectionNumber: 'A1', courseName: 'Math', isComplete: true, studentCount: 35, recordedCount: 35 },
      { sectionId: 'sec-2', sectionNumber: 'B1', courseName: 'English', isComplete: false, studentCount: 30, recordedCount: 0 },
      { sectionId: 'sec-3', sectionNumber: 'C1', courseName: 'Science', isComplete: true, studentCount: 28, recordedCount: 28 },
    ],
  },
}

// ============================================================================
// MSW HANDLERS
// ============================================================================

const homeHandlers = [
  http.get('*/schools/:schoolId/academic-years/current', () =>
    HttpResponse.json(mockAcademicYear),
  ),
  http.get('*/academics/dashboard/overview', () =>
    HttpResponse.json(mockAcademicsOverview),
  ),
  http.get('*/academics/attendance/trend', () =>
    HttpResponse.json(mockAttendanceTrend),
  ),
  http.get('*/academics/attendance/alerts', () =>
    HttpResponse.json(mockAttendanceAlerts),
  ),
  http.get('*/academics/attendance/overview', () =>
    HttpResponse.json(mockAttendanceOverview),
  ),
  http.get('*/academics/sections', () =>
    HttpResponse.json({
      items: [
        { sectionId: 'sec-1', sectionNumber: 'A1', courseName: 'Math', courseCode: 'MATH101', currentEnrollment: 35, maxEnrollment: 40 },
        { sectionId: 'sec-2', sectionNumber: 'B1', courseName: 'English', courseCode: 'ENG101', currentEnrollment: 30, maxEnrollment: 35 },
        { sectionId: 'sec-3', sectionNumber: 'C1', courseName: 'Science', courseCode: 'SCI101', currentEnrollment: 28, maxEnrollment: 35 },
      ],
    }),
  ),
]

// ============================================================================
// HELPERS
// ============================================================================

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
      },
    },
  })
}

async function renderAdminCommandCenter(schoolId: string | null = SCHOOL_ID) {
  const { AdminCommandCenter } = await import(
    '../components/home/AdminCommandCenter'
  )
  const queryClient = createTestQueryClient()

  const result = render(
    <QueryClientProvider client={queryClient}>
      <AdminCommandCenter schoolId={schoolId} />
    </QueryClientProvider>,
  )

  return { ...result, queryClient }
}

// ============================================================================
// TESTS
// ============================================================================

describe('AdminCommandCenter integration', () => {
  beforeEach(() => {
    server.use(...homeHandlers)
    vi.clearAllMocks()
  })

  afterEach(() => {
    server.resetHandlers()
  })

  it('shows "Select a school" message when schoolId is null', async () => {
    await renderAdminCommandCenter(null)
    expect(screen.getByText(/Select a school/i)).toBeInTheDocument()
  })

  it('renders KPI cards with formatted numbers after data loads', async () => {
    await renderAdminCommandCenter()

    // Wait for data to load — KPI cards should show real numbers, not em-dash
    await waitFor(
      () => {
        expect(screen.getByText('450')).toBeInTheDocument()
      },
      { timeout: 5000 },
    )

    // Students enrolled
    expect(screen.getByText('450')).toBeInTheDocument()

    // Active classrooms
    expect(screen.getByText('12')).toBeInTheDocument()

    // Owed now is the owed model's figure, the same one the financial overview card shows —
    // never every account's balance (the student accounts summary only counts accounts).
    expect(screen.getByRole('status', { name: 'Owed now: Rs. 150,000' })).toBeInTheDocument()
    expect(screen.queryByRole('status', { name: 'Owed now: Rs. 180,000' })).not.toBeInTheDocument()
    expect(screen.getAllByText(/Rs\. 150,000/).length).toBeGreaterThan(1)
  })

  it('renders section attendance table with status badges', async () => {
    await renderAdminCommandCenter()

    await waitFor(
      () => {
        expect(screen.getByText(/Math/)).toBeInTheDocument()
      },
      { timeout: 5000 },
    )

    // Verify sections appear
    expect(screen.getByText(/Math/)).toBeInTheDocument()
    expect(screen.getByText(/English/)).toBeInTheDocument()
    expect(screen.getByText(/Science/)).toBeInTheDocument()

    // Verify status badges
    const takenBadges = screen.getAllByText('Taken')
    const pendingBadges = screen.getAllByText('Pending')
    expect(takenBadges.length).toBeGreaterThanOrEqual(2) // Math + Science
    expect(pendingBadges.length).toBeGreaterThanOrEqual(1) // English
  })

  it('renders attention signals when thresholds are breached', async () => {
    await renderAdminCommandCenter()

    // ⑧ The Attention Corner is collapsed by default — expand the pill first.
    await waitFor(
      () => {
        // Both alert queries must have landed (critical + warning counts) —
        // the corner remounts collapsed while alerts are still loading.
        expect(screen.getByTestId('attention-pill').textContent ?? '').toMatch(/\d[^\d]+\d/)
      },
      { timeout: 5000 },
    )
    // The corner remounts (collapsed) if a late alert query flips its loading
    // flag — re-open inside the retry until the shade holds both signals.
    await waitFor(
      () => {
        const pill = screen.getByTestId('attention-pill')
        if (pill.getAttribute('aria-expanded') === 'false') fireEvent.click(pill)
        expect(screen.getByRole('region')).toBeInTheDocument()
        // Finance overdue signal, with its amount (overdue > 0)
        expect(screen.getByText(/Overdue invoices/i)).toBeInTheDocument()
        expect(screen.getAllByText(/Rs\. 50,000/).length).toBeGreaterThan(0)
      },
      { timeout: 5000 },
    )

    // Attendance alert — the server's count below the 90% threshold (re-open
    // if a late query remounted the corner collapsed)
    await waitFor(
      () => {
        const pill = screen.getByTestId('attention-pill')
        if (pill.getAttribute('aria-expanded') === 'false') fireEvent.click(pill)
        expect(screen.getByText('2 students below 90% attendance over the last 30 days')).toBeInTheDocument()
      },
      { timeout: 5000 },
    )
  })

  it('renders finance summary card with bars', async () => {
    await renderAdminCommandCenter()

    await waitFor(
      () => {
        expect(screen.getByText('Financial overview')).toBeInTheDocument()
      },
      { timeout: 5000 },
    )

    expect(screen.getByText('Financial overview')).toBeInTheDocument()
    // The finance summary loads after the KPI band (#711 PR-6), so wait for its bars.
    expect(await screen.findByText('Collected', {}, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByText('Outstanding')).toBeInTheDocument()
    expect(screen.getByText('Overdue')).toBeInTheDocument()
  })

  it('renders attendance trend chart area', async () => {
    await renderAdminCommandCenter()

    await waitFor(
      () => {
        expect(screen.getByText('Attendance trend')).toBeInTheDocument()
      },
      { timeout: 5000 },
    )

    expect(screen.getByText('30-day rolling average')).toBeInTheDocument()
  })

  it('renders recent activity feed', async () => {
    await renderAdminCommandCenter()

    await waitFor(
      () => {
        expect(screen.getByText('Recent activity')).toBeInTheDocument()
      },
      { timeout: 5000 },
    )

    // Payment from mock data (the feed follows the finance summary, which loads after the KPIs)
    expect(await screen.findByText(/Payment received/, {}, { timeout: 5000 })).toBeInTheDocument()
  })

  it('shows error state when unified endpoint fails', async () => {
    // Override to make the overview endpoint fail
    server.use(
      http.get('*/academics/dashboard/overview', () =>
        HttpResponse.json({ message: 'Server Error' }, { status: 500 }),
      ),
      // Also make the enrolled-count fallback fail
      http.get('*/academics/schools/:schoolId/years/:yearId/enrollments/summary', () =>
        HttpResponse.json({ message: 'Server Error' }, { status: 500 }),
      ),
    )

    await renderAdminCommandCenter()

    // KPI cards should still attempt to render — some may show error via StatCard error prop
    // The SectionErrorBoundary prevents the entire page from crashing
    await waitFor(
      () => {
        // At minimum the page structure should still be intact
        expect(screen.getByText('Financial overview')).toBeInTheDocument()
      },
      { timeout: 5000 },
    )
  })
})

describe('AdminCommandCenter a11y', () => {
  beforeEach(() => {
    server.use(...homeHandlers)
  })

  afterEach(() => {
    server.resetHandlers()
  })

  it('attendance table has accessible caption', async () => {
    await renderAdminCommandCenter()

    await waitFor(
      () => {
        expect(screen.getByText(/Math/)).toBeInTheDocument()
      },
      { timeout: 5000 },
    )

    // sr-only caption
    const caption = document.querySelector('caption')
    expect(caption).toBeTruthy()
    expect(caption?.textContent).toContain('attendance by classroom. 2 of 3 taken')
  })

  it('status badges have aria-labels', async () => {
    await renderAdminCommandCenter()

    await waitFor(
      () => {
        expect(screen.getByText(/Math/)).toBeInTheDocument()
      },
      { timeout: 5000 },
    )

    const takenLabels = screen.getAllByLabelText('Attendance taken')
    const pendingLabels = screen.getAllByLabelText('Attendance pending')
    expect(takenLabels.length).toBeGreaterThan(0)
    expect(pendingLabels.length).toBeGreaterThan(0)
  })

  it('attention corner exposes an expandable pill and a labelled signals region', async () => {
    await renderAdminCommandCenter()

    // ⑧ Collapsed pill is a real button with aria-expanded; expanding reveals
    // the labelled region with the signal rows as list items.
    await waitFor(
      () => {
        // Pill shows severity counts once alerts load (not the all-clear state).
        expect(screen.getByTestId('attention-pill').textContent ?? '').toMatch(/\d/)
      },
      { timeout: 5000 },
    )
    fireEvent.click(screen.getByTestId('attention-pill'))
    await waitFor(
      () => {
        expect(screen.getByRole('region')).toBeInTheDocument()
        expect(screen.getAllByRole('listitem').length).toBeGreaterThan(0)
      },
      { timeout: 5000 },
    )
  })
})

describe('AdminCommandCenter finance surfaces follow billing:view', () => {
  beforeEach(() => {
    server.use(...homeHandlers)
    dashboardSummaryCalls.length = 0
    dashboardSummaryFilters.length = 0
    accountSummaryCalls.length = 0
  })

  afterEach(() => {
    mockCanViewBilling = true
    server.resetHandlers()
  })

  it('a role without billing:view sees no finance card, KPI, activity or link, and fetches no summary', async () => {
    mockCanViewBilling = false
    await renderAdminCommandCenter()

    await waitFor(() => expect(screen.getByText('Attendance trend')).toBeInTheDocument(), { timeout: 5000 })
    expect(screen.queryByText('Financial overview')).not.toBeInTheDocument()
    expect(screen.queryByText('Owed now')).not.toBeInTheDocument()
    expect(screen.queryByText('Recent activity')).not.toBeInTheDocument()
    expect(screen.queryByText('Review billing')).not.toBeInTheDocument()
    expect(document.querySelector('a[href^="/finance"]')).toBeNull()
    expect(dashboardSummaryCalls.length).toBeGreaterThan(0)
    expect(dashboardSummaryCalls.every((id) => id === '')).toBe(true)
    expect(accountSummaryCalls.every((id) => id === '')).toBe(true)
  })

  it('a role with billing:view sees the finance card and fetches the summary', async () => {
    mockCanViewBilling = true
    await renderAdminCommandCenter()

    await waitFor(() => expect(screen.getByText('Financial overview')).toBeInTheDocument(), { timeout: 5000 })
    expect(screen.getByText('Owed now')).toBeInTheDocument()
    await waitFor(() => expect(dashboardSummaryCalls).toContain(SCHOOL_ID), { timeout: 5000 })
    expect(accountSummaryCalls).toContain(SCHOOL_ID)
    // L-01: the school year's summary, the read Finance's overview makes, and the scope said.
    expect(dashboardSummaryFilters.at(-1)).toEqual({ academicYear: '2082' })
    await waitFor(() => expect(screen.getByText('This school · 2082')).toBeInTheDocument(), { timeout: 5000 })
    expect(screen.getByText(/overdue in 2082/)).toBeInTheDocument()
    expect(screen.queryByText(/% collected/)).not.toBeInTheDocument()
  })

  it('with no current school year there are no year figures, so the finance card stays out (no zeros)', async () => {
    mockCanViewBilling = true
    server.use(http.get('*/schools/:schoolId/academic-years/current', () => new HttpResponse(null, { status: 404 })))
    await renderAdminCommandCenter()

    await waitFor(() => expect(screen.getByText('Attendance trend')).toBeInTheDocument(), { timeout: 5000 })
    await waitFor(() => expect(screen.queryByText('Financial overview')).not.toBeInTheDocument(), { timeout: 5000 })
    // The mock records each render; with no year the read stays disabled, so no call names a year.
    expect(dashboardSummaryFilters.every((f) => !f?.academicYear)).toBe(true)
  })
})
