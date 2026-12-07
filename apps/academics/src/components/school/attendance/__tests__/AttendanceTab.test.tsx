/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { ClassroomRow } from '../../../../lib/school/classrooms'
import { AttendanceTab } from '../AttendanceTab'

let search: Record<string, unknown> = {}
const navigate = vi.fn((opts: { search?: unknown }) => {
  if (typeof opts.search === 'function') search = (opts.search as (p: Record<string, unknown>) => Record<string, unknown>)(search)
})
const backendPending = vi.fn()
let canEditCalendar = true
const DAY_ROWS = [{ studentId: 's1', studentName: 'Asha', sectionId: 'a', status: 'late' }, { studentId: 's2', studentName: 'Bina', sectionId: 'a', status: 'absent' }]
let dayRows: Array<Record<string, unknown>> = DAY_ROWS
let breakdowns: Record<string, unknown> | undefined
// The school's day: 5 enrolled, of whom the two classrooms roster 3 (#976 QA P0-2).
let todaySummary: Record<string, unknown> | undefined
const dataOptions: unknown[] = []
let viewDay = '2026-11-18'

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search,
  Link: ({ children, to, params, search: s, ...rest }: { children: ReactNode; to: string; params?: { sectionId?: string }; search?: Record<string, unknown> }) => (
    <a href={`${to.replace('$sectionId', params?.sectionId ?? '')}${s ? `?${new URLSearchParams(Object.entries(s).filter(([, v]) => v !== undefined) as [string, string][])}` : ''}`} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@edforge/config/school-context-channel', () => ({ appLinkClick: () => () => undefined, getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', weekStartsOn: 'sunday' } }) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/abac', () => ({ usePermission: () => canEditCalendar }))
vi.mock('../../../../lib/backend-pending', () => ({ backendPending: (...a: unknown[]) => backendPending(...a) }))
vi.mock('../MonthlyReport', () => ({ MonthlyReport: () => <p>Monthly report page</p> }))
vi.mock('../../../../services/academics.service', async () => ({ ...(await vi.importActual<object>('../../../../services/academics.service')), getCalendarDays: async () => [] }))
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet: vi.fn(), apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('../../../../hooks/useAttendance', async () => ({
  ...(await vi.importActual<object>('../../../../hooks/useAttendance')),
  useAttendancePolicy: () => ({ data: { countingPolicy: { chronicThresholdPct: 10, excusedTreatment: 'absent_for_rate' } } }),
  useAttendanceOverview: () => ({
    data: {
      trend: [
        { date: '2026-11-16', attendanceRate: 95 },
        { date: '2026-11-17', attendanceRate: 88 },
      ],
      dayOfWeekPattern: { Sunday: { avgRate: 95, avgAbsent: 1 }, Friday: { avgRate: 89.5, avgAbsent: 3 }, Saturday: { avgRate: 50, avgAbsent: 9 } },
      breakdowns,
      todaySummary,
    },
  }),
}))

const row = (id: string, title: string, state: 'taken' | 'not_taken' | 'in_progress', recorded: number, total: number) =>
  ({ id, title, isActive: true, grades: ['5'], teacherName: 'Sunita Thapa', today: { state, recorded, total }, marks: null }) as unknown as ClassroomRow

vi.mock('../../classrooms/useClassroomsData', () => ({
  useClassroomsData: (...args: unknown[]) => {
    dataOptions.push(args[4])
    return {
    rows: [row('a', 'Grade 5 B', 'taken', 2, 2), row('b', 'Social 4B', 'not_taken', 0, 1)],
    rosters: new Map(),
    dayRecords: new Map(),
    // The sections summary's day: Grade 5 B has one tardy and one absent, Social 4B is not taken.
    summaryItems: [
      { sectionId: 'a', studentCount: 2, attendance: { recordedCount: 2, byStatus: { late: 1, absent: 1 }, state: 'complete' }, gradebook: null },
      { sectionId: 'b', studentCount: 1, attendance: { recordedCount: 0, byStatus: {}, state: 'not_started' }, gradebook: null },
    ],
    day: viewDay,
    today: '2026-11-18',
    todayKind: 'school',
    calendarSystem: 'gregorian',
    years: [{ yearId: 'y', name: '2083', isCurrent: true }],
    year: { yearId: 'y', name: '2083', isCurrent: true, startDate: '2026-04-14' },
    term: { termId: 't', name: 'First term' },
    isLoading: false,
    }
  },
}))

import { apiGet } from '../../../../lib/api'

const get = apiGet as unknown as ReturnType<typeof vi.fn>
const chronicPage = (over: Record<string, unknown> = {}) => ({
  items: [{ studentId: 's1', studentName: 'Asha', gradeLevel: '5', attendanceRate: 80, recordedDays: 60, absentDays: 12 }],
  total: 1,
  tooNewCount: 1,
  chronicThresholdPct: 10,
  minimumRecordedDays: 10,
  hasMore: false,
  ...over,
})

const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AttendanceTab /></QueryClientProvider>)

beforeEach(() => {
  search = {}
  canEditCalendar = true
  dayRows = DAY_ROWS
  breakdowns = undefined
  todaySummary = { totalStudents: 5, totalRecorded: 2, present: 1, absent: 1, late: 1, excused: 0 }
  dataOptions.length = 0
  viewDay = '2026-11-18'
  navigate.mockClear()
  backendPending.mockClear()
  get.mockReset()
  get.mockImplementation(async (url: string) => (url === '/academics/attendance/chronic' ? chronicPage() : url === '/academics/section-attendance' ? { items: dayRows, hasMore: false } : {}))
})

describe('AttendanceTab', () => {
  it('counts classrooms taken and students at school by the policy', () => {
    wrap()
    const hero = screen.getByRole('region', { name: "Where the school's attendance stands" })
    expect(within(hero).getByText('1 of 2')).toBeInTheDocument()
    expect(within(hero).getByText('50%')).toBeInTheDocument()
    expect(within(hero).getByText('2 of 5 students marked')).toBeInTheDocument()
    expect(within(hero).getByText('1 absent · 1 tardy, counted present')).toBeInTheDocument()
  })

  it("counts students marked of the school's enrolled, as Academics and Students do, and calls tile counts rostered (#976 QA P0-2)", () => {
    wrap()
    expect(screen.getByTestId('figure-marked')).toHaveAttribute('data-value', '2/5')
    expect(screen.queryByText('2 of 3 students marked')).not.toBeInTheDocument()
    const tiles = screen.getByRole('region', { name: 'Classrooms today' })
    expect(within(tiles).getAllByText('rostered')).toHaveLength(2)
  })

  it('leaves the students-marked figure out without the school summary', () => {
    todaySummary = undefined
    wrap()
    expect(screen.queryByTestId('figure-marked')).not.toBeInTheDocument()
    expect(screen.queryByText(/students marked/)).not.toBeInTheDocument()
  })

  it('says today on today, and names the day on a past one (#976 QA P2)', () => {
    const view = wrap()
    const hero = screen.getByRole('region', { name: "Where the school's attendance stands" })
    expect(within(hero).getByText('Taken today')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Classrooms today' })).toBeInTheDocument()
    view.unmount()

    viewDay = '2026-11-16'
    wrap()
    const past = screen.getByRole('region', { name: "Where the school's attendance stands" })
    expect(within(past).queryByText('Taken today')).not.toBeInTheDocument()
    expect(within(past).getByText('Taken')).toBeInTheDocument()
    expect(within(past).getByText('At school')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Classrooms today' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /^Classrooms on .*16/ })).toBeInTheDocument()
  })

  it('reads every classroom from the one sections summary: no register, roster or gradebook read per classroom (S4-03)', () => {
    wrap()
    expect(dataOptions.at(-1)).toEqual({ summary: true })
    expect(get.mock.calls.map((c) => c[0])).not.toContain('/academics/section-attendance')
  })

  it("See who reads the register of only the classrooms with someone absent, and says who has no reason yet (T-14)", async () => {
    wrap()
    await userEvent.click(screen.getByRole('button', { name: 'See who →' }))
    const list = await screen.findByRole('region', { name: 'Absent today' })
    expect(await within(list).findByText('Bina')).toBeInTheDocument()
    expect(within(list).getByText('Grade 5 B · No reason yet')).toBeInTheDocument()
    expect(within(list).queryByText('Asha')).not.toBeInTheDocument()
    const reads = get.mock.calls.filter((c) => c[0] === '/academics/section-attendance')
    expect(reads.map((c) => (c[1] as { sectionId: string }).sectionId)).toEqual(['a'])
  })

  it('names a saved reason in the absent list', async () => {
    dayRows = [DAY_ROWS[0], { ...DAY_ROWS[1], excuseReason: 'Medical' }]
    wrap()
    await userEvent.click(screen.getByRole('button', { name: 'See who →' }))
    expect(await screen.findByText('Grade 5 B · Medical')).toBeInTheDocument()
  })

  it('by grade comes from the overview breakdowns, and is left out without them', () => {
    const view = wrap()
    expect(screen.queryByRole('heading', { name: 'By grade, this school year' })).not.toBeInTheDocument()
    view.unmount()
    breakdowns = { from: '2026-04-14', to: '2026-11-18', byWeekday: [], byGrade: [{ gradeLevel: '5', students: 2, attended: 50, recorded: 60, rate: 83.33 }, { gradeLevel: '4', students: 1, attended: 0, recorded: 0, rate: null }] }
    wrap()
    expect(screen.getByRole('heading', { name: 'By grade, this school year' })).toBeInTheDocument()
  })

  it('offers Mark a day closed only to a role that may edit the calendar (T-15)', () => {
    const view = wrap()
    // The shell's /calendar, not the remote's /academics/calendar (S2-11).
    expect(screen.getByRole('link', { name: 'Mark a day closed' })).toHaveAttribute('href', '/calendar')
    view.unmount()
    canEditCalendar = false
    wrap()
    expect(screen.queryByRole('link', { name: 'Mark a day closed' })).not.toBeInTheDocument()
  })

  it('lists not-taken classrooms first, each opening Take attendance', () => {
    wrap()
    const tiles = screen.getAllByRole('link', { name: /Open Take attendance/ })
    expect(tiles[0]).toHaveAttribute('href', '/classrooms/b?tab=progress&mode=attendance')
  })

  it('the watch list comes from the server for the year so far, with the same display', async () => {
    wrap()
    const watch = screen.getByRole('region', { name: 'missing 10% or more' })
    expect(await within(watch).findByText('Asha')).toBeInTheDocument()
    expect(within(watch).getByText('Grade 5 · missed 12 of 60 days')).toBeInTheDocument()
    expect(within(watch).getByText('80%')).toBeInTheDocument()
    expect(within(watch).getByText('1 student with fewer than 10 school days since joining is not judged yet.')).toBeInTheDocument()
    expect(get).toHaveBeenCalledWith(
      '/academics/attendance/chronic',
      { schoolId: 'school-1', academicYearId: 'y', startDate: '2026-04-14', endDate: '2026-11-18', limit: 12 },
      { signal: expect.any(AbortSignal) },
    )
    const hero = screen.getByRole('region', { name: "Where the school's attendance stands" })
    const flag = within(hero).getByRole('link', { name: /missing 10% or more/ })
    expect(flag).toHaveAttribute('href', '#attendance-watch')
    expect(flag).toHaveTextContent(/^1missing/)
  })

  it("counts the server's total, and says when the list is capped or partial", async () => {
    get.mockImplementation(async (url: string) => (url === '/academics/attendance/chronic' ? chronicPage({ total: 30, hasMore: true, partial: true, chronicThresholdPct: 15 }) : {}))
    wrap()
    const watch = await screen.findByRole('region', { name: 'missing 15% or more' })
    expect(within(watch).getByText('Showing the 1 with the lowest attendance, of 30.')).toBeInTheDocument()
    expect(within(watch).getByText("Some days couldn't be read, so this list may be short.")).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: "Where the school's attendance stands" })).getByRole('link', { name: /missing 15% or more/ })).toHaveTextContent(/^30missing/)
  })

  it('a failed read says so and retries', async () => {
    get.mockImplementation(async (url: string) => {
      if (url === '/academics/attendance/chronic') throw Object.assign(new Error('Forbidden'), { response: { status: 403, data: { statusCode: 403, code: 'ACADEMIC_AGGREGATES_STAFF_ONLY', message: 'School-wide figures are visible to school staff' } } })
      return {}
    })
    wrap()
    const watch = screen.getByRole('region', { name: 'missing 10% or more' })
    expect(await within(watch).findByText("Couldn't load who is chronically absent.")).toBeInTheDocument()
    const calls = get.mock.calls.length
    await userEvent.click(within(watch).getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(get.mock.calls.length).toBeGreaterThan(calls))
  })

  it('by weekday follows the school week, so Saturday is left out', () => {
    wrap()
    const week = screen.getByRole('figure', { name: 'By weekday' })
    expect(within(week).getByText('Friday')).toBeInTheDocument()
    expect(within(week).queryByText('Saturday')).not.toBeInTheDocument()
  })

  it('stepping back moves to the previous school day through the URL', async () => {
    wrap()
    await userEvent.click(screen.getByRole('button', { name: 'Previous school day' }))
    expect(search.date).toBe('2026-11-17')
  })

  it('texting guardians waits on the backend', async () => {
    wrap()
    await userEvent.click(screen.getByRole('button', { name: "Text guardians of today's absentees" }))
    expect(backendPending).toHaveBeenCalled()
  })

  it('the Export menu opens the monthly report page', async () => {
    const view = wrap()
    await userEvent.click(screen.getByRole('button', { name: 'Export' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Monthly attendance report' }))
    expect(search.mode).toBe('report')
    view.unmount()
    wrap()
    expect(screen.getByText('Monthly report page')).toBeInTheDocument()
  })
})
