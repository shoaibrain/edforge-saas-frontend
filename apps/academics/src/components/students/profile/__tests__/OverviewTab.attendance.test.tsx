/// <reference types="@testing-library/jest-dom" />
/**
 * The student record opens on today, then the term (S8-10, #915). This
 * term's attendance reads the same 30 days from student-trends as the
 * Students list, so a student marked today shows the list's rate; a student
 * with no attendance marked shows "No attendance yet", never a 0%. Today
 * reads the day's mark from the marked days the trend chart already reads.
 * Mocked at the API boundary.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { OverviewTab } from '../OverviewTab'

const m = vi.hoisted(() => ({
  billing: false,
  attendance: true,
  marks: [] as { date: string; status: string; sectionId?: string }[],
  cards: [] as unknown[],
  balance: 0,
  periods: [] as Array<{ startDate: string; endDate: string }>,
  policy: undefined as { excusedTreatment?: 'absent_for_rate' | 'present_for_rate' } | undefined,
}))

const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../../../lib/api', () => ({ apiGet }))
vi.mock('@edforge/i18n', async () => ({
  ...(await vi.importActual<object>('@edforge/i18n')),
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
}))
vi.mock('@edforge/abac', () => ({ usePersonas: () => ['accountant'], usePermission: (_a: string, resource: string) => (resource === 'billing' ? m.billing : m.attendance) }))
vi.mock('@edforge/date-utils', async () => ({
  ...(await vi.importActual<object>('@edforge/date-utils')),
  useSchoolToday: () => '2026-12-01',
  useSchoolDate: () => ({ today: '2026-12-01', format: (d: string) => d.slice(0, 10) }),
  useSchoolSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', timezone: 'Asia/Kathmandu' }),
}))
vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a> }))
vi.mock('../StudentWeek', () => ({ StudentWeek: () => null }))
vi.mock('../DayConflictNotice', () => ({ DayConflictNotices: () => null }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../hooks/useAttendance', () => ({
  useStudentAttendance: ({ enabled }: { enabled?: boolean }) => ({ data: enabled === false ? undefined : m.marks, isLoading: false, error: null }),
  useAttendancePolicy: () => ({ data: m.policy }),
}))
vi.mock('../phone/results', () => ({ usePublishedCards: () => ({ cards: m.cards, isLoading: false, isError: false }) }))
vi.mock('@edforge/finance-services', () => ({
  useStudentAccounts: () => ({ isLoading: false, data: [{ studentId: 's1', balance: m.balance }] }),
  useStudentPayables: (_s: string, id: string | null) => ({ data: id ? { openInvoices: [{ dueDate: '2026-11-20', amountDue: m.balance }], previousBalanceRemaining: 0, billedFees: [] } : undefined }),
}))
vi.mock('../../../../hooks', () => ({
  useCurrentAcademicYear: () => ({ data: { yearId: 'y1' } }),
  useGradingPeriods: () => ({ data: m.periods, isPending: false }),
  useStudentGrades: () => ({ data: { gpa: null, grades: [] }, isLoading: false, error: null }),
}))

const student = {
  studentId: 's1',
  currentGradeLevel: '5',
  currentEnrollment: { enrollmentId: 'e1', academicYearId: 'y1', gradeLevel: '5', enrollmentDate: '2026-04-14', status: 'enrolled' },
  classrooms: [{ classroomId: 'sec-1', name: 'Grade 5 A', subject: 'Maths' }],
} as unknown as StudentProfileResponseDto

const fullStudent = {
  ...(student as object),
  classrooms: [
    { classroomId: 'sec-1', name: 'Grade 5 A', teacherName: 'Sita Rai' },
    { classroomId: 'sec-2', name: '5 A Maths', subject: 'Maths', teacherName: 'Hari KC' },
  ],
  guardians: [{ guardianId: 'g1', firstName: 'Prakash', lastName: 'Tamang', relationship: 'father', phone: '9800000001' }],
} as unknown as StudentProfileResponseDto

let trends: Record<string, unknown> = {}

function renderTab(s: StudentProfileResponseDto = student) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <OverviewTab student={s} />
    </QueryClientProvider>,
  )
}

const region = (name: string) => screen.getByRole('region', { name })

beforeEach(() => {
  trends = {}
  m.billing = false
  m.attendance = true
  m.marks = []
  m.cards = []
  m.balance = 0
  m.periods = []
  m.policy = undefined
  apiGet.mockReset()
  apiGet.mockImplementation(async (url: string) => {
    if (url === '/academics/attendance/student-trends') return { trends }
    throw new Error(`unexpected ${url}`)
  })
})

describe('Student Overview, this term', () => {
  it('reads the student-trends rate the Students list shows', async () => {
    trends = { s1: { rate: 100, series: [100], trend: 'stable', totalDays: 1, absentDays: 0 } }
    renderTab()
    expect(await within(region('This term')).findByText('100%')).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith('/academics/attendance/student-trends', expect.objectContaining({ schoolId: 'school-1', studentIds: 's1' }), expect.anything())
    expect(within(region('This term')).getByText('Last 30 days · at or above 90%')).toBeInTheDocument()
    expect(screen.queryByText('No attendance yet')).not.toBeInTheDocument()
  })

  it('shows no rate when no attendance is recorded, never 0%', async () => {
    renderTab()
    expect(await within(region('This term')).findByText('No attendance yet')).toBeInTheDocument()
    expect(screen.queryByText('0%')).not.toBeInTheDocument()
    expect(screen.queryByText('alerts.lowAttendance')).not.toBeInTheDocument()
  })

  it('reads a rate below 90% as below the mark, with the low-attendance note', async () => {
    trends = { s1: { rate: 70, series: [70], trend: 'stable', totalDays: 20, absentDays: 6 } }
    renderTab()
    const rate = await within(region('This term')).findByText('70%')
    expect(rate).toHaveClass('text-[rgb(var(--state-warning-fg))]')
    expect(within(region('This term')).getByText('Last 30 days · below 90%')).toBeInTheDocument()
    expect(screen.getByText('alerts.lowAttendance')).toBeInTheDocument()
  })

  it('headlines markedRate with coveragePct in warning tone when below 100% (#1146)', async () => {
    trends = {
      s1: {
        rate: 92,
        markedRate: 92,
        expectedRate: 46,
        coveragePct: 50,
        expectedDays: 20,
        recordedDays: 10,
        series: [92],
        trend: 'stable',
        totalDays: 10,
        absentDays: 1,
      },
    }
    renderTab()
    expect(await within(region('This term')).findByText('92%')).toBeInTheDocument()
    expect(within(region('This term')).queryByText('46%')).not.toBeInTheDocument()
    const cov = within(region('This term')).getByText('marked on 50% of school days')
    expect(cov).toHaveClass('text-[rgb(var(--state-warning-fg))]')
  })
})

describe('Student record, today first (S8-10)', () => {
  it('opens on today, then the term, then the classroom and the family', async () => {
    m.marks = [
      { date: '2026-11-27', status: 'absent' },
      { date: '2026-11-30', status: 'absent' },
      { date: '2026-12-01', status: 'absent' },
    ]
    m.cards = [{ cardId: 'c1', status: 'published', publishedAt: '2026-10-20T05:00:00Z', termGpa: 3.2, overallGrade: 'B+' }]
    renderTab(fullStudent)
    const today = region('Today')
    const order = ['This term', 'Classroom', 'Family'].map(region)
    let prev = today
    for (const next of order) {
      expect(prev.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      prev = next
    }
    expect(within(today).getByText('Absent')).toHaveClass('text-[rgb(var(--state-danger-fg))]')
    expect(within(today).getByText('Sita Rai')).toBeInTheDocument()

    const term = region('This term')
    expect(within(term).getByText('Published')).toBeInTheDocument()
    expect(within(term).getByText('2026-10-20')).toBeInTheDocument()
    expect(within(term).getByText('Yes · 3 days')).toHaveClass('text-[rgb(var(--state-danger-fg))]')
    expect(screen.queryByText(/GPA/)).not.toBeInTheDocument()

    expect(within(region('Classroom')).getByText('Grade 5 A')).toBeInTheDocument()
    expect(within(region('Classroom')).getByText('Class teacher Sita Rai')).toBeInTheDocument()
    const family = region('Family')
    expect(within(family).getByText('Prakash Tamang')).toBeInTheDocument()
    expect(within(family).getByRole('link', { name: 'Call Prakash Tamang' })).toHaveAttribute('href', 'tel:9800000001')
  })

  it('says not marked yet on an unmarked day, no for a short run, and not published yet', () => {
    m.marks = [
      { date: '2026-11-27', status: 'absent' },
      { date: '2026-11-30', status: 'present' },
    ]
    renderTab(fullStudent)
    expect(within(region('Today')).getByText('Not marked yet')).toBeInTheDocument()
    expect(within(region('This term')).getByText('No')).toBeInTheDocument()
    expect(within(region('This term')).getByText('Not published yet')).toBeInTheDocument()
  })

  it('names no class teacher from subject classes alone, and counts the classes instead of saying none (#1051)', () => {
    renderTab({ ...(student as object), classrooms: [{ classroomId: 'a', name: '5 A Maths', subject: 'Maths', teacherName: 'Hari KC' }, { classroomId: 'b', name: '5 A English', subject: 'English' }] } as never)
    expect(within(region('Today')).queryByText('Class teacher')).not.toBeInTheDocument()
    expect(within(region('Classroom')).queryByText('Not in a classroom yet')).not.toBeInTheDocument()
    expect(within(region('Classroom')).getByText('2 classes')).toBeInTheDocument()
  })

  it('shows fees due today to a billing role only, never a made-up 0', () => {
    m.balance = 4500
    m.billing = true
    const { unmount } = render(
      <QueryClientProvider client={new QueryClient()}>
        <OverviewTab student={fullStudent} />
      </QueryClientProvider>,
    )
    const today = region('Today')
    expect(within(today).getByText('Fees due')).toBeInTheDocument()
    expect(within(today).getByText(/4,500 owed/)).toBeInTheDocument()
    expect(within(today).getByText(/11 days late/)).toBeInTheDocument()
    expect(within(today).getByRole('link', { name: 'Take a payment' })).toHaveAttribute('href', '/finance/payments/record?studentId=s1')
    unmount()

    m.billing = false
    renderTab(fullStudent)
    expect(screen.queryByText('Fees due')).not.toBeInTheDocument()
  })

  it('leaves the day and the run out without attendance access', () => {
    m.attendance = false
    m.marks = [{ date: '2026-12-01', status: 'present' }]
    renderTab(fullStudent)
    expect(within(region('Today')).queryByText('Present')).not.toBeInTheDocument()
    expect(within(region('Today')).queryByText('Not marked yet')).not.toBeInTheDocument()
    expect(screen.queryByText(/days in a row/)).not.toBeInTheDocument()
  })

  it('uses atRiskWindow (term start to school today) and states the window next to the figure', async () => {
    m.periods = [
      { startDate: '2026-04-14', endDate: '2026-08-15' },
      { startDate: '2026-08-16', endDate: '2026-12-31' },
    ]
    trends = { s1: { rate: 88, series: [88], trend: 'stable', totalDays: 40, absentDays: 5 } }
    renderTab()

    expect(await within(region('This term')).findByText('88%')).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith(
      '/academics/attendance/student-trends',
      expect.objectContaining({
        schoolId: 'school-1',
        studentIds: 's1',
        startDate: '2026-08-16',
        endDate: '2026-12-01',
      }),
      expect.anything(),
    )
    expect(within(region('This term')).getByText('2026-08-16 – 2026-12-01 · below 90%')).toBeInTheDocument()
    expect(within(region('This term')).getByText('2026-08-16 – 2026-12-01')).toBeInTheDocument()
  })
})
