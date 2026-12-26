/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { ResultCardsTab } from '../ResultCardsTab'
import type { ExamsContext } from '../../../../hooks/useExamsContext'
import type { ExamAbilities } from '../../../../lib/exams/abilities'

const pending = vi.fn()
const card = (id: string, name: string, rank: number, grade: string) => ({
  cardId: id,
  enrollmentId: `e-${id}`,
  studentId: `s-${id}`,
  status: 'draft',
  classRank: rank,
  totalScore: 80,
  totalMaxMarks: 100,
  termGpa: 3.2,
  overallGrade: 'B+',
  studentIdentity: { legalName: name, gradeLevel: '5' },
  courseScores: [{ courseId: 'c1', courseName: 'Science', rawScore: 80, maxMarks: 100, grade }],
})
const cards = [card('2', 'Mia Chen', 2, 'NG'), card('1', 'Ava Hernandez', 1, 'A')]

vi.mock('../../../../hooks/useResultCards', () => ({
  useAllResultCards: (_e: string, _s: string, enabled: boolean) => ({ isLoading: false, isSuccess: enabled, data: enabled ? { items: cards } : undefined }),
  useResultCards: () => ({ isLoading: false, data: undefined }),
  useUpdateResultCardConduct: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useUpdateResultCardRemark: () => ({ isPending: false, mutateAsync: vi.fn() }),
}))
vi.mock('../../../../lib/backend-pending', () => ({ useBackendPending: () => pending }))

const exam = (patch: Record<string, unknown> = {}) =>
  ({ examId: 'x1', schoolId: 'school-1', examName: 'Second term exam', status: 'closed', resultGenerationStatus: 'generated', gradeLevels: ['5'], ...patch }) as unknown as ExamResponseDto
const ctx = { schoolId: 'school-1', scheme: 'letter_gpa', gradeLabel: (g: string) => `Grade ${g}` } as unknown as ExamsContext
const abilities = { viewCards: true, editCards: true, transition: true } as unknown as ExamAbilities

const show = (patch?: Record<string, unknown>, set = vi.fn()) => {
  render(<ResultCardsTab ctx={ctx} exam={exam(patch)} abilities={abilities} search={{}} set={set} />)
  return set
}

describe('Result cards tab', () => {
  beforeEach(() => vi.clearAllMocks())

  it('says cards appear when the exam closes, before closing', () => {
    show({ status: 'in_progress' })
    expect(screen.getByText('Result cards appear when the exam closes')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('lists the loaded cards by position and marks the NG', () => {
    show()
    const [, first, second] = within(screen.getByRole('table')).getAllByRole('row')
    expect(first).toHaveTextContent('Ava Hernandez')
    expect(second).toHaveTextContent('Mia Chen')
    expect(second).toHaveTextContent('1 NG')
    expect(screen.getByText('1 of 2 students')).toBeInTheDocument()
  })

  it('narrows the list by student name', async () => {
    const user = userEvent.setup()
    show()
    await user.type(screen.getByRole('searchbox', { name: 'Find a student' }), 'mia')
    const table = within(screen.getByRole('table'))
    expect(table.getByText('Mia Chen')).toBeInTheDocument()
    expect(table.queryByText('Ava Hernandez')).not.toBeInTheDocument()
  })

  it('asks to open the card of the clicked student', async () => {
    const user = userEvent.setup()
    const set = show()
    await user.click(screen.getByText('Ava Hernandez'))
    expect(set).toHaveBeenCalledWith({ card: '1' })
  })

  it('shows the build failure and answers Try again', async () => {
    const user = userEvent.setup()
    show({ resultGenerationStatus: 'failed' })
    expect(screen.getByRole('alert')).toHaveTextContent('Results could not be built.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(pending).toHaveBeenCalledWith('rebuildResults', expect.any(Array), { everyClick: true })
  })
})
