/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ExamResponseDto, ResultCardResponseDto } from '@aibrains/shared-types'
import { ResultCardsTab } from '../ResultCardsTab'
import type { ExamsContext } from '../../../../hooks/useExamsContext'
import type { ExamAbilities } from '../../../../lib/exams/abilities'
import { getResultCard, updateResultCardRemark } from '../../../../services/academics.service'

const card = {
  cardId: 'r1', enrollmentId: 'e1', schoolId: 'school-1', examId: 'x1', status: 'draft', version: 1,
  classTeacherRemark: 'Works hard', courseScores: [], totalScore: 0, totalMaxMarks: 0,
  studentIdentity: { legalName: 'Aarav Sharma', gradeLevel: '5' },
} as unknown as ResultCardResponseDto

vi.mock('../../../../hooks/useReportCardLetterhead', () => ({ useReportCardLetterhead: () => undefined }))
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }) }))
vi.mock('../../../../services/academics.service', async () => ({
  ...(await vi.importActual<object>('../../../../services/academics.service')),
  getResultCard: vi.fn(),
  getResultCards: vi.fn(async () => ({ items: [card] })),
  updateResultCardRemark: vi.fn(async () => ({ ...card, version: 3 })),
}))

const ctx = { schoolId: 'school-1', lang: 'en', gradeLabel: (g: string) => `Grade ${g}` } as unknown as ExamsContext
const exam = { examId: 'x1', schoolId: 'school-1', examName: 'Unit test', status: 'closed', resultGenerationStatus: 'generated', gradeLevels: ['5'] } as unknown as ExamResponseDto

describe('A remark someone else saved while this one was being written', () => {
  beforeEach(() => vi.clearAllMocks())

  it('is not saved over, keeps what was typed, and replaces it only when saved again', async () => {
    vi.mocked(getResultCard).mockResolvedValue({ ...card, version: 2, classTeacherRemark: 'Needs more practice' })
    const user = userEvent.setup()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ResultCardsTab ctx={ctx} exam={exam} abilities={{ editCards: true, viewCards: true } as unknown as ExamAbilities} search={{ card: 'r1' }} set={vi.fn()} />
      </QueryClientProvider>,
    )
    const remark = await screen.findByRole('textbox', { name: "Class teacher's remark" })
    await user.clear(remark)
    await user.type(remark, 'A good term')
    await user.click(screen.getByRole('button', { name: /^Save/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Needs more practice')
    expect(updateResultCardRemark).not.toHaveBeenCalled()
    expect(remark).toHaveValue('A good term')
    await user.click(screen.getByRole('button', { name: /^Save/ }))
    expect(updateResultCardRemark).toHaveBeenCalledWith('r1', 'e1', 'school-1', 'A good term', 2)
  })
})
