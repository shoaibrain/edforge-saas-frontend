/**
 * The Academics overview (S10-01, #926): one band with the classrooms today
 * as the picture strip (tiles up to 12, grade rows above), the Attendance,
 * At risk, Exams and Students columns, Coming up and Set up. A figure whose
 * read fails or is not the reader's is left out, never drawn as 0.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import { bucketsApi, day, examReads, examsApi, userAs } from '../exams/__tests__/exams-fixtures'

const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({ to, params, search, children, ...rest }: { to: string; params?: Record<string, string>; search?: Record<string, string>; children: ReactNode }) => (
    <a href={`${to.replace('$sectionId', params?.sectionId ?? '')}?${new URLSearchParams(search ?? {}).toString()}`} {...rest}>{children}</a>
  ),
  useRouter: () => ({ buildLocation: ({ params }: { params: { sectionId: string } }) => ({ publicHref: `/academics/classrooms/${params.sectionId}` }) }),
  useSearch: () => ({}),
  useParams: () => ({}),
}))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
const navigateApp = vi.hoisted(() => vi.fn())
vi.mock('@edforge/config/school-context-channel', async (orig) => ({ ...(await orig<Record<string, unknown>>()), navigateApp }))
const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../lib/api', () => ({ api: {}, apiGet, apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))

import { OverviewToday } from '../OverviewToday'

const ADMIN = { ...userAs('Principal', 'TenantAdmin'), name: 'Sita Rana' }

function renderAs(user: unknown = ADMIN, permissions: string[] = []) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user, activeSchoolId: 'school-1', permissionsBySchool: { 'school-1': permissions } } as never}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  return render(<OverviewToday />, { wrapper })
}

/** `count` classrooms, `perGrade` to a grade: Grade 1 A, Grade 1 B, …; the first `taken` have taken attendance. */
function school(count: number, perGrade: number, taken: number) {
  const letters = 'ABCDEFGHIJ'
  const sections = Array.from({ length: count }, (_, i) => ({
    sectionId: `s${i}`,
    courseName: `Grade ${Math.floor(i / perGrade) + 1}`,
    sectionNumber: letters[i % perGrade]!,
    studentCount: 20,
    recordedCount: i < taken ? 20 : 0,
    presentCount: i < taken ? 19 : undefined,
    isComplete: i < taken,
  }))
  const overview = {
    todaySummary: { date: day(0), totalStudents: count * 20, totalRecorded: taken * 20, present: taken * 19, absent: taken, late: 0, excused: 0, attendanceRate: 95 },
    sectionCompletion: { totalSections: count, sectionsWithAttendance: taken, sections },
    isInstructionalDay: true,
    trend: [],
    atRiskStudents: [],
    totalAtRiskCount: 0,
  }
  const list = { items: sections.map((s) => ({ sectionId: s.sectionId, sectionName: `${s.courseName} ${s.sectionNumber}`, isActive: true })), hasMore: false }
  return { overview, list }
}

const DASHBOARD = {
  schoolId: 'school-1',
  academicYearId: 'y1',
  date: '',
  enrollment: { totalEnrolled: 214, byGradeLevel: {}, byStatus: {} },
  activeSectionsCount: 10,
  attendance: { date: '', totalStudents: 214, totalRecorded: 0, present: 0, absent: 0, late: 0, excused: 0, attendanceRate: 0 },
}

function routes(s = school(10, 1, 6), over: (url: string, params?: Record<string, unknown>) => unknown = () => undefined) {
  return examsApi((url, params) => {
    const hit = over(url, params)
    if (hit !== undefined) return hit
    if (url === '/academics/attendance/overview') return s.overview
    if (url === '/academics/sections') return s.list
    if (url === '/academics/dashboard/overview') return DASHBOARD
    if (url === '/academics/attendance/alerts')
      return { alerts: [{ studentId: 'st1', attendanceRate: 72 }, { studentId: 'st2', attendanceRate: 81 }, { studentId: 'st3', attendanceRate: 93 }], totalAtRiskCount: 7 }
    if (url === '/calendar-blocks')
      return { items: [{ blockId: 'b1', blockName: 'Sports day', startDate: day(5), endDate: day(5) }], hasMore: false }
    return undefined
  })
}

beforeEach(() => {
  navigate.mockReset()
  navigateApp.mockReset()
  apiGet.mockReset()
  apiGet.mockImplementation(routes())
})

const figure = (container: HTMLElement, name: string) => container.querySelector(`[data-testid="figure-${name}"]`)

describe('Past days not marked (R4B-4)', () => {
  const backlog = {
    schoolId: 'school-1', view: 'backlog', windowDays: 5, from: day(-6), to: day(-1), missingCount: 3,
    days: [
      { date: day(-3), sections: [{ sectionId: 's9', sectionName: 'Grade 9 A', teacherName: 'Hari KC' }] },
      { date: day(-1), sections: [{ sectionId: 's2', courseName: 'Grade 2', sectionNumber: 'B' }, { sectionId: 's1', sectionName: 'Grade 1 A' }] },
      { date: day(-2), sections: [] },
    ],
  }
  const asked = (url: string, params?: Record<string, unknown>) => url === '/academics/attendance/summary' && params?.view === 'backlog'

  it('lists the days with classrooms not marked, newest first, each opening its attendance on that day', async () => {
    apiGet.mockImplementation(routes(undefined, (url, params) => (asked(url, params) ? backlog : undefined)))
    renderAs()
    const panel = await screen.findByRole('region', { name: 'Past days not marked' })
    expect(within(panel).getByText('3 classrooms over the last 5 school days')).toBeInTheDocument()
    const days = within(panel).getAllByRole('listitem')
    expect(days).toHaveLength(2)
    expect(within(days[0]!).getAllByRole('link').map((a) => a.textContent)).toEqual(['Grade 1 A', 'Grade 2 B'])
    const room = within(days[1]!).getByRole('link', { name: 'Grade 9 A' })
    expect(room).toHaveAttribute('href', `/classrooms/s9?tab=progress&mode=attendance&date=${day(-3)}`)
    expect(room).toHaveAttribute('title', 'Class teacher: Hari KC')
    expect(apiGet).toHaveBeenCalledWith('/academics/attendance/summary', { schoolId: 'school-1', view: 'backlog' }, expect.anything())
  })

  it('names the first eight classrooms of a day and counts the rest', async () => {
    const many = Array.from({ length: 11 }, (_, i) => ({ sectionId: `r${i}`, sectionName: `Grade ${i + 1} A` }))
    apiGet.mockImplementation(routes(undefined, (url, params) => (asked(url, params) ? { ...backlog, missingCount: 11, days: [{ date: day(-1), sections: many }] } : undefined)))
    renderAs()
    const panel = await screen.findByRole('region', { name: 'Past days not marked' })
    expect(within(panel).getAllByRole('link')).toHaveLength(8)
    expect(within(panel).getByText('and 3 more')).toBeInTheDocument()
  })

  it('says when the window cannot be read, rather than that nothing is missing', async () => {
    const down = Object.assign(new Error('unavailable'), { response: { status: 503, data: { code: 'ATTENDANCE_BACKLOG_UNAVAILABLE', message: 'x' } } })
    apiGet.mockImplementation(routes(undefined, (url, params) => (asked(url, params) ? down : undefined)))
    renderAs()
    const panel = await screen.findByRole('region', { name: 'Past days not marked' })
    expect(within(panel).getByText("Past days can't be checked right now. Try again later.")).toBeInTheDocument()
  })

  it('is left out when every classroom is marked, on a server without the view, and without attendance', async () => {
    apiGet.mockImplementation(routes(undefined, (url, params) => (asked(url, params) ? { ...backlog, missingCount: 0, days: [] } : undefined)))
    const { unmount } = renderAs()
    await screen.findByText('10 classrooms')
    expect(screen.queryByRole('region', { name: 'Past days not marked' })).not.toBeInTheDocument()
    unmount()
    apiGet.mockImplementation(routes(undefined, (url, params) => (asked(url, params) ? Object.assign(new Error('no'), { response: { status: 400, data: { code: 'VALIDATION_ERROR' } } }) : undefined)))
    const second = renderAs()
    await screen.findByText('10 classrooms')
    expect(screen.queryByRole('region', { name: 'Past days not marked' })).not.toBeInTheDocument()
    second.unmount()
    apiGet.mockClear()
    renderAs({ ...userAs('Accountant'), name: 'Ram' }, [])
    await screen.findByRole('heading', { level: 1, name: 'Academics' })
    expect(apiGet.mock.calls.some(([url, params]) => asked(url as string, params as Record<string, unknown>))).toBe(false)
  })
})

describe('Academics overview (S10-01)', () => {
  it('shows one visible title, the day and its classrooms, and the four columns with their figures', async () => {
    const { container } = renderAs()
    expect(screen.getByRole('heading', { level: 1, name: 'Academics' })).toBeInTheDocument()
    expect(await screen.findByText('10 classrooms')).toBeInTheDocument()
    await vi.waitFor(() => expect(figure(container, 'marked')).toHaveAttribute('data-value', '120/200'))
    expect(figure(container, 'classroomsTaken')).toHaveAttribute('data-value', '6/10')
    expect(screen.getByText('6 of 10 classrooms taken')).toBeInTheDocument()
    expect(screen.getByText('6 absent')).toBeInTheDocument()
    // At risk is the server's count of students below 90%, term to date, not the capped list.
    expect(await screen.findByText('below 90% this term')).toBeInTheDocument()
    expect(within(screen.getByText('At risk').closest('section') ?? document.body).getByText('7')).toBeInTheDocument()
    expect(figure(container, 'students')).toHaveAttribute('data-value', '214')
    await vi.waitFor(() => expect(figure(container, 'readyToPublish')).not.toBeNull())
  })

  it('rolls the school up by grade, in grade order, with no read of every classroom (Round 4, Anchor 2)', async () => {
    const s = school(10, 1, 6)
    ;(s.overview.todaySummary as Record<string, unknown>).byGradeLevel = {
      '10': { total: 20, present: 19, absent: 1, rate: 95, recordedCount: 20 },
      NUR: { total: 18, present: 16, absent: 2, rate: 89 },
    }
    apiGet.mockImplementation(routes(s, (url) => (url === '/academics/dashboard/overview' ? { ...DASHBOARD, enrollment: { ...DASHBOARD.enrollment, byGradeLevel: { '2': 30, '10': 20, NUR: 18 } } } : undefined)))
    renderAs()
    const byGrade = await screen.findByRole('region', { name: 'By grade' })
    const rows = within(byGrade).getAllByRole('listitem')
    expect(rows.map((r) => r.getAttribute('data-grade'))).toEqual(['NUR', '2', '10'])
    expect(rows[0]).toHaveAccessibleName('Nursery, 18 enrolled, 16 present, 2 absent today')
    expect(rows[1]).toHaveAccessibleName('Grade 2, 30 enrolled')
    // The classrooms come from the day's overview; the year's classroom list is not read.
    expect(apiGet.mock.calls.some(([url]) => url === '/academics/sections')).toBe(false)
    expect(screen.queryByRole('list', { name: /Classrooms today/ })).not.toBeInTheDocument()
  })

  it("draws the term's progress as the band's strip, and the year's exams by stage", async () => {
    renderAs()
    expect(await screen.findByText('Day 31 of 91')).toBeInTheDocument()
    expect(screen.getByText('Term 3')).toBeInTheDocument()
    const exams = await screen.findByRole('region', { name: 'Exams this year' })
    for (const stage of ['draft', 'underWay', 'built', 'published']) expect(exams.querySelector(`[data-stage="${stage}"]`)).not.toBeNull()
  })

  it('names a large school by its classrooms, with no tile per classroom', async () => {
    apiGet.mockImplementation(routes(school(114, 6, 40)))
    renderAs()
    expect(await screen.findByText('114 classrooms')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: /Classrooms today/ })).not.toBeInTheDocument()
  })

  it('opens each column from its one link', async () => {
    renderAs()
    fireEvent.click(await screen.findByRole('link', { name: /Monthly report/ }))
    expect(navigate).toHaveBeenCalledWith({ to: '/classrooms', search: { tab: 'attendance', mode: 'report' } })
    fireEvent.click(await screen.findByRole('link', { name: /See them/ }))
    expect(navigate).toHaveBeenCalledWith({ to: '/students', search: { check: 'low_attendance' } })
    fireEvent.click(screen.getByRole('link', { name: 'Curriculum' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/curriculum', search: {} })
  })

  it('lists Coming up from the calendar and Set up as links', async () => {
    renderAs()
    expect(await screen.findByText('Sports day')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: /Calendar/ }))
    expect(navigateApp).toHaveBeenCalledWith('/calendar')
    fireEvent.click(screen.getByRole('link', { name: /School setup/ }))
    expect(navigateApp).toHaveBeenCalledWith('/academics/setup')
  })

  it('counts draft result cards from the exam list, with no result-card read per exam (S4-05, #976 QA P1-1)', async () => {
    apiGet.mockImplementation(routes(undefined, bucketsApi))
    const { container } = renderAs()
    await vi.waitFor(() => expect(figure(container, 'readyToPublish')).toHaveAttribute('data-value', '2'))
    expect(await screen.findByText('5 result cards')).toBeInTheDocument()
    expect(examReads(apiGet.mock.calls)).toEqual({ examLists: 1, paperReads: 0, resultCards: [] })
  })

  it('says the overview did not load, with Try again, when the current year cannot be read (S13-09)', async () => {
    apiGet.mockImplementation(routes(undefined, (url) => (url === '/schools/school-1/academic-years/current' ? new Error('boom') : undefined)))
    renderAs()
    expect(await screen.findByRole('alert', {}, { timeout: 8000 })).toHaveTextContent('The overview did not load')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('leaves attendance out, never as 0, when its reads fail or say nothing', async () => {
    const { attendance: _none, ...noAttendance } = DASHBOARD
    apiGet.mockImplementation(
      routes(undefined, (url) => (url === '/academics/attendance/overview' ? new Error('boom') : url === '/academics/dashboard/overview' ? noAttendance : undefined)),
    )
    const { container } = renderAs()
    await vi.waitFor(() => expect(figure(container, 'students')).toHaveAttribute('data-value', '214'))
    expect(figure(container, 'marked')).toBeNull()
    expect(figure(container, 'classroomsTaken')).toBeNull()
    expect(screen.queryByRole('list', { name: /Classrooms today/ })).not.toBeInTheDocument()
  })

  it('shows a reader only what is theirs: no attendance, exams or Curriculum without the permission', async () => {
    const { container } = renderAs({ ...userAs('Teacher'), name: 'Ram' }, ['enrollment:view'])
    await vi.waitFor(() => expect(figure(container, 'students')).toHaveAttribute('data-value', '214'))
    expect(screen.queryByText('Attendance')).not.toBeInTheDocument()
    expect(screen.queryByText('At risk')).not.toBeInTheDocument()
    expect(screen.queryByText('Exams')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Curriculum' })).not.toBeInTheDocument()
    const urls = apiGet.mock.calls.map(([url]) => url)
    expect(urls).not.toContain('/academics/attendance/overview')
    expect(urls).not.toContain('/academics/exams')
  })
})
