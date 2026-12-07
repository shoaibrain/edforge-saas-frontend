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
}))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('../../../lib/shell-context', () => ({
  useSettings: () => ({ timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', currency: 'NPR', locale: 'en-US' }),
  useSchoolConfiguration: () => ({}),
  useTenant: () => ({ archetype: 'GENERIC' }),
  useOptionalShell: () => data.shell,
}))
vi.mock('../../../hooks/useHomeGreeting', () => ({ useHomeGreeting: () => ({ greeting: 'Good morning', date: 'Monday 7 December' }) }))
vi.mock('@edforge/abac', () => ({
  usePermissionCheck: () => (ctx: { resource: string }) => !data.denied.has(ctx.resource),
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
  useStaffCantSignIn: (_school: string, enabled: boolean) => (enabled ? data.staff : undefined),
  useStaffOnStaff: (_school: string, enabled: boolean) => (enabled ? data.onStaff : undefined),
  useExamResultsReady: (_school: string, _year: string, enabled: boolean) => ({ data: enabled ? data.exams : undefined, isLoading: false }),
  useFinanceSummary: (schoolId: string | null) => ({ data: schoolId ? data.finance : null, isLoading: false }),
  useDraftInvoiceCount: () => data.drafts,
  useHomeTeacherSections: () => ({ sections: data.teacherSections, isLoading: false }),
  useSectionAttendanceItems: () => ({ sections: data.attendanceItems, isLoading: false }),
  useTodayAttendance: () => data.today,
}))
import { NoSchoolToday, WideToday } from '../WideToday'
import { owedSummary } from '../../../../../../packages/finance-services/src/utils/owed'

const owedOf = (rows: Array<[number, number, number]>) => {
  const agingReport = rows.map(([minDays, count, amount]) => ({ label: String(minDays), minDays, maxDays: minDays === 0 ? 0 : minDays === 61 ? null : minDays + 29, count, amount }))
  return owedSummary({ outstanding: agingReport.reduce((n, b) => n + b.amount, 0), agingReport, totalInvoiced: 0, totalCollected: 0 })
}

function show(persona: 'teacher' | 'principal' | 'admin' | 'accountant') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <WideToday persona={persona} schoolId={SCHOOL} />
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
  vi.clearAllMocks()
  data.denied = new Set()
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
  data.collected = { netCollected: 110700, completed: { count: 11, amount: 110700 }, partiallyRefunded: { count: 0 } }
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
  it("heads the band with the page's one title and the day", () => {
    show('admin')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(within(band()).getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument()
    expect(within(band()).getByText('Monday 7 December')).toBeInTheDocument()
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
  it('draws one tile per classroom: who attended once taken, "Not marked" until then', () => {
    show('admin')
    const tiles = within(screen.getByRole('list', { name: 'Classrooms today' })).getAllByRole('link')
    expect(tiles).toHaveLength(10)
    expect(tiles[0]).toHaveAccessibleName('Grade 1 A: 29 of 30 present')
    expect(tiles[0]).toHaveTextContent('1 A29 of 30')
    expect(tiles[0]).toHaveAttribute('href', '/academics/classrooms/s1')
    expect(tiles[4]).toHaveTextContent('5 ANot marked')
    expect(tiles[4]).toHaveAttribute('href', '/academics/classrooms/s5?tab=progress&mode=attendance')
  })

  it("shows the phone's figures as columns, each with its go link", () => {
    show('admin')
    expect(columns()).toEqual(['See the 6 classes', 'Open Finance', 'Invite them', 'Review'])
    expect(within(band()).getByText('113')).toBeInTheDocument()
    expect(within(band()).getByText('of 272 marked')).toBeInTheDocument()
    expect(within(band()).getByText('NPR 1,10,700')).toBeInTheDocument()
  })

  it('lists Needs you as a panel, one line each', () => {
    show('admin')
    expect(needs()).toEqual(['6 classes haven’t taken attendance', '3 staff can’t sign in', '2 exams ready to publish'])
  })

  it('a taken classroom whose attendees the server does not count reads Taken, never a seat count', () => {
    data.attendanceItems = (data.attendanceItems as Array<Record<string, unknown>>).map(({ presentCount: _p, ...r }) => r)
    show('admin')
    const tiles = within(screen.getByRole('list', { name: 'Classrooms today' })).getAllByRole('link')
    expect(tiles[0]).toHaveTextContent('1 ATaken')
    expect(tiles[0]).toHaveAccessibleName('Grade 1 A: taken, 30 students')
  })
})

describe('the principal', () => {
  it('reads the same classrooms and figures as the admin', () => {
    show('principal')
    expect(within(screen.getByRole('list', { name: 'Classrooms today' })).getAllByRole('link')).toHaveLength(10)
    expect(within(band()).getByText('of 272 marked')).toBeInTheDocument()
    expect(needs()).toEqual(['6 classes haven’t taken attendance', '2 exams ready to publish', '3 staff can’t sign in'])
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
    expect(within(band()).getByText('94% present · 16 absent · all 10 classrooms taken')).toBeInTheDocument()
    expect(needs()).toEqual(['2 exams ready to publish', '3 staff can’t sign in'])
  })

  it('never shows a share present while a student is still to mark, even with every classroom taken', () => {
    allMarked()
    data.detail = { ...data.detail, students: { marked: 270, enrolled: 272, rate: 94.1, absent: 16 } }
    show('principal')
    expect(within(band()).queryByText(/% present/)).not.toBeInTheDocument()
    expect(within(band()).getByText('10 of 10 classrooms taken')).toBeInTheDocument()
  })

  it("draws the 90 % line on each classroom's bar, gold below it", () => {
    allMarked()
    const { container } = show('principal')
    expect(container.querySelectorAll('[data-target]')).toHaveLength(10)
    // 25 of 30 is 83 %: under the line.
    expect(container.querySelectorAll('[data-below-target]')).toHaveLength(1)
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
    expect(items.map((li) => li.textContent)).toEqual(['10:00Class 6 ARoom 8', '10:45Lunch10:45 to 11:00', '11:00Class 7 BNot taken'])
    expect(within(items[2]).getByRole('link')).toHaveAttribute('href', '/academics/classrooms/7b?tab=progress&mode=attendance')
    expect(columns()).toEqual(['Take attendance', 'See timetable'])
    expect(needs()).toEqual(['Class 7 B attendance not taken'])
  })

  it('names how many classes the teacher has today after the day; without a timetable, no strip and no count', () => {
    const { unmount } = show('teacher')
    expect(within(band()).getByText('Your 2 classes')).toBeInTheDocument()
    unmount()
    data.periods = { items: [] }
    show('teacher')
    expect(within(band()).queryByText(/^Your \d/)).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Your periods today' })).not.toBeInTheDocument()
    expect(within(band()).getByText('Class 7 B')).toBeInTheDocument()
  })
})

describe('the accountant', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-07T08:00:00Z'))
    data.collected = { netCollected: 21500, completed: { count: 2, amount: 21500 }, partiallyRefunded: { count: 0 } }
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

  it('says how many it shows when the summary lists fewer than the day took', () => {
    data.collected = { netCollected: 50000, completed: { count: 5, amount: 50000 }, partiallyRefunded: { count: 0 } }
    show('accountant')
    expect(within(band()).getByText('The latest 2 of 5 payments, one block each, oldest first')).toBeInTheDocument()
  })

  it('lists the latest payments beside Needs you, newest first, each opening its receipt', () => {
    show('accountant')
    const rows = within(screen.getByRole('region', { name: 'Just now' })).getAllByRole('link')
    expect(rows.map((a) => a.textContent)).toEqual(['BTBibek T.Bank transfer · 10:45NPR 9,000', 'AKAsha K.Cash · 10:12NPR 12,500'])
    expect(rows[1]).toHaveAttribute('href', '/finance/payments/p1/receipt')
  })

  it("columns are the phone's: take a payment, collected, late; Needs you the accounts late", () => {
    show('accountant')
    expect(columns()).toEqual(['Find a student', 'See payments', 'See accounts'])
    expect(needs()).toEqual(['64 accounts late more than 30 days'])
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
