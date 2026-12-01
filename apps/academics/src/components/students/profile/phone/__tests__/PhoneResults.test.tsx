/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { resetViewport, setPhone } from '../../../../../../../../test-utils/phone'
import { PhoneResults } from '../PhoneResults'

const m = vi.hoisted(() => ({ cards: [] as unknown[], print: vi.fn(() => true) }))

vi.mock('@tanstack/react-router', async () => (await import('../../../../school/students/phone/__tests__/router')).routerMock())
vi.mock('@edforge/date-utils', async () => ({
  ...(await vi.importActual<object>('@edforge/date-utils')),
  useSchoolDate: () => ({ today: '2026-12-01', format: (d: string) => d.slice(0, 10) }),
}))
vi.mock('../../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../../hooks/useExams', () => ({
  useExam: (id: string) => ({ data: id ? { examId: id, examName: id === 'ex-b' ? 'First term' : 'Unit test 2', examType: 'terminal' } : undefined }),
}))
vi.mock('../../../../../hooks/useSchool', () => ({ useSchoolProfile: () => ({ data: { name: 'School' } }) }))
vi.mock('../../../../school/gradebook/useStudentRates', () => ({
  useStudentTrends: () => ({ trends: new Map([['s1', { rate: 94, series: [], trend: 'stable', totalDays: 22, absentDays: 1 }]]), isLoading: false }),
}))
vi.mock('../results', async () => ({
  ...(await vi.importActual<object>('../results')),
  usePublishedCards: () => ({ cards: m.cards, isLoading: false, isError: false }),
}))
vi.mock('../../../../exams/ReportCardPrint', async () => ({
  ...(await vi.importActual<object>('../../../../exams/ReportCardPrint')),
  openReportCardPrint: m.print,
}))

const student = { studentId: 's1', fullName: 'Bikash Tamang', currentGradeLevel: '5', currentEnrollment: { enrollmentId: 'en1' } } as never
const score = (name: string, extra: Record<string, unknown>) => ({ courseId: name, examCourseId: name, courseName: name, rawScore: 0, maxMarks: 100, grade: 'A', gpa: 3.6, isPassing: true, ...extra })
const cards = [
  { cardId: 'a', examId: 'ex-a', termGpa: 2.9, overallGrade: 'B', status: 'published', publishedAt: '2026-08-01', updatedAt: '2026-08-01', courseScores: [] },
  {
    cardId: 'b',
    examId: 'ex-b',
    termGpa: 3.2,
    overallGrade: 'B+',
    status: 'published',
    publishedAt: '2026-10-19',
    updatedAt: '2026-10-19',
    courseScores: [
      score('English', { grade: 'A+', gpa: 4, rawScore: 91, components: [{ code: 'TH', label: 'Theory', fullMarks: 75, passMarks: 27, obtained: 68, pass: true }, { code: 'PR', label: 'Practical', fullMarks: 25, passMarks: 10, obtained: 23, pass: true }] }),
      score('Computer', { grade: 'NG', gpa: 0, isPassing: false, isTerminalFail: true, components: [{ code: 'TH', label: 'Theory', fullMarks: 50, passMarks: 18, obtained: 12, pass: false }] }),
    ],
  },
]

describe('Term results on a phone (E5)', () => {
  beforeEach(() => {
    setPhone()
    m.cards = cards
    m.print.mockClear()
  })
  afterEach(() => resetViewport())

  it('shows the latest card with theory and practical marks and why a subject is not graded', () => {
    render(<PhoneResults student={student} />)
    expect(screen.getByRole('heading', { name: 'First term', level: 1 })).toBeInTheDocument()
    expect(screen.getByText('Grade 5 · published 2026-10-19')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Bikash Tamang' })).toHaveAttribute('href', '/academics/students/s1')
    const summary = screen.getByRole('region', { name: 'Overall' })
    expect(within(summary).getByText('3.2')).toBeInTheDocument()
    expect(within(summary).getByText('since Unit test 2')).toBeInTheDocument()
    expect(within(summary).getByText('Last 2 exams')).toBeInTheDocument()
    const subjects = screen.getByRole('region', { name: 'Subjects · 2' })
    expect(within(subjects).getByText('Theory 68/75 · Practical 23/25')).toBeInTheDocument()
    expect(within(subjects).getByText('A+ · 4')).toBeInTheDocument()
    expect(within(subjects).getByText('Not graded: Theory 12, 18 needed')).toHaveClass('text-[rgb(var(--state-danger-fg))]')
    expect(screen.getByText(/Attendance lately: 94%/)).toBeInTheDocument()
  })

  it('prints the report card through the shared print window', async () => {
    const user = userEvent.setup()
    render(<PhoneResults student={student} />)
    await user.click(screen.getByRole('button', { name: 'Print report card' }))
    expect(m.print).toHaveBeenCalledWith(expect.objectContaining({ cardId: 'b' }), expect.objectContaining({ examId: 'ex-b' }), 'School', expect.objectContaining({ labels: expect.objectContaining({ reportCard: 'Report Card' }) }))
  })

  it('says so when nothing is published', () => {
    m.cards = []
    render(<PhoneResults student={student} />)
    expect(screen.getByText('No published results yet')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Print report card' })).not.toBeInTheDocument()
  })
})
