/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { EnrollmentTab } from '../EnrollmentTab'

vi.mock('../EnrollmentHistoryPanel', () => ({ EnrollmentHistoryPanel: () => null }))

const enrolled = (classrooms: unknown[]) =>
  ({
    studentId: '33333333-3333-3333-3333-333333333333',
    currentEnrollment: { enrollmentId: 'e83', academicYearId: 'y83', academicYearName: '2083', gradeLevel: '6', enrollmentDate: '2026-04-14', status: 'enrolled' },
    enrollmentHistory: [],
    classrooms,
  }) as unknown as StudentProfileResponseDto

describe('EnrollmentTab', () => {
  it('suggests adding the student to classrooms when they have none', () => {
    render(<EnrollmentTab student={enrolled([])} onAddToSection={vi.fn()} />)
    expect(screen.getByText(/Next step: Add this student to class sections|enrollment.nextStepAddSection/)).toBeInTheDocument()
  })

  it('drops the next step once the student has classroom places', () => {
    render(<EnrollmentTab student={enrolled([{ sectionId: 's1', sectionName: '6A' }, { sectionId: 's2', sectionName: 'Science 6' }])} onAddToSection={vi.fn()} />)
    expect(screen.queryByText(/Next step: Add this student to class sections|enrollment.nextStepAddSection/)).not.toBeInTheDocument()
  })
})
