/**
 * Today on a tablet or desktop (P-1, round 4 T band): per role, the band's
 * head row with the page's one title, the picture strip (classrooms for the
 * admin and the principal, periods for a teacher, payments for an
 * accountant), the phone's figures as columns with their go links, and Needs
 * you as a panel. The fixture is the phone's (PortraitToday.test), so the
 * two widths are checked against the same reads.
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
  useStaffToday: () => undefined,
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
import { NoSchoolToday } from '../WideToday'
import { TodayPage } from '../TodayPage'
import { owedSummary } from '../../../../../../packages/finance-services/src/utils/owed'

const owedOf = (rows: Array<[number, number, number]>) => {
  const agingReport = rows.map(([minDays, count, amount]) => ({ label: String(minDays), minDays, maxDays: minDays === 0 ? 0 : minDays === 61 ? null : minDays + 29, count, amount }))
  return owedSummary({ outstanding: agingReport.reduce((n, b) => n + b.amount, 0), agingReport, totalInvoiced: 0, totalCollected: 0 })
}

const ROLE = { principal: 'Principal', teacher: 'Teacher', accountant: 'Accountant' } as const

/** The persona as a signed-in user at the school; a teacher may not see billing. */
function signIn(persona: 'teacher' | 'principal' | 'admin' | 'accountant') {
  data.user =
    persona === 'admin'
      ? { id: 'u-admin', globalRole: 'TenantAdmin', assignments: {}, schoolRoles: {} }
      : { id: `u-${persona}`, globalRole: 'User', assignments: { [SCHOOL]: ROLE[persona] }, schoolRoles: { [SCHOOL]: [ROLE[persona]] } }
  if (persona === 'teacher') data.denied.add('billing')
}

function show(persona: 'teacher' | 'principal' | 'admin' | 'accountant') {
  signIn(persona)
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <TodayPage schoolId={SCHOOL} />
    </QueryClientProvider>,
  )
}

const band = () => screen.getByRole('region', { name: 'Today' })
/** The band's column labels, in order. */
const columns = () => within(band()).getAllByRole('link').filter((a) => !a.closest('ul, ol')).map((a) => a.textContent?.replace('→', '').trim())
const needs = () => within(screen.getByRole('region', { name: 'Needs you' })).getAllByRole('link').map((a) => a.textContent)

/** Ten classrooms, four taken: "1 A" to "4 A" taken, "5 A" to "10 A" not. */
const ROOMS = Array.from({ length: 10 }, (_, i) => ({ id: `s${i + 1}`, name: `Grade ${i + 1} A`, done: i < 4 }))

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  data.noClasswork = null
  data.noClassworkMine = null
  vi.clearAllMocks()
  data.denied = new Set()
  data.user = null
  data.mine = { state: 'unknown', sections: [] }
  data.byGrade = null
  data.year = { data: { yearId: 'year-1', name: '2083-84' }, isSuccess: true, isError: false, isLoading: false }
  data.detail = {
    status: 'ready',
    sections: ROOMS.map((r) => ({ sectionId: r.id, name: r.name, isComplete: r.done })),
    students: { marked: 113, enrolled: 272, rate: 92 },
    classroomsInYear: 10,
  }
  data.attendanceItems = ROOMS.map((r, i) => ({
    sectionId: r.id,
    name: r.name,
    status: r.done ? 'taken' : 'pending',
    studentCount: 30,
    recordedCount: r.done ? 30 : 0,
    ...(r.done && { presentCount: 29 - i }),
  }))
  data.staff = 3
  data.onStaff = undefined
  data.exams = { count: 2, exam: 'Term 3' }
  data.collected = { netCollected: 110700, completed: { count: 11, amount: 110700 }, partiallyRefunded: { count: 0 }, refunded: { count: 0 } }
  data.feesEnabled = []
  data.finance = null
  data.drafts = undefined
  data.periods = null
  data.teacherSections = []
  data.shell = null
  localStorage.clear()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('the frame', () => {
  it("heads the page with its one title and the day, above the band", () => {
    show('admin')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument()
    expect(screen.getByText('Monday 7 December')).toBeInTheDocument()
    expect(within(band()).queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })

  it("names the school's classrooms and students after the day, and leaves out what it can't count", () => {
    show('admin')
    expect(within(band()).getByText('10 classrooms')).toBeInTheDocument()
    expect(within(band()).getByText('272 students')).toBeInTheDocument()
    data.detail = { ...data.detail, students: null, classroomsInYear: null }
    show('principal')
    expect(within(screen.getAllByRole('region', { name: 'Today' })[1]).queryByText(/students$/)).not.toBeInTheDocument()
  })

  it('counts the staff on staff from the staff summary, and says nothing without it (#921)', () => {
    show('admin')
    expect(within(band()).queryByText('24 staff')).not.toBeInTheDocument()
    data.onStaff = 24
    show('principal')
    expect(within(screen.getAllByRole('region', { name: 'Today' })[1]).getByText('24 staff')).toBeInTheDocument()
  })
})

describe('the admin', () => {
  it('lists attendance by grade, Nursery first, with "—" for a grade not marked yet', () => {
    data.byGrade = {
      '2': { total: 60, present: 55, absent: 5, recordedCount: 60 },
      NUR: { total: 40, present: 38, absent: 2, recordedCount: 40 },
      '10': { total: 50, present: 0, absent: 0, recordedCount: 0 },
      '7': { total: 0, present: 0, absent: 0 },
    }
    show('admin')
    const rows = within(screen.getByRole('region', { name: 'Attendance by grade' })).getAllByRole('listitem')
    expect(rows.map((r) => r.textContent)).toEqual(['Nursery2 absent38 of 40 present', 'Grade 25 absent55 of 60 present', 'Grade 10Not marked yet—'])
  })

  it('has no grade section on a day off or without the overview', () => {
    show('admin')
    expect(screen.queryByRole('region', { name: 'Attendance by grade' })).not.toBeInTheDocument()
  })

  it("shows the phone's figures as columns, each with its go link", () => {
    show('admin')
    expect(columns()).toEqual(['See the 6 classes', 'Open Finance', 'Invite them', 'Review'])
    expect(within(band()).getByText('113')).toBeInTheDocument()
    expect(within(band()).getByText('of 272 marked')).toBeInTheDocument()
    expect(within(band()).getByText('NPR 1,10,700')).toBeInTheDocument()
  })

  it('leaves out of Needs you what a column already carries, and never calls that a clear day', () => {
    show('admin')
    expect(screen.queryByRole('region', { name: 'Needs you' })).not.toBeInTheDocument()
    expect(screen.queryByText('Nothing needs you right now')).not.toBeInTheDocument()
  })
})

describe('the principal', () => {
  it('reads the same figures as the admin; Needs you keeps what no column shows', () => {
    show('principal')
    expect(within(band()).getByText('of 272 marked')).toBeInTheDocument()
    expect(needs()).toEqual(['3 staff can’t sign in'])
  })

  it('shows fees today where the phone names the classes not marked, for information: it opens nothing (no Finance place)', () => {
    show('principal')
    expect(within(band()).getByText('NPR 1,10,700')).toBeInTheDocument()
    expect(within(band()).queryByText('Not marked yet')).not.toBeInTheDocument()
    expect(columns()).toEqual(['See the 6 classes', 'Review'])
    expect(data.feesEnabled).toContain(true)
  })
})

describe('the done state (today-done)', () => {
  /** 2:00, every classroom taken and every enrolled student marked. */
  const allMarked = () => {
    data.detail = {
      ...data.detail,
      sections: ROOMS.map((r) => ({ sectionId: r.id, name: r.name, isComplete: true })),
      students: { marked: 272, enrolled: 272, rate: 94.1, absent: 16 },
    }
    data.attendanceItems = ROOMS.map((r, i) => ({ sectionId: r.id, name: r.name, status: 'taken', studentCount: 30, recordedCount: 30, presentCount: i === 9 ? 25 : 28 }))
  }

  it('says the share present and the absent once every student is marked; the classrooms row leaves Needs you', () => {
    allMarked()
    show('principal')
    expect(within(band()).getByText('of 272 marked')).toBeInTheDocument()
    expect(within(band()).getByText('94% present · 16 absent · all 10 classrooms marked')).toBeInTheDocument()
    expect(needs()).toEqual(['3 staff can’t sign in'])
  })

  it('never shows a share present while a student is still to mark, even with every classroom taken', () => {
    allMarked()
    data.detail = { ...data.detail, students: { marked: 270, enrolled: 272, rate: 94.1, absent: 16 } }
    show('principal')
    expect(within(band()).queryByText(/% present/)).not.toBeInTheDocument()
    expect(within(band()).getByText('10 of 10 classrooms marked')).toBeInTheDocument()
  })

  it('says nothing needs the person only when every source answered and is clear', () => {
    allMarked()
    data.staff = 0
    data.exams = { count: 0, exam: null }
    data.finance = { accountsOver30: 0 }
    show('admin')
    expect(within(screen.getByRole('region', { name: 'Needs you' })).getByText('Nothing needs you right now')).toBeInTheDocument()
  })

  it('a failed read is not a clear day: no all-clear when a source did not answer', () => {
    allMarked()
    data.staff = 0
    data.exams = undefined
    data.finance = { accountsOver30: 0 }
    show('admin')
    expect(screen.queryByText('Nothing needs you right now')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Needs you' })).not.toBeInTheDocument()
  })

  it('an attendance overview that failed is not a clear day either', () => {
    data.detail = { status: 'failed', sections: [], students: null, classroomsInYear: 10 }
    data.staff = 0
    data.exams = { count: 0, exam: null }
    data.finance = { accountsOver30: 0 }
    show('admin')
    expect(screen.queryByText('Nothing needs you right now')).not.toBeInTheDocument()
  })
})

describe('the teacher', () => {
  const section = (sectionId: string, sectionName: string, courseName: string, roomNumber: string, meetings: unknown[]) => ({
    sectionId, sectionName, courseName, roomNumber, meetings, sectionNumber: '1', courseCode: null, currentEnrollment: 34, maxEnrollment: 40, locationRoomNumber: null, isActive: true,
  })
  const period = (periodId: string, startTime: string, endTime: string, periodType = 'instructional', classPeriodName = periodId) => ({ periodId, startTime, endTime, periodType, classPeriodName })

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    // 11:05 in Kathmandu: Class 7 B began at 11:00.
    vi.setSystemTime(new Date('2026-12-07T05:20:00Z'))
    data.teacherSections = [
      section('6a', 'Class 6 A', 'English', '8', [{ dayOfWeek: 1, classPeriodId: 'p1' }]),
      section('7b', 'Class 7 B', 'Science', '12', [{ dayOfWeek: 1, classPeriodId: 'p2' }]),
    ]
    data.attendanceItems = [
      { sectionId: '6a', name: 'Class 6 A', status: 'taken' },
      { sectionId: '7b', name: 'Class 7 B', status: 'pending' },
    ]
    data.detail = { status: 'ready', sections: [], students: null, classroomsInYear: 2 }
    data.today = { status: 'ready', taken: 1, total: 2, rate: 95 }
    data.periods = { items: [period('p1', '10:00', '10:45'), period('lunch', '10:45', '11:00', 'lunch', 'Lunch'), period('p2', '11:00', '11:45')] }
  })

  it("draws the day's periods with the class up next marked, then Up next and Your day", () => {
    show('teacher')
    const items = within(screen.getByRole('list', { name: 'Your periods today' })).getAllByRole('listitem')
    expect(items.map((li) => li.textContent)).toEqual(['10:00Class 6 ARoom 8', '10:45Lunch10:45 to 11:00', '11:00Class 7 BNot marked'])
    expect(within(items[2]).getByRole('link')).toHaveAttribute('href', '/academics/classrooms/7b?tab=progress&mode=attendance')
    expect(columns()).toEqual(['Take attendance', 'See timetable'])
    expect(needs()).toEqual(['Class 7 B attendance not taken'])
  })

  it('names how many classes the teacher has today after the day; without a timetable, no strip and no count', () => {
    const { unmount } = show('teacher')
    expect(within(band()).getByText('Your 2 classrooms')).toBeInTheDocument()
    unmount()
    data.periods = { items: [] }
    show('teacher')
    expect(within(band()).queryByText(/^Your \d/)).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Your periods today' })).not.toBeInTheDocument()
    expect(within(band()).getByText('Class 7 B')).toBeInTheDocument()
  })
  it('a principal who also teaches gets the school and their own classes on one page (C-01)', () => {
    data.mine = { state: 'ready', sections: data.teacherSections }
    data.user = { id: 'u-pt', globalRole: 'User', assignments: { [SCHOOL]: 'Principal' }, schoolRoles: { [SCHOOL]: ['Principal', 'Teacher'] } }
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <TodayPage schoolId={SCHOOL} />
      </QueryClientProvider>,
    )
    // The school's columns, then the teacher's; no strip of one job's own.
    expect(columns()).toContain('Take attendance')
    expect(columns().indexOf('Review')).toBeLessThan(columns().indexOf('Take attendance'))
    expect(screen.queryByRole('list', { name: 'Your periods today' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Your classes today' })).getAllByRole('listitem').length).toBeGreaterThan(0)
    expect(needs()).toContain('Class 7 B attendance not taken')
  })

  it("a leader's classes take the date's bell times and say who covers them (R4B-11)", () => {
    const tt = (over: Record<string, unknown>) => ({ order: 1, sectionName: '', periodName: null, room: null, courseName: null, staff: [], cover: null, attendanceTaken: null, ...over })
    data.mine = {
      state: 'ready',
      sections: data.teacherSections,
      timetable: {
        date: '2026-12-07',
        schoolId: SCHOOL,
        isSchoolDay: true,
        bell: null,
        periods: [
          tt({ classPeriodId: 'p1', sectionId: '6a', startTime: '09:30', endTime: '10:15', cover: { substituteStaffId: 'st-2', substituteName: 'Sita Rai' } }),
          tt({ classPeriodId: 'p2', sectionId: '7b', startTime: null, endTime: null }),
        ],
      },
    } as never
    data.user = { id: 'u-pt', globalRole: 'User', assignments: { [SCHOOL]: 'Principal' }, schoolRoles: { [SCHOOL]: ['Principal', 'Teacher'] } }
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <TodayPage schoolId={SCHOOL} />
      </QueryClientProvider>,
    )
    const rows = within(screen.getByRole('region', { name: 'Your classes today' })).getAllByRole('listitem').map((li) => li.textContent)
    expect(rows[0]).toContain('9:30')
    expect(rows[0]).toContain('Covered by Sita Rai')
    expect(rows.some((r) => r?.includes('11:00') && r.includes('Class 7 B'))).toBe(true)
  })

  it('a leader who teaches nothing has no teach job', () => {
    data.mine = { state: 'ready', sections: [] }
    show('principal')
    expect(columns()).not.toContain('Take attendance')
    expect(screen.queryByRole('region', { name: 'Your classes today' })).not.toBeInTheDocument()
  })
})

describe('a role with none of the jobs', () => {
  it('office staff see none of the school figures', () => {
    data.user = { id: 'u-staff', globalRole: 'User', assignments: { [SCHOOL]: 'Staff' }, schoolRoles: { [SCHOOL]: ['Staff'] } }
    data.denied = new Set(['billing'])
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <TodayPage schoolId={SCHOOL} />
      </QueryClientProvider>,
    )
    expect(screen.queryByText('of 272 marked')).not.toBeInTheDocument()
    expect(screen.queryByText(/272|\d+ (students|classrooms)/i)).not.toBeInTheDocument()
  })
})

describe('the accountant', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-07T08:00:00Z'))
    data.collected = { netCollected: 21500, completed: { count: 2, amount: 21500 }, partiallyRefunded: { count: 0 }, refunded: { count: 0 } }
    data.finance = {
      owed: owedOf([[0, 400, 1200000], [1, 30, 500000], [31, 10, 200000], [61, 6, 140000]]),
      accountsOver30: 64,
      recentPayments: [
        { id: 'p2', amount: 9000, gateway: 'bank_transfer', status: 'completed', paidAt: '2026-12-07T05:00:00Z', createdAt: '2026-12-07T05:00:00Z', studentName: 'Bibek T.' },
        { id: 'p1', amount: 12500, gateway: 'cash', status: 'completed', paidAt: '2026-12-07T04:27:00Z', createdAt: '2026-12-07T04:27:00Z', studentName: 'Asha K.' },
        { id: 'p0', amount: 9000, gateway: 'cash', status: 'completed', paidAt: '2026-12-06T09:00:00Z', createdAt: '2026-12-06T09:00:00Z', studentName: 'Old P.' },
      ],
    }
  })

  it("draws today's payments as blocks, oldest first, and says all of them are there", () => {
    show('accountant')
    const blocks = within(screen.getByRole('list', { name: 'Today’s payments, one block each' })).getAllByRole('listitem')
    expect(blocks.map((b) => b.getAttribute('aria-label'))).toEqual(['Cash NPR 12,500 at 10:12', 'Bank NPR 9,000 at 10:45'])
    expect(within(band()).getByText('2 payments since 10:12, one block each, oldest first')).toBeInTheDocument()
  })

  it('never times a counter payment, saved with only its day, at midnight UTC', () => {
    data.finance = {
      ...data.finance,
      recentPayments: [
        { id: 'p1', amount: 12500, gateway: 'cash', status: 'completed', paidAt: '2026-12-07', createdAt: '2026-12-07T04:27:00Z', studentName: 'Asha K.' },
      ],
    }
    data.collected = { netCollected: 12500, completed: { count: 1, amount: 12500 }, partiallyRefunded: { count: 0 }, refunded: { count: 0 } }
    show('accountant')
    expect(within(band()).getByText('1 payment since 10:12, one block each, oldest first')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Just now' })).getByRole('link')).toHaveTextContent('Cash · 10:12')
  })

  it('says how many it shows when the summary lists fewer than the day took', () => {
    data.collected = { netCollected: 50000, completed: { count: 5, amount: 50000 }, partiallyRefunded: { count: 0 }, refunded: { count: 0 } }
    show('accountant')
    expect(within(band()).getByText('The latest 2 of 5 payments, one block each, oldest first')).toBeInTheDocument()
  })

  it('lists the latest payments beside Needs you, newest first, each opening its receipt', () => {
    show('accountant')
    const rows = within(screen.getByRole('region', { name: 'Just now' })).getAllByRole('link')
    expect(rows.map((a) => a.textContent)).toEqual(['Bibek T.Bank transfer · 10:45NPR 9,000', 'Asha K.Cash · 10:12NPR 12,500'])
    expect(rows[1]).toHaveAttribute('href', '/finance/payments/p1/receipt')
  })

  it("columns are the phone's: take a payment, collected, late; Needs you the accounts late", () => {
    show('accountant')
    expect(columns()).toEqual(['Find a student', 'See payments', 'See accounts'])
    // The late accounts are the Overdue column's: Needs you does not repeat them.
    expect(screen.queryByRole('region', { name: 'Needs you' })).not.toBeInTheDocument()
  })
})

describe('setting up the school (S9-07: the getting-started guide as a Needs you row)', () => {
  const onboarded = () => {
    data.shell = { user: { tenantId: 't1' }, onboardingCompletedAt: '2026-12-01T00:00:00Z' }
  }

  it("is admin Today's first row while a step Today can check is open, linking the next step", () => {
    onboarded()
    data.detail = { ...data.detail, classroomsInYear: 10, studentsInYear: 0 }
    show('admin')
    const rows = within(screen.getByRole('region', { name: 'Needs you' })).getAllByRole('link')
    expect(rows[0]).toHaveTextContent('Set up your school · 3 of 4 done')
    expect(rows[0]).toHaveAttribute('href', '/academics/students')
  })

  it('without a school year, the year is the next step and the later steps are not done', () => {
    onboarded()
    data.year = { data: null, isSuccess: true, isError: false, isLoading: false }
    data.detail = { status: 'loading', sections: [], students: null, classroomsInYear: null, studentsInYear: null }
    show('admin')
    const row = screen.getByRole('link', { name: /Set up your school/ })
    expect(row).toHaveTextContent('1 of 4 done')
    expect(row).toHaveAttribute('href', '/academics/setup/year')
  })

  it('leaves out the row once every step is done, after the guide was dismissed, before onboarding, and for a principal', () => {
    data.detail = { ...data.detail, classroomsInYear: 10, studentsInYear: 0 }
    show('admin')
    expect(screen.queryByText(/Set up your school/)).toBeNull()

    onboarded()
    localStorage.setItem('edforge-getting-started-dismissed-t1', '2026-12-02')
    show('admin')
    expect(screen.queryByText(/Set up your school/)).toBeNull()
    localStorage.clear()

    show('principal')
    expect(screen.queryByText(/Set up your school/)).toBeNull()

    data.detail = { ...data.detail, studentsInYear: 272 }
    show('admin')
    expect(screen.queryByText(/Set up your school/)).toBeNull()
  })
})

describe('staff with no school yet (S9-07)', () => {
  it("shows Today's one title, and an admin the setup row that starts with the school", () => {
    render(<NoSchoolToday persona="admin" />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const row = screen.getByRole('link', { name: /Set up your school/ })
    expect(row).toHaveTextContent('0 of 4 done')
    expect(row).toHaveAttribute('href', '/settings/organization/schools/new')
  })

  it('shows anyone else the title alone', () => {
    render(<NoSchoolToday persona="principal" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
  })
})
