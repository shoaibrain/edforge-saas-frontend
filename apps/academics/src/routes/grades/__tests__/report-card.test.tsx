/**
 * Report card (/academics/classrooms/report-card?studentId=…): a 200 from the
 * grades endpoint can leave out a course's percentage, GPA points or letter
 * (no scores yet) and the GPA summary. The page shows "—" for each missing
 * figure instead of crashing on `undefined.toFixed`.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { StudentGradesResponse } from '../../../services/academics.service'

const grades = vi.hoisted(() => ({ current: undefined as unknown }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useSearch: () => ({ studentId: 'student-1' }) }))
const carried = vi.hoisted(() => ({ current: 'Test Student' as string | null }))
vi.mock('@edforge/config/carried-name', () => ({ useCarriedName: () => carried.current }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../hooks', () => ({
  useCurrentAcademicYear: () => ({ data: { yearId: 'year-1' } }),
  useGradingPeriods: () => ({ data: [] }),
}))
vi.mock('../../../hooks/useYearLabel', () => ({ useYearLabel: () => () => '2083' }))
vi.mock('../../../hooks/useGrades', () => ({ useStudentGrades: () => ({ data: grades.current, isLoading: false }) }))

import { ReportCardPage } from '../report-card'

const course = (over: Record<string, unknown>) => ({ gradeId: 'g', studentId: 'student-1', courseId: 'c', courseName: 'Course', termId: 't', assignments: [], isFinal: false, createdAt: '', ...over })

beforeEach(() => {
  grades.current = undefined
  carried.current = 'Test Student'
})

describe('ReportCardPage', () => {
  it('names the student "Student" when no name was carried, never a raw key (#779 QA)', () => {
    carried.current = null
    render(<ReportCardPage />)
    expect(screen.queryByText(/tableHeaders\./)).not.toBeInTheDocument()
    expect(screen.getAllByText(/Student/).length).toBeGreaterThan(0)
  })

  it('renders a course with no scores and no GPA summary without crashing', () => {
    grades.current = { studentId: 'student-1', grades: [course({ gradeId: 'g1', courseName: 'Science' })] } as unknown as StudentGradesResponse
    render(<ReportCardPage />)
    const row = screen.getByText('Science').closest('tr') as HTMLElement
    expect(row).toBeInTheDocument()
    expect(row.textContent).toContain('—')
    expect(row.textContent).not.toContain('%')
  })

  it('shows "—" for a GPA figure the server left out and computes the rest from the courses', () => {
    grades.current = {
      studentId: 'student-1',
      grades: [course({ gradeId: 'g1', courseName: 'Maths', numericGrade: 81.25, letterGrade: 'A', gpaPoints: 3.6 }), course({ gradeId: 'g2', courseName: 'Art' })],
      gpa: { termGpa: undefined, cumulativeGpa: null, weightedGpa: 3.25 },
    } as unknown as StudentGradesResponse
    render(<ReportCardPage />)
    expect(screen.getByText('81.3%')).toBeInTheDocument()
    expect(screen.getByText('3.25')).toBeInTheDocument()
    // termGpa and cumulativeGpa fall back to the average of the courses that have GPA points.
    expect(screen.getAllByText('3.6').length).toBeGreaterThanOrEqual(3)
    const art = screen.getByText('Art').closest('tr') as HTMLElement
    expect(art.textContent).toContain('—')
  })

  it('shows the empty state for an empty term', () => {
    grades.current = { studentId: 'student-1', grades: [] } as unknown as StudentGradesResponse
    render(<ReportCardPage />)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})
