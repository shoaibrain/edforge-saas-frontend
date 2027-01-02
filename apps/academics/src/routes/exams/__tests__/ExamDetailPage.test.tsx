/**
 * Exam details (E4–E6): one primary per status for TenantAdmin, blocked with
 * its reason; a Teacher gets no primary; the lifecycle confirm lists checks;
 * Marks reads every saved score before typing; a failed generation offers a
 * Try again that answers with a translated waiting toast; a Final can't be
 * published from the client.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import { examsApi, userAs, exam as makeExam } from './exams-fixtures'

const search = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
const params = vi.hoisted(() => ({ current: { examId: 'mid' } as Record<string, string> }))
const flags = vi.hoisted(() => ({ current: {} as Record<string, boolean> }))
const toast = vi.hoisted(() => ({ info: vi.fn(() => 'id'), success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
// A school without score sheets keeps these pages.
vi.mock('@edforge/api-client/hooks', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useExamScoreSheets: () => ({ state: 'off', data: undefined, error: null, refetch: vi.fn() }) }))
vi.mock('sonner', () => ({ toast }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useSearch: () => search.current, useParams: () => params.current }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAcadFlag: (f: string) => !!flags.current[f] }))
const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../../lib/api', () => ({ api: {}, apiGet, apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))

import { ExamDetailModule } from '../$examId'

function renderAs(user = userAs('Principal', 'TenantAdmin'), permissions: string[] = []) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user, activeSchoolId: 'school-1', permissionsBySchool: { 'school-1': permissions } }}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  return render(<ExamDetailModule />, { wrapper })
}

const withExam = (o: Record<string, unknown>, extra: (url: string, p?: Record<string, unknown>) => unknown = () => undefined) =>
  apiGet.mockImplementation(examsApi((url, p) => (url === `/academics/exams/${params.current.examId}` ? makeExam({ examId: params.current.examId!, examName: 'Exam X', status: 'draft', ...o }) : extra(url, p))))

beforeEach(() => {
  search.current = {}
  params.current = { examId: 'mid' }
  flags.current = {}
  apiGet.mockReset()
  toast.info.mockClear()
  apiGet.mockImplementation(examsApi())
})

describe('Exam details (wave 4)', () => {
  it('in progress: one primary "Close exam and build results", a confirm with checks', async () => {
    renderAs()
    const primary = await screen.findByRole('button', { name: 'Close exam and build results' })
    await waitFor(() => expect(primary).not.toBeDisabled())
    expect(screen.getByRole('img', { name: /Step 3 of 5/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Marks/ })).toBeInTheDocument()
    fireEvent.click(primary)
    const sheet = await screen.findByRole('alertdialog')
    expect(within(sheet).getByText(/can't be undone/)).toBeInTheDocument()
    expect(within(sheet).getByText(/Optional subjects/)).toBeInTheDocument()
  })

  it('a draft without papers shows Schedule blocked with its reason', async () => {
    params.current = { examId: 'final' }
    renderAs()
    const primary = await screen.findByRole('button', { name: 'Schedule exam' })
    await waitFor(() => expect(primary).toBeDisabled())
    expect(primary).toHaveAccessibleDescription('Add at least one paper first.')
  })

  it('gives a read-only role (exams:view only) no primary and no menu', async () => {
    renderAs(userAs('Teacher'), ['exams:view'])
    expect(await screen.findByRole('heading', { name: 'Mid-term Exam' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Close exam/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'More actions' })).not.toBeInTheDocument()
  })

  it('Marks: inputs wait for every saved score, then show a mark from a later page', async () => {
    search.current = { tab: 'marks' }
    withExam({ status: 'in_progress', gradeLevels: ['9'] }, (url, p) => {
      if (url === '/academics/exams/mid/courses') return { items: [{ examCourseId: 'p-math', courseId: 'c-math', courseName: 'Mathematics', maxMarks: 100, passingMarks: 35 }] }
      if (url.endsWith('/enrollments')) return { items: [{ enrollmentId: 'e1', studentId: 's1', studentName: 'Aarav Sharma', gradeLevel: '9', status: 'enrolled' }], hasMore: false }
      if (url === '/academics/exams/mid/scores') return p?.cursor ? { items: [{ examScoreId: 'x', examCourseId: 'p-math', enrollmentId: 'e1', rawScore: 62 }], hasMore: false } : { items: [], hasMore: true, lastEvaluatedKey: 'c2' }
      return undefined
    })
    renderAs()
    const cell = await screen.findByRole('textbox', { name: /^Mark for Aarav Sharma/ })
    await waitFor(() => expect(cell).toHaveValue('62'))
    expect(cell).not.toBeDisabled()
  })

  it('Result cards: a failed generation offers Try again with a translated toast', async () => {
    params.current = { examId: 'unit' }
    withExam({ status: 'closed', resultGenerationStatus: 'failed', lastGenerationError: 'stack trace' })
    renderAs()
    expect((await screen.findAllByText('Results could not be built.')).length).toBeGreaterThan(0)
    expect(screen.queryByText(/stack trace/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(toast.info).toHaveBeenCalledWith('Rebuilding results: waiting on EdForge', expect.anything())
  })

  it('Result cards: shows server grades, NG and the multi-grade position header', async () => {
    params.current = { examId: 'unit' }
    const cs = (grade: string, extra = {}) => ({ courseId: 'c-math', examCourseId: 'p', courseName: 'Mathematics', rawScore: 50, maxMarks: 100, grade, gpa: 2, isPassing: grade !== 'NG', ...extra })
    withExam({ status: 'closed', resultGenerationStatus: 'generated' }, (url) =>
      url === '/academics/result-cards'
        ? { items: [
            { cardId: 'k1', enrollmentId: 'e1', studentIdentity: { legalName: 'Aarav Sharma', gradeLevel: '9' }, courseScores: [cs('B+')], totalScore: 70, totalMaxMarks: 100, termGpa: 3.2, overallGrade: 'B+', classRank: 1, status: 'draft' },
            { cardId: 'k2', enrollmentId: 'e2', studentIdentity: { legalName: 'Bhavna Poudel', gradeLevel: '10' }, courseScores: [cs('NG', { notGraded: true })], totalScore: 0, totalMaxMarks: 100, termGpa: 0, overallGrade: 'NG', classRank: null, status: 'draft' },
          ], hasMore: false }
        : undefined,
    )
    renderAs()
    expect(await screen.findByText('Position (all grades)')).toBeInTheDocument()
    expect(await screen.findByText(/3\.2 · B\+/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /with an NG/ })).toBeInTheDocument()
  })

  it('a Final can not be published from the client: the confirm answers with a waiting toast', async () => {
    params.current = { examId: 'final' }
    withExam({ status: 'closed', resultGenerationStatus: 'generated', examType: 'final' }, (url) => (url === '/academics/result-cards' ? { items: [], hasMore: false } : undefined))
    renderAs()
    fireEvent.click(await screen.findByRole('button', { name: /Publish exam and/ }))
    const sheet = await screen.findByRole('alertdialog')
    expect(within(sheet).getByText(/Publishing a Final also moves students/)).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: /Publish exam and/ }))
    expect(toast.info).toHaveBeenCalledWith('Publishing a Final exam: waiting on EdForge', expect.anything())
  })

})

describe('A read that failed', () => {
  const failing = (match: (url: string) => boolean, status = 500) => {
    const answer = examsApi()
    apiGet.mockImplementation((url: string, p?: Record<string, unknown>) => (match(url) ? Promise.reject({ response: { status } }) : answer(url, p)))
  }

  it('is not "not found" when the server failed to answer for the exam', async () => {
    failing((url) => url === '/academics/exams/mid')
    renderAs()
    expect(await screen.findByRole('button', { name: /try again/i })).toBeInTheDocument()
    expect(screen.queryByText(/not found/i)).not.toBeInTheDocument()
  })

  it.each([
    ['papers', '/academics/exams/mid/courses'],
    ['marks', '/academics/exams/mid/scores'],
  ])('does not draw the exam as having none when the %s read fails', async (_, path) => {
    failing((url) => url === path)
    renderAs()
    expect(await screen.findByRole('button', { name: /try again/i })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /Marks/ })).not.toBeInTheDocument()
  })
})
