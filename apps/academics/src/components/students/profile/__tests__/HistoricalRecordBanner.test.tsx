/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { HistoricalRecordBanner } from '../HistoricalRecordBanner'
import type { HistoricalStudent } from '../../../../types/wave1'

vi.mock('../../../../hooks/useSchool', () => ({
  useAcademicYears: () => ({ data: [{ yearId: 'ay-82', name: '2082' }, { yearId: 'ay-83', name: '2083-academic-year' }] }),
}))
vi.mock('@edforge/date-utils', async (orig) => ({ ...(await orig<object>()), useSchoolDate: () => ({ format: (day: string) => `day ${day}` }) }))

const record: HistoricalStudent = {
  historical: true,
  studentId: 'stu-1',
  schoolId: 'now-school',
  historicalSchoolId: 'this-school',
  firstName: 'Asha',
  lastName: 'Rai',
  fullName: 'Asha Rai',
  currentGradeLevel: '6',
  status: 'active',
  enrollmentsAtSchool: [
    { academicYearId: 'ay-82', gradeLevel: '4', status: 'completed', entryDate: '2025-04-14', exitWithdrawDate: '2026-04-13' },
    { academicYearId: 'ay-83', gradeLevel: '5', status: 'transferred', entryDate: '2026-04-14', exitWithdrawDate: '2026-08-01' },
    { academicYearId: 'ay-old', gradeLevel: '3', status: 'enrolled' },
  ],
}

describe('HistoricalRecordBanner', () => {
  it('says the student left and lists their years at this school', () => {
    render(<HistoricalRecordBanner record={record} />)
    const banner = screen.getByRole('status')
    expect(banner).toHaveTextContent('Asha Rai has left this school')
    expect(banner).toHaveTextContent('Their record now belongs to another school.')
    const years = within(banner).getAllByRole('listitem').map((li) => li.textContent)
    expect(years).toEqual([
      '2082 · Grade 4 · Completed · day 2025-04-14 to day 2026-04-13',
      '2083 · Grade 5 · Transferred · day 2026-04-14 to day 2026-08-01',
      'An earlier year · Grade 3 · Enrolled',
    ])
  })

  it('shows no list when there are no enrollments to show', () => {
    render(<HistoricalRecordBanner record={{ ...record, enrollmentsAtSchool: [] }} />)
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })
})
