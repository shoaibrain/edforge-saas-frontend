import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('../../../../hooks/useDayStatus', () => ({
  useSchoolCalendarRange: () => ({ data: new Map([['2027-02-15', { date: '2027-02-15', isInstructionalDay: false, name: 'Presidents Day' }]]), isLoading: false, isError: false }),
}))
vi.mock('../../../../hooks/useCourses', () => {
  const course = (id: string, subject: string) => ({ courseId: id, courseName: subject, subjectArea: subject, gradeLevels: ['9'], status: 'active' })
  return { useAllSchoolCourses: () => ({ courses: [course('c1', 'English'), course('c2', 'Math')], isLoading: false, isError: false, retry: vi.fn() }) }
})

import { PlanExam } from '../PlanExam'

const ctx = {
  schoolId: 's1', academicYearId: 'y1', yearLabel: '2026-27', calendar: 'gregorian', lang: 'en', today: '2027-01-20', archetype: null,
  terms: [{ id: 't1', name: 'Winter term', sequence: 1, startDate: '2027-01-04', endDate: '2027-02-26', examStartDate: '2027-02-12' }],
  gradeOrder: ['KG', '9'], gradeLabel: (c: string) => (c === 'KG' ? 'Kindergarten' : `Grade ${c}`), studentsByGrade: { '9': 40 },
} as never

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>

describe('Plan an exam', () => {
  it('starts with every grade that has courses, the term\'s exam date, and names the closed day', () => {
    render(<PlanExam ctx={ctx} yearExams={[]} />, { wrapper })
    expect(screen.getByRole('button', { name: 'Grade 9' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Kindergarten' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText(/Presidents Day/)).toBeInTheDocument()
    expect(screen.getByText('40 students')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Schedule 2 papers' })).toBeEnabled()
  })

  it('keeps the exam step closed until Change', () => {
    render(<PlanExam ctx={ctx} yearExams={[]} />, { wrapper })
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Change' }))
    expect(screen.getByLabelText('Name')).toBeInTheDocument()
  })

  it('keeps the dates as one row until Change', () => {
    render(<PlanExam ctx={ctx} yearExams={[]} />, { wrapper })
    expect(screen.queryByLabelText('First day')).not.toBeInTheDocument()
    expect(screen.getByText(/· 10:00 AM$/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Change dates' }))
    expect(screen.getByLabelText('First day')).toBeInTheDocument()
  })

  it('names a term exam for its term, numbered when the name is taken', () => {
    const first = render(<PlanExam ctx={ctx} yearExams={[]} />, { wrapper })
    expect(screen.getAllByText('Winter term exams').length).toBeGreaterThan(0)
    first.unmount()
    render(<PlanExam ctx={ctx} yearExams={[{ examName: 'Winter term exams' }] as never} />, { wrapper })
    expect(screen.getAllByText('Winter term exams (2)').length).toBeGreaterThan(0)
  })

  it('says in a sentence which grades are left out', () => {
    render(<PlanExam ctx={ctx} yearExams={[]} />, { wrapper })
    expect(screen.getByText("Kindergarten has no courses, so it's left out.")).toBeInTheDocument()
  })
})
