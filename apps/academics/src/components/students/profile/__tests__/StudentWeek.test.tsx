import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { StudentWeek } from '../StudentWeek'

const m = vi.hoisted(() => ({ sections: [] as unknown[] }))

vi.mock('../../../../lib/i18n', () => ({ useAcademicsI18n: () => ({ t: (k: string) => k, i18n: { language: 'en' } }) }))

vi.mock('../../../../hooks/useSections', () => ({
  useStudentSections: () => ({ data: m.sections }),
}))
vi.mock('../../../../hooks/useScheduleResources', () => ({
  useSchoolClassPeriods: () => ({
    data: {
      items: [
        { periodId: 'p1', classPeriodName: 'Period 1', startTime: '10:00', endTime: '10:45', sortOrder: 1 },
        { periodId: 'p2', classPeriodName: 'Period 2', startTime: '10:45', endTime: '11:30', sortOrder: 2 },
      ],
    },
  }),
}))
vi.mock('../../../../hooks/useSchoolDays', () => ({
  useSchoolDays: () => ({ days: ['sun', 'mon'], hours: null, isLoading: false }),
}))

describe('StudentWeek (#1051)', () => {
  it('lays out every classroom the student sits in by day and period', () => {
    m.sections = [
      { studentId: 's1', sectionId: 'a', enrolledAt: '', courseName: 'Mathematics', meetings: [{ dayOfWeek: 0, classPeriodId: 'p1' }] },
      { studentId: 's1', sectionId: 'b', enrolledAt: '', courseName: 'Science', periodId: 'p2' },
    ]
    render(<StudentWeek studentId="s1" schoolId="school-1" academicYearId="y1" />)
    const table = within(screen.getByTestId('student-week')).getByRole('table')
    expect(within(table).getAllByText('Mathematics')).toHaveLength(1)
    expect(within(table).getByRole('columnheader', { name: 'Sun' })).toBeInTheDocument()
    expect(within(table).getByText('10:00 AM–10:45 AM')).toBeInTheDocument()
    // A classroom with one period and no meetings meets on every school day.
    expect(within(table).getAllByText('Science')).toHaveLength(2)
  })

  it('shows nothing when no classroom has a period', () => {
    m.sections = [{ studentId: 's1', sectionId: 'a', enrolledAt: '', courseName: 'Mathematics' }]
    render(<StudentWeek studentId="s1" schoolId="school-1" academicYearId="y1" />)
    expect(screen.queryByTestId('student-week')).toBeNull()
  })
})
