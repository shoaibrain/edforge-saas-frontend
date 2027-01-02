/**
 * Today on an upright phone (#756 §6.1, boards T1 to T4): each role's cards in
 * order with the omission rules, the button repeating the remainder of its
 * figure (T-3), one denominator per figure (T-1), Needs you one line each
 * (T-4), an empty school's honest state with its next action, and no date
 * line or school switcher on the page (SH-2). A phone on its side keeps the
 * Today homes it had. The card row shows in its final order or as the lead
 * card's skeleton alone: a later card never arrives ahead of it (#777 QA 12).
 */
import type * as OwedModule from '../../../../../../packages/finance-services/src/utils/owed'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import { SCHOOLS } from '@/test/personas'
import { resetViewport, setLandscapePhone, setPhone } from '../../../../../../test-utils/phone'

const SCHOOL = SCHOOLS.scoggins.id
const navigate = vi.hoisted(() => vi.fn())
const data = vi.hoisted(() => ({
  user: null as Record<string, unknown> | null,
  mine: { state: 'unknown', sections: [] } as { state: string; sections: unknown[]; timetable?: Record<string, unknown> },
  byGrade: null as Record<string, unknown> | null,
  policy: undefined as string | undefined,
  archetype: 'GENERIC' as string | null,
  denied: new Set<string>(),
  year: { data: { yearId: 'year-1', name: '2083-84' } as unknown, isSuccess: true, isError: false },
  detail: {} as Record<string, unknown>,
  staff: 6 as number | undefined,
  exams: { count: 2, exam: 'Term 3' } as { count: number; exam: string | null } | undefined,
  examsLoading: false,
  financeLoading: false,
  collected: null as Record<string, unknown> | null,
  finance: null as Record<string, unknown> | null,
  drafts: undefined as number | undefined,
  myStudents: null as number | null,
  teacherSections: [] as unknown[],
  attendanceItems: [] as unknown[],
  today: { status: 'ready', taken: 0, total: 0, rate: null } as Record<string, unknown>,
  periods: null as { items: unknown[] } | null,
  noClasswork: null as number | null | undefined,
  noClassworkMine: null as number | null | undefined,
}))

vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (select: (s: unknown) => unknown) => select({ user: data.user }) }))
vi.mock('../../../hooks/useMySections', () => ({ useMySections: () => data.mine }))
vi.mock('../../../hooks/useHomeGreeting', () => ({ useHomeGreeting: () => ({ greeting: 'Good morning', date: 'Monday 7 December' }) }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('../../../lib/shell-context', () => ({
  useSettings: () => ({ timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', currency: 'NPR', locale: 'en-US' }),
  useSchoolConfiguration: () => (data.policy ? { attendancePolicy: data.policy } : {}),
  useTenant: () => ({ archetype: data.archetype }),
  useOptionalShell: () => null,
}))
vi.mock('@edforge/abac', () => ({
  isSchoolLead: (user: { globalRole?: string; schoolRoles?: Record<string, string[]> } | null, schoolId: string) =>
    !!user && (user.globalRole === 'TenantAdmin' || (user.schoolRoles?.[schoolId] ?? []).some((r) => r === 'Principal' || r === 'VicePrincipal')),
  usePermissionCheck: () => (ctx: { resource: string }) => !data.denied.has(ctx.resource),
  useAcadFlag: () => false,
  useCanAccess: () => true,
}))
vi.mock('@edforge/finance-services', async () => ({
  ...(await vi.importActual<typeof OwedModule>('../../../../../../packages/finance-services/src/utils/owed')),
  paymentKeys: { studentAccounts: (schoolId: string) => ['studentAccounts', schoolId] },
  getStudentAccounts: vi.fn(),
  usePaymentsSummary: (_school: string, _period: unknown, options?: { enabled?: boolean }) =>
    options?.enabled === false ? { data: undefined, isLoading: false, isError: false } : { data: data.collected ?? undefined, isLoading: false, isError: false },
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
  useStaffOnStaff: () => undefined,
  useStaffCantSignIn: (_school: string, enabled: boolean) => (enabled ? data.staff : undefined),
  useExamResultsReady: (_school: string, _year: string, enabled: boolean) =>
    data.examsLoading ? { data: undefined, isLoading: true } : { data: enabled ? data.exams : undefined, isLoading: false },
  useFinanceSummary: (schoolId: string | null) =>
    data.financeLoading ? { data: null, isLoading: true } : { data: schoolId ? data.finance : null, isLoading: false },
  useDraftInvoiceCount: () => data.drafts,
  useMyStudentsTotal: (_school: string | null, enabled: boolean) => (enabled ? data.myStudents : null),
  useHomeTeacherSections: () => ({ sections: data.teacherSections, isLoading: false }),
  useSectionAttendanceItems: () => ({ sections: data.attendanceItems, isLoading: false }),
  useTodayAttendance: () => data.today,
  useTodayByGrade: (schoolId: string | null) => (schoolId ? data.byGrade : null),
}))
import { TodayPage } from '../TodayPage'
import { owedSummary } from '../../../../../../packages/finance-services/src/utils/owed'
import { paritySummary } from '../../../../../../test-utils/fixtures/parity-school'

/** The owed model from the year's age buckets ([minDays, invoices, amount]), as useFinanceSummary hands it on (S3-08). */
const owedOf = (rows: Array<[number, number, number]>) => {
  const agingReport = rows.map(([minDays, count, amount]) => ({ label: String(minDays), minDays, maxDays: minDays === 0 ? 0 : minDays === 61 ? null : minDays + 29, count, amount }))
  return owedSummary({ outstanding: agingReport.reduce((n, b) => n + b.amount, 0), agingReport, totalInvoiced: 0, totalCollected: 0 })
}


const grade = (id: string, isComplete: boolean) => ({ sectionId: id, name: id, isComplete, keepsDailyRegister: true })
const subject = (id: string, isComplete: boolean) => ({ sectionId: id, name: id, isComplete, keepsDailyRegister: false })

/** 40 classes expected today, 38 marked: "6 B" and "9 A" are left. */
const FORTY = [...Array.from({ length: 38 }, (_, i) => grade(`G${i}`, true)), grade('6 B', false), grade('9 A', false)]

/** The card's figure, written as a large number and a small rest: matched on its whole text. */
const figure = (text: string) => (_: string, el: Element | null) => el?.tagName === 'P' && el.textContent === text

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
  const tree = () => (
    <QueryClientProvider client={qc}>
      <TodayPage schoolId={SCHOOL} />
    </QueryClientProvider>
  )
  const result = render(tree())
  return { ...result, refresh: () => result.rerender(tree()) }
}

const cardNames = () => within(screen.getByRole('group', { name: 'Today at a glance' })).getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
const card = (name: string) => within(screen.getByRole('group', { name: 'Today at a glance' })).getByRole('heading', { level: 2, name }).closest('section') as HTMLElement
const needs = () => within(screen.getByRole('region', { name: 'Needs you' })).getAllByRole('link')

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  data.noClasswork = null
  data.noClassworkMine = null
  setPhone()
  vi.clearAllMocks()
  data.policy = undefined
  data.archetype = 'GENERIC'
  data.denied = new Set()
  data.myStudents = null
  data.user = null
  data.mine = { state: 'unknown', sections: [] }
  data.byGrade = null
  data.year = { data: { yearId: 'year-1', name: '2083-84' }, isSuccess: true, isError: false }
  data.detail = { status: 'ready', sections: FORTY, students: { marked: 561, enrolled: 610, rate: 91.8 }, classroomsInYear: 40 }
  data.staff = 6
  data.exams = { count: 2, exam: 'Term 3' }
  data.examsLoading = false
  data.financeLoading = false
  data.collected = { netCollected: 184500, completed: { count: 23, amount: 184500 }, partiallyRefunded: { count: 0 }, refunded: { count: 0 } }
  data.finance = null
  data.drafts = undefined
  data.periods = null
})

afterEach(() => {
  resetViewport()
  vi.useRealTimers()
})

describe('the page (SH-2)', () => {
  it('is a root screen titled Today, the day under its title, and no school switcher of its own', () => {
    show('admin')
    expect(getPhoneChrome()).toMatchObject({ chrome: 'root', title: 'Today' })
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(screen.getByText('Monday 7 December')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /school/i })).not.toBeInTheDocument()
  })

  it('a phone on its side shows the same Today: the card row, then Needs you', () => {
    setLandscapePhone()
    show('admin')
    expect(screen.getByRole('group', { name: 'Today at a glance' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Needs you' })).toBeInTheDocument()
  })
})

describe('the admin (T1)', () => {
  it('shows attendance, fees, sign-ins and exams in order; the button names the classes left', () => {
    show('admin')
    expect(cardNames()).toEqual(['Attendance', 'Fees today', 'Staff sign-ins', 'Exams'])
    const attendance = card('Attendance')
    // One sentence (S3-03, L-2): no share present until every classroom is taken.
    expect(within(attendance).getByText(figure('561 of 610 marked'))).toBeInTheDocument()
    expect(within(attendance).getByText('38 of 40 classrooms marked · 2 still to mark')).toBeInTheDocument()
    expect(within(attendance).queryByText(/present/)).not.toBeInTheDocument()
    expect(within(attendance).getByRole('link', { name: 'See the 2 classes' })).toHaveAttribute('href', '/academics/classrooms?tab=attendance')
    expect(within(card('Fees today')).getByText(/1,?84,?500/)).toBeInTheDocument()
    expect(within(card('Fees today')).getByText('23 payments')).toBeInTheDocument()
    expect(within(card('Staff sign-ins')).getByText('6 staff')).toBeInTheDocument()
    expect(within(card('Exams')).getByText('ready to publish for Term 3')).toBeInTheDocument()
  })

  it('Needs you is one line each, in the board order, and agrees with the cards', () => {
    show('admin')
    expect(needs().map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['2 classes haven’t taken attendance', '/academics/classrooms?tab=attendance'],
      ['6 staff can’t sign in', '/people/staff'],
      ['2 exams ready to publish', '/academics/exams'],
    ])
    expect(screen.getByText('6 staff can’t sign in')).toHaveClass('truncate')
  })

  it('leaves out a card or a row with nothing to say, and keeps the rest in order', () => {
    data.staff = 0
    data.exams = undefined
    show('admin')
    expect(cardNames()).toEqual(['Attendance', 'Fees today'])
    expect(needs().map((a) => a.textContent)).toEqual(['2 classes haven’t taken attendance'])
  })

  it('names the accounts late 31+ days after sign-ins (#1610), and never to someone who may not see billing', () => {
    data.finance = { accountsOver30: 4 }
    show('admin')
    expect(needs().map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['2 classes haven’t taken attendance', '/academics/classrooms?tab=attendance'],
      ['6 staff can’t sign in', '/people/staff'],
      ['4 accounts late 31+ days', '/finance/accounts'],
      ['2 exams ready to publish', '/academics/exams'],
    ])
  })

  it('shows no money to someone who may not see billing', () => {
    data.denied = new Set(['billing'])
    data.finance = { accountsOver30: 4 }
    show('admin')
    expect(cardNames()).toEqual(['Attendance', 'Staff sign-ins', 'Exams'])
    expect(screen.queryByText(/accounts? more than 30 days/)).not.toBeInTheDocument()
  })

  it('with every class marked the button opens the board and Needs you leaves attendance out', () => {
    data.detail = { ...data.detail, sections: FORTY.map((s) => ({ ...s, isComplete: true })) }
    data.staff = 0
    data.exams = undefined
    show('admin')
    expect(within(card('Attendance')).getByRole('link', { name: /^See today.s attendance$/ })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Needs you' })).not.toBeInTheDocument()
  })
})

describe('the card row never re-orders as its reads arrive (#777 QA 12)', () => {
  const row = () => screen.getByRole('group', { name: 'Today at a glance' })
  const onlyTheLeadSkeleton = () => {
    expect(within(row()).queryAllByRole('heading', { level: 2 })).toHaveLength(0)
    expect(within(row()).getAllByRole('status', { name: 'Loading today' })).toHaveLength(1)
  }

  it("while the attendance card is on its way, no later card shows ahead of it", () => {
    data.detail = { status: 'loading', sections: [], students: null, classroomsInYear: null }
    const { refresh } = show('admin')
    // Staff sign-ins and fees have answered, but they wait for the lead card.
    onlyTheLeadSkeleton()
    expect(within(row()).queryByText('Staff sign-ins')).not.toBeInTheDocument()
    data.detail = { status: 'ready', sections: FORTY, students: { marked: 561, enrolled: 610, rate: 91.8 }, classroomsInYear: 40 }
    refresh()
    expect(cardNames()).toEqual(['Attendance', 'Fees today', 'Staff sign-ins', 'Exams'])
  })

  it('with the lead card in, a card still on its way holds the row rather than shifting in later', () => {
    data.examsLoading = true
    const { refresh } = show('admin')
    onlyTheLeadSkeleton()
    data.examsLoading = false
    refresh()
    expect(cardNames()).toEqual(['Attendance', 'Fees today', 'Staff sign-ins', 'Exams'])
  })

  it("once settled, a card with nothing to say is still left out", () => {
    data.examsLoading = true
    const { refresh } = show('admin')
    onlyTheLeadSkeleton()
    data.examsLoading = false
    data.exams = { count: 0, exam: null }
    data.staff = 0
    refresh()
    expect(cardNames()).toEqual(['Attendance', 'Fees today'])
  })

  it("the accountant's row waits for the year's money before showing Overdue", () => {
    data.financeLoading = true
    const { refresh } = show('accountant')
    onlyTheLeadSkeleton()
    data.financeLoading = false
    data.finance = {
      owed: owedOf([[1, 30, 840000]]),
      recentPayments: [],
    }
    refresh()
    expect(cardNames()).toEqual(['Take a payment', 'Collected today', 'Late'])
  })
})

describe('one denominator per figure (T-1)', () => {
  const MIXED = [grade('7 A', true), grade('7 B', false), grade('8 A', true), subject('7 Science', false), subject('7 Maths', false), subject('8 Science', false), subject('8 Maths', false)]

  it('a per-period school counts every classroom expected today', () => {
    data.detail = { ...data.detail, sections: MIXED }
    show('principal')
    expect(within(card('Attendance')).getByText('2 of 7 classrooms marked · 5 still to mark')).toBeInTheDocument()
    expect(within(card('Attendance')).getByRole('link', { name: 'See the 5 classes' })).toBeInTheDocument()
  })

  it('a once-a-day school counts students per day and only its register classrooms, never the subject classes', () => {
    data.archetype = 'PABSON'
    data.detail = { ...data.detail, sections: MIXED }
    show('principal')
    const attendance = card('Attendance')
    expect(within(attendance).getByText('2 of 3 classrooms marked · 1 still to mark')).toBeInTheDocument()
    expect(within(attendance).getByRole('link', { name: 'See the 1 class' })).toBeInTheDocument()
    expect(within(card('Not marked yet')).getByText('1 class')).toBeInTheDocument()
    expect(needs()[0]).toHaveTextContent('1 class hasn’t taken attendance')
  })

  it("the school's own setting wins over its archetype", () => {
    data.archetype = 'PABSON'
    data.policy = 'per_section_granular'
    data.detail = { ...data.detail, sections: MIXED }
    show('principal')
    expect(within(card('Attendance')).getByText(/2 of 7 classrooms marked/)).toBeInTheDocument()
  })

  it("the overview's effectiveMode wins over the inferred policy (#1611 T-1)", () => {
    // Inferred per-period (GENERIC, no setting); the server says once a day.
    data.detail = { ...data.detail, sections: MIXED, effectiveMode: 'daily_presence' }
    show('principal')
    expect(within(card('Attendance')).getByText('2 of 3 classrooms marked · 1 still to mark')).toBeInTheDocument()
  })

  it("the overview's per-period mode wins over a once-a-day setting", () => {
    data.archetype = 'PABSON'
    data.policy = 'daily_presence'
    data.detail = { ...data.detail, sections: MIXED, effectiveMode: 'per_section_granular' }
    show('principal')
    expect(within(card('Attendance')).getByText(/2 of 7 classrooms marked/)).toBeInTheDocument()
  })

  it('without effectiveMode (an older server) the inferred policy stands', () => {
    data.archetype = 'PABSON'
    data.detail = { ...data.detail, sections: MIXED, effectiveMode: undefined }
    show('principal')
    expect(within(card('Attendance')).getByText(/2 of 3 classrooms marked/)).toBeInTheDocument()
  })

  it('under the server’s daily_presence with no register classroom, the class count stays unknown', () => {
    data.detail = { ...data.detail, sections: [subject('7 Science', false), subject('7 Maths', true)], effectiveMode: 'daily_presence' }
    show('principal')
    expect(within(card('Attendance')).getByText(figure('561 of 610 marked'))).toBeInTheDocument()
  })

  it('a once-a-day school with no register classroom shows the students alone, and the button names no count', () => {
    data.archetype = 'PABSON'
    data.detail = { ...data.detail, sections: [subject('7 Science', false)] }
    show('principal')
    expect(within(card('Attendance')).getByText(figure('561 of 610 marked'))).toBeInTheDocument()
    expect(within(card('Attendance')).getByRole('link', { name: /^See today.s attendance$/ })).toBeInTheDocument()
  })
})

describe('the attendance sentence once the day is complete (S3-03, L-2)', () => {
  it('says how many are marked, the share present, the absent and that every classroom is taken', () => {
    data.detail = {
      status: 'ready',
      sections: FORTY.map((s) => ({ ...s, isComplete: true })),
      students: { marked: 610, enrolled: 610, rate: 93.9, absent: 37 },
      classroomsInYear: 40,
    }
    show('admin')
    const attendance = card('Attendance')
    expect(within(attendance).getByText(figure('610 of 610 marked'))).toBeInTheDocument()
    expect(within(attendance).getByText('94% present · 37 absent · all 40 classrooms marked')).toBeInTheDocument()
  })
})

describe('the principal (T2)', () => {
  it('shows attendance, the classes not marked by name, then exams; Needs you puts exams before sign-ins', () => {
    show('principal')
    expect(cardNames()).toEqual(['Attendance', 'Not marked yet', 'Exams'])
    const left = card('Not marked yet')
    expect(within(left).getByText('2 classes')).toBeInTheDocument()
    expect(within(left).getByText('6 B and 9 A')).toBeInTheDocument()
    expect(within(left).getByRole('link', { name: 'See who' })).toBeInTheDocument()
    expect(needs().map((a) => a.textContent)).toEqual(['2 classes haven’t taken attendance', '2 exams ready to publish', '6 staff can’t sign in'])
  })

  it('names the classrooms with no classwork this term last (R4B-2), and says nothing while that is unknown or none', () => {
    data.noClasswork = 3
    show('principal')
    expect(needs().map((a) => a.textContent)).toEqual(['2 classes haven’t taken attendance', '2 exams ready to publish', '6 staff can’t sign in', '3 classrooms have no classwork this term'])
    expect(needs().at(-1)).toHaveAttribute('href', '/academics/classrooms?today=nowork')
  })

  it.each([null, undefined, 0])('leaves the classwork row out when the count is %s', (count) => {
    data.noClasswork = count
    show('principal')
    expect(needs().map((a) => a.textContent).join('|')).not.toContain('classwork')
  })
})

describe('an empty school', () => {
  it('with no classes says so and offers the next step, and nothing else', () => {
    data.detail = { status: 'ready', sections: [], students: null, classroomsInYear: 0 }
    data.staff = 0
    data.exams = undefined
    data.collected = { netCollected: 0, completed: { count: 0, amount: 0 }, partiallyRefunded: { count: 0 }, refunded: { count: 0 } }
    show('admin')
    expect(cardNames()).toEqual(['Attendance'])
    expect(within(card('Attendance')).getByText('No classes yet')).toBeInTheDocument()
    expect(within(card('Attendance')).getByRole('link', { name: 'Set up classes' })).toHaveAttribute('href', '/academics/setup/classes')
    expect(screen.queryByRole('region', { name: 'Needs you' })).not.toBeInTheDocument()
  })

  it('with no school year says so; only someone who can set it up gets the button', () => {
    data.year = { data: null, isSuccess: true, isError: false }
    data.detail = { status: 'loading', sections: [], students: null, classroomsInYear: null }
    const { unmount } = show('admin')
    expect(within(card('Attendance')).getByText('No school year')).toBeInTheDocument()
    expect(within(card('Attendance')).getByRole('link', { name: 'Set up the year' })).toHaveAttribute('href', '/academics/setup/year')
    unmount()
    data.denied = new Set(['scheduling'])
    show('principal')
    expect(within(card('Attendance')).queryByRole('link')).not.toBeInTheDocument()
  })
})

describe('the teacher (T3)', () => {
  const section = (sectionId: string, sectionName: string, courseName: string, roomNumber: string, meetings: Array<{ dayOfWeek: number; classPeriodId: string }>) => ({
    sectionId, sectionName, courseName, roomNumber, meetings, sectionNumber: '1', courseCode: null, currentEnrollment: 34, maxEnrollment: 40, locationRoomNumber: null, isActive: true,
  })
  const period = (periodId: string, startTime: string, endTime: string, periodType = 'instructional', classPeriodName = periodId) => ({ periodId, startTime, endTime, periodType, classPeriodName })

  beforeEach(() => {
    // Monday 7 December 2026, 10:50 in Kathmandu.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-07T05:05:00Z'))
    data.teacherSections = [
      section('6a', 'Class 6 A', 'English', '8', [{ dayOfWeek: 1, classPeriodId: 'p1' }]),
      section('7b', 'Class 7 B', 'Science', '12', [{ dayOfWeek: 1, classPeriodId: 'p2' }]),
      section('8a', 'Class 8 A', 'Maths', '4', [{ dayOfWeek: 1, classPeriodId: 'p3' }]),
      section('7a', 'Class 7 A', 'Science', 'Lab', [{ dayOfWeek: 1, classPeriodId: 'p6' }]),
    ]
    data.attendanceItems = [
      { sectionId: '6a', name: 'Class 6 A', status: 'taken' },
      { sectionId: '7b', name: 'Class 7 B', status: 'pending' },
      { sectionId: '8a', name: 'Class 8 A', status: 'pending' },
      { sectionId: '7a', name: 'Class 7 A', status: 'pending' },
    ]
    data.today = { status: 'ready', taken: 1, total: 4, rate: 95 }
    data.periods = {
      items: [
        period('p1', '10:00', '10:45'),
        period('p2', '10:45', '11:30'),
        period('p3', '11:30', '12:15'),
        period('lunch', '12:15', '13:15', 'lunch', 'Lunch'),
        period('p5', '13:15', '14:00'),
        period('p6', '14:00', '14:45'),
      ],
    }
  })

  it('puts the class on now first, with its subject, room and times, and Take attendance', () => {
    show('teacher')
    expect(cardNames()).toEqual(['Up next', 'Your day'])
    const next = card('Up next')
    expect(within(next).getByText('Class 7 B')).toBeInTheDocument()
    expect(within(next).getByText('Science · Room 12 · 10:45 to 11:30')).toBeInTheDocument()
    expect(within(next).getByRole('link', { name: 'Take attendance' })).toHaveAttribute('href', '/academics/classrooms/7b?tab=progress&mode=attendance')
    expect(within(card('Your day')).getByText('4 classes')).toBeInTheDocument()
    expect(within(card('Your day')).getByText('Next free period at 1:15')).toBeInTheDocument()
  })

  it("shows 'Your students' with the count and a link to the list, and nothing without a count", () => {
    data.myStudents = 87
    show('teacher')
    const students = card('Your students')
    expect(within(students).getByText('87 students')).toBeInTheDocument()
    expect(within(students).getByRole('link', { name: 'See students' })).toHaveAttribute('href', '/academics/students')
  })

  it('Needs you names only the classes that have begun; the day lists the timetable with its pills', () => {
    show('teacher')
    expect(needs().map((a) => a.textContent)).toEqual(['Class 7 B attendance not taken'])
    const day = within(screen.getByRole('region', { name: 'Your classes today' })).getAllByRole('listitem')
    expect(day.map((li) => li.textContent)).toEqual([
      '10:00Class 6 A · EnglishRoom 8Taken',
      '10:45Class 7 B · ScienceRoom 12Next',
      '11:30Class 8 A · MathsRoom 4',
      '12:15Lunch',
      '1:15Free period',
      '2:00Class 7 A · ScienceRoom Lab',
    ])
    expect(within(day[0]).getByText('Class 6 A · English')).toHaveClass('line-through')
  })

  it('says cover is unavailable when the leave read failed, instead of showing the room as if nobody covers', () => {
    const periodRow = (order: number, classPeriodId: string, sectionId: string, sectionName: string, courseName: string, room: string) => ({
      order, classPeriodId, periodName: `Period ${order}`, startTime: order === 1 ? '10:00' : '10:45', endTime: order === 1 ? '10:45' : '11:30',
      sectionId, sectionName, courseName, room, staff: [], cover: null, attendanceTaken: null,
    })
    data.mine = {
      state: 'ready',
      sections: data.teacherSections,
      timetable: {
        date: '2026-12-07',
        schoolId: SCHOOL,
        isSchoolDay: true,
        bell: { bellScheduleId: 'b1', name: 'Morning shift', dayType: 'regular', source: 'calendar_date' },
        periods: [periodRow(1, 'p1', '6a', 'Class 6 A', 'English', '8'), periodRow(2, 'p2', '7b', 'Class 7 B', 'Science', '12')],
        coverUnavailable: true,
      },
    }
    show('teacher')
    const day = within(screen.getByRole('region', { name: 'Your classes today' })).getAllByRole('listitem')
    expect(day[0].textContent).toContain('Cover unavailable')
    expect(day[0].textContent).not.toContain('Room 8')
  })

  it('without a timetable, up next is the first class still to mark, and there is no day to list', () => {
    data.periods = { items: [] }
    show('teacher')
    expect(cardNames()).toEqual(['Up next'])
    expect(within(card('Up next')).getByText('Class 7 B')).toBeInTheDocument()
    expect(within(card('Up next')).getByText('Science · Room 12')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Your classes today' })).not.toBeInTheDocument()
    expect(needs().map((a) => a.textContent)).toEqual(['3 classes haven’t taken attendance'])
  })

  it('on a once-a-day school only the class teacher takes the register: a subject class opens, it does not take', () => {
    data.archetype = 'PABSON'
    data.detail = { ...data.detail, sections: [grade('8a', false), subject('7b', false), subject('7a', false)] }
    show('teacher')
    expect(within(card('Up next')).getByText('Class 7 B')).toBeInTheDocument()
    expect(within(card('Up next')).getByRole('link', { name: 'Open class' })).toHaveAttribute('href', '/academics/classrooms/7b')
    expect(screen.queryByRole('region', { name: 'Needs you' })).not.toBeInTheDocument()
  })

  it("follows the overview's daily_presence on a per-period-inferred school: a subject class opens, it does not take", () => {
    data.detail = { ...data.detail, sections: [grade('8a', false), subject('7b', false), subject('7a', false)], effectiveMode: 'daily_presence' }
    show('teacher')
    expect(within(card('Up next')).getByRole('link', { name: 'Open class' })).toHaveAttribute('href', '/academics/classrooms/7b')
  })

  it("names how many of the teacher's own classes have no classwork this term (R4B-2)", () => {
    data.noClassworkMine = 1
    data.noClasswork = 9
    show('teacher')
    expect(needs().map((a) => a.textContent)).toEqual(['Class 7 B attendance not taken', '1 of your classes has no classwork this term'])
  })

  it('a teacher with no classes yet is told so', () => {
    data.teacherSections = []
    show('teacher')
    expect(within(card('Up next')).getByText('No classrooms yet')).toBeInTheDocument()
  })

  it('a day off says there is no school, not that no classes are assigned', () => {
    data.teacherSections = []
    data.today = { status: 'no_school' }
    show('teacher')
    expect(within(card('Up next')).queryByText('No classrooms yet')).not.toBeInTheDocument()
    expect(within(card('Up next')).getByText('No school')).toBeInTheDocument()
  })
})

describe('the accountant (T4)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-07T08:00:00Z'))
    data.finance = {
      // Late NPR 8.4 lakh on 46 invoices, from the owed model (L-1).
      owed: owedOf([[0, 400, 1200000], [1, 30, 500000], [31, 10, 200000], [61, 6, 140000]]),
      recentPayments: [
        { id: 'p1', amount: 12500, gateway: 'cash', status: 'completed', receiptNumber: 'RCP-0412', paidAt: '2026-12-07T04:27:00Z', createdAt: '2026-12-07T04:27:00Z', studentName: 'Asha K.' },
        { id: 'p0', amount: 9000, gateway: 'cash', status: 'completed', receiptNumber: 'RCP-0399', paidAt: '2026-12-06T09:00:00Z', createdAt: '2026-12-06T09:00:00Z', studentName: 'Old P.' },
      ],
    }
    data.drafts = 12
  })

  it('leads with Take a payment, then collected and overdue; the day lists today’s payments only', () => {
    show('accountant')
    expect(cardNames()).toEqual(['Take a payment', 'Collected today', 'Late'])
    expect(within(card('Take a payment')).getByText('23 today')).toBeInTheDocument()
    expect(within(card('Take a payment')).getByRole('link', { name: 'Find a student' })).toHaveAttribute('href', '/finance/accounts?focus=search')
    expect(within(card('Late')).getByText('NPR 8.4 lakh')).toBeInTheDocument()
    // No account count from this server: the invoices alone, never a count summed from the buckets.
    expect(within(card('Late')).getByText('46 invoices')).toBeInTheDocument()
    expect(needs().map((a) => a.textContent)).toEqual(['12 invoices not issued yet'])
    // It opens the place it names: Invoices filtered to Draft (A-1).
    expect(needs()[0]).toHaveAttribute('href', '/finance/invoices?filters=status:draft')
    const rows = within(screen.getByRole('region', { name: 'Just now' })).getAllByRole('listitem')
    expect(rows).toHaveLength(1)
    expect(rows[0]).toHaveTextContent(/^10:12Asha K\.RCP-0412 · Cash/)
  })

  it('times a payment saved with only its day by when it was recorded, never midnight UTC', () => {
    data.finance = {
      ...data.finance,
      recentPayments: [
        { id: 'p1', amount: 12500, gateway: 'cash', status: 'completed', receiptNumber: 'RCP-0412', paidAt: '2026-12-07', createdAt: '2026-12-07T04:27:00Z', studentName: 'Asha K.' },
      ],
    }
    show('accountant')
    expect(within(screen.getByRole('region', { name: 'Just now' })).getByRole('listitem')).toHaveTextContent(/^10:12Asha K\./)
  })

  it('the parity school shows the same late as Finance and Student accounts (S3-08)', () => {
    data.finance = { ...data.finance, owed: owedSummary(paritySummary()) }
    show('accountant')
    expect(within(card('Late')).getByText('NPR 31.4 lakh')).toBeInTheDocument()
    expect(within(card('Late')).getByText('295 invoices')).toBeInTheDocument()
  })

  it('leaves the late card out when the year\'s figures do not add up', () => {
    data.finance = { ...data.finance, owed: owedSummary({ ...paritySummary(), outstanding: 1 }) }
    show('accountant')
    expect(cardNames()).toEqual(['Take a payment', 'Collected today'])
  })

  it('counts accounts, not invoices, late 31+ days, and shows what falls due this week (#1610, #1611)', () => {
    data.finance = {
      ...data.finance,
      accountsOver30: 9,
      dueNext7Days: { from: '2026-12-07', to: '2026-12-13', count: 14, accountCount: 12, amount: 96000 },
    }
    show('accountant')
    expect(cardNames()).toEqual(['Take a payment', 'Collected today', 'Late', 'Due this week'])
    expect(within(card('Late')).getByText('46 invoices · 9 accounts late 31+ days')).toBeInTheDocument()
    expect(within(card('Due this week')).getByText('From 12 accounts · 14 invoices')).toBeInTheDocument()
    expect(within(card('Due this week')).getByRole('link', { name: 'See invoices' })).toHaveAttribute('href', '/finance/invoices')
    expect(needs().map((a) => a.textContent)).toEqual(['9 accounts late 31+ days', '12 invoices not issued yet'])
    expect(needs()[0]).toHaveAttribute('href', '/finance/accounts')
  })

  it('collected today names cash and bank when the summary has today’s money by method, and it adds up (#1611)', () => {
    // 2026-12-07 in Kathmandu.
    data.finance = { ...data.finance, cashToday: { date: '2026-12-07', total: 184500, paymentCount: 23, byMethod: { cash: 112000, bank_transfer: 50000, cheque: 22500 }, lastPaymentAt: null } }
    show('accountant')
    const collected = card('Collected today')
    expect(within(collected).getByText('Cash NPR 1,12,000 · bank NPR 72,500')).toBeInTheDocument()
    expect(within(collected).queryByText('23 payments')).not.toBeInTheDocument()
  })

  it('without today’s money by method (an older server, another day, or figures that disagree), the payments count stays', () => {
    for (const cashToday of [
      undefined,
      { date: '2026-12-06', total: 184500, paymentCount: 23, byMethod: { cash: 112000, bank_transfer: 72500 }, lastPaymentAt: null },
      { date: '2026-12-07', total: 170000, paymentCount: 22, byMethod: { cash: 112000, bank_transfer: 58000 }, lastPaymentAt: null },
    ]) {
      data.finance = { ...data.finance, cashToday }
      const { unmount } = show('accountant')
      expect(within(card('Collected today')).getByText('23 payments')).toBeInTheDocument()
      expect(within(card('Collected today')).queryByText(/^Cash /)).not.toBeInTheDocument()
      unmount()
    }
  })

  it('before the first payment the brand card says none yet and the collected card is left out', () => {
    data.collected = { netCollected: 0, completed: { count: 0, amount: 0 }, partiallyRefunded: { count: 0 }, refunded: { count: 0 } }
    show('accountant')
    expect(cardNames()).toEqual(['Take a payment', 'Late'])
    expect(within(card('Take a payment')).getByText('None yet')).toBeInTheDocument()
  })
})
