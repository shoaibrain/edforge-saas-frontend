/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { ExamOverviewTab } from '../ExamOverviewTab'
import type { ExamsContext } from '../../../../hooks/useExamsContext'
import type { ExamDetailData } from '../../../../hooks/useExamDetail'

// The tab takes everything as props: there is no server to mock.
const exam = (patch: Record<string, unknown> = {}) =>
  ({ examId: 'x1', examName: 'Second term exam', examType: 'terminal', status: 'in_progress', startDate: '2026-09-01', endDate: '2026-09-10', gradeLevels: ['5'], createdAt: '2026-08-01T06:00:00Z', updatedAt: '2026-08-01T06:00:00Z', createdBy: 'u1', ...patch }) as unknown as ExamResponseDto
const ctx = { terms: [], calendar: 'gregorian', bs: false, lang: 'en', scheme: 'letter_gpa', gradeLabel: (g: string) => `Grade ${g}`, gradeOrder: ['5'], yearLabel: '2026–27', policy: null } as unknown as ExamsContext
const loaded = {
  students: 20,
  canEnrol: true,
  byGrade: { '5': 20 },
  papers: [{ examCourseId: 'p1' }],
  progress: [{ examCourseId: 'p1', name: 'Science', marked: 5, expected: 20 }],
  marked: 5,
  expected: 20,
  pct: 25,
}
const empty = { ...loaded, students: null, canEnrol: false, byGrade: undefined, papers: [], progress: [], marked: 0, expected: null, pct: null }

const show = (patch?: Record<string, unknown>, data: unknown = loaded) => {
  const onOpenMarks = vi.fn()
  render(<ExamOverviewTab ctx={ctx} exam={exam(patch)} data={data as ExamDetailData} cardCount={null} staffName={() => 'Test Staff'} onOpenMarks={onOpenMarks} />)
  return onOpenMarks
}

describe('Exam overview tab', () => {
  it('says there are no papers, and that students need enrolment access', () => {
    show({ status: 'draft' }, empty)
    expect(screen.getByText('No papers yet.')).toBeInTheDocument()
    expect(screen.getByText('Needs enrolment access')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Open mark sheets' })).not.toBeInTheDocument()
  })

  it('shows the loaded figures and the marks by subject', () => {
    show()
    expect(screen.getByText('25%')).toBeInTheDocument()
    expect(screen.getByText('20 in Grade 5')).toBeInTheDocument()
    expect(screen.getByText('Science')).toBeInTheDocument()
    expect(screen.getByText('5 / 20')).toBeInTheDocument()
  })

  it('holds back mark sheets before the exam starts', () => {
    show({ status: 'scheduled' })
    expect(screen.getByText('Marks come in once the exam starts.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Open mark sheets' })).not.toBeInTheDocument()
  })

  it('opens the mark sheets on request', async () => {
    const user = userEvent.setup()
    const onOpenMarks = show()
    await user.click(screen.getByRole('button', { name: 'Open mark sheets' }))
    expect(onOpenMarks).toHaveBeenCalledTimes(1)
  })

  it('says when the results failed to build', () => {
    show({ status: 'closed', resultGenerationStatus: 'failed' })
    expect(screen.getByText('Results failed to build')).toBeInTheDocument()
  })
})
