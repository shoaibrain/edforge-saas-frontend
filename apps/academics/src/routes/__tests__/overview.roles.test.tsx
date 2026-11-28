/**
 * Academics Overview by role, read from the server's permissions:
 * T-2 / T-10 a teacher is offered neither Enroll Student nor the enrollment
 * export, and today's attendance reads "Not taken yet" (not 0.0%) before any is
 * taken; R-2 / R-3 an accountant, who may read neither attendance nor
 * enrollment, sees the role message and none of the attendance reads are made;
 * a refused school-year read shows the same message. Mocked at the API
 * boundary, the refusal with a real error envelope. i18n is not initialised in
 * tests, so copy reads as its keys.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, type AxiosResponse } from 'axios'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import type { UserIdentity } from '@edforge/types'

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../components/overview-v2/AttendanceTrendChart', () => ({ AttendanceTrendChart: () => <div />, AttendanceTrendChartFooter: () => null }))
vi.mock('../../components/overview-v2/EnrollmentByGradeChart', () => ({ EnrollmentByGradeChart: () => <div />, EnrollmentByGradeChartFooter: () => null }))
vi.mock('../../components/overview-v2/AtRiskStudentsCard', () => ({ AtRiskStudentsCard: () => <div />, AtRiskStudentsCardFooter: () => null }))
vi.mock('../../components/overview-v2/StaffRosterCard', () => ({ StaffRosterCard: () => <div /> }))

const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../lib/api', () => ({ api: {}, apiGet, apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))

import { Overview } from '../legacy/Overview'

const TEACHER = ['students:view', 'grades:view,edit', 'attendance:view,create,edit', 'courses:view', 'scheduling:view', 'gradelevels:view']
const ACCOUNTANT = ['students:view', 'billing:*', 'payroll:view', 'expenses:*', 'reports:finance']

const userAs = (role: string) => ({ id: 'user-1', globalRole: 'TenantUser', tenantId: 't-1', assignments: { 'school-1': role } }) as unknown as UserIdentity

const overview = (recorded: number) => ({
  schoolId: 'school-1',
  academicYearId: 'y83',
  date: '2026-11-24',
  enrollment: { totalEnrolled: 3, byGradeLevel: { '6': 3 }, byStatus: {}, recentEnrollments: 0 },
  activeSectionsCount: 2,
  attendance: { date: '2026-11-24', totalStudents: 3, totalRecorded: recorded, present: 0, absent: 0, late: 0, excused: 0, attendanceRate: 0 },
})

const refused = () =>
  new AxiosError('Forbidden', 'ERR_BAD_REQUEST', undefined, undefined, { status: 403, data: { statusCode: 403, message: 'Forbidden resource' } } as AxiosResponse)

let yearRefused = false

function renderAs(role: string, permissions: string[]) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } })}>
      <ABACContext.Provider value={{ user: userAs(role), activeSchoolId: 'school-1', permissionsBySchool: { 'school-1': permissions } }}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  return render(<Overview />, { wrapper })
}

const calledUrls = () => apiGet.mock.calls.map(([url]) => url as string)

beforeEach(() => {
  yearRefused = false
  apiGet.mockReset()
  apiGet.mockImplementation(async (url: string) => {
    if (url === '/schools/school-1/academic-years/current') {
      if (yearRefused) throw refused()
      return { yearId: 'y83', name: '2083' }
    }
    if (url === '/academics/dashboard/overview') return overview(0)
    if (url.startsWith('/academics/attendance')) return []
    if (url === '/schools/school-1/staff') return { items: [] }
    return { items: [] }
  })
})

describe('Academics Overview by role', () => {
  it('offers a teacher attendance but not enrolling or the export, and says attendance is not taken yet', async () => {
    renderAs('Teacher', TEACHER)
    expect(await screen.findByText('moduleOverview.kpis.notTakenYet')).toBeInTheDocument()
    expect(screen.queryByText('0.0%')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /takeAttendance/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /enrollStudent/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /exportCsv/ })).not.toBeInTheDocument()
  })

  it('shows an accountant the role message and makes no attendance reads', async () => {
    renderAs('Accountant', ACCOUNTANT)
    expect(await screen.findByText('moduleOverview.guards.roleTitle')).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 0))
    expect(calledUrls().some((u) => u.startsWith('/academics/attendance'))).toBe(false)
  })

  it('shows the role message when the school year is refused', async () => {
    yearRefused = true
    renderAs('Teacher', TEACHER)
    expect(await screen.findByText('moduleOverview.guards.roleTitle')).toBeInTheDocument()
  })
})
