/**
 * The admin's and the principal's Today (Shell Today, P-0): the lead figure,
 * the day bell by bell with what needs someone hung on its hour, and beside it
 * only what has no hour. Fixed at 10:48 in Kathmandu on 7 December 2026.
 */
import type * as OwedModule from '../../../../../../packages/finance-services/src/utils/owed'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { SCHOOLS } from '@/test/personas'

const SCHOOL = SCHOOLS.scoggins.id
const navigate = vi.hoisted(() => vi.fn())
const data = vi.hoisted(() => ({
  user: null as Record<string, unknown> | null,
  mine: { state: 'unknown', sections: [] } as { state: string; sections: unknown[]; timetable?: unknown },
  byGrade: null as Record<string, unknown> | null,
  denied: new Set<string>(),
  year: { data: { yearId: 'year-1', name: '2083-84' } as unknown, isSuccess: true, isError: false, isLoading: false },
  detail: {} as Record<string, unknown>,
  staff: 3 as number | undefined,
  onStaff: undefined as number | undefined,
  exams: { count: 2, exam: 'Term 3' } as { count: number; exam: string | null } | undefined,
  collected: null as Record<string, unknown> | null,
  feesEnabled: [] as boolean[],
  feesFrom: [] as string[],
  finance: null as Record<string, unknown> | null,
  drafts: undefined as number | undefined,
  teacherSections: [] as unknown[],
  attendanceItems: [] as unknown[],
  today: { status: 'ready', taken: 0, total: 0, rate: null } as Record<string, unknown>,
  periods: null as { items: unknown[] } | null,
  shell: null as { user: { tenantId: string }; onboardingCompletedAt: string | null } | null,
  noClasswork: null as number | null | undefined,
  noClassworkMine: null as number | null | undefined,
}))

vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (select: (s: unknown) => unknown) => select({ user: data.user }) }))
vi.mock('../../../hooks/useSetupAttention', () => ({ useSetupAttention: () => ({ data: { items: [], unchecked: [] }, isError: false }) }))
vi.mock('../../../hooks/useMySections', () => ({ useMySections: () => data.mine }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('../../../lib/shell-context', () => ({
  useSettings: () => ({ timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', currency: 'NPR', locale: 'en-US' }),
  useSchoolConfiguration: () => ({}),
  useTenant: () => ({ archetype: 'GENERIC' }),
  useOptionalShell: () => data.shell,
}))
vi.mock('../../../hooks/useHomeGreeting', () => ({ useHomeGreeting: () => ({ greeting: 'Good morning', date: 'Monday 7 December' }) }))
vi.mock('@edforge/abac', () => ({
  isSchoolLead: (user: { globalRole?: string; schoolRoles?: Record<string, string[]> } | null, schoolId: string) =>
    !!user && (user.globalRole === 'TenantAdmin' || (user.schoolRoles?.[schoolId] ?? []).some((r) => r === 'Principal' || r === 'VicePrincipal')),
  usePermissionCheck: () => (ctx: { resource: string }) => !data.denied.has(ctx.resource),
  useAcadFlag: () => false,
  useCanAccess: () => true,
}))
vi.mock('@edforge/finance-services', async () => ({
  ...(await vi.importActual<typeof OwedModule>('../../../../../../packages/finance-services/src/utils/owed')),
  usePaymentsSummary: (_school: string, _period: unknown, options?: { enabled?: boolean }) => {
    data.feesEnabled.push(options?.enabled !== false)
    data.feesFrom.push((_period as { from: string }).from)
    return options?.enabled === false ? { data: undefined, isLoading: false, isError: false } : { data: data.collected ?? undefined, isLoading: false, isError: false }
  },
}))
vi.mock('../../../hooks/useClassPeriods', () => ({
  useClassPeriods: () => ({ data: data.periods ?? undefined, isLoading: false }),
}))
vi.mock('../../../hooks/useHomeData', () => ({
  staffSummaryKey: (schoolId: string) => ['staff', 'summary', schoolId],
  useShortMoney: () => (amount: number) => `NPR ${amount / 100000} lakh`,
  useHomeAcademicYear: () => data.year,
  useTodayAttendanceDetail: () => data.detail,
  useClassroomsWithoutClasswork: (_school: string, _year: string, own?: readonly string[]) => (own ? data.noClassworkMine : data.noClasswork),
  useMarksToEnter: () => null,
  useUpcoming: () => ({ data: undefined }),
  useStaffToday: () => (data as { staffToday?: unknown }).staffToday,
  useCalendarAhead: () => ({ data: (data as { ahead?: unknown }).ahead, isLoading: false }),
  useStaffCantSignIn: (_school: string, enabled: boolean) => (enabled ? data.staff : undefined),
  useStaffOnStaff: (_school: string, enabled: boolean) => (enabled ? data.onStaff : undefined),
  useExamResultsReady: (_school: string, _year: string, enabled: boolean) => ({ data: enabled ? data.exams : undefined, isLoading: false }),
  useFinanceSummary: (schoolId: string | null) => ({ data: schoolId ? data.finance : null, isLoading: false }),
  useDraftInvoiceCount: () => data.drafts,
  useMyStudentsTotal: () => null,
  useHomeTeacherSections: () => ({ sections: data.teacherSections, isLoading: false }),
  useSectionAttendanceItems: () => ({ sections: data.attendanceItems, isLoading: false }),
  useTodayAttendance: () => data.today,
  useTodayByGrade: (schoolId: string | null) => (schoolId ? data.byGrade : null),
}))
import { TodayPage } from '../TodayPage'

const ROLE = { principal: 'Principal' } as const
function show(persona: 'principal' | 'admin') {
  data.user =
    persona === 'admin'
      ? { id: 'u-admin', globalRole: 'TenantAdmin', assignments: {}, schoolRoles: {} }
      : { id: 'u-principal', globalRole: 'User', assignments: { [SCHOOL]: ROLE.principal }, schoolRoles: { [SCHOOL]: [ROLE.principal] } }
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <TodayPage schoolId={SCHOOL} />
    </QueryClientProvider>,
  )
}

const period = (n: number, start: string, end: string) => ({ periodId: `p${n}`, classPeriodName: `Period ${n}`, startTime: start, endTime: end, periodType: 'instructional', sortOrder: n, isAcademic: true })
const PERIODS = [
  period(1, '10:00', '10:45'),
  period(2, '10:45', '11:30'),
  period(3, '11:30', '12:15'),
  { periodId: 'lunch', classPeriodName: 'Lunch', startTime: '12:15', endTime: '13:00', periodType: 'lunch', sortOrder: 4, isAcademic: false },
  period(5, '13:00', '13:45'),
  period(6, '13:45', '14:30'),
  period(7, '14:30', '15:15'),
]
const room = (id: string, name: string, done: boolean) => ({ sectionId: id, name, isComplete: done, keepsDailyRegister: true })
const day = () => screen.getByRole('region', { name: 'The school day, period by period' })
const row = (time: string) => within(day()).getByText(time).closest('li') as HTMLElement

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-07T05:03:00Z'), toFake: ['Date'] })
  vi.clearAllMocks()
  data.denied = new Set()
  data.year = { data: { yearId: 'year-1', name: '2083-84' }, isSuccess: true, isError: false, isLoading: false }
  data.detail = {
    status: 'ready',
    sections: [room('a', 'Grade 7 B', false), room('b', 'Grade 5 A', false), ...Array.from({ length: 8 }, (_, i) => room(`r${i}`, `Grade ${i + 1} C`, true))],
    students: { marked: 113, enrolled: 272, rate: 96, absent: 5 },
    classroomsInYear: 10,
  }
  data.staff = undefined
  data.onStaff = 52
  ;(data as { staffToday?: unknown }).staffToday = { away: 3, notSignedIn: 2 }
  data.exams = { count: 2, exam: 'Term 3' }
  data.collected = { netCollected: 273200, completed: { count: 11, amount: 273200 }, partiallyRefunded: { count: 0 }, refunded: { count: 0 } }
  data.feesEnabled = []
  data.feesFrom = []
  data.finance = null
  data.periods = { items: PERIODS }
  data.shell = null
  ;(data as { ahead?: unknown }).ahead = undefined
  localStorage.clear()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('the lead', () => {
  it('says how many students are in, then the week’s money, the staff in and the classes in session', () => {
    show('admin')
    expect(screen.getByText('This morning, so far')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: '108 of 272 students are in' })).toBeInTheDocument()
    expect(screen.getByText(/collected this week/).closest('p')).toHaveTextContent('NPR 2,73,200 collected this week · 47 of 52 staff in · 10 classes in session')
    // The money is the week's: the summary is read from the first day of the school's week, not today alone.
    expect(data.feesFrom.at(-1)).toBe('2026-12-06')
  })

  it("never shows a principal or someone who may not see billing the week's money", () => {
    show('principal')
    expect(screen.queryByText(/collected this week/)).toBeNull()
    data.denied.add('billing')
    show('admin')
    expect(screen.queryAllByText(/collected this week/)).toHaveLength(0)
  })

  it('says every student is marked once the day is complete with no one absent', () => {
    data.detail = { ...data.detail, students: { marked: 272, enrolled: 272, rate: 100, absent: 0 } }
    show('admin')
    expect(screen.getByRole('heading', { level: 2, name: 'All 272 students are marked' })).toBeInTheDocument()
  })
})

describe('the day', () => {
  it('runs bell by bell: past, now with the bell, next, the break, quiet periods folded, home time', () => {
    show('admin')
    expect(row('10:00 AM')).toHaveClass('st-past')
    expect(row('10:45 AM')).toHaveClass('st-now')
    expect(row('10:45 AM')).toHaveTextContent('10:48 AMBell in 42 min')
    expect(row('11:30 AM')).toHaveClass('st-next')
    expect(row('12:15 PM')).toHaveTextContent('45 minutes.')
    expect(row('1:00 PM')).toHaveTextContent('Periods 5 to 7')
    expect(row('3:15 PM')).toHaveTextContent('Home time')
  })

  it('hangs the classes that did not take attendance on the first period, with a link to them', () => {
    show('principal')
    const first = row('10:00 AM')
    expect(first).toHaveTextContent('Grade 7 B and Grade 5 A didn’t take attendance')
    expect(first).toHaveTextContent('Period 1 ended at 10:45 AM.')
    expect(within(first).getByRole('link', { name: 'See the 2 classes' })).toHaveAttribute('href', '/academics/classrooms?tab=attendance')
  })

  it('counts them past two, and says every class took attendance once they all have', () => {
    data.detail = { ...data.detail, sections: [room('a', 'A', false), room('b', 'B', false), room('c', 'C', false)] }
    show('admin')
    expect(row('10:00 AM')).toHaveTextContent('3 classes didn’t take attendance')
    data.detail = { ...data.detail, sections: [room('a', 'A', true)] }
    show('admin')
    expect(screen.getByText('Every class has taken attendance.')).toBeInTheDocument()
  })

  it('without a bell schedule there is no day to draw, and the lead still stands', () => {
    data.periods = { items: [] }
    show('admin')
    expect(screen.queryByRole('region', { name: 'The school day, period by period' })).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: '108 of 272 students are in' })).toBeInTheDocument()
  })
})

describe('what has no hour', () => {
  it("the admin's jobs, then Not on the clock with a button naming each result", () => {
    data.staff = 3
    show('admin')
    const side = screen.getByRole('complementary', { name: 'Not tied to a time' })
    const jobs = within(side).getByRole('navigation', { name: 'Your usual jobs' })
    expect(within(jobs).getAllByRole('link').map((a) => a.textContent)).toEqual(['Take a payment', 'Admit a student'])
    const needs = within(side).getByRole('region', { name: 'Not on the clock' })
    expect(needs).toHaveTextContent('2 exams ready to publish')
    expect(within(needs).getByRole('link', { name: 'See results' })).toHaveAttribute('href', '/academics/exams')
    // Attendance hangs on its hour, never twice.
    expect(needs).not.toHaveTextContent(/classes? (not|still)/)
  })

  it("the principal's job is an event, and the week ahead sits beside the day", () => {
    ;(data as { ahead?: unknown }).ahead = {
      exams: [{ examName: 'Second term exams', startDate: '2026-12-11', status: 'scheduled' }],
      blocks: [{ blockName: 'Parent meeting, Grade 7', startDate: '2026-12-10' }, { blockName: 'Next month', startDate: '2027-01-20' }],
    }
    show('principal')
    const side = screen.getByRole('complementary', { name: 'Not tied to a time' })
    expect(within(within(side).getByRole('navigation', { name: 'Your usual jobs' })).getAllByRole('link').map((a) => a.textContent)).toEqual(['Add an event'])
    const week = within(side).getByRole('region', { name: 'This week' })
    expect(within(week).getAllByRole('link').map((a) => a.textContent)).toEqual([
      'ThursdayDec 10Parent meeting, Grade 7',
      'FridayDec 11Second term examsExams',
      '2 events in the next 7 daysSee the calendar',
    ])
  })

  it("the admin's counter: today's payments so far, the latest two", () => {
    data.finance = {
      aging: [],
      recentPayments: [
        { id: 'p1', amount: 12500, gateway: 'cash', status: 'completed', studentName: 'Aarati Tamang', paidAt: '2026-12-07T05:01:00Z', createdAt: '2026-12-07T05:01:00Z' },
        { id: 'p2', amount: 4800, gateway: 'khalti', status: 'completed', studentName: 'Bipin Thapa', paidAt: '2026-12-07T04:53:00Z', createdAt: '2026-12-07T04:53:00Z' },
        { id: 'p3', amount: 2000, gateway: 'cash', status: 'completed', studentName: 'Old', paidAt: '2026-12-06T04:53:00Z', createdAt: '2026-12-06T04:53:00Z' },
        { id: 'p4', amount: 900, gateway: 'cash', status: 'failed', studentName: 'Failed', paidAt: '2026-12-07T04:00:00Z', createdAt: '2026-12-07T04:00:00Z' },
      ],
    }
    show('admin')
    const counter = screen.getByRole('region', { name: 'The counter this morning' })
    expect(counter).toHaveTextContent('2 payments, NPR 17,300, as of 10:48 AM.')
    expect(counter).toHaveTextContent('Aarati Tamang')
    expect(counter).not.toHaveTextContent('Old')
    expect(within(counter).getByRole('link', { name: 'See all payments today, in Finance' })).toHaveAttribute('href', '/finance/payments')
  })

  it("counts the whole morning from the day's total, and names each payer's grade", () => {
    data.finance = {
      aging: [],
      cashToday: { date: '2026-12-07', total: 38400, paymentCount: 14, byMethod: {}, lastPaymentAt: null },
      recentPayments: [
        { id: 'p1', amount: 12500, gateway: 'cash', status: 'completed', studentName: 'Aarati Tamang', gradeLevel: '4 A', paidAt: '2026-12-07T05:01:00Z', createdAt: '2026-12-07T05:01:00Z' },
      ],
    }
    show('admin')
    const counter = screen.getByRole('region', { name: 'The counter this morning' })
    expect(counter).toHaveTextContent('14 payments, NPR 38,400, as of 10:48 AM.')
    expect(counter).toHaveTextContent('Aarati Tamang, 4 A')
  })

  it('the admin sees the late invoices: how many, how much, how late', () => {
    data.finance = {
      aging: [
        { minDays: 0, maxDays: 0, count: 40, amount: 900000 },
        { minDays: 1, maxDays: 30, count: 12, amount: 146000 },
      ],
      recentPayments: [],
    }
    show('admin')
    const needs = screen.getByRole('region', { name: 'Not on the clock' })
    expect(needs).toHaveTextContent('12 invoices are late')
    expect(needs).toHaveTextContent('NPR 1,46,000 · up to 30 days late')
    expect(within(needs).getByRole('link', { name: 'See 12 late invoices' })).toHaveAttribute('href', '/finance/invoices?late=true')
  })
})

describe('a school still setting up', () => {
  it('keeps the earlier Today until it has a year and classes', () => {
    data.detail = { ...data.detail, classroomsInYear: 0 }
    show('admin')
    expect(screen.queryByRole('region', { name: 'The school day, period by period' })).toBeNull()
  })
})
