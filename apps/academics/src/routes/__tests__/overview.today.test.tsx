/**
 * Overview "today" (E8): TenantAdmin sees the greeting, the to-do feed with
 * the exam ending today first ("See who is behind" opens its overview tab)
 * and the exam pipeline; without exams:view the exam items are absent.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import { bucketsApi, day, exam, examReads, examsApi, userAs, BUCKET_EXAMS_UNCOUNTED } from '../exams/__tests__/exams-fixtures'
import { formatSchoolDate } from '@edforge/date-utils'

const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => ({}), useParams: () => ({}) }))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../components/overview-v2/AttendanceTrendChart', () => ({ AttendanceTrendChart: () => <div />, AttendanceTrendChartFooter: () => null }))
vi.mock('../../components/overview-v2/AtRiskStudentsCard', () => ({ AtRiskStudentsCard: () => <div />, AtRiskStudentsCardFooter: () => null }))
const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../lib/api', () => ({ api: {}, apiGet, apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))

import { Overview } from '../overview'

function renderAs(user = { ...userAs('Principal', 'TenantAdmin'), name: 'Sita Rana' }, permissions: string[] = []) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user, activeSchoolId: 'school-1', permissionsBySchool: { 'school-1': permissions } }}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  return render(<Overview />, { wrapper })
}

const overviewApi = (url: string) => (url.startsWith('/academics/attendance') ? [] : url === '/academics/dashboard/overview' ? { schoolId: 'school-1', academicYearId: 'y1', date: '', enrollment: { totalEnrolled: 3, byGradeLevel: { '9': 2, '10': 1 }, byStatus: {} }, activeSectionsCount: 2, attendance: { date: '', totalStudents: 3, totalRecorded: 1, present: 1, absent: 0, late: 0, excused: 0, attendanceRate: 100 } } : undefined)

beforeEach(() => {
  navigate.mockReset()
  apiGet.mockReset()
  apiGet.mockImplementation(examsApi(overviewApi))
})

describe('Overview today (wave 4)', () => {
  it('greets, lists the exam ending today first and opens its overview from the card', async () => {
    renderAs()
    expect(await screen.findByRole('heading', { name: /Good (morning|afternoon|evening), Sita/ })).toBeInTheDocument()
    const card = await screen.findByRole('button', { name: /Mid-term Exam ends today/ })
    fireEvent.click(card)
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/exams/$examId', params: { examId: 'mid' }, search: { tab: 'overview' } }))
    expect(screen.getByText('Exams · where each one is')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /Take attendance/ }).length).toBeGreaterThan(0)
  })

  it("says students marked of the school's enrolled, the figure Classrooms › Attendance and Students show (#976 QA P0-2)", async () => {
    renderAs()
    expect(await screen.findByText('1 of 3 students marked so far today.')).toBeInTheDocument()
    expect(screen.getByTestId('figure-marked')).toHaveAttribute('data-value', '1/3')
  })

  it('says "Ended <date>" for an exam whose last day has passed, never "Ends today" (#976 QA P1-7)', async () => {
    const ended = day(-120)
    apiGet.mockImplementation(examsApi((url) => (url === '/academics/exams' ? { items: [exam({ examId: 'old', examName: 'First Terminal', status: 'in_progress', startDate: day(-125), endDate: ended })], hasMore: false } : overviewApi(url))))
    renderAs()
    const column = await screen.findByRole('region', { name: 'In progress' })
    expect(await within(column).findByText(`Ended ${formatSchoolDate(ended, 'monthDay', { calendar: 'gregorian', language: 'en' })}`)).toBeInTheDocument()
    expect(within(column).queryByText('Ends today')).not.toBeInTheDocument()
  })

  it('says "Ends today" on the last day itself', async () => {
    renderAs()
    const column = await screen.findByRole('region', { name: 'In progress' })
    expect(await within(column).findByText('Ends today')).toBeInTheDocument()
  })

  it('leaves exam items out for a role without exams:view', async () => {
    renderAs({ ...userAs('Teacher'), name: 'Ram' }, ['attendance:view,create', 'students:view'])
    expect(await screen.findByRole('heading', { name: /Ram/ })).toBeInTheDocument()
    expect(screen.queryByText('Exams · where each one is')).not.toBeInTheDocument()
    expect(screen.queryByText(/ends today/)).not.toBeInTheDocument()
    expect(apiGet.mock.calls.some(([url]) => url === '/academics/exams')).toBe(false)
  })

  it('links to Curriculum from the header now it is off the sidebar (S2-15)', async () => {
    renderAs()
    fireEvent.click(await screen.findByRole('button', { name: 'Curriculum' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/curriculum', search: {} })
  })

  it('has no Curriculum link for a role that cannot see courses (S2-15)', async () => {
    renderAs({ ...userAs('Teacher'), name: 'Ram' }, ['attendance:view,create', 'students:view'])
    expect(await screen.findByRole('heading', { name: /Ram/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Curriculum' })).not.toBeInTheDocument()
  })

  it('counts draft cards from the exam list: no result-card read per exam, and no papers (#976 QA P1-1)', async () => {
    apiGet.mockImplementation(examsApi((url, params) => bucketsApi(url, params) ?? overviewApi(url)))
    const { container } = renderAs()
    // One publish card per ready exam, each with its draft cards counted; the section carries the shared figure.
    expect(await screen.findByText('3 result cards are ready to review.')).toBeInTheDocument()
    expect(screen.getByText('2 result cards are ready to review.')).toBeInTheDocument()
    expect(container.querySelector('[data-testid="figure-readyToPublish"]')).toHaveAttribute('data-value', '2')
    expect(examReads(apiGet.mock.calls)).toEqual({ examLists: 1, paperReads: 0, resultCards: [] })
  })

  it('leaves the card count out when an older server lists no counts, and still reads no cards', async () => {
    apiGet.mockImplementation(examsApi((url, params) => bucketsApi(url, params, BUCKET_EXAMS_UNCOUNTED) ?? overviewApi(url)))
    const { container } = renderAs()
    await waitFor(() => expect(container.querySelector('[data-testid="figure-readyToPublish"]')).toHaveAttribute('data-value', '2'))
    expect(screen.queryByText(/result cards? (is|are) ready to review/)).not.toBeInTheDocument()
    expect(screen.queryByText(/^0 result cards/)).not.toBeInTheDocument()
    expect(examReads(apiGet.mock.calls)).toEqual({ examLists: 1, paperReads: 0, resultCards: [] })
  })
})
