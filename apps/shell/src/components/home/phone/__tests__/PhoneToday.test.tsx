/**
 * The four phone Today homes on a phone on its side (#717 §10.2); upright
 * Today is PortraitToday, tested on its own. No greeting, the one action on
 * the moment card, read-only snapshots, money only for people who may see
 * billing. Principal and admin Today follow plan A2 T1: the school's moment,
 * Also now, and this year so far with amounts only (D1).
 */
import type * as OwedModule from '../../../../../../../packages/finance-services/src/utils/owed'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { SCHOOLS } from '@/test/personas'

const SCHOOL = SCHOOLS.scoggins.id
const navigate = vi.hoisted(() => vi.fn())
const trendEnabled = vi.hoisted(() => [] as boolean[])
const financeReads = vi.hoisted(() => [] as Array<string | undefined>)
const getStudentAccounts = vi.hoisted(() => vi.fn())
const data = vi.hoisted(() => ({
  teacherSections: [] as unknown[],
  attendanceItems: [] as unknown[],
  today: { status: 'ready', taken: 0, total: 0, rate: null, notMarked: [] } as Record<string, unknown>,
  trend: [] as number[],
  canSeeMoney: true,
  finance: null as Record<string, unknown> | null,
  collected: null as Record<string, unknown> | null,
  alerts: [] as unknown[],
  signals: [] as unknown[],
  alertsLoading: false,
  accessSettled: true,
}))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('../../../../lib/shell-context', () => ({
  useOptionalShell: () => null,
  useSettings: () => ({ timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', currency: 'NPR', locale: 'en-US' }),
}))
vi.mock('@edforge/abac', () => ({ useCanAccess: () => data.canSeeMoney }))
vi.mock('@edforge/finance-services', async () => ({
  ...(await vi.importActual<typeof OwedModule>('../../../../../../../packages/finance-services/src/utils/owed')),
  paymentKeys: { studentAccounts: (schoolId: string) => ['studentAccounts', schoolId] },
  getStudentAccounts,
  usePaymentsSummary: () => ({ data: data.collected, isError: false }),
}))
vi.mock('../../../../hooks/useHomeData', () => ({
  formatRate: (rate: number) => rate.toFixed(1),
  useShortMoney: () => (amount: number) => `NPR ${amount}`,
  useHomeAcademicYear: () => ({ data: { yearId: 'year-1', name: '2083-84' } }),
  useHomeYearLabel: (year?: { name?: string } | null) => (year?.name ? '2083' : ''),
  useHomeTeacherSections: () => ({ sections: data.teacherSections, isLoading: false }),
  useSectionAttendanceItems: () => ({ sections: data.attendanceItems, isLoading: false }),
  useTodayAttendance: () => data.today,
  useTodayAttendanceSummary: () => data.today,
  useHomeAttendanceTrend: (_schoolId: string, enabled: boolean) => {
    trendEnabled.push(enabled)
    const chartData = enabled ? data.trend.map((rate) => ({ rate })) : []
    return { chartData, summary: chartData.length ? { avg: data.trend.reduce((a, b) => a + b, 0) / data.trend.length } : null }
  },
  useAcademicsSnapshot: () => ({ totalEnrolled: 655, activeSections: 18 }),
  useFinanceSummary: (schoolId: string | null, academicYear?: string) => {
    financeReads.push(academicYear)
    return { data: schoolId ? data.finance : null }
  },
  useHomeAlerts: () => ({ alerts: data.alerts, isLoading: data.alertsLoading }),
}))
vi.mock('../../../../hooks/useAccessSignals', () => ({ useAccessChecks: () => ({ signals: data.signals, settled: data.accessSettled }) }))
import { PhoneToday } from '../PhoneToday'
import { owedSummary } from '../../../../../../../packages/finance-services/src/utils/owed'

/** The owed model from the year's age buckets ([minDays, invoices, amount]), as useFinanceSummary hands it on (S3-08). */
const owedOf = (rows: Array<[number, number, number]>) => {
  const agingReport = rows.map(([minDays, count, amount]) => ({ label: String(minDays), minDays, maxDays: minDays === 0 ? 0 : minDays === 61 ? null : minDays + 29, count, amount }))
  return owedSummary({ outstanding: agingReport.reduce((n, b) => n + b.amount, 0), agingReport, totalInvoiced: 0, totalCollected: 0 })
}


const section = (id: string, sectionName: string, currentEnrollment: number) => ({
  sectionId: id,
  sectionName,
  sectionNumber: '1',
  courseName: null,
  courseCode: null,
  currentEnrollment,
  maxEnrollment: 45,
  locationRoomNumber: null,
  isActive: true,
})

function show(persona: 'teacher' | 'principal' | 'admin' | 'accountant') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <PhoneToday persona={persona} schoolId={SCHOOL} />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  data.teacherSections = [section('sec-5a', 'Class 5 A', 41), section('sec-6b', 'Class 6 B', 38)]
  data.attendanceItems = [
    { sectionId: 'sec-5a', name: 'Class 5 A', status: 'pending', studentCount: 41, recordedCount: 0 },
    { sectionId: 'sec-6b', name: 'Class 6 B', status: 'taken', studentCount: 38, recordedCount: 38 },
  ]
  data.today = { status: 'ready', taken: 14, total: 18, rate: 93.2, notMarked: [] }
  data.trend = []
  trendEnabled.length = 0
  data.canSeeMoney = true
  // The top-level figures are every year's; the tiles must read the school year's (L-01).
  data.finance = {
    outstanding: 420000, overdue: 4070000, collectionRate: 80, totalCollected: 3830000, totalInvoiced: 26000000, recentPayments: [],
    year: { billed: 2150000, collected: 1460000, notDue: 330000, overdue: 90000, over60: { count: 0, amount: 0 } },
    owed: owedOf([[0, 20, 330000], [1, 3, 90000]]),
  }
  financeReads.length = 0
  data.collected = { netCollected: 45000, completed: { count: 12, amount: 45000 }, partiallyRefunded: { count: 0 } }
  data.alerts = []
  data.signals = []
  data.alertsLoading = false
  data.accessSettled = true
})

describe('Teacher Today', () => {
  it('puts the next class to mark on the brand card with Take attendance, one tap from launch', () => {
    show('teacher')
    expect(screen.getByText('Attendance to take')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Class 5 A' })).toBeInTheDocument()
    const take = screen.getByRole('link', { name: 'Take attendance' })
    expect(take).toHaveAttribute('href', '/academics/classrooms/sec-5a?tab=progress&mode=attendance')
    fireEvent.click(take)
    expect(navigate).toHaveBeenCalledWith({ href: '/academics/classrooms/sec-5a?tab=progress&mode=attendance' })
  })

  it('lists the teacher’s classes with today’s status and no greeting', () => {
    show('teacher')
    const list = screen.getByRole('region', { name: 'Your classrooms' })
    expect(within(list).getByText('Not marked')).toBeInTheDocument()
    expect(within(list).getByText('Marked')).toBeInTheDocument()
    expect(screen.queryByText(/Good (morning|afternoon|evening)/i)).not.toBeInTheDocument()
  })

  it('says so when every class is marked, with no action', () => {
    data.attendanceItems = data.attendanceItems.map((i) => ({ ...(i as object), status: 'taken' }))
    show('teacher')
    expect(screen.getByText('All your classes are marked')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Take attendance' })).not.toBeInTheDocument()
  })

  it('a teacher with no classes gets one card and no empty list', () => {
    data.teacherSections = []
    data.attendanceItems = []
    show('teacher')
    expect(screen.getByText('No classrooms yet')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Your classrooms' })).not.toBeInTheDocument()
  })
})

describe('Principal Today', () => {
  it('opens on the attendance moment: the classes marked, the rate, one way to the rest', () => {
    show('principal')
    expect(screen.getByText('Now · attendance')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: '14 of 18 classes marked' })).toBeInTheDocument()
    expect(screen.getByText('93.2% present')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '14 of 18 classes marked' })).toBeInTheDocument()
    const see = screen.getByRole('link', { name: 'See the 4 classes' })
    expect(see).toHaveAttribute('href', '/academics/classrooms?tab=attendance')
    fireEvent.click(see)
    expect(navigate).toHaveBeenCalledWith({ href: '/academics/classrooms?tab=attendance' })
    expect(screen.queryByText('Your school this morning')).not.toBeInTheDocument()
  })

  it('adds the usual rate once the 30-day trend is in', () => {
    data.trend = [90, 91, 95]
    show('principal')
    expect(screen.getByText('93.2% present · usually 91.0%')).toBeInTheDocument()
  })

  it('every class marked: the day’s rate and the 30-day line, read at once', () => {
    data.today = { status: 'ready', taken: 18, total: 18, rate: 94, notMarked: [] }
    data.trend = [90, 91, 92]
    show('principal')
    expect(screen.getByRole('heading', { level: 2, name: '94.0% present today' })).toBeInTheDocument()
    expect(screen.getByText('Usually 91.0%')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Attendance over the last 30 days, usually 91.0%' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: "See today's attendance" })).toBeInTheDocument()
  })

  it('a quiet day says so, with no action', () => {
    data.today = { status: 'ready', taken: 0, total: 0, rate: null, notMarked: [] }
    show('principal')
    expect(screen.getByRole('heading', { name: 'Nothing needs you right now' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /See the/ })).not.toBeInTheDocument()
  })

  it('while today loads, the card is a skeleton in its own shape, with no numbers', () => {
    data.today = { status: 'loading', taken: 0, total: 0, rate: null, notMarked: [] }
    show('principal')
    expect(screen.getByRole('status', { name: 'Loading today' })).toBeInTheDocument()
    expect(screen.queryByText(/classes marked/)).not.toBeInTheDocument()
  })

  it('a day with no school says so instead of an empty card', () => {
    data.today = { status: 'no_school', taken: 0, total: 0, rate: null, notMarked: [] }
    show('principal')
    expect(screen.getByText('No school today')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /See the/ })).not.toBeInTheDocument()
  })

  it('this year so far: fees collected of billed in amounts, never a percentage, and the students', () => {
    data.trend = [90, 92]
    show('principal')
    const year = screen.getByRole('region', { name: 'This year so far' })
    const fees = within(year).getByRole('link', { name: /Fees collected/ })
    expect(fees).toHaveAttribute('href', '/finance')
    // L-01: the school year's figures, from Finance's read for the same year, with the scope said.
    expect(financeReads.length).toBeGreaterThan(0)
    expect(financeReads.every((y) => y === '2083-84')).toBe(true)
    expect(within(fees).getByText('This school · 2083')).toBeInTheDocument()
    expect(within(fees).getByText('NPR 1460000 of NPR 2150000 billed')).toBeInTheDocument()
    expect(within(fees).getByText('NPR 90000 late')).toBeInTheDocument()
    expect(fees.textContent).not.toMatch(/%/)
    const students = within(year).getByRole('link', { name: /Students/ })
    expect(students).toHaveAttribute('href', '/academics/students')
    expect(within(students).getByText('655')).toBeInTheDocument()
    expect(within(students).getByText('in 18 classrooms')).toBeInTheDocument()
    expect(within(students).getByText('91.0% attendance, 30 days')).toBeInTheDocument()
  })

  it('leaves money out for someone who may not see billing', () => {
    data.canSeeMoney = false
    show('principal')
    expect(screen.queryByText('Fees collected')).not.toBeInTheDocument()
  })

  it('reads the 30-day trend only once the year tiles come near the screen', () => {
    const observe = vi.fn()
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = observe
        disconnect() {}
      },
    )
    try {
      show('principal')
      expect(observe).toHaveBeenCalled()
      expect(trendEnabled.every((enabled) => enabled === false)).toBe(true)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('Also now: at most three rows, each a link with its description in full', () => {
    data.alerts = [
      { id: 'a1', severity: 'critical', title: 'NPR 90000 overdue', description: 'Collection rate 80.0%', href: '/finance/payments', module: 'finance' },
      { id: 'a2', severity: 'warning', title: '12 students below 75% attendance', description: 'Today 93.2% · 30-day average 91.0%', href: '/academics/students?check=low_attendance', module: 'academics' },
      { id: 'a3', severity: 'warning', title: 'Third', href: '/a', module: 'academics' },
      { id: 'a4', severity: 'warning', title: 'Fourth', href: '/b', module: 'academics' },
    ]
    show('principal')
    const also = screen.getByRole('region', { name: 'Also now' })
    expect(within(also).getAllByRole('listitem')).toHaveLength(3)
    const row = within(also).getByRole('link', { name: /12 students below 75% attendance/ })
    expect(row).toHaveAttribute('href', '/academics/students?check=low_attendance')
    expect(within(row).getByText('Today 93.2% · 30-day average 91.0%')).not.toHaveClass('truncate')
    expect(within(also).getByText('Urgent')).toBeInTheDocument()
    expect(within(also).queryByText('Fourth')).not.toBeInTheDocument()
  })

  it('holds Also now on its skeleton until the alerts have answered, then draws it once (L-10)', () => {
    data.alertsLoading = true
    data.alerts = [{ id: 'a1', severity: 'critical', title: 'NPR 90000 overdue', href: '/finance/payments', module: 'finance' }]
    const { rerender } = show('principal')
    expect(screen.getByRole('status', { name: 'Checking what else needs you' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Also now' })).not.toBeInTheDocument()
    data.alertsLoading = false
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <PhoneToday persona="principal" schoolId={SCHOOL} />
      </QueryClientProvider>,
    )
    expect(screen.queryByRole('status', { name: 'Checking what else needs you' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Also now' })).getByText('NPR 90000 overdue')).toBeInTheDocument()
  })
})

describe('Organization admin Today', () => {
  it('shows the school’s moment and no list of other schools (they live in the Schools tab)', () => {
    show('admin')
    expect(screen.getByRole('heading', { level: 2, name: '14 of 18 classes marked' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Your other schools' })).not.toBeInTheDocument()
  })

  it('adds the access checks to Also now', () => {
    const onAction = vi.fn()
    data.signals = [{ id: 's1', severity: 'warn', domain: 'Access', title: '2 invitations expired', description: 'Send them again', fix: { label: 'Review', onAction } }]
    show('admin')
    fireEvent.click(within(screen.getByRole('region', { name: 'Also now' })).getByRole('button', { name: /2 invitations expired/ }))
    expect(onAction).toHaveBeenCalled()
  })

  it('waits for the access checks too before Also now renders (L-10)', () => {
    data.accessSettled = false
    data.alerts = [{ id: 'a1', severity: 'critical', title: 'NPR 90000 overdue', href: '/finance/payments', module: 'finance' }]
    show('admin')
    expect(screen.getByRole('status', { name: 'Checking what else needs you' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Also now' })).not.toBeInTheDocument()
  })
})

describe('Accountant Today — counter first', () => {
  it('finds a student and opens the counter on them', async () => {
    getStudentAccounts.mockResolvedValue({
      items: [
        { id: 'acc-1', studentId: 'stu-1', studentName: 'Student One', balance: 12500, gradeLevel: '5' },
        { id: 'acc-2', studentId: 'stu-2', studentName: 'Student Two', balance: 0 },
      ],
    })
    show('accountant')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'stu' } })
    const results = await screen.findByRole('region', { name: 'Students' }, { timeout: 2000 })
    expect(getStudentAccounts).toHaveBeenCalledWith(SCHOOL, { search: 'stu', limit: 6 })
    const first = await within(results).findByRole('link', { name: /Student One/ })
    expect(first).toHaveAttribute('href', '/finance/payments/record?studentId=stu-1')
    expect(within(first).getByText('Grade 5')).toBeInTheDocument()
    expect(within(results).getByText('Paid up')).toBeInTheDocument()
  })

  it('shows today’s takings and the latest payments, each reopening its receipt', () => {
    data.finance = {
      outstanding: 420000,
      overdue: 0,
      collectionRate: 80,
      year: { billed: 0, collected: 0, notDue: 420000, overdue: 0, over60: { count: 0, amount: 0 } },
      owed: owedOf([[0, 20, 420000]]),
      recentPayments: [{ id: 'pay-1', amount: 4000, gateway: 'cash', status: 'completed', receiptNumber: 'RCPT-0001', createdAt: '2026-11-30T04:00:00Z' }],
    }
    show('accountant')
    expect(screen.getByRole('link', { name: /Collected today · 12 payments/ })).toHaveAttribute('href', '/finance/payments')
    expect(screen.getByRole('link', { name: /RCPT-0001/ })).toHaveAttribute('href', '/finance/payments/pay-1/receipt')
    const followUp = screen.getByRole('region', { name: 'To follow up' })
    expect(within(followUp).getByRole('link', { name: /Owed/ })).toHaveAttribute('href', '/finance/accounts?chip=owes')
    expect(within(followUp).getByText('This school · 2083')).toBeInTheDocument()
    expect(within(followUp).queryByText('Late')).not.toBeInTheDocument()
  })

  it('sends no search below two letters', async () => {
    show('accountant')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 's' } })
    await new Promise((resolve) => setTimeout(resolve, 400))
    await waitFor(() => expect(getStudentAccounts).not.toHaveBeenCalled())
  })
})
