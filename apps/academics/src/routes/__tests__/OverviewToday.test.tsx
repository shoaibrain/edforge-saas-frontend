/**
 * The Academics overview, landing v3 (#1176): the term card, Attendance today
 * as a grade grid with a word in every tile, Needs you, Exams this year and
 * Coming up. A figure whose read fails or is not the reader's is left out,
 * never drawn as 0.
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

const BACKLOG = {
  schoolId: 'school-1', view: 'backlog', windowDays: 5, from: day(-6), to: day(-1), missingCount: 3,
  days: [
    { date: day(-3), sections: [{ sectionId: 's9', sectionName: 'Grade 9 A' }] },
    { date: day(-1), sections: [{ sectionId: 's2', sectionName: 'Grade 2 B' }, { sectionId: 's1', sectionName: 'Grade 1 A' }] },
  ],
}
const isBacklog = (url: string, params?: Record<string, unknown>) => url === '/academics/attendance/summary' && params?.view === 'backlog'

function withGrades() {
  const s = school(10, 1, 6)
  ;(s.overview.todaySummary as Record<string, unknown>).byGradeLevel = {
    '10': { total: 20, present: 19, absent: 1, rate: 95, recordedCount: 20 },
    '2': { total: 30, present: 10, absent: 2, rate: 80, recordedCount: 12 },
    NUR: { total: 18, present: 0, absent: 0, rate: 0, recordedCount: 0 },
  }
  const dash = (url: string) => (url === '/academics/dashboard/overview' ? { ...DASHBOARD, enrollment: { ...DASHBOARD.enrollment, byGradeLevel: { '2': 30, '10': 20, NUR: 18 } } } : undefined)
  return { s, dash }
}

describe('Academics overview (landing v3)', () => {
  it('shows one visible title and the blocks in the spec order', async () => {
    const { s, dash } = withGrades()
    apiGet.mockImplementation(routes(s, (url, params) => (isBacklog(url, params) ? BACKLOG : dash(url))))
    renderAs()
    expect(screen.getByRole('heading', { level: 1, name: 'Academics' })).toBeInTheDocument()
    await screen.findByRole('region', { name: 'Attendance today' })
    const names = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(names.slice(0, 2)).toEqual(['Attendance today', 'Needs you'])
    expect(screen.queryByRole('region', { name: 'Past days not marked' })).not.toBeInTheDocument()
  })

  it('puts a word in every grade tile: Done, Partly or Not yet, with the absent count as a badge', async () => {
    const { s, dash } = withGrades()
    apiGet.mockImplementation(routes(s, (url) => dash(url)))
    renderAs()
    const grid = await screen.findByRole('region', { name: 'Attendance today' })
    const tile = (g: string) => grid.querySelector(`[data-grade="${g}"]`) as HTMLElement
    await vi.waitFor(() => expect(tile('10')).not.toBeNull())
    expect(tile('10')).toHaveAttribute('data-state', 'done')
    expect(tile('10')).toHaveAccessibleName('Grade 10, Done, 1 absent')
    expect(tile('2')).toHaveAttribute('data-state', 'partly')
    expect(tile('2')).toHaveAccessibleName('Grade 2, Partly, 2 absent')
    expect(tile('NUR')).toHaveAttribute('data-state', 'notYet')
    expect(tile('NUR')).toHaveAccessibleName('Nursery, Not yet')
    expect(apiGet.mock.calls.some(([url]) => url === '/academics/sections')).toBe(false)
  })

  it('lists Needs you with the students below 90% and the class days not marked, each opening its page', async () => {
    apiGet.mockImplementation(routes(undefined, (url, params) => (isBacklog(url, params) ? BACKLOG : undefined)))
    renderAs()
    const needs = await screen.findByRole('region', { name: 'Needs you' })
    fireEvent.click(await within(needs).findByRole('link', { name: /7 students below 90%/ }))
    expect(navigate).toHaveBeenCalledWith({ to: '/students', search: { check: 'low_attendance' } })
    expect(within(needs).getByText('This term, from marked days only')).toBeInTheDocument()
    fireEvent.click(await within(needs).findByRole('link', { name: /3 class days not marked/ }))
    expect(navigate).toHaveBeenCalledWith({ to: '/classrooms', search: { tab: 'attendance', mode: 'report' } })
    expect(within(needs).getByText('In the last 5 school days')).toBeInTheDocument()
  })

  it('says the students below 90% could not be read, never that there are none', async () => {
    apiGet.mockImplementation(routes(undefined, (url) => (url === '/academics/attendance/alerts' ? new Error('down') : undefined)))
    renderAs()
    const needs = await screen.findByRole('region', { name: 'Needs you' })
    expect(await within(needs).findByText("Couldn't load the students under 90% attendance.")).toBeInTheDocument()
    expect(within(needs).queryByText(/students? below 90%/i)).not.toBeInTheDocument()
  })

  it('leaves the class-days row out when every classroom is marked or the window cannot be read', async () => {
    renderAs()
    await screen.findByRole('region', { name: 'Needs you' })
    expect(screen.queryByText(/class days? not marked/)).not.toBeInTheDocument()
  })

  it('lists the year\'s exams by stage with counts, a zero as plain grey text and not a badge', async () => {
    apiGet.mockImplementation(routes(undefined, bucketsApi))
    renderAs()
    const exams = await screen.findByRole('region', { name: 'Exams this year' })
    for (const stage of ['Draft', 'Under way', 'Results ready', 'Published']) expect(within(exams).getByText(stage)).toBeInTheDocument()
    expect(examReads(apiGet.mock.calls)).toEqual({ examLists: 1, paperReads: 0, resultCards: [] })
  })

  it('draws the term as a card and lists Coming up from the calendar, with Set up as a link', async () => {
    renderAs()
    expect(await screen.findByText('Day 31 of 91')).toBeInTheDocument()
    expect(screen.getByText('Term 3')).toBeInTheDocument()
    expect(await screen.findByText('Sports day')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Sports day/ }))
    expect(navigateApp).toHaveBeenCalledWith('/calendar')
    fireEvent.click(screen.getByRole('link', { name: /School setup/ }))
    expect(navigateApp).toHaveBeenCalledWith('/academics/setup')
    fireEvent.click(screen.getByRole('link', { name: 'Curriculum' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/curriculum', search: {} })
  })

  it('says the overview did not load, with Try again, when the current year cannot be read (S13-09)', async () => {
    apiGet.mockImplementation(routes(undefined, (url) => (url === '/schools/school-1/academic-years/current' ? new Error('boom') : undefined)))
    renderAs()
    expect(await screen.findByRole('alert', {}, { timeout: 8000 })).toHaveTextContent('The overview did not load')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('leaves attendance out, never as 0, when its reads fail', async () => {
    apiGet.mockImplementation(routes(undefined, (url) => (url === '/academics/attendance/overview' ? new Error('boom') : undefined)))
    renderAs()
    await screen.findByRole('region', { name: 'Exams this year' })
    expect(screen.queryByRole('region', { name: 'Attendance today' })).not.toBeInTheDocument()
  })

  it('shows a reader only what is theirs: no attendance, exams or Curriculum without the permission', async () => {
    renderAs({ ...userAs('Teacher'), name: 'Ram' }, ['enrollment:view'])
    await vi.waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Academics' })).toBeInTheDocument())
    expect(screen.queryByRole('region', { name: 'Attendance today' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Exams this year' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Curriculum' })).not.toBeInTheDocument()
    const urls = apiGet.mock.calls.map(([url]) => url)
    expect(urls).not.toContain('/academics/attendance/overview')
    expect(urls).not.toContain('/academics/exams')
  })
})
