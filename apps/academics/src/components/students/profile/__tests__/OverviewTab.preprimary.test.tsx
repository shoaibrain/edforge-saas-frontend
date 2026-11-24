/// <reference types="@testing-library/jest-dom" />
/**
 * A pre-primary student's Overview shows marks without letters or GPA,
 * whatever the server stored (it keeps letters until acadPrePrimaryUnjudged
 * flips); a student in Grade 1 and up keeps both.
 */
import { describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { OverviewTab } from '../OverviewTab'

vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a> }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/abac', () => ({ usePermission: () => true }))
vi.mock('../../../school/gradebook/useStudentRates', () => ({ useStudentTrends: () => ({ trends: new Map(), isLoading: false }) }))
vi.mock('../../../../hooks/useAttendance', () => ({
  useStudentAttendance: () => ({ data: [], isLoading: false, error: null }),
}))
vi.mock('../../../../hooks', () => ({
  useCurrentAcademicYear: () => ({ data: { yearId: 'y1' } }),
  useStudentGrades: () => ({
    data: {
      gpa: { termGpa: 0, cumulativeGpa: 0, weightedGpa: 0 },
      grades: [{ gradeId: 'g1', courseId: 'c1', courseName: 'World Around Us', numericGrade: 0, letterGrade: 'E', gpaPoints: 0, categoryGrades: [], assignments: [] }],
    },
    isLoading: false,
    error: null,
  }),
}))

const student = (gradeLevel: string) =>
  ({
    studentId: 's1',
    currentGradeLevel: gradeLevel,
    currentEnrollment: { enrollmentId: 'e1', academicYearId: 'y1', gradeLevel, enrollmentDate: '2026-04-14', status: 'enrolled' },
    classrooms: [{ classroomId: 'sec-1', name: 'ECD A', subject: 'World Around Us' }],
  }) as unknown as StudentProfileResponseDto

describe('Student Overview, pre-primary', () => {
  it('shows "Not judged" instead of letters and GPA for a pre-primary student', () => {
    render(<OverviewTab student={student('ECD')} />)
    expect(screen.queryByText('E')).not.toBeInTheDocument()
    expect(screen.queryByText('0.00')).not.toBeInTheDocument()
    expect(screen.getAllByText('studentProfile.overview.notJudged')).toHaveLength(3)
    expect(screen.getByText('studentProfile.overview.notJudgedNote')).toBeInTheDocument()
    expect(screen.getByText('0.0%')).toBeInTheDocument()
  })

  it('keeps letters and GPA from Grade 1 up', () => {
    render(<OverviewTab student={student('1')} />)
    expect(screen.getByText('E')).toBeInTheDocument()
    expect(screen.getAllByText('0.00')).toHaveLength(2)
    expect(screen.queryByText('studentProfile.overview.notJudged')).not.toBeInTheDocument()
  })
})
