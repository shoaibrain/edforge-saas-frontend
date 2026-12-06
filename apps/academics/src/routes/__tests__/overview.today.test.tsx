/**
 * Overview "today" (E8): TenantAdmin sees the greeting, the to-do feed with
 * the exam ending today first ("See who is behind" opens its overview tab)
 * and the exam pipeline; without exams:view the exam items are absent.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import { examsApi, userAs } from '../exams/__tests__/exams-fixtures'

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

beforeEach(() => {
  navigate.mockReset()
  apiGet.mockReset()
  apiGet.mockImplementation(examsApi((url) => (url.startsWith('/academics/attendance') ? [] : url === '/academics/dashboard/overview' ? { schoolId: 'school-1', academicYearId: 'y1', date: '', enrollment: { totalEnrolled: 3, byGradeLevel: { '9': 2, '10': 1 }, byStatus: {} }, activeSectionsCount: 2, attendance: { date: '', totalStudents: 3, totalRecorded: 1, present: 1, absent: 0, late: 0, excused: 0, attendanceRate: 100 } } : undefined)))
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
})
