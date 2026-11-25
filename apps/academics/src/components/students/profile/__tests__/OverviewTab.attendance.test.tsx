/// <reference types="@testing-library/jest-dom" />
/**
 * The Overview's attendance card reads the same 30 days from student-trends as
 * the Students list, so a student marked today shows the list's rate. A student
 * with no attendance marked shows "—" and "No attendance yet", never a 0%
 * Critical. Mocked at the API boundary.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { OverviewTab } from '../OverviewTab'

const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../../../lib/api', () => ({ apiGet }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
vi.mock('@edforge/abac', () => ({ usePermission: () => true }))
vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a> }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../hooks/useAttendance', () => ({
  useStudentAttendance: () => ({ data: [], isLoading: false, error: null }),
}))
vi.mock('../../../../hooks', () => ({
  useCurrentAcademicYear: () => ({ data: { yearId: 'y1' } }),
  useStudentGrades: () => ({ data: { gpa: null, grades: [] }, isLoading: false, error: null }),
}))

const student = {
  studentId: 's1',
  currentGradeLevel: '5',
  currentEnrollment: { enrollmentId: 'e1', academicYearId: 'y1', gradeLevel: '5', enrollmentDate: '2026-04-14', status: 'enrolled' },
  classrooms: [{ classroomId: 'sec-1', name: 'Grade 5 A', subject: 'Maths' }],
} as unknown as StudentProfileResponseDto

let trends: Record<string, unknown> = {}

function renderTab() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <OverviewTab student={student} />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  trends = {}
  apiGet.mockReset()
  apiGet.mockImplementation(async (url: string) => {
    if (url === '/academics/attendance/student-trends') return { trends }
    throw new Error(`unexpected ${url}`)
  })
})

describe('Student Overview, attendance', () => {
  it('reads the student-trends rate the Students list shows', async () => {
    trends = { s1: { rate: 100, series: [100], trend: 'stable', totalDays: 1, absentDays: 0 } }
    renderTab()
    expect(await screen.findByText('100.0%')).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith('/academics/attendance/student-trends', expect.objectContaining({ schoolId: 'school-1', studentIds: 's1' }), expect.anything())
    expect(screen.queryByText('studentProfile.overview.noAttendanceYet')).not.toBeInTheDocument()
  })

  it('shows no rate and no badge when no attendance is recorded', async () => {
    renderTab()
    expect(await screen.findByText('studentProfile.overview.noAttendanceYet')).toBeInTheDocument()
    expect(screen.queryByText('0.0%')).not.toBeInTheDocument()
    expect(screen.queryByText('performance.critical')).not.toBeInTheDocument()
    expect(screen.queryByText('alerts.lowAttendance')).not.toBeInTheDocument()
  })

  it('keeps the rate, its label and the low-attendance note once attendance is recorded', async () => {
    trends = { s1: { rate: 70, series: [70], trend: 'stable', totalDays: 20, absentDays: 6 } }
    renderTab()
    expect(await screen.findByText('70.0%')).toBeInTheDocument()
    expect(screen.getByText('performance.critical')).toBeInTheDocument()
    expect(screen.getByText('alerts.lowAttendance')).toBeInTheDocument()
  })
})
