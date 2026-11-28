/**
 * E0b hotfix: saved marks are read across every page of the exam's scores
 * (the paper filter runs after the page limit server-side, so a filtered first
 * page can be empty while marks exist); editing waits for that read; a changed
 * saved mark goes to PATCH, not bulk (which would write a duplicate row); a
 * retried identical chunk keeps its correlationId.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { ExamResponseDto } from '@aibrains/shared-types'

const apiGet = vi.hoisted(() => vi.fn())
const apiPost = vi.hoisted(() => vi.fn())
const apiPatch = vi.hoisted(() => vi.fn())
vi.mock('../../../lib/api', () => ({ api: {}, apiGet, apiPost, apiPatch, apiPut: vi.fn(), apiDelete: vi.fn() }))
vi.mock('../../common/UserAvatar', () => ({ UserAvatar: () => null }))

import { mockListViewport } from '../../../../../../test-utils/virtualizer'
import { ExamScoresTab } from '../ExamScoresTab'

const exam = {
  examId: 'exam-1',
  schoolId: 'school-1',
  academicYearId: 'y1',
  termId: 't1',
  examName: 'Mid-term',
  examType: 'terminal',
  status: 'in_progress',
  gradeLevels: ['9'],
  startDate: '2026-11-20',
  endDate: '2026-11-28',
  version: 1,
} as unknown as ExamResponseDto

const enrol = (id: string, name: string) => ({ enrollmentId: id, studentId: `stu-${id}`, studentName: name, gradeLevel: '9', status: 'enrolled' })

let scorePages: Record<string, { items: unknown[]; hasMore: boolean; lastEvaluatedKey?: string }>

beforeEach(() => {
  apiGet.mockReset()
  apiPost.mockReset()
  apiPatch.mockReset()
  scorePages = {
    first: { items: [], hasMore: true, lastEvaluatedKey: 'c1' },
    c1: { items: [{ examScoreId: 'other', examCourseId: 'paper-sci', enrollmentId: 'e1', rawScore: 10, version: 1 }], hasMore: true, lastEvaluatedKey: 'c2' },
    c2: { items: [{ examScoreId: 'score-e1', examCourseId: 'paper-math', enrollmentId: 'e1', rawScore: 62, version: 1 }], hasMore: false },
  }
  apiGet.mockImplementation(async (url: string, params?: Record<string, unknown>) => {
    if (url === '/academics/exams/exam-1/courses')
      return { items: [{ examCourseId: 'paper-math', courseId: 'c-math', courseName: 'Mathematics', maxMarks: 100, passingMarks: 35 }] }
    if (url.endsWith('/enrollments')) return { items: [enrol('e1', 'Aarav Sharma'), enrol('e2', 'Bhavna Poudel')], hasMore: false }
    if (url === '/academics/exams/exam-1/scores') {
      expect(params?.examCourseId).toBeUndefined()
      return scorePages[(params?.cursor as string) ?? 'first']
    }
    return { items: [] }
  })
})

function renderTab() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return render(<ExamScoresTab exam={exam} canManage />, { wrapper })
}

const input = (name: string) => screen.findByRole('spinbutton', { name: new RegExp(name) })

describe('ExamScoresTab saved marks', () => {
  mockListViewport()
  it('shows a mark saved on a later page and sends a changed saved mark by PATCH', async () => {
    renderTab()
    const aarav = await input('Aarav')
    await waitFor(() => expect(aarav).toHaveValue(62))
    expect(aarav).not.toBeDisabled()

    apiPatch.mockResolvedValue({})
    apiPost.mockResolvedValue({ totalCreated: 1, totalFailed: 0, totalSkipped: 0, totalScores: 1, chunks: [], alreadyProcessed: false })
    fireEvent.change(aarav, { target: { value: '70' } })
    fireEvent.change(await input('Bhavna'), { target: { value: '40' } })
    fireEvent.click(screen.getByRole('button', { name: /saveScores|Save/i }))

    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith('/academics/exams/exam-1/scores/score-e1', { rawScore: 70 }))
    expect(apiPost).toHaveBeenCalledTimes(1)
    const [, body] = apiPost.mock.calls[0]!
    expect(body.scores).toEqual([{ examCourseId: 'paper-math', enrollmentId: 'e2', rawScore: 40 }])
  })

  it('keeps inputs disabled until every score page is read', async () => {
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => (release = r))
    const base = apiGet.getMockImplementation()!
    apiGet.mockImplementation(async (url: string, params?: Record<string, unknown>) => {
      if (url === '/academics/exams/exam-1/scores' && params?.cursor === 'c2') await gate
      return base(url, params)
    })
    renderTab()
    const aarav = await input('Aarav')
    expect(aarav).toBeDisabled()
    release()
    await waitFor(() => expect(aarav).not.toBeDisabled())
  })

  it('reuses the chunk correlationId when the same chunk is retried after an error', async () => {
    renderTab()
    const bhavna = await input('Bhavna')
    await waitFor(() => expect(bhavna).not.toBeDisabled())
    apiPost.mockRejectedValueOnce(new Error('timeout'))
    apiPost.mockResolvedValueOnce({ totalCreated: 1, totalFailed: 0, totalSkipped: 0, totalScores: 1, chunks: [], alreadyProcessed: false })
    fireEvent.change(bhavna, { target: { value: '40' } })
    const save = screen.getByRole('button', { name: /saveScores|Save/i })
    fireEvent.click(save)
    await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(save).not.toBeDisabled())
    fireEvent.click(save)
    await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(2))
    expect(apiPost.mock.calls[0]![1].correlationId).toBe(apiPost.mock.calls[1]![1].correlationId)
  })
})
