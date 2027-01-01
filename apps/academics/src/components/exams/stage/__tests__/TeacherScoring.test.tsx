/** A teacher's own papers in an exam being scored: grouped by where each stands, and Enter scores opens the ledger. */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { classPapers } from '../../../../lib/exams/stage'
import type { ExamStageRead } from '../../../../hooks/useExamStage'
import { TeacherScoring } from '../TeacherScoring'

const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))

const sheet = (course: string, section: string, state: string, o: Record<string, unknown> = {}) =>
  ({ examCourseId: course, sectionId: section, courseName: course, sectionName: section, part: 'whole', state, progress: { students: 18, entered: 12, notTaking: 0, missing: 6 }, allowed: [], history: [], ...o }) as never

const read = (sheets: unknown[]) =>
  ({ ctx: { gradeOrder: ['10'], gradeLabel: (g: string) => `Grade ${g}` }, exam: { examName: 'Unit test 2', gradeLevels: ['10'] }, papers: classPapers(sheets as never), loading: false, error: null, denied: false, reload: vi.fn() }) as unknown as ExamStageRead

describe('TeacherScoring', () => {
  it('groups the papers and opens Enter scores for one still to finish', () => {
    render(<TeacherScoring examId="e1" read={read([sheet('Science', '10 A', 'entering'), sheet('Science', '8 A', 'entering', { returnNote: 'Check row 4' }), sheet('Math', '9 B', 'checked', { checkedAt: '2027-02-08T10:00:00Z' })])} />)
    expect(screen.getByText('12 of 18 entered')).toBeInTheDocument()
    expect(screen.getByText('Sent back: "Check row 4"')).toBeInTheDocument()
    const open = screen.getByRole('region', { name: 'To finish' })
    fireEvent.click(within(open).getAllByRole('button', { name: /Enter scores/ })[0]!)
    expect(navigate).toHaveBeenCalledWith({ to: '/classrooms/$sectionId/marks', params: { sectionId: '8 A' }, search: { exam: 'e1' } })
    expect(screen.getByRole('region', { name: 'Checked' })).toBeInTheDocument()
    // The stages are tabs in the design, not a choice among radios; the ones not open wait.
    expect(screen.getByRole('tablist', { name: 'Stage' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Scoring' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Results' })).toBeDisabled()
    fireEvent.click(screen.getByRole('tab', { name: 'Schedule' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/exams/$examId', params: { examId: 'e1' }, search: { stage: 'schedule' } })
  })

  it('says when there is nothing left to enter, and when the teacher has no papers', () => {
    const { rerender } = render(<TeacherScoring examId="e1" read={read([sheet('Math', '9 B', 'submitted', { submittedAt: '2027-02-09T10:00:00Z' })])} />)
    expect(screen.getByText(/Nothing left to enter/)).toBeInTheDocument()
    rerender(<TeacherScoring examId="e1" read={read([])} />)
    expect(screen.getByText('You have no papers in Unit test 2')).toBeInTheDocument()
  })
})
