/// <reference types="@testing-library/jest-dom" />
/**
 * The Overview's attendance card: a student with no attendance marked shows
 * "—" and "No attendance yet", never a 0% Critical; a student with marks
 * keeps the rate and its label.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { OverviewTab } from '../OverviewTab'

let summary: Record<string, number> | undefined
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a> }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../hooks/useAttendance', () => ({
  useStudentAttendanceSummary: () => ({ data: summary, error: null }),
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

beforeEach(() => {
  summary = undefined
})

describe('Student Overview, attendance', () => {
  it('shows no rate and no badge when no attendance is recorded', () => {
    summary = { attendanceRate: 0, totalDays: 0, present: 0, absent: 0, late: 0, excused: 0 }
    render(<OverviewTab student={student} />)
    expect(screen.getByText('studentProfile.overview.noAttendanceYet')).toBeInTheDocument()
    expect(screen.queryByText('0.0%')).not.toBeInTheDocument()
    expect(screen.queryByText('performance.critical')).not.toBeInTheDocument()
    expect(screen.queryByText('alerts.lowAttendance')).not.toBeInTheDocument()
  })

  it('keeps the rate, its label and the low-attendance note once attendance is recorded', () => {
    summary = { attendanceRate: 70, totalDays: 20, present: 14, absent: 6, late: 0, excused: 0 }
    render(<OverviewTab student={student} />)
    expect(screen.getByText('70.0%')).toBeInTheDocument()
    expect(screen.getByText('performance.critical')).toBeInTheDocument()
    expect(screen.getByText('alerts.lowAttendance')).toBeInTheDocument()
    expect(screen.queryByText('studentProfile.overview.noAttendanceYet')).not.toBeInTheDocument()
  })
})
